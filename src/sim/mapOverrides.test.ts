import { afterEach, describe, expect, it } from 'vitest';
import { geoToIso, isoToGeo } from '../game/isoProjection';
import {
  buildStationEmplasemenLayout,
  getAlignedSegmentPolyline,
  getSegmentEndpointThroatAnchor,
  getStationSegmentThroatAcross,
  invalidateEmplasemenGeometryCaches,
} from '../game/stationEmplasemen2D';
import { resolveStationLayoutConfig } from '../game/stationLayoutConfig';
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
  addRouteToTrainsetRosterAction,
  allocateSmartStationPlatformTrack,
  assignTrainsetToRouteAction,
  buyTrainsetAction,
  createDefaultSchedule,
  createNewGame,
  createRouteAction,
  deleteRouteAction,
  findPathViaStation,
  findShortestRescuePath,
  findShortestUnlockedPath,
  getDefaultRouteStops,
  getPermanentPointSpeedLimit,
  getRouteSlotCoverageSummary,
  getRouteUnfulfilledSlotInfo,
  getSegmentPermanentEffectiveSpeedKmh,
  resolveStationPlatformPolicy,
  tickSimulation,
  updateRouteScheduleAction,
} from './engine';
import {
  getEffectiveKrlDepotCatalog,
  isKrlDepotStation,
  resolveEffectiveKrlDepotStation,
  stationHasMapDepot,
} from './facilities';
import {
  applyMapOverridesToGameState,
  buildCustomTrackSegment,
  canServiceStopAtStation,
  clearLocalDraftOverrides,
  clearMapOverridesBackup,
  createEmptyMapOverrideBundle,
  createStandaloneDepotNode,
  detachDepotToStandalone,
  eraseIllegalRouteLoops,
  evaluateStationTrackRoutingPolicy,
  hasAnyMapOverrides,
  hasIllegalRouteLoop,
  loadMapOverridesBackup,
  repairBrokenRoutesAndTrainsets,
  saveMapOverridesBackup,
  setActiveMapOverrides,
  splitSegmentWithNode,
  transferDepotFacility,
} from './mapOverrides';
import { compactGameState, expandGameState } from './stateCompact';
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

  it('creates standalone KRL/KAJJ Depots with auto-connected lead tracks, transfers & detaches Depots, and aligns per-platform throat splines straight', () => {
    const base = makeTestGame();
    const unlocked: typeof base = {
      ...base,
      stations: Object.fromEntries(
        Object.entries(base.stations).map(([k, s]) => [k, { ...s, unlocked: true }])
      ),
      segments: Object.fromEntries(
        Object.entries(base.segments).map(([k, seg]) => [k, { ...seg, unlocked: true }])
      ),
    };

    // 1. Standalone KRL Depo created with auto-connect to a mid-track segment (creates junction wesel + electrified lead track!)
    const segJngKld = unlocked.segments['SEG_JNG_KLD'];
    const stJng = unlocked.stations['JNG'];
    const stKld = unlocked.stations['KLD'];
    const resDepo = createStandaloneDepotNode({
      state: unlocked,
      bundle: createEmptyMapOverrideBundle(),
      geo: { lat: stJng.lat + 0.015, lng: stJng.lng + 0.02 },
      name: 'Depo KRL Cipinang',
      code: 'CPN',
      depotType: 'krl',
      sidingCount: 5,
      hasShed: true,
      autoConnectTarget: {
        kind: 'segment',
        segId: segJngKld.id,
        progress01: 0.45,
        geo: {
          lat: (stJng.lat + stKld.lat) * 0.5,
          lng: (stJng.lng + stKld.lng) * 0.5,
        },
      },
    });
    expect(resDepo.newDepot.isDepotOnly).toBe(true);
    expect(resDepo.newDepot.hasDepot).toBe(true);
    expect(resDepo.newDepot.depotType).toBe('krl');
    expect(resDepo.newDepot.dailyDemand).toBe(0);
    expect(canServiceStopAtStation(resDepo.newDepot, 'intercity')).toBe(false);
    expect(canServiceStopAtStation(resDepo.newDepot, 'commuter')).toBe(false);
    expect(resDepo.junctionNode?.isJunctionNode).toBe(true);
    expect(resDepo.leadSegment).not.toBeNull();
    expect(resDepo.leadSegment!.isElectrified).toBe(true);
    expect(resDepo.leadSegment!.maxSpeedKmh).toBe(50);

    // Custom KRL Depo is recognized across facilities & KRL catalog
    expect(isKrlDepotStation(resDepo.newDepot.id, resDepo.nextState.stations)).toBe(true);
    expect(
      getEffectiveKrlDepotCatalog(resDepo.nextState.stations).some(
        (d) => d.stationId === resDepo.newDepot.id
      )
    ).toBe(true);
    expect(
      resolveEffectiveKrlDepotStation(resDepo.nextState.stations, resDepo.newDepot.id, true)?.id
    ).toBe(resDepo.newDepot.id);

    // Pure standalone_depot layout: 0 passenger platforms + 5 depot_siding tracks!
    setActiveMapOverrides(resDepo.nextBundle, false);
    invalidateEmplasemenGeometryCaches();
    const depLayout = buildStationEmplasemenLayout(resDepo.nextState, resDepo.newDepot);
    expect(depLayout.variant).toBe('standalone_depot');
    expect(depLayout.platforms).toHaveLength(0);
    expect(depLayout.lanes.filter((l) => l.role === 'depot_siding')).toHaveLength(5);

    // 2. Detach integrated Depo JNG -> freely movable Standalone Depo + auto lead track + trainset migration!
    const parkedTrain: Trainset = {
      id: 'TS_JNG_1',
      code: 'KA 1',
      name: 'KA Uji JNG',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD'],
      routeId: null,
      status: 'parked',
      currentSegmentIndex: 0,
      segmentProgress: 0,
      direction: 1,
      fuelLiters: 2000,
      lastStationId: 'JNG',
      homeDepotId: 'JNG',
      stablingDepotStationId: 'JNG',
      stablingLocation: 'depot',
      timerSimSec: 0,
      condition: 100,
      totalKm: 0,
      breakdownFixCost: 0,
      tripsCompleted: 0,
      passengersOnboard: { economy: 0, executive: 0, luxury: 0 },
    };
    const stateWithTrain = {
      ...unlocked,
      trainsets: { ...unlocked.trainsets, [parkedTrain.id]: parkedTrain },
    };
    const detached = detachDepotToStandalone({
      state: stateWithTrain,
      bundle: createEmptyMapOverrideBundle(),
      sourceStationId: 'JNG',
    });
    expect(detached).not.toBeNull();
    expect(detached!.nextState.stations['JNG'].hasDepot).toBe(false);
    expect(detached!.newDepot.isDepotOnly).toBe(true);
    expect(detached!.leadSegment.fromId).toBe('JNG');
    expect(detached!.leadSegment.toId).toBe(detached!.newDepot.id);
    expect(detached!.nextState.trainsets[parkedTrain.id].homeDepotId).toBe(detached!.newDepot.id);
    expect(detached!.nextState.trainsets[parkedTrain.id].stablingDepotStationId).toBe(
      detached!.newDepot.id
    );
    expect(detached!.nextState.trainsets[parkedTrain.id].lastStationId).toBe(detached!.newDepot.id);

    // 3. Transfer Depo facility + parked trainsets cleanly from JNG -> BKS
    const transferred = transferDepotFacility({
      state: stateWithTrain,
      bundle: createEmptyMapOverrideBundle(),
      fromStationId: 'JNG',
      toStationId: 'BKS',
    });
    expect(transferred).not.toBeNull();
    expect(transferred!.nextState.stations['JNG'].hasDepot).toBe(false);
    expect(transferred!.nextState.stations['BKS'].hasDepot).toBe(true);
    expect(transferred!.nextState.trainsets[parkedTrain.id].homeDepotId).toBe('BKS');
    expect(transferred!.nextState.trainsets[parkedTrain.id].lastStationId).toBe('BKS');

    // 4. Per-platform throat anchor alignment on JAKK (`SEG_JAKK_JAY`):
    //    Interior start of aligned polyline stays collinear with Track XI-XII throat (ZERO diagonal kink to JAKK center!)
    setActiveMapOverrides(createEmptyMapOverrideBundle(), false);
    invalidateEmplasemenGeometryCaches();
    const segJakkJay = unlocked.segments['SEG_JAKK_JAY'];
    const jakkAnchor = getSegmentEndpointThroatAnchor(unlocked, segJakkJay, 'from');
    expect(jakkAnchor).not.toBeNull();
    expect(Math.abs(jakkAnchor!.across)).toBeGreaterThan(0.2);
    const alignedJakkJay = getAlignedSegmentPolyline(unlocked, segJakkJay);
    const p0 = alignedJakkJay.points[0];
    const pOpen0 = alignedJakkJay.openPts[0];
    // Lateral offset of p0 relative to JAKK axis must match pOpen0 (collinear along platform, NOT 0 center!)
    const latP0 =
      -(p0.x - jakkAnchor!.layout.center.x) * jakkAnchor!.layout.sinA +
      (p0.y - jakkAnchor!.layout.center.y) * jakkAnchor!.layout.cosA;
    const latOpen0 =
      -(pOpen0.x - jakkAnchor!.layout.center.x) * jakkAnchor!.layout.sinA +
      (pOpen0.y - jakkAnchor!.layout.center.y) * jakkAnchor!.layout.cosA;
    expect(Math.abs(latP0 - latOpen0)).toBeLessThan(0.02);
  });

  it('auto-repairs broken routes & frozen trains after deleting/rebuilding a split track, and honors Layer 3 incoming+outgoing segment & junction-lookahead rules', () => {
    const base = makeTestGame();
    const unlocked = {
      ...base,
      stations: Object.fromEntries(
        Object.entries(base.stations).map(([id, st]) => [id, { ...st, unlocked: true }])
      ),
      segments: Object.fromEntries(
        Object.entries(base.segments).map(([id, seg]) => [
          id,
          { ...seg, unlocked: true, isElectrified: true },
        ])
      ),
    };

    // Build a realistic KRL route CKR -> BKS -> JNG and an Intercity route GMR -> BKS -> CKR
    let st = createRouteAction(unlocked, {
      name: 'KRL CKR-JNG',
      fromId: 'CKR',
      toId: 'JNG',
      fares: { economy: 5000, executive: 5000, luxury: 5000 },
      serviceType: 'commuter',
    });
    const krlRouteId = Object.keys(st.routes)[0];
    const krlRoute = st.routes[krlRouteId];
    const bksSegIdx = krlRoute.segmentIds.indexOf('SEG_BKS_BKST');
    expect(bksSegIdx).toBeGreaterThanOrEqual(0);

    // Simulate legacy broken state: route still references old deleted split SEG_BKS_BKST_B_321 / JNC_BKS_BKST_321 / SEG_BKS_BKST_A_321
    const brokenStations = [
      ...krlRoute.stationIds.slice(0, bksSegIdx + 1),
      'JNC_BKS_BKST_321',
      ...krlRoute.stationIds.slice(bksSegIdx + 1),
    ];
    const brokenSegs = [
      ...krlRoute.segmentIds.slice(0, bksSegIdx),
      'SEG_BKS_BKST_B_321',
      'SEG_BKS_BKST_A_321',
      ...krlRoute.segmentIds.slice(bksSegIdx + 1),
    ];
    const brokenTrain: Trainset = {
      id: 'TS_STUCK_BKS',
      code: 'KRL-06',
      name: 'KRL Stuck BKS',
      livery: 'modern',
      locoSpecId: 'KRL_JR205',
      carriageSpecIds: ['K3_KRL_JR205'],
      routeId: krlRouteId,
      status: 'boarding',
      currentSegmentIndex: bksSegIdx + 1, // SEG_BKS_BKST_A_321 (missing!)
      segmentProgress: 0,
      direction: -1, // departing BKS -> JNC -> BKST
      fuelLiters: 0,
      lastStationId: 'BKS',
      homeDepotId: 'MRI',
      stablingLocation: 'station_platform',
      assignedPlatformTrack: 6,
      timerSimSec: 15,
      condition: 100,
      totalKm: 0,
      breakdownFixCost: 0,
      tripsCompleted: 0,
      passengersOnboard: { economy: 0, executive: 0, luxury: 0 },
    };
    const brokenTrainAtBkst: Trainset = {
      ...brokenTrain,
      id: 'TS_STUCK_BKST',
      code: 'KRL-05',
      name: 'KRL Stuck BKST',
      status: 'running',
      currentSegmentIndex: bksSegIdx, // SEG_BKS_BKST_B_321 (missing!)
      direction: 1, // departing BKST -> JNC -> BKS
      lastStationId: 'BKST',
      timerSimSec: 0,
    };

    // Build replacement override bundle: SEG_BKS_BKST deleted, replaced by BKST -> JNC_BKST_BKS_254 -> BKS
    const bundle = createEmptyMapOverrideBundle();
    bundle.deletedSegmentIds.push('SEG_BKS_BKST');
    const jncNode: Station = {
      id: 'JNC_BKST_BKS_254',
      code: 'W254',
      name: 'Wesel BKST–BKS',
      daop: 'Jakarta I',
      stationClass: 'kecil',
      lat: -6.23717,
      lng: 107.01204,
      isMajorHub: false,
      hasDepot: false,
      platformLengthM: 220,
      platformCount: 2,
      maxPlatformCount: 2,
      dailyDemand: 0,
      terrain: 'urban',
      unlocked: true,
      isJunctionNode: true,
      stationPolicy: {
        allowedPassThrough: ['intercity', 'commuter', 'freight'],
        allowedStopping: [],
      },
    };
    bundle.newStations[jncNode.id] = jncNode;
    const segA = buildCustomTrackSegment({
      id: 'SEG_CUSTOM_BKST_BKS_87456_A_254',
      fromSt: unlocked.stations['BKST'],
      toSt: jncNode,
      waypoints: [],
      isDoubleTrack: true,
      isElectrified: true,
      maxSpeedKmh: 100,
    });
    const segB = buildCustomTrackSegment({
      id: 'SEG_CUSTOM_BKST_BKS_87456_B_254',
      fromSt: jncNode,
      toSt: unlocked.stations['BKS'],
      waypoints: [],
      isDoubleTrack: true,
      isElectrified: true,
      maxSpeedKmh: 100,
    });
    bundle.newSegments[segA.id] = segA;
    bundle.newSegments[segB.id] = segB;
    // Configure the exact Layer 3 BKS routing rules (including incoming segment + nextStationId BKST & stale SEG_BKS_BKST!)
    bundle.stationLayouts['BKS'] = {
      trackRoutingRules: [
        {
          id: 'RULE_KRL_EAST',
          label: 'KRL J7-J8',
          serviceType: 'commuter',
          stopMode: 'any',
          preferredTracks: [7, 8],
          forbiddenTracks: [],
          segmentId: 'SEG_KRJ_BKS',
          nextStationId: 'BKST',
        },
        {
          id: 'RULE_KRL_WEST',
          label: 'KRL J5-J6',
          serviceType: 'commuter',
          stopMode: 'any',
          preferredTracks: [5, 6],
          forbiddenTracks: [],
          segmentId: 'SEG_BKS_BKST', // stale deleted segment ID!
          nextStationId: 'KRJ',
        },
        {
          id: 'RULE_KAJJ_EAST_LS',
          label: 'KAJJ LS Timur',
          serviceType: 'all',
          stopMode: 'any',
          preferredTracks: [3],
          forbiddenTracks: [],
          segmentId: 'SEG_KRJ_BKS',
          nextStationId: 'JNC_BKST_BKS_254',
        },
        {
          id: 'RULE_KAJJ_EAST_STOP',
          label: 'KAJJ Stop Timur',
          serviceType: 'all',
          stopMode: 'stopping',
          preferredTracks: [4],
          forbiddenTracks: [],
          segmentId: 'SEG_KRJ_BKS',
          nextStationId: 'JNC_BKST_BKS_254',
        },
        {
          id: 'RULE_KAJJ_WEST_LS',
          label: 'KAJJ LS Barat',
          serviceType: 'all',
          stopMode: 'any',
          preferredTracks: [2],
          forbiddenTracks: [],
          segmentId: segB.id,
          nextStationId: 'KRJ',
        },
        {
          id: 'RULE_KAJJ_WEST_STOP',
          label: 'KAJJ Stop Barat',
          serviceType: 'all',
          stopMode: 'stopping',
          preferredTracks: [1],
          forbiddenTracks: [],
          segmentId: segB.id,
          nextStationId: 'KRJ',
        },
      ],
    };

    setActiveMapOverrides(bundle, false);
    const brokenState = {
      ...st,
      routes: {
        ...st.routes,
        [krlRouteId]: {
          ...krlRoute,
          stationIds: brokenStations,
          segmentIds: brokenSegs,
        },
      },
      trainsets: {
        ...st.trainsets,
        [brokenTrain.id]: brokenTrain,
        [brokenTrainAtBkst.id]: brokenTrainAtBkst,
      },
    };

    // 1. applyMapOverridesToGameState automatically repairs the broken route & remaps frozen trains!
    const healed = applyMapOverridesToGameState(brokenState, bundle);
    const healedRoute = healed.routes[krlRouteId];
    expect(healedRoute.segmentIds).not.toContain('SEG_BKS_BKST_A_321');
    expect(healedRoute.segmentIds).not.toContain('SEG_BKS_BKST_B_321');
    expect(healedRoute.segmentIds).toContain(segA.id);
    expect(healedRoute.segmentIds).toContain(segB.id);
    expect(healedRoute.stationIds).toContain('JNC_BKST_BKS_254');

    // Every segment of healedRoute must exist in healed.segments!
    for (const sid of healedRoute.segmentIds) {
      expect(healed.segments[sid]).toBeDefined();
    }

    // Frozen trains MUST immediately advance when stepped!
    const stepped = tickSimulation(healed, 30, Date.now(), false);
    expect(stepped.state.trainsets[brokenTrainAtBkst.id].segmentProgress).toBeGreaterThan(0);
    // Boarding train at BKS had timerSimSec=15, so after 30s it departs onto segB!
    expect(stepped.state.trainsets[brokenTrain.id].status).toBe('running');
    expect(stepped.state.trainsets[brokenTrain.id].segmentProgress).toBeGreaterThan(0);

    // 2. Verify all 6 Layer 3 BKS routing rules match properly (incomingSegId + junction lookahead + stale seg fallback!)
    const bksSt = healed.stations['BKS'];
    const krlEast = resolveStationPlatformPolicy(
      healed,
      bksSt,
      { locoSpecId: 'KRL_JR205' },
      { serviceType: 'commuter', stationIds: ['KRJ', 'BKS', 'JNC_BKST_BKS_254', 'BKST'] },
      1,
      segB.id, // outgoing
      true,
      false,
      false,
      'JNC_BKST_BKS_254',
      'SEG_KRJ_BKS', // incoming
      'BKST'
    );
    // The rule names VII and VIII, but VIII is a stabling track without a platform
    expect(krlEast.preferredOrder).toEqual([7]);

    const krlWest = resolveStationPlatformPolicy(
      healed,
      bksSt,
      { locoSpecId: 'KRL_JR205' },
      { serviceType: 'commuter', stationIds: ['BKST', 'JNC_BKST_BKS_254', 'BKS', 'KRJ'] },
      -1,
      'SEG_KRJ_BKS', // outgoing
      true,
      false,
      false,
      'KRJ',
      segB.id, // incoming
      'KRJ'
    );
    expect(krlWest.preferredOrder.slice(0, 2)).toEqual([5, 6]);

    const kajjEastStop = resolveStationPlatformPolicy(
      healed,
      bksSt,
      { locoSpecId: 'CC206' },
      { serviceType: 'passenger', stationIds: ['KRJ', 'BKS', 'JNC_BKST_BKS_254', 'BKST'] },
      1,
      segB.id,
      true,
      false,
      false,
      'JNC_BKST_BKS_254',
      'SEG_KRJ_BKS',
      'BKST'
    );
    expect(kajjEastStop.preferredOrder[0]).toBe(4);

    const kajjEastLs = resolveStationPlatformPolicy(
      healed,
      bksSt,
      { locoSpecId: 'CC206' },
      { serviceType: 'passenger', stationIds: ['KRJ', 'BKS', 'JNC_BKST_BKS_254', 'BKST'] },
      1,
      segB.id,
      false,
      false,
      false,
      'JNC_BKST_BKS_254',
      'SEG_KRJ_BKS',
      'BKST'
    );
    expect(kajjEastLs.preferredOrder[0]).toBe(3);

    const kajjWestStop = resolveStationPlatformPolicy(
      healed,
      bksSt,
      { locoSpecId: 'CC206' },
      { serviceType: 'passenger', stationIds: ['BKST', 'JNC_BKST_BKS_254', 'BKS', 'KRJ'] },
      -1,
      'SEG_KRJ_BKS',
      true,
      false,
      false,
      'KRJ',
      segB.id,
      'KRJ'
    );
    expect(kajjWestStop.preferredOrder[0]).toBe(1);

    const kajjWestLs = resolveStationPlatformPolicy(
      healed,
      bksSt,
      { locoSpecId: 'CC206' },
      { serviceType: 'passenger', stationIds: ['BKST', 'JNC_BKST_BKS_254', 'BKS', 'KRJ'] },
      -1,
      'SEG_KRJ_BKS',
      false,
      false,
      false,
      'KRJ',
      segB.id,
      'KRJ'
    );
    expect(kajjWestLs.preferredOrder[0]).toBe(2);

    // Explicitly verify direct repairBrokenRoutesAndTrainsets idempotency (no-op on healthy state)
    expect(repairBrokenRoutesAndTrainsets(healed)).toBe(healed);
  });

  it('strictly prioritizes User Layer 3 policies without spilling into other services/directions and prevents DDT bidirectional platform deadlocks', () => {
    const base = makeTestGame();
    const unlocked = {
      ...base,
      stations: Object.fromEntries(
        Object.entries(base.stations).map(([id, st]) => [id, { ...st, unlocked: true }])
      ),
      segments: Object.fromEntries(
        Object.entries(base.segments).map(([id, seg]) => [
          id,
          { ...seg, unlocked: true, isElectrified: true },
        ])
      ),
    };

    const bundle = createEmptyMapOverrideBundle();
    // User configures strict BKS Layer 3 rules: KRL West -> [5, 6], KAJJ East -> [3, 4], plus a custom override at GMR giving KRL Track 1!
    bundle.stationLayouts['BKS'] = {
      trackRoutingRules: [
        {
          id: 'R_KRL_W',
          label: 'KRL J5-J6',
          serviceType: 'commuter',
          stopMode: 'any',
          preferredTracks: [5, 6],
          forbiddenTracks: [],
          segmentId: 'SEG_BKS_BKST',
          nextStationId: 'KRJ',
        },
        {
          id: 'R_KAJJ_E_LS',
          label: 'KAJJ LS J3',
          serviceType: 'intercity',
          stopMode: 'any',
          preferredTracks: [3],
          forbiddenTracks: [],
          segmentId: 'SEG_KRJ_BKS',
          nextStationId: 'BKST',
        },
        {
          id: 'R_KAJJ_E_STOP',
          label: 'KAJJ Stop J4',
          serviceType: 'intercity',
          stopMode: 'stopping',
          preferredTracks: [4],
          forbiddenTracks: [],
          segmentId: 'SEG_KRJ_BKS',
          nextStationId: 'BKST',
        },
      ],
    };
    // Explicit user override putting KRL onto BKS Track 2 when heading East (must override built-in getStationHardForbiddenTracks!)
    bundle.stationLayouts['CKR'] = {
      trackRoutingRules: [
        {
          id: 'R_CKR_USER_KRL_J2',
          label: 'User Custom KRL -> J2',
          serviceType: 'commuter',
          stopMode: 'any',
          preferredTracks: [2],
          forbiddenTracks: [],
        },
      ],
    };
    // Empty unfinished rule on MRI & unfiltered catch-all rule on BKST must NOT break directional safety
    bundle.stationLayouts['MRI'] = {
      trackRoutingRules: [
        {
          id: 'R_EMPTY',
          label: 'Empty Rule',
          serviceType: 'all',
          stopMode: 'any',
          preferredTracks: [],
          forbiddenTracks: [],
        },
      ],
    };
    setActiveMapOverrides(bundle, false);

    const makeKrl = (id: string, stationId: string, trk: number | null): Trainset => ({
      id,
      code: id,
      name: id,
      livery: 'modern',
      locoSpecId: 'KRL_JR205',
      carriageSpecIds: ['K3_KRL_JR205'],
      routeId: 'R_TEST',
      status: 'waiting_signal',
      currentSegmentIndex: 0,
      segmentProgress: 0,
      direction: -1,
      fuelLiters: 0,
      lastStationId: stationId,
      homeDepotId: 'MRI',
      stablingLocation: trk ? 'station_platform' : 'on_track',
      assignedPlatformTrack: trk,
      timerSimSec: 0,
      condition: 100,
      totalKm: 0,
      breakdownFixCost: 0,
      tripsCompleted: 0,
      passengersOnboard: { economy: 0, executive: 0, luxury: 0 },
    });

    // 1. BKS tracks 5 & 6 both occupied by Westbound KRL -> 3rd Westbound KRL MUST NOT spill into KAJJ tracks 1..4 or Eastbound 7..8!
    const trainsetsBks: Record<string, Trainset> = {
      K1: makeKrl('K1', 'BKS', 5),
      K2: makeKrl('K2', 'BKS', 6),
      K3: makeKrl('K3', 'BKST', null),
    };
    const krlWestTrack = allocateSmartStationPlatformTrack(
      unlocked,
      trainsetsBks,
      unlocked.stations['BKS'],
      trainsetsBks.K3,
      { serviceType: 'commuter', stationIds: ['BKST', 'BKS', 'KRJ'] },
      -1,
      'SEG_KRJ_BKS',
      true,
      false,
      false,
      undefined,
      null,
      'KRJ',
      false,
      true,
      'SEG_BKS_BKST',
      'KRJ'
    );
    expect(krlWestTrack).toBeNull();

    // Meanwhile KAJJ Eastbound stopping still gets its exact merged user policy order [4, 3]!
    const kajjPol = resolveStationPlatformPolicy(
      unlocked,
      unlocked.stations['BKS'],
      { locoSpecId: 'CC206' },
      { serviceType: 'passenger', stationIds: ['KRJ', 'BKS', 'BKST'] },
      1,
      'SEG_BKS_BKST',
      true,
      false,
      false,
      'BKST',
      'SEG_KRJ_BKS',
      'BKST'
    );
    expect(kajjPol.preferredOrder).toEqual([4, 3]);
    expect(kajjPol.isStrictUserPolicy).toBe(true);
    expect(kajjPol.forbiddenTracks?.has(1)).toBe(true);
    expect(kajjPol.forbiddenTracks?.has(5)).toBe(true);

    // 2. Explicit user policy putting KRL onto CKR Track 2 MUST override built-in hard KRL zone restriction (5..8)!
    const krlCkrTrack = allocateSmartStationPlatformTrack(
      unlocked,
      {},
      unlocked.stations['CKR'],
      trainsetsBks.K3,
      { serviceType: 'commuter', stationIds: ['MTM', 'CKR'] },
      1,
      'SEG_MTM_CKR',
      true,
      false,
      true,
      undefined,
      null,
      undefined,
      false,
      false,
      'SEG_MTM_CKR'
    );
    expect(krlCkrTrack).toBe(2);

    // 3. DDT small station (CUK): when Eastbound KRL Track 4 is occupied, 2nd Eastbound KRL MUST NOT invade Westbound Track 3!
    const trainsetsCuk: Record<string, Trainset> = {
      E1: makeKrl('E1', 'CUK', 4),
      E2: makeKrl('E2', 'KLDB', null),
    };
    const cukEastTrack = allocateSmartStationPlatformTrack(
      unlocked,
      trainsetsCuk,
      unlocked.stations['CUK'],
      trainsetsCuk.E2,
      { serviceType: 'commuter', stationIds: ['KLDB', 'CUK', 'KRJ'] },
      1,
      'SEG_CUK_KRJ',
      true,
      false,
      false,
      undefined,
      null,
      'KRJ',
      false,
      true, // even under prolonged queue, NEVER invade opposing Track 3 without BLB!
      'SEG_KLDB_CUK',
      'KRJ'
    );
    expect(cukEastTrack).toBeNull();
  });

  it('preserves Manggarai upper-deck segment attachment on split, enforces upper-deck track policies (J7-J10), and builds double-track standalone depots', () => {
    const base = makeTestGame();
    const unlocked = {
      ...base,
      stations: Object.fromEntries(
        Object.entries(base.stations).map(([id, st]) => [id, { ...st, unlocked: true }])
      ),
      segments: Object.fromEntries(
        Object.entries(base.segments).map(([id, seg]) => [
          id,
          { ...seg, unlocked: true, isElectrified: true },
        ])
      ),
    };

    try {
      clearLocalDraftOverrides();

      // 1. Splitting SEG_CKI_MRI automatically keeps the MRI-incident split segment attached to MRI upperDeck!
      const splitRes = splitSegmentWithNode({
        state: unlocked,
        bundle: createEmptyMapOverrideBundle(),
        segId: 'SEG_CKI_MRI',
        progress01: 0.5,
        geo: { lat: -6.204, lng: 106.845 },
        nodeKind: 'junction',
      });
      expect(splitRes).not.toBeNull();
      const mriUpperSegs = splitRes!.nextBundle.stationLayouts.MRI?.upperDeck?.segmentIds ?? [];
      expect(mriUpperSegs).toContain(splitRes!.segB.id);
      expect(mriUpperSegs).toContain('SEG_MRI_TEB');
      expect(mriUpperSegs).not.toContain('SEG_CKI_MRI');

      // 2. Layer 3 policy detects & enforces per-track allowedServices on Manggarai Upper Deck tracks J7-J10!
      const policyBundle = createEmptyMapOverrideBundle();
      policyBundle.stationLayouts.MRI = {
        upperDeck: {
          tracks: [
            { trackNo: 7, label: 'L1', role: 'passing_loop', slotIndex: -1.5, connectsAt: 'both', allowedServices: ['commuter'] },
            { trackNo: 8, label: 'L2', role: 'mainline', slotIndex: -0.5, connectsAt: 'both', allowedServices: ['commuter'] },
            { trackNo: 9, label: 'L3', role: 'mainline', slotIndex: 0.5, connectsAt: 'both', allowedServices: ['commuter'] },
            { trackNo: 10, label: 'L4', role: 'passing_loop', slotIndex: 1.5, connectsAt: 'both', allowedServices: ['commuter'] },
          ],
        },
        trackRoutingRules: [
          {
            id: 'R_MRI_BOGOR_L2',
            label: 'KRL Bogor Lt.2',
            serviceType: 'commuter',
            stopMode: 'any',
            preferredTracks: [7, 8],
            forbiddenTracks: [9, 10],
          },
        ],
      };
      const krlEval = evaluateStationTrackRoutingPolicy({
        stationId: 'MRI',
        serviceCategory: 'commuter',
        travelAxisSign: 1,
        isStopping: true,
        totalPlatforms: 10,
        overrides: policyBundle,
      });
      expect(krlEval?.preferredOrder).toEqual([7, 8]);
      expect(krlEval?.forbiddenTracks?.has(9)).toBe(true);
      expect(krlEval?.forbiddenTracks?.has(10)).toBe(true);

      const kajjEval = evaluateStationTrackRoutingPolicy({
        stationId: 'MRI',
        serviceCategory: 'intercity',
        travelAxisSign: 1,
        isStopping: true,
        totalPlatforms: 10,
        overrides: policyBundle,
      });
      expect(kajjEval?.forbiddenTracks?.has(7)).toBe(true);
      expect(kajjEval?.forbiddenTracks?.has(10)).toBe(true);

      // 3. Standalone Depo with double-track lead resolves to 2 mainlines (L1, L2) + crossover + 5 depot tracks (D1..D5)!
      const depRes = createStandaloneDepotNode({
        state: unlocked,
        bundle: createEmptyMapOverrideBundle(),
        geo: { lat: -6.142, lng: 106.824 },
        name: 'Depo Double Test',
        code: 'DJKT',
        depotType: 'mixed',
        sidingCount: 5,
        hasShed: true,
        connectEnd: 'left',
        isDoubleTrackLead: true,
        autoConnectTarget: { kind: 'station', stationId: 'JAKK' },
      });
      expect(depRes.leadSegment?.isDoubleTrack).toBe(true);
      expect(depRes.nextBundle.stationLayouts[depRes.newDepot.id]?.depotMainlineMode).toBe('double');
      setActiveMapOverrides(depRes.nextBundle, false);
      const depCfg = resolveStationLayoutConfig(depRes.newDepot, true, 2, 0);
      expect(depCfg.variant).toBe('standalone_depot');
      expect(depCfg.mainlineCount).toBe(2);
      expect(depCfg.tracks.filter((t) => t.role === 'mainline').map((t) => t.label)).toEqual(['L1', 'L2']);
      expect(depCfg.tracks.filter((t) => t.role === 'depot_siding')).toHaveLength(5);
      expect(depCfg.wesels.filter((w) => w.kind === 'depot_lead')).toHaveLength(5);
      expect(depCfg.wesels.some((w) => w.kind === 'scissor_upper')).toBe(true);
    } finally {
      clearLocalDraftOverrides();
    }
  });

  it('embeds Track Editor overrides inside per-slot compactGameState/expandGameState and preserves auto-backups across resets', () => {
    const base = makeTestGame();
    const unlocked = {
      ...base,
      stations: Object.fromEntries(
        Object.entries(base.stations).map(([id, st]) => [id, { ...st, unlocked: true }])
      ),
      segments: Object.fromEntries(
        Object.entries(base.segments).map(([id, seg]) => [id, { ...seg, unlocked: true }])
      ),
    };

    try {
      clearLocalDraftOverrides();
      clearMapOverridesBackup();

      const depRes = createStandaloneDepotNode({
        state: unlocked,
        bundle: createEmptyMapOverrideBundle(),
        geo: { lat: -6.142, lng: 106.824 },
        name: 'Depo Slot 3 Test',
        code: 'DS3',
        depotType: 'krl',
        sidingCount: 4,
        hasShed: true,
        connectEnd: 'left',
        isDoubleTrackLead: true,
        autoConnectTarget: { kind: 'station', stationId: 'JAKK' },
      });
      depRes.nextBundle.stationLayouts.MRI = {
        upperDeck: { gambirGroundRamp: false },
      };
      setActiveMapOverrides(depRes.nextBundle, false);
      expect(hasAnyMapOverrides(depRes.nextBundle)).toBe(true);
      expect(hasAnyMapOverrides(createEmptyMapOverrideBundle())).toBe(false);

      // Save into compacted slot snapshot (same path used by local slots & Firebase Cloud Save!)
      const compacted = compactGameState(depRes.nextState);
      expect(compacted.__mapOverrides).toBeDefined();
      expect(compacted.__mapOverrides!.newStations[depRes.newDepot.id]).toBeDefined();
      expect(compacted.__mapOverrides!.stationLayouts.MRI?.upperDeck?.gambirGroundRamp).toBe(false);

      // Simulate accidental Reset wiping global active overrides!
      clearLocalDraftOverrides();
      expect(hasAnyMapOverrides(createEmptyMapOverrideBundle())).toBe(false);

      // Expanding the saved slot STILL restores the embedded overrides, standalone depot, lead segment & MRI layout!
      const restored = expandGameState(JSON.parse(JSON.stringify(compacted)));
      expect(restored).not.toBeNull();
      expect(restored!.embeddedMapOverrides?.newStations[depRes.newDepot.id]).toBeDefined();
      expect(restored!.embeddedMapOverrides?.stationLayouts.MRI?.upperDeck?.gambirGroundRamp).toBe(false);
      expect(restored!.stations[depRes.newDepot.id]?.isDepotOnly).toBe(true);
      expect(restored!.segments[depRes.leadSegment!.id]?.isDoubleTrack).toBe(true);

      // Verify auto-backup guard refuses to overwrite a valid backup with an empty bundle
      const lsMap = new Map<string, string>();
      const origLs = globalThis.localStorage;
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
          getItem: (k: string) => lsMap.get(k) ?? null,
          setItem: (k: string, v: string) => lsMap.set(k, v),
          removeItem: (k: string) => lsMap.delete(k),
        },
      });
      try {
        expect(saveMapOverridesBackup(depRes.nextBundle)).toBe(true);
        // Trying to save an empty bundle must NOT erase the good backup!
        expect(saveMapOverridesBackup(createEmptyMapOverrideBundle())).toBe(false);
        const loadedBackup = loadMapOverridesBackup();
        expect(loadedBackup?.newStations[depRes.newDepot.id]).toBeDefined();
        expect(loadedBackup?.stationLayouts.MRI?.upperDeck?.gambirGroundRamp).toBe(false);
      } finally {
        Object.defineProperty(globalThis, 'localStorage', {
          configurable: true,
          value: origLs,
        });
      }
    } finally {
      clearLocalDraftOverrides();
      clearMapOverridesBackup();
    }
  });

  it('eliminates looping routes, builds shortest via & circular MRI-MRI via KPB round trips, enforces JAKK dedicated MRI-GMR tracks, and counts idle roster fleet coverage accurately', () => {
    const base = makeTestGame();
    let unlocked = {
      ...base,
      cash: 1e12,
      stations: Object.fromEntries(
        Object.entries(base.stations).map(([id, st]) => [id, { ...st, unlocked: true }])
      ),
      segments: Object.fromEntries(
        Object.entries(base.segments).map(([id, seg]) => [
          id,
          { ...seg, unlocked: true, isElectrified: true },
        ])
      ),
    };

    // 1. SEG_JAKK_AK is removed (JAKK no longer connects directly to AK/DU/THB);
    //    JAKK <-> MRI via GMR uses dedicated Tracks 10–12 (forbidding 1–9), while SEG_JAKK_KPB routes
    //    (even if reaching MRI via PSE/JNG) stay strictly on Tracks 1–9 (forbidding 10–12)!
    expect(unlocked.segments['SEG_JAKK_AK']).toBeUndefined();
    const jakkToMri = findPathViaStation(unlocked, 'JAKK', 'GMR', 'MRI', 'commuter');
    expect(jakkToMri).not.toBeNull();
    expect(jakkToMri!.stationIds[0]).toBe('JAKK');
    expect(jakkToMri!.stationIds[jakkToMri!.stationIds.length - 1]).toBe('MRI');
    expect(jakkToMri!.stationIds).toContain('GMR');
    expect(new Set(jakkToMri!.stationIds).size).toBe(jakkToMri!.stationIds.length);

    const jakkPol = resolveStationPlatformPolicy(
      unlocked,
      unlocked.stations.JAKK,
      { locoSpecId: 'KRL_205_TC' },
      { serviceType: 'commuter', stationIds: jakkToMri!.stationIds },
      1,
      'SEG_JAKK_JAY',
      true,
      false,
      true
    );
    expect(jakkPol.preferredOrder).toEqual([11, 12, 10]);
    expect(jakkPol.forbiddenTracks?.has(1)).toBe(true);
    expect(jakkPol.forbiddenTracks?.has(9)).toBe(true);

    const jakkPsePol = resolveStationPlatformPolicy(
      unlocked,
      unlocked.stations.JAKK,
      { locoSpecId: 'CC206' },
      { serviceType: 'passenger', stationIds: ['JAKK', 'KPB', 'PSE', 'JNG', 'MRI'] },
      1,
      'SEG_JAKK_KPB',
      true,
      false,
      true
    );
    expect(jakkPsePol.preferredOrder.slice(0, 2)).toEqual([4, 5]);
    expect(jakkPsePol.forbiddenTracks?.has(10)).toBe(true);
    expect(jakkPsePol.forbiddenTracks?.has(11)).toBe(true);
    expect(jakkPsePol.forbiddenTracks?.has(12)).toBe(true);

    // 2. Circular Round-Trip: MRI -> MRI via KPB builds a valid loop with zero immediate U-turns!
    const mriLoop = findPathViaStation(unlocked, 'MRI', 'KPB', 'MRI', 'commuter');
    expect(mriLoop).not.toBeNull();
    expect(mriLoop!.stationIds[0]).toBe('MRI');
    expect(mriLoop!.stationIds[mriLoop!.stationIds.length - 1]).toBe('MRI');
    expect(mriLoop!.stationIds).toContain('KPB');
    expect(mriLoop!.stationIds).toContain('THB');
    expect(hasIllegalRouteLoop(mriLoop!.stationIds, mriLoop!.segmentIds)).toBe(false);

    // 3. Auto-heal a corrupted looping point-to-point route (like PSE -> GST -> KMT -> GST -> PSE -> ... -> MRI -> MTR -> MRI -> TEB)
    const dirtyStations = ['PSE', 'GST', 'KMT', 'GST', 'PSE', 'GST', 'KMT', 'POK', 'JNG', 'MTR', 'MRI', 'MTR', 'MRI', 'TEB'];
    const dirtySegments = [
      'SEG_PSE_GST',
      'SEG_GST_KMT',
      'SEG_GST_KMT',
      'SEG_PSE_GST',
      'SEG_PSE_GST',
      'SEG_GST_KMT',
      'SEG_KMT_POK',
      'SEG_POK_JNG',
      'SEG_MTR_JNG',
      'SEG_MRI_MTR',
      'SEG_MRI_MTR',
      'SEG_MRI_MTR',
      'SEG_MRI_TEB',
    ];
    expect(hasIllegalRouteLoop(dirtyStations, dirtySegments)).toBe(true);
    const cleaned = eraseIllegalRouteLoops(dirtyStations, dirtySegments);
    expect(cleaned.erased).toBe(true);
    expect(cleaned.stationIds).toEqual(['PSE', 'GST', 'KMT', 'POK', 'JNG', 'MTR', 'MRI', 'TEB']);
    expect(hasIllegalRouteLoop(cleaned.stationIds, cleaned.segmentIds)).toBe(false);

    const dirtyState = {
      ...unlocked,
      routes: {
        ...unlocked.routes,
        R_LOOP_DIRTY: {
          id: 'R_LOOP_DIRTY',
          name: 'KA Uji Looping',
          color: '#0284c7',
          serviceType: 'passenger' as const,
          stationIds: dirtyStations,
          segmentIds: dirtySegments,
          stopStationIds: ['PSE', 'MRI', 'TEB'],
          totalDistanceKm: 40,
          fares: { economy: 10000, executive: 20000, luxury: 30000 },
          localFares: {},
          schedule: createDefaultSchedule(12),
          turnaroundMin: 20,
          active: true,
          psoContractId: null,
          totalRevenue: 0,
          totalPassengers: 0,
        },
      },
    };
    const healedState = repairBrokenRoutesAndTrainsets(dirtyState);
    expect(healedState.routes.R_LOOP_DIRTY.stationIds).toEqual([
      'PSE',
      'GST',
      'KMT',
      'POK',
      'JNG',
      'MTR',
      'MRI',
      'TEB',
    ]);

    // 4. Idle-rotation fleet allocation: when idle trainsets cover all slots of a secondary route,
    //    both `remainingTrainsetsNeeded === 0` and `hasUnfulfilledNeed === false` (even when train is actively running its secondary route!)
    let gIdle = createRouteAction(unlocked, {
      name: 'KA Utama GMR-BD',
      fromId: 'GMR',
      toId: 'BD',
      fares: { economy: 80000, executive: 150000, luxury: 250000 },
    });
    const rMainId = Object.keys(gIdle.routes).find((id) => gIdle.routes[id].name === 'KA Utama GMR-BD')!;
    gIdle = updateRouteScheduleAction(gIdle, rMainId, {
      ...gIdle.routes[rMainId].schedule,
      configured: true,
      tripsPerDay: 1,
      firstDepartureMin: 18 * 60,
      returnDepartureMin: 23 * 60,
      headwayMin: 360,
    });

    gIdle = createRouteAction(gIdle, {
      name: 'KA Idle GMR-BKS',
      fromId: 'GMR',
      toId: 'BKS',
      fares: { economy: 25000, executive: 45000, luxury: 75000 },
    });
    const rSecId = Object.keys(gIdle.routes).find((id) => gIdle.routes[id].name === 'KA Idle GMR-BKS')!;
    gIdle = updateRouteScheduleAction(gIdle, rSecId, {
      ...gIdle.routes[rSecId].schedule,
      configured: true,
      tripsPerDay: 1,
      firstDepartureMin: 9 * 60,
      returnDepartureMin: 10 * 60 + 30,
      headwayMin: 240,
    });

    gIdle = buyTrainsetAction(gIdle, {
      name: 'TS Idle Test',
      livery: 'stainless',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_GEN2', 'K1_GEN2', 'K1_GEN2', 'P_POWER'],
    });
    const tsId = Object.keys(gIdle.trainsets).find((id) => gIdle.trainsets[id].name === 'TS Idle Test')!;
    gIdle = assignTrainsetToRouteAction(gIdle, tsId, rMainId, 'origin');
    gIdle = addRouteToTrainsetRosterAction(gIdle, tsId, rSecId);

    // Check while resting on primary route
    const covResting = getRouteSlotCoverageSummary(gIdle, rSecId);
    const needResting = getRouteUnfulfilledSlotInfo(gIdle, rSecId);
    expect(covResting.remainingTrainsetsNeeded).toBe(0);
    expect(covResting.uncoveredSlotIds).toHaveLength(0);
    expect(needResting.hasUnfulfilledNeed).toBe(false);

    // Check while train is actively running the secondary route (ts.routeId === rSecId)
    const gRunningSec = {
      ...gIdle,
      trainsets: {
        ...gIdle.trainsets,
        [tsId]: {
          ...gIdle.trainsets[tsId],
          routeId: rSecId,
          status: 'running' as const,
          assignedSlotId: 'out_1',
        },
      },
    };
    const covMainWhileSecActive = getRouteSlotCoverageSummary(gRunningSec, rMainId);
    const covSecWhileSecActive = getRouteSlotCoverageSummary(gRunningSec, rSecId);
    expect(covMainWhileSecActive.remainingTrainsetsNeeded).toBe(0);
    expect(covSecWhileSecActive.remainingTrainsetsNeeded).toBe(0);

    // 5. Deleting a KRL route MUST preserve every assigned KRL trainset intact, cleanly parked in its KRL Depo!
    let gKrl = createRouteAction(unlocked, {
      name: 'KRL Uji Hapus',
      fromId: 'JAKK',
      toId: 'MRI',
      viaId: 'GMR',
      serviceType: 'commuter',
      fares: { economy: 3000, executive: 3000, luxury: 3000 },
    });
    const krlRouteId = Object.keys(gKrl.routes).find((id) => gKrl.routes[id].name === 'KRL Uji Hapus')!;
    expect(krlRouteId).toBeDefined();
    gKrl = buyTrainsetAction(gKrl, {
      name: 'KRL 01 Uji',
      livery: 'modern',
      locoSpecId: 'KRL_205_TC',
      carriageSpecIds: ['KRL_205_M', 'KRL_205_M', 'KRL_205_M'],
      krlDepotStationId: 'BKD',
    });
    const krlTsId = Object.keys(gKrl.trainsets).find((id) => gKrl.trainsets[id].name === 'KRL 01 Uji')!;
    gKrl = assignTrainsetToRouteAction(gKrl, krlTsId, krlRouteId, 'origin');
    // Simulate mid-run on an intermediate non-depot station (`JAY`) with active shunt/track lock
    gKrl = {
      ...gKrl,
      trainsets: {
        ...gKrl.trainsets,
        [krlTsId]: {
          ...gKrl.trainsets[krlTsId],
          status: 'running',
          stablingLocation: 'on_track',
          lastStationId: 'JAY',
          assignedPlatformTrack: 11,
          approachingPlatformTrack: 3,
          activeShuntRun: {
            kind: 'station_to_depot',
            fromStationId: 'JAY',
            toStationId: 'BKD',
            pathStationIds: ['JAY', 'MRI', 'BKD'],
            pathSegmentIds: ['SEG_CKI_MRI', 'SEG_MRI_BKD'],
            currentPathIndex: 0,
            segmentProgress: 0.4,
            speedKmh: 45,
          },
        },
      },
    };
    const afterDelKrl = deleteRouteAction(gKrl, krlRouteId);
    expect(afterDelKrl.routes[krlRouteId]).toBeUndefined();
    const parkedKrl = afterDelKrl.trainsets[krlTsId];
    expect(parkedKrl).toBeDefined();
    expect(parkedKrl.routeId).toBeNull();
    expect(parkedKrl.assignedRouteIds).toEqual([]);
    expect(parkedKrl.status).toBe('parked');
    expect(parkedKrl.stablingLocation).toBe('depot');
    expect(parkedKrl.lastStationId).toBe('BKD');
    expect(parkedKrl.stablingDepotStationId).toBe('BKD');
    expect(parkedKrl.activeShuntRun).toBeNull();
    expect(parkedKrl.pendingTransition).toBeNull();
    expect(parkedKrl.assignedPlatformTrack).toBeNull();
    expect(parkedKrl.approachingPlatformTrack).toBeNull();
  });
});
