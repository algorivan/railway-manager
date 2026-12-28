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
    | 'freight_siding'
    | 'stabling_siding';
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
  /** Optional longitudinal start coordinate normalized against outerThroatHalfLen (-1.05..+1.05) */
  fromAlongRatio?: number;
  /** Optional longitudinal end coordinate normalized against outerThroatHalfLen (-1.05..+1.05) */
  toAlongRatio?: number;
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
  connectEnd: 'left' | 'right' | 'both';
  sidingLabels: string[];
  side: 'top' | 'bottom';
  hasShed: boolean;
}

export interface CustomUpperDeckOverride {
  label?: string;
  segmentIds?: string[];
  angleDegOverride?: number;
  /** Set false on Manggarai to remove/hide the descending WESEL GMR->LT.1 ramp */
  gambirGroundRamp?: boolean;
  tracks?: CustomEmplasemenTrackSpec[];
  platforms?: CustomEmplasemenPlatformSpec[];
  wesels?: CustomEmplasemenWeselSpec[];
  signals?: CustomEmplasemenSignalSpec[];
}

export interface CustomStationEmplasemenOverride {
  /** Explicit corridor axis orientation in degrees (-90..+90) */
  angleDegOverride?: number;
  /** Per-incident-segment lateral throat anchor offset in world px */
  throatAcrossBySegId?: Record<string, number>;
  isTerminus?: boolean;
  terminusDeadEnd?: 'left' | 'right';
  /** Mainline mode for standalone depots ('auto' matches connecting lead segment, or force 'single' / 'double') */
  depotMainlineMode?: 'auto' | 'single' | 'double';
  /** Explicitly override integrated Depo config (null = disable Depo visual) */
  integratedDepot?: CustomIntegratedDepotSpec | null;
  tracks?: CustomEmplasemenTrackSpec[];
  platforms?: CustomEmplasemenPlatformSpec[];
  wesels?: CustomEmplasemenWeselSpec[];
  signals?: CustomEmplasemenSignalSpec[];
  /** Optional multi-level elevated deck overrides (e.g. Manggarai Lt. 2 Layang J7-J10, Kampung Bandan Lt. 2) */
  upperDeck?: CustomUpperDeckOverride;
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
  isDepotOnly?: boolean;
  depotType?: 'intercity' | 'krl' | 'mixed';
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
export const MAP_OVERRIDES_BACKUP_STORAGE_KEY = 'sepur_map_overrides_backup_v1';

export function hasAnyMapOverrides(bundle: MapOverrideBundle | null | undefined): boolean {
  if (!bundle) return false;
  return (
    Object.keys(bundle.stations ?? {}).length > 0 ||
    Object.keys(bundle.newStations ?? {}).length > 0 ||
    (bundle.deletedStationIds?.length ?? 0) > 0 ||
    Object.keys(bundle.segments ?? {}).length > 0 ||
    Object.keys(bundle.newSegments ?? {}).length > 0 ||
    (bundle.deletedSegmentIds?.length ?? 0) > 0 ||
    Object.keys(bundle.stationLayouts ?? {}).length > 0
  );
}

/** Saves a durable localStorage backup snapshot (used automatically before Reset / Import / Slot Switch). */
export function saveMapOverridesBackup(bundle: MapOverrideBundle): boolean {
  if (!hasAnyMapOverrides(bundle)) return false;
  const copy = cloneMapOverrideBundle(normalizeMapOverrideBundle(bundle));
  copy.updatedAt = copy.updatedAt ?? new Date().toISOString();
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MAP_OVERRIDES_BACKUP_STORAGE_KEY, JSON.stringify(copy));
      return true;
    }
  } catch {
    // Ignore quota errors in restricted environments
  }
  return false;
}

/** Loads the last non-empty Track Editor backup snapshot from localStorage, if available. */
export function loadMapOverridesBackup(): MapOverrideBundle | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(MAP_OVERRIDES_BACKUP_STORAGE_KEY);
    if (!raw) return null;
    const normalized = normalizeMapOverrideBundle(JSON.parse(raw));
    return hasAnyMapOverrides(normalized) ? normalized : null;
  } catch {
    return null;
  }
}

