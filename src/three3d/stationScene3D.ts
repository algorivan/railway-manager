import * as THREE from 'three';
import { getBalaiYasaAtStation, getStationPlatformCount } from '../sim/engine';
import type { GameState, Station } from '../sim/types';
import {
  AssetRegistry3D,
  createStationNameboardTexture,
  createTrackBadgeTexture,
} from './assetRegistry';
import type { TrackLayoutSlot } from './types';

export interface StationScene3DHandle {
  root: THREE.Group;
  trackSlots: Map<number, TrackLayoutSlot>;
  depotTrackX: number | null;
  trackSpanWidth: number;
  platformLengthM: number;
  signalBulbsByTrack: Map<number, { greenMat: THREE.MeshBasicMaterial; redMat: THREE.MeshBasicMaterial }>;
  nightGlowMaterials: THREE.MeshStandardMaterial[];
  lampLightMaterials: THREE.MeshBasicMaterial[];
  updateSignalOccupancy: (occupiedTracks: Set<number>) => void;
  setNightFactor: (nightFactor: number) => void;
}

const CORRIDOR_LEN = 520; // -260m .. +260m
const RAIL_GAUGE = 1.067; // Authentic Indonesian 1067 mm Cape Gauge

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
 * platforms (Side Platform 1 + Island Platforms between track pairs), and optional Depo/Balai Yasa siding.
 * Main station building sits at negative X; tracks expand toward +X.
 */
