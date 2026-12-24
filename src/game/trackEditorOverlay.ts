import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { getStationPlatformCount, isDoubleTrackStation } from '../sim/engine';
import { getStationFreightTerminal } from '../sim/freight';
import {
  getActiveMapOverrides,
  type CustomEmplasemenSignalSpec,
} from '../sim/mapOverrides';
import type { GameState, Station, TrackSegment } from '../sim/types';
import type { TrackEditorState } from '../store/useGameStore';
import { geoToIso, isoToGeo, type IsoPoint } from './isoProjection';
import {
  emplasemenLocalToWorld,
  getAlignedSegmentPolyline,
  getCachedStationEmplasemen,
  getSegmentEndpointThroatAnchor,
  sampleWeselLinePoints,
  worldToEmplasemenLocal,
  type EmplasemenDeckFrame,
  type StationEmplasemenLayout,
} from './stationEmplasemen2D';
import {
  resolveStationLayoutConfig,
  type StationLayoutConfig,
  type StationPlatformSpec,
  type StationTrackSpec,
  type StationWeselSpec,
} from './stationLayoutConfig';
import {
  getSegmentPolyline,
  samplePolylineWithNormal,
  type PolylineCache,
} from './trackSpline';
import {
  resolveCitiesTrackPreview,
  resolveCitiesTrackStartAnchor,
} from './trackBuildGeometry';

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

export interface EmplasemenDeckContext {
  emp: StationEmplasemenLayout;
  cfg: StationLayoutConfig;
  deck: 'ground' | 'upper';
  frame: EmplasemenDeckFrame;
  trackSpecs: StationTrackSpec[];
  platformSpecs: StationPlatformSpec[];
  weselSpecs: StationWeselSpec[];
  customSignals: CustomEmplasemenSignalSpec[];
}

export interface EmplasemenSnapResult {
  deck: 'ground' | 'upper';
  slot: number;
  across: number;
  along: number;
  alongRatio: number;
  end: 'left' | 'right';
  world: IsoPoint;
  snapKind: 'endpoint' | 'throat' | 'track_grid' | 'slot_grid';
  trackIndex?: number;
  trackLabel?: string;
  trackRole?: StationTrackSpec['role'];
  trackNo?: number;
  pointTag: string;
}

export type EmplasemenCanvasHit =
  | {
      kind: 'wesel_handle';
      stationId: string;
      deck: 'ground' | 'upper';
      index: number;
      endKey: 'from' | 'to';
      x: number;
      y: number;
    }
  | {
      kind: 'platform_handle';
      stationId: string;
      deck: 'ground' | 'upper';
      index: number;
      x: number;
      y: number;
    }
  | {
      kind: 'track_handle';
      stationId: string;
      deck: 'ground' | 'upper';
      index: number;
      x: number;
      y: number;
    }
  | {
      kind: 'signal';
      stationId: string;
      deck: 'ground' | 'upper';
      index: number;
      x: number;
      y: number;
    }
  | {
      kind: 'ramp';
      stationId: string;
      deck: 'ground';
      index: 0;
      x: number;
      y: number;
    }
  | {
      kind: 'wesel';
      stationId: string;
      deck: 'ground' | 'upper';
      index: number;
      x: number;
      y: number;
    }
  | {
      kind: 'platform';
      stationId: string;
      deck: 'ground' | 'upper';
      index: number;
      x: number;
      y: number;
    }
  | {
      kind: 'track';
      stationId: string;
      deck: 'ground' | 'upper';
      index: number;
      x: number;
      y: number;
    };

/** Resolves live geometry + editable specs for either the ground or elevated upper deck of a station. */
export function resolveEmplasemenDeckContext(
  state: Pick<GameState, 'stations' | 'segments'> & Partial<Pick<GameState, 'freightTerminals' | 'company'>>,
  stationId: string,
  requestedDeck: 'ground' | 'upper'
): EmplasemenDeckContext | null {
  const st = state.stations[stationId];
  if (!st) return null;
  const emp = getCachedStationEmplasemen(state, stationId);
  if (!emp) return null;
  const dbl = isDoubleTrackStation(state, stationId);
  const pCount = getStationPlatformCount(st);
  const freightLevel = (
    state.freightTerminals
      ? state.freightTerminals[stationId]?.level ?? 0
      : state.company
        ? getStationFreightTerminal(
            { freightTerminals: state.freightTerminals, company: state.company },
            stationId
          )?.level ?? 0
        : 0
  ) as 0 | 1 | 2 | 3;
  const cfg = resolveStationLayoutConfig(st, dbl, pCount, freightLevel);
  const useUpper = requestedDeck === 'upper' && Boolean(emp.upperDeck && cfg.upperDeck);
  const frame: EmplasemenDeckFrame =
    useUpper && emp.upperDeck ? { ...emp.upperDeck, isUpperDeck: true } : emp;
  const layoutOvr = getActiveMapOverrides().stationLayouts[stationId];
  const customSignals = useUpper
    ? (layoutOvr?.upperDeck?.signals ?? cfg.upperDeck?.customSignals ?? [])
    : (layoutOvr?.signals ?? cfg.customSignals ?? []);

  return {
    emp,
    cfg,
    deck: useUpper ? 'upper' : 'ground',
    frame,
    trackSpecs: useUpper && cfg.upperDeck ? cfg.upperDeck.tracks : cfg.tracks,
    platformSpecs: useUpper && cfg.upperDeck ? cfg.upperDeck.platforms : cfg.platforms,
    weselSpecs: useUpper && cfg.upperDeck ? cfg.upperDeck.wesels : cfg.wesels,
    customSignals,
  };
}

/**
 * Snaps a world coordinate `(wx, wy)` onto the station's active-deck local track grid,
 * prioritizing track endpoints & throat mouths before longitudinal track grid points and empty slots.
 */
