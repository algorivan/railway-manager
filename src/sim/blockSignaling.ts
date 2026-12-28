import {
  BKS_CKR_SMALL_STATION_IDS,
  DDT_SMALL_STATION_IDS,
  getBekasiCikarangSmallStationPreferredOrder,
  getBekasiStationPreferredOrder,
  getCikarangStationPreferredOrder,
  getDdtSmallStationPreferredOrder,
  getDuriPreferredOrder,
  getJakartaKotaCorridorPreferredOrder,
  getJatinegaraPreferredOrder,
  getKampungBandanPreferredOrder,
  getManggaraiStationPreferredOrder,
  getOpposingMainlineTrack,
  getStationMainlineMapping,
  getStationPlatformCount,
  getStationPlatformOccupancy,
  getStraightMainlineTrack,
  getTanahAbangPreferredOrder,
  isDoubleDoubleTrackSegment,
} from './facilities';
import {
  resolveApproachAxisSign,
  resolveDepartureAxisSign,
  resolveStraightThroughTrack,
} from './trackAlignment';
import { isCommuterRoute, isElectricEmuTrain } from './economy';
import { isFreightRoute } from './freight';
import {
  evaluateStationTrackRoutingPolicy,
  toTrainServiceCategory,
} from './mapOverrides';
import { getTracksOffLimits } from './stationTrackRoles';
import type {
  GameState,
  Route,
  SignalAspect,
  TrackSegment,
  Trainset,
} from './types';

export type BlockDirectionKey =
  | 'SINGLE'
  | 'AB'
  | 'BA'
  | 'AB_KRL'
  | 'BA_KRL'
  | 'AB_KAJJ'
  | 'BA_KAJJ';

export function isTrainKrlCorridorUser(
  train: Pick<Trainset, 'locoSpecId'>,
  route?: Pick<Route, 'serviceType'> | null
): boolean {
  return Boolean((route && isCommuterRoute(route)) || isElectricEmuTrain(train));
}

export interface BlockOccupant {
  trainId: string;
  trainName: string;
  segId: string;
  dirKey: BlockDirectionKey;
  fromStId: string;
  toStId: string;
  blockIndex: number;
  progress: number;
  isBlb: boolean;
  isRescue: boolean;
  isHeldAtSignal: boolean;
}

export interface SignalQueueEntry {
  trainId: string;
  queueKey: string;
  position: number;
  totalInQueue: number;
  effectivePriority: number;
  enteredSimSec: number;
}

export interface ActiveRouteLock {
  trainId: string;
  trainName: string;
  stationId: string;
  segmentId: string;
  fromStId: string;
  toStId: string;
  dirKey: BlockDirectionKey;
  /** Platform track reserved/occupied at stationId (1-based) */
  platformTrack: number;
  /** Whether the route transitions through a diverging wesel (reverse) or straight mainline (normal) */
  weselState: 'normal' | 'reverse';
  phase: 'approaching' | 'departing' | 'passthrough' | 'running_block' | 'queued';
  aspect: SignalAspect;
  blockIndex: number;
  blockCount: number;
  progress: number;
  queuePosition?: number;
}

export interface NetworkSignalSnapshot {
  occupiedBlocks: Map<string, BlockOccupant>;
  /** Starter signal aspect leaving stationId onto segId in dirKey: key = `${stationId}:${segId}:${dirKey}` */
  starterSignals: Map<string, SignalAspect>;
  /** Home signal aspect entering stationId from segId in dirKey: key = `${stationId}:${segId}:${dirKey}` */
  homeSignals: Map<string, SignalAspect>;
  /** Intermediate block signal (ABS) aspect on double-track multi-block segments: key = `${segId}:${dirKey}:${boundaryIndex}` */
  intermediateSignals: Map<string, SignalAspect>;
  /** Queue size waiting at or outside each station */
  stationQueueCounts: Map<string, number>;
  /** Active reserved route locks driving animated arrows & live wesel blade switches */
  activeRouteLocks: ActiveRouteLock[];
}

/**
 * Returns the number of sequential directional blocks on a segment.
 * - Custom ABS signals (`seg.customBlockSignals`): ALWAYS creates `customBlockSignals.length + 1` real blocks!
 * - Single Track (default): 1 absolute token block (mutual exclusion across both directions).
 * - Double Track (default): 1 block per direction for standard petak (<18 km), or 2..4 ABS blocks (~12 km each) on long corridors.
 */
export function getSegmentBlockCount(
  seg: Pick<TrackSegment, 'isDoubleTrack' | 'distanceKm' | 'customBlockSignals'>
): number {
  if (seg.customBlockSignals && seg.customBlockSignals.length > 0) {
    return seg.customBlockSignals.length + 1;
  }
  if (!seg.isDoubleTrack) return 1;
  if (seg.distanceKm < 18) return 1;
  return Math.max(2, Math.min(4, Math.ceil(seg.distanceKm / 12)));
}

/**
 * Returns ordered fractional block boundaries `[0, ...internalSignalPositions, 1]` along the travel direction.
 * When `reversed` is true (traveling `toId -> fromId`), custom signal positions are mirrored (`1 - p`) so
 * trains in both directions obey the exact physical lamp positions on the map!
 */
export function getSegmentBlockBoundaries(
  seg: Pick<TrackSegment, 'isDoubleTrack' | 'distanceKm' | 'customBlockSignals'>,
  reversed = false
): number[] {
  if (seg.customBlockSignals && seg.customBlockSignals.length > 0) {
    const internal = seg.customBlockSignals
      .map((s) => Math.max(0.06, Math.min(0.94, s.progress01)))
      .sort((a, b) => a - b);
    const oriented = reversed ? internal.map((p) => 1 - p).reverse() : internal;
    return [0, ...oriented, 1];
  }
  const n = getSegmentBlockCount(seg);
  const out: number[] = [];
  for (let i = 0; i <= n; i++) out.push(i / n);
  return out;
}

/**
 * Canonical directional corridor key for a track segment:
 * - Single track: 'SINGLE' (shared mutually exclusive corridor for both directions)
 * - Double track: 'AB' (fromId -> toId) or 'BA' (toId -> fromId)
 * - Double-Double Track (DDT Jatinegara-Bekasi): separate independent pairs
 *   ('AB_KAJJ'/'BA_KAJJ' on North pair vs 'AB_KRL'/'BA_KRL' on South pair!)
 */
export function getBlockDirectionKey(
  seg: Pick<TrackSegment, 'id' | 'fromId' | 'toId' | 'isDoubleTrack' | 'isDoubleDoubleTrack'>,
  fromStId: string,
  isKrlTrain?: boolean
): BlockDirectionKey {
  if (!seg.isDoubleTrack) return 'SINGLE';
  const base = fromStId === seg.fromId ? 'AB' : 'BA';
  if (isDoubleDoubleTrackSegment(seg)) {
    return isKrlTrain
      ? base === 'AB'
        ? 'AB_KRL'
        : 'BA_KRL'
      : base === 'AB'
        ? 'AB_KAJJ'
        : 'BA_KAJJ';
  }
  return base;
}

