import * as THREE from 'three';
import type { ResolvedGraphicsTier } from './graphicsProfile';

/**
 * Unified custom GLSL shader & lightweight post-processing library for Sepur Simulator 3D
 * (Stations, Depo Lokomotif, and Balai Yasa):
 * - Procedural Atmospheric Sky Dome (Rayleigh/Mie sun halo + FBM moving tropical clouds + night stars)
 * - Soft-Edge Volumetric Light Cone Shader (locomotive headlights, workshop light shafts, floodlights)
 * - Fresnel Architectural Glass Shader (sky reflection + night interior glow + optional rain streaks)
 * - Anisotropic Steel Rail Sheen Shader (running-band specular glint along 1067 mm Vignoles rail head)
 * - Workshop Welding-Arc & Bay Glow Shader (animated electric blue-white flicker in active bays)
 * - Adaptive Single-Pass GLSL Post-Processor (selective bright-pass bloom + golden/night grade + vignette)
 */

export interface AtmosphericSkyShaderHandle {
  material: THREE.ShaderMaterial;
  update: (params: {
    elapsedSec: number;
    sunDir: THREE.Vector3;
    topColor: THREE.Color;
    horizonColor: THREE.Color;
    groundColor: THREE.Color;
    nightFactor: number;
    sunsetFactor: number;
    cloudCoverage?: number;
  }) => void;
}

