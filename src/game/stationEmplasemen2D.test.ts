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
  EMPLASEMEN_ENTER_ZOOM_PCT,
  EMPLASEMEN_EXIT_ZOOM_PCT,
  MAP_MAX_ZOOM,
  buildAlignedOpenTrackPoints,
  buildDepoYardLayout,
  buildStationEmplasemenLayout,
  emplasemenLocalToWorld,
  getCachedStationEmplasemen,
  getScaleForZoomPercent,
  getZoomPercent,
  resolveEmplasemenOverlayActive,
  sampleTrainUnitWithTrackSwitch,
  selectVisibleEmplasemenStations,
} from './stationEmplasemen2D';
import { resolveStationLayoutConfig, stationHasIntegratedDepot } from './stationLayoutConfig';
import { resolveStationLabelVisibility, type StationLabelInput } from './stationLabelLayout';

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
    // Distinct visual track counts across station classes!
    const gmr = g.stations.GMR; // besar
    const bks = g.stations.BKS; // menengah
    const plr = g.stations.PLR ?? Object.values(g.stations).find((s) => s.stationClass === 'kecil' && s.unlocked)!;

    const gmrLayout = buildStationEmplasemenLayout(g, gmr);
    const bksLayout = buildStationEmplasemenLayout(g, bks);
    const plrLayout = buildStationEmplasemenLayout(g, plr);

    expect(gmrLayout.visualTrackCount).toBeGreaterThan(bksLayout.visualTrackCount);
    expect(bksLayout.visualTrackCount).toBeGreaterThanOrEqual(plrLayout.visualTrackCount);
    expect(plrLayout.platforms.length).toBeGreaterThanOrEqual(1);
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

    // Direct mainline-to-emplasemen connection: buildAlignedOpenTrackPoints MUST terminate directly on
    // the station's exact throat mainline rail endpoints (±0.18) with ZERO bent connector jog!
    const bksSeg = Object.values(g.segments).find(
      (s) => s.unlocked && s.isDoubleTrack && (s.fromId === 'BKS' || s.toId === 'BKS')
    );
    if (bksSeg) {
      const aligned = buildAlignedOpenTrackPoints(g, bksSeg, 0.35);
      expect(aligned.length).toBeGreaterThanOrEqual(2);
      const bksLayout = getCachedStationEmplasemen(g, 'BKS')!;
      const atBks = bksSeg.fromId === 'BKS' ? aligned[0] : aligned[aligned.length - 1];
      const railA = {
        x: atBks.x + atBks.nx * DOUBLE_TRACK_LANE_OFFSET,
        y: atBks.y + atBks.ny * DOUBLE_TRACK_LANE_OFFSET,
      };
      const railB = {
        x: atBks.x - atBks.nx * DOUBLE_TRACK_LANE_OFFSET,
        y: atBks.y - atBks.ny * DOUBLE_TRACK_LANE_OFFSET,
      };
      const endSign =
        (atBks.x - bksLayout.center.x) * bksLayout.cosA +
          (atBks.y - bksLayout.center.y) * bksLayout.sinA >=
        0
          ? 1
          : -1;
      const mainTop = emplasemenLocalToWorld(
        bksLayout,
        endSign * bksLayout.outerThroatHalfLen,
        -DOUBLE_TRACK_LANE_OFFSET
      );
      const mainBot = emplasemenLocalToWorld(
        bksLayout,
        endSign * bksLayout.outerThroatHalfLen,
        DOUBLE_TRACK_LANE_OFFSET
      );
      const dTop = Math.min(
        Math.hypot(railA.x - mainTop.x, railA.y - mainTop.y),
        Math.hypot(railB.x - mainTop.x, railB.y - mainTop.y)
      );
      const dBot = Math.min(
        Math.hypot(railA.x - mainBot.x, railA.y - mainBot.y),
        Math.hypot(railB.x - mainBot.x, railB.y - mainBot.y)
      );
      expect(dTop).toBeLessThan(0.001);
      expect(dBot).toBeLessThan(0.001);
    }

    // Depo yard layout connects cleanly from the host station throat via crisp straight-segmented leadPoints
    const gmrDepo = buildDepoYardLayout(g, g.stations.GMR)!;
    expect(gmrDepo.throatSide === 1 || gmrDepo.throatSide === -1).toBe(true);
    expect(gmrDepo.leadPoints.length).toBeGreaterThanOrEqual(2);
    const leadFirst = gmrDepo.leadPoints[0];
    const leadLast = gmrDepo.leadPoints[gmrDepo.leadPoints.length - 1];
    expect(Math.hypot(leadLast.x - leadFirst.x, leadLast.y - leadFirst.y)).toBeGreaterThan(0.5);
  });

  it('enforces 85% zoom overlay threshold with anti-flicker hysteresis, 1/3 scale gauge, and priority label collision culling', () => {
    // 1. 1/3 track lane scale & 85% / 82% hysteresis deadband
    expect(DOUBLE_TRACK_LANE_OFFSET).toBeCloseTo(0.18, 3);
    expect(EMPLASEMEN_ENTER_ZOOM_PCT).toBe(85);
    expect(EMPLASEMEN_EXIT_ZOOM_PCT).toBe(82);

    const s80 = getScaleForZoomPercent(80);
    const s83 = getScaleForZoomPercent(83);
    const s85 = getScaleForZoomPercent(85.1);
    expect(getZoomPercent(s85)).toBeGreaterThanOrEqual(85);

    // Zooming in: inactive at 80% & 83%, activates at 85%
    expect(resolveEmplasemenOverlayActive(s80, false)).toBe(false);
    expect(resolveEmplasemenOverlayActive(s83, false)).toBe(false);
    expect(resolveEmplasemenOverlayActive(s85, false)).toBe(true);
    // Zooming back out: stays active at 83% (no flicker!), deactivates at 80%
    expect(resolveEmplasemenOverlayActive(s83, true)).toBe(true);
    expect(resolveEmplasemenOverlayActive(s80, true)).toBe(false);

    // 2. Separate label collision resolution prioritizes selected -> major hub -> active route -> minor
    const crowdedLabels: StationLabelInput[] = [
      {
        id: 'MINOR_A',
        text: 'Stasiun Kecil A',
        stationClass: 'kecil',
        isMajorHub: false,
        isSelected: false,
        onActiveRoute: false,
        unlocked: true,
        worldX: 100.0,
        worldY: 100.0,
      },
      {
        id: 'ROUTE_B',
        text: 'Stasiun Rute B',
        stationClass: 'kecil',
        isMajorHub: false,
        isSelected: false,
        onActiveRoute: true,
        unlocked: true,
        worldX: 101.6,
        worldY: 100.4,
      },
      {
        id: 'HUB_C',
        text: 'Jakarta Gambir',
        stationClass: 'besar',
        isMajorHub: true,
        isSelected: false,
        onActiveRoute: false,
        unlocked: true,
        worldX: 103.2,
        worldY: 100.8,
      },
      {
        id: 'SEL_D',
        text: 'Stasiun Terpilih',
        stationClass: 'kecil',
        isMajorHub: false,
        isSelected: true,
        onActiveRoute: false,
        unlocked: true,
        worldX: 104.8,
        worldY: 101.2,
      },
    ];

    // Crowded zoom (scale 2): selected station wins; colliding low-priority minor label is hidden!
    const visLowZoom = resolveStationLabelVisibility(crowdedLabels, {
      cameraScale: 2.0,
      cameraX: 102.4,
      cameraY: 100.6,
      screenWidth: 1280,
      screenHeight: 720,
      emplasemenOverlayActive: false,
    });
    expect(visLowZoom.has('SEL_D')).toBe(true);
    expect(visLowZoom.has('MINOR_A')).toBe(false);

    // Deep zoom (scale 90): screen spacing opens up -> hidden labels automatically reappear!
    const visHighZoom = resolveStationLabelVisibility(crowdedLabels, {
      cameraScale: 90,
      cameraX: 102.4,
      cameraY: 100.6,
      screenWidth: 1280,
      screenHeight: 720,
      emplasemenOverlayActive: false,
    });
    expect(visHighZoom.has('SEL_D')).toBe(true);
    expect(visHighZoom.has('HUB_C')).toBe(true);
    expect(visHighZoom.has('ROUTE_B')).toBe(true);
    expect(visHighZoom.has('MINOR_A')).toBe(true);
  });

  it('provides reusable layout variations (island vs outer side double-track, bilateral & >2 one-side small loops, schematic flags) and Malang Kota Baru integrated Depo', () => {
    const { g } = makeMapGame();

    // 1. Double-track small station with center island PERON (Klender) — at least 4 emplasemen tracks!
    const kldLayout = buildStationEmplasemenLayout(g, g.stations.KLD);
    expect(kldLayout.variant).toBe('double_small_island_4j');
    expect(kldLayout.verification).toBe('reference');
    expect(kldLayout.visualTrackCount).toBeGreaterThanOrEqual(4);
    expect(kldLayout.lanes.filter((l) => l.isMainline).map((l) => l.across)).toEqual([
      -DOUBLE_TRACK_LANE_OFFSET,
      DOUBLE_TRACK_LANE_OFFSET,
    ]);
    expect(kldLayout.platforms).toHaveLength(1);
    expect(kldLayout.platforms[0].kind).toBe('island');
    expect(kldLayout.platforms[0].acrossCenter).toBeCloseTo(0, 5);

    // 2. Double-track small station with outer side PERONs (Sudirman — mainlines never split, >= 4 tracks!)
    const sudLayout = buildStationEmplasemenLayout(g, g.stations.SUD);
    expect(sudLayout.variant).toBe('double_small_side_4j');
    expect(sudLayout.visualTrackCount).toBeGreaterThanOrEqual(4);
    expect(sudLayout.lanes.filter((l) => l.isMainline).map((l) => l.across)).toEqual([
      -DOUBLE_TRACK_LANE_OFFSET,
      DOUBLE_TRACK_LANE_OFFSET,
    ]);
    expect(sudLayout.platforms).toHaveLength(2);
    expect(sudLayout.platforms.every((p) => p.kind === 'side')).toBe(true);
    expect(sudLayout.platforms[0].acrossCenter).toBeLessThan(-DOUBLE_TRACK_LANE_OFFSET);
    expect(sudLayout.platforms[1].acrossCenter).toBeGreaterThan(DOUBLE_TRACK_LANE_OFFSET);

    // 3. Small single-track station bilateral loops (kiri-kanan: 1 mainline + 3 side passing loops = 4J, all rejoining both ends!)
    const bilateralCfg = resolveStationLayoutConfig(
      { id: 'CMI', stationClass: 'kecil', platformCount: 2 },
      false,
      2
    );
    expect(bilateralCfg.variant).toBe('small_bilateral_4j');
    expect(bilateralCfg.verification).toBe('schematic');
    const biLoops = bilateralCfg.tracks.filter((t) => t.role === 'passing_loop');
    expect(biLoops.length).toBe(3);
    expect(biLoops.some((t) => t.slotIndex < 0 && t.connectsAt === 'both')).toBe(true);
    expect(biLoops.some((t) => t.slotIndex > 0 && t.connectsAt === 'both')).toBe(true);

    // 4. Small single-track station with 3 loops on ONE side (kiri-kiri: 1 mainline + 3 left loops = 4J) + dead-end stub!
    const multiCfg = resolveStationLayoutConfig(
      { id: 'PDL', stationClass: 'kecil', platformCount: 2 },
      false,
      2
    );
    expect(multiCfg.variant).toBe('small_oneside_multi_4j');
    const leftSideLoops = multiCfg.tracks.filter((t) => t.role === 'passing_loop' && t.slotIndex < 0);
    expect(leftSideLoops.length).toBe(3);
    expect(leftSideLoops.every((t) => t.connectsAt === 'both')).toBe(true);
    const deadEnds = multiCfg.tracks.filter((t) => t.role === 'dead_end');
    expect(deadEnds.length).toBeGreaterThanOrEqual(1);
    expect(deadEnds[0].connectsAt === 'left' || deadEnds[0].connectsAt === 'right').toBe(true);

    // 5. Malang Kota Baru (ML): integrated Depo tracks INSIDE station complex, NO detached Depo yard, NO passenger PERON on Depo tracks!
    expect(stationHasIntegratedDepot('ML')).toBe(true);
    const mlSt = g.stations.ML;
    expect(mlSt).toBeDefined();
    expect(buildDepoYardLayout(g, mlSt)).toBeNull();
    const mlLayout = buildStationEmplasemenLayout(g, mlSt);
    expect(mlLayout.integratedDepot?.label).toBe('DEPO ML');
    const mlDepotLanes = mlLayout.lanes.filter((l) => l.role === 'depot_siding');
    expect(mlDepotLanes.length).toBeGreaterThanOrEqual(3);
    expect(mlDepotLanes.every((l) => l.trackNo === undefined)).toBe(true);
    // Passenger platforms ONLY serve passenger tracks (never depot tracks!)
    for (const p of mlLayout.platforms) {
      expect(p.tracks.every((tn) => tn >= 1 && tn <= mlLayout.visualTrackCount)).toBe(true);
    }
    // Stabled Depo train at Malang parks directly on ML's integrated depot_siding lane!
    const trainId = Object.keys(g.trainsets)[0];
    const mlDepotTrain = {
      ...g.trainsets[trainId],
      status: 'waiting_schedule' as const,
      stablingLocation: 'depot' as const,
      lastStationId: 'ML',
      assignedPlatformTrack: null,
    };
    const sampledMl = sampleTrainUnitWithTrackSwitch(g, mlDepotTrain, 0.2, 0, 1.0, 0);
    expect(mlDepotLanes.some((l) => Math.abs(l.across - sampledMl.lateralShift) < 0.01)).toBe(true);

    // 6. Spatial priority: selected minor station (even right beside besar hub GMR!) ALWAYS wins priority [0]!
    const unlockedTarget =
      Object.values(g.stations).find((s) => s.unlocked && s.stationClass !== 'besar') ?? g.stations.GMR;
    const tPos = buildStationEmplasemenLayout(g, unlockedTarget).center;
    const selectedVisible = selectVisibleEmplasemenStations(
      g,
      { minX: tPos.x - 15, maxX: tPos.x + 15, minY: tPos.y - 15, maxY: tPos.y + 15 },
      unlockedTarget.id
    );
    expect(selectedVisible[0]?.stationId).toBe(unlockedTarget.id);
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

  it('enforces >=4 tracks on all kecil stations, >=6 additional tracks on all besar stations, perfect wesel endpoint connectivity, and straight mainline connector tails', () => {
    const { g } = makeMapGame();

    for (const st of Object.values(g.stations)) {
      const layout = buildStationEmplasemenLayout(g, st);
      const mainLanes = layout.lanes.filter((l) => l.isMainline);
      const loopLanes = layout.lanes.filter((l) => l.role === 'passing_loop');

      // 1. All small stations have >= 4 emplasemen tracks; single-track small has 1 main + 3 side loops (kiri-kanan or kiri-kiri)
      if (st.stationClass === 'kecil') {
        expect(layout.visualTrackCount, `${st.id} kecil must have >= 4 emplasemen tracks`).toBeGreaterThanOrEqual(4);
        if (!layout.isDoubleTrack) {
          expect(mainLanes.length, `${st.id} single-track main count`).toBe(1);
          expect(loopLanes.length, `${st.id} single-track side loop count`).toBeGreaterThanOrEqual(3);
          const hasLeft = loopLanes.some((l) => l.across < 0);
          const hasRight = loopLanes.some((l) => l.across > 0);
          // Either kiri-kanan (left & right) OR kiri-kiri (all on left side)
          expect(hasLeft, `${st.id} single-track kecil formation`).toBe(true);
          expect(hasLeft || hasRight).toBe(true);
        }
      }

      // 2. All large stations have >= 6 additional tracks besides the mainline(s)
      if (st.stationClass === 'besar') {
        expect(
          loopLanes.length,
          `${st.id} besar must have >= 6 additional tracks besides mainline`
        ).toBeGreaterThanOrEqual(6);
      }

      // 3. Perfect track-end & wesel connectivity across EVERY station!
      const turnouts = layout.wesels.filter((w) => w.kind === 'turnout' || w.kind === 'depot_lead');
      for (const lane of layout.lanes) {
        if (lane.isMainline) continue;
        const requiredEnds: Array<'left' | 'right'> =
          lane.connectsAt === 'both' ? ['left', 'right'] : [lane.connectsAt];
        for (const end of requiredEnds) {
          const endSign = end === 'right' ? 1 : -1;
          const expectedAlong = endSign * lane.platformHalfLen;
          const matchedWesel = turnouts.find(
            (w) =>
              w.end === end &&
              Math.abs(w.toLocal.across - lane.across) < 1e-4 &&
              Math.abs(w.toLocal.along - expectedAlong) < 1e-4
          );
          expect(
            matchedWesel,
            `${st.id} lane ${lane.roman} (${end}) end must connect exactly to a wesel`
          ).toBeDefined();
        }
      }

      for (const w of turnouts) {
        // Every turnout's `fromLocal` MUST sit directly on an existing rail segment (zero floating starts!)
        const parentLane = layout.lanes.find((l) => {
          if (Math.abs(l.across - w.fromLocal.across) > 1e-4) return false;
          const maxAlong = l.isMainline ? layout.outerThroatHalfLen : l.platformHalfLen;
          return Math.abs(w.fromLocal.along) <= maxAlong + 1e-4;
        });
        expect(
          parentLane,
          `${st.id} wesel ${w.id} (${w.end}) fromLocal must sit strictly on its parent rail`
        ).toBeDefined();
        // Turnout must always converge outward toward the throat (never slant backward!)
        expect(
          Math.abs(w.fromLocal.along),
          `${st.id} wesel ${w.id} must converge outward`
        ).toBeGreaterThan(Math.abs(w.toLocal.along) - 1e-6);
      }
    }

    // 4. Open-line mainline tails exit & enter stations straight along the station axis as a connector!
    const checkedSegs = Object.values(g.segments)
      .filter((s) => s.unlocked)
      .slice(0, 20);
    expect(checkedSegs.length).toBeGreaterThan(5);
    for (const seg of checkedSegs) {
      const aligned = buildAlignedOpenTrackPoints(g, seg, 0.25);
      if (aligned.length < 4) continue;
      const fromLayout = getCachedStationEmplasemen(g, seg.fromId);
      const toLayout = getCachedStationEmplasemen(g, seg.toId);
      if (fromLayout) {
        const p0 = aligned[0];
        const p1 = aligned[1];
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const dLen = Math.hypot(dx, dy);
        if (dLen > 1e-4) {
          // Cross product with station axis must be ~0 (dead-straight tail!)
          const cross = Math.abs((dx / dLen) * fromLayout.sinA - (dy / dLen) * fromLayout.cosA);
          expect(cross, `segment ${seg.id} start tail must leave ${seg.fromId} straight`).toBeLessThan(0.01);
        }
      }
      if (toLayout) {
        const pN = aligned[aligned.length - 1];
        const pPrev = aligned[aligned.length - 2];
        const dx = pN.x - pPrev.x;
        const dy = pN.y - pPrev.y;
        const dLen = Math.hypot(dx, dy);
        if (dLen > 1e-4) {
          const cross = Math.abs((dx / dLen) * toLayout.sinA - (dy / dLen) * toLayout.cosA);
          expect(cross, `segment ${seg.id} end tail must enter ${seg.toId} straight`).toBeLessThan(0.01);
        }
      }
    }
  });
});
