import * as THREE from 'three';

const PLEATS = 6;
const HALF_WIDTH_M = 0.8;
const HALF_HEIGHT_M = 1.04;
/** Rounded shoulders, between the radii of the classic and the modern coach frames. */
const SHOULDER_RADIUS_M = 0.27;
const SHOULDER_STEPS = 3;
const PLEAT_DEPTH_M = 0.055;
/** Center of the vestibule passage above the ground plane of the model. */
const CENTER_Y_M = 2.52;

/** Outline of the gangway in XY, counter-clockwise from the lower left corner. */
function gangwayOutline(inset: number): Array<[number, number]> {
  const halfWidth = HALF_WIDTH_M - inset;
  const halfHeight = HALF_HEIGHT_M - inset;
  const radius = SHOULDER_RADIUS_M - inset;
  const points: Array<[number, number]> = [
    [-halfWidth, -halfHeight],
    [halfWidth, -halfHeight],
  ];
  for (const side of [1, -1]) {
    for (let i = 0; i <= SHOULDER_STEPS; i++) {
      const angle = (Math.PI / 2) * (i / SHOULDER_STEPS + (side > 0 ? 0 : 1));
      points.push([
        side * (halfWidth - radius) + radius * Math.cos(angle),
        halfHeight - radius + radius * Math.sin(angle),
      ]);
    }
  }
  return points;
}

/** Accordion tube along Z from -0.5 to 0.5, stretched per joint between two gangway frames. */
export function createBellowsGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const ringCount = PLEATS * 2 + 1;
  const crest = gangwayOutline(0);
  const valley = gangwayOutline(PLEAT_DEPTH_M);
  const sides = crest.length;
  const ring = (i: number) =>
    (i % 2 === 0 ? crest : valley).map(([x, y]) => [x, y, i / (ringCount - 1) - 0.5]);
  for (let i = 0; i < ringCount - 1; i++) {
    const a = ring(i);
    const b = ring(i + 1);
    for (let k = 0; k < sides; k++) {
      const n = (k + 1) % sides;
      positions.push(...a[k], ...a[n], ...b[n], ...a[k], ...b[n], ...b[k]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export interface GangwayJoint {
  front: THREE.Object3D;
  rear: THREE.Object3D;
  /** Local Z of the gangway frame at the rear end of `front`, and at the front end of `rear`. */
  frontZ: number;
  rearZ: number;
}

const from = new THREE.Vector3();
const to = new THREE.Vector3();
const middle = new THREE.Vector3();
const scale = new THREE.Vector3(1, 1, 1);
const direction = new THREE.Vector3();
const forward = new THREE.Vector3(0, 0, 1);
const rotation = new THREE.Quaternion();
const matrix = new THREE.Matrix4();

/** Spans every joint between its two frames, so the bellows bend and stretch through curves. */
export function updateBellows(mesh: THREE.InstancedMesh, joints: readonly GangwayJoint[]): void {
  for (let i = 0; i < joints.length; i++) {
    const { front, rear, frontZ, rearZ } = joints[i];
    from.set(0, CENTER_Y_M, frontZ).applyQuaternion(front.quaternion).add(front.position);
    to.set(0, CENTER_Y_M, rearZ).applyQuaternion(rear.quaternion).add(rear.position);
    middle.addVectors(from, to).multiplyScalar(0.5);
    direction.subVectors(from, to);
    scale.z = Math.max(0.05, direction.length());
    rotation.setFromUnitVectors(forward, direction.normalize());
    mesh.setMatrixAt(i, matrix.compose(middle, rotation, scale));
  }
  mesh.instanceMatrix.needsUpdate = true;
}
