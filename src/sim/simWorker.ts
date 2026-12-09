/// <reference lib="webworker" />
import { tickSimulation, type SoundCue } from './engine';
import type { FloatingMapEvent, GameState } from './types';

export interface SimWorkerTickRequest {
  id: number;
  revision: number;
  state: GameState;
  totalDtSimSec: number;
  nowRealMs: number;
  emitVisualEvents: boolean;
}

export interface SimWorkerTickResponse {
  id: number;
  revision: number;
  state: GameState;
  events: FloatingMapEvent[];
  cues: SoundCue[];
  error?: string;
}

export function runSteppedSimulationTick(
  initialState: GameState,
  totalDtSimSec: number,
  nowRealMs: number,
  emitVisualEvents: boolean
): { state: GameState; events: FloatingMapEvent[]; cues: SoundCue[] } {
  let curState = initialState;
  const allEvents: FloatingMapEvent[] = [];
  const cueSet = new Set<SoundCue>();

  let remaining = totalDtSimSec;
  const maxStep = 60;
  while (remaining > 0.0001) {
    const step = Math.min(maxStep, remaining);
    const res = tickSimulation(curState, step, nowRealMs, emitVisualEvents);
    curState = res.state;
    if (res.events.length > 0) allEvents.push(...res.events);
    for (const c of res.cues) cueSet.add(c);
    remaining -= step;
  }

  return {
    state: curState,
    events: allEvents,
    cues: Array.from(cueSet),
  };
}

// Web Worker message loop (no-op when imported directly in Vitest/Node)
if (typeof self !== 'undefined' && typeof (self as DedicatedWorkerGlobalScope).postMessage === 'function') {
  (self as DedicatedWorkerGlobalScope).onmessage = (
    event: MessageEvent<SimWorkerTickRequest>
  ) => {
    const req = event.data;
    try {
      const result = runSteppedSimulationTick(
        req.state,
        req.totalDtSimSec,
        req.nowRealMs,
        req.emitVisualEvents
      );
      const reply: SimWorkerTickResponse = {
        id: req.id,
        revision: req.revision,
        state: result.state,
        events: result.events,
        cues: result.cues,
      };
      (self as DedicatedWorkerGlobalScope).postMessage(reply);
    } catch (err) {
      const reply: SimWorkerTickResponse = {
        id: req.id,
        revision: req.revision,
        state: req.state,
        events: [],
        cues: [],
        error: err instanceof Error ? err.message : String(err),
      };
      (self as DedicatedWorkerGlobalScope).postMessage(reply);
    }
  };
}
