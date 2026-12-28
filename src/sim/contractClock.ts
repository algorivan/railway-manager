import { ensureFreightContracts } from './freight';
import { ensureGovCoopState } from './govContracts';
import type { ContractOffer, GameState } from './types';

/**
 * Hitungan hari kontrak (surat MoU, MoU, PSO, kargo) berhenti selama permainan ditutup.
 * Kereta tetap berjalan dan tripnya tetap dihitung, tetapi tidak ada yang hangus atau gagal.
 */
export function pauseContractClock(state: GameState): GameState {
  return { ...state, govCoop: { ...ensureGovCoopState(state), contractsPaused: true } };
}

/** Lanjutkan hitungan: sisa hari sama seperti saat pemain pergi */
export function resumeContractClock(state: GameState, pausedAtSimSec: number): GameState {
  const gov = ensureGovCoopState(state);
  delete gov.contractsPaused;
  const daysAway = Math.floor(state.simTimeSec / 86_400) - Math.floor(pausedAtSimSec / 86_400);
  if (daysAway <= 0) return { ...state, govCoop: gov };

  const shift = (day: number | undefined) => (day === undefined ? undefined : day + daysAway);
  const shiftOffer = (offer: ContractOffer): ContractOffer => ({
    ...offer,
    expiresAtDay: offer.expiresAtDay + daysAway,
  });
  for (const letter of Object.values(gov.letters)) {
    if (letter.status === 'open') letter.expiresAtDay += daysAway;
  }
  for (const contract of Object.values(gov.contracts)) {
    if (contract.status !== 'active') continue;
    contract.activationDeadlineDay = shift(contract.activationDeadlineDay);
    contract.contractEndDay = shift(contract.contractEndDay);
  }
  const psoContracts = { ...state.psoContracts };
  for (const [id, contract] of Object.entries(psoContracts)) {
    if (contract.active && contract.deadlineDay !== undefined) {
      psoContracts[id] = { ...contract, deadlineDay: contract.deadlineDay + daysAway };
    } else if (contract.offer && !contract.completed) {
      psoContracts[id] = { ...contract, offer: shiftOffer(contract.offer) };
    }
  }
  const freightContracts = { ...state.freightContracts };
  for (const [id, contract] of Object.entries(ensureFreightContracts(state))) {
    if (contract.status === 'active') {
      freightContracts[id] = { ...contract, deadlineDay: shift(contract.deadlineDay) };
    } else if (contract.status === 'available' && contract.offer) {
      freightContracts[id] = { ...contract, offer: shiftOffer(contract.offer) };
    }
  }
  return { ...state, govCoop: gov, psoContracts, freightContracts };
}

/** Benar pada pergantian hari ketika sisa hari kontrak turun menjadi satu atau nol */
export function isDeadlineNear(
  deadlineDay: number | undefined,
  previousDay: number,
  currentDay: number
): boolean {
  return (
    deadlineDay !== undefined &&
    deadlineDay - previousDay > 1 &&
    deadlineDay - currentDay <= 1 &&
    deadlineDay >= currentDay
  );
}
