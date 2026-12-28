import * as THREE from 'three';
import { adoptShellGlass, setInteriorStyle } from './interiorParallax';
import {
  computeStationTimetable,
  formatSimClock,
  getStationPlatformCount,
} from '../sim/engine';
import type { GameState, Station } from '../sim/types';
import { AssetRegistry3D } from './assetRegistry';
import { addDetailedCityAndKampung } from './cityEnvironment3D';
import { addIndonesianFlora } from './indonesianTrees3D';
import {
  createSafetyTactilePbrMaps,
  createTerrazzoPlatformPbrMaps,
} from './proceduralNoise';
import {
  addAccurateTrackAssembly,
  createGambirSignboardTexture,
  createPeronMarkerTexture,
  createPlatformTileTexture,
  createSafetyLineTexture,
  drawPidsBoardCanvas,
} from './proceduralTextures';
import { addStationForecourtAndRoadside } from './stationForecourt3D';
import { addClearKaiSignals, addLivelyPlatformProps } from './stationPropsAndSignals';
import { createArchitecturalGlassShaderMaterial, createSceneShaderUpdater } from './shaders3D';
import {
  bakeSceneSurfaceGradientsAndLighting,
  createTropicalGroundGradientTexture,
} from './surfaceGradientAndLighting';
import type { StationScene3DHandle } from './stationScene3D';
import { assignPlatformSides } from './platformSides';
import type { TrackLayoutSlot } from './types';
import { addTropicalRainParticles, addWetPlatformPlanarOverlay } from './waterFeatures3D';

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

  assignPlatformSides(trackSlots, platforms);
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
  options?: {
    maxTrees?: number;
    blenderShell?: THREE.Group | null;
    densityScale?: number;
    enablePlanarReflection?: boolean;
    enableWaterCaustics?: boolean;
  }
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
  const extraDisposables: Array<{ dispose: () => void }> = [];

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
    color: '#ece6cc', // Authentic Gambir warm cream elevated viaduct fascia
    roughness: 0.78,
    metalness: 0.04,
  });
  const gambirGreenMat = registry.getStdMaterial('gmr:green-trim', {
    color: '#84a832', // Iconic Jakarta Gambir sunlit lime-green structural piers & trim
    roughness: 0.56,
    metalness: 0.1,
  });
  const terracottaMat = registry.getStdMaterial('gmr:terracotta', {
    color: '#c45b37', // Authentic Gambir 3-tiered terracotta Joglo clay roof tiles
    roughness: 0.74,
    metalness: 0.06,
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
  setInteriorStyle(lobbyGlassMat, 'room');

  const lampMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
  lampLightMaterials.push(lampMat);

  const hallLen = 112;
  const hallWidth = viaductWidth + 14;

  // If Blender CLI-exported gambir_station.glb is available, mount it as the sculpted architectural + rail core!
  if (options?.blenderShell) {
    options.blenderShell.name = 'gambir:blender-glb';
    root.add(options.blenderShell);
    const shellGlass = adoptShellGlass(options.blenderShell);
    nightGlowMaterials.push(...shellGlass);
    extraDisposables.push(...shellGlass);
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
    // gambir_station.glb covers the core 4 elevated tracks (X = -15.0 .. +13.6, viaduct east edge X = 19.35).
    // Whenever platformCount > 4 (or east depot pocket track is active), seamlessly extend the elevated
    // viaduct deck, concrete double piers, safety parapet, and 1067mm rails eastward so NO track floats!
    const glbEastEdgeX = 19.35;
    const neededEastEdgeX = layout.maxX + 5.75;
    if (neededEastEdgeX > glbEastEdgeX + 0.5) {
      const extW = neededEastEdgeX - glbEastEdgeX;
      const extCenterX = glbEastEdgeX + extW / 2;

      const extStationDeck = new THREE.Mesh(
        registry.getBox(extW, 1.35, platformLengthM + 26),
        concreteMat
      );
      extStationDeck.position.set(extCenterX, elevY - 0.68, 0);
      extStationDeck.receiveShadow = true;
      extStationDeck.castShadow = true;
      root.add(extStationDeck);

      const approachLen = (CORRIDOR_LEN - (platformLengthM + 26)) / 2;
      for (const dir of [-1, 1]) {
        const az = dir * ((platformLengthM + 26) / 2 + approachLen / 2);
        const extSpan = new THREE.Mesh(registry.getBox(extW, 1.45, approachLen), concreteMat);
        extSpan.position.set(extCenterX, elevY - 0.73, az);
        extSpan.receiveShadow = true;
        extSpan.castShadow = true;
        root.add(extSpan);
      }

      // East safety parapet + signature lime-green Gambir trim band on the new eastern edge
      const outerParapet = new THREE.Mesh(
        registry.getBox(0.6, 1.35, CORRIDOR_LEN),
        concreteDarkMat
      );
      outerParapet.position.set(neededEastEdgeX - 0.3, elevY + 0.65, 0);
      root.add(outerParapet);

      const outerGreenBand = new THREE.Mesh(
        registry.getBox(0.66, 0.34, platformLengthM + 26),
        gambirGreenMat
      );
      outerGreenBand.position.set(neededEastEdgeX - 0.28, elevY + 0.22, 0);
      root.add(outerGreenBand);

      // Supporting concrete piers beneath the extended viaduct every 26m
      for (let pz = -210; pz <= 210; pz += 26) {
        const pier = new THREE.Mesh(registry.getBox(1.8, elevY - 1.35, 1.8), concreteMat);
        pier.position.set(extCenterX, (elevY - 1.35) / 2, pz);
        pier.castShadow = true;
        pier.receiveShadow = true;
        root.add(pier);

        const cap = new THREE.Mesh(registry.getBox(extW - 0.8, 0.9, 2.2), concreteDarkMat);
        cap.position.set(extCenterX, elevY - 1.65, pz);
        root.add(cap);
      }

      // Add Vignoles rails + sleepers + Pandrol clips + guard rails for all extended tracks (> 4 or depot)
      const extraTrackXs: number[] = [];
      for (const slot of layout.trackSlots.values()) {
        if (slot.isDepotSiding || slot.trackIndex > 4) {
          extraTrackXs.push(slot.x);
        }
      }
      if (extraTrackXs.length > 0) {
        addAccurateTrackAssembly(root, registry, extraTrackXs, {
          corridorLen: CORRIDOR_LEN,
          elevationY: elevY,
          isElevatedViaduct: true,
        });
      }
    }

    // Even with Blender GLB architecture, always mount dynamic illuminated KAI facade signboards
    const facadeTex = createGambirSignboardTexture(
      registry,
      station.code,
      station.name,
      `STASIUN LAYANG · ${layout.platformCount} JALUR · DAOP 1`
    );
    if (facadeTex) {
      const boardMat = registry.getBasicMaterial(`gmr:facade-board:${layout.platformCount}`, {
        map: facadeTex,
      });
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
  const gmrPlatRepeatZ = Math.round(platformLengthM / 4);
  if (tileTex) {
    tileTex.wrapS = THREE.RepeatWrapping;
    tileTex.wrapT = THREE.RepeatWrapping;
    tileTex.repeat.set(4, gmrPlatRepeatZ);
  }
  const gmrTerrazzoPbr = createTerrazzoPlatformPbrMaps(registry, 4, gmrPlatRepeatZ);
  const platDeckMat = registry.getStdMaterial('gmr:plat-tile-v2', {
    color: '#ede9e2',
    ...(tileTex ? { map: tileTex } : {}),
    normalMap: gmrTerrazzoPbr.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: gmrTerrazzoPbr.ormMap,
    aoMap: gmrTerrazzoPbr.ormMap,
    aoMapIntensity: 0.85,
    roughness: 0.88,
    metalness: 0.05,
  });
  platDeckMat.userData.__wetSurface = true;
  platDeckMat.userData.__baseRoughness = 0.88;

  const safetyTex = createSafetyLineTexture(registry);
  const gmrTactileRepeatZ = Math.round(platformLengthM / 2.5);
  if (safetyTex) {
    safetyTex.wrapS = THREE.RepeatWrapping;
    safetyTex.wrapT = THREE.RepeatWrapping;
    safetyTex.repeat.set(1, gmrTactileRepeatZ);
  }
  const gmrTactilePbr = createSafetyTactilePbrMaps(registry, gmrTactileRepeatZ);
  const safetyMat = registry.getStdMaterial('gmr:safety-line-v2', {
    color: '#ffffff',
    ...(safetyTex ? { map: safetyTex } : {}),
    normalMap: gmrTactilePbr.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: gmrTactilePbr.ormMap,
    aoMap: gmrTactilePbr.ormMap,
    aoMapIntensity: 0.78,
    roughness: 0.84,
  });
  safetyMat.userData.__wetSurface = true;

  const curbMat = registry.getStdMaterial('gmr:curb', {
    color: '#475569',
    roughness: 0.8,
  });
  const benchMat = registry.getStdMaterial('gmr:bench-ss', {
    color: '#94a3b8',
    roughness: 0.3,
    metalness: 0.72,
  });
  const escalatorGlassMat = registry.getMaterial('gmr:esc-glass-glsl', () =>
    createArchitecturalGlassShaderMaterial({
      baseTint: '#1b4965',
      interiorGlow: '#fef08a',
      opacity: 0.48,
    })
  );

  // Shared live-updated PIDS CanvasTexture across all Gambir hanging schedule boards (HDR glow > 1.0)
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
    pidsMat = new THREE.MeshBasicMaterial({
      map: pidsTexture,
      color: new THREE.Color(1.25, 1.25, 1.25),
      toneMapped: false,
    });
    extraDisposables.push(pidsTexture, pidsMat);
  }
  const pidsHousingMat = registry.getStdMaterial('gmr:pids-housing', {
    color: '#0f172a',
    roughness: 0.4,
    metalness: 0.5,
  });

  const platH = 1.04; // High Indonesian platform deck above viaduct level
  const canopyH = 7.4;

  // Single-pass shared Planar Reflection across ALL Gambir island platforms (never overlapping tracks!)
  if (options?.enablePlanarReflection && layout.platforms.length > 0) {
    const wetReflect = addWetPlatformPlanarOverlay(root, {
      strips: layout.platforms.slice(0, 3).map((p) => ({
        centerX: p.x,
        width: Math.max(2.6, p.width - 1.5),
        length: platformLengthM - 10,
      })),
      surfaceY: elevY + platH,
      enablePlanarReflection: true,
      basePolishedGloss: 0.14,
    });
    extraDisposables.push(...wetReflect.disposables);
  }

  for (const plat of layout.platforms) {
    const isExtendedPlatform = plat.tracks[0] > 4;
    if (!hasBlenderShell || isExtendedPlatform) {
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

      // Dedicated matching green arched canopy + truss roof over extended platforms (> J4) when GLB is mounted
      if (hasBlenderShell && isExtendedPlatform) {
        const extCanopyLen = 166;
        const extCanopyW = plat.width + 6.8;
        const roof = new THREE.Mesh(
          registry.getBox(extCanopyW, 0.28, extCanopyLen),
          gambirGreenMat
        );
        roof.position.set(plat.x, elevY + canopyH + 0.6, 0);
        roof.castShadow = true;
        root.add(roof);
        for (let z = -76; z <= 76; z += 19) {
          const truss = new THREE.Mesh(registry.getBox(extCanopyW - 0.4, 0.4, 0.36), steelArchMat);
          truss.position.set(plat.x, elevY + canopyH + 0.15, z);
          root.add(truss);
        }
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

  // Lively platform accessories (kiosks, 3-bin recycling, luggage, planters, vending, PPKA booth, clocks)
  addLivelyPlatformProps(root, registry, layout.platforms, {
    elevationY: elevY,
    platformHeight: platH,
    platformLengthM,
    canopyHeight: canopyH,
    densityScale: options?.densityScale ?? 1.0,
  });

  // ============================================================================
  // 6. ELEVATED 3-ASPECT KAI SIGNALS (WITH CLEAR GLOW HALOS) & LAA CATENARY
  // ============================================================================
  const { signalMap, updateSignals } = addClearKaiSignals(root, registry, layout.trackSlots, {
    elevationY: elevY,
    platformLengthM,
  });
  const signalBulbsByTrack = new Map<
    number,
    { greenMat: THREE.MeshBasicMaterial; redMat: THREE.MeshBasicMaterial }
  >();
  for (const [tIdx, grp] of signalMap.entries()) {
    signalBulbsByTrack.set(tIdx, { greenMat: grp.greenMat, redMat: grp.redMat });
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
  const groundGradTex = createTropicalGroundGradientTexture(registry, 'urban');
  const groundMat = registry.getStdMaterial('gmr:ground-grad', {
    ...(groundGradTex ? { color: '#ffffff', map: groundGradTex } : { color: '#cbd2d9' }),
    roughness: 0.94,
    metalness: 0.02,
  });
  const ground = new THREE.Mesh(registry.getBox(760, 0.2, 760), groundMat);
  ground.position.set(0, -0.1, 0);
  ground.receiveShadow = true;
  root.add(ground);

  // Medan Merdeka Park lush gradient green lawn on the West side (-X)
  const parkGradTex = createTropicalGroundGradientTexture(registry, 'gambir-park');
  const parkMat = registry.getStdMaterial('gmr:monas-park-grad', {
    ...(parkGradTex ? { color: '#ffffff', map: parkGradTex } : { color: '#4d8b46' }),
    roughness: 0.92,
    metalness: 0.02,
  });
  const park = new THREE.Mesh(registry.getBox(260, 0.12, 620), parkMat);
  park.position.set(viaductCenterX - 168, 0.04, 0);
  park.receiveShadow = true;
  root.add(park);

  // Detailed East-side Entrance/Exit Drop-Off Lobby, Parking Lot (cars, taxis, Damri bus, moto bay),
  // Perimeter Security Fence, Black-White Kanstin Sidewalks, Zebra Crossings & Jl. Medan Merdeka Timur
  const eastFacadeX = viaductCenterX + hallWidth / 2;
  const westFacadeX = viaductCenterX - hallWidth / 2;
  addStationForecourtAndRoadside(root, registry, station, {
    facadeX: eastFacadeX,
    outwardDir: 1,
    oppositeTrackEdgeX: westFacadeX - 3.5,
    densityScale: options?.densityScale ?? 1.0,
    lampLightMaterials,
  });

  // West Medan Merdeka drop-off lane asphalt beside park
  const asphaltMat = registry.getStdMaterial('gmr:asphalt', {
    color: '#333a45',
    roughness: 0.88,
  });
  const westRoad = new THREE.Mesh(registry.getBox(12, 0.08, 440), asphaltMat);
  westRoad.position.set(westFacadeX - 11, 0.04, 0);
  westRoad.receiveShadow = true;
  root.add(westRoad);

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

  // Detailed per-window Central Jakarta skyscrapers + dense East kampung neighborhoods behind Jl. Medan Merdeka Timur
  addDetailedCityAndKampung(root, registry, station, {
    westEdgeX: westFacadeX - 24,
    eastEdgeX: eastFacadeX + 52,
    densityScale: options?.densityScale ?? 1.0,
    nightGlowMaterials,
  });

  // Authentic varied Indonesian local trees lining Medan Merdeka Park (Beringin, Palem Raja,
  // Trembesi) & Jl. Medan Merdeka Timur station sidewalks (Ketapang Kencana, Palem Raja, Tabebuya)
  addIndonesianFlora(root, registry, station, {
    westSafeX: westFacadeX - 20,
    eastSafeX: eastFacadeX + 49,
    avenueXs: [westFacadeX - 19, eastFacadeX + 29.5, eastFacadeX + 49.5],
    maxTrees: options?.maxTrees ?? 64,
    isGambirMedanMerdeka: true,
  });

  // Tropical rain streaks centered around Gambir elevated deck (visible when weatherMode === 'rain')
  const rainRes = addTropicalRainParticles(root, {
    centerY: elevY - 2,
    count: Math.round(850 * Math.max(0.5, options?.densityScale ?? 1.0)),
  });
  extraDisposables.push(...rainRes.disposables);

  // Apply smooth vertical surface gradients & calibrated PBR lighting across ALL Gambir surfaces!
  bakeSceneSurfaceGradientsAndLighting(root);
  const updateShaders = createSceneShaderUpdater(root);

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

  const updateSignalOccupancy = (occupiedTracks: Set<number>, approachingTracks?: Set<number>) => {
    updateSignals(occupiedTracks, approachingTracks);
  };

  const setNightFactor = (nightFactor: number) => {
    const clamped = Math.max(0, Math.min(1, nightFactor));
    for (let i = 0; i < nightGlowMaterials.length; i++) {
      nightGlowMaterials[i].emissiveIntensity = 0.12 + clamped * 1.32;
    }
    for (let i = 0; i < lampLightMaterials.length; i++) {
      const m = lampLightMaterials[i];
      if (clamped > 0.3) {
        const s = 1.04 + clamped * 0.24;
        m.color.setRGB(1.0 * s, 0.92 * s, 0.58 * s);
        m.toneMapped = false;
      } else {
        m.color.set('#e2e8f0');
        m.toneMapped = true;
      }
    }
  };

  const disposeExtras = () => {
    for (let i = 0; i < extraDisposables.length; i++) {
      extraDisposables[i].dispose();
    }
    extraDisposables.length = 0;
  };

  return {
    root,
    trackSlots: layout.trackSlots,
    depotTrackX: layout.depotTrackX,
    trackSpanWidth: viaductWidth,
    platformLengthM,
    trackElevationY: elevY,
    isElectrified: true,
    signalBulbsByTrack,
    nightGlowMaterials,
    lampLightMaterials,
    updateSignalOccupancy,
    setNightFactor,
    updateScheduleBoards,
    updateShaders,
    disposeExtras,
  };
}
