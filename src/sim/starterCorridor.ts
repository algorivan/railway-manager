import {
  CORRIDOR_UNLOCK_COST_MULT,
  addNews,
  addReputationEvent,
  estimateRouteOneWayMinutes,
  getDefaultRouteStops,
  staysClosedForCommuterRing,
  syncStaffQuotaToNeeds,
} from './engine';
import {
  STARTER_PACKAGE_MAX_RP_PER_KM,
  findStarterCorridorPath,
  getHomeStation,
} from './homeStations';
import { openConnectingTracks } from './mapOverrides';
import { getInfrastructureProjectCost } from './researchTree';
import type { GameState, Route } from './types';

export interface StarterCorridorOffer {
  destinationId: string;
  destinationName: string;
  recommended: boolean;
  stationIds: string[];
  segmentIds: string[];
  distanceKm: number;
  oneWayMin: number;
  basePriceRp: number;
  priceRp: number;
  /** Kas setelah koridor dibeli */
  cashAfterRp: number;
  canAfford: boolean;
}

function openStations(state: GameState, stationIds: string[]): GameState['stations'] {
  const stations = { ...state.stations };
  for (const id of stationIds) {
    if (stations[id] && !staysClosedForCommuterRing(state, id)) {
      stations[id] = { ...stations[id], unlocked: true };
    }
  }
  return stations;
}

/** Perkiraan waktu sekali jalan bila koridor ini dibuka, dengan pemberhentian bawaan */
function estimateOneWayMin(
  state: GameState,
  path: { stationIds: string[]; segmentIds: string[]; distanceKm: number }
): number {
  const stations = openStations(state, path.stationIds);
  const draft: Pick<Route, 'stationIds' | 'segmentIds' | 'totalDistanceKm' | 'stopStationIds'> = {
    stationIds: path.stationIds,
    segmentIds: path.segmentIds,
    totalDistanceKm: path.distanceKm,
    stopStationIds: getDefaultRouteStops({ stations }, path.stationIds),
  };
  return estimateRouteOneWayMinutes(draft as Route, stations, undefined, state.segments);
}

/** Pilihan koridor pertama dari stasiun awal; kosong setelah satu paket dibeli */
export function getStarterCorridorOffers(state: GameState): StarterCorridorOffer[] {
  const home = getHomeStation(state);
  if (!home || !state.campaign || state.campaign.starterPackage) return [];
  return home.destinationIds.flatMap((destinationId, index) => {
    const path = findStarterCorridorPath(state.segments, home.id, destinationId);
    if (!path) return [];
    const basePriceRp = getInfrastructureProjectCost(
      state,
      'corridor',
      path.segmentIds.reduce(
        (sum, id) => sum + (state.segments[id].unlocked ? 0 : state.segments[id].unlockCost * CORRIDOR_UNLOCK_COST_MULT),
        0
      )
    );
    const priceRp = Math.min(basePriceRp, Math.round(path.distanceKm * STARTER_PACKAGE_MAX_RP_PER_KM));
    return [
      {
        destinationId,
        destinationName: state.stations[destinationId]?.name ?? destinationId,
        recommended: index === 0,
        ...path,
        oneWayMin: estimateOneWayMin(state, path),
        basePriceRp,
        priceRp,
        cashAfterRp: state.cash - priceRp,
        canAfford: state.cash >= priceRp,
      },
    ];
  });
}

/** Beli paket koridor perdana: seluruh jalur ke kota tujuan terbuka dalam satu pembelian */
export function buyStarterCorridorAction(state: GameState, destinationId: string): GameState {
  const offer = getStarterCorridorOffers(state).find((o) => o.destinationId === destinationId);
  if (!offer || !offer.canAfford || !state.campaign) return state;
  const homeName = state.stations[offer.stationIds[0]]?.name ?? offer.stationIds[0];
  const title = `${homeName} – ${offer.destinationName}`;
  const segments = { ...state.segments };
  for (const id of offer.segmentIds) segments[id] = { ...segments[id], unlocked: true };
  const openCount = offer.stationIds.filter(
    (id) => !state.stations[id]?.isJunctionNode && !staysClosedForCommuterRing(state, id)
  ).length;

  const next: GameState = {
    ...state,
    cash: state.cash - offer.priceRp,
    reputation: Math.min(100, state.reputation + 2),
    reputationLog: addReputationEvent(
      state.reputationLog,
      state.simTimeSec,
      2,
      `Pembukaan koridor ${title}`,
      'expansion'
    ),
    ...openConnectingTracks({ segments, stations: openStations(state, offer.stationIds) }),
    campaign: {
      ...state.campaign,
      corridorsBought: state.campaign.corridorsBought + 1,
      starterPackage: {
        destinationId,
        stationIds: offer.stationIds,
        segmentIds: offer.segmentIds,
        distanceKm: offer.distanceKm,
        pricePaidRp: offer.priceRp,
      },
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Koridor terbuka: ${title}`,
      `${Math.round(offer.distanceKm)} km dan ${openCount} stasiun kini bisa dilayani keretamu.`,
      'good'
    ),
  };
  return { ...next, staff: syncStaffQuotaToNeeds(next) };
}
