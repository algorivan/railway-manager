import {
  getDepotGeoPosition,
  getStationPlatformCount,
  isDoubleTrackStation,
  stationHasMapDepot,
} from '../sim/engine';
import type { GameState, SignalAspect, Station, TrackSegment, Trainset } from '../sim/types';
import { geoToIso, type IsoPoint } from './isoProjection';
import {
  resolveStationLayoutConfig,
  stationHasIntegratedDepot,
  toRomanNumeral,
  type EmplasemenTrackRole,
  type EmplasemenVerificationStatus,
  type IntegratedDepotSpec,
  type StationLayoutVariantId,
} from './stationLayoutConfig';
import {
  extractPolylineSubRange,
  getSegmentPolyline,
  isSegmentReversed,
  samplePolylineWithNormal,
  sampleSmoothTurnoutEase,
} from './trackSpline';

/** Right-hand running lateral offset for Double Track parallel lanes (1/3 scale = 0.18 world px) */
export const DOUBLE_TRACK_LANE_OFFSET = 0.18;

/** Map camera zoom bounds (logarithmic slider scale) */
export const MAP_MIN_ZOOM = 0.35;
export const MAP_MAX_ZOOM = 140.0;

/**
 * 85% zoom overlay threshold with 3-point hysteresis deadband (82% exit / 85% enter)
 * so hovering or scrolling near 85% NEVER causes flickering or repeated toggling!
 */
export const EMPLASEMEN_ENTER_ZOOM_PCT = 85;
export const EMPLASEMEN_EXIT_ZOOM_PCT = 82;

/** Converts camera scale into normalized logarithmic zoom percentage [0..100] */
export function getZoomPercent(scale: number): number {
  const clamped = Math.max(MAP_MIN_ZOOM, Math.min(MAP_MAX_ZOOM, scale));
  return (Math.log(clamped / MAP_MIN_ZOOM) / Math.log(MAP_MAX_ZOOM / MAP_MIN_ZOOM)) * 100;
}

/** Inverse of `getZoomPercent`: converts a zoom percentage [0..100] into exact camera scale */
export function getScaleForZoomPercent(pct: number): number {
  const p = Math.max(0, Math.min(100, pct)) / 100;
  return MAP_MIN_ZOOM * Math.pow(MAP_MAX_ZOOM / MAP_MIN_ZOOM, p);
}

/** Hysteresis resolver for the 85%+ emplasemen detail overlay (anti-flicker!) */
export function resolveEmplasemenOverlayActive(scale: number, wasActive: boolean): boolean {
  const pct = getZoomPercent(scale);
  if (wasActive) return pct > EMPLASEMEN_EXIT_ZOOM_PCT;
  return pct >= EMPLASEMEN_ENTER_ZOOM_PCT;
}

export const EMPLASEMEN_DETAIL_MIN_ZOOM = getScaleForZoomPercent(EMPLASEMEN_ENTER_ZOOM_PCT);
export const EMPLASEMEN_FULL_DETAIL_ZOOM = getScaleForZoomPercent(88);
export const EMPLASEMEN_SWITCH_BOX_ZOOM = getScaleForZoomPercent(92);

export interface StraightLine2D {
  p0: IsoPoint;
  p1: IsoPoint;
}

export interface EmplasemenThroatConnector {
  segId: string;
  end: 'left' | 'right';
  isDoubleTrack: boolean;
  isElectrified: boolean;
  isBranch: boolean;
  /** Direct straight centerline connector from station throat -> exact trimmed open-line segment endpoint */
  centerLine: StraightLine2D;
  /** Direct straight rail connectors aligned cleanly to station mainlines (±0.18 or 0.0) */
  rails: StraightLine2D[];
}

export interface EmplasemenTrackLane {
  /** Logical 1-based passenger track number (undefined for depot_siding / dead_end stubs!) */
  trackNo?: number;
  /** Display label ('I'..'VI', 'D1'..'D3', 'B1') */
  roman: string;
  role: EmplasemenTrackRole;
  /** Signed lateral offset across station local frame (world px) */
  across: number;
  /** Whether this lane is a straight-through continuous mainline */
  isMainline: boolean;
  /** 'both' = rejoins mainline at left & right; 'left' | 'right' = dead-end stub connected at one end */
  connectsAt: 'both' | 'left' | 'right';
  /** Half-length of the straight track section (world px) */
  platformHalfLen: number;
}

export interface EmplasemenPlatformSlab {
  id: string;
  kind: 'island' | 'side';
  /** Center lateral coordinate across the station frame (world px) */
  acrossCenter: number;
  /** Thickness perpendicular to tracks (world px) */
  width: number;
  /** Half-length along the station axis (world px) */
  halfLen: number;
  /** Passenger track numbers served on edges of this platform */
  tracks: number[];
}

export interface EmplasemenWesel {
  id: string;
  label: string;
  /** Side of station emplasemen ('left' = -along, 'right' = +along) */
  end: 'left' | 'right';
  kind: 'turnout' | 'scissor_upper' | 'scissor_lower' | 'depot_lead';
  /** Local (along, across) endpoints of the straight readable turnout switch leg */
  fromLocal: { along: number; across: number };
  toLocal: { along: number; across: number };
  /** Target passenger platform track served (for passenger diverging turnouts) */
  targetTrackNo?: number;
  targetLabel?: string;
}

export interface EmplasemenSignalHead {
  id: string;
  label: string;
  kind: 'starter' | 'home' | 'shunt';
  end: 'left' | 'right';
  trackNo?: number;
  local: { along: number; across: number };
  /** Direction the signal protects (+1 = leaving/moving toward +along, -1 = toward -along) */
  facingSign: 1 | -1;
}

export interface StationEmplasemenLayout {
  stationId: string;
  code: string;
  name: string;
  stationClass: Station['stationClass'];
  variant: StationLayoutVariantId;
  verification: EmplasemenVerificationStatus;
  integratedDepot?: IntegratedDepotSpec;
  center: IsoPoint;
  /** Corridor orientation angle in world radians (axis +along) */
  angle: number;
  cosA: number;
  sinA: number;
  isDoubleTrack: boolean;
  /** Logical platform count from simulation */
  logicalPlatformCount: number;
  /** Rendered distinct passenger track count (excluding depot_siding / dead_end stubs) */
  visualTrackCount: number;
  /** Center-to-center spacing between adjacent parallel tracks (world px) */
  lanePitch: number;
  /** Half-length of the straight platform zone (world px) */
  platformHalfLen: number;
  /** Half-length from station center to turnout frog / throat junction (world px) */
  innerThroatHalfLen: number;
  /** Half-length from station center to outer scissor crossover / Home Signal (world px) */
  outerThroatHalfLen: number;
  /** Safe total lateral half-width of the emplasemen footprint (world px) */
  totalHalfWidth: number;
  lanes: EmplasemenTrackLane[];
  platforms: EmplasemenPlatformSlab[];
  wesels: EmplasemenWesel[];
  signals: EmplasemenSignalHead[];
  /** Direct straight throat connectors linking every unlocked incident petak directly into the station throats */
  throatConnectors: EmplasemenThroatConnector[];
}

export interface DepoYardLayout {
  stationId: string;
  code: string;
  center: IsoPoint;
  angle: number;
  cosA: number;
  sinA: number;
  /** Which end of the Depo yard opens its ladder fan toward the host station (-1 = left, +1 = right) */
  throatSide: -1 | 1;
  /** Number of distinct parallel stabling sidings (3 menengah, 4 besar) */
  sidingCount: number;
  lanePitch: number;
  sidingHalfLen: number;
  throatLen: number;
  /** Local lateral offset of each stabling siding D1..DN */
  sidingAcross: number[];
  /** Crisp straight-segmented railway spur connecting host station throat directly into this Depo's entry throat */
  leadPoints: IsoPoint[];
}

export function toRomanTrack(n: number): string {
  return toRomanNumeral(n);
}

/** Converts station-local (along, across) coordinates to isometric world coordinates */
export function emplasemenLocalToWorld(
  layout: Pick<StationEmplasemenLayout, 'center' | 'cosA' | 'sinA'>,
  along: number,
  across: number
): IsoPoint {
  return {
    x: layout.center.x + along * layout.cosA - across * layout.sinA,
    y: layout.center.y + along * layout.sinA + across * layout.cosA,
  };
}

/**
 * Samples readable straight railway turnout geometry between `fromLocal` and `toLocal`
 * (zero wavy decorative curves; clean straight diverging frog segment).
 */