export function snapWorldToEmplasemenGrid(
  state: Pick<GameState, 'stations' | 'segments'> & Partial<Pick<GameState, 'freightTerminals' | 'company'>>,
  stationId: string,
  requestedDeck: 'ground' | 'upper',
  wx: number,
  wy: number,
  cameraScale: number,
  opts?: { includeEmptySlots?: boolean; preferSlotGrid?: boolean }
): EmplasemenSnapResult | null {
  const ctx = resolveEmplasemenDeckContext(state, stationId, requestedDeck);
  if (!ctx) return null;
  const { frame, trackSpecs, deck } = ctx;
  const local = worldToEmplasemenLocal(frame, wx, wy);
  const outer = Math.max(0.18, frame.outerThroatHalfLen);
  const pitch = Math.max(0.24, frame.lanePitch || 0.36);
  const maxLocalAcross =
    Math.max(
      frame.lanes.reduce((m, l) => Math.max(m, Math.abs(l.across)), 0.5),
      0.72
    ) +
    pitch * 2.5;

  // Reject points clearly outside the station editing envelope
  if (Math.abs(local.along) > outer * 1.45 || Math.abs(local.across) > maxLocalAcross + 0.6) {
    return null;
  }

  const inv = 1 / Math.max(0.35, cameraScale);
  const snapRadius = Math.max(pitch * 1.15, 22 * inv);

  let best: (EmplasemenSnapResult & { score: number }) | null = null;

  const consider = (cand: EmplasemenSnapResult, weight = 1.0) => {
    const dist = Math.hypot(wx - cand.world.x, wy - cand.world.y);
    const score = dist * weight;
    if (dist <= snapRadius && (!best || score < best.score)) {
      best = { ...cand, score };
    }
  };

  if (!opts?.preferSlotGrid) {
    for (let i = 0; i < frame.lanes.length; i++) {
      const lane = frame.lanes[i];
      const spec = trackSpecs[i];
      const slot = spec ? spec.slotIndex : Number((lane.across / pitch).toFixed(2));
      const leftSpan =
        lane.isMainline &&
        lane.connectsAt !== 'right' &&
        !(frame.isTerminus && frame.terminusDeadEnd === 'left')
          ? outer
          : lane.platformHalfLen;
      const rightSpan =
        lane.isMainline &&
        lane.connectsAt !== 'left' &&
        !(frame.isTerminus && frame.terminusDeadEnd === 'right')
          ? outer
          : lane.platformHalfLen;

      // 1. Track endpoint & throat anchors (magnetic priority!)
      const anchors: Array<{
        along: number;
        snapKind: 'endpoint' | 'throat';
        pointTag: string;
      }> = [
        { along: -lane.platformHalfLen, snapKind: 'endpoint', pointTag: 'Ujung Kiri' },
        { along: lane.platformHalfLen, snapKind: 'endpoint', pointTag: 'Ujung Kanan' },
      ];
      if (lane.isMainline) {
        if (lane.connectsAt !== 'right' && !(frame.isTerminus && frame.terminusDeadEnd === 'left')) {
          anchors.push(
            { along: -frame.innerThroatHalfLen, snapKind: 'throat', pointTag: 'Throat Kiri' },
            { along: -outer, snapKind: 'throat', pointTag: 'Mulut Kiri' }
          );
        }
        if (lane.connectsAt !== 'left' && !(frame.isTerminus && frame.terminusDeadEnd === 'right')) {
          anchors.push(
            { along: frame.innerThroatHalfLen, snapKind: 'throat', pointTag: 'Throat Kanan' },
            { along: outer, snapKind: 'throat', pointTag: 'Mulut Kanan' }
          );
        }
      }

      for (const a of anchors) {
        const ratio = Number((a.along / outer).toFixed(3));
        consider(
          {
            deck,
            slot,
            across: lane.across,
            along: a.along,
            alongRatio: ratio,
            end: a.along >= 0 ? 'right' : 'left',
            world: emplasemenLocalToWorld(frame, a.along, lane.across),
            snapKind: a.snapKind,
            trackIndex: i,
            trackLabel: lane.roman,
            trackRole: lane.role,
            trackNo: lane.trackNo,
            pointTag: a.pointTag,
          },
          0.66
        );
      }

      // 2. Longitudinal 0.125 grid point along the track
      const clampedAlong = Math.max(-leftSpan, Math.min(rightSpan, local.along));
      const snappedRatio = Math.round((clampedAlong / outer) / 0.125) * 0.125;
      const snappedAlong = Math.max(-leftSpan, Math.min(rightSpan, snappedRatio * outer));
      const finalRatio = Number((snappedAlong / outer).toFixed(3));
      const pct = Math.round(Math.abs(finalRatio) * 100);
      const tag =
        pct < 5
          ? 'Tengah Jalur'
          : finalRatio < 0
            ? `Grid Kiri ${pct}%`
            : `Grid Kanan ${pct}%`;
      consider(
        {
          deck,
          slot,
          across: lane.across,
          along: snappedAlong,
          alongRatio: finalRatio,
          end: snappedAlong >= 0 ? 'right' : 'left',
          world: emplasemenLocalToWorld(frame, snappedAlong, lane.across),
          snapKind: 'track_grid',
          trackIndex: i,
          trackLabel: lane.roman,
          trackRole: lane.role,
          trackNo: lane.trackNo,
          pointTag: tag,
        },
        1.0
      );
    }
  }

  // 3. Empty lateral slot grid (0.5 slot increments, zero hard ±4.5 cap!)
  if (opts?.includeEmptySlots || opts?.preferSlotGrid) {
    const rawSlot = local.across / pitch;
    const step = opts?.preferSlotGrid ? 0.5 : 0.5;
    const snappedSlot = Number((Math.round(rawSlot / step) * step).toFixed(2));
    const snappedAcross = snappedSlot * pitch;
    const snappedRatio = Number(
      Math.max(-1, Math.min(1, Math.round((local.along / outer) / 0.125) * 0.125)).toFixed(3)
    );
    const snappedAlong = snappedRatio * outer;
    const slotCand: EmplasemenSnapResult = {
      deck,
      slot: snappedSlot,
      across: snappedAcross,
      along: snappedAlong,
      alongRatio: snappedRatio,
      end: snappedAlong >= 0 ? 'right' : 'left',
      world: emplasemenLocalToWorld(frame, snappedAlong, snappedAcross),
      snapKind: 'slot_grid',
      pointTag: `Slot ${snappedSlot.toFixed(1)}`,
    };
    if (opts?.preferSlotGrid) {
      return slotCand;
    }
    consider(slotCand, 1.35);
  }

  if (!best) return null;
  const { score: _ignored, ...result } = best as EmplasemenSnapResult & { score: number };
  return result;
}

