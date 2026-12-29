import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildOrderedRouteArc,
  getAlignedSegmentPolyline,
  getCachedStationEmplasemen,
} from '../game/stationEmplasemen2D';
import {
  assignTrainsetToRouteAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  getRouteSlotCoverageSummary,
  updateRouteScheduleAction,
} from './engine';
import { estimateSegmentBoarding, type SegmentBoardingMemo } from './economy';
import { compactGameState, expandGameState } from './stateCompact';
import type { CompanyProfile, GameState } from './types';

function makeTestCompany(name: string): CompanyProfile {
  return {
    name,
    code: 'PRF',
    primaryColor: '#005a9c',
    accentColor: '#f37021',
    tempoMode: 'easy',
    startingHub: 'west',
    gameMode: 'sandbox',
    createdAtRealMs: 1_700_000_000_000,
  };
}

describe('Performance & Lag Regression Guards', () => {
  it('compactGameState uses fast deep equality and round-trips cloned saves losslessly', () => {
    const base = createNewGame(makeTestCompany('PT Perf Rail'));
    // Simulate a loaded save from storage where every segment.waypoints array is a fresh reference
    const cloned = JSON.parse(JSON.stringify(base)) as typeof base;
    cloned.cash = 123_456_789;
    const firstSegId = Object.keys(cloned.segments)[0];
    cloned.segments[firstSegId].isElectrified = !cloned.segments[firstSegId].isElectrified;

    const t0 = performance.now();
    const compact = compactGameState(cloned);
    const elapsedMs = performance.now() - t0;

    expect(compact.__cloudCompact).toBe(1);
    // Static unmodified waypoints should NOT bloat segment deltas
    expect(compact.__segmentDeltas[firstSegId]?.waypoints).toBeUndefined();
    expect(compact.__segmentDeltas[firstSegId]?.isElectrified).toBe(
      cloned.segments[firstSegId].isElectrified
    );
    expect(elapsedMs).toBeLessThan(200);

    const expanded = expandGameState(JSON.parse(JSON.stringify(compact)));
    expect(expanded).not.toBeNull();
    expect(expanded!.cash).toBe(123_456_789);
    expect(expanded!.segments[firstSegId].isElectrified).toBe(
      cloned.segments[firstSegId].isElectrified
    );
    expect(expanded!.segments[firstSegId].waypoints).toEqual(cloned.segments[firstSegId].waypoints);
  });

  it('gives the same boarding figures with and without shared per-segment results', () => {
    let g: GameState = { ...createNewGame(makeTestCompany('PT Memo Rail')), cash: 1e12 };
    g = createRouteAction(g, {
      name: 'KA Memo A',
      fromId: 'GMR',
      toId: 'BD',
      fares: { economy: 100000, executive: 200000, luxury: 400000 },
    });
    const base = Object.values(g.routes)[0];
    const rival = { ...base, id: 'route_memo_b', name: 'KA Memo B', fares: { economy: 80000, executive: 170000, luxury: 380000 } };
    g = { ...g, routes: { ...g.routes, [rival.id]: rival } };
    for (const carriage of ['K1_EXEC', 'K3_STD']) {
      g = buyTrainsetAction(g, {
        name: carriage,
        livery: 'modern',
        locoSpecId: 'CC206',
        carriageSpecIds: [carriage, carriage, 'P_POWER'],
      });
    }
    const trains = Object.values(g.trainsets);
    const routes = Object.values(g.routes).map((r, i) => ({
      ...r,
      active: true,
      // A custom local fare takes the path that evaluates each segment's own market
      localFares: i === 0 ? { [r.segmentIds[0]]: { economy: 60000, executive: 90000, luxury: 250000 } } : r.localFares,
    }));
    g = { ...g, routes: Object.fromEntries(routes.map((r) => [r.id, r])) };
    expect(trains.length).toBeGreaterThanOrEqual(2);
    expect(routes.length).toBeGreaterThanOrEqual(2);

    const memo: SegmentBoardingMemo = new Map();
    for (const route of routes) {
      for (const segId of route.segmentIds) {
        const km = g.segments[segId].distanceKm;
        for (const train of trains) {
          expect(estimateSegmentBoarding(g, train, route, segId, km, memo)).toEqual(
            estimateSegmentBoarding(g, train, route, segId, km)
          );
        }
      }
    }
    expect(memo.size).toBeGreaterThan(0);
  });

  it('reuses cached emplasemen, aligned segment polylines, and ordered route arcs and invalidates on track changes', () => {
    let g = createNewGame(makeTestCompany('PT Cache Rail'));
    g = createRouteAction(g, {
      name: 'KA Cache Express',
      fromId: 'GMR',
      toId: 'BD',
      fares: { economy: 100000, executive: 200000, luxury: 400000 },
    });
    const route = Object.values(g.routes)[0];
    expect(route).toBeTruthy();

    const emp1 = getCachedStationEmplasemen(g, 'GMR');
    const emp2 = getCachedStationEmplasemen(g, 'GMR');
    expect(emp1).toBe(emp2);

    const seg = g.segments[route.segmentIds[0]];
    const poly1 = getAlignedSegmentPolyline(g, seg);
    const poly2 = getAlignedSegmentPolyline(g, seg);
    expect(poly1).toBe(poly2);

    const arc1 = buildOrderedRouteArc(g, route, 1);
    const arc2 = buildOrderedRouteArc(g, route, 1);
    expect(arc1).toBe(arc2);

    // Mutate segment double-track flag in-place -> cache MUST invalidate cleanly!
    const prevDouble = seg.isDoubleTrack;
    seg.isDoubleTrack = !prevDouble;
    const poly3 = getAlignedSegmentPolyline(g, seg);
    const arc3 = buildOrderedRouteArc(g, route, 1);
    expect(poly3).not.toBe(poly1);
    expect(arc3).not.toBe(arc1);
    seg.isDoubleTrack = prevDouble;
  });

  it('caches read-only getRouteSlotCoverageSummary and invalidates when assignments change', () => {
    let g = createNewGame(makeTestCompany('PT Slot Cache'));
    g = createRouteAction(g, {
      name: 'KA Slot Uji',
      fromId: 'GMR',
      toId: 'BD',
      fares: { economy: 100000, executive: 200000, luxury: 400000 },
    });
    const routeId = Object.keys(g.routes)[0];
    g = updateRouteScheduleAction(g, routeId, {
      ...g.routes[routeId].schedule!,
      configured: true,
      tripsPerDay: 2,
      firstDepartureMin: 360,
      headwayMin: 240,
    });

    const sum1 = getRouteSlotCoverageSummary(g, routeId);
    const sum2 = getRouteSlotCoverageSummary(g, routeId);
    expect(sum1).toBe(sum2);

    g = buyTrainsetAction(g, {
      name: 'TS Cache',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
      livery: 'modern',
    });
    const trainId = Object.keys(g.trainsets)[0];
    g = assignTrainsetToRouteAction(g, trainId, routeId, 'origin');

    const sum3 = getRouteSlotCoverageSummary(g, routeId);
    expect(sum3).not.toBe(sum1);
    expect(sum3.assignedOtherTrainsets).toBe(1);
  });

  it('keeps Three.js RollingStockPreviewModal lazy-loaded in StandaloneStockCatalog and ResearchPanel', () => {
    const catalogSrc = readFileSync(
      resolve(process.cwd(), 'src/ui/StandaloneStockCatalog.tsx'),
      'utf-8'
    );
    const researchSrc = readFileSync(
      resolve(process.cwd(), 'src/ui/ResearchPanel.tsx'),
      'utf-8'
    );
    expect(catalogSrc).not.toMatch(/import\s*\{\s*RollingStockPreviewModal\s*\}\s*from/);
    expect(researchSrc).not.toMatch(/import\s*\{\s*RollingStockPreviewModal\s*\}\s*from/);
    expect(catalogSrc).toMatch(/lazy\(\(\)\s*=>\s*import\(['"]\.\.\/three3d\/RollingStockPreviewModal['"]\)/);
    expect(researchSrc).toMatch(/lazy\(\(\)\s*=>\s*import\(['"]\.\.\/three3d\/RollingStockPreviewModal['"]\)/);
  });
});
