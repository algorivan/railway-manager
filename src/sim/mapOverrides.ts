import bundledOverridesRaw from './mapOverrides.json';
import type {
  CustomBlockSignalSpec,
  CustomSpeedZoneSpec,
  GameState,
  SegmentAccessPolicy,
  ServiceType,
  Station,
  StationAccessPolicy,
  StationTrackRoutingRule,
  TrackSegment,
  TrainServiceCategory,
} from './types';

export const ALL_TRAIN_SERVICE_CATEGORIES: readonly TrainServiceCategory[] = [
  'intercity',
  'commuter',
  'freight',
] as const;

export interface CustomEmplasemenTrackSpec {
  trackNo?: number;
  label: string;
  role:
    | 'mainline'
    | 'passing_loop'
    | 'dead_end'
    | 'depot_siding'
    | 'balai_yasa_siding'
    | 'freight_siding';
  slotIndex: number;
  connectsAt: 'both' | 'left' | 'right';
  parentSlotIndex?: number;
  lengthFactor?: number;
  throatLeftSlotIndex?: number;
  throatRightSlotIndex?: number;
  splayFromInnerThroat?: boolean;
  /** Optional allowed train service categories on this individual emplasemen track */
  allowedServices?: TrainServiceCategory[];
}

export interface CustomEmplasemenPlatformSpec {
  id: string;
  kind: 'island' | 'side';
  slotCenter: number;
  widthFactor: number;
  /** Relative platform length multiplier (0.35..1.25, default 0.90) */
  lengthFactor?: number;
  /** Longitudinal offset ratio along platformHalfLen (-0.50..+0.50, default 0) */
  alongOffset?: number;
  servesTracks: number[];
}

export interface CustomEmplasemenWeselSpec {
  id: string;
  end: 'left' | 'right';
  kind:
    | 'turnout'
    | 'scissor_upper'
    | 'scissor_lower'
    | 'depot_lead'
    | 'balai_yasa_lead'
    | 'freight_lead';
  fromSlot: number;
  toSlot: number;
  targetTrackNo?: number;
  targetLabel?: string;
}

export interface CustomEmplasemenSignalSpec {
  id: string;
  label: string;
  kind: 'starter' | 'home' | 'shunt';
  end: 'left' | 'right';
  trackNo?: number;
  alongRatio: number;
  acrossSlot: number;
  facingSign: 1 | -1;
}

export interface CustomIntegratedDepotSpec {
  label: string;
  connectEnd: 'left' | 'right';
  sidingLabels: string[];
  side: 'top' | 'bottom';
  hasShed: boolean;
}

export interface CustomStationEmplasemenOverride {
  /** Explicit corridor axis orientation in degrees (-90..+90) */
  angleDegOverride?: number;
  /** Per-incident-segment lateral throat anchor offset in world px */
  throatAcrossBySegId?: Record<string, number>;
  isTerminus?: boolean;
  terminusDeadEnd?: 'left' | 'right';
  /** Explicitly override integrated Depo config (null = disable Depo visual) */
  integratedDepot?: CustomIntegratedDepotSpec | null;
  tracks?: CustomEmplasemenTrackSpec[];
  platforms?: CustomEmplasemenPlatformSpec[];
  wesels?: CustomEmplasemenWeselSpec[];
  signals?: CustomEmplasemenSignalSpec[];
  trackRoutingRules?: StationTrackRoutingRule[];
}

export interface StationMapOverride {
  lat?: number;
  lng?: number;
  name?: string;
  code?: string;
  stationClass?: Station['stationClass'];
  platformCount?: number;
  platformLengthM?: number;
  hasDepot?: boolean;
  dailyDemand?: number;
  krlOnly?: boolean;
  isJunctionNode?: boolean;
  stationPolicy?: StationAccessPolicy | null;
}

export interface SegmentMapOverride {
  waypoints?: Array<[number, number]>;
  curveTension?: number;
  preserveWaypoints?: boolean;
  distanceKm?: number;
  maxSpeedKmh?: number;
  curveSpeedLimitKmh?: number | null;
  isDoubleTrack?: boolean;
  isDoubleDoubleTrack?: boolean;
  isElectrified?: boolean;
  grade?: 'flat' | 'mountain';
  unlocked?: boolean;
  accessPolicy?: SegmentAccessPolicy | null;
  customBlockSignals?: CustomBlockSignalSpec[];
  customSpeedZones?: CustomSpeedZoneSpec[];
}

