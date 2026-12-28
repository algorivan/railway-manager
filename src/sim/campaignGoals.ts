import {
  CAMPAIGN_LAST_CHAPTER,
  canPickDirection,
  FIRST_DIRECTION_LAST_CHAPTER,
  createInitialCampaign,
  getDirectionChoices,
  isCampaignFeatureOpen,
  type CampaignDirectionId,
  type CampaignGoalId,
  type CampaignState,
  type FirstTripReport,
} from './campaign';
import { CAREER_MILESTONES, getStarterSegmentCount, type MilestoneDefinition } from './careerMissions';
import {
  CLASS_LABEL,
  FARE_MIN_CHANGE_PCT,
  FARE_STREAK_TARGET,
  MARKET_MIN_LOAD_PCT,
  MARKET_MIN_TRAINS,
  MARKET_MIN_TRIPS,
  MARKET_STREAK_TARGET,
  describeMarketBlocker,
  getFareTrials,
  getMarketPair,
  getTwoClassStep,
  hasBothClassesRunning,
  isFareTrialOnTrack,
} from './classMarket';
import { openContractBoard } from './contractBoard';
import { getDaopLabel, getOpenDaops } from './daop';
import {
  addNews,
  claimMilestoneAction,
  findShortestUnlockedPath,
  getRouteDepartureTimeSlots,
  getTrainAssignedRouteIds,
  isFreightTrainset,
  requiresInitialGapeka,
} from './engine';
import { getNearestNewRegion, getNewRegionRoutes, hasEnteredNewRegion } from './newRegion';
import { getPsoBlocker } from './psoStatus';
import { RESEARCH_ROOT_NODE_IDS, getResearchState, isCarriageUnlockedByResearch } from './researchTree';
import { litersPerRoundTrip } from './fuelAlert';
import type { DailyFinanceSnapshot, GameState, Route, RouteSchedule, Trainset } from './types';

export interface CampaignMissionDef {
  id: string;
  chapter: number;
  title: string;
  /** Inti masalah chapter ini dalam satu kalimat, tampil di panel misi */
  summary: string;
  rewardRp: number;
  isExam: boolean;
  goalIds: readonly CampaignGoalId[];
}

export interface CampaignGoalProgress {
  current: number;
  target: number;
  unit: string;
}

export interface CampaignGoalDef {
  id: CampaignGoalId;
  /** Nomor langkah di chapter; dua tujuan boleh berbagi satu langkah */
  step: number;
  getTitle: (state: GameState) => string;
  getHint?: (state: GameState) => string | null;
  getProgress?: (state: GameState) => CampaignGoalProgress | null;
  /** Ujian: pemain diminta mengerjakan sendiri, tanpa tombol Tunjukkan */
  unguided?: boolean;
  isDone: (state: GameState) => boolean;
}

export interface CampaignChapterDef {
  chapter: number;
  title: string;
  problem: string;
  /** Yang terbuka setelah chapter ini tuntas */
  unlocks: string;
  stepCount: number;
}

export const CAMPAIGN_CHAPTERS: readonly CampaignChapterDef[] = [
  {
    chapter: 1,
    title: 'Peluit Pertama',
    problem: 'Buat satu kereta berjalan dan untung.',
    unlocks: 'Riset dan Rekor',
    stepCount: 11,
  },
  {
    chapter: 2,
    title: 'Dua Kereta, Satu Jadwal',
    problem: 'Kereta kedua tidak menghasilkan apa-apa kalau jadwalnya salah.',
    unlocks: 'Kontrak PSO, MoU, dan kargo',
    stepCount: 4,
  },
  {
    chapter: 3,
    title: 'Wilayah Kedua',
    problem: 'Keluar dari daerah asal, dan tepati janji ke pihak lain.',
    unlocks: 'Arah Barang',
    stepCount: 4,
  },
  {
    chapter: 4,
    title: 'Kelas dan Tarif',
    problem: 'Penumpang ekonomi dan eksekutif mau membayar harga yang berbeda.',
    unlocks: 'Riset kelas premium',
    stepCount: 4,
  },
];

const B = 1_000_000_000;

