import { getActiveMapOverrides, getBuiltInSegmentId } from './mapOverrides';
import { getInfrastructureProjectCost } from './researchTree';
import { getStationNonBoardingTracks, isStationTrackRole } from './stationTrackRoles';
import type {
  BalaiYasaFacility,
  GameState,
  StartingHub,
  Station,
  StationClass,
  Trainset,
} from './types';

/** Lead time before scheduled departure when an idle train already in Depo is shunted to a Station Platform (30 min = 1800s) */
export const DEPOT_TO_STATION_LEAD_SEC = 1800;

/** Short-layover no-shunt threshold: trains departing within <= 2 hours (7200s) stay on a departure or nearby station platform instead of shunting to Depo */
export const SHORT_LAYOVER_NO_SHUNT_SEC = 7200;

/** Maximum rail distance (km) from the departure station when staging an imminent train on a nearby station platform */
export const MAX_NEARBY_STAGING_DISTANCE_KM = 12;

/** Default & maximum platform track counts (Jalur / Peron) by station class */
export const STATION_PLATFORM_CONFIG: Record<
  StationClass,
  {
    defaultCount: number;
    maxCount: number;
    baseUpgradeCostRp: number;
    stepUpgradeCostRp: number;
  }
> = {
  besar: {
    defaultCount: 6,
    maxCount: 12,
    baseUpgradeCostRp: 900_000_000,
    stepUpgradeCostRp: 450_000_000,
  },
  menengah: {
    defaultCount: 3,
    maxCount: 6,
    baseUpgradeCostRp: 550_000_000,
    stepUpgradeCostRp: 275_000_000,
  },
  kecil: {
    defaultCount: 2,
    maxCount: 3,
    baseUpgradeCostRp: 300_000_000,
    stepUpgradeCostRp: 200_000_000,
  },
};

/** Stations that physically have NO hardcoded Depo stabling yard (Gambir, Pasar Senen, Cikarang, Bogor) */
export const NO_DEPOT_STATION_IDS: ReadonlySet<string> = new Set(['GMR', 'PSE', 'CKR', 'BOO']);

/** Stations that physically have NO Freight Terminal (e.g. Jakarta Gambir & Depo KRL Bukit Duri) */
export const NO_FREIGHT_TERMINAL_STATION_IDS: ReadonlySet<string> = new Set(['GMR', 'BKD']);

/** Exclusive KRL Commuter Line Depots (ONLY Depok, Manggarai, Bukit Duri — KRL assembly & stabling forbidden elsewhere!) */
export const KRL_DEPOT_STATION_IDS: ReadonlySet<string> = new Set(['DP', 'MRI', 'BKD']);

/** Stations whose depot is exclusively for KRL Commuter Line (KA Jarak Jauh / Freight must NOT stable here!) */
export const KRL_ONLY_DEPOT_STATION_IDS: ReadonlySet<string> = new Set(['BKD']);

export interface KrlDepotDef {
  stationId: string;
  code: string;
  name: string;
  regionLabel: string;
}

export const KRL_DEPOT_CATALOG: readonly KrlDepotDef[] = [
  { stationId: 'MRI', code: 'DEPO KRL MRI', name: 'Depo KRL Manggarai', regionLabel: 'Jakarta Pusat / Selatan' },
  { stationId: 'BKD', code: 'DEPO KRL BKD', name: 'Depo KRL Bukit Duri', regionLabel: 'Jakarta Selatan (Bukit Duri)' },
  { stationId: 'DP', code: 'DEPO KRL DP', name: 'Depo KRL Depok', regionLabel: 'Depok (Depo Induk KRL)' },
] as const;

export function isKrlDepotStation(
  stationId: string | undefined | null,
  stations?: Record<string, Station>
): boolean {
  if (!stationId) return false;
  const st = stations?.[stationId];
  if (st) {
    if (st.hasDepot === false) return false;
    if (st.depotType === 'krl' || st.depotType === 'mixed') return Boolean(st.hasDepot);
    if (st.depotType === 'intercity') return false;
  }
  return KRL_DEPOT_STATION_IDS.has(stationId);
}

/**
 * Returns all KRL-capable Depots (canonical DP/MRI/BKD when still active + any custom/relocated KRL or Mixed Depots!).
 */
export function getEffectiveKrlDepotCatalog(stations: Record<string, Station>): KrlDepotDef[] {
  const seen = new Set<string>();
  const out: KrlDepotDef[] = [];
  for (const def of KRL_DEPOT_CATALOG) {
    const st = stations[def.stationId];
    if (st && st.hasDepot === false) continue;
    if (st && st.depotType === 'intercity') continue;
    seen.add(def.stationId);
    out.push(def);
  }
  for (const st of Object.values(stations)) {
    if (seen.has(st.id)) continue;
    if (st.hasDepot && (st.depotType === 'krl' || st.depotType === 'mixed')) {
      seen.add(st.id);
      out.push({
        stationId: st.id,
        code: `DEPO ${st.code}`,
        name: st.name.toLowerCase().includes('depo') ? st.name : `Depo KRL ${st.name}`,
        regionLabel: st.daop || 'Depo KRL Kustom',
      });
    }
  }
  return out;
}

/** Preferred off-site Depo stations for no-depot termini (KA Jarak Jauh) */
export const REMOTE_DEPOT_FALLBACK_IDS: Readonly<Record<string, readonly string[]>> = {
  GMR: ['JAKK', 'JNG'],
  PSE: ['JNG'],
  CKR: ['JNG'],
  BOO: ['JNG', 'JAKK'],
};

/** Jatinegara – Bekasi 4-track Double-Double Track (DDT) segments (North = KAJJ double track, South = KRL double track!) */
export const DDT_SEGMENT_IDS: ReadonlySet<string> = new Set([
  'SEG_JNG_KLD',
  'SEG_KLD_BUA',
  'SEG_BUA_KLDB',
  'SEG_KLDB_CUK',
  'SEG_CUK_KRJ',
  'SEG_KRJ_BKS',
]);

/** Intermediate small stations along Jatinegara – Bekasi DDT: 4 tracks total (North I-II KAJJ no-platform + South III-IV KRL split around 1 center island platform!) */
export const DDT_SMALL_STATION_IDS: ReadonlySet<string> = new Set([
  'KLD',
  'BUA',
  'KLDB',
  'CUK',
  'KRJ',
]);

/** Intermediate small stations along Bekasi – Cikarang Double Track: 4 tracks (2 mainlines + 2 overtaking side loops, 2 platforms x 2 tracks each!) */
export const BKS_CKR_SMALL_STATION_IDS: ReadonlySet<string> = new Set([
  'BKST',
  'TB',
  'CIT',
  'MTM',
]);

const BKS_WEST_TARGET_STATIONS: ReadonlySet<string> = new Set([
  'KRJ',
  'CUK',
  'KLDB',
  'BUA',
  'KLD',
  'JNG',
  'MTR',
  'MRI',
  'POK',
  'KMT',
  'GST',
  'PSE',
  'KMO',
  'RJW',
  'KPB',
  'JAKK',
  'SUD',
  'KAT',
  'THB',
  'DU',
  'AK',
  'GMR',
]);

const BKS_EAST_TARGET_STATIONS: ReadonlySet<string> = new Set([
  'BKST',
  'TB',
  'CIT',
  'MTM',
  'CKR',
  'LMB',
  'KRW',
  'CKP',
]);

export function isDoubleDoubleTrackSegment(
  seg: Pick<import('./types').TrackSegment, 'id' | 'isDoubleDoubleTrack'> | undefined | null
): boolean {
  if (!seg) return false;
  return Boolean(seg.isDoubleDoubleTrack) || DDT_SEGMENT_IDS.has(seg.id);
}

/** Authentic fixed Daop 1 station track counts (overrides generic class defaults even on legacy saves!) */
export const STATION_FIXED_TRACK_CONFIG: Readonly<
  Record<string, { defaultCount: number; maxCount: number }>
> = {
  GMR: { defaultCount: 4, maxCount: 4 },
  PSE: { defaultCount: 6, maxCount: 6 },
  JNG: { defaultCount: 6, maxCount: 6 },
  JAKK: { defaultCount: 12, maxCount: 12 },
  MRI: { defaultCount: 10, maxCount: 10 },
  KPB: { defaultCount: 8, maxCount: 8 },
  THB: { defaultCount: 6, maxCount: 6 },
  DU: { defaultCount: 5, maxCount: 5 },
  BKS: { defaultCount: 8, maxCount: 8 },
  CKR: { defaultCount: 8, maxCount: 8 },
  KLD: { defaultCount: 4, maxCount: 4 },
  BUA: { defaultCount: 4, maxCount: 4 },
  KLDB: { defaultCount: 4, maxCount: 4 },
  CUK: { defaultCount: 4, maxCount: 4 },
  KRJ: { defaultCount: 4, maxCount: 4 },
  BKST: { defaultCount: 4, maxCount: 4 },
  TB: { defaultCount: 4, maxCount: 4 },
  CIT: { defaultCount: 4, maxCount: 4 },
  MTM: { defaultCount: 4, maxCount: 4 },
  MTR: { defaultCount: 2, maxCount: 2 },
  BKD: { defaultCount: 2, maxCount: 2 },
  PSM: { defaultCount: 4, maxCount: 4 },
  DP: { defaultCount: 4, maxCount: 6 },
  CTA: { defaultCount: 4, maxCount: 4 },
  BOO: { defaultCount: 8, maxCount: 8 },
};

