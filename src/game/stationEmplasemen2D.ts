import {
  getDepotGeoPosition,
  getStationMainlineMapping,
  getStationPlatformCount,
  isDoubleTrackStation,
  stationHasMapDepot,
} from '../sim/engine';
import type { GameState, SignalAspect, Station, TrackSegment, Trainset } from '../sim/types';
import { geoToIso, type IsoPoint } from './isoProjection';
import {
  getSegmentPolyline,
  isSegmentReversed,
  samplePolylineWithNormal,
  sampleSmoothTurnoutEase,
} from './trackSpline';

/** Right-hand running lateral offset for Double Track parallel lanes (world px) */
export const DOUBLE_TRACK_LANE_OFFSET = 0.55;

/** Maximum camera zoom scale on the isometric Java map (deep station-emplasemen zoom!) */
export const MAP_MAX_ZOOM = 96.0;

/**
 * Load-optimization zoom gates: detailed station emplasemen tracks, PERON slabs, wesels,
 * throat branch curves, sleepers, and Depo stabling fans ONLY render near/at maximum zoom!
 */
export const EMPLASEMEN_DETAIL_MIN_ZOOM = 36.0;
export const EMPLASEMEN_FULL_DETAIL_ZOOM = 44.0;
export const EMPLASEMEN_SWITCH_BOX_ZOOM = 54.0;

export interface CubicBezierCurve2D {
  p0: IsoPoint;
  c1: IsoPoint;
  c2: IsoPoint;
  p3: IsoPoint;
}

export interface EmplasemenThroatConnector {
  segId: string;
  end: 'left' | 'right';
  isDoubleTrack: boolean;
  isElectrified: boolean;
  isBranch: boolean;
  /** Centerline Bezier curve from station throat -> exact trimmed segment endpoint */
  centerCurve: CubicBezierCurve2D;
  /** Individual rail Bezier curves aligned cleanly to station mainlines (±0.55 or 0) */
  rails: CubicBezierCurve2D[];
}

export interface EmplasemenTrackLane {
  /** 1-based platform track number (Jalur I = 1, II = 2, ...) */
  trackNo: number;
  roman: string;
  /** Signed lateral offset across station local frame (world px) */
  across: number;
  /** Whether this lane is a straight-through mainline (II/III on double-track, I on single-track) */
  isMainline: boolean;
  /** Half-length of the straight platform section of this track (world px) */
  platformHalfLen: number;
}

export interface EmplasemenPlatformSlab {
  id: string;
  /** Center lateral coordinate across the station frame (world px) */
  acrossCenter: number;
  /** Thickness perpendicular to tracks (world px) */
  width: number;
  /** Half-length along the station axis (world px) */
  halfLen: number;
  /** Track numbers served on top/bottom edges of this platform */
  tracks: number[];
}

export interface EmplasemenWesel {
  id: string;
  label: string;
  /** Side of station emplasemen ('left' = -along, 'right' = +along) */
  end: 'left' | 'right';
  kind: 'turnout' | 'scissor_upper' | 'scissor_lower';
  /** Local (along, across) endpoints of the diverging switch leg */
  fromLocal: { along: number; across: number };
  toLocal: { along: number; across: number };
  /** Target platform track served (for diverging turnouts) */
  targetTrackNo?: number;
}

export interface EmplasemenSignalHead {
  id: string;
  label: string;
  kind: 'starter' | 'home';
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
  center: IsoPoint;
  /** Corridor orientation angle in world radians (axis +along) */
  angle: number;
  cosA: number;
  sinA: number;
  isDoubleTrack: boolean;
  /** Logical platform count from simulation */
  logicalPlatformCount: number;
  /** Rendered distinct parallel track lanes (2 for kecil, 3-4 menengah, 4-6 besar) */
  visualTrackCount: number;
  /** Center-to-center spacing between adjacent parallel tracks (world px) */
  lanePitch: number;
  /** Half-length of the straight platform zone (world px) */
  platformHalfLen: number;
  /** Half-length from station center to turnout frog / throat junction (world px) */
  innerThroatHalfLen: number;
  /** Half-length from station center to outer scissor crossover / Home Signal (world px) */
  outerThroatHalfLen: number;
  /** Safe total lateral half-width of the emplasemen pad (world px) */
  totalHalfWidth: number;
  lanes: EmplasemenTrackLane[];
  platforms: EmplasemenPlatformSlab[];
  wesels: EmplasemenWesel[];
  signals: EmplasemenSignalHead[];
  /** Smooth C1 cubic Bezier lead-in curves aligning every unlocked incident petak & branch cleanly into the throats */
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
  /** Smooth cubic Bezier lead track connecting host station throat directly into this Depo's entry throat */
  leadCurve: CubicBezierCurve2D;
}

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

export function toRomanTrack(n: number): string {
  return ROMAN_NUMERALS[n - 1] ?? String(n);
}

/**
 * Evaluates a point & unit tangent angle along a 2D cubic Bezier curve at parameter `t` in [0..1].
 */