export function clearMapOverridesBackup(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(MAP_OVERRIDES_BACKUP_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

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

function sameContent(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

/** The bundle without the prices, wiring and section links that were added when it became the default. */
function withoutGameValues(bundle: MapOverrideBundle): MapOverrideBundle {
  return {
    ...bundle,
    updatedAt: undefined,
    newSegments: Object.fromEntries(
      Object.entries(bundle.newSegments).map(([id, seg]) => {
        const {
          replacesSegmentId: _replaces,
          isElectrified: _electrified,
          unlockCost: _unlockCost,
          doubleTrackCost: _doubleTrackCost,
          electrificationCost: _electrificationCost,
          ...drawn
        } = seg;
        return [id, drawn as TrackSegment];
      })
    ),
  };
}

/**
 * True when `bundle` is the shipped default map, whatever its timestamp. The Track Editor draft it was made
 * from counts too, so whoever drew it plays with the shipped prices and overhead wires.
 */
export function isDefaultMapBundle(bundle: MapOverrideBundle): boolean {
  const own = normalizeMapOverrideBundle(bundle);
  const shipped = getBundledMapOverrides();
  if (sameContent({ ...own, updatedAt: undefined }, { ...shipped, updatedAt: undefined })) return true;
  const isOlderDraft = !Object.values(own.newSegments).some((seg) => seg.replacesSegmentId);
  return isOlderDraft && sameContent(withoutGameValues(own), withoutGameValues(shipped));
}

/** Swaps a copy of the default map for the shipped one, and returns any other bundle normalized. */
export function resolveDefaultMapCopy(bundle: MapOverrideBundle): MapOverrideBundle {
  return isDefaultMapBundle(bundle) ? getBundledMapOverrides() : normalizeMapOverrideBundle(bundle);
}

const replacementCache = new WeakMap<
  Record<string, TrackSegment>,
  Map<string, string[]>
>();

/**
 * Translates built-in segment ids to the ids that carry them on the current map: unchanged when the
 * segment still exists, otherwise the split halves or the redrawn track.
 */
export function resolveMapSegmentIds(
  segments: Record<string, TrackSegment>,
  segmentIds: Iterable<string>
): string[] {
  let replacements = replacementCache.get(segments);
  if (!replacements) {
    replacements = new Map();
    for (const seg of Object.values(segments)) {
      if (!seg.replacesSegmentId) continue;
      const ids = replacements.get(seg.replacesSegmentId);
      if (ids) ids.push(seg.id);
      else replacements.set(seg.replacesSegmentId, [seg.id]);
    }
    replacementCache.set(segments, replacements);
  }
  const out: string[] = [];
  for (const id of segmentIds) {
    if (segments[id]) out.push(id);
    else out.push(...(replacements.get(id) ?? []));
  }
  return out;
}

/** Built-in id a map segment stands in for, or its own id */
export function getBuiltInSegmentId(segmentId: string): string {
  return activeMapOverrides.newSegments[segmentId]?.replacesSegmentId ?? segmentId;
}

/**
 * Track the map adds without a price of its own: depot leads, junction links, parallel tracks. It never
 * needs buying and opens together with the stations it connects.
 */
export function isConnectingTrack(
  seg: Pick<TrackSegment, 'unlockCost' | 'replacesSegmentId'>
): boolean {
  return seg.unlockCost === 0 && !seg.replacesSegmentId;
}

/** Opens every connecting track whose two ends are open, including the junction or depot node at its end. */
export function openConnectingTracks<T extends Pick<GameState, 'stations' | 'segments'>>(state: T): T {
  const stations = { ...state.stations };
  const segments = { ...state.segments };
  for (const seg of Object.values(segments)) {
    for (const [nodeId, otherId] of [
      [seg.fromId, seg.toId],
      [seg.toId, seg.fromId],
    ]) {
      const node = stations[nodeId];
      if (!node || node.unlocked) continue;
      const opens = node.isJunctionNode
        ? seg.unlocked
        : node.isDepotOnly && Boolean(stations[otherId]?.unlocked);
      if (opens) stations[nodeId] = { ...node, unlocked: true };
    }
  }
  for (const seg of Object.values(segments)) {
    if (seg.unlocked || !isConnectingTrack(seg)) continue;
    if (stations[seg.fromId]?.unlocked && stations[seg.toId]?.unlocked) {
      segments[seg.id] = { ...seg, unlocked: true };
    }
  }
  return { ...state, stations, segments };
}

function loadDraftOverrides(): MapOverrideBundle | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(MAP_OVERRIDES_STORAGE_KEY);
    if (!raw) return null;
    const draft = normalizeMapOverrideBundle(JSON.parse(raw));
    return isDefaultMapBundle(draft) ? null : draft;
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
  activeMapOverrides = cloneMapOverrideBundle(resolveDefaultMapCopy(next));
  activeMapOverrides.updatedAt = new Date().toISOString();
  activeMapOverridesRev += 1;
  if (persistDraft) {
    try {
      if (typeof localStorage === 'undefined') {
        // Nothing to persist
      } else if (isDefaultMapBundle(activeMapOverrides)) {
        // A stored copy of the default would hide later updates to the shipped map
        localStorage.removeItem(MAP_OVERRIDES_STORAGE_KEY);
      } else {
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
  station: Pick<Station, 'isJunctionNode' | 'isDepotOnly' | 'krlOnly' | 'stationPolicy'>,
  serviceCategory: TrainServiceCategory
): boolean {
  if (station.isJunctionNode || station.isDepotOnly) return false;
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
  incomingSegId?: string;
  outgoingSegId?: string;
  nextStationId?: string;
  nextRealStationId?: string;
  segments?: Record<string, TrackSegment>;
  travelAxisSign: 1 | -1;
  isStopping: boolean;
  totalPlatforms: number;
  overrides?: MapOverrideBundle;
}): {
  preferredOrder: number[];
  forbiddenTracks?: ReadonlySet<number>;
  isStrictUserPolicy: boolean;
  isCatchAllHint?: boolean;
  /** True when `preferredOrder` is the player's own priority, not just the tracks left after filtering */
  hasExplicitOrder?: boolean;
  /** True when the matching rules only forbid tracks */
  isForbidOnly?: boolean;
} | null {
  const bundle = params.overrides ?? activeMapOverrides;
  const layoutOv = bundle.stationLayouts[params.stationId];
  if (!layoutOv) return null;

  const forbidden = new Set<number>();
  let hasTrackServiceRestriction = false;
  // Apply per-track allowedServices restrictions across BOTH Ground Level and Upper Deck tracks!
  const allOverrideTracks: CustomEmplasemenTrackSpec[] = [
    ...(Array.isArray(layoutOv.tracks) ? layoutOv.tracks : []),
    ...(Array.isArray(layoutOv.upperDeck?.tracks) ? layoutOv.upperDeck.tracks : []),
  ];
  for (const trk of allOverrideTracks) {
    if (
      typeof trk.trackNo === 'number' &&
      Array.isArray(trk.allowedServices) &&
      trk.allowedServices.length > 0 &&
      !trk.allowedServices.includes(params.serviceCategory)
    ) {
      forbidden.add(trk.trackNo);
      hasTrackServiceRestriction = true;
    }
  }

  // A rule may still name the built-in segment that a split or redrawn track now replaces
  const candidateSegs = new Set<string>();
  for (const segId of [params.corridorSegId, params.incomingSegId, params.outgoingSegId]) {
    if (!segId) continue;
    candidateSegs.add(segId);
    const replaced = bundle.newSegments[segId]?.replacesSegmentId;
    if (replaced) candidateSegs.add(replaced);
  }

  const candidateNextStations = new Set<string>();
  if (params.nextStationId) candidateNextStations.add(params.nextStationId);
  if (params.nextRealStationId) candidateNextStations.add(params.nextRealStationId);

  const rules = layoutOv.trackRoutingRules ?? [];
  const matchedTargeted: Array<{ rule: StationTrackRoutingRule; score: number }> = [];
  const matchedCatchAll: StationTrackRoutingRule[] = [];

  for (const rule of rules) {
    const hasPref = Array.isArray(rule.preferredTracks) && rule.preferredTracks.length > 0;
    const hasForb = Array.isArray(rule.forbiddenTracks) && rule.forbiddenTracks.length > 0;
    // Ignore unfinished empty rules (e.g. freshly clicked "+ Tambah Rule" with zero tracks selected)
    if (!hasPref && !hasForb) continue;

    if (rule.serviceType !== 'all' && rule.serviceType !== params.serviceCategory) continue;

    let segMatchedExact = false;
    let segMatchedStaleFallback = false;
    if (rule.segmentId) {
      if (candidateSegs.has(rule.segmentId)) {
        segMatchedExact = true;
      } else if (
        params.segments &&
        !params.segments[rule.segmentId] &&
        rule.nextStationId &&
        candidateNextStations.has(rule.nextStationId)
      ) {
        // Stale deleted segment resilience: if a player deleted & rebuilt a corridor track,
        // keep honoring the rule when its `nextStationId` still matches the live direction!
        segMatchedStaleFallback = true;
      } else {
        continue;
      }
    }

    if (rule.nextStationId && !candidateNextStations.has(rule.nextStationId)) continue;
    if (rule.direction && rule.direction !== 'any') {
      const wantSign = rule.direction === 'forward' ? 1 : -1;
      if (wantSign !== params.travelAxisSign) continue;
    }
    if (rule.stopMode && rule.stopMode !== 'any') {
      if (rule.stopMode === 'stopping' && !params.isStopping) continue;
      if (rule.stopMode === 'pass_through' && params.isStopping) continue;
    }

    const isTargeted =
      rule.serviceType !== 'all' ||
      Boolean(rule.segmentId) ||
      Boolean(rule.nextStationId) ||
      Boolean(rule.direction && rule.direction !== 'any') ||
      Boolean(rule.stopMode && rule.stopMode !== 'any') ||
      hasForb;

    if (!isTargeted) {
      matchedCatchAll.push(rule);
      continue;
    }

    let score = 0;
    // Service-specific rules (KRL / KAJJ / Barang) always outrank generic `all` rules
    if (rule.serviceType !== 'all') score += 12;
    if (segMatchedExact) score += 8;
    else if (segMatchedStaleFallback) score += 5;
    if (rule.nextStationId) score += 6;
    if (rule.direction && rule.direction !== 'any') score += 2;
    if (rule.stopMode && rule.stopMode !== 'any') score += 2;

    matchedTargeted.push({ rule, score });
  }

  if (matchedTargeted.length === 0 && matchedCatchAll.length === 0 && !hasTrackServiceRestriction) {
    return null;
  }

  const allTracks = Array.from({ length: Math.max(1, params.totalPlatforms) }, (_, i) => i + 1);

  // 1. Targeted User Policy Rules: strictly prioritized — merge matching rules in descending specificity
  //    order (e.g. KAJJ Stopping [4] + KAJJ Any [3] => [4, 3]) and forbid all non-specified tracks so
  //    trains NEVER spill into tracks belonging to another service or opposite direction!
  if (matchedTargeted.length > 0) {
    matchedTargeted.sort((a, b) => b.score - a.score);
    // Keep rules matching the highest service specificity tier so a specific `commuter` rule is never
    // polluted by a lower-tier `all` rule unless both belong to the same service category.
    const topHasServiceFilter = matchedTargeted[0].rule.serviceType !== 'all';
    const effectiveMatches = topHasServiceFilter
      ? matchedTargeted.filter((m) => m.rule.serviceType !== 'all')
      : matchedTargeted;

    for (const { rule } of effectiveMatches) {
      if (rule.forbiddenTracks) {
        for (const t of rule.forbiddenTracks) forbidden.add(t);
      }
    }

    const preferredMerged: number[] = [];
    for (const { rule } of effectiveMatches) {
      for (const t of rule.preferredTracks ?? []) {
        if (t >= 1 && t <= params.totalPlatforms && !forbidden.has(t) && !preferredMerged.includes(t)) {
          preferredMerged.push(t);
        }
      }
    }

    if (preferredMerged.length > 0) {
      const strictForbidden = new Set<number>(forbidden);
      for (const t of allTracks) {
        if (!preferredMerged.includes(t)) strictForbidden.add(t);
      }
      return {
        preferredOrder: preferredMerged,
        forbiddenTracks: strictForbidden.size > 0 ? strictForbidden : undefined,
        isStrictUserPolicy: true,
        hasExplicitOrder: true,
      };
    }

    // Targeted rule only specified forbiddenTracks (no preferredTracks): forbid them & allow the rest
    const allowedRest = allTracks.filter((t) => !forbidden.has(t));
    if (allowedRest.length === 0) {
      return { preferredOrder: allTracks, forbiddenTracks: undefined, isStrictUserPolicy: false };
    }
    return {
      preferredOrder: allowedRest,
      forbiddenTracks: forbidden.size > 0 ? forbidden : undefined,
      isStrictUserPolicy: true,
      isForbidOnly: true,
    };
  }

  // 2. Unfiltered catch-all rule (e.g. single default rule with `serviceType: 'all'` & no direction/segment filters):
  //    return as a soft priority hint so built-in directional separation is preserved instead of cramming both directions onto 1 track!
  if (matchedCatchAll.length > 0) {
    const hintTracks: number[] = [];
    for (const rule of matchedCatchAll) {
      for (const t of rule.preferredTracks ?? []) {
        if (t >= 1 && t <= params.totalPlatforms && !forbidden.has(t) && !hintTracks.includes(t)) {
          hintTracks.push(t);
        }
      }
    }
    return {
      preferredOrder: hintTracks,
      forbiddenTracks: forbidden.size > 0 ? forbidden : undefined,
      isStrictUserPolicy: false,
      isCatchAllHint: true,
      hasExplicitOrder: true,
    };
  }

  // 3. Per-track `allowedServices` restrictions only (no trackRoutingRules matched):
  const allowedByTrackSvc = allTracks.filter((t) => !forbidden.has(t));
  if (allowedByTrackSvc.length === 0) {
    return { preferredOrder: allTracks, forbiddenTracks: undefined, isStrictUserPolicy: false };
  }
  return {
    preferredOrder: allowedByTrackSvc,
    forbiddenTracks: forbidden.size > 0 ? forbidden : undefined,
    isStrictUserPolicy: false,
    isCatchAllHint: true,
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

/**
 * Detects illegal back-and-forth looping or repeated-station detours in a route while preserving
 * legitimate circular / lollipop round-trip routes (`origin === dest` with zero U-turns).
 */
export function hasIllegalRouteLoop(stationIds: string[], segmentIds: string[]): boolean {
  if (stationIds.length < 3) return false;
  // 1. Immediate back-and-forth U-turn (`A -> B -> A`) or immediately repeated segment is ALWAYS illegal!
  for (let i = 0; i + 2 < stationIds.length; i++) {
    if (stationIds[i] === stationIds[i + 2]) return true;
  }
  for (let i = 0; i + 1 < segmentIds.length; i++) {
    if (segmentIds[i] === segmentIds[i + 1]) return true;
  }

  const origin = stationIds[0];
  const dest = stationIds[stationIds.length - 1];

  // 2. Point-to-point route (`origin !== dest`): EVERY station must be unique (simple path, zero loops!)
  if (origin !== dest) {
    const seen = new Set<string>();
    for (const sid of stationIds) {
      if (seen.has(sid)) return true;
      seen.add(sid);
    }
    return false;
  }

  // 3. Round-trip / Circular Loop (`origin === dest`):
  //    Origin must NOT reappear in the interior (`1 .. n-2`), and any shared prefix/suffix bridge stem
  //    must be strictly symmetric around a simple cycle whose interior stations are all unique!
  const n = stationIds.length;
  for (let i = 1; i < n - 1; i++) {
    if (stationIds[i] === origin) return true;
  }
  let stem = 0;
  while (stem + 1 < n - 1 - stem && stationIds[stem + 1] === stationIds[n - 2 - stem]) {
    stem += 1;
  }
  const cycleStart = stem;
  const cycleEnd = n - 1 - stem; // exclusive of closing stem anchor
  if (cycleEnd - cycleStart < 3) return true;
  const seenCycle = new Set<string>();
  for (let i = cycleStart; i < cycleEnd; i++) {
    if (seenCycle.has(stationIds[i])) return true;
    seenCycle.add(stationIds[i]);
  }
  return false;
}

/**
 * Erases illegal back-and-forth / repeated-station loops from a connected route in O(N),
 * preserving every surviving corridor segment and respecting valid round-trip loops (`origin === dest`).
 */
export function eraseIllegalRouteLoops(
  stationIds: string[],
  segmentIds: string[]
): { stationIds: string[]; segmentIds: string[]; erased: boolean } {
  if (stationIds.length < 3 || segmentIds.length !== stationIds.length - 1) {
    return { stationIds: [...stationIds], segmentIds: [...segmentIds], erased: false };
  }
  if (!hasIllegalRouteLoop(stationIds, segmentIds)) {
    return { stationIds: [...stationIds], segmentIds: [...segmentIds], erased: false };
  }

  const eraseSimplePath = (
    stList: string[],
    segList: string[]
  ): { stationIds: string[]; segmentIds: string[]; erased: boolean } => {
    const outSt: string[] = [];
    const outSeg: string[] = [];
    const posMap = new Map<string, number>();
    let erased = false;
    for (let i = 0; i < stList.length; i++) {
      const sid = stList[i];
      const prevIdx = posMap.get(sid);
      if (prevIdx !== undefined) {
        for (let k = prevIdx + 1; k < outSt.length; k++) {
          posMap.delete(outSt[k]);
        }
        outSt.length = prevIdx + 1;
        outSeg.length = prevIdx;
        erased = true;
      } else {
        if (i > 0) outSeg.push(segList[i - 1]);
        posMap.set(sid, outSt.length);
        outSt.push(sid);
      }
    }
    return { stationIds: outSt, segmentIds: outSeg, erased };
  };

  const origin = stationIds[0];
  const dest = stationIds[stationIds.length - 1];

  // Point-to-point route: classic stack loop-erasure removes all yo-yo detours & self-loops cleanly!
  if (origin !== dest) {
    return eraseSimplePath(stationIds, segmentIds);
  }

  // Round-trip / Circular Loop (`origin === dest`):
  // First strip all immediate U-turn spikes (`A -> B -> A`), then loop-erase outbound & return halves around midpoint!
  const spikeSt: string[] = [];
  const spikeSeg: string[] = [];
  let erased = false;
  for (let i = 0; i < stationIds.length; i++) {
    const sid = stationIds[i];
    if (spikeSt.length >= 2 && spikeSt[spikeSt.length - 2] === sid) {
      spikeSt.pop();
      spikeSeg.pop();
      erased = true;
    } else {
      if (i > 0 && spikeSt.length > 0) spikeSeg.push(segmentIds[i - 1]);
      spikeSt.push(sid);
    }
  }

  if (!hasIllegalRouteLoop(spikeSt, spikeSeg) && spikeSt.length >= 4) {
    return { stationIds: spikeSt, segmentIds: spikeSeg, erased };
  }

  const midIdx = Math.max(1, Math.min(spikeSt.length - 2, Math.floor(spikeSt.length / 2)));
  const halfA = eraseSimplePath(spikeSt.slice(0, midIdx + 1), spikeSeg.slice(0, midIdx));
  const halfB = eraseSimplePath(spikeSt.slice(midIdx), spikeSeg.slice(midIdx));
  const mergedSt = [...halfA.stationIds, ...halfB.stationIds.slice(1)];
  const mergedSeg = [...halfA.segmentIds, ...halfB.segmentIds];
  return {
    stationIds: mergedSt,
    segmentIds: mergedSeg,
    erased: erased || halfA.erased || halfB.erased || mergedSt.length !== stationIds.length,
  };
}

/**
 * Self-healing Route & Trainset Repair Engine:
 * Whenever map edits (deleting/rebuilding tracks or junctions, undo/redo, or loading a save with
 * updated `MapOverrideBundle`) leave any route referencing missing/deleted segment IDs, ghost
 * junction nodes, or illegal back-and-forth looping detours, this splices broken gaps with the
 * shortest non-looping replacement path, erases illegal loops (while preserving valid round-trip
 * loops & via corridors), and remaps every trainset & active shunt run cleanly.
 */
export function repairBrokenRoutesAndTrainsets<
  T extends Pick<GameState, 'stations' | 'segments' | 'routes' | 'trainsets'>,
>(state: T): T {
  const segmentConnects = (seg: TrackSegment | undefined, stA: string, stB: string): boolean => {
    if (!seg) return false;
    return (
      (seg.fromId === stA && seg.toId === stB) ||
      (seg.fromId === stB && seg.toId === stA)
    );
  };

  // Fast O(N) scan: avoid any graph work or allocations if every route & shunt run is healthy & loop-free.
  let needsRepair = false;
  for (const r of Object.values(state.routes)) {
    if (r.stationIds.length < 2 || r.segmentIds.length !== r.stationIds.length - 1) {
      if (r.stationIds.length >= 2) {
        needsRepair = true;
        break;
      }
      continue;
    }
    if (hasIllegalRouteLoop(r.stationIds, r.segmentIds)) {
      needsRepair = true;
      break;
    }
    for (let i = 0; i < r.segmentIds.length; i++) {
      const seg = state.segments[r.segmentIds[i]];
      const a = r.stationIds[i];
      const b = r.stationIds[i + 1];
      if (!state.stations[a] || !state.stations[b] || !segmentConnects(seg, a, b)) {
        needsRepair = true;
        break;
      }
    }
    if (needsRepair) break;
  }
  if (!needsRepair) {
    for (const ts of Object.values(state.trainsets)) {
      if (
        ts.activeShuntRun &&
        ts.activeShuntRun.pathSegmentIds.some((sid) => !state.segments[sid])
      ) {
        needsRepair = true;
        break;
      }
    }
  }
  if (!needsRepair) return state;

  // Build undirected adjacency list over live valid segments
  const adj = new Map<string, Array<{ toId: string; seg: TrackSegment }>>();
  for (const seg of Object.values(state.segments)) {
    if (!state.stations[seg.fromId] || !state.stations[seg.toId]) continue;
    let aList = adj.get(seg.fromId);
    if (!aList) {
      aList = [];
      adj.set(seg.fromId, aList);
    }
    aList.push({ toId: seg.toId, seg });
    let bList = adj.get(seg.toId);
    if (!bList) {
      bList = [];
      adj.set(seg.toId, bList);
    }
    bList.push({ toId: seg.fromId, seg });
  }

  const findShortestSubPath = (
    startId: string,
    endId: string,
    serviceCategory: TrainServiceCategory,
    penalizedStations?: ReadonlySet<string>,
    forbiddenSegIds?: ReadonlySet<string>,
    forbiddenStations?: ReadonlySet<string>
  ): { stationIds: string[]; segmentIds: string[] } | null => {
    if (startId === endId) return { stationIds: [startId], segmentIds: [] };
    if (!adj.has(startId) || !adj.has(endId)) return null;

    const dist = new Map<string, number>([[startId, 0]]);
    const prev = new Map<string, { nodeId: string; segId: string }>();
    const visited = new Set<string>();
    const queue: Array<{ id: string; cost: number }> = [{ id: startId, cost: 0 }];

    while (queue.length > 0) {
      let bestIdx = 0;
      for (let i = 1; i < queue.length; i++) {
        if (queue[i].cost < queue[bestIdx].cost) bestIdx = i;
      }
      const cur = queue.splice(bestIdx, 1)[0];
      if (visited.has(cur.id)) continue;
      visited.add(cur.id);
      if (cur.id === endId) break;

      const neighbors = adj.get(cur.id);
      if (!neighbors) continue;
      for (const edge of neighbors) {
        if (visited.has(edge.toId)) continue;
        if (forbiddenSegIds?.has(edge.seg.id)) continue;
        if (edge.toId !== endId && forbiddenStations?.has(edge.toId)) continue;
        let w = Math.max(0.2, edge.seg.distanceKm || 1);
        if (serviceCategory === 'commuter' && !edge.seg.isElectrified) w += 10_000;
        if (!edge.seg.unlocked) w += 5_000;
        if (!canServiceTraverseSegment(edge.seg, serviceCategory, cur.id)) w += 8_000;
        if (edge.toId !== endId && penalizedStations?.has(edge.toId)) w += 4_000;
        const nextCost = cur.cost + w;
        if (nextCost < (dist.get(edge.toId) ?? Infinity)) {
          dist.set(edge.toId, nextCost);
          prev.set(edge.toId, { nodeId: cur.id, segId: edge.seg.id });
          queue.push({ id: edge.toId, cost: nextCost });
        }
      }
    }

    if (!prev.has(endId)) return null;
    const revStations: string[] = [endId];
    const revSegments: string[] = [];
    let cursor = endId;
    let guard = 0;
    while (cursor !== startId && guard++ < 512) {
      const step = prev.get(cursor);
      if (!step) return null;
      revSegments.push(step.segId);
      revStations.push(step.nodeId);
      cursor = step.nodeId;
    }
    if (cursor !== startId) return null;
    revStations.reverse();
    revSegments.reverse();
    return { stationIds: revStations, segmentIds: revSegments };
  };

  let changed = false;
  const nextRoutes: GameState['routes'] = { ...state.routes };
  const nextTrainsets: GameState['trainsets'] = { ...state.trainsets };

  for (const [rId, route] of Object.entries(state.routes)) {
    if (route.stationIds.length < 2) continue;
    const svcCat = toTrainServiceCategory(route.serviceType);

    // Identify broken segment indices
    const oldSegCount = route.segmentIds.length;
    const isBrokenSeg: boolean[] = [];
    let routeHasBroken = oldSegCount !== route.stationIds.length - 1;
    for (let i = 0; i < oldSegCount; i++) {
      const a = route.stationIds[i];
      const b = route.stationIds[i + 1];
      const ok = Boolean(
        a &&
          b &&
          state.stations[a] &&
          state.stations[b] &&
          segmentConnects(state.segments[route.segmentIds[i]], a, b)
      );
      isBrokenSeg.push(!ok);
      if (!ok) routeHasBroken = true;
    }
    const routeHasLoop = !routeHasBroken && hasIllegalRouteLoop(route.stationIds, route.segmentIds);
    if (!routeHasBroken && !routeHasLoop) continue;

    // Build maximal contiguous broken runs anchored by surviving stations on both ends
    interface SpliceRun {
      oldSegStart: number;
      oldSegEnd: number; // inclusive
      newSegStart: number;
      newSegEnd: number; // inclusive
    }

    let newStationIds: string[] = [];
    let newSegmentIds: string[] = [];
    const runs: SpliceRun[] = [];
    let repairedAnyRun = false;

    if (!routeHasBroken) {
      newStationIds = [...route.stationIds];
      newSegmentIds = [...route.segmentIds];
    } else if (oldSegCount !== route.stationIds.length - 1) {
      // Degenerate length mismatch: repair whole origin -> (via) -> dest
      const orig = route.stationIds.find((id) => Boolean(state.stations[id]));
      const dest = [...route.stationIds].reverse().find((id) => Boolean(state.stations[id]));
      const full = orig && dest ? findShortestSubPath(orig, dest, svcCat) : null;
      if (full && full.segmentIds.length > 0) {
        newStationIds.push(...full.stationIds);
        newSegmentIds.push(...full.segmentIds);
        runs.push({
          oldSegStart: 0,
          oldSegEnd: Math.max(0, oldSegCount - 1),
          newSegStart: 0,
          newSegEnd: full.segmentIds.length - 1,
        });
        repairedAnyRun = true;
      }
    } else {
      let i = 0;
      while (i < oldSegCount) {
        if (!isBrokenSeg[i]) {
          if (newStationIds.length === 0) newStationIds.push(route.stationIds[i]);
          newSegmentIds.push(route.segmentIds[i]);
          newStationIds.push(route.stationIds[i + 1]);
          i += 1;
          continue;
        }

        // Expand broken run until both bounding stations exist in `state.stations`
        let runStart = i;
        while (runStart > 0 && !state.stations[route.stationIds[runStart]]) {
          runStart -= 1;
        }
        let runEnd = i;
        while (
          runEnd + 1 < oldSegCount &&
          (isBrokenSeg[runEnd + 1] || !state.stations[route.stationIds[runEnd + 1]])
        ) {
          runEnd += 1;
        }
        // If we expanded left into previously emitted segments, roll them back cleanly
        while (runStart < i && newSegmentIds.length > 0) {
          newSegmentIds.pop();
          newStationIds.pop();
          i -= 1;
        }

        const leftSt = route.stationIds[runStart];
        const rightSt = route.stationIds[runEnd + 1];
        // Penalize walking back across already-emitted or surviving outer stations to avoid introducing loops
        const avoidBacktrack = new Set<string>(newStationIds);
        for (let k = runEnd + 2; k < route.stationIds.length; k++) {
          avoidBacktrack.add(route.stationIds[k]);
        }
        avoidBacktrack.delete(leftSt);
        avoidBacktrack.delete(rightSt);
        const sub =
          leftSt && rightSt && state.stations[leftSt] && state.stations[rightSt]
            ? findShortestSubPath(leftSt, rightSt, svcCat, avoidBacktrack)
            : null;

        if (sub && sub.segmentIds.length > 0) {
          const newSegStart = newSegmentIds.length;
          if (newStationIds.length === 0) {
            newStationIds.push(sub.stationIds[0]);
          }
          for (let k = 0; k < sub.segmentIds.length; k++) {
            newSegmentIds.push(sub.segmentIds[k]);
            newStationIds.push(sub.stationIds[k + 1]);
          }
          runs.push({
            oldSegStart: runStart,
            oldSegEnd: runEnd,
            newSegStart,
            newSegEnd: newSegmentIds.length - 1,
          });
          repairedAnyRun = true;
        } else {
          // No live replacement path exists yet (user deleted track and hasn't reconnected yet)
          if (newStationIds.length === 0) newStationIds.push(route.stationIds[runStart]);
          for (let k = runStart; k <= runEnd; k++) {
            newSegmentIds.push(route.segmentIds[k]);
            newStationIds.push(route.stationIds[k + 1]);
          }
        }
        i = runEnd + 1;
      }
    }

    // Eliminate any illegal back-and-forth / repeated-station loops (both pre-existing and splice-induced!)
    let erasedLoops = false;
    if (newStationIds.length >= 3 && newSegmentIds.length === newStationIds.length - 1) {
      const cleaned = eraseIllegalRouteLoops(newStationIds, newSegmentIds);
      if (cleaned.erased && cleaned.segmentIds.length > 0) {
        newStationIds = cleaned.stationIds;
        newSegmentIds = cleaned.segmentIds;
        erasedLoops = true;
      }
    }

    // If a route explicitly declared `viaStationId` and loop-erasure or broken-segment repair lost it
    // (or a round-trip route still has an illegal loop), rebuild the clean shortest path via `viaStationId`!
    const origSt = newStationIds[0];
    const destSt = newStationIds[newStationIds.length - 1];
    const viaId = route.viaStationId;
    if (
      (erasedLoops || repairedAnyRun) &&
      origSt &&
      destSt &&
      state.stations[origSt] &&
      state.stations[destSt]
    ) {
      const isRoundTrip = origSt === destSt;
      const missingVia = Boolean(viaId && state.stations[viaId] && !newStationIds.includes(viaId));
      const stillLooping = hasIllegalRouteLoop(newStationIds, newSegmentIds);
      if (missingVia || stillLooping) {
        if (!isRoundTrip && viaId && state.stations[viaId] && viaId !== origSt && viaId !== destSt) {
          const legA = findShortestSubPath(origSt, viaId, svcCat, undefined, undefined, new Set([destSt]));
          const legB = legA
            ? findShortestSubPath(
                viaId,
                destSt,
                svcCat,
                undefined,
                new Set(legA.segmentIds),
                new Set(legA.stationIds.slice(0, -1))
              )
            : null;
          if (legA && legB && legA.segmentIds.length > 0 && legB.segmentIds.length > 0) {
            newStationIds = [...legA.stationIds, ...legB.stationIds.slice(1)];
            newSegmentIds = [...legA.segmentIds, ...legB.segmentIds];
            erasedLoops = true;
          }
        } else if (isRoundTrip && viaId && state.stations[viaId] && viaId !== origSt) {
          const legA = findShortestSubPath(origSt, viaId, svcCat);
          const legB = legA
            ? findShortestSubPath(
                viaId,
                origSt,
                svcCat,
                undefined,
                new Set(legA.segmentIds),
                new Set(legA.stationIds.slice(1, -1))
              ) ??
              findShortestSubPath(
                viaId,
                origSt,
                svcCat,
                new Set(legA.stationIds.slice(1, -1)),
                new Set([legA.segmentIds[legA.segmentIds.length - 1]])
              )
            : null;
          if (legA && legB && legA.segmentIds.length > 0 && legB.segmentIds.length > 0) {
            newStationIds = [...legA.stationIds, ...legB.stationIds.slice(1)];
            newSegmentIds = [...legA.segmentIds, ...legB.segmentIds];
            erasedLoops = true;
          }
        } else if (!isRoundTrip && stillLooping) {
          const direct = findShortestSubPath(origSt, destSt, svcCat);
          if (direct && direct.segmentIds.length > 0) {
            newStationIds = direct.stationIds;
            newSegmentIds = direct.segmentIds;
            erasedLoops = true;
          }
        }
      }
    }

    if ((!repairedAnyRun && !erasedLoops) || newSegmentIds.length === 0) continue;

    changed = true;
    const newStationSet = new Set(newStationIds);
    const cleanedStops: string[] = [];
    const oldStopSet = new Set(route.stopStationIds ?? []);
    for (let idxSt = 0; idxSt < newStationIds.length; idxSt++) {
      const stId = newStationIds[idxSt];
      const isEnd = idxSt === 0 || idxSt === newStationIds.length - 1;
      if (isEnd || (oldStopSet.has(stId) && !state.stations[stId]?.isJunctionNode)) {
        if (!isEnd && cleanedStops.includes(stId) && origSt !== destSt) continue;
        cleanedStops.push(stId);
      }
    }
    if (cleanedStops.length === 0 && newStationIds.length > 0) {
      cleanedStops.push(newStationIds[0], newStationIds[newStationIds.length - 1]);
    }
    const totalDistKm = Number(
      newSegmentIds
        .reduce((sum, sid) => sum + (state.segments[sid]?.distanceKm ?? 2), 0)
        .toFixed(1)
    );

    nextRoutes[rId] = {
      ...route,
      stationIds: newStationIds,
      segmentIds: newSegmentIds,
      stopStationIds: cleanedStops,
      totalDistanceKm: totalDistKm > 0 ? totalDistKm : route.totalDistanceKm,
    };

    // Remap every trainset assigned to this repaired/de-looped route
    for (const [tId, ts] of Object.entries(nextTrainsets)) {
      if (ts.routeId !== rId) continue;

      if (erasedLoops) {
        const oldSegId = route.segmentIds[ts.currentSegmentIndex];
        const exactSegIdx = oldSegId ? newSegmentIds.indexOf(oldSegId) : -1;
        if (exactSegIdx >= 0) {
          const validLast = newStationSet.has(ts.lastStationId)
            ? ts.lastStationId
            : ts.direction === 1
              ? newStationIds[exactSegIdx]
              : newStationIds[exactSegIdx + 1];
          nextTrainsets[tId] = {
            ...ts,
            currentSegmentIndex: exactSegIdx,
            segmentProgress: Math.max(0, Math.min(0.99, ts.segmentProgress)),
            lastStationId: validLast,
          };
          continue;
        }
        // Train was inside an erased loop or shifted index: anchor cleanly to its station (or nearest surviving station)
        let anchorIdx = newStationIds.indexOf(ts.lastStationId);
        if (anchorIdx < 0) {
          const lostSt = state.stations[ts.lastStationId];
          anchorIdx = 0;
          if (lostSt) {
            let bestDist = Infinity;
            for (let k = 0; k < newStationIds.length; k++) {
              const candSt = state.stations[newStationIds[k]];
              if (!candSt) continue;
              const d = computeHaversineKm(lostSt.lat, lostSt.lng, candSt.lat, candSt.lng);
              if (d < bestDist) {
                bestDist = d;
                anchorIdx = k;
              }
            }
          }
        }
        const safeSegIdx =
          ts.direction === 1
            ? Math.min(newSegmentIds.length - 1, anchorIdx)
            : Math.max(0, anchorIdx - 1);
        nextTrainsets[tId] = {
          ...ts,
          currentSegmentIndex: Math.max(0, Math.min(newSegmentIds.length - 1, safeSegIdx)),
          segmentProgress: 0,
          lastStationId: newStationIds[anchorIdx] ?? newStationIds[0],
          signalStopProgress: null,
          approachingPlatformTrack: null,
          departingPlatformTrack: null,
        };
        continue;
      }

      const oldIdx = ts.currentSegmentIndex;
      let newIdx = oldIdx;
      let newProg = ts.segmentProgress;
      let newLastSt = ts.lastStationId;
      let matchedRun: SpliceRun | null = null;
      let cumulativeDelta = 0;

      for (const run of runs) {
        if (oldIdx >= run.oldSegStart && oldIdx <= run.oldSegEnd) {
          matchedRun = run;
          break;
        }
        if (oldIdx > run.oldSegEnd) {
          const oldLen = run.oldSegEnd - run.oldSegStart + 1;
          const newLen = run.newSegEnd - run.newSegStart + 1;
          cumulativeDelta += newLen - oldLen;
        }
      }

      if (matchedRun) {
        const oldLen = matchedRun.oldSegEnd - matchedRun.oldSegStart + 1;
        const newLen = matchedRun.newSegEnd - matchedRun.newSegStart + 1;
        const atStation = ts.status !== 'running' || ts.segmentProgress <= 0.001;

        // If train is stationary/boarding at a surviving station inside/bounding the run, anchor directly to it!
        let anchoredPos = -1;
        if (atStation && newLastSt && state.stations[newLastSt]) {
          for (
            let p = matchedRun.newSegStart;
            p <= Math.min(newStationIds.length - 1, matchedRun.newSegEnd + 1);
            p++
          ) {
            if (newStationIds[p] === newLastSt) {
              anchoredPos = p;
              break;
            }
          }
        }

        if (anchoredPos >= 0) {
          if (ts.direction === 1) {
            newIdx = Math.min(newSegmentIds.length - 1, anchoredPos);
          } else {
            newIdx = Math.max(0, anchoredPos - 1);
          }
          newProg = 0;
        } else if (oldLen === newLen) {
          newIdx = matchedRun.newSegStart + (oldIdx - matchedRun.oldSegStart);
          newProg = Math.max(0, Math.min(0.99, ts.segmentProgress));
        } else {
          const relOld = oldIdx - matchedRun.oldSegStart;
          const u = Math.max(0, Math.min(0.999, (relOld + Math.max(0, Math.min(0.99, ts.segmentProgress))) / oldLen));
          const scaled = u * newLen;
          const subIdx = Math.min(newLen - 1, Math.floor(scaled));
          newIdx = matchedRun.newSegStart + subIdx;
          newProg = Math.max(0, Math.min(0.99, scaled - subIdx));
        }

        if (!state.stations[newLastSt]) {
          newLastSt =
            ts.direction === 1
              ? newStationIds[newIdx]
              : newStationIds[Math.min(newStationIds.length - 1, newIdx + 1)];
        }
      } else {
        newIdx = Math.max(0, Math.min(newSegmentIds.length - 1, oldIdx + cumulativeDelta));
        if (!state.stations[newLastSt]) {
          newLastSt =
            ts.direction === 1
              ? newStationIds[newIdx]
              : newStationIds[Math.min(newStationIds.length - 1, newIdx + 1)];
        }
      }

      nextTrainsets[tId] = {
        ...ts,
        currentSegmentIndex: Math.max(0, Math.min(newSegmentIds.length - 1, newIdx)),
        segmentProgress: Math.max(0, Math.min(0.99, newProg)),
        lastStationId: newLastSt,
      };
    }
  }

  // Also heal any active shunt run whose pathSegmentIds includes a deleted segment
  for (const [tId, ts] of Object.entries(nextTrainsets)) {
    const shunt = ts.activeShuntRun;
    if (!shunt || !shunt.pathSegmentIds.some((sid) => !state.segments[sid])) continue;
    const fromId = state.stations[shunt.fromStationId] ? shunt.fromStationId : ts.lastStationId;
    const toId = shunt.toStationId;
    const sub =
      state.stations[fromId] && state.stations[toId]
        ? findShortestSubPath(fromId, toId, 'intercity')
        : null;
    changed = true;
    if (sub && sub.segmentIds.length > 0) {
      nextTrainsets[tId] = {
        ...ts,
        activeShuntRun: {
          ...shunt,
          fromStationId: fromId,
          pathStationIds: sub.stationIds,
          pathSegmentIds: sub.segmentIds,
          currentPathIndex: Math.min(shunt.currentPathIndex, sub.segmentIds.length - 1),
          segmentProgress: Math.max(0, Math.min(0.95, shunt.segmentProgress)),
        },
      };
    } else {
      nextTrainsets[tId] = {
        ...ts,
        activeShuntRun: null,
      };
    }
  }

  if (!changed) return state;
  return {
    ...state,
    routes: nextRoutes,
    trainsets: nextTrainsets,
  };
}

/** Applies a `MapOverrideBundle` non-destructively onto a `GameState` (stations + segments, plus auto-healing broken routes). */
/**
 * Merges a map bundle into the game network.
 *
 * What the player has opened or upgraded on tracks added by the shipped map is kept, and tracks new to the
 * game take it over from the built-in segment they replace. Tracks the player added in the editor follow
 * the bundle, unless `keepProgress` is set (loading a save).
 */
export function applyMapOverridesToGameState<
  T extends Pick<GameState, 'stations' | 'segments'>,
>(
  state: T,
  overrides: MapOverrideBundle = activeMapOverrides,
  options: { keepProgress?: boolean } = {}
): T {
  const hasAny =
    Object.keys(overrides.stations).length > 0 ||
    Object.keys(overrides.newStations).length > 0 ||
    overrides.deletedStationIds.length > 0 ||
    Object.keys(overrides.segments).length > 0 ||
    Object.keys(overrides.newSegments).length > 0 ||
    overrides.deletedSegmentIds.length > 0;
  if (!hasAny) {
    const maybeFull = state as unknown as Partial<Pick<GameState, 'routes' | 'trainsets'>>;
    if (maybeFull.routes && maybeFull.trainsets) {
      return repairBrokenRoutesAndTrainsets(
        state as unknown as Pick<GameState, 'stations' | 'segments' | 'routes' | 'trainsets'>
      ) as unknown as T;
    }
    return state;
  }

  const shipped = getBundledMapOverrides();
  const stations: Record<string, Station> = { ...state.stations };
  for (const [stId, st] of Object.entries(overrides.newStations)) {
    const isShipped = sameContent(st, shipped.newStations[stId]);
    const existing = state.stations[stId];
    if (existing && (isShipped || options.keepProgress)) {
      stations[stId] = {
        ...st,
        unlocked: existing.unlocked,
        platformCount: existing.platformCount ?? st.platformCount,
      };
    } else {
      stations[stId] = isShipped ? { ...st, unlocked: false } : { ...st };
    }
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
    if (patch.isDepotOnly !== undefined) next.isDepotOnly = patch.isDepotOnly;
    if (patch.depotType !== undefined) next.depotType = patch.depotType;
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
    if (!stations[seg.fromId] || !stations[seg.toId]) continue;
    const isShipped = sameContent(seg, shipped.newSegments[segId]);
    const existing = state.segments[segId];
    const progressFrom =
      existing && (isShipped || options.keepProgress)
        ? existing
        : !existing && isShipped && seg.replacesSegmentId
          ? state.segments[seg.replacesSegmentId]
          : undefined;
    segments[segId] = {
      ...seg,
      ...(progressFrom
        ? {
            unlocked: progressFrom.unlocked,
            isElectrified: seg.isElectrified || progressFrom.isElectrified,
            isDoubleTrack: seg.isDoubleTrack || progressFrom.isDoubleTrack,
            maxSpeedKmh: Math.max(seg.maxSpeedKmh, progressFrom.maxSpeedKmh),
          }
        : isShipped
          ? { unlocked: false }
          : {}),
      waypoints: seg.waypoints.map(([la, ln]) => [la, ln] as [number, number]),
    };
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

  const nextState: T = openConnectingTracks({
    ...state,
    stations,
    segments,
  });
  const maybeFull = nextState as unknown as Partial<Pick<GameState, 'routes' | 'trainsets'>>;
  if (maybeFull.routes && maybeFull.trainsets) {
    return repairBrokenRoutesAndTrainsets(
      nextState as unknown as Pick<GameState, 'stations' | 'segments' | 'routes' | 'trainsets'>
    ) as unknown as T;
  }
  return nextState;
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
  // The two halves together cost what the whole segment did
  const shareA = distA / (distA + distB);
  const costsA = {
    unlockCost: Math.round(orig.unlockCost * shareA),
    doubleTrackCost: Math.round(orig.doubleTrackCost * shareA),
    electrificationCost: Math.round(orig.electrificationCost * shareA),
  };
  const costsB = {
    unlockCost: orig.unlockCost - costsA.unlockCost,
    doubleTrackCost: orig.doubleTrackCost - costsA.doubleTrackCost,
    electrificationCost: orig.electrificationCost - costsA.electrificationCost,
  };
  const replacesSegmentId = isConnectingTrack(orig)
    ? undefined
    : (orig.replacesSegmentId ?? orig.id);
  const segAId = `${orig.id}_A_${suffix}`;
  const segBId = `${orig.id}_B_${suffix}`;

  const segA: TrackSegment = {
    ...orig,
    id: segAId,
    fromId: orig.fromId,
    toId: nodeId,
    name: `${fromSt.name} – ${newNode.name}`,
    distanceKm: distA,
    ...costsA,
    ...(replacesSegmentId ? { replacesSegmentId } : {}),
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
    ...costsB,
    ...(replacesSegmentId ? { replacesSegmentId } : {}),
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

  // Preserve elevated upper-deck segment attachment (e.g. Manggarai SEG_CKI_MRI/SEG_MRI_TEB, KPB SEG_JAKK_KPB/SEG_KPB_AC)
  // so splitting an upper-deck corridor segment never detaches the upper viaduct deck!
  const CANONICAL_UPPER_DECK_SEGS: Record<string, string[]> = {
    MRI: ['SEG_CKI_MRI', 'SEG_MRI_TEB'],
    KPB: ['SEG_JAKK_KPB', 'SEG_KPB_AC'],
  };
  const remapUpperDeckForEndpoint = (stId: string, replacementSegId: string) => {
    const existingOv = nextBundle.stationLayouts[stId];
    const currentUpperSegs = existingOv?.upperDeck?.segmentIds ?? CANONICAL_UPPER_DECK_SEGS[stId];
    if (!currentUpperSegs || !currentUpperSegs.includes(segId)) return;
    const nextSegIds = Array.from(
      new Set(currentUpperSegs.map((id) => (id === segId ? replacementSegId : id)))
    );
    nextBundle.stationLayouts[stId] = {
      ...(existingOv ?? {}),
      upperDeck: {
        ...(existingOv?.upperDeck ?? {}),
        segmentIds: nextSegIds,
      },
    };
  };
  remapUpperDeckForEndpoint(orig.fromId, segAId);
  remapUpperDeckForEndpoint(orig.toId, segBId);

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

/**
 * Helper to migrate trainsets, deployed spare locomotives, and rescue units
 * whose home/stabling depot was `fromDepotId` cleanly over to `toDepotId`.
 */
function migrateDepotAssets(
  state: GameState,
  fromDepotId: string,
  toDepotId: string
): Pick<GameState, 'trainsets' | 'rescueUnits' | 'stationLocoDepots'> {
  let trainsetsChanged = false;
  const nextTrainsets: GameState['trainsets'] = { ...state.trainsets };
  for (const [tid, ts] of Object.entries(state.trainsets)) {
    let changed = false;
    const copy = { ...ts };
    if (copy.homeDepotId === fromDepotId) {
      copy.homeDepotId = toDepotId;
      changed = true;
    }
    if (copy.stablingDepotStationId === fromDepotId) {
      copy.stablingDepotStationId = toDepotId;
      changed = true;
    }
    if (copy.status === 'parked' && copy.lastStationId === fromDepotId && copy.stablingLocation === 'depot') {
      copy.lastStationId = toDepotId;
      changed = true;
    }
    if (changed) {
      nextTrainsets[tid] = copy;
      trainsetsChanged = true;
    }
  }

  let rescueChanged = false;
  const nextRescue = state.rescueUnits ? { ...state.rescueUnits } : undefined;
  if (nextRescue) {
    for (const [ruId, ru] of Object.entries(nextRescue)) {
      let changed = false;
      const copy = { ...ru };
      if (copy.homeDepotStationId === fromDepotId) {
        copy.homeDepotStationId = toDepotId;
        changed = true;
      }
      if (copy.status === 'standby' && copy.currentStationId === fromDepotId) {
        copy.currentStationId = toDepotId;
        changed = true;
      }
      if (changed) {
        nextRescue[ruId] = copy;
        rescueChanged = true;
      }
    }
  }

  let locosChanged = false;
  let nextLocoDepots = state.stationLocoDepots;
  if (state.stationLocoDepots && state.stationLocoDepots[fromDepotId]) {
    nextLocoDepots = { ...state.stationLocoDepots };
    const moved = nextLocoDepots[fromDepotId];
    const destBucket = { ...(nextLocoDepots[toDepotId] ?? {}) };
    for (const [locoId, qty] of Object.entries(moved)) {
      if (qty > 0) destBucket[locoId] = (destBucket[locoId] ?? 0) + qty;
    }
    nextLocoDepots[toDepotId] = destBucket;
    delete nextLocoDepots[fromDepotId];
    locosChanged = true;
  }

  return {
    trainsets: trainsetsChanged ? nextTrainsets : state.trainsets,
    rescueUnits: rescueChanged ? nextRescue : state.rescueUnits,
    stationLocoDepots: locosChanged ? nextLocoDepots : state.stationLocoDepots,
  };
}

/**
 * Creates a dedicated Standalone Depo node (`isDepotOnly: true`, `hasDepot: true`, `dailyDemand: 0`)
 * with configurable depot class (`krl` | `intercity` | `mixed`), siding count (`D1..D6`), shed,
 * and OPTIONAL automatic connecting lead track to an existing station or mid-track junction!
 */
export function createStandaloneDepotNode(params: {
  state: GameState;
  bundle: MapOverrideBundle;
  geo: { lat: number; lng: number };
  name?: string;
  code?: string;
  depotType?: 'intercity' | 'krl' | 'mixed';
  sidingCount?: number;
  hasShed?: boolean;
  connectEnd?: 'left' | 'right' | 'both';
  isDoubleTrackLead?: boolean;
  leadMaxSpeedKmh?: number;
  autoConnectTarget?:
    | { kind: 'station'; stationId: string }
    | { kind: 'segment'; segId: string; progress01: number; geo: { lat: number; lng: number } }
    | null;
}): {
  nextState: GameState;
  nextBundle: MapOverrideBundle;
  newDepot: Station;
  leadSegment: TrackSegment | null;
  junctionNode: Station | null;
} {
  let workState = params.state;
  let workBundle = cloneMapOverrideBundle(params.bundle);

  const depotType = params.depotType ?? 'mixed';
  const sidingCount = Math.max(1, Math.min(8, Math.round(params.sidingCount ?? 4)));
  const suffix = Math.floor(100 + ((Date.now() + Object.keys(workState.stations).length * 41) % 899));
  const rawCode = (params.code ?? '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
  let id = (rawCode ? `DP_${rawCode}` : `DP_${suffix}`).slice(0, 14);
  while (workState.stations[id]) {
    id = `${id}_${suffix % 97}`;
  }
  const code = (rawCode || `D${suffix}`).slice(0, 5);
  const typePrefix =
    depotType === 'krl' ? 'Depo KRL' : depotType === 'intercity' ? 'Depo Loko' : 'Depo';
  const name = params.name?.trim() || `${typePrefix} ${code}`;

  const newDepot: Station = {
    id,
    code,
    name,
    daop: 'Jakarta I',
    stationClass: 'kecil',
    lat: Number(params.geo.lat.toFixed(5)),
    lng: Number(params.geo.lng.toFixed(5)),
    isMajorHub: false,
    hasDepot: true,
    isDepotOnly: true,
    depotType,
    platformLengthM: 260,
    platformCount: 2,
    maxPlatformCount: 2,
    dailyDemand: 0,
    terrain: 'urban',
    unlocked: true,
    ...(depotType === 'krl' ? { krlOnly: true } : {}),
    stationPolicy: {
      allowedPassThrough:
        depotType === 'krl'
          ? ['commuter']
          : depotType === 'intercity'
            ? ['intercity', 'freight']
            : ['intercity', 'commuter', 'freight'],
      allowedStopping: [],
    },
  };

  workBundle.newStations[id] = newDepot;
  workBundle.stationLayouts[id] = {
    ...(workBundle.stationLayouts[id] ?? {}),
    depotMainlineMode: params.isDoubleTrackLead ? 'double' : 'auto',
    integratedDepot: {
      label: `${typePrefix.toUpperCase()} ${code}`,
      connectEnd: params.connectEnd ?? 'left',
      sidingLabels: Array.from({ length: sidingCount }, (_, i) => `D${i + 1}`),
      side: 'bottom',
      hasShed: params.hasShed ?? true,
    },
  };
  workState = {
    ...workState,
    stations: { ...workState.stations, [id]: newDepot },
  };

  let leadSegment: TrackSegment | null = null;
  let junctionNode: Station | null = null;

  if (params.autoConnectTarget) {
    let connectFromId: string | null = null;
    if (params.autoConnectTarget.kind === 'station') {
      if (workState.stations[params.autoConnectTarget.stationId]) {
        connectFromId = params.autoConnectTarget.stationId;
      }
    } else if (params.autoConnectTarget.kind === 'segment') {
      const splitRes = splitSegmentWithNode({
        state: workState,
        bundle: workBundle,
        segId: params.autoConnectTarget.segId,
        progress01: params.autoConnectTarget.progress01,
        geo: params.autoConnectTarget.geo,
        nodeKind: 'junction',
      });
      if (splitRes) {
        workState = splitRes.nextState;
        workBundle = splitRes.nextBundle;
        junctionNode = splitRes.newNode;
        connectFromId = splitRes.newNode.id;
      }
    }

    if (connectFromId && workState.stations[connectFromId]) {
      const fromSt = workState.stations[connectFromId];
      const leadAccessPolicy: SegmentAccessPolicy | undefined =
        depotType === 'krl'
          ? { allowedServices: ['commuter'], allowedDirection: 'both' }
          : depotType === 'intercity'
            ? { allowedServices: ['intercity', 'freight'], allowedDirection: 'both' }
            : undefined;
      leadSegment = buildCustomTrackSegment({
        id: `SEG_DEPO_${fromSt.code}_${code}_${suffix}`,
        fromSt,
        toSt: newDepot,
        waypoints: [],
        isDoubleTrack: params.isDoubleTrackLead ?? false,
        isElectrified: depotType !== 'intercity',
        maxSpeedKmh: params.leadMaxSpeedKmh ?? 50,
        grade: 'flat',
        curveTension: 0.45,
        accessPolicy: leadAccessPolicy,
      });
      workBundle.newSegments[leadSegment.id] = leadSegment;
      workState = {
        ...workState,
        segments: { ...workState.segments, [leadSegment.id]: leadSegment },
      };
    }
  }

  return {
    nextState: workState,
    nextBundle: workBundle,
    newDepot,
    leadSegment,
    junctionNode,
  };
}

/**
 * Transfers an entire Depo facility (config, type, sidings, shed, AND all stabled trainsets,
 * spare locomotives, and rescue units) cleanly from `fromStationId` to `toStationId`.
 */
export function transferDepotFacility(params: {
  state: GameState;
  bundle: MapOverrideBundle;
  fromStationId: string;
  toStationId: string;
}): {
  nextState: GameState;
  nextBundle: MapOverrideBundle;
} | null {
  const { state, bundle, fromStationId, toStationId } = params;
  if (fromStationId === toStationId) return null;
  const fromSt = state.stations[fromStationId];
  const toSt = state.stations[toStationId];
  if (!fromSt || !toSt || !fromSt.hasDepot) return null;

  const nextBundle = cloneMapOverrideBundle(bundle);
  const srcDepotLayout = nextBundle.stationLayouts[fromStationId]?.integratedDepot;
  const inheritedType: 'intercity' | 'krl' | 'mixed' =
    fromSt.depotType ?? (fromSt.krlOnly ? 'krl' : 'mixed');
  const nextDepotSpec: CustomIntegratedDepotSpec = srcDepotLayout
    ? {
        ...srcDepotLayout,
        label: `DEPO ${toSt.code}`,
      }
    : {
        label: `DEPO ${toSt.code}`,
        connectEnd: 'right',
        sidingLabels: ['D1', 'D2', 'D3', 'D4'],
        side: 'bottom',
        hasShed: true,
      };

  // Disable depot on source station
  if (nextBundle.newStations[fromStationId]) {
    nextBundle.newStations[fromStationId] = {
      ...nextBundle.newStations[fromStationId],
      hasDepot: false,
    };
  } else {
    nextBundle.stations[fromStationId] = {
      ...(nextBundle.stations[fromStationId] ?? {}),
      hasDepot: false,
    };
  }
  nextBundle.stationLayouts[fromStationId] = {
    ...(nextBundle.stationLayouts[fromStationId] ?? {}),
    integratedDepot: null,
  };

  // Enable depot on destination station
  if (nextBundle.newStations[toStationId]) {
    nextBundle.newStations[toStationId] = {
      ...nextBundle.newStations[toStationId],
      hasDepot: true,
      depotType: inheritedType,
    };
  } else {
    nextBundle.stations[toStationId] = {
      ...(nextBundle.stations[toStationId] ?? {}),
      hasDepot: true,
      depotType: inheritedType,
    };
  }
  nextBundle.stationLayouts[toStationId] = {
    ...(nextBundle.stationLayouts[toStationId] ?? {}),
    integratedDepot: nextDepotSpec,
  };

  const applied = applyMapOverridesToGameState(state, nextBundle);
  const migrated = migrateDepotAssets(applied, fromStationId, toStationId);
  return {
    nextState: {
      ...applied,
      ...migrated,
    },
    nextBundle,
  };
}

/**
 * Detaches an integrated Depo from `sourceStationId` into a freely movable Standalone Depo node
 * on the map, automatically building a connecting depot lead track (`sourceStationId <-> newDepot`)
 * and migrating stabled trainsets / locos / rescue units cleanly!
 */
export function detachDepotToStandalone(params: {
  state: GameState;
  bundle: MapOverrideBundle;
  sourceStationId: string;
  targetGeo?: { lat: number; lng: number };
  depotType?: 'intercity' | 'krl' | 'mixed';
  sidingCount?: number;
}): {
  nextState: GameState;
  nextBundle: MapOverrideBundle;
  newDepot: Station;
  leadSegment: TrackSegment;
} | null {
  const { state, bundle, sourceStationId } = params;
  const srcSt = state.stations[sourceStationId];
  if (!srcSt || srcSt.isDepotOnly) return null;

  const prevLayout = bundle.stationLayouts[sourceStationId]?.integratedDepot;
  const sideSign = prevLayout?.side === 'top' ? 1 : -1;
  const endSign = prevLayout?.connectEnd === 'left' ? -1 : 1;
  const targetGeo = params.targetGeo ?? {
    lat: Number((srcSt.lat + sideSign * 0.014).toFixed(5)),
    lng: Number((srcSt.lng + endSign * 0.016).toFixed(5)),
  };

  const resolvedType: 'intercity' | 'krl' | 'mixed' =
    params.depotType ??
    srcSt.depotType ??
    (['DP', 'MRI', 'BKD', 'BOO'].includes(srcSt.id) ? 'mixed' : 'intercity');
  const sidingCount = params.sidingCount ?? prevLayout?.sidingLabels?.length ?? 4;

  // 1. Disable integrated Depo on source station
  const workBundle = cloneMapOverrideBundle(bundle);
  if (workBundle.newStations[sourceStationId]) {
    workBundle.newStations[sourceStationId] = {
      ...workBundle.newStations[sourceStationId],
      hasDepot: false,
    };
  } else {
    workBundle.stations[sourceStationId] = {
      ...(workBundle.stations[sourceStationId] ?? {}),
      hasDepot: false,
    };
  }
  workBundle.stationLayouts[sourceStationId] = {
    ...(workBundle.stationLayouts[sourceStationId] ?? {}),
    integratedDepot: null,
  };
  const stateWithoutOldDepot = applyMapOverridesToGameState(state, workBundle);

  // 2. Spawn standalone Depo node & auto-connect lead track from source station
  const created = createStandaloneDepotNode({
    state: stateWithoutOldDepot,
    bundle: workBundle,
    geo: targetGeo,
    name: `Depo ${srcSt.name}`,
    code: `D${srcSt.code}`.slice(0, 5),
    depotType: resolvedType,
    sidingCount,
    hasShed: prevLayout?.hasShed ?? true,
    connectEnd: endSign > 0 ? 'left' : 'right',
    isDoubleTrackLead: false,
    leadMaxSpeedKmh: 50,
    autoConnectTarget: { kind: 'station', stationId: sourceStationId },
  });
  if (!created.leadSegment) return null;

  // 3. Migrate parked trainsets / homeDepotId / rescue units to the detached standalone Depo
  const migrated = migrateDepotAssets(created.nextState, sourceStationId, created.newDepot.id);
  return {
    nextState: {
      ...created.nextState,
      ...migrated,
    },
    nextBundle: created.nextBundle,
    newDepot: created.newDepot,
    leadSegment: created.leadSegment,
  };
}

/** Generates copy-pasteable TypeScript snippets for permanent manual patching if desired. */
export function exportMapOverridesAsTypeScriptSnippet(bundle: MapOverrideBundle): string {
  const lines: string[] = [
    '// === Indonesia Railway Manager Track Editor — Permanent Map Override Export ===',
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
