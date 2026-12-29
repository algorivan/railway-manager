import * as THREE from 'three';
import type { AssetRegistry3D } from './assetRegistry';
import { getTrackMaterials } from './proceduralTextures';

const HALF_GAUGE_M = 1.067 / 2;
const SLEEPER_STEP_M = 0.85;
const CURVE_STEP_M = 1.6;

/** Track beside the straight ones of the platforms: its middle X for every Z from `fromZ` to `toZ`. */
export interface TrackBranch {
  fromZ: number;
  toZ: number;
  xAt: (z: number) => number;
}

export interface TrackSwitch {
  x: number;
  z: number;
  /** Side of the point machine. */
  side: -1 | 1;
}

export function straightTrack(x: number, fromZ: number, toZ: number): TrackBranch {
  return { fromZ, toZ, xAt: () => x };
}

/** Curve that leaves one track and runs into another without a kink at either end. */
export function connectingTrack(fromX: number, fromZ: number, toX: number, toZ: number): TrackBranch {
  return {
    fromZ,
    toZ,
    xAt: (z) => fromX + (toX - fromX) * THREE.MathUtils.smoothstep((z - fromZ) / (toZ - fromZ), 0, 1),
  };
}

interface PathPoint {
  x: number;
  z: number;
  /** Unit vector to the right of the direction of travel. */
  rightX: number;
  rightZ: number;
  distance: number;
}

function samplePath({ fromZ, toZ, xAt }: TrackBranch, stepM: number): PathPoint[] {
  const count = Math.max(1, Math.round(Math.abs(toZ - fromZ) / stepM));
  const direction = Math.sign(toZ - fromZ);
  const points: PathPoint[] = [];
  let distance = 0;
  for (let i = 0; i <= count; i++) {
    const z = fromZ + ((toZ - fromZ) * i) / count;
    const x = xAt(z);
    const slope = (xAt(z + 0.2) - xAt(z - 0.2)) / 0.4;
    const length = Math.hypot(slope, 1);
    const before = points[i - 1];
    if (before) distance += Math.hypot(x - before.x, z - before.z);
    points.push({ x, z, rightX: -direction / length, rightZ: (direction * slope) / length, distance });
  }
  return points;
}

/** Sweeps an open cross-section of [offset to the right, height] points along the path. */
function sweep(
  positions: number[],
  uvs: number[],
  path: readonly PathPoint[],
  section: ReadonlyArray<readonly [number, number]>,
  uvLength: number
): void {
  for (let i = 1; i < path.length; i++) {
    for (let k = 1; k < section.length; k++) {
      const corner = (point: PathPoint, j: number) => {
        const [offset, y] = section[j];
        positions.push(point.x + point.rightX * offset, y, point.z + point.rightZ * offset);
        uvs.push(j / (section.length - 1), point.distance / uvLength);
      };
      corner(path[i - 1], k - 1);
      corner(path[i - 1], k);
      corner(path[i], k);
      corner(path[i - 1], k - 1);
      corner(path[i], k);
      corner(path[i], k - 1);
    }
  }
}

const boxSection = (offset: number, halfWidth: number, bottom: number, top: number) =>
  [
    [offset - halfWidth, bottom],
    [offset - halfWidth, top],
    [offset + halfWidth, top],
    [offset + halfWidth, bottom],
  ] as const;

/**
 * Adds curved and side tracks that look like the straight ones: one mesh each for ballast, rail
 * feet, rail heads and sleepers, however many branches there are.
 */