export function sampleCubicBezier(
  curve: CubicBezierCurve2D,
  t: number
): { x: number; y: number; angle: number } {
  const u = Math.max(0, Math.min(1, t));
  const m = 1 - u;
  const m2 = m * m;
  const u2 = u * u;
  const x =
    m2 * m * curve.p0.x +
    3 * m2 * u * curve.c1.x +
    3 * m * u2 * curve.c2.x +
    u2 * u * curve.p3.x;
  const y =
    m2 * m * curve.p0.y +
    3 * m2 * u * curve.c1.y +
    3 * m * u2 * curve.c2.y +
    u2 * u * curve.p3.y;

  // First derivative for exact tangent angle (fallback to chord near degenerate endpoints)
  let dx =
    3 * m2 * (curve.c1.x - curve.p0.x) +
    6 * m * u * (curve.c2.x - curve.c1.x) +
    3 * u2 * (curve.p3.x - curve.c2.x);
  let dy =
    3 * m2 * (curve.c1.y - curve.p0.y) +
    6 * m * u * (curve.c2.y - curve.c1.y) +
    3 * u2 * (curve.p3.y - curve.c2.y);
  if (Math.hypot(dx, dy) < 1e-5) {
    dx = curve.p3.x - curve.p0.x;
    dy = curve.p3.y - curve.p0.y;
  }
  return { x, y, angle: Math.atan2(dy, dx) };
}

/**
 * Samples smooth S-curve world coordinates for a diverging wesel turnout or scissor crossover leg
 * between `fromLocal` and `toLocal` using `sampleSmoothTurnoutEase`.
 */
export function sampleWeselCurvePoints(
  layout: Pick<StationEmplasemenLayout, 'center' | 'cosA' | 'sinA'>,
  fromLocal: { along: number; across: number },
  toLocal: { along: number; across: number },
  steps = 10
): Array<{ x: number; y: number; angle: number }> {
  const n = Math.max(2, steps);
  const pts: IsoPoint[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const along = fromLocal.along + (toLocal.along - fromLocal.along) * u;
    const across =
      fromLocal.across + (toLocal.across - fromLocal.across) * sampleSmoothTurnoutEase(u).value;
    pts.push(emplasemenLocalToWorld(layout, along, across));
  }
  return pts.map((p, i) => {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    return { x: p.x, y: p.y, angle: Math.atan2(next.y - prev.y, next.x - prev.x) };
  });
}

/**
 * Finds the throat connector rail curve on `layout` for `segId` whose open-line endpoint (`p3`)
 * sits closest to `targetSegWorldPt` (guaranteeing exact right-hand rail matching!).
 */
