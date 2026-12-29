import * as THREE from 'three';
import type { Station } from '../sim/types';
import { AssetRegistry3D } from './assetRegistry';
import {
  createAtmosphericSkyShaderMaterial,
  injectPbrEnhancements,
  type SharedPbrUniforms,
} from './shaders3D';

export interface GradientStopTriplet {
  bottom: THREE.Color;
  mid: THREE.Color;
  top: THREE.Color;
  midStop?: number;
}

const _tmpColor = new THREE.Color();

/**
 * Smoothly bakes a 3-stop vertical (Y-axis) vertex-color gradient onto any BufferGeometry.
 * Multiplies cleanly with PBR `color` and `map` when `material.vertexColors = true`, adding
 * subtle contact-shadow grounding at the base and sunlit warmth toward roofs/crowns with
 * zero extra draw calls or shader recompilations.
 */
export function applyVerticalGradientToGeometry(
  geo: THREE.BufferGeometry,
  stops: GradientStopTriplet,
  forceOverwrite = false
): void {
  if (!forceOverwrite && geo.attributes.color) return;
  const pos = geo.attributes.position;
  if (!pos || pos.count === 0) return;

  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const minY = bb ? bb.min.y : -0.5;
  const maxY = bb ? bb.max.y : 0.5;
  const spanY = Math.max(0.001, maxY - minY);
  const midStop = stops.midStop ?? 0.45;

  // Gently attenuate gradient depth on thin horizontal slabs (sleepers, rails, ballast, roads)
  // so flat ground/track elements stay clean and balanced without heavy dark bands.
  const isThinHorizontal = spanY < 0.28;
  const effBottom = isThinHorizontal ? _tmpColor.copy(stops.bottom).lerp(new THREE.Color('#eef2f6'), 0.62).clone() : stops.bottom;
  const effMid = isThinHorizontal ? new THREE.Color('#f7f9fb') : stops.mid;
  const effTop = stops.top;

  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const rawT = (pos.getY(i) - minY) / spanY;
    const t = Math.max(0, Math.min(1, rawT));
    // Smoothstep easing for organic tonal flow
    const s = t * t * (3 - 2 * t);
    if (s <= midStop) {
      const localT = midStop > 0 ? s / midStop : 1;
      _tmpColor.copy(effBottom).lerp(effMid, localT);
    } else {
      const localT = midStop < 1 ? (s - midStop) / (1 - midStop) : 1;
      _tmpColor.copy(effMid).lerp(effTop, localT);
    }
    colors[i * 3] = _tmpColor.r;
    colors[i * 3 + 1] = _tmpColor.g;
    colors[i * 3 + 2] = _tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

const GRADIENT_PRESETS: Record<'metal' | 'glass' | 'painted' | 'architecture' | 'foliage', GradientStopTriplet> = {
  // Brushed stainless steel & rails: cool steel reflection below -> bright silver highlight above
  metal: {
    bottom: new THREE.Color('#b6c4d6'),
    mid: new THREE.Color('#eef2f7'),
    top: new THREE.Color('#ffffff'),
    midStop: 0.42,
  },
  // Windows & glass facades: rich shaded lower tint -> crisp sky reflection upper pane
  glass: {
    bottom: new THREE.Color('#9cb4cc'),
    mid: new THREE.Color('#d7e6f5'),
    top: new THREE.Color('#f4f9ff'),
    midStop: 0.48,
  },
  // Painted rolling stock, vehicles, signage: soft lower bounce -> clean glossy crown
  painted: {
    bottom: new THREE.Color('#cbd4df'),
    mid: new THREE.Color('#f5f7fa'),
    top: new THREE.Color('#ffffff'),
    midStop: 0.4,
  },
  // Architecture: concrete, stucco, viaducts, roofs, buildings (harmonious soft AO base -> warm sun top)
  architecture: {
    bottom: new THREE.Color('#c2cbd6'),
    mid: new THREE.Color('#f4f6f8'),
    top: new THREE.Color('#fffdf8'),
    midStop: 0.48,
  },
  // Foliage & natural terrain slopes: shaded undergrowth -> sun-kissed warm canopy
  foliage: {
    bottom: new THREE.Color('#7a9476'),
    mid: new THREE.Color('#d8e6ce'),
    top: new THREE.Color('#fffce6'),
    midStop: 0.45,
  },
};

function classifyMaterial(
  mat: THREE.MeshStandardMaterial
): {
  preset: keyof typeof GRADIENT_PRESETS;
  envMapIntensity: number;
  minRoughness: number;
  maxRoughness: number;
} {
  const m = mat.metalness ?? 0;
  const r = mat.roughness ?? 0.5;

  if (m >= 0.65) {
    return { preset: 'metal', envMapIntensity: 1.32, minRoughness: 0.16, maxRoughness: 0.45 };
  }
  if (m >= 0.42 && r <= 0.28) {
    return { preset: 'glass', envMapIntensity: 1.22, minRoughness: 0.1, maxRoughness: 0.28 };
  }
  if (r <= 0.48 && m < 0.65) {
    return { preset: 'painted', envMapIntensity: 0.82, minRoughness: 0.22, maxRoughness: 0.52 };
  }
  if (r >= 0.78) {
    // Matte concrete, asphalt, stucco, soil, foliage -> restrained IBL so it never looks plastic
    return { preset: 'architecture', envMapIntensity: 0.34, minRoughness: 0.74, maxRoughness: 0.96 };
  }
  return { preset: 'architecture', envMapIntensity: 0.56, minRoughness: 0.48, maxRoughness: 0.82 };
}

/**
 * Traverses any 3D subtree (Blender GLB or procedural station/train hierarchy) and applies:
 * 1. Smooth 3-stop vertical vertex-color gradients to every standard/physical PBR surface mesh
 *    (preserving any mesh that already carries rich bespoke vertex colors, such as Indonesian trees).
 * 2. Material-class PBR `envMapIntensity` & roughness calibration so gleaming stainless steel
 *    coaches shine vividly while matte concrete, asphalt, and foliage respond naturally to tropical light.
 * 3. Safe handling of shared BufferGeometries & shared materials so no GPU ever encounters a
 *    material with `vertexColors=true` bound to a geometry lacking a `color` attribute.
 */
export function bakeSceneSurfaceGradientsAndLighting(
  root: THREE.Object3D,
  options?: { isRollingStock?: boolean; skipVertexGradient?: boolean }
): void {
  const stdMaterials = new Set<THREE.MeshStandardMaterial>();
  const materialToGeometries = new Map<THREE.MeshStandardMaterial, Set<THREE.BufferGeometry>>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

    for (const rawMat of mats) {
      if (!rawMat) continue;
      if ((rawMat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        const std = rawMat as THREE.MeshStandardMaterial;
        stdMaterials.add(std);
        let geos = materialToGeometries.get(std);
        if (!geos) {
          geos = new Set();
          materialToGeometries.set(std, geos);
        }
        geos.add(mesh.geometry);
      }
    }
  });

  for (const mat of stdMaterials) {
    const cls = classifyMaterial(mat);
    const isStrongEmissive = mat.emissiveIntensity > 0.65;

    // 1. Calibrate PBR lighting response per surface class
    if (!mat.userData.__lightingCalibrated) {
      const targetEnv = options?.isRollingStock
        ? Math.max(cls.envMapIntensity, mat.metalness >= 0.65 ? 1.42 : 0.78)
        : cls.envMapIntensity;
      mat.envMapIntensity = targetEnv;
      mat.roughness = Math.max(cls.minRoughness, Math.min(cls.maxRoughness, mat.roughness));
      mat.userData.__lightingCalibrated = true;
    }

    if (options?.skipVertexGradient || isStrongEmissive) continue;

    // 2. Bake smooth vertical gradient into every geometry bound to this material
    const geos = materialToGeometries.get(mat);
    if (!geos || geos.size === 0) continue;

    let allHaveColor = true;
    for (const geo of geos) {
      if (!geo.attributes.color) {
        applyVerticalGradientToGeometry(geo, GRADIENT_PRESETS[cls.preset]);
      }
      if (!geo.attributes.color) {
        allHaveColor = false;
      }
    }

    if (allHaveColor && !mat.vertexColors) {
      mat.vertexColors = true;
      mat.needsUpdate = true;
    }
  }
}

