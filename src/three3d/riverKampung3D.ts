import { turnTowards, type PartCopy } from './modelParts3D';
import {
  countTerraces,
  FIRST_TERRACE_Y,
  getValleyHeight,
  RIVER_BED_HALF_M,
  riverAt,
  TERRACE_DEPTH_M,
  TERRACE_RISE_M,
  type RiverPoint,
  type RiverSide,
  type ValleyPaint,
} from './riverValley3D';
import { createSeededRandom } from './seededRandom';

/** Painted houses on the terraces of the river, with stairs, railings and the green in between. */

/** Widths of the houses in `scripts/blender/stations/malang_kampung.py`, with room to the next one. */
const HOUSES = [
  { part: 'House1', width: 6.8 },
  { part: 'House2', width: 6.4 },
  { part: 'House3', width: 6.9 },
  { part: 'House4', width: 4.9 },
  { part: 'House5', width: 7.1 },
  { part: 'House6', width: 5.8 },
] as const;
const HOUSE_RADIUS_M = 4.6;
/** From the front edge of a terrace to the middle of its houses; the alley runs along the edge. */
const HOUSE_SETBACK_M = 5.0;
const STAIRS_WIDTH_M = 2.8;
const STAIRS_EVERY_M = 31;

const MURAL_WALLS = ['#e8503f', '#f28c28', '#f6cd3a', '#58b368', '#2f8fd8', '#7f5bbd', '#ea6fa3', '#35b6b4', '#f2ede0', '#a4cf4b'];
const MURAL_ROOFS = ['#2c74c4', '#c8402f', '#2f9d5c', '#e27aa8', '#7a4fae', '#e9a02a', '#2aa7a4', '#d65a32'];
const PLAIN_WALLS = ['#e9e0cd', '#dcd0b8', '#e6e3da', '#cfd4d0', '#e4cfae', '#d6c3a6'];
const PLAIN_ROOFS = ['#a04a2c', '#8c3f27', '#b05a38', '#86503a', '#8f8f8a'];
const BLUE_WALLS = ['#2d6fc0', '#3f8bdc', '#5aa3e6', '#2a5fa8', '#7ab8ea'];
const BLUE_ROOFS = ['#1f56a0', '#2b6cba', '#3a7fc9'];

export interface RiverKampungOptions {
  paint: ValleyPaint;
  /** Middle of the bridges and paths that stay clear, as [distance along the river, half width]. */
  gaps: ReadonlyArray<readonly [number, number]>;
  /** Ground above the rim that is free for a circle of this radius. */
  isFree: (x: number, z: number, radius: number) => boolean;
  /** Share of the plants: 1 is normal. */
  density: number;
}

export type RiverKampung = Record<string, PartCopy[]>;

