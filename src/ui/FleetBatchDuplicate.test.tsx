import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  buyRollingStockToInventoryAction,
  buyTrainsetAction,
  createNewGame,
  duplicateTrainsetAction,
  getBatchTrainsetBuildCostBreakdown,
  getDepotInventory,
} from '../sim/engine';
import type { GameState } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { FleetPanel } from './FleetPanel';
import { TrainSideDrawer } from './TrainSideDrawer';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

function makeSandboxGame(): GameState {
  const g = createNewGame(
    {
      name: 'PT Nusantara Rail',
      code: 'NRT',
      primaryColor: '#005a9c',
      accentColor: '#f37021',
      tempoMode: 'realistic',
      startingHub: 'west',
      gameMode: 'sandbox',
      createdAtRealMs: 1_700_000_000_000,
    },
    7
  );
  return { ...g, cash: 500_000_000_000, tutorialStep: 'done' };
}

describe('Trainset Batch Purchase & Duplicate Feature', () => {
  it('buys multiple trainsets atomically with accurate depot inventory reuse and sequential naming', () => {
    let g = makeSandboxGame();
    // Seed 1 spare CC201 and 2 spare K3_STD in depot inventory
    g = buyRollingStockToInventoryAction(g, 'loco', 'CC201');
    g = buyRollingStockToInventoryAction(g, 'carriage', 'K3_STD');
    g = buyRollingStockToInventoryAction(g, 'carriage', 'K3_STD');

    const consist = ['K3_STD', 'K3_STD', 'P_POWER'];
    const singleCost = getBatchTrainsetBuildCostBreakdown(g, 'CC201', consist, 1);
    const batch3Cost = getBatchTrainsetBuildCostBreakdown(g, 'CC201', consist, 3);

    // Unit 1 reuses depot spare loco + 2 K3_STD; units 2-3 pay full cash
    expect(batch3Cost.usedInventoryLocos).toBe(1);
    expect(batch3Cost.usedInventoryCarriages).toBe(2);
    expect(batch3Cost.cashCost).toBeGreaterThan(singleCost.cashCost * 2);
    expect(batch3Cost.cashCost).toBeLessThan(batch3Cost.grossCost);

    const cashBefore = g.cash;
    const bought = buyTrainsetAction(g, {
      name: 'Trainset 01',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: consist,
      quantity: 3,
    });

    const list = Object.values(bought.trainsets);
    expect(list).toHaveLength(3);
    expect(list.map((t) => t.name)).toEqual(['Trainset 01', 'Trainset 02', 'Trainset 03']);
    expect(new Set(list.map((t) => t.code)).size).toBe(3);
    expect(bought.cash).toBe(cashBefore - batch3Cost.cashCost);
    expect(getDepotInventory(bought).locomotives['CC201'] ?? 0).toBe(0);
    expect(getDepotInventory(bought).carriages['K3_STD'] ?? 0).toBe(0);

    // Rejects atomically when cash is insufficient for full batch
    const poor = { ...g, cash: singleCost.cashCost + 1_000 };
    const rejected = buyTrainsetAction(poor, {
      name: 'KA Gagal',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: consist,
      quantity: 3,
    });
    expect(rejected).toBe(poor);
    expect(Object.keys(rejected.trainsets)).toHaveLength(0);
  });

  it('duplicates an existing trainset with identical consist, livery, and dining menu', () => {
    let g = makeSandboxGame();
    g = buyTrainsetAction(g, {
      name: 'KA Argo Parahyangan',
      livery: 'stainless',
      locoSpecId: 'CC203',
      carriageSpecIds: ['K1_GEN2', 'K1_GEN2', 'M1_DINING', 'P_POWER'],
    });
    const srcId = Object.keys(g.trainsets)[0];
    g.trainsets[srcId] = {
      ...g.trainsets[srcId],
      diningMenuItemIds: ['nasi_goreng_parahyangan', 'kopi_susu_kereta'],
    };

    // Duplicate 2 copies at once
    const afterDup = duplicateTrainsetAction(g, srcId, 2);
    const all = Object.values(afterDup.trainsets);
    expect(all).toHaveLength(3);
    const clones = all.filter((t) => t.id !== srcId);
    expect(clones).toHaveLength(2);
    expect(clones.map((c) => c.name)).toEqual([
      'KA Argo Parahyangan #2',
      'KA Argo Parahyangan #3',
    ]);
    for (const c of clones) {
      expect(c.livery).toBe('stainless');
      expect(c.locoSpecId).toBe('CC203');
      expect(c.carriageSpecIds).toEqual(['K1_GEN2', 'K1_GEN2', 'M1_DINING', 'P_POWER']);
      expect(c.diningMenuItemIds).toEqual(['nasi_goreng_parahyangan', 'kopi_susu_kereta']);
      expect(c.status).toBe('parked');
      expect(c.routeId).toBeNull();
    }
  });

  it('renders amount -/+ stepper in assembly UI and Duplicate button in FleetPanel Detail & TrainSideDrawer', () => {
    let g = makeSandboxGame();
    // 1. Assembly tab (no trainsets yet -> defaults to builder tab) shows amount -/+ stepper beside buy
    const builderStore = {
      game: g,
      activePanel: 'fleet',
      fleetInitialTab: 'builder',
      fleetInitialBalaiYasaId: null,
      fleetInitialTrainId: null,
      fleetAssignmentTarget: null,
      clearFleetInitialState: () => {},
      clearFleetAssignmentTarget: () => {},
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((sel) => sel(builderStore));

    const builderHtml = renderToStaticMarkup(<FleetPanel />);
    expect(builderHtml).toContain('aria-label="Jumlah beli trainset"');
    expect(builderHtml).toContain('aria-label="Kurangi jumlah trainset"');
    expect(builderHtml).toContain('aria-label="Tambah jumlah trainset"');
    // Side-view card thumbnails fill placeholder boxes & Edit Livery / Kustom options are hidden
    expect(builderHtml).toContain('data-view="side-card"');
    expect(builderHtml).not.toContain('Editor Livery');
    expect(builderHtml).not.toContain('Kustomisasi Bogie');
    expect(builderHtml).not.toContain('saturate(');

    // 2. FleetPanel detail dropdown and TrainSideDrawer both expose Duplicate button
    g = buyTrainsetAction(g, {
      name: 'KA Uji Duplikat',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
    });
    const tid = Object.keys(g.trainsets)[0];

    const detailStore = {
      ...builderStore,
      game: g,
      fleetInitialTab: 'list',
      fleetInitialTrainId: tid,
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((sel) => sel(detailStore));
    const detailHtml = renderToStaticMarkup(<FleetPanel />);
    expect(detailHtml).toContain('Duplikat');

    const drawerStore = {
      game: g,
      activePanel: null,
      selectedTrainId: tid,
      followTrainId: null,
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((sel) => sel(drawerStore));
    const drawerHtml = renderToStaticMarkup(<TrainSideDrawer />);
    expect(drawerHtml).toContain('aria-label="Duplikat trainset"');
  });
});
