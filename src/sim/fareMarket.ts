import { CARRIAGE_CATALOG } from './javaData';
import type { GameState, Route, RouteFares, Station } from './types';

export type SeatClassKey = 'economy' | 'executive' | 'luxury';
export type StationArchetypeKey = 'commuter' | 'airport' | 'tourism' | 'intercity';
export type CompetitionLevel = 'ketat' | 'sedang' | 'rendah';
export type ModalRegimeId =
  | 'airport'
  | 'kcic_tol'
  | 'commuter_urban'
  | 'transjawa_flight'
  | 'captive_rail'
  | 'intercity_toll';

export interface StationMarketProfile {
  stationId: string;
  archetype: StationArchetypeKey;
  /** Station purchasing-power index (0.80 .. 1.24; 1.00 = Java average) */
  wtpIndex: number;
  wtpByClass: Record<SeatClassKey, number>;
  wtpTier: 'premium' | 'tinggi' | 'menengah' | 'lokal';
  wtpLabel: string;
  /** Baseline inter-modal competition pressure at this station (0.28 .. 0.90) */
  baseModalCompetition: number;
  competitionLevel: CompetitionLevel;
  modalRivalLabel: string;
}

export interface ModalCompetitionProfile {
  regime: ModalRegimeId;
  /** 0.0 (monopoly) .. 1.0 (hyper-competitive) */
  score: number;
  level: CompetitionLevel;
  label: string;
  rivalByClass: Record<SeatClassKey, string>;
  /** Multiplier on fair market benchmark fare per class */
  fareMultByClass: Record<SeatClassKey, number>;
  /** Multiplier on price elasticity steepness above knee (>1 = stricter ceiling, <1 = captive resilience) */
  elasticityMult: number;
}

export interface CompetingRouteSnapshot {
  routeId: string;
  routeName: string;
  equivalentFare: number;
  avgComfort: number;
  classKey: SeatClassKey;
}

export interface IntraNetworkClassCompetition {
  overlappingRouteCount: number;
  cheapestRivalFare: number | null;
  weightedRivalFare: number | null;
  /** Multiplier on recommended market fare (0.90 .. 1.00) */
  fareMult: number;
  /** Demand shift multiplier comparing our fare/value vs rival active routes (0.70 .. 1.12) */
  demandShareMult: number;
  status: 'monopoli' | 'unggul' | 'seimbang' | 'kalah_saing';
  statusLabel: string;
  rivals: CompetingRouteSnapshot[];
}

export interface IntraNetworkCompetitionProfile {
  overlappingRouteIds: string[];
  overlappingCount: number;
  byClass: Record<SeatClassKey, IntraNetworkClassCompetition>;
  summaryLabel: string;
}

export interface CorridorFareMarketResult {
  distanceKm: number;
  fares: RouteFares;
  baseDistanceFares: RouteFares;
  wtpIndex: number;
  wtpLabel: string;
  wtpFactorByClass: Record<SeatClassKey, number>;
  supplyCoveragePct: number;
  supplyDemandMult: number;
  supplyDemandLabel: string;
  modal: ModalCompetitionProfile;
  intra: IntraNetworkCompetitionProfile;
  combinedMultByClass: Record<SeatClassKey, number>;
  priceBands: Record<SeatClassKey, { minFair: number; ideal: number; maxFair: number }>;
}

const MARKET_BOARDING: Record<SeatClassKey, number> = {
  economy: 15_000,
  executive: 50_000,
  luxury: 150_000,
};

const MARKET_PER_KM: Record<SeatClassKey, number> = {
  economy: 450,
  executive: 1_250,
  luxury: 3_500,
};

const AIRPORT_IDS = new Set(['BST']);

const JAKARTA_CLUSTER_IDS = new Set([
  'GMR',
  'PSE',
  'JAKK',
  'MRI',
  'JNG',
  'THB',
  'BKS',
  'CKR',
  'DP',
  'BOO',
  'TNG',
  'TPK',
  'SRP',
  'NMO',
]);

const BANDUNG_CLUSTER_IDS = new Set(['BD', 'KAC', 'CMI', 'PDL', 'GDG', 'RPK', 'CCL']);

const COMMUTER_HUB_IDS = new Set([
  'JAKK',
  'MRI',
  'THB',
  'JNG',
  'BKS',
  'CKR',
  'BOO',
  'DP',
  'TNG',
  'TPK',
  'NMO',
  'SRP',
  'PDL',
  'CCL',
  'CMI',
  'KAC',
  'SDA',
  'WO',
]);

const TOURISM_IDS = new Set([
  'BD',
  'YK',
  'LPN',
  'SLO',
  'ML',
  'MLK',
  'SI',
  'GRT',
  'BWI',
  'KTG',
  'CP',
  'PWT',
]);

const CAPTIVE_DAOP_KEYWORDS = ['Priangan', 'Bandung', 'Tapal Kuda', 'Purwokerto', 'Selatan'];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function roundTo5k(v: number, minFare = 15_000): number {
  return Math.max(minFare, Math.round(v / 5_000) * 5_000);
}

function classifyArchetypeInternal(station: Station): StationArchetypeKey {
  if (AIRPORT_IDS.has(station.id)) return 'airport';
  if (COMMUTER_HUB_IDS.has(station.id) || station.stationClass === 'kecil') return 'commuter';
  if (TOURISM_IDS.has(station.id) || station.terrain === 'highland') return 'tourism';
  return 'intercity';
}

