/** Pembantu tes: memainkan Chapter 1 sampai 3 lewat aksi yang sama dengan yang dipakai layar game. */
import { chooseDirectionAction, advanceCampaign, markForecastSeen, type CampaignEvent } from './campaignGoals';
import {
  acceptPsoContractAction,
  assignTrainsetToRouteAction,
  buyRescueUnitAction,
  buyFuelAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  dispatchRescueToHazardAction,
  disbandTrainsetToInventoryAction,
  dispatchRescueUnitAction,
  estimateRouteOneWayMinutes,
  findShortestUnlockedPath,
  fulfillResearchComponentAction,
  getDefaultHeadwayMin,
  getEligibleRescueDepotStations,
  handleSocialComplaintAction,
  tickSimulation,
  unlockResearchNodeAction,
  unlockSegmentAction,
  updateRouteFaresAction,
  updateRouteScheduleAction,
  upgradeSegmentDoubleTrackAction,
} from './engine';
import { getOpenOffers } from './contractBoard';
import { getMarketRecommendedFares } from './fareMarket';
import { STARTER_CONSIST, getHubForHomeStation, type HomeStationId } from './homeStations';
import { JAKARTA_IDS, SURABAYA_IDS, isJavaRoute } from './campaign';
import { getDaopNumber } from './daop';
import { getHoldingTrack, getHolidayForecast } from './holidayExam';
import {
  RUSH_MAX_DELAY_MIN,
  RUSH_TRIPS_TARGET,
  getBottlenecks,
  getRushHour,
  getSuggestedSharedPair,
  getTrackToWiden,
  markTrackAction,
} from './trackLoad';
import { getActiveHazards, getRescueCoverage } from './disruption';
import { findCheapestCorridorPath } from './corridorPath';
import { getLinkPath, getWestResearch, type LinkGoal } from './javaLink';
import { canServiceStopAtStation } from './mapOverrides';
import { getUnservedDaops } from './javaUnion';
import { ensureSocialState } from './netizenEngine';
import { getNearestNewRegion, getSuggestedRegionPair } from './newRegion';
import { RESEARCH_NODE_MAP, getResearchState } from './researchTree';
import { MARKET_MIN_LOAD_PCT, getFareTrials, getMarketPair } from './classMarket';
import { buyStarterCorridorAction, getStarterCorridorOffers } from './starterCorridor';
import type { GameMode, GameState, RouteSchedule, ServiceClass, Station } from './types';

export function newHomeGame(homeStationId: HomeStationId, gameMode: GameMode = 'career', seed = 42): GameState {
  return createNewGame(
    {
      name: 'PT Kereta Uji',
      code: 'UJI',
      primaryColor: '#005A9C',
      accentColor: '#EC7D00',
      tempoMode: 'realistic',
      gameMode,
      startingHub: getHubForHomeStation(homeStationId),
      homeStationId,
      createdAtRealMs: 1_700_000_000_000,
    },
    1_700_000_000_000,
    seed
  );
}

export class Playthrough {
  events: CampaignEvent[] = [];

  constructor(public state: GameState) {
    this.advance();
  }

  private advance() {
    const result = advanceCampaign(this.state, 1_700_000_000_000);
    this.state = result.state;
    this.events.push(...result.events);
  }

  /** Jalankan satu aksi. Gagal bila aksinya ditolak engine. */
  act(name: string, action: (state: GameState) => GameState): this {
    const next = action(this.state);
    if (next === this.state) throw new Error(`Aksi ditolak: ${name}`);
    this.state = next;
    this.advance();
    return this;
  }

  tick(simSec: number, stepSec = 60): this {
    for (let left = simSec; left > 0; left -= stepSec) {
      this.state = tickSimulation(this.state, Math.min(stepSec, left), 1_700_000_000_000, false).state;
      this.advance();
    }
    return this;
  }

