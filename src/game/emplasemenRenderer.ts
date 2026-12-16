import { Graphics, Text, TextStyle, type Container } from 'pixi.js';
import {
  getBlockDirectionKey,
  getBlockKey,
  getSegmentBlockCount,
  type NetworkSignalSnapshot,
} from '../sim/blockSignaling';
import { getStationPlatformOccupancy, stationHasMapDepot } from '../sim/engine';
import type { GameState, SignalAspect } from '../sim/types';
import {
  DOUBLE_TRACK_LANE_OFFSET,
  EMPLASEMEN_DETAIL_MIN_ZOOM,
  EMPLASEMEN_FULL_DETAIL_ZOOM,
  EMPLASEMEN_SWITCH_BOX_ZOOM,
  emplasemenLocalToWorld,
  getCachedDepoYardLayout,
  getCachedStationEmplasemen,
  getSegmentThroatTrimBounds,
  getSignalAspectColor,
  sampleCubicBezier,
  sampleWeselCurvePoints,
  type CubicBezierCurve2D,
  type DepoYardLayout,
  type StationEmplasemenLayout,
} from './stationEmplasemen2D';
import {
  extractPolylineSubRange,
  getSegmentPolyline,
  isSegmentReversed,
  samplePolylineWithNormal,
} from './trackSpline';
import { renderAnimatedRouteArrows } from './routeArrowsRenderer';

export interface ViewBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Draws a rotated rectangle in station/depo local coordinates onto `g`.
 */
function drawLocalQuad(
  g: Graphics,
  layout: Pick<StationEmplasemenLayout, 'center' | 'cosA' | 'sinA'>,
  alongMin: number,
  alongMax: number,
  acrossMin: number,
  acrossMax: number
): Graphics {
  const p0 = emplasemenLocalToWorld(layout, alongMin, acrossMin);
  const p1 = emplasemenLocalToWorld(layout, alongMax, acrossMin);
  const p2 = emplasemenLocalToWorld(layout, alongMax, acrossMax);
  const p3 = emplasemenLocalToWorld(layout, alongMin, acrossMax);
  return g.poly([p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, p3.x, p3.y]);
}

/**
 * Draws sleeper cross-ties along a straight or diverging track segment between two world points.
 */
function drawSleepersBetween(
  g: Graphics,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  spacing: number,
  halfTieLen: number,
  strokeW: number,
  color: number,
  alpha: number
) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < spacing * 0.6) return;
  const nx = -dy / len;
  const ny = dx / len;
  const steps = Math.min(44, Math.floor(len / spacing));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const cx = ax + dx * t;
    const cy = ay + dy * t;
    g.moveTo(cx - nx * halfTieLen, cy - ny * halfTieLen)
      .lineTo(cx + nx * halfTieLen, cy + ny * halfTieLen);
  }
  g.stroke({ color, width: strokeW, alpha, cap: 'butt' });
}

/**
 * Draws a crisp 3-aspect Indonesian PPKA hooded signal head (Red / Yellow / Green lamps)
 * matching the classic SK / SM signal aesthetic in the Gambir diagram.
 */
function drawThreeAspectSignalHead(
  g: Graphics,
  x: number,
  y: number,
  angle: number,
  aspect: SignalAspect,
  unitSize: number,
  showStopBar: boolean
) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const nx = -sin;
  const ny = cos;

  const halfL = unitSize * 1.42;
  const halfW = unitSize * 0.56;
  // Dark rounded housing polygon aligned along the track
  const c0x = x - cos * halfL - nx * halfW;
  const c0y = y - sin * halfL - ny * halfW;
  const c1x = x + cos * halfL - nx * halfW;
  const c1y = y + sin * halfL - ny * halfW;
  const c2x = x + cos * halfL + nx * halfW;
  const c2y = y + sin * halfL + ny * halfW;
  const c3x = x - cos * halfL + nx * halfW;
  const c3y = y - sin * halfL + ny * halfW;

  g.poly([c0x, c0y, c1x, c1y, c2x, c2y, c3x, c3y])
    .fill({ color: 0x0f172a, alpha: 0.96 })
    .stroke({ color: 0x94a3b8, width: Math.max(0.05, unitSize * 0.16), alpha: 0.9 });

  const lampR = unitSize * 0.34;
  const lampOff = unitSize * 0.82;
  const lamps: Array<{ offset: number; kind: SignalAspect; dimColor: number; litColor: number }> = [
    { offset: -lampOff, kind: 'red', dimColor: 0x451a1a, litColor: 0xef4444 },
    { offset: 0, kind: 'yellow', dimColor: 0x453512, litColor: 0xf59e0b },
    { offset: lampOff, kind: 'green', dimColor: 0x103c22, litColor: 0x22c55e },
  ];

  for (const lamp of lamps) {
    const lx = x + cos * lamp.offset;
    const ly = y + sin * lamp.offset;
    const isLit = aspect === lamp.kind;
    if (isLit) {
      g.circle(lx, ly, lampR * 2.05).fill({ color: lamp.litColor, alpha: 0.32 });
    }
    g.circle(lx, ly, lampR).fill({ color: isLit ? lamp.litColor : lamp.dimColor, alpha: 0.98 });
  }

  // Red stop bar indicator right next to danger Starter Signal (matching Gambir SK-1T..4T reference!)
  if (showStopBar && aspect === 'red') {
    const barShift = unitSize * 1.05;
    const bx = x - nx * barShift;
    const by = y - ny * barShift;
    g.moveTo(bx - cos * halfL * 0.55, by - sin * halfL * 0.55)
      .lineTo(bx + cos * halfL * 0.55, by + sin * halfL * 0.55)
      .stroke({ color: 0xef4444, width: Math.max(0.08, unitSize * 0.28), alpha: 0.95, cap: 'round' });
  }
}

/**
 * Draws a sleek tapered octagonal ballast underlay tightly hugging the station tracks & throat tapers
 * (no harsh opaque rectangular box slicing across incoming tracks or map scenery!).
 */
