import { describe, expect, it } from 'vitest';
import { resolveMapSegmentIds } from './mapOverrides';
import { computeConsistMetrics, getRecommendedFares } from './economy';
import {
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  findShortestUnlockedPath,
  fulfillResearchComponentAction,
  fundResearchGrantAction,
  getCorridorBundleForSegment,
  getDepotWorkshopUpgradeCost,
  getDoubleTrackUpgradeCost,
  getStationPlatformUpgradeCost,
  unlockResearchNodeAction,
  upgradeSegmentDoubleTrackAction,
  upgradeServiceSlotsAction,
  upgradeStationPlatformsAction,
} from './engine';
import {
  ALL_EXPANSION_IDS,
  ALL_RESEARCH_NODE_IDS,
  JABODETABEK_FOCUS_STATION_IDS,
  JABODETABEK_RING_LOCKED_STATION_IDS,
  JABODETABEK_RING_SEGMENT_IDS,
  canUnlockResearchNode,
  getResearchNodeComponents,
  getResearchPath,
  getResearchState,
  RESEARCH_TREE_NODES,
  isCarriageUnlockedByResearch,
  isExpansionUnlocked,
  isLocoUnlockedByResearch,
} from './researchTree';
import {
  deleteSaveSlot,
  listAllSaveSlots,
  loadGameFromSlot,
  saveGameToSlot,
} from './storage';

function makeCareer(seed = 101) {
  return createNewGame(
    {
      name: 'Nusantara Karir',
      code: 'NK',
      primaryColor: '#005a9c',
      accentColor: '#ec7d00',
      tempoMode: 'easy',
      startingHub: 'west',
      gameMode: 'career',
      createdAtRealMs: 1000,
    },
    seed
  );
}

function makeSandbox(seed = 202) {
  return createNewGame(
    {
      name: 'Sandbox Bebas',
      code: 'SBX',
      primaryColor: '#005a9c',
      accentColor: '#0f766e',
      tempoMode: 'easy',
      startingHub: 'west',
      gameMode: 'sandbox',
      createdAtRealMs: 2000,
    },
    seed
  );
}