export function sampleWeselLinePoints(
  layout: Pick<StationEmplasemenLayout, 'center' | 'cosA' | 'sinA'>,
  fromLocal: { along: number; across: number },
  toLocal: { along: number; across: number },
  steps = 4
): Array<{ x: number; y: number; angle: number }> {
  const p0 = emplasemenLocalToWorld(layout, fromLocal.along, fromLocal.across);
  const p1 = emplasemenLocalToWorld(layout, toLocal.along, toLocal.across);
  const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  const n = Math.max(1, steps);
  const out: Array<{ x: number; y: number; angle: number }> = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    out.push({
      x: p0.x + (p1.x - p0.x) * u,
      y: p0.y + (p1.y - p0.y) * u,
      angle: ang,
    });
  }
  return out;
}

/**
 * Finds the straight throat connector rail on `layout` for `segId` whose open-line endpoint (`p1`)
 * sits closest to `targetSegWorldPt` (exact right-hand rail matching!).
 */
export function findMatchingThroatConnectorRail(
  layout: StationEmplasemenLayout,
  segId: string,
  targetSegWorldPt: IsoPoint
): { connector: EmplasemenThroatConnector; rail: StraightLine2D } | null {
  const connector = layout.throatConnectors.find((c) => c.segId === segId);
  if (!connector || connector.rails.length === 0) return null;
  let best = connector.rails[0];
  let bestDist = Infinity;
  for (const r of connector.rails) {
    const d = Math.hypot(r.p1.x - targetSegWorldPt.x, r.p1.y - targetSegWorldPt.y);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return { connector, rail: best };
}

const stationIsoPointMapCache = new WeakMap<Record<string, Station>, Map<string, IsoPoint>>();
const incidentSegmentsCache = new WeakMap<
  Record<string, GameState['segments'][string]>,
  Map<string, Array<GameState['segments'][string]>>
>();

function getStationIsoPointMap(stations: Record<string, Station>): Map<string, IsoPoint> {
  let map = stationIsoPointMapCache.get(stations);
  if (!map) {
    map = new Map<string, IsoPoint>();
    for (const st of Object.values(stations)) {
      map.set(st.id, geoToIso(st.lat, st.lng));
    }
    stationIsoPointMapCache.set(stations, map);
  }
  return map;
}

function getIncidentSegmentsMap(
  segments: Record<string, GameState['segments'][string]>
): Map<string, Array<GameState['segments'][string]>> {
  let map = incidentSegmentsCache.get(segments);
  if (!map) {
    map = new Map();
    for (const seg of Object.values(segments)) {
      let a = map.get(seg.fromId);
      if (!a) {
        a = [];
        map.set(seg.fromId, a);
      }
      a.push(seg);
      let b = map.get(seg.toId);
      if (!b) {
        b = [];
        map.set(seg.toId, b);
      }
      b.push(seg);
    }
    incidentSegmentsCache.set(segments, map);
  }
  return map;
}

/**
 * Computes the dominant tangent angle of a station's emplasemen along its connected railway corridor.
 */
function computeStationCorridorAngle(
  state: Pick<GameState, 'stations' | 'segments'>,
  station: Station
): { angle: number; minSegLen: number } {
  const sp = getStationIsoPointMap(state.stations).get(station.id) ?? geoToIso(station.lat, station.lng);
  const incident = getIncidentSegmentsMap(state.segments).get(station.id) ?? [];
  const dirs: Array<{ dx: number; dy: number; weight: number }> = [];
  let minSegLen = Infinity;

  for (const seg of incident) {
    const poly = getSegmentPolyline(state, seg);
    if (poly.totalLen < minSegLen) minSegLen = poly.totalLen;
    const reversed = seg.toId === station.id;
    const sampleDist = Math.min(poly.totalLen * 0.25, 3.0);
    const s = samplePolylineWithNormal(poly, sampleDist, reversed);
    const dx = s.x - sp.x;
    const dy = s.y - sp.y;
    const len = Math.hypot(dx, dy);
    if (len > 1e-4) {
      const weight = (seg.unlocked ? 2.5 : 1.0) * (seg.isDoubleTrack ? 1.8 : 1.0);
      dirs.push({ dx: dx / len, dy: dy / len, weight });
    }
  }

  if (dirs.length === 0) return { angle: 0, minSegLen: 14 };

  let sumCos2 = 0;
  let sumSin2 = 0;
  for (const d of dirs) {
    const a = Math.atan2(d.dy, d.dx);
    sumCos2 += Math.cos(2 * a) * d.weight;
    sumSin2 += Math.sin(2 * a) * d.weight;
  }
  let axisAngle = 0.5 * Math.atan2(sumSin2, sumCos2);
  if (axisAngle > Math.PI * 0.5) axisAngle -= Math.PI;
  if (axisAngle < -Math.PI * 0.5) axisAngle += Math.PI;
  return { angle: axisAngle, minSegLen: Number.isFinite(minSegLen) ? minSegLen : 14 };
}

function computeNearestStationDist(
  stations: Record<string, Station>,
  station: Station
): number {
  const isoMap = getStationIsoPointMap(stations);
  const sp = isoMap.get(station.id) ?? geoToIso(station.lat, station.lng);
  let minDSq = Infinity;
  for (const [otherId, op] of isoMap.entries()) {
    if (otherId === station.id) continue;
    const dx = op.x - sp.x;
    const dy = op.y - sp.y;
    const dSq = dx * dx + dy * dy;
    if (dSq < minDSq) minDSq = dSq;
  }
  return Number.isFinite(minDSq) ? Math.sqrt(minDSq) : 20;
}

/**
 * Resolves how many distinct passenger parallel tracks a station renders based on class & logical platformCount.
 */
export function resolveVisualTrackCount(
  station: Pick<Station, 'id' | 'stationClass' | 'platformCount'>,
  doubleTrack: boolean
): number {
  const logical = getStationPlatformCount(station);
  const cfg = resolveStationLayoutConfig(station, doubleTrack, logical);
  return cfg.tracks.filter((t) => t.role === 'mainline' || t.role === 'passing_loop').length;
}

/**
 * Computes the exact deterministic trim distance along an open-line segment polyline from a station center:
 * trims right at `outerThroatHalfLen` (ZERO extra connector gap/jog!) so open-line rails connect
 * directly into the station's straight mainline ends!
 */
export function computeStationSegmentTrimDistance(
  polyTotalLen: number,
  outerThroatHalfLen: number,
  _angleDiffRad = 0
): number {
  return Math.min(outerThroatHalfLen, polyTotalLen * 0.44);
}

function sampleRawAtArc(
  raw: ReadonlyArray<{ x: number; y: number; angle: number; nx: number; ny: number }>,
  cum: ReadonlyArray<number>,
  dist: number
): { x: number; y: number; tx: number; ty: number } {
  const last = raw.length - 1;
  const total = cum[last] ?? 0;
  const d = Math.max(0, Math.min(total, dist));
  let idx = 0;
  while (idx < last - 1 && cum[idx + 1] < d) idx++;
  const a = raw[idx];
  const b = raw[Math.min(last, idx + 1)];
  const span = Math.max(1e-5, (cum[idx + 1] ?? total) - (cum[idx] ?? 0));
  const t = Math.max(0, Math.min(1, (d - (cum[idx] ?? 0)) / span));
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const tx = len > 1e-5 ? dx / len : Math.cos(a.angle);
  const ty = len > 1e-5 ? dy / len : Math.sin(a.angle);
  return {
    x: a.x + dx * t,
    y: a.y + dy * t,
    tx,
    ty,
  };
}

function appendAlignedPoint(
  out: Array<{ x: number; y: number; angle: number; nx: number; ny: number }>,
  x: number,
  y: number,
  tx: number,
  ty: number,
  force = false
) {
  const prev = out[out.length - 1];
  if (!force && prev && Math.hypot(x - prev.x, y - prev.y) < 1e-4) return;
  const len = Math.hypot(tx, ty);
  const ux = len > 1e-5 ? tx / len : 1;
  const uy = len > 1e-5 ? ty / len : 0;
  out.push({
    x,
    y,
    angle: Math.atan2(uy, ux),
    nx: -uy,
    ny: ux,
  });
}

function appendStraightTail(
  out: Array<{ x: number; y: number; angle: number; nx: number; ny: number }>,
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  tx: number,
  ty: number,
  stepWorldPx: number,
  forceStart = false,
  forceEnd = false
) {
  const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  const steps = Math.max(1, Math.min(24, Math.ceil(dist / Math.max(0.18, stepWorldPx))));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    appendAlignedPoint(
      out,
      p0.x + (p1.x - p0.x) * u,
      p0.y + (p1.y - p0.y) * u,
      tx,
      ty,
      (forceStart && i === 0) || (forceEnd && i === steps)
    );
  }
}

