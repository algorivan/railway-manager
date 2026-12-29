import type * as THREE from 'three';
import { addRepeatedParts, type PartPlacement } from './repeatedParts3D';
import { rectOpening, type Opening } from './slabWithOpenings';
import type { StationPlatform3D } from './stationPlans';

/** Pedestrian tunnel below the tracks, with a flight of stairs on every platform. */
export interface PlatformTunnel {
  /** Model with the parts `TunnelStairs`, `TunnelPassage` and `TunnelEnd`. */
  model: string;
  /** The top step; the stairs go down towards +Z. */
  z: number;
}

/** Sizes of the parts in `scripts/blender/stations/malang_tunnel.py`. */
const STAIRS_HALF_WIDTH_M = 1.35;
const OPENING_M = 5.4;
const PASSAGE_M = 4;

/** Holes that the stairs need in the platforms and in the ground below them. */
export function getTunnelOpenings(platforms: readonly StationPlatform3D[], { z }: PlatformTunnel): Opening[] {
  return platforms.map(({ x }) => rectOpening(x - STAIRS_HALF_WIDTH_M, x + STAIRS_HALF_WIDTH_M, z, z + OPENING_M));
}

/** Stretch of the platforms that belongs to the stairs. */
export function getTunnelZone({ z }: PlatformTunnel): readonly [number, number] {
  return [z - 1.5, z + OPENING_M + 0.3];
}

export function planPlatformTunnel(
  platforms: readonly StationPlatform3D[]
): Record<'TunnelStairs' | 'TunnelPassage' | 'TunnelEnd', PartPlacement[]> {
  const xs = platforms.map(({ x }) => x);
  const passages: PartPlacement[] = [];
  for (let i = 1; i < xs.length; i++) {
    const from = xs[i - 1] + STAIRS_HALF_WIDTH_M;
    const count = Math.max(1, Math.round((xs[i] - STAIRS_HALF_WIDTH_M - from) / PASSAGE_M));
    const length = (xs[i] - STAIRS_HALF_WIDTH_M - from) / count;
    for (let k = 0; k < count; k++) passages.push({ x: from + length * (k + 0.5), scaleX: length / PASSAGE_M });
  }
  return {
    TunnelStairs: xs.map((x) => ({ x, scaleX: 1 })),
    TunnelPassage: passages,
    TunnelEnd: [
      { x: xs[0] - STAIRS_HALF_WIDTH_M, scaleX: 1 },
      { x: xs[xs.length - 1] + STAIRS_HALF_WIDTH_M, scaleX: -1 },
    ],
  };
}

export function addPlatformTunnel(
  root: THREE.Group,
  parts: THREE.Group,
  platforms: readonly StationPlatform3D[],
  { z }: PlatformTunnel
): void {
  addRepeatedParts(root, parts, planPlatformTunnel(platforms), z);
}