describe('R&D Tech Tree (Gen 1-3), Career Expansions, Jabodetabek Ring Lock & 4 Save Slots', () => {
  it('keeps a separate infrastructure root and gives every research dependency an earlier tier', () => {
    expect(getResearchState(makeCareer()).unlockedNodeIds).toEqual(['rd_base_ops', 'rd_infra_foundation']);
    for (const node of RESEARCH_TREE_NODES) {
      const path = getResearchPath(node.id);
      expect(path.at(-1)?.id).toBe(node.id);
      expect(new Set(path.map((entry) => entry.id)).size).toBe(path.length);
      for (const prerequisite of node.prereqIds) {
        expect(path.find((entry) => entry.id === prerequisite)?.tier).toBeLessThan(node.tier);
      }
    }
  });

  it('preserves previously unlocked licenses when adding the infrastructure root to an older save', () => {
    const game = makeCareer();
    const saved = {
      ...game,
      research: {
        ...getResearchState(game),
        unlockedNodeIds: ['rd_base_ops', 'rd_freight_ops'],
        unlockedExpansions: ['passenger', 'freight'] as (typeof ALL_EXPANSION_IDS)[number][],
      },
    };
    expect(getResearchState(saved).unlockedNodeIds).toEqual(['rd_base_ops', 'rd_freight_ops', 'rd_infra_foundation']);
    expect(isExpansionUnlocked(saved, 'freight')).toBe(true);
    expect(getResearchState(saved).unlockedNodeIds).not.toContain('rd_freight_terminal');
  });

  it('uses the same researched project prices for upgrades and their UI quotes', () => {
    const game = makeCareer();
    const station = game.stations.BD;
    const single = Object.values(game.segments).find((segment) =>
      segment.unlocked && !segment.isDoubleTrack && segment.doubleTrackCost > 0
    )!;
    const locked = Object.values(game.segments).find((segment) => !segment.unlocked && segment.unlockCost > 0)!;
    const upgraded = {
      ...game,
      research: {
        ...getResearchState(game),
        unlockedNodeIds: [...getResearchState(game).unlockedNodeIds,
          'rd_platform_standard', 'rd_track_survey', 'rd_double_track_planning', 'rd_depot_workshop'],
      },
    };

    const platform = getStationPlatformUpgradeCost(station, upgraded)!;
    const track = getDoubleTrackUpgradeCost(upgraded, single);
    const workshop = getDepotWorkshopUpgradeCost(upgraded);
    expect(platform).toBe(Math.round(getStationPlatformUpgradeCost(station)! * 0.85));
    expect(track).toBe(Math.round(getDoubleTrackUpgradeCost(game, single) * 0.85));
    expect(workshop).toBe(Math.round(getDepotWorkshopUpgradeCost(game) * 0.85));
    expect(getCorridorBundleForSegment(upgraded, locked.id)?.totalUnlockCost).toBe(
      Math.round(getCorridorBundleForSegment(game, locked.id)!.totalUnlockCost * 0.9)
    );
    expect(upgradeStationPlatformsAction(upgraded, station.id).cash).toBe(game.cash - platform);
    expect(upgradeSegmentDoubleTrackAction(upgraded, single.id).cash).toBe(game.cash - track);
    expect(upgradeServiceSlotsAction(upgraded).cash).toBe(game.cash - workshop);
  });

  it('Career Mode starts at Gen 1 (CC201 + K3 106 ×5 + P) and blocks unresearched Gen 2/Gen 3 rolling stock', () => {
    const g = makeCareer();

    // Starter unlocked: CC201, K3_STD (K3 106), P_POWER
    expect(isLocoUnlockedByResearch(g, 'CC201')).toBe(true);
    expect(isCarriageUnlockedByResearch(g, 'K3_STD')).toBe(true);
    expect(isCarriageUnlockedByResearch(g, 'P_POWER')).toBe(true);

    // Locked until researched in R&D
    expect(isLocoUnlockedByResearch(g, 'CC203')).toBe(false);
    expect(isLocoUnlockedByResearch(g, 'CC206')).toBe(false);
    expect(isCarriageUnlockedByResearch(g, 'K3_PREM')).toBe(false);
    expect(isCarriageUnlockedByResearch(g, 'K3_NEWGEN')).toBe(false);
    expect(isCarriageUnlockedByResearch(g, 'K1_GEN1')).toBe(false);
    expect(isCarriageUnlockedByResearch(g, 'K1_GEN2')).toBe(false);
    expect(isCarriageUnlockedByResearch(g, 'K1_EXEC')).toBe(false);
    expect(isCarriageUnlockedByResearch(g, 'K1_LUXURY')).toBe(false);

    // Buying locked Gen 2 coach is rejected in Career Mode
    const blockedBuy = buyTrainsetAction(g, {
      name: 'KA Terlarang',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K1_GEN2', 'P_POWER'],
    });
    expect(Object.keys(blockedBuy.trainsets)).toHaveLength(0);

    // Tutorial Step 2 First Train: CC201 + 5× K3 106 (K3_STD) + 1× P_POWER is valid & succeeds!
    const tutorialConsist = ['K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'P_POWER'];
    const metrics = computeConsistMetrics('CC201', tutorialConsist);
    expect(metrics.isValid).toBe(true);
    expect(metrics.economySeats).toBe(5 * 106);

    const bought = buyTrainsetAction({ ...g, tutorialStep: 2 }, {
      name: 'Trainset 01',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: tutorialConsist,
    });
    expect(Object.keys(bought.trainsets)).toHaveLength(1);
    expect(bought.tutorialStep).toBe(3);
  });

  it('Locks Jabodetabek Ring stations initially (focusing on GMR, PSE, JNG, BKS, CKR) while preserving GMR/PSE -> BD routing', () => {
    const g = makeCareer();

    for (const focusId of JABODETABEK_FOCUS_STATION_IDS) {
      expect(g.stations[focusId]?.unlocked, `${focusId} must be unlocked`).toBe(true);
    }
    for (const lockedId of JABODETABEK_RING_LOCKED_STATION_IDS) {
      expect(g.stations[lockedId]?.unlocked, `${lockedId} must be locked initially`).toBe(false);
    }
    for (const ringSegId of resolveMapSegmentIds(g.segments, JABODETABEK_RING_SEGMENT_IDS)) {
      expect(g.segments[ringSegId]?.unlocked, `${ringSegId} must be locked initially`).toBe(false);
    }

    // Intercity pathfinding GMR -> BD and PSE -> BD still works cleanly!
    const gmrToBd = findShortestUnlockedPath(g, 'GMR', 'BD');
    const pseToBd = findShortestUnlockedPath(g, 'PSE', 'BD');
    expect(gmrToBd).not.toBeNull();
    expect(pseToBd).not.toBeNull();

    // Created route automatically omits locked commuter halts from stopStationIds
    const withRoute = createRouteAction(g, {
      name: 'KA Parahyangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    const route = Object.values(withRoute.routes)[0];
    expect(route.stopStationIds).toContain('GMR');
    expect(route.stopStationIds).toContain('JNG');
    expect(route.stopStationIds).toContain('BKS');
    expect(route.stopStationIds).toContain('CKR');
    expect(route.stopStationIds).toContain('BD');
    expect(route.stopStationIds).not.toContain('MRI');
    expect(route.stopStationIds).not.toContain('GDD');
  });

  it('Enforces KSP-style prerequisite chain and mandatory engineering components before unlocking each stage & Lingkar Jabodetabek', () => {
    let g = makeCareer();
    g = { ...g, cash: 400_000_000_000 };

    // Cannot skip straight to Gen 2 Airplane-Window Executive without Gen 1 Executive first
    expect(canUnlockResearchNode(g, 'rd_airplane_window_k1').ok).toBe(false);
    expect(canUnlockResearchNode(g, 'rd_airplane_window_k1').missingPrereqs).toContain('rd_exec_gen1');

    // Fund R&D lab to accumulate RP for components + research stages
    for (let i = 0; i < 60; i++) {
      g = fundResearchGrantAction(g);
    }
    expect(g.research!.researchPoints).toBeGreaterThanOrEqual(1200);

    // Must fulfill ALL required components before unlocking a stage!
    const preCompCheck = canUnlockResearchNode(g, 'rd_loco_aero');
    expect(preCompCheck.ok).toBe(false);
    expect(preCompCheck.missingComponents.length).toBeGreaterThanOrEqual(2);
    expect(unlockResearchNodeAction(g, 'rd_loco_aero')).toBe(g);

    const fulfillAndUnlock = (state: typeof g, nodeId: string) => {
      let cur = state;
      for (const comp of getResearchNodeComponents(nodeId)) {
        cur = fulfillResearchComponentAction(cur, nodeId, comp.id);
      }
      expect(canUnlockResearchNode(cur, nodeId).ok).toBe(true);
      return unlockResearchNodeAction(cur, nodeId);
    };

    expect(canUnlockResearchNode(g, 'rd_jabodetabek_electrification').missingPrereqs).toEqual([
      'rd_interchange_operations', 'rd_catenary_engineering',
    ]);
    for (const node of getResearchPath('rd_jabodetabek_electrification')) {
      if (!getResearchState(g).unlockedNodeIds.includes(node.id)) g = fulfillAndUnlock(g, node.id);
    }
    expect(isExpansionUnlocked(g, 'commuter_electrification')).toBe(true);
    expect(isExpansionUnlocked(g, 'freight')).toBe(false);
    expect(isExpansionUnlocked(g, 'tourism')).toBe(false);

    g = fulfillAndUnlock(g, 'rd_loco_aero');
    expect(isLocoUnlockedByResearch(g, 'CC203')).toBe(true);

    g = fulfillAndUnlock(g, 'rd_exec_gen1');
    expect(isCarriageUnlockedByResearch(g, 'K1_GEN1')).toBe(true);

    g = fulfillAndUnlock(g, 'rd_airplane_window_k1');
    expect(isCarriageUnlockedByResearch(g, 'K1_GEN2')).toBe(true);

    g = fulfillAndUnlock(g, 'rd_dining_m1');
    g = fulfillAndUnlock(g, 'rd_freight_terminal');
    g = fulfillAndUnlock(g, 'rd_freight_ops');
    expect(isExpansionUnlocked(g, 'freight')).toBe(true);

    g = fulfillAndUnlock(g, 'rd_heritage_station');
    g = fulfillAndUnlock(g, 'rd_tourism_rail');
    expect(isExpansionUnlocked(g, 'tourism')).toBe(true);

    // Lingkar Jabodetabek stations & segments are now unlocked!
    expect(g.stations['JAKK']?.unlocked).toBe(true);
    expect(g.stations['MRI']?.unlocked).toBe(true);
    expect(g.stations['THB']?.unlocked).toBe(true);
    expect(g.segments['SEG_CUSTOM_JAKK_JAY_51624']?.unlocked).toBe(true);
  });

  it('Sandbox Mode immediately unlocks all R&D Gen 1-3, all 4 expansions, Lingkar Jabodetabek & Rp 500 M', () => {
    const sb = makeSandbox();
    expect(sb.cash).toBe(500_000_000_000);
    expect(sb.tutorialStep).toBe('done');
    expect(sb.research?.unlockedNodeIds.length).toBe(ALL_RESEARCH_NODE_IDS.length);
    expect(sb.research?.unlockedExpansions).toEqual(ALL_EXPANSION_IDS);
    expect(sb.stations['JAKK']?.unlocked).toBe(true);
    expect(sb.stations['MRI']?.unlocked).toBe(true);
    expect(isCarriageUnlockedByResearch(sb, 'K1_LUXURY')).toBe(true);
  });

  it('Supports 4 independent save slots for both Career and Sandbox saves', async () => {
    const career1 = makeCareer(11);
    const sandbox2 = makeSandbox(22);
    const career3 = { ...makeCareer(33), company: { ...makeCareer(33).company, name: 'Argo Slot 3' } };
    const sandbox4 = { ...makeSandbox(44), company: { ...makeSandbox(44).company, name: 'Bebas Slot 4' } };

    // Clean start
    for (const sid of ['slot_1', 'slot_2', 'slot_3', 'slot_4'] as const) {
      await deleteSaveSlot(sid);
    }

    await saveGameToSlot('slot_1', career1);
    await saveGameToSlot('slot_2', sandbox2);
    await saveGameToSlot('slot_3', career3);
    await saveGameToSlot('slot_4', sandbox4);

    const allMeta = await listAllSaveSlots();
    expect(allMeta.slot_1?.gameMode).toBe('career');
    expect(allMeta.slot_2?.gameMode).toBe('sandbox');
    expect(allMeta.slot_3?.companyName).toBe('Argo Slot 3');
    expect(allMeta.slot_4?.companyName).toBe('Bebas Slot 4');

    const loaded2 = await loadGameFromSlot('slot_2');
    expect(loaded2?.company.gameMode).toBe('sandbox');
    expect(loaded2?.cash).toBe(500_000_000_000);

    await deleteSaveSlot('slot_3');
    const afterDel = await listAllSaveSlots();
    expect(afterDel.slot_3).toBeNull();
    expect(afterDel.slot_4?.companyName).toBe('Bebas Slot 4');
  });
});
