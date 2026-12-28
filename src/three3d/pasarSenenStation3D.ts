import * as THREE from 'three';
import { adoptShellGlass, setInteriorStyle } from './interiorParallax';
import { labelFont, signFont } from './canvasFonts';
import {
  computeStationTimetable,
  formatSimClock,
  getBalaiYasaAtStation,
  getStationPlatformCount,
} from '../sim/engine';
import type { GameState, Station } from '../sim/types';
import { AssetRegistry3D, createStationNameboardTexture } from './assetRegistry';
import { addDetailedCityAndKampung } from './cityEnvironment3D';
import { addIndonesianFlora } from './indonesianTrees3D';
import {
  createBallastBumpTexture,
  createBallastTexture,
  createConcreteSleeperTexture,
  createPlatformTileTexture,
  createSafetyLineTexture,
  drawPidsBoardCanvas,
} from './proceduralTextures';
import { addLivelyPlatformProps } from './stationPropsAndSignals';
import { createArchitecturalGlassShaderMaterial, createSceneShaderUpdater } from './shaders3D';
import type { StationScene3DHandle } from './stationScene3D';
import {
  bakeSceneSurfaceGradientsAndLighting,
  createTropicalGroundGradientTexture,
} from './surfaceGradientAndLighting';
import { assignPlatformSides } from './platformSides';
import type { CameraPresetId, TrackLayoutSlot } from './types';
import {
  addTropicalRainParticles,
  addWetPlatformPlanarOverlay,
} from './waterFeatures3D';

export const PASAR_SENEN_ELEVATION_Y = 0;
const CORRIDOR_LEN = 520; // -260m .. +260m
const HALF_CORRIDOR = CORRIDOR_LEN / 2;
const RAIL_GAUGE = 1.067; // Indonesian 1067 mm Cape Gauge

// Architectural alignment anchors synchronized millimeter-for-millimeter with `build_pasar_senen_station.py`
const HERITAGE_CENTER_Z = 12.0;
const SKYBRIDGE_Z = -48.0;
const PLAZA_MONUMENT_X = -54.5;
const PLAZA_MONUMENT_Z = 12.0;
const ROAD_CENTER_X = -83.0;

// Yard throat turnout longitudinal zone boundaries (symmetric North -Z & South +Z)
const PLAT_STRAIGHT_Z = 106.0;
const INNER_TURNOUT_Z = 116.0;
const LADDER_SPLIT_Z = 144.0;
const MAIN_TURNOUT_Z = 178.0;
const CROSSOVER_Z0 = 192.0;
const CROSSOVER_Z1 = 224.0;

export interface PasarSenenPlatformDef {
  x: number;
  width: number;
  isSide: boolean;
  tracks: number[];
  lengthM: number;
}

export interface PasarSenenLayout {
  platformCount: number;
  trackSlots: Map<number, TrackLayoutSlot>;
  platforms: PasarSenenPlatformDef[];
  mainTrackWestX: number; // Jalur 3 (Sepur Lurus A)
  mainTrackEastX: number; // Jalur 4 (Sepur Lurus B)
  depotTrackX: number | null;
  minTrackX: number;
  maxTrackX: number;
}

function smoothstep(u: number): number {
  const t = Math.max(0, Math.min(1, u));
  return t * t * (3 - 2 * t);
}

/**
 * Computes Stasiun Pasar Senen's authentic 6-track Jakarta Eastern Loop emplasemen layout:
 *   Peron 1 (-5.0) | J1 (0.0) | J2 (4.4) | Peron 2 (9.4) | J3 MAIN (14.4) | J4 MAIN (18.8)
 *   | Peron 3 (23.8) | J5 (28.8) | J6 (33.2) | Peron 4 (37.3)
 * Cleanly scales eastward if the player upgrades platforms beyond 6 (up to 12).
 */
export function computePasarSenenLayout(
  station: Station,
  hasBalaiYasa = false
): PasarSenenLayout {
  const platformCount = Math.max(6, getStationPlatformCount(station));
  const trackSlots = new Map<number, TrackLayoutSlot>();
  const platforms: PasarSenenPlatformDef[] = [];

  // Core 6 tracks matching Pasar Senen's real Daop 1 emplasemen
  const baseTrackXs = [0.0, 4.4, 14.4, 18.8, 28.8, 33.2];
  for (let t = 1; t <= 6; t++) {
    trackSlots.set(t, { trackIndex: t, x: baseTrackXs[t - 1], isDepotSiding: false });
  }

  platforms.push({ x: -5.0, width: 6.2, isSide: true, tracks: [1], lengthM: 204 });
  platforms.push({ x: 9.4, width: 6.2, isSide: false, tracks: [2, 3], lengthM: 204 });
  platforms.push({ x: 23.8, width: 6.2, isSide: false, tracks: [4, 5], lengthM: 204 });

  if (platformCount === 6) {
    platforms.push({ x: 37.3, width: 4.4, isSide: true, tracks: [6], lengthM: 196 });
  } else {
    // Expand cleanly eastward if upgraded beyond 6 platforms
    let cursorX = 33.2;
    for (let t = 7; t <= platformCount; t++) {
      if (t % 2 === 1) {
        const islandX = cursorX + 5.0;
        platforms.push({
          x: islandX,
          width: 6.2,
          isSide: false,
          tracks: [t - 1, t],
          lengthM: 196,
        });
        cursorX = islandX + 5.0;
      } else {
        cursorX += 4.4;
      }
      trackSlots.set(t, { trackIndex: t, x: cursorX, isDepotSiding: false });
    }
    if (platformCount % 2 === 0) {
      platforms.push({
        x: cursorX + 4.1,
        width: 4.4,
        isSide: true,
        tracks: [platformCount],
        lengthM: 192,
      });
    }
  }

  assignPlatformSides(trackSlots, platforms);
  const passengerXs = Array.from(trackSlots.values()).map((s) => s.x);
  const minTrackX = Math.min(...passengerXs);
  let maxTrackX = Math.max(...passengerXs);

  let depotTrackX: number | null = null;
  if (station.hasDepot || hasBalaiYasa) {
    depotTrackX = maxTrackX + 9.2;
    trackSlots.set(0, { trackIndex: 0, x: depotTrackX, isDepotSiding: true });
    maxTrackX = depotTrackX;
  }

  return {
    platformCount,
    trackSlots,
    platforms,
    mainTrackWestX: 14.4, // Jalur 3 (Sepur Lurus Hilir)
    mainTrackEastX: 18.8, // Jalur 4 (Sepur Lurus Hulu)
    depotTrackX,
    minTrackX,
    maxTrackX,
  };
}

/**
 * Exact C1-continuous turnout centerline X(z) connecting the outer Double-Track Main Line
 * (Jalur Utama A = 14.4m, Jalur Utama B = 18.8m) through the North (-Z) and South (+Z)
 * yard throat switches (percabangan wesel) into every station platform track (Jalur 1..N).
 *
 * Shared mathematically by BOTH the 3D Vignoles switch rail meshes AND live train articulation!
 */
export function samplePasarSenenTrackX(
  layout: PasarSenenLayout,
  trackIndex: number,
  worldZ: number,
  isDepotSiding = false
): number {
  const slot = isDepotSiding
    ? layout.trackSlots.get(0) ?? layout.trackSlots.get(1)
    : layout.trackSlots.get(trackIndex) ?? layout.trackSlots.get(3);
  const platX = slot?.x ?? layout.mainTrackWestX;

  // Main Line Through-Tracks (Jalur 3 & Jalur 4 = Sepur Lurus) run dead straight end-to-end
  if (!isDepotSiding && (trackIndex === 3 || trackIndex === 4)) {
    return platX;
  }

  const az = Math.abs(worldZ);
  if (az <= PLAT_STRAIGHT_Z) return platX;

  const isWestBranch = !isDepotSiding && trackIndex <= 2;
  const mainX = isWestBranch ? layout.mainTrackWestX : layout.mainTrackEastX;

  if (az >= MAIN_TURNOUT_Z) return mainX;

  // Primary inner branch track (Jalur 2 on West, Jalur 5 on East): direct smoothstep S-curve
  if (!isDepotSiding && (trackIndex === 2 || trackIndex === 5)) {
    if (az <= INNER_TURNOUT_Z) return platX;
    const u = (az - INNER_TURNOUT_Z) / (MAIN_TURNOUT_Z - INNER_TURNOUT_Z);
    return platX + (mainX - platX) * smoothstep(u);
  }

  // Secondary outer branch tracks (Jalur 1 on West, Jalur 6+ & Depo on East):
  // Share the main ladder lead curve from MAIN_TURNOUT_Z down to LADDER_SPLIT_Z, then split via
  // a C1-tangent Cubic Hermite curve down to PLAT_STRAIGHT_Z — just like a real KAI ladder throat!
  const leadTrackX = isWestBranch ? 4.4 : 28.8;
  const leadSpan = MAIN_TURNOUT_Z - INNER_TURNOUT_Z;
  if (az >= LADDER_SPLIT_Z) {
    const u = (az - INNER_TURNOUT_Z) / leadSpan;
    return leadTrackX + (mainX - leadTrackX) * smoothstep(u);
  }

  const uSplit = (LADDER_SPLIT_Z - INNER_TURNOUT_Z) / leadSpan;
  const xSplit = leadTrackX + (mainX - leadTrackX) * smoothstep(uSplit);
  const dxDzSplit = ((mainX - leadTrackX) * 6 * uSplit * (1 - uSplit)) / leadSpan;

  const subLen = LADDER_SPLIT_Z - PLAT_STRAIGHT_Z;
  const t = (az - PLAT_STRAIGHT_Z) / subLen;
  const m1 = dxDzSplit * subLen;
  const h00 = 2 * t * t * t - 3 * t * t + 1;
  const h01 = -2 * t * t * t + 3 * t * t;
  const h11 = t * t * t - t * t;
  return h00 * platX + h01 * xSplit + h11 * m1;
}

// ============================================================================
// PROCEDURAL CANVASTEXTURES FOR PASAR SENEN SIGNAGE, PLAZA, ROAD & MARKET
// ============================================================================

function createPasarSenenRedFacadeSignTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('pse:red-facade-letters', 1024, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const text = 'STASIUN  PASAR  SENEN';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = signFont(72);

    // Subtle 3D cast drop-shadow behind each bold red letter for depth against glass mullions
    ctx.fillStyle = 'rgba(10, 15, 25, 0.72)';
    ctx.fillText(text, w / 2 + 4, h / 2 + 5, w - 36);

    // Signature bright red-orange Stasiun Pasar Senen facade lettering (Refs #1 & #6!)
    const grad = ctx.createLinearGradient(0, 26, 0, h - 26);
    grad.addColorStop(0, '#ff5324');
    grad.addColorStop(0.55, '#eb3715');
    grad.addColorStop(1, '#c9260a');
    ctx.fillStyle = grad;
    ctx.fillText(text, w / 2, h / 2, w - 36);

    ctx.strokeStyle = 'rgba(255, 220, 190, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeText(text, w / 2, h / 2, w - 36);
  });
}

function createStripedPlazaPavingTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('pse:plaza-stripes', 512, 512, (ctx, w, h) => {
    // Alternating light-grey and charcoal granite bands (signature plaza pattern in Refs #1 & #7!)
    const bandCount = 16;
    const bandH = h / bandCount;
    for (let i = 0; i < bandCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#9ca3af' : '#4b5563';
      ctx.fillRect(0, i * bandH, w, bandH);
      // Fine paving block grout grid
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(0, i * bandH, w, bandH);
      for (let x = 0; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, i * bandH);
        ctx.lineTo(x, (i + 1) * bandH);
        ctx.stroke();
      }
    }
    // Subtle organic granite grain
    let s = 1945;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(rand() * w, rand() * h, 3, 3);
    }
  });
}

