import * as THREE from 'three';
import type { TrainConsist3DHandle } from './rollingStock3D';

export interface PickableTrain {
  key: string;
  handle: Pick<TrainConsist3DHandle, 'units'>;
}

/** Half width and height of the box around one vehicle, roof equipment included */
const HALF_WIDTH_M = 1.6;
const HEIGHT_M = 4.6;
/** Scenery this close in front of a train does not hide it, so a tap on the platform edge still counts */
const OCCLUDER_GAP_M = 1.5;

function isSolid(object: THREE.Object3D): boolean {
  const { material } = object as THREE.Mesh;
  const first = Array.isArray(material) ? material[0] : material;
  if (!first || first.transparent) return false;
  for (let node: THREE.Object3D | null = object; node; node = node.parent) if (!node.visible) return false;
  return true;
}

/**
 * Finds the trainset under a click or tap. Each vehicle is tested as one box in its own space, so
 * curved trains stay exact and no triangles are visited. Every object here is reused between calls.
 */
export class TrainPicker {
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly inverse = new THREE.Matrix4();
  private readonly localRay = new THREE.Ray();
  private readonly box = new THREE.Box3();
  private readonly hit = new THREE.Vector3();

  /**
   * @param ndcX pointer position from -1 (left) to 1 (right)
   * @param ndcY pointer position from -1 (bottom) to 1 (top)
   * @param slack extra room per meter of distance, so that far trains stay easy to tap
   * @param scenery buildings that can hide a train; a hidden train is not picked
   */
  pick(
    ndcX: number,
    ndcY: number,
    camera: THREE.Camera,
    trains: Iterable<PickableTrain>,
    slack = 0,
    scenery?: THREE.Object3D
  ): string | null {
    this.raycaster.setFromCamera(this.pointer.set(ndcX, ndcY), camera);
    let nearest = Infinity;
    let picked: string | null = null;
    for (const train of trains) {
      for (const unit of train.handle.units) {
        this.localRay
          .copy(this.raycaster.ray)
          .applyMatrix4(this.inverse.copy(unit.group.matrixWorld).invert());
        const margin = slack * this.localRay.origin.length();
        this.box.min.set(-HALF_WIDTH_M - margin, -margin, -unit.lengthM / 2 - margin);
        this.box.max.set(HALF_WIDTH_M + margin, HEIGHT_M + margin, unit.lengthM / 2 + margin);
        if (!this.localRay.intersectBox(this.box, this.hit)) continue;
        const distance = this.hit.distanceTo(this.localRay.origin);
        if (distance < nearest) {
          nearest = distance;
          picked = train.key;
        }
      }
    }
    if (picked && scenery) {
      this.raycaster.far = nearest - slack * nearest - OCCLUDER_GAP_M;
      const hidden =
        this.raycaster.far > 0 &&
        this.raycaster.intersectObject(scenery, true).some((hit) => isSolid(hit.object));
      this.raycaster.far = Infinity;
      if (hidden) return null;
    }
    return picked;
  }
}
