import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getLiveryImage } from '../../livery/imageStore';
import type { LiveryRole } from '../../livery/model';
import { LIVERY_Y, paintLiveryAtlas } from '../../livery/painter';
import type { LiveryVariant } from '../../sim/types';
import { ensureCanvasFontsReady } from '../../three3d/canvasFonts';
import { applyLiveryPaint, configureLiveryTexture, ensureLiveryUv } from '../../three3d/customLiveryTexture';
import { versionedRollingStockPath } from '../../three3d/modelVersion';
import { assetUrl } from '../../utils/assetUrl';

export type LiveryView = 'left' | 'right' | 'front';

export interface LiveryPreviewHandle {
  /** Both walls of the shown vehicle, drawn flat with windows and doors, to paint over */
  captureTemplate: () => Promise<Blob | null>;
}

interface LiveryPreviewCanvasProps {
  specId: string;
  role: LiveryRole;
  variant: LiveryVariant;
  view: LiveryView;
  /** Changes when a picture has finished loading */
  imageRevision: number;
  onLoadStateChange: (state: 'loading' | 'ready' | 'error') => void;
}

const TEMPLATE_WIDTH = 2048;

interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  atlas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  requestRender: () => void;
}

interface LoadedModel {
  root: THREE.Group;
  /** Material of the file per mesh, so that every repaint starts from the factory look */
  factory: Map<THREE.Mesh, THREE.Material | THREE.Material[]>;
  painted: THREE.Material[];
  /** What the painted materials were made for; only the canvas changes while this stays the same */
  paintedFor: string;
}

function disposeModel({ root, factory, painted }: LoadedModel): void {
  painted.forEach((material) => material.dispose());
  for (const [mesh, source] of factory) {
    mesh.geometry.dispose();
    for (const material of Array.isArray(source) ? source : [source]) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) value.dispose();
      }
      material.dispose();
    }
  }
  root.clear();
}

