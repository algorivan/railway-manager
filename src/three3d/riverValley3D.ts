import * as THREE from 'three';
import type { AssetRegistry3D } from './assetRegistry';
import { createSoilMaps } from './groundSoil3D';
import { createHeritageWallPbrMaps } from './proceduralNoise';
import { createTropicalWaterShaderMaterial } from './shaders3D';
import type { Opening } from './slabWithOpenings';
import { GeometryBatch, UNIT_M } from './stationSurroundings3D';

/**
 * Valley of a river below the ground of the station: a stony bed, walls and terraces for houses
 * where people live, and green slopes elsewhere. The course comes from the surroundings file.
 */
export interface RiverPoint {
  x: number;
  z: number;
  halfWidth: number;
  /** Unit vector to the station's side of the river. */
  sideX: number;
  sideZ: number;
  /** Distance along the river. */
  s: number;
}

/** Side of the river: 1 towards the station, -1 away from it. */
export type RiverSide = -1 | 1;

export const RIVER_BED_HALF_M = 10.5;
export const TERRACE_DEPTH_M = 8.4;
export const TERRACE_RISE_M = 3.2;
export const FIRST_TERRACE_Y = -13.2;
export const VALLEY_BOTTOM_Y = -17;
const BANK_Y = -15.9;
export const WATER_Y = -16.5;
const WATER_HALF_M = 7.9;
const MAX_TERRACES = 3;
/** Bed from the middle to the foot of the wall: [distance from the middle, height]. */
const BED: ReadonlyArray<readonly [number, number]> = [[0, -17.2], [6.4, -17.0], [RIVER_BED_HALF_M - 0.3, BANK_Y]];

export function readRiver(values: readonly number[]): RiverPoint[] {
  const raw: Array<{ x: number; z: number; halfWidth: number }> = [];
  for (let i = 0; i + 2 < values.length; i += 3) {
    raw.push({ x: values[i] * UNIT_M, z: values[i + 1] * UNIT_M, halfWidth: values[i + 2] * UNIT_M });
  }
  let s = 0;
  return raw.map((point, i) => {
    const before = raw[Math.max(0, i - 1)];
    const after = raw[Math.min(raw.length - 1, i + 1)];
    const length = Math.hypot(after.x - before.x, after.z - before.z);
    if (i > 0) s += Math.hypot(point.x - before.x, point.z - before.z);
    return { ...point, sideX: (after.z - before.z) / length, sideZ: -(after.x - before.x) / length, s };
  });
}

/** Point of the river at a distance along it. */
export function riverAt(river: readonly RiverPoint[], s: number): RiverPoint {
  const next = Math.max(1, river.findIndex((point) => point.s >= s));
  const [a, b] = s > river[river.length - 1].s ? river.slice(-2) : [river[next - 1], river[next]];
  const t = THREE.MathUtils.clamp((s - a.s) / (b.s - a.s), 0, 1);
  const mix = (key: keyof RiverPoint) => a[key] + (b[key] - a[key]) * t;
  return { x: mix('x'), z: mix('z'), halfWidth: mix('halfWidth'), sideX: mix('sideX'), sideZ: mix('sideZ'), s: mix('s') };
}

/** Distance along the river of the point that is nearest to (x, z). */
export function nearestAlongRiver(river: readonly RiverPoint[], x: number, z: number): number {
  let best = { distance: Infinity, s: 0 };
  for (let s = 0; s <= river[river.length - 1].s; s += 1) {
    const point = riverAt(river, s);
    const distance = Math.hypot(point.x - x, point.z - z);
    if (distance < best.distance) best = { distance, s };
  }
  return best.s;
}

export function countTerraces(halfWidth: number): number {
  return THREE.MathUtils.clamp(Math.floor((halfWidth - 1.5 - RIVER_BED_HALF_M) / TERRACE_DEPTH_M), 0, MAX_TERRACES);
}

