/**
 * Typography for text baked into 3D CanvasTextures, matching design.md:
 * Outfit for signs, codes, plates and numbers; DM Sans for secondary labels.
 * index.html ships both families up to weight 700.
 */
const OUTFIT_STACK = "'Outfit', system-ui, sans-serif";
const DM_SANS_STACK = "'DM Sans', system-ui, sans-serif";

export type CanvasFontWeight = 500 | 600 | 700;

/** Canvas `font` value for station signs, plates, codes and numbers. */
export function signFont(sizePx: number, weight: CanvasFontWeight = 700): string {
  return `${weight} ${sizePx}px ${OUTFIT_STACK}`;
}

/** Canvas `font` value for secondary labels. */
export function labelFont(sizePx: number, weight: CanvasFontWeight = 600): string {
  return `${weight} ${sizePx}px ${DM_SANS_STACK}`;
}

const REQUIRED_FACES = [
  "700 32px 'Outfit'",
  "600 32px 'DM Sans'",
  "700 32px 'DM Sans'",
] as const;

/**
 * Resolves once the web fonts are usable by canvas, so signs are never baked with a fallback face.
 * `document.fonts.ready` alone is not enough: it ignores faces no DOM element has requested yet.
 * Gives up after `timeoutMs` so the 3D view still opens offline.
 */
export async function ensureCanvasFontsReady(timeoutMs = 2500): Promise<boolean> {
  const fonts = typeof document === 'undefined' ? undefined : document.fonts;
  if (!fonts) return false;
  const loaded = Promise.all(REQUIRED_FACES.map((face) => fonts.load(face)))
    .then(() => fonts.ready)
    .then(() => REQUIRED_FACES.every((face) => fonts.check(face)))
    .catch(() => false);
  const timedOut = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), timeoutMs));
  return Promise.race([loaded, timedOut]);
}

/**
 * Draws text with every digit in an equally wide cell. Canvas has no `font-variant-numeric`,
 * and Outfit's default figures are proportional, so clocks would otherwise shift as they tick.
 * Honours the current `textAlign`.
 */
export function fillTabularText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number
): void {
  let digitWidth = 0;
  for (let d = 0; d <= 9; d++) digitWidth = Math.max(digitWidth, ctx.measureText(String(d)).width);
  const chars = Array.from(text);
  const widths = chars.map((ch) => (/\d/.test(ch) ? digitWidth : ctx.measureText(ch).width));
  const total = widths.reduce((sum, w) => sum + w, 0);

  const align = ctx.textAlign;
  let cursor = x;
  if (align === 'center') cursor -= total / 2;
  else if (align === 'right' || align === 'end') cursor -= total;
  ctx.textAlign = 'center';
  chars.forEach((ch, i) => {
    ctx.fillText(ch, cursor + widths[i] / 2, y);
    cursor += widths[i];
  });
  ctx.textAlign = align;
}