function appendCubicC1Curve(
  out: Array<{ x: number; y: number; angle: number; nx: number; ny: number }>,
  p0: { x: number; y: number },
  t0: { x: number; y: number },
  p1: { x: number; y: number },
  t1: { x: number; y: number },
  stepWorldPx: number
) {
  const chord = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  if (chord < 1e-4) {
    appendAlignedPoint(out, p1.x, p1.y, t1.x, t1.y);
    return;
  }
  const h = chord * 0.36;
  const c1x = p0.x + t0.x * h;
  const c1y = p0.y + t0.y * h;
  const c2x = p1.x - t1.x * h;
  const c2y = p1.y - t1.y * h;
  const steps = Math.max(4, Math.min(40, Math.ceil((chord * 1.15) / Math.max(0.16, stepWorldPx))));

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const om = 1 - u;
    const om2 = om * om;
    const u2 = u * u;
    const x = om2 * om * p0.x + 3 * om2 * u * c1x + 3 * om * u2 * c2x + u2 * u * p1.x;
    const y = om2 * om * p0.y + 3 * om2 * u * c1y + 3 * om * u2 * c2y + u2 * u * p1.y;

    let dx: number;
    let dy: number;
    if (i === 0) {
      dx = t0.x;
      dy = t0.y;
    } else if (i === steps) {
      dx = t1.x;
      dy = t1.y;
    } else {
      dx = 3 * om2 * (c1x - p0.x) + 6 * om * u * (c2x - c1x) + 3 * u2 * (p1.x - c2x);
      dy = 3 * om2 * (c1y - p0.y) + 6 * om * u * (c2y - c1y) + 3 * u2 * (p1.y - c2y);
      if (Math.hypot(dx, dy) < 1e-5) {
        dx = p1.x - p0.x;
        dy = p1.y - p0.y;
      }
    }
    appendAlignedPoint(out, x, y, dx, dy);
  }
}

/**
 * Extracts open-line track centerline samples between `fromId` and `toId` trimmed right to each station's
 * `outerThroatHalfLen`, extending a crisp STRAIGHT tangent tail collinear with each station's main axis
 * as a connector before curving smoothly (C1 cubic Hermite) into the open-line corridor!
 */
export function buildAlignedOpenTrackPoints(
  state: Pick<GameState, 'stations' | 'segments'>,
  seg: TrackSegment,
  stepWorldPx = 0.35
): Array<{ x: number; y: number; angle: number; nx: number; ny: number }> {
  const poly = getSegmentPolyline(state, seg);
  if (poly.points.length < 2 || poly.totalLen <= 0.05) return [];

  const fromLayout = getCachedStationEmplasemen(state, seg.fromId);
  const toLayout = getCachedStationEmplasemen(state, seg.toId);
  const { trimStart, trimEnd } = getSegmentThroatTrimBounds(state, seg);
  const openLen = poly.totalLen - trimStart - trimEnd;
  if (openLen <= 0.05) return [];

  const raw = extractPolylineSubRange(
    poly,
    trimStart / Math.max(0.001, poly.totalLen),
    (poly.totalLen - trimEnd) / Math.max(0.001, poly.totalLen),
    false,
    0,
    stepWorldPx
  );
  if (raw.length < 2) return [];

  // Cumulative arc length along the trimmed open-line span
  const cum: number[] = [0];
  let total = 0;
  for (let i = 1; i < raw.length; i++) {
    total += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
    cum.push(total);
  }
  if (total <= 0.01) return raw;

  const first = raw[0];
  const last = raw[raw.length - 1];

  // Exact station throat anchor point & outward straight axis tangent at start (`fromLayout`)
  let qStart = { x: first.x, y: first.y };
  let tStart = { x: Math.cos(first.angle), y: Math.sin(first.angle) };
  if (fromLayout) {
    const fromEndSign: 1 | -1 =
      (first.x - fromLayout.center.x) * fromLayout.cosA +
        (first.y - fromLayout.center.y) * fromLayout.sinA >=
      0
        ? 1
        : -1;
    const fromFork =
      !seg.isDoubleTrack && fromLayout.isDoubleTrack
        ? Math.min(0.32, fromLayout.outerThroatHalfLen * 0.24)
        : 0;
    qStart = emplasemenLocalToWorld(
      fromLayout,
      fromEndSign * (fromLayout.outerThroatHalfLen + fromFork),
      0
    );
    tStart = { x: fromEndSign * fromLayout.cosA, y: fromEndSign * fromLayout.sinA };
  }

  // Exact station throat anchor point & inward straight axis tangent at end (`toLayout`)
  let qEnd = { x: last.x, y: last.y };
  let tEnd = { x: Math.cos(last.angle), y: Math.sin(last.angle) };
  if (toLayout) {
    const toEndSign: 1 | -1 =
      (last.x - toLayout.center.x) * toLayout.cosA +
        (last.y - toLayout.center.y) * toLayout.sinA >=
      0
        ? 1
        : -1;
    const toFork =
      !seg.isDoubleTrack && toLayout.isDoubleTrack
        ? Math.min(0.32, toLayout.outerThroatHalfLen * 0.24)
        : 0;
    qEnd = emplasemenLocalToWorld(
      toLayout,
      toEndSign * (toLayout.outerThroatHalfLen + toFork),
      0
    );
    // Travelling INTO `toEndSign` means moving along `-toEndSign * axis`
    tEnd = { x: -toEndSign * toLayout.cosA, y: -toEndSign * toLayout.sinA };
  }

  const desiredStartTail = fromLayout ? Math.max(0.42, fromLayout.outerThroatHalfLen * 0.65) : 0;
  const desiredEndTail = toLayout ? Math.max(0.42, toLayout.outerThroatHalfLen * 0.65) : 0;
  const startBlend = fromLayout
    ? Math.min(total * 0.46, Math.max(desiredStartTail + 1.6, fromLayout.outerThroatHalfLen * 2.5))
    : 0;
  const endBlend = toLayout
    ? Math.min(total * 0.46, Math.max(desiredEndTail + 1.6, toLayout.outerThroatHalfLen * 2.5))
    : 0;

  const out: Array<{ x: number; y: number; angle: number; nx: number; ny: number }> = [];

  if (startBlend + endBlend < total - 0.15) {
    // Long inter-station segment: straight start tail -> C1 curve -> middle spline -> C1 curve -> straight end tail
    const joinStart = sampleRawAtArc(raw, cum, startBlend);
    const joinEnd = sampleRawAtArc(raw, cum, total - endBlend);

    const projStart = (joinStart.x - qStart.x) * tStart.x + (joinStart.y - qStart.y) * tStart.y;
    const startTail = fromLayout
      ? Math.max(0.06, Math.min(desiredStartTail, total * 0.22, Math.max(0.06, projStart * 0.45)))
      : 0;
    const pStartTail = {
      x: qStart.x + tStart.x * startTail,
      y: qStart.y + tStart.y * startTail,
    };

    const projEnd = (qEnd.x - joinEnd.x) * tEnd.x + (qEnd.y - joinEnd.y) * tEnd.y;
    const endTail = toLayout
      ? Math.max(0.06, Math.min(desiredEndTail, total * 0.22, Math.max(0.06, projEnd * 0.45)))
      : 0;
    const pEndTail = {
      x: qEnd.x - tEnd.x * endTail,
      y: qEnd.y - tEnd.y * endTail,
    };

    if (fromLayout) {
      appendStraightTail(out, qStart, pStartTail, tStart.x, tStart.y, stepWorldPx, true, false);
      appendCubicC1Curve(
        out,
        pStartTail,
        tStart,
        { x: joinStart.x, y: joinStart.y },
        { x: joinStart.tx, y: joinStart.ty },
        stepWorldPx
      );
    } else {
      appendAlignedPoint(out, qStart.x, qStart.y, tStart.x, tStart.y, true);
    }

    for (let i = 1; i < raw.length - 1; i++) {
      if (cum[i] > startBlend + 0.01 && cum[i] < total - endBlend - 0.01) {
        const p = raw[i];
        appendAlignedPoint(out, p.x, p.y, Math.cos(p.angle), Math.sin(p.angle));
      }
    }

    if (toLayout) {
      appendCubicC1Curve(
        out,
        { x: joinEnd.x, y: joinEnd.y },
        { x: joinEnd.tx, y: joinEnd.ty },
        pEndTail,
        tEnd,
        stepWorldPx
      );
      appendStraightTail(out, pEndTail, qEnd, tEnd.x, tEnd.y, stepWorldPx, false, true);
    } else {
      appendAlignedPoint(out, qEnd.x, qEnd.y, tEnd.x, tEnd.y, true);
    }
  } else {
    // Compact inter-station segment: straight start tail -> single C1 curve -> straight end tail
    const directDist = Math.hypot(qEnd.x - qStart.x, qEnd.y - qStart.y);
    const projStart = (qEnd.x - qStart.x) * tStart.x + (qEnd.y - qStart.y) * tStart.y;
    const projEnd = (qEnd.x - qStart.x) * tEnd.x + (qEnd.y - qStart.y) * tEnd.y;
    const startTail = fromLayout
      ? Math.max(0.04, Math.min(desiredStartTail, directDist * 0.24, Math.max(0.04, projStart * 0.32)))
      : 0;
    const endTail = toLayout
      ? Math.max(0.04, Math.min(desiredEndTail, directDist * 0.24, Math.max(0.04, projEnd * 0.32)))
      : 0;
    const pStartTail = {
      x: qStart.x + tStart.x * startTail,
      y: qStart.y + tStart.y * startTail,
    };
    const pEndTail = {
      x: qEnd.x - tEnd.x * endTail,
      y: qEnd.y - tEnd.y * endTail,
    };

    if (fromLayout) {
      appendStraightTail(out, qStart, pStartTail, tStart.x, tStart.y, stepWorldPx, true, false);
    } else {
      appendAlignedPoint(out, qStart.x, qStart.y, tStart.x, tStart.y, true);
    }
    appendCubicC1Curve(out, pStartTail, tStart, pEndTail, tEnd, stepWorldPx);
    if (toLayout) {
      appendStraightTail(out, pEndTail, qEnd, tEnd.x, tEnd.y, stepWorldPx, false, true);
    } else {
      appendAlignedPoint(out, qEnd.x, qEnd.y, tEnd.x, tEnd.y, true);
    }
  }

  // Guarantee exact start & end anchor positions & normals
  if (out.length >= 2) {
    out[0] = {
      x: qStart.x,
      y: qStart.y,
      angle: Math.atan2(tStart.y, tStart.x),
      nx: -tStart.y,
      ny: tStart.x,
    };
    out[out.length - 1] = {
      x: qEnd.x,
      y: qEnd.y,
      angle: Math.atan2(tEnd.y, tEnd.x),
      nx: -tEnd.y,
      ny: tEnd.x,
    };
  }
  return out;
}