function isCaptiveDaop(daop: string): boolean {
  return CAPTIVE_DAOP_KEYWORDS.some((kw) => daop.includes(kw));
}

/**
 * Distance-tapered fare baseline:
 * - <= 450 km: exact match to standard boarding + per-km rates (keeps starter GMR-BD authentic)
 * - > 450 km: gentle 0.86x marginal taper so 700-900 km Trans-Jawa routes stay realistic vs flights
 */
export function computeDistanceTaperedBaseFares(distanceKm: number): RouteFares {
  const d = Math.max(10, distanceKm);
  const effDist = d <= 450 ? d : 450 + (d - 450) * 0.86;
  return {
    economy: roundTo5k(MARKET_BOARDING.economy + MARKET_PER_KM.economy * effDist, 15_000),
    executive: roundTo5k(MARKET_BOARDING.executive + MARKET_PER_KM.executive * effDist, 45_000),
    luxury: roundTo5k(MARKET_BOARDING.luxury + MARKET_PER_KM.luxury * effDist, 120_000),
  };
}

/**
 * Deterministic market & competition profile for EVERY station across all 337 stations in Java.
 */
const stationMarketProfileCache = new WeakMap<Station, StationMarketProfile>();

export function getStationMarketProfile(station: Station): StationMarketProfile {
  const cached = stationMarketProfileCache.get(station);
  if (cached) return cached;
  const profile = computeStationMarketProfile(station);
  stationMarketProfileCache.set(station, profile);
  return profile;
}

function computeStationMarketProfile(station: Station): StationMarketProfile {
  const archetype = classifyArchetypeInternal(station);
  const classBase =
    station.stationClass === 'besar' ? 1.07 : station.stationClass === 'menengah' ? 0.98 : 0.88;
  const demandPull = clamp((station.dailyDemand - 8_000) / 24_000, -0.05, 0.07);
  const archetypeOffset =
    archetype === 'airport'
      ? 0.15
      : archetype === 'tourism'
        ? 0.05
        : archetype === 'intercity'
          ? 0.01
          : -0.06;

  const wtpIndex = Number(clamp(classBase + demandPull + archetypeOffset, 0.8, 1.24).toFixed(3));
  const wtpByClass: Record<SeatClassKey, number> = {
    economy: Number(clamp(1 + (wtpIndex - 1) * 0.62, 0.85, 1.14).toFixed(3)),
    executive: Number(clamp(1 + (wtpIndex - 1) * 0.95, 0.82, 1.2).toFixed(3)),
    luxury: Number(clamp(1 + (wtpIndex - 1) * 1.15, 0.8, 1.26).toFixed(3)),
  };

  let wtpTier: StationMarketProfile['wtpTier'];
  let wtpLabel: string;
  if (wtpIndex >= 1.14) {
    wtpTier = 'premium';
    wtpLabel = 'Premium';
  } else if (wtpIndex >= 1.04) {
    wtpTier = 'tinggi';
    wtpLabel = 'Tinggi';
  } else if (wtpIndex >= 0.93) {
    wtpTier = 'menengah';
    wtpLabel = 'Menengah';
  } else {
    wtpTier = 'lokal';
    wtpLabel = 'Lokal';
  }

  let baseModalCompetition = 0.58;
  let modalRivalLabel = 'Bus & Tol';
  if (archetype === 'airport') {
    baseModalCompetition = 0.55;
    modalRivalLabel = 'Taksi Bandara';
  } else if (JAKARTA_CLUSTER_IDS.has(station.id) && station.stationClass === 'besar') {
    baseModalCompetition = 0.86;
    modalRivalLabel = 'Whoosh · Tol · Pesawat';
  } else if (BANDUNG_CLUSTER_IDS.has(station.id)) {
    baseModalCompetition = 0.84;
    modalRivalLabel = 'Whoosh & Travel Tol';
  } else if (COMMUTER_HUB_IDS.has(station.id)) {
    baseModalCompetition = 0.82;
    modalRivalLabel = 'KRL & Motor';
  } else if (station.terrain === 'highland' || (station.stationClass === 'kecil' && isCaptiveDaop(station.daop))) {
    baseModalCompetition = 0.34;
    modalRivalLabel = 'Minim Saingan';
  } else if (station.stationClass === 'besar') {
    baseModalCompetition = 0.76;
    modalRivalLabel = 'Pesawat & Tol';
  } else if (station.stationClass === 'kecil' && station.terrain !== 'urban') {
    baseModalCompetition = 0.4;
    modalRivalLabel = 'Angkutan Lokal';
  }

  const competitionLevel: CompetitionLevel =
    baseModalCompetition >= 0.74 ? 'ketat' : baseModalCompetition >= 0.5 ? 'sedang' : 'rendah';

  return {
    stationId: station.id,
    archetype,
    wtpIndex,
    wtpByClass,
    wtpTier,
    wtpLabel,
    baseModalCompetition,
    competitionLevel,
    modalRivalLabel,
  };
}

/**
 * Classifies inter-modal competition for a corridor or segment across 6 Java transport regimes.
 */