function createPasarSenenPeronMarkerTexture(
  registry: AssetRegistry3D,
  trackNo: number,
  isMainLine: boolean
): THREE.CanvasTexture | null {
  return registry.getSignTexture(`pse:peron-marker:${trackNo}`, 256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#0c2340';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = isMainLine ? '#0284c7' : '#005a9c';
    ctx.fillRect(0, 0, w, 36);
    ctx.fillStyle = '#ec7d00';
    ctx.fillRect(0, 36, w, 6);

    ctx.fillStyle = '#ffffff';
    ctx.font = signFont(16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isMainLine ? 'SEPUR LURUS · UTAMA' : 'PERON PASAR SENEN', w / 2, 18);

    ctx.fillStyle = isMainLine ? '#0284c7' : '#ec7d00';
    ctx.beginPath();
    ctx.roundRect(18, 56, 82, 82, 14);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = signFont(54);
    ctx.fillText(String(trackNo), 59, 99);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#93c5fd';
    ctx.font = signFont(18);
    ctx.fillText(`JALUR ${trackNo}`, 114, 78);

    ctx.fillStyle = '#f8fafc';
    ctx.font = labelFont(14);
    const hint =
      trackNo === 3
        ? 'KRL / KA Jatinegara'
        : trackNo === 4
          ? 'KRL / KA Kemayoran'
          : 'KA Jarak Jauh';
    ctx.fillText(hint, 114, 114, w - 122);
  });
}

function createJakartaArterialRoadTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('pse:jalan-raya-senen', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2f3640';
    ctx.fillRect(0, 0, w, h);

    let s = 5151;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }

    // Outer white shoulder lines
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(8, 0, 5, h);
    ctx.fillRect(w - 13, 0, 5, h);

    // Dashed lane dividers for 3 lanes
    ctx.fillStyle = '#f8fafc';
    for (let y = 10; y < h; y += 52) {
      ctx.fillRect(w * 0.34, y, 4, 24);
      ctx.fillRect(w * 0.67, y, 4, 24);
    }

    // Subtle yellow inner busway edge stripe
    ctx.fillStyle = '#facc15';
    ctx.fillRect(w - 22, 0, 3, h);
  });
}

function createDropoffAsphaltTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('pse:dropoff-asphalt', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#40454e';
    ctx.fillRect(0, 0, w, h);
    let s = 3030;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 520; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }
    // Angled white drop-off / parking guide lines (matching Ref #7!)
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
    ctx.lineWidth = 3;
    for (let y = 16; y < h; y += 56) {
      ctx.beginPath();
      ctx.moveTo(14, y);
      ctx.lineTo(74, y + 28);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(250, 204, 21, 0.75)';
    ctx.fillRect(w * 0.52, 0, 4, h);
  });
}

function createMarketBillboardTexture(
  registry: AssetRegistry3D,
  key: string,
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string
): THREE.CanvasTexture | null {
  return registry.getSignTexture(`pse:billboard:${key}`, 512, 128, (ctx, w, h) => {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, w, 14);
    ctx.fillRect(0, h - 14, w, 14);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = signFont(38);
    ctx.fillText(title, w / 2, 50, w - 32);

    ctx.fillStyle = '#fef08a';
    ctx.font = labelFont(20);
    ctx.fillText(subtitle, w / 2, 92, w - 32);
  });
}

function createSwitchTargetTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('pse:switch-target', 64, 64, (ctx, w, h) => {
    // Classic Indonesian KAI black-and-white `+` turnout point indicator lantern (Ref #4!)
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(w * 0.42, 6, w * 0.16, h - 12);
    ctx.fillRect(6, h * 0.42, w - 12, h * 0.16);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  });
}

