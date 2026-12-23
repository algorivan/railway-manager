import { geoToIso, type IsoPoint } from './isoProjection';
import type { GameState, TrackSegment } from '../sim/types';

export interface SplineSample {
  x: number;
  y: number;
  angle: number;
}

export interface SplineSampleWithNormal extends SplineSample {
  /** Unit normal pointing to the RIGHT of the travel tangent (in screen coords +y down) */
  nx: number;
  ny: number;
}

export interface PolylineCache {
  points: IsoPoint[];
  cumLen: number[];
  totalLen: number;
}

/**
 * Generates a smooth Cardinal / Catmull-Rom curve passing through all control points.
 * `tension` in [0..1]: 0.0 = tight straight corners, 0.5 = standard Catmull-Rom (default), 1.0 = wide sweeping arc.
 */
function sampleCatmullRom(controls: IsoPoint[], subdivisionsPerSpan = 10, tension = 0.5): IsoPoint[] {
  if (controls.length <= 2) return controls;
  const result: IsoPoint[] = [];
  const scale = Math.max(0, Math.min(1, tension));

  for (let i = 0; i < controls.length - 1; i++) {
    const p0 = controls[Math.max(0, i - 1)];
    const p1 = controls[i];
    const p2 = controls[i + 1];
    const p3 = controls[Math.min(controls.length - 1, i + 2)];

    const m1x = scale * (p2.x - p0.x);
    const m1y = scale * (p2.y - p0.y);
    const m2x = scale * (p3.x - p1.x);
    const m2y = scale * (p3.y - p1.y);

    for (let s = 0; s < subdivisionsPerSpan; s++) {
      const t = s / subdivisionsPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;

      result.push({
        x: h00 * p1.x + h10 * m1x + h01 * p2.x + h11 * m2x,
        y: h00 * p1.y + h10 * m1y + h01 * p2.y + h11 * m2y,
      });
    }
  }
  result.push(controls[controls.length - 1]);
  return result;
}

const segmentCache = new Map<string, PolylineCache>();

/** Invalidates cached segment polylines (all or a specific segment) after Track Editor modifications. */
export function invalidateTrackSplineCache(segId?: string): void {
  if (segId) segmentCache.delete(segId);
  else segmentCache.clear();
}

/**
 * Returns a cached high-resolution smooth isometric polyline for a track segment
 * ordered from seg.fromId -> seg.toId.
 */
export function getSegmentPolyline(state: Pick<GameState, 'stations'>, seg: TrackSegment): PolylineCache {
  const cached = segmentCache.get(seg.id);
  if (cached) return cached;

  const fromSt = state.stations[seg.fromId];
  const toSt = state.stations[seg.toId];
  if (!fromSt || !toSt) {
    return { points: [{ x: 0, y: 0 }], cumLen: [0], totalLen: 0 };
  }

  const pFrom = geoToIso(fromSt.lat, fromSt.lng);
  const pTo = geoToIso(toSt.lat, toSt.lng);
  const straightDist = Math.hypot(pTo.x - pFrom.x, pTo.y - pFrom.y);
  let rawWaypoints = (seg.waypoints ?? []).map(([lat, lng]) => geoToIso(lat, lng));
  // Smooth nearby adjacent stations: collapse noisy multi-waypoint zig-zags into at most 1 clean gentle control point,
  // EXCEPT deliberate urban bypass arcs (e.g. SEG_KPB_AK) or segments explicitly shaped in Track Editor (`preserveWaypoints`)!
  if (
    rawWaypoints.length > 1 &&
    !seg.preserveWaypoints &&
    seg.id !== 'SEG_KPB_AK' &&
    (seg.distanceKm <= 8 || straightDist < 18)
  ) {
    const mid = rawWaypoints[Math.floor(rawWaypoints.length / 2)];
    rawWaypoints = [mid];
  }
  const controls: IsoPoint[] = [pFrom, ...rawWaypoints, pTo];

  const tension = typeof seg.curveTension === 'number' ? seg.curveTension : 0.5;
  const points = sampleCatmullRom(controls, 12, tension);
  const cumLen: number[] = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    cumLen.push(total);
  }

  const built: PolylineCache = { points, cumLen, totalLen: Math.max(1, total) };
  segmentCache.set(seg.id, built);
  return built;
}