/** Height of the ground at a distance from the middle of the river. */
export function getValleyHeight(distance: number, halfWidth: number, isTerraced: boolean): number {
  if (distance >= halfWidth) return 0;
  if (distance <= RIVER_BED_HALF_M) return BANK_Y;
  const count = isTerraced ? countTerraces(halfWidth) : 0;
  const terrace = Math.floor((distance - RIVER_BED_HALF_M) / TERRACE_DEPTH_M);
  if (terrace < count) return FIRST_TERRACE_Y + terrace * TERRACE_RISE_M;
  const footD = RIVER_BED_HALF_M + count * TERRACE_DEPTH_M;
  const footY = count > 0 ? FIRST_TERRACE_Y + (count - 1) * TERRACE_RISE_M : BANK_Y;
  return footY * (1 - (distance - footD) / (halfWidth - footD));
}

/** Edge of the hole that the valley makes in the ground. */
export function getValleyOpening(river: readonly RiverPoint[]): Opening {
  const rim = (side: RiverSide) =>
    river.map(({ x, z, halfWidth, sideX, sideZ }): readonly [number, number] => [
      x + sideX * halfWidth * side,
      z + sideZ * halfWidth * side,
    ]);
  return [...rim(1), ...rim(-1).reverse()];
}

type Surface = 'bed' | 'wall' | 'terrace' | 'slope';

/** Cross-section from the middle to the rim, always with the same number of points. */
function crossSection(halfWidth: number, isTerraced: boolean): Array<{ d: number; y: number; to: Surface }> {
  const points = BED.map(([d, y]) => ({ d, y, to: 'bed' as Surface }));
  points[points.length - 1].to = isTerraced ? 'wall' : 'slope';
  const count = isTerraced ? countTerraces(halfWidth) : 0;
  let foot = { d: RIVER_BED_HALF_M - 0.3, y: BANK_Y };
  for (let k = 0; k < MAX_TERRACES; k++) {
    if (k < count) {
      const y = FIRST_TERRACE_Y + k * TERRACE_RISE_M;
      const inner = RIVER_BED_HALF_M + k * TERRACE_DEPTH_M;
      foot = { d: inner + TERRACE_DEPTH_M, y };
      points.push({ d: inner, y, to: 'terrace' }, { ...foot, to: k + 1 < count ? 'wall' : 'slope' });
    } else {
      points.push({ ...foot, to: 'slope' }, { ...foot, to: 'slope' });
    }
  }
  points.push({ d: halfWidth, y: 0, to: 'slope' });
  return points;
}

const MURAL_COLORS = ['#d9473a', '#f0a02c', '#f4cf3f', '#48a862', '#2f86cf', '#7d58b3', '#e476a6'];
const BLUE_COLORS = ['#2f6fb6', '#3a83c9', '#2a5f9e'];

/** `paint` tells how the walls of a stretch look; null where nobody lives. */
export type ValleyPaint = (s: number) => 'murals' | 'blue' | null;

