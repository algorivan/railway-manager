import type { PartCopy } from './modelParts3D';
import { createSeededRandom } from './seededRandom';

/** Rows of small stalls beside the line: they sell towards the street and turn their back to the rails. */

/** Stalls of `scripts/blender/stations/malang_stalls.py`; the coffee booths come most often. */
const STALLS = ['CoffeeStall', 'MeatballStall', 'FruitStall', 'PhoneStall', 'CoffeeStall', 'RiceStall', 'ThriftStall'];
const CLOTHS = ['#c8452f', '#2f6db5', '#e6a52c', '#3a8f55', '#d9d2c0', '#7a4c9e', '#e2782c'];
/** Middle of the outermost track to the middle of a stall and to the wall between them. */
const STALL_FROM_TRACK_M = 9.3;
const FENCE_FROM_TRACK_M = 4.9;
const STALL_STEP_M = 6;
const FENCE_STEP_M = 3;

export interface StallRow {
  /** Side of the line on the X axis. */
  side: -1 | 1;
  fromZ: number;
  toZ: number;
}

export function planTracksideStalls(
  rows: readonly StallRow[],
  /** Middle of the outermost track on a side at Z. */
  outerTrackX: (side: -1 | 1, z: number) => number,
  isFree: (x: number, z: number, radius: number) => boolean,
  /** Below 1, stalls are left out. */
  density: number
): Record<string, PartCopy[]> {
  const random = createSeededRandom(77);
  const copies: Record<string, PartCopy[]> = {};
  const add = (part: string, copy: PartCopy) => (copies[part] ??= []).push(copy);
  let count = 0;
  for (const { side, fromZ, toZ } of rows) {
    const turnAt = (z: number) => {
      const slope = (outerTrackX(side, z + 1) - outerTrackX(side, z - 1)) / 2;
      return (side * Math.PI) / 2 - Math.atan(slope);
    };
    for (let z = fromZ + STALL_STEP_M / 2; z + STALL_STEP_M / 2 <= toZ; z += STALL_STEP_M) {
      const x = outerTrackX(side, z) + side * STALL_FROM_TRACK_M;
      const [gap, kind, cloth] = [random(), STALLS[count % STALLS.length], CLOTHS[(count * 3) % CLOTHS.length]];
      if (!isFree(x, z, 3.2) || gap < 0.1 || (density < 0.8 && Math.round(z / STALL_STEP_M) % 2 === 0)) continue;
      count += 1;
      add(kind, { x, z, turn: turnAt(z), tints: { PaintCloth: cloth } });
    }
    for (let z = fromZ + FENCE_STEP_M / 2; z + FENCE_STEP_M / 2 <= toZ; z += FENCE_STEP_M) {
      const x = outerTrackX(side, z) + side * FENCE_FROM_TRACK_M;
      if (isFree(x, z, 0.5)) add('Fence', { x, z, turn: turnAt(z) });
    }
  }
  return copies;
}
