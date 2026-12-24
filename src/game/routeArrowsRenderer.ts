import type { Graphics } from 'pixi.js';
import type { ActiveRouteLock } from '../sim/blockSignaling';
import { isDoubleDoubleTrackSegment } from '../sim/engine';
import type { GameState, SignalAspect } from '../sim/types';
import {
  extractPolylineSubRange,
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
  findStationWeselPath,
  getAlignedSegmentPolyline,
  getCachedStationEmplasemen,
  getDdtLateralPairShift,
  getLaneAcrossForPlatformTrack,
  getSignalAspectColor,
  isRouteUsingManggaraiGroundRamp,
  mapEmplasemenAcrossToTravelNormal,
  resolveStationDeckForSegment,
  sampleWeselLinePoints,
  type EmplasemenDeckFrame,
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
  const tipX = x + cos * size * 0.48;
  const tipY = y + sin * size * 0.48;
  const backX = x - cos * size * 0.40;
  const backY = y - sin * size * 0.40;
  const wingX = -sin * size * 0.34;
  const wingY = cos * size * 0.34;

  g.moveTo(backX + wingX, backY + wingY)
    .lineTo(tipX, tipY)
    .lineTo(backX - wingX, backY - wingY)
    .stroke({ color, width: strokeWidth, alpha, cap: 'round', join: 'round' });
}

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
  if (pts.length < 2 || spacing <= 0.03) return;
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

function appendWorldStraight(
  out: RouteArrowSample[],
  ax: number,
  ay: number,
  bx: number,
  by: number,
  steps = 4
) {
  const n = Math.max(1, steps);
  const ang = Math.atan2(by - ay, bx - ax);
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const pt = { x: ax + (bx - ax) * u, y: ay + (by - ay) * u, angle: ang };
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.005) {
      out.push(pt);
    }
  }
}

function appendLocalStraight(
  out: RouteArrowSample[],
  layout: EmplasemenDeckFrame,
  alongA: number,
  acrossA: number,
  alongB: number,
  acrossB: number,
  steps = 4
) {
  const pStart = emplasemenLocalToWorld(layout, alongA, acrossA);
  const pEnd = emplasemenLocalToWorld(layout, alongB, acrossB);
  appendWorldStraight(out, pStart.x, pStart.y, pEnd.x, pEnd.y, steps);
}

/**
 * Builds the exact physical rail arrow path inside a station emplasemen for an approaching, departing,
 * or queued train — following direct straight throat connectors, straight mainlines, readable straight
 * diverging wesels, and straight passenger platform rails (NEVER cutting across to station center!).
 */
