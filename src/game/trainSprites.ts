import { Assets, Texture } from 'pixi.js';
import type { LiveryStyle } from '../sim/types';
import { assetUrl } from '../utils/assetUrl';

/**
 * Miniature real-world proportional train scale on the Java map:
 * Every locomotive and carriage is scaled strictly relative to its actual length in meters!
 * - CC201 (14.2 m) -> 6.25 px long × 2.55 px wide
 * - CC203 (15.2 m) -> 6.69 px long × 2.55 px wide
 * - CC206 (15.8 m) -> 6.95 px long × 2.55 px wide
 * - Coaches (20.0 m) -> 8.80 px long × 2.40 px wide
 * Tight 0.55 px coupler gap keeps consists compact, sleek, and accurately proportional to real length!
 */
export const METERS_TO_WORLD_PX = 0.44;
export const COUPLER_GAP_WORLD_PX = 0.55;

const LOCO_DISPLAY_H = 2.55;
const COACH_DISPLAY_H = 2.4;

const loadedTextures: {
  cc206Top: Texture | null;
  cc205Top: Texture | null;
  cc201Top: Texture | null;
  coachTop: Texture | null;
  wagonGdTop: Texture | null;
  wagonGbTop: Texture | null;
  wagonKkwTop: Texture | null;
  wagonKkbwTop: Texture | null;
} = {
  cc206Top: null,
  cc205Top: null,
  cc201Top: null,
  coachTop: null,
  wagonGdTop: null,
  wagonGbTop: null,
  wagonKkwTop: null,
  wagonKkbwTop: null,
};

let preloadPromise: Promise<void> | null = null;

function loadOptTexture(url: string, assign: (t: Texture) => void): Promise<void> {
  return Assets.load<Texture>(assetUrl(url))
    .then(assign)
    .catch(() => undefined);
}

export function preloadTrainSpriteTextures(): Promise<void> {
  if (!preloadPromise) {
    preloadPromise = Promise.all([
      loadOptTexture('/assets/trains/loco-cc206-top.webp', (t) => {
        loadedTextures.cc206Top = t;
      }),
      loadOptTexture('/assets/trains/loco-cc205-top.webp', (t) => {
        loadedTextures.cc205Top = t;
      }),
      loadOptTexture('/assets/trains/loco-cc201-top.webp', (t) => {
        loadedTextures.cc201Top = t;
      }),
      loadOptTexture('/assets/trains/coach-modern-top.webp', (t) => {
        loadedTextures.coachTop = t;
      }),
      loadOptTexture('/assets/trains/wagon-gd-top.webp', (t) => {
        loadedTextures.wagonGdTop = t;
      }),
      loadOptTexture('/assets/trains/wagon-gb-top.webp', (t) => {
        loadedTextures.wagonGbTop = t;
      }),
      loadOptTexture('/assets/trains/wagon-kkw-top.webp', (t) => {
        loadedTextures.wagonKkwTop = t;
      }),
      loadOptTexture('/assets/trains/wagon-kkbw-top.webp', (t) => {
        loadedTextures.wagonKkbwTop = t;
      }),
    ])
      .then(() => undefined)
      .catch(() => undefined);
  }
  return preloadPromise;
}

export function getLocomotiveTexture(locoSpecId: string): Texture {
  if (locoSpecId.startsWith('KRL_') && loadedTextures.coachTop) {
    return loadedTextures.coachTop;
  }
  if (locoSpecId === 'CC205' && loadedTextures.cc205Top) {
    return loadedTextures.cc205Top;
  }
  if (locoSpecId === 'CC206' && loadedTextures.cc206Top) {
    return loadedTextures.cc206Top;
  }
  if (loadedTextures.cc201Top) {
    return loadedTextures.cc201Top;
  }
  return Texture.WHITE;
}

export function getCarriageTexture(specId?: string): Texture {
  if (specId === 'GD_FLAT' && loadedTextures.wagonGdTop) return loadedTextures.wagonGdTop;
  if (specId === 'GB_BOX' && loadedTextures.wagonGbTop) return loadedTextures.wagonGbTop;
  if (specId === 'KKW_TANK' && loadedTextures.wagonKkwTop) return loadedTextures.wagonKkwTop;
  if (specId === 'KKBW_OPEN' && loadedTextures.wagonKkbwTop) return loadedTextures.wagonKkbwTop;
  return loadedTextures.coachTop ?? Texture.WHITE;
}

export function getUnitTint(specId: string, livery: LiveryStyle, isNight: boolean): number {
  if (specId.startsWith('KRL_EA203')) return isNight ? 0xfdba74 : 0xffffff;
  if (specId.startsWith('KRL_CLI225')) return isNight ? 0xf87171 : 0xfee2e2;
  if (specId.startsWith('KRL_CLI')) return isNight ? 0xfb923c : 0xffedd5;
  if (specId.startsWith('KRL_I9000')) return isNight ? 0xf87171 : 0xfee2e2;
  if (specId.startsWith('KRL_T8500') || specId.startsWith('KRL_TM7000')) return isNight ? 0xfde047 : 0xfef9c3;
  if (specId.startsWith('KRL_TM6000') || specId.startsWith('KRL_203') || specId.startsWith('KRL_205')) return isNight ? 0xfca5a5 : 0xfef2f2;
  if (specId === 'CC205') return isNight ? 0xcbd5e1 : 0xffffff;
  if (specId === 'GD_FLAT') return isNight ? 0xdbeafe : 0xffffff;
  if (specId === 'GB_BOX') return isNight ? 0xffe4c4 : 0xffffff;
  if (specId === 'KKW_TANK') return isNight ? 0xf1f5f9 : 0xffffff;
  if (specId === 'KKBW_OPEN') return isNight ? 0x94a3b8 : 0xffffff;
  if (specId === 'NR_RESCUE') return isNight ? 0xfacc15 : 0xfef08a;
  if (specId === 'KRD_PENOLONG') return isNight ? 0xf59e0b : 0xfde047;
  if (specId === 'MTT_TAMPER' || specId === 'PBR_BALLAST') return isNight ? 0xd97706 : 0xfcd34d;
  if (specId === 'P_POWER') return isNight ? 0x64748b : 0x94a3b8;
  if (specId === 'MP_DINING_POWER') return isNight ? 0xd97706 : 0xfed7aa;
  if (specId === 'K1_LUXURY') return isNight ? 0xb45309 : 0xd6c3a5;
  if (specId === 'M1_DINING') return isNight ? 0xfca5a5 : 0xfde6d8;
  if (specId === 'K1_EXEC') return isNight ? 0xcbd5e1 : 0xe2ecfa;
  if (specId === 'K3_NEWGEN') return isNight ? 0xbae6fd : 0xf1f5f9;
  if (specId === 'K3_PREM') return isNight ? 0x99f6e4 : 0xe6f4f1;
  if (livery === 'plain') return isNight ? 0xcbd5e1 : 0xe2e8f0;
  if (livery === 'vintage') return isNight ? 0xe7d8b1 : 0xfef3c7;
  if (livery === 'stainless') return isNight ? 0xcbd5e1 : 0xf1f5f9;
  return isNight ? 0xe2e8f0 : 0xffffff;
}

/** Real-world meter-proportional display dimensions for any locomotive or carriage */
export function getUnitSpriteDimensions(
  lengthM: number,
  kind: 'loco' | 'coach'
): { w: number; h: number } {
  return {
    w: Number((lengthM * METERS_TO_WORLD_PX).toFixed(2)),
    h: kind === 'loco' ? LOCO_DISPLAY_H : COACH_DISPLAY_H,
  };
}
