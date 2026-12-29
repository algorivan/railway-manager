import type * as THREE from 'three';
import type { AssetRegistry3D } from './assetRegistry';
import type { Opening } from './slabWithOpenings';
import {
  addTrackBranches,
  connectingTrack,
  straightTrack,
  type TrackBranch,
  type TrackSwitch,
} from './trackBranches3D';

/** Sheds, signal house and turntable of the station itself, instead of the general depot shed. */
export interface DepotYard {
  /** Model with the nodes `CarriageShed`, `SignalHouse`, `LocoDepot` and `Turntable`. */
  model: string;
}

/** Ground that the carriage shed takes beside the depot track. */
export const CARRIAGE_SHED_TRACKS_M = 6;

/** Sizes in `scripts/blender/stations/malang_depot.py`. */
const TURNTABLE_RADIUS_M = 8.5;
const TURNTABLE_Z = -150;
/** From the middle track of the locomotive shed to its fuel tanks and to the office. */
const LOCO_DEPOT_WEST_M = 17;
const LOCO_DEPOT_MIN_X = 60;

export interface DepotYardLayout {
  depotX: number;
  /** Middle track of the locomotive shed, which leads to the turntable. */
  locoX: number;
  branches: TrackBranch[];
  switches: TrackSwitch[];
}

/** `lastTrackX` is the outer edge of the tracks and the freight yard. */
export function planDepotYard(depotX: number, lastTrackX: number): DepotYardLayout {
  const locoX = Math.max(LOCO_DEPOT_MIN_X, lastTrackX + LOCO_DEPOT_WEST_M);
  const rimZ = TURNTABLE_Z + TURNTABLE_RADIUS_M;
  return {
    depotX,
    locoX,
    branches: [
      // Carriage shed: two more tracks, which join the depot track one after the other
      straightTrack(depotX + 5, 41, -72),
      connectingTrack(depotX + 5, -72, depotX, -112),
      straightTrack(depotX + 10, 41, -36),
      connectingTrack(depotX + 10, -36, depotX + 5, -72),
      // Locomotive shed: three tracks, the lead to the turntable and the way out
      straightTrack(locoX, -25, rimZ),
      straightTrack(locoX - 5.5, -25, -66),
      connectingTrack(locoX - 5.5, -66, locoX, -100),
      straightTrack(locoX + 5.5, -25, -62),
      connectingTrack(locoX + 5.5, -62, locoX, -96),
      connectingTrack(locoX, -106, depotX, -196),
      straightTrack(locoX, TURNTABLE_Z - TURNTABLE_RADIUS_M, -178),
    ],
    switches: [
      { x: depotX, z: -112, side: -1 },
      { x: depotX + 5, z: -72, side: 1 },
      { x: locoX, z: -100, side: -1 },
      { x: locoX, z: -96, side: 1 },
      { x: locoX, z: -106, side: 1 },
      { x: depotX, z: -196, side: -1 },
    ],
  };
}

/** The turntable stands in a pit, so the ground needs a hole there. */
export function getTurntableOpening({ locoX }: DepotYardLayout): Opening {
  return Array.from({ length: 40 }, (_, i): readonly [number, number] => {
    const angle = (i / 40) * Math.PI * 2;
    return [locoX + TURNTABLE_RADIUS_M * Math.cos(angle), TURNTABLE_Z - TURNTABLE_RADIUS_M * Math.sin(angle)];
  });
}

export function addDepotYard(
  root: THREE.Group,
  registry: AssetRegistry3D,
  model: THREE.Group,
  yard: DepotYardLayout,
  corridorLen: number
): void {
  const place = (name: string, x: number, z = 0) => model.getObjectByName(name)?.position.set(x, 0, z);
  place('CarriageShed', yard.depotX);
  place('SignalHouse', yard.depotX);
  place('LocoDepot', yard.locoX);
  place('Turntable', yard.locoX, TURNTABLE_Z);
  root.add(model);
  addTrackBranches(root, registry, yard.branches, { corridorLen, switches: yard.switches });
}