export function evaluateModalCompetition(
  stations: Station[],
  distanceKm: number
): ModalCompetitionProfile {
  const valid = stations.filter(Boolean);
  if (valid.length === 0) {
    return {
      regime: 'intercity_toll',
      score: 0.6,
      level: 'sedang',
      label: 'Bus AKAP & Tol',
      rivalByClass: {
        economy: 'Bus AKAP & Tol',
        executive: 'Travel & Tol',
        luxury: 'Mobil Tol',
      },
      fareMultByClass: { economy: 0.98, executive: 0.99, luxury: 1.0 },
      elasticityMult: 1.0,
    };
  }

  const orig = valid[0];
  const dest = valid[valid.length - 1];
  const hasAirport = valid.some((s) => AIRPORT_IDS.has(s.id));
  const touchesJakarta = valid.some((s) => JAKARTA_CLUSTER_IDS.has(s.id));
  const touchesBandung = valid.some((s) => BANDUNG_CLUSTER_IDS.has(s.id));
  const endpointsJakartaBandung =
    (JAKARTA_CLUSTER_IDS.has(orig.id) && BANDUNG_CLUSTER_IDS.has(dest.id)) ||
    (BANDUNG_CLUSTER_IDS.has(orig.id) && JAKARTA_CLUSTER_IDS.has(dest.id));

  if (hasAirport) {
    return {
      regime: 'airport',
      score: 0.55,
      level: 'sedang',
      label: 'Taksi Bandara & Damri',
      rivalByClass: {
        economy: 'Damri & Taksi',
        executive: 'Taksi Bandara',
        luxury: 'Taksi VIP',
      },
      fareMultByClass: { economy: 1.12, executive: 1.16, luxury: 1.18 },
      elasticityMult: 0.92,
    };
  }

  if ((endpointsJakartaBandung || (touchesJakarta && touchesBandung)) && distanceKm <= 250) {
    return {
      regime: 'kcic_tol',
      score: 0.9,
      level: 'ketat',
      label: 'Whoosh & Travel Tol',
      rivalByClass: {
        economy: 'Travel & Bus Tol',
        executive: 'Whoosh & Travel',
        luxury: 'Whoosh First',
      },
      fareMultByClass: { economy: 0.96, executive: 0.9, luxury: 0.92 },
      elasticityMult: 1.12,
    };
  }

  const commuterCount = valid.filter((s) => COMMUTER_HUB_IDS.has(s.id)).length;
  const urbanCount = valid.filter((s) => s.terrain === 'urban').length;
  if (
    distanceKm <= 95 &&
    ((commuterCount >= 1 && (commuterCount / valid.length >= 0.5 || urbanCount / valid.length >= 0.5)) ||
      (orig.terrain === 'urban' && dest.terrain === 'urban'))
  ) {
    return {
      regime: 'commuter_urban',
      score: 0.82,
      level: 'ketat',
      label: 'KRL & Motor',
      rivalByClass: {
        economy: 'KRL & Motor',
        executive: 'Trans & Mobil',
        luxury: 'Mobil Pribadi',
      },
      fareMultByClass: { economy: 0.85, executive: 0.92, luxury: 0.95 },
      elasticityMult: 1.15,
    };
  }

  const hasHubEndpoint =
    orig.stationClass === 'besar' ||
    dest.stationClass === 'besar' ||
    (orig.stationClass === 'menengah' && dest.stationClass === 'menengah');
  if (distanceKm >= 380 && hasHubEndpoint) {
    return {
      regime: 'transjawa_flight',
      score: 0.78,
      level: 'ketat',
      label: 'Pesawat & Tol Trans-Jawa',
      rivalByClass: {
        economy: 'Bus AKAP Tol',
        executive: 'Pesawat & Tol',
        luxury: 'Pesawat Bisnis',
      },
      fareMultByClass: { economy: 0.94, executive: 0.93, luxury: 0.91 },
      elasticityMult: 1.1,
    };
  }

  const highlandRatio = valid.filter((s) => s.terrain === 'highland').length / valid.length;
  const captiveEndpoints = isCaptiveDaop(orig.daop) && isCaptiveDaop(dest.daop);
  const nonUrbanSmall =
    orig.stationClass !== 'besar' &&
    dest.stationClass !== 'besar' &&
    orig.terrain !== 'urban' &&
    dest.terrain !== 'urban';

  if (highlandRatio >= 0.5 || captiveEndpoints || (nonUrbanSmall && distanceKm <= 160)) {
    return {
      regime: 'captive_rail',
      score: 0.34,
      level: 'rendah',
      label: 'Minim Saingan',
      rivalByClass: {
        economy: 'Minim Saingan',
        executive: 'Minim Saingan',
        luxury: 'Minim Saingan',
      },
      fareMultByClass: { economy: 1.04, executive: 1.06, luxury: 1.06 },
      elasticityMult: 0.9,
    };
  }

  return {
    regime: 'intercity_toll',
    score: 0.6,
    level: 'sedang',
    label: 'Bus AKAP & Tol',
    rivalByClass: {
      economy: 'Bus AKAP & Tol',
      executive: 'Travel & Tol',
      luxury: 'Mobil Tol',
    },
    fareMultByClass: { economy: 0.98, executive: 0.99, luxury: 1.0 },
    elasticityMult: 1.0,
  };
}

interface RouteClassCompResult {
  seats: Record<SeatClassKey, number>;
  avgComfort: Record<SeatClassKey, number>;
  hasAssignedTrains: boolean;
}

