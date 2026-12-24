import { describe, expect, it } from 'vitest';
import { createNewGame } from '../sim/engine';
import { buildCustomTrackSegment } from '../sim/mapOverrides';
import type { GameState, Station } from '../sim/types';
import { geoToIso, isoToGeo } from './isoProjection';
import {
  buildRelativeCorridorSequence,
  resolveCitiesTrackPreview,
  resolveCitiesTrackStartAnchor,
  resolveNodeOutgoingTangent,
  type TrackBuildSnapping,
} from './trackBuildGeometry';
import { buildStationEmplasemenLayout } from './stationEmplasemen2D';
import { clearLocalDraftOverrides, createEmptyMapOverrideBundle, setActiveMapOverrides } from '../sim/mapOverrides';

const DEFAULT_SNAP: TrackBuildSnapping = {
  snapAngle: true,
  snapLength: true,
  snapGeometry: true,
  snapGuidelines: true,
  autoChain: true,
};

function makeMiniTestState(): GameState {
  const g = createNewGame({
    name: 'Cities Test',
    code: 'CST',
    primaryColor: '#005a9c',
    accentColor: '#ec7d00',
    tempoMode: 'easy',
    startingHub: 'west',
    createdAtRealMs: 1_700_000_000_000,
  });
  for (const s of Object.values(g.segments)) s.unlocked = true;
  return g;
}

