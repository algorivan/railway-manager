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
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  cheatAddCashAction,
  createNewGame,
  createRouteAction,
  getPreferredPlatformOrder,
  getStationPlatformCount,
  isDoubleTrackStation,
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

  it('keeps non-stop pass-through (LS) trains on straight mainlines and routes stopping/yielding trains to side platforms (peron samping)', () => {
    // 1. Unit assertions on getPreferredPlatformOrder & isPlatformTrackDiverging across all layouts
    for (const cfg of [
      { count: 3, dbl: true },
      { count: 4, dbl: true },
      { count: 6, dbl: true },
      { count: 2, dbl: false },
      { count: 3, dbl: false },
    ]) {
      for (const dir of [1, -1] as const) {
        const lsOrder = getPreferredPlatformOrder(cfg.count, cfg.dbl, dir, true);
        const stopOrder = getPreferredPlatformOrder(cfg.count, cfg.dbl, dir, false);
        // Non-stop pass-through MUST pick a straight mainline first (NO wesel switch!)
        expect(isPlatformTrackDiverging(lsOrder[0], cfg.dbl, cfg.count)).toBe(false);
        // Stopping / yielding for crossing or overtake MUST pick a side platform first (peron samping!)
        expect(isPlatformTrackDiverging(stopOrder[0], cfg.dbl, cfg.count)).toBe(true);
      }
    }

    // 2. Full simulation tick test:
    //    - localId stops at an intermediate 3J+ station -> routed onto a diverging side platform (peron samping)!
    //    - expressId passes straight through (LS) the exact same station -> stays strictly on straight mainline!
    let { state, routeId, expressId, localId, secondLocalId } = setupCorridorGame();
    const baseRoute = state.routes[routeId];
    // Find an intermediate station with >= 3 platforms
    const stopIdx = baseRoute.stationIds.findIndex((sid, idx) => {
      if (idx === 0 || idx === baseRoute.stationIds.length - 1) return false;
      const st = state.stations[sid];
      return st && getStationPlatformCount(st) >= 3;
    });
    expect(stopIdx).toBeGreaterThan(0);
    const midStId = baseRoute.stationIds[stopIdx];
    const prevStId = baseRoute.stationIds[stopIdx - 1];
    const midSt = state.stations[midStId];
    const midPlats = getStationPlatformCount(midSt);
    const midDouble = isDoubleTrackStation(state, midStId);

    // Create a second non-stop express route over the same corridor that SKIPS midStId (LS!)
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
      name: 'Lokal Berhenti Peron Samping',
      stopStationIds: [
        baseRoute.stationIds[0],
        midStId,
        baseRoute.stationIds[baseRoute.stationIds.length - 1],
      ],
    };

    // Case A: localId approaches midStId where it STOPS -> MUST reserve a diverging side platform!
    const stateStop = {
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
    const tickedStop = tickSimulation(stateStop, 5, 1_700_000_010_000, false).state;
    const stopTrack = tickedStop.trainsets[localId].approachingPlatformTrack;
    expect(stopTrack).not.toBeNull();
    expect(isPlatformTrackDiverging(stopTrack!, midDouble, midPlats)).toBe(true);

    // Case B: while localId is parked/boarding on that side platform, expressId approaches midStId NON-STOP (LS)
    // -> MUST stay on straight mainline (NO diverging wesel switch!)!
    const statePass = {
      ...tickedStop,
      trainsets: {
        ...tickedStop.trainsets,
        [localId]: {
          ...tickedStop.trainsets[localId],
          status: 'boarding' as const,
          stablingLocation: 'station_platform' as const,
          lastStationId: midStId,
          assignedPlatformTrack: stopTrack,
          approachingPlatformTrack: null,
          timerSimSec: 600,
        },
        [expressId]: {
          ...tickedStop.trainsets[expressId],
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
    expect(lsTrack).not.toBeNull();
    expect(isPlatformTrackDiverging(lsTrack!, midDouble, midPlats)).toBe(false);
    expect(lsTrack).not.toBe(stopTrack);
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

    // At least one previously blocked station train MUST have departed and progressed!
    const movedCount = allIds.filter(
      (id) => cur.trainsets[id].status === 'running' || cur.trainsets[id].status === 'boarding'
    ).length;
    expect(movedCount).toBeGreaterThanOrEqual(2);
  });
});