function drawTaperedBallastFootprint(
  g: Graphics,
  layout: StationEmplasemenLayout
): Graphics {
  const mainLanes = layout.lanes.filter((l) => l.isMainline);
  const topMainAcross = mainLanes[0]?.across ?? 0;
  const botMainAcross = mainLanes[mainLanes.length - 1]?.across ?? 0;
  const throatPad = Math.max(0.45, layout.lanePitch * 0.42);
  const minThroat = topMainAcross - throatPad;
  const maxThroat = botMainAcross + throatPad;

  const xOut = layout.outerThroatHalfLen * 1.01;
  const xMid = Math.max(layout.platformHalfLen * 1.04, layout.innerThroatHalfLen * 0.96);
  const wTop = -layout.totalHalfWidth;
  const wBot = layout.totalHalfWidth;

  const pts = [
    emplasemenLocalToWorld(layout, -xOut, minThroat),
    emplasemenLocalToWorld(layout, -xMid, wTop),
    emplasemenLocalToWorld(layout, xMid, wTop),
    emplasemenLocalToWorld(layout, xOut, minThroat),
    emplasemenLocalToWorld(layout, xOut, maxThroat),
    emplasemenLocalToWorld(layout, xMid, wBot),
    emplasemenLocalToWorld(layout, -xMid, wBot),
    emplasemenLocalToWorld(layout, -xOut, maxThroat),
  ];
  const flat: number[] = [];
  for (const p of pts) flat.push(p.x, p.y);
  return g.poly(flat);
}

/** Samples a cubic Bezier curve into `steps + 1` points and draws a polyline stroke onto `g`. */
function strokeCubicBezier(
  g: Graphics,
  curve: CubicBezierCurve2D,
  steps: number,
  color: number,
  width: number,
  alpha: number
) {
  const n = Math.max(4, steps);
  const p0 = sampleCubicBezier(curve, 0);
  g.moveTo(p0.x, p0.y);
  for (let i = 1; i <= n; i++) {
    const p = sampleCubicBezier(curve, i / n);
    g.lineTo(p.x, p.y);
  }
  g.stroke({ color, width, alpha, cap: 'round', join: 'round' });
}

/** Draws cross-tie sleepers cleanly perpendicular to a cubic Bezier curve. */
function drawSleepersAlongBezier(
  g: Graphics,
  curve: CubicBezierCurve2D,
  spacing: number,
  halfTieLen: number,
  strokeW: number,
  color: number,
  alpha: number
) {
  const chord = Math.hypot(curve.p3.x - curve.p0.x, curve.p3.y - curve.p0.y);
  const steps = Math.min(36, Math.max(3, Math.floor(chord / Math.max(0.16, spacing))));
  for (let i = 1; i < steps; i++) {
    const s = sampleCubicBezier(curve, i / steps);
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    g.moveTo(s.x - nx * halfTieLen, s.y - ny * halfTieLen)
      .lineTo(s.x + nx * halfTieLen, s.y + ny * halfTieLen);
  }
  g.stroke({ color, width: strokeW, alpha, cap: 'butt' });
}

/** Draws cross-tie sleepers cleanly along a sampled polyline array. */
function drawSleepersAlongPoints(
  g: Graphics,
  pts: ReadonlyArray<{ x: number; y: number; angle: number }>,
  spacing: number,
  halfTieLen: number,
  strokeW: number,
  color: number,
  alpha: number
) {
  if (pts.length < 2 || spacing <= 0.05) return;
  let acc = 0;
  let nextMark = spacing * 0.6;
  let drew = false;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 1e-4) continue;
    const nx = -(b.y - a.y) / segLen;
    const ny = (b.x - a.x) / segLen;
    while (nextMark <= acc + segLen) {
      const t = (nextMark - acc) / segLen;
      const cx = a.x + (b.x - a.x) * t;
      const cy = a.y + (b.y - a.y) * t;
      g.moveTo(cx - nx * halfTieLen, cy - ny * halfTieLen)
        .lineTo(cx + nx * halfTieLen, cy + ny * halfTieLen);
      drew = true;
      nextMark += spacing;
    }
    acc += segLen;
  }
  if (drew) {
    g.stroke({ color, width: strokeW, alpha, cap: 'butt' });
  }
}

/**
 * Renders static maximum-zoom PPKA station emplasemens (`PERON`, parallel tracks `I..VI`, smooth S-curve
 * diverging `wesel`, double scissor crossovers, cubic Bezier branch/mainline `throatConnectors`,
 * viewport-culled open-line sleepers, and curved Depo stabling fans) ONLY for stations inside viewport
 * when zoomed near/at max zoom (`cameraScale >= EMPLASEMEN_DETAIL_MIN_ZOOM`).
 */
