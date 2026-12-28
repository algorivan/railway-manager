/**
 * "Malang ke Bandung": the story behind the title-screen animation. The train leaves its depot,
 * runs in behind the front of Malang station, departs, and a tunnel carries the picture over to
 * Bandung.
 *
 * Everything here is a pure function of time, so the same second always gives the same
 * picture. The game drives it with requestAnimationFrame; a Remotion composition can drive
 * it with `useCurrentFrame() / fps` to render a trailer from the exact same scene.
 *
 * Distances are metres along the track, times are seconds within one loop.
 */
export const DUTY_LOOP_SEC = 44.2;

/** Where the train's nose stands still */
export const DEPOT_X = 0;
export const MALANG_X = 196;
export const BANDUNG_X = 900;

/** Ground covered by each building, for framing and for people walking around in it */
export const DEPOT_SPAN = [-92, 6] as const;
export const MALANG_SPAN = [120, 218] as const;
export const BANDUNG_SPAN = [822, 914] as const;
export const TUNNEL_SPAN = [335, 752] as const;

export const DEPARTURE_SIGNAL_X = 226;

const LEAVE_DEPOT_AT = 2.8;
export const MALANG_AT = 11.2;
export const LEAVE_MALANG_AT = 15.6;
const ACCEL_SEC = 4.2;
const BRAKE_AT = 33;
const BRAKE_SEC = 4.8;
export const BANDUNG_AT = BRAKE_AT + BRAKE_SEC;
const TILT_UP_AT = 42.4;
const TILT_DOWN_SEC = 1.7;
/** Chosen so the train comes to rest exactly at BANDUNG_X */
const CRUISE_MPS =
  (BANDUNG_X - MALANG_X) / (BRAKE_AT - LEAVE_MALANG_AT - ACCEL_SEC / 2 + BRAKE_SEC / 2);

export type DutyBeatId = 'depot' | 'malang' | 'journey' | 'bandung';

export interface DutyBeat {
  id: DutyBeatId;
  label: string;
  startSec: number;
}

export const DUTY_BEATS: readonly DutyBeat[] = [
  { id: 'depot', label: 'Depo', startSec: 0 },
  { id: 'malang', label: 'Malang', startSec: 7 },
  { id: 'journey', label: 'Perjalanan', startSec: 19 },
  { id: 'bandung', label: 'Bandung', startSec: 32 },
];

/** A single frame that still tells the story when motion is reduced */
export const DUTY_STILL_SEC = 18.5;

export type SignalAspect = 'red' | 'yellow' | 'green';

export type TrainUnitId = 'loco' | 'exec' | 'diner' | 'premium' | 'genset';

export const LOCO_LENGTH_M = 16.16;
export const COACH_LENGTH_M = 20.36;

/** CC 206, four Eksekutif, dining car, four Ekonomi Premium and the generator car */
export const DUTY_TRAIN: readonly TrainUnitId[] = [
  'loco',
  'exec',
  'exec',
  'exec',
  'exec',
  'diner',
  'premium',
  'premium',
  'premium',
  'premium',
  'genset',
];

export function unitLength(id: TrainUnitId): number {
  return id === 'loco' ? LOCO_LENGTH_M : COACH_LENGTH_M;
}

export const TRAIN_LENGTH_M = DUTY_TRAIN.reduce((sum, id) => sum + unitLength(id), 0);

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smooth(v: number): number {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

/** Eases from 0 to 1 between two moments */
export function ease(t: number, startSec: number, endSec: number): number {
  return smooth((t - startSec) / (endSec - startSec));
}

export function splitLoop(timeSec: number): { loop: number; t: number } {
  const loop = Math.floor(timeSec / DUTY_LOOP_SEC);
  return { loop, t: timeSec - loop * DUTY_LOOP_SEC };
}

export function getBeatIndex(t: number): number {
  let idx = 0;
  for (let i = 0; i < DUTY_BEATS.length; i++) {
    if (t >= DUTY_BEATS[i].startSec) idx = i;
  }
  return idx;
}

/** Position of the train's nose */
export function getTrainX(t: number): number {
  if (t <= LEAVE_MALANG_AT) {
    return DEPOT_X + (MALANG_X - DEPOT_X) * ease(t, LEAVE_DEPOT_AT, MALANG_AT);
  }
  const run = t - LEAVE_MALANG_AT;
  if (run < ACCEL_SEC) return MALANG_X + (CRUISE_MPS * run * run) / (2 * ACCEL_SEC);
  if (t < BRAKE_AT) return MALANG_X + CRUISE_MPS * (run - ACCEL_SEC / 2);
  const left = Math.max(0, BANDUNG_AT - t);
  return BANDUNG_X - (CRUISE_MPS * left * left) / (2 * BRAKE_SEC);
}

/**
 * How far the camera has dropped behind the nose. It lets the whole train run past after Malang,
 * then races forward along the train inside the tunnel.
 */
export function getCameraLag(t: number): number {
  return 206 * (t < 26.7 ? ease(t, 16.4, 26.7) : 1 - ease(t, 26.7, 31.2));
}

/** 1 while the camera frames the front of Malang station instead of following the train */
export function getStationFraming(t: number): number {
  return t < 13 ? ease(t, 5, 9.6) : 1 - ease(t, 16.4, 20.6);
}

/** How much of the track is in view, as a multiple of the closest framing */
export function getViewStretch(t: number): number {
  if (t < 13) return 1.3 - 0.2 * ease(t, 3, 6);
  if (t < 29) return 1.25 - 0.2 * ease(t, 26.6, 29);
  return 1.05 + 0.4 * ease(t, 32.4, 36.8);
}

/** 1 looks straight up at the sky. The loop restarts there, so the seam is never visible. */
export function getSkyTilt(t: number): number {
  return Math.max(1 - ease(t, 0, TILT_DOWN_SEC), ease(t, TILT_UP_AT, DUTY_LOOP_SEC));
}

export function getDepartureSignal(t: number): SignalAspect {
  return t >= 14.8 && t < 18.8 ? 'green' : 'red';
}

/** 0 in Malang, 1 in Bandung. Drives the dot on the route map; most of the way is the tunnel. */
export function getRouteProgress(t: number): number {
  return (
    0.1 * ease(t, LEAVE_MALANG_AT, 26.4) + 0.8 * ease(t, 26.4, 31.6) + 0.1 * ease(t, 31.6, BANDUNG_AT)
  );
}

/** 1 while the route map fills the dark of the tunnel */
export function getMapFocus(t: number): number {
  return ease(t, 26.6, 27.5) * (1 - ease(t, 30.7, 31.6));
}

export interface DutyStatus {
  text: string;
  tone: 'info' | 'good';
}

export function getDutyStatus(t: number): DutyStatus {
  if (t < LEAVE_DEPOT_AT) return { text: 'Siap dinas', tone: 'info' };
  if (t < MALANG_AT) return { text: 'Menuju Malang', tone: 'info' };
  if (t < LEAVE_MALANG_AT) return { text: 'Penumpang naik', tone: 'info' };
  if (t < 20) return { text: 'Berangkat', tone: 'good' };
  if (t < BANDUNG_AT) return { text: 'Menuju Bandung', tone: 'good' };
  return { text: 'Tepat waktu', tone: 'good' };
}
