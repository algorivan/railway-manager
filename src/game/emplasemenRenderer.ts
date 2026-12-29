import { Graphics, Text, TextStyle, type Container } from 'pixi.js';
import {
  getBlockDirectionKey,
  getBlockKey,
  getBlockProgressBoundsForSegment,
  getSegmentBlockBoundaries,
  getSegmentBlockCount,
  type NetworkSignalSnapshot,
} from '../sim/blockSignaling';
import {
  ensureBalaiYasaMap,
  getStationPlatformOccupancy,
  isDoubleDoubleTrackSegment,
  stationHasMapDepot,
} from '../sim/engine';
import { isStationTrackRole } from '../sim/stationTrackRoles';
import type { GameState, SignalAspect } from '../sim/types';
import {
  DDT_TRACK_PAIR_OFFSET,
  DOUBLE_TRACK_LANE_OFFSET,
  EMPLASEMEN_DETAIL_MIN_ZOOM,
  EMPLASEMEN_FULL_DETAIL_ZOOM,
  EMPLASEMEN_SWITCH_BOX_ZOOM,
  emplasemenLocalToWorld,
  getAlignedSegmentPolyline,
  getCachedDepoYardLayout,
  getCachedStationEmplasemen,
  getDdtLateralPairShift,
  getIncidentSegmentsMap,
  getSignalAspectColor,
  sampleWeselLinePoints,
  selectVisibleEmplasemenStations,
  type DepoYardLayout,
  type StationEmplasemenLayout,
} from './stationEmplasemen2D';
import { stationHasIntegratedDepot } from './stationLayoutConfig';
import {
  extractPolylineSubRange,
  isSegmentReversed,
  samplePolylineWithNormal,
} from './trackSpline';
import { getLineEnds, getPolylineForZoom } from './lineDetail';
import { renderAnimatedRouteArrows } from './routeArrowsRenderer';

export interface ViewBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Draws a rotated rectangle in station/depo local coordinates onto `g`. */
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

/** Draws clean sleeper cross-ties between two world points. */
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
  if (len < spacing * 0.65) return;
  const nx = -dy / len;
  const ny = dx / len;
  const steps = Math.min(48, Math.floor(len / spacing));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const cx = ax + dx * t;
    const cy = ay + dy * t;
    g.moveTo(cx - nx * halfTieLen, cy - ny * halfTieLen)
      .lineTo(cx + nx * halfTieLen, cy + ny * halfTieLen);
  }
  g.stroke({ color, width: strokeW, alpha, cap: 'butt' });
}

/** Draws sleeper cross-ties cleanly along a sampled polyline array. */
function drawSleepersAlongPoints(
  g: Graphics,
  pts: ReadonlyArray<{ x: number; y: number; angle: number }>,
  spacing: number,
  halfTieLen: number,
  strokeW: number,
  color: number,
  alpha: number
) {
  if (pts.length < 2 || spacing <= 0.03) return;
  let acc = 0;
  let nextMark = spacing * 0.5;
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

/** Draws a crisp, compact 3-aspect Indonesian PPKA hooded signal head (Red / Yellow / Green). */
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

  const halfL = unitSize * 1.35;
  const halfW = unitSize * 0.54;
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
    .stroke({ color: 0x94a3b8, width: Math.max(0.015, unitSize * 0.16), alpha: 0.9 });

  const lampR = unitSize * 0.32;
  const lampOff = unitSize * 0.78;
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
      g.circle(lx, ly, lampR * 1.9).fill({ color: lamp.litColor, alpha: 0.30 });
    }
    g.circle(lx, ly, lampR).fill({ color: isLit ? lamp.litColor : lamp.dimColor, alpha: 0.98 });
  }

  if (showStopBar && aspect === 'red') {
    const barShift = unitSize * 1.02;
    const bx = x - nx * barShift;
    const by = y - ny * barShift;
    g.moveTo(bx - cos * halfL * 0.52, by - sin * halfL * 0.52)
      .lineTo(bx + cos * halfL * 0.52, by + sin * halfL * 0.52)
      .stroke({ color: 0xef4444, width: Math.max(0.025, unitSize * 0.26), alpha: 0.95, cap: 'round' });
  }
}

/** Draws a crisp twin-rail steel track line (dark rail base + bright metallic rail sheen, ZERO background slab!). */
function drawSteelRailSegment(
  g: Graphics,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  outerW: number,
  baseColor: number,
  coreColor: number,
  sheenColor: number,
  alpha: number
) {
  g.moveTo(ax, ay)
    .lineTo(bx, by)
    .stroke({ color: baseColor, width: outerW, alpha, cap: 'butt' })
    .moveTo(ax, ay)
    .lineTo(bx, by)
    .stroke({ color: coreColor, width: outerW * 0.64, alpha, cap: 'butt' })
    .moveTo(ax, ay)
    .lineTo(bx, by)
    .stroke({ color: sheenColor, width: outerW * 0.28, alpha: alpha * 0.85, cap: 'butt' });
}

/** Draws a smooth continuous twin-rail steel polyline (for tangent-continuous C1 S-curve wesel turnouts & DDT splays!). */
function drawSteelRailPolyline(
  g: Graphics,
  pts: ReadonlyArray<{ x: number; y: number }>,
  outerW: number,
  baseColor: number,
  coreColor: number,
  sheenColor: number,
  alpha: number
) {
  if (pts.length < 2) return;
  const trace = () => {
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  };
  trace();
  g.stroke({ color: baseColor, width: outerW, alpha, cap: 'butt', join: 'round' });
  trace();
  g.stroke({ color: coreColor, width: outerW * 0.64, alpha, cap: 'butt', join: 'round' });
  trace();
  g.stroke({ color: sheenColor, width: outerW * 0.28, alpha: alpha * 0.85, cap: 'butt', join: 'round' });
}

