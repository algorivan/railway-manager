/**
 * Resolves static public asset paths cleanly across:
 * - Local dev & Vitest (`BASE_URL = '/'`) -> `/assets/...`
 * - GitHub Pages subpath (`BASE_URL = '/railway-manager/'`) -> `/railway-manager/assets/...`
 * - Capacitor Android WebView (`BASE_URL = '/'`) -> `/assets/...`
 */
export function assetUrl(path: string): string {
  const base =
    typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  return `${normalizedBase}${cleanPath}`;
}
