import { describe, expect, it } from 'vitest';
import {
  ARRIVAL_X,
  DUTY_BEATS,
  DUTY_LOOP_M,
  DUTY_LOOP_SEC,
  DUTY_STILL_SEC,
  DUTY_TRAIN,
  DROP_SEC,
  HOLD_SIGNAL_X,
  HOLD_X,
  getBeatIndex,
  getCameraX,
  getDutyClock,
  getHoldSignal,
  getOvertakerX,
  getRouteProgress,
  getTrainX,
  splitLoop,
} from './dutyDayTimeline';

const STEP = 1 / 30;
const times = Array.from({ length: Math.floor(DUTY_LOOP_SEC / STEP) }, (_, i) => i * STEP);

describe('Satu Hari Dinas timeline', () => {
  it('moves the train and camera forward without jumps', () => {
    for (let i = 1; i < times.length; i++) {
      const train = getTrainX(times[i]) - getTrainX(times[i - 1]);
      const cam = getCameraX(times[i]) - getCameraX(times[i - 1]);
      expect(train).toBeGreaterThanOrEqual(0);
      expect(train).toBeLessThan(2.5);
      expect(cam).toBeGreaterThanOrEqual(0);
      expect(cam).toBeLessThan(2.5);
    }
  });

  it('loops seamlessly: the camera ends exactly on the next departure station', () => {
    expect(getCameraX(0)).toBe(0);
    expect(getCameraX(DUTY_LOOP_SEC - 1e-6)).toBeCloseTo(DUTY_LOOP_M, 3);
    expect(splitLoop(DUTY_LOOP_SEC * 2 + 3)).toEqual({ loop: 2, t: 3 });
  });

  it('never lets the train pass a red signal', () => {
    for (const t of times) {
      if (getTrainX(t) > HOLD_SIGNAL_X && getTrainX(t) < HOLD_SIGNAL_X + 5) {
        expect(getHoldSignal(t)).toBe('green');
      }
    }
  });

  it('overtakes only while the train is held, and clears before the signal turns green', () => {
    const passStart = times.find((t) => (getOvertakerX(t) ?? -Infinity) > HOLD_X - 77)!;
    expect(getTrainX(passStart)).toBeGreaterThan(HOLD_X - 5);
    const firstGreen = times.find((t) => getHoldSignal(t) === 'green')!;
    expect(getOvertakerX(firstGreen)! - 82).toBeGreaterThan(HOLD_X);
  });

  it('assembles the full train before boarding starts and shows five beats in order', () => {
    const lastDrop = Math.max(...DUTY_TRAIN.map((u) => u.dropAt + DROP_SEC));
    expect(lastDrop).toBeLessThan(DUTY_BEATS[2].startSec);
    expect(DUTY_BEATS.map((b) => getBeatIndex(b.startSec))).toEqual([0, 1, 2, 3, 4]);
    expect(getBeatIndex(DUTY_STILL_SEC)).toBe(2);
  });

  it('keeps the route card in step with the train', () => {
    expect(getRouteProgress(0)).toBe(0);
    expect(getRouteProgress(DUTY_LOOP_SEC - 1)).toBe(1);
    expect(getTrainX(DUTY_LOOP_SEC - 1)).toBe(ARRIVAL_X);
    expect(getDutyClock(0)).toBe('06:30');
    expect(getDutyClock(DUTY_LOOP_SEC - 1)).toBe('09:32');
  });
});
