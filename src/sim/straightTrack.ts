export interface StationLaneCandidate {
  trackNo?: number;
  role: string;
  /** Lateral position in the station frame */
  across: number;
}

/**
 * Lateral slack (world px, 1/6 of the track pitch) below which two tracks count as equally straight.
 * Throat rails sit a few hundredths of a pixel off the ideal track centre on curved approaches.
 */
const STRAIGHTNESS_TOLERANCE = 0.06;

/**
 * Picks the numbered platform track that lets a non-stopping train run through with the least sideways
 * movement: the extra lateral distance over `entryAcross -> track -> exitAcross` compared with going
 * directly from the entry rail to the exit rail. A track lying between both rails costs nothing.
 *
 * Ties go to `tieBreakOrder` (the station's own directional preference), then to the track closest to the
 * entry rail.
 */
export function pickStraightestTrack(params: {
  lanes: readonly StationLaneCandidate[];
  entryAcross: number;
  exitAcross: number;
  /** Only these tracks may be used (explicit player rule) */
  allowedTracks?: readonly number[];
  forbiddenTracks?: ReadonlySet<number>;
  tieBreakOrder?: readonly number[];
}): number | null {
  const { entryAcross, exitAcross, allowedTracks, forbiddenTracks, tieBreakOrder = [] } = params;
  const direct = Math.abs(entryAcross - exitAcross);
  const candidates = params.lanes
    .filter(
      (l): l is StationLaneCandidate & { trackNo: number } =>
        typeof l.trackNo === 'number' &&
        (l.role === 'mainline' || l.role === 'passing_loop') &&
        (!allowedTracks || allowedTracks.includes(l.trackNo)) &&
        !forbiddenTracks?.has(l.trackNo)
    )
    .map((l) => ({
      trackNo: l.trackNo,
      detour: Math.abs(l.across - entryAcross) + Math.abs(l.across - exitAcross) - direct,
      entryShift: Math.abs(l.across - entryAcross),
      rank: tieBreakOrder.includes(l.trackNo) ? tieBreakOrder.indexOf(l.trackNo) : Infinity,
    }));
  if (candidates.length === 0) return null;
  const least = Math.min(...candidates.map((c) => c.detour));
  const straightest = candidates.filter((c) => c.detour <= least + STRAIGHTNESS_TOLERANCE);
  straightest.sort((a, b) =>
    a.rank === b.rank ? a.entryShift - b.entryShift || a.trackNo - b.trackNo : a.rank - b.rank
  );
  return straightest[0].trackNo;
}
