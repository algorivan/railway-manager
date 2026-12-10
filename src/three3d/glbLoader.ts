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
 * Preloads Blender-exported rolling stock .glb templates in parallel during the 3D loading screen.
 */
export async function preloadRollingStockGlbs(specIds: readonly string[]): Promise<number> {
  const unique = Array.from(new Set(specIds));
  const results = await Promise.all(
    unique.map((id) => loadTemplate(`models/rolling_stock/${id}.glb`))
  );
  return results.filter(Boolean).length;
}

/**
 * Synchronously clones a previously preloaded Blender rolling-stock .glb model.
 */
export function getCachedRollingStockGlb(specId: string): THREE.Group | null {
  const tpl = templateCache.get(`models/rolling_stock/${specId}.glb`);
  return tpl ? tpl.clone(true) : null;
}
