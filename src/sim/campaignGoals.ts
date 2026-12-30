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
import { DAOP_COUNT, getDaopLabel, getOpenDaops } from './daop';
import {
  addNews,
  claimMilestoneAction,
  findShortestUnlockedPath,
  getRouteDepartureTimeSlots,
  getTrainAssignedRouteIds,
  isFreightTrainset,
  requiresInitialGapeka,
} from './engine';
import {
  RESCUE_REACH_HOURS,
  STORM_HOUR,
  STORM_KEEP_PCT,
  advanceStorm,
  countRescues,
  getActiveHazards,
  getRescueCoverage,
  getSpareTrains,
  getStormTarget,
  hasFinishedDrill,
  startDrill,
} from './disruption';
import {
  LEAN_BOPO_DROP,
  LEAN_MAX_BOPO,
  LEAN_DAYS,
  getCostBaseline,
  getLeanProgress,
  getRouteCostRange,
  hasNewTraction,
  hasRenewedRoute,
  hasRetiredTrain,
  listOldTrains,
} from './fleetRenewal';
import {
  RUSH_MAX_DELAY_MIN,
  RUSH_STREAK_TARGET,
  RUSH_TRIPS_TARGET,
  getRushHour,
  hasRelievedTrack,
  getSharedRoute,
  getRushTrackToWiden,
  SHARE_TRIPS_TARGET,
} from './trackLoad';
import {
  HOLIDAY_EXTRA_TRIPS,
  HOLIDAY_PASSENGER_PCT,
  advanceHolidayExam,
  countDailyDepartures,
  getDepartureTarget,
  getHolidayForecast,
  getHolidayProgress,
  getHoldingTrack,
  getOverdueTrains,
  getTrafficBaseline,
  repeatHoliday,
} from './holidayExam';
import { HOLIDAY_DAYS, HOLIDAY_DEMAND_PCT, isHoliday } from './holidaySeason';
import {
  UNION_DAYS,
  UNION_MIN_STARS,
  advanceUnion,
  getUnionBlocker,
  getUnionStreak,
  getUnservedDaops,
} from './javaUnion';
import {
  JAVA_TRIPS_TARGET,
  WEST_RESEARCH_ID,
  getBestJavaRoute,
  getLinkPath,
  getWestResearch,
  hasMetroCity,
  hasSecondBase,
  isEastEndLinked,
  isJavaLinked,
  isWestEndLinked,
  type LinkGoal,
} from './javaLink';
import { getNearestNewRegion, getNewRegionRoutes, hasEnteredNewRegion } from './newRegion';
import { getPsoBlocker } from './psoStatus';
import { RESEARCH_NODE_MAP, RESEARCH_ROOT_NODE_IDS, getResearchState, isCarriageUnlockedByResearch } from './researchTree';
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

