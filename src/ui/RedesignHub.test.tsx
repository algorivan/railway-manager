import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { getRecommendedFares } from '../sim/economy';
import {
  buyFuelAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  parkTrainsetForMaintenanceAction,
} from '../sim/engine';
import type { GameState } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { DepotFuelPanel } from './DepotFuelPanel';
import { FleetMaintenanceDetail } from './FleetMaintenanceDetail';
import { FleetPanel, sortAssignableRoutes } from './FleetPanel';
import { GuidebookPanel } from './GuidebookPanel';
import { ResearchPanel } from './ResearchPanel';
import { RoutePanel } from './RoutePanel';
import { StandaloneStockCatalog } from './StandaloneStockCatalog';
import { TimetableBoardPanel } from './TimetableBoardPanel';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

function makeTestGame(): GameState {
  const g = createNewGame(
    {
      name: 'PT Sepur Nusantara',
      code: 'SN',
      primaryColor: '#184a8c',
      accentColor: '#f37021',
      tempoMode: 'realistic',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    1000,
    77
  );
  return { ...g, tutorialStep: 'done' };
}

describe('UI/UX Redesign: Guidebook, Standalone Visual Catalog, Unified Depo/BY Hub & Armada Toolbar', () => {
  it('renders Guidebook Utama with all 5 topic tabs and Info mechanics', () => {
    const store = {
      game: makeTestGame(),
      guidebookTopic: 'maintenance',
      setActivePanel: vi.fn(),
      setGuidebookTopic: vi.fn(),
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(store));

    const html = renderToStaticMarkup(<GuidebookPanel />);
    expect(html).toContain('Guidebook Utama');
    expect(html).toContain('Maintenance Armada');
    expect(html).toContain('Depo &amp; Balai Yasa');
    expect(html).toContain('Peron &amp; Jalur');
    expect(html).toContain('Darurat &amp; NR');
    expect(html).toContain('Operasi &amp; GAPEKA');
    expect(html).toContain('R&amp;D &amp; Ekspansi');
    expect(html.split('kontributor OpenStreetMap')).toHaveLength(2);
  });

  it('renders StandaloneStockCatalog with category tabs and SVG illustrations', () => {
    const g = makeTestGame();
    const store = {
      game: g,
      buyRollingStockToInventory: vi.fn(),
      setActivePanel: vi.fn(),
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(store));

    const html = renderToStaticMarkup(<StandaloneStockCatalog game={g} />);
    expect(html).toContain('Semua');
    expect(html).toContain('Lokomotif');
    expect(html).toContain('Ekonomi');
    expect(html).toContain('Eksekutif');
    expect(html).toContain('Luxury');
    expect(html).toContain('Makan &amp; Pembangkit');
    expect(html).toContain('<svg');
  });

  it('renders unified DepotFuelPanel with 4 tabs (Perawatan, Depo, Balai Yasa, Gudang) and Info buttons', () => {
    const g = makeTestGame();
    const store = {
      game: g,
      depotInitialTab: null,
      depotInitialTargetId: null,
      clearDepotInitialState: vi.fn(),
      setActivePanel: vi.fn(),
      openGuidebook: vi.fn(),
      openFleetAssembly: vi.fn(),
      focusMapLocation: vi.fn(),
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(store));

    const html = renderToStaticMarkup(<DepotFuelPanel />);
    expect(html).toContain('Depo &amp; Balai Yasa');
    expect(html).toContain('Maintenance');
    expect(html).toContain('Depo (');
    expect(html).toContain('Balai Yasa (1/6)');
    expect(html).toContain('Gudang (');
    expect(html).toContain('info-guide-btn');
  });

  it('renders FleetPanel with symmetrical toolbar, collapsed card, visual Maintenance status & manual Depo/BY park', () => {
    let withTrain: GameState = { ...makeTestGame(), cash: 80_000_000_000 };
    withTrain = buyTrainsetAction(withTrain, {
      name: 'KA Uji',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    const tsId = Object.keys(withTrain.trainsets)[0];
    withTrain = {
      ...withTrain,
      trainsets: {
        ...withTrain.trainsets,
        [tsId]: {
          ...withTrain.trainsets[tsId],
          lastStationId: 'GMR',
          homeDepotId: 'GMR',
          stablingLocation: 'depot',
        },
      },
    };
    const store = {
      game: withTrain,
      fleetInitialTab: null,
      fleetInitialBalaiYasaId: null,
      clearFleetInitialState: vi.fn(),
      fleetAssignmentTarget: null,
      clearFleetAssignmentTarget: vi.fn(),
      parkTrainsetForMaintenance: vi.fn(),
      openRouteBuilderForAssignment: vi.fn(),
      setActivePanel: vi.fn(),
      openGuidebook: vi.fn(),
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(store));

    const html = renderToStaticMarkup(<FleetPanel />);
    expect(html).toContain('fleet-toolbar');
    expect(html).toContain('fleet-toolbar-search');
    expect(html).toContain('fleet-rakit-btn');
    expect(html).toContain('Cari armada...');
    // Standalone KRL page tab button is removed from Armada's panel-tabs
    expect(html).not.toContain('class="tab-btn">KRL</button>');
    // Collapsed trainset bar is a strict single-line bar hiding Tugaskan Relasi & Detail until expanded
    expect(html).toContain('fleet-card-head fleet-card-bar');
    expect(html).toContain('KA Uji');
    expect(html).toContain('Depo Jakarta Gambir');
    expect(html).not.toContain('Tugaskan Relasi');
    expect(html).not.toContain('>Detail<');

    // Visual maintenance status panel shows ring percentage, remaining km/hours, and tier controls
    const maintHtml = renderToStaticMarkup(
      <FleetMaintenanceDetail game={withTrain} train={withTrain.trainsets[tsId]} />
    );
    expect(maintHtml).toContain('Status Maintenance');
    expect(maintHtml).toContain('fleet-maintenance-ring');
    expect(maintHtml).toContain('800');
    expect(maintHtml).toContain('km');
    expect(maintHtml).toContain('Habis Dinas');
    expect(maintHtml).toContain('Overhaul PA');
    expect(maintHtml).toContain('Biaya dan durasi Maintenance');

    // Manual park action sets stablingLocation to depot / balai_yasa cleanly
    const parkedBy = parkTrainsetForMaintenanceAction(withTrain, tsId, 'balai_yasa');
    expect(parkedBy.trainsets[tsId].status).toBe('parked');
    expect(parkedBy.trainsets[tsId].stablingLocation).toBe('balai_yasa');

    // Tugaskan Relasi renders a sortable route table sorted newest-first by default
    let gRoutes = createRouteAction(
      { ...withTrain, simTimeSec: 1_000, tutorialStep: 6 },
      {
        name: 'KA Lama Pertama',
        fromId: 'GMR',
        toId: 'BD',
        fares: getRecommendedFares(175),
      }
    );
    gRoutes = createRouteAction(
      { ...gRoutes, simTimeSec: 5_000, tutorialStep: 6 },
      {
        name: 'KA Baru Kedua',
        fromId: 'GMR',
        toId: 'PWK',
        fares: getRecommendedFares(110),
      }
    );
    const allRoutes = Object.values(gRoutes.routes);
    const newestFirst = sortAssignableRoutes(allRoutes, {}, 'newest', 'desc');
    expect(newestFirst[0]?.name).toBe('KA Baru Kedua');
    expect(newestFirst[1]?.name).toBe('KA Lama Pertama');
    const oldestFirst = sortAssignableRoutes(allRoutes, {}, 'newest', 'asc');
    expect(oldestFirst[0]?.name).toBe('KA Lama Pertama');
    const byName = sortAssignableRoutes(allRoutes, {}, 'name', 'asc');
    expect(byName[0]?.name).toBe('KA Baru Kedua');

    const assignStore = {
      ...store,
      game: gRoutes,
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(assignStore));

    const assignHtml = renderToStaticMarkup(<FleetPanel />);
    expect(assignHtml).toContain('fleet-assign-toolbar');
    expect(assignHtml).toContain('fleet-assign-table');
    expect(assignHtml).toContain('Relasi Tersedia');
    expect(assignHtml).toContain('Terbaru');
    expect(assignHtml).toContain('fleet-assign-code-sq');
    expect(assignHtml.indexOf('KA Baru Kedua')).toBeLessThan(assignHtml.indexOf('KA Lama Pertama'));
  });

  it('renders ResearchPanel, TimetableBoardPanel, and merged Relasi / 3-placeholder RoutePanel without BEP or Kreatif copy', () => {
    let g = makeTestGame();
    g = { ...g, cash: 80_000_000_000 };
    g = buyFuelAction(g, 10_000);
    g = buyTrainsetAction(g, {
      name: 'Argo Perdana',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'Parahyangan Uji',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });

    const store = {
      game: g,
      setActivePanel: vi.fn(),
      openGuidebook: vi.fn(),
      fulfillResearchComponent: vi.fn(),
      unlockResearchNode: vi.fn(),
      fundResearchGrant: vi.fn(),
      setSelectedTrainId: vi.fn(),
      setFollowTrainId: vi.fn(),
      resyncFleetToGapekaSchedule: vi.fn(),
      openFleetForRouteAssignment: vi.fn(),
      routeDraftAssignTrainId: null,
      routeDraftFromId: null,
      routeDraftIdleTrainId: null,
      routeInitialTab: null,
      clearRouteDraftFromId: vi.fn(),
      clearRouteInitialTab: vi.fn(),
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(store));

    const rdHtml = renderToStaticMarkup(<ResearchPanel />);
    expect(rdHtml).toContain('fullpage-workspace');
    expect(rdHtml).toContain('rd-stage-viewport');
    expect(rdHtml).toContain('Komponen 0/');
    expect(rdHtml).toContain('Prasarana');
    expect(rdHtml).toContain('Career Expansion');
    expect(rdHtml).toContain('rolling-stock-atlas.webp');
    expect(rdHtml).toContain('info-guide-btn');
    expect(rdHtml).toContain('fullpage-back-btn');

    const ttHtml = renderToStaticMarkup(<TimetableBoardPanel />);
    expect(ttHtml).toContain('fullpage-workspace');
    expect(ttHtml).toContain('fullpage-back-btn');
    expect(ttHtml).toContain('info-guide-btn');

    // Merged Relasi tab (50/50 list + Jadwal GAPEKA / Tarif Relasi sub-tabs, no BEP/Pesaing)
    const relasiHtml = renderToStaticMarkup(<RoutePanel />);
    expect(relasiHtml).toContain('fullpage-workspace');
    expect(relasiHtml).toContain('Relasi (1)');
    expect(relasiHtml).toContain('Koridor');
    expect(relasiHtml).toContain('Tambah Relasi');
    expect(relasiHtml).toContain('route-management-layout');
    expect(relasiHtml).toContain('route-list-card');
    expect(relasiHtml).toContain('Jadwal GAPEKA');
    expect(relasiHtml).toContain('Tarif Relasi');
    expect(relasiHtml).toContain('Parahyangan Uji');
    expect(relasiHtml.toLowerCase()).not.toContain('bep');
    expect(relasiHtml.toLowerCase()).not.toContain('pesaing');

    // 3-placeholder Route Builder (Tambah Relasi) with Scheme + Supply&Demand + Preview Map
    const builderStore = {
      ...store,
      routeInitialTab: 'new',
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(builderStore));

    const builderHtml = renderToStaticMarkup(<RoutePanel />);
    expect(builderHtml).toContain('route-builder-layout');
    expect(builderHtml).toContain('Rancang Skema Relasi');
    expect(builderHtml).not.toContain('Kreatif');
    expect(builderHtml).toContain('Supply &amp; Demand');
    expect(builderHtml).toContain('Preview Lintasan');
    expect(builderHtml).toContain('route-preview-map');
    expect(builderHtml).toContain('route-map-stops');
    expect(builderHtml).toContain('Demand 7 Hari');
    expect(builderHtml).toContain('data-source="baseline"');
    expect(builderHtml).toContain('Perbesar peta');
    expect(builderHtml).toContain('Fokus Relasi');
    expect(builderHtml).not.toMatch(/Lintas \(\d+ stasiun\)/);
  });
});
