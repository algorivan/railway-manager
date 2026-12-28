import * as THREE from 'three';
import type { CanopyStyle } from './platformCanopies3D';
import {
  MANGGARAI_CANOPY_SPANS,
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

/** What a through station with a dedicated model arranges differently from an ordinary one. */
export interface StationPlan {
  model: string;
  computeTracks?: (trackCount: number) => StationTrackPlan;
  canopy: CanopyStyle;
  /** Z ranges with platform canopies, where a hall covers the rest. */
  canopySpans?: ReadonlyArray<readonly [number, number]>;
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
};

export function getStationPlan(stationId: string): StationPlan | null {
  return STATION_PLANS[stationId] ?? null;
}