export function renderVisibleEmplasemens(
  g: Graphics,
  labelHost: Container,
  labelPool: Map<string, Text>,
  labelStyleTrack: TextStyle,
  labelStylePeron: TextStyle,
  state: GameState,
  cameraScale: number,
  isDarkTheme: boolean,
  viewBounds: ViewBounds
) {
  g.clear();
  const usedLabels = new Set<string>();

  // STRICT LOAD OPTIMIZATION: ZERO emplasemen computation or geometry below max-zoom band!
  if (cameraScale < EMPLASEMEN_DETAIL_MIN_ZOOM) {
    for (const lbl of labelPool.values()) lbl.visible = false;
    return;
  }

  const invScale = 1 / Math.max(0.35, cameraScale);
  const fadeAlpha = Math.min(
    1,
    (cameraScale - EMPLASEMEN_DETAIL_MIN_ZOOM) /
      Math.max(1, EMPLASEMEN_FULL_DETAIL_ZOOM - EMPLASEMEN_DETAIL_MIN_ZOOM)
  );
  const showDetailLabels = cameraScale >= EMPLASEMEN_FULL_DETAIL_ZOOM;
  const showSleepers = cameraScale >= EMPLASEMEN_FULL_DETAIL_ZOOM;
  const showSwitchBoxes = cameraScale >= EMPLASEMEN_SWITCH_BOX_ZOOM;

  const padFill = isDarkTheme ? 0x162231 : 0xede8dc;
  const padStroke = isDarkTheme ? 0x334155 : 0xcfc7b6;
  const peronFill = isDarkTheme ? 0x334155 : 0xe5dfd0;
  const peronStroke = isDarkTheme ? 0x64748b : 0x8f8775;
  const ballastCol = isDarkTheme ? 0x1e293b : 0x475569;
  const railBg = isDarkTheme ? 0x0b1220 : 0x1e242b;
  const railMain = isDarkTheme ? 0xe2e8f0 : 0x262d35;
  const railSheen = isDarkTheme ? 0xf8fafc : 0xe2e8f0;
  const weselRail = isDarkTheme ? 0x94a3b8 : 0x57534e;
  const sleeperCol = isDarkTheme ? 0x64748b : 0x94a3b8;
  const catenaryCol = isDarkTheme ? 0x38bdf8 : 0x0284c7;

  const putPooledLabel = (
    key: string,
    text: string,
    x: number,
    y: number,
    rotation: number,
    style: TextStyle,
    scaleMult: number
  ) => {
    usedLabels.add(key);
    let lbl = labelPool.get(key);
    if (!lbl) {
      lbl = new Text({ text, style, resolution: 2 });
      lbl.anchor.set(0.5, 0.5);
      labelHost.addChild(lbl);
      labelPool.set(key, lbl);
    }
    if (lbl.text !== text) lbl.text = text;
    if (lbl.style !== style) lbl.style = style;
    lbl.visible = true;
    lbl.alpha = fadeAlpha;
    lbl.position.set(x, y);
    lbl.rotation = rotation;
    lbl.scale.set(invScale * scaleMult);
  };

  // 0. Viewport-culled open-line concrete/timber sleepers (ONLY on visible segments at max zoom!)
  if (showSleepers) {
    const tieSpacing = Math.max(0.32, 14 * invScale);
    const tieW = Math.max(0.05, 1.3 * invScale);
    for (const seg of Object.values(state.segments)) {
      if (!seg.unlocked) continue;
      const poly = getSegmentPolyline(state, seg);
      if (poly.points.length < 2) continue;
      const pA = poly.points[0];
      const pM = poly.points[Math.floor(poly.points.length * 0.5)];
      const pB = poly.points[poly.points.length - 1];
      const pad = 8;
      if (
        Math.max(pA.x, pM.x, pB.x) < viewBounds.minX - pad ||
        Math.min(pA.x, pM.x, pB.x) > viewBounds.maxX + pad ||
        Math.max(pA.y, pM.y, pB.y) < viewBounds.minY - pad ||
        Math.min(pA.y, pM.y, pB.y) > viewBounds.maxY + pad
      ) {
        continue;
      }
      const { trimStart, trimEnd } = getSegmentThroatTrimBounds(state, seg);
      if (poly.totalLen - trimStart - trimEnd <= 0.35) continue;
      const openPts = extractPolylineSubRange(
        poly,
        trimStart / poly.totalLen,
        (poly.totalLen - trimEnd) / poly.totalLen,
        false,
        0,
        0.55
      );
      const tieHalfLen = seg.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET + 0.34 : 0.40;
      drawSleepersAlongPoints(g, openPts, tieSpacing, tieHalfLen, tieW, sleeperCol, 0.45 * fadeAlpha);
    }
  }

  // 1. Render Passenger Station Emplasemens (ONLY stations inside the zoomed-in viewport!)
  for (const st of Object.values(state.stations)) {
    if (!st.unlocked) continue;
    const layout = getCachedStationEmplasemen(state, st.id);
    if (!layout) continue;

    // Fast frustum culling (includes throat connector span)
    const rPad = layout.outerThroatHalfLen + 4.5;
    if (
      layout.center.x + rPad < viewBounds.minX ||
      layout.center.x - rPad > viewBounds.maxX ||
      layout.center.y + rPad < viewBounds.minY ||
      layout.center.y - rPad > viewBounds.maxY
    ) {
      continue;
    }

    const railOuterW = Math.max(0.24, Math.min(0.40, layout.lanePitch * 0.33));
    const railInnerW = railOuterW * 0.35;

    // A. Smooth C1 Cubic Bezier Throat Connectors (drawn BEFORE station pad/rails so junctions fuse seamlessly!)
    for (const conn of layout.throatConnectors) {
      const ballastW = conn.isDoubleTrack ? 2.28 : 1.12;
      strokeCubicBezier(g, conn.centerCurve, 12, ballastCol, ballastW, 0.94 * fadeAlpha);

      if (showSleepers) {
        drawSleepersAlongBezier(
          g,
          conn.centerCurve,
          Math.max(0.28, railOuterW * 0.85),
          conn.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET + 0.32 : 0.38,
          Math.max(0.04, railOuterW * 0.22),
          sleeperCol,
          0.55 * fadeAlpha
        );
      }

      for (const railCurve of conn.rails) {
        if (conn.isDoubleTrack || layout.isDoubleTrack) {
          strokeCubicBezier(g, railCurve, 12, railBg, Math.max(0.36, railOuterW * 0.95), 0.95 * fadeAlpha);
          strokeCubicBezier(g, railCurve, 12, railSheen, Math.max(0.16, railOuterW * 0.42), 0.92 * fadeAlpha);
        } else {
          strokeCubicBezier(g, railCurve, 12, 0xfde68a, Math.max(0.34, railOuterW * 0.95), 0.95 * fadeAlpha);
        }
      }

      if (conn.isElectrified) {
        strokeCubicBezier(g, conn.centerCurve, 12, catenaryCol, Math.max(0.18, railOuterW * 0.48), 0.65 * fadeAlpha);
      }
    }

    // B. Sleek Tapered Octagonal Ballast Underlay (clean railway yard footprint — zero boxy rectangle!)
    drawTaperedBallastFootprint(g, layout)
      .fill({ color: padFill, alpha: (isDarkTheme ? 0.68 : 0.56) * fadeAlpha })
      .stroke({ color: padStroke, width: Math.max(0.04, 0.7 * invScale), alpha: 0.42 * fadeAlpha });

    // C. Island & Side Platforms (PERON) — crisp concrete slabs with safety trim
    for (const plat of layout.platforms) {
      drawLocalQuad(
        g,
        layout,
        -plat.halfLen,
        plat.halfLen,
        plat.acrossCenter - plat.width * 0.5,
        plat.acrossCenter + plat.width * 0.5
      )
        .fill({ color: peronFill, alpha: 0.96 * fadeAlpha })
        .stroke({ color: peronStroke, width: Math.max(0.04, 0.75 * invScale), alpha: 0.9 * fadeAlpha });

      if (showDetailLabels) {
        // Subtle tactile amber platform edge line
        const edgeA = emplasemenLocalToWorld(layout, -plat.halfLen * 0.88, plat.acrossCenter - plat.width * 0.36);
        const edgeB = emplasemenLocalToWorld(layout, plat.halfLen * 0.88, plat.acrossCenter - plat.width * 0.36);
        g.moveTo(edgeA.x, edgeA.y)
          .lineTo(edgeB.x, edgeB.y)
          .stroke({ color: 0xd97706, width: Math.max(0.03, 0.65 * invScale), alpha: 0.62 * fadeAlpha });

        const pCenter = emplasemenLocalToWorld(layout, 0, plat.acrossCenter);
        putPooledLabel(
          `PER_${st.id}_${plat.id}`,
          'PERON',
          pCenter.x,
          pCenter.y,
          layout.angle,
          labelStylePeron,
          0.62
        );
      }
    }

    // D. Smooth S-Curve Diverging Wesels (Turnouts & Double Scissor Crossovers)
    for (const w of layout.wesels) {
      const curvePts = sampleWeselCurvePoints(layout, w.fromLocal, w.toLocal, 10);
      if (showSleepers) {
        drawSleepersAlongPoints(
          g,
          curvePts,
          Math.max(0.20, railOuterW * 0.75),
          railOuterW * 0.60,
          Math.max(0.04, railOuterW * 0.22),
          sleeperCol,
          0.68 * fadeAlpha
        );
      }
      g.moveTo(curvePts[0].x, curvePts[0].y);
      for (let i = 1; i < curvePts.length; i++) g.lineTo(curvePts[i].x, curvePts[i].y);
      g.stroke({ color: railBg, width: railOuterW * 0.82, alpha: 0.92 * fadeAlpha, cap: 'round', join: 'round' });

      g.moveTo(curvePts[0].x, curvePts[0].y);
      for (let i = 1; i < curvePts.length; i++) g.lineTo(curvePts[i].x, curvePts[i].y);
      g.stroke({ color: weselRail, width: railOuterW * 0.46, alpha: 0.92 * fadeAlpha, cap: 'round', join: 'round' });

      // Compact PPKA switch point box (W1A..W8A) at deepest zoom
      if (showSwitchBoxes) {
        const midPt = curvePts[Math.floor(curvePts.length * 0.5)];
        const boxS = Math.max(0.10, 2.2 * invScale);
        const shiftSign = w.toLocal.across < 0 ? -1 : 1;
        const bx = midPt.x - layout.sinA * (boxS * 1.15 * shiftSign);
        const by = midPt.y + layout.cosA * (boxS * 1.15 * shiftSign);
        g.rect(bx - boxS * 0.5, by - boxS * 0.5, boxS, boxS)
          .fill({ color: 0x1e293b, alpha: 0.92 * fadeAlpha })
          .stroke({ color: 0x94a3b8, width: Math.max(0.025, 0.45 * invScale), alpha: 0.85 * fadeAlpha })
          .moveTo(bx - boxS * 0.28, by)
          .lineTo(bx + boxS * 0.28, by)
          .stroke({ color: 0xf8fafc, width: Math.max(0.03, 0.7 * invScale), alpha: 0.92 * fadeAlpha });
      }
    }

    // E. Parallel Station Tracks (Mainlines extend full throat-to-throat; siding loops span platformHalfLen)
    for (const lane of layout.lanes) {
      const halfSpan = lane.isMainline ? layout.outerThroatHalfLen : lane.platformHalfLen;
      const pStart = emplasemenLocalToWorld(layout, -halfSpan, lane.across);
      const pEnd = emplasemenLocalToWorld(layout, halfSpan, lane.across);

      if (showSleepers) {
        drawSleepersBetween(
          g,
          pStart.x,
          pStart.y,
          pEnd.x,
          pEnd.y,
          Math.max(0.20, railOuterW * 0.78),
          railOuterW * 0.66,
          Math.max(0.04, railOuterW * 0.22),
          sleeperCol,
          0.68 * fadeAlpha
        );
      }

      // Dark ballast/rail bed + crisp steel rail centerline
      g.moveTo(pStart.x, pStart.y)
        .lineTo(pEnd.x, pEnd.y)
        .stroke({ color: railBg, width: railOuterW, alpha: 0.96 * fadeAlpha, cap: 'round' })
        .moveTo(pStart.x, pStart.y)
        .lineTo(pEnd.x, pEnd.y)
        .stroke({
          color: lane.isMainline ? railMain : 0x334155,
          width: railOuterW * 0.70,
          alpha: 0.96 * fadeAlpha,
          cap: 'round',
        })
        .moveTo(pStart.x, pStart.y)
        .lineTo(pEnd.x, pEnd.y)
        .stroke({ color: railSheen, width: railInnerW, alpha: 0.52 * fadeAlpha, cap: 'round' });

      // Roman track numeral (I, II, III, IV, V, VI) centered above track
      if (showDetailLabels) {
        const numPt = emplasemenLocalToWorld(layout, 0, lane.across - layout.lanePitch * 0.20);
        putPooledLabel(
          `TRK_${st.id}_${lane.trackNo}`,
          lane.roman,
          numPt.x,
          numPt.y,
          layout.angle,
          labelStyleTrack,
          0.66
        );
      }
    }

    // F. Clean Unbranded Station Signboard on top edge of emplasemen
    if (showDetailLabels) {
      const signPt = emplasemenLocalToWorld(
        layout,
        -layout.platformHalfLen * 0.35,
        -layout.totalHalfWidth - 0.18
      );
      putPooledLabel(
        `SIGN_${st.id}`,
        `${st.name.toUpperCase()} (${layout.visualTrackCount}J)`,
        signPt.x,
        signPt.y,
        layout.angle,
        labelStyleTrack,
        0.78
      );
    }
  }

  // 2. Render Curved Depo Lead + Multi-Track Depo Stabling Yard Fans (ONLY at max zoom & inside viewport!)
  for (const st of Object.values(state.stations)) {
    if (!st.unlocked || !stationHasMapDepot(st)) continue;
    const depo: DepoYardLayout | null = getCachedDepoYardLayout(state, st.id);
    if (!depo) continue;

    const rPad = depo.sidingHalfLen + depo.throatLen + 6.5;
    if (
      depo.center.x + rPad < viewBounds.minX ||
      depo.center.x - rPad > viewBounds.maxX ||
      depo.center.y + rPad < viewBounds.minY ||
      depo.center.y - rPad > viewBounds.maxY
    ) {
      continue;
    }

    const railW = Math.max(0.18, depo.lanePitch * 0.28);

    // Smooth cubic Bezier Depo lead connecting station throat seamlessly into Depo entry throat!
    strokeCubicBezier(g, depo.leadCurve, 14, 0x0284c7, railW * 1.9, 0.32 * fadeAlpha);
    strokeCubicBezier(g, depo.leadCurve, 14, 0x1e293b, railW * 0.96, 0.94 * fadeAlpha);
    strokeCubicBezier(g, depo.leadCurve, 14, 0x7dd3fc, railW * 0.36, 0.85 * fadeAlpha);

    const halfW = ((depo.sidingCount - 1) * 0.5 + 0.72) * depo.lanePitch;
    const throatAlong = depo.throatSide * (depo.sidingHalfLen + depo.throatLen);
    const fanStartAlong = depo.throatSide * depo.sidingHalfLen;
    const deadEndAlong = -depo.throatSide * depo.sidingHalfLen;

    // Tapered blue-rimmed Depo yard footprint (matching References #1 & #2!)
    const yardPts = [
      emplasemenLocalToWorld(depo, throatAlong, -railW * 1.6),
      emplasemenLocalToWorld(depo, fanStartAlong, -halfW),
      emplasemenLocalToWorld(depo, deadEndAlong * 1.06, -halfW),
      emplasemenLocalToWorld(depo, deadEndAlong * 1.06, halfW),
      emplasemenLocalToWorld(depo, fanStartAlong, halfW),
      emplasemenLocalToWorld(depo, throatAlong, railW * 1.6),
    ];
    const yardFlat: number[] = [];
    for (const yp of yardPts) yardFlat.push(yp.x, yp.y);
    g.poly(yardFlat)
      .fill({ color: isDarkTheme ? 0x0f1f33 : 0xeaf4fc, alpha: 0.88 * fadeAlpha })
      .stroke({ color: 0x0284c7, width: Math.max(0.06, 1.3 * invScale), alpha: 0.82 * fadeAlpha });

    // Smooth S-curve ladder fan branching cleanly from throatLead into D1..DN parallel stabling sidings
    for (let i = 0; i < depo.sidingAcross.length; i++) {
      const ac = depo.sidingAcross[i];
      const fanPts = sampleWeselCurvePoints(
        depo,
        { along: throatAlong, across: 0 },
        { along: fanStartAlong, across: ac },
        8
      );
      g.moveTo(fanPts[0].x, fanPts[0].y);
      for (let k = 1; k < fanPts.length; k++) g.lineTo(fanPts[k].x, fanPts[k].y);
      g.stroke({ color: 0x334155, width: railW * 0.82, alpha: 0.92 * fadeAlpha, cap: 'round', join: 'round' });

      const pIn = emplasemenLocalToWorld(depo, fanStartAlong, ac);
      const pOut = emplasemenLocalToWorld(depo, deadEndAlong, ac);
      g.moveTo(pIn.x, pIn.y)
        .lineTo(pOut.x, pOut.y)
        .stroke({ color: 0x1e293b, width: railW, alpha: 0.95 * fadeAlpha, cap: 'round' })
        .moveTo(pIn.x, pIn.y)
        .lineTo(pOut.x, pOut.y)
        .stroke({ color: 0x93c5fd, width: railW * 0.34, alpha: 0.62 * fadeAlpha, cap: 'round' });

      // Red rail buffer stop at dead-end of siding
      const bA = emplasemenLocalToWorld(depo, deadEndAlong, ac - railW * 0.85);
      const bB = emplasemenLocalToWorld(depo, deadEndAlong, ac + railW * 0.85);
      g.moveTo(bA.x, bA.y)
        .lineTo(bB.x, bB.y)
        .stroke({ color: 0xd9381e, width: Math.max(0.08, railW * 0.58), alpha: 0.96 * fadeAlpha });
    }

    // Blue steel Depo maintenance shed roof covering top siding D1
    const shedAcross = depo.sidingAcross[0];
    drawLocalQuad(
      g,
      depo,
      -depo.sidingHalfLen * 0.62,
      depo.sidingHalfLen * 0.62,
      shedAcross - depo.lanePitch * 0.34,
      shedAcross + depo.lanePitch * 0.34
    )
      .fill({ color: 0x0369a1, alpha: 0.88 * fadeAlpha })
      .stroke({ color: 0xe0f2fe, width: Math.max(0.04, 0.75 * invScale), alpha: 0.9 * fadeAlpha });

    // Dwarf white/blue shunting signal (Sinyal Langsir) at Depo entry throat
    const dwarfPt = emplasemenLocalToWorld(
      depo,
      depo.throatSide * (depo.sidingHalfLen + depo.throatLen * 0.72),
      halfW * 0.42
    );
    g.circle(dwarfPt.x, dwarfPt.y, Math.max(0.08, 1.8 * invScale))
      .fill({ color: 0x0f172a, alpha: 0.95 * fadeAlpha })
      .circle(dwarfPt.x, dwarfPt.y, Math.max(0.05, 1.0 * invScale))
      .fill({ color: 0x38bdf8, alpha: 0.98 * fadeAlpha });
  }

  for (const [k, lbl] of labelPool.entries()) {
    if (!usedLabels.has(k)) lbl.visible = false;
  }
}