  tickUntil(done: (state: GameState) => boolean, maxSimSec: number, stepSec = 60): this {
    for (let left = maxSimSec; left > 0 && !done(this.state); left -= stepSec) this.tick(stepSec, stepSec);
    if (!done(this.state)) throw new Error('Keadaan yang ditunggu tidak tercapai');
    return this;
  }

  get goal() {
    return this.state.campaign?.goalId ?? null;
  }

  get routeId() {
    return Object.keys(this.state.routes)[0];
  }

  get trainIds() {
    return Object.keys(this.state.trainsets);
  }
}

export function buyStarterTrainset(state: GameState, name = 'KA Uji 1'): GameState {
  return buyTrainsetAction(state, { name, locoSpecId: 'CC201', carriageSpecIds: [...STARTER_CONSIST] });
}

export function createStarterRoute(state: GameState): GameState {
  const pack = state.campaign!.starterPackage!;
  return createRouteAction(state, {
    name: '',
    fromId: pack.stationIds[0],
    toId: pack.destinationId,
    fares: getMarketRecommendedFares(state, pack.stationIds, { segmentIds: pack.segmentIds }),
    // Sama dengan yang dikirim tombol "Resmikan Relasi Baru"
    prioritizeExistingGapeka: true,
  });
}

/** Jadwal n× pulang-pergi dengan jarak antarkeberangkatan yang sama dengan editor jadwal */
export function withTrips(state: GameState, routeId: string, tripsPerDay: number, patch: Partial<RouteSchedule> = {}): GameState {
  const route = state.routes[routeId];
  const oneWay = estimateRouteOneWayMinutes(route, state.stations);
  const headwayMin = getDefaultHeadwayMin(oneWay, route.turnaroundMin, tripsPerDay);
  return updateRouteScheduleAction(state, routeId, { ...route.schedule, tripsPerDay, headwayMin, ...patch });
}

/** Chapter 1 sampai jadwal 2× pulang-pergi, persis urutan kartu tujuan */
export function playToExam(homeStationId: HomeStationId, destinationId?: string): Playthrough {
  const p = new Playthrough(newHomeGame(homeStationId));
  const target = destinationId ?? getStarterCorridorOffers(p.state)[0].destinationId;
  p.act('beli koridor', (s) => buyStarterCorridorAction(s, target))
    .act('buat relasi', createStarterRoute)
    .act('rakit', (s) => buyStarterTrainset(s))
    .act('tugaskan', (s) => assignTrainsetToRouteAction(s, Object.keys(s.trainsets)[0], Object.keys(s.routes)[0]))
    .tickUntil((s) => Object.values(s.trainsets)[0].status === 'running', 30 * 60)
    .act('buka detail', (s) => ({ ...s, campaign: { ...s.campaign!, trainDetailSeen: true } }))
    .tickUntil((s) => s.totalTripsCompleted > 0, 12 * 3600)
    .act('isi solar', (s) => buyFuelAction(s, 6000))
    .act('jadwal 2×', (s) => withTrips(s, Object.keys(s.routes)[0], 2));
  return p;
}

export function finishChapterOne(p: Playthrough): Playthrough {
  return p
    .act('pilih arah', (s) => chooseDirectionAction(s, 'jarak_jauh'))
    .act('trainset kedua', (s) => buyStarterTrainset(s, 'KA Uji 2'));
}

/** Isi tangki lalu jalankan satu hari */
export function runDay(p: Playthrough): Playthrough {
  if (p.state.fuel.currentLiters < 9_000) p.act('isi solar', (s) => buyFuelAction(s, 12_000));
  return p.tick(86_400, 120);
}

/** Chapter 1 dan 2 tuntas; dua kereta di jadwal 4× pulang-pergi */
export function playToChapterThree(homeStationId: HomeStationId): Playthrough {
  const p = finishChapterOne(playToExam(homeStationId));
  p.act('tugaskan kereta kedua', (s) => assignTrainsetToRouteAction(s, p.trainIds[1], p.routeId))
    .act('jadwal 4×', (s) => withTrips(s, p.routeId, 4))
    .act('riset', (s) => {
      const research = getResearchState(s);
      return { ...s, research: { ...research, unlockedNodeIds: [...research.unlockedNodeIds, 'UJI_RISET'] } };
    });
  for (let day = 0; day < 9 && p.state.campaign!.chapter < 3; day++) runDay(p);
  return p;
}

