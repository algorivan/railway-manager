import * as THREE from 'three';
import type { GameState, Station } from '../sim/types';
import { AssetRegistry3D, createStationNameboardTexture } from './assetRegistry';
import { addDetailedCityAndKampung } from './cityEnvironment3D';
import { addIndonesianFlora } from './indonesianTrees3D';
import { addAccurateTrackAssembly } from './proceduralTextures';
import {
  createArchitecturalGlassShaderMaterial,
  createSceneShaderUpdater,
  createVolumetricBeamShaderMaterial,
  createWeldingArcShaderMaterial,
} from './shaders3D';
import { addClearKaiSignals } from './stationPropsAndSignals';
import type { StationScene3DHandle } from './stationScene3D';
import {
  bakeSceneSurfaceGradientsAndLighting,
  createTropicalGroundGradientTexture,
} from './surfaceGradientAndLighting';
import type { CameraPresetId, TrackLayoutSlot } from './types';

const DEPO_BAY_XS = [-6.0, 0.0, 6.0, 33.5, 38.5, 43.5] as const;

export function computeDepoTrackLayout(serviceSlots: number): {
  activeBayCount: number;
  trackSlots: Map<number, TrackLayoutSlot>;
} {
  const activeBayCount = Math.max(1, Math.min(5, serviceSlots));
  const trackSlots = new Map<number, TrackLayoutSlot>();
  for (let i = 0; i < DEPO_BAY_XS.length; i++) {
    trackSlots.set(i + 1, {
      trackIndex: i + 1,
      x: DEPO_BAY_XS[i],
      isDepotSiding: false,
      isFreightSiding: false,
    });
  }
  trackSlots.set(0, {
    trackIndex: 0,
    x: 0.0,
    isDepotSiding: true,
    isFreightSiding: false,
  });
  return { activeBayCount, trackSlots };
}

function addDepoProceduralFallback(
  root: THREE.Group,
  registry: AssetRegistry3D,
  nightGlowMaterials: THREE.MeshStandardMaterial[]
): void {
  const wallMat = registry.getStdMaterial('depo:fb-wall', { color: '#e5e7eb', roughness: 0.72 });
  const blueMat = registry.getStdMaterial('depo:fb-blue', { color: '#0f4c81', roughness: 0.44, metalness: 0.22 });
  const orangeMat = registry.getStdMaterial('depo:fb-orange', { color: '#ec7d00', roughness: 0.4 });
  const steelMat = registry.getStdMaterial('depo:fb-steel', { color: '#334155', roughness: 0.48, metalness: 0.62 });
  const pitMat = registry.getStdMaterial('depo:fb-pit', { color: '#1f2937', roughness: 0.92 });
  const yellowMat = registry.getStdMaterial('depo:fb-yellow', { color: '#eab308', roughness: 0.42 });
  const tankMat = registry.getStdMaterial('depo:fb-tank', { color: '#f8fafc', roughness: 0.36, metalness: 0.3 });
  const glassMat = registry.getMaterial('depo:fb-glass-glsl', () =>
    createArchitecturalGlassShaderMaterial({ baseTint: '#1d466b', interiorGlow: '#fde68a', opacity: 0.56 })
  );

  const officeWinMat = new THREE.MeshStandardMaterial({
    color: '#1e3a5f',
    roughness: 0.16,
    metalness: 0.55,
    emissive: new THREE.Color('#fde68a'),
    emissiveIntensity: 0.12,
  });
  nightGlowMaterials.push(officeWinMat);

  // Main 3-bay Los Dipo shed (X = -12.2..+12.2, Z = -58..+18)
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(registry.getBox(0.4, 8.4, 76), wallMat);
    wall.position.set(side * 12.2, 4.2, -20);
    wall.castShadow = true;
    root.add(wall);
  }
  const roof = new THREE.Mesh(registry.getBox(26.0, 0.5, 78), blueMat);
  roof.position.set(0, 9.2, -20);
  roof.castShadow = true;
  root.add(roof);
  const monitor = new THREE.Mesh(registry.getBox(4.6, 1.4, 70), glassMat);
  monitor.position.set(0, 10.2, -20);
  root.add(monitor);
  const cap = new THREE.Mesh(registry.getBox(5.2, 0.25, 72), orangeMat);
  cap.position.set(0, 11.0, -20);
  root.add(cap);

  // Turntable pit & bridge at (0, 0, +54)
  const pit = new THREE.Mesh(registry.getCylinder(12.2, 12.2, 0.22, 24), pitMat);
  pit.position.set(0, 0.05, 54);
  root.add(pit);
  const bridge = new THREE.Mesh(registry.getBox(2.6, 0.45, 23.6), steelMat);
  bridge.position.set(0, 0.28, 54);
  root.add(bridge);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(registry.getBox(0.22, 0.9, 23.2), yellowMat);
    rail.position.set(side * 1.4, 0.72, 54);
    root.add(rail);
  }

  // West Office
  const office = new THREE.Mesh(registry.getBox(7.2, 6.8, 40), wallMat);
  office.position.set(-16.1, 3.4, -14);
  root.add(office);
  const officeWin = new THREE.Mesh(registry.getBox(0.2, 1.6, 30), officeWinMat);
  officeWin.position.set(-19.75, 4.5, -14);
  root.add(officeWin);

  // Twin East Solar Tanks
  for (const tz of [-8.2, 0.2]) {
    const tank = new THREE.Mesh(registry.getCylinder(2.9, 2.9, 7.4, 18), tankMat);
    tank.position.set(23.2, 3.95, tz);
    root.add(tank);
    const band = new THREE.Mesh(registry.getCylinder(2.96, 2.96, 0.85, 18), orangeMat);
    band.position.set(23.2, 4.8, tz);
    root.add(band);
  }
}