const LiveryPreviewCanvas = forwardRef<LiveryPreviewHandle, LiveryPreviewCanvasProps>(
  function LiveryPreviewCanvas({ specId, role, variant, view, imageRevision, onLoadStateChange }, ref) {
    const hostRef = useRef<HTMLDivElement>(null);
    const stageRef = useRef<Stage | null>(null);
    const modelRef = useRef<LoadedModel | null>(null);
    const onLoadRef = useRef(onLoadStateChange);
    onLoadRef.current = onLoadStateChange;
    const paintRef = useRef<() => void>(() => undefined);

    // Paint is read when the frame is drawn, so a slider only costs one repaint per frame
    paintRef.current = () => {
      const stage = stageRef.current;
      const model = modelRef.current;
      if (!stage) return;
      const ctx = stage.atlas.getContext('2d');
      if (!ctx) return;
      paintLiveryAtlas(ctx, stage.atlas.width, stage.atlas.height, variant, role, getLiveryImage);
      stage.texture.needsUpdate = true;
      const paintedFor = `${variant.roofColor}|${variant.finish}`;
      if (!model || model.paintedFor === paintedFor) return;
      model.paintedFor = paintedFor;
      model.painted.forEach((material) => material.dispose());
      model.painted = [];
      for (const [mesh, source] of model.factory) {
        const paint = (material: THREE.Material) => {
          const next =
            material instanceof THREE.MeshStandardMaterial
              ? applyLiveryPaint(material, variant, stage.texture)
              : null;
          if (!next) return material;
          model.painted.push(next);
          return next;
        };
        mesh.material = Array.isArray(source) ? source.map(paint) : paint(source);
      }
    };

    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true });
      } catch {
        onLoadRef.current('error');
        return;
      }
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#e9edf0');
      const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 200);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      host.appendChild(renderer.domElement);
      const pmrem = new THREE.PMREMGenerator(renderer);
      const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = environment;
      for (const x of [14, -14]) {
        const sun = new THREE.DirectionalLight('#ffffff', 1.5);
        sun.position.set(x, 16, 8);
        scene.add(sun);
      }
      const atlas = document.createElement('canvas');
      atlas.width = 2048;
      atlas.height = 1024;
      const texture = new THREE.CanvasTexture(atlas);
      configureLiveryTexture(texture);
      texture.anisotropy = 8;

      let frame = 0;
      const requestRender = () => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          // Damping keeps moving the camera after the finger is lifted
          if (controls.update()) requestRender();
          renderer.render(scene, camera);
        });
      };
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.enablePan = false;
      controls.minDistance = 5;
      controls.maxDistance = 90;
      controls.maxPolarAngle = Math.PI * 0.55;
      controls.target.set(0, 2.1, 0);
      controls.addEventListener('change', requestRender);
      const stage: Stage = { renderer, scene, camera, controls, atlas, texture, requestRender };
      stageRef.current = stage;

      const resize = () => {
        const width = Math.max(1, host.clientWidth);
        const height = Math.max(1, host.clientHeight);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height);
        requestRender();
      };
      resize();
      const observer = new ResizeObserver(resize);
      observer.observe(host);
      void ensureCanvasFontsReady().then(() => {
        if (stageRef.current !== stage) return;
        paintRef.current();
        requestRender();
      });

      return () => {
        stageRef.current = null;
        cancelAnimationFrame(frame);
        observer.disconnect();
        controls.dispose();
        if (modelRef.current) disposeModel(modelRef.current);
        modelRef.current = null;
        texture.dispose();
        environment.dispose();
        pmrem.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    }, []);

    useEffect(() => {
      if (!stageRef.current) return;
      let cancelled = false;
      onLoadRef.current('loading');
      new GLTFLoader()
        .loadAsync(assetUrl(versionedRollingStockPath(`models/rolling_stock/${specId}.glb`)))
        .then((gltf) => {
          const factory: LoadedModel['factory'] = new Map();
          gltf.scene.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (mesh.isMesh) factory.set(mesh, mesh.material);
          });
          const model: LoadedModel = { root: gltf.scene, factory, painted: [], paintedFor: '' };
          const stage = stageRef.current;
          if (cancelled || !stage) {
            disposeModel(model);
            return;
          }
          ensureLiveryUv(model.root);
          if (modelRef.current) {
            stage.scene.remove(modelRef.current.root);
            disposeModel(modelRef.current);
          }
          modelRef.current = model;
          stage.scene.add(model.root);
          paintRef.current();
          stage.requestRender();
          onLoadRef.current('ready');
        })
        .catch(() => {
          if (!cancelled) onLoadRef.current('error');
        });
      return () => {
        cancelled = true;
      };
    }, [specId]);

    useEffect(() => {
      const frame = requestAnimationFrame(() => {
        paintRef.current();
        stageRef.current?.requestRender();
      });
      return () => cancelAnimationFrame(frame);
    }, [variant, role, imageRevision]);

    useEffect(() => {
      const stage = stageRef.current;
      if (!stage) return;
      const { camera, controls } = stage;
      // Fit the 20 m side into the width of the view, whatever its shape
      const fit = 11.5 / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
      if (view === 'front') camera.position.set(Math.min(fit, 34) * 0.42, 4.4, Math.min(fit, 34) * 0.8);
      else camera.position.set((view === 'left' ? -1 : 1) * fit, 4, fit * 0.18);
      controls.target.set(0, 2.1, 0);
      controls.update();
      stage.requestRender();
    }, [view]);

    useImperativeHandle(ref, () => ({
      captureTemplate: async () => {
        const stage = stageRef.current;
        const model = modelRef.current;
        if (!stage || !model) return null;
        const bounds = new THREE.Box3();
        for (const [mesh, source] of model.factory) {
          const name = Array.isArray(source) ? '' : source.name;
          if (name.endsWith('_Livery')) bounds.expandByObject(mesh);
        }
        if (bounds.isEmpty()) return null;

        const length = bounds.max.z - bounds.min.z;
        const wall = Math.round((TEMPLATE_WIDTH * (LIVERY_Y.max - LIVERY_Y.min)) / length);
        const sheet = document.createElement('canvas');
        sheet.width = TEMPLATE_WIDTH;
        sheet.height = wall * 2;
        const ctx = sheet.getContext('2d');
        if (!ctx) return null;

        const { renderer, scene, camera } = stage;
        const flat = new Map<string, THREE.MeshBasicMaterial>();
        const flatMaterial = (material: THREE.Material) => {
          const paintable = /_(Livery|Door|CabBody|CabAccent|CabSecondary)$/.test(material.name);
          const colour = paintable
            ? material.name.endsWith('_Door') ? '#eef2f6' : '#ffffff'
            : material.name.includes('Glass') ? '#334155' : '#94a3b8';
          let result = flat.get(colour);
          if (!result) {
            result = new THREE.MeshBasicMaterial({ color: colour, toneMapped: false });
            flat.set(colour, result);
          }
          return result;
        };
        const before = new Map([...model.factory.keys()].map((mesh) => [mesh, mesh.material]));
        const size = renderer.getSize(new THREE.Vector2());
        const pixelRatio = renderer.getPixelRatio();
        try {
          for (const [mesh, source] of model.factory) {
            mesh.material = Array.isArray(source) ? source.map(flatMaterial) : flatMaterial(source);
          }
          renderer.setPixelRatio(1);
          renderer.setSize(TEMPLATE_WIDTH, wall, false);
          const middle = (LIVERY_Y.max + LIVERY_Y.min) / 2;
          const halfHeight = (LIVERY_Y.max - LIVERY_Y.min) / 2;
          const eye = new THREE.OrthographicCamera(-length / 2, length / 2, halfHeight, -halfHeight, 0.1, 40);
          const centerZ = (bounds.max.z + bounds.min.z) / 2;
          [-1, 1].forEach((side, row) => {
            eye.position.set(side * 20, middle, centerZ);
            eye.lookAt(0, middle, centerZ);
            eye.updateMatrixWorld();
            renderer.render(scene, eye);
            // The drawing buffer is only valid until this task ends
            ctx.drawImage(renderer.domElement, 0, row * wall);
          });
        } finally {
          for (const [mesh, material] of before) mesh.material = material;
          flat.forEach((material) => material.dispose());
          renderer.setPixelRatio(pixelRatio);
          renderer.setSize(size.x, size.y);
          renderer.render(scene, camera);
        }
        return new Promise((resolve) => sheet.toBlob(resolve, 'image/png'));
      },
    }), []);

    return <div ref={hostRef} className="lv-canvas" aria-label="Pratinjau 3D livery" />;
  }
);

export default LiveryPreviewCanvas;