export function findMatchingThroatConnectorRail(
  layout: StationEmplasemenLayout,
  segId: string,
  targetSegWorldPt: IsoPoint
): { connector: EmplasemenThroatConnector; rail: CubicBezierCurve2D } | null {
  const connector = layout.throatConnectors.find((c) => c.segId === segId);
  if (!connector || connector.rails.length === 0) return null;
  let best = connector.rails[0];
  let bestDist = Infinity;
  for (const r of connector.rails) {
    const d = Math.hypot(r.p3.x - targetSegWorldPt.x, r.p3.y - targetSegWorldPt.y);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return { connector, rail: best };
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
 * Guarantees the emplasemen sits cleanly along the railway axis without twisting across adjacent tracks.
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

  // Compute principal axis via double-angle averaging (handles opposite 180° incident tracks cleanly!)
  let sumCos2 = 0;
  let sumSin2 = 0;
  for (const d of dirs) {
    const a = Math.atan2(d.dy, d.dx);
    sumCos2 += Math.cos(2 * a) * d.weight;
    sumSin2 += Math.sin(2 * a) * d.weight;
  }
  let axisAngle = 0.5 * Math.atan2(sumSin2, sumCos2);
  // Canonicalize axis to point predominantly right/east (-PI/2 .. +PI/2) so labels & platforms stay upright
  if (axisAngle > Math.PI * 0.5) axisAngle -= Math.PI;
  if (axisAngle < -Math.PI * 0.5) axisAngle += Math.PI;
  return { angle: axisAngle, minSegLen: Number.isFinite(minSegLen) ? minSegLen : 14 };
}

/**
 * Computes minimum world-pixel distance from `station` to any other station (for strict anti-overlap clamping).
 */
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
 * Resolves how many distinct visual parallel tracks a station renders based on class & logical platformCount:
 * - Kecil: 2–3 tracks
 * - Menengah: 3–6 tracks (scales cleanly with upgrades so logical track IDs match visual lanes!)
 * - Besar: 4–6 tracks
 */
export function resolveVisualTrackCount(
  station: Pick<Station, 'stationClass' | 'platformCount'>,
  _doubleTrack: boolean
): number {
  const logical = getStationPlatformCount(station);
  if (station.stationClass === 'kecil') {
    return Math.max(2, Math.min(3, logical));
  }
  if (station.stationClass === 'menengah') {
    return Math.max(3, Math.min(6, logical));
  }
  return Math.max(4, Math.min(6, logical));
}

/**
 * Computes the exact deterministic trim distance along an open-line segment polyline from a station center
 * so open-line tracks stop right where the station's smooth cubic Bezier `throatConnector` begins.
 * Guaranteed `trimStart + trimEnd <= 0.86 * polyTotalLen` with ZERO mutual recursion between stations!
 */
export function computeStationSegmentTrimDistance(
  polyTotalLen: number,
  outerThroatHalfLen: number,
  angleDiffRad: number
): number {
  const sinDev = Math.sin(Math.min(Math.PI * 0.5, Math.abs(angleDiffRad)));
  const isBranch = angleDiffRad > 0.24; // > ~14 deg deviation from station corridor axis
  const leadExtra = isBranch
    ? Math.min(3.8, outerThroatHalfLen * (0.48 + 0.68 * sinDev))
    : Math.min(1.5, outerThroatHalfLen * 0.42);
  const desired = outerThroatHalfLen + leadExtra;
  return Math.max(
    Math.min(outerThroatHalfLen * 0.85, polyTotalLen * 0.43),
    Math.min(desired, polyTotalLen * 0.43)
  );
}

/**
 * Computes both start & end trim distances for a segment when zoomed into station emplasemen detail mode.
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
    const probe = samplePolylineWithNormal(poly, Math.min(poly.totalLen * 0.22, 2.5), reversed);
    const tx = Math.cos(probe.angle);
    const ty = Math.sin(probe.angle);
    const absDot = Math.min(1, Math.abs(tx * layout.cosA + ty * layout.sinA));
    const angleDiff = Math.acos(absDot);
    return computeStationSegmentTrimDistance(poly.totalLen, layout.outerThroatHalfLen, angleDiff);
  };

  return {
    trimStart: calcEndTrim(fromLayout, false),
    trimEnd: calcEndTrim(toLayout, true),
  };
}

function buildSmoothConnectorCurve(
  throatPt: IsoPoint,
  throatOutDir: { x: number; y: number },
  segPt: IsoPoint,
  segOutDir: { x: number; y: number },
  maxHandleLen: number
): CubicBezierCurve2D {
  const dist = Math.hypot(segPt.x - throatPt.x, segPt.y - throatPt.y);
  const h = Math.max(0.22, Math.min(dist * 0.44, maxHandleLen));
  return {
    p0: throatPt,
    c1: { x: throatPt.x + throatOutDir.x * h, y: throatPt.y + throatOutDir.y * h },
    c2: { x: segPt.x - segOutDir.x * h, y: segPt.y - segOutDir.y * h },
    p3: segPt,
  };
}

/**
 * Builds the non-overlapping PPKA Station Emplasemen geometry for a station.
 * - Double-track station mainlines ALWAYS lock to exact ±DOUBLE_TRACK_LANE_OFFSET (±0.55) across ALL track counts (2J..6J)!
 * - Single-track station mainline ALWAYS locks to exact 0.0 centerline!
 * - Generates smooth C1 cubic Bezier `throatConnectors` aligning EVERY unlocked incident petak & branch corridor!
 * - Strictly clamped to <= 40% of nearest-neighbor station distance so adjacent yards NEVER overlap or intersect!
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
  const visualTrackCount = resolveVisualTrackCount(station, doubleTrack);

  // Adaptive non-overlapping half-length: generously elongated platforms so full 8-12 car consists fit cleanly
  // inside PERON, while strictly clamped <= 42% of nearest station & <= 43% of shortest connected segment (zero overlap!)
  const desiredOuterHalfLen =
    station.stationClass === 'besar'
      ? 6.4
      : station.stationClass === 'menengah'
        ? 4.7
        : 3.2;
  const maxSafeHalfLen = Math.min(nearestDist * 0.42, minSegLen * 0.43);
  const outerThroatHalfLen = Math.max(0.95, Math.min(desiredOuterHalfLen, maxSafeHalfLen));

  // Proportional zones along station axis: elongated straight PERON core (~62-66% of emplasemen) + crisp wesel throats!
  const platformHalfLen = outerThroatHalfLen * (doubleTrack ? 0.62 : 0.66);
  const innerThroatHalfLen = outerThroatHalfLen * (doubleTrack ? 0.82 : 0.92);

  // Track-to-track lateral spacing:
  // CRITICAL ALIGNMENT RULE:
  // On double-track stations, the two straight mainlines NEVER drift off exact ±DOUBLE_TRACK_LANE_OFFSET (±0.55)!
  // Only outer diverging side-loop spacing (`outerStep`) gently tightens on ultra-dense urban clusters!
  const mainOff = DOUBLE_TRACK_LANE_OFFSET;
  const densityTighten = nearestDist < 4.5 ? Math.max(0.72, nearestDist / 4.8) : 1.0;
  const outerStep = Math.max(
    0.76,
    mainOff * 2 * densityTighten * (visualTrackCount >= 6 ? 0.90 : 1.0)
  );
  const lanePitch = doubleTrack ? mainOff * 2 : outerStep;

  // Compute exact track lane offsets (`across`) matching `getStationMainlineMapping` 100%!
  const mapping = getStationMainlineMapping(visualTrackCount, doubleTrack);
  const lanes: EmplasemenTrackLane[] = [];
  const platforms: EmplasemenPlatformSlab[] = [];

  if (doubleTrack) {
    // Exact ±0.55 for the two straight mainlines, outer side loops spaced cleanly by `outerStep`!
    const acrossByTrack = new Map<number, number>();
    acrossByTrack.set(mapping.negMainTrack, -mainOff);
    acrossByTrack.set(mapping.posMainTrack, mainOff);
    for (let i = 0; i < mapping.negSideTracks.length; i++) {
      acrossByTrack.set(mapping.negSideTracks[i], -mainOff - (i + 1) * outerStep);
    }
    for (let i = 0; i < mapping.posSideTracks.length; i++) {
      acrossByTrack.set(mapping.posSideTracks[i], mainOff + (i + 1) * outerStep);
    }

    for (let trackNo = 1; trackNo <= visualTrackCount; trackNo++) {
      lanes.push({
        trackNo,
        roman: toRomanTrack(trackNo),
        across: acrossByTrack.get(trackNo) ?? 0,
        isMainline: mapping.mainlineTracks.includes(trackNo),
        platformHalfLen,
      });
    }

    // Island & side PERON slabs (preserving 1 platform for 2J, 2 for 3J/4J, 3 for 5J/6J!)
    if (visualTrackCount === 2) {
      platforms.push({
        id: 'PERON_1',
        acrossCenter: 0,
        width: mainOff * 2 * 0.56,
        halfLen: platformHalfLen * 0.92,
        tracks: [1, 2],
      });
    } else if (visualTrackCount === 3) {
      // 3J double-track: Track I = side loop (-0.55 - outerStep), Track II = -0.55, Track III = +0.55
      platforms.push({
        id: 'PERON_1',
        acrossCenter: (lanes[0].across + lanes[1].across) * 0.5,
        width: Math.abs(lanes[1].across - lanes[0].across) * 0.60,
        halfLen: platformHalfLen * 0.93,
        tracks: [1, 2],
      });
      platforms.push({
        id: 'PERON_2',
        acrossCenter: lanes[2].across + outerStep * 0.44,
        width: outerStep * 0.42,
        halfLen: platformHalfLen * 0.90,
        tracks: [3],
      });
    } else {
      for (let i = 0; i + 1 < lanes.length; i += 2) {
        const topLane = lanes[i];
        const botLane = lanes[i + 1];
        const gap = Math.abs(botLane.across - topLane.across);
        platforms.push({
          id: `PERON_${i / 2 + 1}`,
          acrossCenter: (topLane.across + botLane.across) * 0.5,
          width: gap * 0.62,
          halfLen: platformHalfLen * 0.94,
          tracks: [topLane.trackNo, botLane.trackNo],
        });
      }
      if (lanes.length % 2 === 1) {
        const last = lanes[lanes.length - 1];
        platforms.push({
          id: 'PERON_SIDE',
          acrossCenter: last.across + outerStep * 0.46,
          width: outerStep * 0.42,
          halfLen: platformHalfLen * 0.90,
          tracks: [last.trackNo],
        });
      }
    }
  } else {
    // Single-track stations: straight mainline at exact 0.0; passing loops diverge symmetrically at ±outerStep!
    const acrossByTrack = new Map<number, number>();
    acrossByTrack.set(mapping.posMainTrack, 0);
    for (let i = 0; i < mapping.negSideTracks.length; i++) {
      acrossByTrack.set(mapping.negSideTracks[i], -(i + 1) * outerStep);
    }
    for (let i = 0; i < mapping.posSideTracks.length; i++) {
      acrossByTrack.set(mapping.posSideTracks[i], (i + 1) * outerStep);
    }

    for (let trackNo = 1; trackNo <= visualTrackCount; trackNo++) {
      lanes.push({
        trackNo,
        roman: toRomanTrack(trackNo),
        across: acrossByTrack.get(trackNo) ?? 0,
        isMainline: mapping.mainlineTracks.includes(trackNo),
        platformHalfLen,
      });
    }

    if (visualTrackCount === 2) {
      platforms.push({
        id: 'PERON_1',
        acrossCenter: (lanes[0].across + lanes[1].across) * 0.5,
        width: outerStep * 0.56,
        halfLen: platformHalfLen * 0.92,
        tracks: [1, 2],
      });
    } else if (visualTrackCount === 3) {
      platforms.push({
        id: 'PERON_1',
        acrossCenter: -outerStep * 0.5,
        width: outerStep * 0.58,
        halfLen: platformHalfLen * 0.93,
        tracks: [1, 2],
      });
      platforms.push({
        id: 'PERON_2',
        acrossCenter: outerStep * 1.44,
        width: outerStep * 0.42,
        halfLen: platformHalfLen * 0.90,
        tracks: [3],
      });
    } else {
      for (let i = 0; i + 1 < lanes.length; i += 2) {
        const topLane = lanes[i];
        const botLane = lanes[i + 1];
        const gap = Math.abs(botLane.across - topLane.across);
        platforms.push({
          id: `PERON_${i / 2 + 1}`,
          acrossCenter: (topLane.across + botLane.across) * 0.5,
          width: gap * 0.60,
          halfLen: platformHalfLen * 0.93,
          tracks: [topLane.trackNo, botLane.trackNo],
        });
      }
      if (lanes.length % 2 === 1) {
        const last = lanes[lanes.length - 1];
        platforms.push({
          id: 'PERON_SIDE',
          acrossCenter: last.across + outerStep * 0.46,
          width: outerStep * 0.42,
          halfLen: platformHalfLen * 0.90,
          tracks: [last.trackNo],
        });
      }
    }
  }

  // Build Wesel (Turnouts & Double Scissor Crossovers) at BOTH ends
  const wesels: EmplasemenWesel[] = [];
  const mainLanes = lanes.filter((l) => l.isMainline);
  const topMain = mainLanes[0] ?? lanes[0];
  const botMain = mainLanes[mainLanes.length - 1] ?? lanes[lanes.length - 1];

  let wLeftIdx = 1;
  let wRightIdx = 1;
  for (const lane of lanes) {
    if (lane.isMainline) continue;
    // Connect each outer diverging loop to the nearest mainline (never crossing across another track!)
    const parentMain = lane.across < 0 ? topMain : botMain;
    const extraStep = Math.max(
      0,
      Math.round(Math.abs(lane.across - parentMain.across) / Math.max(0.4, outerStep)) - 1
    );
    const frogOffset = innerThroatHalfLen - extraStep * (innerThroatHalfLen - platformHalfLen) * 0.35;

    wesels.push({
      id: `W${wLeftIdx}A`,
      label: `W${wLeftIdx}A`,
      end: 'left',
      kind: 'turnout',
      fromLocal: { along: -frogOffset, across: parentMain.across },
      toLocal: { along: -platformHalfLen, across: lane.across },
      targetTrackNo: lane.trackNo,
    });
    wLeftIdx++;

    wesels.push({
      id: `W${wRightIdx}B`,
      label: `W${wRightIdx}B`,
      end: 'right',
      kind: 'turnout',
      fromLocal: { along: frogOffset, across: parentMain.across },
      toLocal: { along: platformHalfLen, across: lane.across },
      targetTrackNo: lane.trackNo,
    });
    wRightIdx++;
  }

  // Double Scissor Crossover (W5A/W6A left, W7A/W8A right) on double-track stations with >= 2 mainlines
  if (doubleTrack && mainLanes.length >= 2 && topMain !== botMain) {
    const xInner = innerThroatHalfLen + (outerThroatHalfLen - innerThroatHalfLen) * 0.16;
    const xOuter = outerThroatHalfLen * 0.96;
    wesels.push({
      id: 'W5A',
      label: 'W5A',
      end: 'left',
      kind: 'scissor_upper',
      fromLocal: { along: -xOuter, across: topMain.across },
      toLocal: { along: -xInner, across: botMain.across },
    });
    wesels.push({
      id: 'W6A',
      label: 'W6A',
      end: 'left',
      kind: 'scissor_lower',
      fromLocal: { along: -xOuter, across: botMain.across },
      toLocal: { along: -xInner, across: topMain.across },
    });
    wesels.push({
      id: 'W7A',
      label: 'W7A',
      end: 'right',
      kind: 'scissor_upper',
      fromLocal: { along: xInner, across: topMain.across },
      toLocal: { along: xOuter, across: botMain.across },
    });
    wesels.push({
      id: 'W8A',
      label: 'W8A',
      end: 'right',
      kind: 'scissor_lower',
      fromLocal: { along: xInner, across: botMain.across },
      toLocal: { along: xOuter, across: topMain.across },
    });
  }

  // Build 3-Aspect Starter Signals (SK-1R..NR, SK-1T..NT) at both ends of every track + Home Signals (SM-R, SM-T)
  const signals: EmplasemenSignalHead[] = [];
  const skAlong = platformHalfLen * 0.91;
  const sigOffset = Math.min(lanePitch, outerStep) * 0.24;
  for (const lane of lanes) {
    signals.push({
      id: `SK-${lane.trackNo}R`,
      label: `SK-${lane.trackNo}R`,
      kind: 'starter',
      end: 'left',
      trackNo: lane.trackNo,
      local: { along: -skAlong, across: lane.across - sigOffset },
      facingSign: -1,
    });
    signals.push({
      id: `SK-${lane.trackNo}T`,
      label: `SK-${lane.trackNo}T`,
      kind: 'starter',
      end: 'right',
      trackNo: lane.trackNo,
      local: { along: skAlong, across: lane.across + sigOffset },
      facingSign: 1,
    });
  }

  // Home Signals (Sinyal Masuk) guarding both approaches outside the outer throat
  const smAlong = outerThroatHalfLen * 1.05;
  signals.push({
    id: 'SM-R',
    label: 'SM-R',
    kind: 'home',
    end: 'left',
    local: { along: -smAlong, across: botMain.across + sigOffset * 1.35 },
    facingSign: 1,
  });
  signals.push({
    id: 'SM-T',
    label: 'SM-T',
    kind: 'home',
    end: 'right',
    local: { along: smAlong, across: topMain.across - sigOffset * 1.35 },
    facingSign: -1,
  });

  // Build smooth C1 cubic Bezier throat connectors aligning EVERY unlocked incident petak & branch corridor!
  const localFrame = { center, cosA, sinA };
  const throatConnectors: EmplasemenThroatConnector[] = [];
  const incident = getIncidentSegmentsMap(state.segments).get(station.id) ?? [];
  let leftConnCount = 0;
  let rightConnCount = 0;

  for (const seg of incident) {
    if (!seg.unlocked) continue;
    const poly = getSegmentPolyline(state, seg);
    if (poly.totalLen < 0.2) continue;
    const reversed = seg.toId === station.id;

    // Sample outward departure direction at probe distance to determine collinearity & throat end
    const probe = samplePolylineWithNormal(poly, Math.min(poly.totalLen * 0.22, 2.5), reversed);
    const probeTx = Math.cos(probe.angle);
    const probeTy = Math.sin(probe.angle);
    const absDot = Math.min(1, Math.abs(probeTx * cosA + probeTy * sinA));
    const angleDiff = Math.acos(absDot);
    const isBranch = angleDiff > 0.24;

    const trimDist = computeStationSegmentTrimDistance(poly.totalLen, outerThroatHalfLen, angleDiff);
    const sTrim = samplePolylineWithNormal(poly, trimDist, reversed);
    const segOutDir = { x: Math.cos(sTrim.angle), y: Math.sin(sTrim.angle) };
    const vx = sTrim.x - center.x;
    const vy = sTrim.y - center.y;
    const alongDot = vx * cosA + vy * sinA;

    // Choose the station throat end ('left' vs 'right') the segment approaches from;
    // for near-perpendicular feeders, balance across the less-crowded throat end!
    let end: 'left' | 'right';
    if (Math.abs(alongDot) < 0.18 * Math.max(0.5, Math.hypot(vx, vy))) {
      end = leftConnCount <= rightConnCount ? 'left' : 'right';
    } else {
      end = alongDot >= 0 ? 'right' : 'left';
    }
    if (end === 'left') leftConnCount++;
    else rightConnCount++;

    const endSign = end === 'right' ? 1 : -1;
    const throatOutDir = { x: endSign * cosA, y: endSign * sinA };
    const throatAlong = endSign * outerThroatHalfLen;
    const maxHandle = outerThroatHalfLen * (isBranch ? 0.95 : 0.72);

    const throatCenterPt = emplasemenLocalToWorld(
      localFrame,
      throatAlong,
      (topMain.across + botMain.across) * 0.5
    );
    const centerCurve = buildSmoothConnectorCurve(
      throatCenterPt,
      throatOutDir,
      { x: sTrim.x, y: sTrim.y },
      segOutDir,
      maxHandle
    );

    const rails: CubicBezierCurve2D[] = [];
    if (seg.isDoubleTrack && doubleTrack) {
      // Exact right-hand rail pairing (ZERO criss-crossing on either throat end!):
      // On right throat (+1): +N_out matches +N_st (botMain +0.55), -N_out matches -N_st (topMain -0.55)
      // On left throat (-1): +N_out matches -N_st (topMain -0.55), -N_out matches +N_st (botMain +0.55)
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
      const pPlus = {
        x: sTrim.x + sTrim.nx * DOUBLE_TRACK_LANE_OFFSET,
        y: sTrim.y + sTrim.ny * DOUBLE_TRACK_LANE_OFFSET,
      };
      const pMinus = {
        x: sTrim.x - sTrim.nx * DOUBLE_TRACK_LANE_OFFSET,
        y: sTrim.y - sTrim.ny * DOUBLE_TRACK_LANE_OFFSET,
      };
      rails.push(
        buildSmoothConnectorCurve(qPlus, throatOutDir, pPlus, segOutDir, maxHandle),
        buildSmoothConnectorCurve(qMinus, throatOutDir, pMinus, segOutDir, maxHandle)
      );
    } else if (!seg.isDoubleTrack && doubleTrack && topMain !== botMain) {
      // Single-track branch entering a double-track hub: graceful Y-turnout joining BOTH mainlines!
      const qTop = emplasemenLocalToWorld(localFrame, throatAlong, topMain.across);
      const qBot = emplasemenLocalToWorld(localFrame, throatAlong, botMain.across);
      const pMid = { x: sTrim.x, y: sTrim.y };
      rails.push(
        buildSmoothConnectorCurve(qTop, throatOutDir, pMid, segOutDir, maxHandle),
        buildSmoothConnectorCurve(qBot, throatOutDir, pMid, segOutDir, maxHandle)
      );
    } else {
      // Single-track segment entering single-track station (or 1-mainline hub)
      const qMain = emplasemenLocalToWorld(localFrame, throatAlong, topMain.across);
      rails.push(
        buildSmoothConnectorCurve(qMain, throatOutDir, { x: sTrim.x, y: sTrim.y }, segOutDir, maxHandle)
      );
    }

    throatConnectors.push({
      segId: seg.id,
      end,
      isDoubleTrack: seg.isDoubleTrack,
      isElectrified: Boolean(seg.isElectrified),
      isBranch,
      centerCurve,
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
    totalHalfWidth: maxAcross + Math.min(lanePitch, outerStep) * 0.42,
    lanes,
    platforms,
    wesels,
    signals,
    throatConnectors,
  };
}

/**
 * Builds a dedicated multi-track Depo Stabling Yard layout at the station's distinct Depo geo-site
 * (3 sidings for menengah depots, 4 sidings + shed for besar depots; completely separate from mainline!).
 */
export function buildDepoYardLayout(
  state: Pick<GameState, 'stations' | 'segments'>,
  station: Station
): DepoYardLayout | null {
  if (!stationHasMapDepot(station)) return null;
  const sp = geoToIso(station.lat, station.lng);
  const depGeo = getDepotGeoPosition(station);
  const center = geoToIso(depGeo.lat, depGeo.lng);
  const stLayout = getCachedStationEmplasemen(state, station.id);
  const corrAngle = stLayout ? stLayout.angle : computeStationCorridorAngle(state, station).angle;
  const cosA = Math.cos(corrAngle);
  const sinA = Math.sin(corrAngle);
  const distFromSt = Math.hypot(center.x - sp.x, center.y - sp.y);

  const sidingCount = station.stationClass === 'besar' ? 4 : 3;
  const lanePitch = 0.72;
  const sidingHalfLen = Math.min(2.6, Math.max(1.3, distFromSt * 0.28));
  const throatLen = sidingHalfLen * 0.55;
  const sidingAcross: number[] = [];
  for (let i = 0; i < sidingCount; i++) {
    sidingAcross.push((i - (sidingCount - 1) * 0.5) * lanePitch);
  }

  // Connect cleanly from the nearest host station throat end & outer mainline/side-track into the Depo's facing throat!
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

  // Orient the Depo ladder fan to open toward the host station throat (never hairpin-folding!)
  const throatSide: -1 | 1 =
    (stationThroatPt.x - center.x) * cosA + (stationThroatPt.y - center.y) * sinA >= 0 ? 1 : -1;
  const depoFrame = { center, cosA, sinA };
  const depoThroatPt = emplasemenLocalToWorld(depoFrame, throatSide * (sidingHalfLen + throatLen), 0);

  const leadDist = Math.hypot(depoThroatPt.x - stationThroatPt.x, depoThroatPt.y - stationThroatPt.y);
  const handle = Math.max(0.45, Math.min(leadDist * 0.44, 4.5));
  const leadCurve: CubicBezierCurve2D = {
    p0: stationThroatPt,
    c1: {
      x: stationThroatPt.x + stAlongSign * cosA * handle,
      y: stationThroatPt.y + stAlongSign * sinA * handle,
    },
    c2: {
      x: depoThroatPt.x + throatSide * cosA * handle,
      y: depoThroatPt.y + throatSide * sinA * handle,
    },
    p3: depoThroatPt,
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
    leadCurve,
  };
}

/**
 * Resolves the exact lateral offset (`across`) of a logical 1-based platform track inside a station emplasemen.
 * Maps higher logical track numbers (e.g. Track 7..12) cleanly onto the visual lanes modulo visualTrackCount.
 */
export function getLaneAcrossForPlatformTrack(
  layout: StationEmplasemenLayout,
  platformTrackNo: number | null | undefined
): number {
  if (!platformTrackNo || platformTrackNo < 1 || layout.lanes.length === 0) {
    return layout.lanes[0]?.across ?? 0;
  }
  const idx = (platformTrackNo - 1) % layout.lanes.length;
  return layout.lanes[idx].across;
}

/**
 * Maps a station's emplasemen local lateral offset (`across`, relative to station axis `layout.angle`)
 * into a signed offset relative to a train's travel tangent (`travelAngle`) so the train seamlessly bends
 * onto the exact drawn platform lane regardless of whether it approaches left->right or right->left!
 */
export function mapEmplasemenAcrossToTravelNormal(
  layout: StationEmplasemenLayout,
  laneAcross: number,
  travelAngle: number
): number {
  // Dot product of travel tangent with station +along axis:
  // If aligned (+1), right-hand normal of travel matches +across of station!
  // If opposed (-1), right-hand normal of travel is -across of station!
  const dot = Math.cos(travelAngle) * layout.cosA + Math.sin(travelAngle) * layout.sinA;
  return dot >= 0 ? laneAcross : -laneAcross;
}

// Per-game emplasemen layout cache (rebuilt automatically when segment double-track or platformCount changes)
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
 * Samples ANY unit (locomotive or carriage `i` at `offsetBehindWorld`) along the full route WITH
 * smooth carriage-by-carriage wesel / turnout S-curve transitions into and out of station platform tracks!
 *
 * - Leaving a station platform (`departingPlatformTrack`): smoothly curves carriage-by-carriage from the
 *   assigned platform lane across the exit wesel back onto the right-hand mainline track.
 * - Approaching a destination station (`approachingPlatformTrack`): smoothly curves carriage-by-carriage
 *   from the mainline across the entry wesel onto the reserved destination platform lane (`Jalur I..VI`).
 * - Stopped at a station platform (`boarding` / `waiting_signal` / `waiting_schedule`): sits aligned cleanly
 *   on its exact `assignedPlatformTrack` beside the `PERON` with ZERO teleporting!
 * - Halted mid-track at an ABS or Home Signal (`signalStopProgress > 0.02`): stops cleanly on the mainline
 *   right before the red signal without overlapping the station or train ahead!
 */
export function sampleTrainUnitWithTrackSwitch(
  game: GameState,
  train: Trainset,
  offsetBehindWorld = 0,
  overrideProgress?: number,
  totalConsistWorldLen = 0,
  depoSlotIndex = 0
): { x: number; y: number; angle: number; fitScale: number; lateralShift: number } {
  // 1. Stabled in Depo yard: place cleanly on a dedicated stabling siding (D1..D4) without stacking!
  if (train.status !== 'running' && train.stablingLocation === 'depot') {
    const depo = getCachedDepoYardLayout(game, train.lastStationId);
    if (depo) {
      const sidingIdx = Math.abs(depoSlotIndex) % depo.sidingAcross.length;
      const across = depo.sidingAcross[sidingIdx];
      const fitScale =
        totalConsistWorldLen > depo.sidingHalfLen * 1.85 && totalConsistWorldLen > 0
          ? (depo.sidingHalfLen * 1.85) / totalConsistWorldLen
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

  // Fit consist inside shortest petak so carriages never spill across adjacent stations
  let minPetakLen = arc.totalLen;
  for (const it of arc.items) {
    const segLen = it.endArc - it.startArc;
    if (segLen > 0.1 && segLen < minPetakLen) minPetakLen = segLen;
  }
  const maxAllowedLen = Math.min(arc.totalLen * 0.94, Math.max(5.5, minPetakLen * 0.88));
  const fitScale =
    totalConsistWorldLen > 0 && totalConsistWorldLen > maxAllowedLen
      ? maxAllowedLen / totalConsistWorldLen
      : 1;
  const effectiveConsistLen = totalConsistWorldLen * fitScale;

  // When parked/boarding/waiting at a station platform (progress ~0), place the ENTIRE consist dead-straight
  // centered along the station's exact PERON track lane, strictly clamped to fit inside the PERON (ZERO overhang!)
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
      // Determine travel heading so the locomotive faces its upcoming departure direction along the platform
      const refSample =
        train.lastStationId === activeItem.fromStId
          ? samplePolylineWithNormal(activeItem.poly, 0, activeItem.reversed)
          : samplePolylineWithNormal(activeItem.poly, activeItem.poly.totalLen, activeItem.reversed);
      const faceDot = Math.cos(refSample.angle) * stLayout.cosA + Math.sin(refSample.angle) * stLayout.sinA;
      const faceSign: 1 | -1 = faceDot >= 0 ? 1 : -1;

      const maxPlatConsistLen = Math.max(0.55, stLayout.platformHalfLen * 1.78);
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

  // Locate which segment `sampleDist` falls on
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

  // Compute smooth lateral lane offset & turnout yaw derivative (dOffset / dS)
  let lateralShift = mainlineOffset;
  let dLateralDS = 0;

  if (isStoppedAtPlatform && train.assignedPlatformTrack) {
    const hostLayout = getCachedStationEmplasemen(game, train.lastStationId);
    if (hostLayout) {
      const targetAcross = getLaneAcrossForPlatformTrack(hostLayout, train.assignedPlatformTrack);
      lateralShift = mapEmplasemenAcrossToTravelNormal(hostLayout, targetAcross, basePt.angle);
    }
  } else {
    const fromLayout = getCachedStationEmplasemen(game, segItem.fromStId);
    const toLayout = getCachedStationEmplasemen(game, segItem.toStId);

    // A. Departing throat transition: smooth S-curve from departingPlatformTrack -> mainline
    // Non-stop pass-through on straight mainline has |mainlineOffset - platShift| < 0.02 -> ZERO wesel deflection!
    const depTrack =
      segItem.segId === activeItem.segId
        ? train.departingPlatformTrack ?? train.assignedPlatformTrack
        : null;
    if (fromLayout && depTrack && localS < fromLayout.outerThroatHalfLen) {
      const targetAcross = getLaneAcrossForPlatformTrack(fromLayout, depTrack);
      const platShift = mapEmplasemenAcrossToTravelNormal(fromLayout, targetAcross, basePt.angle);
      if (Math.abs(mainlineOffset - platShift) < 0.02) {
        lateralShift = mainlineOffset;
        dLateralDS = 0;
      } else if (localS <= fromLayout.platformHalfLen) {
        lateralShift = platShift;
      } else {
        const transSpan = Math.max(0.15, fromLayout.outerThroatHalfLen - fromLayout.platformHalfLen);
        const u = (localS - fromLayout.platformHalfLen) / transSpan;
        const ease = sampleSmoothTurnoutEase(u);
        lateralShift = platShift + (mainlineOffset - platShift) * ease.value;
        dLateralDS = ((mainlineOffset - platShift) * ease.deriv) / transSpan;
      }
    }

    // B. Approaching throat transition: smooth S-curve from mainline -> approachingPlatformTrack
    // Non-stop pass-through on straight mainline has |platShift - mainlineOffset| < 0.02 -> ZERO wesel deflection!
    const distToEnd = segItem.poly.totalLen - localS;
    const appTrack =
      segItem.segId === activeItem.segId ? train.approachingPlatformTrack : null;
    if (toLayout && appTrack && distToEnd < toLayout.outerThroatHalfLen) {
      const targetAcross = getLaneAcrossForPlatformTrack(toLayout, appTrack);
      const platShift = mapEmplasemenAcrossToTravelNormal(toLayout, targetAcross, basePt.angle);
      if (Math.abs(platShift - mainlineOffset) < 0.02) {
        lateralShift = mainlineOffset;
        dLateralDS = 0;
      } else if (distToEnd <= toLayout.platformHalfLen) {
        lateralShift = platShift;
        dLateralDS = 0;
      } else {
        const transSpan = Math.max(0.15, toLayout.outerThroatHalfLen - toLayout.platformHalfLen);
        // u goes 0 (at outer throat) -> 1 (at platform end) as train moves forward!
        const u = 1 - (distToEnd - toLayout.platformHalfLen) / transSpan;
        const ease = sampleSmoothTurnoutEase(u);
        lateralShift = mainlineOffset + (platShift - mainlineOffset) * ease.value;
        dLateralDS = ((platShift - mainlineOffset) * ease.deriv) / transSpan;
      }
    }
  }

  // Incorporate turnout lateral slope into unit rotation so locomotive & coaches visibly angle across wesel blades!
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