export const CAMPAIGN_MISSIONS: readonly CampaignMissionDef[] = [
  {
    id: 'CH1_FIRST_LINE',
    chapter: 1,
    title: 'Buka Jalur Pertama',
    summary: 'Pilih stasiun, beli koridor, lalu buat relasi di atasnya.',
    rewardRp: 3 * B,
    isExam: false,
    goalIds: ['pick_station', 'buy_corridor', 'create_route'],
  },
  {
    id: 'CH1_FIRST_WHISTLE',
    chapter: 1,
    title: 'Peluit Pertama',
    summary: 'Rakit trainset, tugaskan, dan lihat keretanya berjalan.',
    rewardRp: 3 * B,
    isExam: false,
    goalIds: ['buy_trainset', 'assign_train', 'depart', 'open_detail'],
  },
  {
    id: 'CH1_FIRST_PROFIT',
    chapter: 1,
    title: 'Untung Pertama',
    summary: 'Tuntaskan satu trip, isi solar, lalu tambah perjalanan.',
    rewardRp: 3 * B,
    isExam: false,
    goalIds: ['first_trip', 'buy_fuel', 'add_trips'],
  },
  {
    id: 'CH1_EXAM',
    chapter: 1,
    title: 'Jalan Sendiri',
    summary: 'Pilih arah perusahaan, lalu beli koridor atau trainset kedua tanpa panduan.',
    rewardRp: 6 * B,
    isExam: true,
    goalIds: ['pick_direction', 'second_purchase'],
  },
  {
    id: 'CH2_SECOND_TRAIN',
    chapter: 2,
    title: 'Kereta Kedua Bertugas',
    summary: 'Dua trainset ditugaskan ke relasi.',
    rewardRp: 4.1 * B,
    isExam: false,
    goalIds: ['second_train'],
  },
  {
    id: 'CH2_SCHEDULE',
    chapter: 2,
    title: 'Jadwal untuk Dua Kereta',
    summary: 'Minimal 8 keberangkatan per hari di satu atau dua relasi yang sudah punya kereta.',
    rewardRp: 4.1 * B,
    isExam: false,
    goalIds: ['schedule_two'],
  },
  {
    id: 'CH2_RESEARCH',
    chapter: 2,
    title: 'Riset Pertama',
    summary: 'Selesaikan satu riset di menu R&D.',
    rewardRp: 4.1 * B,
    isExam: false,
    goalIds: ['first_research'],
  },
  {
    id: 'CH2_EXAM',
    chapter: 2,
    title: 'Hari Penuh',
    summary: '3 hari berturut-turut minimal 7 trip per hari dan laba bersih positif.',
    rewardRp: 8.2 * B,
    isExam: true,
    goalIds: ['full_day'],
  },
  {
    id: 'CH3_NEW_REGION',
    chapter: 3,
    title: 'Masuk Wilayah Baru',
    summary: 'Buka koridor sampai ke Daop yang belum kamu masuki.',
    rewardRp: 5.2 * B,
    isExam: false,
    goalIds: ['enter_region'],
  },
  {
    id: 'CH3_FIRST_CONTRACT',
    chapter: 3,
    title: 'Kontrak Pertama',
    summary: 'Terima satu kontrak PSO, MoU, atau kargo.',
    rewardRp: 5.2 * B,
    isExam: false,
    goalIds: ['first_contract'],
  },
  {
    id: 'CH3_REGION_ROUTE',
    chapter: 3,
    title: 'Relasi Lintas Wilayah',
    summary: 'Tuntaskan 4 trip di relasi yang berujung di wilayah baru.',
    rewardRp: 5.2 * B,
    isExam: false,
    goalIds: ['region_trips'],
  },
  {
    id: 'CH3_EXAM',
    chapter: 3,
    title: 'Janji Ditepati',
    summary: 'Tuntaskan satu kontrak sebelum tenggatnya. Kontrak yang gagal boleh diganti.',
    rewardRp: 10.4 * B,
    isExam: true,
    goalIds: ['keep_promise'],
  },
  {
    id: 'CH4_EXEC_RESEARCH',
    chapter: 4,
    title: 'Kelas Baru',
    summary: 'Selesaikan riset kereta eksekutif di menu R&D.',
    rewardRp: 6.4 * B,
    isExam: false,
    goalIds: ['exec_research'],
  },
  {
    id: 'CH4_TWO_CLASSES',
    chapter: 4,
    title: 'Dua Jenis Penumpang',
    summary: 'Jalankan kereta ekonomi di satu relasi dan kereta eksekutif di relasi lain.',
    rewardRp: 6.4 * B,
    isExam: false,
    goalIds: ['two_classes'],
  },
  {
    id: 'CH4_FARE',
    chapter: 4,
    title: 'Tarif yang Pas',
    summary: `Ubah tarif satu relasi minimal ${FARE_MIN_CHANGE_PCT}%, lalu jaga kursinya terisi ${MARKET_MIN_LOAD_PCT}% selama ${FARE_STREAK_TARGET} hari.`,
    rewardRp: 6.4 * B,
    isExam: false,
    goalIds: ['fare_tuned'],
  },
  {
    id: 'CH4_EXAM',
    chapter: 4,
    title: 'Dua Pasar',
    summary: `${MARKET_STREAK_TARGET} hari berturut-turut, satu relasi ekonomi dan satu relasi eksekutif sama-sama punya ${MARKET_MIN_TRAINS} trainset, ${MARKET_MIN_TRIPS} trip, terisi ${MARKET_MIN_LOAD_PCT}%, dan untung.`,
    rewardRp: 12.8 * B,
    isExam: true,
    goalIds: ['two_markets'],
  },
];

export const SCHEDULED_DEPARTURES_TARGET = 8;
export const FULL_DAY_MIN_TRIPS = 7;
export const FULL_DAY_STREAK_TARGET = 3;
export const REGION_TRIPS_TARGET = 4;

// ── Pembacaan keadaan game ───────────────────────────────────────────────

const assignedTrains = (state: GameState): Trainset[] =>
  Object.values(state.trainsets).filter((t) => t.routeId !== null && Boolean(state.routes[t.routeId]));

const passengerRoutes = (state: GameState): Route[] =>
  Object.values(state.routes).filter((r) => r.active && r.serviceType !== 'commuter');

/** Relasi pertama pemain; tujuan kartu mengikuti relasi ini */
function getFirstRoute(state: GameState): Route | null {
  return (
    [...passengerRoutes(state)].sort((a, b) => (a.createdAtSimSec ?? 0) - (b.createdAtSimSec ?? 0))[0] ?? null
  );
}

