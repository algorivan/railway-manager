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
  emplasemenLocalToWorld,
  getCachedDepoYardLayout,
  getCachedStationEmplasemen,
  getSignalAspectColor,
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
 * Renders static zoomed-in PPKA station emplasemens (`PERON`, parallel tracks `I..VI`, diverging `wesel`,
 * double scissor crossovers, switch boxes, and distinct Depo stabling fans) for all stations inside viewport.
 * Automatically activates when zoomed in (`cameraScale >= 2.2`) without needing any HUD button or click!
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

  if (cameraScale < 2.2) {
    for (const lbl of labelPool.values()) lbl.visible = false;
    return;
  }

  const invScale = 1 / Math.max(0.35, cameraScale);
  const fadeAlpha = Math.min(1, (cameraScale - 2.2) / 1.1);
  const showDetailLabels = cameraScale >= 5.2;
  const showSleepers = cameraScale >= 4.0;
  const showSwitchBoxes = cameraScale >= 5.6;

  const padFill = isDarkTheme ? 0x162231 : 0xf4f1e8;
  const padStroke = isDarkTheme ? 0x334155 : 0xd6cfc0;
  const peronFill = isDarkTheme ? 0x334155 : 0xd7d1c1;
  const peronStroke = isDarkTheme ? 0x64748b : 0x8f8775;
  const railBg = isDarkTheme ? 0x0b1220 : 0x1e242b;
  const railMain = isDarkTheme ? 0xe2e8f0 : 0x262d35;
  const railSheen = isDarkTheme ? 0xf8fafc : 0xe2e8f0;
  const weselRail = isDarkTheme ? 0x94a3b8 : 0x7a7464;
  const sleeperCol = isDarkTheme ? 0x475569 : 0x9c9484;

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

  // 1. Render Passenger Station Emplasemens (distinct track/peron counts per station class!)
  for (const st of Object.values(state.stations)) {
    if (!st.unlocked) continue;
    const layout = getCachedStationEmplasemen(state, st.id);
    if (!layout) continue;

    // Fast frustum culling
    const rPad = layout.outerThroatHalfLen + 2.5;
    if (
      layout.center.x + rPad < viewBounds.minX ||
      layout.center.x - rPad > viewBounds.maxX ||
      layout.center.y + rPad < viewBounds.minY ||
      layout.center.y - rPad > viewBounds.maxY
    ) {
      continue;
    }

    const railOuterW = Math.max(0.24, Math.min(0.42, layout.lanePitch * 0.34));
    const railInnerW = railOuterW * 0.36;

    // A. Clean Emplasemen Ballast Pad (masks raw underlying center stroke so tracks NEVER cut across PERON!)
    drawLocalQuad(
      g,
      layout,
      -layout.outerThroatHalfLen * 1.03,
      layout.outerThroatHalfLen * 1.03,
      -layout.totalHalfWidth,
      layout.totalHalfWidth
    )
      .fill({ color: padFill, alpha: 0.93 * fadeAlpha })
      .stroke({ color: padStroke, width: Math.max(0.06, 0.8 * invScale), alpha: 0.72 * fadeAlpha });

    // B. Island & Side Platforms (PERON) — distinct count for kecil (1), menengah (2), besar (2-3)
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
        .stroke({ color: peronStroke, width: Math.max(0.05, 0.75 * invScale), alpha: 0.9 * fadeAlpha });

      // Tactile yellow safety dots on platform center edge (clean Gambir detail)
      if (showDetailLabels) {
        const dotR = Math.max(0.04, 0.9 * invScale);
        for (const sgn of [-1, 1] as const) {
          const dPt = emplasemenLocalToWorld(
            layout,
            sgn * plat.halfLen * 0.06,
            plat.acrossCenter - plat.width * 0.38
          );
          g.circle(dPt.x, dPt.y, dotR).fill({ color: 0xd97706, alpha: 0.88 * fadeAlpha });
        }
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

    // C. Diverging Wesel (Turnouts & Double Scissor Crossovers)
    for (const w of layout.wesels) {
      const a = emplasemenLocalToWorld(layout, w.fromLocal.along, w.fromLocal.across);
      const b = emplasemenLocalToWorld(layout, w.toLocal.along, w.toLocal.across);
      if (showSleepers) {
        drawSleepersBetween(
          g,
          a.x,
          a.y,
          b.x,
          b.y,
          Math.max(0.16, railOuterW * 0.7),
          railOuterW * 0.62,
          Math.max(0.04, railOuterW * 0.24),
          sleeperCol,
          0.78 * fadeAlpha
        );
      }
      g.moveTo(a.x, a.y)
        .lineTo(b.x, b.y)
        .stroke({ color: weselRail, width: railOuterW * 0.62, alpha: 0.9 * fadeAlpha, cap: 'round' });

      // Compact PPKA switch point box (W1A..W8A)
      if (showSwitchBoxes) {
        const midX = (a.x + b.x) * 0.5;
        const midY = (a.y + b.y) * 0.5;
        const boxS = Math.max(0.14, 2.2 * invScale);
        const shiftSign = w.toLocal.across < 0 ? -1 : 1;
        const bx = midX - layout.sinA * (boxS * 1.15 * shiftSign);
        const by = midY + layout.cosA * (boxS * 1.15 * shiftSign);
        g.rect(bx - boxS * 0.5, by - boxS * 0.5, boxS, boxS)
          .fill({ color: 0x1e293b, alpha: 0.92 * fadeAlpha })
          .stroke({ color: 0x94a3b8, width: Math.max(0.03, 0.45 * invScale), alpha: 0.85 * fadeAlpha })
          .moveTo(bx - boxS * 0.28, by)
          .lineTo(bx + boxS * 0.28, by)
          .stroke({ color: 0xf8fafc, width: Math.max(0.04, 0.7 * invScale), alpha: 0.92 * fadeAlpha });
      }
    }

    // D. Parallel Station Tracks (Mainlines extend full throat-to-throat; siding loops span platformHalfLen)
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
          Math.max(0.18, railOuterW * 0.75),
          railOuterW * 0.68,
          Math.max(0.04, railOuterW * 0.24),
          sleeperCol,
          0.7 * fadeAlpha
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
          width: railOuterW * 0.72,
          alpha: 0.96 * fadeAlpha,
          cap: 'round',
        })
        .moveTo(pStart.x, pStart.y)
        .lineTo(pEnd.x, pEnd.y)
        .stroke({ color: railSheen, width: railInnerW, alpha: 0.45 * fadeAlpha, cap: 'round' });

      // Roman track numeral (I, II, III, IV, V, VI) centered above track
      if (showDetailLabels) {
        const numPt = emplasemenLocalToWorld(layout, 0, lane.across - layout.lanePitch * 0.22);
        putPooledLabel(
          `TRK_${st.id}_${lane.trackNo}`,
          lane.roman,
          numPt.x,
          numPt.y,
          layout.angle,
          labelStyleTrack,
          0.68
        );
      }
    }

    // E. Clean Unbranded Station Signboard on top edge of emplasemen (zero KAI logo!)
    if (showDetailLabels) {
      const signPt = emplasemenLocalToWorld(
        layout,
        -layout.platformHalfLen * 0.45,
        -layout.totalHalfWidth - 0.12
      );
      putPooledLabel(
        `SIGN_${st.id}`,
        `${st.name.toUpperCase()} (${layout.visualTrackCount}J)`,
        signPt.x,
        signPt.y,
        layout.angle,
        labelStyleTrack,
        0.74
      );
    }
  }

  // 2. Render Distinct Multi-Track Depo Stabling Yard Fans (separate from passenger stations!)
  if (cameraScale >= 2.8) {
    const depoFade = Math.min(1, (cameraScale - 2.8) / 1.1);
    for (const st of Object.values(state.stations)) {
      if (!st.unlocked || !stationHasMapDepot(st)) continue;
      const depo: DepoYardLayout | null = getCachedDepoYardLayout(state, st.id);
      if (!depo) continue;

      const rPad = depo.sidingHalfLen + depo.throatLen + 2.0;
      if (
        depo.center.x + rPad < viewBounds.minX ||
        depo.center.x - rPad > viewBounds.maxX ||
        depo.center.y + rPad < viewBounds.minY ||
        depo.center.y - rPad > viewBounds.maxY
      ) {
        continue;
      }

      const halfW = ((depo.sidingCount - 1) * 0.5 + 0.75) * depo.lanePitch;
      // Gravel stabling yard apron
      drawLocalQuad(
        g,
        depo,
        -(depo.sidingHalfLen + depo.throatLen),
        depo.sidingHalfLen * 1.08,
        -halfW,
        halfW
      )
        .fill({ color: isDarkTheme ? 0x0f1f33 : 0xe2e8f0, alpha: 0.92 * depoFade })
        .stroke({ color: 0x0284c7, width: Math.max(0.06, 0.9 * invScale), alpha: 0.75 * depoFade });

      // Ladder wesel branching cleanly from left throat lead into D1..DN parallel stabling sidings
      const throatLead = emplasemenLocalToWorld(depo, -(depo.sidingHalfLen + depo.throatLen), 0);
      const railW = Math.max(0.18, depo.lanePitch * 0.28);

      for (let i = 0; i < depo.sidingAcross.length; i++) {
        const ac = depo.sidingAcross[i];
        const pIn = emplasemenLocalToWorld(depo, -depo.sidingHalfLen, ac);
        const pOut = emplasemenLocalToWorld(depo, depo.sidingHalfLen, ac);
        // Diverging entry wesel rail
        g.moveTo(throatLead.x, throatLead.y)
          .lineTo(pIn.x, pIn.y)
          .stroke({ color: 0x475569, width: railW * 0.78, alpha: 0.92 * depoFade, cap: 'round' });
        // Parallel stabling siding track + bumper stop block at dead-end
        g.moveTo(pIn.x, pIn.y)
          .lineTo(pOut.x, pOut.y)
          .stroke({ color: 0x1e293b, width: railW, alpha: 0.95 * depoFade, cap: 'round' })
          .moveTo(pIn.x, pIn.y)
          .lineTo(pOut.x, pOut.y)
          .stroke({ color: 0x93c5fd, width: railW * 0.34, alpha: 0.55 * depoFade, cap: 'round' });
        // Red rail buffer stop at end of siding
        const bA = emplasemenLocalToWorld(depo, depo.sidingHalfLen, ac - railW * 0.8);
        const bB = emplasemenLocalToWorld(depo, depo.sidingHalfLen, ac + railW * 0.8);
        g.moveTo(bA.x, bA.y)
          .lineTo(bB.x, bB.y)
          .stroke({ color: 0xd9381e, width: Math.max(0.08, railW * 0.55), alpha: 0.95 * depoFade });
      }

      // Blue steel Depo maintenance shed roof covering top siding D1 (visually distinct from concrete passenger PERON!)
      const shedAcross = depo.sidingAcross[0];
      drawLocalQuad(
        g,
        depo,
        -depo.sidingHalfLen * 0.62,
        depo.sidingHalfLen * 0.62,
        shedAcross - depo.lanePitch * 0.34,
        shedAcross + depo.lanePitch * 0.34
      )
        .fill({ color: 0x0369a1, alpha: 0.88 * depoFade })
        .stroke({ color: 0xe0f2fe, width: Math.max(0.05, 0.7 * invScale), alpha: 0.9 * depoFade });

      // Dwarf white/blue shunting signal (Sinyal Langsir) at Depo entry throat
      const dwarfPt = emplasemenLocalToWorld(depo, -(depo.sidingHalfLen + depo.throatLen * 0.72), halfW * 0.45);
      g.circle(dwarfPt.x, dwarfPt.y, Math.max(0.09, 1.4 * invScale))
        .fill({ color: 0x0f172a, alpha: 0.95 * depoFade })
        .circle(dwarfPt.x, dwarfPt.y, Math.max(0.05, 0.8 * invScale))
        .fill({ color: 0x38bdf8, alpha: 0.98 * depoFade });
    }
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

  // 1. Live Directional Block Occupancy Highlighting (auto-visible from medium zoom >= 1.35x)
  if (cameraScale >= 1.35) {
    const occStrokeW = Math.max(0.28, Math.min(2.4, 3.2 * invScale));
    for (const occ of snapshot.occupiedBlocks.values()) {
      const seg = state.segments[occ.segId];
      if (!seg || !seg.unlocked) continue;
      const poly = getSegmentPolyline(state, seg);
      if (poly.points.length < 2) continue;

      // Viewport culling
      const pA = poly.points[0];
      const pB = poly.points[poly.points.length - 1];
      const pad = 18;
      if (
        Math.max(pA.x, pB.x) < viewBounds.minX - pad ||
        Math.min(pA.x, pB.x) > viewBounds.maxX + pad ||
        Math.max(pA.y, pB.y) < viewBounds.minY - pad ||
        Math.min(pA.y, pB.y) > viewBounds.maxY + pad
      ) {
        continue;
      }

      const blockCount = getSegmentBlockCount(seg);
      const startFrac = occ.blockIndex / blockCount;
      const endFrac = (occ.blockIndex + 1) / blockCount;
      const reversed = isSegmentReversed(seg, occ.fromStId);
      const rightOff = seg.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0;
      const pts = extractPolylineSubRange(poly, startFrac, endFrac, reversed, rightOff, 1.4);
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

  // 2. Animated Directional Route-Lock Chevron Arrows (`>>>`) along upcoming blocks & throat turnouts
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

          if (cameraScale >= 3.4) {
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

  // 4. Emplasemen Active Wesel Highlights + 3-Aspect Starter (`SK`) & Home (`SM`) Signals (`scale >= 2.4`)
  if (cameraScale >= 2.4) {
    // Group active route locks by station for quick wesel lookup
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

    // Precompute connected segments per station for starter/home signal lookup
    for (const st of Object.values(state.stations)) {
      if (!st.unlocked) continue;
      const layout = getCachedStationEmplasemen(state, st.id);
      if (!layout) continue;

      const rPad = layout.outerThroatHalfLen + 2.5;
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

      // A. Highlight actively lined diverging wesels & occupied platform tracks!
      for (const lock of stLocks) {
        if (lock.weselState !== 'reverse') continue;
        const col = getSignalAspectColor(lock.aspect);
        for (const w of layout.wesels) {
          if (w.kind !== 'turnout' || w.targetTrackNo !== lock.platformTrack) continue;
          const a = emplasemenLocalToWorld(layout, w.fromLocal.along, w.fromLocal.across);
          const b = emplasemenLocalToWorld(layout, w.toLocal.along, w.toLocal.across);
          g.moveTo(a.x, a.y)
            .lineTo(b.x, b.y)
            .stroke({
              color: col,
              width: Math.max(0.18, layout.lanePitch * 0.24),
              alpha: 0.92,
              cap: 'round',
            });
        }
      }

      // Highlight occupied platform track rails in subtle red/amber
      for (const trackNo of occPlats.keys()) {
        const lane = layout.lanes[(trackNo - 1) % layout.lanes.length];
        if (!lane) continue;
        const a = emplasemenLocalToWorld(layout, -lane.platformHalfLen * 0.9, lane.across);
        const b = emplasemenLocalToWorld(layout, lane.platformHalfLen * 0.9, lane.across);
        g.moveTo(a.x, a.y)
          .lineTo(b.x, b.y)
          .stroke({
            color: 0xef4444,
            width: Math.max(0.16, layout.lanePitch * 0.22),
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
      const sigUnit = Math.max(0.10, Math.min(0.32, layout.lanePitch * 0.22));
      const fullThreeLamp = cameraScale >= 4.2;

      for (const sig of layout.signals) {
        const wp = emplasemenLocalToWorld(layout, sig.local.along, sig.local.across);
        let aspect: SignalAspect;
        if (sig.kind === 'home') {
          aspect = sig.end === 'left' ? leftHome : rightHome;
        } else {
          // Starter Signal on a platform track:
          // Default RED (Semboyan 7) unless a train is actively locked departing/passing through this track,
          // OR if no train is on the track, reflect outgoing block readiness (green/yellow/red)!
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
          const dotR = Math.max(0.11, 1.65 * invScale);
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
 * Helper used by `tracksLayer` to render crisp Single Track vs Double Track open-line ballast,
 * concrete/wooden sleepers, and parallel dual steel rails outside station emplasemens.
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
  const pts = poly.points;
  if (pts.length < 2) return;

  const doubleGaugeW = 4.4 * railWorldScale;
  const singleGaugeW = 3.0 * railWorldScale;
  const ballastColor = isDarkTheme ? 0x1e293b : 0x475569;

  // Ballast bed
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.stroke({
    color: ballastColor,
    width: seg.isDoubleTrack ? Math.max(2.35, doubleGaugeW) : Math.max(1.15, singleGaugeW),
    cap: 'round',
    join: 'round',
  });

  // Concrete / timber sleepers when zoomed into regional/emplasemen view (scale >= 2.6)
  if (cameraScale >= 2.6) {
    const tieSpacing = Math.max(0.42, 3.2 / Math.max(2.6, cameraScale));
    const tieHalfLen = seg.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET + 0.36 : 0.42;
    const tieW = Math.max(0.06, 0.75 / Math.max(2.6, cameraScale));
    const steps = Math.min(180, Math.floor(poly.totalLen / tieSpacing));
    for (let i = 1; i < steps; i++) {
      const s = samplePolylineWithNormal(poly, (i / steps) * poly.totalLen, false);
      g.moveTo(s.x - s.nx * tieHalfLen, s.y - s.ny * tieHalfLen)
        .lineTo(s.x + s.nx * tieHalfLen, s.y + s.ny * tieHalfLen);
    }
    g.stroke({
      color: isDarkTheme ? 0x64748b : 0x94a3b8,
      width: tieW,
      alpha: 0.48,
      cap: 'butt',
    });
  }

  if (seg.isDoubleTrack) {
    // TWO clearly separated parallel steel rails (±DOUBLE_TRACK_LANE_OFFSET, Indonesian Jalur Kanan)
    const railBedW = Math.max(0.46, 0.92 * railWorldScale);
    const railSheenW = Math.max(0.24, 0.48 * railWorldScale);
    for (const sign of [-1, 1] as const) {
      const off = DOUBLE_TRACK_LANE_OFFSET * sign;
      for (let i = 0; i < pts.length; i++) {
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = (-dy / len) * off;
        const ny = (dx / len) * off;
        if (i === 0) g.moveTo(pts[i].x + nx, pts[i].y + ny);
        else g.lineTo(pts[i].x + nx, pts[i].y + ny);
      }
      g.stroke({ color: 0x0f172a, width: railBedW, alpha: 0.85, cap: 'round', join: 'round' });

      for (let i = 0; i < pts.length; i++) {
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = (-dy / len) * off;
        const ny = (dx / len) * off;
        if (i === 0) g.moveTo(pts[i].x + nx, pts[i].y + ny);
        else g.lineTo(pts[i].x + nx, pts[i].y + ny);
      }
      g.stroke({ color: 0xf8fafc, width: railSheenW, alpha: 0.92, cap: 'round', join: 'round' });
    }
  } else {
    // SINGLE TRACK: unmistakable single amber-steel rail line centered on narrow ballast
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.stroke({
      color: 0xfde68a,
      width: Math.max(0.48, 1.38 * railWorldScale),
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
