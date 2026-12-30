import * as Sentry from '@sentry/react';
import { getAnalytics, isSupported as isAnalyticsSupported, logEvent, type Analytics } from 'firebase/analytics';
import { getFirebaseServices } from '../sim/firebaseCloud';
import { APP_VERSION, isCapacitorNative, isDesktopNativeApp } from './nativePlatform';

function detectPlatformTag(): 'android' | 'desktop' | 'web' {
  if (isCapacitorNative()) return 'android';
  if (isDesktopNativeApp()) return 'desktop';
  return 'web';
}

export interface TelemetryErrorRecord {
  ts: number;
  message: string;
  context?: string;
}

const CRASH_LOG_KEY = 'sepur_crash_log_v1';
const MAX_CRASH_LOG_ENTRIES = 12;

let initialized = false;
let sentryEnabled = false;
let analyticsInstance: Analytics | null = null;
let analyticsInitStarted = false;

function readEnv(key: string): string | undefined {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const v = env?.[key]?.trim();
    return v || undefined;
  } catch {
    return undefined;
  }
}

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function recordLocalCrash(message: string, context?: string): void {
  if (!isBrowser()) return;
  try {
    const raw = localStorage.getItem(CRASH_LOG_KEY);
    const list: TelemetryErrorRecord[] = raw ? JSON.parse(raw) : [];
    list.unshift({ ts: Date.now(), message: message.slice(0, 320), context });
    localStorage.setItem(CRASH_LOG_KEY, JSON.stringify(list.slice(0, MAX_CRASH_LOG_ENTRIES)));
  } catch {
    // ignore storage quota errors
  }
}

export function getRecentLocalCrashes(): TelemetryErrorRecord[] {
  if (!isBrowser()) return [];
  try {
    const raw = localStorage.getItem(CRASH_LOG_KEY);
    return raw ? (JSON.parse(raw) as TelemetryErrorRecord[]) : [];
  } catch {
    return [];
  }
}

export function initTelemetry(): void {
  if (initialized || !isBrowser()) return;
  initialized = true;

  // 1. Sentry Crash & Performance Monitoring (activates automatically when VITE_SENTRY_DSN is set)
  const dsn = readEnv('VITE_SENTRY_DSN');
  if (dsn) {
    try {
      Sentry.init({
        dsn,
        release: `sepur-simulator@${APP_VERSION}`,
        environment: readEnv('MODE') ?? 'production',
        tracesSampleRate: 0,
        maxBreadcrumbs: 10,
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
        initialScope: {
          tags: {
            platform: detectPlatformTag(),
          },
        },
      });
      sentryEnabled = true;
    } catch {
      sentryEnabled = false;
    }
  }

  // 2. Global browser error & unhandled rejection listeners
  window.addEventListener('error', (event) => {
    const err = event.error ?? new Error(event.message || 'Unhandled window error');
    captureAppError(err, 'window.error');
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason =
      event.reason instanceof Error
        ? event.reason
        : new Error(typeof event.reason === 'string' ? event.reason : 'Unhandled promise rejection');
    captureAppError(reason, 'window.unhandledrejection');
  });

  // 3. Firebase Analytics (async supported-check so ad-blockers / WebViews never crash)
  if (!analyticsInitStarted) {
    analyticsInitStarted = true;
    const svc = getFirebaseServices();
    if (svc) {
      void isAnalyticsSupported()
        .then((supported) => {
          if (supported) {
            analyticsInstance = getAnalytics(svc.app);
          }
        })
        .catch(() => undefined);
    }
  }
}

export function captureAppError(error: unknown, context?: string): void {
  const errObj = error instanceof Error ? error : new Error(String(error ?? 'Unknown error'));
  recordLocalCrash(errObj.message, context);
  if (sentryEnabled) {
    try {
      Sentry.captureException(errObj, context ? { tags: { context } } : undefined);
    } catch {
      // ignore
    }
  }
  trackGameEvent('app_error', {
    context: context ?? 'unknown',
    message: errObj.message.slice(0, 96),
  });
}

/** Only the account id: crash reports must not carry the player's email address. */
export function setTelemetryUser(uid: string | null): void {
  if (!sentryEnabled) return;
  try {
    if (uid) {
      Sentry.setUser({ id: uid });
    } else {
      Sentry.setUser(null);
    }
  } catch {
    // ignore
  }
}

export type AnalyticsParamValue = string | number | boolean;

export function sanitizeAnalyticsParams(
  params?: Record<string, AnalyticsParamValue | null | undefined>
): Record<string, AnalyticsParamValue> {
  const clean: Record<string, AnalyticsParamValue> = {};
  if (!params) return clean;
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined) continue;
    if (typeof v === 'string') {
      clean[k] = v.slice(0, 100);
    } else if (typeof v === 'number') {
      if (Number.isFinite(v)) clean[k] = Math.round(v * 100) / 100;
    } else if (typeof v === 'boolean') {
      clean[k] = v;
    }
  }
  return clean;
}

export function trackGameEvent(
  eventName: string,
  params?: Record<string, AnalyticsParamValue | null | undefined>
): void {
  if (!analyticsInstance) return;
  try {
    logEvent(analyticsInstance, eventName, {
      platform: detectPlatformTag(),
      app_version: APP_VERSION,
      ...sanitizeAnalyticsParams(params),
    });
  } catch {
    // ignore analytics errors cleanly
  }
}

export function isSentryActive(): boolean {
  return sentryEnabled;
}
