/**
 * Level of detail for map lines. A track polyline carries far more points than a zoomed-out screen can show,
 * and PixiJS turns every point, round joint and round cap into triangles that the GPU redraws each frame.
 */

/** Largest distance, in screen pixels, a simplified line may stray from the original. */
const MAX_ERROR_PX = 0.25;
/** Lines up to this many screen pixels wide look the same with flat joints and square caps. */
const THIN_LINE_PX = 4;

interface Point {
  x: number;
  y: number;
}

const cache = new WeakMap<ReadonlyArray<Point>, Map<number, ReadonlyArray<Point>>>();

/** Ramer-Douglas-Peucker: keeps the original point objects, so any normals they carry stay usable. */
export function simplifyPolyline<P extends Point>(points: ReadonlyArray<P>, tolerance: number): P[] {
  const last = points.length - 1;
  if (last < 2) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = keep[last] = 1;
  const pending: Array<[number, number]> = [[0, last]];
  const limitSq = tolerance * tolerance;
  while (pending.length > 0) {
    const [from, to] = pending.pop()!;
    const a = points[from];
    const dx = points[to].x - a.x;
    const dy = points[to].y - a.y;
    const lenSq = dx * dx + dy * dy;
    let worst = -1;
    let worstSq = limitSq;
    for (let i = from + 1; i < to; i++) {
      const px = points[i].x - a.x;
      const py = points[i].y - a.y;
      const t = lenSq > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq)) : 0;
      const distSq = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (distSq > worstSq) {
        worstSq = distSq;
        worst = i;
      }
    }
    if (worst > 0) {
      keep[worst] = 1;
      pending.push([from, worst], [worst, to]);
    }
  }
  return points.filter((_, i) => keep[i] === 1);
}

/** Cached version of a polyline with only the points that are visible at this camera zoom. */
export function getPolylineForZoom<P extends Point>(
  points: ReadonlyArray<P>,
  cameraScale: number
): ReadonlyArray<P> {
  // Rounding the zoom up to a power of two keeps the error within bounds and the cache small
  const level = Math.ceil(Math.log2(Math.max(0.01, cameraScale)));
  let levels = cache.get(points);
  if (!levels) {
    levels = new Map();
    cache.set(points, levels);
  }
  let simplified = levels.get(level);
  if (!simplified) {
    simplified = simplifyPolyline(points, MAX_ERROR_PX / 2 ** level);
    levels.set(level, simplified);
  }
  return simplified as ReadonlyArray<P>;
}

/** Joint and cap style for a line of `width` world units: round only where the eye can tell. */
export function getLineEnds(
  width: number,
  cameraScale: number
): { cap: 'round' | 'square'; join: 'round' | 'bevel' } {
  return width * cameraScale <= THIN_LINE_PX
    ? { cap: 'square', join: 'bevel' }
    : { cap: 'round', join: 'round' };
}