/**
 * 6 Canonical Balai Yasa facilities across Java:
 * - BY Manggarai (MRI) — unified on the SOUTH side of Stasiun Manggarai together with Depo Manggarai
 * - BY Kiaracondong (KAC)
 * - BY Cirebon Prujakan (CNP)
 * - BY Tegal (TG)
 * - BY Yogyakarta (YK)
 * - BY Surabaya Gubeng (SGU)
 * Only 1 starts unlocked (BY Manggarai for West Hub, BY Surabaya Gubeng for East Hub);
 * all others start locked until unlocked by the player!
 */
export const BALAI_YASA_CATALOG: readonly Omit<BalaiYasaFacility, 'unlocked'>[] = [
  {
    id: 'BY_MRI',
    code: 'BY MRI',
    name: 'Balai Yasa Manggarai',
    stationId: 'MRI',
    lat: -6.222,
    lng: 106.850,
    regionLabel: 'Daop 1 Jakarta',
    specialty: 'Perakitan Armada & Overhaul Barat',
    unlockCost: 3_200_000_000,
  },
  {
    id: 'BY_KAC',
    code: 'BY KAC',
    name: 'Balai Yasa Kiaracondong',
    stationId: 'KAC',
    lat: -6.944,
    lng: 107.648,
    regionLabel: 'Daop 2 Bandung',
    specialty: 'Perakitan Armada & Overhaul Priangan',
    unlockCost: 2_800_000_000,
  },
  {
    id: 'BY_CNP',
    code: 'BY CNP',
    name: 'Balai Yasa Cirebon Prujakan',
    stationId: 'CNP',
    lat: -6.733,
    lng: 108.562,
    regionLabel: 'Daop 3 Cirebon',
    specialty: 'Perakitan Armada & Overhaul Pantura Barat',
    unlockCost: 2_600_000_000,
  },
  {
    id: 'BY_TG',
    code: 'BY TG',
    name: 'Balai Yasa Tegal',
    stationId: 'TG',
    lat: -6.879,
    lng: 109.144,
    regionLabel: 'Daop 4 Semarang (Tegal)',
    specialty: 'Perakitan Sarana & Overhaul Pantura Tengah',
    unlockCost: 2_500_000_000,
  },
  {
    id: 'BY_YK',
    code: 'BY YK',
    name: 'Balai Yasa Yogyakarta',
    stationId: 'YK',
    lat: -7.777,
    lng: 110.365,
    regionLabel: 'Daop 6 Yogyakarta',
    specialty: 'Pusat Overhaul Lokomotif & Perakitan Jateng',
    unlockCost: 3_400_000_000,
  },
  {
    id: 'BY_SGU',
    code: 'BY SGU',
    name: 'Balai Yasa Surabaya Gubeng',
    stationId: 'SGU',
    lat: -7.253,
    lng: 112.754,
    regionLabel: 'Daop 8 Surabaya',
    specialty: 'Perakitan Armada & Overhaul Timur',
    unlockCost: 3_200_000_000,
  },
] as const;

/** Returns the distinct map geographic coordinates of a Balai Yasa workshop site */
export function getBalaiYasaGeoPosition(
  by: Pick<BalaiYasaFacility, 'stationId' | 'lat' | 'lng'>,
  stations: Record<string, Station>
): { lat: number; lng: number } | null {
  if (typeof by.lat === 'number' && typeof by.lng === 'number') {
    return { lat: by.lat, lng: by.lng };
  }
  const host = stations[by.stationId];
  if (!host) return null;
  return { lat: host.lat - 0.012, lng: host.lng + 0.002 };
}

/**
 * Returns the distinct map geographic coordinates for a station's Depo site
 * (compactly adjacent to its host station complex and opposite any Balai Yasa).
 */
export function getDepotGeoPosition(
  station: Pick<Station, 'id' | 'lat' | 'lng' | 'terrain'>
): { lat: number; lng: number } {
  // Manggarai Depo sits right on the SOUTH side of Stasiun Manggarai (just west of BY Manggarai)
  if (station.id === 'MRI') {
    return {
      lat: Number((station.lat - 0.012).toFixed(5)),
      lng: Number((station.lng - 0.014).toFixed(5)),
    };
  }
  // Depo Jatinegara sits on the NORTHEAST side of Stasiun Jatinegara!
  if (station.id === 'JNG') {
    return {
      lat: Number((station.lat + 0.012).toFixed(5)),
      lng: Number((station.lng + 0.014).toFixed(5)),
    };
  }
  const coastalNorth = station.terrain === 'coastal';
  const latDelta = coastalNorth ? -0.014 : 0.014;
  const lngDelta = station.id === 'YK' ? -0.016 : 0.016;
  return {
    lat: Number((station.lat + latDelta).toFixed(5)),
    lng: Number((station.lng + lngDelta).toFixed(5)),
  };
}

export function getStarterBalaiYasaId(startingHub: StartingHub): string {
  return startingHub === 'west' ? 'BY_MRI' : 'BY_SGU';
}

/** Tanpa Balai Yasa awal bila `startingHub` kosong: game baru memakai bengkel awal di stasiun asal */
export function createInitialBalaiYasaMap(
  startingHub: StartingHub | null
): Record<string, BalaiYasaFacility> {
  const starterId = startingHub ? getStarterBalaiYasaId(startingHub) : null;
  const map: Record<string, BalaiYasaFacility> = {};
  for (const def of BALAI_YASA_CATALOG) {
    const isStarter = def.id === starterId;
    map[def.id] = {
      ...def,
      unlocked: isStarter,
    };
  }
  return map;
}

export function ensureBalaiYasaMap(state: Pick<GameState, 'balaiYasa' | 'company'>): Record<string, BalaiYasaFacility> {
  const starterId = state.company.homeStationId ? null : getStarterBalaiYasaId(state.company.startingHub);
  const existing = state.balaiYasa ?? {};
  const result: Record<string, BalaiYasaFacility> = {};
  for (const def of BALAI_YASA_CATALOG) {
    const prev = existing[def.id];
    result[def.id] = prev
      ? { ...def, ...prev }
      : { ...def, unlocked: def.id === starterId };
  }
  return result;
}

export function getUnlockedBalaiYasaList(state: Pick<GameState, 'balaiYasa' | 'company'>): BalaiYasaFacility[] {
  return Object.values(ensureBalaiYasaMap(state)).filter((by) => by.unlocked);
}

export function getBalaiYasaAtStation(
  state: Pick<GameState, 'balaiYasa' | 'company'>,
  stationId: string
): BalaiYasaFacility | null {
  const map = ensureBalaiYasaMap(state);
  return Object.values(map).find((by) => by.stationId === stationId) ?? null;
}

/** Overhaul PA butuh Balai Yasa. Bengkel awal di stasiun asal tidak bisa mengerjakannya. */
export function hasUnlockedBalaiYasa(state: Pick<GameState, 'balaiYasa' | 'company'>): boolean {
  return getUnlockedBalaiYasaList(state).length > 0;
}

/** Picks the nearest unlocked Balai Yasa to a station for Overhaul PA or assembly */
export function resolveNearestUnlockedBalaiYasa(
  state: Pick<GameState, 'balaiYasa' | 'company' | 'stations'>,
  fromStationId: string
): BalaiYasaFacility {
  const unlocked = getUnlockedBalaiYasaList(state);
  if (unlocked.length === 0) {
    const map = ensureBalaiYasaMap(state);
    return map[getStarterBalaiYasaId(state.company.startingHub)];
  }
  const fromSt = state.stations[fromStationId];
  if (!fromSt) return unlocked[0];
  let best = unlocked[0];
  let bestDistSq = Infinity;
  for (const by of unlocked) {
    const bySt = state.stations[by.stationId];
    if (!bySt) continue;
    const dLat = bySt.lat - fromSt.lat;
    const dLng = bySt.lng - fromSt.lng;
    const dSq = dLat * dLat + dLng * dLng;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = by;
    }
  }
  return best;
}

export function getStationPlatformCount(
  station: Pick<Station, 'stationClass' | 'platformCount'> & { id?: string }
): number {
  const fixed = station.id ? STATION_FIXED_TRACK_CONFIG[station.id] : undefined;
  if (fixed) {
    if (typeof station.platformCount === 'number') {
      return Math.max(1, Math.min(fixed.maxCount, station.platformCount));
    }
    return fixed.defaultCount;
  }
  const cfg = STATION_PLATFORM_CONFIG[station.stationClass] ?? STATION_PLATFORM_CONFIG.menengah;
  return Math.max(1, station.platformCount ?? cfg.defaultCount);
}

/** How many of the station's tracks passengers can board from: the total without stabling and relief tracks. */
export function getStationBoardingTrackCount(
  station: Pick<Station, 'id' | 'stationClass' | 'platformCount'>
): number {
  const total = getStationPlatformCount(station);
  const offLimits = getStationNonBoardingTracks(station.id).filter((t) => t <= total).length;
  return Math.max(1, total - offLimits);
}

/**
 * Highest track number trains may be routed to: the purchased platform count, or more when the map's
 * station layout draws extra numbered tracks. `getStationPlatformCount` stays the economic figure.
 */