interface FareMarketStateIndex {
  classCompByRoute: Map<string, RouteClassCompResult>;
  supplyEntries: Array<{
    routeId: string;
    rStops: string[];
    dailySeatsCapacity: number;
  }>;
}

const fareMarketStateIndexCache = new WeakMap<GameState, FareMarketStateIndex>();

function getFareMarketStateIndex(state: GameState): FareMarketStateIndex {
  const cached = fareMarketStateIndexCache.get(state);
  if (cached) return cached;

  const trainsByRoute = new Map<string, GameState['trainsets'][string][]>();
  for (const t of Object.values(state.trainsets)) {
    if (t.status === 'parked') continue;
    const seen = new Set<string>();
    if (t.routeId) seen.add(t.routeId);
    if (t.assignedRouteIds) {
      for (const rid of t.assignedRouteIds) seen.add(rid);
    }
    for (const rid of seen) {
      let arr = trainsByRoute.get(rid);
      if (!arr) {
        arr = [];
        trainsByRoute.set(rid, arr);
      }
      arr.push(t);
    }
  }

  const classCompByRoute = new Map<string, RouteClassCompResult>();
  const supplyEntries: FareMarketStateIndex['supplyEntries'] = [];

  for (const r of Object.values(state.routes)) {
    const trains = trainsByRoute.get(r.id) ?? [];
    if (trains.length === 0) {
      classCompByRoute.set(r.id, {
        seats: { economy: 0, executive: 0, luxury: 0 },
        avgComfort: { economy: 68, executive: 86, luxury: 95 },
        hasAssignedTrains: false,
      });
      continue;
    }

    let ecoSeats = 0;
    let execSeats = 0;
    let luxSeats = 0;
    let ecoComfortSum = 0;
    let execComfortSum = 0;
    let luxComfortSum = 0;
    let ecoCars = 0;
    let execCars = 0;
    let luxCars = 0;
    let totalSeatsSum = 0;

    for (const tr of trains) {
      for (const cid of tr.carriageSpecIds) {
        const spec = CARRIAGE_CATALOG[cid];
        if (!spec) continue;
        totalSeatsSum += spec.seats;
        if (spec.role === 'economy') {
          ecoSeats += spec.seats;
          ecoComfortSum += spec.comfort;
          ecoCars++;
        } else if (spec.role === 'executive') {
          execSeats += spec.seats;
          execComfortSum += spec.comfort;
          execCars++;
        } else if (spec.role === 'luxury') {
          luxSeats += spec.seats;
          luxComfortSum += spec.comfort;
          luxCars++;
        }
      }
    }

    classCompByRoute.set(r.id, {
      seats: {
        economy: Math.round(ecoSeats / trains.length),
        executive: Math.round(execSeats / trains.length),
        luxury: Math.round(luxSeats / trains.length),
      },
      avgComfort: {
        economy: ecoCars > 0 ? Math.round(ecoComfortSum / ecoCars) : 68,
        executive: execCars > 0 ? Math.round(execComfortSum / execCars) : 86,
        luxury: luxCars > 0 ? Math.round(luxComfortSum / luxCars) : 95,
      },
      hasAssignedTrains: true,
    });

    if (r.active) {
      const rStops =
        r.stopStationIds && r.stopStationIds.length >= 2 ? r.stopStationIds : r.stationIds;
      const avgSeats = totalSeatsSum / trains.length;
      const tripsPerDay = Math.max(1, r.schedule?.tripsPerDay ?? 2);
      supplyEntries.push({
        routeId: r.id,
        rStops,
        dailySeatsCapacity: tripsPerDay * 2 * avgSeats,
      });
    }
  }

  const idx: FareMarketStateIndex = { classCompByRoute, supplyEntries };
  fareMarketStateIndexCache.set(state, idx);
  return idx;
}

function getRouteClassComposition(
  state: GameState,
  route: Route
): RouteClassCompResult {
  const hit = getFareMarketStateIndex(state).classCompByRoute.get(route.id);
  if (hit) return hit;
  return {
    seats: { economy: 0, executive: 0, luxury: 0 },
    avgComfort: { economy: 68, executive: 86, luxury: 95 },
    hasAssignedTrains: false,
  };
}

/**
 * Evaluates intra-network competition against other active routes overlapping segments AND shared stops.
 * - Partial overlap only affects shared segments/stops (express trains skipping local stops do not steal local demand).
 * - Class differentiation reduces cannibalization when routes target different classes (e.g. K3 vs K1).
 * - Balanced Realistic curve (Option A): overpriced routes lose up to 30% demand to cheaper/higher-value rivals.
 */