/**
 * Renders 85%+ zoom PPKA station emplasemens:
 * - ZERO opaque/colored background pads behind tracks (pure crisp steel rail geometry + sleepers + PERONs!)
 * - Direct straight throat connectors linking open-line rails directly into station mainlines (no decorative curves!)
 * - Distinct variations: continuous double-track with center island OR outer side PERONs, small-station bilateral &
 *   multi-branch (>2 one-side) loops, dead-end stubs with red buffers, and Malang Kota Baru's integrated Depo complex!
 * - Spatial priority: always renders selected station first, showing adjacent stations only where space permits!
 * Returns the Set of station IDs whose full emplasemen was rendered (for clean label deduplication).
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
  viewBounds: ViewBounds,
  emplasemenOverlayActive = cameraScale >= EMPLASEMEN_DETAIL_MIN_ZOOM,
  selectedStationId: string | null = null,
  activeRouteStationIds?: ReadonlySet<string>,
  upperDeckGraphics?: Graphics
): Set<string> {
  g.clear();
  upperDeckGraphics?.clear();
  const usedLabels = new Set<string>();
  const renderedStationIds = new Set<string>();

  if (!emplasemenOverlayActive) {
    for (const lbl of labelPool.values()) lbl.visible = false;
    return renderedStationIds;
  }

  const invScale = 1 / Math.max(0.35, cameraScale);
  const showDetailLabels = cameraScale >= EMPLASEMEN_FULL_DETAIL_ZOOM * 0.86;
  const showSleepers = true;
  const showSwitchBoxes = cameraScale >= EMPLASEMEN_SWITCH_BOX_ZOOM;

  const peronFill = isDarkTheme ? 0x2a394a : 0xe8e2d3;
  const peronStroke = isDarkTheme ? 0x64748b : 0x8f8775;
  const railBg = isDarkTheme ? 0x0b1220 : 0x1e293b;
  const railMain = isDarkTheme ? 0xe2e8f0 : 0x334155;
  const railLoop = isDarkTheme ? 0x94a3b8 : 0x475569;
  const railDepot = isDarkTheme ? 0x38bdf8 : 0x0369a1;
  const railFreight = isDarkTheme ? 0xf59e0b : 0xd97706;
  const railStabling = isDarkTheme ? 0x2dd4bf : 0x0f766e;
  const railSheen = isDarkTheme ? 0xf8fafc : 0xe2e8f0;
  const railSingle = isDarkTheme ? 0xfbbf24 : 0xd97706;
  const sleeperCol = isDarkTheme ? 0x475569 : 0x94a3b8;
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
    lbl.alpha = 1;
    lbl.position.set(x, y);
    lbl.rotation = rotation;
    lbl.scale.set(invScale * scaleMult);
  };

  // 0. Delicate open-line sleepers ONLY for segments visible inside viewport (ZERO background fill!)
  if (showSleepers) {
    const tieSpacing = Math.max(0.11, 7.5 * invScale);
    const tieW = Math.max(0.018, 0.9 * invScale);
    for (const seg of Object.values(state.segments)) {
      if (!seg.unlocked) continue;
      const poly = getAlignedSegmentPolyline(state, seg);
      if (poly.points.length < 2) continue;
      const pA = poly.points[0];
      const pM = poly.points[Math.floor(poly.points.length * 0.5)];
      const pB = poly.points[poly.points.length - 1];
      const pad = 4;
      if (
        Math.max(pA.x, pM.x, pB.x) < viewBounds.minX - pad ||
        Math.min(pA.x, pM.x, pB.x) > viewBounds.maxX + pad ||
        Math.max(pA.y, pM.y, pB.y) < viewBounds.minY - pad ||
        Math.min(pA.y, pM.y, pB.y) > viewBounds.maxY + pad
      ) {
        continue;
      }
      const openPts = poly.openPts;
      if (openPts.length < 2) continue;
      const tieHalfLen = isDoubleDoubleTrackSegment(seg)
        ? DDT_TRACK_PAIR_OFFSET + DOUBLE_TRACK_LANE_OFFSET + 0.10
        : seg.isDoubleTrack
          ? DOUBLE_TRACK_LANE_OFFSET + 0.10
          : 0.12;
      drawSleepersAlongPoints(g, openPts, tieSpacing, tieHalfLen, tieW, sleeperCol, 0.52);
    }
  }

  // 1. Priority-filtered visible station emplasemens (selected station first; no overlapping neighbors!)
  const visibleLayouts = selectVisibleEmplasemenStations(
    state,
    viewBounds,
    selectedStationId,
    activeRouteStationIds
  );

  for (const layout of visibleLayouts) {
    renderedStationIds.add(layout.stationId);
    const st = state.stations[layout.stationId];
    if (!st) continue;

    const railOuterW = Math.max(0.075, Math.min(0.125, layout.lanePitch * 0.30));
    const tieHalf = railOuterW * 0.78;
    const tieSpace = Math.max(0.09, railOuterW * 1.15);
    const tieW = Math.max(0.015, railOuterW * 0.22);

    // A. Throat Y-Forks ONLY where needed (e.g. single-track meeting double-track; direct rails already fuse seamlessly!)
    // Draw elevated viaduct throat connectors (`conn.isUpperDeck`) onto `upperDeckGraphics` so elevated rails stay ABOVE ground tracks!
    for (const conn of layout.throatConnectors) {
      const connG = conn.isUpperDeck && upperDeckGraphics ? upperDeckGraphics : g;
      const centerLen = Math.hypot(
        conn.centerLine.p1.x - conn.centerLine.p0.x,
        conn.centerLine.p1.y - conn.centerLine.p0.y
      );
      if (showSleepers && centerLen > 0.02) {
        drawSleepersBetween(
          connG,
          conn.centerLine.p0.x,
          conn.centerLine.p0.y,
          conn.centerLine.p1.x,
          conn.centerLine.p1.y,
          tieSpace,
          conn.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET + 0.09 : 0.11,
          tieW,
          sleeperCol,
          0.52
        );
      }

      for (const railSeg of conn.rails) {
        if (Math.hypot(railSeg.p1.x - railSeg.p0.x, railSeg.p1.y - railSeg.p0.y) < 0.01) continue;
        if (conn.isDoubleTrack || layout.isDoubleTrack) {
          drawSteelRailSegment(
            connG,
            railSeg.p0.x,
            railSeg.p0.y,
            railSeg.p1.x,
            railSeg.p1.y,
            railOuterW,
            railBg,
            railMain,
            railSheen,
            0.96
          );
        } else {
          drawSteelRailSegment(
            connG,
            railSeg.p0.x,
            railSeg.p0.y,
            railSeg.p1.x,
            railSeg.p1.y,
            railOuterW,
            railBg,
            railSingle,
            0xfef3c7,
            0.96
          );
        }
      }

      if (conn.isElectrified && centerLen > 0.02) {
        connG.moveTo(conn.centerLine.p0.x, conn.centerLine.p0.y)
          .lineTo(conn.centerLine.p1.x, conn.centerLine.p1.y)
          .stroke({ color: catenaryCol, width: Math.max(0.02, railOuterW * 0.28), alpha: 0.65 });
      }
    }

    const railBy = isDarkTheme ? 0xfb923c : 0xea580c;
    const byMapLive = layout.integratedBalaiYasa ? ensureBalaiYasaMap(state) : null;
    const byUnlocked = layout.integratedBalaiYasa
      ? Boolean(byMapLive?.[layout.integratedBalaiYasa.balaiYasaId]?.unlocked)
      : false;

    // B1. Integrated Depo Complex Zone Frame (unified inside EVERY depot station complex!)
    if (layout.integratedDepot) {
      const depoLanes = layout.lanes.filter((l) => l.role === 'depot_siding');
      if (depoLanes.length > 0) {
        const minAc = Math.min(...depoLanes.map((l) => l.across)) - layout.lanePitch * 0.34;
        const maxAc = Math.max(...depoLanes.map((l) => l.across)) + layout.lanePitch * 0.34;
        const maxHalfL = Math.max(...depoLanes.map((l) => l.platformHalfLen));
        drawLocalQuad(g, layout, -maxHalfL * 1.08, maxHalfL * 1.08, minAc, maxAc)
          .stroke({ color: 0x0284c7, width: Math.max(0.02, 1.1 * invScale), alpha: 0.82 });

        if (layout.integratedDepot.hasShed) {
          const shedLane = depoLanes[0];
          drawLocalQuad(
            g,
            layout,
            -shedLane.platformHalfLen * 0.56,
            shedLane.platformHalfLen * 0.56,
            shedLane.across - layout.lanePitch * 0.22,
            shedLane.across + layout.lanePitch * 0.22
          )
            .fill({ color: 0x0369a1, alpha: 0.85 })
            .stroke({ color: 0xe0f2fe, width: Math.max(0.015, 0.7 * invScale), alpha: 0.90 });
        }

        if (showDetailLabels) {
          const sameSideBy =
            layout.integratedBalaiYasa &&
            layout.integratedBalaiYasa.side === layout.integratedDepot.side;
          const depoLabelAlong = sameSideBy ? -maxHalfL * 0.15 : 0;
          const depoLabelAcross = sameSideBy
            ? (minAc + maxAc) * 0.5
            : layout.integratedDepot.side === 'bottom'
              ? maxAc + 0.14
              : minAc - 0.14;
          const depoLabelPt = emplasemenLocalToWorld(layout, depoLabelAlong, depoLabelAcross);
          putPooledLabel(
            `DEP_INT_${st.id}`,
            `${layout.integratedDepot.label} (NON-PENUMPANG)`,
            depoLabelPt.x,
            depoLabelPt.y,
            layout.angle,
            labelStyleTrack,
            0.54
          );
        }
      }
    }

    // B2. Integrated Balai Yasa Workshop Complex Zone Frame (all 6 Balai Yasa unified in 1 complex!)
    if (layout.integratedBalaiYasa) {
      const byLanes = layout.lanes.filter((l) => l.role === 'balai_yasa_siding');
      if (byLanes.length > 0) {
        const minAc = Math.min(...byLanes.map((l) => l.across)) - layout.lanePitch * 0.34;
        const maxAc = Math.max(...byLanes.map((l) => l.across)) + layout.lanePitch * 0.34;
        const maxHalfL = Math.max(...byLanes.map((l) => l.platformHalfLen));
        const byStrokeCol = byUnlocked ? 0xf37021 : 0x64748b;
        drawLocalQuad(g, layout, -maxHalfL * 1.08, maxHalfL * 1.08, minAc, maxAc)
          .stroke({ color: byStrokeCol, width: Math.max(0.022, 1.2 * invScale), alpha: byUnlocked ? 0.90 : 0.65 });

        // Covered orange overhaul hall roof spanning BY1..BY2
        const hallA = byLanes[0];
        const hallB = byLanes[Math.min(1, byLanes.length - 1)];
        const hallMinAc = Math.min(hallA.across, hallB.across) - layout.lanePitch * 0.22;
        const hallMaxAc = Math.max(hallA.across, hallB.across) + layout.lanePitch * 0.22;
        const hallHalfL = Math.min(hallA.platformHalfLen, hallB.platformHalfLen) * 0.60;
        drawLocalQuad(g, layout, -hallHalfL, hallHalfL, hallMinAc, hallMaxAc)
          .fill({ color: byUnlocked ? 0xea580c : 0x475569, alpha: byUnlocked ? 0.84 : 0.70 })
          .stroke({ color: byUnlocked ? 0xffedd5 : 0xcbd5e1, width: Math.max(0.015, 0.75 * invScale), alpha: 0.92 });

        if (showDetailLabels) {
          const byLabelPt = emplasemenLocalToWorld(
            layout,
            0,
            layout.integratedBalaiYasa.side === 'bottom' ? maxAc + 0.15 : minAc - 0.15
          );
          putPooledLabel(
            `BY_INT_${st.id}`,
            byUnlocked
              ? `${layout.integratedBalaiYasa.label} (OVERHAUL & PERAKITAN)`
              : `${layout.integratedBalaiYasa.label} (TERKUNCI)`,
            byLabelPt.x,
            byLabelPt.y,
            layout.angle,
            labelStyleTrack,
            0.54
          );
        }
      }
    }

    // B2b. Integrated Freight Terminal Yard Complex (traversable K1..K3 cargo tracks, loading apron, containers & gantry cranes!)
    if (layout.integratedFreight) {
      const freightLanes = layout.lanes.filter((l) => l.role === 'freight_siding');
      if (freightLanes.length > 0) {
        const minAc = Math.min(...freightLanes.map((l) => l.across)) - layout.lanePitch * 0.34;
        const maxAc = Math.max(...freightLanes.map((l) => l.across)) + layout.lanePitch * 0.34;
        const maxHalfL = Math.max(...freightLanes.map((l) => l.platformHalfLen));
        const isBottomSide = layout.integratedFreight.side === 'bottom';
        const apronInner = isBottomSide ? maxAc + layout.lanePitch * 0.04 : minAc - layout.lanePitch * 0.44;
        const apronOuter = isBottomSide ? maxAc + layout.lanePitch * 0.44 : minAc - layout.lanePitch * 0.04;

        // Outer yard boundary enclosing tracks + cargo loading apron
        const frameMinAc = Math.min(minAc, apronInner);
        const frameMaxAc = Math.max(maxAc, apronOuter);
        drawLocalQuad(g, layout, -maxHalfL * 1.08, maxHalfL * 1.08, frameMinAc, frameMaxAc)
          .stroke({ color: 0xd97706, width: Math.max(0.022, 1.2 * invScale), alpha: 0.90 });

        // Concrete cargo loading apron on outer margin (never obscures traversable K1..K3 rails!)
        drawLocalQuad(g, layout, -maxHalfL * 0.86, maxHalfL * 0.86, apronInner, apronOuter)
          .fill({ color: isDarkTheme ? 0x3b2f1e : 0xfef3c7, alpha: isDarkTheme ? 0.78 : 0.86 })
          .stroke({ color: 0xd97706, width: Math.max(0.015, 0.7 * invScale), alpha: 0.88 });

        // Container stacks / logistics warehouse blocks on apron scaled by terminal level (Lv 1..3)
        const blockCount = layout.integratedFreight.level;
        const blockColors = [0x0284c7, 0xd97706, 0x059669];
        const blockSpan = maxHalfL * 1.44;
        const blockLen = (blockSpan / Math.max(1, blockCount)) * 0.68;
        const apronPad = (apronOuter - apronInner) * 0.16;
        for (let bi = 0; bi < blockCount; bi++) {
          const cx =
            blockCount === 1
              ? 0
              : -blockSpan * 0.5 + ((bi + 0.5) / blockCount) * blockSpan;
          drawLocalQuad(
            g,
            layout,
            cx - blockLen * 0.5,
            cx + blockLen * 0.5,
            apronInner + apronPad,
            apronOuter - apronPad
          )
            .fill({ color: blockColors[bi % blockColors.length], alpha: 0.92 })
            .stroke({ color: 0xfef3c7, width: Math.max(0.012, 0.55 * invScale), alpha: 0.90 });
        }

        // Gantry crane overhead girder beams spanning across K1..Kn on Lv 2 & Lv 3 terminals
        if (layout.integratedFreight.level >= 2) {
          const cranePositions =
            layout.integratedFreight.level >= 3
              ? [-maxHalfL * 0.42, 0, maxHalfL * 0.42]
              : [-maxHalfL * 0.28, maxHalfL * 0.28];
          const beamHalfL = Math.max(0.032, layout.lanePitch * 0.12);
          for (const alongC of cranePositions) {
            drawLocalQuad(g, layout, alongC - beamHalfL, alongC + beamHalfL, frameMinAc, frameMaxAc)
              .fill({ color: 0xf59e0b, alpha: 0.58 })
              .stroke({ color: 0x78350f, width: Math.max(0.012, 0.5 * invScale), alpha: 0.85 });
          }
        }

        if (showDetailLabels) {
          const ftLabelPt = emplasemenLocalToWorld(
            layout,
            0,
            isBottomSide ? frameMaxAc + 0.16 : frameMinAc - 0.16
          );
          putPooledLabel(
            `FT_INT_${st.id}`,
            layout.integratedFreight.label,
            ftLabelPt.x,
            ftLabelPt.y,
            layout.angle,
            labelStyleTrack,
            0.54
          );
        }
      }
    }

    // B3. Terminus Head Concourse Building (e.g. Stasiun Jakarta Kota / Beos dead-end head hall!)
    if (layout.isTerminus && layout.terminusDeadEnd) {
      const passLanes = layout.lanes.filter((l) => isStationTrackRole(l.role));
      if (passLanes.length > 0) {
        const minPassAc = Math.min(...passLanes.map((l) => l.across)) - layout.lanePitch * 0.55;
        const maxPassAc = Math.max(...passLanes.map((l) => l.across)) + layout.lanePitch * 0.55;
        const deadSign = layout.terminusDeadEnd === 'left' ? -1 : 1;
        const cInner = deadSign * (layout.platformHalfLen + 0.05);
        const cOuter = deadSign * (layout.platformHalfLen + Math.max(0.28, layout.lanePitch * 0.88));
        drawLocalQuad(
          g,
          layout,
          Math.min(cInner, cOuter),
          Math.max(cInner, cOuter),
          minPassAc,
          maxPassAc
        )
          .fill({ color: isDarkTheme ? 0x334155 : 0xd6cfc0, alpha: 0.96 })
          .stroke({ color: isDarkTheme ? 0x94a3b8 : 0x57534e, width: Math.max(0.02, 0.95 * invScale), alpha: 0.92 });

        if (showDetailLabels) {
          const hallPt = emplasemenLocalToWorld(
            layout,
            (cInner + cOuter) * 0.5,
            (minPassAc + maxPassAc) * 0.5
          );
          putPooledLabel(
            `HALL_${st.id}`,
            'HALL TERMINUS',
            hallPt.x,
            hallPt.y,
            layout.angle + Math.PI * 0.5,
            labelStylePeron,
            0.52
          );
        }
      }
    }

    // C. Concrete Passenger Platforms (PERON — island OR outer side per layout variation; NEVER on Depo/BY/Freight sidings!)
    for (const plat of layout.platforms) {
      const platAlong = plat.alongCenter ?? 0;
      drawLocalQuad(
        g,
        layout,
        platAlong - plat.halfLen,
        platAlong + plat.halfLen,
        plat.acrossCenter - plat.width * 0.5,
        plat.acrossCenter + plat.width * 0.5
      )
        .fill({ color: peronFill, alpha: 0.95 })
        .stroke({ color: peronStroke, width: Math.max(0.018, 0.75 * invScale), alpha: 0.88 });

      const edgeA = emplasemenLocalToWorld(
        layout,
        platAlong - plat.halfLen * 0.90,
        plat.acrossCenter - plat.width * 0.36
      );
      const edgeB = emplasemenLocalToWorld(
        layout,
        platAlong + plat.halfLen * 0.90,
        plat.acrossCenter - plat.width * 0.36
      );
      g.moveTo(edgeA.x, edgeA.y)
        .lineTo(edgeB.x, edgeB.y)
        .stroke({ color: 0xd97706, width: Math.max(0.014, 0.65 * invScale), alpha: 0.68 });

      if (showDetailLabels) {
        const pCenter = emplasemenLocalToWorld(layout, platAlong, plat.acrossCenter);
        putPooledLabel(
          `PER_${st.id}_${plat.id}`,
          'PERON',
          pCenter.x,
          pCenter.y,
          layout.angle,
          labelStylePeron,
          0.54
        );
      }
    }

    // D. Smooth C1 S-Curve Wesel Turnouts, Scissor Crossovers, Depo, Balai Yasa & Freight Terminal Ladder Leads
    for (const w of layout.wesels) {
      const wPts = sampleWeselLinePoints(layout, w.fromLocal, w.toLocal, 6);
      if (showSleepers && wPts.length >= 2) {
        drawSleepersAlongPoints(g, wPts, tieSpace, tieHalf * 0.85, tieW, sleeperCol, 0.55);
      }
      const isDepotLead = w.kind === 'depot_lead';
      const isByLead = w.kind === 'balai_yasa_lead';
      const isFreightLead = w.kind === 'freight_lead';
      drawSteelRailPolyline(
        g,
        wPts,
        railOuterW * 0.85,
        railBg,
        isDepotLead
          ? railDepot
          : isByLead
            ? byUnlocked
              ? railBy
              : railLoop
            : isFreightLead
              ? railFreight
              : railLoop,
        isDepotLead
          ? 0xbae6fd
          : isByLead
            ? byUnlocked
              ? 0xffedd5
              : railSheen
            : isFreightLead
              ? 0xfef3c7
              : railSheen,
        0.94
      );

      if (showSwitchBoxes && wPts.length >= 2) {
        const midPt = wPts[Math.floor(wPts.length * 0.5)];
        const boxS = Math.max(0.04, 1.9 * invScale);
        const shiftSign = w.toLocal.across < 0 ? -1 : 1;
        const bx = midPt.x - layout.sinA * (boxS * 1.1 * shiftSign);
        const by = midPt.y + layout.cosA * (boxS * 1.1 * shiftSign);
        g.rect(bx - boxS * 0.5, by - boxS * 0.5, boxS, boxS)
          .fill({ color: 0x1e293b, alpha: 0.92 })
          .stroke({ color: 0x94a3b8, width: Math.max(0.01, 0.45 * invScale), alpha: 0.85 });
      }
    }

    // E. Parallel Station Tracks (Mainlines, Smooth Splaying DDT Mainlines, Passing Loops, Dead-End Stubs, Depo, Balai Yasa & Freight Sidings)
    for (const lane of layout.lanes) {
      const hasLeftSplay =
        lane.isMainline &&
        lane.throatLeftAcross !== undefined &&
        Math.abs(lane.throatLeftAcross - lane.across) > 1e-4 &&
        !(layout.isTerminus && layout.terminusDeadEnd === 'left');
      const hasRightSplay =
        lane.isMainline &&
        lane.throatRightAcross !== undefined &&
        Math.abs(lane.throatRightAcross - lane.across) > 1e-4 &&
        !(layout.isTerminus && layout.terminusDeadEnd === 'right');

      const splayAnchor = lane.splayFromInnerThroat ? layout.innerThroatHalfLen : lane.platformHalfLen;
      const splayTarget = lane.splayFromInnerThroat ? layout.outerThroatHalfLen : layout.innerThroatHalfLen;

      const leftSpan = hasLeftSplay
        ? splayAnchor
        : lane.isMainline &&
            lane.connectsAt !== 'right' &&
            !(layout.isTerminus && layout.terminusDeadEnd === 'left')
          ? layout.outerThroatHalfLen
          : lane.platformHalfLen;
      const rightSpan = hasRightSplay
        ? splayAnchor
        : lane.isMainline &&
            lane.connectsAt !== 'left' &&
            !(layout.isTerminus && layout.terminusDeadEnd === 'right')
          ? layout.outerThroatHalfLen
          : lane.platformHalfLen;
      const pStart = emplasemenLocalToWorld(layout, -leftSpan, lane.across);
      const pEnd = emplasemenLocalToWorld(layout, rightSpan, lane.across);

      const isDepot = lane.role === 'depot_siding';
      const isBy = lane.role === 'balai_yasa_siding';
      const isFreight = lane.role === 'freight_siding';
      const isDeadEnd = lane.role === 'dead_end';
      const isStabling = lane.role === 'stabling_siding';
      const laneW = isFreight
        ? railOuterW * 0.94
        : isDepot || isBy || isDeadEnd
          ? railOuterW * 0.88
          : railOuterW;
      const coreCol = isDepot
        ? railDepot
        : isBy
          ? byUnlocked
            ? railBy
            : railLoop
          : isFreight
            ? railFreight
            : isStabling
              ? railStabling
              : !layout.isDoubleTrack && lane.isMainline
                ? railSingle
                : lane.isMainline
                  ? railMain
                  : railLoop;
      const sheenCol = isDepot
        ? 0xbae6fd
        : isBy
          ? byUnlocked
            ? 0xffedd5
            : railSheen
          : isFreight
            ? 0xfef3c7
            : !layout.isDoubleTrack && lane.isMainline
              ? 0xfef3c7
              : railSheen;

      if (showSleepers) {
        drawSleepersBetween(g, pStart.x, pStart.y, pEnd.x, pEnd.y, tieSpace, tieHalf, tieW, sleeperCol, 0.62);
      }

      drawSteelRailSegment(
        g,
        pStart.x,
        pStart.y,
        pEnd.x,
        pEnd.y,
        laneW,
        railBg,
        coreCol,
        sheenCol,
        0.96
      );

      // Smooth C1 S-curve throat splay on left (-along) end (e.g. DDT center island platform split or Bekasi DDT transition!)
      if (hasLeftSplay && lane.throatLeftAcross !== undefined) {
        const splayPts = sampleWeselLinePoints(
          layout,
          { along: -splayAnchor, across: lane.across },
          { along: -splayTarget, across: lane.throatLeftAcross },
          6
        );
        if (showSleepers) {
          drawSleepersAlongPoints(g, splayPts, tieSpace, tieHalf, tieW, sleeperCol, 0.60);
        }
        drawSteelRailPolyline(g, splayPts, laneW, railBg, coreCol, sheenCol, 0.96);
        if (splayTarget < layout.outerThroatHalfLen - 1e-4) {
          const tA = emplasemenLocalToWorld(layout, -splayTarget, lane.throatLeftAcross);
          const tB = emplasemenLocalToWorld(layout, -layout.outerThroatHalfLen, lane.throatLeftAcross);
          if (showSleepers) drawSleepersBetween(g, tA.x, tA.y, tB.x, tB.y, tieSpace, tieHalf, tieW, sleeperCol, 0.60);
          drawSteelRailSegment(g, tA.x, tA.y, tB.x, tB.y, laneW, railBg, coreCol, sheenCol, 0.96);
        }
      }

      // Smooth C1 S-curve throat splay on right (+along) end
      if (hasRightSplay && lane.throatRightAcross !== undefined) {
        const splayPts = sampleWeselLinePoints(
          layout,
          { along: splayAnchor, across: lane.across },
          { along: splayTarget, across: lane.throatRightAcross },
          6
        );
        if (showSleepers) {
          drawSleepersAlongPoints(g, splayPts, tieSpace, tieHalf, tieW, sleeperCol, 0.60);
        }
        drawSteelRailPolyline(g, splayPts, laneW, railBg, coreCol, sheenCol, 0.96);
        if (splayTarget < layout.outerThroatHalfLen - 1e-4) {
          const tA = emplasemenLocalToWorld(layout, splayTarget, lane.throatRightAcross);
          const tB = emplasemenLocalToWorld(layout, layout.outerThroatHalfLen, lane.throatRightAcross);
          if (showSleepers) drawSleepersBetween(g, tA.x, tA.y, tB.x, tB.y, tieSpace, tieHalf, tieW, sleeperCol, 0.60);
          drawSteelRailSegment(g, tA.x, tA.y, tB.x, tB.y, laneW, railBg, coreCol, sheenCol, 0.96);
        }
      }

      // Red rail buffer stop (badug) on every unconnected dead-end (skip if a turnout/lead wesel joins that end!)
      if (lane.connectsAt === 'left' || lane.connectsAt === 'right') {
        const closedEnd: 'left' | 'right' = lane.connectsAt === 'left' ? 'right' : 'left';
        const closedAlong = closedEnd === 'right' ? rightSpan : -leftSpan;
        const hasTurnoutAtClosedEnd = layout.wesels.some(
          (w) =>
            (w.end === closedEnd ||
              Math.abs(w.toLocal.along - closedAlong) < 0.14 ||
              Math.abs(w.fromLocal.along - closedAlong) < 0.14) &&
            (w.kind === 'turnout' ||
              w.kind === 'depot_lead' ||
              w.kind === 'freight_lead' ||
              w.kind === 'balai_yasa_lead') &&
            (Math.abs(w.toLocal.across - lane.across) < 1e-3 ||
              Math.abs(w.fromLocal.across - lane.across) < 1e-3)
        );
        if (!hasTurnoutAtClosedEnd) {
          const bufAlong = lane.connectsAt === 'left' ? rightSpan : -leftSpan;
          const bA = emplasemenLocalToWorld(layout, bufAlong, lane.across - railOuterW * 0.95);
          const bB = emplasemenLocalToWorld(layout, bufAlong, lane.across + railOuterW * 0.95);
          g.moveTo(bA.x, bA.y)
            .lineTo(bB.x, bB.y)
            .stroke({ color: 0xd9381e, width: Math.max(0.03, railOuterW * 0.62), alpha: 0.96 });
        }
      }

      if (showDetailLabels) {
        const numPt = emplasemenLocalToWorld(layout, 0, lane.across - layout.lanePitch * 0.24);
        putPooledLabel(
          `TRK_${st.id}_${lane.roman}`,
          lane.roman,
          numPt.x,
          numPt.y,
          layout.angle,
          labelStyleTrack,
          isFreight ? 0.54 : isDepot || isBy || isDeadEnd ? 0.52 : 0.60
        );
      }
    }

    // E2. Dedicated Manggarai Descending Wesel Ramp (Gambir/Cikini Upper Viaduct -> Ground Level Peron Tingkat Dasar!)
    // Drawn AFTER ground tracks and BEFORE the upper deck so it visibly descends from the viaduct onto Ground Level!
    if (layout.upperToGroundRamp && layout.upperToGroundRamp.centerPts.length >= 2) {
      const ramp = layout.upperToGroundRamp;
      const rOuterW = Math.max(0.070, Math.min(0.115, layout.lanePitch * 0.28));
      const baseHalfRampDeck = DOUBLE_TRACK_LANE_OFFSET + 0.14;
      const lastIdx = ramp.centerPts.length - 1;
      const leftEdge: number[] = [];
      const rightEdge: number[] = [];
      // Taper concrete deck edges cleanly at the upper turnout & ground landing so no blunt slab juts across SEG_CKI_MRI!
      const deckHalfWidthAt = (idx: number): number => {
        const frac = lastIdx > 0 ? idx / lastIdx : 0.5;
        const startFade = Math.min(1, frac / 0.16);
        const endFade = Math.min(1, (1 - frac) / 0.14);
        const taper = 0.28 + 0.72 * Math.min(startFade, endFade);
        return DOUBLE_TRACK_LANE_OFFSET + 0.03 + (baseHalfRampDeck - (DOUBLE_TRACK_LANE_OFFSET + 0.03)) * taper;
      };
      for (let i = 0; i <= lastIdx; i++) {
        const p = ramp.centerPts[i];
        const hw = deckHalfWidthAt(i);
        leftEdge.push(p.x - p.nx * hw, p.y - p.ny * hw);
      }
      for (let i = lastIdx; i >= 0; i--) {
        const p = ramp.centerPts[i];
        const hw = deckHalfWidthAt(i);
        rightEdge.push(p.x + p.nx * hw, p.y + p.ny * hw);
      }
      g.poly([...leftEdge, ...rightEdge])
        .fill({ color: isDarkTheme ? 0x263547 : 0xd5dee8, alpha: 0.88 })
        .stroke({ color: isDarkTheme ? 0x94a3b8 : 0x475569, width: Math.max(0.016, 0.85 * invScale), alpha: 0.82 });

      if (showSleepers) {
        drawSleepersAlongPoints(
          g,
          ramp.centerPts,
          Math.max(0.09, rOuterW * 1.15),
          DOUBLE_TRACK_LANE_OFFSET + 0.07,
          Math.max(0.014, rOuterW * 0.22),
          sleeperCol,
          0.56
        );
      }

      for (const railPts of [ramp.railLeftPts, ramp.railRightPts]) {
        if (railPts.length < 2) continue;
        g.moveTo(railPts[0].x, railPts[0].y);
        for (let i = 1; i < railPts.length; i++) g.lineTo(railPts[i].x, railPts[i].y);
        g.stroke({ color: railBg, width: rOuterW, alpha: 0.94, cap: 'butt', join: 'round' });
        g.moveTo(railPts[0].x, railPts[0].y);
        for (let i = 1; i < railPts.length; i++) g.lineTo(railPts[i].x, railPts[i].y);
        g.stroke({ color: railMain, width: rOuterW * 0.64, alpha: 0.95, cap: 'butt', join: 'round' });
        g.moveTo(railPts[0].x, railPts[0].y);
        for (let i = 1; i < railPts.length; i++) g.lineTo(railPts[i].x, railPts[i].y);
        g.stroke({ color: railSheen, width: rOuterW * 0.28, alpha: 0.88, cap: 'butt', join: 'round' });
      }

      // Seamless bridge rails connecting ramp ground entry directly onto Ground Tracks I & II (zero floating gap!)
      for (const br of ramp.groundBridgeRails ?? []) {
        if (showSleepers) {
          drawSleepersBetween(
            g,
            br.p0.x,
            br.p0.y,
            br.p1.x,
            br.p1.y,
            tieSpace,
            tieHalf,
            tieW,
            sleeperCol,
            0.56
          );
        }
        drawSteelRailSegment(
          g,
          br.p0.x,
          br.p0.y,
          br.p1.x,
          br.p1.y,
          rOuterW,
          railBg,
          railMain,
          railSheen,
          0.96
        );
      }

      // Highlight diverging wesel node at top of ramp (Cikini viaduct turnout)
      g.circle(ramp.upperSwitchPt.x, ramp.upperSwitchPt.y, Math.max(0.048, rOuterW * 0.72))
        .fill({ color: 0xf59e0b, alpha: 0.92 })
        .stroke({ color: 0x0f172a, width: Math.max(0.014, 0.65 * invScale), alpha: 0.95 });

      if (showDetailLabels) {
        const midPt = ramp.centerPts[Math.floor(ramp.centerPts.length * 0.52)];
        let lblAng = midPt.angle;
        if (lblAng > Math.PI * 0.5) lblAng -= Math.PI;
        if (lblAng < -Math.PI * 0.5) lblAng += Math.PI;
        putPooledLabel(
          `RAMP_GMR_${st.id}`,
          ramp.label,
          midPt.x + midPt.nx * (baseHalfRampDeck + 0.14),
          midPt.y + midPt.ny * (baseHalfRampDeck + 0.14),
          lblAng,
          labelStyleTrack,
          0.46
        );
      }
    }

    // F. Elevated 2nd-Level Viaduct Deck (Manggarai Sentral Lt. 2 Layang & Kampung Bandan Lt. 2 Atas!)
    // Drawn onto `upperDeckGraphics` (layered ABOVE ground trains and BELOW elevated trains!)
    // so ground trains literally pass UNDERNEATH the viaduct overlay while elevated trains ride ON TOP!
    if (layout.upperDeck) {
      const ug = upperDeckGraphics ?? g;
      const upper = layout.upperDeck;
      const uRailOuterW = Math.max(0.072, Math.min(0.118, upper.lanePitch * 0.29));
      const uTieHalf = uRailOuterW * 0.76;
      const uTieSpace = Math.max(0.09, uRailOuterW * 1.15);
      const uTieW = Math.max(0.014, uRailOuterW * 0.22);

      // Keep elevated concrete bridge slab crisp over the station/crossing footprint so ground wesels outside remain clearly visible!
      const bridgeDeckHalfLen = Math.min(
        upper.outerThroatHalfLen * 0.96,
        Math.max(upper.innerThroatHalfLen * 1.02, upper.platformHalfLen * 1.28)
      );

      // Soft elevated bridge drop shadow offset slightly SE
      const isManggaraiUpper = st.id === 'MRI';
      const shadowFrame = {
        center: { x: upper.center.x + 0.14, y: upper.center.y + 0.18 },
        cosA: upper.cosA,
        sinA: upper.sinA,
      };
      drawLocalQuad(
        ug,
        shadowFrame,
        -bridgeDeckHalfLen,
        bridgeDeckHalfLen,
        -upper.totalHalfWidth,
        upper.totalHalfWidth
      ).fill({
        color: 0x0f172a,
        alpha: isManggaraiUpper ? (isDarkTheme ? 0.28 : 0.16) : isDarkTheme ? 0.44 : 0.26,
      });

      // Elevated concrete viaduct deck slab + parapet walls:
      // At Manggarai (`MRI`), render the viaduct slab slightly translucent so the underlying ground wesel
      // transitions & descending Gambir ramp remain clearly readable beneath the elevated tracks!
      const deckFillAlpha = isManggaraiUpper
        ? isDarkTheme
          ? 0.56
          : 0.52
        : 0.94;
      const peronUpperAlpha = isManggaraiUpper ? 0.74 : 0.96;
      drawLocalQuad(
        ug,
        upper,
        -bridgeDeckHalfLen,
        bridgeDeckHalfLen,
        -upper.totalHalfWidth,
        upper.totalHalfWidth
      )
        .fill({ color: isDarkTheme ? 0x1e293b : 0xdbe3ec, alpha: deckFillAlpha })
        .stroke({ color: isDarkTheme ? 0x94a3b8 : 0x475569, width: Math.max(0.025, 1.25 * invScale), alpha: 0.94 });

      // Upper-deck concrete PERONs
      for (const plat of upper.platforms) {
        drawLocalQuad(
          ug,
          upper,
          -plat.halfLen,
          plat.halfLen,
          plat.acrossCenter - plat.width * 0.5,
          plat.acrossCenter + plat.width * 0.5
        )
          .fill({ color: peronFill, alpha: peronUpperAlpha })
          .stroke({ color: peronStroke, width: Math.max(0.018, 0.75 * invScale), alpha: 0.90 });

        const eA = emplasemenLocalToWorld(upper, -plat.halfLen * 0.90, plat.acrossCenter - plat.width * 0.34);
        const eB = emplasemenLocalToWorld(upper, plat.halfLen * 0.90, plat.acrossCenter - plat.width * 0.34);
        ug.moveTo(eA.x, eA.y)
          .lineTo(eB.x, eB.y)
          .stroke({ color: 0xd97706, width: Math.max(0.014, 0.65 * invScale), alpha: 0.74 });

        if (showDetailLabels) {
          const pC = emplasemenLocalToWorld(upper, 0, plat.acrossCenter);
          putPooledLabel(
            `PER_L2_${st.id}_${plat.id}`,
            'PERON',
            pC.x,
            pC.y,
            upper.angle,
            labelStylePeron,
            0.50
          );
        }
      }

      // Upper-deck smooth C1 S-curve wesels & scissor crossovers
      for (const w of upper.wesels) {
        const wPts = sampleWeselLinePoints(upper, w.fromLocal, w.toLocal, 6);
        if (showSleepers && wPts.length >= 2) {
          drawSleepersAlongPoints(ug, wPts, uTieSpace, uTieHalf * 0.85, uTieW, sleeperCol, 0.55);
        }
        drawSteelRailPolyline(ug, wPts, uRailOuterW * 0.85, railBg, railLoop, railSheen, 0.97);
      }

      // Upper-deck parallel elevated tracks (Manggarai L1–L4 / Kampung Bandan VII–VIII)
      for (const lane of upper.lanes) {
        const halfSpan = lane.isMainline ? upper.outerThroatHalfLen : lane.platformHalfLen;
        const pStart = emplasemenLocalToWorld(upper, -halfSpan, lane.across);
        const pEnd = emplasemenLocalToWorld(upper, halfSpan, lane.across);
        if (showSleepers) {
          drawSleepersBetween(ug, pStart.x, pStart.y, pEnd.x, pEnd.y, uTieSpace, uTieHalf, uTieW, sleeperCol, 0.62);
        }
        drawSteelRailSegment(
          ug,
          pStart.x,
          pStart.y,
          pEnd.x,
          pEnd.y,
          uRailOuterW,
          railBg,
          lane.isMainline ? railMain : railLoop,
          railSheen,
          0.98
        );
        if (showDetailLabels) {
          const numPt = emplasemenLocalToWorld(upper, 0, lane.across - upper.lanePitch * 0.24);
          putPooledLabel(
            `TRK_L2_${st.id}_${lane.roman}`,
            lane.roman,
            numPt.x,
            numPt.y,
            upper.angle,
            labelStyleTrack,
            0.56
          );
        }
      }

      if (showDetailLabels) {
        const uSignPt = emplasemenLocalToWorld(upper, 0, -upper.totalHalfWidth - 0.14);
        putPooledLabel(
          `SIGN_L2_${st.id}`,
          `${upper.label} (${upper.visualTrackCount}J)`,
          uSignPt.x,
          uSignPt.y,
          upper.angle,
          labelStyleTrack,
          0.56
        );
      }
    }

    // G. Compact Station Signboard
    if (showDetailLabels) {
      const signPt = emplasemenLocalToWorld(
        layout,
        0,
        -layout.totalHalfWidth - 0.14
      );
      const extraTag = layout.upperDeck
        ? `${layout.visualTrackCount}J+${layout.upperDeck.visualTrackCount}J LAYANG`
        : layout.isTerminus
          ? `${layout.visualTrackCount}J · TERMINUS`
          : `${layout.visualTrackCount}J`;
      const schemaSuffix = layout.verification === 'schematic' ? ' · SKEMATIS' : '';
      putPooledLabel(
        `SIGN_${st.id}`,
        `${st.name.toUpperCase()} (${extraTag}${schemaSuffix})`,
        signPt.x,
        signPt.y,
        layout.angle,
        labelStyleTrack,
        0.66
      );
    }
  }

  // 2. Render Compact External Depo Stabling Yards (ONLY for any station without integrated Depo — skips all integrated complexes!)
  for (const st of Object.values(state.stations)) {
    if (!st.unlocked || !stationHasMapDepot(st) || stationHasIntegratedDepot(st.id, st)) continue;
    const depo: DepoYardLayout | null = getCachedDepoYardLayout(state, st.id);
    if (!depo) continue;

    const rPad = depo.sidingHalfLen + depo.throatLen + 4.0;
    if (
      depo.center.x + rPad < viewBounds.minX ||
      depo.center.x - rPad > viewBounds.maxX ||
      depo.center.y + rPad < viewBounds.minY ||
      depo.center.y - rPad > viewBounds.maxY
    ) {
      continue;
    }

    const railW = Math.max(0.065, depo.lanePitch * 0.28);

    // Direct straight-segmented Depo rail lead from host station throat -> elbow -> Depo entry throat!
    if (depo.leadPoints.length >= 2) {
      for (let i = 0; i < depo.leadPoints.length - 1; i++) {
        const a = depo.leadPoints[i];
        const b = depo.leadPoints[i + 1];
        drawSteelRailSegment(g, a.x, a.y, b.x, b.y, railW, railBg, railDepot, 0xbae6fd, 0.94);
      }
    }

    const halfW = ((depo.sidingCount - 1) * 0.5 + 0.68) * depo.lanePitch;
    const throatAlong = depo.throatSide * (depo.sidingHalfLen + depo.throatLen);
    const fanStartAlong = depo.throatSide * depo.sidingHalfLen;
    const deadEndAlong = -depo.throatSide * depo.sidingHalfLen;

    // Thin clean cobalt outline frame (NO opaque background box!)
    const yardPts = [
      emplasemenLocalToWorld(depo, throatAlong, -railW * 1.4),
      emplasemenLocalToWorld(depo, fanStartAlong, -halfW),
      emplasemenLocalToWorld(depo, deadEndAlong * 1.06, -halfW),
      emplasemenLocalToWorld(depo, deadEndAlong * 1.06, halfW),
      emplasemenLocalToWorld(depo, fanStartAlong, halfW),
      emplasemenLocalToWorld(depo, throatAlong, railW * 1.4),
    ];
    const yardFlat: number[] = [];
    for (const yp of yardPts) yardFlat.push(yp.x, yp.y);
    g.poly(yardFlat).stroke({ color: 0x0284c7, width: Math.max(0.02, 1.1 * invScale), alpha: 0.80 });

    const throatPt = emplasemenLocalToWorld(depo, throatAlong, 0);
    for (let i = 0; i < depo.sidingAcross.length; i++) {
      const ac = depo.sidingAcross[i];
      const pIn = emplasemenLocalToWorld(depo, fanStartAlong, ac);
      const pOut = emplasemenLocalToWorld(depo, deadEndAlong, ac);
      // Clean straight ladder turnout
      drawSteelRailSegment(g, throatPt.x, throatPt.y, pIn.x, pIn.y, railW * 0.85, railBg, railDepot, 0xbae6fd, 0.92);
      // Parallel stabling track
      drawSteelRailSegment(g, pIn.x, pIn.y, pOut.x, pOut.y, railW, railBg, railDepot, 0xbae6fd, 0.95);
      // Red rail buffer stop
      const bA = emplasemenLocalToWorld(depo, deadEndAlong, ac - railW * 0.9);
      const bB = emplasemenLocalToWorld(depo, deadEndAlong, ac + railW * 0.9);
      g.moveTo(bA.x, bA.y)
        .lineTo(bB.x, bB.y)
        .stroke({ color: 0xd9381e, width: Math.max(0.03, railW * 0.62), alpha: 0.96 });
    }

    // Blue steel Depo maintenance shed covering top siding D1
    const shedAcross = depo.sidingAcross[0];
    drawLocalQuad(
      g,
      depo,
      -depo.sidingHalfLen * 0.58,
      depo.sidingHalfLen * 0.58,
      shedAcross - depo.lanePitch * 0.30,
      shedAcross + depo.lanePitch * 0.30
    )
      .fill({ color: 0x0369a1, alpha: 0.86 })
      .stroke({ color: 0xe0f2fe, width: Math.max(0.015, 0.7 * invScale), alpha: 0.9 });

    // Blue shunting dwarf signal at Depo entry throat
    const dwarfPt = emplasemenLocalToWorld(
      depo,
      depo.throatSide * (depo.sidingHalfLen + depo.throatLen * 0.72),
      halfW * 0.42
    );
    g.circle(dwarfPt.x, dwarfPt.y, Math.max(0.035, 1.5 * invScale))
      .fill({ color: 0x0f172a, alpha: 0.95 })
      .circle(dwarfPt.x, dwarfPt.y, Math.max(0.02, 0.85 * invScale))
      .fill({ color: 0x38bdf8, alpha: 0.98 });
  }

  for (const [k, lbl] of labelPool.entries()) {
    if (!usedLabels.has(k)) lbl.visible = false;
  }
  return renderedStationIds;
}

/**
 * Renders 60 FPS live signaling visuals:
 * 1. Compact block occupancy line highlight (sleek thin rail accent at 85%+ zoom — zero thick background smear!)
 * 2. Fit-in-line animated directional route arrows (`>>>`)
 * 3. Intermediate ABS signals on multi-block double-track segments
 * 4. 85%+ zoom emplasemen signals (`SK`, `SM`, `SL` shunt) & active straight diverging wesel highlights
 * 5. Compact station queue pulse indicators
 */
