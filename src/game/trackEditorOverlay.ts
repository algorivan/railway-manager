import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import {
  computeHaversinePolylineKm,
  getActiveMapOverrides,
} from '../sim/mapOverrides';
import type { GameState, Station, TrackSegment } from '../sim/types';
import type { TrackEditorState } from '../store/useGameStore';
import { geoToIso, isoToGeo, type IsoPoint } from './isoProjection';
import {
  emplasemenLocalToWorld,
  getAlignedSegmentPolyline,
  getCachedStationEmplasemen,
  getSegmentEndpointThroatAnchor,
} from './stationEmplasemen2D';
import {
  getSegmentPolyline,
  samplePolylineWithNormal,
  type PolylineCache,
} from './trackSpline';

function samplePolylineAtFraction(poly: PolylineCache, frac: number) {
  return samplePolylineWithNormal(poly, Math.max(0, Math.min(1, frac)) * poly.totalLen, false);
}

export interface SegmentProjectionHit {
  seg: TrackSegment;
  dist: number;
  progress01: number;
  x: number;
  y: number;
  geo: { lat: number; lng: number };
}

export interface StationHit {
  station: Station;
  dist: number;
  x: number;
  y: number;
}

export type EditorHandleHit =
  | { kind: 'waypoint'; segId: string; index: number; x: number; y: number }
  | {
      kind: 'throat_anchor';
      segId: string;
      stationId: string;
      endpoint: 'from' | 'to';
      x: number;
      y: number;
    }
  | {
      kind: 'midpoint';
      segId: string;
      insertIndex: number;
      x: number;
      y: number;
      geo: { lat: number; lng: number };
    }
  | { kind: 'signal'; segId: string; signalId: string; x: number; y: number }
  | { kind: 'station'; stationId: string; x: number; y: number };

export type DepotAutoConnectHit =
  | { kind: 'station'; stationId: string; label: string; x: number; y: number; dist: number }
  | {
      kind: 'segment';
      segId: string;
      label: string;
      progress01: number;
      geo: { lat: number; lng: number };
      x: number;
      y: number;
      dist: number;
    };

/**
 * Finds the best nearby station or track segment to auto-connect a newly placed Standalone Depo
 * via a dedicated depot lead track (prefers a station when roughly as close as a mid-track split).
 */
export function findNearestDepotAutoConnectTarget(
  state: Pick<GameState, 'stations' | 'segments'>,
  wx: number,
  wy: number,
  maxWorldDist: number
): DepotAutoConnectHit | null {
  const stHit = findNearestStation(state, wx, wy, maxWorldDist);
  const segHit = findNearestSegmentProjection(state, wx, wy, maxWorldDist);
  if (stHit && (!segHit || stHit.dist <= segHit.dist * 1.25)) {
    return {
      kind: 'station',
      stationId: stHit.station.id,
      label: stHit.station.code,
      x: stHit.x,
      y: stHit.y,
      dist: stHit.dist,
    };
  }
  if (segHit) {
    return {
      kind: 'segment',
      segId: segHit.seg.id,
      label: segHit.seg.name,
      progress01: segHit.progress01,
      geo: segHit.geo,
      x: segHit.x,
      y: segHit.y,
      dist: segHit.dist,
    };
  }
  return null;
}

/** Projects a world coordinate `(wx, wy)` onto a segment's canonical aligned polyline. */
export function projectPointOntoSegment(
  state: Pick<GameState, 'stations' | 'segments'>,
  seg: TrackSegment,
  wx: number,
  wy: number
): SegmentProjectionHit | null {
  const aligned = getAlignedSegmentPolyline(state, seg);
  const pts = aligned.points.length >= 2 ? aligned.points : getSegmentPolyline(state, seg).points;
  const cum = aligned.points.length >= 2 ? aligned.cumLen : getSegmentPolyline(state, seg).cumLen;
  const totalLen = Math.max(
    0.001,
    aligned.points.length >= 2 ? aligned.totalLen : getSegmentPolyline(state, seg).totalLen
  );
  if (pts.length < 2) return null;

  let bestDistSq = Infinity;
  let bestX = pts[0].x;
  let bestY = pts[0].y;
  let bestArc = 0;

  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i].x;
    const ay = pts[i].y;
    const bx = pts[i + 1].x;
    const by = pts[i + 1].y;
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    const u = lenSq > 1e-8 ? Math.max(0, Math.min(1, ((wx - ax) * abx + (wy - ay) * aby) / lenSq)) : 0;
    const px = ax + abx * u;
    const py = ay + aby * u;
    const dSq = (wx - px) * (wx - px) + (wy - py) * (wy - py);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = px;
      bestY = py;
      const segLen = Math.sqrt(lenSq);
      bestArc = (cum[i] ?? 0) + segLen * u;
    }
  }

  return {
    seg,
    dist: Math.sqrt(bestDistSq),
    progress01: Math.max(0.05, Math.min(0.95, bestArc / totalLen)),
    x: bestX,
    y: bestY,
    geo: isoToGeo(bestX, bestY),
  };
}

