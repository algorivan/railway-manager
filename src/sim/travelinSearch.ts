import { computeConsistMetrics, isCommuterRoute } from './economy';
import { computeDeDupedSubtripFares } from './fareMarket';
import {
  estimateRouteOneWayMinutes,
  evaluateRouteGapeka,
  formatMinutesWithDay,
  formatTrainServiceLabel,
  getRouteStopStationIds,
  getTrainAssignedRouteIds,
} from './engine';
import type { GameState, Route, RouteFares, Trainset } from './types';

export type TravelinClassKey = 'economy' | 'executive' | 'luxury';
export type TravelinClassFilter = 'all' | TravelinClassKey;

export interface TravelinFareOption {
  classKey: TravelinClassKey;
  classLabel: string;
  shortCode: 'EKO' | 'EKS' | 'LUX' | 'KRL';
  price: number;
  seatsTotal: number;
  available: boolean;
}

export interface TravelinTicketResult {
  id: string;
  routeId: string;
  routeName: string;
  routeColor: string;
  trainNumberLabel: string;
  direction: 1 | -1;
  tripNo: number;
  originId: string;
  originCode: string;
  originName: string;
  destId: string;
  destCode: string;
  destName: string;
  routeOriginCode: string;
  routeDestCode: string;
  departureMin: number;
  departureHHMM: string;
  arrivalMin: number;
  arrivalHHMM: string;
  durationMin: number;
  durationLabel: string;
  distanceKm: number;
  stopStations: Array<{ id: string; code: string; name: string }>;
  fareOptions: TravelinFareOption[];
  lowestPrice: number;
  hasAssignedTrain: boolean;
  assignedTrainId?: string;
  assignedTrainName?: string;
  hasDining: boolean;
  status: 'available' | 'no_train' | 'inactive';
  bookingCode: string;
  /** Relative fare position when multiple routes serve this origin-destination pair */
  pricePosition?: 'kompetitif' | 'standar' | 'premium';
}

export interface TravelinPopularPair {
  fromId: string;
  toId: string;
  fromCode: string;
  toCode: string;
  routeCount: number;
}

function formatDurationCompact(totalMin: number): string {
  const safe = Math.max(5, Math.round(totalMin));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}j`;
  return `${h}j ${m}m`;
}

function makeBookingCode(routeId: string, kaNum: number, originCode: string, destCode: string): string {
  const seed = `${routeId}_${kaNum}_${originCode}_${destCode}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'TR';
  let cur = Math.abs(hash);
  for (let i = 0; i < 4; i++) {
    out += alphabet[cur % alphabet.length];
    cur = Math.floor(cur / alphabet.length) + i * 7;
  }
  return out;
}

function computeSubtripFares(
  state: GameState,
  route: Route,
  lowIdx: number,
  highIdx: number,
  legDistKm: number
): RouteFares {
  return computeDeDupedSubtripFares(state, route, lowIdx, highIdx, legDistKm);
}

/**
 * Searches all player routes & GAPEKA schedules serving originId -> destId (including intermediate stops!),
 * returning KAI Access-style ticket options with live departure/arrival times and exact class fares.
 */
