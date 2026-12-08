import { getStationPlatformCount } from '../sim/engine';
import type { Station } from '../sim/types';
import type { TrackLayoutSlot } from './types';

export const GAMBIR_VIADUCT_ELEVATION_Y = 8.4;

/**
 * Computes Stasiun Gambir's authentic elevated island-platform layout:
 * Track 1 | Island Platform A (1 & 2) | Track 2 | Gap | Track 3 | Island Platform B (3 & 4) | Track 4
 * (scales cleanly if platformCount is expanded beyond 4).
 */
export function computeGambirElevatedLayout(station: Station): {
  platformCount: number;
  trackSlots: Map<number, TrackLayoutSlot>;
  platforms: Array<{ x: number; width: number; tracks: number[] }>;
  minX: number;
  maxX: number;
  depotTrackX: number | null;
} {
  const platformCount = Math.max(4, getStationPlatformCount(station));
  const trackSlots = new Map<number, TrackLayoutSlot>();
  const platforms: Array<{ x: number; width: number; tracks: number[] }> = [];

  // Pair tracks around wide island platforms: (1,2), (3,4), (5,6)...
  let cursorX = -15.0;
  for (let p = 0; p < Math.ceil(platformCount / 2); p++) {
    const leftTrack = p * 2 + 1;
    const rightTrack = p * 2 + 2;

    trackSlots.set(leftTrack, { trackIndex: leftTrack, x: cursorX, isDepotSiding: false });
    const platX = cursorX + 5.8;
    const platW = 7.2;

    if (rightTrack <= platformCount) {
      trackSlots.set(rightTrack, {
        trackIndex: rightTrack,
        x: platX + 5.8,
        isDepotSiding: false,
      });
      platforms.push({ x: platX, width: platW, tracks: [leftTrack, rightTrack] });
      cursorX = platX + 5.8 + 5.4;
    } else {
      platforms.push({ x: platX, width: platW, tracks: [leftTrack] });
      cursorX = platX + 5.8;
    }
  }

  const xs = Array.from(trackSlots.values()).map((s) => s.x);
  const minX = Math.min(...xs);
  const maxTrackX = Math.max(...xs);
  const platformEdgeX = Math.max(...platforms.map((platform) => platform.x + platform.width / 2));

  // Elevated stabling pocket track on far east edge if station has depot
  let depotTrackX: number | null = null;
  if (station.hasDepot) {
    depotTrackX = Math.max(maxTrackX + 6.2, platformEdgeX + 3.2);
    trackSlots.set(0, { trackIndex: 0, x: depotTrackX, isDepotSiding: true });
  }

  return {
    platformCount,
    trackSlots,
    platforms,
    minX,
    maxX: Math.max(platformEdgeX, depotTrackX ?? maxTrackX),
    depotTrackX,
  };
}
