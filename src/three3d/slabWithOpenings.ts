import * as THREE from 'three';

/** Outline of a hole in the ground or in a platform: x and z in the scene. */
export type Opening = ReadonlyArray<readonly [number, number]>;

export function rectOpening(x0: number, x1: number, z0: number, z1: number): Opening {
  return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
}

/**
 * Replaces a box where stairs or a pit go down: the same size, place around the middle and texture
 * scale, but with real holes. A slab that is longer than the box keeps the scale of `textureDepth`.
 */
export function buildSlabWithOpenings(
  width: number,
  height: number,
  depth: number,
  openings: readonly Opening[],
  textureDepth = depth
): THREE.BufferGeometry {
  const outline = new THREE.Shape(
    rectOpening(-width / 2, width / 2, -depth / 2, depth / 2).map(([x, z]) => new THREE.Vector2(x, -z))
  );
  outline.holes = openings.map((ring) => new THREE.Path(ring.map(([x, z]) => new THREE.Vector2(x, -z))));
  const slab = new THREE.ExtrudeGeometry(outline, { depth: height, bevelEnabled: false });
  slab.rotateX(-Math.PI / 2);
  slab.translate(0, -height / 2, 0);
  const position = slab.getAttribute('position');
  const uv = slab.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / width + 0.5, 0.5 - position.getZ(i) / textureDepth);
  }
  return slab;
}
