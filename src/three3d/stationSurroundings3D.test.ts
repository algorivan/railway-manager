import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AssetRegistry3D } from './assetRegistry';
import {
  addStationSurroundings,
  getSurroundingTrees,
  type StationSurroundings,
} from './stationSurroundings3D';

/** Ground owned by the station itself: x and z from, x and z to. */
const YARDS = {
  JAKK: [-10, -195, 85, 280],
  TPK: [-10, -178, 58, 280],
  MRI: [-29, -90, 95, 85],
  BD: [-26, -125, 66, 72],
  YK: [-30, -75, 80, 114],
  SLO: [-28, -88, 64, 28],
  SMT: [-34, -93, 62, 89],
  SGU: [-47, -38, 72, 69],
  SBI: [-32, -80, 64, 71],
  JNG: [-26, -48, 64, 36],
  BOO: [-30, -45, 78, 45],
  SI: [-24, -34, 64, 34],
  CLP: [-31, -45, 64, 44],
  TNG: [-32, -31, 64, 32],
  BST: [-10, -226, 56, 280],
  ML: [-22, -97, 58, -10],
} as const;
type StationId = keyof typeof YARDS;

const fileOf = (id: StationId) => resolve(process.cwd(), `public/models/surroundings/${id}.json`);
const load = (id: StationId) =>
  JSON.parse(readFileSync(fileOf(id), 'utf8')) as StationSurroundings & { attribution: string };

function build(id: StationId, isClear: (x: number, z: number) => boolean) {
  const root = new THREE.Group();
  addStationSurroundings(root, new AssetRegistry3D(), load(id), {
    isClear,
    nightGlowMaterials: [],
    lampLightMaterials: [],
  });
  let triangles = 0;
  let meshes = 0;
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    meshes++;
    const geometry = node.geometry as THREE.BufferGeometry;
    const count = (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
    triangles += count * (node instanceof THREE.InstancedMesh ? node.count : 1);
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.array.length; i++) {
      if (!Number.isFinite(position.array[i])) throw new Error(`${node.name} has a broken vertex`);
    }
  });
  return { triangles, meshes };
}

describe.each(Object.keys(YARDS) as StationId[])('surroundings of %s', (id) => {
  const data = load(id);

  it('ship as a small file that carries its OpenStreetMap credit', () => {
    expect(statSync(fileOf(id)).size).toBeLessThan(100 * 1024);
    expect(data.attribution).toContain('OpenStreetMap');
  });

  it('keep buildings and trees off the platforms and the head building', () => {
    const [x0, z0, x1, z1] = YARDS[id];
    const inYard = (x: number, z: number) => x > x0 && x < x1 && z > z0 && z < z1;
    for (const [, , ring] of data.buildings) {
      for (let i = 0; i < ring.length; i += 2) {
        expect(inYard(ring[i] / 10, ring[i + 1] / 10)).toBe(false);
      }
    }
    for (const tree of getSurroundingTrees(data)) expect(inYard(tree.x, tree.z)).toBe(false);
  });

  it('build into few meshes within a phone-friendly triangle count', () => {
    const { meshes, triangles } = build(id, () => true);
    expect(meshes).toBeLessThanOrEqual(16);
    expect(triangles).toBeLessThan(60_000);
  });

  it('leave out buildings where the yard needs the ground', () => {
    expect(build(id, () => false).triangles).toBeLessThan(build(id, () => true).triangles);
  });
});