export function planRiverKampung(river: readonly RiverPoint[], { paint, gaps, isFree, density }: RiverKampungOptions): RiverKampung {
  const random = createSeededRandom(1914);
  const copies: RiverKampung = {};
  const add = (part: string, copy: PartCopy) => (copies[part] ??= []).push(copy);
  const pick = <T,>(items: readonly T[]) => items[Math.floor(random() * items.length)];
  const end = river[river.length - 1].s;
  const isInGap = (s: number, radius: number) => gaps.some(([middle, half]) => Math.abs(s - middle) < half + radius);

  const placeAt = (s: number, side: RiverSide, d: number, y: number): PartCopy => {
    const point = riverAt(river, s);
    return {
      x: point.x + point.sideX * d * side,
      y,
      z: point.z + point.sideZ * d * side,
      turn: turnTowards(-point.sideX * side, -point.sideZ * side),
    };
  };

  /** Walks along a line beside the river; `visit` returns how much room it used, or how far to skip. */
  const walk = (side: RiverSide, distanceAt: (point: RiverPoint) => number, visit: (s: number, room: (width: number) => number) => number) => {
    let s = 0;
    while (s < end) {
      const [a, b] = [riverAt(river, s), riverAt(river, Math.min(end, s + 1))];
      const step = (point: RiverPoint) => {
        const d = distanceAt(point) * side;
        return [point.x + point.sideX * d, point.z + point.sideZ * d];
      };
      const [[ax, az], [bx, bz]] = [step(a), step(b)];
      // Metres along the river for one metre along this line: the line is longer outside a bend
      const ratio = 1 / Math.max(0.35, Math.hypot(bx - ax, bz - az));
      s += Math.max(0.5, visit(s, (width) => width * ratio));
    }
  };

  const placed: Array<{ x: number; y: number; z: number; width: number }> = [];
  /** Adds a house unless it would stand in another one, as can happen inside a bend. */
  const addHouse = (s: number, side: RiverSide, d: number, y: number, house: (typeof HOUSES)[number]): boolean => {
    const spot = placeAt(s, side, d, y);
    const { width } = house;
    if (placed.some((other) => other.y === y && Math.hypot(other.x - spot.x, other.z - spot.z) < (width + other.width) * 0.46)) return false;
    placed.push({ x: spot.x, y, z: spot.z, width });
    const isBlue = paint(s) === 'blue';
    const wall = pick(isBlue ? BLUE_WALLS : MURAL_WALLS);
    let trim = pick(isBlue ? BLUE_WALLS : MURAL_WALLS);
    if (trim === wall) trim = '#f7f4ea';
    add(house.part, { ...spot, tints: { PaintWall: wall, PaintTrim: trim, PaintRoof: pick(isBlue ? BLUE_ROOFS : MURAL_ROOFS) } });
    return true;
  };

  for (const side of [-1, 1] as const) {
    for (let k = 0; k < 3; k++) {
      const inner = RIVER_BED_HALF_M + k * TERRACE_DEPTH_M;
      const y = FIRST_TERRACE_Y + k * TERRACE_RISE_M;
      let sinceStairs = STAIRS_EVERY_M * (0.3 + 0.2 * k);
      walk(side, () => inner + HOUSE_SETBACK_M, (s, room) => {
        const house = pick(HOUSES);
        const terraces = (at: number) => countTerraces(riverAt(river, at).halfWidth);
        const takes = room(house.width);
        const middle = s + takes / 2;
        const isBuilt = [s, middle, s + takes].every((at) => paint(at) !== null && terraces(at) > k);
        if (!isBuilt || isInGap(middle, takes / 2)) return 1;
        if (sinceStairs >= STAIRS_EVERY_M && terraces(middle) > k + 1) {
          sinceStairs = 0;
          const width = room(STAIRS_WIDTH_M);
          add('Stairs', placeAt(s + width / 2, side, inner + TERRACE_DEPTH_M / 2, y));
          return width;
        }
        if (!addHouse(middle, side, inner + HOUSE_SETBACK_M, y, house)) return 1;
        sinceStairs += house.width;
        return takes;
      });
    }
    // Two rows on the level ground above
    for (const row of [0, 1]) {
      const beyond = 6 + row * 9.5;
      walk(side, ({ halfWidth }) => halfWidth + beyond, (s, room) => {
        const house = pick(HOUSES);
        const takes = room(house.width);
        const middle = s + takes / 2;
        if (paint(middle) === null || isInGap(middle, takes / 2)) return 1;
        const d = riverAt(river, middle).halfWidth + beyond;
        const { x, z } = placeAt(middle, side, d, 0);
        if (!isFree(x, z, HOUSE_RADIUS_M)) return 1;
        return addHouse(middle, side, d, 0, house) ? takes : 1;
      });
    }
    // Railing along the water and umbrellas above the lowest alley
    walk(side, () => RIVER_BED_HALF_M, (s, room) => {
      const middle = s + room(1.5);
      if (paint(middle) !== 'murals' || isInGap(middle, 1.5)) return room(1);
      add('Railing', placeAt(middle, side, RIVER_BED_HALF_M + 0.25, FIRST_TERRACE_Y));
      return room(3.02);
    });
    walk(side, () => RIVER_BED_HALF_M, (s, room) => {
      const middle = s + room(3.8);
      if (paint(middle) !== 'murals' || isInGap(middle, 4) || random() < 0.45) return room(4);
      add('Umbrellas', placeAt(middle, side, RIVER_BED_HALF_M + 0.85, FIRST_TERRACE_Y));
      return room(7.8);
    });
    for (let s = 4; s < end - 4; s += 3.2 / density) {
      const point = riverAt(river, s);
      if (paint(s) !== null) continue;
      const d = RIVER_BED_HALF_M + random() * (point.halfWidth - RIVER_BED_HALF_M);
      const y = getValleyHeight(d, point.halfWidth, false);
      const spot = placeAt(s, side, d, y);
      if (y > -4 && !isFree(spot.x, spot.z, 1.2)) continue;
      add('Bush', { ...spot, turn: random() * 6.28, scale: 0.8 + random() * 0.9 });
    }
    for (let s = 6; s < end - 6; s += 9 / density) {
      const { halfWidth } = riverAt(river, s);
      const isLived = paint(s) !== null;
      const d = isLived ? halfWidth + 1.4 : RIVER_BED_HALF_M + 3 + random() * (halfWidth - RIVER_BED_HALF_M + 4);
      const spot = placeAt(s, side, d, getValleyHeight(d, halfWidth, isLived));
      if (isInGap(s, 4) || random() < 0.25 || !isFree(spot.x, spot.z, 2.2)) continue;
      add('Tree', { ...spot, turn: random() * 6.28, scale: 0.75 + random() * 0.6 });
    }
  }
  for (let s = 3; s < end - 3; s += 5.5 / density) {
    const side = random() < 0.5 ? -1 : 1;
    add('Rocks', { ...placeAt(s, side, 3.5 + random() * 6, -16.7), turn: random() * 6.28, scale: 0.6 + random() * 0.8 });
  }
  return copies;
}

