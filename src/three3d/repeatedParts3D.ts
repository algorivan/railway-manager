import * as THREE from 'three';

export interface PartPlacement {
  x: number;
  /** Stretch across the tracks, so that a row of parts fills a gap exactly. Never negative: that shows back faces. */
  scaleX: number;
}

/**
 * Repeats named parts of a model along X, one draw call for each material of a part.
 * `replacements` swaps materials of the model by name.
 */
export function addRepeatedParts(
  root: THREE.Group,
  parts: THREE.Group,
  plan: Readonly<Record<string, readonly PartPlacement[]>>,
  z: number,
  replacements: Readonly<Record<string, THREE.Material>> = {}
): void {
  parts.updateMatrixWorld(true);
  const placement = new THREE.Matrix4();
  const matrix = new THREE.Matrix4();
  for (const [name, places] of Object.entries(plan)) {
    if (places.length === 0) continue;
    parts.getObjectByName(name)?.traverse((node) => {
      if (!(node instanceof THREE.Mesh) || Array.isArray(node.material)) return;
      const material = replacements[(node.material as THREE.Material).name] ?? (node.material as THREE.Material);
      const copies = new THREE.InstancedMesh(node.geometry, material, places.length);
      places.forEach(({ x, scaleX }, i) => {
        placement.makeScale(scaleX, 1, 1).setPosition(x, 0, z);
        copies.setMatrixAt(i, matrix.multiplyMatrices(placement, node.matrixWorld));
      });
      copies.castShadow = !material.transparent;
      copies.receiveShadow = !material.transparent;
      copies.computeBoundingSphere();
      root.add(copies);
    });
  }
}
