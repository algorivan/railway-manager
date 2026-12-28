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
