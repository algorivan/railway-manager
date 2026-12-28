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

/**
 * Top-down map sprites by spec id, front facing right. Those rendered from the 3D models are
 * regenerated with `node tools/rolling-stock/render_topdown.mjs`.
 */
export const TRAIN_SPRITE_FILES: Readonly<Record<string, string>> = {
  CC201: 'loco-cc201-top.webp',
  CC203: 'loco-cc203-top.webp',
  CC205: 'loco-cc205-top.webp',
  CC206: 'loco-cc206-top.webp',
  BB303: 'loco-bb303-top.webp',
  BB304: 'loco-bb304-top.webp',
  KRL_T8500_TC: 'krl-t8500-tc-top.webp',
  KRL_T8500_M: 'krl-t8500-m-top.webp',
  KRL_203_TC: 'krl-203-tc-top.webp',
  KRL_203_M: 'krl-203-m-top.webp',
  KRL_205_TC: 'krl-205-tc-top.webp',
  KRL_205_M: 'krl-205-m-top.webp',
  KRL_TM6000_TC: 'krl-tm6000-tc-top.webp',
  KRL_TM6000_M: 'krl-tm6000-m-top.webp',
  KRL_TM7000_TC: 'krl-tm7000-tc-top.webp',
  KRL_TM7000_M: 'krl-tm7000-m-top.webp',
  KRL_I9000_TC: 'krl-i9000-tc-top.webp',
  KRL_I9000_M: 'krl-i9000-m-top.webp',
  KRL_EA203_TC: 'krl-ea203-tc-top.webp',
  KRL_EA203_M: 'krl-ea203-m-top.webp',
  KRL_CLI_TC: 'krl-cli-tc-top.webp',
  KRL_CLI_M: 'krl-cli-m-top.webp',
  KRL_CLI225_TC: 'krl-cli225-tc-top.webp',
  KRL_CLI225_M: 'krl-cli225-m-top.webp',
  K1_LUXURY: 'coach-luxury-top.webp',
  M1_DINING: 'coach-dining-top.webp',
  P_POWER: 'coach-power-top.webp',
  GD_FLAT: 'wagon-gd-top.webp',
  GB_BOX: 'wagon-gb-top.webp',
  KKW_TANK: 'wagon-kkw-top.webp',
  KKBW_OPEN: 'wagon-kkbw-top.webp',
};

const COACH_SPRITE_FILE = 'coach-modern-top.webp';
const loadedTextures = new Map<string, Texture>();

let preloadPromise: Promise<void> | null = null;

function loadSpriteTexture(file: string): Promise<void> {
  return Assets.load<Texture>(assetUrl(`/assets/trains/${file}`))
    .then((texture) => {
      loadedTextures.set(file, texture);
    })
    .catch(() => undefined);
}

export function preloadTrainSpriteTextures(): Promise<void> {
  preloadPromise ??= Promise.all(
    [COACH_SPRITE_FILE, ...Object.values(TRAIN_SPRITE_FILES)].map(loadSpriteTexture)
  ).then(() => undefined);
  return preloadPromise;
}

function getSpriteTexture(specId: string | undefined, fallbackFile: string): Texture {
  const file = specId ? TRAIN_SPRITE_FILES[specId] : undefined;
  return (
    (file ? loadedTextures.get(file) : undefined) ??
    loadedTextures.get(fallbackFile) ??
    Texture.WHITE
  );
}

export function getLocomotiveTexture(locoSpecId: string): Texture {
  return getSpriteTexture(
    locoSpecId,
    locoSpecId.startsWith('KRL_') ? COACH_SPRITE_FILE : TRAIN_SPRITE_FILES.CC201
  );
}

export function getCarriageTexture(specId?: string): Texture {
  return getSpriteTexture(specId, COACH_SPRITE_FILE);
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
  if (specId === 'P_POWER') return isNight ? 0xb6c2d2 : 0xffffff;
  if (specId === 'MP_DINING_POWER') return isNight ? 0xd97706 : 0xfed7aa;
  if (specId === 'K1_LUXURY') return isNight ? 0xd9c7a0 : 0xfbf3e2;
  if (specId === 'M1_DINING') return isNight ? 0xe8c9bd : 0xffffff;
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
