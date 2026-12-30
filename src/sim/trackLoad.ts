import { canServiceStopAtStation } from './mapOverrides';
import { findShortestUnlockedPath, getInterCityCorridorBundles } from './engine';
import { getServedRoutes } from './disruption';
import type { GameState, Route, RouteFinanceDay, RouteSchedule, TrackSegment } from './types';

/** Chapter 7: kepadatan jalur, petak yang ditandai, dan ujian Jam Sibuk */

export const RUSH_TRIPS_TARGET = 20;
/** Setara ambang tepat waktu di game */
export const RUSH_MAX_DELAY_MIN = 8;
export const RUSH_STREAK_TARGET = 3;

const dayOf = (route: Route, day: number): RouteFinanceDay | undefined => {
  const history = route.dailyFinance ?? [];
  for (let i = history.length - 1; i >= 0 && history[i].day >= day; i--) if (history[i].day === day) return history[i];
  return undefined;
};

export interface SegmentLoad {
  trips: number;
  delayMin: number;
}

/** Kereta yang melewati tiap petak pada satu hari, dari trip tuntas semua relasi */
export function getSegmentLoads(state: GameState, day: number): Map<string, SegmentLoad> {
  const loads = new Map<string, SegmentLoad>();
  for (const route of Object.values(state.routes)) {
    const record = dayOf(route, day);
    if (!record?.trips) continue;
    for (const id of new Set(route.segmentIds)) {
      const load = loads.get(id) ?? { trips: 0, delayMin: 0 };
      load.trips += record.trips;
      load.delayMin += record.delayMin ?? 0;
      loads.set(id, load);
    }
  }
  return loads;
}

// ── Cari sumbatan ────────────────────────────────────────────────────────

export interface TrackBottleneck {
  title: string;
  segmentIds: string[];
  /** Petak yang ditandai: petak tunggal terpanjang, atau petak tersibuk bila sudah ganda semua */
  segmentId: string;
  /** Kereta per hari di petak tersibuk koridor ini, dari hari kemarin */
  trips: number;
  avgDelayMin: number;
  singleCount: number;
}

const BOTTLENECK_LIMIT = 5;

/** Koridor milik pemain dari yang paling padat; jalur tunggal lebih cepat macet daripada jalur ganda */
export function getBottlenecks(state: GameState): TrackBottleneck[] {
  const loads = getSegmentLoads(state, state.lastDailySettlementDay - 1);
  return getInterCityCorridorBundles(state)
    .flatMap((corridor): Array<TrackBottleneck & { pressure: number }> => {
      const segments = corridor.segmentIds.map((id) => state.segments[id]).filter((s) => s?.unlocked);
      const tripsOf = (id: string) => loads.get(id)?.trips ?? 0;
      const busiest = [...segments].sort((a, b) => tripsOf(b.id) - tripsOf(a.id))[0];
      if (!busiest || tripsOf(busiest.id) === 0) return [];
      const singles = segments.filter((s) => !s.isDoubleTrack);
      const mark = [...singles].sort((a, b) => b.distanceKm - a.distanceKm)[0] ?? busiest;
      const load = loads.get(busiest.id)!;
      return [
        {
          title: corridor.title,
          segmentIds: segments.map((s) => s.id),
          segmentId: mark.id,
          trips: load.trips,
          avgDelayMin: load.delayMin / load.trips,
          singleCount: singles.length,
          pressure: load.trips * (singles.length > 0 ? 2 : 1),
        },
      ];
    })
    .sort((a, b) => b.pressure - a.pressure || a.title.localeCompare(b.title))
    .slice(0, BOTTLENECK_LIMIT)
    .map(({ pressure: _pressure, ...row }) => row);
}

/** Petak yang ditandai, beserta keadaannya saat itu, untuk mengenali perbaikan sesudahnya */
export interface MarkedTrack {
  title: string;
  segmentId: string;
  segmentIds: string[];
  doubleCount: number;
  schedules: Record<string, string>;
  /** Semua relasi yang sudah ada saat jalur pertama kali ditandai */
  routeIds?: string[];
}

const countDouble = (state: GameState, ids: readonly string[]): number =>
  ids.filter((id) => state.segments[id]?.isDoubleTrack).length;

const scheduleKey = (s: RouteSchedule | undefined): string =>
  s ? JSON.stringify([s.firstDepartureMin, s.returnDepartureMin, s.tripsPerDay, s.headwayMin, s.customTripBlocks ?? null]) : '';

const routesOn = (state: GameState, segmentIds: readonly string[]): Route[] =>
  getServedRoutes(state).filter((r) => r.segmentIds.some((id) => segmentIds.includes(id)));

export function markTrackAction(state: GameState, segmentId: string): GameState {
  const campaign = state.campaign;
  const row = getBottlenecks(state).find((b) => b.segmentId === segmentId);
  if (!campaign?.missionsOn || !row) return state;
  const marked: MarkedTrack = {
    title: row.title,
    segmentId,
    segmentIds: row.segmentIds,
    doubleCount: countDouble(state, row.segmentIds),
    schedules: Object.fromEntries(routesOn(state, row.segmentIds).map((r) => [r.id, scheduleKey(r.schedule)])),
    routeIds: campaign.markedTrack?.routeIds ?? Object.keys(state.routes),
  };
  return { ...state, campaign: { ...campaign, markedTrack: marked } };
}