/**
 * Renders 60 FPS live signaling visuals automatically by zoom level:
 * 1. Directional block occupancy bars (red for BLB/single-track/held, amber for running directional block)
 * 2. Active diverging wesel blade illumination (highlights switched turnout path in amber/green)
 * 3. Animated directional route-lock chevron arrows (`>>>`) flowing along upcoming blocks & throat turnouts
 * 4. 3-aspect PPKA signals: Intermediate ABS (`BA`), Home Signals (`SM`), and Starter Signals (`SK-1R..NT`)
 * 5. Compact station queue badges when trains are waiting at signals
 */
export function renderDynamicSignalingLayer(
  g: Graphics,
  state: GameState,
  snapshot: NetworkSignalSnapshot,
  cameraScale: number,
  nowMs: number,
  viewBounds: ViewBounds
) {
  g.clear();
  const invScale = 1 / Math.max(0.35, cameraScale);
  const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.006);

  const isEmplasemenDetail = cameraScale >= EMPLASEMEN_DETAIL_MIN_ZOOM;

  // 1. Live Directional Block Occupancy Highlighting (auto-visible from medium zoom >= 1.35x)
  if (cameraScale >= 1.35) {
    const occStrokeW = isEmplasemenDetail
      ? Math.max(0.22, Math.min(0.42, 3.2 * invScale))
      : Math.max(0.28, Math.min(2.2, 3.0 * invScale));
    for (const occ of snapshot.occupiedBlocks.values()) {
      const seg = state.segments[occ.segId];
      if (!seg || !seg.unlocked) continue;
      const poly = getSegmentPolyline(state, seg);
      if (poly.points.length < 2) continue;

      // Viewport culling
      const pA = poly.points[0];
      const pM = poly.points[Math.floor(poly.points.length * 0.5)];
      const pB = poly.points[poly.points.length - 1];
      const pad = 18;
      if (
        Math.max(pA.x, pM.x, pB.x) < viewBounds.minX - pad ||
        Math.min(pA.x, pM.x, pB.x) > viewBounds.maxX + pad ||
        Math.max(pA.y, pM.y, pB.y) < viewBounds.minY - pad ||
        Math.min(pA.y, pM.y, pB.y) > viewBounds.maxY + pad
      ) {
        continue;
      }

      const blockCount = getSegmentBlockCount(seg);
      const reversed = isSegmentReversed(seg, occ.fromStId);
      let startS = (occ.blockIndex / blockCount) * poly.totalLen;
      let endS = ((occ.blockIndex + 1) / blockCount) * poly.totalLen;
      if (isEmplasemenDetail) {
        const { trimStart, trimEnd } = getSegmentThroatTrimBounds(state, seg);
        const fromTrim = reversed ? trimEnd : trimStart;
        const toTrim = reversed ? trimStart : trimEnd;
        startS = Math.max(startS, fromTrim);
        endS = Math.min(endS, Math.max(fromTrim, poly.totalLen - toTrim));
      }
      if (endS - startS <= 0.15) continue;

      const rightOff = seg.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0;
      const pts = extractPolylineSubRange(
        poly,
        startS / Math.max(0.001, poly.totalLen),
        endS / Math.max(0.001, poly.totalLen),
        reversed,
        rightOff,
        isEmplasemenDetail ? 0.55 : 1.4
      );
      if (pts.length < 2) continue;

      const color =
        occ.isBlb || occ.isHeldAtSignal
          ? 0xef4444
          : occ.isRescue
            ? 0xf59e0b
            : !seg.isDoubleTrack
              ? 0xf97316
              : 0xef4444;
      const alpha = occ.isBlb || occ.isHeldAtSignal ? 0.42 + pulse * 0.22 : 0.34;

      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
      g.stroke({ color, width: occStrokeW, alpha, cap: 'round', join: 'round' });
    }
  }

  // 2. Animated Directional Route-Lock Chevron Arrows (`>>>`) fit strictly inside rails
  renderAnimatedRouteArrows(g, state, snapshot.activeRouteLocks, cameraScale, nowMs, viewBounds);

  // 3. Intermediate Automatic Block Signals (ABS) on multi-block double-track segments (`scale >= 1.8`)
  if (cameraScale >= 1.8) {
    const absUnit = Math.max(0.14, Math.min(0.85, 2.2 * invScale));
    for (const seg of Object.values(state.segments)) {
      if (!seg.unlocked || !seg.isDoubleTrack) continue;
      const blockCount = getSegmentBlockCount(seg);
      if (blockCount < 2) continue;
      const poly = getSegmentPolyline(state, seg);
      if (poly.points.length < 2) continue;

      const pA = poly.points[0];
      const pB = poly.points[poly.points.length - 1];
      if (
        Math.max(pA.x, pB.x) < viewBounds.minX - 12 ||
        Math.min(pA.x, pB.x) > viewBounds.maxX + 12 ||
        Math.max(pA.y, pB.y) < viewBounds.minY - 12 ||
        Math.min(pA.y, pB.y) > viewBounds.maxY + 12
      ) {
        continue;
      }

      for (const dirInfo of [
        { dirKey: 'AB' as const, reversed: false },
        { dirKey: 'BA' as const, reversed: true },
      ]) {
        for (let b = 1; b < blockCount; b++) {
          const frac = b / blockCount;
          const s = samplePolylineWithNormal(poly, frac * poly.totalLen, dirInfo.reversed);
          const mastX = s.x + s.nx * (DOUBLE_TRACK_LANE_OFFSET + absUnit * 2.2);
          const mastY = s.y + s.ny * (DOUBLE_TRACK_LANE_OFFSET + absUnit * 2.2);
          const aspect = snapshot.intermediateSignals.get(`${seg.id}:${dirInfo.dirKey}:${b}`) ?? 'green';

          // Subtle insulated block joint bar across the rail
          const railX = s.x + s.nx * DOUBLE_TRACK_LANE_OFFSET;
          const railY = s.y + s.ny * DOUBLE_TRACK_LANE_OFFSET;
          g.moveTo(railX - s.nx * 0.28, railY - s.ny * 0.28)
            .lineTo(railX + s.nx * 0.28, railY + s.ny * 0.28)
            .stroke({ color: 0xf8fafc, width: Math.max(0.06, 0.8 * invScale), alpha: 0.72 });

          if (cameraScale >= EMPLASEMEN_DETAIL_MIN_ZOOM) {
            drawThreeAspectSignalHead(g, mastX, mastY, s.angle, aspect, absUnit, false);
          } else {
            const col = getSignalAspectColor(aspect);
            g.circle(mastX, mastY, absUnit * 1.15)
              .fill({ color: 0x0f172a, alpha: 0.92 })
              .circle(mastX, mastY, absUnit * 0.68)
              .fill({ color: col, alpha: 0.98 });
          }
        }
      }
    }
  }

  // 4. Emplasemen Active Wesel Highlights + 3-Aspect Starter (`SK`) & Home (`SM`) Signals (ONLY at max zoom!)
  if (isEmplasemenDetail) {
    const locksByStation = new Map<string, typeof snapshot.activeRouteLocks>();
    for (const lock of snapshot.activeRouteLocks) {
      if (lock.phase !== 'approaching' && lock.phase !== 'departing' && lock.phase !== 'queued') {
        continue;
      }
      let arr = locksByStation.get(lock.stationId);
      if (!arr) {
        arr = [];
        locksByStation.set(lock.stationId, arr);
      }
      arr.push(lock);
    }

    for (const st of Object.values(state.stations)) {
      if (!st.unlocked) continue;
      const layout = getCachedStationEmplasemen(state, st.id);
      if (!layout) continue;

      const rPad = layout.outerThroatHalfLen + 4.0;
      if (
        layout.center.x + rPad < viewBounds.minX ||
        layout.center.x - rPad > viewBounds.maxX ||
        layout.center.y + rPad < viewBounds.minY ||
        layout.center.y - rPad > viewBounds.maxY
      ) {
        continue;
      }

      const stLocks = locksByStation.get(st.id) ?? [];
      const occPlats = getStationPlatformOccupancy(state.trainsets, st.id);

      // A. Highlight actively lined diverging wesel S-curves & occupied platform tracks!
      for (const lock of stLocks) {
        if (lock.weselState !== 'reverse') continue;
        const col = getSignalAspectColor(lock.aspect);
        for (const w of layout.wesels) {
          if (w.kind !== 'turnout' || w.targetTrackNo !== lock.platformTrack) continue;
          const curvePts = sampleWeselCurvePoints(layout, w.fromLocal, w.toLocal, 10);
          g.moveTo(curvePts[0].x, curvePts[0].y);
          for (let i = 1; i < curvePts.length; i++) g.lineTo(curvePts[i].x, curvePts[i].y);
          g.stroke({
            color: col,
            width: Math.max(0.16, layout.lanePitch * 0.22),
            alpha: 0.92,
            cap: 'round',
            join: 'round',
          });
        }
      }

      // Highlight occupied platform track rails in subtle red/amber
      for (const trackNo of occPlats.keys()) {
        const lane = layout.lanes[(trackNo - 1) % layout.lanes.length];
        if (!lane) continue;
        const a = emplasemenLocalToWorld(layout, -lane.platformHalfLen * 0.92, lane.across);
        const b = emplasemenLocalToWorld(layout, lane.platformHalfLen * 0.92, lane.across);
        g.moveTo(a.x, a.y)
          .lineTo(b.x, b.y)
          .stroke({
            color: 0xef4444,
            width: Math.max(0.15, layout.lanePitch * 0.20),
            alpha: 0.45,
            cap: 'round',
          });
      }

      // B. Resolve left (-along) & right (+along) outgoing/incoming signal aspects from connected segments
      let leftStarter: SignalAspect = 'green';
      let rightStarter: SignalAspect = 'green';
      let leftHome: SignalAspect = 'green';
      let rightHome: SignalAspect = 'green';

      const worstAspect = (a: SignalAspect, b: SignalAspect): SignalAspect =>
        a === 'red' || b === 'red' ? 'red' : a === 'yellow' || b === 'yellow' ? 'yellow' : 'green';

      for (const seg of Object.values(state.segments)) {
        if (!seg.unlocked || (seg.fromId !== st.id && seg.toId !== st.id)) continue;
        const otherId = seg.fromId === st.id ? seg.toId : seg.fromId;
        const otherSt = state.stations[otherId];
        if (!otherSt) continue;
        const poly = getSegmentPolyline(state, seg);
        const rev = seg.toId === st.id;
        const sOut = samplePolylineWithNormal(poly, Math.min(2.5, poly.totalLen * 0.25), rev);
        const dot = (sOut.x - layout.center.x) * layout.cosA + (sOut.y - layout.center.y) * layout.sinA;
        const outDirKey = getBlockDirectionKey(seg, st.id);
        const inDirKey = getBlockDirectionKey(seg, otherId);
        const sAsp = snapshot.starterSignals.get(`${st.id}:${seg.id}:${outDirKey}`) ?? 'green';
        const hAsp = snapshot.homeSignals.get(`${st.id}:${seg.id}:${inDirKey}`) ?? 'green';
        if (dot >= 0) {
          rightStarter = worstAspect(rightStarter, sAsp);
          rightHome = worstAspect(rightHome, hAsp);
        } else {
          leftStarter = worstAspect(leftStarter, sAsp);
          leftHome = worstAspect(leftHome, hAsp);
        }
      }

      // C. Draw 3-Aspect Signal Heads (`SK` Starter & `SM` Home)
      const sigUnit = Math.max(0.09, Math.min(0.28, layout.lanePitch * 0.20));
      const fullThreeLamp = cameraScale >= EMPLASEMEN_FULL_DETAIL_ZOOM;

      for (const sig of layout.signals) {
        const wp = emplasemenLocalToWorld(layout, sig.local.along, sig.local.across);
        let aspect: SignalAspect;
        if (sig.kind === 'home') {
          aspect = sig.end === 'left' ? leftHome : rightHome;
        } else {
          const trackLock = stLocks.find((l) => l.platformTrack === sig.trackNo);
          const dirStarter = sig.end === 'left' ? leftStarter : rightStarter;
          if (trackLock && trackLock.phase === 'queued') {
            aspect = 'red';
          } else if (trackLock && trackLock.phase === 'departing') {
            aspect = trackLock.aspect;
          } else if (sig.trackNo && occPlats.has(sig.trackNo)) {
            const parkedTrain = occPlats.get(sig.trackNo)!;
            aspect =
              parkedTrain.status === 'waiting_signal'
                ? 'red'
                : parkedTrain.status === 'boarding'
                  ? dirStarter
                  : 'red';
          } else {
            aspect = dirStarter;
          }
        }

        if (fullThreeLamp) {
          drawThreeAspectSignalHead(
            g,
            wp.x,
            wp.y,
            layout.angle,
            aspect,
            sigUnit,
            sig.kind === 'starter'
          );
        } else {
          const col = getSignalAspectColor(aspect);
          const dotR = Math.max(0.09, 1.8 * invScale);
          g.circle(wp.x, wp.y, dotR * 1.45)
            .fill({ color: 0x0f172a, alpha: 0.9 })
            .circle(wp.x, wp.y, dotR)
            .fill({ color: col, alpha: 0.98 });
        }
      }
    }
  }

  // 5. Compact Station Signal-Queue Indicator Pulse (visible at ALL zoom levels when >= 1 train is queued!)
  for (const [stId, qCount] of snapshot.stationQueueCounts.entries()) {
    if (qCount <= 0) continue;
    const layout = getCachedStationEmplasemen(state, stId);
    if (!layout) continue;
    const r = (6.2 + pulse * 2.4) * invScale;
    g.circle(layout.center.x, layout.center.y, r)
      .stroke({ color: 0xef4444, width: 1.8 * invScale, alpha: 0.65 + pulse * 0.3 });
  }
}

