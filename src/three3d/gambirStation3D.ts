import * as THREE from 'three';
import {
  computeStationTimetable,
  formatSimClock,
  getStationPlatformCount,
} from '../sim/engine';
import type { GameState, Station } from '../sim/types';
import { AssetRegistry3D } from './assetRegistry';
import {
  addAccurateTrackAssembly,
  createGambirSignboardTexture,
  createPeronMarkerTexture,
  createPlatformTileTexture,
  createSafetyLineTexture,
  drawPidsBoardCanvas,
} from './proceduralTextures';
import type { StationScene3DHandle } from './stationScene3D';
import type { TrackLayoutSlot } from './types';

export const GAMBIR_VIADUCT_ELEVATION_Y = 8.4;
const CORRIDOR_LEN = 520;

/**
 * Computes Stasiun Gambir's authentic elevated island-platform layout:
 * Track 1 | Island Platform A (1 & 2) | Track 2 | Gap | Track 3 | Island Platform B (3 & 4) | Track 4
 * (scales cleanly if platformCount is expanded beyond 4).
 */
export function computeGambirElevatedLayout(station: Station): {
  platformCount: number;
  trackSlots: Map<number, TrackLayoutSlot>;
  platforms: Array<{ x: number; width: number; tracks: number[] }>;
  minX: number;
  maxX: number;
  depotTrackX: number | null;
} {
  const platformCount = Math.max(4, getStationPlatformCount(station));
  const trackSlots = new Map<number, TrackLayoutSlot>();
  const platforms: Array<{ x: number; width: number; tracks: number[] }> = [];

  // Pair tracks around wide island platforms: (1,2), (3,4), (5,6)...
  let cursorX = -15.0;
  for (let p = 0; p < Math.ceil(platformCount / 2); p++) {
    const leftTrack = p * 2 + 1;
    const rightTrack = p * 2 + 2;

    trackSlots.set(leftTrack, { trackIndex: leftTrack, x: cursorX, isDepotSiding: false });
    const platX = cursorX + 5.8;
    const platW = 7.2;

    if (rightTrack <= platformCount) {
      trackSlots.set(rightTrack, {
        trackIndex: rightTrack,
        x: platX + 5.8,
        isDepotSiding: false,
      });
      platforms.push({ x: platX, width: platW, tracks: [leftTrack, rightTrack] });
      cursorX = platX + 5.8 + 5.4;
    } else {
      platforms.push({ x: platX, width: platW, tracks: [leftTrack] });
      cursorX = platX + 5.8;
    }
  }

  const xs = Array.from(trackSlots.values()).map((s) => s.x);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);

  // Elevated stabling pocket track on far east edge if station has depot
  let depotTrackX: number | null = null;
  if (station.hasDepot) {
    depotTrackX = maxX + 6.2;
    trackSlots.set(0, { trackIndex: 0, x: depotTrackX, isDepotSiding: true });
  }

  return {
    platformCount,
    trackSlots,
    platforms,
    minX,
    maxX: depotTrackX ?? maxX,
    depotTrackX,
  };
}

/**
 * Dedicated high-detail 3D diorama builder for Stasiun Jakarta Gambir (GMR):
 * - Elevated railway viaduct (+8.4m) with prestressed box girders & double concrete piers
 * - 3-level building (Ground Drop-Off Lobby, Lantai 2 Mezzanine Concourse, Lantai 3 Elevated Platforms)
 * - Iconic green-terracotta Betawi/Javanese pitched roofs + arched glass-truss train shed
 * - Detailed terrazzo platforms, yellow tactile safety strips, rounded-square Jalur 1..4 markers,
 *   escalator wells, KAI benches, live-updating digital PIDS departure boards
 * - High-accuracy 1067mm Vignoles rails, concrete sleepers, Pandrol clips & viaduct guard rails
 * - Jakarta Medan Merdeka surroundings including distant Tugu Monas silhouette
 */