export function computeStationTrackLayout(
  station: Station,
  hasBalaiYasa: boolean
): {
  platformCount: number;
  trackSlots: Map<number, TrackLayoutSlot>;
  platforms: Array<{ x: number; width: number; isSide: boolean; tracks: number[] }>;
  depotTrackX: number | null;
  lastTrackX: number;
} {
  const platformCount = Math.max(1, getStationPlatformCount(station));
  const trackSlots = new Map<number, TrackLayoutSlot>();
  const platforms: Array<{ x: number; width: number; isSide: boolean; tracks: number[] }> = [];

  // Main Side Platform 1 centered at X = -5.4, width 6.4 (-8.6 .. -2.2)
  platforms.push({ x: -5.4, width: 6.4, isSide: true, tracks: [1] });

  // Track 1 sits directly beside Side Platform 1 at X = 0
  let cursorX = 0;
  for (let t = 1; t <= platformCount; t++) {
    trackSlots.set(t, { trackIndex: t, x: cursorX, isDepotSiding: false });
    if (t < platformCount) {
      // Alternate: Track 1 & 2 share an island? No: Platform 1 serves Track 1,
      // then every pair of tracks gets an island platform (e.g., Island between T1-T2 or T2-T3).
      // Specifically:
      // - If t is odd (1->2, 3->4): adjacent tracks without platform if t=1 & platformCount>=3?
      // Better & super clean KAI layout:
      //   Main Platform (-5.4) | Track 1 (0) | Track 2 (4.4) | Island Plat (9.4) | Track 3 (14.4) | Track 4 (18.8) | Island Plat (23.8) ...
      //   For 2-track stations: Main Platform (-5.4) | Track 1 (0) | Island Plat (5.0) | Track 2 (10.0)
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
  let depotTrackX: number | null = null;
  if (station.hasDepot || hasBalaiYasa) {
    depotTrackX = lastTrackX + 9.5;
    trackSlots.set(0, { trackIndex: 0, x: depotTrackX, isDepotSiding: true });
    lastTrackX = depotTrackX;
  }

  return { platformCount, trackSlots, platforms, depotTrackX, lastTrackX };
}

function addTrackRailsAndBallast(
  root: THREE.Group,
  registry: AssetRegistry3D,
  trackXPositions: number[]
): void {
  const ballastMat = registry.getStdMaterial('st:ballast', {
    color: '#6b7280',
    roughness: 0.94,
    metalness: 0.04,
  });
  const sleeperMat = registry.getStdMaterial('st:sleeper', {
    color: '#9ca3af',
    roughness: 0.88,
    metalness: 0.06,
  });
  const railMat = registry.getStdMaterial('st:rail', {
    color: '#cbd5e1',
    roughness: 0.32,
    metalness: 0.82,
  });

  // Ballast bed + dual steel rails per track
  const ballastGeo = registry.getBox(3.4, 0.16, CORRIDOR_LEN);
  const railGeo = registry.getBox(0.085, 0.14, CORRIDOR_LEN);

  for (const tx of trackXPositions) {
    const ballast = new THREE.Mesh(ballastGeo, ballastMat);
    ballast.position.set(tx, 0.06, 0);
    ballast.receiveShadow = true;
    root.add(ballast);

    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(tx + side * (RAIL_GAUGE / 2), 0.19, 0);
      root.add(rail);
    }
  }

  // Instanced concrete sleepers across ALL tracks (1 single draw call!)
  const sleeperSpacing = 1.15;
  const sleeperCountPerTrack = Math.floor(CORRIDOR_LEN / sleeperSpacing);
  const totalSleepers = sleeperCountPerTrack * trackXPositions.length;
  const sleeperGeo = registry.getBox(2.25, 0.09, 0.24);
  const instancedSleepers = new THREE.InstancedMesh(sleeperGeo, sleeperMat, totalSleepers);
  instancedSleepers.receiveShadow = true;

  const dummy = new THREE.Object3D();
  let idx = 0;
  for (const tx of trackXPositions) {
    for (let i = 0; i < sleeperCountPerTrack; i++) {
      const z = -CORRIDOR_LEN / 2 + i * sleeperSpacing + 0.5;
      dummy.position.set(tx, 0.135, z);
      dummy.updateMatrix();
      instancedSleepers.setMatrixAt(idx++, dummy.matrix);
    }
  }
  instancedSleepers.instanceMatrix.needsUpdate = true;
  root.add(instancedSleepers);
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
  const kaiBlueMat = registry.getStdMaterial('st:kai-blue', {
    color: '#005a9c',
    roughness: 0.48,
    metalness: 0.14,
  });
  const kaiOrangeMat = registry.getStdMaterial('st:kai-orange', {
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

    const towerCap = new THREE.Mesh(registry.getBox(7.4, 1.6, 7.4), kaiBlueMat);
    towerCap.position.set(buildingX, 19.2, 0);
    root.add(towerCap);

    // KAI Blue & Orange fascia ribbon facing tracks
    const fascia = new THREE.Mesh(registry.getBox(0.3, 1.35, hallLen), kaiBlueMat);
    fascia.position.set(buildingX + 6.32, 9.6, 0);
    root.add(fascia);

    const accent = new THREE.Mesh(registry.getBox(0.34, 0.35, hallLen), kaiOrangeMat);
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

    const gable = new THREE.Mesh(registry.getBox(11.4, 2.8, 14), kaiBlueMat);
    gable.position.set(buildingX + 1.2, hallH + 1.4, 0);
    root.add(gable);

    const fascia = new THREE.Mesh(registry.getBox(0.28, 0.95, hallLen), kaiBlueMat);
    fascia.position.set(buildingX + 6.38, hallH - 0.8, 0);
    root.add(fascia);

    const orangeTrim = new THREE.Mesh(registry.getBox(0.3, 0.28, hallLen), kaiOrangeMat);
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

    const fascia = new THREE.Mesh(registry.getBox(0.25, 0.7, hallLen), kaiBlueMat);
    fascia.position.set(buildingX + 6.46, hallH - 0.7, 0);
    root.add(fascia);

    for (const wz of [-8, 0, 8]) {
      const win = new THREE.Mesh(registry.getBox(8.7, 2.2, 3.6), glassMat);
      win.position.set(buildingX + 2.2, 2.6, wz);
      root.add(win);
    }
  }

  // Prominent KAI Station Nameboard facing the platforms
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
  platforms: Array<{ x: number; width: number; isSide: boolean; tracks: number[] }>,
  platformLengthM: number,
  lampLightMaterials: THREE.MeshBasicMaterial[]
): void {
  const concreteMat = registry.getStdMaterial('st:platform-concrete', {
    color: '#d6d3cd',
    roughness: 0.84,
    metalness: 0.04,
  });
  const curbMat = registry.getStdMaterial('st:platform-curb', {
    color: '#64748b',
    roughness: 0.8,
    metalness: 0.08,
  });
  const tactileMat = registry.getStdMaterial('st:tactile-yellow', {
    color: '#eab308',
    roughness: 0.55,
    metalness: 0.05,
  });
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
  const canopyLen = Math.min(platformLengthM * 0.72, station.stationClass === 'besar' ? 140 : 88);
  const canopyH = station.stationClass === 'besar' ? 6.6 : 5.4;

  for (const plat of platforms) {
    // Raised concrete deck
    const deck = new THREE.Mesh(registry.getBox(plat.width, platH, platformLengthM), concreteMat);
    deck.position.set(plat.x, platH / 2, 0);
    deck.receiveShadow = true;
    deck.castShadow = true;
    root.add(deck);

    // Side safety curbs + yellow tactile warning strip
    const edges = plat.isSide ? [1] : [-1, 1];
    for (const edge of edges) {
      const curb = new THREE.Mesh(registry.getBox(0.24, platH + 0.02, platformLengthM), curbMat);
      curb.position.set(plat.x + edge * (plat.width / 2 - 0.1), platH / 2, 0);
      root.add(curb);

      const tactile = new THREE.Mesh(registry.getBox(0.28, 0.03, platformLengthM - 2), tactileMat);
      tactile.position.set(plat.x + edge * (plat.width / 2 - 0.55), platH + 0.02, 0);
      root.add(tactile);
    }

    // Platform Canopy & Support Columns
    const canopyW = plat.isSide ? plat.width + 1.8 : plat.width + 2.4;
    const canopy = new THREE.Mesh(registry.getBox(canopyW, 0.24, canopyLen), canopyRoofMat);
    canopy.position.set(plat.x, canopyH, 0);
    canopy.castShadow = true;
    root.add(canopy);

    // Glowing overhead LED canopy strips
    const ledStrip = new THREE.Mesh(registry.getBox(0.36, 0.08, canopyLen - 6), lampMat);
    ledStrip.position.set(plat.x, canopyH - 0.16, 0);
    root.add(ledStrip);

    const postStep = 14;
    for (let z = -canopyLen / 2 + 6; z <= canopyLen / 2 - 6; z += postStep) {
      const post = new THREE.Mesh(registry.getCylinder(0.14, 0.18, canopyH - platH, 8), steelMat);
      post.position.set(plat.x, platH + (canopyH - platH) / 2, z);
      post.castShadow = true;
      root.add(post);

      // Passenger waiting bench between posts
      if (Math.abs(z) <= canopyLen / 2 - 14) {
        const bench = new THREE.Mesh(registry.getBox(0.75, 0.52, 2.8), benchMat);
        bench.position.set(plat.x, platH + 0.26, z + postStep / 2);
        root.add(bench);
      }
    }

    // Hanging Jalur indicator badges on platform canopy
    for (const trackNo of plat.tracks) {
      const badgeTex = createTrackBadgeTexture(registry, trackNo);
      if (badgeTex) {
        const badgeMat = registry.getBasicMaterial(`st:track-badge:${trackNo}`, { map: badgeTex });
        const offsetSide = plat.isSide ? 1.8 : plat.tracks.indexOf(trackNo) === 0 ? -1.4 : 1.4;
        for (const bz of [-22, 22]) {
          const badge = new THREE.Mesh(registry.getBox(0.14, 1.05, 1.05), badgeMat);
          badge.position.set(plat.x + offsetSide, canopyH - 0.78, bz);
          root.add(badge);
        }
      }
    }
  }

  // Elevated Glass JPO Skybridge connecting all platforms on Stasiun Besar
  if (station.stationClass === 'besar' && platforms.length >= 2) {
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

    const glassWallMat = registry.getStdMaterial('st:jpo-glass', {
      color: '#bae6fd',
      transparent: true,
      opacity: 0.42,
      roughness: 0.15,
      metalness: 0.4,
    });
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
  const wallMat = registry.getStdMaterial('st:depot-wall', {
    color: isBalaiYasa ? '#e2e8f0' : '#cbd5e1',
    roughness: 0.68,
    metalness: 0.25,
  });
  const roofMat = registry.getStdMaterial('st:depot-roof', {
    color: isBalaiYasa ? '#b45309' : '#0f4c81',
    roughness: 0.54,
    metalness: 0.34,
  });
  const tankMat = registry.getStdMaterial('st:fuel-tank', {
    color: '#f8fafc',
    roughness: 0.42,
    metalness: 0.35,
  });
  const stripeMat = registry.getStdMaterial('st:kai-orange', {
    color: '#ec7d00',
    roughness: 0.44,
    metalness: 0.12,
  });

  const shedLen = isBalaiYasa ? 68 : 48;
  const shedW = 9.2;
  const shedH = 7.4;

  // Open-ended drive-through workshop walls & corrugated roof
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(registry.getBox(0.5, shedH, shedLen), wallMat);
    wall.position.set(depotTrackX + side * (shedW / 2), shedH / 2, -26);
    wall.castShadow = true;
    wall.receiveShadow = true;
    root.add(wall);
  }
  const roof = new THREE.Mesh(registry.getBox(shedW + 1.2, 0.55, shedLen + 1.6), roofMat);
  roof.position.set(depotTrackX, shedH + 0.25, -26);
  roof.castShadow = true;
  root.add(roof);

  // Diesel fuel storage tank next to depot
  const tank = new THREE.Mesh(registry.getCylinder(2.1, 2.1, 5.4, 14), tankMat);
  tank.position.set(depotTrackX + 8.5, 2.7, 14);
  tank.castShadow = true;
  root.add(tank);

  const tankRing = new THREE.Mesh(registry.getCylinder(2.15, 2.15, 0.55, 14), stripeMat);
  tankRing.position.set(depotTrackX + 8.5, 3.2, 14);
  root.add(tankRing);
}

function addElectrifiedCatenary(
  root: THREE.Group,
  registry: AssetRegistry3D,
  minTrackX: number,
  maxTrackX: number
): void {
  const mastMat = registry.getStdMaterial('st:catenary-mast', {
    color: '#64748b',
    roughness: 0.52,
    metalness: 0.55,
  });
  const wireMat = registry.getBasicMaterial('st:catenary-wire', { color: '#334155' });
  const spanW = maxTrackX - minTrackX + 6;
  const midX = (minTrackX + maxTrackX) / 2;

  for (let z = -180; z <= 180; z += 45) {
    for (const mx of [minTrackX - 2.8, maxTrackX + 2.8]) {
      const mast = new THREE.Mesh(registry.getBox(0.32, 7.6, 0.32), mastMat);
      mast.position.set(mx, 3.8, z);
      root.add(mast);
    }
    const crossBeam = new THREE.Mesh(registry.getBox(spanW, 0.26, 0.28), mastMat);
    crossBeam.position.set(midX, 7.2, z);
    root.add(crossBeam);
  }
  const contactWire = new THREE.Mesh(registry.getBox(0.04, 0.04, 380), wireMat);
  contactWire.position.set(midX, 6.2, 0);
  root.add(contactWire);
}

function addTrackSignals(
  root: THREE.Group,
  registry: AssetRegistry3D,
  trackSlots: Map<number, TrackLayoutSlot>,
  platformLengthM: number
): Map<number, { greenMat: THREE.MeshBasicMaterial; redMat: THREE.MeshBasicMaterial }> {
  const map = new Map<number, { greenMat: THREE.MeshBasicMaterial; redMat: THREE.MeshBasicMaterial }>();
  const poleMat = registry.getStdMaterial('st:signal-pole', {
    color: '#334155',
    roughness: 0.6,
    metalness: 0.5,
  });
  const headMat = registry.getStdMaterial('st:signal-head', {
    color: '#0f172a',
    roughness: 0.5,
    metalness: 0.3,
  });
  const signalZ = Math.min(130, platformLengthM / 2 + 12);

  for (const [trackIdx, slot] of trackSlots.entries()) {
    if (slot.isDepotSiding) continue;
    const greenMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });
    const redMat = new THREE.MeshBasicMaterial({ color: '#3f1d1d' });
    map.set(trackIdx, { greenMat, redMat });

    for (const end of [-1, 1]) {
      const sx = slot.x + 1.85;
      const sz = end * signalZ;
      const pole = new THREE.Mesh(registry.getCylinder(0.09, 0.11, 5.2, 6), poleMat);
      pole.position.set(sx, 2.6, sz);
      root.add(pole);

      const head = new THREE.Mesh(registry.getBox(0.42, 1.15, 0.34), headMat);
      head.position.set(sx, 4.9, sz);
      root.add(head);

      const gBulb = new THREE.Mesh(registry.getCylinder(0.12, 0.12, 0.08, 8), greenMat);
      gBulb.rotation.x = Math.PI / 2;
      gBulb.position.set(sx, 5.15, sz - end * 0.16);
      root.add(gBulb);

      const rBulb = new THREE.Mesh(registry.getCylinder(0.12, 0.12, 0.08, 8), redMat);
      rBulb.rotation.x = Math.PI / 2;
      rBulb.position.set(sx, 4.65, sz - end * 0.16);
      root.add(rBulb);
    }
  }

  return map;
}

