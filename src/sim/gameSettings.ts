import type { GraphicsQualityMode } from '../three3d/graphicsProfile';
import type { DioramaThemeSetting } from '../ui/menu/dutyDayPalettes';

export type FpsLimitOption = 0 | 30 | 60;
export type ResolutionCapOption = 'auto' | '1' | '1.5' | '2';
export type AutoSaveIntervalSec = 30 | 60 | 120 | 300;
export type MapThemeOption = 'light' | 'dark';
export type BasemapStyleOption = 'relief' | 'natgeo' | 'minimal' | 'dark';

export interface GameSettings {
  // --- Graphics & Visuals ---
  graphicsQuality: GraphicsQualityMode;
  fpsLimit: FpsLimitOption;
  resolutionCap: ResolutionCapOption;
  mapTheme: MapThemeOption;
  basemapStyle: BasemapStyleOption;
  showTrainBadges: boolean;
  showRouteArrows: boolean;
  showFloatingEvents: boolean;
  reduceMotion: boolean;
  showFpsCounter: boolean;

  // --- Audio & Mixer (0..100) ---
  muted: boolean;
  masterVolume: number;
  sfxVolume: number;
  paVolume: number;
  ambienceVolume: number;
  paAnnouncementsEnabled: boolean;
  uiSoundsEnabled: boolean;

  // --- Additional & Gameplay ---
  showOpsTicker: boolean;
  showActiveTrainsRail: boolean;
  autoSaveIntervalSec: AutoSaveIntervalSec;
  defaultDioramaTheme: DioramaThemeSetting;
}

export const GAME_SETTINGS_STORAGE_KEY = 'sepur_game_settings_v1';

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  // Graphics
  graphicsQuality: 'auto',
  fpsLimit: 60,
  resolutionCap: 'auto',
  mapTheme: 'light',
  basemapStyle: 'relief',
  showTrainBadges: true,
  showRouteArrows: true,
  showFloatingEvents: true,
  reduceMotion: false,
  showFpsCounter: false,

  // Audio
  muted: false,
  masterVolume: 85,
  sfxVolume: 85,
  paVolume: 90,
  ambienceVolume: 65,
  paAnnouncementsEnabled: true,
  uiSoundsEnabled: true,

  // Additional
  showOpsTicker: true,
  showActiveTrainsRail: true,
  autoSaveIntervalSec: 60,
  defaultDioramaTheme: 'auto',
};

