import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.1.0';
export const GITHUB_RELEASES_API =
  'https://api.github.com/repos/algorivan/railway-manager/releases/latest';

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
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
 * Checks GitHub Releases for a newer Android APK release when running inside native Capacitor.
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
    const apkAsset = data.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk'));
    return {
      latestVersion: tag.replace(/^v/i, ''),
      releaseUrl: data.html_url ?? 'https://github.com/algorivan/railway-manager/releases',
      apkUrl: apkAsset?.browser_download_url ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Configures Android native shell (StatusBar color, SplashScreen hide, and Back button handling).
 */
export function initNativeShell(onBackButton: () => boolean): () => void {
  if (!isNativeApp()) return () => undefined;

  void StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
  void StatusBar.setBackgroundColor({ color: '#005a9c' }).catch(() => undefined);
  void SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => undefined);

  let cleanup: (() => void) | null = null;
  void CapApp.addListener('backButton', ({ canGoBack }) => {
    const handled = onBackButton();
    if (!handled && !canGoBack) {
      void CapApp.minimizeApp().catch(() => undefined);
    }
  })
    .then((handle) => {
      cleanup = () => {
        void handle.remove();
      };
    })
    .catch(() => undefined);

  return () => {
    cleanup?.();
  };
}
