import { describe, expect, it } from 'vitest';
import { getRecommendedFares } from './economy';
import {
  DAILY_CHECK_COST_RP,
  DAILY_CHECK_MAX_KM,
  PERIODIC_MAINTENANCE_CYCLE,
  PA_DURATION_SEC,
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  deployLocoToStationDepotAction,
  ensureTrainMaintenanceState,
  evaluateTrainMaintenance,
  getBalaiYasaSlots,
  getLocoMaintenanceLimits,
  getMaintenanceTierSpec,
  sendToMaintenanceAction,
  setMaintenanceAutoScheduleAction,
  swapTrainsetLocoAtTerminusAction,
  tickSimulation,
  upgradeBalaiYasaSlotsAction,
} from './engine';

function makeBase() {
  let g = createNewGame(
    {
      name: 'PT Sepur Uji Perawatan',
      code: 'SPR',
      primaryColor: '#184a8c',
      accentColor: '#f37021',
      tempoMode: 'realistic',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    1000,
    777
  );
  g = { ...g, cash: 100_000_000_000, tutorialStep: 'done' };
  g = buyFuelAction(g, 45_000);
  return g;
}

describe('Real-World 3-Tier Maintenance System (Habis Dinas, P1-P12, PA Balai Yasa)', () => {
  it('eliminates 7-day wear exhaustion: train stays prima across 7 days with automatic Pemeriksaan Habis Dinas at terminus', () => {
    let g = makeBase();
    g = buyTrainsetAction(g, {
      name: 'KA Argo Parahyangan',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'K1_EXEC', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'Jakarta–Bandung',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    const tid = Object.keys(g.trainsets)[0];
    const rid = Object.keys(g.routes)[0];
    g = assignTrainsetToRouteAction(g, tid, rid);

    // Simulate 7 full game days (168 hours) in 15-minute steps, topping up fuel daily
    for (let step = 0; step < 7 * 24 * 4; step++) {
      if (step % (24 * 4) === 0 && g.fuel.currentLiters < 25_000) {
        g = buyFuelAction(g, 30_000);
      }
      g = tickSimulation(g, 900, 10_000 + step * 1000, false).state;
    }

    const train = g.trainsets[tid];
    const mEval = evaluateTrainMaintenance(train, g.simTimeSec);
    expect(train.tripsCompleted).toBeGreaterThanOrEqual(4);
    expect(train.status).not.toBe('breakdown');
    expect(train.condition).toBe(100);
    // Automatic Pemeriksaan Habis Dinas kept daily km well below 800 km!
    expect(mEval.daily.kmUsed).toBeLessThan(DAILY_CHECK_MAX_KM);
    // After 7 days on Jakarta-Bandung, CC 206 (20k km/bln, 30d) is nowhere near overdue!
    expect(mEval.overallUrgency).toBe('ok');
    expect(mEval.periodic.kind).toBe('P1');
    expect(mEval.periodic.ratio).toBeLessThan(0.85);
  });

  it('tracks locomotive series thresholds (CC201/BB304 vs CC203 vs CC206) and 12-step periodic cycle (P1->P3->P6->P12)', () => {
    const cc201 = getLocoMaintenanceLimits('CC201');
    const bb304 = getLocoMaintenanceLimits('BB304');
    const cc203 = getLocoMaintenanceLimits('CC203');
    const cc206 = getLocoMaintenanceLimits('CC206');

    expect(cc201.periodicKmInterval).toBe(15_000);
    expect(cc201.paIntervalYears).toBe(2);
    expect(cc201.paIntervalKm).toBe(350_000);

    expect(bb304.periodicKmInterval).toBe(15_000);
    expect(bb304.paIntervalYears).toBe(2);
    expect(bb304.paIntervalKm).toBe(350_000);

    expect(cc203.periodicKmInterval).toBe(17_500);
    expect(cc203.paIntervalYears).toBe(2);
    expect(cc203.paIntervalKm).toBe(400_000);

    expect(cc206.periodicKmInterval).toBe(20_000);
    expect(cc206.paIntervalYears).toBe(4);
    expect(cc206.paIntervalKm).toBe(450_000);

    // Verify 12-step cycle progresses P1 -> P1 -> P3 -> ... -> P6 -> ... -> P12 -> P1
    let g = makeBase();
    g = buyTrainsetAction(g, {
      name: 'KA Uji Siklus',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    const tid = Object.keys(g.trainsets)[0];

    for (let step = 0; step < PERIODIC_MAINTENANCE_CYCLE.length; step++) {
      const expectedTier = PERIODIC_MAINTENANCE_CYCLE[step];
      const mEval = evaluateTrainMaintenance(g.trainsets[tid], g.simTimeSec);
      expect(mEval.periodic.kind).toBe(expectedTier);

      // Simulate reaching 1 month (30 days) calendar trigger
      const nextSimSec = g.simTimeSec + 30 * 86_400;
      g = { ...g, simTimeSec: nextSimSec };
      const dueEval = evaluateTrainMaintenance(g.trainsets[tid], g.simTimeSec);
      expect(dueEval.periodic.urgency).toBe('due');
      expect(dueEval.periodic.triggerReason).toBe('calendar');

      // Enter Depot maintenance for this tier and complete it
      const spec = getMaintenanceTierSpec(expectedTier, 'CC201');
      g = sendToMaintenanceAction(g, tid, 'manual', undefined, expectedTier);
      expect(g.trainsets[tid].status).toBe('maintenance');
      expect(g.trainsets[tid].maintenance?.activeServiceFacility).toBe('depot');
      expect(g.trainsets[tid].timerSimSec).toBe(spec.durationSec);

      g = tickSimulation(g, spec.durationSec + 60, 50_000 + step * 10_000, false).state;
      expect(g.trainsets[tid].status).toBe('parked');
      expect(g.trainsets[tid].maintenance?.periodicCycleStep).toBe((step + 1) % 12);
    }
  });

  it('uses separate Balai Yasa slots (starting at 2, upgradeable) for PA Overhaul (72h, 15% loco price) and resets all cycles', () => {
    let g = makeBase();
    expect(getBalaiYasaSlots(g)).toBe(2);
    g = upgradeBalaiYasaSlotsAction(g);
    expect(getBalaiYasaSlots(g)).toBe(3);

    g = buyTrainsetAction(g, {
      name: 'KA Overhaul PA',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    const tid = Object.keys(g.trainsets)[0];

    // Push PA to due via km (455,000 / 450,000 km)
    g = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [tid]: {
          ...g.trainsets[tid],
          maintenance: {
            ...g.trainsets[tid].maintenance!,
            dailyKmSinceCheck: 500,
            periodicCycleStep: 5,
            periodicEffectiveKm: 18_000,
            paEffectiveKm: 455_000,
          },
        },
      },
    };

    const preEval = evaluateTrainMaintenance(g.trainsets[tid], g.simTimeSec);
    expect(preEval.pa.urgency).toBe('due');
    expect(preEval.recommendedKind).toBe('PA');

    const cashBefore = g.cash;
    const paSpec = getMaintenanceTierSpec('PA', 'CC206');
    g = sendToMaintenanceAction(g, tid, 'manual', undefined, 'PA');
    expect(g.cash).toBe(cashBefore - paSpec.costRp);
    expect(g.trainsets[tid].status).toBe('maintenance');
    expect(g.trainsets[tid].maintenance?.activeServiceFacility).toBe('balai_yasa');
    expect(g.trainsets[tid].maintenance?.activeBalaiYasaName).toBeTruthy();
    expect(g.trainsets[tid].timerSimSec).toBe(PA_DURATION_SEC);

    // Complete 72h PA overhaul
    g = tickSimulation(g, PA_DURATION_SEC + 60, 80_000, false).state;
    const postEval = evaluateTrainMaintenance(g.trainsets[tid], g.simTimeSec);
    expect(g.trainsets[tid].status).toBe('parked');
    expect(postEval.pa.kmUsed).toBe(0);
    expect(postEval.periodic.kmUsed).toBe(0);
    expect(postEval.periodic.cycleStep).toBe(0);
    expect(postEval.daily.kmUsed).toBe(0);
    expect(postEval.overallUrgency).toBe('ok');
  });

  it('enforces grace period (100-115% no BLB), forced mechanical BLB past 155% overdue, auto-schedule toggle, loco swap refresh, and smooth legacy save migration', () => {
    let g = makeBase();
    g = buyTrainsetAction(g, {
      name: 'KA Uji Overdue',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'Jakarta–Cikampek',
      fromId: 'GMR',
      toId: 'CKP',
      fares: getRecommendedFares(85),
    });
    const tid = Object.keys(g.trainsets)[0];
    const rid = Object.keys(g.routes)[0];
    g = assignTrainsetToRouteAction(g, tid, rid);

    // 1. Grace Period (108% of 15,000 km = 16,200 km): warns due, NEVER triggers mechanical BLB
    let graceState = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [tid]: {
          ...g.trainsets[tid],
          status: 'running' as const,
          fuelLiters: 2500,
          maintenance: {
            ...g.trainsets[tid].maintenance!,
            periodicEffectiveKm: 16_200,
          },
        },
      },
    };
    graceState = tickSimulation(graceState, 300, 10_000, false).state;
    expect(graceState.trainsets[tid].status).not.toBe('breakdown');
    expect(evaluateTrainMaintenance(graceState.trainsets[tid], graceState.simTimeSec).periodic.urgency).toBe('due');

    // 2. Extreme Overdue (>155% of 800 km Habis Dinas = 1,260 km): triggers mechanical BLB!
    let extremeState = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [tid]: {
          ...g.trainsets[tid],
          status: 'running' as const,
          fuelLiters: 2500,
          maintenance: {
            ...g.trainsets[tid].maintenance!,
            dailyKmSinceCheck: 1_260,
          },
        },
      },
    };
    extremeState = tickSimulation(extremeState, 120, 20_000, false).state;
    expect(extremeState.trainsets[tid].status).toBe('breakdown');
    expect(extremeState.trainsets[tid].blbReason).toBe('mechanical');

    // 3. Optional Auto-Schedule P1-P12 automatically puts due train into Depot at terminus!
    let autoState = setMaintenanceAutoScheduleAction(g, { autoSchedulePeriodic: true });
    autoState = {
      ...autoState,
      trainsets: {
        ...autoState.trainsets,
        [tid]: {
          ...autoState.trainsets[tid],
          status: 'waiting_schedule' as const,
          lastStationId: 'GMR',
          timerSimSec: 1800,
          maintenance: {
            ...autoState.trainsets[tid].maintenance!,
            periodicEffectiveKm: 15_500,
          },
        },
      },
    };
    autoState = tickSimulation(autoState, 60, 30_000, false).state;
    expect(autoState.trainsets[tid].status).toBe('maintenance');
    expect(autoState.trainsets[tid].maintenance?.activeServiceKind).toBe('P1');

    // 4. Swapping locomotive at terminus refreshes maintenance cycles while old loco enters repair queue
    let swapState = deployLocoToStationDepotAction(g, 'CC206', 'CKP');
    swapState = {
      ...swapState,
      trainsets: {
        ...swapState.trainsets,
        [tid]: {
          ...swapState.trainsets[tid],
          maintenance: {
            ...swapState.trainsets[tid].maintenance!,
            periodicEffectiveKm: 18_000,
            paEffectiveKm: 340_000,
          },
        },
      },
    };
    swapState = swapTrainsetLocoAtTerminusAction(swapState, tid, 'CC206');
    const swappedEval = evaluateTrainMaintenance(swapState.trainsets[tid], swapState.simTimeSec);
    expect(swappedEval.periodic.kmUsed).toBe(0);
    expect(swappedEval.pa.kmUsed).toBe(0);
    expect(swapState.locoRepairQueue?.length).toBe(1);

    // 5. Legacy save migration without `maintenance` never starts instantly overdue
    const legacyTrain = {
      ...g.trainsets[tid],
      totalKm: 500_000,
      maintenance: undefined,
    };
    const migrated = ensureTrainMaintenanceState(legacyTrain, g.simTimeSec);
    const migEval = evaluateTrainMaintenance({ ...legacyTrain, maintenance: migrated }, g.simTimeSec);
    expect(migEval.overallUrgency).toBe('ok');
    expect(DAILY_CHECK_COST_RP).toBe(18_000_000);
  });
});