/** Solar untuk satu kali pulang-pergi kereta yang bertugas, dibulatkan ke atas per 100 liter */
export function getFuelGoalLiters(state: GameState): number {
  const firstRoute = getFirstRoute(state);
  const needs = Object.values(state.trainsets).flatMap((t) => {
    const route = (t.routeId && state.routes[t.routeId]) || firstRoute;
    return route ? [litersPerRoundTrip(t, route)] : [];
  });
  // Belum ada kereta atau relasi: pakai angka wajar supaya tujuan ini tidak lolos sendiri
  return Math.ceil(Math.max(500, ...needs) / 100) * 100;
}

const departureCountCache = new WeakMap<RouteSchedule, number>();

/** Dibaca tiap tick selama tujuannya aktif, jadi hasilnya disimpan per objek jadwal */
function countDepartures(state: GameState, route: Route): number {
  const cached = departureCountCache.get(route.schedule);
  if (cached !== undefined) return cached;
  const count = getRouteDepartureTimeSlots(state, route.id).length;
  departureCountCache.set(route.schedule, count);
  return count;
}

/** Keberangkatan terjadwal per hari di dua relasi tersibuk yang sudah punya kereta */
export function getScheduledDepartures(state: GameState): number {
  const staffed = new Set(assignedTrains(state).map((t) => t.routeId!));
  const counts = [...staffed]
    .map((id) => countDepartures(state, state.routes[id]))
    .sort((a, b) => b - a);
  return (counts[0] ?? 0) + (counts[1] ?? 0);
}

export const isFullDay = (day: DailyFinanceSnapshot): boolean =>
  (day.trips ?? 0) >= FULL_DAY_MIN_TRIPS && day.netProfit > 0;

/** Berapa hari terakhir yang berturut-turut memenuhi syarat ujian Hari Penuh */
export function getFullDayStreak(state: GameState): number {
  const history = state.finance.dailyHistory ?? [];
  let streak = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    if (!isFullDay(history[i])) break;
    if (streak > 0 && history[i].day !== history[i + 1].day - 1) break;
    streak += 1;
  }
  return streak;
}

const completedResearchCount = (state: GameState): number =>
  getResearchState(state).unlockedNodeIds.filter((id) => !RESEARCH_ROOT_NODE_IDS.includes(id)).length;

const hasTrainOn = (state: GameState, routes: readonly Route[]): boolean =>
  Object.values(state.trainsets).some((t) => {
    const assigned = getTrainAssignedRouteIds(t);
    return routes.some((r) => assigned.includes(r.id));
  });

const completedSinceStart = (state: GameState): number =>
  (state.contractsCompleted ?? 0) - (state.campaign?.chapterStart?.contractsCompleted ?? 0);

export interface RunningContract {
  id: string;
  title: string;
  current: number;
  target: number;
  unit: string;
  deadlineDay: number | null;
  /** Alasan trip belum dihitung; hanya diketahui untuk PSO */
  blocker: string | null;
}

/** Semua kontrak yang sedang berjalan, dari yang paling dekat ke target */
export function getRunningContracts(state: GameState): RunningContract[] {
  const list: RunningContract[] = [];
  for (const c of Object.values(state.psoContracts)) {
    if (!c.active) continue;
    list.push({
      id: c.id,
      title: c.title,
      current: c.completedTrips,
      target: c.targetTrips,
      unit: 'trip',
      deadlineDay: c.deadlineDay ?? null,
      blocker: getPsoBlocker(state, c)?.label ?? null,
    });
  }
  for (const c of Object.values(state.govCoop?.contracts ?? {})) {
    if (c.status !== 'active') continue;
    list.push({
      id: c.id,
      title: c.title,
      current: c.completedTrips,
      target: c.targetTrips,
      unit: 'trip',
      deadlineDay: (c.routeActivated ? c.contractEndDay : c.activationDeadlineDay) ?? null,
      blocker: null,
    });
  }
  for (const c of Object.values(state.freightContracts ?? {})) {
    if (c.status !== 'active') continue;
    list.push({
      id: c.id,
      title: c.title,
      current: Math.round(c.deliveredTons),
      target: c.targetTons,
      unit: 'ton',
      deadlineDay: c.deadlineDay ?? null,
      blocker: null,
    });
  }
  return list.sort((a, b) => b.current / b.target - a.current / a.target || a.id.localeCompare(b.id));
}

const hasRunningContract = (state: GameState): boolean =>
  Object.values(state.psoContracts).some((c) => c.active) ||
  Object.values(state.govCoop?.contracts ?? {}).some((c) => c.status === 'active') ||
  Object.values(state.freightContracts ?? {}).some((c) => c.status === 'active');

const stationName = (state: GameState, id: string | undefined): string =>
  (id && state.stations[id]?.name) || 'kota tujuan';

// ── Daftar tujuan ────────────────────────────────────────────────────────

