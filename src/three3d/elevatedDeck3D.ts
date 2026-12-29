import * as THREE from 'three';
import type { AssetRegistry3D } from './assetRegistry';
import { buildSlabWithOpenings, type Opening } from './slabWithOpenings';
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

interface TracksBelow {
  /** Middle lines of the ground tracks at Z. */
  trackXsAt: (z: number) => number[];
  /** Middles of the ground platforms, where the piers stand if there are any. */
  platformXs: readonly number[];
  platformHalfLengthM: number;
  /** The station building carries the deck this far to both sides of its middle. */
  buildingHalfLengthM: number;
}

const PIER_CLEARANCE_M = 2.6;
const MAX_PIER_SPAN_M = 16;

/** Places for the piers of one row between the tracks below, from edge to edge of the deck. */
export function findPierXs(fromX: number, toX: number, z: number, below: TracksBelow): number[] {
  const onPlatforms = below.platformXs.filter((x) => x > fromX && x < toX);
  if (Math.abs(z) <= below.platformHalfLengthM && onPlatforms.length > 1) return onPlatforms;
  const tracks = below.trackXsAt(z);
  const free: number[] = [];
  for (let x = fromX + 1; x <= toX - 1; x += 0.25) {
    if (tracks.every((track) => Math.abs(track - x) >= PIER_CLEARANCE_M)) free.push(x);
  }
  if (free.length === 0) return [];
  const piers = [free[0]];
  const last = free[free.length - 1];
  while (last - piers[piers.length - 1] > 5) {
    const from = piers[piers.length - 1];
    const next = free.filter((x) => x > from + 5 && x <= from + MAX_PIER_SPAN_M);
    piers.push(next.length > 0 ? next[next.length - 1] : free.find((x) => x > from + 5)!);
  }
  return piers;
}

/** Concrete viaduct along the whole corridor: slab, girders, parapets and portal piers. */
export function addElevatedDeck(
  root: THREE.Group,
  registry: AssetRegistry3D,
  { fromX, toX, topY, lengthM, below, girderXs, openings = [] }: {
    fromX: number;
    toX: number;
    topY: number;
    lengthM: number;
    /** Set where the deck runs above other tracks. */
    below?: TracksBelow;
    girderXs?: readonly number[];
    /** Holes for stairs and escalators. */
    openings?: readonly Opening[];
  }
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
  if (openings.length > 0) {
    const local = openings.map((ring): Opening => ring.map(([x, z]) => [x - centerX, z]));
    const slab = new THREE.Mesh(
      registry.getGeometry(`deck:open:${centerX}:${width}:${lengthM}`, () => buildSlabWithOpenings(width, 0.5, lengthM, local)),
      concrete
    );
    slab.position.set(centerX, topY - 0.3, 0);
    slab.castShadow = true;
    slab.receiveShadow = true;
    root.add(slab);
  } else {
    add(width, 0.5, lengthM, centerX, topY - 0.3, concrete);
  }
  for (const x of girderXs ?? [0, 1, 2, 3, 4].map((i) => fromX + 2 + ((width - 4) * i) / 4)) {
    add(0.9, 1.1, lengthM, x, topY - 1.1, shaded);
  }
  for (const x of [fromX, toX]) add(0.34, PARAPET_H + 0.5, lengthM, x, topY + PARAPET_H / 2 - 0.25, concrete);

  const rowCount = Math.floor(lengthM / PIER_SPACING_M) + 1;
  const rows = Array.from({ length: rowCount }, (_, i) => (i - (rowCount - 1) / 2) * PIER_SPACING_M)
    .filter((z) => !below || Math.abs(z) > below.buildingHalfLengthM)
    .map((z) => ({ z, xs: below ? findPierXs(fromX, toX, z, below) : [-1, 0, 1].map((side) => centerX + side * (width / 2 - 2.6)) }));
  const capH = 1.3;
  const pierH = topY - 1.65 - capH;
  const caps = new THREE.InstancedMesh(registry.getBox(width - 1, capH, 1.9), concrete, rows.length);
  const piers = new THREE.InstancedMesh(registry.getBox(below ? 1.4 : 1.7, pierH, 1.7), concrete, rows.reduce((sum, row) => sum + row.xs.length, 0));
  const matrix = new THREE.Matrix4();
  let pierIndex = 0;
  rows.forEach(({ z, xs }, i) => {
    caps.setMatrixAt(i, matrix.makeTranslation(centerX, topY - 1.65 - capH / 2, z));
    for (const x of xs) piers.setMatrixAt(pierIndex++, matrix.makeTranslation(x, pierH / 2, z));
  });
  for (const mesh of [caps, piers]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
}
