import { computeHaversineKm, computeHaversinePolylineKm } from '../sim/mapOverrides';
import type { GameState, Station, TrackSegment } from '../sim/types';
import { geoToIso, isoToGeo, type IsoPoint } from './isoProjection';
import { getAlignedSegmentPolyline, getCachedStationEmplasemen } from './stationEmplasemen2D';
import { samplePolylineWithNormal } from './trackSpline';

export type TrackBuildMode = 'straight' | 'curve' | 'freeform' | 'upgrade' | 'bulldoze';

export interface TrackBuildSnapping {
  snapAngle: boolean;
  snapLength: boolean;
  snapGeometry: boolean;
  snapGuidelines: boolean;
  autoChain: boolean;
}

export interface TrackBuildDraftLike {
  fromStationId?: string;
  fromSplit?: {
    segId: string;
    progress01: number;
    geo: { lat: number; lng: number };
  };
  fromFreeGeo?: { lat: number; lng: number };
  fromTangentIso?: { x: number; y: number };
  curvePivotGeo?: { lat: number; lng: number };
  waypoints: Array<[number, number]>;
  isDoubleTrack: boolean;
  isDoubleDoubleTrack: boolean;
  isElectrified: boolean;
  maxSpeedKmh: number;
  grade: 'flat' | 'mountain';
  curveTension: number;
}

export interface TrackBuildGuideline {
  p0: IsoPoint;
  p1: IsoPoint;
  color: number;
  label?: string;
}

export interface TrackBuildStartAnchor {
  kind: 'endpoint' | 'station' | 'segment' | 'free';
  iso: IsoPoint;
  geo: { lat: number; lng: number };
  stationId?: string;
  segId?: string;
  progress01?: number;
  tangentIso?: { x: number; y: number };
  badge: string;
}

export interface TrackBuildTargetSnap {
  kind: 'endpoint' | 'station' | 'segment' | 'free';
  station?: Station;
  seg?: TrackSegment;
  progress01?: number;
  iso: IsoPoint;
  geo: { lat: number; lng: number };
}

export interface CitiesTrackPreviewResult {
  startIso: IsoPoint;
  startGeo: { lat: number; lng: number };
  startTangent?: { x: number; y: number };
  target: TrackBuildTargetSnap;
  /** True during Step 1 of 2-click Curve mode (setting pivot P1 before end P2) */
  isPivotStep: boolean;
  pivotIso?: IsoPoint;
  /** Preview polyline points in world iso coordinates */
  previewPts: IsoPoint[];
  /** Generated geo waypoints to persist on commit (exact 1:1 parity with previewPts!) */
  commitWaypoints: Array<[number, number]>;
  /** Exact outgoing unit tangent at target (inherited by next chained segment!) */
  exitTangentIso?: { x: number; y: number };
  /** Real Haversine length in km */
  lengthKm: number;
  /** Signed relative turn angle in degrees (relative to startTangent or compass) */
  angleDeg: number;
  /** Maximum bend angle in degrees along curve / at entry */
  maxBendDeg: number;
  severity: 'ok' | 'sharp' | 'too_sharp' | 'too_short';
  snapBadge: string | null;
  guidelines: TrackBuildGuideline[];
}

function normalizeVec(x: number, y: number): { x: number; y: number } | null {
  const len = Math.hypot(x, y);
  if (len < 1e-5) return null;
  return { x: x / len, y: y / len };
}

