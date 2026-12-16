import { describe, expect, it } from 'vitest';
import {
  BOGIE_LIST,
  FACILITY_LIST,
  SEAT_LAYOUT_CATALOG,
  formatTrainmark,
  getCustomPartForResearchComponent,
  getResearchRequirementForComponent,
  isBogieUnlocked,
  resolveEffectiveCarriageStats,
} from './carriageCustomization';
import { computeConsistMetrics } from './economy';
import {
  buyTrainsetAction,
  createNewGame,
  deleteCoachBlueprintAction,
  deleteCustomLiveryAction,
  saveCoachBlueprintAction,
  saveCustomLiveryAction,
} from './engine';
import type { CompanyProfile, CustomLivery } from './types';

const BASE_COMPANY: CompanyProfile = {
  name: 'PT Kereta Kustom',
  code: 'KKS',
  primaryColor: '#0064ad',
  accentColor: '#f37021',
  tempoMode: 'realistic',
  startingHub: 'west',
  createdAtRealMs: 1_700_000_000_000,
};

const sandbox = () => createNewGame({ ...BASE_COMPANY, gameMode: 'sandbox' });
const career = () => createNewGame({ ...BASE_COMPANY, gameMode: 'career' });

const SAMPLE_LIVERY: CustomLivery = {
  id: 'liv_test',
  name: 'Biru Laut',
  bodyColor: '#f5f7fa',
  roofColor: '#4b5563',
  primaryStripe: '#0064ad',
  accentStripe: '#f37021',
  pattern: 'wave',
  finish: 'painted',
  operatorText: 'KKS',
};

describe('carriage customization', () => {
  it('delivers newly bought trainsets in plain factory livery with trainmarks', () => {
    const state = buyTrainsetAction(sandbox(), {
      name: 'KA Polos',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
    });
    const ts = Object.values(state.trainsets).find((t) => t.name.startsWith('KA Polos'));
    expect(ts).toBeTruthy();
    expect(ts!.livery).toBe('plain');
    const marks = ts!.carriageConfigs!.map((c) => c?.trainmark);
    expect(marks[0]).toMatch(/^K3 0 26 01 [A-Z0-9]{2,4}$/);
    expect(marks[1]).toMatch(/^K3 0 26 02 /);
    expect(marks[2]).toMatch(/^P 0 26 01 /);
    expect(state.trainmarkSeq?.K3).toBe(2);
  });

  it('formats authentic trainmarks', () => {
    expect(formatTrainmark('K1_EXEC', 1, 'jakk')).toBe('K1 0 26 01 JAKK');
    expect(formatTrainmark('K3_STD', 12, 'BD')).toBe('K3 0 26 12 BD');
  });

  it('applies seat count, comfort and price from a custom configuration', () => {
    const base = resolveEffectiveCarriageStats('K3_STD');
    const custom = resolveEffectiveCarriageStats('K3_STD', {
      bogieId: 'bogie_k8',
      seatLayoutId: 'seat_k3_80',
      facilityIds: ['fac_power_socket'],
    });
    expect(base.seats).toBe(106);
    expect(custom.seats).toBe(SEAT_LAYOUT_CATALOG.seat_k3_80.seats);
    expect(custom.comfort).toBeGreaterThan(base.comfort);
    expect(custom.purchasePrice).toBeGreaterThan(base.purchasePrice);
    expect(custom.maxSpeedKmh).toBe(115);
  });

  it('charges the custom part delta on purchase', () => {
    const start = sandbox();
    const plain = buyTrainsetAction(start, {
      name: 'A',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD'],
    });
    const custom = buyTrainsetAction(start, {
      name: 'B',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD'],
      carriageConfigs: [{ bogieId: 'bogie_k8', seatLayoutId: 'seat_k3_80' }],
    });
    expect(start.cash - custom.cash).toBeGreaterThan(start.cash - plain.cash);
  });

  it('caps consist speed by the chosen bogie only when explicitly configured', () => {
    const legacy = computeConsistMetrics('CC206', ['K3_STD', 'K3_STD']);
    const capped = computeConsistMetrics('CC206', ['K3_STD', 'K3_STD'], 300, [
      { bogieId: 'bogie_k5' },
      null,
    ]);
    expect(capped.maxSpeedKmh).toBeLessThanOrEqual(100);
    expect(legacy.maxSpeedKmh).toBeGreaterThanOrEqual(capped.maxSpeedKmh);
  });

  it('links every custom part to an existing R&D component', () => {
    const ids = [
      ...BOGIE_LIST.map((b) => b.requiredComponentId),
      ...Object.values(SEAT_LAYOUT_CATALOG).map((s) => s.requiredComponentId),
      ...FACILITY_LIST.map((f) => f.requiredComponentId),
    ].filter((id): id is string => Boolean(id));
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      expect(getResearchRequirementForComponent(id)).not.toBeNull();
      expect(getCustomPartForResearchComponent(id)).not.toBeNull();
    }
  });

  it('locks advanced bogies behind research in career mode only', () => {
    expect(isBogieUnlocked(career(), 'bogie_k5')).toBe(true);
    expect(isBogieUnlocked(career(), 'bogie_k10')).toBe(false);
    expect(isBogieUnlocked(sandbox(), 'bogie_k10')).toBe(true);
  });

  it('saves and deletes custom liveries, resetting trainsets to plain', () => {
    let state = buyTrainsetAction(sandbox(), {
      name: 'KA Kustom',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD'],
    });
    state = saveCustomLiveryAction(state, SAMPLE_LIVERY);
    expect(state.customLiveries).toHaveLength(1);
    const tid = Object.values(state.trainsets).find((t) => t.name.startsWith('KA Kustom'))!.id;
    state = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [tid]: { ...state.trainsets[tid], livery: 'modern', customLiveryId: 'liv_test' },
      },
    };
    state = deleteCustomLiveryAction(state, 'liv_test');
    expect(state.customLiveries).toHaveLength(0);
    expect(state.trainsets[tid].livery).toBe('plain');
    expect(state.trainsets[tid].customLiveryId).toBeNull();
  });

  it('saves and deletes coach blueprints', () => {
    let state = saveCoachBlueprintAction(sandbox(), {
      id: 'bp_test',
      name: 'K3 Nyaman',
      baseSpecId: 'K3_STD',
      bogieId: 'bogie_k8',
      seatLayoutId: 'seat_k3_80',
      facilityIds: ['fac_power_socket'],
      livery: 'plain',
    });
    expect(state.coachBlueprints?.[0]?.name).toBe('K3 Nyaman');
    state = deleteCoachBlueprintAction(state, 'bp_test');
    expect(state.coachBlueprints).toHaveLength(0);
  });
});
