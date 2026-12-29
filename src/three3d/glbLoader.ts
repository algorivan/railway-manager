import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetUrl } from '../utils/assetUrl';
import {
  RollingStockTemplateCache,
  type RollingStockLodIndex,
} from './glbTemplateCache';
import type { ResolvedGraphicsTier } from './graphicsProfile';
import { versionedRollingStockPath } from './modelVersion';
import { optimizeRollingStockTemplate } from './rollingStockTemplate';
import { bakeSceneSurfaceGradientsAndLighting } from './surfaceGradientAndLighting';

/** The ultra models are meshopt-compressed. */
const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
/** Station & facility shells, least recently used first. Only a few stay for instant re-entry. */
const shellCache = new Map<string, THREE.Group>();
const MAX_CACHED_SHELLS = 4;
const inFlightLoads = new Map<string, Promise<THREE.Group | null>>();

const rollingStockCache = new RollingStockTemplateCache();
/** LOD files that failed to load, with the time after which another attempt is allowed. */
const failedLodRetryAt = new Map<string, number>();
const FAILED_LOD_RETRY_MS = 30_000;
/** Bumped whenever a spec gains LODs, so live consists know they can be rebuilt sharper. */
const specRevisions = new Map<string, number>();
let globalRevision = 0;

const LOD_DIRECTORIES: Record<RollingStockLodIndex, string> = {
  ultra: 'models/rolling_stock/ultra/',
  0: 'models/rolling_stock/',
  1: 'models/rolling_stock/lod1/',
  2: 'models/rolling_stock/lod2/',
};

function rollingStockPath(specId: string, lod: RollingStockLodIndex): string {
  return versionedRollingStockPath(`${LOD_DIRECTORIES[lod]}${specId}.glb`);
}

/** Files used per graphics mode, sharpest first, with the distance in meters where each takes over. */
const TIER_LEVELS: Record<ResolvedGraphicsTier, ReadonlyArray<[RollingStockLodIndex, number]>> = {
  ultra: [
    ['ultra', 0],
    [0, 48],
    [1, 85],
    [2, 145],
  ],
  high: [
    [0, 0],
    [1, 55],
    [2, 125],
  ],
  // Phones never download the sharper files
  low: [
    [1, 0],
    [2, 70],
  ],
};
/** Freight wagons and maintenance vehicles have no high-poly master. */
const WITHOUT_ULTRA: ReadonlySet<string> = new Set([
  'GD_FLAT',
  'GB_BOX',
  'KKW_TANK',
  'KKBW_OPEN',
  'NR_RESCUE',
  'KRD_PENOLONG',
  'MTT_TAMPER',
  'PBR_BALLAST',
]);
const LEVELS_WITHOUT_ULTRA = TIER_LEVELS.ultra.slice(1);
let activeTier: ResolvedGraphicsTier = 'high';

/** Selects which model files the next loads use. Call it before loading for a scene. */
export function setRollingStockTier(tier: ResolvedGraphicsTier): void {
  activeTier = tier;
}

export function getRollingStockTier(): ResolvedGraphicsTier {
  return activeTier;
}

function levelsFor(specId: string): ReadonlyArray<[RollingStockLodIndex, number]> {
  return activeTier === 'ultra' && WITHOUT_ULTRA.has(specId)
    ? LEVELS_WITHOUT_ULTRA
    : TIER_LEVELS[activeTier];
}

/** The sharpest file that is not known to be missing, or null when every file failed. */
function primaryLod(specId: string): RollingStockLodIndex | null {
  for (const [lod] of levelsFor(specId)) {
    if (!hasRecentlyFailed(rollingStockPath(specId, lod))) return lod;
  }
  return null;
}

function canLoadModels(): boolean {
  return typeof window !== 'undefined' && typeof fetch !== 'undefined';
}

