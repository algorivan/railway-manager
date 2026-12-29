import { hasEveryDaopAtStart, isNewRegionRoute, type CampaignState } from './campaign';
import { getDaopNumber, getOpenDaops } from './daop';
import { findCheapestCorridorPath } from './corridorPath';
import { canServiceStopAtStation } from './mapOverrides';
import { reachStations } from './networkReach';
import { isExpansionUnlocked } from './researchTree';
import type { GameState, Route } from './types';

export interface NewRegionTarget {
  daop: number;
  /** Koridor berikutnya yang harus dibeli menuju wilayah itu */
  segmentId: string;
  corridorTitle: string;
  /** Berapa koridor yang harus dibeli sampai wilayah itu terbuka */
  purchases: number;
}

const targetCache = new WeakMap<GameState['segments'], { key: string; target: NewRegionTarget | null }>();

/** Wilayah baru termurah dari jaringan pemain, dan koridor pertama ke sana */
export function getNearestNewRegion(state: GameState): NewRegionTarget | null {
  const known = state.campaign?.chapterStart?.daops ?? getOpenDaops(state);
  const ringOpen = isExpansionUnlocked(state, 'commuter_electrification');
  const key = `${known.join(',')}|${ringOpen}`;
  const cached = targetCache.get(state.segments);
  if (cached?.key === key) return cached.target;

  const target = findNearestNewRegion(state, known);
  targetCache.set(state.segments, { key, target });
  return target;
}

function findNearestNewRegion(state: GameState, known: number[]): NewRegionTarget | null {
  const newDaopOf = (stationIds: string[]): number | null => {
    for (const id of stationIds) {
      const station = state.stations[id];
      const daop = getDaopNumber(station);
      if (daop !== null && !known.includes(daop) && canServiceStopAtStation(station, 'intercity')) return daop;
    }
    return null;
  };
  const path = findCheapestCorridorPath(state, (c) => newDaopOf(c.stationIds) !== null);
  if (!path) return null;
  const [first] = path.corridors;
  return {
    daop: newDaopOf(path.corridors.at(-1)!.stationIds)!,
    segmentId: first.id,
    corridorTitle: first.title,
    purchases: path.corridors.length,
  };
}

export function hasEnteredNewRegion(state: GameState): boolean {
  const start = state.campaign?.chapterStart;
  if (!start) return false;
  return hasEveryDaopAtStart(state.campaign!) || getOpenDaops(state).some((d) => !start.daops.includes(d));
}

/** Relasi penumpang menuju wilayah baru yang sedang aktif */
export function getNewRegionRoutes(state: GameState): Route[] {
  const campaign: CampaignState | undefined = state.campaign;
  if (!campaign) return [];
  return Object.values(state.routes).filter(
    (r) => r.active && r.serviceType !== 'commuter' && isNewRegionRoute(campaign, state.stations, r)
  );
}

const SUGGESTED_MIN_KM = 50;
const SUGGESTED_MAX_KM = 350;

/** Usulan relasi ke wilayah baru: dua stasiun paling ramai yang sudah tersambung */
export function getSuggestedRegionPair(state: GameState): { fromId: string; toId: string } | null {
  const known = state.campaign?.chapterStart?.daops;
  if (!known) return null;
  const everyDaop = hasEveryDaopAtStart(state.campaign!);
  const stops = Object.values(state.stations)
    .filter((s) => s.unlocked && !s.isJunctionNode && !s.isDepotOnly && canServiceStopAtStation(s, 'intercity'))
    .sort((a, b) => b.dailyDemand - a.dailyDemand || a.id.localeCompare(b.id));
  const isNew = (daop: number | null) => daop !== null && (everyDaop || !known.includes(daop));
  for (const to of stops.filter((s) => isNew(getDaopNumber(s))).slice(0, 5)) {
    const reach = reachStations(state.segments, [to.id], (seg) => (seg.unlocked ? seg.distanceKm : null));
    const from = stops.find((s) => {
      const daop = getDaopNumber(s);
      const km = reach.get(s.id)?.distanceKm ?? Infinity;
      return (
        daop !== null &&
        daop !== getDaopNumber(to) &&
        (everyDaop || known.includes(daop)) &&
        km >= SUGGESTED_MIN_KM &&
        km <= SUGGESTED_MAX_KM
      );
    });
    if (from) return { fromId: from.id, toId: to.id };
  }
  return null;
}
