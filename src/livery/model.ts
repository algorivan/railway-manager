import type {
  CustomLivery,
  LiveryLayer,
  LiveryLayerKind,
  LiveryPattern,
  LiveryVariant,
} from '../sim/types';

/** Which of the three paints of a livery a vehicle wears. */
export type LiveryRole = 'coach' | 'loco' | 'krl';

export const MAX_LIVERY_LAYERS = 12;
export const LIVERY_NAME_MAX = 32;
export const LIVERY_TEXT_MAX = 24;

export type LiveryParam = 'x' | 'y' | 'w' | 'h' | 'tilt' | 'count' | 'scale';

interface LayerKindMeta {
  label: string;
  /** Sliders that change something for this kind */
  params: LiveryParam[];
  secondColor?: boolean;
  flip?: boolean;
  defaults: Partial<LiveryLayer>;
}

export const LAYER_KINDS: Record<LiveryLayerKind, LayerKindMeta> = {
  stripe: { label: 'Garis', params: ['y', 'h', 'count', 'x', 'w'], defaults: { y: 0.72, h: 0.08 } },
  sash: { label: 'Selendang', params: ['x', 'w', 'tilt', 'count'], defaults: { x: 0.2, w: 0.06, tilt: 35, count: 2 } },
  wave: { label: 'Gelombang', params: ['y', 'h', 'scale', 'count'], defaults: { y: 0.68, h: 0.1, scale: 0.5, count: 2 } },
  swoosh: { label: 'Lengkung', params: ['y', 'h'], flip: true, defaults: { y: 0.65, h: 0.4 } },
  wedge: { label: 'Baji', params: ['x', 'y', 'w', 'h'], flip: true, defaults: { x: 0.3, y: 0.7, w: 0.6, h: 0.5 } },
  chevron: { label: 'Panah', params: ['x', 'y', 'w', 'h', 'count'], flip: true, defaults: { x: 0.2, y: 0.5, w: 0.03, h: 1, count: 3 } },
  gradient: { label: 'Gradasi', params: ['x', 'y', 'w', 'h'], flip: true, defaults: { x: 0.25, y: 0.5, w: 0.5, h: 1 } },
  block: { label: 'Blok', params: ['x', 'y', 'w', 'h', 'tilt'], defaults: { x: 0.12, y: 0.5, w: 0.24, h: 1, tilt: 20 } },
  kawung: { label: 'Kawung', params: ['x', 'y', 'w', 'h', 'tilt', 'scale'], secondColor: true, defaults: { x: 0.15, y: 0.75, w: 0.3, h: 0.5, scale: 0.6 } },
  parang: { label: 'Parang', params: ['x', 'y', 'w', 'h', 'tilt', 'scale'], secondColor: true, defaults: { x: 0.15, y: 0.75, w: 0.3, h: 0.5, scale: 0.6 } },
  megamendung: { label: 'Mega mendung', params: ['x', 'y', 'w', 'h', 'tilt', 'scale'], secondColor: true, defaults: { x: 0.2, y: 0.75, w: 0.4, h: 0.5, scale: 0.8 } },
  text: { label: 'Teks', params: ['x', 'y', 'h', 'tilt'], defaults: { x: 0.5, y: 0.81, h: 0.13, text: 'NUSANTARA' } },
  image: { label: 'Stiker', params: ['x', 'y', 'h', 'tilt'], defaults: { x: 0.5, y: 0.75, h: 0.4 } },
  wrap: { label: 'Gambar satu bodi', params: [], defaults: {} },
};

/** Kinds that the "add layer" menu offers; pictures arrive through an import. */
export const MOTIF_KINDS = (Object.keys(LAYER_KINDS) as LiveryLayerKind[]).filter(
  (kind) => kind !== 'image' && kind !== 'wrap'
);