export function evaluateIntraNetworkCompetition(
  state: GameState,
  params: {
    stationIds: string[];
    stopStationIds?: string[];
    segmentIds: string[];
    distanceKm: number;
    routeId?: string;
    routeFares?: RouteFares;
    segmentId?: string;
    ourComfortByClass?: Partial<Record<SeatClassKey, number>>;
  }
): IntraNetworkCompetitionProfile {
  const rawStops =
    params.stopStationIds && params.stopStationIds.length >= 2
      ? params.stopStationIds
      : params.stationIds;
  const routeObj = params.routeId ? state.routes[params.routeId] : undefined;
  const isCommuterEval = routeObj?.serviceType === 'commuter';
  const activeStops =
    !params.stopStationIds && !isCommuterEval && rawStops.length > 2
      ? rawStops.filter((sid, idx) => {
          if (idx === 0 || idx === rawStops.length - 1) return true;
          return !state.stations[sid]?.krlOnly;
        })
      : rawStops;
  const stopSet = new Set(activeStops);
  const targetSegSet = new Set(params.segmentId ? [params.segmentId] : params.segmentIds);
  const ourComfort: Record<SeatClassKey, number> = {
    economy: params.ourComfortByClass?.economy ?? 70,
    executive: params.ourComfortByClass?.executive ?? 88,
    luxury: params.ourComfortByClass?.luxury ?? 96,
  };

  const rivalsByClass: Record<SeatClassKey, Array<CompetingRouteSnapshot & { weight: number }>> = {
    economy: [],
    executive: [],
    luxury: [],
  };
  const overlappingRouteIds = new Set<string>();

  for (const other of Object.values(state.routes)) {
    if (!other.active) continue;
    if (params.routeId && other.id === params.routeId) continue;

    // Must overlap at least one evaluated segment
    const sharedSegs = other.segmentIds.filter((sid) => targetSegSet.has(sid));
    if (sharedSegs.length === 0) continue;

    // Must share at least 2 active stopping stations (so a non-stop express passing through doesn't steal local stops!)
    const otherStops =
      other.stopStationIds && other.stopStationIds.length >= 2
        ? other.stopStationIds
        : other.stationIds;
    const sharedStops = otherStops.filter((sid) => stopSet.has(sid));
    if (sharedStops.length < 2) continue;

    overlappingRouteIds.add(other.id);
    const comp = getRouteClassComposition(state, other);
    const otherDist = Math.max(10, other.totalDistanceKm || params.distanceKm);
    const segScale = params.distanceKm / otherDist;

    for (const cls of ['economy', 'executive', 'luxury'] as const) {
      // Determine class overlap weight (differentiated classes barely cannibalize each other)
      let classWeight = 0.5;
      if (comp.hasAssignedTrains) {
        classWeight = comp.seats[cls] > 0 ? 1.0 : 0.15;
      }

      // Compute equivalent rival fare on the evaluated scale (apples-to-apples!):
      // Only use single-segment localFares when evaluating a single-segment market;
      // when evaluating a full corridor (segmentIds.length > 1), scale rival's corridor fare proportionally by distance.
      const isSingleSegmentEval =
        Boolean(params.segmentId) &&
        params.segmentIds.length === 1 &&
        params.segmentIds[0] === params.segmentId;
      let rivalFare: number;
      if (isSingleSegmentEval && params.segmentId && other.localFares?.[params.segmentId]?.[cls]) {
        rivalFare = other.localFares[params.segmentId][cls];
      } else {
        rivalFare = Math.max(15_000, Math.round((other.fares[cls] * segScale) / 1_000) * 1_000);
      }

      if (classWeight >= 0.35) {
        rivalsByClass[cls].push({
          routeId: other.id,
          routeName: other.name,
          equivalentFare: rivalFare,
          avgComfort: comp.avgComfort[cls],
          classKey: cls,
          weight: classWeight,
        });
      }
    }
  }

  const byClass = {} as Record<SeatClassKey, IntraNetworkClassCompetition>;

  for (const cls of ['economy', 'executive', 'luxury'] as const) {
    const rivals = rivalsByClass[cls];
    if (rivals.length === 0) {
      byClass[cls] = {
        overlappingRouteCount: 0,
        cheapestRivalFare: null,
        weightedRivalFare: null,
        fareMult: 1.0,
        demandShareMult: 1.0,
        status: 'monopoli',
        statusLabel: 'Monopoli',
        rivals: [],
      };
      continue;
    }

    const totalW = rivals.reduce((s, r) => s + r.weight, 0);
    const weightedRivalFare = Math.round(
      rivals.reduce((s, r) => s + r.equivalentFare * r.weight, 0) / Math.max(0.01, totalW)
    );
    const weightedRivalComfort =
      rivals.reduce((s, r) => s + r.avgComfort * r.weight, 0) / Math.max(0.01, totalW);
    const cheapestRivalFare = Math.min(...rivals.map((r) => r.equivalentFare));

    // Recommended market fare softens slightly under multi-route overlap (0.90 .. 0.965)
    const fareMult = Number(Math.max(0.9, 1 - 0.035 * Math.min(3, rivals.length)).toFixed(3));

    // Demand shift comparing our fare vs value-adjusted rival fare (Option A: Balanced Realistic, 0.70 .. 1.12)
    let demandShareMult = 1.0;
    let status: IntraNetworkClassCompetition['status'] = 'seimbang';
    let statusLabel = `${rivals.length} Saingan`;

    const ourFare = params.routeFares?.[cls];
    if (ourFare && ourFare > 0 && weightedRivalFare > 0) {
      const comfortCredit = clamp(1 + (ourComfort[cls] - weightedRivalComfort) * 0.004, 0.88, 1.14);
      const valueAdjustedRival = weightedRivalFare * comfortCredit;
      const ratio = ourFare / valueAdjustedRival;
      if (ratio > 1.03) {
        demandShareMult = Number(clamp(1 / (1 + (ratio - 1.03) * 1.15), 0.7, 1.0).toFixed(3));
        status = demandShareMult < 0.9 ? 'kalah_saing' : 'seimbang';
        statusLabel =
          status === 'kalah_saing' ? `Kalah Tarif (${rivals.length})` : `Bersaing (${rivals.length})`;
      } else if (ratio < 0.97) {
        demandShareMult = Number(clamp(1 + (0.97 - ratio) * 0.45, 1.0, 1.12).toFixed(3));
        status = demandShareMult > 1.03 ? 'unggul' : 'seimbang';
        statusLabel =
          status === 'unggul' ? `Unggul Tarif (${rivals.length})` : `Bersaing (${rivals.length})`;
      } else {
        status = 'seimbang';
        statusLabel = `Seimbang (${rivals.length})`;
      }
    }

    byClass[cls] = {
      overlappingRouteCount: rivals.length,
      cheapestRivalFare,
      weightedRivalFare,
      fareMult,
      demandShareMult,
      status,
      statusLabel,
      rivals: rivals.map(({ weight: _w, ...rest }) => rest),
    };
  }

  const overlappingCount = overlappingRouteIds.size;
  const summaryLabel =
    overlappingCount === 0
      ? 'Monopoli Lintas'
      : overlappingCount === 1
        ? '1 Relasi Tumpang Tindih'
        : `${overlappingCount} Relasi Tumpang Tindih`;

  return {
    overlappingRouteIds: [...overlappingRouteIds],
    overlappingCount,
    byClass,
    summaryLabel,
  };
}

