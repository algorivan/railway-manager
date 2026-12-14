import {
  getRouteStopStationIds,
  getStationPlatformCount,
} from '../sim/engine';
import { getStationFreightTerminal, isFreightRoute, isFreightTrainset } from '../sim/freight';
import type { GameState, Route, Trainset } from '../sim/types';
import type { StationLiveTrainTrackState, StationTrainPhase } from './types';

/** Visible longitudinal station corridor half-length in meters (-240m .. +240m) */
export const STATION_3D_CORRIDOR_HALF_M = 230;
/**
 * Maximum real-world distance (in km) from station center at which an approaching/departing
 * train starts entering the 3D station approach corridor.
 */
const APPROACH_DETECTION_KM = 2.6;

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function resolveTrainRoute(game: GameState, train: Trainset): Route | null {
  if (!train.routeId) return null;
  return game.routes[train.routeId] ?? null;
}

function getActiveSegmentSequence(train: Trainset, route: Route | null): string[] {
  if (train.detourSegmentIds && train.detourSegmentIds.length > 0) {
    return train.detourSegmentIds;
  }
  return route?.segmentIds ?? [];
}

function getActiveStationSequence(train: Trainset, route: Route | null): string[] {
  if (train.detourStationIds && train.detourStationIds.length > 0) {
    return train.detourStationIds;
  }
  return route?.stationIds ?? [];
}

function statusToLabel(train: Trainset, phase: StationTrainPhase, isFreight = false): string {
  if (phase === 'preview') return 'Pratinjau Melintas';
  if (phase === 'depot') return train.status === 'maintenance' ? 'Perawatan Depo' : 'Stabling Depo';
  if (phase === 'approaching') return isFreight ? 'KA Barang Masuk' : 'Mendekati Peron';
  if (phase === 'passing') return 'Melintas Langsung';
  if (phase === 'departing') return 'Berangkat';
  switch (train.status) {
    case 'boarding':
      return isFreight ? 'Bongkar Muat Kargo' : 'Naik Turun Penumpang';
    case 'turnaround':
      return isFreight ? 'Langsir Siding Barang' : 'Langsir & Putar Arah';
    case 'waiting_schedule':
      return 'Menunggu Jadwal';
    case 'waiting_signal':
      return 'Tahan Sinyal';
    case 'waiting_fuel':
      return 'Isi Solar';
    case 'breakdown':
      return 'Gangguan Teknis';
    case 'parked':
      return isFreight ? 'Parkir Siding Barang' : 'Parkir Peron';
    default:
      return isFreight ? 'Berhenti di Siding' : 'Berhenti di Peron';
  }
}

/**
 * Computes every live trainset currently stopped at, stabled in, approaching,
 * passing through, or departing from `stationId` for the 3D Station Diorama.
 * Pure function — safely testable without WebGL.
 */
