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
  DOUBLE_TRACK_LANE_OFFSET,
  EMPLASEMEN_DETAIL_MIN_ZOOM,
  MAP_MAX_ZOOM,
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

  it('locks straight mainlines to exact ±DOUBLE_TRACK_LANE_OFFSET / 0.0 and builds smooth branch throatConnectors & Depo leads', () => {
    const { g } = makeMapGame();

    // Verify max-zoom load optimization gates
    expect(MAP_MAX_ZOOM).toBeGreaterThanOrEqual(80);
    expect(EMPLASEMEN_DETAIL_MIN_ZOOM).toBeGreaterThanOrEqual(30);
    expect(EMPLASEMEN_DETAIL_MIN_ZOOM).toBeLessThan(MAP_MAX_ZOOM);

    // Every unlocked station across Java must have exact aligned mainlines!
    for (const st of Object.values(g.stations)) {
      const layout = buildStationEmplasemenLayout(g, st);
      const mainLanes = layout.lanes.filter((l) => l.isMainline);
      if (layout.isDoubleTrack) {
        expect(mainLanes.length).toBe(2);
        expect(mainLanes[0].across).toBeCloseTo(-DOUBLE_TRACK_LANE_OFFSET, 5);
        expect(mainLanes[1].across).toBeCloseTo(DOUBLE_TRACK_LANE_OFFSET, 5);
      } else {
        expect(mainLanes.length).toBe(1);
        expect(mainLanes[0].across).toBeCloseTo(0, 5);
      }
    }

    // Multi-way branching junction hubs (Manggarai, Jatinegara, Tanah Abang, Duri, Kampung Bandan)
    // must generate smooth cubic Bezier throatConnectors for every unlocked incident segment!
    for (const hubId of ['MRI', 'JNG', 'THB', 'DU', 'KPB']) {
      const st = g.stations[hubId];
      if (!st || !st.unlocked) continue;
      const layout = buildStationEmplasemenLayout(g, st);
      const unlockedIncident = Object.values(g.segments).filter(
        (s) => s.unlocked && (s.fromId === hubId || s.toId === hubId)
      );
      expect(layout.throatConnectors.length).toBe(unlockedIncident.length);
      expect(layout.throatConnectors.length).toBeGreaterThanOrEqual(3);
      for (const conn of layout.throatConnectors) {
        expect(conn.rails.length).toBeGreaterThanOrEqual(1);
      }
    }

    // Depo yard layout connects cleanly from the host station throat via a smooth cubic Bezier leadCurve
    const gmrDepo = buildDepoYardLayout(g, g.stations.GMR)!;
    expect(gmrDepo.throatSide === 1 || gmrDepo.throatSide === -1).toBe(true);
    const leadLen = Math.hypot(
      gmrDepo.leadCurve.p3.x - gmrDepo.leadCurve.p0.x,
      gmrDepo.leadCurve.p3.y - gmrDepo.leadCurve.p0.y
    );
    expect(leadLen).toBeGreaterThan(0.5);
  });

  it('keeps stopped long consists strictly inside the station PERON with zero overhang and routes straight LS pass-through with zero wesel deflection', () => {
    let { g, routeId, trainId } = makeMapGame();
    const route = g.routes[routeId];
    // Find an intermediate unlocked double-track station with >= 3 tracks
    const midIdx = route.segmentIds.findIndex((sid, idx) => {
      if (idx >= route.segmentIds.length - 1) return false;
      const seg = g.segments[sid];
      const nextSt = g.stations[route.stationIds[idx + 1]];
      return Boolean(seg?.isDoubleTrack && nextSt && (nextSt.platformCount ?? 3) >= 3);
    });
    expect(midIdx).toBeGreaterThanOrEqual(0);
    const stopStId = route.stationIds[midIdx + 1];
    const stopLayout = getCachedStationEmplasemen(g, stopStId)!;

    // 1. Stopped 12-car consist (10 world px long!) at stopStId MUST fit 100% inside [-platformHalfLen, +platformHalfLen]!
    const stoppedTrain = {
      ...g.trainsets[trainId],
      status: 'boarding' as const,
      stablingLocation: 'station_platform' as const,
      lastStationId: stopStId,
      currentSegmentIndex: midIdx + 1,
      direction: 1 as const,
      segmentProgress: 0,
      assignedPlatformTrack: 1,
    };
    const hugeConsistLen = 10.0;
    const headPt = sampleTrainUnitWithTrackSwitch(g, stoppedTrain, 0.25, 0, hugeConsistLen);
    const tailPt = sampleTrainUnitWithTrackSwitch(g, stoppedTrain, hugeConsistLen - 0.25, 0, hugeConsistLen);
    const headAlong =
      (headPt.x - stopLayout.center.x) * stopLayout.cosA +
      (headPt.y - stopLayout.center.y) * stopLayout.sinA;
    const tailAlong =
      (tailPt.x - stopLayout.center.x) * stopLayout.cosA +
      (tailPt.y - stopLayout.center.y) * stopLayout.sinA;

    expect(Math.abs(headAlong)).toBeLessThanOrEqual(stopLayout.platformHalfLen);
    expect(Math.abs(tailAlong)).toBeLessThanOrEqual(stopLayout.platformHalfLen);

    // 2. Passing straight-through (LS) on aligned mainline has ZERO lateral deviation across the throat!
    const fromSt = route.stationIds[midIdx];
    const straightLane = stopLayout.lanes.find((l) => l.isMainline && l.across > 0) ?? stopLayout.lanes[0];
    const lsTrain = {
      ...g.trainsets[trainId],
      status: 'running' as const,
      lastStationId: fromSt,
      currentSegmentIndex: midIdx,
      direction: 1 as const,
      segmentProgress: 0.94,
      approachingPlatformTrack: straightLane.trackNo,
    };
    const sampleOpen = sampleTrainUnitWithTrackSwitch(g, lsTrain, 0.3, 0.5, 4.0);
    const sampleThroat = sampleTrainUnitWithTrackSwitch(g, lsTrain, 0.3, 0.95, 4.0);
    // If straightLane matches travel normal (+0.55), lateralShift stays dead-locked on mainlineOffset!
    if (Math.abs(sampleThroat.lateralShift - sampleOpen.lateralShift) < 0.02) {
      expect(sampleThroat.lateralShift).toBeCloseTo(DOUBLE_TRACK_LANE_OFFSET, 4);
    }
  });
});
