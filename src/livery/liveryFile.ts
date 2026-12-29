import type { CustomLivery } from '../sim/types';
import { addLiveryImage, readLiveryImageBlob } from './imageStore';
import { getLiveryImageIds, newLiveryId, normalizeLivery } from './model';

export const LIVERY_FILE_EXTENSION = '.sepurlivery';
const FORMAT = 'sepurlivery';
const VERSION = 1;
const MAX_FILE_BYTES = 24 * 1024 * 1024;
/** Three paints of 12 layers can never use more */
const MAX_IMAGES = 36;

export class LiveryFileError extends Error {}

interface ParsedLiveryFile {
  livery: CustomLivery;
  images: Record<string, string>;
}

/** Reads the text of a livery file without touching the save game or the picture store. */
export function parseLiveryFile(text: string): ParsedLiveryFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new LiveryFileError('File livery rusak atau bukan file livery.');
  }
  const file = raw as { format?: unknown; version?: unknown; livery?: unknown; images?: unknown } | null;
  if (!file || typeof file !== 'object' || file.format !== FORMAT || !file.livery || typeof file.livery !== 'object') {
    throw new LiveryFileError('File ini bukan file livery.');
  }
  if (typeof file.version !== 'number' || file.version > VERSION) {
    throw new LiveryFileError('File dibuat dengan versi game yang lebih baru.');
  }
  const livery = normalizeLivery(file.livery);
  const wanted = new Set(getLiveryImageIds(livery).slice(0, MAX_IMAGES));
  const images: Record<string, string> = {};
  for (const [id, data] of Object.entries((file.images as Record<string, unknown>) ?? {})) {
    if (wanted.has(id) && typeof data === 'string') images[id] = data;
  }
  return { livery, images };
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export async function exportLiveryFile(livery: CustomLivery): Promise<Blob> {
  const images: Record<string, string> = {};
  for (const id of getLiveryImageIds(livery)) {
    const blob = await readLiveryImageBlob(id);
    if (blob) images[id] = toBase64(new Uint8Array(await blob.arrayBuffer()));
  }
  const { id: _id, ...design } = livery;
  return new Blob([JSON.stringify({ format: FORMAT, version: VERSION, livery: design, images })], {
    type: 'application/json',
  });
}

function mapImages(livery: CustomLivery, ids: ReadonlyMap<string, string>): CustomLivery {
  const layers = <T extends CustomLivery['layers']>(list: T): T =>
    list?.map((l) => (l.imageId ? { ...l, imageId: ids.get(l.imageId) ?? l.imageId } : l)) as T;
  return {
    ...livery,
    ...(livery.layers ? { layers: layers(livery.layers) } : {}),
    ...(livery.loco ? { loco: { ...livery.loco, layers: layers(livery.loco.layers) } } : {}),
    ...(livery.krl ? { krl: { ...livery.krl, layers: layers(livery.krl.layers) } } : {}),
  };
}

/** Returns a new livery; its pictures go through the same checks as a picture chosen by the player. */
export async function importLiveryFile(file: Blob): Promise<CustomLivery> {
  if (file.size > MAX_FILE_BYTES) throw new LiveryFileError('File livery terlalu besar.');
  const { livery, images } = parseLiveryFile(await file.text());
  const ids = new Map<string, string>();
  for (const [id, data] of Object.entries(images)) {
    let bytes: Uint8Array<ArrayBuffer>;
    try {
      bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    } catch {
      throw new LiveryFileError('Gambar di dalam file livery rusak.');
    }
    ids.set(id, await addLiveryImage(new Blob([bytes])));
  }
  return { ...mapImages(livery, ids), id: newLiveryId() };
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function liveryFileName(name: string, extension: string): string {
  return `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'livery'}${extension}`;
}