export function addRiverValley(
  root: THREE.Group,
  registry: AssetRegistry3D,
  river: readonly RiverPoint[],
  paint: ValleyPaint
): Array<{ dispose: () => void }> {
  const ground = new GeometryBatch();
  const walls = new GeometryBatch();
  const color = (hex: string) => new THREE.Color(hex);
  const stone = color('#8b857a');
  const paving = [color('#b4aea1'), color('#a8a295')];
  const greens = [color('#628a43'), color('#668e45'), color('#5e8640')];
  const gravel = [color('#847d6e'), color('#878070')];
  const murals = MURAL_COLORS.map(color);
  const blues = BLUE_COLORS.map(color);

  for (let i = 0; i + 1 < river.length; i++) {
    const [from, to] = [river[i], river[i + 1]];
    const style = paint((from.s + to.s) / 2);
    const sections = [from, to].map((point) => crossSection(point.halfWidth, style !== null));
    const length = to.s - from.s;
    for (const side of [-1, 1] as const) {
      const at = (point: RiverPoint, d: number, y: number) => [point.x + point.sideX * d * side, y, point.z + point.sideZ * d * side];
      const [a, b] = sections;
      for (let k = 0; k + 1 < a.length; k++) {
        const surface = a[k].to;
        const rise = Math.hypot(a[k + 1].d - a[k].d, a[k + 1].y - a[k].y);
        const pieces = surface === 'wall' && style ? 2 : 1;
        for (let piece = 0; piece < pieces; piece++) {
          const [t0, t1] = [piece / pieces, (piece + 1) / pieces];
          const along = (j: number, t: number) => {
            const [p, q] = [at(from, a[j].d, a[j].y), at(to, b[j].d, b[j].y)];
            return p.map((value, axis) => value + (q[axis] - value) * t);
          };
          const corners = [along(k, t0), along(k, t1), along(k + 1, t1), along(k + 1, t0)];
          const index = i * 2 + piece + k * 3 + (side > 0 ? 0 : 4);
          const shade =
            surface === 'bed'
              ? gravel[(i + k) % 2]
              : surface === 'terrace'
                ? paving[i % 2]
                : surface === 'slope'
                  ? greens[(i * 5 + k + (side > 0 ? 1 : 0)) % 3]
                  : style === 'murals'
                    ? murals[index % murals.length]
                    : style === 'blue'
                      ? blues[index % blues.length]
                      : stone;
          const [p, q, r, u] = side > 0 ? corners : [corners[1], corners[0], corners[3], corners[2]];
          (surface === 'wall' ? walls : ground).addQuad(p, q, r, u, shade, [0, 0, length / pieces / 6, rise / 6]);
        }
      }
      // Side of the terraces where the houses end
      const next = river[i + 2];
      const before = river[i - 1];
      const isEnd = (other: RiverPoint | undefined, base: RiverPoint) => style !== null && other !== undefined && paint((other.s + base.s) / 2) === null;
      for (const [isOpen, point, section] of [[isEnd(before, from), from, a], [isEnd(next, to), to, b]] as const) {
        if (!isOpen) continue;
        const low = (d: number) => getValleyHeight(d, point.halfWidth, false);
        for (let k = BED.length - 1; k + 1 < section.length; k++) {
          const [p, q] = [section[k], section[k + 1]];
          if (q.d - p.d < 0.01) continue;
          const corners = [at(point, p.d, low(p.d)), at(point, q.d, low(q.d)), at(point, q.d, q.y), at(point, p.d, p.y)];
          walls.addQuad(corners[0], corners[1], corners[2], corners[3], stone);
          walls.addQuad(corners[1], corners[0], corners[3], corners[2], stone);
        }
      }
    }
  }
  const soil = createSoilMaps(registry);
  ground.addTo(
    root,
    registry,
    'valley:ground',
    registry.getStdMaterial('valley:ground', {
      vertexColors: true,
      // The soil texture is darker than white, so the tint makes up for it
      color: new THREE.Color(1.42, 1.42, 1.42),
      map: soil.map,
      normalMap: soil.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: soil.ormMap,
      aoMap: soil.ormMap,
      roughness: 1,
    })
  );

  const plaster = createHeritageWallPbrMaps(registry);
  walls.addTo(
    root,
    registry,
    'valley:walls',
    registry.getStdMaterial('valley:walls', {
      vertexColors: true,
      normalMap: plaster.normalMap,
      roughnessMap: plaster.ormMap,
      roughness: 1,
    })
  );

  const water = new GeometryBatch();
  const white = color('#ffffff');
  for (let i = 0; i + 1 < river.length; i++) {
    const edge = (point: RiverPoint, side: RiverSide) => [
      point.x + point.sideX * WATER_HALF_M * side,
      WATER_Y,
      point.z + point.sideZ * WATER_HALF_M * side,
    ];
    const [from, to] = [river[i], river[i + 1]];
    // The same texture place everywhere: the shader draws a shore line where u is 0
    water.addQuad(edge(from, -1), edge(to, -1), edge(to, 1), edge(from, 1), white, [0.6, 0, 0.6, 1]);
  }
  const surface = createTropicalWaterShaderMaterial({ shallowColor: '#7f8a63', deepColor: '#566444', enableCaustics: false });
  surface.userData.__mirrorWater = true;
  water.addTo(root, registry, 'water:river', surface);
  return [surface];
}
