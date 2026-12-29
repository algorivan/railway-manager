import { describe, expect, it, vi } from 'vitest';
import { canPickDirection } from './campaign';
import {
  Playthrough,
  addExecutiveTrain,
  followHints,
  openExecutiveRoute,
  playToChapterFour,
  researchExecutive,
  runDays,
  scaleFare,
  withTrips,
} from './campaign.testkit';
import { CAMPAIGN_MISSIONS, getGoalHint, getGuideStep, upgradeCampaign } from './campaignGoals';
import {
  getFareTrials,
  getMarketPair,
  hasBothClassesRunning,
  leavesEconomyRoute,
} from './classMarket';
import {
  fulfillResearchComponentAction,
  updateRouteFaresAction,
} from './engine';
import { HOME_STATIONS, type HomeStationId } from './homeStations';
import { RESEARCH_NODE_MAP, canUnlockResearchNode, isResearchHeldByChapter } from './researchTree';
import type { GameState, RouteFinanceDay } from './types';

// Simulasinya berhari-hari; batas bawaan 5 detik terlewati bila prosesornya sibuk
vi.setConfig({ testTimeout: 90_000 });

const homes = HOME_STATIONS.map((h) => h.id as HomeStationId);
const started = new Map<HomeStationId, GameState>();
const chapterFour = (id: HomeStationId): Playthrough => {
  if (!started.has(id)) started.set(id, playToChapterFour(id).state);
  return new Playthrough(started.get(id)!);
};

describe('Chapter 4 dari sembilan stasiun awal', () => {
  it.each(homes)('%s: diam gagal, mengatur armada, jadwal, dan tarif lulus', async (home) => {
    const p = chapterFour(home);
    expect(p.goal).toBe('exec_research');
    expect(getGuideStep(p.state)).toBe('exec_research');

    researchExecutive(p);
    expect(p.goal).toBe('two_classes');
    expect(getGuideStep(p.state)).toBe('buy_trainset');

    const { economy, executive } = await openExecutiveRoute(p);
    expect(p.goal).toBe('fare_tuned');
    p.act('naikkan tarif', (s) => scaleFare(s, executive, 'executive', 1.1));

    const idle = new Playthrough(p.state);
    await runDays(idle, 6);
    expect(idle.state.campaign!.chapter).toBe(4);
    expect(getMarketPair(idle.state).streak).toBe(0);

    p.act('kurangi ekonomi', (s) => withTrips(s, economy, 2)).act('tambah eksekutif', (s) => withTrips(s, executive, 3));
    addExecutiveTrain(p, executive, 'terminus');
    await followHints(p, executive);
    expect(p.state.campaign!.chapter).toBe(5);
    // Kota besar sendiri sudah memenuhi langkah pertama Chapter 5
    expect(['metro_city', 'coast_link']).toContain(p.goal);
    expect(canPickDirection(p.state.campaign!)).toBe(true);
  });
});

describe('Dua Jenis Penumpang', () => {
  it('kereta eksekutif di satu-satunya relasi ekonomi belum cukup', () => {
    const p = researchExecutive(chapterFour('SGU'));
    const [first, second] = Object.keys(p.state.routes);
    expect(leavesEconomyRoute(p.state, first)).toBe(true);
    const served = (id: string) => ({ seatKm: 0, filledSeatKm: 0, trainIds: [id] });
    const only: GameState = {
      ...p.state,
      routes: {
        [first]: { ...p.state.routes[first], todayClasses: { economy: served('A'), executive: served('B') } },
      },
    };
    expect(hasBothClassesRunning(only)).toBe(false);
    const both: GameState = {
      ...only,
      routes: { ...only.routes, [second]: { ...p.state.routes[second], todayClasses: { economy: served('C') } } },
    };
    expect(hasBothClassesRunning(both)).toBe(true);
  });
});