const GOAL_LIST: readonly CampaignGoalDef[] = [
  {
    id: 'pick_station',
    step: 1,
    getTitle: () => 'Pilih stasiun pertamamu',
    isDone: () => true,
  },
  {
    id: 'buy_corridor',
    step: 2,
    getTitle: () => 'Beli akses koridor pertama',
    getHint: () => 'Kereta hanya bisa lewat di koridor yang aksesnya sudah kamu beli.',
    isDone: (s) => Boolean(s.campaign?.starterPackage) || (s.campaign?.corridorsBought ?? 0) > 0,
  },
  {
    id: 'create_route',
    step: 3,
    getTitle: (s) => `Buat relasi ke ${stationName(s, s.campaign?.starterPackage?.destinationId)}`,
    getHint: () => 'Relasi berisi stasiun asal, stasiun tujuan, dan tarif.',
    isDone: (s) => passengerRoutes(s).length > 0,
  },
  {
    id: 'buy_trainset',
    step: 4,
    getTitle: () => 'Rakit trainset untuk relasi ini',
    getHint: () => 'Paket siap pakai sudah cukup untuk kereta pertama.',
    isDone: (s) => Object.values(s.trainsets).some((t) => !isFreightTrainset(t)),
  },
  {
    id: 'assign_train',
    step: 5,
    getTitle: () => 'Tugaskan trainset ke relasi',
    getHint: () => 'Relasi baru menghasilkan uang setelah ada kereta yang bertugas.',
    isDone: (s) => assignedTrains(s).length > 0,
  },
  {
    id: 'depart',
    step: 6,
    getTitle: () => 'Lihat keretamu berangkat',
    getHint: () => 'Percepat waktu supaya jam berangkatnya cepat tiba.',
    isDone: (s) => s.totalTripsCompleted > 0 || Object.values(s.trainsets).some((t) => t.status === 'running'),
  },
  {
    id: 'open_detail',
    step: 7,
    getTitle: () => 'Buka detail kereta',
    getHint: () => 'Lihat posisi, penumpang, solar, dan perkiraan tibanya.',
    isDone: (s) => Boolean(s.campaign?.trainDetailSeen),
  },
  {
    id: 'first_trip',
    step: 8,
    getTitle: (s) => {
      const route = getFirstRoute(s);
      return `Tunggu kereta tiba di ${stationName(s, route?.stationIds[route.stationIds.length - 1])}`;
    },
    getHint: () => 'Setelah tiba, laporannya menunjukkan pendapatan dan biaya.',
    isDone: (s) => s.totalTripsCompleted > 0,
  },
  {
    id: 'buy_fuel',
    step: 9,
    getTitle: (s) => `Isi solar depo minimal ${getFuelGoalLiters(s).toLocaleString('id-ID')} liter`,
    getHint: () => 'Itu cukup untuk satu kali pulang-pergi. Kereta berhenti kalau solarnya habis.',
    getProgress: (s) => ({
      current: Math.floor(s.fuel.currentLiters),
      target: getFuelGoalLiters(s),
      unit: 'liter',
    }),
    isDone: (s) => s.fuel.currentLiters >= getFuelGoalLiters(s),
  },
  {
    id: 'add_trips',
    step: 10,
    getTitle: () => 'Ubah jadwal menjadi 2× pulang-pergi',
    getHint: () => 'Kereta yang sama bisa menghasilkan lebih banyak.',
    isDone: (s) =>
      assignedTrains(s).some((t) => {
        const schedule = s.routes[t.routeId!].schedule;
        return Boolean(schedule?.configured) && schedule.tripsPerDay >= 2;
      }),
  },
  {
    id: 'pick_direction',
    step: 11,
    getTitle: () => 'Pilih arah perusahaan',
    getHint: () => 'Bonusnya berlaku sampai akhir Chapter 3.',
    isDone: (s) => Boolean(s.campaign?.direction),
  },
  {
    id: 'second_purchase',
    step: 11,
    getTitle: () => 'Beli koridor atau trainset kedua',
    getHint: () => 'Kali ini tanpa panduan. Kamu sudah pernah melakukan keduanya.',
    unguided: true,
    isDone: (s) => Object.keys(s.trainsets).length >= 2 || (s.campaign?.corridorsBought ?? 0) >= 2,
  },
  {
    id: 'second_train',
    step: 1,
    getTitle: () => 'Tugaskan dua trainset',
    getHint: () => 'Boleh di relasi yang sama atau di relasi baru.',
    getProgress: (s) => ({ current: assignedTrains(s).length, target: 2, unit: 'trainset bertugas' }),
    isDone: (s) => assignedTrains(s).length >= 2,
  },
  {
    id: 'schedule_two',
    step: 2,
    getTitle: () => `Jadwalkan ${SCHEDULED_DEPARTURES_TARGET} keberangkatan per hari`,
    getHint: () => 'Satu kali pulang-pergi berarti dua keberangkatan.',
    getProgress: (s) => ({
      current: getScheduledDepartures(s),
      target: SCHEDULED_DEPARTURES_TARGET,
      unit: 'keberangkatan',
    }),
    isDone: (s) => getScheduledDepartures(s) >= SCHEDULED_DEPARTURES_TARGET,
  },
  {
    id: 'first_research',
    step: 3,
    getTitle: () => 'Selesaikan satu riset',
    getHint: () => 'Poin Riset datang dari trip tuntas dan rekor.',
    isDone: (s) => completedResearchCount(s) > 0,
  },
  {
    id: 'full_day',
    step: 4,
    getTitle: () => `${FULL_DAY_STREAK_TARGET} hari berturut-turut: ${FULL_DAY_MIN_TRIPS} trip dan untung`,
    getHint: (s) => {
      const today = s.finance.todayTrips ?? 0;
      return `Hari ini ${today} trip. Kalau kurang, coba berangkatkan satu kereta dari tiap ujung.`;
    },
    getProgress: (s) => ({ current: getFullDayStreak(s), target: FULL_DAY_STREAK_TARGET, unit: 'hari' }),
    unguided: true,
    isDone: (s) => getFullDayStreak(s) >= FULL_DAY_STREAK_TARGET,
  },
  {
    id: 'enter_region',
    step: 1,
    getTitle: () => 'Buka koridor ke wilayah baru',
    getHint: (s) => {
      const target = getNearestNewRegion(s);
      if (!target) return null;
      return target.purchases > 1
        ? `Paling murah ke ${getDaopLabel(target.daop)}, ${target.purchases} koridor lagi. Mulai dari ${target.corridorTitle}.`
        : `Paling murah ke ${getDaopLabel(target.daop)}, lewat koridor ${target.corridorTitle}.`;
    },
    isDone: hasEnteredNewRegion,
  },
  {
    id: 'first_contract',
    step: 2,
    getTitle: () => 'Terima satu kontrak',
    getHint: () => 'Uang mukanya langsung cair, tetapi harus kembali ditambah denda bila lewat tenggat.',
    isDone: (s) => Boolean(s.campaign?.chapterStart) && (hasRunningContract(s) || completedSinceStart(s) > 0),
  },
  {
    id: 'region_trips',
    step: 3,
    getTitle: () => `Tuntaskan ${REGION_TRIPS_TARGET} trip ke wilayah baru`,
    getHint: (s) => {
      const routes = getNewRegionRoutes(s);
      if (routes.length === 0) return 'Buat relasi dengan satu ujung di wilayah baru.';
      if (!hasTrainOn(s, routes) && routes.every(requiresInitialGapeka)) {
        return `Simpan dulu jadwal ${routes[0].name}, baru keretanya bisa ditugaskan.`;
      }
      if (!hasTrainOn(s, routes)) return `Relasi ${routes[0].name} belum punya kereta.`;
      return null;
    },
    getProgress: (s) => ({ current: s.campaign?.regionTrips ?? 0, target: REGION_TRIPS_TARGET, unit: 'trip' }),
    isDone: (s) => (s.campaign?.regionTrips ?? 0) >= REGION_TRIPS_TARGET,
  },
  {
    id: 'keep_promise',
    step: 4,
    getTitle: () => 'Tuntaskan satu kontrak sebelum tenggat',
    getHint: (s) => {
      const contract = getRunningContracts(s)[0];
      if (!contract) return 'Belum ada kontrak yang berjalan. Pilih satu di menu Misi, tab Kontrak.';
      const deadline = contract.deadlineDay === null ? '' : ` Batasnya akhir Hari ${contract.deadlineDay}.`;
      return contract.blocker
        ? `${contract.title}: tripnya belum dihitung. ${contract.blocker}.`
        : `${contract.title}.${deadline}`;
    },
    getProgress: (s) => {
      const contract = getRunningContracts(s)[0];
      return contract ? { current: contract.current, target: contract.target, unit: contract.unit } : null;
    },
    unguided: true,
    isDone: (s) => Boolean(s.campaign?.chapterStart) && completedSinceStart(s) > 0,
  },
  {
    id: 'exec_research',
    step: 1,
    getTitle: () => 'Riset kereta eksekutif',
    getHint: () => 'Kursinya lebih sedikit, tetapi tarifnya bisa tiga kali ekonomi.',
    isDone: (s) => isCarriageUnlockedByResearch(s, 'K1_GEN1'),
  },
  {
    id: 'two_classes',
    step: 2,
    getTitle: () => 'Jalankan relasi ekonomi dan relasi eksekutif',
    getHint: (s) => {
      switch (getTwoClassStep(s)) {
        case 'buy':
          return 'Rakit trainset dengan kereta eksekutif. Paketnya sudah disiapkan di Armada.';
        case 'assign':
          return 'Tugaskan trainset eksekutif ke relasi. Sisakan satu relasi lain untuk ekonomi.';
        case 'need_economy_route':
          return 'Kereta ekonominya harus berjalan di relasi yang berbeda.';
        default:
          return 'Tunggu kereta ekonomi dan eksekutif menuntaskan satu trip.';
      }
    },
    isDone: hasBothClassesRunning,
  },
  {
    id: 'fare_tuned',
    step: 3,
    getTitle: () => `Ubah satu tarif, jaga terisi ${MARKET_MIN_LOAD_PCT}%`,
    getHint: (s) => {
      const trial = getFareTrials(s)[0];
      if (!trial) {
        return `Geser tarif minimal ${FARE_MIN_CHANGE_PCT}%. Kereta yang penuh bisa lebih mahal, yang sepi bisa lebih murah.`;
      }
      const change = `Tarif ${CLASS_LABEL[trial.cls]} ${trial.route.name} ${trial.changePct < 0 ? 'turun' : 'naik'} ${Math.abs(trial.changePct).toLocaleString('id-ID')}%`;
      if (Math.abs(trial.changePct) < FARE_MIN_CHANGE_PCT) return `${change}, butuh ${FARE_MIN_CHANGE_PCT}%.`;
      if (trial.loadPct === null) return `${change}. Hasilnya dihitung mulai besok.`;
      return isFareTrialOnTrack(trial)
        ? `${change}. Kemarin terisi ${trial.loadPct}%.`
        : `${change}, tetapi kemarin hanya terisi ${trial.loadPct}%. Turunkan lagi, kurangi jadwalnya, atau pilih relasi yang lebih ramai.`;
    },
    getProgress: (s) => ({ current: getFareTrials(s)[0]?.streak ?? 0, target: FARE_STREAK_TARGET, unit: 'hari' }),
    isDone: (s) => (getFareTrials(s)[0]?.streak ?? 0) >= FARE_STREAK_TARGET,
  },
  {
    id: 'two_markets',
    step: 4,
    getTitle: () => `${MARKET_STREAK_TARGET} hari: ekonomi dan eksekutif sama-sama ramai`,
    getHint: (s) => {
      const { economy, executive } = getMarketPair(s);
      if (!economy || !executive || economy.route.id === executive.route.id) {
        return 'Butuh satu relasi ekonomi dan satu relasi eksekutif yang berbeda.';
      }
      return (
        describeMarketBlocker(executive) ??
        describeMarketBlocker(economy) ??
        'Kemarin kedua relasi memenuhi syarat. Pertahankan.'
      );
    },
    getProgress: (s) => ({ current: getMarketPair(s).streak, target: MARKET_STREAK_TARGET, unit: 'hari' }),
    unguided: true,
    isDone: (s) => getMarketPair(s).streak >= MARKET_STREAK_TARGET,
  },
];

