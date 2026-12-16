import type { Graphics } from 'pixi.js';
import type { ActiveRouteLock } from '../sim/blockSignaling';
import type { GameState, SignalAspect } from '../sim/types';
import {
  extractPolylineSubRange,
  getSegmentPolyline,
  isSegmentReversed,
  samplePolylineWithNormal,
  sampleSmoothTurnoutEase,
} from './trackSpline';
import {
  DOUBLE_TRACK_LANE_OFFSET,
  emplasemenLocalToWorld,
  getCachedStationEmplasemen,
  getLaneAcrossForPlatformTrack,
  getSignalAspectColor,
  mapEmplasemenAcrossToTravelNormal,
} from './stationEmplasemen2D';

export interface RouteArrowSample {
  x: number;
  y: number;
  angle: number;
}

/**
 * Draws a crisp directional chevron arrow (`>`) at `(x, y)` oriented along `angle`.
 */
function drawChevron(
  g: Graphics,
  x: number,
  y: number,
  angle: number,
  size: number,
  color: number,
  alpha: number,
  strokeWidth: number
) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // Tip forward, two wings swept back at ±135°
  const tipX = x + cos * size * 0.55;
  const tipY = y + sin * size * 0.55;
  const backX = x - cos * size * 0.45;
  const backY = y - sin * size * 0.45;
  const wingX = -sin * size * 0.52;
  const wingY = cos * size * 0.52;

  g.moveTo(backX + wingX, backY + wingY)
    .lineTo(tipX, tipY)
    .lineTo(backX - wingX, backY - wingY)
    .stroke({ color, width: strokeWidth, alpha, cap: 'round', join: 'round' });
}

/**
 * Samples animated scrolling chevron positions along an arbitrary polyline path `pts`.
 */
function drawAnimatedArrowsAlongPoints(
  g: Graphics,
  pts: RouteArrowSample[],
  spacing: number,
  phase01: number,
  size: number,
  color: number,
  alpha: number,
  strokeWidth: number
) {
  if (pts.length < 2 || spacing <= 0.05) return;
  const cumLen: number[] = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    cumLen.push(total);
  }
  if (total < size * 0.8) return;

  let d = phase01 * spacing;
  if (d < size * 0.45) d += spacing * 0.5;
  let segIdx = 0;
  while (d < total - size * 0.35) {
    while (segIdx < cumLen.length - 2 && cumLen[segIdx + 1] < d) segIdx++;
    const segSpan = Math.max(0.0001, cumLen[segIdx + 1] - cumLen[segIdx]);
    const t = (d - cumLen[segIdx]) / segSpan;
    const p0 = pts[segIdx];
    const p1 = pts[segIdx + 1];
    const x = p0.x + (p1.x - p0.x) * t;
    const y = p0.y + (p1.y - p0.y) * t;
    const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    drawChevron(g, x, y, ang, size, color, alpha, strokeWidth);
    d += spacing;
  }
}

/**
 * Builds the exact smooth turnout + platform arrow path inside a station emplasemen
 * for an approaching or departing train (`mainline -> wesel S-curve -> platform track`).
 */
export function buildThroatArrowPath(
  state: GameState,
  lock: ActiveRouteLock
): RouteArrowSample[] {
  const layout = getCachedStationEmplasemen(state, lock.stationId);
  const seg = state.segments[lock.segmentId];
  if (!layout || !seg) return [];

  const poly = getSegmentPolyline(state, seg);
  const reversed = isSegmentReversed(seg, lock.fromStId);
  const mainOff = seg.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0;
  const platAcross = getLaneAcrossForPlatformTrack(layout, lock.platformTrack);

  const throatLen = layout.outerThroatHalfLen;
  const platLen = layout.platformHalfLen;
  const span = Math.min(poly.totalLen * 0.45, throatLen);
  if (span <= 0.15) return [];

  const steps = 12;
  const out: RouteArrowSample[] = [];
  if (lock.phase === 'approaching') {
    // From outer throat (poly.totalLen - span) -> station platform center (poly.totalLen - platLen * 0.1)
    const sStart = Math.max(0, poly.totalLen - span);
    const sEnd = poly.totalLen;
    for (let i = 0; i <= steps; i++) {
      const s = sStart + ((sEnd - sStart) * i) / steps;
      const distToEnd = poly.totalLen - s;
      const base = samplePolylineWithNormal(poly, s, reversed);
      const platShift = mapEmplasemenAcrossToTravelNormal(layout, platAcross, base.angle);
      let shift = mainOff;
      if (distToEnd <= platLen) {
        shift = platShift;
      } else {
        const transSpan = Math.max(0.15, span - platLen);
        const u = 1 - (distToEnd - platLen) / transSpan;
        shift = mainOff + (platShift - mainOff) * sampleSmoothTurnoutEase(u).value;
      }
      out.push({ x: base.x + base.nx * shift, y: base.y + base.ny * shift, angle: base.angle });
    }
  } else if (lock.phase === 'departing') {
    // From platform -> outer exit throat
    const sEnd = span;
    for (let i = 0; i <= steps; i++) {
      const s = (sEnd * i) / steps;
      const base = samplePolylineWithNormal(poly, s, reversed);
      const platShift = mapEmplasemenAcrossToTravelNormal(layout, platAcross, base.angle);
      let shift = platShift;
      if (s > platLen) {
        const transSpan = Math.max(0.15, span - platLen);
        const u = (s - platLen) / transSpan;
        shift = platShift + (mainOff - platShift) * sampleSmoothTurnoutEase(u).value;
      }
      out.push({ x: base.x + base.nx * shift, y: base.y + base.ny * shift, angle: base.angle });
    }
  } else if (lock.phase === 'queued') {
    // Short pulsing red arrows ahead of the queued platform track toward the red starter signal
    const p0 = emplasemenLocalToWorld(layout, -platLen * 0.45, platAcross);
    const p1 = emplasemenLocalToWorld(layout, platLen * 0.45, platAcross);
    const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    out.push({ x: p0.x, y: p0.y, angle: ang }, { x: p1.x, y: p1.y, angle: ang });
  }
  return out;
}

