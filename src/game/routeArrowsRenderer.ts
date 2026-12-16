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
  EMPLASEMEN_DETAIL_MIN_ZOOM,
  computeStationSegmentTrimDistance,
  emplasemenLocalToWorld,
  findMatchingThroatConnectorRail,
  getCachedStationEmplasemen,
  getLaneAcrossForPlatformTrack,
  getSegmentThroatTrimBounds,
  getSignalAspectColor,
  mapEmplasemenAcrossToTravelNormal,
  sampleCubicBezier,
  sampleWeselCurvePoints,
} from './stationEmplasemen2D';

export interface RouteArrowSample {
  x: number;
  y: number;
  angle: number;
}

/**
 * Draws a sleek, narrow in-line directional chevron arrow (`>`) centered dead-on `(x, y)`
 * oriented along exact local track tangent `angle` so wings NEVER spill outside the rail!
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
  // Sleek narrow proportions (fit strictly inside rail bed width)
  const tipX = x + cos * size * 0.50;
  const tipY = y + sin * size * 0.50;
  const backX = x - cos * size * 0.42;
  const backY = y - sin * size * 0.42;
  const wingX = -sin * size * 0.36;
  const wingY = cos * size * 0.36;

  g.moveTo(backX + wingX, backY + wingY)
    .lineTo(tipX, tipY)
    .lineTo(backX - wingX, backY - wingY)
    .stroke({ color, width: strokeWidth, alpha, cap: 'round', join: 'round' });
}

/**
 * Samples animated scrolling chevron positions strictly along an arbitrary dense curve polyline `pts`.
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
  if (pts.length < 2 || spacing <= 0.04) return;
  const cumLen: number[] = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    cumLen.push(total);
  }
  if (total < size * 0.7) return;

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

/** Appends a linearly subdivided straight segment in station local space to `out` (deduping shared endpoints). */
function appendLocalStraight(
  out: RouteArrowSample[],
  layout: NonNullable<ReturnType<typeof getCachedStationEmplasemen>>,
  alongA: number,
  acrossA: number,
  alongB: number,
  acrossB: number,
  steps = 4
) {
  const n = Math.max(1, steps);
  const pStart = emplasemenLocalToWorld(layout, alongA, acrossA);
  const pEnd = emplasemenLocalToWorld(layout, alongB, acrossB);
  const ang = Math.atan2(pEnd.y - pStart.y, pEnd.x - pStart.x);
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const pt = {
      x: pStart.x + (pEnd.x - pStart.x) * u,
      y: pStart.y + (pEnd.y - pStart.y) * u,
      angle: ang,
    };
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.01) {
      out.push(pt);
    }
  }
}

