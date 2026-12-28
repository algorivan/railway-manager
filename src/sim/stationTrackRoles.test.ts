import { afterEach, describe, expect, it } from 'vitest';
import { resolveStationLayoutConfig } from '../game/stationLayoutConfig';
import { wouldCauseSingleTrackDeadlock } from './blockSignaling';
import { getRecommendedFares } from './economy';
import {
  allocateSmartStationPlatformTrack,
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  getStationPlatformCount,
  isDoubleTrackStation,
  resolveStationPlatformPolicy,
  switchTrainPlatformTrackAction,
  tickSimulation,
} from './engine';
import { getStationBoardingTrackCount } from './facilities';
import { createEmptyMapOverrideBundle, getActiveMapOverrides, setActiveMapOverrides } from './mapOverrides';
import {
  STATION_RELIEF_TRACKS,
  STATION_STABLING_TRACKS,
  getStationNonBoardingTracks,
  getStationStablingTracks,
  isStationTrackRole,
} from './stationTrackRoles';
import type { GameState, Trainset } from './types';

const defaultMap = getActiveMapOverrides();
afterEach(() => setActiveMapOverrides(defaultMap));

function makeGame(): GameState {
  const game = createNewGame(
    {
      name: 'Uji Stabling',
      code: 'US',
      primaryColor: '#184a8c',
      accentColor: '#f37021',
      tempoMode: 'realistic',
      startingHub: 'west',
      gameMode: 'sandbox',
      createdAtRealMs: 0,
    },
    1000,
    404
  );
  return buyFuelAction({ ...game, cash: 100_000_000_000, tutorialStep: 'done' }, 30_000);
}

/** One train between Yogyakarta (boarding tracks 1-5, stabling track 6) and Solo, waiting at Yogyakarta. */
function makeYogyakartaGame(waitSec: number): { game: GameState; trainId: string; routeId: string } {
  const fresh = makeGame();
  const unlocked: GameState = {
    ...fresh,
    stations: Object.fromEntries(Object.entries(fresh.stations).map(([id, s]) => [id, { ...s, unlocked: true }])),
    segments: Object.fromEntries(Object.entries(fresh.segments).map(([id, s]) => [id, { ...s, unlocked: true }])),
  };
  let game = createRouteAction(
    buyTrainsetAction(unlocked, {
      name: 'KA Uji',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    }),
    { name: 'Yogyakarta - Solo', fromId: 'YK', toId: 'SLO', fares: getRecommendedFares(60) }
  );
  const trainId = Object.keys(game.trainsets)[0];
  const routeId = Object.keys(game.routes)[0];
  game = assignTrainsetToRouteAction(game, trainId, routeId);
  return { game: withWaitingTrain(game, trainId, waitSec, 1), trainId, routeId };
}

function withWaitingTrain(game: GameState, trainId: string, waitSec: number, track: number): GameState {
  const train: Trainset = {
    ...game.trainsets[trainId],
    status: 'waiting_schedule',
    lastStationId: 'YK',
    direction: 1,
    currentSegmentIndex: 0,
    timerSimSec: waitSec,
    claimedDepartureSimSec: game.simTimeSec + waitSec,
    stablingLocation: 'station_platform',
    stagingStationId: null,
    assignedPlatformTrack: track,
  };
  return { ...game, trainsets: { ...game.trainsets, [trainId]: train } };
}

/** Trains that keep the given tracks of Yogyakarta busy. */
function occupyTracks(game: GameState, trainId: string, tracks: number[]): GameState {
  const trainsets = { ...game.trainsets };
  for (const track of tracks) {
    trainsets[`busy_${track}`] = {
      ...trainsets[trainId],
      id: `busy_${track}`,
      status: 'boarding',
      timerSimSec: 100_000,
      assignedPlatformTrack: track,
    };
  }
  return { ...game, trainsets };
}

