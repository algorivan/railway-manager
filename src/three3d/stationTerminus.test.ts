import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createNewGame } from '../sim/engine';
import { getStationNonBoardingTracks } from '../sim/stationTrackRoles';
import type { GameState, Route, Trainset } from '../sim/types';
import { AssetRegistry3D } from './assetRegistry';
import { groupTracksByLevel } from './elevatedDeck3D';
import { computeStationLiveTrains } from './liveTrainSync';
import { MANGGARAI_UPPER_DECK_Y } from './manggaraiStation';
import { addOverTrackHallSupports } from './overTrackHall3D';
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
  it('gives every boarding track a platform, and stabling and relief tracks none', () => {
    for (const station of Object.values(makeGame().stations)) {
      const { trackSlots, platforms, platformCount } = computeStationTrackLayout(station, true, 1);
      const nonBoarding = getStationNonBoardingTracks(station.id);
      const served = platforms.flatMap((platform) => platform.tracks);
      for (let track = 1; track <= platformCount; track++) {
        const slot = trackSlots.get(track);
        const boards = !nonBoarding.includes(track);
        expect(slot, `${station.id} track ${track}`).toBeDefined();
        expect(slot?.platformSide !== undefined, `${station.id} track ${track}`).toBe(boards);
        expect(served.includes(track), `${station.id} track ${track}`).toBe(boards);
      }
    }
  });

  it('keeps one edge of an island next to a stabling track', () => {
    const { platforms, trackSlots } = computeStationTrackLayout(makeGame().stations.YK, false);
    const outer = platforms[platforms.length - 1];
    expect(outer.tracks).toEqual([5]);
    expect(outer.isSide).toBe(true);
    expect(outer.edge).toBe(-1);
    expect(trackSlots.get(6)!.x).toBeGreaterThan(outer.x);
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
    ['BD', 'bandung'],
    ['YK', 'yogyakarta'],
    ['SLO', 'solo_balapan'],
    ['SMT', 'semarang_tawang'],
    ['SGU', 'surabaya_gubeng'],
    ['SBI', 'surabaya_pasarturi'],
    ['JNG', 'jatinegara'],
    ['BOO', 'bogor'],
    ['SI', 'sukabumi'],
    ['CLP', 'cilacap'],
    ['TNG', 'tangerang'],
    ['BST', 'soekarno_hatta'],
    ['ML', 'malang'],
  ])('gives %s its own model within the station size budget', (stationId, model) => {
    const path = resolveMajorStationGlbPath(makeGame().stations[stationId])!;
    expect(path).toBe(`models/stations/${model}.glb`);
    expect(statSync(resolve(process.cwd(), 'public', path)).size).toBeLessThan(DEDICATED_STATION_MAX_BYTES);
  });

  it('treats Jakarta Kota, Tanjung Priok and the airport as terminus stations', () => {
    expect(['JAKK', 'TPK', 'BST', 'MRI', 'TNG'].map(isStubEndStation)).toEqual([true, true, true, false, false]);
  });
});

describe('Yogyakarta around its island building', () => {
  const [buildingFrom, buildingTo] = [21.6, 40.0];

  it.each([4, 6, 8, 12])('keeps %i tracks clear of the building and gives boarding tracks a platform', (platformCount) => {
    const station = { ...makeGame().stations.YK, platformCount };
    const layout = computeStationTrackLayout(station, true);
    expect(layout.platformCount).toBe(platformCount);
    for (const [track, { x, platformSide }] of layout.trackSlots) {
      expect(x < buildingFrom - 1.6 || x > buildingTo + 1.6, `track ${track}`).toBe(true);
      const boards = track >= 1 && !getStationNonBoardingTracks('YK').includes(track);
      if (boards) expect(platformSide, `track ${track}`).toBeDefined();
    }
    for (const platform of layout.platforms) {
      const [from, to] = [platform.x - platform.width / 2, platform.x + platform.width / 2];
      expect(to <= buildingFrom + 0.01 || from >= buildingTo - 0.01, platform.tracks.join()).toBe(true);
      for (const { x } of layout.trackSlots.values()) expect(x < from || x > to).toBe(true);
    }
  });
});

describe('buildings on the far side of the tracks', () => {
  it.each([
    ['BD', 6, 38],
    ['BD', 12, 38],
    ['SGU', 6, 14],
    ['SGU', 12, 14],
    ['ML', 4, 31],
    ['ML', 10, 31],
  ])('stand clear of every track at %s with %i tracks', (stationId, platformCount, depthM) => {
    const station = { ...makeGame().stations[stationId], platformCount };
    const { trackSlots, platforms, farSideX } = computeStationTrackLayout(station, true, 3);
    expect(farSideX).not.toBeNull();
    for (const [track, { x }] of trackSlots) {
      expect(x < farSideX! - 1.6 || x > farSideX! + depthM + 1.6, `track ${track}`).toBe(true);
    }
    for (const { x, width } of platforms) expect(x + width / 2).toBeLessThanOrEqual(farSideX!);
  });
});

describe('Jatinegara below its hall', () => {
  it('stands every pier and flight of stairs on a platform, clear of the tracks', () => {
    const { trackSlots, platforms } = computeStationTrackLayout(makeGame().stations.JNG, true);
    const root = new THREE.Group();
    addOverTrackHallSupports(root, new AssetRegistry3D(), platforms, { halfLengthM: 34, undersideY: 7.5 });
    const matrix = new THREE.Matrix4();
    const xs: number[] = [];
    for (const mesh of root.children as THREE.InstancedMesh[]) {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        xs.push(new THREE.Vector3().setFromMatrixPosition(matrix).x);
      }
    }
    expect(xs.length).toBeGreaterThan(platforms.length);
    for (const x of xs) {
      expect(platforms.some((p) => Math.abs(p.x - x) < p.width / 2)).toBe(true);
      for (const slot of trackSlots.values()) expect(Math.abs(slot.x - x)).toBeGreaterThan(1.9);
    }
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
