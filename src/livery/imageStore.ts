import type { CustomLivery } from '../sim/types';
import { getLiveryImageIds } from './model';
import type { LiveryImage } from './painter';

/**
 * Pictures that players put on their liveries. They stay on this device in their own database,
 * because the save game must fit into a cloud document of 1 MB.
 */
const DB_NAME = 'sepur_livery_images';
const STORE = 'images';
export const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024;
const ACCEPTED = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_WIDTH = 2048;
const MAX_HEIGHT = 1024;

export class LiveryImageError extends Error {}

const decoded = new Map<string, LiveryImage>();
const loading = new Map<string, Promise<boolean>>();
const missing = new Set<string>();
const listeners = new Set<() => void>();
let revision = 0;

function changed(): void {
  revision++;
  for (const listener of listeners) listener();
}

/** Changes whenever a picture becomes available, so that painted textures can be redrawn. */
export const getLiveryImageRevision = () => revision;
export function subscribeLiveryImages(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getLiveryImage = (id: string): LiveryImage | null => decoded.get(id) ?? null;
export const isLiveryImageMissing = (id: string): boolean => missing.has(id);

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function dbRun<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

async function decode(blob: Blob): Promise<LiveryImage> {
  const bitmap = await createImageBitmap(blob);
  return { source: bitmap, width: bitmap.width, height: bitmap.height };
}

/** The bytes decide the type: a renamed SVG or HTML file must not pass as a picture. */
export function sniffImageType(bytes: Uint8Array): string | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** Checks, shrinks, re-encodes and stores a picture. Returns its id. */
export async function addLiveryImage(file: Blob): Promise<string> {
  if (file.size > MAX_IMAGE_FILE_BYTES) throw new LiveryImageError('Gambar melebihi 5 MB.');
  const type = sniffImageType(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (!type || !ACCEPTED.has(type)) throw new LiveryImageError('Gunakan gambar PNG, JPG, atau WebP.');
  let original: LiveryImage;
  try {
    original = await decode(new Blob([file], { type }));
  } catch {
    throw new LiveryImageError('Gambar rusak atau tidak bisa dibaca.');
  }
  const shrink = Math.min(1, MAX_WIDTH / original.width, MAX_HEIGHT / original.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(original.width * shrink));
  canvas.height = Math.max(1, Math.round(original.height * shrink));
  canvas.getContext('2d')!.drawImage(original.source, 0, 0, canvas.width, canvas.height);
  (original.source as ImageBitmap).close();
  // Browsers that cannot write WebP fall back to PNG by themselves
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9));
  if (!blob) throw new LiveryImageError('Gambar tidak bisa diproses.');

  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  const id = `img_${Array.from(digest.subarray(0, 12), (b) => b.toString(16).padStart(2, '0')).join('')}`;
  try {
    await dbRun('readwrite', (store) => store.put(blob, id));
  } catch {
    throw new LiveryImageError('Penyimpanan perangkat penuh atau tidak tersedia.');
  }
  decoded.set(id, await decode(blob));
  missing.delete(id);
  changed();
  return id;
}

export async function readLiveryImageBlob(id: string): Promise<Blob | null> {
  try {
    const value: unknown = await dbRun('readonly', (store) => store.get(id));
    return value instanceof Blob ? value : null;
  } catch {
    return null;
  }
}

function loadImage(id: string): Promise<boolean> {
  if (decoded.has(id)) return Promise.resolve(true);
  if (missing.has(id)) return Promise.resolve(false);
  let pending = loading.get(id);
  if (!pending) {
    pending = readLiveryImageBlob(id)
      .then(async (blob) => {
        if (blob) decoded.set(id, await decode(blob));
        else missing.add(id);
        return Boolean(blob);
      })
      .catch(() => {
        missing.add(id);
        return false;
      })
      .finally(() => {
        loading.delete(id);
        changed();
      });
    loading.set(id, pending);
  }
  return pending;
}

/** Loads the pictures of a livery in the background; `getLiveryImageRevision` tells when they arrive. */
export function requestLiveryImages(livery: CustomLivery): void {
  for (const id of getLiveryImageIds(livery)) {
    if (!decoded.has(id) && !missing.has(id) && !loading.has(id)) void loadImage(id);
  }
}
