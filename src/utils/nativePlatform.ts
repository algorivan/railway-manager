import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.1.0';
export const GITHUB_RELEASES_API =
  'https://api.github.com/repos/algorivan/railway-manager/releases/latest';

interface TauriInternalsWindow extends Window {
  __TAURI_INTERNALS__?: {
    invoke?: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  };
  __TAURI__?: {
    core?: {
      invoke?: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
    };
  };
}

export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isDesktopNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as TauriInternalsWindow;
  return Boolean(w.__TAURI_INTERNALS__ || w.__TAURI__);
}

/**
 * True when running inside either Capacitor Android or Tauri 2 Desktop Native shell.
 */
export function isNativeApp(): boolean {
  return isCapacitorNative() || isDesktopNativeApp();
}

export async function toggleDesktopFullscreen(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const w = window as TauriInternalsWindow;
  const tauriInvoke = w.__TAURI__?.core?.invoke ?? w.__TAURI_INTERNALS__?.invoke;
  if (typeof tauriInvoke === 'function') {
    try {
      const next = await tauriInvoke<boolean>('toggle_fullscreen');
      return Boolean(next);
    } catch {
      // Fallback to DOM fullscreen API below
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      return true;
    }
    await document.exitFullscreen();
    return false;
  } catch {
    return false;
  }
}

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export interface NativeUpdateInfo {
  latestVersion: string;
  releaseUrl: string;
  apkUrl: string | null;
}

/**
 * Checks GitHub Releases for a newer Android APK or Desktop Native installer release.
 */
export async function checkNativeApkUpdate(): Promise<NativeUpdateInfo | null> {
  if (!isNativeApp()) return null;
  try {
    const res = await fetch(GITHUB_RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      tag_name?: string;
      html_url?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };
    const tag = data.tag_name?.trim();
    if (!tag || compareSemver(tag, APP_VERSION) <= 0) return null;

    const desktopMode = isDesktopNativeApp();
    const matchedAsset = desktopMode
      ? data.assets?.find((a) => /\.(msi|exe|dmg|appimage|deb)$/i.test(a.name ?? ''))
      : data.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk'));

    return {
      latestVersion: tag.replace(/^v/i, ''),
      releaseUrl: data.html_url ?? 'https://github.com/algorivan/railway-manager/releases',
      apkUrl: matchedAsset?.browser_download_url ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Configures native shell lifecycle:
 * - Android Capacitor: StatusBar color, SplashScreen hide, hardware Back button.
 * - Desktop Native (Tauri 2) & Desktop Browser: F11 fullscreen toggle shortcut.
 */
export function initNativeShell(onBackButton: () => boolean): () => void {
  const cleanups: Array<() => void> = [];

  if (typeof window !== 'undefined') {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault();
        void toggleDesktopFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    cleanups.push(() => window.removeEventListener('keydown', onKeyDown));

    // In Desktop Native shell, suppress default browser right-click menu on game canvas/UI
    // so right-click camera panning feels native, while keeping copy/paste inside text inputs.
    if (isDesktopNativeApp()) {
      const onContextMenu = (e: MouseEvent) => {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
          return;
        }
        e.preventDefault();
      };
      window.addEventListener('contextmenu', onContextMenu);
      cleanups.push(() => window.removeEventListener('contextmenu', onContextMenu));
    }
  }

  if (isCapacitorNative()) {
    void StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
    void StatusBar.setBackgroundColor({ color: '#005a9c' }).catch(() => undefined);
    void SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => undefined);

    let capCleanup: (() => void) | null = null;
    void CapApp.addListener('backButton', ({ canGoBack }) => {
      const handled = onBackButton();
      if (!handled && !canGoBack) {
        void CapApp.minimizeApp().catch(() => undefined);
      }
    })
      .then((handle) => {
        capCleanup = () => {
          void handle.remove();
        };
      })
      .catch(() => undefined);

    cleanups.push(() => capCleanup?.());
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}