/**
 * Lightweight self-contained corridor supply-vs-demand coverage calculator
 * (mirrors evaluateCorridorSupplyDemand without circular dependency on engine.ts).
 */
function estimateCorridorSupplyCoveragePct(
  state: GameState,
  activeStopIds: string[]
): number {
  const origId = activeStopIds[0];
  const destId = activeStopIds[activeStopIds.length - 1];
  const stopSet = new Set(activeStopIds);

  let totalDailyDemand = 0;
  for (const sid of activeStopIds) {
    const st = state.stations[sid];
    if (!st) continue;
    const isEnd = sid === origId || sid === destId;
    const w = isEnd
      ? st.stationClass === 'besar'
        ? 0.24
        : st.stationClass === 'menengah'
          ? 0.22
          : 0.2
      : st.stationClass === 'besar'
        ? 0.12
        : st.stationClass === 'menengah'
          ? 0.09
          : 0.06;
    totalDailyDemand += st.dailyDemand * w;
  }
  totalDailyDemand = Math.max(200, totalDailyDemand);

  let totalDailySupply = 0;
  const supplyEntries = getFareMarketStateIndex(state).supplyEntries;
  for (let i = 0; i < supplyEntries.length; i++) {
    const entry = supplyEntries[i];
    let overlapCount = 0;
    for (let j = 0; j < entry.rStops.length; j++) {
      if (stopSet.has(entry.rStops[j])) overlapCount++;
    }
    if (overlapCount === 0) continue;
    const overlapShare = overlapCount / Math.max(1, entry.rStops.length);
    totalDailySupply += entry.dailySeatsCapacity * overlapShare;
  }

  return Math.round((totalDailySupply / totalDailyDemand) * 100);
}

/**
 * Unified Market Fare Calibration Engine across ALL 337 stations:
 * Combines Distance Taper + Station Demand/WTP + Supply-Demand Balance + Inter-Modal Competition + Intra-Network Rivalry.
 */
