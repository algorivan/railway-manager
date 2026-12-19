import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  KRL_PSO_MAX_FARE,
  computeCommuterPsoSubsidyPerPax,
  computeConsistMetrics,
  getRecommendedCommuterFares,
  getRecommendedFares,
  isCommuterRoute,
  isElectricEmuLoco,
  isRouteFullyElectrified,
} from './economy';
import {
  assignTrainsetToRouteAction,
  buyTrainsetAction,
  computeNetworkFinancialAnalysis,
  computeTrainLiveTelemetry,
  createNewGame,
  createRouteAction,
  electrifyCorridorAction,
  electrifySegmentAction,
  getRecommendedGapekaPreset,
  getRouteDepartureTimeSlots,
  getSegmentElectrificationCost,
  tickSimulation,
  triggerTrackHazardAction,
  updateRouteScheduleAction,
} from './engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from './javaData';
import { resolveBalaiYasaName } from './maintenance';
import { RESEARCH_TREE_NODES } from './researchTree';
import { searchTravelinTickets } from './travelinSearch';
import type { GameState } from './types';
import { useGameStore } from '../store/useGameStore';
import { DepotFuelPanel } from '../ui/DepotFuelPanel';
import { FleetPanel } from '../ui/FleetPanel';
import { GuidebookPanel } from '../ui/GuidebookPanel';
import { RoutePanel } from '../ui/RoutePanel';
import { StandaloneStockCatalog } from '../ui/StandaloneStockCatalog';
import { TrainSideDrawer } from '../ui/TrainSideDrawer';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

