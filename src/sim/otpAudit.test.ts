import { describe, expect, it } from 'vitest';
import { getRecommendedFares } from './economy';
import {
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  computeRollingOtpPercent,
  createNewGame,
  createRouteAction,
  getOtpBreakdownSummary,
  getRecommendedGapekaPreset,
  repairBreakdownAction,
  scoreTripOtp,
  tickSimulation,
  updateRouteScheduleAction,
} from './engine';
import type { OtpTripRecord } from './types';

function makeCareerState(seed = 12345) {
  let g = createNewGame(
    {
      name: 'Audit OTP Rail',
      code: 'OTP',
      primaryColor: '#005a9c',
      accentColor: '#ec7d00',
      tempoMode: 'easy',
      startingHub: 'west',
      gameMode: 'career',
      createdAtRealMs: 0,
    },
    0,
    seed
  );
  g = { ...g, tutorialStep: 'done' };
  g = buyFuelAction(g, 55_000);
  return g;
}

describe('Rolling-Window OTP Core Mechanism Audit & Regression Tests', () => {
  it('keeps OTP >= 90% during a 72h healthy tutorial run on GMR-BD even under peak overcrowding (no per-stop drain)', () => {
    let g = makeCareerState();
    g = buyTrainsetAction(g, {
      name: 'KA Parahyangan 1',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'KA Parahyangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    const tid = Object.keys(g.trainsets)[0];
    const rid = Object.keys(g.routes)[0];
    const preset = getRecommendedGapekaPreset(g.routes[rid].totalDistanceKm, 'balanced');
    g = updateRouteScheduleAction(g, rid, preset);
    g = assignTrainsetToRouteAction(g, tid, rid);

    // Run 72 sim hours in 1-minute steps (realistic gameplay ticks)
    for (let m = 1; m <= 72 * 60; m++) {
      if (g.fuel.currentLiters < 10_000) g = buyFuelAction(g, 40_000);
      const res = tickSimulation(g, 60, m * 1000);
      g = res.state;
      if (g.trainsets[tid].status === 'breakdown') {
        g = repairBreakdownAction(g, tid);
      }
    }

    const summary = getOtpBreakdownSummary(g);
    expect(g.totalTripsCompleted).toBeGreaterThanOrEqual(4);
    expect(summary.ontimeCount).toBeGreaterThanOrEqual(4);
    // Previously this dropped from 92% -> 83.8% in 3 days and stuck at 40% over 2 weeks!
    expect(g.otpPercent).toBeGreaterThanOrEqual(92);
  }, 15_000);

  it('recovers a legacy save stuck at 40% OTP back above 70% within 4-6 consecutive on-time trips', () => {
    const legacyBaseline = 40;
    const history: OtpTripRecord[] = [];
    for (let i = 1; i <= 4; i++) {
      history.push({
        id: `trip_${i}`,
        simTimeSec: i * 3600,
        trainsetId: 'TS_1',
        trainName: 'KA Argo',
        routeName: 'GMR-BD',
        delayMin: 0,
        score: 100,
        outcome: 'ontime',
        reason: 'Tiba tepat waktu',
      });
    }
    const otpAfter4 = computeRollingOtpPercent(history, legacyBaseline);
    expect(otpAfter4).toBeGreaterThanOrEqual(70);

    // Fill 20-trip rolling window -> converges cleanly to 99% (no permanent scar from old 40%)
    for (let i = 5; i <= 20; i++) {
      history.push({
        id: `trip_${i}`,
        simTimeSec: i * 3600,
        trainsetId: 'TS_1',
        trainName: 'KA Argo',
        routeName: 'GMR-BD',
        delayMin: 0,
        score: 100,
        outcome: 'ontime',
        reason: 'Tiba tepat waktu',
      });
    }
    expect(computeRollingOtpPercent(history, legacyBaseline)).toBe(99);
  });

  it('penalizes genuine delays & incidents accurately and allows full recovery once fixed', () => {
    expect(scoreTripOtp(0, true, 30).score).toBe(100);
    expect(scoreTripOtp(12, true, 30).score).toBe(60);
    expect(scoreTripOtp(30, true, 30).score).toBe(25);
    expect(scoreTripOtp(55, true, 30).score).toBe(0);

    const history: OtpTripRecord[] = [];
    // 6 bad incidents / major delays -> OTP drops well below 60%
    for (let i = 0; i < 6; i++) {
      history.push({
        id: `bad_${i}`,
        simTimeSec: i * 3600,
        trainsetId: 'TS_1',
        trainName: 'KA Telat',
        routeName: 'GMR-BD',
        delayMin: 60,
        score: 0,
        outcome: 'incident',
        reason: 'BLB / Gangguan',
      });
    }
    expect(computeRollingOtpPercent(history, 92)).toBeLessThan(45);

    // Fix operations: 14 consecutive on-time trips push bad records out / raise rolling average > 70%
    for (let i = 0; i < 14; i++) {
      history.push({
        id: `good_${i}`,
        simTimeSec: (10 + i) * 3600,
        trainsetId: 'TS_1',
        trainName: 'KA Tepat',
        routeName: 'GMR-BD',
        delayMin: 2,
        score: 100,
        outcome: 'ontime',
        reason: 'Tiba tepat waktu',
      });
    }
    expect(computeRollingOtpPercent(history, 92)).toBeGreaterThanOrEqual(70);
  });

  it('does not double-penalize OTP per minute while waiting in waiting_signal (accumulates delayMin only)', () => {
    let g = makeCareerState();
    g = buyTrainsetAction(g, {
      name: 'KA Silang 1',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    g = buyTrainsetAction(g, {
      name: 'KA Silang 2',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'KA GMR-BD',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    const [t1, t2] = Object.keys(g.trainsets);
    const rid = Object.keys(g.routes)[0];
    g = assignTrainsetToRouteAction(g, t1, rid);
    g = assignTrainsetToRouteAction(g, t2, rid);

    // Put t1 in waiting_signal blocked by t2 on single-track segment SEG_PWK_CA
    const segIdx = g.routes[rid].segmentIds.indexOf('SEG_PWK_CA');
    expect(segIdx).toBeGreaterThanOrEqual(0);
    g = {
      ...g,
      otpPercent: 90,
      trainsets: {
        ...g.trainsets,
        [t1]: {
          ...g.trainsets[t1],
          status: 'waiting_signal',
          direction: 1,
          currentSegmentIndex: segIdx,
          segmentProgress: 0,
          delayMin: 0,
        },
        [t2]: {
          ...g.trainsets[t2],
          status: 'running',
          direction: -1,
          currentSegmentIndex: segIdx,
          segmentProgress: 0.4,
          fuelLiters: 2500,
        },
      },
    };

    const res = tickSimulation(g, 300, 1000); // 5 minutes held at signal
    expect(res.state.trainsets[t1].delayMin).toBeGreaterThan(0);
    // OTP must NOT drain per minute during signal hold (scored once at terminus arrival!)
    expect(res.state.otpPercent).toBe(90);
  });
});