/**
 * Computes both start & end trim distances for a segment when the 85%+ emplasemen overlay is active.
 */
export function getSegmentThroatTrimBounds(
  state: Pick<GameState, 'stations' | 'segments'>,
  seg: TrackSegment
): { trimStart: number; trimEnd: number } {
  const poly = getSegmentPolyline(state, seg);
  const fromLayout = getCachedStationEmplasemen(state, seg.fromId);
  const toLayout = getCachedStationEmplasemen(state, seg.toId);

  const calcEndTrim = (layout: StationEmplasemenLayout | null, reversed: boolean): number => {
    if (!layout) return 0;
    const probe = samplePolylineWithNormal(poly, Math.min(poly.totalLen * 0.22, 2.0), reversed);
    const absDot = Math.min(1, Math.abs(Math.cos(probe.angle) * layout.cosA + Math.sin(probe.angle) * layout.sinA));
    return computeStationSegmentTrimDistance(poly.totalLen, layout.outerThroatHalfLen, Math.acos(absDot));
  };

  return {
    trimStart: calcEndTrim(fromLayout, false),
    trimEnd: calcEndTrim(toLayout, true),
  };
}

/**
 * Builds the compact (1/3 scale), data-driven, non-overlapping PPKA Station Emplasemen geometry.
 * - Uses `resolveStationLayoutConfig` separating mainlines, platforms (island vs outer side),
 *   small-station bilateral / >2 one-side loops, dead-end stubs, and Malang Kota Baru's integrated Depo!
 * - Double-track mainlines ALWAYS stay continuous & locked to exact ±DOUBLE_TRACK_LANE_OFFSET (±0.18).
 * - Single-track mainline ALWAYS stays continuous & locked to exact 0.0.
 * - Connects open-line petaks directly to throat entry/exit points via crisp straight line segments!
 */