export function evaluateCorridorFareMarket(
  state: GameState,
  params: {
    stationIds: string[];
    stopStationIds?: string[];
    segmentIds?: string[];
    distanceKm?: number;
    routeId?: string;
    routeFares?: RouteFares;
    segmentId?: string;
    ourComfortByClass?: Partial<Record<SeatClassKey, number>>;
  }
): CorridorFareMarketResult {
  const segIds = params.segmentIds ?? [];
  const computedDist =
    params.distanceKm ??
    segIds.reduce((sum, sid) => sum + (state.segments[sid]?.distanceKm ?? 0), 0);
  const distanceKm = Math.max(10, computedDist || 50);
  const rawStops =
    params.stopStationIds && params.stopStationIds.length >= 2
      ? params.stopStationIds
      : params.stationIds;
  const routeObj = params.routeId ? state.routes[params.routeId] : undefined;
  const isCommuterEval = routeObj?.serviceType === 'commuter';
  const activeStops =
    !params.stopStationIds && !isCommuterEval && rawStops.length > 2
      ? rawStops.filter((sid, idx) => {
          if (idx === 0 || idx === rawStops.length - 1) return true;
          return !state.stations[sid]?.krlOnly;
        })
      : rawStops;

  const stopStations = activeStops
    .map((sid) => state.stations[sid])
    .filter((s): s is Station => Boolean(s));
  const origSt = state.stations[activeStops[0]] ?? stopStations[0];
  const destSt = state.stations[activeStops[activeStops.length - 1]] ?? stopStations[stopStations.length - 1];

  // 1. Blended Station WTP (60% endpoints + 40% active intermediate stops)
  const origProf = origSt ? getStationMarketProfile(origSt) : null;
  const destProf = destSt ? getStationMarketProfile(destSt) : null;
  const endpointWtp =
    origProf && destProf ? (origProf.wtpIndex + destProf.wtpIndex) / 2 : 1.0;

  let stopAvgWtp = endpointWtp;
  let stopWtpByClass: Record<SeatClassKey, number> = {
    economy: origProf && destProf ? (origProf.wtpByClass.economy + destProf.wtpByClass.economy) / 2 : 1,
    executive:
      origProf && destProf ? (origProf.wtpByClass.executive + destProf.wtpByClass.executive) / 2 : 1,
    luxury: origProf && destProf ? (origProf.wtpByClass.luxury + destProf.wtpByClass.luxury) / 2 : 1,
  };

  if (stopStations.length > 2) {
    let wSum = 0;
    let ecoSum = 0;
    let execSum = 0;
    let luxSum = 0;
    for (const st of stopStations) {
      const p = getStationMarketProfile(st);
      wSum += p.wtpIndex;
      ecoSum += p.wtpByClass.economy;
      execSum += p.wtpByClass.executive;
      luxSum += p.wtpByClass.luxury;
    }
    stopAvgWtp = wSum / stopStations.length;
    stopWtpByClass = {
      economy: (stopWtpByClass.economy * 0.6 + (ecoSum / stopStations.length) * 0.4),
      executive: (stopWtpByClass.executive * 0.6 + (execSum / stopStations.length) * 0.4),
      luxury: (stopWtpByClass.luxury * 0.6 + (luxSum / stopStations.length) * 0.4),
    };
  }

  const wtpIndex = Number((endpointWtp * 0.6 + stopAvgWtp * 0.4).toFixed(3));
  const wtpLabel =
    wtpIndex >= 1.13
      ? 'Premium'
      : wtpIndex >= 1.04
        ? 'Tinggi'
        : wtpIndex >= 0.93
          ? 'Menengah'
          : 'Lokal';
  const wtpFactorByClass: Record<SeatClassKey, number> = {
    economy: Number(stopWtpByClass.economy.toFixed(3)),
    executive: Number(stopWtpByClass.executive.toFixed(3)),
    luxury: Number(stopWtpByClass.luxury.toFixed(3)),
  };

  // 2. Supply-Demand Coverage Pressure
  const supplyCoveragePct = estimateCorridorSupplyCoveragePct(state, activeStops);
  let supplyDemandMult = 1.0;
  let supplyDemandLabel = 'Seimbang';
  if (supplyCoveragePct < 45) {
    supplyDemandMult = 1.05;
    supplyDemandLabel = 'Defisit';
  } else if (supplyCoveragePct < 75) {
    supplyDemandMult = 1.02;
    supplyDemandLabel = 'Potensial';
  } else if (supplyCoveragePct <= 105) {
    supplyDemandMult = 1.0;
    supplyDemandLabel = 'Seimbang';
  } else {
    const excessRatio = clamp((supplyCoveragePct - 105) / 75, 0, 1);
    supplyDemandMult = Number((1.0 - excessRatio * 0.12).toFixed(3));
    supplyDemandLabel = 'Surplus';
  }

  // 3. Inter-Modal Competition Regime
  const modal = evaluateModalCompetition(stopStations, distanceKm);

  // 4. Intra-Network Route Overlap Competition
  const intra = evaluateIntraNetworkCompetition(state, {
    stationIds: params.stationIds,
    stopStationIds: activeStops,
    segmentIds: segIds,
    distanceKm,
    routeId: params.routeId,
    routeFares: params.routeFares,
    segmentId: params.segmentId,
    ourComfortByClass: params.ourComfortByClass,
  });

  // 5. Combine Factors -> Market-Clearing Recommended Fares
  const baseDistanceFares = computeDistanceTaperedBaseFares(distanceKm);
  const combinedMultByClass = {} as Record<SeatClassKey, number>;
  const fares = {} as RouteFares;
  const priceBands = {} as Record<SeatClassKey, { minFair: number; ideal: number; maxFair: number }>;

  const minFloor: Record<SeatClassKey, number> = {
    economy: 15_000,
    executive: 45_000,
    luxury: 120_000,
  };

  for (const cls of ['economy', 'executive', 'luxury'] as const) {
    const rawMult =
      wtpFactorByClass[cls] *
      supplyDemandMult *
      modal.fareMultByClass[cls] *
      intra.byClass[cls].fareMult;
    const clampedMult = Number(clamp(rawMult, 0.72, 1.32).toFixed(3));
    combinedMultByClass[cls] = clampedMult;

    let target = baseDistanceFares[cls] * clampedMult;
    // Gently pull recommended fare 20% toward cheapest active rival floor when competing head-to-head
    const rivalFloor = intra.byClass[cls].cheapestRivalFare;
    if (rivalFloor && rivalFloor > minFloor[cls] && rivalFloor < target) {
      target = target * 0.8 + rivalFloor * 0.2;
    }

    const ideal = roundTo5k(target, minFloor[cls]);
    fares[cls] = ideal;
    priceBands[cls] = {
      minFair: roundTo5k(ideal * 0.8, minFloor[cls]),
      ideal,
      maxFair: roundTo5k(ideal * (cls === 'luxury' ? 1.25 : cls === 'executive' ? 1.18 : 1.12), ideal),
    };
  }

  return {
    distanceKm,
    fares,
    baseDistanceFares,
    wtpIndex,
    wtpLabel,
    wtpFactorByClass,
    supplyCoveragePct,
    supplyDemandMult,
    supplyDemandLabel,
    modal,
    intra,
    combinedMultByClass,
    priceBands,
  };
}