export function getStationTrackCount(
  station: Pick<Station, 'stationClass' | 'platformCount'> & { id?: string }
): number {
  const drawn = station.id ? getActiveMapOverrides().stationLayouts[station.id]?.tracks : undefined;
  return Math.max(
    getStationPlatformCount(station),
    ...(Array.isArray(drawn) ? drawn : [])
      .filter((t) => isStationTrackRole(t.role))
      .map((t) => t.trackNo ?? 0)
  );
}

export function getStationMaxPlatformCount(
  station: Pick<Station, 'stationClass' | 'maxPlatformCount'> & { id?: string }
): number {
  const fixed = station.id ? STATION_FIXED_TRACK_CONFIG[station.id] : undefined;
  if (fixed) return fixed.maxCount;
  const cfg = STATION_PLATFORM_CONFIG[station.stationClass] ?? STATION_PLATFORM_CONFIG.menengah;
  return Math.max(cfg.defaultCount, station.maxPlatformCount ?? cfg.maxCount);
}

/**
 * Tracks a service must never use at stations that keep commuter trains and intercity trains on separate
 * sides (Jatinegara to Cikarang).
 */
export function getServiceZoneForbiddenTracks(
  stationId: string,
  isKrl: boolean
): ReadonlySet<number> {
  if (DDT_SMALL_STATION_IDS.has(stationId)) return new Set(isKrl ? [1, 2] : [3, 4]);
  if (stationId === 'BKS' || stationId === 'CKR') {
    return new Set(isKrl ? [1, 2, 3, 4] : [5, 6, 7, 8]);
  }
  if (stationId === 'JNG') return new Set(isKrl ? [1, 2, 3] : [4, 5, 6]);
  return new Set();
}

/**
 * Preferred platform tracks for Jatinegara – Bekasi DDT 4-track small stations (`KLD, BUA, KLDB, CUK, KRJ`):
 * - Track I: North KAJJ westbound straight express WITHOUT platform (melintas langsung lurus!)
 * - Track II: North KAJJ eastbound straight express WITHOUT platform (melintas langsung lurus!)
 * - Track III: South KRL westbound WITH 1 center island platform (`PERON_KRL`)
 * - Track IV: South KRL eastbound WITH 1 center island platform (`PERON_KRL`)
 */
export function getDdtSmallStationPreferredOrder(
  travelAxisSign: 1 | -1,
  isKrl: boolean,
  _isStopping = false,
  _mustYield = false
): { preferredOrder: number[]; forbiddenTracks: ReadonlySet<number> } {
  if (isKrl) {
    // KRL stays strictly on South double track (Track III westbound, Track IV eastbound) — NEVER enters North KAJJ tracks!
    const ownKrl = travelAxisSign >= 0 ? 4 : 3;
    const oppKrl = ownKrl === 4 ? 3 : 4;
    return {
      preferredOrder: [ownKrl],
      forbiddenTracks: new Set([1, 2, oppKrl]),
    };
  }
  // KA Jarak Jauh stays strictly on North double track (Track I westbound, Track II eastbound) — NEVER enters South KRL tracks!
  const ownKajj = travelAxisSign >= 0 ? 2 : 1;
  const oppKajj = ownKajj === 2 ? 1 : 2;
  return {
    preferredOrder: [ownKajj],
    forbiddenTracks: new Set([3, 4, oppKajj]),
  };
}

/**
 * Preferred tracks for Bekasi – Cikarang Double-Track 4-track small stations (`BKST, TB, CIT, MTM`):
 * - 2 island platforms serving 2 tracks each: Peron 1 (`I, II`) & Peron 2 (`III, IV`).
 * - Track II (west) & Track III (east) are straight mainlines; each branches into a side loop (Track I & Track IV).
 * - When KRL is being overtaken (`mustYield`), KRL stops on side track `I` (west) / `IV` (east) so KAJJ passes straight through `II` / `III`!
 */
export function getBekasiCikarangSmallStationPreferredOrder(
  travelAxisSign: 1 | -1,
  isKrl: boolean,
  mustYield: boolean
): { preferredOrder: number[]; forbiddenTracks: ReadonlySet<number> } {
  const straightTrack = travelAxisSign >= 0 ? 3 : 2;
  const sideTrack = travelAxisSign >= 0 ? 4 : 1;
  const oppStraight = travelAxisSign >= 0 ? 2 : 3;
  const oppSide = travelAxisSign >= 0 ? 1 : 4;
  // KRL yielding for an overtaking KAJJ MUST divert onto its own-direction side track (`I` or `IV`)!
  const preferSide = mustYield;
  const preferredOrder = preferSide
    ? [sideTrack, straightTrack]
    : isKrl
      ? [straightTrack, sideTrack]
      : [straightTrack, sideTrack];
  return {
    preferredOrder,
    forbiddenTracks: new Set([oppStraight, oppSide]),
  };
}

/**
 * Authentic Stasiun Bekasi (`BKS`, 8 tracks North -> South) destination-based routing:
 * - Tracks 1–4 (North, 2 main platforms): KA Jarak Jauh (`II–III` straight LS pass-through, `I` & `IV` boarding/yielding).
 * - Tracks 5–6 (South-West KRL): EXCLUSIVELY KRL departing/heading toward Jatinegara (West)!
 * - Tracks 7–8 (South-East KRL): EXCLUSIVELY KRL departing/heading toward Cikarang (East)!
 */
export function getBekasiStationPreferredOrder(
  travelAxisSign: 1 | -1,
  isKrl: boolean,
  isStopping: boolean,
  mustYield: boolean,
  nextStationId?: string,
  routeStationIds?: readonly string[]
): { preferredOrder: number[]; forbiddenTracks: ReadonlySet<number> } {
  if (!isKrl) {
    const straightKajj = travelAxisSign >= 0 ? 3 : 2;
    const sideKajj = travelAxisSign >= 0 ? 4 : 1;
    const oppStraight = travelAxisSign >= 0 ? 2 : 3;
    const oppSide = travelAxisSign >= 0 ? 1 : 4;
    const preferredOrder =
      !isStopping && !mustYield ? [straightKajj, sideKajj] : [sideKajj, straightKajj];
    return {
      preferredOrder,
      forbiddenTracks: new Set([5, 6, 7, 8, oppStraight, oppSide]),
    };
  }

  // Determine KRL destination direction at Bekasi: Jatinegara (West -> Tracks 5-6) vs Cikarang (East -> Tracks 7-8)!
  let headingEastToCikarang: boolean;
  if (nextStationId && BKS_EAST_TARGET_STATIONS.has(nextStationId)) {
    headingEastToCikarang = true;
  } else if (nextStationId && BKS_WEST_TARGET_STATIONS.has(nextStationId)) {
    headingEastToCikarang = false;
  } else if (routeStationIds && routeStationIds.length >= 2) {
    const bksIdx = routeStationIds.indexOf('BKS');
    const targetEnd = travelAxisSign >= 0 ? routeStationIds[routeStationIds.length - 1] : routeStationIds[0];
    if (BKS_EAST_TARGET_STATIONS.has(targetEnd)) {
      headingEastToCikarang = true;
    } else if (BKS_WEST_TARGET_STATIONS.has(targetEnd)) {
      headingEastToCikarang = false;
    } else if (bksIdx === routeStationIds.length - 1) {
      headingEastToCikarang = false;
    } else {
      headingEastToCikarang = travelAxisSign >= 0;
    }
  } else {
    headingEastToCikarang = travelAxisSign >= 0;
  }

  if (headingEastToCikarang) {
    return {
      preferredOrder: mustYield ? [8, 7] : [7, 8],
      forbiddenTracks: new Set([1, 2, 3, 4, 5, 6]),
    };
  }
  return {
    preferredOrder: mustYield ? [6, 5] : [5, 6],
    forbiddenTracks: new Set([1, 2, 3, 4, 7, 8]),
  };
}

/**
 * Authentic Stasiun Cikarang (`CKR`, 8 tracks North -> South) routing:
 * - Tracks 1–4 (North): KA Jarak Jauh (`II–III` straight LS pass-through, `I` & `IV` boarding/yielding).
 * - Tracks 5–8 (South): KRL Commuter Line boarding & turnaround (branching cleanly from double track).
 */
export function getCikarangStationPreferredOrder(
  travelAxisSign: 1 | -1,
  isKrl: boolean,
  isStopping: boolean,
  mustYield: boolean
): { preferredOrder: number[]; forbiddenTracks: ReadonlySet<number> } {
  if (!isKrl) {
    const straightKajj = travelAxisSign >= 0 ? 3 : 2;
    const sideKajj = travelAxisSign >= 0 ? 4 : 1;
    const oppStraight = travelAxisSign >= 0 ? 2 : 3;
    const oppSide = travelAxisSign >= 0 ? 1 : 4;
    const preferredOrder =
      !isStopping && !mustYield ? [straightKajj, sideKajj] : [sideKajj, straightKajj];
    return {
      preferredOrder,
      forbiddenTracks: new Set([5, 6, 7, 8, oppStraight, oppSide]),
    };
  }
  return {
    preferredOrder: travelAxisSign >= 0 ? [7, 8, 5, 6] : [5, 6, 7, 8],
    forbiddenTracks: new Set([1, 2, 3, 4]),
  };
}