export function buildStationEmplasemenLayout(
  state: Pick<GameState, 'stations' | 'segments'>,
  station: Station
): StationEmplasemenLayout {
  const center = geoToIso(station.lat, station.lng);
  const doubleTrack = isDoubleTrackStation(state, station.id);
  const { angle, minSegLen } = computeStationCorridorAngle(state, station);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const nearestDist = computeNearestStationDist(state.stations, station);
  const logicalPlatformCount = getStationPlatformCount(station);
  const cfg = resolveStationLayoutConfig(station, doubleTrack, logicalPlatformCount);

  // 1/3 compact emplasemen footprint leaving wide clear open rail between adjacent urban stations!
  const desiredOuterHalfLen =
    station.stationClass === 'besar'
      ? 2.35
      : station.stationClass === 'menengah'
        ? 1.65
        : 1.20;
  const maxSafeHalfLen = Math.min(nearestDist * 0.34, minSegLen * 0.36);
  const outerThroatHalfLen = Math.max(0.42, Math.min(desiredOuterHalfLen, maxSafeHalfLen));

  // Compute exact branch depth for every track along its `parentSlotIndex` ladder chain
  const specBySlot = (slot: number) =>
    cfg.tracks.find((s) => Math.abs(s.slotIndex - slot) < 0.001);
  const mainSpecs = cfg.tracks.filter((s) => s.role === 'mainline');
  const topMainSpec = mainSpecs[0] ?? cfg.tracks[0];
  const botMainSpec = mainSpecs[mainSpecs.length - 1] ?? cfg.tracks[cfg.tracks.length - 1];

  const depthByIdx = new Map<number, number>();
  const getParentSpecIndex = (idx: number): number => {
    const spec = cfg.tracks[idx];
    if (spec.role === 'mainline') return -1;
    const targetSlot =
      spec.parentSlotIndex !== undefined
        ? spec.parentSlotIndex
        : spec.slotIndex < 0
          ? topMainSpec.slotIndex
          : botMainSpec.slotIndex;
    const pIdx = cfg.tracks.findIndex((s) => Math.abs(s.slotIndex - targetSlot) < 0.001);
    return pIdx >= 0 && pIdx !== idx ? pIdx : -1;
  };
  const computeDepth = (idx: number, visited = new Set<number>()): number => {
    const cached = depthByIdx.get(idx);
    if (cached !== undefined) return cached;
    const spec = cfg.tracks[idx];
    if (spec.role === 'mainline') {
      depthByIdx.set(idx, 0);
      return 0;
    }
    if (visited.has(idx)) {
      depthByIdx.set(idx, 1);
      return 1;
    }
    visited.add(idx);
    const pIdx = getParentSpecIndex(idx);
    const d = pIdx >= 0 ? computeDepth(pIdx, visited) + 1 : 1;
    depthByIdx.set(idx, d);
    return d;
  };

  let maxLoopDepth = 1;
  for (let i = 0; i < cfg.tracks.length; i++) {
    const d = computeDepth(i);
    if (cfg.tracks[i].role === 'passing_loop' && d > maxLoopDepth) {
      maxLoopDepth = d;
    }
  }

  const innerThroatHalfLen = outerThroatHalfLen * (doubleTrack ? 0.88 : 0.94);
  const minLoopHalfLen =
    outerThroatHalfLen *
    (maxLoopDepth >= 4 ? 0.44 : maxLoopDepth === 3 ? 0.48 : maxLoopDepth === 2 ? 0.54 : 0.62);
  const loopStepAlong = (innerThroatHalfLen - minLoopHalfLen) / Math.max(1, maxLoopDepth);
  const platformHalfLen = minLoopHalfLen;

  // Compact 1/3 lateral gauge: mainlines strictly ±0.18 (double-track) or 0.0 (single-track)!
  const mainOff = DOUBLE_TRACK_LANE_OFFSET;
  const basePitch = mainOff * 2; // 0.36 world px
  const densityTighten = nearestDist < 2.2 ? Math.max(0.78, nearestDist / 2.2) : 1.0;
  const outerStep = Math.max(0.24, basePitch * densityTighten);
  const lanePitch = doubleTrack ? basePitch : outerStep;

  // Deterministic slotIndex -> local across coordinate mapping:
  // On double-track: ±0.5 ALWAYS maps to exact ±0.18; outer slots step smoothly by `outerStep`.
  const slotToAcross = (slot: number): number => {
    if (!doubleTrack) return slot * outerStep;
    if (Math.abs(slot) <= 0.5001) return slot * basePitch; // Exact ±0.18 at ±0.5!
    const sgn = slot >= 0 ? 1 : -1;
    return sgn * (mainOff + (Math.abs(slot) - 0.5) * outerStep);
  };

  // Compute exact straight half-length for every track in increasing depth order
  // so EVERY branching wesel connects vertex-to-vertex from parent end to child end!
  const halfLenByIdx = new Array<number>(cfg.tracks.length).fill(platformHalfLen);
  const sortedIndices = cfg.tracks.map((_, i) => i).sort((a, b) => (depthByIdx.get(a) ?? 0) - (depthByIdx.get(b) ?? 0));
  for (const idx of sortedIndices) {
    const spec = cfg.tracks[idx];
    const d = depthByIdx.get(idx) ?? 0;
    if (spec.role === 'mainline') {
      halfLenByIdx[idx] = platformHalfLen;
    } else if (spec.role === 'passing_loop') {
      halfLenByIdx[idx] = Math.max(minLoopHalfLen * 0.85, innerThroatHalfLen - d * loopStepAlong);
    } else {
      const pIdx = getParentSpecIndex(idx);
      const pSpec = pIdx >= 0 ? cfg.tracks[pIdx] : undefined;
      const parentAnchorAlong =
        !pSpec || pSpec.role === 'mainline' ? innerThroatHalfLen : halfLenByIdx[pIdx];
      const stubStep = Math.max(0.035, Math.min(loopStepAlong * 0.68, parentAnchorAlong * 0.22));
      const maxDesired = platformHalfLen * (spec.lengthFactor ?? 0.90);
      halfLenByIdx[idx] = Math.max(0.08, Math.min(parentAnchorAlong - stubStep, maxDesired));
    }
  }

  // Build track lanes directly from reusable `StationLayoutConfig`
  const lanes: EmplasemenTrackLane[] = cfg.tracks.map((spec, idx) => ({
    trackNo: spec.trackNo,
    roman: spec.label,
    role: spec.role,
    across: slotToAcross(spec.slotIndex),
    isMainline: spec.role === 'mainline',
    connectsAt: spec.connectsAt,
    platformHalfLen: halfLenByIdx[idx],
  }));

  const passengerLanes = lanes.filter((l) => l.role === 'mainline' || l.role === 'passing_loop');
  const visualTrackCount = passengerLanes.length;

  // Build passenger PERON slabs (ONLY for passenger tracks — NEVER for depot_siding!)
  // Clamp each PERON's halfLen strictly inside its adjacent tracks' straight zone (zero wesel clipping!)
  const platforms: EmplasemenPlatformSlab[] = cfg.platforms.map((p) => {
    const servedHalfLens = p.servesTracks
      .map((tn) => lanes.find((l) => l.trackNo === tn))
      .filter((l): l is EmplasemenTrackLane => Boolean(l))
      .map((l) => (l.isMainline ? innerThroatHalfLen : l.platformHalfLen));
    const platMax = servedHalfLens.length > 0 ? Math.min(...servedHalfLens) : platformHalfLen;
    return {
      id: p.id,
      kind: p.kind,
      acrossCenter: slotToAcross(p.slotCenter),
      width: Math.min(lanePitch, outerStep) * p.widthFactor,
      halfLen: Math.min(platMax, platformHalfLen) * 0.90,
      tracks: [...p.servesTracks],
    };
  });

  // Build straight readable wesels (turnouts, scissor crossovers, integrated depot ladder leads)
  // with exact vertex-to-vertex endpoints so ZERO track ends float disconnected!
  const wesels: EmplasemenWesel[] = [];
  const mainLanes = lanes.filter((l) => l.isMainline);
  const topMain = mainLanes[0] ?? lanes[0];
  const botMain = mainLanes[mainLanes.length - 1] ?? lanes[lanes.length - 1];

  const findLaneBySlot = (slot: number): EmplasemenTrackLane | undefined => {
    const spec = specBySlot(slot);
    if (spec) {
      const idx = cfg.tracks.indexOf(spec);
      if (idx >= 0) return lanes[idx];
    }
    const targetAcross = slotToAcross(slot);
    return lanes.find((l) => Math.abs(l.across - targetAcross) < 0.002);
  };

  for (const w of cfg.wesels) {
    const endSign = w.end === 'right' ? 1 : -1;
    const fromAcross = slotToAcross(w.fromSlot);
    const toAcross = slotToAcross(w.toSlot);

    if (w.kind === 'scissor_upper' || w.kind === 'scissor_lower') {
      const xInner = innerThroatHalfLen + (outerThroatHalfLen - innerThroatHalfLen) * 0.14;
      const xOuter = outerThroatHalfLen * 0.96;
      wesels.push({
        id: w.id,
        label: w.id,
        end: w.end,
        kind: w.kind,
        fromLocal: { along: endSign === -1 ? -xOuter : xInner, across: fromAcross },
        toLocal: { along: endSign === -1 ? -xInner : xOuter, across: toAcross },
      });
    } else {
      const parentLane = findLaneBySlot(w.fromSlot);
      const targetLane =
        findLaneBySlot(w.toSlot) ??
        lanes.find(
          (l) =>
            (w.targetTrackNo !== undefined && l.trackNo === w.targetTrackNo) ||
            (w.targetLabel !== undefined && l.roman === w.targetLabel)
        );
      const fromAlong =
        !parentLane || parentLane.isMainline ? innerThroatHalfLen : parentLane.platformHalfLen;
      const toAlong = targetLane ? targetLane.platformHalfLen : platformHalfLen;
      wesels.push({
        id: w.id,
        label: w.id,
        end: w.end,
        kind: w.kind,
        fromLocal: { along: endSign * fromAlong, across: parentLane ? parentLane.across : fromAcross },
        toLocal: { along: endSign * toAlong, across: targetLane ? targetLane.across : toAcross },
        targetTrackNo: w.targetTrackNo,
        targetLabel: w.targetLabel,
      });
    }
  }

  // Build 3-Aspect Starter Signals ONLY on passenger tracks + Home Signals on both approaches
  // + Blue Shunting Signal on integrated Depo entry (Malang Kota Baru!)
  const signals: EmplasemenSignalHead[] = [];
  const skAlong = platformHalfLen * 0.90;
  const sigOffset = Math.min(lanePitch, outerStep) * 0.26;

  for (const lane of passengerLanes) {
    if (lane.trackNo === undefined) continue;
    signals.push(
      {
        id: `SK-${lane.trackNo}R`,
        label: `SK-${lane.trackNo}R`,
        kind: 'starter',
        end: 'left',
        trackNo: lane.trackNo,
        local: { along: -skAlong, across: lane.across - sigOffset },
        facingSign: -1,
      },
      {
        id: `SK-${lane.trackNo}T`,
        label: `SK-${lane.trackNo}T`,
        kind: 'starter',
        end: 'right',
        trackNo: lane.trackNo,
        local: { along: skAlong, across: lane.across + sigOffset },
        facingSign: 1,
      }
    );
  }

  const smAlong = outerThroatHalfLen * 1.04;
  signals.push(
    {
      id: 'SM-R',
      label: 'SM-R',
      kind: 'home',
      end: 'left',
      local: { along: -smAlong, across: botMain.across + sigOffset * 1.3 },
      facingSign: 1,
    },
    {
      id: 'SM-T',
      label: 'SM-T',
      kind: 'home',
      end: 'right',
      local: { along: smAlong, across: topMain.across - sigOffset * 1.3 },
      facingSign: -1,
    }
  );

  if (cfg.integratedDepot) {
    const depEndSign = cfg.integratedDepot.connectEnd === 'right' ? 1 : -1;
    const firstDepoLane = lanes.find((l) => l.role === 'depot_siding');
    if (firstDepoLane) {
      signals.push({
        id: `SL-${station.code}`,
        label: `SL`,
        kind: 'shunt',
        end: cfg.integratedDepot.connectEnd,
        local: {
          along: depEndSign * (firstDepoLane.platformHalfLen * 1.04),
          across: firstDepoLane.across,
        },
        facingSign: depEndSign,
      });
    }
  }

  // Build DIRECT STRAIGHT throat connectors aligning every unlocked incident petak right into the station throat!
  // ZERO decorative curly curves!
  const localFrame = { center, cosA, sinA };
  const throatConnectors: EmplasemenThroatConnector[] = [];
  const incident = getIncidentSegmentsMap(state.segments).get(station.id) ?? [];
  let leftConnCount = 0;
  let rightConnCount = 0;

  for (const seg of incident) {
    if (!seg.unlocked) continue;
    const poly = getSegmentPolyline(state, seg);
    if (poly.totalLen < 0.15) continue;
    const reversed = seg.toId === station.id;

    const probe = samplePolylineWithNormal(poly, Math.min(poly.totalLen * 0.22, 2.0), reversed);
    const absDot = Math.min(1, Math.abs(Math.cos(probe.angle) * cosA + Math.sin(probe.angle) * sinA));
    const angleDiff = Math.acos(absDot);
    const isBranch = angleDiff > 0.24;

    const trimDist = computeStationSegmentTrimDistance(poly.totalLen, outerThroatHalfLen, angleDiff);
    const sTrim = samplePolylineWithNormal(poly, trimDist, reversed);
    const vx = sTrim.x - center.x;
    const vy = sTrim.y - center.y;
    const alongDot = vx * cosA + vy * sinA;

    let end: 'left' | 'right';
    if (Math.abs(alongDot) < 0.18 * Math.max(0.3, Math.hypot(vx, vy))) {
      end = leftConnCount <= rightConnCount ? 'left' : 'right';
    } else {
      end = alongDot >= 0 ? 'right' : 'left';
    }
    if (end === 'left') leftConnCount++;
    else rightConnCount++;

    const endSign = end === 'right' ? 1 : -1;
    const throatAlong = endSign * outerThroatHalfLen;

    const throatCenterPt = emplasemenLocalToWorld(
      localFrame,
      throatAlong,
      (topMain.across + botMain.across) * 0.5
    );
    const centerLine: StraightLine2D = {
      p0: throatCenterPt,
      p1: throatCenterPt,
    };

    const rails: StraightLine2D[] = [];
    if (seg.isDoubleTrack && doubleTrack) {
      // Open-line double-track rails already terminate directly on `qPlus` & `qMinus` via `buildAlignedOpenTrackPoints`
      // (ZERO bent/dogleg connector jog!)
      const qPlus = emplasemenLocalToWorld(
        localFrame,
        throatAlong,
        endSign === 1 ? botMain.across : topMain.across
      );
      const qMinus = emplasemenLocalToWorld(
        localFrame,
        throatAlong,
        endSign === 1 ? topMain.across : botMain.across
      );
      rails.push({ p0: qPlus, p1: qPlus }, { p0: qMinus, p1: qMinus });
    } else if (!seg.isDoubleTrack && doubleTrack && topMain !== botMain) {
      // Single-track branch meeting double-track station: clean straight Y-fork from throat center to BOTH mainlines!
      const qTop = emplasemenLocalToWorld(localFrame, throatAlong, topMain.across);
      const qBot = emplasemenLocalToWorld(localFrame, throatAlong, botMain.across);
      const pFork = emplasemenLocalToWorld(localFrame, throatAlong + endSign * Math.min(0.32, outerThroatHalfLen * 0.24), 0);
      rails.push({ p0: qTop, p1: pFork }, { p0: qBot, p1: pFork });
      centerLine.p1 = pFork;
    } else {
      const qMain = emplasemenLocalToWorld(localFrame, throatAlong, topMain.across);
      rails.push({ p0: qMain, p1: qMain });
    }

    throatConnectors.push({
      segId: seg.id,
      end,
      isDoubleTrack: seg.isDoubleTrack,
      isElectrified: Boolean(seg.isElectrified),
      isBranch,
      centerLine,
      rails,
    });
  }

  const maxAcross = Math.max(
    ...lanes.map((l) => Math.abs(l.across)),
    ...platforms.map((p) => Math.abs(p.acrossCenter) + p.width * 0.5)
  );

  return {
    stationId: station.id,
    code: station.code,
    name: station.name,
    stationClass: station.stationClass,
    variant: cfg.variant,
    verification: cfg.verification,
    integratedDepot: cfg.integratedDepot,
    center,
    angle,
    cosA,
    sinA,
    isDoubleTrack: doubleTrack,
    logicalPlatformCount,
    visualTrackCount,
    lanePitch,
    platformHalfLen,
    innerThroatHalfLen,
    outerThroatHalfLen,
    totalHalfWidth: maxAcross + Math.min(lanePitch, outerStep) * 0.36,
    lanes,
    platforms,
    wesels,
    signals,
    throatConnectors,
  };
}

