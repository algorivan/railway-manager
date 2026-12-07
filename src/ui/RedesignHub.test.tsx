import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createNewGame } from '../sim/engine';
import { useGameStore } from '../store/useGameStore';
import { DepotFuelPanel } from './DepotFuelPanel';
import { FleetPanel } from './FleetPanel';
import { GuidebookPanel } from './GuidebookPanel';
import { ResearchPanel } from './ResearchPanel';
import { RoutePanel } from './RoutePanel';
import { StandaloneStockCatalog } from './StandaloneStockCatalog';
import { TimetableBoardPanel } from './TimetableBoardPanel';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

function makeTestGame() {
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
  return { ...g, tutorialStep: 'done' as const };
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
    expect(html).toContain('Maintenance KAI');
    expect(html).toContain('Depo &amp; Balai Yasa');
    expect(html).toContain('Peron &amp; Jalur');
    expect(html).toContain('Darurat &amp; NR');
    expect(html).toContain('Operasi &amp; GAPEKA');
    expect(html).toContain('R&amp;D &amp; Ekspansi');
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

  it('renders FleetPanel with symmetrical toolbar and accent blue Rakit button', () => {
    const g = makeTestGame();
    // Ensure at least 1 dummy trainset so FleetPanel opens on 'list' tab
    const withTrain = {
      ...g,
      trainsets: {
        ts_1: {
          id: 'ts_1',
          name: 'KA Uji',
          code: 'SN-01',
          livery: 'modern' as const,
          locoSpecId: 'CC201',
          carriageSpecIds: ['K3_STD', 'P_POWER'],
          routeId: null,
          status: 'parked' as const,
          direction: 1 as const,
          currentSegmentIndex: 0,
          segmentProgress: 0,
          timerSimSec: 0,
          onboardFuelL: 3000,
          wearPct: 100,
          passengersOnboard: { economy: 0, executive: 0, luxury: 0 },
          lastStationId: 'GMR',
          homeDepotId: 'GMR',
          tripsCompleted: 0,
          lifetimeRevenue: 0,
          delayMin: 0,
        },
      },
    };
    const store = {
      game: withTrain,
      fleetInitialTab: null,
      fleetInitialBalaiYasaId: null,
      clearFleetInitialState: vi.fn(),
      setActivePanel: vi.fn(),
      openGuidebook: vi.fn(),
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(store));

    const html = renderToStaticMarkup(<FleetPanel />);
    expect(html).toContain('fleet-toolbar');
    expect(html).toContain('fleet-toolbar-search');
    expect(html).toContain('fleet-rakit-btn');
    expect(html).toContain('Cari armada...');
  });

  it('renders ResearchPanel, TimetableBoardPanel, and RoutePanel as full-page workspaces with Info buttons and R&D component progress', () => {
    const g = makeTestGame();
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
    expect(rdHtml).toContain('Komp 0/');
    expect(rdHtml).toContain('info-guide-btn');
    expect(rdHtml).toContain('fullpage-back-btn');

    const ttHtml = renderToStaticMarkup(<TimetableBoardPanel />);
    expect(ttHtml).toContain('fullpage-workspace');
    expect(ttHtml).toContain('fullpage-back-btn');
    expect(ttHtml).toContain('info-guide-btn');

    const routeHtml = renderToStaticMarkup(<RoutePanel />);
    expect(routeHtml).toContain('fullpage-workspace');
    expect(routeHtml).toContain('fullpage-back-btn');
    expect(routeHtml).toContain('info-guide-btn');
  });
});
