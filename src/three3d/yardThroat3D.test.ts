import { describe, expect, it } from 'vitest';
import { createNewGame } from '../sim/engine';
import { findPierXs, groupTracksByLevel } from './elevatedDeck3D';
import { MANGGARAI_DECK, MANGGARAI_STAIR_ZONES, MANGGARAI_THROAT, MANGGARAI_UPPER_DECK_Y } from './manggaraiStation';
import { computeStationTrackLayout } from './stationScene3D';
import { planYardThroat } from './yardThroat3D';

const CORRIDOR = [-260, 260] as const;
const HALF = 130;

function layoutOf(platformCount = 10) {
  const { stations } = createNewGame({
    name: 'Uji',
    code: 'UJI',
    primaryColor: '#005a9c',
    accentColor: '#ec7d00',
    tempoMode: 'easy',
    startingHub: 'west',
    createdAtRealMs: 0,
  });
  return computeStationTrackLayout({ ...stations.MRI, platformCount }, true);
}

function throatsOf(platformCount = 10) {
  return Array.from(groupTracksByLevel(layoutOf(platformCount).trackSlots).values(), (slots) => {
    const xs = new Map(Array.from(slots, ([trackNo, slot]) => [trackNo, slot.x]));
    return { xs, throat: planYardThroat(xs, MANGGARAI_THROAT, HALF, CORRIDOR) };
  });
}

describe('Manggarai: elevated tracks', () => {
  it('lie right above the four westernmost ground tracks', () => {
    const { trackSlots, platforms } = layoutOf();
    for (const upper of [7, 8, 9, 10]) expect(trackSlots.get(upper)!.x).toBe(trackSlots.get(upper - 4)!.x);
    const upperPlatforms = platforms.filter((p) => p.elevationY === MANGGARAI_UPPER_DECK_Y);
    for (const { x } of upperPlatforms) expect(platforms.some((p) => !p.elevationY && p.x === x)).toBe(true);
  });

  it('keep the holes for the escalators inside the platforms and the marked stretch', () => {
    const { platforms } = layoutOf();
    const zones = MANGGARAI_STAIR_ZONES.get(MANGGARAI_UPPER_DECK_Y)!;
    for (const ring of MANGGARAI_DECK.openings) {
      expect(platforms.some((p) => p.elevationY && ring.every(([x]) => Math.abs(x - p.x) < p.width / 2))).toBe(true);
      expect(zones.some(([a, b]) => ring.every(([, z]) => z > a && z < b))).toBe(true);
      for (const girder of MANGGARAI_DECK.girderXs) {
        expect(ring.every(([x]) => x < girder - 0.45) || ring.every(([x]) => x > girder + 0.45)).toBe(true);
      }
    }
  });

  it('stand on piers that leave every ground track free', () => {
    const [{ xs, throat }] = throatsOf();
    const below = {
      trackXsAt: (z: number) => Array.from(xs.keys(), (track) => throat.sampleX(track, z)!),
      platformXs: [5, 19.5, 34],
      platformHalfLengthM: HALF,
      buildingHalfLengthM: 57,
    };
    for (let z = -260; z <= 260; z += 13) {
      const piers = findPierXs(11.5, 42, z, below);
      expect(piers.length).toBeGreaterThanOrEqual(2);
      for (const pier of piers) {
        for (const track of below.trackXsAt(z)) expect(Math.abs(track - pier)).toBeGreaterThan(2.5);
      }
    }
  });
});

describe('yard throat', () => {
  it.each([10, 8, 6, 4])('joins every one of %i tracks to a through line at both ends', (count) => {
    for (const { xs, throat } of throatsOf(count)) {
      for (const branch of throat.branches) {
        for (const z of [branch.fromZ, branch.toZ]) {
          if (Math.abs(z) >= CORRIDOR[1]) continue;
          const x = branch.xAt(z);
          const meets = Array.from(xs.keys()).filter((track) => Math.abs(throat.sampleX(track, z)! - x) < 1e-6);
          expect(meets.length).toBeGreaterThan(0);
        }
      }
      for (const [track, [from, to]] of throat.straight) {
        const isJoin = MANGGARAI_THROAT.joins.some((join) => join.track === track && 'into' in join);
        expect(Math.min(-from, to)).toBeGreaterThan(HALF);
        for (const end of isJoin ? [-1, 1] : []) {
          const x = throat.sampleX(track, end * 250)!;
          expect(Array.from(xs.keys()).some((other) => other !== track && throat.sampleX(other, end * 250) === x)).toBe(true);
        }
      }
      for (const { x, z } of throat.switches) {
        expect(Array.from(xs.keys()).some((track) => Math.abs(throat.sampleX(track, z)! - x) < 1e-6)).toBe(true);
      }
    }
  });

  it('keeps tracks straight along the platforms and never bends them sharply', () => {
    for (const { xs, throat } of throatsOf()) {
      for (const [track, x] of xs) {
        for (let z = -HALF; z <= HALF; z += 10) expect(throat.sampleX(track, z)).toBe(x);
        for (let z = -258; z < 258; z += 2) {
          expect(Math.abs(throat.sampleX(track, z + 2)! - throat.sampleX(track, z)!) / 2).toBeLessThan(0.32);
        }
      }
    }
  });
});
