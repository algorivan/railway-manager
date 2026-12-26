// ============================================================================
// SEPUR SIMULATOR — PURE TRAIN AUDIO CLASSIFICATION & 3D STATION AUDIO RULES
// Pure helpers shared by 2D IsoWorldCanvas & 3D Station3DCanvas (unit-testable)
// ============================================================================

import { isCommuterRoute, isElectricEmuLoco } from '../sim/economy';
import { isFreightRoute, isFreightTrainset } from '../sim/freight';
import type { Route, Trainset } from '../sim/types';
import type { Scene3DMode, StationLiveTrainTrackState, StationTrainPhase } from '../three3d/types';
import type { SpatialAudioFrame } from './spatialAmbient';

export type Station3DAudioEvent =
  | { kind: 'arrival'; trainsetId: string; volume: number; pan: number }
  | { kind: 'passthrough'; trainsetId: string; volume: number; pan: number; isPreview?: boolean }
  | {
      kind: 'departure';
      trainsetId: string;
      volume: number;
      pan: number;
      isLocomotive: boolean;
      locoSpecId: string;
    };

/**
 * Returns true when a locomotive spec ID is a diesel locomotive (CC201/203/205/206/BB304, etc.),
 * and false for 1500V DC electric KRL EMU trainsets.
 */
export function isDieselLocomotiveTrain(locoSpecId?: string | null): boolean {
  if (!locoSpecId) return true;
  return !isElectricEmuLoco(locoSpecId);
}

/**
 * Returns true for long-distance passenger (KA Jarak Jauh / KAJJ) or freight (KA Barang) trains,
 * and false for KRL Commuter EMU trains.
 */
export function isLongDistanceOrFreightTrain(
  train: Pick<Trainset, 'locoSpecId' | 'carriageSpecIds'>,
  route?: Pick<Route, 'serviceType'> | null
): boolean {
  if (isFreightTrainset(train) || isFreightRoute(route)) return true;
  if (isCommuterRoute(route)) return false;
  return isDieselLocomotiveTrain(train.locoSpecId);
}

/**
 * Returns true when a diesel locomotive train is currently stopped / idling at a station
 * (eligible for the stationary locomotive idle loop).
 * Excludes running trains, KRL electric EMUs, breakdowns, and Balai Yasa overhaul units.
 */
export function shouldPlayLocomotiveStationIdle(
  train: Pick<Trainset, 'locoSpecId' | 'status' | 'stablingLocation'>
): boolean {
  if (!isDieselLocomotiveTrain(train.locoSpecId)) return false;
  if (train.status === 'running' || train.status === 'breakdown') return false;
  if (train.status === 'maintenance' && train.stablingLocation === 'balai_yasa') return false;
  return true;
}

/**
 * Smooth S-curve gain multiplier for pass-through distance attenuation (0 = far edge, 1 = station center).
 */
export function computePassThroughGain(proximity01: number): number {
  const c = Math.max(0, Math.min(1, proximity01));
  return Math.sin(0.5 * Math.PI * c) ** 1.35;
}

/**
 * Pure 3D Station / Depo / Balai Yasa audio state evaluator.
 * Computes continuous spatial layers (station ambience, stopped diesel locomotive idle, running)
 * plus one-shot transition events (arrival, long-distance/freight pass-through, departure).
 */