function createSignalHaloTexture(
  registry: AssetRegistry3D,
  key: string,
  colorHex: string
): THREE.CanvasTexture | null {
  return registry.getSignTexture(`pse:sig-halo:${key}`, 64, 64, (ctx, w, h) => {
    const cx = w / 2;
    const g = ctx.createRadialGradient(cx, cx, 2, cx, cx, cx);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.28, colorHex);
    g.addColorStop(0.62, `${colorHex}55`);
    g.addColorStop(1, `${colorHex}00`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

// ============================================================================
// CURVED 1067MM TURNOUT RAIL & SWITCH HARDWARE BUILDER (PERCABANGAN WESEL!)
// ============================================================================

interface CurveRailBuilder {
  headPositions: number[];
  headNormals: number[];
  webPositions: number[];
  webNormals: number[];
  sleeperTransforms: Array<{ x: number; z: number; yaw: number; scaleX: number }>;
}

function pushQuad(
  positions: number[],
  normals: number[],
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  n: [number, number, number]
): void {
  positions.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
  for (let i = 0; i < 6; i++) normals.push(...n);
}

/**
 * Appends a smooth curved 1067mm Cape-Gauge twin Vignoles rail path + oriented sleepers
 * to the shared draw-call-batched rail builder.
 */
function appendCurvedTrackBranch(
  builder: CurveRailBuilder,
  zStart: number,
  zEnd: number,
  xOfZ: (z: number) => number,
  options?: { stepM?: number; sleeperStepM?: number; skipSleepers?: boolean }
): void {
  const stepM = options?.stepM ?? 2.4;
  const sleeperStepM = options?.sleeperStepM ?? 0.92;
  const dir = zEnd >= zStart ? 1 : -1;
  const totalLen = Math.abs(zEnd - zStart);
  const segCount = Math.max(4, Math.ceil(totalLen / stepM));

  const samples: Array<{ x: number; z: number; nx: number; nz: number }> = [];
  for (let i = 0; i <= segCount; i++) {
    const z = zStart + (dir * totalLen * i) / segCount;
    const x = xOfZ(z);
    const eps = 0.25;
    const dx = xOfZ(z + eps) - xOfZ(z - eps);
    const dz = 2 * eps;
    const invLen = 1 / Math.hypot(dx, dz);
    // Right-hand perpendicular vector in XZ plane
    const nx = dz * invLen;
    const nz = -dx * invLen;
    samples.push({ x, z, nx, nz });
  }

  // Extrude left & right Vignoles rails (head crown + oxidized web/foot sides)
  const halfGauge = RAIL_GAUGE / 2;
  const headHW = 0.04;
  const webHW = 0.068;
  const yFoot = 0.185;
  const yHeadBot = 0.274;
  const yHeadTop = 0.312;

  for (const railSide of [-1, 1]) {
    for (let i = 0; i < segCount; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      const ax = a.x + railSide * halfGauge * a.nx;
      const az = a.z + railSide * halfGauge * a.nz;
      const bx = b.x + railSide * halfGauge * b.nx;
      const bz = b.z + railSide * halfGauge * b.nz;

      // Polished rail head top face
      pushQuad(
        builder.headPositions,
        builder.headNormals,
        [ax - headHW * a.nx, yHeadTop, az - headHW * a.nz],
        [ax + headHW * a.nx, yHeadTop, az + headHW * a.nz],
        [bx + headHW * b.nx, yHeadTop, bz + headHW * b.nz],
        [bx - headHW * b.nx, yHeadTop, bz - headHW * b.nz],
        [0, 1, 0]
      );

      // Rail web & foot outer faces
      for (const s of [-1, 1]) {
        const snx = s * a.nx;
        const snz = s * a.nz;
        pushQuad(
          builder.webPositions,
          builder.webNormals,
          [ax + s * webHW * a.nx, yFoot, az + s * webHW * a.nz],
          [bx + s * webHW * b.nx, yFoot, bz + s * webHW * b.nz],
          [bx + s * headHW * b.nx, yHeadBot, bz + s * headHW * b.nz],
          [ax + s * headHW * a.nx, yHeadBot, az + s * headHW * a.nz],
          [snx, 0.25, snz]
        );
      }
    }
  }

  // Oriented prestressed concrete sleepers along curve
  if (!options?.skipSleepers) {
    const sleeperCount = Math.floor(totalLen / sleeperStepM);
    for (let i = 0; i <= sleeperCount; i++) {
      const z = zStart + dir * (i * sleeperStepM + 0.3);
      if ((dir > 0 && z > zEnd) || (dir < 0 && z < zEnd)) break;
      const x = xOfZ(z);
      const eps = 0.25;
      const dx = xOfZ(z + eps) - xOfZ(z - eps);
      const yaw = Math.atan2(dx, 2 * eps);
      builder.sleeperTransforms.push({ x, z, yaw, scaleX: 1.0 });
    }
  }
}

function addPasarSenenTracksAndTurnouts(
  root: THREE.Group,
  registry: AssetRegistry3D,
  layout: PasarSenenLayout
): void {
  const ballastTex = createBallastTexture(registry);
  const ballastBump = createBallastBumpTexture(registry);
  if (ballastTex) {
    ballastTex.wrapS = THREE.RepeatWrapping;
    ballastTex.wrapT = THREE.RepeatWrapping;
    ballastTex.repeat.set(1, 56);
  }
  if (ballastBump) {
    ballastBump.wrapS = THREE.RepeatWrapping;
    ballastBump.wrapT = THREE.RepeatWrapping;
    ballastBump.repeat.set(1, 56);
  }
  const ballastMat = registry.getStdMaterial('pse:ballast-mat', {
    color: '#d4d8de',
    ...(ballastTex ? { map: ballastTex } : {}),
    ...(ballastBump ? { bumpMap: ballastBump, bumpScale: 0.055 } : {}),
    roughness: 0.94,
    metalness: 0.03,
  });

  // Wide tiled ballast apron texture for the North & South yard throat switch fans
  const apronTex = createBallastTexture(registry);
  if (apronTex) {
    const clonedApronTex = apronTex.clone();
    clonedApronTex.wrapS = THREE.RepeatWrapping;
    clonedApronTex.wrapT = THREE.RepeatWrapping;
    clonedApronTex.repeat.set(10, 26);
    clonedApronTex.needsUpdate = true;
    const apronMat = registry.getStdMaterial('pse:ballast-apron', {
      color: '#cfd4dc',
      map: clonedApronTex,
      roughness: 0.95,
      metalness: 0.02,
    });
    const yardMinX = layout.minTrackX - 2.6;
    const yardMaxX = layout.maxTrackX + 2.6;
    const yardW = yardMaxX - yardMinX;
    const yardCenterX = (yardMinX + yardMaxX) / 2;

    // Continuous station emplasemen ballast bed under all platform tracks
    const stationBed = new THREE.Mesh(
      registry.getBox(yardW, 0.16, PLAT_STRAIGHT_Z * 2 + 8),
      apronMat
    );
    stationBed.position.set(yardCenterX, 0.05, 0);
    stationBed.receiveShadow = true;
    root.add(stationBed);

    // Tapered North (-Z) and South (+Z) Yard Throat Turnout Fan Ballast Aprons!
    const throatLen = MAIN_TURNOUT_Z - PLAT_STRAIGHT_Z + 12;
    for (const dir of [-1, 1]) {
      const shapeGeo = new THREE.BufferGeometry();
      const zNear = dir * (PLAT_STRAIGHT_Z - 2);
      const zFar = dir * (MAIN_TURNOUT_Z + 10);
      const mainMinX = layout.mainTrackWestX - 2.8;
      const mainMaxX = layout.mainTrackEastX + 2.8;
      const yTop = 0.13;
      const verts =
        dir === 1
          ? [
              yardMinX, yTop, zNear,
              yardMaxX, yTop, zNear,
              mainMaxX, yTop, zFar,
              yardMinX, yTop, zNear,
              mainMaxX, yTop, zFar,
              mainMinX, yTop, zFar,
            ]
          : [
              yardMinX, yTop, zNear,
              mainMaxX, yTop, zFar,
              yardMaxX, yTop, zNear,
              yardMinX, yTop, zNear,
              mainMinX, yTop, zFar,
              mainMaxX, yTop, zFar,
            ];
      const uvs = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1];
      shapeGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      shapeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      shapeGeo.computeVertexNormals();
      const apronMesh = new THREE.Mesh(shapeGeo, apronMat);
      apronMesh.receiveShadow = true;
      root.add(apronMesh);

      // Outer Double-Track Main Line continuous ballast embankment (MAIN_TURNOUT_Z .. HALF_CORRIDOR)
      const outerLen = HALF_CORRIDOR - (MAIN_TURNOUT_Z + 6);
      const outerZ = dir * (MAIN_TURNOUT_Z + 6 + outerLen / 2);
      const mainBed = new THREE.Mesh(
        registry.getBox(mainMaxX - mainMinX + 1.2, 0.2, outerLen),
        ballastMat
      );
      mainBed.position.set((mainMinX + mainMaxX) / 2, 0.06, outerZ);
      mainBed.receiveShadow = true;
      root.add(mainBed);
    }
    void throatLen;
  }

  // Build ALL straight rails, curved turnout branches, scissors crossovers, frogs & sleepers!
  const builder: CurveRailBuilder = {
    headPositions: [],
    headNormals: [],
    webPositions: [],
    webNormals: [],
    sleeperTransforms: [],
  };

  // 1. Main Line Double Tracks (Jalur 3 & Jalur 4 = Sepur Lurus) continuous full corridor (-260 .. +260)
  for (const mainX of [layout.mainTrackWestX, layout.mainTrackEastX]) {
    appendCurvedTrackBranch(builder, -HALF_CORRIDOR, HALF_CORRIDOR, () => mainX, {
      stepM: 12.0,
      sleeperStepM: 0.85,
    });
  }

  // 2. Station Platform Branch Tracks (Jalur 1, 2, 5, 6, 7..N & optional Depo):
  //    Straight inside station platform zone (-106 .. +106) + curved turnout ladders on BOTH North & South ends!
  for (const [trackIdx, slot] of layout.trackSlots.entries()) {
    if (!slot.isDepotSiding && (trackIdx === 3 || trackIdx === 4)) continue;

    // Straight platform segment
    appendCurvedTrackBranch(builder, -PLAT_STRAIGHT_Z, PLAT_STRAIGHT_Z, () => slot.x, {
      stepM: 10.0,
      sleeperStepM: 0.85,
    });

    // North (-Z) and South (+Z) curved turnout transitions connecting to the Main Line!
    const isDirectInner = !slot.isDepotSiding && (trackIdx === 2 || trackIdx === 5);
    const zOuter = isDirectInner ? MAIN_TURNOUT_Z : LADDER_SPLIT_Z;
    for (const dir of [-1, 1]) {
      const z0 = dir * PLAT_STRAIGHT_Z;
      const z1 = dir * zOuter;
      appendCurvedTrackBranch(
        builder,
        z0,
        z1,
        (z) => samplePasarSenenTrackX(layout, trackIdx, z, slot.isDepotSiding),
        { stepM: 2.2, sleeperStepM: 0.9 }
      );
    }
  }

  // 3. Double-Track Main Line Scissors Crossovers (Wesel Silang) at BOTH outer throats (|z|=192..224)!
  //    Allows trains from either main track (Hulu/Hilir) to cross onto any platform track!
  for (const dir of [-1, 1]) {
    const zA = dir * CROSSOVER_Z0;
    const zB = dir * CROSSOVER_Z1;
    appendCurvedTrackBranch(
      builder,
      zA,
      zB,
      (z) => {
        const u = (Math.abs(z) - CROSSOVER_Z0) / (CROSSOVER_Z1 - CROSSOVER_Z0);
        return layout.mainTrackWestX + (layout.mainTrackEastX - layout.mainTrackWestX) * smoothstep(u);
      },
      { stepM: 2.0, skipSleepers: true }
    );
    appendCurvedTrackBranch(
      builder,
      zA,
      zB,
      (z) => {
        const u = (Math.abs(z) - CROSSOVER_Z0) / (CROSSOVER_Z1 - CROSSOVER_Z0);
        return layout.mainTrackEastX + (layout.mainTrackWestX - layout.mainTrackEastX) * smoothstep(u);
      },
      { stepM: 2.0, skipSleepers: true }
    );
    // Wide crossover timber/concrete switch sleepers spanning both main tracks
    for (let z = CROSSOVER_Z0; z <= CROSSOVER_Z1; z += 1.05) {
      builder.sleeperTransforms.push({
        x: (layout.mainTrackWestX + layout.mainTrackEastX) / 2,
        z: dir * z,
        yaw: 0,
        scaleX: 3.1,
      });
    }
  }

  // Commit ALL curved & straight Vignoles rails as JUST 2 GPU draw calls!
  const railFootMat = registry.getStdMaterial('pse:rail-foot', {
    color: '#5b4c42',
    roughness: 0.68,
    metalness: 0.65,
  });
  const railHeadMat = registry.getStdMaterial('pse:rail-head', {
    color: '#e2e8f0',
    roughness: 0.2,
    metalness: 0.92,
  });

  const headGeo = new THREE.BufferGeometry();
  headGeo.setAttribute('position', new THREE.Float32BufferAttribute(builder.headPositions, 3));
  headGeo.setAttribute('normal', new THREE.Float32BufferAttribute(builder.headNormals, 3));
  const headMesh = new THREE.Mesh(headGeo, railHeadMat);
  headMesh.name = 'pse:rails-head-batch';
  root.add(headMesh);

  const webGeo = new THREE.BufferGeometry();
  webGeo.setAttribute('position', new THREE.Float32BufferAttribute(builder.webPositions, 3));
  webGeo.setAttribute('normal', new THREE.Float32BufferAttribute(builder.webNormals, 3));
  const webMesh = new THREE.Mesh(webGeo, railFootMat);
  webMesh.name = 'pse:rails-web-batch';
  root.add(webMesh);

  // Commit ALL concrete sleepers in ONE single InstancedMesh draw call!
  const sleeperGeo = registry.getGeometry('pse:sleeper-trap', () => {
    const g = new THREE.BoxGeometry(2.26, 0.145, 0.26);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > 0) {
        pos.setZ(i, pos.getZ(i) * 0.76);
        pos.setX(i, pos.getX(i) * 0.95);
      }
    }
    g.computeVertexNormals();
    return g;
  });
  const sleeperTex = createConcreteSleeperTexture(registry);
  const sleeperMat = registry.getStdMaterial('pse:sleeper-mat', {
    ...(sleeperTex ? { color: '#ffffff', map: sleeperTex } : { color: '#b4bbc4' }),
    roughness: 0.88,
    metalness: 0.05,
  });

  const instSleepers = new THREE.InstancedMesh(
    sleeperGeo,
    sleeperMat,
    builder.sleeperTransforms.length
  );
  instSleepers.receiveShadow = true;
  const tones = [
    new THREE.Color('#f7f8fa'),
    new THREE.Color('#eceef0'),
    new THREE.Color('#e4e1da'),
    new THREE.Color('#dfe4ea'),
  ];
  const dummy = new THREE.Object3D();
  builder.sleeperTransforms.forEach((tr, i) => {
    dummy.position.set(tr.x, 0.138, tr.z);
    dummy.rotation.set(0, tr.yaw, 0);
    dummy.scale.set(tr.scaleX, 1, 1);
    dummy.updateMatrix();
    instSleepers.setMatrixAt(i, dummy.matrix);
    instSleepers.setColorAt(i, tones[(i * 7) % tones.length]);
  });
  instSleepers.instanceMatrix.needsUpdate = true;
  if (instSleepers.instanceColor) instSleepers.instanceColor.needsUpdate = true;
  root.add(instSleepers);

  // 4. Authentic KAI Turnout Switch Hardware (Point Machines, Throw Rods, Check Rails & `+` Target Lanterns — Ref #4!)
  const motorBoxMat = registry.getStdMaterial('pse:wesel-motor', {
    color: '#334155',
    roughness: 0.52,
    metalness: 0.45,
  });
  const safetyStripeMat = registry.getStdMaterial('pse:wesel-stripe', {
    color: '#eab308',
    roughness: 0.48,
  });
  const targetTex = createSwitchTargetTexture(registry);
  const targetMat = registry.getBasicMaterial('pse:switch-target-mat', {
    ...(targetTex ? { map: targetTex } : { color: '#f8fafc' }),
  });

  const switchPoints: Array<{ x: number; z: number; side: -1 | 1 }> = [];
  for (const dir of [-1, 1]) {
    // West Main Turnout (Main A -> West Ladder) & Sub-Turnout (J1 / J2)
    switchPoints.push({ x: layout.mainTrackWestX, z: dir * MAIN_TURNOUT_Z, side: -1 });
    const xSplitW = samplePasarSenenTrackX(layout, 2, dir * LADDER_SPLIT_Z);
    switchPoints.push({ x: xSplitW, z: dir * LADDER_SPLIT_Z, side: -1 });
    // East Main Turnout (Main B -> East Ladder) & Sub-Turnout (J5 / J6)
    switchPoints.push({ x: layout.mainTrackEastX, z: dir * MAIN_TURNOUT_Z, side: 1 });
    const xSplitE = samplePasarSenenTrackX(layout, 5, dir * LADDER_SPLIT_Z);
    switchPoints.push({ x: xSplitE, z: dir * LADDER_SPLIT_Z, side: 1 });
    // Scissors Crossover Point Machines
    switchPoints.push({ x: layout.mainTrackWestX, z: dir * CROSSOVER_Z0, side: -1 });
    switchPoints.push({ x: layout.mainTrackEastX, z: dir * CROSSOVER_Z1, side: 1 });
  }

  const boxGeo = registry.getBox(0.82, 0.34, 0.54);
  const rodGeo = registry.getBox(1.85, 0.05, 0.06);
  const postGeo = registry.getCylinder(0.04, 0.04, 1.38, 6);
  const targetGeo = registry.getBox(0.36, 0.36, 0.08);
  const checkRailGeo = registry.getBox(0.06, 0.1, 3.6);

  for (const sp of switchPoints) {
    // Point machine electric motor housing beside switch blades
    const mx = sp.x + sp.side * 1.65;
    const motor = new THREE.Mesh(boxGeo, motorBoxMat);
    motor.position.set(mx, 0.25, sp.z);
    root.add(motor);

    const topAccent = new THREE.Mesh(registry.getBox(0.84, 0.06, 0.56), safetyStripeMat);
    topAccent.position.set(mx, 0.44, sp.z);
    root.add(topAccent);

    // Steel throw-rod linking motor box to switch blades
    const rod = new THREE.Mesh(rodGeo, railHeadMat);
    rod.position.set(sp.x + sp.side * 0.92, 0.22, sp.z);
    root.add(rod);

    // Inner check rail / frog reinforcement (Rel Paksa)
    const check = new THREE.Mesh(checkRailGeo, railFootMat);
    check.position.set(sp.x - sp.side * 0.36, 0.26, sp.z);
    root.add(check);

    // Iconic black-and-white `+` KAI switch indicator lantern post (Ref #4!)
    const post = new THREE.Mesh(postGeo, motorBoxMat);
    post.position.set(mx + sp.side * 0.45, 0.72, sp.z);
    root.add(post);

    const target = new THREE.Mesh(targetGeo, targetMat);
    target.position.set(mx + sp.side * 0.45, 1.38, sp.z);
    root.add(target);
  }
}

// ============================================================================
// PLATFORMS, CANOPIES, RAMPS, LIVE PIDS & OVERHEAD SIGNAL GANTRIES (REF #4!)
// ============================================================================

