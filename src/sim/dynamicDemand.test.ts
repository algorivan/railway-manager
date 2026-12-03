import { describe, expect, it } from 'vitest';
import {
  classifyStationArchetype,
  estimateSegmentBoarding,
  evaluateRouteDynamicDemand,
  getContextualTimeDemand,
  getRecommendedFares,
  getReputationDemandMultiplier,
  getStationDynamicDemand,
} from './economy';
import {
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  evaluateCorridorSupplyDemand,
} from './engine';

function makeGame() {
  return createNewGame(
    {
      name: 'PT Sepur Dinamis',
      code: 'PSD',
      primaryColor: '#184a8c',
      accentColor: '#d9381e',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    101
  );
}

describe('Dynamic Demand Engine (Relation, Station, Time-of-Day, Day-of-Week & Reputation)', () => {
  it('differentiates station archetypes and time/weekday curves (Commuter vs Tourism vs Airport vs Long-Haul)', () => {
    const game = makeGame();
    expect(classifyStationArchetype(game.stations['MRI'])).toBe('commuter');
    expect(classifyStationArchetype(game.stations['BD'])).toBe('tourism');
    expect(classifyStationArchetype(game.stations['BST'])).toBe('airport');
    expect(classifyStationArchetype(game.stations['GMR'])).toBe('intercity');

    // Day 0 = Senin, Day 5 = Sabtu
    const monMorningSec = 7 * 3600; // Sen 07:00
    const monNightSec = 2 * 3600; // Sen 02:00
    const satMorningSec = 5 * 86400 + 10 * 3600; // Sab 10:00
    const monMiddaySec = 10 * 3600; // Sen 10:00

    // Commuter hub surges on weekday rush morning vs late night
    const mriRush = getStationDynamicDemand(game.stations['MRI'], monMorningSec, 50);
    const mriNight = getStationDynamicDemand(game.stations['MRI'], monNightSec, 50);
    expect(mriRush.effectiveDailyDemand).toBeGreaterThan(mriNight.effectiveDailyDemand * 4);
    expect(mriRush.breakdown.windowLabel).toBe('Rush Pagi');

    // Tourism/Highland station surges on Saturday weekend vs Monday midday
    const bdSat = getStationDynamicDemand(game.stations['BD'], satMorningSec, 50);
    const bdMon = getStationDynamicDemand(game.stations['BD'], monMiddaySec, 50);
    expect(bdSat.effectiveDailyDemand).toBeGreaterThan(bdMon.effectiveDailyDemand * 1.25);
    expect(bdSat.breakdown.isWeekend).toBe(true);

    // Airport surges during early morning flight window
    const bstEarly = getContextualTimeDemand(5.5 * 3600, 'airport');
    expect(bstEarly.timeMultiplier).toBeGreaterThanOrEqual(1.4);

    // Long-haul intercity (>320 km) gets strong Night Train boost at 20:00
    const longHaulNight = getContextualTimeDemand(20 * 3600, 'intercity', 720);
    expect(longHaulNight.timeMultiplier).toBeGreaterThanOrEqual(1.4);
    expect(longHaulNight.windowLabel).toBe('KA Malam Prima');
  });

  it('scales station demand, corridor demand, and live segment boarding strongly by operator reputation', () => {
    // Baseline rep = 50 -> 1.0x across all classes
    expect(getReputationDemandMultiplier(50, 'economy')).toBe(1);
    expect(getReputationDemandMultiplier(50, 'executive')).toBe(1);
    expect(getReputationDemandMultiplier(50, 'luxury')).toBe(1);

    // Luxury & Executive are more sensitive to reputation than Economy
    expect(getReputationDemandMultiplier(95, 'luxury')).toBeGreaterThan(
      getReputationDemandMultiplier(95, 'executive')
    );
    expect(getReputationDemandMultiplier(95, 'executive')).toBeGreaterThan(
      getReputationDemandMultiplier(95, 'economy')
    );
    expect(getReputationDemandMultiplier(15, 'luxury')).toBeLessThan(
      getReputationDemandMultiplier(15, 'economy')
    );

    let game = makeGame();
    game = { ...game, cash: 80_000_000_000, tutorialStep: 'done' };
    game = buyTrainsetAction(game, {
      name: 'KA Parahyangan Dinamis',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K3_EKO', 'K3_EKO', 'K1_EXEC', 'K1_EXEC', 'K1_EXEC', 'K1_LUXURY', 'K1_LUXURY', 'P_POWER'],
    });
    game = createRouteAction(game, {
      name: 'KA Parahyangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });

    const train = Object.values(game.trainsets)[0];
    const route = Object.values(game.routes)[0];
    const segId = route.segmentIds[0];
    const segKm = game.segments[segId].distanceKm;

    // Compare low reputation (20) vs high reputation (92) on same route & non-saturated off-peak hour (Mon 02:00)
    const monOffPeakSec = 2 * 3600;
    const lowRepState = { ...game, simTimeSec: monOffPeakSec, reputation: 20 };
    const highRepState = { ...game, simTimeSec: monOffPeakSec, reputation: 92 };

    const lowCorridor = evaluateCorridorSupplyDemand(lowRepState, route.stationIds);
    const highCorridor = evaluateCorridorSupplyDemand(highRepState, route.stationIds);
    expect(highCorridor.dailyDemandPax).toBeGreaterThan(lowCorridor.dailyDemandPax * 1.4);

    const lowBoard = estimateSegmentBoarding(lowRepState, train, route, segId, segKm);
    const highBoard = estimateSegmentBoarding(highRepState, train, route, segId, segKm);
    expect(highBoard.dynamicDemandMultiplier).toBeGreaterThan(lowBoard.dynamicDemandMultiplier * 1.4);
    expect(highBoard.ticketRevenue).toBeGreaterThan(lowBoard.ticketRevenue * 1.35);
    expect(highBoard.luxuryBoarded).toBeGreaterThan(lowBoard.luxuryBoarded);
  });

  it('applies corridor saturation when multiple active routes overlap on the same segment', () => {
    let game = makeGame();
    game = { ...game, tutorialStep: 'done' };
    game = createRouteAction(game, {
      name: 'Parahyangan 1',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    const r1 = Object.values(game.routes)[0];
    const singleDyn = evaluateRouteDynamicDemand(game, r1, r1.segmentIds[0], 8 * 3600);
    expect(singleDyn.saturationMultiplier).toBe(1);

    game = createRouteAction(game, {
      name: 'Parahyangan 2',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    game = createRouteAction(game, {
      name: 'Parahyangan 3',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    const crowdedDyn = evaluateRouteDynamicDemand(game, r1, r1.segmentIds[0], 8 * 3600);
    expect(crowdedDyn.saturationMultiplier).toBeLessThan(0.85);
  });
});
