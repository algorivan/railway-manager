import { DAOP_COUNT } from './daop';
import { getServedDaops } from './disruption';
import type { GameState } from './types';

/** Chapter 10: relasi aktif di sembilan Daop dan ujian Satu Jawa */

export const UNION_DAYS = 7;
export const UNION_MIN_STARS = 4.5;
const UNION_MIN_REPUTATION = UNION_MIN_STARS * 20;

export function getUnservedDaops(state: GameState): number[] {
  const served = getServedDaops(state);
  return Array.from({ length: DAOP_COUNT }, (_, i) => i + 1).filter((daop) => !served.has(daop));
}

export type UnionBlocker = 'daops' | 'reputation';

export function getUnionBlocker(state: GameState): UnionBlocker | null {
  if (getUnservedDaops(state).length > 0) return 'daops';
  return state.reputation < UNION_MIN_REPUTATION ? 'reputation' : null;
}

/** Hitungan mulai dari hari ini, dan diulang setiap kali salah satu syaratnya lepas */
export function advanceUnion(state: GameState): GameState {
  const campaign = state.campaign!;
  const today = state.lastDailySettlementDay;
  if (campaign.unionFromDay !== undefined && getUnionBlocker(state) === null) return state;
  return campaign.unionFromDay === today + 1
    ? state
    : { ...state, campaign: { ...campaign, unionFromDay: today + 1 } };
}

/** Hari untung berturut-turut selama kedua syarat lain terjaga */
export function getUnionStreak(state: GameState): number {
  const from = state.campaign?.unionFromDay ?? Infinity;
  const history = state.finance.dailyHistory ?? [];
  let streak = 0;
  for (let i = history.length - 1; i >= 0 && history[i].day >= from && history[i].netProfit > 0; i--) streak += 1;
  return streak;
}