export function buildGambirStation3D(
  game: GameState,
  station: Station,
  registry: AssetRegistry3D,
  options?: { maxTrees?: number; blenderShell?: THREE.Group | null }
): StationScene3DHandle {
  const root = new THREE.Group();
  root.name = 'station:GMR:elevated';
  const hasBlenderShell = Boolean(options?.blenderShell);

  const elevY = GAMBIR_VIADUCT_ELEVATION_Y;
  const layout = computeGambirElevatedLayout(station);
  const platformLengthM = Math.max(210, Math.min(280, station.platformLengthM || 240));
  const viaductCenterX = (layout.minX + layout.maxX) / 2;
  const viaductWidth = layout.maxX - layout.minX + 11.5;

  const nightGlowMaterials: THREE.MeshStandardMaterial[] = [];
  const lampLightMaterials: THREE.MeshBasicMaterial[] = [];

  // Shared Architectural Materials
  const concreteMat = registry.getStdMaterial('gmr:concrete', {
    color: '#d4d8de',
    roughness: 0.86,
    metalness: 0.04,
  });
  const concreteDarkMat = registry.getStdMaterial('gmr:concrete-dark', {
    color: '#9aa3af',
    roughness: 0.9,
    metalness: 0.05,
  });
  const creamFacadeMat = registry.getStdMaterial('gmr:cream', {
    color: '#f5efe2',
    roughness: 0.78,
    metalness: 0.04,
  });
  const gambirGreenMat = registry.getStdMaterial('gmr:green-trim', {
    color: '#1b6b4f', // Iconic Jakarta Gambir green roof/column accent
    roughness: 0.56,
    metalness: 0.14,
  });
  const terracottaMat = registry.getStdMaterial('gmr:terracotta', {
    color: '#a34828',
    roughness: 0.72,
    metalness: 0.1,
  });
  const steelArchMat = registry.getStdMaterial('gmr:steel-arch', {
    color: '#334155',
    roughness: 0.45,
    metalness: 0.55,
  });
  const kaiBlueMat = registry.getStdMaterial('gmr:kai-blue', {
    color: '#005a9c',
    roughness: 0.45,
    metalness: 0.16,
  });
  const kaiOrangeMat = registry.getStdMaterial('gmr:kai-orange', {
    color: '#ec7d00',
    roughness: 0.42,
    metalness: 0.14,
  });
  const lobbyGlassMat = new THREE.MeshStandardMaterial({
    color: '#163352',
    roughness: 0.14,
    metalness: 0.65,
    emissive: new THREE.Color('#fde68a'),
    emissiveIntensity: 0.12,
  });
  nightGlowMaterials.push(lobbyGlassMat);

  const lampMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
  lampLightMaterials.push(lampMat);

  const hallLen = 112;
  const hallWidth = viaductWidth + 14;

  // If Blender CLI-exported gambir_station.glb is available, mount it as the sculpted architectural + rail core!
  if (options?.blenderShell) {
    options.blenderShell.name = 'gambir:blender-glb';
    root.add(options.blenderShell);
  }

  // ============================================================================
  // 1. ELEVATED VIADUCT STRUCTURE (BOX GIRDER DECK + DOUBLE PIERS + PARAPETS)
  // ============================================================================
  if (!hasBlenderShell) {
  // Main station wide viaduct deck (inside station zone)
  const stationDeck = new THREE.Mesh(
    registry.getBox(viaductWidth, 1.35, platformLengthM + 26),
    concreteMat
  );
  stationDeck.position.set(viaductCenterX, elevY - 0.68, 0);
  stationDeck.receiveShadow = true;
  stationDeck.castShadow = true;
  root.add(stationDeck);

  // Approach viaduct spans continuing north & south toward Juanda & Gondangdia
  const approachWidth = Math.max(18, viaductWidth - 4.5);
  const approachLen = (CORRIDOR_LEN - (platformLengthM + 26)) / 2;
  for (const dir of [-1, 1]) {
    const az = dir * ((platformLengthM + 26) / 2 + approachLen / 2);
    const span = new THREE.Mesh(registry.getBox(approachWidth, 1.45, approachLen), concreteMat);
    span.position.set(viaductCenterX, elevY - 0.73, az);
    span.receiveShadow = true;
    span.castShadow = true;
    root.add(span);

    // Concrete safety parapets along approach viaduct edges
    for (const side of [-1, 1]) {
      const parapet = new THREE.Mesh(registry.getBox(0.55, 1.15, approachLen), concreteDarkMat);
      parapet.position.set(viaductCenterX + side * (approachWidth / 2 - 0.28), elevY + 0.56, az);
      root.add(parapet);
    }
  }

  // Station-zone outer viaduct safety parapets & acoustic barrier strip
  for (const side of [-1, 1]) {
    const outerX = viaductCenterX + side * (viaductWidth / 2 - 0.3);
    const parapet = new THREE.Mesh(
      registry.getBox(0.6, 1.35, platformLengthM + 26),
      concreteDarkMat
    );
    parapet.position.set(outerX, elevY + 0.65, 0);
    root.add(parapet);

    const greenBand = new THREE.Mesh(
      registry.getBox(0.66, 0.34, platformLengthM + 26),
      gambirGreenMat
    );
    greenBand.position.set(outerX, elevY - 0.55, 0);
    root.add(greenBand);
  }

  // Heavy concrete viaduct T-piers & crosshead beams supporting the elevated railway
  const pierGeo = registry.getBox(1.8, elevY - 1.35, 1.8);
  const crossheadGeo = registry.getBox(viaductWidth - 2.4, 1.1, 2.2);
  const pierRows: number[] = [];
  for (let z = -230; z <= 230; z += 22) {
    pierRows.push(z);
  }
  for (const pz of pierRows) {
    const inStation = Math.abs(pz) <= platformLengthM / 2 + 12;
    const beamW = inStation ? viaductWidth - 2.4 : approachWidth - 2.2;
    const beam = new THREE.Mesh(
      inStation ? crossheadGeo : registry.getBox(beamW, 1.05, 2.0),
      concreteDarkMat
    );
    beam.position.set(viaductCenterX, elevY - 1.85, pz);
    root.add(beam);

    const colOffsets = inStation ? [-beamW * 0.38, 0, beamW * 0.38] : [-beamW * 0.32, beamW * 0.32];
    for (const cx of colOffsets) {
      const col = new THREE.Mesh(pierGeo, concreteMat);
      col.position.set(viaductCenterX + cx, (elevY - 1.35) / 2, pz);
      col.castShadow = true;
      col.receiveShadow = true;
      root.add(col);
    }
  }

  // ============================================================================
  // 2. GROUND-LEVEL HALL (LANTAI 1) + MEZZANINE CONCOURSE (LANTAI 2)
  // ============================================================================
  // Main 2-story enclosed station building tucked beneath the elevated viaduct
  const lowerHall = new THREE.Mesh(registry.getBox(hallWidth, elevY - 1.25, hallLen), creamFacadeMat);
  lowerHall.position.set(viaductCenterX, (elevY - 1.25) / 2, 0);
  lowerHall.castShadow = true;
  lowerHall.receiveShadow = true;
  root.add(lowerHall);

  // Glass concourse & lobby facade bands on East (Jl. Medan Merdeka Timur) & West (Monas side)
  for (const side of [-1, 1]) {
    const fx = viaductCenterX + side * (hallWidth / 2 + 0.06);
    const groundGlass = new THREE.Mesh(registry.getBox(0.16, 3.0, hallLen - 14), lobbyGlassMat);
    groundGlass.position.set(fx, 1.8, 0);
    root.add(groundGlass);

    const mezzGlass = new THREE.Mesh(registry.getBox(0.16, 2.4, hallLen - 10), lobbyGlassMat);
    mezzGlass.position.set(fx, 5.4, 0);
    root.add(mezzGlass);

    // Iconic Gambir colonial-Betawi green colonnade pillars & drop-off canopy
    const dropCanopy = new THREE.Mesh(registry.getBox(6.4, 0.36, hallLen - 8), gambirGreenMat);
    dropCanopy.position.set(viaductCenterX + side * (hallWidth / 2 + 3.2), 4.1, 0);
    dropCanopy.castShadow = true;
    root.add(dropCanopy);

    for (let z = -46; z <= 46; z += 11.5) {
      const pillar = new THREE.Mesh(registry.getBox(0.55, 4.1, 0.55), gambirGreenMat);
      pillar.position.set(viaductCenterX + side * (hallWidth / 2 + 5.8), 2.05, z);
      root.add(pillar);
    }

    // Signature Javanese/Betawi stepped pitched roof wings on East & West facade
    for (const rz of [-36, 0, 36]) {
      const pavilionRoofLower = new THREE.Mesh(registry.getBox(7.2, 1.3, 22), gambirGreenMat);
      pavilionRoofLower.position.set(viaductCenterX + side * (hallWidth / 2 + 1.8), elevY + 0.6, rz);
      root.add(pavilionRoofLower);

      const pavilionRoofTop = new THREE.Mesh(registry.getBox(4.4, 1.1, 14), terracottaMat);
      pavilionRoofTop.position.set(viaductCenterX + side * (hallWidth / 2 + 1.8), elevY + 1.75, rz);
      root.add(pavilionRoofTop);
    }

    // Large illuminated KAI Gambir facade signboard on East & West
    const facadeTex = createGambirSignboardTexture(
      registry,
      station.code,
      station.name,
      'STASIUN LAYANG · ELEVASI +8.4M · DAOP 1'
    );
    if (facadeTex) {
      const boardMat = registry.getBasicMaterial(`gmr:facade-board`, { map: facadeTex });
      const board = new THREE.Mesh(registry.getBox(0.28, 3.4, 16.5), boardMat);
      board.position.set(viaductCenterX + side * (hallWidth / 2 + 6.1), 5.6, 0);
      root.add(board);
    }
  }

  // ============================================================================
  // 3. ACCURATE ELEVATED 1067MM TRACKS (VIGNOLES RAILS + SLEEPERS + PANDROL + GUARD RAILS)
  // ============================================================================
  const allTrackXs = Array.from(layout.trackSlots.values()).map((s) => s.x);
  addAccurateTrackAssembly(root, registry, allTrackXs, {
    corridorLen: CORRIDOR_LEN,
    elevationY: elevY,
    isElevatedViaduct: true,
  });
  } else {
    // Even with Blender GLB architecture, always mount dynamic illuminated KAI facade signboards
    const facadeTex = createGambirSignboardTexture(
      registry,
      station.code,
      station.name,
      'STASIUN LAYANG · ELEVASI +8.4M · DAOP 1'
    );
    if (facadeTex) {
      const boardMat = registry.getBasicMaterial(`gmr:facade-board`, { map: facadeTex });
      for (const side of [-1, 1]) {
        const board = new THREE.Mesh(registry.getBox(0.28, 3.4, 16.5), boardMat);
        board.position.set(viaductCenterX + side * ((viaductWidth + 13.0) / 2 + 6.1), 5.6, 0);
        root.add(board);
      }
    }
  }

  // ============================================================================
  // 4. DETAILED ELEVATED ISLAND PLATFORMS, MARKINGS, ESCALATORS & LIVE PIDS BOARDS
  // ============================================================================
  const tileTex = createPlatformTileTexture(registry);
  if (tileTex) {
    tileTex.wrapS = THREE.RepeatWrapping;
    tileTex.wrapT = THREE.RepeatWrapping;
    tileTex.repeat.set(4, Math.round(platformLengthM / 4));
  }
  const platDeckMat = registry.getStdMaterial('gmr:plat-tile', {
    color: '#f1eee8',
    ...(tileTex ? { map: tileTex } : {}),
    roughness: 0.72,
    metalness: 0.05,
  });

  const safetyTex = createSafetyLineTexture(registry);
  if (safetyTex) {
    safetyTex.wrapS = THREE.RepeatWrapping;
    safetyTex.wrapT = THREE.RepeatWrapping;
    safetyTex.repeat.set(1, Math.round(platformLengthM / 2.5));
  }
  const safetyMat = registry.getStdMaterial('gmr:safety-line', {
    color: '#ffffff',
    ...(safetyTex ? { map: safetyTex } : {}),
    roughness: 0.62,
  });

  const curbMat = registry.getStdMaterial('gmr:curb', {
    color: '#475569',
    roughness: 0.8,
  });
  const benchMat = registry.getStdMaterial('gmr:bench-ss', {
    color: '#94a3b8',
    roughness: 0.3,
    metalness: 0.72,
  });
  const escalatorGlassMat = registry.getStdMaterial('gmr:esc-glass', {
    color: '#bae6fd',
    transparent: true,
    opacity: 0.45,
    roughness: 0.14,
    metalness: 0.35,
  });

  // Shared live-updated PIDS CanvasTexture across all Gambir hanging schedule boards
  let pidsCanvas: HTMLCanvasElement | null = null;
  let pidsTexture: THREE.CanvasTexture | null = null;
  let pidsMat: THREE.MeshBasicMaterial | null = null;
  if (typeof document !== 'undefined') {
    pidsCanvas = document.createElement('canvas');
    pidsCanvas.width = 512;
    pidsCanvas.height = 256;
    const initBoard = computeStationTimetable(game, station.id);
    const initClock = formatSimClock(game.simTimeSec);
    drawPidsBoardCanvas(pidsCanvas, station.name, initClock.hhmm, initBoard.currentDepartures);
    pidsTexture = new THREE.CanvasTexture(pidsCanvas);
    pidsTexture.colorSpace = THREE.SRGBColorSpace;
    pidsTexture.needsUpdate = true;
    pidsMat = new THREE.MeshBasicMaterial({ map: pidsTexture });
  }
  const pidsHousingMat = registry.getStdMaterial('gmr:pids-housing', {
    color: '#0f172a',
    roughness: 0.4,
    metalness: 0.5,
  });

  const platH = 1.04; // High Indonesian platform deck above viaduct level
  const canopyH = 7.4;

  for (const plat of layout.platforms) {
    if (!hasBlenderShell) {
    // Raised tiled island platform deck
    const deck = new THREE.Mesh(registry.getBox(plat.width, platH, platformLengthM), platDeckMat);
    deck.position.set(plat.x, elevY + platH / 2, 0);
    deck.receiveShadow = true;
    deck.castShadow = true;
    root.add(deck);

    // Side safety curbs + textured yellow tactile warning strips on BOTH edges
    for (const edge of [-1, 1]) {
      const curb = new THREE.Mesh(registry.getBox(0.26, platH + 0.03, platformLengthM), curbMat);
      curb.position.set(plat.x + edge * (plat.width / 2 - 0.13), elevY + platH / 2, 0);
      root.add(curb);

      const tactile = new THREE.Mesh(registry.getBox(0.46, 0.03, platformLengthM - 2), safetyMat);
      tactile.position.set(plat.x + edge * (plat.width / 2 - 0.66), elevY + platH + 0.02, 0);
      root.add(tactile);
    }

    // Central steel canopy columns + KAI stainless waiting benches + sorted trash bins
    for (let z = -76; z <= 76; z += 19) {
      const col = new THREE.Mesh(registry.getCylinder(0.22, 0.26, canopyH - platH, 10), gambirGreenMat);
      col.position.set(plat.x, elevY + platH + (canopyH - platH) / 2, z);
      col.castShadow = true;
      root.add(col);

      // Decorative orange collar band on column
      const collar = new THREE.Mesh(registry.getCylinder(0.27, 0.27, 0.26, 10), kaiOrangeMat);
      collar.position.set(plat.x, elevY + platH + 2.4, z);
      root.add(collar);

      if (Math.abs(z) <= 60) {
        // Double-sided KAI stainless bench
        const benchSeat = new THREE.Mesh(registry.getBox(1.15, 0.14, 3.2), benchMat);
        benchSeat.position.set(plat.x, elevY + platH + 0.48, z + 9.5);
        root.add(benchSeat);
        const benchBack = new THREE.Mesh(registry.getBox(0.14, 0.56, 3.2), kaiBlueMat);
        benchBack.position.set(plat.x, elevY + platH + 0.78, z + 9.5);
        root.add(benchBack);
      }
    }

    // Escalator & Staircase Glass Enclosure descending to Lantai 2 Concourse
    for (const ez of [-34, 34]) {
      const escFrame = new THREE.Mesh(registry.getBox(2.8, 1.35, 11.5), escalatorGlassMat);
      escFrame.position.set(plat.x, elevY + platH + 0.68, ez);
      root.add(escFrame);

      const escPortal = new THREE.Mesh(registry.getBox(3.0, 0.22, 11.7), steelArchMat);
      escPortal.position.set(plat.x, elevY + platH + 1.38, ez);
      root.add(escPortal);
    }
    }

    // Rounded-Square Hanging Track Number Markers (PERON LAYANG · JALUR 1..4)
    plat.tracks.forEach((trackNo, tIdx) => {
      const dirHint = trackNo % 2 === 1 ? 'Arah Selatan' : 'Arah Utara';
      const markerTex = createPeronMarkerTexture(registry, trackNo, dirHint);
      if (!markerTex) return;
      const markerMat = registry.getBasicMaterial(`gmr:marker:${trackNo}`, { map: markerTex });
      const sideOffset = plat.tracks.length === 2 ? (tIdx === 0 ? -2.2 : 2.2) : 0;

      for (const mz of [-48, 0, 48]) {
        const sign = new THREE.Mesh(registry.getBox(1.75, 1.1, 0.18), markerMat);
        sign.position.set(plat.x + sideOffset, elevY + canopyH - 1.55, mz);
        root.add(sign);

        // Suspension rods to canopy truss
        for (const rx of [-0.6, 0.6]) {
          const rod = new THREE.Mesh(registry.getCylinder(0.03, 0.03, 1.1, 6), steelArchMat);
          rod.position.set(plat.x + sideOffset + rx, elevY + canopyH - 0.55, mz);
          root.add(rod);
        }
      }
    });

    // Hanging Live Digital PIDS Departure Boards (Papan Jadwal Digital)
    for (const pz of [-17, 17]) {
      const housing = new THREE.Mesh(registry.getBox(3.45, 1.72, 0.3), pidsHousingMat);
      housing.position.set(plat.x, elevY + canopyH - 1.8, pz);
      root.add(housing);

      if (pidsMat) {
        const screenGeo = registry.getBox(3.26, 1.54, 0.04);
        for (const face of [-1, 1]) {
          const screen = new THREE.Mesh(screenGeo, pidsMat);
          screen.position.set(plat.x, elevY + canopyH - 1.8, pz + face * 0.16);
          if (face === -1) screen.rotation.y = Math.PI;
          root.add(screen);
        }
      }
    }

    // Overhead glowing LED canopy light strip along platform
    const ledBar = new THREE.Mesh(registry.getBox(0.42, 0.09, 152), lampMat);
    ledBar.position.set(plat.x, elevY + canopyH - 0.25, 0);
    root.add(ledBar);
  }

  // ============================================================================
  // 5. GRAND ARCHED TRAIN SHED CANOPY & SKYLIGHT OVER ELEVATED GAMBIR PLATFORMS
  // ============================================================================
  if (!hasBlenderShell) {
  const canopyLen = 166;
  const roofLeft = new THREE.Mesh(
    registry.getBox(viaductWidth * 0.54, 0.28, canopyLen),
    gambirGreenMat
  );
  roofLeft.position.set(viaductCenterX - viaductWidth * 0.24, elevY + canopyH + 0.85, 0);
  roofLeft.rotation.z = 0.14;
  roofLeft.castShadow = true;
  root.add(roofLeft);

  const roofRight = new THREE.Mesh(
    registry.getBox(viaductWidth * 0.54, 0.28, canopyLen),
    gambirGreenMat
  );
  roofRight.position.set(viaductCenterX + viaductWidth * 0.24, elevY + canopyH + 0.85, 0);
  roofRight.rotation.z = -0.14;
  roofRight.castShadow = true;
  root.add(roofRight);

  // Translucent central skylight crown running the length of Gambir's train shed
  const skylightMat = registry.getStdMaterial('gmr:skylight', {
    color: '#e0f2fe',
    transparent: true,
    opacity: 0.52,
    roughness: 0.16,
    metalness: 0.2,
  });
  const skylight = new THREE.Mesh(registry.getBox(5.2, 0.24, canopyLen - 4), skylightMat);
  skylight.position.set(viaductCenterX, elevY + canopyH + 2.3, 0);
  root.add(skylight);

  // Exposed transverse steel roof trusses every 19 m
  for (let z = -76; z <= 76; z += 19) {
    const truss = new THREE.Mesh(registry.getBox(viaductWidth - 0.6, 0.46, 0.42), steelArchMat);
    truss.position.set(viaductCenterX, elevY + canopyH + 0.1, z);
    root.add(truss);
  }
  }

  // ============================================================================
  // 6. ELEVATED COLOR-LIGHT SIGNALS & LAA OVERHEAD CATENARY
  // ============================================================================
  const signalBulbsByTrack = new Map<
    number,
    { greenMat: THREE.MeshBasicMaterial; redMat: THREE.MeshBasicMaterial }
  >();
  const signalHeadMat = registry.getStdMaterial('gmr:sig-head', {
    color: '#0f172a',
    roughness: 0.5,
    metalness: 0.35,
  });
  const sigZ = Math.min(140, platformLengthM / 2 + 12);

  for (const [trackIdx, slot] of layout.trackSlots.entries()) {
    if (slot.isDepotSiding) continue;
    const greenMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });
    const redMat = new THREE.MeshBasicMaterial({ color: '#3f1d1d' });
    signalBulbsByTrack.set(trackIdx, { greenMat, redMat });

    for (const end of [-1, 1]) {
      const sx = slot.x + 1.85;
      const sz = end * sigZ;
      const pole = new THREE.Mesh(registry.getCylinder(0.09, 0.11, 5.0, 6), steelArchMat);
      pole.position.set(sx, elevY + 2.5, sz);
      root.add(pole);

      const head = new THREE.Mesh(registry.getBox(0.42, 1.15, 0.34), signalHeadMat);
      head.position.set(sx, elevY + 4.7, sz);
      root.add(head);

      const gBulb = new THREE.Mesh(registry.getCylinder(0.12, 0.12, 0.08, 8), greenMat);
      gBulb.rotation.x = Math.PI / 2;
      gBulb.position.set(sx, elevY + 4.95, sz - end * 0.16);
      root.add(gBulb);

      const rBulb = new THREE.Mesh(registry.getCylinder(0.12, 0.12, 0.08, 8), redMat);
      rBulb.rotation.x = Math.PI / 2;
      rBulb.position.set(sx, elevY + 4.45, sz - end * 0.16);
      root.add(rBulb);
    }
  }

  // Electrified LAA catenary gantries along the elevated viaduct
  const wireMat = registry.getBasicMaterial('gmr:catenary-wire', { color: '#334155' });
  for (let z = -200; z <= 200; z += 40) {
    for (const mx of [layout.minX - 3.0, layout.maxX + 3.0]) {
      const mast = new THREE.Mesh(registry.getBox(0.32, 7.0, 0.32), steelArchMat);
      mast.position.set(mx, elevY + 3.5, z);
      root.add(mast);
    }
    const crossBeam = new THREE.Mesh(registry.getBox(viaductWidth - 2.0, 0.24, 0.24), steelArchMat);
    crossBeam.position.set(viaductCenterX, elevY + 6.7, z);
    root.add(crossBeam);
  }
  const mainWire = new THREE.Mesh(registry.getBox(0.05, 0.05, 420), wireMat);
  mainWire.position.set(viaductCenterX, elevY + 5.9, 0);
  root.add(mainWire);

  // ============================================================================
  // 7. JAKARTA MEDAN MERDEKA SURROUNDINGS + DISTANT TUGU MONAS SILHOUETTE
  // ============================================================================
  const groundMat = registry.getStdMaterial('gmr:ground', {
    color: '#cbd2d9',
    roughness: 0.94,
  });
  const ground = new THREE.Mesh(registry.getBox(760, 0.2, 760), groundMat);
  ground.position.set(0, -0.1, 0);
  ground.receiveShadow = true;
  root.add(ground);

  // Medan Merdeka Park green lawn on the West side (-X)
  const parkMat = registry.getStdMaterial('gmr:monas-park', {
    color: '#4d8b46',
    roughness: 0.92,
  });
  const park = new THREE.Mesh(registry.getBox(260, 0.12, 620), parkMat);
  park.position.set(viaductCenterX - 168, 0.04, 0);
  park.receiveShadow = true;
  root.add(park);

  // Jl. Medan Merdeka Timur asphalt roadways on both sides of the elevated station
  const asphaltMat = registry.getStdMaterial('gmr:asphalt', {
    color: '#374151',
    roughness: 0.88,
  });
  for (const rx of [viaductCenterX - hallWidth / 2 - 14, viaductCenterX + hallWidth / 2 + 14]) {
    const road = new THREE.Mesh(registry.getBox(14, 0.08, 520), asphaltMat);
    road.position.set(rx, 0.04, 0);
    road.receiveShadow = true;
    root.add(road);
  }

  // Iconic Tugu Monas monument rising across Medan Merdeka Park (-X horizon)
  if (!hasBlenderShell) {
  const monasGroup = new THREE.Group();
  monasGroup.position.set(viaductCenterX - 165, 0, -24);
  const marbleMat = registry.getStdMaterial('gmr:monas-marble', {
    color: '#f8fafc',
    roughness: 0.42,
    metalness: 0.08,
  });
  const goldFlameMat = registry.getStdMaterial('gmr:monas-gold', {
    color: '#f59e0b',
    roughness: 0.24,
    metalness: 0.82,
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 0.25,
  });
  const monasBase = new THREE.Mesh(registry.getBox(26, 8, 26), marbleMat);
  monasBase.position.y = 4;
  monasGroup.add(monasBase);
  const monasCup = new THREE.Mesh(registry.getCylinder(11, 6, 4.5, 4), marbleMat);
  monasCup.rotation.y = Math.PI / 4;
  monasCup.position.y = 10.2;
  monasGroup.add(monasCup);
  const monasShaft = new THREE.Mesh(registry.getCylinder(2.1, 3.6, 58, 4), marbleMat);
  monasShaft.rotation.y = Math.PI / 4;
  monasShaft.position.y = 41;
  monasGroup.add(monasShaft);
  const monasCrown = new THREE.Mesh(registry.getBox(6.8, 2.2, 6.8), marbleMat);
  monasCrown.position.y = 71;
  monasGroup.add(monasCrown);
  const monasFlame = new THREE.Mesh(registry.getCylinder(0.2, 2.4, 8.5, 8), goldFlameMat);
  monasFlame.position.y = 76.2;
  monasGroup.add(monasFlame);
  root.add(monasGroup);
  }

  // Central Jakarta skyline towers along East side (Jl. Medan Merdeka Timur / Kementerian)
  const towerWinMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.28,
    metalness: 0.45,
    emissive: new THREE.Color('#fde68a'),
    emissiveIntensity: 0.08,
  });
  nightGlowMaterials.push(towerWinMat);

  let seed = 1992;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const skylineColors = ['#e2e8f0', '#cbd5e1', '#f1f5f9', '#dbeafe'];
  for (let i = 0; i < 24; i++) {
    const bw = 12 + rand() * 14;
    const bd = 12 + rand() * 16;
    const bh = 18 + rand() * 48;
    const bx = viaductCenterX + hallWidth / 2 + 34 + rand() * 88;
    const bz = (rand() - 0.5) * 380;
    const tMat = registry.getStdMaterial(`gmr:skyline:${i % skylineColors.length}`, {
      color: skylineColors[i % skylineColors.length],
      roughness: 0.72,
      metalness: 0.14,
    });
    const tower = new THREE.Mesh(registry.getBox(bw, bh, bd), tMat);
    tower.position.set(bx, bh / 2, bz);
    root.add(tower);
    const glassBand = new THREE.Mesh(registry.getBox(bw + 0.18, bh * 0.62, bd + 0.18), towerWinMat);
    glassBand.position.set(bx, bh * 0.55, bz);
    root.add(glassBand);
  }

  // Instanced tropical trees lining Medan Merdeka Park & station plaza
  const treeCount = options?.maxTrees ?? 64;
  const trunkMat = registry.getStdMaterial('gmr:trunk', { color: '#6b4423', roughness: 0.9 });
  const crownMat = registry.getStdMaterial('gmr:foliage', { color: '#276749', roughness: 0.85 });
  const trunkGeo = registry.getCylinder(0.24, 0.35, 3.4, 6);
  const crownGeo = registry.getGeometry('st:tree-crown', () => new THREE.DodecahedronGeometry(2.3, 0));
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < treeCount; i++) {
    const westSide = i < treeCount * 0.7;
    const tx = westSide
      ? viaductCenterX - hallWidth / 2 - 28 - rand() * 92
      : viaductCenterX + hallWidth / 2 + 24 + rand() * 44;
    const tz = (rand() - 0.5) * 420;
    const sc = 0.85 + rand() * 0.85;
    dummy.position.set(tx, 1.7 * sc, tz);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 4.3 * sc, tz);
    dummy.scale.set(sc * 1.1, sc * 0.95, sc * 1.1);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  root.add(trunks);
  root.add(crowns);

  // Live Updates
  let lastPidsSig = '';
  const updateScheduleBoards = (curGame: GameState) => {
    if (!pidsCanvas || !pidsTexture) return;
    const board = computeStationTimetable(curGame, station.id);
    const clock = formatSimClock(curGame.simTimeSec);
    const top4 = board.currentDepartures.slice(0, 4);
    const sig = `${clock.hhmm}|${top4.map((e) => `${e.id}:${e.scheduleStatus}:${e.delayMin}:${e.platformTrack}`).join(',')}`;
    if (sig === lastPidsSig) return;
    lastPidsSig = sig;
    drawPidsBoardCanvas(pidsCanvas, station.name, clock.hhmm, top4);
    pidsTexture.needsUpdate = true;
  };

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
      nightGlowMaterials[i].emissiveIntensity = 0.1 + clamped * 0.95;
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
    trackSpanWidth: viaductWidth,
    platformLengthM,
    trackElevationY: elevY,
    signalBulbsByTrack,
    nightGlowMaterials,
    lampLightMaterials,
    updateSignalOccupancy,
    setNightFactor,
    updateScheduleBoards,
  };
}