const getWestResearchTitle = () => RESEARCH_NODE_MAP[WEST_RESEARCH_ID].title;
const UNION_STARS_LABEL = UNION_MIN_STARS.toLocaleString('id-ID');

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
  {
    chapter: 5,
    title: 'Kota Besar',
    problem: 'Jaringan panjang mahal, dan bantuan harus datang dari dekat.',
    unlocks: 'Pos siaga: unit penolong pertama di tiap Daop separuh harga',
    stepCount: 4,
  },
  {
    chapter: 6,
    title: 'Hari Buruk',
    problem: 'Satu gangguan bisa menghentikan seluruh relasi.',
    unlocks: 'Riset persinyalan',
    stepCount: 4,
  },
  {
    chapter: 7,
    title: 'Rel yang Penuh',
    problem: 'Kereta tambahan percuma kalau jalurnya sudah macet.',
    unlocks: 'Riset lokomotif berat dan kereta listrik',
    stepCount: 4,
  },
  {
    chapter: 8,
    title: 'Tenaga Baru',
    problem: 'Armada lama tetap jalan, tetapi biayanya terus naik.',
    unlocks: 'Musim Lebaran',
    stepCount: 4,
  },
  {
    chapter: 9,
    title: 'Musim Lebaran',
    problem: 'Seminggu ini semua orang mau pulang di hari yang sama.',
    unlocks: 'Tender nasional',
    stepCount: 4,
  },
  {
    chapter: 10,
    title: 'Menyatukan Jawa',
    problem: 'Dari Merak sampai Ketapang masih ada wilayah yang belum kamu layani.',
    unlocks: 'Permainan bebas',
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
  {
    id: 'CH5_METRO',
    chapter: 5,
    title: 'Kota Besar Pertama',
    summary: 'Buka jaringan sampai Jakarta atau Surabaya.',
    rewardRp: 3.8 * B,
    isExam: false,
    goalIds: ['metro_city'],
  },
  {
    id: 'CH5_LINK',
    chapter: 5,
    title: 'Dari Barat ke Timur',
    summary: 'Hubungkan Jakarta dan Surabaya dalam satu jaringan.',
    rewardRp: 3.8 * B,
    isExam: false,
    goalIds: ['coast_link'],
  },
  {
    id: 'CH5_BASE',
    chapter: 5,
    title: 'Pangkalan di Tengah',
    summary: 'Tempatkan unit penolong kedua atau buka Balai Yasa di luar Daop asalmu.',
    rewardRp: 3.8 * B,
    isExam: false,
    goalIds: ['second_base'],
  },
  {
    id: 'CH5_EXAM',
    chapter: 5,
    title: 'Lintas Jawa',
    summary: `Tuntaskan ${JAVA_TRIPS_TARGET} trip langsung Jakarta–Surabaya di relasi yang untung.`,
    rewardRp: 7.6 * B,
    isExam: true,
    goalIds: ['java_direct'],
  },
  {
    id: 'CH6_REACH',
    chapter: 6,
    title: 'Siaga di Setiap Wilayah',
    summary: `Setiap Daop yang kamu layani terjangkau unit penolong dalam ${RESCUE_REACH_HOURS} jam.`,
    rewardRp: 4.5 * B,
    isExam: false,
    goalIds: ['rescue_reach'],
  },
  {
    id: 'CH6_SPARE',
    chapter: 6,
    title: 'Kereta Cadangan',
    summary: 'Siapkan satu trainset penumpang yang tidak ditugaskan.',
    rewardRp: 4.5 * B,
    isExam: false,
    goalIds: ['spare_train'],
  },
  {
    id: 'CH6_DRILL',
    chapter: 6,
    title: 'Latihan',
    summary: 'Tangani satu gangguan dengan unit penolong sampai jalurnya bersih.',
    rewardRp: 4.5 * B,
    isExam: false,
    goalIds: ['drill'],
  },
  {
    id: 'CH6_EXAM',
    chapter: 6,
    title: 'Badai',
    summary: `Longsor menutup relasi tersibukmu. Sehari sesudahnya, tripnya harus minimal ${STORM_KEEP_PCT}% dari biasanya.`,
    rewardRp: 8.9 * B,
    isExam: true,
    goalIds: ['storm'],
  },
  {
    id: 'CH7_FIND',
    chapter: 7,
    title: 'Cari Sumbatan',
    summary: 'Buka daftar jalur tersibuk dan tandai satu petak.',
    rewardRp: 5.1 * B,
    isExam: false,
    goalIds: ['find_bottleneck'],
  },
  {
    id: 'CH7_RELIEVE',
    chapter: 7,
    title: 'Lebarkan Jalur',
    summary: 'Jadikan satu petak di koridor yang ditandai jalur ganda, atau atur ulang jadwal kereta yang lewat sana.',
    rewardRp: 5.1 * B,
    isExam: false,
    goalIds: ['relieve_track'],
  },
  {
    id: 'CH7_SHARE',
    chapter: 7,
    title: 'Berbagi Rel',
    summary: `Buka relasi baru lewat jalur yang ditandai, sampai ${SHARE_TRIPS_TARGET} trip tuntas.`,
    rewardRp: 5.1 * B,
    isExam: false,
    goalIds: ['share_track'],
  },
  {
    id: 'CH7_EXAM',
    chapter: 7,
    title: 'Jam Sibuk',
    summary: `${RUSH_STREAK_TARGET} hari berturut-turut, ${RUSH_TRIPS_TARGET} kereta melewati satu petak dengan rata-rata terlambat maksimal ${RUSH_MAX_DELAY_MIN} menit.`,
    rewardRp: 10.2 * B,
    isExam: true,
    goalIds: ['rush_hour'],
  },
  {
    id: 'CH8_TRACTION',
    chapter: 8,
    title: 'Traksi Baru',
    summary: 'Selesaikan satu riset lokomotif baru atau kereta listrik.',
    rewardRp: 5.8 * B,
    isExam: false,
    goalIds: ['new_traction'],
  },
  {
    id: 'CH8_RENEW',
    chapter: 8,
    title: 'Ganti Armada',
    summary: 'Layani satu relasi dengan lokomotif atau kereta listrik dari riset itu.',
    rewardRp: 5.8 * B,
    isExam: false,
    goalIds: ['renew_fleet'],
  },
  {
    id: 'CH8_RETIRE',
    chapter: 8,
    title: 'Pensiunkan yang Boros',
    summary: 'Pindahkan, ganti lokomotifnya, atau bongkar satu rangkaian lama.',
    rewardRp: 5.8 * B,
    isExam: false,
    goalIds: ['retire_train'],
  },
  {
    id: 'CH8_EXAM',
    chapter: 8,
    title: 'Lebih Hemat',
    summary: `Rata-rata BOPO ${LEAN_DAYS} hari turun ${LEAN_BOPO_DROP} poin dari sebelum chapter ini dan paling tinggi ${LEAN_MAX_BOPO}%, tanpa mengurangi trip.`,
    rewardRp: 11.6 * B,
    isExam: true,
    goalIds: ['lean_days'],
  },
  {
    id: 'CH9_FORECAST',
    chapter: 9,
    title: 'Hitung Kebutuhan',
    summary: 'Buka ramalan Lebaran dan lihat relasi yang bakal kekurangan kursi.',
    rewardRp: 6.5 * B,
    isExam: false,
    goalIds: ['holiday_forecast'],
  },
  {
    id: 'CH9_READY',
    chapter: 9,
    title: 'Semua Siap Jalan',
    summary: 'Pastikan tidak ada rangkaian yang jatuh tempo perawatan.',
    rewardRp: 6.5 * B,
    isExam: false,
    goalIds: ['fleet_ready'],
  },
  {
    id: 'CH9_EXTRA',
    chapter: 9,
    title: 'Kereta Tambahan',
    summary: 'Tambah keberangkatan untuk musim ramai.',
    rewardRp: 6.5 * B,
    isExam: false,
    goalIds: ['extra_trains'],
  },
  {
    id: 'CH9_EXAM',
    chapter: 9,
    title: 'Arus Mudik',
    summary: `${HOLIDAY_DAYS} hari Lebaran: angkut ${HOLIDAY_PASSENGER_PCT}% penumpang hari biasa dengan ${HOLIDAY_EXTRA_TRIPS} trip tambahan per hari, tanpa menjatuhkan reputasi.`,
    rewardRp: 13.0 * B,
    isExam: true,
    goalIds: ['holiday_rush'],
  },
  {
    id: 'CH10_WEST',
    chapter: 10,
    title: 'Ujung Barat',
    summary: 'Hubungkan jaringanmu sampai Merak.',
    rewardRp: 7.8 * B,
    isExam: false,
    goalIds: ['west_end'],
  },
  {
    id: 'CH10_EAST',
    chapter: 10,
    title: 'Ujung Timur',
    summary: 'Hubungkan jaringanmu sampai Ketapang.',
    rewardRp: 7.8 * B,
    isExam: false,
    goalIds: ['east_end'],
  },
  {
    id: 'CH10_DAOPS',
    chapter: 10,
    title: 'Sembilan Daop',
    summary: 'Jalankan minimal satu relasi di setiap Daop.',
    rewardRp: 7.8 * B,
    isExam: false,
    goalIds: ['all_daops'],
  },
  {
    id: 'CH10_EXAM',
    chapter: 10,
    title: 'Satu Jawa',
    summary: `${UNION_DAYS} hari berturut-turut untung, dengan relasi di sembilan Daop dan reputasi minimal ${UNION_STARS_LABEL} bintang.`,
    rewardRp: 15.7 * B,
    isExam: true,
    goalIds: ['one_java'],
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

function describeLinkPath(state: GameState, goal: LinkGoal): string | null {
  const path = getLinkPath(state, goal);
  if (!path) return null;
  const count = path.corridors.length > 1 ? `${path.corridors.length} koridor lagi, mulai dari` : 'Tinggal koridor';
  return `Jalur termurah: ${count} ${path.corridors[0].title}.`;
}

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
  {
    id: 'metro_city',
    step: 1,
    getTitle: () => 'Buka jalur ke Jakarta atau Surabaya',
    getHint: (s) => describeLinkPath(s, 'metro_city'),
    isDone: hasMetroCity,
  },
  {
    id: 'coast_link',
    step: 2,
    getTitle: () => 'Hubungkan Jakarta dan Surabaya',
    getHint: (s) => describeLinkPath(s, 'coast_link'),
    isDone: isJavaLinked,
  },
  {
    id: 'second_base',
    step: 3,
    getTitle: () => 'Siapkan pangkalan kedua',
    getHint: () => 'Beli unit penolong di Daop lain, atau buka Balai Yasa di sana.',
    isDone: hasSecondBase,
  },
  {
    id: 'java_direct',
    step: 4,
    getTitle: () => `Tuntaskan ${JAVA_TRIPS_TARGET} trip langsung Jakarta–Surabaya`,
    getHint: (s) => {
      const best = getBestJavaRoute(s);
      if (!best) return 'Buat relasi dengan ujung di Jakarta dan Surabaya.';
      if (!hasTrainOn(s, [best.route])) return `Relasi ${best.route.name} belum punya kereta.`;
      return best.trips > 0 && best.netRp <= 0 ? `Relasi ${best.route.name} masih rugi. Periksa tarif dan rangkaiannya.` : null;
    },
    getProgress: (s) => ({ current: getBestJavaRoute(s)?.trips ?? 0, target: JAVA_TRIPS_TARGET, unit: 'trip' }),
    unguided: true,
    isDone: (s) => {
      const best = getBestJavaRoute(s);
      return best !== null && best.trips >= JAVA_TRIPS_TARGET && best.netRp > 0;
    },
  },
  {
    id: 'rescue_reach',
    step: 1,
    getTitle: () => 'Siagakan unit penolong di setiap wilayah',
    getHint: (s) => {
      const { missing } = getRescueCoverage(s);
      if (!missing) return null;
      return `${getDaopLabel(missing.daop)} belum terjangkau dalam ${RESCUE_REACH_HOURS} jam. Tempatkan satu unit di ${stationName(s, missing.depotId)}.`;
    },
    getProgress: (s) => {
      const { covered, total } = getRescueCoverage(s);
      return { current: covered, target: total, unit: 'Daop' };
    },
    isDone: (s) => {
      const { covered, total } = getRescueCoverage(s);
      return total > 0 && covered >= total;
    },
  },
  {
    id: 'spare_train',
    step: 2,
    getTitle: () => 'Siapkan satu trainset cadangan',
    getHint: () => 'Biarkan satu trainset penumpang tanpa tugas supaya bisa menggantikan yang mogok.',
    isDone: (s) => getSpareTrains(s).length > 0,
  },
  {
    id: 'drill',
    step: 3,
    getTitle: () => 'Bersihkan satu gangguan',
    getHint: (s) => {
      const hazard = getActiveHazards(s)[0];
      if (!hazard) return 'Kirim unit penolong ke kereta yang mogok.';
      return hazard.assignedRescueIds.length > 0
        ? `Unit penolong menangani ${hazard.title}. Tunggu sampai jalurnya bersih.`
        : `${hazard.title}. Kirim unit penolong dari menu Depo.`;
    },
    isDone: hasFinishedDrill,
  },
  {
    id: 'storm',
    step: 4,
    getTitle: () => 'Hadapi badai',
    getHint: (s) => {
      const storm = s.campaign?.storm;
      const route = storm && s.routes[storm.routeId];
      if (!storm || !route) return null;
      if (storm.hazardId === null) {
        return `Diperkirakan datang Hari ${storm.hitDay} pukul ${STORM_HOUR}.00 di ${route.name}.`;
      }
      const hazard = s.trackHazards?.[storm.hazardId];
      const target = `Hari ${storm.hitDay + 1} harus ada ${getStormTarget(storm)} trip di ${route.name}.`;
      if (hazard && !hazard.resolved && hazard.assignedRescueIds.length === 0) return `Longsor menutup jalur. Kirim unit penolong. ${target}`;
      return target;
    },
    getProgress: (s) => {
      const storm = s.campaign?.storm;
      if (!storm?.hazardId || s.lastDailySettlementDay !== storm.hitDay + 1) return null;
      return { current: s.routes[storm.routeId]?.todayTrips ?? 0, target: getStormTarget(storm), unit: 'trip' };
    },
    unguided: true,
    isDone: (s) => Boolean(s.campaign?.storm?.isPassed),
  },
  {
    id: 'find_bottleneck',
    step: 1,
    getTitle: () => 'Tandai petak yang menghambat',
    getHint: () => 'Lihat jalur tersibukmu, lalu pilih satu yang mau dibenahi.',
    isDone: (s) => Boolean(s.campaign?.markedTrack),
  },
  {
    id: 'relieve_track',
    step: 2,
    getTitle: () => 'Longgarkan jalur yang ditandai',
    getHint: (s) => {
      const marked = s.campaign?.markedTrack;
      if (!marked) return null;
      const hasSingle = marked.segmentIds.some((id) => s.segments[id] && !s.segments[id].isDoubleTrack);
      return hasSingle
        ? `Satu petak ganda di ${marked.title} sudah cukup. Bisa juga atur ulang jadwal relasi yang lewat sana.`
        : `${marked.title} sudah jalur ganda. Atur ulang jadwal salah satu relasinya supaya keretanya lebih tersebar.`;
    },
    isDone: hasRelievedTrack,
  },
  {
    id: 'share_track',
    step: 3,
    getTitle: () => 'Buka relasi baru lewat jalur yang ditandai',
    getHint: (s) => {
      const best = getSharedRoute(s);
      if (!best) return `Lewat ${s.campaign?.markedTrack?.title ?? 'jalur tersibukmu'}. Pilih kota tujuan, kelas, atau perhentian yang belum kamu layani.`;
      if (hasTrainOn(s, [best.route])) return null;
      return requiresInitialGapeka(best.route)
        ? `Simpan jadwal relasi ${best.route.name} dulu.`
        : `Relasi ${best.route.name} belum punya kereta.${getSpareTrains(s).length > 0 ? ' Pakai trainset cadanganmu.' : ''}`;
    },
    getProgress: (s) => ({ current: getSharedRoute(s)?.trips ?? 0, target: SHARE_TRIPS_TARGET, unit: 'trip' }),
    isDone: (s) => (getSharedRoute(s)?.trips ?? 0) >= SHARE_TRIPS_TARGET,
  },
  {
    id: 'rush_hour',
    step: 4,
    getTitle: () => `${RUSH_STREAK_TARGET} hari: ${RUSH_TRIPS_TARGET} kereta di satu petak, terlambat maksimal ${RUSH_MAX_DELAY_MIN} menit`,
    getHint: (s) => {
      const rush = getRushHour(s);
      const segment = rush.segmentId && s.segments[rush.segmentId];
      if (!segment) return 'Kemarin belum ada kereta yang menuntaskan trip.';
      const facts = `Kemarin ${segment.name} dilewati ${rush.trips} kereta, rata-rata terlambat ${Math.round(rush.avgDelayMin)} menit.`;
      if (rush.trips < RUSH_TRIPS_TARGET) return `${facts} Tambah satu trainset beserta jadwalnya, lalu lihat hasil besok.`;
      if (rush.avgDelayMin <= RUSH_MAX_DELAY_MIN) return `${facts} Keretanya sudah cukup.`;
      const widen = getRushTrackToWiden(s);
      return widen
        ? `${facts} Keretanya sudah cukup. Jadikan ${widen.name} jalur ganda.`
        : `${facts} Keretanya sudah cukup. Sebar jadwalnya.`;
    },
    getProgress: (s) => ({ current: getRushHour(s).streak, target: RUSH_STREAK_TARGET, unit: 'hari' }),
    unguided: true,
    isDone: (s) => getRushHour(s).streak >= RUSH_STREAK_TARGET,
  },
  {
    id: 'new_traction',
    step: 1,
    getTitle: () => 'Riset tenaga penggerak baru',
    getHint: () => 'CC 203 paling cepat dicapai. Lokomotif berat dan kereta listrik kini juga bisa diriset.',
    isDone: hasNewTraction,
  },
  {
    id: 'renew_fleet',
    step: 2,
    getTitle: () => 'Tugaskan sarana baru ke satu relasi',
    getHint: () => 'Rakit trainset dengan lokomotif baru, atau ganti lokomotif trainset yang ada.',
    isDone: hasRenewedRoute,
  },
  {
    id: 'retire_train',
    step: 3,
    getTitle: () => 'Pensiunkan satu rangkaian lama',
    getHint: () => 'Pindahkan ke relasi lain, ganti lokomotifnya, atau bongkar menjadi suku cadang.',
    isDone: hasRetiredTrain,
  },
  {
    id: 'lean_days',
    step: 4,
    getTitle: (s) => `Turunkan BOPO ${LEAN_DAYS} hari ke ${getLeanProgress(s)?.targetBopo ?? 0}%`,
    getHint: (s) => {
      const lean = getLeanProgress(s);
      if (!lean?.average) return 'BOPO adalah biaya dibagi pendapatan. Makin kecil makin hemat.';
      const facts = `Rata-rata ${lean.days} hari: BOPO ${lean.average.bopoPct}%.`;
      if (lean.average.trips < lean.minTrips) {
        return `${facts} Tripnya ${lean.average.trips} per hari, minimal ${lean.minTrips}.`;
      }
      const range = getRouteCostRange(s);
      if (!range || lean.average.bopoPct <= lean.targetBopo || range.cheapest === range.priciest) return facts;
      const { cheapest, priciest } = range;
      return `${facts} ${cheapest.route.name} paling hemat (${cheapest.bopoPct}%), ${priciest.route.name} paling boros (${priciest.bopoPct}%). Tambah atau pindahkan kereta ke yang hemat.`;
    },
    getProgress: (s) => {
      const lean = getLeanProgress(s);
      return lean && lean.days < LEAN_DAYS ? { current: lean.days, target: LEAN_DAYS, unit: 'hari' } : null;
    },
    unguided: true,
    isDone: (s) => Boolean(getLeanProgress(s)?.isPassed),
  },
  {
    id: 'holiday_forecast',
    step: 1,
    getTitle: () => 'Lihat ramalan penumpang Lebaran',
    getHint: () => `Permintaan antarkota akan naik ${HOLIDAY_DEMAND_PCT - 100}% selama ${HOLIDAY_DAYS} hari.`,
    isDone: (s) => Boolean(s.campaign?.hasSeenForecast),
  },
  {
    id: 'fleet_ready',
    step: 2,
    getTitle: () => 'Tuntaskan perawatan yang jatuh tempo',
    getHint: (s) => {
      const late = getOverdueTrains(s);
      return late.length > 0
        ? `${late.length} rangkaian lewat jadwal perawatan, termasuk ${late[0].name}. Kirim ke depo.`
        : null;
    },
    isDone: (s) => getOverdueTrains(s).length === 0,
  },
  {
    id: 'extra_trains',
    step: 3,
    getTitle: (s) => `Jadwalkan ${getDepartureTarget(s)} keberangkatan per hari`,
    getHint: (s) => {
      const [first] = getHolidayForecast(s);
      return first?.shortSeats
        ? `${first.route.name} paling kekurangan kursi. Tambah jadwal dan trainset di sana.`
        : 'Tambah jadwal atau trainset di relasi yang ramalannya paling penuh.';
    },
    getProgress: (s) => ({ current: countDailyDepartures(s), target: getDepartureTarget(s), unit: 'keberangkatan' }),
    isDone: (s) => countDailyDepartures(s) >= getDepartureTarget(s),
  },
  {
    id: 'holiday_rush',
    step: 4,
    getTitle: (s) => {
      const progress = getHolidayProgress(s);
      return progress
        ? `Angkut ${progress.targetPassengers.toLocaleString('id-ID')} penumpang selama Lebaran`
        : 'Lewati musim Lebaran';
    },
    getHint: (s) => {
      const season = s.campaign?.season;
      const progress = getHolidayProgress(s);
      if (!season?.exam || !progress) return null;
      const retry = season.exam.attempt > 1 ? 'Musim lalu belum lulus. ' : '';
      const holding = getHoldingTrack(s);
      const advice = holding ? ` Trip tertahan di rel tunggal. Jadikan ${holding.name} jalur ganda.` : '';
      if (!isHoliday(s) && holding && retry) return `${retry}Lebaran mulai Hari ${season.startDay}.${advice}`;
      if (!isHoliday(s)) return `${retry}Lebaran mulai Hari ${season.startDay}. Tambah kursi sebelum hari itu.`;
      const facts = `${progress.passengers.toLocaleString('id-ID')} penumpang sejauh ini.`;
      if (progress.daysDone > 0 && progress.tripsPerDay < progress.minTrips) {
        return `${facts} Baru ${progress.tripsPerDay} trip per hari, minimal ${progress.minTrips}.${advice}`;
      }
      return s.reputation < season.exam.minReputation
        ? `${facts} Reputasi harus kembali ke ${(season.exam.minReputation / 20).toLocaleString('id-ID', { maximumFractionDigits: 1 })} bintang.`
        : facts;
    },
    getProgress: (s) => ({ current: getHolidayProgress(s)?.daysDone ?? 0, target: HOLIDAY_DAYS, unit: 'hari' }),
    unguided: true,
    isDone: (s) => Boolean(s.campaign?.season?.exam?.isPassed),
  },
  {
    id: 'west_end',
    step: 1,
    getTitle: () => 'Hubungkan jaringan sampai Merak',
    getHint: (s) => {
      const research = getWestResearch(s);
      return research.length > 0
        ? `Relnya lewat Tanah Abang, yang terbuka setelah riset ${getWestResearchTitle()}. Berikutnya: ${research[0].title}.`
        : describeLinkPath(s, 'west_end');
    },
    isDone: isWestEndLinked,
  },
  {
    id: 'east_end',
    step: 2,
    getTitle: () => 'Hubungkan jaringan sampai Ketapang',
    getHint: (s) => describeLinkPath(s, 'east_end'),
    isDone: isEastEndLinked,
  },
  {
    id: 'all_daops',
    step: 3,
    getTitle: () => 'Jalankan relasi di sembilan Daop',
    getHint: (s) => {
      const missing = getUnservedDaops(s);
      return missing.length > 0 ? `Belum dilayani: ${missing.map(getDaopLabel).join(', ')}.` : null;
    },
    getProgress: (s) => ({ current: DAOP_COUNT - getUnservedDaops(s).length, target: DAOP_COUNT, unit: 'Daop' }),
    isDone: (s) => getUnservedDaops(s).length === 0,
  },
  {
    id: 'one_java',
    step: 4,
    getTitle: () => `Untung ${UNION_DAYS} hari berturut-turut di seluruh Jawa`,
    getHint: (s) => {
      const blocker = getUnionBlocker(s);
      if (blocker === 'daops') return `Belum dilayani: ${getUnservedDaops(s).map(getDaopLabel).join(', ')}.`;
      if (blocker === 'reputation') return `Reputasi harus minimal ${UNION_STARS_LABEL} bintang. Jawab keluhan dan kurangi keterlambatan.`;
      return 'Hitungan diulang bila sehari rugi, satu Daop berhenti dilayani, atau reputasi turun.';
    },
    getProgress: (s) => ({ current: Math.min(getUnionStreak(s), UNION_DAYS), target: UNION_DAYS, unit: 'hari' }),
    unguided: true,
    isDone: (s) => getUnionBlocker(s) === null && getUnionStreak(s) >= UNION_DAYS,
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

/** Petak yang disebut petunjuk tujuan ini, untuk ditampilkan di peta */
export function getGoalTrackId(state: GameState): string | null {
  switch (state.campaign?.goalId) {
    case 'relieve_track':
      return state.campaign.markedTrack?.segmentId ?? null;
    case 'rush_hour':
      return getRushTrackToWiden(state)?.id ?? null;
    case 'holiday_rush':
      return getHoldingTrack(state)?.id ?? null;
    default:
      return null;
  }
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
  if (goalId === 'spare_train' || goalId === 'renew_fleet') return 'buy_trainset';
  if (goalId !== 'region_trips' && goalId !== 'all_daops' && goalId !== 'share_track') return goalId;
  // Di Chapter 10, relasi yang belum punya kereta didahulukan sebelum membuat yang baru
  const shared = getSharedRoute(state);
  const routes =
    goalId === 'region_trips'
      ? getNewRegionRoutes(state)
      : goalId === 'share_track'
      ? shared
        ? [shared.route]
        : []
      : Object.values(state.routes).filter((r) => r.active && !hasTrainOn(state, [r]));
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
        rescues: countRescues(state),
        day: state.lastDailySettlementDay,
        oldTrains: chapter === 8 ? listOldTrains(state) : undefined,
        cost: chapter === 8 ? getCostBaseline(state) : undefined,
        traffic: chapter === 9 ? getTrafficBaseline(state) : undefined,
      },
      regionTrips: 0,
      javaTrips: undefined,
      storm: undefined,
      markedTrack: undefined,
      hasSeenForecast: undefined,
      // Musim yang sedang berjalan tetap berlaku di chapter berikutnya
      season: chapter === 9 ? undefined : campaign.season,
      unionFromDay: undefined,
    },
  };
  return openContractBoard(started, (s, fromId, toId) => findShortestUnlockedPath(s, fromId, toId, 'passenger'));
}

