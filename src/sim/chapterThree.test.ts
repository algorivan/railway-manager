import { describe, expect, it, vi } from 'vitest';
import { canPickDirection, getActiveDirection, getDirectionChoices, isNewRegionRoute } from './campaign';
import {
  Playthrough,
  buyStarterTrainset,
  createStarterRoute,
  newHomeGame,
  playToChapterThree,
  runDay,
  withTrips,
} from './campaign.testkit';
import {
  CAMPAIGN_MISSIONS,
  chooseDirectionAction,
  getGoalHint,
  getGuideStep,
  getMissionRewardRp,
  getRunningContracts,
  upgradeCampaign,
} from './campaignGoals';
import { CAREER_MILESTONES } from './careerMissions';
import {
  MAX_OPEN_OFFERS,
  getFareCap,
  getOpenOffers,
  openContractBoard,
  settleContractBoard,
  type PathLookup,
} from './contractBoard';
import { getDaopNumber, getOpenDaops } from './daop';
import {
  acceptPsoContractAction,
  assignTrainsetToRouteAction,
  createRouteAction,
  evaluateSegmentUnlock,
  findShortestUnlockedPath,
  unlockSegmentAction,
  updateRouteFaresAction,
  updateRouteScheduleAction,
} from './engine';
import { getMarketRecommendedFares } from './fareMarket';
import { HOME_STATIONS, type HomeStationId } from './homeStations';
import { getNearestNewRegion, getSuggestedRegionPair } from './newRegion';
import { evaluatePsoConditions } from './psoContracts';
import { getPsoBlocker } from './psoStatus';
import { buyStarterCorridorAction, getStarterCorridorOffers } from './starterCorridor';
import type { GameState, PsoContract } from './types';

// Simulasinya berhari-hari; batas bawaan 5 detik terlewati bila prosesornya sibuk
vi.setConfig({ testTimeout: 30_000 });

const homes = HOME_STATIONS.map((h) => h.id as HomeStationId);
const findPath: PathLookup = (s, a, b) => findShortestUnlockedPath(s, a, b, 'passenger');
const started = new Map<HomeStationId, GameState>();
/** Awal Chapter 3; dimainkan sekali per stasiun karena simulasinya berhari-hari */
const chapterThree = (id: HomeStationId): Playthrough => {
  if (!started.has(id)) started.set(id, playToChapterThree(id).state);
  return new Playthrough(started.get(id)!);
};
const fareOffer = (state: GameState): PsoContract =>
  getOpenOffers(state).find((c) => c.offer!.kind === 'fare') as PsoContract;
const dayOf = (state: GameState) => Math.floor(state.simTimeSec / 86_400) + 1;

function buyIntoNewRegion(p: Playthrough): Playthrough {
  for (let n = 0; n < 4 && p.goal === 'enter_region'; n++) {
    const target = getNearestNewRegion(p.state)!;
    p.act(`koridor ${target.corridorTitle}`, (s) => unlockSegmentAction(s, target.segmentId));
  }
  return p;
}