/**
 * Helper used by `tracksLayer` to render crisp Single Track vs Double Track open-line ballast
 * and parallel dual steel rails.
 * - Below max zoom (`cameraScale < EMPLASEMEN_DETAIL_MIN_ZOOM`): fast end-to-end rendering with zero sleeper cost!
 * - At max zoom (`cameraScale >= EMPLASEMEN_DETAIL_MIN_ZOOM`): trims cleanly at exact station throat connector
 *   boundaries (`trimStart .. totalLen - trimEnd`) so open-line rails hand off seamlessly into each station's
 *   cubic Bezier `throatConnectors` with ZERO lines crossing platforms or colliding sideways at junctions!
 */
export function drawDetailedSegmentTrack(
  g: Graphics,
  state: GameState,
  segId: string,
  railWorldScale: number,
  cameraScale: number,
  isDarkTheme: boolean
) {
  const seg = state.segments[segId];
  if (!seg || !seg.unlocked) return;
  const poly = getSegmentPolyline(state, seg);
  if (poly.points.length < 2) return;

  const isEmplasemenDetail = cameraScale >= EMPLASEMEN_DETAIL_MIN_ZOOM;
  let pts: ReadonlyArray<{ x: number; y: number; nx?: number; ny?: number }> = poly.points;

  if (isEmplasemenDetail) {
    const { trimStart, trimEnd } = getSegmentThroatTrimBounds(state, seg);
    if (poly.totalLen - trimStart - trimEnd <= 0.12) {
      // Ultra-short urban petak is bridged seamlessly end-to-end by both stations' cubic Bezier throatConnectors!
      return;
    }
    pts = extractPolylineSubRange(
      poly,
      trimStart / Math.max(0.001, poly.totalLen),
      (poly.totalLen - trimEnd) / Math.max(0.001, poly.totalLen),
      false,
      0,
      0.55
    );
    if (pts.length < 2) return;
  }

  const doubleGaugeW = 4.4 * railWorldScale;
  const singleGaugeW = 3.0 * railWorldScale;
  const ballastColor = isDarkTheme ? 0x1e293b : 0x475569;

  // Ballast bed
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.stroke({
    color: ballastColor,
    width: seg.isDoubleTrack ? Math.max(2.28, doubleGaugeW) : Math.max(1.12, singleGaugeW),
    cap: 'round',
    join: 'round',
  });

  if (seg.isDoubleTrack) {
    // TWO clearly separated parallel steel rails (±DOUBLE_TRACK_LANE_OFFSET, Indonesian Jalur Kanan)
    const railBedW = Math.max(0.38, 0.92 * railWorldScale);
    const railSheenW = Math.max(0.18, 0.48 * railWorldScale);
    for (const sign of [-1, 1] as const) {
      const off = DOUBLE_TRACK_LANE_OFFSET * sign;
      const offsetX = (i: number): { x: number; y: number } => {
        const pt = pts[i];
        if (typeof pt.nx === 'number' && typeof pt.ny === 'number') {
          return { x: pt.x + pt.nx * off, y: pt.y + pt.ny * off };
        }
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        return { x: pt.x + (-dy / len) * off, y: pt.y + (dx / len) * off };
      };

      const p0 = offsetX(0);
      g.moveTo(p0.x, p0.y);
      for (let i = 1; i < pts.length; i++) {
        const pi = offsetX(i);
        g.lineTo(pi.x, pi.y);
      }
      g.stroke({ color: 0x0f172a, width: railBedW, alpha: 0.88, cap: 'round', join: 'round' });

      g.moveTo(p0.x, p0.y);
      for (let i = 1; i < pts.length; i++) {
        const pi = offsetX(i);
        g.lineTo(pi.x, pi.y);
      }
      g.stroke({ color: 0xf8fafc, width: railSheenW, alpha: 0.92, cap: 'round', join: 'round' });
    }
  } else {
    // SINGLE TRACK: unmistakable single amber-steel rail line centered on narrow ballast
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.stroke({
      color: 0xfde68a,
      width: Math.max(0.36, 1.38 * railWorldScale),
      alpha: 0.94,
      cap: 'round',
      join: 'round',
    });
  }
}

/**
 * Helper to look up whether any block on segment is currently occupied (for tests/inspection).
 */
export function isSegmentAnyBlockOccupied(
  snapshot: NetworkSignalSnapshot,
  segId: string,
  isDoubleTrack: boolean,
  blockCount: number
): boolean {
  const dirs = isDoubleTrack ? (['AB', 'BA'] as const) : (['SINGLE'] as const);
  for (const d of dirs) {
    for (let b = 0; b < blockCount; b++) {
      if (snapshot.occupiedBlocks.has(getBlockKey(segId, d, b))) return true;
    }
  }
  return false;
}
