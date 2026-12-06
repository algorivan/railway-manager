import type {
  BalaiYasaFacility,
  GameState,
  StartingHub,
  Station,
  StationClass,
  Trainset,
} from './types';

/** Lead time before scheduled departure when an idle train in Depo is shunted to a Station Platform (1 hour = 3600s) */
export const DEPOT_TO_STATION_LEAD_SEC = 3600;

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

/**
 * 6 Canonical Balai Yasa facilities across Java:
 * - BY Manggarai (MRI)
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
    regionLabel: 'Daop 1 Jakarta',
    specialty: 'Perakitan Armada & Overhaul Kereta/Lokomotif Barat',
    unlockCost: 3_200_000_000,
  },
  {
    id: 'BY_KAC',
    code: 'BY KAC',
    name: 'Balai Yasa Kiaracondong',
    stationId: 'KAC',
    regionLabel: 'Daop 2 Bandung',
    specialty: 'Perakitan Armada & Overhaul Lintas Priangan',
    unlockCost: 2_800_000_000,
  },
  {
    id: 'BY_CNP',
    code: 'BY CNP',
    name: 'Balai Yasa Cirebon Prujakan',
    stationId: 'CNP',
    regionLabel: 'Daop 3 Cirebon',
    specialty: 'Perakitan Armada & Overhaul Koridor Pantura Barat',
    unlockCost: 2_600_000_000,
  },
  {
    id: 'BY_TG',
    code: 'BY TG',
    name: 'Balai Yasa Tegal',
    stationId: 'TG',
    regionLabel: 'Daop 4 Semarang (Tegal)',
    specialty: 'Perakitan Sarana & Overhaul Pantura Tengah',
    unlockCost: 2_500_000_000,
  },
  {
    id: 'BY_YK',
    code: 'BY YK',
    name: 'Balai Yasa Yogyakarta',
    stationId: 'YK',
    regionLabel: 'Daop 6 Yogyakarta',
    specialty: 'Pusat Overhaul PA Lokomotif & Perakitan Jawa Tengah',
    unlockCost: 3_400_000_000,
  },
  {
    id: 'BY_SGU',
    code: 'BY SGU',
    name: 'Balai Yasa Surabaya Gubeng',
    stationId: 'SGU',
    regionLabel: 'Daop 8 Surabaya',
    specialty: 'Perakitan Armada & Overhaul Kereta/Lokomotif Timur',
    unlockCost: 3_200_000_000,
  },
] as const;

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

export function getStationPlatformCount(station: Pick<Station, 'stationClass' | 'platformCount'>): number {
  const cfg = STATION_PLATFORM_CONFIG[station.stationClass] ?? STATION_PLATFORM_CONFIG.menengah;
  return Math.max(1, station.platformCount ?? cfg.defaultCount);
}

export function getStationMaxPlatformCount(
  station: Pick<Station, 'stationClass' | 'maxPlatformCount'>
): number {
  const cfg = STATION_PLATFORM_CONFIG[station.stationClass] ?? STATION_PLATFORM_CONFIG.menengah;
  return Math.max(cfg.defaultCount, station.maxPlatformCount ?? cfg.maxCount);
}

export function getStationPlatformUpgradeCost(
  station: Pick<Station, 'stationClass' | 'platformCount' | 'maxPlatformCount'>
): number | null {
  const cur = getStationPlatformCount(station);
  const max = getStationMaxPlatformCount(station);
  if (cur >= max) return null;
  const cfg = STATION_PLATFORM_CONFIG[station.stationClass] ?? STATION_PLATFORM_CONFIG.menengah;
  const upgradesDone = Math.max(0, cur - cfg.defaultCount);
  return cfg.baseUpgradeCostRp + upgradesDone * cfg.stepUpgradeCostRp;
}

/**
 * Whether a station uses the Depo idle-stabling mechanic:
 * Currently active on all 'besar' and 'menengah' stations!
 */
export function stationSupportsDepotStabling(
  station: Pick<Station, 'stationClass' | 'hasDepot'> | undefined
): boolean {
  if (!station) return false;
  return station.stationClass === 'besar' || station.stationClass === 'menengah';
}

/**
 * Whether a station displays a visual Depo facility on the map:
 * Always shown on all 'besar' stations, and on 'menengah' stations with a depot yard.
 */
export function stationHasMapDepot(
  station: Pick<Station, 'stationClass' | 'hasDepot'> | undefined
): boolean {
  if (!station) return false;
  return station.stationClass === 'besar' || Boolean(station.hasDepot);
}

/** Computes which 1-based platform tracks (1..N) at a station are currently occupied by trains */
export function getStationPlatformOccupancy(
  trainsets: Record<string, Trainset>,
  stationId: string,
  excludeTrainId?: string
): Map<number, Trainset> {
  const occ = new Map<number, Trainset>();
  for (const ts of Object.values(trainsets)) {
    if (ts.id === excludeTrainId) continue;
    if (ts.lastStationId !== stationId) continue;
    if (ts.status === 'running' || ts.status === 'maintenance') continue;
    if (ts.stablingLocation === 'depot' || ts.stablingLocation === 'balai_yasa') continue;
    if (ts.assignedPlatformTrack && ts.assignedPlatformTrack >= 1) {
      if (!occ.has(ts.assignedPlatformTrack)) {
        occ.set(ts.assignedPlatformTrack, ts);
      }
    }
  }
  return occ;
}

/** Finds the lowest unoccupied platform track (1..platformCount) at a station, or null if all full */
export function findAvailablePlatformTrack(
  station: Station,
  trainsets: Record<string, Trainset>,
  excludeTrainId?: string,
  preferredTrack?: number | null
): number | null {
  const total = getStationPlatformCount(station);
  const occ = getStationPlatformOccupancy(trainsets, station.id, excludeTrainId);
  if (preferredTrack && preferredTrack >= 1 && preferredTrack <= total && !occ.has(preferredTrack)) {
    return preferredTrack;
  }
  for (let track = 1; track <= total; track++) {
    if (!occ.has(track)) return track;
  }
  return null;
}

/**
 * Determines whether an idle/waiting train at a station should be stabled in Depo
 * vs staged at a Station Platform (1-hour lead rule on besar & menengah stations!).
 */
export function shouldTrainBeInDepot(
  train: Trainset,
  station: Station | undefined,
  simTimeSec: number
): boolean {
  if (!station || !stationSupportsDepotStabling(station)) return false;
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
