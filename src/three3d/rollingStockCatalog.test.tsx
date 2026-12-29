import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createNewGame } from '../sim/engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG, MAINTENANCE_RESCUE_CATALOG } from '../sim/javaData';
import { RESEARCH_NODE_MAP } from '../sim/researchTree';
import {
  classifyRollingStockMesh,
  getPreviewCameraPose,
  NON_KRL_25_CATALOG,
  NON_KRL_CATALOG_GROUPS,
  PREVIEW_CAMERA_PRESETS,
} from './rollingStockCatalog';
import { RollingStockPreviewModal } from './RollingStockPreviewModal';

describe('Katalog 25 Varian Non-KRL Indonesia (Vol. 02) & Previewer Three.js', () => {
  it('mencakup tepat 25 pelat non-KRL di 5 kelompok katalog dengan peta R&D yang valid', () => {
    expect(NON_KRL_25_CATALOG).toHaveLength(25);
    expect(NON_KRL_CATALOG_GROUPS).toHaveLength(5);

    const plateNumbers = new Set(NON_KRL_25_CATALOG.map((v) => v.plateNo));
    expect(plateNumbers.size).toBe(25);
    for (let p = 1; p <= 25; p++) {
      expect(plateNumbers.has(p), `Missing Vol.02 plate ${p}`).toBe(true);
    }

    const groupCounts = Object.fromEntries(
      NON_KRL_CATALOG_GROUPS.map((g) => [
        g.id,
        NON_KRL_25_CATALOG.filter((v) => v.group === g.id).length,
      ])
    );
    expect(groupCounts).toEqual({
      penumpang_lama: 7,
      penumpang_newgen: 3,
      kereta_layanan: 5,
      penolong_maintenance: 4,
      lokomotif: 6,
    });

    for (const v of NON_KRL_25_CATALOG) {
      const rdNode = RESEARCH_NODE_MAP[v.rdNodeId];
      expect(rdNode, `Missing R&D node ${v.rdNodeId} for ${v.id}`).toBeDefined();
      const unlocksAll = [
        ...(rdNode.unlocksLocos ?? []),
        ...(rdNode.unlocksCarriages ?? []),
        ...(rdNode.unlocksSpecialUnits ?? []),
      ];
      const playableId = v.canonicalSpecId ?? v.id;
      expect(unlocksAll, `${playableId} not unlocked by R&D node ${v.rdNodeId}`).toContain(playableId);

      if (v.kind === 'loco') {
        expect(LOCO_CATALOG[playableId]).toBeDefined();
      } else if (v.kind === 'coach') {
        expect(CARRIAGE_CATALOG[playableId]).toBeDefined();
      } else {
        expect(MAINTENANCE_RESCUE_CATALOG[playableId]).toBeDefined();
      }
    }
  });

  it('mengklasifikasikan nama mesh GLB secara akurat untuk toggle Atap, Underframe, dan Interior', () => {
    expect(classifyRollingStockMesh('Roof_K3_STD')).toBe('roof');
    expect(classifyRollingStockMesh('Underframe_K3_STD')).toBe('underframe');
    expect(classifyRollingStockMesh('Interior_K3_STD')).toBe('interior');
    expect(classifyRollingStockMesh('Glass_K3_STD')).toBe('glass');
    expect(classifyRollingStockMesh('Body_K3_STD')).toBe('other');
    expect(classifyRollingStockMesh('WorkEquipment_MTT_TAMPER')).toBe('other');
    expect(classifyRollingStockMesh('WheelSet_FrontBogie_0')).toBe('other');
  });

  it('menghasilkan preset kamera Three.js yang sinkron dengan orientasi render Blender', () => {
    expect(PREVIEW_CAMERA_PRESETS.map((p) => p.id)).toEqual([
      'samping_kiri',
      'samping_kanan',
      'ujung_a',
      'ujung_b',
      'atas',
      'bawah',
      'perspektif_34_atas',
      'perspektif_34_bawah',
    ]);

    const left = getPreviewCameraPose('samping_kiri', 20);
    const right = getPreviewCameraPose('samping_kanan', 20);
    const frontA = getPreviewCameraPose('ujung_a', 20);
    const rearB = getPreviewCameraPose('ujung_b', 20);
    const top = getPreviewCameraPose('atas', 20);
    const bottom = getPreviewCameraPose('bawah', 20);

    expect(left.position[0]).toBeGreaterThan(0);
    expect(right.position[0]).toBeLessThan(0);
    expect(frontA.position[2]).toBeGreaterThan(0);
    expect(rearB.position[2]).toBeLessThan(0);
    expect(top.position[1]).toBeGreaterThan(10);
    expect(bottom.position[1]).toBeLessThan(-10);
  });

  it('merender UI RollingStockPreviewModal dengan kontrol kamera, grid, dan toggle Atap/Underframe/Interior', () => {
    const g = createNewGame(
      {
        name: 'Preview Test',
        code: 'PT',
        primaryColor: '#005a9c',
        accentColor: '#ec7d00',
        tempoMode: 'easy',
        startingHub: 'west',
        gameMode: 'career',
        createdAtRealMs: 1000,
      },
      77
    );
    const html = renderToStaticMarkup(
      <RollingStockPreviewModal initialVariantId="K3_STD" game={g} />
    );
    expect(html).toContain('Inspektor 3D Rolling Stock Non-KRL');
    expect(html).toContain('Samping Kiri');
    expect(html).toContain('Samping Kanan');
    expect(html).toContain('Ujung A (Depan)');
    expect(html).toContain('Ujung B (Belakang)');
    expect(html).toContain('Atas');
    expect(html).toContain('Bawah');
    expect(html).toContain('Atap (Roof &amp; HVAC)');
    expect(html).toContain('Underframe &amp; Tangki');
    expect(html).toContain('Interior (Kursi &amp; Kabin)');
    expect(html).toContain('Grid');
  });

  it('memverifikasi berkas .glb (LOD0/1/2), metadata.json, serta aset master lokal (.blend & contact_sheet.png) untuk seluruh 25 varian', () => {
    const root = process.cwd();
    const isCi = Boolean(process.env.CI);
    for (const v of NON_KRL_25_CATALOG) {
      const catDir = resolve(root, 'assets/rolling-stock/catalog', v.slug);
      if (!isCi) {
        expect(existsSync(resolve(catDir, `${v.slug}.blend`)), `Missing .blend for ${v.id}`).toBe(true);
        expect(existsSync(resolve(catDir, 'contact_sheet.png')), `Missing contact_sheet.png for ${v.id}`).toBe(true);
      }
      const metaPath = resolve(catDir, 'metadata.json');
      expect(existsSync(metaPath), `Missing metadata.json for ${v.id}`).toBe(true);
      const meta = JSON.parse(readFileSync(metaPath, 'utf-8')) as {
        glbValidation: { pass: boolean; errors: string[]; sizeKb: number };
      };
      expect(meta.glbValidation.pass, `GLB QA failed for ${v.id}: ${meta.glbValidation.errors.join(', ')}`).toBe(true);
      expect(meta.glbValidation.sizeKb).toBeLessThan(512);

      for (const [rel, limitKb] of [
        [`public/models/rolling_stock/${v.id}.glb`, 512],
        [`public/models/rolling_stock/lod1/${v.id}.glb`, 300],
        [`public/models/rolling_stock/lod2/${v.id}.glb`, 200],
      ] as const) {
        const p = resolve(root, rel);
        expect(existsSync(p), `Missing ${rel}`).toBe(true);
        const buf = readFileSync(p);
        expect(buf.subarray(0, 4).toString('ascii')).toBe('glTF');
        expect(buf.byteLength).toBeLessThan(limitKb * 1024);
      }
    }
  });
});