async function fetchTemplate(
  relativeModelPath: string,
  isRollingStock: boolean
): Promise<THREE.Group | null> {
  try {
    const gltf = await gltfLoader.loadAsync(assetUrl(relativeModelPath));
    gltf.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const n = obj.name || '';
        if (isRollingStock) {
          // Only locomotive/coach bodies cast shadows; spinning wheelsets skip shadow pass (~50% cheaper!)
          obj.castShadow = !n.startsWith('WheelSet_');
        } else {
          // Skip shadow-map casting on flat ground/track/glass meshes to save GPU vertex passes on mobile
          const skipShadowCast =
            n.includes('Sleepers') ||
            n.includes('Clips') ||
            n.includes('Rail') ||
            n.includes('Ballast') ||
            n.includes('Tactile') ||
            n.includes('Skylight') ||
            n.includes('Glass');
          obj.castShadow = !skipShadowCast;
        }
        obj.receiveShadow = true;
      }
    });
    bakeSceneSurfaceGradientsAndLighting(gltf.scene, { isRollingStock });
    gltf.scene.userData.__surfaceGradientsBaked = true;
    if (isRollingStock) optimizeRollingStockTemplate(gltf.scene);
    return gltf.scene;
  } catch {
    return null;
  }
}

/** Shares one request between concurrent callers of the same file. */
function loadOnce(
  relativeModelPath: string,
  isRollingStock: boolean,
  onLoaded: (template: THREE.Group | null) => void
): Promise<THREE.Group | null> {
  const pending = inFlightLoads.get(relativeModelPath);
  if (pending) return pending;
  const promise = fetchTemplate(relativeModelPath, isRollingStock)
    .then((template) => {
      onLoaded(template);
      return template;
    })
    .finally(() => {
      inFlightLoads.delete(relativeModelPath);
    });
  inFlightLoads.set(relativeModelPath, promise);
  return promise;
}

/**
 * Loads a Blender-exported station or facility .glb from public/models/ and returns a fresh clone.
 * Returns null gracefully if the .glb is unavailable (e.g. Node unit tests or offline before build).
 */
export async function tryLoadBlenderGlb(relativeModelPath: string): Promise<THREE.Group | null> {
  if (!canLoadModels()) return null;
  const template = shellCache.get(relativeModelPath) ?? (await loadOnce(relativeModelPath, false, () => {}));
  if (!template) return null;
  // Re-inserting moves the entry to the end. Evicted templates are not disposed here: a scene on
  // screen may still share their geometry, and it is garbage collected with that scene.
  shellCache.delete(relativeModelPath);
  shellCache.set(relativeModelPath, template);
  if (shellCache.size > MAX_CACHED_SHELLS) {
    const oldest = shellCache.keys().next().value;
    if (oldest !== undefined) shellCache.delete(oldest);
  }
  return template.clone(true);
}

function bumpRevision(specId: string): void {
  globalRevision += 1;
  specRevisions.set(specId, globalRevision);
}

function hasRecentlyFailed(path: string): boolean {
  const retryAt = failedLodRetryAt.get(path);
  return retryAt !== undefined && performance.now() < retryAt;
}

async function loadRollingStockLod(specId: string, lod: RollingStockLodIndex): Promise<boolean> {
  if (rollingStockCache.peek(specId)?.[lod]) return true;
  const path = rollingStockPath(specId, lod);
  if (!canLoadModels() || hasRecentlyFailed(path)) return false;
  const isPrimary = primaryLod(specId) === lod;
  await loadOnce(path, true, (template) => {
    if (!template) {
      failedLodRetryAt.set(path, performance.now() + FAILED_LOD_RETRY_MS);
      return;
    }
    failedLodRetryAt.delete(path);
    if (rollingStockCache.store(specId, lod, template, isPrimary)) bumpRevision(specId);
  });
  return Boolean(rollingStockCache.peek(specId)?.[lod]);
}

/** Loads the sharpest available file, falling back to lighter ones when it is missing. */
async function loadPrimaryLod(specId: string): Promise<boolean> {
  for (const [lod] of levelsFor(specId)) {
    if (await loadRollingStockLod(specId, lod)) return true;
  }
  return false;
}

/** Loads the sharpest model of each spec and resolves once all have arrived or failed. */
export async function preloadRollingStockGlbs(specIds: readonly string[]): Promise<number> {
  const results = await Promise.all(
    Array.from(new Set(specIds), loadPrimaryLod)
  );
  return results.filter(Boolean).length;
}

