import * as THREE from 'three';
import { getLiveryImage, getLiveryImageRevision } from '../livery/imageStore';
import { getLiveryImageIds, type LiveryRole } from '../livery/model';
import { LIVERY_BANDS, LIVERY_Y, paintLiveryAtlas } from '../livery/painter';
import type { CustomLivery, LiveryVariant } from '../sim/types';
import type { AssetRegistry3D } from './assetRegistry';
import type { ResolvedGraphicsTier } from './graphicsProfile';

const ATLAS_WIDTH: Record<ResolvedGraphicsTier, number> = { low: 512, high: 1024, ultra: 2048 };

/** Parts that show the drawing. Cabs of KRL and doors are separate materials in the models. */
const PAINTED_PARTS = /_(Livery|Door|CabBody|CabAccent|CabSecondary)$/;

const paintKeys = new WeakMap<CustomLivery, { revision: number; key: string }>();

/** Identifies the looks of a livery, including whether its pictures have been loaded yet. */
export function liveryPaintKey(livery: CustomLivery): string {
  const revision = getLiveryImageRevision();
  const known = paintKeys.get(livery);
  if (known?.revision === revision) return known.key;
  const { id: _id, name: _name, ...look } = livery;
  const images = getLiveryImageIds(livery).map((id) => (getLiveryImage(id) ? 1 : 0));
  const key = JSON.stringify([look, images]);
  paintKeys.set(livery, { revision, key });
  return key;
}

/**
 * Adds a second UV set that projects the paint onto the vehicle from both sides. The first set
 * cannot be used: some models have the walls swapped in it, which would mirror lettering. The side
 * comes from the position because the normals of the pressed steel skin point both ways.
 * Call it while doors and wheels are in the pose of the file.
 */
export function ensureLiveryUv(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const matrix = new THREE.Matrix4();
  const point = new THREE.Vector3();
  const parts: Array<{ mesh: THREE.Mesh; body: boolean }> = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const names = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => m?.name ?? '');
    if (names.some((name) => PAINTED_PARTS.test(name))) {
      parts.push({ mesh, body: names.some((name) => name.endsWith('_Livery')) });
    }
  });
  if (parts.every(({ mesh }) => mesh.geometry.getAttribute('uv1'))) return;

  const eachVertex = (mesh: THREE.Mesh, visit: (index: number) => void) => {
    const position = mesh.geometry.getAttribute('position');
    matrix.multiplyMatrices(toRoot, mesh.matrixWorld);
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrix);
      visit(i);
    }
  };
  let front = -Infinity;
  let rear = Infinity;
  for (const { mesh, body } of parts) {
    if (!body) continue;
    eachVertex(mesh, () => {
      front = Math.max(front, point.z);
      rear = Math.min(rear, point.z);
    });
  }
  const length = Math.max(0.01, front - rear);
  const unit = (value: number) => Math.min(0.998, Math.max(0.002, value));
  for (const { mesh } of parts) {
    const uv = new Float32Array(mesh.geometry.getAttribute('position').count * 2);
    eachVertex(mesh, (i) => {
      const down = (LIVERY_Y.max - point.y) / (LIVERY_Y.max - LIVERY_Y.min);
      uv[i * 2] = unit((front - point.z) / length);
      uv[i * 2 + 1] = (point.x < 0 ? LIVERY_BANDS.left : LIVERY_BANDS.right) + unit(down) * LIVERY_BANDS.height;
    });
    mesh.geometry.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
  }
}

/** Settings that make a canvas fit the UVs of `ensureLiveryUv`. */
export function configureLiveryTexture(texture: THREE.Texture): void {
  texture.flipY = false; // glTF convention
  texture.channel = 1;
  texture.colorSpace = THREE.SRGBColorSpace;
}

export function getLiveryPaintTexture(
  registry: AssetRegistry3D,
  livery: CustomLivery,
  variant: LiveryVariant,
  role: LiveryRole,
  tier: ResolvedGraphicsTier
): THREE.CanvasTexture | null {
  const width = ATLAS_WIDTH[tier];
  const texture = registry.getSignTexture(
    `rs:paint:${role}:${width}:${liveryPaintKey(livery)}`,
    width,
    width / 2,
    (ctx, w, h) => paintLiveryAtlas(ctx, w, h, variant, role, getLiveryImage)
  );
  if (texture) configureLiveryTexture(texture);
  return texture;
}

/** Repaints one exported material; returns null when the paint does not affect it. */
export function applyLiveryPaint(
  source: THREE.MeshStandardMaterial,
  variant: LiveryVariant,
  map: THREE.Texture | null
): THREE.MeshStandardMaterial | null {
  if (source.name.endsWith('_Roof')) {
    const roof = source.clone();
    roof.color.set(variant.roofColor);
    return roof;
  }
  if (!map || !PAINTED_PARTS.test(source.name)) return null;
  const painted = source.clone();
  painted.map = map;
  painted.color.set('#ffffff');
  // The packed map holds the metalness of the factory finish, so the player's finish replaces it
  painted.metalnessMap = null;
  painted.roughnessMap = null;
  const stainless = variant.finish === 'stainless';
  painted.metalness = stainless ? 0.62 : 0.06;
  painted.roughness = stainless ? 0.34 : 0.42;
  return painted;
}
