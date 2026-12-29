import { afterEach, describe, expect, it } from 'vitest';
import { migrateLoadedSave } from '../store/useGameStore';
import { command, initialDraft, path } from './commuter';
import { getRecommendedFares } from './economy';
import { createNewGame, createRouteAction, tickSimulation } from './engine';
import { hasDepotAccess } from './facilities';
import { INITIAL_SEGMENTS } from './javaData';
import {
  clearLocalDraftOverrides,
  createEmptyMapOverrideBundle,
  getActiveMapOverrides,
  getBundledMapOverrides,
  isConnectingTrack,
  isDefaultMapBundle,
  resolveMapSegmentIds,
  setActiveMapOverrides,
} from './mapOverrides';
import { compactGameState, expandGameState } from './stateCompact';
import type { CompanyProfile, GameState } from './types';

function makeGame(gameMode: CompanyProfile['gameMode']): GameState {
  return createNewGame(
    {
      name: 'Peta Default',
      code: 'PD',
      primaryColor: '#005a9c',
      accentColor: '#ec7d00',
      tempoMode: 'easy',
      startingHub: 'west',
      gameMode,
      createdAtRealMs: 1_700_000_000_000,
    },
    1_700_000_000_000,
    2026
  );
}

describe('default map', () => {
  afterEach(() => {
    clearLocalDraftOverrides();
  });

  it('is the active map of a new game', () => {
    const g = makeGame('career');
    const map = getBundledMapOverrides();
    expect(Object.keys(map.newSegments).length).toBeGreaterThan(0);
    for (const id of Object.keys(map.newStations)) expect(g.stations[id]).toBeDefined();
    for (const id of Object.keys(map.newSegments)) expect(g.segments[id]).toBeDefined();
    for (const id of map.deletedSegmentIds) expect(g.segments[id]).toBeUndefined();
  });

  it('costs the same to open and upgrade as the sections it replaces', () => {
    const { segments } = makeGame('career');
    for (const base of INITIAL_SEGMENTS) {
      if (segments[base.id]) continue;
      const parts = resolveMapSegmentIds(segments, [base.id]).map((id) => segments[id]);
      expect(parts.length, base.id).toBeGreaterThan(0);
      const sum = (key: 'unlockCost' | 'doubleTrackCost' | 'electrificationCost') =>
        parts.reduce((total, seg) => total + (seg[key] ?? 0), 0);
      expect(sum('unlockCost'), base.id).toBe(base.unlockCost);
      expect(sum('doubleTrackCost'), base.id).toBe(base.doubleTrackCost ?? 0);
      expect(sum('electrificationCost'), base.id).toBe(base.electrificationCost ?? 0);
      expect(parts.every((seg) => seg.isElectrified === Boolean(base.isElectrified)), base.id).toBe(true);
    }
  });

  it('opens connecting tracks only when both ends are open', () => {
    const g = makeGame('career');
    for (const seg of Object.values(g.segments).filter(isConnectingTrack)) {
      const open = [seg.fromId, seg.toId].every((id) => g.stations[id].unlocked);
      expect(seg.unlocked, seg.id).toBe(open);
    }
  });

  it('keeps unlocks and upgrades through a save, without storing the whole map', () => {
    const g = makeGame('career');
    const segId = 'SEG_KDO_SLO_A_670';
    const upgraded: GameState = {
      ...g,
      segments: {
        ...g.segments,
        [segId]: { ...g.segments[segId], unlocked: true, isElectrified: true },
      },
    };
    const compacted = JSON.parse(JSON.stringify(compactGameState(upgraded)));
    expect(compacted.__mapOverrides).toBeUndefined();
    const loaded = expandGameState(compacted)!;
    expect(loaded.segments[segId]).toMatchObject({ unlocked: true, isElectrified: true });
    expect(Object.keys(loaded.segments).sort()).toEqual(Object.keys(g.segments).sort());
    expect(Object.keys(loaded.stations).sort()).toEqual(Object.keys(g.stations).sort());
  });

  it('carries progress of a save from before the map over to the tracks that replace it', () => {
    setActiveMapOverrides(createEmptyMapOverrideBundle(), false);
    const before = makeGame('career');
    expect(before.segments.SEG_KDO_SLO).toBeDefined();
    const opened: GameState = {
      ...before,
      segments: {
        ...before.segments,
        SEG_KDO_SLO: { ...before.segments.SEG_KDO_SLO, unlocked: true, isElectrified: true },
      },
    };
    const save = JSON.parse(JSON.stringify(compactGameState(opened)));

    clearLocalDraftOverrides();
    const loaded = expandGameState(save)!;
    expect(loaded.segments.SEG_KDO_SLO).toBeUndefined();
    for (const id of ['SEG_KDO_SLO_A_670', 'SEG_KDO_SLO_B_670']) {
      expect(loaded.segments[id]).toMatchObject({ unlocked: true, isElectrified: true });
    }
    expect(loaded.segments.SEG_SLO_SK_A_630.unlocked).toBe(before.segments.SEG_SLO_SK.unlocked);
  });

  it('repairs routes and commuter lines of a save from before the map', () => {
    setActiveMapOverrides(createEmptyMapOverrideBundle(), false);
    let before: GameState = { ...makeGame('sandbox'), cash: 1e12 };
    before = createRouteAction(before, {
      name: 'Gambir - Bandung',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    for (const [from, to, via] of [
      ['JAKK', 'MRI', 'GMR'],
      ['MRI', 'MRI', 'KPB'],
    ]) {
      before = command(before, {
        type: 'launch',
        draft: { ...initialDraft(), from, to, via, depot: 'MRI', minutes: [400] },
      });
    }
    expect(before.commuter?.lines).toHaveLength(2);
    const save = JSON.parse(JSON.stringify(compactGameState(before)));

    clearLocalDraftOverrides();
    let loaded = migrateLoadedSave(expandGameState(save)!);
    const used = [
      ...Object.values(loaded.routes).map((r) => ({ stations: r.stationIds, segments: r.segmentIds })),
      ...loaded.commuter!.lines,
    ];
    expect(used).toHaveLength(3);
    for (const { stations, segments } of used) {
      expect(segments).toHaveLength(stations.length - 1);
      segments.forEach((id, i) => {
        const seg = loaded.segments[id];
        expect(seg?.unlocked, id).toBe(true);
        expect([seg.fromId, seg.toId].sort()).toEqual([stations[i], stations[i + 1]].sort());
      });
    }
    for (let i = 0; i < 200; i++) loaded = tickSimulation(loaded, 60, 0, false).state;
    expect(loaded.commuter!.lines.every((line) => line.total.trips > 0)).toBe(true);
  });

  it('recognizes the Track Editor draft it was made from, but not an edited one', () => {
    const draft = structuredClone(getBundledMapOverrides());
    for (const seg of Object.values(draft.newSegments)) {
      delete seg.replacesSegmentId;
      seg.unlockCost = 0;
      seg.isElectrified = false;
    }
    expect(isDefaultMapBundle(draft)).toBe(true);
    setActiveMapOverrides(draft, false);
    expect(getActiveMapOverrides().newSegments).toEqual(getBundledMapOverrides().newSegments);

    draft.stations.JNG = { ...draft.stations.JNG, lat: -6.3 };
    expect(isDefaultMapBundle(draft)).toBe(false);
  });

  it('serves commuter lines from the separate depot nodes', () => {
    const g = makeGame('sandbox');
    for (const id of ['JAKK', 'MRI', 'JNG']) expect(hasDepotAccess(g, id), id).toBe(true);
    expect(hasDepotAccess(g, 'GMR')).toBe(false);
    expect(path(g, 'DP_DMRI', 'MRI')).toBeDefined();
  });

  it('sends commuter and intercity trains over their own parallel tracks', () => {
    const g = makeGame('sandbox');
    const segmentsOf = (toId: string, serviceType?: 'commuter') => {
      const next = createRouteAction(g, {
        name: 'Uji Jalur',
        fromId: 'MRI',
        toId,
        fares: getRecommendedFares(100),
        serviceType,
      });
      return Object.values(next.routes)[0].segmentIds;
    };
    const commuter = segmentsOf('CKR', 'commuter');
    expect(commuter).toContain('SEG_CUSTOM_BKS_JNC_BKS_BKST_401_63290');
    expect(commuter).toContain('SEG_CUSTOM_JNC_MTM_CKR_780_CKR_99944');
    const intercity = segmentsOf('CKP');
    expect(intercity).toContain('SEG_BKS_BKST_A_401');
    expect(intercity).toContain('SEG_MTM_CKR_B_780');
    expect(intercity).toContain('SEG_CUSTOM_CKR_JNC_CKR_LMB_671_29469');
  });
});
