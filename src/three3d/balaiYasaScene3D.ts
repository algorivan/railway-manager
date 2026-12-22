import * as THREE from 'three';
import { getBalaiYasaSlots } from '../sim/engine';
import type { BalaiYasaFacility, GameState, Station } from '../sim/types';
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

const BALAI_YASA_BAY_XS = [-12.8, -6.4, 0.0, 6.4, 12.8, 39.0] as const;

export function computeBalaiYasaTrackLayout(paSlots: number): {
  activePaBayCount: number;
  trackSlots: Map<number, TrackLayoutSlot>;
} {
  const activePaBayCount = Math.max(1, Math.min(5, paSlots));
  const trackSlots = new Map<number, TrackLayoutSlot>();
  for (let i = 0; i < BALAI_YASA_BAY_XS.length; i++) {
    trackSlots.set(i + 1, {
      trackIndex: i + 1,
      x: BALAI_YASA_BAY_XS[i],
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
  return { activePaBayCount, trackSlots };
}

function addBalaiYasaProceduralFallback(
  root: THREE.Group,
  registry: AssetRegistry3D,
  nightGlowMaterials: THREE.MeshStandardMaterial[]
): void {
  const stuccoMat = registry.getStdMaterial('by:fb-stucco', { color: '#f0ece0', roughness: 0.76 });
  const brickMat = registry.getStdMaterial('by:fb-brick', { color: '#9c4330', roughness: 0.82 });
  const roofMat = registry.getStdMaterial('by:fb-roof', { color: '#8f3728', roughness: 0.64 });
  const steelMat = registry.getStdMaterial('by:fb-steel', { color: '#334155', roughness: 0.48, metalness: 0.65 });
  const yellowMat = registry.getStdMaterial('by:fb-crane', { color: '#eab308', roughness: 0.38, metalness: 0.25 });
  const pitMat = registry.getStdMaterial('by:fb-pit', { color: '#1f2937', roughness: 0.92 });
  const glassMat = registry.getMaterial('by:fb-glass-glsl', () =>
    createArchitecturalGlassShaderMaterial({ baseTint: '#1f496c', interiorGlow: '#fde68a', opacity: 0.56 })
  );

  const hallLampMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: new THREE.Color('#fde68a'),
    emissiveIntensity: 0.22,
  });
  nightGlowMaterials.push(hallLampMat);

  // Monumental 5-bay Los Utama PA (X = -18.4..+18.4, Z = -72..+2)
  for (const side of [-1, 1]) {
    const brick = new THREE.Mesh(registry.getBox(0.5, 2.8, 74), brickMat);
    brick.position.set(side * 18.4, 1.4, -35);
    root.add(brick);
    const upper = new THREE.Mesh(registry.getBox(0.45, 7.8, 74), stuccoMat);
    upper.position.set(side * 18.4, 6.7, -35);
    root.add(upper);
  }
  const roof = new THREE.Mesh(registry.getBox(38.0, 0.5, 75), roofMat);
  roof.position.set(0, 11.4, -35);
  root.add(roof);
  const skylight = new THREE.Mesh(registry.getBox(30.0, 1.8, 70), glassMat);
  skylight.position.set(0, 12.6, -35);
  root.add(skylight);

  // Twin yellow overhead 50T bridge cranes
  for (const cz of [-22, -48]) {
    const beam = new THREE.Mesh(registry.getBox(34.6, 1.1, 1.8), yellowMat);
    beam.position.set(0, 8.35, cz);
    root.add(beam);
  }

  // Transverse Traverser Pit & Transfer Table across front (Z = +12..+34)
  const travPit = new THREE.Mesh(registry.getBox(56, 0.16, 22), pitMat);
  travPit.position.set(0, 0.06, 23);
  root.add(travPit);
  const table = new THREE.Mesh(registry.getBox(4.8, 0.4, 21), steelMat);
  table.position.set(0, 0.36, 23);
  root.add(table);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(registry.getBox(0.28, 0.9, 20.6), yellowMat);
    rail.position.set(side * 2.25, 0.82, 23);
    root.add(rail);
  }

  // West Paint Shop & East Warehouse
  const paintShop = new THREE.Mesh(registry.getBox(8.8, 7.2, 52), stuccoMat);
  paintShop.position.set(-26.2, 3.6, -30);
  root.add(paintShop);
  const warehouse = new THREE.Mesh(registry.getBox(9.0, 6.4, 24), brickMat);
  warehouse.position.set(27.5, 3.2, -43);
  root.add(warehouse);
}

