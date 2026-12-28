import type { TrackLayoutSlot } from './types';

interface PlatformPlacement {
  x: number;
  tracks: readonly number[];
}

/** Records on every track slot which side (-1 or +1 on the X axis) its platform stands on. */
export function assignPlatformSides(
  trackSlots: ReadonlyMap<number, TrackLayoutSlot>,
  platforms: readonly PlatformPlacement[]
): void {
  for (const platform of platforms) {
    for (const track of platform.tracks) {
      const slot = trackSlots.get(track);
      if (slot && slot.platformSide === undefined) slot.platformSide = platform.x < slot.x ? -1 : 1;
    }
  }
}

/**
 * Removes platforms from tracks where nobody boards (stabling and relief tracks). An island between a boarding
 * track and such a track keeps only the edge at the boarding track.
 */
export function withoutUnusedPlatformEdges<T extends PlatformPlacement & { isSide: boolean; edge?: -1 | 1 }>(
  platforms: readonly T[],
  trackSlots: ReadonlyMap<number, TrackLayoutSlot>,
  nonBoardingTracks: readonly number[]
): T[] {
  if (nonBoardingTracks.length === 0) return [...platforms];
  return platforms.flatMap((platform) => {
    const tracks = platform.tracks.filter((track) => !nonBoardingTracks.includes(track));
    if (tracks.length === platform.tracks.length) return [platform];
    const slot = trackSlots.get(tracks[0]);
    if (!slot) return [];
    return [{ ...platform, tracks, isSide: true, edge: slot.x < platform.x ? (-1 as const) : (1 as const) }];
  });
}