function wrapRad(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/** Counts how many segments currently connect to a station / junction node */
export function getStationIncidentSegments(
  state: Pick<GameState, 'segments'>,
  stationId: string
): TrackSegment[] {
  const out: TrackSegment[] = [];
  for (const seg of Object.values(state.segments)) {
    if (seg.fromId === stationId || seg.toId === stationId) out.push(seg);
  }
  return out;
}

/**
 * Resolves the natural outgoing unit tangent (world iso space) when starting a track from `nodeId`:
 * - For a dead-end track endpoint (degree === 1): returns the EXACT continuation tangent of the incoming segment!
 * - For a station with emplasemen layout: returns whichever end `±(cosA, sinA)` faces `preferDir`.
 */
export function resolveNodeOutgoingTangent(
  state: Pick<GameState, 'stations' | 'segments'>,
  nodeId: string,
  preferDir?: { x: number; y: number } | null
): { x: number; y: number } | undefined {
  const st = state.stations[nodeId];
  if (!st) return undefined;
  const incident = getStationIncidentSegments(state, nodeId);

  // Dead-end track endpoint (degree 1): continue straight out of the endpoint!
  if (incident.length === 1) {
    const seg = incident[0];
    const poly = getAlignedSegmentPolyline(state, seg);
    if (poly.totalLen > 0.05) {
      const isTo = seg.toId === nodeId;
      // Travel vector arriving INTO `nodeId` is the natural outgoing continuation!
      const s = isTo
        ? samplePolylineWithNormal(poly, poly.totalLen, false)
        : samplePolylineWithNormal(poly, poly.totalLen, true);
      const t = normalizeVec(Math.cos(s.angle), Math.sin(s.angle));
      if (t) return t;
    }
  }

  // Station emplasemen axis (choose end facing cursor `preferDir`)
  const emp = getCachedStationEmplasemen(state, nodeId);
  if (emp) {
    const axis = { x: emp.cosA, y: emp.sinA };
    if (preferDir) {
      const dot = preferDir.x * axis.x + preferDir.y * axis.y;
      return dot >= 0 ? axis : { x: -axis.x, y: -axis.y };
    }
    return axis;
  }

  return undefined;
}

/** Finds nearest station/endpoint node, giving a subtle priority boost to dead-end track endpoints */
function findBestNodeHit(
  state: Pick<GameState, 'stations' | 'segments'>,
  wx: number,
  wy: number,
  maxRadius: number,
  excludeStationId?: string
): { station: Station; x: number; y: number; dist: number; isEndpoint: boolean } | null {
  let best: { station: Station; x: number; y: number; dist: number; isEndpoint: boolean } | null =
    null;
  let bestScore = maxRadius;

  for (const st of Object.values(state.stations)) {
    if (excludeStationId && st.id === excludeStationId) continue;
    const p = geoToIso(st.lat, st.lng);
    const d = Math.hypot(wx - p.x, wy - p.y);
    if (d > maxRadius) continue;
    const deg = getStationIncidentSegments(state, st.id).length;
    const isEndpoint = Boolean(st.isJunctionNode) && deg <= 1;
    // Slight magnetic boost for open dead-end track tips (Cities: Skylines feel!)
    const score = isEndpoint ? d * 0.85 : d;
    if (score < bestScore) {
      bestScore = score;
      best = { station: st, x: p.x, y: p.y, dist: d, isEndpoint };
    }
  }
  return best;
}

/** Lightweight projection onto nearest segment polyline for mid-track T/Y-branch snapping */
function findNearestTrackHit(
  state: Pick<GameState, 'stations' | 'segments'>,
  wx: number,
  wy: number,
  maxRadius: number,
  excludeSegId?: string
): {
  seg: TrackSegment;
  x: number;
  y: number;
  progress01: number;
  dist: number;
  tangentIso: { x: number; y: number };
} | null {
  let best: {
    seg: TrackSegment;
    x: number;
    y: number;
    progress01: number;
    dist: number;
    tangentIso: { x: number; y: number };
  } | null = null;

  for (const seg of Object.values(state.segments)) {
    if (excludeSegId && seg.id === excludeSegId) continue;
    const poly = getAlignedSegmentPolyline(state, seg);
    if (poly.points.length < 2 || poly.totalLen <= 0.05) continue;

    for (let i = 0; i < poly.points.length - 1; i++) {
      const a = poly.points[i];
      const b = poly.points[i + 1];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const ab2 = abx * abx + aby * aby;
      if (ab2 < 1e-8) continue;
      const t = Math.max(0, Math.min(1, ((wx - a.x) * abx + (wy - a.y) * aby) / ab2));
      const px = a.x + abx * t;
      const py = a.y + aby * t;
      const d = Math.hypot(wx - px, wy - py);
      if (d > maxRadius) continue;
      const arc = poly.cumLen[i] + Math.sqrt(ab2) * t;
      const prog = Math.max(0.06, Math.min(0.94, arc / poly.totalLen));
      if (!best || d < best.dist) {
        const tan = normalizeVec(abx, aby) ?? { x: 1, y: 0 };
        best = { seg, x: px, y: py, progress01: prog, dist: d, tangentIso: tan };
      }
    }
  }
  return best;
}

/**
 * Resolves the start point before the first click in Cities: Skylines Track Build mode:
 * prioritizes Track Endpoints ("titik akhir") -> Stations -> Mid-track T/Y Branch -> Open Land.
 */
export function resolveCitiesTrackStartAnchor(
  state: Pick<GameState, 'stations' | 'segments'>,
  hoverWorld: IsoPoint,
  snapping: TrackBuildSnapping,
  invZoom: number
): TrackBuildStartAnchor {
  if (snapping.snapGeometry) {
    const nodeHit = findBestNodeHit(state, hoverWorld.x, hoverWorld.y, 18 * invZoom);
    if (nodeHit) {
      const tangentIso = resolveNodeOutgoingTangent(state, nodeHit.station.id, null);
      return {
        kind: nodeHit.isEndpoint ? 'endpoint' : 'station',
        iso: { x: nodeHit.x, y: nodeHit.y },
        geo: { lat: nodeHit.station.lat, lng: nodeHit.station.lng },
        stationId: nodeHit.station.id,
        tangentIso,
        badge: nodeHit.isEndpoint
          ? `LANJUT DARI UJUNG ${nodeHit.station.code}`
          : nodeHit.station.isDepotOnly
            ? `MULAI DARI DEPO ${nodeHit.station.code}`
            : `MULAI DARI ${nodeHit.station.code}`,
      };
    }

    const segHit = findNearestTrackHit(state, hoverWorld.x, hoverWorld.y, 15 * invZoom);
    if (segHit) {
      return {
        kind: 'segment',
        iso: { x: segHit.x, y: segHit.y },
        geo: isoToGeo(segHit.x, segHit.y),
        segId: segHit.seg.id,
        progress01: segHit.progress01,
        tangentIso: segHit.tangentIso,
        badge: `CABANG DARI REL (${Math.round(segHit.progress01 * 100)}%)`,
      };
    }
  }

  return {
    kind: 'free',
    iso: hoverWorld,
    geo: isoToGeo(hoverWorld.x, hoverWorld.y),
    badge: 'MULAI JALUR BARU (KLIK LOKASI)',
  };
}

/** Applies Cities: Skylines angle snap (0° tangent, 90° perp, 15° steps) and 0.5 km length snap */
function applyAngleAndLengthSnapping(params: {
  anchorIso: IsoPoint;
  anchorGeo: { lat: number; lng: number };
  rawTargetIso: IsoPoint;
  refTangent?: { x: number; y: number };
  snapping: TrackBuildSnapping;
}): {
  iso: IsoPoint;
  snapBadge: string | null;
  guidelines: TrackBuildGuideline[];
} {
  const { anchorIso, anchorGeo, rawTargetIso, refTangent, snapping } = params;
  const dx = rawTargetIso.x - anchorIso.x;
  const dy = rawTargetIso.y - anchorIso.y;
  let distWorld = Math.hypot(dx, dy);
  if (distWorld < 1e-4) {
    return { iso: rawTargetIso, snapBadge: null, guidelines: [] };
  }

  let ang = Math.atan2(dy, dx);
  let snapBadge: string | null = null;
  const guidelines: TrackBuildGuideline[] = [];

  if (snapping.snapAngle) {
    if (refTangent) {
      const refAng = Math.atan2(refTangent.y, refTangent.x);
      const rel = wrapRad(ang - refAng);
      const relDeg = (rel * 180) / Math.PI;
      if (Math.abs(relDeg) <= 7.5) {
        ang = refAng;
        snapBadge = 'LURUS 0°';
        if (snapping.snapGuidelines) {
          guidelines.push({
            p0: {
              x: anchorIso.x - refTangent.x * Math.max(4, distWorld * 0.35),
              y: anchorIso.y - refTangent.y * Math.max(4, distWorld * 0.35),
            },
            p1: {
              x: anchorIso.x + refTangent.x * (distWorld * 1.45 + 3),
              y: anchorIso.y + refTangent.y * (distWorld * 1.45 + 3),
            },
            color: 0x22d3ee,
            label: '0°',
          });
        }
      } else if (Math.abs(Math.abs(relDeg) - 90) <= 6.5) {
        const sgn = relDeg >= 0 ? 1 : -1;
        ang = refAng + sgn * Math.PI * 0.5;
        snapBadge = 'TEGAK LURUS 90°';
        if (snapping.snapGuidelines) {
          const ux = Math.cos(ang);
          const uy = Math.sin(ang);
          guidelines.push({
            p0: anchorIso,
            p1: { x: anchorIso.x + ux * (distWorld * 1.3 + 2), y: anchorIso.y + uy * (distWorld * 1.3 + 2) },
            color: 0x4ade80,
            label: '90°',
          });
        }
      } else {
        const nearest15 = Math.round(relDeg / 15) * 15;
        if (Math.abs(relDeg - nearest15) <= 4.5 && nearest15 !== 0) {
          ang = refAng + (nearest15 * Math.PI) / 180;
          snapBadge = `${nearest15 > 0 ? '+' : ''}${nearest15}°`;
        }
      }
    } else {
      // Compass 15° snap for brand-new free segment
      const deg = (ang * 180) / Math.PI;
      const nearest15 = Math.round(deg / 15) * 15;
      if (Math.abs(deg - nearest15) <= 4.5) {
        ang = (nearest15 * Math.PI) / 180;
        if (nearest15 % 90 === 0) {
          snapBadge = `${((nearest15 % 360) + 360) % 360}°`;
        }
      }
    }
  }

  let dirX = Math.cos(ang);
  let dirY = Math.sin(ang);

  // Snap real-world rail segment length (including 1.06 corridor factor) to clean 0.5 km modular increments
  if (snapping.snapLength) {
    const probeIso = { x: anchorIso.x + dirX * distWorld, y: anchorIso.y + dirY * distWorld };
    const probeGeo = isoToGeo(probeIso.x, probeIso.y);
    const rawRailKm = computeHaversineKm(anchorGeo.lat, anchorGeo.lng, probeGeo.lat, probeGeo.lng) * 1.06;
    if (rawRailKm >= 0.3) {
      const snappedKm = Math.max(0.5, Math.round(rawRailKm * 2) / 2);
      distWorld = distWorld * (snappedKm / rawRailKm);
      if (!snapBadge) snapBadge = `${snappedKm.toFixed(1)} km`;
    }
  }

  return {
    iso: { x: anchorIso.x + dirX * distWorld, y: anchorIso.y + dirY * distWorld },
    snapBadge,
    guidelines,
  };
}

function sampleQuadraticBezier(p0: IsoPoint, p1: IsoPoint, p2: IsoPoint, steps = 24): IsoPoint[] {
  const out: IsoPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const om = 1 - t;
    out.push({
      x: om * om * p0.x + 2 * om * t * p1.x + t * t * p2.x,
      y: om * om * p0.y + 2 * om * t * p1.y + t * t * p2.y,
    });
  }
  return out;
}