/**
 * Convenience helper returning market-calibrated fares for any station path.
 */
export function getMarketRecommendedFares(
  state: GameState,
  stationIds: string[],
  options?: {
    stopStationIds?: string[];
    segmentIds?: string[];
    distanceKm?: number;
    routeId?: string;
  }
): RouteFares {
  return evaluateCorridorFareMarket(state, {
    stationIds,
    stopStationIds: options?.stopStationIds,
    segmentIds: options?.segmentIds,
    distanceKm: options?.distanceKm,
    routeId: options?.routeId,
  }).fares;
}

/**
 * Computes market-calibrated local station-to-station fares for every segment in a route,
 * scaling each segment by its local station-pair demand & competition profile.
 */
export function createMarketLocalFares(
  state: GameState,
  segmentIds: string[],
  routeId?: string
): Record<string, RouteFares> {
  const map: Record<string, RouteFares> = {};
  for (const segId of segmentIds) {
    const seg = state.segments[segId];
    if (!seg) continue;
    const segMarket = evaluateCorridorFareMarket(state, {
      stationIds: [seg.fromId, seg.toId],
      segmentIds: [segId],
      distanceKm: seg.distanceKm,
      routeId,
      segmentId: segId,
    });
    map[segId] = {
      economy: Math.max(10_000, segMarket.fares.economy),
      executive: Math.max(25_000, segMarket.fares.executive),
      luxury: Math.max(75_000, segMarket.fares.luxury),
    };
  }
  return map;
}

/**
 * De-duplicated sub-trip fare calculator for multi-segment trips (used by Travelin! & Passenger Manifest):
 * Prevents double-counting the full boarding fee on every short intermediate segment so sub-trip prices
 * rise smoothly and monotonically from 1st stop to terminus.
 */
export function computeDeDupedSubtripFares(
  state: GameState,
  route: Route,
  lowIdx: number,
  highIdx: number,
  legDistKm: number
): RouteFares {
  const isFullRoute = lowIdx === 0 && highIdx === route.stationIds.length - 1;
  if (isFullRoute) {
    return { ...route.fares };
  }

  const segCount = Math.max(1, highIdx - lowIdx);
  const ratio = clamp(legDistKm / Math.max(1, route.totalDistanceKm), 0.16, 1.0);

  let sumEco = 0;
  let sumExec = 0;
  let sumLux = 0;
  let allLocalPresent = true;

  for (let i = lowIdx; i < highIdx && i < route.segmentIds.length; i++) {
    const segId = route.segmentIds[i];
    const lf = route.localFares?.[segId];
    if (lf && lf.economy > 0) {
      sumEco += lf.economy;
      sumExec += lf.executive;
      sumLux += lf.luxury;
    } else {
      allLocalPresent = false;
      break;
    }
  }

  if (allLocalPresent && sumEco > 0) {
    // Each segment's localFare carries a standalone boarding component.
    // For multi-segment sub-trips (segCount >= 2), subtract redundant intermediate boarding fees!
    const extraSegs = Math.max(0, segCount - 1);
    const dedupEco = Math.max(
      15_000,
      sumEco - extraSegs * Math.round(MARKET_BOARDING.economy * 0.72)
    );
    const dedupExec = Math.max(
      40_000,
      sumExec - extraSegs * Math.round(MARKET_BOARDING.executive * 0.72)
    );
    const dedupLux = Math.max(
      110_000,
      sumLux - extraSegs * Math.round(MARKET_BOARDING.luxury * 0.72)
    );

    // Ensure intermediate sub-trips remain strictly below or equal to full corridor fare
    const maxCapFactor = isFullRoute ? 1.0 : Math.min(0.96, 0.35 + ratio * 0.65);
    const capEco = Math.max(15_000, Math.min(route.fares.economy, roundTo5k(route.fares.economy * maxCapFactor, 15_000)));
    const capExec = Math.max(40_000, Math.min(route.fares.executive, roundTo5k(route.fares.executive * maxCapFactor, 40_000)));
    const capLux = Math.max(110_000, Math.min(route.fares.luxury, roundTo5k(route.fares.luxury * maxCapFactor, 110_000)));

    // Blend with distance-proportional anchor when route spans many short segments
    const origSt = state.stations[route.stationIds[lowIdx]];
    const destSt = state.stations[route.stationIds[highIdx]];
    const pairWtp =
      origSt && destSt
        ? (getStationMarketProfile(origSt).wtpIndex + getStationMarketProfile(destSt).wtpIndex) / 2
        : 1.0;

    return {
      economy: Math.min(capEco, roundTo5k(dedupEco * clamp(pairWtp, 0.92, 1.08), 15_000)),
      executive: Math.min(capExec, roundTo5k(dedupExec * clamp(pairWtp, 0.9, 1.1), 40_000)),
      luxury: Math.min(capLux, roundTo5k(dedupLux * clamp(pairWtp, 0.88, 1.12), 110_000)),
    };
  }

  return {
    economy: roundTo5k(route.fares.economy * ratio, 15_000),
    executive: roundTo5k(route.fares.executive * ratio, 40_000),
    luxury: roundTo5k(route.fares.luxury * ratio, 110_000),
  };
}
