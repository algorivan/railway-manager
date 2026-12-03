import { describe, expect, it } from 'vitest';
import {
  ALL_44_SCENARIOS,
  DYNAMIC_SCENARIOS,
  DYNAMIC_SCENARIO_SCENES,
  evaluateDynamicScenarioTrigger,
  type ScenarioEvalContext,
} from './scenarioEvents';
import {
  buyTrainsetAction,
  createNewGame,
  resolveScenarioChoiceAction,
  triggerScenarioAction,
} from './engine';

function makeDoneGame() {
  const base = createNewGame(
    {
      name: 'PT Sepur Nusantara',
      code: 'PSN',
      primaryColor: '#184a8c',
      accentColor: '#d9381e',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    42
  );
  return { ...base, tutorialStep: 'done' as const };
}

function makeBaseCtx(overrides: Partial<ScenarioEvalContext> = {}): ScenarioEvalContext {
  return {
    day: 2,
    hour: 10,
    hasLossRoute: false,
    hasIdleTrain3h: false,
    hasOverpricedRoute: false,
    hasUnassignedRoute: false,
    hasCrewShortage: false,
    hasDiningCar: false,
    hasLuxuryOrExecCar: false,
    ...overrides,
  };
}

describe('44 Twine Scenarios Catalog & Dynamic Engine', () => {
  it('contains exactly 44 unique scenarios (1..10 tutorial + 11..44 dynamic) with valid Twine dialogue & outcomes', () => {
    expect(ALL_44_SCENARIOS).toHaveLength(44);
    expect(DYNAMIC_SCENARIOS).toHaveLength(34);

    const nums = ALL_44_SCENARIOS.map((s) => s.number);
    expect(nums).toEqual(Array.from({ length: 44 }, (_, i) => i + 1));

    for (const sc of DYNAMIC_SCENARIOS) {
      const scene = DYNAMIC_SCENARIO_SCENES[sc.id];
      expect(scene, `Missing Twine passage for #${sc.number} ${sc.id}`).toBeDefined();
      expect(scene.turns.length).toBeGreaterThanOrEqual(1);
      expect(scene.choices.length).toBe(sc.choiceEffects.length);

      for (const eff of sc.choiceEffects) {
        const outcome = DYNAMIC_SCENARIO_SCENES[eff.outcomeSceneId];
        expect(
          outcome,
          `Missing Twine outcome passage ${eff.outcomeSceneId} for ${sc.id}`
        ).toBeDefined();
        expect(outcome.turns.length).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('triggers urgent scenarios by live GameState priority and enforces cooldowns', () => {
    const base = makeDoneGame();
    const withTrain = buyTrainsetAction(base, {
      name: 'KA Argo',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
      livery: 'modern',
    });
    const lowFuelState = {
      ...withTrain,
      fuel: { ...withTrain.fuel, currentLiters: 500, maxCapacityLiters: 10_000 },
    };

    const match = evaluateDynamicScenarioTrigger(lowFuelState, makeBaseCtx());
    expect(match?.id).toBe('SC12_Solar_Kritis');

    // After triggering, activeScenarioId blocks duplicate trigger
    const active = triggerScenarioAction(lowFuelState, 'SC12_Solar_Kritis');
    expect(active.activeScenarioId).toBe('SC12_Solar_Kritis');
    expect(evaluateDynamicScenarioTrigger(active, makeBaseCtx())).toBeNull();
  });

  it('applies real cash, reputation, fuel, and train repair effects when resolving a scenario choice', () => {
    const base = makeDoneGame();
    const withTrain = buyTrainsetAction(base, {
      name: 'KA Express',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
      livery: 'modern',
    });
    const tid = Object.keys(withTrain.trainsets)[0];
    const withBroken = {
      ...withTrain,
      activeScenarioId: 'SC11_Overheat',
      trainsets: {
        ...withTrain.trainsets,
        [tid]: {
          ...withTrain.trainsets[tid],
          status: 'breakdown' as const,
          condition: 22,
          timerSimSec: 1200,
        },
      },
    };

    const afterA = resolveScenarioChoiceAction(withBroken, 'SC11_Overheat', 'SC11_A');
    expect(afterA.activeScenarioId).toBeNull();
    expect(afterA.cash).toBe(withBroken.cash - 2_000_000_000);
    expect(afterA.reputation).toBe(Math.min(100, withBroken.reputation + 2));
    expect(afterA.trainsets[tid].status).toBe('running');
    expect(afterA.trainsets[tid].condition).toBeGreaterThanOrEqual(92);

    const afterFuel = resolveScenarioChoiceAction(
      { ...base, fuel: { ...base.fuel, currentLiters: 1_000, maxCapacityLiters: 15_000 } },
      'SC12_Solar_Kritis',
      'SC12_A'
    );
    expect(afterFuel.fuel.currentLiters).toBe(4_000);
    expect(afterFuel.cash).toBe(base.cash - 45_000_000);
  });
});