export function createAtmosphericSkyShaderMaterial(
  cloudOctaves: 2 | 3 = 3
): AtmosphericSkyShaderHandle {
  const octavesInt = cloudOctaves === 2 ? 2 : 3;
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
    uTopColor: { value: new THREE.Color('#4a95d9') },
    uHorizonColor: { value: new THREE.Color('#cfe6f7') },
    uGroundColor: { value: new THREE.Color('#8fa3b4') },
    uNightFactor: { value: 0 },
    uSunsetFactor: { value: 0 },
    uCloudCoverage: { value: 0.48 },
  };

  const vertexShader = /* glsl */ `
    varying vec3 vWorldDir;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldDir = normalize(position);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const fragmentShader = /* glsl */ `
    precision mediump float;
    uniform float uTime;
    uniform vec3 uSunDir;
    uniform vec3 uTopColor;
    uniform vec3 uHorizonColor;
    uniform vec3 uGroundColor;
    uniform float uNightFactor;
    uniform float uSunsetFactor;
    uniform float uCloudCoverage;
    varying vec3 vWorldDir;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float noise2(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      float a = hash21(i);
      float b = hash21(i + vec2(1.0, 0.0));
      float c = hash21(i + vec2(0.0, 1.0));
      float d = hash21(i + vec2(1.0, 1.0));
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }

    float fbm(vec2 p) {
      float sum = 0.0;
      float amp = 0.55;
      for (int i = 0; i < ${octavesInt}; i++) {
        sum += amp * noise2(p);
        p = p * 2.04 + vec2(17.1, 31.7);
        amp *= 0.48;
      }
      return sum;
    }

    void main() {
      vec3 dir = normalize(vWorldDir);
      float h = dir.y;
      vec3 sunDir = normalize(uSunDir);

      // Base sky & ground hemisphere gradient
      vec3 col;
      if (h >= 0.0) {
        col = mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.54));
      } else {
        col = mix(uHorizonColor, uGroundColor, pow(clamp(-h, 0.0, 1.0), 0.72));
      }

      // Rayleigh/Mie solar disc + golden-hour atmospheric scatter glow
      float sunDot = max(dot(dir, sunDir), 0.0);
      float dayVis = clamp(1.0 - uNightFactor * 1.15, 0.0, 1.0);
      vec3 sunTint = mix(vec3(1.0, 0.97, 0.88), vec3(1.0, 0.58, 0.24), uSunsetFactor);
      float sunHalo = pow(sunDot, 10.0) * (0.24 + uSunsetFactor * 0.42) * dayVis;
      float sunDisc = smoothstep(0.9982, 0.9994, sunDot) * 1.35 * dayVis;
      col += sunTint * (sunHalo + sunDisc);

      // Horizon atmospheric haze band
      float horizonBand = exp(-abs(h) * 8.5) * (0.14 + uSunsetFactor * 0.24) * (1.0 - uNightFactor * 0.6);
      col += mix(uHorizonColor, vec3(1.0, 0.66, 0.34), uSunsetFactor) * horizonBand;

      // Drifting tropical Javanese cumulus cloud layer projected onto sky plane
      if (h > 0.03) {
        vec2 cloudUv = dir.xz / (h + 0.16) * 0.85;
        cloudUv += vec2(uTime * 0.0085, uTime * 0.0032);
        float cVal = fbm(cloudUv);
        float cMask = smoothstep(1.0 - uCloudCoverage, 0.92, cVal);
        float horizonFade = smoothstep(0.03, 0.22, h);
        float cloudAlpha = cMask * horizonFade * (0.62 - uNightFactor * 0.34);

        vec3 cloudLit = mix(vec3(0.98, 0.99, 1.0), vec3(1.0, 0.72, 0.45), uSunsetFactor);
        cloudLit = mix(cloudLit, vec3(0.18, 0.24, 0.36), uNightFactor);
        // Silver-lining sunlight scatter near the sun
        cloudLit += sunTint * pow(sunDot, 6.0) * 0.32 * dayVis;
        col = mix(col, cloudLit, clamp(cloudAlpha, 0.0, 0.78));
      }

      // Subtle procedural starfield above horizon at night
      if (uNightFactor > 0.22 && h > 0.12) {
        vec2 starUv = floor(dir.xz / (h + 0.35) * 190.0);
        float starSeed = hash21(starUv);
        if (starSeed > 0.9955) {
          float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + starSeed * 628.0);
          float starIntensity = smoothstep(0.22, 0.75, uNightFactor) * smoothstep(0.12, 0.4, h) * twinkle;
          col += vec3(0.86, 0.92, 1.0) * starIntensity * 0.85;
        }
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  material.name = 'glsl:atmospheric-sky';

  return {
    material,
    update: (params) => {
      uniforms.uTime.value = params.elapsedSec;
      uniforms.uSunDir.value.copy(params.sunDir).normalize();
      uniforms.uTopColor.value.copy(params.topColor);
      uniforms.uHorizonColor.value.copy(params.horizonColor);
      uniforms.uGroundColor.value.copy(params.groundColor);
      uniforms.uNightFactor.value = params.nightFactor;
      uniforms.uSunsetFactor.value = params.sunsetFactor;
      if (params.cloudCoverage !== undefined) {
        uniforms.uCloudCoverage.value = params.cloudCoverage;
      }
    },
  };
}

/**
 * Soft-edge Fresnel volumetric light cone GLSL shader for locomotive headlights,
 * station floodlight towers, and Depo / Balai Yasa skylight shafts.
 */
export function createVolumetricBeamShaderMaterial(
  colorHex = '#fef08a',
  initialOpacity = 0.18
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: initialOpacity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        // Longitudinal fade: brightest near lamp source (uv.y = 1), fades cleanly to 0 at far end (uv.y = 0)
        float lengthFade = pow(clamp(vUv.y, 0.0, 1.0), 1.55);
        // Grazing-angle Fresnel falloff so cone silhouette edges look feathery and volumetric
        float edgeSoft = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.35);
        // Subtle atmospheric dust shimmer
        float shimmer = 0.94 + 0.06 * sin(vUv.y * 14.0 - uTime * 1.4);
        float alpha = lengthFade * edgeSoft * uOpacity * shimmer;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  mat.name = 'glsl:volumetric-beam';
  return mat;
}

/**
 * Architectural reflective Fresnel glass GLSL shader with night interior warm glow
 * and subtle animated tropical rain-streak glint when uRainIntensity > 0.
 */