/** Houses in ordinary colours along the streets behind the kampung, and trees on the open ground. */
export function planNeighbourhood(
  roads: ReadonlyArray<readonly (readonly [number, number])[]>,
  area: { x: number; fromZ: number; toZ: number; reachM: number },
  isFree: RiverKampungOptions['isFree'],
  density: number
): RiverKampung {
  const random = createSeededRandom(1879);
  const copies: RiverKampung = {};
  const add = (part: string, copy: PartCopy) => (copies[part] ??= []).push(copy);
  const pick = <T,>(items: readonly T[]) => items[Math.floor(random() * items.length)];
  const taken: Array<readonly [number, number]> = [];
  const isInside = (x: number, z: number) => Math.abs(x - area.x) < area.reachM && z > area.fromZ && z < area.toZ;
  const isUntaken = (x: number, z: number, radius: number) => taken.every(([a, b]) => Math.hypot(a - x, b - z) > radius);
  for (const road of roads) {
    for (let i = 0; i + 1 < road.length; i++) {
      const [[ax, az], [bx, bz]] = [road[i], road[i + 1]];
      const length = Math.hypot(bx - ax, bz - az);
      const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
      for (let s = 3.6; s < length; s += 7.4) {
        for (const side of [-1, 1]) {
          const [x, z] = [ax + dx * s - dz * side * 10.5, az + dz * s + dx * side * 10.5];
          if (random() > 0.8 * density || !isInside(x, z) || !isUntaken(x, z, 7) || !isFree(x, z, 4.8)) continue;
          taken.push([x, z]);
          const wall = pick(PLAIN_WALLS);
          add(pick(HOUSES).part, {
            x,
            z,
            turn: turnTowards(dz * side, -dx * side),
            tints: { PaintWall: wall, PaintTrim: pick(['#f7f4ea', '#8a6a4a', '#6d8a78']), PaintRoof: pick(PLAIN_ROOFS) },
          });
        }
      }
    }
  }
  for (let i = 0; i < 260 * density; i++) {
    const x = area.x + (random() * 2 - 1) * area.reachM * 1.25;
    const z = area.fromZ + random() * (area.toZ + 30 - area.fromZ);
    if (!isUntaken(x, z, 7) || !isFree(x, z, 2.4)) continue;
    add('Tree', { x, z, turn: random() * 6.28, scale: 0.85 + random() * 0.8 });
  }
  return copies;
}
