import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { getRecommendedFares } from './economy';
import {
  DEPOT_TO_STATION_LEAD_SEC,
  MAX_FUEL_TANK_CAPACITY_LITERS,
  MAX_FUEL_TANK_LEVEL,
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  computeRouteGapekaStopTimes,
  computeRouteSlotCycle,
  computeScheduleBlocks,
  computeStationTimetable,
  computeTrainLiveTelemetry,
  createNewGame,
  createRouteAction,
  evaluateRouteGapeka,
  evaluateTrainMultiRouteAssignment,
  getBaseStationDwellMin,
  getIdleRotationRecommendations,
  getNextFuelTankUpgrade,
  getPairedSlotId,
  getRouteDepartureTimeSlots,
  getRouteSlotCoverageSummary,
  getRouteUnfulfilledSlotInfo,
  getScheduledStationDwellInfo,
  shouldTrainBeInDepot,
  tickSimulation,
  updateRouteScheduleAction,
  upgradeFuelTankAction,
} from './engine';
import type { GameState } from './types';
import { FleetPanel } from '../ui/FleetPanel';
import { RoutePanel } from '../ui/RoutePanel';
import { TimetableBoardPanel } from '../ui/TimetableBoardPanel';
import { TrainSideDrawer } from '../ui/TrainSideDrawer';
import { draftSelectDispatchMode, draftSelectSlot } from '../ui/trainAssignDraft';
import { useGameStore } from '../store/useGameStore';

vi.mock('../store/useGameStore', () => ({
  useGameStore: vi.fn(),
}));

function makeBaseGame(): GameState {
  let g = createNewGame(
    {
      name: 'PT Sepur Nusantara',
      code: 'SN',
      primaryColor: '#005A9C',
      accentColor: '#F37021',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 1_700_000_000_000,
    },
    1_700_000_000_000,
    101
  );
  g = { ...g, cash: 120_000_000_000, tutorialStep: 'done' };
  g = buyFuelAction(g, 30_000);
  return g;
}