const GOAL_BY_ID: ReadonlyMap<CampaignGoalId, CampaignGoalDef> = new Map(GOAL_LIST.map((g) => [g.id, g]));
const MISSION_BY_GOAL: ReadonlyMap<CampaignGoalId, CampaignMissionDef> = new Map(
  CAMPAIGN_MISSIONS.flatMap((m) => m.goalIds.map((id) => [id, m] as const))
);

export function getCampaignGoal(id: CampaignGoalId): CampaignGoalDef {
  return GOAL_BY_ID.get(id)!;
}

/** Petunjuk di kartu tujuan. Kereta yang berhenti karena solar habis selalu didahulukan. */
export function getGoalHint(state: GameState): string | null {
  const goalId = state.campaign?.goalId;
  if (!goalId) return null;
  if (goalId !== 'buy_fuel' && Object.values(state.trainsets).some((t) => t.status === 'waiting_fuel')) {
    return 'Solar habis, keretamu berhenti. Isi lagi di menu Depo.';
  }
  return getCampaignGoal(goalId).getHint?.(state) ?? null;
}

/**
 * Langkah yang sedang dibutuhkan tujuan ini, untuk memilih tombol yang disorot. Kosong berarti
 * tinggal menunggu kereta.
 */
export function getGuideStep(state: GameState): CampaignGoalId | null {
  const goalId = state.campaign?.goalId ?? null;
  if (goalId === 'two_classes') {
    const step = getTwoClassStep(state);
    if (step === 'buy') return 'buy_trainset';
    return step === 'wait' ? null : 'second_train';
  }
  if (goalId === 'fare_tuned') {
    return isFareTrialOnTrack(getFareTrials(state)[0]) ? null : goalId;
  }
  if (goalId !== 'region_trips') return goalId;
  const routes = getNewRegionRoutes(state);
  if (routes.length === 0) return 'create_route';
  if (hasTrainOn(state, routes)) return null;
  // Relasi baru harus disimpan jadwalnya dulu sebelum bisa diberi kereta
  return routes.every(requiresInitialGapeka) ? 'add_trips' : 'second_train';
}

