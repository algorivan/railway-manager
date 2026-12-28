import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sfx } from '../audio/sfx';
import {
  DEFAULT_GAME_SETTINGS,
  GAME_SETTINGS_STORAGE_KEY,
  loadGameSettings,
  resolveEffectiveDprCap,
  sanitizeGameSettings,
  saveGameSettings,
  type GameSettings,
} from '../sim/gameSettings';
import { useGameStore } from '../store/useGameStore';
import { OptionsModal } from './OptionsModal';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

function mockStore(settingsOverrides: Partial<GameSettings> = {}) {
  const state = {
    settings: { ...DEFAULT_GAME_SETTINGS, ...settingsOverrides },
    updateSettings: vi.fn(),
    resetSettings: vi.fn(),
    setActivePanel: vi.fn(),
  };
  vi.mocked(useGameStore).mockImplementation((selector: (s: never) => unknown) =>
    selector(state as never)
  );
  return state;
}

describe('gameSettings module', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sanitizes invalid enum values and clamps out-of-range mixer percentages', () => {
    const sanitized = sanitizeGameSettings({
      graphicsQuality: 'invalid_preset' as never,
      fpsLimit: 144 as never,
      resolutionCap: '4' as never,
      basemapStyle: 'satellite' as never,
      autoSaveIntervalSec: 10 as never,
      defaultDioramaTheme: 'midnight' as never,
      masterVolume: 185,
      sfxVolume: -20,
      paVolume: 74.6,
      ambienceVolume: Number.NaN,
      showFpsCounter: true,
      reduceMotion: true,
    });

    expect(sanitized.graphicsQuality).toBe(DEFAULT_GAME_SETTINGS.graphicsQuality);
    expect(sanitized.fpsLimit).toBe(DEFAULT_GAME_SETTINGS.fpsLimit);
    expect(sanitized.resolutionCap).toBe(DEFAULT_GAME_SETTINGS.resolutionCap);
    expect(sanitized.basemapStyle).toBe(DEFAULT_GAME_SETTINGS.basemapStyle);
    expect(sanitized.autoSaveIntervalSec).toBe(DEFAULT_GAME_SETTINGS.autoSaveIntervalSec);
    expect(sanitized.defaultDioramaTheme).toBe(DEFAULT_GAME_SETTINGS.defaultDioramaTheme);
    expect(sanitized.masterVolume).toBe(100);
    expect(sanitized.sfxVolume).toBe(0);
    expect(sanitized.paVolume).toBe(75);
    expect(sanitized.ambienceVolume).toBe(DEFAULT_GAME_SETTINGS.ambienceVolume);
    expect(sanitized.showFpsCounter).toBe(true);
    expect(sanitized.reduceMotion).toBe(true);
  });

  it('resolves DPR caps cleanly for desktop, mobile, and explicit overrides', () => {
    expect(resolveEffectiveDprCap('auto', true, 3)).toBe(1.5);
    expect(resolveEffectiveDprCap('auto', false, 3)).toBe(2);
    expect(resolveEffectiveDprCap('1', false, 2.5)).toBe(1);
    expect(resolveEffectiveDprCap('1.5', false, 2)).toBe(1.5);
    expect(resolveEffectiveDprCap('2', true, 1.25)).toBe(1.25);
  });

  it('persists and reloads GameSettings through localStorage', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, val: string) => {
          store.set(key, val);
        },
      },
    });

    const custom: GameSettings = {
      ...DEFAULT_GAME_SETTINGS,
      graphicsQuality: 'ultra',
      fpsLimit: 30,
      resolutionCap: '1.5',
      basemapStyle: 'dark',
      mapTheme: 'dark',
      masterVolume: 70,
      paVolume: 55,
      autoSaveIntervalSec: 120,
      defaultDioramaTheme: 'night',
      showFpsCounter: true,
    };

    saveGameSettings(custom);
    expect(store.has(GAME_SETTINGS_STORAGE_KEY)).toBe(true);
    expect(loadGameSettings()).toEqual(custom);
  });

  it('applies audio mixer settings safely to SfxEngine in headless mode', () => {
    sfx.applyAudioSettings({
      muted: true,
      masterVolume: 40,
      sfxVolume: 60,
      paVolume: 80,
      ambienceVolume: 30,
      paAnnouncementsEnabled: false,
      uiSoundsEnabled: false,
    });
    expect(sfx.muted).toBe(true);

    sfx.applyAudioSettings({
      muted: false,
      masterVolume: 85,
      sfxVolume: 85,
      paVolume: 90,
      ambienceVolume: 65,
      paAnnouncementsEnabled: true,
      uiSoundsEnabled: true,
    });
    expect(sfx.muted).toBe(false);
  });
});