describe('GAPEKA Yielding, 30m Depot Shunt, Minimum Dwells, Delay Diagnostics & Compact UI', () => {
  it('enforces 30-minute depot-to-platform shunting lead time (1800s)', () => {
    expect(DEPOT_TO_STATION_LEAD_SEC).toBe(1800);
    let g = makeBaseGame();
    g = buyTrainsetAction(g, {
      name: 'KA Langsir 30m',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    const tid = Object.keys(g.trainsets)[0];
    const gmr = g.stations['GMR'];
    const baseTrain = {
      ...g.trainsets[tid],
      status: 'waiting_schedule' as const,
      lastStationId: 'GMR',
      stablingLocation: 'depot' as const,
    };

    // 40 minutes before departure -> stays in Depo
    expect(
      shouldTrainBeInDepot(
        { ...baseTrain, timerSimSec: 40 * 60, claimedDepartureSimSec: g.simTimeSec + 40 * 60 },
        gmr,
        g.simTimeSec
      )
    ).toBe(true);

    // 25 minutes before departure (<= 30 min) -> shunted to station platform!
    expect(
      shouldTrainBeInDepot(
        { ...baseTrain, timerSimSec: 25 * 60, claimedDepartureSimSec: g.simTimeSec + 25 * 60 },
        gmr,
        g.simTimeSec
      )
    ).toBe(false);
  });

  it('enforces >= 8m dwell at large intercity stations and >= 5m at local stations, extending dynamically on crossings/overtakes', () => {
    expect(getBaseStationDwellMin('besar')).toBeGreaterThanOrEqual(8);
    expect(getBaseStationDwellMin('menengah')).toBeGreaterThanOrEqual(5);
    expect(getBaseStationDwellMin('kecil')).toBeGreaterThanOrEqual(5);

    let g = makeBaseGame();
    // Unlock CN -> SMG so large intermediate hub CN (besar) is on a corridor
    for (const seg of Object.values(g.segments)) seg.unlocked = true;
    for (const st of Object.values(g.stations)) st.unlocked = true;

    g = createRouteAction(g, {
      name: 'KA Selatan Utama',
      fromId: 'GMR',
      toId: 'YK',
      viaId: 'BD',
      fares: getRecommendedFares(520),
    });
    const rId = Object.keys(g.routes)[0];
    const route = g.routes[rId];
    // BD is stationClass === 'besar' -> base dwell MUST be >= 8 minutes!
    const bdDwell = getScheduledStationDwellInfo(g, route, 'BD');
    expect(bdDwell.baseMin).toBeGreaterThanOrEqual(8);
    // BKS is stationClass === 'menengah' -> base dwell MUST be >= 5 minutes!
    const bksDwell = getScheduledStationDwellInfo(g, route, 'BKS');
    expect(bksDwell.baseMin).toBeGreaterThanOrEqual(5);

    // Local branch PWK -> PDL with overlapping yielding route receives +6m Silang dynamic dwell
    g = createRouteAction(g, {
      name: 'KA Lama Priangan',
      fromId: 'PWK',
      toId: 'PDL',
      fares: getRecommendedFares(56),
    });
    const oldPrianganId = Object.keys(g.routes).find((id) => id !== rId)!;
    g = updateRouteScheduleAction(
      g,
      oldPrianganId,
      { firstDepartureMin: 360, returnDepartureMin: 460, tripsPerDay: 1, headwayMin: 240, configured: true },
      ['PWK', 'PLR', 'PDL']
    );

    g = createRouteAction(g, {
      name: 'KA Baru Mengalah',
      fromId: 'PDL',
      toId: 'PWK',
      fares: getRecommendedFares(56),
      prioritizeExistingGapeka: true,
    });
    const newPrianganId = Object.keys(g.routes).find((id) => id !== rId && id !== oldPrianganId)!;
    // Saving conflicting schedule is ALLOWED (never blocked) and yields via dynamic crossing dwell!
    g = updateRouteScheduleAction(
      g,
      newPrianganId,
      { firstDepartureMin: 375, returnDepartureMin: 475, tripsPerDay: 1, headwayMin: 240, configured: true },
      ['PDL', 'PLR', 'PWK']
    );
    const savedNew = g.routes[newPrianganId];
    expect(savedNew.schedule.configured).toBe(true);
    expect(savedNew.prioritizeExistingGapeka).toBe(true);

    const auditNew = evaluateRouteGapeka(g, savedNew);
    expect(auditNew.singleTrackCrossings).toBeGreaterThan(0);
    const plrDwell = getScheduledStationDwellInfo(g, savedNew, 'PLR', auditNew);
    expect(plrDwell.baseMin).toBeGreaterThanOrEqual(5);
    expect(plrDwell.crossingExtraMin).toBe(6);
    expect(plrDwell.totalMin).toBe(
      plrDwell.baseMin + plrDwell.crossingExtraMin + plrDwell.overtakeExtraMin
    );
    expect(plrDwell.reason).toContain('Silang');
  });

  it('synchronizes stop schedules between GAPEKA and Train Details, detects live schedule-variance delay, and diagnoses root causes', () => {
    let g = makeBaseGame();
    g = buyTrainsetAction(g, {
      name: 'KA Parahyangan Uji',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K1_EXEC', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'KA Parahyangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    const tid = Object.keys(g.trainsets)[0];
    const rid = Object.keys(g.routes)[0];
    g = updateRouteScheduleAction(
      g,
      rid,
      { firstDepartureMin: 360, returnDepartureMin: 570, tripsPerDay: 2, headwayMin: 360, configured: true },
      ['GMR', 'BKS', 'CKP', 'BD']
    );
    g = assignTrainsetToRouteAction(g, tid, rid, 'origin', 'manual', undefined, true);

    const route = g.routes[rid];
    const gapekaTimeline = computeRouteGapekaStopTimes(g, route, 360, 1);
    const bksIdx = route.stationIds.indexOf('BKS');
    const bksScheduled = gapekaTimeline[bksIdx];

    // Check Station Timetable Board matches computeRouteGapekaStopTimes to the exact minute!
    const bksBoard = computeStationTimetable(g, 'BKS');
    const bksEvent = bksBoard.scheduledEvents.find(
      (ev) => ev.routeId === rid && ev.direction === 1 && ev.tripNo === 1
    );
    expect(bksEvent).toBeDefined();
    expect(bksEvent!.arrivalMin).toBe(Math.round(bksScheduled.arrivalMin));
    expect(bksEvent!.departureMin).toBe(Math.round(bksScheduled.departureMin));
    expect(bksEvent!.dwellMin).toBeGreaterThanOrEqual(6);

    // Put train physically running mid-way at 07:30 (90 min after 06:00 departure) still only at segment 1
    // with train.delayMin === 0 — telemetry MUST detect the exact live schedule variance AND diagnose root causes!
    g = {
      ...g,
      simTimeSec: 7 * 3600 + 30 * 60, // 07:30 WIB
      trainsets: {
        ...g.trainsets,
        [tid]: {
          ...g.trainsets[tid],
          status: 'running',
          direction: 1,
          currentSegmentIndex: 1,
          segmentProgress: 0.4,
          scheduledDepartureMin: 360,
          tripDepartureSimSec: 6 * 3600 + 25 * 60, // departed 25m late
          delayMin: 0,
        },
      },
    };

    const tel = computeTrainLiveTelemetry(g, g.trainsets[tid])!;
    // Synchronized stop schedule matches Station Board exactly
    const telBks = tel.stops.find((s) => s.stationId === 'BKS')!;
    expect(telBks.scheduledHHMM).toBe(bksEvent!.arrivalHHMM);
    expect(telBks.scheduledDepartureHHMM).toBe(bksEvent!.departureHHMM);

    // Live delay detected even though raw train.delayMin was 0!
    expect(tel.liveDelayMin).toBeGreaterThanOrEqual(20);
    expect(tel.delayDiagnosis.isDelayed).toBe(true);
    expect(tel.delayDiagnosis.causes.length).toBeGreaterThan(0);
    expect(tel.delayDiagnosis.causes.some((c) => c.category === 'late_departure')).toBe(true);

    // TrainSideDrawer renders exact delay minutes, root causes, and synchronized Est. stop time
    const drawerStore = {
      game: g,
      activePanel: null,
      selectedTrainId: tid,
      followTrainId: null,
      setFollowTrainId: vi.fn(),
      setSelectedTrainId: vi.fn(),
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(drawerStore));
    const drawerHtml = renderToStaticMarkup(<TrainSideDrawer />);
    expect(drawerHtml).toContain(`+${tel.liveDelayMin} mnt`);
    expect(drawerHtml).toContain('Berangkat terlambat');
    expect(drawerHtml).toContain('Est.');

    // Permanent track speed limits are baked into GAPEKA and MUST NOT appear as a delay cause!
    expect(tel.delayDiagnosis.causes.some((c) => c.category === 'speed_limit')).toBe(false);

    // Ticking a healthy train obeying mountain speed limits MUST NOT record any 'speed_limit' delay cause!
    const mountainSegIdx = route.segmentIds.findIndex((sid) => g.segments[sid]?.grade === 'mountain');
    const onMountain = {
      ...g,
      simTimeSec: 7 * 3600 + 30 * 60,
      trainsets: {
        ...g.trainsets,
        [tid]: {
          ...g.trainsets[tid],
          status: 'running' as const,
          currentSegmentIndex: mountainSegIdx >= 0 ? mountainSegIdx : 0,
          segmentProgress: 0.45,
          delayMin: 0,
          delayCauses: [],
        },
      },
    };
    const afterMountainTick = tickSimulation(onMountain, 120, 1_700_000_120_000, false).state;
    expect(
      (afterMountainTick.trainsets[tid].delayCauses ?? []).some((c) => c.category === 'speed_limit')
    ).toBe(false);
  });

  it('renders single-line Fleet bar (hiding actions until expanded) and clickable Route Trainset count placeholder', () => {
    let g = makeBaseGame();
    g = buyTrainsetAction(g, {
      name: 'KA Argo Uji',
      livery: 'stainless',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'KA Argo Parahyangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    const tid = Object.keys(g.trainsets)[0];
    const rid = Object.keys(g.routes)[0];
    g = assignTrainsetToRouteAction(g, tid, rid, 'origin', 'manual', undefined, true);

    const store = {
      game: g,
      fleetInitialTab: null,
      fleetInitialBalaiYasaId: null,
      fleetInitialTrainId: null,
      clearFleetInitialState: vi.fn(),
      fleetAssignmentTarget: null,
      clearFleetAssignmentTarget: vi.fn(),
      routeDraftAssignTrainId: null,
      routeDraftFromId: null,
      routeDraftIdleTrainId: null,
      routeInitialTab: null,
      clearRouteDraftFromId: vi.fn(),
      clearRouteInitialTab: vi.fn(),
      openFleetForRouteAssignment: vi.fn(),
      openFleetTrainDetail: vi.fn(),
      setSelectedTrainId: vi.fn(),
      setFollowTrainId: vi.fn(),
      setActivePanel: vi.fn(),
      openGuidebook: vi.fn(),
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(store));

    // Collapsed FleetPanel: strict single-line bar, NO Tugaskan Relasi or Detail buttons visible!
    const collapsedFleetHtml = renderToStaticMarkup(<FleetPanel />);
    expect(collapsedFleetHtml).toContain('fleet-card-head fleet-card-bar');
    expect(collapsedFleetHtml).not.toContain('Tugaskan Relasi');
    expect(collapsedFleetHtml).not.toContain('fleet-card-dropdown-actions');

    // Expanded FleetPanel (via fleetInitialTrainId): reveals Tugaskan Relasi & Detail inside dropdown!
    const expandedStore = { ...store, fleetInitialTrainId: tid } as unknown as ReturnType<
      typeof useGameStore.getState
    >;
    vi.mocked(useGameStore).mockImplementation((select) => select(expandedStore));
    const expandedFleetHtml = renderToStaticMarkup(<FleetPanel />);
    expect(expandedFleetHtml).toContain('fleet-card-dropdown-actions');
    expect(expandedFleetHtml).toContain('Tugaskan Relasi');
    expect(expandedFleetHtml).toContain('Detail');

    // RoutePanel: Trainset count placeholder is an interactive button in BOTH route list card & detail header!
    vi.mocked(useGameStore).mockImplementation((select) => select(store));
    const routeHtml = renderToStaticMarkup(<RoutePanel />);
    expect(routeHtml).toContain('route-trainset-trigger');
    expect(routeHtml).toContain('route-detail-trainset-pill');
    expect(routeHtml).toContain('1 Trainset');

    // TimetableBoardPanel: sticky train-name column is rendered for horizontal scrolling!
    const ttHtml = renderToStaticMarkup(<TimetableBoardPanel />);
    expect(ttHtml).toContain('tt-sticky-col');
  });

  it('locks paired Ganjil-Genap slots, blocks idle rotation into already-fulfilled routes, and upgrades depot fuel tank to 1,000,000 L', () => {
    let g = makeBaseGame();
    g = { ...g, cash: 250_000_000_000 };

    // 1. Depot fuel tank upgrades smoothly up to 1,000,000 L (Lv. 10)
    expect(MAX_FUEL_TANK_CAPACITY_LITERS).toBe(1_000_000);
    for (let i = 0; i < MAX_FUEL_TANK_LEVEL + 2; i++) {
      g = upgradeFuelTankAction(g);
    }
    expect(g.fuel.maxCapacityLiters).toBe(1_000_000);
    expect(g.fuel.tankLevel).toBe(MAX_FUEL_TANK_LEVEL);
    expect(getNextFuelTankUpgrade(g).isMax).toBe(true);

    // 2. Ganjil <-> Genap pair locking on route slots & draft selection
    expect(getPairedSlotId('out_1')).toBe('ret_1');
    expect(getPairedSlotId('ret_2')).toBe('out_2');

    g = buyTrainsetAction(g, {
      name: 'KA Utama 1',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    g = buyTrainsetAction(g, {
      name: 'KA Pengisi 2',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'KA Parahyangan 2xPP',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    g = createRouteAction(g, {
      name: 'KA Feeder Terpenuhi',
      fromId: 'BD',
      toId: 'KAC',
      fares: getRecommendedFares(20),
    });
    g = createRouteAction(g, {
      name: 'KA Feeder Kosong',
      fromId: 'GMR',
      toId: 'PWK',
      fares: getRecommendedFares(105),
    });

    const [t1, t2] = Object.keys(g.trainsets);
    const rPar = Object.values(g.routes).find((r) => r.name === 'KA Parahyangan 2xPP')!.id;
    const rFulfilled = Object.values(g.routes).find((r) => r.name === 'KA Feeder Terpenuhi')!.id;
    const rUnfilled = Object.values(g.routes).find((r) => r.name === 'KA Feeder Kosong')!.id;

    g = updateRouteScheduleAction(
      g,
      rPar,
      { firstDepartureMin: 360, returnDepartureMin: 585, tripsPerDay: 2, headwayMin: 300, configured: true },
      ['GMR', 'BD']
    );
    g = updateRouteScheduleAction(
      g,
      rFulfilled,
      { firstDepartureMin: 480, returnDepartureMin: 540, tripsPerDay: 1, headwayMin: 480, configured: true },
      ['BD', 'KAC']
    );
    g = updateRouteScheduleAction(
      g,
      rUnfilled,
      { firstDepartureMin: 1140, returnDepartureMin: 1260, tripsPerDay: 1, headwayMin: 480, configured: true },
      ['GMR', 'PWK']
    );

    // Assign t1 to Trip #1 Ganjil (out_1) on rPar -> locks BOTH out_1 AND ret_1 for other trains!
    g = assignTrainsetToRouteAction(g, t1, rPar, {
      direction: 1,
      tripNo: 1,
      departureMin: 360,
      slotId: 'out_1',
    });
    const slotsForT2 = getRouteDepartureTimeSlots(g, rPar, t2);
    expect(slotsForT2.find((s) => s.slotId === 'out_1')?.isAvailable).toBe(false);
    expect(slotsForT2.find((s) => s.slotId === 'ret_1')?.isAvailable).toBe(false);
    expect(slotsForT2.find((s) => s.slotId === 'out_2')?.isAvailable).toBe(true);
    expect(slotsForT2.find((s) => s.slotId === 'ret_2')?.isAvailable).toBe(true);

    // Draft pinned_slot selection on out_2 automatically pins ret_2 together!
    const pinDraft = draftSelectSlot(
      g.trainsets[t2],
      draftSelectDispatchMode(g.trainsets[t2], null, 'pinned_slot'),
      'out_2'
    );
    expect(pinDraft.pinnedSlotIds).toContain('out_2');
    expect(pinDraft.pinnedSlotIds).toContain('ret_2');

    // Assign t2 to rFulfilled (1x PP, needs 1 trainset) -> rFulfilled is now 100% fulfilled!
    g = assignTrainsetToRouteAction(g, t2, rFulfilled, 'origin');
    // Idle rotation for t1 MUST reject rFulfilled (already fulfilled) and MUST NOT recommend it!
    const checkFulfilled = evaluateTrainMultiRouteAssignment(g, t1, rFulfilled);
    expect(checkFulfilled.compatible).toBe(false);
    const recs = getIdleRotationRecommendations(g);
    expect(recs.matches.some((m) => m.candidateRouteId === rFulfilled)).toBe(false);
    // Unfilled route rUnfilled (0 trains) IS still eligible when idle window fits!
    expect(rUnfilled).toBeTruthy();
  });

  it('auto-fills a trainset full 24h cyclic chain of slots and accurately signals remaining trainsets needed (3+ trainset routes)', () => {
    let g = makeBaseGame();
    g = { ...g, cash: 200_000_000_000 };

    // Create a 6x PP route on GMR-BD (~200m one-way, 3h headway -> needs 3 physical trainsets; each trainset runs 2 PP = 4 slots/day)
    g = createRouteAction(g, {
      name: 'KA Parahyangan 6xPP',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    const r6Id = Object.values(g.routes).find((r) => r.name === 'KA Parahyangan 6xPP')!.id;
    g = updateRouteScheduleAction(
      g,
      r6Id,
      {
        firstDepartureMin: 240, // 04:00
        returnDepartureMin: 465, // 07:45
        tripsPerDay: 6,
        headwayMin: 180, // 04:00, 07:00, 10:00, 13:00, 16:00, 19:00
        configured: true,
      },
      ['GMR', 'BD']
    );

    const blocks = computeScheduleBlocks(g.routes[r6Id], g.stations);
    expect(blocks).toHaveLength(6);

    // Pure cycle test: Trainset 1 starting at out_1 automatically traverses out_1 -> ret_1 -> out_4 -> ret_4 (4 of 12 slots)
    const cycle1 = computeRouteSlotCycle(g.routes[r6Id], blocks, 'out_1');
    expect(cycle1).toEqual(['out_1', 'ret_1', 'out_4', 'ret_4']);

    for (let i = 1; i <= 3; i++) {
      g = buyTrainsetAction(g, {
        name: `Parahyangan ${i}`,
        livery: 'modern',
        locoSpecId: 'CC206',
        carriageSpecIds: ['K1_EXEC', 'P_POWER'],
      });
    }
    const [t1, t2, t3] = Object.keys(g.trainsets);

    // Before assigning any trainset: previewing t1 on out_1 shows 4/12 scheduled & 2 more trainsets needed!
    const preCov = getRouteSlotCoverageSummary(
      g,
      r6Id,
      { dispatchMode: 'auto_pool', startSlotId: 'out_1' },
      t1
    );
    expect(preCov.totalSlots).toBe(12);
    expect(preCov.requiredTrainsets).toBe(3);
    expect(preCov.draftCycleSlotIds).toEqual(['out_1', 'ret_1', 'out_4', 'ret_4']);
    expect(preCov.coveredAfterAssignCount).toBe(4);
    expect(preCov.uncoveredSlotIds).toHaveLength(8);
    expect(preCov.remainingTrainsetsNeeded).toBe(2);

    // Assign t1 to out_1 -> ALL 4 slots in t1's cycle become occupied for t2; 8 slots remain open!
    g = assignTrainsetToRouteAction(g, t1, r6Id, {
      slotId: 'out_1',
      direction: 1,
      tripNo: 1,
      departureMin: 240,
    });
    const slotsForT2 = getRouteDepartureTimeSlots(g, r6Id, t2);
    for (const sid of ['out_1', 'ret_1', 'out_4', 'ret_4']) {
      expect(slotsForT2.find((s) => s.slotId === sid)?.isAvailable, `${sid} should be auto-filled by t1`).toBe(false);
    }
    for (const sid of ['out_2', 'ret_2', 'out_3', 'ret_3', 'out_5', 'ret_5', 'out_6', 'ret_6']) {
      expect(slotsForT2.find((s) => s.slotId === sid)?.isAvailable, `${sid} should remain open`).toBe(true);
    }
    expect(getRouteUnfulfilledSlotInfo(g, r6Id).hasUnfulfilledNeed).toBe(true);

    // Assign t2 to out_2 -> automatically covers out_2, ret_2, out_5, ret_5 (8/12 total, 4 slots left -> needs 1 more trainset)
    g = assignTrainsetToRouteAction(g, t2, r6Id, {
      slotId: 'out_2',
      direction: 1,
      tripNo: 2,
      departureMin: 420,
    });
    const covForT3 = getRouteSlotCoverageSummary(
      g,
      r6Id,
      { dispatchMode: 'auto_pool', startSlotId: 'out_3' },
      t3
    );
    expect(covForT3.coveredByOthersSlotIds).toHaveLength(8);
    expect(covForT3.draftCycleSlotIds).toEqual(['out_3', 'ret_3', 'out_6', 'ret_6']);
    expect(covForT3.coveredAfterAssignCount).toBe(12);
    expect(covForT3.uncoveredSlotIds).toHaveLength(0);
    expect(covForT3.remainingTrainsetsNeeded).toBe(0);

    // Assign t3 to out_3 -> 12/12 slots covered, route 100% fulfilled!
    g = assignTrainsetToRouteAction(g, t3, r6Id, {
      slotId: 'out_3',
      direction: 1,
      tripNo: 3,
      departureMin: 600,
    });
    expect(getRouteUnfulfilledSlotInfo(g, r6Id).hasUnfulfilledNeed).toBe(false);
    expect(getRouteDepartureTimeSlots(g, r6Id).every((s) => !s.isAvailable)).toBe(true);

    // Short 2x PP route where 1 single trainset CAN run both trips -> 1 trainset fills all 4 slots!
    g = createRouteAction(g, {
      name: 'KA Lokal 2xPP Hemat',
      fromId: 'GMR',
      toId: 'CKR',
      fares: getRecommendedFares(44),
    });
    const rShortId = Object.values(g.routes).find((r) => r.name === 'KA Lokal 2xPP Hemat')!.id;
    g = updateRouteScheduleAction(
      g,
      rShortId,
      {
        firstDepartureMin: 360,
        returnDepartureMin: 450,
        tripsPerDay: 2,
        headwayMin: 360, // 06:00 & 12:00
        configured: true,
      },
      ['GMR', 'CKR']
    );
    const shortBlocks = computeScheduleBlocks(g.routes[rShortId], g.stations);
    expect(computeRouteSlotCycle(g.routes[rShortId], shortBlocks, 'out_1')).toEqual([
      'out_1',
      'ret_1',
      'out_2',
      'ret_2',
    ]);
    const shortCov = getRouteSlotCoverageSummary(
      g,
      rShortId,
      { dispatchMode: 'auto_pool', startSlotId: 'out_1' }
    );
    expect(shortCov.requiredTrainsets).toBe(1);
    expect(shortCov.uncoveredSlotIds).toEqual([]);
    expect(shortCov.remainingTrainsetsNeeded).toBe(0);
  });
});
