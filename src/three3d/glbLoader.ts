import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetUrl } from '../utils/assetUrl';

const gltfLoader = new GLTFLoader();

/**
 * Optional runtime loader for Blender-exported .glb models placed under public/models/.
 * Example paths:
 *   - /models/gambir_station.glb
 *   - /models/rolling_stock/CC206.glb
 * Gracefully returns null if the optional .glb file has not been exported yet,
 * allowing the procedural high-detail 3D pipeline to render seamlessly.
 */
export async function tryLoadBlenderGlb(relativeModelPath: string): Promise<THREE.Group | null> {
  try {
    const url = assetUrl(relativeModelPath);
    const gltf = await gltfLoader.loadAsync(url);
    gltf.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return gltf.scene;
  } catch {
    return null;
  }
}