function sampleCubicBezier(
  p0: IsoPoint,
  c1: IsoPoint,
  c2: IsoPoint,
  p1: IsoPoint,
  steps = 24
): IsoPoint[] {
  const out: IsoPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const om = 1 - t;
    const om2 = om * om;
    const t2 = t * t;
    out.push({
      x: om2 * om * p0.x + 3 * om2 * t * c1.x + 3 * om * t2 * c2.x + t2 * t * p1.x,
      y: om2 * om * p0.y + 3 * om2 * t * c1.y + 3 * om * t2 * c2.y + t2 * t * p1.y,
    });
  }
  return out;
}

function computePolylineMaxTurnDeg(pts: IsoPoint[]): number {
  let maxDeg = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const ax = pts[i].x - pts[i - 1].x;
    const ay = pts[i].y - pts[i - 1].y;
    const bx = pts[i + 1].x - pts[i].x;
    const by = pts[i + 1].y - pts[i].y;
    const la = Math.hypot(ax, ay);
    const lb = Math.hypot(bx, by);
    if (la < 1e-4 || lb < 1e-4) continue;
    const cos = Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)));
    const deg = (Math.acos(cos) * 180) / Math.PI;
    if (deg > maxDeg) maxDeg = deg;
  }
  return maxDeg;
}