/**
 * Optimizes texture antialiasing across an entire 3D subtree (station, ballast, sleepers, roads,
 * skyscrapers, Blender GLBs) by enabling trilinear mipmap filtering + hardware anisotropic filtering.
 * Eliminates grazing-angle shimmering and moiré along railway gravel, sleepers, and window mullions!
 */
export function applyTextureAntialiasing(
  root: THREE.Object3D,
  targetAnisotropy: number
): void {
  const aniso = Math.max(1, Math.round(targetAnisotropy));
  const visited = new Set<THREE.Texture>();

  const tuneTex = (tex: THREE.Texture | null | undefined) => {
    if (!tex || visited.has(tex)) return;
    visited.add(tex);
    // Shared templates pass through here for every consist: skip the GPU re-upload when already tuned
    if (
      tex.anisotropy >= aniso &&
      tex.generateMipmaps &&
      tex.minFilter === THREE.LinearMipmapLinearFilter &&
      tex.magFilter === THREE.LinearFilter
    ) {
      return;
    }
    tex.anisotropy = Math.max(tex.anisotropy || 1, aniso);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const rawMat of mats) {
      if (!rawMat) continue;
      const std = rawMat as THREE.MeshStandardMaterial;
      tuneTex(std.map);
      tuneTex(std.bumpMap);
      tuneTex(std.normalMap);
      tuneTex(std.roughnessMap);
      tuneTex(std.metalnessMap);
      tuneTex(std.emissiveMap);
      tuneTex(std.aoMap);
    }
  });
}

