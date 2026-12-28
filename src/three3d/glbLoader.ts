import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetUrl } from '../utils/assetUrl';
import {
  RollingStockTemplateCache,
  type RollingStockLodIndex,
} from './glbTemplateCache';
import { bakeSceneSurfaceGradientsAndLighting } from './surfaceGradientAndLighting';

const gltfLoader = new GLTFLoader();
/** Station & facility shells: at most a handful of files, kept for instant re-entry. */
const shellCache = new Map<string, THREE.Group>();
const inFlightLoads = new Map<string, Promise<THREE.Group | null>>();

const rollingStockCache = new RollingStockTemplateCache();
/** LOD files that failed to load, with the time after which another attempt is allowed. */
const failedLodRetryAt = new Map<string, number>();
const FAILED_LOD_RETRY_MS = 30_000;
/** Bumped whenever a spec gains LODs, so live consists know they can be rebuilt sharper. */
const specRevisions = new Map<string, number>();
let globalRevision = 0;

const LOD_DIRECTORIES: Record<RollingStockLodIndex, string> = {
  0: 'models/rolling_stock/',
  1: 'models/rolling_stock/lod1/',
  2: 'models/rolling_stock/lod2/',
};

function rollingStockPath(specId: string, lod: RollingStockLodIndex): string {
  return `${LOD_DIRECTORIES[lod]}${specId}.glb`;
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
  const template =
    shellCache.get(relativeModelPath) ??
    (await loadOnce(relativeModelPath, false, (loaded) => {
      if (loaded) shellCache.set(relativeModelPath, loaded);
    }));
  return template ? template.clone(true) : null;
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
  await loadOnce(path, true, (template) => {
    if (!template) {
      failedLodRetryAt.set(path, performance.now() + FAILED_LOD_RETRY_MS);
      return;
    }
    failedLodRetryAt.delete(path);
    if (rollingStockCache.store(specId, lod, template)) bumpRevision(specId);
  });
  return Boolean(rollingStockCache.peek(specId)?.[lod]);
}

/** Loads the full-detail model of each spec and resolves once all have arrived or failed. */
export async function preloadRollingStockGlbs(specIds: readonly string[]): Promise<number> {
  const results = await Promise.all(
    Array.from(new Set(specIds), (id) => loadRollingStockLod(id, 0))
  );
  return results.filter(Boolean).length;
}

/** True once the LOD0 of a spec is cached, or is known to be unavailable for now. */
export function isRollingStockSettled(specId: string): boolean {
  return (
    !canLoadModels() ||
    rollingStockCache.has(specId) ||
    hasRecentlyFailed(rollingStockPath(specId, 0))
  );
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
    busy =
      busy ||
      inFlightLoads.has(rollingStockPath(id, 0)) ||
      inFlightLoads.has(rollingStockPath(id, 1)) ||
      inFlightLoads.has(rollingStockPath(id, 2));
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
 * Within each group every LOD0 of a spec precedes its LOD1 and LOD2. Returns a cancel function.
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
      for (const lod of [0, 1, 2] as const) {
        await waitIdle();
        if (cancelled) return;
        const loaded = await loadRollingStockLod(job.specId, lod);
        if (lod === 0 && !loaded) break;
      }
    }
  };
  for (let i = 0; i < STREAM_CONCURRENCY; i++) void worker();

  return () => {
    cancelled = true;
  };
}

/**
 * Returns cloned LOD0, LOD1, and LOD2 groups when cached so Three.js can wrap each vehicle in a
 * native distance-switched THREE.LOD hierarchy. Clones share the template's geometry and textures,
 * so callers must invoke `release` once the vehicle leaves the scene.
 */
export function getCachedRollingStockLodBundle(specId: string): {
  lod0: THREE.Group;
  lod1: THREE.Group | null;
  lod2: THREE.Group | null;
  release: () => void;
} | null {
  const lods = rollingStockCache.get(specId);
  if (!lods) return null;
  return {
    lod0: lods[0].clone(true),
    lod1: lods[1]?.clone(true) ?? null,
    lod2: lods[2]?.clone(true) ?? null,
    release: rollingStockCache.retain(specId),
  };
}
