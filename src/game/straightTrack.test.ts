import { describe, expect, it } from 'vitest';
import {
  assignTrainsetToRouteAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  tickSimulation,
} from '../sim/engine';
import { getRecommendedFares } from '../sim/economy';
import type { GameState, Trainset } from '../sim/types';
import {
  getCachedStationEmplasemen,
  resolveStationDeckForSegment,
  sampleTrainUnitWithTrackSwitch,
} from './stationEmplasemen2D';

/** Sandbox game with the whole network open */
function makeOpenNetwork(): GameState {
  const g = createNewGame(
    {
      name: 'Jalur Lurus',
      code: 'JL',
      primaryColor: '#005a9c',
      accentColor: '#ec7d00',
      tempoMode: 'easy',
      startingHub: 'west',
      gameMode: 'sandbox',
      createdAtRealMs: 1_700_000_000_000,
    },
    1_700_000_000_000,
    2026
  );
  const open = <T extends { unlocked: boolean }>(items: Record<string, T>) =>
    Object.fromEntries(Object.entries(items).map(([id, item]) => [id, { ...item, unlocked: true }]));
  return { ...g, cash: 1e12, stations: open(g.stations), segments: open(g.segments) };
}

/**
 * Runs one non-stop train from end to end and returns, per station it passes, how far it moved sideways
 * beyond what it takes to get from the track it came in on to the track it left on.
 */
function measureDetours(
  network: GameState,
  fromId: string,
  toId: string,
  commuter: boolean
): Array<{ stationId: string; detour: number }> {
  let g = createRouteAction(network, {
    name: 'Uji Langsung',
    fromId,
    toId,
    fares: getRecommendedFares(100),
    ...(commuter ? { serviceType: 'commuter' as const } : {}),
  });
  const route = Object.values(g.routes)[0];
  g = buyTrainsetAction(g, {
    name: 'Uji',
    livery: 'modern',
    locoSpecId: 'CC206',
    carriageSpecIds: ['K1_EXEC', 'K1_EXEC', 'P_POWER'],
  });
  const trainId = Object.keys(g.trainsets)[0];
  g = assignTrainsetToRouteAction(
    g,
    trainId,
    route.id,
    { slotId: 'out_1', direction: 1, tripNo: 1, departureMin: 360 },
    'manual',
    undefined,
    true
  );
  const { stationIds, segmentIds } = route;
  const train: Trainset = {
    ...g.trainsets[trainId],
    ...(commuter
      ? { locoSpecId: 'KRL_205_TC', carriageSpecIds: ['KRL_205_M', 'KRL_205_M', 'KRL_205_M'] }
      : {}),
    routeId: route.id,
    status: 'running',
    direction: 1,
    currentSegmentIndex: 0,
    segmentProgress: 0.02,
    lastStationId: fromId,
    fuelLiters: 4000,
    timerSimSec: 0,
    approachingPlatformTrack: undefined,
    departingPlatformTrack: undefined,
    assignedPlatformTrack: null,
  };
  let state: GameState = {
    ...g,
    routes: { [route.id]: { ...g.routes[route.id], stopStationIds: [fromId, toId] } },
    trainsets: { [trainId]: train },
  };

  const across = new Map<number, number[]>();
  for (let i = 0; i < 16_000; i++) {
    state = tickSimulation(state, 2, 0, false).state;
    const cur = state.trainsets[trainId];
    if (cur.lastStationId === toId) break;
    if (cur.status !== 'running') continue;
    const at = cur.currentSegmentIndex + (cur.segmentProgress > 0.5 ? 1 : 0);
    if (at === 0 || at === stationIds.length - 1) continue;
    const layout = getCachedStationEmplasemen(state, stationIds[at]);
    if (!layout) continue;
    const deck = resolveStationDeckForSegment(
      layout,
      segmentIds[cur.currentSegmentIndex],
      state.routes[route.id]
    );
    const pos = sampleTrainUnitWithTrackSwitch(state, cur, 0, undefined, 0, 0, 0);
    const dx = pos.x - deck.center.x;
    const dy = pos.y - deck.center.y;
    if (Math.abs(dx * deck.cosA + dy * deck.sinA) > deck.outerThroatHalfLen) continue;
    const samples = across.get(at) ?? [];
    samples.push(dy * deck.cosA - dx * deck.sinA);
    across.set(at, samples);
  }
  expect(state.trainsets[trainId].lastStationId, `${fromId} to ${toId} must arrive`).toBe(toId);

  return [...across].map(([at, samples]) => {
    const travelled = samples.slice(1).reduce((sum, v, i) => sum + Math.abs(v - samples[i]), 0);
    const needed = Math.abs(samples[samples.length - 1] - samples[0]);
    return { stationId: stationIds[at], detour: travelled - needed };
  });
}

describe('non-stop trains', () => {
  const network = makeOpenNetwork();
  /** One track is 0.36 wide; anything below a quarter of that is the curve of the line itself */
  const TOLERANCE = 0.09;

  it.each([
    ['GMR', 'BD', false],
    ['BD', 'GMR', false],
    ['PSE', 'CN', false],
    ['CN', 'PSE', false],
    ['YK', 'SK', false],
    ['SK', 'YK', false],
    ['CKR', 'MRI', true],
    ['JAKK', 'BOO', true],
    ['BOO', 'JAKK', true],
    ['THB', 'KPB', true],
    ['KPB', 'THB', true],
  ])('run from %s to %s without leaving their track and coming back', (fromId, toId, commuter) => {
    const detours = measureDetours(network, fromId, toId, commuter);
    expect(detours.length).toBeGreaterThan(0);
    expect(detours.filter((d) => d.detour > TOLERANCE)).toEqual([]);
  });

  it('only shift for the track rule of the map at Bekasi on the way to Cikarang', () => {
    const detours = measureDetours(network, 'MRI', 'CKR', true);
    expect(detours.filter((d) => d.detour > TOLERANCE).map((d) => d.stationId)).toEqual(['BKS']);
  });
});
