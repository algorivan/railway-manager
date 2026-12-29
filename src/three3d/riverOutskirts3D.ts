import * as THREE from 'three';
import type { AssetRegistry3D } from './assetRegistry';
import { addPartCopies, turnTowards, type PartCopy } from './modelParts3D';
import { planNeighbourhood, planRiverKampung } from './riverKampung3D';
import {
  addRiverValley,
  getValleyOpening,
  nearestAlongRiver,
  readRiver,
  riverAt,
  type RiverPoint,
  type ValleyPaint,
} from './riverValley3D';
import type { Opening } from './slabWithOpenings';
import { isOnRoad, UNIT_M, type StationSurroundings } from './stationSurroundings3D';
import { addStreetUnderpass, getUnderpassOpening, readUnderpass, type UnderpassLine } from './streetUnderpass3D';
import { planTracksideStalls, type StallRow } from './tracksideStalls3D';

/** River, bridges, kampung and stalls along the line beyond the platforms, on the +Z side of the station. */
export interface RiverOutskirts {
  /** Models of the houses, of the bridges and of the stalls. */
  models: { kampung: string; bridges: string; stalls: string };
  /** The tracks run on to here instead of the usual corridor. */
  tracksToZ: number;
  /** Middle of the trains that are farthest away. */
  trainsToZ: number;
  groundToZ: number;
  /** Middle of the bridges, on the map, and the direction of the road. */
  roadBridge: { x: number; z: number; towards: readonly [number, number] };
  glassBridge: { x: number; z: number };
  /** Stretches along the river, in metres from the road bridge: blue houses, then the painted ones. */
  blueKampungM: number;
  stalls: readonly StallRow[];
}

/** Sizes in `scripts/blender/stations/malang_river.py`. */
export const RAIL_BRIDGE_M = 67;
export const ABUTMENT_M = 3.2;
const RAIL_SPANS = 3;
const GLASS_BRIDGE_Y = -10;
const RAIL_CLEAR_M = 7.5;

export interface OutskirtsLayout {
  river: RiverPoint[];
  underpass: UnderpassLine;
  railX: number;
  /** Middle of the valley and of the street where the railway crosses them. */
  riverZ: number;
  streetZ: number;
  paint: ValleyPaint;
  roadS: number;
  glassS: number;
  railS: number;
}

/** Z of the edges of a hole along the line at X. */
export function getRimCrossings(ring: Opening, x: number): number[] {
  return ring.flatMap(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length];
    return (ax - x) * (bx - x) < 0 ? [az + ((bz - az) * (x - ax)) / (bx - ax)] : [];
  });
}

export function planOutskirts(
  outskirts: RiverOutskirts,
  valley: NonNullable<StationSurroundings['valley']>,
  railX: number
): OutskirtsLayout {
  const river = readRiver(valley.river);
  const underpass = readUnderpass(valley.underpass);
  const rims = getRimCrossings(getValleyOpening(river), railX);
  const riverZ = (Math.min(...rims) + Math.max(...rims)) / 2;
  const { from, to } = underpass;
  const roadS = nearestAlongRiver(river, outskirts.roadBridge.x, outskirts.roadBridge.z);
  const railS = nearestAlongRiver(river, railX, riverZ);
  return {
    river,
    underpass,
    railX,
    riverZ,
    streetZ: from.y + ((to.y - from.y) * (railX - from.x)) / (to.x - from.x),
    roadS,
    glassS: nearestAlongRiver(river, outskirts.glassBridge.x, outskirts.glassBridge.z),
    railS,
    paint: (s) =>
      s > roadS - outskirts.blueKampungM && s < roadS - 10 ? 'blue' : s >= roadS - 10 && s < railS - 8 ? 'murals' : null,
  };
}

export function getOutskirtsOpenings({ river, underpass }: OutskirtsLayout): Opening[] {
  return [getValleyOpening(river), getUnderpassOpening(underpass)];
}

function planBridges({ roadBridge }: RiverOutskirts, layout: OutskirtsLayout): Record<string, PartCopy[]> {
  const { river, railX: x, riverZ, streetZ, glassS } = layout;
  const spanM = RAIL_BRIDGE_M / RAIL_SPANS;
  const glass = riverAt(river, glassS);
  return {
    RailSpan: [-1, 0, 1].map((i) => ({ x, z: riverZ + i * spanM })),
    RailPierA: [{ x, z: riverZ - spanM / 2 }],
    RailPierB: [{ x, z: riverZ + spanM / 2 }],
    // The bank lies behind the abutment, which is -Z at its own turn
    RailAbutment: [
      { x, z: riverZ - RAIL_BRIDGE_M / 2 },
      { x, z: riverZ + RAIL_BRIDGE_M / 2, turn: Math.PI },
    ],
    RoadBridge: [{ x: roadBridge.x, z: roadBridge.z, turn: turnTowards(...roadBridge.towards) }],
    GlassBridge: [{ x: glass.x, z: glass.z, y: GLASS_BRIDGE_Y, turn: turnTowards(glass.sideX, glass.sideZ) }],
    StreetBridge: [{ x, z: streetZ }],
  };
}

