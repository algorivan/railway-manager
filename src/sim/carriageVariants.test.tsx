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

  it('renders a unique image-generated side-elevation sprite asset for every carriage variant', () => {
    const expectedSprites: Record<string, string> = {
      K3_STD: '/assets/trains/coach-k3-std-side.png',
      K3_PREM: '/assets/trains/coach-k3-prem-side.png',
      K3_NEWGEN: '/assets/trains/coach-k3-newgen-side.png',
      K1_GEN1: '/assets/trains/coach-k1-gen1-side.png',
      K1_GEN2: '/assets/trains/coach-k1-gen2-side.png',
      K1_EXEC: '/assets/trains/coach-k1-exec-side.png',
      K1_LUXURY: '/assets/trains/coach-k1-luxury-side.png',
      M1_DINING: '/assets/trains/coach-m1-dining-side.png',
      MP_DINING_POWER: '/assets/trains/coach-mp-hybrid-side.png',
      P_POWER: '/assets/trains/coach-p-power-side.png',
    };

    const seenSrcs = new Set<string>();
    for (const [specId, expectedPath] of Object.entries(expectedSprites)) {
      const html = renderToStaticMarkup(
        <RealTrainUnitSvg kind="coach" specId={specId} livery="stainless" compact />
      );
      expect(html).toContain(expectedPath);
      expect(html).toContain('object-fit:contain');
      expect(seenSrcs.has(expectedPath)).toBe(false);
      seenSrcs.add(expectedPath);
    }
    // Confirm no motifLabel remains on any carriage spec
    for (const c of Object.values(CARRIAGE_CATALOG)) {
      expect((c as unknown as Record<string, unknown>).motifLabel).toBeUndefined();
    }
  });
});
