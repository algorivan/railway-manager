/** Pembantu tes: memainkan Chapter 1 sampai 3 lewat aksi yang sama dengan yang dipakai layar game. */
import { chooseDirectionAction, advanceCampaign, type CampaignEvent } from './campaignGoals';
import {
  acceptPsoContractAction,
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  estimateRouteOneWayMinutes,
  findShortestUnlockedPath,
  getDefaultHeadwayMin,
  tickSimulation,
  unlockSegmentAction,
  updateRouteFaresAction,
  updateRouteScheduleAction,
} from './engine';
import { getOpenOffers } from './contractBoard';
import { getMarketRecommendedFares } from './fareMarket';
import { STARTER_CONSIST, getHubForHomeStation, type HomeStationId } from './homeStations';
import { getNearestNewRegion, getSuggestedRegionPair } from './newRegion';
import { getResearchState } from './researchTree';
import { buyStarterCorridorAction, getStarterCorridorOffers } from './starterCorridor';
import type { GameMode, GameState, RouteSchedule } from './types';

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
