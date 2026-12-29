import { describe, expect, it } from 'vitest';
import {
  CAMPAIGN_LAST_CHAPTER,
  applyDirectionToPsoSubsidy,
  getCorridorOrderRule,
  isCampaignFeatureOpen,
  type CampaignState,
} from './campaign';
import {
  Playthrough,
  buyStarterTrainset,
  createStarterRoute,
  finishChapterOne,
  newHomeGame,
  playToExam,
  withTrips,
} from './campaign.testkit';
import {
  CAMPAIGN_CHAPTERS,
  CAMPAIGN_MISSIONS,
  RECORD_RESEARCH_POINTS,
  advanceCampaign,
  chooseDirectionAction,
  collectRecords,
  createLegacyCampaign,
  dismissFirstTripReportAction,
  getCampaignGoal,
  getFullDayStreak,
  getGoalHint,
  markTrainDetailSeen,
  setGuideOnAction,
} from './campaignGoals';
import { CAREER_MILESTONES } from './careerMissions';
import {
  assignTrainsetToRouteAction,
  buyFuelAction,
  canOverhaulTrain,
  createNewGame,
  evaluateSegmentUnlock,
  getAssemblySites,
  getRouteDepartureTimeSlots,
  unlockSegmentAction,
} from './engine';
import { isDepotFuelLow } from './fuelAlert';
import { HOME_STATIONS, HOME_WORKSHOP_ID, STARTER_PACKAGE_MAX_RP_PER_KM, getHomeWorkshop } from './homeStations';
import { evaluatePsoConditions } from './psoContracts';
import {
  JABODETABEK_RING_LOCKED_STATION_IDS,
  RESEARCH_TREE_NODES,
  canUnlockResearchNode,
  getInfrastructureProjectCost,
  getResearchState,
} from './researchTree';
import { buyStarterCorridorAction, getStarterCorridorOffers } from './starterCorridor';
import type { GameState } from './types';

const DAY = 86_400;
const homes = HOME_STATIONS.map((h) => h.id);

const withCampaign = (state: GameState, patch: Partial<CampaignState>): GameState => ({
  ...state,
  campaign: { ...state.campaign!, ...patch },
});

describe('Game baru dari satu stasiun', () => {
  it.each(homes)('%s: hanya satu stasiun terbuka, tanpa rel, kereta, maupun relasi', (id) => {
    const game = newHomeGame(id);
    expect(Object.values(game.stations).filter((s) => s.unlocked).map((s) => s.id)).toEqual([id]);
    expect(Object.values(game.segments).filter((s) => s.unlocked)).toHaveLength(0);
    expect(game.trainsets).toEqual({});
    expect(game.routes).toEqual({});
    expect(game.campaign).toMatchObject({ chapter: 1, goalId: 'buy_corridor', guideOn: true });
  });

  it('memberi bengkel awal gratis untuk merakit, tetapi overhaul tetap butuh Balai Yasa', () => {
    const game = buyStarterTrainset(newHomeGame('SGU'));
    expect(getAssemblySites(game).map((site) => site.id)).toEqual([HOME_WORKSHOP_ID]);
    const train = Object.values(game.trainsets)[0];
    expect(train).toBeDefined();
    expect(train.lastStationId).toBe('SGU');
    expect(canOverhaulTrain(game, train)).toBe(false);
  });

  it('menaruh bengkel Gambir di Jatinegara karena Gambir tidak punya depo', () => {
    expect(getHomeWorkshop(newHomeGame('GMR'))?.stationId).toBe('JNG');
  });

  it('sandbox juga mulai dari satu stasiun, tanpa misi utama dan tanpa kunci chapter', () => {
    const game = newHomeGame('BD', 'sandbox');
    expect(game.campaign).toMatchObject({ missionsOn: false, goalId: null });
    expect(getStarterCorridorOffers(game)).toHaveLength(3);
    for (const feature of ['research', 'records', 'contracts'] as const) {
      expect(isCampaignFeatureOpen(game, feature)).toBe(true);
    }
  });

  it('game tanpa stasiun awal tetap memakai konsesi lama', () => {
    const legacy = createNewGame(
      { ...newHomeGame('SGU').company, homeStationId: undefined, startingHub: 'west' },
      1_700_000_000_000,
      42
    );
    expect(legacy.campaign).toBeUndefined();
    expect(legacy.tutorialStep).toBe(1);
    expect(Object.values(legacy.segments).filter((s) => s.unlocked).length).toBeGreaterThan(0);
  });
});

