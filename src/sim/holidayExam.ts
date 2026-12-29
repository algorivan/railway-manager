import { getServedRoutes } from './disruption';
import { addNews, evaluateTrainMaintenance, getRouteDepartureTimeSlots, getTrainAssignedRouteIds } from './engine';
import { computeConsistMetrics } from './economy';
import {
  HOLIDAY_DAYS,
  HOLIDAY_DEMAND_PCT,
  HOLIDAY_INTERVAL_DAYS,
  getGameDay,
  type HolidaySeason,
} from './holidaySeason';
import type { DailyFinanceSnapshot, GameState, Route, RouteSchedule, TrackSegment, Trainset } from './types';
import { getRushHour, getTrackToWiden } from './trackLoad';

/** Chapter 9: ramalan, kesiapan armada, jadwal tambahan, dan ujian Arus Mudik */

export const HOLIDAY_PASSENGER_PCT = 130;
/**
 * Trip tambahan per hari yang harus benar-benar jalan. Tanpa ini ujiannya bisa lulus dengan diam,
 * karena permintaan yang naik mengisi kursi kosong dengan sendirinya.
 */
export const HOLIDAY_EXTRA_TRIPS = 2;
/** Empat bintang; pemain yang mulai lebih rendah cukup bertahan di nilai awalnya */
export const HOLIDAY_MIN_REPUTATION = 80;
const HOLIDAY_NOTICE_DAYS = 2;
const HOLIDAY_RETRY_DAYS = 3;
const BASELINE_DAYS = 5;

export interface TrafficBaseline {
  passengers: number;
  trips: number;
  departures: number;
}

const average = (days: readonly DailyFinanceSnapshot[], pick: (d: DailyFinanceSnapshot) => number): number =>
  days.length ? days.reduce((sum, d) => sum + pick(d), 0) / days.length : 0;

const slotCache = new WeakMap<RouteSchedule, number>();

/** Keberangkatan terjadwal per hari di semua relasi yang punya kereta */
export function countDailyDepartures(state: GameState): number {
  return getServedRoutes(state).reduce((sum, route) => {
    let count = slotCache.get(route.schedule);
    if (count === undefined) slotCache.set(route.schedule, (count = getRouteDepartureTimeSlots(state, route.id).length));
    return sum + count;
  }, 0);
}

/** Hari biasa: rata-rata lima hari terakhir sebelum chapter */
export function getTrafficBaseline(state: GameState): TrafficBaseline {
  const days = (state.finance.dailyHistory ?? []).filter((d) => d.passengers !== undefined).slice(-BASELINE_DAYS);
  return {
    passengers: Math.round(average(days, (d) => d.passengers ?? 0)),
    trips: Math.floor(average(days, (d) => d.trips ?? 0)),
    departures: countDailyDepartures(state),
  };
}

// ── Hitung kebutuhan ─────────────────────────────────────────────────────

export interface HolidayForecast {
  route: Route;
  /** Kursi terisi di hari biasa dan ramalannya saat Lebaran, dalam persen */
  loadPct: number;
  forecastPct: number;
  /** Tambahan kursi per hari supaya tidak ada yang tertinggal */
  shortSeats: number;
}

function getLoadPct(route: Route): number | null {
  const loads = (route.dailyFinance ?? [])
    .slice(-3)
    .flatMap((d) => Object.values(d.classes ?? {}).map((c) => c.loadPct));
  return loads.length ? loads.reduce((sum, l) => sum + l, 0) / loads.length : null;
}

/** Kursi yang ditawarkan relasi ini per hari, dari trip tiga hari terakhir */
function getDailySeats(state: GameState, route: Route): number {
  const trains = Object.values(state.trainsets).filter((t) => getTrainAssignedRouteIds(t).includes(route.id));
  const days = (route.dailyFinance ?? []).slice(-3);
  if (trains.length === 0 || days.length === 0) return 0;
  const seats = trains.reduce((sum, t) => sum + computeConsistMetrics(t.locoSpecId, t.carriageSpecIds).totalSeats, 0);
  return ((seats / trains.length) * days.reduce((sum, d) => sum + (d.trips ?? 0), 0)) / days.length;
}

/**
 * Ramalan per relasi, dari yang paling banyak kekurangan kursi. Bukan menurut persennya: relasi
 * pendek yang penuh hanya butuh sedikit kursi tambahan.
 */
export function getHolidayForecast(state: GameState): HolidayForecast[] {
  return getServedRoutes(state)
    .flatMap((route): HolidayForecast[] => {
      const load = route.serviceType === 'freight' ? null : getLoadPct(route);
      if (load === null) return [];
      const forecast = (load * HOLIDAY_DEMAND_PCT) / 100;
      return [
        {
          route,
          loadPct: Math.round(load),
          forecastPct: Math.round(forecast),
          shortSeats: Math.round((Math.max(0, forecast - 100) / 100) * getDailySeats(state, route)),
        },
      ];
    })
    .sort((a, b) => b.shortSeats - a.shortSeats || b.forecastPct - a.forecastPct);
}

