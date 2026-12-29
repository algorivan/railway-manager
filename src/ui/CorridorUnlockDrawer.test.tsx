import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  createNewGame,
  evaluateSegmentUnlock,
  getInterCityCorridorBundles,
  unlockSegmentAction,
  upgradeSegmentDoubleTrackAction,
} from '../sim/engine';
import type { CompanyProfile } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { CorridorUnlockDrawer } from './CorridorUnlockDrawer';
import { MissionPsoPanel } from './MissionPsoPanel';
import { NetworkTab } from './route/NetworkTab';
import type { CorridorFilterState } from './route/routePanelState';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

const TEST_COMPANY: CompanyProfile = {
  name: 'PT Ekspansi Rel',
  code: 'EKR',
  primaryColor: '#005A9C',
  accentColor: '#EC7D00',
  tempoMode: 'realistic',
  startingHub: 'west',
  createdAtRealMs: 1_700_000_000_000,
};

function bindStore(overrides: Record<string, unknown>) {
  const storeObj = {
    game: null,
    selectedSegmentId: null,
    setSelectedSegmentId: vi.fn(),
    unlockSegment: vi.fn(),
    upgradeSegmentDoubleTrack: vi.fn(),
    openRouteBuilderFromStation: vi.fn(),
    openCorridorsPanel: vi.fn(),
    setActivePanel: vi.fn(),
    openRoutePanelTab: vi.fn(),
    focusMapForCorridorUnlock: vi.fn(),
    claimMilestone: vi.fn(),
    acceptPsoContract: vi.fn(),
    ...overrides,
  };
  vi.mocked(useGameStore).mockImplementation(
    ((selector?: (s: Record<string, unknown>) => unknown) =>
      selector ? selector(storeObj) : storeObj) as never
  );
  return storeObj;
}

describe('CorridorUnlockDrawer & 100-Mission MissionPsoPanel', () => {
  it('renders Boarding-Pass drawer for locked corridor and unlocks entire bundle', () => {
    let game = createNewGame(TEST_COMPANY);
    game = { ...game, cash: 500_000_000_000 };

    const bundles = getInterCityCorridorBundles(game);
    const unlockable = bundles.find(
      (b) => !b.unlocked && evaluateSegmentUnlock(game, b.id).canUnlock
    );
    expect(unlockable).toBeDefined();

    bindStore({
      game,
      selectedSegmentId: unlockable!.id,
    });

    const html = renderToStaticMarkup(<CorridorUnlockDrawer />);
    expect(html).toContain('corridor-unlock-drawer');
    expect(html).toContain('Langkah &amp; Syarat Pembukaan Koridor');
    expect(html).toContain(game.stations[unlockable!.fromCityId].code);
    expect(html).toContain(game.stations[unlockable!.toCityId].code);
    expect(html).toMatch(/Buka Koridor Sekarang|Reaktivasi Heritage/);

    // Execute unlock action triggered by the drawer button
    const updated = unlockSegmentAction(game, unlockable!.id);
    expect(updated.segments[unlockable!.id].unlocked).toBe(true);
    expect(updated.stations[unlockable!.toCityId].unlocked).toBe(true);
  });

  it('renders Double Track upgrade card for unlocked single-track corridor', () => {
    let game = createNewGame(TEST_COMPANY);
    game = { ...game, cash: 500_000_000_000 };

    const unlockedSingle = Object.values(game.segments).find(
      (seg) => seg.unlocked && !seg.isDoubleTrack && seg.doubleTrackCost > 0
    );
    expect(unlockedSingle).toBeDefined();

    bindStore({
      game,
      selectedSegmentId: unlockedSingle!.id,
    });

    const html = renderToStaticMarkup(<CorridorUnlockDrawer />);
    expect(html).toContain('KORIDOR AKTIF');
    expect(html).toContain('Upgrade ke Jalur Ganda');

    const upgraded = upgradeSegmentDoubleTrackAction(game, unlockedSingle!.id);
    expect(upgraded.segments[unlockedSingle!.id].isDoubleTrack).toBe(true);
  });

  it('renders only the current active mission queue (max 4) and keeps future missions locked', () => {
    const game = createNewGame(TEST_COMPANY);
    bindStore({ game });

    const html = renderToStaticMarkup(<MissionPsoPanel initialTab="career" />);
    expect(html).toContain('0 dari 100 tuntas');
    expect(html).toContain('MISI UTAMA · #1');
    expect(html).toContain('Rakit Rangkaian Perdana');
    expect(html).toContain('96 misi lanjutan terbuka otomatis');
    // Best-practice: never spoil/flood future chapter missions upfront!
    expect(html).not.toContain('Maharaja Rel Nusantara');
    expect(html).not.toContain('BAB 10');
  });

  it('shows every corridor distance with one decimal at most', () => {
    const game = createNewGame(TEST_COMPANY, 1_000, 42);
    const long = getInterCityCorridorBundles(game).flatMap((corridor) => {
      bindStore({ game, selectedSegmentId: corridor.segmentIds[0] });
      const html = renderToStaticMarkup(<CorridorUnlockDrawer />);
      return html.match(/\d+\.\d{2,}(?= km)/g) ?? [];
    });
    expect(long).toEqual([]);

    bindStore({ game });
    const corridors: CorridorFilterState = {
      corridorSearch: '',
      setCorridorSearch: vi.fn(),
      corridorFilter: 'all',
      setCorridorFilter: vi.fn(),
      expandedCorridorId: null,
      setExpandedCorridorId: vi.fn(),
    };
    const cards = renderToStaticMarkup(<NetworkTab game={game} corridors={corridors} unlockedStations={[]} routes={[]} />);
    expect(cards).toContain(' km');
    expect(cards.match(/\d+\.\d{2,}(?= km)/g)).toBeNull();
  });
});
