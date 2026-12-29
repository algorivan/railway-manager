import type { GameState } from './types';

/**
 * Musim Lebaran: permintaan penumpang antarkota naik selama tujuh hari. Berkas ini tidak
 * mengimpor engine karena dipakai oleh perhitungan permintaan.
 */

export const HOLIDAY_DAYS = 7;
export const HOLIDAY_DEMAND_PCT = 160;
/** Musim berikutnya setelah Chapter 9 tuntas */
export const HOLIDAY_INTERVAL_DAYS = 30;

const DAY = 86_400;

export interface HolidaySeason {
  startDay: number;
  /** Hari terakhir permintaan naik */
  endDay: number;
  /** Diisi selama ujian Arus Mudik; musim biasa tidak dinilai */
  exam: { attempt: number; minReputation: number; isPassed: boolean } | null;
}

export const getGameDay = (state: Pick<GameState, 'simTimeSec'>): number => Math.floor(state.simTimeSec / DAY) + 1;

export function isHoliday(state: Pick<GameState, 'simTimeSec' | 'campaign'>): boolean {
  const season = state.campaign?.season;
  if (!season) return false;
  const today = getGameDay(state);
  return today >= season.startDay && today <= season.endDay;
}

/** Pengali permintaan penumpang antarkota hari ini */
export const getHolidayDemandMultiplier = (state: Pick<GameState, 'simTimeSec' | 'campaign'>): number =>
  isHoliday(state) ? HOLIDAY_DEMAND_PCT / 100 : 1;