/**
 * Samples position and tangent angle along a polyline at arc-length distance `dist`
 * (measured in world pixels from start of polyline). If `reversed` is true, traverses end -> start.
 */
export function samplePolylineAtDistance(
  poly: PolylineCache,
  distFromTravelStart: number,
  reversed: boolean
): SplineSample {
  const clamped = Math.max(0, Math.min(poly.totalLen, distFromTravelStart));
  const targetS = reversed ? poly.totalLen - clamped : clamped;

  const { points, cumLen } = poly;
  if (points.length < 2) return { x: points[0]?.x ?? 0, y: points[0]?.y ?? 0, angle: 0 };

  // Binary search in cumLen
  let lo = 0;
  let hi = cumLen.length - 2;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cumLen[mid] <= targetS && targetS <= cumLen[mid + 1]) {
      lo = mid;
      break;
    }
    if (cumLen[mid] < targetS) lo = mid + 1;
    else hi = mid - 1;
  }
  const idx = Math.max(0, Math.min(points.length - 2, lo));
  const segLen = Math.max(0.0001, cumLen[idx + 1] - cumLen[idx]);
  const localT = (targetS - cumLen[idx]) / segLen;

  const pA = points[idx];
  const pB = points[idx + 1];
  const x = pA.x + (pB.x - pA.x) * localT;
  const y = pA.y + (pB.y - pA.y) * localT;

  const dx = reversed ? pA.x - pB.x : pB.x - pA.x;
  const dy = reversed ? pA.y - pB.y : pB.y - pA.y;
  const angle = Math.atan2(dy, dx);

  return { x, y, angle };
}

/**
 * Samples position, tangent angle, and right-hand unit normal (+90° in screen space where +y is down).
 */
export function samplePolylineWithNormal(
  poly: PolylineCache,
  distFromTravelStart: number,
  reversed: boolean
): SplineSampleWithNormal {
  const s = samplePolylineAtDistance(poly, distFromTravelStart, reversed);
  return {
    ...s,
    nx: -Math.sin(s.angle),
    ny: Math.cos(s.angle),
  };
}

/**
 * Smooth C1 cubic Hermite S-curve ease (value & derivative) for realistic turnout / wesel transitions.
 * Returns { value in [0..1], deriv = d(value)/dt }.
 */
export function sampleSmoothTurnoutEase(t: number): { value: number; deriv: number } {
  const u = Math.max(0, Math.min(1, t));
  return {
    value: u * u * (3 - 2 * u),
    deriv: 6 * u * (1 - u),
  };
}

/**
 * Extracts a sampled sub-polyline between [startFrac, endFrac] along `poly` (in travel direction),
 * shifted laterally by `rightOffset` pixels along the right-hand normal.
 */
export function extractPolylineSubRange(
  poly: PolylineCache,
  startFrac: number,
  endFrac: number,
  reversed: boolean,
  rightOffset = 0,
  stepWorldPx = 2.0
): SplineSampleWithNormal[] {
  const f0 = Math.max(0, Math.min(1, startFrac));
  const f1 = Math.max(f0, Math.min(1, endFrac));
  const s0 = f0 * poly.totalLen;
  const s1 = f1 * poly.totalLen;
  const span = s1 - s0;
  if (span <= 0.01) return [];

  const steps = Math.max(2, Math.min(128, Math.ceil(span / Math.max(0.25, stepWorldPx))));
  const out: SplineSampleWithNormal[] = [];
  for (let i = 0; i <= steps; i++) {
    const dist = s0 + (span * i) / steps;
    const sample = samplePolylineWithNormal(poly, dist, reversed);
    out.push({
      x: sample.x + sample.nx * rightOffset,
      y: sample.y + sample.ny * rightOffset,
      angle: sample.angle,
      nx: sample.nx,
      ny: sample.ny,
    });
  }
  return out;
}

/**
 * Determines whether a segment should be traversed reversed given route endpoints (startStId -> endStId).
 */
export function isSegmentReversed(seg: TrackSegment, startStId: string): boolean {
  return seg.toId === startStId;
}