export function searchTravelinTickets(
  state: GameState,
  originId: string,
  destId: string,
  classFilter: TravelinClassFilter = 'all'
): TravelinTicketResult[] {
  if (!originId || !destId || originId === destId) return [];
  const origStation = state.stations[originId];
  const destStation = state.stations[destId];
  if (!origStation || !destStation) return [];

  const results: TravelinTicketResult[] = [];
  let nextSeqKaOdd = 1;

  for (const route of Object.values(state.routes)) {
    const audit = evaluateRouteGapeka(state, route);
    const blocks = audit.blocks;
    const blockCount = blocks.length;

    const idxOrigin = route.stationIds.indexOf(originId);
    const idxDest = route.stationIds.indexOf(destId);
    const stopSet = new Set(getRouteStopStationIds(route));

    const servesPair =
      idxOrigin !== -1 &&
      idxDest !== -1 &&
      idxOrigin !== idxDest &&
      stopSet.has(originId) &&
      stopSet.has(destId);

    if (!servesPair) {
      nextSeqKaOdd += blockCount * 2;
      continue;
    }

    const direction: 1 | -1 = idxOrigin < idxDest ? 1 : -1;
    const lowIdx = Math.min(idxOrigin, idxDest);
    const highIdx = Math.max(idxOrigin, idxDest);

    // Cumulative distances along the route for exact proportional GAPEKA timing
    const cumDist: number[] = [0];
    for (let i = 0; i < route.segmentIds.length; i++) {
      const segKm = state.segments[route.segmentIds[i]]?.distanceKm ?? 20;
      cumDist.push(cumDist[i] + segKm);
    }
    const totalRouteKm = Math.max(1, cumDist[cumDist.length - 1] || route.totalDistanceKm);
    const legDistKm = Math.max(1, Math.round(cumDist[highIdx] - cumDist[lowIdx]));

    const fracStart =
      direction === 1
        ? cumDist[idxOrigin] / totalRouteKm
        : (totalRouteKm - cumDist[idxOrigin]) / totalRouteKm;
    const fracEnd =
      direction === 1
        ? cumDist[idxDest] / totalRouteKm
        : (totalRouteKm - cumDist[idxDest]) / totalRouteKm;

    const oneWayMin = estimateRouteOneWayMinutes(route, state.stations);
    const legFares = computeSubtripFares(state, route, lowIdx, highIdx, legDistKm);

    // Build ordered stopping stations from origin -> dest
    const legStationIds =
      direction === 1
        ? route.stationIds.slice(idxOrigin, idxDest + 1)
        : route.stationIds.slice(idxDest, idxOrigin + 1).reverse();
    const stopStations = legStationIds
      .filter((sid) => stopSet.has(sid))
      .map((sid) => ({
        id: sid,
        code: state.stations[sid]?.code ?? sid,
        name: state.stations[sid]?.name ?? sid,
      }));

    const assignedTrains = Object.values(state.trainsets).filter((t) =>
      getTrainAssignedRouteIds(t).includes(route.id)
    );

    const routeOriginCode = state.stations[route.stationIds[0]]?.code ?? route.stationIds[0];
    const routeDestCode =
      state.stations[route.stationIds[route.stationIds.length - 1]]?.code ??
      route.stationIds[route.stationIds.length - 1];

    for (const block of blocks) {
      const kaOdd = nextSeqKaOdd;
      const kaEven = nextSeqKaOdd + 1;
      nextSeqKaOdd += 2;

      const kaNum = direction === 1 ? kaOdd : kaEven;
      const baseStartMin = direction === 1 ? block.outboundStartMin : block.returnStartMin;
      const departureMin = Math.round(baseStartMin + oneWayMin * fracStart);
      const arrivalMin = Math.max(departureMin + 5, Math.round(baseStartMin + oneWayMin * fracEnd));
      const durationMin = Math.max(5, arrivalMin - departureMin);

      const slotKey = `${direction === 1 ? 'out' : 'ret'}_${block.tripNo}`;
      const matchedTrain: Trainset | undefined =
        assignedTrains.find(
          (t) =>
            t.routeId === route.id &&
            (t.assignedSlotId === slotKey ||
              (!t.assignedSlotId && t.direction === direction && (t.currentTripNo ?? 1) === block.tripNo))
        ) ?? assignedTrains[0];

      // Determine seat availability per class from actual consist (or route defaults if unassigned)
      const isCommuter = isCommuterRoute(route);
      let ecoSeats = 0;
      let execSeats = 0;
      let luxSeats = 0;
      let commuterCap = 0;
      let hasDining = false;

      if (matchedTrain) {
        const m = computeConsistMetrics(matchedTrain.locoSpecId, matchedTrain.carriageSpecIds);
        ecoSeats = m.economySeats;
        execSeats = m.executiveSeats;
        luxSeats = m.luxurySeats;
        commuterCap = m.totalCommuterCapacity ?? m.economySeats;
        hasDining = m.hasDining;
      }

      const rawOptions: TravelinFareOption[] = isCommuter
        ? [
            {
              classKey: 'economy',
              classLabel: 'Komuter KRL',
              shortCode: 'KRL',
              price: Math.max(3_000, Math.round(route.fares.economy / 500) * 500),
              seatsTotal: commuterCap,
              available: true,
            },
          ]
        : [
            {
              classKey: 'economy',
              classLabel: 'Ekonomi',
              shortCode: 'EKO',
              price: legFares.economy,
              seatsTotal: ecoSeats,
              available: matchedTrain ? ecoSeats > 0 : true,
            },
            {
              classKey: 'executive',
              classLabel: 'Eksekutif',
              shortCode: 'EKS',
              price: legFares.executive,
              seatsTotal: execSeats,
              available: matchedTrain ? execSeats > 0 : true,
            },
            {
              classKey: 'luxury',
              classLabel: 'Luxury',
              shortCode: 'LUX',
              price: legFares.luxury,
              seatsTotal: luxSeats,
              available: matchedTrain ? luxSeats > 0 : false,
            },
          ];

      const activeOptions = rawOptions.filter((opt) => opt.available);
      const finalOptions = activeOptions.length > 0 ? activeOptions : rawOptions.slice(0, 2);

      if (classFilter !== 'all' && !finalOptions.some((opt) => opt.classKey === classFilter)) {
        continue;
      }

      const lowestPrice =
        classFilter !== 'all'
          ? (finalOptions.find((o) => o.classKey === classFilter)?.price ?? finalOptions[0].price)
          : Math.min(...finalOptions.map((o) => o.price));

      const status: TravelinTicketResult['status'] = !route.active
        ? 'inactive'
        : matchedTrain
          ? 'available'
          : 'no_train';

      results.push({
        id: `${route.id}_${direction}_${block.tripNo}_${originId}_${destId}`,
        routeId: route.id,
        routeName: route.name,
        routeColor: route.color,
        trainNumberLabel: isCommuter ? `KRL ${kaNum}` : `KA ${kaNum}`,
        direction,
        tripNo: block.tripNo,
        originId,
        originCode: origStation.code,
        originName: origStation.name,
        destId,
        destCode: destStation.code,
        destName: destStation.name,
        routeOriginCode,
        routeDestCode,
        departureMin,
        departureHHMM: formatMinutesWithDay(departureMin),
        arrivalMin,
        arrivalHHMM: formatMinutesWithDay(arrivalMin),
        durationMin,
        durationLabel: formatDurationCompact(durationMin),
        distanceKm: legDistKm,
        stopStations,
        fareOptions: finalOptions,
        lowestPrice,
        hasAssignedTrain: Boolean(matchedTrain),
        assignedTrainId: matchedTrain?.id,
        assignedTrainName: matchedTrain ? formatTrainServiceLabel(state, matchedTrain) : undefined,
        hasDining,
        status,
        bookingCode: makeBookingCode(route.id, kaNum, origStation.code, destStation.code),
      });
    }
  }

  results.sort((a, b) => (a.departureMin % 1440) - (b.departureMin % 1440));

  // Tag relative price position when multiple distinct routes compete on the same OD search
  const distinctRouteIds = new Set(results.map((r) => r.routeId));
  if (distinctRouteIds.size >= 2) {
    const avgPrice =
      results.reduce((sum, r) => sum + r.lowestPrice, 0) / Math.max(1, results.length);
    for (const item of results) {
      const ratio = avgPrice > 0 ? item.lowestPrice / avgPrice : 1;
      item.pricePosition = ratio <= 0.94 ? 'kompetitif' : ratio >= 1.08 ? 'premium' : 'standar';
    }
  }

  return results;
}