export function getBlockKey(
  segId: string,
  dirKey: BlockDirectionKey,
  blockIndex: number
): string {
  return `${segId}:${dirKey}:${blockIndex}`;
}

export function getProgressBlockIndex(progress: number, blockCount: number): number {
  const n = Math.max(1, blockCount);
  const clamped = Math.max(0, Math.min(0.999999, progress));
  return Math.max(0, Math.min(n - 1, Math.floor(clamped * n)));
}

export function getProgressBlockIndexForSegment(
  seg: Pick<TrackSegment, 'isDoubleTrack' | 'distanceKm' | 'customBlockSignals'>,
  progress: number,
  reversed = false
): number {
  const bounds = getSegmentBlockBoundaries(seg, reversed);
  const clamped = Math.max(0, Math.min(0.999999, progress));
  for (let i = 0; i < bounds.length - 1; i++) {
    if (clamped < bounds[i + 1]) return i;
  }
  return Math.max(0, bounds.length - 2);
}

export function getBlockProgressBounds(
  blockIndex: number,
  blockCount: number
): { start: number; end: number } {
  const n = Math.max(1, blockCount);
  const idx = Math.max(0, Math.min(n - 1, blockIndex));
  return { start: idx / n, end: (idx + 1) / n };
}

export function getBlockProgressBoundsForSegment(
  seg: Pick<TrackSegment, 'isDoubleTrack' | 'distanceKm' | 'customBlockSignals'>,
  blockIndex: number,
  reversed = false
): { start: number; end: number } {
  const bounds = getSegmentBlockBoundaries(seg, reversed);
  const maxIdx = Math.max(0, bounds.length - 2);
  const idx = Math.max(0, Math.min(maxIdx, blockIndex));
  return { start: bounds[idx], end: bounds[idx + 1] };
}

export function resolveTrainSegEndpoints(
  route: Route | undefined,
  segIndex: number,
  dir: 1 | -1
): { segId: string; fromStId: string; toStId: string } | null {
  if (!route) return null;
  const segId = route.segmentIds[segIndex];
  if (!segId) return null;
  const fromStId = dir === 1 ? route.stationIds[segIndex] : route.stationIds[segIndex + 1];
  const toStId = dir === 1 ? route.stationIds[segIndex + 1] : route.stationIds[segIndex];
  if (!fromStId || !toStId) return null;
  return { segId, fromStId, toStId };
}

/**
 * Determines if a train is physically located out on an open-line track block (as opposed to inside a station platform/depo).
 */
export function isTrainPhysicallyOnBlock(train: Trainset): boolean {
  if (train.status === 'running') return true;
  if (train.status === 'breakdown' && !train.blbAtStation) return true;
  if (
    train.status === 'waiting_signal' &&
    typeof train.signalStopProgress === 'number' &&
    train.signalStopProgress > 0.02
  ) {
    return true;
  }
  return false;
}

/**
 * Checks whether a double-track segment can run emergency Wrong-Line Working (Operasi Jalur Tunggal Darurat)
 * on the healthy opposing lane when the train's own directional lane is blocked by a BLB train.
 */
export function isWrongLineSingleTrackAvailable(
  occupied: ReadonlyMap<string, BlockOccupant>,
  seg: Pick<TrackSegment, 'id' | 'isDoubleTrack' | 'isDoubleDoubleTrack' | 'distanceKm'>,
  ownDirKey: BlockDirectionKey
): boolean {
  if (!seg.isDoubleTrack || isDoubleDoubleTrackSegment(seg)) return false;
  if (ownDirKey !== 'AB' && ownDirKey !== 'BA') return false;
  const oppDirKey: BlockDirectionKey = ownDirKey === 'AB' ? 'BA' : 'AB';
  const blockCount = getSegmentBlockCount(seg);
  for (let b = 0; b < blockCount; b++) {
    if (occupied.has(getBlockKey(seg.id, oppDirKey, b))) return false;
  }
  return true;
}

/**
 * Builds the authoritative strict 1-train-per-directional-block occupancy map from current state.
 */
export function buildLiveBlockOccupancy(
  state: Pick<GameState, 'segments' | 'routes' | 'trainsets' | 'rescueUnits'>
): Map<string, BlockOccupant> {
  const occupied = new Map<string, BlockOccupant>();

  // 1. Active Kereta Penolong (NR) claims its current and immediate next block with #1 priority.
  //    On intermediate double-track segments, claim ONLY NR's own directional lane so opposing KRL traffic
  //    does not freeze across the entire corridor; lock both lanes only on the final incident segment.
  for (const ru of Object.values(state.rescueUnits ?? {})) {
    if (ru.status !== 'en_route') continue;
    const pathIndices = [ru.currentPathIndex, ru.currentPathIndex + 1].filter(
      (idx) => idx >= 0 && idx < ru.pathSegmentIds.length
    );
    const lastPathIdx = ru.pathSegmentIds.length - 1;
    for (const pIdx of pathIndices) {
      const segId = ru.pathSegmentIds[pIdx];
      const seg = state.segments[segId];
      if (!seg) continue;
      const count = getSegmentBlockCount(seg);
      const nrFrom = ru.pathStationIds[pIdx] ?? seg.fromId;
      const isFinalTargetSeg = pIdx === lastPathIdx;
      const dirs: BlockDirectionKey[] = isDoubleDoubleTrackSegment(seg)
        ? isFinalTargetSeg
          ? ['AB_KAJJ', 'BA_KAJJ', 'AB_KRL', 'BA_KRL']
          : [getBlockDirectionKey(seg, nrFrom, false)]
        : seg.isDoubleTrack
          ? isFinalTargetSeg
            ? ['AB', 'BA']
            : [getBlockDirectionKey(seg, nrFrom, false)]
          : ['SINGLE'];
      for (const dirKey of dirs) {
        for (let b = 0; b < count; b++) {
          const key = getBlockKey(segId, dirKey, b);
          if (!occupied.has(key)) {
            occupied.set(key, {
              trainId: ru.id,
              trainName: `${ru.code} (Prioritas Utama)`,
              segId,
              dirKey,
              fromStId: nrFrom,
              toStId: ru.pathStationIds[pIdx + 1] ?? seg.toId,
              blockIndex: b,
              progress: 0.5,
              isBlb: false,
              isRescue: true,
              isHeldAtSignal: false,
            });
          }
        }
      }
    }
  }

  // 2. Active physical trainsets occupying track blocks
  for (const train of Object.values(state.trainsets)) {
    if (!isTrainPhysicallyOnBlock(train)) continue;
    if (!train.routeId) continue;
    const route = state.routes[train.routeId];
    const mv = resolveTrainSegEndpoints(route, train.currentSegmentIndex, train.direction);
    if (!mv) continue;
    const seg = state.segments[mv.segId];
    if (!seg) continue;

    const reversed = mv.fromStId === seg.toId;
    const dirKey = getBlockDirectionKey(seg, mv.fromStId, isTrainKrlCorridorUser(train, route));
    const prog =
      train.status === 'waiting_signal' && typeof train.signalStopProgress === 'number'
        ? train.signalStopProgress
        : train.segmentProgress;
    const blockIdx = getProgressBlockIndexForSegment(seg, prog, reversed);
    const key = getBlockKey(mv.segId, dirKey, blockIdx);

    if (!occupied.has(key)) {
      occupied.set(key, {
        trainId: train.id,
        trainName: train.name,
        segId: mv.segId,
        dirKey,
        fromStId: mv.fromStId,
        toStId: mv.toStId,
        blockIndex: blockIdx,
        progress: prog,
        isBlb: train.status === 'breakdown',
        isRescue: false,
        isHeldAtSignal: train.status === 'waiting_signal',
      });
    }
  }

  return occupied;
}

