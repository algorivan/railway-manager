import { sortRoutesNewestFirst } from '../../sim/opsSystems';
import type { Route } from '../../sim/types';

export type AssignRouteSortKey = 'newest' | 'name' | 'distance' | 'assigned';

export type AssignRouteSortDir = 'asc' | 'desc';

export function sortAssignableRoutes(
  routes: Route[],
  assignedCountByRoute: Record<string, number>,
  sortBy: AssignRouteSortKey = 'newest',
  sortDir: AssignRouteSortDir = 'desc',
): Route[] {
  const newestOrdered = sortRoutesNewestFirst(routes);
  const newestRank = new Map<string, number>();
  newestOrdered.forEach((r, idx) => newestRank.set(r.id, idx));

  const factor = sortDir === 'asc' ? 1 : -1;
  return [...newestOrdered].sort((a, b) => {
    if (sortBy === 'newest') {
      // newestRank 0 = newest created; desc means newest first
      const ra = newestRank.get(a.id) ?? 0;
      const rb = newestRank.get(b.id) ?? 0;
      return sortDir === 'desc' ? ra - rb : rb - ra;
    }
    if (sortBy === 'name') {
      return a.name.localeCompare(b.name, 'id') * factor;
    }
    if (sortBy === 'distance') {
      if (a.totalDistanceKm !== b.totalDistanceKm) {
        return (a.totalDistanceKm - b.totalDistanceKm) * factor;
      }
      return (newestRank.get(a.id) ?? 0) - (newestRank.get(b.id) ?? 0);
    }
    const ca = assignedCountByRoute[a.id] ?? 0;
    const cb = assignedCountByRoute[b.id] ?? 0;
    if (ca !== cb) return (ca - cb) * factor;
    return (newestRank.get(a.id) ?? 0) - (newestRank.get(b.id) ?? 0);
  });
}
