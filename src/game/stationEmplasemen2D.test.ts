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
import { createTerminalState } from '../sim/freight';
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
  collectFreightTurnoutChain,
  collectStationTurnoutChain,
  emplasemenLocalToWorld,
  getAlignedSegmentPolyline,
  getCachedStationEmplasemen,
  getIntegratedFreightWorldCenter,
  getLaneAcrossForPlatformTrack,
  getScaleForZoomPercent,
  getZoomPercent,
  invalidateEmplasemenGeometryCaches,
  isRouteUsingManggaraiGroundRamp,
  isTrainOnElevatedDeck,
  resolveEmplasemenOverlayActive,
  resolveStationDeckForSegment,
  sampleStationFreightAcrossAtAlong,
  sampleStationTrackAcrossAtAlong,
  sampleTrainUnitWithTrackSwitch,
  selectVisibleEmplasemenStations,
  worldToEmplasemenLocal,
} from './stationEmplasemen2D';
import {
  rebuildDepotTracksAndWesels,
  resolveStationLayoutConfig,
  stationHasIntegratedDepot,
} from './stationLayoutConfig';
import { snapWorldToEmplasemenGrid } from './trackEditorOverlay';
import {
  applyMapOverridesToGameState,
  clearLocalDraftOverrides,
  createEmptyMapOverrideBundle,
  getActiveMapOverrides,
  setActiveMapOverrides,
  splitSegmentWithNode,
} from '../sim/mapOverrides';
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
    // Distinct visual track counts across station classes & authentic fixed Daop 1 hubs!
    const bd = g.stations.BD; // standard besar (8J)
    const gmr = g.stations.GMR; // fixed 4J (2 straight + 2 side, no depot)
    const pse = g.stations.PSE; // fixed 6J (2 straight + 2 left + 2 right, no depot)
    const jng = g.stations.JNG; // fixed 6J all platformed (depot on DP_DJNG)
    const jakk = g.stations.JAKK; // fixed 12J head terminus + DEPO JAKK
    const bks = g.stations.BKS; // authentic Daop 1 8J hub (DDT west <-> Double Track east)
    const ckr = g.stations.CKR; // authentic Daop 1 8J hub branching from Double Track
    const plr = g.stations.PLR ?? Object.values(g.stations).find((s) => s.stationClass === 'kecil' && s.unlocked)!;

    const bdLayout = buildStationEmplasemenLayout(g, bd);
    const gmrLayout = buildStationEmplasemenLayout(g, gmr);
    const pseLayout = buildStationEmplasemenLayout(g, pse);
    const jngLayout = buildStationEmplasemenLayout(g, jng);
    const jakkLayout = buildStationEmplasemenLayout(g, jakk);
    const bksLayout = buildStationEmplasemenLayout(g, bks);
    const ckrLayout = buildStationEmplasemenLayout(g, ckr);
    const plrLayout = buildStationEmplasemenLayout(g, plr);

    expect(bdLayout.visualTrackCount).toBeGreaterThanOrEqual(8);
    expect(bksLayout.visualTrackCount).toBe(8);
    expect(ckrLayout.visualTrackCount).toBe(8);
    expect(bksLayout.visualTrackCount).toBeGreaterThanOrEqual(plrLayout.visualTrackCount);
    expect(gmrLayout.visualTrackCount).toBe(4);
    expect(pseLayout.visualTrackCount).toBe(6);
    expect(pseLayout.lanes.filter((l) => l.role === 'depot_siding')).toHaveLength(0);
    expect(jngLayout.visualTrackCount).toBe(6);
    expect(jngLayout.platforms.flatMap((p) => p.tracks).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
    // Jatinegara's yard is its own depot node on the default map.
    expect(jngLayout.lanes.filter((l) => l.role === 'depot_siding')).toHaveLength(0);
    expect(
      buildStationEmplasemenLayout(g, g.stations.DP_DJNG).lanes.filter((l) => l.role === 'depot_siding').length
    ).toBeGreaterThanOrEqual(3);
    expect(jakkLayout.visualTrackCount).toBe(12);
    expect(jakkLayout.lanes.filter((l) => l.isMainline).map((l) => l.trackNo).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([4, 5, 8, 9, 11, 12]);
    expect(plrLayout.platforms.length).toBeGreaterThanOrEqual(1);
    expect(gmrLayout.platforms.length).toBe(2);

    // Double-track hub (GMR) has double scissor crossovers + diverging turnouts + starter & home signals
    expect(gmrLayout.isDoubleTrack).toBe(true);
    expect(gmrLayout.wesels.some((w) => w.kind === 'scissor_upper')).toBe(true);
    expect(gmrLayout.wesels.some((w) => w.kind === 'turnout')).toBe(true);
    expect(gmrLayout.signals.some((s) => s.kind === 'starter')).toBe(true);
    expect(gmrLayout.signals.some((s) => s.kind === 'home')).toBe(true);

    // Gambir tidak memiliki depo; depo terintegrasi (besar 4 siding, menengah 3 siding) ada di stasiun berdepo
    expect(gmr.hasDepot).toBe(false);
    expect(gmrLayout.lanes.filter((l) => l.role === 'depot_siding')).toHaveLength(0);
    expect(buildDepoYardLayout(g, gmr)).toBeNull();
    const sguDepo = buildStationEmplasemenLayout(g, g.stations.SGU).lanes.filter((l) => l.role === 'depot_siding');
    expect(sguDepo.length).toBeGreaterThanOrEqual(3);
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

    // Every unlocked station across Java must have exact aligned mainlines (accounting for 4-track DDT, BKS 8J DDT hub & 12-track JAKK)!
    for (const st of Object.values(g.stations)) {
      if (st.isJunctionNode) continue; // drawn freely on the map
      const layout = buildStationEmplasemenLayout(g, st);
      const mainLanes = layout.lanes.filter((l) => l.isMainline);
      if (layout.variant === 'ddt_small_4j') {
        expect(mainLanes.length).toBe(4); // I, II (North KAJJ straight) + III, IV (South KRL straight)
      } else if (
        layout.variant === 'bks_ddt_hub_8j' ||
        layout.variant === 'jng_hub_6j' ||
        layout.variant === 'thb_hub_6j' ||
        layout.variant === 'du_hub_5j'
      ) {
        expect(mainLanes.length).toBe(4); // Dual corridor straight double-track pairs
      } else if (layout.variant === 'jakarta_kota_terminus') {
        expect(mainLanes.length).toBe(6); // IV-V PSE, XI-XII MRI, VIII-IX KPB/AK (3 independent wings)
      } else if (layout.isDoubleTrack) {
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
    // the station's exact throat mainline rail endpoints (±0.18 on double track, -0.54/-0.18 on BKS east!)
    const ckrSeg = Object.values(g.segments).find(
      (s) => s.unlocked && s.isDoubleTrack && (s.fromId === 'CKR' || s.toId === 'CKR')
    );
    if (ckrSeg) {
      const aligned = buildAlignedOpenTrackPoints(g, ckrSeg, 0.35);
      expect(aligned.length).toBeGreaterThanOrEqual(2);
      const ckrLayout = getCachedStationEmplasemen(g, 'CKR')!;
      const atCkr = ckrSeg.fromId === 'CKR' ? aligned[0] : aligned[aligned.length - 1];
      const railA = {
        x: atCkr.x + atCkr.nx * DOUBLE_TRACK_LANE_OFFSET,
        y: atCkr.y + atCkr.ny * DOUBLE_TRACK_LANE_OFFSET,
      };
      const railB = {
        x: atCkr.x - atCkr.nx * DOUBLE_TRACK_LANE_OFFSET,
        y: atCkr.y - atCkr.ny * DOUBLE_TRACK_LANE_OFFSET,
      };
      const endSign =
        (atCkr.x - ckrLayout.center.x) * ckrLayout.cosA +
          (atCkr.y - ckrLayout.center.y) * ckrLayout.sinA >=
        0
          ? 1
          : -1;
      const mainTop = emplasemenLocalToWorld(
        ckrLayout,
        endSign * ckrLayout.outerThroatHalfLen,
        -DOUBLE_TRACK_LANE_OFFSET
      );
      const mainBot = emplasemenLocalToWorld(
        ckrLayout,
        endSign * ckrLayout.outerThroatHalfLen,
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

    // Depo terintegrasi tersambung lewat wesel depot_lead; Gambir tanpa depo
    const sguL = buildStationEmplasemenLayout(g, g.stations.SGU);
    expect(sguL.wesels.some((w) => w.kind === 'depot_lead')).toBe(true);
    expect(buildDepoYardLayout(g, g.stations.GMR)).toBeNull();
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

    // 1. DDT 4-track small station on Jatinegara–Bekasi (Klender, Buaran, Klender Baru, Cakung, Kranji):
    //    4 tracks total: North I & II (KAJJ straight, NO platform!) + South III & IV (KRL split around 1 center island platform!)
    const kldLayout = buildStationEmplasemenLayout(g, g.stations.KLD);
    expect(kldLayout.variant).toBe('ddt_small_4j');
    expect(kldLayout.verification).toBe('reference');
    expect(kldLayout.visualTrackCount).toBe(4);
    expect(kldLayout.platforms).toHaveLength(1);
    expect(kldLayout.platforms[0].kind).toBe('island');
    expect(kldLayout.platforms[0].tracks).toEqual([3, 4]); // North I & II have NO platform!
    expect(kldLayout.lanes.filter((l) => l.isMainline).map((l) => l.trackNo)).toEqual([1, 2, 3, 4]);
    // ALL 4 tracks (including KRL III & IV) stay 100% straight (zero bend/splay!) with 1 slim island platform between III & IV!
    const kldLane4 = kldLayout.lanes.find((l) => l.trackNo === 4)!;
    expect(kldLane4.throatLeftAcross).toBeUndefined();
    expect(kldLane4.throatRightAcross).toBeUndefined();
    expect(kldLane4.across).toBeCloseTo(0.54, 4);

    // 1a2. Bekasi – Cikarang Double-Track 4-track small station (`BKST, TB, CIT, MTM`):
    //      4 tracks, 2 island platforms serving 2 tracks each ([1,2] & [3,4]), II & III straight mainlines!
    const tbLayout = buildStationEmplasemenLayout(g, g.stations.TB);
    expect(tbLayout.variant).toBe('bks_ckr_4j');
    expect(tbLayout.visualTrackCount).toBe(4);
    expect(tbLayout.platforms).toHaveLength(2);
    expect(tbLayout.platforms[0].tracks).toEqual([1, 2]);
    expect(tbLayout.platforms[1].tracks).toEqual([3, 4]);

    // 1a3. Stasiun Bekasi (`BKS`, 8 tracks: I–IV KAJJ + V–VI KRL JNG + VII–VIII KRL CKR) & Cikarang (`CKR`, 8 tracks)!
    const bksLayout = buildStationEmplasemenLayout(g, g.stations.BKS);
    expect(bksLayout.variant).toBe('bks_ddt_hub_8j');
    expect(bksLayout.visualTrackCount).toBe(8);
    expect(bksLayout.platforms.map((p) => p.tracks)).toEqual([[1, 2], [3, 4], [5, 6], [7, 8]]);
    const ckrLayout = buildStationEmplasemenLayout(g, g.stations.CKR);
    expect(ckrLayout.variant).toBe('ckr_hub_8j');
    expect(ckrLayout.visualTrackCount).toBe(8);
    expect(ckrLayout.platforms.map((p) => p.tracks)).toEqual([[1, 2], [3, 4], [5, 6], [7, 8]]);

    // 1a4. Stasiun Matraman (`MTR`) & Depo KRL Bukit Duri (`BKD`) exist with clean emplasemens!
    expect(g.stations.MTR).toBeDefined();
    expect(g.stations.BKD).toBeDefined();
    const bkdLayout = buildStationEmplasemenLayout(g, g.stations.BKD);
    expect(bkdLayout.lanes.filter((l) => l.role === 'depot_siding').length).toBeGreaterThanOrEqual(4);

    // 1a5. Jakarta Kota (`JAKK`) independent wing exits: SEG_JAKK_KPB (Pasar Senen / Priok) & JAKK–JAY (Khusus JAKK–GMR–MRI)!
    const segKpb = g.segments.SEG_JAKK_KPB;
    const segJay = g.segments.SEG_CUSTOM_JAKK_JAY_51624;
    expect(g.segments.SEG_JAKK_AK).toBeUndefined();
    const pKpb = buildAlignedOpenTrackPoints(g, segKpb, 0.3)[0];
    const pJay = buildAlignedOpenTrackPoints(g, segJay, 0.3)[0];
    expect(Math.hypot(pKpb.x - pJay.x, pKpb.y - pJay.y)).toBeGreaterThan(0.8);
    // Dedicated JAKK-MRI via GMR platforms strictly isolate Tracks 10–12 from Tracks 1–9!
    const jakkEmp = buildStationEmplasemenLayout(g, g.stations.JAKK);
    const mriGmrPlats = jakkEmp.platforms.filter((p) => p.id.startsWith('PERON_JAKK_MRI_GMR'));
    expect(mriGmrPlats.length).toBeGreaterThanOrEqual(1);
    for (const p of mriGmrPlats) {
      expect(p.tracks.every((t) => t >= 10 && t <= 12)).toBe(true);
    }
    for (const p of jakkEmp.platforms) {
      if (!p.id.startsWith('PERON_JAKK_MRI_GMR')) {
        expect(p.tracks.every((t) => t <= 9)).toBe(true);
      }
    }

    // 1b. Double-track small station with center island PERON (Kemayoran — standard 2J KRL halt)
    const kmoLayout = buildStationEmplasemenLayout(g, g.stations.KMO);
    expect(kmoLayout.variant).toBe('double_island_2j');
    expect(kmoLayout.visualTrackCount).toBe(2);
    expect(kmoLayout.lanes.filter((l) => l.isMainline).map((l) => l.across)).toEqual([
      -DOUBLE_TRACK_LANE_OFFSET,
      DOUBLE_TRACK_LANE_OFFSET,
    ]);
    expect(kmoLayout.platforms).toHaveLength(1);
    expect(kmoLayout.platforms[0].kind).toBe('island');
    expect(kmoLayout.platforms[0].acrossCenter).toBeCloseTo(0, 5);

    // 1c. Manggarai dedicated Gambir-to-Ground-Level descending wesel ramp vs Upper Deck Jakarta–Bogor!
    const mriLayout = buildStationEmplasemenLayout(g, g.stations.MRI);
    expect(mriLayout.upperDeck).toBeDefined();
    expect(mriLayout.upperDeck!.label).toContain('JAKARTA–BOGOR');
    expect(mriLayout.upperToGroundRamp).toBeDefined();
    expect(mriLayout.upperToGroundRamp!.centerPts.length).toBeGreaterThanOrEqual(4);
    const gmrViaMriRoute = { segmentIds: ['SEG_GMR_GDD', 'SEG_GDD_CKI', 'SEG_CKI_MRI', 'SEG_MRI_MTR', 'SEG_MTR_JNG'], serviceType: 'passenger' as const };
    const bogorLineRoute = { segmentIds: ['SEG_CKI_MRI', 'SEG_MRI_TEB'], serviceType: 'commuter' as const };
    expect(isRouteUsingManggaraiGroundRamp(gmrViaMriRoute)).toBe(true);
    expect(isRouteUsingManggaraiGroundRamp(bogorLineRoute)).toBe(false);
    expect(resolveStationDeckForSegment(mriLayout, 'SEG_CKI_MRI', gmrViaMriRoute).isUpperDeck).toBeFalsy();
    expect(resolveStationDeckForSegment(mriLayout, 'SEG_CKI_MRI', bogorLineRoute).isUpperDeck).toBe(true);

    // 2. Double-track small station with outer side PERONs (Sudirman — mainlines never split, >= 4 tracks!)
    const sudLayout = buildStationEmplasemenLayout(g, g.stations.SUD);
    expect(sudLayout.variant).toBe('double_side_2j');
    expect(sudLayout.visualTrackCount).toBe(2);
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
      if (st.isJunctionNode) continue; // drawn freely on the map
      const layout = buildStationEmplasemenLayout(g, st);
      const mainLanes = layout.lanes.filter((l) => l.isMainline);
      const loopLanes = layout.lanes.filter((l) => l.role === 'passing_loop');

      const drawnTracks = getActiveMapOverrides().stationLayouts[st.id]?.tracks;
      if (drawnTracks) {
        // Drawn on the map: the drawing sets the number of tracks
        const numbered = drawnTracks.filter((t) => typeof t.trackNo === 'number');
        expect(layout.lanes.filter((l) => typeof l.trackNo === 'number')).toHaveLength(numbered.length);
      }

      // 1. All other small stations have >= 4 emplasemen tracks; single-track small has 1 main + 3 side loops (kiri-kanan or kiri-kiri)
      if (st.stationClass === 'kecil' && layout.visualTrackCount === 2 && layout.isDoubleTrack) {
        // Stasiun kecil KRL Jabodetabek: hanya 2 jalur utama
        expect(mainLanes.length).toBe(2);
      } else if (st.stationClass === 'kecil' && !drawnTracks) {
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

      // 2. Large stations have >= 6 additional tracks besides mainline(s), except fixed authentic Daop 1 hubs (GMR=4J, PSE=6J, JNG=6J with 4 dual-corridor mainlines + 2 loops, MRI=6J+4J layang, JAKK=12J with 6 corridor mainlines)!
      if (st.stationClass === 'besar') {
        const expectedMinLoops =
          st.id === 'GMR' || st.id === 'JNG'
            ? 2
            : st.id === 'PSE' || st.id === 'MRI'
              ? 4
              : 6;
        expect(
          loopLanes.length,
          `${st.id} besar must have >= ${expectedMinLoops} additional tracks besides mainline`
        ).toBeGreaterThanOrEqual(expectedMinLoops);
      }

      // 3. Perfect track-end & wesel connectivity across EVERY station!
      const turnouts = layout.wesels.filter(
        (w) =>
          w.kind === 'turnout' ||
          w.kind === 'depot_lead' ||
          w.kind === 'balai_yasa_lead' ||
          w.kind === 'freight_lead'
      );
      for (const lane of layout.lanes) {
        if (lane.isMainline) continue;
        const requiredEnds: Array<'left' | 'right'> =
          lane.connectsAt === 'both' ? ['left', 'right'] : [lane.connectsAt];
        for (const end of requiredEnds) {
          // The default map draws Bekasi track IV without a turnout at its west end.
          if (st.id === 'BKS' && lane.trackNo === 4 && end === 'left') continue;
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

      // Turnouts drawn on the map follow their own shape: crossovers at Jatinegara, a ladder at Cikarang.
      if (getActiveMapOverrides().stationLayouts[st.id]?.wesels) continue;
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
        const fAxis = fromLayout.upperDeck?.segmentIds.includes(seg.id) ? fromLayout.upperDeck : fromLayout;
        const p0 = aligned[0];
        const p1 = aligned[1];
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const dLen = Math.hypot(dx, dy);
        if (dLen > 1e-4) {
          // Cross product with station axis must be ~0 (dead-straight tail!)
          const cross = Math.abs((dx / dLen) * fAxis.sinA - (dy / dLen) * fAxis.cosA);
          expect(cross, `segment ${seg.id} start tail must leave ${seg.fromId} straight`).toBeLessThan(0.01);
        }
      }
      if (toLayout) {
        const tAxis = toLayout.upperDeck?.segmentIds.includes(seg.id) ? toLayout.upperDeck : toLayout;
        const pN = aligned[aligned.length - 1];
        const pPrev = aligned[aligned.length - 2];
        const dx = pN.x - pPrev.x;
        const dy = pN.y - pPrev.y;
        const dLen = Math.hypot(dx, dy);
        if (dLen > 1e-4) {
          const cross = Math.abs((dx / dLen) * tAxis.sinA - (dy / dLen) * tAxis.cosA);
          expect(cross, `segment ${seg.id} end tail must enter ${seg.toId} straight`).toBeLessThan(0.01);
        }
      }
    }
  });

  it('keeps low-zoom main tracks and high-zoom detailed rails 100% congruent (sebangun), maps overflow tracks to physical loops, and curves multi-car trainsets smoothly along bent rails', () => {
    const { g, routeId, trainId } = makeMapGame();
    const route = g.routes[routeId];

    // 1. Low-zoom (`alignedPoly.points`) and high-zoom detailed rail (`alignedPoly.openPts`) MUST be 100% congruent!
    for (const segId of route.segmentIds) {
      const seg = g.segments[segId];
      if (!seg) continue;
      const alignedPoly = getAlignedSegmentPolyline(g, seg);
      expect(alignedPoly.points.length).toBeGreaterThanOrEqual(2);
      if (alignedPoly.openPts.length < 2) continue;

      // Every single openPts vertex MUST appear verbatim inside alignedPoly.points (exact geometric identity!)
      const firstOpen = alignedPoly.openPts[0];
      const startIdx = alignedPoly.points.findIndex(
        (p) => Math.hypot(p.x - firstOpen.x, p.y - firstOpen.y) < 1e-6
      );
      expect(startIdx, `${segId} openPts[0] must lie verbatim in alignedPoly.points`).toBeGreaterThanOrEqual(0);
      for (let i = 0; i < alignedPoly.openPts.length; i++) {
        const a = alignedPoly.openPts[i];
        const b = alignedPoly.points[startIdx + i];
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(1e-6);
      }
    }

    // 2. Overflow passing-loop track numbers (e.g. Track 3 & Track 4 at a 4J small station with 2 logical platforms)
    //    map directly onto the spare physical passing loops (III / IV) instead of stacking on Track I!
    const smallSt = Object.values(g.stations).find((s) => s.stationClass === 'kecil' && s.unlocked)!;
    const smallLayout = buildStationEmplasemenLayout(g, smallSt);
    const ac1 = getLaneAcrossForPlatformTrack(smallLayout, 1);
    const ac2 = getLaneAcrossForPlatformTrack(smallLayout, 2);
    const ac3 = getLaneAcrossForPlatformTrack(smallLayout, 3);
    expect(Math.abs(ac3 - ac1)).toBeGreaterThan(0.1);
    expect(Math.abs(ac3 - ac2)).toBeGreaterThan(0.1);

    // 3. Multi-car trainset on a curved corridor bends smoothly carriage-by-carriage along the exact aligned rail!
    // Pick the segment on GMR-BD with the highest angular curvature across its aligned polyline
    let bestSegIdx = 0;
    let bestCurv = 0;
    for (let idx = 0; idx < route.segmentIds.length; idx++) {
      const seg = g.segments[route.segmentIds[idx]];
      if (!seg) continue;
      const ap = getAlignedSegmentPolyline(g, seg);
      if (ap.openPts.length < 5) continue;
      let segCurv = 0;
      for (let i = 1; i < ap.openPts.length; i++) {
        let da = ap.openPts[i].angle - ap.openPts[i - 1].angle;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        segCurv += Math.abs(da);
      }
      if (segCurv > bestCurv) {
        bestCurv = segCurv;
        bestSegIdx = idx;
      }
    }
    expect(bestCurv).toBeGreaterThan(0.15);

    const curvedSeg = g.segments[route.segmentIds[bestSegIdx]];
    const curvedPoly = getAlignedSegmentPolyline(g, curvedSeg);
    // Find the exact progress on `curvedPoly` where the rail bends most sharply
    let peakIdx = Math.floor(curvedPoly.points.length * 0.5);
    let maxTurn = 0;
    for (let i = 1; i < curvedPoly.points.length - 1; i++) {
      const a0 = Math.atan2(
        curvedPoly.points[i].y - curvedPoly.points[i - 1].y,
        curvedPoly.points[i].x - curvedPoly.points[i - 1].x
      );
      const a1 = Math.atan2(
        curvedPoly.points[i + 1].y - curvedPoly.points[i].y,
        curvedPoly.points[i + 1].x - curvedPoly.points[i].x
      );
      let da = a1 - a0;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) > maxTurn) {
        maxTurn = Math.abs(da);
        peakIdx = i;
      }
    }
    // Position the train head slightly past the peak bend so the consist straddles the curve
    const peakArc = curvedPoly.cumLen[peakIdx] ?? curvedPoly.totalLen * 0.5;
    const curvedProg = Math.max(0.15, Math.min(0.95, (peakArc + 1.4) / Math.max(0.01, curvedPoly.totalLen)));

    const trainOnCurve = {
      ...g.trainsets[trainId],
      status: 'running' as const,
      currentSegmentIndex: bestSegIdx,
      direction: 1 as const,
      segmentProgress: curvedProg,
      lastStationId: route.stationIds[bestSegIdx],
    };

    // Sample loco + 5 trailing coaches with realistic unit length straddling the curve
    const samples = [0.2, 0.8, 1.4, 2.0, 2.6, 3.2].map((off) =>
      sampleTrainUnitWithTrackSwitch(g, trainOnCurve, off, curvedProg, 3.6, 0, 0.52)
    );

    // Every carriage must hug the unified aligned polyline closely (never detached on a straight shortcut!)
    for (const s of samples) {
      let minDist = Infinity;
      for (let i = 0; i < curvedPoly.points.length; i++) {
        const d = Math.hypot(s.x - curvedPoly.points[i].x, s.y - curvedPoly.points[i].y);
        if (d < minDist) minDist = d;
      }
      // Within DOUBLE_TRACK_LANE_OFFSET (0.18) + small discretization margin
      expect(minDist).toBeLessThan(DOUBLE_TRACK_LANE_OFFSET + 0.35);
    }

    // Verify carriage orientations actually curve (not all identical rigid angle across the bend!)
    const angleSpread = samples.reduce((maxDiff, s) => {
      let da = s.angle - samples[0].angle;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      return Math.max(maxDiff, Math.abs(da));
    }, 0);
    expect(angleSpread).toBeGreaterThan(0.02);
  });

  it('aligns train wesel turning points and animated route arrows precisely across DDT, Bekasi, Cikarang, BKS-CKR & JAKK 3-wing hubs', () => {
    const { g } = makeMapGame();
    const unlockedG = {
      ...g,
      stations: Object.fromEntries(
        Object.entries(g.stations).map(([id, st]) => [id, { ...st, unlocked: true }])
      ),
      segments: Object.fromEntries(
        Object.entries(g.segments).map(([id, seg]) => [
          id,
          { ...seg, unlocked: true, isElectrified: true },
        ])
      ),
    };

    // 1. DDT 4-track small station KLD: ALL 4 tracks (including KRL III & IV) stay 100% DEAD STRAIGHT (zero bend!)
    const kldLayout = getCachedStationEmplasemen(unlockedG, 'KLD')!;
    expect(kldLayout.variant).toBe('ddt_small_4j');
    const kldAtCenter = sampleStationTrackAcrossAtAlong(kldLayout, 4, 'left', 0, 0.54);
    const kldAtThroat = sampleStationTrackAcrossAtAlong(kldLayout, 4, 'left', kldLayout.outerThroatHalfLen, 0.54);
    expect(kldAtCenter.across).toBeCloseTo(0.54, 2);
    expect(kldAtThroat.across).toBeCloseTo(0.54, 2);

    const kldArrow = buildThroatArrowPath(unlockedG, {
      trainId: 'krl_1',
      trainName: 'KRL CKR',
      stationId: 'KLD',
      segmentId: 'SEG_JNG_KLD_B_841',
      fromStId: 'JNC_JNG_KLD_841',
      toStId: 'KLD',
      dirKey: 'AB_KRL',
      platformTrack: 4,
      weselState: 'normal',
      phase: 'approaching',
      aspect: 'green',
      blockIndex: 0,
      blockCount: 1,
      progress: 0.85,
    });
    expect(kldArrow.length).toBeGreaterThan(5);
    const kldArrowEnd = kldArrow[kldArrow.length - 1];
    const kldTargetCenter = emplasemenLocalToWorld(kldLayout, 0, getLaneAcrossForPlatformTrack(kldLayout, 4));
    expect(Math.hypot(kldArrowEnd.x - kldTargetCenter.x, kldArrowEnd.y - kldTargetCenter.y)).toBeLessThan(0.05);

    // 2. Bekasi-Cikarang 4-track small station TB: overtaking loop Track IV follows exact wesel turnout chain!
    const tbLayout = getCachedStationEmplasemen(unlockedG, 'TB')!;
    expect(tbLayout.variant).toBe('bks_ckr_4j');
    const tbChainLeft = collectStationTurnoutChain(tbLayout, 'left', 4);
    expect(tbChainLeft.length).toBeGreaterThanOrEqual(1);
    const tbArrow = buildThroatArrowPath(unlockedG, {
      trainId: 'krl_2',
      trainName: 'KRL TB',
      stationId: 'TB',
      segmentId: 'SEG_BKST_TB',
      fromStId: 'BKST',
      toStId: 'TB',
      dirKey: 'AB',
      platformTrack: 4,
      weselState: 'reverse',
      phase: 'approaching',
      aspect: 'yellow',
      blockIndex: 0,
      blockCount: 1,
      progress: 0.85,
    });
    expect(tbArrow.length).toBeGreaterThan(5);
    const tbEnd = tbArrow[tbArrow.length - 1];
    const tbTarget = emplasemenLocalToWorld(tbLayout, 0, getLaneAcrossForPlatformTrack(tbLayout, 4));
    expect(Math.hypot(tbEnd.x - tbTarget.x, tbEnd.y - tbTarget.y)).toBeLessThan(0.05);

    // 3. Cikarang 8-track hub (CKR): West double track branches smoothly through multi-step KRL ladder into Track VIII!
    const ckrLayout = getCachedStationEmplasemen(unlockedG, 'CKR')!;
    expect(ckrLayout.variant).toBe('ckr_hub_8j');
    const ckrChain = collectStationTurnoutChain(ckrLayout, 'left', 8);
    expect(ckrChain.length).toBeGreaterThanOrEqual(2);
    const ckrArrow = buildThroatArrowPath(unlockedG, {
      trainId: 'krl_3',
      trainName: 'KRL CKR 8',
      stationId: 'CKR',
      segmentId: 'SEG_MTM_CKR_B_780',
      fromStId: 'JNC_MTM_CKR_780',
      toStId: 'CKR',
      dirKey: 'AB',
      platformTrack: 8,
      weselState: 'reverse',
      phase: 'approaching',
      aspect: 'yellow',
      blockIndex: 0,
      blockCount: 1,
      progress: 0.88,
    });
    expect(ckrArrow.length).toBeGreaterThan(8);
    const ckrEnd = ckrArrow[ckrArrow.length - 1];
    const ckrTarget = emplasemenLocalToWorld(ckrLayout, 0, getLaneAcrossForPlatformTrack(ckrLayout, 8));
    expect(Math.hypot(ckrEnd.x - ckrTarget.x, ckrEnd.y - ckrTarget.y)).toBeLessThan(0.05);
    // Verify smooth step-to-step progression (zero disjoint jumps across multi-step ladder!)
    for (let i = 1; i < ckrArrow.length; i++) {
      expect(Math.hypot(ckrArrow[i].x - ckrArrow[i - 1].x, ckrArrow[i].y - ckrArrow[i - 1].y)).toBeLessThan(1.2);
    }

    // 4. Bekasi 8-track hub (BKS): KRL West (Track V) & KRL East (Track VII) arrows land dead-on target rails!
    const bksLayout = getCachedStationEmplasemen(unlockedG, 'BKS')!;
    expect(bksLayout.variant).toBe('bks_ddt_hub_8j');
    const bksKrlEastArrow = buildThroatArrowPath(unlockedG, {
      trainId: 'krl_4',
      trainName: 'KRL BKS-CKR',
      stationId: 'BKS',
      segmentId: 'SEG_KRJ_BKS',
      fromStId: 'KRJ',
      toStId: 'BKS',
      dirKey: 'AB_KRL',
      platformTrack: 7,
      weselState: 'normal',
      phase: 'approaching',
      aspect: 'green',
      blockIndex: 0,
      blockCount: 1,
      progress: 0.88,
    });
    expect(bksKrlEastArrow.length).toBeGreaterThan(5);
    const bksEnd = bksKrlEastArrow[bksKrlEastArrow.length - 1];
    const bksTarget = emplasemenLocalToWorld(bksLayout, 0, getLaneAcrossForPlatformTrack(bksLayout, 7));
    expect(Math.hypot(bksEnd.x - bksTarget.x, bksEnd.y - bksTarget.y)).toBeLessThan(0.05);

    // 5. Jakarta Kota (JAKK) 12-track 3-wing terminus: side track I (Pasar Senen wing) & XI (Manggarai wing) arrows align cleanly!
    const jakkLayout = getCachedStationEmplasemen(unlockedG, 'JAKK')!;
    expect(jakkLayout.variant).toBe('jakarta_kota_terminus');
    const jakkEnd = jakkLayout.terminusDeadEnd === 'left' ? 'right' : 'left';
    expect(collectStationTurnoutChain(jakkLayout, jakkEnd, 1).length).toBeGreaterThanOrEqual(2);
    const jakkArrow = buildThroatArrowPath(unlockedG, {
      trainId: 'ka_jakk',
      trainName: 'KA JAKK',
      stationId: 'JAKK',
      segmentId: 'SEG_CUSTOM_JAKK_JAY_51624',
      fromStId: 'JAY',
      toStId: 'JAKK',
      dirKey: 'BA',
      platformTrack: 11,
      weselState: 'normal',
      phase: 'approaching',
      aspect: 'green',
      blockIndex: 0,
      blockCount: 1,
      progress: 0.88,
    });
    expect(jakkArrow.length).toBeGreaterThan(4);
    const jakkArrowEnd = jakkArrow[jakkArrow.length - 1];
    const jakkTarget = emplasemenLocalToWorld(jakkLayout, 0, getLaneAcrossForPlatformTrack(jakkLayout, 11));
    expect(Math.hypot(jakkArrowEnd.x - jakkTarget.x, jakkArrowEnd.y - jakkTarget.y)).toBeLessThan(0.05);

    // 6. New Daop 1 Hub Overhaul Verifications:
    // 6a. Matraman (`MTR`) ALWAYS renders visibly even between MRI & JNG (fixes missing Matraman emplasemen visual!)
    const mtrLayout = getCachedStationEmplasemen(unlockedG, 'MTR')!;
    const visAroundMtr = selectVisibleEmplasemenStations(
      unlockedG,
      {
        minX: mtrLayout.center.x - 20,
        maxX: mtrLayout.center.x + 20,
        minY: mtrLayout.center.y - 20,
        maxY: mtrLayout.center.y + 20,
      },
      null
    );
    expect(visAroundMtr.some((l) => l.stationId === 'MTR')).toBe(true);

    // 6b. Depo Jatinegara is its own node (`DP_DJNG`), east of a depot-free `JNG` with 6 tracks (`II-III` KAJJ, `IV-V` KRL)!
    const jngLayout = getCachedStationEmplasemen(unlockedG, 'JNG')!;
    expect(jngLayout.variant).toBe('jng_hub_6j');
    expect(jngLayout.integratedDepot).toBeUndefined();
    expect(unlockedG.stations.DP_DJNG.lng).toBeGreaterThan(unlockedG.stations.JNG.lng);
    expect(jngLayout.visualTrackCount).toBe(6);

    // 6c. Depo KRL Bukit Duri (`BKD`) branches cleanly straight SE off Manggarai East of `SEG_MRI_TEB` (zero X-tangle!)
    expect(unlockedG.stations.BKD.lng).toBeGreaterThan(unlockedG.stations.TEB.lng);
    expect(unlockedG.segments.SEG_MRI_BKD.waypoints.length).toBeGreaterThanOrEqual(1);
    const bkdOpen = getAlignedSegmentPolyline(unlockedG, unlockedG.segments.SEG_MRI_BKD).openPts;
    const tebOpen = getAlignedSegmentPolyline(unlockedG, unlockedG.segments.SEG_MRI_TEB).openPts;
    expect(bkdOpen.length).toBeGreaterThanOrEqual(2);
    expect(tebOpen.length).toBeGreaterThanOrEqual(2);
    // Midpoint of SEG_MRI_BKD must sit strictly east (+x) of SEG_MRI_TEB midpoint
    expect(bkdOpen[Math.floor(bkdOpen.length / 2)].x).toBeGreaterThan(
      tebOpen[Math.floor(tebOpen.length / 2)].x + 0.5
    );

    // 6d. Manggarai (`MRI`) Upper Layang = 4 tracks (L1-L4) & 2 platforms + Ground = 6 tracks (I-VI) + smooth non-kinked north ramp!
    const mriL = getCachedStationEmplasemen(unlockedG, 'MRI')!;
    expect(mriL.visualTrackCount).toBe(6);
    expect(mriL.upperDeck?.visualTrackCount).toBe(4);
    expect(mriL.upperDeck?.platforms).toHaveLength(2);
    expect(mriL.upperDeck?.platforms[0].tracks).toEqual([7, 8]); // Bogor
    expect(mriL.upperDeck?.platforms[1].tracks).toEqual([9, 10]); // Jakarta Kota
    expect(mriL.upperToGroundRamp).toBeDefined();
    const rampPts = mriL.upperToGroundRamp!.centerPts;
    const rampChord = Math.hypot(
      rampPts[rampPts.length - 1].x - rampPts[0].x,
      rampPts[rampPts.length - 1].y - rampPts[0].y
    );
    expect(rampChord).toBeGreaterThan(0.6);
    // Adjacent ramp tangents must never reverse direction (eliminates the old north S-pretzel)
    for (let i = 1; i < rampPts.length; i++) {
      const dot =
        Math.cos(rampPts[i - 1].angle) * Math.cos(rampPts[i].angle) +
        Math.sin(rampPts[i - 1].angle) * Math.sin(rampPts[i].angle);
      expect(dot).toBeGreaterThan(0.75);
    }

    // 6e. Kampung Bandan (`KPB`) 2-level crossing station + `SEG_KPB_AK` cleanly clears Jakarta Kota (`JAKK`)!
    const kpbL = getCachedStationEmplasemen(unlockedG, 'KPB')!;
    expect(kpbL.variant).toBe('kpb_multilevel');
    expect(kpbL.visualTrackCount).toBe(6);
    expect(kpbL.platforms).toHaveLength(2);
    expect(kpbL.upperDeck?.visualTrackCount).toBe(2);
    expect(kpbL.upperDeck?.platforms).toHaveLength(2);
    expect(kpbL.upperDeck?.segmentIds).toEqual(['SEG_JAKK_KPB', 'SEG_KPB_AC']);
    expect(unlockedG.segments.SEG_KPB_AK).toBeDefined();
    const kpbAkPts = getAlignedSegmentPolyline(unlockedG, unlockedG.segments.SEG_KPB_AK).points;
    let minKpbAkDistToJakk = Infinity;
    for (const pt of kpbAkPts) {
      const d = Math.hypot(pt.x - jakkLayout.center.x, pt.y - jakkLayout.center.y);
      if (d < minKpbAkDistToJakk) minKpbAkDistToJakk = d;
    }
    expect(minKpbAkDistToJakk).toBeGreaterThan(jakkLayout.outerThroatHalfLen + 1.5);

    // 6f. Tanah Abang (`THB`, 6 tracks & 4 platforms) and Duri (`DU`, 5 tracks)!
    const thbL = getCachedStationEmplasemen(unlockedG, 'THB')!;
    expect(thbL.variant).toBe('thb_hub_6j');
    expect(thbL.visualTrackCount).toBe(6);
    expect(thbL.platforms).toHaveLength(4);
    const duL = getCachedStationEmplasemen(unlockedG, 'DU')!;
    expect(duL.variant).toBe('du_hub_5j');
    expect(duL.visualTrackCount).toBe(5);

    // 6g. Viaduct train occlusion layering (`isTrainOnElevatedDeck`):
    // Ground train on KPB Bawah (`SEG_KPB_AK`) -> false (occluded under viaduct); Upper train (`SEG_JAKK_KPB`) -> true (rides on top!)
    const trainStub = Object.values(unlockedG.trainsets)[0];
    if (trainStub) {
      const dummyGroundRoute = {
        id: 'R_KPB_GND',
        name: 'KRL Bawah',
        color: '#000',
        serviceType: 'commuter' as const,
        stationIds: ['AK', 'KPB', 'RJW'],
        segmentIds: ['SEG_KPB_AK', 'SEG_KPB_RJW'],
        totalDistanceKm: 5,
        fares: { economy: 5000, executive: 5000, luxury: 5000 },
        localFares: {},
        schedule: { firstDepartureMin: 300, returnDepartureMin: 360, tripsPerDay: 8, headwayMin: 60, configured: true },
        psoContractId: null,
        turnaroundMin: 10,
        active: true,
        totalPassengers: 0,
        totalRevenue: 0,
      };
      const dummyUpperRoute = {
        ...dummyGroundRoute,
        id: 'R_KPB_UP',
        stationIds: ['JAKK', 'KPB', 'AC'],
        segmentIds: ['SEG_JAKK_KPB', 'SEG_KPB_AC'],
      };
      const stOccl = {
        ...unlockedG,
        routes: { ...unlockedG.routes, R_KPB_GND: dummyGroundRoute, R_KPB_UP: dummyUpperRoute },
      };
      expect(
        isTrainOnElevatedDeck(stOccl, {
          ...trainStub,
          status: 'running',
          routeId: 'R_KPB_GND',
          currentSegmentIndex: 0,
          direction: 1,
          segmentProgress: 0.9,
        })
      ).toBe(false);
      expect(
        isTrainOnElevatedDeck(stOccl, {
          ...trainStub,
          status: 'running',
          routeId: 'R_KPB_UP',
          currentSegmentIndex: 0,
          direction: 1,
          segmentProgress: 0.9,
        })
      ).toBe(true);

      // 6h. Push-pull shunting through terminus `JAKK` NEVER folds carriages into a V-shape!
      const shuntTrain = {
        ...trainStub,
        status: 'waiting_schedule' as const,
        activeShuntRun: {
          kind: 'station_to_depot' as const,
          fromStationId: 'KPB',
          toStationId: 'JAY',
          pathStationIds: ['KPB', 'JAKK', 'JAY'],
          pathSegmentIds: ['SEG_JAKK_KPB', 'SEG_CUSTOM_JAKK_JAY_51624'],
          currentPathIndex: 1,
          segmentProgress: 0.08,
          speedKmh: 45,
        },
      };
      const shSamples = [0.1, 0.5, 0.9, 1.3].map((off) =>
        sampleTrainUnitWithTrackSwitch(stOccl, shuntTrain, off, 0.08, 1.8, 0, 0.35)
      );
      for (let i = 1; i < shSamples.length; i++) {
        let da = shSamples[i].angle - shSamples[i - 1].angle;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        expect(Math.abs(da)).toBeLessThan(0.9); // Zero 180-degree V-fold kink!
      }
    }
  });

  it('places Tanah Abang (THB) Rangkasbitung tracks west of Manggarai/Angke mainlines with zero south crossing, and connects Duri (DU) Tangerang tracks to both Angke and Tanah Abang with a smooth DU-AK curve', () => {
    const { g } = makeMapGame();
    const unlockedG = {
      ...g,
      stations: Object.fromEntries(
        Object.entries(g.stations).map(([id, st]) => [id, { ...st, unlocked: true }])
      ),
      segments: Object.fromEntries(
        Object.entries(g.segments).map(([id, seg]) => [id, { ...seg, unlocked: true }])
      ),
    };

    // 1. Stasiun Tanah Abang (THB): tracks I-II (Rangkasbitung) sit strictly WEST (smaller world X) than tracks IV-V (Angke/Manggarai)
    const thb = getCachedStationEmplasemen(unlockedG, 'THB')!;
    const thbT1 = thb.lanes.find((l) => l.trackNo === 1)!;
    const thbT2 = thb.lanes.find((l) => l.trackNo === 2)!;
    const thbT4 = thb.lanes.find((l) => l.trackNo === 4)!;
    const thbT5 = thb.lanes.find((l) => l.trackNo === 5)!;
    const pT1 = emplasemenLocalToWorld(thb, 0, thbT1.across);
    const pT2 = emplasemenLocalToWorld(thb, 0, thbT2.across);
    const pT4 = emplasemenLocalToWorld(thb, 0, thbT4.across);
    const pT5 = emplasemenLocalToWorld(thb, 0, thbT5.across);
    expect(Math.max(pT1.x, pT2.x)).toBeLessThan(Math.min(pT4.x, pT5.x));

    // South throat anchors: SEG_THB_PLM exits strictly west of SEG_THB_KAT (no crossing!)
    const segPlm = unlockedG.segments.SEG_THB_PLM;
    const segKat = unlockedG.segments.SEG_THB_KAT;
    const plmPts = buildAlignedOpenTrackPoints(unlockedG, segPlm, 0.25);
    const katPts = buildAlignedOpenTrackPoints(unlockedG, segKat, 0.25);
    const plmAtThb = segPlm.fromId === 'THB' ? plmPts[0] : plmPts[plmPts.length - 1];
    const katAtThb = segKat.fromId === 'THB' ? katPts[0] : katPts[katPts.length - 1];
    expect(plmAtThb.x).toBeLessThan(katAtThb.x);

    // 2. Stasiun Duri (DU): Tangerang tracks I-II sit strictly WEST of Angke-THB mainlines III-IV
    const du = getCachedStationEmplasemen(unlockedG, 'DU')!;
    const duT1 = du.lanes.find((l) => l.trackNo === 1)!;
    const duT2 = du.lanes.find((l) => l.trackNo === 2)!;
    const duT3 = du.lanes.find((l) => l.trackNo === 3)!;
    const duT4 = du.lanes.find((l) => l.trackNo === 4)!;
    const pDu1 = emplasemenLocalToWorld(du, 0, duT1.across);
    const pDu2 = emplasemenLocalToWorld(du, 0, duT2.across);
    const pDu3 = emplasemenLocalToWorld(du, 0, duT3.across);
    const pDu4 = emplasemenLocalToWorld(du, 0, duT4.across);
    expect(Math.max(pDu1.x, pDu2.x)).toBeLessThan(Math.min(pDu3.x, pDu4.x));

    // Small curved turnouts W8A (left/north -> Angke) & W8B (right/south -> Tanah Abang) connect Tangerang track II to mainline III at BOTH ends!
    const w8a = du.wesels.find((w) => w.id === 'W8A' && w.end === 'left' && w.kind === 'turnout');
    const w8b = du.wesels.find((w) => w.id === 'W8B' && w.end === 'right' && w.kind === 'turnout');
    expect(w8a).toBeDefined();
    expect(w8b).toBeDefined();
    expect(w8a!.fromLocal.across).toBeCloseTo(duT3.across, 4);
    expect(w8a!.toLocal.across).toBeCloseTo(duT2.across, 4);
    expect(w8b!.fromLocal.across).toBeCloseTo(duT3.across, 4);
    expect(w8b!.toLocal.across).toBeCloseTo(duT2.across, 4);

    // SEG_DU_GRG exits strictly WEST of SEG_DU_THB at Duri (no crossing!)
    const segGrg = unlockedG.segments.SEG_DU_GRG;
    const segDuThb = unlockedG.segments.SEG_DU_THB;
    const grgPts = buildAlignedOpenTrackPoints(unlockedG, segGrg, 0.25);
    const duThbPts = buildAlignedOpenTrackPoints(unlockedG, segDuThb, 0.25);
    const grgAtDu = segGrg.fromId === 'DU' ? grgPts[0] : grgPts[grgPts.length - 1];
    const thbAtDu = segDuThb.fromId === 'DU' ? duThbPts[0] : duThbPts[duThbPts.length - 1];
    expect(grgAtDu.x).toBeLessThan(thbAtDu.x);

    // 3. Smooth Duri <-> Angke (`SEG_AK_DU`) curve: zero sharp kinks along aligned open points!
    const segAkDu = unlockedG.segments.SEG_AK_DU;
    const akDuPts = buildAlignedOpenTrackPoints(unlockedG, segAkDu, 0.25);
    expect(akDuPts.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < akDuPts.length; i++) {
      const dot =
        Math.cos(akDuPts[i - 1].angle) * Math.cos(akDuPts[i].angle) +
        Math.sin(akDuPts[i - 1].angle) * Math.sin(akDuPts[i].angle);
      expect(dot).toBeGreaterThan(0.92);
    }
  });

  it('builds real traversable Freight Terminal K1..K3 tracks with freight_lead wesels and guides freight trains physically onto/off cargo sidings', () => {
    const { g } = makeMapGame();
    const freightGame = {
      ...g,
      stations: Object.fromEntries(
        Object.entries(g.stations).map(([id, st]) => [id, { ...st, unlocked: true }])
      ),
      segments: Object.fromEntries(
        Object.entries(g.segments).map(([id, seg]) => [id, { ...seg, unlocked: true }])
      ),
      freightTerminals: {
        ...(g.freightTerminals ?? {}),
        BD: createTerminalState('BD', 2),
        CN: createTerminalState('CN', 3),
        JAKK: createTerminalState('JAKK', 2),
      },
    };

    // Through station BD Lv 2 -> 2 traversable cargo tracks K1, K2 connected at BOTH ends
    const bdLayout = getCachedStationEmplasemen(freightGame, 'BD')!;
    expect(bdLayout.integratedFreight?.level).toBe(2);
    const bdFreightLanes = bdLayout.lanes.filter((l) => l.role === 'freight_siding');
    expect(bdFreightLanes.map((l) => l.roman)).toEqual(['K1', 'K2']);
    expect(bdFreightLanes.every((l) => l.connectsAt === 'both')).toBe(true);
    expect(getIntegratedFreightWorldCenter(bdLayout)).not.toBeNull();
    // Both left & right throats have connected turnout chains all the way to K1 and K2
    expect(collectFreightTurnoutChain(bdLayout, 'left', 'K1').length).toBeGreaterThanOrEqual(1);
    expect(collectFreightTurnoutChain(bdLayout, 'right', 'K2').length).toBeGreaterThanOrEqual(2);

    // Terminus JAKK Lv 2 -> K1, K2 connected exclusively on open throat ('right')
    const jakkLayout = getCachedStationEmplasemen(freightGame, 'JAKK')!;
    expect(jakkLayout.integratedFreight?.level).toBe(2);
    const jakkFreightLanes = jakkLayout.lanes.filter((l) => l.role === 'freight_siding');
    expect(jakkFreightLanes.map((l) => l.roman)).toEqual(['K1', 'K2']);
    expect(jakkFreightLanes.every((l) => l.connectsAt === 'right')).toBe(true);
    expect(collectFreightTurnoutChain(jakkLayout, 'right', 'K1').length).toBeGreaterThanOrEqual(1);

    // Every freight_lead wesel on BD, CN, JAKK connects strictly vertex-to-vertex onto its parent rail
    for (const stId of ['BD', 'CN', 'JAKK']) {
      const l = getCachedStationEmplasemen(freightGame, stId)!;
      const leads = l.wesels.filter((w) => w.kind === 'freight_lead');
      expect(leads.length).toBeGreaterThan(0);
      for (const w of leads) {
        const parent = l.lanes.find((ln) => Math.abs(ln.across - w.fromLocal.across) < 1e-4);
        const child = l.lanes.find((ln) => Math.abs(ln.across - w.toLocal.across) < 1e-4);
        expect(parent).toBeDefined();
        expect(child?.role).toBe('freight_siding');
        expect(Math.abs(w.fromLocal.along)).toBeGreaterThan(Math.abs(w.toLocal.along) - 1e-6);
      }
    }

    // Physical freight train placement & wesel traversal into/out of BD Freight Terminal K2
    const k1 = bdFreightLanes[0];
    const k2 = bdFreightLanes[1];
    const sampledStraight = sampleStationFreightAcrossAtAlong(bdLayout, 2, 'left', k2.platformHalfLen * 0.5, 0);
    expect(sampledStraight.across).toBeCloseTo(k2.across, 4);
    expect(sampledStraight.dAcrossDAlongAbs).toBeCloseTo(0, 4);

    // Build a freight route terminating at BD (KAC <-> BD) and sample stopped, departing, and approaching positions
    const baseTrain = Object.values(freightGame.trainsets)[0];
    const segBdKac = Object.values(freightGame.segments).find(
      (s) => (s.fromId === 'BD' && s.toId === 'KAC') || (s.fromId === 'KAC' && s.toId === 'BD')
    )!;
    const freightRoute = {
      id: 'R_FRT_TEST',
      name: 'KA Barang Peti Kemas KAC–BD',
      color: '#d97706',
      serviceType: 'freight' as const,
      stationIds: ['KAC', 'BD'],
      stopStationIds: ['KAC', 'BD'],
      segmentIds: [segBdKac.id],
      totalDistanceKm: segBdKac.distanceKm,
      fares: { economy: 0, executive: 0, luxury: 0 },
      localFares: {},
      schedule: { firstDepartureMin: 300, returnDepartureMin: 420, tripsPerDay: 2, headwayMin: 120, configured: true },
      psoContractId: null,
      turnaroundMin: 20,
      active: true,
      totalPassengers: 0,
      totalRevenue: 0,
    };
    const testGame = {
      ...freightGame,
      routes: { ...freightGame.routes, [freightRoute.id]: freightRoute },
    };
    const stoppedFreightTrain = {
      ...baseTrain,
      routeId: freightRoute.id,
      carriageSpecIds: ['GD_FLAT', 'GD_FLAT', 'GD_FLAT'],
      status: 'boarding' as const,
      stablingLocation: 'station_platform' as const,
      lastStationId: 'BD',
      currentSegmentIndex: 0,
      direction: -1 as const,
      segmentProgress: 0,
      assignedPlatformTrack: null,
      assignedFreightSidingSlot: 1,
    };
    const stoppedSample = sampleTrainUnitWithTrackSwitch(testGame, stoppedFreightTrain, 0, 0, 1.2, 0, 0.3);
    expect(stoppedSample.lateralShift).toBeCloseTo(k1.across, 3);

    const approachingFreightTrain = {
      ...stoppedFreightTrain,
      status: 'running' as const,
      lastStationId: 'KAC',
      direction: 1 as const,
      segmentProgress: 0.995,
      assignedFreightSidingSlot: 1,
    };
    const approachEndSample = sampleTrainUnitWithTrackSwitch(testGame, approachingFreightTrain, 0, 0.999, 1.2, 0, 0.3);
    expect(approachEndSample.lateralShift).toBeCloseTo(k1.across, 2);

    const departingFreightTrain = {
      ...stoppedFreightTrain,
      status: 'running' as const,
      lastStationId: 'BD',
      direction: -1 as const,
      segmentProgress: 0.002,
      assignedFreightSidingSlot: 1,
    };
    // Zero teleport at initial departure (prog = 0.001 stays locked to K1 stopped position),
    // and as train pulls out (prog = 0.08), rear wagon stays on K1 while lead loco glides off across freight_lead wesel!
    const departStartSample = sampleTrainUnitWithTrackSwitch(testGame, departingFreightTrain, 0, 0.001, 1.2, 0, 0.3);
    expect(departStartSample.lateralShift).toBeCloseTo(k1.across, 2);
    const departRearSample = sampleTrainUnitWithTrackSwitch(testGame, departingFreightTrain, 1.18, 0.08, 1.2, 0, 0.3);
    const departLeadSample = sampleTrainUnitWithTrackSwitch(testGame, departingFreightTrain, 0, 0.08, 1.2, 0, 0.3);
    expect(departRearSample.lateralShift).toBeCloseTo(k1.across, 2);
    expect(Math.abs(departLeadSample.lateralShift)).toBeLessThan(Math.abs(k1.across));
  });

  it('fixes Manggarai ramp & SEG_MRI_BKD bridges, supports ramp deletion, grid-snapped wesels, and Depot double-track sync', () => {
    const { g } = makeMapGame();
    const unlockedG = {
      ...g,
      stations: Object.fromEntries(
        Object.entries(g.stations).map(([id, st]) => [id, { ...st, unlocked: true }])
      ),
      segments: Object.fromEntries(
        Object.entries(g.segments).map(([id, seg]) => [id, { ...seg, unlocked: true }])
      ),
    };

    try {
      clearLocalDraftOverrides();

      // 1. Manggarai ramp has seamless bridge rails to Ground Tracks I & II, monotonic smooth curve (zero kink/cusp),
      //    exact alignment with rendered SEG_CKI_MRI curve, and SEG_MRI_BKD bridges Tracks V & VI!
      const mriLayout = buildStationEmplasemenLayout(unlockedG, unlockedG.stations.MRI);
      expect(mriLayout.upperToGroundRamp).toBeDefined();
      const ramp = mriLayout.upperToGroundRamp!;
      expect(ramp.groundBridgeRails.length).toBe(2);
      const ckiAligned = getAlignedSegmentPolyline(unlockedG, unlockedG.segments.SEG_CKI_MRI);
      const closestCki = ckiAligned.openPts.reduce(
        (best, p) => {
          const d = Math.hypot(p.x - ramp.upperSwitchPt.x, p.y - ramp.upperSwitchPt.y);
          return d < best.dist ? { dist: d, angle: p.angle } : best;
        },
        { dist: Infinity, angle: 0 }
      );
      expect(closestCki.dist).toBeLessThan(0.05);
      const wrapDeg = (rad: number) => {
        let a = rad;
        while (a > Math.PI) a -= Math.PI * 2;
        while (a < -Math.PI) a += Math.PI * 2;
        return Math.abs((a * 180) / Math.PI);
      };
      expect(wrapDeg(ramp.centerPts[0].angle - closestCki.angle)).toBeLessThan(3);
      expect(wrapDeg(ramp.centerPts[ramp.centerPts.length - 1].angle - mriLayout.angle)).toBeLessThan(3);
      // Every step turns smoothly & monotonically without folding back on the inner concrete edge!
      const totalDelta = ramp.centerPts[ramp.centerPts.length - 1].angle - ramp.centerPts[0].angle;
      for (let i = 1; i < ramp.centerPts.length; i++) {
        const prev = ramp.centerPts[i - 1];
        const cur = ramp.centerPts[i];
        let da = cur.angle - prev.angle;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        expect(Math.abs((da * 180) / Math.PI)).toBeLessThan(8);
        expect(da * totalDelta).toBeGreaterThanOrEqual(-1e-4);
        // Inner edge offset by 0.34 must strictly advance forward (zero cusp/self-intersection)
        const ex = cur.x - cur.nx * 0.34 - (prev.x - prev.nx * 0.34);
        const ey = cur.y - cur.ny * 0.34 - (prev.y - prev.ny * 0.34);
        expect(ex * Math.cos(prev.angle) + ey * Math.sin(prev.angle)).toBeGreaterThan(0);
      }
      expect(
        Math.hypot(
          ramp.railLeftPts[ramp.railLeftPts.length - 1].x - ramp.groundBridgeRails[0].p0.x,
          ramp.railLeftPts[ramp.railLeftPts.length - 1].y - ramp.groundBridgeRails[0].p0.y
        )
      ).toBeLessThan(0.02);
      expect(
        Math.hypot(
          ramp.railRightPts[ramp.railRightPts.length - 1].x - ramp.groundBridgeRails[1].p0.x,
          ramp.railRightPts[ramp.railRightPts.length - 1].y - ramp.groundBridgeRails[1].p0.y
        )
      ).toBeLessThan(0.02);
      const bkdConn = mriLayout.throatConnectors.find((c) => c.segId === 'SEG_MRI_BKD');
      expect(bkdConn).toBeDefined();
      expect(bkdConn!.rails.length).toBe(2);
      expect(
        bkdConn!.rails.every((r) => Math.hypot(r.p1.x - r.p0.x, r.p1.y - r.p0.y) > 0.05)
      ).toBe(true);
      expect(
        Math.hypot(
          bkdConn!.centerLine.p1.x - bkdConn!.centerLine.p0.x,
          bkdConn!.centerLine.p1.y - bkdConn!.centerLine.p0.y
        )
      ).toBeGreaterThan(0.05);

      // 2. Snap-to-grid works on BOTH Manggarai Ground (Lt.1 J1-J6) and Upper Deck (Lt.2 J7-J10)!
      const l1 = mriLayout.lanes.find((l) => l.trackNo === 1)!;
      const l1EndWorld = emplasemenLocalToWorld(mriLayout, l1.platformHalfLen, l1.across);
      const backLocal = worldToEmplasemenLocal(mriLayout, l1EndWorld.x, l1EndWorld.y);
      expect(backLocal.along).toBeCloseTo(l1.platformHalfLen, 4);
      expect(backLocal.across).toBeCloseTo(l1.across, 4);
      const snapGround = snapWorldToEmplasemenGrid(
        unlockedG,
        'MRI',
        'ground',
        l1EndWorld.x,
        l1EndWorld.y,
        18
      );
      expect(snapGround?.snapKind).toBe('endpoint');
      expect(snapGround?.trackNo).toBe(1);

      const uTrack7 = mriLayout.upperDeck!.lanes.find((l) => l.trackNo === 7)!;
      const u7EndWorld = emplasemenLocalToWorld(
        mriLayout.upperDeck!,
        -uTrack7.platformHalfLen,
        uTrack7.across
      );
      const snapUpper = snapWorldToEmplasemenGrid(
        unlockedG,
        'MRI',
        'upper',
        u7EndWorld.x,
        u7EndWorld.y,
        18
      );
      expect(snapUpper?.deck).toBe('upper');
      expect(snapUpper?.trackNo).toBe(7);

      // 3. Disabling Manggarai ramp via override removes upperToGroundRamp cleanly + supports custom grid-snapped wesels!
      const ov = createEmptyMapOverrideBundle();
      ov.stationLayouts.MRI = {
        upperDeck: {
          gambirGroundRamp: false,
          wesels: [
            {
              id: 'W_GRID_TEST',
              end: 'right',
              kind: 'turnout',
              fromSlot: -0.5,
              toSlot: -1.5,
              fromAlongRatio: -0.25,
              toAlongRatio: 0.25,
              targetTrackNo: 7,
              targetLabel: 'L1',
            },
          ],
        },
      };
      setActiveMapOverrides(ov, false);
      const mriEdited = buildStationEmplasemenLayout(unlockedG, unlockedG.stations.MRI);
      expect(mriEdited.upperToGroundRamp).toBeUndefined();
      const customW = mriEdited.upperDeck!.wesels.find((w) => w.id === 'W_GRID_TEST')!;
      expect(customW).toBeDefined();
      expect(customW.fromLocal.along).toBeCloseTo(-0.25 * mriEdited.upperDeck!.outerThroatHalfLen, 4);
      expect(customW.toLocal.along).toBeCloseTo(0.25 * mriEdited.upperDeck!.outerThroatHalfLen, 4);

      // 4. Deleting SEG_CKI_MRI also auto-hides the ramp so zero broken/floating ramp remains!
      clearLocalDraftOverrides();
      const withoutCki = {
        ...unlockedG,
        segments: Object.fromEntries(
          Object.entries(unlockedG.segments).filter(([id]) => id !== 'SEG_CKI_MRI')
        ),
      };
      const mriNoCki = buildStationEmplasemenLayout(withoutCki, withoutCki.stations.MRI);
      expect(mriNoCki.upperToGroundRamp).toBeUndefined();

      // 5. Depo rebuildDepotTracksAndWesels syncs Standalone Double Track (L1/L2 + crossover) & D1..D6 both-end ladder wesels!
      const rebuilt = rebuildDepotTracksAndWesels({
        tracks: [{ label: 'CUSTOM_STUB', role: 'dead_end', slotIndex: -2.0, connectsAt: 'left' }],
        wesels: [{ id: 'W_USER_1', end: 'left', kind: 'turnout', fromSlot: -0.5, toSlot: -2.0 }],
        depotSpec: {
          label: 'DEPO TEST',
          connectEnd: 'both',
          sidingLabels: ['D1', 'D2', 'D3', 'D4', 'D5', 'D6'],
          side: 'bottom',
          hasShed: true,
        },
        isDoubleTrack: true,
        isStandaloneDepot: true,
      });
      expect(rebuilt.tracks.filter((t) => t.role === 'mainline').map((t) => t.label)).toEqual([
        'L1',
        'L2',
      ]);
      expect(rebuilt.tracks.filter((t) => t.role === 'depot_siding')).toHaveLength(6);
      expect(rebuilt.tracks.some((t) => t.label === 'CUSTOM_STUB')).toBe(true);
      expect(rebuilt.wesels.filter((w) => w.kind === 'depot_lead')).toHaveLength(12); // 6 left + 6 right
      expect(rebuilt.wesels.filter((w) => w.id.startsWith('WDX_'))).toHaveLength(4); // scissor crossover both ends
      expect(rebuilt.wesels.some((w) => w.id === 'W_USER_1')).toBe(true);
    } finally {
      clearLocalDraftOverrides();
    }
  });

  it('keeps trainsets straight on policy track without unwanted wesel diversion and preserves tight carriage spacing across stations & DDT junctions', () => {
    // The default map already splits this section, so start from the built-in one.
    setActiveMapOverrides(createEmptyMapOverrideBundle());
    const { g } = makeMapGame();
    let testGame = {
      ...g,
      stations: Object.fromEntries(
        Object.entries(g.stations).map(([id, st]) => [id, { ...st, unlocked: true }])
      ),
      segments: Object.fromEntries(
        Object.entries(g.segments).map(([id, seg]) => [
          id,
          { ...seg, unlocked: true, isElectrified: true },
        ])
      ),
    };

    try {
      // Split SEG_JNG_KLD with a 4-track DDT wesel junction node (like W841!) having turnouts & scissors between III & IV
      const baseBundle = createEmptyMapOverrideBundle();
      const jngSt = testGame.stations.JNG;
      const kldSt = testGame.stations.KLD;
      const splitRes = splitSegmentWithNode({
        state: testGame,
        bundle: baseBundle,
        segId: 'SEG_JNG_KLD',
        progress01: 0.5,
        geo: { lat: (jngSt.lat + kldSt.lat) / 2, lng: (jngSt.lng + kldSt.lng) / 2 },
        nodeKind: 'junction',
        stationOptions: { code: 'W841', name: 'Wesel JNG-KLD (W841)' },
      });
      expect(splitRes).not.toBeNull();
      const wId = splitRes!.newNode.id;
      const wBundle = {
        ...splitRes!.nextBundle,
        stationLayouts: {
          ...splitRes!.nextBundle.stationLayouts,
          [wId]: {
            tracks: [
              { trackNo: 1, label: 'I', role: 'mainline' as const, slotIndex: -1.5, connectsAt: 'both' as const },
              { trackNo: 2, label: 'II', role: 'mainline' as const, slotIndex: -0.5, connectsAt: 'both' as const },
              { trackNo: 3, label: 'III', role: 'mainline' as const, slotIndex: 0.5, connectsAt: 'both' as const },
              { trackNo: 4, label: 'IV', role: 'mainline' as const, slotIndex: 1.5, connectsAt: 'both' as const },
            ],
            platforms: [],
            wesels: [
              // Add turnouts targeting Track III from Track IV on both throats (exact reproducer of W841 bug!)
              { id: 'W1', end: 'left' as const, kind: 'turnout' as const, fromSlot: 1.5, toSlot: 0.5, targetTrackNo: 3 },
              { id: 'W2', end: 'right' as const, kind: 'turnout' as const, fromSlot: 1.5, toSlot: 0.5, targetTrackNo: 3 },
              { id: 'WX1', end: 'right' as const, kind: 'scissor_upper' as const, fromSlot: 0.5, toSlot: 1.5 },
              { id: 'WX2', end: 'right' as const, kind: 'scissor_lower' as const, fromSlot: 1.5, toSlot: 0.5 },
            ],
            trackRoutingRules: [
              {
                id: 'r_krl_west',
                serviceType: 'commuter' as const,
                direction: 'backward' as const,
                preferredTracks: [3],
                forbiddenTracks: [1, 2, 4],
              },
            ],
          },
        },
      };
      setActiveMapOverrides(wBundle);
      invalidateEmplasemenGeometryCaches();
      testGame = applyMapOverridesToGameState(testGame, wBundle);

      const wLayout = buildStationEmplasemenLayout(testGame, testGame.stations[wId]);
      const lane3 = wLayout.lanes.find((l) => l.trackNo === 3)!;
      expect(lane3).toBeDefined();

      // 1. Direct sampleStationTrackAcrossAtAlong on Track III with straight throatAcross stays dead-straight (zero detour onto Track IV!)
      for (let step = 0; step <= 10; step++) {
        const alongAbs = (wLayout.outerThroatHalfLen * step) / 10;
        const s = sampleStationTrackAcrossAtAlong(wLayout, 3, 'right', alongAbs, lane3.across);
        expect(Math.abs(s.across - lane3.across)).toBeLessThan(0.01);
        expect(Math.abs(s.dAcrossDAlongAbs)).toBeLessThan(0.01);
      }

      // 2. 10-car KRL shunt run westbound across W841 (KLD -> W841 -> JNG):
      //    Zero lateral jump onto Track IV, zero backward flip, and tight constant inter-carriage spacing!
      const segAId = splitRes!.segA.id;
      const segBId = splitRes!.segB.id;
      const krlShuntTrain = {
        ...Object.values(testGame.trainsets)[0],
        locoSpecId: 'KRL_205_TC',
        carriageSpecIds: Array(9).fill('KRL_205_M'),
        status: 'waiting_schedule' as const,
        routeId: null,
        activeShuntRun: {
          kind: 'station_to_depot' as const,
          fromStationId: 'KLD',
          toStationId: 'JNG',
          pathStationIds: ['KLD', wId, 'JNG'],
          pathSegmentIds: [segBId, segAId],
          currentPathIndex: 0,
          segmentProgress: 0.96,
          speedKmh: 45,
        },
      };

      const carW = 0.24;
      const gapW = 0.03;
      const totalLen = 10 * carW + 9 * gapW;
      const offsets = Array.from({ length: 10 }, (_, i) => i * (carW + gapW) + carW * 0.5);

      for (const prog of [0.85, 0.92, 0.98, 1.0]) {
        const pts = offsets.map((off) =>
          sampleTrainUnitWithTrackSwitch(testGame, krlShuntTrain, off, prog, totalLen, 0, carW)
        );
        const spacings: number[] = [];
        for (let i = 1; i < pts.length; i++) {
          const dist = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
          spacings.push(dist);
          // Zero backward carriage flip between adjacent coaches
          const dAng = Math.abs(Math.atan2(Math.sin(pts[i].angle - pts[i - 1].angle), Math.cos(pts[i].angle - pts[i - 1].angle)));
          expect(dAng).toBeLessThan(0.35);
        }
        const minSp = Math.min(...spacings);
        const maxSp = Math.max(...spacings);
        // Tight coupling across junction throat: zero "memuai" stretching (ratio < 1.15!)
        expect(maxSp / Math.max(1e-5, minSp)).toBeLessThan(1.15);
      }
    } finally {
      clearLocalDraftOverrides();
      invalidateEmplasemenGeometryCaches();
    }
  });
});
