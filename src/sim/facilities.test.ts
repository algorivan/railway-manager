import { describe, expect, it } from 'vitest';
import { getRecommendedFares } from './economy';
import {
  BALAI_YASA_CATALOG,
  DEPOT_TO_STATION_LEAD_SEC,
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  ensureBalaiYasaMap,
  getBalaiYasaGeoPosition,
  getBalaiYasaSlots,
  getDepotGeoPosition,
  getStationMaxPlatformCount,
  getStationPlatformCount,
  getStationPlatformUpgradeCost,
  getUnlockedBalaiYasaList,
  isDoubleTrackStation,
  isPlatformTrackDiverging,
  shuntTrainBetweenDepotAndPlatformAction,
  switchTrainPlatformTrackAction,
  tickSimulation,
  unlockBalaiYasaAction,
  upgradeStationPlatformsAction,
} from './engine';

function makeGame(startingHub: 'west' | 'east' = 'west') {
  let g = createNewGame(
    {
      name: 'PT Sepur Nusantara',
      code: 'SN',
      primaryColor: '#184a8c',
      accentColor: '#f37021',
      tempoMode: 'realistic',
      startingHub,
      createdAtRealMs: 0,
    },
    1000,
    404
  );
  g = { ...g, cash: 100_000_000_000, tutorialStep: 'done' };
  g = buyFuelAction(g, 30_000);
  return g;
}