describe('Paket koridor perdana', () => {
  const offers = homes.flatMap((id) => {
    const game = newHomeGame(id);
    return getStarterCorridorOffers(game).map((offer) => ({ id, game, offer, name: `${id}-${offer.destinationId}` }));
  });

  it('menawarkan 26 paket, satu rekomendasi per stasiun', () => {
    expect(offers).toHaveLength(26);
    for (const id of homes) expect(offers.filter((o) => o.id === id && o.offer.recommended)).toHaveLength(1);
  });

  it.each(offers)('$name: terjangkau, maksimal Rp 60 juta per km, dan menyisakan modal kereta', ({ game, offer }) => {
    expect(offer.canAfford).toBe(true);
    expect(offer.priceRp).toBeLessThanOrEqual(Math.ceil(offer.distanceKm * STARTER_PACKAGE_MAX_RP_PER_KM));
    expect(offer.priceRp).toBeLessThanOrEqual(offer.basePriceRp);
    const bought = buyStarterCorridorAction(game, offer.destinationId);
    expect(bought.cash).toBe(offer.cashAfterRp);
    expect(Object.values(buyStarterTrainset(bought).trainsets)).toHaveLength(1);
  });

  it('membuka seluruh jalur ke kota tujuan dan hanya bisa dibeli sekali', () => {
    const game = buyStarterCorridorAction(newHomeGame('SGU'), 'ML');
    const pack = game.campaign!.starterPackage!;
    expect(pack.segmentIds.every((id) => game.segments[id].unlocked)).toBe(true);
    expect(game.stations.ML.unlocked).toBe(true);
    expect(getStarterCorridorOffers(game)).toEqual([]);
    expect(buyStarterCorridorAction(game, 'MN')).toBe(game);
  });

  it('dari Gambir tidak ikut membuka stasiun lingkar komuter', () => {
    const game = buyStarterCorridorAction(newHomeGame('GMR'), 'CN');
    const opened = Object.values(game.stations).filter((s) => s.unlocked && s.id !== 'GMR');
    expect(opened.filter((s) => JABODETABEK_RING_LOCKED_STATION_IDS.has(s.id)).map((s) => s.id)).toEqual([]);
    expect(game.stations.CN.unlocked).toBe(true);
  });
});

describe('Koridor kedua dan seterusnya', () => {
  it('syaratnya mengikuti urutan pembelian, bukan sisi peta', () => {
    expect(getCorridorOrderRule(1)).toEqual({ order: 2, minRunningTrains: 1, minTrips: 2 });
    expect(getCorridorOrderRule(2)).toEqual({ order: 3, minRunningTrains: 2, minTrips: 6 });
    expect(getCorridorOrderRule(3)).toEqual({ order: 4, minRunningTrains: 3, minOtpPercent: 75 });
    expect(getCorridorOrderRule(9).minRunningTrains).toBe(3);
  });

  it('koridor kedua ditolak sebelum ada trip, lalu bisa dibeli di ujian Chapter 1', () => {
    const p = playToExam('YK');
    const nextSegment = (s: GameState) =>
      Object.values(s.segments).find((seg) => !seg.unlocked && evaluateSegmentUnlock(s, seg.id).isConnected)!.id;
    const fresh = buyStarterCorridorAction(newHomeGame('YK'), 'PWT');
    expect(unlockSegmentAction(fresh, nextSegment(fresh))).toBe(fresh);

    p.tickUntil((s) => s.totalTripsCompleted >= 2, 2 * DAY).act('pilih arah', (s) =>
      chooseDirectionAction(s, 'jarak_jauh')
    );
    expect(p.goal).toBe('second_purchase');
    p.act('koridor kedua', (s) => unlockSegmentAction(s, nextSegment(s)));
    expect(p.state.campaign).toMatchObject({ chapter: 2, corridorsBought: 2 });
  });
});

