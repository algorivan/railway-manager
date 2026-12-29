import * as THREE from 'three';

/**
 * One mirror image of the scene for all level surfaces at the height the camera looks at: wet
 * ground, puddles, platforms, canals or a river. Materials read it through `PlanarReflectionUniforms`
 * and blur it by their own roughness, so a scene never renders more than one mirror pass.
 */
export interface PlanarReflectionUniforms {
  uReflectMap: { value: THREE.Texture };
  uReflectMatrix: { value: THREE.Matrix4 };
  uReflectY: { value: number };
  uReflectStrength: { value: number };
}

const BLANK = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
BLANK.needsUpdate = true;

export function createPlanarReflectionUniforms(): PlanarReflectionUniforms {
  return {
    uReflectMap: { value: BLANK },
    uReflectMatrix: { value: new THREE.Matrix4() },
    uReflectY: { value: 0 },
    uReflectStrength: { value: 0 },
  };
}

/** A level that can mirror. Without `area` it reaches everywhere. */
export interface ReflectionPlane {
  y: number;
  area?: readonly [x0: number, x1: number, z0: number, z1: number];
  /** Water mirrors in dry weather too, from any height. */
  isWater?: boolean;
}

/** Dry ground has few shiny spots, which nobody sees from further up than this. */
const DRY_MAX_HEIGHT_M = 26;

/** Level that the camera looks at, or null when no mirror image would be seen. */
export function choosePlane(
  planes: readonly ReflectionPlane[],
  eye: THREE.Vector3,
  target: THREE.Vector3,
  wetness: number,
  mirrorsDryFloors = true
): ReflectionPlane | null {
  let best: ReflectionPlane | null = null;
  let bestT = Infinity;
  const fall = eye.y - target.y;
  for (const plane of planes) {
    const above = eye.y - plane.y;
    if (above < 0.15) continue;
    if (!plane.isWater && wetness < 0.05 && (!mirrorsDryFloors || above > DRY_MAX_HEIGHT_M)) continue;
    // A level or rising view still shows the floor, about as far away as its target
    const t = fall > 0.01 ? Math.min(above / fall, 1.6) : 1.6;
    const x = eye.x + (target.x - eye.x) * t;
    const z = eye.z + (target.z - eye.z) * t;
    const { area } = plane;
    if (area && (x < area[0] || x > area[1] || z < area[2] || z > area[3])) continue;
    // Water lies in a hole of the ground, and a deck on top of it
    const order = plane.isWater ? -1 : t + (area ? 0 : 0.5);
    if (order < bestT) [best, bestT] = [plane, order];
  }
  return best;
}

export interface PlanarReflection {
  update(scene: THREE.Scene, camera: THREE.PerspectiveCamera, target: THREE.Vector3, wetness: number, dtSec: number): void;
  setSize(width: number, height: number): void;
  dispose(): void;
}

export function createPlanarReflection(
  renderer: THREE.WebGLRenderer,
  uniforms: PlanarReflectionUniforms,
  planes: readonly ReflectionPlane[],
  options: {
    width: number;
    height: number;
    /** Size of the mirror image against the picture. */
    scale: number;
    everyFrames: number;
    /** Polished floors and the few damp hollows in dry weather: a whole extra pass for a faint gloss. */
    mirrorsDryFloors: boolean;
  }
): PlanarReflection {
  const { scale, everyFrames, mirrorsDryFloors } = options;
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const setSize = (width: number, height: number) =>
    target.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
  setSize(options.width, options.height);

  const mirror = new THREE.PerspectiveCamera();
  mirror.matrixAutoUpdate = false;
  const flip = new THREE.Matrix4();
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const eye = new THREE.Vector3();
  const plane = new THREE.Plane();
  const clip = new THREE.Vector4();
  const corner = new THREE.Vector4();
  const up = new THREE.Vector3(0, 1, 0);
  const point = new THREE.Vector3();
  let current: ReflectionPlane | null = null;
  let frame = 0;

  const placeMirror = (camera: THREE.PerspectiveCamera, y: number) => {
    // The camera mirrored at the plane, turned back to right-handed by mirroring its own x axis
    flip.makeScale(1, -1, 1).setPosition(0, 2 * y, 0);
    mirror.matrixWorld.multiplyMatrices(flip, camera.matrixWorld);
    flip.makeScale(-1, 1, 1);
    mirror.matrixWorld.multiply(flip);
    mirror.matrixWorldInverse.copy(mirror.matrixWorld).invert();
    mirror.matrixWorld.decompose(mirror.position, mirror.quaternion, mirror.scale);
    mirror.near = camera.near;
    mirror.far = camera.far;
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.projectionMatrix.elements[8] *= -1;
    uniforms.uReflectMatrix.value
      .copy(bias)
      .multiply(mirror.projectionMatrix)
      .multiply(mirror.matrixWorldInverse);

    // Near plane laid into the mirror, so that nothing below it shows (Lengyel's oblique frustum)
    plane.setFromNormalAndCoplanarPoint(up, point.set(0, y, 0)).applyMatrix4(mirror.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = mirror.projectionMatrix.elements;
    corner.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(corner));
    e[2] = clip.x;
    e[6] = clip.y;
    e[10] = clip.z + 1 - 0.003;
    e[14] = clip.w;
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
  };

  return {
    update(scene, camera, lookAt, wetness, dtSec) {
      camera.updateMatrixWorld();
      eye.setFromMatrixPosition(camera.matrixWorld);
      const wanted = choosePlane(planes, eye, lookAt, wetness, mirrorsDryFloors);
      const strength = uniforms.uReflectStrength;
      // The image fades out before it moves to another level
      const isSame = wanted === current;
      strength.value = THREE.MathUtils.clamp(strength.value + (isSame && current ? 1 : -1) * dtSec * 3.5, 0, 1);
      let isNew = false;
      if (!isSame && strength.value === 0) {
        current = wanted;
        isNew = true;
      }
      if (!current) {
        uniforms.uReflectMap.value = BLANK;
        return;
      }
      if (!isNew && frame++ % everyFrames !== 0) return;
      uniforms.uReflectY.value = current.y;
      if (eye.y <= current.y) return;
      placeMirror(camera, current.y);

      const shown = strength.value;
      const { autoUpdate, needsUpdate } = renderer.shadowMap;
      const before = renderer.getRenderTarget();
      strength.value = 0;
      uniforms.uReflectMap.value = BLANK;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, mirror);
      renderer.setRenderTarget(before);
      renderer.shadowMap.autoUpdate = autoUpdate;
      renderer.shadowMap.needsUpdate = needsUpdate;
      uniforms.uReflectMap.value = target.texture;
      strength.value = shown;
    },
    setSize,
    dispose() {
      uniforms.uReflectMap.value = BLANK;
      uniforms.uReflectStrength.value = 0;
      target.dispose();
    },
  };
}
