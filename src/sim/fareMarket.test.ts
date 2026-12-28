import { describe, expect, it } from 'vitest';
import {
  analyzeClassTariff,
  computeDeDupedSubtripFares,
  estimateSegmentBoarding,
  evaluateCorridorFareMarket,
  evaluateModalCompetition,
  getMarketRecommendedFares,
  getRecommendedFares,
  getStationMarketProfile,
} from './economy';
import {
  applyMarketFaresToRouteAction,
  assignTrainsetToRouteAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  findShortestUnlockedPath,
  updateRouteFaresAction,
  updateRouteScheduleAction,
} from './engine';
import { INITIAL_SEGMENTS, INITIAL_STATIONS } from './javaData';
import { searchTravelinTickets } from './travelinSearch';
import type { CompanyProfile, GameState } from './types';

const TEST_CO: CompanyProfile = {
  name: 'PT Sepur Pasar',
  code: 'PSP',
  primaryColor: '#005a9c',
  accentColor: '#f37021',
  tempoMode: 'realistic',
  startingHub: 'west',
  gameMode: 'sandbox',
  createdAtRealMs: 1_700_000_000_000,
};

function makeUnlockedJava(): GameState {
  const s = createNewGame(TEST_CO, 42);
  for (const seg of Object.values(s.segments)) seg.unlocked = true;
  for (const st of Object.values(s.stations)) st.unlocked = true;
  return { ...s, cash: 250_000_000_000, reputation: 75, otpPercent: 92, simTimeSec: 12 * 3600 };
}

