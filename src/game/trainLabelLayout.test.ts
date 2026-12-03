import { describe, expect, it } from 'vitest';
import { resolveTrainLabelPositions, type TrainLabelInput } from './trainLabelLayout';

describe('resolveTrainLabelPositions', () => {
  it('stacks labels cleanly without overlap when multiple trains occupy the same point', () => {
    const inputs: TrainLabelInput[] = [
      { id: 'ts_b', anchorX: 500, anchorY: 300, width: 90, height: 14, priority: 2 },
      { id: 'ts_a', anchorX: 500, anchorY: 300, width: 90, height: 14, priority: 2 },
      { id: 'ts_selected', anchorX: 500, anchorY: 300, width: 90, height: 14, priority: 0 },
    ];

    const placed = resolveTrainLabelPositions(inputs, 1);
    const byId = new Map(placed.map((p) => [p.id, p]));

    const sel = byId.get('ts_selected')!;
    const a = byId.get('ts_a')!;
    const b = byId.get('ts_b')!;

    // Selected train stays closest to the locomotive, others stack strictly above with zero overlap
    expect(sel.y).toBe(291);
    expect(sel.displaced).toBe(false);
    expect(a.y).toBeLessThan(sel.y - 14);
    expect(a.displaced).toBe(true);
    expect(b.y).toBeLessThan(a.y - 14);
    expect(b.displaced).toBe(true);
  });

  it('keeps far-apart train labels at their exact default positions', () => {
    const inputs: TrainLabelInput[] = [
      { id: 'ts_1', anchorX: 100, anchorY: 200, width: 80, height: 14, priority: 2 },
      { id: 'ts_2', anchorX: 400, anchorY: 200, width: 80, height: 14, priority: 2 },
    ];

    const placed = resolveTrainLabelPositions(inputs, 1);
    expect(placed.every((p) => p.y === 191 && !p.displaced)).toBe(true);
  });

  it('scales spacing cleanly with invScale when zoomed in or out', () => {
    const invScale = 0.5;
    const inputs: TrainLabelInput[] = [
      { id: 'ts_1', anchorX: 250, anchorY: 150, width: 45, height: 7, priority: 2 },
      { id: 'ts_2', anchorX: 255, anchorY: 151, width: 45, height: 7, priority: 2 },
    ];

    const placed = resolveTrainLabelPositions(inputs, invScale);
    const first = placed.find((p) => p.id === 'ts_1')!;
    const second = placed.find((p) => p.id === 'ts_2')!;

    expect(first.displaced).toBe(false);
    expect(second.displaced).toBe(true);
    expect(second.y).toBeLessThan(first.y - 7);
  });
});
