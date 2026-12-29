import { useEffect, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { sfx } from '../audio/sfx';
import { spatialAudio } from '../audio/spatialAmbient';
import { compute3DStationAudioSnapshot, isDieselLocomotiveTrain } from '../audio/trainAudioRules';
import { ensureBalaiYasaMap } from '../sim/engine';
import type { GameState, LiveryStyle, TrainStatus } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { isDesktopNativeApp } from '../utils/nativePlatform';
import { AssetRegistry3D } from './assetRegistry';
import { buildBalaiYasaScene3D } from './balaiYasaScene3D';
import { ensureCanvasFontsReady } from './canvasFonts';
import { buildDepoScene3D } from './depoScene3D';
import {
  getRollingStockRevision,
  getSpecsRevision,
  isRollingStockSettled,
  pinRollingStockSpecs,
  preloadRollingStockGlbs,
  setRollingStockCacheBudget,
  setRollingStockTier,
  streamRollingStockGlbs,
  tryLoadBlenderGlb,
} from './glbLoader';
import { getExtraModels, getStationPlan } from './stationPlans';
import { loadStationSurroundings } from './stationSurroundings3D';
import { getTerminusTrainZ, isStubEndStation } from './stationTerminus';
import { liveryPaintKey } from './customLiveryTexture';
import { ROLLING_STOCK_CACHE_BUDGET_BYTES } from './glbTemplateCache';
import {
  resolveGraphicsProfile,
  type GraphicsQualityMode,
  type Weather3DMode,
} from './graphicsProfile';
import { makeWallGlassOpaque } from './interiorParallax';
import { createPlanarReflection } from './planarReflection3D';
import {
  collectScene3DRollingStock,
  computeBalaiYasaLiveTrains,
  computeDepoLiveTrains,
  computeStationLiveTrains,
  getConsistSpecIds,
  STATION_3D_CORRIDOR_HALF_M,
} from './liveTrainSync';
import {
  ALL_3D_CARRIAGE_IDS,
  ALL_3D_LOCO_IDS,
  buildTrainConsist3D,
  type TrainConsist3DHandle,
} from './rollingStock3D';
import type { PlatformSide, TrainMotionState } from './rollingStockMotion';
import { TrainPicker } from './trainPicking';
import {
  createAtmosphericSkyShaderMaterial,
  createPostProcessComposer,
  createSharedPbrUniforms,
} from './shaders3D';
import {
  buildStationScene3D,
  resolveFacilityGlbPath,
  resolveMajorStationGlbPath,
} from './stationScene3D';
import {
  applyTextureAntialiasing,
  attachScenePbrShaderInjections,
  computeTropicalSkyLighting,
  createDynamicSkyPmremTexture,
} from './surfaceGradientAndLighting';
import type {
  CameraMoveControl,
  CameraPresetId,
  Scene3DMode,
  Station3DLoadProgress,
  StationLiveTrainTrackState,
  StationTrainPhase,
} from './types';

function computeSunsetFactor(simTimeSec: number): number {
  const hour = (((simTimeSec % 86400) + 86400) % 86400) / 3600;
  const dawn = Math.max(0, 1 - Math.abs(hour - 6.0) / 1.1);
  const dusk = Math.max(0, 1 - Math.abs(hour - 17.85) / 1.15);
  return Math.max(dawn, dusk);
}

export interface Station3DCanvasProps {
  stationId: string;
  sceneMode?: Scene3DMode;
  balaiYasaId?: string | null;
  sceneLayoutKey?: string;
  qualityMode: GraphicsQualityMode;
  weatherMode?: Weather3DMode;
  cameraPreset: CameraPresetId;
  cameraPresetNonce: number;
  followTrainId: string | null;
  previewPassNonce: number;
  activeMoveControlsRef?: RefObject<Set<CameraMoveControl>>;
  onLoadProgress: (progress: Station3DLoadProgress) => void;
  onLiveTrainsUpdate: (trains: StationLiveTrainTrackState[]) => void;
  /** Called with the trainset under a click or tap, or null when it hit none */
  onPickTrain?: (trainsetId: string | null) => void;
}

/** Models fetched before the scene opens; the remaining scheduled trains stream in afterwards. */
const BLOCKING_SPEC_LIMIT = { low: 8, high: 12, ultra: 12 } as const;
/** How often the set of scheduled trains is re-read to prefetch newly due models. */
const ASSET_REFRESH_MS = 2000;
/** A train whose model is still downloading after this long is shown with its procedural model. */
const MODEL_WAIT_LIMIT_MS = 6000;

/** A press that moves or lasts longer than this turns the camera instead of picking a train. */
const PICK_MAX_MOVE_PX = 8;
const PICK_MAX_PRESS_MS = 500;
/** Extra pick room in meters per meter of distance; fingers need more than a mouse. */
const PICK_SLACK_MOUSE = 0.003;
const PICK_SLACK_TOUCH = 0.012;

/** Statuses in which a trainset at a platform keeps its doors open */
const DWELL_STATUSES: ReadonlySet<TrainStatus> = new Set(['boarding', 'turnaround', 'waiting_schedule']);

/** Reused every frame, so that animating trainsets allocates nothing */
const motionState: TrainMotionState = { doorsOpen: false, platformSide: 0, pantographUp: false };

function getPaintSignature(st: StationLiveTrainTrackState): string {
  if (!st.carriagePaints && !st.trainPaint) return '';
  const paints = [st.trainPaint ?? null, ...(st.carriagePaints ?? [])];
  return paints.map((paint) => (paint ? liveryPaintKey(paint) : '-')).join(',');
}

interface ActiveTrainVisual {
  key: string;
  consistSig: string;
  specIds: string[];
  assetRevision: number;
  handle: TrainConsist3DHandle;
  currentZ: number;
  targetZ: number;
  trackX: number;
  directionSign: 1 | -1;
}

interface PreviewPassState {
  active: boolean;
  trainsetId: string;
  code: string;
  name: string;
  routeName: string;
  livery: LiveryStyle;
  locoSpecId: string;
  carriageSpecIds: string[];
  trackIndex: number;
  positionZ: number;
  directionSign: 1 | -1;
  speedMs: number;
  /** Seconds left at the platform of a terminus, where the pass-by turns around. */
  dwellSec: number;
}

const PREVIEW_CRUISE_MS = 24; // ~86 km/h smooth visual cruise
const PREVIEW_BRAKING_MS2 = 1.6;

/** Moves the pass-by one frame. At a terminus it brakes to a stand, waits, and leaves again. */
function advancePreviewPass(preview: PreviewPassState, dtSec: number, isTerminus: boolean): void {
  if (!isTerminus) {
    preview.positionZ += preview.directionSign * preview.speedMs * dtSec;
    return;
  }
  if (preview.directionSign === -1 && preview.positionZ <= 0) {
    preview.speedMs = 0;
    preview.dwellSec -= dtSec;
    if (preview.dwellSec <= 0) preview.directionSign = 1;
    return;
  }
  const curveSpeed = Math.sqrt(2 * PREVIEW_BRAKING_MS2 * Math.max(0, preview.positionZ)) + 0.6;
  preview.speedMs = Math.min(PREVIEW_CRUISE_MS, curveSpeed);
  preview.positionZ = Math.max(
    0,
    preview.positionZ + preview.directionSign * preview.speedMs * dtSec
  );
}

function getCameraPresetVectors(
  preset: CameraPresetId,
  trackSpanWidth: number,
  elevationY = 0,
  customPresets?: Partial<
    Record<Exclude<CameraPresetId, 'follow'>, { pos: THREE.Vector3; target: THREE.Vector3 }>
  >
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  if (preset !== 'follow' && customPresets?.[preset]) {
    const c = customPresets[preset]!;
    return { pos: c.pos.clone(), target: c.target.clone() };
  }
  const midX = elevationY > 0 ? 0 : Math.max(2, trackSpanWidth * 0.35);
  switch (preset) {
    case 'platform':
      return {
        pos: new THREE.Vector3(elevationY > 0 ? -9.2 : -4.2, elevationY + 3.4, 38),
        target: new THREE.Vector3(elevationY > 0 ? -3.2 : 3.5, elevationY + 2.2, -14),
      };
    case 'signal':
      return {
        pos: new THREE.Vector3(midX + 18, elevationY + 9.5, 118),
        target: new THREE.Vector3(midX - 2, elevationY + 2.8, 0),
      };
    case 'aerial':
      return {
        pos: new THREE.Vector3(midX + 46, elevationY + 66, 78),
        target: new THREE.Vector3(midX - 4, elevationY + 1.5, 0),
      };
    case 'overview':
    default:
      return {
        pos: new THREE.Vector3(midX + 38, elevationY + 18, 62),
        target: new THREE.Vector3(midX - 2, elevationY + 1.2, -4),
      };
  }
}

export default function Station3DCanvas({
  stationId,
  sceneMode = 'station',
  balaiYasaId = null,
  sceneLayoutKey,
  qualityMode,
  weatherMode = 'clear',
  cameraPreset,
  cameraPresetNonce,
  followTrainId,
  previewPassNonce,
  activeMoveControlsRef,
  onLoadProgress,
  onLiveTrainsUpdate,
  onPickTrain,
}: Station3DCanvasProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const cameraPresetRef = useRef<{ preset: CameraPresetId; nonce: number }>({
    preset: cameraPreset,
    nonce: cameraPresetNonce,
  });
  const followTrainIdRef = useRef<string | null>(followTrainId);
  const weatherModeRef = useRef<Weather3DMode>(weatherMode);
  const previewPassRef = useRef<PreviewPassState | null>(null);
  const lastPreviewNonceRef = useRef<number>(previewPassNonce);
  const safeFallbackRef = useRef<boolean>(false);
  const savedCamRef = useRef<{ sceneKey: string; pos: THREE.Vector3; target: THREE.Vector3 } | null>(
    null
  );
  const externalMoveControlsRef = useRef(activeMoveControlsRef);
  const onLoadProgressRef = useRef(onLoadProgress);
  const onLiveTrainsUpdateRef = useRef(onLiveTrainsUpdate);
  const onPickTrainRef = useRef(onPickTrain);

  externalMoveControlsRef.current = activeMoveControlsRef;
  onLoadProgressRef.current = onLoadProgress;
  onLiveTrainsUpdateRef.current = onLiveTrainsUpdate;
  onPickTrainRef.current = onPickTrain;
  followTrainIdRef.current = followTrainId;
  weatherModeRef.current = weatherMode;

  useEffect(() => {
    cameraPresetRef.current = { preset: cameraPreset, nonce: cameraPresetNonce };
  }, [cameraPreset, cameraPresetNonce]);

  useEffect(() => {
    if (previewPassNonce === lastPreviewNonceRef.current) return;
    lastPreviewNonceRef.current = previewPassNonce;

    const g = useGameStore.getState().game;
    const ownedTrains = g ? Object.values(g.trainsets) : [];
    const sample =
      ownedTrains.find((t) => isDieselLocomotiveTrain(t.locoSpecId)) ?? ownedTrains[0];
    const isTerminus = isStubEndStation(stationId);
    previewPassRef.current = {
      active: true,
      trainsetId: '__preview_ka__',
      code: sample?.code ?? 'KA 01',
      name: sample?.name ?? 'KA Pratinjau',
      routeName: 'Pratinjau Rangkaian 3D',
      livery: sample?.livery ?? 'modern',
      locoSpecId: sample?.locoSpecId ?? 'CC206',
      carriageSpecIds:
        sample && sample.carriageSpecIds.length > 0
          ? [...sample.carriageSpecIds]
          : ['K1_EXEC', 'K1_EXEC', 'M1_DINING', 'K1_LUXURY', 'P_POWER'],
      trackIndex: getStationPlan(stationId)?.previewTrack ?? 1,
      positionZ: (isTerminus ? 1 : -1) * STATION_3D_CORRIDOR_HALF_M,
      directionSign: isTerminus ? -1 : 1,
      speedMs: PREVIEW_CRUISE_MS,
      dwellSec: 9,
    };
  }, [previewPassNonce, stationId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setWebglError(null);
    const curSceneKey = `${sceneMode}:${stationId}:${balaiYasaId ?? ''}`;
    const isLiveLayoutRebuild = savedCamRef.current?.sceneKey === curSceneKey;

    let disposed = false;
    let rafId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let controls: OrbitControls | null = null;
    let resizeObserver: ResizeObserver | null = null;
    const registry = new AssetRegistry3D();

    const emitProgress = (progress: Station3DLoadProgress) => {
      if (!isLiveLayoutRebuild) {
        onLoadProgressRef.current(progress);
      }
    };

    const waitFrame = () =>
      new Promise<void>((resolve) => {
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(() => resolve());
        } else {
          setTimeout(resolve, 16);
        }
      });

    const boot = async () => {
      try {
        emitProgress({
          stage: 'engine',
          percent: 18,
          label: 'Menginisialisasi Engine 3D & GLSL Shader',
          detail: 'Menyiapkan WebGL renderer, shader atmosfer & pencahayaan dinamis...',
        });
        await waitFrame();
        if (disposed) return;

        const game = useGameStore.getState().game;
        const station = game?.stations[stationId];
        if (!game || !station) return;

        const sleepMs = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
        if (safeFallbackRef.current || retryNonce > 0) {
          await sleepMs(320);
          if (disposed) return;
        }

        const isMobile = window.innerWidth < 820;
        const effectiveQuality = safeFallbackRef.current ? 'low' : qualityMode;
        const profile = resolveGraphicsProfile(effectiveQuality, {
          isMobileViewport: isMobile,
          isDesktopNative: isDesktopNativeApp(),
          devicePixelRatio: window.devicePixelRatio || 1,
        });

        const initW = Math.max(1, container.clientWidth);
        const initH = Math.max(1, container.clientHeight);
        const rendererConfigs: THREE.WebGLRendererParameters[] = safeFallbackRef.current
          ? [
              { antialias: false, powerPreference: 'default', alpha: false },
              { antialias: false, powerPreference: 'low-power', alpha: false },
            ]
          : [
              { antialias: profile.antialias, powerPreference: 'high-performance', alpha: false },
              { antialias: false, powerPreference: 'default', alpha: false },
              { antialias: false, powerPreference: 'low-power', alpha: false },
            ];

        let lastCreateErr: unknown = null;
        for (let attempt = 0; attempt < rendererConfigs.length; attempt++) {
          if (attempt >= 2) {
            await sleepMs(380);
            if (disposed) return;
          }
          try {
            renderer = new THREE.WebGLRenderer(rendererConfigs[attempt]);
            break;
          } catch (err) {
            lastCreateErr = err;
            renderer = null;
          }
        }
        if (!renderer) {
          // Final recovery attempt after brief GPU channel cooldown
          await sleepMs(520);
          if (disposed) return;
          try {
            renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false });
          } catch (err) {
            throw err ?? lastCreateErr ?? new Error('WebGLRenderer: Error creating WebGL context');
          }
        }

        renderer.setPixelRatio(profile.pixelRatio);
        renderer.setSize(initW, initH);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.shadowMap.autoUpdate = profile.shadowUpdateIntervalFrames <= 1;
        renderer.shadowMap.needsUpdate = true;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.06;
        const effectiveAnisotropy = Math.min(
          renderer.capabilities.getMaxAnisotropy(),
          profile.anisotropy
        );
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        const onContextLost = (e: Event) => {
          e.preventDefault();
          safeFallbackRef.current = true;
          if (rafId) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
          }
          if (!disposed) {
            setWebglError(
              'Konteks GPU WebGL terputus sementara (mode hemat/sleep). Tekan Muat Ulang 3D untuk beralih ke mode aman.'
            );
          }
        };
        const onContextRestored = () => {
          if (!disposed) {
            setWebglError(null);
            setRetryNonce((n) => n + 1);
          }
        };
        renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
        renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

        const scene = new THREE.Scene();

        const initialLight = computeTropicalSkyLighting(game.simTimeSec);
        const initialSunset = computeSunsetFactor(game.simTimeSec);
        const initialWet = weatherModeRef.current === 'rain' ? 1 : 0;

        // Dynamic tropical sky PMREM cubemap IBL (fallback safely to RoomEnvironment if unsupported)
        let envRenderTarget: THREE.WebGLRenderTarget | null = createDynamicSkyPmremTexture(
          renderer,
          initialLight,
          initialSunset,
          initialWet
        );
        if (!envRenderTarget) {
          try {
            const pmremGenerator = new THREE.PMREMGenerator(renderer);
            envRenderTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
            pmremGenerator.dispose();
          } catch {
            envRenderTarget = null;
          }
        }
        if (envRenderTarget) {
          scene.environment = envRenderTarget.texture;
        }
        let lastPmremHour = (((game.simTimeSec % 86400) + 86400) % 86400) / 3600;
        let lastPmremWeather: Weather3DMode = weatherModeRef.current;

        // Procedural GLSL Atmospheric Sky Dome (Rayleigh/Mie sun halo + FBM clouds + night stars)
        const skyDomeGeo = registry.getGeometry('st:sky-dome', () => new THREE.SphereGeometry(780, 24, 16));
        const skyShader = createAtmosphericSkyShaderMaterial(profile.cloudShaderOctaves);
        const skyDome = new THREE.Mesh(skyDomeGeo, skyShader.material);
        scene.add(skyDome);

        const camera = new THREE.PerspectiveCamera(
          46,
          initW / initH,
          0.5,
          profile.cameraFar
        );

        controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.maxPolarAngle = Math.PI * 0.475;
        controls.minPolarAngle = 0.14;
        controls.minDistance = 7.5;
        controls.maxDistance = 195;
        controls.panSpeed = 0.85;

        const byFacility =
          sceneMode === 'balai_yasa'
            ? (balaiYasaId ? ensureBalaiYasaMap(game)[balaiYasaId] : undefined) ??
              Object.values(ensureBalaiYasaMap(game)).find((b) => b.stationId === station.id) ??
              Object.values(ensureBalaiYasaMap(game))[0]
            : undefined;

        // Stage 2: Load only the rolling stock at, or due at, this location; the rest streams in later
        setRollingStockTier(profile.tier);
        setRollingStockCacheBudget(ROLLING_STOCK_CACHE_BUDGET_BYTES[profile.tier]);
        const assetScene = { mode: sceneMode, stationId, balaiYasaId: byFacility?.id ?? null };
        const initialNeeds = collectScene3DRollingStock(game, assetScene);
        const blockingLimit = Math.max(
          initialNeeds.visible.length,
          BLOCKING_SPEC_LIMIT[profile.tier]
        );
        const blockingSpecs = [...initialNeeds.visible, ...initialNeeds.upcoming].slice(
          0,
          blockingLimit
        );
        pinRollingStockSpecs(blockingSpecs);
        emitProgress({
          stage: 'rolling_stock',
          percent: 48,
          label: 'Memuat Aset 3D Sarana (Blender GLB)',
          detail:
            blockingSpecs.length > 0
              ? `${blockingSpecs.length} tipe sarana yang berada atau dijadwalkan di sini`
              : 'Belum ada kereta dijadwalkan di sini',
        });
        await Promise.all([preloadRollingStockGlbs(blockingSpecs), ensureCanvasFontsReady()]);
        if (disposed) return;

        // Stage 3: Load Blender Facility/Station GLB & assemble 3D environment
        const envLabel =
          sceneMode === 'depo'
            ? `Merakit Depo Lokomotif ${station.name}`
            : sceneMode === 'balai_yasa' && byFacility
              ? `Merakit ${byFacility.name}`
              : `Merakit ${station.name}`;
        const envDetail =
          sceneMode === 'depo'
            ? 'Memuat Los Dipo, Meja Putar (Turntable), Tangki BBM Solar & jalur stabling...'
            : sceneMode === 'balai_yasa'
              ? 'Memuat Los Utama Overhaul PA, Crane 50T, Traverser & jalur uji...'
              : 'Memuat arsitektur stasiun, rel Vignoles 1067 mm, sinyal & lingkungan kota...';

        emitProgress({
          stage: 'station_env',
          percent: 76,
          label: envLabel,
          detail: envDetail,
        });

        const glbPath =
          sceneMode === 'depo'
            ? resolveFacilityGlbPath('depo')
            : sceneMode === 'balai_yasa'
              ? resolveFacilityGlbPath('balai_yasa')
              : resolveMajorStationGlbPath(station);
        const extraNames = sceneMode === 'station' ? getExtraModels(getStationPlan(station.id)) : [];
        const [blenderShell, surroundings, ...extras] = await Promise.all([
          glbPath ? tryLoadBlenderGlb(glbPath) : null,
          sceneMode === 'station' ? loadStationSurroundings(station.id) : null,
          ...extraNames.map((name) => tryLoadBlenderGlb(`models/stations/${name}.glb`)),
        ]);
        if (disposed) return;

        const densityScale = profile.tier === 'low' ? 0.55 : profile.tier === 'ultra' ? 1.2 : 1.0;
        const stationHandle =
          sceneMode === 'depo'
            ? buildDepoScene3D(game, station, registry, {
                maxTrees: profile.maxTrees,
                blenderShell,
                densityScale,
                enableVolumetricShaders: profile.enableVolumetricShaders,
              })
            : sceneMode === 'balai_yasa' && byFacility
              ? buildBalaiYasaScene3D(game, byFacility, station, registry, {
                  maxTrees: profile.maxTrees,
                  blenderShell,
                  densityScale,
                  enableVolumetricShaders: profile.enableVolumetricShaders,
                })
              : buildStationScene3D(game, station, registry, {
                  maxTrees: profile.maxTrees,
                  blenderShell,
                  extraModels: new Map(extraNames.map((name, i) => [name, extras[i]])),
                  surroundings,
                  densityScale,
                  enablePlanarReflection: profile.enablePlanarReflection,
                  enableWaterCaustics: profile.enableWaterCaustics,
                });

        // Shared PBR GLSL enhancement uniforms (Height Volumetric Fog, Foliage SSS, Fresnel Rim, Rain Wetness)
        const sharedPbrUniforms = createSharedPbrUniforms(stationHandle.mistY ?? stationHandle.trackElevationY);
        sharedPbrUniforms.uFogHeightFalloff.value =
          station.terrain === 'highland' ? 0.028 : station.terrain === 'valley' ? 0.036 : 0.042;
        attachScenePbrShaderInjections(stationHandle.root, sharedPbrUniforms, {
          enableFoliageSss: profile.enableFoliageSss,
          enableFresnelRim: profile.enableFresnelRim,
          enablePlanarReflection: profile.enablePlanarReflection,
        });
        const planarReflection =
          profile.enablePlanarReflection && stationHandle.reflectionPlanes
            ? createPlanarReflection(renderer, sharedPbrUniforms.reflection, stationHandle.reflectionPlanes, {
                width: initW,
                height: initH,
                scale: profile.tier === 'ultra' ? 0.6 : 0.4,
                everyFrames: profile.tier === 'ultra' ? 1 : 2,
                mirrorsDryFloors: profile.tier === 'ultra',
              })
            : null;

        if (profile.tier === 'low') makeWallGlassOpaque(stationHandle.root);
        applyTextureAntialiasing(stationHandle.root, effectiveAnisotropy);
        scene.add(stationHandle.root);

        // Balanced 3-Point Tropical Lighting Rig + Warm Station Concourse Fill:
        // 1. Hemisphere Sky/Earth Bounce Light (prevents harsh flat undersides on viaducts & trees)
        const hemiLight = new THREE.HemisphereLight('#c2e6ff', '#696254', 0.82);
        scene.add(hemiLight);

        // 2. Primary Key Sun/Moon DirectionalLight with camera-target-snapped soft PCF shadows
        const sunLight = new THREE.DirectionalLight('#fff8eb', 1.8);
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
        const shadowExtent = profile.shadowFrustumRadius;
        sunLight.shadow.camera.near = 8;
        sunLight.shadow.camera.far = 260;
        sunLight.shadow.camera.left = -shadowExtent;
        sunLight.shadow.camera.right = shadowExtent;
        sunLight.shadow.camera.top = shadowExtent;
        sunLight.shadow.camera.bottom = -shadowExtent;
        sunLight.shadow.bias = -0.00035;
        sunLight.shadow.normalBias = 0.028;
        sunLight.shadow.radius = profile.shadowRadius;
        scene.add(sunLight);
        scene.add(sunLight.target);

        // 3. Soft Cool-Sky / Golden-Dusk Back-Rim DirectionalLight (zero shadow cost, sculpts stainless steel & palm silhouettes!)
        const rimLight = new THREE.DirectionalLight('#bae0ff', 0.5);
        rimLight.castShadow = false;
        scene.add(rimLight);

        // 4. Warm Station Canopy Concourse PointLight (positioned under canopy to warmly bathe evening/night platforms & trusses)
        const concourseLight = new THREE.PointLight('#ffd294', 0.35, 165, 0.72);
        concourseLight.position.set(0, stationHandle.trackElevationY + 5.8, 12);
        scene.add(concourseLight);

        // True HDR HalfFloat EffectComposer (GTAO on Ultra + Selective UnrealBloom + ACES Filmic OutputPass)
        let postComposer: ReturnType<typeof createPostProcessComposer> | null = null;
        if (profile.enablePostProcess) {
          try {
            postComposer = createPostProcessComposer(
              renderer,
              scene,
              camera,
              initW,
              initH,
              profile.pixelRatio,
              profile
            );
          } catch {
            postComposer = null;
          }
        }

        if (isLiveLayoutRebuild && savedCamRef.current) {
          camera.position.copy(savedCamRef.current.pos);
          controls.target.copy(savedCamRef.current.target);
        } else {
          const initialCam = getCameraPresetVectors(
            'overview',
            stationHandle.trackSpanWidth,
            stationHandle.trackElevationY,
            stationHandle.cameraPresets
          );
          camera.position.copy(initialCam.pos);
          controls.target.copy(initialCam.target);
        }
        controls.update();

        // Stage 4: Sync live trains
        emitProgress({
          stage: 'live_sync',
          percent: 94,
          label: 'Menyinkronkan Lalu Lintas KA',
          detail:
            sceneMode === 'depo'
              ? 'Memetakan KA perawatan P1–P12, stabling & lokomotif cadangan...'
              : sceneMode === 'balai_yasa'
                ? 'Memetakan rangkaian Overhaul PA di los Balai Yasa...'
                : 'Memetakan rangkaian aktif di peron & koridor masuk...',
        });

        const trainsGroup = new THREE.Group();
        trainsGroup.name = 'live-trains';
        scene.add(trainsGroup);

        // Fixed pre-allocated diesel exhaust mesh pool (zero per-frame allocations / GC spikes!)
        interface ExhaustPuff {
          mesh: THREE.Mesh;
          active: boolean;
          age: number;
          life: number;
          vy: number;
          vz: number;
        }
        const exhaustPool: ExhaustPuff[] = [];
        const exhaustGeo = registry.getGeometry(
          'rs:exhaust-puff',
          () => new THREE.DodecahedronGeometry(0.42, 0)
        );
        const exhaustMat = registry.getStdMaterial('rs:exhaust-mat', {
          color: '#cbd5e1',
          transparent: true,
          opacity: 0.34,
          roughness: 1,
          depthWrite: false,
        });
        if (profile.enableDieselExhaust && profile.maxExhaustPuffs > 0) {
          for (let i = 0; i < profile.maxExhaustPuffs; i++) {
            const puffMesh = new THREE.Mesh(exhaustGeo, exhaustMat);
            puffMesh.visible = false;
            puffMesh.castShadow = false;
            puffMesh.receiveShadow = false;
            trainsGroup.add(puffMesh);
            exhaustPool.push({
              mesh: puffMesh,
              active: false,
              age: 0,
              life: 1.45,
              vy: 2.4,
              vz: 0,
            });
          }
        }
        let exhaustEmitAccum = 0;
        let frameCount = 0;

        // Desktop Native WASD / Arrow / Q / E keyboard camera movement
        const heldKeys = new Set<string>();
        const onKeyDown = (e: KeyboardEvent) => {
          const target = e.target as HTMLElement | null;
          if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
            return;
          }
          const k = e.key.toLowerCase();
          if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
            heldKeys.add(k);
          }
        };
        const onKeyUp = (e: KeyboardEvent) => {
          heldKeys.delete(e.key.toLowerCase());
        };
        const onWindowBlur = () => heldKeys.clear();
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('blur', onWindowBlur);

        const activeVisuals = new Map<string, ActiveTrainVisual>();

        // A short press without a drag picks the train under it; drags stay with the orbit camera
        const canvas = renderer.domElement;
        const picker = new TrainPicker();
        const press = { id: -1, x: 0, y: 0, timeMs: 0 };
        let lastHoverMs = 0;
        const pickAt = (e: PointerEvent) => {
          const rect = canvas.getBoundingClientRect();
          return picker.pick(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            1 - ((e.clientY - rect.top) / rect.height) * 2,
            camera,
            activeVisuals.values(),
            e.pointerType === 'mouse' ? PICK_SLACK_MOUSE : PICK_SLACK_TOUCH,
            stationHandle.root
          );
        };
        const onPointerDown = (e: PointerEvent) => {
          // A second finger starts a pinch, which is never a pick
          press.id = e.isPrimary && e.button === 0 ? e.pointerId : -1;
          press.x = e.clientX;
          press.y = e.clientY;
          press.timeMs = e.timeStamp;
        };
        const onPointerUp = (e: PointerEvent) => {
          if (e.pointerId !== press.id) return;
          press.id = -1;
          const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
          if (moved > PICK_MAX_MOVE_PX || e.timeStamp - press.timeMs > PICK_MAX_PRESS_MS) return;
          onPickTrainRef.current?.(pickAt(e));
        };
        const onPointerHover = (e: PointerEvent) => {
          if (e.pointerType !== 'mouse' || e.buttons !== 0 || e.timeStamp - lastHoverMs < 200) return;
          lastHoverMs = e.timeStamp;
          canvas.style.cursor = pickAt(e) ? 'pointer' : '';
        };
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointerup', onPointerUp);
        canvas.addEventListener('pointermove', onPointerHover);
        const modelWaitSince = new Map<string, number>();
        let lastAssetRefreshMs = -Infinity;
        let lastStreamKey = '';
        let cancelStream: () => void = () => undefined;
        let checkedAssetRevision = getRollingStockRevision();

        /** Prefetches models of newly scheduled trains and keeps them safe from LRU eviction. */
        const refreshRollingStockAssets = (curGame: GameState) => {
          const needs = collectScene3DRollingStock(curGame, assetScene);
          const previewSpecs = previewPassRef.current?.active
            ? getConsistSpecIds(previewPassRef.current)
            : [];
          const needed = [...previewSpecs, ...needs.visible, ...needs.upcoming];
          const streamKey = needed.join(',');
          if (streamKey === lastStreamKey) return;
          lastStreamKey = streamKey;
          pinRollingStockSpecs([
            ...previewSpecs,
            ...needs.visible,
            ...needs.upcoming.slice(0, BLOCKING_SPEC_LIMIT[profile.tier]),
          ]);
          cancelStream();
          cancelStream = streamRollingStockGlbs({
            needed,
            speculative: [
              ...Object.values(curGame.trainsets).flatMap(getConsistSpecIds),
              ...(profile.tier === 'low' ? [] : [...ALL_3D_LOCO_IDS, ...ALL_3D_CARRIAGE_IDS]),
            ],
          });
        };

        /** True while a consist should stay hidden because its models are still downloading. */
        const isAwaitingModels = (trainsetId: string, specIds: string[], nowMs: number) => {
          if (specIds.every(isRollingStockSettled)) {
            modelWaitSince.delete(trainsetId);
            return false;
          }
          const since = modelWaitSince.get(trainsetId);
          if (since === undefined) {
            modelWaitSince.set(trainsetId, nowMs);
            void preloadRollingStockGlbs(specIds);
            return true;
          }
          return nowMs - since < MODEL_WAIT_LIMIT_MS;
        };
        let prevAudioPhases = new Map<string, StationTrainPhase>();
        let audioAccumSec = 0;
        let lastAppliedCamNonce = cameraPresetRef.current.nonce;
        let camLerpGoal: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
        let lastHudPushMs = 0;
        let lastTimeMs = performance.now();
        let elapsedSec = 0;
        const onVisibilityAudio = () => {
          if (document.hidden) spatialAudio.silence();
        };
        document.addEventListener('visibilitychange', onVisibilityAudio);
        const followTarget = new THREE.Vector3();
        const tmpForward = new THREE.Vector3();
        const tmpRight = new THREE.Vector3();
        const tmpMove = new THREE.Vector3();
        const tmpWorldExhaust = new THREE.Vector3();
        const tmpSunDir = new THREE.Vector3();
        const tmpGroundCol = new THREE.Color();

        const handleResize = () => {
          if (!renderer || !container) return;
          const w = Math.max(1, container.clientWidth);
          const h = Math.max(1, container.clientHeight);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          postComposer?.setSize(w, h, profile.pixelRatio);
          planarReflection?.setSize(w, h);
        };
        resizeObserver = new ResizeObserver(handleResize);
        resizeObserver.observe(container);

        // Smooth Exponential + Height Volumetric Distance Fog calibrated via Koschmieder visibility
        const baseFogDensity =
          station.terrain === 'highland'
            ? 0.0031
            : station.terrain === 'coastal'
              ? 0.0026
              : 0.0023;
        let currentWetness = initialWet;
        const shadowTexelSize = (shadowExtent * 2) / profile.shadowMapSize;
        const syncLightingAndShaders = (
          sky: ReturnType<typeof computeTropicalSkyLighting>,
          sunsetFactor: number,
          tSec: number,
          wet: number
        ) => {
          tmpSunDir.copy(sky.sunPos).normalize();
          tmpGroundCol.copy(sky.fogColor).multiplyScalar(0.75);
          const effectiveFogDensity = baseFogDensity * (1 + sky.nightFactor * 0.22 + wet * 0.52);

          scene.background = sky.fogColor;
          scene.environmentIntensity = sky.envIntensity * (1 - wet * 0.16);
          renderer!.toneMappingExposure = sky.exposure * (1 - wet * 0.04);
          skyShader.update({
            elapsedSec: tSec,
            sunDir: tmpSunDir,
            topColor: sky.skyTopColor,
            horizonColor: sky.skyHorizonColor,
            groundColor: tmpGroundCol,
            nightFactor: sky.nightFactor,
            sunsetFactor,
            cloudCoverage: Math.min(0.92, 0.48 + wet * 0.4),
          });
          if (scene.fog instanceof THREE.FogExp2) {
            scene.fog.color.copy(sky.fogColor);
            scene.fog.density = effectiveFogDensity;
          }

          // Sync shared PBR injection uniforms (Height Volumetric Fog, Mie Scattering, Foliage SSS, Fresnel Rim, Wetness)
          sharedPbrUniforms.uTime.value = tSec;
          sharedPbrUniforms.uSunDir.value.copy(tmpSunDir);
          sharedPbrUniforms.uSunColor.value.copy(sky.sunColor);
          sharedPbrUniforms.uRimColor.value.copy(sky.rimColor);
          sharedPbrUniforms.uNightFactor.value = sky.nightFactor;
          sharedPbrUniforms.uSunsetFactor.value = sunsetFactor;
          sharedPbrUniforms.uWetness.value = wet;
          sharedPbrUniforms.uFogScatterColor.value
            .copy(sky.sunColor)
            .lerp(new THREE.Color('#ffad5a'), sunsetFactor * 0.72);
          sharedPbrUniforms.uFogScatterStrength.value =
            (0.22 + sunsetFactor * 0.44 + wet * 0.16) * (1 - sky.nightFactor * 0.85);

          // Camera-target-snapped soft directional shadows (world-texel locked -> zero shadow swimming!)
          const focusX = controls ? controls.target.x : 0;
          const focusY = controls ? controls.target.y : stationHandle.trackElevationY;
          const focusZ = controls ? controls.target.z : 0;
          const snapX = Math.round(focusX / shadowTexelSize) * shadowTexelSize;
          const snapY = Math.round(focusY / shadowTexelSize) * shadowTexelSize;
          const snapZ = Math.round(focusZ / shadowTexelSize) * shadowTexelSize;
          sunLight.target.position.set(snapX, snapY, snapZ);
          sunLight.position.set(snapX + sky.sunPos.x, snapY + sky.sunPos.y, snapZ + sky.sunPos.z);
          sunLight.target.updateMatrixWorld();

          sunLight.color.copy(sky.sunColor);
          sunLight.intensity = sky.sunIntensity * (1 - wet * 0.28);
          hemiLight.color.copy(sky.hemiSkyColor);
          hemiLight.groundColor.copy(sky.hemiGroundColor);
          hemiLight.intensity = sky.hemiIntensity * (1 - wet * 0.1);
          rimLight.position.copy(sky.rimPos);
          rimLight.color.copy(sky.rimColor);
          rimLight.intensity = sky.rimIntensity;
          concourseLight.intensity = sky.concourseLightIntensity * (1 + wet * 0.25);

          stationHandle.setNightFactor(sky.nightFactor);
          stationHandle.updateShaders?.({
            elapsedSec: tSec,
            sunDir: tmpSunDir,
            sunColor: sky.sunColor,
            skyColor: sky.skyHorizonColor,
            fogColor: sky.fogColor,
            fogDensity: effectiveFogDensity,
            nightFactor: sky.nightFactor,
            sunsetFactor,
            wetness: wet,
          });
        };

        scene.fog = new THREE.FogExp2(initialLight.fogColor, baseFogDensity);
        syncLightingAndShaders(initialLight, initialSunset, 0, currentWetness);
        await waitFrame();
        if (disposed || renderer.getContext().isContextLost()) return;

        // Pre-compile GLSL shaders asynchronously (KHR_parallel_shader_compile) to avoid 2s GPU TDR stall
        if (typeof renderer.compileAsync === 'function') {
          try {
            await renderer.compileAsync(scene, camera);
          } catch {
            // Fallback to normal first-frame compile
          }
          if (disposed || renderer.getContext().isContextLost()) return;
        }

        if (postComposer) {
          try {
            postComposer.render(scene, camera, {
              nightFactor: initialLight.nightFactor,
              sunsetFactor: initialSunset,
              wetness: currentWetness,
            });
          } catch {
            postComposer.dispose();
            postComposer = null;
            renderer.render(scene, camera);
          }
        } else {
          renderer.render(scene, camera);
        }
        await waitFrame();
        if (disposed) return;

        emitProgress({
          stage: 'ready',
          percent: 100,
          label:
            sceneMode === 'depo'
              ? 'Depo Lokomotif Siap'
              : sceneMode === 'balai_yasa'
                ? 'Balai Yasa Siap'
                : 'Stasiun Siap',
          detail:
            sceneMode === 'depo'
              ? `Depo ${station.name} (${station.code}) aktif`
              : sceneMode === 'balai_yasa' && byFacility
                ? `${byFacility.name} aktif`
                : `${station.name} (${station.code}) aktif`,
        });

        const animate = (nowMs: number) => {
          if (disposed || !renderer || !controls) return;
          rafId = window.requestAnimationFrame(animate);

          const dtSec = Math.min(0.08, Math.max(0.001, (nowMs - lastTimeMs) / 1000));
          lastTimeMs = nowMs;
          elapsedSec += dtSec;

          const curGame = useGameStore.getState().game;
          if (!curGame || !curGame.stations[stationId]) return;

          // Smoothly transition tropical rain wetness (0 <-> 1)
          const targetWet = weatherModeRef.current === 'rain' ? 1 : 0;
          currentWetness += (targetWet - currentWetness) * (1 - Math.exp(-3.2 * dtSec));
          if (Math.abs(targetWet - currentWetness) < 0.003) currentWetness = targetWet;

          // 1. Update 3-Point Day/Night lighting, Dynamic Sky PMREM, PBR shaders, shadows & fog
          const sky = computeTropicalSkyLighting(curGame.simTimeSec);
          const sunsetFactor = computeSunsetFactor(curGame.simTimeSec);
          const curHour = (((curGame.simTimeSec % 86400) + 86400) % 86400) / 3600;
          const hourDelta = Math.min(Math.abs(curHour - lastPmremHour), 24 - Math.abs(curHour - lastPmremHour));
          if (hourDelta >= 0.45 || weatherModeRef.current !== lastPmremWeather) {
            const nextPmrem = createDynamicSkyPmremTexture(renderer, sky, sunsetFactor, currentWetness);
            if (nextPmrem) {
              envRenderTarget?.dispose();
              envRenderTarget = nextPmrem;
              scene.environment = nextPmrem.texture;
              lastPmremHour = curHour;
              lastPmremWeather = weatherModeRef.current;
            }
          }

          skyDome.position.copy(camera.position);
          syncLightingAndShaders(sky, sunsetFactor, elapsedSec, currentWetness);

          // 2. Sync live simulation trains + optional preview pass-by train
          const liveList =
            sceneMode === 'depo'
              ? computeDepoLiveTrains(curGame, stationId)
              : sceneMode === 'balai_yasa' && byFacility
                ? computeBalaiYasaLiveTrains(curGame, byFacility.id)
                : computeStationLiveTrains(curGame, stationId);
          // A longer line on the +Z side shows trains further away
          const trainsToZ = stationHandle.trainsToZ ?? STATION_3D_CORRIDOR_HALF_M;
          if (sceneMode === 'station' && trainsToZ !== STATION_3D_CORRIDOR_HALF_M) {
            for (const train of liveList) {
              if (train.positionZ > 0) train.positionZ *= trainsToZ / STATION_3D_CORRIDOR_HALF_M;
            }
          }
          const preview = previewPassRef.current;
          if (nowMs - lastAssetRefreshMs > ASSET_REFRESH_MS) {
            lastAssetRefreshMs = nowMs;
            refreshRollingStockAssets(curGame);
          }
          if (sceneMode === 'station' && preview && preview.active) {
            // Hold the pass-by at the corridor edge until its models are ready
            if (activeVisuals.has(preview.trainsetId)) {
              advancePreviewPass(preview, dtSec, stationHandle.bufferStopZ !== undefined);
            }
            if (preview.positionZ > trainsToZ + 45 || preview.positionZ < -STATION_3D_CORRIDOR_HALF_M - 45) {
              preview.active = false;
            } else {
              const isDwelling = preview.speedMs === 0;
              liveList.push({
                trainsetId: preview.trainsetId,
                code: preview.code,
                name: preview.name,
                routeName: preview.routeName,
                livery: preview.livery,
                locoSpecId: preview.locoSpecId,
                carriageSpecIds: preview.carriageSpecIds,
                status: isDwelling ? 'boarding' : 'running',
                trackIndex: preview.trackIndex,
                isDepotSiding: false,
                phase: isDwelling ? 'stopped' : 'preview',
                positionZ: preview.positionZ,
                directionSign: preview.directionSign,
                speedKmh: Math.round(preview.speedMs * 3.6),
                distanceM: Math.round(Math.abs(preview.positionZ)),
                isStopping: false,
                statusLabel: isDwelling ? 'Pratinjau di Peron' : 'Pratinjau Melintas',
              });
            }
          }

          const occupiedTracks = new Set<number>();
          const approachingTracks = new Set<number>();
          const seenIds = new Set<string>();
          // A model or LOD arrived since the last check: rebuild at most one consist per frame
          const assetRevision = getRollingStockRevision();
          let canRebuildForAssets = assetRevision !== checkedAssetRevision;
          let rebuildsPending = false;

          for (const st of liveList) {
            seenIds.add(st.trainsetId);
            if (!st.isDepotSiding && !st.isFreightSiding) {
              if (st.phase === 'approaching' && st.distanceM > 70) {
                approachingTracks.add(st.trackIndex);
              } else {
                occupiedTracks.add(st.trackIndex);
              }
            }

            const slot = st.isDepotSiding
              ? stationHandle.trackSlots.get(0) ?? stationHandle.trackSlots.get(1)
              : st.isFreightSiding
                ? stationHandle.trackSlots.get(-1) ?? stationHandle.trackSlots.get(1)
                : stationHandle.trackSlots.get(st.trackIndex) ?? stationHandle.trackSlots.get(1);
            const baseTrackX = slot?.x ?? 0;
            const trackY = stationHandle.trackElevationY + (slot?.elevationY ?? 0);
            const sampleTrackXForThis = st.isFreightSiding ? undefined : stationHandle.sampleTrackX;
            const initialTrackX = sampleTrackXForThis
              ? sampleTrackXForThis(st.trackIndex, st.positionZ, st.isDepotSiding)
              : baseTrackX;

            const consistSig = `${st.livery}|${st.locoSpecId}|${st.secondaryLocoSpecId ?? ''}|${st.carriageSpecIds.join(',')}|${st.routeName}|${getPaintSignature(st)}`;
            let visual = activeVisuals.get(st.trainsetId);

            const isFirstBuild = !visual;
            let needsBuild = !visual || visual.consistSig !== consistSig;
            if (visual && !needsBuild && assetRevision !== checkedAssetRevision) {
              const assets = getSpecsRevision(visual.specIds);
              if (assets.revision > visual.assetRevision) {
                if (canRebuildForAssets && !assets.busy) {
                  canRebuildForAssets = false;
                  needsBuild = true;
                } else {
                  rebuildsPending = true;
                }
              }
            }

            const specIds = needsBuild ? getConsistSpecIds(st) : [];
            if (needsBuild && !isAwaitingModels(st.trainsetId, specIds, nowMs)) {
              const previousZ = visual?.consistSig === consistSig ? visual.currentZ : st.positionZ;
              const handle = buildTrainConsist3D(
                {
                  locoSpecId: st.locoSpecId,
                  secondaryLocoSpecId: st.secondaryLocoSpecId ?? null,
                  carriageSpecIds: st.carriageSpecIds,
                  livery: st.livery,
                  carriagePaints: st.carriagePaints,
                  locoPaint: st.trainPaint ?? null,
                  trainLabel: st.routeName !== 'Tanpa Relasi' ? st.routeName : st.name,
                },
                registry
              );
              attachScenePbrShaderInjections(handle.group, sharedPbrUniforms, {
                enableFoliageSss: false,
                enableFresnelRim: profile.enableFresnelRim,
                isRollingStock: true,
              });
              applyTextureAntialiasing(handle.group, effectiveAnisotropy);
              handle.group.position.set(initialTrackX, trackY, st.positionZ);
              handle.group.rotation.y = st.directionSign === 1 ? 0 : Math.PI;
              if (sampleTrackXForThis) {
                handle.alignUnitsToTrackCurve(
                  initialTrackX,
                  st.positionZ,
                  st.directionSign,
                  (wz) => sampleTrackXForThis(st.trackIndex, wz, st.isDepotSiding)
                );
              }
              trainsGroup.add(handle.group);
              // Dispose the old consist last: its references keep shared templates cached until now
              if (visual) {
                trainsGroup.remove(visual.handle.group);
                visual.handle.dispose();
              }
              visual = {
                key: st.trainsetId,
                consistSig,
                specIds,
                assetRevision: getSpecsRevision(specIds).revision,
                handle,
                currentZ: previousZ,
                targetZ: st.positionZ,
                trackX: initialTrackX,
                directionSign: st.directionSign,
              };
              activeVisuals.set(st.trainsetId, visual);
            }
            if (!visual) continue;

            visual.targetZ =
              stationHandle.bufferStopZ === undefined || st.isDepotSiding || st.isFreightSiding
                ? st.positionZ
                : getTerminusTrainZ(
                    st.positionZ,
                    visual.handle.totalLengthM,
                    stationHandle.bufferStopZ,
                    STATION_3D_CORRIDOR_HALF_M
                  );
            visual.directionSign = st.directionSign;

            if (isFirstBuild) visual.currentZ = visual.targetZ;
            // Smooth interpolation so movement is buttery 60 FPS across simulation ticks
            const prevZ = visual.currentZ;
            const snapJump = Math.abs(visual.targetZ - visual.currentZ) > 95;
            if (snapJump || st.phase === 'preview') {
              visual.currentZ = visual.targetZ;
            } else {
              const alpha = 1 - Math.exp(-8.5 * dtSec);
              visual.currentZ += (visual.targetZ - visual.currentZ) * alpha;
            }

            const trackX = sampleTrackXForThis
              ? sampleTrackXForThis(st.trackIndex, visual.currentZ, st.isDepotSiding)
              : baseTrackX;
            visual.trackX = trackX;

            visual.handle.group.position.x = trackX;
            visual.handle.group.position.y = trackY;
            visual.handle.group.position.z = visual.currentZ;
            visual.handle.group.rotation.y = visual.directionSign === 1 ? 0 : Math.PI;
            if (sampleTrackXForThis) {
              visual.handle.alignUnitsToTrackCurve(
                trackX,
                visual.currentZ,
                visual.directionSign,
                (wz) => sampleTrackXForThis(st.trackIndex, wz, st.isDepotSiding)
              );
            }

            const deltaZ = (visual.currentZ - prevZ) * visual.directionSign;
            const distSq = camera.position.distanceToSquared(visual.handle.group.position);
            if (distSq <= profile.wheelLodDistanceM * profile.wheelLodDistanceM) {
              visual.handle.updateWheels(deltaZ);
            }
            const settled = Math.abs(visual.targetZ - visual.currentZ) < 0.3;
            const platformSide = slot?.platformSide ?? 0;
            motionState.doorsOpen =
              settled && platformSide !== 0 && st.phase === 'stopped' && DWELL_STATUSES.has(st.status);
            motionState.platformSide = (platformSide * visual.directionSign) as PlatformSide;
            motionState.pantographUp =
              stationHandle.isElectrified === true && !st.isDepotSiding && !st.isFreightSiding;
            visual.handle.updateMotion(dtSec, motionState);
            visual.handle.updateRunningText(dtSec);
            visual.handle.setNightFactor(sky.nightFactor, profile.enableHeadlightBeams);
          }
          if (!rebuildsPending) checkedAssetRevision = assetRevision;

          // Zero-allocation pooled diesel exhaust puffs (Desktop High/Ultra)
          if (profile.enableDieselExhaust && exhaustPool.length > 0) {
            exhaustEmitAccum += dtSec;
            if (exhaustEmitAccum >= 0.24) {
              exhaustEmitAccum = 0;
              for (const vis of activeVisuals.values()) {
                if (vis.handle.isElectric) continue;
                const slotPuff = exhaustPool.find((p) => !p.active);
                if (!slotPuff) break;
                tmpWorldExhaust
                  .copy(vis.handle.exhaustAnchorLocal)
                  .applyMatrix4(vis.handle.group.matrixWorld);
                slotPuff.mesh.position.copy(tmpWorldExhaust);
                slotPuff.mesh.scale.setScalar(0.55);
                slotPuff.mesh.visible = true;
                slotPuff.active = true;
                slotPuff.age = 0;
                slotPuff.life = 1.45;
                slotPuff.vy = 2.4;
                slotPuff.vz = -vis.directionSign * 2.2;
              }
            }
            for (let i = 0; i < exhaustPool.length; i++) {
              const p = exhaustPool[i];
              if (!p.active) continue;
              p.age += dtSec;
              if (p.age >= p.life) {
                p.active = false;
                p.mesh.visible = false;
                continue;
              }
              const t = p.age / p.life;
              p.mesh.position.y += p.vy * dtSec;
              p.mesh.position.z += p.vz * dtSec;
              p.mesh.scale.setScalar(0.55 + t * 2.1);
            }
          }

          // Smooth camera pan, elevation, zoom & orbit (keyboard WASD/QE + on-screen 3D corner controls)
          const uiMoves = externalMoveControlsRef.current?.current;
          const hasMoveInput = heldKeys.size > 0 || Boolean(uiMoves && uiMoves.size > 0);
          if (hasMoveInput) {
            camLerpGoal = null;
            camera.getWorldDirection(tmpForward);
            tmpForward.y = 0;
            if (tmpForward.lengthSq() > 1e-4) tmpForward.normalize();
            tmpRight.crossVectors(tmpForward, camera.up).normalize();
            tmpMove.set(0, 0, 0);
            if (heldKeys.has('w') || heldKeys.has('arrowup') || uiMoves?.has('forward')) tmpMove.add(tmpForward);
            if (heldKeys.has('s') || heldKeys.has('arrowdown') || uiMoves?.has('backward')) tmpMove.sub(tmpForward);
            if (heldKeys.has('d') || heldKeys.has('arrowright') || uiMoves?.has('right')) tmpMove.add(tmpRight);
            if (heldKeys.has('a') || heldKeys.has('arrowleft') || uiMoves?.has('left')) tmpMove.sub(tmpRight);
            const panStep = 44 * dtSec;
            if (tmpMove.lengthSq() > 0) {
              tmpMove.normalize().multiplyScalar(panStep);
              camera.position.add(tmpMove);
              controls.target.add(tmpMove);
            }
            if (heldKeys.has('e') || uiMoves?.has('up')) {
              const lift = 24 * dtSec;
              camera.position.y = Math.min(130, camera.position.y + lift);
              controls.target.y = Math.min(80, controls.target.y + lift * 0.35);
            }
            if (heldKeys.has('q') || uiMoves?.has('down')) {
              const drop = 24 * dtSec;
              camera.position.y = Math.max(3.5, camera.position.y - drop);
              controls.target.y = Math.max(0.5, controls.target.y - drop * 0.35);
            }
            if (uiMoves?.has('zoom_in') || uiMoves?.has('zoom_out')) {
              tmpMove.copy(camera.position).sub(controls.target);
              const curDist = tmpMove.length();
              const zoomFactor = uiMoves.has('zoom_in') ? Math.max(0.5, 1 - 1.15 * dtSec) : 1 + 1.15 * dtSec;
              const nextDist = Math.max(
                controls.minDistance,
                Math.min(controls.maxDistance, curDist * zoomFactor)
              );
              if (curDist > 1e-4) {
                tmpMove.multiplyScalar(nextDist / curDist);
                camera.position.copy(controls.target).add(tmpMove);
              }
            }
            if (uiMoves?.has('rotate_left') || uiMoves?.has('rotate_right')) {
              const rotAngle = (uiMoves.has('rotate_left') ? 1 : -1) * 1.15 * dtSec;
              tmpMove.copy(camera.position).sub(controls.target);
              const cosA = Math.cos(rotAngle);
              const sinA = Math.sin(rotAngle);
              const nx = tmpMove.x * cosA - tmpMove.z * sinA;
              const nz = tmpMove.x * sinA + tmpMove.z * cosA;
              tmpMove.x = nx;
              tmpMove.z = nz;
              camera.position.copy(controls.target).add(tmpMove);
            }
          }

          // Remove trains that left the visible corridor & dispose dynamic per-consist materials
          for (const [id, vis] of activeVisuals.entries()) {
            if (!seenIds.has(id)) {
              trainsGroup.remove(vis.handle.group);
              vis.handle.dispose();
              activeVisuals.delete(id);
            }
          }
          if (modelWaitSince.size > 0) {
            for (const id of modelWaitSince.keys()) {
              if (!seenIds.has(id)) modelWaitSince.delete(id);
            }
          }

          stationHandle.updateSignalOccupancy(occupiedTracks, approachingTracks);

          // 2b. Synchronize 3D Station Spatial Audio (10 Hz):
          //     station_ambience, diesel locomotive train_idle, arrival, LS passthrough & departure!
          audioAccumSec += dtSec;
          if (audioAccumSec >= 0.1) {
            audioAccumSec = 0;
            const snap = compute3DStationAudioSnapshot({
              liveTrains: liveList,
              cameraPos: camera.position,
              sceneMode,
              prevPhases: prevAudioPhases,
            });
            prevAudioPhases = snap.nextPhases;
            spatialAudio.update(snap.frame);
            for (const ev of snap.events) {
              if (ev.kind === 'arrival') {
                sfx.playTrainArrival(ev.volume, { pan: ev.pan });
              } else if (ev.kind === 'passthrough') {
                sfx.playTrainPassThrough(ev.volume, {
                  fadeInSec: ev.isPreview ? 1.4 : 1.8,
                  fadeOutSec: 2.4,
                  pan: ev.pan,
                  force: Boolean(ev.isPreview),
                });
              } else if (ev.kind === 'departure') {
                sfx.playDepartureSemboyanSequence(false, {
                  isLocomotive: ev.isLocomotive,
                  locoSpecId: ev.locoSpecId,
                  volume: ev.volume,
                  pan: ev.pan,
                });
              }
            }
          }

          // 3. Camera preset or live train follow
          if (cameraPresetRef.current.nonce !== lastAppliedCamNonce) {
            lastAppliedCamNonce = cameraPresetRef.current.nonce;
            if (cameraPresetRef.current.preset !== 'follow') {
              camLerpGoal = getCameraPresetVectors(
                cameraPresetRef.current.preset,
                stationHandle.trackSpanWidth,
                stationHandle.trackElevationY,
                stationHandle.cameraPresets
              );
            }
          }

          const followId = followTrainIdRef.current;
          if (followId && activeVisuals.has(followId)) {
            const targetVis = activeVisuals.get(followId)!;
            followTarget.set(
              targetVis.trackX,
              targetVis.handle.group.position.y + 2.4,
              targetVis.currentZ
            );
            controls.target.lerp(followTarget, 1 - Math.exp(-5.5 * dtSec));
            camLerpGoal = null;
          } else if (camLerpGoal) {
            const k = 1 - Math.exp(-6.0 * dtSec);
            camera.position.lerp(camLerpGoal.pos, k);
            controls.target.lerp(camLerpGoal.target, k);
            if (
              camera.position.distanceTo(camLerpGoal.pos) < 0.35 &&
              controls.target.distanceTo(camLerpGoal.target) < 0.35
            ) {
              camLerpGoal = null;
            }
          }

          controls.update();
          frameCount++;
          if (
            profile.shadowUpdateIntervalFrames > 1 &&
            frameCount % profile.shadowUpdateIntervalFrames === 0
          ) {
            renderer.shadowMap.needsUpdate = true;
          }
          if (renderer.getContext().isContextLost()) return;
          planarReflection?.update(scene, camera, controls.target, currentWetness, dtSec);
          if (postComposer) {
            try {
              postComposer.render(scene, camera, {
                nightFactor: sky.nightFactor,
                sunsetFactor,
                wetness: currentWetness,
              });
            } catch {
              postComposer.dispose();
              postComposer = null;
              renderer.render(scene, camera);
            }
          } else {
            renderer.render(scene, camera);
          }

          // Throttle React HUD & 3D PIDS departure board refreshes to ~4 Hz
          if (nowMs - lastHudPushMs > 250) {
            lastHudPushMs = nowMs;
            stationHandle.updateScheduleBoards?.(curGame);
            onLiveTrainsUpdateRef.current(liveList);
          }
        };

        rafId = window.requestAnimationFrame(animate);

        return () => {
          savedCamRef.current = {
            sceneKey: curSceneKey,
            pos: camera.position.clone(),
            target: controls ? controls.target.clone() : new THREE.Vector3(),
          };
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          window.removeEventListener('blur', onWindowBlur);
          document.removeEventListener('visibilitychange', onVisibilityAudio);
          spatialAudio.silence();
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointerup', onPointerUp);
          canvas.removeEventListener('pointermove', onPointerHover);
          renderer?.domElement.removeEventListener('webglcontextlost', onContextLost);
          renderer?.domElement.removeEventListener('webglcontextrestored', onContextRestored);
          cancelStream();
          pinRollingStockSpecs([]);
          for (const vis of activeVisuals.values()) {
            vis.handle.dispose();
          }
          activeVisuals.clear();
          stationHandle.disposeExtras?.();
          stationHandle.root.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh)) return;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of mats) {
              if (mat instanceof THREE.ShaderMaterial) {
                mat.dispose();
              }
            }
          });
          postComposer?.dispose();
          planarReflection?.dispose();
          envRenderTarget?.dispose();
          skyShader.material.dispose();
        };
      } catch (err) {
        if (!disposed) {
          setWebglError(
            err instanceof Error
              ? err.message
              : 'WebGL 3D tidak tersedia pada perangkat atau peramban ini.'
          );
          onLoadProgressRef.current({
            stage: 'ready',
            percent: 100,
            label: 'WebGL Tidak Tersedia',
            detail: 'Perangkat tidak mendukung konteks WebGL.',
          });
        }
      }
    };

    let detachKeyboard: (() => void) | undefined;
    void boot().then((fn) => {
      detachKeyboard = fn;
    });

    return () => {
      disposed = true;
      detachKeyboard?.();
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      controls?.dispose();
      registry.dispose();
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      }
    };
  }, [stationId, sceneMode, balaiYasaId, sceneLayoutKey, qualityMode, retryNonce]);

  return (
    <div className="st3d-canvas-host">
      <div ref={mountRef} className="st3d-canvas-host" />
      {webglError && (
        <div
          className="st3d-error-fallback"
          role="alert"
          style={{ position: 'absolute', inset: 0, zIndex: 20 }}
        >
          <strong>Tampilan 3D Tidak Tersedia</strong>
          <p>{webglError}</p>
          <button
            type="button"
            className="game-btn primary"
            style={{ marginTop: 10 }}
            onClick={() => setRetryNonce((n) => n + 1)}
          >
            Muat Ulang 3D
          </button>
        </div>
      )}
    </div>
  );
}