describe('OptionsModal UI', () => {
  it('renders Graphics & Display tab controls with quality presets, FPS, DPR, basemap, and visual toggles', () => {
    mockStore({
      graphicsQuality: 'high',
      fpsLimit: 30,
      resolutionCap: '1.5',
      basemapStyle: 'dark',
      showFpsCounter: true,
    });

    const html = renderToStaticMarkup(<OptionsModal initialTab="graphics" />);

    expect(html).toContain('Pengaturan Permainan (Options)');
    expect(html).toContain('Grafis &amp; Tampilan');
    expect(html).toContain('Audio &amp; Suara');
    expect(html).toContain('Tambahan');
    expect(html).toContain('KUALITAS RENDER 3D &amp; 2D');
    expect(html).toContain('Otomatis');
    expect(html).toContain('Hemat');
    expect(html).toContain('Tinggi');
    expect(html).toContain('Ultra');
    expect(html).toContain('30 FPS (Hemat)');
    expect(html).toContain('60 FPS (Stabil)');
    expect(html).toContain('Tanpa Batas');
    expect(html).toContain('Radar Gelap');
    expect(html).toContain('Label &amp; Badge Kereta di Peta');
    expect(html).toContain('Tampilkan Counter FPS');
  });

  it('renders Audio & Mixer tab controls with 4 channel sliders and live audio test buttons', () => {
    mockStore({
      muted: false,
      masterVolume: 95,
      sfxVolume: 75,
      paVolume: 80,
      ambienceVolume: 50,
    });

    const html = renderToStaticMarkup(<OptionsModal initialTab="audio" />);

    expect(html).toContain('MIXER VOLUME PER KANAL');
    expect(html).toContain('Bisukan Semua Suara (Mute)');
    expect(html).toContain('Volume Utama (Master)');
    expect(html).toContain('95%');
    expect(html).toContain('Efek Kereta, Klakson &amp; Rel (SFX)');
    expect(html).toContain('75%');
    expect(html).toContain('Pengumuman PA &amp; Bel Stasiun');
    expect(html).toContain('80%');
    expect(html).toContain('Suasana Stasiun &amp; Antarmuka (UI)');
    expect(html).toContain('50%');
    expect(html).toContain('Tes Klakson (S.35)');
    expect(html).toContain('Tes Bel Stasiun');
    expect(html).toContain('Tes Pengumuman PA');
  });

  it('renders Additional & Gameplay tab with HUD toggles, autosave, diorama theme, notifications, fullscreen, and reset', () => {
    mockStore({
      autoSaveIntervalSec: 120,
      defaultDioramaTheme: 'night',
      showOpsTicker: false,
      showActiveTrainsRail: true,
    });

    const html = renderToStaticMarkup(<OptionsModal initialTab="additional" />);

    expect(html).toContain('ANTARMUKA &amp; GAMEPLAY');
    expect(html).toContain('Running Text Info Operasi (Ops Ticker)');
    expect(html).toContain('Panel Daftar Dinas Kereta (Kiri)');
    expect(html).toContain('Suasana Menu Utama');
    expect(html).toContain('Ikuti Jam');
    expect(html).toContain('Interval Auto-Save Lokal');
    expect(html).toContain('NOTIFIKASI PERANGKAT (ANDROID &amp; WEB)');
    expect(html).toContain('Kirim Tes Notifikasi');
    expect(html).toContain('Layar Penuh (Fullscreen)');
    expect(html).toContain('Reset ke Default');
  });
});