export const PARAM_RANGES: Record<LiveryParam, { label: string; min: number; max: number; step: number }> = {
  x: { label: 'Posisi depan–belakang', min: 0, max: 1, step: 0.01 },
  y: { label: 'Posisi atas–bawah', min: 0, max: 1, step: 0.01 },
  w: { label: 'Panjang', min: 0.01, max: 1, step: 0.01 },
  h: { label: 'Tebal', min: 0.01, max: 1, step: 0.01 },
  tilt: { label: 'Kemiringan', min: -60, max: 60, step: 1 },
  count: { label: 'Jumlah', min: 1, max: 12, step: 1 },
  scale: { label: 'Ukuran motif', min: 0.2, max: 2, step: 0.05 },
};

const HEX = /^#[0-9a-f]{6}$/i;

function color(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : fallback;
}

function num(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function cleanText(value: unknown, max: number): string {
  // eslint-disable-next-line no-control-regex
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max) : '';
}

const newId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const newLiveryId = () => newId('liv');

export function createLayer(kind: LiveryLayerKind, patch: Partial<LiveryLayer> = {}): LiveryLayer {
  return {
    id: newId('l'),
    kind,
    color: '#0064ad',
    x: 0.5,
    y: 0.5,
    w: 1,
    h: 0.1,
    tilt: 0,
    count: 1,
    scale: 1,
    opacity: 1,
    ...LAYER_KINDS[kind].defaults,
    ...patch,
  };
}

const IMAGE_ID = /^img_[0-9a-f]{8,64}$/;

function normalizeLayer(input: unknown): LiveryLayer | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  const kind = raw.kind as LiveryLayerKind;
  if (typeof kind !== 'string' || !Object.prototype.hasOwnProperty.call(LAYER_KINDS, kind)) return null;
  const base = createLayer(kind);
  const layer: LiveryLayer = {
    id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 40) : base.id,
    kind,
    color: color(raw.color, base.color),
    x: num(raw.x, base.x, 0, 1),
    y: num(raw.y, base.y, 0, 1),
    w: num(raw.w, base.w, 0.01, 1),
    h: num(raw.h, base.h, 0.01, 1),
    tilt: num(raw.tilt, base.tilt, -60, 60),
    count: Math.round(num(raw.count, base.count, 1, 12)),
    scale: num(raw.scale, base.scale, 0.2, 2),
    opacity: num(raw.opacity, base.opacity, 0, 1),
  };
  if (raw.color2 !== undefined) layer.color2 = color(raw.color2, '#ffffff');
  if (raw.flip === true) layer.flip = true;
  if (raw.hidden === true) layer.hidden = true;
  if (kind === 'text') layer.text = cleanText(raw.text, LIVERY_TEXT_MAX);
  if (kind === 'image' || kind === 'wrap') {
    if (typeof raw.imageId !== 'string' || !IMAGE_ID.test(raw.imageId)) return null;
    layer.imageId = raw.imageId;
  }
  return layer;
}

function normalizeVariant(input: unknown): LiveryVariant | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const raw = input as Record<string, unknown>;
  return {
    bodyColor: color(raw.bodyColor, '#f8fafc'),
    roofColor: color(raw.roofColor, '#475569'),
    finish: raw.finish === 'stainless' ? 'stainless' : 'painted',
    layers: (Array.isArray(raw.layers) ? raw.layers.slice(0, 64) : [])
      .map(normalizeLayer)
      .filter((layer): layer is LiveryLayer => layer !== null)
      .slice(0, MAX_LIVERY_LAYERS),
  };
}

const PATTERNS: readonly LiveryPattern[] = ['none', 'classic', 'double', 'diagonal', 'wave'];