/** Finds the closest track segment to `(wx, wy)` within `maxWorldDist`. */
export function findNearestSegmentProjection(
  state: Pick<GameState, 'stations' | 'segments'>,
  wx: number,
  wy: number,
  maxWorldDist: number
): SegmentProjectionHit | null {
  let best: SegmentProjectionHit | null = null;
  const margin = maxWorldDist + 4.0;
  for (const seg of Object.values(state.segments)) {
    const a = state.stations[seg.fromId];
    const b = state.stations[seg.toId];
    if (!a || !b) continue;
    // Quick bounding-box pre-check using aligned polyline endpoints + waypoints
    const poly = getAlignedSegmentPolyline(state, seg);
    const pts = poly.points;
    if (pts.length < 2) continue;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pts.length; i += Math.max(1, Math.floor(pts.length / 8))) {
      const p = pts[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const last = pts[pts.length - 1];
    if (last.x < minX) minX = last.x;
    if (last.x > maxX) maxX = last.x;
    if (last.y < minY) minY = last.y;
    if (last.y > maxY) maxY = last.y;
    if (wx < minX - margin || wx > maxX + margin || wy < minY - margin || wy > maxY + margin) {
      continue;
    }
    const hit = projectPointOntoSegment(state, seg, wx, wy);
    if (hit && hit.dist <= maxWorldDist && (!best || hit.dist < best.dist)) {
      best = hit;
    }
  }
  return best;
}

/** Finds the closest station or junction node to `(wx, wy)` within `maxWorldDist`. */
export function findNearestStation(
  state: Pick<GameState, 'stations'>,
  wx: number,
  wy: number,
  maxWorldDist: number
): StationHit | null {
  let best: StationHit | null = null;
  for (const st of Object.values(state.stations)) {
    const p = geoToIso(st.lat, st.lng);
    const dist = Math.hypot(wx - p.x, wy - p.y);
    if (dist <= maxWorldDist && (!best || dist < best.dist)) {
      best = { station: st, dist, x: p.x, y: p.y };
    }
  }
  return best;
}

/** Returns screen-sized interactive handles (waypoints, `+` midpoints, custom ABS signals, stations). */
export function hitTestEditorHandle(
  state: Pick<GameState, 'stations' | 'segments'>,
  editorState: TrackEditorState,
  wx: number,
  wy: number,
  cameraScale: number
): EditorHandleHit | null {
  const inv = 1 / Math.max(0.35, cameraScale);
  const handleR = 14 * inv;
  const selSeg = editorState.selectedSegmentId ? state.segments[editorState.selectedSegmentId] : null;

  // 1. Existing waypoints & draggable per-platform throat anchors of selected segment (reshape tool)
  if (selSeg && editorState.tool === 'reshape') {
    for (let i = 0; i < selSeg.waypoints.length; i++) {
      const [lat, lng] = selSeg.waypoints[i];
      const p = geoToIso(lat, lng);
      if (Math.hypot(wx - p.x, wy - p.y) <= handleR) {
        return { kind: 'waypoint', segId: selSeg.id, index: i, x: p.x, y: p.y };
      }
    }

    const fromAnchor = getSegmentEndpointThroatAnchor(state, selSeg, 'from');
    const toAnchor = getSegmentEndpointThroatAnchor(state, selSeg, 'to');
    if (fromAnchor && Math.hypot(wx - fromAnchor.world.x, wy - fromAnchor.world.y) <= handleR) {
      return {
        kind: 'throat_anchor',
        segId: selSeg.id,
        stationId: fromAnchor.stationId,
        endpoint: 'from',
        x: fromAnchor.world.x,
        y: fromAnchor.world.y,
      };
    }
    if (toAnchor && Math.hypot(wx - toAnchor.world.x, wy - toAnchor.world.y) <= handleR) {
      return {
        kind: 'throat_anchor',
        segId: selSeg.id,
        stationId: toAnchor.stationId,
        endpoint: 'to',
        x: toAnchor.world.x,
        y: toAnchor.world.y,
      };
    }

    // 2. '+' midpoint handles between consecutive control points (fromThroat -> wps -> toThroat)
    const fromSt = state.stations[selSeg.fromId];
    const toSt = state.stations[selSeg.toId];
    if (fromSt && toSt) {
      const ctrl: IsoPoint[] = [
        fromAnchor ? fromAnchor.world : geoToIso(fromSt.lat, fromSt.lng),
        ...selSeg.waypoints.map(([la, ln]) => geoToIso(la, ln)),
        toAnchor ? toAnchor.world : geoToIso(toSt.lat, toSt.lng),
      ];
      for (let i = 0; i < ctrl.length - 1; i++) {
        const mx = (ctrl[i].x + ctrl[i + 1].x) * 0.5;
        const my = (ctrl[i].y + ctrl[i + 1].y) * 0.5;
        if (Math.hypot(wx - mx, wy - my) <= handleR * 0.92) {
          return {
            kind: 'midpoint',
            segId: selSeg.id,
            insertIndex: i,
            x: mx,
            y: my,
            geo: isoToGeo(mx, my),
          };
        }
      }
    }
  }

  // 3. Existing custom ABS signals on selected segment (signal or reshape tool)
  if (selSeg && (editorState.tool === 'signal' || editorState.tool === 'reshape')) {
    const signals = selSeg.customBlockSignals ?? [];
    if (signals.length > 0) {
      const poly = getAlignedSegmentPolyline(state, selSeg);
      for (const sig of signals) {
        const pt = samplePolylineAtFraction(poly, sig.progress01);
        if (Math.hypot(wx - pt.x, wy - pt.y) <= handleR) {
          return { kind: 'signal', segId: selSeg.id, signalId: sig.id, x: pt.x, y: pt.y };
        }
      }
    }
  }

  // 4. Stations / junctions
  const stHit = findNearestStation(state, wx, wy, 15 * inv);
  if (stHit) {
    return { kind: 'station', stationId: stHit.station.id, x: stHit.x, y: stHit.y };
  }

  return null;
}

/** Computes maximum bend angle (degrees) along a segment's control points for curve engineering readout. */
export function computeSegmentMaxBendAngleDeg(
  state: Pick<GameState, 'stations'>,
  seg: TrackSegment
): number {
  const fromSt = state.stations[seg.fromId];
  const toSt = state.stations[seg.toId];
  if (!fromSt || !toSt || seg.waypoints.length === 0) return 0;
  const pts: IsoPoint[] = [
    geoToIso(fromSt.lat, fromSt.lng),
    ...seg.waypoints.map(([la, ln]) => geoToIso(la, ln)),
    geoToIso(toSt.lat, toSt.lng),
  ];
  let maxDeg = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const v1x = pts[i].x - pts[i - 1].x;
    const v1y = pts[i].y - pts[i - 1].y;
    const v2x = pts[i + 1].x - pts[i].x;
    const v2y = pts[i + 1].y - pts[i].y;
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 < 1e-4 || l2 < 1e-4) continue;
    const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
    const deg = (Math.acos(cos) * 180) / Math.PI;
    if (deg > maxDeg) maxDeg = deg;
  }
  return Math.round(maxDeg);
}