/** Kejadian yang dibuat game sendiri untuk tujuan yang sedang aktif */
function runGoalEvents(state: GameState): GameState {
  if (!state.campaign?.missionsOn) return state;
  if (state.campaign.goalId === 'drill') return startDrill(state);
  if (state.campaign.goalId === 'storm') return advanceStorm(state);
  if (state.campaign.goalId === 'holiday_rush') return advanceHolidayExam(state);
  const seasonal = state.campaign.chapter > 9 ? repeatHoliday(state) : state;
  return state.campaign.goalId === 'one_java' ? advanceUnion(seasonal) : seasonal;
}

/**
 * Memajukan misi utama sejauh keadaan game mengizinkan. Pemain yang sudah melakukan langkah
 * berikutnya otomatis maju. Mengembalikan state yang sama bila tidak ada yang berubah.
 */
export function advanceCampaign(before: GameState, nowRealMs: number): CampaignAdvance {
  const state = runGoalEvents(before);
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

/** Mencatat bahwa pemain sudah membuka ramalan Lebaran */
export function markForecastSeen(state: GameState): GameState {
  const campaign = state.campaign;
  return campaign?.goalId === 'holiday_forecast' && !campaign.hasSeenForecast
    ? { ...state, campaign: { ...campaign, hasSeenForecast: true } }
    : state;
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