export function addTrackBranches(
  root: THREE.Group,
  registry: AssetRegistry3D,
  branches: readonly TrackBranch[],
  { corridorLen, elevationY = 0, switches = [] }: {
    corridorLen: number;
    elevationY?: number;
    switches?: readonly TrackSwitch[];
  }
): void {
  if (branches.length === 0) return;
  const { ballastMat, sleeperGeo, sleeperMat, railFootMat, railHeadMat } = getTrackMaterials(
    registry,
    corridorLen,
    elevationY > 0
  );
  const group = new THREE.Group();
  group.name = 'station:track-branches';
  group.position.y = elevationY;

  const layers = {
    // A little below the straight beds, so that the two do not flicker where they meet
    ballast: { material: ballastMat, positions: [] as number[], uvs: [] as number[] },
    foot: { material: railFootMat, positions: [] as number[], uvs: [] as number[] },
    head: { material: railHeadMat, positions: [] as number[], uvs: [] as number[] },
  };
  const sleepers: PathPoint[] = [];
  for (const branch of branches) {
    const isStraight = branch.xAt(branch.fromZ) === branch.xAt(branch.toZ);
    const path = samplePath(branch, isStraight ? 12 : CURVE_STEP_M);
    const { ballast, foot, head } = layers;
    sweep(ballast.positions, ballast.uvs, path, [[-1.92, -0.04], [-1.42, 0.15], [1.42, 0.15], [1.92, -0.04]], corridorLen);
    for (const offset of [-HALF_GAUGE_M, HALF_GAUGE_M]) {
      sweep(foot.positions, foot.uvs, path, boxSection(offset, 0.065, 0.17, 0.213), corridorLen);
      sweep(foot.positions, foot.uvs, path, boxSection(offset, 0.023, 0.2, 0.28), corridorLen);
      sweep(head.positions, head.uvs, path, boxSection(offset, 0.0375, 0.274, 0.314), corridorLen);
    }
    sleepers.push(...samplePath(branch, SLEEPER_STEP_M));
  }
  for (const { material, positions, uvs } of Object.values(layers)) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const placed = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleepers.length);
  const dummy = new THREE.Object3D();
  sleepers.forEach(({ x, z, rightX, rightZ }, i) => {
    dummy.position.set(x, 0.134, z);
    dummy.rotation.y = Math.atan2(-rightZ, rightX);
    dummy.updateMatrix();
    placed.setMatrixAt(i, dummy.matrix);
  });
  placed.receiveShadow = true;
  placed.computeBoundingSphere();
  group.add(placed);

  addSwitchGear(group, registry, switches, railFootMat);
  root.add(group);
}

/** Overhead wires that follow curved tracks, as one mesh. */
export function addWireBranches(root: THREE.Group, material: THREE.Material, branches: readonly TrackBranch[], y: number): void {
  if (branches.length === 0) return;
  const positions: number[] = [];
  const uvs: number[] = [];
  const half = 0.016;
  for (const branch of branches) {
    sweep(positions, uvs, samplePath(branch, CURVE_STEP_M * 2), [[-half, y - half], [-half, y + half], [half, y + half], [half, y - half], [-half, y - half]], 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  root.add(new THREE.Mesh(geometry, material));
}

/** Point machine, throw rod, check rails and the round target beside every switch. */
function addSwitchGear(
  group: THREE.Group,
  registry: AssetRegistry3D,
  switches: readonly TrackSwitch[],
  steel: THREE.Material
): void {
  if (switches.length === 0) return;
  const machineMat = registry.getStdMaterial('st:switch-machine', { color: '#3a4249', roughness: 0.55, metalness: 0.4 });
  const targetMat = registry.getStdMaterial('st:switch-target', { color: '#e7b52c', roughness: 0.55 });
  const parts: Array<[THREE.BufferGeometry, THREE.Material, number, number, number]> = [
    [registry.getBox(0.8, 0.34, 0.54), machineMat, 1.75, 0.27, 0],
    [registry.getBox(1.9, 0.05, 0.07), steel, 0.85, 0.2, 0],
    [registry.getBox(0.06, 1.2, 0.06), machineMat, 2.3, 0.75, 0],
    [registry.getCylinder(0.24, 0.24, 0.05, 14), targetMat, 2.3, 1.4, 0],
    [registry.getBox(0.05, 0.09, 3.4), steel, -0.44, 0.26, 0],
    [registry.getBox(0.05, 0.09, 3.4), steel, 0.44, 0.26, 0],
  ];
  const dummy = new THREE.Object3D();
  parts.forEach(([geometry, material, dx, y, dz], index) => {
    const copies = new THREE.InstancedMesh(geometry, material, switches.length);
    switches.forEach(({ x, z, side }, i) => {
      dummy.position.set(x + side * dx, y, z + dz);
      dummy.rotation.x = index === 3 ? Math.PI / 2 : 0; // the target faces along the track
      dummy.updateMatrix();
      copies.setMatrixAt(i, dummy.matrix);
    });
    copies.castShadow = true;
    copies.computeBoundingSphere();
    group.add(copies);
  });
}