/** Lightweight Cardinal spline sampler for live SimCity track-building preview. */
function samplePreviewSpline(pts: IsoPoint[], tension = 0.5): IsoPoint[] {
  if (pts.length <= 2) return pts;
  const out: IsoPoint[] = [pts[0]];
  const scale = Math.max(0, Math.min(1, tension)) * 0.5;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const m1x = (p2.x - p0.x) * scale;
    const m1y = (p2.y - p0.y) * scale;
    const m2x = (p3.x - p1.x) * scale;
    const m2y = (p3.y - p1.y) * scale;
    const steps = 14;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      out.push({
        x: h00 * p1.x + h10 * m1x + h01 * p2.x + h11 * m2x,
        y: h00 * p1.y + h10 * m1y + h01 * p2.y + h11 * m2y,
      });
    }
  }
  return out;
}

function strokeIsoPolyline(
  g: Graphics,
  pts: ReadonlyArray<IsoPoint>,
  color: number,
  width: number,
  alpha = 1
): void {
  if (pts.length < 2) return;
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    g.lineTo(pts[i].x, pts[i].y);
  }
  g.stroke({ color, width, alpha, cap: 'round', join: 'round' });
}

function strokeDashedLine(
  g: Graphics,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  dashLen: number,
  gapLen: number,
  color: number,
  width: number,
  alpha = 0.85
): void {
  const total = Math.hypot(bx - ax, by - ay);
  if (total < 1e-4) return;
  const ux = (bx - ax) / total;
  const uy = (by - ay) / total;
  let d = 0;
  while (d < total) {
    const dEnd = Math.min(total, d + dashLen);
    g.moveTo(ax + ux * d, ay + uy * d).lineTo(ax + ux * dEnd, ay + uy * dEnd);
    d += dashLen + gapLen;
  }
  g.stroke({ color, width, alpha });
}

