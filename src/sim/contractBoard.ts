import { getActiveDirection, isCampaignFeatureOpen, type CampaignDirectionId } from './campaign';
import { getDaopNumber, getOpenDaops } from './daop';
import { getMarketRecommendedFares } from './fareMarket';
import {
  FREIGHT_COMMODITY_CATALOG,
  FREIGHT_COMMODITY_LIST,
  getFreightBreachPenaltyRp,
  getStationFreightProfile,
  stationAllowsFreightTerminal,
} from './freight';
import { getHomeStationId } from './homeStations';
import { CARRIAGE_CATALOG } from './javaData';
import { canServiceStopAtStation } from './mapOverrides';
import { reachStations } from './networkReach';
import {
  JABODETABEK_RING_SEGMENT_IDS,
  isCarriageUnlockedByResearch,
  isExpansionUnlocked,
} from './researchTree';
import type {
  ContractBoardState,
  ContractOffer,
  ContractOfferKind,
  FreightCommodityId,
  FreightContract,
  GameState,
  PsoContract,
  Route,
  Station,
  TrackSegment,
} from './types';

/**
 * Kontrak dari pola: tawaran PSO dan kargo yang dibuat dari jaringan pemain sendiri, supaya
 * setiap wilayah punya pekerjaan. Tenggat dan dendanya sama dengan kontrak khusus.
 */

export const MAX_OPEN_OFFERS = 3;
/** Jeda sebelum pasangan stasiun yang sama ditawarkan lagi */
export const PAIR_COOLDOWN_DAYS = 7;
/** Tarif ekonomi maksimal, dibanding tarif pasar relasinya */
export const FARE_CAP_PCT = 80;
const KEPT_COMPLETED = 12;
const MIN_ROUTE_KM = 50;
const MAX_ROUTE_KM = 350;
/** Tender nasional, setelah Chapter 9: satu tawaran per jenis kontrak, dengan jarak yang lebih jauh */
export const NATIONAL_MAX_OPEN_OFFERS = 4;
const NATIONAL_MAX_ROUTE_KM = 900;

const getMaxRouteKm = (state: Pick<GameState, 'campaign'>): number =>
  isCampaignFeatureOpen(state, 'national_tender') ? NATIONAL_MAX_ROUTE_KM : MAX_ROUTE_KM;
const getMaxOffers = (state: Pick<GameState, 'campaign'>): number =>
  isCampaignFeatureOpen(state, 'national_tender') ? NATIONAL_MAX_OPEN_OFFERS : MAX_OPEN_OFFERS;

interface PsoPattern {
  title: string;
  /** Target trip; relasi yang sudah ramai mendapat target sepadan dengan jadwalnya */
  trips: number;
  rewardMult: number;
  validDays: number;
}

const PSO_PATTERNS: Readonly<Record<Exclude<ContractOfferKind, 'freight'>, PsoPattern>> = {
  fare: { title: 'Tarif Rakyat', trips: 12, rewardMult: 1, validDays: 5 },
  new_route: { title: 'Relasi Baru', trips: 12, rewardMult: 1.5, validDays: 6 },
  new_region: { title: 'Jembatan Wilayah', trips: 12, rewardMult: 2.25, validDays: 12 },
};
const FREIGHT_VALID_DAYS = 8;
/** Kontrak tarif berjalan sekitar dua setengah hari jadwal yang ada, paling banyak sebanyak ini */
const FARE_TARGET_SCHEDULE_DAYS = 2.5;
const FARE_MAX_TRIPS = 30;

/** Arah perusahaan menentukan jenis kontrak yang lebih sering datang */
const KIND_WEIGHTS: Readonly<Record<CampaignDirectionId | 'none', Record<ContractOfferKind, number>>> = {
  none: { fare: 2, new_route: 2, new_region: 2, freight: 2 },
  jarak_jauh: { fare: 1, new_route: 2, new_region: 4, freight: 1 },
  layanan_publik: { fare: 4, new_route: 3, new_region: 1, freight: 1 },
  barang: { fare: 1, new_route: 1, new_region: 1, freight: 5 },
};