/** Suggests up to 4 quick-pick Origin -> Destination pairs from player's active routes (or starter corridor) */
export function getTravelinPopularPairs(state: GameState): TravelinPopularPair[] {
  const pairMap = new Map<string, TravelinPopularPair>();

  for (const route of Object.values(state.routes)) {
    if (route.stationIds.length < 2) continue;
    const fromId = route.stationIds[0];
    const toId = route.stationIds[route.stationIds.length - 1];
    const fromSt = state.stations[fromId];
    const toSt = state.stations[toId];
    if (!fromSt || !toSt) continue;

    for (const [a, b] of [
      [fromSt, toSt],
      [toSt, fromSt],
    ] as const) {
      const key = `${a.id}->${b.id}`;
      const existing = pairMap.get(key);
      if (existing) {
        existing.routeCount += 1;
      } else {
        pairMap.set(key, {
          fromId: a.id,
          toId: b.id,
          fromCode: a.code,
          toCode: b.code,
          routeCount: 1,
        });
      }
    }
  }

  if (pairMap.size > 0) {
    return Array.from(pairMap.values()).slice(0, 4);
  }

  if (state.company.homeStationId) return [];

  // Fallback starter corridor pairs if player hasn't created any routes yet
  const isWest = state.company.startingHub === 'west';
  const defaults = isWest
    ? [
        ['GMR', 'BD'],
        ['BD', 'GMR'],
      ]
    : [
        ['SGU', 'ML'],
        ['ML', 'SGU'],
      ];

  return defaults
    .filter(([a, b]) => state.stations[a] && state.stations[b])
    .map(([a, b]) => ({
      fromId: a,
      toId: b,
      fromCode: state.stations[a].code,
      toCode: state.stations[b].code,
      routeCount: 0,
    }));
}
