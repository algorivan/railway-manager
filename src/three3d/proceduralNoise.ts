import * as THREE from 'three';
import type { Station } from '../sim/types';
import { AssetRegistry3D } from './assetRegistry';

/**
 * Deterministic Tileable Procedural Noise & PBR Map Generator for Indonesia Railway Manager 3D:
 * - Periodic 2D Value FBM (`tileableFbm2D`) & Periodic Worley/Voronoi Cellular Noise (`tileableVoronoi2D`)
 * - 3x3 Sobel Height-to-Tangent-Space Normal Map converter (`heightFieldToNormalRgba`)
 * - Packed ORM (R=Ambient Occlusion, G=Roughness, B=Metalness) generator (`packOrmRgba`)
 * - Ready-to-use PBR map sets for crushed andesite ballast, terrazzo platforms, concrete sleepers,
 *   tactile yellow warning strips, asphalt roads, heritage tropical stucco, and terrain grounds.
 */

export interface ProceduralPbrMapSet {
  normalMap: THREE.DataTexture;
  ormMap: THREE.DataTexture;
}

function hash2Int(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function hash2Pair(ix: number, iy: number, seed: number): [number, number] {
  return [hash2Int(ix, iy, seed), hash2Int(ix, iy, seed + 1013904223)];
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep01(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/**
 * Seamless tileable 2D value noise over [0, 1) x [0, 1) with integer wrap period.
 */
export function tileableValueNoise2D(
  u: number,
  v: number,
  periodX: number,
  periodY: number,
  seed: number
): number {
  const px = Math.max(1, Math.round(periodX));
  const py = Math.max(1, Math.round(periodY));
  const x = (((u % 1) + 1) % 1) * px;
  const y = (((v % 1) + 1) % 1) * py;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = (x0 + 1) % px;
  const y1 = (y0 + 1) % py;
  const fx = smoothstep01(x - x0);
  const fy = smoothstep01(y - y0);

  const a = hash2Int(x0, y0, seed);
  const b = hash2Int(x1, y0, seed);
  const c = hash2Int(x0, y1, seed);
  const d = hash2Int(x1, y1, seed);

  const ab = a + (b - a) * fx;
  const cd = c + (d - c) * fx;
  return ab + (cd - ab) * fy;
}

/**
 * Seamless multi-octave tileable Fractal Brownian Motion (FBM) noise in [0, 1].
 */
export function tileableFbm2D(
  u: number,
  v: number,
  basePeriodX: number,
  basePeriodY: number,
  octaves = 4,
  seed = 1337
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = Math.max(1, Math.round(basePeriodX));
  let py = Math.max(1, Math.round(basePeriodY));
  for (let o = 0; o < octaves; o++) {
    sum += tileableValueNoise2D(u, v, px, py, seed + o * 7919) * amp;
    norm += amp;
    px *= 2;
    py *= 2;
    amp *= 0.5;
  }
  return norm > 0 ? sum / norm : 0.5;
}

/**
 * Seamless tileable 2D Worley / Voronoi cellular noise.
 * Returns nearest distance `f1`, second-nearest `f2`, and crisp stone/crack ridge `edge = f2 - f1`.
 */
export function tileableVoronoi2D(
  u: number,
  v: number,
  cellsX: number,
  cellsY: number,
  seed = 4242
): { f1: number; f2: number; edge: number; cellId: number } {
  const cxN = Math.max(1, Math.round(cellsX));
  const cyN = Math.max(1, Math.round(cellsY));
  const gx = (((u % 1) + 1) % 1) * cxN;
  const gy = (((v % 1) + 1) % 1) * cyN;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;

  let f1 = 8.0;
  let f2 = 8.0;
  let cellId = 0;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = (((ix + dx) % cxN) + cxN) % cxN;
      const ny = (((iy + dy) % cyN) + cyN) % cyN;
      const [ox, oy] = hash2Pair(nx, ny, seed);
      const rx = dx + ox - fx;
      const ry = dy + oy - fy;
      const dist = Math.hypot(rx, ry);
      if (dist < f1) {
        f2 = f1;
        f1 = dist;
        cellId = hash2Int(nx, ny, seed + 31337);
      } else if (dist < f2) {
        f2 = dist;
      }
    }
  }

  return { f1: clamp01(f1), f2: clamp01(f2), edge: clamp01(f2 - f1), cellId };
}

/**
 * Converts a scalar heightfield [0..1] (length w*h) into a seamless tangent-space RGB normal map.
 */
export function heightFieldToNormalRgba(
  heights: Float32Array,
  width: number,
  height: number,
  strength = 2.2
): Uint8Array {
  const out = new Uint8Array(width * height * 4);
  const sample = (x: number, y: number): number => {
    const wx = ((x % width) + width) % width;
    const wy = ((y % height) + height) % height;
    return heights[wy * width + wx];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // 3x3 Sobel gradient for smooth anti-aliased tangent-space normals
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;

      let nx = -dX;
      let ny = -dY;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * width + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  return out;
}

/**
 * Packs Ambient Occlusion (R), Roughness (G), and Metalness (B) float arrays [0..1] into RGBA bytes.
 */
export function packOrmRgba(
  ao: Float32Array,
  roughness: Float32Array,
  metalness: Float32Array,
  width: number,
  height: number
): Uint8Array {
  const len = width * height;
  const out = new Uint8Array(len * 4);
  for (let i = 0; i < len; i++) {
    const idx = i * 4;
    out[idx] = Math.round(clamp01(ao[i]) * 255);
    out[idx + 1] = Math.round(clamp01(roughness[i]) * 255);
    out[idx + 2] = Math.round(clamp01(metalness[i]) * 255);
    out[idx + 3] = 255;
  }
  return out;
}

function buildPbrMapSet(
  registry: AssetRegistry3D,
  keyPrefix: string,
  width: number,
  height: number,
  normalStrength: number,
  fill: (
    u: number,
    v: number,
    x: number,
    y: number
  ) => { height: number; ao: number; roughness: number; metalness: number },
  wrapOpts?: { wrapS?: THREE.Wrapping; wrapT?: THREE.Wrapping; repeatX?: number; repeatY?: number }
): ProceduralPbrMapSet {
  const normKey = `${keyPrefix}:normal`;
  const ormKey = `${keyPrefix}:orm`;

  // Compute all 4 channels in one pass if not already cached
  let cachedHeight: Float32Array | null = null;
  let cachedAo: Float32Array | null = null;
  let cachedRough: Float32Array | null = null;
  let cachedMetal: Float32Array | null = null;

  const ensureFields = () => {
    if (cachedHeight) return;
    const len = width * height;
    cachedHeight = new Float32Array(len);
    cachedAo = new Float32Array(len);
    cachedRough = new Float32Array(len);
    cachedMetal = new Float32Array(len);
    for (let y = 0; y < height; y++) {
      const v = y / height;
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const res = fill(u, v, x, y);
        const idx = y * width + x;
        cachedHeight[idx] = res.height;
        cachedAo[idx] = res.ao;
        cachedRough[idx] = res.roughness;
        cachedMetal[idx] = res.metalness;
      }
    }
  };

  const normalMap = registry.getDataTexture(
    normKey,
    width,
    height,
    (w, h) => {
      ensureFields();
      return heightFieldToNormalRgba(cachedHeight!, w, h, normalStrength);
    },
    wrapOpts
  );

  const ormMap = registry.getDataTexture(
    ormKey,
    width,
    height,
    (w, h) => {
      ensureFields();
      return packOrmRgba(cachedAo!, cachedRough!, cachedMetal!, w, h);
    },
    wrapOpts
  );

  return { normalMap, ormMap };
}

// ============================================================================
// SURFACE-SPECIFIC PROCEDURAL PBR MAP SETS (NOISE + NORMAL + ROUGHNESS + AO)
// ============================================================================

/**
 * 1. Crushed Andesite Railway Ballast (Voronoi angular stone facets + deep crevice AO + oily center band)
 */
export function createBallastPbrMaps(
  registry: AssetRegistry3D,
  repeatZ = 140
): ProceduralPbrMapSet {
  return buildPbrMapSet(
    registry,
    `pbr:ballast:${repeatZ}`,
    192,
    192,
    3.0,
    (u, v) => {
      const vorA = tileableVoronoi2D(u, v, 18, 18, 1337);
      const vorB = tileableVoronoi2D(u, v, 34, 34, 7331);
      const grain = tileableFbm2D(u, v, 16, 16, 3, 2111);

      const stoneA = smoothstep01(vorA.edge * 4.2);
      const stoneB = smoothstep01(vorB.edge * 3.8);
      const height = clamp01(stoneA * 0.62 + stoneB * 0.24 + grain * 0.14);

      // Deep dark crevice AO between stones; brighter on top facets
      const ao = clamp01(0.46 + stoneA * 0.42 + stoneB * 0.12);

      // Oily center locomotive drip band (u ≈ 0.5) has slightly lower roughness than dry shoulder stones
      const centerOil = Math.exp(-Math.pow((u - 0.5) / 0.16, 2));
      const roughness = clamp01(0.95 - centerOil * 0.26 - (grain - 0.5) * 0.12);

      return { height, ao, roughness, metalness: 0.03 + centerOil * 0.04 };
    },
    {
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.RepeatWrapping,
      repeatX: 1,
      repeatY: repeatZ,
    }
  );
}

/**
 * 2. Indonesian Station Terrazzo Platform Tiles (grout crevices + semi-polished stone tiles + micro speckle)
 */
export function createTerrazzoPlatformPbrMaps(
  registry: AssetRegistry3D,
  repeatX = 2,
  repeatZ = 36
): ProceduralPbrMapSet {
  return buildPbrMapSet(
    registry,
    `pbr:terrazzo:${repeatX}x${repeatZ}`,
    192,
    192,
    2.1,
    (u, v) => {
      const tiles = 6;
      const tx = (u * tiles) % 1;
      const ty = (v * tiles) % 1;
      const dEdge = Math.min(tx, 1 - tx, ty, 1 - ty);
      const groutMask = 1 - smoothstep01(dEdge / 0.055); // 1 inside grout joint, 0 on tile face

      const chip = tileableVoronoi2D(u, v, 28, 28, 4242);
      const micro = tileableFbm2D(u, v, 12, 12, 3, 8821);

      const height = clamp01((1 - groutMask * 0.72) * (0.86 + micro * 0.1 + chip.cellId * 0.04));
      const ao = clamp01(1.0 - groutMask * 0.42 - (1 - micro) * 0.06);
      // Semi-glossy terrazzo tile (0.34..0.46) vs rough matte cement grout (0.90)
      const roughness = clamp01(0.36 + chip.cellId * 0.1 + groutMask * 0.52);

      return { height, ao, roughness, metalness: 0.04 };
    },
    { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, repeatX, repeatY: repeatZ }
  );
}

/**
 * 3. Prestressed Concrete Sleeper (pores + Pandrol rail-seat rust + bevel AO)
 */
export function createConcreteSleeperPbrMaps(registry: AssetRegistry3D): ProceduralPbrMapSet {
  return buildPbrMapSet(
    registry,
    'pbr:sleeper',
    128,
    64,
    2.4,
    (u, v) => {
      const fbm = tileableFbm2D(u, v, 10, 4, 3, 9001);
      const pores = tileableVoronoi2D(u, v, 24, 10, 9011);
      const poreDip = pores.f1 < 0.22 ? (0.22 - pores.f1) * 1.4 : 0;

      // Pandrol rail seat recesses around u = 0.264 & u = 0.736
      const seatL = Math.exp(-Math.pow((u - 0.264) / 0.048, 2));
      const seatR = Math.exp(-Math.pow((u - 0.736) / 0.048, 2));
      const railSeat = Math.max(seatL, seatR);
      const edgeBevel = smoothstep01(Math.min(v, 1 - v) / 0.12);

      const height = clamp01(0.65 + fbm * 0.22 - poreDip - railSeat * 0.18) * (0.75 + 0.25 * edgeBevel);
      const ao = clamp01(0.76 + edgeBevel * 0.22 - railSeat * 0.24 - poreDip * 0.2);
      const roughness = clamp01(0.84 + fbm * 0.12 + railSeat * 0.06);

      return { height, ao, roughness, metalness: 0.03 + railSeat * 0.08 };
    },
    { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
  );
}

/**
 * 4. Yellow Tactile Platform Warning Strip (true 3D raised dome normals & contact AO)
 */
export function createSafetyTactilePbrMaps(
  registry: AssetRegistry3D,
  repeatZ = 42
): ProceduralPbrMapSet {
  return buildPbrMapSet(
    registry,
    `pbr:tactile:${repeatZ}`,
    96,
    128,
    3.4,
    (u, v) => {
      const gx = (u * 4) % 1;
      const gy = (v * 6) % 1;
      const dist = Math.hypot(gx - 0.5, gy - 0.5);
      const dome = smoothstep01((0.36 - dist) / 0.18);
      const border = u < 0.08 || u > 0.92 ? 1 : 0;

      const height = clamp01(0.28 + dome * 0.68 - border * 0.12);
      const ao = clamp01(0.76 + dome * 0.22 - (dist > 0.3 && dist < 0.44 ? 0.18 : 0));
      const roughness = clamp01(0.56 - dome * 0.14 + border * 0.22);

      return { height, ao, roughness, metalness: 0.04 };
    },
    { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.RepeatWrapping, repeatX: 1, repeatY: repeatZ }
  );
}

/**
 * 5. Indonesian Tropical Asphalt Road & Plaza Paving (fine aggregate + tar patches)
 */
export function createAsphaltRoadPbrMaps(
  registry: AssetRegistry3D,
  repeatX = 4,
  repeatY = 18
): ProceduralPbrMapSet {
  return buildPbrMapSet(
    registry,
    `pbr:asphalt:${repeatX}x${repeatY}`,
    160,
    160,
    2.5,
    (u, v) => {
      const agg = tileableVoronoi2D(u, v, 36, 36, 5150);
      const macro = tileableFbm2D(u, v, 6, 6, 4, 5199);
      const height = clamp01(0.45 + agg.edge * 0.35 + macro * 0.2);
      const ao = clamp01(0.72 + agg.edge * 0.2 + macro * 0.08);
      // Worn tire tracks slightly smoother than fresh aggregate
      const roughness = clamp01(0.76 + macro * 0.18 - (1 - agg.edge) * 0.08);
      return { height, ao, roughness, metalness: 0.03 };
    },
    { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, repeatX, repeatY }
  );
}

/**
 * 6. Tropical Terrain Ground PBR (wind-rippled coastal sand, highland volcanic grass/soil, urban concrete)
 */
export function createTropicalGroundPbrMaps(
  registry: AssetRegistry3D,
  terrain: Station['terrain'] | 'gambir-park'
): ProceduralPbrMapSet {
  return buildPbrMapSet(
    registry,
    `pbr:ground:${terrain}`,
    192,
    192,
    terrain === 'coastal' ? 1.8 : 2.3,
    (u, v) => {
      const macro = tileableFbm2D(u, v, 8, 8, 4, 3001 + terrain.charCodeAt(0) * 17);
      const detail = tileableFbm2D(u, v, 24, 24, 3, 6007 + terrain.charCodeAt(0) * 31);
      if (terrain === 'coastal') {
        // Subtle wind-blown Java coastal sand ripples
        const ripple = 0.5 + 0.5 * Math.sin((u * 14 + macro * 1.4) * Math.PI * 2);
        const height = clamp01(ripple * 0.38 + detail * 0.42 + macro * 0.2);
        const ao = clamp01(0.84 + ripple * 0.14);
        const roughness = clamp01(0.82 + detail * 0.14);
        return { height, ao, roughness, metalness: 0.02 };
      }
      if (terrain === 'urban') {
        const vor = tileableVoronoi2D(u, v, 20, 20, 7701);
        const height = clamp01(macro * 0.5 + detail * 0.35 + vor.edge * 0.15);
        const ao = clamp01(0.82 + macro * 0.16);
        const roughness = clamp01(0.78 + detail * 0.18);
        return { height, ao, roughness, metalness: 0.03 };
      }
      // Highland / Valley / Gambir Park organic turf + soil clump relief
      const clump = tileableVoronoi2D(u, v, 26, 26, 4441);
      const height = clamp01(macro * 0.48 + detail * 0.32 + clump.f1 * 0.2);
      const ao = clamp01(0.74 + macro * 0.22);
      const roughness = clamp01(0.86 + detail * 0.12);
      return { height, ao, roughness, metalness: 0.01 };
    },
    { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, repeatX: 28, repeatY: 28 }
  );
}

/**
 * 7. Heritage Indonesian Plaster / Concrete Wall PBR (subtle stucco noise + bottom rain-stain roughness)
 */
export function createHeritageWallPbrMaps(registry: AssetRegistry3D): ProceduralPbrMapSet {
  return buildPbrMapSet(
    registry,
    'pbr:heritage-wall',
    128,
    128,
    1.6,
    (u, v) => {
      const stucco = tileableFbm2D(u, v, 14, 14, 4, 2401);
      const streak = tileableFbm2D(u, v * 0.25, 18, 4, 3, 2459);
      const dampBottom = smoothstep01((0.28 - v) / 0.28);
      const height = clamp01(0.5 + (stucco - 0.5) * 0.55 + (streak - 0.5) * 0.18);
      const ao = clamp01(0.96 - dampBottom * 0.22 - (1 - stucco) * 0.08);
      const roughness = clamp01(0.76 + stucco * 0.16 - dampBottom * 0.12);
      return { height, ao, roughness, metalness: 0.02 };
    },
    { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, repeatX: 3, repeatY: 2 }
  );
}

/**
 * 8. Soft Baked Contact-AO Shadow Texture for underneath train bogies/carbodies & station plinths.
 * Gives instant grounded weight on every tier (low/high/ultra) at virtually zero GPU cost!
 */
export function createContactAoShadowTexture(registry: AssetRegistry3D): THREE.DataTexture {
  return registry.getDataTexture(
    'pbr:contact-ao-blob',
    64,
    128,
    (w, h) => {
      const out = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) {
        const ny = (y / (h - 1)) * 2 - 1; // -1..1 along vehicle length
        for (let x = 0; x < w; x++) {
          const nx = (x / (w - 1)) * 2 - 1; // -1..1 across track width
          // Soft rounded-rectangle superellipse falloff matching bogie + body overhang shadow
          const ax = Math.max(0, Math.abs(nx) - 0.34) / 0.66;
          const ay = Math.max(0, Math.abs(ny) - 0.68) / 0.32;
          const d = Math.hypot(ax, ay);
          const alpha = (1 - smoothstep01(d)) * 0.72;
          const idx = (y * w + x) * 4;
          out[idx] = 8;
          out[idx + 1] = 12;
          out[idx + 2] = 20;
          out[idx + 3] = Math.round(clamp01(alpha) * 255);
        }
      }
      return out;
    },
    {
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      colorSpace: THREE.SRGBColorSpace,
    }
  );
}