/**
 * Selects which visible stations should render full emplasemen detail at 85%+ zoom without overlapping!
 * - Always prioritizes the currently selected station (`selectedStationId`), followed by major hubs,
 *   active-route stations, menengah, and kecil stations.
 * - Adjacent stations whose emplasemen footprint would overlap a higher-priority station are deferred cleanly
 *   until zoomed in further!
 */
export function selectVisibleEmplasemenStations(
  state: Pick<GameState, 'stations' | 'segments' | 'routes'>,
  viewBounds: { minX: number; maxX: number; minY: number; maxY: number },
  selectedStationId: string | null | undefined,
  activeRouteStationIds?: ReadonlySet<string>
): StationEmplasemenLayout[] {
  const candidates: Array<{ layout: StationEmplasemenLayout; priority: number }> = [];

  for (const st of Object.values(state.stations)) {
    if (!st.unlocked) continue;
    const layout = getCachedStationEmplasemen(state, st.id);
    if (!layout) continue;
    const rPad = layout.outerThroatHalfLen + 1.5;
    if (
      layout.center.x + rPad < viewBounds.minX ||
      layout.center.x - rPad > viewBounds.maxX ||
      layout.center.y + rPad < viewBounds.minY ||
      layout.center.y - rPad > viewBounds.maxY
    ) {
      continue;
    }
    let priority = 0;
    if (st.id === selectedStationId) priority += 2000;
    if (st.stationClass === 'besar') priority += 600;
    else if (st.isMajorHub) priority += 480;
    else if (st.stationClass === 'menengah') priority += 240;
    else priority += 100;
    if (activeRouteStationIds?.has(st.id)) priority += 300;
    candidates.push({ layout, priority });
  }

  candidates.sort((a, b) => b.priority - a.priority || a.layout.stationId.localeCompare(b.layout.stationId));

  const accepted: StationEmplasemenLayout[] = [];
  for (const { layout } of candidates) {
    if (layout.stationId === selectedStationId) {
      accepted.push(layout);
      continue;
    }
    let collides = false;
    for (const existing of accepted) {
      const dist = Math.hypot(
        layout.center.x - existing.center.x,
        layout.center.y - existing.center.y
      );
      // Directional separation check: compare actual projected extents along center-to-center line
      const minSep =
        Math.max(layout.outerThroatHalfLen, layout.totalHalfWidth) * 0.92 +
        Math.max(existing.outerThroatHalfLen, existing.totalHalfWidth) * 0.92;
      if (dist < minSep) {
        collides = true;
        break;
      }
    }
    if (!collides) {
      accepted.push(layout);
    }
  }

  return accepted;
}

/**
 * Builds a compact (1/3 scale) dedicated external Depo Stabling Yard layout for stations whose Depo
 * is at a separate yard coordinate.
 * Returns `null` for stations with an integrated in-complex Depo (e.g. Malang Kota Baru `ML`), whose Depo
 * sidings (`D1..D3`) live directly inside `StationEmplasemenLayout`!
 */
export function buildDepoYardLayout(
  state: Pick<GameState, 'stations' | 'segments'>,
  station: Station
): DepoYardLayout | null {
  if (!stationHasMapDepot(station)) return null;
  if (stationHasIntegratedDepot(station.id)) return null;

  const sp = geoToIso(station.lat, station.lng);
  const depGeo = getDepotGeoPosition(station);
  const center = geoToIso(depGeo.lat, depGeo.lng);
  const stLayout = getCachedStationEmplasemen(state, station.id);
  const corrAngle = stLayout ? stLayout.angle : computeStationCorridorAngle(state, station).angle;
  const cosA = Math.cos(corrAngle);
  const sinA = Math.sin(corrAngle);
  const distFromSt = Math.hypot(center.x - sp.x, center.y - sp.y);

  const sidingCount = station.stationClass === 'besar' ? 4 : 3;
  const lanePitch = 0.24; // 1/3 scale
  const sidingHalfLen = Math.min(1.05, Math.max(0.50, distFromSt * 0.20));
  const throatLen = sidingHalfLen * 0.50;
  const sidingAcross: number[] = [];
  for (let i = 0; i < sidingCount; i++) {
    sidingAcross.push((i - (sidingCount - 1) * 0.5) * lanePitch);
  }

  // Direct straight-segmented spur from host station outer throat -> elbow -> Depo entry throat!
  const dxToDepo = center.x - sp.x;
  const dyToDepo = center.y - sp.y;
  const stAlongSign: 1 | -1 = dxToDepo * cosA + dyToDepo * sinA >= 0 ? 1 : -1;
  const stAcrossSign: 1 | -1 = -dxToDepo * sinA + dyToDepo * cosA >= 0 ? 1 : -1;
  const stAttachAlong = stLayout ? stAlongSign * stLayout.outerThroatHalfLen : 0;
  const stAttachAcross = stLayout
    ? stAcrossSign >= 0
      ? stLayout.lanes[stLayout.lanes.length - 1]?.across ?? 0
      : stLayout.lanes[0]?.across ?? 0
    : 0;
  const stationThroatPt = stLayout
    ? emplasemenLocalToWorld(stLayout, stAttachAlong, stAttachAcross)
    : sp;

  const throatSide: -1 | 1 =
    (stationThroatPt.x - center.x) * cosA + (stationThroatPt.y - center.y) * sinA >= 0 ? 1 : -1;
  const depoFrame = { center, cosA, sinA };
  const depoThroatPt = emplasemenLocalToWorld(depoFrame, throatSide * (sidingHalfLen + throatLen), 0);

  // Crisp straight lead exiting along station axis then angling directly into Depo throat
  const leadOut = Math.min(0.85, Math.hypot(depoThroatPt.x - stationThroatPt.x, depoThroatPt.y - stationThroatPt.y) * 0.30);
  const elbowPt: IsoPoint = {
    x: stationThroatPt.x + stAlongSign * cosA * leadOut,
    y: stationThroatPt.y + stAlongSign * sinA * leadOut,
  };

  return {
    stationId: station.id,
    code: station.code,
    center,
    angle: corrAngle,
    cosA,
    sinA,
    throatSide,
    sidingCount,
    lanePitch,
    sidingHalfLen,
    throatLen,
    sidingAcross,
    leadPoints: [stationThroatPt, elbowPt, depoThroatPt],
  };
}

