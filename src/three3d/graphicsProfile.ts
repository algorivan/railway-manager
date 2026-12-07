export type GraphicsQualityMode = 'auto' | 'low' | 'high' | 'ultra';
export type ResolvedGraphicsTier = 'low' | 'high' | 'ultra';

export interface GraphicsProfileContext {
  isMobileViewport: boolean;
  isDesktopNative: boolean;
  devicePixelRatio: number;
}

export interface ResolvedGraphicsProfile {
  tier: ResolvedGraphicsTier;
  label: string;
  antialias: boolean;
  pixelRatio: number;
  shadowMapSize: 512 | 1024 | 2048;
  cameraFar: number;
  fogNear: number;
  fogFar: number;
  enableHeadlightBeams: boolean;
  enableDieselExhaust: boolean;
  maxTrees: number;
}

/**
 * Resolves the optimal 3D graphics settings for Android WebView, Desktop Browser,
 * and Desktop Native (Tauri 2) GPUs.
 */
export function resolveGraphicsProfile(
  mode: GraphicsQualityMode,
  ctx: GraphicsProfileContext
): ResolvedGraphicsProfile {
  const tier: ResolvedGraphicsTier =
    mode !== 'auto'
      ? mode
      : ctx.isDesktopNative
        ? 'ultra'
        : ctx.isMobileViewport
          ? 'low'
          : 'high';

  const dpr = Math.max(1, ctx.devicePixelRatio || 1);

  if (tier === 'ultra') {
    return {
      tier: 'ultra',
      label: 'Ultra Desktop',
      antialias: true,
      pixelRatio: Math.min(dpr, 2),
      shadowMapSize: 2048,
      cameraFar: 1350,
      fogNear: 210,
      fogFar: 760,
      enableHeadlightBeams: true,
      enableDieselExhaust: true,
      maxTrees: 88,
    };
  }

  if (tier === 'high') {
    return {
      tier: 'high',
      label: 'Tinggi',
      antialias: true,
      pixelRatio: Math.min(dpr, 2),
      shadowMapSize: 1024,
      cameraFar: 1050,
      fogNear: 170,
      fogFar: 620,
      enableHeadlightBeams: true,
      enableDieselExhaust: true,
      maxTrees: 64,
    };
  }

  return {
    tier: 'low',
    label: 'Hemat',
    antialias: false,
    pixelRatio: Math.min(dpr, 1.5),
    shadowMapSize: 512,
    cameraFar: 820,
    fogNear: 135,
    fogFar: 480,
    enableHeadlightBeams: false,
    enableDieselExhaust: false,
    maxTrees: 44,
  };
}
