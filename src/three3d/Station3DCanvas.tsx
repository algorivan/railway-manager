import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { LiveryStyle } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { isDesktopNativeApp } from '../utils/nativePlatform';
import { AssetRegistry3D } from './assetRegistry';
import { preloadRollingStockGlbs, tryLoadBlenderGlb } from './glbLoader';
import { resolveGraphicsProfile, type GraphicsQualityMode } from './graphicsProfile';
import { computeStationLiveTrains, STATION_3D_CORRIDOR_HALF_M } from './liveTrainSync';
import {
  ALL_3D_CARRIAGE_IDS,
  ALL_3D_LOCO_IDS,
  buildTrainConsist3D,
  type TrainConsist3DHandle,
} from './rollingStock3D';
import { buildStationScene3D, resolveMajorStationGlbPath } from './stationScene3D';
import {
  applyTextureAntialiasing,
  computeTropicalSkyLighting,
} from './surfaceGradientAndLighting';
import type {
  CameraPresetId,
  Station3DLoadProgress,
  StationLiveTrainTrackState,
} from './types';

export interface Station3DCanvasProps {
  stationId: string;
  qualityMode: GraphicsQualityMode;
  cameraPreset: CameraPresetId;
  cameraPresetNonce: number;
  followTrainId: string | null;
  previewPassNonce: number;
  onLoadProgress: (progress: Station3DLoadProgress) => void;
  onLiveTrainsUpdate: (trains: StationLiveTrainTrackState[]) => void;
}

