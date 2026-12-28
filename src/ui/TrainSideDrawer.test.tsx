import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { getRecommendedFares } from '../sim/economy';
import {
  buyRollingStockToInventoryAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  getDepotInventory,
  getTrainsetEditCostBreakdown,
  updateTrainsetAction,
} from '../sim/engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../sim/javaData';
import { useGameStore } from '../store/useGameStore';
import { OfflineReportModal } from './OfflineReportModal';
import { Station3DModal } from './Station3DModal';
import { TrainSideDrawer, TrainsetEditor } from './TrainSideDrawer';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

it('shows the route and trainset, with return-direction endpoints and only scheduled stops', () => {
  let game = createNewGame({
    name: 'Kereta Nusantara',
    code: 'KN',
    primaryColor: '#184a8c',
    accentColor: '#d9381e',
    tempoMode: 'easy',
    startingHub: 'west',
    createdAtRealMs: 0,
  }, 0);
  game = buyTrainsetAction(game, {
    name: 'Rangkaian Satu',
    livery: 'modern',
    locoSpecId: 'CC201',
    carriageSpecIds: ['K3_STD'],
  });
  game = createRouteAction(game, {
    name: 'Parahyangan Ekspres',
    fromId: 'GMR',
    toId: 'BD',
    fares: getRecommendedFares(175),
  });
  const route = Object.values(game.routes)[0];
  const viaStationId = route.stationIds[1];
  route.stopStationIds = ['GMR', 'BD'];
  const train = Object.values(game.trainsets)[0];
  train.routeId = route.id;
  train.status = 'waiting_schedule';
  train.timerSimSec = 12 * 3600;
  train.delayMin = 7;
  train.direction = -1;
  train.currentSegmentIndex = route.segmentIds.length - 1;
  const store = { game, activePanel: null, selectedTrainId: train.id } as ReturnType<typeof useGameStore.getState>;
  vi.mocked(useGameStore).mockImplementation((select) => select(store));

  const markup = renderToStaticMarkup(<TrainSideDrawer />);
  expect(markup.match(/<section /g)).toHaveLength(3);
  expect(markup).toContain('<h2>Parahyangan Ekspres</h2><p>Rangkaian Satu</p>');
  expect(markup).toContain('aria-label="Edit trainset"');
  expect(markup).toMatch(/tsd-endpoints.*>BD<.*>GMR<.*tsd-journey/);
  expect(markup).toMatch(/tsd-schedule.*<li[^>]*>.*>BD<.*<li[^>]*>.*>GMR</);
  expect(markup.match(/<li /g)).toHaveLength(2);
  expect(markup).not.toContain(game.stations[viaStationId].name);
  expect(markup).toContain('Jadwal pemberhentian');
  expect(markup).toContain('Pax onboard');
  expect(markup).toContain('Rotasi Idle');
  expect(markup).toContain('Ubah Rencana Perjalanan');
  expect(markup).toContain('Keterlambatan');
  expect(markup).toContain('+7 mnt');
  expect(markup).toContain('fleet-maintenance-ring');
  expect(markup).toContain('fleet-maintenance-metrics is-rows');
  expect(markup).toContain('fleet-maintenance-hygiene');
  expect(markup).toContain('Kebersihan');
  expect(markup).toContain('Langsir Harian');
  expect(markup).toContain('tsd-position-card');
  expect(markup).toContain('tsd-pos-square');
  expect(markup).toContain('tsd-track-tile');
  expect(markup).toContain('tsd-time-cell');
  expect(markup).toContain('tsd-time-spacer');
  expect(markup).toContain('tsd-occ-bar-track');
  expect(markup).toContain('tsd-pax-total');
  expect(markup).toContain('0/106');
  expect(markup).not.toContain('0 dari 106');
  expect(markup).not.toContain('Posisi /');
  expect(markup).not.toContain('Batas Kecepatan');
  expect(markup).not.toContain('Akselerasi');
  expect(markup).toContain('Idle 12 j 0 mnt');

  // Verify visual Aspek Jalur SVG graphics (when running) and redesigned Restorasi (Reska) card
  train.status = 'running';
  train.carriageSpecIds = ['K3_STD', 'M1_DINING'];
  const runningDiningMarkup = renderToStaticMarkup(<TrainSideDrawer />);
  expect(runningDiningMarkup).toContain('tsd-aspect-card');
  expect(runningDiningMarkup).toContain('tsd-aspect-signal');
  expect(runningDiningMarkup).toContain('tsd-aspect-track');
  expect(runningDiningMarkup).toContain('tsd-aspect-badges');
  expect(runningDiningMarkup).not.toContain('Semboyan 5 (Aman)');
  expect(runningDiningMarkup).toContain('tsd-dining-strip');
  expect(runningDiningMarkup).toContain('tsd-dining-strip-head');
  expect(runningDiningMarkup).toContain('tsd-dining-bar-row');
  expect(runningDiningMarkup).not.toContain('tsd-dining-kpis');
  expect(runningDiningMarkup).not.toContain('porsi');
  expect(runningDiningMarkup).not.toContain('Bebas Solar');
  expect(runningDiningMarkup).not.toContain('Regen');
});