function toPinnedGeoWaypoint(pt: IsoPoint): [number, number] {
  const g = isoToGeo(pt.x, pt.y);
  return [Number(g.lat.toFixed(5)), Number(g.lng.toFixed(5))];
}

/**
 * Core Cities: Skylines live preview & commit solver shared 1-to-1 by Canvas Renderer and Click Commit!
 */
export function resolveCitiesTrackPreview(params: {
  state: Pick<GameState, 'stations' | 'segments'>;
  draft: TrackBuildDraftLike;
  hoverWorld: IsoPoint;
  mode: TrackBuildMode;
  snapping: TrackBuildSnapping;
  invZoom: number;
}): CitiesTrackPreviewResult | null {
  const { state, draft, hoverWorld, mode, snapping, invZoom } = params;

  // Resolve exact start point
  const startGeo = draft.fromStationId
    ? state.stations[draft.fromStationId]
      ? { lat: state.stations[draft.fromStationId].lat, lng: state.stations[draft.fromStationId].lng }
      : null
    : draft.fromSplit
      ? draft.fromSplit.geo
      : draft.fromFreeGeo ?? null;
  if (!startGeo) return null;
  const startIso = geoToIso(startGeo.lat, startGeo.lng);

  // Resolve inherited outgoing tangent (from chained segment, station corridor, or split track)
  const rawDirFromStart = normalizeVec(hoverWorld.x - startIso.x, hoverWorld.y - startIso.y);
  let startTangent = draft.fromTangentIso
    ? normalizeVec(draft.fromTangentIso.x, draft.fromTangentIso.y) ?? undefined
    : undefined;
  if (!startTangent && draft.fromStationId) {
    startTangent = resolveNodeOutgoingTangent(state, draft.fromStationId, rawDirFromStart);
  }

  const isCurveMode = mode === 'curve';
  const hasPivot = Boolean(isCurveMode && draft.curvePivotGeo);
  const pivotIso = draft.curvePivotGeo
    ? geoToIso(draft.curvePivotGeo.lat, draft.curvePivotGeo.lng)
    : undefined;
  const pivotAnchorIso = hasPivot && pivotIso ? pivotIso : startIso;
  const pivotAnchorGeo = hasPivot && draft.curvePivotGeo ? draft.curvePivotGeo : startGeo;
  const refTangent =
    hasPivot && pivotIso
      ? normalizeVec(pivotIso.x - startIso.x, pivotIso.y - startIso.y) ?? startTangent
      : startTangent;

  // Step 1 of Curve mode does not snap to end stations unless close, so user can place pivot freely;
  // Final destination step snaps magnetically to stations, endpoints, and mid-track T/Y-branches!
  const isPivotStep = isCurveMode && !hasPivot;
  let target: TrackBuildTargetSnap | null = null;
  let snapBadge: string | null = null;
  const guidelines: TrackBuildGuideline[] = [];

  if (!isPivotStep && snapping.snapGeometry) {
    const nodeHit = findBestNodeHit(
      state,
      hoverWorld.x,
      hoverWorld.y,
      18 * invZoom,
      draft.fromStationId
    );
    if (nodeHit) {
      target = {
        kind: nodeHit.isEndpoint ? 'endpoint' : 'station',
        station: nodeHit.station,
        iso: { x: nodeHit.x, y: nodeHit.y },
        geo: { lat: nodeHit.station.lat, lng: nodeHit.station.lng },
      };
      snapBadge = nodeHit.isEndpoint
        ? `SAMBUNG UJUNG ${nodeHit.station.code}`
        : nodeHit.station.isDepotOnly
          ? `SAMBUNG DEPO ${nodeHit.station.code}`
          : `SAMBUNG ${nodeHit.station.code}`;
    } else {
      const segHit = findNearestTrackHit(
        state,
        hoverWorld.x,
        hoverWorld.y,
        15 * invZoom,
        draft.fromSplit?.segId
      );
      if (segHit) {
        target = {
          kind: 'segment',
          seg: segHit.seg,
          progress01: segHit.progress01,
          iso: { x: segHit.x, y: segHit.y },
          geo: isoToGeo(segHit.x, segHit.y),
        };
        snapBadge = `CABANG REL (${Math.round(segHit.progress01 * 100)}%)`;
      }
    }
  }

  if (!target) {
    const snapped = applyAngleAndLengthSnapping({
      anchorIso: pivotAnchorIso,
      anchorGeo: pivotAnchorGeo,
      rawTargetIso: hoverWorld,
      refTangent,
      snapping,
    });
    target = {
      kind: 'free',
      iso: snapped.iso,
      geo: isoToGeo(snapped.iso.x, snapped.iso.y),
    };
    snapBadge = snapped.snapBadge;
    guidelines.push(...snapped.guidelines);
  }

  // Always show faint tangent reference guide from start when `snapGuidelines` is on
  if (snapping.snapGuidelines && startTangent && guidelines.length === 0) {
    const chord = Math.hypot(target.iso.x - startIso.x, target.iso.y - startIso.y);
    guidelines.push({
      p0: startIso,
      p1: {
        x: startIso.x + startTangent.x * Math.max(2.5, chord * 0.65),
        y: startIso.y + startTangent.y * Math.max(2.5, chord * 0.65),
      },
      color: 0x64748b,
    });
  }

  // Build curve points, waypoints, and exit tangent per Cities: Skylines mode!
  let previewPts: IsoPoint[] = [startIso, target.iso];
  let commitWaypoints: Array<[number, number]> = [];
  let exitTangentIso: { x: number; y: number } | undefined =
    normalizeVec(target.iso.x - startIso.x, target.iso.y - startIso.y) ?? startTangent;

  if (isPivotStep) {
    // Curve Step 1: Straight guide ray from start -> Pivot P1
    previewPts = [startIso, target.iso];
    commitWaypoints = [];
    exitTangentIso = normalizeVec(target.iso.x - startIso.x, target.iso.y - startIso.y) ?? undefined;
  } else if (isCurveMode && pivotIso) {
    // Curve Step 2: Authentic Cities: Skylines Quadratic Bezier P0 -> Pivot P1 -> Target P2!
    previewPts = sampleQuadraticBezier(startIso, pivotIso, target.iso, 24);
    commitWaypoints = [
      toPinnedGeoWaypoint(previewPts[6]),
      toPinnedGeoWaypoint(previewPts[12]),
      toPinnedGeoWaypoint(previewPts[18]),
    ];
    exitTangentIso =
      normalizeVec(target.iso.x - pivotIso.x, target.iso.y - pivotIso.y) ??
      normalizeVec(target.iso.x - startIso.x, target.iso.y - startIso.y) ??
      undefined;
    if (snapping.snapGuidelines) {
      guidelines.push(
        { p0: startIso, p1: pivotIso, color: 0x38bdf8 },
        { p0: pivotIso, p1: target.iso, color: 0x38bdf8 }
      );
    }
  } else if (mode === 'freeform' && startTangent) {
    // Freeform Continuous C1 Arc: leaves start STRICTLY tangent to `startTangent` and arcs gracefully to target!
    const dx = target.iso.x - startIso.x;
    const dy = target.iso.y - startIso.y;
    const chord = Math.hypot(dx, dy);
    const chordDir = normalizeVec(dx, dy);
    if (chord > 0.15 && chordDir) {
      // Natural circular-like reflected exit tangent: T1 = 2*(T0·C)*C - T0
      const dot = startTangent.x * chordDir.x + startTangent.y * chordDir.y;
      let t1 =
        dot > -0.2
          ? normalizeVec(2 * dot * chordDir.x - startTangent.x, 2 * dot * chordDir.y - startTangent.y)
          : chordDir;
      if (!t1) t1 = chordDir;
      const h = chord * 0.36;
      const c1 = { x: startIso.x + startTangent.x * h, y: startIso.y + startTangent.y * h };
      const c2 = { x: target.iso.x - t1.x * h, y: target.iso.y - t1.y * h };
      previewPts = sampleCubicBezier(startIso, c1, c2, target.iso, 24);
      const entryAngle = Math.abs(Math.acos(Math.max(-1, Math.min(1, dot))) * (180 / Math.PI));
      if (entryAngle > 2.5) {
        commitWaypoints = [
          toPinnedGeoWaypoint(previewPts[6]),
          toPinnedGeoWaypoint(previewPts[12]),
          toPinnedGeoWaypoint(previewPts[18]),
        ];
      }
      exitTangentIso = t1;
    }
  } else {
    // Straight mode (with optional legacy manual waypoints if present)
    if (draft.waypoints.length > 0) {
      const wIso = draft.waypoints.map(([la, ln]) => geoToIso(la, ln));
      previewPts = [startIso, ...wIso, target.iso];
      commitWaypoints = [...draft.waypoints];
      const prevPt = wIso[wIso.length - 1];
      exitTangentIso = normalizeVec(target.iso.x - prevPt.x, target.iso.y - prevPt.y) ?? exitTangentIso;
    } else {
      previewPts = [startIso, target.iso];
      commitWaypoints = [];
    }
  }

  // Telemetry: real km length, turn angle, curvature severity
  const lengthKm = computeHaversinePolylineKm(startGeo, commitWaypoints, target.geo);
  const firstDir =
    previewPts.length >= 2
      ? normalizeVec(previewPts[1].x - previewPts[0].x, previewPts[1].y - previewPts[0].y)
      : null;
  const entryBendDeg =
    startTangent && firstDir
      ? Math.abs(
          (wrapRad(Math.atan2(firstDir.y, firstDir.x) - Math.atan2(startTangent.y, startTangent.x)) *
            180) /
            Math.PI
        )
      : 0;

  let curveTotalTurnDeg = 0;
  if (isCurveMode && pivotIso) {
    const leg1 = normalizeVec(pivotIso.x - startIso.x, pivotIso.y - startIso.y);
    const leg2 = normalizeVec(target.iso.x - pivotIso.x, target.iso.y - pivotIso.y);
    if (leg1 && leg2) {
      curveTotalTurnDeg = Math.abs(
        (wrapRad(Math.atan2(leg2.y, leg2.x) - Math.atan2(leg1.y, leg1.x)) * 180) / Math.PI
      );
    }
  } else if (firstDir && exitTangentIso) {
    curveTotalTurnDeg = Math.abs(
      (wrapRad(Math.atan2(exitTangentIso.y, exitTangentIso.x) - Math.atan2(firstDir.y, firstDir.x)) *
        180) /
        Math.PI
    );
  }
  const internalStepBend = computePolylineMaxTurnDeg(previewPts);
  const maxBendDeg = Number(Math.max(entryBendDeg, internalStepBend * 3.5, curveTotalTurnDeg * 0.55).toFixed(1));

  // Signed relative display angle
  const displayVec = normalizeVec(target.iso.x - pivotAnchorIso.x, target.iso.y - pivotAnchorIso.y);
  const angleDeg =
    refTangent && displayVec
      ? Math.round(
          (wrapRad(
            Math.atan2(displayVec.y, displayVec.x) - Math.atan2(refTangent.y, refTangent.x)
          ) *
            180) /
            Math.PI
        )
      : displayVec
        ? Math.round((Math.atan2(displayVec.y, displayVec.x) * 180) / Math.PI)
        : 0;

  let severity: CitiesTrackPreviewResult['severity'] = 'ok';
  const rawWorldChord = Math.hypot(target.iso.x - pivotAnchorIso.x, target.iso.y - pivotAnchorIso.y);
  if (rawWorldChord < 0.25 && lengthKm < 0.2) {
    severity = 'too_short';
  } else if (entryBendDeg > 100 || curveTotalTurnDeg > 142 || maxBendDeg > 95) {
    severity = 'too_sharp';
  } else if (entryBendDeg > 52 || curveTotalTurnDeg > 92 || maxBendDeg > 52) {
    severity = 'sharp';
  }

  return {
    startIso,
    startGeo,
    startTangent,
    target,
    isPivotStep,
    pivotIso,
    previewPts,
    commitWaypoints,
    exitTangentIso,
    lengthKm,
    angleDeg,
    maxBendDeg,
    severity,
    snapBadge,
    guidelines,
  };
}

