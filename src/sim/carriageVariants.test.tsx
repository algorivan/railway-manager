import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { computeConsistMetrics, evaluateContractConsistOrder } from './economy';
import { CARRIAGE_CATALOG } from './javaData';
import { RealTrainUnitSvg } from '../ui/RealTrainUnitSvg';

describe('Carriage Variants, Steel Finishes & Hybrid Dining+Power (MP1)', () => {
  it('provides 3 distinct Economy seat tiers (106 Standar, 80 Premium, 72 New Gen) with unique steel finishes', () => {
    expect(CARRIAGE_CATALOG.K3_STD.seats).toBe(106);
    expect(CARRIAGE_CATALOG.K3_PREM.seats).toBe(80);
    expect(CARRIAGE_CATALOG.K3_NEWGEN.seats).toBe(72);

    expect(CARRIAGE_CATALOG.K3_STD.comfort).toBeLessThan(CARRIAGE_CATALOG.K3_PREM.comfort);
    expect(CARRIAGE_CATALOG.K3_PREM.comfort).toBeLessThan(CARRIAGE_CATALOG.K3_NEWGEN.comfort);

    expect(CARRIAGE_CATALOG.K3_STD.materialFinish).toBe('painted_steel');
    expect(CARRIAGE_CATALOG.K3_PREM.materialFinish).toBe('brushed_stainless');
    expect(CARRIAGE_CATALOG.K3_NEWGEN.materialFinish).toBe('satin_stainless');
  });

  it('supports Hybrid Restorasi + Pembangkit (MP1) supplying both AC power and dining comfort/F&B', () => {
    const mp = CARRIAGE_CATALOG.MP_DINING_POWER;
    expect(mp).toBeDefined();
    expect(mp.role).toBe('dining_power');
    expect(mp.powerKw).toBeGreaterThan(200);

    const metrics = computeConsistMetrics('CC203', [
      'K3_PREM',
      'K3_PREM',
      'K3_NEWGEN',
      'K1_EXEC',
      'MP_DINING_POWER',
    ]);
    expect(metrics.hasDining).toBe(true);
    expect(metrics.hasPowerCar).toBe(true);
    expect(metrics.netPowerKw).toBeGreaterThan(0);
    expect(metrics.economySeats).toBe(80 + 80 + 72);
    expect(metrics.executiveSeats).toBe(50);
    expect(metrics.isValid).toBe(true);

    // Satisfies both requireDiningCar & requirePowerCar in contract consist orders!
    const orderCheck = evaluateContractConsistOrder(
      'CC203',
      ['K3_PREM', 'K3_PREM', 'K1_EXEC', 'MP_DINING_POWER'],
      {
        minEconomyCars: 2,
        minExecutiveCars: 1,
        requireDiningCar: true,
        requirePowerCar: true,
        summary: '2 Eko + 1 Eks + Makan + Pembangkit',
      }
    );
    expect(orderCheck.isCompliant).toBe(true);
  });

  it('renders V2 Blender-derived 3/4 preview and uniform-scale orthographic side WebP sprites for every carriage variant', () => {
    const expectedSlugs: Record<string, string> = {
      K3_STD: 'k3-106',
      K3_PREM: 'k3-80',
      K3_NEWGEN: 'k3-ng-72',
      K1_GEN1: 'k1-gen-1',
      K1_GEN2: 'k1-gen-2',
      K1_EXEC: 'k1-gen-3',
      K1_LUXURY: 'lx-22',
      M1_DINING: 'm1',
      MP_DINING_POWER: 'mp1',
      P_POWER: 'power-car',
    };

    const seenPreviewSrcs = new Set<string>();
    const seenConsistSrcs = new Set<string>();
    for (const [specId, slug] of Object.entries(expectedSlugs)) {
      const expectedPreview = `/assets/trains/v2/${slug}-preview.webp`;
      const expectedConsist = `/assets/trains/v2/${slug}-side-right.webp`;

      const previewHtml = renderToStaticMarkup(
        <RealTrainUnitSvg kind="coach" specId={specId} livery="stainless" compact />
      );
      expect(previewHtml).toContain(expectedPreview);
      expect(previewHtml).toContain('data-view="preview"');
      expect(previewHtml).toContain('object-fit:contain');
      expect(seenPreviewSrcs.has(expectedPreview)).toBe(false);
      seenPreviewSrcs.add(expectedPreview);

      const consistHtml = renderToStaticMarkup(
        <RealTrainUnitSvg kind="coach" specId={specId} livery="stainless" view="consist" />
      );
      expect(consistHtml).toContain(expectedConsist);
      expect(consistHtml).toContain('data-view="consist"');
      expect(consistHtml).toContain('data-ppm="40"');
      expect(seenConsistSrcs.has(expectedConsist)).toBe(false);
      seenConsistSrcs.add(expectedConsist);
    }
    // Confirm no motifLabel remains on any carriage spec
    for (const c of Object.values(CARRIAGE_CATALOG)) {
      expect((c as unknown as Record<string, unknown>).motifLabel).toBeUndefined();
    }

    // Confirm no overlapping/duplicated K1 or K3 tiers remain in playable CARRIAGE_CATALOG
    const ecoIds = Object.values(CARRIAGE_CATALOG).filter((c) => c.role === 'economy').map((c) => c.id);
    const execIds = Object.values(CARRIAGE_CATALOG).filter((c) => c.role === 'executive').map((c) => c.id);
    expect(ecoIds).toEqual(['K3_STD', 'K3_PREM', 'K3_NEWGEN']);
    expect(execIds).toEqual(['K1_GEN1', 'K1_GEN2', 'K1_EXEC']);

    // Confirm monochrome/desaturate CSS filters are completely removed & side-card renders full-box side elevation
    const plainSideCardHtml = renderToStaticMarkup(
      <RealTrainUnitSvg kind="coach" specId="K3_STD" livery="plain" view="side-card" hideBadge />
    );
    expect(plainSideCardHtml).toContain('/assets/trains/v2/k3-106-side-right.webp');
    expect(plainSideCardHtml).toContain('data-view="side-card"');
    expect(plainSideCardHtml).not.toContain('saturate(');
    expect(plainSideCardHtml).not.toContain('grayscale');
    expect(plainSideCardHtml).not.toContain('sepia(');
  });
});