export interface MapOverrideBundle {
  version: 1;
  updatedAt?: string;
  stations: Record<string, StationMapOverride>;
  newStations: Record<string, Station>;
  deletedStationIds: string[];
  segments: Record<string, SegmentMapOverride>;
  newSegments: Record<string, TrackSegment>;
  deletedSegmentIds: string[];
  stationLayouts: Record<string, CustomStationEmplasemenOverride>;
}

export const MAP_OVERRIDES_STORAGE_KEY = 'sepur_map_overrides_draft_v1';

export function createEmptyMapOverrideBundle(): MapOverrideBundle {
  return {
    version: 1,
    stations: {},
    newStations: {},
    deletedStationIds: [],
    segments: {},
    newSegments: {},
    deletedSegmentIds: [],
    stationLayouts: {},
  };
}

export function normalizeMapOverrideBundle(raw: unknown): MapOverrideBundle {
  const empty = createEmptyMapOverrideBundle();
  if (!raw || typeof raw !== 'object') return empty;
  const obj = raw as Partial<MapOverrideBundle>;
  return {
    version: 1,
    ...(typeof obj.updatedAt === 'string' ? { updatedAt: obj.updatedAt } : {}),
    stations: obj.stations && typeof obj.stations === 'object' ? { ...obj.stations } : {},
    newStations:
      obj.newStations && typeof obj.newStations === 'object' ? { ...obj.newStations } : {},
    deletedStationIds: Array.isArray(obj.deletedStationIds)
      ? Array.from(new Set(obj.deletedStationIds.filter((x): x is string => typeof x === 'string')))
      : [],
    segments: obj.segments && typeof obj.segments === 'object' ? { ...obj.segments } : {},
    newSegments:
      obj.newSegments && typeof obj.newSegments === 'object' ? { ...obj.newSegments } : {},
    deletedSegmentIds: Array.isArray(obj.deletedSegmentIds)
      ? Array.from(new Set(obj.deletedSegmentIds.filter((x): x is string => typeof x === 'string')))
      : [],
    stationLayouts:
      obj.stationLayouts && typeof obj.stationLayouts === 'object' ? { ...obj.stationLayouts } : {},
  };
}

export function cloneMapOverrideBundle(bundle: MapOverrideBundle): MapOverrideBundle {
  return JSON.parse(JSON.stringify(bundle)) as MapOverrideBundle;
}

export function getBundledMapOverrides(): MapOverrideBundle {
  return normalizeMapOverrideBundle(bundledOverridesRaw);
}

function loadDraftOverrides(): MapOverrideBundle | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(MAP_OVERRIDES_STORAGE_KEY);
    if (!raw) return null;
    return normalizeMapOverrideBundle(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function mergeMapOverrideBundles(
  base: MapOverrideBundle,
  overlay: MapOverrideBundle | null | undefined
): MapOverrideBundle {
  if (!overlay) return cloneMapOverrideBundle(base);
  return {
    version: 1,
    updatedAt: overlay.updatedAt ?? base.updatedAt,
    stations: { ...base.stations, ...overlay.stations },
    newStations: { ...base.newStations, ...overlay.newStations },
    deletedStationIds: Array.from(new Set([...base.deletedStationIds, ...overlay.deletedStationIds])),
    segments: { ...base.segments, ...overlay.segments },
    newSegments: { ...base.newSegments, ...overlay.newSegments },
    deletedSegmentIds: Array.from(new Set([...base.deletedSegmentIds, ...overlay.deletedSegmentIds])),
    stationLayouts: { ...base.stationLayouts, ...overlay.stationLayouts },
  };
}

let activeMapOverrides: MapOverrideBundle = mergeMapOverrideBundles(
  getBundledMapOverrides(),
  loadDraftOverrides()
);
let activeMapOverridesRev = 1;

export function getActiveMapOverrides(): MapOverrideBundle {
  return activeMapOverrides;
}

export function getActiveMapOverridesRev(): number {
  return activeMapOverridesRev;
}

export function setActiveMapOverrides(
  next: MapOverrideBundle,
  persistDraft = true
): MapOverrideBundle {
  activeMapOverrides = cloneMapOverrideBundle(normalizeMapOverrideBundle(next));
  activeMapOverrides.updatedAt = new Date().toISOString();
  activeMapOverridesRev += 1;
  if (persistDraft) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(MAP_OVERRIDES_STORAGE_KEY, JSON.stringify(activeMapOverrides));
      }
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }
  return activeMapOverrides;
}