export function getMissionOfGoal(id: CampaignGoalId): CampaignMissionDef {
  return MISSION_BY_GOAL.get(id)!;
}

export function getCampaignChapter(chapter: number): CampaignChapterDef | null {
  return CAMPAIGN_CHAPTERS.find((c) => c.chapter === chapter) ?? null;
}

/** Hadiah kas yang benar-benar dibayar; berkurang bila misi lama chapter itu sudah pernah diklaim */
export function getMissionRewardRp(campaign: CampaignState, mission: CampaignMissionDef): number {
  const scale = campaign.rewardScale[mission.chapter] ?? 1;
  return Math.round((mission.rewardRp * scale) / 1_000_000) * 1_000_000;
}

export type CampaignMissionStatus = 'done' | 'active' | 'upcoming';

export function getMissionStatus(campaign: CampaignState, mission: CampaignMissionDef): CampaignMissionStatus {
  if (campaign.paidMissionIds.includes(mission.id)) return 'done';
  return campaign.goalId && mission.goalIds.includes(campaign.goalId) ? 'active' : 'upcoming';
}

// ── Kemajuan ─────────────────────────────────────────────────────────────

export type CampaignEvent =
  | { type: 'goal_done'; goalId: CampaignGoalId; simMinutes: number; realSeconds: number }
  | { type: 'mission_done'; mission: CampaignMissionDef; rewardRp: number }
  | { type: 'chapter_done'; chapter: CampaignChapterDef };

export interface CampaignAdvance {
  state: GameState;
  events: CampaignEvent[];
}

function buildFirstTripReport(state: GameState): FirstTripReport | null {
  const route = passengerRoutes(state).find((r) => r.totalRevenue > 0);
  if (!route) return null;
  return {
    routeId: route.id,
    routeName: route.name,
    trips: Math.max(1, route.todayTrips ?? 1),
    revenueRp: Math.round(route.totalRevenue),
    fuelRp: Math.round(route.totalFuelCost ?? 0),
    trackAccessRp: Math.round(route.totalTrackAccessCost ?? 0),
    otherCostRp: Math.round((route.totalMaintenanceCost ?? 0) + (route.totalCompensationCost ?? 0)),
    seen: false,
  };
}

