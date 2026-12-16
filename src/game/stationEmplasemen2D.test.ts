import { describe, expect, it } from 'vitest';
import { getRecommendedFares } from '../sim/economy';
import {
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  cheatAddCashAction,
  createNewGame,
  createRouteAction,
  updateRouteScheduleAction,
} from '../sim/engine';
import { buildThroatArrowPath } from './routeArrowsRenderer';
import {
  buildDepoYardLayout,
  buildStationEmplasemenLayout,
  getCachedStationEmplasemen,
  sampleTrainUnitWithTrackSwitch,
} from './stationEmplasemen2D';

function makeMapGame() {
  let g = createNewGame(
    {
      name: 'Emplasemen Test Rail',
      code: 'ET',
      primaryColor: '#005a9c',
      accentColor: '#ec7d00',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 1_700_000_000_000,
    },
    1_700_000_000_000,
    2026
  );
  g = cheatAddCashAction(g, 200_000_000_000);
  g = buyFuelAction(g, 20_000);
  g = buyTrainsetAction(g, {
    name: 'KA Argo Wesel',
    livery: 'modern',
    locoSpecId: 'CC206',
    carriageSpecIds: ['K1_EXEC', 'K1_EXEC', 'K1_EXEC', 'M1_DINING', 'P_POWER'],
  });
  g = createRouteAction(g, {
    name: 'GMR - BD Wesel Test',
    fromId: 'GMR',
    toId: 'BD',
    fares: getRecommendedFares(175),
  });
  const routeId = Object.keys(g.routes)[0];
  g = updateRouteScheduleAction(g, routeId, {
    firstDepartureMin: 360,
    returnDepartureMin: 600,
    tripsPerDay: 2,
    headwayMin: 180,
    configured: true,
  });
  const trainId = Object.keys(g.trainsets)[0];
  g = assignTrainsetToRouteAction(
    g,
    trainId,
    routeId,
    { slotId: 'out_1', direction: 1, tripNo: 1, departureMin: 360 },
    'manual',
    undefined,
    true
  );
  return { g, routeId, trainId };
}

