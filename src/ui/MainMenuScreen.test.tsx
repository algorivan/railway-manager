import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_GAME_SETTINGS } from '../sim/gameSettings';
import type { SaveSlotMeta } from '../sim/storage';
import type { SaveSlotId } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { MainMenuScreen } from './MainMenuScreen';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

function mockStore(overrides: Partial<{
  saveSlots: Record<SaveSlotId, SaveSlotMeta | null>;
  cloudUser: { uid: string; email: string | null; displayName: string | null; photoURL: string | null } | null;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  muted: boolean;
}> = {}) {
  const state = {
    saveSlots: {
      slot_1: null,
      slot_2: null,
      slot_3: null,
      slot_4: null,
    },
    loadSaveSlot: vi.fn(),
    deleteSlot: vi.fn(),
    startNewCompanyInSlot: vi.fn(),
    cloudUser: null,
    cloudSyncStatus: 'idle' as const,
    muted: false,
    toggleMute: vi.fn(),
    settings: { ...DEFAULT_GAME_SETTINGS },
    beginLaunch: vi.fn(),
    launch: null,
    mapReady: false,
    ...overrides,
  };
  vi.mocked(useGameStore).mockImplementation((selector: (s: never) => unknown) =>
    selector(state as never)
  );
}

describe('MainMenuScreen', () => {
  it('offers minimal 1–2 word menu buttons without footer or descriptive copy next to the Malang to Bandung scene', () => {
    mockStore();
    const html = renderToStaticMarkup(<MainMenuScreen />);

    expect(html).toContain('mm-diorama-canvas');
    expect(html).toMatch(/<h1[^>]*>Indonesia Railway Manager/);
    expect(html).toMatch(/is-primary"[^>]*>.*?Main Baru/);
    expect(html).toContain('Simpanan');
    expect(html).toContain('Galeri 3D');
    expect(html).toContain('Panduan');
    expect(html).toContain('aria-label="Pengaturan"');
    expect(html).toContain('aria-label="Akun cloud: Cloud Save"');
    expect(html).toContain('aria-label="Jeda animasi"');
    for (const beat of ['Depo', 'Malang', 'Perjalanan', 'Bandung']) {
      expect(html).toContain(beat);
    }
    expect(html).not.toContain('Lanjutkan');
    expect(html).not.toContain('INFO PPKA');
    expect(html).not.toContain('mm-footer');
    expect(html).not.toContain('mm-cloud-label');
    expect(html).not.toContain('dari 4');
  });

  it('continues the most recent save as the only primary action and reflects connected cloud & mute states', () => {
    mockStore({
      saveSlots: {
        slot_1: {
          slotId: 'slot_1',
          companyName: 'Nusantara Rail',
          companyCode: 'NR',
          accentColor: '#ec7d00',
          gameMode: 'career',
          startingHub: 'west',
          day: 5,
          cash: 42_000_000_000,
          reputation: 78,
          fleetCount: 4,
          routeCount: 2,
          researchUnlockedCount: 3,
          expansionsUnlockedCount: 1,
          savedAtMs: 1_700_000_100_000,
        },
        slot_2: {
          slotId: 'slot_2',
          companyName: 'Argo Parahyangan Corp',
          companyCode: 'APC',
          accentColor: '#005a9c',
          gameMode: 'sandbox',
          startingHub: 'west',
          day: 14,
          cash: 485_000_000_000,
          reputation: 94,
          fleetCount: 18,
          routeCount: 7,
          researchUnlockedCount: 24,
          expansionsUnlockedCount: 4,
          savedAtMs: 1_700_000_900_000,
        },
        slot_3: null,
        slot_4: null,
      },
      cloudUser: {
        uid: 'u1',
        email: 'masinis@sepur.id',
        displayName: 'Masinis Andi',
        photoURL: null,
      },
      cloudSyncStatus: 'synced',
      muted: true,
    });

    const html = renderToStaticMarkup(<MainMenuScreen />);

    expect(html).toContain('Lanjutkan');
    expect(html.match(/is-primary/g)).toHaveLength(1);
    expect(html).toContain('title="Argo Parahyangan Corp"');
    expect(html).toContain('is-connected');
    expect(html).toContain('is-muted');
    expect(html).not.toContain('INFO PPKA');
    expect(html).not.toContain('mm-footer');
  });
});