export function clearLocalDraftOverrides(): MapOverrideBundle {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(MAP_OVERRIDES_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  activeMapOverrides = getBundledMapOverrides();
  activeMapOverridesRev += 1;
  return activeMapOverrides;
}

/** Converts simulation `ServiceType` to normalized 3-layer policy category. */
export function toTrainServiceCategory(
  serviceType?: ServiceType | TrainServiceCategory | null
): TrainServiceCategory {
  if (serviceType === 'commuter') return 'commuter';
  if (serviceType === 'freight') return 'freight';
  return 'intercity';
}

/** Layer 1 Policy Evaluator: whether a service category may traverse `seg` starting at `fromStId`. */
export function canServiceTraverseSegment(
  seg: Pick<TrackSegment, 'fromId' | 'toId' | 'accessPolicy' | 'isElectrified'>,
  serviceCategory: TrainServiceCategory,
  fromStId?: string
): boolean {
  const policy = seg.accessPolicy;
  if (policy) {
    if (
      Array.isArray(policy.allowedServices) &&
      policy.allowedServices.length > 0 &&
      !policy.allowedServices.includes(serviceCategory)
    ) {
      return false;
    }
    if (fromStId && policy.allowedDirection && policy.allowedDirection !== 'both') {
      if (policy.allowedDirection === 'AB' && fromStId !== seg.fromId) return false;
      if (policy.allowedDirection === 'BA' && fromStId !== seg.toId) return false;
    }
  }
  return true;
}

/** Layer 2a Policy Evaluator: whether a service category may pass through `station` (even without stopping). */
export function canServicePassStation(
  station: Pick<Station, 'stationPolicy'>,
  serviceCategory: TrainServiceCategory
): boolean {
  const policy = station.stationPolicy;
  if (!policy || !Array.isArray(policy.allowedPassThrough) || policy.allowedPassThrough.length === 0) {
    return true;
  }
  return policy.allowedPassThrough.includes(serviceCategory);
}

/** Layer 2b Policy Evaluator: whether a service category may STOP (board/unload) at `station`. */
export function canServiceStopAtStation(
  station: Pick<Station, 'isJunctionNode' | 'krlOnly' | 'stationPolicy'>,
  serviceCategory: TrainServiceCategory
): boolean {
  if (station.isJunctionNode) return false;
  const policy = station.stationPolicy;
  if (policy && Array.isArray(policy.allowedStopping)) {
    return policy.allowedStopping.includes(serviceCategory);
  }
  if (station.krlOnly && serviceCategory !== 'commuter') return false;
  return true;
}

/** Layer 3 Policy Evaluator: resolves custom emplasemen track routing rules + per-track `allowedServices` for a station. */
export function evaluateStationTrackRoutingPolicy(params: {
  stationId: string;
  serviceCategory: TrainServiceCategory;
  corridorSegId?: string;
  nextStationId?: string;
  travelAxisSign: 1 | -1;
  isStopping: boolean;
  totalPlatforms: number;
  overrides?: MapOverrideBundle;
}): { preferredOrder: number[]; forbiddenTracks?: ReadonlySet<number> } | null {
  const bundle = params.overrides ?? activeMapOverrides;
  const layoutOv = bundle.stationLayouts[params.stationId];
  if (!layoutOv) return null;

  const forbidden = new Set<number>();
  // Apply per-track allowedServices restrictions if configured
  if (Array.isArray(layoutOv.tracks)) {
    for (const trk of layoutOv.tracks) {
      if (
        typeof trk.trackNo === 'number' &&
        Array.isArray(trk.allowedServices) &&
        trk.allowedServices.length > 0 &&
        !trk.allowedServices.includes(params.serviceCategory)
      ) {
        forbidden.add(trk.trackNo);
      }
    }
  }

  const rules = layoutOv.trackRoutingRules ?? [];
  let bestRule: StationTrackRoutingRule | null = null;
  let bestScore = -1;

  for (const rule of rules) {
    if (rule.serviceType !== 'all' && rule.serviceType !== params.serviceCategory) continue;
    if (rule.segmentId && rule.segmentId !== params.corridorSegId) continue;
    if (rule.nextStationId && rule.nextStationId !== params.nextStationId) continue;
    if (rule.direction && rule.direction !== 'any') {
      const wantSign = rule.direction === 'forward' ? 1 : -1;
      if (wantSign !== params.travelAxisSign) continue;
    }
    if (rule.stopMode && rule.stopMode !== 'any') {
      if (rule.stopMode === 'stopping' && !params.isStopping) continue;
      if (rule.stopMode === 'pass_through' && params.isStopping) continue;
    }

    let score = 0;
    if (rule.serviceType !== 'all') score += 4;
    if (rule.segmentId) score += 8;
    if (rule.nextStationId) score += 6;
    if (rule.direction && rule.direction !== 'any') score += 2;
    if (rule.stopMode && rule.stopMode !== 'any') score += 2;

    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
    }
  }

  if (!bestRule && forbidden.size === 0) return null;

  if (bestRule?.forbiddenTracks) {
    for (const t of bestRule.forbiddenTracks) forbidden.add(t);
  }

  const allTracks = Array.from({ length: Math.max(1, params.totalPlatforms) }, (_, i) => i + 1);
  const preferredBase = bestRule?.preferredTracks?.length
    ? bestRule.preferredTracks.filter((t) => t >= 1 && !forbidden.has(t))
    : [];
  const remainder = allTracks.filter((t) => !forbidden.has(t) && !preferredBase.includes(t));
  const preferredOrder = [...preferredBase, ...remainder];
  if (preferredOrder.length === 0) {
    // Safeguard against total deadlock: fall back to all tracks if every track was forbidden
    return { preferredOrder: allTracks, forbiddenTracks: undefined };
  }

  return {
    preferredOrder,
    forbiddenTracks: forbidden.size > 0 ? forbidden : undefined,
  };
}