function pointToPolylineDist(
  pts: ReadonlyArray<{ x: number; y: number }>,
  wx: number,
  wy: number
): { dist: number; x: number; y: number } {
  let bestDistSq = Infinity;
  let bx = pts[0]?.x ?? wx;
  let by = pts[0]?.y ?? wy;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i].x;
    const ay = pts[i].y;
    const cx = pts[i + 1].x;
    const cy = pts[i + 1].y;
    const abx = cx - ax;
    const aby = cy - ay;
    const lenSq = abx * abx + aby * aby;
    const u =
      lenSq > 1e-8 ? Math.max(0, Math.min(1, ((wx - ax) * abx + (wy - ay) * aby) / lenSq)) : 0;
    const px = ax + abx * u;
    const py = ay + aby * u;
    const dSq = (wx - px) * (wx - px) + (wy - py) * (wy - py);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bx = px;
      by = py;
    }
  }
  return { dist: Math.sqrt(bestDistSq), x: bx, y: by };
}

/** Hit-tests interactive emplasemen items (wesel handles, wesels, Manggarai ramp, platforms, tracks, custom signals). */
export function hitTestEmplasemenCanvasItem(
  state: Pick<GameState, 'stations' | 'segments'> & Partial<Pick<GameState, 'freightTerminals' | 'company'>>,
  editorState: TrackEditorState,
  wx: number,
  wy: number,
  cameraScale: number
): EmplasemenCanvasHit | null {
  if (editorState.tool !== 'emplasemen' || !editorState.selectedStationId) return null;
  const stationId = editorState.selectedStationId;
  const ctx = resolveEmplasemenDeckContext(state, stationId, editorState.activeEmplasemenDeck);
  if (!ctx) return null;
  const { emp, frame, deck, customSignals } = ctx;
  const inv = 1 / Math.max(0.35, cameraScale);
  const handleR = Math.max(0.16, 13 * inv);

  // 1. Draggable endpoint handles of currently selected item
  const sel = editorState.selectedEmplasemenItem;
  if (sel && sel.deck === deck) {
    if (sel.kind === 'wesel' && frame.wesels[sel.index]) {
      const w = frame.wesels[sel.index];
      const pA = emplasemenLocalToWorld(frame, w.fromLocal.along, w.fromLocal.across);
      const pB = emplasemenLocalToWorld(frame, w.toLocal.along, w.toLocal.across);
      if (Math.hypot(wx - pA.x, wy - pA.y) <= handleR) {
        return { kind: 'wesel_handle', stationId, deck, index: sel.index, endKey: 'from', x: pA.x, y: pA.y };
      }
      if (Math.hypot(wx - pB.x, wy - pB.y) <= handleR) {
        return { kind: 'wesel_handle', stationId, deck, index: sel.index, endKey: 'to', x: pB.x, y: pB.y };
      }
    } else if (sel.kind === 'platform' && frame.platforms[sel.index]) {
      const p = frame.platforms[sel.index];
      const pc = emplasemenLocalToWorld(frame, p.alongCenter ?? 0, p.acrossCenter);
      if (Math.hypot(wx - pc.x, wy - pc.y) <= handleR) {
        return { kind: 'platform_handle', stationId, deck, index: sel.index, x: pc.x, y: pc.y };
      }
    } else if (sel.kind === 'track' && frame.lanes[sel.index]) {
      const l = frame.lanes[sel.index];
      const tc = emplasemenLocalToWorld(frame, 0, l.across);
      if (Math.hypot(wx - tc.x, wy - tc.y) <= handleR) {
        return { kind: 'track_handle', stationId, deck, index: sel.index, x: tc.x, y: tc.y };
      }
    }
  }

  // 2. Manggarai descending ramp (`WESEL GMR->LT.1`) — clickable & right-click deletable!
  if (emp.upperToGroundRamp && emp.upperToGroundRamp.centerPts.length >= 2) {
    const rHit = pointToPolylineDist(emp.upperToGroundRamp.centerPts, wx, wy);
    if (rHit.dist <= Math.max(0.26, 12 * inv)) {
      return { kind: 'ramp', stationId, deck: 'ground', index: 0, x: rHit.x, y: rHit.y };
    }
  }

  // 3. Custom station signals on active deck
  for (let i = 0; i < customSignals.length; i++) {
    const cs = customSignals[i];
    const p = emplasemenLocalToWorld(
      frame,
      cs.alongRatio * frame.platformHalfLen,
      cs.acrossSlot * Math.max(0.24, frame.lanePitch)
    );
    if (Math.hypot(wx - p.x, wy - p.y) <= handleR) {
      return { kind: 'signal', stationId, deck, index: i, x: p.x, y: p.y };
    }
  }

  // 4. Wesels on active deck
  const weselThresh = Math.max(0.14, 10 * inv);
  let bestWesel: { idx: number; dist: number; x: number; y: number } | null = null;
  for (let i = 0; i < frame.wesels.length; i++) {
    const w = frame.wesels[i];
    const pts = sampleWeselLinePoints(frame, w.fromLocal, w.toLocal, 6);
    const d = pointToPolylineDist(pts, wx, wy);
    if (d.dist <= weselThresh && (!bestWesel || d.dist < bestWesel.dist)) {
      bestWesel = { idx: i, dist: d.dist, x: d.x, y: d.y };
    }
  }
  if (bestWesel) {
    return {
      kind: 'wesel',
      stationId,
      deck,
      index: bestWesel.idx,
      x: bestWesel.x,
      y: bestWesel.y,
    };
  }

  // 5. Platforms on active deck
  const local = worldToEmplasemenLocal(frame, wx, wy);
  for (let i = 0; i < frame.platforms.length; i++) {
    const p = frame.platforms[i];
    const alongC = p.alongCenter ?? 0;
    if (
      Math.abs(local.along - alongC) <= p.halfLen + 0.06 &&
      Math.abs(local.across - p.acrossCenter) <= p.width * 0.5 + 0.06
    ) {
      const pc = emplasemenLocalToWorld(frame, alongC, p.acrossCenter);
      return { kind: 'platform', stationId, deck, index: i, x: pc.x, y: pc.y };
    }
  }

  // 6. Tracks on active deck
  const trackThresh = Math.max(0.11, 8 * inv);
  let bestTrack: { idx: number; dist: number } | null = null;
  for (let i = 0; i < frame.lanes.length; i++) {
    const l = frame.lanes[i];
    const span = l.isMainline ? frame.outerThroatHalfLen : l.platformHalfLen;
    if (Math.abs(local.along) > span + 0.12) continue;
    const d = Math.abs(local.across - l.across);
    if (d <= trackThresh && (!bestTrack || d < bestTrack.dist)) {
      bestTrack = { idx: i, dist: d };
    }
  }
  if (bestTrack) {
    const l = frame.lanes[bestTrack.idx];
    const tc = emplasemenLocalToWorld(frame, 0, l.across);
    return { kind: 'track', stationId, deck, index: bestTrack.idx, x: tc.x, y: tc.y };
  }

  return null;
}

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

  // 3. Selected Station Ring, Emplasemen Snap Grid, Direct Manipulation Handles & Multi-Deck Rule Highlights
  const selSt = editorState.selectedStationId ? state.stations[editorState.selectedStationId] : null;
  if (selSt) {
    const sp = geoToIso(selSt.lat, selSt.lng);
    g.circle(sp.x, sp.y, 11 * inv).stroke({ color: 0x22d3ee, width: 2.4 * inv, alpha: 0.95 });

    if (editorState.tool === 'emplasemen' || editorState.highlightRuleId) {
      const emp = getCachedStationEmplasemen(state, selSt.id);
      if (emp) {
        const deckCtx = resolveEmplasemenDeckContext(state, selSt.id, editorState.activeEmplasemenDeck);
        const activeFrame: EmplasemenDeckFrame = deckCtx ? deckCtx.frame : emp;
        const isUpperActive = deckCtx?.deck === 'upper';
        const frameColor = isUpperActive ? 0xa855f7 : 0x38bdf8;
        const padA = activeFrame.outerThroatHalfLen + 0.16;
        const padW =
          (isUpperActive && emp.upperDeck ? emp.upperDeck.totalHalfWidth : emp.totalHalfWidth) + 0.16;
        const c0 = emplasemenLocalToWorld(activeFrame, -padA, -padW);
        const c1 = emplasemenLocalToWorld(activeFrame, padA, -padW);
        const c2 = emplasemenLocalToWorld(activeFrame, padA, padW);
        const c3 = emplasemenLocalToWorld(activeFrame, -padA, padW);
        g.poly([c0.x, c0.y, c1.x, c1.y, c2.x, c2.y, c3.x, c3.y]).stroke({
          color: frameColor,
          width: 2.0 * inv,
          alpha: 0.9,
        });

        // A. Station-Local Blueprint Snap Grid (aligned to active deck!)
        if (editorState.tool === 'emplasemen' && editorState.emplasemenShowGrid) {
          const pitch = Math.max(0.24, activeFrame.lanePitch || 0.36);
          const outer = activeFrame.outerThroatHalfLen;
          const maxAcross = Math.max(
            activeFrame.lanes.reduce((m, l) => Math.max(m, Math.abs(l.across)), 0.5),
            0.72
          );
          const maxSlotLine = Math.ceil(maxAcross / pitch) + 1;
          const gridAlpha = editorState.emplasemenCanvasMode === 'select' ? 0.16 : 0.28;

          // Parallel slot guide lines (every 0.5 slot)
          for (let s2 = -maxSlotLine * 2; s2 <= maxSlotLine * 2; s2++) {
            const slotVal = s2 * 0.5;
            const ac = slotVal * pitch;
            const p0 = emplasemenLocalToWorld(activeFrame, -outer, ac);
            const p1 = emplasemenLocalToWorld(activeFrame, outer, ac);
            const isWhole = s2 % 2 === 0;
            g.moveTo(p0.x, p0.y)
              .lineTo(p1.x, p1.y)
              .stroke({
                color: frameColor,
                width: (isWhole ? 1.0 : 0.6) * inv,
                alpha: isWhole ? gridAlpha : gridAlpha * 0.55,
              });
          }

          // Longitudinal throat & grid lines (-outer, -inner, -plat, 0, +plat, +inner, +outer)
          const alongGuides = [
            -outer,
            -activeFrame.innerThroatHalfLen,
            -activeFrame.platformHalfLen,
            0,
            activeFrame.platformHalfLen,
            activeFrame.innerThroatHalfLen,
            outer,
          ];
          const gridHalfW = maxSlotLine * pitch;
          for (const al of alongGuides) {
            const a = emplasemenLocalToWorld(activeFrame, al, -gridHalfW);
            const b = emplasemenLocalToWorld(activeFrame, al, gridHalfW);
            strokeDashedLine(
              g,
              a.x,
              a.y,
              b.x,
              b.y,
              4 * inv,
              4 * inv,
              al === 0 ? 0xf8fafc : frameColor,
              0.9 * inv,
              al === 0 ? gridAlpha * 0.9 : gridAlpha * 1.1
            );
          }

          // Visible endpoint & throat snap dots when placing wesels
          if (editorState.emplasemenCanvasMode === 'place_wesel') {
            for (const lane of activeFrame.lanes) {
              const ptsAlong = [-lane.platformHalfLen, lane.platformHalfLen];
              if (lane.isMainline) {
                ptsAlong.push(
                  -activeFrame.innerThroatHalfLen,
                  activeFrame.innerThroatHalfLen,
                  -outer,
                  outer
                );
              }
              for (const al of ptsAlong) {
                const pt = emplasemenLocalToWorld(activeFrame, al, lane.across);
                g.circle(pt.x, pt.y, Math.max(0.032, 2.8 * inv))
                  .fill({ color: 0x38bdf8, alpha: 0.72 })
                  .stroke({ color: 0x0f172a, width: 0.9 * inv, alpha: 0.9 });
              }
            }
          }
        }

        // B. Highlight preferred (green) and forbidden (red) tracks across BOTH Ground & Upper Decks!
        const layoutOvr = getActiveMapOverrides().stationLayouts[selSt.id];
        const activeRule = editorState.highlightRuleId
          ? layoutOvr?.trackRoutingRules?.find((r) => r.id === editorState.highlightRuleId)
          : undefined;
        if (activeRule) {
          const prefSet = new Set(activeRule.preferredTracks);
          const forbSet = new Set(activeRule.forbiddenTracks ?? []);
          const framesToHighlight: EmplasemenDeckFrame[] = [emp];
          if (emp.upperDeck) framesToHighlight.push({ ...emp.upperDeck, isUpperDeck: true });
          for (const fr of framesToHighlight) {
            for (const lane of fr.lanes) {
              if (lane.trackNo === undefined) continue;
              const isPref = prefSet.has(lane.trackNo);
              const isForb = forbSet.has(lane.trackNo);
              if (!isPref && !isForb) continue;
              const a = emplasemenLocalToWorld(fr, -lane.platformHalfLen, lane.across);
              const b = emplasemenLocalToWorld(fr, lane.platformHalfLen, lane.across);
              g.moveTo(a.x, a.y)
                .lineTo(b.x, b.y)
                .stroke({
                  color: isForb ? 0xef4444 : 0x22c55e,
                  width: Math.max(0.14, 3.2 * inv),
                  alpha: 0.92,
                  cap: 'round',
                });
            }
          }
        }

        // C. Selected Emplasemen Item Highlights & Draggable Handles
        const selItem = editorState.selectedEmplasemenItem;
        if (editorState.tool === 'emplasemen' && selItem && deckCtx) {
          if (selItem.kind === 'wesel' && selItem.deck === deckCtx.deck) {
            const w = activeFrame.wesels[selItem.index];
            if (w) {
              const pts = sampleWeselLinePoints(activeFrame, w.fromLocal, w.toLocal, 10);
              strokeIsoPolyline(g, pts, 0xfacc15, Math.max(0.12, 3.6 * inv), 0.92);
              const pA = emplasemenLocalToWorld(activeFrame, w.fromLocal.along, w.fromLocal.across);
              const pB = emplasemenLocalToWorld(activeFrame, w.toLocal.along, w.toLocal.across);
              g.circle(pA.x, pA.y, Math.max(0.09, 6.2 * inv))
                .fill({ color: 0xf97316, alpha: 0.96 })
                .stroke({ color: 0xffffff, width: 1.8 * inv, alpha: 1 });
              g.circle(pB.x, pB.y, Math.max(0.09, 6.2 * inv))
                .fill({ color: 0x22d3ee, alpha: 0.96 })
                .stroke({ color: 0xffffff, width: 1.8 * inv, alpha: 1 });
              putLabel('emp_wa', pA.x, pA.y - 8 * inv, `A (${w.id})`, 0xfed7aa);
              putLabel('emp_wb', pB.x, pB.y - 8 * inv, 'B (Seret Snap)', 0x67e8f9);
            }
          } else if (selItem.kind === 'platform' && selItem.deck === deckCtx.deck) {
            const p = activeFrame.platforms[selItem.index];
            if (p) {
              const alC = p.alongCenter ?? 0;
              const q0 = emplasemenLocalToWorld(activeFrame, alC - p.halfLen, p.acrossCenter - p.width * 0.5);
              const q1 = emplasemenLocalToWorld(activeFrame, alC + p.halfLen, p.acrossCenter - p.width * 0.5);
              const q2 = emplasemenLocalToWorld(activeFrame, alC + p.halfLen, p.acrossCenter + p.width * 0.5);
              const q3 = emplasemenLocalToWorld(activeFrame, alC - p.halfLen, p.acrossCenter + p.width * 0.5);
              g.poly([q0.x, q0.y, q1.x, q1.y, q2.x, q2.y, q3.x, q3.y]).stroke({
                color: 0x22d3ee,
                width: 2.2 * inv,
                alpha: 0.95,
              });
              const pc = emplasemenLocalToWorld(activeFrame, alC, p.acrossCenter);
              const r = Math.max(0.09, 6.5 * inv);
              g.poly([pc.x, pc.y - r, pc.x + r, pc.y, pc.x, pc.y + r, pc.x - r, pc.y])
                .fill({ color: 0x06b6d4, alpha: 0.95 })
                .stroke({ color: 0xffffff, width: 1.6 * inv, alpha: 1 });
              putLabel('emp_plat', pc.x, pc.y - 9 * inv, 'SERET PERON', 0x67e8f9);
            }
          } else if (selItem.kind === 'track' && selItem.deck === deckCtx.deck) {
            const l = activeFrame.lanes[selItem.index];
            if (l) {
              const span = l.isMainline ? activeFrame.outerThroatHalfLen : l.platformHalfLen;
              const a = emplasemenLocalToWorld(activeFrame, -span, l.across);
              const b = emplasemenLocalToWorld(activeFrame, span, l.across);
              g.moveTo(a.x, a.y)
                .lineTo(b.x, b.y)
                .stroke({ color: 0x22d3ee, width: Math.max(0.14, 3.6 * inv), alpha: 0.9, cap: 'round' });
              const tc = emplasemenLocalToWorld(activeFrame, 0, l.across);
              const r = Math.max(0.09, 6.2 * inv);
              g.poly([tc.x, tc.y - r, tc.x + r, tc.y, tc.x, tc.y + r, tc.x - r, tc.y])
                .fill({ color: 0x38bdf8, alpha: 0.95 })
                .stroke({ color: 0xffffff, width: 1.6 * inv, alpha: 1 });
              putLabel('emp_trk', tc.x, tc.y - 9 * inv, `JALUR ${l.roman} (Seret Slot)`, 0x7dd3fc);
            }
          } else if (selItem.kind === 'ramp' && emp.upperToGroundRamp) {
            strokeIsoPolyline(
              g,
              emp.upperToGroundRamp.centerPts,
              0xf97316,
              Math.max(0.22, 5.2 * inv),
              0.92
            );
            const mid =
              emp.upperToGroundRamp.centerPts[
                Math.floor(emp.upperToGroundRamp.centerPts.length * 0.5)
              ];
            if (mid) {
              putLabel(
                'emp_ramp',
                mid.x,
                mid.y - 10 * inv,
                'RAMP GMR→LT.1 · Del / Klik Kanan Hapus',
                0xfdba74
              );
            }
          } else if (selItem.kind === 'signal' && selItem.deck === deckCtx.deck) {
            const cs = deckCtx.customSignals[selItem.index];
            if (cs) {
              const p = emplasemenLocalToWorld(
                activeFrame,
                cs.alongRatio * activeFrame.platformHalfLen,
                cs.acrossSlot * Math.max(0.24, activeFrame.lanePitch)
              );
              g.circle(p.x, p.y, Math.max(0.1, 7.5 * inv))
                .fill({ color: 0x22c55e, alpha: 0.4 })
                .stroke({ color: 0xfacc15, width: 2.0 * inv, alpha: 1 });
              putLabel('emp_sig', p.x, p.y - 10 * inv, `${cs.label} (Seret / Klik Kanan Hapus)`, 0x86efac);
            }
          }
        }

        // D. Live Interactive Emplasemen Canvas Construction Previews (Pick-Point Wesel / Track / Platform / Signal)
        if (editorState.tool === 'emplasemen' && hoverWorld && deckCtx) {
          const mode = editorState.emplasemenCanvasMode;
          if (mode === 'place_wesel') {
            const snap = snapWorldToEmplasemenGrid(
              state,
              selSt.id,
              deckCtx.deck,
              hoverWorld.x,
              hoverWorld.y,
              cameraScale
            );
            const draft =
              editorState.weselDraft && editorState.weselDraft.stationId === selSt.id
                ? editorState.weselDraft
                : null;

            if (draft) {
              const fromAlong = draft.fromAlongRatio * activeFrame.outerThroatHalfLen;
              const fromLane = activeFrame.lanes.find(
                (_, idx) => Math.abs((deckCtx.trackSpecs[idx]?.slotIndex ?? 999) - draft.fromSlot) < 0.06
              );
              const fromAcross = fromLane
                ? fromLane.across
                : draft.fromSlot * Math.max(0.24, activeFrame.lanePitch);
              const pA = emplasemenLocalToWorld(activeFrame, fromAlong, fromAcross);

              g.circle(pA.x, pA.y, Math.max(0.09, 7.0 * inv))
                .fill({ color: 0x22c55e, alpha: 0.96 })
                .stroke({ color: 0xffffff, width: 2.0 * inv, alpha: 1 });
              putLabel('emp_w_from', pA.x, pA.y - 10 * inv, `ASAL: ${draft.fromLabel}`, 0x86efac);

              if (snap) {
                const toLocal = { along: snap.along, across: snap.across };
                const fromLocal = { along: fromAlong, across: fromAcross };
                const isScissor = editorState.emplasemenWeselKind === 'scissor';
                const isValid = Math.abs(snap.slot - draft.fromSlot) > 0.05;
                const previewCol = !isValid ? 0xef4444 : isScissor ? 0xf59e0b : 0x22d3ee;

                if (isScissor && isValid) {
                  const pts1 = sampleWeselLinePoints(activeFrame, fromLocal, toLocal, 10);
                  const pts2 = sampleWeselLinePoints(
                    activeFrame,
                    { along: fromLocal.along, across: toLocal.across },
                    { along: toLocal.along, across: fromLocal.across },
                    10
                  );
                  strokeIsoPolyline(g, pts1, previewCol, Math.max(0.14, 3.8 * inv), 0.95);
                  strokeIsoPolyline(g, pts2, previewCol, Math.max(0.14, 3.8 * inv), 0.95);
                } else {
                  const pts = sampleWeselLinePoints(activeFrame, fromLocal, toLocal, 10);
                  strokeIsoPolyline(g, pts, previewCol, Math.max(0.14, 3.8 * inv), 0.95);
                }

                g.circle(snap.world.x, snap.world.y, Math.max(0.09, 7.5 * inv))
                  .fill({ color: previewCol, alpha: 0.35 })
                  .stroke({ color: previewCol, width: 2.2 * inv, alpha: 1 });
                putLabel(
                  'emp_w_to',
                  snap.world.x,
                  snap.world.y - 11 * inv,
                  isValid
                    ? `${draft.fromLabel} → ${snap.trackLabel ?? snap.pointTag} (${snap.pointTag}) · Klik Pasang`
                    : 'Pilih jalur berbeda untuk tujuan wesel',
                  isValid ? 0x67e8f9 : 0xfca5a5
                );
              }
            } else if (snap) {
              const col = snap.snapKind === 'endpoint' || snap.snapKind === 'throat' ? 0x22d3ee : 0x38bdf8;
              g.circle(snap.world.x, snap.world.y, Math.max(0.09, 7.5 * inv))
                .fill({ color: col, alpha: 0.32 })
                .stroke({ color: col, width: 2.2 * inv, alpha: 1 });
              putLabel(
                'emp_w_pick',
                snap.world.x,
                snap.world.y - 11 * inv,
                `TITIK ASAL: ${snap.trackLabel ?? 'Jalur'} · ${snap.pointTag}`,
                0x7dd3fc
              );
            }
          } else if (mode === 'place_track') {
            const snap = snapWorldToEmplasemenGrid(
              state,
              selSt.id,
              deckCtx.deck,
              hoverWorld.x,
              hoverWorld.y,
              cameraScale,
              { preferSlotGrid: true }
            );
            if (snap) {
              const halfL =
                editorState.emplasemenTrackRole === 'mainline'
                  ? activeFrame.outerThroatHalfLen
                  : activeFrame.platformHalfLen;
              const a = emplasemenLocalToWorld(activeFrame, -halfL, snap.across);
              const b = emplasemenLocalToWorld(activeFrame, halfL, snap.across);
              g.moveTo(a.x, a.y)
                .lineTo(b.x, b.y)
                .stroke({ color: 0x38bdf8, width: Math.max(0.14, 3.5 * inv), alpha: 0.78, cap: 'round' });
              putLabel(
                'emp_ghost_trk',
                snap.world.x,
                snap.world.y - 10 * inv,
                `+ JALUR (${editorState.emplasemenTrackRole}) · Slot ${snap.slot.toFixed(1)}`,
                0x7dd3fc
              );
            }
          } else if (mode === 'place_platform') {
            const snap = snapWorldToEmplasemenGrid(
              state,
              selSt.id,
              deckCtx.deck,
              hoverWorld.x,
              hoverWorld.y,
              cameraScale,
              { preferSlotGrid: true }
            );
            if (snap) {
              const halfL = activeFrame.platformHalfLen * 0.88;
              const halfW = Math.max(0.16, activeFrame.lanePitch * (editorState.emplasemenPlatformKind === 'island' ? 0.28 : 0.21));
              const q0 = emplasemenLocalToWorld(activeFrame, -halfL, snap.across - halfW);
              const q1 = emplasemenLocalToWorld(activeFrame, halfL, snap.across - halfW);
              const q2 = emplasemenLocalToWorld(activeFrame, halfL, snap.across + halfW);
              const q3 = emplasemenLocalToWorld(activeFrame, -halfL, snap.across + halfW);
              g.poly([q0.x, q0.y, q1.x, q1.y, q2.x, q2.y, q3.x, q3.y])
                .fill({ color: 0xfef3c7, alpha: 0.35 })
                .stroke({ color: 0xf59e0b, width: 2.0 * inv, alpha: 0.95 });
              putLabel(
                'emp_ghost_plat',
                snap.world.x,
                snap.world.y - 10 * inv,
                `+ PERON ${editorState.emplasemenPlatformKind === 'island' ? 'PULAU' : 'SISI'} · Slot ${snap.slot.toFixed(1)}`,
                0xfde68a
              );
            }
          } else if (mode === 'place_signal') {
            const snap = snapWorldToEmplasemenGrid(
              state,
              selSt.id,
              deckCtx.deck,
              hoverWorld.x,
              hoverWorld.y,
              cameraScale,
              { includeEmptySlots: true }
            );
            if (snap) {
              g.circle(snap.world.x, snap.world.y, Math.max(0.08, 6.8 * inv))
                .fill({ color: 0x22c55e, alpha: 0.45 })
                .stroke({ color: 0x86efac, width: 2.0 * inv, alpha: 1 });
              putLabel(
                'emp_ghost_sig',
                snap.world.x,
                snap.world.y - 10 * inv,
                `+ SINYAL ${editorState.emplasemenSignalKind.toUpperCase()}`,
                0x86efac
              );
            }
          } else if (mode === 'select') {
            // Subtle hover feedback on Manggarai ramp or wesel so users discover direct click/right-click!
            const hov = hitTestEmplasemenCanvasItem(
              state,
              editorState,
              hoverWorld.x,
              hoverWorld.y,
              cameraScale
            );
            if (hov?.kind === 'ramp' && emp.upperToGroundRamp) {
              strokeIsoPolyline(
                g,
                emp.upperToGroundRamp.centerPts,
                0xf97316,
                Math.max(0.18, 4.0 * inv),
                0.75
              );
              putLabel(
                'emp_hov_ramp',
                hov.x,
                hov.y - 10 * inv,
                'RAMP GMR→LT.1 (Klik Pilih · Klik Kanan Hapus)',
                0xfdba74
              );
            } else if (hov?.kind === 'wesel' && activeFrame.wesels[hov.index]) {
              const hw = activeFrame.wesels[hov.index];
              const pts = sampleWeselLinePoints(activeFrame, hw.fromLocal, hw.toLocal, 8);
              strokeIsoPolyline(g, pts, 0x38bdf8, Math.max(0.12, 3.0 * inv), 0.75);
              putLabel(
                'emp_hov_w',
                hov.x,
                hov.y - 9 * inv,
                `Wesel ${hw.id} (Klik Edit · Klik Kanan Hapus)`,
                0x7dd3fc
              );
            }
          }
        }
      }
    }
  }

  // 4. Interactive Tool Hover & Live Cities: Skylines Construction Previews
  if (hoverWorld) {
    if (editorState.tool === 'build_track') {
      const bMode = editorState.buildMode;
      const bSnap = editorState.buildSnapping;

      // Cities: Skylines UPGRADE ("!") mode hover highlight
      if (bMode === 'upgrade') {
        const snapSeg = findNearestSegmentProjection(state, hoverWorld.x, hoverWorld.y, 18 * inv);
        if (snapSeg) {
          const poly = getAlignedSegmentPolyline(state, snapSeg.seg);
          strokeIsoPolyline(g, poly.points, 0x38bdf8, 8.5 * inv, 0.36);
          strokeIsoPolyline(g, poly.points, 0x22d3ee, 3.0 * inv, 0.96);
          const def = editorState.buildDefaults;
          const targetSpec = `${def.isDoubleDoubleTrack ? '4T DDT' : def.isDoubleTrack ? '2T' : '1T'}${def.isElectrified ? ' ⚡' : ''} · ${def.maxSpeedKmh} km/j`;
          putLabel(
            'build_hint',
            snapSeg.x,
            snapSeg.y - 13 * inv,
            `UPGRADE ${snapSeg.seg.name} → ${targetSpec}`,
            0x7dd3fc
          );
        }
      } else if (bMode === 'bulldoze') {
        // Cities: Skylines BULLDOZE mode hover highlight
        const snapSeg = findNearestSegmentProjection(state, hoverWorld.x, hoverWorld.y, 18 * inv);
        const snapSt = !snapSeg ? findNearestStation(state, hoverWorld.x, hoverWorld.y, 16 * inv) : null;
        if (snapSeg) {
          const poly = getAlignedSegmentPolyline(state, snapSeg.seg);
          strokeIsoPolyline(g, poly.points, 0xef4444, 8.5 * inv, 0.42);
          strokeIsoPolyline(g, poly.points, 0xfca5a5, 2.8 * inv, 0.98);
          putLabel(
            'build_hint',
            snapSeg.x,
            snapSeg.y - 13 * inv,
            `HAPUS JALUR: ${snapSeg.seg.name}`,
            0xfca5a5
          );
        } else if (snapSt && snapSt.station.isJunctionNode) {
          g.circle(snapSt.x, snapSt.y, 11 * inv)
            .fill({ color: 0xef4444, alpha: 0.35 })
            .stroke({ color: 0xf87171, width: 2.4 * inv, alpha: 1 });
          putLabel('build_hint', snapSt.x, snapSt.y - 14 * inv, `HAPUS UJUNG ${snapSt.station.code}`, 0xfca5a5);
        }
      } else {
        // Cities: Skylines STRAIGHT / 2-STEP CURVE / FREEFORM continuous track builder!
        const draft = editorState.draftBuild;
        if (!draft) {
          const startAnchor = resolveCitiesTrackStartAnchor(state, hoverWorld, bSnap, inv);
          const ringColor =
            startAnchor.kind === 'endpoint'
              ? 0x22d3ee
              : startAnchor.kind === 'station'
                ? 0x4ade80
                : startAnchor.kind === 'segment'
                  ? 0xfbbf24
                  : 0x94a3b8;
          g.circle(startAnchor.iso.x, startAnchor.iso.y, (startAnchor.kind === 'free' ? 7.5 : 12) * inv)
            .fill({ color: ringColor, alpha: 0.25 })
            .stroke({ color: ringColor, width: 2.2 * inv, alpha: 1 });

          // Show outgoing continuation ray if hovering a dead-end track endpoint!
          if (startAnchor.tangentIso && bSnap.snapGuidelines) {
            const tx = startAnchor.tangentIso.x;
            const ty = startAnchor.tangentIso.y;
            strokeDashedLine(
              g,
              startAnchor.iso.x,
              startAnchor.iso.y,
              startAnchor.iso.x + tx * 22 * inv,
              startAnchor.iso.y + ty * 22 * inv,
              5 * inv,
              4 * inv,
              0x22d3ee,
              1.6 * inv,
              0.8
            );
          }

          putLabel(
            'build_hint',
            startAnchor.iso.x,
            startAnchor.iso.y - 14 * inv,
            startAnchor.badge,
            startAnchor.kind === 'endpoint'
              ? 0x67e8f9
              : startAnchor.kind === 'station'
                ? 0x86efac
                : 0xfde68a
          );
        } else {
          const preview = resolveCitiesTrackPreview({
            state,
            draft,
            hoverWorld,
            mode: bMode,
            snapping: bSnap,
            invZoom: inv,
          });
          if (preview) {
            // 1. Cities: Skylines dashed alignment & angle snap guidelines!
            for (const gl of preview.guidelines) {
              strokeDashedLine(
                g,
                gl.p0.x,
                gl.p0.y,
                gl.p1.x,
                gl.p1.y,
                6 * inv,
                4 * inv,
                gl.color,
                1.5 * inv,
                0.78
              );
            }

            // 2. Track blueprint color responds live to curvature validity (CS red/amber/cyan!)
            const baseColor = draft.isDoubleDoubleTrack
              ? 0xa855f7
              : draft.isElectrified
                ? 0x38bdf8
                : draft.isDoubleTrack
                  ? 0x22c55e
                  : 0xf59e0b;
            const color =
              preview.severity === 'too_sharp'
                ? 0xef4444
                : preview.severity === 'sharp'
                  ? 0xf59e0b
                  : baseColor;

            if (preview.isPivotStep) {
              // Curve Mode Step 1: dashed tangent guide ray to Pivot P1
              strokeDashedLine(
                g,
                preview.startIso.x,
                preview.startIso.y,
                preview.target.iso.x,
                preview.target.iso.y,
                7 * inv,
                5 * inv,
                0x38bdf8,
                2.6 * inv,
                0.95
              );
            } else {
              // Parallel blueprint outer corridor + crisp track centerline + sleeper ticks
              const outerW =
                (draft.isDoubleDoubleTrack ? 9.0 : draft.isDoubleTrack ? 6.0 : 3.8) * inv;
              strokeIsoPolyline(g, preview.previewPts, color, outerW, 0.34);
              strokeIsoPolyline(g, preview.previewPts, color, 2.5 * inv, 0.98);
              if (draft.isDoubleTrack && preview.previewPts.length >= 2) {
                // Draw subtle twin parallel rails on preview!
                const off = 1.6 * inv;
                const leftRail: IsoPoint[] = [];
                const rightRail: IsoPoint[] = [];
                for (let i = 0; i < preview.previewPts.length; i++) {
                  const pPrev = preview.previewPts[Math.max(0, i - 1)];
                  const pNext = preview.previewPts[Math.min(preview.previewPts.length - 1, i + 1)];
                  const dl = Math.max(1e-4, Math.hypot(pNext.x - pPrev.x, pNext.y - pPrev.y));
                  const nx = -(pNext.y - pPrev.y) / dl;
                  const ny = (pNext.x - pPrev.x) / dl;
                  leftRail.push({
                    x: preview.previewPts[i].x - nx * off,
                    y: preview.previewPts[i].y - ny * off,
                  });
                  rightRail.push({
                    x: preview.previewPts[i].x + nx * off,
                    y: preview.previewPts[i].y + ny * off,
                  });
                }
                strokeIsoPolyline(g, leftRail, 0xffffff, 1.0 * inv, 0.72);
                strokeIsoPolyline(g, rightRail, 0xffffff, 1.0 * inv, 0.72);
              }
            }

            // 3. Start anchor + Curve Pivot P1 diamond (if locked)
            g.circle(preview.startIso.x, preview.startIso.y, 7.2 * inv)
              .fill({ color: 0x22c55e, alpha: 0.95 })
              .stroke({ color: 0xffffff, width: 2 * inv });

            if (preview.pivotIso) {
              const r = 6.8 * inv;
              const px = preview.pivotIso.x;
              const py = preview.pivotIso.y;
              g.poly([px, py - r, px + r, py, px, py + r, px - r, py])
                .fill({ color: 0xf97316, alpha: 0.95 })
                .stroke({ color: 0xffffff, width: 1.8 * inv });
              putLabel('build_pivot', px, py - 10 * inv, 'TITIK LENGKUNG (P1)', 0xfdba74);
            }

            // 4. Target ring + floating Cities: Skylines live telemetry (Length, Angle, Snap, Curvature!)
            const ringColor =
              preview.severity === 'too_sharp'
                ? 0xef4444
                : preview.target.kind === 'station'
                  ? 0x4ade80
                  : preview.target.kind === 'endpoint'
                    ? 0x22d3ee
                    : preview.target.kind === 'segment'
                      ? 0xfbbf24
                      : 0x38bdf8;
            g.circle(preview.target.iso.x, preview.target.iso.y, 10.5 * inv)
              .fill({ color: ringColor, alpha: 0.26 })
              .stroke({ color: ringColor, width: 2.2 * inv, alpha: 1 });

            // Midpoint length & angle callout (Cities: Skylines signature!)
            const midPt = preview.previewPts[Math.floor(preview.previewPts.length * 0.5)];
            const angText = `${preview.angleDeg >= 0 ? '+' : ''}${preview.angleDeg}°`;
            putLabel(
              'build_len',
              midPt.x,
              midPt.y - 10 * inv,
              `${preview.lengthKm.toFixed(1)} km · ${angText}`,
              preview.severity === 'too_sharp'
                ? 0xfca5a5
                : preview.severity === 'sharp'
                  ? 0xfde68a
                  : 0x7dd3fc
            );

            const statusTag =
              preview.isPivotStep
                ? `KLIK TETAPKAN TITIK LENGKUNG · ${preview.snapBadge ?? `${preview.lengthKm.toFixed(1)} km`}`
                : preview.severity === 'too_sharp'
                  ? `⚠ BELOKAN TERLALU TAJAM (${Math.round(preview.maxBendDeg)}°)`
                  : preview.snapBadge
                    ? `${preview.snapBadge}${preview.severity === 'sharp' ? ' · ⚠ TAJAM' : ''}`
                    : `${bMode === 'curve' ? 'PASANG LENGKUNG' : bMode === 'freeform' ? 'PASANG BEBAS' : 'PASANG LURUS'} (${preview.lengthKm.toFixed(1)} km)`;
            putLabel(
              'build_hint',
              preview.target.iso.x,
              preview.target.iso.y - 15 * inv,
              statusTag,
              preview.severity === 'too_sharp' ? 0xfca5a5 : 0xf8fafc
            );
          }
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
