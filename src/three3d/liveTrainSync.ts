import {
  ensureBalaiYasaMap,
  getRescueUnitConsist,
  getRouteStopStationIds,
  getStationPlatformCount,
  stationHasMapDepot,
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

  // 3. Kereta Penolong / Evakuasi (NR) units stabled at this station's Depo or passing on an adjacent segment
  for (const ru of Object.values(game.rescueUnits ?? {})) {
    const consist = getRescueUnitConsist(ru);
    if (ru.status === 'standby' && ru.homeDepotStationId === stationId && stationHasMapDepot(station)) {
      const slotOffset = depotCounter * 62 - 30;
      depotCounter += 1;
      results.push({
        trainsetId: ru.id,
        code: ru.code,
        name: ru.name,
        routeName: 'Armada Evakuasi',
        livery: consist.livery,
        locoSpecId: consist.locoSpecId,
        secondaryLocoSpecId: null,
        carriageSpecIds: [...consist.carriageSpecIds],
        status: 'parked',
        trackIndex: 0,
        isDepotSiding: true,
        isFreightSiding: false,
        phase: 'depot',
        positionZ: Math.max(-110, Math.min(110, slotOffset)),
        directionSign: 1,
        speedKmh: 0,
        distanceM: 0,
        isStopping: true,
        statusLabel: 'NR Siaga Depo',
      });
      continue;
    }

    if ((ru.status === 'en_route' || ru.status === 'returning') && ru.pathSegmentIds.length > 0) {
      const segIdx = Math.min(ru.currentPathIndex, ru.pathSegmentIds.length - 1);
      const segId = ru.pathSegmentIds[segIdx];
      const seg = segId ? game.segments[segId] : undefined;
      if (!seg) continue;
      const fromStId = ru.pathStationIds[segIdx];
      const toStId = ru.pathStationIds[segIdx + 1];
      if (fromStId !== stationId && toStId !== stationId) continue;

      const segLenKm = Math.max(1, seg.distanceKm);
      const visualWindowKm = Math.min(APPROACH_DETECTION_KM, segLenKm * 0.45);
      if (toStId === stationId) {
        const remainingKm = Math.max(0, (1 - ru.segmentProgress) * segLenKm);
        if (remainingKm > visualWindowKm) continue;
        const frac = 1 - remainingKm / Math.max(0.05, visualWindowKm);
        results.push({
          trainsetId: ru.id,
          code: ru.code,
          name: ru.name,
          routeName: 'Evakuasi Prioritas #1',
          livery: consist.livery,
          locoSpecId: consist.locoSpecId,
          secondaryLocoSpecId: null,
          carriageSpecIds: [...consist.carriageSpecIds],
          status: 'running',
          trackIndex: allocTrack(undefined, ru.id),
          isDepotSiding: false,
          isFreightSiding: false,
          phase: 'passing',
          positionZ: -STATION_3D_CORRIDOR_HALF_M * (1 - frac),
          directionSign: 1,
          speedKmh: Math.round(consist.currentSpeedKmh || ru.speedKmh),
          distanceM: Math.round(remainingKm * 1000),
          isStopping: false,
          statusLabel: ru.status === 'en_route' ? 'NR Prioritas' : 'NR Kembali',
        });
      } else if (fromStId === stationId) {
        const traveledKm = Math.max(0, ru.segmentProgress * segLenKm);
        if (traveledKm > visualWindowKm) continue;
        const frac = traveledKm / Math.max(0.05, visualWindowKm);
        results.push({
          trainsetId: ru.id,
          code: ru.code,
          name: ru.name,
          routeName: 'Evakuasi Prioritas #1',
          livery: consist.livery,
          locoSpecId: consist.locoSpecId,
          secondaryLocoSpecId: null,
          carriageSpecIds: [...consist.carriageSpecIds],
          status: 'running',
          trackIndex: allocTrack(undefined, ru.id),
          isDepotSiding: false,
          isFreightSiding: false,
          phase: 'departing',
          positionZ: STATION_3D_CORRIDOR_HALF_M * frac,
          directionSign: 1,
          speedKmh: Math.round(consist.currentSpeedKmh || ru.speedKmh),
          distanceM: Math.round(traveledKm * 1000),
          isStopping: false,
          statusLabel: ru.status === 'en_route' ? 'NR Prioritas' : 'NR Kembali',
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

/**
 * Computes every live trainset undergoing Depo servicing (P1-P12 / Habis Dinas),
 * stabled in the Depo yard, and spare locomotives stored at `stationId` for the 3D Depo diorama.
 */
export function computeDepoLiveTrains(
  game: GameState,
  stationId: string
): StationLiveTrainTrackState[] {
  const station = game.stations[stationId];
  if (!station) return [];

  const results: StationLiveTrainTrackState[] = [];
  let bayIdx = 0;
  let stablingIdx = 0;

  for (const train of Object.values(game.trainsets)) {
    if (train.lastStationId !== stationId || train.status === 'running') continue;

    const isDepotMaint =
      train.status === 'maintenance' &&
      train.maintenance?.activeServiceFacility !== 'balai_yasa';
    const isStabledInDepo =
      !isDepotMaint &&
      (train.stablingLocation === 'depot' || train.status === 'parked');

    if (!isDepotMaint && !isStabledInDepo) continue;

    const route = resolveTrainRoute(game, train);
    const routeName = route?.name ?? 'Tanpa Relasi';
    const trackIndex = isDepotMaint
      ? (bayIdx++ % 3) + 1
      : 4 + (stablingIdx++ % 3);
    const zPos = isDepotMaint ? -20 : -24 + Math.floor((stablingIdx - 1) / 3) * 58;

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
      phase: 'depot',
      positionZ: Math.max(-95, Math.min(85, zPos)),
      directionSign: 1,
      speedKmh: 0,
      distanceM: 0,
      isStopping: true,
      statusLabel: isDepotMaint
        ? `Servis ${train.maintenance?.activeServiceKind ?? 'Depo'} · Bay ${trackIndex}`
        : `Stabling · Sepur ${trackIndex}`,
    });
  }

  // Render real spare locomotives parked at this station's Depo Lokomotif (capped to 6 visible)
  const spareMap = game.stationLocoDepots?.[stationId] ?? {};
  let spareShown = 0;
  for (const [locoSpecId, qty] of Object.entries(spareMap)) {
    const count = Math.max(0, Math.floor(qty));
    for (let k = 0; k < count && spareShown < 6; k++) {
      const slot = spareShown === 0 ? 0 : 4 + ((stablingIdx + spareShown) % 3);
      const zPos = spareShown === 0 ? 54 : 38 + Math.floor(spareShown / 2) * 24;
      results.push({
        trainsetId: `__spare_loco_${stationId}_${locoSpecId}_${k}`,
        code: locoSpecId,
        name: `Loko Cadangan ${locoSpecId} #${k + 1}`,
        routeName: `Depo ${station.code}`,
        livery: 'modern',
        locoSpecId,
        secondaryLocoSpecId: null,
        carriageSpecIds: [],
        status: 'parked',
        trackIndex: slot,
        isDepotSiding: slot === 0,
        isFreightSiding: false,
        phase: 'depot',
        positionZ: zPos,
        directionSign: 1,
        speedKmh: 0,
        distanceM: 0,
        isStopping: true,
        statusLabel: slot === 0 ? 'Meja Putar · Siap Dinas' : 'Lokomotif Cadangan',
      });
      spareShown++;
    }
  }

  // Render standby Kereta Penolong (NR) consists stationed in this Depo yard
  for (const ru of Object.values(game.rescueUnits ?? {})) {
    if (ru.status !== 'standby' || ru.homeDepotStationId !== stationId) continue;
    const consist = getRescueUnitConsist(ru);
    const trackIndex = 4 + (stablingIdx++ % 3);
    const zPos = -24 + Math.floor((stablingIdx - 1) / 3) * 58;
    results.push({
      trainsetId: ru.id,
      code: ru.code,
      name: ru.name,
      routeName: `Siaga Evakuasi · Depo ${station.code}`,
      livery: consist.livery,
      locoSpecId: consist.locoSpecId,
      secondaryLocoSpecId: null,
      carriageSpecIds: [...consist.carriageSpecIds],
      status: 'parked',
      trackIndex,
      isDepotSiding: false,
      isFreightSiding: false,
      phase: 'depot',
      positionZ: Math.max(-95, Math.min(85, zPos)),
      directionSign: 1,
      speedKmh: 0,
      distanceM: 0,
      isStopping: true,
      statusLabel: `Siaga Evakuasi · Sepur ${trackIndex}`,
    });
  }

  return results;
}

/**
 * Computes every trainset currently undergoing Overhaul PA inside `balaiYasaId`
 * plus any commissioning/stabled unit on the test track for the 3D Balai Yasa diorama.
 */
export function computeBalaiYasaLiveTrains(
  game: GameState,
  balaiYasaId: string
): StationLiveTrainTrackState[] {
  const byMap = ensureBalaiYasaMap(game);
  const by = byMap[balaiYasaId];
  if (!by) return [];

  const results: StationLiveTrainTrackState[] = [];
  let paBayIdx = 0;
  let testTrackIdx = 0;

  for (const train of Object.values(game.trainsets)) {
    const isPaHere =
      train.status === 'maintenance' &&
      train.maintenance?.activeServiceFacility === 'balai_yasa' &&
      (train.maintenance?.activeBalaiYasaName === by.name ||
        (!train.maintenance?.activeBalaiYasaName && train.lastStationId === by.stationId));

    if (isPaHere) {
      const route = resolveTrainRoute(game, train);
      const bayNo = (paBayIdx++ % 5) + 1;
      results.push({
        trainsetId: train.id,
        code: train.code,
        name: train.name,
        routeName: route?.name ?? by.name,
        livery: train.livery,
        locoSpecId: train.locoSpecId,
        secondaryLocoSpecId: train.secondaryLocoSpecId ?? null,
        carriageSpecIds: [...train.carriageSpecIds],
        status: train.status,
        trackIndex: bayNo,
        isDepotSiding: false,
        isFreightSiding: false,
        phase: 'depot',
        positionZ: -34,
        directionSign: 1,
        speedKmh: 0,
        distanceM: 0,
        isStopping: true,
        statusLabel: `Overhaul PA · Bay ${bayNo}`,
      });
    } else if (
      train.status === 'parked' &&
      train.lastStationId === by.stationId &&
      testTrackIdx < 2
    ) {
      const route = resolveTrainRoute(game, train);
      results.push({
        trainsetId: train.id,
        code: train.code,
        name: train.name,
        routeName: route?.name ?? by.name,
        livery: train.livery,
        locoSpecId: train.locoSpecId,
        secondaryLocoSpecId: train.secondaryLocoSpecId ?? null,
        carriageSpecIds: [...train.carriageSpecIds],
        status: train.status,
        trackIndex: 6,
        isDepotSiding: false,
        isFreightSiding: false,
        phase: 'depot',
        positionZ: -25 + testTrackIdx * 64,
        directionSign: 1,
        speedKmh: 0,
        distanceM: 0,
        isStopping: true,
        statusLabel: 'Sepur Uji Balai Yasa',
      });
      testTrackIdx++;
    }
  }

  return results;
}
