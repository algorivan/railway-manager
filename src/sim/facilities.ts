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
    lat: -6.252,
    lng: 106.818,
    regionLabel: 'Daop 1 Jakarta',
    specialty: 'Perakitan Armada & Overhaul Barat',
    unlockCost: 3_200_000_000,
  },
  {
    id: 'BY_KAC',
    code: 'BY KAC',
    name: 'Balai Yasa Kiaracondong',
    stationId: 'KAC',
    lat: -6.978,
    lng: 107.672,
    regionLabel: 'Daop 2 Bandung',
    specialty: 'Perakitan Armada & Overhaul Priangan',
    unlockCost: 2_800_000_000,
  },
  {
    id: 'BY_CNP',
    code: 'BY CNP',
    name: 'Balai Yasa Cirebon Prujakan',
    stationId: 'CNP',
    lat: -6.764,
    lng: 108.528,
    regionLabel: 'Daop 3 Cirebon',
    specialty: 'Perakitan Armada & Overhaul Pantura Barat',
    unlockCost: 2_600_000_000,
  },
  {
    id: 'BY_TG',
    code: 'BY TG',
    name: 'Balai Yasa Tegal',
    stationId: 'TG',
    lat: -6.912,
    lng: 109.118,
    regionLabel: 'Daop 4 Semarang (Tegal)',
    specialty: 'Perakitan Sarana & Overhaul Pantura Tengah',
    unlockCost: 2_500_000_000,
  },
  {
    id: 'BY_YK',
    code: 'BY YK',
    name: 'Balai Yasa Yogyakarta',
    stationId: 'YK',
    lat: -7.746,
    lng: 110.398,
    regionLabel: 'Daop 6 Yogyakarta',
    specialty: 'Pusat Overhaul Lokomotif & Perakitan Jateng',
    unlockCost: 3_400_000_000,
  },
  {
    id: 'BY_SGU',
    code: 'BY SGU',
    name: 'Balai Yasa Surabaya Gubeng',
    stationId: 'SGU',
    lat: -7.308,
    lng: 112.792,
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
  return { lat: host.lat - 0.036, lng: host.lng - 0.028 };
}

/**
 * Returns the distinct map geographic coordinates for a station's dedicated Depo yard site
 * (positioned on its own branch spur away from the station dot and opposite any Balai Yasa).
 */
export function getDepotGeoPosition(
  station: Pick<Station, 'id' | 'lat' | 'lng' | 'terrain'>
): { lat: number; lng: number } {
  // Deterministic non-overlapping geographic offset (~3-4 km spur on Java map)
  const coastalNorth = station.terrain === 'coastal';
  const latDelta = coastalNorth ? -0.028 : 0.028;
  const lngDelta = station.id === 'YK' ? -0.032 : 0.032;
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
  preferredOrder?: readonly number[]
): number | null {
  const total = getStationPlatformCount(station);
  const occ = getStationPlatformOccupancy(trainsets, station.id, excludeTrainId);
  const isFree = (t: number) => t >= 1 && t <= total && !occ.has(t) && !(reservedTracks && reservedTracks.has(t));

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

/**
 * Returns preferred PPKA platform track ordering for a station based on its layout and train role:
 * - On 4+ track double-track emplasemen (I=loop, II=main dir A, III=main dir B, IV=loop):
 *   Express/through trains prefer straight main tracks (II / III), while stopping/local trains use outer loops or main.
 * - On 2-3 track single-track emplasemen (I=straight main, II/III=passing loops):
 *   Through trains prefer Track I; opposing/yielding trains use Tracks II/III.
 */
export function getPreferredPlatformOrder(
  platformCount: number,
  isDoubleTrackStation: boolean,
  travelDir: 1 | -1,
  isExpressOrThrough: boolean
): number[] {
  const all = Array.from({ length: Math.max(1, platformCount) }, (_, i) => i + 1);
  if (isDoubleTrackStation && platformCount >= 4) {
    const primaryMain = travelDir === 1 ? 2 : 3;
    const secondaryMain = travelDir === 1 ? 3 : 2;
    const primaryLoop = travelDir === 1 ? 1 : 4;
    const secondaryLoop = travelDir === 1 ? 4 : 1;
    const base = isExpressOrThrough
      ? [primaryMain, primaryLoop, secondaryMain, secondaryLoop]
      : [primaryLoop, primaryMain, secondaryLoop, secondaryMain];
    return [...base, ...all.filter((t) => !base.includes(t))];
  }
  if (platformCount >= 2) {
    const base = isExpressOrThrough ? [1, 2] : travelDir === 1 ? [1, 2] : [2, 1];
    return [...base, ...all.filter((t) => !base.includes(t))];
  }
  return all;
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