/** Makes any input safe to store and paint: unknown keys are dropped and numbers clamped. */
export function normalizeLivery(input: unknown): CustomLivery {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const livery: CustomLivery = {
    id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 40) : newLiveryId(),
    name: cleanText(raw.name, LIVERY_NAME_MAX).trim() || 'Livery Kustom',
    bodyColor: color(raw.bodyColor, '#f8fafc'),
    roofColor: color(raw.roofColor, '#475569'),
    primaryStripe: color(raw.primaryStripe, '#0064ad'),
    accentStripe: color(raw.accentStripe, '#f37021'),
    pattern: PATTERNS.includes(raw.pattern as LiveryPattern) ? (raw.pattern as LiveryPattern) : 'none',
    finish: raw.finish === 'stainless' ? 'stainless' : 'painted',
  };
  const operatorText = cleanText(raw.operatorText, LIVERY_TEXT_MAX).trim();
  if (operatorText) livery.operatorText = operatorText;
  if (raw.trainmarkColor !== undefined) livery.trainmarkColor = color(raw.trainmarkColor, '#0f172a');
  if (Array.isArray(raw.layers)) livery.layers = normalizeVariant(raw)!.layers;
  const loco = normalizeVariant(raw.loco);
  const krl = normalizeVariant(raw.krl);
  if (loco) livery.loco = loco;
  if (krl) livery.krl = krl;
  return livery;
}

/** Layers that look like the fixed patterns of the first livery editor. */
function layersFromPattern(livery: CustomLivery): LiveryLayer[] {
  const layer = (n: number, kind: LiveryLayerKind, patch: Partial<LiveryLayer>) =>
    createLayer(kind, { id: `old${n}`, ...patch });
  const primary = livery.primaryStripe;
  const accent = livery.accentStripe;
  const layers: LiveryLayer[] = [];
  if (livery.pattern === 'classic') {
    layers.push(layer(1, 'stripe', { y: 0.64, h: 0.16, color: primary }), layer(2, 'stripe', { y: 0.75, h: 0.06, color: accent }));
  } else if (livery.pattern === 'double') {
    layers.push(
      layer(1, 'stripe', { y: 0.15, h: 0.07, color: primary }),
      layer(2, 'stripe', { y: 0.67, h: 0.15, color: primary }),
      layer(3, 'stripe', { y: 0.78, h: 0.07, color: accent })
    );
  } else if (livery.pattern === 'diagonal') {
    layers.push(
      layer(1, 'stripe', { y: 0.72, h: 0.18, color: primary }),
      layer(2, 'sash', { x: 0.12, w: 0.07, tilt: 45, count: 1, color: accent }),
      layer(3, 'sash', { x: 0.88, w: 0.07, tilt: 45, count: 1, color: accent })
    );
  } else if (livery.pattern === 'wave') {
    layers.push(
      layer(1, 'swoosh', { y: 0.68, h: 0.15, color: primary }),
      layer(2, 'wave', { y: 0.76, h: 0.09, scale: 0.4, count: 1, color: accent })
    );
  }
  if (livery.operatorText) {
    layers.push(layer(9, 'text', { y: 0.09, h: 0.1, text: livery.operatorText, color: livery.trainmarkColor ?? '#0f172a' }));
  }
  return layers;
}

export function getLiveryRole(specId: string): LiveryRole {
  if (specId.startsWith('KRL_')) return 'krl';
  return /^(CC|BB)\d/.test(specId) ? 'loco' : 'coach';
}

const legacyLayers = new WeakMap<CustomLivery, LiveryLayer[]>();

export function resolveLiveryVariant(livery: CustomLivery, role: LiveryRole): LiveryVariant {
  const own = role === 'coach' ? undefined : livery[role];
  if (own) return own;
  let layers = livery.layers;
  if (!layers) {
    layers = legacyLayers.get(livery) ?? layersFromPattern(livery);
    legacyLayers.set(livery, layers);
  }
  return { bodyColor: livery.bodyColor, roofColor: livery.roofColor, finish: livery.finish, layers };
}

export function getLiveryImageIds(livery: CustomLivery): string[] {
  const ids = new Set<string>();
  for (const layers of [livery.layers, livery.loco?.layers, livery.krl?.layers]) {
    for (const layer of layers ?? []) if (layer.imageId) ids.add(layer.imageId);
  }
  return [...ids];
}