/**
 * Resolves the exact lateral offset (`across`) of a logical 1-based passenger platform track inside an emplasemen.
 * Explicitly excludes `depot_siding` and `dead_end` stubs so passenger trains NEVER land on Depo tracks!
 */
export function getLaneAcrossForPlatformTrack(
  layout: StationEmplasemenLayout,
  platformTrackNo: number | null | undefined
): number {
  const passengerLanes = layout.lanes.filter((l) => typeof l.trackNo === 'number');
  if (passengerLanes.length === 0) return 0;
  if (!platformTrackNo || platformTrackNo < 1) {
    return passengerLanes[0].across;
  }
  const exact = passengerLanes.find((l) => l.trackNo === platformTrackNo);
  if (exact) return exact.across;
  const idx = (platformTrackNo - 1) % passengerLanes.length;
  return passengerLanes[idx].across;
}

/**
 * Maps a station's emplasemen local lateral offset (`across`) into a signed offset relative to a train's travel tangent.
 */
export function mapEmplasemenAcrossToTravelNormal(
  layout: StationEmplasemenLayout,
  laneAcross: number,
  travelAngle: number
): number {
  const dot = Math.cos(travelAngle) * layout.cosA + Math.sin(travelAngle) * layout.sinA;
  return dot >= 0 ? laneAcross : -laneAcross;
}

const emplasemenCache = new Map<string, { sig: string; layout: StationEmplasemenLayout }>();
const depoCache = new Map<string, DepoYardLayout>();

export function getCachedStationEmplasemen(
  state: Pick<GameState, 'stations' | 'segments'>,
  stationId: string
): StationEmplasemenLayout | null {
  const st = state.stations[stationId];
  if (!st) return null;
  const dbl = isDoubleTrackStation(state, stationId) ? 1 : 0;
  const pCount = getStationPlatformCount(st);
  const inc = getIncidentSegmentsMap(state.segments).get(stationId) ?? [];
  let incSig = 0;
  for (let i = 0; i < inc.length; i++) {
    const s = inc[i];
    incSig = (incSig * 13 + (s.unlocked ? 1 : 0) + (s.isDoubleTrack ? 2 : 0) + (s.isElectrified ? 4 : 0)) | 0;
  }
  const sig = `${dbl}_${pCount}_${st.unlocked ? 1 : 0}_${inc.length}_${incSig}`;
  const hit = emplasemenCache.get(stationId);
  if (hit && hit.sig === sig) return hit.layout;
  const built = buildStationEmplasemenLayout(state, st);
  emplasemenCache.set(stationId, { sig, layout: built });
  return built;
}

export function getCachedDepoYardLayout(
  state: Pick<GameState, 'stations' | 'segments'>,
  stationId: string
): DepoYardLayout | null {
  const st = state.stations[stationId];
  if (!st) return null;
  if (stationHasIntegratedDepot(stationId)) return null;
  const stEmp = getCachedStationEmplasemen(state, stationId);
  const key = `${stationId}_${stEmp ? stEmp.outerThroatHalfLen.toFixed(2) : '0'}_${stEmp?.visualTrackCount ?? 0}`;
  const hit = depoCache.get(key);
  if (hit) return hit;
  const built = buildDepoYardLayout(state, st);
  if (built) depoCache.set(key, built);
  return built;
}

export interface StitchedRouteSegment {
  segId: string;
  fromStId: string;
  toStId: string;
  poly: ReturnType<typeof getSegmentPolyline>;
  reversed: boolean;
  isDoubleTrack: boolean;
  startArc: number;
  endArc: number;
}

export function buildOrderedRouteArc(
  game: Pick<GameState, 'stations' | 'segments'>,
  route: NonNullable<GameState['routes'][string]>,
  direction: 1 | -1
): { items: StitchedRouteSegment[]; totalLen: number } {
  const items: StitchedRouteSegment[] = [];
  let acc = 0;
  const n = route.segmentIds.length;
  for (let step = 0; step < n; step++) {
    const segIdx = direction === 1 ? step : n - 1 - step;
    const segId = route.segmentIds[segIdx];
    const seg = game.segments[segId];
    if (!seg) continue;
    const fromStId = direction === 1 ? route.stationIds[segIdx] : route.stationIds[segIdx + 1];
    const toStId = direction === 1 ? route.stationIds[segIdx + 1] : route.stationIds[segIdx];
    const poly = getSegmentPolyline(game, seg);
    const reversed = isSegmentReversed(seg, fromStId);
    items.push({
      segId,
      fromStId,
      toStId,
      poly,
      reversed,
      isDoubleTrack: seg.isDoubleTrack,
      startArc: acc,
      endArc: acc + poly.totalLen,
    });
    acc += poly.totalLen;
  }
  return { items, totalLen: acc };
}

/**
 * Samples ANY unit (locomotive or carriage `i` at `offsetBehindWorld`) along the full route WITH:
 * - In-complex Depo stabling for stations like Malang Kota Baru (`depot_siding` lanes inside the station complex!)
 * - Dedicated external Depo stabling for all other depot cities
 * - Centered, strictly platform-fitting placement when stopped at a passenger platform (ZERO overhang!)
 * - Dead-straight pass-through with zero wesel deflection for LS trains on their aligned mainline!
 * - Smooth carriage-by-carriage turnout transitions when entering/leaving diverging side platforms!
 */
