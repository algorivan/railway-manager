import { describe, expect, it } from 'vitest';
import {
  computeWorldViewportBounds,
  getBadgeBudgetForLod,
  getCarriageStrideForLod,
  getTrainLodTier,
  isPointInBounds,
  selectVisibleBadgeCandidates,
} from './renderPerf';

describe('renderPerf (60+ active train rendering optimization)', () => {
  it('computes accurate world viewport bounds and performs O(1) point frustum checks', () => {
    const bounds = computeWorldViewportBounds(1000, 500, 2.0, 1200, 800, 100);
    // halfW = 600 / 2 + 100 = 400; halfH = 400 / 2 + 100 = 300
    expect(bounds).toEqual({
      minX: 600,
      maxX: 1400,
      minY: 200,
      maxY: 800,
    });

    expect(isPointInBounds(1000, 500, bounds)).toBe(true);
    expect(isPointInBounds(600, 200, bounds)).toBe(true);
    expect(isPointInBounds(599, 500, bounds)).toBe(false);
    expect(isPointInBounds(1000, 801, bounds)).toBe(false);
  });

  it('switches LOD tiers cleanly across zoom levels for large fleets while keeping full detail for small fleets', () => {
    // Small fleet (<= 18) keeps full visual detail at any zoom
    expect(getTrainLodTier(0.45, 12)).toBe('full');
    expect(getTrainLodTier(0.85, 18)).toBe('full');

    // Large fleet (60 trains) uses 3-tier LOD
    expect(getTrainLodTier(1.5, 60)).toBe('full');
    expect(getTrainLodTier(1.1, 60)).toBe('full');
    expect(getTrainLodTier(0.9, 60)).toBe('compact');
    expect(getTrainLodTier(0.62, 60)).toBe('compact');
    expect(getTrainLodTier(0.5, 60)).toBe('strategic');

    expect(getCarriageStrideForLod('full')).toBe(1);
    expect(getCarriageStrideForLod('compact')).toBe(2);
    expect(getCarriageStrideForLod('strategic')).toBe(0);

    expect(getBadgeBudgetForLod('full')).toBe(32);
    expect(getBadgeBudgetForLod('compact')).toBe(20);
    expect(getBadgeBudgetForLod('strategic')).toBe(0);
  });

  it('always retains selected, followed, and alert badges even under strict 60-train badge budgets', () => {
    const candidates = Array.from({ length: 65 }, (_, idx) => ({
      id: `ka_${String(idx).padStart(2, '0')}`,
      anchorX: idx * 30,
      anchorY: 500,
      priority: idx === 64 ? 0 : idx === 63 || idx === 62 ? 1 : 2,
    }));

    // Strategic budget = 0 normal badges -> still keeps selected (0) + 2 alerts (1)
    const strategicSelection = selectVisibleBadgeCandidates(candidates, 100, 500, 0);
    expect(strategicSelection.map((c) => c.id)).toEqual(['ka_62', 'ka_63', 'ka_64']);

    // Compact budget = 20 normal badges -> keeps all 3 priority + 20 closest to camera center (x=100)
    const compactSelection = selectVisibleBadgeCandidates(candidates, 100, 500, 20);
    expect(compactSelection).toHaveLength(23);
    const ids = new Set(compactSelection.map((c) => c.id));
    expect(ids.has('ka_64')).toBe(true);
    expect(ids.has('ka_63')).toBe(true);
    expect(ids.has('ka_62')).toBe(true);
    // ka_03 is at x=90 (closest to center x=100), ka_60 is at x=1800 (far away)
    expect(ids.has('ka_03')).toBe(true);
    expect(ids.has('ka_60')).toBe(false);
  });
});
