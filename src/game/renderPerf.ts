/**
 * Pure performance helpers for large-fleet (60–100+ active trains) PixiJS map rendering:
 * - World-space viewport frustum culling
 * - 3-tier Zoom & Fleet-Size Level of Detail (LOD)
 * - Priority-aware floating train badge budgeting
 */

export interface WorldViewportBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export type TrainLodTier = 'full' | 'compact' | 'strategic';

export interface BadgeCandidateLike {
  id: string;
  anchorX: number;
  anchorY: number;
  priority: number;
}

/**
 * Computes the visible world-space AABB for the current camera viewport plus a
 * configurable safety margin (so trailing carriages don't pop at screen edges).
 */
export function computeWorldViewportBounds(
  cameraX: number,
  cameraY: number,
  cameraScale: number,
  screenWidth: number,
  screenHeight: number,
  marginWorldPx = 140
): WorldViewportBounds {
  const safeScale = Math.max(0.1, cameraScale);
  const halfW = (screenWidth * 0.5) / safeScale + marginWorldPx;
  const halfH = (screenHeight * 0.5) / safeScale + marginWorldPx;
  return {
    minX: cameraX - halfW,
    maxX: cameraX + halfW,
    minY: cameraY - halfH,
    maxY: cameraY + halfH,
  };
}

/** Fast O(1) point-in-AABB frustum check. */
export function isPointInBounds(x: number, y: number, bounds: WorldViewportBounds): boolean {
  return x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY;
}

/**
 * Selects rendering Level of Detail based on camera zoom and active fleet size:
 * - 'full'      : close zoom (>= 1.1) or small fleets (<= 18 active trains)
 * - 'compact'   : mid zoom (0.62 .. 1.1) with > 18 active trains (stride-2 carriages, capped badges)
 * - 'strategic' : wide island zoom (< 0.62) with > 18 active trains (compact locomotive marker only, priority badges only)
 */
export function getTrainLodTier(cameraScale: number, activeTrainCount: number): TrainLodTier {
  if (activeTrainCount <= 18 || cameraScale >= 1.1) return 'full';
  if (cameraScale >= 0.62) return 'compact';
  return 'strategic';
}

/**
 * Returns the carriage sampling stride for a given LOD tier:
 * - 1: render every carriage
 * - 2: render every 2nd carriage (widened slightly to preserve visual consist length)
 * - 0: skip individual carriages (locomotive marker only)
 */
export function getCarriageStrideForLod(lod: TrainLodTier): 0 | 1 | 2 {
  if (lod === 'full') return 1;
  if (lod === 'compact') return 2;
  return 0;
}

/**
 * Returns the maximum number of normal (non-priority) floating train badges
 * permitted for the active LOD tier. Priority badges (selected, followed, alert)
 * are always shown regardless of this cap.
 */
export function getBadgeBudgetForLod(lod: TrainLodTier): number {
  if (lod === 'full') return 32;
  if (lod === 'compact') return 20;
  return 0;
}

/**
 * Filters floating badge inputs to guarantee:
 * 1. Every high-priority train (priority <= 1: selected, followed, or alert) is ALWAYS included.
 * 2. Normal trains (priority > 1) are capped to `maxNormalBadges`, keeping those closest to the
 *    camera center with deterministic tie-breaking by train ID to avoid flickering.
 */
export function selectVisibleBadgeCandidates<T extends BadgeCandidateLike>(
  inputs: T[],
  centerX: number,
  centerY: number,
  maxNormalBadges: number
): T[] {
  if (inputs.length === 0) return [];

  const priorityItems: T[] = [];
  const normalItems: T[] = [];

  for (let i = 0; i < inputs.length; i++) {
    const item = inputs[i];
    if (item.priority <= 1) {
      priorityItems.push(item);
    } else {
      normalItems.push(item);
    }
  }

  if (maxNormalBadges <= 0 || normalItems.length === 0) {
    return priorityItems;
  }

  if (normalItems.length <= maxNormalBadges) {
    return priorityItems.length === 0 ? normalItems : [...priorityItems, ...normalItems];
  }

  normalItems.sort((a, b) => {
    const da = (a.anchorX - centerX) ** 2 + (a.anchorY - centerY) ** 2;
    const db = (b.anchorX - centerX) ** 2 + (b.anchorY - centerY) ** 2;
    if (da !== db) return da - db;
    return a.id.localeCompare(b.id);
  });

  const selectedNormal = normalItems.slice(0, maxNormalBadges);
  return priorityItems.length === 0 ? selectedNormal : [...priorityItems, ...selectedNormal];
}
