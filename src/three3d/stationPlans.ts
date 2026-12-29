import * as THREE from 'three';
import type { OverTrackHall } from './overTrackHall3D';
import type { DepotYard } from './depotYard3D';
import type { PlatformTunnel } from './platformTunnel3D';
import type { RiverOutskirts } from './riverOutskirts3D';
import type { Skybridge } from './skybridge3D';
import type { Opening } from './slabWithOpenings';
import type { YardThroat } from './yardThroat3D';
import type { CanopyStyle } from './platformCanopies3D';
import {
  MANGGARAI_CANOPY_SPANS,
  MANGGARAI_DECK,
  MANGGARAI_STAIR_ZONES,
  MANGGARAI_THROAT,
  MANGGARAI_PLAZA,
  MANGGARAI_PREVIEW_TRACK,
  computeManggaraiTracks,
  getManggaraiCameraPresets,
} from './manggaraiStation';
import type { CameraPresetId, TrackLayoutSlot } from './types';
import { computeYogyakartaTracks } from './yogyakartaStation';

export interface StationPlatform3D {
  x: number;
  width: number;
  isSide: boolean;
  /** Track side of a side platform on the X axis. */
  edge?: -1 | 1;
  tracks: number[];
  /** Height of the ground below the platform in meters; missing for ground level. */
  elevationY?: number;
}

export interface StationTrackPlan {
  slots: TrackLayoutSlot[];
  platforms: StationPlatform3D[];
  /** Outer edge of the last track or platform. */
  outerX: number;
}

export interface StationPlaza {
  x: number;
  z: number;
  width: number;
  depth: number;
  trees: Array<{ x: number; z: number }>;
}

export type StationCameraPresets = Partial<
  Record<Exclude<CameraPresetId, 'follow'>, { pos: THREE.Vector3; target: THREE.Vector3 }>
>;

/** Building on the far side of the tracks: the node `FarSide` of the station model. */
interface FarSideBuilding {
  depthM: number;
  /** `platforms`: right behind the last platform. `yard`: behind the depot and freight sidings. */
  behind: 'platforms' | 'yard';
  /** Never closer to the first track than this, so that it meets its real street. */
  minX: number;
}

/** Elevated deck above other tracks of the station. */
export interface StationDeck {
  /** Holes for escalators, in the deck and in its platforms. */
  openings: readonly Opening[];
  /** Beams below the deck, clear of the holes. */
  girderXs: readonly number[];
  /** Half length of the building, whose own columns carry the deck. */
  buildingHalfLengthM: number;
}

/** What a through station with a dedicated model arranges differently from an ordinary one. */
export interface StationPlan {
  model: string;
  computeTracks?: (trackCount: number) => StationTrackPlan;
  canopy: CanopyStyle;
  /** Z ranges with platform canopies, where a hall covers the rest. */
  canopySpans?: ReadonlyArray<readonly [number, number]>;
  /** Z range where the station model has its own roof over platform 1. */
  platformOneHall?: readonly [number, number];
  /** Hall of the station model that spans the tracks. */
  overTrackHall?: OverTrackHall;
  /** Bridge to the building on the far side, from a model of its own. */
  skybridge?: Skybridge;
  /** Pedestrian tunnel to every platform, from a model of its own. */
  tunnel?: PlatformTunnel;
  /** Sheds and turntable of its own, from another model. */
  depotYard?: DepotYard;
  /** Square or junction in front, in scene coordinates, with the trees around it. */
  square?: { model: string; trees: ReadonlyArray<{ x: number; z: number }> };
  deck?: StationDeck;
  /** Z ranges of stairs and escalators on the platforms, by height of the track bed. */
  stairZones?: ReadonlyMap<number, ReadonlyArray<readonly [number, number]>>;
  /** Longer line on the +Z side, with a river, bridges and a kampung. */
  outskirts?: RiverOutskirts;
  /** Curves and switches beyond the platforms. Without it all tracks run on side by side. */
  throat?: YardThroat;
  /** False where the station has its own way across the tracks. */
  hasFootbridge: boolean;
  farSide?: FarSideBuilding;
  plazas: StationPlaza[];
  cameraPresets: () => StationCameraPresets;
  /** Track of the pass-by preview. */
  previewTrack?: number;
}

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const treesAt = (x: number, zs: readonly number[]) => zs.map((z) => ({ x, z }));

