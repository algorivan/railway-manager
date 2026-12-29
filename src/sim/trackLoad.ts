import { getInterCityCorridorBundles, getRouteStopStationIds, getTrainAssignedRouteIds, isFreightTrainset } from './engine';
import { getServedRoutes } from './disruption';
import { hasExecutiveSeats } from './serviceClass';
import type { GameState, Route, RouteFinanceDay, RouteSchedule } from './types';

/** Chapter 7: kepadatan jalur, petak yang ditandai, dan ujian Jam Sibuk */

export const RUSH_TRIPS_TARGET = 20;
export const RUSH_MAX_DELAY_MIN = 5;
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

/** Jenis layanan sebuah relasi: barang, kelasnya, dan apakah berhenti di jalan */
function getServiceKind(state: GameState, route: Route): string {
  const trains = Object.values(state.trainsets).filter((t) => getTrainAssignedRouteIds(t).includes(route.id));
  if (route.serviceType === 'freight' || trains.some(isFreightTrainset)) return 'barang';
  const cls = trains.some(hasExecutiveSeats) ? 'eksekutif' : 'ekonomi';
  return `${cls}-${getRouteStopStationIds(route).length <= 2 ? 'langsung' : 'berhenti'}`;
}

/** Dua jenis layanan sama-sama menuntaskan trip kemarin atau hari ini di petak yang sama */
export function hasSharedTrack(state: GameState): boolean {
  const kindBySegment = new Map<string, string>();
  for (const route of getServedRoutes(state)) {
    if (!route.todayTrips && !dayOf(route, state.lastDailySettlementDay - 1)?.trips) continue;
    const kind = getServiceKind(state, route);
    for (const id of route.segmentIds) {
      const other = kindBySegment.get(id);
      if (other && other !== kind) return true;
      kindBySegment.set(id, kind);
    }
  }
  return false;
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
