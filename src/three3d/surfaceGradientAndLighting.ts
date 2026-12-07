import * as THREE from 'three';
import type { Station } from '../sim/types';
import { AssetRegistry3D } from './assetRegistry';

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
      urban: { inner: '#c9d1da', mid: '#b9c4cf', outer: '#a8b7c4', accent: 'rgba(92,118,98,0.09)' },
      coastal: { inner: '#dfd2b4', mid: '#d0c4a3', outer: '#b8b89b', accent: 'rgba(130,115,82,0.10)' },
      highland: { inner: '#6c9658', mid: '#527e46', outer: '#3e663b', accent: 'rgba(30,68,36,0.12)' },
      valley: { inner: '#83ac58', mid: '#6d964b', outer: '#557d41', accent: 'rgba(165,190,68,0.12)' },
      'gambir-park': { inner: '#5a9a50', mid: '#478342', outer: '#366936', accent: 'rgba(128,178,76,0.14)' },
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
 * highlight, PMREM IBL intensity, ACES tone-mapping exposure, and evening concourse glow.
 */
export function computeTropicalSkyLighting(simTimeSec: number): TropicalSkyLightingState {
  const hour = (((simTimeSec % 86400) + 86400) % 86400) / 3600;

  let nightFactor = 0;
  let skyTopHex = '#5ca9e6';
  let skyHorizonHex = '#d8eaf6';
  let fogHex = '#d5e6f2';
  let sunHex = '#fff6e5';
  let sunIntensity = 1.95;
  let hemiSkyHex = '#b9e2ff';
  let hemiGroundHex = '#696254';
  let hemiIntensity = 0.88;
  let rimHex = '#a8d8ff';
  let rimIntensity = 0.52;
  let envIntensity = 0.85;
  let exposure = 1.06;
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
    sunIntensity = 0.65 + t * 1.15;
    hemiSkyHex = t < 0.5 ? '#8ca8d6' : '#f4d9be';
    hemiGroundHex = '#584f48';
    hemiIntensity = 0.52 + t * 0.32;
    rimHex = '#9ec5fe';
    rimIntensity = 0.38 + t * 0.16;
    envIntensity = 0.42 + t * 0.4;
    exposure = 1.0 + t * 0.06;
    concourseLightIntensity = (1 - t) * 2.2 + 0.3;
  } else if (hour >= 7.4 && hour < 16.4) {
    // Crisp Tropical Daylight (with subtle noon zenith warmth)
    const noonFactor = 1 - Math.abs(hour - 12) / 4.6;
    nightFactor = 0;
    skyTopHex = noonFactor > 0.5 ? '#4fa2e4' : '#65b0e8';
    skyHorizonHex = '#dcecf7';
    fogHex = '#d8e9f4';
    sunHex = noonFactor > 0.4 ? '#fffaf0' : '#fff3db';
    sunIntensity = 1.85 + noonFactor * 0.25;
    hemiSkyHex = '#c2e6ff';
    hemiGroundHex = '#706858';
    hemiIntensity = 0.86 + noonFactor * 0.1;
    rimHex = '#bae0ff';
    rimIntensity = 0.54;
    envIntensity = 0.88;
    exposure = 1.07;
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
    sunIntensity = Math.max(0.38, 1.72 - t * 1.32);
    hemiSkyHex = t < 0.55 ? '#f5cba7' : '#536896';
    hemiGroundHex = '#4a403a';
    hemiIntensity = 0.76 - t * 0.34;
    rimHex = t < 0.5 ? '#ffd2a6' : '#7ea8e8';
    rimIntensity = 0.52 - t * 0.2;
    envIntensity = 0.78 - t * 0.5;
    exposure = 1.05 - t * 0.08;
    concourseLightIntensity = 0.4 + t * 2.8;
  } else {
    // Clear Tropical Night (Malam — crisp moonlight + glowing warm station concourse)
    nightFactor = 1;
    skyTopHex = '#091326';
    skyHorizonHex = '#182847';
    fogHex = '#152440';
    sunHex = '#9ec5fe';
    sunIntensity = 0.48;
    hemiSkyHex = '#38568a';
    hemiGroundHex = '#232836';
    hemiIntensity = 0.44;
    rimHex = '#6d9eeb';
    rimIntensity = 0.34;
    envIntensity = 0.3;
    exposure = 0.98;
    concourseLightIntensity = 3.2;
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
