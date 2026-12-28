import { resolveTraversalThroat } from '../game/stationEmplasemen2D';
import { pickStraightestTrack } from './straightTrack';
import type { GameState, Route, TrackSegment } from './types';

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
