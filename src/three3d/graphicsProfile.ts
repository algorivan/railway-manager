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
  anisotropy: 4 | 8 | 16;
  shadowMapSize: 512 | 1024 | 2048;
  shadowRadius: number;
  /** Shadow-map refresh cadence in frames (2 = 30 Hz shadow updates on low/mobile tier) */
  shadowUpdateIntervalFrames: 1 | 2;
  /** Skip wheel rotation transforms beyond this distance from camera (meters) */
  wheelLodDistanceM: number;
  /** Fixed pre-allocated diesel exhaust mesh pool capacity (0 = disabled) */
  maxExhaustPuffs: number;
  cameraFar: number;
  fogNear: number;
  fogFar: number;
  enableHeadlightBeams: boolean;
  enableDieselExhaust: boolean;
  enablePostProcess: boolean;
  enableVolumetricShaders: boolean;
  cloudShaderOctaves: 2 | 3;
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
      anisotropy: 16,
      shadowMapSize: 2048,
      shadowRadius: 3.0,
      shadowUpdateIntervalFrames: 1,
      wheelLodDistanceM: 240,
      maxExhaustPuffs: 26,
      cameraFar: 1350,
      fogNear: 210,
      fogFar: 760,
      enableHeadlightBeams: true,
      enableDieselExhaust: true,
      enablePostProcess: true,
      enableVolumetricShaders: true,
      cloudShaderOctaves: 3,
      maxTrees: 88,
    };
  }

  if (tier === 'high') {
    return {
      tier: 'high',
      label: 'Tinggi',
      antialias: true,
      pixelRatio: Math.min(dpr, 2),
      anisotropy: 8,
      shadowMapSize: 1024,
      shadowRadius: 2.4,
      shadowUpdateIntervalFrames: 1,
      wheelLodDistanceM: 180,
      maxExhaustPuffs: 16,
      cameraFar: 1050,
      fogNear: 170,
      fogFar: 620,
      enableHeadlightBeams: true,
      enableDieselExhaust: true,
      enablePostProcess: true,
      enableVolumetricShaders: true,
      cloudShaderOctaves: 3,
      maxTrees: 64,
    };
  }

  return {
    tier: 'low',
    label: 'Hemat',
    antialias: dpr <= 1.5,
    pixelRatio: Math.min(dpr, 1.5),
    anisotropy: 4,
    shadowMapSize: 512,
    shadowRadius: 1.6,
    shadowUpdateIntervalFrames: 2,
    wheelLodDistanceM: 115,
    maxExhaustPuffs: 0,
    cameraFar: 820,
    fogNear: 135,
    fogFar: 480,
    enableHeadlightBeams: false,
    enableDieselExhaust: false,
    enablePostProcess: false,
    enableVolumetricShaders: false,
    cloudShaderOctaves: 2,
    maxTrees: 44,
  };
}