/**
 * Generates a rich radial + organic mottled tropical terrain ground gradient texture so the
 * ground plane transitions smoothly from the station concourse out toward surrounding grass,
 * urban concrete, coastal sand, or volcanic highland slopes and into horizon fog.
 */
export function createTropicalGroundGradientTexture(
  registry: AssetRegistry3D,
  terrain: Station['terrain'] | 'gambir-park'
): THREE.CanvasTexture | null {
  return registry.getSignTexture(`surface:ground-grad:${terrain}`, 512, 512, (ctx, w, h) => {
    const palette: Record<
      Station['terrain'] | 'gambir-park',
      { inner: string; mid: string; outer: string; accent: string }
    > = {
      urban: { inner: '#b8c2cc', mid: '#a7b3bf', outer: '#95a5b4', accent: 'rgba(82,108,88,0.10)' },
      coastal: { inner: '#cbb996', mid: '#bca984', outer: '#a89a7a', accent: 'rgba(122,102,68,0.12)' },
      highland: { inner: '#628b4f', mid: '#4b7640', outer: '#395e35', accent: 'rgba(28,62,32,0.14)' },
      valley: { inner: '#79a14f', mid: '#638c43', outer: '#4d7339', accent: 'rgba(155,180,62,0.13)' },
      'gambir-park': { inner: '#53914a', mid: '#427c3d', outer: '#326332', accent: 'rgba(118,168,70,0.15)' },
    };

    const p = palette[terrain];
    const grad = ctx.createRadialGradient(w / 2, h / 2, 28, w / 2, h / 2, w * 0.52);
    grad.addColorStop(0, p.inner);
    grad.addColorStop(0.55, p.mid);
    grad.addColorStop(1, p.outer);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle organic surface patches to break flat uniform shading
    let s = terrain.charCodeAt(0) * 9973;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    ctx.fillStyle = p.accent;
    for (let i = 0; i < 42; i++) {
      const rx = rand() * w;
      const ry = rand() * h;
      const rad = 18 + rand() * 56;
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export interface TropicalSkyLightingState {
  skyTopColor: THREE.Color;
  skyHorizonColor: THREE.Color;
  fogColor: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  envIntensity: number;
  exposure: number;
  concourseLightIntensity: number;
  nightFactor: number;
  sunPos: THREE.Vector3;
  rimPos: THREE.Vector3;
}

/**
 * Physically balanced Indonesian tropical lighting rig across Dawn, Morning, Midday,
 * Golden Hour, Dusk, and Night — smoothly driving key sun, hemisphere bounce, cool rim
 * highlight, dynamic sky PMREM IBL intensity, ACES Filmic exposure, and evening concourse glow.
 */
export function computeTropicalSkyLighting(simTimeSec: number): TropicalSkyLightingState {
  const hour = (((simTimeSec % 86400) + 86400) % 86400) / 3600;

  let nightFactor = 0;
  let skyTopHex = '#5ca9e6';
  let skyHorizonHex = '#d8eaf6';
  let fogHex = '#d5e6f2';
  let sunHex = '#fff6e5';
  let sunIntensity = 1.85;
  let hemiSkyHex = '#b9e2ff';
  let hemiGroundHex = '#696254';
  let hemiIntensity = 0.76;
  let rimHex = '#a8d8ff';
  let rimIntensity = 0.48;
  let envIntensity = 0.82;
  let exposure = 0.98;
  let concourseLightIntensity = 0.35;

  if (hour >= 5.0 && hour < 7.4) {
    // Tropical Dawn / Pagi Cerah
    const t = (hour - 5.0) / 2.4;
    nightFactor = Math.max(0, 1 - t * 1.15);
    const cTop = new THREE.Color('#273b6e').lerp(new THREE.Color('#6db4e8'), t);
    const cHor = new THREE.Color('#c97e68').lerp(new THREE.Color('#f7d8b5'), Math.min(1, t * 1.25));
    skyTopHex = `#${cTop.getHexString()}`;
    skyHorizonHex = `#${cHor.getHexString()}`;
    fogHex = `#${cHor.clone().lerp(new THREE.Color('#e2e8f0'), t * 0.45).getHexString()}`;
    sunHex = '#ffc480';
    sunIntensity = 0.65 + t * 1.1;
    hemiSkyHex = t < 0.5 ? '#8ca8d6' : '#f4d9be';
    hemiGroundHex = '#584f48';
    hemiIntensity = 0.48 + t * 0.28;
    rimHex = '#9ec5fe';
    rimIntensity = 0.38 + t * 0.14;
    envIntensity = 0.42 + t * 0.38;
    exposure = 0.96 + t * 0.04;
    concourseLightIntensity = (1 - t) * 2.4 + 0.3;
  } else if (hour >= 7.4 && hour < 16.4) {
    // Crisp Tropical Daylight (balanced for true HDR ACES Filmic without blowing out sand/concrete)
    const noonFactor = 1 - Math.abs(hour - 12) / 4.6;
    nightFactor = 0;
    skyTopHex = noonFactor > 0.5 ? '#489ce0' : '#5ea9e5';
    skyHorizonHex = '#d4e7f5';
    fogHex = '#d0e3f0';
    sunHex = noonFactor > 0.4 ? '#fff9ee' : '#fff2d8';
    sunIntensity = 1.65 + noonFactor * 0.22;
    hemiSkyHex = '#bce2ff';
    hemiGroundHex = '#686050';
    hemiIntensity = 0.72 + noonFactor * 0.08;
    rimHex = '#bae0ff';
    rimIntensity = 0.48;
    envIntensity = 0.82;
    exposure = 0.98;
    concourseLightIntensity = 0.25;
  } else if (hour >= 16.4 && hour < 18.8) {
    // Tropical Golden Hour -> Twilight Dusk (Sore Hari)
    const t = (hour - 16.4) / 2.4;
    nightFactor = Math.min(1, Math.max(0, (t - 0.15) / 0.85));
    const cTop = new THREE.Color('#5a86bd').lerp(new THREE.Color('#1d2b52'), t);
    const cHor = new THREE.Color('#f4a261').lerp(new THREE.Color('#303d63'), Math.max(0, (t - 0.35) / 0.65));
    skyTopHex = `#${cTop.getHexString()}`;
    skyHorizonHex = `#${cHor.getHexString()}`;
    fogHex = `#${cHor.clone().lerp(new THREE.Color('#273454'), t * 0.45).getHexString()}`;
    sunHex = t < 0.65 ? '#ff9b45' : '#e07a5f';
    sunIntensity = Math.max(0.38, 1.68 - t * 1.28);
    hemiSkyHex = t < 0.55 ? '#f5cba7' : '#536896';
    hemiGroundHex = '#4a403a';
    hemiIntensity = 0.7 - t * 0.3;
    rimHex = t < 0.5 ? '#ffd2a6' : '#7ea8e8';
    rimIntensity = 0.54 - t * 0.2;
    envIntensity = 0.74 - t * 0.46;
    exposure = 1.0 - t * 0.06;
    concourseLightIntensity = 0.45 + t * 2.95;
  } else {
    // Clear Tropical Night (Malam — crisp moonlight + moody glowing warm station concourse)
    nightFactor = 1;
    skyTopHex = '#09152b';
    skyHorizonHex = '#172a4c';
    fogHex = '#13223e';
    sunHex = '#a0c8fe';
    sunIntensity = 0.54;
    hemiSkyHex = '#4366a3';
    hemiGroundHex = '#2a3040';
    hemiIntensity = 0.54;
    rimHex = '#74a5ee';
    rimIntensity = 0.42;
    envIntensity = 0.48;
    exposure = 0.98;
    concourseLightIntensity = 4.2;
  }

  const sunAngle = ((hour - 6) / 12) * Math.PI;
  const clampedAngle = Math.max(0.14, Math.min(Math.PI - 0.14, sunAngle));
  const sunY = Math.max(20, Math.sin(clampedAngle) * 98);
  const sunX = Math.cos(sunAngle) * 76 - 20;
  const sunPos = new THREE.Vector3(sunX, sunY, 54);
  const rimPos = new THREE.Vector3(-sunX * 0.85, Math.max(26, sunY * 0.55), -58);

  return {
    skyTopColor: new THREE.Color(skyTopHex),
    skyHorizonColor: new THREE.Color(skyHorizonHex),
    fogColor: new THREE.Color(fogHex),
    sunColor: new THREE.Color(sunHex),
    sunIntensity,
    hemiSkyColor: new THREE.Color(hemiSkyHex),
    hemiGroundColor: new THREE.Color(hemiGroundHex),
    hemiIntensity,
    rimColor: new THREE.Color(rimHex),
    rimIntensity,
    envIntensity,
    exposure,
    concourseLightIntensity,
    nightFactor,
    sunPos,
    rimPos,
  };
}

/**
 * Traverses a 3D scene or rolling stock subtree and attaches our shared PBR GLSL shader injections:
 * - Height-Aware Volumetric Fog + Solar Mie In-Scattering on all MeshStandardMaterials
 * - Subsurface Scattering (SSS) + wind sway on tagged tropical foliage (`__foliageSss`)
 * - Grazing Fresnel Rim Light on rolling stock metals/paint, canopies, roofs & tagged meshes
 * - Dynamic Rain Wetness puddle roughness & dampening on outdoor horizontal surfaces (`__wetSurface`)
 * - Directional shadows that fade out before the edge of the shadow map
 * - Parallax interiors in the night glow of tagged window glass (`setInteriorStyle`)
 */
export function attachScenePbrShaderInjections(
  root: THREE.Object3D,
  shared: SharedPbrUniforms,
  options?: {
    enableFoliageSss?: boolean;
    enableFresnelRim?: boolean;
    isRollingStock?: boolean;
    /** Lets wet and polished level surfaces mirror the scene. */
    enablePlanarReflection?: boolean;
  }
): void {
  const allowSss = options?.enableFoliageSss ?? true;
  const allowRim = options?.enableFresnelRim ?? true;
  const isRS = Boolean(options?.isRollingStock);

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const rawMat of mats) {
      if (options?.enablePlanarReflection && rawMat instanceof THREE.ShaderMaterial && rawMat.userData.__mirrorWater) {
        rawMat.uniforms.tReflect = shared.reflection.uReflectMap;
        rawMat.uniforms.uReflectMatrix = shared.reflection.uReflectMatrix;
        rawMat.uniforms.uReflectY = shared.reflection.uReflectY;
        rawMat.uniforms.uHasReflector = shared.reflection.uReflectStrength;
      }
      if (!rawMat || !(rawMat as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue;
      const mat = rawMat as THREE.MeshStandardMaterial;
      const isFoliage = allowSss && Boolean(mat.userData.__foliageSss);
      const isWet = Boolean(mat.userData.__wetSurface);
      const wantsRim =
        allowRim &&
        (Boolean(mat.userData.__fresnelRim) ||
          isRS ||
          mat.metalness >= 0.42 ||
          (mat.roughness <= 0.52 && mat.emissiveIntensity < 0.8));
      const rimStrength =
        typeof mat.userData.__rimStrength === 'number'
          ? mat.userData.__rimStrength
          : isRS
            ? mat.metalness >= 0.65
              ? 0.44
              : 0.3
            : 0.24;

      injectPbrEnhancements(mat, shared, {
        volumetricHeightFog: true,
        fresnelRim: wantsRim,
        rimStrength,
        foliageSss: isFoliage,
        sssStrength: 0.62,
        wetnessReactive: isWet,
        planarReflection: isWet && Boolean(options?.enablePlanarReflection),
        groundSoil: mat.userData.__groundSoil,
        softShadowEdge: true,
        interior: mat.userData.__interiorStyle,
      });
    }
  });
}

/**
 * Generates a lightweight dynamic PMREM IBL environment cubemap directly from our tropical
 * procedural sky dome + sun + ground bounce (~1.5ms when time-of-day shifts), replacing static
 * studio RoomEnvironment boxes so stainless steel trains & wet platforms reflect authentic sky hues!
 */
export function createDynamicSkyPmremTexture(
  renderer: THREE.WebGLRenderer,
  sky: TropicalSkyLightingState,
  sunsetFactor: number,
  wetness = 0
): THREE.WebGLRenderTarget | null {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const skyHandle = createAtmosphericSkyShaderMaterial(2);
    const sunDir = sky.sunPos.clone().normalize();
    const groundCol = sky.hemiGroundColor.clone().lerp(sky.fogColor, 0.35);
    skyHandle.update({
      elapsedSec: 0,
      sunDir,
      topColor: sky.skyTopColor,
      horizonColor: sky.skyHorizonColor,
      groundColor: groundCol,
      nightFactor: sky.nightFactor,
      sunsetFactor,
      cloudCoverage: Math.min(0.88, 0.46 + wetness * 0.38),
    });
    const sphereGeo = new THREE.SphereGeometry(20, 16, 12);
    const sphereMesh = new THREE.Mesh(sphereGeo, skyHandle.material);
    envScene.add(sphereMesh);

    // Warm station-canopy lamp bounce panels at night so Gambir train shed & metallic coaches gleam richly!
    let lampGeo: THREE.BufferGeometry | null = null;
    let lampMat: THREE.MeshBasicMaterial | null = null;
    let coolFillMat: THREE.MeshBasicMaterial | null = null;
    if (sky.nightFactor > 0.2) {
      lampGeo = new THREE.PlaneGeometry(14, 3.2);
      lampMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffd699').multiplyScalar(1.1 + sky.nightFactor * 1.9),
        side: THREE.DoubleSide,
      });
      coolFillMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#6a95d8').multiplyScalar(0.75 + sky.nightFactor * 0.7),
        side: THREE.DoubleSide,
      });
      for (const [lx, ly, lz, warm] of [
        [0, 8, 9, true],
        [0, 8, -9, true],
        [10, -5, 0, true],
        [-10, 11, 0, false],
      ] as Array<[number, number, number, boolean]>) {
        const panel = new THREE.Mesh(lampGeo, warm ? lampMat : coolFillMat);
        panel.position.set(lx, ly, lz);
        panel.lookAt(0, 0, 0);
        envScene.add(panel);
      }
    }

    const rt = pmrem.fromScene(envScene, 0.04);
    sphereGeo.dispose();
    skyHandle.material.dispose();
    lampGeo?.dispose();
    lampMat?.dispose();
    coolFillMat?.dispose();
    pmrem.dispose();
    return rt;
  } catch {
    return null;
  }
}
