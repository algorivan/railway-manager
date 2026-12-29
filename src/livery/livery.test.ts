import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyLiveryToTrainsetsAction,
  buyTrainsetAction,
  createNewGame,
  deleteCustomLiveryAction,
  duplicateTrainsetAction,
  saveCustomLiveryAction,
  setCompanyLiveryAction,
} from '../sim/engine';
import type { CompanyProfile, CustomLivery, GameState } from '../sim/types';
import { applyLiveryPaint, ensureLiveryUv } from '../three3d/customLiveryTexture';
import { sniffImageType } from './imageStore';
import { exportLiveryFile, LiveryFileError, parseLiveryFile } from './liveryFile';
import {
  createLayer,
  getLiveryRole,
  LAYER_KINDS,
  MAX_LIVERY_LAYERS,
  normalizeLivery,
  resolveLiveryVariant,
} from './model';
import { LIVERY_BANDS } from './painter';
import { LIVERY_PRESETS } from './presets';

const COMPANY: CompanyProfile = {
  name: 'PT Kereta Kustom',
  code: 'KKS',
  primaryColor: '#0064ad',
  accentColor: '#f37021',
  tempoMode: 'realistic',
  startingHub: 'west',
  createdAtRealMs: 1_700_000_000_000,
};

const design = (patch: Partial<CustomLivery> = {}): CustomLivery => ({
  ...normalizeLivery({ id: 'liv_a', name: 'Cakrawala' }),
  layers: [createLayer('sash'), createLayer('text', { text: 'NUSANTARA' })],
  ...patch,
});