/**
 * Builds the exact physical rail arrow path inside a station emplasemen for an approaching, departing,
 * or queued train — tracing the exact cubic Bezier `throatConnector` curve, straight mainline,
 * smooth S-curve diverging wesel (when routing to a side platform), and straight platform track!
 * Arrows NEVER cut straight chords toward the destination station center!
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
  const targetLane =
    layout.lanes[(Math.max(1, lock.platformTrack) - 1) % layout.lanes.length] ?? layout.lanes[0];
  const platAcross = targetLane ? targetLane.across : getLaneAcrossForPlatformTrack(layout, lock.platformTrack);
  const platLen = layout.platformHalfLen;
  const outerLen = layout.outerThroatHalfLen;

  // Resolve exact matching cubic Bezier throat connector rail for this segment & travel lane
  const segReversedFromStation = seg.toId === lock.stationId;
  const probe = samplePolylineWithNormal(poly, Math.min(poly.totalLen * 0.22, 2.5), segReversedFromStation);
  const absDot = Math.min(1, Math.abs(Math.cos(probe.angle) * layout.cosA + Math.sin(probe.angle) * layout.sinA));
  const trimDist = computeStationSegmentTrimDistance(poly.totalLen, outerLen, Math.acos(absDot));
  const sTrimFromSt = samplePolylineWithNormal(poly, trimDist, segReversedFromStation);
  // Approaching train travels TOWARD station (so its right-hand normal is opposite to outward normal from station);
  // departing train travels AWAY from station (so its right-hand normal matches outward normal from station)!
  const laneSignRelativeToOutward = lock.phase === 'approaching' ? -1 : 1;
  const targetSegWorldPt = {
    x: sTrimFromSt.x + sTrimFromSt.nx * mainOff * laneSignRelativeToOutward,
    y: sTrimFromSt.y + sTrimFromSt.ny * mainOff * laneSignRelativeToOutward,
  };
  const matched = findMatchingThroatConnectorRail(layout, lock.segmentId, targetSegWorldPt);

  const out: RouteArrowSample[] = [];

  if (lock.phase === 'approaching') {
    if (matched) {
      const { connector, rail } = matched;
      const endSign = connector.end === 'right' ? 1 : -1;
      // 1. Follow exact cubic Bezier throatConnector curve from open-line trim boundary (`p3`) -> station throat (`p0`)
      const curveSteps = 10;
      for (let i = 0; i <= curveSteps; i++) {
        const t = 1 - i / curveSteps;
        const s = sampleCubicBezier(rail, t);
        out.push({ x: s.x, y: s.y, angle: s.angle + Math.PI });
      }
      // Determine which mainline across (`p0`) the connector delivered us onto
      const throatAcross =
        -(rail.p0.x - layout.center.x) * layout.sinA + (rail.p0.y - layout.center.y) * layout.cosA;
      const divergingWesel = layout.wesels.find(
        (w) => w.kind === 'turnout' && w.end === connector.end && w.targetTrackNo === targetLane.trackNo
      );

      if (divergingWesel) {
        // 2a. Straight mainline throat -> wesel frog (or scissor crossover to parent mainline if opposite side)
        if (Math.abs(throatAcross - divergingWesel.fromLocal.across) > 0.08) {
          const xMidAlong = endSign * ((outerLen + Math.abs(divergingWesel.fromLocal.along)) * 0.5);
          const crossPts = sampleWeselCurvePoints(
            layout,
            { along: endSign * outerLen, across: throatAcross },
            { along: xMidAlong, across: divergingWesel.fromLocal.across },
            6
          );
          for (const pt of crossPts) out.push(pt);
          appendLocalStraight(
            out,
            layout,
            xMidAlong,
            divergingWesel.fromLocal.across,
            divergingWesel.fromLocal.along,
            divergingWesel.fromLocal.across,
            3
          );
        } else {
          appendLocalStraight(
            out,
            layout,
            endSign * outerLen,
            divergingWesel.fromLocal.across,
            divergingWesel.fromLocal.along,
            divergingWesel.fromLocal.across,
            4
          );
        }
        // 2b. Exact S-curve diverging wesel -> side platform track
        const wPts = sampleWeselCurvePoints(layout, divergingWesel.fromLocal, divergingWesel.toLocal, 10);
        for (const pt of wPts) {
          const prev = out[out.length - 1];
          if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.01) out.push(pt);
        }
        // 2c. Straight side platform track to platform center
        appendLocalStraight(out, layout, divergingWesel.toLocal.along, platAcross, 0, platAcross, 4);
      } else {
        // Straight-through mainline: stay dead-straight on the exact mainline lane (NO wesel bend!)
        if (Math.abs(throatAcross - platAcross) > 0.08) {
          const crossPts = sampleWeselCurvePoints(
            layout,
            { along: endSign * outerLen, across: throatAcross },
            { along: endSign * layout.innerThroatHalfLen, across: platAcross },
            6
          );
          for (const pt of crossPts) out.push(pt);
          appendLocalStraight(out, layout, endSign * layout.innerThroatHalfLen, platAcross, 0, platAcross, 5);
        } else {
          appendLocalStraight(out, layout, endSign * outerLen, platAcross, 0, platAcross, 6);
        }
      }
      return out;
    }

    // Fallback when segment is locked / has no connector: follow polyline & smooth turnout ease
    const span = Math.min(poly.totalLen * 0.45, outerLen);
    if (span <= 0.15) return [];
    const steps = 12;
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
    return out;
  }

  if (lock.phase === 'departing') {
    if (matched) {
      const { connector, rail } = matched;
      const endSign = connector.end === 'right' ? 1 : -1;
      const throatAcross =
        -(rail.p0.x - layout.center.x) * layout.sinA + (rail.p0.y - layout.center.y) * layout.cosA;
      const divergingWesel = layout.wesels.find(
        (w) => w.kind === 'turnout' && w.end === connector.end && w.targetTrackNo === targetLane.trackNo
      );

      if (divergingWesel) {
        // 1a. Platform center -> exit end of side platform
        appendLocalStraight(out, layout, 0, platAcross, divergingWesel.toLocal.along, platAcross, 4);
        // 1b. Exact S-curve diverging wesel merging back onto mainline
        const wPts = sampleWeselCurvePoints(layout, divergingWesel.toLocal, divergingWesel.fromLocal, 10);
        for (const pt of wPts) {
          const prev = out[out.length - 1];
          if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.01) out.push(pt);
        }
        // 1c. Mainline frog -> outer throat (or scissor crossover if exiting onto opposite rail)
        if (Math.abs(throatAcross - divergingWesel.fromLocal.across) > 0.08) {
          const xMidAlong = endSign * ((outerLen + Math.abs(divergingWesel.fromLocal.along)) * 0.5);
          appendLocalStraight(
            out,
            layout,
            divergingWesel.fromLocal.along,
            divergingWesel.fromLocal.across,
            xMidAlong,
            divergingWesel.fromLocal.across,
            3
          );
          const crossPts = sampleWeselCurvePoints(
            layout,
            { along: xMidAlong, across: divergingWesel.fromLocal.across },
            { along: endSign * outerLen, across: throatAcross },
            6
          );
          for (const pt of crossPts) out.push(pt);
        } else {
          appendLocalStraight(
            out,
            layout,
            divergingWesel.fromLocal.along,
            divergingWesel.fromLocal.across,
            endSign * outerLen,
            divergingWesel.fromLocal.across,
            4
          );
        }
      } else {
        if (Math.abs(throatAcross - platAcross) > 0.08) {
          appendLocalStraight(out, layout, 0, platAcross, endSign * layout.innerThroatHalfLen, platAcross, 5);
          const crossPts = sampleWeselCurvePoints(
            layout,
            { along: endSign * layout.innerThroatHalfLen, across: platAcross },
            { along: endSign * outerLen, across: throatAcross },
            6
          );
          for (const pt of crossPts) out.push(pt);
        } else {
          appendLocalStraight(out, layout, 0, platAcross, endSign * outerLen, platAcross, 6);
        }
      }

      // 2. Follow exact cubic Bezier throatConnector curve from station throat (`p0`) -> open-line trim boundary (`p3`)
      const curveSteps = 10;
      for (let i = 1; i <= curveSteps; i++) {
        const s = sampleCubicBezier(rail, i / curveSteps);
        out.push(s);
      }
      return out;
    }

    const span = Math.min(poly.totalLen * 0.45, outerLen);
    if (span <= 0.15) return [];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const s = (span * i) / steps;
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
    return out;
  }

  if (lock.phase === 'queued') {
    // Orient queued arrows along the exact platform track pointing toward the ACTUAL exit throat!
    const exitSign = matched
      ? matched.connector.end === 'right'
        ? 1
        : -1
      : (sTrimFromSt.x - layout.center.x) * layout.cosA + (sTrimFromSt.y - layout.center.y) * layout.sinA >= 0
        ? 1
        : -1;
    appendLocalStraight(out, layout, -exitSign * platLen * 0.45, platAcross, exitSign * platLen * 0.45, platAcross, 4);
  }
  return out;
}

/**
 * Renders animated flowing directional arrows (`>>>`) strictly in-line inside each track rail
 * along every active train's upcoming path, reserved wesel throat, and destination platform track.
 * - Strictly sized to fit inside the track width (`fit in line`) at every zoom level.
 * - Follows exact curved track polylines & cubic Bezier throat connectors (NEVER jumps straight to destination!).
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
  const isEmplasemenDetail = cameraScale >= EMPLASEMEN_DETAIL_MIN_ZOOM;
  const phase = (nowMs * 0.0016) % 1;
  const redPulse = 0.45 + 0.45 * Math.sin(nowMs * 0.008);

  // Fit-in-line chevron sizing: strictly bounded so wings ALWAYS stay inside the drawn rail bed!
  const openArrowSize = isEmplasemenDetail
    ? Math.max(0.18, Math.min(0.30, 3.6 * invScale))
    : Math.max(0.24, Math.min(0.72, 3.8 * invScale));
  const openSpacing = openArrowSize * 2.85;
  const openStrokeW = isEmplasemenDetail
    ? Math.max(0.06, Math.min(0.13, 1.45 * invScale))
    : Math.max(0.10, Math.min(0.34, 1.55 * invScale));

  for (const lock of activeRouteLocks) {
    const seg = state.segments[lock.segmentId];
    if (!seg || !seg.unlocked) continue;
    const poly = getSegmentPolyline(state, seg);
    if (poly.points.length < 2) continue;

    // Fast viewport frustum culling (expanded with polyline bounding check via endpoints + midpoint)
    if (viewBounds) {
      const pA = poly.points[0];
      const pM = poly.points[Math.floor(poly.points.length * 0.5)];
      const pB = poly.points[poly.points.length - 1];
      const pad = 16;
      if (
        Math.max(pA.x, pM.x, pB.x) < viewBounds.minX - pad ||
        Math.min(pA.x, pM.x, pB.x) > viewBounds.maxX + pad ||
        Math.max(pA.y, pM.y, pB.y) < viewBounds.minY - pad ||
        Math.min(pA.y, pM.y, pB.y) > viewBounds.maxY + pad
      ) {
        continue;
      }
    }

    const color = getSignalAspectColor(lock.aspect as SignalAspect);
    const alpha = lock.aspect === 'red' ? redPulse : 0.88;

    if (lock.phase === 'running_block') {
      const reversed = isSegmentReversed(seg, lock.fromStId);
      const rightOff = seg.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0;
      const blockEndS = Math.min(1, (lock.blockIndex + 1) / Math.max(1, lock.blockCount)) * poly.totalLen;
      const rawStartS = Math.max(0, lock.progress * poly.totalLen + Math.min(0.35, openArrowSize * 1.1));

      // Keep open-line arrows strictly on the open-line track (stopping cleanly at station throat trim at max zoom
      // and right before station marker dots at regional zoom — NEVER cutting straight into station center!)
      let minOpenS = 0;
      let maxOpenS = Math.max(0, poly.totalLen - 0.65);
      if (isEmplasemenDetail) {
        const { trimStart, trimEnd } = getSegmentThroatTrimBounds(state, seg);
        minOpenS = reversed ? trimEnd : trimStart;
        maxOpenS = Math.max(minOpenS, poly.totalLen - (reversed ? trimStart : trimEnd));
      }

      const startS = Math.max(rawStartS, minOpenS);
      const endS = Math.min(blockEndS, maxOpenS);
      if (endS - startS < openArrowSize * 1.2) continue;

      const pts = extractPolylineSubRange(
        poly,
        startS / Math.max(0.001, poly.totalLen),
        endS / Math.max(0.001, poly.totalLen),
        reversed,
        rightOff,
        Math.min(0.45, Math.max(0.25, openSpacing * 0.4))
      );
      if (pts.length >= 2) {
        g.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
        g.stroke({ color, width: openStrokeW * 1.25, alpha: alpha * 0.26, cap: 'round', join: 'round' });
        drawAnimatedArrowsAlongPoints(g, pts, openSpacing, phase, openArrowSize, color, alpha, openStrokeW);
      }
    } else if (
      isEmplasemenDetail &&
      (lock.phase === 'approaching' || lock.phase === 'departing' || lock.phase === 'queued')
    ) {
      // Max-zoom detailed arrows tracing the exact cubic Bezier throat connector, S-curve wesel & platform rail!
      const throatPts = buildThroatArrowPath(state, lock);
      if (throatPts.length >= 2) {
        const throatSize = Math.max(0.16, Math.min(0.26, openArrowSize * 0.90));
        const throatStrokeW = Math.max(0.05, openStrokeW * 0.92);
        g.moveTo(throatPts[0].x, throatPts[0].y);
        for (let i = 1; i < throatPts.length; i++) g.lineTo(throatPts[i].x, throatPts[i].y);
        g.stroke({ color, width: throatStrokeW * 1.35, alpha: alpha * 0.30, cap: 'round', join: 'round' });
        drawAnimatedArrowsAlongPoints(
          g,
          throatPts,
          throatSize * 2.6,
          phase,
          throatSize,
          color,
          Math.min(1, alpha + 0.08),
          throatStrokeW
        );
      }
    }
  }
}
