import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { fillTabularText } from './canvasFonts';
import { makeWallGlassOpaque, setInteriorStyle } from './interiorParallax';
import { createSharedPbrUniforms, injectPbrEnhancements } from './shaders3D';

type CompiledShader = Parameters<THREE.Material['onBeforeCompile']>[0];

function compile(material: THREE.Material): CompiledShader {
  const lib = THREE.ShaderLib.standard;
  const shader = {
    uniforms: {},
    vertexShader: lib.vertexShader,
    fragmentShader: lib.fragmentShader,
  } as unknown as CompiledShader;
  material.onBeforeCompile(shader, null as never);
  return shader;
}

describe('PBR shader injection', () => {
  it('re-binds cached template materials and their clones to the scene that is open now', () => {
    const firstScene = createSharedPbrUniforms(0);
    const secondScene = createSharedPbrUniforms(8.4);
    const template = new THREE.MeshStandardMaterial();
    injectPbrEnhancements(template, firstScene, { softShadowEdge: true });
    expect(compile(template).uniforms.uIrmNightFactor).toBe(firstScene.uNightFactor);

    injectPbrEnhancements(template, secondScene, { softShadowEdge: true });
    expect(compile(template).uniforms.uIrmNightFactor).toBe(secondScene.uNightFactor);

    const clone = template.clone();
    injectPbrEnhancements(clone, secondScene, { softShadowEdge: true });
    expect(compile(clone).uniforms.uIrmNightFactor).toBe(secondScene.uNightFactor);
  });

  it('fades directional shadows at the shadow-map edge only where requested', () => {
    const shared = createSharedPbrUniforms(0);
    const soft = new THREE.MeshStandardMaterial();
    const studio = new THREE.MeshStandardMaterial();
    injectPbrEnhancements(soft, shared, { softShadowEdge: true });
    injectPbrEnhancements(studio, shared, { fresnelRim: true });
    expect(compile(soft).fragmentShader).toContain('shadowIntensity * irmEdgeFade');
    expect(compile(studio).fragmentShader).not.toContain('irmEdgeFade');
    expect(soft.customProgramCacheKey()).not.toBe(studio.customProgramCacheKey());
  });

  it('gives every interior style its own program', () => {
    const shared = createSharedPbrUniforms(0);
    const keys = (['coach', 'commuter', 'room'] as const).map((interior) => {
      const glass = new THREE.MeshStandardMaterial();
      injectPbrEnhancements(glass, shared, { interior });
      expect(compile(glass).fragmentShader).toContain('totalEmissiveRadiance *= irmInteriorGlow');
      return glass.customProgramCacheKey();
    });
    expect(new Set(keys).size).toBe(3);
  });
});

it('turns wall glass opaque on the low tier but keeps roof lights see-through', () => {
  const makeGlass = () => {
    const glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.5 });
    setInteriorStyle(glass, 'room');
    return glass;
  };
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3, 20), makeGlass());
  const roof = new THREE.Mesh(new THREE.BoxGeometry(30, 1.8, 70), makeGlass());
  const root = new THREE.Group().add(wall, roof);
  makeWallGlassOpaque(root);
  expect(wall.material.transparent).toBe(false);
  expect(roof.material.transparent).toBe(true);
});

it('lays out clock digits on equal cells and restores the alignment', () => {
  const drawn: Array<[string, number]> = [];
  const ctx = {
    textAlign: 'right' as CanvasTextAlign,
    measureText: (text: string) => ({ width: text === '1' ? 4 : text === ':' ? 3 : 10 }),
    fillText: (text: string, x: number) => drawn.push([text, x]),
  } as unknown as CanvasRenderingContext2D;
  fillTabularText(ctx, '11:08', 100, 0);
  expect(drawn).toEqual([
    ['1', 62],
    ['1', 72],
    [':', 78.5],
    ['0', 85],
    ['8', 95],
  ]);
  expect(ctx.textAlign).toBe('right');
});

it('uses only the design.md typefaces in canvas and map text', () => {
  const retired = [['Plus', 'Jakarta', 'Sans'].join(' '), ['JetBrains', 'Mono'].join(' ')];
  for (const dir of ['src/three3d', 'src/game']) {
    const root = resolve(process.cwd(), dir);
    for (const file of readdirSync(root).filter((name) => /\.tsx?$/.test(name))) {
      const source = readFileSync(join(root, file), 'utf8');
      for (const font of retired) expect(source, `${dir}/${file}`).not.toContain(font);
    }
  }
});