/** Mencatat patokan chapter baru, lalu mengisi papan kontrak bila lapisnya baru terbuka */
function startChapter(state: GameState, chapter: number): GameState {
  const campaign = state.campaign!;
  const started: GameState = {
    ...state,
    // Misi tarif hanya menilai perubahan yang dilakukan di chapter ini
    routes: Object.fromEntries(
      Object.entries(state.routes).map(([id, r]) => [id, { ...r, fareBefore: undefined, fareChangedDay: undefined }])
    ),
    campaign: {
      ...campaign,
      chapter,
      chapterStart: {
        chapter,
        daops: getOpenDaops(state),
        contractsCompleted: state.contractsCompleted ?? 0,
      },
      regionTrips: 0,
    },
  };
  return openContractBoard(started, (s, fromId, toId) => findShortestUnlockedPath(s, fromId, toId, 'passenger'));
}

/**
 * Memajukan misi utama sejauh keadaan game mengizinkan. Pemain yang sudah melakukan langkah
 * berikutnya otomatis maju. Mengembalikan state yang sama bila tidak ada yang berubah.
 */
export function advanceCampaign(state: GameState, nowRealMs: number): CampaignAdvance {
  const campaign = state.campaign;
  if (!campaign?.missionsOn) return { state, events: [] };

  const needsReport = !campaign.firstTrip && !campaign.legacy && state.totalTripsCompleted > 0;
  const report = needsReport ? buildFirstTripReport(state) : null;
  const goalNow = campaign.goalId ? getCampaignGoal(campaign.goalId) : null;
  const hasUnpaidPast = campaign.legacy && !campaign.paidMissionIds.length && campaign.goalId !== 'buy_corridor';
  if (!report && !goalNow?.isDone(state) && !hasUnpaidPast) return { state, events: [] };

  let next: GameState = report ? { ...state, campaign: { ...campaign, firstTrip: report } } : state;
  const events: CampaignEvent[] = [];

  let index = campaign.goalId ? GOAL_LIST.findIndex((g) => g.id === campaign.goalId) : GOAL_LIST.length;
  while (index < GOAL_LIST.length && GOAL_LIST[index].isDone(next)) {
    const current = next.campaign!;
    events.push({
      type: 'goal_done',
      goalId: GOAL_LIST[index].id,
      simMinutes: Math.round((next.simTimeSec - current.goalStartedSimSec) / 60),
      realSeconds: Math.max(0, Math.round((nowRealMs - current.goalStartedRealMs) / 1000)),
    });
    index += 1;
    const goal = GOAL_LIST[index] ?? null;
    next = {
      ...next,
      campaign: {
        ...current,
        goalId: goal?.id ?? null,
        goalStartedSimSec: next.simTimeSec,
        goalStartedRealMs: nowRealMs,
      },
    };
  }

  // Bayar misi yang seluruh tujuannya sudah terlewati
  for (const mission of CAMPAIGN_MISSIONS) {
    const current = next.campaign!;
    const lastGoal = mission.goalIds[mission.goalIds.length - 1];
    if (GOAL_LIST.findIndex((g) => g.id === lastGoal) >= index) break;
    if (current.paidMissionIds.includes(mission.id)) continue;
    const rewardRp = getMissionRewardRp(current, mission);
    next = {
      ...next,
      cash: next.cash + rewardRp,
      campaign: { ...current, paidMissionIds: [...current.paidMissionIds, mission.id] },
      newsLog: addNews(
        next.newsLog,
        next.simTimeSec,
        `${mission.isExam ? `Chapter ${mission.chapter} tuntas` : 'Misi tuntas'}: ${mission.title}`,
        rewardRp > 0
          ? `Hadiah Rp ${(rewardRp / B).toLocaleString('id-ID', { maximumFractionDigits: 1 })} M masuk kas.`
          : 'Hadiahnya sudah kamu terima lewat misi lama.',
        'good'
      ),
    };
    events.push({ type: 'mission_done', mission, rewardRp });
    if (mission.isExam) {
      next = startChapter(next, mission.chapter + 1);
      events.push({ type: 'chapter_done', chapter: getCampaignChapter(mission.chapter)! });
    }
  }
  return { state: next, events };
}

export function chooseDirectionAction(state: GameState, direction: CampaignDirectionId): GameState {
  const campaign = state.campaign;
  if (!campaign || !canPickDirection(campaign)) return state;
  if (!getDirectionChoices(campaign).some((d) => d.id === direction)) return state;
  return {
    ...state,
    campaign: {
      ...campaign,
      direction,
      directionUntil: Math.max(FIRST_DIRECTION_LAST_CHAPTER, campaign.chapter),
    },
  };
}

// ── Rekor ────────────────────────────────────────────────────────────────

/** Mencatat semua rekor yang syaratnya sudah tercapai. Tidak ada tombol klaim. */
export function collectRecords(state: GameState): { state: GameState; records: MilestoneDefinition[] } {
  const campaign = state.campaign;
  if (!campaign || !isCampaignFeatureOpen(state, 'records')) return { state, records: [] };
  let next = state;
  if (!campaign.recordsOpened) next = { ...state, campaign: { ...campaign, recordsOpened: true } };
  const records: MilestoneDefinition[] = [];
  for (const def of CAREER_MILESTONES) {
    if (next.claimedMilestones[def.id] || !def.isComplete(next)) continue;
    const researchOnly = !campaign.recordsOpened && def.chapter > CAMPAIGN_LAST_CHAPTER;
    const claimed = claimMilestoneAction(next, def.id, researchOnly);
    if (claimed === next) continue;
    next = claimed;
    records.push(def);
  }
  if (records.length < 2) return { state: next, records };
  // Beberapa rekor sekaligus cukup satu berita
  const gainedRp = next.cash - state.cash;
  return {
    state: {
      ...next,
      newsLog: addNews(
        state.newsLog,
        state.simTimeSec,
        `${records.length} rekor tercatat`,
        `+${records.length * RECORD_RESEARCH_POINTS} Poin Riset${
          gainedRp > 0 ? ` dan Rp ${(gainedRp / B).toLocaleString('id-ID', { maximumFractionDigits: 1 })} M` : ''
        }. Lihat di panel Misi.`,
        'good'
      ),
    },
    records,
  };
}

