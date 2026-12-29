import type { LiveryLayer, LiveryVariant } from '../sim/types';
import { signFont } from '../three3d/canvasFonts';
import type { LiveryRole } from './model';

/** A decoded picture, ready for a canvas. */
export interface LiveryImage {
  source: CanvasImageSource;
  width: number;
  height: number;
}
export type LiveryImageLookup = (id: string) => LiveryImage | null;

/** Side walls in the paint atlas, as fractions of its height. Both run front to rear along U. */
export const LIVERY_BANDS = { left: 0.02, right: 0.52, height: 0.46 } as const;
/** Height above ground that the paint covers. It is the same for every vehicle, so stripes line up. */
export const LIVERY_Y = { min: 1.3, max: 3.72 } as const;
/** Length of the side wall divided by its painted height. */
export const LIVERY_ASPECT: Record<LiveryRole, number> = { coach: 8.1, loco: 6, krl: 8 };

type Ctx = CanvasRenderingContext2D;

/** Parallelogram around (cx, cy), leaning by `tilt` degrees. */
function slanted(ctx: Ctx, cx: number, cy: number, w: number, h: number, tilt: number): void {
  const lean = Math.tan((tilt * Math.PI) / 180) * (h / 2);
  ctx.beginPath();
  ctx.moveTo(cx - w / 2 + lean, cy - h / 2);
  ctx.lineTo(cx + w / 2 + lean, cy - h / 2);
  ctx.lineTo(cx + w / 2 - lean, cy + h / 2);
  ctx.lineTo(cx - w / 2 - lean, cy + h / 2);
  ctx.closePath();
}