describe('track roles of the big stations', () => {
  const stationIds = [
    ...['GMR', 'PSE', 'JAKK', 'TPK', 'JNG', 'THB', 'BKS', 'BOO', 'SI', 'TNG'],
    ...['BST', 'BD', 'YK', 'SLO', 'SMT', 'SGU', 'SBI', 'CLP'],
  ];

  it.each([
    ['default map', false],
    ['map without edits', true],
  ])('draws as many tracks in 2D as in 3D and only boarding tracks get a platform (%s)', (_, emptyMap) => {
    if (emptyMap) setActiveMapOverrides(createEmptyMapOverrideBundle());
    const game = makeGame();
    for (const id of stationIds) {
      const station = game.stations[id];
      const total = getStationPlatformCount(station);
      const layout = resolveStationLayoutConfig(station, isDoubleTrackStation(game, id), total);
      const tracks = layout.tracks.filter((t) => isStationTrackRole(t.role));
      const all = Array.from({ length: total }, (_unused, i) => i + 1);
      expect(tracks.map((t) => t.trackNo).sort((a, b) => a! - b!), id).toEqual(all);

      const stabling = tracks.filter((t) => t.role === 'stabling_siding').map((t) => t.trackNo!);
      expect(stabling.sort((a, b) => a - b), id).toEqual([...(STATION_STABLING_TRACKS[id] ?? [])]);

      const nonBoarding = [...(STATION_RELIEF_TRACKS[id] ?? []), ...stabling];
      const served = [...new Set(layout.platforms.flatMap((p) => p.servesTracks))].sort((a, b) => a - b);
      expect(served, id).toEqual(all.filter((t) => !nonBoarding.includes(t)));
      expect(getStationBoardingTrackCount(station), id).toBe(served.length);
    }
  });

  it('reads the roles of a layout drawn in the map editor instead of the built-in table', () => {
    setActiveMapOverrides({
      ...createEmptyMapOverrideBundle(),
      stationLayouts: {
        YK: {
          tracks: [
            { trackNo: 1, label: 'I', role: 'stabling_siding', slotIndex: -1.5, connectsAt: 'both' },
            { trackNo: 2, label: 'II', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
            { trackNo: 3, label: 'III', role: 'mainline', slotIndex: 0.5, connectsAt: 'both' },
            { trackNo: 4, label: 'IV', role: 'passing_loop', slotIndex: 1.5, connectsAt: 'both' },
          ],
          platforms: [
            { id: 'P1', kind: 'island', slotCenter: 0, widthFactor: 0.5, servesTracks: [2, 3] },
          ],
        },
      },
    });
    expect(getStationStablingTracks('YK')).toEqual([1]);
    expect(getStationNonBoardingTracks('YK')).toEqual([1, 4]);
  });
});

describe('trains and stabling tracks', () => {
  it('offers a stopping passenger train only tracks with a platform', () => {
    const { game, trainId, routeId } = makeYogyakartaGame(3600);
    const route = game.routes[routeId];
    const train = game.trainsets[trainId];
    const segment = route.segmentIds[0];
    const policy = resolveStationPlatformPolicy(game, game.stations.YK, train, route, 1, segment, true, true, true);
    expect(policy.preferredOrder).not.toContain(6);
    expect(policy.forbiddenTracks?.has(6)).toBe(true);

    const full = occupyTracks(game, trainId, [1, 2, 3, 4, 5]);
    const track = allocateSmartStationPlatformTrack(
      full, full.trainsets, full.stations.YK, { ...train, id: 'newcomer' }, route, 1, segment, true, true, true
    );
    expect(track).toBeNull();
  });

  it('parks a long wait on the stabling track and returns to a platform before departure', () => {
    const { game, trainId } = makeYogyakartaGame(5400);
    let g = tickSimulation(game, 60, 10_000, false).state;
    expect(g.trainsets[trainId].assignedPlatformTrack).toBe(6);

    const seen = new Set<number>();
    for (let minute = 0; minute < 100 && g.trainsets[trainId].status === 'waiting_schedule'; minute++) {
      const { claimedDepartureSimSec, assignedPlatformTrack } = g.trainsets[trainId];
      const remaining = claimedDepartureSimSec! - g.simTimeSec;
      if (remaining > 1800) expect(assignedPlatformTrack).toBe(6);
      else seen.add(assignedPlatformTrack!);
      g = tickSimulation(g, 60, 20_000 + minute, false).state;
    }
    expect(g.trainsets[trainId].status).toBe('running');
    expect(g.trainsets[trainId].departingPlatformTrack).toBeLessThanOrEqual(5);
    expect([...seen].every((track) => track >= 1 && track <= 5)).toBe(true);
  });

  it('keeps short waits at the platform', () => {
    const { game, trainId } = makeYogyakartaGame(2400);
    const g = tickSimulation(game, 60, 10_000, false).state;
    expect(g.trainsets[trainId].assignedPlatformTrack).toBe(1);
  });

  it('delays departure until a platform is free instead of boarding on the stabling track', () => {
    const { game, trainId } = makeYogyakartaGame(5400);
    let g = occupyTracks(withWaitingTrain(game, trainId, 120, 6), trainId, [1, 2, 3, 4, 5]);
    for (let i = 0; i < 10; i++) g = tickSimulation(g, 60, 10_000 + i, false).state;
    expect(g.trainsets[trainId].status).toBe('waiting_schedule');
    expect(g.trainsets[trainId].assignedPlatformTrack).toBe(6);

    const { busy_2: _left, ...others } = g.trainsets;
    g = tickSimulation({ ...g, trainsets: others }, 60, 20_000, false).state;
    expect(g.trainsets[trainId].assignedPlatformTrack).toBe(2);
    for (let i = 0; i < 2; i++) g = tickSimulation(g, 60, 30_000 + i, false).state;
    expect(g.trainsets[trainId].status).toBe('running');
    expect(g.trainsets[trainId].departingPlatformTrack).toBe(2);
  });

  it('lets the player move only idle trainsets onto a stabling track', () => {
    const { game, trainId } = makeYogyakartaGame(3600);
    const idle = switchTrainPlatformTrackAction(game, trainId, 6);
    expect(idle.trainsets[trainId].assignedPlatformTrack).toBe(6);
    const boarding = occupyTracks(game, trainId, [3]);
    expect(switchTrainPlatformTrackAction(boarding, 'busy_3', 6)).toBe(boarding);
  });

  it('counts a station as full when only stabling tracks are free', () => {
    const { game, trainId, routeId } = makeYogyakartaGame(3600);
    const segId = game.routes[routeId].segmentIds.at(-1)!;
    const segment = { ...game.segments[segId], isDoubleTrack: false };
    const single = { ...game, segments: { ...game.segments, [segId]: segment } };
    const neighbour = game.routes[routeId].stationIds.at(-2)!;
    // Solo has no stabling track, so give it one: tracks 1-5 busy leaves only track 6
    const layout = resolveStationLayoutConfig(game.stations.SLO, true, 6);
    setActiveMapOverrides({
      ...createEmptyMapOverrideBundle(),
      stationLayouts: {
        SLO: {
          tracks: layout.tracks.map((t) => (t.trackNo === 6 ? { ...t, role: 'stabling_siding' as const } : t)),
          platforms: layout.platforms,
        },
      },
    });
    const busy = occupyTracks(single, trainId, [1, 2, 3, 4, 5]);
    for (const track of [1, 2, 3, 4, 5]) {
      const last = game.routes[routeId].segmentIds.length - 1;
      Object.assign(busy.trainsets[`busy_${track}`], {
        lastStationId: 'SLO', status: 'waiting_signal', direction: -1, currentSegmentIndex: last,
      });
    }
    expect(wouldCauseSingleTrackDeadlock(busy, segId, neighbour, 'SLO', trainId)).not.toBeNull();
    setActiveMapOverrides(createEmptyMapOverrideBundle());
    expect(wouldCauseSingleTrackDeadlock(busy, segId, neighbour, 'SLO', trainId)).toBeNull();
  });
});