describe('Station Platforms, Track Switching, Depo 1-Hour Staging & 6 Balai Yasa Facilities', () => {
  it('sets default & max platform counts by station class and allows upgrading platforms', () => {
    let g = makeGame('west');
    const gmr = g.stations['GMR']; // besar
    const kac = g.stations['KAC']; // menengah
    const cmi = g.stations['CMI']; // kecil

    expect(gmr.stationClass).toBe('besar');
    expect(getStationPlatformCount(gmr)).toBe(6);
    expect(getStationMaxPlatformCount(gmr)).toBe(12);
    expect(gmr.hasDepot).toBe(false);

    expect(kac.stationClass).toBe('menengah');
    expect(getStationPlatformCount(kac)).toBe(3);
    expect(getStationMaxPlatformCount(kac)).toBe(6);

    expect(cmi.stationClass).toBe('kecil');
    expect(getStationPlatformCount(cmi)).toBe(2);
    expect(getStationMaxPlatformCount(cmi)).toBe(3);

    // Upgrade GMR platform count from 6 -> 7
    const cost = getStationPlatformUpgradeCost(gmr)!;
    expect(cost).toBeGreaterThan(0);
    const cashBefore = g.cash;
    g = upgradeStationPlatformsAction(g, 'GMR');
    expect(getStationPlatformCount(g.stations['GMR'])).toBe(7);
    expect(g.cash).toBe(cashBefore - cost);
  });

  it('stables idle trains in Depo on besar & menengah stations and auto-shunts to a free platform within 1 hour of departure', () => {
    let g = makeGame('west');
    g = buyTrainsetAction(g, {
      name: 'KA Argo Pagi',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    g = buyTrainsetAction(g, {
      name: 'KA Argo Siang',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'Jakarta–Bandung',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    const [t1, t2] = Object.keys(g.trainsets);
    const rid = Object.keys(g.routes)[0];
    g = assignTrainsetToRouteAction(g, t1, rid);
    g = assignTrainsetToRouteAction(g, t2, rid);

    // Put t1 waiting 2 hours (7200s > 3600s) before departure at GMR (besar) -> must stay in Depo!
    g = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [t1]: {
          ...g.trainsets[t1],
          status: 'waiting_schedule',
          lastStationId: 'GMR',
          timerSimSec: 7200,
          claimedDepartureSimSec: g.simTimeSec + 7200,
          stablingLocation: 'depot',
          assignedPlatformTrack: null,
        },
        // Put t2 waiting 30 min (1800s <= 3600s) at GMR -> staged at platform Jalur 1!
        [t2]: {
          ...g.trainsets[t2],
          status: 'waiting_schedule',
          lastStationId: 'GMR',
          timerSimSec: 1800,
          claimedDepartureSimSec: g.simTimeSec + 1800,
          stablingLocation: 'station_platform',
          assignedPlatformTrack: 1,
        },
      },
    };

    // Tick 10 minutes (t1 still 1h50m away -> stays in Depo)
    g = tickSimulation(g, 600, 10_000, false).state;
    expect(g.trainsets[t1].stablingLocation).toBe('depot');
    expect(g.trainsets[t1].assignedPlatformTrack).toBeNull();
    expect(g.trainsets[t2].stablingLocation).toBe('station_platform');
    expect(g.trainsets[t2].assignedPlatformTrack).toBe(1);

    // Advance t1 within lead window -> auto-shunted from Depo to a free side platform (peron samping, not occupied Jalur 1 & leaving straight mainlines clear!)
    g = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [t1]: {
          ...g.trainsets[t1],
          timerSimSec: DEPOT_TO_STATION_LEAD_SEC - 300,
          claimedDepartureSimSec: g.simTimeSec + DEPOT_TO_STATION_LEAD_SEC - 300,
        },
      },
    };
    g = tickSimulation(g, 60, 20_000, false).state;
    expect(g.trainsets[t1].stablingLocation).toBe('station_platform');
    const shuntedTrack = g.trainsets[t1].assignedPlatformTrack!;
    expect(shuntedTrack).not.toBe(1);
    expect(
      isPlatformTrackDiverging(
        shuntedTrack,
        isDoubleTrackStation(g, 'GMR'),
        getStationPlatformCount(g.stations['GMR'])
      )
    ).toBe(true);

    // Pindah Jalur: cannot switch t1 onto Jalur 1 (occupied by t2), CAN switch onto Jalur 4!
    const blockedSwitch = switchTrainPlatformTrackAction(g, t1, 1);
    expect(blockedSwitch.trainsets[t1].assignedPlatformTrack).toBe(shuntedTrack);

    g = switchTrainPlatformTrackAction(g, t1, 4);
    expect(g.trainsets[t1].assignedPlatformTrack).toBe(4);

    // Manual shunt back to Depo works on besar/menengah stations
    g = shuntTrainBetweenDepotAndPlatformAction(g, t1, 'depot');
    expect(g.trainsets[t1].stablingLocation).toBe('depot');
    expect(g.trainsets[t1].assignedPlatformTrack).toBeNull();
  });

  it('places all 6 Balai Yasa facilities (1 unlocked at start, 5 locked), unlocks them, and requires unlocked BY for trainset assembly', () => {
    let westGame = makeGame('west');
    const byMap = ensureBalaiYasaMap(westGame);
    expect(Object.keys(byMap)).toHaveLength(6);
    expect(BALAI_YASA_CATALOG.map((b) => b.stationId).sort()).toEqual([
      'CNP',
      'KAC',
      'MRI',
      'SGU',
      'TG',
      'YK',
    ]);

    // West start: ONLY BY Manggarai (BY_MRI) is unlocked initially!
    const unlockedWest = getUnlockedBalaiYasaList(westGame);
    expect(unlockedWest.map((b) => b.id)).toEqual(['BY_MRI']);

    // East start: ONLY BY Surabaya Gubeng (BY_SGU) is unlocked initially!
    const eastGame = makeGame('east');
    expect(getUnlockedBalaiYasaList(eastGame).map((b) => b.id)).toEqual(['BY_SGU']);

    // Attempting to assemble a trainset at a LOCKED Balai Yasa (BY_KAC) is rejected!
    const beforeCount = Object.keys(westGame.trainsets).length;
    const rejectedBuild = buyTrainsetAction(westGame, {
      name: 'KA Gagal Rakit',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
      balaiYasaId: 'BY_KAC',
    });
    expect(Object.keys(rejectedBuild.trainsets)).toHaveLength(beforeCount);

    // KAC is unlocked in West starter corridor -> player can unlock BY Kiaracondong!
    const slotsBefore = getBalaiYasaSlots(westGame);
    westGame = unlockBalaiYasaAction(westGame, 'BY_KAC');
    expect(ensureBalaiYasaMap(westGame)['BY_KAC'].unlocked).toBe(true);
    expect(getBalaiYasaSlots(westGame)).toBe(slotsBefore + 1);

    // Now assembling at BY_KAC succeeds and tags the trainset with BY_KAC!
    westGame = buyTrainsetAction(westGame, {
      name: 'KA Rakitan Kiaracondong',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
      balaiYasaId: 'BY_KAC',
    });
    const built = Object.values(westGame.trainsets)[0];
    expect(built.assembledAtBalaiYasaId).toBe('BY_KAC');
    expect(built.homeDepotId).toBe('KAC');
    expect(built.stablingLocation).toBe('depot');

    // Locked station BY (e.g. BY_YK before YK corridor unlocked) cannot be unlocked yet
    const blockedUnlock = unlockBalaiYasaAction(westGame, 'BY_YK');
    expect(ensureBalaiYasaMap(blockedUnlock)['BY_YK'].unlocked).toBe(false);
  });

  it('assigns distinct geographic branch locations for all 6 Balai Yasa and station Depo yards', () => {
    const g = makeGame('west');
    const byMap = ensureBalaiYasaMap(g);

    for (const by of Object.values(byMap)) {
      const host = g.stations[by.stationId];
      expect(host).toBeDefined();
      const byPos = getBalaiYasaGeoPosition(by, g.stations);
      expect(byPos).not.toBeNull();
      // Must be geographically distinct from the host station dot
      const dLat = Math.abs(byPos!.lat - host.lat);
      const dLng = Math.abs(byPos!.lng - host.lng);
      expect(dLat + dLng).toBeGreaterThan(0.01);

      // And must not overlap with the host station's Depo spur coordinate
      const depPos = getDepotGeoPosition(host);
      const sepLat = Math.abs(byPos!.lat - depPos.lat);
      const sepLng = Math.abs(byPos!.lng - depPos.lng);
      expect(sepLat + sepLng).toBeGreaterThan(0.01);
    }

    for (const st of Object.values(g.stations)) {
      if (st.stationClass === 'besar') {
        const depPos = getDepotGeoPosition(st);
        expect(Math.abs(depPos.lat - st.lat) + Math.abs(depPos.lng - st.lng)).toBeGreaterThan(0.01);
      }
    }
  });
});
