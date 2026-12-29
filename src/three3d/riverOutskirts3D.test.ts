import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createNewGame } from '../sim/engine';
import { planRiverKampung } from './riverKampung3D';
import { ABUTMENT_M, getRimCrossings, planOutskirts, RAIL_BRIDGE_M } from './riverOutskirts3D';
import { countTerraces, FIRST_TERRACE_Y, getValleyHeight, getValleyOpening, riverAt, TERRACE_RISE_M } from './riverValley3D';
import { getStationPlan } from './stationPlans';
import { computeStationTrackLayout } from './stationScene3D';
import { isOnRoad, type StationSurroundings } from './stationSurroundings3D';
import { getUnderpassHeight } from './streetUnderpass3D';
import { planTracksideStalls } from './tracksideStalls3D';
import { planYardThroat } from './yardThroat3D';

const RAIL_X = 4.5;
const data = JSON.parse(readFileSync('public/models/surroundings/ML.json', 'utf8')) as StationSurroundings;
const plan = getStationPlan('ML')!;
const outskirts = plan.outskirts!;
const layout = planOutskirts(outskirts, data.valley!, RAIL_X);

const { stations } = createNewGame({
  name: 'Uji',
  code: 'UJI',
  primaryColor: '#005a9c',
  accentColor: '#ec7d00',
  tempoMode: 'easy',
  startingHub: 'west',
  createdAtRealMs: 0,
});

function throatOf(platformCount: number) {
  const { trackSlots } = computeStationTrackLayout({ ...stations.ML, platformCount }, false);
  const xs = new Map(Array.from(trackSlots, ([track, slot]) => [track, slot.x]));
  return { xs, throat: planYardThroat(xs, plan.throat!, 130, [-260, outskirts.tracksToZ]) };
}

const isInValley = (x: number, z: number) =>
  layout.river.some((point) => Math.hypot(point.x - x, point.z - z) < point.halfWidth);

describe('line south of Malang', () => {
  it.each([3, 4, 5, 6])('brings %i tracks together before the river, without sharp bends', (count) => {
    const { xs, throat } = throatOf(count);
    for (const track of xs.keys()) {
      for (let z = layout.riverZ - 45; z < outskirts.tracksToZ; z += 5) expect(throat.sampleX(track, z)).toBeCloseTo(RAIL_X, 6);
      for (let z = -260; z <= 130; z += 10) expect(throat.sampleX(track, z)).toBe(xs.get(track));
      if (count > 4) continue;
      for (let z = 130; z < 260; z += 2) {
        expect(Math.abs(throat.sampleX(track, z + 2)! - throat.sampleX(track, z)!) / 2).toBeLessThan(0.45);
      }
    }
  });

  it('crosses the whole valley on its bridge', () => {
    const rims = getRimCrossings(getValleyOpening(layout.river), RAIL_X);
    expect(rims).toHaveLength(2);
    for (const rim of rims) {
      const reach = Math.abs(rim - layout.riverZ);
      expect(reach).toBeGreaterThan(RAIL_BRIDGE_M / 2);
      expect(reach).toBeLessThan(RAIL_BRIDGE_M / 2 + ABUTMENT_M);
    }
  });

  it('leaves room for lorries on the street below it', () => {
    expect(getUnderpassHeight(0, 62)).toBeLessThan(-5.2);
    expect(getUnderpassHeight(62, 62)).toBeCloseTo(0);
    const { from, to } = layout.underpass;
    expect(Math.hypot(RAIL_X - (from.x + to.x) / 2, layout.streetZ - (from.y + to.y) / 2)).toBeLessThan(10);
  });

  it('carries the road of the map over the river', () => {
    const { x, z, towards } = outskirts.roadBridge;
    const length = Math.hypot(...towards);
    for (let t = -22; t <= 22; t += 2) {
      expect(isOnRoad(x + (towards[0] / length) * t, z + (towards[1] / length) * t, data.roads)).toBe(true);
    }
  });
});

describe('kampung beside the river', () => {
  const copies = planRiverKampung(layout.river, {
    paint: layout.paint,
    gaps: [[layout.roadS, 11], [layout.glassS, 2.4], [layout.railS, 7.5]],
    isFree: (x) => Math.abs(x - RAIL_X) > 13,
    density: 1,
  });
  const houses = Object.entries(copies).flatMap(([part, list]) => (part.startsWith('House') ? list : []));

  it('fills the terraces on both sides', () => {
    expect(houses.length).toBeGreaterThan(120);
    const levels = [0, 1, 2].map((k) => FIRST_TERRACE_Y + k * TERRACE_RISE_M);
    for (const { y } of houses) expect([0, ...levels].some((level) => Math.abs(level - y!) < 1e-6)).toBe(true);
    for (const level of levels) expect(houses.some(({ y }) => Math.abs(level - y!) < 1e-6)).toBe(true);
  });

  it('never puts houses into each other or below the railway', () => {
    houses.forEach((a, i) => {
      expect(Math.abs(a.x - RAIL_X)).toBeGreaterThan(5);
      for (const b of houses.slice(i + 1)) if (a.y === b.y) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(4.3);
    });
  });

  it('has ground that steps up from the river to the station', () => {
    const { halfWidth } = riverAt(layout.river, layout.glassS);
    expect(countTerraces(halfWidth)).toBe(3);
    const heights = Array.from({ length: Math.ceil(halfWidth) + 1 }, (_, d) => getValleyHeight(d, halfWidth, true));
    heights.slice(1).forEach((y, i) => expect(y).toBeGreaterThanOrEqual(heights[i]));
    expect(heights[heights.length - 1]).toBe(0);
  });
});

describe('stalls beside the rails', () => {
  it('stay clear of every track', () => {
    const { xs, throat } = throatOf(3);
    const tracks = [1, 2, 3];
    const outer = (side: -1 | 1, z: number) => side * Math.max(...tracks.map((track) => side * throat.sampleX(track, z)!));
    const copies = planTracksideStalls(outskirts.stalls, outer, (x, z) => !isInValley(x, z), 1);
    const { Fence, ...stalls } = copies;
    expect(Object.values(stalls).flat().length).toBeGreaterThan(50);
    expect(Object.keys(stalls)).toHaveLength(6);
    for (const { x, z } of Fence) for (const track of xs.keys()) expect(Math.abs(throat.sampleX(track, z)! - x)).toBeGreaterThan(3);
    for (const { x, z } of Object.values(stalls).flat()) {
      for (const track of xs.keys()) expect(Math.abs(throat.sampleX(track, z)! - x)).toBeGreaterThan(6.5);
    }
  });
});

describe('models of the outskirts', () => {
  it.each([
    ['kampung', ['House1', 'House2', 'House3', 'House4', 'House5', 'House6', 'Stairs', 'Umbrellas', 'Railing', 'Bush', 'Tree', 'Rocks']],
    ['bridges', ['RailSpan', 'RailPierA', 'RailPierB', 'RailAbutment', 'RoadBridge', 'GlassBridge', 'StreetBridge']],
    ['stalls', ['CoffeeStall', 'MeatballStall', 'FruitStall', 'RiceStall', 'PhoneStall', 'ThriftStall', 'Fence']],
  ] as const)('%s has every part that the game places', (kind, parts) => {
    const file = readFileSync(`public/models/stations/${outskirts.models[kind]}.glb`);
    expect(file.length).toBeLessThan(650 * 1024);
    const names = (JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))) as { nodes: Array<{ name: string }> }).nodes.map((node) => node.name);
    for (const part of parts) expect(names).toContain(part);
  });
});