/**
 * Dedicated 3D diorama scene for Indonesian KAI Balai Yasa (Manggarai / Pengok / Gubeng / Kiaracondong / Tegal / Cirebon):
 * - Mounts Blender-sculpted `balai_yasa.glb` (5-bay Sawtooth Overhaul Hall + 50T Bridge Cranes + Traverser + Paint Shop + Bogie Yard)
 * - Highlights unlocked Overhaul PA bays (`getBalaiYasaSlots(game)`, 1..5) with glowing status indicators & GLSL welding arcs
 * - GLSL anisotropic 1067mm rails, Fresnel industrial skylights, and volumetric workshop floodlights
 */
export function buildBalaiYasaScene3D(
  game: GameState,
  balaiYasa: BalaiYasaFacility,
  hostStation: Station,
  registry: AssetRegistry3D,
  options?: {
    maxTrees?: number;
    blenderShell?: THREE.Group | null;
    densityScale?: number;
    enableVolumetricShaders?: boolean;
  }
): StationScene3DHandle {
  const root = new THREE.Group();
  root.name = `balai_yasa:${balaiYasa.id}`;

  const paSlots = getBalaiYasaSlots(game);
  const { activePaBayCount, trackSlots } = computeBalaiYasaTrackLayout(paSlots);
  const nightGlowMaterials: THREE.MeshStandardMaterial[] = [];
  const lampLightMaterials: THREE.MeshBasicMaterial[] = [];
  const volumetricBeams: THREE.ShaderMaterial[] = [];

  // 1. Industrial Balai Yasa Concrete Yard Ground
  const groundTex = createTropicalGroundGradientTexture(registry, 'urban');
  const groundMat = registry.getStdMaterial('by:ground', {
    ...(groundTex ? { color: '#ffffff', map: groundTex } : { color: '#bcc4cd' }),
    roughness: 0.94,
    metalness: 0.02,
  });
  const ground = new THREE.Mesh(registry.getBox(620, 0.2, 620), groundMat);
  ground.position.set(4, -0.1, 0);
  ground.receiveShadow = true;
  root.add(ground);

  // 2. Mount Blender `balai_yasa.glb` (or procedural fallback in Node tests)
  if (options?.blenderShell) {
    options.blenderShell.name = `balai_yasa:glb:${balaiYasa.id}`;
    root.add(options.blenderShell);
  } else {
    addBalaiYasaProceduralFallback(root, registry, nightGlowMaterials);
  }

  // 3. Monumental Heritage Signboard on front crown pediment (+Z = +2.45)
  const signTex = createStationNameboardTexture(
    registry,
    balaiYasa.code,
    balaiYasa.name.toUpperCase(),
    `${activePaBayCount} BAY OVERHAUL PA · ${balaiYasa.regionLabel.toUpperCase()}`
  );
  if (signTex) {
    const signMat = registry.getBasicMaterial(`by:sign:${balaiYasa.id}:${activePaBayCount}`, {
      map: signTex,
    });
    const signBoard = new THREE.Mesh(registry.getBox(12.2, 1.9, 0.24), signMat);
    signBoard.position.set(0, 11.75, 2.48);
    root.add(signBoard);
  }

  // 4. Active vs Locked PA Bay Status Beacons above the 5 front gates
  for (let i = 0; i < 5; i++) {
    const bx = BALAI_YASA_BAY_XS[i];
    const isBayUnlocked = i < activePaBayCount;
    const beaconMat = registry.getBasicMaterial(`by:bay-beacon:${isBayUnlocked ? 'on' : 'off'}`, {
      color: isBayUnlocked ? '#22c55e' : '#64748b',
    });
    const beacon = new THREE.Mesh(registry.getBox(2.2, 0.36, 0.25), beaconMat);
    beacon.position.set(bx, 7.55, 2.42);
    root.add(beacon);
  }

  // 5. Accurate 1067mm Vignoles Steel Tracks (GLSL Anisotropic Rail Head)
  // 5 Overhaul Bay tracks running from rear of hall (-70) to north lip of Traverser pit (+11)
  addAccurateTrackAssembly(root, registry, [-12.8, -6.4, 0.0, 6.4, 12.8], {
    corridorLen: 82,
    elevationY: 0,
    isElevatedViaduct: false,
    zCenter: -30,
  });
  // Outbound feeder track south of Traverser (+35 .. +165)
  addAccurateTrackAssembly(root, registry, [0.0], {
    corridorLen: 130,
    elevationY: 0,
    isElevatedViaduct: false,
    zCenter: 100,
  });
  // East Commissioning & Test Track (Sepur Uji, X = +39.0)
  addAccurateTrackAssembly(root, registry, [39.0], {
    corridorLen: 230,
    elevationY: 0,
    isElevatedViaduct: false,
    zCenter: -5,
  });

  // 6. GLSL Electric Welding Arcs inside active PA overhaul bays
  const activePaHere = Object.values(game.trainsets).filter(
    (t) =>
      t.status === 'maintenance' &&
      t.maintenance?.activeServiceFacility === 'balai_yasa' &&
      t.maintenance?.activeBalaiYasaName === balaiYasa.name
  );
  const weldCount = Math.max(1, Math.min(activePaBayCount, activePaHere.length || 2));
  const sparkGeo = registry.getGeometry('by:weld-plane', () => new THREE.PlaneGeometry(3.6, 3.6));
  for (let w = 0; w < weldCount; w++) {
    const bx = BALAI_YASA_BAY_XS[w];
    const weldMat = createWeldingArcShaderMaterial(w * 1.75);
    const spark = new THREE.Mesh(sparkGeo, weldMat);
    spark.position.set(bx + 1.7, 2.2, -16 - w * 9);
    spark.rotation.y = Math.PI * 0.25;
    root.add(spark);
  }

  // 7. Industrial High-Mast Yard Floodlights + GLSL Volumetric Cones
  const mastMat = registry.getStdMaterial('by:mast', { color: '#475569', roughness: 0.45, metalness: 0.65 });
  const floodBulbMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0' });
  lampLightMaterials.push(floodBulbMat);
  const coneGeo = registry.getGeometry('by:flood-cone', () => new THREE.ConeGeometry(9.5, 18, 14, 1, true));

  const floodPositions: Array<[number, number]> = [
    [-26, 40],
    [24, 40],
    [-34, -18],
    [45, -24],
  ];
  for (const [fx, fz] of floodPositions) {
    const mast = new THREE.Mesh(registry.getCylinder(0.2, 0.36, 18.5, 8), mastMat);
    mast.position.set(fx, 9.25, fz);
    mast.castShadow = true;
    root.add(mast);

    const head = new THREE.Mesh(registry.getBox(2.2, 0.55, 0.9), floodBulbMat);
    head.position.set(fx, 18.3, fz);
    root.add(head);

    if (options?.enableVolumetricShaders !== false) {
      const beamMat = createVolumetricBeamShaderMaterial('#fef08a', 0.0);
      volumetricBeams.push(beamMat);
      const beam = new THREE.Mesh(coneGeo, beamMat);
      beam.position.set(fx, 9.2, fz);
      root.add(beam);
    }
  }

  // 8. Signals & Surrounding Industrial District + Trees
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

  addDetailedCityAndKampung(root, registry, hostStation, {
    westEdgeX: -46,
    eastEdgeX: 54,
    densityScale: options?.densityScale ?? 0.85,
    nightGlowMaterials,
  });
  addIndonesianFlora(root, registry, hostStation, {
    westSafeX: -42,
    eastSafeX: 50,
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
      pos: new THREE.Vector3(-48, 24, 64),
      target: new THREE.Vector3(2, 4.5, -10),
    },
    platform: {
      pos: new THREE.Vector3(0, 6.2, 26),
      target: new THREE.Vector3(0, 4.8, -32),
    },
    signal: {
      pos: new THREE.Vector3(44, 16, 46),
      target: new THREE.Vector3(8, 2.5, 16),
    },
    aerial: {
      pos: new THREE.Vector3(-38, 68, 78),
      target: new THREE.Vector3(2, 2.0, -14),
    },
  };

  return {
    root,
    trackSlots,
    depotTrackX: 0,
    trackSpanWidth: 82,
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