it('edits trainset name, livery, locomotive, and consist formation with fair depot inventory accounting', () => {
  let game = createNewGame(
    {
      name: 'Kereta Nusantara',
      code: 'KN',
      primaryColor: '#184a8c',
      accentColor: '#d9381e',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    7
  );
  game = { ...game, cash: 80_000_000_000 };
  game = buyTrainsetAction(game, {
    name: 'KA Argo Awal',
    livery: 'modern',
    locoSpecId: 'CC201',
    carriageSpecIds: ['K3_STD', 'K1_EXEC', 'P_POWER'],
  });
  // Put 1x K1_LUXURY into depot inventory so attaching it is free
  game = buyRollingStockToInventoryAction(game, 'carriage', 'K1_LUXURY');

  const tid = Object.keys(game.trainsets)[0];
  const cashBeforeReorder = game.cash;

  // 1. Rename + livery change + reorder existing carriages => FREE (Rp 0)
  const reordered = updateTrainsetAction(game, tid, {
    name: 'KA Argo Baru',
    livery: 'stainless',
    locoSpecId: 'CC201',
    carriageSpecIds: ['K1_EXEC', 'K3_STD', 'P_POWER'],
  });
  expect(reordered.cash).toBe(cashBeforeReorder);
  expect(reordered.trainsets[tid].name).toBe('KA Argo Baru');
  expect(reordered.trainsets[tid].livery).toBe('stainless');
  expect(reordered.trainsets[tid].carriageSpecIds).toEqual(['K1_EXEC', 'K3_STD', 'P_POWER']);

  // 2. Replace K3_STD with Depot K1_LUXURY + buy new M1_DINING + upgrade loco to CC203
  const nextCarriages = ['K1_EXEC', 'K1_LUXURY', 'M1_DINING', 'P_POWER'];
  const breakdown = getTrainsetEditCostBreakdown(reordered, tid, 'CC203', nextCarriages);
  expect(breakdown.usedFromDepotCount).toBe(1); // K1_LUXURY from depot
  expect(breakdown.returnedToDepotCount).toBe(2); // CC201 + K3_STD returned
  expect(breakdown.newPurchaseCount).toBe(2); // CC203 + M1_DINING bought
  expect(breakdown.cashCost).toBe(
    LOCO_CATALOG['CC203'].purchasePrice + CARRIAGE_CATALOG['M1_DINING'].purchasePrice
  );

  const edited = updateTrainsetAction(reordered, tid, {
    name: 'KA Argo Suite',
    livery: 'vintage',
    locoSpecId: 'CC203',
    carriageSpecIds: nextCarriages,
  });
  expect(edited.cash).toBe(reordered.cash - breakdown.cashCost);
  expect(edited.trainsets[tid].name).toBe('KA Argo Suite');
  expect(edited.trainsets[tid].locoSpecId).toBe('CC203');
  expect(edited.trainsets[tid].carriageSpecIds).toEqual(nextCarriages);
  const invAfter = getDepotInventory(edited);
  expect(invAfter.locomotives['CC201']).toBe(1);
  expect(invAfter.carriages['K3_STD']).toBe(1);
  expect(invAfter.carriages['K1_LUXURY'] ?? 0).toBe(0);

  // 3. Reject invalid consist (no carriages) without mutating state
  const rejected = updateTrainsetAction(edited, tid, {
    name: 'Invalid',
    carriageSpecIds: [],
  });
  expect(rejected).toBe(edited);

  // 4. TrainsetEditor renders extended visual consist editor, loco/coach illustrations, and modification facility shortcuts
  const store = {
    game: edited,
    updateTrainset: vi.fn(),
    openDepotHub: vi.fn(),
    openFleetTrainDetail: vi.fn(),
    setActivePanel: vi.fn(),
  } as unknown as ReturnType<typeof useGameStore.getState>;
  vi.mocked(useGameStore).mockImplementation((select) => select(store));
  const editorMarkup = renderToStaticMarkup(
    <TrainsetEditor
      game={edited}
      train={edited.trainsets[tid]}
      draft={{
        name: 'KA Argo Suite',
        livery: 'vintage',
        locoSpecId: 'CC203',
        carriageSpecIds: nextCarriages,
      }}
      onChangeDraft={() => {}}
      onClose={() => {}}
    />
  );
  expect(editorMarkup).toContain('Edit nama trainset');
  expect(editorMarkup).toContain('Susunan gerbong');
  expect(editorMarkup).toContain('Tambah gerbong');
  expect(editorMarkup).toContain('CC 203');
  expect(editorMarkup).toContain('Simpan');
  expect(editorMarkup).toContain('tsd-visual-unit-card');
  expect(editorMarkup).toContain('tsd-editor-visual-card');
  expect(editorMarkup).toContain('tsd-mod-facility');
  expect(editorMarkup).toContain('Menu Armada');
  expect(editorMarkup).not.toContain('tsd-editor-car-chip');
});

it('renders full trainset details & evacuation controls when a Kereta Penolong (NR) unit is selected', () => {
  let game = createNewGame(
    {
      name: 'Kereta Nusantara',
      code: 'KN',
      primaryColor: '#184a8c',
      accentColor: '#d9381e',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    11
  );
  game = { ...game, cash: 80_000_000_000 };
  game = buyTrainsetAction(game, {
    name: 'KA Mogok Uji',
    livery: 'modern',
    locoSpecId: 'CC201',
    carriageSpecIds: ['K3_STD', 'P_POWER'],
  });
  const brokenId = Object.keys(game.trainsets)[0];
  game = {
    ...game,
    trainsets: {
      ...game.trainsets,
      [brokenId]: {
        ...game.trainsets[brokenId],
        status: 'breakdown',
        lastStationId: 'CKP',
      },
    },
  };

  const store = {
    game,
    activePanel: null,
    selectedTrainId: 'NR_01',
    followTrainId: null,
    setFollowTrainId: vi.fn(),
    setSelectedTrainId: vi.fn(),
    dispatchRescueUnit: vi.fn(),
    dispatchRescueToHazard: vi.fn(),
    relocateRescueUnit: vi.fn(),
    updateRescueUnit: vi.fn(),
  } as unknown as ReturnType<typeof useGameStore.getState>;
  vi.mocked(useGameStore).mockImplementation((select) => select(store));

  const markup = renderToStaticMarkup(<TrainSideDrawer />);
  expect(markup).toContain('tsd-rescue-drawer');
  expect(markup).toContain('tsd-carousel-viewport');
  expect(markup).toContain('SIAGA DI DEPO');
  expect(markup).toContain('Operasi Evakuasi Khusus');
  expect(markup).toContain('KA Mogok Uji');
  expect(markup).toContain('Kerahkan');
  expect(markup).toContain('Depo Induk Penempatan');
  expect(markup).toContain('aria-label="Edit rangkaian penolong"');
});

it('renders compact detailed desktop OfflineReportModal with KPI grid, fuel bar, and fleet breakdown', () => {
  const game = createNewGame(
    {
      name: 'Nusantara Express',
      code: 'NE',
      primaryColor: '#184a8c',
      accentColor: '#d9381e',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    12
  );
  const store = {
    game,
    offlineReport: {
      elapsedRealSec: 1800,
      elapsedSimMin: 180,
      tripsCompleted: 4,
      passengersCarried: 1240,
      revenueEarned: 385_000_000,
      fuelUsedLiters: 420,
      stoppedForFuel: false,
      incidents: ['KA 12 sempat antre sinyal di Cikampek'],
    },
    dismissOfflineReport: vi.fn(),
  } as unknown as ReturnType<typeof useGameStore.getState>;
  vi.mocked(useGameStore).mockImplementation((select) => select(store));

  const html = renderToStaticMarkup(<OfflineReportModal />);
  expect(html).toContain('offline-report-panel');
  expect(html).toContain('offline-report-kpi-grid');
  expect(html).toContain('Laporan Operasi — Nusantara Express');
  expect(html).toContain('1.240');
  expect(html).toContain('4 trip tuntas');
  expect(html).toContain('Solar Depo');
  expect(html).toContain('Status Armada');
  expect(html).toContain('NR 1');
  expect(html).toContain('KA 12 sempat antre sinyal di Cikampek');
});

it('renders unified corner movement and camera control menu in Station3DModal without legacy bottom bar', () => {
  const game = createNewGame(
    {
      name: 'Nusantara Express',
      code: 'NE',
      primaryColor: '#184a8c',
      accentColor: '#d9381e',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    13
  );
  const store = {
    game,
    station3DId: 'GMR',
    scene3DMode: 'station',
    scene3DBalaiYasaId: null,
    selectedStationId: null,
    selectedTrainId: null,
    activePanel: null,
    setSelectedStationId: vi.fn(),
    openStation3DView: vi.fn(),
    openDepo3DView: vi.fn(),
    openBalaiYasa3DView: vi.fn(),
    closeStation3DView: vi.fn(),
    setTimeSpeedMultiplier: vi.fn(),
  } as unknown as ReturnType<typeof useGameStore.getState>;
  vi.mocked(useGameStore).mockImplementation((select) => select(store));

  const html = renderToStaticMarkup(<Station3DModal />);
  expect(html).toContain('st3d-corner-dock');
  expect(html).toContain('Kamera &amp; Gerak');
  expect(html).toContain('st3d-dpad');
  expect(html).toContain('st3d-elev-rail');
  expect(html).toContain('aria-label="Gerak maju (W)"');
  expect(html).toContain('aria-label="Kamera naik (E)"');
  expect(html).toContain('aria-label="Perbesar zoom"');
  expect(html).toContain('st3d-preset-grid');
  expect(html).not.toContain('st3d-bottombar');
  expect(html).not.toContain('st3d-desktop-hints');
});
