import * as THREE from 'three';
import type { TrackLayoutSlot } from './types';

/** Track bed of the elevated Bogor line. The concourse and the hall floor lie between both levels. */
export const MANGGARAI_UPPER_DECK_Y = 12.6;

/** Same arrangement as the 2D plan: every island lies between the two tracks it serves. */
const GROUND_TRACK_XS = [0, 10, 14.5, 24.5, 29, 39];
const UPPER_TRACK_XS = [48, 58, 62.5, 72.5];
const ISLAND_WIDTH_M = 5.4;

interface ManggaraiPlatform {
  x: number;
  width: number;
  isSide: boolean;
  tracks: number[];
  elevationY?: number;
}

/** Tracks 1-6 at ground level and 7-10 on the elevated deck, as in the 2D layout. */
export function computeManggaraiTracks(trackCount: number): {
  slots: TrackLayoutSlot[];
  platforms: ManggaraiPlatform[];
  outerX: number;
} {
  const slots: TrackLayoutSlot[] = [];
  const platforms: ManggaraiPlatform[] = [{ x: -5.4, width: 6.4, isSide: true, tracks: [1] }];
  const addLevel = (xs: readonly number[], firstTrack: number, elevationY?: number) => {
    xs.forEach((x, i) => {
      const trackNo = firstTrack + i;
      if (trackNo > trackCount) return;
      slots.push({
        trackIndex: trackNo,
        x,
        isDepotSiding: false,
        isFreightSiding: false,
        ...(elevationY ? { elevationY } : {}),
      });
      if (i % 2 === 0) {
        platforms.push({
          x: x + 5,
          width: ISLAND_WIDTH_M,
          isSide: false,
          tracks: trackNo < trackCount ? [trackNo, trackNo + 1] : [trackNo],
          ...(elevationY ? { elevationY } : {}),
        });
      }
    });
  };
  addLevel(GROUND_TRACK_XS, 1);
  addLevel(UPPER_TRACK_XS, GROUND_TRACK_XS.length + 1, MANGGARAI_UPPER_DECK_Y);
  const outer = Math.max(slots[slots.length - 1].x, platforms[platforms.length - 1].x);
  return { slots, platforms, outerX: outer + 3 };
}

/** The pass-by preview runs over the elevated deck, in front of the platform camera. */
export const MANGGARAI_PREVIEW_TRACK = 8;

/** The concourse and the big roof cover the middle; canopies follow on both sides of it. */
export const MANGGARAI_CANOPY_SPANS: ReadonlyArray<readonly [number, number]> = [
  [-122, -60],
  [60, 122],
];

/** Forecourt on the street side, in front of the building of 1918. */
export const MANGGARAI_PLAZA = {
  x: -28,
  z: 0,
  width: 28,
  depth: 150,
  trees: [-68, -56, 14, 66].map((z) => ({ x: -36, z })),
};

export function getManggaraiCameraPresets() {
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  return {
    overview: { pos: at(-82, 26, -46), target: at(4, 9, 6) },
    platform: { pos: at(55, 16.8, 34.5), target: at(52.4, 15.7, 21.5) },
    signal: { pos: at(96, 30, 168), target: at(40, 10, 40) },
    aerial: { pos: at(-58, 84, 122), target: at(30, 8, 6) },
  };
}
