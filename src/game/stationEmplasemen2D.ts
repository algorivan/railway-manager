import { isDoubleTrackStation, isTrainKrlCorridorUser } from '../sim/blockSignaling';
import {
  getDepotGeoPosition,
  getStationPlatformCount,
  getStationTrackCount,
  isDoubleDoubleTrackSegment,
  stationHasMapDepot,
} from '../sim/facilities';
import {
  getStationFreightTerminal,
  isFreightRoute,
  isFreightTrainset,
  stationAllowsFreightTerminal,
} from '../sim/freight';
import {
  evaluateStationTrackRoutingPolicy,
  getActiveMapOverrides,
  getActiveMapOverridesRev,
  getBuiltInSegmentId,
  toTrainServiceCategory,
  type CustomEmplasemenSignalSpec,
} from '../sim/mapOverrides';
import { pickStraightestTrack } from '../sim/straightTrack';
import type { GameState, Route, SignalAspect, Station, TrackSegment, Trainset } from '../sim/types';
import { geoToIso, type IsoPoint } from './isoProjection';
import { isStationTrackRole } from '../sim/stationTrackRoles';
import {
  resolveStationLayoutConfig,
  stationHasIntegratedDepot,
  toRomanNumeral,
  type EmplasemenTrackRole,
  type EmplasemenVerificationStatus,
  type IntegratedBalaiYasaSpec,
  type IntegratedDepotSpec,
  type IntegratedFreightSpec,
  type StationLayoutVariantId,
  type StationPlatformSpec,
  type StationTrackSpec,
  type StationWeselSpec,
} from './stationLayoutConfig';
import {
  extractPolylineSubRange,
  getSegmentPolyline,
  invalidateTrackSplineCache,
  isSegmentReversed,
  samplePolylineWithNormal,
  sampleSmoothTurnoutEase,
} from './trackSpline';

/** Right-hand running lateral offset for Double Track parallel lanes (1/3 scale = 0.18 world px) */
export const DOUBLE_TRACK_LANE_OFFSET = 0.18;

/** Center-to-center lateral pair offset on Jatinegara–Bekasi Double-Double Track (North KAJJ = -0.36, South KRL = +0.36 -> 4 rails at ±0.54, ±0.18!) */
export const DDT_TRACK_PAIR_OFFSET = 0.36;

/**
 * Resolves the signed lateral shift along `(nx, ny)` for a Jatinegara–Bekasi DDT track pair:
 * - South double track (`+y` screen-south): dedicated KRL Commuter Line
 * - North double track (`-y` screen-north): dedicated KA Jarak Jauh
 */
export function getDdtLateralPairShift(nx: number, ny: number, isKrl: boolean): number {
  const southSign = Math.abs(ny) >= 0.05 ? (ny >= 0 ? 1 : -1) : nx >= 0 ? 1 : -1;
  return (isKrl ? southSign : -southSign) * DDT_TRACK_PAIR_OFFSET;
}

/**
 * Returns true when a route traversing `SEG_CKI_MRI` (Gambir – Cikini – Manggarai) uses Manggarai's
 * dedicated descending wesel ramp down to Ground Level (Peron Tingkat Dasar), rather than staying
 * on the Upper Deck (Lt. 2 Layang — Jakarta–Bogor mainline!).
 */
export function isRouteUsingManggaraiGroundRamp(
  route: Pick<Route, 'segmentIds' | 'serviceType'> | null | undefined
): boolean {
  if (!route) return false;
  if (!route.segmentIds.includes('SEG_CKI_MRI')) return false;
  return !route.segmentIds.includes('SEG_MRI_TEB');
}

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
  /** True when this throat connector attaches to the elevated upper deck (e.g. Manggarai Bogor Line!) */
  isUpperDeck?: boolean;
  /** Direct straight centerline connector from station throat -> exact trimmed open-line segment endpoint */
  centerLine: StraightLine2D;
  /** Direct straight rail connectors aligned cleanly to station mainlines (±0.18 or 0.0) */
  rails: StraightLine2D[];
}

export interface EmplasemenTrackLane {
  /** Logical 1-based passenger track number (undefined for depot_siding / balai_yasa_siding / dead_end stubs!) */
  trackNo?: number;
  /** Display label ('I'..'XI', 'D1'..'D4', 'BY1'..'BY3', 'B1') */
  roman: string;
  role: EmplasemenTrackRole;
  /** Signed lateral offset across station local frame (world px) */
  across: number;
  /** Whether this lane is a straight-through continuous mainline */
  isMainline: boolean;
  /** 'both' = rejoins mainline at left & right; 'left' | 'right' = dead-end stub/terminus track connected at one end */
  connectsAt: 'both' | 'left' | 'right';
  /** Half-length of the straight track section (world px) */
  platformHalfLen: number;
  /** Optional smooth throat arrival offset at -outerThroatHalfLen (e.g. DDT center island platform split or Bekasi DDT transition!) */
  throatLeftAcross?: number;
  /** Optional smooth throat arrival offset at +outerThroatHalfLen */
  throatRightAcross?: number;
  /** Whether smooth throat splay starts at innerThroatHalfLen (true) vs platformHalfLen (false/default) */
  splayFromInnerThroat?: boolean;
}

