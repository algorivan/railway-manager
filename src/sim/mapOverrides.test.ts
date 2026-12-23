import { afterEach, describe, expect, it } from 'vitest';
import { geoToIso, isoToGeo } from '../game/isoProjection';
import {
  buildStationEmplasemenLayout,
  getStationSegmentThroatAcross,
  invalidateEmplasemenGeometryCaches,
} from '../game/stationEmplasemen2D';
import { getSegmentPolyline, invalidateTrackSplineCache } from '../game/trackSpline';
import {
  computeNetworkSignalSnapshot,
  getBlockDirectionKey,
  getBlockProgressBoundsForSegment,
  getProgressBlockIndexForSegment,
  getSegmentBlockBoundaries,
  getSegmentBlockCount,
} from './blockSignaling';
import {
  createDefaultSchedule,
  createNewGame,
  createRouteAction,
  findShortestRescuePath,
  findShortestUnlockedPath,
  getDefaultRouteStops,
  getPermanentPointSpeedLimit,
  getSegmentPermanentEffectiveSpeedKmh,
  resolveStationPlatformPolicy,
  updateRouteScheduleAction,
} from './engine';
import { stationHasMapDepot } from './facilities';
import {
  applyMapOverridesToGameState,
  buildCustomTrackSegment,
  createEmptyMapOverrideBundle,
  setActiveMapOverrides,
  splitSegmentWithNode,
} from './mapOverrides';
import type { Station, TrackSegment, Trainset } from './types';

function makeTestGame() {
  return createNewGame({
    name: 'PT Kereta Uji',
    code: 'UJI',
    primaryColor: '#0284c7',
    accentColor: '#0ea5e9',
    startingHub: 'west',
    tempoMode: 'easy',
    gameMode: 'sandbox',
    createdAtRealMs: Date.now(),
  });
}

function makeDummyTrainset(id: string, routeId: string, lastStationId: string): Trainset {
  return {
    id,
    code: 'KA 1',
    name: 'KA Uji 1',
    livery: 'modern',
    locoSpecId: 'CC206',
    carriageSpecIds: ['K1_NEWGEN', 'K1_NEWGEN', 'M1_STD'],
    homeDepotId: lastStationId,
    condition: 100,
    status: 'running',
    routeId,
    direction: 1,
    currentSegmentIndex: 0,
    segmentProgress: 0.75,
    timerSimSec: 0,
    totalKm: 0,
    passengersOnboard: { economy: 0, executive: 120, luxury: 0 },
    lastStationId,
    breakdownFixCost: 0,
    tripsCompleted: 0,
    fuelLiters: 2500,
  };
}

function makeDummyRoute(
  id: string,
  name: string,
  fromId: string,
  toId: string,
  seg: TrackSegment
) {
  return {
    id,
    name,
    color: '#0ea5e9',
    serviceType: 'intercity' as const,
    stationIds: [fromId, toId],
    stopStationIds: [fromId, toId],
    segmentIds: [seg.id],
    totalDistanceKm: seg.distanceKm,
    fares: { economy: 50000, executive: 100000, luxury: 180000 },
    localFares: {},
    turnaroundMin: 12,
    psoContractId: null,
    totalRevenue: 0,
    totalPassengers: 0,
    active: true,
    schedule: createDefaultSchedule(seg.distanceKm),
  };
}

afterEach(() => {
  setActiveMapOverrides(createEmptyMapOverrideBundle(), false);
  invalidateEmplasemenGeometryCaches();
});

