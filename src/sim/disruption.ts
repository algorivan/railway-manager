import { DAOP_COUNT, getDaopNumber } from './daop';
import { addNews, getEligibleRescueDepotStations, getRouteStopStationIds, getTrainAssignedRouteIds, isFreightTrainset, triggerTrackHazardAction } from './engine';
import { getHomeStationId } from './homeStations';
import { reachStations } from './networkReach';
import type { GameState, Route, TrackHazard, Trainset } from './types';

/** Chapter 6: jangkauan unit penolong, kereta cadangan, latihan, dan ujian Badai */

export const RESCUE_REACH_KM = 240;
export const RESCUE_REACH_HOURS = 3;
export const STORM_HOUR = 15;
export const STORM_KEEP_PCT = 75;
/** Jarak hari antara ujian yang gagal dan badai berikutnya */
const STORM_RETRY_DAYS = 3;

const DAY = 86_400;
const getDay = (simSec: number): number => Math.floor(simSec / DAY) + 1;

export interface StormState {
  routeId: string;
  segmentId: string;
  hitDay: number;
  hazardId: string | null;
  /** Rata-rata trip relasi itu sebelum badai */
  baselineTrips: number | null;
  attempt: number;
  isPassed: boolean;
}

const isServed = (state: GameState, routeId: string): boolean =>
  Object.values(state.trainsets).some((t) => getTrainAssignedRouteIds(t).includes(routeId));

export function getServedRoutes(state: GameState): Route[] {
  return Object.values(state.routes).filter((r) => r.active && r.serviceType !== 'commuter' && isServed(state, r.id));
}

// ── Siaga di setiap wilayah ──────────────────────────────────────────────

/** Daop dengan relasi aktif, dan stasiun paling ramai yang dilayani di sana */
export function getServedDaops(state: GameState): Map<number, string> {
  const busiest = new Map<number, string>();
  for (const route of getServedRoutes(state)) {
    for (const id of getRouteStopStationIds(route)) {
      const station = state.stations[id];
      const daop = getDaopNumber(station);
      if (daop === null) continue;
      const current = busiest.get(daop);
      if (!current || station.dailyDemand > state.stations[current].dailyDemand) busiest.set(daop, id);
    }
  }
  return busiest;
}

export interface RescueCoverage {
  covered: number;
  total: number;
  /** Daop pertama dari barat yang belum terjangkau, dan depo yang bisa menjangkaunya */
  missing: { daop: number; depotId: string } | null;
}

/** Daop yang tidak bisa dijangkau dari depo mana pun yang sudah terbuka tidak ikut dihitung */
export function getRescueCoverage(state: GameState): RescueCoverage {
  const reachFrom = (ids: string[]) => reachStations(state.segments, ids, (s) => (s.unlocked ? s.distanceKm : null));
  const isNear = (reach: ReturnType<typeof reachFrom>, stationId: string) =>
    (reach.get(stationId)?.distanceKm ?? Infinity) <= RESCUE_REACH_KM;
  const units = reachFrom(Object.values(state.rescueUnits ?? {}).map((u) => u.homeDepotStationId));
  const served = getServedDaops(state);
  let covered = 0;
  let total = 0;
  let missing: RescueCoverage['missing'] = null;
  for (let daop = 1; daop <= DAOP_COUNT; daop++) {
    const stationId = served.get(daop);
    if (!stationId) continue;
    if (isNear(units, stationId)) {
      covered += 1;
      total += 1;
      continue;
    }
    const near = reachFrom([stationId]);
    const depots = getEligibleRescueDepotStations(state).filter((d) => isNear(near, d.id));
    if (depots.length === 0) continue;
    total += 1;
    const local = depots.find((d) => getDaopNumber(d) === daop) ?? depots[0];
    missing ??= { daop, depotId: local.id };
  }
  return { covered, total, missing };
}

// ── Kereta cadangan ──────────────────────────────────────────────────────

export const getSpareTrains = (state: GameState): Trainset[] =>
  Object.values(state.trainsets).filter(
    (t) =>
      !isFreightTrainset(t) &&
      getTrainAssignedRouteIds(t).length === 0 &&
      t.status !== 'maintenance' &&
      t.status !== 'breakdown'
  );

// ── Gangguan ─────────────────────────────────────────────────────────────

const tripsOn = (route: Route, day: number): number =>
  route.dailyFinance?.find((d) => d.day === day)?.trips ?? 0;

/** Rata-rata trip harian tiga hari terakhir sebelum `day`, dari hari yang tercatat saja */
export function getAverageTrips(route: Route, day: number): number {
  const recent = (route.dailyFinance ?? []).filter((d) => d.day < day && d.day >= day - 3);
  return recent.length ? recent.reduce((sum, d) => sum + (d.trips ?? 0), 0) / recent.length : 0;
}

