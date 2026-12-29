import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { ResolvedGraphicsProfile, ResolvedGraphicsTier } from './graphicsProfile';

/**
 * Unified custom GLSL shader & True HDR Post-Processing library for Indonesia Railway Manager 3D
 * (Stations, Depo Lokomotif, and Balai Yasa):
 * 1. Procedural Atmospheric Sky Dome (Rayleigh/Mie sun halo + FBM moving tropical clouds + night stars)
 * 2. Soft-Edge Volumetric Light Cone Shader (locomotive headlights, workshop light shafts, floodlights)
 * 3. Fresnel Architectural Glass Shader (sky reflection + night interior glow + rain streaks)
 * 4. Anisotropic Steel Rail Sheen Shader (running-band specular glint + wetness sheen)
 * 5. Workshop Welding-Arc & Bay Glow Shader (animated electric blue-white flicker)
 * 6. Shared PBR `onBeforeCompile` Shader Injections:
 *    - Subsurface Scattering (SSS) backlit translucency + gentle wind sway for Indonesian tropical foliage
 *    - Grazing-angle Fresnel Rim Light for stainless steel rolling stock, roofs & flora
 *    - Height-Aware Exponential Volumetric Fog + Sun Mie In-Scattering (tropical morning mist & sunset shafts)
 *    - Dynamic Rain Wetness roughness/puddle darkening for platforms, roads & ballast
 * 7. Tropical Water & Dual-Octave Voronoi RGB Chromatic Water Caustics Shader (with Planar Reflection blend)
 * 8. True HDR Half-Float EffectComposer: RenderPass -> GTAOPass (High, Ultra) -> UnrealBloomPass (Emissive > 1.0)
 *    -> Atmospheric Grade/Vignette -> OutputPass (Official ACES Filmic Tone Mapping + sRGB)
 */

import {
  INTERIOR_VERTEX_MAIN,
  INTERIOR_VERTEX_PARS,
  interiorFragmentPars,
  setInteriorStyle,
  type InteriorStyle,
} from './interiorParallax';
import { SOIL_TILE_M, type GroundSoil } from './groundSoil3D';
import { createPlanarReflectionUniforms, type PlanarReflectionUniforms } from './planarReflection3D';

export interface SharedPbrUniforms {
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uRimColor: { value: THREE.Color };
  uNightFactor: { value: number };
  uSunsetFactor: { value: number };
  uWetness: { value: number };
  uFogBaseY: { value: number };
  uFogHeightFalloff: { value: number };
  uFogScatterColor: { value: THREE.Color };
  uFogScatterStrength: { value: number };
  /** Mirror image that wet and polished surfaces read. */
  reflection: PlanarReflectionUniforms;
}

export function createSharedPbrUniforms(fogBaseY = 0): SharedPbrUniforms {
  return {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
    uSunColor: { value: new THREE.Color('#fff6e5') },
    uRimColor: { value: new THREE.Color('#bae0ff') },
    uNightFactor: { value: 0 },
    uSunsetFactor: { value: 0 },
    uWetness: { value: 0 },
    uFogBaseY: { value: fogBaseY },
    uFogHeightFalloff: { value: 0.032 },
    uFogScatterColor: { value: new THREE.Color('#ffbe78') },
    uFogScatterStrength: { value: 0.24 },
    reflection: createPlanarReflectionUniforms(),
  };
}

export interface PbrInjectionOptions {
  volumetricHeightFog?: boolean;
  fresnelRim?: boolean;
  rimStrength?: number;
  foliageSss?: boolean;
  sssStrength?: number;
  wetnessReactive?: boolean;
  /** Lets level, smooth surfaces show the mirror image of `SharedPbrUniforms.reflection`. */
  planarReflection?: boolean;
  /** Lays the soil texture out in metres and adds grass, hollows and shade along walls. */
  groundSoil?: GroundSoil;
  /** Fades directional shadows out towards the edge of the shadow map instead of cutting them off. */
  softShadowEdge?: boolean;
  /** Draws a parallax interior into the night glow of window glass. */
  interior?: InteriorStyle;
}

/**
 * Three.js returns "fully lit" outside the shadow frustum, which cuts shadows off along a straight
 * line that moves with the camera target. This patch fades them over the outer quarter of the map.
 */
const SOFT_EDGE_SHADOW_PARS = (() => {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  const directionalEnd = chunk.indexOf('getPointShadow(');
  const split = directionalEnd < 0 ? chunk.length : directionalEnd;
  const faded = chunk.slice(0, split).replaceAll(
    'return mix( 1.0, shadow, shadowIntensity );',
    /* glsl */ `
      vec2 irmEdge = shadowCoord.xy * 2.0 - 1.0;
      irmEdge *= irmEdge;
      float irmEdgeFade = 1.0 - smoothstep( 0.56, 0.98, sqrt( dot( irmEdge, irmEdge ) ) );
      return mix( 1.0, shadow, shadowIntensity * irmEdgeFade );
    `
  );
  return faded + chunk.slice(split);
})();

/** Declares the mirror image, and the lookup for a surface point with its view-space normal. */
const REFLECTION_PARS = /* glsl */ `
  uniform sampler2D uIrmReflectMap;
  uniform mat4 uIrmReflectMatrix;
  uniform float uIrmReflectY;
  uniform float uIrmReflectStrength;

  // rgb: mirror image blurred by the roughness, a: how much of it shows
  vec4 irmPlanarReflection(vec3 surfaceNormal, vec3 upView, float rough) {
    float level = 1.0 - smoothstep(0.12, 0.4, abs(vIrmWorldPos.y - uIrmReflectY));
    float gloss = 1.0 - smoothstep(0.12, 0.62, rough);
    float facing = dot(surfaceNormal, upView);
    float amount = uIrmReflectStrength * level * gloss * smoothstep(0.7, 0.95, facing);
    if (amount < 0.004) return vec4(0.0);
    vec4 place = uIrmReflectMatrix * vec4(vIrmWorldPos, 1.0);
    vec2 bend = (surfaceNormal - upView * facing).xy * 0.06;
    vec2 at = clamp(place.xy / place.w + bend, 0.002, 0.998);
    float grazing = pow(1.0 - clamp(dot(surfaceNormal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
    return vec4(textureLod(uIrmReflectMap, at, rough * 7.0).rgb, amount * (0.22 + 0.72 * grazing));
  }
`;

