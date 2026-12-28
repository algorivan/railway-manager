import { getTrainAssignedRouteIds } from './engine';
import { hasEconomySeats, hasExecutiveSeats } from './serviceClass';
import type { GameState, Route, RouteFinanceDay, ServiceClass, Trainset } from './types';

/**
 * Chapter 4: relasi ekonomi dan relasi eksekutif, perubahan tarif, dan okupansi hariannya.
 * Semua angka harian dibaca dari dailyFinance, jadi yang dinilai selalu hari yang sudah selesai.
 */

export const MARKET_MIN_TRAINS = 2;
export const MARKET_MIN_TRIPS = 4;
export const MARKET_MIN_LOAD_PCT = 70;
export const MARKET_STREAK_TARGET = 3;
export const FARE_MIN_CHANGE_PCT = 10;
export const FARE_STREAK_TARGET = 2;

export const CLASS_LABEL: Record<ServiceClass, string> = { economy: 'ekonomi', executive: 'eksekutif' };
const HAS_SEATS: Record<ServiceClass, (train: Trainset) => boolean> = {
  economy: hasEconomySeats,
  executive: hasExecutiveSeats,
};

const intercityRoutes = (state: GameState): Route[] =>
  Object.values(state.routes).filter((r) => r.active && r.serviceType !== 'commuter' && r.serviceType !== 'freight');

export function getClassTrains(state: GameState, cls: ServiceClass): Trainset[] {
  return Object.values(state.trainsets).filter(HAS_SEATS[cls]);
}

function getClassRouteIds(state: GameState, cls: ServiceClass): Set<string> {
  return new Set(getClassTrains(state, cls).flatMap(getTrainAssignedRouteIds));
}

export const isClassOnRoute = (state: GameState, routeId: string, cls: ServiceClass): boolean =>
  getClassTrains(state, cls).some((t) => getTrainAssignedRouteIds(t).includes(routeId));

const trainsOfClass = (day: RouteFinanceDay | undefined, cls: ServiceClass): number =>
  day?.classes?.[cls]?.trains ?? 0;

const loadOfClass = (day: RouteFinanceDay | undefined, cls: ServiceClass): number => day?.classes?.[cls]?.loadPct ?? 0;

/** Catatan hari kemarin. Kosong bila relasinya baru dibuat hari ini. */
export function getRouteYesterday(state: GameState, route: Route): RouteFinanceDay | undefined {
  const last = route.dailyFinance?.[route.dailyFinance.length - 1];
  return last?.day === state.lastDailySettlementDay - 1 ? last : undefined;
}

/** Berapa hari terakhir yang berturut-turut memenuhi syarat, dihitung mundur dari kemarin */
function countStreak(state: GameState, route: Route, isMet: (day: RouteFinanceDay) => boolean): number {
  const history = route.dailyFinance ?? [];
  let streak = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].day !== state.lastDailySettlementDay - 1 - streak || !isMet(history[i])) break;
    streak += 1;
  }
  return streak;
}

// ── Dua jenis penumpang ──────────────────────────────────────────────────

function isServedBy(state: GameState, route: Route, cls: ServiceClass): boolean {
  return Boolean(route.todayClasses?.[cls]?.trainIds.length) || trainsOfClass(getRouteYesterday(state, route), cls) > 0;
}

/** Satu relasi dilayani kereta ekonomi, dan relasi lain dilayani kereta eksekutif */
export function hasBothClassesRunning(state: GameState): boolean {
  const routes = intercityRoutes(state);
  const executive = routes.filter((r) => isServedBy(state, r, 'executive'));
  return routes.some((eco) => isServedBy(state, eco, 'economy') && executive.some((exec) => exec.id !== eco.id));
}

/** Relasi ini boleh diberi kereta eksekutif karena masih ada relasi ekonomi lain */
export function leavesEconomyRoute(state: GameState, routeId: string): boolean {
  return [...getClassRouteIds(state, 'economy')].some((id) => id !== routeId);
}

export type TwoClassStep = 'buy' | 'assign' | 'need_economy_route' | 'wait';

export function getTwoClassStep(state: GameState): TwoClassStep {
  if (getClassTrains(state, 'executive').length === 0) return 'buy';
  const executiveRoutes = getClassRouteIds(state, 'executive');
  if (executiveRoutes.size === 0) return 'assign';
  return [...executiveRoutes].some((id) => leavesEconomyRoute(state, id)) ? 'wait' : 'need_economy_route';
}

// ── Tarif yang pas ───────────────────────────────────────────────────────

export interface FareTrial {
  route: Route;
  /** Kelas yang tarifnya paling banyak berubah di antara yang dijual relasi ini */
  cls: ServiceClass;
  /** Dalam persen; negatif berarti turun */
  changePct: number;
  streak: number;
  /** Okupansi kelas itu kemarin; kosong selama hari penuh pertama setelah perubahan belum selesai */
  loadPct: number | null;
}

