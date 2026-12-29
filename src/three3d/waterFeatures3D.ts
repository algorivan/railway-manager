import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { AssetRegistry3D } from './assetRegistry';
import { createTropicalWaterShaderMaterial } from './shaders3D';

/**
 * Tropical Water, Chromatic Voronoi Water Caustics, Real-Time Half-Res Planar Reflections,
 * Wet Platform Rain-Puddle Sheen, and GPU-Animated Tropical Rain Streaks for Indonesia Railway Manager 3D.
 */

export interface WaterAndReflectionHandle {
  disposables: Array<{ dispose: () => void }>;
}

function buildTropicalWaterReflectorShader(options: {
  shallowColor: string;
  deepColor: string;
  shoreEdgeUvX: number;
  enableCaustics: boolean;
  reflectStrength: number;
}) {
  return {
    name: 'TropicalWaterReflectorShader',
    uniforms: {
      color: { value: null },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
      uSunColor: { value: new THREE.Color('#fff5e0') },
      uSkyColor: { value: new THREE.Color('#84c5f4') },
      uShallowColor: { value: new THREE.Color(options.shallowColor) },
      uDeepColor: { value: new THREE.Color(options.deepColor) },
      uNightFactor: { value: 0 },
      uSunsetFactor: { value: 0 },
      uFogColor: { value: new THREE.Color('#d5e6f2') },
      uFogDensity: { value: 0.0024 },
      uCausticsEnabled: { value: options.enableCaustics ? 1.0 : 0.0 },
      uReflectStrength: { value: options.reflectStrength },
      uShoreUvEdge: { value: options.shoreEdgeUvX },
    },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix;
      varying vec4 vReflectUv;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        vReflectUv = textureMatrix * vec4(position, 1.0);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform float uNightFactor;
      uniform float uSunsetFactor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uCausticsEnabled;
      uniform float uReflectStrength;
      uniform float uShoreUvEdge;
      varying vec4 vReflectUv;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      vec2 hash22(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }

      float voronoiCaustic(vec2 p, float t) {
        vec2 n = floor(p);
        vec2 f = fract(p);
        float md1 = 8.0;
        float md2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = hash22(n + g);
            o = 0.5 + 0.44 * sin(t * 1.15 + 6.2831 * o);
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < md1) {
              md2 = md1;
              md1 = d;
            } else if (d < md2) {
              md2 = d;
            }
          }
        }
        float edge = sqrt(md2) - sqrt(md1);
        return pow(clamp(1.0 - edge * 2.2, 0.0, 1.0), 3.4);
      }

      float waveH(vec2 p, float t) {
        float h = 0.0;
        h += sin(p.x * 0.40 + p.y * 0.24 + t * 1.65) * 0.34;
        h += sin(p.x * -0.29 + p.y * 0.52 + t * 1.30) * 0.26;
        h += sin(p.x * 0.92 - p.y * 0.84 - t * 2.10) * 0.14;
        h += cos(p.x * 1.70 + p.y * 1.40 + t * 2.70) * 0.07;
        return h;
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        float eps = 0.22;
        float h0 = waveH(wp, uTime);
        float hx = waveH(wp + vec2(eps, 0.0), uTime);
        float hz = waveH(wp + vec2(0.0, eps), uTime);
        vec3 N = normalize(vec3((h0 - hx) * 0.65, 1.0, (h0 - hz) * 0.65));

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 4.2);

        // Beer-Lambert shallow-to-deep Java Sea absorption
        float depthT = smoothstep(0.0, 0.32, vUv.x);
        vec3 dayWater = mix(uShallowColor, uDeepColor, depthT);
        vec3 waterCol = mix(dayWater, dayWater * vec3(0.18, 0.24, 0.38), uNightFactor);

        // Dual-octave RGB chromatic water caustics shimmering across shallow quay seabed!
        if (uCausticsEnabled > 0.5) {
          float shallowVis = (1.0 - smoothstep(0.0, 0.65, vUv.x)) * (1.0 - uNightFactor * 0.72);
          vec2 cUv = wp * 0.22 + N.xz * 0.35;
          float cR = voronoiCaustic(cUv + vec2(0.04, 0.0), uTime) * 0.68 + voronoiCaustic(cUv * 1.85 - vec2(uTime * 0.11), uTime * 1.2) * 0.48;
          float cG = voronoiCaustic(cUv, uTime) * 0.68 + voronoiCaustic(cUv * 1.85 - vec2(uTime * 0.11) + vec2(0.02, -0.02), uTime * 1.2) * 0.48;
          float cB = voronoiCaustic(cUv - vec2(0.04, 0.02), uTime) * 0.68 + voronoiCaustic(cUv * 1.85 - vec2(uTime * 0.11) - vec2(0.03, 0.02), uTime * 1.2) * 0.48;
          vec3 causticRgb = vec3(cR, cG, cB) * mix(vec3(0.76, 1.0, 1.0), vec3(1.0, 0.86, 0.62), uSunsetFactor);
          waterCol += causticRgb * shallowVis * 0.96;
        }

        // Real-time planar reflection distorted smoothly by animated wave normals!
        vec4 projUv = vReflectUv;
        projUv.xy += N.xz * (0.042 * projUv.w);
        vec2 rUv = clamp(projUv.xy / max(0.0001, projUv.w), 0.002, 0.998);
        vec3 planarSample = texture2D(tDiffuse, rUv).rgb;

        vec3 skyFallback = mix(uSkyColor, vec3(1.0, 0.64, 0.34), uSunsetFactor * 0.72);
        skyFallback = mix(skyFallback, vec3(0.08, 0.14, 0.28), uNightFactor * 0.88);
        vec3 reflCol = mix(skyFallback, planarSample, uReflectStrength);

        vec3 col = mix(waterCol, reflCol, clamp(fresnel * 0.52 + 0.10, 0.10, 0.62));

        // HDR solar/lunar sparkle across wave crests
        vec3 H = normalize(L + V);
        float specTight = pow(max(dot(N, H), 0.0), 175.0) * 2.2;
        float specBroad = pow(max(dot(N, H), 0.0), 26.0) * 0.24;
        vec3 specCol = mix(uSunColor, vec3(1.0, 0.64, 0.28), uSunsetFactor);
        specCol = mix(specCol, vec3(0.68, 0.84, 1.05), uNightFactor * 0.85);
        col += specCol * (specTight + specBroad) * (1.0 - uNightFactor * 0.55);

        // Animated shoreline white foam band
        float foamBand = 1.0 - smoothstep(0.0, max(0.022, uShoreUvEdge), vUv.x);
        float foamWave = smoothstep(0.24, 0.76, sin(wp.y * 0.35 + uTime * 2.1 + h0 * 2.4) * 0.5 + 0.5);
        float foam = foamBand * (0.5 + 0.5 * foamWave);
        vec3 foamTint = mix(vec3(0.95, 0.99, 1.0), vec3(0.24, 0.32, 0.46), uNightFactor);
        col = mix(col, foamTint, clamp(foam * 0.82, 0.0, 0.88));

        // Exponential distance fog integration into horizon (gentle factor keeps near-shore caustics vivid!)
        float dist = length(cameraPosition - vWorldPos);
        float fogF = (1.0 - exp(-uFogDensity * uFogDensity * dist * dist)) * 0.64;
        col = mix(col, uFogColor, clamp(fogF, 0.0, 0.88));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  };
}

