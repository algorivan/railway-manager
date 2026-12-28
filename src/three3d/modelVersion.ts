/**
 * Bump whenever files under `public/models/rolling_stock` change. The service worker serves
 * `/models/` cache-first for 30 days, so an unchanged URL would keep showing the old models.
 */
const ROLLING_STOCK_MODEL_VERSION = '5';

export function versionedRollingStockPath(relativePath: string): string {
  return `${relativePath}?v=${ROLLING_STOCK_MODEL_VERSION}`;
}
