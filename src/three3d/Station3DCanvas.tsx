import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { LiveryStyle } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { AssetRegistry3D } from './assetRegistry';
import { computeStationLiveTrains, STATION_3D_CORRIDOR_HALF_M } from './liveTrainSync';
import {
  ALL_3D_CARRIAGE_IDS,
  ALL_3D_LOCO_IDS,
  buildTrainConsist3D,
  type TrainConsist3DHandle,
} from './rollingStock3D';
import { buildStationScene3D } from './stationScene3D';
import type {
  CameraPresetId,
  Station3DLoadProgress,
  StationLiveTrainTrackState,
} from './types';

export interface Station3DCanvasProps {
  stationId: string;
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

function computeSkyLighting(simTimeSec: number): {
  skyColor: THREE.Color;
  fogColor: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiIntensity: number;
  nightFactor: number;
  sunPos: THREE.Vector3;
} {
  const hour = ((simTimeSec % 86400) + 86400) % 86400 / 3600;
  let nightFactor = 0;
  let skyHex = '#9bd0f5';
  let fogHex = '#d8e8f5';
  let sunHex = '#fff8eb';
  let sunIntensity = 1.65;
  let hemiIntensity = 0.85;

  if (hour >= 5.2 && hour < 7.2) {
    // Dawn golden hour
    const t = (hour - 5.2) / 2.0;
    nightFactor = 1 - t;
    skyHex = t < 0.5 ? '#4c5c8a' : '#f5b887';
    fogHex = t < 0.5 ? '#64748b' : '#f3d7bd';
    sunHex = '#ffbe76';
    sunIntensity = 0.65 + t * 0.9;
    hemiIntensity = 0.45 + t * 0.35;
  } else if (hour >= 7.2 && hour < 16.8) {
    // Tropical daylight
    nightFactor = 0;
    skyHex = '#8ecae6';
    fogHex = '#d9eaf4';
    sunHex = '#fff9ee';
    sunIntensity = 1.75;
    hemiIntensity = 0.9;
  } else if (hour >= 16.8 && hour < 18.8) {
    // Tropical dusk / sunset
    const t = (hour - 16.8) / 2.0;
    nightFactor = t;
    skyHex = t < 0.5 ? '#e08e5a' : '#313d66';
    fogHex = t < 0.5 ? '#ecc29f' : '#2c3856';
    sunHex = '#ff9f43';
    sunIntensity = 1.45 - t * 1.1;
    hemiIntensity = 0.72 - t * 0.36;
  } else {
    // Night
    nightFactor = 1;
    skyHex = '#0f1c34';
    fogHex = '#162542';
    sunHex = '#93c5fd';
    sunIntensity = 0.42;
    hemiIntensity = 0.42;
  }

  const sunAngle = ((hour - 6) / 12) * Math.PI;
  const sunY = Math.max(18, Math.sin(Math.max(0.12, Math.min(Math.PI - 0.12, sunAngle))) * 95);
  const sunX = Math.cos(sunAngle) * 70 - 25;

  return {
    skyColor: new THREE.Color(skyHex),
    fogColor: new THREE.Color(fogHex),
    sunColor: new THREE.Color(sunHex),
    sunIntensity,
    hemiIntensity,
    nightFactor,
    sunPos: new THREE.Vector3(sunX, sunY, 52),
  };
}

function getCameraPresetVectors(
  preset: CameraPresetId,
  trackSpanWidth: number
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  const midX = Math.max(2, trackSpanWidth * 0.35);
  switch (preset) {
    case 'platform':
      return {
        pos: new THREE.Vector3(-4.2, 3.3, 38),
        target: new THREE.Vector3(3.5, 2.2, -14),
      };
    case 'signal':
      return {
        pos: new THREE.Vector3(midX + 18, 9.5, 118),
        target: new THREE.Vector3(midX - 2, 2.8, 0),
      };
    case 'aerial':
      return {
        pos: new THREE.Vector3(midX + 44, 68, 76),
        target: new THREE.Vector3(midX - 4, 1.5, 0),
      };
    case 'overview':
    default:
      return {
        pos: new THREE.Vector3(midX + 34, 24, 58),
        target: new THREE.Vector3(midX - 4, 2.8, -4),
      };
  }
}

export default function Station3DCanvas({
  stationId,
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
        renderer = new THREE.WebGLRenderer({
          antialias: !isMobile,
          powerPreference: 'high-performance',
          alpha: false,
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
        renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(
          46,
          Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
          0.5,
          950
        );

        controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.maxPolarAngle = Math.PI * 0.475;
        controls.minPolarAngle = 0.14;
        controls.minDistance = 12;
        controls.maxDistance = 195;
        controls.panSpeed = 0.85;

        // Stage 2: Pre-warm shared rolling stock asset registry
        onLoadProgressRef.current({
          stage: 'rolling_stock',
          percent: 48,
          label: 'Menyiapkan Aset 3D Sarana',
          detail: `${ALL_3D_LOCO_IDS.length} Lokomotif & ${ALL_3D_CARRIAGE_IDS.length} tipe gerbong siap dirakit`,
        });
        await waitFrame();
        if (disposed) return;

        // Stage 3: Build procedural 3D station, multi-tracks, signals & terrain
        onLoadProgressRef.current({
          stage: 'station_env',
          percent: 76,
          label: `Merakit ${station.name}`,
          detail: 'Membangun peron, jalur rel 1067 mm, kanopi, sinyal & lingkungan...',
        });
        await waitFrame();
        if (disposed) return;

        const stationHandle = buildStationScene3D(game, station, registry);
        scene.add(stationHandle.root);

        // Lighting (Hemisphere + Sun Directional with mobile-friendly shadow map)
        const hemiLight = new THREE.HemisphereLight('#e0f2fe', '#475569', 0.85);
        scene.add(hemiLight);

        const sunLight = new THREE.DirectionalLight('#fff8eb', 1.65);
        sunLight.castShadow = true;
        const shadowSize = isMobile ? 512 : 1024;
        sunLight.shadow.mapSize.set(shadowSize, shadowSize);
        sunLight.shadow.camera.near = 10;
        sunLight.shadow.camera.far = 260;
        sunLight.shadow.camera.left = -120;
        sunLight.shadow.camera.right = 120;
        sunLight.shadow.camera.top = 120;
        sunLight.shadow.camera.bottom = -120;
        sunLight.shadow.bias = -0.0005;
        scene.add(sunLight);

        const initialCam = getCameraPresetVectors('overview', stationHandle.trackSpanWidth);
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

        const activeVisuals = new Map<string, ActiveTrainVisual>();
        let lastAppliedCamNonce = cameraPresetRef.current.nonce;
        let camLerpGoal: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
        let lastHudPushMs = 0;
        let lastTimeMs = performance.now();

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

        // Initial render frame before dismissing loading screen
        const initialLight = computeSkyLighting(game.simTimeSec);
        scene.background = initialLight.skyColor;
        scene.fog = new THREE.Fog(initialLight.fogColor, 150, 560);
        sunLight.position.copy(initialLight.sunPos);
        sunLight.color.copy(initialLight.sunColor);
        sunLight.intensity = initialLight.sunIntensity;
        hemiLight.intensity = initialLight.hemiIntensity;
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

          // 1. Update Day/Night lighting from live game clock
          const sky = computeSkyLighting(curGame.simTimeSec);
          scene.background = sky.skyColor;
          if (scene.fog instanceof THREE.Fog) {
            scene.fog.color.copy(sky.fogColor);
          }
          sunLight.position.copy(sky.sunPos);
          sunLight.color.copy(sky.sunColor);
          sunLight.intensity = sky.sunIntensity;
          hemiLight.intensity = sky.hemiIntensity;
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
          const seenIds = new Set<string>();

          for (const st of liveList) {
            seenIds.add(st.trainsetId);
            if (!st.isDepotSiding) occupiedTracks.add(st.trackIndex);

            const slot = st.isDepotSiding
              ? stationHandle.trackSlots.get(0) ?? stationHandle.trackSlots.get(1)
              : stationHandle.trackSlots.get(st.trackIndex) ?? stationHandle.trackSlots.get(1);
            const trackX = slot?.x ?? 0;

            const consistSig = `${st.livery}|${st.locoSpecId}|${st.carriageSpecIds.join(',')}`;
            let visual = activeVisuals.get(st.trainsetId);

            if (!visual || visual.consistSig !== consistSig) {
              if (visual) {
                trainsGroup.remove(visual.handle.group);
              }
              const handle = buildTrainConsist3D(
                {
                  locoSpecId: st.locoSpecId,
                  carriageSpecIds: st.carriageSpecIds,
                  livery: st.livery,
                },
                registry
              );
              handle.group.position.set(trackX, 0, st.positionZ);
              handle.group.rotation.y = st.directionSign === 1 ? 0 : Math.PI;
              trainsGroup.add(handle.group);
              visual = {
                key: st.trainsetId,
                consistSig,
                handle,
                currentZ: st.positionZ,
                targetZ: st.positionZ,
                trackX,
                directionSign: st.directionSign,
              };
              activeVisuals.set(st.trainsetId, visual);
            }

            visual.targetZ = st.positionZ;
            visual.trackX = trackX;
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

            visual.handle.group.position.x = trackX;
            visual.handle.group.position.z = visual.currentZ;
            visual.handle.group.rotation.y = visual.directionSign === 1 ? 0 : Math.PI;

            const deltaZ = (visual.currentZ - prevZ) * visual.directionSign;
            visual.handle.updateWheels(deltaZ);
            visual.handle.setNightFactor(sky.nightFactor);
          }

          // Remove trains that left the visible corridor
          for (const [id, vis] of activeVisuals.entries()) {
            if (!seenIds.has(id)) {
              trainsGroup.remove(vis.handle.group);
              activeVisuals.delete(id);
            }
          }

          stationHandle.updateSignalOccupancy(occupiedTracks);

          // 3. Camera preset or live train follow
          if (cameraPresetRef.current.nonce !== lastAppliedCamNonce) {
            lastAppliedCamNonce = cameraPresetRef.current.nonce;
            if (cameraPresetRef.current.preset !== 'follow') {
              camLerpGoal = getCameraPresetVectors(
                cameraPresetRef.current.preset,
                stationHandle.trackSpanWidth
              );
            }
          }

          const followId = followTrainIdRef.current;
          if (followId && activeVisuals.has(followId)) {
            const targetVis = activeVisuals.get(followId)!;
            const desiredTarget = new THREE.Vector3(targetVis.trackX, 2.4, targetVis.currentZ);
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
          renderer.render(scene, camera);

          // Throttle React HUD state updates to ~4 Hz so React never causes frame stutter
          if (nowMs - lastHudPushMs > 250) {
            lastHudPushMs = nowMs;
            onLiveTrainsUpdateRef.current(liveList);
          }
        };

        rafId = window.requestAnimationFrame(animate);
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

    void boot();

    return () => {
      disposed = true;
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
  }, [stationId]);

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