describe('Tarif yang Pas', () => {
  const withDays = (state: GameState, routeId: string, loads: number[]): GameState => {
    const first = state.lastDailySettlementDay;
    const last = first + loads.length;
    const history: RouteFinanceDay[] = loads.map((loadPct, i) => ({ day: first + i, revenue: 2, cost: 1, trips: 4, classes: { economy: { trains: 2, loadPct } } }));
    return {
      ...state,
      lastDailySettlementDay: last,
      routes: { ...state.routes, [routeId]: { ...state.routes[routeId], dailyFinance: history } },
    };
  };

  it('perubahan tarif demi kontrak di Chapter 3 tidak dihitung', () => {
    expect(getFareTrials(chapterFour('SGU').state)).toEqual([]);
  });

  it('butuh perubahan 10% dan dua hari penuh sesudahnya', () => {
    const { state } = chapterFour('SGU');
    const id = Object.keys(state.routes)[0];
    const streak = (s: GameState) => getFareTrials(s)[0].streak;
    const { fares } = state.routes[id];
    const small = updateRouteFaresAction(state, id, { ...fares, economy: fares.economy * 1.09 });
    const big = scaleFare(state, id, 'economy', 1.2);
    // Hari perubahannya sendiri tidak ikut dinilai
    expect(streak(withDays(big, id, [90, 90]))).toBe(1);
    expect(streak(withDays(big, id, [90, 90, 70]))).toBe(2);
    expect(streak(withDays(big, id, [90, 90, 69]))).toBe(0);
    expect(streak(withDays(small, id, [90, 90, 90]))).toBe(0);
    // Mengembalikan tarif lama berarti tidak ada perubahan
    const reverted = updateRouteFaresAction(big, id, { ...fares });
    expect(streak(withDays(reverted, id, [90, 90, 90]))).toBe(0);
  });

  it('petunjuk menyebut relasi yang sepi', () => {
    const p = chapterFour('SGU');
    const id = Object.keys(p.state.routes)[0];
    const state = withDays(scaleFare(p.state, id, 'economy', 1.2), id, [90, 40]);
    const tuned: GameState = { ...state, campaign: { ...state.campaign!, goalId: 'fare_tuned' } };
    expect(getGoalHint(tuned)).toContain('kemarin hanya terisi 40%');
    expect(getGuideStep(tuned)).toBe('fare_tuned');
  });
});

describe('Dua Pasar', () => {
  // Sorotan panduan menaruh kereta eksekutif di relasi ini, jadi harus tetap bisa lulus dari sana
  it.each(homes)('%s: relasi yang dilayani dua kelas pun lulus dengan menurunkan tarif', async (home) => {
    const p = researchExecutive(chapterFour(home));
    const [economy, shared] = Object.keys(p.state.routes);
    addExecutiveTrain(p, shared);
    addExecutiveTrain(p, shared, 'terminus');
    p.act('kurangi ekonomi', (s) => withTrips(s, economy, 2));
    await runDays(p, 3, () => p.goal !== 'two_classes');
    p.act('turunkan tarif', (s) => scaleFare(s, shared, 'executive', 0.85));
    await followHints(p, shared);
    expect(p.state.campaign!.chapter).toBe(5);
  });
});

describe('Riset kelas premium', () => {
  it('menunggu Chapter 4 tuntas, kecuali yang sudah dicicil', () => {
    const p = researchExecutive(chapterFour('SGU'));
    const node = RESEARCH_NODE_MAP.rd_airplane_window_k1;
    expect(canUnlockResearchNode(p.state, node.id).reason).toContain('Chapter 4');
    const partId = node.components![0].id;
    expect(fulfillResearchComponentAction(p.state, node.id, partId)).toEqual(
      expect.objectContaining({ research: p.state.research })
    );
    const begun: GameState = {
      ...p.state,
      research: { ...p.state.research!, fulfilledComponents: { [node.id]: [partId] } },
    };
    expect(isResearchHeldByChapter(begun, node)).toBe(false);
    const next: GameState = { ...p.state, campaign: { ...p.state.campaign!, chapter: 5 } };
    expect(isResearchHeldByChapter(next, node)).toBe(false);
  });
});

describe('Simpanan yang dibuat sebelum Chapter 4 ada', () => {
  it('melanjutkan dari misi pertama Chapter 4', () => {
    const { state } = chapterFour('SGU');
    const old: GameState = { ...state, campaign: { ...state.campaign!, installedThrough: 3, goalId: null } };
    const upgraded = upgradeCampaign(old, 0);
    expect(upgraded.campaign!.goalId).toBe('exec_research');
    expect(upgraded.campaign!.chapterStart!.chapter).toBe(4);
    expect(upgradeCampaign(upgraded, 0)).toBe(upgraded);
  });

  it('hadiah Chapter 4 berjumlah Rp 32 M', () => {
    const total = CAMPAIGN_MISSIONS.filter((m) => m.chapter === 4).reduce((sum, m) => sum + m.rewardRp, 0);
    expect(total).toBeCloseTo(32e9);
  });
});
