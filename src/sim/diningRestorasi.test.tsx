import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  DINING_MENU_ITEMS,
  DINING_VENDORS,
  DINING_VENDOR_BY_ID,
  STARTER_DINING_VENDOR_ID,
  computeLegDiningSales,
  computeTrainDiningSummary,
  getDailyDiningVendorFees,
  getTrainDiningCapacity,
} from './diningCatalog';
import { estimateSegmentBoarding, getRecommendedFares } from './economy';
import {
  applyDiningPresetToTrainsetAction,
  buyFuelAction,
  buyTrainsetAction,
  cancelDiningVendorAction,
  createNewGame,
  createRouteAction,
  setTrainsetDiningMenuAction,
  signDiningVendorAction,
  tickSimulation,
  toggleTrainsetDiningItemAction,
} from './engine';
import type { GameState } from './types';
import { useGameStore } from '../store/useGameStore';
import { DiningVendorHub, TrainDiningMenuEditor } from '../ui/DiningRestorasiPanel';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

function makeDiningTestGame(): GameState {
  let g = createNewGame(
    {
      name: 'PT Sepur Nusantara',
      code: 'SN',
      primaryColor: '#005a9c',
      accentColor: '#ec7d00',
      tempoMode: 'realistic',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    2026
  );
  g = { ...g, cash: 50_000_000_000, tutorialStep: 'done' };
  g = buyFuelAction(g, 15_000);
  // Train 1: Full M1_DINING (6 slots)
  g = buyTrainsetAction(g, {
    name: 'KA Argo Parahyangan',
    livery: 'modern',
    locoSpecId: 'CC203',
    carriageSpecIds: ['K3_STD', 'K1_EXEC', 'K1_EXEC', 'M1_DINING', 'P_POWER'],
  });
  // Train 2: Hybrid MP_DINING_POWER (4 slots)
  g = buyTrainsetAction(g, {
    name: 'KA Cikuray Hybrid',
    livery: 'stainless',
    locoSpecId: 'CC201',
    carriageSpecIds: ['K3_STD', 'K3_STD', 'MP_DINING_POWER'],
  });
  // Train 3: No dining car (0 slots)
  g = buyTrainsetAction(g, {
    name: 'KA Lokal Tanpa Makan',
    livery: 'modern',
    locoSpecId: 'CC201',
    carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
  });
  g = createRouteAction(g, {
    name: 'KA Parahyangan',
    fromId: 'GMR',
    toId: 'BD',
    fares: getRecommendedFares(175),
  });
  return g;
}

describe('Restorasi Kereta Makan — Local Vendor Partnerships & Per-Trainset Menus', () => {
  it('enforces M1 vs MP1 menu slot limits, vendor partnerships, independent trainset menus & cancellation cleanup', () => {
    let g = makeDiningTestGame();
    const trains = Object.values(g.trainsets);
    const fullDiningTrain = trains.find((t) => t.name === 'KA Argo Parahyangan')!;
    const hybridDiningTrain = trains.find((t) => t.name === 'KA Cikuray Hybrid')!;
    const noDiningTrain = trains.find((t) => t.name === 'KA Lokal Tanpa Makan')!;

    expect(getTrainDiningCapacity(fullDiningTrain.carriageSpecIds)).toBe(6);
    expect(getTrainDiningCapacity(hybridDiningTrain.carriageSpecIds)).toBe(4);
    expect(getTrainDiningCapacity(noDiningTrain.carriageSpecIds)).toBe(0);

    // Starter vendor active by default; unpartnered items rejected
    expect(g.dining?.partneredVendorIds).toEqual([STARTER_DINING_VENDOR_ID]);
    const rejectedBeforePartner = toggleTrainsetDiningItemAction(
      g,
      fullDiningTrain.id,
      'kenangan_mantan'
    );
    expect(rejectedBeforePartner).toBe(g);

    // Partner with Kopi Kenangan, Bakmi GM, and RM Sederhana
    const cashBefore = g.cash;
    const repBefore = g.reputation;
    g = signDiningVendorAction(g, 'kopi_kenangan');
    g = signDiningVendorAction(g, 'bakmi_gm');
    g = signDiningVendorAction(g, 'rm_sederhana');

    const expectedFees =
      DINING_VENDOR_BY_ID.kopi_kenangan.partnershipFee +
      DINING_VENDOR_BY_ID.bakmi_gm.partnershipFee +
      DINING_VENDOR_BY_ID.rm_sederhana.partnershipFee;
    expect(g.cash).toBe(cashBefore - expectedFees);
    expect(g.reputation).toBeGreaterThan(repBefore);
    expect(g.dining?.partneredVendorIds).toEqual(
      expect.arrayContaining(['reska_dapur', 'kopi_kenangan', 'bakmi_gm', 'rm_sederhana'])
    );

    // Configure distinct menus per trainset
    g = setTrainsetDiningMenuAction(g, fullDiningTrain.id, [
      'sederhana_rendang',
      'bakmigm_spesial',
      'kenangan_mantan',
      'kenangan_croissant',
      'bakmigm_pangsit',
      'sederhana_teh_talua',
      'teh_manis_hangat', // 7th item exceeds M1 6-slot cap and must be trimmed
    ]);
    expect(g.trainsets[fullDiningTrain.id].diningMenuItemIds).toHaveLength(6);

    g = applyDiningPresetToTrainsetAction(g, hybridDiningTrain.id, 'hemat');
    expect(g.trainsets[hybridDiningTrain.id].diningMenuItemIds).toHaveLength(4);
    expect(g.trainsets[hybridDiningTrain.id].diningMenuItemIds).not.toEqual(
      g.trainsets[fullDiningTrain.id].diningMenuItemIds
    );

    // No-dining trainset ignores menu changes
    const noDiningAttempt = setTrainsetDiningMenuAction(g, noDiningTrain.id, ['teh_manis_hangat']);
    expect(noDiningAttempt).toBe(g);

    // Cancelling Kopi Kenangan strips its items from trainsets automatically; starter cannot be cancelled
    expect(cancelDiningVendorAction(g, STARTER_DINING_VENDOR_ID)).toBe(g);
    g = cancelDiningVendorAction(g, 'kopi_kenangan');
    expect(g.dining?.partneredVendorIds).not.toContain('kopi_kenangan');
    expect(g.trainsets[fullDiningTrain.id].diningMenuItemIds).not.toContain('kenangan_mantan');
    expect(g.trainsets[fullDiningTrain.id].diningMenuItemIds).not.toContain('kenangan_croissant');
  });

  it('computes leg F&B sales, Paket Komplit comfort bonus, and deducts daily vendor license fees on settlement', () => {
    let g = makeDiningTestGame();
    const route = Object.values(g.routes)[0];
    const segId = route.segmentIds[0];
    const segKm = g.segments[segId].distanceKm;
    const fullDiningTrain = Object.values(g.trainsets).find(
      (t) => t.name === 'KA Argo Parahyangan'
    )!;
    const noDiningTrain = Object.values(g.trainsets).find(
      (t) => t.name === 'KA Lokal Tanpa Makan'
    )!;

    // Baseline starter menu sales
    const starterBoarding = estimateSegmentBoarding(g, fullDiningTrain, route, segId, segKm);
    const noDiningBoarding = estimateSegmentBoarding(g, noDiningTrain, route, segId, segKm);
    expect(noDiningBoarding.diningRevenue).toBe(0);
    expect(noDiningBoarding.diningUnitsSold).toBe(0);
    expect(starterBoarding.diningRevenue).toBeGreaterThan(0);
    expect(starterBoarding.diningGrossRevenue).toBeGreaterThan(starterBoarding.diningRevenue);
    expect(starterBoarding.diningCost).toBeGreaterThan(0);
    expect(starterBoarding.diningUnitsSold).toBeGreaterThan(0);

    // Partner with local premium brands & fill all 6 slots -> higher profit & comfort bonus
    g = signDiningVendorAction(g, 'hokben');
    g = signDiningVendorAction(g, 'kopi_kenangan');
    g = signDiningVendorAction(g, 'rm_sederhana');
    g = applyDiningPresetToTrainsetAction(g, fullDiningTrain.id, 'eksekutif');

    const upgradedTrain = g.trainsets[fullDiningTrain.id];
    const upgradedSummary = computeTrainDiningSummary(g, upgradedTrain);
    expect(upgradedSummary.hasCompleteTrio).toBe(true);
    expect(upgradedSummary.comfortBonus).toBeGreaterThan(0);

    const upgradedSales = computeLegDiningSales(
      g,
      upgradedTrain,
      { economy: 80, executive: 90, luxury: 20 },
      120
    );
    const starterSales = computeLegDiningSales(
      g,
      { ...upgradedTrain, diningMenuItemIds: undefined },
      { economy: 80, executive: 90, luxury: 20 },
      120
    );
    expect(upgradedSales.netProfit).toBeGreaterThan(starterSales.netProfit);
    expect(Object.keys(upgradedSales.salesByVendor).length).toBeGreaterThan(1);

    // Daily settlement deducts partnered daily license fees cleanly
    const expectedDailyFee = getDailyDiningVendorFees(g);
    expect(expectedDailyFee).toBe(
      DINING_VENDOR_BY_ID.hokben.dailyLicenseFee +
        DINING_VENDOR_BY_ID.kopi_kenangan.dailyLicenseFee +
        DINING_VENDOR_BY_ID.rm_sederhana.dailyLicenseFee
    );
    const beforeDayRoll = {
      ...g,
      simTimeSec: 86_390,
      lastDailySettlementDay: 1,
    };
    const afterDayRoll = tickSimulation(beforeDayRoll, 20).state;
    expect(afterDayRoll.lastDailySettlementDay).toBe(2);
    expect(afterDayRoll.dining?.todayUnitsSold).toBe(0);
    expect(afterDayRoll.cash).toBeLessThan(beforeDayRoll.cash);
  });

  it('renders DiningVendorHub and TrainDiningMenuEditor with Indonesian local brands and per-trainset controls', () => {
    let g = makeDiningTestGame();
    g = signDiningVendorAction(g, 'kopi_kenangan');
    const fullDiningTrain = Object.values(g.trainsets).find(
      (t) => t.name === 'KA Argo Parahyangan'
    )!;

    const store = {
      game: g,
      signDiningVendor: vi.fn(),
      cancelDiningVendor: vi.fn(),
      toggleTrainsetDiningItem: vi.fn(),
      applyDiningPresetToTrainset: vi.fn(),
      openDiningHub: vi.fn(),
      openFleetAssembly: vi.fn(),
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(store));

    const hubHtml = renderToStaticMarkup(<DiningVendorHub />);
    for (const vendor of DINING_VENDORS) {
      expect(hubHtml).toContain(vendor.name);
      expect(hubHtml).toContain(vendor.logoPath);
      expect(existsSync(resolve(process.cwd(), 'public', vendor.logoPath.slice(1)))).toBe(true);
    }
    for (const item of DINING_MENU_ITEMS) {
      expect(existsSync(resolve(process.cwd(), 'public', item.imagePath.slice(1)))).toBe(true);
    }
    expect(hubHtml).toContain('Atur Menu per Trainset Restorasi');
    expect(hubHtml).toContain('KA Argo Parahyangan');
    expect(hubHtml).toContain('KA Cikuray Hybrid');
    expect(hubHtml).toContain('Kopi Kenangan Mantan');
    expect(hubHtml).toContain('Paket Komplit +12%');
    expect(hubHtml).toContain('dining-vendor-logo');
    expect(hubHtml).toContain('dining-menu-photo');
    expect(hubHtml).toContain('ui-price-tag');

    const editorHtml = renderToStaticMarkup(
      <TrainDiningMenuEditor game={g} train={fullDiningTrain} compact />
    );
    expect(editorHtml).toContain('Menu Restorasi');
    expect(editorHtml).toContain('3 dari 6 slot');
    expect(editorHtml).toContain('Mitra Vendor');
    expect(editorHtml).toContain('Nasi Goreng Parahyangan');
    expect(editorHtml).toContain('/assets/dining/menu-nasi-goreng-parahyangan.webp');
    expect(editorHtml).toContain('ui-price-tag');
  });
});
