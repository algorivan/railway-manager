import * as THREE from 'three';
import type { ResolvedGraphicsTier } from './graphicsProfile';

/** `ultra` is the high-poly master; 0 to 2 are the lighter files derived from it. */
export type RollingStockLodIndex = 'ultra' | 0 | 1 | 2;
export type RollingStockLods = Partial<Record<RollingStockLodIndex, THREE.Group>>;

const MIB = 1024 * 1024;

/**
 * GPU budgets (geometry + mipmapped textures) for cached rolling stock templates.
 * Deliberately below the usual per-tab limits so station shells, shadow maps and HDR
 * render targets still fit without provoking `webglcontextlost` on Android WebView.
 */
export const ROLLING_STOCK_CACHE_BUDGET_BYTES: Record<ResolvedGraphicsTier, number> = {
  low: 96 * MIB,
  high: 224 * MIB,
  ultra: 384 * MIB,
};

const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'bumpMap',
  'alphaMap',
] as const;

interface TemplateResources {
  geometries: Set<THREE.BufferGeometry>;
  materials: Set<THREE.Material>;
  textures: Set<THREE.Texture>;
}

function collectTemplateResources(root: THREE.Object3D): TemplateResources {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat) continue;
      materials.add(mat);
      const slots = mat as unknown as Record<string, unknown>;
      for (const slot of TEXTURE_SLOTS) {
        const tex = slots[slot];
        if (tex instanceof THREE.Texture) textures.add(tex);
      }
    }
  });
  return { geometries, materials, textures };
}

/** Estimates GPU bytes of a template: buffer attributes + RGBA8 textures with a full mip chain. */
export function estimateTemplateBytes(root: THREE.Object3D): number {
  const { geometries, textures } = collectTemplateResources(root);
  let bytes = 0;
  for (const geo of geometries) {
    for (const attr of Object.values(geo.attributes)) {
      bytes += (attr as THREE.BufferAttribute).array?.byteLength ?? 0;
    }
    bytes += geo.index?.array.byteLength ?? 0;
  }
  for (const tex of textures) {
    const image = tex.image as { width?: number; height?: number } | null;
    bytes += Math.ceil((image?.width ?? 0) * (image?.height ?? 0) * 4 * (4 / 3));
  }
  return bytes;
}

/** Releases every GPU and decoded-image resource owned by a template. */
export function disposeTemplate(root: THREE.Object3D): void {
  const { geometries, materials, textures } = collectTemplateResources(root);
  for (const geo of geometries) geo.dispose();
  for (const mat of materials) mat.dispose();
  for (const tex of textures) {
    tex.dispose();
    const image = tex.image as { close?: () => void } | null;
    image?.close?.();
  }
}

interface SpecEntry {
  lods: RollingStockLods;
  bytes: number;
  refs: number;
}

/**
 * Byte-budgeted LRU cache of rolling stock templates, one entry per spec holding all of its LODs.
 *
 * Consists clone templates but share their geometry and textures, so an entry that is still
 * referenced by a live consist, or pinned because its train is due at the open station, is never
 * evicted. The cache may therefore exceed its budget for as long as those trains are on screen.
 */
export class RollingStockTemplateCache {
  /** Map iteration order doubles as recency order: first = least recently used. */
  private readonly entries = new Map<string, SpecEntry>();
  private pinned: ReadonlySet<string> = new Set();
  private totalBytes = 0;

  constructor(private budgetBytes: number = ROLLING_STOCK_CACHE_BUDGET_BYTES.high) {}

  get bytes(): number {
    return this.totalBytes;
  }

  get budget(): number {
    return this.budgetBytes;
  }

  get size(): number {
    return this.entries.size;
  }

  has(specId: string): boolean {
    return this.entries.has(specId);
  }

  /** Reads the templates of a spec without touching its recency. */
  peek(specId: string): Readonly<RollingStockLods> | null {
    return this.entries.get(specId)?.lods ?? null;
  }

  setBudget(budgetBytes: number): void {
    this.budgetBytes = Math.max(0, budgetBytes);
    this.evictOverBudget();
  }

  setPinned(specIds: Iterable<string>): void {
    this.pinned = new Set(specIds);
    this.evictOverBudget();
  }

  /**
   * `isPrimary` marks the sharpest file of the current graphics mode, which opens an entry.
   * Returns false when any other LOD arrives after its spec was evicted; the template is disposed.
   */
  store(
    specId: string,
    lod: RollingStockLodIndex,
    template: THREE.Group,
    isPrimary = lod === 0
  ): boolean {
    let entry = this.entries.get(specId);
    if (!entry) {
      if (!isPrimary) {
        disposeTemplate(template);
        return false;
      }
      entry = { lods: { [lod]: template }, bytes: 0, refs: 0 };
    } else {
      entry.lods[lod] = template;
      this.entries.delete(specId);
    }
    const bytes = estimateTemplateBytes(template);
    entry.bytes += bytes;
    this.totalBytes += bytes;
    this.entries.set(specId, entry);
    this.evictOverBudget(specId);
    return true;
  }

  /** Reads the templates of a spec and marks it most recently used. */
  get(specId: string): Readonly<RollingStockLods> | null {
    const entry = this.entries.get(specId);
    if (!entry) return null;
    this.entries.delete(specId);
    this.entries.set(specId, entry);
    return entry.lods;
  }

  /** Protects a spec from eviction until the returned function is called (safe to call twice). */
  retain(specId: string): () => void {
    const entry = this.entries.get(specId);
    if (!entry) return () => undefined;
    entry.refs += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      entry.refs -= 1;
      this.evictOverBudget();
    };
  }

  clear(): void {
    for (const specId of [...this.entries.keys()]) this.evict(specId);
  }

  private evictOverBudget(justStored?: string): void {
    if (this.totalBytes <= this.budgetBytes) return;
    for (const [specId, entry] of [...this.entries]) {
      if (this.totalBytes <= this.budgetBytes) return;
      if (entry.refs > 0 || this.pinned.has(specId) || specId === justStored) continue;
      this.evict(specId);
    }
  }

  private evict(specId: string): void {
    const entry = this.entries.get(specId);
    if (!entry) return;
    this.entries.delete(specId);
    this.totalBytes -= entry.bytes;
    for (const template of Object.values(entry.lods)) {
      disposeTemplate(template);
    }
  }
}