const editorLabelStyleDefault = new TextStyle({
  fontFamily: 'system-ui, -apple-system, sans-serif',
  fontSize: 10,
  fontWeight: '800',
  fill: 0xf8fafc,
  stroke: { color: 0x0f172a, width: 3 },
});

/**
 * Renders the interactive SimCity-style Track Editor overlay:
 * - Waypoint circles & '+' midpoint insertion handles
 * - Live Cardinal spline track-building & track-to-track chord ("belokan jalur saja") preview
 * - Junction wesel snap indicators & station insertion markers
 * - Custom ABS block signals & TASPAT speed zone overlays
 * - Emplasemen routing rule track highlights (preferred green / forbidden red)
 */
export function renderTrackEditorOverlay(
  g: Graphics,
  labelHost: Container,
  labelPool: Map<string, Text>,
  state: GameState,
  editorState: TrackEditorState,
  cameraScale: number,
  hoverWorld: IsoPoint | null
): void {
  g.clear();
  const usedLabelKeys = new Set<string>();
  const inv = 1 / Math.max(0.35, cameraScale);

  const putLabel = (key: string, x: number, y: number, text: string, tint = 0xf8fafc) => {
    usedLabelKeys.add(key);
    let lbl = labelPool.get(key);
    if (!lbl) {
      lbl = new Text({ text, style: editorLabelStyleDefault, resolution: 2 });
      lbl.anchor.set(0.5, 1);
      labelHost.addChild(lbl);
      labelPool.set(key, lbl);
    }
    if (lbl.text !== text) lbl.text = text;
    lbl.tint = tint;
    lbl.position.set(x, y);
    lbl.scale.set(inv);
    lbl.visible = true;
  };

  if (!editorState.active) {
    for (const lbl of labelPool.values()) lbl.visible = false;
    return;
  }

  // 1. Show compact badges for pure Wesel Junction nodes (isJunctionNode) & restricted policy tracks
  for (const st of Object.values(state.stations)) {
    if (!st.isJunctionNode) continue;
    const p = geoToIso(st.lat, st.lng);
    const r = 4.6 * inv;
    const isSel = editorState.selectedStationId === st.id;
    g.poly([p.x, p.y - r, p.x + r, p.y, p.x, p.y + r, p.x - r, p.y])
      .fill({ color: isSel ? 0x22d3ee : 0xf59e0b, alpha: 0.92 })
      .stroke({ color: 0x0f172a, width: 1.4 * inv, alpha: 0.95 });
    if (cameraScale >= 1.2 || isSel) {
      putLabel(`jnc_${st.id}`, p.x, p.y - 6.5 * inv, st.code, isSel ? 0x67e8f9 : 0xfde68a);
    }
  }

  for (const seg of Object.values(state.segments)) {
    const pol = seg.accessPolicy;
    if (!pol) continue;
    const isRestricted =
      pol.allowedServices.length < 3 ||
      (pol.allowedDirection && pol.allowedDirection !== 'both');
    if (!isRestricted) continue;
    const poly = getAlignedSegmentPolyline(state, seg);
    const mid = samplePolylineAtFraction(poly, 0.5);
    const svcTag = pol.allowedServices
      .map((s) => (s === 'commuter' ? 'KRL' : s === 'freight' ? 'BRG' : 'KAJJ'))
      .join('/');
    const dirTag =
      pol.allowedDirection === 'AB' ? ' →' : pol.allowedDirection === 'BA' ? ' ←' : '';
    if (cameraScale >= 1.0 || editorState.selectedSegmentId === seg.id) {
      putLabel(`pol_${seg.id}`, mid.x, mid.y - 5 * inv, `${svcTag}${dirTag}`, 0xfcd34d);
    }
  }

  // 2. Highlight Selected Segment + TASPAT Speed Zones + Custom ABS Block Signals + Waypoints
  const selSeg = editorState.selectedSegmentId ? state.segments[editorState.selectedSegmentId] : null;
  if (selSeg) {
    const poly = getAlignedSegmentPolyline(state, selSeg);
    strokeIsoPolyline(g, poly.points, 0x38bdf8, 5.5 * inv, 0.34);
    strokeIsoPolyline(g, poly.points, 0x22d3ee, 2.2 * inv, 0.95);

    // TASPAT Custom Speed Zones overlay
    for (const z of selSeg.customSpeedZones ?? []) {
      const subPts: IsoPoint[] = [];
      const steps = 14;
      for (let i = 0; i <= steps; i++) {
        const f = z.startFrac + (z.endFrac - z.startFrac) * (i / steps);
        const sp = samplePolylineAtFraction(poly, f);
        subPts.push({ x: sp.x, y: sp.y });
      }
      strokeIsoPolyline(g, subPts, 0xf97316, 4.4 * inv, 0.85);
      const mid = samplePolylineAtFraction(poly, (z.startFrac + z.endFrac) * 0.5);
      putLabel(
        `taspat_${z.id}`,
        mid.x,
        mid.y - 7 * inv,
        `TASPAT ${z.limitKmh} km/h`,
        0xfdba74
      );
    }

    // Custom ABS Block Signals on selected segment
    for (let i = 0; i < (selSeg.customBlockSignals?.length ?? 0); i++) {
      const sig = selSeg.customBlockSignals![i];
      const sp = samplePolylineAtFraction(poly, sig.progress01);
      const isSigSel = editorState.selectedSignalId === sig.id;
      const tick = 8.5 * inv;
      g.moveTo(sp.x - sp.nx * tick, sp.y - sp.ny * tick)
        .lineTo(sp.x + sp.nx * tick, sp.y + sp.ny * tick)
        .stroke({ color: 0xfacc15, width: 2.0 * inv, alpha: 0.95 });
      g.circle(sp.x, sp.y, (isSigSel ? 7.2 : 5.8) * inv)
        .fill({ color: isSigSel ? 0xfacc15 : 0x22c55e, alpha: 0.95 })
        .stroke({ color: 0x0f172a, width: 1.8 * inv, alpha: 1 });
      putLabel(
        `abs_${sig.id}`,
        sp.x,
        sp.y - 9 * inv,
        `${sig.label || `S${i + 1}`} (${Math.round(sig.progress01 * 100)}%)`,
        0x86efac
      );
    }

    // Waypoint handles, draggable per-platform Throat Anchors & '+' midpoint handles (Reshape tool)
    if (editorState.tool === 'reshape') {
      const fromSt = state.stations[selSeg.fromId];
      const toSt = state.stations[selSeg.toId];
      if (fromSt && toSt) {
        const fromAnchor = getSegmentEndpointThroatAnchor(state, selSeg, 'from');
        const toAnchor = getSegmentEndpointThroatAnchor(state, selSeg, 'to');
        const startPt = fromAnchor ? fromAnchor.world : geoToIso(fromSt.lat, fromSt.lng);
        const endPt = toAnchor ? toAnchor.world : geoToIso(toSt.lat, toSt.lng);
        const ctrl: IsoPoint[] = [
          startPt,
          ...selSeg.waypoints.map(([la, ln]) => geoToIso(la, ln)),
          endPt,
        ];
        for (let i = 0; i < ctrl.length - 1; i++) {
          strokeDashedLine(
            g,
            ctrl[i].x,
            ctrl[i].y,
            ctrl[i + 1].x,
            ctrl[i + 1].y,
            6 * inv,
            5 * inv,
            0x94a3b8,
            1.2 * inv,
            0.75
          );
          const mx = (ctrl[i].x + ctrl[i + 1].x) * 0.5;
          const my = (ctrl[i].y + ctrl[i + 1].y) * 0.5;
          const pr = 5.4 * inv;
          g.circle(mx, my, pr)
            .fill({ color: 0x0ea5e9, alpha: 0.72 })
            .stroke({ color: 0xffffff, width: 1.3 * inv, alpha: 0.95 });
          // Plus cross inside midpoint handle
          const arm = 2.6 * inv;
          g.moveTo(mx - arm, my)
            .lineTo(mx + arm, my)
            .moveTo(mx, my - arm)
            .lineTo(mx, my + arm)
            .stroke({ color: 0xffffff, width: 1.4 * inv, alpha: 1 });
        }

        // Draggable Throat Anchor diamond handles (drag laterally across station platforms!)
        for (const [tag, anc, stObj] of [
          ['A', fromAnchor, fromSt],
          ['B', toAnchor, toSt],
        ] as const) {
          if (!anc) continue;
          const r = 6.8 * inv;
          g.poly([
            anc.world.x,
            anc.world.y - r,
            anc.world.x + r,
            anc.world.y,
            anc.world.x,
            anc.world.y + r,
            anc.world.x - r,
            anc.world.y,
          ])
            .fill({ color: 0x06b6d4, alpha: 0.92 })
            .stroke({ color: 0xfef08a, width: 1.8 * inv, alpha: 1 });
          putLabel(
            `throat_${tag}`,
            anc.world.x,
            anc.world.y - 10 * inv,
            `PERON ${stObj.code}`,
            0x67e8f9
          );
        }

        // Draggable waypoint dots
        for (let i = 0; i < selSeg.waypoints.length; i++) {
          const p = ctrl[i + 1];
          const isWpSel = editorState.selectedWaypointIndex === i;
          g.circle(p.x, p.y, (isWpSel ? 8.0 : 6.4) * inv)
            .fill({ color: isWpSel ? 0x22d3ee : 0xf97316, alpha: 0.96 })
            .stroke({ color: 0xffffff, width: 2.0 * inv, alpha: 1 });
          putLabel(`wp_${i}`, p.x, p.y - 9.5 * inv, `WP${i + 1}`, isWpSel ? 0x67e8f9 : 0xfed7aa);
        }
      }
    }
  }

  // 3. Selected Station Ring & Emplasemen Routing Rule Track Highlights
  const selSt = editorState.selectedStationId ? state.stations[editorState.selectedStationId] : null;
  if (selSt) {
    const sp = geoToIso(selSt.lat, selSt.lng);
    g.circle(sp.x, sp.y, 11 * inv).stroke({ color: 0x22d3ee, width: 2.4 * inv, alpha: 0.95 });

    if (editorState.tool === 'emplasemen' || editorState.highlightRuleId) {
      const emp = getCachedStationEmplasemen(state, selSt.id);
      if (emp) {
        const padA = emp.outerThroatHalfLen + 0.16;
        const padW = emp.totalHalfWidth + 0.16;
        const c0 = emplasemenLocalToWorld(emp, -padA, -padW);
        const c1 = emplasemenLocalToWorld(emp, padA, -padW);
        const c2 = emplasemenLocalToWorld(emp, padA, padW);
        const c3 = emplasemenLocalToWorld(emp, -padA, padW);
        g.poly([c0.x, c0.y, c1.x, c1.y, c2.x, c2.y, c3.x, c3.y]).stroke({
          color: 0x38bdf8,
          width: 2.0 * inv,
          alpha: 0.9,
        });

        // Highlight preferred (green) and forbidden (red) tracks for active Track Routing Rule
        const layoutOvr = getActiveMapOverrides().stationLayouts[selSt.id];
        const activeRule = editorState.highlightRuleId
          ? layoutOvr?.trackRoutingRules?.find((r) => r.id === editorState.highlightRuleId)
          : undefined;
        if (activeRule) {
          const prefSet = new Set(activeRule.preferredTracks);
          const forbSet = new Set(activeRule.forbiddenTracks ?? []);
          for (const lane of emp.lanes) {
            if (lane.trackNo === undefined) continue;
            const isPref = prefSet.has(lane.trackNo);
            const isForb = forbSet.has(lane.trackNo);
            if (!isPref && !isForb) continue;
            const a = emplasemenLocalToWorld(emp, -lane.platformHalfLen, lane.across);
            const b = emplasemenLocalToWorld(emp, lane.platformHalfLen, lane.across);
            g.moveTo(a.x, a.y)
              .lineTo(b.x, b.y)
              .stroke({
                color: isForb ? 0xef4444 : 0x22c55e,
                width: Math.max(0.14, 3.2 * inv),
                alpha: 0.9,
                cap: 'round',
              });
          }
        }
      }
    }
  }

  // 4. Interactive Tool Hover & Live SimCity Construction Previews
  if (hoverWorld) {
    if (editorState.tool === 'build_track') {
      const snapSt = findNearestStation(state, hoverWorld.x, hoverWorld.y, 18 * inv);
      const snapSeg = snapSt
        ? null
        : findNearestSegmentProjection(state, hoverWorld.x, hoverWorld.y, 15 * inv);
      const targetIso: IsoPoint = snapSt
        ? { x: snapSt.x, y: snapSt.y }
        : snapSeg
          ? { x: snapSeg.x, y: snapSeg.y }
          : hoverWorld;

      const draft = editorState.draftBuild;
      if (!draft) {
        if (snapSt) {
          g.circle(snapSt.x, snapSt.y, 12 * inv)
            .fill({ color: 0x22c55e, alpha: 0.25 })
            .stroke({ color: 0x4ade80, width: 2.4 * inv, alpha: 1 });
          putLabel(
            'build_hint',
            snapSt.x,
            snapSt.y - 14 * inv,
            `MULAI DARI ${snapSt.station.code}`,
            0x86efac
          );
        } else if (snapSeg) {
          g.circle(snapSeg.x, snapSeg.y, 10 * inv)
            .fill({ color: 0xf59e0b, alpha: 0.28 })
            .stroke({ color: 0xfbbf24, width: 2.4 * inv, alpha: 1 });
          putLabel(
            'build_hint',
            snapSeg.x,
            snapSeg.y - 13 * inv,
            `CABANG DARI REL (${Math.round(snapSeg.progress01 * 100)}%)`,
            0xfde68a
          );
        }
      } else {
        const startGeo = draft.fromStationId
          ? state.stations[draft.fromStationId]
          : draft.fromSplit?.geo;
        if (startGeo) {
          const startIso = geoToIso(startGeo.lat, startGeo.lng);
          const wpIso = draft.waypoints.map(([la, ln]) => geoToIso(la, ln));
          const previewPts = samplePreviewSpline(
            [startIso, ...wpIso, targetIso],
            draft.curveTension
          );
          const color = draft.isDoubleDoubleTrack
            ? 0xa855f7
            : draft.isElectrified
              ? 0x38bdf8
              : draft.isDoubleTrack
                ? 0x22c55e
                : 0xf59e0b;

          // Blueprint outer glow + track centerline preview
          strokeIsoPolyline(g, previewPts, color, (draft.isDoubleDoubleTrack ? 7.5 : draft.isDoubleTrack ? 5.2 : 3.4) * inv, 0.35);
          strokeIsoPolyline(g, previewPts, color, 2.2 * inv, 0.96);

          // Start anchor & placed waypoints
          g.circle(startIso.x, startIso.y, 7.5 * inv)
            .fill({ color: 0x22c55e, alpha: 0.95 })
            .stroke({ color: 0xffffff, width: 2 * inv });
          for (const wp of wpIso) {
            g.circle(wp.x, wp.y, 5.5 * inv)
              .fill({ color: 0xf97316, alpha: 0.95 })
              .stroke({ color: 0xffffff, width: 1.6 * inv });
          }

          // Destination snap ring
          const endGeo = snapSt
            ? { lat: snapSt.station.lat, lng: snapSt.station.lng }
            : snapSeg
              ? snapSeg.geo
              : isoToGeo(targetIso.x, targetIso.y);
          const previewKm = computeHaversinePolylineKm(startGeo, draft.waypoints, endGeo);
          const ringColor = snapSt ? 0x4ade80 : snapSeg ? 0xfbbf24 : 0x38bdf8;
          g.circle(targetIso.x, targetIso.y, 11 * inv)
            .fill({ color: ringColor, alpha: 0.25 })
            .stroke({ color: ringColor, width: 2.2 * inv, alpha: 1 });

          const snapLabel = snapSt
            ? `${snapSt.station.isDepotOnly ? 'SAMBUNG KE DEPO' : 'SAMBUNG →'} ${snapSt.station.code} (${previewKm} km)`
            : snapSeg
              ? `BELOKAN KE REL (${previewKm} km)`
              : `TITIK KURVA (${previewKm} km)`;
          putLabel('build_hint', targetIso.x, targetIso.y - 14 * inv, snapLabel, 0xf8fafc);
        }
      }
    } else if (editorState.tool === 'split_junction') {
      const snapSeg = findNearestSegmentProjection(state, hoverWorld.x, hoverWorld.y, 16 * inv);
      if (snapSeg) {
        const r = 8 * inv;
        g.poly([
          snapSeg.x,
          snapSeg.y - r,
          snapSeg.x + r,
          snapSeg.y,
          snapSeg.x,
          snapSeg.y + r,
          snapSeg.x - r,
          snapSeg.y,
        ])
          .fill({ color: 0xf59e0b, alpha: 0.35 })
          .stroke({ color: 0xfbbf24, width: 2.2 * inv, alpha: 1 });
        putLabel(
          'split_hint',
          snapSeg.x,
          snapSeg.y - 12 * inv,
          `+ WESEL PERCABANGAN (${Math.round(snapSeg.progress01 * 100)}%)`,
          0xfde68a
        );
      }
    } else if (editorState.tool === 'add_station') {
      const isDepotMode = editorState.addStationPreset.mode === 'depot';
      if (isDepotMode) {
        const px = hoverWorld.x;
        const py = hoverWorld.y;
        const autoTarget = editorState.addStationPreset.depotAutoConnect
          ? findNearestDepotAutoConnectTarget(state, px, py, Math.max(24, 52 * inv))
          : null;
        if (autoTarget) {
          strokeDashedLine(
            g,
            px,
            py,
            autoTarget.x,
            autoTarget.y,
            6 * inv,
            4 * inv,
            0x38bdf8,
            2.2 * inv,
            0.9
          );
          g.circle(autoTarget.x, autoTarget.y, 8 * inv)
            .fill({ color: 0x38bdf8, alpha: 0.3 })
            .stroke({ color: 0x7dd3fc, width: 2.0 * inv, alpha: 1 });
        }
        const bw = 13 * inv;
        const bh = 8.5 * inv;
        g.rect(px - bw, py - bh, bw * 2, bh * 2)
          .fill({ color: 0x0284c7, alpha: 0.35 })
          .stroke({ color: 0x7dd3fc, width: 2.2 * inv, alpha: 1 });
        const depKindLabel =
          editorState.addStationPreset.depotType === 'krl'
            ? 'DEPO KRL'
            : editorState.addStationPreset.depotType === 'intercity'
              ? 'DEPO LOKO'
              : 'DEPO BARU';
        putLabel(
          'addst_hint',
          px,
          py - 14 * inv,
          autoTarget
            ? `+ ${depKindLabel} (D1–D${editorState.addStationPreset.depotSidingCount}) → SAMBUNG ${autoTarget.label}`
            : `+ ${depKindLabel} MANDIRI (D1–D${editorState.addStationPreset.depotSidingCount})`,
          0x7dd3fc
        );
      } else {
        const snapSeg = findNearestSegmentProjection(state, hoverWorld.x, hoverWorld.y, 16 * inv);
        const px = snapSeg ? snapSeg.x : hoverWorld.x;
        const py = snapSeg ? snapSeg.y : hoverWorld.y;
        g.circle(px, py, 9 * inv)
          .fill({ color: snapSeg ? 0x14b8a6 : 0x3b82f6, alpha: 0.35 })
          .stroke({ color: 0xffffff, width: 2.0 * inv, alpha: 1 });
        const depTag = editorState.addStationPreset.hasDepot ? ' + DEPO' : '';
        putLabel(
          'addst_hint',
          px,
          py - 12 * inv,
          snapSeg
            ? `SISIPKAN STASIUN${depTag} DI REL`
            : `+ STASIUN BARU${depTag}`,
          0x99f6e4
        );
      }
    } else if (editorState.tool === 'signal') {
      const targetSeg =
        selSeg ?? findNearestSegmentProjection(state, hoverWorld.x, hoverWorld.y, 16 * inv)?.seg ?? null;
      if (targetSeg) {
        const proj = projectPointOntoSegment(state, targetSeg, hoverWorld.x, hoverWorld.y);
        if (proj && proj.dist <= 22 * inv) {
          g.circle(proj.x, proj.y, 7 * inv)
            .fill({ color: 0x22c55e, alpha: 0.4 })
            .stroke({ color: 0x86efac, width: 2.0 * inv, alpha: 1 });
          putLabel(
            'sig_hint',
            proj.x,
            proj.y - 11 * inv,
            `+ SINYAL BLOK ABS (${Math.round(proj.progress01 * 100)}%)`,
            0x86efac
          );
        }
      }
    } else if (editorState.tool === 'move_station') {
      const snapSt = findNearestStation(state, hoverWorld.x, hoverWorld.y, 18 * inv);
      if (snapSt) {
        const r = 12 * inv;
        g.circle(snapSt.x, snapSt.y, r).stroke({ color: 0xe879f9, width: 2.2 * inv, alpha: 0.95 });
        g.moveTo(snapSt.x - r * 1.3, snapSt.y)
          .lineTo(snapSt.x + r * 1.3, snapSt.y)
          .moveTo(snapSt.x, snapSt.y - r * 1.3)
          .lineTo(snapSt.x, snapSt.y + r * 1.3)
          .stroke({ color: 0xf0abfc, width: 1.4 * inv, alpha: 0.9 });
        putLabel(
          'move_hint',
          snapSt.x,
          snapSt.y - 15 * inv,
          snapSt.station.isDepotOnly
            ? `GESER DEPO ${snapSt.station.code}`
            : `GESER ${snapSt.station.code}`,
          0xf5d0fe
        );
      }
    }
  }

  for (const [k, lbl] of labelPool.entries()) {
    if (!usedLabelKeys.has(k)) lbl.visible = false;
  }
}
