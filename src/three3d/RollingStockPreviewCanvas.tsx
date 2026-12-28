import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetUrl } from '../utils/assetUrl';
import { versionedRollingStockPath } from './modelVersion';
import {
  classifyRollingStockMesh,
  getPreviewCameraPose,
  type NonKrlVariantMeta,
  type PreviewCameraPresetId,
} from './rollingStockCatalog';
import {
  createSharedPbrUniforms,
  injectPbrEnhancements,
  type SharedPbrUniforms,
} from './shaders3D';

export interface RollingStockPreviewCanvasProps {
  /** Keep showing the last frame without drawing new ones */
  paused?: boolean;
  variant: NonKrlVariantMeta;
  cameraPreset: PreviewCameraPresetId;
  resetToken: number;
  showGrid: boolean;
  showRoof: boolean;
  showUnderframe: boolean;
  showInterior: boolean;
  hiddenMeshNames: ReadonlySet<string>;
  onMeshesDiscovered: (meshNames: string[], triCount: number) => void;
  onLoadStateChange: (state: { loading: boolean; error: string | null }) => void;
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat) continue;
      for (const value of Object.values(mat)) {
        if (value && typeof value === 'object' && 'isTexture' in value && value.isTexture) {
          (value as THREE.Texture).dispose();
        }
      }
      mat.dispose();
    }
  });
}

function buildReferenceTrack(lengthM: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'StudioReferenceTrack';
  const trackLen = Math.max(24, lengthM + 6);
  const railMat = new THREE.MeshStandardMaterial({ color: '#788491', metalness: 0.85, roughness: 0.32 });
  const tieMat = new THREE.MeshStandardMaterial({ color: '#8f877d', metalness: 0.05, roughness: 0.88 });

  // Exact 1,067 mm Indonesian Cape Gauge rails resting so railhead top = Y 0.31 m!
  const railGeo = new THREE.BoxGeometry(0.07, 0.14, trackLen);
  for (const sx of [-0.5335, 0.5335]) {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(sx, 0.24, 0);
    rail.castShadow = true;
    rail.receiveShadow = true;
    group.add(rail);
  }
  const tieGeo = new THREE.BoxGeometry(2.05, 0.14, 0.22);
  const tieCount = Math.floor(trackLen / 0.65);
  for (let i = 0; i < tieCount; i++) {
    const z = -trackLen / 2 + 0.35 + i * 0.65;
    const tie = new THREE.Mesh(tieGeo, tieMat);
    tie.position.set(0, 0.10, z);
    tie.receiveShadow = true;
    group.add(tie);
  }
  return group;
}

