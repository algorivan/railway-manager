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

const FILE = resolve(process.cwd(), 'public/models/surroundings/JAKK.json');
const data = JSON.parse(readFileSync(FILE, 'utf8')) as StationSurroundings & { attribution: string };

function build(isClear: (x: number, z: number) => boolean) {
  const root = new THREE.Group();
  addStationSurroundings(root, new AssetRegistry3D(), data, {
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

describe('Jakarta Kota surroundings', () => {
  it('ship as a small file that carries its OpenStreetMap credit', () => {
    expect(statSync(FILE).size).toBeLessThan(100 * 1024);
    expect(data.attribution).toContain('OpenStreetMap');
  });

  it('keep buildings and trees off the platforms and the head building', () => {
    const inYard = (x: number, z: number) => x > -10 && x < 85 && z > -195 && z < 280;
    for (const [, , ring] of data.buildings) {
      for (let i = 0; i < ring.length; i += 2) {
        expect(inYard(ring[i] / 10, ring[i + 1] / 10)).toBe(false);
      }
    }
    for (const tree of getSurroundingTrees(data)) expect(inYard(tree.x, tree.z)).toBe(false);
  });

  it('build into few meshes within a phone-friendly triangle count', () => {
    const { meshes, triangles } = build(() => true);
    expect(meshes).toBeLessThanOrEqual(16);
    expect(triangles).toBeLessThan(60_000);
  });

  it('leave out buildings where the yard needs the ground', () => {
    expect(build(() => false).triangles).toBeLessThan(build(() => true).triangles);
  });
});
