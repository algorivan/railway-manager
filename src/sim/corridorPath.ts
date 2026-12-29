import { getInterCityCorridorBundles, type CorridorBundle } from './engine';
import { JABODETABEK_RING_SEGMENT_IDS, isExpansionUnlocked } from './researchTree';
import type { GameState } from './types';

/** Tiap pembelian tambahan menaikkan syarat jumlah kereta, jadi jalur sekali beli didahulukan */
const EXTRA_PURCHASE_WEIGHT_RP = 2_000_000_000;

export interface CorridorPath {
  /** Koridor yang masih harus dibeli, urut dari jaringan pemain */
  corridors: CorridorBundle[];
  costRp: number;
}

/** Koridor yang belum dibeli dan boleh dibeli sekarang, tanpa lingkar komuter dan jalur mati */
function getBuyableCorridors(state: GameState): CorridorBundle[] {
  const ringOpen = isExpansionUnlocked(state, 'commuter_electrification');
  const isRing = (id: string) => JABODETABEK_RING_SEGMENT_IDS.has(state.segments[id]?.replacesSegmentId ?? id);
  return getInterCityCorridorBundles(state).filter(
    (c) => !c.unlocked && !c.isInactive && (ringOpen || !c.segmentIds.some(isRing))
  );
}

/**
 * Rangkaian koridor termurah dari jaringan pemain ke koridor pertama yang memenuhi `isTarget`.
 * Seluruh stasiun sebuah koridor terbuka sekaligus, jadi langkahnya per koridor, bukan per petak.
 */
export function findCheapestCorridorPath(
  state: GameState,
  isTarget: (corridor: CorridorBundle) => boolean,
  fromStationIds?: Iterable<string>
): CorridorPath | null {
  type Reached = { weight: number; path: CorridorBundle[] };
  const corridors = getBuyableCorridors(state);
  const reached = new Map<string, Reached>();
  const sources = fromStationIds ?? Object.values(state.stations).filter((s) => s.unlocked).map((s) => s.id);
  for (const id of sources) reached.set(id, { weight: 0, path: [] });
  let best: Reached | null = null;
  for (let changed = true; changed; ) {
    changed = false;
    for (const corridor of corridors) {
      const from = corridor.stationIds
        .map((id) => reached.get(id))
        .reduce<Reached | null>((low, r) => (r && (!low || r.weight < low.weight) ? r : low), null);
      if (!from) continue;
      const weight = from.weight + corridor.totalUnlockCost + EXTRA_PURCHASE_WEIGHT_RP;
      if (best && weight >= best.weight) continue;
      const next: Reached = { weight, path: [...from.path, corridor] };
      if (isTarget(corridor)) {
        best = next;
        changed = true;
        continue;
      }
      for (const id of corridor.stationIds) {
        if (weight < (reached.get(id)?.weight ?? Infinity)) {
          reached.set(id, next);
          changed = true;
        }
      }
    }
  }
  return best && { corridors: best.path, costRp: best.path.reduce((sum, c) => sum + c.totalUnlockCost, 0) };
}