/**
 * Renders animated flowing directional arrows (`>>>`) along every active train's upcoming path,
 * reserved wesel throat, and destination platform track (zero HUD clutter — scales cleanly with zoom!).
 */
export function renderAnimatedRouteArrows(
  g: Graphics,
  state: GameState,
  activeRouteLocks: readonly ActiveRouteLock[],
  cameraScale: number,
  nowMs: number,
  viewBounds?: { minX: number; maxX: number; minY: number; maxY: number }
) {
  if (cameraScale < 1.25 || activeRouteLocks.length === 0) return;

  const invScale = 1 / Math.max(0.35, cameraScale);
  // Flowing animation phase (travels forward smoothly at ~1.6 chevrons/sec)
  const phase = (nowMs * 0.0016) % 1;
  const redPulse = 0.45 + 0.45 * Math.sin(nowMs * 0.008);

  const arrowSize = Math.max(0.36, Math.min(2.6, 5.2 * invScale));
  const arrowSpacing = arrowSize * 2.55;
  const strokeW = Math.max(0.14, Math.min(1.15, 1.85 * invScale));

  for (const lock of activeRouteLocks) {
    const seg = state.segments[lock.segmentId];
    if (!seg || !seg.unlocked) continue;
    const poly = getSegmentPolyline(state, seg);
    if (poly.points.length < 2) continue;

    // Fast viewport frustum culling (skip off-screen segments at deep zoom!)
    if (viewBounds) {
      const pA = poly.points[0];
      const pB = poly.points[poly.points.length - 1];
      const pad = 16;
      if (
        Math.max(pA.x, pB.x) < viewBounds.minX - pad ||
        Math.min(pA.x, pB.x) > viewBounds.maxX + pad ||
        Math.max(pA.y, pB.y) < viewBounds.minY - pad ||
        Math.min(pA.y, pB.y) > viewBounds.maxY + pad
      ) {
        continue;
      }
    }

    const color = getSignalAspectColor(lock.aspect as SignalAspect);
    const alpha = lock.aspect === 'red' ? redPulse : 0.88;

    if (lock.phase === 'running_block') {
      // Draw flowing directional arrows ahead of the locomotive to the end of its current cleared block!
      const reversed = isSegmentReversed(seg, lock.fromStId);
      const rightOff = seg.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0;
      const blockEndFrac = Math.min(1, (lock.blockIndex + 1) / Math.max(1, lock.blockCount));
      const startFrac = Math.min(blockEndFrac, Math.max(0, lock.progress + 0.02));
      if (blockEndFrac - startFrac < 0.03) continue;

      const pts = extractPolylineSubRange(
        poly,
        startFrac,
        blockEndFrac,
        reversed,
        rightOff,
        Math.max(0.45, arrowSpacing * 0.6)
      );
      // Faint glowing route-lock ribbon underneath chevrons
      if (pts.length >= 2) {
        g.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
        g.stroke({ color, width: strokeW * 1.45, alpha: alpha * 0.28, cap: 'round', join: 'round' });
        drawAnimatedArrowsAlongPoints(g, pts, arrowSpacing, phase, arrowSize, color, alpha, strokeW);
      }
    } else if (cameraScale >= 2.6 && (lock.phase === 'approaching' || lock.phase === 'departing')) {
      // Detailed animated arrows curving directly through the wesel onto the reserved platform lane!
      const throatPts = buildThroatArrowPath(state, lock);
      if (throatPts.length >= 2) {
        g.moveTo(throatPts[0].x, throatPts[0].y);
        for (let i = 1; i < throatPts.length; i++) g.lineTo(throatPts[i].x, throatPts[i].y);
        g.stroke({ color, width: strokeW * 1.7, alpha: alpha * 0.34, cap: 'round', join: 'round' });
        drawAnimatedArrowsAlongPoints(
          g,
          throatPts,
          arrowSpacing * 0.82,
          phase,
          arrowSize * 0.92,
          color,
          Math.min(1, alpha + 0.08),
          strokeW
        );
      }
    }
  }
}
