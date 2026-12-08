import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetUrl } from '../utils/assetUrl';
import { bakeSceneSurfaceGradientsAndLighting } from './surfaceGradientAndLighting';

const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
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

  const url = assetUrl(relativeModelPath);
  const promise = gltfLoader
    .loadAsync(url)
    .then((gltf) => {
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      bakeSceneSurfaceGradientsAndLighting(gltf.scene, {
        isRollingStock: relativeModelPath.includes('rolling_stock'),
      });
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
