import { describe, expect, it } from 'vitest';
import { CAMPAIGN_LAST_CHAPTER, isCampaignFeatureOpen } from './campaign';
import { playToChapterFour, withTrips } from './campaign.testkit';
import {
  CAMPAIGN_CHAPTERS,
  CAMPAIGN_MISSIONS,
  getCampaignGoal,
  getGoalHint,
  getGoalTrackId,
  markForecastSeen,
  upgradeCampaign,
} from './campaignGoals';
import { RESCUE_POST_DISCOUNT_PCT, RESCUE_UNIT_PURCHASE_COST, getEligibleRescueDepotStations, getRescueUnitPrice, getDailyTripReputationLimit } from './engine';
import { estimateCorridorClassDemandPerTrip } from './economy';
import { getLeanProgress } from './fleetRenewal';
import { HOLIDAY_DAYS, HOLIDAY_DEMAND_PCT, HOLIDAY_INTERVAL_DAYS, getGameDay } from './holidaySeason';
import { advanceHolidayExam, repeatHoliday } from './holidayExam';
import { advanceUnion, getUnionStreak } from './javaUnion';
import { getWestResearch } from './javaLink';
import { RESEARCH_NODE_MAP, isResearchHeldByChapter } from './researchTree';
import { getSegmentLoads, getTrackToWiden, hasRelievedTrack, markTrackAction, getBottlenecks } from './trackLoad';
import type { DailyFinanceSnapshot, GameState } from './types';

const base = playToChapterFour('SGU').state;
const at = (chapter: number, patch: Partial<NonNullable<GameState['campaign']>> = {}): GameState => ({
  ...base,
  campaign: { ...base.campaign!, chapter, ...patch },
});
const day = (n: number, patch: Partial<DailyFinanceSnapshot> = {}): DailyFinanceSnapshot => ({
  day: n, revenue: 100, cost: 50, netProfit: 50, cashEnd: 0, fuelCost: 0, tacCost: 0, staffCost: 0, maintCost: 0,
  otpPercent: 90, trips: 10, passengers: 1000, ...patch,
});
const withHistory = (state: GameState, history: DailyFinanceSnapshot[]): GameState => ({
  ...state,
  lastDailySettlementDay: (history.at(-1)?.day ?? 0) + 1,
  finance: { ...state.finance, dailyHistory: history },
});