interface ActiveTrainVisual {
  key: string;
  consistSig: string;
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
  qualityMode,
  cameraPreset,
  cameraPresetNonce,
  followTrainId,
  previewPassNonce,
  onLoadProgress,
  onLiveTrainsUpdate,
}: Station3DCanvasProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const cameraPresetRef = useRef<{ preset: CameraPresetId; nonce: number }>({
    preset: cameraPreset,
    nonce: cameraPresetNonce,
  });
  const followTrainIdRef = useRef<string | null>(followTrainId);
  const previewPassRef = useRef<PreviewPassState | null>(null);
  const lastPreviewNonceRef = useRef<number>(previewPassNonce);
  const onLoadProgressRef = useRef(onLoadProgress);
  const onLiveTrainsUpdateRef = useRef(onLiveTrainsUpdate);

  onLoadProgressRef.current = onLoadProgress;
  onLiveTrainsUpdateRef.current = onLiveTrainsUpdate;
  followTrainIdRef.current = followTrainId;

  useEffect(() => {
    cameraPresetRef.current = { preset: cameraPreset, nonce: cameraPresetNonce };
  }, [cameraPreset, cameraPresetNonce]);

  useEffect(() => {
    if (previewPassNonce === lastPreviewNonceRef.current) return;
    lastPreviewNonceRef.current = previewPassNonce;

    const g = useGameStore.getState().game;
    const ownedTrains = g ? Object.values(g.trainsets) : [];
    const sample = ownedTrains[0];
    previewPassRef.current = {
      active: true,
      trainsetId: '__preview_ka__',
      code: sample?.code ?? 'KA 01',
      name: sample?.name ?? 'Argo Parahyangan Pratinjau',
      routeName: 'Pratinjau Rangkaian 3D',
      livery: sample?.livery ?? 'modern',
      locoSpecId: sample?.locoSpecId ?? 'CC206',
      carriageSpecIds:
        sample && sample.carriageSpecIds.length > 0
          ? [...sample.carriageSpecIds]
          : ['K1_EXEC', 'K1_EXEC', 'M1_DINING', 'K1_LUXURY', 'P_POWER'],
      trackIndex: 1,
      positionZ: -STATION_3D_CORRIDOR_HALF_M,
      directionSign: 1,
      speedMs: 24, // ~86 km/h smooth visual cruise
    };
  }, [previewPassNonce]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let controls: OrbitControls | null = null;
    let resizeObserver: ResizeObserver | null = null;
    const registry = new AssetRegistry3D();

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
        onLoadProgressRef.current({
          stage: 'engine',
          percent: 18,
          label: 'Menginisialisasi Engine 3D',
          detail: 'Menyiapkan WebGL renderer & pencahayaan dinamis...',
        });
        await waitFrame();
        if (disposed) return;

        const game = useGameStore.getState().game;
        const station = game?.stations[stationId];
        if (!game || !station) return;

        const isMobile = window.innerWidth < 820;
        const profile = resolveGraphicsProfile(qualityMode, {
          isMobileViewport: isMobile,
          isDesktopNative: isDesktopNativeApp(),
          devicePixelRatio: window.devicePixelRatio || 1,
        });

        renderer = new THREE.WebGLRenderer({
          antialias: profile.antialias,
          powerPreference: 'high-performance',
          alpha: false,
        });
        renderer.setPixelRatio(profile.pixelRatio);
        renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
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
          if (!disposed) {
            setWebglError('Konteks GPU WebGL terputus sementara (mode hemat/sleep). Silakan tutup dan buka kembali Stasiun 3D.');
          }
        };
        const onContextRestored = () => {
          if (!disposed) setWebglError(null);
        };
        renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
        renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

        const scene = new THREE.Scene();

        // Lightweight procedural PMREM environment map (~1ms once) so gleaming INKA stainless steel
        // (metallic 0.92), glossy KAI clearcoat paint, and polished R54 steel rails reflect true light!
        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        const envRenderTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
        scene.environment = envRenderTarget.texture;
        pmremGenerator.dispose();

        // Smooth Horizon Atmospheric Sky Gradient Dome blended seamlessly into FogExp2
        const skyUniforms = {
          topColor: { value: new THREE.Color('#64b5f6') },
          horizonColor: { value: new THREE.Color('#d9eaf4') },
          groundColor: { value: new THREE.Color('#94a3b8') },
        };
        const skyDomeGeo = registry.getGeometry('st:sky-dome', () => new THREE.SphereGeometry(780, 20, 14));
        const skyDomeMat = new THREE.ShaderMaterial({
          uniforms: skyUniforms,
          side: THREE.BackSide,
          depthWrite: false,
          fog: false,
          vertexShader: `
            varying vec3 vWorldPos;
            void main() {
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWorldPos = wp.xyz;
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: `
            uniform vec3 topColor;
            uniform vec3 horizonColor;
            uniform vec3 groundColor;
            varying vec3 vWorldPos;
            void main() {
              float h = normalize(vWorldPos).y;
              vec3 col = h >= 0.0
                ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.55))
                : mix(horizonColor, groundColor, clamp(-h * 3.0, 0.0, 1.0));
              gl_FragColor = vec4(col, 1.0);
            }
          `,
        });
        const skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
        scene.add(skyDome);

        const camera = new THREE.PerspectiveCamera(
          46,
          Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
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

        // Stage 2: Preload Blender-exported rolling stock .glb assets
        onLoadProgressRef.current({
          stage: 'rolling_stock',
          percent: 48,
          label: 'Memuat Aset 3D Sarana (Blender GLB)',
          detail: `${ALL_3D_LOCO_IDS.length} Lokomotif & ${ALL_3D_CARRIAGE_IDS.length} tipe gerbong siap dirakit`,
        });
        await preloadRollingStockGlbs([...ALL_3D_LOCO_IDS, ...ALL_3D_CARRIAGE_IDS]);
        if (disposed) return;

        // Stage 3: Load Blender Station GLB (Gambir or any Stasiun Besar style) & assemble scene
        onLoadProgressRef.current({
          stage: 'station_env',
          percent: 76,
          label: `Merakit ${station.name}`,
          detail: 'Memuat arsitektur stasiun, rel Vignoles 1067 mm, sinyal & lingkungan kota...',
        });
        const stationGlbPath = resolveMajorStationGlbPath(station);
        const blenderShell = stationGlbPath ? await tryLoadBlenderGlb(stationGlbPath) : null;
        if (disposed) return;

        const densityScale = profile.tier === 'low' ? 0.55 : profile.tier === 'ultra' ? 1.2 : 1.0;
        const stationHandle = buildStationScene3D(game, station, registry, {
          maxTrees: profile.maxTrees,
          blenderShell,
          densityScale,
        });
        applyTextureAntialiasing(stationHandle.root, effectiveAnisotropy);
        scene.add(stationHandle.root);

        // Balanced 3-Point Tropical Lighting Rig + Warm Station Concourse Fill:
        // 1. Hemisphere Sky/Earth Bounce Light (prevents harsh flat undersides on viaducts & trees)
        const hemiLight = new THREE.HemisphereLight('#c2e6ff', '#696254', 0.88);
        scene.add(hemiLight);

        // 2. Primary Key Sun/Moon DirectionalLight with soft antialiased PCF shadows
        const sunLight = new THREE.DirectionalLight('#fff8eb', 1.9);
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
        sunLight.shadow.camera.near = 10;
        sunLight.shadow.camera.far = 270;
        sunLight.shadow.camera.left = -125;
        sunLight.shadow.camera.right = 125;
        sunLight.shadow.camera.top = 125;
        sunLight.shadow.camera.bottom = -125;
        sunLight.shadow.bias = -0.0004;
        sunLight.shadow.normalBias = 0.032;
        sunLight.shadow.radius = profile.shadowRadius;
        scene.add(sunLight);

        // 3. Soft Cool-Sky / Golden-Dusk Back-Rim DirectionalLight (zero shadow cost, sculpts stainless steel & palm silhouettes!)
        const rimLight = new THREE.DirectionalLight('#bae0ff', 0.52);
        rimLight.castShadow = false;
        scene.add(rimLight);

        // 4. Warm Station Canopy Concourse PointLight (gently illuminates evening/night platforms & trains)
        const concourseLight = new THREE.PointLight('#ffcf87', 0.35, 130, 1.5);
        concourseLight.position.set(0, stationHandle.trackElevationY + 11.5, 0);
        scene.add(concourseLight);

        const initialCam = getCameraPresetVectors(
          'overview',
          stationHandle.trackSpanWidth,
          stationHandle.trackElevationY,
          stationHandle.cameraPresets
        );
        camera.position.copy(initialCam.pos);
        controls.target.copy(initialCam.target);
        controls.update();

        // Stage 4: Sync live trains
        onLoadProgressRef.current({
          stage: 'live_sync',
          percent: 94,
          label: 'Menyinkronkan Lalu Lintas KA',
          detail: 'Memetakan rangkaian aktif di peron & koridor masuk...',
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
        let lastAppliedCamNonce = cameraPresetRef.current.nonce;
        let camLerpGoal: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
        let lastHudPushMs = 0;
        let lastTimeMs = performance.now();
        const tmpForward = new THREE.Vector3();
        const tmpRight = new THREE.Vector3();
        const tmpMove = new THREE.Vector3();
        const tmpWorldExhaust = new THREE.Vector3();

        const handleResize = () => {
          if (!renderer || !container) return;
          const w = Math.max(1, container.clientWidth);
          const h = Math.max(1, container.clientHeight);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        };
        resizeObserver = new ResizeObserver(handleResize);
        resizeObserver.observe(container);

        // Smooth Exponential Distance Fog calibrated via Koschmieder visibility (el4cteo/blender-time-of-day)
        const baseFogDensity =
          station.terrain === 'highland'
            ? 0.0031
            : station.terrain === 'coastal'
              ? 0.0026
              : 0.0023;
        const initialLight = computeTropicalSkyLighting(game.simTimeSec);
        scene.background = initialLight.fogColor;
        scene.fog = new THREE.FogExp2(initialLight.fogColor, baseFogDensity);
        scene.environmentIntensity = initialLight.envIntensity;
        renderer.toneMappingExposure = initialLight.exposure;
        skyUniforms.topColor.value.copy(initialLight.skyTopColor);
        skyUniforms.horizonColor.value.copy(initialLight.skyHorizonColor);
        skyUniforms.groundColor.value.copy(initialLight.fogColor).multiplyScalar(0.75);
        sunLight.position.copy(initialLight.sunPos);
        sunLight.color.copy(initialLight.sunColor);
        sunLight.intensity = initialLight.sunIntensity;
        hemiLight.color.copy(initialLight.hemiSkyColor);
        hemiLight.groundColor.copy(initialLight.hemiGroundColor);
        hemiLight.intensity = initialLight.hemiIntensity;
        rimLight.position.copy(initialLight.rimPos);
        rimLight.color.copy(initialLight.rimColor);
        rimLight.intensity = initialLight.rimIntensity;
        concourseLight.intensity = initialLight.concourseLightIntensity;
        stationHandle.setNightFactor(initialLight.nightFactor);

        renderer.render(scene, camera);
        await waitFrame();
        if (disposed) return;

        onLoadProgressRef.current({
          stage: 'ready',
          percent: 100,
          label: 'Stasiun Siap',
          detail: `${station.name} (${station.code}) aktif`,
        });

        const animate = (nowMs: number) => {
          if (disposed || !renderer || !controls) return;
          rafId = window.requestAnimationFrame(animate);

          const dtSec = Math.min(0.08, Math.max(0.001, (nowMs - lastTimeMs) / 1000));
          lastTimeMs = nowMs;

          const curGame = useGameStore.getState().game;
          if (!curGame || !curGame.stations[stationId]) return;

          // 1. Update 3-Point Day/Night lighting, IBL intensity, exposure, horizon sky dome & exponential fog
          const sky = computeTropicalSkyLighting(curGame.simTimeSec);
          scene.background = sky.fogColor;
          scene.environmentIntensity = sky.envIntensity;
          renderer.toneMappingExposure = sky.exposure;
          skyUniforms.topColor.value.copy(sky.skyTopColor);
          skyUniforms.horizonColor.value.copy(sky.skyHorizonColor);
          skyUniforms.groundColor.value.copy(sky.fogColor).multiplyScalar(0.75);
          skyDome.position.copy(camera.position);
          if (scene.fog instanceof THREE.FogExp2) {
            scene.fog.color.copy(sky.fogColor);
            scene.fog.density = baseFogDensity * (1 + sky.nightFactor * 0.22);
          }
          sunLight.position.copy(sky.sunPos);
          sunLight.color.copy(sky.sunColor);
          sunLight.intensity = sky.sunIntensity;
          hemiLight.color.copy(sky.hemiSkyColor);
          hemiLight.groundColor.copy(sky.hemiGroundColor);
          hemiLight.intensity = sky.hemiIntensity;
          rimLight.position.copy(sky.rimPos);
          rimLight.color.copy(sky.rimColor);
          rimLight.intensity = sky.rimIntensity;
          concourseLight.intensity = sky.concourseLightIntensity;
          stationHandle.setNightFactor(sky.nightFactor);

          // 2. Sync live simulation trains + optional preview pass-by train
          const liveList = computeStationLiveTrains(curGame, stationId);
          const preview = previewPassRef.current;
          if (preview && preview.active) {
            preview.positionZ += preview.directionSign * preview.speedMs * dtSec;
            if (Math.abs(preview.positionZ) > STATION_3D_CORRIDOR_HALF_M + 45) {
              preview.active = false;
            } else {
              liveList.push({
                trainsetId: preview.trainsetId,
                code: preview.code,
                name: preview.name,
                routeName: preview.routeName,
                livery: preview.livery,
                locoSpecId: preview.locoSpecId,
                carriageSpecIds: preview.carriageSpecIds,
                status: 'running',
                trackIndex: preview.trackIndex,
                isDepotSiding: false,
                phase: 'preview',
                positionZ: preview.positionZ,
                directionSign: preview.directionSign,
                speedKmh: Math.round(preview.speedMs * 3.6),
                distanceM: Math.round(Math.abs(preview.positionZ)),
                isStopping: false,
                statusLabel: 'Pratinjau Melintas',
              });
            }
          }

          const occupiedTracks = new Set<number>();
          const approachingTracks = new Set<number>();
          const seenIds = new Set<string>();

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
            const sampleTrackXForThis = st.isFreightSiding ? undefined : stationHandle.sampleTrackX;
            const initialTrackX = sampleTrackXForThis
              ? sampleTrackXForThis(st.trackIndex, st.positionZ, st.isDepotSiding)
              : baseTrackX;

            const consistSig = `${st.livery}|${st.locoSpecId}|${st.secondaryLocoSpecId ?? ''}|${st.carriageSpecIds.join(',')}|${st.routeName}`;
            let visual = activeVisuals.get(st.trainsetId);

            if (!visual || visual.consistSig !== consistSig) {
              if (visual) {
                trainsGroup.remove(visual.handle.group);
                visual.handle.dispose();
              }
              const handle = buildTrainConsist3D(
                {
                  locoSpecId: st.locoSpecId,
                  secondaryLocoSpecId: st.secondaryLocoSpecId ?? null,
                  carriageSpecIds: st.carriageSpecIds,
                  livery: st.livery,
                  trainLabel: st.routeName !== 'Tanpa Relasi' ? st.routeName : st.name,
                },
                registry
              );
              applyTextureAntialiasing(handle.group, effectiveAnisotropy);
              handle.group.position.set(initialTrackX, stationHandle.trackElevationY, st.positionZ);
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
              visual = {
                key: st.trainsetId,
                consistSig,
                handle,
                currentZ: st.positionZ,
                targetZ: st.positionZ,
                trackX: initialTrackX,
                directionSign: st.directionSign,
              };
              activeVisuals.set(st.trainsetId, visual);
            }

            visual.targetZ = st.positionZ;
            visual.directionSign = st.directionSign;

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
            visual.handle.group.position.y = stationHandle.trackElevationY;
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
            visual.handle.updateRunningText(dtSec);
            visual.handle.setNightFactor(sky.nightFactor, profile.enableHeadlightBeams);
          }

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

          // Desktop keyboard smooth camera panning (WASD / Arrow / Q / E)
          if (heldKeys.size > 0) {
            camLerpGoal = null;
            camera.getWorldDirection(tmpForward);
            tmpForward.y = 0;
            if (tmpForward.lengthSq() > 1e-4) tmpForward.normalize();
            tmpRight.crossVectors(tmpForward, camera.up).normalize();
            tmpMove.set(0, 0, 0);
            if (heldKeys.has('w') || heldKeys.has('arrowup')) tmpMove.add(tmpForward);
            if (heldKeys.has('s') || heldKeys.has('arrowdown')) tmpMove.sub(tmpForward);
            if (heldKeys.has('d') || heldKeys.has('arrowright')) tmpMove.add(tmpRight);
            if (heldKeys.has('a') || heldKeys.has('arrowleft')) tmpMove.sub(tmpRight);
            const panStep = 44 * dtSec;
            if (tmpMove.lengthSq() > 0) {
              tmpMove.normalize().multiplyScalar(panStep);
              camera.position.add(tmpMove);
              controls.target.add(tmpMove);
            }
            if (heldKeys.has('e')) {
              camera.position.y = Math.min(130, camera.position.y + 24 * dtSec);
            }
            if (heldKeys.has('q')) {
              camera.position.y = Math.max(3.5, camera.position.y - 24 * dtSec);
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

          stationHandle.updateSignalOccupancy(occupiedTracks, approachingTracks);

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
            const desiredTarget = new THREE.Vector3(
              targetVis.trackX,
              stationHandle.trackElevationY + 2.4,
              targetVis.currentZ
            );
            controls.target.lerp(desiredTarget, 1 - Math.exp(-5.5 * dtSec));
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
          renderer.render(scene, camera);

          // Throttle React HUD & 3D PIDS departure board refreshes to ~4 Hz
          if (nowMs - lastHudPushMs > 250) {
            lastHudPushMs = nowMs;
            stationHandle.updateScheduleBoards?.(curGame);
            onLiveTrainsUpdateRef.current(liveList);
          }
        };

        rafId = window.requestAnimationFrame(animate);

        return () => {
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          window.removeEventListener('blur', onWindowBlur);
          renderer?.domElement.removeEventListener('webglcontextlost', onContextLost);
          renderer?.domElement.removeEventListener('webglcontextrestored', onContextRestored);
          for (const vis of activeVisuals.values()) {
            vis.handle.dispose();
          }
          activeVisuals.clear();
          envRenderTarget.dispose();
          skyDomeMat.dispose();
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
  }, [stationId, qualityMode]);

  if (webglError) {
    return (
      <div className="st3d-error-fallback" role="alert">
        <strong>Tampilan 3D Tidak Tersedia</strong>
        <p>{webglError}</p>
      </div>
    );
  }

  return <div ref={mountRef} className="st3d-canvas-host" />;
}