export const RECORD_RESEARCH_POINTS = 25;

// ── Simpanan lama ────────────────────────────────────────────────────────

/** Bagian hadiah kas sebuah chapter yang belum diterima lewat rekornya */
function getUnclaimedRewardShare(state: GameState, chapter: number): number {
  const total = CAMPAIGN_MISSIONS.filter((m) => m.chapter === chapter).reduce((sum, m) => sum + m.rewardRp, 0);
  const claimed = CAREER_MILESTONES.filter((m) => m.chapter === chapter && state.claimedMilestones[m.id]).reduce(
    (sum, m) => sum + m.rewardMoney,
    0
  );
  return Math.max(0, total - claimed) / total;
}

/**
 * Simpanan yang dibuat sebelum sebuah chapter dipasang: lanjutkan dari chapter itu, dan kurangi
 * hadiahnya dengan kas yang sudah masuk lewat rekor chapter yang sama.
 */
export function upgradeCampaign(state: GameState, nowRealMs: number): GameState {
  const campaign = state.campaign;
  const installed = campaign?.installedThrough ?? 2;
  if (!campaign || installed >= CAMPAIGN_LAST_CHAPTER) return state;
  const rewardScale = { ...campaign.rewardScale };
  for (let chapter = installed + 1; chapter <= CAMPAIGN_LAST_CHAPTER; chapter++) {
    rewardScale[chapter] = getUnclaimedRewardShare(state, chapter);
  }
  const upgraded: GameState = {
    ...state,
    campaign: { ...campaign, rewardScale, installedThrough: CAMPAIGN_LAST_CHAPTER },
  };
  const nextMission = CAMPAIGN_MISSIONS.find((m) => m.chapter === campaign.chapter);
  if (!campaign.missionsOn || campaign.goalId !== null || !nextMission) return upgraded;
  const resumed = startChapter(upgraded, campaign.chapter);
  return {
    ...resumed,
    campaign: {
      ...resumed.campaign!,
      goalId: nextMission.goalIds[0],
      goalStartedSimSec: state.simTimeSec,
      goalStartedRealMs: nowRealMs,
    },
  };
}

/**
 * Menempatkan simpanan lama di misi utama. Yang sudah terbuka tidak dikunci lagi, dan kas yang
 * sudah diklaim dari misi lama dikurangkan dari hadiah misi utama di chapter yang sama.
 */
export function createLegacyCampaign(state: GameState, nowRealMs: number): CampaignState {
  const base = createInitialCampaign(state.company.gameMode, state.simTimeSec, nowRealMs);
  if (!base.missionsOn) return { ...base, legacy: true };

  const unlockedSegments = Object.values(state.segments).filter((s) => s.unlocked).length;
  const rewardScale: Record<number, number> = {};
  for (let chapter = 1; chapter <= CAMPAIGN_LAST_CHAPTER; chapter++) {
    rewardScale[chapter] = getUnclaimedRewardShare(state, chapter);
  }
  const isRunning = state.totalTripsCompleted > 0 && assignedTrains(state).length > 0;
  return {
    ...base,
    legacy: true,
    goalId: isRunning ? 'pick_direction' : 'buy_corridor',
    // Konsesi awal simpanan lama dihitung sebagai koridor pertama
    corridorsBought: unlockedSegments > getStarterSegmentCount(state) ? 2 : 1,
    rewardScale,
    trainDetailSeen: state.totalTripsCompleted > 0,
    recordsOpened: true,
  };
}

/** Pemain membuka detail kereta yang sedang bertugas (langkah 7) */
export function markTrainDetailSeen(state: GameState, trainId: string): GameState {
  const campaign = state.campaign;
  const train = state.trainsets[trainId];
  if (!campaign?.missionsOn || campaign.trainDetailSeen || !train?.routeId) return state;
  // Sebelum berangkat, detailnya belum berisi perjalanan; sesudah itu kereta boleh sedang berhenti
  const hasDeparted = train.status === 'running' || state.totalTripsCompleted > 0;
  if (!hasDeparted && campaign.goalId !== 'open_detail') return state;
  return { ...state, campaign: { ...campaign, trainDetailSeen: true } };
}

export function setGuideOnAction(state: GameState, guideOn: boolean): GameState {
  const campaign = state.campaign;
  if (!campaign || campaign.guideOn === guideOn) return state;
  return { ...state, campaign: { ...campaign, guideOn } };
}

export function dismissFirstTripReportAction(state: GameState): GameState {
  const campaign = state.campaign;
  if (!campaign?.firstTrip || campaign.firstTrip.seen) return state;
  return { ...state, campaign: { ...campaign, firstTrip: { ...campaign.firstTrip, seen: true } } };
}
