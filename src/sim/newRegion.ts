import { hasEveryDaopAtStart, isNewRegionRoute, type CampaignState } from './campaign';
import { getDaopNumber, getOpenDaops } from './daop';
import { getInterCityCorridorBundles } from './engine';
import { canServiceStopAtStation } from './mapOverrides';
import { reachStations } from './networkReach';
import { JABODETABEK_RING_SEGMENT_IDS, isExpansionUnlocked } from './researchTree';
import type { GameState, Route } from './types';

export interface NewRegionTarget {
  daop: number;
  /** Koridor berikutnya yang harus dibeli menuju wilayah itu */
  segmentId: string;
  corridorTitle: string;
  /** Berapa koridor yang harus dibeli sampai wilayah itu terbuka */
  purchases: number;
}

/** Tiap pembelian tambahan menaikkan syarat jumlah kereta, jadi jalur sekali beli didahulukan */
const EXTRA_PURCHASE_WEIGHT_RP = 2_000_000_000;

const targetCache = new WeakMap<GameState['segments'], { key: string; target: NewRegionTarget | null }>();

/** Wilayah baru termurah dari jaringan pemain, dan koridor pertama ke sana */
export function getNearestNewRegion(state: GameState): NewRegionTarget | null {
  const known = state.campaign?.chapterStart?.daops ?? getOpenDaops(state);
  const ringOpen = isExpansionUnlocked(state, 'commuter_electrification');
  const key = `${known.join(',')}|${ringOpen}`;
  const cached = targetCache.get(state.segments);
  if (cached?.key === key) return cached.target;

  const target = findNearestNewRegion(state, known, ringOpen);
  targetCache.set(state.segments, { key, target });
  return target;
}

function findNearestNewRegion(state: GameState, known: number[], ringOpen: boolean): NewRegionTarget | null {
  const corridors = getInterCityCorridorBundles(state).filter(
    (c) =>
      !c.unlocked &&
      !c.isInactive &&
      (ringOpen || !c.segmentIds.some((id) => JABODETABEK_RING_SEGMENT_IDS.has(id)))
  );
  const newDaopOf = (stationIds: string[]): number | null => {
    for (const id of stationIds) {
      const station = state.stations[id];
      const daop = getDaopNumber(station);
      if (daop !== null && !known.includes(daop) && canServiceStopAtStation(station, 'intercity')) return daop;
    }
    return null;
  };

  // Seluruh stasiun sebuah koridor terbuka sekaligus, jadi langkahnya per koridor, bukan per petak
  type Reached = { cost: number; purchases: number; first: (typeof corridors)[number] | null };
  const reached = new Map<string, Reached>();
  for (const station of Object.values(state.stations)) {
    if (station.unlocked) reached.set(station.id, { cost: 0, purchases: 0, first: null });
  }
  let best: { cost: number; daop: number; purchases: number; first: (typeof corridors)[number] } | null = null;
  for (let changed = true; changed; ) {
    changed = false;
    for (const corridor of corridors) {
      const from = corridor.stationIds
        .map((id) => reached.get(id))
        .reduce<Reached | null>((low, r) => (r && (!low || r.cost < low.cost) ? r : low), null);
      if (!from) continue;
      const next: Reached = {
        cost: from.cost + corridor.totalUnlockCost + EXTRA_PURCHASE_WEIGHT_RP,
        purchases: from.purchases + 1,
        first: from.first ?? corridor,
      };
      if (best && next.cost >= best.cost) continue;
      const daop = newDaopOf(corridor.stationIds);
      if (daop !== null) {
        best = { cost: next.cost, purchases: next.purchases, daop, first: next.first! };
        changed = true;
        continue;
      }
      for (const id of corridor.stationIds) {
        if (next.cost < (reached.get(id)?.cost ?? Infinity)) {
          reached.set(id, next);
          changed = true;
        }
      }
    }
  }
  return best
    ? {
        daop: best.daop,
        segmentId: best.first.id,
        corridorTitle: best.first.title,
        purchases: best.purchases,
      }
    : null;
}

export function hasEnteredNewRegion(state: GameState): boolean {
  const start = state.campaign?.chapterStart;
  if (!start) return false;
  return hasEveryDaopAtStart(state.campaign!) || getOpenDaops(state).some((d) => !start.daops.includes(d));
}

/** Relasi penumpang menuju wilayah baru yang sedang aktif */
export function getNewRegionRoutes(state: GameState): Route[] {
  const campaign: CampaignState | undefined = state.campaign;
  if (!campaign) return [];
  return Object.values(state.routes).filter(
    (r) => r.active && r.serviceType !== 'commuter' && isNewRegionRoute(campaign, state.stations, r)
  );
}

const SUGGESTED_MIN_KM = 50;
const SUGGESTED_MAX_KM = 350;

/** Usulan relasi ke wilayah baru: dua stasiun paling ramai yang sudah tersambung */
export function getSuggestedRegionPair(state: GameState): { fromId: string; toId: string } | null {
  const known = state.campaign?.chapterStart?.daops;
  if (!known) return null;
  const everyDaop = hasEveryDaopAtStart(state.campaign!);
  const stops = Object.values(state.stations)
    .filter((s) => s.unlocked && !s.isJunctionNode && !s.isDepotOnly && canServiceStopAtStation(s, 'intercity'))
    .sort((a, b) => b.dailyDemand - a.dailyDemand || a.id.localeCompare(b.id));
  const isNew = (daop: number | null) => daop !== null && (everyDaop || !known.includes(daop));
  for (const to of stops.filter((s) => isNew(getDaopNumber(s))).slice(0, 5)) {
    const reach = reachStations(state.segments, [to.id], (seg) => (seg.unlocked ? seg.distanceKm : null));
    const from = stops.find((s) => {
      const daop = getDaopNumber(s);
      const km = reach.get(s.id)?.distanceKm ?? Infinity;
      return (
        daop !== null &&
        daop !== getDaopNumber(to) &&
        (everyDaop || known.includes(daop)) &&
        km >= SUGGESTED_MIN_KM &&
        km <= SUGGESTED_MAX_KM
      );
    });
    if (from) return { fromId: from.id, toId: to.id };
  }
  return null;
}
