import { describe, expect, it } from 'vitest';
import {
  acceptPsoContractAction,
  adaptRouteForIdleTrainAction,
  addRouteToTrainsetRosterAction,
  advanceTutorialIntroAction,
  applyOfflineCatchup,
  applyOfflineCatchupAsync,
  assignTrainsetToRouteAction,
  attachCarriageFromInventoryAction,
  buyFuelAction,
  buyRollingStockToInventoryAction,
  buyTrainsetAction,
  cancelPendingTransitionAction,
  changeTrainJourneyAction,
  cheatAddCashAction,
  cheatAdvanceTimeAction,
  cheatRefillAllFuelAction,
  cheatRepairAllTrainsAction,
  cheatUnlockAllNetworkAction,
  completeTutorialInspectAction,
  computeIdleFitScheduleForTrain,
  computeNetworkFinancialAnalysis,
  computeNetworkTimetableBoard,
  computeScheduleBlocks,
  computeStationTimetable,
  computeTrainLiveTelemetry,
  createNewGame,
  createRouteAction,
  decideConnectionAction,
  deleteRouteAction,
  detachCarriageFromTrainsetAction,
  disbandTrainsetToInventoryAction,
  estimateRouteOneWayMinutes,
  evaluateCandidateRouteEfficiency,
  evaluateCorridorSupplyDemand,
  evaluateReputationFactors,
  evaluateRouteGapeka,
  evaluateSegmentUnlock,
  unlockResearchNodeAction,
  evaluateTrainMultiRouteAssignment,
  executePendingTransitionNowAction,
  findPathViaStation,
  findShortestUnlockedPath,
  formatMinutesWithDay,
  formatTrainCodeLabel,
  formatTrainServiceLabel,
  getCorridorBundleForSegment,
  getConnectionOpportunity,
  getDepotInventory,
  getGapekaTutorialChecks,
  getHeadwayBoundsForTrips,
  getIdleRotationRecommendations,
  getInterCityCorridorBundles,
  getNextGapekaDeparture,
  getRecommendedGapekaPreset,
  getRouteCorridorViaInfo,
  getRouteDepartureTimeSlots,
  getTrainJourneyPlans,
  getRouteFinanceDay,
  quoteTrainJourneyCompensation,
  getRouteTerminusIdleWindows,
  getScheduledStationDwellInfo,
  getStopPresetIds,
  planGapekaYield,
  getTrainAssignedRouteIds,
  getTrainIdleWindowSummary,
  getTrainStationIdleWindows,
  getTrainsetBuildCostBreakdown,
  removeRouteFromTrainsetRosterAction,
  renameRouteAction,
  renameTrainsetAction,
  resyncFleetToGapekaScheduleAction,
  sendToMaintenanceAction,
  setTrainsetDispatchModeAction,
  swapTrainsetLocoFromInventoryAction,
  syncStaffQuotaToNeeds,
  tickSimulation,
  unlockSegmentAction,
  updateRouteLocalFareAction,
  updateRouteScheduleAction,
  upgradeSegmentDoubleTrackAction,
} from './engine';
import {
  analyzeClassTariff,
  computeConsistMetrics,
  estimateCorridorClassDemandPerTrip,
  estimateSegmentBoarding,
  evaluateContractConsistOrder,
  getRecommendedFares,
  getStationDailyDemandByClass,
} from './economy';
import type { CompanyProfile, GameState } from './types';

const TEST_COMPANY: CompanyProfile = {
  name: 'Kereta Nusantara',
  code: 'KN',
  primaryColor: '#0f4c81',
  accentColor: '#f97316',
  tempoMode: 'easy',
  startingHub: 'west',
  createdAtRealMs: 1_700_000_000_000,
};

function setupActiveTrainGame(seed = 42): GameState {
  let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, seed);
  state = buyTrainsetAction(state, {
    name: 'KA Nusantara I',
    livery: 'modern',
    locoSpecId: 'CC201',
    carriageSpecIds: ['K3_STD', 'K3_STD', 'K1_EXEC', 'P_POWER'],
  });
  state = createRouteAction(state, {
    name: 'Parahyangan Ekspres',
    fromId: 'GMR',
    toId: 'BD',
    fares: getRecommendedFares(175),
  });
  state = buyFuelAction(state, 10_000);
  const trainId = Object.keys(state.trainsets)[0];
  const routeId = Object.keys(state.routes)[0];
  // Sandbox dispatch-now so engine tests can observe the train running immediately
  state = assignTrainsetToRouteAction(state, trainId, routeId, undefined, 'manual', undefined, true);
  return state;
}