describe('Isometric Station Emplasemen, Non-Overlapping Platforms, Wesel & Track-Switch Animation', () => {
  it('generates distinct track & platform counts for Besar hubs, Menengah stations, Kecil halts, and Depo yards', () => {
    const { g } = makeMapGame();
    const gmr = g.stations.GMR; // besar
    const bks = g.stations.BKS; // menengah
    const plr = Object.values(g.stations).find((s) => s.stationClass === 'kecil' && s.unlocked)!;

    const gmrLayout = buildStationEmplasemenLayout(g, gmr);
    const bksLayout = buildStationEmplasemenLayout(g, bks);
    const plrLayout = buildStationEmplasemenLayout(g, plr);

    // Distinct visual track counts across station classes!
    expect(gmrLayout.visualTrackCount).toBeGreaterThan(bksLayout.visualTrackCount);
    expect(bksLayout.visualTrackCount).toBeGreaterThan(plrLayout.visualTrackCount);
    expect(plrLayout.visualTrackCount).toBe(2);
    expect(plrLayout.platforms.length).toBe(1);
    expect(gmrLayout.platforms.length).toBeGreaterThanOrEqual(2);

    // Double-track hub (GMR) has double scissor crossovers + diverging turnouts + starter & home signals
    expect(gmrLayout.isDoubleTrack).toBe(true);
    expect(gmrLayout.wesels.some((w) => w.kind === 'scissor_upper')).toBe(true);
    expect(gmrLayout.wesels.some((w) => w.kind === 'turnout')).toBe(true);
    expect(gmrLayout.signals.some((s) => s.kind === 'starter')).toBe(true);
    expect(gmrLayout.signals.some((s) => s.kind === 'home')).toBe(true);

    // Depo yards differ between Besar (4 sidings) and Menengah (3 sidings)
    const gmrDepo = buildDepoYardLayout(g, gmr)!;
    const medDepoSt = Object.values(g.stations).find(
      (s) => s.stationClass === 'menengah' && s.hasDepot
    )!;
    const medDepo = buildDepoYardLayout(g, medDepoSt)!;
    expect(gmrDepo.sidingCount).toBe(4);
    expect(medDepo.sidingCount).toBe(3);
  });

  it('guarantees zero longitudinal overlap between ANY pair of neighboring stations across Java', () => {
    const { g } = makeMapGame();
    const stations = Object.values(g.stations);
    const layouts = stations.map((st) => buildStationEmplasemenLayout(g, st));

    const overlaps: string[] = [];
    for (let i = 0; i < layouts.length; i++) {
      const a = layouts[i];
      for (let j = i + 1; j < layouts.length; j++) {
        const b = layouts[j];
        const dist = Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y);
        if (dist < 0.01) continue;
        if (a.outerThroatHalfLen + b.outerThroatHalfLen >= dist) {
          overlaps.push(
            `${a.stationId}<->${b.stationId} (sum=${(a.outerThroatHalfLen + b.outerThroatHalfLen).toFixed(2)} >= dist=${dist.toFixed(2)})`
          );
        }
      }
    }
    expect(overlaps).toEqual([]);
  });

  it('animates locomotive and trailing carriages smoothly carriage-by-carriage across diverging wesel onto target platform', () => {
    let { g, routeId, trainId } = makeMapGame();
    const route = g.routes[routeId];
    // Pick a long segment entering BD (besar double-track hub) so the throat transition spans clean progress
    const lastIdx = route.segmentIds.length - 1;
    const segId = route.segmentIds[lastIdx];
    const fromSt = route.stationIds[lastIdx];
    const toSt = route.stationIds[lastIdx + 1];
    const toLayout = getCachedStationEmplasemen(g, toSt)!;
    expect(toLayout.visualTrackCount).toBeGreaterThanOrEqual(4);

    // Reserve diverging outer platform Track 1 (Jalur I) on approach!
    g = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [trainId]: {
          ...g.trainsets[trainId],
          status: 'running',
          currentSegmentIndex: lastIdx,
          direction: 1,
          lastStationId: fromSt,
          segmentProgress: 0.92,
          approachingPlatformTrack: 1,
        },
      },
    };
    const train = g.trainsets[trainId];

    // Sample lateral shift smoothly from mainline (0.50) across throat (0.88..0.99) into Track I
    const shifts: number[] = [];
    for (const p of [0.5, 0.88, 0.92, 0.95, 0.98, 1.0]) {
      const s = sampleTrainUnitWithTrackSwitch(g, train, 0.3, p, 4.5);
      shifts.push(s.lateralShift);
    }
    // Verify smooth change from mainline to diverging Track I (no instant jump at the last frame!)
    const totalShift = Math.abs(shifts[shifts.length - 1] - shifts[0]);
    expect(totalShift).toBeGreaterThan(0.5);
    // Mid-transition shift is strictly between start & end (continuous S-curve!)
    const mid = shifts[2];
    const lo = Math.min(shifts[0], shifts[shifts.length - 1]) - 0.01;
    const hi = Math.max(shifts[0], shifts[shifts.length - 1]) + 0.01;
    expect(mid).toBeGreaterThanOrEqual(lo);
    expect(mid).toBeLessThanOrEqual(hi);

    // Verify locomotive (offset=0.3) has ALREADY shifted further into the diverging wesel than trailing coach (offset=3.8)!
    const locoPt = sampleTrainUnitWithTrackSwitch(g, train, 0.3, 0.94, 4.5);
    const tailPt = sampleTrainUnitWithTrackSwitch(g, train, 3.8, 0.94, 4.5);
    expect(Math.abs(locoPt.lateralShift - shifts[0])).toBeGreaterThan(
      Math.abs(tailPt.lateralShift - shifts[0])
    );

    // Verify animated throat chevron arrow path generates clean points along the exact diverging curve!
    const arrowPts = buildThroatArrowPath(g, {
      trainId,
      trainName: train.name,
      stationId: toSt,
      segmentId: segId,
      fromStId: fromSt,
      toStId: toSt,
      dirKey: 'AB',
      platformTrack: 1,
      weselState: 'reverse',
      phase: 'approaching',
      aspect: 'yellow',
      blockIndex: 0,
      blockCount: 1,
      progress: 0.92,
    });
    expect(arrowPts.length).toBeGreaterThan(6);
  });
});