export function compute3DStationAudioSnapshot(params: {
  liveTrains: StationLiveTrainTrackState[];
  cameraPos: { x: number; y: number; z: number };
  sceneMode: Scene3DMode;
  prevPhases: ReadonlyMap<string, StationTrainPhase>;
}): {
  frame: SpatialAudioFrame;
  events: Station3DAudioEvent[];
  nextPhases: Map<string, StationTrainPhase>;
} {
  const { liveTrains, cameraPos, sceneMode, prevPhases } = params;
  const nextPhases = new Map<string, StationTrainPhase>();
  const events: Station3DAudioEvent[] = [];

  const camDistCenter = Math.hypot(cameraPos.x, cameraPos.y * 0.7, cameraPos.z);
  const stationProximity =
    sceneMode === 'station'
      ? Math.max(0.28, Math.min(0.92, 1.0 - Math.max(0, camDistCenter - 25) / 260))
      : sceneMode === 'depo'
        ? Math.max(0.12, Math.min(0.35, 0.35 - camDistCenter / 500))
        : 0.08;

  let idleProximity = 0;
  let runningProximity = 0;
  let speedNorm = 0;
  let brakingIntensity = 0;

  for (const lt of liveTrains) {
    const prevPhase = prevPhases.get(lt.trainsetId);
    nextPhases.set(lt.trainsetId, lt.phase);

    const isDiesel = isDieselLocomotiveTrain(lt.locoSpecId);
    const trainDist = Math.hypot(cameraPos.x, cameraPos.y * 0.6, lt.positionZ - cameraPos.z);
    const prox = Math.max(0.18, Math.min(1.0, 1.0 - Math.max(0, trainDist - 18) / 260));
    // Subtle stereo pan along the longitudinal track axis relative to camera Z
    const relZ = lt.positionZ - cameraPos.z;
    const pan = Math.max(-0.62, Math.min(0.62, relZ / 160));

    // 1. Stationary locomotive idle at station platform / depo
    if (
      isDiesel &&
      (lt.phase === 'stopped' || (sceneMode === 'depo' && lt.phase === 'depot' && lt.status !== 'maintenance'))
    ) {
      if (prox > idleProximity) idleProximity = prox;
    }

    // 2. Approaching stopping train -> clarified train arrival SFX
    if (lt.phase === 'approaching') {
      if (prox > runningProximity) {
        runningProximity = prox * 0.65;
        speedNorm = Math.min(1, lt.speedKmh / 110);
        brakingIntensity = 0.6;
      }
      if (prevPhase !== 'approaching') {
        events.push({
          kind: 'arrival',
          trainsetId: lt.trainsetId,
          volume: Math.min(0.68, Math.max(0.36, prox * 0.72)),
          pan,
        });
      }
    }

    // 3. Long-distance or freight pass-through (LS) or "Simulasi KA Melintas" preview
    if (lt.phase === 'passing' || lt.phase === 'preview') {
      const isLongDistOrFreight = isDiesel || lt.isFreightSiding;
      if (prox > runningProximity) {
        runningProximity = prox * 0.85;
        speedNorm = Math.min(1, Math.max(0.5, lt.speedKmh / 110));
        brakingIntensity = 0;
      }
      if (isLongDistOrFreight && prevPhase !== lt.phase) {
        events.push({
          kind: 'passthrough',
          trainsetId: lt.trainsetId,
          volume: Math.min(0.72, Math.max(0.42, prox * 0.78)),
          pan,
          isPreview: lt.phase === 'preview',
        });
      }
    }

    // 4. Departing train (stopped -> departing, or freshly entered departing close to platform)
    if (lt.phase === 'departing') {
      if (prox > runningProximity) {
        runningProximity = prox * 0.7;
        speedNorm = Math.min(1, lt.speedKmh / 110);
        brakingIntensity = 0;
      }
      const newlyDeparting =
        prevPhase === 'stopped' || (prevPhase === undefined && lt.distanceM < 220);
      if (newlyDeparting) {
        events.push({
          kind: 'departure',
          trainsetId: lt.trainsetId,
          volume: Math.min(0.70, Math.max(0.42, prox * 0.74)),
          pan,
          isLocomotive: isDiesel,
          locoSpecId: lt.locoSpecId,
        });
      }
    }
  }

  return {
    frame: {
      runningProximity,
      speedNorm,
      brakingIntensity,
      idleProximity,
      stationProximity,
    },
    events,
    nextPhases,
  };
}
