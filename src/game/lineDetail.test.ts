import { describe, expect, it } from 'vitest';
import { getLineEnds, getPolylineForZoom, simplifyPolyline } from './lineDetail';

const curve = Array.from({ length: 241 }, (_, i) => ({ x: i, y: 30 * Math.sin(i / 40), nx: 0, ny: 1 }));

function distanceToLine(p: { x: number; y: number }, line: ReadonlyArray<{ x: number; y: number }>) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const dx = line[i].x - a.x;
    const dy = line[i].y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy));
  }
  return best;
}

describe('line detail by zoom', () => {
  it.each([0.35, 1.05, 3, 20, 140])('stays within a quarter of a screen pixel at zoom %s', (zoom) => {
    const line = getPolylineForZoom(curve, zoom);
    for (const p of curve) expect(distanceToLine(p, line) * zoom).toBeLessThanOrEqual(0.2501);
  });

  it('drops most points when zoomed out and returns the cached line for the same zoom level', () => {
    const line = getPolylineForZoom(curve, 0.5);
    expect(line.length).toBeLessThan(curve.length / 6);
    expect(getPolylineForZoom(curve, 0.45)).toBe(line);
  });

  it('keeps both ends, sharp corners and the original point objects with their normals', () => {
    const corner = [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }, { x: 10, y: 10 }];
    expect(simplifyPolyline(corner, 0.1)).toEqual([corner[0], corner[2], corner[4]]);
    expect(getPolylineForZoom(curve, 1).every((p) => curve.includes(p))).toBe(true);
    expect(simplifyPolyline([corner[0]], 1)).toEqual([corner[0]]);
  });

  it('keeps a loop that ends where it started', () => {
    const loop = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 0 }];
    expect(simplifyPolyline(loop, 0.1)).toEqual(loop);
  });

  it('uses round joints only for lines wide enough to show them', () => {
    expect(getLineEnds(2, 1)).toEqual({ cap: 'square', join: 'bevel' });
    expect(getLineEnds(2, 5)).toEqual({ cap: 'round', join: 'round' });
  });
});