/**
 * Computes reserved approaching platform tracks per station so two incoming trains never lock the same platform.
 */
export function getReservedApproachingPlatformsByStation(
  state: Pick<GameState, 'routes' | 'trainsets'>
): Map<string, Set<number>> {
  const byStation = new Map<string, Set<number>>();
  for (const train of Object.values(state.trainsets)) {
    if (!train.approachingPlatformTrack || train.approachingPlatformTrack < 1) continue;
    if (train.status !== 'running' && train.status !== 'waiting_signal') continue;
    if (!train.routeId) continue;
    const mv = resolveTrainSegEndpoints(
      state.routes[train.routeId],
      train.currentSegmentIndex,
      train.direction
    );
    if (!mv) continue;
    let set = byStation.get(mv.toStId);
    if (!set) {
      set = new Set<number>();
      byStation.set(mv.toStId, set);
    }
    set.add(train.approachingPlatformTrack);
  }
  return byStation;
}

/**
 * Resolves deterministic queue key for any train waiting at a signal (or ready to depart).
 */
export function getTrainSignalQueueKey(
  state: Pick<GameState, 'segments' | 'routes'>,
  train: Trainset
): string | null {
  if (!train.routeId) return null;
  const route = state.routes[train.routeId];
  const mv = resolveTrainSegEndpoints(route, train.currentSegmentIndex, train.direction);
  if (!mv) return null;
  const seg = state.segments[mv.segId];
  if (!seg) return null;

  if (train.signalHoldReason === 'platform_queue') {
    return `PLAT:${mv.toStId}`;
  }
  const blockCount = getSegmentBlockCount(seg);
  const reversed = mv.fromStId === seg.toId;
  const dirKey = getBlockDirectionKey(seg, mv.fromStId, isTrainKrlCorridorUser(train, route));
  const targetBlock =
    typeof train.signalStopProgress === 'number' && train.signalStopProgress > 0.02
      ? Math.min(
          blockCount - 1,
          getProgressBlockIndexForSegment(seg, train.signalStopProgress, reversed) + 1
        )
      : 0;
  return `BLK:${getBlockKey(mv.segId, dirKey, targetBlock)}`;
}

/**
 * Computes deterministic FIFO + Priority anti-starvation queue rankings for all trains currently in `waiting_signal`.
 * Anti-starvation aging adds +4 effective priority per 10 sim-minutes waited so local trains are never starved indefinitely.
 */
export function computeSignalQueuePositions(
  state: Pick<GameState, 'segments' | 'routes' | 'trainsets'>,
  simTimeSec: number,
  getPriority: (train: Trainset) => number
): Map<string, SignalQueueEntry> {
  const buckets = new Map<
    string,
    Array<{ trainId: string; effectivePriority: number; enteredSimSec: number }>
  >();

  for (const train of Object.values(state.trainsets)) {
    if (train.status !== 'waiting_signal') continue;
    const qKey = getTrainSignalQueueKey(state, train);
    if (!qKey) continue;
    const entered = train.signalQueueEnteredSimSec ?? simTimeSec;
    const waitMin = Math.max(0, (simTimeSec - entered) / 60);
    const agingBonus = Math.floor(waitMin / 10) * 4;
    const effectivePriority = getPriority(train) + agingBonus;

    let list = buckets.get(qKey);
    if (!list) {
      list = [];
      buckets.set(qKey, list);
    }
    list.push({ trainId: train.id, effectivePriority, enteredSimSec: entered });
  }

  const result = new Map<string, SignalQueueEntry>();
  for (const [qKey, list] of buckets.entries()) {
    list.sort((a, b) => {
      if (b.effectivePriority !== a.effectivePriority) {
        return b.effectivePriority - a.effectivePriority;
      }
      if (a.enteredSimSec !== b.enteredSimSec) {
        return a.enteredSimSec - b.enteredSimSec;
      }
      return a.trainId.localeCompare(b.trainId);
    });
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      result.set(item.trainId, {
        trainId: item.trainId,
        queueKey: qKey,
        position: i + 1,
        totalInQueue: list.length,
        effectivePriority: item.effectivePriority,
        enteredSimSec: item.enteredSimSec,
      });
    }
  }
  return result;
}

/** Whether a train on this route stops at the station for passengers. */
function needsPlatformAt(route: Route | undefined, stationId: string): boolean {
  if (!route || isFreightRoute(route)) return false;
  return (
    stationId === route.stationIds[0] ||
    stationId === route.stationIds[route.stationIds.length - 1] ||
    !route.stopStationIds?.length ||
    route.stopStationIds.includes(stationId)
  );
}

/**
 * Single-track deadlock prevention interlock:
 * Prevents sending a train into a single-track petak toward `toStId` when ALL platforms at `toStId`
 * are full (including reserved approaching trains) AND an opposing train at `toStId` is already queued
 * to exit onto the exact same single-track petak. Tracks this train may not use do not count as free.
 */
export function wouldCauseSingleTrackDeadlock(
  state: Pick<GameState, 'stations' | 'segments' | 'routes' | 'trainsets'>,
  segId: string,
  fromStId: string,
  toStId: string,
  selfId: string,
  reservedAtDest?: ReadonlySet<number>
): { blockedBy: string } | null {
  const seg = state.segments[segId];
  if (!seg || seg.isDoubleTrack) return null;
  const destSt = state.stations[toStId];
  if (!destSt) return null;

  const totalPlatforms = getStationPlatformCount(destSt);
  const occ = getStationPlatformOccupancy(state.trainsets, toStId, selfId);
  const usedTracks = new Set<number>(occ.keys());
  if (reservedAtDest) {
    for (const r of reservedAtDest) usedTracks.add(r);
  }
  const self = state.trainsets[selfId];
  const selfRoute = self?.routeId ? state.routes[self.routeId] : undefined;
  for (const t of getTracksOffLimits(toStId, needsPlatformAt(selfRoute, toStId))) {
    if (t <= totalPlatforms) usedTracks.add(t);
  }
  if (usedTracks.size < totalPlatforms) return null;

  // Destination station is 100% full (or fully reserved) — check if any train sitting there wants to enter this exact single-track segment back toward fromStId
  for (const ts of occ.values()) {
    if (ts.status !== 'waiting_signal' || !ts.routeId) continue;
    const mv = resolveTrainSegEndpoints(state.routes[ts.routeId], ts.currentSegmentIndex, ts.direction);
    if (mv && mv.segId === segId && mv.fromStId === toStId && mv.toStId === fromStId) {
      return { blockedBy: `${ts.name} (Anti-Deadlock ${destSt.code})` };
    }
  }
  return null;
}

