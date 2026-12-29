import * as THREE from 'three';

/** Nodes that keep their own transform, or that some views hide, so they are never merged. */
const SEPARATE_NODE = /^(WheelSet_|Door_|Vestibule_|Pantograph_|Interior_|bogie_)/;

export const DOORS_CLOSED_NAME = 'DoorsClosed';

interface MergeSource {
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
}

/** Concatenates meshes that share a material. Quantized and interleaved inputs become plain floats. */
function mergeSources(sources: readonly MergeSource[]): THREE.BufferGeometry {
  let vertexCount = 0;
  let indexCount = 0;
  for (const { geometry } of sources) {
    vertexCount += geometry.attributes.position.count;
    indexCount += geometry.index?.count ?? geometry.attributes.position.count;
  }
  const position = new Float32Array(vertexCount * 3);
  const normal = new Float32Array(vertexCount * 3);
  const uv = new Float32Array(vertexCount * 2);
  const color = sources.every(({ geometry }) => geometry.attributes.color)
    ? new Float32Array(vertexCount * 3)
    : null;
  const index = vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);

  const v = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3();
  let vertex = 0;
  let cursor = 0;
  for (const { geometry, matrix } of sources) {
    const { position: srcPosition, normal: srcNormal, uv: srcUv, color: srcColor } = geometry.attributes;
    normalMatrix.getNormalMatrix(matrix);
    for (let i = 0; i < srcPosition.count; i++) {
      const at = (vertex + i) * 3;
      v.fromBufferAttribute(srcPosition, i).applyMatrix4(matrix).toArray(position, at);
      if (srcNormal) v.fromBufferAttribute(srcNormal, i).applyNormalMatrix(normalMatrix).toArray(normal, at);
      if (srcUv) {
        uv[(vertex + i) * 2] = srcUv.getX(i);
        uv[(vertex + i) * 2 + 1] = srcUv.getY(i);
      }
      if (color) v.fromBufferAttribute(srcColor, i).toArray(color, at);
    }
    const count = geometry.index?.count ?? srcPosition.count;
    for (let i = 0; i < count; i++) index[cursor + i] = vertex + (geometry.index?.getX(i) ?? i);
    vertex += srcPosition.count;
    cursor += count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (color) merged.setAttribute('color', new THREE.BufferAttribute(color, 3));
  merged.setIndex(new THREE.BufferAttribute(index, 1));
  return merged;
}

/** One mesh per material from `roots`, in the local space of `scene`. */
function mergeByMaterial(
  scene: THREE.Object3D,
  roots: readonly THREE.Object3D[],
  name: string
): THREE.Mesh[] {
  const toScene = scene.matrixWorld.clone().invert();
  const groups = new Map<THREE.Material, { sources: MergeSource[]; template: THREE.Mesh }>();
  for (const root of roots) {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      let group = groups.get(mesh.material);
      if (!group) {
        group = { sources: [], template: mesh };
        groups.set(mesh.material, group);
      }
      group.sources.push({
        geometry: mesh.geometry,
        matrix: new THREE.Matrix4().multiplyMatrices(toScene, mesh.matrixWorld),
      });
    });
  }
  return Array.from(groups, ([material, { sources, template }], i) => {
    const mesh = new THREE.Mesh(mergeSources(sources), material);
    mesh.name = `${name}_${i}`;
    mesh.castShadow = template.castShadow;
    mesh.receiveShadow = template.receiveShadow;
    return mesh;
  });
}

/**
 * Cuts the draw calls of a freshly loaded vehicle. Fixed parts are merged per material. The door
 * leaves also get a merged copy that is drawn while they are closed, which is nearly always, so
 * the separately moving leaves only cost draw calls during a stop.
 */
export function optimizeRollingStockTemplate(scene: THREE.Group): void {
  scene.updateMatrixWorld(true);
  const isSeparate = (obj: THREE.Object3D) => SEPARATE_NODE.test(obj.name);
  const fixed = scene.children.filter((obj) => {
    let separate = false;
    obj.traverse((o) => (separate ||= isSeparate(o)));
    return !separate;
  });
  const leaves = scene.children.filter((obj) => obj.name.startsWith('Door_'));

  const mergedFixed = mergeByMaterial(scene, fixed, 'Static');
  const mergedDoors = mergeByMaterial(scene, leaves, DOORS_CLOSED_NAME);
  for (const root of fixed) {
    // Attachment points have no mesh and stay where they are
    let hasMesh = false;
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      hasMesh = true;
      mesh.geometry.dispose();
    });
    if (hasMesh) scene.remove(root);
  }
  if (mergedFixed.length > 0) scene.add(...mergedFixed);
  if (mergedDoors.length > 0) scene.add(...mergedDoors);
  for (const obj of scene.children) {
    if (/^(Door_|Vestibule_)/.test(obj.name)) obj.visible = false;
  }
}
