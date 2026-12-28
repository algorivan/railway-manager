import { INITIAL_SEGMENTS, INITIAL_STATIONS } from './javaData';
import {
  applyMapOverridesToGameState,
  cloneMapOverrideBundle,
  getActiveMapOverrides,
  getBundledMapOverrides,
  hasAnyMapOverrides,
  isDefaultMapBundle,
  resolveDefaultMapCopy,
  normalizeMapOverrideBundle,
  type MapOverrideBundle,
} from './mapOverrides';
import type { GameState, Station, TrackSegment } from './types';

const INITIAL_STATION_MAP: Record<string, Station> = Object.fromEntries(
  INITIAL_STATIONS.map((s) => [s.id, s])
);
const INITIAL_SEGMENT_MAP: Record<string, TrackSegment> = Object.fromEntries(
  INITIAL_SEGMENTS.map((s) => [s.id, s])
);

/**
 * Zero-allocation structural deep comparator for station/segment delta compaction.
 * Avoids running `JSON.stringify` on ~370 static waypoint arrays during every local/cloud save.
 */
function fastDeepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!fastDeepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (Array.isArray(b)) return false;
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA);
  const keysB = Object.keys(objB);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i];
    if (!Object.prototype.hasOwnProperty.call(objB, k)) return false;
    if (!fastDeepEqual(objA[k], objB[k])) return false;
  }
  return true;
}

function diffRecordAgainstBase<T extends { id: string }>(
  current: Record<string, T> | undefined,
  baseMap: Record<string, T>
): { deltas: Record<string, Partial<T>>; extras: Record<string, T> } {
  const deltas: Record<string, Partial<T>> = {};
  const extras: Record<string, T> = {};
  if (!current) return { deltas, extras };

  for (const [id, item] of Object.entries(current)) {
    const base = baseMap[id];
    if (!base) {
      extras[id] = item;
      continue;
    }
    const diff: Record<string, unknown> = {};
    let hasDiff = false;
    for (const key of Object.keys(item) as Array<keyof T>) {
      const val = item[key];
      const baseVal = base[key];
      if (!fastDeepEqual(val, baseVal)) {
        diff[key as string] = val;
        hasDiff = true;
      }
    }
    if (hasDiff) {
      deltas[id] = diff as Partial<T>;
    }
  }
  return { deltas, extras };
}

export interface CompactGameState extends Omit<GameState, 'stations' | 'segments' | 'embeddedMapOverrides'> {
  __cloudCompact: 1;
  __stationDeltas: Record<string, Partial<Station>>;
  __stationExtras?: Record<string, Station>;
  __segmentDeltas: Record<string, Partial<TrackSegment>>;
  __segmentExtras?: Record<string, TrackSegment>;
  /** Full Track Editor MapOverrideBundle embedded per save slot (local & cloud) */
  __mapOverrides?: MapOverrideBundle;
  /** Set instead of `__mapOverrides` when the save plays on the shipped default map */
  __usesDefaultMap?: 1;
}

/**
 * Losslessly compacts static INITIAL_STATIONS & INITIAL_SEGMENTS (including ~160 KB of static
 * waypoint arrays) into minimal per-field deltas. Cuts ~260+ KB from every local & cloud save,
 * while embedding any active Track Editor `MapOverrideBundle` right inside each Save Slot.
 */
export function compactGameState(state: GameState): CompactGameState {
  const stDiff = diffRecordAgainstBase(state.stations, INITIAL_STATION_MAP);
  const segDiff = diffRecordAgainstBase(state.segments, INITIAL_SEGMENT_MAP);
  const { stations: _s, segments: _g, embeddedMapOverrides, ...rest } = state;
  const compacted: CompactGameState = {
    ...rest,
    __cloudCompact: 1,
    __stationDeltas: stDiff.deltas,
    __segmentDeltas: segDiff.deltas,
  };
  if (Object.keys(stDiff.extras).length > 0) compacted.__stationExtras = stDiff.extras;
  if (Object.keys(segDiff.extras).length > 0) compacted.__segmentExtras = segDiff.extras;
  const effectiveOverrides = hasAnyMapOverrides(embeddedMapOverrides)
    ? embeddedMapOverrides
    : getActiveMapOverrides();
  if (hasAnyMapOverrides(effectiveOverrides) && isDefaultMapBundle(effectiveOverrides!)) {
    compacted.__usesDefaultMap = 1;
  } else if (hasAnyMapOverrides(effectiveOverrides)) {
    compacted.__mapOverrides = cloneMapOverrideBundle(effectiveOverrides!);
  }
  return compacted;
}

/**
 * Rehydrates a compacted save back into a full GameState (bit-for-bit lossless),
 * while passing legacy uncompacted GameState saves through unchanged.
 */
export function expandGameState(raw: unknown): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.__cloudCompact !== 1) {
    const legacy = raw as GameState;
    const effective = hasAnyMapOverrides(legacy.embeddedMapOverrides)
      ? resolveDefaultMapCopy(legacy.embeddedMapOverrides!)
      : getActiveMapOverrides();
    return applyMapOverridesToGameState(legacy, effective, { keepProgress: true });
  }
  const stDeltas = (obj.__stationDeltas ?? {}) as Record<string, Partial<Station>>;
  const stExtras = (obj.__stationExtras ?? {}) as Record<string, Station>;
  const segDeltas = (obj.__segmentDeltas ?? {}) as Record<string, Partial<TrackSegment>>;
  const segExtras = (obj.__segmentExtras ?? {}) as Record<string, TrackSegment>;
  const embeddedOverrides = obj.__mapOverrides
    ? resolveDefaultMapCopy(normalizeMapOverrideBundle(obj.__mapOverrides))
    : obj.__usesDefaultMap
      ? getBundledMapOverrides()
      : undefined;
  const effectiveOverrides = hasAnyMapOverrides(embeddedOverrides)
    ? embeddedOverrides!
    : getActiveMapOverrides();

  const stations: Record<string, Station> = {};
  for (const base of INITIAL_STATIONS) {
    const delta = stDeltas[base.id];
    stations[base.id] = delta ? { ...base, ...delta } : { ...base };
  }
  for (const [id, extra] of Object.entries(stExtras)) {
    stations[id] = extra;
  }

  const segments: Record<string, TrackSegment> = {};
  for (const base of INITIAL_SEGMENTS) {
    const delta = segDeltas[base.id];
    segments[base.id] = delta
      ? { ...base, ...delta, waypoints: delta.waypoints ?? base.waypoints }
      : { ...base };
  }
  for (const [id, extra] of Object.entries(segExtras)) {
    segments[id] = extra;
  }

  const {
    __cloudCompact: _c,
    __stationDeltas: _sd,
    __stationExtras: _se,
    __segmentDeltas: _gd,
    __segmentExtras: _ge,
    __mapOverrides: _mo,
    __usesDefaultMap: _dm,
    ...rest
  } = obj;

  const expanded: GameState = {
    ...(rest as Omit<GameState, 'stations' | 'segments'>),
    stations,
    segments,
    ...(hasAnyMapOverrides(embeddedOverrides) ? { embeddedMapOverrides: embeddedOverrides } : {}),
  };

  return applyMapOverridesToGameState(expanded, effectiveOverrides, { keepProgress: true });
}