/** Uniform set each material currently renders with; templates outlive scenes and must be re-bound. */
const injectedUniforms = new WeakMap<THREE.Material, SharedPbrUniforms>();

/**
 * Safely injects Height Volumetric Fog + Sun Mie In-Scattering, Grazing Fresnel Rim Light,
 * Foliage Subsurface Scattering (SSS) + wind sway, and Rain Wetness modulation into any
 * MeshStandardMaterial via `onBeforeCompile` with deterministic `customProgramCacheKey`.
 */
export function injectPbrEnhancements(
  material: THREE.MeshStandardMaterial,
  shared: SharedPbrUniforms,
  options: PbrInjectionOptions
): void {
  const enableFog = options.volumetricHeightFog ?? true;
  const enableRim = Boolean(options.fresnelRim);
  const enableSss = Boolean(options.foliageSss);
  const enableWet = Boolean(options.wetnessReactive);

  const soil = options.groundSoil;
  const enableMirror = Boolean(options.planarReflection);
  const softShadowEdge = Boolean(options.softShadowEdge);
  const interior = options.interior;

  if (!enableFog && !enableRim && !enableSss && !enableWet && !softShadowEdge && !interior && !soil && !enableMirror) return;
  // Tracked outside userData, which Material.clone() copies without copying onBeforeCompile
  if (injectedUniforms.get(material) === shared) return;
  injectedUniforms.set(material, shared);
  material.userData.__irmPbrInjected = true;

  const rimStrength = options.rimStrength ?? 0.34;
  const sssStrength = options.sssStrength ?? 0.58;
  const cacheKey = `irm-pbr:f${enableFog ? 1 : 0}:r${enableRim ? rimStrength.toFixed(2) : 0}:s${enableSss ? sssStrength.toFixed(2) : 0}:w${enableWet ? 1 : 0}:e${softShadowEdge ? 1 : 0}:i${interior ?? 0}:m${enableMirror ? 1 : 0}:g${soil ? soil.grass.toFixed(2) + (soil.contactShade ? 'c' : '') : 0}`;
  material.customProgramCacheKey = () => cacheKey;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uIrmTime = shared.uTime;
    shader.uniforms.uIrmSunDir = shared.uSunDir;
    shader.uniforms.uIrmSunColor = shared.uSunColor;
    shader.uniforms.uIrmRimColor = shared.uRimColor;
    shader.uniforms.uIrmNightFactor = shared.uNightFactor;
    shader.uniforms.uIrmSunsetFactor = shared.uSunsetFactor;
    shader.uniforms.uIrmWetness = shared.uWetness;
    shader.uniforms.uIrmFogBaseY = shared.uFogBaseY;
    shader.uniforms.uIrmFogHeightFalloff = shared.uFogHeightFalloff;
    shader.uniforms.uIrmFogScatterColor = shared.uFogScatterColor;
    shader.uniforms.uIrmFogScatterStrength = shared.uFogScatterStrength;
    if (enableMirror) {
      shader.uniforms.uIrmReflectMap = shared.reflection.uReflectMap;
      shader.uniforms.uIrmReflectMatrix = shared.reflection.uReflectMatrix;
      shader.uniforms.uIrmReflectY = shared.reflection.uReflectY;
      shader.uniforms.uIrmReflectStrength = shared.reflection.uReflectStrength;
    }
    if (soil?.contactShade) {
      const [x, z, width, depth] = soil.contactShade.rect;
      shader.uniforms.uIrmContactShade = { value: soil.contactShade.texture };
      shader.uniforms.uIrmContactRect = { value: new THREE.Vector4(x, z, 1 / width, 1 / depth) };
    }

    // 1. Vertex shader: pass world position + optional gentle tropical wind sway on foliage crowns
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      /* glsl */ `
      #include <common>
      uniform float uIrmTime;
      varying vec3 vIrmWorldPos;
      ${interior ? `uniform float uIrmFogBaseY;\n${INTERIOR_VERTEX_PARS}` : ''}
      `
    );

    if (soil) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        /* glsl */ `
        #include <uv_vertex>
        vec2 irmSoilUv = (modelMatrix * vec4(position, 1.0)).xz / ${SOIL_TILE_M.toFixed(1)};
        #ifdef USE_MAP
          vMapUv = irmSoilUv;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv = irmSoilUv;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = irmSoilUv;
        #endif
        #ifdef USE_AOMAP
          vAoMapUv = irmSoilUv;
        #endif
        `
      );
    }

    if (enableSss) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float swayH = max(0.0, transformed.y - 1.2);
        vec3 instOrigin = vec3(0.0);
        #ifdef USE_INSTANCING
          instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #endif
        float windPhase = uIrmTime * 1.35 + instOrigin.x * 0.21 + instOrigin.z * 0.17;
        transformed.x += sin(windPhase + transformed.y * 0.65) * 0.045 * clamp(swayH * 0.22, 0.0, 1.0);
        transformed.z += cos(windPhase * 0.85 + transformed.x * 0.55) * 0.032 * clamp(swayH * 0.22, 0.0, 1.0);
        `
      );
    }

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      /* glsl */ `
      #include <worldpos_vertex>
      vec4 irmWp = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
        irmWp = instanceMatrix * irmWp;
      #endif
      irmWp = modelMatrix * irmWp;
      vIrmWorldPos = irmWp.xyz;
      ${
        interior
          ? `{
        mat3 irmRot = mat3(normalize(modelMatrix[0].xyz), normalize(modelMatrix[1].xyz), normalize(modelMatrix[2].xyz));
        float irmBaseY = uIrmFogBaseY;
        ${INTERIOR_VERTEX_MAIN}
      }`
          : ''
      }
      `
    );

    // 2. Fragment shader uniforms
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      /* glsl */ `
      #include <common>
      uniform float uIrmTime;
      uniform vec3 uIrmSunDir;
      uniform vec3 uIrmSunColor;
      uniform vec3 uIrmRimColor;
      uniform float uIrmNightFactor;
      uniform float uIrmSunsetFactor;
      uniform float uIrmWetness;
      uniform float uIrmFogBaseY;
      uniform float uIrmFogHeightFalloff;
      uniform vec3 uIrmFogScatterColor;
      uniform float uIrmFogScatterStrength;
      varying vec3 vIrmWorldPos;

      float irmHash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float irmNoise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(irmHash21(i), irmHash21(i + vec2(1.0, 0.0)), u.x),
          mix(irmHash21(i + vec2(0.0, 1.0)), irmHash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      ${interior ? interiorFragmentPars(interior) : ''}
      ${soil?.contactShade ? 'uniform sampler2D uIrmContactShade;\nuniform vec4 uIrmContactRect;' : ''}
      `
    );
    if (enableMirror) {
      // After the varyings of the normal and the view position
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${REFLECTION_PARS}\nvoid main() {`);
    }

    if (soil) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        /* glsl */ `
        {
          vec2 ground = vIrmWorldPos.xz;
          #ifdef USE_MAP
            // A second, larger and turned copy hides that the texture repeats
            vec3 near = texture2D(map, vMapUv).rgb;
            vec3 wide = texture2D(map, vMapUv.yx * 0.29 + 0.37).rgb;
            diffuseColor.rgb *= mix(near, wide, 0.25 + 0.4 * smoothstep(0.3, 0.7, irmNoise2(ground * 0.13))) * 1.62;
          #endif
          diffuseColor.rgb *= 0.84 + 0.3 * irmNoise2(ground * 0.023 + 7.0);
          float overgrown = irmNoise2(ground * 0.05) * 0.62 + irmNoise2(ground * 0.37) * 0.26 + irmNoise2(ground * 1.7) * 0.12;
          float grass = smoothstep(0.52, 0.64, overgrown) * ${soil.grass.toFixed(2)};
          float tone = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.88, 0.3) * tone, grass);
          ${
            soil.contactShade
              ? `vec2 shadeUv = (ground - uIrmContactRect.xy) * uIrmContactRect.zw;
          diffuseColor.rgb *= texture2D(uIrmContactShade, vec2(shadeUv.x, 1.0 - shadeUv.y)).rgb;`
              : ''
          }
        }
        `
      );
    }

    if (softShadowEdge) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <shadowmap_pars_fragment>',
        SOFT_EDGE_SHADOW_PARS
      );
    }

    if (interior) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        totalEmissiveRadiance *= irmInteriorGlow(length(vViewPosition), uIrmNightFactor);
        `
      );
    }

    // 3. Dynamic Rain Wetness roughness modulation (puddle sheen + darkened damp stone/asphalt)
    if (enableWet) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        float irmPuddle = 0.0;
        ${
          soil
            ? `{
          // Water collects where the ground is low: a few hollows stay damp in dry weather
          float height = texture2D(roughnessMap, vRoughnessMapUv).b;
          float low = irmNoise2(vIrmWorldPos.xz * 0.14 + 3.0) * 0.65 + irmNoise2(vIrmWorldPos.xz * 0.42) * 0.35 + (0.42 - height) * 0.7;
          float level = mix(0.92, 0.52, uIrmWetness);
          float damp = smoothstep(level - 0.16, level, low);
          irmPuddle = smoothstep(level, level + 0.05, low);
          roughnessFactor = mix(roughnessFactor, 0.6, max(damp * 0.6, uIrmWetness * 0.5));
          roughnessFactor = mix(roughnessFactor, 0.05, irmPuddle);
          diffuseColor.rgb *= 1.0 - 0.34 * max(damp, uIrmWetness * 0.7) - 0.22 * irmPuddle;
        }`
            : `if (uIrmWetness > 0.01) {
          float puddleN = irmNoise2(vIrmWorldPos.xz * 0.14) * 0.65 + irmNoise2(vIrmWorldPos.xz * 0.42) * 0.35;
          irmPuddle = smoothstep(0.32, 0.78, puddleN) * uIrmWetness;
          roughnessFactor = mix(roughnessFactor, 0.08, clamp(uIrmWetness * 0.55 + irmPuddle * 0.45, 0.0, 0.92));
          diffuseColor.rgb *= mix(1.0, 0.72, clamp(uIrmWetness * 0.6 + irmPuddle * 0.25, 0.0, 0.85));
        }`
        }
        `
      );
    }

    if (enableWet) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        // Standing water is level, whatever lies below it
        normal = normalize(mix(normal, nonPerturbedNormal, irmPuddle * 0.92));
        `
      );
    }
    if (enableMirror) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        {
          vec4 mirrored = irmPlanarReflection(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), roughnessFactor);
          outgoingLight = mix(outgoingLight, mirrored.rgb, mirrored.a);
        }
        #include <opaque_fragment>
        `
      );
    }

    // 4. Foliage Subsurface Scattering (SSS) & Grazing Fresnel Rim Light
    if (enableSss || enableRim) {
      const sssCode = enableSss
        ? /* glsl */ `
          {
            vec3 irmL = normalize((viewMatrix * vec4(uIrmSunDir, 0.0)).xyz);
            vec3 irmV = normalize(vViewPosition);
            vec3 irmN = normalize(normal);
            float dayVis = clamp(1.0 - uIrmNightFactor * 1.1, 0.0, 1.0);
            // Backlit view-dependent subsurface translucency through tropical leaves
            vec3 backScatterDir = normalize(irmL + irmN * 0.48);
            float backGlow = pow(clamp(dot(irmV, -backScatterDir), 0.0, 1.0), 2.8);
            // Soft wrap-diffuse bounce so leaf undersides glow emerald instead of flat shadow
            float wrapDiff = clamp((dot(irmN, irmL) + 0.55) / 1.55, 0.0, 1.0);
            vec3 leafSssTint = mix(vec3(0.45, 0.86, 0.22), vec3(0.96, 0.76, 0.28), uIrmSunsetFactor);
            reflectedLight.directDiffuse += diffuseColor.rgb * leafSssTint * uIrmSunColor * (backGlow * ${sssStrength.toFixed(2)} + wrapDiff * 0.14) * dayVis;
          }
          `
        : '';

      const rimCode = enableRim
        ? /* glsl */ `
          {
            vec3 irmV = normalize(vViewPosition);
            vec3 irmN = normalize(normal);
            float ndotv = clamp(dot(irmN, irmV), 0.0, 1.0);
            float fresnel = pow(1.0 - ndotv, 3.1);
            vec3 irmL = normalize((viewMatrix * vec4(uIrmSunDir, 0.0)).xyz);
            // Rim strongest on edges facing grazing sunlight/moonlight
            float rimGate = 0.42 + 0.58 * clamp(dot(irmN, irmL) * 0.5 + 0.5, 0.0, 1.0);
            float glossBoost = mix(0.45, 1.25, clamp(1.0 - roughnessFactor, 0.0, 1.0));
            reflectedLight.indirectSpecular += uIrmRimColor * fresnel * rimGate * glossBoost * ${rimStrength.toFixed(2)};
          }
          `
        : '';

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        /* glsl */ `
        #include <lights_fragment_end>
        ${sssCode}
        ${rimCode}
        `
      );
    }

    // 5. Height-Aware Volumetric Fog + Solar Mie In-Scattering
    if (enableFog) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        /* glsl */ `
        #ifdef USE_FOG
          #ifdef FOG_EXP2
            float irmDist = vFogDepth;
            float irmH = max(0.0, vIrmWorldPos.y - uIrmFogBaseY);
            // Thicker ground mist in valleys/lowlands, clearer upper air
            float heightAtten = mix(0.32, 1.38, exp(-irmH * uIrmFogHeightFalloff));
            // Subtle slow-drifting low ground mist patches
            float mistPatch = 0.88 + 0.24 * irmNoise2(vIrmWorldPos.xz * 0.012 + vec2(uIrmTime * 0.015, uIrmTime * 0.008));
            float effDensity = fogDensity * heightAtten * mistPatch;
            float fogFactor = 1.0 - exp(-effDensity * effDensity * irmDist * irmDist);
          #else
            float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
          #endif

          // Solar Mie atmospheric in-scattering (warm golden volumetric haze toward sun!)
          vec3 viewRayW = normalize(vIrmWorldPos - cameraPosition);
          float sunAlign = max(dot(viewRayW, normalize(uIrmSunDir)), 0.0);
          float mieGlow = pow(sunAlign, 5.5) * uIrmFogScatterStrength * (1.0 - uIrmNightFactor * 0.88);
          vec3 volumetricFogCol = mix(fogColor, uIrmFogScatterColor, clamp(mieGlow, 0.0, 0.82));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, volumetricFogCol, clamp(fogFactor, 0.0, 0.94));
        #endif
        `
      );
    }
  };
  material.needsUpdate = true;
}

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

      // Rayleigh/Mie solar disc + golden-hour atmospheric scatter glow (calibrated for HDR ACES!)
      float sunDot = max(dot(dir, sunDir), 0.0);
      float dayVis = clamp(1.0 - uNightFactor * 1.15, 0.0, 1.0);
      vec3 sunTint = mix(vec3(1.0, 0.96, 0.86), vec3(1.0, 0.56, 0.22), uSunsetFactor);
      float sunHalo = pow(sunDot, 12.0) * (0.28 + uSunsetFactor * 0.55) * dayVis;
      float sunDisc = smoothstep(0.9984, 0.9995, sunDot) * 2.2 * dayVis;
      col += sunTint * (sunHalo + sunDisc);

      // Horizon atmospheric haze band
      float horizonBand = exp(-abs(h) * 8.5) * (0.14 + uSunsetFactor * 0.26) * (1.0 - uNightFactor * 0.6);
      col += mix(uHorizonColor, vec3(1.0, 0.64, 0.30), uSunsetFactor) * horizonBand;

      // Drifting tropical Javanese cumulus cloud layer projected onto sky plane
      if (h > 0.03) {
        vec2 cloudUv = dir.xz / (h + 0.16) * 0.85;
        cloudUv += vec2(uTime * 0.0085, uTime * 0.0032);
        float cVal = fbm(cloudUv);
        float cMask = smoothstep(1.0 - uCloudCoverage, 0.92, cVal);
        float horizonFade = smoothstep(0.03, 0.22, h);
        float cloudAlpha = cMask * horizonFade * (0.64 - uNightFactor * 0.34);

        vec3 cloudLit = mix(vec3(0.95, 0.97, 0.99), vec3(1.0, 0.72, 0.44), uSunsetFactor);
        cloudLit = mix(cloudLit, vec3(0.16, 0.22, 0.34), uNightFactor);
        cloudLit += sunTint * pow(sunDot, 6.0) * 0.36 * dayVis;
        col = mix(col, cloudLit, clamp(cloudAlpha, 0.0, 0.8));
      }

      // Subtle procedural starfield above horizon at night
      if (uNightFactor > 0.22 && h > 0.12) {
        vec2 starUv = floor(dir.xz / (h + 0.35) * 190.0);
        float starSeed = hash21(starUv);
        if (starSeed > 0.9955) {
          float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + starSeed * 628.0);
          float starIntensity = smoothstep(0.22, 0.75, uNightFactor) * smoothstep(0.12, 0.4, h) * twinkle;
          col += vec3(0.92, 0.96, 1.15) * starIntensity * 1.15;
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
      uWetness: { value: 0 },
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
      uniform float uWetness;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        float lengthFade = pow(clamp(vUv.y, 0.0, 1.0), 1.55);
        float edgeSoft = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.45);
        float shimmer = 0.93 + 0.07 * sin(vUv.y * 16.0 - uTime * 1.6);
        // Stronger atmospheric beam scattering during tropical rain / mist
        float weatherBoost = 1.0 + uWetness * 0.48;
        float alpha = lengthFade * edgeSoft * uOpacity * shimmer * weatherBoost;
        if (alpha < 0.004) discard;
        // Slight HDR boost so beams catch soft UnrealBloom at night
        gl_FragColor = vec4(uColor * 1.25, alpha);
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
 * and animated tropical rain-streak glint when uRainIntensity > 0.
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
      uSunsetFactor: { value: 0 },
      uOpacity: { value: options?.opacity ?? 0.56 },
      uRainIntensity: { value: options?.rainIntensity ?? 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      ${INTERIOR_VERTEX_PARS}
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 irmWp = wp;
        mat3 irmRot = mat3(normalize(modelMatrix[0].xyz), normalize(modelMatrix[1].xyz), normalize(modelMatrix[2].xyz));
        float irmBaseY = 0.0;
        ${INTERIOR_VERTEX_MAIN}
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uBaseTint;
      uniform vec3 uSkyColor;
      uniform vec3 uInteriorGlow;
      uniform float uNightFactor;
      uniform float uSunsetFactor;
      uniform float uOpacity;
      uniform float uRainIntensity;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      ${interiorFragmentPars('room')}

      float hash1(float n) {
        return fract(sin(n) * 43758.5453);
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.5);

        vec3 daySkyRefl = mix(uSkyColor, vec3(1.0, 0.72, 0.44), uSunsetFactor * 0.65);
        vec3 reflCol = mix(daySkyRefl, vec3(0.14, 0.22, 0.36), uNightFactor * 0.78);
        vec3 col = mix(uBaseTint, reflCol, 0.28 + fresnel * 0.64);

        // Warm interior station/hall light glow at dusk & night (HDR > 1.0 for subtle bloom)
        float verticalGrad = smoothstep(0.05, 0.75, 1.0 - vUv.y);
        vec3 interior = irmInteriorGlow(length(cameraPosition - vWorldPos), uNightFactor) * 1.45;
        col += uInteriorGlow * uNightFactor * (0.48 + 0.38 * verticalGrad) * interior;

        // Animated tropical rain streaks along glass panes
        if (uRainIntensity > 0.01) {
          float colId = floor(vUv.x * 32.0);
          float speed = 0.65 + hash1(colId) * 0.85;
          float drop = fract(vUv.y * 5.5 + uTime * speed + hash1(colId * 3.1));
          float streak = smoothstep(0.84, 0.98, drop) * smoothstep(0.45, 0.0, abs(fract(vUv.x * 32.0) - 0.5));
          col += vec3(0.82, 0.92, 1.1) * streak * uRainIntensity * 0.55;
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
  setInteriorStyle(mat, 'room');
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
      uWetness: { value: 0 },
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
      uniform float uWetness;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 H = normalize(L + V);

        vec3 T = vec3(0.0, 0.0, 1.0);
        float tDotH = dot(T, H);
        float sinTH = sqrt(max(0.0, 1.0 - tDotH * tDotH));
        float specExp = mix(26.0, 52.0, uWetness);
        float anisoSpec = pow(sinTH, specExp) * max(dot(N, L), 0.15);

        float wearBand = 0.88 + 0.12 * sin(vWorldPos.z * 0.45);
        float ndotl = max(dot(N, L), 0.0);

        vec3 dayBase = uBaseColor * (0.46 + 0.58 * ndotl) * wearBand;
        vec3 nightBase = uBaseColor * 0.22 + vec3(0.06, 0.09, 0.14);
        vec3 col = mix(dayBase, nightBase, uNightFactor);

        vec3 specTint = mix(uSheenColor, vec3(1.0, 0.72, 0.42), uSunsetFactor);
        specTint = mix(specTint, vec3(0.76, 0.90, 1.1), uNightFactor * 0.7);
        col += specTint * anisoSpec * (0.95 + uWetness * 0.45 - uNightFactor * 0.42);

        // Overhead station yard-lamp reflection glint on polished/wet rail tops at night
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        float lampGlint = (0.35 + fresnel * 0.9) * (0.5 + 0.5 * sin(vWorldPos.z * 0.35));
        col += vec3(1.05, 0.92, 0.68) * lampGlint * (uNightFactor * 0.48 + uWetness * 0.32);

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
        float burst = smoothstep(0.25, 0.65, sin(t * 1.15) * 0.5 + 0.5);
        float flicker = 0.45 + 0.55 * abs(sin(t * 29.0) * cos(t * 47.0));
        float power = burst * flicker * uIntensity;

        float core = exp(-r * r * 14.0);
        float halo = exp(-r * r * 3.2) * 0.65;
        vec3 col = mix(vec3(0.32, 0.72, 1.0), vec3(1.15, 1.25, 1.4), core);
        float alpha = clamp((core + halo) * power, 0.0, 1.0);
        if (alpha < 0.01) discard;
        // True HDR intensity > 1.8 triggers crisp UnrealBloom welding sparks!
        gl_FragColor = vec4(col * (1.8 + core * 1.6), alpha);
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
 * Tropical Java Sea / Canal / Fountain Water GLSL Shader with:
 * - Animated dual-layer wave normals (Gerstner + FBM ripple perturbation)
 * - Dual-octave Voronoi RGB Chromatic Water Caustics projected onto shallow seabed
 * - Beer-Lambert depth absorption (turquoise coastal shallows -> deep sea teal)
 * - Animated shoreline foam & Fresnel Schlick planar reflection blending
 */
export function createTropicalWaterShaderMaterial(options?: {
  shallowColor?: string;
  deepColor?: string;
  shoreEdgeUvX?: number;
  enableCaustics?: boolean;
  reflectTexture?: THREE.Texture | null;
  reflectMatrix?: THREE.Matrix4 | null;
  reflectStrength?: number;
}): THREE.ShaderMaterial {
  const hasReflector = Boolean(options?.reflectTexture && options?.reflectMatrix);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
      uSunColor: { value: new THREE.Color('#fff5e0') },
      uSkyColor: { value: new THREE.Color('#84c5f4') },
      uShallowColor: { value: new THREE.Color(options?.shallowColor ?? '#1ca3a8') },
      uDeepColor: { value: new THREE.Color(options?.deepColor ?? '#083a5e') },
      uNightFactor: { value: 0 },
      uSunsetFactor: { value: 0 },
      uFogColor: { value: new THREE.Color('#d5e6f2') },
      uFogDensity: { value: 0.0024 },
      uCausticsEnabled: { value: options?.enableCaustics === false ? 0.0 : 1.0 },
      uHasReflector: { value: hasReflector ? 1.0 : 0.0 },
      uReflectStrength: { value: options?.reflectStrength ?? 0.62 },
      uReflectY: { value: 0 },
      tReflect: { value: options?.reflectTexture ?? null },
      uReflectMatrix: { value: options?.reflectMatrix ?? new THREE.Matrix4() },
      uShoreUvEdge: { value: options?.shoreEdgeUvX ?? 0.08 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform mat4 uReflectMatrix;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec4 vReflectUv;

      void main() {
        vUv = uv;
        vec3 pos = position;
        // Gentle tropical swell displacement on open water
        float swell = sin(pos.x * 0.09 + uTime * 1.15) * cos(pos.z * 0.07 + uTime * 0.85) * 0.11;
        pos.y += swell * smoothstep(0.0, 0.12, uv.x);
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vReflectUv = uReflectMatrix * wp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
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
      uniform float uHasReflector;
      uniform float uReflectStrength;
      uniform float uReflectY;
      uniform sampler2D tReflect;
      uniform float uShoreUvEdge;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec4 vReflectUv;

      vec2 hash22(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }

      // Animated cellular Voronoi edge intensity -> crisp shimmering water caustics!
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
        return pow(clamp(1.0 - edge * 2.2, 0.0, 1.0), 3.6);
      }

      // Analytical wave height for smooth procedural normal perturbation
      float waveH(vec2 p, float t) {
        float h = 0.0;
        h += sin(p.x * 0.42 + p.y * 0.25 + t * 1.65) * 0.34;
        h += sin(p.x * -0.31 + p.y * 0.54 + t * 1.35) * 0.26;
        h += sin(p.x * 0.95 - p.y * 0.88 - t * 2.15) * 0.14;
        h += cos(p.x * 1.75 + p.y * 1.45 + t * 2.75) * 0.07;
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

        // Fresnel Schlick (water F0 = 0.02)
        float fresnel = 0.02 + 0.98 * pow(1.0 - ndotv, 4.6);

        // Water depth profile: shallow turquoise near quay/shore (vUv.x near 0), deep sea further out
        float depthT = smoothstep(0.0, 0.34, vUv.x);
        vec3 dayWater = mix(uShallowColor, uDeepColor, depthT);
        vec3 nightWater = dayWater * vec3(0.18, 0.24, 0.36);
        vec3 waterCol = mix(dayWater, nightWater, uNightFactor);

        // Dual-octave RGB chromatic water caustics visible in clear coastal shallows!
        if (uCausticsEnabled > 0.5) {
          float shallowVis = (1.0 - smoothstep(0.0, 0.48, vUv.x)) * (1.0 - uNightFactor * 0.72);
          vec2 cUv = wp * 0.26 + N.xz * 0.35;
          float cR = voronoiCaustic(cUv + vec2(0.04, 0.0), uTime) * 0.65 + voronoiCaustic(cUv * 1.85 - vec2(uTime * 0.12), uTime * 1.2) * 0.45;
          float cG = voronoiCaustic(cUv, uTime) * 0.65 + voronoiCaustic(cUv * 1.85 - vec2(uTime * 0.12) + vec2(0.02, -0.02), uTime * 1.2) * 0.45;
          float cB = voronoiCaustic(cUv - vec2(0.04, 0.02), uTime) * 0.65 + voronoiCaustic(cUv * 1.85 - vec2(uTime * 0.12) - vec2(0.03, 0.02), uTime * 1.2) * 0.45;
          vec3 causticRgb = vec3(cR, cG, cB) * mix(vec3(0.75, 0.98, 1.0), vec3(1.0, 0.85, 0.62), uSunsetFactor);
          waterCol += causticRgb * shallowVis * 0.68;
        }

        // Sky / Planar Reflection blend
        vec3 skyRefl = mix(uSkyColor, vec3(1.0, 0.62, 0.32), uSunsetFactor * 0.72);
        skyRefl = mix(skyRefl, vec3(0.08, 0.14, 0.28), uNightFactor * 0.88);
        vec3 reflCol = skyRefl;
        // The mirror image is only right for water at its own level
        float mirrored = uHasReflector * (1.0 - smoothstep(0.3, 0.8, abs(vWorldPos.y - uReflectY)));
        if (mirrored > 0.01) {
          vec4 projUv = vReflectUv;
          projUv.xy += N.xz * (0.045 * projUv.w);
          vec2 rUv = clamp(projUv.xy / max(0.0001, projUv.w), 0.002, 0.998);
          vec3 planarSample = texture2D(tReflect, rUv).rgb;
          reflCol = mix(skyRefl, planarSample, uReflectStrength * mirrored);
        }

        vec3 col = mix(waterCol, reflCol, clamp(fresnel * 0.88 + 0.12, 0.0, 0.92));

        // Crisp sun/moon sparkle specular path across ripples (HDR > 1.0 glints!)
        vec3 H = normalize(L + V);
        float specTight = pow(max(dot(N, H), 0.0), 190.0) * 2.4;
        float specBroad = pow(max(dot(N, H), 0.0), 28.0) * 0.22;
        vec3 specCol = mix(uSunColor, vec3(1.0, 0.65, 0.30), uSunsetFactor);
        specCol = mix(specCol, vec3(0.68, 0.82, 1.0), uNightFactor * 0.85);
        col += specCol * (specTight + specBroad) * (1.0 - uNightFactor * 0.55);

        // Animated shoreline foam along quay / beach boundary
        float foamBand = 1.0 - smoothstep(0.0, max(0.015, uShoreUvEdge), vUv.x);
        float foamWave = smoothstep(0.28, 0.78, sin(wp.y * 0.35 + uTime * 2.1 + h0 * 2.4) * 0.5 + 0.5);
        float foam = foamBand * (0.45 + 0.55 * foamWave);
        vec3 foamTint = mix(vec3(0.94, 0.98, 1.0), vec3(0.26, 0.34, 0.48), uNightFactor);
        col = mix(col, foamTint, clamp(foam * 0.78, 0.0, 0.85));

        // Distance exponential fog integration so water blends seamlessly into Java Sea horizon
        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 0.95));

        gl_FragColor = vec4(col, 0.95);
      }
    `,
    transparent: true,
    depthWrite: true,
  });
  mat.name = 'glsl:tropical-water';
  return mat;
}

/**
 * True HDR Half-Float Post-Processing Composer:
 *   RenderPass (HDR Linear) -> Optional GTAOPass (High, Ultra) -> UnrealBloomPass (Emissive > 1.02)
 *   -> Atmospheric Grade & Vignette -> OutputPass (Official ACES Filmic Tone Mapping + sRGB)
 */
export interface PostProcessComposerHandle {
  render: (
    scene: THREE.Scene,
    camera: THREE.Camera,
    params: { nightFactor: number; sunsetFactor: number; wetness?: number }
  ) => void;
  setSize: (width: number, height: number, pixelRatio: number) => void;
  dispose: () => void;
}

const AtmosphericGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uNightFactor: { value: 0 },
    uSunsetFactor: { value: 0 },
    uWetness: { value: 0 },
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
    uniform sampler2D tDiffuse;
    uniform float uNightFactor;
    uniform float uSunsetFactor;
    uniform float uWetness;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Subtle atmospheric linear color grading (warm golden hour / crisp midnight / cool rainy mood)
      vec3 sunsetGrade = vec3(1.045, 0.985, 0.915);
      vec3 nightGrade = vec3(0.92, 0.965, 1.07);
      vec3 rainGrade = vec3(0.93, 0.97, 1.04);
      col *= mix(vec3(1.0), sunsetGrade, uSunsetFactor * 0.62);
      col *= mix(vec3(1.0), nightGrade, uNightFactor * 0.55);
      col *= mix(vec3(1.0), rainGrade, uWetness * 0.35);

      // Gentle cinematic vignette keeping HUD corners clean
      vec2 centered = vUv * 2.0 - 1.0;
      float vig = 1.0 - dot(centered, centered) * (0.095 + uNightFactor * 0.065 + uWetness * 0.03);
      col *= clamp(vig, 0.78, 1.0);

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

/**
 * Ambient occlusion from the depth that the scene pass has already written. The stock pass draws the
 * whole scene a second time for it, which costs too much outside the Ultra mode.
 */
class SceneDepthGtaoPass extends GTAOPass {
  constructor(scene: THREE.Scene, camera: THREE.Camera, depthTexture: THREE.DepthTexture, isFine: boolean) {
    super(scene, camera, 1, 1, { depthTexture });
    this.isFine = isFine;
    this.output = GTAOPass.OUTPUT.Default;
    this.blendIntensity = 0.85;
    // Radius in metres: wide enough for the foot of a wall, a stall counter or a bogie
    this.updateGtaoMaterial({
      radius: 1.5,
      distanceExponent: 1.4,
      thickness: 0.5,
      scale: 1.15,
      samples: isFine ? 16 : 8,
      distanceFallOff: 1.0,
    });
    this.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: isFine ? 6 : 4,
      radiusExponent: 1.4,
      rings: 2,
      samples: isFine ? 12 : 8,
    });
  }

  private readonly isFine: boolean;

  /** The composer passes the full size; the light modes work at half of it. */
  setSize(width: number, height: number): void {
    const scale = this.isFine ? 1 : 0.5;
    super.setSize(Math.max(1, Math.floor(width * scale)), Math.max(1, Math.floor(height * scale)));
  }

  render(...args: Parameters<GTAOPass['render']>): void {
    // The composer swaps its two buffers, each with a depth texture of its own
    const { depthTexture } = args[2];
    this.gtaoMaterial.uniforms.tDepth.value = depthTexture;
    this.pdMaterial.uniforms.tDepth.value = depthTexture;
    super.render(...args);
  }
}

export function createPostProcessComposer(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  width: number,
  height: number,
  pixelRatio: number,
  tierOrProfile: ResolvedGraphicsTier | ResolvedGraphicsProfile
): PostProcessComposerHandle | null {
  const tier: ResolvedGraphicsTier =
    typeof tierOrProfile === 'string' ? tierOrProfile : tierOrProfile.tier;
  const enableGtao =
    typeof tierOrProfile === 'string' ? tier === 'ultra' : tierOrProfile.enableGtao;

  if (tier === 'low') return null;

  const rtW = Math.max(1, Math.floor(width * pixelRatio));
  const rtH = Math.max(1, Math.floor(height * pixelRatio));
  const isWebGL2 = renderer.capabilities.isWebGL2;

  // Prefer true HDR HalfFloatType (samples: 0 avoids fragile MSAA RGBA16F renderbuffers on laptop/integrated GPUs)
  let renderTarget: THREE.WebGLRenderTarget;
  try {
    renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType,
      samples: 0,
      ...(enableGtao && isWebGL2 ? { depthTexture: new THREE.DepthTexture(rtW, rtH) } : {}),
    });
  } catch {
    renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
    });
  }

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(width, height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // Screen-space ambient occlusion where walls, stalls and trains meet the ground
  let gtaoPass: SceneDepthGtaoPass | null = null;
  if (enableGtao && isWebGL2 && renderTarget.depthTexture) {
    try {
      gtaoPass = new SceneDepthGtaoPass(scene, camera, renderTarget.depthTexture, tier === 'ultra');
      composer.addPass(gtaoPass);
    } catch {
      gtaoPass = null;
    }
  }

  // Multi-mip HDR Selective Emissive Bloom (threshold 1.06 keeps white clocks & signage razor-sharp while HDR LEDs/signals bloom!)
  const baseBloomStrength = tier === 'ultra' ? 0.28 : 0.22;
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
    baseBloomStrength,
    0.52,
    1.06
  );
  composer.addPass(bloomPass);

  // Linear HDR subtle atmospheric grade & vignette
  const gradePass = new ShaderPass(AtmosphericGradeShader);
  composer.addPass(gradePass);

  // Final official Three.js OutputPass: executes ACESFilmicToneMapping + sRGB encoding in exact HDR order!
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    render: (renderScene, renderCam, params) => {
      renderPass.scene = renderScene;
      renderPass.camera = renderCam;
      if (gtaoPass) {
        gtaoPass.scene = renderScene;
        gtaoPass.camera = renderCam;
      }
      const wet = params.wetness ?? 0;
      bloomPass.strength = baseBloomStrength * (1.0 + params.nightFactor * 0.42 + params.sunsetFactor * 0.22 + wet * 0.14);
      gradePass.uniforms.uNightFactor.value = params.nightFactor;
      gradePass.uniforms.uSunsetFactor.value = params.sunsetFactor;
      gradePass.uniforms.uWetness.value = wet;
      composer.render();
    },
    setSize: (w, h, pr) => {
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    },
    dispose: () => {
      gtaoPass?.dispose();
      bloomPass.dispose();
      gradePass.dispose();
      outputPass.dispose();
      composer.dispose();
      renderTarget.dispose();
    },
  };
}

/**
 * Collects all custom GLSL ShaderMaterials under `root` once and returns an O(K) per-frame
 * updater for uTime, uSunDir, uSunColor, uSkyColor, uFogColor, uFogDensity, uNightFactor,
 * uSunsetFactor, uWetness, and uRainIntensity uniforms, plus zero-cost dry-weather culling
 * for wet-floor planar reflectors.
 */
export function createSceneShaderUpdater(root: THREE.Object3D): (params: {
  elapsedSec: number;
  sunDir: THREE.Vector3;
  sunColor?: THREE.Color;
  skyColor?: THREE.Color;
  fogColor?: THREE.Color;
  fogDensity?: number;
  nightFactor: number;
  sunsetFactor: number;
  wetness?: number;
}) => void {
  const mats = new Set<THREE.ShaderMaterial>();
  const wetFloorMeshes: Array<{ obj: THREE.Object3D; baseGloss: number }> = [];
  root.traverse((obj) => {
    if (typeof obj.userData.__wetFloorBaseGloss === 'number') {
      wetFloorMeshes.push({ obj, baseGloss: obj.userData.__wetFloorBaseGloss });
    }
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
  return ({
    elapsedSec,
    sunDir,
    sunColor,
    skyColor,
    fogColor,
    fogDensity,
    nightFactor,
    sunsetFactor,
    wetness = 0,
  }) => {
    for (let i = 0; i < wetFloorMeshes.length; i++) {
      const entry = wetFloorMeshes[i];
      entry.obj.visible = wetness > 0.03 || entry.baseGloss > 0.02;
    }
    for (let i = 0; i < list.length; i++) {
      const u = list[i].uniforms;
      if (!u) continue;
      if (u.uTime) u.uTime.value = elapsedSec;
      if (u.uSunDir?.value instanceof THREE.Vector3) {
        u.uSunDir.value.copy(sunDir).normalize();
      }
      if (sunColor && u.uSunColor?.value instanceof THREE.Color) {
        u.uSunColor.value.copy(sunColor);
      }
      if (skyColor && u.uSkyColor?.value instanceof THREE.Color) {
        u.uSkyColor.value.copy(skyColor);
      }
      if (fogColor && u.uFogColor?.value instanceof THREE.Color) {
        u.uFogColor.value.copy(fogColor);
      }
      if (fogDensity !== undefined && u.uFogDensity) {
        u.uFogDensity.value = fogDensity;
      }
      if (u.uNightFactor) u.uNightFactor.value = nightFactor;
      if (u.uSunsetFactor) u.uSunsetFactor.value = sunsetFactor;
      if (u.uWetness) u.uWetness.value = wetness;
      if (u.uRainIntensity) u.uRainIntensity.value = wetness;
    }
  };
}