export function addRiverOutskirts(
  root: THREE.Group,
  registry: AssetRegistry3D,
  outskirts: RiverOutskirts,
  layout: OutskirtsLayout,
  options: {
    models: ReadonlyMap<string, THREE.Group | null>;
    surroundings: StationSurroundings;
    outerTrackX: (side: -1 | 1, z: number) => number;
    density: number;
  }
): Array<{ dispose: () => void }> {
  const { surroundings, outerTrackX, density } = options;
  const { river, underpass } = layout;
  const footprints = surroundings.buildings.map(([, , ring]) => {
    const [xs, zs] = [0, 1].map((axis) => ring.filter((_, i) => i % 2 === axis).map((v) => v * UNIT_M));
    return new THREE.Box2(
      new THREE.Vector2(Math.min(...xs), Math.min(...zs)),
      new THREE.Vector2(Math.max(...xs), Math.max(...zs))
    );
  });
  const point = new THREE.Vector2();
  const isOpenGround = (x: number, z: number, radius: number) => {
    point.set(x, z);
    if (footprints.some((box) => box.distanceToPoint(point) < radius)) return false;
    const street = new THREE.Line3(new THREE.Vector3(underpass.from.x, 0, underpass.from.y), new THREE.Vector3(underpass.to.x, 0, underpass.to.y));
    const nearest = street.closestPointToPoint(new THREE.Vector3(x, 0, z), true, new THREE.Vector3());
    if (Math.hypot(nearest.x - x, nearest.z - z) < radius + 5.5) return false;
    return ![[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius]].some(([dx, dz]) => isOnRoad(x + dx, z + dz, surroundings.roads));
  };
  const isBesideValley = (x: number, z: number, radius: number) =>
    river.every((p) => Math.hypot(p.x - x, p.z - z) > p.halfWidth + radius);

  const kampung = options.models.get(outskirts.models.kampung);
  if (kampung) {
    const isFree = (x: number, z: number, radius: number) =>
      (x + radius < outerTrackX(-1, z) - STALL_ROOM_M || x - radius > outerTrackX(1, z) + STALL_ROOM_M) && isOpenGround(x, z, radius);
    const houses = planRiverKampung(river, {
      paint: layout.paint,
      gaps: [[layout.roadS, 11], [layout.glassS, 2.4], [layout.railS, RAIL_CLEAR_M]],
      isFree,
      density: Math.min(1, density),
    });
    const placed = Object.values(houses).flat();
    const streets = surroundings.roads.map(([, , line]) =>
      Array.from({ length: line.length / 2 }, (_, i) => [line[i * 2] * UNIT_M, line[i * 2 + 1] * UNIT_M] as const)
    );
    const around = planNeighbourhood(
      streets,
      { x: layout.railX, fromZ: NEIGHBOURHOOD_FROM_Z, toZ: outskirts.groundToZ - 40, reachM: 240 },
      (x, z, radius) =>
        (z > layout.riverZ || x > YARD_TO_X) && isBesideValley(x, z, radius) && isFree(x, z, radius) && placed.every((copy) => Math.hypot(copy.x - x, copy.z - z) > radius + 4.6),
      Math.min(1, density)
    );
    const copies: Record<string, PartCopy[]> = { ...houses };
    for (const [part, more] of Object.entries(around)) copies[part] = [...(copies[part] ?? []), ...more];
    addPartCopies(root, registry, kampung, outskirts.models.kampung, copies);
  }
  const bridges = options.models.get(outskirts.models.bridges);
  if (bridges) addPartCopies(root, registry, bridges, outskirts.models.bridges, planBridges(outskirts, layout));
  const stalls = options.models.get(outskirts.models.stalls);
  if (stalls) {
    const isFree = (x: number, z: number, radius: number) => isOpenGround(x, z, radius) && isBesideValley(x, z, radius);
    addPartCopies(root, registry, stalls, outskirts.models.stalls, planTracksideStalls(outskirts.stalls, outerTrackX, isFree, density));
  }
  addStreetUnderpass(root, registry, underpass);
  return addRiverValley(root, registry, river, layout.paint);
}

/** On the station's side of the river, houses and trees fill the ground behind the yard only. */
const NEIGHBOURHOOD_FROM_Z = 195;
const YARD_TO_X = 85;
/** Strip beside the line that belongs to the stalls. */
const STALL_ROOM_M = 13;