/** Relasi yang tarifnya diubah sejak chapter dimulai, dari yang paling dekat ke target */
export function getFareTrials(state: GameState): FareTrial[] {
  const changed = intercityRoutes(state).filter((r) => r.fareBefore && r.fareChangedDay !== undefined);
  if (changed.length === 0) return [];
  const classRoutes = {
    economy: getClassRouteIds(state, 'economy'),
    executive: getClassRouteIds(state, 'executive'),
  };
  return changed
    .flatMap((route) => {
      const changes = (['economy', 'executive'] as const)
        .filter((cls) => classRoutes[cls].has(route.id) && route.fareBefore![cls] > 0)
        .map((cls) => ({ cls, pct: Math.round((route.fares[cls] / route.fareBefore![cls] - 1) * 1000) / 10 }));
      if (changes.length === 0) return [];
      const { cls, pct: changePct } = changes.reduce((a, b) => (Math.abs(b.pct) > Math.abs(a.pct) ? b : a));
      const isFullDayAfter = (day: RouteFinanceDay) => day.day > route.fareChangedDay!;
      const yesterday = getRouteYesterday(state, route);
      return [
        {
          route,
          cls,
          changePct,
          streak:
            Math.abs(changePct) < FARE_MIN_CHANGE_PCT
              ? 0
              : countStreak(state, route, (d) => isFullDayAfter(d) && loadOfClass(d, cls) >= MARKET_MIN_LOAD_PCT),
          loadPct: yesterday && isFullDayAfter(yesterday) ? loadOfClass(yesterday, cls) : null,
        },
      ];
    })
    .sort((a, b) => b.streak - a.streak || Math.abs(b.changePct) - Math.abs(a.changePct));
}

/** Perubahannya sudah cukup besar dan kemarin tidak sepi: tinggal menunggu harinya lewat */
export const isFareTrialOnTrack = (trial: FareTrial | undefined): boolean =>
  trial !== undefined &&
  Math.abs(trial.changePct) >= FARE_MIN_CHANGE_PCT &&
  (trial.loadPct === null || trial.loadPct >= MARKET_MIN_LOAD_PCT);

// ── Ujian Dua Pasar ──────────────────────────────────────────────────────

export type MarketCheckId = 'trains' | 'trips' | 'load' | 'profit';

export interface MarketRoute {
  route: Route;
  cls: ServiceClass;
  streak: number;
  /** Catatan kemarin, kosong bila relasinya belum melewati satu hari penuh */
  yesterday: RouteFinanceDay | undefined;
  /** Syarat pertama yang belum terpenuhi kemarin */
  blocker: MarketCheckId | null;
}

function getDayBlocker(day: RouteFinanceDay | undefined, cls: ServiceClass): MarketCheckId | null {
  if (trainsOfClass(day, cls) < MARKET_MIN_TRAINS) return 'trains';
  if ((day!.trips ?? 0) < MARKET_MIN_TRIPS) return 'trips';
  if (loadOfClass(day, cls) < MARKET_MIN_LOAD_PCT) return 'load';
  return day!.revenue > day!.cost ? null : 'profit';
}

const BLOCKER_RANK: Record<MarketCheckId, number> = { trains: 0, trips: 1, load: 2, profit: 3 };

/** Dua relasi terdekat ke target di kelas ini; dua cukup karena pasangannya hanya memakai satu */
function getClosestRoutes(state: GameState, cls: ServiceClass): MarketRoute[] {
  const assigned = getClassRouteIds(state, cls);
  const rank = (m: MarketRoute) =>
    m.streak * 1000 +
    (m.blocker ? BLOCKER_RANK[m.blocker] : 4) * 100 +
    Math.min(99, trainsOfClass(m.yesterday, cls) * 10 + (m.yesterday?.trips ?? 0));
  return intercityRoutes(state)
    .filter((r) => assigned.has(r.id))
    .map((route): MarketRoute => {
      const yesterday = getRouteYesterday(state, route);
      return {
        route,
        cls,
        streak: countStreak(state, route, (d) => getDayBlocker(d, cls) === null),
        yesterday,
        blocker: getDayBlocker(yesterday, cls),
      };
    })
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, 2);
}

export interface MarketPair {
  economy: MarketRoute | null;
  executive: MarketRoute | null;
  streak: number;
}

/** Pasangan relasi ekonomi dan eksekutif yang paling dekat meluluskan ujian */
export function getMarketPair(state: GameState): MarketPair {
  const economy = getClosestRoutes(state, 'economy');
  const executive = getClosestRoutes(state, 'executive');
  let best: MarketPair | null = null;
  for (const exec of executive) {
    for (const eco of economy) {
      if (eco.route.id === exec.route.id) continue;
      const streak = Math.min(eco.streak, exec.streak);
      if (!best || streak > best.streak) best = { economy: eco, executive: exec, streak };
    }
  }
  return best ?? { economy: economy[0] ?? null, executive: executive[0] ?? null, streak: 0 };
}

/** Yang harus dibenahi di satu relasi, dalam satu kalimat; kosong bila kemarin sudah memenuhi syarat */
export function describeMarketBlocker(market: MarketRoute): string | null {
  const name = `${market.route.name} (${CLASS_LABEL[market.cls]})`;
  const day = market.yesterday;
  if (!day) return `${name} belum melewati satu hari penuh.`;
  switch (market.blocker) {
    case 'trains':
      return `${name} kemarin baru dilayani ${trainsOfClass(day, market.cls)} trainset ${CLASS_LABEL[market.cls]}, butuh ${MARKET_MIN_TRAINS}.`;
    case 'trips':
      return `${name} kemarin baru ${day.trips ?? 0} trip, butuh ${MARKET_MIN_TRIPS}.`;
    case 'load':
      return `Kursi ${CLASS_LABEL[market.cls]} ${market.route.name} kemarin terisi ${loadOfClass(day, market.cls)}%, butuh ${MARKET_MIN_LOAD_PCT}%. Turunkan tarif, kurangi jadwal, pendekkan rangkaian, atau pindah ke relasi yang lebih ramai.`;
    case 'profit':
      return `${name} kemarin rugi. Naikkan tarif atau pangkas rangkaiannya.`;
    default:
      return null;
  }
}
