import { describe, expect, it } from 'vitest';
import { getRecommendedFares } from './economy';
import {
  applySpeedRestrictionAction,
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  computeSegmentMaxBendDeg,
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
  it('enforces mountain contour cap and sharp curve speed zones inside curved middle section', () => {
    const g = makeBase();
    const mountainSeg = Object.values(g.segments).find((s) => s.grade === 'mountain');
    expect(mountainSeg).toBeDefined();

    const mInfo = getSegmentEffectiveSpeedLimit(g, mountainSeg!.id, 0.05);
    expect(mInfo.effectiveLimitKmh).toBeLessThanOrEqual(75);
    expect(mInfo.restrictionKind).toBe('mountain');

    // Synthetic sharp-bend segment (90-degree curve)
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
