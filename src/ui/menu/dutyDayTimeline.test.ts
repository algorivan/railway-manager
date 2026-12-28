import { describe, expect, it } from 'vitest';
import {
  BANDUNG_AT,
  BANDUNG_SPAN,
  BANDUNG_X,
  DEPARTURE_SIGNAL_X,
  DEPOT_SPAN,
  DEPOT_X,
  DUTY_BEATS,
  DUTY_LOOP_SEC,
  DUTY_TRAIN,
  LEAVE_MALANG_AT,
  MALANG_AT,
  MALANG_SPAN,
  MALANG_X,
  TRAIN_LENGTH_M,
  TUNNEL_SPAN,
  getBeatIndex,
  getCameraLag,
  getDepartureSignal,
  getMapFocus,
  getRouteProgress,
  getSkyTilt,
  getTrainX,
  splitLoop,
} from './dutyDayTimeline';

const STEP = 1 / 30;
const times = Array.from({ length: Math.floor(DUTY_LOOP_SEC / STEP) }, (_, i) => i * STEP);
const inside = (x: number, span: readonly [number, number]) => x > span[0] && x < span[1];

describe('Malang to Bandung timeline', () => {
  it('runs the train set in the requested order', () => {
    expect(DUTY_TRAIN).toEqual([
      'loco',
      ...Array(4).fill('exec'),
      'diner',
      ...Array(4).fill('premium'),
      'genset',
    ]);
  });

  it('starts in the depot, stops inside Malang, then stops inside Bandung', () => {
    expect(getTrainX(0)).toBe(DEPOT_X);
    expect(inside(DEPOT_X, DEPOT_SPAN)).toBe(true);
    expect(getTrainX(MALANG_AT)).toBe(MALANG_X);
    expect(getTrainX(LEAVE_MALANG_AT)).toBe(MALANG_X);
    expect(inside(MALANG_X, MALANG_SPAN)).toBe(true);
    expect(getTrainX(BANDUNG_AT)).toBe(BANDUNG_X);
    expect(getTrainX(DUTY_LOOP_SEC - STEP)).toBe(BANDUNG_X);
    expect(inside(BANDUNG_X, BANDUNG_SPAN)).toBe(true);
  });

  it('moves the train and the camera forward without jumps', () => {
    for (let i = 1; i < times.length; i++) {
      const train = getTrainX(times[i]) - getTrainX(times[i - 1]);
      const camera = train - (getCameraLag(times[i]) - getCameraLag(times[i - 1]));
      expect(train).toBeGreaterThanOrEqual(0);
      expect(train).toBeLessThan(1.6);
      expect(camera).toBeGreaterThanOrEqual(-1e-9);
      expect(camera).toBeLessThan(4.2);
    }
  });

  it('shows the last car before the tunnel and is back at the nose before Bandung', () => {
    const lagPeak = Math.max(...times.map(getCameraLag));
    expect(lagPeak).toBeGreaterThan(TRAIN_LENGTH_M - 25);
    expect(lagPeak).toBeLessThan(TRAIN_LENGTH_M);
    const exit = times.find((t) => getTrainX(t) > TUNNEL_SPAN[1])!;
    expect(getCameraLag(exit)).toBe(0);
  });

  it('opens the route map only while the train is in the tunnel', () => {
    for (const t of times) {
      if (getMapFocus(t) > 0) expect(inside(getTrainX(t), TUNNEL_SPAN)).toBe(true);
    }
    expect(getRouteProgress(LEAVE_MALANG_AT)).toBe(0);
    expect(getRouteProgress(BANDUNG_AT)).toBeCloseTo(1, 6);
  });

  it('passes the departure signal on green', () => {
    for (const t of times) {
      const x = getTrainX(t);
      if (x > DEPARTURE_SIGNAL_X && x < DEPARTURE_SIGNAL_X + 1.6) {
        expect(getDepartureSignal(t)).toBe('green');
      }
    }
  });

  it('hides the loop seam in the sky and names four places in order', () => {
    expect(getSkyTilt(0)).toBe(1);
    expect(getSkyTilt(DUTY_LOOP_SEC)).toBe(1);
    expect(getSkyTilt(20)).toBe(0);
    expect(splitLoop(DUTY_LOOP_SEC * 2 + 3).loop).toBe(2);
    expect(DUTY_BEATS.map((b) => b.label)).toEqual(['Depo', 'Malang', 'Perjalanan', 'Bandung']);
    expect(DUTY_BEATS.map((b) => getBeatIndex(b.startSec))).toEqual([0, 1, 2, 3]);
  });
});