/** Exact Haversine great-circle distance in km between two GPS points. */
export function computeHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat * 0.5) * Math.sin(dLat * 0.5) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng * 0.5) * Math.sin(dLng * 0.5);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

/** Computes total rail corridor length (km) from `from` through `waypoints` to `to` (with realistic 1.06 rail winding factor). */
export function computeHaversinePolylineKm(
  from: Pick<Station, 'lat' | 'lng'>,
  waypoints: ReadonlyArray<[number, number]>,
  to: Pick<Station, 'lat' | 'lng'>
): number {
  const pts: Array<[number, number]> = [[from.lat, from.lng], ...waypoints, [to.lat, to.lng]];
  let km = 0;
  for (let i = 1; i < pts.length; i++) {
    km += computeHaversineKm(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
  }
  return Math.max(0.5, Number((km * 1.06).toFixed(1)));
}

/** Applies a `MapOverrideBundle` non-destructively onto a `GameState` (stations + segments). */
export function applyMapOverridesToGameState<
  T extends Pick<GameState, 'stations' | 'segments'>,
>(state: T, overrides: MapOverrideBundle = activeMapOverrides): T {
  const hasAny =
    Object.keys(overrides.stations).length > 0 ||
    Object.keys(overrides.newStations).length > 0 ||
    overrides.deletedStationIds.length > 0 ||
    Object.keys(overrides.segments).length > 0 ||
    Object.keys(overrides.newSegments).length > 0 ||
    overrides.deletedSegmentIds.length > 0;
  if (!hasAny) return state;

  const stations: Record<string, Station> = { ...state.stations };
  for (const [stId, st] of Object.entries(overrides.newStations)) {
    stations[stId] = { ...st };
  }
  for (const [stId, patch] of Object.entries(overrides.stations)) {
    const existing = stations[stId];
    if (!existing) continue;
    const next: Station = { ...existing };
    if (patch.lat !== undefined) next.lat = patch.lat;
    if (patch.lng !== undefined) next.lng = patch.lng;
    if (patch.name !== undefined) next.name = patch.name;
    if (patch.code !== undefined) next.code = patch.code;
    if (patch.stationClass !== undefined) next.stationClass = patch.stationClass;
    if (patch.platformCount !== undefined) next.platformCount = patch.platformCount;
    if (patch.platformLengthM !== undefined) next.platformLengthM = patch.platformLengthM;
    if (patch.hasDepot !== undefined) next.hasDepot = patch.hasDepot;
    if (patch.dailyDemand !== undefined) next.dailyDemand = patch.dailyDemand;
    if (patch.krlOnly !== undefined) next.krlOnly = patch.krlOnly;
    if (patch.isJunctionNode !== undefined) next.isJunctionNode = patch.isJunctionNode;
    if (patch.stationPolicy === null) delete next.stationPolicy;
    else if (patch.stationPolicy !== undefined) next.stationPolicy = patch.stationPolicy;
    stations[stId] = next;
  }
  for (const delStId of overrides.deletedStationIds) {
    delete stations[delStId];
  }

  const segments: Record<string, TrackSegment> = { ...state.segments };
  for (const [segId, seg] of Object.entries(overrides.newSegments)) {
    if (stations[seg.fromId] && stations[seg.toId]) {
      segments[segId] = {
        ...seg,
        waypoints: seg.waypoints.map(([la, ln]) => [la, ln] as [number, number]),
      };
    }
  }
  for (const [segId, patch] of Object.entries(overrides.segments)) {
    const existing = segments[segId];
    if (!existing) continue;
    const next: TrackSegment = { ...existing };
    if (patch.waypoints !== undefined) {
      next.waypoints = patch.waypoints.map(([la, ln]) => [la, ln] as [number, number]);
    }
    if (patch.curveTension !== undefined) next.curveTension = patch.curveTension;
    if (patch.preserveWaypoints !== undefined) next.preserveWaypoints = patch.preserveWaypoints;
    if (patch.distanceKm !== undefined) next.distanceKm = patch.distanceKm;
    if (patch.maxSpeedKmh !== undefined) next.maxSpeedKmh = patch.maxSpeedKmh;
    if (patch.curveSpeedLimitKmh === null) delete next.curveSpeedLimitKmh;
    else if (patch.curveSpeedLimitKmh !== undefined) {
      next.curveSpeedLimitKmh = patch.curveSpeedLimitKmh;
    }
    if (patch.isDoubleTrack !== undefined) next.isDoubleTrack = patch.isDoubleTrack;
    if (patch.isDoubleDoubleTrack !== undefined) {
      next.isDoubleDoubleTrack = patch.isDoubleDoubleTrack;
    }
    if (patch.isElectrified !== undefined) next.isElectrified = patch.isElectrified;
    if (patch.grade !== undefined) next.grade = patch.grade;
    if (patch.unlocked !== undefined) next.unlocked = patch.unlocked;
    if (patch.accessPolicy === null) delete next.accessPolicy;
    else if (patch.accessPolicy !== undefined) next.accessPolicy = patch.accessPolicy;
    if (patch.customBlockSignals !== undefined) {
      next.customBlockSignals = patch.customBlockSignals
        .map((s) => ({ ...s }))
        .sort((a, b) => a.progress01 - b.progress01);
    }
    if (patch.customSpeedZones !== undefined) {
      next.customSpeedZones = patch.customSpeedZones.map((z) => ({ ...z }));
    }
    segments[segId] = next;
  }
  for (const delSegId of overrides.deletedSegmentIds) {
    delete segments[delSegId];
  }

  return {
    ...state,
    stations,
    segments,
  };
}

/** Builds a new custom TrackSegment between two stations/junctions. */
export function buildCustomTrackSegment(params: {
  id?: string;
  fromSt: Station;
  toSt: Station;
  waypoints: Array<[number, number]>;
  isDoubleTrack?: boolean;
  isDoubleDoubleTrack?: boolean;
  isElectrified?: boolean;
  maxSpeedKmh?: number;
  grade?: 'flat' | 'mountain';
  curveTension?: number;
  accessPolicy?: SegmentAccessPolicy;
}): TrackSegment {
  const id =
    params.id ??
    `SEG_CUSTOM_${params.fromSt.id}_${params.toSt.id}_${Math.floor(Date.now() % 100_000)}`;
  const isDdt = Boolean(params.isDoubleDoubleTrack);
  const isDouble = isDdt ? true : params.isDoubleTrack ?? true;
  const distanceKm = computeHaversinePolylineKm(params.fromSt, params.waypoints, params.toSt);
  return {
    id,
    fromId: params.fromSt.id,
    toId: params.toSt.id,
    name: `${params.fromSt.name} – ${params.toSt.name}`,
    distanceKm,
    maxSpeedKmh: params.maxSpeedKmh ?? 100,
    isDoubleTrack: isDouble,
    ...(isDdt ? { isDoubleDoubleTrack: true } : {}),
    isElectrified: params.isElectrified ?? false,
    isInactive: false,
    unlocked: true,
    unlockCost: 0,
    doubleTrackCost: 0,
    electrificationCost: 0,
    grade: params.grade ?? 'flat',
    waypoints: params.waypoints.map(([la, ln]) => [la, ln] as [number, number]),
    curveTension: params.curveTension ?? 0.5,
    preserveWaypoints: true,
    ...(params.accessPolicy ? { accessPolicy: params.accessPolicy } : {}),
  };
}

/**
 * Splits an existing segment `segId` at fractional position `progress01` (0.05..0.95)
 * by inserting either a pure Wesel Percabangan (`junction`) or a full custom `station`,
 * partitioning waypoints, custom block signals, and speed zones proportionally,
 * AND rewriting all active `routes` & `trainsets` cleanly so zero trains break!
 */
export function splitSegmentWithNode(params: {
  state: GameState;
  bundle: MapOverrideBundle;
  segId: string;
  progress01: number;
  geo: { lat: number; lng: number };
  nodeKind: 'junction' | 'station';
  stationOptions?: {
    id?: string;
    code?: string;
    name?: string;
    stationClass?: Station['stationClass'];
    hasDepot?: boolean;
    platformCount?: number;
    krlOnly?: boolean;
  };
}): {
  nextState: GameState;
  nextBundle: MapOverrideBundle;
  newNode: Station;
  segA: TrackSegment;
  segB: TrackSegment;
} | null {
  const { state, bundle, segId, geo, nodeKind, stationOptions } = params;
  const orig = state.segments[segId];
  if (!orig) return null;
  const fromSt = state.stations[orig.fromId];
  const toSt = state.stations[orig.toId];
  if (!fromSt || !toSt) return null;

  const t = Math.max(0.06, Math.min(0.94, params.progress01));
  const suffix = Math.floor(100 + ((Date.now() + Object.keys(state.stations).length * 37) % 899));
  const isJunction = nodeKind === 'junction';

  let nodeId =
    stationOptions?.id?.trim().toUpperCase() ||
    (isJunction ? `JNC_${fromSt.code}_${toSt.code}_${suffix}` : `ST_${suffix}`);
  while (state.stations[nodeId]) {
    nodeId = `${nodeId}_2`;
  }
  const code =
    stationOptions?.code?.trim().toUpperCase() ||
    (isJunction ? `W${suffix}` : nodeId.slice(0, 4).toUpperCase());
  const stClass = stationOptions?.stationClass ?? (isJunction ? 'kecil' : 'menengah');

  const newNode: Station = {
    id: nodeId,
    code,
    name:
      stationOptions?.name?.trim() ||
      (isJunction ? `Wesel ${fromSt.code}–${toSt.code}` : `Stasiun Baru ${code}`),
    daop: fromSt.daop || 'Jakarta I',
    stationClass: stClass,
    lat: Number(geo.lat.toFixed(5)),
    lng: Number(geo.lng.toFixed(5)),
    isMajorHub: stClass === 'besar',
    hasDepot: Boolean(stationOptions?.hasDepot && !isJunction),
    platformLengthM: stClass === 'besar' ? 360 : stClass === 'menengah' ? 280 : 220,
    platformCount: isJunction ? 2 : (stationOptions?.platformCount ?? (stClass === 'besar' ? 6 : stClass === 'menengah' ? 3 : 2)),
    maxPlatformCount: isJunction ? 2 : stClass === 'besar' ? 12 : stClass === 'menengah' ? 6 : 3,
    dailyDemand: isJunction ? 0 : stClass === 'besar' ? 18000 : stClass === 'menengah' ? 6500 : 2200,
    terrain: fromSt.terrain || 'urban',
    unlocked: orig.unlocked || fromSt.unlocked || toSt.unlocked,
    ...(stationOptions?.krlOnly ? { krlOnly: true } : {}),
    ...(isJunction
      ? {
          isJunctionNode: true,
          stationPolicy: {
            allowedPassThrough: ['intercity', 'commuter', 'freight'],
            allowedStopping: [],
          },
        }
      : {}),
  };

  // Partition original waypoints proportionally around `t` using cumulative geographic arc length
  const fullPts: Array<[number, number]> = [[fromSt.lat, fromSt.lng], ...orig.waypoints, [toSt.lat, toSt.lng]];
  const cum: number[] = [0];
  let totalGeo = 0;
  for (let i = 1; i < fullPts.length; i++) {
    totalGeo += computeHaversineKm(fullPts[i - 1][0], fullPts[i - 1][1], fullPts[i][0], fullPts[i][1]);
    cum.push(totalGeo);
  }
  const wpA: Array<[number, number]> = [];
  const wpB: Array<[number, number]> = [];
  if (totalGeo > 1e-4) {
    for (let i = 1; i < fullPts.length - 1; i++) {
      const frac = cum[i] / totalGeo;
      if (frac < t - 0.03) wpA.push([fullPts[i][0], fullPts[i][1]]);
      else if (frac > t + 0.03) wpB.push([fullPts[i][0], fullPts[i][1]]);
    }
  }

  // Partition custom block signals & speed zones proportionally onto segA and segB
  const sigA: CustomBlockSignalSpec[] = [];
  const sigB: CustomBlockSignalSpec[] = [];
  for (const s of orig.customBlockSignals ?? []) {
    if (s.progress01 < t - 0.03) {
      sigA.push({ ...s, progress01: Math.max(0.08, Math.min(0.92, s.progress01 / t)) });
    } else if (s.progress01 > t + 0.03) {
      sigB.push({
        ...s,
        progress01: Math.max(0.08, Math.min(0.92, (s.progress01 - t) / Math.max(0.05, 1 - t))),
      });
    }
  }

  const zonesA: CustomSpeedZoneSpec[] = [];
  const zonesB: CustomSpeedZoneSpec[] = [];
  for (const z of orig.customSpeedZones ?? []) {
    if (z.startFrac < t) {
      zonesA.push({
        ...z,
        id: `${z.id}_A`,
        startFrac: Math.max(0, Math.min(1, z.startFrac / t)),
        endFrac: Math.max(0, Math.min(1, Math.min(z.endFrac, t) / t)),
      });
    }
    if (z.endFrac > t) {
      zonesB.push({
        ...z,
        id: `${z.id}_B`,
        startFrac: Math.max(0, Math.min(1, (Math.max(z.startFrac, t) - t) / Math.max(0.05, 1 - t))),
        endFrac: Math.max(0, Math.min(1, (z.endFrac - t) / Math.max(0.05, 1 - t))),
      });
    }
  }

  const distA = Math.max(0.4, Number((orig.distanceKm * t).toFixed(1)));
  const distB = Math.max(0.4, Number((orig.distanceKm * (1 - t)).toFixed(1)));
  const segAId = `${orig.id}_A_${suffix}`;
  const segBId = `${orig.id}_B_${suffix}`;

  const segA: TrackSegment = {
    ...orig,
    id: segAId,
    fromId: orig.fromId,
    toId: nodeId,
    name: `${fromSt.name} – ${newNode.name}`,
    distanceKm: distA,
    waypoints: wpA,
    preserveWaypoints: true,
    ...(sigA.length > 0 ? { customBlockSignals: sigA } : { customBlockSignals: undefined }),
    ...(zonesA.length > 0 ? { customSpeedZones: zonesA } : { customSpeedZones: undefined }),
  };
  const segB: TrackSegment = {
    ...orig,
    id: segBId,
    fromId: nodeId,
    toId: orig.toId,
    name: `${newNode.name} – ${toSt.name}`,
    distanceKm: distB,
    waypoints: wpB,
    preserveWaypoints: true,
    ...(sigB.length > 0 ? { customBlockSignals: sigB } : { customBlockSignals: undefined }),
    ...(zonesB.length > 0 ? { customSpeedZones: zonesB } : { customSpeedZones: undefined }),
  };

  // Update bundle
  const nextBundle = cloneMapOverrideBundle(bundle);
  nextBundle.newStations[nodeId] = { ...newNode };
  nextBundle.newSegments[segAId] = { ...segA };
  nextBundle.newSegments[segBId] = { ...segB };
  if (nextBundle.newSegments[segId]) {
    delete nextBundle.newSegments[segId];
  } else if (!nextBundle.deletedSegmentIds.includes(segId)) {
    nextBundle.deletedSegmentIds.push(segId);
  }
  delete nextBundle.segments[segId];

  // Rewrite active routes & trainsets cleanly so no active train loses its segment!
  const nextRoutes: GameState['routes'] = { ...state.routes };
  const routeSplitIndexMap = new Map<string, Array<{ idx: number; forward: boolean }>>();

  for (const [rId, r] of Object.entries(state.routes)) {
    if (!r.segmentIds.includes(segId)) continue;
    const newSegIds: string[] = [];
    const newStIds: string[] = [r.stationIds[0]];
    const splits: Array<{ idx: number; forward: boolean }> = [];
    for (let i = 0; i < r.segmentIds.length; i++) {
      const sId = r.segmentIds[i];
      const stStart = r.stationIds[i];
      const stEnd = r.stationIds[i + 1];
      if (sId === segId) {
        const forward = stStart === orig.fromId;
        splits.push({ idx: i, forward });
        if (forward) {
          newSegIds.push(segAId, segBId);
        } else {
          newSegIds.push(segBId, segAId);
        }
        newStIds.push(nodeId, stEnd);
      } else {
        newSegIds.push(sId);
        newStIds.push(stEnd);
      }
    }
    routeSplitIndexMap.set(rId, splits);
    nextRoutes[rId] = {
      ...r,
      stationIds: newStIds,
      segmentIds: newSegIds,
    };
  }

  const nextTrainsets: GameState['trainsets'] = { ...state.trainsets };
  for (const [tId, tr] of Object.entries(state.trainsets)) {
    if (!tr.routeId) continue;
    const splits = routeSplitIndexMap.get(tr.routeId);
    if (!splits || splits.length === 0) continue;
    let nextSegIdx = tr.currentSegmentIndex;
    let nextProg = tr.segmentProgress;
    for (const sp of splits) {
      if (tr.currentSegmentIndex > sp.idx) {
        nextSegIdx += 1;
      } else if (tr.currentSegmentIndex === sp.idx) {
        const splitFracInTravel = sp.forward === (tr.direction === 1) ? t : 1 - t;
        if (tr.segmentProgress < splitFracInTravel) {
          nextProg = Math.min(0.99, tr.segmentProgress / Math.max(0.05, splitFracInTravel));
        } else {
          nextSegIdx += 1;
          nextProg = Math.max(
            0.01,
            (tr.segmentProgress - splitFracInTravel) / Math.max(0.05, 1 - splitFracInTravel)
          );
        }
      }
    }
    nextTrainsets[tId] = {
      ...tr,
      currentSegmentIndex: nextSegIdx,
      segmentProgress: nextProg,
    };
  }

  const nextStations = { ...state.stations, [nodeId]: newNode };
  const nextSegments = { ...state.segments, [segAId]: segA, [segBId]: segB };
  delete nextSegments[segId];

  return {
    nextState: {
      ...state,
      stations: nextStations,
      segments: nextSegments,
      routes: nextRoutes,
      trainsets: nextTrainsets,
    },
    nextBundle,
    newNode,
    segA,
    segB,
  };
}

/** Generates copy-pasteable TypeScript snippets for permanent manual patching if desired. */
export function exportMapOverridesAsTypeScriptSnippet(bundle: MapOverrideBundle): string {
  const lines: string[] = [
    '// === Sepur Simulator Track Editor — Permanent Map Override Export ===',
    `// Generated: ${new Date().toISOString()}`,
    '',
  ];

  const stEntries = Object.entries(bundle.stations);
  if (stEntries.length > 0) {
    lines.push('// 1. Station Coordinate / Property Updates (src/sim/javaData.ts):');
    for (const [id, patch] of stEntries) {
      lines.push(`// Station '${id}': ${JSON.stringify(patch)}`);
    }
    lines.push('');
  }

  const newStEntries = Object.values(bundle.newStations);
  if (newStEntries.length > 0) {
    lines.push('// 2. New Stations / Junctions (INITIAL_STATIONS in src/sim/javaData.ts):');
    lines.push(JSON.stringify(newStEntries, null, 2));
    lines.push('');
  }

  const segEntries = Object.entries(bundle.segments);
  if (segEntries.length > 0) {
    lines.push('// 3. Segment Updates (INITIAL_SEGMENTS in src/sim/javaData.ts):');
    for (const [id, patch] of segEntries) {
      lines.push(`// Segment '${id}': ${JSON.stringify(patch)}`);
    }
    lines.push('');
  }

  const newSegEntries = Object.values(bundle.newSegments);
  if (newSegEntries.length > 0) {
    lines.push('// 4. New Custom Segments (INITIAL_SEGMENTS in src/sim/javaData.ts):');
    lines.push(JSON.stringify(newSegEntries, null, 2));
    lines.push('');
  }

  const layoutEntries = Object.entries(bundle.stationLayouts);
  if (layoutEntries.length > 0) {
    lines.push('// 5. Custom Emplasemen & Routing Policy Overrides (src/game/stationLayoutConfig.ts):');
    lines.push(JSON.stringify(bundle.stationLayouts, null, 2));
    lines.push('');
  }

  return lines.join('\n');
}