/**
 * Exact AND/OR Wait-For Graph deadlock detector for PPKA signaling & station platform queues.
 * Identifies `waiting_signal` trains trapped in a genuine mutual lock cycle (e.g. `ANTRE BLOK` <-> `ANTRE PERON`
 * across single-track or congested double-track corridors), while strictly ignoring normal temporary holds behind
 * moving/boarding/turnaround trains or genuine external incidents (BLB breakdown, track hazards, rescue units, fuel).
 */
export function detectDeadlockedTrains(
  state: Pick<GameState, 'stations' | 'segments' | 'routes' | 'trainsets'>,
  occupiedBlocks: ReadonlyMap<string, BlockOccupant>,
  reservedByStation?: ReadonlyMap<string, ReadonlySet<number>>
): Set<string> {
  const candidates: Trainset[] = [];
  const canProgress = new Set<string>();
  const externalBlocked = new Set<string>();

  for (const t of Object.values(state.trainsets)) {
    if (
      t.status === 'running' ||
      t.status === 'boarding' ||
      t.status === 'turnaround' ||
      t.status === 'maintenance' ||
      (t.status === 'waiting_schedule' && t.timerSimSec <= 180)
    ) {
      canProgress.add(t.id);
    } else if (t.status === 'breakdown' || t.status === 'waiting_fuel') {
      externalBlocked.add(t.id);
    } else if (t.status === 'waiting_signal') {
      if (
        t.signalHoldReason === 'hazard' ||
        t.signalHoldReason === 'blb_block' ||
        t.signalHoldReason === 'rescue_priority'
      ) {
        externalBlocked.add(t.id);
      } else if (t.routeId && state.routes[t.routeId]) {
        candidates.push(t);
      }
    }
  }

  if (candidates.length === 0) return new Set();

  // Precompute station platform occupancy maps once
  const stationOccCache = new Map<string, Map<number, Trainset>>();
  const getOcc = (stId: string) => {
    let m = stationOccCache.get(stId);
    if (!m) {
      m = getStationPlatformOccupancy(state.trainsets, stId);
      stationOccCache.set(stId, m);
    }
    return m;
  };

  // Precompute wait dependencies for each waiting_signal candidate
  interface WaitDep {
    train: Trainset;
    mode: 'or' | 'and';
    deps: string[];
    destStId?: string;
    hasFreePlatform?: boolean;
  }
  const waitDeps: WaitDep[] = [];

  for (const t of candidates) {
    const route = state.routes[t.routeId!];
    const mv = resolveTrainSegEndpoints(route, t.currentSegmentIndex, t.direction);
    const seg = mv ? state.segments[mv.segId] : undefined;
    if (!mv || !seg) {
      canProgress.add(t.id);
      continue;
    }

    const isMidTrack = typeof t.signalStopProgress === 'number' && t.signalStopProgress > 0.02;
    const blockCount = getSegmentBlockCount(seg);
    const trainIsKrl = isTrainKrlCorridorUser(t, route);
    const dirKey = getBlockDirectionKey(seg, mv.fromStId, trainIsKrl);

    const computeForbiddenDestTracks = (destId: string, totalPlats: number): Set<number> => {
      const forbidden = computePolicyForbiddenDestTracks(destId, totalPlats);
      for (const trk of getTracksOffLimits(destId, needsPlatformAt(route, destId))) forbidden.add(trk);
      return forbidden;
    };
    const computePolicyForbiddenDestTracks = (destId: string, totalPlats: number): Set<number> => {
      const axis = resolveApproachAxisSign(state, mv.fromStId, destId, t.direction);
      const nextAfterDest = resolveTrainSegEndpoints(
        route,
        t.currentSegmentIndex + t.direction,
        t.direction
      );
      let nextRealId = nextAfterDest?.toStId;
      if (nextRealId && state.stations[nextRealId]?.isJunctionNode) {
        const startIdx = t.currentSegmentIndex + t.direction;
        let cur = startIdx + (t.direction === 1 ? 1 : 0);
        while (cur >= 0 && cur < route.stationIds.length) {
          const cand = route.stationIds[cur];
          if (!state.stations[cand]?.isJunctionNode) {
            nextRealId = cand;
            break;
          }
          cur += t.direction;
        }
      }
      const isTerminusDest =
        (t.direction === 1 && t.currentSegmentIndex >= route.segmentIds.length - 1) ||
        (t.direction === -1 && t.currentSegmentIndex <= 0);
      const willStopDest =
        isTerminusDest ||
        (route.stopStationIds ? route.stopStationIds.includes(destId) : true);
      const serviceCategory = toTrainServiceCategory(
        route.serviceType ?? (trainIsKrl ? 'commuter' : 'passenger')
      );
      const userPol = evaluateStationTrackRoutingPolicy({
        stationId: destId,
        serviceCategory,
        corridorSegId: nextAfterDest?.segId ?? mv.segId,
        incomingSegId: mv.segId,
        outgoingSegId: nextAfterDest?.segId ?? mv.segId,
        nextStationId: nextAfterDest?.toStId,
        nextRealStationId: nextRealId,
        segments: state.segments,
        travelAxisSign: axis,
        isStopping: willStopDest,
        totalPlatforms: totalPlats,
      });
      if (userPol?.isStrictUserPolicy) {
        return new Set<number>(userPol.forbiddenTracks ?? []);
      }

      if (DDT_SMALL_STATION_IDS.has(destId)) {
        const ddt = getDdtSmallStationPreferredOrder(axis, trainIsKrl, willStopDest, false);
        return new Set<number>(ddt.forbiddenTracks);
      }
      if (destId === 'BKS') {
        const bks = getBekasiStationPreferredOrder(
          axis,
          trainIsKrl,
          willStopDest,
          false,
          nextRealId ?? nextAfterDest?.toStId,
          route.stationIds
        );
        return new Set<number>(bks.forbiddenTracks);
      }
      if (destId === 'CKR') {
        const ckr = getCikarangStationPreferredOrder(axis, trainIsKrl, willStopDest, false);
        return new Set<number>(ckr.forbiddenTracks);
      }
      if (BKS_CKR_SMALL_STATION_IDS.has(destId)) {
        const bcs = getBekasiCikarangSmallStationPreferredOrder(axis, trainIsKrl, false);
        return new Set<number>(bcs.forbiddenTracks);
      }
      const forb = destId === 'JNG'
        ? trainIsKrl
          ? new Set<number>([1, 2, 3])
          : new Set<number>([4, 5, 6])
        : new Set<number>();
      if (userPol?.forbiddenTracks) {
        for (const f of userPol.forbiddenTracks) forb.add(f);
      }
      if (!isTerminusDest && isDoubleTrackStation(state, destId)) {
        const oppMain = getOpposingMainlineTrack(totalPlats, true, axis, destId);
        if (oppMain !== null) forb.add(oppMain);
      }
      return forb;
    };

    if (isMidTrack && t.signalHoldReason === 'platform_queue') {
      const destSt = state.stations[mv.toStId];
      if (destSt?.isJunctionNode) {
        canProgress.add(t.id);
        continue;
      }
      const totalPlats = destSt ? getStationPlatformCount(destSt) : 2;
      const occ = getOcc(mv.toStId);
      const reserved = reservedByStation?.get(mv.toStId);
      const used = new Set<number>(occ.keys());
      if (reserved) {
        for (const r of reserved) used.add(r);
      }
      const forbidden = computeForbiddenDestTracks(mv.toStId, totalPlats);
      let hasFree = false;
      for (let trk = 1; trk <= totalPlats; trk++) {
        if (forbidden.has(trk)) continue;
        if (!used.has(trk)) {
          hasFree = true;
          break;
        }
      }
      const deps: string[] = [];
      for (const [trk, u] of occ.entries()) {
        if (forbidden.has(trk)) continue;
        if (u.id !== t.id) deps.push(u.id);
      }
      waitDeps.push({
        train: t,
        mode: 'or',
        deps,
        destStId: mv.toStId,
        hasFreePlatform: hasFree,
      });
    } else if (isMidTrack) {
      const curIdx = getProgressBlockIndex(t.signalStopProgress!, blockCount);
      const nextIdx = Math.min(blockCount - 1, curIdx + 1);
      const occ = occupiedBlocks.get(getBlockKey(mv.segId, dirKey, nextIdx));
      if (occ && occ.isRescue) {
        externalBlocked.add(t.id);
      } else if (occ && occ.isBlb) {
        externalBlocked.add(t.id);
      } else {
        waitDeps.push({
          train: t,
          mode: 'and',
          deps: occ && occ.trainId !== t.id ? [occ.trainId] : [],
        });
      }
    } else {
      // Held at station starter signal waiting to enter block 0 of mv.segId
      const entryOcc = occupiedBlocks.get(getBlockKey(mv.segId, dirKey, 0));
      if (entryOcc && (entryOcc.isRescue || entryOcc.isBlb)) {
        externalBlocked.add(t.id);
      } else if (entryOcc && entryOcc.trainId !== t.id) {
        waitDeps.push({
          train: t,
          mode: 'and',
          deps: [entryOcc.trainId],
        });
      } else if (t.signalHoldReason === 'crossing' || t.signalHoldReason === 'platform_queue') {
        // Block 0 is empty, but train is held by anti-deadlock / downstream platform admission interlock at mv.toStId
        const destSt = state.stations[mv.toStId];
        if (destSt?.isJunctionNode) {
          canProgress.add(t.id);
          continue;
        }
        const totalPlats = destSt ? getStationPlatformCount(destSt) : 2;
        const occ = getOcc(mv.toStId);
        const forbidden = computeForbiddenDestTracks(mv.toStId, totalPlats);
        const deps: string[] = [];
        let hasFree = false;
        for (let trk = 1; trk <= totalPlats; trk++) {
          if (forbidden.has(trk)) continue;
          const u = occ.get(trk);
          if (!u) hasFree = true;
          else if (u.id !== t.id) deps.push(u.id);
        }
        waitDeps.push({
          train: t,
          mode: 'or',
          deps,
          destStId: mv.toStId,
          hasFreePlatform: hasFree && t.signalHoldReason !== 'platform_queue',
        });
      } else {
        // Block 0 is empty and no destination platform block -> will move cleanly on next evaluation
        canProgress.add(t.id);
      }
    }
  }

  // Fixed-point reduction: propagate progressability & external incident blockage
  let changed = true;
  while (changed) {
    changed = false;
    for (const wd of waitDeps) {
      const id = wd.train.id;
      if (canProgress.has(id) || externalBlocked.has(id)) continue;

      if (wd.mode === 'or') {
        if (wd.hasFreePlatform || wd.deps.some((d) => canProgress.has(d))) {
          canProgress.add(id);
          changed = true;
        } else if (wd.deps.length > 0 && wd.deps.every((d) => externalBlocked.has(d))) {
          externalBlocked.add(id);
          changed = true;
        }
      } else {
        if (wd.deps.length === 0 || wd.deps.every((d) => canProgress.has(d))) {
          canProgress.add(id);
          changed = true;
        } else if (wd.deps.some((d) => externalBlocked.has(d))) {
          externalBlocked.add(id);
          changed = true;
        }
      }
    }
  }

  const deadlocked = new Set<string>();
  for (const wd of waitDeps) {
    if (!canProgress.has(wd.train.id) && !externalBlocked.has(wd.train.id)) {
      deadlocked.add(wd.train.id);
    }
  }
  return deadlocked;
}

