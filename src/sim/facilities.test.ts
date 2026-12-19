import { describe, expect, it } from 'vitest';
import {
  getRecommendedFares,
  getStationCityPopulationProfile,
} from './economy';
import {
  BALAI_YASA_CATALOG,
  DDT_SEGMENT_IDS,
  DDT_SMALL_STATION_IDS,
  DEPOT_TO_STATION_LEAD_SEC,
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  ensureBalaiYasaMap,
  getBalaiYasaGeoPosition,
  getBalaiYasaSlots,
  getBlockDirectionKey,
  getDdtSmallStationPreferredOrder,
  getDepotGeoPosition,
  getJakartaKotaCorridorPreferredOrder,
  getStationMaxPlatformCount,
  getStationPlatformCount,
  getStationPlatformUpgradeCost,
  getUnlockedBalaiYasaList,
  isDoubleDoubleTrackSegment,
  isDoubleTrackStation,
  isPlatformTrackDiverging,
  migrateDaop1InfrastructureAndDepots,
  resolveEffectiveDepotStation,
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
  it('sets default & max platform counts by station class, enforces fixed Daop 1 hubs, and allows upgrading expandable stations', () => {
    let g = makeGame('west');
    const gmr = g.stations['GMR']; // fixed 4 tracks, NO depot!
    const pse = g.stations['PSE']; // fixed 6 tracks, NO depot!
    const jng = g.stations['JNG']; // fixed 6 tracks, HAS depot!
    const jakk = g.stations['JAKK']; // fixed 12 tracks, HAS depot!
    const bd = g.stations['BD']; // standard besar (6 -> 12)
    const kac = g.stations['KAC']; // menengah
    const cmi = g.stations['CMI']; // kecil

    expect(gmr.stationClass).toBe('besar');
    expect(getStationPlatformCount(gmr)).toBe(4);
    expect(getStationMaxPlatformCount(gmr)).toBe(4);
    expect(gmr.hasDepot).toBe(false);
    expect(getStationPlatformUpgradeCost(gmr)).toBeNull();

    expect(getStationPlatformCount(pse)).toBe(6);
    expect(getStationMaxPlatformCount(pse)).toBe(6);
    expect(pse.hasDepot).toBe(false);

    expect(getStationPlatformCount(jng)).toBe(6);
    expect(getStationMaxPlatformCount(jng)).toBe(6);
    expect(jng.hasDepot).toBe(true);

    expect(getStationPlatformCount(jakk)).toBe(12);
    expect(getStationMaxPlatformCount(jakk)).toBe(12);
    expect(jakk.hasDepot).toBe(true);

    expect(bd.stationClass).toBe('besar');
    expect(getStationPlatformCount(bd)).toBe(6);
    expect(getStationMaxPlatformCount(bd)).toBe(12);

    expect(kac.stationClass).toBe('menengah');
    expect(getStationPlatformCount(kac)).toBe(3);
    expect(getStationMaxPlatformCount(kac)).toBe(6);

    expect(cmi.stationClass).toBe('kecil');
    expect(getStationPlatformCount(cmi)).toBe(2);
    expect(getStationMaxPlatformCount(cmi)).toBe(3);

    // Upgrade BD platform count from 6 -> 7
    const cost = getStationPlatformUpgradeCost(bd)!;
    expect(cost).toBeGreaterThan(0);
    const cashBefore = g.cash;
    g = upgradeStationPlatformsAction(g, 'BD');
    expect(getStationPlatformCount(g.stations['BD'])).toBe(7);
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

    // Advance t1 within 30-min lead window -> physically departs Depo Jatinegara (`activeShuntRun`) toward GMR!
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
    expect(g.trainsets[t1].activeShuntRun?.kind).toBe('depot_to_station');
    expect(g.trainsets[t1].activeShuntRun?.toStationId).toBe('GMR');
    expect(g.trainsets[t1].stablingLocation).toBe('on_track');

    // Advance 15 minutes so the physical shunt run finishes and docks at GMR free side platform (Jalur 4, not Jalur 1!)
    g = tickSimulation(g, 900, 30_000, false).state;
    expect(g.trainsets[t1].activeShuntRun).toBeNull();
    expect(g.trainsets[t1].stablingLocation).toBe('station_platform');
    const shuntedTrack = g.trainsets[t1].assignedPlatformTrack!;
    expect(shuntedTrack).not.toBe(1);
    expect(
      isPlatformTrackDiverging(
        shuntedTrack,
        isDoubleTrackStation(g, 'GMR'),
        getStationPlatformCount(g.stations['GMR']),
        'GMR'
      )
    ).toBe(true);

    // Pindah Jalur: cannot switch t1 onto Jalur 1 (occupied by t2), CAN switch onto Jalur 4!
    const blockedSwitch = switchTrainPlatformTrackAction(g, t1, 1);
    expect(blockedSwitch.trainsets[t1].assignedPlatformTrack).toBe(shuntedTrack);

    g = switchTrainPlatformTrackAction(g, t1, 4);
    expect(g.trainsets[t1].assignedPlatformTrack).toBe(4);

    // End-of-day rest (> 30 min until next departure) physically shunts t1 back along rails to Depo JNG!
    g = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [t1]: {
          ...g.trainsets[t1],
          timerSimSec: 7200,
          claimedDepartureSimSec: g.simTimeSec + 7200,
        },
      },
    };
    g = tickSimulation(g, 60, 40_000, false).state;
    expect(g.trainsets[t1].activeShuntRun?.kind).toBe('station_to_depot');
    expect(g.trainsets[t1].activeShuntRun?.toStationId).toBe('JNG');
    g = tickSimulation(g, 1200, 50_000, false).state;
    expect(g.trainsets[t1].activeShuntRun).toBeNull();
    expect(g.trainsets[t1].stablingLocation).toBe('depot');
    expect(g.trainsets[t1].stablingDepotStationId).toBe('JNG');
    expect(g.trainsets[t1].assignedPlatformTrack).toBeNull();

    // Manual shunt between Depo and Platform also works cleanly on demand
    g = shuntTrainBetweenDepotAndPlatformAction(g, t1, 'station_platform');
    expect(g.trainsets[t1].stablingLocation).toBe('station_platform');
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

  it('migrates legacy GMR/PSE depots to JAKK/JNG, enforces DDT 4-track independent KRL/KAJJ blocks, JAKK 12-track corridors, city population demand & KRL-only small stations', () => {
    let g = createNewGame(
      {
        name: 'PT Daop 1 Nusantara',
        code: 'D1',
        primaryColor: '#184a8c',
        accentColor: '#f37021',
        tempoMode: 'realistic',
        startingHub: 'west',
        gameMode: 'sandbox',
        createdAtRealMs: 0,
      },
      1000,
      909
    );

    // 1. Legacy save migration: trains stuck in GMR / PSE depots move cleanly to JAKK / JNG!
    g = buyTrainsetAction(g, {
      name: 'KA Legacy GMR',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    g = buyTrainsetAction(g, {
      name: 'KA Legacy PSE',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    });
    const [tidGmr, tidPse] = Object.keys(g.trainsets);
    g.trainsets[tidGmr].stablingLocation = 'depot';
    g.trainsets[tidGmr].stablingDepotStationId = 'GMR';
    g.trainsets[tidPse].stablingLocation = 'depot';
    g.trainsets[tidPse].stablingDepotStationId = 'PSE';
    migrateDaop1InfrastructureAndDepots(g);
    expect(['JAKK', 'JNG']).toContain(g.trainsets[tidGmr].stablingDepotStationId);
    expect(g.trainsets[tidPse].stablingDepotStationId).toBe('JNG');
    expect(resolveEffectiveDepotStation(g.stations, 'PSE')?.id).toBe('JNG');

    // 2. DDT Jatinegara–Bekasi: 6 segments marked isDoubleDoubleTrack, independent KAJJ vs KRL block keys,
    //    and 5 intermediate 6-track small stations (KLD, BUA, KLDB, CUK, KRJ) with 4 platformed + 2 straight platformless KAJJ tracks!
    for (const segId of DDT_SEGMENT_IDS) {
      const seg = g.segments[segId];
      expect(seg, `missing DDT segment ${segId}`).toBeDefined();
      expect(isDoubleDoubleTrackSegment(seg)).toBe(true);
      expect(getBlockDirectionKey(seg, seg.fromId, false)).toBe('AB_KAJJ');
      expect(getBlockDirectionKey(seg, seg.fromId, true)).toBe('AB_KRL');
    }
    for (const stId of DDT_SMALL_STATION_IDS) {
      const st = g.stations[stId];
      expect(st).toBeDefined();
      expect(st.krlOnly).toBe(true);
      expect(getStationPlatformCount(st)).toBe(6);
      // KAJJ pass-through stays dead-straight on platformless II/III (no wesel!), while KRL uses South V/VI!
      const kajjPassEast = getDdtSmallStationPreferredOrder(1, false, false, false);
      expect(kajjPassEast.preferredOrder[0]).toBe(3);
      expect(isPlatformTrackDiverging(3, true, 6, stId)).toBe(false);
      const krlEast = getDdtSmallStationPreferredOrder(1, true, true, false);
      expect(krlEast.preferredOrder[0]).toBe(6);
      expect(isPlatformTrackDiverging(6, true, 6, stId)).toBe(false);
    }

    // 3. Jakarta Kota (JAKK) 12-track corridor-specific straight mainlines: 4-5 PSE, 8-9 KPB, 11-12 MRI!
    expect(getJakartaKotaCorridorPreferredOrder('SEG_JAKK_KPB', ['JAKK', 'KPB', 'PSE'], true).slice(0, 2)).toEqual([4, 5]);
    expect(getJakartaKotaCorridorPreferredOrder('SEG_JAKK_KPB', ['JAKK', 'KPB'], true).slice(0, 2)).toEqual([8, 9]);
    expect(getJakartaKotaCorridorPreferredOrder('SEG_JAKK_JAY', ['JAKK', 'JAY', 'MRI'], true).slice(0, 2)).toEqual([11, 12]);
    expect(isPlatformTrackDiverging(4, true, 12, 'JAKK')).toBe(false);
    expect(isPlatformTrackDiverging(8, true, 12, 'JAKK')).toBe(false);
    expect(isPlatformTrackDiverging(11, true, 12, 'JAKK')).toBe(false);
    expect(isPlatformTrackDiverging(1, true, 12, 'JAKK')).toBe(true);

    // 4. City population-based demand scaling (especially KRL: Jabodetabek > Surabaya > smaller cities!)
    const jktPop = getStationCityPopulationProfile(g.stations.MRI);
    const sbyPop = getStationCityPopulationProfile(g.stations.SGU);
    const ktaPop = getStationCityPopulationProfile(g.stations.KTA);
    expect(jktPop.krlDemandMult).toBeGreaterThan(sbyPop.krlDemandMult);
    expect(sbyPop.krlDemandMult).toBeGreaterThan(ktaPop.krlDemandMult);

    // 5. Real-life Jabodetabek KRL-only small stations skipped by KA Jarak Jauh & served by KRL Commuter!
    g = createRouteAction(g, {
      name: 'KA Jarak Jauh JNG–CKR',
      fromId: 'JNG',
      toId: 'CKR',
      fares: getRecommendedFares(44),
      serviceType: 'passenger',
    });
    g = createRouteAction(g, {
      name: 'KRL Cikarang Line',
      fromId: 'JNG',
      toId: 'CKR',
      fares: getRecommendedFares(44),
      serviceType: 'commuter',
    });
    const kajjRoute = Object.values(g.routes).find((r) => r.name === 'KA Jarak Jauh JNG–CKR')!;
    const krlRoute = Object.values(g.routes).find((r) => r.name === 'KRL Cikarang Line')!;
    for (const krlSmall of ['KLD', 'BUA', 'KLDB', 'CUK', 'KRJ', 'BKST', 'TB', 'CIT', 'MTM']) {
      expect(kajjRoute.stopStationIds).not.toContain(krlSmall);
      expect(krlRoute.stopStationIds).toContain(krlSmall);
    }
  });
});
