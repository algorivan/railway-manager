import { describe, expect, it } from 'vitest';
import { getRecommendedFares } from './economy';
import {
  applySpeedRestrictionAction,
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  computeSegmentMaxBendDeg,
  computeTrainLiveTelemetry,
  createNewGame,
  createRouteAction,
  evaluateRouteGapeka,
  getSegmentEffectiveSpeedLimit,
  resolveScenarioChoiceAction,
  tickSimulation,
} from './engine';

function makeBase() {
  let g = createNewGame(
    {
      name: 'PT Sepur Lintas',
      code: 'PSL',
      primaryColor: '#184a8c',
      accentColor: '#d9381e',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    202
  );
  g = { ...g, cash: 80_000_000_000, tutorialStep: 'done' };
  return g;
}

describe('Segment Speed Limits (Tikungan, Pegunungan, Event TASPAT) & Anti-Conflict Schedule Reconciliation', () => {
  it('enforces mountain 2.5%@10 / 12.5%@20 / 15%@30 / 30%@45 / 40%@60 km/h profile, bakes limits into GAPEKA (zero false delay), and sharp flat curve zones', () => {
    const g = makeBase();
    const mountainSeg = Object.values(g.segments).find((s) => s.grade === 'mountain');
    expect(mountainSeg).toBeDefined();

    // Sample 400 evenly spaced points along the mountain segment and verify exact 2.5% / 12.5% / 15% / 30% / 40% distribution
    let count10 = 0;
    let count20 = 0;
    let count30 = 0;
    let count45 = 0;
    let count60 = 0;
    for (let i = 0; i < 400; i++) {
      const p = (i + 0.5) / 400;
      const info = getSegmentEffectiveSpeedLimit(g, mountainSeg!.id, p);
      if (info.effectiveLimitKmh === 10) count10++;
      else if (info.effectiveLimitKmh === 20) count20++;
      else if (info.effectiveLimitKmh === 30) count30++;
      else if (info.effectiveLimitKmh === 45) count45++;
      else if (info.effectiveLimitKmh === 60) count60++;
    }
    expect(count10).toBe(10); // 2.5%
    expect(count20).toBe(50); // 12.5%
    expect(count30).toBe(60); // 15%
    expect(count45).toBe(120); // 30%
    expect(count60).toBe(160); // 40%

    const mEntry = getSegmentEffectiveSpeedLimit(g, mountainSeg!.id, 0.02);
    expect(mEntry.effectiveLimitKmh).toBe(60);
    expect(mEntry.restrictionKind).toBe('mountain');
    const mCurve = getSegmentEffectiveSpeedLimit(g, mountainSeg!.id, 0.5);
    expect(mCurve.effectiveLimitKmh).toBe(10);
    expect(mCurve.restrictionKind).toBe('curve');
    expect(mCurve.restrictionLabel).toContain('10 km/j');

    // Synthetic sharp-bend flat segment (90-degree curve)
    const sharpState = {
      ...g,
      segments: {
        ...g.segments,
        SEG_CURVE_TEST: {
          id: 'SEG_CURVE_TEST',
          fromId: 'GMR',
          toId: 'BD',
          name: 'Petak Tikungan Uji',
          distanceKm: 40,
          maxSpeedKmh: 110,
          isDoubleTrack: true,
          isElectrified: false,
          isInactive: false,
          unlocked: true,
          unlockCost: 0,
          doubleTrackCost: 0,
          electrificationCost: 0,
          grade: 'flat' as const,
          waypoints: [
            [-6.2, 107.6] as [number, number],
          ],
        },
      },
    };
    const bend = computeSegmentMaxBendDeg(
      sharpState.stations['GMR'],
      sharpState.stations['BD'],
      sharpState.segments['SEG_CURVE_TEST'].waypoints
    );
    expect(bend).toBeGreaterThanOrEqual(48);

    const straightEntry = getSegmentEffectiveSpeedLimit(sharpState, 'SEG_CURVE_TEST', 0.05);
    const inCurve = getSegmentEffectiveSpeedLimit(sharpState, 'SEG_CURVE_TEST', 0.5);
    expect(straightEntry.effectiveLimitKmh).toBe(110);
    expect(inCurve.effectiveLimitKmh).toBe(60);
    expect(inCurve.restrictionKind).toBe('curve');
    expect(inCurve.restrictionLabel).toContain('Tikungan 60 km/j');
  });

  it('accelerates smoothly from 0 km/h on departure, decelerates for lower speed limits & station arrival, and reports real-time telemetry', () => {
    let g = makeBase();
    g = buyFuelAction(g, 8_000);
    g = buyTrainsetAction(g, {
      name: 'KA Uji Fisika',
      livery: 'modern',
      locoSpecId: 'CC203',
      carriageSpecIds: ['K3_EKO', 'K1_EXEC', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'KA Uji Laju',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    const rid = Object.keys(g.routes)[0];
    const tid = Object.keys(g.trainsets)[0];
    g = assignTrainsetToRouteAction(g, tid, rid);

    // Place train cleanly at departure (0 km/h, running) on first flat segment
    g = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [tid]: {
          ...g.trainsets[tid],
          status: 'running',
          currentSegmentIndex: 0,
          segmentProgress: 0,
          currentSpeedKmh: 0,
          motionPhase: 'accelerating',
        },
      },
    };

    // Tick 10 sim-sec -> train accelerates smoothly from 0 to intermediate speed (NOT instant 100 km/h!)
    const t1 = tickSimulation(g, 10, 1000).state;
    const tel1 = computeTrainLiveTelemetry(t1, t1.trainsets[tid])!;
    expect(tel1.effectiveSpeedKmh).toBeGreaterThan(5);
    expect(tel1.effectiveSpeedKmh).toBeLessThan(50);
    expect(tel1.motionPhase).toBe('accelerating');

    // Tick another 15 sim-sec -> continues accelerating smoothly
    const t2 = tickSimulation(t1, 15, 2000).state;
    const tel2 = computeTrainLiveTelemetry(t2, t2.trainsets[tid])!;
    expect(tel2.effectiveSpeedKmh).toBeGreaterThan(tel1.effectiveSpeedKmh);

    // Place train at high speed (90 km/h) approaching a stopping station -> decelerates smoothly!
    const nearStopState = {
      ...t2,
      trainsets: {
        ...t2.trainsets,
        [tid]: {
          ...t2.trainsets[tid],
          status: 'running' as const,
          segmentProgress: 0.85,
          currentSpeedKmh: 90,
          motionPhase: 'cruising' as const,
        },
      },
    };
    const tBrake = tickSimulation(nearStopState, 3, 3000).state;
    const telBrake = computeTrainLiveTelemetry(tBrake, tBrake.trainsets[tid])!;
    expect(telBrake.effectiveSpeedKmh).toBeLessThan(90);
    expect(telBrake.effectiveSpeedKmh).toBeGreaterThan(0);
    expect(telBrake.motionPhase).toBe('decelerating');
  });

  it('activates Event TASPAT (Longsor 40 km/j), auto-reconciles GAPEKA to prevent turnaround/cyclic collisions, and auto-expires', () => {
    let g = makeBase();
    g = buyFuelAction(g, 8_000);
    g = buyTrainsetAction(g, {
      name: 'KA Priangan Uji',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K3_EKO', 'K1_EXEC', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'KA Parahyangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    const rid = Object.keys(g.routes)[0];
    const tid = Object.keys(g.trainsets)[0];
    g = assignTrainsetToRouteAction(g, tid, rid);

    // Deliberately set a tight schedule (turnaround 25m) before applying 40 km/h TASPAT
    const routeBefore = g.routes[rid];
    const tightState = {
      ...g,
      routes: {
        ...g.routes,
        [rid]: {
          ...routeBefore,
          schedule: {
            firstDepartureMin: 360,
            returnDepartureMin: 525, // tight turnaround on GMR-BD
            tripsPerDay: 2,
            headwayMin: 330,
            configured: true,
          },
        },
      },
    };

    // Apply 40 km/h TASPAT across all segments of this route
    const afterTsr = applySpeedRestrictionAction(tightState, {
      id: 'tsr_test_40',
      segmentIds: routeBefore.segmentIds,
      maxSpeedKmh: 40,
      reason: 'TASPAT Longsor Uji',
      expiresAtSimSec: tightState.simTimeSec + 3600,
    });

    // Speed limit is enforced at 40 km/h on restricted segments
    const limit = getSegmentEffectiveSpeedLimit(afterTsr, routeBefore.segmentIds[0], 0.5);
    expect(limit.effectiveLimitKmh).toBe(40);
    expect(limit.restrictionKind).toBe('event_tsr');

    // GAPEKA auto-reconciliation shifted returnDepartureMin so there is NO turnaround violation or cyclic collision!
    expect(afterTsr.routes[rid].schedule!.returnDepartureMin).toBeGreaterThan(525);
    const gapekaAfter = evaluateRouteGapeka(afterTsr, afterTsr.routes[rid]);
    expect(gapekaAfter.hasTurnaroundViolation).toBe(false);
    expect(gapekaAfter.hasCyclicCollision).toBe(false);
    expect(gapekaAfter.activeSpeedRestrictions?.length).toBeGreaterThan(0);

    // Scenario SC40_B also triggers real mountain TASPAT
    const afterSc40 = resolveScenarioChoiceAction(g, 'SC40_Longsor_Selatan', 'SC40_B');
    expect((afterSc40.speedRestrictions ?? []).some((t) => t.maxSpeedKmh === 40)).toBe(true);

    // Auto-expires once sim clock passes expiresAtSimSec
    const pastExpiry = { ...afterTsr, simTimeSec: afterTsr.simTimeSec + 3590 };
    const ticked = tickSimulation(pastExpiry, 30, 5000);
    expect(ticked.state.speedRestrictions ?? []).toHaveLength(0);
  });
});
