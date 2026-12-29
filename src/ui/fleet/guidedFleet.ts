import { getSharedRoute } from '../../sim/trackLoad';
import { isNewRegionRoute } from '../../sim/campaign';
import { getGuideStep } from '../../sim/campaignGoals';
import { getTwoClassStep, leavesEconomyRoute } from '../../sim/classMarket';
import { STARTER_CONSIST } from '../../sim/homeStations';
import { isCarriageUnlockedByResearch } from '../../sim/researchTree';
import { hasExecutiveSeats } from '../../sim/serviceClass';
import type { GameState, Route, Trainset } from '../../sim/types';

/** Sengaja pendek: di relasi antarwilayah, tiga kereta eksekutif sulit terisi 70% */
const EXECUTIVE_CONSIST: readonly string[] = ['K1_GEN1', 'K1_GEN1', 'P_POWER'];

/** Susunan awal perakit: hanya gerbong yang sudah bisa dibeli */
export function getDefaultConsist(game: GameState | null): string[] {
  if (game?.campaign?.goalId === 'two_classes') {
    return getTwoClassStep(game) === 'buy' ? [...EXECUTIVE_CONSIST] : [...STARTER_CONSIST];
  }
  return isCarriageUnlockedByResearch(game, 'K1_EXEC')
    ? ['K3_STD', 'K3_STD', 'K1_EXEC', 'P_POWER']
    : [...STARTER_CONSIST];
}

/** Langkah misi yang meminta pemain menugaskan trainset */
export function isAssignGoal(game: GameState): boolean {
  const goalId = game.campaign?.goalId;
  return (
    goalId === 'assign_train' ||
    goalId === 'second_train' ||
    ((goalId === 'region_trips' || goalId === 'share_track' || goalId === 'two_classes') && getGuideStep(game) === 'second_train')
  );
}

/** Kartu trainset yang belum bertugas langsung terbuka di bagian penugasan */
export function opensOnAssign(game: GameState): boolean {
  return game.tutorialStep === 6 || game.tutorialStep === 10 || isAssignGoal(game);
}

/**
 * Chapter 3 meminta kereta di relasi wilayah baru. Chapter 4 meminta kereta eksekutif di relasi
 * yang bukan satu-satunya relasi ekonomi.
 */
export function isGuidedRoute(game: GameState, route: Route, train: Trainset): boolean {
  if (game.campaign?.goalId === 'two_classes' && hasExecutiveSeats(train)) return leavesEconomyRoute(game, route.id);
  if (game.campaign?.goalId === 'share_track') return getSharedRoute(game)?.route.id === route.id;
  return (
    game.campaign?.goalId !== 'region_trips' || isNewRegionRoute(game.campaign, game.stations, route)
  );
}