describe('Daftar chapter', () => {
  it('sepuluh chapter, masing-masing tiga misi dan satu ujian 40%', () => {
    expect(CAMPAIGN_CHAPTERS.map((c) => c.chapter)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const totals = [5, 6, 7, 8, 9, 10].map((chapter) => {
      const missions = CAMPAIGN_MISSIONS.filter((m) => m.chapter === chapter);
      expect(missions).toHaveLength(4);
      const total = missions.reduce((sum, m) => sum + m.rewardRp, 0);
      expect(missions[3].isExam).toBe(true);
      expect(missions[3].rewardRp / total).toBeCloseTo(0.4, 2);
      return total / 1e9;
    });
    // Separuh hadiah misi lama, supaya kas tidak menumpuk menjelang Chapter 10
    [19, 22.4, 25.5, 29, 32.5, 39.1].forEach((rp, i) => expect(totals[i]).toBeCloseTo(rp, 3));
  });

  it('simpanan yang berhenti setelah Chapter 4 melanjutkan ke Chapter 5', () => {
    const old = at(5, { installedThrough: 4, goalId: null });
    const next = upgradeCampaign(old, 0);
    expect(next.campaign!.goalId).toBe('metro_city');
    expect(next.campaign!.installedThrough).toBe(CAMPAIGN_LAST_CHAPTER);
    expect(upgradeCampaign(next, 0)).toBe(next);
  });
});

describe('Yang terbuka di tiap chapter', () => {
  it('riset persinyalan menunggu Chapter 6 dan traksi berat menunggu Chapter 7', () => {
    const signal = RESEARCH_NODE_MAP.rd_signalling_interlocking;
    expect([6, 7].map((c) => isResearchHeldByChapter(at(c), signal))).toEqual([true, false]);
    const traction = Object.values(RESEARCH_NODE_MAP).filter((n) => n.branch === 'traction');
    for (const node of traction) {
      expect([7, 8].map((c) => isResearchHeldByChapter(at(c), node))).toEqual([node.tier >= 3, false]);
    }
  });

  it('unit penolong pertama di Daop baru separuh harga setelah Chapter 5', () => {
    const depots = getEligibleRescueDepotStations(base);
    const prices = (state: GameState) => depots.map((d) => getRescueUnitPrice(state, d.id));
    expect(new Set(prices(at(5)))).toEqual(new Set([RESCUE_UNIT_PURCHASE_COST]));
    const empty = { ...at(6), rescueUnits: {} };
    expect(new Set(prices(empty))).toEqual(new Set([(RESCUE_UNIT_PURCHASE_COST * (100 - RESCUE_POST_DISCOUNT_PCT)) / 100]));
  });

  it('tender nasional menambah tawaran setelah Chapter 9', () => {
    expect([9, 10].map((c) => isCampaignFeatureOpen(at(c), 'national_tender'))).toEqual([false, true]);
  });
});

describe('Chapter 7', () => {
  const busy = (): GameState => {
    const today = base.lastDailySettlementDay;
    return {
      ...at(7, { goalId: 'find_bottleneck' }),
      routes: Object.fromEntries(
        Object.entries(base.routes).map(([id, r]) => [
          id,
          { ...r, dailyFinance: [{ day: today - 1, revenue: 1, cost: 1, trips: 6, delayMin: 60 }] },
        ])
      ),
    };
  };

  it('kepadatan petak menjumlahkan trip semua relasi yang lewat', () => {
    const state = busy();
    const loads = getSegmentLoads(state, state.lastDailySettlementDay - 1);
    for (const [id, load] of loads) {
      const passing = Object.values(state.routes).filter((r) => r.segmentIds.includes(id)).length;
      expect(load).toEqual({ trips: 6 * passing, delayMin: 60 * passing });
    }
    expect(loads.size).toBeGreaterThan(0);
  });

  it('menandai jalur lalu mengatur ulang jadwal di sana memenuhi misi kedua', () => {
    const state = busy();
    const marked = markTrackAction(state, getBottlenecks(state)[0].segmentId);
    expect(getCampaignGoal('find_bottleneck').isDone(marked)).toBe(true);
    expect(hasRelievedTrack(marked)).toBe(false);
    const routeId = Object.keys(marked.campaign!.markedTrack!.schedules)[0];
    const trips = marked.routes[routeId].schedule.tripsPerDay;
    expect(hasRelievedTrack(withTrips(marked, routeId, trips + 1))).toBe(true);
    expect(markTrackAction(state, 'TIDAK_ADA')).toBe(state);
  });

  it('petak yang disarankan dilebarkan adalah petak tunggal yang paling panjang dan ramai', () => {
    const state = busy();
    const route = Object.values(state.routes)[0];
    const single = { ...state, segments: { ...state.segments } };
    for (const id of route.segmentIds) single.segments[id] = { ...single.segments[id], isDoubleTrack: false };
    const picked = getTrackToWiden(single, route.segmentIds[0])!;
    const loads = getSegmentLoads(single, single.lastDailySettlementDay - 1);
    const pressure = (id: string) => (loads.get(id)?.trips ?? 0) * single.segments[id].distanceKm;
    expect(pressure(picked.id)).toBe(Math.max(...route.segmentIds.map(pressure)));
    for (const id of Object.keys(single.segments)) single.segments[id] = { ...single.segments[id], isDoubleTrack: true };
    expect(getTrackToWiden(single, route.segmentIds[0])).toBeNull();
  });

  it('tombol peta menunjuk petak yang disebut kartu, dan hanya bila ada yang perlu dilebarkan', () => {
    const state = busy();
    const marked = markTrackAction(state, getBottlenecks(state)[0].segmentId);
    const on = (goalId: 'relieve_track' | 'rush_hour', delayMin: number) => ({
      ...marked,
      campaign: { ...marked.campaign!, goalId },
      segments: Object.fromEntries(Object.entries(marked.segments).map(([id, s]) => [id, { ...s, isDoubleTrack: false }])),
      routes: Object.fromEntries(
        Object.entries(marked.routes).map(([id, r]) => [
          id,
          { ...r, dailyFinance: r.dailyFinance!.map((d) => ({ ...d, trips: 20, delayMin })) },
        ])
      ),
    });
    expect(getGoalTrackId(on('relieve_track', 0))).toBe(marked.campaign!.markedTrack!.segmentId);
    const late = on('rush_hour', 400);
    expect(getGoalHint(late)).toContain(late.segments[getGoalTrackId(late)!].name);
    expect(getGoalTrackId(on('rush_hour', 20))).toBeNull();
  });

  it('Berbagi Rel hanya menghitung relasi yang dibuka setelah jalurnya ditandai', () => {
    const state = busy();
    const marked = markTrackAction(state, getBottlenecks(state)[0].segmentId);
    const goal = getCampaignGoal('share_track');
    expect(goal.isDone(marked)).toBe(false);
    const old = marked.routes[Object.keys(marked.campaign!.markedTrack!.schedules)[0]];
    const withNew = (todayTrips: number, segmentIds = old.segmentIds) => ({
      ...marked,
      routes: { ...marked.routes, BARU: { ...old, id: 'BARU', segmentIds, dailyFinance: [], todayTrips } },
    });
    expect(goal.isDone(withNew(3))).toBe(false);
    expect(goal.isDone(withNew(4))).toBe(true);
    expect(goal.isDone(withNew(4, []))).toBe(false);
    // Menandai ulang tidak menghapus relasi baru yang sudah dibuka
    const again = markTrackAction(withNew(4), getBottlenecks(state)[0].segmentId);
    expect(goal.isDone(again)).toBe(true);
  });
});

describe('Chapter 8', () => {
  const start = { chapter: 8, daops: [], contractsCompleted: 0, day: 5, cost: { bopoPct: 60, trips: 10 } };
  const lean = (cost: number, trips: number, count = 5) =>
    getLeanProgress(
      withHistory(at(8, { chapterStart: start }), Array.from({ length: count }, (_, i) => day(6 + i, { cost, trips })))
    )!;

  it('menilai rata-rata lima hari penuh dan tidak menerima trip yang berkurang', () => {
    expect(lean(52, 10).isPassed).toBe(true);
    expect(lean(53, 10).isPassed).toBe(false);
    expect(lean(40, 9).isPassed).toBe(false);
    expect(lean(40, 10, 4).isPassed).toBe(false);
  });
});

describe('Reputasi dari kereta tepat waktu', () => {
  it('batas hariannya mengecil makin dekat lima bintang', () => {
    expect([20, 60, 80, 90, 100].map(getDailyTripReputationLimit)).toEqual([8, 8, 4, 2, 0]);
  });
});

describe('Target Lebih Hemat', () => {
  it('8 poin di bawah patokan, paling tinggi 55%', () => {
    const target = (bopoPct: number) =>
      getLeanProgress(at(8, { chapterStart: { chapter: 8, daops: [], contractsCompleted: 0, day: 5, cost: { bopoPct, trips: 10 } } }))!.targetBopo;
    expect([54, 63, 85].map(target)).toEqual([46, 55, 55]);
  });
});

describe('Chapter 9', () => {
  it('Lebaran menaikkan permintaan antarkota hanya di harinya', () => {
    const today = getGameDay(base);
    const demand = (startDay: number) =>
      estimateCorridorClassDemandPerTrip(
        at(9, { season: { startDay, endDay: startDay + 6, exam: null } }),
        Object.values(base.routes)[0]
      ).perTripEconomy;
    expect(demand(today) / demand(today + 1)).toBeCloseTo(HOLIDAY_DEMAND_PCT / 100, 1);
  });

  it('ujian gagal menjadwalkan musim baru; setelah tuntas musimnya berulang tanpa dinilai', () => {
    const chapterStart = { chapter: 9, daops: [], contractsCompleted: 0, traffic: { passengers: 1000, trips: 10, departures: 20 } };
    const announced = advanceHolidayExam({ ...at(9, { chapterStart }), reputation: 90 });
    const season = announced.campaign!.season!;
    expect(season.endDay - season.startDay + 1).toBe(HOLIDAY_DAYS);
    const finish = (trips: number, passengers: number) =>
      advanceHolidayExam(
        withHistory(announced, Array.from({ length: 7 }, (_, i) => day(season.startDay + i, { trips, passengers })))
      ).campaign!.season!.exam!;
    expect(finish(12, 1300)).toMatchObject({ isPassed: true });
    // Kursi kosong yang terisi sendiri tidak cukup tanpa trip tambahan
    expect(finish(10, 1600)).toMatchObject({ isPassed: false, attempt: 2 });
    expect(finish(12, 1200)).toMatchObject({ isPassed: false, attempt: 2 });

    const later = { ...announced, simTimeSec: (season.endDay + HOLIDAY_INTERVAL_DAYS) * 86_400 };
    expect(repeatHoliday(later).campaign!.season!.exam).toBeNull();
    expect(repeatHoliday(announced)).toBe(announced);
  });

  it('ramalan dicatat hanya saat misinya aktif', () => {
    expect(markForecastSeen(at(9, { goalId: 'holiday_forecast' })).campaign!.hasSeenForecast).toBe(true);
    const other = at(9, { goalId: 'fleet_ready' });
    expect(markForecastSeen(other)).toBe(other);
  });
});

describe('Chapter 10', () => {
  it('Merak menunggu riset lingkar Jabodetabek', () => {
    expect(getWestResearch(base).at(-1)!.id).toBe('rd_jabodetabek_electrification');
    expect(getCampaignGoal('west_end').getHint!(at(10))).toContain('Tanah Abang');
  });

  it('hitungan untung diulang bila sehari rugi atau syaratnya lepas', () => {
    const profits = (values: number[]) =>
      withHistory(at(10, { unionFromDay: 5 }), values.map((netProfit, i) => day(5 + i, { netProfit })));
    expect(getUnionStreak(profits([1, 1, 1]))).toBe(3);
    expect(getUnionStreak(profits([1, -1, 1]))).toBe(1);
    // Belum sembilan Daop, jadi hitungan mundur ke besok
    const reset = advanceUnion(profits([1, 1, 1]));
    expect(getUnionStreak(reset)).toBe(0);
    expect(advanceUnion(reset)).toBe(reset);
  });
});
