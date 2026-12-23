import { describe, expect, it } from 'vitest';
import {
  buildLiveBlockOccupancy,
  computeNetworkSignalSnapshot,
  computeSignalQueuePositions,
  detectDeadlockedTrains,
  getSegmentBlockCount,
  isPlatformTrackDiverging,
  wouldCauseSingleTrackDeadlock,
} from './blockSignaling';
import { getRecommendedFares } from './economy';
import {
  allocateSmartStationPlatformTrack,
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  cheatAddCashAction,
  createNewGame,
  createRouteAction,
  getOpposingMainlineTrack,
  getPreferredPlatformOrder,
  getStationPlatformCount,
  getStraightMainlineTrack,
  isDoubleTrackStation,
  ppkaEmergencyReleaseTrainAction,
  resolveApproachAxisSign,
  shortTurnTrainAction,
  shuntTrainBetweenDepotAndPlatformAction,
  switchTrainPlatformTrackAction,
  tickSimulation,
  updateRouteScheduleAction,
} from './engine';
import type { CompanyProfile, GameState } from './types';

const TEST_COMPANY: CompanyProfile = {
  name: 'Nusantara PPKA Rail',
  code: 'NP',
  primaryColor: '#005a9c',
  accentColor: '#ec7d00',
  tempoMode: 'easy',
  startingHub: 'west',
  createdAtRealMs: 1_700_000_000_000,
};

function setupCorridorGame(): {
  state: GameState;
  routeId: string;
  expressId: string;
  localId: string;
  secondLocalId: string;
} {
  let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 2026);
  state = cheatAddCashAction(state, 300_000_000_000);
  state = buyFuelAction(state, 50_000);

  state = buyTrainsetAction(state, {
    name: 'KA Argo Blok 1',
    livery: 'modern',
    locoSpecId: 'CC206',
    carriageSpecIds: ['K1_EXEC', 'K1_EXEC', 'M1_DINING', 'P_POWER'],
  });
  state = buyTrainsetAction(state, {
    name: 'KA Ekonomi Blok 2',
    livery: 'modern',
    locoSpecId: 'CC201',
    carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
  });
  state = buyTrainsetAction(state, {
    name: 'KA Ekonomi Blok 3',
    livery: 'modern',
    locoSpecId: 'CC201',
    carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
  });

  state = createRouteAction(state, {
    name: 'Jakarta - Bandung Uji Blok',
    fromId: 'GMR',
    toId: 'BD',
    fares: getRecommendedFares(175),
  });
  const routeId = Object.keys(state.routes)[0];
  state = updateRouteScheduleAction(state, routeId, {
    firstDepartureMin: 360,
    returnDepartureMin: 600,
    tripsPerDay: 2,
    headwayMin: 180,
    configured: true,
  });

  const ids = Object.keys(state.trainsets);
  const [expressId, localId, secondLocalId] = ids;

  for (const tid of ids) {
    state = assignTrainsetToRouteAction(
      state,
      tid,
      routeId,
      { slotId: 'out_1', direction: 1, tripNo: 1, departureMin: 360 },
      'manual',
      undefined,
      true
    );
  }
  return { state, routeId, expressId, localId, secondLocalId };
}