describe('Dynamic Demand & Competition Fare Calibration (All 337 Stations)', () => {
  it('computes valid deterministic market profiles for every station & segment in Java', () => {
    const s = makeUnlockedJava();
    expect(INITIAL_STATIONS.length).toBeGreaterThanOrEqual(330);

    for (const st of INITIAL_STATIONS) {
      const prof = getStationMarketProfile(st);
      expect(Number.isFinite(prof.wtpIndex)).toBe(true);
      expect(prof.wtpIndex).toBeGreaterThanOrEqual(0.8);
      expect(prof.wtpIndex).toBeLessThanOrEqual(1.24);
      expect(prof.wtpByClass.economy).toBeGreaterThanOrEqual(0.85);
      expect(prof.wtpByClass.executive).toBeGreaterThanOrEqual(0.82);
      expect(prof.wtpByClass.luxury).toBeGreaterThanOrEqual(0.8);
      expect(prof.baseModalCompetition).toBeGreaterThan(0);
      expect(prof.modalRivalLabel.length).toBeGreaterThan(2);
    }

    for (const seg of INITIAL_SEGMENTS) {
      const m = evaluateCorridorFareMarket(s, {
        stationIds: [seg.fromId, seg.toId],
        segmentIds: [seg.id],
        distanceKm: seg.distanceKm,
        segmentId: seg.id,
      });
      expect(m.fares.economy).toBeGreaterThanOrEqual(15_000);
      expect(m.fares.executive).toBeGreaterThan(m.fares.economy);
      expect(m.fares.luxury).toBeGreaterThan(m.fares.executive);
      expect(m.combinedMultByClass.economy).toBeGreaterThanOrEqual(0.72);
      expect(m.combinedMultByClass.economy).toBeLessThanOrEqual(1.32);
    }
  });

  it('differentiates market fares by station demand/archetype & inter-modal competition regimes', () => {
    const s = makeUnlockedJava();

    // 1. Airport (MRI -> BST, ~36km) vs Urban Commuter (JAKK -> BKS, ~27km) at equal normalized distance
    const airportMarket = evaluateCorridorFareMarket(s, {
      stationIds: ['MRI', 'BST'],
      distanceKm: 35,
    });
    const commuterMarket = evaluateCorridorFareMarket(s, {
      stationIds: ['JAKK', 'BKS'],
      distanceKm: 35,
    });
    expect(airportMarket.modal.regime).toBe('airport');
    expect(commuterMarket.modal.regime).toBe('commuter_urban');
    expect(airportMarket.fares.economy).toBeGreaterThan(commuterMarket.fares.economy);
    expect(airportMarket.fares.executive).toBeGreaterThan(commuterMarket.fares.executive);

    // 2. Jakarta-Bandung (KCIC Whoosh & Tol Cipularang -> ketat) vs Highland Captive (BD -> GRT -> rendah)
    const gmrBdPath = findShortestUnlockedPath(s, 'GMR', 'BD')!;
    const gmrBdMarket = evaluateCorridorFareMarket(s, {
      stationIds: gmrBdPath.stationIds,
      segmentIds: gmrBdPath.segmentIds,
      distanceKm: gmrBdPath.distanceKm,
    });
    expect(gmrBdMarket.modal.regime).toBe('kcic_tol');
    expect(gmrBdMarket.modal.level).toBe('ketat');
    expect(gmrBdMarket.modal.elasticityMult).toBeGreaterThan(1.05);

    const captiveModal = evaluateModalCompetition([s.stations['BD'], s.stations['GRT']], 90);
    expect(captiveModal.regime).toBe('captive_rail');
    expect(captiveModal.level).toBe('rendah');
    expect(captiveModal.elasticityMult).toBeLessThan(1.0);

    // 3. Long-haul Trans-Jawa (GMR -> SGU, ~720km) applies aviation rivalry + distance taper vs legacy flat formula
    const gmrSguPath = findShortestUnlockedPath(s, 'GMR', 'SGU')!;
    const gmrSguMarket = evaluateCorridorFareMarket(s, {
      stationIds: gmrSguPath.stationIds,
      segmentIds: gmrSguPath.segmentIds,
      distanceKm: gmrSguPath.distanceKm,
    });
    const legacyFlat = getRecommendedFares(gmrSguPath.distanceKm);
    expect(gmrSguMarket.modal.regime).toBe('transjawa_flight');
    expect(gmrSguMarket.fares.executive).toBeLessThan(legacyFlat.executive);
    expect(gmrSguMarket.fares.luxury).toBeLessThan(legacyFlat.luxury);
  });

  it('models intra-network competition for overlapping routes (price undercutting, stopping pattern, & class differentiation)', () => {
    let s = makeUnlockedJava();
    s = buyTrainsetAction(s, {
      name: 'KA Ekonomi A',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'P_POWER'],
    });
    s = buyTrainsetAction(s, {
      name: 'KA Ekonomi B',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'P_POWER'],
    });
    const [tidA, tidB] = Object.keys(s.trainsets);

    const gmrBdPath = findShortestUnlockedPath(s, 'GMR', 'BD')!;
    const fairFares = getMarketRecommendedFares(s, gmrBdPath.stationIds, {
      segmentIds: gmrBdPath.segmentIds,
      distanceKm: gmrBdPath.distanceKm,
    });

    // Route A: fair Economy fare; Route B: overpriced (+30%) on exact same corridor & class
    s = createRouteAction(s, {
      name: 'KA Parahyangan Hemat',
      fromId: 'GMR',
      toId: 'BD',
      fares: fairFares,
    });
    const ridA = Object.keys(s.routes)[0];
    s = assignTrainsetToRouteAction(s, tidA, ridA);

    s = createRouteAction(s, {
      name: 'KA Parahyangan Mahal',
      fromId: 'GMR',
      toId: 'BD',
      fares: {
        economy: Math.round((fairFares.economy * 1.3) / 5_000) * 5_000,
        executive: Math.round((fairFares.executive * 1.3) / 5_000) * 5_000,
        luxury: Math.round((fairFares.luxury * 1.3) / 5_000) * 5_000,
      },
    });
    const ridB = Object.keys(s.routes).find((id) => id !== ridA)!;
    s = assignTrainsetToRouteAction(s, tidB, ridB);

    const routeA = s.routes[ridA];
    const routeB = s.routes[ridB];
    const segId = routeA.segmentIds[0];
    const segKm = s.segments[segId].distanceKm;

    const marketA = evaluateCorridorFareMarket(s, {
      stationIds: routeA.stationIds,
      stopStationIds: routeA.stopStationIds,
      segmentIds: routeA.segmentIds,
      distanceKm: routeA.totalDistanceKm,
      routeId: ridA,
      routeFares: routeA.fares,
      segmentId: segId,
    });
    const marketB = evaluateCorridorFareMarket(s, {
      stationIds: routeB.stationIds,
      stopStationIds: routeB.stopStationIds,
      segmentIds: routeB.segmentIds,
      distanceKm: routeB.totalDistanceKm,
      routeId: ridB,
      routeFares: routeB.fares,
      segmentId: segId,
    });

    // Route A undercuts Route B -> A gains share (>1.0), B loses share (<0.90, bounded >= 0.70)
    expect(marketA.intra.byClass.economy.demandShareMult).toBeGreaterThan(1.0);
    expect(marketB.intra.byClass.economy.demandShareMult).toBeLessThan(0.9);
    expect(marketB.intra.byClass.economy.demandShareMult).toBeGreaterThanOrEqual(0.7);
    expect(marketB.intra.byClass.economy.status).toBe('kalah_saing');

    // Live boarding on off-peak reflects clear passenger loss on overpriced Route B
    const offPeak = { ...s, simTimeSec: 2 * 3600 };
    const boardA = estimateSegmentBoarding(offPeak, offPeak.trainsets[tidA], routeA, segId, segKm);
    const boardB = estimateSegmentBoarding(offPeak, offPeak.trainsets[tidB], routeB, segId, segKm);
    expect(boardA.economyBoarded).toBeGreaterThan(boardB.economyBoarded * 1.4);

    // 1-click applyMarketFaresToRouteAction aligns Route B back to market equilibrium (main + local)
    const synced = applyMarketFaresToRouteAction(s, ridB);
    expect(synced.routes[ridB].fares.economy).toBeLessThan(routeB.fares.economy);
    const analysisSynced = analyzeClassTariff(
      synced.routes[ridB].fares.economy,
      'economy',
      routeB.totalDistanceKm,
      synced.fuel.marketPricePerLiter,
      synced.reputation,
      synced.otpPercent,
      72,
      3,
      evaluateCorridorFareMarket(synced, {
        stationIds: synced.routes[ridB].stationIds,
        stopStationIds: synced.routes[ridB].stopStationIds,
        segmentIds: synced.routes[ridB].segmentIds,
        distanceKm: synced.routes[ridB].totalDistanceKm,
        routeId: ridB,
        routeFares: synced.routes[ridB].fares,
      })
    );
    expect(Math.abs(analysisSynced.marketDeviationPct ?? 0)).toBeLessThanOrEqual(5);

    // Travelin! tags the cheaper route as 'kompetitif' and pricier route as 'premium'
    const tickets = searchTravelinTickets(s, 'GMR', 'BD', 'economy');
    const ticketA = tickets.find((t) => t.routeId === ridA);
    const ticketB = tickets.find((t) => t.routeId === ridB);
    expect(ticketA?.pricePosition).toBe('kompetitif');
    expect(ticketB?.pricePosition).toBe('premium');
  });

  it('only competes on shared stopping stations and scales sub-trip localFares smoothly without double-boarding', () => {
    let s = makeUnlockedJava();
    const gmrBdPath = findShortestUnlockedPath(s, 'GMR', 'BD')!;
    const fair = getMarketRecommendedFares(s, gmrBdPath.stationIds, {
      segmentIds: gmrBdPath.segmentIds,
      distanceKm: gmrBdPath.distanceKm,
    });
    s = createRouteAction(s, {
      name: 'KA Lokal Parahyangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: fair,
    });
    const rid = Object.keys(s.routes)[0];
    // Stop at all stations on GMR -> BD
    s = updateRouteScheduleAction(
      s,
      rid,
      {
        firstDepartureMin: 390,
        returnDepartureMin: 720,
        tripsPerDay: 2,
        headwayMin: 240,
        configured: true,
      },
      s.routes[rid].stationIds
    );
    const route = s.routes[rid];

    // Check monotonic sub-trip fares along the corridor without premature ceiling cap
    const midIdx = Math.floor(route.stationIds.length / 2);
    const shortDist = route.segmentIds
      .slice(0, 1)
      .reduce((acc, sid) => acc + (s.segments[sid]?.distanceKm ?? 15), 0);
    const midDist = route.segmentIds
      .slice(0, midIdx)
      .reduce((acc, sid) => acc + (s.segments[sid]?.distanceKm ?? 15), 0);

    const shortSub = computeDeDupedSubtripFares(s, route, 0, 1, shortDist);
    const midSub = computeDeDupedSubtripFares(s, route, 0, midIdx, midDist);
    const fullSub = computeDeDupedSubtripFares(s, route, 0, route.stationIds.length - 1, route.totalDistanceKm);

    expect(shortSub.economy).toBeLessThanOrEqual(midSub.economy);
    expect(midSub.economy).toBeLessThan(fullSub.economy);
    expect(midSub.executive).toBeLessThan(fullSub.executive);

    // Existing route fares on manual override stay untouched (no silent auto-overwrite)
    const manualFares = { economy: 115_000, executive: 310_000, luxury: 820_000 };
    const updated = updateRouteFaresAction(s, rid, manualFares);
    expect(updated.routes[rid].fares).toEqual(manualFares);
  });
});
