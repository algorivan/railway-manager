import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { buyTrainsetAction, createNewGame } from './engine';
import {
  MAX_CLOUD_FIELD_BYTES,
  compactStateForCloud,
  decideSlotSyncAction,
  decodeCloudStatePayload,
  encodeCloudStatePayload,
  expandCloudState,
  formatFirebaseAuthError,
  getFirebaseConfig,
  serializeStateForCloud,
  utf8ByteLength,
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

  it('compresses >1.5MB late-game GameState well below Firestore 1,048,487-byte limit and restores stations/segments losslessly', async () => {
    let base = createNewGame(
      {
        name: 'PT Mega Empire Cloud',
        code: 'ME',
        primaryColor: '#005a9c',
        accentColor: '#ec7d00',
        tempoMode: 'realistic',
        startingHub: 'west',
        gameMode: 'sandbox',
        createdAtRealMs: 1_700_000_000_000,
      },
      1_700_000_000_000
    );
    // Mutate station & segment fields to verify delta compaction is 100% lossless
    const targetSegId = Object.keys(base.segments)[0];
    base = {
      ...base,
      cash: 1_000_000_000_000,
      stations: {
        ...base.stations,
        GMR: { ...base.stations.GMR, platformCount: 9, unlocked: true },
        SGU: { ...base.stations.SGU, unlocked: true },
      },
      segments: {
        ...base.segments,
        [targetSegId]: {
          ...base.segments[targetSegId],
          isDoubleTrack: true,
          isElectrified: true,
          unlocked: true,
        },
      },
    };
    // Build a huge >1.5 MB raw JSON save (simulating heavy late-game fleet + manifests + logs)
    for (let i = 0; i < 20; i++) {
      base = buyTrainsetAction(base, {
        name: `KA Ekspres ${i + 1}`,
        livery: 'modern',
        locoSpecId: 'CC206',
        carriageSpecIds: ['K1_EXEC', 'K1_EXEC', 'K3_NEWGEN', 'K3_NEWGEN', 'M1_DINING', 'P_POWER'],
      });
    }
    const hugeTrainsets = Object.fromEntries(
      Object.entries(base.trainsets).map(([tid, ts]) => [
        tid,
        {
          ...ts,
          passengerManifest: Array.from({ length: 180 }, (_, idx) => ({
            id: `${tid}_pax_${idx}`,
            originId: 'GMR',
            destId: 'BD',
            classKey: 'economy' as const,
            count: 3,
            paidPerPax: 150_000,
            boardedAtSimSec: 3600 + idx * 10,
          })),
        },
      ])
    );
    const hugeState = {
      ...base,
      trainsets: hugeTrainsets,
      newsLog: Array.from({ length: 300 }, (_, i) => ({
        id: `news_${i}`,
        simTimeSec: i * 120,
        title: `Berita Operasional #${i}`,
        detail: `Detail laporan operasional panjang ke-${i} ` + 'ABCDEFGH12345678'.repeat(60),
        severity: 'info' as const,
      })),
    };

    const rawBytes = utf8ByteLength(JSON.stringify(hugeState));
    expect(rawBytes).toBeGreaterThan(1_048_487);

    // 1. Gzip + delta payload stays dramatically under Firestore's 1,048,487-byte ceiling
    const encoded = await encodeCloudStatePayload(hugeState, MAX_CLOUD_FIELD_BYTES);
    expect(encoded.stateEncoding).toBe('gzip-v1');
    expect(encoded.stateByteLength).toBeLessThan(MAX_CLOUD_FIELD_BYTES);
    expect(encoded.stateByteLength).toBeLessThan(150_000);

    // 2. Roundtrip decode restores mutated stations, segments, waypoints, and all 20 trainsets losslessly
    const restored = await decodeCloudStatePayload(encoded);
    expect(restored).not.toBeNull();
    expect(restored!.company.name).toBe('PT Mega Empire Cloud');
    expect(Object.keys(restored!.trainsets)).toHaveLength(20);
    expect(restored!.stations.GMR.platformCount).toBe(9);
    expect(restored!.stations.SGU.unlocked).toBe(true);
    expect(restored!.segments[targetSegId].isDoubleTrack).toBe(true);
    expect(restored!.segments[targetSegId].isElectrified).toBe(true);
    expect(restored!.segments[targetSegId].waypoints).toEqual(base.segments[targetSegId].waypoints);

    // 3. Plain-JSON fallback also guarantees <= MAX_CLOUD_FIELD_BYTES UTF-8 bytes
    const plainFallback = serializeStateForCloud(hugeState, MAX_CLOUD_FIELD_BYTES);
    expect(utf8ByteLength(plainFallback)).toBeLessThanOrEqual(MAX_CLOUD_FIELD_BYTES);

    // 4. Legacy uncompacted stateJson saves still decode cleanly
    const legacyDecoded = await decodeCloudStatePayload({ stateJson: JSON.stringify(base) });
    expect(legacyDecoded?.company.name).toBe('PT Mega Empire Cloud');

    // 5. Direct compact -> expand check
    const expanded = expandCloudState(compactStateForCloud(base));
    expect(Object.keys(expanded!.stations).length).toBe(Object.keys(base.stations).length);
    expect(Object.keys(expanded!.segments).length).toBe(Object.keys(base.segments).length);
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