/**
 * Dedicated 3D diorama scene for Indonesian KAI Depo Lokomotif & Kereta:
 * - Mounts Blender-sculpted `depo_lokomotif.glb` (3-bay Los Perawatan + inspection pits + 24m Turntable + Solar Farm + Sanding Tower)
 * - Dynamically adds East Maintenance Annex canopies when `game.fuel.serviceSlots` reaches 4–5 bays
 * - GLSL anisotropic Vignoles rails, animated electric welding arcs in active bays, and volumetric yard floodlights
 */
export function buildDepoScene3D(
  game: GameState,
  station: Station,
  registry: AssetRegistry3D,
  options?: {
    maxTrees?: number;
    blenderShell?: THREE.Group | null;
    densityScale?: number;
    enableVolumetricShaders?: boolean;
  }
): StationScene3DHandle {
  const root = new THREE.Group();
  root.name = `depo:${station.id}`;

  const serviceSlots = Math.max(1, Math.min(5, game.fuel.serviceSlots || 2));
  const { activeBayCount, trackSlots } = computeDepoTrackLayout(serviceSlots);
  const nightGlowMaterials: THREE.MeshStandardMaterial[] = [];
  const lampLightMaterials: THREE.MeshBasicMaterial[] = [];
  const volumetricBeams: THREE.ShaderMaterial[] = [];

  // 1. Industrial Depo Gravel & Concrete Ground Plane
  const groundTex = createTropicalGroundGradientTexture(registry, 'urban');
  const groundMat = registry.getStdMaterial('depo:ground', {
    ...(groundTex ? { color: '#ffffff', map: groundTex } : { color: '#b7c0c9' }),
    roughness: 0.94,
    metalness: 0.02,
  });
  const ground = new THREE.Mesh(registry.getBox(560, 0.2, 560), groundMat);
  ground.position.set(10, -0.1, 0);
  ground.receiveShadow = true;
  root.add(ground);

  // 2. Mount Blender `depo_lokomotif.glb` (or procedural fallback in Node tests)
  if (options?.blenderShell) {
    options.blenderShell.name = `depo:glb:${station.id}`;
    root.add(options.blenderShell);
  } else {
    addDepoProceduralFallback(root, registry, nightGlowMaterials);
  }

  // 3. Dynamic KAI Depo Signboard on front shed fascia (+Z = +18.35)
  const signTex = createStationNameboardTexture(
    registry,
    `DP ${station.code}`,
    `DEPO LOKOMOTIF ${station.name.toUpperCase()}`,
    `${activeBayCount} BAY PERAWATAN · ${station.daop ?? 'DAOP JAWA'}`
  );
  if (signTex) {
    const signMat = registry.getBasicMaterial(`depo:sign:${station.id}:${activeBayCount}`, {
      map: signTex,
    });
    const signBoard = new THREE.Mesh(registry.getBox(14.5, 2.0, 0.22), signMat);
    signBoard.position.set(0, 7.65, 18.38);
    root.add(signBoard);
  }

  // 4. Accurate 1067mm Vignoles Steel Tracks (GLSL Anisotropic Rail Head)
  // Core 3 bay tracks running through Los Dipo (-130 .. +38, stopping cleanly at Turntable rim)
  addAccurateTrackAssembly(root, registry, [-6.0, 0.0, 6.0], {
    corridorLen: 168,
    elevationY: 0,
    isElevatedViaduct: false,
    zCenter: -46,
  });
  // Outbound lead track south of Turntable (+68 .. +175)
  addAccurateTrackAssembly(root, registry, [0.0], {
    corridorLen: 110,
    elevationY: 0,
    isElevatedViaduct: false,
    zCenter: 123,
  });
  // East Stabling & Extra Maintenance Tracks (X = 33.5, 38.5, 43.5)
  addAccurateTrackAssembly(root, registry, [33.5, 38.5, 43.5], {
    corridorLen: 220,
    elevationY: 0,
    isElevatedViaduct: false,
    zCenter: -10,
  });

  // 5. Dynamic Expanded Maintenance Canopy Annex when serviceSlots >= 4 (Bay 4 & Bay 5!)
  if (activeBayCount >= 4) {
    const annexBlue = registry.getStdMaterial('depo:annex-blue', { color: '#0f4c81', roughness: 0.46, metalness: 0.25 });
    const annexOrange = registry.getStdMaterial('depo:annex-orange', { color: '#ec7d00', roughness: 0.42 });
    const annexSteel = registry.getStdMaterial('depo:annex-steel', { color: '#334155', roughness: 0.5, metalness: 0.6 });
    const annexBays = activeBayCount >= 5 ? [33.5, 38.5] : [33.5];
    const minAx = annexBays[0] - 2.8;
    const maxAx = annexBays[annexBays.length - 1] + 2.8;
    const annexW = maxAx - minAx;
    const annexCenterX = (minAx + maxAx) / 2;

    const annexRoof = new THREE.Mesh(registry.getBox(annexW + 0.8, 0.34, 56), annexBlue);
    annexRoof.position.set(annexCenterX, 7.6, -24);
    annexRoof.castShadow = true;
    root.add(annexRoof);
    const annexTrim = new THREE.Mesh(registry.getBox(annexW + 1.0, 0.3, 56.4), annexOrange);
    annexTrim.position.set(annexCenterX, 7.25, -24);
    root.add(annexTrim);

    for (let z = -50; z <= 2; z += 13) {
      for (const px of [minAx, maxAx]) {
        const post = new THREE.Mesh(registry.getBox(0.36, 7.4, 0.36), annexSteel);
        post.position.set(px, 3.7, z);
        root.add(post);
      }
    }
  }

  // 6. GLSL Electric Welding Arcs inside active maintenance bays (live indicator of bay activity!)
  const activeMaintTrains = Object.values(game.trainsets).filter(
    (t) =>
      t.status === 'maintenance' &&
      t.maintenance?.activeServiceFacility !== 'balai_yasa' &&
      t.lastStationId === station.id
  );
  const weldingCount = Math.max(1, Math.min(3, activeMaintTrains.length || 1));
  const sparkGeo = registry.getGeometry('depo:weld-plane', () => new THREE.PlaneGeometry(3.2, 3.2));
  for (let w = 0; w < weldingCount; w++) {
    const bx = DEPO_BAY_XS[w];
    const weldMat = createWeldingArcShaderMaterial(w * 2.1);
    const spark = new THREE.Mesh(sparkGeo, weldMat);
    spark.position.set(bx + 1.55, 1.85, -14 - w * 11);
    spark.rotation.y = Math.PI * 0.25;
    root.add(spark);
  }

  // 7. Yard Floodlight Masts + GLSL Volumetric Light Cones
  const mastMat = registry.getStdMaterial('depo:mast', { color: '#475569', roughness: 0.45, metalness: 0.65 });
  const floodBulbMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0' });
  lampLightMaterials.push(floodBulbMat);
  const coneGeo = registry.getGeometry('depo:flood-cone', () => new THREE.ConeGeometry(8.5, 16, 14, 1, true));

  const floodPositions: Array<[number, number]> = [
    [-16, 32],
    [16, 32],
    [28, -36],
    [48, 22],
  ];
  for (const [fx, fz] of floodPositions) {
    const mast = new THREE.Mesh(registry.getCylinder(0.18, 0.32, 16.5, 8), mastMat);
    mast.position.set(fx, 8.25, fz);
    mast.castShadow = true;
    root.add(mast);

    const head = new THREE.Mesh(registry.getBox(1.8, 0.5, 0.8), floodBulbMat);
    head.position.set(fx, 16.3, fz);
    root.add(head);

    if (options?.enableVolumetricShaders !== false) {
      const beamMat = createVolumetricBeamShaderMaterial('#fef08a', 0.0);
      volumetricBeams.push(beamMat);
      const beam = new THREE.Mesh(coneGeo, beamMat);
      beam.position.set(fx, 8.2, fz);
      root.add(beam);
    }
  }

  // 8. Shunting Dwarf Signals & Surrounding City / Tropical Trees
  const { signalMap, updateSignals } = addClearKaiSignals(root, registry, trackSlots, {
    elevationY: 0,
    platformLengthM: 120,
  });
  const signalBulbsByTrack = new Map<
    number,
    { greenMat: THREE.MeshBasicMaterial; redMat: THREE.MeshBasicMaterial }
  >();
  for (const [tIdx, grp] of signalMap.entries()) {
    signalBulbsByTrack.set(tIdx, { greenMat: grp.greenMat, redMat: grp.redMat });
  }

  addDetailedCityAndKampung(root, registry, station, {
    westEdgeX: -36,
    eastEdgeX: 58,
    densityScale: options?.densityScale ?? 0.85,
    nightGlowMaterials,
  });
  addIndonesianFlora(root, registry, station, {
    westSafeX: -32,
    eastSafeX: 54,
    maxTrees: Math.min(44, options?.maxTrees ?? 44),
  });

  bakeSceneSurfaceGradientsAndLighting(root);
  const baseUpdateShaders = createSceneShaderUpdater(root);

  const setNightFactor = (nightFactor: number) => {
    const clamped = Math.max(0, Math.min(1, nightFactor));
    for (let i = 0; i < nightGlowMaterials.length; i++) {
      nightGlowMaterials[i].emissiveIntensity = 0.1 + clamped * 0.95;
    }
    const lampColor = clamped > 0.28 ? '#fef08a' : '#e2e8f0';
    for (let i = 0; i < lampLightMaterials.length; i++) {
      lampLightMaterials[i].color.set(lampColor);
    }
    const beamOpacity = Math.max(0, (clamped - 0.15) * 0.28);
    for (let i = 0; i < volumetricBeams.length; i++) {
      volumetricBeams[i].uniforms.uOpacity.value = beamOpacity;
    }
  };

  const cameraPresets: Record<
    Exclude<CameraPresetId, 'follow'>,
    { pos: THREE.Vector3; target: THREE.Vector3 }
  > = {
    overview: {
      pos: new THREE.Vector3(-42, 22, 68),
      target: new THREE.Vector3(6, 3.5, 4),
    },
    platform: {
      pos: new THREE.Vector3(-4, 5.2, 34),
      target: new THREE.Vector3(0, 3.8, -22),
    },
    signal: {
      pos: new THREE.Vector3(34, 14, 72),
      target: new THREE.Vector3(6, 2.5, 44),
    },
    aerial: {
      pos: new THREE.Vector3(-34, 62, 86),
      target: new THREE.Vector3(10, 1.5, 4),
    },
  };

  return {
    root,
    trackSlots,
    depotTrackX: 0,
    trackSpanWidth: 74,
    platformLengthM: 120,
    trackElevationY: 0,
    signalBulbsByTrack,
    nightGlowMaterials,
    lampLightMaterials,
    updateSignalOccupancy: (occupied, approaching) => updateSignals(occupied, approaching),
    setNightFactor,
    updateShaders: baseUpdateShaders,
    cameraPresets,
  };
}
