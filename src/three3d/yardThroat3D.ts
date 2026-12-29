import * as THREE from 'three';
import { connectingTrack, type TrackBranch, type TrackSwitch } from './trackBranches3D';

/** How the tracks of one level come together beyond both ends of the platforms. */
export interface YardThroat {
  /** Track to where it goes: into another track, or closer beside it at `shiftToX`. */
  joins: ReadonlyArray<{ track: number; into: number } | { track: number; shiftToX: number }>;
  /** Pairs of neighbouring tracks with a connection right behind the platforms. */
  crossovers: ReadonlyArray<readonly [number, number]>;
}

const CROSSOVER_START_M = 5;
const CROSSOVER_LENGTH_M = 34;
/** Sidings beside the platform tracks have further to go, so they start sooner. */
const JOIN_START_M = 42;
const JOIN_LENGTH_M = 70;
const DEPOT_TRACK = 0;

export interface YardThroatLayout {
  /** Half length of the straight part of every track that changes its place. */
  straightTo: ReadonlyMap<number, number>;
  branches: TrackBranch[];
  switches: TrackSwitch[];
  /** Middle of a track at Z, along the curves; undefined for tracks that this level does not have. */
  sampleX: (track: number, z: number) => number | undefined;
}

/** The layout is the same at both ends. `halfLengthM` is half the length of the platforms. */
export function planYardThroat(
  trackXs: ReadonlyMap<number, number>,
  { joins, crossovers }: YardThroat,
  halfLengthM: number,
  corridorLen: number
): YardThroatLayout {
  const crossFrom = halfLengthM + CROSSOVER_START_M;
  const joinTo = halfLengthM + JOIN_START_M + JOIN_LENGTH_M;
  const joinFrom = (track: number) => (track === DEPOT_TRACK ? crossFrom : halfLengthM + JOIN_START_M);
  const joinByTrack = new Map(joins.map((join) => [join.track, join]));

  const sampleX = (track: number, z: number): number | undefined => {
    const x = trackXs.get(track);
    const join = joinByTrack.get(track);
    if (x === undefined || !join) return x;
    const target = 'into' in join ? sampleX(join.into, z) : join.shiftToX;
    if (target === undefined) return x;
    return x + (target - x) * THREE.MathUtils.smoothstep(Math.abs(z), joinFrom(track), joinTo);
  };

  const straightTo = new Map<number, number>();
  const branches: TrackBranch[] = [];
  const switches: TrackSwitch[] = [];
  for (const join of joins) {
    const { track } = join;
    const x = trackXs.get(track);
    if (x === undefined || ('into' in join && !trackXs.has(join.into))) continue;
    straightTo.set(track, joinFrom(track));
    for (const end of [-1, 1]) {
      const toZ = end * ('into' in join ? joinTo : corridorLen / 2);
      branches.push({ fromZ: end * joinFrom(track), toZ, xAt: (z) => sampleX(track, z)! });
      if ('into' in join) {
        const intoX = sampleX(join.into, end * joinTo)!;
        switches.push({ x: intoX, z: end * joinTo, side: x > intoX ? -1 : 1 });
      }
    }
  }
  for (const [a, b] of crossovers) {
    const [xa, xb] = [trackXs.get(a), trackXs.get(b)];
    if (xa === undefined || xb === undefined) continue;
    for (const end of [-1, 1]) {
      const [from, to] = [end * crossFrom, end * (crossFrom + CROSSOVER_LENGTH_M)];
      branches.push(connectingTrack(xa, from, xb, to));
      const outward = xb > xa ? 1 : -1;
      switches.push({ x: xa, z: from, side: -outward as 1 | -1 }, { x: xb, z: to, side: outward });
    }
  }
  return { straightTo, branches, switches, sampleX };
}
