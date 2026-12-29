import * as THREE from 'three';
import { adoptShellGlass, setInteriorStyle } from './interiorParallax';
import {
  computeStationTimetable,
  formatSimClock,
  getBalaiYasaAtStation,
  getStationPlatformCount,
} from '../sim/engine';
import { getStationFreightTerminal } from '../sim/freight';
import { getStationNonBoardingTracks } from '../sim/stationTrackRoles';
import type { GameState, Station } from '../sim/types';
import {
  AssetRegistry3D,
  createStationNameboardTexture,
  createTrackBadgeTexture,
} from './assetRegistry';
import { addDetailedCityAndKampung } from './cityEnvironment3D';
import { addFreightYardProps3D } from './freightYardProps3D';
import { buildGambirStation3D } from './gambirStation3D';
import { addIndonesianFlora } from './indonesianTrees3D';
import { buildPasarSenenStation3D } from './pasarSenenStation3D';
import {
  createHeritageWallPbrMaps,
  createSafetyTactilePbrMaps,
  createTerrazzoPlatformPbrMaps,
  createTropicalGroundPbrMaps,
} from './proceduralNoise';
import {
  addAccurateTrackAssembly,
  createPlatformTileTexture,
  createSafetyLineTexture,
  drawPidsBoardCanvas,
} from './proceduralTextures';
import { createArchitecturalGlassShaderMaterial, createSceneShaderUpdater } from './shaders3D';
import { addStationForecourtAndRoadside } from './stationForecourt3D';
import { addClearRailSignals, addLivelyPlatformProps } from './stationPropsAndSignals';
import {
  bakeSceneSurfaceGradientsAndLighting,
  createTropicalGroundGradientTexture,
} from './surfaceGradientAndLighting';
import { addStyledCanopy, type CanopyStyle } from './platformCanopies3D';
import { assignPlatformSides, withoutUnusedPlatformEdges } from './platformSides';
import {
  getStationPlan,
  type StationCameraPresets,
  type StationPlatform3D,
  type StationPlaza,
} from './stationPlans';
import {
  addStationSurroundings,
  createBuildingShade,
  getSurroundingTrees,
  type StationSurroundings,
} from './stationSurroundings3D';
import { addOverTrackHallSupports } from './overTrackHall3D';
import { addDepotYard, CARRIAGE_SHED_TRACKS_M, getTurntableOpening, planDepotYard } from './depotYard3D';
import { addPlatformTunnel, getTunnelOpenings, getTunnelZone } from './platformTunnel3D';
import { addSkybridge, getSkybridgeZone } from './skybridge3D';
import { buildSlabWithOpenings, type Opening } from './slabWithOpenings';
import { addTrackBranches, addWireBranches, type TrackBranch } from './trackBranches3D';
import { addRiverOutskirts, getOutskirtsOpenings, planOutskirts } from './riverOutskirts3D';
import { VALLEY_BOTTOM_Y, WATER_Y } from './riverValley3D';
import { createSoilMaterial } from './groundSoil3D';
import type { ReflectionPlane } from './planarReflection3D';
import { planYardThroat, type YardThroatLayout } from './yardThroat3D';
import { addElevatedDeck, groupTracksByLevel } from './elevatedDeck3D';
import { addBufferStops, getTerminusSpec, type TerminusSpec } from './stationTerminus';
import type { TrackLayoutSlot } from './types';
import {
  addCoastalJavaSeaWithCaustics,
  addTropicalRainParticles,
  addValleyIrrigationCanal,
} from './waterFeatures3D';

/**
 * Maps dedicated 3D facility scenes (Depo Lokomotif & Balai Yasa) to their
 * Blender-sculpted `.glb` models under `public/models/facilities/`.
 */
export function resolveFacilityGlbPath(mode: 'depo' | 'balai_yasa'): string {
  return mode === 'balai_yasa'
    ? 'models/facilities/balai_yasa.glb'
    : 'models/facilities/depo_lokomotif.glb';
}

/**
 * Maps every Stasiun Besar (14 major Indonesian stations) to its authentic Blender-sculpted
 * architectural `.glb` shell under `public/models/`.
 */
export function resolveMajorStationGlbPath(station: Station): string | null {
  if (station.id === 'GMR') return 'models/gambir_station.glb';
  if (station.id === 'PSE') return 'models/pasar_senen_station.glb';
  if (station.id === 'JAKK') return 'models/stations/jakarta_kota.glb';
  if (station.id === 'TPK') return 'models/stations/tanjung_priok.glb';
  if (station.id === 'BST') return 'models/stations/soekarno_hatta.glb';
  const plan = getStationPlan(station.id);
  if (plan) return `models/stations/${plan.model}.glb`;
  if (station.stationClass !== 'besar') return null;
  return 'models/stations/gubeng_colonial.glb';
}

export interface StationScene3DHandle {
  root: THREE.Group;
  trackSlots: Map<number, TrackLayoutSlot>;
  depotTrackX: number | null;
  freightTrackX?: number | null;
  trackSpanWidth: number;
  platformLengthM: number;
  /** Rail base elevation in meters (0 for ground stations, +8.4m for elevated Stasiun Gambir) */
  trackElevationY: number;
  /** True when overhead wire (LAA) hangs above the platform tracks */
  isElectrified?: boolean;
  signalBulbsByTrack: Map<number, { greenMat: THREE.MeshBasicMaterial; redMat: THREE.MeshBasicMaterial }>;
  nightGlowMaterials: THREE.MeshStandardMaterial[];
  lampLightMaterials: THREE.MeshBasicMaterial[];
  updateSignalOccupancy: (occupiedTracks: Set<number>, approachingTracks?: Set<number>) => void;
  setNightFactor: (nightFactor: number) => void;
  updateScheduleBoards?: (game: GameState) => void;
  /** Optional per-frame GLSL shader uniform updater (rails, glass, water, caustics, rain, reflectors) */
  updateShaders?: (params: {
    elapsedSec: number;
    sunDir: THREE.Vector3;
    sunColor?: THREE.Color;
    skyColor?: THREE.Color;
    fogColor?: THREE.Color;
    fogDensity?: number;
    nightFactor: number;
    sunsetFactor: number;
    wetness?: number;
  }) => void;
  /** Optional cleanup hook for scene-owned Reflectors, water targets, and rain particles */
  disposeExtras?: () => void;
  /** Optional station-specific camera presets (e.g. Pasar Senen hero plaza + yard throat views) */
  cameraPresets?: StationCameraPresets;
  /** World Z of the buffer stops on terminus stations. Trains stop short of them. */
  bufferStopZ?: number;
  /** Optional curved turnout centerline X(z) sampler so trains articulate smoothly across switches */
  sampleTrackX?: (trackIndex: number, worldZ: number, isDepotSiding?: boolean) => number;
  /** Z of the farthest trains on the +Z side, where the line runs on beyond the usual corridor. */
  trainsToZ?: number;
  /** Levels that can show a mirror image, where the scene leaves that to its materials. */
  reflectionPlanes?: readonly ReflectionPlane[];
  /** Height where the ground mist is densest, where a valley lies below the station. */
  mistY?: number;
}

const CORRIDOR_LEN = 520; // -260m .. +260m
const GROUND_M = 640;
/** Top of a platform above its rails. */
const PLATFORM_TOP_M = 1.02;
/** Platforms of a terminus run this far past the buffer stops, up to the head building. */
const TERMINUS_PLATFORM_EXTENSION_M = 4;
/** Moves houses, towers and trees away from the closed end, towards the open tracks. */
const TERMINUS_SCENERY_SHIFT_M = 40;

/** Where a dedicated station model stands and what the scenery has to leave free. */
interface StationSite {
  /** Terminus only: Z of the platform ends at the head building, and the model's axis. */
  headBuilding?: TerminusSpec & { platformEndZ: number; centerX: number };
  /** Paved areas around the building, with the shade trees on them. */
  plazas: StationPlaza[];
  /** Forecourts that the surrounding roads stop at. */
  pavedAreas: readonly StationPlaza[];
  /** Scenery beyond this X stays; closer ground belongs to the yard. */
  clearBeyondX: number;
  /** Holes in the ground for stairs and pits. */
  groundOpenings?: readonly Opening[];
  /** End of the ground on the +Z side, where it reaches further than usual. */
  groundToZ?: number;
  /** Trees of the square in front. */
  squareTrees?: ReadonlyArray<{ x: number; z: number }>;
}

