import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveKrlOtotetsuProfile } from './krlOtotetsuSynth';
import { ASSET_PATHS } from './sfx';
import {
  compute3DStationAudioSnapshot,
  computePassThroughGain,
  isDieselLocomotiveTrain,
  isLongDistanceOrFreightTrain,
  shouldPlayLocomotiveStationIdle,
} from './trainAudioRules';
import type { StationLiveTrainTrackState, StationTrainPhase } from '../three3d/types';

function makeLiveTrain(
  overrides: Partial<StationLiveTrainTrackState>
): StationLiveTrainTrackState {
  return {
    trainsetId: 'ts_1',
    code: 'KA 1',
    name: 'Argo Bromo Anggrek',
    routeName: 'Gambir - Surabaya',
    livery: 'modern',
    locoSpecId: 'CC206',
    secondaryLocoSpecId: null,
    carriageSpecIds: ['K1_EXEC', 'K1_EXEC'],
    status: 'running',
    trackIndex: 1,
    isDepotSiding: false,
    isFreightSiding: false,
    phase: 'stopped',
    positionZ: 0,
    directionSign: 1,
    speedKmh: 0,
    distanceM: 0,
    isStopping: true,
    statusLabel: 'Berhenti di Peron',
    ...overrides,
  };
}

describe('Train Audio Assets, Classification Rules, OTOTETSU Profiles & 3D Spatial Snapshot', () => {
  it('ensures every audio asset in ASSET_PATHS exists on disk under public/audio/', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const [key, relUrl] of Object.entries(ASSET_PATHS)) {
      const fullPath = path.join(publicDir, relUrl.replace(/^\//, ''));
      expect(fs.existsSync(fullPath), `Missing audio asset for key "${key}": ${fullPath}`).toBe(true);
      const stat = fs.statSync(fullPath);
      expect(stat.size, `Audio asset "${key}" is empty`).toBeGreaterThan(5_000);
    }
    // Existing horn must be preserved, and all 5 new/updated assets must point to their proper files
    expect(ASSET_PATHS.semboyan_35_horn).toBe('/audio/semboyan_35_horn.mp3');
    expect(ASSET_PATHS.train_arrival).toBe('/audio/train_arrival.mp3');
    expect(ASSET_PATHS.train_passthrough).toBe('/audio/train_passthrough.mp3');
    expect(ASSET_PATHS.station_ambience).toBe('/audio/station_ambience.mp3');
    expect(ASSET_PATHS.train_idle).toBe('/audio/train_idle.mp3');
    expect(ASSET_PATHS.train_departure).toBe('/audio/train_departure.mp3');
  });

  it('distinguishes diesel locomotives from electric KRL EMU trainsets', () => {
    expect(isDieselLocomotiveTrain('CC201')).toBe(true);
    expect(isDieselLocomotiveTrain('CC203')).toBe(true);
    expect(isDieselLocomotiveTrain('CC205')).toBe(true);
    expect(isDieselLocomotiveTrain('CC206')).toBe(true);
    expect(isDieselLocomotiveTrain('BB304')).toBe(true);

    expect(isDieselLocomotiveTrain('KRL_T8500_TC')).toBe(false);
    expect(isDieselLocomotiveTrain('KRL_205_TC')).toBe(false);
    expect(isDieselLocomotiveTrain('KRL_TM6000_TC')).toBe(false);
    expect(isDieselLocomotiveTrain('KRL_CLI_TC')).toBe(false);
    expect(isDieselLocomotiveTrain('KRL_EA203_TC')).toBe(false);
  });

  it('classifies long-distance (KAJJ) and freight (KA Barang) trains vs KRL Commuter', () => {
    expect(
      isLongDistanceOrFreightTrain(
        { locoSpecId: 'CC206', carriageSpecIds: ['K1_EXEC'] },
        { serviceType: 'intercity' }
      )
    ).toBe(true);
    expect(
      isLongDistanceOrFreightTrain(
        { locoSpecId: 'CC205', carriageSpecIds: ['GD_FLAT', 'GB_BOX'] },
        { serviceType: 'freight' }
      )
    ).toBe(true);
    expect(
      isLongDistanceOrFreightTrain(
        { locoSpecId: 'KRL_205_TC', carriageSpecIds: ['KRL_205_M'] },
        { serviceType: 'commuter' }
      )
    ).toBe(false);
  });

  it('plays stationary locomotive idle only for stopped diesel locomotives at a station', () => {
    expect(
      shouldPlayLocomotiveStationIdle({
        locoSpecId: 'CC206',
        status: 'boarding',
        stablingLocation: 'station_platform',
      })
    ).toBe(true);
    expect(
      shouldPlayLocomotiveStationIdle({
        locoSpecId: 'CC201',
        status: 'waiting_schedule',
        stablingLocation: 'station_platform',
      })
    ).toBe(true);
    expect(
      shouldPlayLocomotiveStationIdle({
        locoSpecId: 'CC206',
        status: 'running',
        stablingLocation: 'on_track',
      })
    ).toBe(false);
    expect(
      shouldPlayLocomotiveStationIdle({
        locoSpecId: 'KRL_TM6000_TC',
        status: 'boarding',
        stablingLocation: 'station_platform',
      })
    ).toBe(false);
    expect(
      shouldPlayLocomotiveStationIdle({
        locoSpecId: 'CC206',
        status: 'maintenance',
        stablingLocation: 'balai_yasa',
      })
    ).toBe(false);
  });

  it('maps each KRL EMU series to its authentic OTOTETSU VVVF/Chopper frequency profile', () => {
    expect(resolveKrlOtotetsuProfile('KRL_T8500_TC')).toBe('chopper');
    expect(resolveKrlOtotetsuProfile('KRL_203_TC')).toBe('chopper');
    expect(resolveKrlOtotetsuProfile('KRL_205_TC')).toBe('chopper');
    expect(resolveKrlOtotetsuProfile('KRL_TM6000_TC')).toBe('vvvf_gto');
    expect(resolveKrlOtotetsuProfile('KRL_TM7000_TC')).toBe('vvvf_gto');
    expect(resolveKrlOtotetsuProfile('KRL_I9000_TC')).toBe('vvvf_igbt');
    expect(resolveKrlOtotetsuProfile('KRL_EA203_TC')).toBe('vvvf_igbt');
    expect(resolveKrlOtotetsuProfile('KRL_CLI_TC')).toBe('vvvf_sic_pmsm');
    expect(resolveKrlOtotetsuProfile('KRL_CLI225_TC')).toBe('vvvf_sic_pmsm');
  });

  it('computes smooth monotonic fade-in/fade-out pass-through curve', () => {
    expect(computePassThroughGain(0)).toBeCloseTo(0, 5);
    expect(computePassThroughGain(0.5)).toBeGreaterThan(0.4);
    expect(computePassThroughGain(0.5)).toBeLessThan(0.8);
    expect(computePassThroughGain(1)).toBeCloseTo(1, 5);
  });

  it('computes 3D station ambience, diesel idle, arrival, LS passthrough, and departure events without duplicate spam', () => {
    const cam = { x: 24, y: 14, z: 32 };
    let prev = new Map<string, StationTrainPhase>();

    // Frame 1: Diesel stopped + KRL stopped + KAJJ approaching + Freight passing
    const frame1 = compute3DStationAudioSnapshot({
      liveTrains: [
        makeLiveTrain({ trainsetId: 'diesel_idle', locoSpecId: 'CC206', phase: 'stopped', positionZ: 0 }),
        makeLiveTrain({ trainsetId: 'krl_stop', locoSpecId: 'KRL_TM6000_TC', phase: 'stopped', positionZ: 10 }),
        makeLiveTrain({ trainsetId: 'kajj_in', locoSpecId: 'CC203', phase: 'approaching', positionZ: -120, speedKmh: 55 }),
        makeLiveTrain({ trainsetId: 'freight_ls', locoSpecId: 'CC205', phase: 'passing', positionZ: -180, speedKmh: 80 }),
        makeLiveTrain({ trainsetId: 'krl_ls', locoSpecId: 'KRL_205_TC', phase: 'passing', positionZ: -140, speedKmh: 70 }),
      ],
      cameraPos: cam,
      sceneMode: 'station',
      prevPhases: prev,
    });
    prev = frame1.nextPhases;

    expect(frame1.frame.stationProximity).toBeGreaterThan(0.5);
    expect(frame1.frame.idleProximity).toBeGreaterThan(0.5);
    expect(frame1.events.map((e) => `${e.kind}:${e.trainsetId}`)).toEqual([
      'arrival:kajj_in',
      'passthrough:freight_ls',
    ]);

    // Frame 2: Same phases -> ZERO duplicate arrival/passthrough events; diesel_idle & krl_stop depart!
    const frame2 = compute3DStationAudioSnapshot({
      liveTrains: [
        makeLiveTrain({ trainsetId: 'diesel_idle', locoSpecId: 'CC206', phase: 'departing', positionZ: 12, speedKmh: 22 }),
        makeLiveTrain({ trainsetId: 'krl_stop', locoSpecId: 'KRL_TM6000_TC', phase: 'departing', positionZ: 15, speedKmh: 28 }),
        makeLiveTrain({ trainsetId: 'kajj_in', locoSpecId: 'CC203', phase: 'approaching', positionZ: -60, speedKmh: 30 }),
        makeLiveTrain({ trainsetId: 'freight_ls', locoSpecId: 'CC205', phase: 'passing', positionZ: -40, speedKmh: 80 }),
      ],
      cameraPos: cam,
      sceneMode: 'station',
      prevPhases: prev,
    });

    expect(frame2.frame.idleProximity).toBe(0);
    expect(frame2.events).toHaveLength(2);
    expect(frame2.events[0]).toMatchObject({
      kind: 'departure',
      trainsetId: 'diesel_idle',
      isLocomotive: true,
      locoSpecId: 'CC206',
    });
    expect(frame2.events[1]).toMatchObject({
      kind: 'departure',
      trainsetId: 'krl_stop',
      isLocomotive: false,
      locoSpecId: 'KRL_TM6000_TC',
    });
  });
});