describe('Indonesia Railway Manager — Pure TypeScript Simulation Engine', () => {
  it('queues an on-line BLB at an available station and settles only interrupted passenger trips', () => {
    let state = setupActiveTrainGame();
    const [trainId] = Object.keys(state.trainsets);
    const route = Object.values(state.routes)[0];
    const original = state.trainsets[trainId];
    const train = { ...original, status: 'running' as const, stablingLocation: 'on_track' as const };
    const proposal = getTrainJourneyPlans(state, train).find((plan) => plan.journeyChange === 'blb')!;
    const stationId = proposal.targetStationId;
    const segmentIndex = route.stationIds.indexOf(stationId) - 1;
    const destination = route.stationIds.at(-1)!;

    state = {
      ...state,
      trainsets: { ...state.trainsets, [trainId]: {
        ...train,
        currentSegmentIndex: segmentIndex,
        lastStationId: route.stationIds[segmentIndex],
        currentSpeedKmh: 75,
        segmentProgress: 0.999999,
        passengersOnboard: { economy: 5, executive: 0, luxury: 0 },
        passengerManifest: [
          { originId: route.stationIds[0], destId: stationId, classKey: 'economy', count: 3, paidPerPax: 75_000, boardedAtSimSec: 0 },
          { originId: route.stationIds[0], destId: destination, classKey: 'economy', count: 2, paidPerPax: 95_000, boardedAtSimSec: 0 },
        ],
      } },
    };
    expect(stationId).not.toBe(destination);
    const quote = quoteTrainJourneyCompensation(state, state.trainsets[trainId], stationId, true);
    expect(quote.totalPassengers).toBe(2);
    const previouslyRefunded = quoteTrainJourneyCompensation(
      state, { ...state.trainsets[trainId], delayCompTierPaid: 3, delayRefundPaidAtSimSec: 60 }, stationId, true,
    );
    expect(previouslyRefunded.ticketRefund).toBe(0);
    expect(previouslyRefunded.totalCost).toBe(quote.busCost);
    const queued = changeTrainJourneyAction(state, trainId, 'blb', stationId);
    expect(queued.trainsets[trainId].lastStationId).not.toBe(stationId);
    expect(queued.trainsets[trainId].pendingTransition?.journeyChange).toBe('blb');
    expect(queued.cash).toBe(state.cash);

    const stopped = tickSimulation(queued, 1, 1_700_000_000_500, false).state;
    expect(stopped.trainsets[trainId]).toMatchObject({
      lastStationId: stationId, routeId: null, status: 'parked', stablingLocation: 'station_platform',
      manualStopAtStation: true, passengersOnboard: { economy: 0, executive: 0, luxury: 0 },
    });
    expect(stopped.routes[route.id].todayCompensationCost).toBe(quote.totalCost);
    const after = tickSimulation(stopped, 1, 1_700_000_001_500, false).state;
    expect(after.routes[route.id].todayCompensationCost).toBe(quote.totalCost);
    expect(after.trainsets[trainId].lastStationId).toBe(stationId);
  });

  it('archives the actual revenue and direct costs of each route before daily counters reset', () => {
    const state = setupActiveTrainGame();
    const [routeId] = Object.keys(state.routes);
    const route = {
      ...state.routes[routeId],
      todayRevenue: 500_000, todayFuelCost: 100_000, todayTrackAccessCost: 20_000,
      todayMaintenanceCost: 30_000, todayCompensationCost: 40_000,
    };
    const before: GameState = {
      ...state, simTimeSec: 86_399, lastDailySettlementDay: 1,
      routes: { [routeId]: route }, trainsets: {},
    };
    const after = tickSimulation(before, 1, 1_700_000_000_500, false).state;
    expect(after.routes[routeId].dailyFinance).toEqual([{ day: 1, revenue: 500_000, cost: 190_000, trips: 0, delayMin: 0 }]);
    expect(getRouteFinanceDay(after.routes[routeId], 2)).toEqual({ day: 2, revenue: 0, cost: 0, trips: 0, delayMin: 0 });
  });

  it('keeps seconds of runtime delay when the simulation advances in small steps', () => {
    const state = setupActiveTrainGame();
    const [trainId] = Object.keys(state.trainsets);
    const breakdownState: GameState = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [trainId]: { ...state.trainsets[trainId], status: 'breakdown', delayMin: 0 },
      },
    };
    let game = breakdownState;
    for (let second = 0; second < 6; second++) {
      game = tickSimulation(game, 1, 1_700_000_000_000 + second * 1000, false).state;
    }
    expect(game.trainsets[trainId].delayMin).toBeCloseTo(0.1);
  });

  it('reports the cause of a signal hold on the station board', () => {
    const state = setupActiveTrainGame();
    const [trainId] = Object.keys(state.trainsets);
    const train = state.trainsets[trainId];
    const delayed: GameState = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [trainId]: { ...train, status: 'waiting_signal', signalHoldReason: 'hazard', delayMin: 4 },
      },
    };
    const { liveEvents } = computeStationTimetable(delayed, train.lastStationId);
    expect(liveEvents.find((event) => event.trainsetId === trainId)?.statusReason).toBe('Hambatan jalur');
  });

  it('allows saving overlapping GAPEKA schedules with yielding priority while still proposing an optional zero-conflict shift', () => {
    let state: GameState = { ...createNewGame(TEST_COMPANY, 1_700_000_000_000, 42), tutorialStep: 'done' };
    const fares = getRecommendedFares(56);
    state = createRouteAction(state, { name: 'KA Lama', fromId: 'PWK', toId: 'PDL', fares });
    const [oldId] = Object.keys(state.routes);
    const schedule = { firstDepartureMin: 360, returnDepartureMin: 485, tripsPerDay: 1, headwayMin: 240 };
    state = updateRouteScheduleAction(state, oldId, schedule);
    const oldRoute = state.routes[oldId];

    state = createRouteAction(state, {
      name: 'KA Baru', fromId: 'PDL', toId: 'PWK', fares, prioritizeExistingGapeka: true,
    });
    const newRoute = Object.values(state.routes).find((route) => route.id !== oldId)!;
    expect(planGapekaYield(state, newRoute).shiftMin).toBe(0);
    const proposal = planGapekaYield(state, newRoute, schedule);
    expect(proposal.conflictingRoutes).toEqual(['KA Lama']);
    expect(proposal.shiftMin).toBeGreaterThan(0);

    // Unconfigured route stays unconfigured on resync until explicitly saved
    expect(resyncFleetToGapekaScheduleAction(state, newRoute.id).routes[newRoute.id].schedule.configured).toBe(false);

    // Saving the overlapping schedule is ALLOWED: new route yields (persilangan/penyusulan) while KA Lama stays intact!
    const savedWithYield = updateRouteScheduleAction(state, newRoute.id, schedule);
    expect(savedWithYield.routes[oldId]).toBe(oldRoute);
    expect(savedWithYield.routes[newRoute.id].schedule.configured).toBe(true);
    expect(savedWithYield.routes[newRoute.id].schedule.firstDepartureMin).toBe(schedule.firstDepartureMin);
    expect(savedWithYield.routes[newRoute.id].prioritizeExistingGapeka).toBe(true);

    // Optional conflict-free shifted schedule also saves cleanly
    state = updateRouteScheduleAction(state, newRoute.id, proposal.schedule);
    expect(state.routes[oldId]).toBe(oldRoute);
    expect(state.routes[newRoute.id].schedule.configured).toBe(true);
    expect(getRouteDepartureTimeSlots(state, newRoute.id)[0]?.departureMin).toBe(proposal.schedule.firstDepartureMin);
    expect(state.routes[newRoute.id].schedule.returnDepartureMin - state.routes[newRoute.id].schedule.firstDepartureMin)
      .toBe(schedule.returnDepartureMin - schedule.firstDepartureMin);
  });

  it('treats opposing single-track reservations as continuous across midnight', () => {
    let state: GameState = { ...createNewGame(TEST_COMPANY, 1_700_000_000_000, 2), tutorialStep: 'done' };
    const fares = getRecommendedFares(56);
    state = createRouteAction(state, { name: 'KA Malam', fromId: 'PWK', toId: 'PDL', fares });
    const old = Object.values(state.routes)[0];
    const oneWayMin = estimateRouteOneWayMinutes(old, state.stations);
    const prevDep = 1440 - Math.floor(oneWayMin / 2);
    state = updateRouteScheduleAction(state, old.id, {
      firstDepartureMin: prevDep, returnDepartureMin: prevDep + oneWayMin + 90, tripsPerDay: 1, headwayMin: 240,
    });
    state = createRouteAction(state, { name: 'KA Dini Hari', fromId: 'PDL', toId: 'PWK', fares });
    const next = Object.values(state.routes).find((route) => route.id !== old.id)!;
    const proposed = planGapekaYield(state, next, {
      firstDepartureMin: 0, returnDepartureMin: oneWayMin + 90, tripsPerDay: 1, headwayMin: 240,
    });
    expect(proposed.conflictingRoutes).toEqual(['KA Malam']);
    expect(proposed.shiftMin).toBeGreaterThan(0);
    expect(planGapekaYield(state, next, proposed.schedule).shiftMin).toBe(0);
  });

  it('holds one live connection departure or keeps its slot without rewriting GAPEKA', () => {
    let game = setupActiveTrainGame();
    game = createRouteAction(game, {
      name: 'KA Penghubung', fromId: 'BD', toId: 'KAC', fares: getRecommendedFares(20),
    });
    const [inboundRoute, outboundRoute] = Object.values(game.routes);
    const inbound = Object.values(game.trainsets)[0];
    const outbound = {
      ...inbound, id: 'outbound', routeId: outboundRoute.id, status: 'waiting_schedule' as const,
      lastStationId: 'BD', currentSegmentIndex: 0, segmentProgress: 0, timerSimSec: 60,
    };
    game = {
      ...game, tutorialStep: 'done',
      trainsets: {
        [inbound.id]: {
          ...inbound, routeId: inboundRoute.id, status: 'running', direction: 1,
          currentSegmentIndex: inboundRoute.segmentIds.length - 1, segmentProgress: 0.95,
        },
        [outbound.id]: outbound,
      },
    };
    const opportunity = getConnectionOpportunity(game);
    expect(opportunity?.stationId).toBe('BD');
    if (!opportunity) throw new Error('Expected a connection opportunity at Bandung');

    const held = decideConnectionAction(game, opportunity, 'hold');
    expect(held.routes).toBe(game.routes);
    expect(held.trainsets[outbound.id].timerSimSec).toBe(60 + opportunity.holdMinutes * 60);
    expect(held.trainsets[outbound.id].delayMin).toBe((outbound.delayMin ?? 0) + opportunity.holdMinutes);
    expect(decideConnectionAction(held, opportunity, 'hold')).toBe(held);

    const kept = decideConnectionAction(game, opportunity, 'keep');
    expect(kept.trainsets[outbound.id].timerSimSec).toBe(60);
    expect(getConnectionOpportunity(kept)).toBeNull();
    expect(kept.newsLog[0].title).toContain('dipertahankan');

    const alreadyDeparted = {
      ...game,
      trainsets: { ...game.trainsets, [outbound.id]: { ...outbound, status: 'running' as const } },
    };
    expect(decideConnectionAction(alreadyDeparted, opportunity, 'hold')).toBe(alreadyDeparted);
  });

  it('initializes clean onboarding state with 0 trains, 0 routes, low starter fuel, and step 1', () => {
    const state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 42);
    expect(state.stations['GMR'].unlocked).toBe(true);
    expect(state.stations['BD'].unlocked).toBe(true);
    expect(state.stations['SGU'].unlocked).toBe(false);
    expect(Object.keys(state.trainsets).length).toBe(0);
    expect(Object.keys(state.routes).length).toBe(0);
    expect(state.fuel.currentLiters).toBe(1_200);
    expect(state.tutorialStep).toBe(1);
  });

  it('validates consist power & tractive effort limits accurately', () => {
    const valid = computeConsistMetrics('CC201', ['K3_STD', 'K3_STD', 'K1_EXEC', 'P_POWER']);
    expect(valid.isValid).toBe(true);
    expect(valid.economySeats).toBe(212);
    expect(valid.executiveSeats).toBe(50);

    const invalid = computeConsistMetrics('CC201', [
      'K1_EXEC',
      'K1_EXEC',
      'K1_EXEC',
      'K1_EXEC',
      'K1_EXEC',
      'K1_EXEC',
      'K1_EXEC',
      'K1_EXEC',
    ]);
    expect(invalid.isValid).toBe(false);
    expect(invalid.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it('calculates power-law tariff elasticity, overcrowding penalty & mood shifts', () => {
    const cheap = analyzeClassTariff(35_000, 'economy', 175, 12_000, 70, 90, 75, 3);
    const pricey = analyzeClassTariff(220_000, 'economy', 175, 12_000, 70, 90, 75, 3);
    expect(cheap.loadFactor).toBeGreaterThan(pricey.loadFactor);
    expect(cheap.overcrowdingPenalty).toBeGreaterThan(0);
    expect(cheap.mood).toBe('overcrowd');
    expect(pricey.mood).toBe('ditinggal');
  });

  it('is deterministic across identical seeds and offline catch-up earns revenue and uses fuel', () => {
    const baseA = setupActiveTrainGame(999);
    const baseB = setupActiveTrainGame(999);

    // Simulate 2 real hours offline (= 8 sim hours in Easy 4x mode)
    const afterRealMs = 1_700_000_000_000 + 2 * 3600 * 1000;
    const resA = applyOfflineCatchup(baseA, afterRealMs);
    const resB = applyOfflineCatchup(baseB, afterRealMs);

    expect(resA.report).not.toBeNull();
    expect(resA.state.cash).toBe(resB.state.cash);
    expect(resA.state.fuel.currentLiters).toBe(resB.state.fuel.currentLiters);
    expect(resA.report!.revenueEarned).toBeGreaterThan(0);
    expect(resA.report!.fuelUsedLiters).toBeGreaterThan(0);
    expect(resA.report!.tripsCompleted).toBeGreaterThanOrEqual(1);
  });

  it('halts train when depot fuel runs dry and auto-resumes after refueling', () => {
    let state = setupActiveTrainGame(77);
    const trainId = Object.keys(state.trainsets)[0];
    state = {
      ...state,
      fuel: { ...state.fuel, currentLiters: 0 },
    };

    for (let i = 0; i < 45; i++) {
      state = tickSimulation(state, 120, 1_700_000_000_000 + i * 1000, false).state;
    }
    expect(state.trainsets[trainId].status).toBe('waiting_fuel');

    state = buyFuelAction(state, 5_000);
    state = tickSimulation(state, 60, 1_700_000_060_000, false).state;
    expect(state.trainsets[trainId].status).toBe('running');
  });

  it('supports heritage line reactivation and shortest path routing', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 12);
    expect(state.segments['SEG_BD_GRT'].isInactive).toBe(true);

    state = unlockSegmentAction(state, 'SEG_BD_GRT');
    expect(state.segments['SEG_BD_GRT'].unlocked).toBe(true);
    expect(state.stations['GRT'].unlocked).toBe(true);
    expect(state.reactivatedLinesCount).toBe(1);

    const path = findShortestUnlockedPath(state, 'GMR', 'GRT');
    expect(path).not.toBeNull();
    expect(path!.stationIds[0]).toBe('GMR');
    expect(path!.stationIds[path!.stationIds.length - 1]).toBe('GRT');
  });

  it('configures 24h timetable blocks and injects +Rp 12B upfront capital on expansion contract', () => {
    let state = setupActiveTrainGame(55);
    const routeId = Object.keys(state.routes)[0];

    state = updateRouteScheduleAction(state, routeId, {
      firstDepartureMin: 360, // 06:00
      returnDepartureMin: 540, // 09:00
      tripsPerDay: 3,
      headwayMin: 300,
    });
    const blocks = computeScheduleBlocks(state.routes[routeId]);
    expect(blocks.length).toBe(3);
    expect(blocks[0].outboundStartMin).toBe(360);
    expect(blocks[0].returnStartMin).toBe(540);
    expect(state.routes[routeId].schedule.configured).toBe(true);

    const cashBefore = state.cash;
    state = acceptPsoContractAction(state, 'PSO_EKSPANSI_PERDANA');
    expect(state.cash - cashBefore).toBe(10_000_000_000);
    expect(state.psoContracts['PSO_EKSPANSI_PERDANA'].active).toBe(true);

    // Local station-to-station fare override
    const firstSegId = state.routes[routeId].segmentIds[0];
    state = updateRouteLocalFareAction(state, routeId, firstSegId, {
      economy: 30_000,
      executive: 85_000,
      luxury: 210_000,
    });
    expect(state.routes[routeId].localFares[firstSegId].economy).toBe(30_000);

    // Contract custom consist order validation
    const order = state.psoContracts['PSO_EKSPANSI_PERDANA'].consistOrder!;
    const badCheck = evaluateContractConsistOrder('CC201', ['K3_STD', 'P_POWER'], order);
    expect(badCheck.isCompliant).toBe(false);
    const goodCheck = evaluateContractConsistOrder(
      'CC203',
      ['K3_STD', 'K3_NEWGEN', 'K1_EXEC', 'M1_DINING', 'P_POWER'],
      order
    );
    expect(goodCheck.isCompliant).toBe(true);
  });

  it('guides Step 4 GAPEKA tutorial from sub-optimal Subuh draft to certified optimal schedule', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 101);
    state = advanceTutorialIntroAction(state); // 1 -> 2
    state = buyTrainsetAction(state, {
      name: 'KA Perdana',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
    }); // 2 -> 3
    expect(state.tutorialStep).toBe(3);

    state = createRouteAction(state, {
      name: 'KA Parahyangan Perdana',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    }); // 3 -> 4
    expect(state.tutorialStep).toBe(4);

    const routeId = Object.keys(state.routes)[0];
    const route = state.routes[routeId];

    // Step 3 starter draft is intentionally off-peak (04:30), tight turnaround (15m), 1x PP
    const draftChecks = getGapekaTutorialChecks(state, route);
    expect(draftChecks.allMet).toBe(false);
    expect(draftChecks.completedCount).toBe(0);

    // Applying balanced GAPEKA preset (incorporating route permanent speed limits) satisfies all 3 certification targets
    const routeOneWayMin = estimateRouteOneWayMinutes(route, state.stations, undefined, state.segments);
    const optimal = getRecommendedGapekaPreset(route.totalDistanceKm, 'balanced', routeOneWayMin);
    const tunedChecks = getGapekaTutorialChecks(state, route, optimal);
    expect(tunedChecks.allMet).toBe(true);
    expect(tunedChecks.completedCount).toBe(3);

    const tunedAnalysis = evaluateRouteGapeka(state, route, optimal);
    expect(tunedAnalysis.grade).toBe('A');
    expect(tunedAnalysis.peakCapturePct).toBeGreaterThan(0);
    expect(tunedAnalysis.hasTurnaroundViolation).toBe(false);
    expect(tunedAnalysis.hasMidnightOverflow).toBe(false);

    // Saving advances tutorial Step 4 -> 5
    state = updateRouteScheduleAction(state, routeId, optimal);
    expect(state.tutorialStep).toBe(5);
    expect(state.routes[routeId].schedule.configured).toBe(true);
  });

  it('detects GAPEKA turnaround violations, overlapping multi-fleet requirements, crossings, and midnight overflow', () => {
    const state = setupActiveTrainGame(202);
    const routeId = Object.keys(state.routes)[0];
    const route = state.routes[routeId];

    // Tight turnaround (10m) + tight 90m headway + 5 trips starting 15:00 => overlaps, crossings, & past 24:00!
    const badSched = {
      firstDepartureMin: 900, // 15:00 (pushes trip #5 return past 24:00)
      returnDepartureMin: 900 + 133 + 10, // ~10m turnaround (< 20m violation)
      tripsPerDay: 5,
      headwayMin: 90,
      configured: true,
    };

    const audit = evaluateRouteGapeka(state, route, badSched);
    expect(audit.hasTurnaroundViolation).toBe(true);
    expect(audit.hasHeadwayOverlap).toBe(true);
    expect(audit.hasMidnightOverflow).toBe(true);
    expect(audit.minRequiredTrainsets).toBeGreaterThanOrEqual(2);
    expect(audit.crossings.length).toBeGreaterThan(0);
    expect(audit.grade).toBe('D');
    expect(audit.warnings.length).toBeGreaterThanOrEqual(3);
  });

  it('computes live train side-drawer telemetry, aligns GAPEKA dispatch slots, and funds 8 starter trainsets', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 303);
    expect(state.cash).toBe(38_000_000_000);
    state = advanceTutorialIntroAction(state); // 1 -> 2
    state = buyTrainsetAction(state, {
      name: 'KA Perdana 1',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'K1_EXEC', 'P_POWER'],
    }); // 2 -> 3
    state = createRouteAction(state, {
      name: 'Parahyangan Utama',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    }); // 3 -> 4

    const routeId = Object.keys(state.routes)[0];
    const optimal = getRecommendedGapekaPreset(state.routes[routeId].totalDistanceKm, 'balanced');
    const cashBeforeGapeka = state.cash;
    state = updateRouteScheduleAction(state, routeId, optimal); // 4 -> 5 (+Rp 4B grant!)
    expect(state.cash - cashBeforeGapeka).toBe(4_000_000_000);

    state = buyFuelAction(state, 15_000); // 5 -> 6
    const trainId = Object.keys(state.trainsets)[0];
    // Sandbox dispatch-now so engine tests can observe the train running immediately
    state = assignTrainsetToRouteAction(state, trainId, routeId, undefined, 'manual', undefined, true); // 6 -> 7
    state = completeTutorialInspectAction(state); // 7 -> 8 (+Rp 3B bonus!)
    state = acceptPsoContractAction(state, 'PSO_EKSPANSI_PERDANA'); // 8 -> 9 (+Rp 10B grant!)

    // With Balanced Tycoon starter capital + a Kredit Investasi Armada (KIA Rp 35M) loan, operator scales to 8 trainsets!
    state = { ...state, cash: state.cash + 35_000_000_000 };
    for (let i = 2; i <= 8; i++) {
      state = buyTrainsetAction(state, {
        name: `KA Nusantara ${i}`,
        livery: 'modern',
        locoSpecId: 'CC201',
        carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
      });
    }
    expect(Object.keys(state.trainsets).length).toBe(8);

    // Tick so train #1 boards passengers and starts running
    state = tickSimulation(state, 60, 1_700_000_060_000, false).state;
    const telemetry = computeTrainLiveTelemetry(state, state.trainsets[trainId]);
    expect(telemetry).not.toBeNull();
    expect(telemetry!.routeName).toBe('Parahyangan Utama');
    expect(telemetry!.stops.length).toBe(state.routes[routeId].stationIds.length);
    expect(telemetry!.etaTerminusMin).toBeGreaterThan(0);
    expect(telemetry!.fuelNeededRemainingL).toBeGreaterThan(0);
    expect(telemetry!.depotFuelL).toBeGreaterThan(0);

    // GAPEKA dispatch alignment: arriving at 08:35 when return slot is 09:15 waits exactly 40m to slot!
    const nextSlot = getNextGapekaDeparture(
      state.routes[routeId],
      8 * 3600 + 35 * 60,
      -1,
      25
    );
    expect(nextSlot.waitSimSec).toBeGreaterThanOrEqual(25 * 60);
    expect(nextSlot.tripNo).toBeGreaterThanOrEqual(1);
  });

  it('enforces tiered corridor licensing requirements, unlocks through Ketapang (BWI), and evaluates creative Via routes', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 404);

    // Before owning a train or configuring GAPEKA, Tier 1 Inter-City Corridor (CKP -> CN via SEG_CKP_TJS) is gated
    const lockedEval = evaluateSegmentUnlock(state, 'SEG_CKP_TJS');
    expect(lockedEval.isConnected).toBe(true);
    expect(lockedEval.reqsMet).toBe(false);
    expect(lockedEval.canUnlock).toBe(false);
    expect(lockedEval.corridor?.fromCityId).toBe('CKP');
    expect(lockedEval.corridor?.toCityId).toBe('CN');
    expect((lockedEval.corridor?.smallStationIds.length ?? 0)).toBeGreaterThanOrEqual(10);
    expect(unlockSegmentAction(state, 'SEG_CKP_TJS').segments['SEG_CKP_TJS'].unlocked).toBe(false);

    // Fulfill requirements: 4 trainsets, 2 configured GAPEKA routes, 6 completed trips, OTP >= 80%
    for (let i = 1; i <= 4; i++) {
      state = buyTrainsetAction(state, {
        name: `KA Ekspansi ${i}`,
        livery: 'modern',
        locoSpecId: 'CC201',
        carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
      });
    }
    state = createRouteAction(state, {
      name: 'Relasi 1',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    state = createRouteAction(state, {
      name: 'Relasi 2',
      fromId: 'GMR',
      toId: 'PWK',
      fares: getRecommendedFares(104),
    });
    for (const r of Object.values(state.routes)) {
      state = updateRouteScheduleAction(
        state,
        r.id,
        getRecommendedGapekaPreset(r.totalDistanceKm, 'balanced')
      );
    }
    state = { ...state, cash: 300_000_000_000, totalTripsCompleted: 6, otpPercent: 86 };

    // Unlocking Inter-City Corridors (each bundle opens its city endpoints + ALL small stations in ONE click!)
    // Iteratively unlock all connected inter-city corridors until Ketapang (BWI) is open!
    let unlocksPerformed = 0;
    for (let pass = 0; pass < 35 && !state.stations['BWI'].unlocked; pass++) {
      const bundles = getInterCityCorridorBundles(state).filter(
        (b) => !b.unlocked && !b.isInactive
      );
      let unlockedAny = false;
      for (const b of bundles) {
        const check = evaluateSegmentUnlock(state, b.id);
        if (check.canUnlock) {
          state = unlockSegmentAction(state, b.id);
          unlocksPerformed++;
          unlockedAny = true;
        }
      }
      if (!unlockedAny) break;
    }

    expect(unlocksPerformed).toBeGreaterThan(10);
    expect(state.stations['BWI'].unlocked).toBe(true);
    expect(Object.keys(state.stations).length).toBeGreaterThanOrEqual(250);
    // Verify small stations along every DAOP unlocked automatically with their inter-city corridors!
    expect(state.stations['HGL'].unlocked).toBe(true);
    expect(state.stations['PGB'].unlocked).toBe(true);
    expect(state.stations['PML'].unlocked).toBe(true);
    expect(state.stations['BTG'].unlocked).toBe(true);
    expect(state.stations['GB'].unlocked).toBe(true);
    expect(state.stations['WT'].unlocked).toBe(true);
    expect(state.stations['NJ'].unlocked).toBe(true);
    expect(state.stations['CRB'].unlocked).toBe(true);
    expect(state.stations['PS'].unlocked).toBe(true);
    expect(state.stations['BWK'].unlocked).toBe(true);
    expect(state.stations['GLM'].unlocked).toBe(true);
    expect(state.psoContracts['PSO_LOKAL_WALAHAR']).toBeDefined();
    expect(state.psoContracts['PSO_LOKAL_BANDUNG_RAYA']).toBeDefined();

    // Local commuter route across small stations (Padalarang -> Gadobangkong -> Cimahi -> Cimindi -> Bandung -> Kiaracondong -> Gedebage -> Cimekar -> Rancaekek -> Haurpugur -> Cicalengka)
    const localBandung = findPathViaStation(state, 'PDL', undefined, 'CCL');
    expect(localBandung).not.toBeNull();
    expect(localBandung!.stationIds).toContain('CMI');
    expect(localBandung!.stationIds).toContain('BD');
    expect(localBandung!.stationIds).toContain('KAC');
    expect(localBandung!.stationIds).toContain('RCK');
    expect(localBandung!.stationIds).toContain('GDB');
    expect(localBandung!.stationIds).toContain('HRP');

    // Creative Via-station routing: Pantura (via SMT) vs Selatan (via YK) from Gambir to Ketapang!
    const panturaPath = findPathViaStation(state, 'GMR', 'SMT', 'BWI');
    const selatanPath = findPathViaStation(state, 'GMR', 'YK', 'BWI');
    expect(panturaPath).not.toBeNull();
    expect(selatanPath).not.toBeNull();
    expect(panturaPath!.stationIds).toContain('SMT');
    expect(selatanPath!.stationIds).toContain('YK');

    const effPantura = evaluateCandidateRouteEfficiency(state, panturaPath!);
    const effSelatan = evaluateCandidateRouteEfficiency(state, selatanPath!);
    expect(effPantura.avgSpeedKmh).toBeGreaterThan(70);
    expect(effSelatan.estimatedNetProfitPerPP).toBeGreaterThan(0);
    expect(['A+', 'A', 'B', 'C']).toContain(effPantura.grade);
  });

  it('models per-class daily station demand (Eco/Exec/Luxury) and realistic class occupancy on big hubs vs small local stations', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 505);
    const gmrDemand = getStationDailyDemandByClass(state.stations['GMR']);
    const plrDemand = getStationDailyDemandByClass(state.stations['PLR']);

    // Totals match station dailyDemand exactly
    expect(gmrDemand.economy + gmrDemand.executive + gmrDemand.luxury).toBe(gmrDemand.total);
    expect(plrDemand.economy + plrDemand.executive + plrDemand.luxury).toBe(plrDemand.total);

    // Major urban hub has significantly higher Executive & Luxury share than a small local station
    expect(gmrDemand.executiveSharePct).toBeGreaterThan(plrDemand.executiveSharePct);
    expect(gmrDemand.luxurySharePct).toBeGreaterThan(plrDemand.luxurySharePct);
    expect(plrDemand.economySharePct).toBeGreaterThan(80);

    // Build a mixed-class trainset (Economy + Executive + Luxury) and compare boarding on Major Hub vs Small Local shuttle
    state = buyTrainsetAction(state, {
      name: 'KA Uji Kelas',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K3_STD', 'K1_EXEC', 'K1_LUXURY', 'P_POWER'],
    });
    const trainId = Object.keys(state.trainsets)[0];

    state = createRouteAction(state, {
      name: 'Ekspres Hub Utama',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    state = createRouteAction(state, {
      name: 'Lokal Stasiun Kecil',
      fromId: 'PWK',
      toId: 'PDL',
      fares: getRecommendedFares(56),
    });

    const routeIds = Object.keys(state.routes);
    const hubRoute = state.routes[routeIds[0]];
    const localRoute = state.routes[routeIds[1]];

    const hubPool = estimateCorridorClassDemandPerTrip(state, hubRoute, hubRoute.segmentIds[0]);
    const localPool = estimateCorridorClassDemandPerTrip(state, localRoute, localRoute.segmentIds[0]);
    expect(hubPool.perTripLuxury).toBeGreaterThan(localPool.perTripLuxury * 3);

    const hubBoarding = estimateSegmentBoarding(
      state,
      state.trainsets[trainId],
      hubRoute,
      hubRoute.segmentIds[0],
      25
    );
    const localBoarding = estimateSegmentBoarding(
      state,
      state.trainsets[trainId],
      localRoute,
      localRoute.segmentIds[0],
      16
    );
    // Luxury fills much better on the major hub corridor than on a small-station local shuttle!
    expect(hubBoarding.luxuryBoarded).toBeGreaterThan(localBoarding.luxuryBoarded);
    // Economy still boards strongly on the small-station local shuttle!
    expect(localBoarding.economyBoarded).toBeGreaterThan(50);

    // Default Trainset naming & inline renaming of trainsets and routes
    const defaultNamedState = buyTrainsetAction(state, {
      name: '',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    const newTid = Object.keys(defaultNamedState.trainsets).find((id) => id !== trainId)!;
    expect(defaultNamedState.trainsets[newTid].name).toBe('Trainset 02');

    const renamed = renameRouteAction(
      renameTrainsetAction(defaultNamedState, newTid, 'Trainset Argo Wilis'),
      hubRoute.id,
      'KA Parahyangan Kilat'
    );
    expect(renamed.trainsets[newTid].name).toBe('Trainset Argo Wilis');
    expect(renamed.routes[hubRoute.id].name).toBe('KA Parahyangan Kilat');
  });

  it('allows selecting custom stop stations in GAPEKA (Express vs All-Stop) and skips unselected stations smoothly', () => {
    let state = setupActiveTrainGame(606);
    const routeId = Object.keys(state.routes)[0];
    const trainId = Object.keys(state.trainsets)[0];
    const route = state.routes[routeId];

    // Express preset keeps only Besar hubs (GMR, JNG 6-track hub, BD), while players can also select pure GMR -> BD!
    const expressStops = getStopPresetIds(state, route, 'express');
    expect(expressStops).toEqual(['GMR', 'JNG', 'BD']);
    const directStops = ['GMR', 'BD'];
    const allStops = getStopPresetIds(state, route, 'all');
    expect(allStops.length).toBeGreaterThan(expressStops.length);

    // Skipping intermediate stops significantly reduces one-way travel time on GAPEKA!
    const expressOneWay = estimateRouteOneWayMinutes(route, state.stations, directStops);
    const allStopOneWay = estimateRouteOneWayMinutes(route, state.stations, allStops);
    expect(expressOneWay).toBeLessThan(allStopOneWay - 15);

    // Save custom schedule with ONLY GMR and BD stops
    const optSched = getRecommendedGapekaPreset(route.totalDistanceKm, 'balanced', expressOneWay);
    state = updateRouteScheduleAction(state, routeId, optSched, directStops);
    expect(state.routes[routeId].stopStationIds).toEqual(['GMR', 'BD']);

    // Telemetry marks intermediate stations as LS (isStop === false) and endpoints as stops (isStop === true)
    const tel = computeTrainLiveTelemetry(state, state.trainsets[trainId]);
    expect(tel).not.toBeNull();
    expect(tel!.stops[0].isStop).toBe(true);
    expect(tel!.stops[1].isStop).toBe(false);
    expect(tel!.stops[tel!.stops.length - 1].isStop).toBe(true);

    // Tick past first intermediate station (JNG): Express train should PASS THROUGH without stopping (status stays 'running')!
    state = tickSimulation(state, 30, 1_700_000_030_000, false).state; // finish initial boarding -> running on seg 0
    expect(state.trainsets[trainId].status).toBe('running');
    const departingTelemetry = computeTrainLiveTelemetry(state, state.trainsets[trainId])!;
    expect(departingTelemetry.stops.find((stop) => stop.isStop && stop.state === 'current')?.code).toBe('BD');
    // Move through segment 0 (9 km ~ 6 min) -> passes JNG directly onto segment 1 while still 'running'!
    state = tickSimulation(state, 420, 1_700_000_450_000, false).state;
    expect(state.trainsets[trainId].currentSegmentIndex).toBeGreaterThanOrEqual(1);
    expect(state.trainsets[trainId].status).toBe('running');
  });

  it('measures the running trip from actual departure across midnight and resets at the terminus', () => {
    let state = setupActiveTrainGame();
    const trainId = Object.keys(state.trainsets)[0];
    state.simTimeSec = 86_310;
    expect(computeTrainLiveTelemetry(state, state.trainsets[trainId])?.elapsedTripMin).toBe(0);

    state = tickSimulation(state, 60, 1_700_000_060_000, false).state;
    expect(state.trainsets[trainId].tripDepartureSimSec).toBe(86_370);

    state = tickSimulation(state, 180, 1_700_000_240_000, false).state;
    expect(state.simTimeSec).toBeGreaterThan(86_400);
    const train = state.trainsets[trainId];
    expect(computeTrainLiveTelemetry(state, train)?.elapsedTripMin).toBe(3);
    expect(computeTrainLiveTelemetry(state, { ...train, tripDepartureSimSec: undefined })?.elapsedTripMin)
      .toBeGreaterThan(0);

    const route = state.routes[train.routeId!];
    train.status = 'running';
    train.currentSegmentIndex = route.segmentIds.length - 1;
    train.segmentProgress = 0.99;
    state = tickSimulation(state, 60, 1_700_000_300_000, false).state;
    expect(state.trainsets[trainId].direction).toBe(-1);
    expect(state.trainsets[trainId].tripDepartureSimSec).toBeUndefined();
    expect(computeTrainLiveTelemetry(state, state.trainsets[trainId])?.elapsedTripMin).toBe(0);
  });

  it('supports valid overnight (>24:00 / H+1) GAPEKA schedules and tracks per-train onboard fuel & live speed', () => {
    let state = setupActiveTrainGame(707);
    const routeId = Object.keys(state.routes)[0];
    const trainId = Object.keys(state.trainsets)[0];
    const route = state.routes[routeId];

    // Schedule a late-night express departing 22:30 (1350m) -> arrives past midnight (+1) & returns next morning (+1)
    const oneWay = estimateRouteOneWayMinutes(route, state.stations);
    const overnightSched = {
      firstDepartureMin: 1350, // 22:30 WIB
      returnDepartureMin: 1350 + oneWay + 45, // ~01:35 (+1)
      tripsPerDay: 1,
      headwayMin: 360,
      configured: true,
    };

    expect(formatMinutesWithDay(1350)).toBe('22:30');
    expect(formatMinutesWithDay(1530)).toBe('01:30 (+1)');

    const audit = evaluateRouteGapeka(state, route, overnightSched);
    expect(audit.hasOvernightService).toBe(true);
    expect(audit.hasCyclicCollision).toBe(false);
    expect(audit.overnightTripsCount).toBe(1);
    expect(audit.minRequiredTrainsets).toBe(1);
    expect(audit.infoNotes.length).toBeGreaterThan(0);

    state = updateRouteScheduleAction(state, routeId, overnightSched);
    expect(state.routes[routeId].schedule.returnDepartureMin).toBeGreaterThan(1440);

    // GAPEKA overnight slot alignment at 23:55 aligns cleanly to next-day return slot (~01:35)
    const nextSlot = getNextGapekaDeparture(state.routes[routeId], 23 * 3600 + 55 * 60, -1, 30);
    expect(nextSlot.waitSimSec).toBeGreaterThanOrEqual(30 * 60);
    expect(nextSlot.waitSimSec).toBeLessThan(4 * 3600);

    // Per-train onboard fuel tank (CC201 = 3,000 L) fills from depot on departure and burns dynamically while running!
    state = tickSimulation(state, 30, 1_700_000_030_000, false).state; // finishes boarding -> fills onboard tank & departs
    const tel1 = computeTrainLiveTelemetry(state, state.trainsets[trainId])!;
    expect(tel1.effectiveSpeedKmh).toBeGreaterThan(50);
    expect(tel1.locoMaxSpeedKmh).toBe(100);
    expect(tel1.trackMaxSpeedKmh).toBeGreaterThan(0);
    expect(tel1.onboardFuelMaxL).toBe(3_000);
    expect(tel1.onboardFuelL).toBeGreaterThan(2_500);
    expect(tel1.onboardFuelL).toBeLessThanOrEqual(3_000);
    expect(tel1.onboardFuelL).not.toBe(tel1.depotFuelL);

    // Tick another 180s running -> locomotive's own onboard fuel ticks down!
    state = tickSimulation(state, 180, 1_700_000_210_000, false).state;
    const tel2 = computeTrainLiveTelemetry(state, state.trainsets[trainId])!;
    expect(tel2.onboardFuelL).toBeLessThan(tel1.onboardFuelL);
    expect(tel2.onboardRangeKm).toBeGreaterThan(0);
  });

  it('supports deleting routes, detaching/attaching carriages, swapping locos, and reusing Depot Inventory for Rp 0', () => {
    let state = setupActiveTrainGame(808);
    const routeId = Object.keys(state.routes)[0];
    const trainId = Object.keys(state.trainsets)[0];

    // 1. Deleting a route cleanly parks assigned trainsets & removes route
    state = deleteRouteAction(state, routeId);
    expect(state.routes[routeId]).toBeUndefined();
    expect(state.trainsets[trainId].routeId).toBeNull();
    expect(state.trainsets[trainId].status).toBe('parked');

    // 2. Detaching a carriage from trainset moves it straight into Depot Inventory
    const initialCarCount = state.trainsets[trainId].carriageSpecIds.length; // 4: K3, K3, K1, P
    const detachedSpec = state.trainsets[trainId].carriageSpecIds[2]; // K1_EXEC
    state = detachCarriageFromTrainsetAction(state, trainId, 2);
    expect(state.trainsets[trainId].carriageSpecIds.length).toBe(initialCarCount - 1);
    expect(getDepotInventory(state).carriages[detachedSpec]).toBe(1);

    // 3. Re-attaching stored carriage from Depot Inventory onto the trainset is FREE
    const cashBeforeAttach = state.cash;
    state = attachCarriageFromInventoryAction(state, trainId, detachedSpec);
    expect(state.cash).toBe(cashBeforeAttach);
    expect(state.trainsets[trainId].carriageSpecIds.length).toBe(initialCarCount);
    expect(getDepotInventory(state).carriages[detachedSpec] ?? 0).toBe(0);

    // 4. Buy standalone CC203 into Depot Inventory & swap trainset locomotive (old CC201 goes to inventory!)
    state = buyRollingStockToInventoryAction(state, 'loco', 'CC203');
    expect(getDepotInventory(state).locomotives['CC203']).toBe(1);
    state = swapTrainsetLocoFromInventoryAction(state, trainId, 'CC203');
    expect(state.trainsets[trainId].locoSpecId).toBe('CC203');
    expect(getDepotInventory(state).locomotives['CC201']).toBe(1);
    expect(getDepotInventory(state).locomotives['CC203'] ?? 0).toBe(0);

    // 5. Disband trainset -> returns CC203 + all 4 carriages to Depot Inventory, then re-assemble for Rp 0!
    state = disbandTrainsetToInventoryAction(state, trainId);
    expect(state.trainsets[trainId]).toBeUndefined();
    expect(getDepotInventory(state).locomotives['CC203']).toBe(1);
    expect(getDepotInventory(state).carriages['K3_STD']).toBe(2);
    expect(getDepotInventory(state).carriages['K1_EXEC']).toBe(1);
    expect(getDepotInventory(state).carriages['P_POWER']).toBe(1);

    const breakdown = getTrainsetBuildCostBreakdown(state, 'CC203', [
      'K3_STD',
      'K3_STD',
      'K1_EXEC',
      'P_POWER',
    ]);
    expect(breakdown.cashCost).toBe(0);
    expect(breakdown.usedInventoryLoco).toBe(true);
    expect(breakdown.usedInventoryCarriages).toBe(4);

    const cashBeforeFreeBuild = state.cash;
    state = buyTrainsetAction(state, {
      name: 'Trainset Rakitan Depo',
      livery: 'stainless',
      locoSpecId: 'CC203',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'K1_EXEC', 'P_POWER'],
    });
    expect(state.cash).toBe(cashBeforeFreeBuild);
    expect(Object.keys(state.trainsets).length).toBe(1);
    expect(getDepotInventory(state).locomotives['CC203'] ?? 0).toBe(0);
    expect(getDepotInventory(state).carriages['K3_STD'] ?? 0).toBe(0);
  });

  it('builds network live timetable board and per-station arrival/departure schedules', () => {
    let state = setupActiveTrainGame(909);
    const routeId = Object.keys(state.routes)[0];
    const trainId = Object.keys(state.trainsets)[0];

    // Before departure: train is boarding at GMR -> station board at GMR shows 'departing', BD shows 'arriving'
    const gmrBoardBefore = computeStationTimetable(state, 'GMR');
    expect(gmrBoardBefore.liveEvents.length).toBe(1);
    expect(gmrBoardBefore.liveEvents[0].kind).toBe('departing');
    expect(gmrBoardBefore.scheduledEvents.length).toBeGreaterThanOrEqual(2);

    // Tick so train departs GMR and is actively running toward BD
    state = tickSimulation(state, 60, 1_700_000_060_000, false).state;
    const board = computeNetworkTimetableBoard(state);
    expect(board.liveRows.length).toBe(1);
    expect(board.liveRows[0].trainsetId).toBe(trainId);
    expect(board.liveRows[0].status).toBe('running');
    expect(board.liveRows[0].effectiveSpeedKmh).toBeGreaterThan(50);
    expect(board.dailyScheduleRows.length).toBeGreaterThanOrEqual(2);

    // Intermediate station (CKP) & terminus (BD) show this approaching train with live ETA & daily schedule!
    const bdBoard = computeStationTimetable(state, 'BD');
    expect(bdBoard.liveEvents.length).toBe(1);
    expect(bdBoard.liveEvents[0].kind).toBe('arriving');
    expect(bdBoard.liveEvents[0].inMin).toBeGreaterThan(0);
    expect(bdBoard.liveEvents[0].isStop).toBe(true);
    expect(bdBoard.scheduledEvents.length).toBe(state.routes[routeId].schedule.tripsPerDay * 2);
  });

  it('adds cheat cash without polluting Staff/Finance daily revenue and supports instant time fast-forward', () => {
    let state = setupActiveTrainGame(1010);
    const cashBefore = state.cash;
    const financeBefore = { ...state.finance };

    // Adding +Rp 50M via cheat MUST NOT change daily ticket/dining/PSO or lifetime revenue!
    state = cheatAddCashAction(state, 50_000_000_000);
    expect(state.cash).toBe(cashBefore + 50_000_000_000);
    expect(state.finance).toEqual(financeBefore);

    // Instant fast-forward +60 minutes advances simTimeSec by 3600s and operates trains
    const simBefore = state.simTimeSec;
    state = cheatAdvanceTimeAction(state, 60, 1_700_000_000_000);
    expect(state.simTimeSec - simBefore).toBe(3600);

    // Sandbox utilities: refill fuel, repair trains, unlock all 79 Java stations
    state = cheatRefillAllFuelAction(state);
    expect(state.fuel.currentLiters).toBe(state.fuel.maxCapacityLiters);

    const trainId = Object.keys(state.trainsets)[0];
    state = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [trainId]: { ...state.trainsets[trainId], condition: 22, status: 'breakdown' },
      },
    };
    state = cheatRepairAllTrainsAction(state);
    expect(state.trainsets[trainId].condition).toBe(100);
    expect(state.trainsets[trainId].status).not.toBe('breakdown');

    state = cheatUnlockAllNetworkAction(state);
    expect(Object.values(state.stations).every((s) => s.unlocked)).toBe(true);
    expect(Object.values(state.segments).every((s) => s.unlocked)).toBe(true);

    // Assigning a trainset starting from terminus (manual immediate dispatch) dispatches from the destination end heading back!
    const routeId = Object.keys(state.routes)[0];
    const route = state.routes[routeId];
    const lastStationId = route.stationIds[route.stationIds.length - 1];
    state = assignTrainsetToRouteAction(state, trainId, routeId, 'terminus', 'manual', undefined, true);
    expect(state.trainsets[trainId].direction).toBe(-1);
    expect(state.trainsets[trainId].lastStationId).toBe(lastStationId);
    expect(state.trainsets[trainId].currentSegmentIndex).toBe(route.segmentIds.length - 1);

    // Ticking forward moves it cleanly backward toward origin
    state = tickSimulation(state, 30, 1_700_000_030_000, false).state;
    expect(state.trainsets[trainId].status).toBe('running');
    expect(state.trainsets[trainId].direction).toBe(-1);
  });

  it('enforces physical single-track crossing holds, double-track free passing, station-siding overtakes, and GAPEKA audit', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 1111);
    state = buyFuelAction(state, 20_000);

    // 1. Create a route over single-track SEG_PLR_PDL (PWK -> PLR -> PDL)
    state = createRouteAction(state, {
      name: 'KA Lokal Priangan',
      fromId: 'PWK',
      toId: 'PDL',
      fares: getRecommendedFares(56),
    });
    state = createRouteAction(state, {
      name: 'KA Ekspres Priangan',
      fromId: 'PWK',
      toId: 'PDL',
      fares: getRecommendedFares(56),
    });
    const [localRouteId, expressRouteId] = Object.keys(state.routes);
    // Express skips intermediate PLR (LS), Local stops everywhere.
    // Express outbound (395..433) physically crosses Local return (405..445) on single-track SEG_PLR_PDL!
    state = updateRouteScheduleAction(
      state,
      localRouteId,
      { firstDepartureMin: 360, returnDepartureMin: 405, tripsPerDay: 2, headwayMin: 240, configured: true },
      ['PWK', 'PLR', 'PDL']
    );
    state = updateRouteScheduleAction(
      state,
      expressRouteId,
      { firstDepartureMin: 395, returnDepartureMin: 460, tripsPerDay: 2, headwayMin: 240, configured: true },
      ['PWK', 'PDL']
    );

    // GAPEKA cross-route audit detects all 7 single-track mountain segments (PWK..PDL) & crossings
    const audit = evaluateRouteGapeka(state, state.routes[expressRouteId]);
    expect(audit.singleTrackSegments).toBe(7);
    expect(audit.trackIntervals.some((ti) => !ti.isDoubleTrack)).toBe(true);
    expect(audit.singleTrackCrossings).toBeGreaterThan(0);

    // 2. Buy Express (CC206) and Local (CC201)
    state = buyTrainsetAction(state, {
      name: 'KA Ekspres Argo',
      livery: 'stainless',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'K1_LUXURY', 'P_POWER'],
    });
    state = buyTrainsetAction(state, {
      name: 'KA Lokal Plered',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
    });
    const [expressId, localId] = Object.keys(state.trainsets);
    state = assignTrainsetToRouteAction(state, expressId, expressRouteId, 'origin');
    state = assignTrainsetToRouteAction(state, localId, localRouteId, 'terminus');

    // Find segment index of single-track SEG_PLR_RH (PLR -> RH) on PWK -> PDL
    const expRoute = state.routes[expressRouteId];
    const plrRhIdx = expRoute.segmentIds.indexOf('SEG_PLR_RH');
    expect(plrRhIdx).toBeGreaterThan(0);

    // Place Express actively running on single-track SEG_PLR_RH (PLR -> RH, progress 0.45)
    // and Local at RH (direction -1, boarding timer = 1s ready to enter SEG_PLR_RH opposing!)
    state = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [expressId]: {
          ...state.trainsets[expressId],
          status: 'running',
          currentSegmentIndex: plrRhIdx,
          direction: 1,
          segmentProgress: 0.45,
          lastStationId: 'PLR',
          fuelLiters: 2500,
        },
        [localId]: {
          ...state.trainsets[localId],
          status: 'boarding',
          currentSegmentIndex: plrRhIdx,
          direction: -1,
          segmentProgress: 0,
          timerSimSec: 1,
          lastStationId: 'RH',
          fuelLiters: 2500,
        },
      },
    };

    // Single-track Persilangan: Local MUST hold in waiting_signal ('crossing') at RH side platform!
    state = tickSimulation(state, 10, 1_700_000_010_000, false).state;
    expect(state.trainsets[localId].status).toBe('waiting_signal');
    expect(state.trainsets[localId].signalHoldReason).toBe('crossing');
    expect(state.trainsets[localId].signalBlockedByTrain).toBe('KA Ekspres Argo');

    // Once Express finishes SEG_PLR_RH and reaches RH, Local gets green signal and departs!
    for (let i = 0; i < 40; i++) {
      state = tickSimulation(state, 60, 1_700_000_020_000 + i * 1000, false).state;
      if (state.trainsets[localId].status === 'running') break;
    }
    expect(state.trainsets[localId].status).toBe('running');
    expect(state.trainsets[localId].signalHoldReason).toBeUndefined();

    // 3. Penyusulan (Overtake): Express approaching PLR (plrRhIdx - 1, p=0.75) behind Local ready to depart PLR onto SEG_PLR_RH (same direction!)
    state = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [expressId]: {
          ...state.trainsets[expressId],
          status: 'running',
          currentSegmentIndex: plrRhIdx - 1,
          direction: 1,
          segmentProgress: 0.75,
          lastStationId: 'SUT',
          fuelLiters: 2500,
        },
        [localId]: {
          ...state.trainsets[localId],
          status: 'boarding',
          currentSegmentIndex: plrRhIdx,
          direction: 1,
          segmentProgress: 0,
          timerSimSec: 1,
          lastStationId: 'PLR',
          fuelLiters: 2500,
        },
      },
    };
    state = tickSimulation(state, 10, 1_700_000_100_000, false).state;
    expect(state.trainsets[localId].status).toBe('waiting_signal');
    expect(state.trainsets[localId].signalHoldReason).toBe('overtake');
    expect(state.trainsets[localId].signalBlockedByTrain).toBe('KA Ekspres Argo');

    // 4. Double-Track Free Passing: upgrading SEG_PLR_RH to Double Track lets opposing trains run simultaneously!
    state = {
      ...state,
      segments: {
        ...state.segments,
        SEG_PLR_RH: { ...state.segments['SEG_PLR_RH'], isDoubleTrack: true },
      },
      trainsets: {
        ...state.trainsets,
        [expressId]: {
          ...state.trainsets[expressId],
          status: 'running',
          currentSegmentIndex: plrRhIdx,
          direction: 1,
          segmentProgress: 0.45,
          lastStationId: 'PLR',
        },
        [localId]: {
          ...state.trainsets[localId],
          status: 'boarding',
          currentSegmentIndex: plrRhIdx,
          direction: -1,
          segmentProgress: 0,
          timerSimSec: 1,
          lastStationId: 'RH',
        },
      },
    };
    state = tickSimulation(state, 10, 1_700_000_200_000, false).state;
    expect(state.trainsets[localId].status).toBe('running');
  });

  it('tracks reputation positive/negative factors, dynamic crossing/overtake dwell, auto staff scaling, service labels, and mountain/duration wear', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 2026);
    state = cheatAddCashAction(state, 200_000_000_000);
    state = buyFuelAction(state, 30_000);

    // 1. Automatic crew quota scaling when buying multiple trainsets
    for (let i = 0; i < 6; i++) {
      state = buyTrainsetAction(state, {
        name: `Trainset ${i + 1}`,
        livery: 'modern',
        locoSpecId: 'CC206',
        carriageSpecIds: ['K1_EXEC', 'M1_DINING', 'P_POWER'],
      });
    }
    const synced = syncStaffQuotaToNeeds(state);
    expect(state.staff.masinis).toBeGreaterThanOrEqual(12);
    expect(state.staff.kondektur).toBeGreaterThanOrEqual(12);
    expect(state.staff.teknisi).toBeGreaterThanOrEqual(synced.teknisi);

    // 2. Authentic "Nama Layanan (Nomor Urut)" formatting
    state = createRouteAction(state, {
      name: 'KA Parahyangan',
      fromId: 'PWK',
      toId: 'PDL',
      fares: getRecommendedFares(56),
    });
    state = createRouteAction(state, {
      name: 'KA Lokal Plered',
      fromId: 'PWK',
      toId: 'PDL',
      fares: getRecommendedFares(56),
    });
    const [rExpId, rLocId] = Object.keys(state.routes);
    state = updateRouteScheduleAction(
      state,
      rExpId,
      { firstDepartureMin: 395, returnDepartureMin: 460, tripsPerDay: 2, headwayMin: 240, configured: true },
      ['PWK', 'PDL']
    );
    state = updateRouteScheduleAction(
      state,
      rLocId,
      { firstDepartureMin: 360, returnDepartureMin: 405, tripsPerDay: 2, headwayMin: 240, configured: true },
      ['PWK', 'PLR', 'PDL']
    );

    const tsIds = Object.keys(state.trainsets);
    state = assignTrainsetToRouteAction(state, tsIds[0], rExpId, 'origin');
    expect(formatTrainServiceLabel(state, state.trainsets[tsIds[0]])).toBe('KA Parahyangan (01)');

    // 3. Dynamic station dwell time extends (+6m Silang) when a single-track crossing occurs on an adjacent segment
    const auditLoc = evaluateRouteGapeka(state, state.routes[rLocId]);
    expect(auditLoc.singleTrackCrossings).toBeGreaterThan(0);
    const crossingSegId = auditLoc.crossings.find((c) => c.isSingleTrack)?.segmentId;
    expect(crossingSegId).toBeDefined();
    const crossingSeg = state.segments[crossingSegId!];
    const dwellInfo = getScheduledStationDwellInfo(state, state.routes[rLocId], crossingSeg.fromId, auditLoc);
    expect(dwellInfo.crossingExtraMin).toBe(6);
    expect(dwellInfo.totalMin).toBeGreaterThan(dwellInfo.baseMin);
    expect(dwellInfo.reason).toContain('Silang');

    // 4. Reputation scorecard & action event logging (Double Track upgrade boosts reputation & logs event)
    const beforeRep = state.reputation;
    state = upgradeSegmentDoubleTrackAction(state, 'SEG_PLR_RH');
    expect(state.reputation).toBeGreaterThan(beforeRep);
    expect((state.reputationLog ?? []).length).toBeGreaterThan(0);
    const scorecard = evaluateReputationFactors(state);
    expect(scorecard.factors.some((f) => f.impact === 'positive')).toBe(true);
    expect(scorecard.stars).toBeGreaterThan(0);

    // 5. Enhanced Maintenance Wear: steep mountain climb wears significantly faster than flat track,
    //    and activeDutyHours increases proportionally to time worked!
    state = createRouteAction(state, {
      name: 'KA Datar Pantura',
      fromId: 'JNG',
      toId: 'CKP',
      fares: getRecommendedFares(75),
    });
    const rFlatId = Object.keys(state.routes)[2];
    state = assignTrainsetToRouteAction(state, tsIds[1], rFlatId, 'origin');
    const mountainTrainId = tsIds[0];
    const flatTrainId = tsIds[1];

    // Put both trains actively running with identical 100% condition and 0 duty hours
    state = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [mountainTrainId]: {
          ...state.trainsets[mountainTrainId],
          status: 'running',
          currentSegmentIndex: 0,
          segmentProgress: 0.1,
          condition: 100,
          activeDutyHours: 0,
          fuelLiters: 3000,
        },
        [flatTrainId]: {
          ...state.trainsets[flatTrainId],
          status: 'running',
          currentSegmentIndex: 0,
          segmentProgress: 0.1,
          condition: 100,
          activeDutyHours: 0,
          fuelLiters: 3000,
        },
      },
    };
    expect(state.segments[state.routes[rExpId].segmentIds[0]].grade).toBe('mountain');
    expect(state.segments[state.routes[rFlatId].segmentIds[0]].grade).toBe('flat');

    // Advance 30 sim minutes of active operation
    for (let i = 0; i < 30; i++) {
      state = tickSimulation(state, 60, 1_700_000_500_000 + i * 1000, false).state;
    }
    const mTrain = state.trainsets[mountainTrainId];
    const fTrain = state.trainsets[flatTrainId];
    expect(mTrain.activeDutyHours ?? 0).toBeCloseTo(0.5, 1);
    expect(fTrain.activeDutyHours ?? 0).toBeCloseTo(0.5, 1);
    // Under the 3-tier maintenance model, trains do NOT decay condition daily,
    // while steep mountain climbs accumulate effective maintenance km 1.25x faster than actual distance!
    expect(mTrain.condition).toBe(100);
    expect(fTrain.condition).toBe(100);
    const mEffRatio = (mTrain.maintenance?.periodicEffectiveKm ?? 0) / Math.max(0.01, mTrain.totalKm);
    const fEffRatio = (fTrain.maintenance?.periodicEffectiveKm ?? 0) / Math.max(0.01, fTrain.totalKm);
    expect(mEffRatio).toBeGreaterThan(fEffRatio);
    expect(mEffRatio).toBeCloseTo(1.25, 1);
    expect(fEffRatio).toBeCloseTo(1.0, 1);

    // Inter-City Corridor Bundle lookup works cleanly on small-station segments
    const ckpCnBundle = getCorridorBundleForSegment(state, 'SEG_PGB_CRA');
    expect(ckpCnBundle?.fromCityId).toBe('CKP');
    expect(ckpCnBundle?.toCityId).toBe('CN');
  });

  it('supports Multi-Route Idle Rotation (1 physical trainset serving non-overlapping routes at a shared station)', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 3030);
    state = buyFuelAction(state, 30_000);

    // Primary Route: KA Malam Priangan (GMR -> BD, outbound 20:00..22:15, return 15:00+1..17:15+1 -> idle in BD 22:15..15:00!)
    state = createRouteAction(state, {
      name: 'KA Malam Priangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    // Secondary Compatible Route: KA Siang Bandung Raya (BD -> CCL, outbound 07:00..07:35, return 08:30..09:05 -> shares BD, zero overlap!)
    state = createRouteAction(state, {
      name: 'KA Siang Bandung Raya',
      fromId: 'BD',
      toId: 'CCL',
      fares: getRecommendedFares(27),
    });
    // Conflicting Route: shares BD, but runs 20:30..21:05 (overlaps KA Malam Priangan!)
    state = createRouteAction(state, {
      name: 'KA Bentrok Malam',
      fromId: 'BD',
      toId: 'CCL',
      fares: getRecommendedFares(27),
    });
    // Disconnected Route: PWK -> PDL (does not share endpoint with GMR/BD!)
    state = createRouteAction(state, {
      name: 'KA Terpisah Purwakarta',
      fromId: 'PWK',
      toId: 'PDL',
      fares: getRecommendedFares(56),
    });

    const [rPrimaryId, rIdleId, rConflictId, rDisconnectedId] = Object.keys(state.routes);
    state = updateRouteScheduleAction(
      state,
      rPrimaryId,
      { firstDepartureMin: 1200, returnDepartureMin: 2340, tripsPerDay: 1, headwayMin: 1440, configured: true },
      ['GMR', 'BD']
    );
    state = updateRouteScheduleAction(
      state,
      rIdleId,
      { firstDepartureMin: 420, returnDepartureMin: 510, tripsPerDay: 1, headwayMin: 720, configured: true },
      ['BD', 'CCL']
    );
    state = updateRouteScheduleAction(
      state,
      rConflictId,
      { firstDepartureMin: 1230, returnDepartureMin: 1300, tripsPerDay: 1, headwayMin: 720, configured: true },
      ['BD', 'CCL']
    );
    state = updateRouteScheduleAction(
      state,
      rDisconnectedId,
      { firstDepartureMin: 420, returnDepartureMin: 540, tripsPerDay: 1, headwayMin: 720, configured: true },
      ['PWK', 'PDL']
    );

    state = buyTrainsetAction(state, {
      name: 'Trainset Rotasi 01',
      livery: 'stainless',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'K1_EXEC', 'P_POWER'],
    });
    const tsId = Object.keys(state.trainsets)[0];
    state = assignTrainsetToRouteAction(state, tsId, rPrimaryId, 'origin');

    // 1. Overlapping schedule MUST be rejected (while offering +1 idle frequency adaptation!)
    const conflictCheck = evaluateTrainMultiRouteAssignment(state, tsId, rConflictId);
    expect(conflictCheck.compatible).toBe(false);
    expect(conflictCheck.reason.toLowerCase()).toContain('bentrok');
    expect(conflictCheck.canAdaptFrequency).toBe(true);

    // 2. Non-connected route (no shared endpoint) MUST be rejected
    const discCheck = evaluateTrainMultiRouteAssignment(state, tsId, rDisconnectedId);
    expect(discCheck.compatible).toBe(false);
    expect(discCheck.reason).toContain('stasiun ujung');

    // 3. Compatible daytime idle route sharing BD MUST succeed & appear in idle rotation recommendations!
    const idleRecs = getIdleRotationRecommendations(state);
    expect(idleRecs.matches.some((m) => m.trainsetId === tsId && m.candidateRouteId === rIdleId)).toBe(true);
    expect(idleRecs.idleTrainHints.some((h) => h.trainsetId === tsId && h.idleHoursPerDay >= 10)).toBe(true);

    const okCheck = evaluateTrainMultiRouteAssignment(state, tsId, rIdleId);
    expect(okCheck.compatible).toBe(true);
    expect(okCheck.sharedStationId).toBe('BD');

    state = addRouteToTrainsetRosterAction(state, tsId, rIdleId);
    expect(getTrainAssignedRouteIds(state.trainsets[tsId])).toEqual([rPrimaryId, rIdleId]);

    // 4. Simulate arriving at BD on rPrimaryId at 06:00 WIB -> trainset automatically rotates onto rIdleId (departs BD 07:00, sooner than 15:00 primary return)!
    const primaryRoute = state.routes[rPrimaryId];
    state = {
      ...state,
      simTimeSec: 6 * 3600, // 06:00 WIB
      trainsets: {
        ...state.trainsets,
        [tsId]: {
          ...state.trainsets[tsId],
          routeId: rPrimaryId,
          status: 'running',
          direction: 1,
          currentSegmentIndex: primaryRoute.segmentIds.length - 1,
          segmentProgress: 0.99,
          fuelLiters: 3000,
        },
      },
    };
    state = tickSimulation(state, 60, 1_700_000_060_000, false).state;
    // Train arrived at BD and AUTOMATICALLY rotated onto KA Siang Bandung Raya (rIdleId)!
    expect(state.trainsets[tsId].routeId).toBe(rIdleId);
    expect(state.trainsets[tsId].lastStationId).toBe('BD');
    expect(formatTrainServiceLabel(state, state.trainsets[tsId])).toBe('KA Siang Bandung Raya (01)');

    // 5. Removing secondary route cleanly restores single-route roster
    state = removeRouteFromTrainsetRosterAction(state, tsId, rIdleId);
    expect(getTrainAssignedRouteIds(state.trainsets[tsId])).toEqual([rPrimaryId]);
    expect(state.trainsets[tsId].routeId).toBe(rPrimaryId);
  });

  it('supports +1 Idle Frequency Adaptation, standard VIA Timetable Board, auto-rebalance on frequency increase, multiple-choice slots, and scheduled Auto/Manual transitions', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 4040);
    state = buyFuelAction(state, 40_000);

    // 1. Setup Primary Night Route (GMR -> BD, idle at BD 22:15..15:00) & Occupied Conflicting Route (BD -> CCL, 20:30)
    state = createRouteAction(state, {
      name: 'KA Malam Parahyangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    state = createRouteAction(state, {
      name: 'KA Komuter Priangan',
      fromId: 'BD',
      toId: 'CCL',
      fares: getRecommendedFares(27),
    });
    const [rNightId, rLocalId] = Object.keys(state.routes);
    state = updateRouteScheduleAction(
      state,
      rNightId,
      { firstDepartureMin: 1200, returnDepartureMin: 2340, tripsPerDay: 1, headwayMin: 1440, configured: true },
      ['GMR', 'BD']
    );
    state = updateRouteScheduleAction(
      state,
      rLocalId,
      { firstDepartureMin: 1230, returnDepartureMin: 1300, tripsPerDay: 1, headwayMin: 720, configured: true },
      ['BD', 'CCL']
    );

    state = { ...state, cash: 80_000_000_000 };
    state = buyTrainsetAction(state, {
      name: 'Trainset Malam 01',
      livery: 'stainless',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'K1_LUXURY', 'M1_DINING', 'P_POWER'],
    });
    state = buyTrainsetAction(state, {
      name: 'Trainset Lokal 02',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
    });
    state = buyTrainsetAction(state, {
      name: 'Trainset Cadangan 03',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    const [tsNightId, tsLocalId, tsExtraId] = Object.keys(state.trainsets);
    state = assignTrainsetToRouteAction(state, tsNightId, rNightId, 'origin');
    state = assignTrainsetToRouteAction(state, tsLocalId, rLocalId, 'origin');

    // Adapt occupied conflicting route rLocalId for tsNightId -> adds +1 PP extraIdleSlots & rosters tsNightId!
    const beforeBlocks = computeScheduleBlocks(state.routes[rLocalId]).length;
    const evalConflict = evaluateTrainMultiRouteAssignment(state, tsNightId, rLocalId);
    expect(evalConflict.compatible).toBe(false);
    expect(evalConflict.canAdaptFrequency).toBe(true);
    expect(evalConflict.suggestedOutboundStartMin).toBeDefined();

    state = adaptRouteForIdleTrainAction(state, tsNightId, rLocalId);
    const afterBlocks = computeScheduleBlocks(state.routes[rLocalId]);
    expect(afterBlocks.length).toBe(beforeBlocks + 1);
    expect((state.routes[rLocalId].schedule.extraIdleSlots ?? []).length).toBe(1);
    expect(getTrainAssignedRouteIds(state.trainsets[tsNightId])).toContain(rLocalId);

    // 2. Standard Railway Timetable Board: No. KA Ganjil/Genap, Corridor Label, VIA landmarks, and +FREK IDLE flag
    const corridorInfo = getRouteCorridorViaInfo(state, state.routes[rNightId], 1);
    expect(corridorInfo.originName).toContain('Gambir');
    expect(corridorInfo.destName).toContain('Bandung');
    expect(corridorInfo.corridorLabel.length).toBeGreaterThan(3);
    expect(corridorInfo.viaSummary).toContain('via ');

    const board = computeNetworkTimetableBoard(state);
    // Sequential creation-order train numbering (KA 1, KA 2, KA 3...) — zero hallucinated 100-series numbers!
    expect(board.dailyScheduleRows.some((r) => r.trainNumberLabel === 'KA 1')).toBe(true);
    expect(board.dailyScheduleRows.some((r) => r.trainNumberLabel === 'KA 2')).toBe(true);
    expect(board.dailyScheduleRows.every((r) => !/^KA \d{3,}$/.test(r.trainNumberLabel))).toBe(true);
    expect(formatTrainCodeLabel(state, state.trainsets[tsNightId])).toBe('KA 01');
    expect(formatTrainCodeLabel(state, state.trainsets[tsLocalId])).toBe('KA 02');
    expect(formatTrainCodeLabel(state, state.trainsets[tsExtraId])).toBe('KA 03');
    expect(board.dailyScheduleRows.some((r) => r.isExtraIdleFreq && r.routeId === rLocalId)).toBe(true);
    expect(board.dailyScheduleRows.some((r) => r.viaSummary.includes('via '))).toBe(true);
    expect(board.dailyScheduleRows.some((r) => r.assignedTrainsets.length > 0)).toBe(true);

    // 3. Multiple-Choice Available Time Slots + Auto-Rebalance Existing Trainsets when Frequency Increases!
    // Assign tsExtraId also to rNightId (currently 1x PP with 2 trainsets assigned!)
    state = assignTrainsetToRouteAction(state, tsExtraId, rNightId, undefined, 'manual');
    const slotsBefore = getRouteDepartureTimeSlots(state, rNightId);
    expect(slotsBefore.length).toBe(2); // 1 outbound + 1 return
    expect(slotsBefore.filter((s) => s.occupiedByTrainNames.length > 0).length).toBe(2);

    // Increase rNightId frequency from 1x PP -> 3x PP: existing trainsets auto-rebalance across distinct time slots!
    state = updateRouteScheduleAction(state, rNightId, {
      firstDepartureMin: 360,
      returnDepartureMin: 540,
      tripsPerDay: 3,
      headwayMin: 240,
      configured: true,
    });
    const slotsAfter = getRouteDepartureTimeSlots(state, rNightId);
    expect(slotsAfter.length).toBe(6); // 3 outbound + 3 return
    expect(state.trainsets[tsNightId].assignedSlotId).toBeDefined();
    expect(state.trainsets[tsExtraId].assignedSlotId).toBeDefined();
    expect(state.trainsets[tsNightId].assignedSlotId).not.toBe(state.trainsets[tsExtraId].assignedSlotId);

    // 4a. No-Teleport Realism Guarantee: train running GMR -> BD scheduled for a slot departing GMR MUST NOT teleport at BD!
    const nightRoute = state.routes[rNightId];
    state = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [tsExtraId]: {
          ...state.trainsets[tsExtraId],
          routeId: rNightId,
          status: 'running',
          direction: 1,
          currentSegmentIndex: nightRoute.segmentIds.length - 1,
          segmentProgress: 0.99,
          lastStationId: nightRoute.stationIds[nightRoute.stationIds.length - 2],
          fuelLiters: 2500,
          pendingTransition: null,
        },
      },
    };
    const gmrOutSlot = getRouteDepartureTimeSlots(state, rNightId, tsExtraId).find((s) => s.direction === 1)!;
    state = assignTrainsetToRouteAction(
      state,
      tsExtraId,
      rNightId,
      {
        slotId: gmrOutSlot.slotId,
        direction: gmrOutSlot.direction,
        tripNo: gmrOutSlot.tripNo,
        departureMin: gmrOutSlot.departureMin,
      },
      'auto'
    );
    expect(state.trainsets[tsExtraId].pendingTransition?.targetStationId).toBe('GMR');
    // Arriving at BD MUST NOT teleport it to GMR: pendingTransition stays pending until it physically reaches GMR!
    state = tickSimulation(state, 60, 1_700_000_060_000, false).state;
    expect(state.trainsets[tsExtraId].lastStationId).toBe('BD');
    expect(state.trainsets[tsExtraId].pendingTransition?.targetStationId).toBe('GMR');

    // 4b. Scheduled Automatic Reassignment: active train running toward BD switches cleanly to rLocalId upon physically reaching BD!
    state = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [tsExtraId]: {
          ...state.trainsets[tsExtraId],
          routeId: rNightId,
          status: 'running',
          direction: 1,
          currentSegmentIndex: nightRoute.segmentIds.length - 1,
          segmentProgress: 0.99,
          lastStationId: nightRoute.stationIds[nightRoute.stationIds.length - 2],
          fuelLiters: 2500,
          pendingTransition: null,
        },
      },
    };
    const localOutSlot = getRouteDepartureTimeSlots(state, rLocalId, tsExtraId).find((s) => s.direction === 1)!;
    // Schedule reassignment in 'auto' mode -> MUST NOT teleport immediately; queues pendingTransition targeting BD!
    state = assignTrainsetToRouteAction(
      state,
      tsExtraId,
      rLocalId,
      {
        slotId: localOutSlot.slotId,
        direction: localOutSlot.direction,
        tripNo: localOutSlot.tripNo,
        departureMin: localOutSlot.departureMin,
      },
      'auto'
    );
    expect(state.trainsets[tsExtraId].routeId).toBe(rNightId);
    expect(state.trainsets[tsExtraId].pendingTransition?.kind).toBe('reassign');
    expect(state.trainsets[tsExtraId].pendingTransition?.targetStationId).toBe('BD');

    // Advance 60s -> train arrives at BD and AUTOMATICALLY stops & transitions onto rLocalId departing from BD!
    state = tickSimulation(state, 60, 1_700_000_120_000, false).state;
    expect(state.trainsets[tsExtraId].pendingTransition).toBeNull();
    expect(state.trainsets[tsExtraId].routeId).toBe(rLocalId);
    expect(state.trainsets[tsExtraId].lastStationId).toBe('BD');
    expect(state.trainsets[tsExtraId].direction).toBe(1);

    // 5. Scheduled Automatic & Manual-Station Maintenance Transition (plus cancel)
    state = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [tsLocalId]: {
          ...state.trainsets[tsLocalId],
          status: 'running',
          segmentProgress: 0.4,
          condition: 55,
          pendingTransition: null,
        },
      },
    };
    // Manual mode with specific stop station queues maintenance at that station without mid-track teleport!
    const localRoute = state.routes[rLocalId];
    const manualStop = localRoute.stationIds[localRoute.stationIds.length - 1];
    state = sendToMaintenanceAction(state, tsLocalId, 'manual', manualStop);
    expect(state.trainsets[tsLocalId].status).toBe('running');
    expect(state.trainsets[tsLocalId].pendingTransition?.kind).toBe('maintenance');
    expect(state.trainsets[tsLocalId].pendingTransition?.targetStationId).toBe(manualStop);

    // Cancel clears the queued maintenance transition
    state = cancelPendingTransitionAction(state, tsLocalId);
    expect(state.trainsets[tsLocalId].pendingTransition).toBeNull();

    // Re-queue and execute at station -> enters depot maintenance cleanly
    state = sendToMaintenanceAction(state, tsLocalId, 'auto');
    state = executePendingTransitionNowAction(state, tsLocalId);
    expect(state.trainsets[tsLocalId].status).toBe('maintenance');
    expect(state.trainsets[tsLocalId].pendingTransition).toBeNull();

    // 6. Strict GAPEKA Clock Sync & Existing Save Resync (resyncFleetToGapekaScheduleAction)
    // Create a deliberately conflicting route schedule + out-of-sync trainset running at 14:00 when its slot is 06:00!
    state = {
      ...state,
      simTimeSec: 7 * 3600, // 07:00 WIB
      gapekaSyncedVersion: undefined,
      routes: {
        ...state.routes,
        [rNightId]: {
          ...state.routes[rNightId],
          schedule: {
            firstDepartureMin: 360,
            returnDepartureMin: 370, // invalid turnaround violation (<20m)
            tripsPerDay: 5,
            headwayMin: 60, // severe headway overlap
            configured: true,
          },
        },
      },
      trainsets: {
        ...state.trainsets,
        [tsNightId]: {
          ...state.trainsets[tsNightId],
          routeId: rNightId,
          status: 'running',
          delayMin: 45,
        },
        [tsExtraId]: {
          ...state.trainsets[tsExtraId],
          routeId: rNightId,
          status: 'running',
          delayMin: 30,
        },
      },
    };
    state = resyncFleetToGapekaScheduleAction(state);
    expect(state.gapekaSyncedVersion).toBe(2);
    const syncedAudit = evaluateRouteGapeka(state, state.routes[rNightId]);
    expect(syncedAudit.hasTurnaroundViolation).toBe(false);
    expect(syncedAudit.hasHeadwayOverlap).toBe(false);
    expect(state.trainsets[tsNightId].delayMin).toBe(0);
    expect(state.trainsets[tsExtraId].delayMin).toBe(0);
    expect(state.trainsets[tsNightId].assignedSlotId).not.toBe(state.trainsets[tsExtraId].assignedSlotId);

    // Deploying a parked trainset onto a future departure slot (>15m ahead) waits at station in 'waiting_schedule'!
    state = buyTrainsetAction(state, {
      name: 'Trainset Tepat Waktu',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    const tsStrictId = Object.keys(state.trainsets).find(
      (id) => state.trainsets[id].name === 'Trainset Tepat Waktu'
    )!;
    const futureSlot = getRouteDepartureTimeSlots(state, rNightId, tsStrictId).find((s) => {
      const w = (((s.departureMin % 1440) + 1440) % 1440) - 420;
      const cyc = w < -10 ? w + 1440 : w;
      return cyc > 60;
    })!;
    expect(futureSlot).toBeDefined();
    state = assignTrainsetToRouteAction(
      state,
      tsStrictId,
      rNightId,
      {
        slotId: futureSlot.slotId,
        direction: futureSlot.direction,
        tripNo: futureSlot.tripNo,
        departureMin: futureSlot.departureMin,
      },
      'auto'
    );
    expect(state.trainsets[tsStrictId].status).toBe('waiting_schedule');
    expect(state.trainsets[tsStrictId].timerSimSec).toBeGreaterThan(3600);

    // 7. Corridor Passenger Supply & Demand across ALL traversed stations (evaluateCorridorSupplyDemand)
    let sdState = createNewGame(TEST_COMPANY, 1_700_000_000_000, 5050);
    const gmrBdPath = findShortestUnlockedPath(sdState, 'GMR', 'BD')!;
    const effBefore = evaluateCandidateRouteEfficiency(sdState, gmrBdPath);
    const sdBefore = effBefore.supplyDemand;
    expect(sdBefore.stationBreakdown.length).toBe(gmrBdPath.stationIds.length);
    expect(sdBefore.dailyDemandPax).toBeGreaterThan(1000);
    expect(
      sdBefore.dailyDemandByClass.economy +
        sdBefore.dailyDemandByClass.executive +
        sdBefore.dailyDemandByClass.luxury
    ).toBe(sdBefore.dailyDemandPax);
    expect(sdBefore.existingDailySupplyPax).toBe(0);
    expect(sdBefore.unmetDailyDemandPax).toBe(sdBefore.dailyDemandPax);
    expect(sdBefore.demandStatus).toBe('deficit');

    // Add an active route & trainset serving GMR <-> BD -> existing seat supply increases & unmet demand drops!
    sdState = createRouteAction(sdState, {
      name: 'KA Uji Suplai',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    sdState = buyTrainsetAction(sdState, {
      name: 'Trainset Suplai 01',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'K1_EXEC', 'P_POWER'],
    });
    const sdRouteId = Object.keys(sdState.routes)[0];
    const sdTrainId = Object.keys(sdState.trainsets)[0];
    sdState = assignTrainsetToRouteAction(sdState, sdTrainId, sdRouteId, 'origin', 'manual');

    const sdAfter = evaluateCorridorSupplyDemand(sdState, gmrBdPath.stationIds);
    expect(sdAfter.existingDailySupplyPax).toBeGreaterThan(0);
    expect(sdAfter.existingSupplyByClass.economy).toBeGreaterThan(0);
    expect(sdAfter.existingSupplyByClass.executive).toBeGreaterThan(0);
    expect(sdAfter.unmetDailyDemandPax).toBeLessThan(sdBefore.unmetDailyDemandPax);
    expect(sdAfter.supplyCoveragePct).toBeGreaterThan(0);
  });

  it('computes station departure board statuses (ontime, delay, canceled) and live-window ordering', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 6060);
    state = createRouteAction(state, {
      name: 'Argo Parahyangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    const routeId = Object.keys(state.routes)[0];
    state = updateRouteScheduleAction(state, routeId, {
      firstDepartureMin: 360, // 06:00
      returnDepartureMin: 570, // 09:30
      tripsPerDay: 2,
      headwayMin: 360, // 06:00 & 12:00
      configured: true,
    });

    // 1. Without any assigned trainset, departures at GMR are CANCELED
    state.simTimeSec = 5 * 3600 + 50 * 60; // 05:50
    const unassignedBoard = computeStationTimetable(state, 'GMR');
    expect(unassignedBoard.currentDepartures.length).toBe(2);
    expect(unassignedBoard.currentDepartures[0].departureHHMM).toBe('06:00');
    expect(unassignedBoard.currentDepartures[0].scheduleStatus).toBe('canceled');
    expect(unassignedBoard.currentDepartures[0].statusReason).toBe('Tanpa rangkaian');

    // 2. Assign an operational trainset to out_1 -> ON TIME
    state = buyTrainsetAction(state, {
      name: 'Rangkaian Argo',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    const trainId = Object.keys(state.trainsets)[0];
    state = buyFuelAction(state, 10_000);
    state = assignTrainsetToRouteAction(
      state,
      trainId,
      routeId,
      { slotId: 'out_1', direction: 1, tripNo: 1, departureMin: 360 },
      'manual',
      undefined,
      true
    );

    const ontimeBoard = computeStationTimetable(state, 'GMR');
    expect(ontimeBoard.currentDepartures[0].scheduleStatus).toBe('ontime');
    expect(ontimeBoard.currentDepartures[0].delayMin).toBe(0);
    expect(ontimeBoard.currentDepartures[0].destName).toBe(state.stations['BD'].name);

    // 3. Signal hold / accumulated delay -> DELAY with shifted estimated departure
    state.trainsets[trainId].status = 'waiting_signal';
    state.trainsets[trainId].signalHoldReason = 'crossing';
    state.trainsets[trainId].delayMin = 14;
    const delayedBoard = computeStationTimetable(state, 'GMR');
    expect(delayedBoard.currentDepartures[0].scheduleStatus).toBe('delay');
    expect(delayedBoard.currentDepartures[0].delayMin).toBe(14);
    expect(delayedBoard.currentDepartures[0].estimatedDepartureHHMM).toBe('06:14');

    // 4. Breakdown or prolonged waiting_fuel (>= 60m) -> CANCELED
    state.trainsets[trainId].status = 'breakdown';
    const brokenBoard = computeStationTimetable(state, 'GMR');
    expect(brokenBoard.currentDepartures[0].scheduleStatus).toBe('canceled');
    expect(brokenBoard.currentDepartures[0].statusReason).toBe('Gangguan sarana');

    state.trainsets[trainId].status = 'waiting_fuel';
    state.trainsets[trainId].delayMin = 25;
    expect(computeStationTimetable(state, 'GMR').currentDepartures[0].scheduleStatus).toBe('delay');
    state.trainsets[trainId].delayMin = 65;
    expect(computeStationTimetable(state, 'GMR').currentDepartures[0].scheduleStatus).toBe('canceled');

    // 5. Live-window ordering: at 09:00, 12:00 departure comes before next-day 06:00 departure
    state.trainsets[trainId].status = 'waiting_schedule';
    state.trainsets[trainId].delayMin = 0;
    state.trainsets[trainId].lastStationId = 'BD';
    state.simTimeSec = 9 * 3600; // 09:00
    const midDayBoard = computeStationTimetable(state, 'GMR');
    expect(midDayBoard.currentDepartures[0].departureHHMM).toBe('12:00');
    expect(midDayBoard.currentDepartures[1].departureHHMM).toBe('06:00');
    // Full station schedule includes BOTH outbound departures & return arrivals
    expect(midDayBoard.scheduledEvents.length).toBe(4);
  });

  it('prevents trainset ID collisions on disband+rebuy and preserves primary route roster on slot switches', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 7070);
    state = cheatAddCashAction(state, 50_000_000_000);
    state = buyTrainsetAction(state, {
      name: 'Narayana Express 01',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    state = buyTrainsetAction(state, {
      name: 'Trainset Cadangan',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    const [firstId, secondId] = Object.keys(state.trainsets);
    // Disband first train, then buy new train -> MUST NOT overwrite secondId!
    state = disbandTrainsetToInventoryAction(state, firstId);
    state = buyTrainsetAction(state, {
      name: 'Narayana Express Baru',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    expect(Object.keys(state.trainsets)).toHaveLength(2);
    expect(state.trainsets[secondId]).toBeDefined();

    // Create primary route + secondary route & assign multi-route roster
    state = createRouteAction(state, {
      name: 'Narayana Express',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    state = createRouteAction(state, {
      name: 'Lokal Purwakarta',
      fromId: 'GMR',
      toId: 'PWK',
      fares: getRecommendedFares(104),
    });
    const [primaryRouteId, secondaryRouteId] = Object.keys(state.routes);
    const activeTrainId = Object.keys(state.trainsets).find((id) => id !== secondId)!;
    state = assignTrainsetToRouteAction(state, activeTrainId, primaryRouteId, 'origin', 'manual', undefined, true);
    state.trainsets[activeTrainId].assignedRouteIds = [primaryRouteId, secondaryRouteId];

    // Switching departure slot on one of the rostered routes MUST keep both routes in assignedRouteIds!
    state = assignTrainsetToRouteAction(
      state,
      activeTrainId,
      secondaryRouteId,
      { slotId: 'out_1', direction: 1, tripNo: 1, departureMin: 600 },
      'manual',
      undefined,
      true
    );
    expect(getTrainAssignedRouteIds(state.trainsets[activeTrainId])).toEqual([
      primaryRouteId,
      secondaryRouteId,
    ]);

    // Detaching carriages until invalid clears both routeId and assignedRouteIds consistently
    while (state.trainsets[activeTrainId].carriageSpecIds.length > 0) {
      state = detachCarriageFromTrainsetAction(state, activeTrainId, 0);
    }
    expect(state.trainsets[activeTrainId].status).toBe('parked');
    expect(state.trainsets[activeTrainId].routeId).toBeNull();
    expect(state.trainsets[activeTrainId].assignedRouteIds).toEqual([]);
  });

  it('handles multi-day long-distance cycle (ML 15:00 <-> GMR 16:00), Return-to-Base idle guard, Slot-Pool anti-collision, and Pinned Slot mode', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 8080);
    state = cheatUnlockAllNetworkAction(state);
    state = cheatAddCashAction(state, 100_000_000_000);
    state = buyFuelAction(state, 50_000);

    // 1. Create long-distance Malang (ML) <-> Jakarta Gambir (GMR) express (~12-13h one-way)
    state = createRouteAction(state, {
      name: 'KA Gajayana Malam',
      fromId: 'ML',
      toId: 'GMR',
      fares: getRecommendedFares(890),
    });
    const longRouteId = Object.keys(state.routes)[0];
    // Express stops only ML & GMR -> ML 15:00 -> GMR ~04:00 (+1), return GMR 16:00 (+1) -> ML ~05:00 (+2)
    state = updateRouteScheduleAction(
      state,
      longRouteId,
      {
        firstDepartureMin: 15 * 60, // 15:00
        returnDepartureMin: 1440 + 16 * 60, // 16:00 (+1)
        tripsPerDay: 1,
        headwayMin: 1440,
        configured: true,
      },
      ['ML', 'GMR']
    );

    // Multi-day 48h cycle MUST require 2 trainsets for daily service!
    const longAudit = evaluateRouteGapeka(state, state.routes[longRouteId]);
    expect(longAudit.minRequiredTrainsets).toBe(2);

    // Station-bound idle windows expose long daytime layovers at both GMR and ML
    const idleWins = getRouteTerminusIdleWindows(state.routes[longRouteId], state.stations);
    const gmrWin = idleWins.find((w) => w.stationId === 'GMR')!;
    const mlWin = idleWins.find((w) => w.stationId === 'ML')!;
    expect(gmrWin.idleMin).toBeGreaterThanOrEqual(600); // ~12h idle at GMR
    expect(mlWin.idleMin).toBeGreaterThanOrEqual(480); // ~10h idle at ML

    // 2. With only 1 trainset running ML -> GMR at 15:30, imminent GMR 16:00 departure is CANCELED ('Armada kurang')
    state = buyTrainsetAction(state, {
      name: 'Gajayana 01',
      livery: 'stainless',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'K1_EXEC', 'P_POWER'],
    });
    const tsLongId = Object.keys(state.trainsets)[0];
    state.simTimeSec = 15 * 3600 + 30 * 60; // 15:30
    state = assignTrainsetToRouteAction(
      state,
      tsLongId,
      longRouteId,
      { slotId: 'out_1', direction: 1, tripNo: 1, departureMin: 15 * 60 },
      'manual',
      undefined,
      true
    );
    state.trainsets[tsLongId].status = 'running';
    state.trainsets[tsLongId].currentSegmentIndex = 0;
    state.trainsets[tsLongId].segmentProgress = 0.2;

    const gmrBoard1Train = computeStationTimetable(state, 'GMR');
    const gmr1600 = gmrBoard1Train.currentDepartures.find((d) => d.routeId === longRouteId);
    expect(gmr1600?.scheduleStatus).toBe('canceled');
    expect(gmr1600?.statusReason).toBe('Armada kurang');

    // 3. Daytime feeder GMR <-> BD (06:00–11:30) fits inside GMR's daytime idle window & passes Return-to-Base Guard!
    state = createRouteAction(state, {
      name: 'Parahyangan Siang',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    const feederRouteId = Object.keys(state.routes).find((id) => id !== longRouteId)!;
    state = updateRouteScheduleAction(
      state,
      feederRouteId,
      {
        firstDepartureMin: 6 * 60, // 06:00 GMR -> BD (~08:15)
        returnDepartureMin: 9 * 60, // 09:00 BD -> GMR (~11:15)
        tripsPerDay: 1,
        headwayMin: 720,
        configured: true,
      },
      ['GMR', 'BD']
    );

    const compat = evaluateTrainMultiRouteAssignment(state, tsLongId, feederRouteId);
    expect(compat.compatible).toBe(true);
    expect(compat.sharedStationId).toBe('GMR');

    // Add feeder to roster & arrive ON TIME at GMR (04:00) -> takes Parahyangan Siang (06:00)!
    state = addRouteToTrainsetRosterAction(state, tsLongId, feederRouteId);
    const longRoute = state.routes[longRouteId];
    state.simTimeSec = 24 * 3600 + 4 * 3600; // Day 2 04:00
    state.trainsets[tsLongId].routeId = longRouteId;
    state.trainsets[tsLongId].direction = 1;
    state.trainsets[tsLongId].currentSegmentIndex = longRoute.segmentIds.length - 1;
    state.trainsets[tsLongId].segmentProgress = 0.999;
    state.trainsets[tsLongId].status = 'running';
    const onTimeArrival = tickSimulation(state, 60, 1_700_000_060_000, false).state;
    expect(onTimeArrival.trainsets[tsLongId].routeId).toBe(feederRouteId);
    expect(onTimeArrival.trainsets[tsLongId].scheduledDepartureMin).toBe(6 * 60);

    // Arrive VERY LATE at GMR (13:30) -> Return-to-Base Guard SKIPS feeder (would miss 16:00!) and stays on Gajayana 16:00!
    state.simTimeSec = 24 * 3600 + 13 * 3600 + 30 * 60; // Day 2 13:30
    state.trainsets[tsLongId].routeId = longRouteId;
    state.trainsets[tsLongId].direction = 1;
    state.trainsets[tsLongId].currentSegmentIndex = longRoute.segmentIds.length - 1;
    state.trainsets[tsLongId].segmentProgress = 0.999;
    state.trainsets[tsLongId].status = 'running';
    const lateArrival = tickSimulation(state, 60, 1_700_000_120_000, false).state;
    expect(lateArrival.trainsets[tsLongId].routeId).toBe(longRouteId);
    expect(lateArrival.trainsets[tsLongId].scheduledDepartureMin).toBe(16 * 60);

    // 4. Custom non-uniform per-slot schedule + Slot-Pool anti-collision + Pinned Slot mode!
    state = updateRouteScheduleAction(
      state,
      feederRouteId,
      {
        firstDepartureMin: 6 * 60,
        returnDepartureMin: 9 * 60,
        tripsPerDay: 3,
        headwayMin: 240,
        configured: true,
        customTripBlocks: [
          { tripNo: 1, outboundStartMin: 6 * 60, returnStartMin: 9 * 60 },
          { tripNo: 2, outboundStartMin: 11 * 60 + 30, returnStartMin: 14 * 60 + 30 },
          { tripNo: 3, outboundStartMin: 19 * 60, returnStartMin: 22 * 60 },
        ],
      },
      ['GMR', 'BD']
    );
    const customBlocks = computeScheduleBlocks(state.routes[feederRouteId], state.stations);
    expect(customBlocks.map((b) => b.outboundStartMin)).toEqual([360, 690, 1140]);

    // Two Auto-Pool trains arriving at GMR before 06:00 MUST claim DISTINCT slots (out_1 and out_2)!
    state = buyTrainsetAction(state, {
      name: 'Pool A',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    state = buyTrainsetAction(state, {
      name: 'Pool B',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    const poolIds = Object.keys(state.trainsets).filter((id) => id !== tsLongId);
    const [poolA, poolB] = poolIds;
    state.simTimeSec = 5 * 3600 + 20 * 60; // 05:20
    // Put Pool A already waiting on out_1 (06:00) at GMR
    state = assignTrainsetToRouteAction(
      state,
      poolA,
      feederRouteId,
      { slotId: 'out_1', direction: 1, tripNo: 1, departureMin: 360 },
      'manual'
    );
    // Put Pool B finishing a return leg into GMR at 05:20 -> MUST skip claimed out_1 and claim out_2 (11:30)!
    state = assignTrainsetToRouteAction(state, poolB, feederRouteId, 'terminus', 'manual', undefined, true);
    state.trainsets[poolB].status = 'running';
    state.trainsets[poolB].direction = -1;
    state.trainsets[poolB].currentSegmentIndex = 0;
    state.trainsets[poolB].segmentProgress = 0.999;
    const afterPoolTick = tickSimulation(state, 60, 1_700_000_180_000, false).state;
    expect(afterPoolTick.trainsets[poolA].assignedSlotId).toBe('out_1');
    expect(afterPoolTick.trainsets[poolB].assignedSlotId).toBe('out_2');
    expect(afterPoolTick.trainsets[poolB].scheduledDepartureMin).toBe(690);

    // Pinned Slot mode: pin Pool B specifically to out_3 (19:00) -> arriving at GMR at 05:20 waits strictly for 19:00!
    state = setTrainsetDispatchModeAction(state, poolB, 'pinned_slot', ['out_3']);
    const afterPinnedTick = tickSimulation(state, 60, 1_700_000_240_000, false).state;
    expect(afterPinnedTick.trainsets[poolB].assignedSlotId).toBe('out_3');
    expect(afterPinnedTick.trainsets[poolB].scheduledDepartureMin).toBe(1140);
  });

  it('prevents 3 trains on the same route (Taksaka) from bunching by balancing directions, maximizing spacing, and resync-spreading', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 9090);
    state = cheatUnlockAllNetworkAction(state);
    state = cheatAddCashAction(state, 100_000_000_000);
    state = buyFuelAction(state, 50_000);

    state = createRouteAction(state, {
      name: 'KA Taksaka',
      fromId: 'GMR',
      toId: 'YK',
      fares: getRecommendedFares(512),
    });
    const taksakaId = Object.keys(state.routes)[0];
    state = updateRouteScheduleAction(
      state,
      taksakaId,
      {
        firstDepartureMin: 6 * 60, // 06:00
        returnDepartureMin: 13 * 60, // 13:00
        tripsPerDay: 3,
        headwayMin: 240, // 06:00, 10:00, 14:00 & 13:00, 17:00, 21:00
        configured: true,
      },
      ['GMR', 'CN', 'PWT', 'YK']
    );

    for (let i = 1; i <= 3; i++) {
      state = buyTrainsetAction(state, {
        name: `Taksaka ${i}`,
        livery: 'stainless',
        locoSpecId: 'CC206',
        carriageSpecIds: ['K1_EXEC', 'K1_EXEC', 'P_POWER'],
      });
    }
    const [t1, t2, t3] = Object.keys(state.trainsets);
    state = assignTrainsetToRouteAction(state, t1, taksakaId, undefined, 'manual');
    state = assignTrainsetToRouteAction(state, t2, taksakaId, undefined, 'manual');
    state = assignTrainsetToRouteAction(state, t3, taksakaId, undefined, 'manual');

    // All 3 trains MUST have DISTINCT slots and BALANCED directions (not all 3 going GMR->YK!)
    const assignedSlots = [t1, t2, t3].map((id) => state.trainsets[id].assignedSlotId);
    expect(new Set(assignedSlots).size).toBe(3);
    const dirs = [t1, t2, t3].map((id) => state.trainsets[id].direction);
    expect(dirs).toContain(1);
    expect(dirs).toContain(-1);

    // Even if all 3 trains were previously bunched onto the exact same slot (legacy save) on a 1x PP schedule,
    // resyncFleetToGapekaScheduleAction(state, taksakaId) expands frequency & spreads all 3 trains cleanly!
    state.routes[taksakaId].schedule.tripsPerDay = 1;
    for (const id of [t1, t2, t3]) {
      state.trainsets[id].assignedSlotId = 'out_1';
      state.trainsets[id].direction = 1;
      state.trainsets[id].scheduledDepartureMin = 360;
    }
    const spreadState = resyncFleetToGapekaScheduleAction(state, taksakaId);
    expect(spreadState.routes[taksakaId].schedule.tripsPerDay).toBeGreaterThanOrEqual(2);
    const spreadSlots = [t1, t2, t3].map((id) => spreadState.trainsets[id].assignedSlotId);
    expect(new Set(spreadSlots).size).toBe(3);
  });

  it('opens Cilacap branch (Maos-Cilacap) and Jakarta Kota-Bogor-Sukabumi corridors with all active stopping stations', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 919);

    // Cipari uses official code CPI while Cilacap uses official code CP (zero code clash)
    expect(state.stations['CP'].code).toBe('CPI');
    expect(state.stations['CLP'].code).toBe('CP');
    expect(state.stations['CLP'].name).toBe('Cilacap');

    // Jabodetabek starter focus: ONLY Gambir, Pasar Senen, Jatinegara, Bekasi, Cikarang open initially;
    // Lingkar Jabodetabek (JAKK, MGB, JUA, GDD, CKI, MRI, etc.) is locked until Commuter & Electrification R&D!
    for (const sid of ['GMR', 'PSE', 'JNG', 'BKS', 'CKR']) {
      expect(state.stations[sid].unlocked).toBe(true);
    }
    expect(state.stations['JAKK'].unlocked).toBe(false);
    expect(state.stations['MRI'].unlocked).toBe(false);

    // Unlock Commuter Line & Lingkar Jabodetabek expansion via real R&D action to open full Jakarta ring & KRL branches
    state = {
      ...state,
      cash: 80_000_000_000,
      research: {
        researchPoints: 500,
        lifetimeResearchPoints: 500,
        unlockedNodeIds: ['rd_infra_foundation', 'rd_interchange_operations', 'rd_catenary_engineering'],
        unlockedExpansions: ['passenger'],
        fulfilledComponents: {
          rd_jabodetabek_electrification: ['cmp_laa_1500', 'cmp_substation', 'cmp_elec_sig'],
        },
      },
    };
    state = unlockResearchNodeAction(state, 'rd_jabodetabek_electrification');
    expect(state.stations['JAKK'].unlocked).toBe(true);
    expect(state.stations['KPB'].unlocked).toBe(true);
    expect(state.stations['MRI'].unlocked).toBe(true);

    // Meet Tier 1 & Tier 2 requirements
    for (let i = 1; i <= 2; i++) {
      state = buyTrainsetAction(state, {
        name: `Armada ${i}`,
        livery: 'modern',
        locoSpecId: 'CC201',
        carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
      });
    }
    state = createRouteAction(state, {
      name: 'Relasi Awal',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    const initRouteId = Object.keys(state.routes)[0];
    state = updateRouteScheduleAction(
      state,
      initRouteId,
      getRecommendedGapekaPreset(state.routes[initRouteId].totalDistanceKm, 'balanced')
    );
    state = { ...state, cash: 20_000_000_000, totalTripsCompleted: 4, otpPercent: 88 };

    // 1. Unlock Jakarta Kota -> Manggarai -> Depok -> Bogor -> Sukabumi corridors
    state = unlockSegmentAction(state, 'SEG_MRI_TEB');
    expect(state.stations['DP'].unlocked).toBe(true);
    expect(state.stations['PSM'].unlocked).toBe(true);
    expect(state.stations['UI'].unlocked).toBe(true);

    state = unlockSegmentAction(state, 'SEG_DP_CTA');
    expect(state.stations['CTA'].unlocked).toBe(true);

    state = unlockSegmentAction(state, 'SEG_CTA_BJD');
    expect(state.stations['BOO'].unlocked).toBe(true);
    expect(state.stations['BJD'].unlocked).toBe(true);
    expect(state.stations['CLT'].unlocked).toBe(true);

    state = unlockSegmentAction(state, 'SEG_CTA_CBN');
    expect(state.stations['CBN'].unlocked).toBe(true);
    expect(state.stations['NMO'].unlocked).toBe(true);

    state = unlockSegmentAction(state, 'SEG_BOO_BOP');
    expect(state.stations['SI'].unlocked).toBe(true);
    for (const sid of ['BOP', 'BTT', 'MSG', 'CGB', 'CCR', 'PRK', 'CBD', 'KE', 'CSA', 'SI']) {
      expect(state.stations[sid].unlocked).toBe(true);
    }

    const jakkSiPath = findPathViaStation(state, 'JAKK', undefined, 'SI');
    expect(jakkSiPath).not.toBeNull();
    expect(jakkSiPath!.stationIds).toEqual([
      'JAKK', 'JAY', 'MGB', 'SW', 'JUA', 'GMR', 'GDD', 'CKI', 'MRI',
      'TEB', 'CW', 'DRN', 'PSMB', 'PSM', 'TNT', 'LNA', 'UP', 'UI', 'POC', 'DPB', 'DP',
      'CTA', 'BJD', 'CLT', 'BOO',
      'BOP', 'BTT', 'MSG', 'CGB', 'CCR', 'PRK', 'CBD', 'KE', 'CSA', 'SI',
    ]);

    state = createRouteAction(state, {
      name: 'KA Pangrango Ekspres',
      fromId: 'JAKK',
      toId: 'SI',
      fares: getRecommendedFares(jakkSiPath!.distanceKm),
    });
    const pangrangoRoute = Object.values(state.routes).find((r) => r.name === 'KA Pangrango Ekspres')!;
    expect(getRouteCorridorViaInfo(state, pangrangoRoute, 1).corridorLabel).toBe('Lintas Bogor–Sukabumi');

    // 1b. Unlock Jabodetabek expansion branches (Tanjung Priok, Tangerang, Bandara Soetta)
    state = unlockSegmentAction(state, 'SEG_KPB_AC');
    expect(state.stations['AC'].unlocked).toBe(true);
    expect(state.stations['TPK'].unlocked).toBe(true);

    state = unlockSegmentAction(state, 'SEG_DU_GRG');
    expect(state.stations['BPR'].unlocked).toBe(true);
    state = unlockSegmentAction(state, 'SEG_BPR_TTI');
    expect(state.stations['TNG'].unlocked).toBe(true);
    state = unlockSegmentAction(state, 'SEG_BPR_BST');
    expect(state.stations['BST'].unlocked).toBe(true);

    const airportPath = findPathViaStation(state, 'MRI', undefined, 'BST');
    expect(airportPath).not.toBeNull();
    expect(airportPath!.stationIds).toEqual([
      'MRI', 'SUD', 'KAT', 'THB', 'DU', 'GRG', 'PSG', 'TKO', 'BOI', 'RW', 'KDS', 'PI', 'BPR', 'BST',
    ]);

    // Verify ZERO geometric segment polyline crossings across all Jabodetabek lines (using actual waypoints!)
    const jaboSegs = Object.values(state.segments).filter((seg) => {
      const a = state.stations[seg.fromId];
      const b = state.stations[seg.toId];
      return a && b && a.lat >= -6.65 && a.lat <= -6.05 && a.lng >= 106.55 && a.lng <= 107.18 &&
        b.lat >= -6.65 && b.lat <= -6.05 && b.lng >= 106.55 && b.lng <= 107.18;
    });
    const orient = (p: [number, number], q: [number, number], r: [number, number]) =>
      (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]);
    const crosses = (a: [number, number], b: [number, number], c: [number, number], d: [number, number]) => {
      const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
      return ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0));
    };
    const segPoly = (seg: typeof jaboSegs[number]): [number, number][] => {
      const a = state.stations[seg.fromId];
      const b = state.stations[seg.toId];
      return [[a.lat, a.lng], ...(seg.waypoints ?? []), [b.lat, b.lng]];
    };
    let jaboCrossings = 0;
    for (let i = 0; i < jaboSegs.length; i++) {
      for (let j = i + 1; j < jaboSegs.length; j++) {
        const s1 = jaboSegs[i];
        const s2 = jaboSegs[j];
        if (s1.fromId === s2.fromId || s1.fromId === s2.toId || s1.toId === s2.fromId || s1.toId === s2.toId) {
          continue;
        }
        const p1 = segPoly(s1);
        const p2 = segPoly(s2);
        let hit = false;
        for (let a = 0; a < p1.length - 1 && !hit; a++) {
          for (let b = 0; b < p2.length - 1 && !hit; b++) {
            if (crosses(p1[a], p1[a + 1], p2[b], p2[b + 1])) hit = true;
          }
        }
        if (hit) jaboCrossings++;
      }
    }
    expect(jaboCrossings).toBe(0);

    // 1c. Verify flexible headway bounds (30m min up to 16h for 2x PP)
    expect(getHeadwayBoundsForTrips(2)).toEqual({ min: 30, max: 960 });
    expect(getHeadwayBoundsForTrips(3)).toEqual({ min: 30, max: 480 });
    expect(getHeadwayBoundsForTrips(6)).toEqual({ min: 30, max: 240 });
    const flexBlocks = computeScheduleBlocks(
      {
        ...pangrangoRoute,
        schedule: {
          firstDepartureMin: 360,
          returnDepartureMin: 540,
          tripsPerDay: 2,
          headwayMin: 720, // 12 hours (06:00 & 18:00)
          configured: true,
        },
      },
      state.stations
    );
    expect(flexBlocks).toHaveLength(2);
    expect(flexBlocks[1].outboundStartMin - flexBlocks[0].outboundStartMin).toBe(720);

    // 2. Unlock Maos -> Cilacap branch (after Maos is open)
    state.stations['MA'].unlocked = true;
    const clpBundle = getCorridorBundleForSegment(state, 'SEG_MA_KH');
    expect(clpBundle).not.toBeNull();
    expect(clpBundle!.fromCityId).toBe('MA');
    expect(clpBundle!.toCityId).toBe('CLP');
    expect(clpBundle!.stationIds).toEqual(['MA', 'KH', 'KKD', 'GM', 'CLP']);
    expect(clpBundle!.totalDistanceKm).toBe(21);

    state = unlockSegmentAction(state, 'SEG_MA_KH');
    for (const sid of ['MA', 'KH', 'KKD', 'GM', 'CLP']) {
      expect(state.stations[sid].unlocked).toBe(true);
    }

    const maClpPath = findPathViaStation(state, 'MA', undefined, 'CLP');
    expect(maClpPath).not.toBeNull();
    expect(maClpPath!.stationIds).toEqual(['MA', 'KH', 'KKD', 'GM', 'CLP']);

    state = createRouteAction(state, {
      name: 'KA Purwojaya',
      fromId: 'MA',
      toId: 'CLP',
      fares: getRecommendedFares(maClpPath!.distanceKm),
    });
    const cilacapRoute = Object.values(state.routes).find((r) => r.name === 'KA Purwojaya')!;
    expect(getRouteCorridorViaInfo(state, cilacapRoute, 1).corridorLabel).toBe('Lintas Cilacap');
  });

  it('auto-fits idle-duty route schedule to train idle window and keeps all station timetable slots clickable when trainset exists', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 991);
    state = cheatUnlockAllNetworkAction(state);
    state = { ...state, cash: 50_000_000_000, tutorialStep: 'done' };
    state = buyFuelAction(state, 50_000);

    // Primary long-haul route: Narayana Express (ML 15:00 -> GMR ~03:00 (+1), returns GMR 16:00 (+1) -> ML ~04:00 (+2))
    state = createRouteAction(state, {
      name: 'Narayana Express',
      fromId: 'ML',
      toId: 'GMR',
      fares: getRecommendedFares(900),
    });
    const narayanaId = Object.keys(state.routes)[0];
    state = updateRouteScheduleAction(state, narayanaId, {
      firstDepartureMin: 15 * 60, // 15:00
      returnDepartureMin: 24 * 60 + 16 * 60, // 16:00 (+1)
      tripsPerDay: 1,
      headwayMin: 1440,
      configured: true,
    });

    state = buyTrainsetAction(state, {
      name: 'Narayana Set 1',
      livery: 'stainless',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'K1_EXEC', 'P_POWER'],
    });
    const trainId = Object.keys(state.trainsets)[0];
    state = assignTrainsetToRouteAction(
      state,
      trainId,
      narayanaId,
      { slotId: 'out_1', direction: 1, tripNo: 1, departureMin: 15 * 60 },
      'manual'
    );

    // 1. Creating an idle-duty route from GMR -> PWK with idleTrainId auto-fits into Narayana's GMR idle window!
    state = createRouteAction(state, {
      name: 'KA Purwakarta Idle',
      fromId: 'GMR',
      toId: 'PWK',
      fares: getRecommendedFares(105),
      idleTrainId: trainId,
    });
    const idleRoute = Object.values(state.routes).find((r) => r.name === 'KA Purwakarta Idle')!;
    const expectedFit = computeIdleFitScheduleForTrain(
      state,
      trainId,
      'GMR',
      'PWK',
      estimateRouteOneWayMinutes(idleRoute, state.stations)
    );
    expect(expectedFit).not.toBeNull();
    expect(idleRoute.schedule.firstDepartureMin).toBe(expectedFit!.schedule.firstDepartureMin);
    expect(idleRoute.schedule.returnDepartureMin).toBe(expectedFit!.schedule.returnDepartureMin);
    expect(idleRoute.schedule.tripsPerDay).toBe(expectedFit!.schedule.tripsPerDay);
    expect(idleRoute.schedule.firstDepartureMin).toBeGreaterThanOrEqual(expectedFit!.usableStartMin);

    // The auto-fitted idle route is immediately compatible with Narayana Set 1 and saves explicit slot selection!
    const compat = evaluateTrainMultiRouteAssignment(state, trainId, idleRoute.id);
    expect(compat.compatible).toBe(true);
    state = addRouteToTrainsetRosterAction(state, trainId, idleRoute.id, ['out_1']);
    expect(state.trainsets[trainId].idleRouteSlotIds?.[idleRoute.id]).toEqual(['out_1', 'ret_1']);

    // 2. Station timetable at GMR: EVERY Narayana Express slot (even return leg ret_1 while train is on out_1,
    //    AND even if train is temporarily operating KA Purwakarta Idle!) MUST have trainsetId populated so it's clickable!
    const gmrBoardBefore = computeStationTimetable(state, 'GMR');
    const narayanaEventsBefore = gmrBoardBefore.scheduledEvents.filter((ev) => ev.routeId === narayanaId);
    expect(narayanaEventsBefore.length).toBeGreaterThanOrEqual(2);
    expect(narayanaEventsBefore.every((ev) => ev.trainsetId === trainId)).toBe(true);

    // Simulate train currently running its secondary idle route (routeId = idleRoute.id, assignedRouteIds still has narayanaId)
    state.trainsets[trainId].routeId = idleRoute.id;
    const gmrBoardDuringIdleDuty = computeStationTimetable(state, 'GMR');
    const narayanaEventsDuringIdle = gmrBoardDuringIdleDuty.scheduledEvents.filter(
      (ev) => ev.routeId === narayanaId
    );
    expect(narayanaEventsDuringIdle.length).toBeGreaterThanOrEqual(2);
    expect(narayanaEventsDuringIdle.every((ev) => ev.trainsetId === trainId)).toBe(true);
  });

  it('keeps idle windows consistent across all idle trainset archetypes (Gajayana 48h, multi-trainset 2x PP, single-trainset commuter) and exposes both origin & terminus idle routes', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 1201);
    state = cheatUnlockAllNetworkAction(state);
    state = { ...state, cash: 80_000_000_000, tutorialStep: 'done' };
    state = buyFuelAction(state, 50_000);

    // 1. Gajayana-style long-haul 2x PP / 2-trainset route (GMR <-> ML) where Trip #1 & #2 would falsely merge to ~1h50m if computed on route level!
    state = createRouteAction(state, {
      name: 'KA Gajayana',
      fromId: 'ML',
      toId: 'GMR',
      fares: getRecommendedFares(900),
    });
    const gajayanaId = Object.keys(state.routes)[0];
    state = updateRouteScheduleAction(state, gajayanaId, {
      firstDepartureMin: 18 * 60 + 15, // 18:15
      returnDepartureMin: 24 * 60 + 18 * 60 + 15, // 18:15 (+1)
      tripsPerDay: 2,
      headwayMin: 660, // 11h headway -> 2 blocks overlapping on a 24h modulo clock
      configured: true,
    });

    // 2. Short-haul single-trainset commuter route (GMR <-> BD, 2x PP)
    state = createRouteAction(state, {
      name: 'KA Parahyangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    const parahyanganId = Object.keys(state.routes).find((id) => id !== gajayanaId)!;
    state = updateRouteScheduleAction(state, parahyanganId, {
      firstDepartureMin: 6 * 60,
      returnDepartureMin: 9 * 60 + 30,
      tripsPerDay: 2,
      headwayMin: 360,
      configured: true,
    });

    // 3. Create candidate routes at BOTH origin (ML -> SGU & SGU -> ML) AND terminus (GMR -> PWK)
    state = createRouteAction(state, {
      name: 'KA Penataran Malang',
      fromId: 'ML',
      toId: 'SGU',
      fares: getRecommendedFares(95),
    });
    const mlSguId = Object.values(state.routes).find((r) => r.name === 'KA Penataran Malang')!.id;
    state = updateRouteScheduleAction(state, mlSguId, {
      firstDepartureMin: 8 * 60, // 08:00 -> fits inside Gajayana's daytime idle at ML!
      returnDepartureMin: 10 * 60 + 30,
      tripsPerDay: 1,
      headwayMin: 360,
      configured: true,
    });

    state = createRouteAction(state, {
      name: 'KA Tumapel Reverse',
      fromId: 'SGU',
      toId: 'ML',
      fares: getRecommendedFares(95),
    });
    const sguMlId = Object.values(state.routes).find((r) => r.name === 'KA Tumapel Reverse')!.id;
    state = updateRouteScheduleAction(state, sguMlId, {
      firstDepartureMin: 10 * 60 + 30, // return from ML at 08:00 -> arrives back ML cleanly
      returnDepartureMin: 8 * 60,
      tripsPerDay: 1,
      headwayMin: 360,
      configured: true,
    });

    state = createRouteAction(state, {
      name: 'KA Walahar Gambir',
      fromId: 'GMR',
      toId: 'PWK',
      fares: getRecommendedFares(105),
    });
    const gmrPwkId = Object.values(state.routes).find((r) => r.name === 'KA Walahar Gambir')!.id;
    state = updateRouteScheduleAction(state, gmrPwkId, {
      firstDepartureMin: 8 * 60,
      returnDepartureMin: 10 * 60 + 30,
      tripsPerDay: 1,
      headwayMin: 360,
      configured: true,
    });

    // Buy 3 trainsets: 2 for Gajayana, 1 for Parahyangan
    for (const name of ['Gajayana 1', 'Gajayana 2', 'Parahyangan 1']) {
      state = buyTrainsetAction(state, {
        name,
        livery: 'stainless',
        locoSpecId: 'CC206',
        carriageSpecIds: ['K1_EXEC', 'K1_EXEC', 'P_POWER'],
      });
    }
    const [gaj1, gaj2, par1] = Object.keys(state.trainsets);
    state = assignTrainsetToRouteAction(
      state,
      gaj1,
      gajayanaId,
      { slotId: 'out_1', direction: 1, tripNo: 1, departureMin: 18 * 60 + 15 },
      'manual'
    );
    state = assignTrainsetToRouteAction(
      state,
      gaj2,
      gajayanaId,
      { slotId: 'ret_2', direction: -1, tripNo: 2, departureMin: 5 * 60 + 15 },
      'manual'
    );
    state = assignTrainsetToRouteAction(
      state,
      par1,
      parahyanganId,
      { slotId: 'out_1', direction: 1, tripNo: 1, departureMin: 6 * 60 },
      'manual'
    );

    // Put Gajayana 1 physically waiting 8j 26m (506 min) at ML at 09:49 WIB
    state.simTimeSec = 9 * 3600 + 49 * 60;
    state.trainsets[gaj1].status = 'waiting_schedule';
    state.trainsets[gaj1].lastStationId = 'ML';
    state.trainsets[gaj1].timerSimSec = (8 * 60 + 26) * 60; // 8j 26m

    // Put Gajayana 2 physically waiting 7j 30m at GMR
    state.trainsets[gaj2].status = 'waiting_schedule';
    state.trainsets[gaj2].lastStationId = 'GMR';
    state.trainsets[gaj2].timerSimSec = (7 * 60 + 30) * 60;

    // Put Parahyangan 1 physically waiting 6h at GMR
    state.trainsets[par1].status = 'waiting_schedule';
    state.trainsets[par1].lastStationId = 'GMR';
    state.trainsets[par1].timerSimSec = 6 * 3600;

    // INVARIANT CHECK ACROSS ALL IDLE TRAINSETS:
    // Every idle trainset's reported station idle window & summary MUST be >= its live wait timer!
    for (const ts of Object.values(state.trainsets)) {
      if (ts.status !== 'waiting_schedule' && ts.status !== 'turnaround') continue;
      const liveWaitMin = Math.round(ts.timerSimSec / 60);
      const windows = getTrainStationIdleWindows(state, ts.id);
      const summary = getTrainIdleWindowSummary(state, ts.id);
      expect(summary).not.toBeNull();
      expect(windows.length).toBeGreaterThanOrEqual(1);
      const curWin = windows.find((w) => w.stationId === ts.lastStationId);
      expect(curWin).toBeDefined();
      expect(curWin!.idleMin).toBeGreaterThanOrEqual(liveWaitMin);
      expect(summary!.longestIdleMin).toBeGreaterThanOrEqual(liveWaitMin);

      // computeIdleFitScheduleForTrain at the train's station MUST use the exact same window!
      const fit = computeIdleFitScheduleForTrain(state, ts.id, ts.lastStationId, 'BD', 120);
      expect(fit).not.toBeNull();
      expect(fit!.windowStationId).toBe(ts.lastStationId);
      expect(fit!.windowDurationMin).toBe(curWin!.idleMin);
    }

    // Verify Gajayana 1 has BOTH ML (origin) and GMR (terminus) idle windows and accepts idle routes at BOTH endpoints!
    const gaj1Summary = getTrainIdleWindowSummary(state, gaj1)!;
    expect(gaj1Summary.anchorStationIds).toContain('ML');
    expect(gaj1Summary.anchorStationIds).toContain('GMR');

    const checkMl = evaluateTrainMultiRouteAssignment(state, gaj1, mlSguId);
    expect(checkMl.compatible).toBe(true);
    expect(checkMl.sharedStationId).toBe('ML');

    const checkSguReverse = evaluateTrainMultiRouteAssignment(state, gaj1, sguMlId);
    expect(checkSguReverse.compatible).toBe(true);
    expect(checkSguReverse.sharedStationId).toBe('ML');

    const checkGmr = evaluateTrainMultiRouteAssignment(state, gaj1, gmrPwkId);
    expect(checkGmr.compatible).toBe(true);
    expect(checkGmr.sharedStationId).toBe('GMR');
  });

  it('computes per-route profitability and 4-way cost breakdown (BBM, TAC, crew, maintenance) accurately', () => {
    let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 1404);
    state = { ...state, cash: 50_000_000_000, tutorialStep: 'done' };
    state = buyFuelAction(state, 50_000);

    // 1. Profitable route (ideal fares, strong consist)
    state = createRouteAction(state, {
      name: 'KA Profit Utama',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    const profitRouteId = Object.keys(state.routes)[0];
    state = updateRouteScheduleAction(
      state,
      profitRouteId,
      getRecommendedGapekaPreset(175, 'balanced')
    );

    // 2. Loss-making route (extreme overpriced fares -> near-zero passengers while still paying TAC/BBM/crew!)
    state = createRouteAction(state, {
      name: 'KA Rugi Kemahalan',
      fromId: 'GMR',
      toId: 'PWK',
      fares: { economy: 950_000, executive: 1_800_000, luxury: 3_500_000 },
    });
    const lossRouteId = Object.keys(state.routes).find((id) => id !== profitRouteId)!;
    for (const segId of state.routes[lossRouteId].segmentIds) {
      state.routes[lossRouteId].localFares[segId] = {
        economy: 950_000,
        executive: 1_800_000,
        luxury: 3_500_000,
      };
    }
    state = updateRouteScheduleAction(
      state,
      lossRouteId,
      getRecommendedGapekaPreset(104, 'balanced')
    );

    // 3. Inactive route (0 trainsets)
    state = createRouteAction(state, {
      name: 'KA Tanpa Armada',
      fromId: 'GMR',
      toId: 'BKS',
      fares: getRecommendedFares(30),
    });
    const inactiveRouteId = Object.keys(state.routes).find(
      (id) => id !== profitRouteId && id !== lossRouteId
    )!;

    state = buyTrainsetAction(state, {
      name: 'Armada Profit',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K3_NEWGEN', 'K3_NEWGEN', 'K1_EXEC', 'K1_EXEC', 'M1_DINING', 'P_POWER'],
    });
    state = buyTrainsetAction(state, {
      name: 'Armada Rugi',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    const [tProfit, tLoss] = Object.keys(state.trainsets);
    state = assignTrainsetToRouteAction(state, tProfit, profitRouteId, 'origin', 'manual', undefined, true);
    state = assignTrainsetToRouteAction(state, tLoss, lossRouteId, 'origin', 'manual', undefined, true);

    // Tick simulation briefly so actual per-route revenue, fuel cost & TAC get recorded
    state = tickSimulation(state, 90, 1_700_000_090_000, false).state;

    const analysis = computeNetworkFinancialAnalysis(state);
    expect(analysis.routes).toHaveLength(3);

    const repProfit = analysis.routes.find((r) => r.routeId === profitRouteId)!;
    const repLoss = analysis.routes.find((r) => r.routeId === lossRouteId)!;
    const repInactive = analysis.routes.find((r) => r.routeId === inactiveRouteId)!;

    expect(repProfit.profitStatus).toBe('untung');
    expect(repProfit.estDailyProfit).toBeGreaterThan(0);
    expect(repProfit.estDailyFuelCost).toBeGreaterThan(0);
    expect(repProfit.estDailyTacCost).toBeGreaterThan(0);
    expect(repProfit.estDailyCrewCost).toBeGreaterThan(0);
    expect(repProfit.estDailyMaintCost).toBeGreaterThan(0);
    expect(repProfit.estDailyTotalCost).toBe(
      repProfit.estDailyFuelCost +
        repProfit.estDailyTacCost +
        repProfit.estDailyCrewCost +
        repProfit.estDailyMaintCost +
        repProfit.estDailyInfraCost
    );
    expect(repProfit.todayRevenue).toBeGreaterThan(0);
    expect(repProfit.todayCost).toBeGreaterThan(0);

    expect(repLoss.profitStatus).toBe('rugi');
    expect(repLoss.estDailyProfit).toBeLessThan(0);

    expect(repInactive.profitStatus).toBe('nonaktif');
    expect(repInactive.estDailyTotalCost).toBe(0);

    expect(analysis.profitableCount).toBe(1);
    expect(analysis.lossCount).toBe(1);
    expect(analysis.inactiveCount).toBe(1);
    expect(analysis.estDailyProfit).toBe(analysis.estDailyRevenue - analysis.estDailyCost);
  });

  it('simulates 60 active trainsets in O(N) across Java corridors cleanly within frame budget', () => {
    let state = createNewGame({ ...TEST_COMPANY, gameMode: 'sandbox' }, 1_700_000_000_000, 99);
    state = {
      ...state,
      cash: 5_000_000_000_000,
      stations: Object.fromEntries(
        Object.entries(state.stations).map(([id, st]) => [id, { ...st, unlocked: true }])
      ),
      segments: Object.fromEntries(
        Object.entries(state.segments).map(([id, seg]) => [id, { ...seg, unlocked: true }])
      ),
    };
    state = buyFuelAction(state, 500_000);

    const corridorDefs: Array<{ name: string; fromId: string; toId: string }> = [
      { name: 'Argo Parahyangan Stress', fromId: 'GMR', toId: 'BD' },
      { name: 'Cirebon Ekspres Stress', fromId: 'GMR', toId: 'CN' },
      { name: 'Argo Muria Stress', fromId: 'CN', toId: 'SMT' },
      { name: 'Argo Bromo Stress', fromId: 'SMT', toId: 'SBI' },
      { name: 'Lodaya Stress', fromId: 'BD', toId: 'YK' },
      { name: 'Sancaka Stress', fromId: 'YK', toId: 'SGU' },
    ];
    const routeIds: string[] = [];
    for (const def of corridorDefs) {
      state = createRouteAction(state, {
        name: def.name,
        fromId: def.fromId,
        toId: def.toId,
        fares: getRecommendedFares(220),
      });
      const latestId = Object.keys(state.routes)[Object.keys(state.routes).length - 1];
      routeIds.push(latestId);
    }
    expect(new Set(routeIds).size).toBe(6);

    for (let i = 0; i < 60; i++) {
      state = buyTrainsetAction(state, {
        name: `KA Stress ${i + 1}`,
        livery: i % 2 === 0 ? 'stainless' : 'modern',
        locoSpecId: i % 3 === 0 ? 'CC206' : 'CC201',
        carriageSpecIds: ['K1_EXEC', 'K3_STD', 'K3_STD', 'K3_STD', 'P_POWER'],
      });
    }

    const trainIds = Object.keys(state.trainsets);
    expect(trainIds).toHaveLength(60);

    // Assign 10 trains per corridor and stagger positions/directions so all 60 run concurrently
    const staggered: GameState['trainsets'] = { ...state.trainsets };
    for (let i = 0; i < trainIds.length; i++) {
      const tid = trainIds[i];
      const rid = routeIds[i % routeIds.length];
      state = assignTrainsetToRouteAction(state, tid, rid, i % 2 === 0 ? 'origin' : 'terminus', 'manual', undefined, true);
      const route = state.routes[rid];
      const segCount = Math.max(1, route.segmentIds.length);
      const segIdx = Math.floor(((i / 6) % segCount));
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      staggered[tid] = {
        ...state.trainsets[tid],
        status: 'running',
        direction: dir,
        currentSegmentIndex: segIdx,
        segmentProgress: ((i * 17) % 80) / 100,
        lastStationId: dir === 1 ? route.stationIds[segIdx] : route.stationIds[segIdx + 1],
        fuelLiters: 2800,
      };
    }
    state = { ...state, trainsets: staggered };

    const steps = 30;
    const t0 = performance.now();
    for (let s = 0; s < steps; s++) {
      state = tickSimulation(state, 60, 1_700_000_000_000 + (s + 1) * 1000, false).state;
    }
    const elapsedMs = performance.now() - t0;
    const avgMsPerStep = elapsedMs / steps;

    // Verify simulation integrity across all 60 trains (no NaN progress/speed, trains actively moved)
    let movedCount = 0;
    for (const ts of Object.values(state.trainsets)) {
      expect(Number.isFinite(ts.segmentProgress)).toBe(true);
      expect(Number.isFinite(ts.currentSpeedKmh ?? 0)).toBe(true);
      if (ts.status === 'running' || ts.tripsCompleted > 0 || ts.totalKm > 0) movedCount++;
    }
    expect(movedCount).toBeGreaterThanOrEqual(50);
    // O(N) indexed simulation should easily stay far below 25ms/step even on loaded CI machines
    expect(avgMsPerStep).toBeLessThan(25);
  });

  it('completes 72-hour offline catch-up asynchronously with progress updates without blocking the main thread', async () => {
    const base = setupActiveTrainGame();
    const after72hMs = base.lastSavedRealMs + 72 * 3600 * 1000;
    const progressValues: number[] = [];
    const t0 = performance.now();
    const { state: caughtUp, report } = await applyOfflineCatchupAsync(base, after72hMs, (pct) => {
      progressValues.push(pct);
    });
    const wallMs = performance.now() - t0;

    expect(report).not.toBeNull();
    expect(report!.elapsedSimMin).toBeGreaterThan(0);
    expect(caughtUp.simTimeSec).toBeGreaterThan(base.simTimeSec);
    expect(caughtUp.lastSavedRealMs).toBe(after72hMs);
    expect(progressValues[progressValues.length - 1]).toBe(100);
    // Wall-clock budget guard guarantees even 72h catchup never hangs the browser tab
    expect(wallMs).toBeLessThan(8500);
  });
});