export function createArchitecturalGlassShaderMaterial(options?: {
  baseTint?: string;
  interiorGlow?: string;
  opacity?: number;
  rainIntensity?: number;
}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBaseTint: { value: new THREE.Color(options?.baseTint ?? '#1e4266') },
      uSkyColor: { value: new THREE.Color('#bae6fd') },
      uInteriorGlow: { value: new THREE.Color(options?.interiorGlow ?? '#fde68a') },
      uNightFactor: { value: 0 },
      uOpacity: { value: options?.opacity ?? 0.56 },
      uRainIntensity: { value: options?.rainIntensity ?? 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      uniform float uTime;
      uniform vec3 uBaseTint;
      uniform vec3 uSkyColor;
      uniform vec3 uInteriorGlow;
      uniform float uNightFactor;
      uniform float uOpacity;
      uniform float uRainIntensity;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      float hash1(float n) {
        return fract(sin(n) * 43758.5453);
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.4);

        // Sky reflection tint + subtle architectural mullion band sheen
        vec3 reflCol = mix(uSkyColor, vec3(0.14, 0.22, 0.36), uNightFactor * 0.78);
        vec3 col = mix(uBaseTint, reflCol, 0.28 + fresnel * 0.62);

        // Warm interior station/hall light glow at dusk & night
        float verticalGrad = smoothstep(0.05, 0.75, 1.0 - vUv.y);
        col += uInteriorGlow * uNightFactor * (0.34 + 0.26 * verticalGrad);

        // Optional animated rain streaks along glass panes
        if (uRainIntensity > 0.01) {
          float colId = floor(vUv.x * 28.0);
          float speed = 0.55 + hash1(colId) * 0.75;
          float drop = fract(vUv.y * 5.0 + uTime * speed + hash1(colId * 3.1));
          float streak = smoothstep(0.86, 0.98, drop) * smoothstep(0.45, 0.0, abs(fract(vUv.x * 28.0) - 0.5));
          col += vec3(0.75, 0.88, 1.0) * streak * uRainIntensity * 0.45;
        }

        float alpha = clamp(uOpacity + fresnel * 0.28 + uNightFactor * 0.14, 0.25, 0.94);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  mat.name = 'glsl:architectural-glass';
  return mat;
}

/**
 * Anisotropic polished steel rail-head GLSL shader:
 * renders an authentic longitudinal metallic running-band glint along the 1067 mm Vignoles rail top.
 */
export function createAnisotropicRailShaderMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
      uBaseColor: { value: new THREE.Color('#9ea9b7') },
      uSheenColor: { value: new THREE.Color('#f8fafc') },
      uNightFactor: { value: 0 },
      uSunsetFactor: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      uniform vec3 uSunDir;
      uniform vec3 uBaseColor;
      uniform vec3 uSheenColor;
      uniform float uNightFactor;
      uniform float uSunsetFactor;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 H = normalize(L + V);

        // Rail tangent runs primarily along world Z -> Kajiya-Kay-style anisotropic running-band specular
        vec3 T = vec3(0.0, 0.0, 1.0);
        float tDotH = dot(T, H);
        float sinTH = sqrt(max(0.0, 1.0 - tDotH * tDotH));
        float anisoSpec = pow(sinTH, 26.0) * max(dot(N, L), 0.15);

        // Micro-brushed rail wear modulation along rail length
        float wearBand = 0.88 + 0.12 * sin(vWorldPos.z * 0.45);
        float ndotl = max(dot(N, L), 0.0);

        vec3 dayBase = uBaseColor * (0.48 + 0.62 * ndotl) * wearBand;
        vec3 nightBase = uBaseColor * 0.24 + vec3(0.06, 0.09, 0.14);
        vec3 col = mix(dayBase, nightBase, uNightFactor);

        vec3 specTint = mix(uSheenColor, vec3(1.0, 0.74, 0.46), uSunsetFactor);
        specTint = mix(specTint, vec3(0.72, 0.86, 1.0), uNightFactor * 0.7);
        col += specTint * anisoSpec * (0.85 - uNightFactor * 0.42);

        // Subtle overhead yard-lamp reflection glint on rail tops at night
        float lampGlint = pow(max(dot(N, V), 0.0), 10.0) * (0.5 + 0.5 * sin(vWorldPos.z * 0.35));
        col += vec3(0.95, 0.88, 0.68) * lampGlint * uNightFactor * 0.36;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  mat.name = 'glsl:anisotropic-rail';
  return mat;
}

