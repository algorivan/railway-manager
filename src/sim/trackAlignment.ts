import { resolveTraversalThroat } from '../game/stationEmplasemen2D';
import { getServiceZoneForbiddenTracks } from './facilities';
import { canServiceTraverseSegment } from './mapOverrides';
import { pickStraightestTrack } from './straightTrack';
import type { GameState, Route, TrackSegment, TrainServiceCategory } from './types';

type NetworkState = Pick<GameState, 'stations' | 'segments'>;
type RouteShape = Pick<Route, 'segmentIds' | 'serviceType'>;

const segmentPairCache = new WeakMap<GameState['segments'], Map<string, TrackSegment[]>>();

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Every segment that directly connects two stations. The map may lay several parallel ones. */
export function getSegmentsBetween(
  segments: GameState['segments'],
  stationA: string,
  stationB: string
): readonly TrackSegment[] {
  let pairs = segmentPairCache.get(segments);
  if (!pairs) {
    pairs = new Map();
    for (const seg of Object.values(segments)) {
      const key = pairKey(seg.fromId, seg.toId);
      const list = pairs.get(key);
      if (list) list.push(seg);
      else pairs.set(key, [seg]);
    }
    segmentPairCache.set(segments, pairs);
  }
  return pairs.get(pairKey(stationA, stationB)) ?? [];
}

function resolveAxisSign(
  state: NetworkState,
  stationId: string,
  neighbourId: string,
  movement: 'arriving' | 'departing',
  fallback: 1 | -1
): 1 | -1 {
  const seg = getSegmentsBetween(state.segments, stationId, neighbourId)[0];
  if (!seg) return fallback;
  return resolveTraversalThroat(state, stationId, seg.id, movement, false)?.travelAxisSign ?? fallback;
}

/**
 * Whether a train from `fromStId` enters `toStId` along `+axis` (+1) or `-axis` (-1) of its drawn station
 * layout. Read from the rendered throat, so the right-hand track is the one the player sees ahead.
 */
export function resolveApproachAxisSign(
  state: NetworkState,
  fromStId: string,
  toStId: string,
  fallbackDir: 1 | -1 = 1
): 1 | -1 {
  return resolveAxisSign(state, toStId, fromStId, 'arriving', fallbackDir);
}

/** Whether a train leaves `fromStId` for `toStId` along `+axis` (+1) or `-axis` (-1) of its drawn layout. */
export function resolveDepartureAxisSign(
  state: NetworkState,
  fromStId: string,
  toStId: string,
  fallbackDir: 1 | -1 = 1
): 1 | -1 {
  return resolveAxisSign(state, fromStId, toStId, 'departing', fallbackDir);
}

/**
 * Track on which a non-stopping train crosses `stationId` without swinging over a turnout and back.
 * Returns null when the train reverses there or changes level, where "straight through" has no meaning.
 */
export function resolveStraightThroughTrack(
  state: NetworkState,
  params: {
    stationId: string;
    incomingSegId: string;
    outgoingSegId: string;
    isKrl: boolean;
    route?: RouteShape | null;
    allowedTracks?: readonly number[];
    forbiddenTracks?: ReadonlySet<number>;
    tieBreakOrder?: readonly number[];
  }
): number | null {
  const { stationId, incomingSegId, outgoingSegId, isKrl, route } = params;
  if (incomingSegId === outgoingSegId) return null;
  const entry = resolveTraversalThroat(state, stationId, incomingSegId, 'arriving', isKrl, route);
  const exit = resolveTraversalThroat(state, stationId, outgoingSegId, 'departing', isKrl, route);
  if (!entry || !exit) return null;
  if (entry.travelAxisSign !== exit.travelAxisSign) return null;
  if (Boolean(entry.deck.isUpperDeck) !== Boolean(exit.deck.isUpperDeck)) return null;
  return pickStraightestTrack({
    lanes: entry.deck.lanes,
    entryAcross: entry.throatAcross,
    exitAcross: exit.throatAcross,
    allowedTracks: params.allowedTracks,
    forbiddenTracks: params.forbiddenTracks,
    tieBreakOrder: params.tieBreakOrder,
  });
}

interface NetworkPath {
  stationIds: string[];
  segmentIds: string[];
  distanceKm: number;
}