const doubleTrackStationSetCache = new WeakMap<
  Record<string, TrackSegment>,
  Set<string>
>();

/**
 * Checks whether a station's emplasemen is a double-track layout (connected to >= 1 double-track segment).
 * Cached per `segments` reference via WeakMap for O(1) lookup inside simulation ticks & 60fps rendering!
 */
export function isDoubleTrackStation(
  state: Pick<GameState, 'segments'>,
  stationId: string
): boolean {
  let set = doubleTrackStationSetCache.get(state.segments);
  if (!set) {
    set = new Set<string>();
    for (const seg of Object.values(state.segments)) {
      if (seg.isDoubleTrack) {
        set.add(seg.fromId);
        set.add(seg.toId);
      }
    }
    doubleTrackStationSetCache.set(state.segments, set);
  }
  return set.has(stationId);
}

/**
 * Determines whether a platform track number requires a diverging (reverse) wesel route.
 * Uses the unified `getStationMainlineMapping` shared with `stationEmplasemen2D.ts` and `engine.ts`:
 * - DDT 4-track small stations (`KLD, BUA, KLDB, CUK, KRJ`): I & II (North KAJJ straight) & III & IV (South KRL) are direct alignments.
 * - Bekasi – Cikarang 4-track small stations (`BKST, TB, CIT, MTM`): II & III are straight mainlines; I & IV are overtaking side loops.
 * - Bekasi (`BKS`) & Cikarang (`CKR`) 8-track hubs: II & III (North KAJJ straight LS) & V, VII (KRL main) are straight; I, IV, VI, VIII diverge.
 * - Jakarta Kota (`JAKK` 12J): IV–V (Pasar Senen), VIII–IX (Kampung Bandan), XI–XII (Manggarai) are straight corridor tracks; I–III, VI–VII, X diverge.
 * - Double-track: 2J -> I & II straight; 3J-5J -> II & III straight; 6J+ -> III & IV straight.
 * - Single-track: 2J -> I straight; 3J+ -> II straight (center mainline); outer loops diverge.
 */