/**
 * Animated electric blue-white welding arc GLSL shader for active Depo & Balai Yasa overhaul bays.
 */
export function createWeldingArcShaderMaterial(phaseOffset = 0): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: phaseOffset },
      uIntensity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      uniform float uTime;
      uniform float uPhase;
      uniform float uIntensity;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        float t = uTime + uPhase;
        // Intermittent realistic MIG/TIG welding burst cadence
        float burst = smoothstep(0.25, 0.65, sin(t * 1.15) * 0.5 + 0.5);
        float flicker = 0.45 + 0.55 * abs(sin(t * 29.0) * cos(t * 47.0));
        float power = burst * flicker * uIntensity;

        float core = exp(-r * r * 14.0);
        float halo = exp(-r * r * 3.2) * 0.65;
        vec3 col = mix(vec3(0.32, 0.72, 1.0), vec3(0.96, 0.99, 1.0), core);
        float alpha = clamp((core + halo) * power, 0.0, 1.0);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col * (1.2 + core * 0.8), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  mat.name = 'glsl:welding-arc';
  return mat;
}

/**
 * Lightweight single-pass GLSL post-processor:
 * Renders the 3D scene into a WebGLRenderTarget and applies a single fullscreen fragment shader
 * performing selective bright-pass bloom (for signals, headlights, PIDS & welding arcs),
 * atmospheric golden-hour/night color grading, and subtle cinematic vignette.
 */
export interface PostProcessComposerHandle {
  render: (
    scene: THREE.Scene,
    camera: THREE.Camera,
    params: { nightFactor: number; sunsetFactor: number }
  ) => void;
  setSize: (width: number, height: number, pixelRatio: number) => void;
  dispose: () => void;
}