/** True once the sharpest model of a spec is cached, or all are known to be unavailable for now. */
export function isRollingStockSettled(specId: string): boolean {
  if (!canLoadModels()) return true;
  const lod = primaryLod(specId);
  return lod === null || Boolean(rollingStockCache.peek(specId)?.[lod]);
}

export function setRollingStockCacheBudget(bytes: number): void {
  rollingStockCache.setBudget(bytes);
}

/** Keeps the given specs cached regardless of budget (trains at or due at the open station). */
export function pinRollingStockSpecs(specIds: Iterable<string>): void {
  rollingStockCache.setPinned(specIds);
}

/** Changes whenever any spec gains a model; cheap enough to compare every frame. */
export function getRollingStockRevision(): number {
  return globalRevision;
}

/** Latest revision among `specIds`, and whether any of their files is still downloading. */
export function getSpecsRevision(specIds: readonly string[]): { revision: number; busy: boolean } {
  let revision = 0;
  let busy = false;
  for (const id of specIds) {
    revision = Math.max(revision, specRevisions.get(id) ?? 0);
    busy ||= levelsFor(id).some(([lod]) => inFlightLoads.has(rollingStockPath(id, lod)));
  }
  return { revision, busy };
}

const STREAM_CONCURRENCY = 2;
/** Speculative models stop loading here so they never push out a model that is in use. */
const SPECULATIVE_BUDGET_SHARE = 0.75;

function waitIdle(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => resolve(), { timeout: 600 });
    } else {
      setTimeout(resolve, 60);
    }
  });
}

/**
 * Streams rolling stock models in the background, two at a time and only while the main thread
 * is idle. `needed` specs always load; `speculative` specs stop at 75% of the cache budget.
 * The sharpest file of a spec precedes its lighter ones. Returns a cancel function.
 */
export function streamRollingStockGlbs(options: {
  needed: readonly string[];
  speculative: readonly string[];
}): () => void {
  if (!canLoadModels()) return () => undefined;
  const needed = Array.from(new Set(options.needed));
  const neededSet = new Set(needed);
  const queue = [
    ...needed.map((specId) => ({ specId, speculative: false })),
    ...Array.from(new Set(options.speculative))
      .filter((specId) => !neededSet.has(specId))
      .map((specId) => ({ specId, speculative: true })),
  ];
  let cancelled = false;

  const worker = async () => {
    while (!cancelled) {
      const job = queue.shift();
      if (!job) return;
      if (
        job.speculative &&
        !rollingStockCache.has(job.specId) &&
        rollingStockCache.bytes >= rollingStockCache.budget * SPECULATIVE_BUDGET_SHARE
      ) {
        return;
      }
      for (const [lod] of levelsFor(job.specId)) {
        await waitIdle();
        if (cancelled) return;
        await loadRollingStockLod(job.specId, lod);
      }
    }
  };
  for (let i = 0; i < STREAM_CONCURRENCY; i++) void worker();

  return () => {
    cancelled = true;
  };
}

export interface RollingStockLevel {
  lod: RollingStockLodIndex;
  group: THREE.Group;
  /** Camera distance in meters from which this level is drawn. */
  distance: number;
}

/**
 * Returns clones of the cached files of the active graphics mode, sharpest first, for a native
 * distance-switched THREE.LOD. Clones share the template's geometry and textures, so callers must
 * invoke `release` once the vehicle leaves the scene.
 */
export function getCachedRollingStockLodBundle(specId: string): {
  levels: RollingStockLevel[];
  release: () => void;
} | null {
  const lods = rollingStockCache.get(specId);
  if (!lods) return null;
  const levels: RollingStockLevel[] = [];
  for (const [lod, distance] of levelsFor(specId)) {
    const template = lods[lod];
    if (template) {
      levels.push({ lod, group: template.clone(true), distance: levels.length === 0 ? 0 : distance });
    }
  }
  if (levels.length === 0) return null;
  return { levels, release: rollingStockCache.retain(specId) };
}