describe('Track Editor — Inverse Projection, Split/Connect Tracks, Policies, Signals & Emplasemen', () => {
  it('geoToIso <-> isoToGeo round-trips accurately across Java coordinates', () => {
    const samples = [
      { lat: -6.1376, lng: 106.8146 }, // JAKK
      { lat: -6.2099, lng: 106.8502 }, // MRI
      { lat: -6.9126, lng: 107.6024 }, // BD
      { lat: -7.7892, lng: 110.3635 }, // YK
      { lat: -7.2654, lng: 112.7521 }, // SGU
      { lat: -8.2116, lng: 114.3712 }, // BWI
    ];
    for (const s of samples) {
      const iso = geoToIso(s.lat, s.lng);
      const back = isoToGeo(iso.x, iso.y);
      expect(Math.abs(back.lat - s.lat)).toBeLessThan(1e-4);
      expect(Math.abs(back.lng - s.lng)).toBeLessThan(1e-4);
    }
  });

  it('splits an existing segment with a pure junction node and rewrites active routes & trainsets cleanly', () => {
    const game = makeTestGame();
    const segId = Object.keys(game.segments).find((id) => {
      const seg = game.segments[id];
      return seg.unlocked && seg.distanceKm >= 3;
    });
    expect(segId).toBeTruthy();
    const targetSeg = game.segments[segId!];
    const fromSt = game.stations[targetSeg.fromId];
    const toSt = game.stations[targetSeg.toId];

    // Attach custom block signals & TASPAT speed zone to test proportional partitioning
    targetSeg.customBlockSignals = [
      { id: 'S_EARLY', progress01: 0.25, label: 'S1' },
      { id: 'S_LATE', progress01: 0.75, label: 'S2' },
    ];
    targetSeg.customSpeedZones = [
      { id: 'Z1', startFrac: 0.2, endFrac: 0.8, limitKmh: 45, label: 'TASPAT' },
    ];

    // Create a synthetic active route & running trainset on targetSeg
    game.routes['R_TEST'] = makeDummyRoute('R_TEST', 'KA Uji', fromSt.id, toSt.id, targetSeg);
    const testTrain = makeDummyTrainset('TS_TEST_1', 'R_TEST', fromSt.id);
    testTrain.segmentProgress = 0.75; // Beyond 0.50 split -> should remap to seg index 1 (~0.50)!
    game.trainsets[testTrain.id] = testTrain;

    const midGeo = {
      lat: (fromSt.lat + toSt.lat) * 0.5,
      lng: (fromSt.lng + toSt.lng) * 0.5,
    };

    const split = splitSegmentWithNode({
      state: game,
      bundle: createEmptyMapOverrideBundle(),
      segId: targetSeg.id,
      progress01: 0.5,
      geo: midGeo,
      nodeKind: 'junction',
    });

    expect(split).not.toBeNull();
    const { nextState, newNode, segA, segB } = split!;
    expect(newNode.isJunctionNode).toBe(true);
    expect(nextState.segments[targetSeg.id]).toBeUndefined();
    expect(nextState.segments[segA.id]).toBeDefined();
    expect(nextState.segments[segB.id]).toBeDefined();

    // Signal & TASPAT partitioning
    expect(segA.customBlockSignals?.length).toBe(1);
    expect(segB.customBlockSignals?.length).toBe(1);
    expect(segA.customSpeedZones?.length).toBe(1);
    expect(segB.customSpeedZones?.length).toBe(1);

    // Active route & trainset seamlessly rewritten
    const updatedRoute = nextState.routes['R_TEST'];
    expect(updatedRoute.stationIds).toEqual([fromSt.id, newNode.id, toSt.id]);
    expect(updatedRoute.segmentIds).toEqual([segA.id, segB.id]);
    const updatedTrain = nextState.trainsets[testTrain.id];
    expect(updatedTrain.currentSegmentIndex).toBe(1);
    expect(updatedTrain.segmentProgress).toBeCloseTo(0.5, 2);

    // Pure junction node has zero passenger platforms and is skipped in default stops
    const emp = buildStationEmplasemenLayout(nextState, newNode);
    expect(emp.platforms.length).toBe(0);
    const stops = getDefaultRouteStops(nextState, [fromSt.id, newNode.id, toSt.id], 'intercity');
    expect(stops).not.toContain(newNode.id);
  });

  it('connects two tracks directly via a platform-less connecting curve ("belokan jalur saja")', () => {
    const game = makeTestGame();
    for (const st of Object.values(game.stations)) st.unlocked = true;
    for (const seg of Object.values(game.segments)) seg.unlocked = true;

    const seg1 = game.segments['SEG_CKI_MRI'];
    const seg2 = game.segments['SEG_MRI_MTR'];
    expect(seg1 && seg2).toBeTruthy();

    const s1A = game.stations[seg1.fromId];
    const s1B = game.stations[seg1.toId];
    const split1 = splitSegmentWithNode({
      state: game,
      bundle: createEmptyMapOverrideBundle(),
      segId: seg1.id,
      progress01: 0.5,
      geo: { lat: (s1A.lat + s1B.lat) * 0.5, lng: (s1A.lng + s1B.lng) * 0.5 },
      nodeKind: 'junction',
    })!;
    const s2A = split1.nextState.stations[seg2.fromId];
    const s2B = split1.nextState.stations[seg2.toId];
    const split2 = splitSegmentWithNode({
      state: split1.nextState,
      bundle: split1.nextBundle,
      segId: seg2.id,
      progress01: 0.5,
      geo: { lat: (s2A.lat + s2B.lat) * 0.5, lng: (s2A.lng + s2B.lng) * 0.5 },
      nodeKind: 'junction',
    })!;

    // Build connecting chord between the two pure junction nodes
    const chord = buildCustomTrackSegment({
      fromSt: split1.newNode,
      toSt: split2.newNode,
      waypoints: [
        [
          (split1.newNode.lat + split2.newNode.lat) * 0.5 + 0.002,
          (split1.newNode.lng + split2.newNode.lng) * 0.5 + 0.002,
        ],
      ],
      isDoubleTrack: true,
      isElectrified: true,
      maxSpeedKmh: 70,
    });
    const finalState = {
      ...split2.nextState,
      segments: { ...split2.nextState.segments, [chord.id]: chord },
    };

    // Path from CKI to MTR can now traverse the new connecting chord directly bypassing MRI!
    const path = findShortestUnlockedPath(finalState, 'CKI', 'MTR', 'commuter');
    expect(path).not.toBeNull();
    expect(path!.segmentIds).toContain(chord.id);
    expect(path!.stationIds).not.toContain('MRI');
  });

  it('enforces Layer 1 Segment Access Policy (service & one-way) while keeping rescue units unobstructed', () => {
    const game = makeTestGame();
    const stA: Station = {
      id: 'TST_A',
      code: 'TSA',
      name: 'Tes A',
      daop: 'Jakarta I',
      stationClass: 'menengah',
      lat: -6.2,
      lng: 106.8,
      isMajorHub: false,
      hasDepot: false,
      platformLengthM: 260,
      platformCount: 3,
      dailyDemand: 5000,
      terrain: 'urban',
      unlocked: true,
    };
    const stB: Station = { ...stA, id: 'TST_B', code: 'TSB', name: 'Tes B', lng: 106.9 };
    const segAB: TrackSegment = buildCustomTrackSegment({
      id: 'SEG_TST_AB',
      fromSt: stA,
      toSt: stB,
      waypoints: [],
      isElectrified: true,
      accessPolicy: { allowedServices: ['commuter'], allowedDirection: 'AB' },
    });
    game.stations[stA.id] = stA;
    game.stations[stB.id] = stB;
    game.segments[segAB.id] = segAB;

    // Commuter allowed A -> B, blocked B -> A (one-way AB)
    expect(findShortestUnlockedPath(game, 'TST_A', 'TST_B', 'commuter')).not.toBeNull();
    expect(findShortestUnlockedPath(game, 'TST_B', 'TST_A', 'commuter')).toBeNull();
    // Intercity & Freight blocked in both directions
    expect(findShortestUnlockedPath(game, 'TST_A', 'TST_B', 'intercity')).toBeNull();
    expect(findShortestUnlockedPath(game, 'TST_A', 'TST_B', 'freight')).toBeNull();
    // Rescue NR unit ignores commercial service & direction policies so emergency recovery always succeeds!
    expect(findShortestRescuePath(game, 'TST_B', 'TST_A')).not.toBeNull();

    // createRouteAction rejects disallowed service type cleanly
    const failedCreate = createRouteAction(game, {
      name: 'KA Terlarang',
      serviceType: 'intercity',
      fromId: 'TST_A',
      toId: 'TST_B',
      fares: { economy: 50000, executive: 100000, luxury: 180000 },
    });
    expect(Object.keys(failedCreate.routes).length).toBe(Object.keys(game.routes).length);
  });

  it('enforces Layer 2 Station Policy (pass-through vs stopping) in route stops & schedule updates', () => {
    const game = makeTestGame();
    for (const st of Object.values(game.stations)) st.unlocked = true;
    for (const seg of Object.values(game.segments)) seg.unlocked = true;

    // Allow intercity to pass through CKI but forbid intercity from stopping (must become LS!)
    game.stations['CKI'].stationPolicy = {
      allowedPassThrough: ['intercity', 'commuter', 'freight'],
      allowedStopping: ['commuter'],
    };

    const stopsKajj = getDefaultRouteStops(game, ['GMR', 'CKI', 'MRI'], 'intercity');
    expect(stopsKajj).toEqual(['GMR', 'MRI']);

    const stopsKrl = getDefaultRouteStops(game, ['GMR', 'CKI', 'MRI'], 'commuter');
    expect(stopsKrl).toContain('CKI');

    // Attempt to force CKI into an intercity route schedule -> policy strips disallowed stop
    const withRoute = createRouteAction(game, {
      name: 'Argo Tes',
      serviceType: 'intercity',
      fromId: 'GMR',
      toId: 'MRI',
      fares: { economy: 50000, executive: 100000, luxury: 180000 },
    });
    const created = Object.values(withRoute.routes).find((r) => r.name === 'Argo Tes');
    expect(created).toBeDefined();
    const updated = updateRouteScheduleAction(
      withRoute,
      created!.id,
      created!.schedule,
      ['GMR', 'CKI', 'MRI']
    );
    expect(updated.routes[created!.id].stopStationIds).not.toContain('CKI');
  });

  it('enforces Layer 3 Emplasemen Track Routing Rules & per-track allowedServices', () => {
    const game = makeTestGame();
    const bundle = createEmptyMapOverrideBundle();
    bundle.stationLayouts['GMR'] = {
      tracks: [
        { trackNo: 1, label: 'I', role: 'mainline', slotIndex: -0.5, connectsAt: 'both', allowedServices: ['intercity'] },
        { trackNo: 2, label: 'II', role: 'mainline', slotIndex: 0.5, connectsAt: 'both', allowedServices: ['intercity'] },
        { trackNo: 3, label: 'III', role: 'passing_loop', slotIndex: -1.5, connectsAt: 'both', allowedServices: ['commuter'] },
        { trackNo: 4, label: 'IV', role: 'passing_loop', slotIndex: 1.5, connectsAt: 'both', allowedServices: ['intercity', 'freight'] },
      ],
      trackRoutingRules: [
        {
          id: 'R_KAJJ_GMR',
          label: 'KAJJ prioritas jalur 4 lalu 2, larang jalur 1',
          serviceType: 'intercity',
          stopMode: 'stopping',
          preferredTracks: [4, 2],
          forbiddenTracks: [1],
        },
      ],
    };
    setActiveMapOverrides(bundle, false);

    const policy = resolveStationPlatformPolicy(
      game,
      game.stations['GMR'],
      { locoSpecId: 'CC206' },
      { serviceType: 'intercity', stationIds: ['GMR', 'CKI', 'MRI'] },
      1,
      'SEG_GMR_CKI',
      true,
      false,
      true,
      'CKI'
    );
    expect(policy.preferredOrder).toEqual([4, 2]);
    expect(policy.forbiddenTracks?.has(1)).toBe(true);
    expect(policy.forbiddenTracks?.has(3)).toBe(true); // Track 3 only allows commuter!
  });

  it('integrates custom ABS block signals into block boundaries & live signal aspects', () => {
    const game = makeTestGame();
    const seg = game.segments['SEG_GMR_CKI'] ?? Object.values(game.segments)[0];
    seg.unlocked = true;
    seg.isDoubleTrack = false; // Even on a single-track short segment, custom ABS signals split blocks!
    seg.customBlockSignals = [
      { id: 'ABS_1', progress01: 0.3, label: 'S1' },
      { id: 'ABS_2', progress01: 0.7, label: 'S2' },
    ];

    expect(getSegmentBlockCount(seg)).toBe(3);
    expect(getSegmentBlockBoundaries(seg)).toEqual([0, 0.3, 0.7, 1]);
    expect(getProgressBlockIndexForSegment(seg, 0.1)).toBe(0);
    expect(getProgressBlockIndexForSegment(seg, 0.5)).toBe(1);
    expect(getProgressBlockIndexForSegment(seg, 0.85)).toBe(2);
    expect(getBlockProgressBoundsForSegment(seg, 1)).toEqual({ start: 0.3, end: 0.7 });

    // Place a running trainset in block 2 (0.8) -> boundary 2 (0.7) turns red, boundary 1 (0.3) turns yellow!
    const rId = 'R_SIG_TEST';
    game.routes[rId] = makeDummyRoute(rId, 'KA Sinyal', seg.fromId, seg.toId, seg);
    const ts = makeDummyTrainset('TS_SIG_1', rId, seg.fromId);
    ts.segmentProgress = 0.8;
    game.trainsets[ts.id] = ts;

    const snap = computeNetworkSignalSnapshot(game);
    const dirKey = getBlockDirectionKey(seg, seg.fromId, false);
    expect(snap.intermediateSignals.get(`${seg.id}:${dirKey}:2`)).toBe('red');
    expect(snap.intermediateSignals.get(`${seg.id}:${dirKey}:1`)).toBe('yellow');
  });

  it('enforces custom TASPAT speed zones & curve speed limits in engine speed calculation', () => {
    const game = makeTestGame();
    const fromSt = game.stations['GMR'];
    const toSt = game.stations['MRI'];
    const seg: TrackSegment = {
      id: 'SEG_SPD_TEST',
      fromId: 'GMR',
      toId: 'MRI',
      name: 'Tes Speed',
      distanceKm: 12,
      maxSpeedKmh: 120,
      isDoubleTrack: true,
      isElectrified: true,
      isInactive: false,
      unlocked: true,
      unlockCost: 0,
      doubleTrackCost: 0,
      electrificationCost: 0,
      grade: 'flat',
      waypoints: [],
      customSpeedZones: [{ id: 'Z_TASPAT', startFrac: 0.4, endFrac: 0.6, limitKmh: 35 }],
    };

    expect(getPermanentPointSpeedLimit(seg, fromSt, toSt, 0.2).effectiveLimitKmh).toBe(120);
    expect(getPermanentPointSpeedLimit(seg, fromSt, toSt, 0.5).effectiveLimitKmh).toBe(35);
    expect(getPermanentPointSpeedLimit(seg, fromSt, toSt, 0.8).effectiveLimitKmh).toBe(120);

    const effWithTaspat = getSegmentPermanentEffectiveSpeedKmh(seg, fromSt, toSt);
    expect(effWithTaspat).toBeLessThan(120);
    expect(effWithTaspat).toBeGreaterThan(35);
  });

  it('changes spline curvature with curveTension and builds custom Depo & adjustable platforms', () => {
    const game = makeTestGame();
    const seg = game.segments['SEG_MRI_TEB'] ?? Object.values(game.segments)[0];
    const fromSt = game.stations[seg.fromId];
    const toSt = game.stations[seg.toId];
    const wp: [number, number] = [
      (fromSt.lat + toSt.lat) * 0.5 + 0.015,
      (fromSt.lng + toSt.lng) * 0.5 - 0.012,
    ];

    invalidateTrackSplineCache();
    const polySharp = getSegmentPolyline(game, {
      ...seg,
      waypoints: [wp],
      preserveWaypoints: true,
      curveTension: 0.0,
    });
    invalidateTrackSplineCache();
    const polyWide = getSegmentPolyline(game, {
      ...seg,
      waypoints: [wp],
      preserveWaypoints: true,
      curveTension: 1.0,
    });
    // Mid-curve samples must differ measurably between tension 0.0 (sharp) and 1.0 (wide)
    const sampleA = polySharp.points[Math.floor(polySharp.points.length * 0.35)];
    const sampleB = polyWide.points[Math.floor(polyWide.points.length * 0.35)];
    expect(Math.hypot(sampleA.x - sampleB.x, sampleA.y - sampleB.y)).toBeGreaterThan(0.05);

    // Custom Depo + Adjustable Platform Sizing + Angle & Throat Override
    const bundle = createEmptyMapOverrideBundle();
    bundle.stations['GMR'] = { hasDepot: true };
    bundle.stationLayouts['GMR'] = {
      angleDegOverride: 25,
      throatAcrossBySegId: { SEG_GMR_CKI: 0.54 },
      integratedDepot: {
        label: 'Depo Khusus GMR',
        connectEnd: 'right',
        sidingLabels: ['D1', 'D2', 'D3', 'D4'],
        side: 'bottom',
        hasShed: true,
      },
      platforms: [
        {
          id: 'P_ADJ',
          kind: 'island',
          slotCenter: 0,
          widthFactor: 0.72,
          lengthFactor: 0.55,
          alongOffset: 0.25,
          servesTracks: [1, 2],
        },
      ],
    };
    setActiveMapOverrides(bundle, false);
    const patched = applyMapOverridesToGameState(game, bundle);
    expect(stationHasMapDepot(patched.stations['GMR'])).toBe(true);

    const layout = buildStationEmplasemenLayout(patched, patched.stations['GMR']);
    expect(layout.angle).toBeCloseTo((25 * Math.PI) / 180, 4);
    expect(getStationSegmentThroatAcross(layout, 'SEG_GMR_CKI')).toBeCloseTo(0.54, 4);
    const depLanes = layout.lanes.filter((l) => l.role === 'depot_siding');
    expect(depLanes.length).toBe(4);
    expect(layout.platforms.length).toBe(1);
    expect(layout.platforms[0].alongCenter).toBeCloseTo(0.25 * layout.platformHalfLen, 4);
    expect(layout.platforms[0].halfLen).toBeCloseTo(0.55 * layout.platformHalfLen, 4);
  });
});