export function createPostProcessComposer(
  renderer: THREE.WebGLRenderer,
  width: number,
  height: number,
  pixelRatio: number,
  tier: ResolvedGraphicsTier
): PostProcessComposerHandle | null {
  if (tier === 'low') return null;

  const rtW = Math.max(1, Math.floor(width * pixelRatio));
  const rtH = Math.max(1, Math.floor(height * pixelRatio));

  let renderTarget: THREE.WebGLRenderTarget;
  try {
    renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      samples: tier === 'ultra' ? 4 : 2,
    });
  } catch {
    renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
    });
  }

  const bloomStrength = tier === 'ultra' ? 0.34 : 0.24;
  const uniforms = {
    tDiffuse: { value: renderTarget.texture },
    uTexelSize: { value: new THREE.Vector2(1 / rtW, 1 / rtH) },
    uNightFactor: { value: 0 },
    uSunsetFactor: { value: 0 },
    uBloomStrength: { value: bloomStrength },
  };

  const postMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      uniform sampler2D tDiffuse;
      uniform vec2 uTexelSize;
      uniform float uNightFactor;
      uniform float uSunsetFactor;
      uniform float uBloomStrength;
      varying vec2 vUv;

      vec3 extractBright(vec3 c) {
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float knee = smoothstep(0.72, 1.05, lum);
        return c * knee;
      }

      void main() {
        vec4 baseSample = texture2D(tDiffuse, vUv);
        vec3 col = baseSample.rgb;

        // 8-tap radial selective bright-pass bloom (highlights signals, headlights, PIDS & welding sparks)
        vec2 o1 = uTexelSize * 2.2;
        vec2 o2 = uTexelSize * 4.5;
        vec3 glow = vec3(0.0);
        glow += extractBright(texture2D(tDiffuse, vUv + vec2( o1.x,  0.0)).rgb);
        glow += extractBright(texture2D(tDiffuse, vUv + vec2(-o1.x,  0.0)).rgb);
        glow += extractBright(texture2D(tDiffuse, vUv + vec2( 0.0,  o1.y)).rgb);
        glow += extractBright(texture2D(tDiffuse, vUv + vec2( 0.0, -o1.y)).rgb);
        glow += extractBright(texture2D(tDiffuse, vUv + vec2( o2.x,  o2.y)).rgb) * 0.7;
        glow += extractBright(texture2D(tDiffuse, vUv + vec2(-o2.x,  o2.y)).rgb) * 0.7;
        glow += extractBright(texture2D(tDiffuse, vUv + vec2( o2.x, -o2.y)).rgb) * 0.7;
        glow += extractBright(texture2D(tDiffuse, vUv + vec2(-o2.x, -o2.y)).rgb) * 0.7;
        glow /= 6.8;

        float dynamicBloom = uBloomStrength * (1.0 + uNightFactor * 0.55 + uSunsetFactor * 0.25);
        col += glow * dynamicBloom;

        // Subtle atmospheric color grading (golden sunset warmth / cool midnight contrast)
        vec3 sunsetGrade = vec3(1.04, 0.99, 0.93);
        vec3 nightGrade = vec3(0.93, 0.97, 1.06);
        col *= mix(vec3(1.0), sunsetGrade, uSunsetFactor * 0.65);
        col *= mix(vec3(1.0), nightGrade, uNightFactor * 0.55);

        // Subtle cinematic vignette keeping HUD corners crisp
        vec2 centered = vUv * 2.0 - 1.0;
        float vig = 1.0 - dot(centered, centered) * (0.11 + uNightFactor * 0.07);
        col *= clamp(vig, 0.76, 1.0);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadMesh = new THREE.Mesh(quadGeo, postMat);
  const postScene = new THREE.Scene();
  postScene.add(quadMesh);
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  return {
    render: (scene, camera, params) => {
      uniforms.uNightFactor.value = params.nightFactor;
      uniforms.uSunsetFactor.value = params.sunsetFactor;
      renderer.setRenderTarget(renderTarget);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCamera);
    },
    setSize: (w, h, pr) => {
      const nextW = Math.max(1, Math.floor(w * pr));
      const nextH = Math.max(1, Math.floor(h * pr));
      renderTarget.setSize(nextW, nextH);
      uniforms.uTexelSize.value.set(1 / nextW, 1 / nextH);
    },
    dispose: () => {
      renderTarget.dispose();
      quadGeo.dispose();
      postMat.dispose();
    },
  };
}

/**
 * Collects all custom GLSL ShaderMaterials under `root` once and returns an O(K) per-frame
 * updater for uTime, uSunDir, uNightFactor, and uSunsetFactor uniforms.
 */
export function createSceneShaderUpdater(root: THREE.Object3D): (params: {
  elapsedSec: number;
  sunDir: THREE.Vector3;
  nightFactor: number;
  sunsetFactor: number;
}) => void {
  const mats = new Set<THREE.ShaderMaterial>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    const mat = mesh.material;
    if (!mat) return;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (m instanceof THREE.ShaderMaterial) mats.add(m);
      }
    } else if (mat instanceof THREE.ShaderMaterial) {
      mats.add(mat);
    }
  });
  const list = Array.from(mats);
  return ({ elapsedSec, sunDir, nightFactor, sunsetFactor }) => {
    for (let i = 0; i < list.length; i++) {
      const u = list[i].uniforms;
      if (!u) continue;
      if (u.uTime) u.uTime.value = elapsedSec;
      if (u.uSunDir?.value instanceof THREE.Vector3) {
        u.uSunDir.value.copy(sunDir).normalize();
      }
      if (u.uNightFactor) u.uNightFactor.value = nightFactor;
      if (u.uSunsetFactor) u.uSunsetFactor.value = sunsetFactor;
    }
  };
}