describe('Chapter 1: Peluit Pertama', () => {
  it('setiap tujuan punya misi, judul, dan urutan langkah', () => {
    const game = newHomeGame('SGU');
    for (const chapter of CAMPAIGN_CHAPTERS) {
      const goals = CAMPAIGN_MISSIONS.filter((m) => m.chapter === chapter.chapter).flatMap((m) => m.goalIds);
      const steps = goals.map((id) => getCampaignGoal(id).step);
      expect(new Set(steps)).toEqual(new Set(Array.from({ length: chapter.stepCount }, (_, i) => i + 1)));
      for (const id of goals) expect(getCampaignGoal(id).getTitle(game)).not.toMatch(/\bBab\b/);
    }
  });

  it.each(homes)('%s: tuntas lewat paket rekomendasi, dengan hadiah Rp 15 M', (id) => {
    const p = finishChapterOne(playToExam(id));
    expect(p.state.campaign).toMatchObject({ chapter: 2, goalId: 'second_train' });
    const paid = p.events.filter((e) => e.type === 'mission_done').reduce((sum, e) => sum + e.rewardRp, 0);
    expect(paid).toBe(15_000_000_000);
    expect(p.events.filter((e) => e.type === 'chapter_done')).toHaveLength(1);
    expect(p.state.campaign!.firstTrip!.revenueRp).toBeGreaterThan(0);
  });

  it('langkah yang sudah dilakukan lebih dulu otomatis dilewati', () => {
    const p = new Playthrough(newHomeGame('SGU'));
    p.act('rakit dulu', (s) => buyStarterTrainset(s));
    expect(p.goal).toBe('buy_corridor');
    p.act('koridor', (s) => buyStarterCorridorAction(s, 'ML')).act('relasi', createStarterRoute);
    expect(p.goal).toBe('assign_train');
  });

  it('melewati panduan hanya menyembunyikan kartu; misi tetap berjalan', () => {
    const p = new Playthrough(newHomeGame('SGU'));
    p.act('sembunyikan', (s) => setGuideOnAction(s, false)).act('koridor', (s) => buyStarterCorridorAction(s, 'ML'));
    expect(p.state.campaign).toMatchObject({ guideOn: false, goalId: 'create_route' });
  });

  it('kereta pertama berangkat dalam 15 menit setelah ditugaskan', () => {
    for (const id of homes) {
      const p = new Playthrough(newHomeGame(id));
      p.act('koridor', (s) => buyStarterCorridorAction(s, getStarterCorridorOffers(s)[0].destinationId))
        .act('relasi', createStarterRoute)
        .act('rakit', (s) => buyStarterTrainset(s))
        .act('tugaskan', (s) => assignTrainsetToRouteAction(s, p.trainIds[0] ?? Object.keys(s.trainsets)[0], Object.keys(s.routes)[0]))
        .tickUntil((s) => Object.values(s.trainsets)[0].status === 'running', 15 * 60);
    }
  });

  it('laporan perjalanan pertama memakai angka sebenarnya dan hilang setelah dibaca', () => {
    const p = playToExam('SMT');
    const report = p.state.campaign!.firstTrip!;
    expect(report.trips).toBeGreaterThan(0);
    expect(report.fuelRp).toBeGreaterThan(0);
    expect(dismissFirstTripReportAction(p.state).campaign!.firstTrip!.seen).toBe(true);
  });

  it('riset, rekor, dan kontrak masih terkunci; gangguan acak belum muncul', () => {
    const p = playToExam('MN');
    const s = p.state;
    for (const feature of ['research', 'records', 'contracts'] as const) {
      expect(isCampaignFeatureOpen(s, feature)).toBe(false);
    }
    expect(RESEARCH_TREE_NODES.every((n) => !canUnlockResearchNode(s, n.id).ok)).toBe(true);
    expect(Object.values(s.psoContracts).every((c) => !evaluatePsoConditions(s, c).canAccept)).toBe(true);
    expect(collectRecords(s).state).toBe(s);
    expect(s.activeScenarioId ?? null).toBeNull();
  });
});

describe('Jadwal', () => {
  it('satu kereta menjalankan semua keberangkatan 2× pulang-pergi', () => {
    for (const id of ['BD', 'SMT', 'JR'] as const) {
      const p = playToExam(id).tick(3 * DAY, 120);
      const trips = p.state.finance.dailyHistory!.slice(-2).map((d) => d.trips);
      expect(trips, id).toEqual([4, 4]);
    }
  });

  it('menambah perjalanan tidak membuat kereta menganggur sampai besok', () => {
    const p = playToExam('SGU');
    const before = p.state.totalTripsCompleted;
    p.tick(10 * 3600);
    expect(p.state.totalTripsCompleted).toBeGreaterThanOrEqual(before + 2);
  });

  it('trip harian per relasi dan jaringan sama dengan jumlah trip tuntas', () => {
    const p = playToExam('CN').tick(2 * DAY, 120);
    const { finance, routes } = p.state;
    const past = finance.dailyHistory!.reduce((sum, d) => sum + (d.trips ?? 0), 0);
    expect(past + (finance.todayTrips ?? 0)).toBe(p.state.totalTripsCompleted);
    expect(Object.values(routes)[0].todayTrips ?? 0).toBe(finance.todayTrips ?? 0);
  });
});