export interface RelativeStationNode {
  stationId: string;
  code: string;
  name: string;
  side: 'left' | 'current' | 'right';
}

export interface RelativeCorridorSequence {
  /** Ordered far-left -> near-left along the station's -along corridor */
  leftChain: RelativeStationNode[];
  current: RelativeStationNode;
  /** Ordered near-right -> far-right along the station's +along corridor */
  rightChain: RelativeStationNode[];
  /** Secondary branch neighbors off either throat (e.g. BKD off MRI, PSE off JNG) */
  branches: Array<RelativeStationNode & { side: 'left' | 'right' }>;
}

/**
 * Computes the relative left-to-right station sequence centered on `stationId` (and active deck `ground`/`upper`),
 * walking up to `maxHopsPerSide` passenger/depot stations in each direction following the straightest corridor continuation
 * while transparently traversing pure `isJunctionNode` nodes.
 */
export function buildRelativeCorridorSequence(
  state: Pick<GameState, 'stations' | 'segments'>,
  stationId: string,
  deck: 'ground' | 'upper' = 'ground',
  maxHopsPerSide = 3
): RelativeCorridorSequence | null {
  const centerSt = state.stations[stationId];
  if (!centerSt) return null;

  const emp = getCachedStationEmplasemen(state, stationId);
  const wantUpper = deck === 'upper' && Boolean(emp?.upperDeck);
  const deckFrame = wantUpper && emp?.upperDeck ? emp.upperDeck : emp;
  const axisX = deckFrame?.cosA ?? 1;
  const axisY = deckFrame?.sinA ?? 0;

  // Classify immediate incident segments into left (-along) vs right (+along) on the active deck
  const incident = getStationIncidentSegments(state, stationId);
  const deckUpperIds = new Set(emp?.upperDeck?.segmentIds ?? []);
  const deckSegs = emp?.upperDeck
    ? incident.filter((s) => (wantUpper ? deckUpperIds.has(s.id) : !deckUpperIds.has(s.id)))
    : incident;

  const connEndBySeg = new Map<string, 'left' | 'right'>();
  if (emp) {
    for (const c of emp.throatConnectors) {
      if (Boolean(c.isUpperDeck) === wantUpper) connEndBySeg.set(c.segId, c.end);
    }
  }

  const centerIso = geoToIso(centerSt.lat, centerSt.lng);
  const leftCands: Array<{ seg: TrackSegment; align: number; neighborId: string }> = [];
  const rightCands: Array<{ seg: TrackSegment; align: number; neighborId: string }> = [];

  for (const seg of deckSegs) {
    const otherId = seg.fromId === stationId ? seg.toId : seg.fromId;
    const otherSt = state.stations[otherId];
    if (!otherSt) continue;
    const oIso = geoToIso(otherSt.lat, otherSt.lng);
    const dir = normalizeVec(oIso.x - centerIso.x, oIso.y - centerIso.y);
    const dot = dir ? dir.x * axisX + dir.y * axisY : 0;
    const end = connEndBySeg.get(seg.id) ?? (dot >= 0 ? 'right' : 'left');
    // Prefer straightest non-depot main corridor candidate first
    const isDepotSpur =
      otherSt.isDepotOnly ||
      (otherSt.hasDepot && getStationIncidentSegments(state, otherId).length === 1);
    const align = Math.abs(dot) + (isDepotSpur ? -0.35 : 0);
    if (end === 'left') leftCands.push({ seg, align, neighborId: otherId });
    else rightCands.push({ seg, align, neighborId: otherId });
  }

  leftCands.sort((a, b) => b.align - a.align);
  rightCands.sort((a, b) => b.align - a.align);

  // Follow straightest corridor continuation through optional junction nodes
  const walkDirection = (
    firstNeighborId: string,
    side: 'left' | 'right',
    visitedGlobal: Set<string>
  ): RelativeStationNode[] => {
    const out: RelativeStationNode[] = [];
    let prevId = stationId;
    let curId = firstNeighborId;
    let prevIso = centerIso;
    let guard = 0;

    while (out.length < maxHopsPerSide && guard < 12) {
      guard++;
      if (visitedGlobal.has(curId)) break;
      const curSt = state.stations[curId];
      if (!curSt) break;
      visitedGlobal.add(curId);
      const curIso = geoToIso(curSt.lat, curSt.lng);
      const inVec = normalizeVec(curIso.x - prevIso.x, curIso.y - prevIso.y);

      if (!curSt.isJunctionNode) {
        out.push({
          stationId: curSt.id,
          code: curSt.code,
          name: curSt.name,
          side,
        });
      }

      // Find straightest outgoing segment from `curId` (excluding `prevId`)
      const nextSegs = getStationIncidentSegments(state, curId);
      let bestNext: { id: string; score: number } | null = null;
      for (const s of nextSegs) {
        const candId = s.fromId === curId ? s.toId : s.fromId;
        if (candId === prevId || visitedGlobal.has(candId)) continue;
        const candSt = state.stations[candId];
        if (!candSt) continue;
        const candIso = geoToIso(candSt.lat, candSt.lng);
        const outVec = normalizeVec(candIso.x - curIso.x, candIso.y - curIso.y);
        const straightDot = inVec && outVec ? inVec.x * outVec.x + inVec.y * outVec.y : 0;
        const score = straightDot + (candSt.isDepotOnly ? -0.45 : 0);
        if (!bestNext || score > bestNext.score) {
          bestNext = { id: candId, score };
        }
      }
      if (!bestNext || bestNext.score < -0.25) break;
      prevId = curId;
      prevIso = curIso;
      curId = bestNext.id;
    }
    return out;
  };

  const visited = new Set<string>([stationId]);
  const leftWalk = leftCands[0] ? walkDirection(leftCands[0].neighborId, 'left', visited) : [];
  const rightWalk = rightCands[0] ? walkDirection(rightCands[0].neighborId, 'right', visited) : [];

  // Any remaining secondary throat neighbors become clean branch quick-jumps
  const branches: Array<RelativeStationNode & { side: 'left' | 'right' }> = [];
  const addBranch = (candId: string, side: 'left' | 'right') => {
    // Resolve past single junction node if needed
    let cur = state.stations[candId];
    if (cur?.isJunctionNode) {
      const next = getStationIncidentSegments(state, cur.id)
        .map((s) => (s.fromId === cur!.id ? s.toId : s.fromId))
        .find((id) => id !== stationId && !state.stations[id]?.isJunctionNode);
      if (next) cur = state.stations[next];
    }
    if (!cur || cur.isJunctionNode || visited.has(cur.id)) return;
    visited.add(cur.id);
    branches.push({
      stationId: cur.id,
      code: cur.code,
      name: cur.name,
      side,
    });
  };

  for (const c of leftCands.slice(1)) addBranch(c.neighborId, 'left');
  for (const c of rightCands.slice(1)) addBranch(c.neighborId, 'right');

  return {
    leftChain: leftWalk.reverse(), // ordered far-left -> near-left!
    current: {
      stationId: centerSt.id,
      code: centerSt.code,
      name: centerSt.name,
      side: 'current',
    },
    rightChain: rightWalk, // ordered near-right -> far-right!
    branches,
  };
}