export function renderDynamicSignalingLayer(
  g: Graphics,
  state: GameState,
  snapshot: NetworkSignalSnapshot,
  cameraScale: number,
  nowMs: number,
  viewBounds: ViewBounds,
  emplasemenOverlayActive = cameraScale >= EMPLASEMEN_DETAIL_MIN_ZOOM,
  renderedEmplasemenIds?: ReadonlySet<string>
) {
  g.clear();
  const invScale = 1 / Math.max(0.35, cameraScale);
  const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.006);

  // 1. Live Directional Block Occupancy Highlighting (sleek rail-fitted line, zero thick background blotch!)
  if (cameraScale >= 1.35) {
    const occStrokeW = emplasemenOverlayActive
      ? Math.max(0.055, Math.min(0.11, 2.0 * invScale))
      : Math.max(0.12, Math.min(0.85, 1.6 * invScale));
    for (const occ of snapshot.occupiedBlocks.values()) {
      const seg = state.segments[occ.segId];
      if (!seg || !seg.unlocked) continue;
      const poly = getAlignedSegmentPolyline(state, seg);
      if (poly.points.length < 2) continue;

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

      const reversed = isSegmentReversed(seg, occ.fromStId);
      const blkBounds = getBlockProgressBoundsForSegment(seg, occ.blockIndex, reversed);
      let startS = blkBounds.start * poly.totalLen;
      let endS = blkBounds.end * poly.totalLen;
      if (emplasemenOverlayActive) {
        const fromTrim = reversed ? poly.trimEndArc : poly.trimStartArc;
        const toTrim = reversed ? poly.trimStartArc : poly.trimEndArc;
        startS = Math.max(startS, fromTrim);
        endS = Math.min(endS, Math.max(fromTrim, poly.totalLen - toTrim));
      }
      if (endS - startS <= 0.12) continue;

      const midSample = samplePolylineWithNormal(poly, (startS + endS) * 0.5, reversed);
      const isDdtOcc = isDoubleDoubleTrackSegment(seg);
      const ddtOff = isDdtOcc
        ? getDdtLateralPairShift(midSample.nx, midSample.ny, occ.dirKey.endsWith('_KRL'))
        : 0;
      const rightOff = (seg.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0) + ddtOff;
      const pts = extractPolylineSubRange(
        poly,
        startS / Math.max(0.001, poly.totalLen),
        endS / Math.max(0.001, poly.totalLen),
        reversed,
        rightOff,
        emplasemenOverlayActive ? 0.35 : 1.0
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
      const alpha = occ.isBlb || occ.isHeldAtSignal ? 0.55 + pulse * 0.25 : 0.42;

      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
      g.stroke({ color, width: occStrokeW, alpha, cap: 'round', join: 'round' });
    }
  }

  // 2. Fit-in-line Animated Directional Route Arrows (`>>>`)
  renderAnimatedRouteArrows(
    g,
    state,
    snapshot.activeRouteLocks,
    cameraScale,
    nowMs,
    viewBounds,
    emplasemenOverlayActive
  );

  // 3. Intermediate Automatic Block Signals (ABS) — supports both standard multi-block AND Track Editor custom signals!
  if (cameraScale >= 1.6) {
    const absUnit = Math.max(0.055, Math.min(0.35, 1.8 * invScale));
    for (const seg of Object.values(state.segments)) {
      if (!seg.unlocked) continue;
      const hasCustomSignals = Boolean(seg.customBlockSignals && seg.customBlockSignals.length > 0);
      if (!seg.isDoubleTrack && !hasCustomSignals) continue;
      if (!hasCustomSignals && cameraScale < 2.2) continue;
      const blockCount = getSegmentBlockCount(seg);
      if (blockCount < 2) continue;
      const poly = getAlignedSegmentPolyline(state, seg);
      if (poly.points.length < 2) continue;

      const pA = poly.points[0];
      const pB = poly.points[poly.points.length - 1];
      if (
        Math.max(pA.x, pB.x) < viewBounds.minX - 10 ||
        Math.min(pA.x, pB.x) > viewBounds.maxX + 10 ||
        Math.max(pA.y, pB.y) < viewBounds.minY - 10 ||
        Math.min(pA.y, pB.y) > viewBounds.maxY + 10
      ) {
        continue;
      }

      const dirList = seg.isDoubleTrack
        ? [
            { dirKey: 'AB' as const, reversed: false },
            { dirKey: 'BA' as const, reversed: true },
          ]
        : [{ dirKey: 'SINGLE' as const, reversed: false }];

      for (const dirInfo of dirList) {
        const bounds = getSegmentBlockBoundaries(seg, dirInfo.reversed);
        for (let b = 1; b < blockCount; b++) {
          const frac = bounds[b] ?? b / blockCount;
          const s = samplePolylineWithNormal(poly, frac * poly.totalLen, dirInfo.reversed);
          const laneShift = seg.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0;
          const mastX = s.x + s.nx * (laneShift + absUnit * 1.9);
          const mastY = s.y + s.ny * (laneShift + absUnit * 1.9);
          const aspect = snapshot.intermediateSignals.get(`${seg.id}:${dirInfo.dirKey}:${b}`) ?? 'green';

          if (emplasemenOverlayActive) {
            drawThreeAspectSignalHead(g, mastX, mastY, s.angle, aspect, absUnit, false);
          } else {
            const col = getSignalAspectColor(aspect);
            g.circle(mastX, mastY, absUnit * 1.1)
              .fill({ color: 0x0f172a, alpha: 0.92 })
              .circle(mastX, mastY, absUnit * 0.65)
              .fill({ color: col, alpha: 0.98 });
          }
        }
      }
    }
  }

  // 4. 85%+ Emplasemen Active Wesel Highlights + 3-Aspect Starter (`SK`), Home (`SM`) & Shunt (`SL`) Signals
  if (emplasemenOverlayActive) {
    const incidentMap = getIncidentSegmentsMap(state.segments);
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
      if (renderedEmplasemenIds && !renderedEmplasemenIds.has(st.id)) continue;
      const layout = getCachedStationEmplasemen(state, st.id);
      if (!layout) continue;

      const rPad = layout.outerThroatHalfLen + 2.0;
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

      // A. Highlight actively lined straight diverging wesels!
      for (const lock of stLocks) {
        if (lock.weselState !== 'reverse') continue;
        const col = getSignalAspectColor(lock.aspect);
        for (const w of layout.wesels) {
          if (w.kind !== 'turnout' || w.targetTrackNo !== lock.platformTrack) continue;
          const pts = sampleWeselLinePoints(layout, w.fromLocal, w.toLocal, 2);
          g.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
          g.stroke({
            color: col,
            width: Math.max(0.06, layout.lanePitch * 0.22),
            alpha: 0.92,
            cap: 'round',
          });
        }
      }

      // Highlight occupied passenger platform track rails cleanly across BOTH Ground Level and Upper Deck!
      const passengerLanes = layout.lanes.filter((l) => typeof l.trackNo === 'number');
      const upperPassengerLanes = (layout.upperDeck?.lanes ?? []).filter(
        (l) => typeof l.trackNo === 'number'
      );
      for (const trackNo of occPlats.keys()) {
        const upperLane = upperPassengerLanes.find((l) => l.trackNo === trackNo);
        if (upperLane && layout.upperDeck) {
          const a = emplasemenLocalToWorld(
            layout.upperDeck,
            -upperLane.platformHalfLen * 0.92,
            upperLane.across
          );
          const b = emplasemenLocalToWorld(
            layout.upperDeck,
            upperLane.platformHalfLen * 0.92,
            upperLane.across
          );
          g.moveTo(a.x, a.y)
            .lineTo(b.x, b.y)
            .stroke({
              color: 0xef4444,
              width: Math.max(0.055, layout.upperDeck.lanePitch * 0.20),
              alpha: 0.48,
              cap: 'round',
            });
          continue;
        }
        const lane =
          passengerLanes.find((l) => l.trackNo === trackNo) ??
          passengerLanes[(trackNo - 1) % Math.max(1, passengerLanes.length)];
        if (!lane) continue;
        const a = emplasemenLocalToWorld(layout, -lane.platformHalfLen * 0.92, lane.across);
        const b = emplasemenLocalToWorld(layout, lane.platformHalfLen * 0.92, lane.across);
        g.moveTo(a.x, a.y)
          .lineTo(b.x, b.y)
          .stroke({
            color: 0xef4444,
            width: Math.max(0.055, layout.lanePitch * 0.20),
            alpha: 0.48,
            cap: 'round',
          });
      }

      const worstAspect = (a: SignalAspect, b: SignalAspect): SignalAspect =>
        a === 'red' || b === 'red' ? 'red' : a === 'yellow' || b === 'yellow' ? 'yellow' : 'green';

      const upperSegSet = layout.upperDeck ? new Set(layout.upperDeck.segmentIds) : null;
      const decksToSignal: Array<{
        frame: Pick<StationEmplasemenLayout, 'center' | 'angle' | 'cosA' | 'sinA' | 'lanePitch' | 'signals'>;
        isUpper: boolean;
      }> = [{ frame: layout, isUpper: false }];
      if (layout.upperDeck) {
        decksToSignal.push({ frame: layout.upperDeck, isUpper: true });
      }

      const fullThreeLamp = cameraScale >= EMPLASEMEN_FULL_DETAIL_ZOOM * 0.90;

      for (const { frame: deckFrame, isUpper } of decksToSignal) {
        let leftStarter: SignalAspect = 'green';
        let rightStarter: SignalAspect = 'green';
        let leftHome: SignalAspect = 'green';
        let rightHome: SignalAspect = 'green';

        const incSegs = incidentMap.get(st.id) ?? [];
        for (let si = 0; si < incSegs.length; si++) {
          const seg = incSegs[si];
          if (!seg.unlocked) continue;
          if (upperSegSet) {
            const belongsUpper = upperSegSet.has(seg.id);
            if (isUpper !== belongsUpper) continue;
          }
          const otherId = seg.fromId === st.id ? seg.toId : seg.fromId;
          const otherSt = state.stations[otherId];
          if (!otherSt) continue;
          const poly = getAlignedSegmentPolyline(state, seg);
          const rev = seg.toId === st.id;
          const sOut = samplePolylineWithNormal(poly, Math.min(2.0, poly.totalLen * 0.25), rev);
          const dot = (sOut.x - deckFrame.center.x) * deckFrame.cosA + (sOut.y - deckFrame.center.y) * deckFrame.sinA;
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

        const sigUnit = Math.max(0.036, Math.min(0.095, deckFrame.lanePitch * 0.21));
        for (const sig of deckFrame.signals) {
          const wp = emplasemenLocalToWorld(deckFrame, sig.local.along, sig.local.across);
          if (sig.kind === 'shunt') {
            const shuntCol = sig.label === 'SL-BY' ? 0xf37021 : 0x38bdf8;
            g.circle(wp.x, wp.y, Math.max(0.032, 1.5 * invScale))
              .fill({ color: 0x0f172a, alpha: 0.96 })
              .circle(wp.x, wp.y, Math.max(0.018, 0.85 * invScale))
              .fill({ color: shuntCol, alpha: 0.98 });
            continue;
          }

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
            } else if (!isUpper && sig.trackNo && occPlats.has(sig.trackNo)) {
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
              deckFrame.angle,
              aspect,
              sigUnit,
              sig.kind === 'starter'
            );
          } else {
            const col = getSignalAspectColor(aspect);
            const dotR = Math.max(0.035, 1.6 * invScale);
            g.circle(wp.x, wp.y, dotR * 1.45)
              .fill({ color: 0x0f172a, alpha: 0.9 })
              .circle(wp.x, wp.y, dotR)
              .fill({ color: col, alpha: 0.98 });
          }
        }
      }
    }
  }

  // 5. Compact Station Signal-Queue Indicator Pulse (visible at ALL zoom levels when >= 1 train is queued!)
  for (const [stId, qCount] of snapshot.stationQueueCounts.entries()) {
    if (qCount <= 0) continue;
    const layout = getCachedStationEmplasemen(state, stId);
    if (!layout) continue;
    const r = (4.2 + pulse * 1.6) * invScale;
    g.circle(layout.center.x, layout.center.y, r)
      .stroke({ color: 0xef4444, width: 1.4 * invScale, alpha: 0.65 + pulse * 0.3 });
  }
}

