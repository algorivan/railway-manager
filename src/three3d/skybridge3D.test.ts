import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createNewGame } from '../sim/engine';
import { AssetRegistry3D } from './assetRegistry';
import { addSkybridge, getSkybridgeZone, planSkybridge } from './skybridge3D';
import { getStationPlan } from './stationPlans';
import { computeStationTrackLayout } from './stationScene3D';

const plan = getStationPlan('ML')!;
const skybridge = plan.skybridge!;

function layoutOf(platformCount: number, freightLevel: number) {
  const { stations } = createNewGame({
    name: 'Uji',
    code: 'UJI',
    primaryColor: '#005a9c',
    accentColor: '#ec7d00',
    tempoMode: 'easy',
    startingHub: 'west',
    createdAtRealMs: 0,
  });
  const layout = computeStationTrackLayout({ ...stations.ML, platformCount }, false, freightLevel);
  return { ...layout, farSideX: layout.farSideX! };
}

describe('bridge of Malang', () => {
  it.each([
    [2, 0],
    [3, 0],
    [4, 0],
    [4, 3],
    [6, 1],
    [10, 3],
  ])('with %i tracks and freight level %i reaches every platform and the far building without a gap', (tracks, freight) => {
    const layout = layoutOf(tracks, freight);
    const parts = planSkybridge(layout, skybridge.reachM);
    const pieces = [
      ...parts.BridgeBay.map(({ x, scaleX }) => [x - 2.25 * scaleX, x + 2.25 * scaleX]),
      ...parts.BridgePortal.map(({ x }) => [x - 2.2, x + 2.2]),
    ].sort((a, b) => a[0] - b[0]);
    expect(pieces[0][0]).toBeCloseTo(parts.BridgeEnd[0].x);
    for (let i = 1; i < pieces.length; i++) expect(pieces[i][0]).toBeCloseTo(pieces[i - 1][1]);
    expect(pieces[pieces.length - 1][1]).toBeCloseTo(layout.farSideX + skybridge.reachM);
    for (const { scaleX } of parts.BridgeBay) expect(Math.abs(scaleX - 1)).toBeLessThan(0.35);
    expect(parts.BridgeEscalator.map(({ x }) => x)).toEqual(layout.platforms.map(({ x }) => x));
  });

  it.each([
    [4, 0],
    [4, 3],
    [10, 3],
  ])('with %i tracks and freight level %i keeps every support clear of the tracks', (tracks, freight) => {
    const layout = layoutOf(tracks, freight);
    const { BridgePier, BridgeEscalator } = planSkybridge(layout, skybridge.reachM);
    expect(BridgePier.length).toBeGreaterThan(0);
    for (const { x: trackX } of layout.trackSlots.values()) {
      for (const { x } of BridgePier) expect(Math.abs(x - trackX)).toBeGreaterThan(2.5);
      // Half the width of the escalators plus half a train
      for (const { x } of BridgeEscalator) expect(Math.abs(x - trackX)).toBeGreaterThan(2.1 + 1.6);
    }
  });

  it('has no platform canopy where the escalators go up', () => {
    const [from, to] = getSkybridgeZone(skybridge);
    for (const [start, end] of plan.canopySpans!) expect(end <= from || start >= to).toBe(true);
  });

  it('draws each part once for each material, however many bays there are', () => {
    const parts = new THREE.Group();
    for (const name of ['BridgeBay', 'BridgePortal', 'BridgeEscalator', 'BridgeEnd', 'BridgePier']) {
      const part = new THREE.Group();
      part.name = name;
      part.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
      parts.add(part);
    }
    const root = new THREE.Group();
    const layout = layoutOf(4, 0);
    addSkybridge(root, new AssetRegistry3D(), parts, layout, skybridge);
    const meshes = root.children[0].children as THREE.InstancedMesh[];
    expect(meshes).toHaveLength(5);
    expect(meshes[0].count).toBe(planSkybridge(layout, skybridge.reachM).BridgeBay.length);
  });

  it('ships its model within the station size budget', () => {
    const path = resolve(process.cwd(), `public/models/stations/${skybridge.model}.glb`);
    expect(statSync(path).size).toBeLessThan(650 * 1024);
  });
});