function seededRand(seedStr: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let s = h >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Computes X coordinates for every passenger platform track (Jalur 1..N),
 * platforms (side platforms on the outer tracks + islands between track pairs), optional Depo/Balai Yasa siding,
 * and optional Freight Terminal siding track (-1).
 * Main station building sits at negative X; tracks expand toward +X.
 */
export function computeStationTrackLayout(
  station: Station,
  hasBalaiYasa: boolean,
  freightTerminalLevel = 0
): {
  platformCount: number;
  trackSlots: Map<number, TrackLayoutSlot>;
  platforms: StationPlatform3D[];
  depotTrackX: number | null;
  freightTrackX: number | null;
  /** Where the building behind the last platform or the yard starts. */
  farSideX: number | null;
  lastTrackX: number;
  /** Middle between the outer edges of the first and last platform, counting the places left empty. */
  platformCenterX: number;
} {
  const platformCount = Math.max(1, getStationPlatformCount(station));
  const trackSlots = new Map<number, TrackLayoutSlot>();
  let platforms: StationPlatform3D[] = [];

  // Main Side Platform 1 centered at X = -5.4, width 6.4 (-8.6 .. -2.2)
  platforms.push({ x: -5.4, width: 6.4, isSide: true, tracks: [1] });

  // Track 1 sits directly beside Side Platform 1 at X = 0
  let cursorX = 0;
  const plan = getStationPlan(station.id);
  const planned = plan?.computeTracks?.(platformCount);
  if (planned) {
    for (const slot of planned.slots) trackSlots.set(slot.trackIndex, slot);
    platforms = planned.platforms;
    cursorX = planned.outerX;
  }
  for (let t = 1; t <= platformCount && !planned; t++) {
    trackSlots.set(t, { trackIndex: t, x: cursorX, isDepotSiding: false, isFreightSiding: false });
    if (t < platformCount) {
      const needsIslandAfter = platformCount === 2 ? t === 1 : t % 2 === 0;
      if (needsIslandAfter) {
        const islandX = cursorX + 5.0;
        const servedTracks = t + 1 <= platformCount ? [t, t + 1] : [t];
        platforms.push({ x: islandX, width: 5.4, isSide: false, tracks: servedTracks });
        cursorX += 10.0;
      } else {
        cursorX += 4.5;
      }
    }
  }

  let lastTrackX = cursorX;
  // Even track counts leave the outermost track without an island: give it a side platform
  if (!planned && platformCount > 2 && platformCount % 2 === 0) {
    platforms.push({ x: cursorX + 4.5, width: 4.6, isSide: true, edge: -1, tracks: [platformCount] });
    lastTrackX = cursorX + 4.3;
  }
  // Everything beside the tracks keeps its place, with or without a platform on the outermost track
  const outerPlatform = platforms[platforms.length - 1];
  platforms = withoutUnusedPlatformEdges(platforms, trackSlots, getStationNonBoardingTracks(station.id));
  assignPlatformSides(trackSlots, platforms);

  const farSide = plan?.farSide;
  let farSideX: number | null = null;
  if (farSide?.behind === 'platforms') {
    farSideX = Math.max(farSide.minX, lastTrackX + 3, outerPlatform.x + outerPlatform.width / 2 + 0.2);
    lastTrackX = farSideX + farSide.depthM;
  }

  let depotTrackX: number | null = null;
  if (station.hasDepot || hasBalaiYasa) {
    depotTrackX = lastTrackX + 9.5;
    trackSlots.set(0, { trackIndex: 0, x: depotTrackX, isDepotSiding: true, isFreightSiding: false });
    lastTrackX = depotTrackX + (plan?.depotYard && !hasBalaiYasa ? CARRIAGE_SHED_TRACKS_M : 0);
  }

  let freightTrackX: number | null = null;
  if (freightTerminalLevel >= 1) {
    freightTrackX = lastTrackX + (depotTrackX !== null ? 11.5 : 10.0);
    trackSlots.set(-1, {
      trackIndex: -1,
      x: freightTrackX,
      isDepotSiding: false,
      isFreightSiding: true,
    });
    // Reserve apron clearance (+X) so surrounding kampung/trees stay cleanly outside the freight yard!
    lastTrackX = freightTrackX + (freightTerminalLevel >= 3 ? 21 : 15);
  }

  if (farSide?.behind === 'yard') farSideX = Math.max(farSide.minX, lastTrackX + 13);

  const platformCenterX = (-8.6 + outerPlatform.x + outerPlatform.width / 2) / 2;
  return {
    platformCount,
    trackSlots,
    platforms,
    depotTrackX,
    freightTrackX,
    farSideX,
    lastTrackX,
    platformCenterX,
  };
}

function addMainStationBuilding(
  root: THREE.Group,
  registry: AssetRegistry3D,
  station: Station,
  nightGlowMaterials: THREE.MeshStandardMaterial[]
): void {
  const buildingX = -15.5;
  const stuccoMat = registry.getStdMaterial('st:stucco', {
    color: '#f8f5ef',
    roughness: 0.78,
    metalness: 0.04,
  });
  const railBlueMat = registry.getStdMaterial('st:rail-blue', {
    color: '#005a9c',
    roughness: 0.48,
    metalness: 0.14,
  });
  const railOrangeMat = registry.getStdMaterial('st:rail-orange', {
    color: '#ec7d00',
    roughness: 0.44,
    metalness: 0.12,
  });
  const roofTileMat = registry.getStdMaterial('st:terracotta', {
    color: station.stationClass === 'besar' ? '#334155' : '#9a3412',
    roughness: 0.72,
    metalness: 0.15,
  });
  const pillarMat = registry.getStdMaterial('st:pillar', {
    color: '#e2e8f0',
    roughness: 0.68,
    metalness: 0.08,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#1e3a5f',
    roughness: 0.16,
    metalness: 0.62,
    emissive: new THREE.Color('#fde68a'),
    emissiveIntensity: 0.1,
  });
  nightGlowMaterials.push(glassMat);
  setInteriorStyle(glassMat, 'room');

  if (station.stationClass === 'besar') {
    // Grand Indonesian Terminal Hall (Gambir / Bandung / Yogyakarta / Surabaya Gubeng style)
    const hallLen = 74;
    const hallH = 10.5;
    const mainHall = new THREE.Mesh(registry.getBox(12.5, hallH, hallLen), stuccoMat);
    mainHall.position.set(buildingX, hallH / 2, 0);
    mainHall.castShadow = true;
    mainHall.receiveShadow = true;
    root.add(mainHall);

    // Grand central glass atrium portico
    const atrium = new THREE.Mesh(registry.getBox(13.4, 12.2, 22), stuccoMat);
    atrium.position.set(buildingX, 6.1, 0);
    atrium.castShadow = true;
    root.add(atrium);

    const glassWall = new THREE.Mesh(registry.getBox(13.7, 7.6, 17.5), glassMat);
    glassWall.position.set(buildingX, 5.2, 0);
    root.add(glassWall);

    // Pitched roof wings + central clock tower
    const wingRoof = new THREE.Mesh(registry.getBox(13.8, 1.4, hallLen + 2), roofTileMat);
    wingRoof.position.set(buildingX, hallH + 0.7, 0);
    root.add(wingRoof);

    const clockTower = new THREE.Mesh(registry.getBox(6.8, 7.2, 6.8), stuccoMat);
    clockTower.position.set(buildingX, 15.2, 0);
    clockTower.castShadow = true;
    root.add(clockTower);

    const towerCap = new THREE.Mesh(registry.getBox(7.4, 1.6, 7.4), railBlueMat);
    towerCap.position.set(buildingX, 19.2, 0);
    root.add(towerCap);

    // Blue & Orange fascia ribbon facing tracks
    const fascia = new THREE.Mesh(registry.getBox(0.3, 1.35, hallLen), railBlueMat);
    fascia.position.set(buildingX + 6.32, 9.6, 0);
    root.add(fascia);

    const accent = new THREE.Mesh(registry.getBox(0.34, 0.35, hallLen), railOrangeMat);
    accent.position.set(buildingX + 6.34, 8.75, 0);
    root.add(accent);

    // Colonnade pillars along Side Platform 1
    for (let z = -32; z <= 32; z += 8) {
      const col = new THREE.Mesh(registry.getBox(0.75, 8.2, 0.75), pillarMat);
      col.position.set(-8.9, 4.1, z);
      col.castShadow = true;
      root.add(col);
    }

    // Side wing windows
    for (const wz of [-26, -18, 18, 26]) {
      const win = new THREE.Mesh(registry.getBox(12.8, 3.6, 5.2), glassMat);
      win.position.set(buildingX, 5.2, wz);
      root.add(win);
    }
  } else if (station.stationClass === 'menengah') {
    // Regional Class 1 / Menengah Indonesian Station
    const hallLen = 46;
    const hallH = 7.4;
    const body = new THREE.Mesh(registry.getBox(10.2, hallH, hallLen), stuccoMat);
    body.position.set(buildingX + 1.2, hallH / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    const roof = new THREE.Mesh(registry.getBox(11.6, 1.5, hallLen + 2.4), roofTileMat);
    roof.position.set(buildingX + 1.2, hallH + 0.75, 0);
    root.add(roof);

    const gable = new THREE.Mesh(registry.getBox(11.4, 2.8, 14), railBlueMat);
    gable.position.set(buildingX + 1.2, hallH + 1.4, 0);
    root.add(gable);

    const fascia = new THREE.Mesh(registry.getBox(0.28, 0.95, hallLen), railBlueMat);
    fascia.position.set(buildingX + 6.38, hallH - 0.8, 0);
    root.add(fascia);

    const orangeTrim = new THREE.Mesh(registry.getBox(0.3, 0.28, hallLen), railOrangeMat);
    orangeTrim.position.set(buildingX + 6.4, hallH - 1.4, 0);
    root.add(orangeTrim);

    for (const wz of [-15, -6, 6, 15]) {
      const win = new THREE.Mesh(registry.getBox(10.5, 2.8, 4.4), glassMat);
      win.position.set(buildingX + 1.2, 3.5, wz);
      root.add(win);
    }
  } else {
    // Classic Javanese Small Station House (Stasiun Kecil)
    const hallLen = 28;
    const hallH = 5.4;
    const body = new THREE.Mesh(registry.getBox(8.4, hallH, hallLen), stuccoMat);
    body.position.set(buildingX + 2.2, hallH / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    const roof = new THREE.Mesh(registry.getBox(10.4, 1.6, hallLen + 3.0), roofTileMat);
    roof.position.set(buildingX + 2.2, hallH + 0.75, 0);
    root.add(roof);

    const roofTop = new THREE.Mesh(registry.getBox(6.4, 1.1, hallLen - 2.0), roofTileMat);
    roofTop.position.set(buildingX + 2.2, hallH + 1.9, 0);
    root.add(roofTop);

    const fascia = new THREE.Mesh(registry.getBox(0.25, 0.7, hallLen), railBlueMat);
    fascia.position.set(buildingX + 6.46, hallH - 0.7, 0);
    root.add(fascia);

    for (const wz of [-8, 0, 8]) {
      const win = new THREE.Mesh(registry.getBox(8.7, 2.2, 3.6), glassMat);
      win.position.set(buildingX + 2.2, 2.6, wz);
      root.add(win);
    }
  }

  // Prominent Station Nameboard facing the platforms
  const boardTex = createStationNameboardTexture(registry, station.code, station.name, station.daop);
  if (boardTex) {
    const boardMat = registry.getBasicMaterial(`st:nameboard:${station.code}`, { map: boardTex });
    const boardW = station.stationClass === 'besar' ? 16 : 11.5;
    const boardH = station.stationClass === 'besar' ? 3.8 : 2.8;
    const board = new THREE.Mesh(registry.getBox(0.24, boardH, boardW), boardMat);
    const boardY =
      station.stationClass === 'besar' ? 11.2 : station.stationClass === 'menengah' ? 8.2 : 6.0;
    board.position.set(-8.6, boardY, 0);
    root.add(board);
  }
}

function addPlatformsAndCanopies(
  root: THREE.Group,
  registry: AssetRegistry3D,
  station: Station,
  platforms: StationPlatform3D[],
  platformLengthM: number,
  lampLightMaterials: THREE.MeshBasicMaterial[],
  options: {
    isTerminus?: boolean;
    /** Z ranges with a canopy, where a hall covers the rest. Without it one canopy spans the middle. */
    canopySpans?: ReadonlyArray<readonly [number, number]>;
    canopyStyle?: CanopyStyle;
    /** Z range of platform 1 below a roof of the station model. */
    platformOneHall?: readonly [number, number];
    hasFootbridge?: boolean;
    /** Holes for stairs in the platforms, by height of the track bed. */
    openings?: ReadonlyMap<number, readonly Opening[]>;
    /** Elevated deck that shelters the platforms below it. */
    deck?: { fromX: number; toX: number; undersideY: number };
  } = {}
): void {
  const { isTerminus = false, canopyStyle = 'flat', platformOneHall, hasFootbridge = !isTerminus } = options;
  const tileTex = createPlatformTileTexture(registry);
  const repeatZPlat = Math.max(8, Math.round(platformLengthM / 4.2));
  if (tileTex) {
    tileTex.wrapS = THREE.RepeatWrapping;
    tileTex.wrapT = THREE.RepeatWrapping;
    tileTex.repeat.set(2, repeatZPlat);
  }
  const terrazzoPbr = createTerrazzoPlatformPbrMaps(registry, 2, repeatZPlat);
  const concreteMat = registry.getStdMaterial('st:platform-concrete-v2', {
    color: '#dfd8ce',
    ...(tileTex ? { map: tileTex } : {}),
    normalMap: terrazzoPbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: terrazzoPbr.ormMap,
    aoMap: terrazzoPbr.ormMap,
    aoMapIntensity: 0.85,
    roughness: 0.92,
    metalness: 0.04,
  });
  concreteMat.userData.__wetSurface = true;
  concreteMat.userData.__baseRoughness = 0.92;

  const curbMat = registry.getStdMaterial('st:platform-curb', {
    color: '#64748b',
    roughness: 0.8,
    metalness: 0.08,
  });
  const safetyTex = createSafetyLineTexture(registry);
  const repeatZTactile = Math.max(12, Math.round(platformLengthM / 2.6));
  if (safetyTex) {
    safetyTex.wrapS = THREE.ClampToEdgeWrapping;
    safetyTex.wrapT = THREE.RepeatWrapping;
    safetyTex.repeat.set(1, repeatZTactile);
  }
  const tactilePbr = createSafetyTactilePbrMaps(registry, repeatZTactile);
  const tactileMat = registry.getStdMaterial('st:tactile-yellow-v2', {
    color: '#ffffff',
    ...(safetyTex ? { map: safetyTex } : { color: '#eab308' }),
    normalMap: tactilePbr.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: tactilePbr.ormMap,
    aoMap: tactilePbr.ormMap,
    aoMapIntensity: 0.78,
    roughness: 0.85,
    metalness: 0.04,
  });
  tactileMat.userData.__wetSurface = true;
  const canopyRoofMat = registry.getStdMaterial('st:canopy-roof', {
    color: station.stationClass === 'besar' ? '#1e3a5f' : '#334155',
    roughness: 0.5,
    metalness: 0.32,
  });
  const steelMat = registry.getStdMaterial('st:steel-pillar', {
    color: '#475569',
    roughness: 0.52,
    metalness: 0.48,
  });
  const benchMat = registry.getStdMaterial('st:bench', {
    color: '#005a9c',
    roughness: 0.45,
    metalness: 0.2,
  });
  const lampMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
  lampLightMaterials.push(lampMat);

  const platH = 1.02; // High Indonesian platform level
  const canopyLen = isTerminus
    ? platformLengthM - 14
    : Math.min(platformLengthM * 0.72, station.stationClass === 'besar' ? 140 : 88);
  const canopySpans = options.canopySpans ?? [[-canopyLen / 2, canopyLen / 2]];
  const spansBesideHall = canopySpans.flatMap(([from, to]) =>
    platformOneHall ? [[from, platformOneHall[0]], [platformOneHall[1], to]].filter(([a, b]) => b - a > 12) : []
  );
  const badgeZs = options.canopySpans ? options.canopySpans.map(([from, to]) => (from + to) / 2) : [-22, 22];

  for (const plat of platforms) {
    const baseY = plat.elevationY ?? 0;
    const canopyH = baseY + (station.stationClass === 'besar' ? 6.6 : 5.4);
    const floorY = baseY + platH;
    // Raised concrete deck
    const openings = (options.openings?.get(baseY) ?? [])
      .filter((ring) => ring.every(([x]) => Math.abs(x - plat.x) < plat.width / 2))
      .map((ring): Opening => ring.map(([x, z]) => [x - plat.x, z]));
    const deckGeo =
      openings.length > 0
        ? registry.getGeometry(`st:deck-open:${baseY}:${plat.x}:${plat.width}:${platformLengthM}`, () =>
            buildSlabWithOpenings(plat.width, platH, platformLengthM, openings)
          )
        : registry.getBox(plat.width, platH, platformLengthM);
    const deck = new THREE.Mesh(deckGeo, concreteMat);
    deck.position.set(plat.x, baseY + platH / 2, 0);
    deck.receiveShadow = true;
    deck.castShadow = true;
    root.add(deck);

    // Side safety curbs + yellow tactile warning strip
    const edges = plat.isSide ? [plat.edge ?? 1] : [-1, 1];
    for (const edge of edges) {
      const curb = new THREE.Mesh(registry.getBox(0.24, platH + 0.02, platformLengthM), curbMat);
      curb.position.set(plat.x + edge * (plat.width / 2 - 0.1), baseY + platH / 2, 0);
      root.add(curb);

      const tactile = new THREE.Mesh(registry.getBox(0.28, 0.03, platformLengthM - 2), tactileMat);
      tactile.position.set(plat.x + edge * (plat.width / 2 - 0.55), floorY + 0.02, 0);
      root.add(tactile);
    }

    // Platform Canopy & Support Columns
    const canopyW = plat.isSide ? plat.width + 1.8 : plat.width + 2.4;
    const { deck: roofDeck } = options;
    const isBelowDeck = roofDeck !== undefined && baseY === 0 && plat.x > roofDeck.fromX && plat.x < roofDeck.toX;
    const isInHall = platformOneHall !== undefined && plat.tracks.includes(1);
    for (const [fromZ, toZ] of isInHall ? spansBesideHall : canopySpans) {
      const spanLen = toZ - fromZ;
      if (isBelowDeck) {
        // The deck is the roof: only a rail with lamps and signs hangs below it
        const rail = new THREE.Mesh(registry.getBox(0.6, 0.14, spanLen - 4), steelMat);
        rail.position.set(plat.x, canopyH, (fromZ + toZ) / 2);
        root.add(rail);
      } else if (canopyStyle === 'flat') {
        const canopy = new THREE.Mesh(registry.getBox(canopyW, 0.24, spanLen), canopyRoofMat);
        canopy.position.set(plat.x, canopyH, (fromZ + toZ) / 2);
        canopy.castShadow = true;
        root.add(canopy);
      } else {
        addStyledCanopy(root, registry, canopyStyle, { x: plat.x, width: canopyW, fromZ, toZ, floorY, canopyY: canopyH });
      }

      // Glowing overhead LED canopy strips
      const ledStrip = new THREE.Mesh(registry.getBox(0.36, 0.08, spanLen - 6), lampMat);
      ledStrip.position.set(plat.x, canopyH - 0.16, (fromZ + toZ) / 2);
      root.add(ledStrip);

      const postStep = 14;
      for (let z = fromZ + 6; z <= toZ - 6; z += postStep) {
        if (isBelowDeck) {
          const hanger = new THREE.Mesh(registry.getBox(0.09, roofDeck.undersideY - canopyH, 0.09), steelMat);
          hanger.position.set(plat.x, (roofDeck.undersideY + canopyH) / 2, z);
          root.add(hanger);
        } else if (canopyStyle === 'flat') {
          const post = new THREE.Mesh(registry.getCylinder(0.14, 0.18, canopyH - floorY, 8), steelMat);
          post.position.set(plat.x, floorY + (canopyH - floorY) / 2, z);
          post.castShadow = true;
          root.add(post);
        }

        // Passenger waiting bench between posts
        if (z >= fromZ + 14 && z <= toZ - 14) {
          const bench = new THREE.Mesh(registry.getBox(0.75, 0.52, 2.8), benchMat);
          // The piers of the deck stand in the middle
          bench.position.set(plat.x + (isBelowDeck ? 1.25 : 0), floorY + 0.26, z + postStep / 2);
          root.add(bench);
        }
      }
    }

    // Hanging Jalur indicator badges on platform canopy
    for (const trackNo of plat.tracks) {
      const badgeTex = createTrackBadgeTexture(registry, trackNo);
      if (badgeTex) {
        const badgeMat = registry.getBasicMaterial(`st:track-badge:${trackNo}`, { map: badgeTex });
        const offsetSide = plat.isSide ? (plat.edge ?? 1) * 1.8 : plat.tracks.indexOf(trackNo) === 0 ? -1.4 : 1.4;
        for (const bz of badgeZs) {
          const badge = new THREE.Mesh(registry.getBox(0.14, 1.05, 1.05), badgeMat);
          badge.position.set(plat.x + offsetSide, canopyH + (isInHall ? 0.3 : -0.78), bz);
          root.add(badge);
        }
      }
    }
  }

  // Elevated Glass JPO Skybridge connecting all platforms on Stasiun Besar.
  // A terminus needs none: passengers walk around the buffer stops.
  if (hasFootbridge && station.stationClass === 'besar' && platforms.length >= 2) {
    const firstX = platforms[0].x;
    const lastX = platforms[platforms.length - 1].x;
    const bridgeW = lastX - firstX + 4.5;
    const bridgeCenterX = (firstX + lastX) / 2;
    const bridgeY = 8.4;

    const deck = new THREE.Mesh(registry.getBox(bridgeW, 0.45, 4.4), steelMat);
    deck.position.set(bridgeCenterX, bridgeY, 16);
    deck.castShadow = true;
    root.add(deck);

    const bridgeRoof = new THREE.Mesh(registry.getBox(bridgeW, 0.3, 4.8), canopyRoofMat);
    bridgeRoof.position.set(bridgeCenterX, bridgeY + 2.9, 16);
    root.add(bridgeRoof);

    const glassWallMat = registry.getMaterial('st:jpo-glass-glsl', () =>
      createArchitecturalGlassShaderMaterial({
        baseTint: '#1d4d73',
        interiorGlow: '#fef08a',
        opacity: 0.46,
      })
    );
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(registry.getBox(bridgeW, 2.3, 0.1), glassWallMat);
      wall.position.set(bridgeCenterX, bridgeY + 1.45, 16 + side * 2.15);
      root.add(wall);
    }

    for (const plat of platforms) {
      const stairCore = new THREE.Mesh(registry.getBox(2.2, bridgeY - platH, 3.2), concreteMat);
      stairCore.position.set(plat.x, platH + (bridgeY - platH) / 2, 16);
      root.add(stairCore);
    }
  }
}

function addDepotWorkshopShed(
  root: THREE.Group,
  registry: AssetRegistry3D,
  depotTrackX: number,
  isBalaiYasa: boolean
): void {
  const stuccoPbr = createHeritageWallPbrMaps(registry);
  const wallMat = registry.getStdMaterial(isBalaiYasa ? 'st:by-wall-v2' : 'st:depot-wall-v2', {
    color: isBalaiYasa ? '#f1ede3' : '#e2e8f0',
    normalMap: stuccoPbr.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: stuccoPbr.ormMap,
    aoMap: stuccoPbr.ormMap,
    aoMapIntensity: 0.75,
    roughness: 0.92,
    metalness: 0.1,
  });
  const brickMat = registry.getStdMaterial('st:by-brick', {
    color: '#9c4330',
    roughness: 0.82,
    metalness: 0.06,
  });
  const roofMat = registry.getStdMaterial(isBalaiYasa ? 'st:by-roof' : 'st:depot-roof', {
    color: isBalaiYasa ? '#9a3412' : '#0f4c81',
    roughness: 0.54,
    metalness: 0.28,
  });
  const steelMat = registry.getStdMaterial('st:depot-steel', {
    color: '#334155',
    roughness: 0.48,
    metalness: 0.62,
  });
  const tankMat = registry.getStdMaterial('st:fuel-tank', {
    color: '#f8fafc',
    roughness: 0.36,
    metalness: 0.32,
  });
  const stripeMat = registry.getStdMaterial('st:rail-orange', {
    color: '#ec7d00',
    roughness: 0.42,
    metalness: 0.14,
  });
  const yellowMat = registry.getStdMaterial('st:depot-yellow', {
    color: '#eab308',
    roughness: 0.42,
    metalness: 0.2,
  });
  const clerestoryGlassMat = registry.getMaterial('st:depot-glass-glsl', () =>
    createArchitecturalGlassShaderMaterial({
      baseTint: '#1e3a5f',
      interiorGlow: '#fde68a',
      opacity: 0.54,
    })
  );

  const shedLen = isBalaiYasa ? 68 : 48;
  const shedW = 10.6;
  const shedH = isBalaiYasa ? 8.6 : 7.6;
  const shedZ = -26;

  // Inspection pit curb lines & side walkways
  for (const side of [-1, 1]) {
    const walkway = new THREE.Mesh(registry.getBox(2.2, 0.2, shedLen), wallMat);
    walkway.position.set(depotTrackX + side * 3.4, 0.1, shedZ);
    walkway.receiveShadow = true;
    root.add(walkway);

    const curbLine = new THREE.Mesh(registry.getBox(0.14, 0.04, shedLen - 2), yellowMat);
    curbLine.position.set(depotTrackX + side * 1.35, 0.22, shedZ);
    root.add(curbLine);

    // Lower wainscot + ribbon glass + upper cladding wall
    const lowerWall = new THREE.Mesh(
      registry.getBox(0.45, 2.8, shedLen),
      isBalaiYasa ? brickMat : wallMat
    );
    lowerWall.position.set(depotTrackX + side * (shedW / 2), 1.4, shedZ);
    lowerWall.castShadow = true;
    lowerWall.receiveShadow = true;
    root.add(lowerWall);

    const winRibbon = new THREE.Mesh(registry.getBox(0.28, 2.0, shedLen - 2), clerestoryGlassMat);
    winRibbon.position.set(depotTrackX + side * (shedW / 2), 3.8, shedZ);
    root.add(winRibbon);

    const upperWall = new THREE.Mesh(registry.getBox(0.45, shedH - 4.8, shedLen), wallMat);
    upperWall.position.set(depotTrackX + side * (shedW / 2), 4.8 + (shedH - 4.8) / 2, shedZ);
    upperWall.castShadow = true;
    root.add(upperWall);
  }

  // Front & rear portal headers with orange stripe (clear height >= 6.0m)
  for (const dz of [-shedLen / 2, shedLen / 2]) {
    const header = new THREE.Mesh(registry.getBox(shedW + 0.8, shedH - 6.0, 0.55), roofMat);
    header.position.set(depotTrackX, 6.0 + (shedH - 6.0) / 2, shedZ + dz);
    root.add(header);
    const band = new THREE.Mesh(registry.getBox(shedW + 0.9, 0.36, 0.62), stripeMat);
    band.position.set(depotTrackX, 6.18, shedZ + dz);
    root.add(band);
  }

  // Pitched industrial roof + central clerestory skylight monitor
  for (const side of [-1, 1]) {
    const slope = new THREE.Mesh(registry.getBox(shedW * 0.56, 0.28, shedLen + 1.8), roofMat);
    slope.position.set(depotTrackX + side * (shedW * 0.26), shedH + 0.65, shedZ);
    slope.rotation.z = side * -0.18;
    slope.castShadow = true;
    root.add(slope);
  }
  const monitorGlass = new THREE.Mesh(registry.getBox(2.8, 1.15, shedLen - 3), clerestoryGlassMat);
  monitorGlass.position.set(depotTrackX, shedH + 1.55, shedZ);
  root.add(monitorGlass);
  const monitorCap = new THREE.Mesh(registry.getBox(3.4, 0.22, shedLen - 1.5), stripeMat);
  monitorCap.position.set(depotTrackX, shedH + 2.2, shedZ);
  root.add(monitorCap);

  // Twin Diesel Fuel Storage Tanks + orange band + sanding tower next to depot
  for (const tz of [11, 17.5]) {
    const tank = new THREE.Mesh(registry.getCylinder(2.1, 2.1, 5.6, 14), tankMat);
    tank.position.set(depotTrackX + 8.6, 2.8, tz);
    tank.castShadow = true;
    root.add(tank);

    const tankRing = new THREE.Mesh(registry.getCylinder(2.16, 2.16, 0.62, 14), stripeMat);
    tankRing.position.set(depotTrackX + 8.6, 3.4, tz);
    root.add(tankRing);
  }

  // Sanding tower beside shed
  const sandSilo = new THREE.Mesh(registry.getCylinder(1.0, 1.0, 2.6, 12), wallMat);
  sandSilo.position.set(depotTrackX + 7.2, 5.4, -4);
  root.add(sandSilo);
  const sandLeg = new THREE.Mesh(registry.getBox(0.35, 4.2, 0.35), steelMat);
  sandLeg.position.set(depotTrackX + 7.2, 2.1, -4);
  root.add(sandLeg);
}

function addElectrifiedCatenary(
  root: THREE.Group,
  registry: AssetRegistry3D,
  passengerXs: number[],
  { zMin = -190, elevationY = 0, throat, trackNumbers = [] }: {
    zMin?: number;
    elevationY?: number;
    /** Curves beyond the platforms, with the track number for every X. */
    throat?: YardThroatLayout;
    trackNumbers?: readonly number[];
  } = {}
): void {
  if (passengerXs.length === 0) return;
  const xAt = (i: number, z: number) => throat?.sampleX(trackNumbers[i], z) ?? passengerXs[i];
  const mastMat = registry.getStdMaterial('st:catenary-mast', {
    color: '#64748b',
    roughness: 0.52,
    metalness: 0.58,
  });
  const insulatorMat = registry.getStdMaterial('st:catenary-insulator', {
    color: '#991b1b',
    roughness: 0.35,
    metalness: 0.15,
  });
  const wireMat = registry.getBasicMaterial('st:catenary-wire', { color: '#334155' });
  const contactWireMat = registry.getBasicMaterial('st:catenary-contact', { color: '#1e293b' });

  const CONTACT_WIRE_Y = elevationY + 4.82; // Exact match with Blender V2 KRL pantograph collector shoe (Z = 4.82 m)!
  const MESSENGER_WIRE_Y = elevationY + 5.65;
  const CROSS_BEAM_Y = elevationY + 6.35;

  for (let z = -180; z <= 180; z += 45) {
    if (z < zMin) continue;
    const xsHere = passengerXs.map((_, i) => xAt(i, z));
    const minTrackX = Math.min(...xsHere);
    const maxTrackX = Math.max(...xsHere);
    const spanW = maxTrackX - minTrackX + 6;
    const midX = (minTrackX + maxTrackX) / 2;
    for (const mx of [minTrackX - 2.8, maxTrackX + 2.8]) {
      const mast = new THREE.Mesh(registry.getBox(0.32, 7.0, 0.32), mastMat);
      mast.position.set(mx, elevationY + 3.5, z);
      root.add(mast);
    }
    const crossBeam = new THREE.Mesh(registry.getBox(spanW, 0.24, 0.26), mastMat);
    crossBeam.position.set(midX, CROSS_BEAM_Y, z);
    root.add(crossBeam);

    // Per-track insulator + cantilever dropper hanging down to messenger & contact wire!
    for (const tx of xsHere) {
      const ins = new THREE.Mesh(registry.getCylinder(0.08, 0.08, 0.28, 6), insulatorMat);
      ins.position.set(tx, CROSS_BEAM_Y - 0.32, z);
      root.add(ins);
      const dropper = new THREE.Mesh(
        registry.getBox(0.035, MESSENGER_WIRE_Y - CONTACT_WIRE_Y, 0.035),
        mastMat
      );
      dropper.position.set(tx, (MESSENGER_WIRE_Y + CONTACT_WIRE_Y) / 2, z);
      root.add(dropper);
    }
  }

  // Per-track 1500V DC contact wire (Y = 4.82m) + messenger wire (Y = 5.65m) over EVERY passenger track!
  const curvedWires: TrackBranch[] = [];
  passengerXs.forEach((tx, i) => {
    const straight = throat?.straight.get(trackNumbers[i]) ?? [-190, 190];
    for (const [end, reach] of [[-190, straight[0]], [190, straight[1]]]) {
      if (Math.abs(reach) < 190) curvedWires.push({ fromZ: reach, toZ: end, xAt: (z) => xAt(i, z) });
    }
    const startZ = Math.max(zMin, -190, straight[0]);
    const endZ = Math.min(190, straight[1]);
    const wireLen = endZ - startZ;
    const wireZ = (endZ + startZ) / 2;
    const contactWire = new THREE.Mesh(registry.getBox(0.032, 0.032, wireLen), contactWireMat);
    contactWire.position.set(tx, CONTACT_WIRE_Y, wireZ);
    root.add(contactWire);

    const messengerWire = new THREE.Mesh(registry.getBox(0.026, 0.026, wireLen), wireMat);
    messengerWire.position.set(tx, MESSENGER_WIRE_Y, wireZ);
    root.add(messengerWire);
  });
  addWireBranches(root, contactWireMat, curvedWires, CONTACT_WIRE_Y);
  addWireBranches(root, wireMat, curvedWires, MESSENGER_WIRE_Y);
}

/** Paved squares around a dedicated station model, with planters for their shade trees. */
function addPlazas(root: THREE.Group, registry: AssetRegistry3D, plazas: StationSite['plazas']): void {
  const tileTex = registry.getSignTexture('st:plaza-tiles', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#8f8a80';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = ['#cbc3b3', '#c2b9a8', '#d2cabb', '#b98f78'][(i * 7 + (i >> 2)) % 4];
      ctx.fillRect((i % 4) * 32 + 1, (i >> 2) * 32 + 1, 30, 30);
    }
  });
  if (tileTex) {
    tileTex.wrapS = THREE.RepeatWrapping;
    tileTex.wrapT = THREE.RepeatWrapping;
  }
  const material = registry.getStdMaterial('st:plaza', { map: tileTex, roughness: 0.9 });
  material.userData.__wetSurface = true;
  material.userData.__baseRoughness = 0.9;
  plazas.forEach(({ x, z, width, depth }) => {
    const geometry = registry.getGeometry(`st:plaza:${width}:${depth}`, () => {
      const slab = new THREE.BoxGeometry(width, 0.1, depth);
      const uv = slab.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (width / 4), uv.getY(i) * (depth / 4));
      return slab;
    });
    const slab = new THREE.Mesh(geometry, material);
    slab.position.set(x, -0.004, z);
    slab.receiveShadow = true;
    root.add(slab);
  });

  const spots = plazas.flatMap((plaza) => plaza.trees);
  if (spots.length === 0) return;
  const planterMat = registry.getStdMaterial('st:plaza-planter', { color: '#6d727b', roughness: 0.8 });
  const planters = new THREE.InstancedMesh(registry.getBox(2.4, 0.55, 2.4), planterMat, spots.length);
  const matrix = new THREE.Matrix4();
  spots.forEach((spot, i) => planters.setMatrixAt(i, matrix.makeTranslation(spot.x, 0.27, spot.z)));
  planters.computeBoundingSphere();
  root.add(planters);
}