describe('livery design', () => {
  it('drops unknown data and clamps numbers', () => {
    const clean = normalizeLivery({
      name: '  <b>x</b>\u0000 ',
      bodyColor: 'url(javascript:1)',
      evil: true,
      layers: [
        { kind: 'stripe', x: 99, h: -4, tilt: Number.NaN, count: 1e9, color: 'red' },
        { kind: 'constructor' },
        { kind: 'image', imageId: '../secret' },
        null,
        ...Array.from({ length: 30 }, () => ({ kind: 'block' })),
      ],
    });
    expect(clean).not.toHaveProperty('evil');
    expect(clean.name).toBe('<b>x</b>');
    expect(clean.bodyColor).toBe('#f8fafc');
    expect(clean.layers).toHaveLength(MAX_LIVERY_LAYERS);
    expect(clean.layers![0]).toMatchObject({ kind: 'stripe', x: 1, h: 0.01, tilt: 0, count: 12, color: '#0064ad' });
    expect(clean.layers!.slice(1).every((l) => l.kind === 'block')).toBe(true);
  });

  it('is unchanged by a second pass', () => {
    const once = normalizeLivery(design({ loco: resolveLiveryVariant(design(), 'loco') }));
    expect(normalizeLivery(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });

  it('turns the patterns of the old editor into layers', () => {
    for (const pattern of ['classic', 'double', 'diagonal', 'wave'] as const) {
      const old = normalizeLivery({ id: 'old', name: 'Old', pattern, operatorText: 'KA' });
      expect(old.layers).toBeUndefined();
      const { layers } = resolveLiveryVariant(old, 'coach');
      expect(layers.length).toBeGreaterThan(1);
      expect(layers[layers.length - 1]).toMatchObject({ kind: 'text', text: 'KA' });
      expect(resolveLiveryVariant(old, 'coach').layers).toBe(layers);
    }
  });

  it('gives locomotives and KRL their own paint only when they have one', () => {
    const own = { bodyColor: '#111111', roofColor: '#222222', finish: 'painted' as const, layers: [] };
    const livery = design({ loco: own });
    expect(resolveLiveryVariant(livery, 'loco')).toBe(own);
    expect(resolveLiveryVariant(livery, 'krl').layers).toBe(livery.layers);
    expect(['CC206', 'BB304', 'KRL_CLI_TC', 'KRL_205_M', 'K1_EXEC', 'GB_BOX'].map(getLiveryRole)).toEqual([
      'loco', 'loco', 'krl', 'krl', 'coach', 'coach',
    ]);
  });

  it('ships presets that survive normalisation', () => {
    for (const preset of LIVERY_PRESETS) {
      const variant = preset.build('#0064ad', '#f37021', 'NUSANTARA');
      const saved = normalizeLivery({ name: preset.label, ...variant });
      expect(saved.layers).toEqual(variant.layers);
      expect(variant.layers.every((l) => LAYER_KINDS[l.kind])).toBe(true);
    }
  });
});

describe('livery files', () => {
  it('reads back what it wrote', async () => {
    const livery = design();
    const { livery: read } = parseLiveryFile(await (await exportLiveryFile(livery)).text());
    expect({ ...read, id: livery.id }).toEqual(livery);
  });

  it('refuses broken, foreign and newer files', () => {
    for (const text of ['{', 'null', '[]', '{"stations":{}}', '{"format":"sepurlivery","version":9,"livery":{}}']) {
      expect(() => parseLiveryFile(text)).toThrow(LiveryFileError);
    }
  });

  it('knows pictures by their bytes', () => {
    const bytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
    expect(sniffImageType(bytes('\x89PNG\r\n'))).toBe('image/png');
    expect(sniffImageType(bytes('RIFF0000WEBP'))).toBe('image/webp');
    expect(sniffImageType(bytes('<svg onload="x">'))).toBeNull();
  });
});

describe('liveries on trainsets', () => {
  const start = (): GameState => {
    let state = createNewGame({ ...COMPANY, gameMode: 'sandbox' });
    state = saveCustomLiveryAction(state, design());
    return state;
  };
  const buy = (state: GameState) =>
    buyTrainsetAction(state, { name: 'Uji', locoSpecId: 'CC201', carriageSpecIds: ['K3_STD'] });
  const newest = (before: GameState, after: GameState) =>
    Object.values(after.trainsets).find((t) => !before.trainsets[t.id])!;

  it('dresses new trainsets in the company livery, and stops when it is deleted', () => {
    const plain = start();
    expect(newest(plain, buy(plain)).customLiveryId).toBeUndefined();
    const branded = setCompanyLiveryAction(plain, 'liv_a');
    const bought = buy(branded);
    expect(newest(branded, bought).customLiveryId).toBe('liv_a');
    expect(bought.cash).toBe(buy(plain).cash);
    const deleted = deleteCustomLiveryAction(bought, 'liv_a');
    expect(deleted.companyLiveryId).toBeNull();
    expect(newest(deleted, buy(deleted)).customLiveryId).toBeUndefined();
    expect(setCompanyLiveryAction(plain, 'unknown')).toBe(plain);
  });

  it('paints, repaints and copies trainsets for free', () => {
    const state = buy(start());
    const ids = Object.keys(state.trainsets);
    const painted = applyLiveryToTrainsetsAction(state, ids, 'liv_a');
    expect(Object.values(painted.trainsets).every((t) => t.customLiveryId === 'liv_a')).toBe(true);
    expect(painted.cash).toBe(state.cash);
    expect(applyLiveryToTrainsetsAction(painted, ids, 'liv_a')).toBe(painted);
    const source = newest(start(), painted);
    expect(newest(painted, duplicateTrainsetAction(painted, source.id, 1)).customLiveryId).toBe('liv_a');
    const factory = applyLiveryToTrainsetsAction(painted, ids, null);
    expect(Object.values(factory.trainsets).every((t) => t.customLiveryId === null)).toBe(true);
  });
});

describe('livery projection', () => {
  it('picks the wall by position, runs front to rear and leaves the first UV set alone', () => {
    const root = new THREE.Group();
    root.position.set(40, 0, -7);
    const geometry = new THREE.BoxGeometry(3, 2, 20);
    const factoryUv = geometry.getAttribute('uv').array.slice();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ name: 'M_K1_Livery' }));
    mesh.position.y = 2.5;
    root.add(mesh);
    ensureLiveryUv(root);

    const uv = geometry.getAttribute('uv1');
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const band = position.getX(i) < 0 ? LIVERY_BANDS.left : LIVERY_BANDS.right;
      expect(uv.getY(i)).toBeGreaterThan(band);
      expect(uv.getY(i)).toBeLessThan(band + LIVERY_BANDS.height);
      expect(uv.getX(i)).toBeCloseTo(position.getZ(i) > 0 ? 0 : 1, 1);
    }
    expect(geometry.getAttribute('uv').array).toEqual(factoryUv);
    ensureLiveryUv(root);
    expect(geometry.getAttribute('uv1')).toBe(uv);
  });

  it('paints walls, doors, cabs and roofs but not glass or bogies', () => {
    const variant = resolveLiveryVariant(design({ roofColor: '#123456' }), 'coach');
    const map = new THREE.Texture();
    const paint = (name: string) => applyLiveryPaint(new THREE.MeshStandardMaterial({ name }), variant, map);
    for (const name of ['M_X_Livery', 'M_X_Door', 'M_X_CabBody']) expect(paint(name)?.map).toBe(map);
    expect(`#${paint('M_X_Roof')!.color.getHexString()}`).toBe('#123456');
    expect(paint('CabinGlass')).toBeNull();
    expect(paint('M_MechSteel')).toBeNull();
  });
});