const STATION_PLANS: Readonly<Record<string, StationPlan>> = {
  MRI: {
    model: 'manggarai',
    computeTracks: computeManggaraiTracks,
    canopy: 'flat',
    canopySpans: MANGGARAI_CANOPY_SPANS,
    deck: MANGGARAI_DECK,
    stairZones: MANGGARAI_STAIR_ZONES,
    throat: MANGGARAI_THROAT,
    hasFootbridge: false,
    plazas: [MANGGARAI_PLAZA],
    cameraPresets: getManggaraiCameraPresets,
    previewTrack: MANGGARAI_PREVIEW_TRACK,
  },
  BD: {
    model: 'bandung',
    canopy: 'concrete',
    hasFootbridge: true,
    farSide: { depthM: 38, behind: 'yard', minX: 66 },
    plazas: [{ x: -24, z: -27, width: 11, depth: 196, trees: treesAt(-28, [-104, -84, -64, 50, 64]) }],
    cameraPresets: () => ({
      overview: { pos: at(-63, 11, -26), target: at(-22, 5.5, 5) },
      platform: { pos: at(-6.6, 3.9, 41.4), target: at(-2.6, 2.7, 28.4) },
    }),
  },
  ML: {
    model: 'malang',
    canopy: 'gableSteel',
    canopySpans: [[-104, 58.5], [80.5, 104]],
    hasFootbridge: false,
    skybridge: { model: 'malang_bridge', z: 76.5, reachM: 1.4 },
    tunnel: { model: 'malang_tunnel', z: 11.1 },
    depotYard: { model: 'malang_depot' },
    square: {
      model: 'malang_square',
      trees: [
        ...treesAt(-72, [-78, -92, -108, -124, -140, -156, -172, -190]),
        ...treesAt(-56, [-104, -121, -141, -158, -176]),
        ...[-92, -108, -124, -140, -156].map((x) => ({ x, z: -54.6 + (x + 82) * 0.257 })),
        { x: -57, z: -48.9 },
      ],
    },
    // The line south of Malang has one track: all others join it
    throat: {
      joins: [{ track: 1, into: 2 }, { track: 3, into: 2 }, { track: 4, into: 3 }, { track: 5, into: 4 }, { track: 6, into: 5 }, { track: 0, into: 3 }],
      crossovers: [],
      ends: [1],
    },
    outskirts: {
      models: { kampung: 'malang_kampung', bridges: 'malang_river', stalls: 'malang_stalls' },
      tracksToZ: 570,
      trainsToZ: 470,
      groundToZ: 600,
      roadBridge: { x: -119, z: 186.5, towards: [18.6, -37] },
      glassBridge: { x: -55.5, z: 261.6 },
      blueKampungM: 70,
      stalls: [
        { side: -1, fromZ: -252, toZ: -136 },
        { side: -1, fromZ: 136, toZ: 286 },
        { side: 1, fromZ: 252, toZ: 288 },
        { side: -1, fromZ: 366, toZ: 416 },
        { side: 1, fromZ: 366, toZ: 416 },
        { side: -1, fromZ: 450, toZ: 510 },
      ],
    },
    farSide: { depthM: 31, behind: 'yard', minX: 58 },
    plazas: [
      { x: -28, z: -55, width: 16, depth: 100, trees: treesAt(-34, [-100, -88, -20, -8]) },
      { x: 111, z: 65, width: 34, depth: 92, trees: treesAt(124, [66, 84, 102]) },
    ],
    cameraPresets: () => ({
      overview: { pos: at(142, 11, 20), target: at(80, 7, 56) },
      platform: { pos: at(2.25, 4.5, 43), target: at(2.7, 4.4, 70) },
      signal: { pos: at(-66, 12, -30), target: at(-16, 5, -58) },
      aerial: { pos: at(-92, 25, 292), target: at(-2, -4, 309) },
    }),
  },
  YK: {
    model: 'yogyakarta',
    computeTracks: computeYogyakartaTracks,
    canopy: 'vault',
    hasFootbridge: false,
    plazas: [
      { x: 30.8, z: 97, width: 18.2, depth: 66, trees: [] },
      { x: -34, z: 6, width: 10, depth: 150, trees: treesAt(-36, [-60, -44, -28, 48, 64]) },
    ],
    cameraPresets: () => ({
      overview: { pos: at(38, 13, 118), target: at(30, 5, 64) },
      platform: { pos: at(11, 4.1, 45.2), target: at(12.4, 3.0, 32.2) },
      signal: { pos: at(-66, 22, 66), target: at(-16, 4, 14) },
      aerial: { pos: at(92, 74, 138), target: at(28, 3, 16) },
    }),
    previewTrack: 3,
  },
  SLO: {
    model: 'solo_balapan',
    canopy: 'gableWhite',
    hasFootbridge: true,
    plazas: [{ x: -34, z: -8, width: 16, depth: 84, trees: treesAt(-39, [-24, -12, 24]) }],
    cameraPresets: () => ({
      overview: { pos: at(-66, 17, 42), target: at(-22, 5, -2) },
      platform: { pos: at(-6.6, 3.9, 42.2), target: at(-2.6, 2.7, 29.2) },
    }),
  },
  SMT: {
    model: 'semarang_tawang',
    canopy: 'gableTile',
    hasFootbridge: false,
    plazas: [{ x: -39, z: -2, width: 15, depth: 176, trees: treesAt(-43, [-76, -58, -40, 44, 62, 78]) }],
    cameraPresets: () => ({
      overview: { pos: at(-82, 17, 44), target: at(-28, 7, 8) },
      platform: { pos: at(-6.6, 3.9, 39.2), target: at(-2.6, 2.7, 26.2) },
    }),
  },
  SGU: {
    model: 'surabaya_gubeng',
    canopy: 'gableSteel',
    hasFootbridge: true,
    farSide: { depthM: 14, behind: 'platforms', minX: 0 },
    plazas: [{ x: -56, z: 14, width: 20, depth: 106, trees: treesAt(-61, [-28, -14, 48, 60]) }],
    cameraPresets: () => ({
      overview: { pos: at(-94, 16, 48), target: at(-46, 6, 14) },
      platform: { pos: at(-6.6, 3.9, 43.5), target: at(-2.6, 2.7, 30.5) },
    }),
  },
  SBI: {
    model: 'surabaya_pasarturi',
    canopy: 'gableSteel',
    platformOneHall: [-80, 71],
    hasFootbridge: false,
    plazas: [{ x: -55, z: -2, width: 46, depth: 118, trees: treesAt(-72, [-48, -36, 16, 28, 40, 52]) }],
    cameraPresets: () => ({
      overview: { pos: at(-92, 15, 34), target: at(-28, 6, -8) },
      platform: { pos: at(-6.6, 3.9, 41.6), target: at(-2.6, 2.9, 28.6) },
    }),
  },
  JNG: {
    model: 'jatinegara',
    canopy: 'flat',
    canopySpans: [[-122, -39], [39, 122]],
    overTrackHall: { halfLengthM: 34, undersideY: 7.5 },
    hasFootbridge: false,
    plazas: [{ x: -29, z: -4, width: 18, depth: 90, trees: treesAt(-35, [-38, -28, 26, 36]) }],
    cameraPresets: () => ({
      overview: { pos: at(-66, 21, 30), target: at(-8, 9, 0) },
      platform: { pos: at(-6.6, 3.9, 43.5), target: at(-2.6, 3.4, 30.5) },
    }),
  },
  BOO: {
    model: 'bogor',
    canopy: 'gableSteel',
    platformOneHall: [-44, 44],
    hasFootbridge: false,
    plazas: [{ x: -36, z: 0, width: 28, depth: 104, trees: treesAt(-46, [-44, -32, -20, 20, 32, 44]) }],
    cameraPresets: () => ({
      overview: { pos: at(-72, 12, 30), target: at(-16, 5.5, 0) },
      platform: { pos: at(-6.6, 3.9, 40), target: at(-2.6, 3.0, 27) },
    }),
  },
  SI: {
    model: 'sukabumi',
    canopy: 'gableWhite',
    hasFootbridge: true,
    plazas: [{ x: -30, z: 0, width: 18, depth: 78, trees: treesAt(-36, [-32, -20, 22, 34]) }],
    cameraPresets: () => ({
      overview: { pos: at(-58, 9, 28), target: at(-15, 4, 0) },
      platform: { pos: at(-6.6, 3.9, 42.2), target: at(-2.6, 2.7, 29.2) },
    }),
  },
  CLP: {
    model: 'cilacap',
    canopy: 'gableWhite',
    platformOneHall: [-40, 44],
    hasFootbridge: false,
    plazas: [{ x: -34, z: -2, width: 28, depth: 96, trees: treesAt(-44, [-42, -30, 26, 38]) }],
    cameraPresets: () => ({
      overview: { pos: at(-74, 12, 36), target: at(-16, 7, -4) },
      platform: { pos: at(-6.6, 3.9, 40), target: at(-2.6, 3.0, 27) },
    }),
  },
  TNG: {
    model: 'tangerang',
    canopy: 'gableSteel',
    hasFootbridge: true,
    plazas: [{ x: -32, z: 0, width: 20, depth: 72, trees: treesAt(-39, [-31, 6, 31]) }],
    cameraPresets: () => ({
      overview: { pos: at(-60, 10, 36), target: at(-16, 4, 0) },
      platform: { pos: at(-6.6, 3.9, 43.5), target: at(-2.6, 2.7, 30.5) },
    }),
  },
};

export function getStationPlan(stationId: string): StationPlan | null {
  return STATION_PLANS[stationId] ?? null;
}

/** Models that a station needs beside its main one. */
export function getExtraModels(plan: StationPlan | null | undefined): string[] {
  const parts = [plan?.skybridge, plan?.tunnel, plan?.depotYard, plan?.square].flatMap((part) => (part ? [part.model] : []));
  return [...parts, ...Object.values(plan?.outskirts?.models ?? {})];
}
