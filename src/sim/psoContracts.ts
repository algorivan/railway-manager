import { isCampaignFeatureOpen } from './campaign';
import { CARRIAGE_CATALOG } from './javaData';
import { isCarriageUnlockedByResearch, isLocoUnlockedByResearch } from './researchTree';
import type { ContractConsistOrder, GameState, PsoContract } from './types';

/** PSO gagal: uang muka kembali ditambah denda 10% */
export const PSO_BREACH_REPAY_PCT = 110;
/** Jeda sebelum kontrak PSO yang gagal boleh diambil lagi */
export const PSO_RETRY_COOLDOWN_DAYS = 7;
/** Satu rangkaian menuntaskan PSO rute dalam 3–4 hari; tenggatnya dua kali lipat */
export const PSO_DEFAULT_DURATION_DAYS = 8;

/** Kontrak yang diajarkan tutorial: diterima sebelum sarananya diriset, jadi tenggatnya lebih panjang */
const TUTORIAL_PSO_ID = 'PSO_EKSPANSI_PERDANA';
const PSO_DURATION_OVERRIDES: Readonly<Record<string, number>> = { [TUTORIAL_PSO_ID]: 14 };

export function getPsoDurationDays(contract: Pick<PsoContract, 'id' | 'durationDays'>): number {
  return contract.durationDays ?? PSO_DURATION_OVERRIDES[contract.id] ?? PSO_DEFAULT_DURATION_DAYS;
}

export function getPsoBreachRepayRp(contract: Pick<PsoContract, 'upfrontGrant'>): number {
  return Math.round(((contract.upfrontGrant ?? 0) * PSO_BREACH_REPAY_PCT) / 100);
}

export interface PsoConditionItem {
  id: 'chapter' | 'stations' | 'rolling_stock' | 'cooldown';
  label: string;
  met: boolean;
}

function isOrderResearched(state: GameState, order: ContractConsistOrder): boolean {
  const hasRole = (...roles: string[]) =>
    Object.values(CARRIAGE_CATALOG).some(
      (spec) => roles.includes(spec.role) && isCarriageUnlockedByResearch(state, spec.id)
    );
  if (order.allowedLocoIds?.length && !order.allowedLocoIds.some((id) => isLocoUnlockedByResearch(state, id))) {
    return false;
  }
  if (order.minEconomyCars && !hasRole('economy')) return false;
  if (order.minExecutiveCars && !hasRole('executive')) return false;
  if (order.minLuxuryCars && !hasRole('luxury')) return false;
  if (order.requireDiningCar && !hasRole('dining', 'dining_power')) return false;
  return !order.requirePowerCar || hasRole('power', 'dining_power');
}

/**
 * Syarat menerima PSO. Karena tenggat langsung berjalan, kontrak yang belum mungkin
 * dimulai (stasiun terkunci atau sarana belum diriset) tidak boleh diterima.
 */
export function evaluatePsoConditions(
  state: GameState,
  contract: PsoContract
): { items: PsoConditionItem[]; canAccept: boolean } {
  const items: PsoConditionItem[] = [];
  const stationName = (id: string) => state.stations[id]?.name ?? id;
  if (!isCampaignFeatureOpen(state, 'contracts')) {
    items.push({ id: 'chapter', label: 'Tuntaskan Chapter 2', met: false });
  }
  if (!contract.anyRoute) {
    items.push({
      id: 'stations',
      label: `Stasiun ${stationName(contract.fromId)} dan ${stationName(contract.toId)} terbuka`,
      met: Boolean(state.stations[contract.fromId]?.unlocked && state.stations[contract.toId]?.unlocked),
    });
  }
  if (contract.consistOrder && contract.id !== TUTORIAL_PSO_ID) {
    items.push({
      id: 'rolling_stock',
      label: 'Sarana pesanan sudah diriset',
      met: isOrderResearched(state, contract.consistOrder),
    });
  }
  if (contract.failedAtDay !== undefined) {
    const retryDay = contract.failedAtDay + PSO_RETRY_COOLDOWN_DAYS;
    items.push({
      id: 'cooldown',
      label: `Bisa diambil lagi mulai Hari ${retryDay}`,
      met: Math.floor(state.simTimeSec / 86_400) + 1 >= retryDay,
    });
  }
  return { items, canAccept: items.every((item) => item.met) };
}

/** Ketentuan dikunci saat kontrak diterima, supaya perubahan aturan tidak mengubah kontrak berjalan */
export function startPsoContract(contract: PsoContract, currentDay: number): PsoContract {
  const { failedAtDay: _failedAtDay, ...rest } = contract;
  return {
    ...rest,
    active: true,
    completedTrips: 0,
    deadlineDay: currentDay + getPsoDurationDays(contract),
    breachRepayRp: getPsoBreachRepayRp(contract),
  };
}

/** Target dan batas waktu dalam satu frasa; selama tutorial hitungan harinya belum berjalan */
export function describePsoTarget(state: Pick<GameState, 'tutorialStep'>, contract: PsoContract): string {
  if (state.tutorialStep !== 'done') {
    return `${contract.targetTrips} trip dalam ${getPsoDurationDays(contract)} hari setelah tutorial`;
  }
  return `${contract.targetTrips} trip sampai Hari ${contract.deadlineDay}`;
}

/** Lewat tenggat? Kontrak dari simpanan lama tidak punya tenggat dan tidak pernah gagal. */
export function isPsoOverdue(contract: PsoContract, currentDay: number): boolean {
  return contract.active && contract.deadlineDay !== undefined && currentDay > contract.deadlineDay;
}

/** Tutup kontrak yang gagal; bisa diambil lagi sesudah jeda, dengan hitungan trip dari nol */
export function failPsoContract(contract: PsoContract, currentDay: number): void {
  contract.active = false;
  contract.completedTrips = 0;
  contract.failedAtDay = currentDay;
  delete contract.deadlineDay;
  delete contract.breachRepayRp;
}
