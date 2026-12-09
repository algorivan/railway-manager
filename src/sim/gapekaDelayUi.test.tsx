import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { getRecommendedFares } from './economy';
import {
  DEPOT_TO_STATION_LEAD_SEC,
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  computeRouteGapekaStopTimes,
  computeStationTimetable,
  computeTrainLiveTelemetry,
  createNewGame,
  createRouteAction,
  evaluateRouteGapeka,
  getBaseStationDwellMin,
  getScheduledStationDwellInfo,
  shouldTrainBeInDepot,
  tickSimulation,
  updateRouteScheduleAction,
} from './engine';
import type { GameState } from './types';
import { FleetPanel } from '../ui/FleetPanel';
import { RoutePanel } from '../ui/RoutePanel';
import { TrainSideDrawer } from '../ui/TrainSideDrawer';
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
  });
});
