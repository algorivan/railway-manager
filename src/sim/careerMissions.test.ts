import { describe, expect, it } from 'vitest';
import { CAREER_CHAPTERS, CAREER_MILESTONES } from './careerMissions';
import {
  buyFuelAction,
  buyTrainsetAction,
  claimMilestoneAction,
  createNewGame,
} from './engine';
import type { CompanyProfile } from './types';

const TEST_COMPANY: CompanyProfile = {
  name: 'PT Kereta Uji Nusantara',
  code: 'KUN',
  primaryColor: '#005A9C',
  accentColor: '#EC7D00',
  tempoMode: 'realistic',
  startingHub: 'west',
  createdAtRealMs: 1_700_000_000_000,
};

describe('100-Mission Progressive Career Campaign', () => {
  it('defines exactly 100 unique sequential missions across 10 balanced chapters', () => {
    expect(CAREER_CHAPTERS).toHaveLength(10);
    expect(CAREER_MILESTONES).toHaveLength(100);

    const ids = new Set<string>();
    const chapterCounts = new Map<number, number>();

    for (let i = 0; i < CAREER_MILESTONES.length; i++) {
      const m = CAREER_MILESTONES[i];
      expect(m.order).toBe(i + 1);
      expect(ids.has(m.id)).toBe(false);
      ids.add(m.id);

      expect(m.chapter).toBeGreaterThanOrEqual(1);
      expect(m.chapter).toBeLessThanOrEqual(10);
      chapterCounts.set(m.chapter, (chapterCounts.get(m.chapter) ?? 0) + 1);

      expect(m.title.trim().length).toBeGreaterThan(3);
      expect(m.description.trim().length).toBeGreaterThan(10);
      expect(m.capitalPurpose.trim().length).toBeGreaterThan(10);
      expect(m.rewardMoney).toBeGreaterThanOrEqual(3_000_000_000);
      expect(m.rewardRep).toBeGreaterThan(0);
      expect(m.steps.length).toBeGreaterThanOrEqual(2);
    }

    for (let ch = 1; ch <= 10; ch++) {
      expect(chapterCounts.get(ch)).toBe(10);
    }
  });

  it('preserves all 6 legacy milestone IDs for save backward compatibility', () => {
    const idSet = new Set(CAREER_MILESTONES.map((m) => m.id));
    for (const legacyId of [
      'M1_FUEL_SUPPLY',
      'M1_FIRST_TRIPS',
      'M2_FLEET_THREE',
      'M2_PSO_HERO',
      'M3_HERITAGE',
      'M3_TRANS_JAVA',
    ]) {
      expect(idSet.has(legacyId)).toBe(true);
    }
  });

  it('scales capital rewards progressively across chapters to fund expansion', () => {
    const avgForChapter = (ch: number) => {
      const list = CAREER_MILESTONES.filter((m) => m.chapter === ch);
      return list.reduce((s, m) => s + m.rewardMoney, 0) / list.length;
    };

    expect(avgForChapter(1)).toBeGreaterThanOrEqual(4_000_000_000);
    expect(avgForChapter(5)).toBeGreaterThan(avgForChapter(2));
    expect(avgForChapter(10)).toBeGreaterThan(avgForChapter(5));
  });

  it('evaluates step-by-step checks and awards cash + reputation when claimed', () => {
    let state = createNewGame(TEST_COMPANY);
    const firstFleet = CAREER_MILESTONES.find((m) => m.id === 'M01_FIRST_FLEET')!;
    const fuelSupply = CAREER_MILESTONES.find((m) => m.id === 'M1_FUEL_SUPPLY')!;

    // Initially incomplete on fresh game
    expect(firstFleet.isComplete(state)).toBe(false);
    expect(fuelSupply.isComplete(state)).toBe(false);
    for (const m of CAREER_MILESTONES) {
      expect(typeof m.getMetricText(state)).toBe('string');
      expect(typeof m.isComplete(state)).toBe('boolean');
    }

    // Buy a trainset with 4 carriages -> completes M01_FIRST_FLEET
    state = buyTrainsetAction(state, {
      name: 'KA Perdana 1',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'K3_STD', 'P_POWER'],
    });
    expect(firstFleet.steps.every((st) => st.isDone(state))).toBe(true);
    expect(firstFleet.isComplete(state)).toBe(true);

    const cashBeforeClaim = state.cash;
    const repBeforeClaim = state.reputation;
    state = claimMilestoneAction(state, firstFleet.id);
    expect(state.claimedMilestones[firstFleet.id]).toBe(true);
    expect(state.cash).toBe(cashBeforeClaim + firstFleet.rewardMoney);
    expect(state.reputation).toBe(Math.min(100, repBeforeClaim + firstFleet.rewardRep));

    // Buy 10,000L solar -> completes M1_FUEL_SUPPLY
    state = buyFuelAction(state, 10_000);
    expect(fuelSupply.isComplete(state)).toBe(true);
    state = claimMilestoneAction(state, fuelSupply.id);
    expect(state.claimedMilestones[fuelSupply.id]).toBe(true);
  });
});
