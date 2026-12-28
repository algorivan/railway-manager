import * as THREE from 'three';
import type { AssetRegistry3D } from './assetRegistry';
import type { TrackLayoutSlot } from './types';

/** Splits the tracks of a station by the height of their track bed, ground level first. */
export function groupTracksByLevel(
  trackSlots: ReadonlyMap<number, TrackLayoutSlot>
): Map<number, Map<number, TrackLayoutSlot>> {
  const levels = new Map<number, Map<number, TrackLayoutSlot>>([[0, new Map()]]);
  for (const [trackNo, slot] of trackSlots) {
    const elevationY = slot.elevationY ?? 0;
    let level = levels.get(elevationY);
    if (!level) levels.set(elevationY, (level = new Map()));
    level.set(trackNo, slot);
  }
  return levels;
}

const PIER_SPACING_M = 26;
const PARAPET_H = 1.15;

/** Concrete viaduct along the whole corridor: slab, girders, parapets and portal piers. */
export function addElevatedDeck(
  root: THREE.Group,
  registry: AssetRegistry3D,
  { fromX, toX, topY, lengthM }: { fromX: number; toX: number; topY: number; lengthM: number }
): void {
  const width = toX - fromX;
  const centerX = (fromX + toX) / 2;
  const concrete = registry.getStdMaterial('deck:concrete', { color: '#bdb9b0', roughness: 0.9 });
  const shaded = registry.getStdMaterial('deck:soffit', { color: '#9d9a93', roughness: 0.94 });

  const add = (w: number, h: number, d: number, x: number, y: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(registry.getBox(w, h, d), material);
    mesh.position.set(x, y, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  };
  add(width, 0.5, lengthM, centerX, topY - 0.3, concrete);
  for (let i = 0; i < 5; i++) {
    add(0.9, 1.1, lengthM, fromX + 2 + ((width - 4) * i) / 4, topY - 1.1, shaded);
  }
  for (const x of [fromX, toX]) add(0.34, PARAPET_H + 0.5, lengthM, x, topY + PARAPET_H / 2 - 0.25, concrete);

  const pierCount = Math.floor(lengthM / PIER_SPACING_M) + 1;
  const capH = 1.3;
  const pierH = topY - 1.65 - capH;
  const caps = new THREE.InstancedMesh(registry.getBox(width - 1, capH, 1.9), concrete, pierCount);
  const piers = new THREE.InstancedMesh(registry.getBox(1.7, pierH, 1.7), concrete, pierCount * 3);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < pierCount; i++) {
    const z = (i - (pierCount - 1) / 2) * PIER_SPACING_M;
    caps.setMatrixAt(i, matrix.makeTranslation(centerX, topY - 1.65 - capH / 2, z));
    [-1, 0, 1].forEach((side, k) => {
      piers.setMatrixAt(i * 3 + k, matrix.makeTranslation(centerX + side * (width / 2 - 2.6), pierH / 2, z));
    });
  }
  for (const mesh of [caps, piers]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
}