/** Membuat relasi, menyimpan jadwalnya, lalu mengembalikan id-nya */
export function openRoute(p: Playthrough, fromId: string, toId: string, tripsPerDay = 2): string {
  const path = findShortestUnlockedPath(p.state, fromId, toId, 'passenger')!;
  const before = new Set(Object.keys(p.state.routes));
  p.act(`relasi ${fromId}-${toId}`, (s) =>
    createRouteAction(s, {
      name: '',
      fromId,
      toId,
      fares: getMarketRecommendedFares(s, path.stationIds, { segmentIds: path.segmentIds }),
      prioritizeExistingGapeka: true,
    })
  );
  const routeId = Object.keys(p.state.routes).find((r) => !before.has(r))!;
  p.act('simpan jadwal', (s) => withTrips(s, routeId, tripsPerDay, { configured: true }));
  return routeId;
}

/** Chapter 1 sampai 3 tuntas: tiga kereta, dua relasi, satu kontrak Tarif Rakyat selesai */
export function playToChapterFour(homeStationId: HomeStationId): Playthrough {
  const p = playToChapterThree(homeStationId);
  for (let n = 0; n < 4 && p.goal === 'enter_region'; n++) {
    p.act('koridor', (s) => unlockSegmentAction(s, getNearestNewRegion(s)!.segmentId));
  }
  const offer = getOpenOffers(p.state).find((c) => c.offer!.kind === 'fare')!;
  p.act('terima kontrak', (s) => acceptPsoContractAction(s, offer.id));
  const pair = getSuggestedRegionPair(p.state)!;
  const routeId = openRoute(p, pair.fromId, pair.toId);
  p.act('trainset ketiga', (s) => buyStarterTrainset(s, 'KA Uji 3'))
    .act('tugaskan', (s) => assignTrainsetToRouteAction(s, p.trainIds[2], routeId))
    .act('turunkan tarif', (s) =>
      updateRouteFaresAction(s, p.routeId, {
        ...s.routes[p.routeId].fares,
        economy: 'maxEconomyFare' in offer ? offer.maxEconomyFare : 0,
      })
    );
  for (let day = 0; day < 9 && p.state.campaign!.chapter < 4; day++) runDay(p);
  return p;
}

export function researchExecutive(p: Playthrough): Playthrough {
  for (const component of RESEARCH_NODE_MAP.rd_exec_gen1.components!) {
    p.act(component.id, (s) => fulfillResearchComponentAction(s, 'rd_exec_gen1', component.id));
  }
  return p.act('riset eksekutif', (s) => unlockResearchNodeAction(s, 'rd_exec_gen1'));
}

export function addExecutiveTrain(p: Playthrough, routeId: string, end?: 'origin' | 'terminus'): Playthrough {
  return p
    .act('beli eksekutif', (s) =>
      buyTrainsetAction(s, {
        name: 'KA Eksekutif',
        locoSpecId: 'CC201',
        carriageSpecIds: ['K1_GEN1', 'K1_GEN1', 'P_POWER'],
      })
    )
    .act('tugaskan eksekutif', (s) => assignTrainsetToRouteAction(s, p.trainIds.at(-1)!, routeId, end));
}

export const scaleFare = (s: GameState, routeId: string, cls: ServiceClass, factor: number): GameState => {
  const round = factor > 1 ? Math.ceil : Math.floor;
  const { fares } = s.routes[routeId];
  return updateRouteFaresAction(s, routeId, { ...fares, [cls]: round((fares[cls] * factor) / 5_000) * 5_000 });
};

