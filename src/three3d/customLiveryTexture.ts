import * as THREE from 'three';
import type { CustomLivery, LiveryPattern } from '../sim/types';
import type { AssetRegistry3D } from './assetRegistry';
import { signFont } from './canvasFonts';

/** The paint of one vehicle, detached from the save game. */
export type LiveryPaint = Pick<
  CustomLivery,
  'bodyColor' | 'roofColor' | 'primaryStripe' | 'accentStripe' | 'pattern' | 'finish' | 'operatorText' | 'trainmarkColor'
>;

/**
 * Side bands of the livery atlas written by `tools/rolling-stock`, as fractions of the image
 * height from the top. Both run front to rear along U, so the left band is mirrored text-wise.
 */
const BANDS = [
  { top: 0.02, mirrored: true },
  { top: 0.52, mirrored: false },
] as const;
const BAND_HEIGHT = 0.46;

/** Carbody rectangle of `LiveryCoachPreviewSvg`, whose stripe shapes are reused here. */
const SVG_X = 18;
const SVG_Y = 24;
const SVG_W = 324;
const SVG_H = 54;

function drawPattern(
  ctx: CanvasRenderingContext2D,
  pattern: LiveryPattern,
  primary: string,
  accent: string
): void {
  const rect = (y: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(SVG_X, y, SVG_W, h);
  };
  const shape = (path: string, color: string) => {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  };
  if (pattern === 'classic') {
    rect(54, 9, primary);
    rect(63, 3.5, accent);
  } else if (pattern === 'double') {
    rect(30, 4, primary);
    rect(56, 8, primary);
    rect(64, 4, accent);
  } else if (pattern === 'diagonal') {
    rect(58, 10, primary);
    shape('M18 78 L72 24 L94 24 L40 78 Z', accent);
    shape('M274 78 L328 24 L342 24 L294 78 Z', accent);
    rect(66, 3.5, accent);
  } else if (pattern === 'wave') {
    shape('M18 62 Q105 46 180 60 T342 56 L342 78 L18 78 Z', primary);
    shape('M18 67 Q105 53 180 65 T342 61 L342 68 Q260 72 180 70 T18 72 Z', accent);
  }
}

export function liveryPaintKey(paint: LiveryPaint): string {
  return [
    paint.bodyColor,
    paint.roofColor,
    paint.primaryStripe,
    paint.accentStripe,
    paint.pattern,
    paint.finish,
    paint.operatorText ?? '',
    paint.trainmarkColor ?? '',
  ].join('|');
}

/** Base color atlas for a player livery. Occlusion and relief stay in the model's own maps. */
export function getLiveryPaintTexture(
  registry: AssetRegistry3D,
  paint: LiveryPaint
): THREE.CanvasTexture | null {
  const texture = registry.getSignTexture(`rs:paint:${liveryPaintKey(paint)}`, 1024, 512, (ctx, w, h) => {
    ctx.fillStyle = paint.bodyColor;
    ctx.fillRect(0, 0, w, h);
    for (const { top, mirrored } of BANDS) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, top * h, w, BAND_HEIGHT * h);
      ctx.clip();
      ctx.translate(0, top * h);
      ctx.scale(w / SVG_W, (BAND_HEIGHT * h) / SVG_H);
      ctx.translate(-SVG_X, -SVG_Y);
      drawPattern(ctx, paint.pattern, paint.primaryStripe, paint.accentStripe);
      if (paint.operatorText) {
        // Undo the anisotropic scale so the letters keep their proportions on the 20 m body
        ctx.translate(180, 28.6);
        ctx.scale(mirrored ? -0.42 : 0.42, 1);
        ctx.fillStyle = paint.trainmarkColor ?? '#0f172a';
        ctx.font = signFont(5);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(paint.operatorText.toUpperCase(), 0, 0);
      }
      ctx.restore();
    }
  });
  if (texture) texture.flipY = false; // glTF convention
  return texture;
}

/** Repaints one exported material; returns null when the paint does not affect it. */
export function applyLiveryPaint(
  source: THREE.MeshStandardMaterial,
  paint: LiveryPaint,
  registry: AssetRegistry3D
): THREE.MeshStandardMaterial | null {
  const name = source.name;
  const flatColor = name.endsWith('_Roof')
    ? paint.roofColor
    : name.endsWith('_Door') || name.endsWith('_CabBody')
      ? paint.bodyColor
      : name.endsWith('_CabAccent')
        ? paint.pattern === 'none' ? paint.bodyColor : paint.primaryStripe
        : name.endsWith('_CabSecondary')
          ? paint.pattern === 'none' ? paint.bodyColor : paint.accentStripe
          : null;
  if (flatColor) {
    const painted = source.clone();
    painted.color.set(flatColor);
    return painted;
  }
  if (!name.endsWith('_Livery')) return null;
  const map = getLiveryPaintTexture(registry, paint);
  if (!map) return null;
  const painted = source.clone();
  painted.map = map;
  painted.color.set('#ffffff');
  // The packed map holds the metalness of the factory finish, so the player's finish replaces it
  painted.metalnessMap = null;
  painted.roughnessMap = null;
  const stainless = paint.finish === 'stainless';
  painted.metalness = stainless ? 0.62 : 0.06;
  painted.roughness = stainless ? 0.34 : 0.42;
  return painted;
}
