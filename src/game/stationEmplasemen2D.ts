import {
  getDepotGeoPosition,
  getStationPlatformCount,
  isDoubleTrackStation,
  stationHasMapDepot,
} from '../sim/engine';
import type { GameState, SignalAspect, Station, Trainset } from '../sim/types';
import { geoToIso, type IsoPoint } from './isoProjection';
import {
  getSegmentPolyline,
  isSegmentReversed,
  samplePolylineWithNormal,
  sampleSmoothTurnoutEase,
} from './trackSpline';

/** Right-hand running lateral offset for Double Track parallel lanes (world px) */
export const DOUBLE_TRACK_LANE_OFFSET = 0.55;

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
}

export interface DepoYardLayout {
  stationId: string;
  code: string;
  center: IsoPoint;
  angle: number;
  cosA: number;
  sinA: number;
  /** Number of distinct parallel stabling sidings (3 menengah, 4 besar) */
  sidingCount: number;
  lanePitch: number;
  sidingHalfLen: number;
  throatLen: number;
  /** Local lateral offset of each stabling siding D1..DN */
  sidingAcross: number[];
}

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

export function toRomanTrack(n: number): string {
  return ROMAN_NUMERALS[n - 1] ?? String(n);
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
 * - Kecil: 2 tracks (or 3 if upgraded)
 * - Menengah: 3–4 tracks (4 if double-track or upgraded)
 * - Besar: 4–6 tracks (scales with logical platformCount, clearly distinct from menengah/kecil!)
 */
export function resolveVisualTrackCount(
  station: Pick<Station, 'stationClass' | 'platformCount'>,
  doubleTrack: boolean
): number {
  const logical = getStationPlatformCount(station);
  if (station.stationClass === 'kecil') {
    return Math.max(2, Math.min(3, logical));
  }
  if (station.stationClass === 'menengah') {
    const target = doubleTrack ? Math.max(3, Math.min(4, logical)) : Math.max(3, Math.min(4, logical));
    return target;
  }
  // Besar hub: clearly bigger emplasemen (4 tracks if logical <= 4, 5 if 5, 6 if >= 6)
  return Math.max(4, Math.min(6, logical));
}

/**
 * Builds the non-overlapping PPKA Station Emplasemen geometry for a station.
 * - Track positions align with mainline double-track offset (±DOUBLE_TRACK_LANE_OFFSET) wherever space permits.
 * - Strictly clamped to <= 40% of nearest-neighbor station distance so adjacent yards NEVER overlap or intersect!
 */
export function buildStationEmplasemenLayout(
  state: Pick<GameState, 'stations' | 'segments'>,
  station: Station
): StationEmplasemenLayout {
  const center = geoToIso(station.lat, station.lng);
  const doubleTrack = isDoubleTrackStation(state, station.id);
  const { angle, minSegLen } = computeStationCorridorAngle(state, station);
  const nearestDist = computeNearestStationDist(state.stations, station);
  const logicalPlatformCount = getStationPlatformCount(station);
  const visualTrackCount = resolveVisualTrackCount(station, doubleTrack);

  // Adaptive non-overlapping half-length: strictly <= 40% of nearest station & <= 42% of shortest connected segment!
  const desiredOuterHalfLen =
    station.stationClass === 'besar'
      ? 4.8
      : station.stationClass === 'menengah'
        ? 3.5
        : 2.3;
  const maxSafeHalfLen = Math.min(nearestDist * 0.39, minSegLen * 0.41);
  const outerThroatHalfLen = Math.max(0.95, Math.min(desiredOuterHalfLen, maxSafeHalfLen));

  // Proportional zones along station axis: [ -outer .. -inner ] = scissor/approach throat, [ -inner .. -plat ] = diverging wesel, [ -plat .. +plat ] = straight PERON!
  const platformHalfLen = outerThroatHalfLen * (doubleTrack ? 0.48 : 0.56);
  const innerThroatHalfLen = outerThroatHalfLen * (doubleTrack ? 0.76 : 0.90);

  // Track-to-track lateral spacing:
  // On double-track stations, base pitch matches 2 * DOUBLE_TRACK_LANE_OFFSET (1.10 world px) so Tracks II & III
  // align seamlessly with the incoming/outgoing right-hand double tracks!
  // Gently tighten pitch only on ultra-dense urban clusters (nearestDist < 4.5 px) so outer loops never cross neighbors.
  const densityTighten = nearestDist < 4.5 ? Math.max(0.72, nearestDist / 4.8) : 1.0;
  const basePitch = DOUBLE_TRACK_LANE_OFFSET * 2 * densityTighten;
  const lanePitch =
    visualTrackCount >= 6
      ? basePitch * 0.88
      : basePitch;

  // Compute exact track lane offsets (`across`) & island/side PERON slabs per track count
  const lanes: EmplasemenTrackLane[] = [];
  const platforms: EmplasemenPlatformSlab[] = [];

  // Helper: map 1..visualTrackCount symmetrically around 0, ensuring II & III sit at -0.5*pitch & +0.5*pitch on double-track!
  if (doubleTrack && visualTrackCount >= 4) {
    // 4 tracks: [-1.5, -0.5, +0.5, +1.5] -> II (-0.5) & III (+0.5) are straight through mainlines; I & IV are loops!
    // 5 tracks: [-1.5, -0.5, +0.5, +1.5, +2.5]
    // 6 tracks: [-2.5, -1.5, -0.5, +0.5, +1.5, +2.5] -> III (-0.5) & IV (+0.5) or II (-0.5) & III (+0.5)
    // Keep Track 2 at -0.5*pitch and Track 3 at +0.5*pitch consistently so simulation's getPreferredPlatformOrder (2/3 main) ALWAYS matches the straight rails!
    const acrossMap: Record<number, number[]> = {
      4: [-1.5, -0.5, 0.5, 1.5],
      5: [-1.5, -0.5, 0.5, 1.5, 2.5],
      6: [-1.5, -0.5, 0.5, 1.5, -2.5, 2.5],
    };
    const rawSlots = acrossMap[visualTrackCount] ?? acrossMap[4];
    // Sort visually from top (-across) to bottom (+across) while keeping logical Track 2 & 3 as the center straight pair:
    // For 6 tracks, center pair is indices 2 & 3 (Tracks III & IV visually, or label them I..VI with II/III mapped cleanly):
    // Even cleaner: assign trackNo 1..N sequentially top-to-bottom AND mark the two center lanes closest to ±0.5*pitch as straight mainlines!
    const sortedMults = [...rawSlots].sort((a, b) => a - b);
    for (let i = 0; i < visualTrackCount; i++) {
      const trackNo = i + 1;
      const mult = sortedMults[i];
      const isMain = Math.abs(Math.abs(mult) - 0.5) < 0.05;
      lanes.push({
        trackNo,
        roman: toRomanTrack(trackNo),
        across: mult * lanePitch,
        isMainline: isMain,
        platformHalfLen,
      });
    }

    // Island PERON slabs between adjacent outer/inner track pairs (Gambir style: I-II, III-IV, plus outer V-VI for 6-track hubs!)
    for (let i = 0; i + 1 < lanes.length; i += 2) {
      const topLane = lanes[i];
      const botLane = lanes[i + 1];
      const gap = Math.abs(botLane.across - topLane.across);
      platforms.push({
        id: `PERON_${i / 2 + 1}`,
        acrossCenter: (topLane.across + botLane.across) * 0.5,
        width: gap * 0.64,
        halfLen: platformHalfLen * 0.86,
        tracks: [topLane.trackNo, botLane.trackNo],
      });
    }
    if (lanes.length % 2 === 1) {
      const last = lanes[lanes.length - 1];
      platforms.push({
        id: `PERON_SIDE`,
        acrossCenter: last.across + lanePitch * 0.48,
        width: lanePitch * 0.44,
        halfLen: platformHalfLen * 0.82,
        tracks: [last.trackNo],
      });
    }
  } else if (visualTrackCount === 3) {
    // 3-track menengah layout: Track I (-pitch), Track II (0 straight mainline), Track III (+pitch)
    // Island PERON between I-II + side PERON below III
    const mults = [-1.0, 0.0, 1.0];
    for (let i = 0; i < 3; i++) {
      const trackNo = i + 1;
      lanes.push({
        trackNo,
        roman: toRomanTrack(trackNo),
        across: mults[i] * lanePitch,
        isMainline: doubleTrack ? i === 1 || i === 2 : i === 1,
        platformHalfLen,
      });
    }
    platforms.push({
      id: 'PERON_1',
      acrossCenter: -0.5 * lanePitch,
      width: lanePitch * 0.60,
      halfLen: platformHalfLen * 0.84,
      tracks: [1, 2],
    });
    platforms.push({
      id: 'PERON_2',
      acrossCenter: 1.44 * lanePitch,
      width: lanePitch * 0.42,
      halfLen: platformHalfLen * 0.78,
      tracks: [3],
    });
  } else {
    // 2-track kecil station: Track I (straight mainline at 0 or -0.5*pitch) + Track II (passing loop / parallel track) + 1 compact PERON!
    const mults = doubleTrack ? [-0.5, 0.5] : [0.0, 1.0];
    for (let i = 0; i < 2; i++) {
      const trackNo = i + 1;
      lanes.push({
        trackNo,
        roman: toRomanTrack(trackNo),
        across: mults[i] * lanePitch,
        isMainline: doubleTrack ? true : i === 0,
        platformHalfLen,
      });
    }
    platforms.push({
      id: 'PERON_1',
      acrossCenter: (lanes[0].across + lanes[1].across) * 0.5,
      width: lanePitch * 0.56,
      halfLen: platformHalfLen * 0.82,
      tracks: [1, 2],
    });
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
    const extraStep = Math.max(0, Math.round(Math.abs(lane.across - parentMain.across) / lanePitch) - 1);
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

  // Double Scissor Crossover (W5A/W6A left, W7A/W8A right) on double-track stations with >= 2 mainlines (just like Gambir diagram!)
  if (doubleTrack && mainLanes.length >= 2 && topMain !== botMain) {
    const xInner = innerThroatHalfLen + (outerThroatHalfLen - innerThroatHalfLen) * 0.16;
    const xOuter = outerThroatHalfLen * 0.96;
    // Left scissor X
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
    // Right scissor X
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
  const sigOffset = lanePitch * 0.24;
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
    cosA: Math.cos(angle),
    sinA: Math.sin(angle),
    isDoubleTrack: doubleTrack,
    logicalPlatformCount,
    visualTrackCount,
    lanePitch,
    platformHalfLen,
    innerThroatHalfLen,
    outerThroatHalfLen,
    totalHalfWidth: maxAcross + lanePitch * 0.45,
    lanes,
    platforms,
    wesels,
    signals,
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
  const { angle: corrAngle } = computeStationCorridorAngle(state, station);
  const distFromSt = Math.hypot(center.x - sp.x, center.y - sp.y);

  const sidingCount = station.stationClass === 'besar' ? 4 : 3;
  const lanePitch = 0.72;
  const sidingHalfLen = Math.min(2.6, Math.max(1.3, distFromSt * 0.28));
  const throatLen = sidingHalfLen * 0.55;
  const sidingAcross: number[] = [];
  for (let i = 0; i < sidingCount; i++) {
    sidingAcross.push((i - (sidingCount - 1) * 0.5) * lanePitch);
  }

  return {
    stationId: station.id,
    code: station.code,
    center,
    angle: corrAngle,
    cosA: Math.cos(corrAngle),
    sinA: Math.sin(corrAngle),
    sidingCount,
    lanePitch,
    sidingHalfLen,
    throatLen,
    sidingAcross,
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
  const sig = `${dbl}_${pCount}_${st.unlocked ? 1 : 0}`;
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
  const hit = depoCache.get(stationId);
  if (hit) return hit;
  const st = state.stations[stationId];
  if (!st) return null;
  const built = buildDepoYardLayout(state, st);
  if (built) depoCache.set(stationId, built);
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

  // When parked/boarding/waiting at a station platform (progress ~0), center neatly inside the platform zone
  const isStoppedAtPlatform =
    train.status !== 'running' &&
    !(train.status === 'waiting_signal' && typeof train.signalStopProgress === 'number' && train.signalStopProgress > 0.02);

  let clampedHeadArc: number;
  if (isStoppedAtPlatform) {
    const stLayout = getCachedStationEmplasemen(game, train.lastStationId);
    const platHeadOffset = stLayout ? Math.min(stLayout.platformHalfLen * 0.82, effectiveConsistLen * 0.5) : 0;
    const stationArc =
      train.lastStationId === activeItem.fromStId ? activeItem.startArc : activeItem.endArc;
    const desiredHead = Math.max(
      Math.min(arc.totalLen, effectiveConsistLen),
      stationArc + platHeadOffset
    );
    clampedHeadArc = Math.max(0, Math.min(arc.totalLen, desiredHead));
  } else {
    const minHeadArc = Math.min(arc.totalLen, effectiveConsistLen);
    clampedHeadArc = Math.max(minHeadArc, Math.min(arc.totalLen, rawHeadArc));
  }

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
    const depTrack =
      segItem.segId === activeItem.segId
        ? train.departingPlatformTrack ?? train.assignedPlatformTrack
        : null;
    if (fromLayout && depTrack && localS < fromLayout.outerThroatHalfLen) {
      const targetAcross = getLaneAcrossForPlatformTrack(fromLayout, depTrack);
      const platShift = mapEmplasemenAcrossToTravelNormal(fromLayout, targetAcross, basePt.angle);
      if (localS <= fromLayout.platformHalfLen) {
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
    const distToEnd = segItem.poly.totalLen - localS;
    const appTrack =
      segItem.segId === activeItem.segId ? train.approachingPlatformTrack : null;
    if (toLayout && appTrack && distToEnd < toLayout.outerThroatHalfLen) {
      const targetAcross = getLaneAcrossForPlatformTrack(toLayout, appTrack);
      const platShift = mapEmplasemenAcrossToTravelNormal(toLayout, targetAcross, basePt.angle);
      if (distToEnd <= toLayout.platformHalfLen) {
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
