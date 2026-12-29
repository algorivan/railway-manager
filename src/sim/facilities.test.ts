import { describe, expect, it } from 'vitest';
import {
  computeConsistMetrics,
  estimateCorridorClassDemandPerTrip,
  getRecommendedFares,
  getStationCityPopulationProfile,
} from './economy';
import { hasDepotAccess } from './facilities';
import { resolveMapSegmentIds } from './mapOverrides';
import {
  BALAI_YASA_CATALOG,
  BKS_CKR_SMALL_STATION_IDS,
  DDT_SEGMENT_IDS,
  DDT_SMALL_STATION_IDS,
  DEPOT_TO_STATION_LEAD_SEC,
  KRL_DEPOT_STATION_IDS,
  MAX_NEARBY_STAGING_DISTANCE_KM,
  NO_DEPOT_STATION_IDS,
  SHORT_LAYOVER_NO_SHUNT_SEC,
  stationHasMapDepot,
  stationSupportsDepotStabling,
  adaptRouteForIdleTrainAction,
  addRouteToTrainsetRosterAction,
  allocateSmartStationPlatformTrack,
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  computeTrainLiveTelemetry,
  createNewGame,
  createRouteAction,
  ensureBalaiYasaMap,
  evaluateCandidateRouteEfficiency,
  evaluateCorridorSupplyDemand,
  evaluateRouteGapeka,
  findNearbyStagingStationPlatform,
  getBalaiYasaGeoPosition,
  getBalaiYasaSlots,
  getBekasiCikarangSmallStationPreferredOrder,
  getBekasiStationPreferredOrder,
  getBlockDirectionKey,
  getCikarangStationPreferredOrder,
  getDdtSmallStationPreferredOrder,
  getDepotGeoPosition,
  getJakartaKotaCorridorPreferredOrder,
  getRouteSlotCoverageSummary,
  getStationMaxPlatformCount,
  getStationPlatformCount,
  getStationPlatformOccupancy,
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
  updateRoutePathAction,
  updateRouteScheduleAction,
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
    const jng = g.stations['JNG']; // fixed 6 tracks, depot on its own node (DP_DJNG)
    const jakk = g.stations['JAKK']; // fixed 12 tracks, depot on its own node (DP_DJAKK)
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
    expect(jng.hasDepot).toBe(false);
    expect(g.stations.DP_DJNG.hasDepot).toBe(true);
    expect(hasDepotAccess(g, 'JNG')).toBe(true);

    expect(getStationPlatformCount(jakk)).toBe(12);
    expect(getStationMaxPlatformCount(jakk)).toBe(12);
    expect(jakk.hasDepot).toBe(false);
    expect(g.stations.DP_DJAKK.hasDepot).toBe(true);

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

    // Short layover (<= 2h = 7200s): train MUST stay on station platform and MUST NOT shunt to Depo!
    g = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [t1]: {
          ...g.trainsets[t1],
          timerSimSec: 5400, // 1h30m <= 2h
          claimedDepartureSimSec: g.simTimeSec + 5400,
        },
      },
    };
    g = tickSimulation(g, 60, 35_000, false).state;
    expect(g.trainsets[t1].activeShuntRun).toBeNull();
    expect(g.trainsets[t1].stablingLocation).toBe('station_platform');
    expect(g.trainsets[t1].assignedPlatformTrack).toBe(4);

    // End-of-day rest (> 2h until next departure) physically shunts t1 back along rails to Depo JNG!
    g = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [t1]: {
          ...g.trainsets[t1],
          timerSimSec: SHORT_LAYOVER_NO_SHUNT_SEC + 3600, // 3h > 2h
          claimedDepartureSimSec: g.simTimeSec + SHORT_LAYOVER_NO_SHUNT_SEC + 3600,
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
    //    and 5 intermediate 4-track small stations (KLD, BUA, KLDB, CUK, KRJ): I-II North KAJJ no-platform + III-IV South KRL center island platform!
    for (const segId of resolveMapSegmentIds(g.segments, DDT_SEGMENT_IDS)) {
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
      expect(getStationPlatformCount(st)).toBe(4);
      // KAJJ stays strictly on North I/II (no platform); KRL stays strictly on South III/IV (center island platform)!
      const kajjPassEast = getDdtSmallStationPreferredOrder(1, false, false, false);
      expect(kajjPassEast.preferredOrder[0]).toBe(2);
      expect(kajjPassEast.forbiddenTracks.has(3)).toBe(true);
      expect(kajjPassEast.forbiddenTracks.has(4)).toBe(true);
      expect(isPlatformTrackDiverging(2, true, 4, stId)).toBe(false);
      const krlEast = getDdtSmallStationPreferredOrder(1, true, true, false);
      expect(krlEast.preferredOrder[0]).toBe(4);
      expect(krlEast.forbiddenTracks.has(1)).toBe(true);
      expect(krlEast.forbiddenTracks.has(2)).toBe(true);
      expect(isPlatformTrackDiverging(4, true, 4, stId)).toBe(false);
    }

    // 2b. Bekasi – Cikarang Double Track (NOT DDT): 4-track small stations (`BKST, TB, CIT, MTM`), KRL diverts to side loop I/IV when overtaken!
    for (const segId of resolveMapSegmentIds(g.segments, [
      'SEG_BKS_BKST',
      'SEG_BKST_TB',
      'SEG_TB_CIT',
      'SEG_CIT_MTM',
      'SEG_MTM_CKR',
    ])) {
      const seg = g.segments[segId];
      expect(seg).toBeDefined();
      expect(seg.isDoubleTrack).toBe(true);
      expect(isDoubleDoubleTrackSegment(seg)).toBe(false);
    }
    for (const stId of BKS_CKR_SMALL_STATION_IDS) {
      const st = g.stations[stId];
      expect(getStationPlatformCount(st)).toBe(4);
      const krlNormalEast = getBekasiCikarangSmallStationPreferredOrder(1, true, false);
      expect(krlNormalEast.preferredOrder[0]).toBe(3); // straight eastbound
      const krlYieldEast = getBekasiCikarangSmallStationPreferredOrder(1, true, true);
      expect(krlYieldEast.preferredOrder[0]).toBe(4); // side loop IV when overtaken by KAJJ!
      expect(isPlatformTrackDiverging(4, true, 4, stId)).toBe(true);
      expect(isPlatformTrackDiverging(3, true, 4, stId)).toBe(false);
    }

    // 2c. Bekasi (BKS, 8J): I-IV North KAJJ (II-III LS straight), V-VI KRL Jatinegara, VII-VIII KRL Cikarang!
    expect(getStationPlatformCount(g.stations.BKS)).toBe(8);
    expect(getBekasiStationPreferredOrder(1, false, false, false).preferredOrder[0]).toBe(3);
    expect(getBekasiStationPreferredOrder(-1, false, false, false).preferredOrder[0]).toBe(2);
    const bksKrlJng = getBekasiStationPreferredOrder(-1, true, true, false, 'KRJ');
    expect(bksKrlJng.preferredOrder).toEqual([5, 6]);
    expect(bksKrlJng.forbiddenTracks.has(7)).toBe(true);
    expect(bksKrlJng.forbiddenTracks.has(1)).toBe(true);
    const bksKrlCkr = getBekasiStationPreferredOrder(1, true, true, false, 'BKST');
    expect(bksKrlCkr.preferredOrder).toEqual([7, 8]);
    expect(bksKrlCkr.forbiddenTracks.has(5)).toBe(true);

    // 2d. Cikarang (CKR, 8J) & Bogor (BOO, 8J), Gambir (GMR, 4J), Pasar Senen (PSE, 6J): NO hardcoded depots!
    expect(getStationPlatformCount(g.stations.CKR)).toBe(8);
    expect(g.stations.CKR.hasDepot).toBe(false);
    expect(g.stations.BOO.hasDepot).toBe(false);
    expect(g.stations.GMR.hasDepot).toBe(false);
    expect(g.stations.PSE.hasDepot).toBe(false);
    for (const noDepId of ['GMR', 'PSE', 'CKR', 'BOO'] as const) {
      expect(NO_DEPOT_STATION_IDS.has(noDepId)).toBe(true);
      expect(stationHasMapDepot(g.stations[noDepId])).toBe(false);
      expect(stationSupportsDepotStabling(g.stations[noDepId], false)).toBe(false);
      expect(stationSupportsDepotStabling(g.stations[noDepId], true)).toBe(false);
    }
    expect(getCikarangStationPreferredOrder(1, false, false, false).preferredOrder[0]).toBe(3);
    expect(getCikarangStationPreferredOrder(1, true, true, false).preferredOrder[0]).toBe(7);

    // 2e. Exclusive 3 KRL Depots ONLY (DP, MRI, BKD): assembly & stabling forbidden at KA Jarak Jauh depots & BOO!
    expect(Array.from(KRL_DEPOT_STATION_IDS).sort()).toEqual(['BKD', 'DP', 'MRI']);
    const beforeKrlCount = Object.keys(g.trainsets).length;
    // Rejected at KA Jarak Jauh depot JNG / JAKK and no-depot BOO!
    const rejectedKrl = buyTrainsetAction(g, {
      name: 'KRL Ilegal JNG',
      locoSpecId: 'KRL_205_TC',
      carriageSpecIds: ['KRL_205_M', 'KRL_205_M', 'KRL_205_M'],
      krlDepotStationId: 'JNG',
    });
    expect(Object.keys(rejectedKrl.trainsets).length).toBe(beforeKrlCount);
    const rejectedBooKrl = buyTrainsetAction(g, {
      name: 'KRL Ilegal BOO',
      locoSpecId: 'KRL_205_TC',
      carriageSpecIds: ['KRL_205_M', 'KRL_205_M', 'KRL_205_M'],
      krlDepotStationId: 'BOO',
    });
    expect(Object.keys(rejectedBooKrl.trainsets).length).toBe(beforeKrlCount);
    // Accepted at official Depo KRL Bukit Duri (`BKD`)!
    g = buyTrainsetAction(g, {
      name: 'KRL Resmi BKD',
      locoSpecId: 'KRL_205_TC',
      carriageSpecIds: ['KRL_205_M', 'KRL_205_M', 'KRL_205_M'],
      krlDepotStationId: 'BKD',
    });
    expect(Object.keys(g.trainsets).length).toBe(beforeKrlCount + 1);
    const krlBuilt = Object.values(g.trainsets).find((t) => t.name === 'KRL Resmi BKD')!;
    expect(krlBuilt.homeDepotId).toBe('BKD');
    expect(resolveEffectiveDepotStation(g.stations, 'CKR', true)?.id).toBeTruthy();
    expect(KRL_DEPOT_STATION_IDS.has(resolveEffectiveDepotStation(g.stations, 'CKR', true)!.id)).toBe(true);
    // Shunting (`Langsir`) displays live non-zero speed telemetry!
    const shuntingTrain = {
      ...krlBuilt,
      status: 'waiting_schedule' as const,
      currentSpeedKmh: 38,
      targetSpeedKmh: 45,
      motionPhase: 'accelerating' as const,
      activeShuntRun: {
        kind: 'depot_to_station' as const,
        fromStationId: 'BKD',
        toStationId: 'MRI',
        pathStationIds: ['BKD', 'MRI'],
        pathSegmentIds: ['SEG_MRI_BKD'],
        currentPathIndex: 0,
        segmentProgress: 0.4,
        speedKmh: 45,
        startedSimSec: g.simTimeSec,
      },
    };
    const shuntTel = computeTrainLiveTelemetry(g, shuntingTrain)!;
    expect(shuntTel.effectiveSpeedKmh).toBe(38);
    expect(shuntTel.trackConditionLabel).toContain('Langsir');

    // 2f. Dedicated KRL Feasibility (distinct from KA Jarak Jauh: headway + staggered work-departure hours!)
    const krlPath = {
      stationIds: ['CKR', 'MTM', 'CIT', 'TB', 'BKST', 'BKS', 'KRJ', 'CUK', 'KLDB', 'BUA', 'KLD', 'JNG', 'MTR', 'MRI'],
      segmentIds: ['SEG_MTM_CKR', 'SEG_CIT_MTM', 'SEG_TB_CIT', 'SEG_BKST_TB', 'SEG_BKS_BKST', 'SEG_KRJ_BKS', 'SEG_CUK_KRJ', 'SEG_KLDB_CUK', 'SEG_BUA_KLDB', 'SEG_KLD_BUA', 'SEG_JNG_KLD', 'SEG_MTR_JNG', 'SEG_MRI_MTR'],
      distanceKm: 36,
    };
    const krlEval = evaluateCandidateRouteEfficiency(g, krlPath, 'commuter');
    const kajjEval = evaluateCandidateRouteEfficiency(g, krlPath, 'passenger');
    expect(krlEval.krlFeasibility).toBeDefined();
    expect(kajjEval.krlFeasibility).toBeUndefined();
    expect(krlEval.krlFeasibility!.originWorkWindow.zone).toBe('outer_satellite');
    expect(krlEval.krlFeasibility!.destWorkWindow.zone).toBe('cbd');
    expect(krlEval.krlFeasibility!.recommendedFirstDepartureMin).toBeLessThanOrEqual(270);
    expect(krlEval.krlFeasibility!.targetPeakHeadwayMin).toBeLessThanOrEqual(12);
    // KRL daily demand varies day-to-day (Senin workday > Minggu weekend!)
    const monState = { ...g, simTimeSec: 7 * 3600 }; // Day 0 = Senin
    const sunState = { ...g, simTimeSec: 6 * 86400 + 7 * 3600 }; // Day 6 = Minggu
    const sdMon = evaluateCorridorSupplyDemand(monState, krlPath.stationIds, krlPath.stationIds, 'commuter');
    const sdSun = evaluateCorridorSupplyDemand(sunState, krlPath.stationIds, krlPath.stationIds, 'commuter');
    expect(sdMon.dailyDemandPax).toBeGreaterThan(sdSun.dailyDemandPax);
    expect(sdMon.dailyVariationFactor).not.toBe(sdSun.dailyVariationFactor);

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

  it('counts idle-rostered KRL trainsets toward secondary route requirements & slot coverage immediately', () => {
    let g = makeGame('west');
    g = {
      ...g,
      research: g.research
        ? { ...g.research, unlockedNodeIds: [...g.research.unlockedNodeIds, 'rd_exp_commuter'] }
        : undefined,
      stations: Object.fromEntries(
        Object.entries(g.stations).map(([id, st]) => [id, { ...st, unlocked: true }])
      ),
      segments: Object.fromEntries(
        Object.entries(g.segments).map(([id, seg]) => [
          id,
          { ...seg, unlocked: true, isElectrified: true },
        ])
      ),
    };

    // Route 1: KRL MRI -> BOO (morning only, 1 trip -> plenty of afternoon idle window!)
    g = createRouteAction(g, {
      name: 'KRL Pagi MRI-BOO',
      fromId: 'MRI',
      toId: 'BOO',
      fares: getRecommendedFares(45),
      serviceType: 'commuter',
    });
    const r1 = Object.values(g.routes).find((r) => r.name === 'KRL Pagi MRI-BOO')!;
    g = updateRouteScheduleAction(g, r1.id, {
      tripsPerDay: 1,
      firstDepartureMin: 360,
      returnDepartureMin: 460,
      headwayMin: 180,
      configured: true,
    });

    // Route 2: Idle KRL MRI -> BKS (afternoon slot fitting inside Route 1's idle window!)
    g = createRouteAction(g, {
      name: 'KRL Siang MRI-BKS',
      fromId: 'MRI',
      toId: 'BKS',
      fares: getRecommendedFares(18),
      serviceType: 'commuter',
    });
    const r2 = Object.values(g.routes).find((r) => r.name === 'KRL Siang MRI-BKS')!;
    g = updateRouteScheduleAction(g, r2.id, {
      tripsPerDay: 1,
      firstDepartureMin: 660,
      returnDepartureMin: 730,
      headwayMin: 180,
      configured: true,
    });

    // Buy a KRL at official Depo MRI and assign to Route 1
    g = buyTrainsetAction(g, {
      name: 'KRL Idle Test 01',
      locoSpecId: 'KRL_205_TC',
      carriageSpecIds: ['KRL_205_M', 'KRL_205_M', 'KRL_205_M'],
      krlDepotStationId: 'DP_DMRI',
    });
    const krl = Object.values(g.trainsets).find((t) => t.name === 'KRL Idle Test 01')!;
    g = assignTrainsetToRouteAction(g, krl.id, r1.id, 'origin');

    // Before idle assignment: Route 2 has 0 assigned trainsets & 1 remaining needed
    expect(evaluateRouteGapeka(g, g.routes[r2.id]).assignedTrainsets).toBe(0);
    expect(getRouteSlotCoverageSummary(g, r2.id).remainingTrainsetsNeeded).toBe(1);

    // Assign idle KRL to Route 2 via roster (or adapt if needed)
    let gAfter = addRouteToTrainsetRosterAction(g, krl.id, r2.id);
    if (evaluateRouteGapeka(gAfter, gAfter.routes[r2.id]).assignedTrainsets === 0) {
      gAfter = adaptRouteForIdleTrainAction(g, krl.id, r2.id);
    }

    // After idle assignment: Route 2 MUST count this trainset & drop remaining needed to 0!
    const gapekaR2 = evaluateRouteGapeka(gAfter, gAfter.routes[r2.id]);
    const covR2 = getRouteSlotCoverageSummary(gAfter, r2.id);
    expect(gapekaR2.assignedTrainsets).toBe(1);
    expect(covR2.assignedOtherTrainsets).toBe(1);
    expect(covR2.coveredByOthersSlotIds.length).toBeGreaterThanOrEqual(2);
    expect(covR2.remainingTrainsetsNeeded).toBe(0);
  });

  it('prevents J1 platform blockage via 4-tier PPKA overflow, idle-train yielding, and anti-oversupply overcrowding guard', () => {
    let g = makeGame('west');
    g = {
      ...g,
      cash: 100_000_000_000,
      stations: Object.fromEntries(
        Object.entries(g.stations).map(([id, st]) => [id, { ...st, unlocked: true }])
      ),
      segments: Object.fromEntries(
        Object.entries(g.segments).map(([id, seg]) => [
          id,
          { ...seg, unlocked: true, isElectrified: true },
        ])
      ),
    };
    g = createRouteAction(g, {
      name: 'KA Uji PPKA GMR-BKS',
      fromId: 'GMR',
      toId: 'BKS',
      fares: getRecommendedFares(28),
      serviceType: 'passenger',
    });
    const r = Object.values(g.routes).find((rt) => rt.name === 'KA Uji PPKA GMR-BKS')!;

    g = buyTrainsetAction(g, {
      name: 'KA Penghuni J1',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
    });
    g = buyTrainsetAction(g, {
      name: 'KA Masuk Dinamis',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
    });
    const tOcc = Object.values(g.trainsets).find((t) => t.name === 'KA Penghuni J1')!;
    const tInc = Object.values(g.trainsets).find((t) => t.name === 'KA Masuk Dinamis')!;

    // Case 1a: Multi-track station TB (4J) has preferred Tracks I & II occupied -> incoming train overflows to free side loop IV (never opposing mainline III!)
    const tbTrainsets = {
      ...g.trainsets,
      [tOcc.id]: {
        ...tOcc,
        routeId: r.id,
        status: 'boarding' as const,
        lastStationId: 'TB',
        stablingLocation: 'station_platform' as const,
        assignedPlatformTrack: 1,
        timerSimSec: 60,
      },
      tb2: {
        ...tOcc,
        id: 'tb2',
        routeId: r.id,
        status: 'boarding' as const,
        lastStationId: 'TB',
        stablingLocation: 'station_platform' as const,
        assignedPlatformTrack: 2,
        timerSimSec: 60,
      },
      [tInc.id]: {
        ...tInc,
        routeId: r.id,
        status: 'running' as const,
        lastStationId: 'CIT',
        stablingLocation: 'on_track' as const,
      },
    };
    const tbTrack = allocateSmartStationPlatformTrack(
      g,
      tbTrainsets,
      g.stations.TB,
      tbTrainsets[tInc.id],
      r,
      -1,
      'SEG_TB_CIT',
      true,
      false,
      false,
      undefined,
      1, // Even if stickyTrack was occupied J1!
      undefined,
      true
    );
    expect(tbTrack).toBe(4);

    // Case 1b: 2-track terminus MTR has Track 1 (J1) occupied -> terminus admission cleanly uses J2 instead of blocking!
    const mtrTrainsets = {
      ...g.trainsets,
      [tOcc.id]: {
        ...tOcc,
        routeId: r.id,
        status: 'boarding' as const,
        lastStationId: 'MTR',
        stablingLocation: 'station_platform' as const,
        assignedPlatformTrack: 1,
        timerSimSec: 60,
      },
      [tInc.id]: {
        ...tInc,
        routeId: r.id,
        status: 'running' as const,
        lastStationId: 'MRI',
        stablingLocation: 'on_track' as const,
      },
    };
    const mtrTrack = allocateSmartStationPlatformTrack(
      g,
      mtrTrainsets,
      g.stations.MTR,
      mtrTrainsets[tInc.id],
      r,
      -1,
      'SEG_MRI_MTR',
      true,
      true,
      true,
      undefined,
      1,
      undefined,
      true
    );
    expect(mtrTrack).toBe(2);

    // Case 2a: All tracks at GMR (4J) occupied by waiting_schedule (<= 2h) trains ->
    // Tier 3 relocates yielded train to a NEARBY station platform (<= 12 km, NO Depo shunt!) & opens a GMR track!
    const gmrTrainsetsShort: typeof g.trainsets = { ...g.trainsets };
    for (let trk = 1; trk <= 4; trk++) {
      gmrTrainsetsShort[`dummy_${trk}`] = {
        ...tOcc,
        id: `dummy_${trk}`,
        name: `KA Siap J${trk}`,
        routeId: r.id,
        status: 'waiting_schedule',
        lastStationId: 'GMR',
        stablingLocation: 'station_platform',
        assignedPlatformTrack: trk,
        timerSimSec: 3600, // 1h <= 2h -> stage on nearby station platform instead of Depo!
      };
    }
    const gmrFreedShort = allocateSmartStationPlatformTrack(
      g,
      gmrTrainsetsShort,
      g.stations.GMR,
      tInc,
      r,
      -1,
      'SEG_GMR_CKI',
      true,
      true,
      true,
      undefined,
      null,
      undefined,
      true
    );
    expect(gmrFreedShort).not.toBeNull();
    expect(gmrFreedShort!).toBeGreaterThanOrEqual(1);
    expect(gmrFreedShort!).toBeLessThanOrEqual(4);
    const yieldedShort = gmrTrainsetsShort[`dummy_${gmrFreedShort}`];
    expect(yieldedShort.stablingLocation).toBe('station_platform');
    expect(yieldedShort.stagingStationId).toBeTruthy();
    expect(yieldedShort.stagingStationId).not.toBe('GMR');
    expect(yieldedShort.assignedPlatformTrack).toBeGreaterThanOrEqual(1);

    const nearbyCheck = findNearbyStagingStationPlatform(g, gmrTrainsetsShort, 'GMR', tInc, r);
    expect(nearbyCheck).not.toBeNull();
    expect(nearbyCheck!.distanceKm).toBeLessThanOrEqual(MAX_NEARBY_STAGING_DISTANCE_KM);

    // Case 2b: All tracks at GMR (4J) occupied by long-layover (> 2h) trains -> Tier 3 pulls yielded train to Depo!
    const gmrTrainsetsLong: typeof g.trainsets = { ...g.trainsets };
    for (let trk = 1; trk <= 4; trk++) {
      gmrTrainsetsLong[`dummy_long_${trk}`] = {
        ...tOcc,
        id: `dummy_long_${trk}`,
        name: `KA Istirahat J${trk}`,
        routeId: r.id,
        status: 'waiting_schedule',
        lastStationId: 'GMR',
        stablingLocation: 'station_platform',
        assignedPlatformTrack: trk,
        timerSimSec: SHORT_LAYOVER_NO_SHUNT_SEC + 3600, // 3h > 2h -> pull to Depo!
      };
    }
    const gmrFreedLong = allocateSmartStationPlatformTrack(
      g,
      gmrTrainsetsLong,
      g.stations.GMR,
      tInc,
      r,
      -1,
      'SEG_GMR_CKI',
      true,
      true,
      true,
      undefined,
      null,
      undefined,
      true
    );
    expect(gmrFreedLong).not.toBeNull();
    expect(gmrTrainsetsLong[`dummy_long_${gmrFreedLong}`].stablingLocation).toBe('depot');
    expect(gmrTrainsetsLong[`dummy_long_${gmrFreedLong}`].stagingStationId).toBeNull();

    // Case 3: DDT KLD (4J) hard safety — KRL MUST NEVER overflow onto North KAJJ non-platform tracks I–II!
    const krlT = { ...tInc, locoSpecId: 'KRL_205_TC' };
    const kldTrainsets = {
      ...g.trainsets,
      [tOcc.id]: {
        ...krlT,
        id: tOcc.id,
        status: 'boarding' as const,
        lastStationId: 'KLD',
        stablingLocation: 'station_platform' as const,
        assignedPlatformTrack: 3,
      },
      krl4: {
        ...krlT,
        id: 'krl4',
        status: 'boarding' as const,
        lastStationId: 'KLD',
        stablingLocation: 'station_platform' as const,
        assignedPlatformTrack: 4,
      },
    };
    const kldKrlTrack = allocateSmartStationPlatformTrack(
      g,
      kldTrainsets,
      g.stations.KLD,
      krlT,
      { serviceType: 'commuter', stationIds: ['JNG', 'KLD', 'BKS'] },
      1,
      'SEG_JNG_KLD_B_841',
      true,
      false,
      false,
      undefined,
      null,
      undefined,
      false
    );
    expect(kldKrlTrack).toBeNull(); // Strictly refuses North non-platform Tracks I & II!

    // Case 4: Overcrowded corridor NEVER reports 'oversupply' AND adding a 2nd trainset reduces per-train overcrowding!
    g = assignTrainsetToRouteAction(g, tOcc.id, r.id, 'origin');
    const crowdedState = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [tOcc.id]: {
          ...g.trainsets[tOcc.id],
          status: 'running' as const,
          passengersOnboard: { economy: 240, executive: 0, luxury: 0 }, // >100% of 212 seats!
        },
      },
    };
    const sdCrowded = evaluateCorridorSupplyDemand(crowdedState, r.stationIds, r.stopStationIds, 'passenger');
    expect(sdCrowded.demandStatus).not.toBe('oversupply');
    expect(sdCrowded.isOvercrowdedCorridor).toBe(true);

    const demand1Train = estimateCorridorClassDemandPerTrip(crowdedState, r).perTripEconomy;
    const with2Trains = assignTrainsetToRouteAction(crowdedState, tInc.id, r.id, 'terminus');
    const twoRunning = {
      ...with2Trains,
      trainsets: {
        ...with2Trains.trainsets,
        [tInc.id]: { ...with2Trains.trainsets[tInc.id], status: 'running' as const },
      },
    };
    const demand2Trains = estimateCorridorClassDemandPerTrip(twoRunning, r).perTripEconomy;
    expect(demand2Trains).toBeLessThan(demand1Train);
  });

  it('stages a <=2h layover train at a nearby station platform when departure platforms are full, then pulls back within 30m without Depo shunt', () => {
    let g = makeGame('west');
    g = createRouteAction(g, {
      name: 'KA Siap Dekat',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    const route = Object.values(g.routes)[0];
    g = buyTrainsetAction(g, {
      name: 'KA Tunggu 1.5 Jam',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD'],
    });
    const tMain = Object.keys(g.trainsets)[0];
    g = assignTrainsetToRouteAction(g, tMain, route.id, 'origin');

    // Fill all 4 GMR platforms with actively boarding trains so GMR is completely full
    const fullGmrTrainsets: typeof g.trainsets = { ...g.trainsets };
    for (let trk = 1; trk <= 4; trk++) {
      fullGmrTrainsets[`board_${trk}`] = {
        ...g.trainsets[tMain],
        id: `board_${trk}`,
        name: `KA Boarding J${trk}`,
        status: 'boarding',
        lastStationId: 'GMR',
        stablingLocation: 'station_platform',
        stagingStationId: null,
        assignedPlatformTrack: trk,
        timerSimSec: 1200,
      };
    }
    // tMain has 1h30m (5400s <= 2h) until departure at GMR with no platform yet -> should stage at nearby station (e.g. MRI / JAKK)!
    fullGmrTrainsets[tMain] = {
      ...g.trainsets[tMain],
      status: 'waiting_schedule',
      lastStationId: 'GMR',
      stablingLocation: 'station_platform',
      stagingStationId: null,
      assignedPlatformTrack: null,
      timerSimSec: 5400,
      claimedDepartureSimSec: g.simTimeSec + 5400,
    };
    g = { ...g, trainsets: fullGmrTrainsets };

    g = tickSimulation(g, 60, 10_000, false).state;
    const staged = g.trainsets[tMain];
    expect(staged.stablingLocation).toBe('station_platform');
    expect(staged.activeShuntRun).toBeNull();
    expect(staged.stagingStationId).toBeTruthy();
    expect(staged.stagingStationId).not.toBe('GMR');
    expect(staged.assignedPlatformTrack).toBeGreaterThanOrEqual(1);

    // Nearby station's occupancy map must reflect tMain on its track, while GMR's occupancy does NOT count tMain!
    const nearbyOcc = getStationPlatformOccupancy(g.trainsets, staged.stagingStationId!);
    expect(nearbyOcc.get(staged.assignedPlatformTrack!)?.id).toBe(tMain);
    const gmrOcc = getStationPlatformOccupancy(g.trainsets, 'GMR');
    expect(Array.from(gmrOcc.values()).some((t) => t.id === tMain)).toBe(false);

    // Free up Track 4 at GMR and advance tMain to 20 min before departure (<= 30m) -> pulls smoothly back into GMR!
    const nextTrainsets = { ...g.trainsets };
    delete nextTrainsets['board_4'];
    nextTrainsets[tMain] = {
      ...staged,
      timerSimSec: 1200,
      claimedDepartureSimSec: g.simTimeSec + 1200,
    };
    g = { ...g, trainsets: nextTrainsets };
    g = tickSimulation(g, 60, 20_000, false).state;
    expect(g.trainsets[tMain].activeShuntRun?.kind).toBe('depot_to_station');
    expect(g.trainsets[tMain].activeShuntRun?.fromStationId).toBe(staged.stagingStationId);
    expect(g.trainsets[tMain].activeShuntRun?.toStationId).toBe('GMR');
    expect(g.trainsets[tMain].stagingStationId).toBeNull();
  });

  it('edits traversed stations (origin, destination, via waypoints) on an existing route and validates KRL Tokyu 8500 SF12', () => {
    let g = makeGame('west');
    // Unlock stations needed for path editing (GMR -> BD, then edit to PSE -> KAC via JNG/BD)
    g = createRouteAction(g, {
      name: 'KA Edit Lintas',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    const route = Object.values(g.routes)[0];
    g = buyTrainsetAction(g, {
      name: 'TS Edit 01',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD'],
    });
    const tid = Object.keys(g.trainsets)[0];
    g = assignTrainsetToRouteAction(g, tid, route.id, 'origin');

    // Edit existing route to start at PSE and pass via CKP -> BD
    const edited = updateRoutePathAction(g, route.id, {
      fromId: 'PSE',
      toId: 'BD',
      viaStationIds: ['JNG', 'CKP'],
    });
    const updatedRoute = edited.routes[route.id];
    expect(updatedRoute.stationIds[0]).toBe('PSE');
    expect(updatedRoute.stationIds[updatedRoute.stationIds.length - 1]).toBe('BD');
    expect(updatedRoute.stationIds).toContain('JNG');
    expect(updatedRoute.stationIds).toContain('CKP');
    expect(updatedRoute.viaStationIds).toEqual(['JNG', 'CKP']);
    expect(updatedRoute.stopStationIds).toContain('PSE');
    expect(updatedRoute.stopStationIds).toContain('BD');
    expect(updatedRoute.stopStationIds).toContain('CKP');
    // Assigned trainset safely remapped onto the new route
    expect(edited.trainsets[tid].currentSegmentIndex).toBeGreaterThanOrEqual(0);
    expect(edited.trainsets[tid].currentSegmentIndex).toBeLessThan(updatedRoute.segmentIds.length);

    // KRL Tokyu 8500 SF12 (1 TC + 11 M) must be 100% valid (fixes 431t > 430t weight cap bug!)
    const sf12Metrics = computeConsistMetrics('KRL_T8500_TC', Array(11).fill('KRL_T8500_M'));
    expect(sf12Metrics.isValid).toBe(true);
    expect(sf12Metrics.warnings).toHaveLength(0);
  });
});