/**
 * Authentic Jakarta Kota (Beos, 12 tracks I..XII) corridor-to-platform mapping:
 * - Tracks 4–5 (IV–V): Sepur lurus ganda arah Pasar Senen (via KPB)
 * - Tracks 8–9 (VIII–IX): Sepur lurus ganda arah Kampung Bandan / Tanjung Priok
 * - Tracks 10–12 (X–XII): Jalur & peron KHUSUS melayani relasi layang JAKK <-> MRI via Gambir (Bogor Line / `SEG_JAKK_JAY`)!
 * - Tracks 1, 2, 3, 6, 7: Sepur belok untuk kedatangan & keberangkatan koridor Pasar Senen & Kampung Bandan
 */
export function isJakartaKotaManggaraiGambirWing(
  corridorSegId: string | undefined,
  routeStationIds?: readonly string[]
): boolean {
  const builtInSegId = corridorSegId && getBuiltInSegmentId(corridorSegId);
  if (builtInSegId === 'SEG_JAKK_JAY' || builtInSegId === 'SEG_JAKK_MGB') {
    return true;
  }
  if (corridorSegId === 'SEG_JAKK_KPB') {
    return false;
  }
  return Boolean(
    routeStationIds &&
      (routeStationIds.includes('JAY') ||
        routeStationIds.includes('MGB') ||
        routeStationIds.includes('SW') ||
        routeStationIds.includes('JUA') ||
        routeStationIds.includes('GMR'))
  );
}

/**
 * Enforces strict track/platform isolation at Jakarta Kota (`JAKK`) so:
 * - Dedicated `JAKK <-> MRI via GMR` (`SEG_JAKK_JAY`) trains exclusively use Tracks 10–12 (X–XII) and their dedicated platforms.
 * - `KPB` / `PSE` / `TPK` trains exclusively use Tracks 1–9 (I–IX) and never intrude into Tracks 10–12!
 */
export function getJakartaKotaCorridorForbiddenTracks(
  corridorSegId: string | undefined,
  routeStationIds?: readonly string[]
): ReadonlySet<number> {
  const isManggaraiLine = isJakartaKotaManggaraiGambirWing(corridorSegId, routeStationIds);
  if (isManggaraiLine) {
    return new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  }
  const isKpbOrPseLine =
    corridorSegId === 'SEG_JAKK_KPB' ||
    Boolean(
      routeStationIds &&
        (routeStationIds.includes('KPB') ||
          routeStationIds.includes('PSE') ||
          routeStationIds.includes('KMO') ||
          routeStationIds.includes('RJW') ||
          routeStationIds.includes('AC') ||
          routeStationIds.includes('TPK'))
    );
  if (isKpbOrPseLine) {
    return new Set([10, 11, 12]);
  }
  return new Set<number>();
}

export function getJakartaKotaCorridorPreferredOrder(
  corridorSegId: string | undefined,
  routeStationIds?: readonly string[],
  preferMainline = true
): number[] {
  const isManggaraiLine = isJakartaKotaManggaraiGambirWing(corridorSegId, routeStationIds);
  const isPasarSenenLine =
    !isManggaraiLine &&
    Boolean(routeStationIds && (routeStationIds.includes('PSE') || routeStationIds.includes('KMO') || routeStationIds.includes('RJW')));
  const isKampungBandanLine =
    !isManggaraiLine &&
    !isPasarSenenLine &&
    corridorSegId === 'SEG_JAKK_KPB';

  if (isManggaraiLine) {
    // Dedicated wing strictly serving JAKK <-> MRI via GMR (Tracks X–XII: XI–XII mainlines + X side platform)
    return preferMainline ? [11, 12, 10] : [10, 11, 12];
  }

  const sideTracks = [1, 2, 3, 6, 7];
  let corridorMains: number[];
  if (isPasarSenenLine) {
    corridorMains = [4, 5];
  } else if (isKampungBandanLine) {
    corridorMains = [8, 9];
  } else {
    corridorMains = [8, 9, 4, 5];
  }

  const base = preferMainline ? [...corridorMains, ...sideTracks] : [...sideTracks, ...corridorMains];
  const nonMriAll = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  return [...base, ...nonMriAll.filter((t) => !base.includes(t))];
}

/**
 * Authentic Stasiun Manggarai (`MRI`, 10 tracks total = 6 Ground `1–6` + 4 Elevated Layang `7–10` / `L1–L4`):
 * - Upper Elevated Deck (`L1–L4` = logical tracks `7–10`, Jakarta Kota <-> Bogor):
 *   - Tracks `7–8` (`L1–L2`, left): Exclusively trains heading toward **Bogor (`TEB -> DP -> BOO`)** (`8` straight mainline, `7` side).
 *   - Tracks `9–10` (`L3–L4`, right): Exclusively trains heading toward **Jakarta Kota (`CKI -> GMR -> JAKK`)** (`9` straight mainline, `10` side).
 * - Lower Ground Deck (Tracks `1–6`, ordered North -> South):
 *   - Tracks `1–2` (North): **Jatinegara (`MTR/JNG`) <-> Gambir (`CKI/GMR`)** (via north descending ramp).
 *   - Tracks `3–4` (Center): **Jatinegara (`MTR/JNG`) <-> Tanah Abang (`SUD/KAT/THB`)**.
 *   - Tracks `5–6` (South): **Tanah Abang (`SUD/THB`) <-> Bogor (`TEB/BKD/BOO`)**.
 */
export function getManggaraiStationPreferredOrder(
  isUpperDeck: boolean,
  travelAxisSign: 1 | -1,
  corridorSegId: string | undefined,
  routeStationIds?: readonly string[],
  nextStationId?: string,
  mustYield = false
): { preferredOrder: number[]; forbiddenTracks: ReadonlySet<number> } {
  const rs = routeStationIds ?? [];
  if (isUpperDeck) {
    // Upper Layang: 7-8 (L1-L2) Bogor; 9-10 (L3-L4) Jakarta Kota
    const headingBogor =
      nextStationId === 'TEB' ||
      nextStationId === 'BKD' ||
      nextStationId === 'CW' ||
      corridorSegId === 'SEG_MRI_TEB' ||
      (rs.length >= 2 &&
        ((travelAxisSign >= 0 && rs.includes('BOO')) ||
          (rs.indexOf('MRI') >= 0 && rs.indexOf('TEB') > rs.indexOf('MRI'))));
    if (headingBogor) {
      return {
        preferredOrder: mustYield ? [7, 8] : [8, 7],
        forbiddenTracks: new Set([1, 2, 3, 4, 5, 6, 9, 10]),
      };
    }
    return {
      preferredOrder: mustYield ? [10, 9] : [9, 10],
      forbiddenTracks: new Set([1, 2, 3, 4, 5, 6, 7, 8]),
    };
  }

  // Ground Level (North -> South: 1-2 JNG<->GMR, 3-4 JNG<->THB, 5-6 THB<->BOO)
  const touchesGambir = rs.includes('GMR') || rs.includes('CKI') || corridorSegId === 'SEG_CKI_MRI';
  const touchesJng = rs.includes('JNG') || rs.includes('MTR') || corridorSegId === 'SEG_MRI_MTR';
  const touchesThb = rs.includes('SUD') || rs.includes('KAT') || rs.includes('THB') || corridorSegId === 'SEG_SUD_MRI';
  const touchesBogor = rs.includes('TEB') || rs.includes('BOO') || rs.includes('BKD') || corridorSegId === 'SEG_MRI_TEB' || corridorSegId === 'SEG_MRI_BKD';

  if (touchesGambir && touchesJng) {
    return {
      preferredOrder: travelAxisSign >= 0 ? [2, 1, 4, 3] : [1, 2, 3, 4],
      forbiddenTracks: new Set([7, 8, 9, 10]),
    };
  }
  if (touchesThb && touchesBogor) {
    return {
      preferredOrder: travelAxisSign >= 0 ? [6, 5, 4, 3] : [5, 6, 3, 4],
      forbiddenTracks: new Set([7, 8, 9, 10]),
    };
  }
  return {
    preferredOrder: travelAxisSign >= 0 ? [4, 3, 2, 1, 6, 5] : [3, 4, 1, 2, 5, 6],
    forbiddenTracks: new Set([7, 8, 9, 10]),
  };
}

/**
 * Authentic Stasiun Kampung Bandan (`KPB`, 2-Level Crossing Station, 8 tracks):
 * - Lower Level (Tracks 1–6, 2 platforms):
 *   - Tracks `4–5`: Straight double track connecting **Pasar Senen (`RJW/KMO/PSE`) <-> Angke (`AK/DU`)**.
 *   - Track `6`: Lower passing loop.
 *   - Tracks `1–3`: Stabling / emplasemen sidings.
 * - Upper Level (Tracks 7–8, 2 platforms):
 *   - Tracks `7–8`: Elevated line connecting **Jakarta Kota (`JAKK`) <-> Tanjung Priok (`AC/TPK`)**.
 */
export function getKampungBandanPreferredOrder(
  isUpperDeck: boolean,
  travelAxisSign: 1 | -1,
  mustYield = false
): { preferredOrder: number[]; forbiddenTracks: ReadonlySet<number> } {
  if (isUpperDeck) {
    const main = travelAxisSign >= 0 ? 8 : 7;
    const alt = main === 8 ? 7 : 8;
    return {
      preferredOrder: [main, alt],
      forbiddenTracks: new Set([1, 2, 3, 4, 5, 6]),
    };
  }
  const ownMain = travelAxisSign >= 0 ? 5 : 4;
  return {
    preferredOrder: mustYield ? [6, ownMain, 3, 2, 1] : [ownMain, 6, 3, 2, 1],
    forbiddenTracks: new Set([7, 8]),
  };
}

