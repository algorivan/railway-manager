/**
 * "Satu Hari Dinas": the story behind the title-screen animation.
 *
 * Everything here is a pure function of time, so the same second always gives the same
 * picture. The game drives it with requestAnimationFrame; a Remotion composition can drive
 * it with `useCurrentFrame() / fps` to render a trailer from the exact same scene.
 *
 * Distances are metres along the track, times are seconds within one loop.
 */
export const DUTY_LOOP_SEC = 38;
/** Distance the camera travels per loop. The next departure station sits exactly here. */
export const DUTY_LOOP_M = 495;

/** Where the train's nose stops for each part of the story */
export const DEPARTURE_X = 0;
export const HOLD_X = 150;
export const ARRIVAL_X = 330;

export const DEPARTURE_SIGNAL_X = 7;
export const HOLD_SIGNAL_X = 157;

const LEAVE_AT = 14;
const HOLD_AT = 20;
const RESUME_AT = 24.4;
export const ARRIVE_AT = 31;
const PAN_AT = 33;

export type DutyBeatId = 'plan' | 'assemble' | 'depart' | 'hold' | 'arrive';

export interface DutyBeat {
  id: DutyBeatId;
  label: string;
  startSec: number;
}

/** Mirrors the core loop in game-design.md: plan, build, run, handle trouble, get paid */
export const DUTY_BEATS: readonly DutyBeat[] = [
  { id: 'plan', label: 'Rencana', startSec: 0 },
  { id: 'assemble', label: 'Rakit', startSec: 5 },
  { id: 'depart', label: 'Berangkat', startSec: 11 },
  { id: 'hold', label: 'Tertahan', startSec: 18.5 },
  { id: 'arrive', label: 'Tiba', startSec: 25.5 },
];

/** A single frame that still tells the story when motion is reduced */
export const DUTY_STILL_SEC = 13.6;

export type SignalAspect = 'red' | 'yellow' | 'green';

export type TrainUnitId = 'loco' | 'coach' | 'diner';

export interface TrainUnit {
  id: TrainUnitId;
  lengthM: number;
  /** When the unit starts dropping into its slot */
  dropAt: number;
}

export const LOCO_LENGTH_M = 16.16;
export const COACH_LENGTH_M = 20.36;
export const DROP_SEC = 0.75;

export const DUTY_TRAIN: readonly TrainUnit[] = [
  { id: 'loco', lengthM: LOCO_LENGTH_M, dropAt: 5.5 },
  { id: 'coach', lengthM: COACH_LENGTH_M, dropAt: 7.1 },
  { id: 'diner', lengthM: COACH_LENGTH_M, dropAt: 8.7 },
];

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smooth(v: number): number {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

function travel(t: number, from: number, to: number, startSec: number, endSec: number): number {
  return from + (to - from) * smooth((t - startSec) / (endSec - startSec));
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

/** Position of the player's train */
export function getTrainX(t: number): number {
  if (t < HOLD_AT) return travel(t, DEPARTURE_X, HOLD_X, LEAVE_AT, HOLD_AT);
  return travel(t, HOLD_X, ARRIVAL_X, RESUME_AT, ARRIVE_AT);
}

/**
 * Framing: 1 keeps the nose at the right edge so the whole train fits while it is assembled,
 * 0 leaves room ahead of it so the signals can be seen.
 */
export function getAssemblyFraming(t: number): number {
  if (t < PAN_AT) return 1 - smooth((t - 10.2) / 2.4);
  return smooth((t - PAN_AT) / (DUTY_LOOP_SEC - PAN_AT));
}

/** The camera rides with the train, then pans on to the next departure station */
export function getCameraX(t: number): number {
  if (t < PAN_AT) return getTrainX(t);
  return travel(t, ARRIVAL_X, DUTY_LOOP_M, PAN_AT, DUTY_LOOP_SEC);
}

/** The faster commuter train that overtakes while ours waits. Null when it is off the map. */
export function getOvertakerX(t: number): number | null {
  if (t < 14.5 || t > 30.5) return null;
  return 40 + 44 * (t - 19.4);
}

export function getDepartureSignal(t: number): SignalAspect {
  return t >= 13 && t < 15.4 ? 'green' : 'red';
}

export function getHoldSignal(t: number): SignalAspect {
  if (t >= 24.2 && t < 26.4) return 'green';
  if (t >= 23.4 && t < 24.2) return 'yellow';
  return 'red';
}

/** 0 at the origin, 1 at the destination. Drives the dot on the route card. */
export function getRouteProgress(t: number): number {
  return clamp01((getTrainX(t) - DEPARTURE_X) / (ARRIVAL_X - DEPARTURE_X));
}

/** Clock shown on the route card */
export function getDutyClock(t: number): string {
  const minutes = Math.round(6 * 60 + 30 + 14 * clamp01(t / LEAVE_AT) + 168 * getRouteProgress(t));
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  return `${hh}:${String(minutes % 60).padStart(2, '0')}`;
}

export interface DutyStatus {
  text: string;
  tone: 'info' | 'warn' | 'good';
}

export function getDutyStatus(t: number): DutyStatus {
  if (t < 5) return { text: 'Relasi baru', tone: 'info' };
  if (t < 11) return { text: 'Rangkaian dirakit', tone: 'info' };
  if (t < LEAVE_AT) return { text: 'Penumpang naik', tone: 'info' };
  if (t < 18.5) return { text: 'Berangkat', tone: 'good' };
  if (t < 24.2) return { text: 'Menunggu disusul', tone: 'warn' };
  if (t < ARRIVE_AT) return { text: 'Jalur aman', tone: 'good' };
  return { text: 'Tepat waktu', tone: 'good' };
}