function addSurroundingEnvironment(
  root: THREE.Group,
  registry: AssetRegistry3D,
  station: Station,
  lastTrackX: number,
  nightGlowMaterials: THREE.MeshStandardMaterial[],
  maxTrees = 64
): void {
  const rand = seededRand(`env:${station.id}`);

  // Ground plane tinted by terrain
  const groundColor =
    station.terrain === 'urban'
      ? '#cfd6dc'
      : station.terrain === 'coastal'
        ? '#dfd3b3'
        : station.terrain === 'highland'
          ? '#6a9659'
          : '#7fa858';
  const groundMat = registry.getStdMaterial(`st:ground:${station.terrain}`, {
    color: groundColor,
    roughness: 0.95,
    metalness: 0.02,
  });
  const ground = new THREE.Mesh(registry.getBox(640, 0.2, 640), groundMat);
  ground.position.set(0, -0.1, 0);
  ground.receiveShadow = true;
  root.add(ground);

  // Station Forecourt Asphalt & Drop-off Road (west side of station building)
  const asphaltMat = registry.getStdMaterial('st:asphalt', {
    color: '#374151',
    roughness: 0.9,
    metalness: 0.05,
  });
  const road = new THREE.Mesh(registry.getBox(26, 0.08, 360), asphaltMat);
  road.position.set(-36, 0.04, 0);
  road.receiveShadow = true;
  root.add(road);

  // Instanced Trees around station perimeter (low-poly tropical trees — 2 draw calls total!)
  const trunkMat = registry.getStdMaterial('st:trunk', {
    color: '#6b4423',
    roughness: 0.92,
  });
  const foliageColor =
    station.terrain === 'highland'
      ? '#166534'
      : station.terrain === 'coastal'
        ? '#228b22'
        : '#2f855a';
  const foliageMat = registry.getStdMaterial(`st:foliage:${station.terrain}`, {
    color: foliageColor,
    roughness: 0.85,
  });

  const treeCoords: Array<[number, number, number]> = [];
  for (let i = 0; i < maxTrees; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x =
      side === -1
        ? -52 - rand() * 88
        : lastTrackX + 16 + rand() * 95;
    const z = (rand() - 0.5) * 440;
    const scale = 0.75 + rand() * 0.85;
    treeCoords.push([x, z, scale]);
  }

  const trunkGeo = registry.getCylinder(0.22, 0.34, 3.2, 6);
  const crownGeo = registry.getGeometry('st:tree-crown', () => new THREE.DodecahedronGeometry(2.2, 0));
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const crowns = new THREE.InstancedMesh(crownGeo, foliageMat, treeCoords.length);
  crowns.castShadow = false;
  const dummy = new THREE.Object3D();

  treeCoords.forEach(([tx, tz, sc], i) => {
    dummy.position.set(tx, 1.6 * sc, tz);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 4.1 * sc, tz);
    dummy.scale.set(sc * 1.05, sc * 0.95, sc * 1.05);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  root.add(trunks);
  root.add(crowns);

  // Terrain-specific Landmarks
  const buildingWinMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.3,
    metalness: 0.4,
    emissive: new THREE.Color('#fde68a'),
    emissiveIntensity: 0.06,
  });
  nightGlowMaterials.push(buildingWinMat);

  if (station.terrain === 'urban') {
    // City skyline blocks & shophouses (ruko) on both horizons
    const colors = ['#e2e8f0', '#cbd5e1', '#f1f5f9', '#dbeafe', '#f5ebe0'];
    for (let i = 0; i < 28; i++) {
      const side = i < 16 ? -1 : 1;
      const bw = 10 + rand() * 14;
      const bd = 10 + rand() * 16;
      const bh = 10 + rand() * (station.stationClass === 'besar' ? 38 : 20);
      const bx = side === -1 ? -62 - rand() * 80 : lastTrackX + 28 + rand() * 80;
      const bz = (rand() - 0.5) * 340;
      const mat = registry.getStdMaterial(`st:city:${i % colors.length}`, {
        color: colors[i % colors.length],
        roughness: 0.72,
        metalness: 0.12,
      });
      const tower = new THREE.Mesh(registry.getBox(bw, bh, bd), mat);
      tower.position.set(bx, bh / 2, bz);
      root.add(tower);

      const band = new THREE.Mesh(registry.getBox(bw + 0.16, bh * 0.58, bd + 0.16), buildingWinMat);
      band.position.set(bx, bh * 0.54, bz);
      root.add(band);
    }
  } else if (station.terrain === 'coastal') {
    // Java Sea horizon plane + port warehouses
    const seaMat = registry.getStdMaterial('st:sea', {
      color: '#0284c7',
      roughness: 0.22,
      metalness: 0.45,
    });
    const sea = new THREE.Mesh(registry.getBox(220, 0.2, 640), seaMat);
    sea.position.set(lastTrackX + 145, 0.05, 0);
    root.add(sea);

    const whMat = registry.getStdMaterial('st:warehouse', {
      color: '#e2e8f0',
      roughness: 0.75,
    });
    for (let i = 0; i < 6; i++) {
      const wh = new THREE.Mesh(registry.getBox(14, 7.5, 22), whMat);
      wh.position.set(lastTrackX + 26, 3.75, -110 + i * 44);
      root.add(wh);
    }
  } else if (station.terrain === 'highland') {
    // Priangan / Javanese volcanic mountain ridges surrounding the highland station
    const mtnMat = registry.getStdMaterial('st:mountain', {
      color: '#3f6212',
      roughness: 0.94,
    });
    const peakMat = registry.getStdMaterial('st:mountain-far', {
      color: '#4d7c0f',
      roughness: 0.96,
    });
    const coneGeo = registry.getGeometry('st:mtn-cone', () => new THREE.ConeGeometry(46, 54, 7));
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const mtn = new THREE.Mesh(coneGeo, i % 3 === 0 ? peakMat : mtnMat);
      const sc = 0.8 + rand() * 1.25;
      mtn.scale.set(sc * 1.2, sc, sc * 1.2);
      mtn.position.set(
        side === 1 ? lastTrackX + 110 + rand() * 75 : -130 - rand() * 70,
        22 * sc,
        (rand() - 0.5) * 420
      );
      root.add(mtn);
    }
  } else {
    // Valley: patchwork Javanese rice paddies (sawah) + terracotta kampung roofs
    const paddyColors = ['#84cc16', '#65a30d', '#a3e635', '#eab308'];
    for (let i = 0; i < 18; i++) {
      const mat = registry.getStdMaterial(`st:paddy:${i % paddyColors.length}`, {
        color: paddyColors[i % paddyColors.length],
        roughness: 0.9,
      });
      const patch = new THREE.Mesh(registry.getBox(26 + rand() * 24, 0.14, 28 + rand() * 26), mat);
      const side = i % 2 === 0 ? 1 : -1;
      patch.position.set(
        side === 1 ? lastTrackX + 36 + rand() * 72 : -72 - rand() * 70,
        0.04,
        (rand() - 0.5) * 340
      );
      root.add(patch);
    }
    const houseWall = registry.getStdMaterial('st:kampung-wall', { color: '#fef3c7', roughness: 0.85 });
    const houseRoof = registry.getStdMaterial('st:kampung-roof', { color: '#b45309', roughness: 0.8 });
    for (let i = 0; i < 14; i++) {
      const hx = -58 - rand() * 44;
      const hz = (rand() - 0.5) * 260;
      const house = new THREE.Mesh(registry.getBox(7, 3.6, 8), houseWall);
      house.position.set(hx, 1.8, hz);
      root.add(house);
      const roof = new THREE.Mesh(registry.getBox(8.2, 1.8, 9.2), houseRoof);
      roof.position.set(hx, 4.4, hz);
      root.add(roof);
    }
  }
}

