import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AssetRegistry3D } from './assetRegistry';

/** One copy of a part of a kit model. */
export interface PartCopy {
  x: number;
  y?: number;
  z: number;
  /** Turn around the upright axis in radians; at 0 the front of the part looks towards +Z. */
  turn?: number;
  scale?: number;
  /** Colours for the materials of the kit whose names start with `Paint`. */
  tints?: Readonly<Record<string, string>>;
}

export type PartCopies = Readonly<Record<string, readonly PartCopy[]>>;

/** The front of a part that is turned by this angle looks towards (dx, dz). */
export const turnTowards = (dx: number, dz: number) => Math.atan2(dx, dz);

/** Copies this close together along Z share a draw call; farther ones can be left out of view. */
const ZONE_M = 200;

/** Geometry of a mesh as plain floats with the colour in every corner. Every part stands around the origin of its kit. */
function toPlainGeometry(mesh: THREE.Mesh, matrix: THREE.Matrix4, color: THREE.Color): THREE.BufferGeometry {
  const plain = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) {
    const source = mesh.geometry.getAttribute(name);
    const values = new Float32Array(source.count * size);
    for (let i = 0; i < source.count; i++) for (let k = 0; k < size; k++) values[i * size + k] = source.getComponent(i, k);
    plain.setAttribute(name, new THREE.BufferAttribute(values, size));
  }
  const colors = new Float32Array(mesh.geometry.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
  plain.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  plain.setIndex(mesh.geometry.index ? Array.from(mesh.geometry.index.array) : null);
  return plain.applyMatrix4(matrix);
}

/**
 * Repeats the parts of a kit model many times at little cost: all materials of a part that the game
 * does not tint become one mesh with coloured corners, so a part takes one draw call and one more for
 * each tinted material, in every zone along the line. The kit has one shared texture with baked shade.
 */
export function addPartCopies(
  root: THREE.Object3D,
  registry: AssetRegistry3D,
  kit: THREE.Group,
  kitName: string,
  copies: PartCopies
): void {
  kit.updateMatrixWorld(true);
  const white = new THREE.Color('#ffffff');
  const placement = new THREE.Object3D();
  const tint = new THREE.Color();
  for (const [name, places] of Object.entries(copies)) {
    const part = kit.getObjectByName(name);
    if (!part || places.length === 0) continue;
    const zones = new Map<number, PartCopy[]>();
    for (const copy of places) {
      const zone = Math.floor(copy.z / ZONE_M);
      zones.set(zone, [...(zones.get(zone) ?? []), copy]);
    }
    const byPaint = new Map<string, THREE.BufferGeometry[]>();
    let shade: THREE.Texture | null = null;
    part.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const material = node.material as THREE.MeshStandardMaterial;
      const paint = material.name.startsWith('Paint') ? material.name : '';
      shade ??= material.map;
      byPaint.set(paint, [
        ...(byPaint.get(paint) ?? []),
        toPlainGeometry(node, node.matrixWorld, paint ? white : material.color),
      ]);
    });
    const material = registry.getStdMaterial(`kit:${kitName}`, {
      vertexColors: true,
      roughness: 0.82,
      ...(shade ? { map: shade } : {}),
    });
    for (const [paint, pieces] of byPaint) {
      const geometry = registry.getGeometry(`kit:${kitName}:${name}:${paint}`, () => {
        const merged = mergeGeometries(pieces);
        merged.computeBoundingSphere();
        return merged;
      });
      for (const piece of pieces) piece.dispose();
      for (const zone of zones.values()) {
        const mesh = new THREE.InstancedMesh(geometry, material, zone.length);
        mesh.name = `${kitName}:${name}${paint && `:${paint}`}`;
        zone.forEach(({ x, y = 0, z, turn = 0, scale = 1, tints }, i) => {
          placement.position.set(x, y, z);
          placement.rotation.y = turn;
          placement.scale.setScalar(scale);
          placement.updateMatrix();
          mesh.setMatrixAt(i, placement.matrix);
          if (paint) mesh.setColorAt(i, tint.set(tints?.[paint] ?? '#ffffff'));
        });
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        root.add(mesh);
      }
    }
  }
}