describe('Chapter 3: Wilayah Kedua', () => {
  it.each(homes)('%s: cara yang benar menuntaskan chapter sebelum tenggat kontrak', (id) => {
    const p = chapterThree(id);
    expect(p.goal).toBe('enter_region');
    const known = p.state.campaign!.chapterStart!.daops;
    buyIntoNewRegion(p);
    expect(p.goal).toBe('first_contract');
    expect(getOpenDaops(p.state).some((d) => !known.includes(d))).toBe(true);

    const offer = fareOffer(p.state);
    p.act('terima kontrak', (s) => acceptPsoContractAction(s, offer.id));
    expect(p.goal).toBe('region_trips');
    expect(getGuideStep(p.state)).toBe('create_route');

    const pair = getSuggestedRegionPair(p.state)!;
    const path = findPath(p.state, pair.fromId, pair.toId)!;
    const before = new Set(Object.keys(p.state.routes));
    p.act('relasi baru', (s) =>
      createRouteAction(s, {
        name: '',
        ...pair,
        fares: getMarketRecommendedFares(s, path.stationIds, { segmentIds: path.segmentIds }),
        prioritizeExistingGapeka: true,
      })
    );
    const routeId = Object.keys(p.state.routes).find((r) => !before.has(r))!;
    expect(isNewRegionRoute(p.state.campaign!, p.state.stations, p.state.routes[routeId])).toBe(true);
    expect(getGuideStep(p.state)).toBe('add_trips');
    p.act('simpan jadwal', (s) =>
      updateRouteScheduleAction(s, routeId, { ...s.routes[routeId].schedule, configured: true })
    );
    expect(getGuideStep(p.state)).toBe('second_train');
    p.act('trainset ketiga', (s) => buyStarterTrainset(s, 'KA Uji 3'))
      .act('jadwal 2×', (s) => withTrips(s, routeId, 2))
      .act('tugaskan', (s) => assignTrainsetToRouteAction(s, p.trainIds[2], routeId));
    expect(getGuideStep(p.state)).toBeNull();

    p.act('turunkan tarif', (s) =>
      updateRouteFaresAction(s, p.routeId, { ...s.routes[p.routeId].fares, economy: offer.maxEconomyFare })
    );
    expect(getPsoBlocker(p.state, p.state.psoContracts[offer.id])).toBeNull();
    const deadline = p.state.psoContracts[offer.id].deadlineDay!;
    for (let day = 0; day < 9 && p.state.campaign!.chapter < 4; day++) runDay(p);
    expect(p.state.campaign!.chapter).toBe(4);
    expect(p.goal).toBe('exec_research');
    expect(dayOf(p.state)).toBeLessThanOrEqual(deadline);
    expect(p.events.filter((e) => e.type === 'chapter_done')).toHaveLength(1);
  });

  it.each(homes)('%s: menerima kontrak lalu diam membuat kontraknya gagal', (id) => {
    const p = chapterThree(id);
    const offer = fareOffer(p.state);
    p.act('terima', (s) => acceptPsoContractAction(s, offer.id));
    expect(getPsoBlocker(p.state, p.state.psoContracts[offer.id])?.id).toBe('fare');
    for (let day = 0; day < 10; day++) runDay(p);
    expect(p.state.contractsCompleted ?? 0).toBe(0);
    expect(p.state.psoContracts[offer.id]).toBeUndefined();
    expect(p.state.newsLog.some((n) => n.detail.includes(offer.title) && n.title.includes('gagal'))).toBe(true);
    expect(p.goal).toBe('enter_region');
    // Kontrak yang gagal boleh diganti
    expect(getOpenOffers(p.state).length).toBeGreaterThan(0);
  });

  it.each(homes)('%s: petunjuk koridor bisa dibeli dan masuk ke Daop yang disebut', (id) => {
    const p = chapterThree(id);
    const target = getNearestNewRegion(p.state)!;
    expect(evaluateSegmentUnlock(p.state, target.segmentId).canUnlock).toBe(true);
    expect(getGoalHint(p.state)).toContain(target.corridorTitle);
    buyIntoNewRegion(p);
    expect(getOpenDaops(p.state)).toContain(target.daop);
  });

  it('ke-26 koridor awal punya kontrak siap terima dan jalan ke wilayah baru', () => {
    let checked = 0;
    for (const id of homes) {
      const fresh = newHomeGame(id);
      for (const offer of getStarterCorridorOffers(fresh)) {
        const built = createStarterRoute(buyStarterCorridorAction(fresh, offer.destinationId));
        const { chapterStart: _s, ...campaign } = built.campaign!;
        // Simpanan yang berhenti di akhir Chapter 2 masuk lewat pintu yang sama dengan pemain lama
        const state = upgradeCampaign(
          { ...built, campaign: { ...campaign, chapter: 3, goalId: null, installedThrough: 2 } },
          0
        );
        const label = `${id}–${offer.destinationId}`;
        expect(getOpenOffers(state).some((o) => o.offer!.kind !== 'new_region'), label).toBe(true);
        const target = getNearestNewRegion(state);
        expect(target, label).not.toBeNull();
        const price = evaluateSegmentUnlock(state, target!.segmentId).corridor!.totalUnlockCost;
        expect(price, label).toBeLessThan(10_000_000_000);
        expect(target!.purchases, label).toBeLessThanOrEqual(2);
        checked += 1;
      }
    }
    expect(checked).toBe(26);
  });

  it('relasi di dalam satu Daop, atau di antara Daop lama, tidak dihitung', () => {
    const p = buyIntoNewRegion(chapterThree('SGU'));
    const { campaign, stations } = p.state;
    const known = campaign!.chapterStart!.daops;
    const old = Object.values(stations).filter((s) => s.unlocked && known.includes(getDaopNumber(s) ?? 0));
    expect(isNewRegionRoute(campaign!, stations, { stationIds: [old[0].id, old[1].id] })).toBe(false);
    const fresh = Object.values(stations).filter((s) => getDaopNumber(s) === getOpenDaops(p.state).find((d) => !known.includes(d)));
    expect(isNewRegionRoute(campaign!, stations, { stationIds: [fresh[0].id, fresh[1].id] })).toBe(false);
    expect(isNewRegionRoute(campaign!, stations, { stationIds: [old[0].id, fresh[0].id] })).toBe(true);
  });

  it('arah baru dipilih setelah Chapter 3, termasuk Barang', () => {
    const { state } = chapterThree('SGU');
    expect(canPickDirection(state.campaign)).toBe(false);
    expect(chooseDirectionAction(state, 'layanan_publik')).toBe(state);
    const later: GameState = { ...state, campaign: { ...state.campaign!, chapter: 4, goalId: null } };
    expect(getActiveDirection(later)).toBeNull();
    expect(getDirectionChoices(later.campaign!).map((d) => d.id)).toContain('barang');
    const picked = chooseDirectionAction(later, 'barang');
    expect(getActiveDirection(picked)).toBe('barang');
    expect(chooseDirectionAction(picked, 'jarak_jauh')).toBe(picked);
  });
});