/**
 * Authentic Stasiun Jatinegara (`JNG`, 6 tracks North -> South):
 * - Track `1`: Emplasemen / siding KA Jarak Jauh (connected to NE Depo Jatinegara!).
 * - Tracks `2–3`: Straight double track **KA Jarak Jauh** connecting **Pasar Senen (`SEG_POK_JNG`) <-> Bekasi DDT Utara (`SEG_JNG_KLD`)**.
 * - Tracks `4–5`: Straight double track **KRL** connecting **Matraman (`SEG_MTR_JNG`) <-> Bekasi DDT Selatan (`SEG_JNG_KLD`)**.
 * - Track `6`: Emplasemen / siding KRL.
 */
export function getJatinegaraPreferredOrder(
  travelAxisSign: 1 | -1,
  isKrl: boolean,
  mustYield: boolean,
  _routeStationIds?: readonly string[],
  _corridorSegId?: string
): { preferredOrder: number[]; forbiddenTracks: ReadonlySet<number> } {
  if (isKrl) {
    const mainKrl = travelAxisSign >= 0 ? 5 : 4;
    const oppKrl = mainKrl === 5 ? 4 : 5;
    return {
      preferredOrder: mustYield ? [6, mainKrl] : [mainKrl, 6],
      forbiddenTracks: new Set([1, 2, 3, oppKrl]),
    };
  }
  const mainKajj = travelAxisSign >= 0 ? 3 : 2;
  const oppKajj = mainKajj === 3 ? 2 : 3;
  return {
    preferredOrder: mustYield ? [1, mainKajj] : [mainKajj, 1],
    forbiddenTracks: new Set([4, 5, 6, oppKajj]),
  };
}

/**
 * Authentic Stasiun Tanah Abang (`THB`, 6 tracks & 4 platforms, ordered Left/West -> Right/East):
 * - Tracks `1–2`: Kereta arah **Rangkasbitung / Serpong (`SEG_THB_PLM`)**.
 * - Track `3`: Emplasemen / stabling.
 * - Tracks `4–5`: Kereta arah **Angke / Duri (`SEG_DU_THB`) <-> Manggarai (`SEG_THB_KAT`)**.
 * - Track `6`: Emplasemen / stabling.
 */
export function getTanahAbangPreferredOrder(
  travelAxisSign: 1 | -1,
  corridorSegId: string | undefined,
  routeStationIds?: readonly string[],
  mustYield = false
): { preferredOrder: number[]; forbiddenTracks: ReadonlySet<number> } {
  const rs = routeStationIds ?? [];
  const isRangkasLine =
    corridorSegId === 'SEG_THB_PLM' ||
    rs.includes('PLM') ||
    rs.includes('KBY') ||
    rs.includes('SRP') ||
    rs.includes('RK');
  if (isRangkasLine) {
    const main = travelAxisSign >= 0 ? 2 : 1;
    const alt = main === 2 ? 1 : 2;
    return {
      preferredOrder: mustYield ? [alt, main, 3] : [main, alt, 3],
      forbiddenTracks: new Set([4, 5]),
    };
  }
  const main = travelAxisSign >= 0 ? 5 : 4;
  const opp = main === 5 ? 4 : 5;
  return {
    preferredOrder: mustYield ? [6, 3, main] : [main, 6, 3],
    forbiddenTracks: new Set([1, 2, opp]),
  };
}

/**
 * Authentic Stasiun Duri (`DU`, 5 tracks, ordered Left/West -> Right/East):
 * - Tracks `1–2`: Kereta arah **Tangerang (`SEG_DU_GRG`)**.
 * - Tracks `3–4`: Kereta arah **Angke (`SEG_AK_DU`) <-> Tanah Abang (`SEG_DU_THB`)**.
 * - Track `5`: Emplasemen / stabling.
 */
export function getDuriPreferredOrder(
  travelAxisSign: 1 | -1,
  corridorSegId: string | undefined,
  routeStationIds?: readonly string[],
  mustYield = false
): { preferredOrder: number[]; forbiddenTracks: ReadonlySet<number> } {
  const rs = routeStationIds ?? [];
  const isTangerangLine =
    corridorSegId === 'SEG_DU_GRG' ||
    rs.includes('GRG') ||
    rs.includes('PSG') ||
    rs.includes('TNG') ||
    rs.includes('BST');
  if (isTangerangLine) {
    const main = travelAxisSign >= 0 ? 2 : 1;
    const alt = main === 2 ? 1 : 2;
    return {
      preferredOrder: [main, alt, 5],
      forbiddenTracks: new Set([3, 4]),
    };
  }
  const main = travelAxisSign >= 0 ? 4 : 3;
  const opp = main === 4 ? 3 : 4;
  return {
    preferredOrder: mustYield ? [5, main] : [main, 5],
    forbiddenTracks: new Set([1, 2, opp]),
  };
}

/**
 * Resolves an exclusive KRL Commuter Depot (ONLY Depok `DP`, Manggarai `MRI`, Bukit Duri `BKD`, plus custom KRL depots).
 * Returns null if none of the KRL depots exist / are unlocked (when `requireUnlocked` is true).
 */
export function resolveEffectiveKrlDepotStation(
  stations: Record<string, Station>,
  nearStationId?: string,
  requireUnlocked = true
): Station | null {
  if (nearStationId && isKrlDepotStation(nearStationId, stations)) {
    const exact = stations[nearStationId];
    if (exact && (!requireUnlocked || exact.unlocked)) return exact;
  }
  const refSt = nearStationId ? stations[nearStationId] : undefined;
  let best: Station | null = null;
  let bestDistSq = Infinity;
  const candidateIds = new Set<string>(['MRI', 'BKD', 'DP']);
  for (const st of Object.values(stations)) {
    if (st.hasDepot && (st.depotType === 'krl' || st.depotType === 'mixed')) {
      candidateIds.add(st.id);
    }
  }
  for (const depId of candidateIds) {
    const cand = stations[depId];
    if (!cand) continue;
    if (!isKrlDepotStation(depId, stations)) continue;
    if (requireUnlocked && !cand.unlocked) continue;
    const dSq = refSt ? (cand.lat - refSt.lat) ** 2 + (cand.lng - refSt.lng) ** 2 : 0;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = cand;
    }
  }
  return best;
}

/**
 * Migrates any trainsets, deployed spare locomotives, or rescue units that were previously stabled
 * in a no-depot station (`GMR` -> `JAKK` / `JNG`, `PSE`/`CKR`/`BOO` -> `JNG`) or KRL trains in non-KRL depots,
 * and syncs authentic Daop 1 track limits + DDT/Double-Track flags.
 */