const FREIGHT_PARTNERS: Readonly<Record<FreightCommodityId, { name: string; badge: string }>> = {
  container: { name: 'PT Pelabuhan Nusantara', badge: 'PELABUHAN' },
  parcel: { name: 'PT Logistik Express Jawa', badge: 'PARCEL' },
  cement_bag: { name: 'PT Semen Priangan Raya', badge: 'SEMEN' },
  fuel_bbm: { name: 'PT Energi Kilang Selatan', badge: 'ENERGI' },
  coal: { name: 'PT Pembangkit Listrik Selatan', badge: 'ENERGI' },
  steel: { name: 'PT Baja Banten Nusantara', badge: 'BAJA' },
};

export type PathLookup = (
  state: GameState,
  fromId: string,
  toId: string
) => { stationIds: string[]; segmentIds: string[]; distanceKm: number } | null;

interface ContractBooks {
  psoContracts: Record<string, PsoContract>;
  freightContracts: Record<string, FreightContract>;
}

export const pairKey = (a: string, b: string): string => [a, b].sort().join('_');

const endsOf = (route: Pick<Route, 'stationIds'>): [string, string] => [
  route.stationIds[0],
  route.stationIds[route.stationIds.length - 1],
];

export const isOpenPsoOffer = (c: PsoContract): boolean =>
  Boolean(c.offer) && !c.active && !c.completed && c.failedAtDay === undefined;
export const isOpenFreightOffer = (c: FreightContract): boolean => Boolean(c.offer) && c.status === 'available';

/** Semua tawaran dari pola yang menunggu jawaban */
export function getOpenOffers(
  state: Pick<GameState, 'psoContracts' | 'freightContracts'>
): Array<PsoContract | FreightContract> {
  return [
    ...Object.values(state.psoContracts).filter(isOpenPsoOffer),
    ...Object.values(state.freightContracts ?? {}).filter(isOpenFreightOffer),
  ].sort((a, b) => a.offer!.expiresAtDay - b.offer!.expiresAtDay || a.id.localeCompare(b.id));
}

const floorTo = (value: number, step: number): number => Math.floor(value / step) * step;
const roundTo = (value: number, step: number): number => Math.round(value / step) * step;

export function getFareCap(marketFare: number): number {
  return Math.max(15_000, floorTo((marketFare * FARE_CAP_PCT) / 100, 5_000));
}

// ── Calon kontrak ────────────────────────────────────────────────────────

interface Candidate {
  fromId: string;
  toId: string;
  distanceKm: number;
  fareCap: number;
  /** Makin besar makin sering terpilih */
  score: number;
  commodityId?: FreightCommodityId;
  targetTrips?: number;
}

const isPassengerRoute = (route: Route): boolean =>
  route.active && (route.serviceType ?? 'passenger') === 'passenger';

const isCity = (station: Station): boolean =>
  !station.isJunctionNode &&
  !station.isHeritageInactive &&
  (station.stationClass === 'besar' || station.stationClass === 'menengah' || Boolean(station.isMajorHub));

function isRailUsable(state: GameState, segment: TrackSegment): boolean {
  if (segment.unlocked) return true;
  return (
    !segment.isInactive &&
    (!JABODETABEK_RING_SEGMENT_IDS.has(segment.replacesSegmentId ?? segment.id) || isExpansionUnlocked(state, 'commuter_electrification'))
  );
}

/** Relasi yang sudah berjalan, dengan tarif yang harus diturunkan */
function fareCandidates(state: GameState): Candidate[] {
  const byPair = new Map<string, Candidate & { lowestFare: number }>();
  for (const route of Object.values(state.routes)) {
    if (!isPassengerRoute(route)) continue;
    const [fromId, toId] = endsOf(route);
    if (fromId === toId || route.totalDistanceKm < 40) continue;
    const market = getMarketRecommendedFares(state, route.stationIds, {
      segmentIds: route.segmentIds,
      stopStationIds: route.stopStationIds,
      routeId: route.id,
    });
    const key = pairKey(fromId, toId);
    const lowestFare = Math.min(route.fares.economy, byPair.get(key)?.lowestFare ?? Infinity);
    byPair.set(key, {
      fromId,
      toId,
      distanceKm: route.totalDistanceKm,
      fareCap: getFareCap(market.economy),
      score: 1,
      lowestFare,
      targetTrips: Math.min(
        FARE_MAX_TRIPS,
        Math.max(PSO_PATTERNS.fare.trips, Math.round((route.schedule?.tripsPerDay ?? 1) * 2 * FARE_TARGET_SCHEDULE_DAYS))
      ),
    });
  }
  // Tarif yang sudah di bawah batas membuat kontraknya tuntas tanpa keputusan apa pun
  return [...byPair.values()].filter((c) => c.lowestFare > c.fareCap);
}

