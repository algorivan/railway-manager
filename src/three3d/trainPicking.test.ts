import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TrainPicker, type PickableTrain } from './trainPicking';

/** Camera 40 m beside the origin at 2 m height, looking straight at it */
function makeCamera(): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  camera.position.set(40, 2, 0);
  camera.lookAt(0, 2, 0);
  camera.updateMatrixWorld();
  return camera;
}

function makeTrain(key: string, x: number, unitZs: number[], yaw = 0): PickableTrain {
  const root = new THREE.Group();
  root.position.x = x;
  root.rotation.y = yaw;
  const units = unitZs.map((z) => {
    const group = new THREE.Group();
    group.position.z = z;
    root.add(group);
    return { group, lengthM: 20 };
  });
  root.updateMatrixWorld(true);
  return { key, handle: { units } };
}

describe('TrainPicker', () => {
  const camera = makeCamera();
  const picker = new TrainPicker();

  it('picks the nearest train under the pointer', () => {
    const near = makeTrain('near', 5, [0]);
    const far = makeTrain('far', -5, [0]);
    expect(picker.pick(0, 0, camera, [far, near])).toBe('near');
  });

  it('returns null when the pointer misses every vehicle, coupler gaps included', () => {
    expect(picker.pick(0, 0, camera, [makeTrain('gap', 0, [-15, 15])])).toBeNull();
    expect(picker.pick(0, 0.9, camera, [makeTrain('low', 0, [0])])).toBeNull();
    expect(picker.pick(0, 0, camera, [])).toBeNull();
  });

  it('follows the rotation of each vehicle', () => {
    // Turned by 90 degrees the car points at the camera and only covers 1.6 m on each side
    const offCentre = 0.3; // about 5 m beside the centre
    expect(picker.pick(offCentre, 0, camera, [makeTrain('along', 0, [0])])).toBe('along');
    expect(picker.pick(offCentre, 0, camera, [makeTrain('across', 0, [0], Math.PI / 2)])).toBeNull();
  });

  it('gives far trains extra room for fingers', () => {
    const train = makeTrain('train', 0, [0]);
    const justAbove = 0.18; // about 3 m above the view centre, 0.4 m over the roof box
    expect(picker.pick(0, justAbove, camera, [train])).toBeNull();
    expect(picker.pick(0, justAbove, camera, [train], 0.012)).toBe('train');
  });

  it('does not pick a train behind a solid wall, but looks through glass and hidden objects', () => {
    const train = makeTrain('train', 0, [0]);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 20, 60), new THREE.MeshBasicMaterial());
    wall.position.x = 15;
    wall.updateMatrixWorld();
    expect(picker.pick(0, 0, camera, [train], 0, wall)).toBeNull();
    wall.visible = false;
    expect(picker.pick(0, 0, camera, [train], 0, wall)).toBe('train');
    wall.visible = true;
    wall.material = new THREE.MeshBasicMaterial({ transparent: true });
    expect(picker.pick(0, 0, camera, [train], 0, wall)).toBe('train');
    wall.material = new THREE.MeshBasicMaterial();
    wall.position.x = -15;
    wall.updateMatrixWorld();
    expect(picker.pick(0, 0, camera, [train], 0, wall)).toBe('train');
  });
});