/** The square in front of a terminus. Its trees keep the view of the entrance open. */
function getTerminusPlaza(site: NonNullable<StationSite['headBuilding']>): StationSite['plazas'][number] {
  const { centerX, plazaDepthM: depth, plazaWidthM: width } = site;
  const facadeZ = site.platformEndZ - site.headBuildingDepthM;
  const trees: Array<{ x: number; z: number }> = [];
  for (let row = 9; row < depth; row += 16) {
    for (let x = -46; x <= 46; x += 11.5) {
      if (Math.abs(x) > 20 && Math.abs(x) < width / 2 - 2) trees.push({ x: centerX + x, z: facadeZ - row });
    }
  }
  return { x: centerX, z: facadeZ - depth / 2, width, depth, trees };
}

/** Concrete walls along both sides of the terminus yard, from the head building to the open end. */
function addTerminusBoundaryWalls(
  root: THREE.Group,
  registry: AssetRegistry3D,
  platformEndZ: number,
  eastX: number
): void {
  const wallMat = registry.getStdMaterial('fc:fence-plinth', { color: '#cbd5e1', roughness: 0.88 });
  const openZ = 200;
  const length = openZ - platformEndZ;
  for (const x of [-10.4, eastX]) {
    const wall = new THREE.Mesh(registry.getBox(0.42, 2.35, length), wallMat);
    wall.position.set(x, 1.18, (openZ + platformEndZ) / 2);
    root.add(wall);
  }
}