const unlockedCities = (state: GameState): Station[] =>
  Object.values(state.stations).filter(
    (s) => s.unlocked && isCity(s) && canServiceStopAtStation(s, 'intercity')
  );

/** Dua kota yang sudah terhubung di jaringan pemain, tetapi belum dilayani relasi langsung */
function newRouteCandidates(state: GameState, findPath: PathLookup): Candidate[] {
  const cities = unlockedCities(state)
    .sort((a, b) => b.dailyDemand - a.dailyDemand || a.id.localeCompare(b.id))
    .slice(0, 14);
  const reach = new Map(
    cities.map((city) => [
      city.id,
      reachStations(state.segments, [city.id], (seg) => (seg.unlocked ? seg.distanceKm : null)),
    ])
  );
  const served = Object.values(state.routes).filter(isPassengerRoute).map(endsOf);
  const gapKm = (from: string, to: string) => reach.get(from)?.get(to)?.distanceKm ?? Infinity;
  const isNearServed = (a: string, b: string) =>
    served.some(
      ([x, y]) => Math.min(gapKm(a, x) + gapKm(b, y), gapKm(a, y) + gapKm(b, x)) <= 30
    );

  const out: Candidate[] = [];
  for (let i = 0; i < cities.length; i++) {
    for (let j = i + 1; j < cities.length; j++) {
      const [a, b] = [cities[i], cities[j]];
      const distanceKm = gapKm(a.id, b.id);
      if (distanceKm < MIN_ROUTE_KM || distanceKm > getMaxRouteKm(state) || isNearServed(a.id, b.id)) continue;
      out.push({ fromId: a.id, toId: b.id, distanceKm, fareCap: 0, score: a.dailyDemand + b.dailyDemand });
    }
  }
  return out
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .flatMap((c) => {
      const path = findPath(state, c.fromId, c.toId);
      if (!path) return [];
      const market = getMarketRecommendedFares(state, path.stationIds, { segmentIds: path.segmentIds });
      return [{ ...c, distanceKm: path.distanceKm, fareCap: getFareCap(market.economy) }];
    });
}

/** Kota di Daop yang belum dimasuki, dilayani dari kota yang sudah terbuka */
function newRegionCandidates(state: GameState): Candidate[] {
  const openDaops = new Set(getOpenDaops(state));
  const homeId = getHomeStationId(state);
  const origins = unlockedCities(state);
  const network = Object.values(state.stations)
    .filter((s) => s.unlocked)
    .map((s) => s.id);
  const byPrice = reachStations(state.segments, network, (seg) =>
    isRailUsable(state, seg) ? (seg.unlocked ? 0 : seg.unlockCost) : null
  );
  const targets = Object.values(state.stations)
    .filter((s) => {
      const daop = getDaopNumber(s);
      return (
        !s.unlocked &&
        isCity(s) &&
        daop !== null &&
        !openDaops.has(daop) &&
        byPrice.has(s.id) &&
        canServiceStopAtStation(s, 'intercity')
      );
    })
    .sort((a, b) => byPrice.get(a.id)!.cost - byPrice.get(b.id)!.cost || a.id.localeCompare(b.id))
    .slice(0, 4);

  return targets.flatMap((target) => {
    // Jaringan sendiri didahulukan, supaya jalurnya sama dengan yang nanti dipakai kereta
    const reach = reachStations(state.segments, [target.id], (seg) =>
      isRailUsable(state, seg) ? seg.distanceKm + (seg.unlocked ? 0 : 1_000) : null
    );
    const inRange = origins.filter((s) => {
      const km = reach.get(s.id)?.distanceKm ?? Infinity;
      return km >= MIN_ROUTE_KM && km <= getMaxRouteKm(state);
    });
    const origin =
      inRange.find((s) => s.id === homeId) ?? inRange.sort((a, b) => b.dailyDemand - a.dailyDemand)[0];
    if (!origin) return [];
    const distanceKm = reach.get(origin.id)!.distanceKm;
    const market = getMarketRecommendedFares(state, [origin.id, target.id], { distanceKm });
    return [
      {
        fromId: origin.id,
        toId: target.id,
        distanceKm,
        fareCap: getFareCap(market.economy),
        score: 1,
      },
    ];
  });
}