/** Lima kereta menghabiskan lebih banyak solar daripada isian runDay */
export async function runDays(p: Playthrough, days: number, isDone: () => boolean = () => false): Promise<void> {
  for (let half = 0; half < days * 2 && !isDone(); half++) {
    if (p.state.fuel.currentLiters < 15_000) p.act('isi solar', (s) => buyFuelAction(s, 20_000));
    p.tick(43_200, 120);
    // Memberi giliran ke Vitest di antara simulasi panjang
    await new Promise((resolve) => setTimeout(resolve));
  }
}

/** Pemain yang menuruti petunjuk kartu: setiap hari menurunkan tarif kelas yang masih sepi */
export async function followHints(p: Playthrough, tunedRouteId: string): Promise<void> {
  const isDone = () => p.state.campaign!.chapter > 4;
  for (let day = 0; day < 20 && !isDone(); day++) {
    await runDays(p, 1, isDone);
    if (p.goal === 'fare_tuned') {
      const trial = getFareTrials(p.state)[0];
      if (Math.abs(trial.changePct) < 10 || (trial.loadPct ?? 100) < MARKET_MIN_LOAD_PCT) {
        p.act('turunkan tarif', (s) => scaleFare(s, tunedRouteId, 'executive', 0.9));
      }
    } else if (p.goal === 'two_markets') {
      const pair = getMarketPair(p.state);
      for (const m of [pair.economy, pair.executive]) {
        if (m?.blocker === 'load') p.act('turunkan tarif', (s) => scaleFare(s, m.route.id, m.cls, 0.9));
      }
    }
  }
}

/** Kereta eksekutif di relasi tersendiri pada koridor asal, sampai misi kedua tuntas */
export async function openExecutiveRoute(p: Playthrough): Promise<{ economy: string; executive: string }> {
  const economy = Object.keys(p.state.routes)[0];
  const { stationIds } = p.state.routes[economy];
  const executive = openRoute(p, stationIds[0], stationIds.at(-1)!, 2);
  addExecutiveTrain(p, executive);
  await runDays(p, 3, () => p.goal !== 'two_classes');
  return { economy, executive };
}

/** Chapter 4 tuntas lewat jalan yang sama dengan pemain yang menuruti petunjuk */
export async function playToChapterFive(start: Playthrough): Promise<Playthrough> {
  const p = researchExecutive(start);
  const { economy, executive } = await openExecutiveRoute(p);
  p.act('naikkan tarif', (s) => scaleFare(s, executive, 'executive', 1.1))
    .act('kurangi ekonomi', (s) => withTrips(s, economy, 2))
    .act('tambah eksekutif', (s) => withTrips(s, executive, 3));
  addExecutiveTrain(p, executive, 'terminus');
  await followHints(p, executive);
  return p;
}

// ── Chapter 5 dan 6 ──────────────────────────────────────────────────────

/** Mengirim unit penolong ke gangguan jalur dan kereta mogok yang belum ditangani */
export function sendRescue(p: Playthrough): void {
  for (const hazard of getActiveHazards(p.state)) {
    if (hazard.assignedRescueIds.length === 0) p.state = dispatchRescueToHazardAction(p.state, hazard.id);
  }
  for (const train of Object.values(p.state.trainsets)) {
    if (train.status === 'breakdown' && !train.assignedRescueUnitId) p.state = dispatchRescueUnitAction(p.state, train.id);
  }
}

/** Menjawab keluhan warganet: bukti perbaikan bila bisa, kompensasi bila belum */
export function answerComplaints(p: Playthrough): void {
  for (const post of ensureSocialState(p.state).posts ?? []) {
    if (post.kind !== 'complaint' || post.status === 'resolved' || post.handledAction) continue;
    const proved = handleSocialComplaintAction(p.state, post.id, 'prove_fix');
    p.state = (proved.outcome.outcome === 'blocked' ? handleSocialComplaintAction(p.state, post.id, 'compensate') : proved).state;
  }
}

