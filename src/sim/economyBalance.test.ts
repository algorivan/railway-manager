import { describe, expect, it } from 'vitest';
import { computeDailyConcessionLevy, getDuplicateRouteDemandMultiplier } from './economy';
import {
  acceptPsoContractAction,
  areCheatsAllowed,
  buyTrainsetAction,
  createNewGame,
  deployLocoToStationDepotAction,
  disbandTrainsetToInventoryAction,
  MAX_ACTIVE_PSO_CONTRACTS,
  setSalaryAndTrainingAction,
  updateTrainsetAction,
} from './engine';
import { migrateLoadedSave } from '../store/useGameStore';
import type { CompanyProfile, GameState, Route } from './types';

const M = 1_000_000_000;
const COMPANY: CompanyProfile = {
  name: 'Balance Test',
  code: 'BT',
  primaryColor: '#005a9c',
  accentColor: '#f37021',
  tempoMode: 'realistic',
  startingHub: 'west',
  gameMode: 'career',
  createdAtRealMs: 1_700_000_000_000,
};
const newGame = (gameMode: 'career' | 'sandbox' = 'career') =>
  createNewGame({ ...COMPANY, gameMode }, 1_700_000_000_000);

const CONSIST = { locoSpecId: 'CC201', carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'] };
const buy = (state: GameState) =>
  buyTrainsetAction(state, { name: 'Uji', ...CONSIST, quantity: 1, balaiYasaId: 'BY_MRI' });
const onlyTrain = (state: GameState) => Object.values(state.trainsets)[0];

function withWornTrain(state: GameState): GameState {
  const next = buy(state);
  const train = onlyTrain(next);
  return {
    ...next,
    trainsets: {
      [train.id]: {
        ...train,
        condition: 31,
        totalKm: 14_000,
        maintenance: { ...train.maintenance!, periodicEffectiveKm: 14_000, paEffectiveKm: 14_000 },
      },
    },
  };
}

describe('economy balance', () => {
  it('allows cheats in Sandbox only, and treats saves without a mode as Career', () => {
    expect(areCheatsAllowed(newGame('sandbox'))).toBe(true);
    expect(areCheatsAllowed(newGame('career'))).toBe(false);
    expect(areCheatsAllowed({ company: { ...COMPANY, gameMode: undefined } })).toBe(false);
  });

  it('limits PSO contracts so day one no longer pays more than the starting cash', () => {
    const start = newGame();
    let state = start;
    for (const id of Object.keys(state.psoContracts)) state = acceptPsoContractAction(state, id);
    const active = Object.values(state.psoContracts).filter((c) => c.active);
    expect(active).toHaveLength(MAX_ACTIVE_PSO_CONTRACTS);
    expect(state.cash - start.cash).toBeLessThanOrEqual(6 * M);
  });

  it('keeps extra contracts of an old save active', () => {
    const state = newGame();
    const ids = Object.keys(state.psoContracts);
    const old: GameState = {
      ...state,
      psoContracts: Object.fromEntries(
        ids.map((id, i) => [id, { ...state.psoContracts[id], active: i < 5 }])
      ),
    };
    expect(acceptPsoContractAction(old, ids[6])).toBe(old);
    expect(Object.values(old.psoContracts).filter((c) => c.active)).toHaveLength(5);
  });

  it('loads an old save: signed contracts keep their terms, unsigned ones get the new terms', () => {
    const old = structuredClone(newGame());
    const [signed, unsigned] = Object.values(old.psoContracts);
    Object.assign(signed, { active: true, upfrontGrant: 10 * M, completionBonus: 5 * M });
    Object.assign(unsigned, { upfrontGrant: 10 * M, completionBonus: 6 * M });
    const cash = old.cash;
    const loaded = migrateLoadedSave(old);
    expect(loaded.cash).toBe(cash);
    expect(loaded.psoContracts[signed.id]).toMatchObject({ active: true, completionBonus: 5 * M });
    expect(loaded.psoContracts[unsigned.id]).toMatchObject({
      upfrontGrant: 3 * M,
      completionBonus: 13 * M,
    });
  });

  it('keeps wear when a train is taken apart and rebuilt', () => {
    const worn = withWornTrain(newGame());
    const stored = disbandTrainsetToInventoryAction(worn, onlyTrain(worn).id);
    const rebuilt = buy(stored);
    expect(rebuilt.cash).toBe(stored.cash);
    expect(onlyTrain(rebuilt).condition).toBe(31);
    expect(onlyTrain(rebuilt).maintenance?.paEffectiveKm).toBe(14_000);
    expect(rebuilt.depotInventory?.locoWear).toBeUndefined();
  });

  it('keeps wear when the locomotive is swapped out and back in', () => {
    const worn = withWornTrain(newGame('sandbox'));
    const id = onlyTrain(worn).id;
    const swapped = updateTrainsetAction(worn, id, { locoSpecId: 'CC203' });
    expect(onlyTrain(swapped).condition).toBe(100);
    const back = updateTrainsetAction(swapped, id, { locoSpecId: 'CC201' });
    expect(onlyTrain(back).condition).toBe(31);
  });

  it('uses fresh stock before used stock, also for depots saved before wear was tracked', () => {
    const worn = withWornTrain(newGame());
    const stored = disbandTrainsetToInventoryAction(worn, onlyTrain(worn).id);
    const mixed: GameState = {
      ...stored,
      depotInventory: { ...stored.depotInventory!, locomotives: { CC201: 2 } },
    };
    expect(onlyTrain(buy(mixed)).condition).toBe(100);
    const legacy: GameState = {
      ...stored,
      depotInventory: { locomotives: { CC201: 1 }, carriages: { K3_STD: 2, P_POWER: 1 } },
    };
    expect(onlyTrain(buy(legacy)).condition).toBe(100);
  });

  it('charges a service before a used locomotive becomes a station spare', () => {
    const worn = withWornTrain(newGame());
    const stored = disbandTrainsetToInventoryAction(worn, onlyTrain(worn).id);
    const depot = Object.values(stored.stations).find((s) => s.unlocked && s.id === 'BD')!;
    const next = deployLocoToStationDepotAction(stored, 'CC201', depot.id);
    expect(next.cash).toBeLessThan(stored.cash);
    expect(next.locoRepairQueue).toHaveLength(1);
    expect(Object.keys(next.stationLocoDepots ?? {})).toHaveLength(0);
  });

  it('gives the same morale for one raise and for many small ones', () => {
    const start = { ...newGame(), staff: { ...newGame().staff, morale: 60 } };
    let small = start;
    for (let i = 1; i <= 10; i++) small = setSalaryAndTrainingAction(small, 1 + i / 100, 1);
    const big = setSalaryAndTrainingAction(start, 1.1, 1);
    expect(big.staff.morale).toBeCloseTo(63, 5);
    expect(small.staff.morale).toBeCloseTo(big.staff.morale, 5);
    expect(setSalaryAndTrainingAction(big, 1, 1).staff.morale).toBeLessThan(start.staff.morale);
  });

  it('shares passengers between copies of a route in either direction', () => {
    const route = (id: string, stationIds: string[], active = true) =>
      ({ id, stationIds, active }) as unknown as Route;
    const a = route('a', ['GMR', 'BD']);
    const share = (...others: Route[]) =>
      getDuplicateRouteDemandMultiplier(
        { routes: Object.fromEntries([a, ...others].map((r) => [r.id, r])) },
        a
      );
    expect(share()).toBe(1);
    expect(share(route('b', ['GMR', 'SGU']), route('c', ['GMR', 'BD'], false))).toBe(1);
    expect(share(route('b', ['BD', 'GMR']))).toBeCloseTo(0.732, 3);
  });

  it('charges the concession levy per bracket and never on small profits or losses', () => {
    expect(computeDailyConcessionLevy(-5 * M)).toBe(0);
    expect(computeDailyConcessionLevy(3 * M)).toBe(0);
    expect(computeDailyConcessionLevy(8 * M)).toBe(0.5 * M);
    expect(computeDailyConcessionLevy(20 * M)).toBe(3.14 * M);
    expect(computeDailyConcessionLevy(60 * M)).toBe(20.04 * M);
  });
});