describe('Strict 1-Train-Per-Directional-Block Signaling & Queueing', () => {
  it('enforces strict 1 trainset per directional block on double track while permitting opposing traffic', () => {
    let { state, routeId, expressId, localId, secondLocalId } = setupCorridorGame();
    const route = state.routes[routeId];
    // Find a short (<18 km) double-track segment on the route so it has exactly 1 directional block
    const dtIdx = route.segmentIds.findIndex((sid) => {
      const seg = state.segments[sid];
      return seg && seg.isDoubleTrack && getSegmentBlockCount(seg) === 1;
    });
    expect(dtIdx).toBeGreaterThanOrEqual(0);
    const dtSegId = route.segmentIds[dtIdx];
    const fromSt = route.stationIds[dtIdx];
    const toSt = route.stationIds[dtIdx + 1];

    // Place Train 1 (Express) running at progress 0.60 on direction AB (well past old 0.12 headway!)
    // Place Train 2 (Local) ready to depart fromSt in SAME direction AB
    // Place Train 3 (SecondLocal) ready to depart toSt in OPPOSING direction BA
    state = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [expressId]: {
          ...state.trainsets[expressId],
          status: 'running',
          currentSegmentIndex: dtIdx,
          direction: 1,
          segmentProgress: 0.6,
          lastStationId: fromSt,
          fuelLiters: 2500,
        },
        [localId]: {
          ...state.trainsets[localId],
          status: 'boarding',
          currentSegmentIndex: dtIdx,
          direction: 1,
          segmentProgress: 0,
          timerSimSec: 1,
          lastStationId: fromSt,
          assignedPlatformTrack: 1,
          fuelLiters: 2500,
        },
        [secondLocalId]: {
          ...state.trainsets[secondLocalId],
          status: 'boarding',
          currentSegmentIndex: dtIdx,
          direction: -1,
          segmentProgress: 0,
          timerSimSec: 1,
          lastStationId: toSt,
          assignedPlatformTrack: 3,
          fuelLiters: 2500,
        },
      },
    };

    const ticked = tickSimulation(state, 10, 1_700_000_010_000, false).state;

    // 1. Same-direction Train 2 MUST be held by Red Starter Signal (1 trainset per directional block!)
    expect(ticked.trainsets[localId].status).toBe('waiting_signal');
    expect(ticked.trainsets[localId].signalHoldReason).toBe('block_occupied');
    expect(ticked.trainsets[localId].signalBlockedByTrain).toBe('KA Argo Blok 1');
    expect(ticked.trainsets[localId].activeSignalAspect).toBe('red');

    // 2. Opposing Train 3 on Double Track runs freely on opposite directional block (BA)!
    expect(ticked.trainsets[secondLocalId].status).toBe('running');

    // 3. Snapshot shows Starter Signal RED for AB, and active route locks for canvas arrows
    const snap = computeNetworkSignalSnapshot(ticked);
    const dirKey = ticked.segments[dtSegId].fromId === fromSt ? 'AB' : 'BA';
    expect(snap.starterSignals.get(`${fromSt}:${dtSegId}:${dirKey}`)).toBe('red');
    expect(snap.activeRouteLocks.length).toBeGreaterThan(0);

    // 4. Advance until Express clears dtSeg -> Local gets GREEN and departs immediately!
    let cur = ticked;
    for (let i = 0; i < 30; i++) {
      cur = tickSimulation(cur, 30, 1_700_000_020_000 + i * 1000, false).state;
      if (cur.trainsets[localId].status === 'running') break;
    }
    expect(cur.trainsets[localId].status).toBe('running');
    expect(cur.trainsets[localId].signalHoldReason).toBeUndefined();
  });

  it('prevents two same-direction trains from double-claiming an empty block on the same tick', () => {
    let { state, routeId, expressId, localId, secondLocalId } = setupCorridorGame();
    const route = state.routes[routeId];
    const dtIdx = route.segmentIds.findIndex((sid, idx) => {
      if (idx === 0) return false; // pick intermediate station so origin GAPEKA slot deduplication isn't involved
      const seg = state.segments[sid];
      return seg && seg.isDoubleTrack && getSegmentBlockCount(seg) === 1;
    });
    expect(dtIdx).toBeGreaterThan(0);
    const fromSt = route.stationIds[dtIdx];

    // Both Express and Local have timerSimSec = 1 at the exact same station ready to enter block 0 on the SAME tick!
    state = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [expressId]: {
          ...state.trainsets[expressId],
          status: 'boarding',
          currentSegmentIndex: dtIdx,
          direction: 1,
          segmentProgress: 0,
          timerSimSec: 1,
          lastStationId: fromSt,
          assignedPlatformTrack: 2,
          fuelLiters: 2500,
        },
        [localId]: {
          ...state.trainsets[localId],
          status: 'boarding',
          currentSegmentIndex: dtIdx,
          direction: 1,
          segmentProgress: 0,
          timerSimSec: 1,
          lastStationId: fromSt,
          assignedPlatformTrack: 1,
          fuelLiters: 2500,
        },
        [secondLocalId]: {
          ...state.trainsets[secondLocalId],
          status: 'parked',
        },
      },
    };

    const after = tickSimulation(state, 10, 1_700_000_010_000, false).state;
    // Higher-priority Express claims block 0; Local is cleanly queued at Red Starter Signal!
    expect(after.trainsets[expressId].status).toBe('running');
    expect(after.trainsets[localId].status).toBe('waiting_signal');
    expect(after.trainsets[localId].signalHoldReason).toBe('block_occupied');
  });

  it('supports multi-block ABS subdivision on long double-track segments and halts before red intermediate signal', () => {
    let { state, routeId, expressId, localId, secondLocalId } = setupCorridorGame();
    const route = state.routes[routeId];
    const segIdx = 0;
    const segId = route.segmentIds[segIdx];
    const fromSt = route.stationIds[segIdx];

    // Make segment a 24 km double-track corridor -> 2 sequential ABS directional blocks (0..0.5, 0.5..1.0)
    state = {
      ...state,
      segments: {
        ...state.segments,
        [segId]: {
          ...state.segments[segId],
          isDoubleTrack: true,
          distanceKm: 24,
        },
      },
    };
    expect(getSegmentBlockCount(state.segments[segId])).toBe(2);

    // Train 1 (Local) is broken down (BLB) in block 1 (progress 0.72)
    // Train 2 (Express) is ready to depart fromSt into empty block 0 -> ALLOWED into block 0, then halts cleanly at ABS boundary (~0.488)!
    state = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [localId]: {
          ...state.trainsets[localId],
          status: 'breakdown',
          blbAtStation: false,
          currentSegmentIndex: segIdx,
          direction: 1,
          segmentProgress: 0.72,
          lastStationId: fromSt,
          fuelLiters: 2500,
        },
        [expressId]: {
          ...state.trainsets[expressId],
          status: 'boarding',
          currentSegmentIndex: segIdx,
          direction: 1,
          segmentProgress: 0,
          timerSimSec: 1,
          lastStationId: fromSt,
          assignedPlatformTrack: 2,
          fuelLiters: 2500,
        },
        [secondLocalId]: {
          ...state.trainsets[secondLocalId],
          status: 'parked',
        },
      },
    };

    // Express departs into free Block 0!
    let cur = tickSimulation(state, 10, 1_700_000_010_000, false).state;
    expect(cur.trainsets[expressId].status).toBe('running');
    expect(cur.trainsets[expressId].currentBlockIndex).toBe(0);

    // Advance until Express reaches ABS boundary (0.5) and halts cleanly before red intermediate signal!
    for (let i = 0; i < 40; i++) {
      cur = tickSimulation(cur, 30, 1_700_000_020_000 + i * 1000, false).state;
      if (cur.trainsets[expressId].status === 'waiting_signal') break;
    }
    expect(cur.trainsets[expressId].status).toBe('waiting_signal');
    expect(cur.trainsets[expressId].signalHoldReason).toBe('blb_block');
    expect(cur.trainsets[expressId].signalStopProgress).toBeLessThan(0.5);
    expect(cur.trainsets[expressId].segmentProgress).toBeLessThan(0.5);
  });

  it('queues arriving train outside Red Home Signal when all destination platforms are occupied and releases once free', () => {
    let { state, routeId, expressId, localId, secondLocalId } = setupCorridorGame();
    const route = state.routes[routeId];
    const segIdx = 0;
    const fromSt = route.stationIds[segIdx];
    const destStId = route.stationIds[segIdx + 1];

    // Configure destination station with exactly 2 platform tracks, BOTH occupied by localId & secondLocalId
    state = {
      ...state,
      stations: {
        ...state.stations,
        [destStId]: {
          ...state.stations[destStId],
          platformCount: 2,
        },
      },
      trainsets: {
        ...state.trainsets,
        [localId]: {
          ...state.trainsets[localId],
          status: 'boarding',
          stablingLocation: 'station_platform',
          lastStationId: destStId,
          assignedPlatformTrack: 1,
          timerSimSec: 900,
        },
        [secondLocalId]: {
          ...state.trainsets[secondLocalId],
          status: 'boarding',
          stablingLocation: 'station_platform',
          lastStationId: destStId,
          assignedPlatformTrack: 2,
          timerSimSec: 900,
        },
        [expressId]: {
          ...state.trainsets[expressId],
          status: 'running',
          currentSegmentIndex: segIdx,
          direction: 1,
          segmentProgress: 0.85,
          lastStationId: fromSt,
          fuelLiters: 2500,
        },
      },
    };

    // Express approaches full destination station -> MUST halt at Red Home Signal (`platform_queue`)!
    let cur = state;
    for (let i = 0; i < 15; i++) {
      cur = tickSimulation(cur, 15, 1_700_000_010_000 + i * 1000, false).state;
      if (cur.trainsets[expressId].status === 'waiting_signal') break;
    }
    expect(cur.trainsets[expressId].status).toBe('waiting_signal');
    expect(cur.trainsets[expressId].signalHoldReason).toBe('platform_queue');
    expect(cur.trainsets[expressId].signalStopProgress).toBeCloseTo(0.93, 2);

    // Free platform track 2 -> Express immediately gets Home Signal GREEN & reserves Track 2!
    cur = {
      ...cur,
      trainsets: {
        ...cur.trainsets,
        [secondLocalId]: {
          ...cur.trainsets[secondLocalId],
          status: 'parked',
          stablingLocation: 'depot',
          assignedPlatformTrack: null,
        },
      },
    };
    cur = tickSimulation(cur, 10, 1_700_000_500_000, false).state;
    expect(cur.trainsets[expressId].status).toBe('running');
    expect(cur.trainsets[expressId].approachingPlatformTrack).toBe(2);
    expect(cur.trainsets[expressId].signalStopProgress).toBeNull();
  });

  it('orders waiting trains by priority + FIFO anti-starvation aging and guards single-track deadlocks', () => {
    let { state, routeId, expressId, localId, secondLocalId } = setupCorridorGame();
    const route = state.routes[routeId];
    const singleIdx = route.segmentIds.findIndex((sid) => !state.segments[sid]?.isDoubleTrack);
    expect(singleIdx).toBeGreaterThanOrEqual(0);
    const singleSegId = route.segmentIds[singleIdx];
    const fromSt = route.stationIds[singleIdx];
    const toSt = route.stationIds[singleIdx + 1];

    // Anti-starvation queue test: localId waited 200 min (+80 aging bonus!) vs expressId just arrived
    state = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [expressId]: {
          ...state.trainsets[expressId],
          status: 'waiting_signal',
          currentSegmentIndex: singleIdx,
          direction: 1,
          lastStationId: fromSt,
          signalQueueEnteredSimSec: 100_000,
        },
        [localId]: {
          ...state.trainsets[localId],
          status: 'waiting_signal',
          currentSegmentIndex: singleIdx,
          direction: 1,
          lastStationId: fromSt,
          signalQueueEnteredSimSec: 100_000 - 200 * 60, // waited 200 min!
        },
        [secondLocalId]: {
          ...state.trainsets[secondLocalId],
          status: 'waiting_signal',
          currentSegmentIndex: singleIdx,
          direction: -1,
          lastStationId: toSt,
          assignedPlatformTrack: 1,
          signalQueueEnteredSimSec: 99_500,
        },
      },
    };

    const queues = computeSignalQueuePositions(state, 100_000, (t) =>
      t.id === expressId ? 100 : 50
    );
    // localId aged from 50 -> 50 + 20*4 = 130 > expressId (100), so localId is guaranteed #1 (never starved!)
    expect(queues.get(localId)?.position).toBe(1);
    expect(queues.get(expressId)?.position).toBeGreaterThan(1);

    // Deadlock interlock test: destination toSt has only 1 platform occupied by secondLocalId wanting singleSegId back
    const stateFullDest: GameState = {
      ...state,
      stations: {
        ...state.stations,
        [toSt]: { ...state.stations[toSt], platformCount: 1 },
      },
    };
    const dl = wouldCauseSingleTrackDeadlock(stateFullDest, singleSegId, fromSt, toSt, expressId);
    expect(dl).not.toBeNull();
    expect(dl?.blockedBy).toContain('Anti-Deadlock');
  });

  it('keeps normal/brief stops on straight mainline (NO wesel), diverts via wesel ONLY on crossing/overtake, enforces 1-way double-track, and prioritizes Intercity KA over KRL', () => {
    // 1. Unit assertions on getPreferredPlatformOrder, strict 1-way double-track exclusion, & isPlatformTrackDiverging
    for (const cfg of [
      { count: 2, dbl: true },
      { count: 3, dbl: true },
      { count: 4, dbl: true },
      { count: 6, dbl: true },
      { count: 2, dbl: false },
      { count: 3, dbl: false },
    ]) {
      for (const dir of [1, -1] as const) {
        const mainOrder = getPreferredPlatformOrder(cfg.count, cfg.dbl, dir, true);
        const yieldOrder = getPreferredPlatformOrder(cfg.count, cfg.dbl, dir, false);
        // Mainline preference (LS or normal/brief stop without crossing/overtake) MUST pick straight mainline first (NO wesel!)
        expect(isPlatformTrackDiverging(mainOrder[0], cfg.dbl, cfg.count)).toBe(false);
        if (cfg.dbl) {
          // Strict 1-way double-track: opposing direction's mainline MUST NEVER appear in directional preference list!
          const oppMain = getOpposingMainlineTrack(cfg.count, true, dir);
          expect(oppMain).not.toBeNull();
          expect(mainOrder).not.toContain(oppMain);
          expect(yieldOrder).not.toContain(oppMain);
        }
        // When side loops exist, yielding for crossing/overtake MUST pick a diverging side platform first!
        if (!cfg.dbl || cfg.count >= 3) {
          expect(isPlatformTrackDiverging(yieldOrder[0], cfg.dbl, cfg.count)).toBe(true);
        }
      }
    }

    // 2. Full simulation tick tests on a standard intermediate 3J+ station (excluding Daop 1 custom dual-corridor hubs like JNG/BKS/CKR)
    const customDaop1Hubs = new Set(['JNG', 'BKS', 'CKR', 'MRI', 'KPB', 'THB', 'DU']);
    let { state, routeId, expressId, localId, secondLocalId } = setupCorridorGame();
    const baseRoute = state.routes[routeId];
    const stopIdx = baseRoute.stationIds.findIndex((sid, idx) => {
      if (idx === 0 || idx === baseRoute.stationIds.length - 1) return false;
      if (customDaop1Hubs.has(sid)) return false;
      const st = state.stations[sid];
      return st && !st.krlOnly && getStationPlatformCount(st) >= 3;
    });
    expect(stopIdx).toBeGreaterThan(0);
    const midStId = baseRoute.stationIds[stopIdx];
    const prevStId = baseRoute.stationIds[stopIdx - 1];
    const midSt = state.stations[midStId];
    const midPlats = getStationPlatformCount(midSt);
    const midDouble = isDoubleTrackStation(state, midStId);
    const approachAxis = resolveApproachAxisSign(state, prevStId, midStId, 1);
    const expectedMainTrack = getStraightMainlineTrack(midPlats, midDouble, approachAxis);

    const lsRouteId = `${routeId}_LS`;
    const stopRouteId = `${routeId}_STOP`;
    const lsRoute = {
      ...baseRoute,
      id: lsRouteId,
      name: 'Argo Langsung LS',
      stopStationIds: [baseRoute.stationIds[0], baseRoute.stationIds[baseRoute.stationIds.length - 1]],
    };
    const stopRoute = {
      ...baseRoute,
      id: stopRouteId,
      name: 'Lokal Berhenti Singkat',
      stopStationIds: [
        baseRoute.stationIds[0],
        midStId,
        baseRoute.stationIds[baseRoute.stationIds.length - 1],
      ],
    };

    // Case A: localId approaches midStId for a normal stop with NO crossing and NO overtake behind
    // -> MUST stay straight on its directional mainline (NO wesel switch!)
    const stateSoloStop = {
      ...state,
      routes: { ...state.routes, [stopRouteId]: stopRoute, [lsRouteId]: lsRoute },
      trainsets: {
        ...state.trainsets,
        [localId]: {
          ...state.trainsets[localId],
          routeId: stopRouteId,
          status: 'running' as const,
          currentSegmentIndex: stopIdx - 1,
          direction: 1 as const,
          segmentProgress: 0.78,
          lastStationId: prevStId,
          approachingPlatformTrack: null,
          fuelLiters: 2500,
        },
        [expressId]: { ...state.trainsets[expressId], status: 'parked' as const },
        [secondLocalId]: { ...state.trainsets[secondLocalId], status: 'parked' as const },
      },
    };
    const tickedSolo = tickSimulation(stateSoloStop, 5, 1_700_000_010_000, false).state;
    const soloTrack = tickedSolo.trainsets[localId].approachingPlatformTrack;
    expect(soloTrack).toBe(expectedMainTrack);
    expect(isPlatformTrackDiverging(soloTrack!, midDouble, midPlats)).toBe(false);

    // Case B: expressId (higher priority) is closing in behind localId on the same incoming segment
    // -> localId MUST divert via wesel onto a side platform (`peron samping`) so expressId can overtake on straight mainline!
    const stateOvertake = {
      ...stateSoloStop,
      trainsets: {
        ...stateSoloStop.trainsets,
        [expressId]: {
          ...state.trainsets[expressId],
          routeId: lsRouteId,
          status: 'running' as const,
          currentSegmentIndex: stopIdx - 1,
          direction: 1 as const,
          segmentProgress: 0.32,
          lastStationId: prevStId,
          approachingPlatformTrack: null,
          fuelLiters: 2500,
        },
      },
    };
    const tickedOvertake = tickSimulation(stateOvertake, 5, 1_700_000_015_000, false).state;
    const yieldSideTrack = tickedOvertake.trainsets[localId].approachingPlatformTrack;
    expect(yieldSideTrack).not.toBeNull();
    expect(isPlatformTrackDiverging(yieldSideTrack!, midDouble, midPlats)).toBe(true);

    // Case C: while localId is yielded on that side platform, expressId approaches midStId NON-STOP (LS)
    // -> expressId stays strictly on straight mainline (NO diverging wesel switch!)
    const statePass = {
      ...tickedOvertake,
      trainsets: {
        ...tickedOvertake.trainsets,
        [localId]: {
          ...tickedOvertake.trainsets[localId],
          status: 'boarding' as const,
          stablingLocation: 'station_platform' as const,
          lastStationId: midStId,
          assignedPlatformTrack: yieldSideTrack,
          approachingPlatformTrack: null,
          timerSimSec: 600,
        },
        [expressId]: {
          ...tickedOvertake.trainsets[expressId],
          routeId: lsRouteId,
          status: 'running' as const,
          currentSegmentIndex: stopIdx - 1,
          direction: 1 as const,
          segmentProgress: 0.78,
          lastStationId: prevStId,
          approachingPlatformTrack: null,
          fuelLiters: 2500,
        },
      },
    };
    const tickedPass = tickSimulation(statePass, 5, 1_700_000_020_000, false).state;
    const lsTrack = tickedPass.trainsets[expressId].approachingPlatformTrack;
    expect(lsTrack).toBe(expectedMainTrack);
    expect(isPlatformTrackDiverging(lsTrack!, midDouble, midPlats)).toBe(false);
    expect(lsTrack).not.toBe(yieldSideTrack);

    // Case D: Strict one-way double-track enforcement on a 2J double-track intermediate station:
    // If own-direction mainline is already occupied by a same-direction train, a second approaching train
    // MUST NEVER stop on the opposite-direction mainline (must hold at Home Signal instead!).
    if (midDouble) {
      const oppMain2J = getOpposingMainlineTrack(2, true, approachAxis)!;
      const ownMain2J = getStraightMainlineTrack(2, true, approachAxis);
      const stateOneWay = {
        ...stateSoloStop,
        stations: {
          ...stateSoloStop.stations,
          [midStId]: { ...stateSoloStop.stations[midStId], platformCount: 2 },
        },
        trainsets: {
          ...stateSoloStop.trainsets,
          [secondLocalId]: {
            ...state.trainsets[secondLocalId],
            routeId: stopRouteId,
            status: 'boarding' as const,
            stablingLocation: 'station_platform' as const,
            lastStationId: midStId,
            assignedPlatformTrack: ownMain2J,
            approachingPlatformTrack: null,
            timerSimSec: 300,
          },
          [localId]: {
            ...stateSoloStop.trainsets[localId],
            segmentProgress: 0.85,
            approachingPlatformTrack: null,
          },
        },
      };
      const tickedOneWay = tickSimulation(stateOneWay, 5, 1_700_000_025_000, false).state;
      // MUST NOT use opposite direction track `oppMain2J`!
      expect(tickedOneWay.trainsets[localId].approachingPlatformTrack).not.toBe(oppMain2J);
      expect(tickedOneWay.trainsets[localId].approachingPlatformTrack).toBeNull();
      expect(tickedOneWay.trainsets[localId].activeSignalAspect).toBe('red');
    }

    // Case E: Intercity KA Jarak Jauh (even Economy CC201 90 km/h!) ALWAYS outranks KRL Commuter (even CLI-225 120 km/h!):
    // KRL stopping at midStId with an Economy KA Jarak Jauh approaching behind MUST divert via wesel to side platform!
    const krlRouteId = `${routeId}_KRL`;
    const krlRoute = {
      ...stopRoute,
      id: krlRouteId,
      name: 'KRL Commuter Line',
      serviceType: 'commuter' as const,
    };
    const stateKrlYield = {
      ...stateSoloStop,
      routes: { ...stateSoloStop.routes, [krlRouteId]: krlRoute },
      trainsets: {
        ...stateSoloStop.trainsets,
        // Fast 120 km/h KRL CLI-225 ahead, stopping briefly at midStId
        [localId]: {
          ...state.trainsets[localId],
          name: 'KRL CLI-225',
          locoSpecId: 'KRL_CLI225_TC',
          carriageSpecIds: ['KRL_CLI225_M', 'KRL_CLI225_M', 'KRL_CLI225_M', 'KRL_CLI225_M'],
          routeId: krlRouteId,
          status: 'running' as const,
          currentSegmentIndex: stopIdx - 1,
          direction: 1 as const,
          segmentProgress: 0.78,
          lastStationId: prevStId,
          approachingPlatformTrack: null,
          fuelLiters: 0,
        },
        // Slower 90 km/h Ekonomi KA Jarak Jauh (CC201 + K3_STD) approaching behind on same corridor
        [secondLocalId]: {
          ...state.trainsets[secondLocalId],
          name: 'KA Ekonomi Jarak Jauh',
          locoSpecId: 'CC201',
          carriageSpecIds: ['K3_STD', 'K3_STD', 'K3_STD', 'P_POWER'],
          routeId: lsRouteId,
          status: 'running' as const,
          currentSegmentIndex: stopIdx - 1,
          direction: 1 as const,
          segmentProgress: 0.30,
          lastStationId: prevStId,
          approachingPlatformTrack: null,
          fuelLiters: 2500,
        },
        [expressId]: { ...state.trainsets[expressId], status: 'parked' as const },
      },
    };
    const tickedKrl = tickSimulation(stateKrlYield, 5, 1_700_000_030_000, false).state;
    const krlTrack = tickedKrl.trainsets[localId].approachingPlatformTrack;
    expect(krlTrack).not.toBeNull();
    // KRL MUST divert via wesel to a side platform to yield to the Ekonomi KA Jarak Jauh!
    expect(isPlatformTrackDiverging(krlTrack!, midDouble, midPlats)).toBe(true);
  });

  it('detects and automatically breaks bidirectional ANTRE BLOK <-> ANTRE PERON gridlock cycles without teleportation', () => {
    let { state, routeId } = setupCorridorGame();
    // Buy 3 more trainsets so we have 6 trains for a full 2-station bidirectional circular gridlock
    for (let i = 4; i <= 6; i++) {
      state = buyTrainsetAction(state, {
        name: `KA Gridlock ${i}`,
        livery: 'modern',
        locoSpecId: 'CC201',
        carriageSpecIds: ['K3_STD', 'K3_STD', 'P_POWER'],
      });
    }
    const allIds = Object.keys(state.trainsets);
    for (const tid of allIds.slice(3)) {
      state = assignTrainsetToRouteAction(
        state,
        tid,
        routeId,
        { slotId: 'out_1', direction: 1, tripNo: 1, departureMin: 360 },
        'manual',
        undefined,
        true
      );
    }

    const route = state.routes[routeId];
    const dtIdx = route.segmentIds.findIndex((sid, idx) => {
      if (idx === 0 || idx >= route.segmentIds.length - 1) return false;
      const seg = state.segments[sid];
      return Boolean(seg && seg.isDoubleTrack && getSegmentBlockCount(seg) === 1);
    });
    expect(dtIdx).toBeGreaterThan(0);
    const stA = route.stationIds[dtIdx];
    const stB = route.stationIds[dtIdx + 1];
    const segId = route.segmentIds[dtIdx];
    const [tA1, tA2, tMidBA, tB1, tB2, tMidAB] = allIds;

    // Construct the exact mutual deadlock cycle:
    // - stA (2 platforms): FULL with tA1 & tA2 both waiting to enter stA->stB (blocked by tMidAB!)
    // - tMidAB: stalled at 0.93 on stA->stB in ANTRE PERON waiting for a free platform at stB!
    // - stB (2 platforms): FULL with tB1 & tB2 both waiting to enter stB->stA (blocked by tMidBA!)
    // - tMidBA: stalled at 0.93 on stB->stA in ANTRE PERON waiting for a free platform at stA!
    state = {
      ...state,
      stations: {
        ...state.stations,
        [stA]: { ...state.stations[stA], platformCount: 2 },
        [stB]: { ...state.stations[stB], platformCount: 2 },
      },
      trainsets: {
        ...state.trainsets,
        [tA1]: {
          ...state.trainsets[tA1],
          status: 'waiting_signal',
          signalHoldReason: 'block_occupied',
          signalBlockedSegId: segId,
          signalStopProgress: null,
          stablingLocation: 'station_platform',
          lastStationId: stA,
          assignedPlatformTrack: 1,
          currentSegmentIndex: dtIdx,
          direction: 1,
          segmentProgress: 0,
          fuelLiters: 2500,
        },
        [tA2]: {
          ...state.trainsets[tA2],
          status: 'waiting_signal',
          signalHoldReason: 'block_occupied',
          signalBlockedSegId: segId,
          signalStopProgress: null,
          stablingLocation: 'station_platform',
          lastStationId: stA,
          assignedPlatformTrack: 2,
          currentSegmentIndex: dtIdx,
          direction: 1,
          segmentProgress: 0,
          fuelLiters: 2500,
        },
        [tMidAB]: {
          ...state.trainsets[tMidAB],
          status: 'waiting_signal',
          signalHoldReason: 'platform_queue',
          signalBlockedSegId: segId,
          signalStopProgress: 0.93,
          stablingLocation: 'on_track',
          lastStationId: stA,
          assignedPlatformTrack: null,
          approachingPlatformTrack: null,
          currentSegmentIndex: dtIdx,
          direction: 1,
          segmentProgress: 0.93,
          fuelLiters: 2500,
        },
        [tB1]: {
          ...state.trainsets[tB1],
          status: 'waiting_signal',
          signalHoldReason: 'block_occupied',
          signalBlockedSegId: segId,
          signalStopProgress: null,
          stablingLocation: 'station_platform',
          lastStationId: stB,
          assignedPlatformTrack: 1,
          currentSegmentIndex: dtIdx,
          direction: -1,
          segmentProgress: 0,
          fuelLiters: 2500,
        },
        [tB2]: {
          ...state.trainsets[tB2],
          status: 'waiting_signal',
          signalHoldReason: 'block_occupied',
          signalBlockedSegId: segId,
          signalStopProgress: null,
          stablingLocation: 'station_platform',
          lastStationId: stB,
          assignedPlatformTrack: 2,
          currentSegmentIndex: dtIdx,
          direction: -1,
          segmentProgress: 0,
          fuelLiters: 2500,
        },
        [tMidBA]: {
          ...state.trainsets[tMidBA],
          status: 'waiting_signal',
          signalHoldReason: 'platform_queue',
          signalBlockedSegId: segId,
          signalStopProgress: 0.93,
          stablingLocation: 'on_track',
          lastStationId: stB,
          assignedPlatformTrack: null,
          approachingPlatformTrack: null,
          currentSegmentIndex: dtIdx,
          direction: -1,
          segmentProgress: 0.93,
          fuelLiters: 2500,
        },
      },
    };

    // 1. Wait-For Graph detector MUST identify all 6 deadlocked trains!
    const initialOcc = buildLiveBlockOccupancy(state);
    const detected = detectDeadlockedTrains(state, initialOcc);
    expect(detected.size).toBe(6);

    // 2. Advance simulation ticks -> PPKA Deadlock Resolver clears stalled trains onto spare passing loops,
    //    unwinding the entire gridlock smoothly!
    let cur = state;
    for (let i = 0; i < 20; i++) {
      cur = tickSimulation(cur, 30, 1_700_000_020_000 + i * 1000, false).state;
    }
    const postOcc = buildLiveBlockOccupancy(cur);
    const remainingDeadlock = detectDeadlockedTrains(cur, postOcc);
    expect(remainingDeadlock.size).toBe(0);

    // Multiple previously deadlocked trains MUST have escaped waiting_signal and progressed (running, boarding, or reached terminus)!
    const movedCount = allIds.filter((id) => cur.trainsets[id].status !== 'waiting_signal').length;
    expect(movedCount).toBeGreaterThanOrEqual(2);
  });

  it('mitigates double-track BLB chain reactions via cross-platform fallback, wrong-line working, and manual PPKA controls', () => {
    let { state, routeId, expressId, localId, secondLocalId } = setupCorridorGame();
    const route = state.routes[routeId];
    const segIdx = 0;
    const segId = route.segmentIds[segIdx];
    const fromSt = route.stationIds[segIdx];
    const destStId = route.stationIds[segIdx + 1];

    // Configure 2-track double-track intermediate station (like Pondok Cina / Depok Baru on JAKK-BOO)
    state = {
      ...state,
      segments: {
        ...state.segments,
        [segId]: {
          ...state.segments[segId],
          isDoubleTrack: true,
        },
      },
      stations: {
        ...state.stations,
        [destStId]: {
          ...state.stations[destStId],
          platformCount: 2,
        },
      },
    };
    const axis = resolveApproachAxisSign(state, fromSt, destStId, 1);
    const ownMain = getStraightMainlineTrack(2, true, axis);
    const oppMain = getOpposingMainlineTrack(2, true, axis)!;

    // 1. BLB train occupies the ONLY southbound track (ownMain) at 2-track station ->
    //    trailing train MUST safely cross-admit onto free oppMain when no opposing train approaches!
    const blbAtStationState: GameState = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [localId]: {
          ...state.trainsets[localId],
          status: 'breakdown',
          blbAtStation: true,
          stablingLocation: 'station_platform',
          lastStationId: destStId,
          assignedPlatformTrack: ownMain,
        },
        [expressId]: {
          ...state.trainsets[expressId],
          status: 'running',
          currentSegmentIndex: segIdx,
          direction: 1,
          segmentProgress: 0.88,
          lastStationId: fromSt,
        },
        [secondLocalId]: {
          ...state.trainsets[secondLocalId],
          status: 'parked',
          stablingLocation: 'depot',
          assignedPlatformTrack: null,
        },
      },
    };
    const fallbackTrack = allocateSmartStationPlatformTrack(
      blbAtStationState,
      blbAtStationState.trainsets,
      blbAtStationState.stations[destStId],
      blbAtStationState.trainsets[expressId],
      route,
      axis,
      segId,
      true,
      false,
      false
    );
    expect(fallbackTrack).toBe(oppMain);

    // 2. Manual PPKA track switch MUST allow shifting a station BLB (`blbAtStation`) off the mainline onto a free track!
    const shiftedBlb = switchTrainPlatformTrackAction(blbAtStationState, localId, oppMain);
    expect(shiftedBlb.trainsets[localId].assignedPlatformTrack).toBe(oppMain);

    // 3. Manual PPKA track pull MUST release a mid-track `platform_queue` train directly onto a chosen free track!
    const queuedState: GameState = {
      ...blbAtStationState,
      trainsets: {
        ...blbAtStationState.trainsets,
        [expressId]: {
          ...blbAtStationState.trainsets[expressId],
          status: 'waiting_signal',
          signalHoldReason: 'platform_queue',
          signalStopProgress: 0.93,
          segmentProgress: 0.93,
          approachingPlatformTrack: null,
        },
      },
    };
    const pulled = switchTrainPlatformTrackAction(queuedState, expressId, oppMain);
    expect(pulled.trainsets[expressId].status).toBe('running');
    expect(pulled.trainsets[expressId].approachingPlatformTrack).toBe(oppMain);
    expect(pulled.trainsets[expressId].signalStopProgress).toBeNull();

    // 4. Manual PPKA emergency release (Semboyan 6) unsticks waiting_signal train cleanly
    const released = ppkaEmergencyReleaseTrainAction(queuedState, expressId);
    expect(released.trainsets[expressId].status).toBe('running');
    expect(released.trainsets[expressId].activeSignalAspect).toBe('yellow');
    expect(released.trainsets[expressId].approachingPlatformTrack).not.toBeNull();

    // 5. Manual Short-Turn (Putar Balik) reverses travel direction cleanly
    const turned = shortTurnTrainAction(queuedState, expressId);
    expect(turned.trainsets[expressId].direction).toBe(-1);
    expect(turned.trainsets[expressId].status).toBe('running');
    expect(turned.trainsets[expressId].signalHoldReason).toBeUndefined();

    // 6. Manual emergency shunt to Depo works even for a waiting_signal train at a depot-capable hub
    const atOriginHeld: GameState = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [expressId]: {
          ...state.trainsets[expressId],
          status: 'waiting_signal',
          signalHoldReason: 'crossing',
          lastStationId: fromSt,
          stablingLocation: 'station_platform',
          assignedPlatformTrack: 1,
          signalStopProgress: null,
        },
      },
    };
    const shuntedDepot = shuntTrainBetweenDepotAndPlatformAction(atOriginHeld, expressId, 'depot');
    expect(shuntedDepot.trainsets[expressId].stablingLocation).toBe('depot');
    expect(shuntedDepot.trainsets[expressId].assignedPlatformTrack).toBeNull();
    expect(shuntedDepot.trainsets[expressId].status).toBe('waiting_schedule');

    // 7. Wrong-Line Single-Track Working: BLB sitting in block 0 of double-track allows trailing train at station starter
    //    to bypass via clear opposing lane instead of locking in `blb_block` forever!
    const blbBlock0State: GameState = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [localId]: {
          ...state.trainsets[localId],
          status: 'breakdown',
          blbAtStation: false,
          currentSegmentIndex: segIdx,
          direction: 1,
          segmentProgress: 0.12,
          lastStationId: fromSt,
        },
        [expressId]: {
          ...state.trainsets[expressId],
          status: 'boarding',
          currentSegmentIndex: segIdx,
          direction: 1,
          segmentProgress: 0,
          timerSimSec: 1,
          lastStationId: fromSt,
          assignedPlatformTrack: 1,
          fuelLiters: 2500,
        },
        [secondLocalId]: {
          ...state.trainsets[secondLocalId],
          status: 'parked',
          stablingLocation: 'depot',
        },
      },
    };
    const afterWrongLine = tickSimulation(blbBlock0State, 15, 1_700_000_050_000, false).state;
    expect(afterWrongLine.trainsets[expressId].status).toBe('running');
  });
});
