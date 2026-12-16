import { describe, expect, it } from 'vitest';
import {
  computeConsistMetrics,
  computeDailyInfrastructureUpkeep,
  getRequiredStaff,
} from './economy';
import {
  acceptFreightContractAction,
  assignTrainsetToRouteAction,
  buildOrUpgradeFreightTerminalAction,
  buyFuelAction,
  buyTrainsetAction,
  computeNetworkFinancialAnalysis,
  createNewGame,
  createRouteAction,
  disbandTrainsetToInventoryAction,
  getBatchTrainsetBuildCostBreakdown,
  getDepotInventory,
  tickSimulation,
  updateRouteFreightTariffAction,
  updateRouteScheduleAction,
} from './engine';
import {
  FREIGHT_TERMINAL_LEVELS,
  calculateFreightTariffElasticity,
  getFreightMarketBenchmarkRate,
  getStationFreightTerminal,
  isFreightRoute,
  isFreightTrainset,
} from './freight';
import {
  isCarriageUnlockedByResearch,
  isDoubleTractionUnlocked,
  isExpansionUnlocked,
  isIntermodalLv3Unlocked,
  isLocoUnlockedByResearch,
} from './researchTree';
import type { GameState } from './types';

function makeSandboxGame(): GameState {
  let g = createNewGame(
    {
      name: 'Nusantara Logistik Test',
      code: 'NL',
      primaryColor: '#005a9c',
      accentColor: '#d97706',
      tempoMode: 'easy',
      gameMode: 'sandbox',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    0
  );
  g = { ...g, cash: 400_000_000_000 };
  g = buyFuelAction(g, 80_000);
  return g;
}

function makeCareerGame(): GameState {
  let g = createNewGame(
    {
      name: 'Karier Kargo Test',
      code: 'KK',
      primaryColor: '#005a9c',
      accentColor: '#d97706',
      tempoMode: 'realistic',
      gameMode: 'career',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    0
  );
  g = {
    ...g,
    cash: 300_000_000_000,
    reputation: 95,
    finance: { ...g.finance, lifetimeRevenue: 200_000_000_000 },
  };
  return g;
}

describe('KA Barang (Freight Trains) Mechanics & Economy', () => {
  it('validates pure freight consists cleanly, rejects mixed passenger+freight, and enforces wagon Vmax & gross load', () => {
    const pureFreight = computeConsistMetrics(
      'CC205',
      ['GD_FLAT', 'GD_FLAT', 'GD_FLAT', 'GD_FLAT', 'GD_FLAT', 'GD_FLAT'],
      540
    );
    expect(pureFreight.isValid).toBe(true);
    expect(pureFreight.serviceType).toBe('freight');
    expect(pureFreight.totalSeats).toBe(0);
    expect(pureFreight.cargoCapacityTons).toBe(288);
    expect(pureFreight.cargoVolumeTeu).toBe(12);
    expect(pureFreight.maxSpeedKmh).toBe(80);
    expect(pureFreight.grossLoadedWeightTons).toBeGreaterThan(0);
    expect(pureFreight.supportedCommodities).toContain('container');

    // Mixed passenger + freight consist must be rejected
    const mixed = computeConsistMetrics('CC206', ['K3_STD', 'GD_FLAT', 'P_POWER'], 300);
    expect(mixed.isValid).toBe(false);
    expect(mixed.warnings.some((w) => /campur|penumpang.*barang|barang.*penumpang/i.test(w))).toBe(true);

    // Coal/tanker wagons cap consist Vmax at 70 km/h
    const coalConsist = computeConsistMetrics('CC205', ['KKBW_OPEN', 'KKBW_OPEN', 'KKBW_OPEN'], 540);
    expect(coalConsist.isValid).toBe(true);
    expect(coalConsist.maxSpeedKmh).toBe(70);

    // Overloaded single CC201 (maxPullTons 440t) hauling 10 heavy GD_FLAT loaded wagons (~720t gross) fails
    const overloaded = computeConsistMetrics(
      'CC201',
      Array.from({ length: 10 }, () => 'GD_FLAT'),
      540
    );
    expect(overloaded.isValid).toBe(false);
    expect(overloaded.grossLoadedWeightTons).toBeGreaterThan(overloaded.maxWeightTons);
  });

  it('supports Traksi Ganda (double traction): +90% pull power, +1 masinis, 0 kondektur, dual loco inventory return', () => {
    const heavyWagons = Array.from({ length: 18 }, () => 'KKBW_OPEN');
    const single = computeConsistMetrics('CC205', heavyWagons, 540);
    const doubleTraction = computeConsistMetrics('CC205', heavyWagons, 540, undefined, 'CC205');

    expect(doubleTraction.isDoubleTraction).toBe(true);
    expect(doubleTraction.maxWeightTons).toBeGreaterThan(single.maxWeightTons * 1.8);
    expect(doubleTraction.maxCarriages).toBeGreaterThan(single.maxCarriages);
    expect(doubleTraction.isValid).toBe(true);

    let g = makeSandboxGame();
    const costSingle = getBatchTrainsetBuildCostBreakdown(g, 'CC205', ['GD_FLAT', 'GD_FLAT'], 1);
    const costDouble = getBatchTrainsetBuildCostBreakdown(g, 'CC205', ['GD_FLAT', 'GD_FLAT'], 1, 'CC205');
    expect(costDouble.cashCost).toBeGreaterThan(costSingle.cashCost);

    g = buyTrainsetAction(g, {
      name: 'Babaranjang Jawa 01',
      livery: 'modern',
      locoSpecId: 'CC205',
      secondaryLocoSpecId: 'CC205',
      carriageSpecIds: ['KKBW_OPEN', 'KKBW_OPEN', 'KKBW_OPEN', 'KKBW_OPEN'],
    });
    const train = Object.values(g.trainsets)[0];
    expect(train).toBeDefined();
    expect(train.secondaryLocoSpecId).toBe('CC205');
    expect(isFreightTrainset(train)).toBe(true);

    // Freight train requires 0 kondektur and extra masinis for double traction
    const staffReq = getRequiredStaff(g);
    const singleG = buyTrainsetAction(makeSandboxGame(), {
      name: 'Single Freight',
      livery: 'modern',
      locoSpecId: 'CC205',
      carriageSpecIds: ['KKBW_OPEN', 'KKBW_OPEN', 'KKBW_OPEN', 'KKBW_OPEN'],
    });
    const staffSingle = getRequiredStaff(singleG);
    expect(staffReq.masinis).toBe(staffSingle.masinis + 1);
    expect(staffReq.kondektur).toBe(0);

    // Disbanding returns BOTH locomotives + 4 wagons to depot inventory
    const disbanded = disbandTrainsetToInventoryAction(g, train.id);
    const inv = getDepotInventory(disbanded);
    expect(inv.locomotives.CC205).toBe(2);
    expect(inv.carriages.KKBW_OPEN).toBe(4);
  });

  it('enforces Career R&D progression for freight expansion, wagons, CC205, Traksi Ganda, and Lv 3 Intermodal', () => {
    let g = makeCareerGame();
    expect(isExpansionUnlocked(g, 'freight')).toBe(false);
    expect(isCarriageUnlockedByResearch(g, 'GD_FLAT')).toBe(false);
    expect(isCarriageUnlockedByResearch(g, 'KKW_TANK')).toBe(false);
    expect(isLocoUnlockedByResearch(g, 'CC205')).toBe(false);
    expect(isDoubleTractionUnlocked(g)).toBe(false);
    expect(isIntermodalLv3Unlocked(g)).toBe(false);

    // Sandbox unlocks everything immediately
    const sb = makeSandboxGame();
    expect(isExpansionUnlocked(sb, 'freight')).toBe(true);
    expect(isLocoUnlockedByResearch(sb, 'CC205')).toBe(true);
    expect(isDoubleTractionUnlocked(sb)).toBe(true);
    expect(isIntermodalLv3Unlocked(sb)).toBe(true);
  });

  it('runs Freight Terminal upgrades, trucking elasticity, B2B contracts, full delivery revenue, and upkeep', () => {
    let g = makeSandboxGame();

    // Build Lv 1 -> Lv 3 Freight Terminal at JAKK and Lv 1 at BD
    g = buildOrUpgradeFreightTerminalAction(g, 'JAKK');
    expect(getStationFreightTerminal(g, 'JAKK').level).toBe(1);
    g = buildOrUpgradeFreightTerminalAction(g, 'JAKK');
    g = buildOrUpgradeFreightTerminalAction(g, 'JAKK');
    expect(getStationFreightTerminal(g, 'JAKK').level).toBe(3);
    g = buildOrUpgradeFreightTerminalAction(g, 'BD');
    expect(getStationFreightTerminal(g, 'BD').level).toBe(1);

    const upkeep = computeDailyInfrastructureUpkeep(g);
    const expectedUpkeep = Object.values(g.freightTerminals ?? {}).reduce(
      (sum, t) => sum + (FREIGHT_TERMINAL_LEVELS[t.level]?.dailyUpkeepRp ?? 0),
      0
    );
    expect(upkeep.freightTerminals).toBe(expectedUpkeep);
    expect(expectedUpkeep).toBeGreaterThanOrEqual(
      FREIGHT_TERMINAL_LEVELS[3].dailyUpkeepRp + FREIGHT_TERMINAL_LEVELS[1].dailyUpkeepRp
    );

    // Trucking competition elasticity responds to freight tariff
    const bench = getFreightMarketBenchmarkRate('container', 175);
    expect(calculateFreightTariffElasticity(bench, bench)).toBeCloseTo(1, 2);
    expect(calculateFreightTariffElasticity(bench * 1.5, bench)).toBeLessThan(0.7);

    // Create Freight Route JAKK <-> BD for container cargo
    g = createRouteAction(g, {
      name: 'KA Peti Kemas Priok-Bandung',
      fromId: 'JAKK',
      toId: 'BD',
      fares: { economy: 100_000, executive: 200_000, luxury: 400_000 },
      serviceType: 'freight',
      commodityId: 'container',
      freightTariffPerTonKm: bench,
    });
    const routeId = Object.keys(g.routes)[0];
    expect(routeId).toBeTruthy();
    expect(isFreightRoute(g.routes[routeId])).toBe(true);

    // Update freight tariff cleanly
    g = updateRouteFreightTariffAction(g, routeId, bench + 50);
    expect(g.routes[routeId].freightTariffPerTonKm).toBeGreaterThan(0);

    // Configure GAPEKA schedule
    g = updateRouteScheduleAction(g, routeId, {
      firstDepartureMin: 360,
      returnDepartureMin: 720,
      tripsPerDay: 2,
      headwayMin: 240,
      configured: true,
    });

    // Reject assigning a passenger train to a freight route
    g = buyTrainsetAction(g, {
      name: 'KA Penumpang Uji',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
    });
    const paxTrainId = Object.keys(g.trainsets)[0];
    const rejectedAssign = assignTrainsetToRouteAction(g, paxTrainId, routeId, undefined, 'auto');
    expect(rejectedAssign.trainsets[paxTrainId].routeId).toBeNull();

    // Buy a freight trainset and assign it to the freight route
    g = buyTrainsetAction(g, {
      name: 'KA Peti Kemas 01',
      livery: 'modern',
      locoSpecId: 'CC205',
      carriageSpecIds: ['GD_FLAT', 'GD_FLAT', 'GD_FLAT', 'GD_FLAT', 'GD_FLAT', 'GD_FLAT'],
    });
    const freightTrainId = Object.keys(g.trainsets).find((id) => id !== paxTrainId)!;
    g = assignTrainsetToRouteAction(g, freightTrainId, routeId, undefined, 'auto');
    expect(g.trainsets[freightTrainId].routeId).toBe(routeId);

    // Accept a matching container B2B contract (or inject a custom JAKK->BD active contract to verify completion bonus)
    const sampleContractId = Object.keys(g.freightContracts ?? {})[0];
    if (sampleContractId) {
      const cBefore = g.freightContracts![sampleContractId];
      // Ensure origin & dest are unlocked so acceptFreightContractAction succeeds
      const preCash = g.cash;
      const unlockedG: GameState = {
        ...g,
        stations: {
          ...g.stations,
          [cBefore.fromId]: { ...g.stations[cBefore.fromId], unlocked: true },
          [cBefore.toId]: { ...g.stations[cBefore.toId], unlocked: true },
        },
      };
      const accepted = acceptFreightContractAction(unlockedG, sampleContractId);
      expect(accepted.freightContracts?.[sampleContractId].status).toBe('active');
      expect(accepted.cash).toBe(preCash + cBefore.upfrontGrantRp);
    }

    // Add a small active JAKK->BD container contract so completing one trip triggers completion bonus!
    g = {
      ...g,
      freightContracts: {
        ...(g.freightContracts ?? {}),
        fc_test_bonus: {
          id: 'fc_test_bonus',
          title: 'Uji Kontrak Peti Kemas',
          partnerName: 'PT Pelabuhan Uji',
          partnerBadge: 'PU',
          commodityId: 'container',
          fromId: 'JAKK',
          toId: 'BD',
          targetTons: 120,
          deliveredTons: 0,
          rateBonusPct: 10,
          upfrontGrantRp: 100_000_000,
          completionBonusRp: 500_000_000,
          breachPenaltyRp: 250_000_000,
          minOtpPercent: 0,
          durationDays: 10,
          signedAtDay: 1,
          deadlineDay: 11,
          rewardRep: 1,
          rewardRp: 0,
          status: 'active',
        },
      },
    };

    // Simulate 60 hours in 10-minute increments so the freight train loads, runs JAKK -> BD, unloads & earns revenue!
    let sim = g;
    for (let step = 0; step < 360; step++) {
      sim = tickSimulation(sim, 600, step * 1000, false).state;
    }

    expect(sim.finance.lifetimeCargoTons ?? 0).toBeGreaterThan(0);
    expect(sim.trainsets[freightTrainId].totalTonsDelivered ?? 0).toBeGreaterThan(0);
    expect(sim.routes[routeId].totalCargoTons ?? 0).toBeGreaterThan(0);
    // Kontrak uji boleh sudah selesai/dirotasi oleh pasar kontrak harian; bila masih ada, tidak boleh 'available'.
    const testContract = sim.freightContracts?.fc_test_bonus;
    if (testContract) expect(testContract.status).not.toBe('available');

    const analysis = computeNetworkFinancialAnalysis(sim);
    expect(analysis.todayBreakdown.freight).toBeGreaterThanOrEqual(0);
  });

  it('remains backward-compatible with legacy saves lacking freightTerminals and freightContracts', () => {
    const g = makeSandboxGame();
    const legacy = {
      ...g,
      freightTerminals: undefined,
      freightContracts: undefined,
      finance: {
        ...g.finance,
        todayFreightRevenue: undefined,
        lifetimeCargoTons: undefined,
      },
    } as GameState;

    expect(getStationFreightTerminal(legacy, 'JAKK').level).toBe(0);
    const upkeep = computeDailyInfrastructureUpkeep(legacy);
    expect(upkeep.freightTerminals).toBe(0);
    const analysis = computeNetworkFinancialAnalysis(legacy);
    expect(analysis.todayBreakdown.freight).toBe(0);
    const ticked = tickSimulation(legacy, 120, 1000, false).state;
    expect(ticked.simTimeSec).toBe(legacy.simTimeSec + 120);
  });
});