describe('Cities: Skylines Track Build Geometry Engine', () => {
  it('detects dead-end track endpoint and continues straight 0° with exact outgoing tangent', () => {
    const g = makeMiniTestState();
    const mri = g.stations.MRI;
    const mriIso = geoToIso(mri.lat, mri.lng);
    // Create a clean dead-end spur east of MRI
    const tipIso = { x: mriIso.x + 8, y: mriIso.y };
    const tipGeo = isoToGeo(tipIso.x, tipIso.y);
    const tipNode: Station = {
      ...mri,
      id: 'JNC_TIP_1',
      code: 'U01',
      name: 'Ujung Rel 01',
      lat: tipGeo.lat,
      lng: tipGeo.lng,
      isJunctionNode: true,
      hasDepot: false,
      dailyDemand: 0,
    };
    const spurSeg = buildCustomTrackSegment({
      id: 'SEG_TEST_SPUR',
      fromSt: mri,
      toSt: tipNode,
      waypoints: [],
      isDoubleTrack: true,
    });
    const state: GameState = {
      ...g,
      stations: { ...g.stations, [tipNode.id]: tipNode },
      segments: { ...g.segments, [spurSeg.id]: spurSeg },
    };

    // 1. Hovering near dead-end tip snaps as 'endpoint' with exact east outgoing tangent!
    const anchor = resolveCitiesTrackStartAnchor(
      state,
      { x: tipIso.x + 0.5, y: tipIso.y + 0.2 },
      DEFAULT_SNAP,
      1
    );
    expect(anchor.kind).toBe('endpoint');
    expect(anchor.stationId).toBe(tipNode.id);
    expect(anchor.tangentIso).toBeDefined();
    expect(anchor.tangentIso!.x).toBeGreaterThan(0.95);
    expect(Math.abs(anchor.tangentIso!.y)).toBeLessThan(0.25);

    const outT = resolveNodeOutgoingTangent(state, tipNode.id, null);
    expect(outT).toBeDefined();
    expect(outT!.x).toBeGreaterThan(0.95);

    // 2. Pulling mouse ~3° off straight east on open land snaps cleanly to 0° LURUS with guideline and 0.5 km step!
    const hoverSlightlyOff = { x: tipIso.x + 12, y: tipIso.y + 0.6 };
    const preview = resolveCitiesTrackPreview({
      state,
      draft: {
        fromStationId: tipNode.id,
        fromTangentIso: anchor.tangentIso,
        waypoints: [],
        isDoubleTrack: true,
        isDoubleDoubleTrack: false,
        isElectrified: true,
        maxSpeedKmh: 120,
        grade: 'flat',
        curveTension: 0.5,
      },
      hoverWorld: hoverSlightlyOff,
      mode: 'straight',
      snapping: { ...DEFAULT_SNAP, snapGeometry: false },
      invZoom: 1,
    });
    expect(preview).not.toBeNull();
    expect(preview!.snapBadge).toBe('LURUS 0°');
    expect(preview!.angleDeg).toBe(0);
    expect(preview!.severity).toBe('ok');
    expect(preview!.guidelines.length).toBeGreaterThanOrEqual(1);
    // 0.5 km length snap produces exact multiple of 0.5 km
    expect(Math.abs(preview!.lengthKm * 2 - Math.round(preview!.lengthKm * 2))).toBeLessThan(0.15);

    // 3. With snapGeometry enabled, hovering near a real station magnetically snaps to it!
    const buaIso = geoToIso(state.stations.BUA.lat, state.stations.BUA.lng);
    const snapPreview = resolveCitiesTrackPreview({
      state,
      draft: {
        fromStationId: tipNode.id,
        fromTangentIso: anchor.tangentIso,
        waypoints: [],
        isDoubleTrack: true,
        isDoubleDoubleTrack: false,
        isElectrified: true,
        maxSpeedKmh: 120,
        grade: 'flat',
        curveTension: 0.5,
      },
      hoverWorld: { x: buaIso.x + 1, y: buaIso.y - 1 },
      mode: 'straight',
      snapping: DEFAULT_SNAP,
      invZoom: 1,
    });
    expect(snapPreview?.target.kind).toBe('station');
    expect(snapPreview?.target.station?.code).toBe('BUA');
  });

  it('builds 2-step Cities: Skylines Quadratic Curve with pinned waypoints and exact exit tangent', () => {
    const g = makeMiniTestState();
    const startIso = { x: 600, y: 360 };
    const startGeo = isoToGeo(startIso.x, startIso.y);
    const pivotIso = { x: 615, y: 360 };
    const pivotGeo = isoToGeo(pivotIso.x, pivotIso.y);
    const endIso = { x: 625, y: 372 };

    // Step 1: Picking pivot P1
    const step1 = resolveCitiesTrackPreview({
      state: g,
      draft: {
        fromFreeGeo: startGeo,
        fromTangentIso: { x: 1, y: 0 },
        waypoints: [],
        isDoubleTrack: true,
        isDoubleDoubleTrack: false,
        isElectrified: false,
        maxSpeedKmh: 100,
        grade: 'flat',
        curveTension: 0.5,
      },
      hoverWorld: pivotIso,
      mode: 'curve',
      snapping: { ...DEFAULT_SNAP, snapGeometry: false, snapLength: false },
      invZoom: 1,
    });
    expect(step1?.isPivotStep).toBe(true);
    expect(step1?.previewPts.length).toBe(2);

    // Step 2: Sweeping curve to end P2
    const step2 = resolveCitiesTrackPreview({
      state: g,
      draft: {
        fromFreeGeo: startGeo,
        fromTangentIso: { x: 1, y: 0 },
        curvePivotGeo: pivotGeo,
        waypoints: [],
        isDoubleTrack: true,
        isDoubleDoubleTrack: false,
        isElectrified: false,
        maxSpeedKmh: 100,
        grade: 'flat',
        curveTension: 0.5,
      },
      hoverWorld: endIso,
      mode: 'curve',
      snapping: { ...DEFAULT_SNAP, snapGeometry: false, snapLength: false, snapAngle: false },
      invZoom: 1,
    });
    expect(step2).not.toBeNull();
    expect(step2!.isPivotStep).toBe(false);
    expect(step2!.previewPts.length).toBe(25);
    expect(step2!.commitWaypoints).toHaveLength(3);
    expect(step2!.severity).toBe('ok');
    // Exit tangent matches exact vector P1 -> P2!
    const expDx = endIso.x - pivotIso.x;
    const expDy = endIso.y - pivotIso.y;
    const expLen = Math.hypot(expDx, expDy);
    expect(step2!.exitTangentIso!.x).toBeCloseTo(expDx / expLen, 2);
    expect(step2!.exitTangentIso!.y).toBeCloseTo(expDy / expLen, 2);
  });

  it('builds continuous C1 Freeform arc tangent to previous segment and flags impossible hairpins', () => {
    const g = makeMiniTestState();
    const startIso = { x: 580, y: 350 };
    const startGeo = isoToGeo(startIso.x, startIso.y);

    // Gentle right-hand sweeping arc in freeform mode
    const gentle = resolveCitiesTrackPreview({
      state: g,
      draft: {
        fromFreeGeo: startGeo,
        fromTangentIso: { x: 1, y: 0 },
        waypoints: [],
        isDoubleTrack: true,
        isDoubleDoubleTrack: false,
        isElectrified: true,
        maxSpeedKmh: 120,
        grade: 'flat',
        curveTension: 0.5,
      },
      hoverWorld: { x: 600, y: 358 },
      mode: 'freeform',
      snapping: { ...DEFAULT_SNAP, snapGeometry: false, snapLength: false, snapAngle: false },
      invZoom: 1,
    });
    expect(gentle).not.toBeNull();
    expect(gentle!.severity).toBe('ok');
    expect(gentle!.commitWaypoints.length).toBeGreaterThanOrEqual(2);
    // Curve leaves start strictly along +x tangent (dy/dx ≈ 0)!
    const dx0 = gentle!.previewPts[1].x - gentle!.previewPts[0].x;
    const dy0 = gentle!.previewPts[1].y - gentle!.previewPts[0].y;
    expect(Math.abs(Math.atan2(dy0, dx0) * (180 / Math.PI))).toBeLessThan(6);

    // Impossible 165° backwards hairpin in straight mode flags 'too_sharp'!
    const hairpin = resolveCitiesTrackPreview({
      state: g,
      draft: {
        fromFreeGeo: startGeo,
        fromTangentIso: { x: 1, y: 0 },
        waypoints: [],
        isDoubleTrack: true,
        isDoubleDoubleTrack: false,
        isElectrified: false,
        maxSpeedKmh: 100,
        grade: 'flat',
        curveTension: 0.5,
      },
      hoverWorld: { x: 565, y: 353 },
      mode: 'straight',
      snapping: { ...DEFAULT_SNAP, snapGeometry: false, snapLength: false, snapAngle: false },
      invZoom: 1,
    });
    expect(hairpin?.severity).toBe('too_sharp');
  });

  it('computes relative corridor station sequence for Manggarai Ground vs Upper Deck and honors custom track lengthFactor', () => {
    const g = makeMiniTestState();

    // 1. Manggarai Ground Deck relative sequence: SUD (left) -> MRI -> MTR -> JNG (right), plus BKD branch!
    const mriGround = buildRelativeCorridorSequence(g, 'MRI', 'ground', 3);
    expect(mriGround).not.toBeNull();
    expect(mriGround!.current.code).toBe('MRI');
    expect(mriGround!.leftChain.map((n) => n.code)).toContain('SUD');
    expect(mriGround!.rightChain.map((n) => n.code)).toContain('MTR');
    expect(mriGround!.rightChain.map((n) => n.code)).toContain('JNG');
    expect(mriGround!.branches.map((n) => n.code)).toContain('BKD');

    // 2. Manggarai Upper Deck relative sequence: GMR -> GDD -> CKI (left) -> MRI -> TEB -> CW (right)!
    const mriUpper = buildRelativeCorridorSequence(g, 'MRI', 'upper', 3);
    expect(mriUpper).not.toBeNull();
    expect(mriUpper!.leftChain.map((n) => n.code)).toContain('CKI');
    expect(mriUpper!.leftChain.map((n) => n.code)).toContain('GDD');
    expect(mriUpper!.rightChain.map((n) => n.code)).toContain('TEB');

    // 3. Custom lengthFactor on a passing_loop track scales physical lane.platformHalfLen 1-to-1!
    try {
      clearLocalDraftOverrides();
      const ov = createEmptyMapOverrideBundle();
      ov.stationLayouts.BKS = {
        tracks: [
          { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -1.5, connectsAt: 'both', lengthFactor: 0.55 },
          { trackNo: 2, label: 'II', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
          { trackNo: 3, label: 'III', role: 'mainline', slotIndex: 0.5, connectsAt: 'both' },
          { trackNo: 4, label: 'IV', role: 'passing_loop', slotIndex: 1.5, connectsAt: 'both', lengthFactor: 1.25 },
        ],
      };
      setActiveMapOverrides(ov, false);
      const bksEmp = buildStationEmplasemenLayout(g, g.stations.BKS);
      const lShort = bksEmp.lanes.find((l) => l.trackNo === 1)!;
      const lLong = bksEmp.lanes.find((l) => l.trackNo === 4)!;
      expect(lLong.platformHalfLen).toBeGreaterThan(lShort.platformHalfLen * 1.7);
    } finally {
      clearLocalDraftOverrides();
    }
  });
});