/** Bare earth between houses and streets, by region. */
const SOIL_COLORS: Record<Station['terrain'], string> = {
  urban: '#a89c8a',
  coastal: '#b3a58a',
  highland: '#a08a6e',
  valley: '#a18f72',
};

/** Open land of stations without known surroundings, tinted by terrain. */
function createOpenGroundMaterial(registry: AssetRegistry3D, terrain: Station['terrain']): THREE.MeshStandardMaterial {
  const fallbackColors = { urban: '#b8c2cc', coastal: '#cbb996', highland: '#628b4f', valley: '#79a14f' };
  const map = createTropicalGroundGradientTexture(registry, terrain);
  const pbr = createTropicalGroundPbrMaps(registry, terrain);
  const material = registry.getStdMaterial(`st:ground-grad-v2:${terrain}`, {
    ...(map ? { color: '#ffffff', map } : { color: fallbackColors[terrain] }),
    normalMap: pbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: pbr.ormMap,
    aoMap: pbr.ormMap,
    aoMapIntensity: 0.85,
    roughness: 1.0,
    metalness: 0.02,
  });
  material.userData.__wetSurface = true;
  material.userData.__baseRoughness = 1.0;
  return material;
}

function addSurroundingEnvironment(
  root: THREE.Group,
  registry: AssetRegistry3D,
  station: Station,
  lastTrackX: number,
  nightGlowMaterials: THREE.MeshStandardMaterial[],
  lampLightMaterials: THREE.MeshBasicMaterial[],
  maxTrees: number,
  waterOpts: {
    enablePlanarReflection: boolean;
    enableWaterCaustics: boolean;
    disposables: Array<{ dispose: () => void }>;
  } | undefined,
  site: StationSite,
  surroundings?: StationSurroundings | null
): void {
  const { headBuilding, groundOpenings = [], groundToZ = GROUND_M / 2 } = site;
  const rand = seededRand(`env:${station.id}`);

  const isClear = (x: number, z: number) =>
    // A larger freight yard takes the ground next to the outer track
    (x > site.clearBeyondX || x < -10 || (headBuilding !== undefined && z < headBuilding.platformEndZ)) &&
    !site.pavedAreas.some((area) => Math.abs(x - area.x) < area.width / 2 && Math.abs(z - area.z) < area.depth / 2);
  const groundMat = surroundings
    ? createSoilMaterial(registry, `st:ground-soil:${station.id}`, SOIL_COLORS[station.terrain], {
        grass: station.terrain === 'urban' ? 0.55 : 0.8,
        contactShade: createBuildingShade(registry, `st:ground-shade:${station.id}`, surroundings, isClear, [
          -GROUND_M / 2,
          -GROUND_M / 2,
          GROUND_M,
          groundToZ + GROUND_M / 2,
        ]),
      })
    : createOpenGroundMaterial(registry, station.terrain);

  // Clip coastal ground cleanly at the port quay edge so submerged seabed & water caustics shine!
  const isCoastal = station.terrain === 'coastal' && !surroundings;
  const coastalShoreX = lastTrackX + 36;
  const groundDepth = groundToZ + GROUND_M / 2;
  const groundZ = groundToZ - groundDepth / 2;
  const ground = new THREE.Mesh(
    groundOpenings.length > 0
      ? registry.getGeometry(`st:ground-open:${station.id}`, () => {
          const holes = groundOpenings.map((ring) => ring.map(([x, z]) => [x, z - groundZ] as const));
          return buildSlabWithOpenings(GROUND_M, 0.2, groundDepth, holes, GROUND_M);
        })
      : registry.getBox(isCoastal ? 360 : GROUND_M, 0.2, GROUND_M),
    groundMat
  );
  ground.position.set(isCoastal ? coastalShoreX - 180 : 0, -0.1, groundZ);
  ground.receiveShadow = true;
  root.add(ground);

  if (surroundings) {
    if (headBuilding) addTerminusBoundaryWalls(root, registry, headBuilding.platformEndZ, lastTrackX + 6.5);
    addPlazas(root, registry, site.plazas);
    addStationSurroundings(root, registry, surroundings, {
      isClear,
      nightGlowMaterials,
      lampLightMaterials,
    });
    addIndonesianFlora(root, registry, station, {
      westSafeX: 0,
      eastSafeX: 0,
      maxTrees,
      avenueOnly: true,
      positions: [...getSurroundingTrees(surroundings), ...site.plazas.flatMap((plaza) => plaza.trees), ...(site.squareTrees ?? [])],
    });
    return;
  }

  // Station Forecourt: Drop-Off Lobby, Parking Lot, Perimeter Fence, Kanstin Sidewalks & Jalan Raya
  const facadeWestX = station.stationClass === 'besar' ? -21.8 : station.stationClass === 'menengah' ? -19.5 : -17.5;
  // At a terminus the street side lies beyond the buffer stops: turn the whole forecourt by 90 degrees
  let forecourtRoot = root;
  let forecourtFacadeX = facadeWestX;
  if (headBuilding) {
    forecourtRoot = new THREE.Group();
    forecourtRoot.position.x = headBuilding.centerX;
    forecourtRoot.rotation.y = -Math.PI / 2;
    root.add(forecourtRoot);
    forecourtFacadeX = headBuilding.platformEndZ - headBuilding.headBuildingDepthM;
    addTerminusBoundaryWalls(root, registry, headBuilding.platformEndZ, lastTrackX + 6.5);
  }
  addStationForecourtAndRoadside(forecourtRoot, registry, station, {
    facadeX: forecourtFacadeX,
    outwardDir: -1,
    oppositeTrackEdgeX: headBuilding ? null : lastTrackX + 6.5,
    withLobby: !headBuilding,
    densityScale: maxTrees / 64,
    lampLightMaterials,
  });

  // Authentic varied Indonesian local flora (Beringin, Ketapang Kencana, Palem Raja/Kelapa,
  // Trembesi/Tabebuya/Flamboyan, & Pisang clumps) lining sidewalks, plazas & kampung edges
  const sceneryRoot = headBuilding ? new THREE.Group() : root;
  if (headBuilding) {
    // Keep the neighbourhood clear of the street in front of the head building
    sceneryRoot.position.z = TERMINUS_SCENERY_SHIFT_M;
    root.add(sceneryRoot);
  }
  addIndonesianFlora(sceneryRoot, registry, station, {
    westSafeX: headBuilding ? -12 : facadeWestX - 49,
    eastSafeX: lastTrackX + 9,
    avenueXs: headBuilding ? [] : [facadeWestX - 29.5, facadeWestX - 49.5],
    maxTrees,
    isGambirMedanMerdeka: false,
  });

  // Terrain-specific Landmarks + Detailed Per-Window Skyscrapers & Dense Indonesian Kampung
  if (headBuilding) {
    addIndonesianFlora(forecourtRoot, registry, station, {
      westSafeX: 0,
      eastSafeX: 0,
      avenueXs: [forecourtFacadeX + 5, forecourtFacadeX - 29.5, forecourtFacadeX - 49.5],
      maxTrees,
      avenueOnly: true,
    });
  }

  addDetailedCityAndKampung(sceneryRoot, registry, station, {
    westEdgeX: headBuilding ? -14 : facadeWestX - 52,
    eastEdgeX: lastTrackX + 12,
    densityScale: maxTrees / 64,
    nightGlowMaterials,
  });

  if (station.terrain === 'coastal') {
    // Java Sea Animated Tropical Water + Dual-Octave Voronoi RGB Caustics + Half-Res Planar Reflection!
    const seaRes = addCoastalJavaSeaWithCaustics(root, registry, {
      shoreStartX: coastalShoreX,
      enablePlanarReflection: waterOpts?.enablePlanarReflection ?? false,
      enableWaterCaustics: waterOpts?.enableWaterCaustics ?? true,
    });
    waterOpts?.disposables.push(...seaRes.disposables);

    // Port warehouses lining the quay (spaced cleanly so sea & caustics stay gloriously visible!)
    const stuccoPbr = createHeritageWallPbrMaps(registry);
    const whMat = registry.getStdMaterial('st:warehouse-v2', {
      color: '#dce3ec',
      normalMap: stuccoPbr.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: stuccoPbr.ormMap,
      roughness: 0.85,
    });
    const whRoofMat = registry.getStdMaterial('st:warehouse-roof', {
      color: '#1e3a5f',
      roughness: 0.52,
      metalness: 0.35,
    });
    for (let i = 0; i < 4; i++) {
      const wz = -108 + i * 72;
      const wh = new THREE.Mesh(registry.getBox(12, 6.4, 20), whMat);
      wh.position.set(lastTrackX + 24, 3.2, wz);
      wh.castShadow = true;
      wh.receiveShadow = true;
      root.add(wh);
      const whRoof = new THREE.Mesh(registry.getBox(12.8, 0.45, 20.8), whRoofMat);
      whRoof.position.set(lastTrackX + 24, 6.55, wz);
      root.add(whRoof);
    }
  } else if (station.terrain === 'highland') {
    // Organic noise-sculpted Priangan volcanic hills & mountain ridges (replaces pointy 7-sided cones!)
    const hillPbr = createTropicalGroundPbrMaps(registry, 'highland');
    const mtnMat = registry.getStdMaterial('st:mountain-v2', {
      color: '#3f6224',
      normalMap: hillPbr.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: hillPbr.ormMap,
      roughness: 0.95,
    });
    const peakMat = registry.getStdMaterial('st:mountain-far-v2', {
      color: '#4c752b',
      normalMap: hillPbr.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: hillPbr.ormMap,
      roughness: 0.97,
    });
    const ridgeGeo = registry.getGeometry('st:mtn-ridge-v2', () => {
      const g = new THREE.SphereGeometry(34, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const ang = Math.atan2(vz, vx);
        const elev = Math.max(0, vy / 34);
        const ridge =
          1 +
          0.16 * Math.sin(ang * 3.0 + 0.6) +
          0.1 * Math.cos(ang * 5.0 - elev * 2.4) +
          0.06 * Math.sin((vx + vz) * 0.08);
        pos.setXYZ(i, vx * ridge, vy * (0.76 + 0.34 * ridge), vz * ridge);
      }
      g.computeVertexNormals();
      return g;
    });
    for (let i = 0; i < 10; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const mtn = new THREE.Mesh(ridgeGeo, i % 3 === 0 ? peakMat : mtnMat);
      const sc = 0.78 + rand() * 0.48;
      mtn.scale.set(sc * 1.05, sc * 0.92, sc * 1.25);
      mtn.rotation.y = rand() * Math.PI * 2;
      mtn.position.set(
        side === 1 ? lastTrackX + 152 + rand() * 58 : -158 - rand() * 58,
        -2.5,
        (rand() - 0.5) * 440
      );
      root.add(mtn);
    }
    // Distant northern Priangan volcanic backdrop ridges along far -Z horizon (framing Bandung golden sky!)
    for (let i = 0; i < 3; i++) {
      const farMtn = new THREE.Mesh(ridgeGeo, peakMat);
      const sc = 1.05 + rand() * 0.45;
      farMtn.scale.set(sc * 1.45, sc * 1.15, sc * 1.1);
      farMtn.rotation.y = rand() * Math.PI * 2;
      farMtn.position.set(-110 + i * 115 + (rand() - 0.5) * 28, -3, -265 - rand() * 45);
      root.add(farMtn);
    }
  } else if (station.terrain === 'valley') {
    // Shimmering Javanese valley irrigation canal with animated caustics & planar reflection
    const canalRes = addValleyIrrigationCanal(root, registry, {
      canalCenterX: lastTrackX + 26,
      enablePlanarReflection: waterOpts?.enablePlanarReflection ?? false,
      enableWaterCaustics: waterOpts?.enableWaterCaustics ?? true,
    });
    waterOpts?.disposables.push(...canalRes.disposables);

    // Valley: patchwork Javanese rice paddies (sawah)
    const paddyColors = ['#7cb81e', '#5d9314', '#94c932', '#d4a619'];
    for (let i = 0; i < 18; i++) {
      const mat = registry.getStdMaterial(`st:paddy-v2:${i % paddyColors.length}`, {
        color: paddyColors[i % paddyColors.length],
        roughness: 0.78,
      });
      mat.userData.__wetSurface = true;
      const patch = new THREE.Mesh(registry.getBox(26 + rand() * 24, 0.14, 28 + rand() * 26), mat);
      const side = i % 2 === 0 ? 1 : -1;
      patch.position.set(
        side === 1 ? lastTrackX + 54 + rand() * 72 : -92 - rand() * 70,
        0.04,
        (rand() - 0.5) * 340
      );
      root.add(patch);
    }
  }
}

