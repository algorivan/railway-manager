import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createNewGame } from '../sim/engine';
import { runSteppedSimulationTick } from '../sim/simWorker';
import {
  SIM_WORKER_OFFLOAD_MIN_DT_SEC,
  dispatchSimWorkerTick,
  isSimWorkerSupported,
  shouldUseSimWorker,
} from '../sim/simWorkerClient';
import { AppErrorBoundary } from '../ui/AppErrorBoundary';
import {
  captureAppError,
  isSentryActive,
  sanitizeAnalyticsParams,
} from './telemetry';

describe('Telemetry (Sentry + Firebase Analytics), ErrorBoundary & Sim Web Worker', () => {
  it('sanitizes analytics event parameters cleanly without NaN, Infinity, or null values', () => {
    const clean = sanitizeAnalyticsParams({
      day: 7,
      cash_m: 123.4567,
      badNum: Number.NaN,
      infNum: Number.POSITIVE_INFINITY,
      empty: null,
      undef: undefined,
      mode: 'career',
      longStr: 'a'.repeat(150),
      active: true,
    });
    expect(clean.day).toBe(7);
    expect(clean.cash_m).toBe(123.46);
    expect(clean.badNum).toBeUndefined();
    expect(clean.infNum).toBeUndefined();
    expect(clean.empty).toBeUndefined();
    expect(clean.mode).toBe('career');
    expect((clean.longStr as string).length).toBe(100);
    expect(clean.active).toBe(true);
    expect(isSentryActive()).toBe(false);
    expect(() => captureAppError(new Error('test-err'), 'unit.test')).not.toThrow();
  });

  it('renders AppErrorBoundary children cleanly when healthy', () => {
    const html = renderToStaticMarkup(
      <AppErrorBoundary>
        <div className="ok-child">Sepur OK</div>
      </AppErrorBoundary>
    );
    expect(html).toContain('Sepur OK');
  });

  it('runs stepped simulation ticks deterministically and falls back cleanly when Worker is unavailable in Node', () => {
    const g = createNewGame(
      {
        name: 'PT Worker Uji',
        code: 'WU',
        primaryColor: '#005a9c',
        accentColor: '#ec7d00',
        tempoMode: 'realistic',
        startingHub: 'west',
        createdAtRealMs: 1_700_000_000_000,
      },
      1_700_000_000_000
    );

    // Normal ticks <= SIM_WORKER_OFFLOAD_MIN_DT_SEC never pay structuredClone worker overhead
    expect(shouldUseSimWorker(1)).toBe(false);
    expect(shouldUseSimWorker(SIM_WORKER_OFFLOAD_MIN_DT_SEC)).toBe(false);

    // In Node/Vitest, Worker is unavailable so dispatchSimWorkerTick returns false (sync fallback)
    expect(isSimWorkerSupported()).toBe(false);
    const dispatched = dispatchSimWorkerTick(
      {
        revision: 1,
        state: g,
        totalDtSimSec: 720,
        nowRealMs: 1_700_000_180_000,
        emitVisualEvents: true,
      },
      () => undefined
    );
    expect(dispatched).toBe(false);

    // Stepped simulation advances 180 sim-seconds in <= 60s sub-steps cleanly
    const res = runSteppedSimulationTick(g, 180, 1_700_000_180_000, true);
    expect(res.state.simTimeSec).toBe(g.simTimeSec + 180);
  });
});
