import * as THREE from 'three';
import { DOORS_CLOSED_NAME } from './rollingStockTemplate';

/** Platform side in world space along X, or 0 when both sides or none are known. */
export type PlatformSide = -1 | 0 | 1;

const DOOR_TRAVEL_SEC = 2.4;
const PANTOGRAPH_TRAVEL_SEC = 4.5;
/** Height of the folded pantograph head above the base of its arms, in meters. */
const PANTOGRAPH_FOLDED_M = 0.24;

interface DoorPart {
  node: THREE.Object3D;
  side: number;
  /** Signed travel along the vehicle's +Z when fully open. */
  slideM: number;
  swingRad: number;
  closedZ: number;
}

interface DoorLevel {
  leaves: DoorPart[];
  closed: THREE.Object3D[];
  vestibules: THREE.Object3D[];
}

interface Pantograph {
  arms: THREE.Object3D;
  head: THREE.Object3D;
  raisedHeightM: number;
  halfSpreadM: number;
}

interface BogiePivot {
  node: THREE.Object3D;
  z: number;
}

/** Moving parts of one vehicle across all of its detail levels. */
export interface UnitMotion {
  /** True when the model is turned around inside the trainset (rear cab, second locomotive). */
  reversed: boolean;
  doors: DoorLevel[];
  pantographs: Pantograph[];
  bogies: BogiePivot[];
}

/** Collects the moving nodes exported by `tools/rolling-stock`; older models simply have none. */
export function collectUnitMotion(levels: readonly THREE.Object3D[], reversed: boolean): UnitMotion {
  const motion: UnitMotion = { reversed, doors: [], pantographs: [], bogies: [] };
  for (const level of levels) {
    const doors: DoorLevel = { leaves: [], closed: [], vestibules: [] };
    let arms: THREE.Object3D | null = null;
    let head: THREE.Object3D | null = null;
    for (const node of level.children) {
      const data = node.userData as { doorSide?: number; doorSlideM?: number; doorSwing?: number };
      if (data.doorSide) {
        doors.leaves.push({
          node,
          side: data.doorSide,
          slideM: -(data.doorSlideM ?? 0), // Blender +Y is glTF -Z
          swingRad: data.doorSwing ?? 0,
          closedZ: node.position.z,
        });
      } else if (node.name.startsWith(DOORS_CLOSED_NAME)) {
        doors.closed.push(node);
      } else if (node.name.startsWith('Vestibule_')) {
        doors.vestibules.push(node);
      } else if (node.name.startsWith('Pantograph_Arms_')) {
        arms = node;
      } else if (node.name.startsWith('Pantograph_Head_')) {
        head = node;
      } else if (/^bogie_(front|rear)_pivot/.test(node.name) && node.children.length > 0) {
        motion.bogies.push({ node, z: node.position.z });
      }
    }
    if (doors.leaves.length > 0) motion.doors.push(doors);
    if (arms && head) {
      const box = new THREE.Box3().setFromObject(arms);
      motion.pantographs.push({
        arms,
        head,
        raisedHeightM: head.position.y - arms.position.y,
        halfSpreadM: Math.max(0.3, (box.max.z - box.min.z) / 2),
      });
    }
  }
  return motion;
}

function easeInOut(t: number): number {
  return t * t * (3 - 2 * t);
}

function applyDoors(units: readonly UnitMotion[], amount: number, side: PlatformSide): void {
  const open = amount > 0;
  const eased = easeInOut(amount);
  for (const unit of units) {
    const localSide = unit.reversed ? -side : side;
    for (const level of unit.doors) {
      for (const node of level.closed) node.visible = !open;
      for (const node of level.vestibules) node.visible = open;
      for (const leaf of level.leaves) {
        const t = localSide === 0 || leaf.side === localSide ? eased : 0;
        leaf.node.visible = open;
        leaf.node.position.z = leaf.closedZ + leaf.slideM * t;
        leaf.node.rotation.y = leaf.swingRad * t;
      }
    }
  }
}

/**
 * Folds the linkage by scaling the arms around their base. Rod length is kept: when the height
 * shrinks by `h / H`, the spread grows so that spread² + (height / 2)² stays constant.
 */
function applyPantographs(units: readonly UnitMotion[], amount: number): void {
  const eased = easeInOut(amount);
  for (const unit of units) {
    for (const { arms, head, raisedHeightM, halfSpreadM } of unit.pantographs) {
      const height = PANTOGRAPH_FOLDED_M + (raisedHeightM - PANTOGRAPH_FOLDED_M) * eased;
      const rodSq = halfSpreadM * halfSpreadM + (raisedHeightM * raisedHeightM) / 4;
      const spread = Math.sqrt(Math.max(0, rodSq - (height * height) / 4));
      arms.scale.set(1, height / raisedHeightM, spread / halfSpreadM);
      head.position.y = arms.position.y + height;
    }
  }
}

function approach(current: number, target: number, step: number): number {
  return current < target ? Math.min(target, current + step) : Math.max(target, current - step);
}

export interface TrainMotionState {
  doorsOpen: boolean;
  /** Platform side in the trainset's own axes. */
  platformSide: PlatformSide;
  pantographUp: boolean;
}

/** Animates doors and pantographs of a trainset; does nothing on frames where nothing moves. */
export class TrainMotion {
  private doorAmount = 0;
  private openSide: PlatformSide = 0;
  private pantographAmount = 1;
  private started = false;
  private readonly hasDoors: boolean;
  private readonly hasPantograph: boolean;

  constructor(private readonly units: readonly UnitMotion[]) {
    this.hasDoors = units.some((u) => u.doors.length > 0);
    this.hasPantograph = units.some((u) => u.pantographs.length > 0);
  }

  update(dtSec: number, state: TrainMotionState): void {
    // A trainset that appears while dwelling or stabled starts in its final pose
    const instant = !this.started;
    this.started = true;

    if (this.hasDoors) {
      if (this.doorAmount === 0) this.openSide = state.platformSide;
      // Doors that are open on the wrong side close before the others open
      const target = state.doorsOpen && this.openSide === state.platformSide ? 1 : 0;
      if (this.doorAmount !== target) {
        this.doorAmount = instant ? target : approach(this.doorAmount, target, dtSec / DOOR_TRAVEL_SEC);
        applyDoors(this.units, this.doorAmount, this.openSide);
      }
    }
    if (this.hasPantograph) {
      const target = state.pantographUp ? 1 : 0;
      if (this.pantographAmount !== target) {
        this.pantographAmount = instant
          ? target
          : approach(this.pantographAmount, target, dtSec / PANTOGRAPH_TRAVEL_SEC);
        applyPantographs(this.units, this.pantographAmount);
      }
    }
  }
}