function terminusCameraPresets({
  centerX,
  platformEndZ,
  cameraTrackX,
  cameraStreetX,
  cameraStreetZ = -122,
}: NonNullable<StationSite['headBuilding']>): StationCameraPresets {
  const at = (x: number, y: number, z: number) => new THREE.Vector3(centerX + x, y, platformEndZ + z);
  return {
    overview: { pos: at(cameraStreetX, 30, cameraStreetZ), target: at(2, 9, -22) },
    platform: {
      pos: at(cameraTrackX - centerX, 4.0, 48),
      target: at(cameraTrackX - centerX - 2.4, 2.8, 35),
    },
    signal: { pos: at(52, 14, 232), target: at(0, 3, 90) },
    aerial: { pos: at(56, 88, 118), target: at(0, 4, 18) },
  };
}

/**
 * Builds the complete 3D Station, multi-track rails, platforms, canopies, signals,
 * optional Depo/Balai Yasa workshop, electrified catenary, and surrounding terrain environment.
 */
export function buildStationScene3D(
  game: GameState,
  station: Station,
  registry: AssetRegistry3D,
  options?: {
    maxTrees?: number;
    blenderShell?: THREE.Group | null;
    /** Models of `getExtraModels`, by name; null where one could not be read. */
    extraModels?: ReadonlyMap<string, THREE.Group | null>;
    surroundings?: StationSurroundings | null;
    densityScale?: number;
    enablePlanarReflection?: boolean;
    enableWaterCaustics?: boolean;
  }
): StationScene3DHandle {
  // Dedicated authentic elevated viaduct diorama for Stasiun Jakarta Gambir (GMR)
  if (station.id === 'GMR') {
    return buildGambirStation3D(game, station, registry, options);
  }
  // Dedicated authentic heritage + modern skybridge + Pasar Senen district diorama for Stasiun Pasar Senen (PSE)
  if (station.id === 'PSE') {
    return buildPasarSenenStation3D(game, station, registry, options);
  }

  const root = new THREE.Group();
  root.name = `station:${station.id}`;

  const balaiYasaHere = getBalaiYasaAtStation(game, station.id);
  const freightTermHere = getStationFreightTerminal(game, station.id);
  const layout = computeStationTrackLayout(station, Boolean(balaiYasaHere), freightTermHere.level);
  const platformLengthM = Math.max(130, Math.min(260, station.platformLengthM || 180));
  const densityScale = options?.densityScale ?? (options?.maxTrees ? options.maxTrees / 64 : 1.0);

  const terminus = getTerminusSpec(station.id);
  const isTerminus = terminus !== null;
  const bufferStopZ = isTerminus ? -(platformLengthM / 2 + 1.5) : undefined;
  const trackStartZ = bufferStopZ === undefined ? -CORRIDOR_LEN / 2 : bufferStopZ - 1;
  const platformEndZ = -(platformLengthM / 2 + TERMINUS_PLATFORM_EXTENSION_M);
  const { platformCenterX } = layout;
  const plan = getStationPlan(station.id);
  const site: StationSite = {
    plazas: plan ? [...plan.plazas] : [],
    pavedAreas: plan?.plazas ?? [],
    clearBeyondX: Math.max(layout.lastTrackX + 10, (layout.farSideX ?? 0) + (plan?.farSide?.depthM ?? 0) + 1),
  };
  if (terminus) {
    site.headBuilding = { ...terminus, platformEndZ, centerX: terminus.modelCenterX ?? platformCenterX };
    site.plazas.push(getTerminusPlaza(site.headBuilding));
  }
  // The deck of an elevated part carries its own tracks, platforms, wires and signals
  const levels = groupTracksByLevel(layout.trackSlots);
  // Beyond the platforms the line may run on over a river; without the map there is none
  const outskirts = options?.surroundings?.valley && plan?.outskirts;
  const corridorEndZ = outskirts ? outskirts.tracksToZ : CORRIDOR_LEN / 2;
  const throats = new Map<number, YardThroatLayout>();
  if (plan?.throat) {
    for (const [elevationY, slots] of levels) {
      const xs = new Map(Array.from(slots, ([trackNo, slot]) => [trackNo, slot.x]));
      throats.set(elevationY, planYardThroat(xs, plan.throat, platformLengthM / 2, [-CORRIDOR_LEN / 2, corridorEndZ]));
    }
  }
  const sampleTrackX = (trackIndex: number, z: number): number => {
    const slot = layout.trackSlots.get(trackIndex) ?? layout.trackSlots.get(1);
    return throats.get(slot?.elevationY ?? 0)?.sampleX(slot?.trackIndex ?? trackIndex, z) ?? slot?.x ?? 0;
  };
  // Inside a hall the platforms have no canopies of their own
  const canopySpans: ReadonlyArray<readonly [number, number]> | undefined =
    options?.blenderShell && terminus?.trainShedLengthM
      ? [[platformEndZ + terminus.trainShedLengthM + 6, platformLengthM / 2 - 6]]
      : options?.blenderShell
        ? plan?.canopySpans
        : undefined;

  const nightGlowMaterials: THREE.MeshStandardMaterial[] = [];
  const lampLightMaterials: THREE.MeshBasicMaterial[] = [];
  const extraDisposables: Array<{ dispose: () => void }> = [];

  // 1. Accurate 1067mm Vignoles steel rails, trapezoidal sleepers, Pandrol clips & gravel ballast
  for (const [elevationY, slots] of levels) {
    const trackXs = Array.from(slots.values()).map((s) => s.x);
    const throat = throats.get(elevationY);
    const xsBySpan = new Map<string, { span: readonly [number, number]; xs: number[] }>();
    for (const [trackNo, { x, isFreightSiding }] of slots) {
      const span = throat?.straight.get(trackNo) ?? [-CORRIDOR_LEN / 2, isFreightSiding ? CORRIDOR_LEN / 2 : corridorEndZ];
      const same = xsBySpan.get(span.join()) ?? { span, xs: [] };
      same.xs.push(x);
      xsBySpan.set(span.join(), same);
    }
    for (const { span, xs } of xsBySpan.values()) {
      const startZ = Math.max(trackStartZ, span[0]);
      addAccurateTrackAssembly(root, registry, xs, {
        corridorLen: span[1] - startZ,
        elevationY,
        isElevatedViaduct: elevationY > 0,
        zCenter: (span[1] + startZ) / 2,
      });
    }
    if (throat) {
      addTrackBranches(root, registry, throat.branches, {
        corridorLen: CORRIDOR_LEN,
        elevationY,
        switches: throat.switches,
      });
    }
    if (elevationY > 0) {
      addElevatedDeck(root, registry, {
        fromX: Math.min(...trackXs) - 3,
        toX: Math.max(...trackXs) + 3,
        topY: elevationY,
        lengthM: CORRIDOR_LEN,
        openings: plan?.deck?.openings,
        girderXs: plan?.deck?.girderXs,
        below: plan?.deck && {
          trackXsAt: (z) => Array.from(levels.get(0)?.values() ?? [], (slot) => sampleTrackX(slot.trackIndex, z)),
          platformXs: layout.platforms.filter((plat) => !plat.elevationY).map((plat) => plat.x),
          platformHalfLengthM: platformLengthM / 2,
          buildingHalfLengthM: options?.blenderShell ? plan.deck.buildingHalfLengthM : 0,
        },
      });
    }
    if (bufferStopZ !== undefined) addBufferStops(root, registry, trackXs, bufferStopZ);
  }

  // 2. Main station building — mount Blender-exported major station hero architecture when available!
  if (options?.blenderShell) {
    options.blenderShell.name = `station:glb:${station.id}`;
    root.add(options.blenderShell);
    const shellGlass = adoptShellGlass(options.blenderShell);
    nightGlowMaterials.push(...shellGlass);
    extraDisposables.push(...shellGlass);
    if (site.headBuilding) {
      // Head buildings are modelled with their platform side at the origin and the street towards -Z
      options.blenderShell.position.set(site.headBuilding.centerX, 0, platformEndZ);
    }
    const farSide = options.blenderShell.getObjectByName('FarSide');
    if (farSide && layout.farSideX !== null) farSide.position.x = layout.farSideX;
    // Keep illuminated station nameboard facing platforms
    const boardTex = createStationNameboardTexture(registry, station.code, station.name, station.daop);
    if (boardTex && !isTerminus && !plan) {
      const boardMat = registry.getBasicMaterial(`st:nameboard:${station.code}`, { map: boardTex });
      const board = new THREE.Mesh(registry.getBox(0.24, 3.6, 16), boardMat);
      board.position.set(-8.6, 10.6, 0);
      root.add(board);
    }
  } else if (!isTerminus) {
    addMainStationBuilding(root, registry, station, nightGlowMaterials);
  }

  // 3. Raised side & island platforms, canopies, benches, LED lighting & JPO skybridge
  let platformRoot = root;
  if (isTerminus) {
    platformRoot = new THREE.Group();
    platformRoot.position.z = -TERMINUS_PLATFORM_EXTENSION_M / 2;
    root.add(platformRoot);
  }
  const upperSlots = Array.from(levels).filter(([y]) => y > 0);
  const upperXs = upperSlots.flatMap(([, slots]) => Array.from(slots.values(), (slot) => slot.x));
  const tunnel = plan?.tunnel;
  const tunnelParts = tunnel && options?.extraModels?.get(tunnel.model);
  const tunnelOpenings = tunnel && tunnelParts ? getTunnelOpenings(layout.platforms, tunnel) : [];
  const stairZones = [
    ...(plan?.skybridge && options?.extraModels?.get(plan.skybridge.model) ? [getSkybridgeZone(plan.skybridge)] : []),
    ...(tunnel && tunnelParts ? [getTunnelZone(tunnel)] : []),
  ];
  addPlatformsAndCanopies(
    platformRoot,
    registry,
    station,
    layout.platforms,
    isTerminus ? platformLengthM + TERMINUS_PLATFORM_EXTENSION_M : platformLengthM,
    lampLightMaterials,
    {
      isTerminus,
      canopySpans,
      canopyStyle: plan?.canopy,
      platformOneHall: options?.blenderShell ? plan?.platformOneHall : undefined,
      hasFootbridge: plan ? plan.hasFootbridge : !isTerminus,
      openings: new Map<number, readonly Opening[]>([
        [0, tunnelOpenings],
        ...upperSlots.map(([y]) => [y, plan?.deck?.openings ?? []] as const),
      ]),
      deck: plan?.deck && upperXs.length > 0
        ? { fromX: Math.min(...upperXs) - 3, toX: Math.max(...upperXs) + 3, undersideY: upperSlots[0][0] - 0.55 }
        : undefined,
    }
  );

  if (options?.blenderShell && plan?.overTrackHall) {
    addOverTrackHallSupports(root, registry, layout.platforms, plan.overTrackHall);
  }
  const bridgeParts = plan?.skybridge && options?.extraModels?.get(plan.skybridge.model);
  if (bridgeParts && plan.skybridge && layout.farSideX !== null) {
    addSkybridge(root, registry, bridgeParts, { ...layout, farSideX: layout.farSideX }, plan.skybridge);
  }
  if (tunnel && tunnelParts) addPlatformTunnel(root, tunnelParts, layout.platforms, tunnel);

  const square = plan?.square && options?.extraModels?.get(plan.square.model);
  if (square) {
    root.add(square);
    site.squareTrees = plan.square?.trees;
  }

  // 3a. Levels that show a mirror image: every platform deck, the ground with its streets, and the river
  const reflectionPlanes: ReflectionPlane[] = [{ y: 0.03 }];
  for (const elevationY of levels.keys()) {
    const decks = layout.platforms.filter((plat) => (plat.elevationY ?? 0) === elevationY);
    if (decks.length === 0) continue;
    const reach = platformLengthM / 2;
    reflectionPlanes.push({
      y: elevationY + PLATFORM_TOP_M,
      area: [
        Math.min(...decks.map((plat) => plat.x - plat.width / 2)),
        Math.max(...decks.map((plat) => plat.x + plat.width / 2)),
        -reach,
        reach,
      ],
    });
  }

  // 3b. Lively platform accessories (kiosks, 3-bin waste, luggage, planters, vending, PPKA booth, clocks)
  const canopyH = station.stationClass === 'besar' ? 6.6 : 5.4;
  for (const elevationY of levels.keys()) {
    const platforms = layout.platforms.filter((plat) => (plat.elevationY ?? 0) === elevationY);
    addLivelyPlatformProps(root, registry, platforms, {
      elevationY,
      platformHeight: 1.02,
      platformLengthM,
      canopyHeight: canopyH,
      densityScale,
      standingClocks: canopySpans !== undefined,
      keepClearZ: [...stairZones, ...(plan?.stairZones?.get(elevationY) ?? [])],
    });
  }

  // 3c. Live Digital PIDS Departure Boards on all Stasiun Besar platforms
  let pidsCanvas: HTMLCanvasElement | null = null;
  let pidsTexture: THREE.CanvasTexture | null = null;
  if (station.stationClass === 'besar' && typeof document !== 'undefined') {
    pidsCanvas = document.createElement('canvas');
    pidsCanvas.width = 512;
    pidsCanvas.height = 256;
    const initBoard = computeStationTimetable(game, station.id);
    const initClock = formatSimClock(game.simTimeSec);
    drawPidsBoardCanvas(pidsCanvas, station.name, initClock.hhmm, initBoard.currentDepartures);
    pidsTexture = new THREE.CanvasTexture(pidsCanvas);
    pidsTexture.colorSpace = THREE.SRGBColorSpace;
    pidsTexture.needsUpdate = true;
    const pidsMat = new THREE.MeshBasicMaterial({
      map: pidsTexture,
      color: new THREE.Color(1.22, 1.22, 1.22),
      toneMapped: false,
    });
    extraDisposables.push(pidsTexture, pidsMat);
    const housingMat = registry.getStdMaterial('st:pids-housing', { color: '#0f172a', roughness: 0.4 });
    const screenGeo = registry.getBox(3.2, 1.5, 0.04);
    // Under a train shed nothing hangs low enough: the boards stand on posts near the concourse
    const pidsZ = canopySpans ? platformEndZ + 26 : 0;
    for (const plat of layout.platforms) {
      const hMesh = new THREE.Mesh(registry.getBox(3.4, 1.68, 0.28), housingMat);
      hMesh.position.set(plat.x, canopyH - 1.45, pidsZ);
      root.add(hMesh);
      const hasPosts = canopySpans !== undefined || (plan?.platformOneHall !== undefined && plat.tracks.includes(1));
      for (const side of hasPosts ? [-1, 1] : []) {
        const post = new THREE.Mesh(registry.getBox(0.12, 4.2, 0.12), housingMat);
        post.position.set(plat.x + side * 1.5, 3.1, pidsZ);
        root.add(post);
      }
      for (const face of [-1, 1]) {
        const scr = new THREE.Mesh(screenGeo, pidsMat);
        scr.position.set(plat.x, canopyH - 1.45, pidsZ + face * 0.16);
        if (face === -1) scr.rotation.y = Math.PI;
        root.add(scr);
      }
    }
  }

  // 4. Optional Depo / Balai Yasa workshop shed & diesel fuel tank
  site.groundOpenings = tunnelOpenings;
  const depotModel = plan?.depotYard && !balaiYasaHere && options?.extraModels?.get(plan.depotYard.model);
  if (layout.depotTrackX !== null && depotModel) {
    const yard = planDepotYard(layout.depotTrackX, layout.lastTrackX);
    addDepotYard(root, registry, depotModel, yard, CORRIDOR_LEN);
    site.groundOpenings = [...tunnelOpenings, getTurntableOpening(yard)];
  } else if (layout.depotTrackX !== null) {
    addDepotWorkshopShed(root, registry, layout.depotTrackX, Boolean(balaiYasaHere));
  }

  // 4a. The line beyond the platforms: river, bridges, kampung and stalls beside the rails
  const { surroundings } = options ?? {};
  if (outskirts && surroundings?.valley) {
    const passengerTracks = Array.from(layout.trackSlots.values()).filter((s) => !s.isDepotSiding && !s.isFreightSiding);
    const outerTrackX = (side: -1 | 1, z: number) =>
      side * Math.max(...passengerTracks.map((slot) => side * sampleTrackX(slot.trackIndex, z)));
    const riverside = planOutskirts(outskirts, surroundings.valley, outerTrackX(1, corridorEndZ));
    site.groundOpenings = [...site.groundOpenings, ...getOutskirtsOpenings(riverside)];
    site.groundToZ = outskirts.groundToZ;
    const [xs, zs] = [riverside.river.map((point) => point.x), riverside.river.map((point) => point.z)];
    reflectionPlanes.push({
      y: WATER_Y,
      area: [Math.min(...xs) - 20, Math.max(...xs) + 20, Math.min(...zs) - 20, Math.max(...zs) + 20],
      isWater: true,
    });
    extraDisposables.push(
      ...addRiverOutskirts(root, registry, outskirts, riverside, {
        models: options?.extraModels ?? new Map(),
        surroundings,
        outerTrackX,
        density: densityScale,
      })
    );
  }

  // 4b. Optional Freight Terminal Siding Yard props (Lv 1 apron/containers, Lv 2 reachstacker/silos, Lv 3 RMG Gantry)
  if (layout.freightTrackX !== null && freightTermHere.level >= 1) {
    addFreightYardProps3D(root, registry, {
      freightTrackX: layout.freightTrackX,
      level: freightTermHere.level as 1 | 2 | 3,
      platformLengthM,
      nightGlowMaterials,
      lampLightMaterials,
    });
  }

  // 5. Optional LAA electrified overhead catenary if any connected segment is electrified
  const hasElectrifiedLink = Object.values(game.segments).some(
    (seg) => seg.isElectrified && (seg.fromId === station.id || seg.toId === station.id)
  );
  if (hasElectrifiedLink) {
    for (const [elevationY, slots] of levels) {
      const wired = Array.from(slots.values()).filter((s) => !s.isDepotSiding && !s.isFreightSiding);
      addElectrifiedCatenary(root, registry, wired.map((s) => s.x), {
        zMin: bufferStopZ,
        elevationY,
        throat: throats.get(elevationY),
        trackNumbers: wired.map((s) => s.trackIndex),
      });
    }
  }

  // 6. Vivid 3-aspect color-light signals (Semboyan 5/6/7 + HDR bloom glow halos + dwarf shunt signal)
  const signalLevels = Array.from(levels, ([elevationY, slots]) =>
    addClearRailSignals(root, registry, slots, { elevationY, platformLengthM, isTerminus })
  );
  const signalBulbsByTrack = new Map<
    number,
    { greenMat: THREE.MeshBasicMaterial; redMat: THREE.MeshBasicMaterial }
  >();
  for (const { signalMap } of signalLevels) {
    for (const [tIdx, grp] of signalMap.entries()) {
      signalBulbsByTrack.set(tIdx, { greenMat: grp.greenMat, redMat: grp.redMat });
    }
  }

  // 7. Surrounding environment tailored to station.terrain + coastal/valley water caustics & planar reflections
  addSurroundingEnvironment(
    root,
    registry,
    station,
    layout.lastTrackX,
    nightGlowMaterials,
    lampLightMaterials,
    options?.maxTrees ?? 64,
    {
      enablePlanarReflection: Boolean(options?.enablePlanarReflection),
      enableWaterCaustics: options?.enableWaterCaustics ?? true,
      disposables: extraDisposables,
    },
    site,
    options?.surroundings
  );

  // 7b. GPU-animated Tropical Rain Particle volume (visible only when weatherMode === 'rain')
  const rainRes = addTropicalRainParticles(root, { centerY: 0, count: Math.round(750 * Math.max(0.5, densityScale)) });
  extraDisposables.push(...rainRes.disposables);

  // 8. Apply smooth vertical surface gradients & calibrated PBR lighting across ALL surfaces
  bakeSceneSurfaceGradientsAndLighting(root);
  const updateShaders = createSceneShaderUpdater(root);

  let lastPidsSig = '';
  const updateScheduleBoards = pidsCanvas
    ? (curGame: GameState) => {
        if (!pidsCanvas || !pidsTexture) return;
        const board = computeStationTimetable(curGame, station.id);
        const clock = formatSimClock(curGame.simTimeSec);
        const top4 = board.currentDepartures.slice(0, 4);
        const sig = `${clock.hhmm}|${top4.map((e) => `${e.id}:${e.scheduleStatus}:${e.delayMin}:${e.platformTrack}`).join(',')}`;
        if (sig === lastPidsSig) return;
        lastPidsSig = sig;
        drawPidsBoardCanvas(pidsCanvas, station.name, clock.hhmm, top4);
        pidsTexture.needsUpdate = true;
      }
    : undefined;

  const updateSignalOccupancy = (occupiedTracks: Set<number>, approachingTracks?: Set<number>) => {
    for (const level of signalLevels) level.updateSignals(occupiedTracks, approachingTracks);
  };

  const setNightFactor = (nightFactor: number) => {
    const clamped = Math.max(0, Math.min(1, nightFactor));
    // Calibrated HDR emissive (>1.0 at night) so night windows & station lights trigger soft UnrealBloom!
    for (let i = 0; i < nightGlowMaterials.length; i++) {
      nightGlowMaterials[i].emissiveIntensity = 0.08 + clamped * 1.45;
    }
    const lampColor = clamped > 0.3 ? '#fef08a' : '#e2e8f0';
    const lampHdrScale = clamped > 0.3 ? 1.15 + clamped * 1.1 : 1.0;
    for (let i = 0; i < lampLightMaterials.length; i++) {
      lampLightMaterials[i].color.set(lampColor).multiplyScalar(lampHdrScale);
    }
  };

  const disposeExtras = () => {
    for (let i = 0; i < extraDisposables.length; i++) {
      extraDisposables[i].dispose();
    }
    extraDisposables.length = 0;
  };

  const coastalCameraPresets =
    station.terrain === 'coastal'
      ? {
          overview: {
            pos: new THREE.Vector3(-24, 24, 62),
            target: new THREE.Vector3(layout.lastTrackX + 28, 2.5, -14),
          },
        }
      : undefined;

  return {
    root,
    trackSlots: layout.trackSlots,
    ...(plan?.throat
      ? { sampleTrackX: (trackIndex, z, isDepotSiding = false) => sampleTrackX(isDepotSiding ? 0 : trackIndex, z) }
      : {}),
    depotTrackX: layout.depotTrackX,
    freightTrackX: layout.freightTrackX,
    trackSpanWidth: Math.max(18, layout.lastTrackX + 18),
    platformLengthM,
    trackElevationY: 0,
    isElectrified: hasElectrifiedLink,
    signalBulbsByTrack,
    nightGlowMaterials,
    lampLightMaterials,
    updateSignalOccupancy,
    setNightFactor,
    updateScheduleBoards,
    updateShaders,
    cameraPresets: site.headBuilding
      ? terminusCameraPresets(site.headBuilding)
      : (plan?.cameraPresets() ?? coastalCameraPresets),
    bufferStopZ,
    // The sea and the irrigation canal of open land bring a mirror of their own
    ...(options?.surroundings ? { reflectionPlanes } : {}),
    ...(outskirts ? { trainsToZ: outskirts.trainsToZ, mistY: VALLEY_BOTTOM_Y } : {}),
    disposeExtras,
  };
}