function makeKrlReadyGame(): GameState {
  let g = createNewGame(
    {
      name: 'PT Commuter Nusantara',
      code: 'CN',
      primaryColor: '#c81e2b',
      accentColor: '#f59e0b',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    1000,
    42
  );

  // Unlock Jabodetabek + all 3 KRL generations in R&D
  const baseResearch = g.research ?? {
    researchPoints: 500,
    lifetimeResearchPoints: 500,
    unlockedNodeIds: ['rd_base_ops'],
    unlockedExpansions: ['passenger'],
  };
  const unlockedNodeIds = Array.from(
    new Set([
      ...baseResearch.unlockedNodeIds,
      'rd_catenary_engineering',
      'rd_jabodetabek_electrification',
      'rd_krl_i9000',
      'rd_krl_newgen',
    ])
  );
  const unlockedExpansions = Array.from(
    new Set([...baseResearch.unlockedExpansions, 'commuter_electrification' as const])
  );

  // Unlock all electrified commuter stations & segments (Jabodetabek & Jogja-Solo)
  const segments = { ...g.segments };
  const stations = { ...g.stations };
  for (const seg of Object.values(segments)) {
    if (seg.isElectrified) {
      segments[seg.id] = { ...seg, unlocked: true };
      if (stations[seg.fromId]) stations[seg.fromId] = { ...stations[seg.fromId], unlocked: true };
      if (stations[seg.toId]) stations[seg.toId] = { ...stations[seg.toId], unlocked: true };
    }
  }

  g = {
    ...g,
    cash: 250_000_000_000,
    tutorialStep: 'done',
    stations,
    segments,
    research: {
      ...baseResearch,
      unlockedNodeIds,
      unlockedExpansions,
    },
  };
  return g;
}

describe('KRL Commuter Line & LAA 1500V DC Expansion', () => {
  it('validates all 9 KRL EMU series (18 units), SF4..SF12 limits, regen savings, and strict diesel/KRL anti-mixing', () => {
    const krlLocos = [
      'KRL_T8500_TC',
      'KRL_203_TC',
      'KRL_205_TC',
      'KRL_TM6000_TC',
      'KRL_TM7000_TC',
      'KRL_I9000_TC',
      'KRL_EA203_TC',
      'KRL_CLI_TC',
      'KRL_CLI225_TC',
    ] as const;
    const krlMotors = [
      'KRL_T8500_M',
      'KRL_203_M',
      'KRL_205_M',
      'KRL_TM6000_M',
      'KRL_TM7000_M',
      'KRL_I9000_M',
      'KRL_EA203_M',
      'KRL_CLI_M',
      'KRL_CLI225_M',
    ] as const;

    for (const id of krlLocos) {
      expect(LOCO_CATALOG[id]).toBeDefined();
      expect(isElectricEmuLoco(id)).toBe(true);
      expect(LOCO_CATALOG[id].tractionType).toBe('electric_emu');
    }
    for (const id of krlMotors) {
      expect(CARRIAGE_CATALOG[id]).toBeDefined();
      expect(CARRIAGE_CATALOG[id].tractionType).toBe('electric_emu');
      expect(CARRIAGE_CATALOG[id].role).toBe('commuter');
    }

    // Valid SF4 (1 TC + 3 M = 4 cars)
    const sf4 = computeConsistMetrics('KRL_205_TC', ['KRL_205_M', 'KRL_205_M', 'KRL_205_M']);
    expect(sf4.isValid).toBe(true);
    expect(sf4.isElectricEmu).toBe(true);
    expect(sf4.fuelPerKmL).toBe(0);
    expect(sf4.electricityKwhPerKm ?? 0).toBeGreaterThan(0);
    expect(sf4.standingCapacity ?? 0).toBeGreaterThan(0);
    expect(sf4.totalCommuterCapacity).toBe(sf4.economySeats + (sf4.standingCapacity ?? 0));

    // Invalid SF2 (< min SF4)
    const sf2 = computeConsistMetrics('KRL_205_TC', ['KRL_205_M']);
    expect(sf2.isValid).toBe(false);

    // Invalid SF14 (> max SF12)
    const sf14 = computeConsistMetrics('KRL_CLI_TC', Array(13).fill('KRL_CLI_M'));
    expect(sf14.isValid).toBe(false);

    // Anti-mixing: diesel loco + KRL motor car rejected
    const mixedDiesel = computeConsistMetrics('CC206', ['KRL_205_M', 'KRL_205_M', 'KRL_205_M']);
    expect(mixedDiesel.isValid).toBe(false);

    // Anti-mixing: KRL TC + intercity coaches rejected
    const mixedIntercity = computeConsistMetrics('KRL_CLI_TC', ['K3_STD', 'K3_STD', 'P_POWER']);
    expect(mixedIntercity.isValid).toBe(false);

    // Regen braking lowers kWh/km across generations (CLI < I9000 < 205 for equal SF8)
    const m205 = computeConsistMetrics('KRL_205_TC', Array(7).fill('KRL_205_M'));
    const mi9 = computeConsistMetrics('KRL_I9000_TC', Array(7).fill('KRL_I9000_M'));
    const mCli = computeConsistMetrics('KRL_CLI_TC', Array(7).fill('KRL_CLI_M'));
    expect(mCli.electricityKwhPerKm ?? 999).toBeLessThan(mi9.electricityKwhPerKm ?? 0);
    expect(mi9.electricityKwhPerKm ?? 999).toBeLessThan(m205.electricityKwhPerKm ?? 0);
  });

  it('wires R&D unlocks, 15% catenary discount, and segment/corridor LAA 1500V electrification actions', () => {
    const byId = new Map(RESEARCH_TREE_NODES.map((n) => [n.id, n]));
    expect(byId.get('rd_jabodetabek_electrification')?.unlocksLocos).toContain('KRL_205_TC');
    expect(byId.get('rd_jabodetabek_electrification')?.unlocksLocos).toContain('KRL_T8500_TC');
    expect(byId.get('rd_jabodetabek_electrification')?.unlocksLocos).toContain('KRL_TM6000_TC');
    expect(byId.get('rd_jabodetabek_electrification')?.unlocksLocos).toContain('KRL_TM7000_TC');
    expect(byId.get('rd_jabodetabek_electrification')?.unlocksLocos).toContain('KRL_203_TC');
    expect(byId.get('rd_jabodetabek_electrification')?.unlocksCarriages).toContain('KRL_205_M');
    expect(byId.get('rd_krl_i9000')?.unlocksLocos).toContain('KRL_I9000_TC');
    expect(byId.get('rd_krl_i9000')?.unlocksLocos).toContain('KRL_EA203_TC');
    expect(byId.get('rd_krl_newgen')?.unlocksLocos).toContain('KRL_CLI_TC');
    expect(byId.get('rd_krl_newgen')?.unlocksLocos).toContain('KRL_CLI225_TC');
    expect(byId.get('rd_catenary_engineering')?.projectDiscount).toEqual({
      project: 'electrification',
      percent: 15,
    });

    const base = createNewGame(
      {
        name: 'Test LAA',
        code: 'TL',
        primaryColor: '#005a9c',
        accentColor: '#ec7d00',
        tempoMode: 'easy',
        startingHub: 'west',
        createdAtRealMs: 0,
      },
      0
    );

    const nonElecSegs = Object.values(base.segments).filter((s) => s.unlocked && !s.isElectrified);
    expect(nonElecSegs.length).toBeGreaterThanOrEqual(2);
    const nonElecSeg = nonElecSegs[0];

    // Locked before commuter_electrification is researched
    const blocked = electrifySegmentAction({ ...base, cash: 50_000_000_000 }, nonElecSeg.id);
    expect(blocked.segments[nonElecSeg.id].isElectrified).toBe(false);

    // Base cost vs 15% discounted cost with rd_catenary_engineering
    const baseResearch = base.research ?? {
      researchPoints: 0,
      lifetimeResearchPoints: 0,
      unlockedNodeIds: ['rd_base_ops'],
      unlockedExpansions: ['passenger'],
    };
    const unlockedNoDiscount: GameState = {
      ...base,
      cash: 100_000_000_000,
      research: {
        ...baseResearch,
        unlockedExpansions: [...baseResearch.unlockedExpansions, 'commuter_electrification'],
      },
    };
    const costFull = getSegmentElectrificationCost(unlockedNoDiscount, nonElecSeg);
    const unlockedWithDiscount: GameState = {
      ...unlockedNoDiscount,
      research: {
        ...unlockedNoDiscount.research!,
        unlockedNodeIds: [...baseResearch.unlockedNodeIds, 'rd_catenary_engineering'],
      },
    };
    const costDiscounted = getSegmentElectrificationCost(unlockedWithDiscount, nonElecSeg);
    expect(costDiscounted).toBeLessThan(costFull);
    expect(Math.round((costDiscounted / costFull) * 100)).toBe(85);

    // Electrify single segment
    const afterSeg = electrifySegmentAction(unlockedWithDiscount, nonElecSeg.id);
    expect(afterSeg.segments[nonElecSeg.id].isElectrified).toBe(true);
    expect(afterSeg.cash).toBe(unlockedWithDiscount.cash - costDiscounted);

    // Electrify batch of segments (corridor electrification action)
    const batchIds = nonElecSegs.slice(0, 2).map((s) => s.id);
    const afterBatch = electrifyCorridorAction(unlockedWithDiscount, batchIds);
    for (const sid of batchIds) {
      expect(afterBatch.segments[sid].isElectrified).toBe(true);
    }
  });

  it('enforces commuter route LAA validation, traction compatibility, high-frequency scheduling, and Travelin KRL tickets', () => {
    let g = makeKrlReadyGame();

    // Commuter route on non-electrified GMR -> BD must be rejected
    const beforeCount = Object.keys(g.routes).length;
    const rejectedRouteState = createRouteAction(g, {
      name: 'KRL Parahyangan Gagal',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedCommuterFares(175),
      serviceType: 'commuter',
    });
    expect(Object.keys(rejectedRouteState.routes).length).toBe(beforeCount);

    // Commuter route on 100% electrified JAKK -> BOO succeeds!
    g = createRouteAction(g, {
      name: 'Commuter Line Bogor',
      fromId: 'JAKK',
      toId: 'BOO',
      fares: { economy: 5_000, executive: 5_000, luxury: 5_000 },
      serviceType: 'commuter',
    });
    const krlRoute = Object.values(g.routes).find((r) => r.name === 'Commuter Line Bogor');
    expect(krlRoute).toBeDefined();
    expect(isCommuterRoute(krlRoute!)).toBe(true);
    expect(isRouteFullyElectrified(g, krlRoute!.segmentIds)).toBe(true);

    // High-frequency commuter schedule up to 36x PP & short turnaround
    const maxPreset = getRecommendedGapekaPreset(55, 'commuter_max');
    expect(maxPreset.tripsPerDay).toBe(36);
    expect(maxPreset.headwayMin).toBe(30);
    g = updateRouteScheduleAction(g, krlRoute!.id, {
      firstDepartureMin: 300,
      returnDepartureMin: 380,
      tripsPerDay: 36,
      headwayMin: 30,
      configured: true,
    });
    expect(g.routes[krlRoute!.id].schedule.tripsPerDay).toBe(36);
    expect(getRouteDepartureTimeSlots(g, krlRoute!.id).length).toBe(72);

    // Also create a non-electrified intercity route GMR -> BD
    g = createRouteAction(g, {
      name: 'Argo Parahyangan Diesel',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
      serviceType: 'intercity',
    });
    const dieselRoute = Object.values(g.routes).find((r) => r.name === 'Argo Parahyangan Diesel')!;

    // Buy 1 KRL SF8 trainset and 1 Diesel trainset
    g = buyTrainsetAction(g, {
      name: 'CLI-125 SF8 Bogor',
      livery: 'modern',
      locoSpecId: 'KRL_CLI_TC',
      carriageSpecIds: Array(7).fill('KRL_CLI_M'),
    });
    g = buyTrainsetAction(g, {
      name: 'Argo CC206',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'K3_STD', 'P_POWER'],
    });
    const krlTrain = Object.values(g.trainsets).find((t) => t.locoSpecId === 'KRL_CLI_TC')!;
    const dieselTrain = Object.values(g.trainsets).find((t) => t.locoSpecId === 'CC206')!;
    expect(krlTrain.fuelLiters).toBe(0);

    // KRL on non-electrified route rejected
    const badKrlAssign = assignTrainsetToRouteAction(g, krlTrain.id, dieselRoute.id);
    expect(badKrlAssign.trainsets[krlTrain.id].routeId).toBeNull();

    // Diesel on commuter route rejected
    const badDieselAssign = assignTrainsetToRouteAction(g, dieselTrain.id, krlRoute!.id);
    expect(badDieselAssign.trainsets[dieselTrain.id].routeId).toBeNull();

    // KRL on 100% LAA commuter route succeeds
    g = assignTrainsetToRouteAction(g, krlTrain.id, krlRoute!.id);
    expect(g.trainsets[krlTrain.id].routeId).toBe(krlRoute!.id);

    // Travelin search shows 1 clean Komuter KRL ticket option
    const tickets = searchTravelinTickets(g, 'JAKK', 'BOO');
    expect(tickets.length).toBeGreaterThan(0);
    expect(tickets[0].trainNumberLabel.startsWith('KRL ')).toBe(true);
    expect(tickets[0].fareOptions).toHaveLength(1);
    expect(tickets[0].fareOptions[0].shortCode).toBe('KRL');
    expect(tickets[0].fareOptions[0].price).toBe(5_000);
  });

  it('operates KRL for 16h with 0 diesel burn, LAA electricity billing, Kemenhub PSO subsidy, BY Manggarai & LAA outage hazard', () => {
    let g = makeKrlReadyGame();
    expect(resolveBalaiYasaName('BD', g.stations, 'KRL_205_TC')).toBe('Balai Yasa Manggarai');
    expect(computeCommuterPsoSubsidyPerPax(5_000, 92)).toBeGreaterThan(0);
    expect(computeCommuterPsoSubsidyPerPax(KRL_PSO_MAX_FARE + 1_000, 92)).toBe(0);
    expect(computeCommuterPsoSubsidyPerPax(5_000, 75)).toBe(0);

    g = createRouteAction(g, {
      name: 'Commuter Bogor PSO',
      fromId: 'JAKK',
      toId: 'BOO',
      fares: { economy: 5_000, executive: 5_000, luxury: 5_000 },
      serviceType: 'commuter',
    });
    const route = Object.values(g.routes)[0];
    g = updateRouteScheduleAction(g, route.id, {
      firstDepartureMin: 400,
      returnDepartureMin: 490,
      tripsPerDay: 12,
      headwayMin: 60,
      configured: true,
    });
    g = buyTrainsetAction(g, {
      name: 'KRL 205 SF8',
      livery: 'modern',
      locoSpecId: 'KRL_205_TC',
      carriageSpecIds: Array(7).fill('KRL_205_M'),
    });
    const trainId = Object.keys(g.trainsets)[0];
    g = assignTrainsetToRouteAction(g, trainId, route.id);

    // Live telemetry reports 100% virtual energy (never triggers false diesel low-fuel alert)
    const tele = computeTrainLiveTelemetry(g, g.trainsets[trainId]);
    expect(tele).not.toBeNull();
    expect(tele!.onboardFuelPct).toBe(100);

    // Tick 16 simulated hours in 3-minute steps (180 sim sec x 320 steps)
    let sawWaitingFuel = false;
    let maxElectricitySeen = 0;
    let maxPsoSeen = 0;
    for (let step = 0; step < 320; step++) {
      g = tickSimulation(g, 180, 1000 + step * 100, false).state;
      const t = g.trainsets[trainId];
      if (t.status === 'waiting_fuel') sawWaitingFuel = true;
      const histElec = (g.finance.dailyHistory ?? []).reduce(
        (s, d) => s + (d.electricityCost ?? 0),
        0
      );
      maxElectricitySeen = Math.max(
        maxElectricitySeen,
        (g.finance.todayElectricityCost ?? 0) + histElec
      );
      maxPsoSeen = Math.max(maxPsoSeen, g.finance.todayPsoRevenue);
    }

    expect(sawWaitingFuel).toBe(false);
    expect(g.trainsets[trainId].fuelLiters).toBe(0);
    expect(g.finance.todayFuelSpend).toBe(0);
    expect(maxElectricitySeen).toBeGreaterThan(0);
    expect(g.finance.lifetimePassengers).toBeGreaterThan(0);
    expect(maxPsoSeen).toBeGreaterThan(0);

    // Financial analysis tracks LAA electricity breakdown cleanly
    const fin = computeNetworkFinancialAnalysis(g);
    expect(fin.todayBreakdown.electricity).toBeGreaterThanOrEqual(0);
    expect(fin.estDailyElectricityCost).toBeGreaterThan(0);

    // LAA Power Outage hazard can be triggered cleanly on an electrified segment
    const elecSegId = route.segmentIds[0];
    const withHazard = triggerTrackHazardAction(g, 'laa_power_outage', elecSegId);
    expect(
      Object.values(withHazard.trackHazards ?? {}).some((h) => h.kind === 'laa_power_outage')
    ).toBe(true);
  });

  it('renders KRL UI/UX components cleanly across Catalog, Fleet, Route, Depot and Guidebook', () => {
    let g = makeKrlReadyGame();
    g = createRouteAction(g, {
      name: 'Commuter Line Bogor',
      fromId: 'JAKK',
      toId: 'BOO',
      fares: { economy: 5_000, executive: 5_000, luxury: 5_000 },
      serviceType: 'commuter',
    });
    const route = Object.values(g.routes)[0];
    g = buyTrainsetAction(g, {
      name: 'CLI-125 SF8',
      livery: 'modern',
      locoSpecId: 'KRL_CLI_TC',
      carriageSpecIds: Array(7).fill('KRL_CLI_M'),
    });
    const trainId = Object.keys(g.trainsets)[0];
    g = assignTrainsetToRouteAction(g, trainId, route.id);

    const store = {
      game: g,
      activePanel: null,
      selectedTrainId: trainId,
      guidebookTopic: 'krl',
      fleetInitialMode: null,
      depotInitialTab: null,
      depotInitialTargetId: null,
      routeInitialTab: null,
      setActivePanel: vi.fn(),
      setGuidebookTopic: vi.fn(),
      openGuidebook: vi.fn(),
      openFleetAssembly: vi.fn(),
      openDepotTab: vi.fn(),
      clearFleetInitialMode: vi.fn(),
      clearDepotInitialState: vi.fn(),
      clearRouteInitialTab: vi.fn(),
      focusMapLocation: vi.fn(),
      selectTrain: vi.fn(),
      buyRollingStockToInventory: vi.fn(),
      electrifySegment: vi.fn(),
      electrifyCorridor: vi.fn(),
      parkTrainsetForMaintenance: vi.fn(),
      updateTrainConsist: vi.fn(),
      renameTrainset: vi.fn(),
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(store));

    const catalogHtml = renderToStaticMarkup(<StandaloneStockCatalog game={g} />);
    expect(catalogHtml).toContain('KRL EMU');

    const fleetHtml = renderToStaticMarkup(<FleetPanel />);
    expect(fleetHtml).toContain('KRL (1)');

    const drawerHtml = renderToStaticMarkup(<TrainSideDrawer />);
    expect(drawerHtml).toContain('LAA 1500V DC');
    expect(drawerHtml).toContain('DUDUK');
    expect(drawerHtml).toContain('BERDIRI');

    const routeHtml = renderToStaticMarkup(<RoutePanel />);
    expect(routeHtml).toContain('Commuter Line Bogor');
    expect(routeHtml).toContain('KRL');

    const depotHtml = renderToStaticMarkup(<DepotFuelPanel />);
    expect(depotHtml).toContain('LAA 1500V DC');
    expect(depotHtml).toContain('BY Manggarai');

    const guideHtml = renderToStaticMarkup(<GuidebookPanel />);
    expect(guideHtml).toContain('KRL &amp; LAA 1500V');
  });
});
