import type { SimWorkerTickRequest, SimWorkerTickResponse } from './simWorker';
import type { GameState } from './types';

type WorkerCallback = (res: SimWorkerTickResponse) => void;

let workerInstance: Worker | null = null;
let workerFailed = false;
let inFlightId: number | null = null;
let nextRequestId = 1;
const pendingCallbacks = new Map<number, WorkerCallback>();

/**
 * Only offload simulation ticks to the Web Worker for heavy multi-step bursts
 * (> 6 sub-steps of 60s = > 360s sim-time). For normal 1x-10x ticks, inline
 * execution takes < 1ms whereas structuredClone(GameState) across postMessage
 * costs 15-80ms round-trip on the main thread and causes noticeable click lag.
 */
export const SIM_WORKER_OFFLOAD_MIN_DT_SEC = 360;

export function shouldUseSimWorker(totalDtSimSec: number): boolean {
  return totalDtSimSec > SIM_WORKER_OFFLOAD_MIN_DT_SEC && isSimWorkerSupported();
}

export function isSimWorkerSupported(): boolean {
  return typeof window !== 'undefined' && typeof Worker !== 'undefined' && !workerFailed;
}

export function isSimWorkerBusy(): boolean {
  return inFlightId !== null;
}

function getOrCreateWorker(): Worker | null {
  if (!isSimWorkerSupported()) return null;
  if (workerInstance) return workerInstance;
  try {
    const w = new Worker(new URL('./simWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (event: MessageEvent<SimWorkerTickResponse>) => {
      const data = event.data;
      if (inFlightId === data.id) {
        inFlightId = null;
      }
      const cb = pendingCallbacks.get(data.id);
      if (cb) {
        pendingCallbacks.delete(data.id);
        cb(data);
      }
    };
    w.onerror = () => {
      workerFailed = true;
      inFlightId = null;
      pendingCallbacks.clear();
      try {
        w.terminate();
      } catch {
        // ignore
      }
      workerInstance = null;
    };
    workerInstance = w;
    return w;
  } catch {
    workerFailed = true;
    return null;
  }
}

/**
 * Dispatches a stepped simulation tick off the main thread.
 * Returns true if dispatched to the Web Worker, or false if caller should fall back to main thread.
 */
export function dispatchSimWorkerTick(
  params: {
    revision: number;
    state: GameState;
    totalDtSimSec: number;
    nowRealMs: number;
    emitVisualEvents: boolean;
  },
  onComplete: WorkerCallback
): boolean {
  if (!shouldUseSimWorker(params.totalDtSimSec)) return false;
  if (inFlightId !== null) return true; // Drop overlapping tick cleanly; next frame will pick up
  const w = getOrCreateWorker();
  if (!w) return false;
  const id = nextRequestId++;
  inFlightId = id;
  pendingCallbacks.set(id, onComplete);
  const req: SimWorkerTickRequest = {
    id,
    revision: params.revision,
    state: params.state,
    totalDtSimSec: params.totalDtSimSec,
    nowRealMs: params.nowRealMs,
    emitVisualEvents: params.emitVisualEvents,
  };
  try {
    w.postMessage(req);
    return true;
  } catch {
    inFlightId = null;
    pendingCallbacks.delete(id);
    workerFailed = true;
    return false;
  }
}

export function resetSimWorkerForTests(): void {
  inFlightId = null;
  pendingCallbacks.clear();
  if (workerInstance) {
    try {
      workerInstance.terminate();
    } catch {
      // ignore
    }
    workerInstance = null;
  }
  workerFailed = false;
}