describe('Chapter 2: Dua Kereta, Satu Jadwal', () => {
  const unlockFirstResearch = (s: GameState): GameState => ({
    ...s,
    research: { ...getResearchState(s), unlockedNodeIds: [...getResearchState(s).unlockedNodeIds, 'UJI_RISET'] },
  });

  it.each(homes)('%s: kereta kedua yang dijadwalkan dengan benar menuntaskan chapter', (id) => {
    const p = finishChapterOne(playToExam(id));
    p.act('tugaskan kereta kedua', (s) => assignTrainsetToRouteAction(s, p.trainIds[1], p.routeId));
    expect(p.goal).toBe('schedule_two');
    p.act('jadwal 4×', (s) => withTrips(s, p.routeId, 4)).act('riset', unlockFirstResearch);
    expect(p.goal).toBe('full_day');
    for (let day = 0; day < 9 && p.state.campaign!.chapter < 3; day++) {
      p.act('isi solar', (s) => buyFuelAction(s, 12_000)).tick(DAY, 120);
    }
    expect(p.state.campaign!.chapter).toBe(3);
    expect(p.goal).toBe('enter_region');
    expect(isCampaignFeatureOpen(p.state, 'contracts')).toBe(true);
  });

  it.each(['GMR', 'BD', 'ML'] as const)('%s: kereta kedua tanpa jadwal baru tidak menambah trip', (id) => {
    const p = finishChapterOne(playToExam(id));
    p.act('tugaskan kereta kedua', (s) => assignTrainsetToRouteAction(s, p.trainIds[1], p.routeId)).tick(4 * DAY, 120);
    expect(p.goal).toBe('schedule_two');
    expect(getRouteDepartureTimeSlots(p.state, p.routeId)).toHaveLength(4);
    expect(getFullDayStreak(p.state)).toBe(0);
    expect(p.state.finance.dailyHistory!.slice(-3).every((d) => (d.trips ?? 0) < 7)).toBe(true);
  });

  it('kartu tujuan memberi tahu bila kereta berhenti karena solar habis', () => {
    const p = finishChapterOne(playToExam('GMR'));
    p.act('tugaskan kereta kedua', (s) => assignTrainsetToRouteAction(s, p.trainIds[1], p.routeId))
      .act('jadwal 4×', (s) => withTrips(s, p.routeId, 4))
      .tick(3 * DAY, 120);
    expect(Object.values(p.state.trainsets).some((t) => t.status === 'waiting_fuel')).toBe(true);
    expect(getGoalHint(p.state)).toContain('Solar habis');
  });

  it('hari kosong memutus rentetan', () => {
    const day = (n: number, trips: number, netProfit = 1) => ({ day: n, trips, netProfit }) as never;
    const base = newHomeGame('SGU');
    const streak = (days: never[]) =>
      getFullDayStreak({ ...base, finance: { ...base.finance, dailyHistory: days } });
    expect(streak([day(1, 8), day(2, 8), day(3, 8)])).toBe(3);
    expect(streak([day(1, 8), day(2, 6), day(3, 8)])).toBe(1);
    expect(streak([day(1, 8), day(3, 8)])).toBe(1);
    expect(streak([day(1, 8), day(2, 8, -1)])).toBe(0);
  });
});

describe('Arah perusahaan', () => {
  it('Jarak Jauh menurunkan harga koridor 10% sampai akhir Chapter 3', () => {
    const base = newHomeGame('SGU');
    const price = (patch: Partial<CampaignState>) =>
      getInfrastructureProjectCost(withCampaign(base, patch), 'corridor', 10_000_000_000);
    const normal = price({});
    expect(price({ direction: 'jarak_jauh' })).toBe(Math.round(normal * 0.9));
    expect(price({ direction: 'jarak_jauh', chapter: 4 })).toBe(normal);
    expect(price({ direction: 'layanan_publik' })).toBe(normal);
  });

  it('Layanan Publik menaikkan subsidi PSO 10%, dan arah tidak bisa diganti', () => {
    const chosen = chooseDirectionAction(newHomeGame('SGU'), 'layanan_publik');
    expect(applyDirectionToPsoSubsidy(chosen, 1000)).toBe(1100);
    expect(chooseDirectionAction(chosen, 'jarak_jauh')).toBe(chosen);
  });
});