/**
 * Builds the complete 3D Station, multi-track rails, platforms, canopies, signals,
 * optional Depo/Balai Yasa workshop, electrified catenary, and surrounding terrain environment.
 */
export function buildStationScene3D(
  game: GameState,
  station: Station,
  registry: AssetRegistry3D,
  options?: { maxTrees?: number }
): StationScene3DHandle {
  const root = new THREE.Group();
  root.name = `station:${station.id}`;

  const balaiYasaHere = getBalaiYasaAtStation(game, station.id);
  const layout = computeStationTrackLayout(station, Boolean(balaiYasaHere));
  const platformLengthM = Math.max(130, Math.min(260, station.platformLengthM || 180));

  const nightGlowMaterials: THREE.MeshStandardMaterial[] = [];
  const lampLightMaterials: THREE.MeshBasicMaterial[] = [];

  // 1. Tracks, ballast & instanced concrete sleepers
  const allTrackXs = Array.from(layout.trackSlots.values()).map((s) => s.x);
  addTrackRailsAndBallast(root, registry, allTrackXs);

  // 2. Main station building (scaled to stationClass) + KAI station nameboard
  addMainStationBuilding(root, registry, station, nightGlowMaterials);

  // 3. Raised side & island platforms, canopies, benches, LED lighting & JPO skybridge
  addPlatformsAndCanopies(
    root,
    registry,
    station,
    layout.platforms,
    platformLengthM,
    lampLightMaterials
  );

  // 4. Optional Depo / Balai Yasa workshop shed & diesel fuel tank
  if (layout.depotTrackX !== null) {
    addDepotWorkshopShed(root, registry, layout.depotTrackX, Boolean(balaiYasaHere));
  }

  // 5. Optional LAA electrified overhead catenary if any connected segment is electrified
  const hasElectrifiedLink = Object.values(game.segments).some(
    (seg) => seg.isElectrified && (seg.fromId === station.id || seg.toId === station.id)
  );
  if (hasElectrifiedLink) {
    const passengerXs = Array.from(layout.trackSlots.values())
      .filter((s) => !s.isDepotSiding)
      .map((s) => s.x);
    addElectrifiedCatenary(root, registry, Math.min(...passengerXs), Math.max(...passengerXs));
  }

  // 6. Trackside entry/exit color-light signals
  const signalBulbsByTrack = addTrackSignals(root, registry, layout.trackSlots, platformLengthM);

  // 7. Surrounding environment tailored to station.terrain
  addSurroundingEnvironment(
    root,
    registry,
    station,
    layout.lastTrackX,
    nightGlowMaterials,
    options?.maxTrees ?? 64
  );

  const updateSignalOccupancy = (occupiedTracks: Set<number>) => {
    for (const [trackIdx, bulbs] of signalBulbsByTrack.entries()) {
      const occ = occupiedTracks.has(trackIdx);
      bulbs.greenMat.color.set(occ ? '#14532d' : '#22c55e');
      bulbs.redMat.color.set(occ ? '#ef4444' : '#3f1d1d');
    }
  };

  const setNightFactor = (nightFactor: number) => {
    const clamped = Math.max(0, Math.min(1, nightFactor));
    for (let i = 0; i < nightGlowMaterials.length; i++) {
      nightGlowMaterials[i].emissiveIntensity = 0.08 + clamped * 0.95;
    }
    const lampColor = clamped > 0.3 ? '#fef08a' : '#e2e8f0';
    for (let i = 0; i < lampLightMaterials.length; i++) {
      lampLightMaterials[i].color.set(lampColor);
    }
  };

  return {
    root,
    trackSlots: layout.trackSlots,
    depotTrackX: layout.depotTrackX,
    trackSpanWidth: Math.max(18, layout.lastTrackX + 18),
    platformLengthM,
    signalBulbsByTrack,
    nightGlowMaterials,
    lampLightMaterials,
    updateSignalOccupancy,
    setNightFactor,
  };
}