function buildWetFloorReflectorShader(baseOpacity: number) {
  return {
    name: 'WetFloorPlanarReflectorShader',
    uniforms: {
      color: { value: null },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      uTime: { value: 0 },
      uWetness: { value: 0 },
      uBaseGloss: { value: baseOpacity },
    },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix;
      varying vec4 vReflectUv;
      varying vec3 vWorldPos;
      void main() {
        vReflectUv = textureMatrix * vec4(position, 1.0);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform float uWetness;
      uniform float uBaseGloss;
      varying vec4 vReflectUv;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        float effectiveWet = clamp(uBaseGloss + uWetness * 0.56, 0.0, 0.68);
        if (effectiveWet < 0.02) discard;

        // Organic rain-puddle mask + subtle animated raindrop concentric ripple distortion
        float pNoise = noise2(vWorldPos.xz * 0.16) * 0.65 + noise2(vWorldPos.xz * 0.45) * 0.35;
        float puddle = mix(1.0, smoothstep(0.28, 0.76, pNoise), clamp(uWetness * 1.15, 0.0, 1.0));
        float ripple = sin(vWorldPos.x * 7.5 + uTime * 9.0) * cos(vWorldPos.z * 7.5 - uTime * 8.2) * 0.004 * uWetness;

        vec4 projUv = vReflectUv;
        projUv.xy += vec2(ripple, ripple * 0.8) * projUv.w;
        vec2 rUv = clamp(projUv.xy / max(0.0001, projUv.w), 0.002, 0.998);
        vec3 refl = texture2D(tDiffuse, rUv).rgb;

        // Fresnel grazing boost so reflections are strongest at shallow platform camera angles
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = 0.25 + 0.75 * pow(1.0 - clamp(abs(V.y), 0.0, 1.0), 2.4);
        float alpha = clamp(effectiveWet * puddle * fresnel, 0.0, 0.62);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(refl, alpha);
      }
    `,
  };
}

/**
 * Mounts an authentic Indonesian Coastal Quay + Java Sea Animated Water plane with
 * Dual-Octave Voronoi RGB Water Caustics and Half-Res Real-Time Planar Reflection!
 */
export function addCoastalJavaSeaWithCaustics(
  root: THREE.Group,
  registry: AssetRegistry3D,
  options: {
    shoreStartX: number;
    enablePlanarReflection: boolean;
    enableWaterCaustics: boolean;
  }
): WaterAndReflectionHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const { shoreStartX, enablePlanarReflection, enableWaterCaustics } = options;
  const seaWidth = 240;
  const seaLen = 580;
  const seaCenterX = shoreStartX + seaWidth / 2;

  // Concrete port quay embankment wall separating port apron & Java Sea
  const quayMat = registry.getStdMaterial('water:quay-concrete', {
    color: '#94a3b8',
    roughness: 0.86,
    metalness: 0.06,
  });
  const quayWall = new THREE.Mesh(registry.getBox(2.8, 1.4, seaLen), quayMat);
  quayWall.position.set(shoreStartX - 1.2, 0.25, 0);
  quayWall.receiveShadow = true;
  root.add(quayWall);

  // Subtle submerged sandy seabed directly underneath the coastal shallows
  const seabedMat = registry.getStdMaterial('water:seabed-sand', {
    color: '#9c8c6b',
    roughness: 0.95,
    metalness: 0.0,
  });
  const seabedGeo = registry.getGeometry('water:seabed', () => {
    const g = new THREE.PlaneGeometry(seaWidth, seaLen);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const seabed = new THREE.Mesh(seabedGeo, seabedMat);
  seabed.position.set(seaCenterX, -1.1, 0);
  root.add(seabed);

  // Water surface geometry (uv.x = 0 at shoreStartX quay wall -> uv.x = 1 deep Java Sea!)
  const waterGeo = new THREE.PlaneGeometry(seaWidth, seaLen, enablePlanarReflection ? 1 : 28, enablePlanarReflection ? 1 : 36);
  disposables.push(waterGeo);

  const canReflect = enablePlanarReflection && typeof window !== 'undefined';
  if (canReflect) {
    try {
      const reflector = new Reflector(waterGeo, {
        clipBias: 0.004,
        textureWidth: 384,
        textureHeight: 384,
        shader: buildTropicalWaterReflectorShader({
          shallowColor: '#199ba4',
          deepColor: '#073c63',
          shoreEdgeUvX: 0.065,
          enableCaustics: enableWaterCaustics,
          reflectStrength: 0.64,
        }),
      });
      reflector.name = 'water:java-sea-reflector';
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.set(seaCenterX, 0.16, 0);
      root.add(reflector);
      disposables.push(reflector);
      return { disposables };
    } catch {
      // Fall back cleanly to non-reflector tropical water shader
    }
  }

  // Fallback for Low tier or headless tests: pure GLSL wave + caustics + sky Fresnel water
  const waterMat = createTropicalWaterShaderMaterial({
    shallowColor: '#199ba4',
    deepColor: '#073c63',
    shoreEdgeUvX: 0.065,
    enableCaustics: enableWaterCaustics,
  });
  const seaMesh = new THREE.Mesh(waterGeo, waterMat);
  seaMesh.name = 'water:java-sea-shader';
  seaMesh.rotation.x = -Math.PI / 2;
  seaMesh.position.set(seaCenterX, 0.16, 0);
  root.add(seaMesh);
  disposables.push(waterMat);
  return { disposables };
}

/**
 * Mounts an Indonesian Valley Irrigation Canal (`saluran irigasi sawah`) beside valley stations
 * with animated ripples, chromatic water caustics, and optional planar reflection!
 */
export function addValleyIrrigationCanal(
  root: THREE.Group,
  registry: AssetRegistry3D,
  options: {
    canalCenterX: number;
    enablePlanarReflection: boolean;
    enableWaterCaustics: boolean;
  }
): WaterAndReflectionHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const { canalCenterX, enablePlanarReflection, enableWaterCaustics } = options;
  const canalW = 9.5;
  const canalLen = 420;

  const bankMat = registry.getStdMaterial('water:canal-stone', {
    color: '#78716c',
    roughness: 0.9,
  });
  for (const side of [-1, 1]) {
    const bank = new THREE.Mesh(registry.getBox(1.1, 0.55, canalLen), bankMat);
    bank.position.set(canalCenterX + side * (canalW / 2 + 0.5), 0.15, 0);
    root.add(bank);
  }

  const canalGeo = new THREE.PlaneGeometry(canalW, canalLen, 4, 20);
  disposables.push(canalGeo);
  const canReflect = enablePlanarReflection && typeof window !== 'undefined';
  if (canReflect) {
    try {
      const reflector = new Reflector(canalGeo, {
        clipBias: 0.003,
        textureWidth: 256,
        textureHeight: 512,
        shader: buildTropicalWaterReflectorShader({
          shallowColor: '#2a9d8f',
          deepColor: '#185f63',
          shoreEdgeUvX: 0.14,
          enableCaustics: enableWaterCaustics,
          reflectStrength: 0.58,
        }),
      });
      reflector.name = 'water:valley-canal-reflector';
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.set(canalCenterX, 0.12, 0);
      root.add(reflector);
      disposables.push(reflector);
      return { disposables };
    } catch {
      // Fallback below
    }
  }

  const waterMat = createTropicalWaterShaderMaterial({
    shallowColor: '#2a9d8f',
    deepColor: '#185f63',
    shoreEdgeUvX: 0.14,
    enableCaustics: enableWaterCaustics,
  });
  const mesh = new THREE.Mesh(canalGeo, waterMat);
  mesh.name = 'water:valley-canal-shader';
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(canalCenterX, 0.12, 0);
  root.add(mesh);
  disposables.push(waterMat);
  return { disposables };
}

/**
 * Mounts a single shared half-res Planar Reflection Overlay across station platforms
 * (renders subtle polished terrazzo reflection on hero stations like Gambir, and vivid
 * wet-puddle reflections of trains, overhead LED strips & PIDS during Tropical Rain!).
 */
export function addWetPlatformPlanarOverlay(
  root: THREE.Group,
  options: {
    centerX?: number;
    width?: number;
    length?: number;
    strips?: Array<{ centerX: number; width: number; length: number; centerZ?: number }>;
    surfaceY: number;
    enablePlanarReflection: boolean;
    basePolishedGloss?: number;
  }
): WaterAndReflectionHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  if (!options.enablePlanarReflection || typeof window === 'undefined') {
    return { disposables };
  }
  const strips =
    options.strips && options.strips.length > 0
      ? options.strips
      : options.centerX !== undefined && options.width !== undefined && options.length !== undefined
        ? [{ centerX: options.centerX, width: options.width, length: options.length, centerZ: 0 }]
        : [];
  if (strips.length === 0) return { disposables };

  try {
    // Build ONE merged XY plane geometry across all requested platform decks (rotated -PI/2 around X -> XZ)
    // so multiple platforms share a SINGLE Reflector offscreen render pass (never overlapping tracks!).
    const positions = new Float32Array(strips.length * 4 * 3);
    const normals = new Float32Array(strips.length * 4 * 3);
    const uvs = new Float32Array(strips.length * 4 * 2);
    const indices: number[] = [];

    for (let i = 0; i < strips.length; i++) {
      const s = strips[i];
      const hw = s.width * 0.5;
      const hl = s.length * 0.5;
      const y = -(s.centerZ ?? 0);
      const vBase = i * 4;
      const pBase = vBase * 3;
      const uBase = vBase * 2;
      // Local XY plane; after rotation.x = -PI/2, local +Y becomes world -Z and local +Z becomes world +Y
      const coords = [
        [s.centerX - hw, y - hl],
        [s.centerX + hw, y - hl],
        [s.centerX + hw, y + hl],
        [s.centerX - hw, y + hl],
      ];
      const tcs = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ];
      for (let k = 0; k < 4; k++) {
        positions[pBase + k * 3] = coords[k][0];
        positions[pBase + k * 3 + 1] = coords[k][1];
        positions[pBase + k * 3 + 2] = 0;
        normals[pBase + k * 3] = 0;
        normals[pBase + k * 3 + 1] = 0;
        normals[pBase + k * 3 + 2] = 1;
        uvs[uBase + k * 2] = tcs[k][0];
        uvs[uBase + k * 2 + 1] = tcs[k][1];
      }
      indices.push(vBase, vBase + 1, vBase + 2, vBase, vBase + 2, vBase + 3);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    disposables.push(geo);

    const baseGloss = options.basePolishedGloss ?? 0.0;
    const reflector = new Reflector(geo, {
      clipBias: 0.003,
      textureWidth: 384,
      textureHeight: 384,
      shader: buildWetFloorReflectorShader(baseGloss),
    });
    const mat = reflector.material as THREE.ShaderMaterial;
    mat.transparent = true;
    mat.depthWrite = false;
    reflector.name = 'water:platform-planar-reflector';
    reflector.userData.__wetFloorBaseGloss = baseGloss;
    reflector.visible = baseGloss > 0.02;
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.set(0, options.surfaceY + 0.012, 0);
    reflector.renderOrder = 3;
    root.add(reflector);
    disposables.push(reflector);
  } catch {
    // Graceful no-op on constrained WebGL contexts
  }
  return { disposables };
}

/**
 * Single-draw-call GPU-animated Tropical Rain Streak particle volume (active when uWetness > 0.05).
 */
export function addTropicalRainParticles(
  root: THREE.Group,
  options: {
    centerY: number;
    count?: number;
  }
): WaterAndReflectionHandle {
  const count = options.count ?? 900;
  const positions = new Float32Array(count * 2 * 3);
  const seeds = new Float32Array(count * 2);

  let s = 42071;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    const x = (rand() - 0.5) * 140;
    const y = rand() * 34;
    const z = (rand() - 0.5) * 180;
    const seedVal = rand();
    const len = 1.15 + rand() * 0.75;
    const base = i * 6;
    // Top vertex of raindrop streak
    positions[base] = x;
    positions[base + 1] = y;
    positions[base + 2] = z;
    // Bottom vertex (slightly slanted by tropical breeze)
    positions[base + 3] = x + 0.14;
    positions[base + 4] = y - len;
    positions[base + 5] = z + 0.08;
    seeds[i * 2] = seedVal;
    seeds[i * 2 + 1] = seedVal;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWetness: { value: 0 },
      uBaseY: { value: options.centerY },
      uNightFactor: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      uniform float uBaseY;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float fallSpeed = 24.0 + aSeed * 10.0;
        float wrappedY = mod(p.y - uTime * fallSpeed + aSeed * 34.0, 34.0);
        p.y = uBaseY + wrappedY;
        vAlpha = smoothstep(0.0, 3.0, wrappedY) * (1.0 - smoothstep(29.0, 34.0, wrappedY));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      uniform float uWetness;
      uniform float uNightFactor;
      varying float vAlpha;
      void main() {
        if (uWetness < 0.05) discard;
        vec3 rainCol = mix(vec3(0.78, 0.88, 0.96), vec3(0.55, 0.70, 0.92), uNightFactor);
        gl_FragColor = vec4(rainCol, vAlpha * uWetness * 0.36);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  mat.name = 'glsl:tropical-rain';

  const lines = new THREE.LineSegments(geo, mat);
  lines.name = 'weather:tropical-rain';
  lines.frustumCulled = false;
  root.add(lines);

  return { disposables: [geo, mat] };
}
