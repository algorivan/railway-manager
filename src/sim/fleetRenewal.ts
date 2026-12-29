import { getServedRoutes } from './disruption';
import { getTrainAssignedRouteIds } from './engine';
import { RESEARCH_TREE_NODES, getResearchState } from './researchTree';
import type { DailyFinanceSnapshot, GameState, Route } from './types';

/** Chapter 8: traksi baru, armada lama, dan ujian Lebih Hemat */

/**
 * Dihitung sebagai bagian dari patokannya, bukan poin tetap: patokan yang diambil tepat setelah
 * menambah kereta sedang tinggi, lalu turun sendiri sampai 12 poin tanpa pemain berbuat apa-apa.
 */
export const LEAN_BOPO_DROP_PCT = 20;
export const LEAN_DAYS = 5;

/** Riset yang membuka lokomotif atau rangkaian listrik di luar generasi awal */
const TRACTION_NODES = RESEARCH_TREE_NODES.filter((n) => n.tier >= 1 && (n.unlocksLocos?.length ?? 0) > 0);
const NEW_TRACTION_IDS: ReadonlySet<string> = new Set(TRACTION_NODES.flatMap((n) => n.unlocksLocos!));

export const isNewTraction = (locoSpecId: string): boolean => NEW_TRACTION_IDS.has(locoSpecId);

export function hasNewTraction(state: GameState): boolean {
  const done = getResearchState(state).unlockedNodeIds;
  return TRACTION_NODES.some((n) => done.includes(n.id));
}

export const hasRenewedRoute = (state: GameState): boolean =>
  getServedRoutes(state).some((r) =>
    Object.values(state.trainsets).some(
      (t) => isNewTraction(t.locoSpecId) && getTrainAssignedRouteIds(t).includes(r.id)
    )
  );

/** Rangkaian bertenaga generasi awal dan tugasnya saat chapter dimulai */
export const listOldTrains = (state: GameState): Record<string, string[]> =>
  Object.fromEntries(
    Object.values(state.trainsets)
      .filter((t) => !isNewTraction(t.locoSpecId))
      .map((t) => [t.id, getTrainAssignedRouteIds(t)])
  );

/** Satu rangkaian lama dibongkar, ganti lokomotif, atau pindah tugas sejak chapter dimulai */
export function hasRetiredTrain(state: GameState): boolean {
  return Object.entries(state.campaign?.chapterStart?.oldTrains ?? {}).some(([id, routeIds]) => {
    const train = state.trainsets[id];
    if (!train || isNewTraction(train.locoSpecId)) return true;
    const now = getTrainAssignedRouteIds(train);
    return routeIds.length > 0 && !routeIds.every((r) => now.includes(r));
  });
}

export interface CostBaseline {
  bopoPct: number;
  trips: number;
}

function averageCost(history: readonly DailyFinanceSnapshot[]): CostBaseline | undefined {
  const days = history.slice(-LEAN_DAYS);
  if (days.length === 0) return undefined;
  const sum = (pick: (d: DailyFinanceSnapshot) => number) => days.reduce((total, d) => total + pick(d), 0);
  const revenue = sum((d) => d.revenue);
  return {
    bopoPct: revenue > 0 ? Math.round((sum((d) => d.cost) / revenue) * 100) : 100,
    trips: Math.floor(sum((d) => d.trips ?? 0) / days.length),
  };
}

/** Rata-rata lima hari terakhir sebelum chapter */
export const getCostBaseline = (state: GameState): CostBaseline | undefined =>
  averageCost(state.finance.dailyHistory ?? []);

export interface LeanProgress {
  targetBopo: number;
  minTrips: number;
  /** Hari penuh yang sudah lewat sejak chapter dimulai, paling banyak lima */
  days: number;
  /** Rata-rata hari-hari itu; kosong bila belum ada satu pun */
  average: CostBaseline | null;
  isPassed: boolean;
}

/** BOPO harian naik turun karena solar dan jadwal kereta jauh, jadi yang dinilai rata-rata lima hari */
export function getLeanProgress(state: GameState): LeanProgress | null {
  const start = state.campaign?.chapterStart;
  const baseline = start?.cost;
  if (!start || !baseline) return null;
  const history = (state.finance.dailyHistory ?? []).filter((d) => d.day > (start.day ?? 0));
  const average = averageCost(history) ?? null;
  const days = Math.min(history.length, LEAN_DAYS);
  const targetBopo = Math.round((baseline.bopoPct * (100 - LEAN_BOPO_DROP_PCT)) / 100);
  return {
    targetBopo,
    minTrips: baseline.trips,
    days,
    average,
    isPassed:
      days >= LEAN_DAYS && average !== null && average.bopoPct <= targetBopo && average.trips >= baseline.trips,
  };
}

export interface RouteCost {
  route: Route;
  bopoPct: number;
}

/** Relasi paling hemat dan paling boros dari lima hari terakhir, tanpa biaya kantor pusat */
export function getRouteCostRange(state: GameState): { cheapest: RouteCost; priciest: RouteCost } | null {
  const rows = getServedRoutes(state)
    .flatMap((route): RouteCost[] => {
      const days = (route.dailyFinance ?? []).slice(-LEAN_DAYS);
      const revenue = days.reduce((sum, d) => sum + d.revenue, 0);
      const cost = days.reduce((sum, d) => sum + d.cost, 0);
      return revenue > 0 ? [{ route, bopoPct: Math.round((cost / revenue) * 100) }] : [];
    })
    .sort((a, b) => a.bopoPct - b.bopoPct);
  return rows.length > 0 ? { cheapest: rows[0], priciest: rows[rows.length - 1] } : null;
}
