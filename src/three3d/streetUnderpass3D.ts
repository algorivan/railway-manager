import * as THREE from 'three';
import type { AssetRegistry3D } from './assetRegistry';
import type { Opening } from './slabWithOpenings';
import { GeometryBatch, UNIT_M } from './stationSurroundings3D';

/** Street that dips below the railway between two retaining walls. */
const HALF_WIDTH_M = 4.5;
const ROAD_HALF_M = 3.6;
const DEPTH_M = 5.7;
const FLAT_HALF_M = 11;
const STEP_M = 4;

export interface UnderpassLine {
  from: THREE.Vector2;
  to: THREE.Vector2;
}

export function readUnderpass([x0, z0, x1, z1]: readonly number[]): UnderpassLine {
  return { from: new THREE.Vector2(x0, z0).multiplyScalar(UNIT_M), to: new THREE.Vector2(x1, z1).multiplyScalar(UNIT_M) };
}

function sampler({ from, to }: UnderpassLine) {
  const length = from.distanceTo(to);
  const along = to.clone().sub(from).divideScalar(length);
  const at = (s: number, side: number, y: number) => [from.x + along.x * s - along.y * side, y, from.y + along.y * s + along.x * side];
  return { length, at };
}

export function getUnderpassOpening(line: UnderpassLine): Opening {
  const { length, at } = sampler(line);
  return ([[0, -1], [length, -1], [length, 1], [0, 1]] as const).map(([s, side]) => {
    const [x, , z] = at(s, side * HALF_WIDTH_M, 0);
    return [x, z] as const;
  });
}

/** Height of the road at a distance from the middle of the street. */
export function getUnderpassHeight(distance: number, halfLength: number): number {
  return -DEPTH_M * (1 - THREE.MathUtils.smoothstep(Math.abs(distance), FLAT_HALF_M, halfLength));
}

export function addStreetUnderpass(root: THREE.Group, registry: AssetRegistry3D, line: UnderpassLine): void {
  const { length, at } = sampler(line);
  const batch = new GeometryBatch();
  const [asphalt, path, wall, coping, paint] = ['#4a4e55', '#b0aa9d', '#98a0a3', '#c9c4b6', '#ece8dc'].map((c) => new THREE.Color(c));
  const count = Math.round(length / STEP_M);
  const height = (s: number) => getUnderpassHeight(s - length / 2, length / 2);
  /** Strip that looks up, from the left to the right edge. */
  const floor = (a: number, b: number, left: number, right: number, lift: number, color: THREE.Color) =>
    batch.addQuad(at(b, left, height(b) + lift), at(a, left, height(a) + lift), at(a, right, height(a) + lift), at(b, right, height(b) + lift), color);
  for (let i = 0; i < count; i++) {
    const [a, b] = [(length * i) / count, (length * (i + 1)) / count];
    floor(a, b, -ROAD_HALF_M, ROAD_HALF_M, 0.05, asphalt);
    if (i % 2 === 0) floor(a, b, -0.08, 0.08, 0.07, paint);
    for (const side of [-1, 1]) {
      const [inner, outer] = [side * ROAD_HALF_M, side * HALF_WIDTH_M];
      floor(a, b, Math.min(inner, outer), Math.max(inner, outer), 0.2, path);
      const [near, far] = side > 0 ? [b, a] : [a, b];
      const kerb = (s: number, lift: number) => at(s, inner, height(s) + lift);
      batch.addQuad(kerb(near, 0), kerb(far, 0), kerb(far, 0.2), kerb(near, 0.2), coping);
      // Wall towards the road, its coping and the back that shows above the ground
      batch.addQuad(at(near, outer, height(near)), at(far, outer, height(far)), at(far, outer, 0.8), at(near, outer, 0.8), wall);
      const back = outer + side * 0.35;
      batch.addQuad(at(far, back, 0), at(near, back, 0), at(near, back, 0.8), at(far, back, 0.8), wall);
      batch.addQuad(at(near, outer, 0.8), at(far, outer, 0.8), at(far, back, 0.8), at(near, back, 0.8), coping);
    }
  }
  batch.addTo(root, registry, 'underpass', registry.getStdMaterial('underpass', { vertexColors: true, roughness: 0.93 }));
}