export function migrateDaop1InfrastructureAndDepots(state: GameState): void {
  // 1. Enforce authentic Daop 1 station track counts & no-depot flags
  if (state.stations.GMR) {
    state.stations.GMR.hasDepot = false;
    state.stations.GMR.platformCount = 4;
    state.stations.GMR.maxPlatformCount = 4;
  }
  if (state.stations.PSE) {
    state.stations.PSE.hasDepot = false;
    state.stations.PSE.platformCount = 6;
    state.stations.PSE.maxPlatformCount = 6;
  }
  if (state.stations.JNG) {
    state.stations.JNG.stationClass = 'besar';
    state.stations.JNG.hasDepot = true;
    state.stations.JNG.platformCount = 6;
    state.stations.JNG.maxPlatformCount = 6;
  }
  if (state.stations.JAKK) {
    state.stations.JAKK.hasDepot = true;
    state.stations.JAKK.platformCount = 12;
    state.stations.JAKK.maxPlatformCount = 12;
  }
  if (state.stations.MRI) {
    state.stations.MRI.hasDepot = true;
    state.stations.MRI.platformCount = 10;
    state.stations.MRI.maxPlatformCount = 10;
  }
  if (state.stations.KPB) {
    state.stations.KPB.platformCount = 8;
    state.stations.KPB.maxPlatformCount = 8;
  }
  if (state.stations.THB) {
    state.stations.THB.platformCount = 6;
    state.stations.THB.maxPlatformCount = 6;
  }
  if (state.stations.DU) {
    state.stations.DU.platformCount = 5;
    state.stations.DU.maxPlatformCount = 5;
  }
  if (state.stations.BKS) {
    state.stations.BKS.platformCount = 8;
    state.stations.BKS.maxPlatformCount = 8;
  }
  if (state.stations.CKR) {
    state.stations.CKR.hasDepot = false;
    state.stations.CKR.platformCount = 8;
    state.stations.CKR.maxPlatformCount = 8;
  }
  if (state.stations.BKD) {
    state.stations.BKD.hasDepot = true;
    state.stations.BKD.krlOnly = true;
    state.stations.BKD.platformCount = 2;
    state.stations.BKD.maxPlatformCount = 2;
  }
  if (state.stations.MTR) {
    state.stations.MTR.krlOnly = true;
    state.stations.MTR.platformCount = 2;
    state.stations.MTR.maxPlatformCount = 2;
  }
  if (state.stations.PSM) {
    state.stations.PSM.platformCount = Math.max(4, state.stations.PSM.platformCount ?? 4);
    state.stations.PSM.maxPlatformCount = 4;
  }
  if (state.stations.DP) {
    state.stations.DP.hasDepot = true;
    state.stations.DP.platformCount = Math.max(4, state.stations.DP.platformCount ?? 4);
    state.stations.DP.maxPlatformCount = 6;
  }
  if (state.stations.CTA) {
    state.stations.CTA.platformCount = Math.max(4, state.stations.CTA.platformCount ?? 4);
    state.stations.CTA.maxPlatformCount = 4;
  }
  if (state.stations.BOO) {
    state.stations.BOO.hasDepot = false;
    state.stations.BOO.platformCount = Math.max(8, state.stations.BOO.platformCount ?? 8);
    state.stations.BOO.maxPlatformCount = 8;
  }
  for (const ddtStId of DDT_SMALL_STATION_IDS) {
    const st = state.stations[ddtStId];
    if (st) {
      st.platformCount = 4;
      st.maxPlatformCount = 4;
    }
  }
  for (const bksCkrStId of BKS_CKR_SMALL_STATION_IDS) {
    const st = state.stations[bksCkrStId];
    if (st) {
      st.platformCount = 4;
      st.maxPlatformCount = 4;
    }
  }
  for (const segId of DDT_SEGMENT_IDS) {
    const seg = state.segments[segId];
    if (seg) {
      seg.isDoubleTrack = true;
      seg.isDoubleDoubleTrack = true;
    }
  }
  for (const segId of ['SEG_BKS_BKST', 'SEG_BKST_TB', 'SEG_TB_CIT', 'SEG_CIT_MTM', 'SEG_MTM_CKR']) {
    const seg = state.segments[segId];
    if (seg) {
      seg.isDoubleTrack = true;
      seg.isDoubleDoubleTrack = false;
    }
  }

  // 2. Relocate any trainsets stuck in GMR / PSE / CKR / BOO depots to JAKK or JNG, and KRL EMU trains into exclusive KRL Depots (DP, MRI, BKD)!
  let gmrAssignIdx = 0;
  for (const ts of Object.values(state.trainsets)) {
    const isKrlEmu = ts.locoSpecId.startsWith('KRL_');
    if (isKrlEmu) {
      const krlDep =
        resolveEffectiveKrlDepotStation(state.stations, ts.homeDepotId, true) ??
        resolveEffectiveKrlDepotStation(state.stations, ts.lastStationId, false);
      if (krlDep) {
        if (!KRL_DEPOT_STATION_IDS.has(ts.homeDepotId)) {
          ts.homeDepotId = krlDep.id;
        }
        if (ts.stablingDepotStationId && !KRL_DEPOT_STATION_IDS.has(ts.stablingDepotStationId)) {
          ts.stablingDepotStationId = krlDep.id;
        }
        if (
          (ts.stablingLocation === 'depot' || ts.status === 'parked') &&
          !KRL_DEPOT_STATION_IDS.has(ts.stablingDepotStationId ?? ts.lastStationId)
        ) {
          ts.stablingDepotStationId = krlDep.id;
          if (ts.status === 'parked') {
            ts.lastStationId = krlDep.id;
            ts.stablingLocation = 'depot';
            ts.assignedPlatformTrack = null;
          }
        }
      }
      continue;
    }

    const depotRef = ts.stablingDepotStationId;
    const isStabledAtNoDepot =
      (depotRef && (NO_DEPOT_STATION_IDS.has(depotRef) || KRL_ONLY_DEPOT_STATION_IDS.has(depotRef))) ||
      ((ts.stablingLocation === 'depot' || ts.status === 'parked') &&
        (NO_DEPOT_STATION_IDS.has(ts.lastStationId) || KRL_ONLY_DEPOT_STATION_IDS.has(ts.lastStationId)) &&
        (!depotRef || NO_DEPOT_STATION_IDS.has(depotRef) || KRL_ONLY_DEPOT_STATION_IDS.has(depotRef)));
    if (isStabledAtNoDepot) {
      const originNoDepot = depotRef && NO_DEPOT_STATION_IDS.has(depotRef) ? depotRef : ts.lastStationId;
      let targetDepotId: string | null = null;
      if (originNoDepot === 'GMR') {
        const jakkOk = Boolean(state.stations.JAKK?.unlocked);
        const jngOk = Boolean(state.stations.JNG?.unlocked);
        if (jakkOk && jngOk) {
          targetDepotId = gmrAssignIdx++ % 2 === 0 ? 'JAKK' : 'JNG';
        } else if (jakkOk) {
          targetDepotId = 'JAKK';
        } else if (jngOk) {
          targetDepotId = 'JNG';
        } else {
          targetDepotId = resolveEffectiveDepotStation(state.stations, 'GMR', false)?.id ?? 'JAKK';
        }
      } else {
        targetDepotId = resolveEffectiveDepotStation(state.stations, originNoDepot, false)?.id ?? 'JNG';
      }
      if (targetDepotId) {
        ts.stablingDepotStationId = targetDepotId;
        if (ts.status === 'parked') {
          ts.stablingLocation = 'depot';
          ts.assignedPlatformTrack = null;
        }
      }
    }
  }

  // 3. Relocate any spare deployed locomotives or rescue units stationed at GMR / PSE to JAKK / JNG
  if (state.stationLocoDepots) {
    for (const noDepId of NO_DEPOT_STATION_IDS) {
      const moved = state.stationLocoDepots[noDepId];
      if (!moved) continue;
      const targetId = resolveEffectiveDepotStation(state.stations, noDepId, false)?.id ?? 'JNG';
      const bucket = (state.stationLocoDepots[targetId] = {
        ...(state.stationLocoDepots[targetId] ?? {}),
      });
      for (const [locoId, qty] of Object.entries(moved)) {
        if (qty > 0) bucket[locoId] = (bucket[locoId] ?? 0) + qty;
      }
      delete state.stationLocoDepots[noDepId];
    }
  }
  if (state.rescueUnits) {
    for (const ru of Object.values(state.rescueUnits)) {
      if (NO_DEPOT_STATION_IDS.has(ru.homeDepotStationId)) {
        const targetId = resolveEffectiveDepotStation(state.stations, ru.homeDepotStationId, false)?.id ?? 'JNG';
        ru.homeDepotStationId = targetId;
        if (ru.status === 'standby' && NO_DEPOT_STATION_IDS.has(ru.currentStationId)) {
          ru.currentStationId = targetId;
        }
      }
    }
  }
}

export function getStationPlatformUpgradeCost(
  station: Pick<Station, 'stationClass' | 'platformCount' | 'maxPlatformCount'>,
  state?: GameState
): number | null {
  const cur = getStationPlatformCount(station);
  const max = getStationMaxPlatformCount(station);
  if (cur >= max) return null;
  const cfg = STATION_PLATFORM_CONFIG[station.stationClass] ?? STATION_PLATFORM_CONFIG.menengah;
  const upgradesDone = Math.max(0, cur - cfg.defaultCount);
  return getInfrastructureProjectCost(state, 'platform', cfg.baseUpgradeCostRp + upgradesDone * cfg.stepUpgradeCostRp);
}

/**
 * Whether trains based at this station can reach a depot next to it: a depot at the station itself,
 * or a separate depot node joined to it by one open track.
 */
export function hasDepotAccess(
  state: Pick<GameState, 'stations' | 'segments'>,
  stationId: string
): boolean {
  if (state.stations[stationId]?.hasDepot) return true;
  return Object.values(state.segments).some((seg) => {
    if (!seg.unlocked || (seg.fromId !== stationId && seg.toId !== stationId)) return false;
    const other = state.stations[seg.fromId === stationId ? seg.toId : seg.fromId];
    return Boolean(other?.isDepotOnly && other.hasDepot && other.unlocked);
  });
}

/** Returns true if this station has no own Depo and instead stables its trains at partner nearby Depots (e.g. GMR -> JAKK / JNG). */
export function stationUsesRemoteDepot(stationId: string | undefined): boolean {
  if (!stationId) return false;
  return Boolean(REMOTE_DEPOT_FALLBACK_IDS[stationId]?.length);
}

/**
 * Whether a station physically has its own Depo stabling yard:
 * Active on stations with `hasDepot`, plus 'besar' & 'menengah' stations,
 * EXCEPT explicit no-depot stations such as Jakarta Gambir (`GMR`) and Pasar Senen (`PSE`).
 */
export function stationSupportsDepotStabling(
  station: Pick<Station, 'id' | 'stationClass' | 'hasDepot' | 'depotType'> | undefined,
  isKrlTrain = false
): boolean {
  if (!station) return false;
  if (isKrlTrain) {
    if (station.hasDepot === false) return false;
    if (station.depotType === 'krl' || station.depotType === 'mixed') return Boolean(station.hasDepot);
    if (station.depotType === 'intercity') return false;
    return KRL_DEPOT_STATION_IDS.has(station.id);
  }
  if (station.depotType === 'krl') return false;
  if ((NO_DEPOT_STATION_IDS.has(station.id) && !station.hasDepot) || (KRL_ONLY_DEPOT_STATION_IDS.has(station.id) && station.depotType !== 'intercity' && station.depotType !== 'mixed')) return false;
  return Boolean(station.hasDepot) || station.stationClass === 'besar' || station.stationClass === 'menengah';
}

