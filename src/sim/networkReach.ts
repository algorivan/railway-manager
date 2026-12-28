import type { TrackSegment } from './types';

export interface ReachedStation {
  /** Jumlah bobot dari stasiun sumber terdekat */
  cost: number;
  distanceKm: number;
  sourceId: string;
  /** Petak pertama yang belum terbuka di jalur ini; kosong bila seluruhnya sudah terbuka */
  firstLockedSegmentId: string | null;
}

/** Jalur termurah dari sekumpulan stasiun ke semua stasiun lain. `costOf` null berarti tidak boleh dilewati. */
export function reachStations(
  segments: Record<string, TrackSegment>,
  sourceIds: readonly string[],
  costOf: (segment: TrackSegment) => number | null
): Map<string, ReachedStation> {
  const adjacency = new Map<string, Array<{ segment: TrackSegment; cost: number }>>();
  for (const segment of Object.values(segments)) {
    const cost = costOf(segment);
    if (cost === null) continue;
    for (const id of [segment.fromId, segment.toId]) {
      const list = adjacency.get(id);
      if (list) list.push({ segment, cost });
      else adjacency.set(id, [{ segment, cost }]);
    }
  }

  const reached = new Map<string, ReachedStation>();
  for (const id of sourceIds) {
    reached.set(id, { cost: 0, distanceKm: 0, sourceId: id, firstLockedSegmentId: null });
  }
  const open = new Set(reached.keys());
  while (open.size > 0) {
    let currentId = '';
    let best = Infinity;
    for (const id of open) {
      const { cost } = reached.get(id)!;
      if (cost < best) {
        best = cost;
        currentId = id;
      }
    }
    open.delete(currentId);
    const current = reached.get(currentId)!;
    for (const { segment, cost } of adjacency.get(currentId) ?? []) {
      const nextId = segment.fromId === currentId ? segment.toId : segment.fromId;
      const nextCost = current.cost + cost;
      if (nextCost >= (reached.get(nextId)?.cost ?? Infinity)) continue;
      reached.set(nextId, {
        cost: nextCost,
        distanceKm: current.distanceKm + segment.distanceKm,
        sourceId: current.sourceId,
        firstLockedSegmentId: current.firstLockedSegmentId ?? (segment.unlocked ? null : segment.id),
      });
      open.add(nextId);
    }
  }
  return reached;
}