/** Sideways distance from the rail of `segId` to the nearest track this service may use at a route end. */
function terminalOffset(
  state: NetworkState,
  stationId: string,
  segId: string,
  movement: 'arriving' | 'departing',
  isKrl: boolean
): number {
  const throat = resolveTraversalThroat(state, stationId, segId, movement, isKrl);
  if (!throat) return 0;
  const forbidden = getServiceZoneForbiddenTracks(stationId, isKrl);
  const offsets = throat.deck.lanes
    .filter((l) => typeof l.trackNo === 'number' && !forbidden.has(l.trackNo))
    .map((l) => Math.abs(l.across - throat.throatAcross));
  return offsets.length > 0 ? Math.min(...offsets) : 0;
}

/** Sideways movement between two segments at a station, over the best track the service may use. */
function sidewaysTravel(
  state: NetworkState,
  stationId: string,
  fromSegId: string,
  toSegId: string,
  isKrl: boolean
): number {
  const entry = resolveTraversalThroat(state, stationId, fromSegId, 'arriving', isKrl);
  const exit = resolveTraversalThroat(state, stationId, toSegId, 'departing', isKrl);
  if (!entry || !exit) return 0;
  const forbidden = getServiceZoneForbiddenTracks(stationId, isKrl);
  const travels = entry.deck.lanes
    .filter((l) => typeof l.trackNo === 'number' && !forbidden.has(l.trackNo))
    .map((l) => Math.abs(l.across - entry.throatAcross) + Math.abs(l.across - exit.throatAcross));
  return travels.length > 0
    ? Math.min(...travels)
    : Math.abs(entry.throatAcross - exit.throatAcross);
}

/**
 * Chooses between parallel tracks along a path so the train changes tracks as little as possible.
 * Distance alone cannot tell them apart: east of Bekasi one track leads to the commuter side of the
 * station and the other to the intercity side. Returns the same `segmentIds` array when nothing changes.
 */
export function selectParallelTracks<P extends NetworkPath>(
  state: NetworkState,
  path: P | null,
  service: TrainServiceCategory | null
): P | null {
  if (!path || path.segmentIds.length === 0) return path;
  const { stationIds, segmentIds } = path;
  const isKrl = service === 'commuter';
  const optionsAt = segmentIds.map((segId, i) => {
    const current = state.segments[segId];
    if (!current) return [segId];
    const usable = getSegmentsBetween(state.segments, stationIds[i], stationIds[i + 1]).filter(
      (seg) =>
        seg.id === segId ||
        (seg.unlocked &&
          !segmentIds.includes(seg.id) &&
          (!service || canServiceTraverseSegment(seg, service, stationIds[i])))
    );
    const powered = usable.filter((seg) => seg.isElectrified);
    return (isKrl && powered.length > 0 ? powered : usable).map((seg) => seg.id);
  });
  if (optionsAt.every((options) => options.length < 2)) return path;

  // Shortest path over the options: a small distance term settles ties in favour of the shorter track
  const DISTANCE_WEIGHT = 1e-3;
  const last = segmentIds.length - 1;
  let costs = new Map<string, { cost: number; chosen: string[] }>();
  for (let i = 0; i <= last; i++) {
    const next = new Map<string, { cost: number; chosen: string[] }>();
    for (const segId of optionsAt[i]) {
      const own =
        (state.segments[segId]?.distanceKm ?? 0) * DISTANCE_WEIGHT +
        (i === last ? terminalOffset(state, stationIds[i + 1], segId, 'arriving', isKrl) : 0);
      if (i === 0) {
        const cost = own + terminalOffset(state, stationIds[0], segId, 'departing', isKrl);
        next.set(segId, { cost, chosen: [segId] });
        continue;
      }
      const mustCompare = optionsAt[i].length > 1 || optionsAt[i - 1].length > 1;
      for (const [prevId, prev] of costs) {
        // The return trip uses the same segments, so both directions count
        const shift = mustCompare
          ? sidewaysTravel(state, stationIds[i], prevId, segId, isKrl) +
            sidewaysTravel(state, stationIds[i], segId, prevId, isKrl)
          : 0;
        const cost = prev.cost + own + shift;
        if (cost < (next.get(segId)?.cost ?? Infinity)) {
          next.set(segId, { cost, chosen: [...prev.chosen, segId] });
        }
      }
    }
    costs = next;
  }
  const best = [...costs.values()].reduce((a, b) => (b.cost < a.cost ? b : a)).chosen;
  if (best.every((segId, i) => segId === segmentIds[i])) return path;
  const lengthOf = (ids: string[]) =>
    ids.reduce((sum, segId) => sum + (state.segments[segId]?.distanceKm ?? 0), 0);
  return {
    ...path,
    segmentIds: best,
    distanceKm: Number((path.distanceKm + lengthOf(best) - lengthOf(segmentIds)).toFixed(1)),
  };
}
