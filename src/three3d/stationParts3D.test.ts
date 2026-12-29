import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AssetRegistry3D } from './assetRegistry';
import { getTurntableOpening, planDepotYard } from './depotYard3D';
import { getTunnelOpenings, getTunnelZone, planPlatformTunnel } from './platformTunnel3D';
import { buildSlabWithOpenings, rectOpening } from './slabWithOpenings';
import { getExtraModels, getStationPlan, type StationPlatform3D } from './stationPlans';
import { addTrackBranches, connectingTrack, straightTrack } from './trackBranches3D';

const PLATFORMS = [-5.4, 5, 18.5].map((x): StationPlatform3D => ({ x, width: 5.4, isSide: false, tracks: [1] }));

describe('models beside the station of Malang', () => {
  it.each(getExtraModels(getStationPlan('ML')))('%s stays within the station size budget', (model) => {
    expect(statSync(resolve(process.cwd(), `public/models/stations/${model}.glb`)).size).toBeLessThan(650 * 1024);
  });
});

describe('slab with openings', () => {
  it('keeps the size of the box and leaves the opening free', () => {
    const slab = buildSlabWithOpenings(10, 1, 40, [rectOpening(-1, 1, 5, 9)]);
    slab.computeBoundingBox();
    expect(slab.boundingBox?.min.toArray()).toEqual([-5, -0.5, -20]);
    expect(slab.boundingBox?.max.toArray()).toEqual([5, 0.5, 20]);
    const mesh = new THREE.Mesh(slab, new THREE.MeshBasicMaterial());
    const down = new THREE.Vector3(0, -1, 0);
    const hits = (x: number, z: number) => new THREE.Raycaster(new THREE.Vector3(x, 5, z), down).intersectObject(mesh).length;
    expect(hits(0.3, 7)).toBe(0);
    expect(hits(0.3, -7)).toBeGreaterThan(0);
  });
});

describe('platform tunnel', () => {
  const tunnel = { model: 'tunnel', z: 11 };

  it('joins the stairs of all platforms without gaps', () => {
    const plan = planPlatformTunnel(PLATFORMS);
    expect(plan.TunnelStairs.map((p) => p.x)).toEqual(PLATFORMS.map((p) => p.x));
    const pieces = [
      ...plan.TunnelStairs.map(({ x }) => [x - 1.35, x + 1.35]),
      ...plan.TunnelPassage.map(({ x, scaleX }) => [x - 2 * scaleX, x + 2 * scaleX]),
    ].sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < pieces.length; i++) expect(pieces[i][0]).toBeCloseTo(pieces[i - 1][1], 6);
    expect(plan.TunnelEnd.map((p) => p.x)).toEqual([pieces[0][0], pieces[pieces.length - 1][1]]);
  });

  it('opens every platform inside its stretch for stairs', () => {
    const [from, to] = getTunnelZone(tunnel);
    const openings = getTunnelOpenings(PLATFORMS, tunnel);
    expect(openings).toHaveLength(PLATFORMS.length);
    for (const [x, z] of openings.flat()) {
      expect(z >= from && z <= to).toBe(true);
      expect(PLATFORMS.some((p) => Math.abs(x - p.x) < p.width / 2)).toBe(true);
    }
  });
});

describe('depot yard', () => {
  // Without freight yard, and with the widest one
  it.each([[32.8, 38.8], [32.8, 71.3]])('connects every track (depot at %f, yard up to %f)', (depotX, lastTrackX) => {
    const yard = planDepotYard(depotX, lastTrackX);
    expect(yard.locoX - 17).toBeGreaterThanOrEqual(lastTrackX - 1e-9);
    const isOnTrack = (x: number, z: number, own: number) =>
      Math.abs(x - depotX) < 1e-6 ||
      yard.branches.some(
        (b, i) => i !== own && z <= Math.max(b.fromZ, b.toZ) && z >= Math.min(b.fromZ, b.toZ) && Math.abs(b.xAt(z) - x) < 1e-6
      );
    yard.branches.forEach((branch, i) => {
      const isStub = branch.fromZ > 0 || branch.fromZ === -25;
      const isTurntable = Math.abs(Math.abs(branch.toZ + 150) - 8.5) < 1e-6 || Math.abs(Math.abs(branch.fromZ + 150) - 8.5) < 1e-6;
      if (!isStub && !isTurntable) expect(isOnTrack(branch.xAt(branch.fromZ), branch.fromZ, i)).toBe(true);
      if (!isTurntable) expect(isOnTrack(branch.xAt(branch.toZ), branch.toZ, i)).toBe(true);
    });
    for (const { x, z } of yard.switches) expect(isOnTrack(x, z, -1)).toBe(true);
    const opening = getTurntableOpening(yard);
    for (const [x, z] of opening) expect(Math.hypot(x - yard.locoX, z + 150)).toBeCloseTo(8.5, 5);
  });
});

describe('track branches', () => {
  it('leaves and joins the other track in its direction', () => {
    const curve = connectingTrack(0, 10, 5, 50);
    expect(curve.xAt(10)).toBe(0);
    expect(curve.xAt(50)).toBe(5);
    expect(curve.xAt(10.5)).toBeLessThan(0.01);
    expect(curve.xAt(49.5)).toBeGreaterThan(4.99);
  });

  it('draws all branches together, whatever their number', () => {
    const count = (branches: number) => {
      const root = new THREE.Group();
      const registry = new AssetRegistry3D();
      addTrackBranches(
        root,
        registry,
        Array.from({ length: branches }, (_, i) => (i % 2 ? connectingTrack(i, 0, i + 5, 40) : straightTrack(i, 0, 40))),
        { corridorLen: 520 }
      );
      return root.children[0].children.length;
    };
    expect(count(1)).toBe(4);
    expect(count(9)).toBe(4);
  });
});