/** Pemain yang memeriksa perusahaannya tiap dua jam: solar terisi, gangguan ditangani, perawatan otomatis */
export async function operate(p: Playthrough, days: number, isDone: () => boolean = () => false): Promise<void> {
  p.state = { ...p.state, fuel: { ...p.state.fuel, autoSchedulePeriodic: true, autoSchedulePa: true } };
  for (let step = 0; step < days * 12 && !isDone(); step++) {
    if (p.state.fuel.currentLiters < 15_000) p.state = buyFuelAction(p.state, 20_000);
    sendRescue(p);
    answerComplaints(p);
    p.tick(7_200, 120);
    if (step % 6 === 5) await new Promise((resolve) => setTimeout(resolve));
  }
}

/** Menunggu sampai kasnya cukup, lalu menjalankan aksinya */
export async function actWhenAffordable(
  p: Playthrough,
  name: string,
  action: (state: GameState) => GameState,
  maxDays = 40
): Promise<void> {
  for (let day = 0; day < maxDays && action(p.state) === p.state; day++) await operate(p, 1);
  p.act(name, action);
}

/** Membeli koridor termurah satu per satu sampai tujuannya tercapai */
export async function buyLink(p: Playthrough, goal: LinkGoal): Promise<void> {
  for (let n = 0; n < 40 && p.goal === goal; n++) {
    await actWhenAffordable(p, goal, (s) => unlockSegmentAction(s, getLinkPath(s, goal)!.corridors[0].id));
  }
}

/** Relasi langsung Jakarta–Surabaya lewat jalur terpendek yang sudah terbuka */
export function openJavaRoute(p: Playthrough): string {
  const pairs = JAKARTA_IDS.flatMap((from) =>
    SURABAYA_IDS.map((to) => ({ from, to, km: findShortestUnlockedPath(p.state, from, to, 'passenger')?.distanceKm ?? Infinity }))
  ).sort((a, b) => a.km - b.km);
  return openRoute(p, pairs[0].from, pairs[0].to, 1);
}

export async function addTrain(p: Playthrough, routeId: string, end?: 'origin' | 'terminus'): Promise<void> {
  await actWhenAffordable(p, 'beli trainset', (s) => buyStarterTrainset(s, `KA Uji ${p.trainIds.length + 1}`));
  p.act('tugaskan', (s) => assignTrainsetToRouteAction(s, p.trainIds.at(-1)!, routeId, end));
}

/** Chapter 5 tuntas: jaringan Jakarta–Surabaya, dua unit penolong, satu relasi langsung */
export async function playToChapterSix(p: Playthrough): Promise<Playthrough> {
  await buyLink(p, 'metro_city');
  await buyLink(p, 'coast_link');
  const home = getDaopNumber(p.state.stations[p.state.company.homeStationId!]);
  await actWhenAffordable(p, 'pangkalan kedua', (s) => {
    const depot = getEligibleRescueDepotStations(s).find((d) => getDaopNumber(d) !== home);
    return depot ? buyRescueUnitAction(s, depot.id) : s;
  });
  await addTrain(p, openJavaRoute(p), 'origin');
  await operate(p, 12, () => p.state.campaign!.chapter > 5);
  return p;
}

/** Chapter 6 tuntas: unit penolong tersebar, satu trainset cadangan, badai ditangani dalam dua jam */
export async function playToChapterSeven(p: Playthrough): Promise<Playthrough> {
  for (let n = 0; n < 9 && p.goal === 'rescue_reach'; n++) {
    await actWhenAffordable(p, 'unit penolong', (s) => buyRescueUnitAction(s, getRescueCoverage(s).missing!.depotId));
  }
  if (p.goal === 'spare_train') await actWhenAffordable(p, 'cadangan', (s) => buyStarterTrainset(s, 'Cadangan'));
  await operate(p, 14, () => p.state.campaign!.chapter > 6);
  return p;
}