/** Satu petaknya menjadi jalur ganda, atau jadwal kereta yang lewat sana diatur ulang */
export function hasRelievedTrack(state: GameState): boolean {
  const marked = state.campaign?.markedTrack;
  if (!marked) return false;
  if (countDouble(state, marked.segmentIds) > marked.doubleCount) return true;
  return Object.entries(marked.schedules).some(([id, key]) => {
    const route = state.routes[id];
    return route !== undefined && scheduleKey(route.schedule) !== key;
  });
}

// ── Berbagi rel ──────────────────────────────────────────────────────────

export const SHARE_TRIPS_TARGET = 4;

/** Relasi yang dibuka setelah jalurnya ditandai dan lewat di sana, yang tripnya paling banyak */
export function getSharedRoute(state: GameState): { route: Route; trips: number } | null {
  const marked = state.campaign?.markedTrack;
  if (!marked) return null;
  const known = new Set(marked.routeIds ?? Object.keys(marked.schedules));
  let best: { route: Route; trips: number } | null = null;
  for (const route of Object.values(state.routes)) {
    if (known.has(route.id) || !route.segmentIds.some((id) => marked.segmentIds.includes(id))) continue;
    const trips = (route.dailyFinance ?? []).reduce((sum, d) => sum + (d.trips ?? 0), route.todayTrips ?? 0);
    if (!best || trips > best.trips) best = { route, trips };
  }
  return best;
}

const SUGGESTED_MIN_KM = 50;
const SUGGESTED_MAX_KM = 350;

/** Usulan relasi baru: dua stasiun ramai yang belum berelasi langsung dan melewati jalur yang ditandai */
export function getSuggestedSharedPair(state: GameState): { fromId: string; toId: string } | null {
  const marked = state.campaign?.markedTrack;
  if (!marked) return null;
  const pairKey = (a: string, b: string) => [a, b].sort().join('|');
  const served = new Set(Object.values(state.routes).map((r) => pairKey(r.stationIds[0], r.stationIds.at(-1)!)));
  const stops = Object.values(state.stations)
    .filter((s) => s.unlocked && !s.isJunctionNode && !s.isDepotOnly && canServiceStopAtStation(s, 'intercity'))
    .sort((a, b) => b.dailyDemand - a.dailyDemand || a.id.localeCompare(b.id))
    .slice(0, 40);
  const pairs = stops
    .flatMap((from, i) => stops.slice(i + 1).map((to) => ({ from, to, demand: Math.min(from.dailyDemand, to.dailyDemand) })))
    .filter(({ from, to }) => !served.has(pairKey(from.id, to.id)))
    .sort((a, b) => b.demand - a.demand);
  for (const { from, to } of pairs) {
    const path = findShortestUnlockedPath(state, from.id, to.id, 'passenger');
    if (!path || path.distanceKm < SUGGESTED_MIN_KM || path.distanceKm > SUGGESTED_MAX_KM) continue;
    if (path.segmentIds.some((id) => marked.segmentIds.includes(id))) return { fromId: from.id, toId: to.id };
  }
  return null;
}

// ── Jam Sibuk ────────────────────────────────────────────────────────────

export interface RushHour {
  streak: number;
  /** Petak tersibuk kemarin */
  segmentId: string | null;
  trips: number;
  avgDelayMin: number;
}

const isRush = (load: SegmentLoad | undefined): boolean =>
  load !== undefined && load.trips >= RUSH_TRIPS_TARGET && load.delayMin / load.trips <= RUSH_MAX_DELAY_MIN;

/** Petak tunggal yang paling menahan persilangan, di relasi yang melewati petak ini: panjang dan ramai */
export function getTrackToWiden(state: GameState, segmentId: string): TrackSegment | null {
  const loads = getSegmentLoads(state, state.lastDailySettlementDay - 1);
  const pressure = (s: TrackSegment) => (loads.get(s.id)?.trips ?? 0) * s.distanceKm;
  return (
    routesOn(state, [segmentId])
      .flatMap((r) => r.segmentIds.map((id) => state.segments[id]))
      .filter((s) => s && !s.isDoubleTrack && s.doubleTrackCost > 0)
      .sort((a, b) => pressure(b) - pressure(a))[0] ?? null
  );
}

/** Petak yang perlu dilebarkan saat keretanya sudah cukup tetapi masih terlambat */
export function getRushTrackToWiden(state: GameState): TrackSegment | null {
  const { segmentId, trips, avgDelayMin } = getRushHour(state);
  return segmentId && trips >= RUSH_TRIPS_TARGET && avgDelayMin > RUSH_MAX_DELAY_MIN ? getTrackToWiden(state, segmentId) : null;
}

export function getRushHour(state: GameState): RushHour {
  const yesterday = state.lastDailySettlementDay - 1;
  const loads = getSegmentLoads(state, yesterday);
  let busiest: [string, SegmentLoad] | null = null;
  for (const entry of loads) if (!busiest || entry[1].trips > busiest[1].trips) busiest = entry;
  let alive = [...loads].filter(([, load]) => isRush(load)).map(([id]) => id);
  // Hari sebelum misi ujiannya aktif ikut dihitung; yang dinilai hasilnya, bukan kapan dimulai
  let streak = 0;
  while (alive.length > 0 && streak < RUSH_STREAK_TARGET) {
    streak += 1;
    const previous = getSegmentLoads(state, yesterday - streak);
    alive = alive.filter((id) => isRush(previous.get(id)));
  }
  return {
    streak,
    segmentId: busiest?.[0] ?? null,
    trips: busiest?.[1].trips ?? 0,
    avgDelayMin: busiest ? busiest[1].delayMin / busiest[1].trips : 0,
  };
}