function freightCandidates(state: GameState): Candidate[] {
  if (!isExpansionUnlocked(state, 'freight')) return [];
  const wagons = Object.values(CARRIAGE_CATALOG).filter((spec) => isCarriageUnlockedByResearch(state, spec.id));
  const nodes = Object.values(state.stations).filter(
    (s) => s.unlocked && isCity(s) && stationAllowsFreightTerminal(s.id) && canServiceStopAtStation(s, 'freight')
  );
  const out: Candidate[] = [];
  for (const { id: commodityId } of FREIGHT_COMMODITY_LIST) {
    if (!wagons.some((spec) => spec.supportedCommodities?.includes(commodityId))) continue;
    const pool = (s: Station) => getStationFreightProfile(s).dailyTonsByCommodity[commodityId] ?? 0;
    const hubs = nodes
      .filter((s) => pool(s) > 0)
      .sort((a, b) => pool(b) - pool(a) || a.id.localeCompare(b.id))
      .slice(0, 5);
    for (const from of hubs) {
      const reach = reachStations(state.segments, [from.id], (seg) => (seg.unlocked ? seg.distanceKm : null));
      for (const to of hubs) {
        const distanceKm = reach.get(to.id)?.distanceKm ?? Infinity;
        if (to.id <= from.id || distanceKm < 60 || distanceKm > 450) continue;
        out.push({
          fromId: from.id,
          toId: to.id,
          distanceKm,
          fareCap: 0,
          score: Math.min(pool(from), pool(to)),
          commodityId,
        });
      }
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 8);
}

// ── Membuat kontrak ──────────────────────────────────────────────────────

function buildPso(
  state: GameState,
  kind: Exclude<ContractOfferKind, 'freight'>,
  c: Candidate,
  seq: number,
  day: number
): PsoContract {
  const pattern = PSO_PATTERNS[kind];
  const name = (id: string) => state.stations[id]?.name ?? id;
  const base = (300 + 2 * c.distanceKm) * 1_000_000 * pattern.rewardMult;
  return {
    id: `PSO_POLA_${seq}`,
    title: `${pattern.title} ${name(c.fromId)}–${name(c.toId)}`,
    fromId: c.fromId,
    toId: c.toId,
    maxEconomyFare: c.fareCap,
    minOtpPercent: 78,
    upfrontGrant: roundTo(base, 50_000_000),
    subsidyPerTrip: roundTo((25 + 0.2 * c.distanceKm) * 1_000_000 * pattern.rewardMult, 5_000_000),
    targetTrips: c.targetTrips ?? pattern.trips,
    completedTrips: 0,
    completionBonus: roundTo(base * 1.25, 50_000_000),
    active: false,
    completed: false,
    rewardRep: 2,
    offer: { kind, issuedAtDay: day, expiresAtDay: day + pattern.validDays },
  };
}

function buildFreight(state: GameState, c: Candidate, seq: number, day: number): FreightContract {
  const commodity = FREIGHT_COMMODITY_CATALOG[c.commodityId!];
  const partner = FREIGHT_PARTNERS[commodity.id];
  const name = (id: string) => state.stations[id]?.name ?? id;
  const upfront = roundTo((500 + 2 * c.distanceKm) * 1_000_000, 50_000_000);
  return {
    id: `FC_POLA_${seq}`,
    partnerName: partner.name,
    partnerBadge: partner.badge,
    title: `${commodity.shortName} ${name(c.fromId)}–${name(c.toId)}`,
    commodityId: commodity.id,
    fromId: c.fromId,
    toId: c.toId,
    targetTons: roundTo(Math.max(2_500, Math.min(6_000, c.score * 4)), 100),
    deliveredTons: 0,
    rateBonusPct: 15,
    upfrontGrantRp: upfront,
    completionBonusRp: upfront * 2,
    breachPenaltyRp: getFreightBreachPenaltyRp(upfront),
    minOtpPercent: 78,
    durationDays: 12,
    rewardRep: 3,
    rewardRp: 15,
    status: 'available',
    offer: { kind: 'freight', issuedAtDay: day, expiresAtDay: day + FREIGHT_VALID_DAYS },
  };
}

// ── Pergantian hari ──────────────────────────────────────────────────────

/** Angka acak 0–1 yang selalu sama untuk hari dan nomor tawaran yang sama */
function pick01(state: GameState, seq: number, salt: number): number {
  let t = (state.company.createdAtRealMs ^ (seq * 0x9e3779b1) ^ (salt * 0x85ebca6b)) | 0;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
}

function pickWeighted<T>(items: readonly T[], weightOf: (item: T) => number, roll: number): T | null {
  const total = items.reduce((sum, item) => sum + weightOf(item), 0);
  let left = roll * total;
  for (const item of items) {
    left -= weightOf(item);
    if (left < 0) return item;
  }
  return items[items.length - 1] ?? null;
}

/** Menutup tawaran yang lewat waktu dan mencatat jeda pasangan stasiun yang kontraknya baru selesai */
function closeOldOffers(books: ContractBooks, board: ContractBoardState, day: number): void {
  const cool = (c: { fromId: string; toId: string }) => {
    board.pairReadyDay[pairKey(c.fromId, c.toId)] = day + PAIR_COOLDOWN_DAYS;
  };
  for (const c of Object.values(books.psoContracts)) {
    if (!c.offer) continue;
    if (c.completed && c.offer.closedAtDay === undefined) {
      c.offer = { ...c.offer, closedAtDay: day };
      cool(c);
    } else if (c.failedAtDay !== undefined || (isOpenPsoOffer(c) && day > c.offer.expiresAtDay)) {
      cool(c);
      delete books.psoContracts[c.id];
    }
  }
  for (const c of Object.values(books.freightContracts)) {
    if (!c.offer) continue;
    if (c.status === 'completed' && c.offer.closedAtDay === undefined) {
      c.offer = { ...c.offer, closedAtDay: day };
      cool(c);
    } else if (c.status === 'breached' || (isOpenFreightOffer(c) && day > c.offer.expiresAtDay)) {
      cool(c);
      delete books.freightContracts[c.id];
    }
  }
  // Arsip kontrak tuntas dibatasi supaya simpanan tidak terus membesar
  const trim = <T extends { id: string; offer?: ContractOffer }>(book: Record<string, T>) => {
    Object.values(book)
      .filter((c) => c.offer?.closedAtDay !== undefined)
      .sort((a, b) => b.offer!.closedAtDay! - a.offer!.closedAtDay!)
      .slice(KEPT_COMPLETED)
      .forEach((c) => delete book[c.id]);
  };
  trim(books.psoContracts);
  trim(books.freightContracts);
  for (const [key, readyDay] of Object.entries(board.pairReadyDay)) {
    if (day >= readyDay) delete board.pairReadyDay[key];
  }
}

export interface ContractBoardSettlement {
  board: ContractBoardState;
  issued: Array<PsoContract | FreightContract>;
}

/**
 * Pergantian hari papan kontrak. Mengubah `books` langsung karena dipanggil dari dalam tick
 * yang sudah menyalin isinya; `state` hanya dibaca dan harus memakai isi `books` yang sama.
 */
export function settleContractBoard(
  state: GameState,
  books: ContractBooks,
  day: number,
  findPath: PathLookup
): ContractBoardSettlement {
  const previous = state.contractBoard ?? { seq: 0, pairReadyDay: {} };
  const board: ContractBoardState = { ...previous, pairReadyDay: { ...previous.pairReadyDay } };
  const issued: ContractBoardSettlement['issued'] = [];
  if (state.tutorialStep !== 'done' || !isCampaignFeatureOpen(state, 'contracts') || state.govCoop?.contractsPaused) {
    return { board: previous, issued };
  }
  closeOldOffers(books, board, day);

  const candidateCache = new Map<ContractOfferKind, Candidate[]>();
  const candidatesOf = (kind: ContractOfferKind, ignoreCooldown: boolean): Candidate[] => {
    let list = candidateCache.get(kind);
    if (!list) {
      list =
        kind === 'fare'
          ? fareCandidates(state)
          : kind === 'new_route'
            ? newRouteCandidates(state, findPath)
            : kind === 'new_region'
              ? newRegionCandidates(state)
              : freightCandidates(state);
      candidateCache.set(kind, list);
    }
    const busyPso = new Set(
      Object.values(books.psoContracts)
        .filter((c) => c.active || isOpenPsoOffer(c))
        .map((c) => pairKey(c.fromId, c.toId))
    );
    const busyFreight = new Set(
      Object.values(books.freightContracts)
        .filter((c) => c.status === 'active' || c.status === 'available')
        .map((c) => `${c.commodityId}:${pairKey(c.fromId, c.toId)}`)
    );
    return list.filter((c) => {
      const key = pairKey(c.fromId, c.toId);
      if (!ignoreCooldown && board.pairReadyDay[key] !== undefined) return false;
      return c.commodityId ? !busyFreight.has(`${c.commodityId}:${key}`) : !busyPso.has(key);
    });
  };

  const issue = (allowed: readonly ContractOfferKind[], ignoreCooldown = false): boolean => {
    // Satu tawaran per jenis, supaya papan selalu memberi pilihan yang berbeda
    const taken = new Set(getOpenOffers(books).map((c) => c.offer!.kind));
    const kinds = allowed.filter((kind) => !taken.has(kind));
    const weights = KIND_WEIGHTS[getActiveDirection(state) ?? 'none'];
    const ready = kinds.filter((kind) => candidatesOf(kind, ignoreCooldown).length > 0);
    if (ready.length === 0) return false;
    const seq = board.seq + 1;
    const kind = pickWeighted(ready, (k) => weights[k], pick01(state, seq, day))!;
    const candidate = pickWeighted(
      candidatesOf(kind, ignoreCooldown),
      (c) => c.score,
      pick01(state, seq, day + 7_919)
    )!;
    board.seq = seq;
    if (kind === 'freight') {
      const contract = buildFreight(state, candidate, seq, day);
      books.freightContracts[contract.id] = contract;
      issued.push(contract);
    } else {
      const contract = buildPso(state, kind, candidate, seq, day);
      books.psoContracts[contract.id] = contract;
      issued.push(contract);
    }
    return true;
  };

  const open = getOpenOffers(books);
  const hasRunning =
    Object.values(books.psoContracts).some((c) => c.active) ||
    Object.values(books.freightContracts).some((c) => c.status === 'active');
  const hasReadyOffer = open.some((c) => c.offer!.kind !== 'new_region');
  let openCount = open.length;
  // Selalu ada satu tawaran yang bisa diterima hari itu juga, tanpa membeli koridor dulu
  if (!hasReadyOffer && !hasRunning) {
    if (issue(['fare']) || issue(['new_route']) || issue(['fare', 'new_route'], true)) openCount += 1;
  }
  if (openCount < getMaxOffers(state) && (issued.length === 0 || open.length === 0)) {
    issue(['fare', 'new_route', 'new_region', 'freight']);
  }
  return { board, issued };
}

/** Mengisi papan kontrak saat lapis kontrak baru terbuka, tanpa menunggu pergantian hari */
export function openContractBoard(state: GameState, findPath: PathLookup): GameState {
  const copy = <T extends object>(book: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.entries(book).map(([id, c]) => [id, { ...c }]));
  const books: ContractBooks = {
    psoContracts: copy(state.psoContracts),
    freightContracts: copy(state.freightContracts ?? {}),
  };
  const day = Math.floor(state.simTimeSec / 86_400) + 1;
  const { board, issued } = settleContractBoard(state, books, day, findPath);
  return issued.length > 0 ? { ...state, ...books, contractBoard: board } : state;
}