/** Chapter 7 tuntas: satu petak dibenahi, cadangan dipakai di relasi baru, lalu kereta ditambah satu per hari */
export async function playToChapterEight(p: Playthrough): Promise<Playthrough> {
  p.act('tandai petak', (s) => markTrackAction(s, getBottlenecks(s)[0].segmentId));
  // Dua relasi di koridor asal: ekonomi pertama dan eksekutif dari Chapter 4
  const [economy, , executive] = Object.keys(p.state.routes);
  const addTrips = (routeId: string, extra: number) => {
    const trips = p.state.routes[routeId].schedule.tripsPerDay + extra;
    p.act('tambah jadwal', (s) => withTrips(s, routeId, trips, { configured: true, headwayMin: Math.floor(1080 / trips) }));
  };
  const widen = (segmentId: string) => {
    const track = getTrackToWiden(p.state, segmentId);
    if (track) p.state = upgradeSegmentDoubleTrackAction(p.state, track.id);
  };
  const marked = p.state.campaign!.markedTrack!;
  const relieved = upgradeSegmentDoubleTrackAction(p.state, marked.segmentId);
  if (relieved !== p.state) p.state = relieved;
  else addTrips(Object.keys(marked.schedules)[0], 1);
  await operate(p, 1, () => p.goal === 'share_track');

  const pair = getSuggestedSharedPair(p.state)!;
  const shared = openRoute(p, pair.fromId, pair.toId, 2);
  const spare = p.trainIds.find((id) => !p.state.trainsets[id].routeId)!;
  p.act('pakai cadangan', (s) => assignTrainsetToRouteAction(s, spare, shared, 'origin'));
  await operate(p, 12, () => p.goal === 'rush_hour');

  for (let day = 0; day < 30 && p.state.campaign!.chapter < 8; day++) {
    const rush = getRushHour(p.state);
    if (rush.segmentId && rush.trips >= RUSH_TRIPS_TARGET && rush.avgDelayMin > RUSH_MAX_DELAY_MIN) widen(rush.segmentId);
    if (rush.trips < RUSH_TRIPS_TARGET) {
      const bought = buyStarterTrainset(p.state, `KA Uji ${p.trainIds.length + 1}`);
      if (bought !== p.state) {
        p.state = bought;
        const routeId = day % 2 ? executive : economy;
        addTrips(routeId, 2);
        p.act('tugaskan', (s) => assignTrainsetToRouteAction(s, p.trainIds.at(-1)!, routeId, day % 4 < 2 ? 'origin' : 'terminus'));
      }
    }
    await operate(p, 1, () => p.state.campaign!.chapter > 7);
  }
  return p;
}

/** Chapter 8 tuntas: riset lokomotif, lokomotif baru di relasi paling hemat, satu rangkaian lama dibongkar */
export async function playToChapterNine(p: Playthrough): Promise<Playthrough> {
  for (const c of RESEARCH_NODE_MAP.rd_loco_aero.components ?? []) {
    p.state = fulfillResearchComponentAction(p.state, 'rd_loco_aero', c.id);
  }
  p.act('riset CC 203', (s) => unlockResearchNodeAction(s, 'rd_loco_aero'));
  await renewCheapestRoute(p, 2);
  const economy = Object.keys(p.state.routes)[0];
  const old = p.trainIds.find((id) => p.state.trainsets[id].routeId === economy)!;
  p.act('bongkar rangkaian lama', (s) => disbandTrainsetToInventoryAction(s, old));
  await operate(p, 14, () => p.state.campaign!.chapter > 8);
  return p;
}

