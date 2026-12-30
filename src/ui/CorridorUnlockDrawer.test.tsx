import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  acceptPsoContractAction,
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

  it('dari kartu misi, laci hanya menawarkan petak yang ditunjuk', () => {
    const game = { ...createNewGame(TEST_COMPANY), cash: 500_000_000_000 };
    const track = Object.values(game.segments).find((seg) => seg.unlocked && !seg.isDoubleTrack && seg.doubleTrackCost > 0)!;
    const render = (overrides: Record<string, unknown>) => {
      bindStore({ game, selectedSegmentId: track.id, focusTrackId: track.id, ...overrides });
      return renderToStaticMarkup(<CorridorUnlockDrawer />);
    };
    expect(render({})).toContain(track.name);
    expect(render({})).toContain('Jadikan jalur ganda');
    expect(render({})).not.toContain('KORIDOR AKTIF');
    expect(render({ game: { ...game, cash: 0 } })).toContain('Kas kurang');
    // Memilih jalur lain di peta mengembalikan laci koridor yang lengkap
    expect(render({ focusTrackId: null })).toContain('KORIDOR AKTIF');
    const doubled = upgradeSegmentDoubleTrackAction(game, track.id);
    expect(render({ game: doubled })).toContain('KORIDOR AKTIF');
  });

  it('kartu PSO menulis tenggat, biaya gagal, dan syarat yang belum terpenuhi', () => {
    const game = { ...createNewGame({ ...TEST_COMPANY, gameMode: 'career' }), tutorialStep: 8 as const };
    bindStore({ game });
    const offers = renderToStaticMarkup(<MissionPsoPanel initialTab="pso" />);
    expect(offers).toContain('6 trip dalam 14 hari');
    expect(offers).toContain('8 trip dalam 8 hari');
    expect(offers).toContain('Bila gagal, bayar Rp 11');
    expect(offers).toContain('Stasiun Cirebon dan Yogyakarta terbuka');
    expect(offers).toContain('Sarana pesanan sudah diriset');

    const signed = acceptPsoContractAction(game, 'PSO_EKSPANSI_PERDANA');
    bindStore({ game: { ...signed, tutorialStep: 8 as const } });
    const learning = renderToStaticMarkup(<MissionPsoPanel initialTab="pso" />);
    expect(learning).toContain('Tenggat mulai setelah tutorial');
    expect(learning).not.toContain('Batas akhir Hari');
  });

  it('menampilkan misi utama per chapter dan mengunci chapter berikutnya', () => {
    const home = createNewGame({ ...TEST_COMPANY, gameMode: 'career', homeStationId: 'SGU' });
    bindStore({ game: { ...home, tutorialStep: 'done' as const } });
    const html = renderToStaticMarkup(<MissionPsoPanel initialTab="career" />);
    expect(html).toContain('Buka Jalur Pertama');
    expect(html).toContain('0 dari 4');
    expect(html).toContain('Menyatukan Jawa');
    expect(html).not.toContain('menyusul');
    // Misi Chapter 2 belum dibuka isinya
    expect(html).toContain('Dua Kereta, Satu Jadwal');
    expect(html).not.toContain('Riset Pertama');

    const records = renderToStaticMarkup(<MissionPsoPanel initialTab="records" />);
    expect(records).toContain('Rekor terbuka di Chapter 2');
  });

  it('sandbox tidak punya misi utama; tab awalnya langsung Rekor dengan lima rekor terdekat', () => {
    const game = createNewGame({ ...TEST_COMPANY, gameMode: 'sandbox', homeStationId: 'SGU' });
    bindStore({ game: { ...game, tutorialStep: 'done' as const } });
    const html = renderToStaticMarkup(<MissionPsoPanel initialTab="career" />);
    expect(html).toContain('0 dari 100');
    expect(html.match(/class="record-card"/g)).toHaveLength(5);
    expect(html).not.toContain('Maharaja Rel Nusantara');
    expect(html).not.toContain('>Misi</button>');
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
