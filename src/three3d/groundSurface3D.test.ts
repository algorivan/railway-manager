import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AssetRegistry3D } from './assetRegistry';
import { blurTiling, computeCavityOcclusion, computeRoughness, createSoilMaterial } from './groundSoil3D';
import { choosePlane, createPlanarReflectionUniforms, type ReflectionPlane } from './planarReflection3D';
import { createSharedPbrUniforms, createTropicalWaterShaderMaterial } from './shaders3D';
import { attachScenePbrShaderInjections } from './surfaceGradientAndLighting';

const SIZE = 32;
const field = (at: (x: number, y: number) => number) =>
  Float32Array.from({ length: SIZE * SIZE }, (_, i) => at(i % SIZE, Math.floor(i / SIZE)));

describe('soil texture', () => {
  it('blurs across the edges of the tile', () => {
    const blurred = blurTiling(field((x) => (x === 0 ? 1 : 0)), SIZE, 1);
    expect(blurred[SIZE - 1]).toBeCloseTo(1 / 3);
    expect(blurred[1]).toBeCloseTo(1 / 3);
    expect(blurred[5]).toBeCloseTo(0);
  });

  it('is rougher where the surface is uneven, and keeps the base where it is flat', () => {
    const roughness = computeRoughness(field((x, y) => (x > 16 && (x + y) % 2 === 0 ? 0.1 : 0)), SIZE, 0.5, 9);
    expect(roughness[8 * SIZE + 8]).toBeCloseTo(0.5);
    expect(roughness[8 * SIZE + 24]).toBeGreaterThan(0.8);
  });

  it('shades dips and leaves tops open', () => {
    const occlusion = computeCavityOcclusion(field((x, y) => (Math.hypot(x - 16, y - 16) < 2 ? 0 : 0.5)), SIZE, 2);
    expect(occlusion[16 * SIZE + 16]).toBeLessThan(0.6);
    expect(occlusion[2 * SIZE + 2]).toBeCloseTo(1);
  });
});

describe('planar reflection', () => {
  const ground: ReflectionPlane = { y: 0 };
  const deck: ReflectionPlane = { y: 1, area: [-3, 3, -50, 50] };
  const river: ReflectionPlane = { y: -16, area: [-80, 80, 200, 300], isWater: true };
  const planes = [ground, deck, river];
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  it('mirrors at the level the camera looks at', () => {
    expect(choosePlane(planes, at(0, 3, 20), at(0, 1, 0), 1)).toBe(deck);
    expect(choosePlane(planes, at(20, 3, 20), at(20, 0, 0), 1)).toBe(ground);
    expect(choosePlane(planes, at(0, 30, 180), at(0, -4, 240), 1)).toBe(river);
  });

  it('spares the extra pass in dry weather, except for water', () => {
    expect(choosePlane(planes, at(20, 60, 20), at(20, 0, 0), 0)).toBeNull();
    expect(choosePlane(planes, at(20, 3, 20), at(20, 0, 0), 0, false)).toBeNull();
    expect(choosePlane(planes, at(0, 30, 180), at(0, -4, 240), 0, false)).toBe(river);
  });

  it('is off until a mirror image exists', () => {
    expect(createPlanarReflectionUniforms().uReflectStrength.value).toBe(0);
  });

  it('reaches wet ground and river water only where the mode asks for it', () => {
    const registry = new AssetRegistry3D();
    const water = createTropicalWaterShaderMaterial();
    water.userData.__mirrorWater = true;
    const soil = createSoilMaterial(registry, 'test:soil', '#a89c8a', { grass: 0.5 });
    const root = new THREE.Group();
    root.add(new THREE.Mesh(registry.getBox(1, 1, 1), soil), new THREE.Mesh(registry.getBox(1, 1, 1), water));

    const shared = createSharedPbrUniforms();
    attachScenePbrShaderInjections(root, shared, { enablePlanarReflection: true });
    expect(water.uniforms.uHasReflector).toBe(shared.reflection.uReflectStrength);
    const mirrored = soil.customProgramCacheKey();

    attachScenePbrShaderInjections(root, createSharedPbrUniforms(), { enablePlanarReflection: false });
    expect(soil.customProgramCacheKey()).not.toBe(mirrored);

    const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader, fragmentShader };
    soil.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain('irmPuddle');
    expect(shader.fragmentShader).not.toContain('uIrmReflectMap');
    registry.dispose();
    water.dispose();
  });
});
