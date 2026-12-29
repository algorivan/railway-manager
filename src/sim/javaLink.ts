import { JAKARTA_IDS, SURABAYA_IDS, isJavaRoute } from './campaign';
import { findCheapestCorridorPath, type CorridorPath } from './corridorPath';
import { getDaopNumber } from './daop';
import { ensureBalaiYasaMap } from './facilities';
import { getHomeStationId } from './homeStations';
import { reachStations } from './networkReach';
import { getMissingResearch, isExpansionUnlocked, type ResearchNodeDef } from './researchTree';
import type { GameState, Route } from './types';

/** Chapter 5 dan 10: kota besar, pangkalan kedua, dan ujung-ujung jaringan Jawa */

export const WEST_END_ID = 'MER';
export const EAST_END_ID = 'BWI';
export const JAVA_TRIPS_TARGET = 4;

const isOpen = (state: GameState, ids: readonly string[]): boolean => ids.some((id) => state.stations[id]?.unlocked);

export const hasMetroCity = (state: GameState): boolean =>
  isOpen(state, JAKARTA_IDS) || isOpen(state, SURABAYA_IDS);

type Links = { hasJavaLink: boolean; west: boolean; east: boolean };
const linkCache = new WeakMap<GameState['segments'], Links>();

/** Stasiun yang tersambung ke Jakarta lewat rel terbuka; dihitung ulang hanya bila relnya berubah */
function getLinks(state: GameState): Links {
  const cached = linkCache.get(state.segments);
  if (cached) return cached;
  const reached = reachStations(
    state.segments,
    JAKARTA_IDS.filter((id) => state.stations[id]?.unlocked),
    (s) => (s.unlocked ? s.distanceKm : null)
  );
  const links: Links = {
    hasJavaLink: SURABAYA_IDS.some((id) => reached.has(id)),
    west: reached.has(WEST_END_ID),
    east: reached.has(EAST_END_ID),
  };
  linkCache.set(state.segments, links);
  return links;
}

export const isJavaLinked = (state: GameState): boolean => getLinks(state).hasJavaLink;
export const isWestEndLinked = (state: GameState): boolean => getLinks(state).west;
export const isEastEndLinked = (state: GameState): boolean => getLinks(state).east;

type PathCache = { hasRing: boolean; paths: Map<string, CorridorPath | null> };
const pathCache = new WeakMap<GameState['segments'], PathCache>();

/** Koridor termurah menuju salah satu stasiun tujuan, dari jaringan yang sudah terbuka */
function getPathTo(state: GameState, targetIds: readonly string[]): CorridorPath | null {
  const hasRing = isExpansionUnlocked(state, 'commuter_electrification');
  let cached = pathCache.get(state.segments);
  if (cached?.hasRing !== hasRing) pathCache.set(state.segments, (cached = { hasRing, paths: new Map() }));
  const byTarget = cached!.paths;
  const key = targetIds.join();
  if (!byTarget.has(key)) {
    byTarget.set(key, findCheapestCorridorPath(state, (c) => c.stationIds.some((id) => targetIds.includes(id))));
  }
  return byTarget.get(key)!;
}

/** Rel ke Merak keluar dari Jakarta lewat lingkar komuter, yang baru bisa dibeli setelah riset ini */
export const WEST_RESEARCH_ID = 'rd_jabodetabek_electrification';
export const getWestResearch = (state: GameState): ResearchNodeDef[] => getMissingResearch(state, WEST_RESEARCH_ID);

const LINK_GOALS = ['metro_city', 'coast_link', 'west_end', 'east_end'] as const;
export type LinkGoal = (typeof LINK_GOALS)[number];
export const isLinkGoal = (goalId: string | null): goalId is LinkGoal => LINK_GOALS.some((g) => g === goalId);

/** Jalur berikutnya yang harus dibeli untuk tujuan ini */
export function getLinkPath(state: GameState, goal: LinkGoal): CorridorPath | null {
  if (goal === 'west_end') return getPathTo(state, [WEST_END_ID]);
  if (goal === 'east_end') return getPathTo(state, [EAST_END_ID]);
  const missing = [JAKARTA_IDS, SURABAYA_IDS].filter((ids) => !isOpen(state, ids));
  if (missing.length === 0) return null;
  return (
    missing
      .map((ids) => getPathTo(state, ids))
      .filter((path) => path !== null)
      .sort((a, b) => a.costRp - b.costRp)[0] ?? null
  );
}

/** Unit penolong kedua atau Balai Yasa di luar Daop asal */
export function hasSecondBase(state: GameState): boolean {
  const home = getDaopNumber(state.stations[getHomeStationId(state)]);
  const isAway = (stationId: string) => {
    const daop = getDaopNumber(state.stations[stationId]);
    return daop !== null && daop !== home;
  };
  const units = Object.values(state.rescueUnits ?? {});
  return (
    (units.length >= 2 && units.some((u) => isAway(u.homeDepotStationId))) ||
    Object.values(ensureBalaiYasaMap(state)).some((b) => b.unlocked && isAway(b.stationId))
  );
}

/** Laba relasi sejak dibuat, dari angka yang sama dengan panel Rute */
export const getRouteNetRp = (r: Route): number =>
  r.totalRevenue -
  (r.totalFuelCost ?? 0) -
  (r.totalTrackAccessCost ?? 0) -
  (r.totalMaintenanceCost ?? 0) -
  (r.totalCompensationCost ?? 0);

export interface JavaRouteProgress {
  route: Route;
  trips: number;
  netRp: number;
}

/** Relasi Jakarta–Surabaya yang paling dekat meluluskan ujian */
export function getBestJavaRoute(state: GameState): JavaRouteProgress | null {
  const trips = state.campaign?.javaTrips ?? {};
  return (
    Object.values(state.routes)
      .filter((r) => r.active && isJavaRoute(r))
      .map((route) => ({ route, trips: trips[route.id] ?? 0, netRp: getRouteNetRp(route) }))
      .sort((a, b) => Number(b.netRp > 0) - Number(a.netRp > 0) || b.trips - a.trips)[0] ?? null
  );
}