function addPasarSenenPlatformsAndCanopies(
  root: THREE.Group,
  registry: AssetRegistry3D,
  game: GameState,
  station: Station,
  layout: PasarSenenLayout,
  lampLightMaterials: THREE.MeshBasicMaterial[]
): { updateScheduleBoards: (curGame: GameState) => void } {
  const tileTex = createPlatformTileTexture(registry);
  if (tileTex) {
    tileTex.wrapS = THREE.RepeatWrapping;
    tileTex.wrapT = THREE.RepeatWrapping;
    tileTex.repeat.set(4, 48);
  }
  const platDeckMat = registry.getStdMaterial('pse:plat-deck', {
    color: '#e8e5de',
    ...(tileTex ? { map: tileTex } : {}),
    roughness: 0.78,
    metalness: 0.04,
  });
  const curbMat = registry.getStdMaterial('pse:plat-curb', {
    color: '#475569',
    roughness: 0.82,
  });
  const safetyTex = createSafetyLineTexture(registry);
  if (safetyTex) {
    safetyTex.wrapS = THREE.RepeatWrapping;
    safetyTex.wrapT = THREE.RepeatWrapping;
    safetyTex.repeat.set(1, 72);
  }
  const safetyMat = registry.getStdMaterial('pse:safety-line', {
    color: '#ffffff',
    ...(safetyTex ? { map: safetyTex } : {}),
    roughness: 0.58,
  });
  const canopyRoofMat = registry.getStdMaterial('pse:canopy-roof', {
    color: '#334155', // Authentic Pasar Senen dark slate corrugated platform roof (Ref #4!)
    roughness: 0.54,
    metalness: 0.36,
  });
  const canopySkylightMat = registry.getStdMaterial('pse:canopy-poly', {
    color: '#a7f3d0', // Subtle greenish translucent polycarbonate eave edge seen in Ref #4!
    transparent: true,
    opacity: 0.46,
    roughness: 0.22,
    metalness: 0.12,
  });
  const steelMat = registry.getStdMaterial('pse:steel-col', {
    color: '#475569',
    roughness: 0.48,
    metalness: 0.56,
  });
  const benchMat = registry.getStdMaterial('pse:bench-ss', {
    color: '#94a3b8',
    roughness: 0.32,
    metalness: 0.7,
  });
  const kaiBlueMat = registry.getStdMaterial('pse:kai-blue', { color: '#005a9c', roughness: 0.46 });
  const lampMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
  lampLightMaterials.push(lampMat);

  // Live PIDS Departure Board CanvasTexture shared across all Pasar Senen platforms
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
  const pidsHousingMat = registry.getStdMaterial('pse:pids-housing', {
    color: '#0f172a',
    roughness: 0.4,
    metalness: 0.5,
  });

  const platH = 1.02;
  const canopyH = 6.2;

  for (const plat of layout.platforms) {
    // Raised concrete/terrazzo deck
    const deck = new THREE.Mesh(registry.getBox(plat.width, platH, plat.lengthM), platDeckMat);
    deck.position.set(plat.x, platH / 2, 0);
    deck.receiveShadow = true;
    deck.castShadow = true;
    root.add(deck);

    // End pedestrian access ramps & metal safety railings (clearly visible in Ref #4!)
    for (const end of [-1, 1]) {
      const rampZ = end * (plat.lengthM / 2 + 2.4);
      const ramp = new THREE.Mesh(registry.getBox(plat.width * 0.78, platH * 0.52, 4.8), curbMat);
      ramp.position.set(plat.x, platH * 0.25, rampZ);
      ramp.rotation.x = end * 0.19;
      root.add(ramp);

      const railBar = new THREE.Mesh(registry.getBox(plat.width * 0.78, 0.08, 0.08), benchMat);
      railBar.position.set(plat.x, platH + 0.92, end * (plat.lengthM / 2 - 0.6));
      root.add(railBar);
    }

    // Platform curbs & bright yellow tactile safety strips on track-facing edge(s)
    const edges = plat.isSide ? (plat.x < 0 ? [1] : [-1]) : [-1, 1];
    for (const edge of edges) {
      const curb = new THREE.Mesh(registry.getBox(0.26, platH + 0.02, plat.lengthM), curbMat);
      curb.position.set(plat.x + edge * (plat.width / 2 - 0.13), platH / 2, 0);
      root.add(curb);

      const tactile = new THREE.Mesh(registry.getBox(0.42, 0.03, plat.lengthM - 2), safetyMat);
      tactile.position.set(plat.x + edge * (plat.width / 2 - 0.62), platH + 0.02, 0);
      root.add(tactile);
    }

    // Platform Canopies split cleanly around the Elevated Skybridge (Z = -48m)
    const canopySections: Array<[number, number]> = [
      [-92, SKYBRIDGE_Z - 6.0],
      [SKYBRIDGE_Z + 14.0, 90],
    ];
    const canopyW = plat.isSide ? plat.width + 1.4 : plat.width + 2.4;

    for (const [z0, z1] of canopySections) {
      const secLen = z1 - z0;
      if (secLen < 8) continue;
      const zMid = (z0 + z1) / 2;

      const roof = new THREE.Mesh(registry.getBox(canopyW, 0.24, secLen), canopyRoofMat);
      roof.position.set(plat.x, canopyH, zMid);
      roof.castShadow = true;
      root.add(roof);

      // Signature greenish translucent canopy eave strip (Ref #4!)
      for (const edge of edges) {
        const eave = new THREE.Mesh(registry.getBox(0.95, 0.08, secLen), canopySkylightMat);
        eave.position.set(plat.x + edge * (canopyW / 2 + 0.42), canopyH - 0.14, zMid);
        eave.rotation.z = -edge * 0.14;
        root.add(eave);
      }

      const ledBar = new THREE.Mesh(registry.getBox(0.36, 0.08, secLen - 4), lampMat);
      ledBar.position.set(plat.x, canopyH - 0.16, zMid);
      root.add(ledBar);

      for (let z = z0 + 6; z <= z1 - 6; z += 14) {
        const post = new THREE.Mesh(registry.getBox(0.28, canopyH - platH, 0.28), steelMat);
        post.position.set(plat.x, platH + (canopyH - platH) / 2, z);
        post.castShadow = true;
        root.add(post);

        const truss = new THREE.Mesh(registry.getBox(canopyW - 0.4, 0.22, 0.22), steelMat);
        truss.position.set(plat.x, canopyH - 0.22, z);
        root.add(truss);

        if (z + 7 <= z1 - 6) {
          const benchSeat = new THREE.Mesh(registry.getBox(1.0, 0.12, 2.8), benchMat);
          benchSeat.position.set(plat.x, platH + 0.46, z + 7);
          root.add(benchSeat);
          const benchBack = new THREE.Mesh(registry.getBox(0.12, 0.52, 2.8), kaiBlueMat);
          benchBack.position.set(plat.x, platH + 0.74, z + 7);
          root.add(benchBack);
        }
      }
    }

    // Hanging Jalur Track Markers (PERON PASAR SENEN · JALUR 1..N)
    plat.tracks.forEach((trackNo, tIdx) => {
      const isMain = trackNo === 3 || trackNo === 4;
      const markerTex = createPasarSenenPeronMarkerTexture(registry, trackNo, isMain);
      if (!markerTex) return;
      const markerMat = registry.getBasicMaterial(`pse:marker:${trackNo}`, { map: markerTex });
      const sideOffset =
        plat.tracks.length === 2 ? (tIdx === 0 ? -1.85 : 1.85) : plat.x < 0 ? 1.5 : -1.5;

      for (const mz of [-20, 20, 62]) {
        const sign = new THREE.Mesh(registry.getBox(1.65, 1.02, 0.16), markerMat);
        sign.position.set(plat.x + sideOffset, canopyH - 1.35, mz);
        root.add(sign);
      }
    });

    // Hanging Digital PIDS Departure Boards
    for (const pz of [-6, 36]) {
      const housing = new THREE.Mesh(registry.getBox(3.3, 1.62, 0.28), pidsHousingMat);
      housing.position.set(plat.x, canopyH - 1.55, pz);
      root.add(housing);
      if (pidsMat) {
        const screenGeo = registry.getBox(3.12, 1.44, 0.04);
        for (const face of [-1, 1]) {
          const screen = new THREE.Mesh(screenGeo, pidsMat);
          screen.position.set(plat.x, canopyH - 1.55, pz + face * 0.16);
          if (face === -1) screen.rotation.y = Math.PI;
          root.add(screen);
        }
      }
    }
  }

  let lastPidsSig = '';
  const updateScheduleBoards = (curGame: GameState) => {
    if (!pidsCanvas || !pidsTexture) return;
    const board = computeStationTimetable(curGame, station.id);
    const clock = formatSimClock(curGame.simTimeSec);
    const top4 = board.currentDepartures.slice(0, 4);
    const sig = `${clock.hhmm}|${top4
      .map((e) => `${e.id}:${e.scheduleStatus}:${e.delayMin}:${e.platformTrack}`)
      .join(',')}`;
    if (sig === lastPidsSig) return;
    lastPidsSig = sig;
    drawPidsBoardCanvas(pidsCanvas, station.name, clock.hhmm, top4);
    pidsTexture.needsUpdate = true;
  };

  return { updateScheduleBoards };
}

/**
 * Builds Pasar Senen's iconic galvanized steel Lattice Truss Signal Gantries (Gantri Sinyal Rangka Baja)
 * & LAA Overhead Electrified Catenary Portals (Ref #4!) with live 3-aspect suspended KAI signals.
 */