export function getBusiestRoute(state: GameState): Route | null {
  const today = getDay(state.simTimeSec);
  return (
    getServedRoutes(state)
      .map((route) => ({ route, trips: getAverageTrips(route, today) }))
      .sort((a, b) => b.trips - a.trips || a.route.id.localeCompare(b.route.id))[0]?.route ?? null
  );
}

export const getActiveHazards = (state: GameState): TrackHazard[] =>
  Object.values(state.trackHazards ?? {}).filter((h) => !h.resolved);

export const countRescues = (state: GameState): number =>
  Object.values(state.rescueUnits ?? {}).reduce((sum, u) => sum + u.rescuesCompleted, 0);

export const hasFinishedDrill = (state: GameState): boolean =>
  countRescues(state) > (state.campaign?.chapterStart?.rescues ?? 0);

const midSegmentId = (route: Route): string => route.segmentIds[Math.floor(route.segmentIds.length / 2)];

/** Latihan butuh satu gangguan; dibuat hanya bila sedang tidak ada yang bisa ditangani */
export function startDrill(state: GameState): GameState {
  const hasIncident =
    getActiveHazards(state).length > 0 || Object.values(state.trainsets).some((t) => t.status === 'breakdown');
  const route = hasIncident || hasFinishedDrill(state) ? null : getBusiestRoute(state);
  return route ? triggerTrackHazardAction(state, 'crossing_vehicle', midSegmentId(route)) : state;
}

function planStorm(state: GameState, hitDay: number, attempt: number): GameState {
  const route = getBusiestRoute(state);
  if (!route) return state;
  const segmentId = midSegmentId(route);
  const storm: StormState = {
    routeId: route.id,
    segmentId,
    hitDay,
    hazardId: null,
    baselineTrips: null,
    attempt,
    isPassed: false,
  };
  return {
    ...state,
    campaign: { ...state.campaign!, storm },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Peringatan badai di ${route.name}`,
      `Hujan lebat diperkirakan datang Hari ${hitDay} pukul ${STORM_HOUR}.00. Siapkan unit penolong.`,
      'alert'
    ),
  };
}

const withStorm = (state: GameState, storm: StormState): GameState => ({
  ...state,
  campaign: { ...state.campaign!, storm },
});

/** Memajukan ujian Badai: umumkan, picu longsor, lalu nilai hari berikutnya */
export function advanceStorm(state: GameState): GameState {
  const today = getDay(state.simTimeSec);
  const storm = state.campaign?.storm;
  if (!storm) return planStorm(state, today + 1, 1);
  if (storm.isPassed) return state;
  const route = state.routes[storm.routeId];
  if (!route?.active || !isServed(state, route.id)) return planStorm(state, today + 1, storm.attempt);

  if (storm.hazardId === null) {
    if (state.simTimeSec < (storm.hitDay - 1) * DAY + STORM_HOUR * 3600) return state;
    const segmentId = route.segmentIds.includes(storm.segmentId) ? storm.segmentId : midSegmentId(route);
    const hit = triggerTrackHazardAction(state, 'landslide', segmentId);
    const hazardId = Object.keys(hit.trackHazards!).find((id) => !state.trackHazards?.[id]) ?? null;
    if (!hazardId) return state;
    return withStorm(hit, {
      ...storm,
      segmentId,
      hitDay: today,
      hazardId,
      baselineTrips: getAverageTrips(route, today),
    });
  }

  const judgedDay = storm.hitDay + 1;
  if (state.lastDailySettlementDay <= judgedDay) return state;
  if (tripsOn(route, judgedDay) >= getStormTarget(storm)) return withStorm(state, { ...storm, isPassed: true });
  // Badai berikutnya menunggu longsor yang lama bersih
  if (state.trackHazards?.[storm.hazardId] && !state.trackHazards[storm.hazardId].resolved) return state;
  return planStorm(state, Math.max(today + 1, judgedDay + STORM_RETRY_DAYS), storm.attempt + 1);
}

/** Trip minimal sehari setelah badai */
export const getStormTarget = (storm: StormState): number =>
  Math.max(1, Math.ceil(((storm.baselineTrips ?? 0) * STORM_KEEP_PCT) / 100 - 1e-9));

/** Depo untuk unit berikutnya: yang diminta misi, atau undefined bila tidak ada */
export function getSuggestedRescueDepot(state: GameState): string | undefined {
  const goalId = state.campaign?.goalId;
  if (goalId === 'rescue_reach') return getRescueCoverage(state).missing?.depotId;
  if (goalId !== 'second_base') return undefined;
  const home = getDaopNumber(state.stations[getHomeStationId(state)]);
  return getEligibleRescueDepotStations(state).find((d) => ![null, home].includes(getDaopNumber(d)))?.id;
}
