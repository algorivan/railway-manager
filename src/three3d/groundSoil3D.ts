import * as THREE from 'three';
import type { AssetRegistry3D } from './assetRegistry';
import { heightFieldToNormalRgba, packOrmRgba, tileableFbm2D, tileableVoronoi2D } from './proceduralNoise';

/**
 * Packed earth with gravel for the ground around the stations. Everything follows from one height
 * field: normals from its slope, roughness from how uneven it is, ambient occlusion from how deep a
 * spot lies below its neighbourhood, and the height itself decides where puddles collect.
 */

/** Size of one texture tile on the ground. */
export const SOIL_TILE_M = 7;
const SIZE = 384;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Mean of the square with the given radius around every texel of a tiling field. */
export function blurTiling(field: Float32Array, size: number, radius: number): Float32Array {
  const pass = (source: Float32Array, stepAlong: number, stepAcross: number) => {
    const out = new Float32Array(source.length);
    for (let line = 0; line < size; line++) {
      const at = (i: number) => source[line * stepAcross + (((i % size) + size) % size) * stepAlong];
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += at(i);
      for (let i = 0; i < size; i++) {
        out[line * stepAcross + i * stepAlong] = sum / (2 * radius + 1);
        sum += at(i + radius + 1) - at(i - radius);
      }
    }
    return out;
  };
  return pass(pass(field, 1, size), size, 1);
}

/**
 * Roughness that follows from the shape of the surface: the more the slopes inside the
 * neighbourhood of a texel differ, the wider it scatters light.
 */
export function computeRoughness(heights: Float32Array, size: number, base: number, slopeScale: number): Float32Array {
  const slopeX = new Float32Array(heights.length);
  const slopeY = new Float32Array(heights.length);
  const squares = new Float32Array(heights.length);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      slopeX[i] = (heights[y * size + ((x + 1) % size)] - heights[i]) * slopeScale;
      slopeY[i] = (heights[((y + 1) % size) * size + x] - heights[i]) * slopeScale;
      squares[i] = slopeX[i] ** 2 + slopeY[i] ** 2;
    }
  }
  const [meanX, meanY, meanSquare] = [slopeX, slopeY, squares].map((field) => blurTiling(field, size, 2));
  return heights.map((_, i) => {
    const variance = Math.max(0, meanSquare[i] - meanX[i] ** 2 - meanY[i] ** 2);
    return clamp01(Math.sqrt(base * base + variance));
  });
}

/** 1 on open ground, lower in dips and between stones. */
export function computeCavityOcclusion(heights: Float32Array, size: number, strength: number): Float32Array {
  const near = blurTiling(heights, size, 3);
  const wide = blurTiling(heights, size, 12);
  return heights.map((height, i) => clamp01(1 - strength * (Math.max(0, near[i] - height) + 0.5 * Math.max(0, wide[i] - height))));
}

export interface SoilMaps {
  /** Neutral in colour: the material gives the tint. */
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  /** Red: ambient occlusion, green: roughness, blue: height. */
  ormMap: THREE.DataTexture;
}

function buildSoil(): { heights: Float32Array; rgba: Uint8Array } {
  const heights = new Float32Array(SIZE * SIZE);
  const rgba = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const [u, v] = [x / SIZE, y / SIZE];
      const lumps = tileableFbm2D(u, v, 5, 5, 4, 311);
      const grain = tileableFbm2D(u, v, 64, 64, 2, 977);
      const pebbles = tileableVoronoi2D(u, v, 46, 46, 1213);
      const stones = tileableVoronoi2D(u, v, 17, 17, 4409);
      // Only some cells carry a stone; the others are bare earth
      const pebble = pebbles.cellId > 0.56 ? clamp01((0.44 - pebbles.f1) / 0.3) : 0;
      const stone = stones.cellId > 0.86 ? clamp01((0.34 - stones.f1) / 0.2) : 0;
      const i = y * SIZE + x;
      heights[i] = clamp01(lumps * 0.62 + grain * 0.1 + Math.sqrt(pebble) * 0.12 + Math.sqrt(stone) * 0.2);

      const earth = 0.66 + (lumps - 0.5) * 0.34 + (grain - 0.5) * 0.3;
      const isStone = Math.max(pebble > 0 ? 0.7 : 0, stone > 0 ? 0.9 : 0);
      const grey = 0.62 + (stone > 0 ? stones.cellId - 0.93 : pebbles.cellId - 0.78) * 1.5;
      const tone = (warm: number) => Math.round(clamp01(earth * warm * (1 - isStone) + grey * isStone) * 255);
      rgba.set([tone(1.06), tone(1), tone(0.88), 255], i * 4);
    }
  }
  return { heights, rgba };
}

export function createSoilMaps(registry: AssetRegistry3D): SoilMaps {
  let built: ReturnType<typeof buildSoil> | null = null;
  const soil = () => (built ??= buildSoil());
  const texture = (name: string, build: () => Uint8Array, colorSpace: THREE.ColorSpace = THREE.NoColorSpace) =>
    registry.getDataTexture(`soil:${name}`, SIZE, SIZE, build, { colorSpace });
  return {
    map: texture('map', () => soil().rgba, THREE.SRGBColorSpace),
    normalMap: texture('normal', () => heightFieldToNormalRgba(soil().heights, SIZE, SIZE, 1.5)),
    ormMap: texture('orm', () => {
      const { heights } = soil();
      return packOrmRgba(computeCavityOcclusion(heights, SIZE, 2.6), computeRoughness(heights, SIZE, 0.72, 9), heights, SIZE, SIZE);
    }),
  };
}

/** Where a shadow map of the walls lies on the ground: least x and z, and size, in metres. */
export type GroundRect = readonly [x: number, z: number, width: number, depth: number];

export interface GroundSoil {
  /** How much of the open ground is overgrown, 0 to 1. */
  grass: number;
  /** Darkening at the foot of buildings. */
  contactShade?: { texture: THREE.Texture; rect: GroundRect };
}

/** Marks a horizontal ground whose texture is laid out in metres by the shader. */
export function createSoilMaterial(
  registry: AssetRegistry3D,
  key: string,
  color: string,
  soil: GroundSoil
): THREE.MeshStandardMaterial {
  const { map, normalMap, ormMap } = createSoilMaps(registry);
  const material = registry.getStdMaterial(key, {
    color,
    map,
    normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: ormMap,
    aoMap: ormMap,
    roughness: 1,
    metalness: 0,
  });
  material.userData.__wetSurface = true;
  material.userData.__groundSoil = soil;
  return material;
}

/** Soft dark rims around footprints, so that buildings sit on the ground in every graphics mode. */
export function createContactShade(
  registry: AssetRegistry3D,
  key: string,
  footprints: ReadonlyArray<ReadonlyArray<{ x: number; y: number }>>,
  rect: GroundRect
): GroundSoil['contactShade'] {
  const [x0, z0, width, depth] = rect;
  const texture = registry.getSignTexture(key, 1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.scale(w / width, h / depth);
    ctx.translate(-x0, -z0);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(38, 32, 28, 0.13)';
    for (const reach of [5.5, 4, 2.8, 1.8, 1]) {
      ctx.lineWidth = reach * 2;
      for (const ring of footprints) {
        ctx.beginPath();
        ring.forEach(({ x, y }, i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.closePath();
        ctx.stroke();
      }
    }
  });
  return texture ? { texture, rect } : undefined;
}
