import { computeConsistMetrics } from './economy';
import type { GameState, Route, Trainset } from './types';

const LOW_FUEL_TANK_SHARE = 0.2;

export const litersPerRoundTrip = (train: Trainset, route: Route): number =>
  Math.ceil(
    computeConsistMetrics(
      train.locoSpecId,
      train.carriageSpecIds,
      300,
      train.carriageConfigs,
      train.secondaryLocoSpecId
    ).fuelPerKmL *
      route.totalDistanceKm *
      2
  );

/** Solar yang dipakai seluruh jadwal dalam sehari, dihitung dari trainset yang bertugas */
export function getDailyFuelNeedLiters(state: GameState): number {
  let liters = 0;
  const countedRouteIds = new Set<string>();
  for (const train of Object.values(state.trainsets)) {
    const route = train.routeId ? state.routes[train.routeId] : null;
    if (!route?.active || countedRouteIds.has(route.id)) continue;
    countedRouteIds.add(route.id);
    liters += litersPerRoundTrip(train, route) * (route.schedule?.tripsPerDay ?? 1);
  }
  return liters;
}

/** Solar depo menipis: di bawah 20% tangki dan tidak cukup untuk jadwal satu hari */
export function isDepotFuelLow(state: GameState): boolean {
  const { currentLiters, maxCapacityLiters } = state.fuel;
  if (currentLiters >= maxCapacityLiters * LOW_FUEL_TANK_SHARE) return false;
  return currentLiters < getDailyFuelNeedLiters(state);
}