describe('Simpanan yang dibuat sebelum Chapter 3 ada', () => {
  const beforeUpgrade = (): GameState => {
    const { state } = chapterThree('SGU');
    const { installedThrough: _i, chapterStart: _s, regionTrips: _r, ...campaign } = state.campaign!;
    const { contractBoard: _b, ...rest } = state;
    return {
      ...rest,
      psoContracts: Object.fromEntries(Object.entries(state.psoContracts).filter(([, c]) => !c.offer)),
      campaign: { ...campaign, goalId: null },
    };
  };

  it('melanjutkan dari misi pertama Chapter 3 dengan papan kontrak terisi', () => {
    const upgraded = upgradeCampaign(beforeUpgrade(), 0);
    expect(upgraded.campaign!.goalId).toBe('enter_region');
    expect(upgraded.campaign!.chapterStart!.chapter).toBe(3);
    expect(getOpenOffers(upgraded).length).toBeGreaterThan(0);
    expect(upgradeCampaign(upgraded, 0)).toBe(upgraded);
  });

  it('hadiahnya dikurangi kas dari rekor Chapter 3 yang sudah diterima', () => {
    const old = beforeUpgrade();
    const records = CAREER_MILESTONES.filter((m) => m.chapter === 3);
    const mission = CAMPAIGN_MISSIONS.find((m) => m.chapter === 3)!;
    const claim = (list: typeof records): GameState => ({
      ...old,
      claimedMilestones: { ...old.claimedMilestones, ...Object.fromEntries(list.map((m) => [m.id, true])) },
    });
    const reward = (s: GameState) => getMissionRewardRp(upgradeCampaign(s, 0).campaign!, mission);
    expect(reward(claim(records.slice(0, 2)))).toBeLessThan(reward(old));
    expect(reward(old)).toBeLessThanOrEqual(mission.rewardRp);
  });

  it('pemain yang masih di Chapter 2 tidak dilompatkan', () => {
    const old = beforeUpgrade();
    const midway: GameState = { ...old, campaign: { ...old.campaign!, chapter: 2, goalId: 'full_day' } };
    const upgraded = upgradeCampaign(midway, 0);
    expect(upgraded.campaign!.goalId).toBe('full_day');
    expect(upgraded.campaign!.chapterStart).toBeUndefined();
  });
});

describe('Papan kontrak', () => {
  const settle = (state: GameState, day: number) => {
    const books = {
      psoContracts: Object.fromEntries(Object.entries(state.psoContracts).map(([id, c]) => [id, { ...c }])),
      freightContracts: Object.fromEntries(
        Object.entries(state.freightContracts ?? {}).map(([id, c]) => [id, { ...c }])
      ),
    };
    const { board } = settleContractBoard({ ...state, ...books }, books, day, findPath);
    return { ...state, ...books, contractBoard: board };
  };

  it.each(homes)('%s: 60 hari tanpa jawaban tetap menyisakan tawaran siap terima, paling banyak tiga', (id) => {
    let state = chapterThree(id).state;
    const start = dayOf(state);
    for (let day = start + 1; day <= start + 60; day++) {
      state = settle(state, day);
      const offers = getOpenOffers(state);
      expect(offers.length).toBeLessThanOrEqual(MAX_OPEN_OFFERS);
      expect(new Set(offers.map((o) => o.offer!.kind)).size).toBe(offers.length);
      expect(offers.every((o) => o.offer!.expiresAtDay >= day)).toBe(true);
      expect(offers.some((o) => 'targetTrips' in o && evaluatePsoConditions(state, o).canAccept)).toBe(true);
    }
  });

  it('batas tarif selalu di bawah tarif relasi, dan kontraknya tertutup selama Chapter 2', () => {
    for (const id of homes) {
      const { state } = chapterThree(id);
      expect(fareOffer(state).maxEconomyFare).toBeLessThan(Object.values(state.routes)[0].fares.economy);
      const early = { ...state, psoContracts: {}, campaign: { ...state.campaign!, chapter: 2 } };
      expect(openContractBoard(early, findPath)).toBe(early);
    }
    expect(getFareCap(100_000)).toBe(80_000);
    expect(getFareCap(5_000)).toBe(15_000);
  });

  it('kargo hanya ditawarkan bila ekspansinya sudah diriset', () => {
    let state = chapterThree('SGU').state;
    const start = dayOf(state);
    for (let day = start + 1; day <= start + 30; day++) {
      state = settle(state, day);
      expect(Object.values(state.freightContracts ?? {}).some((c) => c.offer)).toBe(false);
    }
  });

  it('kontrak berjalan ditampilkan bersama alasan trip belum dihitung', () => {
    const p = chapterThree('SGU');
    const offer = fareOffer(p.state);
    p.act('terima', (s) => acceptPsoContractAction(s, offer.id));
    const [running] = getRunningContracts(p.state);
    expect(running.id).toBe(offer.id);
    expect(running.blocker).toContain('batasnya');
  });
});