/**
 * Helper used by `tracksLayer` to render crisp Single Track vs Double Track rails.
 * - Below 85% zoom (Network view): 1/3 thickness on the EXACT unified aligned polyline (`poly.points`)!
 * - At 85%+ zoom (`emplasemenOverlayActive === true`): ZERO colored/grey background slabs — pure crisp
 *   parallel steel rail geometry along the EXACT same curve trimmed cleanly at station throats (`poly.openPts`)!
 */
export function drawDetailedSegmentTrack(
  g: Graphics,
  state: GameState,
  segId: string,
  railWorldScale: number,
  cameraScale: number,
  isDarkTheme: boolean,
  emplasemenOverlayActive = cameraScale >= EMPLASEMEN_DETAIL_MIN_ZOOM
) {
  const seg = state.segments[segId];
  if (!seg || !seg.unlocked) return;
  const poly = getAlignedSegmentPolyline(state, seg);
  if (poly.points.length < 2) return;

  const invScale = 1 / Math.max(0.35, cameraScale);
  let pts: ReadonlyArray<{ x: number; y: number; nx?: number; ny?: number }> = poly.points;

  if (emplasemenOverlayActive) {
    pts = poly.openPts;
    if (pts.length < 2) return;
  }

  pts = getPolylineForZoom(pts, cameraScale);

  const isDdt = isDoubleDoubleTrackSegment(seg);

  // Network view (< 85%): subtle slim 1/3-scale ballast bed with readable screen-pixel minimum!
  // Zoomed-in view (>= 85%): ZERO colored/grey ballast background behind tracks — pure steel rail geometry!
  if (!emplasemenOverlayActive) {
    const doubleGaugeW = Math.max(2.1 * invScale, Math.max(0.76, 1.48 * railWorldScale));
    const singleGaugeW = Math.max(1.3 * invScale, Math.max(0.42, 0.96 * railWorldScale));
    const ballastW = isDdt ? doubleGaugeW * 1.85 : seg.isDoubleTrack ? doubleGaugeW : singleGaugeW;
    const ballastColor = isDarkTheme ? 0x1e293b : 0x475569;

    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.stroke({
      color: ballastColor,
      width: ballastW,
      ...getLineEnds(ballastW, cameraScale),
    });
  }

  if (isDdt) {
    // Jatinegara–Bekasi DOUBLE-DOUBLE TRACK (4 parallel steel rails):
    // - North pair (-DDT_TRACK_PAIR_OFFSET ± 0.18): dedicated KA Jarak Jauh double track
    // - South pair (+DDT_TRACK_PAIR_OFFSET ± 0.18): dedicated KRL Commuter Line electrified double track
    const railBedW = emplasemenOverlayActive
      ? Math.max(0.075, 1.32 * invScale)
      : Math.max(0.62 * invScale, Math.max(0.11, 0.26 * railWorldScale));
    const railSheenW = emplasemenOverlayActive
      ? Math.max(0.032, 0.62 * invScale)
      : Math.max(0.28 * invScale, Math.max(0.055, 0.13 * railWorldScale));

    const getPtNormal = (i: number): { nx: number; ny: number } => {
      const pt = pts[i];
      if (typeof pt.nx === 'number' && typeof pt.ny === 'number') return { nx: pt.nx, ny: pt.ny };
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      return { nx: -dy / len, ny: dx / len };
    };
    const midN = getPtNormal(Math.floor(pts.length * 0.5));
    const krlCenterOff = getDdtLateralPairShift(midN.nx, midN.ny, true);
    const kajjCenterOff = getDdtLateralPairShift(midN.nx, midN.ny, false);

    const railSpecs: Array<{ off: number; sheen: number }> = [
      { off: kajjCenterOff - DOUBLE_TRACK_LANE_OFFSET, sheen: 0xf8fafc },
      { off: kajjCenterOff + DOUBLE_TRACK_LANE_OFFSET, sheen: 0xf8fafc },
      { off: krlCenterOff - DOUBLE_TRACK_LANE_OFFSET, sheen: 0xbae6fd },
      { off: krlCenterOff + DOUBLE_TRACK_LANE_OFFSET, sheen: 0xbae6fd },
    ];

    for (const rs of railSpecs) {
      const offsetPt = (i: number): { x: number; y: number } => {
        const pt = pts[i];
        const n = getPtNormal(i);
        return { x: pt.x + n.nx * rs.off, y: pt.y + n.ny * rs.off };
      };
      const p0 = offsetPt(0);
      g.moveTo(p0.x, p0.y);
      for (let i = 1; i < pts.length; i++) {
        const pi = offsetPt(i);
        g.lineTo(pi.x, pi.y);
      }
      g.stroke({ color: 0x0f172a, width: railBedW, alpha: 0.92, cap: 'butt', join: getLineEnds(railBedW, cameraScale).join });

      g.moveTo(p0.x, p0.y);
      for (let i = 1; i < pts.length; i++) {
        const pi = offsetPt(i);
        g.lineTo(pi.x, pi.y);
      }
      g.stroke({ color: rs.sheen, width: railSheenW, alpha: 0.95, cap: 'butt', join: getLineEnds(railSheenW, cameraScale).join });
    }
  } else if (seg.isDoubleTrack) {
    // TWO clearly separated parallel steel rails (±DOUBLE_TRACK_LANE_OFFSET = ±0.18)
    const railBedW = emplasemenOverlayActive
      ? Math.max(0.085, 1.45 * invScale)
      : Math.max(0.75 * invScale, Math.max(0.14, 0.34 * railWorldScale));
    const railSheenW = emplasemenOverlayActive
      ? Math.max(0.036, 0.68 * invScale)
      : Math.max(0.35 * invScale, Math.max(0.07, 0.17 * railWorldScale));

    for (const sign of [-1, 1] as const) {
      const off = DOUBLE_TRACK_LANE_OFFSET * sign;
      const offsetPt = (i: number): { x: number; y: number } => {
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

      const p0 = offsetPt(0);
      g.moveTo(p0.x, p0.y);
      for (let i = 1; i < pts.length; i++) {
        const pi = offsetPt(i);
        g.lineTo(pi.x, pi.y);
      }
      g.stroke({ color: 0x0f172a, width: railBedW, alpha: 0.92, cap: 'butt', join: getLineEnds(railBedW, cameraScale).join });

      g.moveTo(p0.x, p0.y);
      for (let i = 1; i < pts.length; i++) {
        const pi = offsetPt(i);
        g.lineTo(pi.x, pi.y);
      }
      g.stroke({ color: 0xf8fafc, width: railSheenW, alpha: 0.94, cap: 'butt', join: getLineEnds(railSheenW, cameraScale).join });
    }
  } else {
    // SINGLE TRACK: crisp single steel/amber rail (dark edge + amber-steel core at 85%+)
    const singleBedW = emplasemenOverlayActive
      ? Math.max(0.095, 1.55 * invScale)
      : Math.max(0.85 * invScale, Math.max(0.18, 0.48 * railWorldScale));
    if (emplasemenOverlayActive) {
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
      g.stroke({ color: 0x0f172a, width: singleBedW, alpha: 0.92, cap: 'butt', join: getLineEnds(singleBedW, cameraScale).join });
    }
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    const singleRailW = emplasemenOverlayActive ? singleBedW * 0.56 : singleBedW;
    g.stroke({
      color: isDarkTheme ? 0xfbbf24 : 0xd97706,
      width: singleRailW,
      alpha: 0.95,
      ...getLineEnds(singleRailW, cameraScale),
    });
  }
}

export function isSegmentAnyBlockOccupied(
  snapshot: NetworkSignalSnapshot,
  segId: string,
  isDoubleTrack: boolean,
  blockCount: number
): boolean {
  const dirs = isDoubleTrack
    ? (['AB', 'BA', 'AB_KAJJ', 'BA_KAJJ', 'AB_KRL', 'BA_KRL'] as const)
    : (['SINGLE'] as const);
  for (const d of dirs) {
    for (let b = 0; b < blockCount; b++) {
      if (snapshot.occupiedBlocks.has(getBlockKey(segId, d, b))) return true;
    }
  }
  return false;
}
