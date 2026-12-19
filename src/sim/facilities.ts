import { getInfrastructureProjectCost } from './researchTree';
import type {
  BalaiYasaFacility,
  GameState,
  StartingHub,
  Station,
  StationClass,
  Trainset,
} from './types';

/** Lead time before scheduled departure when an idle train in Depo is shunted to a Station Platform (30 min = 1800s) */
export const DEPOT_TO_STATION_LEAD_SEC = 1800;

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

/** Stations that physically have NO Depo stabling yard (Gambir -> JAKK/JNG; Pasar Senen -> JNG!) */
export const NO_DEPOT_STATION_IDS: ReadonlySet<string> = new Set(['GMR', 'PSE']);

/** Stations that physically have NO Freight Terminal (e.g. Jakarta Gambir — passenger-only executive hub!) */
export const NO_FREIGHT_TERMINAL_STATION_IDS: ReadonlySet<string> = new Set(['GMR']);

/** Preferred off-site Depo stations for no-depot termini */
export const REMOTE_DEPOT_FALLBACK_IDS: Readonly<Record<string, readonly string[]>> = {
  GMR: ['JAKK', 'JNG'],
  PSE: ['JNG'],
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

/** Intermediate small stations along Jatinegara – Bekasi DDT: 6 tracks total (4 platformed + 2 straight platformless KAJJ!) */
export const DDT_SMALL_STATION_IDS: ReadonlySet<string> = new Set([
  'KLD',
  'BUA',
  'KLDB',
  'CUK',
  'KRJ',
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
  KLD: { defaultCount: 6, maxCount: 6 },
  BUA: { defaultCount: 6, maxCount: 6 },
  KLDB: { defaultCount: 6, maxCount: 6 },
  CUK: { defaultCount: 6, maxCount: 6 },
  KRJ: { defaultCount: 6, maxCount: 6 },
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

export function createInitialBalaiYasaMap(
  startingHub: StartingHub
): Record<string, BalaiYasaFacility> {
  const starterId = getStarterBalaiYasaId(startingHub);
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
  const starterId = getStarterBalaiYasaId(state.company.startingHub);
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

export function getStationMaxPlatformCount(
  station: Pick<Station, 'stationClass' | 'maxPlatformCount'> & { id?: string }
): number {
  const fixed = station.id ? STATION_FIXED_TRACK_CONFIG[station.id] : undefined;
  if (fixed) return fixed.maxCount;
  const cfg = STATION_PLATFORM_CONFIG[station.stationClass] ?? STATION_PLATFORM_CONFIG.menengah;
  return Math.max(cfg.defaultCount, station.maxPlatformCount ?? cfg.maxCount);
}

/**
 * Preferred platform tracks for Jatinegara – Bekasi DDT 6-track small stations (`KLD`, `CUK`, `KRJ`):
 * - Track I: North KAJJ westbound WITH platform (diverting wesel)
 * - Track II: North KAJJ westbound straight express WITHOUT platform (melintas langsung lurus!)
 * - Track III: North KAJJ eastbound straight express WITHOUT platform (melintas langsung lurus!)
 * - Track IV: North KAJJ eastbound WITH platform (diverting wesel)
 * - Track V: South KRL westbound straight mainline WITH platform
 * - Track VI: South KRL eastbound straight mainline WITH platform
 */
export function getDdtSmallStationPreferredOrder(
  travelAxisSign: 1 | -1,
  isKrl: boolean,
  isStopping: boolean,
  mustYield: boolean
): { preferredOrder: number[]; forbiddenTracks: ReadonlySet<number> } {
  if (isKrl) {
    // KRL stays strictly on South double track (Track V westbound, Track VI eastbound) — never enters North KAJJ tracks!
    const ownKrl = travelAxisSign >= 0 ? 6 : 5;
    return {
      preferredOrder: [ownKrl],
      forbiddenTracks: new Set([1, 2, 3, 4, ownKrl === 6 ? 5 : 6]),
    };
  }
  // KA Jarak Jauh stays strictly on North double track (Tracks I..IV) — never enters South KRL tracks (V, VI)!
  const straightKajj = travelAxisSign >= 0 ? 3 : 2;
  const platformKajj = travelAxisSign >= 0 ? 4 : 1;
  const oppStraightKajj = travelAxisSign >= 0 ? 2 : 3;
  const oppPlatformKajj = travelAxisSign >= 0 ? 1 : 4;
  // Pass-through KAJJ stays dead-straight on platformless Track II/III (NO wesel!);
  // Stopping or yielding KAJJ diverts to its own-direction platformed Track I/IV!
  const preferredOrder =
    !isStopping && !mustYield
      ? [straightKajj, platformKajj]
      : [platformKajj, straightKajj];
  return {
    preferredOrder,
    forbiddenTracks: new Set([5, 6, oppStraightKajj, oppPlatformKajj]),
  };
}

/**
 * Authentic Jakarta Kota (Beos, 12 tracks I..XII) corridor-to-platform mapping:
 * - Tracks 4–5 (IV–V): Sepur lurus ganda arah Pasar Senen
 * - Tracks 8–9 (VIII–IX): Sepur lurus ganda arah Kampung Bandan
 * - Tracks 11–12 (XI–XII): Sepur lurus ganda arah Manggarai
 * - Tracks 1, 2, 3, 6, 7, 10: Sepur belok untuk kedatangan & keberangkatan
 */
export function getJakartaKotaCorridorPreferredOrder(
  corridorSegId: string | undefined,
  routeStationIds?: readonly string[],
  preferMainline = true
): number[] {
  const isManggaraiLine =
    corridorSegId === 'SEG_JAKK_JAY' ||
    corridorSegId === 'SEG_JAKK_MGB' ||
    Boolean(routeStationIds && (routeStationIds.includes('JAY') || routeStationIds.includes('MGB') || routeStationIds.includes('GMR') || routeStationIds.includes('MRI')));
  const isPasarSenenLine =
    !isManggaraiLine &&
    Boolean(routeStationIds && (routeStationIds.includes('PSE') || routeStationIds.includes('KMO') || routeStationIds.includes('RJW')));
  const isKampungBandanLine =
    !isManggaraiLine &&
    !isPasarSenenLine &&
    (corridorSegId === 'SEG_JAKK_KPB' || corridorSegId === 'SEG_JAKK_AK' || corridorSegId === 'SEG_JAKK_DU');

  const sideTracks = [1, 2, 3, 6, 7, 10];
  let corridorMains: number[];
  if (isManggaraiLine) {
    corridorMains = [11, 12];
  } else if (isPasarSenenLine) {
    corridorMains = [4, 5];
  } else if (isKampungBandanLine) {
    corridorMains = [8, 9];
  } else {
    corridorMains = [8, 9, 4, 5, 11, 12];
  }

  const base = preferMainline ? [...corridorMains, ...sideTracks] : [...sideTracks, ...corridorMains];
  const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  return [...base, ...all.filter((t) => !base.includes(t))];
}

/**
 * Migrates any trainsets, deployed spare locomotives, or rescue units that were previously stabled
 * in a no-depot station (`GMR` -> `JAKK` / `JNG`, `PSE` -> `JNG`) and syncs authentic Daop 1 track limits + DDT flags.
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
  for (const ddtStId of DDT_SMALL_STATION_IDS) {
    const st = state.stations[ddtStId];
    if (st) {
      st.platformCount = 6;
      st.maxPlatformCount = 6;
    }
  }
  for (const segId of DDT_SEGMENT_IDS) {
    const seg = state.segments[segId];
    if (seg) {
      seg.isDoubleTrack = true;
      seg.isDoubleDoubleTrack = true;
    }
  }

  // 2. Relocate any trainsets stuck in GMR / PSE depots to JAKK or JNG (balancing GMR trains between JAKK & JNG!)
  let gmrAssignIdx = 0;
  for (const ts of Object.values(state.trainsets)) {
    const depotRef = ts.stablingDepotStationId;
    const isStabledAtNoDepot =
      (depotRef && NO_DEPOT_STATION_IDS.has(depotRef)) ||
      ((ts.stablingLocation === 'depot' || ts.status === 'parked') &&
        NO_DEPOT_STATION_IDS.has(ts.lastStationId) &&
        (!depotRef || NO_DEPOT_STATION_IDS.has(depotRef)));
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
          targetDepotId = resolveEffectiveDepotStation(state.stations, 'GMR')?.id ?? 'JAKK';
        }
      } else {
        targetDepotId = resolveEffectiveDepotStation(state.stations, originNoDepot)?.id ?? 'JNG';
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
      const targetId = resolveEffectiveDepotStation(state.stations, noDepId)?.id ?? 'JNG';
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
        const targetId = resolveEffectiveDepotStation(state.stations, ru.homeDepotStationId)?.id ?? 'JNG';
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

/** Returns true if this station has no own Depo and instead stables its trains at partner nearby Depots (e.g. GMR -> JAKK / JNG). */
export function stationUsesRemoteDepot(stationId: string | undefined): boolean {
  if (!stationId) return false;
  return Boolean(REMOTE_DEPOT_FALLBACK_IDS[stationId]?.length);
}

/**
 * Whether a station physically has its own Depo stabling yard:
 * Active on stations with `hasDepot`, plus 'besar' & 'menengah' stations,
 * EXCEPT explicit no-depot stations such as Jakarta Gambir (`GMR`).
 */
export function stationSupportsDepotStabling(
  station: Pick<Station, 'id' | 'stationClass' | 'hasDepot'> | undefined
): boolean {
  if (!station) return false;
  if (NO_DEPOT_STATION_IDS.has(station.id)) return false;
  return Boolean(station.hasDepot) || station.stationClass === 'besar' || station.stationClass === 'menengah';
}

/**
 * Whether a station displays a visual Depo facility on the map:
 * Always shown on stations with `hasDepot` or 'besar' class,
 * EXCEPT explicit no-depot stations such as Jakarta Gambir (`GMR`).
 */
export function stationHasMapDepot(
  station: Pick<Station, 'id' | 'stationClass' | 'hasDepot'> | undefined
): boolean {
  if (!station) return false;
  if (NO_DEPOT_STATION_IDS.has(station.id)) return false;
  return station.stationClass === 'besar' || Boolean(station.hasDepot);
}

/**
 * Resolves the physical Depo station where trains from `stationId` are stored when idle:
 * - If `stationId` itself has a Depo (`stationSupportsDepotStabling`), returns that station.
 * - If `stationId` is a no-depot hub like Gambir (`GMR`), returns the best unlocked partner Depo
 *   (`JAKK` Jakarta Kota or `JNG` Jatinegara, falling back to nearest unlocked depot station).
 */
export function resolveEffectiveDepotStation(
  stations: Record<string, Station>,
  stationId: string | undefined
): Station | null {
  if (!stationId) return null;
  const st = stations[stationId];
  if (st && stationSupportsDepotStabling(st)) return st;

  const preferred = REMOTE_DEPOT_FALLBACK_IDS[stationId] ?? [];
  for (const candId of preferred) {
    const cand = stations[candId];
    if (cand && cand.unlocked && stationSupportsDepotStabling(cand)) return cand;
  }
  for (const candId of preferred) {
    const cand = stations[candId];
    if (cand && stationSupportsDepotStabling(cand)) return cand;
  }

  let best: Station | null = null;
  let bestDistSq = Infinity;
  for (const cand of Object.values(stations)) {
    if (!cand.unlocked || !stationSupportsDepotStabling(cand)) continue;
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

    // 1. Physically staged at a station platform
    if (
      ts.lastStationId === stationId &&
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
  const total = getStationPlatformCount(station);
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
 * - 3J+: II (0.0) straight mainline; I & III+ = side passing loops (symmetric Solo Balapan / KAI standard)
 */
export function getStationMainlineMapping(
  platformCount: number,
  isDoubleTrackStation: boolean
): StationMainlineMapping {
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
  approachAxisSign: 1 | -1
): number {
  const mapping = getStationMainlineMapping(platformCount, isDoubleTrackStation);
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
  travelAxisSign: 1 | -1
): number | null {
  if (!isDoubleTrackStation) return null;
  const mapping = getStationMainlineMapping(platformCount, isDoubleTrackStation);
  if (mapping.posMainTrack === mapping.negMainTrack) return null;
  return travelAxisSign >= 0 ? mapping.negMainTrack : mapping.posMainTrack;
}

/** Cached canonical corridor axis angles per `segments` object reference (matches Web Mercator projection) */
const stationAxisAngleCache = new WeakMap<
  GameState['segments'],
  Map<string, { cosA: number; sinA: number }>
>();

function mercatorDelta(from: Pick<Station, 'lat' | 'lng'>, to: Pick<Station, 'lat' | 'lng'>): {
  dx: number;
  dy: number;
} {
  const midLatRad = (((from.lat + to.lat) * 0.5) * Math.PI) / 180;
  const secLat = 1 / Math.max(0.2, Math.cos(midLatRad));
  return {
    dx: to.lng - from.lng,
    dy: -(to.lat - from.lat) * secLat,
  };
}

/**
 * Computes canonical station corridor axis unit vector `(cosA, sinA)` in Web Mercator screen space
 * (`angle` canonicalized to `[-PI/2, +PI/2]`), matching `stationEmplasemen2D.ts` identically.
 */
export function getStationCorridorAxis(
  state: Pick<GameState, 'stations' | 'segments'>,
  stationId: string
): { cosA: number; sinA: number } {
  let cache = stationAxisAngleCache.get(state.segments);
  if (!cache) {
    cache = new Map();
    stationAxisAngleCache.set(state.segments, cache);
  }
  const hit = cache.get(stationId);
  if (hit) return hit;

  const st = state.stations[stationId];
  if (!st) return { cosA: 1, sinA: 0 };

  let sumCos2 = 0;
  let sumSin2 = 0;
  let count = 0;
  for (const seg of Object.values(state.segments)) {
    if (seg.fromId !== stationId && seg.toId !== stationId) continue;
    const otherId = seg.fromId === stationId ? seg.toId : seg.fromId;
    const other = state.stations[otherId];
    if (!other) continue;
    const { dx, dy } = mercatorDelta(st, other);
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    const weight = (seg.unlocked ? 2.5 : 1.0) * (seg.isDoubleTrack ? 1.8 : 1.0);
    const a = Math.atan2(dy, dx);
    sumCos2 += Math.cos(2 * a) * weight;
    sumSin2 += Math.sin(2 * a) * weight;
    count++;
  }

  let axisAngle = count > 0 ? 0.5 * Math.atan2(sumSin2, sumCos2) : 0;
  if (axisAngle > Math.PI * 0.5) axisAngle -= Math.PI;
  if (axisAngle < -Math.PI * 0.5) axisAngle += Math.PI;
  const vec = { cosA: Math.cos(axisAngle), sinA: Math.sin(axisAngle) };
  cache.set(stationId, vec);
  return vec;
}

/**
 * Resolves whether a train travelling from `fromStId` into `toStId` enters along `+axis` (+1) or `-axis` (-1)
 * of `toStId`'s emplasemen, so right-hand running double-track trains stay on their exact straight incoming rail!
 */
export function resolveApproachAxisSign(
  state: Pick<GameState, 'stations' | 'segments'>,
  fromStId: string,
  toStId: string,
  fallbackDir: 1 | -1 = 1
): 1 | -1 {
  const fromSt = state.stations[fromStId];
  const toSt = state.stations[toStId];
  if (!fromSt || !toSt) return fallbackDir;
  const { dx, dy } = mercatorDelta(fromSt, toSt);
  if (Math.hypot(dx, dy) < 1e-6) return fallbackDir;
  const axis = getStationCorridorAxis(state, toStId);
  return dx * axis.cosA + dy * axis.sinA >= 0 ? 1 : -1;
}

/**
 * Resolves whether a train departing `fromStId` toward `toStId` exits along `+axis` (+1) or `-axis` (-1)
 * of `fromStId`'s emplasemen.
 */
export function resolveDepartureAxisSign(
  state: Pick<GameState, 'stations' | 'segments'>,
  fromStId: string,
  toStId: string,
  fallbackDir: 1 | -1 = 1
): 1 | -1 {
  const fromSt = state.stations[fromStId];
  const toSt = state.stations[toStId];
  if (!fromSt || !toSt) return fallbackDir;
  const { dx, dy } = mercatorDelta(fromSt, toSt);
  if (Math.hypot(dx, dy) < 1e-6) return fallbackDir;
  const axis = getStationCorridorAxis(state, fromStId);
  return dx * axis.cosA + dy * axis.sinA >= 0 ? 1 : -1;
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
  allowOppositeMainline = false
): number[] {
  const all = Array.from({ length: Math.max(1, platformCount) }, (_, i) => i + 1);
  const map = getStationMainlineMapping(platformCount, isDoubleTrackStation);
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
 * vs staged at a Station Platform (30-min lead rule on depot stations AND remote-depot hubs like Gambir!).
 */
export function shouldTrainBeInDepot(
  train: Trainset,
  station: Station | undefined,
  simTimeSec: number
): boolean {
  if (!station) return false;
  if (!stationSupportsDepotStabling(station) && !stationUsesRemoteDepot(station.id)) return false;
  if (train.status === 'parked') return true;
  if (train.status === 'waiting_schedule' || train.status === 'turnaround') {
    const remainingSec =
      train.claimedDepartureSimSec !== undefined
        ? Math.max(0, train.claimedDepartureSimSec - simTimeSec)
        : Math.max(0, train.timerSimSec);
    return remainingSec > DEPOT_TO_STATION_LEAD_SEC;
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

