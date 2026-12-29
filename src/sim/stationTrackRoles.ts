import { getActiveMapOverrides, type CustomEmplasemenTrackSpec } from './mapOverrides';
import type { TrainServiceCategory } from './types';

/**
 * What the numbered tracks of the big stations are used for. Track totals always follow the 3D station models
 * (`getStationPlatformCount`); these tables only split that total into boarding, relief and stabling tracks.
 * Tracks missing from both tables are boarding tracks. Depot and workshop sidings (`D1`, `BY1`, ...) are not numbered.
 */
export const STATION_STABLING_TRACKS: Readonly<Record<string, readonly number[]>> = {
  JAKK: [1, 2, 3],
  TPK: [5, 6],
  BKS: [8],
  SI: [3, 4, 5, 6],
  TNG: [5, 6],
  BST: [5, 6],
  YK: [6],
  SBI: [5, 6],
  CLP: [5, 6],
};

/** Relief tracks: trains may wait there for an overtake or pass through, but there is no platform. */
export const STATION_RELIEF_TRACKS: Readonly<Record<string, readonly number[]>> = {
  SMT: [6],
  CLP: [3, 4],
};

const NO_TRACKS: readonly number[] = [];
const NO_TRACK_SET: ReadonlySet<number> = new Set();

/** Roles of the numbered station tracks, the ones the 3D station models draw and count. */
export function isStationTrackRole(role: CustomEmplasemenTrackSpec['role']): boolean {
  return role === 'mainline' || role === 'passing_loop' || role === 'stabling_siding';
}

/** Tracks where idle trainsets are parked. A layout drawn in the map editor replaces the built-in table. */
export function getStationStablingTracks(stationId: string): readonly number[] {
  const customTracks = getActiveMapOverrides().stationLayouts[stationId]?.tracks;
  if (customTracks && customTracks.length > 0) {
    return customTracks.flatMap((t) =>
      t.role === 'stabling_siding' && typeof t.trackNo === 'number' ? [t.trackNo] : []
    );
  }
  return STATION_STABLING_TRACKS[stationId] ?? NO_TRACKS;
}

/** Numbered tracks where passengers cannot board: stabling tracks plus relief tracks without a platform. */
export function getStationNonBoardingTracks(stationId: string): readonly number[] {
  const custom = getActiveMapOverrides().stationLayouts[stationId];
  if (custom?.tracks && custom.tracks.length > 0) {
    const stabling = getStationStablingTracks(stationId);
    const served = new Set((custom.platforms ?? []).flatMap((p) => p.servesTracks));
    // A layout without any platform (a junction, or platforms not drawn yet) says nothing about boarding.
    if (served.size === 0) return stabling;
    return custom.tracks.flatMap((t) =>
      typeof t.trackNo === 'number' && (t.role === 'stabling_siding' || !served.has(t.trackNo))
        ? [t.trackNo]
        : []
    );
  }
  const stabling = STATION_STABLING_TRACKS[stationId];
  const relief = STATION_RELIEF_TRACKS[stationId];
  if (!stabling) return relief ?? NO_TRACKS;
  return relief ? [...relief, ...stabling] : stabling;
}

/**
 * Tracks a moving train is never routed onto. Stabling tracks are for parked trainsets only, and a passenger
 * train that stops also needs a platform.
 */
export function getTracksOffLimits(stationId: string, needsPlatform: boolean): ReadonlySet<number> {
  const tracks = needsPlatform ? getStationNonBoardingTracks(stationId) : getStationStablingTracks(stationId);
  return tracks.length > 0 ? new Set(tracks) : NO_TRACK_SET;
}

/** Whether the map editor lets this kind of service use a track. Tracks without a restriction are open to all. */
export function isTrackOpenToService(
  stationId: string,
  trackNo: number,
  service: TrainServiceCategory
): boolean {
  const allowed = getActiveMapOverrides().stationLayouts[stationId]?.tracks?.find(
    (t) => t.trackNo === trackNo
  )?.allowedServices;
  return !allowed || allowed.length === 0 || allowed.includes(service);
}