export function isPlatformTrackDiverging(
  platformTrack: number,
  doubleTrackStation: boolean,
  platformCount: number,
  stationId?: string
): boolean {
  if (stationId && DDT_SMALL_STATION_IDS.has(stationId)) {
    // All 4 tracks (I, II North KAJJ + III, IV South KRL around center island platform) are direct alignments!
    return false;
  }
  if (stationId && BKS_CKR_SMALL_STATION_IDS.has(stationId)) {
    // II & III straight mainlines; I & IV diverging overtaking side loops for KRL when overtaken by KAJJ!
    return platformTrack === 1 || platformTrack === 4;
  }
  if (stationId === 'BKS' || stationId === 'CKR') {
    // II, III (North KAJJ LS straight) & V, VII (South KRL through) are straight; I, IV, VI, VIII diverge!
    return platformTrack === 1 || platformTrack === 4 || platformTrack === 6 || platformTrack === 8;
  }
  if (stationId === 'JAKK') {
    return !(
      platformTrack === 4 ||
      platformTrack === 5 ||
      platformTrack === 8 ||
      platformTrack === 9 ||
      platformTrack === 11 ||
      platformTrack === 12
    );
  }
  if (stationId === 'JNG') {
    // II-III (KAJJ lurus PSE<->BKS) & IV-V (KRL lurus MTR<->BKS) straight; I & VI side emplasemen diverge!
    return platformTrack === 1 || platformTrack === 6;
  }
  if (stationId === 'MRI') {
    // Ground III-IV & Upper L2(8)-L3(9) straight mainlines; I-II, V-VI, L1(7), L4(10) diverge!
    return !(platformTrack === 3 || platformTrack === 4 || platformTrack === 8 || platformTrack === 9);
  }
  if (stationId === 'KPB') {
    // Lower IV-V & Upper VII-VIII straight mainlines; I-III & VI diverge!
    return !(platformTrack === 4 || platformTrack === 5 || platformTrack === 7 || platformTrack === 8);
  }
  if (stationId === 'THB') {
    // I-II (Rangkasbitung) & IV-V (Angke/Manggarai) direct corridor tracks; III & VI stabling diverge!
    return platformTrack === 3 || platformTrack === 6;
  }
  if (stationId === 'DU') {
    // I-II (Tangerang) & III-IV (Angke/THB) direct corridor tracks; V stabling diverges!
    return platformTrack === 5;
  }
  const mapping = getStationMainlineMapping(platformCount, doubleTrackStation, stationId);
  return !mapping.mainlineTracks.includes(platformTrack);
}

const snapshotCache = new WeakMap<GameState, NetworkSignalSnapshot>();

/**
 * Computes a complete live PPKA signaling, block-occupancy, and active-route-lock snapshot
 * cached per immutable GameState reference (O(1) lookup inside 60 FPS PixiJS ticker!).
 */