/**
 * Whether a station displays a visual Depo facility on the map:
 * Always shown on stations with `hasDepot` or 'besar' class,
 * EXCEPT explicit no-depot stations such as Jakarta Gambir (`GMR`) unless explicitly enabled via Track Editor.
 */
export function stationHasMapDepot(
  station: Pick<Station, 'id' | 'stationClass' | 'hasDepot'> | undefined
): boolean {
  if (!station) return false;
  if (NO_DEPOT_STATION_IDS.has(station.id) && !station.hasDepot) return false;
  return station.stationClass === 'besar' || Boolean(station.hasDepot);
}

/**
 * Resolves the physical Depo station where trains from `stationId` are stored when idle:
 * - For KRL EMU trains (`isKrlTrain = true`): STRICTLY returns one of the 4 official KRL Depots
 *   (`DP`, `MRI`, `BKD`, `BOO`), never a KA Jarak Jauh depot!
 * - For KA Jarak Jauh / Freight (`isKrlTrain = false`): returns `stationId` if it has a KAJJ depot,
 *   or the best partner KAJJ depot (excluding KRL-only `BKD`!).
 */
export function resolveEffectiveDepotStation(
  stations: Record<string, Station>,
  stationId: string | undefined,
  isKrlTrain = false
): Station | null {
  if (isKrlTrain) {
    return (
      resolveEffectiveKrlDepotStation(stations, stationId, true) ??
      resolveEffectiveKrlDepotStation(stations, stationId, false)
    );
  }
  if (!stationId) return null;
  const st = stations[stationId];
  if (st && stationSupportsDepotStabling(st, false)) return st;

  const preferred = REMOTE_DEPOT_FALLBACK_IDS[stationId] ?? [];
  for (const candId of preferred) {
    const cand = stations[candId];
    if (cand && cand.unlocked && stationSupportsDepotStabling(cand, false)) return cand;
  }
  for (const candId of preferred) {
    const cand = stations[candId];
    if (cand && stationSupportsDepotStabling(cand, false)) return cand;
  }

  let best: Station | null = null;
  let bestDistSq = Infinity;
  for (const cand of Object.values(stations)) {
    if (!cand.unlocked || !stationSupportsDepotStabling(cand, false)) continue;
    const dSq = st ? (cand.lat - st.lat) ** 2 + (cand.lng - st.lng) ** 2 : 0;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = cand;
    }
  }
  return best;
}

/** Computes which 1-based platform tracks (1..N) at a station are currently occupied or reserved by approaching trains */
export function getStationPlatformOccupancy(
  trainsets: Record<string, Trainset>,
  stationId: string,
  excludeTrainId?: string
): Map<number, Trainset> {
  const occ = new Map<number, Trainset>();
  for (const ts of Object.values(trainsets)) {
    if (ts.id === excludeTrainId) continue;
    if (ts.status === 'maintenance') continue;
    if (ts.stablingLocation === 'depot' || ts.stablingLocation === 'balai_yasa') continue;

    // 1. Physically staged at a station platform (either departure station or nearby staging station)
    const physStationId =
      ts.stablingLocation === 'station_platform' && ts.stagingStationId
        ? ts.stagingStationId
        : ts.lastStationId;
    if (
      physStationId === stationId &&
      ts.status !== 'running' &&
      !(ts.signalStopProgress && ts.signalStopProgress > 0.05) &&
      ts.assignedPlatformTrack &&
      ts.assignedPlatformTrack >= 1
    ) {
      if (!occ.has(ts.assignedPlatformTrack)) {
        occ.set(ts.assignedPlatformTrack, ts);
      }
    }

    // 2. Actively approaching this station with a locked destination platform track
    if (
      ts.status === 'running' &&
      ts.approachingPlatformTrack &&
      ts.approachingPlatformTrack >= 1 &&
      ts.lastStationId !== stationId &&
      ts.signalBlockedSegId === undefined
    ) {
      // Reserve approaching track only when approachingPlatformTrack matches this station (checked via optional helper below)
    }
  }
  return occ;
}

/**
 * Finds an unoccupied platform track (1..platformCount) at a station, or null if all full.
 * Supports direction-aware PPKA track preference (e.g. Track II/III straight mainlines on 4+ track hubs,
 * Track I/IV outer diverging loops for stopping/local/yielding trains) and respects reserved approaching tracks.
 */
export function findAvailablePlatformTrack(
  station: Station,
  trainsets: Record<string, Trainset>,
  excludeTrainId?: string,
  preferredTrack?: number | null,
  reservedTracks?: ReadonlySet<number>,
  preferredOrder?: readonly number[],
  forbiddenTracks?: ReadonlySet<number>
): number | null {
  const total = getStationTrackCount(station);
  const occ = getStationPlatformOccupancy(trainsets, station.id, excludeTrainId);
  const isFree = (t: number) =>
    t >= 1 &&
    t <= total &&
    !occ.has(t) &&
    !(reservedTracks && reservedTracks.has(t)) &&
    !(forbiddenTracks && forbiddenTracks.has(t));

  if (preferredTrack && isFree(preferredTrack)) {
    return preferredTrack;
  }
  if (preferredOrder && preferredOrder.length > 0) {
    for (const track of preferredOrder) {
      if (isFree(track)) return track;
    }
  }
  for (let track = 1; track <= total; track++) {
    if (isFree(track)) return track;
  }
  return null;
}

export interface StationMainlineMapping {
  /** Straight mainline track on station -across side (top/left-of-axis) */
  negMainTrack: number;
  /** Straight mainline track on station +across side (bottom/right-of-axis; equals negMainTrack on single-track) */
  posMainTrack: number;
  /** Straight-through mainline track numbers (1 on single-track, 2 on double-track) */
  mainlineTracks: number[];
  /** Diverging side/loop tracks on -across side (ordered closest-to-mainline first) */
  negSideTracks: number[];
  /** Diverging side/loop tracks on +across side (ordered closest-to-mainline first) */
  posSideTracks: number[];
  /** All diverging side/loop platform tracks (peron samping / jalur belok) */
  sideTracks: number[];
}

/** Mainline mapping read from the numbered tracks of a map-editor station layout, or null without one. */
function getDrawnMainlineMapping(
  stationId: string,
  isDoubleTrackStation: boolean
): StationMainlineMapping | null {
  const layout = getActiveMapOverrides().stationLayouts[stationId];
  const tracks = (Array.isArray(layout?.tracks) ? layout.tracks : [])
    .filter(
      (t): t is typeof t & { trackNo: number } =>
        typeof t.trackNo === 'number' && isStationTrackRole(t.role)
    )
    .sort((a, b) => a.slotIndex - b.slotIndex);
  const mains = tracks.filter((t) => t.role === 'mainline');
  if (mains.length === 0) return null;
  // Right-hand running uses the innermost mainline on each side of the station axis
  const negMain = mains.filter((t) => t.slotIndex < 0).at(-1) ?? mains[0];
  const posMain = mains.find((t) => t.slotIndex > 0) ?? mains[mains.length - 1];
  const centerMain = mains.reduce((best, t) =>
    Math.abs(t.slotIndex) < Math.abs(best.slotIndex) ? t : best
  );
  const loops = tracks.filter((t) => t.role !== 'mainline');
  const middle = isDoubleTrackStation
    ? (negMain.slotIndex + posMain.slotIndex) / 2
    : centerMain.slotIndex;
  const negSideTracks = loops.filter((t) => t.slotIndex < middle).map((t) => t.trackNo).reverse();
  const posSideTracks = loops.filter((t) => t.slotIndex >= middle).map((t) => t.trackNo);
  return {
    negMainTrack: isDoubleTrackStation ? negMain.trackNo : centerMain.trackNo,
    posMainTrack: isDoubleTrackStation ? posMain.trackNo : centerMain.trackNo,
    mainlineTracks: mains.map((t) => t.trackNo),
    negSideTracks,
    posSideTracks,
    sideTracks: [...negSideTracks, ...posSideTracks],
  };
}

/**
 * Canonical mapping between 1-based platform track numbers and straight mainlines vs diverging side loops
 * shared identically by simulation dispatch (`engine.ts`), PPKA signaling (`blockSignaling.ts`),
 * and 2D emplasemen geometry (`stationEmplasemen2D.ts`).
 *
 * Double-track stations ALWAYS lock their 2 straight mainlines to exact ±DOUBLE_TRACK_LANE_OFFSET:
 * - 2J: I (-0.55) & II (+0.55) straight mainlines; no side loops
 * - 3J: II (-0.55) & III (+0.55) straight mainlines; I = side passing loop
 * - 4J: II (-0.55) & III (+0.55) straight mainlines; I & IV = side loops
 * - 5J: II (-0.55) & III (+0.55) straight mainlines; I, IV, V = side loops
 * - 6J+: III (-0.55) & IV (+0.55) straight mainlines; II, I (top) & V, VI+ (bottom) = side loops
 *
 * Single-track stations ALWAYS lock their 1 straight mainline to exact 0.0 centerline:
 * - 2J: I (0.0) straight mainline; II = side passing loop
 * - 3J+: II (0.0) straight mainline; I & III+ = side passing loops (symmetric Solo Balapan standard)
 *
 * With `stationId`, a station layout drawn in the map editor takes precedence over these defaults, because
 * its author may number the tracks differently.
 */