function clampPct(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function sanitizeGameSettings(raw: Partial<GameSettings> | null | undefined): GameSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_GAME_SETTINGS };

  const graphicsQuality: GraphicsQualityMode =
    raw.graphicsQuality === 'auto' ||
    raw.graphicsQuality === 'low' ||
    raw.graphicsQuality === 'high' ||
    raw.graphicsQuality === 'ultra'
      ? raw.graphicsQuality
      : DEFAULT_GAME_SETTINGS.graphicsQuality;

  const fpsLimit: FpsLimitOption =
    raw.fpsLimit === 0 || raw.fpsLimit === 30 || raw.fpsLimit === 60
      ? raw.fpsLimit
      : DEFAULT_GAME_SETTINGS.fpsLimit;

  const resolutionCap: ResolutionCapOption =
    raw.resolutionCap === 'auto' ||
    raw.resolutionCap === '1' ||
    raw.resolutionCap === '1.5' ||
    raw.resolutionCap === '2'
      ? raw.resolutionCap
      : DEFAULT_GAME_SETTINGS.resolutionCap;

  const mapTheme: MapThemeOption =
    raw.mapTheme === 'dark' || raw.mapTheme === 'light'
      ? raw.mapTheme
      : DEFAULT_GAME_SETTINGS.mapTheme;

  const basemapStyle: BasemapStyleOption =
    raw.basemapStyle === 'relief' ||
    raw.basemapStyle === 'natgeo' ||
    raw.basemapStyle === 'minimal' ||
    raw.basemapStyle === 'dark'
      ? raw.basemapStyle
      : DEFAULT_GAME_SETTINGS.basemapStyle;

  const autoSaveIntervalSec: AutoSaveIntervalSec =
    raw.autoSaveIntervalSec === 30 ||
    raw.autoSaveIntervalSec === 60 ||
    raw.autoSaveIntervalSec === 120 ||
    raw.autoSaveIntervalSec === 300
      ? raw.autoSaveIntervalSec
      : DEFAULT_GAME_SETTINGS.autoSaveIntervalSec;

  const defaultDioramaTheme: DioramaThemeSetting =
    raw.defaultDioramaTheme === 'auto' ||
    raw.defaultDioramaTheme === 'dusk' ||
    raw.defaultDioramaTheme === 'morning' ||
    raw.defaultDioramaTheme === 'night'
      ? raw.defaultDioramaTheme
      : DEFAULT_GAME_SETTINGS.defaultDioramaTheme;

  return {
    graphicsQuality,
    fpsLimit,
    resolutionCap,
    mapTheme,
    basemapStyle,
    showTrainBadges:
      typeof raw.showTrainBadges === 'boolean'
        ? raw.showTrainBadges
        : DEFAULT_GAME_SETTINGS.showTrainBadges,
    showRouteArrows:
      typeof raw.showRouteArrows === 'boolean'
        ? raw.showRouteArrows
        : DEFAULT_GAME_SETTINGS.showRouteArrows,
    showFloatingEvents:
      typeof raw.showFloatingEvents === 'boolean'
        ? raw.showFloatingEvents
        : DEFAULT_GAME_SETTINGS.showFloatingEvents,
    reduceMotion:
      typeof raw.reduceMotion === 'boolean'
        ? raw.reduceMotion
        : DEFAULT_GAME_SETTINGS.reduceMotion,
    showFpsCounter:
      typeof raw.showFpsCounter === 'boolean'
        ? raw.showFpsCounter
        : DEFAULT_GAME_SETTINGS.showFpsCounter,

    muted: typeof raw.muted === 'boolean' ? raw.muted : DEFAULT_GAME_SETTINGS.muted,
    masterVolume: clampPct(raw.masterVolume, DEFAULT_GAME_SETTINGS.masterVolume),
    sfxVolume: clampPct(raw.sfxVolume, DEFAULT_GAME_SETTINGS.sfxVolume),
    paVolume: clampPct(raw.paVolume, DEFAULT_GAME_SETTINGS.paVolume),
    ambienceVolume: clampPct(raw.ambienceVolume, DEFAULT_GAME_SETTINGS.ambienceVolume),
    paAnnouncementsEnabled:
      typeof raw.paAnnouncementsEnabled === 'boolean'
        ? raw.paAnnouncementsEnabled
        : DEFAULT_GAME_SETTINGS.paAnnouncementsEnabled,
    uiSoundsEnabled:
      typeof raw.uiSoundsEnabled === 'boolean'
        ? raw.uiSoundsEnabled
        : DEFAULT_GAME_SETTINGS.uiSoundsEnabled,

    showOpsTicker:
      typeof raw.showOpsTicker === 'boolean'
        ? raw.showOpsTicker
        : DEFAULT_GAME_SETTINGS.showOpsTicker,
    showActiveTrainsRail:
      typeof raw.showActiveTrainsRail === 'boolean'
        ? raw.showActiveTrainsRail
        : DEFAULT_GAME_SETTINGS.showActiveTrainsRail,
    autoSaveIntervalSec,
    defaultDioramaTheme,
  };
}

export function loadGameSettings(): GameSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_GAME_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(GAME_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GAME_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return sanitizeGameSettings(parsed);
  } catch {
    return { ...DEFAULT_GAME_SETTINGS };
  }
}

export function saveGameSettings(settings: GameSettings): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(GAME_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota or storage disabled errors
  }
}

export function resolveEffectiveDprCap(
  resolutionCap: ResolutionCapOption,
  isMobileLike: boolean,
  devicePixelRatio = 1
): number {
  const dpr = Math.max(1, devicePixelRatio || 1);
  if (resolutionCap === 'auto') {
    return Math.min(dpr, isMobileLike ? 1.5 : 2);
  }
  const numeric = Number(resolutionCap);
  return Math.min(dpr, Number.isFinite(numeric) && numeric >= 1 ? numeric : 1.5);
}