// ── Semua siap jalan ─────────────────────────────────────────────────────

export const getOverdueTrains = (state: GameState): Trainset[] =>
  Object.values(state.trainsets).filter(
    (t) => getTrainAssignedRouteIds(t).length > 0 && evaluateTrainMaintenance(t, state.simTimeSec).isOverdue
  );

// ── Kereta tambahan ──────────────────────────────────────────────────────

/** Sepersepuluh lebih banyak daripada saat chapter dimulai, minimal dua kali pulang-pergi */
export function getDepartureTarget(state: GameState): number {
  const start = state.campaign?.chapterStart?.traffic?.departures ?? 0;
  return start + Math.max(4, Math.ceil(start / 10));
}

// ── Arus Mudik ───────────────────────────────────────────────────────────

const withSeason = (state: GameState, season: HolidaySeason): GameState => ({
  ...state,
  campaign: { ...state.campaign!, season },
});

function planSeason(state: GameState, startDay: number, exam: HolidaySeason['exam']): GameState {
  const endDay = startDay + HOLIDAY_DAYS - 1;
  return withSeason(
    {
      ...state,
      newsLog: addNews(
        state.newsLog,
        state.simTimeSec,
        `Musim Lebaran Hari ${startDay} sampai ${endDay}`,
        `Permintaan penumpang antarkota naik ${HOLIDAY_DEMAND_PCT - 100}%. Siapkan kereta dan jadwal tambahan.`,
        'info'
      ),
    },
    { startDay, endDay, exam }
  );
}

export interface HolidayProgress {
  daysDone: number;
  passengers: number;
  targetPassengers: number;
  tripsPerDay: number;
  minTrips: number;
}

export function getHolidayProgress(state: GameState): HolidayProgress | null {
  const season = state.campaign?.season;
  const baseline = state.campaign?.chapterStart?.traffic;
  if (!season || !baseline) return null;
  const days = (state.finance.dailyHistory ?? []).filter((d) => d.day >= season.startDay && d.day <= season.endDay);
  return {
    daysDone: days.length,
    passengers: days.reduce((sum, d) => sum + (d.passengers ?? 0), 0),
    targetPassengers: Math.ceil((baseline.passengers * HOLIDAY_DAYS * HOLIDAY_PASSENGER_PCT) / 100),
    tripsPerDay: Math.floor(average(days, (d) => d.trips ?? 0)),
    minTrips: baseline.trips + HOLIDAY_EXTRA_TRIPS,
  };
}

const HELD_DELAY_MIN = 3;

/**
 * Petak tunggal yang menahan trip tambahan. Bila keretanya kemarin terlambat dan jumlah tripnya
 * kurang, menambah kereta lagi hanya memperpanjang antrean persilangan.
 */
export function getHoldingTrack(state: GameState): TrackSegment | null {
  const progress = getHolidayProgress(state);
  const yesterday = (state.finance.dailyHistory ?? []).at(-1);
  if (!progress || !yesterday || (yesterday.trips ?? 0) >= progress.minTrips) return null;
  const { segmentId, avgDelayMin } = getRushHour(state);
  return segmentId && avgDelayMin > HELD_DELAY_MIN ? getTrackToWiden(state, segmentId) : null;
}

/** Memajukan ujian Arus Mudik: umumkan musimnya, lalu nilai setelah hari ketujuh ditutup */
export function advanceHolidayExam(state: GameState): GameState {
  const today = getGameDay(state);
  const season = state.campaign?.season;
  const minReputation = Math.min(HOLIDAY_MIN_REPUTATION, Math.floor(state.reputation));
  if (!season?.exam) return planSeason(state, today + HOLIDAY_NOTICE_DAYS, { attempt: 1, minReputation, isPassed: false });
  if (season.exam.isPassed || state.lastDailySettlementDay <= season.endDay) return state;
  const progress = getHolidayProgress(state)!;
  const isPassed =
    progress.passengers >= progress.targetPassengers &&
    progress.tripsPerDay >= progress.minTrips &&
    state.reputation >= season.exam.minReputation;
  return isPassed
    ? withSeason(state, { ...season, exam: { ...season.exam, isPassed } })
    : planSeason(state, today + HOLIDAY_RETRY_DAYS, {
        attempt: season.exam.attempt + 1,
        minReputation: season.exam.minReputation,
        isPassed: false,
      });
}

/** Setelah Chapter 9 tuntas, musimnya datang lagi secara berkala tanpa dinilai */
export function repeatHoliday(state: GameState): GameState {
  const season = state.campaign?.season;
  const today = getGameDay(state);
  return season && today >= season.endDay + HOLIDAY_INTERVAL_DAYS
    ? planSeason(state, today + HOLIDAY_NOTICE_DAYS, null)
    : state;
}
