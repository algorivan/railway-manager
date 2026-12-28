import {
  CAMPAIGN_LAST_CHAPTER,
  createInitialCampaign,
  isCampaignFeatureOpen,
  type CampaignDirectionId,
  type CampaignGoalId,
  type CampaignState,
  type FirstTripReport,
} from './campaign';
import { CAREER_MILESTONES, getStarterSegmentCount, type MilestoneDefinition } from './careerMissions';
import { addNews, claimMilestoneAction, getRouteDepartureTimeSlots, isFreightTrainset } from './engine';
import { RESEARCH_ROOT_NODE_IDS, getResearchState } from './researchTree';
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
];

export const SCHEDULED_DEPARTURES_TARGET = 8;
export const FULL_DAY_MIN_TRIPS = 7;
export const FULL_DAY_STREAK_TARGET = 3;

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
      campaign: {
        ...current,
        chapter: mission.isExam ? mission.chapter + 1 : current.chapter,
        paidMissionIds: [...current.paidMissionIds, mission.id],
      },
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
    if (mission.isExam) events.push({ type: 'chapter_done', chapter: getCampaignChapter(mission.chapter)! });
  }
  return { state: next, events };
}

export function chooseDirectionAction(state: GameState, direction: CampaignDirectionId): GameState {
  const campaign = state.campaign;
  if (!campaign?.missionsOn || campaign.direction) return state;
  return { ...state, campaign: { ...campaign, direction } };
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
    const total = CAMPAIGN_MISSIONS.filter((m) => m.chapter === chapter).reduce((sum, m) => sum + m.rewardRp, 0);
    const claimed = CAREER_MILESTONES.filter((m) => m.chapter === chapter && state.claimedMilestones[m.id]).reduce(
      (sum, m) => sum + m.rewardMoney,
      0
    );
    rewardScale[chapter] = Math.max(0, total - claimed) / total;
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