/** Menambah kereta CC 203 beserta jadwalnya di relasi Jakarta–Surabaya, relasi paling hemat */
export async function renewCheapestRoute(p: Playthrough, count: number): Promise<void> {
  const java = Object.values(p.state.routes).find(isJavaRoute)!;
  const trips = java.schedule.tripsPerDay + count;
  p.act('jadwal tambahan', (s) => withTrips(s, java.id, trips, { configured: true, headwayMin: Math.floor(1080 / trips) }));
  for (let i = 0; i < count; i++) {
    await actWhenAffordable(p, 'kereta CC 203', (s) =>
      buyTrainsetAction(s, {
        name: 'Armada Baru',
        locoSpecId: 'CC203',
        carriageSpecIds: [...Object.values(s.trainsets)[0].carriageSpecIds],
      })
    );
    p.act('tugaskan', (s) => assignTrainsetToRouteAction(s, p.trainIds.at(-1)!, java.id, i % 2 ? 'origin' : 'terminus'));
  }
}

export async function playToChapterTen(p: Playthrough): Promise<Playthrough> {
  p.act('buka ramalan', markForecastSeen);
  await operate(p, 3, () => p.goal === 'extra_trains');
  // Dua relasi yang paling kekurangan kursi menurut ramalan
  for (const { route } of getHolidayForecast(p.state).slice(0, 2)) {
    const trips = p.state.routes[route.id].schedule.tripsPerDay + 2;
    await addTrain(p, route.id, 'terminus');
    p.act('jadwal tambahan', (s) => withTrips(s, route.id, trips, { configured: true, headwayMin: Math.floor(1080 / trips) }));
  }
  // Bila tripnya tertahan rel tunggal, kartu misi menunjuk petak yang perlu dilebarkan
  for (let day = 0; day < 21 && p.state.campaign!.chapter < 10; day++) {
    const holding = getHoldingTrack(p.state);
    if (holding) p.state = upgradeSegmentDoubleTrackAction(p.state, holding.id);
    await operate(p, 1, () => p.state.campaign!.chapter > 9);
  }
  return p;
}

/** Relasi 40–350 km dengan kedua ujung di Daop yang sama, atau satu ujung bila tidak ada */
function findDaopPair(state: GameState, daop: number): { from: string; to: string } | null {
  const isStop = (s: Station) =>
    s.unlocked && !s.isJunctionNode && !s.isHeritageInactive && s.stationClass !== 'kecil' && canServiceStopAtStation(s, 'intercity');
  const cities = Object.values(state.stations).filter(isStop).sort((a, b) => b.dailyDemand - a.dailyDemand);
  const local = cities.filter((s) => getDaopNumber(s) === daop).slice(0, 5);
  for (const others of [local, cities.slice(0, 40)]) {
    for (const from of local) {
      for (const to of others) {
        const km = from === to ? 0 : (findShortestUnlockedPath(state, from.id, to.id, 'passenger')?.distanceKm ?? 0);
        if (km >= 40 && km <= 350) return { from: from.id, to: to.id };
      }
    }
  }
  return null;
}

/** Sampai ujian Satu Jawa dimulai: kedua ujung terhubung dan sembilan Daop dilayani */
export async function playToOneJava(p: Playthrough): Promise<Playthrough> {
  for (const node of getWestResearch(p.state)) {
    for (const c of node.components ?? []) {
      if (getResearchState(p.state).fulfilledComponents?.[node.id]?.includes(c.id)) continue;
      await actWhenAffordable(p, c.id, (s) => fulfillResearchComponentAction(s, node.id, c.id));
    }
    await actWhenAffordable(p, node.id, (s) => unlockResearchNodeAction(s, node.id));
  }
  await buyLink(p, 'west_end');
  await buyLink(p, 'east_end');
  for (let n = 0; n < 20 && p.goal === 'all_daops'; n++) {
    const daop = getUnservedDaops(p.state)[0];
    const pair = findDaopPair(p.state, daop);
    if (!pair) {
      await actWhenAffordable(p, `jalur Daop ${daop}`, (s) => {
        const path = findCheapestCorridorPath(s, (c) => c.stationIds.some((id) => getDaopNumber(s.stations[id]) === daop && !s.stations[id].unlocked));
        return path ? unlockSegmentAction(s, path.corridors[0].id) : s;
      });
      continue;
    }
    await addTrain(p, openRoute(p, pair.from, pair.to, 1));
  }
  return p;
}
