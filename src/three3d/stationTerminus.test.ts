import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createNewGame } from '../sim/engine';
import type { GameState, Route, Trainset } from '../sim/types';
import { groupTracksByLevel } from './elevatedDeck3D';
import { computeStationLiveTrains } from './liveTrainSync';
import { MANGGARAI_UPPER_DECK_Y } from './manggaraiStation';
import { computeStationTrackLayout, resolveMajorStationGlbPath } from './stationScene3D';
import { getTerminusTrainZ, isStubEndStation } from './stationTerminus';

const DEDICATED_STATION_MAX_BYTES = 650 * 1024;

function makeGame(): GameState {
  return createNewGame({
    name: 'Uji Terminus',
    code: 'UT',
    primaryColor: '#005a9c',
    accentColor: '#ec7d00',
    tempoMode: 'easy',
    startingHub: 'west',
    createdAtRealMs: 0,
  });
}

/** Puts one train on the line Jakarta Kota - neighbour, in either stop order. */
function withTrainAtJakartaKota(
  order: 'first' | 'last',
  train: Partial<Trainset>
): GameState {
  const game = makeGame();
  const segment = Object.values(game.segments).find((s) => s.fromId === 'JAKK' || s.toId === 'JAKK')!;
  const neighbour = segment.fromId === 'JAKK' ? segment.toId : segment.fromId;
  const stationIds = order === 'first' ? ['JAKK', neighbour] : [neighbour, 'JAKK'];
  const route = { id: 'R', name: 'Uji', stationIds, segmentIds: [segment.id] } as unknown as Route;
  const base = {
    id: 'T',
    code: 'T1',
    name: 'Uji',
    routeId: 'R',
    locoSpecId: 'CC206',
    carriageSpecIds: ['K1_EXEC'],
    livery: 'modern',
    status: 'boarding',
    lastStationId: 'JAKK',
    currentSegmentIndex: 0,
    segmentProgress: 0,
    direction: 1,
  } as unknown as Trainset;
  return { ...game, routes: { R: route }, trainsets: { T: { ...base, ...train } } };
}

describe('station platforms', () => {
  it('gives every passenger track of a generic station a platform', () => {
    for (const station of Object.values(makeGame().stations)) {
      const { trackSlots, platformCount } = computeStationTrackLayout(station, true, 1);
      for (let track = 1; track <= platformCount; track++) {
        expect(trackSlots.get(track)?.platformSide, `${station.id} track ${track}`).toBeDefined();
      }
    }
  });

  it('keeps the depot siding clear of the outer platform', () => {
    for (const station of Object.values(makeGame().stations)) {
      const { platforms, depotTrackX } = computeStationTrackLayout(station, true);
      const outer = platforms[platforms.length - 1];
      expect(depotTrackX! - (outer.x + outer.width / 2), station.id).toBeGreaterThan(5);
    }
  });
});

describe('dedicated station models', () => {
  it.each([
    ['JAKK', 'jakarta_kota'],
    ['TPK', 'tanjung_priok'],
    ['MRI', 'manggarai'],
  ])('gives %s its own model within the station size budget', (stationId, model) => {
    const path = resolveMajorStationGlbPath(makeGame().stations[stationId])!;
    expect(path).toBe(`models/stations/${model}.glb`);
    expect(statSync(resolve(process.cwd(), 'public', path)).size).toBeLessThan(DEDICATED_STATION_MAX_BYTES);
  });

  it('treats Jakarta Kota and Tanjung Priok as terminus stations', () => {
    expect(['JAKK', 'TPK', 'MRI', 'YK'].map(isStubEndStation)).toEqual([true, true, false, false]);
  });
});

describe('Manggarai on two levels', () => {
  it('puts tracks 1-6 on the ground and 7-10 on the elevated deck', () => {
    const { trackSlots, platforms } = computeStationTrackLayout(makeGame().stations.MRI, true);
    const heights = Array.from({ length: 10 }, (_, i) => trackSlots.get(i + 1)?.elevationY ?? 0);
    expect(heights.slice(0, 6)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(new Set(heights.slice(6))).toEqual(new Set([MANGGARAI_UPPER_DECK_Y]));
    expect(trackSlots.get(0)?.elevationY).toBeUndefined();
    for (const platform of platforms) {
      for (const track of platform.tracks) {
        expect(trackSlots.get(track)?.elevationY, platform.tracks.join()).toBe(platform.elevationY);
      }
    }
  });

  it('separates the levels so wires, signals and decks can be built per height', () => {
    const { trackSlots } = computeStationTrackLayout(makeGame().stations.MRI, true);
    const levels = groupTracksByLevel(trackSlots);
    expect([...levels.keys()]).toEqual([0, MANGGARAI_UPPER_DECK_Y]);
    expect([...levels.get(MANGGARAI_UPPER_DECK_Y)!.keys()]).toEqual([7, 8, 9, 10]);
  });
});

describe('Jakarta Kota terminus', () => {

  it('stops trains of any length with their front just before the buffers', () => {
    for (const length of [20, 140, 250]) {
      const front = getTerminusTrainZ(0, length, -131.5, 230) - length / 2;
      expect(front).toBeCloseTo(-127.5);
    }
    expect(getTerminusTrainZ(230, 140, -131.5, 230)).toBeCloseTo(230);
  });

  it('faces the buffers after arrival and the open end before departure', () => {
    const [arrived] = computeStationLiveTrains(withTrainAtJakartaKota('last', {}), 'JAKK');
    const [ready] = computeStationLiveTrains(withTrainAtJakartaKota('first', {}), 'JAKK');
    const [returning] = computeStationLiveTrains(
      withTrainAtJakartaKota('first', { direction: -1 }),
      'JAKK'
    );
    expect([arrived.directionSign, ready.directionSign, returning.directionSign]).toEqual([-1, 1, -1]);
  });

  it('lets trains enter and leave only through the open end', () => {
    const arriving = computeStationLiveTrains(
      withTrainAtJakartaKota('last', { status: 'running', lastStationId: 'GMR', segmentProgress: 0.95 }),
      'JAKK'
    )[0];
    const departing = computeStationLiveTrains(
      withTrainAtJakartaKota('first', { status: 'running', segmentProgress: 0.05 }),
      'JAKK'
    )[0];
    expect(arriving.positionZ).toBeGreaterThan(0);
    expect(arriving.directionSign).toBe(-1);
    expect(departing.positionZ).toBeGreaterThan(0);
    expect(departing.directionSign).toBe(1);
  });
});