export function sampleTrainUnitWithTrackSwitch(
  game: GameState,
  train: Trainset,
  offsetBehindWorld = 0,
  overrideProgress?: number,
  totalConsistWorldLen = 0,
  depoSlotIndex = 0
): { x: number; y: number; angle: number; fitScale: number; lateralShift: number } {
  // 1. Stabled in Depo: use integrated in-complex Depo sidings first (e.g. Malang Kota Baru), else external Depo yard!
  if (train.status !== 'running' && train.stablingLocation === 'depot') {
    const stLayout = getCachedStationEmplasemen(game, train.lastStationId);
    const integratedSidings = stLayout?.lanes.filter((l) => l.role === 'depot_siding') ?? [];
    if (stLayout && integratedSidings.length > 0) {
      const siding = integratedSidings[Math.abs(depoSlotIndex) % integratedSidings.length];
      const maxSidingLen = Math.max(0.35, siding.platformHalfLen * 1.72);
      const fitScale =
        totalConsistWorldLen > maxSidingLen && totalConsistWorldLen > 0
          ? maxSidingLen / totalConsistWorldLen
          : 1;
      const headAlong = (totalConsistWorldLen * fitScale) * 0.5;
      const unitAlong = headAlong - offsetBehindWorld * fitScale;
      const wp = emplasemenLocalToWorld(stLayout, unitAlong, siding.across);
      return { x: wp.x, y: wp.y, angle: stLayout.angle, fitScale, lateralShift: siding.across };
    }

    const depo = getCachedDepoYardLayout(game, train.lastStationId);
    if (depo) {
      const sidingIdx = Math.abs(depoSlotIndex) % depo.sidingAcross.length;
      const across = depo.sidingAcross[sidingIdx];
      const maxSidingLen = Math.max(0.35, depo.sidingHalfLen * 1.76);
      const fitScale =
        totalConsistWorldLen > maxSidingLen && totalConsistWorldLen > 0
          ? maxSidingLen / totalConsistWorldLen
          : 1;
      const headAlong = Math.min(depo.sidingHalfLen * 0.85, (totalConsistWorldLen * fitScale) * 0.5);
      const unitAlong = headAlong - offsetBehindWorld * fitScale;
      const wp = emplasemenLocalToWorld(depo, unitAlong, across);
      return { x: wp.x, y: wp.y, angle: depo.angle, fitScale, lateralShift: across };
    }
  }

  const route = train.routeId ? game.routes[train.routeId] : null;
  if (!route || route.segmentIds.length === 0) {
    const st = game.stations[train.lastStationId] ?? Object.values(game.stations)[0];
    const p = geoToIso(st.lat, st.lng);
    return { x: p.x, y: p.y, angle: 0, fitScale: 1, lateralShift: 0 };
  }

  const arc = buildOrderedRouteArc(game, route, train.direction);
  if (arc.items.length === 0 || arc.totalLen <= 0.001) {
    const st = game.stations[train.lastStationId] ?? Object.values(game.stations)[0];
    const p = geoToIso(st.lat, st.lng);
    return { x: p.x, y: p.y, angle: 0, fitScale: 1, lateralShift: 0 };
  }

  const n = route.segmentIds.length;
  const stepIdx =
    train.direction === 1
      ? Math.max(0, Math.min(n - 1, train.currentSegmentIndex))
      : Math.max(0, Math.min(n - 1, n - 1 - train.currentSegmentIndex));
  const activeItem = arc.items[Math.min(stepIdx, arc.items.length - 1)];

  const rawProg =
    overrideProgress !== undefined
      ? overrideProgress
      : train.status === 'waiting_signal' && typeof train.signalStopProgress === 'number'
        ? train.signalStopProgress
        : train.segmentProgress;
  const prog = Math.max(0, Math.min(1, rawProg));
  const rawHeadArc = activeItem.startArc + prog * (activeItem.endArc - activeItem.startArc);

  let minPetakLen = arc.totalLen;
  for (const it of arc.items) {
    const segLen = it.endArc - it.startArc;
    if (segLen > 0.1 && segLen < minPetakLen) minPetakLen = segLen;
  }
  const maxAllowedLen = Math.min(arc.totalLen * 0.94, Math.max(1.8, minPetakLen * 0.80));
  const fitScale =
    totalConsistWorldLen > 0 && totalConsistWorldLen > maxAllowedLen
      ? maxAllowedLen / totalConsistWorldLen
      : 1;
  const effectiveConsistLen = totalConsistWorldLen * fitScale;

  // Stopped at a passenger platform: place dead-straight centered strictly inside the PERON (ZERO overhang!)
  const isStoppedAtPlatform =
    train.status !== 'running' &&
    !(train.status === 'waiting_signal' && typeof train.signalStopProgress === 'number' && train.signalStopProgress > 0.02);

  if (isStoppedAtPlatform) {
    const stLayout = getCachedStationEmplasemen(game, train.lastStationId);
    if (stLayout) {
      const targetAcross = getLaneAcrossForPlatformTrack(
        stLayout,
        train.assignedPlatformTrack ?? 1
      );
      const refSample =
        train.lastStationId === activeItem.fromStId
          ? samplePolylineWithNormal(activeItem.poly, 0, activeItem.reversed)
          : samplePolylineWithNormal(activeItem.poly, activeItem.poly.totalLen, activeItem.reversed);
      const faceDot = Math.cos(refSample.angle) * stLayout.cosA + Math.sin(refSample.angle) * stLayout.sinA;
      const faceSign: 1 | -1 = faceDot >= 0 ? 1 : -1;

      const maxPlatConsistLen = Math.max(0.32, stLayout.platformHalfLen * 1.76);
      const platFitScale =
        totalConsistWorldLen > 0 && totalConsistWorldLen > maxPlatConsistLen
          ? maxPlatConsistLen / totalConsistWorldLen
          : fitScale;
      const effectivePlatLen = totalConsistWorldLen * platFitScale;
      const headAlong = faceSign * (effectivePlatLen * 0.5);
      const unitAlong = headAlong - faceSign * (offsetBehindWorld * platFitScale);
      const wp = emplasemenLocalToWorld(stLayout, unitAlong, targetAcross);
      return {
        x: wp.x,
        y: wp.y,
        angle: faceSign >= 0 ? stLayout.angle : stLayout.angle + Math.PI,
        fitScale: platFitScale,
        lateralShift: targetAcross,
      };
    }
  }

  const minHeadArc = Math.min(arc.totalLen, effectiveConsistLen);
  const clampedHeadArc = Math.max(minHeadArc, Math.min(arc.totalLen, rawHeadArc));
  const sampleDist = Math.max(0, Math.min(arc.totalLen, clampedHeadArc - offsetBehindWorld * fitScale));

  let segItem = arc.items[arc.items.length - 1];
  for (let i = 0; i < arc.items.length; i++) {
    if (sampleDist <= arc.items[i].endArc || i === arc.items.length - 1) {
      segItem = arc.items[i];
      break;
    }
  }

  const localS = Math.max(0, Math.min(segItem.poly.totalLen, sampleDist - segItem.startArc));
  const basePt = samplePolylineWithNormal(segItem.poly, localS, segItem.reversed);
  const mainlineOffset = segItem.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0;

  let lateralShift = mainlineOffset;
  let dLateralDS = 0;

  const fromLayout = getCachedStationEmplasemen(game, segItem.fromStId);
  const toLayout = getCachedStationEmplasemen(game, segItem.toStId);

  // A. Departing throat transition
  const depTrack =
    segItem.segId === activeItem.segId
      ? train.departingPlatformTrack ?? train.assignedPlatformTrack
      : null;
  if (fromLayout && depTrack && localS < fromLayout.outerThroatHalfLen) {
    const targetAcross = getLaneAcrossForPlatformTrack(fromLayout, depTrack);
    const platShift = mapEmplasemenAcrossToTravelNormal(fromLayout, targetAcross, basePt.angle);
    if (Math.abs(mainlineOffset - platShift) < 0.015) {
      lateralShift = mainlineOffset;
      dLateralDS = 0;
    } else if (localS <= fromLayout.platformHalfLen) {
      lateralShift = platShift;
    } else {
      const transSpan = Math.max(0.10, fromLayout.outerThroatHalfLen - fromLayout.platformHalfLen);
      const u = (localS - fromLayout.platformHalfLen) / transSpan;
      const ease = sampleSmoothTurnoutEase(u);
      lateralShift = platShift + (mainlineOffset - platShift) * ease.value;
      dLateralDS = ((mainlineOffset - platShift) * ease.deriv) / transSpan;
    }
  }

  // B. Approaching throat transition
  const distToEnd = segItem.poly.totalLen - localS;
  const appTrack =
    segItem.segId === activeItem.segId ? train.approachingPlatformTrack : null;
  if (toLayout && appTrack && distToEnd < toLayout.outerThroatHalfLen) {
    const targetAcross = getLaneAcrossForPlatformTrack(toLayout, appTrack);
    const platShift = mapEmplasemenAcrossToTravelNormal(toLayout, targetAcross, basePt.angle);
    if (Math.abs(platShift - mainlineOffset) < 0.015) {
      lateralShift = mainlineOffset;
      dLateralDS = 0;
    } else if (distToEnd <= toLayout.platformHalfLen) {
      lateralShift = platShift;
      dLateralDS = 0;
    } else {
      const transSpan = Math.max(0.10, toLayout.outerThroatHalfLen - toLayout.platformHalfLen);
      const u = 1 - (distToEnd - toLayout.platformHalfLen) / transSpan;
      const ease = sampleSmoothTurnoutEase(u);
      lateralShift = mainlineOffset + (platShift - mainlineOffset) * ease.value;
      dLateralDS = ((platShift - mainlineOffset) * ease.deriv) / transSpan;
    }
  }

  const turnoutYaw = Math.atan(Math.max(-0.55, Math.min(0.55, dLateralDS)));
  return {
    x: basePt.x + basePt.nx * lateralShift,
    y: basePt.y + basePt.ny * lateralShift,
    angle: basePt.angle + turnoutYaw,
    fitScale,
    lateralShift,
  };
}

/**
 * Helper color map for 3-aspect Indonesian PPKA signaling (Semboyan 5 / 6 / 7)
 */
export function getSignalAspectColor(aspect: SignalAspect): number {
  if (aspect === 'red') return 0xef4444;
  if (aspect === 'yellow') return 0xf59e0b;
  return 0x22c55e;
}
