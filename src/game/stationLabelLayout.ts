import type { StationClass } from '../sim/types';

export interface StationLabelInput {
  id: string;
  text: string;
  stationClass: StationClass;
  isMajorHub: boolean;
  isSelected: boolean;
  onActiveRoute: boolean;
  unlocked: boolean;
  /** World anchor coordinates of the label */
  worldX: number;
  worldY: number;
}

export interface StationLabelCollisionOptions {
  cameraScale: number;
  cameraX: number;
  cameraY: number;
  screenWidth: number;
  screenHeight: number;
  /** True when emplasemen overlay (>= 85% zoom) already draws on-map station signboards for unlocked stations */
  emplasemenOverlayActive: boolean;
  /** Station IDs whose full emplasemen signboard is currently drawn by the 85%+ overlay */
  emplasemenRenderedIds?: ReadonlySet<string>;
}

interface Rect2D {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function rectsOverlap(a: Rect2D, b: Rect2D): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

/**
 * Computes deterministic display priority for a station label:
 * 1. Selected station (highest — always visible!)
 * 2. Major hubs (`besar` / `isMajorHub`)
 * 3. Stations served by an active player route
 * 4. Medium (`menengah`) then small (`kecil`) stations
 */
export function computeStationLabelPriority(input: StationLabelInput): number {
  let score = 0;
  if (input.isSelected) score += 2000;
  if (input.stationClass === 'besar') score += 600;
  else if (input.isMajorHub) score += 480;
  else if (input.stationClass === 'menengah') score += 240;
  else score += 100;

  if (input.onActiveRoute) score += 320;
  if (input.unlocked) score += 50;
  return score;
}

/**
 * Estimates the screen-space AABB for a slanted (-30°) cartographic station label anchored at bottom-left.
 */
function estimateLabelScreenRect(
  input: StationLabelInput,
  screenX: number,
  screenY: number
): Rect2D {
  const fontPx = input.stationClass === 'besar' ? 11.5 : 9.5;
  const charW = fontPx * 0.62;
  const textW = Math.max(24, input.text.length * charW);
  const textH = fontPx + 3;
  // Slanted -30 deg: horizontal span ~ cos(30)*W + sin(30)*H, vertical lift ~ sin(30)*W + cos(30)*H
  const cos30 = 0.866;
  const sin30 = 0.5;
  const spanW = textW * cos30 + textH * sin30;
  const spanH = textW * sin30 + textH * cos30;
  const pad = 4;
  return {
    x0: screenX - pad,
    y0: screenY - spanH - pad,
    x1: screenX + spanW + pad,
    y1: screenY + pad,
  };
}

/**
 * Resolves station label visibility independently of symbol/track geometry via greedy priority-ordered
 * screen-space AABB collision rejection.
 * - Selected, major hub, and active-route stations always win crowded regions.
 * - Lower-priority labels are hidden when overlapping and automatically reappear as zoom increases space!
 */
export function resolveStationLabelVisibility(
  inputs: readonly StationLabelInput[],
  opts: StationLabelCollisionOptions
): Set<string> {
  const visibleIds = new Set<string>();
  const accepted: Rect2D[] = [];
  const halfW = opts.screenWidth * 0.5;
  const halfH = opts.screenHeight * 0.5;
  const margin = 120;

  const ranked = inputs
    .map((item) => ({ item, priority: computeStationLabelPriority(item) }))
    .sort((a, b) => b.priority - a.priority || a.item.id.localeCompare(b.item.id));

  for (const { item } of ranked) {
    // When the 85%+ emplasemen overlay already renders this station's detailed signboard, hide duplicate carto label
    if (
      opts.emplasemenOverlayActive &&
      item.unlocked &&
      opts.emplasemenRenderedIds?.has(item.id)
    ) {
      continue;
    }

    const sx = (item.worldX - opts.cameraX) * opts.cameraScale + halfW;
    const sy = (item.worldY - opts.cameraY) * opts.cameraScale + halfH;

    // Viewport culling (skip far off-screen labels cleanly)
    if (
      sx < -margin ||
      sx > opts.screenWidth + margin ||
      sy < -margin ||
      sy > opts.screenHeight + margin
    ) {
      continue;
    }

    const rect = estimateLabelScreenRect(item, sx, sy);

    // Selected station is ALWAYS shown even if crowded; all others must avoid colliding with higher-priority labels
    if (!item.isSelected) {
      let collides = false;
      for (let i = 0; i < accepted.length; i++) {
        if (rectsOverlap(rect, accepted[i])) {
          collides = true;
          break;
        }
      }
      if (collides) continue;
    }

    visibleIds.add(item.id);
    accepted.push(rect);
  }

  return visibleIds;
}