function drawKawung(ctx: Ctx, size: number): void {
  for (const angle of [45, 135, 225, 315]) {
    ctx.save();
    ctx.rotate((angle * Math.PI) / 180);
    ctx.beginPath();
    ctx.ellipse(size * 0.34, 0, size * 0.3, size * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(size * 0.5, 0, size * 0.055, 0, Math.PI * 2);
  ctx.arc(0, size * 0.5, size * 0.055, 0, Math.PI * 2);
  ctx.fill();
}

function drawParang(ctx: Ctx, size: number): void {
  // One S-shaped blade; the rows of blades and the lines between them give the parang rhythm
  const s = size / 2;
  ctx.beginPath();
  ctx.moveTo(-s * 0.75, -s * 0.8);
  ctx.bezierCurveTo(s * 0.5, -s * 0.9, s * 0.1, -s * 0.05, s * 0.75, s * 0.8);
  ctx.bezierCurveTo(-s * 0.5, s * 0.9, -s * 0.1, s * 0.05, -s * 0.75, -s * 0.8);
  ctx.fill();
}

function drawCloud(ctx: Ctx, size: number, colors: [string, string]): void {
  [1, 0.72, 0.46, 0.22].forEach((ring, i) => {
    ctx.fillStyle = colors[i % 2];
    ctx.beginPath();
    for (const [x, y, r] of [
      [-0.38, 0.08, 0.2],
      [-0.16, -0.12, 0.27],
      [0.16, -0.06, 0.24],
      [0.4, 0.1, 0.18],
      [0, 0.12, 0.24],
    ]) {
      ctx.moveTo((x * ring + r * ring) * size, y * ring * size);
      ctx.arc(x * ring * size, y * ring * size, r * ring * size, 0, Math.PI * 2);
    }
    ctx.fill();
  });
}

function drawTiles(ctx: Ctx, layer: LiveryLayer, cx: number, w: number): void {
  const { y, h, tilt } = layer;
  ctx.save();
  slanted(ctx, cx, y, w, h, tilt);
  ctx.clip();
  if (layer.color2) {
    ctx.fillStyle = layer.color2;
    ctx.fill();
  }
  ctx.fillStyle = layer.color;
  const size = Math.max(0.05, 0.36 * layer.scale);
  const half = w / 2 + Math.abs(Math.tan((tilt * Math.PI) / 180)) * h;
  if (layer.kind === 'parang') {
    ctx.translate(cx, y);
    ctx.rotate(-Math.PI / 4);
    const reach = Math.hypot(half, h);
    const rowH = size * 1.15;
    for (let r = -Math.ceil(reach / rowH); r <= reach / rowH; r++) {
      ctx.fillRect(-reach, (r + 0.5) * rowH - size * 0.04, reach * 2, size * 0.08);
      for (let c = -Math.ceil(reach / size); c <= reach / size; c++) {
        // Only the tiles near the region are worth drawing
        const tx = (c * size * 0.8 + r * rowH) * Math.SQRT1_2;
        const ty = (r * rowH - c * size * 0.8) * Math.SQRT1_2;
        if (Math.abs(tx) > half + size || Math.abs(ty) > h / 2 + size) continue;
        ctx.save();
        ctx.translate(c * size * 0.8, r * rowH);
        drawParang(ctx, size);
        ctx.restore();
      }
    }
  } else {
    const cloud = layer.kind === 'megamendung';
    const stepX = cloud ? size * 0.95 : size;
    const stepY = cloud ? size * 0.42 : size;
    const cols = Math.ceil(half / stepX) + 1;
    const rows = Math.ceil(h / 2 / stepY) + 1;
    for (let r = -rows; r <= rows; r++) {
      for (let c = -cols; c <= cols; c++) {
        ctx.save();
        ctx.translate(cx + (c + (cloud && r % 2 ? 0.5 : 0)) * stepX, y + r * stepY);
        if (cloud) drawCloud(ctx, size, [layer.color, layer.color2 ?? '#ffffff']);
        else drawKawung(ctx, size);
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

/** Draws in units of the wall height; x runs from the front (0) to the rear (`aspect`). */
function drawLayer(
  ctx: Ctx,
  layer: LiveryLayer,
  aspect: number,
  side: 'left' | 'right',
  getImage: LiveryImageLookup
): void {
  const cx = layer.x * aspect;
  const w = layer.w * aspect;
  const { y, h, tilt, count } = layer;
  ctx.globalAlpha = layer.opacity;
  ctx.fillStyle = layer.color;

  const flipAround = (x: number) => {
    if (!layer.flip) return;
    ctx.translate(x * 2, 0);
    ctx.scale(-1, 1);
  };
  /** Letters and pictures must read normally on the wall whose rear is on the viewer's left. */
  const placeUpright = () => {
    ctx.translate(cx, y);
    if (side === 'left') ctx.scale(-1, 1);
    ctx.rotate((tilt * Math.PI) / 180);
  };

  switch (layer.kind) {
    case 'stripe':
      for (let i = 0; i < count; i++) {
        ctx.fillRect(cx - w / 2, y - h / 2 + (i - (count - 1) / 2) * h * 1.8, w, h);
      }
      break;
    case 'sash':
      for (let i = 0; i < count; i++) {
        slanted(ctx, cx + (i - (count - 1) / 2) * w * 1.7, 0.5, w, 1, tilt);
        ctx.fill();
      }
      break;
    case 'block':
      slanted(ctx, cx, y, w, h, tilt);
      ctx.fill();
      break;
    case 'wave': {
      const amp = layer.scale * 0.2;
      const at = (i: number) => y + amp * Math.sin((i / 96) * Math.PI * 2 * count);
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) ctx.lineTo((i / 96) * aspect, at(i) - h / 2);
      for (let i = 96; i >= 0; i--) ctx.lineTo((i / 96) * aspect, at(i) + h / 2);
      ctx.fill();
      break;
    }
    case 'swoosh':
      flipAround(aspect / 2);
      ctx.beginPath();
      ctx.moveTo(0, y - h / 2);
      ctx.bezierCurveTo(aspect * 0.35, y - h / 2, aspect * 0.45, y + h / 2, aspect, y + h / 2);
      ctx.lineTo(aspect, 1);
      ctx.lineTo(0, 1);
      ctx.fill();
      break;
    case 'wedge':
      flipAround(cx);
      ctx.beginPath();
      ctx.moveTo(cx - w / 2, y - h / 2);
      ctx.lineTo(cx + w / 2, y + h / 2);
      ctx.lineTo(cx - w / 2, y + h / 2);
      ctx.fill();
      break;
    case 'chevron':
      flipAround(cx);
      for (let i = 0; i < count; i++) {
        const left = cx + (i - (count - 1) / 2) * w * 2 - w / 2;
        const tip = h * 0.35;
        ctx.beginPath();
        ctx.moveTo(left + tip, y - h / 2);
        ctx.lineTo(left + tip + w, y - h / 2);
        ctx.lineTo(left + w, y);
        ctx.lineTo(left + tip + w, y + h / 2);
        ctx.lineTo(left + tip, y + h / 2);
        ctx.lineTo(left, y);
        ctx.fill();
      }
      break;
    case 'gradient': {
      flipAround(cx);
      const fade = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
      fade.addColorStop(0, layer.color);
      fade.addColorStop(1, `${layer.color}00`);
      ctx.fillStyle = fade;
      ctx.fillRect(cx - w / 2, y - h / 2, w, h);
      break;
    }
    case 'kawung':
    case 'parang':
    case 'megamendung':
      drawTiles(ctx, layer, cx, w);
      break;
    case 'text':
      if (!layer.text) break;
      placeUpright();
      // Fonts are only reliable at whole pixel sizes, so draw large and scale down
      ctx.scale(h / 72, h / 72);
      ctx.font = signFont(100);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(layer.text, 0, 0);
      break;
    case 'image': {
      const image = layer.imageId ? getImage(layer.imageId) : null;
      if (!image) break;
      placeUpright();
      const width = (h * image.width) / image.height;
      ctx.drawImage(image.source, -width / 2, -h / 2, width, h);
      break;
    }
    case 'wrap': {
      // The upper half of the picture is the left wall and the lower half the right wall, each as
      // somebody beside the track sees it: the left wall has its front on the right
      const image = layer.imageId ? getImage(layer.imageId) : null;
      if (!image) break;
      if (side === 'left') {
        ctx.translate(aspect, 0);
        ctx.scale(-1, 1);
      }
      const half = image.height / 2;
      ctx.drawImage(image.source, 0, side === 'left' ? 0 : half, image.width, half, 0, 0, aspect, 1);
      break;
    }
  }
}

function drawWall(
  ctx: Ctx,
  variant: LiveryVariant,
  role: LiveryRole,
  side: 'left' | 'right',
  getImage: LiveryImageLookup
): void {
  const aspect = LIVERY_ASPECT[role];
  ctx.beginPath();
  ctx.rect(0, 0, aspect, 1);
  ctx.clip();
  ctx.fillStyle = variant.bodyColor;
  ctx.fillRect(0, 0, aspect, 1);
  for (const layer of variant.layers) {
    if (layer.hidden) continue;
    ctx.save();
    drawLayer(ctx, layer, aspect, side, getImage);
    ctx.restore();
  }
}

/** Paints both walls into the atlas that the 3D models sample. */
export function paintLiveryAtlas(
  ctx: Ctx,
  width: number,
  height: number,
  variant: LiveryVariant,
  role: LiveryRole,
  getImage: LiveryImageLookup
): void {
  ctx.fillStyle = variant.bodyColor;
  ctx.fillRect(0, 0, width, height);
  for (const side of ['left', 'right'] as const) {
    ctx.save();
    ctx.translate(0, LIVERY_BANDS[side] * height);
    ctx.scale(width / LIVERY_ASPECT[role], LIVERY_BANDS.height * height);
    drawWall(ctx, variant, role, side, getImage);
    ctx.restore();
  }
}

/** Paints the right wall as a flat picture, front on the left, for lists of liveries. */
export function paintLiveryThumbnail(
  ctx: Ctx,
  width: number,
  height: number,
  variant: LiveryVariant,
  role: LiveryRole,
  getImage: LiveryImageLookup
): void {
  const roof = height * 0.14;
  const wall = height - roof;
  const aspect = LIVERY_ASPECT[role];
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = variant.roofColor;
  ctx.fillRect(width * 0.01, 0, width * 0.98, roof + 1);
  ctx.save();
  ctx.translate(0, roof);
  ctx.scale(width / aspect, wall);
  drawWall(ctx, variant, role, 'right', getImage);
  ctx.restore();
  ctx.fillStyle = '#1e293b';
  const windows = role === 'loco' ? 3 : 9;
  const step = (width * 0.86) / windows;
  for (let i = 0; i < windows; i++) {
    ctx.fillRect(width * 0.07 + i * step + step * 0.12, roof + wall * 0.2, step * 0.76, wall * 0.27);
  }
}