export default function RollingStockPreviewCanvas({
  paused = false,
  variant,
  cameraPreset,
  resetToken,
  showGrid,
  showRoof,
  showUnderframe,
  showInterior,
  hiddenMeshNames,
  onMeshesDiscovered,
  onLoadStateChange,
}: RollingStockPreviewCanvasProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const activeModelRef = useRef<THREE.Group | null>(null);
  const trackRef = useRef<THREE.Group | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const underLightRef = useRef<THREE.DirectionalLight | null>(null);
  const studioPbrRef = useRef<SharedPbrUniforms | null>(null);

  const onMeshesRef = useRef(onMeshesDiscovered);
  const onLoadRef = useRef(onLoadStateChange);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  onMeshesRef.current = onMeshesDiscovered;
  onLoadRef.current = onLoadStateChange;

  // 1. Initialize Three.js WebGL studio scene once
  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#e8edf2');
    sceneRef.current = scene;

    const width = Math.max(320, host.clientWidth);
    const height = Math.max(260, host.clientHeight);
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 300);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);

    // Neutral PBR studio IBL so brushed/satin stainless steel looks gleaming silver!
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const hemi = new THREE.HemisphereLight('#ffffff', '#9aa6b2', 0.82);
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#fffdf8', 1.9);
    key.position.set(16, 22, 18);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 72;
    key.shadow.camera.left = -18;
    key.shadow.camera.right = 18;
    key.shadow.camera.top = 12;
    key.shadow.camera.bottom = -12;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 2.8;
    scene.add(key);

    // Studio PBR uniforms for subtle grazing Fresnel rim highlights (no outdoor fog)
    const studioPbr = createSharedPbrUniforms(0);
    studioPbr.uSunDir.value.copy(key.position).normalize();
    studioPbr.uSunColor.value.set('#fffdf8');
    studioPbr.uRimColor.value.set('#d8ecff');
    studioPbr.uNightFactor.value = 0;
    studioPbr.uSunsetFactor.value = 0;
    studioPbr.uWetness.value = 0;
    studioPbrRef.current = studioPbr;

    const fill = new THREE.DirectionalLight('#e6f0ff', 0.92);
    fill.position.set(-18, 12, -14);
    scene.add(fill);

    const rim = new THREE.DirectionalLight('#ffffff', 0.68);
    rim.position.set(0, 14, -22);
    scene.add(rim);

    // Gentle upward light so Bawah / Underframe inspection is bright & readable!
    const underLight = new THREE.DirectionalLight('#f4f8ff', 0.85);
    underLight.position.set(4, -18, 6);
    scene.add(underLight);
    underLightRef.current = underLight;

    // Soft studio shadow-catcher ground plane beneath rails for grounded contact shadow
    const shadowPlaneGeo = new THREE.PlaneGeometry(54, 54);
    shadowPlaneGeo.rotateX(-Math.PI / 2);
    const shadowPlaneMat = new THREE.ShadowMaterial({
      color: '#1e293b',
      opacity: 0.24,
      transparent: true,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.position.y = 0.01;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    const grid = new THREE.GridHelper(44, 44, '#94a3b8', '#cbd5e1');
    grid.position.y = 0.02;
    scene.add(grid);
    gridRef.current = grid;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.4;
    controls.maxDistance = 68;
    controls.maxPolarAngle = Math.PI * 0.98;
    controlsRef.current = controls;

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (pausedRef.current) return;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!host) return;
      const nw = Math.max(320, host.clientWidth);
      const nh = Math.max(260, host.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    ro?.observe(host);
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      if (activeModelRef.current) {
        scene.remove(activeModelRef.current);
        disposeObjectTree(activeModelRef.current);
        activeModelRef.current = null;
      }
      if (trackRef.current) {
        scene.remove(trackRef.current);
        disposeObjectTree(trackRef.current);
        trackRef.current = null;
      }
      scene.remove(shadowPlane);
      shadowPlaneGeo.dispose();
      shadowPlaneMat.dispose();
      studioPbrRef.current = null;
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  // 2. Load ONE active GLB variant cleanly & dispose the previous one
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    let cancelled = false;
    onLoadRef.current({ loading: true, error: null });

    if (activeModelRef.current) {
      scene.remove(activeModelRef.current);
      disposeObjectTree(activeModelRef.current);
      activeModelRef.current = null;
    }
    if (trackRef.current) {
      scene.remove(trackRef.current);
      disposeObjectTree(trackRef.current);
      trackRef.current = null;
    }

    const refTrack = buildReferenceTrack(variant.dimensionsM.length);
    refTrack.visible = showGrid;
    scene.add(refTrack);
    trackRef.current = refTrack;

    const loader = new GLTFLoader();
    loader
      .loadAsync(assetUrl(versionedRollingStockPath(variant.modelPath)))
      .then((gltf) => {
        if (cancelled) {
          disposeObjectTree(gltf.scene);
          return;
        }
        const discovered: string[] = [];
        let triCount = 0;

        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mName = mesh.name || 'UnnamedMesh';
          discovered.push(mName);
          const geo = mesh.geometry;
          if (geo) {
            triCount += geo.index ? Math.floor(geo.index.count / 3) : Math.floor((geo.attributes.position?.count ?? 0) / 3);
          }

          let hasTransparentGlass = false;
          // Enhance semi-transparent tinted cabin glass in Three.js so seats/tables/beds remain clearly perceptible!
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            if (!mat) continue;
            const std = mat as THREE.MeshStandardMaterial;
            if (mat.name.includes('CabinGlass') && !mat.name.includes('Opaque')) {
              hasTransparentGlass = true;
              std.transparent = true;
              std.opacity = 0.42;
              std.roughness = 0.08;
              std.metalness = 0.12;
              std.depthWrite = false;
              std.side = THREE.DoubleSide;
              std.needsUpdate = true;
            } else if (std.isMeshStandardMaterial && studioPbrRef.current) {
              injectPbrEnhancements(std, studioPbrRef.current, {
                volumetricHeightFog: false,
                fresnelRim: true,
                rimStrength: std.metalness >= 0.35 ? 0.34 : 0.22,
                foliageSss: false,
                wetnessReactive: false,
              });
            }
          }

          mesh.castShadow = !hasTransparentGlass;
          mesh.receiveShadow = !hasTransparentGlass;
        });

        scene.add(gltf.scene);
        activeModelRef.current = gltf.scene;
        discovered.sort();
        onMeshesRef.current(discovered, triCount);
        onLoadRef.current({ loading: false, error: null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Gagal memuat file GLB';
        onMeshesRef.current([], 0);
        onLoadRef.current({ loading: false, error: msg });
      });

    return () => {
      cancelled = true;
    };
  }, [variant.id, variant.modelPath, variant.dimensionsM.length]);

  // 3. Apply Grid + Roof / Underframe / Interior / Per-Mesh visibility toggles live!
  useEffect(() => {
    if (gridRef.current) gridRef.current.visible = showGrid;
    if (trackRef.current) trackRef.current.visible = showGrid;

    const root = activeModelRef.current;
    if (!root) return;
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const cat = classifyRollingStockMesh(mesh.name || '');
      let visible = !hiddenMeshNames.has(mesh.name || '');
      if (cat === 'roof' && !showRoof) visible = false;
      if (cat === 'underframe' && !showUnderframe) visible = false;
      if (cat === 'interior' && !showInterior) visible = false;
      mesh.visible = visible;
    });
  }, [showGrid, showRoof, showUnderframe, showInterior, hiddenMeshNames, variant.id]);

  // 4. Sync camera presets cleanly to Blender technical render orientation!
  useEffect(() => {
    const cam = cameraRef.current;
    const ctrls = controlsRef.current;
    if (!cam || !ctrls) return;
    const pose = getPreviewCameraPose(cameraPreset, variant.dimensionsM.length);
    cam.position.set(pose.position[0], pose.position[1], pose.position[2]);
    ctrls.target.set(pose.target[0], pose.target[1], pose.target[2]);
    ctrls.update();
    if (underLightRef.current) {
      underLightRef.current.intensity = cameraPreset === 'bawah' || cameraPreset === 'perspektif_34_bawah' ? 1.7 : 0.75;
    }
  }, [cameraPreset, resetToken, variant.id, variant.dimensionsM.length]);

  return (
    <div
      ref={mountRef}
      style={{ width: '100%', height: '100%', position: 'relative', cursor: 'grab' }}
      aria-label={`Preview 3D ${variant.displayName}`}
    />
  );
}