export function computeStationLiveTrains(
  game: GameState,
  stationId: string
): StationLiveTrainTrackState[] {
  const station = game.stations[stationId];
  if (!station) return [];

  const platformCount = Math.max(1, getStationPlatformCount(station));
  const hasFreightSiding = getStationFreightTerminal(game, stationId).level >= 1;
  const results: StationLiveTrainTrackState[] = [];
  const usedTracks = new Set<number>();
  let depotCounter = 0;
  let freightSidingCounter = 0;

  const allocTrack = (preferred: number | null | undefined, seed: string): number => {
    if (preferred && preferred >= 1 && preferred <= platformCount) {
      usedTracks.add(preferred);
      return preferred;
    }
    const start = (hashString(seed) % platformCount) + 1;
    for (let offset = 0; offset < platformCount; offset++) {
      const candidate = ((start - 1 + offset) % platformCount) + 1;
      if (!usedTracks.has(candidate)) {
        usedTracks.add(candidate);
        return candidate;
      }
    }
    return start;
  };

  const trains = Object.values(game.trainsets);

  for (const train of trains) {
    const route = resolveTrainRoute(game, train);
    const routeName = route?.name ?? 'Tanpa Relasi';
    const trainIsFreight = isFreightTrainset(train) || isFreightRoute(route);

    // 1. Stopped / dwelling / stabled directly at this station
    if (train.status !== 'running' && train.lastStationId === stationId) {
      const inDepotOrBy =
        (train.status === 'parked' || train.status === 'maintenance') &&
        (train.stablingLocation === 'depot' || train.stablingLocation === 'balai_yasa');

      if (inDepotOrBy) {
        const slotOffset = depotCounter * 62 - 30;
        depotCounter += 1;
        results.push({
          trainsetId: train.id,
          code: train.code,
          name: train.name,
          routeName,
          livery: train.livery,
          locoSpecId: train.locoSpecId,
          secondaryLocoSpecId: train.secondaryLocoSpecId ?? null,
          carriageSpecIds: [...train.carriageSpecIds],
          status: train.status,
          trackIndex: 0,
          isDepotSiding: true,
          isFreightSiding: false,
          phase: 'depot',
          positionZ: Math.max(-130, Math.min(130, slotOffset)),
          directionSign: 1,
          speedKmh: 0,
          distanceM: 0,
          isStopping: true,
          statusLabel: statusToLabel(train, 'depot', trainIsFreight),
        });
        continue;
      }

      if (trainIsFreight && hasFreightSiding) {
        const slotOffset = freightSidingCounter === 0 ? 0 : freightSidingCounter * 75 - 35;
        freightSidingCounter += 1;
        const directionSign: 1 | -1 = train.direction === -1 ? -1 : 1;
        results.push({
          trainsetId: train.id,
          code: train.code,
          name: train.name,
          routeName,
          livery: train.livery,
          locoSpecId: train.locoSpecId,
          secondaryLocoSpecId: train.secondaryLocoSpecId ?? null,
          carriageSpecIds: [...train.carriageSpecIds],
          status: train.status,
          trackIndex: -1,
          isDepotSiding: false,
          isFreightSiding: true,
          phase: 'stopped',
          positionZ: Math.max(-120, Math.min(120, slotOffset)),
          directionSign,
          speedKmh: 0,
          distanceM: 0,
          isStopping: true,
          statusLabel: statusToLabel(train, 'stopped', true),
        });
        continue;
      }

      const trackIndex = allocTrack(train.assignedPlatformTrack, train.id);
      const directionSign: 1 | -1 = train.direction === -1 ? -1 : 1;
      results.push({
        trainsetId: train.id,
        code: train.code,
        name: train.name,
        routeName,
        livery: train.livery,
        locoSpecId: train.locoSpecId,
        secondaryLocoSpecId: train.secondaryLocoSpecId ?? null,
        carriageSpecIds: [...train.carriageSpecIds],
        status: train.status,
        trackIndex,
        isDepotSiding: false,
        isFreightSiding: false,
        phase: 'stopped',
        positionZ: 0,
        directionSign,
        speedKmh: 0,
        distanceM: 0,
        isStopping: true,
        statusLabel: statusToLabel(train, 'stopped', trainIsFreight),
      });
      continue;
    }

    // 2. Running on a segment touching this station (approaching, passing, or departing)
    if (train.status === 'running' && route) {
      const segSeq = getActiveSegmentSequence(train, route);
      const stSeq = getActiveStationSequence(train, route);
      const segId = segSeq[train.currentSegmentIndex];
      const seg = segId ? game.segments[segId] : undefined;
      if (!seg) continue;

      const originStId = stSeq[train.currentSegmentIndex];
      const destStId = stSeq[train.currentSegmentIndex + 1];
      if (!originStId || !destStId) continue;

      // Determine train's current departure & arrival stations along this segment
      const departureStId = train.direction === 1 ? originStId : destStId;
      const arrivalStId = train.direction === 1 ? destStId : originStId;

      if (departureStId !== stationId && arrivalStId !== stationId) continue;

      const progressAlongTravel =
        train.direction === 1 ? train.segmentProgress : 1 - train.segmentProgress;
      const segLenKm = Math.max(1, seg.distanceKm);
      const stopIds = new Set(getRouteStopStationIds(route));
      const isStoppingHere = stopIds.has(stationId);
      const directionSign: 1 | -1 = train.direction === -1 ? -1 : 1;

      if (arrivalStId === stationId) {
        // Approaching this station (progressAlongTravel -> 1 means reaching station center)
        const remainingKm = Math.max(0, (1 - progressAlongTravel) * segLenKm);
        const visualWindowKm = Math.min(APPROACH_DETECTION_KM, segLenKm * 0.45);
        if (remainingKm > visualWindowKm) continue;

        const norm = remainingKm / Math.max(0.05, visualWindowKm); // 1 (far edge) -> 0 (center)
        const positionZ = -directionSign * norm * STATION_3D_CORRIDOR_HALF_M;
        const phase: StationTrainPhase = isStoppingHere ? 'approaching' : 'passing';
        const trackIndex = allocTrack(train.assignedPlatformTrack, `${train.id}:${route.id}`);

        results.push({
          trainsetId: train.id,
          code: train.code,
          name: train.name,
          routeName,
          livery: train.livery,
          locoSpecId: train.locoSpecId,
          secondaryLocoSpecId: train.secondaryLocoSpecId ?? null,
          carriageSpecIds: [...train.carriageSpecIds],
          status: train.status,
          trackIndex,
          isDepotSiding: false,
          isFreightSiding: false,
          phase,
          positionZ,
          directionSign,
          speedKmh: Math.round(train.currentSpeedKmh ?? 60),
          distanceM: Math.round(remainingKm * 1000),
          isStopping: isStoppingHere,
          statusLabel: statusToLabel(train, phase, trainIsFreight),
        });
      } else if (departureStId === stationId) {
        // Departing (or just passed through) this station (progressAlongTravel 0 -> 1)
        const traveledKm = Math.max(0, progressAlongTravel * segLenKm);
        const visualWindowKm = Math.min(APPROACH_DETECTION_KM, segLenKm * 0.45);
        if (traveledKm > visualWindowKm) continue;

        const norm = traveledKm / Math.max(0.05, visualWindowKm); // 0 (center) -> 1 (far edge)
        const positionZ = directionSign * norm * STATION_3D_CORRIDOR_HALF_M;
        const phase: StationTrainPhase = isStoppingHere ? 'departing' : 'passing';
        const trackIndex = allocTrack(train.assignedPlatformTrack, `${train.id}:${route.id}`);

        results.push({
          trainsetId: train.id,
          code: train.code,
          name: train.name,
          routeName,
          livery: train.livery,
          locoSpecId: train.locoSpecId,
          secondaryLocoSpecId: train.secondaryLocoSpecId ?? null,
          carriageSpecIds: [...train.carriageSpecIds],
          status: train.status,
          trackIndex,
          isDepotSiding: false,
          isFreightSiding: false,
          phase,
          positionZ,
          directionSign,
          speedKmh: Math.round(train.currentSpeedKmh ?? 55),
          distanceM: Math.round(traveledKm * 1000),
          isStopping: isStoppingHere,
          statusLabel: statusToLabel(train, phase, trainIsFreight),
        });
      }
    }
  }

  return results.sort((a, b) => {
    if (a.isDepotSiding !== b.isDepotSiding) return a.isDepotSiding ? 1 : -1;
    if (a.trackIndex !== b.trackIndex) return a.trackIndex - b.trackIndex;
    return a.distanceM - b.distanceM;
  });
}

/**
 * Counts active/visible trains at each station for the 3D Station Switcher dropdown.
 */
export function countStationLiveTrains(game: GameState, stationId: string): number {
  return computeStationLiveTrains(game, stationId).length;
}
