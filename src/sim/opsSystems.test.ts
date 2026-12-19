import { describe, expect, it } from 'vitest';
import { estimateSegmentBoarding, getRecommendedFares } from './economy';
import {
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyRescueUnitAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  deleteRouteAction,
  deployLocoToStationDepotAction,
  dispatchFloodLocoAction,
  dispatchRescueToHazardAction,
  payAccidentCompensationAction,
  rerouteTrainAroundHazardAction,
  resolveStationBlbPassengersAction,
  swapTrainsetLocoAtTerminusAction,
  tickSimulation,
  triggerTrackHazardAction,
  updateFinancialPolicyAction,
  updateRouteScheduleAction,
} from './engine';
import {
  DEFAULT_FINANCIAL_POLICY,
  buildAccidentIncident,
  buildLegPassengerManifest,
  computeDelayCompensationStep,
  computeMidTrackBlbCompensation,
  getCleanlinessComfortFactor,
  getFinancialPolicyTrustMultiplier,
  sortRoutesNewestFirst,
} from './opsSystems';
import type { GameState, PassengerManifestGroup } from './types';

function makeBase(seed = 777) {
  let g = createNewGame(
    {
      name: 'PT Sepur Nusantara',
      code: 'PSN',
      primaryColor: '#184a8c',
      accentColor: '#e85d04',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    seed
  );
  g = { ...g, cash: 120_000_000_000, tutorialStep: 'done' };
  g = buyFuelAction(g, 30_000);
  return g;
}

describe('Advanced Railway Operations: Multi-Factor Occupancy, BLB, Delays, Accidents, Langsir & Loco Swap', () => {
  it('1. Multi-factor occupancy reflects refund policy trust & cleanliness, and route cancel/edit applies refund policy', () => {
    let g = makeBase();
    g = buyTrainsetAction(g, {
      name: 'KA Argo Parahyangan',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: [
        'K1_EXEC',
        'K1_EXEC',
        'K1_EXEC',
        'K3_PREM',
        'K3_PREM',
        'K3_PREM',
        'MP_DINING_POWER',
      ],
    });
    const baseRec = getRecommendedFares(170);
    g = createRouteAction(g, {
      name: 'Jakarta–Bandung',
      fromId: 'GMR',
      toId: 'BD',
      fares: {
        economy: Math.round(baseRec.economy * 1.3),
        executive: Math.round(baseRec.executive * 1.3),
        luxury: Math.round(baseRec.luxury * 1.3),
      },
    });
    const tid = Object.keys(g.trainsets)[0];
    const rid = Object.keys(g.routes)[0];
    g = assignTrainsetToRouteAction(g, tid, rid);

    const route = g.routes[rid];
    const seg = g.segments[route.segmentIds[0]];
    const segRec = getRecommendedFares(seg.distanceKm);
    const elasticRoute = {
      ...route,
      localFares: {
        ...(route.localFares ?? {}),
        [seg.id]: {
          economy: Math.round(segRec.economy * 1.9),
          executive: Math.round(segRec.executive * 1.9),
          luxury: Math.round(segRec.luxury * 1.9),
        },
      },
    };
    const offPeakState = { ...g, simTimeSec: 2 * 3600 }; // 02:00 WIB off-peak elastic demand
    const cleanTrain = { ...g.trainsets[tid], cleanlinessPct: 98 };
    const dirtyTrain = { ...g.trainsets[tid], cleanlinessPct: 32 };

    const fairEst = estimateSegmentBoarding(offPeakState, cleanTrain, elasticRoute, seg.id, seg.distanceKm);
    const dirtyEst = estimateSegmentBoarding(offPeakState, dirtyTrain, elasticRoute, seg.id, seg.distanceKm);
    const fairTotal = fairEst.economyBoarded + fairEst.executiveBoarded + fairEst.luxuryBoarded;
    const dirtyTotal = dirtyEst.economyBoarded + dirtyEst.executiveBoarded + dirtyEst.luxuryBoarded;
    expect(dirtyTotal).toBeLessThan(fairTotal);
    expect(getCleanlinessComfortFactor(98)).toBeGreaterThan(getCleanlinessComfortFactor(32));

    const stingyState = updateFinancialPolicyAction(offPeakState, {
      cancelRefundPct: 25,
      scheduleChangeRefundPct: 25,
      delayFullRefundEnabled: false,
    });
    expect(getFinancialPolicyTrustMultiplier(stingyState.financialPolicy!)).toBeLessThan(
      getFinancialPolicyTrustMultiplier(DEFAULT_FINANCIAL_POLICY)
    );
    const stingyEst = estimateSegmentBoarding(stingyState, cleanTrain, elasticRoute, seg.id, seg.distanceKm);
    const stingyTotal = stingyEst.economyBoarded + stingyEst.executiveBoarded + stingyEst.luxuryBoarded;
    expect(stingyTotal).toBeLessThan(fairTotal);

    // Seed passengers with unique OD manifest & verify schedule change / cancel refund deduction
    const manifest: PassengerManifestGroup[] = [
      { originId: 'GMR', destId: 'PWK', classKey: 'economy', count: 40, paidPerPax: 60_000, boardedAtSimSec: 0 },
      { originId: 'GMR', destId: 'BD', classKey: 'executive', count: 30, paidPerPax: 180_000, boardedAtSimSec: 0 },
    ];
    const seeded = {
      ...g,
      routes: {
        ...g.routes,
        [rid]: {
          ...g.routes[rid],
          schedule: { ...g.routes[rid].schedule!, configured: true },
        },
      },
      trainsets: {
        ...g.trainsets,
        [tid]: {
          ...g.trainsets[tid],
          passengerManifest: manifest,
          passengersOnboard: { economy: 40, executive: 30, luxury: 0 },
        },
      },
    };
    const cashBeforeEdit = seeded.cash;
    const afterEdit = updateRouteScheduleAction(seeded, rid, {
      ...seeded.routes[rid].schedule!,
      firstDepartureMin: 420,
    });
    const expectedFullTicketVal = 40 * 60_000 + 30 * 180_000;
    expect(afterEdit.cash).toBe(cashBeforeEdit - expectedFullTicketVal);

    const cashBeforeDel = seeded.cash;
    const afterDel = deleteRouteAction(seeded, rid);
    expect(afterDel.cash).toBe(cashBeforeDel - expectedFullTicketVal);
    expect(afterDel.routes[rid]).toBeUndefined();
  });

  it('2. Tracks per-OD unique passenger manifests, mid-track BLB 100% refund + 75% bus, wear <20% warning without auto-breakdown, and station transfer policy', () => {
    let g = makeBase();
    g = buyTrainsetAction(g, {
      name: 'KA Utama 1',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'K3_PREM', 'P_POWER'],
    });
    g = buyTrainsetAction(g, {
      name: 'KA Pengganti 2',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'K3_PREM', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'Jakarta–Bandung',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    const [t1, t2] = Object.keys(g.trainsets);
    const rid = Object.keys(g.routes)[0];
    g = assignTrainsetToRouteAction(g, t1, rid);
    g = assignTrainsetToRouteAction(g, t2, rid);

    // Build per-OD manifest across GMR -> intermediate stops -> BD
    const manifest = buildLegPassengerManifest(
      g,
      g.routes[rid],
      1,
      'GMR',
      { economy: 60, executive: 40, luxury: 0 },
      g.simTimeSec
    );
    expect(manifest.length).toBeGreaterThanOrEqual(2);
    const totalPax = manifest.reduce((s, m) => s + m.count, 0);
    expect(totalPax).toBe(100);

    // Mid-track BLB compensation = 100% ticket refund + 75% OD bus ticket per unique OD group
    const comp = computeMidTrackBlbCompensation(manifest, DEFAULT_FINANCIAL_POLICY);
    expect(comp.totalPassengers).toBe(100);
    expect(comp.uniqueOdCount).toBeGreaterThanOrEqual(2);
    expect(comp.busCost).toBeGreaterThan(0);
    expect(Math.abs(comp.busCost - Math.round(comp.ticketRefund * 0.75))).toBeLessThanOrEqual(manifest.length);
    expect(comp.totalCost).toBe(comp.ticketRefund + comp.busCost);

    // Due / Critical overdue alert triggers proactive warning without auto-breaking down on grace/early critical!
    const lowWearState = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [t1]: {
          ...g.trainsets[t1],
          status: 'running' as const,
          fuelLiters: 2500,
          maintenance: {
            ...(g.trainsets[t1].maintenance ?? {
              dailyKmSinceCheck: 0,
              lastDailyCheckSimSec: g.simTimeSec,
              tripsSinceDailyCheck: 0,
              periodicCycleStep: 0,
              periodicEffectiveKm: 0,
              lastPeriodicCheckSimSec: g.simTimeSec,
              paEffectiveKm: 0,
              lastPaSimSec: g.simTimeSec,
            }),
            // CC 206 periodic limit = 20,000 km -> 27,200 km = 136% (critical alert, below 155% forced BLB)
            periodicEffectiveKm: 27_200,
          },
        },
      },
    };
    const ticked = tickSimulation(lowWearState, 60, 1000);
    expect(ticked.state.trainsets[t1].wearAlertLevel).toBe('crit20');
    expect(ticked.state.trainsets[t1].status).not.toBe('breakdown');

    // Station BLB: transfer compatible OD passengers to t2, unmatched/declining get refund + 75% bus
    const stationBlbState = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [t1]: {
          ...g.trainsets[t1],
          status: 'breakdown' as const,
          lastStationId: 'GMR',
          blbAtStation: true,
          blbPendingPaxResolution: true,
          passengerManifest: [
            ...manifest,
            // Unreachable destination not served by GMR-BD substitute train -> forced to bus + refund!
            { originId: 'GMR', destId: 'SBI', classKey: 'economy' as const, count: 10, paidPerPax: 200_000, boardedAtSimSec: 0 },
          ],
        },
      },
    };
    const cashBefore = stationBlbState.cash;
    const afterTransfer = resolveStationBlbPassengersAction(stationBlbState, t1, 'transfer', t2);
    expect(afterTransfer.trainsets[t1].blbPendingPaxResolution).toBe(false);
    expect(afterTransfer.trainsets[t1].passengerManifest).toHaveLength(0);
    expect((afterTransfer.trainsets[t2].passengerManifest ?? []).length).toBeGreaterThan(0);
    // Unmatched SBI pax (10 * 200k * 1.75 = 3.5M) + declining GMR-BD pax must be compensated
    expect(afterTransfer.cash).toBeLessThan(cashBefore - 3_400_000);
  });

  it('3. Tiered delay compensation (2-6h Snack, 6-12h Meal, >12h Full Refund) respects customizable Kebijakan Keuangan', () => {
    const manifest: PassengerManifestGroup[] = [
      { originId: 'GMR', destId: 'BD', classKey: 'executive', count: 50, paidPerPax: 200_000, boardedAtSimSec: 0 },
    ];
    // < 2h -> no compensation
    const t0 = computeDelayCompensationStep(manifest, 50, 200_000, 90, 0, DEFAULT_FINANCIAL_POLICY);
    expect(t0.nextTier).toBe(0);
    expect(t0.cost).toBe(0);

    // 3h (2-6h) -> Snack & Air Minum (tier 1)
    const t1 = computeDelayCompensationStep(manifest, 50, 200_000, 180, 0, DEFAULT_FINANCIAL_POLICY);
    expect(t1.nextTier).toBe(1);
    expect(t1.cost).toBe(50 * DEFAULT_FINANCIAL_POLICY.delaySnackCostPerPax);

    // 7h (6-12h) after tier 1 -> Makan Berat (tier 2)
    const t2 = computeDelayCompensationStep(manifest, 50, 200_000, 420, 1, DEFAULT_FINANCIAL_POLICY);
    expect(t2.nextTier).toBe(2);
    expect(t2.cost).toBe(50 * DEFAULT_FINANCIAL_POLICY.delayMealCostPerPax);

    // 13h (>12h) after tier 2 -> Full Ticket Refund (tier 3)
    const t3 = computeDelayCompensationStep(manifest, 50, 200_000, 780, 2, DEFAULT_FINANCIAL_POLICY);
    expect(t3.nextTier).toBe(3);
    expect(t3.cost).toBe(50 * 200_000);
  });

  it('4 & 5. Supports dynamic detour rerouting around hazards, Multi-NR parallel speedup, 1h Earthquake clear, BB304 flood bypass & Accident Santunan', () => {
    let g = makeBase();
    // Unlock all segments so detour between GMR and PWT/YK via Bandung vs Cirebon is open!
    const allUnlockedSegs = Object.fromEntries(
      Object.entries(g.segments).map(([id, s]) => [id, { ...s, unlocked: true }])
    );
    const allUnlockedStations = Object.fromEntries(
      Object.entries(g.stations).map(([id, s]) => [id, { ...s, unlocked: true }])
    );
    g = { ...g, segments: allUnlockedSegs, stations: allUnlockedStations };

    g = buyTrainsetAction(g, {
      name: 'KA Argo Lawu',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_LUX', 'K1_EXEC', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'GMR–YK',
      fromId: 'GMR',
      toId: 'YK',
      fares: getRecommendedFares(510),
    });
    const tid = Object.keys(g.trainsets)[0];
    const rid = Object.keys(g.routes)[0];
    g = assignTrainsetToRouteAction(g, tid, rid);

    // Trigger Flood on a segment along the route (not the starting segment so a detour from lastStationId exists)
    const routeSegs = g.routes[rid].segmentIds;
    const blockedSegId = routeSegs[Math.min(3, routeSegs.length - 1)];
    g = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [tid]: {
          ...g.trainsets[tid],
          status: 'breakdown',
          blbReason: 'flood',
          lastStationId: 'GMR',
          currentSegmentIndex: 0,
        },
      },
    };
    g = triggerTrackHazardAction(g, 'flood', blockedSegId);
    const rerouted = rerouteTrainAroundHazardAction(g, tid);
    expect(rerouted.trainsets[tid].status).toBe('running');
    expect(rerouted.routes[rid].segmentIds).not.toContain(blockedSegId);

    // BB304 Flood Loco bypass (GMR has no depot -> automatically redirects to Depo Jatinegara / JAKK!)
    let gFlood = deployLocoToStationDepotAction(g, 'BB304', 'GMR');
    expect(gFlood.stationLocoDepots?.GMR).toBeUndefined();
    expect((gFlood.stationLocoDepots?.JNG?.BB304 ?? 0) + (gFlood.stationLocoDepots?.JAKK?.BB304 ?? 0)).toBe(1);
    gFlood = dispatchFloodLocoAction(gFlood, tid);
    expect(gFlood.trainsets[tid].locoSpecId).toBe('BB304');
    expect(gFlood.trainsets[tid].status).toBe('running');

    // Multi-NR parallel work scaling on 12h Landslide
    let gNr = makeBase();
    gNr = buyRescueUnitAction(gNr, 'JNG');
    gNr = buyRescueUnitAction(gNr, 'JNG');
    const landslideSeg = Object.values(gNr.segments).find((s) => s.unlocked && (s.fromId === 'GMR' || s.toId === 'GMR'))!;
    gNr = triggerTrackHazardAction(gNr, 'landslide', landslideSeg.id);
    const hzId = Object.keys(gNr.trackHazards!)[0];
    expect(gNr.trackHazards![hzId].totalWorkSimSec).toBe(12 * 3600);

    // 1 NR working for 3600s reduces remaining work by 3600s; 2 NRs reduce by 7200s!
    const nrIds = Object.keys(gNr.rescueUnits!);
    let gOneNr = dispatchRescueToHazardAction(gNr, hzId, nrIds[0]);
    // Place NR already recovering at site
    gOneNr = {
      ...gOneNr,
      rescueUnits: {
        ...gOneNr.rescueUnits!,
        [nrIds[0]]: { ...gOneNr.rescueUnits![nrIds[0]], status: 'recovering' },
      },
    };
    const remAfter1 = tickSimulation(gOneNr, 3600, 1000).state.trackHazards![hzId].remainingWorkSimSec;

    let gTwoNr = dispatchRescueToHazardAction(gOneNr, hzId, nrIds[1]);
    gTwoNr = {
      ...gTwoNr,
      rescueUnits: {
        ...gTwoNr.rescueUnits!,
        [nrIds[1]]: { ...gTwoNr.rescueUnits![nrIds[1]], status: 'recovering' },
      },
    };
    const remAfter2 = tickSimulation(gTwoNr, 3600, 1000).state.trackHazards![hzId].remainingWorkSimSec;
    expect(remAfter2).toBeLessThan(remAfter1);
    expect(12 * 3600 - remAfter2).toBe(2 * (12 * 3600 - remAfter1));

    // Earthquake auto-clears after 1 hour (3600s) inspection
    let gQuake = triggerTrackHazardAction(makeBase(), 'earthquake');
    const qId = Object.keys(gQuake.trackHazards!)[0];
    expect(gQuake.trackHazards![qId].resolved).toBe(false);
    gQuake = tickSimulation(gQuake, 3660, 1000).state;
    expect(gQuake.trackHazards![qId].resolved).toBe(true);

    // Accident Incident casualty bounds (1-15% pax, driver survival < 30%) & Santunan payment
    const accTrain = {
      ...g.trainsets[tid],
      passengersOnboard: { economy: 100, executive: 100, luxury: 0 },
      passengerManifest: [],
    };
    const acc = buildAccidentIncident(g, accTrain, 'derailment', blockedSegId, 0.5, 0.5);
    expect(acc.passengerCasualties).toBeGreaterThanOrEqual(2);
    expect(acc.passengerCasualties).toBeLessThanOrEqual(30);
    expect(acc.driverSurvived).toBe(false); // rngVal2 = 0.5 >= 0.26 -> driver does not survive

    let gAcc: GameState = {
      ...g,
      reputation: 60,
      accidentIncidents: [acc],
    };
    const cashPre = gAcc.cash;
    gAcc = payAccidentCompensationAction(gAcc, acc.id);
    expect(gAcc.accidentIncidents![0].compensationPaid).toBe(true);
    expect(gAcc.cash).toBe(cashPre - acc.compensationAmount);
    expect(gAcc.reputation).toBeGreaterThan(60);
  });

  it('6. Daily 3-hour langsir rest audit penalizes <180m daily rest and rewards >=180m rest', () => {
    let g = makeBase();
    g = buyTrainsetAction(g, {
      name: 'KA Tanpa Langsir',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    g = buyTrainsetAction(g, {
      name: 'KA Rajin Langsir',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'GMR–BD',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    const [tNoRest, tRested] = Object.keys(g.trainsets);
    const rid = Object.keys(g.routes)[0];
    g = assignTrainsetToRouteAction(g, tNoRest, rid);
    g = assignTrainsetToRouteAction(g, tRested, rid);

    // Advance right before midnight day rollover
    g = {
      ...g,
      simTimeSec: 86350,
      trainsets: {
        ...g.trainsets,
        [tNoRest]: { ...g.trainsets[tNoRest], dailyRestMin: 40, cleanlinessPct: 85 },
        [tRested]: { ...g.trainsets[tRested], dailyRestMin: 210, cleanlinessPct: 85 },
      },
    };
    const afterMidnight = tickSimulation(g, 120, 1000).state;
    expect(afterMidnight.trainsets[tNoRest].cleanlinessPct!).toBeLessThan(85);
    expect(afterMidnight.trainsets[tRested].cleanlinessPct!).toBeGreaterThan(85);
  });

  it('7. Swaps low-wear locomotive at terminus depot & repairs old locomotive in 6 hours', () => {
    let g = makeBase();
    g = buyTrainsetAction(g, {
      name: 'KA Ganti Loko',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'GMR–BD',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    const tid = Object.keys(g.trainsets)[0];
    const rid = Object.keys(g.routes)[0];
    g = assignTrainsetToRouteAction(g, tid, rid);
    g = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [tid]: { ...g.trainsets[tid], condition: 16, wearAlertLevel: 'crit20' },
      },
    };

    // Place a fresh CC206 at terminus BD
    g = deployLocoToStationDepotAction(g, 'CC206', 'BD');
    expect(g.stationLocoDepots?.BD?.CC206).toBe(1);

    // Swap locomotive at terminus
    g = swapTrainsetLocoAtTerminusAction(g, tid, 'CC206');
    expect(g.trainsets[tid].locoSpecId).toBe('CC206');
    expect(g.trainsets[tid].condition).toBe(100);
    expect(g.stationLocoDepots?.BD?.CC206).toBe(0);
    expect(g.locoRepairQueue).toHaveLength(1);
    expect(g.locoRepairQueue![0].locoSpecId).toBe('CC201');
    expect(g.locoRepairQueue![0].remainingSimSec).toBe(6 * 3600);

    // Tick 6 hours + 1 minute -> old CC201 finishes service and returns to Depo BD!
    g = tickSimulation(g, 6 * 3600 + 60, 1000).state;
    expect(g.locoRepairQueue).toHaveLength(0);
    expect(g.stationLocoDepots?.BD?.CC201).toBe(1);
  });

  it('8. Sorts newly created routes newest-first for assignment dropdowns, Fleet tab, and Route tab', () => {
    let g = makeBase();
    g = createRouteAction(g, {
      name: 'Relasi Lama',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    g = { ...g, simTimeSec: g.simTimeSec + 600 };
    g = createRouteAction(g, {
      name: 'Relasi Menengah',
      fromId: 'GMR',
      toId: 'CKP',
      fares: getRecommendedFares(85),
    });
    g = { ...g, simTimeSec: g.simTimeSec + 600 };
    g = createRouteAction(g, {
      name: 'Relasi Terbaru',
      fromId: 'GMR',
      toId: 'PWK',
      fares: getRecommendedFares(105),
    });

    const sorted = sortRoutesNewestFirst(g.routes);
    expect(sorted.map((r) => r.name)).toEqual(['Relasi Terbaru', 'Relasi Menengah', 'Relasi Lama']);
  });
});