describe('Rekor', () => {
  it('tercatat sendiri saat Chapter 2 terbuka; chapter lanjut hanya memberi Poin Riset di awal', () => {
    const p = finishChapterOne(playToExam('YK'));
    const before = p.state;
    const { state, records } = collectRecords(before);
    expect(records.length).toBeGreaterThan(0);
    expect(state.cash).toBe(before.cash);
    expect(getResearchState(state).researchPoints).toBe(
      getResearchState(before).researchPoints + records.length * RECORD_RESEARCH_POINTS
    );
    expect(state.newsLog.length).toBe(before.newsLog.length + 1);
    expect(collectRecords(state).records).toEqual([]);
  });

  it.each(homes)('%s: Sandbox tidak memberi hadiah rekor hanya karena stasiun awalnya', (home) => {
    const game = newHomeGame(home, 'sandbox');
    const result = collectRecords(game);
    expect(result.records).toEqual([]);
    expect(result.state.cash).toBe(game.cash);
  });

  it('kas datang dari misi utama; rekor chapter mana pun hanya memberi Poin Riset', () => {
    const p = finishChapterOne(playToExam('SGU'));
    const opened = collectRecords(p.state).state;
    const target = CAREER_MILESTONES.find((m) => m.chapter === CAMPAIGN_LAST_CHAPTER && !opened.claimedMilestones[m.id])!;
    const original = target.isComplete;
    target.isComplete = () => true;
    try {
      const { state, records } = collectRecords(opened);
      expect(records).toContain(target);
      expect(state.cash).toBe(opened.cash);
      expect(state.research!.researchPoints).toBeGreaterThan(opened.research!.researchPoints);
    } finally {
      target.isComplete = original;
    }
  });
});

describe('Simpanan lama', () => {
  const legacyGame = (patch: Partial<GameState> = {}): GameState => ({
    ...createNewGame(
      { ...newHomeGame('SGU').company, homeStationId: undefined, startingHub: 'east' },
      1_700_000_000_000,
      42
    ),
    tutorialStep: 'done',
    ...patch,
  });

  it('tidak mengunci fitur yang sudah terbuka', () => {
    const game = legacyGame();
    const migrated = { ...game, campaign: createLegacyCampaign(game, 0) };
    for (const feature of ['research', 'records', 'contracts'] as const) {
      expect(isCampaignFeatureOpen(migrated, feature)).toBe(true);
    }
    expect(migrated.campaign.goalId).toBe('buy_corridor');
    const { state } = advanceCampaign(migrated, 0);
    expect(state.campaign!.goalId).toBe('create_route');
  });

  it('hadiah yang sudah diklaim lewat misi lama tidak dibayar dua kali', () => {
    const claimedMilestones = Object.fromEntries(
      CAREER_MILESTONES.filter((m) => m.chapter === 1).map((m) => [m.id, true])
    );
    const campaign = createLegacyCampaign(legacyGame({ claimedMilestones }), 0);
    const total = 15_000_000_000;
    const claimed = CAREER_MILESTONES.filter((m) => m.chapter === 1).reduce((sum, m) => sum + m.rewardMoney, 0);
    expect(campaign.rewardScale[1]).toBeCloseTo(Math.max(0, total - claimed) / total, 6);
    expect(campaign.rewardScale[2]).toBe(1);
  });
});

describe('peringatan solar', () => {
  it('diam sebelum ada kereta bertugas, menyala saat depo kosong, mati setelah diisi sesuai panduan', () => {
    let g = createStarterRoute(buyStarterCorridorAction(newHomeGame('SGU'), 'ML'));
    expect(isDepotFuelLow(g)).toBe(false);
    g = buyStarterTrainset(g);
    g = assignTrainsetToRouteAction(g, Object.keys(g.trainsets)[0], Object.keys(g.routes)[0]);
    g = { ...g, fuel: { ...g.fuel, currentLiters: 0 } };
    expect(isDepotFuelLow(g)).toBe(true);
    expect(isDepotFuelLow({ ...g, fuel: { ...g.fuel, currentLiters: 2000 } })).toBe(false);
  });
});

describe('detail kereta', () => {
  it('terhitung juga saat kereta sedang berhenti di stasiun antara', () => {
    const p = new Playthrough(createStarterRoute(buyStarterCorridorAction(newHomeGame('SGU'), 'ML')))
      .act('rakit', (s) => buyStarterTrainset(s))
      .act('tugaskan', (s) => assignTrainsetToRouteAction(s, Object.keys(s.trainsets)[0], Object.keys(s.routes)[0]));
    expect(markTrainDetailSeen(p.state, p.trainIds[0])).toBe(p.state);
    p.tickUntil((s) => s.campaign?.goalId === 'open_detail', 30 * 60);
    const id = p.trainIds[0];
    const stopped = { ...p.state, trainsets: { [id]: { ...p.state.trainsets[id], status: 'boarding' as const } } };
    expect(markTrainDetailSeen(stopped, id).campaign?.trainDetailSeen).toBe(true);
  });
});