export function computeNetworkSignalSnapshot(state: GameState): NetworkSignalSnapshot {
  const cached = snapshotCache.get(state);
  if (cached) return cached;

  const occupiedBlocks = buildLiveBlockOccupancy(state);
  const starterSignals = new Map<string, SignalAspect>();
  const homeSignals = new Map<string, SignalAspect>();
  const intermediateSignals = new Map<string, SignalAspect>();
  const stationQueueCounts = new Map<string, number>();
  const activeRouteLocks: ActiveRouteLock[] = [];

  const activeHazardSegIds = new Set<string>();
  for (const hz of Object.values(state.trackHazards ?? {})) {
    if (!hz.resolved) {
      for (const sid of hz.segmentIds) activeHazardSegIds.add(sid);
    }
  }

  // Precompute free-platform counts per unlocked station
  const stationFreePlatforms = new Map<string, number>();
  const stationDoubleMap = new Map<string, boolean>();
  for (const st of Object.values(state.stations)) {
    if (!st.unlocked) continue;
    const total = getStationPlatformCount(st);
    const used = new Set(getStationPlatformOccupancy(state.trainsets, st.id).keys());
    for (const t of getTracksOffLimits(st.id, false)) if (t <= total) used.add(t);
    stationFreePlatforms.set(st.id, Math.max(0, total - used.size));
    stationDoubleMap.set(st.id, isDoubleTrackStation(state, st.id));
  }

  // 1. Compute Starter, Intermediate, and Home signal aspects for every unlocked track segment
  for (const seg of Object.values(state.segments)) {
    if (!seg.unlocked) continue;
    const blockCount = getSegmentBlockCount(seg);
    const isHazard = activeHazardSegIds.has(seg.id);

    const isDdt = isDoubleDoubleTrackSegment(seg);
    const endpoints: Array<{ from: string; to: string; dirKey: BlockDirectionKey; baseDir?: 'AB' | 'BA' }> = isDdt
      ? [
          { from: seg.fromId, to: seg.toId, dirKey: 'AB_KAJJ', baseDir: 'AB' },
          { from: seg.toId, to: seg.fromId, dirKey: 'BA_KAJJ', baseDir: 'BA' },
          { from: seg.fromId, to: seg.toId, dirKey: 'AB_KRL', baseDir: 'AB' },
          { from: seg.toId, to: seg.fromId, dirKey: 'BA_KRL', baseDir: 'BA' },
        ]
      : seg.isDoubleTrack
        ? [
            { from: seg.fromId, to: seg.toId, dirKey: 'AB' },
            { from: seg.toId, to: seg.fromId, dirKey: 'BA' },
          ]
        : [
            { from: seg.fromId, to: seg.toId, dirKey: 'SINGLE' },
            { from: seg.toId, to: seg.fromId, dirKey: 'SINGLE' },
          ];

    const mergeWorstAspect = (a: SignalAspect | undefined, b: SignalAspect): SignalAspect => {
      if (!a) return b;
      if (a === 'red' || b === 'red') return 'red';
      if (a === 'yellow' || b === 'yellow') return 'yellow';
      return 'green';
    };

    for (const ep of endpoints) {
      const b0Key = getBlockKey(seg.id, ep.dirKey, 0);
      const b0Occ = occupiedBlocks.get(b0Key);
      const b1Occ =
        blockCount >= 2 ? occupiedBlocks.get(getBlockKey(seg.id, ep.dirKey, 1)) : undefined;

      // Starter Signal (leaving ep.from onto seg.id)
      let starterAspect: SignalAspect = 'green';
      if (isHazard || b0Occ) {
        starterAspect = 'red';
      } else if (b1Occ) {
        starterAspect = 'yellow';
      }
      starterSignals.set(`${ep.from}:${seg.id}:${ep.dirKey}`, starterAspect);
      if (ep.baseDir) {
        const aliasKey = `${ep.from}:${seg.id}:${ep.baseDir}`;
        starterSignals.set(aliasKey, mergeWorstAspect(starterSignals.get(aliasKey), starterAspect));
      }

      // Home Signal (entering ep.to from seg.id)
      const freePlats = stationFreePlatforms.get(ep.to) ?? 1;
      let homeAspect: SignalAspect = freePlats <= 0 ? 'red' : 'green';
      // Check if an approaching train on this segment is routed to a diverging siding -> yellow aspect
      if (homeAspect === 'green') {
        const lastBlockOcc = occupiedBlocks.get(getBlockKey(seg.id, ep.dirKey, blockCount - 1));
        if (lastBlockOcc && lastBlockOcc.toStId === ep.to) {
          const t = state.trainsets[lastBlockOcc.trainId];
          if (t && t.approachingPlatformTrack) {
            const dst = state.stations[ep.to];
            const pCount = dst ? getStationPlatformCount(dst) : 2;
            if (
              isPlatformTrackDiverging(
                t.approachingPlatformTrack,
                Boolean(stationDoubleMap.get(ep.to)),
                pCount,
                ep.to
              )
            ) {
              homeAspect = 'yellow';
            }
          }
        }
      }
      homeSignals.set(`${ep.to}:${seg.id}:${ep.dirKey}`, homeAspect);
      if (ep.baseDir) {
        const aliasKey = `${ep.to}:${seg.id}:${ep.baseDir}`;
        homeSignals.set(aliasKey, mergeWorstAspect(homeSignals.get(aliasKey), homeAspect));
      }

      // Intermediate Automatic Block Signals (ABS) on multi-block double-track segments
      if (blockCount >= 2) {
        for (let b = 1; b < blockCount; b++) {
          const nextOcc = occupiedBlocks.get(getBlockKey(seg.id, ep.dirKey, b));
          const aheadOcc =
            b + 1 < blockCount
              ? occupiedBlocks.get(getBlockKey(seg.id, ep.dirKey, b + 1))
              : undefined;
          let absAspect: SignalAspect = 'green';
          if (isHazard || nextOcc) {
            absAspect = 'red';
          } else if (aheadOcc || (b === blockCount - 1 && homeAspect === 'red')) {
            absAspect = 'yellow';
          }
          intermediateSignals.set(`${seg.id}:${ep.dirKey}:${b}`, absAspect);
          if (ep.baseDir) {
            const aliasKey = `${seg.id}:${ep.baseDir}:${b}`;
            intermediateSignals.set(
              aliasKey,
              mergeWorstAspect(intermediateSignals.get(aliasKey), absAspect)
            );
          }
        }
      }
    }
  }

  // 2. Build Active Route Locks & Station Queue Counts for live canvas rendering
  for (const train of Object.values(state.trainsets)) {
    if (
      train.status === 'parked' ||
      train.status === 'maintenance' ||
      !train.routeId
    ) {
      continue;
    }
    const route = state.routes[train.routeId];
    const mv = resolveTrainSegEndpoints(route, train.currentSegmentIndex, train.direction);
    if (!mv) continue;
    const seg = state.segments[mv.segId];
    if (!seg || !seg.unlocked) continue;

    const trainIsKrlLock = isTrainKrlCorridorUser(train, route);
    const dirKey = getBlockDirectionKey(seg, mv.fromStId, trainIsKrlLock);
    const prog =
      train.status === 'waiting_signal' && typeof train.signalStopProgress === 'number'
        ? train.signalStopProgress
        : train.segmentProgress;
    const blockCount = getSegmentBlockCount(seg);
    const blockIndex = getProgressBlockIndexForSegment(seg, prog, mv.fromStId === seg.toId);

    const resolveDefaultTrackForStation = (
      stId: string,
      axisSign: 1 | -1,
      pCount: number,
      isDouble: boolean,
      corridorSeg: string,
      nextSt?: string,
      incomingSeg?: string,
      isStopping = true
    ): number => {
      const customPol = evaluateStationTrackRoutingPolicy({
        stationId: stId,
        serviceCategory: toTrainServiceCategory(
          route?.serviceType ?? (trainIsKrlLock ? 'commuter' : 'passenger')
        ),
        corridorSegId: corridorSeg,
        incomingSegId: incomingSeg,
        outgoingSegId: corridorSeg,
        nextStationId: nextSt,
        segments: state.segments,
        travelAxisSign: axisSign,
        isStopping,
        totalPlatforms: pCount,
      });
      const ruleTracks = customPol?.isStrictUserPolicy ? customPol.preferredOrder : undefined;
      if (!isStopping && incomingSeg) {
        const straight = resolveStraightThroughTrack(state, {
          stationId: stId,
          incomingSegId: incomingSeg,
          outgoingSegId: corridorSeg,
          isKrl: trainIsKrlLock,
          route,
          allowedTracks: ruleTracks,
          forbiddenTracks: customPol?.forbiddenTracks,
        });
        if (straight !== null) return straight;
      }
      if (ruleTracks && ruleTracks.length > 0) return ruleTracks[0];
      if (state.stations[stId]?.isJunctionNode && isDoubleDoubleTrackSegment(seg)) {
        return getDdtSmallStationPreferredOrder(axisSign, trainIsKrlLock, false, false).preferredOrder[0];
      }
      if (DDT_SMALL_STATION_IDS.has(stId)) {
        return getDdtSmallStationPreferredOrder(axisSign, trainIsKrlLock, true, false).preferredOrder[0];
      }
      if (BKS_CKR_SMALL_STATION_IDS.has(stId)) {
        return getBekasiCikarangSmallStationPreferredOrder(axisSign, trainIsKrlLock, false).preferredOrder[0];
      }
      if (stId === 'BKS') {
        return getBekasiStationPreferredOrder(
          axisSign,
          trainIsKrlLock,
          true,
          false,
          nextSt,
          route?.stationIds
        ).preferredOrder[0];
      }
      if (stId === 'CKR') {
        return getCikarangStationPreferredOrder(axisSign, trainIsKrlLock, true, false).preferredOrder[0];
      }
      if (stId === 'JAKK') {
        return getJakartaKotaCorridorPreferredOrder(corridorSeg, route?.stationIds, true)[0];
      }
      if (stId === 'JNG') {
        return getJatinegaraPreferredOrder(
          axisSign,
          trainIsKrlLock,
          false,
          route?.stationIds,
          corridorSeg
        ).preferredOrder[0];
      }
      if (stId === 'MRI') {
        const isGambirKajj =
          !trainIsKrlLock &&
          Boolean(route?.stationIds?.includes('GMR')) &&
          (corridorSeg === 'SEG_CKI_MRI' || Boolean(route?.stationIds?.includes('JNG')));
        const isUpper =
          !isGambirKajj &&
          (corridorSeg === 'SEG_CKI_MRI' ||
            (corridorSeg === 'SEG_MRI_TEB' &&
              !Boolean(route?.stationIds?.includes('SUD') || route?.stationIds?.includes('THB'))));
        return getManggaraiStationPreferredOrder(
          isUpper,
          axisSign,
          corridorSeg,
          route?.stationIds,
          nextSt,
          false
        ).preferredOrder[0];
      }
      if (stId === 'KPB') {
        const isUpper = corridorSeg === 'SEG_JAKK_KPB' || corridorSeg === 'SEG_KPB_AC';
        return getKampungBandanPreferredOrder(isUpper, axisSign, false).preferredOrder[0];
      }
      if (stId === 'THB') {
        return getTanahAbangPreferredOrder(axisSign, corridorSeg, route?.stationIds, false).preferredOrder[0];
      }
      if (stId === 'DU') {
        return getDuriPreferredOrder(axisSign, corridorSeg, route?.stationIds, false).preferredOrder[0];
      }
      return getStraightMainlineTrack(pCount, isDouble, axisSign, stId);
    };

    if (train.status === 'waiting_signal') {
      const qStationId =
        train.signalHoldReason === 'platform_queue' ? mv.toStId : train.lastStationId;
      stationQueueCounts.set(qStationId, (stationQueueCounts.get(qStationId) ?? 0) + 1);

      const st = state.stations[qStationId];
      const pCount = st ? getStationPlatformCount(st) : 2;
      const stDouble = Boolean(stationDoubleMap.get(qStationId));
      const qAxis =
        train.signalHoldReason === 'platform_queue'
          ? resolveApproachAxisSign(state, mv.fromStId, mv.toStId, train.direction)
          : resolveDepartureAxisSign(state, mv.fromStId, mv.toStId, train.direction);
      const fallbackQTrack = resolveDefaultTrackForStation(
        qStationId,
        qAxis,
        pCount,
        stDouble,
        mv.segId,
        train.signalHoldReason === 'platform_queue' ? undefined : mv.toStId
      );
      const platTrack =
        train.signalHoldReason === 'platform_queue'
          ? train.approachingPlatformTrack ?? fallbackQTrack
          : train.assignedPlatformTrack ?? fallbackQTrack;
      const diverging = isPlatformTrackDiverging(
        platTrack,
        stDouble,
        pCount,
        qStationId
      );

      activeRouteLocks.push({
        trainId: train.id,
        trainName: train.name,
        stationId: qStationId,
        segmentId: mv.segId,
        fromStId: mv.fromStId,
        toStId: mv.toStId,
        dirKey,
        platformTrack: platTrack,
        weselState: diverging ? 'reverse' : 'normal',
        phase: 'queued',
        aspect: 'red',
        blockIndex,
        blockCount,
        progress: prog,
        queuePosition: train.signalQueuePosition ?? 1,
      });
      continue;
    }

    if (train.status === 'running') {
      // Departing throat lock (first 28% of segment)
      if (prog < 0.28) {
        const fromSt = state.stations[mv.fromStId];
        const pCount = fromSt ? getStationPlatformCount(fromSt) : 2;
        const fromDouble = Boolean(stationDoubleMap.get(mv.fromStId));
        const depAxisSign = resolveDepartureAxisSign(state, mv.fromStId, mv.toStId, train.direction);
        const depTrack =
          train.departingPlatformTrack ??
          resolveDefaultTrackForStation(mv.fromStId, depAxisSign, pCount, fromDouble, mv.segId, mv.toStId);
        const diverging = isPlatformTrackDiverging(
          depTrack,
          fromDouble,
          pCount,
          mv.fromStId
        );
        activeRouteLocks.push({
          trainId: train.id,
          trainName: train.name,
          stationId: mv.fromStId,
          segmentId: mv.segId,
          fromStId: mv.fromStId,
          toStId: mv.toStId,
          dirKey,
          platformTrack: depTrack,
          weselState: diverging ? 'reverse' : 'normal',
          phase: 'departing',
          aspect: train.activeSignalAspect ?? (diverging ? 'yellow' : 'green'),
          blockIndex,
          blockCount,
          progress: prog,
        });
      }

      // Approaching destination throat lock (last 35% of segment)
      if (prog >= 0.65) {
        const toSt = state.stations[mv.toStId];
        const pCount = toSt ? getStationPlatformCount(toSt) : 2;
        const toDouble = Boolean(stationDoubleMap.get(mv.toStId));
        const appAxisSign = resolveApproachAxisSign(state, mv.fromStId, mv.toStId, train.direction);
        const nextMv = resolveTrainSegEndpoints(
          route,
          train.currentSegmentIndex + train.direction,
          train.direction
        );
        const appTrack =
          train.approachingPlatformTrack ??
          resolveDefaultTrackForStation(
            mv.toStId,
            appAxisSign,
            pCount,
            toDouble,
            nextMv?.segId ?? mv.segId,
            nextMv?.toStId,
            mv.segId,
            !toSt?.isJunctionNode
          );
        const diverging = isPlatformTrackDiverging(
          appTrack,
          toDouble,
          pCount,
          mv.toStId
        );
        const hAspect = homeSignals.get(`${mv.toStId}:${mv.segId}:${dirKey}`) ?? 'green';
        activeRouteLocks.push({
          trainId: train.id,
          trainName: train.name,
          stationId: mv.toStId,
          segmentId: mv.segId,
          fromStId: mv.fromStId,
          toStId: mv.toStId,
          dirKey,
          platformTrack: appTrack,
          weselState: diverging ? 'reverse' : 'normal',
          phase: 'approaching',
          aspect: hAspect === 'red' ? 'red' : diverging ? 'yellow' : 'green',
          blockIndex,
          blockCount,
          progress: prog,
        });
      }

      // Open-line running block directional arrow lock
      activeRouteLocks.push({
        trainId: train.id,
        trainName: train.name,
        stationId: mv.toStId,
        segmentId: mv.segId,
        fromStId: mv.fromStId,
        toStId: mv.toStId,
        dirKey,
        platformTrack: train.approachingPlatformTrack ?? 1,
        weselState: 'normal',
        phase: 'running_block',
        aspect: train.activeSignalAspect ?? 'green',
        blockIndex,
        blockCount,
        progress: prog,
      });
    }
  }

  const snap: NetworkSignalSnapshot = {
    occupiedBlocks,
    starterSignals,
    homeSignals,
    intermediateSignals,
    stationQueueCounts,
    activeRouteLocks,
  };
  snapshotCache.set(state, snap);
  return snap;
}
