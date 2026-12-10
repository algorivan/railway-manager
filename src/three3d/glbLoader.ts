import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetUrl } from '../utils/assetUrl';
import { bakeSceneSurfaceGradientsAndLighting } from './surfaceGradientAndLighting';

const gltfLoader = new GLTFLoader();
const templateCache = new Map<string, THREE.Group>();
const inFlightLoads = new Map<string, Promise<THREE.Group | null>>();

function loadTemplate(relativeModelPath: string): Promise<THREE.Group | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }
  const existing = templateCache.get(relativeModelPath);
  if (existing) return Promise.resolve(existing);

  const pending = inFlightLoads.get(relativeModelPath);
  if (pending) return pending;

  const isRollingStock = relativeModelPath.includes('rolling_stock');
  const url = assetUrl(relativeModelPath);
  const promise = gltfLoader
    .loadAsync(url)
    .then((gltf) => {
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
      bakeSceneSurfaceGradientsAndLighting(gltf.scene, {
        isRollingStock,
      });
      gltf.scene.userData.__surfaceGradientsBaked = true;
      templateCache.set(relativeModelPath, gltf.scene);
      return gltf.scene;
    })
    .catch(() => null)
    .finally(() => {
      inFlightLoads.delete(relativeModelPath);
    });

  inFlightLoads.set(relativeModelPath, promise);
  return promise;
}

/**
 * Loads a Blender-exported .glb model from public/models/ and returns a fresh cloned Group.
 * Returns null gracefully if the .glb is unavailable (e.g. Node unit tests or offline before build).
 */
export async function tryLoadBlenderGlb(relativeModelPath: string): Promise<THREE.Group | null> {
  const tpl = await loadTemplate(relativeModelPath);
  return tpl ? tpl.clone(true) : null;
}

/**
 * Preloads Blender-exported rolling stock .glb templates (LOD0 + optional LOD1 & LOD2)
 * in parallel during the 3D loading screen for smooth distance-based level-of-detail transitions.
 */
export async function preloadRollingStockGlbs(
  specIds: readonly string[],
  includeLods = true
): Promise<number> {
  const unique = Array.from(new Set(specIds));
  const lod0Promise = Promise.all(
    unique.map((id) => loadTemplate(`models/rolling_stock/${id}.glb`))
  );
  if (includeLods) {
    // Load LOD1 & LOD2 in background in parallel without blocking LOD0 availability if missing
    void Promise.all(
      unique.flatMap((id) => [
        loadTemplate(`models/rolling_stock/lod1/${id}.glb`),
        loadTemplate(`models/rolling_stock/lod2/${id}.glb`),
      ])
    );
  }
  const results = await lod0Promise;
  return results.filter(Boolean).length;
}

/**
 * Synchronously clones a previously preloaded Blender rolling-stock LOD0 .glb model.
 */
export function getCachedRollingStockGlb(specId: string): THREE.Group | null {
  const tpl = templateCache.get(`models/rolling_stock/${specId}.glb`);
  return tpl ? tpl.clone(true) : null;
}

/**
 * Returns cloned LOD0, LOD1, and LOD2 groups when cached so Three.js can wrap
 * each vehicle in a native distance-switched THREE.LOD hierarchy.
 */
export function getCachedRollingStockLodBundle(specId: string): {
  lod0: THREE.Group;
  lod1: THREE.Group | null;
  lod2: THREE.Group | null;
} | null {
  const tpl0 = templateCache.get(`models/rolling_stock/${specId}.glb`);
  if (!tpl0) return null;
  const tpl1 = templateCache.get(`models/rolling_stock/lod1/${specId}.glb`);
  const tpl2 = templateCache.get(`models/rolling_stock/lod2/${specId}.glb`);
  return {
    lod0: tpl0.clone(true),
    lod1: tpl1 ? tpl1.clone(true) : null,
    lod2: tpl2 ? tpl2.clone(true) : null,
  };
}
