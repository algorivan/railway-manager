import * as THREE from 'three';
import type { AssetRegistry3D } from './assetRegistry';
import type { StationPlatform3D } from './stationPlans';

/** Station hall above the tracks. Its model has only outer walls: piers and stairs follow the platforms. */
export interface OverTrackHall {
  /** Half of the hall's length along the tracks. */
  halfLengthM: number;
  undersideY: number;
}

const PLATFORM_Y = 1.02;
const PIER_STEP_M = 11;
/** Foot and head of the stairs along the platform. */
const STAIRS_Z: readonly [number, number] = [6, 20];
const STAIR_WIDTH_M = 2.6;

/** Adds piers and one flight of stairs with glass sides on every platform below the hall. */
export function addOverTrackHallSupports(
  root: THREE.Group,
  registry: AssetRegistry3D,
  platforms: readonly StationPlatform3D[],
  { halfLengthM, undersideY }: OverTrackHall
): void {
  const pierMat = registry.getStdMaterial('st:hall-pier', { color: '#b9bab6', roughness: 0.88 });
  const stairMat = registry.getStdMaterial('st:hall-stairs', { color: '#6b747b', roughness: 0.6, metalness: 0.3 });
  const glassMat = registry.getStdMaterial('st:hall-stair-glass', {
    color: '#a9c6d0',
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.45,
  });

  const pierZs: number[] = [];
  for (let z = -halfLengthM + 2; z <= halfLengthM - 2; z += PIER_STEP_M) {
    if (z < STAIRS_Z[0] - 2 || z > STAIRS_Z[1] + 1) pierZs.push(z);
  }
  const height = undersideY - PLATFORM_Y;
  const matrix = new THREE.Matrix4();
  const piers = new THREE.InstancedMesh(registry.getBox(0.8, height, 1.2), pierMat, pierZs.length * platforms.length);
  platforms.forEach((platform, p) => {
    pierZs.forEach((z, i) => {
      matrix.makeTranslation(platform.x, PLATFORM_Y + height / 2, z);
      piers.setMatrixAt(p * pierZs.length + i, matrix);
    });
  });
  piers.castShadow = true;
  piers.computeBoundingSphere();
  root.add(piers);

  const run = STAIRS_Z[1] - STAIRS_Z[0];
  const slope = -Math.atan2(height, run);
  const length = Math.hypot(height, run);
  const center = { y: PLATFORM_Y + height / 2, z: (STAIRS_Z[0] + STAIRS_Z[1]) / 2 };
  const addFlight = (geometry: THREE.BufferGeometry, material: THREE.Material, dx: number, dy: number) => {
    const flights = new THREE.InstancedMesh(geometry, material, platforms.length);
    platforms.forEach((platform, p) => {
      matrix.makeRotationX(slope).setPosition(platform.x + dx, center.y + dy, center.z);
      flights.setMatrixAt(p, matrix);
    });
    flights.computeBoundingSphere();
    root.add(flights);
  };
  addFlight(registry.getBox(STAIR_WIDTH_M, 0.35, length), stairMat, 0, -0.15);
  for (const side of [-1, 1]) {
    addFlight(registry.getBox(0.06, 1.0, length), glassMat, (side * STAIR_WIDTH_M) / 2, 0.5);
    addFlight(registry.getBox(0.12, 0.08, length), stairMat, (side * STAIR_WIDTH_M) / 2, 1.05);
  }
}
