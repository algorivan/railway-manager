import type { StationTrackPlan } from './stationPlans';

/**
 * Yogyakarta is an island station: tracks run on both sides of the old building. The first three
 * tracks lie on the street side, all others behind the building.
 */
const STREET_SIDE_TRACKS = 3;
const BUILDING_X = 30.8;
const BUILDING_WIDTH_M = 18.4;
const BUILDING_PLATFORM_WIDTH_M = 5;
/** Side platforms of the building start right at its walls. */
const BUILDING_PLATFORM_OFFSET_M = (BUILDING_WIDTH_M + BUILDING_PLATFORM_WIDTH_M) / 2;

export function computeYogyakartaTracks(trackCount: number): StationTrackPlan {
  const slots: StationTrackPlan['slots'] = [];
  const platforms: StationTrackPlan['platforms'] = [{ x: -5.4, width: 6.4, isSide: true, tracks: [1] }];
  const addTrack = (trackIndex: number, x: number) => {
    if (trackIndex <= trackCount) slots.push({ trackIndex, x, isDepotSiding: false, isFreightSiding: false });
  };
  const addIsland = (x: number, tracks: number[]) => {
    const served = tracks.filter((track) => track <= trackCount);
    if (served.length > 0) platforms.push({ x, width: 5.4, isSide: false, tracks: served });
  };

  addTrack(1, 0);
  addTrack(2, 4.5);
  addIsland(9.5, [2, 3]);
  addTrack(STREET_SIDE_TRACKS, 14.5);
  platforms.push(
    { x: BUILDING_X - BUILDING_PLATFORM_OFFSET_M, width: BUILDING_PLATFORM_WIDTH_M, isSide: true, edge: -1, tracks: [3] },
    { x: BUILDING_X + BUILDING_PLATFORM_OFFSET_M, width: BUILDING_PLATFORM_WIDTH_M, isSide: true, edge: 1, tracks: [4] }
  );

  let x = BUILDING_X + BUILDING_PLATFORM_OFFSET_M + 4.8;
  addTrack(4, x);
  for (let track = 5; track <= trackCount; track += 2) {
    addTrack(track, x + 4.5);
    addIsland(x + 9.5, [track, track + 1]);
    addTrack(track + 1, x + 14.5);
    x += 14.5;
  }
  const outer = Math.max(...slots.map((slot) => slot.x), ...platforms.map((plat) => plat.x + 1));
  return { slots, platforms, outerX: outer + 1 };
}