export interface EmplasemenPlatformSlab {
  id: string;
  kind: 'island' | 'side';
  /** Center lateral coordinate across the station frame (world px) */
  acrossCenter: number;
  /** Optional longitudinal center offset along the station axis (world px, default 0) */
  alongCenter?: number;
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
  kind:
    | 'turnout'
    | 'scissor_upper'
    | 'scissor_lower'
    | 'depot_lead'
    | 'balai_yasa_lead'
    | 'freight_lead';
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

/** Elevated 2nd-level viaduct deck geometry for multi-level hubs (e.g. Stasiun Manggarai Sentral!) */
export interface EmplasemenUpperDeckLayout {
  label: string;
  segmentIds: string[];
  center: IsoPoint;
  angle: number;
  cosA: number;
  sinA: number;
  isDoubleTrack: boolean;
  visualTrackCount: number;
  lanePitch: number;
  platformHalfLen: number;
  innerThroatHalfLen: number;
  outerThroatHalfLen: number;
  totalHalfWidth: number;
  lanes: EmplasemenTrackLane[];
  platforms: EmplasemenPlatformSlab[];
  wesels: EmplasemenWesel[];
  signals: EmplasemenSignalHead[];
}

/** Dedicated descending wesel ramp at Manggarai routing Gambir KA Jarak Jauh from Cikini viaduct down to Ground Level */
export interface EmplasemenUpperToGroundRamp {
  label: string;
  sourceSegId: string;
  centerPts: Array<{ x: number; y: number; angle: number; nx: number; ny: number }>;
  railLeftPts: IsoPoint[];
  railRightPts: IsoPoint[];
  /** Connecting steel rails bridging groundEntryPt cleanly into Ground Level Tracks I & II (zero gap!) */
  groundBridgeRails: StraightLine2D[];
  upperSwitchPt: IsoPoint;
  groundEntryPt: IsoPoint;
  /** Exact arc distance from Manggarai center to `upperSwitchPt` along `sourceSegId` */
  switchArcFromStation?: number;
  /** Exact arc distance from Manggarai center to `groundEntryPt` along Ground Level */
  groundEntryArcFromStation?: number;
}

export interface StationEmplasemenLayout {
  stationId: string;
  code: string;
  name: string;
  stationClass: Station['stationClass'];
  variant: StationLayoutVariantId;
  verification: EmplasemenVerificationStatus;
  /** True for dead-end head termini (e.g. Jakarta Kota / Beos) where NO tracks pass straight through */
  isTerminus?: boolean;
  /** Closed concourse / buffer-stop end on a head terminus ('left' = -along) */
  terminusDeadEnd?: 'left' | 'right';
  integratedDepot?: IntegratedDepotSpec;
  integratedBalaiYasa?: IntegratedBalaiYasaSpec;
  integratedFreight?: IntegratedFreightSpec;
  /** Elevated upper deck for multi-level hubs (e.g. Manggarai Jakarta–Bogor viaduct!) */
  upperDeck?: EmplasemenUpperDeckLayout;
  /** Dedicated descending wesel ramp from Upper Deck (`SEG_CKI_MRI`) to Ground Level for Gambir KA Jarak Jauh! */
  upperToGroundRamp?: EmplasemenUpperToGroundRamp;
  center: IsoPoint;
  /** Corridor orientation angle in world radians (axis +along) */
  angle: number;
  cosA: number;
  sinA: number;
  isDoubleTrack: boolean;
  /** Logical platform count from simulation */
  logicalPlatformCount: number;
  /** Rendered distinct passenger track count (excluding depot_siding / balai_yasa_siding / dead_end stubs) */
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

export type EmplasemenDeckFrame = Pick<
  StationEmplasemenLayout,
  | 'center'
  | 'angle'
  | 'cosA'
  | 'sinA'
  | 'isDoubleTrack'
  | 'lanePitch'
  | 'platformHalfLen'
  | 'innerThroatHalfLen'
  | 'outerThroatHalfLen'
  | 'lanes'
  | 'platforms'
  | 'wesels'
  | 'signals'
> & {
  isTerminus?: boolean;
  terminusDeadEnd?: 'left' | 'right';
  isUpperDeck?: boolean;
};

/**
 * Resolves the exact deck (ground level vs elevated upper deck) on `layout` that serves `segId`.
 * For Manggarai (`MRI`):
 * - Bogor Line (`SEG_CKI_MRI` <-> `SEG_MRI_TEB`) stays strictly on `layout.upperDeck` (Lt. 2 Layang)!
 * - Gambir KA Jarak Jauh traversing `SEG_CKI_MRI` without `SEG_MRI_TEB` routes down the dedicated
 *   descending wesel ramp onto Ground Level (`Peron Tingkat Dasar`)!
 */
export function resolveStationDeckForSegment(
  layout: StationEmplasemenLayout,
  segId: string | undefined,
  route?: Pick<Route, 'segmentIds' | 'serviceType'> | null
): EmplasemenDeckFrame {
  if (
    layout.stationId === 'MRI' &&
    segId === 'SEG_CKI_MRI' &&
    isRouteUsingManggaraiGroundRamp(route)
  ) {
    return layout;
  }
  if (segId && layout.upperDeck && layout.upperDeck.segmentIds.includes(segId)) {
    return { ...layout.upperDeck, isUpperDeck: true };
  }
  return layout;
}

/** Returns the world center of a station's integrated Depo zone (`depot_siding` lanes), or null if none. */
export function getIntegratedDepotWorldCenter(layout: StationEmplasemenLayout): IsoPoint | null {
  const depoLanes = layout.lanes.filter((l) => l.role === 'depot_siding');
  if (depoLanes.length === 0) return null;
  const avgAcross = depoLanes.reduce((s, l) => s + l.across, 0) / depoLanes.length;
  return emplasemenLocalToWorld(layout, 0, avgAcross);
}

/** Returns the world center of a station's integrated Balai Yasa zone (`balai_yasa_siding` lanes), or null if none. */
export function getIntegratedBalaiYasaWorldCenter(layout: StationEmplasemenLayout): IsoPoint | null {
  const byLanes = layout.lanes.filter((l) => l.role === 'balai_yasa_siding');
  if (byLanes.length === 0) return null;
  const avgAcross = byLanes.reduce((s, l) => s + l.across, 0) / byLanes.length;
  return emplasemenLocalToWorld(layout, 0, avgAcross);
}

/** Returns the world center of a station's integrated Freight Terminal zone (`freight_siding` lanes), or null if none. */
export function getIntegratedFreightWorldCenter(layout: StationEmplasemenLayout): IsoPoint | null {
  const freightLanes = layout.lanes.filter((l) => l.role === 'freight_siding');
  if (freightLanes.length === 0) return null;
  const avgAcross = freightLanes.reduce((s, l) => s + l.across, 0) / freightLanes.length;
  return emplasemenLocalToWorld(layout, 0, avgAcross);
}

type EmplasemenStateInput = Pick<GameState, 'stations' | 'segments'> &
  Partial<Pick<GameState, 'freightTerminals' | 'company'>>;

function resolveStationFreightLevel(state: EmplasemenStateInput, stationId: string): number {
  if (!stationAllowsFreightTerminal(stationId)) return 0;
  if (state.freightTerminals) {
    return state.freightTerminals[stationId]?.level ?? 0;
  }
  if (state.company) {
    return getStationFreightTerminal(
      { freightTerminals: state.freightTerminals, company: state.company },
      stationId
    ).level;
  }
  return 0;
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

/** Inverse of `emplasemenLocalToWorld`: converts world coordinates `(wx, wy)` into station-local `(along, across)` */
export function worldToEmplasemenLocal(
  layout: Pick<StationEmplasemenLayout, 'center' | 'cosA' | 'sinA'>,
  wx: number,
  wy: number
): { along: number; across: number } {
  const dx = wx - layout.center.x;
  const dy = wy - layout.center.y;
  return {
    along: dx * layout.cosA + dy * layout.sinA,
    across: -dx * layout.sinA + dy * layout.cosA,
  };
}

/**
 * Samples smooth C1 S-curve railway turnout geometry between `fromLocal` and `toLocal`
 * so transitions between mainlines and passing loops / sidings are tangent-continuous with zero sharp kinks!
 */
export function sampleWeselLinePoints(
  layout: Pick<StationEmplasemenLayout, 'center' | 'cosA' | 'sinA'>,
  fromLocal: { along: number; across: number },
  toLocal: { along: number; across: number },
  steps = 6
): Array<{ x: number; y: number; angle: number }> {
  const n = Math.max(2, steps);
  const dAlong = toLocal.along - fromLocal.along;
  const dAcross = toLocal.across - fromLocal.across;
  const pts: IsoPoint[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const ease = sampleSmoothTurnoutEase(u).value;
    const along = fromLocal.along + dAlong * u;
    const across = fromLocal.across + dAcross * ease;
    pts.push(emplasemenLocalToWorld(layout, along, across));
  }
  const out: Array<{ x: number; y: number; angle: number }> = [];
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    out.push({
      x: pts[i].x,
      y: pts[i].y,
      angle: Math.atan2(next.y - prev.y, next.x - prev.x),
    });
  }
  return out;
}

/**
 * Resolves the exact station-local lateral (`across`) throat anchor for an incident segment:
 * - Jakarta Kota (`JAKK`): each of the 3 corridors exits independently from its own track pair
 *   (`IV–V` Pasar Senen, `XI–XII` Manggarai, `VIII–IX` Kampung Bandan / Angke) — ZERO pinch stacking!
 * - Bekasi (`BKS`): West DDT (`SEG_KRJ_BKS`) centers at `0`, East Double Track (`SEG_BKS_BKST`) centers on `II–III` (`-0.36`)!
 * - All standard stations: `0`.
 */
export function getStationSegmentThroatAcross(
  layout: Pick<EmplasemenDeckFrame, 'lanes'> & { stationId?: string; variant?: StationLayoutVariantId },
  segId: string | undefined
): number {
  if (!segId) return 0;
  if (layout.stationId) {
    const customThroat =
      getActiveMapOverrides().stationLayouts[layout.stationId]?.throatAcrossBySegId?.[segId];
    if (typeof customThroat === 'number' && Number.isFinite(customThroat)) {
      return customThroat;
    }
  }
  // A map can replace a built-in segment, or split it at a junction; the corridor stays the same.
  const builtInSegId = getBuiltInSegmentId(segId);
  const pairCenter = (aNo: number, bNo: number): number | null => {
    const a = layout.lanes.find((l) => l.trackNo === aNo);
    const b = layout.lanes.find((l) => l.trackNo === bNo);
    return a && b ? (a.across + b.across) * 0.5 : null;
  };
  if (layout.variant === 'jakarta_kota_terminus' || layout.stationId === 'JAKK') {
    if (segId === 'SEG_JAKK_KPB') return pairCenter(4, 5) ?? 0;
    if (builtInSegId === 'SEG_JAKK_JAY') return pairCenter(11, 12) ?? 0;
  }
  if (layout.variant === 'bks_ddt_hub_8j' || layout.stationId === 'BKS') {
    // East Double Track (`SEG_BKS_BKST`) fuses dead-straight onto North KAJJ mainlines II (-0.54) & III (-0.18) -> center -0.36!
    if (builtInSegId === 'SEG_BKS_BKST') {
      return pairCenter(2, 3) ?? -DDT_TRACK_PAIR_OFFSET;
    }
  }
  if (layout.variant === 'jng_hub_6j' || layout.stationId === 'JNG') {
    // Jatinegara: II-III straight KAJJ (`SEG_POK_JNG` <-> Bekasi DDT North), IV-V straight KRL (`SEG_MTR_JNG` <-> Bekasi DDT South)!
    if (segId === 'SEG_POK_JNG') return pairCenter(2, 3) ?? -DDT_TRACK_PAIR_OFFSET;
    if (segId === 'SEG_MTR_JNG') return pairCenter(4, 5) ?? DDT_TRACK_PAIR_OFFSET;
  }
  if (layout.variant === 'thb_hub_6j' || layout.stationId === 'THB') {
    // Tanah Abang: I-II Rangkasbitung on WEST (+across, `SEG_THB_PLM`), IV-V Angke/Manggarai on EAST (-across, `SEG_DU_THB` <-> `SEG_THB_KAT`)!
    if (segId === 'SEG_THB_PLM') return pairCenter(1, 2) ?? 0.72;
    if (segId === 'SEG_DU_THB' || segId === 'SEG_THB_KAT') return pairCenter(4, 5) ?? -0.36;
  }
  if (layout.variant === 'du_hub_5j' || layout.stationId === 'DU') {
    // Duri: I-II Tangerang on WEST (+across at +82.5 deg axis, `SEG_DU_GRG`), III-IV Angke <-> Tanah Abang (`SEG_AK_DU` <-> `SEG_DU_THB`)!
    if (segId === 'SEG_DU_GRG') return pairCenter(1, 2) ?? 0.72;
    if (segId === 'SEG_AK_DU' || segId === 'SEG_DU_THB') return pairCenter(3, 4) ?? 0;
  }
  if (layout.variant === 'manggarai_multilevel' || layout.stationId === 'MRI') {
    // Manggarai Ground: I-II North (JNG<->GMR ramp), III-IV Center (JNG<->THB), V-VI South (THB<->BOO / BKD)!
    if (segId === 'SEG_MRI_BKD') return pairCenter(5, 6) ?? 0.72;
    if (segId === 'SEG_SUD_MRI' || segId === 'SEG_MRI_MTR') return pairCenter(3, 4) ?? 0;
  }
  return 0;
}

/**
 * Finds the straight throat connector rail on `layout` for `segId` whose open-line endpoint (`p1`)
 * sits closest to `targetSegWorldPt` (exact right-hand rail matching!).
 */
export function findMatchingThroatConnectorRail(
  layout: Pick<StationEmplasemenLayout, 'throatConnectors'>,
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

export function getIncidentSegmentsMap(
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
 * - Accepts an optional segment filter so multi-level hubs (e.g. Manggarai) resolve distinct ground vs upper deck axes!
 * - For true head termini (`isTerminus = true`, e.g. Jakarta Kota), aligns `+along` (`'right'`) directly along the
 *   weighted outward fan of incoming segments so `-along` (`'left'`) is always the closed buffer-stop concourse head!
 */
function computeStationCorridorAngle(
  state: Pick<GameState, 'stations' | 'segments'>,
  station: Station,
  segFilter?: (seg: TrackSegment) => boolean,
  isTerminus = false
): { angle: number; minSegLen: number } {
  const sp = getStationIsoPointMap(state.stations).get(station.id) ?? geoToIso(station.lat, station.lng);
  const allIncident = getIncidentSegmentsMap(state.segments).get(station.id) ?? [];
  const incident = segFilter ? allIncident.filter(segFilter) : allIncident;
  const dirs: Array<{ dx: number; dy: number; weight: number }> = [];
  let minSegLen = Infinity;

  for (const seg of allIncident) {
    const poly = getSegmentPolyline(state, seg);
    if (poly.totalLen < minSegLen) minSegLen = poly.totalLen;
  }

  const effectiveSegs = incident.length > 0 ? incident : allIncident;
  for (const seg of effectiveSegs) {
    const poly = getSegmentPolyline(state, seg);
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

  if (isTerminus) {
    let sumX = 0;
    let sumY = 0;
    for (const d of dirs) {
      sumX += d.dx * d.weight;
      sumY += d.dy * d.weight;
    }
    if (Math.hypot(sumX, sumY) > 1e-4) {
      return {
        angle: Math.atan2(sumY, sumX),
        minSegLen: Number.isFinite(minSegLen) ? minSegLen : 14,
      };
    }
  }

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
  return cfg.tracks.filter((t) => isStationTrackRole(t.role)).length;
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
  stepWorldPx: number,
  curveTension = 0.5
) {
  const chord = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  if (chord < 1e-4) {
    appendAlignedPoint(out, p1.x, p1.y, t1.x, t1.y);
    return;
  }
  // Keep curves between closely spaced urban stations (e.g. SUD-KAT, MRI-MTR) compact and whip-free!
  // At default curveTension=0.5 this evaluates to exact 0.25 (< 6.0) / 0.31 (>= 6.0).
  const t = Math.max(0, Math.min(1, Number.isFinite(curveTension) ? curveTension : 0.5));
  const h = chord * (chord < 6.0 ? 0.14 + t * 0.22 : 0.18 + t * 0.26);
  const c1x = p0.x + t0.x * h;
  const c1y = p0.y + t0.y * h;
  const c2x = p1.x - t1.x * h;
  const c2y = p1.y - t1.y * h;
  const steps = Math.max(8, Math.min(40, Math.ceil((chord * 1.15) / Math.max(0.14, stepWorldPx))));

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
 * Appends a railway-grade tangent + constant-curvature circular-arc fillet curve from `(p0, t0)` to `(p1, t1)`
 * whenever the two rays intersect cleanly with a generous radius (`R >= minFilletRadius`), guaranteeing
 * strictly monotonic turning angle, zero S-hook, and zero offset-rail cusp/self-intersection.
 * Falls back gracefully to a smooth C1 cubic Hermite curve for collinear or S-bend custom layouts.
 */
function appendSmoothTangentArcCurve(
  out: Array<{ x: number; y: number; angle: number; nx: number; ny: number }>,
  p0: { x: number; y: number },
  t0: { x: number; y: number },
  p1: { x: number; y: number },
  t1: { x: number; y: number },
  stepWorldPx: number,
  minFilletRadius = 0.50
) {
  const det = t0.x * t1.y - t0.y * t1.x;
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  if (Math.abs(det) > 1e-4) {
    const s = (dx * t1.y - dy * t1.x) / det;
    const u = (t0.x * dy - t0.y * dx) / det;
    const dAng = Math.atan2(det, t0.x * t1.x + t0.y * t1.y);
    const absAng = Math.abs(dAng);
    if (s > 0.10 && u > 0.10 && absAng > 0.03 && absAng < Math.PI * 0.85) {
      const L = Math.min(s, u) * 0.98;
      const R = L / Math.tan(absAng * 0.5);
      if (R >= minFilletRadius) {
        const ix = p0.x + s * t0.x;
        const iy = p0.y + s * t0.y;
        const arcStart = { x: ix - L * t0.x, y: iy - L * t0.y };
        const arcEnd = { x: ix + L * t1.x, y: iy + L * t1.y };
        const turnSign = dAng >= 0 ? 1 : -1;
        // Center lies along right-hand normal of t0 scaled by turnSign * R
        const cx = arcStart.x + (-t0.y) * turnSign * R;
        const cy = arcStart.y + t0.x * turnSign * R;
        const phi0 = Math.atan2(arcStart.y - cy, arcStart.x - cx);

        if (s - L > 0.015) {
          appendStraightTail(out, p0, arcStart, t0.x, t0.y, stepWorldPx, true, false);
        } else {
          appendAlignedPoint(out, p0.x, p0.y, t0.x, t0.y, true);
        }

        const arcLen = R * absAng;
        const arcSteps = Math.max(12, Math.min(48, Math.ceil(arcLen / Math.max(0.06, stepWorldPx))));
        for (let i = 0; i <= arcSteps; i++) {
          const frac = i / arcSteps;
          const phi = phi0 + frac * dAng;
          const px = cx + Math.cos(phi) * R;
          const py = cy + Math.sin(phi) * R;
          const tx = -Math.sin(phi) * turnSign;
          const ty = Math.cos(phi) * turnSign;
          appendAlignedPoint(out, px, py, tx, ty, i === arcSteps && u - L <= 0.015);
        }

        if (u - L > 0.015) {
          appendStraightTail(out, arcEnd, p1, t1.x, t1.y, stepWorldPx, false, true);
        }
        if (out.length >= 2) {
          out[0] = { x: p0.x, y: p0.y, angle: Math.atan2(t0.y, t0.x), nx: -t0.y, ny: t0.x };
          out[out.length - 1] = { x: p1.x, y: p1.y, angle: Math.atan2(t1.y, t1.x), nx: -t1.y, ny: t1.x };
        }
        return;
      }
    }
  }
  appendCubicC1Curve(out, p0, t0, p1, t1, stepWorldPx, 0.55);
}

/**
 * Extracts open-line track centerline samples between `fromId` and `toId` trimmed right to each station's
 * `outerThroatHalfLen`, extending a crisp STRAIGHT tangent tail collinear with each station's main axis
 * as a connector before curving smoothly (C1 cubic Hermite) into the open-line corridor!
 */
function buildAlignedOpenTrackPointsWithRoots(
  state: Pick<GameState, 'stations' | 'segments'>,
  seg: TrackSegment,
  fromRoot: Pick<StationEmplasemenLayout, 'stationId' | 'variant' | 'center' | 'angle' | 'cosA' | 'sinA' | 'isDoubleTrack' | 'isTerminus' | 'terminusDeadEnd' | 'outerThroatHalfLen' | 'lanes' | 'upperDeck'> | null,
  toRoot: Pick<StationEmplasemenLayout, 'stationId' | 'variant' | 'center' | 'angle' | 'cosA' | 'sinA' | 'isDoubleTrack' | 'isTerminus' | 'terminusDeadEnd' | 'outerThroatHalfLen' | 'lanes' | 'upperDeck'> | null,
  stepWorldPx = 0.35
): Array<{ x: number; y: number; angle: number; nx: number; ny: number }> {
  const poly = getSegmentPolyline(state, seg);
  if (poly.points.length < 2 || poly.totalLen <= 0.05) return [];

  const resolveDeckLite = (
    root: typeof fromRoot
  ): EmplasemenDeckFrame | null => {
    if (!root) return null;
    if (root.upperDeck && root.upperDeck.segmentIds.includes(seg.id)) {
      return {
        center: root.upperDeck.center,
        angle: root.upperDeck.angle,
        cosA: root.upperDeck.cosA,
        sinA: root.upperDeck.sinA,
        isDoubleTrack: root.upperDeck.isDoubleTrack,
        lanePitch: root.upperDeck.lanePitch,
        outerThroatHalfLen: root.upperDeck.outerThroatHalfLen,
        innerThroatHalfLen: root.upperDeck.innerThroatHalfLen,
        platformHalfLen: root.upperDeck.platformHalfLen,
        lanes: root.upperDeck.lanes,
        platforms: root.upperDeck.platforms,
        wesels: root.upperDeck.wesels,
        signals: root.upperDeck.signals,
        isUpperDeck: true,
        isTerminus: false,
        terminusDeadEnd: undefined,
      };
    }
    return {
      center: root.center,
      angle: root.angle,
      cosA: root.cosA,
      sinA: root.sinA,
      isDoubleTrack: root.isDoubleTrack,
      lanePitch: 0.36,
      outerThroatHalfLen: root.outerThroatHalfLen,
      innerThroatHalfLen: root.outerThroatHalfLen,
      platformHalfLen: root.outerThroatHalfLen,
      lanes: root.lanes,
      platforms: [],
      wesels: [],
      signals: [],
      isUpperDeck: false,
      isTerminus: root.isTerminus,
      terminusDeadEnd: root.terminusDeadEnd,
    };
  };

  const fromLayout = resolveDeckLite(fromRoot);
  const toLayout = resolveDeckLite(toRoot);
  const calcEndTrim = (layout: EmplasemenDeckFrame | null, reversed: boolean): number => {
    if (!layout) return 0;
    const probe = samplePolylineWithNormal(poly, Math.min(poly.totalLen * 0.22, 2.0), reversed);
    const absDot = Math.min(1, Math.abs(Math.cos(probe.angle) * layout.cosA + Math.sin(probe.angle) * layout.sinA));
    return computeStationSegmentTrimDistance(poly.totalLen, layout.outerThroatHalfLen, Math.acos(absDot));
  };
  const trimStart = calcEndTrim(fromLayout, false);
  const trimEnd = calcEndTrim(toLayout, true);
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
      fromLayout.isTerminus && fromLayout.terminusDeadEnd
        ? fromLayout.terminusDeadEnd === 'left'
          ? 1
          : -1
        : (first.x - fromLayout.center.x) * fromLayout.cosA +
              (first.y - fromLayout.center.y) * fromLayout.sinA >=
            0
          ? 1
          : -1;
    const fromFork =
      !seg.isDoubleTrack && fromLayout.isDoubleTrack
        ? Math.min(0.32, fromLayout.outerThroatHalfLen * 0.24)
        : 0;
    const fromThroatAcross = getStationSegmentThroatAcross(
      fromRoot && !fromLayout.isUpperDeck ? fromRoot : fromLayout,
      seg.id
    );
    qStart = emplasemenLocalToWorld(
      fromLayout,
      fromEndSign * (fromLayout.outerThroatHalfLen + fromFork),
      fromThroatAcross
    );
    tStart = { x: fromEndSign * fromLayout.cosA, y: fromEndSign * fromLayout.sinA };
  }

  // Exact station throat anchor point & inward straight axis tangent at end (`toLayout`)
  let qEnd = { x: last.x, y: last.y };
  let tEnd = { x: Math.cos(last.angle), y: Math.sin(last.angle) };
  if (toLayout) {
    const toEndSign: 1 | -1 =
      toLayout.isTerminus && toLayout.terminusDeadEnd
        ? toLayout.terminusDeadEnd === 'left'
          ? 1
          : -1
        : (last.x - toLayout.center.x) * toLayout.cosA +
              (last.y - toLayout.center.y) * toLayout.sinA >=
            0
          ? 1
          : -1;
    const toFork =
      !seg.isDoubleTrack && toLayout.isDoubleTrack
        ? Math.min(0.32, toLayout.outerThroatHalfLen * 0.24)
        : 0;
    const toThroatAcross = getStationSegmentThroatAcross(
      toRoot && !toLayout.isUpperDeck ? toRoot : toLayout,
      seg.id
    );
    qEnd = emplasemenLocalToWorld(
      toLayout,
      toEndSign * (toLayout.outerThroatHalfLen + toFork),
      toThroatAcross
    );
    // Travelling INTO `toEndSign` means moving along `-toEndSign * axis`
    tEnd = { x: -toEndSign * toLayout.cosA, y: -toEndSign * toLayout.sinA };
  }

  const desiredStartTail = fromLayout
    ? Math.max(0.22, Math.min(0.48, fromLayout.outerThroatHalfLen * 0.36))
    : 0;
  const desiredEndTail = toLayout
    ? Math.max(0.22, Math.min(0.48, toLayout.outerThroatHalfLen * 0.36))
    : 0;
  const startBlend = fromLayout
    ? Math.min(total * 0.42, Math.max(desiredStartTail + 1.1, fromLayout.outerThroatHalfLen * 1.85))
    : 0;
  const endBlend = toLayout
    ? Math.min(total * 0.42, Math.max(desiredEndTail + 1.1, toLayout.outerThroatHalfLen * 1.85))
    : 0;

  const out: Array<{ x: number; y: number; angle: number; nx: number; ny: number }> = [];
  const curveTension = seg.curveTension ?? 0.5;
  const hasExplicitMultiWaypoints = Boolean(seg.preserveWaypoints) && (seg.waypoints?.length ?? 0) >= 1;
  // Nearby adjacent stations (short hop <= 10 km or < 18 world px with <= 1 waypoint):
  // ALWAYS use a SINGLE smooth C1 cubic Hermite curve unless explicit Track Editor waypoints are pinned!
  const useSingleSmoothCurve =
    startBlend + endBlend >= total - 0.15 ||
    (!hasExplicitMultiWaypoints &&
      (total < 18 || seg.distanceKm <= 10) &&
      (seg.waypoints?.length ?? 0) <= 1);

  if (!useSingleSmoothCurve) {
    // Long inter-station segment: straight start tail -> C1 curve -> middle spline -> C1 curve -> straight end tail
    const joinStart = sampleRawAtArc(raw, cum, startBlend);
    const joinEnd = sampleRawAtArc(raw, cum, total - endBlend);

    const projStart = (joinStart.x - qStart.x) * tStart.x + (joinStart.y - qStart.y) * tStart.y;
    const startTail = fromLayout
      ? Math.max(0.06, Math.min(desiredStartTail, total * 0.20, Math.max(0.06, projStart * 0.40)))
      : 0;
    const pStartTail = {
      x: qStart.x + tStart.x * startTail,
      y: qStart.y + tStart.y * startTail,
    };

    const projEnd = (qEnd.x - joinEnd.x) * tEnd.x + (qEnd.y - joinEnd.y) * tEnd.y;
    const endTail = toLayout
      ? Math.max(0.06, Math.min(desiredEndTail, total * 0.20, Math.max(0.06, projEnd * 0.40)))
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
        stepWorldPx,
        curveTension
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
        stepWorldPx,
        curveTension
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
      ? Math.max(0.04, Math.min(desiredStartTail, directDist * 0.22, Math.max(0.04, projStart * 0.30)))
      : 0;
    const endTail = toLayout
      ? Math.max(0.04, Math.min(desiredEndTail, directDist * 0.22, Math.max(0.04, projEnd * 0.30)))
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
    appendCubicC1Curve(out, pStartTail, tStart, pEndTail, tEnd, stepWorldPx, curveTension);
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

export function buildAlignedOpenTrackPoints(
  state: Pick<GameState, 'stations' | 'segments'>,
  seg: TrackSegment,
  stepWorldPx = 0.35
): Array<{ x: number; y: number; angle: number; nx: number; ny: number }> {
  const fromRoot = getCachedStationEmplasemen(state, seg.fromId);
  const toRoot = getCachedStationEmplasemen(state, seg.toId);
  return buildAlignedOpenTrackPointsWithRoots(state, seg, fromRoot, toRoot, stepWorldPx);
}

export interface AlignedSegmentPolyline {
  points: IsoPoint[];
  cumLen: number[];
  totalLen: number;
  /** Exact open-line points (trimmed at both station throats) matching the interior of `points` 1-to-1! */
  openPts: Array<{ x: number; y: number; angle: number; nx: number; ny: number }>;
  /** Arc distance from `fromLayout.center` to `openPts[0]` */
  trimStartArc: number;
  /** Arc distance from `openPts[last]` to `toLayout.center` */
  trimEndArc: number;
}

const alignedSegmentPolylineCache = new Map<
  string,
  {
    segDouble: boolean;
    overrideRev: number;
    waypointsRef: TrackSegment['waypoints'];
    curveTension: number | undefined;
    preserveWaypoints: boolean | undefined;
    fromLayout: EmplasemenDeckFrame | null;
    toLayout: EmplasemenDeckFrame | null;
    poly: AlignedSegmentPolyline;
  }
>();

/**
 * Returns the SINGLE canonical aligned polyline for a track segment shared identically by:
 * - Low-zoom (< 85%) main map tracks (`points`)
 * - High-zoom (>= 85%) detailed steel rails, sleepers, LAA wire, route indicators & arrows (`openPts`)
 * - Red block occupancy highlights & intermediate ABS signals
 * - Trainset locomotive & individual carriage sampling (`buildOrderedRouteArc` & `sampleTrainUnitWithTrackSwitch`)
 * Guaranteeing 100% geometric congruence (sebangun) across every zoom level!
 */
export function getAlignedSegmentPolyline(
  state: Pick<GameState, 'stations' | 'segments'>,
  seg: TrackSegment
): AlignedSegmentPolyline {
  const fromRoot = getCachedStationEmplasemen(state, seg.fromId);
  const toRoot = getCachedStationEmplasemen(state, seg.toId);
  const fromLayout = fromRoot ? resolveStationDeckForSegment(fromRoot, seg.id) : null;
  const toLayout = toRoot ? resolveStationDeckForSegment(toRoot, seg.id) : null;
  const overrideRev = getActiveMapOverridesRev();

  const hit = alignedSegmentPolylineCache.get(seg.id);
  if (
    hit &&
    hit.segDouble === seg.isDoubleTrack &&
    hit.overrideRev === overrideRev &&
    hit.waypointsRef === seg.waypoints &&
    hit.curveTension === seg.curveTension &&
    hit.preserveWaypoints === seg.preserveWaypoints &&
    hit.fromLayout === fromLayout &&
    hit.toLayout === toLayout
  ) {
    return hit.poly;
  }

  const openPts = buildAlignedOpenTrackPoints(state, seg, 0.30);
  if (openPts.length < 2) {
    const rawPoly = getSegmentPolyline(state, seg);
    const fallback: AlignedSegmentPolyline = {
      points: rawPoly.points,
      cumLen: rawPoly.cumLen,
      totalLen: rawPoly.totalLen,
      openPts: [],
      trimStartArc: 0,
      trimEndArc: 0,
    };
    alignedSegmentPolylineCache.set(seg.id, {
      segDouble: seg.isDoubleTrack,
      overrideRev,
      waypointsRef: seg.waypoints,
      curveTension: seg.curveTension,
      preserveWaypoints: seg.preserveWaypoints,
      fromLayout,
      toLayout,
      poly: fallback,
    });
    return fallback;
  }

  const points: IsoPoint[] = [];
  let openStartIdx = 0;

  if (fromLayout) {
    const q = openPts[0];
    const fromThroatAcross = getStationSegmentThroatAcross(
      { ...fromLayout, stationId: seg.fromId, variant: fromRoot?.variant },
      seg.id
    );
    const c =
      Math.abs(fromThroatAcross) > 0.01
        ? emplasemenLocalToWorld(fromLayout, 0, fromThroatAcross)
        : fromLayout.center;
    points.push({ x: c.x, y: c.y });
    if (Math.hypot(q.x - c.x, q.y - c.y) > 0.05) {
      points.push({ x: (c.x + q.x) * 0.5, y: (c.y + q.y) * 0.5 });
    }
    openStartIdx = points.length;
  }

  for (let i = 0; i < openPts.length; i++) {
    points.push({ x: openPts[i].x, y: openPts[i].y });
  }
  const openEndIdx = points.length - 1;

  if (toLayout) {
    const q = openPts[openPts.length - 1];
    const toThroatAcross = getStationSegmentThroatAcross(
      { ...toLayout, stationId: seg.toId, variant: toRoot?.variant },
      seg.id
    );
    const c =
      Math.abs(toThroatAcross) > 0.01
        ? emplasemenLocalToWorld(toLayout, 0, toThroatAcross)
        : toLayout.center;
    if (Math.hypot(c.x - q.x, c.y - q.y) > 0.05) {
      points.push({ x: (q.x + c.x) * 0.5, y: (q.y + c.y) * 0.5 });
    }
    points.push({ x: c.x, y: c.y });
  }

  const cumLen: number[] = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    cumLen.push(total);
  }
  const totalLen = Math.max(0.01, total);
  const trimStartArc = cumLen[openStartIdx] ?? 0;
  const trimEndArc = Math.max(0, totalLen - (cumLen[openEndIdx] ?? totalLen));

  const built: AlignedSegmentPolyline = {
    points,
    cumLen,
    totalLen,
    openPts,
    trimStartArc,
    trimEndArc,
  };
  alignedSegmentPolylineCache.set(seg.id, {
    segDouble: seg.isDoubleTrack,
    overrideRev,
    waypointsRef: seg.waypoints,
    curveTension: seg.curveTension,
    preserveWaypoints: seg.preserveWaypoints,
    fromLayout,
    toLayout,
    poly: built,
  });
  return built;
}

/**
 * Resolves the exact world-space mouth/throat anchor for endpoint `from` or `to` of `seg`,
 * used by Track Editor to display & drag per-platform corridor throat handles cleanly.
 */
export function getSegmentEndpointThroatAnchor(
  state: Pick<GameState, 'stations' | 'segments'>,
  seg: TrackSegment,
  endpoint: 'from' | 'to'
): {
  stationId: string;
  world: IsoPoint;
  across: number;
  maxHalfWidth: number;
  layout: EmplasemenDeckFrame;
  rootLayout: StationEmplasemenLayout;
} | null {
  const stationId = endpoint === 'from' ? seg.fromId : seg.toId;
  const rootLayout = getCachedStationEmplasemen(state, stationId);
  if (!rootLayout) return null;
  const layout = resolveStationDeckForSegment(rootLayout, seg.id);
  const poly = getAlignedSegmentPolyline(state, seg);
  const across = getStationSegmentThroatAcross(
    { ...layout, stationId, variant: rootLayout.variant },
    seg.id
  );
  const world =
    poly.openPts.length >= 2
      ? endpoint === 'from'
        ? { x: poly.openPts[0].x, y: poly.openPts[0].y }
        : { x: poly.openPts[poly.openPts.length - 1].x, y: poly.openPts[poly.openPts.length - 1].y }
      : emplasemenLocalToWorld(layout, 0, across);
  return {
    stationId,
    world,
    across,
    maxHalfWidth: Math.max(1.44, Number((rootLayout.totalHalfWidth + 0.18).toFixed(2))),
    layout,
    rootLayout,
  };
}

/**
 * Computes both start & end trim distances for a segment when the 85%+ emplasemen overlay is active.
 */
export function getSegmentThroatTrimBounds(
  state: Pick<GameState, 'stations' | 'segments'>,
  seg: TrackSegment
): { trimStart: number; trimEnd: number } {
  const poly = getSegmentPolyline(state, seg);
  const fromRoot = getCachedStationEmplasemen(state, seg.fromId);
  const toRoot = getCachedStationEmplasemen(state, seg.toId);
  const fromLayout = fromRoot ? resolveStationDeckForSegment(fromRoot, seg.id) : null;
  const toLayout = toRoot ? resolveStationDeckForSegment(toRoot, seg.id) : null;

  const calcEndTrim = (layout: EmplasemenDeckFrame | null, reversed: boolean): number => {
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
 * Shared deck geometry builder used identically for BOTH ground-level station decks AND
 * elevated upper decks (e.g. Stasiun Manggarai Lt. 2 Layang), guaranteeing 100% vertex-to-vertex
 * wesel connectivity, exact ±0.18 / 0.0 mainline offsets, and clean terminus/facility signaling!
 */
function buildDeckGeometry(params: {
  stationCode: string;
  variant?: StationLayoutVariantId;
  doubleTrack: boolean;
  outerThroatHalfLen: number;
  nearestDist: number;
  trackSpecs: StationTrackSpec[];
  platformSpecs: StationPlatformSpec[];
  weselSpecs: StationWeselSpec[];
  terminusDeadEnd?: 'left' | 'right';
  integratedDepot?: IntegratedDepotSpec;
  integratedBalaiYasa?: IntegratedBalaiYasaSpec;
  integratedFreight?: IntegratedFreightSpec;
  customSignals?: CustomEmplasemenSignalSpec[];
  signalPrefix?: string;
}): {
  visualTrackCount: number;
  lanePitch: number;
  outerStep: number;
  platformHalfLen: number;
  innerThroatHalfLen: number;
  totalHalfWidth: number;
  lanes: EmplasemenTrackLane[];
  platforms: EmplasemenPlatformSlab[];
  wesels: EmplasemenWesel[];
  signals: EmplasemenSignalHead[];
} {
  const {
    stationCode,
    variant,
    doubleTrack,
    outerThroatHalfLen,
    nearestDist,
    trackSpecs,
    platformSpecs,
    weselSpecs,
    terminusDeadEnd,
    integratedDepot,
    integratedBalaiYasa,
    integratedFreight,
    customSignals,
    signalPrefix = '',
  } = params;

  const specBySlot = (slot: number) =>
    trackSpecs.find((s) => Math.abs(s.slotIndex - slot) < 0.001);
  const mainSpecs = trackSpecs.filter((s) => s.role === 'mainline');
  const topMainSpec = mainSpecs[0] ?? trackSpecs[0];
  const botMainSpec = mainSpecs[mainSpecs.length - 1] ?? trackSpecs[trackSpecs.length - 1];

  const depthByIdx = new Map<number, number>();
  const getParentSpecIndex = (idx: number): number => {
    const spec = trackSpecs[idx];
    if (spec.role === 'mainline') return -1;
    const targetSlot =
      spec.parentSlotIndex !== undefined
        ? spec.parentSlotIndex
        : spec.slotIndex < 0
          ? topMainSpec.slotIndex
          : botMainSpec.slotIndex;
    const pIdx = trackSpecs.findIndex((s) => Math.abs(s.slotIndex - targetSlot) < 0.001);
    return pIdx >= 0 && pIdx !== idx ? pIdx : -1;
  };
  const computeDepth = (idx: number, visited = new Set<number>()): number => {
    const cached = depthByIdx.get(idx);
    if (cached !== undefined) return cached;
    const spec = trackSpecs[idx];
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
  for (let i = 0; i < trackSpecs.length; i++) {
    const d = computeDepth(i);
    if (isStationTrackRole(trackSpecs[i].role) && d > maxLoopDepth) {
      maxLoopDepth = d;
    }
  }

  const hasInnerThroatSplay = trackSpecs.some((s) => s.splayFromInnerThroat);
  const innerThroatHalfLen = outerThroatHalfLen * (hasInnerThroatSplay ? 0.78 : doubleTrack ? 0.88 : 0.94);
  const minLoopHalfLen =
    outerThroatHalfLen *
    (maxLoopDepth >= 4 ? 0.44 : maxLoopDepth === 3 ? 0.48 : maxLoopDepth === 2 ? 0.54 : 0.62);
  const loopStepAlong = (innerThroatHalfLen - minLoopHalfLen) / Math.max(1, maxLoopDepth);
  const platformHalfLen = minLoopHalfLen;

  // Compact 1/3 lateral gauge: mainlines strictly ±0.18 (double-track) or 0.0 (single-track)!
  // Lock exact 0.36 rail pitch on DDT stations (`ddt_small_4j`, `bks_ddt_hub_8j`, `JNG`) and `JAKK` independent corridor pairs
  // so every open-line rail fuses vertex-to-vertex (0.000 px gap) with ZERO cut-off!
  const mainOff = DOUBLE_TRACK_LANE_OFFSET;
  const basePitch = mainOff * 2; // 0.36 world px
  const lockExactBasePitch =
    variant === 'ddt_small_4j' ||
    variant === 'bks_ddt_hub_8j' ||
    variant === 'jng_hub_6j' ||
    variant === 'thb_hub_6j' ||
    variant === 'du_hub_5j' ||
    variant === 'kpb_multilevel' ||
    variant === 'manggarai_multilevel' ||
    variant === 'jakarta_kota_terminus' ||
    stationCode === 'JNG';
  const densityTighten =
    lockExactBasePitch ? 1.0 : nearestDist < 2.2 ? Math.max(0.78, nearestDist / 2.2) : 1.0;
  const outerStep = Math.max(0.24, basePitch * densityTighten);
  const lanePitch = doubleTrack ? basePitch : outerStep;

  const slotToAcross = (slot: number): number => {
    if (!doubleTrack) return slot * outerStep;
    if (lockExactBasePitch) return slot * basePitch;
    if (Math.abs(slot) <= 0.5001) return slot * basePitch;
    const sgn = slot >= 0 ? 1 : -1;
    return sgn * (mainOff + (Math.abs(slot) - 0.5) * outerStep);
  };

  // Compute exact straight half-length for every track in increasing depth order
  // so EVERY branching wesel connects vertex-to-vertex from parent end to child end!
  const halfLenByIdx = new Array<number>(trackSpecs.length).fill(platformHalfLen);
  const sortedIndices = trackSpecs
    .map((_, i) => i)
    .sort((a, b) => (depthByIdx.get(a) ?? 0) - (depthByIdx.get(b) ?? 0));
  for (const idx of sortedIndices) {
    const spec = trackSpecs[idx];
    const d = depthByIdx.get(idx) ?? 0;
    if (spec.role === 'mainline') {
      halfLenByIdx[idx] = platformHalfLen;
    } else if (isStationTrackRole(spec.role)) {
      const baseHalf = Math.max(minLoopHalfLen * 0.85, innerThroatHalfLen - d * loopStepAlong);
      halfLenByIdx[idx] =
        typeof spec.lengthFactor === 'number' && Number.isFinite(spec.lengthFactor)
          ? Math.max(
              outerThroatHalfLen * 0.18,
              Math.min(outerThroatHalfLen * 0.94, platformHalfLen * spec.lengthFactor)
            )
          : baseHalf;
    } else {
      const pIdx = getParentSpecIndex(idx);
      const pSpec = pIdx >= 0 ? trackSpecs[pIdx] : undefined;
      const parentAnchorAlong =
        !pSpec || pSpec.role === 'mainline' ? innerThroatHalfLen : halfLenByIdx[pIdx];
      const stubStep = Math.max(0.022, Math.min(loopStepAlong * 0.42, parentAnchorAlong * 0.10));
      const hasCustomLen =
        typeof spec.lengthFactor === 'number' && Number.isFinite(spec.lengthFactor);
      const maxDesired = platformHalfLen * (hasCustomLen ? spec.lengthFactor! : 0.90);
      halfLenByIdx[idx] = hasCustomLen
        ? Math.max(0.08, Math.min(outerThroatHalfLen * 0.94, maxDesired))
        : Math.max(0.08, Math.min(parentAnchorAlong - stubStep, maxDesired));
    }
  }

  const lanes: EmplasemenTrackLane[] = trackSpecs.map((spec, idx) => ({
    trackNo: spec.trackNo,
    roman: spec.label,
    role: spec.role,
    across: slotToAcross(spec.slotIndex),
    isMainline: spec.role === 'mainline',
    connectsAt: spec.connectsAt,
    platformHalfLen: halfLenByIdx[idx],
    ...(spec.throatLeftSlotIndex !== undefined
      ? { throatLeftAcross: slotToAcross(spec.throatLeftSlotIndex) }
      : {}),
    ...(spec.throatRightSlotIndex !== undefined
      ? { throatRightAcross: slotToAcross(spec.throatRightSlotIndex) }
      : {}),
    ...(spec.splayFromInnerThroat ? { splayFromInnerThroat: true } : {}),
  }));

  const passengerLanes = lanes.filter((l) => isStationTrackRole(l.role));
  const visualTrackCount = passengerLanes.length;

  const platforms: EmplasemenPlatformSlab[] = platformSpecs.map((p) => {
    const servedHalfLens = p.servesTracks
      .map((tn) => lanes.find((l) => l.trackNo === tn))
      .filter((l): l is EmplasemenTrackLane => Boolean(l))
      .map((l) => (l.isMainline ? innerThroatHalfLen : l.platformHalfLen));
    const platMax = servedHalfLens.length > 0 ? Math.min(...servedHalfLens) : platformHalfLen;
    const lenFactor = Math.max(0.30, Math.min(1.25, p.lengthFactor ?? 0.90));
    const alongCenter =
      p.alongOffset !== undefined && Number.isFinite(p.alongOffset)
        ? Math.max(-0.6, Math.min(0.6, p.alongOffset)) * platformHalfLen
        : undefined;
    return {
      id: p.id,
      kind: p.kind,
      acrossCenter: slotToAcross(p.slotCenter),
      ...(alongCenter !== undefined && Math.abs(alongCenter) > 1e-4 ? { alongCenter } : {}),
      width: Math.min(lanePitch, outerStep) * p.widthFactor,
      halfLen: Math.min(platMax, platformHalfLen) * lenFactor,
      tracks: [...p.servesTracks],
    };
  });

  const wesels: EmplasemenWesel[] = [];
  const mainLanes = lanes.filter((l) => l.isMainline);
  const topMain = mainLanes[0] ?? lanes[0];
  const botMain = mainLanes[mainLanes.length - 1] ?? lanes[lanes.length - 1];

  const findLaneBySlot = (slot: number): EmplasemenTrackLane | undefined => {
    const spec = specBySlot(slot);
    if (spec) {
      const idx = trackSpecs.indexOf(spec);
      if (idx >= 0) return lanes[idx];
    }
    const targetAcross = slotToAcross(slot);
    return lanes.find((l) => Math.abs(l.across - targetAcross) < 0.002);
  };

  for (const w of weselSpecs) {
    const endSign = w.end === 'right' ? 1 : -1;
    const fromAcross = slotToAcross(w.fromSlot);
    const toAcross = slotToAcross(w.toSlot);
    const hasCustomAlong =
      (typeof w.fromAlongRatio === 'number' && Number.isFinite(w.fromAlongRatio)) ||
      (typeof w.toAlongRatio === 'number' && Number.isFinite(w.toAlongRatio));

    if (w.kind === 'scissor_upper' || w.kind === 'scissor_lower') {
      const xInner = innerThroatHalfLen + (outerThroatHalfLen - innerThroatHalfLen) * 0.14;
      const xOuter = outerThroatHalfLen * 0.96;
      const defaultFromAlong = endSign === -1 ? -xOuter : xInner;
      const defaultToAlong = endSign === -1 ? -xInner : xOuter;
      const fromAlong =
        typeof w.fromAlongRatio === 'number' && Number.isFinite(w.fromAlongRatio)
          ? w.fromAlongRatio * outerThroatHalfLen
          : defaultFromAlong;
      const toAlong =
        typeof w.toAlongRatio === 'number' && Number.isFinite(w.toAlongRatio)
          ? w.toAlongRatio * outerThroatHalfLen
          : defaultToAlong;
      wesels.push({
        id: w.id,
        label: w.id,
        end: w.end,
        kind: w.kind,
        fromLocal: { along: fromAlong, across: fromAcross },
        toLocal: { along: toAlong, across: toAcross },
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
      const defaultFromAlong =
        endSign * (!parentLane || parentLane.isMainline ? innerThroatHalfLen : parentLane.platformHalfLen);
      const defaultToAlong = endSign * (targetLane ? targetLane.platformHalfLen : platformHalfLen);
      const fromAlong =
        typeof w.fromAlongRatio === 'number' && Number.isFinite(w.fromAlongRatio)
          ? w.fromAlongRatio * outerThroatHalfLen
          : defaultFromAlong;
      const toAlong =
        typeof w.toAlongRatio === 'number' && Number.isFinite(w.toAlongRatio)
          ? w.toAlongRatio * outerThroatHalfLen
          : defaultToAlong;
      wesels.push({
        id: w.id,
        label: w.id,
        end: w.end,
        kind: w.kind,
        fromLocal: {
          along: hasCustomAlong ? fromAlong : defaultFromAlong,
          across: parentLane ? parentLane.across : fromAcross,
        },
        toLocal: {
          along: hasCustomAlong ? toAlong : defaultToAlong,
          across: targetLane ? targetLane.across : toAcross,
        },
        targetTrackNo: w.targetTrackNo,
        targetLabel: w.targetLabel,
      });
    }
  }

  // Build 3-Aspect Starter Signals on passenger tracks (skip closed terminus dead-end!) + Home Signals + Shunt Signals
  const signals: EmplasemenSignalHead[] = [];
  const skAlong = platformHalfLen * 0.90;
  const sigOffset = Math.min(lanePitch, outerStep) * 0.26;

  for (const lane of passengerLanes) {
    if (lane.trackNo === undefined) continue;
    if (terminusDeadEnd !== 'left') {
      signals.push({
        id: `${signalPrefix}SK-${lane.trackNo}R`,
        label: `SK-${lane.trackNo}R`,
        kind: 'starter',
        end: 'left',
        trackNo: lane.trackNo,
        local: { along: -skAlong, across: lane.across - sigOffset },
        facingSign: -1,
      });
    }
    if (terminusDeadEnd !== 'right') {
      signals.push({
        id: `${signalPrefix}SK-${lane.trackNo}T`,
        label: `SK-${lane.trackNo}T`,
        kind: 'starter',
        end: 'right',
        trackNo: lane.trackNo,
        local: { along: skAlong, across: lane.across + sigOffset },
        facingSign: 1,
      });
    }
  }

  const smAlong = outerThroatHalfLen * 1.04;
  if (terminusDeadEnd !== 'left') {
    signals.push({
      id: `${signalPrefix}SM-R`,
      label: 'SM-R',
      kind: 'home',
      end: 'left',
      local: { along: -smAlong, across: botMain.across + sigOffset * 1.3 },
      facingSign: 1,
    });
  }
  if (terminusDeadEnd !== 'right') {
    signals.push({
      id: `${signalPrefix}SM-T`,
      label: 'SM-T',
      kind: 'home',
      end: 'right',
      local: { along: smAlong, across: topMain.across - sigOffset * 1.3 },
      facingSign: -1,
    });
  }

  if (integratedDepot) {
    const firstDepoLane = lanes.find((l) => l.role === 'depot_siding');
    if (firstDepoLane) {
      if (integratedDepot.connectEnd === 'left' || integratedDepot.connectEnd === 'both') {
        signals.push({
          id: `SL-${stationCode}${integratedDepot.connectEnd === 'both' ? '-R' : ''}`,
          label: 'SL',
          kind: 'shunt',
          end: 'left',
          local: {
            along: -(firstDepoLane.platformHalfLen * 1.04),
            across: firstDepoLane.across,
          },
          facingSign: -1,
        });
      }
      if (integratedDepot.connectEnd === 'right' || integratedDepot.connectEnd === 'both') {
        signals.push({
          id: `SL-${stationCode}${integratedDepot.connectEnd === 'both' ? '-T' : ''}`,
          label: 'SL',
          kind: 'shunt',
          end: 'right',
          local: {
            along: firstDepoLane.platformHalfLen * 1.04,
            across: firstDepoLane.across,
          },
          facingSign: 1,
        });
      }
    }
  }

  if (integratedBalaiYasa) {
    const byEndSign = integratedBalaiYasa.connectEnd === 'right' ? 1 : -1;
    const firstByLane = lanes.find((l) => l.role === 'balai_yasa_siding');
    if (firstByLane) {
      signals.push({
        id: `SL-BY-${stationCode}`,
        label: 'SL-BY',
        kind: 'shunt',
        end: integratedBalaiYasa.connectEnd,
        local: {
          along: byEndSign * (firstByLane.platformHalfLen * 1.04),
          across: firstByLane.across,
        },
        facingSign: byEndSign,
      });
    }
  }

  if (integratedFreight) {
    const firstFreightLane = lanes.find((l) => l.role === 'freight_siding');
    if (firstFreightLane) {
      if (integratedFreight.connectEnd === 'left' || integratedFreight.connectEnd === 'both') {
        signals.push({
          id: `SL-BRG-${stationCode}-R`,
          label: 'SL-BRG',
          kind: 'shunt',
          end: 'left',
          local: {
            along: -(firstFreightLane.platformHalfLen * 1.04),
            across: firstFreightLane.across,
          },
          facingSign: -1,
        });
      }
      if (integratedFreight.connectEnd === 'right' || integratedFreight.connectEnd === 'both') {
        signals.push({
          id: `SL-BRG-${stationCode}-T`,
          label: 'SL-BRG',
          kind: 'shunt',
          end: 'right',
          local: {
            along: firstFreightLane.platformHalfLen * 1.04,
            across: firstFreightLane.across,
          },
          facingSign: 1,
        });
      }
    }
  }

  // Append Track Editor custom station signals (SK / SM / SL)
  if (customSignals && customSignals.length > 0) {
    for (const cs of customSignals) {
      signals.push({
        id: `${signalPrefix}${cs.id}`,
        label: cs.label,
        kind: cs.kind,
        end: cs.end,
        trackNo: cs.trackNo,
        local: {
          along: cs.alongRatio * platformHalfLen,
          across: slotToAcross(cs.acrossSlot),
        },
        facingSign: cs.facingSign,
      });
    }
  }

  const maxAcross = Math.max(
    ...lanes.map((l) => Math.abs(l.across)),
    ...platforms.map((p) => Math.abs(p.acrossCenter) + p.width * 0.5)
  );

  return {
    visualTrackCount,
    lanePitch,
    outerStep,
    platformHalfLen,
    innerThroatHalfLen,
    totalHalfWidth: maxAcross + Math.min(lanePitch, outerStep) * 0.36,
    lanes,
    platforms,
    wesels,
    signals,
  };
}

/**
 * Builds the compact (1/3 scale), data-driven, non-overlapping PPKA Station Emplasemen geometry.
 * - Uses `resolveStationLayoutConfig` separating mainlines, platforms (island vs outer side),
 *   small-station bilateral / one-side loops, Jabodetabek KRL 2J halts, Jakarta Kota head terminus,
 *   Manggarai 2-level elevated viaduct hub, and universal in-complex Depo, Balai Yasa & Terminal Barang yards!
 * - Double-track mainlines ALWAYS stay continuous & locked to exact ±DOUBLE_TRACK_LANE_OFFSET (±0.18).
 * - Single-track mainline ALWAYS stays continuous & locked to exact 0.0.
 * - Connects open-line petaks directly to matching deck throat entry/exit points!
 */
export function buildStationEmplasemenLayout(
  state: EmplasemenStateInput,
  station: Station
): StationEmplasemenLayout {
  const center = geoToIso(station.lat, station.lng);
  const doubleTrack = isDoubleTrackStation(state, station.id);
  const nearestDist = computeNearestStationDist(state.stations, station);
  const logicalPlatformCount = getStationPlatformCount(station);
  const freightLevel = resolveStationFreightLevel(state, station.id);
  const cfg = resolveStationLayoutConfig(station, doubleTrack, logicalPlatformCount, freightLevel);

  const upperSegSet = cfg.upperDeck ? new Set(cfg.upperDeck.segmentIds) : null;
  const hasBranchAngleExclusion =
    station.id === 'MRI' ||
    station.id === 'THB' ||
    station.id === 'DU' ||
    station.id === 'AK';
  const groundAngleFilter =
    upperSegSet || hasBranchAngleExclusion
      ? (seg: TrackSegment) => {
          if (upperSegSet?.has(seg.id)) return false;
          if (station.id === 'MRI' && seg.id === 'SEG_MRI_BKD') return false;
          if (station.id === 'THB' && seg.id === 'SEG_THB_PLM') return false;
          if (station.id === 'DU' && seg.id === 'SEG_DU_GRG') return false;
          if (station.id === 'AK' && seg.id === 'SEG_KPB_AK') return false;
          return true;
        }
      : undefined;
  const { angle: autoAngle, minSegLen } = computeStationCorridorAngle(
    state,
    station,
    groundAngleFilter,
    Boolean(cfg.isTerminus)
  );
  const angle =
    cfg.angleDegOverride !== undefined && Number.isFinite(cfg.angleDegOverride)
      ? (cfg.angleDegOverride * Math.PI) / 180
      : autoAngle;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  // 1/3 compact emplasemen footprint leaving wide clear open rail between adjacent urban stations!
  const desiredOuterHalfLen = station.isJunctionNode
    ? 0.34
    : station.stationClass === 'besar'
      ? 2.35
      : station.stationClass === 'menengah'
        ? 1.65
        : 1.20;
  const maxSafeHalfLen = Math.min(nearestDist * 0.34, minSegLen * 0.36);
  const outerThroatHalfLen = station.isJunctionNode
    ? Math.max(0.18, Math.min(0.42, maxSafeHalfLen))
    : Math.max(0.24, Math.min(desiredOuterHalfLen, maxSafeHalfLen));

  const groundGeom = buildDeckGeometry({
    stationCode: station.code,
    variant: cfg.variant,
    doubleTrack,
    outerThroatHalfLen,
    nearestDist,
    trackSpecs: cfg.tracks,
    platformSpecs: cfg.platforms,
    weselSpecs: cfg.wesels,
    terminusDeadEnd: cfg.terminusDeadEnd,
    integratedDepot: cfg.integratedDepot,
    integratedBalaiYasa: cfg.integratedBalaiYasa,
    integratedFreight: cfg.integratedFreight,
    customSignals: cfg.customSignals,
  });

  // Build Elevated Upper Deck (e.g. Stasiun Manggarai Lt. 2 Layang — Cikini <-> Tebet / Bogor Line!)
  let upperDeck: EmplasemenUpperDeckLayout | undefined;
  if (cfg.upperDeck && upperSegSet) {
    const upperAngleInfo = computeStationCorridorAngle(
      state,
      station,
      (seg) => upperSegSet.has(seg.id),
      false
    );
    const uAngle =
      cfg.upperDeck.angleDegOverride !== undefined && Number.isFinite(cfg.upperDeck.angleDegOverride)
        ? (cfg.upperDeck.angleDegOverride * Math.PI) / 180
        : upperAngleInfo.angle;
    const uOuter = Math.max(0.42, Math.min(outerThroatHalfLen * 0.96, maxSafeHalfLen));
    const uGeom = buildDeckGeometry({
      stationCode: station.code,
      variant: cfg.variant,
      doubleTrack: true,
      outerThroatHalfLen: uOuter,
      nearestDist,
      trackSpecs: cfg.upperDeck.tracks,
      platformSpecs: cfg.upperDeck.platforms,
      weselSpecs: cfg.upperDeck.wesels,
      customSignals: cfg.upperDeck.customSignals,
      signalPrefix: 'L2_',
    });
    upperDeck = {
      label: cfg.upperDeck.label,
      segmentIds: [...cfg.upperDeck.segmentIds],
      center,
      angle: uAngle,
      cosA: Math.cos(uAngle),
      sinA: Math.sin(uAngle),
      isDoubleTrack: true,
      visualTrackCount: uGeom.visualTrackCount,
      lanePitch: uGeom.lanePitch,
      platformHalfLen: uGeom.platformHalfLen,
      innerThroatHalfLen: uGeom.innerThroatHalfLen,
      outerThroatHalfLen: uOuter,
      totalHalfWidth: uGeom.totalHalfWidth,
      lanes: uGeom.lanes,
      platforms: uGeom.platforms,
      wesels: uGeom.wesels,
      signals: uGeom.signals,
    };
  }

  // Build Dedicated Descending Wesel Ramp at Manggarai (Gambir/Cikini Upper Viaduct -> Ground Level Peron Tingkat Dasar!)
  // Only built when `gambirGroundRamp` is enabled AND a matching north upper-deck approach segment exists in `state.segments`!
  let upperToGroundRamp: EmplasemenUpperToGroundRamp | undefined;
  if (cfg.upperDeck?.gambirGroundRamp && upperDeck) {
    const ckiSt = state.stations.CKI;
    const ckiIso = ckiSt ? geoToIso(ckiSt.lat, ckiSt.lng) : { x: center.x, y: center.y - 3 };
    const uToCkiDot =
      (ckiIso.x - upperDeck.center.x) * upperDeck.cosA +
      (ckiIso.y - upperDeck.center.y) * upperDeck.sinA;
    const uCkiSign: 1 | -1 = uToCkiDot >= 0 ? 1 : -1;

    // Resolve actual north upper-deck approach segment (`SEG_CKI_MRI`, or its split replacement in `upperDeck.segmentIds`)
    const upperIncidentSegs = upperDeck.segmentIds
      .map((sid) => state.segments[sid])
      .filter((s): s is TrackSegment => Boolean(s && (s.fromId === station.id || s.toId === station.id)));
    let northApproachSeg: TrackSegment | undefined =
      state.segments.SEG_CKI_MRI &&
      (state.segments.SEG_CKI_MRI.fromId === station.id ||
        state.segments.SEG_CKI_MRI.toId === station.id)
        ? state.segments.SEG_CKI_MRI
        : undefined;
    if (!northApproachSeg) {
      northApproachSeg = upperIncidentSegs.find((seg) => {
        const otherId = seg.fromId === station.id ? seg.toId : seg.fromId;
        const otherSt = state.stations[otherId];
        if (!otherSt) return false;
        const oIso = geoToIso(otherSt.lat, otherSt.lng);
        const dot =
          (oIso.x - upperDeck.center.x) * upperDeck.cosA +
          (oIso.y - upperDeck.center.y) * upperDeck.sinA;
        return dot * uCkiSign > 0;
      });
    }

    if (northApproachSeg) {
      // Land ramp cleanly into Manggarai Ground Level NORTH pair (Tracks I–II) right at Track I's west platform end
      // so the descending arc sweeps smoothly in ONE monotonic curve under the NW edge of the upper viaduct (zero kink!)
      const jngSt = state.stations.JNG;
      const jngIso = jngSt ? geoToIso(jngSt.lat, jngSt.lng) : { x: center.x + 3, y: center.y };
      const gToJngDot = (jngIso.x - center.x) * cosA + (jngIso.y - center.y) * sinA;
      const gEntrySign: 1 | -1 = gToJngDot >= 0 ? -1 : 1; // enter from west/north throat flowing toward JNG!
      const l1 = groundGeom.lanes.find((l) => l.trackNo === 1);
      const l2 = groundGeom.lanes.find((l) => l.trackNo === 2);
      const northPairAcross = l1 && l2 ? (l1.across + l2.across) * 0.5 : -0.72;
      const minPairHalfLen = Math.min(
        l1?.platformHalfLen ?? outerThroatHalfLen,
        l2?.platformHalfLen ?? outerThroatHalfLen,
        outerThroatHalfLen
      );
      const groundEntryAlong = gEntrySign * minPairHalfLen;
      const groundEntryPt = emplasemenLocalToWorld(
        { center, cosA, sinA },
        groundEntryAlong,
        northPairAcross
      );
      const tEnd = { x: -gEntrySign * cosA, y: -gEntrySign * sinA };

      // Build the EXACT rendered aligned open-line polyline of `northApproachSeg` (without circular cache recursion!)
      const selfLiteRoot = {
        stationId: station.id,
        variant: cfg.variant,
        center,
        angle,
        cosA,
        sinA,
        isDoubleTrack: doubleTrack,
        isTerminus: cfg.isTerminus,
        terminusDeadEnd: cfg.terminusDeadEnd,
        outerThroatHalfLen,
        lanes: groundGeom.lanes,
        upperDeck,
      };
      const otherStId =
        northApproachSeg.fromId === station.id ? northApproachSeg.toId : northApproachSeg.fromId;
      const otherRoot =
        otherStId !== station.id ? getCachedStationEmplasemen(state, otherStId) : null;
      const rawAlignedOpen = buildAlignedOpenTrackPointsWithRoots(
        state,
        northApproachSeg,
        northApproachSeg.fromId === station.id ? selfLiteRoot : otherRoot,
        northApproachSeg.toId === station.id ? selfLiteRoot : otherRoot,
        0.30
      );
      // Orient openPts in travel direction TOWARD Manggarai
      const segPtsTowardMri =
        northApproachSeg.toId === station.id
          ? rawAlignedOpen
          : [...rawAlignedOpen].reverse().map((p) => ({
              x: p.x,
              y: p.y,
              angle: p.angle + Math.PI,
              nx: -p.nx,
              ny: -p.ny,
            }));

      let upperSwitchPt: IsoPoint;
      let tStart: { x: number; y: number };
      let switchArcFromStation = upperDeck.outerThroatHalfLen + 1.4;

      if (segPtsTowardMri.length >= 4) {
        // Pick the turnout point directly on the rendered SEG_CKI_MRI curve that yields the widest,
        // strictly convex monotonic fillet arc (`R >> halfRampDeck`, zero S-hook, zero pinch!)
        let bestIdx = Math.min(2, segPtsTowardMri.length - 3);
        let bestScore = -Infinity;
        const maxCandIdx = Math.max(1, segPtsTowardMri.length - 3);
        for (let i = 0; i <= maxCandIdx; i++) {
          const cand = segPtsTowardMri[i];
          const tx = Math.cos(cand.angle);
          const ty = Math.sin(cand.angle);
          const det = tx * tEnd.y - ty * tEnd.x;
          if (Math.abs(det) < 1e-4) continue;
          const dx = groundEntryPt.x - cand.x;
          const dy = groundEntryPt.y - cand.y;
          const s = (dx * tEnd.y - dy * tEnd.x) / det;
          const u = (tx * dy - ty * dx) / det;
          const absAng = Math.abs(Math.atan2(det, tx * tEnd.x + ty * tEnd.y));
          if (s <= 0.25 || u <= 0.25 || absAng < 0.05 || absAng > Math.PI * 0.78) continue;
          const L = Math.min(s, u) * 0.98;
          const R = L / Math.tan(absAng * 0.5);
          if (R < 0.70) continue;
          // Prefer generous fillet radius (up to ~1.9 px) while keeping turnout ~18%..48% away from Cikini throat
          const frac = i / Math.max(1, segPtsTowardMri.length - 1);
          const posBonus = 1 - Math.abs(frac - 0.22) * 1.4;
          const score = Math.min(2.2, R) * 1.8 + posBonus;
          if (score > bestScore) {
            bestScore = score;
            bestIdx = i;
          }
        }
        const chosen = segPtsTowardMri[bestIdx];
        upperSwitchPt = { x: chosen.x, y: chosen.y };
        tStart = { x: Math.cos(chosen.angle), y: Math.sin(chosen.angle) };

        // Compute exact arc distance from MRI center to chosen turnout along `northApproachSeg`
        let arcToThroat = 0;
        for (let i = bestIdx + 1; i < segPtsTowardMri.length; i++) {
          arcToThroat += Math.hypot(
            segPtsTowardMri[i].x - segPtsTowardMri[i - 1].x,
            segPtsTowardMri[i].y - segPtsTowardMri[i - 1].y
          );
        }
        const throatPt = segPtsTowardMri[segPtsTowardMri.length - 1];
        switchArcFromStation =
          arcToThroat + Math.hypot(throatPt.x - upperDeck.center.x, throatPt.y - upperDeck.center.y);
      } else {
        const segPoly = getSegmentPolyline(state, northApproachSeg);
        const revFromStation = northApproachSeg.toId === station.id;
        if (segPoly.totalLen > upperDeck.outerThroatHalfLen + 0.35) {
          switchArcFromStation = Math.min(
            segPoly.totalLen * 0.58,
            upperDeck.outerThroatHalfLen + 1.85
          );
          const sp = samplePolylineWithNormal(segPoly, switchArcFromStation, revFromStation);
          upperSwitchPt = { x: sp.x, y: sp.y };
          tStart = { x: -Math.cos(sp.angle), y: -Math.sin(sp.angle) };
        } else {
          const uSwitchAlong = uCkiSign * (upperDeck.outerThroatHalfLen + 0.8);
          upperSwitchPt = emplasemenLocalToWorld(upperDeck, uSwitchAlong, 0);
          tStart = { x: -uCkiSign * upperDeck.cosA, y: -uCkiSign * upperDeck.sinA };
        }
      }

      const rampCenterPts: Array<{ x: number; y: number; angle: number; nx: number; ny: number }> = [];
      appendSmoothTangentArcCurve(rampCenterPts, upperSwitchPt, tStart, groundEntryPt, tEnd, 0.08, 0.52);
      if (rampCenterPts.length >= 2) {
        const railLeftPts = rampCenterPts.map((p) => ({
          x: p.x - p.nx * DOUBLE_TRACK_LANE_OFFSET,
          y: p.y - p.ny * DOUBLE_TRACK_LANE_OFFSET,
        }));
        const railRightPts = rampCenterPts.map((p) => ({
          x: p.x + p.nx * DOUBLE_TRACK_LANE_OFFSET,
          y: p.y + p.ny * DOUBLE_TRACK_LANE_OFFSET,
        }));
        // Bridge both ramp rails collinearly onto Ground Tracks I & II (0.000 px gap, seamless overlap!)
        const groundBridgeRails: StraightLine2D[] = [];
        for (const targetLane of [l1, l2]) {
          if (!targetLane || targetLane.isMainline) continue;
          const pOuter = emplasemenLocalToWorld(
            { center, cosA, sinA },
            groundEntryAlong,
            targetLane.across
          );
          const innerTargetAlong = gEntrySign * Math.min(minPairHalfLen * 0.65, targetLane.platformHalfLen * 0.72);
          const pInner = emplasemenLocalToWorld(
            { center, cosA, sinA },
            innerTargetAlong,
            targetLane.across
          );
          if (Math.hypot(pOuter.x - pInner.x, pOuter.y - pInner.y) > 0.01) {
            groundBridgeRails.push({ p0: pOuter, p1: pInner });
          }
        }
        upperToGroundRamp = {
          label: 'WESEL GMR→LT.1',
          sourceSegId: northApproachSeg.id,
          centerPts: rampCenterPts,
          railLeftPts,
          railRightPts,
          groundBridgeRails,
          upperSwitchPt,
          groundEntryPt,
          switchArcFromStation,
          groundEntryArcFromStation: Math.abs(groundEntryAlong),
        };
      }
    }
  }
  // Build DIRECT STRAIGHT throat connectors aligning every unlocked incident petak right into its matching deck throat!
  const throatConnectors: EmplasemenThroatConnector[] = [];
  const incident = getIncidentSegmentsMap(state.segments).get(station.id) ?? [];
  let leftConnCount = 0;
  let rightConnCount = 0;
  const groundThroats: Array<{ end: 'left' | 'right'; railAcross: number[] }> = [];

  for (const seg of incident) {
    if (!seg.unlocked) continue;
    const poly = getSegmentPolyline(state, seg);
    if (poly.totalLen < 0.15) continue;
    const reversed = seg.toId === station.id;

    const isUpperSeg = Boolean(upperDeck && upperDeck.segmentIds.includes(seg.id));
    const deck = isUpperSeg && upperDeck
      ? {
          center: upperDeck.center,
          cosA: upperDeck.cosA,
          sinA: upperDeck.sinA,
          isDoubleTrack: upperDeck.isDoubleTrack,
          outerThroatHalfLen: upperDeck.outerThroatHalfLen,
          lanes: upperDeck.lanes,
          isTerminus: false,
          terminusDeadEnd: undefined as 'left' | 'right' | undefined,
        }
      : {
          center,
          cosA,
          sinA,
          isDoubleTrack: doubleTrack,
          outerThroatHalfLen,
          lanes: groundGeom.lanes,
          isTerminus: Boolean(cfg.isTerminus),
          terminusDeadEnd: cfg.terminusDeadEnd,
        };

    const deckMainLanes = deck.lanes.filter((l) => l.isMainline);
    const deckTopMain = deckMainLanes[0] ?? deck.lanes[0];
    const deckBotMain = deckMainLanes[deckMainLanes.length - 1] ?? deck.lanes[deck.lanes.length - 1];

    const probe = samplePolylineWithNormal(poly, Math.min(poly.totalLen * 0.22, 2.0), reversed);
    const absDot = Math.min(1, Math.abs(Math.cos(probe.angle) * deck.cosA + Math.sin(probe.angle) * deck.sinA));
    const angleDiff = Math.acos(absDot);
    const isBranch = angleDiff > 0.24;

    const trimDist = computeStationSegmentTrimDistance(poly.totalLen, deck.outerThroatHalfLen, angleDiff);
    const sTrim = samplePolylineWithNormal(poly, trimDist, reversed);
    const vx = sTrim.x - deck.center.x;
    const vy = sTrim.y - deck.center.y;
    const alongDot = vx * deck.cosA + vy * deck.sinA;

    let end: 'left' | 'right';
    if (deck.isTerminus && deck.terminusDeadEnd) {
      // Terminus (e.g. Jakarta Kota): ALL incident tracks enter exclusively through the open throat!
      end = deck.terminusDeadEnd === 'left' ? 'right' : 'left';
    } else if (Math.abs(alongDot) < 0.18 * Math.max(0.3, Math.hypot(vx, vy))) {
      end = leftConnCount <= rightConnCount ? 'left' : 'right';
    } else {
      end = alongDot >= 0 ? 'right' : 'left';
    }
    if (end === 'left') leftConnCount++;
    else rightConnCount++;

    const endSign = end === 'right' ? 1 : -1;
    const throatAlong = endSign * deck.outerThroatHalfLen;
    const anchorAcross = getStationSegmentThroatAcross(
      { lanes: deck.lanes, stationId: station.id, variant: isUpperSeg ? undefined : cfg.variant },
      seg.id
    );

    if (!isUpperSeg) {
      groundThroats.push({
        end,
        railAcross: isDoubleDoubleTrackSegment(seg)
          ? [-0.54, -0.18, 0.18, 0.54].map((off) => anchorAcross + off)
          : seg.isDoubleTrack
            ? [anchorAcross - DOUBLE_TRACK_LANE_OFFSET, anchorAcross + DOUBLE_TRACK_LANE_OFFSET]
            : [anchorAcross],
      });
    }

    const throatCenterPt = emplasemenLocalToWorld(deck, throatAlong, anchorAcross);
    const centerLine: StraightLine2D = {
      p0: throatCenterPt,
      p1: throatCenterPt,
    };

    const rails: StraightLine2D[] = [];
    if (isDoubleDoubleTrackSegment(seg) && deck.isDoubleTrack) {
      // 4-track DDT connector: ensure ALL 4 open-line rails (-0.54, -0.18, +0.18, +0.54) connect seamlessly into station tracks!
      const ddtOffsets = [-0.54, -0.18, 0.18, 0.54];
      for (const off of ddtOffsets) {
        const qOuter = emplasemenLocalToWorld(deck, throatAlong, off);
        // On Jatinegara (`JNG`), Tracks II (-0.54) & V (+0.54) are passing loops ending at `platformHalfLen` -> bridge smoothly to `outerThroatHalfLen`!
        const matchedLane = deck.lanes.find(
          (l) => !l.isMainline && Math.abs(l.across - off) < 0.015
        );
        if (matchedLane) {
          const qInner = emplasemenLocalToWorld(deck, endSign * matchedLane.platformHalfLen, matchedLane.across);
          rails.push({ p0: qInner, p1: qOuter });
        } else {
          rails.push({ p0: qOuter, p1: qOuter });
        }
      }
    } else if (seg.isDoubleTrack && deck.isDoubleTrack) {
      // Bridge cleanly into matched non-mainline passing loops (e.g. Manggarai SEG_MRI_BKD -> Tracks V-VI or custom throat anchors!)
      let minMatchedHalfLen = deck.outerThroatHalfLen;
      for (const railAcross of [
        anchorAcross + DOUBLE_TRACK_LANE_OFFSET,
        anchorAcross - DOUBLE_TRACK_LANE_OFFSET,
      ]) {
        const qOuter = emplasemenLocalToWorld(deck, throatAlong, railAcross);
        const matchedLoop = deck.lanes.find(
          (l) => !l.isMainline && Math.abs(l.across - railAcross) < 0.03
        );
        if (matchedLoop && matchedLoop.platformHalfLen < deck.outerThroatHalfLen - 0.01) {
          const qInner = emplasemenLocalToWorld(
            deck,
            endSign * matchedLoop.platformHalfLen,
            matchedLoop.across
          );
          rails.push({ p0: qInner, p1: qOuter });
          if (matchedLoop.platformHalfLen < minMatchedHalfLen) {
            minMatchedHalfLen = matchedLoop.platformHalfLen;
          }
        } else {
          rails.push({ p0: qOuter, p1: qOuter });
        }
      }
      if (minMatchedHalfLen < deck.outerThroatHalfLen - 0.01) {
        centerLine.p0 = emplasemenLocalToWorld(deck, endSign * minMatchedHalfLen, anchorAcross);
        centerLine.p1 = throatCenterPt;
      }
    } else if (!seg.isDoubleTrack && deck.isDoubleTrack && deckTopMain !== deckBotMain) {
      const qTop = emplasemenLocalToWorld(deck, throatAlong, deckTopMain.across);
      const qBot = emplasemenLocalToWorld(deck, throatAlong, deckBotMain.across);
      const pFork = emplasemenLocalToWorld(
        deck,
        throatAlong + endSign * Math.min(0.32, deck.outerThroatHalfLen * 0.24),
        0
      );
      rails.push({ p0: qTop, p1: pFork }, { p0: qBot, p1: pFork });
      centerLine.p1 = pFork;
    } else {
      const qMain = emplasemenLocalToWorld(deck, throatAlong, deckTopMain.across);
      rails.push({ p0: qMain, p1: qMain });
    }

    throatConnectors.push({
      segId: seg.id,
      end,
      isDoubleTrack: seg.isDoubleTrack,
      isElectrified: Boolean(seg.isElectrified),
      isBranch,
      isUpperDeck: isUpperSeg,
      centerLine,
      rails,
    });
  }

  return {
    stationId: station.id,
    code: station.code,
    name: station.name,
    stationClass: station.stationClass,
    variant: cfg.variant,
    verification: cfg.verification,
    isTerminus: cfg.isTerminus,
    terminusDeadEnd: cfg.terminusDeadEnd,
    integratedDepot: cfg.integratedDepot,
    integratedBalaiYasa: cfg.integratedBalaiYasa,
    integratedFreight: cfg.integratedFreight,
    upperDeck,
    upperToGroundRamp,
    center,
    angle,
    cosA,
    sinA,
    isDoubleTrack: doubleTrack,
    logicalPlatformCount,
    visualTrackCount: groundGeom.visualTrackCount,
    lanePitch: groundGeom.lanePitch,
    platformHalfLen: groundGeom.platformHalfLen,
    innerThroatHalfLen: groundGeom.innerThroatHalfLen,
    outerThroatHalfLen,
    totalHalfWidth: groundGeom.totalHalfWidth,
    lanes: alignLaneSplaysToThroats(groundGeom.lanes, groundThroats),
    platforms: groundGeom.platforms,
    wesels: groundGeom.wesels,
    signals: groundGeom.signals,
    throatConnectors,
  };
}

/**
 * A splaying lane bends across the throat to reach the line it was drawn for. When a parallel track leaves
 * the same end closer to the lane, the lane leads to that track instead, so its trains stay on course.
 */
function alignLaneSplaysToThroats(
  lanes: EmplasemenTrackLane[],
  throats: ReadonlyArray<{ end: 'left' | 'right'; railAcross: number[] }>
): EmplasemenTrackLane[] {
  const nearestRail = (lane: EmplasemenTrackLane, end: 'left' | 'right', target: number): number => {
    const ends = throats.filter((t) => t.end === end);
    // Rails of the line the lane was drawn for keep the drawn geometry.
    const own = ends.find((t) => t.railAcross.some((ac) => Math.abs(ac - target) < 0.03));
    let best = target;
    for (const throat of ends) {
      if (throat === own) continue;
      for (const ac of throat.railAcross) {
        if (Math.abs(ac - lane.across) < Math.abs(best - lane.across) - 0.03) best = ac;
      }
    }
    return best;
  };
  return lanes.map((lane) => {
    const { throatLeftAcross: left, throatRightAcross: right } = lane;
    if (left === undefined && right === undefined) return lane;
    return {
      ...lane,
      ...(left !== undefined ? { throatLeftAcross: nearestRail(lane, 'left', left) } : {}),
      ...(right !== undefined ? { throatRightAcross: nearestRail(lane, 'right', right) } : {}),
    };
  });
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
  const incMap = getIncidentSegmentsMap(state.segments);

  for (const st of Object.values(state.stations)) {
    // Render unlocked stations AND passthrough stations along unlocked corridors (e.g. Matraman MTR, CKI, MRI!)
    // so open-line rails trimmed at their throats NEVER show a blank/unrendered gap!
    const hasUnlockedIncident = (incMap.get(st.id) ?? []).some((s) => s.unlocked);
    if (!st.unlocked && !hasUnlockedIncident) continue;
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

  const projectHalfExtent = (
    l: Pick<StationEmplasemenLayout, 'cosA' | 'sinA' | 'outerThroatHalfLen' | 'totalHalfWidth'>,
    ux: number,
    uy: number
  ) =>
    Math.abs(ux * l.cosA + uy * l.sinA) * l.outerThroatHalfLen +
    Math.abs(-ux * l.sinA + uy * l.cosA) * l.totalHalfWidth;

  const accepted: StationEmplasemenLayout[] = [];
  for (const { layout } of candidates) {
    if (layout.stationId === selectedStationId) {
      accepted.push(layout);
      continue;
    }
    let collides = false;
    for (const existing of accepted) {
      const dx = layout.center.x - existing.center.x;
      const dy = layout.center.y - existing.center.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-4) {
        collides = true;
        break;
      }
      const ux = dx / dist;
      const uy = dy / dist;
      // True oriented-box (OBB) directional separation along center-to-center axis:
      // prevents MRI's south Depo/BY from falsely culling Matraman (MTR) to the east or SUD/KAT!
      const minSep =
        (projectHalfExtent(layout, ux, uy) + projectHalfExtent(existing, ux, uy)) * 0.86;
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
  if (stationHasIntegratedDepot(station.id, station)) return null;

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
 * Resolves the exact lateral offset (`across`) of a logical 1-based passenger platform track inside an emplasemen deck.
 * Explicitly excludes `depot_siding`, `balai_yasa_siding` and `dead_end` stubs so passenger trains NEVER land on Depo/BY tracks!
 * When a station has extra physical passing-loop tracks (e.g. Track III / IV on a 4J small station or emergency
 * PPKA relief sidings), overflow track numbers map directly onto those physical passing loops!
 */
export function getLaneAcrossForPlatformTrack(
  layout: Pick<StationEmplasemenLayout, 'lanes'>,
  platformTrackNo: number | null | undefined
): number {
  const numberedLanes = layout.lanes.filter((l) => typeof l.trackNo === 'number');
  const allThroughLanes = layout.lanes.filter(
    (l) => isStationTrackRole(l.role)
  );
  if (allThroughLanes.length === 0) return 0;
  if (!platformTrackNo || platformTrackNo < 1) {
    return (numberedLanes[0] ?? allThroughLanes[0]).across;
  }
  const exact = numberedLanes.find((l) => l.trackNo === platformTrackNo);
  if (exact) return exact.across;
  // Overflow track (e.g. Track 3 / 4 on a 4J small station): assign to spare physical passing loops first!
  const extraLoops = allThroughLanes.filter((l) => typeof l.trackNo !== 'number');
  if (extraLoops.length > 0 && platformTrackNo > numberedLanes.length) {
    const extraIdx = (platformTrackNo - numberedLanes.length - 1) % extraLoops.length;
    return extraLoops[extraIdx].across;
  }
  const pool = numberedLanes.length > 0 ? numberedLanes : allThroughLanes;
  const idx = (platformTrackNo - 1) % pool.length;
  return pool[idx].across;
}

/**
 * Collects the ordered chain of turnout wesels connecting the station throat (`end`) to `trackNo`,
 * ordered outermost (mainline entry) -> innermost (target platform track).
 * Supports both direct turnouts and multi-step ladder branches (e.g. CKR II/III -> IV -> V..VIII, JAKK wings),
 * tolerating short straight rail bridges between consecutive ladder turnouts!
 */
export function collectStationTurnoutChain(
  layout: Pick<StationEmplasemenLayout, 'wesels'>,
  end: 'left' | 'right',
  trackNo: number | undefined
): EmplasemenWesel[] {
  if (typeof trackNo !== 'number') return [];
  const first = layout.wesels.find(
    (w) => w.kind === 'turnout' && w.end === end && w.targetTrackNo === trackNo
  );
  if (!first) return [];
  const chain: EmplasemenWesel[] = [first];
  const visited = new Set<EmplasemenWesel>([first]);
  let cur = first;
  for (let guard = 0; guard < 12; guard++) {
    const curFromAbs = Math.abs(cur.fromLocal.along);
    let bestParent: EmplasemenWesel | null = null;
    let bestDeltaAlong = Infinity;
    for (const w of layout.wesels) {
      if (w.kind !== 'turnout' || w.end !== end || visited.has(w)) continue;
      if (Math.abs(w.toLocal.across - cur.fromLocal.across) > 0.015) continue;
      const candToAbs = Math.abs(w.toLocal.along);
      const candFromAbs = Math.abs(w.fromLocal.along);
      // Parent turnout must lie at or outward of the child's branch point (never looping inward!)
      if (candFromAbs < curFromAbs - 0.02) continue;
      const dAlong = Math.abs(candToAbs - curFromAbs);
      if (dAlong < bestDeltaAlong) {
        bestDeltaAlong = dAlong;
        bestParent = w;
      }
    }
    if (!bestParent) break;
    chain.push(bestParent);
    visited.add(bestParent);
    cur = bestParent;
  }
  return chain.reverse();
}

export interface OrientedWeselStep {
  wesel: EmplasemenWesel;
  /** Outermost longitudinal distance from station center (`>= aInner >= 0`) */
  aOuter: number;
  /** Innermost longitudinal distance from station center (`>= 0`) */
  aInner: number;
  /** Lateral `across` coordinate at `aOuter` (throat side) */
  outerAc: number;
  /** Lateral `across` coordinate at `aInner` (platform/center side) */
  innerAc: number;
}

/**
 * Finds the best monotonic-inward path of painted wesels (`turnout`, `scissor_upper`, `scissor_lower`)
 * on `end` connecting `throatAcross` (outer throat) -> `platAcross` (inner platform track).
 * - Guarantees trains & route arrows strictly hug ACTUAL painted steel wesel curves & scissor diagonals.
 * - Rejects unrelated or wrong-facing turnouts that would move away from `throatAcross`!
 */
export function findStationWeselPath(
  layout: Pick<StationEmplasemenLayout, 'wesels'>,
  end: 'left' | 'right',
  throatAcross: number,
  platAcross: number,
  targetTrackNo?: number
): OrientedWeselStep[] {
  const endSign: 1 | -1 = end === 'right' ? 1 : -1;
  const candidates: OrientedWeselStep[] = [];
  for (const w of layout.wesels) {
    if (w.end !== end) continue;
    if (w.kind !== 'turnout' && w.kind !== 'scissor_upper' && w.kind !== 'scissor_lower') continue;
    const fromSigned = w.fromLocal.along * endSign;
    const toSigned = w.toLocal.along * endSign;
    const fromAbs = Math.max(0, fromSigned);
    const toAbs = Math.max(0, toSigned);
    if (Math.abs(fromAbs - toAbs) < 0.01) continue;
    const fromIsOuter = fromAbs >= toAbs;
    candidates.push({
      wesel: w,
      aOuter: fromIsOuter ? fromAbs : toAbs,
      aInner: fromIsOuter ? toAbs : fromAbs,
      outerAc: fromIsOuter ? w.fromLocal.across : w.toLocal.across,
      innerAc: fromIsOuter ? w.toLocal.across : w.fromLocal.across,
    });
  }
  if (candidates.length === 0) return [];

  const totalLateralGap = Math.abs(throatAcross - platAcross);
  let bestPath: OrientedWeselStep[] = [];
  let bestScore = Infinity;

  const evaluateCandidatePath = (revPath: OrientedWeselStep[]) => {
    const entry = revPath[revPath.length - 1];
    const exit = revPath[0];
    const entryGap = Math.abs(entry.outerAc - throatAcross);
    // Reject wrong-facing or unrelated blades that don't bring `throatAcross` closer to `platAcross`
    if (entryGap > 0.04 && entryGap >= totalLateralGap - 0.02) return;
    let lateralTravel = 0;
    for (const st of revPath) {
      lateralTravel += Math.abs(st.outerAc - st.innerAc);
    }
    const targetBonus =
      typeof targetTrackNo === 'number' && exit.wesel.targetTrackNo === targetTrackNo ? -0.015 : 0;
    const turnoutBonus = exit.wesel.kind === 'turnout' ? -0.005 : 0;
    // Strongly prioritize exact entry alignment (`entryGap <= 0.04`), then shortest clean hop count
    const score =
      (entryGap <= 0.04 ? 0 : 10 + entryGap * 8) +
      revPath.length * 0.25 +
      lateralTravel * 0.12 +
      targetBonus +
      turnoutBonus;
    if (score < bestScore) {
      bestScore = score;
      bestPath = [...revPath].reverse();
    }
  };

  const dfs = (revPath: OrientedWeselStep[], visited: Set<EmplasemenWesel>) => {
    evaluateCandidatePath(revPath);
    if (revPath.length >= 6) return;
    const cur = revPath[revPath.length - 1];
    // Already connected cleanly to `throatAcross` -> no need to walk further outward
    if (Math.abs(cur.outerAc - throatAcross) <= 0.035) return;
    for (const parent of candidates) {
      if (visited.has(parent.wesel)) continue;
      if (Math.abs(parent.innerAc - cur.outerAc) > 0.035) continue;
      // Parent must lie outward of (or flush with) current step so `alongAbs` stays monotonic!
      if (parent.aOuter < cur.aOuter - 0.01 || parent.aInner < cur.aOuter - 0.03) continue;
      visited.add(parent.wesel);
      revPath.push(parent);
      dfs(revPath, visited);
      revPath.pop();
      visited.delete(parent.wesel);
    }
  };

  for (const last of candidates) {
    const matchesTargetTrack =
      typeof targetTrackNo === 'number' &&
      last.wesel.kind === 'turnout' &&
      last.wesel.targetTrackNo === targetTrackNo &&
      Math.abs(last.innerAc - platAcross) <= 0.05;
    if (!matchesTargetTrack && Math.abs(last.innerAc - platAcross) > 0.035) continue;
    const visited = new Set<EmplasemenWesel>([last.wesel]);
    dfs([last], visited);
  }

  return bestPath;
}

/**
 * Evaluates the exact lateral `across` coordinate & derivative `dAcrossDAlongAbs` for a train or animated
 * route arrow at longitudinal distance `alongAbs` (`0 .. outerThroatHalfLen`) inside a station emplasemen!
 * - Stays 100% dead-straight whenever `throatAcross` already aligns with `platAcross` (NEVER diverts
 *   onto an unrelated turnout/crossover blade when the route stays straight!).
 * - When switching tracks, hugs the exact painted steel wesel & scissor curves (`findStationWeselPath`)!
 */
export function sampleStationTrackAcrossAtAlong(
  layout: Pick<
    StationEmplasemenLayout,
    'lanes' | 'wesels' | 'platformHalfLen' | 'innerThroatHalfLen' | 'outerThroatHalfLen'
  >,
  trackNo: number,
  end: 'left' | 'right',
  alongAbs: number,
  throatAcross: number
): { across: number; dAcrossDAlongAbs: number } {
  const passengerLanes = layout.lanes.filter((l) => typeof l.trackNo === 'number');
  const lane =
    passengerLanes.find((l) => l.trackNo === trackNo) ??
    // The track is on the station's other deck: keep going straight on this one
    passengerLanes.reduce<EmplasemenTrackLane | undefined>(
      (best, l) =>
        !best || Math.abs(l.across - throatAcross) < Math.abs(best.across - throatAcross) ? l : best,
      undefined
    ) ??
    layout.lanes[0];
  const platAcross = lane ? lane.across : getLaneAcrossForPlatformTrack(layout, trackNo);
  const aClamped = Math.max(0, alongAbs);
  const outerLen = Math.max(0.2, layout.outerThroatHalfLen);

  const laneThroatAc = lane
    ? end === 'left'
      ? lane.throatLeftAcross
      : lane.throatRightAcross
    : undefined;
  const hasLaneSplay =
    Boolean(lane) && laneThroatAc !== undefined && Math.abs(laneThroatAc - platAcross) > 0.004;

  // 1. Direct straight-track entry/exit: when open-line rail already aligns with target track
  //    (and track has no throat splay), stay 100% straight — NEVER take any side turnout or crossover!
  if (!hasLaneSplay && Math.abs(throatAcross - platAcross) <= 0.035) {
    return { across: platAcross, dAcrossDAlongAbs: 0 };
  }

  // 2. Diverging track switch: follow the exact painted wesel/scissor path connecting throatAcross -> platAcross!
  if (!hasLaneSplay) {
    const weselSteps = findStationWeselPath(
      layout,
      end,
      throatAcross,
      platAcross,
      lane?.trackNo ?? trackNo
    );
    if (weselSteps.length > 0) {
      const entryStep = weselSteps[0];
      const exitStep = weselSteps[weselSteps.length - 1];
      if (aClamped <= exitStep.aInner) {
        return { across: platAcross, dAcrossDAlongAbs: 0 };
      }

      // Check each painted wesel link (outermost -> innermost) and any straight rail bridge between them
      for (let i = 0; i < weselSteps.length; i++) {
        const st = weselSteps[i];
        if (aClamped >= st.aInner && aClamped <= st.aOuter) {
          const span = Math.max(0.04, st.aOuter - st.aInner);
          const u = (aClamped - st.aInner) / span;
          const ease = sampleSmoothTurnoutEase(u);
          return {
            across: st.innerAc + (st.outerAc - st.innerAc) * ease.value,
            dAcrossDAlongAbs: ((st.outerAc - st.innerAc) * ease.deriv) / span,
          };
        }
        if (i + 1 < weselSteps.length) {
          const nextSt = weselSteps[i + 1];
          if (aClamped > nextSt.aOuter && aClamped < st.aInner) {
            return { across: st.innerAc, dAcrossDAlongAbs: 0 };
          }
        }
      }

      // Outward of the outermost wesel entry point (`entryStep.aOuter` .. `outerLen`)
      if (aClamped >= outerLen) {
        return { across: throatAcross, dAcrossDAlongAbs: 0 };
      }
      if (Math.abs(throatAcross - entryStep.outerAc) > 0.025) {
        const span = Math.max(0.02, outerLen - entryStep.aOuter);
        const u = Math.max(0, Math.min(1, (aClamped - entryStep.aOuter) / span));
        const ease = sampleSmoothTurnoutEase(u);
        return {
          across: entryStep.outerAc + (throatAcross - entryStep.outerAc) * ease.value,
          dAcrossDAlongAbs: ((throatAcross - entryStep.outerAc) * ease.deriv) / span,
        };
      }
      return { across: entryStep.outerAc, dAcrossDAlongAbs: 0 };
    }
  }

  // 3. Smooth splaying mainline (e.g. `BKS` Track V/VII)
  if (hasLaneSplay && lane && laneThroatAc !== undefined) {
    const splayAnchor = lane.splayFromInnerThroat
      ? layout.innerThroatHalfLen
      : lane.platformHalfLen;
    const splayTarget = lane.splayFromInnerThroat
      ? outerLen
      : layout.innerThroatHalfLen;
    if (aClamped <= splayAnchor) {
      return { across: platAcross, dAcrossDAlongAbs: 0 };
    }
    if (aClamped <= splayTarget) {
      const span = Math.max(0.06, splayTarget - splayAnchor);
      const u = (aClamped - splayAnchor) / span;
      const ease = sampleSmoothTurnoutEase(u);
      return {
        across: platAcross + (laneThroatAc - platAcross) * ease.value,
        dAcrossDAlongAbs: ((laneThroatAc - platAcross) * ease.deriv) / span,
      };
    }
    if (aClamped >= outerLen) {
      return { across: throatAcross, dAcrossDAlongAbs: 0 };
    }
    if (Math.abs(throatAcross - laneThroatAc) > 0.025 && outerLen > splayTarget + 0.04) {
      const span = Math.max(0.06, outerLen - splayTarget);
      const u = Math.max(0, Math.min(1, (aClamped - splayTarget) / span));
      const ease = sampleSmoothTurnoutEase(u);
      return {
        across: laneThroatAc + (throatAcross - laneThroatAc) * ease.value,
        dAcrossDAlongAbs: ((throatAcross - laneThroatAc) * ease.deriv) / span,
      };
    }
    return { across: laneThroatAc, dAcrossDAlongAbs: 0 };
  }

  // 4. Fallback smooth crossover transition when throatAcross differs from platAcross with no matching painted wesel
  if (Math.abs(throatAcross - platAcross) > 0.025) {
    const xStart = Math.min(layout.innerThroatHalfLen, outerLen - 0.12);
    if (aClamped <= xStart) {
      return { across: platAcross, dAcrossDAlongAbs: 0 };
    }
    if (aClamped >= outerLen) {
      return { across: throatAcross, dAcrossDAlongAbs: 0 };
    }
    const span = Math.max(0.06, outerLen - xStart);
    const u = Math.max(0, Math.min(1, (aClamped - xStart) / span));
    const ease = sampleSmoothTurnoutEase(u);
    return {
      across: platAcross + (throatAcross - platAcross) * ease.value,
      dAcrossDAlongAbs: ((throatAcross - platAcross) * ease.deriv) / span,
    };
  }
  return { across: platAcross, dAcrossDAlongAbs: 0 };
}

/**
 * Collects the ordered chain of wesels connecting the station throat (`end`) to a Freight Terminal siding (`K1..K3`),
 * walking outward across `freight_lead` and parent passenger `turnout` wesels, ordered outermost -> innermost!
 */
export function collectFreightTurnoutChain(
  layout: Pick<StationEmplasemenLayout, 'wesels'>,
  end: 'left' | 'right',
  targetLabel: string
): EmplasemenWesel[] {
  const first = layout.wesels.find(
    (w) => w.kind === 'freight_lead' && w.end === end && w.targetLabel === targetLabel
  );
  if (!first) return [];
  const chain: EmplasemenWesel[] = [first];
  const visited = new Set<EmplasemenWesel>([first]);
  let cur = first;
  for (let guard = 0; guard < 16; guard++) {
    const curFromAbs = Math.abs(cur.fromLocal.along);
    let bestParent: EmplasemenWesel | null = null;
    let bestDeltaAlong = Infinity;
    for (const w of layout.wesels) {
      if ((w.kind !== 'freight_lead' && w.kind !== 'turnout') || w.end !== end || visited.has(w)) {
        continue;
      }
      if (Math.abs(w.toLocal.across - cur.fromLocal.across) > 0.015) continue;
      const candToAbs = Math.abs(w.toLocal.along);
      const candFromAbs = Math.abs(w.fromLocal.along);
      if (candFromAbs < curFromAbs - 0.02) continue;
      const dAlong = Math.abs(candToAbs - curFromAbs);
      if (dAlong < bestDeltaAlong) {
        bestDeltaAlong = dAlong;
        bestParent = w;
      }
    }
    if (!bestParent) break;
    chain.push(bestParent);
    visited.add(bestParent);
    cur = bestParent;
  }
  return chain.reverse();
}

/**
 * Evaluates the exact lateral `across` coordinate & derivative `dAcrossDAlongAbs` for a freight train
 * traversing the physical mainline -> loop -> `freight_lead` wesel chain into/out of Freight Terminal sidings (`K1..K3`).
 */
export function sampleStationFreightAcrossAtAlong(
  layout: Pick<
    StationEmplasemenLayout,
    'lanes' | 'wesels' | 'platformHalfLen' | 'innerThroatHalfLen' | 'outerThroatHalfLen'
  >,
  freightSlot1Based: number,
  end: 'left' | 'right',
  alongAbs: number,
  throatAcross: number
): { across: number; dAcrossDAlongAbs: number } {
  const freightLanes = layout.lanes.filter((l) => l.role === 'freight_siding');
  if (freightLanes.length === 0) {
    return { across: throatAcross, dAcrossDAlongAbs: 0 };
  }
  const siding = freightLanes[(Math.max(1, freightSlot1Based) - 1) % freightLanes.length];
  const aClamped = Math.max(0, alongAbs);
  const outerLen = Math.max(0.2, layout.outerThroatHalfLen);

  const weselChain = collectFreightTurnoutChain(layout, end, siding.roman);
  if (weselChain.length > 0) {
    const entryW = weselChain[0];
    const exitW = weselChain[weselChain.length - 1];
    const exitInnerAbs = Math.min(Math.abs(exitW.fromLocal.along), Math.abs(exitW.toLocal.along));
    if (aClamped <= exitInnerAbs) {
      return { across: siding.across, dAcrossDAlongAbs: 0 };
    }

    for (let i = 0; i < weselChain.length; i++) {
      const w = weselChain[i];
      const fromAbs = Math.abs(w.fromLocal.along);
      const toAbs = Math.abs(w.toLocal.along);
      const aOuter = Math.max(fromAbs, toAbs);
      const aInner = Math.min(fromAbs, toAbs);
      const outerAc = fromAbs >= toAbs ? w.fromLocal.across : w.toLocal.across;
      const innerAc = fromAbs >= toAbs ? w.toLocal.across : w.fromLocal.across;

      if (aClamped >= aInner && aClamped <= aOuter) {
        const span = Math.max(0.04, aOuter - aInner);
        const u = (aClamped - aInner) / span;
        const ease = sampleSmoothTurnoutEase(u);
        return {
          across: innerAc + (outerAc - innerAc) * ease.value,
          dAcrossDAlongAbs: ((outerAc - innerAc) * ease.deriv) / span,
        };
      }
      if (i + 1 < weselChain.length) {
        const nextW = weselChain[i + 1];
        const nextOuter = Math.max(Math.abs(nextW.fromLocal.along), Math.abs(nextW.toLocal.along));
        if (aClamped > nextOuter && aClamped < aInner) {
          return { across: innerAc, dAcrossDAlongAbs: 0 };
        }
      }
    }

    const entryOuterAbs = Math.max(Math.abs(entryW.fromLocal.along), Math.abs(entryW.toLocal.along));
    const entryOuterAc =
      Math.abs(entryW.fromLocal.along) >= Math.abs(entryW.toLocal.along)
        ? entryW.fromLocal.across
        : entryW.toLocal.across;
    if (aClamped >= outerLen) {
      return { across: throatAcross, dAcrossDAlongAbs: 0 };
    }
    if (Math.abs(throatAcross - entryOuterAc) > 0.025 && outerLen > entryOuterAbs + 0.04) {
      const span = Math.max(0.06, outerLen - entryOuterAbs);
      const u = Math.max(0, Math.min(1, (aClamped - entryOuterAbs) / span));
      const ease = sampleSmoothTurnoutEase(u);
      return {
        across: entryOuterAc + (throatAcross - entryOuterAc) * ease.value,
        dAcrossDAlongAbs: ((throatAcross - entryOuterAc) * ease.deriv) / span,
      };
    }
    return { across: entryOuterAc, dAcrossDAlongAbs: 0 };
  }

  // Fallback smooth turnout ease when no explicit chain exists on `end`
  if (aClamped <= siding.platformHalfLen) {
    return { across: siding.across, dAcrossDAlongAbs: 0 };
  }
  if (aClamped >= outerLen) {
    return { across: throatAcross, dAcrossDAlongAbs: 0 };
  }
  const span = Math.max(0.06, outerLen - siding.platformHalfLen);
  const u = Math.max(0, Math.min(1, (aClamped - siding.platformHalfLen) / span));
  const ease = sampleSmoothTurnoutEase(u);
  return {
    across: siding.across + (throatAcross - siding.across) * ease.value,
    dAcrossDAlongAbs: ((throatAcross - siding.across) * ease.deriv) / span,
  };
}

/**
 * Maps a station's emplasemen local lateral offset (`across`) into a signed offset relative to a train's travel tangent.
 */
export function mapEmplasemenAcrossToTravelNormal(
  layout: Pick<StationEmplasemenLayout, 'cosA' | 'sinA'>,
  laneAcross: number,
  travelAngle: number
): number {
  const dot = Math.cos(travelAngle) * layout.cosA + Math.sin(travelAngle) * layout.sinA;
  return dot >= 0 ? laneAcross : -laneAcross;
}

const emplasemenCache = new Map<
  string,
  {
    dbl: boolean;
    pCount: number;
    unlocked: boolean;
    hasDepot: boolean;
    freightLevel: number;
    incLen: number;
    incSig: number;
    lat: number;
    lng: number;
    overrideRev: number;
    layout: StationEmplasemenLayout;
  }
>();
const depoCache = new Map<string, DepoYardLayout>();

/**
 * Clears cached emplasemen, aligned segment polyline, depo yard, and track spline geometries
 * whenever the Track Editor edits stations, segments, waypoints, or emplasemen layouts.
 */
export function invalidateEmplasemenGeometryCaches(segId?: string): void {
  if (segId) {
    alignedSegmentPolylineCache.delete(segId);
  } else {
    alignedSegmentPolylineCache.clear();
  }
  emplasemenCache.clear();
  depoCache.clear();
  invalidateTrackSplineCache(segId);
}

export function getCachedStationEmplasemen(
  state: EmplasemenStateInput,
  stationId: string
): StationEmplasemenLayout | null {
  const st = state.stations[stationId];
  if (!st) return null;
  const dbl = isDoubleTrackStation(state, stationId);
  const pCount = getStationPlatformCount(st);
  const unlocked = Boolean(st.unlocked);
  const hasDepot = Boolean(st.hasDepot);
  const freightLevel = resolveStationFreightLevel(state, stationId);
  const overrideRev = getActiveMapOverridesRev();
  const inc = getIncidentSegmentsMap(state.segments).get(stationId) ?? [];
  let incSig = 0;
  for (let i = 0; i < inc.length; i++) {
    const s = inc[i];
    incSig = (incSig * 13 + (s.unlocked ? 1 : 0) + (s.isDoubleTrack ? 2 : 0) + (s.isElectrified ? 4 : 0)) | 0;
  }
  const hit = emplasemenCache.get(stationId);
  if (
    hit &&
    hit.dbl === dbl &&
    hit.pCount === pCount &&
    hit.unlocked === unlocked &&
    hit.hasDepot === hasDepot &&
    hit.freightLevel === freightLevel &&
    hit.incLen === inc.length &&
    hit.incSig === incSig &&
    hit.lat === st.lat &&
    hit.lng === st.lng &&
    hit.overrideRev === overrideRev
  ) {
    return hit.layout;
  }
  const built = buildStationEmplasemenLayout(state, st);
  emplasemenCache.set(stationId, {
    dbl,
    pCount,
    unlocked,
    hasDepot,
    freightLevel,
    incLen: inc.length,
    incSig,
    lat: st.lat,
    lng: st.lng,
    overrideRev,
    layout: built,
  });
  return built;
}

export function getCachedDepoYardLayout(
  state: Pick<GameState, 'stations' | 'segments'>,
  stationId: string
): DepoYardLayout | null {
  const st = state.stations[stationId];
  if (!st) return null;
  if (stationHasIntegratedDepot(stationId, st)) return null;
  const stEmp = getCachedStationEmplasemen(state, stationId);
  const overrideRev = getActiveMapOverridesRev();
  const key = `${stationId}_${stEmp ? stEmp.outerThroatHalfLen.toFixed(2) : '0'}_${stEmp?.visualTrackCount ?? 0}_${overrideRev}`;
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
  poly: AlignedSegmentPolyline;
  reversed: boolean;
  isDoubleTrack: boolean;
  startArc: number;
  endArc: number;
}

interface OrderedRouteArcCacheEntry {
  segmentsRef: GameState['segments'];
  stationsRef: GameState['stations'];
  segLen: number;
  flagsHash: number;
  arc: { items: StitchedRouteSegment[]; totalLen: number };
}

const orderedRouteArcCache = new WeakMap<
  NonNullable<GameState['routes'][string]>,
  { dir1?: OrderedRouteArcCacheEntry; dirNeg1?: OrderedRouteArcCacheEntry }
>();

export function buildOrderedRouteArc(
  game: Pick<GameState, 'stations' | 'segments'>,
  route: NonNullable<GameState['routes'][string]>,
  direction: 1 | -1
): { items: StitchedRouteSegment[]; totalLen: number } {
  const n = route.segmentIds.length;
  let flagsHash = (n ^ (getActiveMapOverridesRev() * 2654435761)) | 0;
  for (let i = 0; i < n; i++) {
    const s = game.segments[route.segmentIds[i]];
    if (s) {
      flagsHash = (flagsHash * 31 + (s.isDoubleTrack ? 2 : 1) + (s.unlocked ? 4 : 0)) | 0;
    }
  }
  for (let i = 0; i < route.stationIds.length; i++) {
    const st = game.stations[route.stationIds[i]];
    if (st) {
      flagsHash = (flagsHash * 17 + (st.unlocked ? 1 : 0) + getStationPlatformCount(st)) | 0;
    }
  }

  let routeEntry = orderedRouteArcCache.get(route);
  const slot = direction === 1 ? routeEntry?.dir1 : routeEntry?.dirNeg1;
  if (
    slot &&
    slot.segmentsRef === game.segments &&
    slot.stationsRef === game.stations &&
    slot.segLen === n &&
    slot.flagsHash === flagsHash
  ) {
    return slot.arc;
  }

  const items: StitchedRouteSegment[] = [];
  let acc = 0;
  for (let step = 0; step < n; step++) {
    const segIdx = direction === 1 ? step : n - 1 - step;
    const segId = route.segmentIds[segIdx];
    const seg = game.segments[segId];
    if (!seg) continue;
    const fromStId = direction === 1 ? route.stationIds[segIdx] : route.stationIds[segIdx + 1];
    const toStId = direction === 1 ? route.stationIds[segIdx + 1] : route.stationIds[segIdx];
    // Use the exact unified aligned polyline so every locomotive & carriage hugs the rendered curved rails!
    const poly = getAlignedSegmentPolyline(game, seg);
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
  const arc = { items, totalLen: acc };
  if (!routeEntry) {
    routeEntry = {};
    orderedRouteArcCache.set(route, routeEntry);
  }
  const cacheItem: OrderedRouteArcCacheEntry = {
    segmentsRef: game.segments,
    stationsRef: game.stations,
    segLen: n,
    flagsHash,
    arc,
  };
  if (direction === 1) routeEntry.dir1 = cacheItem;
  else routeEntry.dirNeg1 = cacheItem;
  return arc;
}

/**
 * Samples ANY unit (locomotive or carriage `i` at `offsetBehindWorld`) along the full route WITH:
 * - Unified aligned track polyline (`getAlignedSegmentPolyline`) so trains hug EVERY curve of the rendered rail!
 * - True 2-bogie chord alignment (`unitLenWorld`) so each carriage naturally pivots along curves & turnouts!
 * - In-complex Depo & Balai Yasa stabling (`depot_siding` & `balai_yasa_siding` lanes inside the station complex,
 *   including Gambir trains physically stabled in Depo Jakarta Kota / Depo Jatinegara via `stablingDepotStationId`!)
 * - Multi-level deck resolution (e.g. Manggarai upper viaduct deck vs ground level!)
 * - Centered, strictly platform-fitting placement when stopped at a passenger platform (ZERO overhang!)
 * - Dead-straight pass-through with zero wesel deflection for LS trains on their aligned mainline!
 * - Smooth carriage-by-carriage turnout transitions when entering/leaving diverging side platforms!
 */
/**
 * Determines whether a trainset is currently located on an elevated viaduct upper deck
 * (Stasiun Manggarai Lt. 2 Layang `SEG_CKI_MRI`/`SEG_MRI_TEB` OR Stasiun Kampung Bandan Lt. 2 Atas `SEG_JAKK_KPB`/`SEG_KPB_AC`).
 * Ground-level trains return `false` so PixiJS renders them UNDERNEATH the elevated viaduct overlay,
 * while elevated trains return `true` so they glide cleanly ON TOP of the viaduct!
 */
export function isTrainOnElevatedDeck(game: GameState, train: Trainset): boolean {
  if (train.status === 'parked' || train.status === 'maintenance') return false;
  if (train.stablingLocation === 'depot' || train.stablingLocation === 'balai_yasa') return false;
  const route = train.routeId ? game.routes[train.routeId] : null;

  if (train.activeShuntRun && train.activeShuntRun.pathSegmentIds.length > 0) {
    const sIdx = Math.max(
      0,
      Math.min(train.activeShuntRun.pathSegmentIds.length - 1, train.activeShuntRun.currentPathIndex)
    );
    const shSegId = train.activeShuntRun.pathSegmentIds[sIdx];
    const fromSt = train.activeShuntRun.pathStationIds[sIdx];
    const toSt = train.activeShuntRun.pathStationIds[sIdx + 1];
    for (const stId of [fromSt, toSt]) {
      const root = stId ? getCachedStationEmplasemen(game, stId) : null;
      if (root?.upperDeck && root.upperDeck.segmentIds.includes(shSegId)) {
        if (stId === 'MRI' && shSegId === 'SEG_CKI_MRI' && isRouteUsingManggaraiGroundRamp(route)) {
          return false;
        }
        return true;
      }
    }
    return false;
  }

  const isStopped =
    train.status !== 'running' &&
    !(
      train.status === 'waiting_signal' &&
      typeof train.signalStopProgress === 'number' &&
      train.signalStopProgress > 0.02
    );
  if (isStopped && train.lastStationId) {
    const root = getCachedStationEmplasemen(game, train.lastStationId);
    if (root?.upperDeck) {
      const trk = train.assignedPlatformTrack;
      if (trk && root.upperDeck.lanes.some((l) => l.trackNo === trk)) return true;
      const activeSegId = route?.segmentIds[train.currentSegmentIndex];
      if (activeSegId && root.upperDeck.segmentIds.includes(activeSegId)) {
        if (train.lastStationId === 'MRI' && isRouteUsingManggaraiGroundRamp(route)) return false;
        return true;
      }
    }
    return false;
  }

  if (!route) return false;
  const segId = route.segmentIds[train.currentSegmentIndex];
  if (!segId) return false;
  const fromStId =
    train.direction === 1
      ? route.stationIds[train.currentSegmentIndex]
      : route.stationIds[train.currentSegmentIndex + 1];
  const toStId =
    train.direction === 1
      ? route.stationIds[train.currentSegmentIndex + 1]
      : route.stationIds[train.currentSegmentIndex];
  for (const stId of [fromStId, toStId]) {
    const root = stId ? getCachedStationEmplasemen(game, stId) : null;
    if (root?.upperDeck && root.upperDeck.segmentIds.includes(segId)) {
      if (stId === 'MRI' && segId === 'SEG_CKI_MRI' && isRouteUsingManggaraiGroundRamp(route)) {
        return false;
      }
      return true;
    }
  }
  return false;
}

/**
 * Checks whether two consecutive stitched segments reverse direction (or meet at a dead-end terminus like JAKK),
 * requiring realistic advance-into-station-then-reverse (langsir maju-mundur) instead of folding into a hairpin V!
 */
/** Keyed on stitched route items, which are rebuilt whenever the network they come from changes. */
const reversalCache = new WeakMap<StitchedRouteSegment, { next: StitchedRouteSegment; reverses: boolean }>();

function segmentsReverseAtBoundary(
  game: Pick<GameState, 'stations' | 'segments'>,
  prevSeg: StitchedRouteSegment,
  nextSeg: StitchedRouteSegment
): boolean {
  const hit = reversalCache.get(prevSeg);
  if (hit && hit.next === nextSeg) return hit.reverses;
  const reverses = computeSegmentsReverseAtBoundary(game, prevSeg, nextSeg);
  reversalCache.set(prevSeg, { next: nextSeg, reverses });
  return reverses;
}

function computeSegmentsReverseAtBoundary(
  game: Pick<GameState, 'stations' | 'segments'>,
  prevSeg: StitchedRouteSegment,
  nextSeg: StitchedRouteSegment
): boolean {
  const sharedRoot = getCachedStationEmplasemen(game, prevSeg.toStId);
  if (sharedRoot?.isTerminus) return true;
  const pOut = samplePolylineWithNormal(
    prevSeg.poly,
    Math.max(0, prevSeg.poly.totalLen - Math.min(1.0, prevSeg.poly.totalLen * 0.25)),
    prevSeg.reversed
  );
  const nIn = samplePolylineWithNormal(
    nextSeg.poly,
    Math.min(1.0, nextSeg.poly.totalLen * 0.25),
    nextSeg.reversed
  );
  const dot = Math.cos(pOut.angle) * Math.cos(nIn.angle) + Math.sin(pOut.angle) * Math.sin(nIn.angle);
  return dot < 0.20;
}

export interface SegmentThroat {
  /** Station end the segment is attached to: `1` = right (+along), `-1` = left (-along) */
  endSign: 1 | -1;
  end: 'left' | 'right';
  /** Physical distance along the station axis from center to the first open-line rail point */
  outerSpan: number;
  /** Station-local lateral position of the rail this train runs on (right-hand running, DDT pair included) */
  throatAcross: number;
}

/**
 * Locates the rail a train uses where `segment` meets the station throat of `deck`.
 * Single source of truth for the renderer AND the simulation (`src/sim/trackAlignment.ts`), so both always
 * agree on which station track lies straight ahead.
 */
export function computeSegmentThroat(params: {
  segment: TrackSegment | undefined;
  poly: AlignedSegmentPolyline;
  /** True when the train travels the segment from `toId` to `fromId` */
  reversed: boolean;
  deck: EmplasemenDeckFrame;
  /** True when the station is where the train ENTERS the segment (departing), false when arriving */
  atStart: boolean;
  isKrl: boolean;
}): SegmentThroat {
  const { segment, poly, reversed, deck, atStart, isKrl } = params;
  const openArr = poly.openPts;
  const refPt =
    openArr.length >= 2
      ? atStart !== reversed
        ? openArr[0]
        : openArr[openArr.length - 1]
      : null;
  const base = refPt ? null : samplePolylineWithNormal(poly, atStart ? 0 : poly.totalLen, reversed);
  const refX = refPt ? refPt.x : base!.x;
  const refY = refPt ? refPt.y : base!.y;
  const nx = refPt ? (reversed ? -refPt.nx : refPt.nx) : base!.nx;
  const ny = refPt ? (reversed ? -refPt.ny : refPt.ny) : base!.ny;
  const projAlong = (refX - deck.center.x) * deck.cosA + (refY - deck.center.y) * deck.sinA;
  const endSign: 1 | -1 =
    deck.isTerminus && deck.terminusDeadEnd
      ? deck.terminusDeadEnd === 'left'
        ? 1
        : -1
      : projAlong >= 0
        ? 1
        : -1;
  const ddtShift = isDoubleDoubleTrackSegment(segment) ? getDdtLateralPairShift(nx, ny, isKrl) : 0;
  const laneOffset = (segment?.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0) + ddtShift;
  return {
    endSign,
    end: endSign >= 0 ? 'right' : 'left',
    outerSpan: refPt ? Math.max(0.18, Math.abs(projAlong)) : deck.outerThroatHalfLen,
    throatAcross:
      -(refX + nx * laneOffset - deck.center.x) * deck.sinA +
      (refY + ny * laneOffset - deck.center.y) * deck.cosA,
  };
}

export interface TraversalThroat extends SegmentThroat {
  deck: EmplasemenDeckFrame;
  /** Direction of travel along the station axis (+1 = toward the right end) */
  travelAxisSign: 1 | -1;
}

/**
 * `computeSegmentThroat` for a train arriving at (`arriving`) or departing from `stationId` over `segId`.
 * Returns null when the segment does not touch the station.
 */
export function resolveTraversalThroat(
  state: EmplasemenStateInput,
  stationId: string,
  segId: string,
  movement: 'arriving' | 'departing',
  isKrl: boolean,
  route?: Pick<Route, 'segmentIds' | 'serviceType'> | null
): TraversalThroat | null {
  const segment = state.segments[segId];
  if (!segment || (segment.fromId !== stationId && segment.toId !== stationId)) return null;
  const root = getCachedStationEmplasemen(state, stationId);
  if (!root) return null;
  const deck = resolveStationDeckForSegment(root, segId, route);
  const atStart = movement === 'departing';
  const throat = computeSegmentThroat({
    segment,
    poly: getAlignedSegmentPolyline(state, segment),
    reversed: atStart === (segment.toId === stationId),
    deck,
    atStart,
    isKrl,
  });
  const travelAxisSign: 1 | -1 = atStart
    ? throat.endSign
    : throat.endSign === 1
      ? -1
      : 1;
  return { ...throat, deck, travelAxisSign };
}

/**
 * Resolves the exact 1-based passenger track number for a train traversing `stationId`:
 * 1. Explicit simulation track lock (`explicitTrackNo`) if provided.
 * 2. Layer 3 Track Editor routing policy (`evaluateStationTrackRoutingPolicy`) when strict user rules exist.
 * 3. Straightest legal track between the entry and exit rails for a train running through, otherwise the
 *    track closest to the open-line rail.
 */
function resolveStationTrackNoForTraversal(params: {
  game: Pick<GameState, 'stations' | 'segments'>;
  stationId: string;
  deck: EmplasemenDeckFrame;
  route: Pick<Route, 'segmentIds' | 'serviceType'> | null;
  isKrl: boolean;
  serviceCategory: ReturnType<typeof toTrainServiceCategory>;
  incomingSegId?: string;
  outgoingSegId?: string;
  nextStationId?: string;
  throatAcross: number;
  isStopping: boolean;
  explicitTrackNo?: number | null;
}): number {
  if (typeof params.explicitTrackNo === 'number' && params.explicitTrackNo >= 1) {
    return params.explicitTrackNo;
  }
  const { game, stationId, incomingSegId, outgoingSegId, isKrl, route } = params;
  const arriving = incomingSegId
    ? resolveTraversalThroat(game, stationId, incomingSegId, 'arriving', isKrl, route)
    : null;
  const departing = outgoingSegId
    ? resolveTraversalThroat(game, stationId, outgoingSegId, 'departing', isKrl, route)
    : null;
  const stObj = game.stations[stationId];
  const numbered = params.deck.lanes.filter((l) => typeof l.trackNo === 'number');
  const customPol = evaluateStationTrackRoutingPolicy({
    stationId,
    serviceCategory: params.serviceCategory,
    corridorSegId: outgoingSegId ?? incomingSegId,
    incomingSegId,
    outgoingSegId,
    nextStationId: params.nextStationId,
    segments: game.segments,
    travelAxisSign: (arriving ?? departing)?.travelAxisSign ?? 1,
    isStopping: params.isStopping,
    totalPlatforms: stObj ? getStationTrackCount(stObj) : Math.max(2, numbered.length),
  });
  const ruleTracks = customPol?.isStrictUserPolicy ? customPol.preferredOrder : undefined;
  if (ruleTracks && ruleTracks.length > 0 && params.isStopping) return ruleTracks[0];
  const passesStraight =
    !params.isStopping && arriving && departing && arriving.travelAxisSign === departing.travelAxisSign;
  const entryAcross = passesStraight ? arriving.throatAcross : params.throatAcross;
  const exitAcross = passesStraight ? departing.throatAcross : params.throatAcross;
  return (
    pickStraightestTrack({
      lanes: numbered,
      entryAcross,
      exitAcross,
      allowedTracks: ruleTracks,
      forbiddenTracks: customPol?.forbiddenTracks,
      tieBreakOrder: ruleTracks,
    }) ??
    pickStraightestTrack({ lanes: numbered, entryAcross, exitAcross }) ??
    ruleTracks?.[0] ??
    1
  );
}

export function sampleTrainUnitWithTrackSwitch(
  game: GameState,
  train: Trainset,
  offsetBehindWorld = 0,
  overrideProgress?: number,
  totalConsistWorldLen = 0,
  depoSlotIndex = 0,
  unitLenWorld = 0
): { x: number; y: number; angle: number; fitScale: number; lateralShift: number } {
  // 0. Active Physical Depot <-> Station Shunt Run (`activeShuntRun`: 30m pre-departure or end-of-day return to Depo!)
  //    Strictly follows grey rails, Layer 3 station routing policy & exact 1:1 physical arc length (ZERO stretching/jumping!),
  //    using realistic advance-into-station -> reverse (langsir maju-mundur) at every terminus/reversal point.
  if (train.activeShuntRun && train.activeShuntRun.pathSegmentIds.length > 0) {
    const shunt = train.activeShuntRun;
    const shuntItems: StitchedRouteSegment[] = [];
    let acc = 0;
    for (let i = 0; i < shunt.pathSegmentIds.length; i++) {
      const sId = shunt.pathSegmentIds[i];
      const seg = game.segments[sId];
      if (!seg) continue;
      const fromId = shunt.pathStationIds[i] ?? seg.fromId;
      const toId = shunt.pathStationIds[i + 1] ?? (fromId === seg.fromId ? seg.toId : seg.fromId);
      const poly = getAlignedSegmentPolyline(game, seg);
      shuntItems.push({
        segId: sId,
        fromStId: fromId,
        toStId: toId,
        poly,
        reversed: isSegmentReversed(seg, fromId),
        isDoubleTrack: seg.isDoubleTrack,
        startArc: acc,
        endArc: acc + poly.totalLen,
      });
      acc += poly.totalLen;
    }
    if (shuntItems.length > 0 && acc > 0.01) {
      const idx = Math.max(0, Math.min(shuntItems.length - 1, shunt.currentPathIndex));
      const activeSh = shuntItems[idx];
      // Find contiguous non-reversing run [chainStartIdx .. chainEndIdx] containing `idx`!
      let chainStartIdx = idx;
      while (
        chainStartIdx > 0 &&
        !segmentsReverseAtBoundary(game, shuntItems[chainStartIdx - 1], shuntItems[chainStartIdx])
      ) {
        chainStartIdx--;
      }
      let chainEndIdx = idx;
      while (
        chainEndIdx < shuntItems.length - 1 &&
        !segmentsReverseAtBoundary(game, shuntItems[chainEndIdx], shuntItems[chainEndIdx + 1])
      ) {
        chainEndIdx++;
      }
      const chainStartArc = shuntItems[chainStartIdx].startArc;
      const chainEndArc = shuntItems[chainEndIdx].endArc;
      const chainLen = Math.max(0.1, chainEndArc - chainStartArc);

      const progSh = Math.max(
        0,
        Math.min(1, overrideProgress !== undefined ? overrideProgress : shunt.segmentProgress)
      );
      const shRouteObj = train.routeId ? game.routes[train.routeId] : null;
      const shTrainIsKrl = isTrainKrlCorridorUser(train, shRouteObj);
      const shServiceCat = toTrainServiceCategory(
        shRouteObj?.serviceType ?? (shTrainIsKrl ? 'commuter' : 'passenger')
      );

      // Fit scale strictly to non-reversing run & platform so shunting consists stay crisp and tightly coupled
      let minShSeg = chainLen;
      for (let i = chainStartIdx; i <= chainEndIdx; i++) {
        const l = shuntItems[i].endArc - shuntItems[i].startArc;
        if (l > 0.1 && l < minShSeg) minShSeg = l;
      }
      const maxShLen = Math.min(chainLen * 0.90, Math.max(1.4, minShSeg * 0.78));
      const shFitScale =
        totalConsistWorldLen > 0 && totalConsistWorldLen > maxShLen
          ? maxShLen / totalConsistWorldLen
          : 1;

      const startShItem = shuntItems[chainStartIdx];
      const endShItem = shuntItems[chainEndIdx];
      const startShRoot = getCachedStationEmplasemen(game, startShItem.fromStId);
      const startShDeck = startShRoot
        ? resolveStationDeckForSegment(startShRoot, startShItem.segId, shRouteObj)
        : null;
      const endShRoot = getCachedStationEmplasemen(game, endShItem.toStId);
      const endShDeck = endShRoot
        ? resolveStationDeckForSegment(endShRoot, endShItem.segId, shRouteObj)
        : null;

      const startIsJunc = Boolean(game.stations[startShItem.fromStId]?.isJunctionNode);
      const endIsJunc = Boolean(game.stations[endShItem.toStId]?.isJunctionNode);
      const startBackRoom =
        startShDeck && !startIsJunc ? startShDeck.platformHalfLen * 0.96 : 0;
      const startAdvance =
        startShDeck && !startIsJunc && startShDeck.isTerminus
          ? Math.min(
              startShDeck.platformHalfLen * 0.85,
              Math.max(0, (startShItem.endArc - startShItem.startArc) * 0.42)
            )
          : 0;
      const endStopAdvance =
        endShDeck && !endIsJunc ? endShDeck.platformHalfLen * 0.88 : 0;

      const extChainMinArc = chainStartArc - startBackRoom;
      const extChainMaxArc = chainEndArc + endStopAdvance;
      const legStartArc = activeSh.startArc + (idx === chainStartIdx ? startAdvance : 0);
      const legEndArc = activeSh.endArc + (idx === chainEndIdx ? endStopAdvance : 0);
      const rawHead = legStartArc + progSh * (legEndArc - legStartArc);

      // Resolve a SINGLE consistent track per station node along `[chainStartIdx .. chainEndIdx]`
      // so incoming rear cars and outgoing front cars ALWAYS agree on the exact same rail!
      const shuntNodeTrackCache = new Map<number, number>();
      const resolveShuntNodeTrack = (
        nodeIdx: number,
        stId: string,
        deck: EmplasemenDeckFrame,
        throatAcross: number,
        incomingItem: StitchedRouteSegment | undefined,
        outgoingItem: StitchedRouteSegment | undefined,
        isStopping: boolean
      ): number => {
        const cached = shuntNodeTrackCache.get(nodeIdx);
        if (cached !== undefined) return cached;
        const trk = resolveStationTrackNoForTraversal({
          game,
          stationId: stId,
          deck,
          route: shRouteObj,
          isKrl: shTrainIsKrl,
          serviceCategory: shServiceCat,
          incomingSegId: incomingItem?.segId,
          outgoingSegId: outgoingItem?.segId,
          nextStationId: outgoingItem?.toStId,
          throatAcross,
          isStopping,
        });
        shuntNodeTrackCache.set(nodeIdx, trk);
        return trk;
      };

      const computeShuntThroat = (item: StitchedRouteSegment, deck: EmplasemenDeckFrame, atStart: boolean) =>
        computeSegmentThroat({
          segment: game.segments[item.segId],
          poly: item.poly,
          reversed: item.reversed,
          deck,
          atStart,
          isKrl: shTrainIsKrl,
        });

      const sampleShuntPt = (arcD: number) => {
        const d = Math.max(extChainMinArc, Math.min(extChainMaxArc, arcD));

        // 0a. Straight platform tail room behind `chainStartArc` (terminus / origin departure with zero bunching!)
        if (d < chainStartArc && startShDeck) {
          const th = computeShuntThroat(startShItem, startShDeck, true);
          const trk = resolveShuntNodeTrack(
            chainStartIdx,
            startShItem.fromStId,
            startShDeck,
            th.throatAcross,
            undefined,
            startShItem,
            !startIsJunc
          );
          const platAcross = getLaneAcrossForPlatformTrack(startShDeck, trk);
          const backAlong = chainStartArc - d;
          const wp = emplasemenLocalToWorld(startShDeck, -th.endSign * backAlong, platAcross);
          return {
            x: wp.x,
            y: wp.y,
            angle: th.endSign >= 0 ? startShDeck.angle : startShDeck.angle + Math.PI,
            lateralShift: platAcross,
          };
        }

        // 0b. Straight platform nose extension past `chainEndArc` (final destination docking at exact 1:1 scale!)
        if (d > chainEndArc && endShDeck) {
          const th = computeShuntThroat(endShItem, endShDeck, false);
          const trk = resolveShuntNodeTrack(
            chainEndIdx + 1,
            endShItem.toStId,
            endShDeck,
            th.throatAcross,
            endShItem,
            undefined,
            !endIsJunc
          );
          const platAcross = getLaneAcrossForPlatformTrack(endShDeck, trk);
          const extraAlong = d - chainEndArc;
          const wp = emplasemenLocalToWorld(endShDeck, -th.endSign * extraAlong, platAcross);
          return {
            x: wp.x,
            y: wp.y,
            angle: -th.endSign >= 0 ? endShDeck.angle : endShDeck.angle + Math.PI,
            lateralShift: platAcross,
          };
        }

        let itemIdx = chainEndIdx;
        for (let i = chainStartIdx; i <= chainEndIdx; i++) {
          if (d <= shuntItems[i].endArc || i === chainEndIdx) {
            itemIdx = i;
            break;
          }
        }
        const item = shuntItems[itemIdx];
        const prevShItem = itemIdx > chainStartIdx ? shuntItems[itemIdx - 1] : undefined;
        const nextShItem = itemIdx < chainEndIdx ? shuntItems[itemIdx + 1] : undefined;
        const localS = Math.max(0, Math.min(item.poly.totalLen, d - item.startArc));
        const base = samplePolylineWithNormal(item.poly, localS, item.reversed);
        const segObj = game.segments[item.segId];
        const ddtShift = isDoubleDoubleTrackSegment(segObj)
          ? getDdtLateralPairShift(base.nx, base.ny, shTrainIsKrl)
          : 0;
        const mainlineOff = (item.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0) + ddtShift;

        // Departing station throat -> exact 1:1 physical arc length from center (0) to outer throat (`outerSpan`)!
        const fRoot = getCachedStationEmplasemen(game, item.fromStId);
        const fDeck = fRoot ? resolveStationDeckForSegment(fRoot, item.segId, shRouteObj) : null;
        const fTrim = item.reversed ? item.poly.trimEndArc : item.poly.trimStartArc;
        const fZone =
          fTrim > 0.08
            ? fTrim
            : fDeck
              ? Math.min(fDeck.outerThroatHalfLen, item.poly.totalLen * 0.48)
              : 0;
        if (fDeck && fZone > 0.08 && localS < fZone) {
          const th = computeShuntThroat(item, fDeck, true);
          const trk = resolveShuntNodeTrack(
            itemIdx,
            item.fromStId,
            fDeck,
            th.throatAcross,
            prevShItem,
            item,
            itemIdx === chainStartIdx && !startIsJunc
          );
          const alongAbs = (localS / fZone) * th.outerSpan;
          const alongSigned = th.endSign * alongAbs;
          const sampled = sampleStationTrackAcrossAtAlong(
            fDeck,
            trk,
            th.end,
            alongAbs,
            th.throatAcross
          );
          const wp = emplasemenLocalToWorld(fDeck, alongSigned, sampled.across);
          const tx = th.endSign * fDeck.cosA - sampled.dAcrossDAlongAbs * fDeck.sinA;
          const ty = th.endSign * fDeck.sinA + sampled.dAcrossDAlongAbs * fDeck.cosA;
          return { x: wp.x, y: wp.y, angle: Math.atan2(ty, tx), lateralShift: sampled.across };
        }

        // Approaching station throat -> exact 1:1 physical arc length from outer throat (`outerSpan`) to center (0)!
        const distToEnd = item.poly.totalLen - localS;
        const tRoot = getCachedStationEmplasemen(game, item.toStId);
        const tDeck = tRoot ? resolveStationDeckForSegment(tRoot, item.segId, shRouteObj) : null;
        const tTrim = item.reversed ? item.poly.trimStartArc : item.poly.trimEndArc;
        const tZone =
          tTrim > 0.08
            ? tTrim
            : tDeck
              ? Math.min(tDeck.outerThroatHalfLen, item.poly.totalLen * 0.48)
              : 0;
        if (tDeck && tZone > 0.08 && distToEnd < tZone) {
          const th = computeShuntThroat(item, tDeck, false);
          const trk = resolveShuntNodeTrack(
            itemIdx + 1,
            item.toStId,
            tDeck,
            th.throatAcross,
            item,
            nextShItem,
            itemIdx === chainEndIdx && !endIsJunc
          );
          const alongAbs = (distToEnd / tZone) * th.outerSpan;
          const alongSigned = th.endSign * alongAbs;
          const sampled = sampleStationTrackAcrossAtAlong(
            tDeck,
            trk,
            th.end,
            alongAbs,
            th.throatAcross
          );
          const wp = emplasemenLocalToWorld(tDeck, alongSigned, sampled.across);
          const tx = -th.endSign * tDeck.cosA + sampled.dAcrossDAlongAbs * tDeck.sinA;
          const ty = -th.endSign * tDeck.sinA - sampled.dAcrossDAlongAbs * tDeck.cosA;
          return { x: wp.x, y: wp.y, angle: Math.atan2(ty, tx), lateralShift: sampled.across };
        }

        return {
          x: base.x + base.nx * mainlineOff,
          y: base.y + base.ny * mainlineOff,
          angle: base.angle,
          lateralShift: mainlineOff,
        };
      };

      const clampedHead = Math.max(
        Math.min(extChainMaxArc, extChainMinArc + totalConsistWorldLen * shFitScale),
        Math.min(extChainMaxArc, rawHead)
      );
      const sDist = Math.max(
        extChainMinArc,
        Math.min(extChainMaxArc, clampedHead - offsetBehindWorld * shFitScale)
      );
      const pt = sampleShuntPt(sDist);
      if (unitLenWorld > 0.01) {
        const halfBogie = Math.min(
          unitLenWorld * shFitScale * 0.36,
          Math.max(0.02, (extChainMaxArc - extChainMinArc) * 0.25)
        );
        const f = sampleShuntPt(Math.min(extChainMaxArc, sDist + halfBogie));
        const r = sampleShuntPt(Math.max(extChainMinArc, sDist - halfBogie));
        if (Math.hypot(f.x - r.x, f.y - r.y) > 1e-5) {
          return {
            x: (f.x + r.x) * 0.5,
            y: (f.y + r.y) * 0.5,
            angle: Math.atan2(f.y - r.y, f.x - r.x),
            fitScale: shFitScale,
            lateralShift: pt.lateralShift,
          };
        }
      }
      return { ...pt, fitScale: shFitScale };
    }
  }

  // 1A. Stabled in integrated Balai Yasa overhaul hall inside the host station complex!
  if (train.status !== 'running' && train.stablingLocation === 'balai_yasa') {
    const byStationId = train.stablingDepotStationId ?? train.lastStationId;
    const stLayout = getCachedStationEmplasemen(game, byStationId);
    const bySidings = stLayout?.lanes.filter((l) => l.role === 'balai_yasa_siding') ?? [];
    if (stLayout && bySidings.length > 0) {
      const siding = bySidings[Math.abs(depoSlotIndex) % bySidings.length];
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
  }

  // 1B. Stabled in Depo: use integrated in-complex Depo sidings (resolving remote depot e.g. GMR -> JAKK/JNG!)
  if (train.status !== 'running' && train.stablingLocation === 'depot') {
    const depotStationId = train.stablingDepotStationId ?? train.lastStationId;
    const stLayout = getCachedStationEmplasemen(game, depotStationId);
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

    const depo = getCachedDepoYardLayout(game, depotStationId);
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
  const activeArcIdx = Math.min(stepIdx, arc.items.length - 1);
  const activeItem = arc.items[activeArcIdx];

  const rawProg =
    overrideProgress !== undefined
      ? overrideProgress
      : train.status === 'waiting_signal' && typeof train.signalStopProgress === 'number'
        ? train.signalStopProgress
        : train.segmentProgress;
  const prog = Math.max(0, Math.min(1, rawProg));

  let minPetakLen = arc.totalLen;
  for (const it of arc.items) {
    const segLen = it.endArc - it.startArc;
    if (segLen > 0.1 && segLen < minPetakLen) minPetakLen = segLen;
  }
  const maxAllowedLen = Math.min(arc.totalLen * 0.94, Math.max(1.8, minPetakLen * 0.80));
  const baseFitScale =
    totalConsistWorldLen > 0 && totalConsistWorldLen > maxAllowedLen
      ? maxAllowedLen / totalConsistWorldLen
      : 1;

  const isFreightTrain = isFreightTrainset(train) || isFreightRoute(route);
  const routeStopSet =
    route.stopStationIds && route.stopStationIds.length >= 2
      ? new Set(route.stopStationIds)
      : null;
  const isScheduledStopAt = (stId: string): boolean => {
    const stObj = game.stations[stId];
    if (stObj?.isJunctionNode || stObj?.isDepotOnly) return false;
    if (stId === route.stationIds[0] || stId === route.stationIds[route.stationIds.length - 1]) {
      return true;
    }
    return routeStopSet ? routeStopSet.has(stId) : true;
  };

  // Stopped at a passenger platform or integrated Freight Terminal siding: place dead-straight centered strictly inside the track!
  const isStoppedAtPlatform =
    train.status !== 'running' &&
    !(train.status === 'waiting_signal' && typeof train.signalStopProgress === 'number' && train.signalStopProgress > 0.02);

  if (isStoppedAtPlatform) {
    const physStId =
      train.stablingLocation === 'station_platform' &&
      train.stagingStationId &&
      game.stations[train.stagingStationId]
        ? train.stagingStationId
        : train.lastStationId;
    const isStagedNearby = physStId !== train.lastStationId;
    const stRoot = getCachedStationEmplasemen(game, physStId);
    const stLayout = stRoot
      ? isStagedNearby
        ? stRoot.upperDeck &&
          train.assignedPlatformTrack &&
          stRoot.upperDeck.lanes.some((l) => l.trackNo === train.assignedPlatformTrack)
          ? { ...stRoot.upperDeck, isUpperDeck: true }
          : stRoot
        : resolveStationDeckForSegment(stRoot, activeItem.segId, route)
      : null;
    if (stLayout) {
      const freightLanes = stLayout.lanes.filter((l) => l.role === 'freight_siding');
      const useFreightStopped =
        !isStagedNearby &&
        freightLanes.length > 0 &&
        (Boolean(train.assignedFreightSidingSlot) || isFreightTrain);
      const freightSiding = useFreightStopped
        ? freightLanes[(Math.max(1, train.assignedFreightSidingSlot ?? 1) - 1) % freightLanes.length]
        : null;
      const targetAcross = freightSiding
        ? freightSiding.across
        : getLaneAcrossForPlatformTrack(stLayout, train.assignedPlatformTrack ?? 1);
      const effectiveHalfLen = freightSiding
        ? freightSiding.platformHalfLen
        : stLayout.platformHalfLen;
      let faceSign: 1 | -1 = 1;
      if (!isStagedNearby) {
        const refSample =
          train.lastStationId === activeItem.fromStId
            ? samplePolylineWithNormal(activeItem.poly, 0, activeItem.reversed)
            : samplePolylineWithNormal(activeItem.poly, activeItem.poly.totalLen, activeItem.reversed);
        const faceDot = Math.cos(refSample.angle) * stLayout.cosA + Math.sin(refSample.angle) * stLayout.sinA;
        faceSign = faceDot >= 0 ? 1 : -1;
      }

      const maxPlatConsistLen = Math.max(0.32, effectiveHalfLen * 1.76);
      const platFitScale =
        totalConsistWorldLen > 0 && totalConsistWorldLen > maxPlatConsistLen
          ? Math.min(baseFitScale, maxPlatConsistLen / totalConsistWorldLen)
          : baseFitScale;
      // Stop right at the forward END of the platform or cargo siding (0.90 * halfLen)
      // so approaching trains decelerate smoothly to 0 km/j and stay at the EXACT same pixel with zero snap!
      const headAlong = isStagedNearby
        ? Math.min(effectiveHalfLen * 0.88, (totalConsistWorldLen * platFitScale) * 0.5)
        : faceSign * (effectiveHalfLen * 0.90);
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

  // Restrict consist strictly inside the contiguous non-reversing leg run containing `activeItem`
  // so no carriage EVER folds backward into a hairpin U-turn at a terminus or reversing hub!
  let runStartIdx = activeArcIdx;
  while (
    runStartIdx > 0 &&
    !segmentsReverseAtBoundary(game, arc.items[runStartIdx - 1], arc.items[runStartIdx])
  ) {
    runStartIdx--;
  }
  let runEndIdx = activeArcIdx;
  while (
    runEndIdx < arc.items.length - 1 &&
    !segmentsReverseAtBoundary(game, arc.items[runEndIdx], arc.items[runEndIdx + 1])
  ) {
    runEndIdx++;
  }
  const runStartItem = arc.items[runStartIdx];
  const runEndItem = arc.items[runEndIdx];
  const runMinArc = runStartItem.startArc;
  const runMaxArc = runEndItem.endArc;

  const getStopEffectiveHalfLen = (stId: string, deck: EmplasemenDeckFrame | null): number => {
    if (!deck) return 0;
    if (isFreightTrain && isScheduledStopAt(stId)) {
      const fLanes = deck.lanes.filter((l) => l.role === 'freight_siding');
      if (fLanes.length > 0) {
        const slot = Math.max(1, train.assignedFreightSidingSlot ?? 1);
        return fLanes[(slot - 1) % fLanes.length].platformHalfLen;
      }
    }
    return deck.platformHalfLen;
  };

  const activeFromRoot = getCachedStationEmplasemen(game, activeItem.fromStId);
  const activeFromDeck = activeFromRoot
    ? resolveStationDeckForSegment(activeFromRoot, activeItem.segId, route)
    : null;
  const activeToRoot = getCachedStationEmplasemen(game, activeItem.toStId);
  const activeToDeck = activeToRoot
    ? resolveStationDeckForSegment(activeToRoot, activeItem.segId, route)
    : null;
  const runStartRoot = getCachedStationEmplasemen(game, runStartItem.fromStId);
  const runStartDeck = runStartRoot
    ? resolveStationDeckForSegment(runStartRoot, runStartItem.segId, route)
    : null;
  const runEndRoot = getCachedStationEmplasemen(game, runEndItem.toStId);
  const runEndDeck = runEndRoot
    ? resolveStationDeckForSegment(runEndRoot, runEndItem.segId, route)
    : null;

  const activeSegLen = Math.max(0.05, activeItem.endArc - activeItem.startArc);
  const fromIsStop =
    Boolean(activeFromDeck) &&
    (isScheduledStopAt(activeItem.fromStId) ||
      (activeArcIdx === runStartIdx && Boolean(activeFromDeck?.isTerminus)));
  const toIsStop =
    Boolean(activeToDeck) &&
    (isScheduledStopAt(activeItem.toStId) ||
      Boolean(train.pendingTransition?.targetStationId === activeItem.toStId));

  const fromEffHalf = getStopEffectiveHalfLen(activeItem.fromStId, activeFromDeck);
  const toEffHalf = getStopEffectiveHalfLen(activeItem.toStId, activeToDeck);
  const fromAdvance = fromIsStop ? Math.min(fromEffHalf * 0.90, activeSegLen * 0.42) : 0;
  const nextAfterActive = activeArcIdx < runEndIdx ? arc.items[activeArcIdx + 1] : null;
  const nextAfterSameDeck = Boolean(
    nextAfterActive &&
      activeToRoot &&
      activeToDeck &&
      resolveStationDeckForSegment(activeToRoot, nextAfterActive.segId, route) === activeToDeck
  );
  const toAdvance = toIsStop
    ? nextAfterActive
      ? nextAfterSameDeck
        ? Math.min(toEffHalf * 0.90, Math.max(0.05, (nextAfterActive.endArc - nextAfterActive.startArc) * 0.48))
        : 0
      : toEffHalf * 0.90
    : 0;

  const startBackRoom =
    runStartDeck && !game.stations[runStartItem.fromStId]?.isJunctionNode
      ? getStopEffectiveHalfLen(runStartItem.fromStId, runStartDeck) * 0.96
      : 0;
  const endStopAdvance =
    runEndDeck && !game.stations[runEndItem.toStId]?.isJunctionNode && activeArcIdx === runEndIdx && toIsStop
      ? toAdvance
      : 0;

  const extendedRunMinArc = runMinArc - startBackRoom;
  const extendedRunMaxArc = runMaxArc + endStopAdvance;

  const startHeadArc = activeItem.startArc + fromAdvance;
  const endHeadArc = activeItem.endArc + toAdvance;
  let rawHeadArc = startHeadArc + prog * (endHeadArc - startHeadArc);

  // Smoothly harmonize `fitScale` with stopping platform capacity near stop endpoints (zero pop, constant tight coupling!)
  let fitScale = baseFitScale;
  if (fromIsStop && fromEffHalf > 0 && prog < 0.22) {
    const fromPlatMax = Math.max(0.32, fromEffHalf * 1.76);
    const fromPlatFit =
      totalConsistWorldLen > fromPlatMax
        ? Math.min(baseFitScale, fromPlatMax / totalConsistWorldLen)
        : baseFitScale;
    const ease = sampleSmoothTurnoutEase(prog / 0.22).value;
    fitScale = fromPlatFit + (baseFitScale - fromPlatFit) * ease;
  }
  if (toIsStop && toEffHalf > 0 && prog > 0.78) {
    const toPlatMax = Math.max(0.32, toEffHalf * 1.76);
    const toPlatFit =
      totalConsistWorldLen > toPlatMax
        ? Math.min(baseFitScale, toPlatMax / totalConsistWorldLen)
        : baseFitScale;
    const ease = sampleSmoothTurnoutEase((prog - 0.78) / 0.22).value;
    fitScale = Math.min(fitScale, baseFitScale + (toPlatFit - baseFitScale) * ease);
  }
  const effectiveConsistLen = totalConsistWorldLen * fitScale;

  // When held outside a destination Home Signal (`platform_queue`), stop cleanly before the station throat!
  if (
    train.status === 'waiting_signal' &&
    train.signalHoldReason === 'platform_queue' &&
    typeof train.signalStopProgress === 'number' &&
    train.signalStopProgress > 0.02
  ) {
    const destLayout = activeToDeck;
    if (destLayout && activeItem.poly.totalLen > destLayout.outerThroatHalfLen + 0.35) {
      const homeCapArc = activeItem.endArc - destLayout.outerThroatHalfLen - 0.14;
      rawHeadArc = Math.min(rawHeadArc, homeCapArc);
    }
  }

  const trainIsKrlForSample = isTrainKrlCorridorUser(train, route);
  const serviceCatForSample = toTrainServiceCategory(
    route.serviceType ?? (trainIsKrlForSample ? 'commuter' : 'passenger')
  );
  const usesMriGroundRamp = isRouteUsingManggaraiGroundRamp(route);

  // Per-station-node track cache along `[runStartIdx .. runEndIdx]` so rear cars on `segIdx - 1`
  // and front cars on `segIdx` ALWAYS share the exact same track at every shared station/junction!
  const routeNodeTrackCache = new Map<number, number>();
  const resolveRouteNodeTrack = (
    nodeIdx: number,
    stId: string,
    deck: EmplasemenDeckFrame,
    throatAcross: number,
    incomingItem: StitchedRouteSegment | undefined,
    outgoingItem: StitchedRouteSegment | undefined
  ): number => {
    const cached = routeNodeTrackCache.get(nodeIdx);
    if (cached !== undefined) return cached;
    let explicitTrack: number | null | undefined;
    if (nodeIdx === activeArcIdx) {
      explicitTrack = train.departingPlatformTrack ?? train.assignedPlatformTrack;
    } else if (nodeIdx === activeArcIdx + 1) {
      explicitTrack = train.approachingPlatformTrack;
    }
    const trk = resolveStationTrackNoForTraversal({
      game,
      stationId: stId,
      deck,
      route,
      isKrl: trainIsKrlForSample,
      serviceCategory: serviceCatForSample,
      incomingSegId: incomingItem?.segId,
      outgoingSegId: outgoingItem?.segId,
      nextStationId: outgoingItem?.toStId,
      throatAcross,
      isStopping: isScheduledStopAt(stId),
      explicitTrackNo: explicitTrack,
    });
    routeNodeTrackCache.set(nodeIdx, trk);
    return trk;
  };

  const computeRouteThroat = (segItem: StitchedRouteSegment, deck: EmplasemenDeckFrame, atStart: boolean) =>
    computeSegmentThroat({
      segment: game.segments[segItem.segId],
      poly: segItem.poly,
      reversed: segItem.reversed,
      deck,
      atStart,
      isKrl: trainIsKrlForSample,
    });

  const sampleRailPointAtArc = (
    arcDist: number
  ): { x: number; y: number; angle: number; lateralShift: number } => {
    const distClamped = Math.max(extendedRunMinArc, Math.min(extendedRunMaxArc, arcDist));

    // 0a. Straight platform tail extension behind `runMinArc` (e.g. departing terminus JAKK with zero bunching!)
    if (distClamped < runMinArc && runStartDeck) {
      const th = computeRouteThroat(runStartItem, runStartDeck, true);
      const fLanes = runStartDeck.lanes.filter((l) => l.role === 'freight_siding');
      const useF = isFreightTrain && isScheduledStopAt(runStartItem.fromStId) && fLanes.length > 0;
      const platAcross = useF
        ? fLanes[(Math.max(1, train.assignedFreightSidingSlot ?? 1) - 1) % fLanes.length].across
        : getLaneAcrossForPlatformTrack(
            runStartDeck,
            resolveRouteNodeTrack(
              runStartIdx,
              runStartItem.fromStId,
              runStartDeck,
              th.throatAcross,
              undefined,
              runStartItem
            )
          );
      const backAlong = runMinArc - distClamped;
      const wp = emplasemenLocalToWorld(runStartDeck, -th.endSign * backAlong, platAcross);
      return {
        x: wp.x,
        y: wp.y,
        angle: th.endSign >= 0 ? runStartDeck.angle : runStartDeck.angle + Math.PI,
        lateralShift: platAcross,
      };
    }

    // 0b. Straight platform nose extension past `runMaxArc` (e.g. arriving at terminus stop at exact 1:1 scale!)
    if (distClamped > runMaxArc && runEndDeck) {
      const th = computeRouteThroat(runEndItem, runEndDeck, false);
      const fLanes = runEndDeck.lanes.filter((l) => l.role === 'freight_siding');
      const useF = isFreightTrain && isScheduledStopAt(runEndItem.toStId) && fLanes.length > 0;
      const platAcross = useF
        ? fLanes[(Math.max(1, train.assignedFreightSidingSlot ?? 1) - 1) % fLanes.length].across
        : getLaneAcrossForPlatformTrack(
            runEndDeck,
            resolveRouteNodeTrack(
              runEndIdx + 1,
              runEndItem.toStId,
              runEndDeck,
              th.throatAcross,
              runEndItem,
              undefined
            )
          );
      const extraAlong = distClamped - runMaxArc;
      const wp = emplasemenLocalToWorld(runEndDeck, -th.endSign * extraAlong, platAcross);
      return {
        x: wp.x,
        y: wp.y,
        angle: -th.endSign >= 0 ? runEndDeck.angle : runEndDeck.angle + Math.PI,
        lateralShift: platAcross,
      };
    }

    let segIdx = runEndIdx;
    for (let i = runStartIdx; i <= runEndIdx; i++) {
      if (distClamped <= arc.items[i].endArc || i === runEndIdx) {
        segIdx = i;
        break;
      }
    }
    const segItem = arc.items[segIdx];
    const prevSegItem = segIdx > runStartIdx ? arc.items[segIdx - 1] : undefined;
    const nextSegItem = segIdx < runEndIdx ? arc.items[segIdx + 1] : undefined;

    const localS = Math.max(0, Math.min(segItem.poly.totalLen, distClamped - segItem.startArc));
    const basePt = samplePolylineWithNormal(segItem.poly, localS, segItem.reversed);
    const segObj = game.segments[segItem.segId];
    const isDdtSeg = isDoubleDoubleTrackSegment(segObj);
    const ddtPairShift = isDdtSeg
      ? getDdtLateralPairShift(basePt.nx, basePt.ny, trainIsKrlForSample)
      : 0;
    const mainlineOffset = (segItem.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0) + ddtPairShift;

    const lateralShift = mainlineOffset;
    const dLateralDS = 0;

    const fromRoot = getCachedStationEmplasemen(game, segItem.fromStId);
    const toRoot = getCachedStationEmplasemen(game, segItem.toStId);
    const fromLayout = fromRoot ? resolveStationDeckForSegment(fromRoot, segItem.segId, route) : null;
    const toLayout = toRoot ? resolveStationDeckForSegment(toRoot, segItem.segId, route) : null;

    // Manggarai Dedicated Descending Wesel Ramp for Gambir KA Jarak Jauh (`SEG_CKI_MRI` -> Ground Level Peron Tingkat Dasar!)
    if (usesMriGroundRamp && segItem.segId === 'SEG_CKI_MRI') {
      const mriRoot = segItem.toStId === 'MRI' ? toRoot : segItem.fromStId === 'MRI' ? fromRoot : null;
      const ramp = mriRoot?.upperToGroundRamp;
      if (ramp && ramp.centerPts.length >= 2 && mriRoot) {
        const rampSpan = Math.min(
          segItem.poly.totalLen * 0.78,
          ramp.switchArcFromStation ?? mriRoot.outerThroatHalfLen * 1.45
        );
        const rampEndArc = ramp.groundEntryArcFromStation ?? mriRoot.platformHalfLen * 0.65;
        const enteringMri = segItem.toStId === 'MRI';
        const distFromMri = enteringMri ? segItem.poly.totalLen - localS : localS;
        if (distFromMri <= rampSpan && distFromMri >= rampEndArc) {
          const u = Math.max(
            0,
            Math.min(1, 1 - (distFromMri - rampEndArc) / Math.max(0.1, rampSpan - rampEndArc))
          );
          const idxF = u * (ramp.centerPts.length - 1);
          const i0 = Math.floor(idxF);
          const i1 = Math.min(ramp.centerPts.length - 1, i0 + 1);
          const frac = idxF - i0;
          const p0 = ramp.centerPts[i0];
          const p1 = ramp.centerPts[i1];
          const cx = p0.x + (p1.x - p0.x) * frac;
          const cy = p0.y + (p1.y - p0.y) * frac;
          const ang = enteringMri ? p0.angle : p0.angle + Math.PI;
          const nx = -Math.sin(ang);
          const ny = Math.cos(ang);
          const off = DOUBLE_TRACK_LANE_OFFSET;
          return {
            x: cx + nx * off,
            y: cy + ny * off,
            angle: ang,
            lateralShift: off,
          };
        }
      }
    }

    // A. Departing throat transition — exact 1:1 physical arc length from station center (0) to outer throat (`outerSpan`)!
    const fromFreightLanes = fromLayout
      ? fromLayout.lanes.filter((l) => l.role === 'freight_siding')
      : [];
    const useFreightDep =
      Boolean(fromLayout) &&
      isFreightTrain &&
      isScheduledStopAt(segItem.fromStId) &&
      fromFreightLanes.length > 0;
    const depTrimArc = segItem.reversed ? segItem.poly.trimEndArc : segItem.poly.trimStartArc;
    const depZoneArc =
      depTrimArc > 0.08
        ? depTrimArc
        : fromLayout
          ? Math.min(fromLayout.outerThroatHalfLen, segItem.poly.totalLen * 0.48)
          : 0;
    if (fromLayout && depZoneArc > 0.08 && localS < depZoneArc) {
      const th = computeRouteThroat(segItem, fromLayout, true);
      const depTrack = resolveRouteNodeTrack(
        segIdx,
        segItem.fromStId,
        fromLayout,
        th.throatAcross,
        prevSegItem,
        segItem
      );
      const freightSlot = Math.max(1, train.assignedFreightSidingSlot ?? 1);
      const alongAbs = (localS / depZoneArc) * th.outerSpan;
      const sampled = useFreightDep
        ? sampleStationFreightAcrossAtAlong(fromLayout, freightSlot, th.end, alongAbs, th.throatAcross)
        : sampleStationTrackAcrossAtAlong(
            fromLayout,
            depTrack,
            th.end,
            alongAbs,
            th.throatAcross
          );
      const wp = emplasemenLocalToWorld(fromLayout, th.endSign * alongAbs, sampled.across);
      const dAlong = th.endSign;
      const dAcross = sampled.dAcrossDAlongAbs;
      const tx = dAlong * fromLayout.cosA - dAcross * fromLayout.sinA;
      const ty = dAlong * fromLayout.sinA + dAcross * fromLayout.cosA;
      return {
        x: wp.x,
        y: wp.y,
        angle: Math.atan2(ty, tx),
        lateralShift: sampled.across,
      };
    }

    // B. Approaching throat transition — exact 1:1 physical arc length from outer throat (`outerSpan`) to station center (0)!
    const distToEnd = segItem.poly.totalLen - localS;
    const toFreightLanes = toLayout
      ? toLayout.lanes.filter((l) => l.role === 'freight_siding')
      : [];
    const useFreightApp =
      Boolean(toLayout) &&
      isFreightTrain &&
      isScheduledStopAt(segItem.toStId) &&
      toFreightLanes.length > 0;
    const appTrimArc = segItem.reversed ? segItem.poly.trimStartArc : segItem.poly.trimEndArc;
    const appZoneArc =
      appTrimArc > 0.08
        ? appTrimArc
        : toLayout
          ? Math.min(toLayout.outerThroatHalfLen, segItem.poly.totalLen * 0.48)
          : 0;
    if (toLayout && appZoneArc > 0.08 && distToEnd < appZoneArc) {
      const th = computeRouteThroat(segItem, toLayout, false);
      const appTrack = resolveRouteNodeTrack(
        segIdx + 1,
        segItem.toStId,
        toLayout,
        th.throatAcross,
        segItem,
        nextSegItem
      );
      const freightSlot = Math.max(1, train.assignedFreightSidingSlot ?? 1);
      const alongAbs = (distToEnd / appZoneArc) * th.outerSpan;
      const sampled = useFreightApp
        ? sampleStationFreightAcrossAtAlong(toLayout, freightSlot, th.end, alongAbs, th.throatAcross)
        : sampleStationTrackAcrossAtAlong(
            toLayout,
            appTrack,
            th.end,
            alongAbs,
            th.throatAcross
          );
      const wp = emplasemenLocalToWorld(toLayout, th.endSign * alongAbs, sampled.across);
      const dAlong = -th.endSign;
      const dAcross = -sampled.dAcrossDAlongAbs;
      const tx = dAlong * toLayout.cosA - dAcross * toLayout.sinA;
      const ty = dAlong * toLayout.sinA + dAcross * toLayout.cosA;
      return {
        x: wp.x,
        y: wp.y,
        angle: Math.atan2(ty, tx),
        lateralShift: sampled.across,
      };
    }

    const turnoutYaw = Math.atan(Math.max(-0.55, Math.min(0.55, dLateralDS)));
    return {
      x: basePt.x + basePt.nx * lateralShift,
      y: basePt.y + basePt.ny * lateralShift,
      angle: basePt.angle + turnoutYaw,
      lateralShift,
    };
  };

  const minHeadArc = Math.min(extendedRunMaxArc, extendedRunMinArc + effectiveConsistLen);
  const clampedHeadArc = Math.max(minHeadArc, Math.min(extendedRunMaxArc, rawHeadArc));
  const sampleDist = Math.max(
    extendedRunMinArc,
    Math.min(extendedRunMaxArc, clampedHeadArc - offsetBehindWorld * fitScale)
  );
  const mid = sampleRailPointAtArc(sampleDist);

  // True 2-bogie chord placement: keeps front & rear wheels of every carriage locked onto curved steel rails!
  if (unitLenWorld > 0.01) {
    const halfBogieSpan = Math.min(
      unitLenWorld * fitScale * 0.36,
      Math.max(0.02, (extendedRunMaxArc - extendedRunMinArc) * 0.25)
    );
    const front = sampleRailPointAtArc(Math.min(extendedRunMaxArc, sampleDist + halfBogieSpan));
    const rear = sampleRailPointAtArc(Math.max(extendedRunMinArc, sampleDist - halfBogieSpan));
    const dx = front.x - rear.x;
    const dy = front.y - rear.y;
    if (Math.hypot(dx, dy) > 1e-5) {
      return {
        x: (front.x + rear.x) * 0.5,
        y: (front.y + rear.y) * 0.5,
        angle: Math.atan2(dy, dx),
        fitScale,
        lateralShift: mid.lateralShift,
      };
    }
  }

  return {
    x: mid.x,
    y: mid.y,
    angle: mid.angle,
    fitScale,
    lateralShift: mid.lateralShift,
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
