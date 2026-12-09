import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createNewGame } from './engine';
import {
  decideSlotSyncAction,
  formatFirebaseAuthError,
  getFirebaseConfig,
  serializeStateForCloud,
} from './firebaseCloud';
import { useGameStore } from '../store/useGameStore';
import { CloudAccountCard } from '../ui/CloudAccountCard';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

describe('Firebase Cloud Save & Account Integration', () => {
  it('resolves valid sepursim Firebase config without placeholder strings', () => {
    const cfg = getFirebaseConfig();
    expect(cfg.projectId).toBe('sepursim');
    expect(cfg.authDomain).toBe('sepursim.firebaseapp.com');
    expect(cfg.apiKey).toMatch(/^AIza/);
    expect(cfg.appId).toContain('726842061281');
  });

  it('decides Local-First + Cloud Sync direction cleanly with 3s tolerance', () => {
    expect(decideSlotSyncAction(null, null)).toBe('empty');
    expect(decideSlotSyncAction(10_000, null)).toBe('upload_local');
    expect(decideSlotSyncAction(null, 10_000)).toBe('download_cloud');
    expect(decideSlotSyncAction(10_000, 11_500)).toBe('in_sync');
    expect(decideSlotSyncAction(20_000, 10_000)).toBe('upload_local');
    expect(decideSlotSyncAction(10_000, 20_000)).toBe('download_cloud');
  });

  it('serializes GameState safely under Firestore 1MB limit and trims bulky logs when oversized', () => {
    const base = createNewGame(
      {
        name: 'PT Sepur Cloud',
        code: 'SC',
        primaryColor: '#005a9c',
        accentColor: '#ec7d00',
        tempoMode: 'realistic',
        startingHub: 'west',
        createdAtRealMs: 1_700_000_000_000,
      },
      1_700_000_000_000
    );
    const json = serializeStateForCloud(base);
    expect(json.length).toBeLessThan(860_000);
    expect(JSON.parse(json).company.name).toBe('PT Sepur Cloud');

    // Oversized newsLog gets trimmed cleanly when maxBytes threshold is exceeded
    const bloated = {
      ...base,
      newsLog: Array.from({ length: 120 }, (_, i) => ({
        id: `n_${i}`,
        simTimeSec: i * 100,
        title: `Log ${i}`,
        detail: 'x'.repeat(800),
        severity: 'info' as const,
      })),
    };
    const trimmed = serializeStateForCloud(bloated, 120_000);
    const parsedTrimmed = JSON.parse(trimmed);
    expect(parsedTrimmed.newsLog.length).toBeLessThanOrEqual(35);
    expect(parsedTrimmed.company.name).toBe('PT Sepur Cloud');
  });

  it('maps Firebase auth error codes to clean Indonesian messages', () => {
    expect(formatFirebaseAuthError({ code: 'auth/invalid-credential' })).toContain('tidak cocok');
    expect(formatFirebaseAuthError({ code: 'auth/email-already-in-use' })).toContain('sudah terdaftar');
    expect(formatFirebaseAuthError({ code: 'auth/network-request-failed' })).toContain('internet');
  });

  it('renders CloudAccountCard in both guest and signed-in states', () => {
    const guestStore = {
      cloudUser: null,
      cloudSyncStatus: 'idle',
      cloudError: null,
      lastCloudSyncMs: null,
      loginWithGoogle: vi.fn(),
      loginWithEmail: vi.fn(),
      registerWithEmail: vi.fn(),
      logoutCloud: vi.fn(),
      syncCloudNow: vi.fn(),
      clearCloudError: vi.fn(),
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(guestStore));

    const guestHtml = renderToStaticMarkup(<CloudAccountCard />);
    expect(guestHtml).toContain('Cloud Save Lintas Perangkat');
    expect(guestHtml).toContain('Google');
    expect(guestHtml).toContain('Email');

    const signedInStore = {
      ...guestStore,
      cloudUser: {
        uid: 'uid_123',
        email: 'masinis@sepursim.id',
        displayName: 'Masinis Ervan',
        photoURL: null,
        providerId: 'google.com',
      },
      cloudSyncStatus: 'synced',
      lastCloudSyncMs: Date.now(),
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(signedInStore));

    const signedHtml = renderToStaticMarkup(<CloudAccountCard />);
    expect(signedHtml).toContain('Masinis Ervan');
    expect(signedHtml).toContain('masinis@sepursim.id');
    expect(signedHtml).toContain('Cloud Aktif');
    expect(signedHtml).toContain('Sinkronkan');
    expect(signedHtml).toContain('Keluar');
  });
});
