import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../sim/javaData';
import { computeCityLightStrength, computeCityLightZoomFade } from './cityNightLights';
import { findRiverCrossings, RIVER_WIDTH_WORLD } from './riverBridges';
import { TRAIN_SPRITE_FILES } from './trainSprites';

describe('river bridges', () => {
  const river = [
    { x: 0, y: -10 },
    { x: 0, y: 0 },
    { x: 0, y: 10 },
  ];

  it('finds a crossing with the rail direction and a deck reaching both banks', () => {
    const [crossing, ...rest] = findRiverCrossings([{ x: -5, y: 3 }, { x: 5, y: 3 }], [river]);
    expect(rest).toHaveLength(0);
    expect(crossing.x).toBeCloseTo(0);
    expect(crossing.y).toBeCloseTo(3);
    expect(crossing.angle).toBeCloseTo(0);
    expect(crossing.span).toBeGreaterThan(RIVER_WIDTH_WORLD);
  });

  it('counts a crossing on a shared vertex once and ignores rails that stay on one bank', () => {
    const throughVertex = [{ x: -5, y: 0 }, { x: 0, y: 0 }, { x: 5, y: 0 }];
    expect(findRiverCrossings(throughVertex, [river])).toHaveLength(1);
    expect(findRiverCrossings([{ x: 1, y: -5 }, { x: 1, y: 5 }], [river])).toHaveLength(0);
  });

  it('caps the deck where rail and river run almost parallel', () => {
    const [crossing] = findRiverCrossings([{ x: -0.1, y: -9 }, { x: 0.1, y: 9 }], [river]);
    expect(crossing.span).toBeLessThanOrEqual(9);
  });
});

describe('city night lights', () => {
  it('is off by day, on by night and gradual at dusk and dawn', () => {
    expect(computeCityLightStrength(12)).toBe(0);
    expect(computeCityLightStrength(22)).toBe(1);
    expect(computeCityLightStrength(2)).toBe(1);
    for (const hour of [18.3, 5.4]) {
      expect(computeCityLightStrength(hour)).toBeGreaterThan(0);
      expect(computeCityLightStrength(hour)).toBeLessThan(1);
    }
  });

  it('drops the light specks before they grow into blobs up close', () => {
    expect(computeCityLightZoomFade(0.5)).toEqual({ glow: 1, dots: 1 });
    expect(computeCityLightZoomFade(20).dots).toBe(0);
  });
});

describe('top-down train sprites', () => {
  it('has a dedicated file for every locomotive, KRL car and the special coaches', () => {
    const required = [
      ...Object.keys(LOCO_CATALOG),
      ...Object.keys(CARRIAGE_CATALOG).filter((id) => id.startsWith('KRL_')),
      'K1_LUXURY',
      'M1_DINING',
      'P_POWER',
    ];
    for (const id of required) expect(TRAIN_SPRITE_FILES[id], id).toBeDefined();
    for (const file of Object.values(TRAIN_SPRITE_FILES)) {
      expect(existsSync(resolve(process.cwd(), 'public/assets/trains', file)), file).toBe(true);
    }
  });
});
