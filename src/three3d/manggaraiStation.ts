import * as THREE from 'three';
import { rectOpening } from './slabWithOpenings';
import type { StationDeck, StationTrackPlan } from './stationPlans';
import type { YardThroat } from './yardThroat3D';

/** Track bed of the elevated Bogor line. The concourse and the hall floor lie between both levels. */
export const MANGGARAI_UPPER_DECK_Y = 12.6;

/** Same arrangement as the 2D plan: every island lies between the two tracks it serves. */
const GROUND_TRACK_XS = [0, 10, 14.5, 24.5, 29, 39];
/** The elevated tracks lie right above the four westernmost ground tracks, as in OpenStreetMap. */
const UPPER_TRACK_XS = GROUND_TRACK_XS.slice(2);
const ISLAND_WIDTH_M = 5.4;

/** Tracks 1-6 at ground level and 7-10 on the elevated deck, as in the 2D layout. */
export function computeManggaraiTracks(trackCount: number): StationTrackPlan {
  const slots: StationTrackPlan['slots'] = [];
  const platforms: StationTrackPlan['platforms'] = [{ x: -5.4, width: 6.4, isSide: true, tracks: [1] }];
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
  const outer = Math.max(...slots.map((slot) => slot.x), ...platforms.map((platform) => platform.x));
  return { slots, platforms, outerX: outer + 3 };
}

/** Escalators from the concourse come up through the deck, where the model has its flights. */
const ESCALATOR_XS = [19.5, 34];

export const MANGGARAI_DECK: StationDeck = {
  openings: ESCALATOR_XS.flatMap((x) => [rectOpening(x - 1.05, x + 1.05, -14.4, -5.4), rectOpening(x - 1.05, x + 1.05, 5.4, 14.4)]),
  girderXs: [12.9, 16.1, 22.9, 26.75, 30.6, 37.4, 40.6],
  buildingHalfLengthM: 57,
};

/** Where stairs and escalators stand on the platforms of each level. */
export const MANGGARAI_STAIR_ZONES: ReadonlyMap<number, ReadonlyArray<readonly [number, number]>> = new Map([
  [0, [[-33.5, -19.5], [19.5, 33.5]]],
  [MANGGARAI_UPPER_DECK_Y, [[-17, -4.8], [4.8, 17]]],
]);

/** The loops run into the four ground lines and the two elevated ones; the depot joins the last line. */
export const MANGGARAI_THROAT: YardThroat = {
  joins: [
    { track: 1, into: 2 },
    { track: 4, into: 3 },
    { track: 6, shiftToX: 33.5 },
    { track: 0, into: 6 },
    { track: 7, into: 8 },
    { track: 10, into: 9 },
  ],
  crossovers: [[2, 3], [4, 5], [8, 9]],
};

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
    platform: { pos: at(21.5, 16.8, 34.5), target: at(18.9, 15.7, 21.5) },
    signal: { pos: at(66, 27, 196), target: at(24, 7, 108) },
    aerial: { pos: at(-58, 84, 122), target: at(18, 8, 6) },
  };
}