export function buildThroatArrowPath(
  state: GameState,
  lock: ActiveRouteLock
): RouteArrowSample[] {
  const rootLayout = getCachedStationEmplasemen(state, lock.stationId);
  const seg = state.segments[lock.segmentId];
  if (!rootLayout || !seg) return [];

  const lockTrain = state.trainsets[lock.trainId];
  const lockRoute = lockTrain?.routeId ? state.routes[lockTrain.routeId] : null;

  // Manggarai Dedicated Descending Wesel Ramp arrows for Gambir KA Jarak Jauh (`SEG_CKI_MRI` -> Ground Level!)
  if (
    lock.stationId === 'MRI' &&
    lock.segmentId === 'SEG_CKI_MRI' &&
    rootLayout.upperToGroundRamp &&
    rootLayout.upperToGroundRamp.centerPts.length >= 2
  ) {
    if (isRouteUsingManggaraiGroundRamp(lockRoute)) {
      const rampPts = rootLayout.upperToGroundRamp.centerPts;
      if (lock.phase === 'approaching') {
        return rampPts.map((p) => ({
          x: p.x + p.nx * DOUBLE_TRACK_LANE_OFFSET,
          y: p.y + p.ny * DOUBLE_TRACK_LANE_OFFSET,
          angle: p.angle,
        }));
      }
      if (lock.phase === 'departing') {
        return [...rampPts].reverse().map((p) => ({
          x: p.x - p.nx * DOUBLE_TRACK_LANE_OFFSET,
          y: p.y - p.ny * DOUBLE_TRACK_LANE_OFFSET,
          angle: p.angle + Math.PI,
        }));
      }
    }
  }

  const layout = resolveStationDeckForSegment(rootLayout, lock.segmentId, lockRoute);

  const poly = getAlignedSegmentPolyline(state, seg);
  const reversed = isSegmentReversed(seg, lock.fromStId);
  const isDdtLock = isDoubleDoubleTrackSegment(seg);
  const lockIsKrl = lock.dirKey.endsWith('_KRL');
  const passengerLanes = layout.lanes.filter((l) => typeof l.trackNo === 'number');
  const targetLane =
    passengerLanes.find((l) => l.trackNo === lock.platformTrack) ??
    passengerLanes[(Math.max(1, lock.platformTrack) - 1) % Math.max(1, passengerLanes.length)] ??
    layout.lanes[0];
  const platAcross = targetLane ? targetLane.across : getLaneAcrossForPlatformTrack(layout, lock.platformTrack);
  const platLen = layout.platformHalfLen;
  const outerLen = layout.outerThroatHalfLen;

  const segReversedFromStation = seg.toId === lock.stationId;
  const probe = samplePolylineWithNormal(poly, Math.min(poly.totalLen * 0.22, 2.0), segReversedFromStation);
  const absDot = Math.min(1, Math.abs(Math.cos(probe.angle) * layout.cosA + Math.sin(probe.angle) * layout.sinA));
  const trimDist = computeStationSegmentTrimDistance(poly.totalLen, outerLen, Math.acos(absDot));
  const sTrimFromSt = samplePolylineWithNormal(poly, trimDist, segReversedFromStation);
  const laneSignRelativeToOutward = lock.phase === 'approaching' ? -1 : 1;
  const travelNxAtThroat = sTrimFromSt.nx * laneSignRelativeToOutward;
  const travelNyAtThroat = sTrimFromSt.ny * laneSignRelativeToOutward;
  const ddtPairShift = isDdtLock
    ? getDdtLateralPairShift(travelNxAtThroat, travelNyAtThroat, lockIsKrl)
    : 0;
  const mainOff = (seg.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0) + ddtPairShift;
  const targetSegWorldPt = {
    x: sTrimFromSt.x + travelNxAtThroat * mainOff,
    y: sTrimFromSt.y + travelNyAtThroat * mainOff,
  };
  const matched = findMatchingThroatConnectorRail(rootLayout, lock.segmentId, targetSegWorldPt);

  const out: RouteArrowSample[] = [];
  const pushCurve = (pts: RouteArrowSample[]) => {
    for (const pt of pts) {
      const prev = out[out.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.004) out.push(pt);
    }
  };

  if (lock.phase === 'approaching') {
    if (matched) {
      const { connector, rail } = matched;
      const endSign = connector.end === 'right' ? 1 : -1;
      // 1. Direct throat connector from open-line trim (`p1`) -> station throat (`p0`)
      appendWorldStraight(out, rail.p1.x, rail.p1.y, rail.p0.x, rail.p0.y, 4);

      const throatAcross =
        -(rail.p0.x - layout.center.x) * layout.sinA + (rail.p0.y - layout.center.y) * layout.cosA;
      const laneThroatAc =
        connector.end === 'left' ? targetLane.throatLeftAcross : targetLane.throatRightAcross;
      const hasLaneSplay =
        laneThroatAc !== undefined && Math.abs(laneThroatAc - platAcross) > 0.004;
      const weselSteps =
        !hasLaneSplay && Math.abs(throatAcross - platAcross) > 0.035
          ? findStationWeselPath(layout, connector.end, throatAcross, platAcross, targetLane.trackNo)
          : [];

      if (weselSteps.length > 0) {
        const entryStep = weselSteps[0];
        const exitStep = weselSteps[weselSteps.length - 1];
        if (Math.abs(throatAcross - entryStep.outerAc) > 0.025) {
          const xMidAlong = endSign * ((outerLen + entryStep.aOuter) * 0.5);
          pushCurve(
            sampleWeselLinePoints(
              layout,
              { along: endSign * outerLen, across: throatAcross },
              { along: xMidAlong, across: entryStep.outerAc },
              6
            )
          );
          appendLocalStraight(
            out,
            layout,
            xMidAlong,
            entryStep.outerAc,
            endSign * entryStep.aOuter,
            entryStep.outerAc,
            3
          );
        } else {
          appendLocalStraight(
            out,
            layout,
            endSign * outerLen,
            entryStep.outerAc,
            endSign * entryStep.aOuter,
            entryStep.outerAc,
            3
          );
        }
        for (let i = 0; i < weselSteps.length; i++) {
          const st = weselSteps[i];
          if (i > 0) {
            const prevSt = weselSteps[i - 1];
            if (Math.abs(prevSt.aInner - st.aOuter) > 0.01) {
              appendLocalStraight(
                out,
                layout,
                endSign * prevSt.aInner,
                prevSt.innerAc,
                endSign * st.aOuter,
                st.outerAc,
                3
              );
            }
          }
          pushCurve(
            sampleWeselLinePoints(
              layout,
              { along: endSign * st.aOuter, across: st.outerAc },
              { along: endSign * st.aInner, across: st.innerAc },
              6
            )
          );
        }
        appendLocalStraight(out, layout, endSign * exitStep.aInner, platAcross, 0, platAcross, 4);
      } else {
        if (hasLaneSplay && laneThroatAc !== undefined) {
          const splayAnchor = targetLane.splayFromInnerThroat
            ? layout.innerThroatHalfLen
            : targetLane.platformHalfLen;
          const splayTarget = targetLane.splayFromInnerThroat
            ? outerLen
            : layout.innerThroatHalfLen;
          if (Math.abs(throatAcross - laneThroatAc) > 0.025 && outerLen > splayTarget + 0.03) {
            pushCurve(
              sampleWeselLinePoints(
                layout,
                { along: endSign * outerLen, across: throatAcross },
                { along: endSign * splayTarget, across: laneThroatAc },
                6
              )
            );
          } else if (outerLen > splayTarget + 0.01) {
            appendLocalStraight(
              out,
              layout,
              endSign * outerLen,
              laneThroatAc,
              endSign * splayTarget,
              laneThroatAc,
              3
            );
          }
          pushCurve(
            sampleWeselLinePoints(
              layout,
              { along: endSign * splayTarget, across: laneThroatAc },
              { along: endSign * splayAnchor, across: platAcross },
              6
            )
          );
          appendLocalStraight(out, layout, endSign * splayAnchor, platAcross, 0, platAcross, 4);
        } else if (Math.abs(throatAcross - platAcross) > 0.025) {
          pushCurve(
            sampleWeselLinePoints(
              layout,
              { along: endSign * outerLen, across: throatAcross },
              { along: endSign * layout.innerThroatHalfLen, across: platAcross },
              6
            )
          );
          appendLocalStraight(out, layout, endSign * layout.innerThroatHalfLen, platAcross, 0, platAcross, 4);
        } else {
          appendLocalStraight(out, layout, endSign * outerLen, platAcross, 0, platAcross, 6);
        }
      }
      return out;
    }

    const span = Math.min(poly.totalLen * 0.45, outerLen);
    if (span <= 0.1) return [];
    const steps = 10;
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
        const transSpan = Math.max(0.1, span - platLen);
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
      const laneThroatAc =
        connector.end === 'left' ? targetLane.throatLeftAcross : targetLane.throatRightAcross;
      const hasLaneSplay =
        laneThroatAc !== undefined && Math.abs(laneThroatAc - platAcross) > 0.004;
      const weselSteps =
        !hasLaneSplay && Math.abs(throatAcross - platAcross) > 0.035
          ? findStationWeselPath(layout, connector.end, throatAcross, platAcross, targetLane.trackNo)
          : [];

      if (weselSteps.length > 0) {
        const entryStep = weselSteps[0];
        const exitStep = weselSteps[weselSteps.length - 1];
        appendLocalStraight(out, layout, 0, platAcross, endSign * exitStep.aInner, platAcross, 4);
        for (let i = weselSteps.length - 1; i >= 0; i--) {
          const st = weselSteps[i];
          pushCurve(
            sampleWeselLinePoints(
              layout,
              { along: endSign * st.aInner, across: st.innerAc },
              { along: endSign * st.aOuter, across: st.outerAc },
              6
            )
          );
          if (i > 0) {
            const outerSt = weselSteps[i - 1];
            if (Math.abs(st.aOuter - outerSt.aInner) > 0.01) {
              appendLocalStraight(
                out,
                layout,
                endSign * st.aOuter,
                st.outerAc,
                endSign * outerSt.aInner,
                outerSt.innerAc,
                3
              );
            }
          }
        }
        if (Math.abs(throatAcross - entryStep.outerAc) > 0.025) {
          const xMidAlong = endSign * ((outerLen + entryStep.aOuter) * 0.5);
          appendLocalStraight(
            out,
            layout,
            endSign * entryStep.aOuter,
            entryStep.outerAc,
            xMidAlong,
            entryStep.outerAc,
            3
          );
          pushCurve(
            sampleWeselLinePoints(
              layout,
              { along: xMidAlong, across: entryStep.outerAc },
              { along: endSign * outerLen, across: throatAcross },
              6
            )
          );
        } else {
          appendLocalStraight(
            out,
            layout,
            endSign * entryStep.aOuter,
            entryStep.outerAc,
            endSign * outerLen,
            entryStep.outerAc,
            3
          );
        }
      } else {
        if (hasLaneSplay && laneThroatAc !== undefined) {
          const splayAnchor = targetLane.splayFromInnerThroat
            ? layout.innerThroatHalfLen
            : targetLane.platformHalfLen;
          const splayTarget = targetLane.splayFromInnerThroat
            ? outerLen
            : layout.innerThroatHalfLen;
          appendLocalStraight(out, layout, 0, platAcross, endSign * splayAnchor, platAcross, 4);
          pushCurve(
            sampleWeselLinePoints(
              layout,
              { along: endSign * splayAnchor, across: platAcross },
              { along: endSign * splayTarget, across: laneThroatAc },
              6
            )
          );
          if (Math.abs(throatAcross - laneThroatAc) > 0.025 && outerLen > splayTarget + 0.03) {
            pushCurve(
              sampleWeselLinePoints(
                layout,
                { along: endSign * splayTarget, across: laneThroatAc },
                { along: endSign * outerLen, across: throatAcross },
                6
              )
            );
          } else if (outerLen > splayTarget + 0.01) {
            appendLocalStraight(
              out,
              layout,
              endSign * splayTarget,
              laneThroatAc,
              endSign * outerLen,
              laneThroatAc,
              3
            );
          }
        } else if (Math.abs(throatAcross - platAcross) > 0.025) {
          appendLocalStraight(out, layout, 0, platAcross, endSign * layout.innerThroatHalfLen, platAcross, 4);
          pushCurve(
            sampleWeselLinePoints(
              layout,
              { along: endSign * layout.innerThroatHalfLen, across: platAcross },
              { along: endSign * outerLen, across: throatAcross },
              6
            )
          );
        } else {
          appendLocalStraight(out, layout, 0, platAcross, endSign * outerLen, platAcross, 6);
        }
      }

      appendWorldStraight(out, rail.p0.x, rail.p0.y, rail.p1.x, rail.p1.y, 4);
      return out;
    }

    const span = Math.min(poly.totalLen * 0.45, outerLen);
    if (span <= 0.1) return [];
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const s = (span * i) / steps;
      const base = samplePolylineWithNormal(poly, s, reversed);
      const platShift = mapEmplasemenAcrossToTravelNormal(layout, platAcross, base.angle);
      let shift = platShift;
      if (s > platLen) {
        const transSpan = Math.max(0.1, span - platLen);
        const u = (s - platLen) / transSpan;
        shift = platShift + (mainOff - platShift) * sampleSmoothTurnoutEase(u).value;
      }
      out.push({ x: base.x + base.nx * shift, y: base.y + base.ny * shift, angle: base.angle });
    }
    return out;
  }

  if (lock.phase === 'queued') {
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
 * Renders animated flowing directional arrows (`>>>`) strictly in-line inside each track rail.
 * - Sized cleanly to fit inside the 1/3-scale rail width at every zoom level.
 * - Follows exact track polylines & direct straight throat connectors (never jumps straight to destination!).
 */
export function renderAnimatedRouteArrows(
  g: Graphics,
  state: GameState,
  activeRouteLocks: readonly ActiveRouteLock[],
  cameraScale: number,
  nowMs: number,
  viewBounds?: { minX: number; maxX: number; minY: number; maxY: number },
  emplasemenOverlayActive = cameraScale >= EMPLASEMEN_DETAIL_MIN_ZOOM
) {
  if (cameraScale < 1.25 || activeRouteLocks.length === 0) return;

  const invScale = 1 / Math.max(0.35, cameraScale);
  const phase = (nowMs * 0.0016) % 1;
  const redPulse = 0.45 + 0.45 * Math.sin(nowMs * 0.008);

  // Strict fit-in-line sizing inside the 1/3-scale rail gauge (0.18 lane offset!)
  const openArrowSize = emplasemenOverlayActive
    ? Math.max(0.075, Math.min(0.125, 3.0 * invScale))
    : Math.max(0.095, Math.min(0.30, 2.4 * invScale));
  const openSpacing = openArrowSize * 3.0;
  const openStrokeW = emplasemenOverlayActive
    ? Math.max(0.025, Math.min(0.052, 1.3 * invScale))
    : Math.max(0.045, Math.min(0.15, 1.25 * invScale));

  for (const lock of activeRouteLocks) {
    const seg = state.segments[lock.segmentId];
    if (!seg || !seg.unlocked) continue;
    const poly = getAlignedSegmentPolyline(state, seg);
    if (poly.points.length < 2) continue;

    if (viewBounds) {
      const pA = poly.points[0];
      const pM = poly.points[Math.floor(poly.points.length * 0.5)];
      const pB = poly.points[poly.points.length - 1];
      const pad = 12;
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
    const alpha = lock.aspect === 'red' ? redPulse : 0.90;

    if (lock.phase === 'running_block') {
      const reversed = isSegmentReversed(seg, lock.fromStId);
      const isDdtArrow = isDoubleDoubleTrackSegment(seg);
      const midArrow = samplePolylineWithNormal(poly, poly.totalLen * 0.5, reversed);
      const ddtArrowShift = isDdtArrow
        ? getDdtLateralPairShift(midArrow.nx, midArrow.ny, lock.dirKey.endsWith('_KRL'))
        : 0;
      const rightOff = (seg.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0) + ddtArrowShift;
      const blockEndS = Math.min(1, (lock.blockIndex + 1) / Math.max(1, lock.blockCount)) * poly.totalLen;
      const rawStartS = Math.max(0, lock.progress * poly.totalLen + Math.min(0.20, openArrowSize * 1.1));

      let minOpenS = 0;
      let maxOpenS = Math.max(0, poly.totalLen - 0.35);
      if (emplasemenOverlayActive) {
        minOpenS = reversed ? poly.trimEndArc : poly.trimStartArc;
        maxOpenS = Math.max(minOpenS, poly.totalLen - (reversed ? poly.trimStartArc : poly.trimEndArc));
      }

      const startS = Math.max(rawStartS, minOpenS);
      const endS = Math.min(blockEndS, maxOpenS);
      if (endS - startS < openArrowSize * 1.2) continue;

      if (emplasemenOverlayActive && poly.openPts.length >= 2) {
        const aligned = poly.openPts;
        const lockIsKrlOpen = lock.dirKey.endsWith('_KRL');
        const ordered = reversed
          ? [...aligned].reverse().map((p) => {
              const ptOff =
                (seg.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0) +
                (isDdtArrow ? getDdtLateralPairShift(-p.nx, -p.ny, lockIsKrlOpen) : 0);
              return {
                x: p.x - p.nx * ptOff,
                y: p.y - p.ny * ptOff,
                angle: p.angle + Math.PI,
              };
            })
          : aligned.map((p) => {
              const ptOff =
                (seg.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0) +
                (isDdtArrow ? getDdtLateralPairShift(p.nx, p.ny, lockIsKrlOpen) : 0);
              return {
                x: p.x + p.nx * ptOff,
                y: p.y + p.ny * ptOff,
                angle: p.angle,
              };
            });
        // Slice aligned points to [startS..endS] relative to [minOpenS..maxOpenS]
        const spanOpen = Math.max(0.001, maxOpenS - minOpenS);
        const f0 = Math.max(0, Math.min(1, (startS - minOpenS) / spanOpen));
        const f1 = Math.max(f0, Math.min(1, (endS - minOpenS) / spanOpen));
        const i0 = Math.floor(f0 * (ordered.length - 1));
        const i1 = Math.ceil(f1 * (ordered.length - 1));
        const sliced = ordered.slice(i0, Math.min(ordered.length, i1 + 1));
        if (sliced.length >= 2) {
          drawAnimatedArrowsAlongPoints(g, sliced, openSpacing, phase, openArrowSize, color, alpha, openStrokeW);
        }
      } else {
        const pts = extractPolylineSubRange(
          poly,
          startS / Math.max(0.001, poly.totalLen),
          endS / Math.max(0.001, poly.totalLen),
          reversed,
          rightOff,
          Math.min(0.35, Math.max(0.20, openSpacing * 0.4))
        );
        if (pts.length >= 2) {
          g.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
          g.stroke({ color, width: openStrokeW * 1.15, alpha: alpha * 0.24, cap: 'round', join: 'round' });
          drawAnimatedArrowsAlongPoints(g, pts, openSpacing, phase, openArrowSize, color, alpha, openStrokeW);
        }
      }
    } else if (
      emplasemenOverlayActive &&
      (lock.phase === 'approaching' || lock.phase === 'departing' || lock.phase === 'queued')
    ) {
      const throatPts = buildThroatArrowPath(state, lock);
      if (throatPts.length >= 2) {
        const throatSize = Math.max(0.068, Math.min(0.11, openArrowSize * 0.90));
        const throatStrokeW = Math.max(0.024, openStrokeW * 0.90);
        drawAnimatedArrowsAlongPoints(
          g,
          throatPts,
          throatSize * 2.8,
          phase,
          throatSize,
          color,
          Math.min(1, alpha + 0.06),
          throatStrokeW
        );
      }
    }
  }
}