export function getStationMainlineMapping(
  platformCount: number,
  isDoubleTrackStation: boolean,
  stationId?: string
): StationMainlineMapping {
  const drawn = stationId ? getDrawnMainlineMapping(stationId, isDoubleTrackStation) : null;
  if (drawn) return drawn;
  const n = Math.max(1, Math.floor(platformCount));
  if (n <= 1) {
    return {
      negMainTrack: 1,
      posMainTrack: 1,
      mainlineTracks: [1],
      negSideTracks: [],
      posSideTracks: [],
      sideTracks: [],
    };
  }

  if (isDoubleTrackStation) {
    if (n === 2) {
      return {
        negMainTrack: 1,
        posMainTrack: 2,
        mainlineTracks: [1, 2],
        negSideTracks: [],
        posSideTracks: [],
        sideTracks: [],
      };
    }
    if (n === 3) {
      return {
        negMainTrack: 2,
        posMainTrack: 3,
        mainlineTracks: [2, 3],
        negSideTracks: [1],
        posSideTracks: [],
        sideTracks: [1],
      };
    }
    if (n === 4 || n === 5) {
      const posSideTracks = n === 4 ? [4] : [4, 5];
      return {
        negMainTrack: 2,
        posMainTrack: 3,
        mainlineTracks: [2, 3],
        negSideTracks: [1],
        posSideTracks,
        sideTracks: [1, ...posSideTracks],
      };
    }
    // 6+ tracks: symmetric center straight mainlines III (-0.55) & IV (+0.55), outer loops II/I and V/VI+
    const extraPos: number[] = [];
    for (let t = 5; t <= n; t++) extraPos.push(t);
    return {
      negMainTrack: 3,
      posMainTrack: 4,
      mainlineTracks: [3, 4],
      negSideTracks: [2, 1],
      posSideTracks: extraPos,
      sideTracks: [2, 1, ...extraPos],
    };
  }

  // Single-track stations
  if (n === 2) {
    return {
      negMainTrack: 1,
      posMainTrack: 1,
      mainlineTracks: [1],
      negSideTracks: [],
      posSideTracks: [2],
      sideTracks: [2],
    };
  }
  const posSideTracks: number[] = [];
  for (let t = 3; t <= n; t++) posSideTracks.push(t);
  return {
    negMainTrack: 2,
    posMainTrack: 2,
    mainlineTracks: [2],
    negSideTracks: [1],
    posSideTracks,
    sideTracks: [1, ...posSideTracks],
  };
}

/**
 * Returns the exact straight-through mainline track number aligned with a train's incoming rail
 * (`approachAxisSign === 1` -> moving along station +axis -> right-hand rail is +across = `posMainTrack`;
 *  `approachAxisSign === -1` -> moving along station -axis -> right-hand rail is -across = `negMainTrack`).
 */
export function getStraightMainlineTrack(
  platformCount: number,
  isDoubleTrackStation: boolean,
  approachAxisSign: 1 | -1,
  stationId?: string
): number {
  const mapping = getStationMainlineMapping(platformCount, isDoubleTrackStation, stationId);
  if (!isDoubleTrackStation) return mapping.posMainTrack;
  return approachAxisSign >= 0 ? mapping.posMainTrack : mapping.negMainTrack;
}

/**
 * Returns the opposing direction's straight mainline track on a double-track station
 * (`null` on single-track stations where the sole mainline is bidirectional).
 * Used to enforce strict one-way double-track discipline so trains NEVER stop on the opposing rail!
 */
export function getOpposingMainlineTrack(
  platformCount: number,
  isDoubleTrackStation: boolean,
  travelAxisSign: 1 | -1,
  stationId?: string
): number | null {
  if (!isDoubleTrackStation) return null;
  const mapping = getStationMainlineMapping(platformCount, isDoubleTrackStation, stationId);
  if (mapping.posMainTrack === mapping.negMainTrack) return null;
  return travelAxisSign >= 0 ? mapping.negMainTrack : mapping.posMainTrack;
}

/**
 * Returns preferred PPKA platform track ordering for a station based on its layout and train role:
 * - **Straight-through LS OR normal/brief station stop without crossing/overtake (`preferMainline = true`)**:
 *   Strictly prefers the exact straight directional mainline (`primaryMain`, ZERO wesel switch!),
 *   falling back to own-side loops and other side loops only if physically blocked.
 * - **Yielding for crossing (`bersilang`), overtake (`disusul`), or terminus turnaround (`preferMainline = false`)**:
 *   Strictly prefers **side/loop platforms (`peron samping / jalur belok`)** first (starting on the train's
 *   own side of the station so it avoids crossing the opposing mainline!), keeping straight mainlines
 *   wide open for overtaking/express traffic!
 * - **Strict One-Way Double-Track Rule**: On double-track stations (`primaryMain !== secondaryMain`),
 *   the opposite direction's mainline (`secondaryMain`) is EXCLUDED unless `allowOppositeMainline === true`.
 */
export function getPreferredPlatformOrder(
  platformCount: number,
  isDoubleTrackStation: boolean,
  travelAxisSign: 1 | -1,
  preferMainline: boolean,
  allowOppositeMainline = false,
  stationId?: string
): number[] {
  const all = Array.from({ length: Math.max(1, platformCount) }, (_, i) => i + 1);
  const map = getStationMainlineMapping(platformCount, isDoubleTrackStation, stationId);
  const primaryMain = travelAxisSign >= 0 ? map.posMainTrack : map.negMainTrack;
  const secondaryMain = travelAxisSign >= 0 ? map.negMainTrack : map.posMainTrack;
  const hasDistinctOpposingMain = isDoubleTrackStation && primaryMain !== secondaryMain;
  const mainOrder =
    !hasDistinctOpposingMain || !allowOppositeMainline
      ? [primaryMain]
      : [primaryMain, secondaryMain];
  const sameSideLoops = travelAxisSign >= 0 ? map.posSideTracks : map.negSideTracks;
  const otherSideLoops = travelAxisSign >= 0 ? map.negSideTracks : map.posSideTracks;
  const sideOrder = [...sameSideLoops, ...otherSideLoops];

  const base = preferMainline
    ? [...mainOrder, ...sideOrder]
    : [...sideOrder, ...mainOrder];
  const extras = all.filter(
    (t) => !base.includes(t) && (!hasDistinctOpposingMain || allowOppositeMainline || t !== secondaryMain)
  );
  return [...base, ...extras];
}

/**
 * Determines whether an idle/waiting train at a station should be stabled in Depo
 * vs staged at a Station Platform:
 * - Trains ALREADY resting in Depo stay in Depo until <= 30 min (`DEPOT_TO_STATION_LEAD_SEC`) before departure.
 * - Trains currently at a station platform / just arrived NEVER shunt to Depo if next departure is within
 *   <= 2 hours (`SHORT_LAYOVER_NO_SHUNT_SEC`); they stay on an available platform at the departure station or a nearby station!
 */
export function shouldTrainBeInDepot(
  train: Trainset,
  station: Station | undefined,
  simTimeSec: number
): boolean {
  if (!station) return false;
  const isKrl = train.locoSpecId.startsWith('KRL_');
  const canUseDepot =
    isKrl || stationSupportsDepotStabling(station, false) || stationUsesRemoteDepot(station.id);
  if (!canUseDepot) return false;
  if (train.status === 'parked') return true;
  if (train.status === 'waiting_schedule' || train.status === 'turnaround') {
    const remainingSec =
      train.claimedDepartureSimSec !== undefined
        ? Math.max(0, train.claimedDepartureSimSec - simTimeSec)
        : Math.max(0, train.timerSimSec);
    const thresholdSec =
      train.stablingLocation === 'depot'
        ? DEPOT_TO_STATION_LEAD_SEC
        : SHORT_LAYOVER_NO_SHUNT_SEC;
    return remainingSec > thresholdSec;
  }
  return false;
}

/**
 * Returns distinct map geographic coordinates for a station's Freight Terminal & Siding yard
 * (offset on the opposite quadrant from the Depo spur so map badges never collide).
 */
export function getFreightTerminalGeoPosition(
  station: Pick<Station, 'id' | 'lat' | 'lng' | 'terrain'>
): { lat: number; lng: number } {
  const coastalNorth = station.terrain === 'coastal';
  const latDelta = coastalNorth ? 0.026 : -0.026;
  const lngDelta = station.id === 'YK' ? 0.032 : -0.032;
  return {
    lat: Number((station.lat + latDelta).toFixed(5)),
    lng: Number((station.lng + lngDelta).toFixed(5)),
  };
}

/** Finds an unoccupied 1-based freight siding slot at a station's Freight Terminal, or null if full */
export function findAvailableFreightSidingSlot(
  slotCount: number,
  trainsets: Record<string, Trainset>,
  stationId: string,
  excludeTrainId?: string
): number | null {
  if (slotCount <= 0) return null;
  const occupied = new Set<number>();
  for (const ts of Object.values(trainsets)) {
    if (ts.id === excludeTrainId) continue;
    if (ts.lastStationId !== stationId) continue;
    if (ts.status === 'running' || ts.status === 'maintenance') continue;
    if (ts.stablingLocation === 'depot' || ts.stablingLocation === 'balai_yasa') continue;
    if (ts.assignedFreightSidingSlot && ts.assignedFreightSidingSlot >= 1) {
      occupied.add(ts.assignedFreightSidingSlot);
    }
  }
  for (let slot = 1; slot <= slotCount; slot++) {
    if (!occupied.has(slot)) return slot;
  }
  return null;
}