function addGantrySignalsAndLaaCatenary(
  root: THREE.Group,
  registry: AssetRegistry3D,
  layout: PasarSenenLayout
): {
  signalBulbsByTrack: Map<number, { greenMat: THREE.MeshBasicMaterial; redMat: THREE.MeshBasicMaterial }>;
  updateSignalOccupancy: (occupiedTracks: Set<number>, approachingTracks?: Set<number>) => void;
} {
  const galvMat = registry.getStdMaterial('pse:galv-steel', {
    color: '#8894a2',
    roughness: 0.44,
    metalness: 0.64,
  });
  const concretePoleMat = registry.getStdMaterial('pse:laa-pole', {
    color: '#9ca3af',
    roughness: 0.78,
    metalness: 0.12,
  });
  const headMat = registry.getStdMaterial('pse:sig-head', {
    color: '#0b1120',
    roughness: 0.46,
    metalness: 0.42,
  });
  const visorMat = registry.getStdMaterial('pse:sig-visor', {
    color: '#1e293b',
    roughness: 0.55,
  });
  const wireMat = registry.getBasicMaterial('pse:laa-wire', { color: '#334155' });

  const gHaloTex = createSignalHaloTexture(registry, 'green', '#22c55e');
  const aHaloTex = createSignalHaloTexture(registry, 'amber', '#f59e0b');
  const rHaloTex = createSignalHaloTexture(registry, 'red', '#ef4444');

  const signalGroups = new Map<
    number,
    {
      greenMat: THREE.MeshBasicMaterial;
      amberMat: THREE.MeshBasicMaterial;
      redMat: THREE.MeshBasicMaterial;
      greenHalos: THREE.Sprite[];
      amberHalos: THREE.Sprite[];
      redHalos: THREE.Sprite[];
    }
  >();

  // 1. Twin Heavy Galvanized Truss Signal Gantries directly outside North & South platform ends (Ref #4!)
  const gantryMinX = layout.minTrackX - 2.6;
  const gantryMaxX = layout.maxTrackX + 2.6;
  const gantrySpan = gantryMaxX - gantryMinX;
  const gantryMidX = (gantryMinX + gantryMaxX) / 2;
  const gantryTopY = 9.4;
  const gantryZs = [-110, 110];

  for (const gz of gantryZs) {
    // Heavy galvanized tubular portal legs
    for (const px of [gantryMinX, gantryMaxX]) {
      const pole = new THREE.Mesh(registry.getCylinder(0.24, 0.32, gantryTopY + 1.0, 10), concretePoleMat);
      pole.position.set(px, (gantryTopY + 1.0) / 2, gz);
      pole.castShadow = true;
      root.add(pole);
    }
    // Top & bottom lattice truss box chords
    for (const cy of [gantryTopY - 0.55, gantryTopY + 0.55]) {
      for (const cz of [-0.4, 0.4]) {
        const chord = new THREE.Mesh(registry.getBox(gantrySpan + 0.8, 0.14, 0.14), galvMat);
        chord.position.set(gantryMidX, cy, gz + cz);
        root.add(chord);
      }
    }
    // Diagonal lattice web struts across the truss span (Ref #4 signature silhouette!)
    const bayW = 2.4;
    const bays = Math.floor(gantrySpan / bayW);
    const strutGeo = registry.getBox(0.08, 1.38, 0.08);
    for (let i = 0; i < bays; i++) {
      const bx = gantryMinX + (i + 0.5) * bayW;
      const strut = new THREE.Mesh(strutGeo, galvMat);
      strut.position.set(bx, gantryTopY, gz);
      strut.rotation.z = i % 2 === 0 ? 0.58 : -0.58;
      root.add(strut);
    }
  }

  // Suspend live 3-aspect KAI signals from the overhead lattice gantries directly over each platform track!
  for (const [trackIdx, slot] of layout.trackSlots.entries()) {
    if (slot.isDepotSiding) continue;
    const greenMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });
    const amberMat = new THREE.MeshBasicMaterial({ color: '#422006' });
    const redMat = new THREE.MeshBasicMaterial({ color: '#450a0a' });
    const greenHalos: THREE.Sprite[] = [];
    const amberHalos: THREE.Sprite[] = [];
    const redHalos: THREE.Sprite[] = [];

    for (const end of [-1, 1]) {
      const sz = end * 110;
      const sx = slot.x;

      // Vertical suspended lattice drop-cage hanging from signal gantry (Ref #4!)
      for (const dx of [-0.36, 0.36]) {
        const dropBar = new THREE.Mesh(registry.getBox(0.08, 3.2, 0.08), galvMat);
        dropBar.position.set(sx + dx, gantryTopY - 1.95, sz);
        root.add(dropBar);
      }

      // Vertical 3-aspect KAI color-light signal head suspended above track centerline
      const head = new THREE.Mesh(registry.getBox(0.56, 1.66, 0.38), headMat);
      head.position.set(sx, 6.75, sz);
      root.add(head);

      const faceOffset = -end * 0.20;
      const aspects = [
        { y: 7.22, mat: greenMat, haloTex: gHaloTex, halos: greenHalos, defVis: true },
        { y: 6.75, mat: amberMat, haloTex: aHaloTex, halos: amberHalos, defVis: false },
        { y: 6.28, mat: redMat, haloTex: rHaloTex, halos: redHalos, defVis: false },
      ];
      for (const asp of aspects) {
        const lens = new THREE.Mesh(registry.getCylinder(0.15, 0.15, 0.09, 10), asp.mat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(sx, asp.y, sz + faceOffset);
        root.add(lens);

        const visor = new THREE.Mesh(registry.getBox(0.38, 0.07, 0.34), visorMat);
        visor.position.set(sx, asp.y + 0.16, sz + faceOffset * 1.45);
        root.add(visor);

        if (asp.haloTex) {
          const spMat = new THREE.SpriteMaterial({
            map: asp.haloTex,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const halo = new THREE.Sprite(spMat);
          halo.position.set(sx, asp.y, sz + faceOffset * 1.4);
          halo.scale.set(1.65, 1.65, 1);
          halo.visible = asp.defVis;
          root.add(halo);
          asp.halos.push(halo);
        }
      }
    }

    signalGroups.set(trackIdx, {
      greenMat,
      amberMat,
      redMat,
      greenHalos,
      amberHalos,
      redHalos,
    });
  }

  // 2. Electrified LAA Overhead Catenary Portals & Wires (Jakarta KRL Cikarang Loop!)
  const laaPortalZs = [-235, -190, -148, -76, -12, 42, 82, 148, 190, 235];
  for (const lz of laaPortalZs) {
    const isOuterMain = Math.abs(lz) >= MAIN_TURNOUT_Z;
    const minX = isOuterMain ? layout.mainTrackWestX - 2.8 : gantryMinX;
    const maxX = isOuterMain ? layout.mainTrackEastX + 2.8 : gantryMaxX;
    const span = maxX - minX;
    const mid = (minX + maxX) / 2;

    for (const px of [minX, maxX]) {
      const mast = new THREE.Mesh(registry.getBox(0.28, 7.6, 0.28), galvMat);
      mast.position.set(px, 3.8, lz);
      root.add(mast);
    }
    const beam = new THREE.Mesh(registry.getBox(span + 0.6, 0.2, 0.2), galvMat);
    beam.position.set(mid, 7.35, lz);
    root.add(beam);
  }
  // Longitudinal contact & messenger wires above the two main tracks + inner platform tracks
  for (const wx of [layout.mainTrackWestX, layout.mainTrackEastX]) {
    const contact = new THREE.Mesh(registry.getBox(0.04, 0.04, 490), wireMat);
    contact.position.set(wx, 5.85, 0);
    root.add(contact);
    const messenger = new THREE.Mesh(registry.getBox(0.03, 0.03, 490), wireMat);
    messenger.position.set(wx, 6.75, 0);
    root.add(messenger);
  }
  for (const [tIdx, slot] of layout.trackSlots.entries()) {
    if (slot.isDepotSiding || tIdx === 3 || tIdx === 4) continue;
    const wire = new THREE.Mesh(registry.getBox(0.035, 0.035, 224), wireMat);
    wire.position.set(slot.x, 5.85, 0);
    root.add(wire);
  }

  const signalBulbsByTrack = new Map<
    number,
    { greenMat: THREE.MeshBasicMaterial; redMat: THREE.MeshBasicMaterial }
  >();
  for (const [tIdx, grp] of signalGroups.entries()) {
    signalBulbsByTrack.set(tIdx, { greenMat: grp.greenMat, redMat: grp.redMat });
  }

  const updateSignalOccupancy = (occupiedTracks: Set<number>, approachingTracks?: Set<number>) => {
    for (const [trackIdx, group] of signalGroups.entries()) {
      const isOccupied = occupiedTracks.has(trackIdx);
      const isApproaching = !isOccupied && Boolean(approachingTracks?.has(trackIdx));
      const isClear = !isOccupied && !isApproaching;

      group.greenMat.color.set(isClear ? '#22c55e' : '#0b2e19');
      group.amberMat.color.set(isApproaching ? '#fbbf24' : '#3a2204');
      group.redMat.color.set(isOccupied ? '#ef4444' : '#3d0c0c');

      for (const h of group.greenHalos) h.visible = isClear;
      for (const h of group.amberHalos) h.visible = isApproaching;
      for (const h of group.redHalos) h.visible = isOccupied;
    }
  };

  return { signalBulbsByTrack, updateSignalOccupancy };
}

// ============================================================================
// PROCEDURAL FALLBACK ARCHITECTURE (WHEN BLENDER GLB IS NULL, E.G. NODE TESTS)
// ============================================================================

function addPasarSenenProceduralFallback(
  root: THREE.Group,
  registry: AssetRegistry3D,
  nightGlowMaterials: THREE.MeshStandardMaterial[]
): void {
  const creamMat = registry.getStdMaterial('pse:fb-cream', { color: '#f0eadc', roughness: 0.78 });
  const terraMat = registry.getStdMaterial('pse:fb-terra', { color: '#78342d', roughness: 0.75 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#1f3a52',
    roughness: 0.16,
    metalness: 0.62,
    transparent: true,
    opacity: 0.64,
    emissive: new THREE.Color('#fde68a'),
    emissiveIntensity: 0.1,
  });
  nightGlowMaterials.push(glassMat);
  setInteriorStyle(glassMat, 'room');

  const zc = HERITAGE_CENTER_Z;
  const mainHall = new THREE.Mesh(registry.getBox(12.5, 10.0, 48.0), creamMat);
  mainHall.position.set(-14.35, 5.0, zc);
  root.add(mainHall);

  const roof = new THREE.Mesh(registry.getBox(15.2, 4.4, 51.0), terraMat);
  roof.position.set(-14.35, 12.1, zc);
  root.add(roof);

  const glassAtrium = new THREE.Mesh(registry.getBox(4.5, 6.8, 49.4), glassMat);
  glassAtrium.position.set(-22.75, 7.0, zc);
  root.add(glassAtrium);

  // Skybridge proxy
  const sky = new THREE.Mesh(registry.getBox(49.5, 4.2, 9.2), glassMat);
  sky.position.set(15.3, 9.9, SKYBRIDGE_Z);
  root.add(sky);

  // Monument proxy
  const ped = new THREE.Mesh(
    registry.getBox(3.0, 2.4, 3.0),
    registry.getStdMaterial('pse:fb-ped', { color: '#cbd5e1', roughness: 0.8 })
  );
  ped.position.set(PLAZA_MONUMENT_X, 1.2, PLAZA_MONUMENT_Z);
  root.add(ped);

  // Pasar Senen Blok III proxy
  const market = new THREE.Mesh(
    registry.getBox(28.0, 22.0, 48.0),
    registry.getStdMaterial('pse:fb-ochre', { color: '#d99b18', roughness: 0.68 })
  );
  market.position.set(-118.0, 11.0, 14.0);
  root.add(market);
}

// ============================================================================
// FRONT PLAZA, FLAGPOLE, JALAN RAYA PASAR SENEN, TRAFFIC & MARKET KIOSKS
// ============================================================================

function addPlazaRoadMarketAndTraffic(
  root: THREE.Group,
  registry: AssetRegistry3D,
  densityScale: number,
  lampLightMaterials: THREE.MeshBasicMaterial[]
): void {
  const zc = HERITAGE_CENTER_Z;
  const dummy = new THREE.Object3D();

  // 1. Iconic Bold Red-Orange `STASIUN PASAR SENEN` Facade Lettering on the Glass Atrium (Refs #1 & #6!)
  const redSignTex = createPasarSenenRedFacadeSignTexture(registry);
  if (redSignTex) {
    const redSignMat = new THREE.MeshBasicMaterial({
      map: redSignTex,
      transparent: true,
      depthWrite: false,
    });
    const signPlane = new THREE.Mesh(new THREE.PlaneGeometry(39.5, 6.2), redSignMat);
    signPlane.position.set(-25.18, 7.85, zc);
    signPlane.rotation.y = -Math.PI / 2; // Facing West (-X) directly toward Plaza & Jalan Raya!
    signPlane.name = 'pse:red-facade-sign';
    root.add(signPlane);
  }

  // Trackside KAI Blue Station Nameboard facing Platform 1
  const boardTex = createStationNameboardTexture(registry, 'PSE', 'Pasar Senen', 'Jakarta I');
  if (boardTex) {
    const boardMat = registry.getBasicMaterial('pse:track-nameboard', { map: boardTex });
    const board = new THREE.Mesh(registry.getBox(0.24, 3.2, 14.5), boardMat);
    board.position.set(-7.95, 8.2, zc);
    root.add(board);
  }

  // 2. Centered Flagpole (Tiang Bendera) with Indonesian Merah-Putih Flag (Refs #1 & #6!)
  const poleMat = registry.getStdMaterial('pse:flagpole', {
    color: '#e2e8f0',
    roughness: 0.25,
    metalness: 0.85,
  });
  const pole = new THREE.Mesh(registry.getCylinder(0.06, 0.11, 12.6, 10), poleMat);
  pole.position.set(-34.8, 6.3, zc);
  pole.castShadow = true;
  root.add(pole);

  const flagRedMat = registry.getStdMaterial('pse:flag-red', { color: '#dc2626', roughness: 0.65 });
  const flagWhiteMat = registry.getStdMaterial('pse:flag-white', { color: '#f8fafc', roughness: 0.65 });
  const flagRed = new THREE.Mesh(registry.getBox(0.06, 0.85, 2.6), flagRedMat);
  flagRed.position.set(-34.8, 11.75, zc + 1.35);
  flagRed.rotation.y = 0.22;
  root.add(flagRed);
  const flagWhite = new THREE.Mesh(registry.getBox(0.06, 0.85, 2.6), flagWhiteMat);
  flagWhite.position.set(-34.8, 10.9, zc + 1.35);
  flagWhite.rotation.y = 0.22;
  root.add(flagWhite);

  // 3. Station Drop-Off & Parking Asphalt Yard (X=[-43.2 .. -26.4], Z=[-86 .. +86])
  const dropTex = createDropoffAsphaltTexture(registry);
  if (dropTex) {
    dropTex.wrapS = THREE.RepeatWrapping;
    dropTex.wrapT = THREE.RepeatWrapping;
    dropTex.repeat.set(1, 12);
  }
  const dropMat = registry.getStdMaterial('pse:dropoff-asphalt-mat', {
    ...(dropTex ? { color: '#ffffff', map: dropTex } : { color: '#40454e' }),
    roughness: 0.88,
  });
  const dropDeck = new THREE.Mesh(registry.getBox(17.2, 0.08, 174), dropMat);
  dropDeck.position.set(-34.8, 0.04, 2);
  dropDeck.receiveShadow = true;
  root.add(dropDeck);

  // White Zebra Crossing + Orange Traffic Cones from Plaza Stairs to Entrance (Ref #7!)
  const stripeMat = registry.getStdMaterial('pse:zebra-white', { color: '#f8fafc', roughness: 0.78 });
  for (let i = 0; i < 9; i++) {
    const bar = new THREE.Mesh(registry.getBox(0.75, 0.09, 3.6), stripeMat);
    bar.position.set(-41.8 + i * 1.75, 0.055, zc + 3.0);
    root.add(bar);
  }
  const coneGeo = registry.getCylinder(0.05, 0.19, 0.56, 8);
  const coneMat = registry.getStdMaterial('pse:traffic-cone', { color: '#f97316', roughness: 0.45 });
  const coneCoords: Array<[number, number]> = [];
  for (let z = zc - 22; z <= zc + 24; z += 4.2) {
    coneCoords.push([-27.8, z]);
  }
  for (let x = -42; x <= -29; x += 2.6) {
    coneCoords.push([x, zc + 0.6], [x, zc + 5.4]);
  }
  const instCones = new THREE.InstancedMesh(coneGeo, coneMat, coneCoords.length);
  coneCoords.forEach(([cx, cz], i) => {
    dummy.position.set(cx, 0.32, cz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    instCones.setMatrixAt(i, dummy.matrix);
  });
  instCones.instanceMatrix.needsUpdate = true;
  root.add(instCones);

  // Dark-blue KAI Wayfinding Totem beside entrance walkway (Ref #6!)
  const totemMat = registry.getStdMaterial('pse:kai-totem', { color: '#0f2d5e', roughness: 0.35 });
  const totem = new THREE.Mesh(registry.getBox(0.28, 2.7, 1.15), totemMat);
  totem.position.set(-41.8, 1.35, zc - 2.2);
  root.add(totem);

  // 4. Striped Granite Plaza Floor + Twin Lush Green Grass Beds + Yellow Tactile Strip (Refs #1 & #7!)
  const plazaTex = createStripedPlazaPavingTexture(registry);
  if (plazaTex) {
    plazaTex.wrapS = THREE.RepeatWrapping;
    plazaTex.wrapT = THREE.RepeatWrapping;
    plazaTex.repeat.set(3, 5);
  }
  const plazaMat = registry.getStdMaterial('pse:plaza-paver-mat', {
    ...(plazaTex ? { color: '#ffffff', map: plazaTex } : { color: '#9ca3af' }),
    roughness: 0.84,
  });
  const plazaDeck = new THREE.Mesh(registry.getBox(25.2, 0.14, 48.0), plazaMat);
  plazaDeck.position.set(PLAZA_MONUMENT_X, 0.07, PLAZA_MONUMENT_Z + 2.0);
  plazaDeck.receiveShadow = true;
  root.add(plazaDeck);

  // Twin rectangular manicured green grass beds flanking Monumen Perjuangan Senen
  const grassMat = registry.getStdMaterial('pse:plaza-grass', { color: '#3f7d28', roughness: 0.92 });
  for (const side of [-1, 1]) {
    const lawn = new THREE.Mesh(registry.getBox(10.5, 0.22, 7.0), grassMat);
    lawn.position.set(PLAZA_MONUMENT_X, 0.16, PLAZA_MONUMENT_Z + side * 10.6);
    lawn.receiveShadow = true;
    root.add(lawn);
  }

  // Bright yellow tactile guiding block strip running beneath the white angled canopy (Refs #1 & #7!)
  const yellowTactileMat = registry.getStdMaterial('pse:yellow-guide', { color: '#eab308', roughness: 0.56 });
  const guideStrip = new THREE.Mesh(registry.getBox(25.0, 0.04, 0.55), yellowTactileMat);
  guideStrip.position.set(PLAZA_MONUMENT_X, 0.16, 26.8);
  root.add(guideStrip);

  // Glowing lamp globes atop the 6 black plaza lamp posts
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
  lampLightMaterials.push(lampGlowMat);
  for (const [lx, lz] of [
    [PLAZA_MONUMENT_X - 6.2, PLAZA_MONUMENT_Z - 4.4],
    [PLAZA_MONUMENT_X - 6.2, PLAZA_MONUMENT_Z + 4.4],
    [PLAZA_MONUMENT_X, PLAZA_MONUMENT_Z - 5.2],
    [PLAZA_MONUMENT_X, PLAZA_MONUMENT_Z + 5.2],
    [PLAZA_MONUMENT_X + 6.4, PLAZA_MONUMENT_Z - 4.4],
    [PLAZA_MONUMENT_X + 6.4, PLAZA_MONUMENT_Z + 4.4],
  ]) {
    const bulb = new THREE.Mesh(registry.getCylinder(0.2, 0.2, 0.14, 8), lampGlowMat);
    bulb.position.set(lx, 4.06, lz);
    root.add(bulb);
  }

  // Lush Bougainvillea tropical planter hedge along drop-off border (Ref #6 foreground!)
  const bushGeo = registry.getGeometry('pse:hedge-bush', () => new THREE.DodecahedronGeometry(0.68, 0));
  const hedgeMat = registry.getStdMaterial('pse:hedge-green', { color: '#2d7a36', roughness: 0.84 });
  const bougMat = registry.getStdMaterial('pse:bougainvillea', { color: '#db2777', roughness: 0.72 });
  const hedgeCount = 16;
  const instHedge = new THREE.InstancedMesh(bushGeo, hedgeMat, hedgeCount);
  const instFlowers = new THREE.InstancedMesh(
    registry.getBox(0.32, 0.26, 0.32),
    bougMat,
    hedgeCount
  );
  for (let i = 0; i < hedgeCount; i++) {
    const hz = zc - 15 + i * 1.1;
    dummy.position.set(-43.2, 1.05, hz);
    dummy.rotation.set(0, i * 0.8, 0);
    dummy.scale.set(0.9, 0.85, 1.1);
    dummy.updateMatrix();
    instHedge.setMatrixAt(i, dummy.matrix);

    dummy.position.set(-43.2 + (i % 2 === 0 ? -0.25 : 0.25), 1.48, hz);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    instFlowers.setMatrixAt(i, dummy.matrix);
  }
  instHedge.instanceMatrix.needsUpdate = true;
  instFlowers.instanceMatrix.needsUpdate = true;
  root.add(instHedge, instFlowers);

  // 5. JALAN RAYA PASAR SENEN (WIDE DUAL CARRIAGEWAY + GREEN MEDIAN + BUSWAY + STREETLAMPS — REF #5!)
  const rx = ROAD_CENTER_X; // -83.0m
  const roadTex = createJakartaArterialRoadTexture(registry);
  if (roadTex) {
    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(1, 26);
  }
  const roadMat = registry.getStdMaterial('pse:jalan-raya-mat', {
    ...(roadTex ? { color: '#ffffff', map: roadTex } : { color: '#2f3640' }),
    roughness: 0.88,
  });
  // West carriageway (Southbound toward Senen Flyover) & East carriageway (Northbound beside Station)
  const westLane = new THREE.Mesh(registry.getBox(11.4, 0.1, 480), roadMat);
  westLane.position.set(rx - 8.4, 0.05, 0);
  westLane.receiveShadow = true;
  root.add(westLane);

  const eastLane = new THREE.Mesh(registry.getBox(11.4, 0.1, 480), roadMat);
  eastLane.position.set(rx + 8.4, 0.05, 0);
  eastLane.receiveShadow = true;
  root.add(eastLane);

  // Center TransJakarta Busway Corridor + Planted Concrete Median Islands (Ref #5!)
  const buswayMat = registry.getStdMaterial('pse:busway-asphalt', { color: '#39414d', roughness: 0.86 });
  const buswayLane = new THREE.Mesh(registry.getBox(5.6, 0.11, 480), buswayMat);
  buswayLane.position.set(rx, 0.055, 0);
  buswayLane.receiveShadow = true;
  root.add(buswayLane);

  // Green planted median strips North & South of Halte TransJakarta Senen
  const curbWhiteMat = registry.getStdMaterial('pse:median-curb', { color: '#cbd5e1', roughness: 0.8 });
  for (const [z0, z1] of [
    [-220, -34],
    [-16, 0],
    [38, 220],
  ] as Array<[number, number]>) {
    const len = z1 - z0;
    const zMid = (z0 + z1) / 2;
    const medCurb = new THREE.Mesh(registry.getBox(1.8, 0.26, len), curbWhiteMat);
    medCurb.position.set(rx, 0.13, zMid);
    root.add(medCurb);

    const medGrass = new THREE.Mesh(registry.getBox(1.25, 0.3, len - 0.8), grassMat);
    medGrass.position.set(rx, 0.16, zMid);
    root.add(medGrass);
  }

  // Roadside sidewalks along both sides of Jalan Raya Pasar Senen
  const sidewalkMat = registry.getStdMaterial('pse:sidewalk', { color: '#cbd5e1', roughness: 0.84 });
  for (const sx of [rx - 15.8, rx + 15.8]) {
    const sw = new THREE.Mesh(registry.getBox(3.4, 0.22, 480), sidewalkMat);
    sw.position.set(sx, 0.11, 0);
    sw.receiveShadow = true;
    root.add(sw);
  }

  // Glowing PJU Streetlamps lining Jalan Raya Pasar Senen
  const poleDarkMat = registry.getStdMaterial('pse:pju-pole', { color: '#334155', roughness: 0.5, metalness: 0.55 });
  const pjuPositions: Array<[number, number, number]> = [];
  for (let z = -190; z <= 190; z += 34) {
    pjuPositions.push([rx - 15.2, z, 1]);
    pjuPositions.push([rx + 15.2, z, -1]);
  }
  const instPjuPole = new THREE.InstancedMesh(registry.getCylinder(0.09, 0.14, 8.2, 6), poleDarkMat, pjuPositions.length);
  const instPjuArm = new THREE.InstancedMesh(registry.getBox(2.4, 0.12, 0.12), poleDarkMat, pjuPositions.length);
  const instPjuBulb = new THREE.InstancedMesh(registry.getBox(0.8, 0.14, 0.34), lampGlowMat, pjuPositions.length);
  pjuPositions.forEach(([px, pz, armDir], i) => {
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(px, 4.1, pz);
    dummy.updateMatrix();
    instPjuPole.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px + armDir * 1.1, 8.05, pz);
    dummy.updateMatrix();
    instPjuArm.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px + armDir * 2.0, 7.9, pz);
    dummy.updateMatrix();
    instPjuBulb.setMatrixAt(i, dummy.matrix);
  });
  instPjuPole.instanceMatrix.needsUpdate = true;
  instPjuArm.instanceMatrix.needsUpdate = true;
  instPjuBulb.instanceMatrix.needsUpdate = true;
  root.add(instPjuPole, instPjuArm, instPjuBulb);

  // 6. TRANSJAKARTA BRT BUSES + LIVELY JAKARTA TRAFFIC ON JALAN RAYA & DROP-OFF (REF #5!)
  const tjBlueMat = registry.getStdMaterial('pse:tj-bus-blue', { color: '#0284c7', roughness: 0.36, metalness: 0.2 });
  const tjWhiteMat = registry.getStdMaterial('pse:tj-bus-white', { color: '#f8fafc', roughness: 0.36, metalness: 0.15 });
  const busGlassMat = registry.getStdMaterial('pse:bus-glass', { color: '#0f172a', roughness: 0.18, metalness: 0.6 });
  for (const [bx, bz] of [
    [rx + 4.3, 18.0],   // TransJakarta BRT docked at Halte Senen!
    [rx - 4.3, -64.0],  // TransJakarta BRT cruising southbound
    [-37.5, -34.0],     // Station shuttle / Damri bus at North drop-off
  ]) {
    const busBase = new THREE.Mesh(registry.getBox(2.55, 1.35, 11.4), tjBlueMat);
    busBase.position.set(bx, 1.05, bz);
    busBase.castShadow = true;
    root.add(busBase);
    const busTop = new THREE.Mesh(registry.getBox(2.55, 1.45, 11.4), tjWhiteMat);
    busTop.position.set(bx, 2.45, bz);
    root.add(busTop);
    const busWin = new THREE.Mesh(registry.getBox(2.6, 0.92, 10.2), busGlassMat);
    busWin.position.set(bx, 2.38, bz);
    root.add(busWin);
  }

  // Instanced Jakarta Cars, Blue Bird Taxis, Angkot & Market Pickups
  const vehicleSlots: Array<{ x: number; z: number; rotY: number; color: string }> = [
    // Jalan Raya moving traffic
    { x: rx - 10.6, z: -92, rotY: 0, color: '#f8fafc' },
    { x: rx - 7.4, z: -48, rotY: 0, color: '#2563eb' },
    { x: rx - 10.6, z: -8, rotY: 0, color: '#334155' },
    { x: rx - 7.4, z: 32, rotY: 0, color: '#cbd5e1' },
    { x: rx - 10.6, z: 74, rotY: 0, color: '#b91c1c' },
    { x: rx - 7.4, z: 112, rotY: 0, color: '#0f172a' },
    { x: rx + 7.2, z: -108, rotY: Math.PI, color: '#2563eb' },
    { x: rx + 10.4, z: -56, rotY: Math.PI, color: '#f8fafc' },
    { x: rx + 7.2, z: -12, rotY: Math.PI, color: '#d97706' },
    { x: rx + 10.4, z: 44, rotY: Math.PI, color: '#334155' },
    { x: rx + 7.2, z: 88, rotY: Math.PI, color: '#cbd5e1' },
    { x: rx + 10.4, z: 126, rotY: Math.PI, color: '#2563eb' },
    // Station Drop-off & Diagonal Parking Bay
    { x: -30.5, z: -18, rotY: 0, color: '#2563eb' },
    { x: -30.5, z: -8, rotY: 0, color: '#2563eb' },
    { x: -30.5, z: 26, rotY: 0, color: '#f8fafc' },
    { x: -30.5, z: 38, rotY: 0, color: '#334155' },
    { x: -39.5, z: 42, rotY: Math.PI / 3, color: '#cbd5e1' },
    { x: -39.5, z: 50, rotY: Math.PI / 3, color: '#0f172a' },
    { x: -39.5, z: 58, rotY: Math.PI / 3, color: '#b91c1c' },
    { x: -39.5, z: 66, rotY: Math.PI / 3, color: '#2563eb' },
    // Market delivery vans parked outside Pasar Senen
    { x: -100.2, z: 48, rotY: 0, color: '#f8fafc' },
    { x: -100.2, z: 64, rotY: 0, color: '#eab308' },
    { x: -100.2, z: 86, rotY: 0, color: '#f8fafc' },
  ];
  const carCount = Math.max(10, Math.round(vehicleSlots.length * Math.min(1, densityScale + 0.15)));
  const instCarBody = new THREE.InstancedMesh(
    registry.getBox(1.82, 0.78, 4.25),
    registry.getStdMaterial('pse:car-body', { color: '#ffffff', roughness: 0.34, metalness: 0.3 }),
    carCount
  );
  const instCarCabin = new THREE.InstancedMesh(
    registry.getBox(1.56, 0.62, 2.25),
    busGlassMat,
    carCount
  );
  for (let i = 0; i < carCount; i++) {
    const v = vehicleSlots[i];
    dummy.rotation.set(0, v.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(v.x, 0.56, v.z);
    dummy.updateMatrix();
    instCarBody.setMatrixAt(i, dummy.matrix);
    instCarBody.setColorAt(i, new THREE.Color(v.color));

    dummy.position.set(v.x, 1.18, v.z);
    dummy.updateMatrix();
    instCarCabin.setMatrixAt(i, dummy.matrix);
  }
  instCarBody.instanceMatrix.needsUpdate = true;
  instCarCabin.instanceMatrix.needsUpdate = true;
  if (instCarBody.instanceColor) instCarBody.instanceColor.needsUpdate = true;
  root.add(instCarBody, instCarCabin);

  // 7. PASAR SENEN MARKET BILLBOARDS & BUSTLING TRADITIONAL STREET STALLS (TENDA PASAR — REF #5!)
  const billboards: Array<{
    key: string;
    title: string;
    sub: string;
    bg: string;
    accent: string;
    pos: [number, number, number];
    w: number;
    h: number;
  }> = [
    {
      key: 'blok3',
      title: 'PASAR SENEN JAYA',
      sub: 'BLOK III · PUSAT GROSIR JAKARTA',
      bg: '#0f2d5e',
      accent: '#eab308',
      pos: [-103.3, 18.8, 31.5],
      w: 18.5,
      h: 4.4,
    },
    {
      key: 'atrium',
      title: 'PLAZA ATRIUM SENEN',
      sub: 'SHOPPING · CINEMA · CULINARY',
      bg: '#1e293b',
      accent: '#ec7d00',
      pos: [-105.2, 16.0, -58.0],
      w: 22.0,
      h: 4.6,
    },
    {
      key: 'blok6',
      title: 'PASAR KUE SUBUH',
      sub: 'BLOK VI · GROSIR & TEKSTIL SENEN',
      bg: '#7c2d12',
      accent: '#f59e0b',
      pos: [-104.8, 12.2, 78.0],
      w: 18.0,
      h: 3.8,
    },
    {
      key: 'halte',
      title: 'HALTE TRANSJAKARTA',
      sub: 'STASIUN PASAR SENEN · KORIDOR 2 & 5',
      bg: '#005a9c',
      accent: '#38bdf8',
      pos: [rx + 2.48, 3.85, 18.0],
      w: 12.5,
      h: 1.45,
    },
  ];
  for (const bb of billboards) {
    const tex = createMarketBillboardTexture(registry, bb.key, bb.title, bb.sub, bb.bg, bb.accent);
    if (!tex) continue;
    const mat = registry.getBasicMaterial(`pse:bb-mat:${bb.key}`, { map: tex });
    const mesh = new THREE.Mesh(registry.getBox(0.24, bb.h, bb.w), mat);
    mesh.position.set(...bb.pos);
    root.add(mesh);
  }

  // Bustling Traditional Pasar Senen Market Stalls / Kiosks (Tenda & Lapak Pasar!)
  const stallCoords: Array<{ x: number; z: number; color: string }> = [];
  const tarpColors = ['#dc2626', '#2563eb', '#16a34a', '#ea580c', '#0284c7', '#ca8a04'];
  // Along Pasar Senen frontage & traditional market alleys
  for (let i = 0; i < 16; i++) {
    stallCoords.push({
      x: -101.8,
      z: -136 + i * 5.2,
      color: tarpColors[i % tarpColors.length],
    });
  }
  for (let i = 0; i < 14; i++) {
    stallCoords.push({
      x: -138.0 - (i % 2) * 8.5,
      z: 50 + Math.floor(i / 2) * 7.2,
      color: tarpColors[(i + 2) % tarpColors.length],
    });
  }
  for (let i = 0; i < 10; i++) {
    stallCoords.push({
      x: -102.2,
      z: 46 + i * 5.4,
      color: tarpColors[(i + 4) % tarpColors.length],
    });
  }

  const stallCount = Math.max(18, Math.round(stallCoords.length * Math.min(1, densityScale + 0.1)));
  const instStallBody = new THREE.InstancedMesh(
    registry.getBox(3.4, 2.4, 3.8),
    registry.getStdMaterial('pse:stall-body', { color: '#e2e8f0', roughness: 0.85 }),
    stallCount
  );
  const instStallTarp = new THREE.InstancedMesh(
    registry.getBox(4.3, 0.22, 4.4),
    registry.getStdMaterial('pse:stall-tarp', { color: '#ffffff', roughness: 0.68 }),
    stallCount
  );
  const instStallCrates = new THREE.InstancedMesh(
    registry.getBox(1.1, 0.78, 2.8),
    registry.getStdMaterial('pse:stall-crates', { color: '#b45309', roughness: 0.86 }),
    stallCount
  );
  for (let i = 0; i < stallCount; i++) {
    const s = stallCoords[i];
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(s.x, 1.2, s.z);
    dummy.updateMatrix();
    instStallBody.setMatrixAt(i, dummy.matrix);

    dummy.position.set(s.x + 0.35, 2.55, s.z);
    dummy.rotation.set(0, 0, -0.14);
    dummy.updateMatrix();
    instStallTarp.setMatrixAt(i, dummy.matrix);
    instStallTarp.setColorAt(i, new THREE.Color(s.color));

    dummy.rotation.set(0, 0, 0);
    dummy.position.set(s.x + 1.9, 0.42, s.z);
    dummy.updateMatrix();
    instStallCrates.setMatrixAt(i, dummy.matrix);
  }
  instStallBody.instanceMatrix.needsUpdate = true;
  instStallTarp.instanceMatrix.needsUpdate = true;
  instStallCrates.instanceMatrix.needsUpdate = true;
  if (instStallTarp.instanceColor) instStallTarp.instanceColor.needsUpdate = true;
  root.add(instStallBody, instStallTarp, instStallCrates);

  // 8. High-Voltage Lattice SUTET Power Transmission Tower beside Jalan Raya (Ref #5 left!)
  const sutetMat = registry.getStdMaterial('pse:sutet-steel', {
    color: '#64748b',
    roughness: 0.55,
    metalness: 0.58,
  });
  const sutetGroup = new THREE.Group();
  sutetGroup.position.set(-99.5, 0, -112);
  // 4 tapered steel tower legs
  for (const [lx, lz] of [
    [-2.1, -2.1],
    [2.1, -2.1],
    [-2.1, 2.1],
    [2.1, 2.1],
  ]) {
    const leg = new THREE.Mesh(registry.getBox(0.24, 34, 0.24), sutetMat);
    leg.position.set(lx * 0.58, 17, lz * 0.58);
    leg.rotation.z = lx > 0 ? 0.055 : -0.055;
    leg.rotation.x = lz > 0 ? -0.055 : 0.055;
    sutetGroup.add(leg);
  }
  // Cross bracing rings & 3 cantilevered insulator cross-arms
  for (const ry of [6, 12, 18, 24, 30]) {
    const w = 4.2 - ry * 0.095;
    const ring = new THREE.Mesh(registry.getBox(w, 0.16, w), sutetMat);
    ring.position.y = ry;
    sutetGroup.add(ring);
  }
  for (const ay of [22, 27.5, 32.5]) {
    const arm = new THREE.Mesh(registry.getBox(9.2, 0.34, 0.45), sutetMat);
    arm.position.y = ay;
    sutetGroup.add(arm);
  }
  root.add(sutetGroup);
}

// ============================================================================
// MAIN PASAR SENEN 3D DIORAMA BUILDER
// ============================================================================

/**
 * Dedicated authentic 3D diorama builder for Stasiun Pasar Senen (PSE):
 * - 1925 Heritage Staats Spoorwegen station with maroon-terracotta hipped roofs, twin white cupolas,
 *   full-width glass curtain-wall atrium & glowing red `STASIUN PASAR SENEN` lettering
 * - Modern KAI Development Hall & Elevated Glass Skybridge spanning over all 6 tracks
 * - Realistic 6-track emplasemen with North & South Yard Throat Turnouts (percabangan rel wesel)
 *   branching from the Double-Track Main Line (Jalur 3 & 4) into platform tracks (Jalur 1, 2, 5, 6+)
 * - Overhead galvanized truss Signal Gantries with live 3-aspect suspended signals & LAA catenary
 * - Striped granite Plaza & sculpted bronze Monumen Perjuangan Senen, white walkway canopy & flagpole
 * - Divided Jalan Raya Pasar Senen, Halte TransJakarta Senen, colorful JPO Senen & Pasar Senen market district
 */
export function buildPasarSenenStation3D(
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
  root.name = 'station:PSE:redesigned';

  const balaiYasaHere = getBalaiYasaAtStation(game, station.id);
  const layout = computePasarSenenLayout(station, Boolean(balaiYasaHere));
  const platformLengthM = 204;
  const densityScale = options?.densityScale ?? (options?.maxTrees ? options.maxTrees / 64 : 1.0);
  const disposableExtras: Array<() => void> = [];

  const nightGlowMaterials: THREE.MeshStandardMaterial[] = [];
  const lampLightMaterials: THREE.MeshBasicMaterial[] = [];

  // 1. Urban Jakarta Ground Plane
  const groundGradTex = createTropicalGroundGradientTexture(registry, 'urban');
  const groundMat = registry.getStdMaterial('pse:ground-urban', {
    ...(groundGradTex ? { color: '#ffffff', map: groundGradTex } : { color: '#c6cdd4' }),
    roughness: 0.94,
    metalness: 0.02,
  });
  groundMat.userData.__wetSurface = true;
  const ground = new THREE.Mesh(registry.getBox(760, 0.2, 760), groundMat);
  ground.position.set(-20, -0.1, 0);
  ground.receiveShadow = true;
  root.add(ground);

  // 2. Mount Blender-exported Pasar Senen Hero GLB (or procedural fallback in Node tests)
  if (options?.blenderShell) {
    options.blenderShell.name = 'pse:blender-glb';
    root.add(options.blenderShell);
    const shellGlass = adoptShellGlass(options.blenderShell);
    nightGlowMaterials.push(...shellGlass);
    for (const glass of shellGlass) disposableExtras.push(() => glass.dispose());
  } else {
    addPasarSenenProceduralFallback(root, registry, nightGlowMaterials);
  }

  // 3. Accurate 1067mm Tracks + North & South Yard Throat Turnouts (Percabangan Rel Utama <-> Peron!)
  addPasarSenenTracksAndTurnouts(root, registry, layout);

  // 4. Platforms, Canopies, Ramps, Hanging Jalur Markers & Live Digital PIDS Departure Boards
  const { updateScheduleBoards } = addPasarSenenPlatformsAndCanopies(
    root,
    registry,
    game,
    station,
    layout,
    lampLightMaterials
  );

  // 4b. Lively Platform Props (kiosks, 3-bin waste, planters, luggage, PPKA booth, clocks)
  addLivelyPlatformProps(root, registry, layout.platforms, {
    elevationY: PASAR_SENEN_ELEVATION_Y,
    platformHeight: 1.02,
    platformLengthM,
    canopyHeight: 6.2,
    densityScale,
  });

  // 4b2. Single-pass shared Wet/Polished Platform Planar Reflection across Peron 1 & Peron 2 (high/ultra only)
  if (options?.enablePlanarReflection && layout.platforms.length > 0) {
    const wet = addWetPlatformPlanarOverlay(root, {
      strips: layout.platforms.slice(0, 2).map((plat) => ({
        centerX: plat.x,
        width: Math.max(2.6, plat.width - 0.8),
        length: Math.min(130, plat.lengthM - 16),
      })),
      surfaceY: PASAR_SENEN_ELEVATION_Y + 1.02 + 0.014,
      enablePlanarReflection: true,
      basePolishedGloss: 0.1,
    });
    for (const d of wet.disposables) disposableExtras.push(() => d.dispose());
  }

  // 4c. Modular East Skybridge Extension for upgraded platforms beyond Jalur 6 (J7..J12)
  if (layout.platformCount > 6) {
    const extPlatforms = layout.platforms.filter((p) => p.x > 36.0);
    if (extPlatforms.length > 0) {
      const startX = 39.2;
      const endX = extPlatforms[extPlatforms.length - 1].x + 2.6;
      const extSpanW = Math.max(4.0, endX - startX);
      const extCenterX = startX + extSpanW / 2;
      const bridgeY = 8.4;

      const sbSteelMat = registry.getStdMaterial('pse:sb-ext-steel', {
        color: '#475569',
        roughness: 0.48,
        metalness: 0.56,
      });
      const sbBronzeMat = registry.getStdMaterial('pse:sb-ext-bronze', {
        color: '#8c6b43',
        roughness: 0.5,
        metalness: 0.36,
      });
      const sbGlassMat = registry.getMaterial('pse:sb-ext-glass-glsl', () =>
        createArchitecturalGlassShaderMaterial({
          baseTint: '#1b3f5e',
          interiorGlow: '#fde68a',
          opacity: 0.5,
        })
      );

      const deck = new THREE.Mesh(registry.getBox(extSpanW, 0.55, 7.6), sbSteelMat);
      deck.position.set(extCenterX, bridgeY, SKYBRIDGE_Z);
      deck.castShadow = true;
      root.add(deck);

      const roof = new THREE.Mesh(registry.getBox(extSpanW + 0.8, 0.35, 8.2), sbBronzeMat);
      roof.position.set(extCenterX, bridgeY + 3.6, SKYBRIDGE_Z);
      roof.castShadow = true;
      root.add(roof);

      for (const side of [-1, 1]) {
        const glassWall = new THREE.Mesh(registry.getBox(extSpanW, 3.1, 0.14), sbGlassMat);
        glassWall.position.set(extCenterX, bridgeY + 1.85, SKYBRIDGE_Z + side * 3.72);
        root.add(glassWall);
      }

      for (const plat of extPlatforms) {
        const stairCore = new THREE.Mesh(registry.getBox(2.4, bridgeY - 1.0, 4.2), sbSteelMat);
        stairCore.position.set(plat.x, 1.0 + (bridgeY - 1.0) / 2, SKYBRIDGE_Z);
        root.add(stairCore);
      }
    }
  }

  // 4d. Trackside KAI Depo Inspection Shed on East Siding when station has a Depo
  if (layout.depotTrackX !== null) {
    const depX = layout.depotTrackX;
    const depWallMat = registry.getStdMaterial('pse:dep-wall', { color: '#e2e8f0', roughness: 0.72 });
    const depBlueMat = registry.getStdMaterial('pse:dep-blue', { color: '#0f4c81', roughness: 0.48, metalness: 0.25 });
    const depOrangeMat = registry.getStdMaterial('pse:dep-orange', { color: '#ec7d00', roughness: 0.42 });
    const depGlassMat = registry.getMaterial('pse:dep-glass-glsl', () =>
      createArchitecturalGlassShaderMaterial({ baseTint: '#1e3a5f', interiorGlow: '#fde68a', opacity: 0.54 })
    );
    const shedLen = 46;
    const shedW = 9.4;
    const shedZ = 22;
    for (const side of [-1, 1]) {
      const wLow = new THREE.Mesh(registry.getBox(0.36, 2.8, shedLen), depWallMat);
      wLow.position.set(depX + side * (shedW / 2), 1.4, shedZ);
      root.add(wLow);
      const wGl = new THREE.Mesh(registry.getBox(0.24, 2.0, shedLen - 2), depGlassMat);
      wGl.position.set(depX + side * (shedW / 2), 3.8, shedZ);
      root.add(wGl);
      const wHi = new THREE.Mesh(registry.getBox(0.36, 2.6, shedLen), depWallMat);
      wHi.position.set(depX + side * (shedW / 2), 6.1, shedZ);
      root.add(wHi);
    }
    const depRoof = new THREE.Mesh(registry.getBox(shedW + 1.0, 0.35, shedLen + 1.6), depBlueMat);
    depRoof.position.set(depX, 7.55, shedZ);
    depRoof.castShadow = true;
    root.add(depRoof);
    const depBand = new THREE.Mesh(registry.getBox(shedW + 1.1, 0.34, shedLen + 1.7), depOrangeMat);
    depBand.position.set(depX, 7.15, shedZ);
    root.add(depBand);
  }

  // 5. Overhead Galvanized Truss Signal Gantries + Live 3-Aspect Signals + LAA Electrified Catenary
  const { signalBulbsByTrack, updateSignalOccupancy } = addGantrySignalsAndLaaCatenary(
    root,
    registry,
    layout
  );

  // 6. Iconic Red Facade Sign, Flagpole, Striped Plaza, Jalan Raya Pasar Senen, Traffic & Market Stalls
  addPlazaRoadMarketAndTraffic(root, registry, densityScale, lampLightMaterials);

  // 7. East-side Railway Corridor Concrete Security Wall (separating tracks from East Jakarta kampung)
  const wallMat = registry.getStdMaterial('pse:east-wall', { color: '#cbd5e1', roughness: 0.88 });
  const eastWallX = layout.maxTrackX + 7.2;
  const eastWall = new THREE.Mesh(registry.getBox(0.45, 2.5, 420), wallMat);
  eastWall.position.set(eastWallX, 1.25, 0);
  root.add(eastWall);

  // 8. Surrounding Central Jakarta Skyline (behind Pasar Senen market) & Dense East Kampung
  addDetailedCityAndKampung(root, registry, station, {
    westEdgeX: -158,
    eastEdgeX: eastWallX + 5,
    densityScale,
    nightGlowMaterials,
  });

  // 9. Tropical Indonesian Flora along Jalan Raya sidewalks & Kampung (keeping plaza monument & facade clear!)
  addIndonesianFlora(root, registry, station, {
    westSafeX: -156,
    eastSafeX: eastWallX + 3,
    avenueXs: [ROAD_CENTER_X - 16.4, ROAD_CENTER_X + 16.6],
    maxTrees: options?.maxTrees ?? 64,
    isGambirMedanMerdeka: false,
  });

  // Flanking heritage shade trees at the far South & North edges of Pasar Senen Plaza (Ref #1 left & right!)
  const plazaTrunkMat = registry.getStdMaterial('pse:plaza-tree-trunk', { color: '#5c4635', roughness: 0.92 });
  const plazaLeafMat = registry.getStdMaterial('pse:plaza-tree-leaf', { color: '#245c2f', roughness: 0.84 });
  plazaLeafMat.userData.__foliageSss = true;
  plazaLeafMat.userData.__fresnelRim = true;
  const canopyGeo = registry.getGeometry('pse:plaza-tree-crown', () => new THREE.DodecahedronGeometry(3.4, 1));
  for (const [tx, tz, sc] of [
    [-58, 35, 1.15],
    [-46, 37, 1.05],
    [-45, -13, 1.2],
    [-59, -14, 1.1],
  ] as Array<[number, number, number]>) {
    const trunk = new THREE.Mesh(registry.getCylinder(0.32 * sc, 0.48 * sc, 4.8 * sc, 7), plazaTrunkMat);
    trunk.position.set(tx, 2.4 * sc, tz);
    trunk.castShadow = true;
    root.add(trunk);
    const crown = new THREE.Mesh(canopyGeo, plazaLeafMat);
    crown.position.set(tx, 5.8 * sc, tz);
    crown.scale.set(sc * 1.15, sc * 0.85, sc * 1.15);
    crown.castShadow = true;
    root.add(crown);
  }

  // 9b. GPU Tropical Rain Particle Streaks (activated seamlessly when Weather = Hujan)
  const rainFx = addTropicalRainParticles(root, {
    centerY: PASAR_SENEN_ELEVATION_Y,
    count: Math.round(1200 * Math.max(0.45, densityScale)),
  });
  for (const d of rainFx.disposables) disposableExtras.push(() => d.dispose());

  // 10. Apply vertical surface gradients & PBR lighting calibration
  bakeSceneSurfaceGradientsAndLighting(root);
  const updateShaders = createSceneShaderUpdater(root);

  const setNightFactor = (nightFactor: number) => {
    const clamped = Math.max(0, Math.min(1, nightFactor));
    for (let i = 0; i < nightGlowMaterials.length; i++) {
      nightGlowMaterials[i].emissiveIntensity = 0.14 + clamped * 1.42;
    }
    for (let i = 0; i < lampLightMaterials.length; i++) {
      const m = lampLightMaterials[i];
      if (clamped > 0.3) {
        m.color.setRGB(1.55, 1.42, 0.82);
        m.toneMapped = false;
      } else {
        m.color.set('#e2e8f0');
        m.toneMapped = true;
      }
    }
  };

  // Dedicated camera presets showcasing Pasar Senen's iconic front facade, plaza monument,
  // Pasar Senen market & Jalan Raya, covered platforms, AND yard throat track switches!
  const cameraPresets: Record<
    Exclude<CameraPresetId, 'follow'>,
    { pos: THREE.Vector3; target: THREE.Vector3 }
  > = {
    // Hero 3/4 view capturing Front Heritage Facade + Glass Atrium + Plaza Monument + Jalan Raya + Market + Skybridge
    overview: {
      pos: new THREE.Vector3(-74, 24, 62),
      target: new THREE.Vector3(-18, 4.5, 2),
    },
    // Eye-level railfan view along Pasar Senen platforms looking toward Skybridge & PIDS
    platform: {
      pos: new THREE.Vector3(7.2, 4.0, 52),
      target: new THREE.Vector3(10.5, 3.6, -34),
    },
    // Iconic Ref #4 trackside view of South Yard Throat Turnouts (percabangan rel) & Signal Gantry!
    signal: {
      pos: new THREE.Vector3(8.5, 8.8, 174),
      target: new THREE.Vector3(15.5, 2.8, 72),
    },
    // Sweeping Masterplan Bird's-Eye View (Refs #2 & #5: Both Yard Throats + Station + Plaza + Jalan Raya + Market!)
    aerial: {
      pos: new THREE.Vector3(-88, 78, 108),
      target: new THREE.Vector3(-22, 2.0, -4),
    },
  };

  return {
    root,
    trackSlots: layout.trackSlots,
    depotTrackX: layout.depotTrackX,
    trackSpanWidth: layout.maxTrackX - layout.minTrackX + 12,
    platformLengthM,
    trackElevationY: PASAR_SENEN_ELEVATION_Y,
    isElectrified: true,
    signalBulbsByTrack,
    nightGlowMaterials,
    lampLightMaterials,
    updateSignalOccupancy,
    setNightFactor,
    updateScheduleBoards,
    updateShaders,
    cameraPresets,
    sampleTrackX: (trackIndex: number, worldZ: number, isDepotSiding = false) =>
      samplePasarSenenTrackX(layout, trackIndex, worldZ, isDepotSiding),
    disposeExtras: () => {
      for (const fn of disposableExtras) fn();
    },
  };
}
