import { DAOP_COUNT, getDaopNumber } from './daop';
import type { StormState } from './disruption';
import type { CostBaseline } from './fleetRenewal';
import type { TrafficBaseline } from './holidayExam';
import type { HolidaySeason } from './holidaySeason';
import type { MarkedTrack } from './trackLoad';
import type { GameMode, GameState, Route } from './types';

/**
 * Misi utama: keadaan tersimpan dan gerbang fitur per chapter.
 * Daftar tujuan dan pengecekannya ada di campaignGoals.ts. Berkas ini sengaja tidak
 * mengimpor engine supaya bisa dipakai dari mana saja.
 */

export type CampaignDirectionId = 'jarak_jauh' | 'layanan_publik' | 'barang';

export interface CampaignDirectionDef {
  id: CampaignDirectionId;
  title: string;
  bonus: string;
  /** Kapan bonusnya mulai terasa, supaya pemain tidak salah harap */
  note: string;
  /** Pengganti catatan selama kontrak belum terbuka */
  earlyNote?: string;
  /** Chapter paling awal arah ini bisa dipilih */
  fromChapter: number;
}

export const DIRECTION_CORRIDOR_DISCOUNT_PCT = 10;
export const DIRECTION_PSO_SUBSIDY_BONUS_PCT = 10;
export const DIRECTION_FREIGHT_RATE_BONUS_PCT = 10;
export const DIRECTION_TERMINAL_DISCOUNT_PCT = 20;
/** Arah pertama dipilih di Chapter 1 dan berlaku sampai akhir chapter ini */
export const FIRST_DIRECTION_LAST_CHAPTER = 3;

export const CAMPAIGN_DIRECTIONS: readonly CampaignDirectionDef[] = [
  {
    id: 'jarak_jauh',
    title: 'Jarak Jauh',
    bonus: `Harga koridor turun ${DIRECTION_CORRIDOR_DISCOUNT_PCT}%`,
    note: 'Kontrak antarwilayah juga lebih sering datang.',
    earlyNote: 'Langsung terasa saat membeli koridor berikutnya.',
    fromChapter: 1,
  },
  {
    id: 'layanan_publik',
    title: 'Layanan Publik',
    bonus: `Subsidi PSO per trip naik ${DIRECTION_PSO_SUBSIDY_BONUS_PCT}%`,
    note: 'Kontrak PSO juga lebih sering datang.',
    earlyNote: 'Baru terasa setelah kontrak terbuka di Chapter 3.',
    fromChapter: 1,
  },
  {
    id: 'barang',
    title: 'Barang',
    bonus: `Tarif barang naik ${DIRECTION_FREIGHT_RATE_BONUS_PCT}%, terminal barang ${DIRECTION_TERMINAL_DISCOUNT_PCT}% lebih murah`,
    note: 'Butuh riset KA Barang di menu R&D. Kontrak kargo juga lebih sering datang.',
    fromChapter: 4,
  },
];

export type CampaignGoalId =
  | 'pick_station'
  | 'buy_corridor'
  | 'create_route'
  | 'buy_trainset'
  | 'assign_train'
  | 'depart'
  | 'open_detail'
  | 'first_trip'
  | 'buy_fuel'
  | 'add_trips'
  | 'pick_direction'
  | 'second_purchase'
  | 'second_train'
  | 'schedule_two'
  | 'first_research'
  | 'full_day'
  | 'enter_region'
  | 'first_contract'
  | 'region_trips'
  | 'keep_promise'
  | 'exec_research'
  | 'two_classes'
  | 'fare_tuned'
  | 'two_markets'
  | 'metro_city'
  | 'second_base'
  | 'coast_link'
  | 'java_direct'
  | 'rescue_reach'
  | 'spare_train'
  | 'drill'
  | 'storm'
  | 'find_bottleneck'
  | 'relieve_track'
  | 'share_track'
  | 'rush_hour'
  | 'new_traction'
  | 'renew_fleet'
  | 'retire_train'
  | 'lean_days'
  | 'holiday_forecast'
  | 'fleet_ready'
  | 'extra_trains'
  | 'holiday_rush'
  | 'west_end'
  | 'east_end'
  | 'all_daops'
  | 'one_java';

export interface StarterPackageRecord {
  destinationId: string;
  stationIds: string[];
  segmentIds: string[];
  distanceKm: number;
  pricePaidRp: number;
}

/** Angka sebenarnya dari perjalanan pertama, ditampilkan sekali sebagai laporan */
export interface FirstTripReport {
  routeId: string;
  routeName: string;
  trips: number;
  revenueRp: number;
  fuelRp: number;
  trackAccessRp: number;
  otherCostRp: number;
  seen: boolean;
}

/** Keadaan saat chapter dimulai, patokan untuk "wilayah baru" dan "kontrak di chapter ini" */
export interface ChapterStart {
  chapter: number;
  /** Nomor Daop yang sudah dimasuki */
  daops: number[];
  contractsCompleted: number;
  /** Evakuasi yang sudah dituntaskan semua unit penolong */
  rescues?: number;
  /** Hari chapter dimulai */
  day?: number;
  /** Rangkaian bertenaga generasi awal dan relasi yang dilayaninya */
  oldTrains?: Record<string, string[]>;
  /** BOPO dan trip rata-rata lima hari sebelum chapter */
  cost?: CostBaseline;
  /** Penumpang, trip, dan keberangkatan hari biasa sebelum Lebaran */
  traffic?: TrafficBaseline;
}

export interface CampaignState {
  /** Mode sandbox tidak memakai misi utama */
  missionsOn: boolean;
  /** Chapter yang sedang dijalani; satu lebih besar dari chapter terakhir berarti semuanya tuntas */
  chapter: number;
  /** Tujuan aktif, kosong bila misi utama yang tersedia sudah tuntas */
  goalId: CampaignGoalId | null;
  goalStartedSimSec: number;
  goalStartedRealMs: number;
  /** Kartu tujuan di layar utama. "Lewati panduan" hanya menyembunyikan kartunya. */
  guideOn: boolean;
  direction: CampaignDirectionId | null;
  /** Chapter terakhir arah ini berlaku; kosong berarti arah pertama */
  directionUntil?: number;
  chapterStart?: ChapterStart;
  /** Trip tuntas di relasi yang menuju wilayah baru, sejak chapterStart */
  regionTrips?: number;
  /** Trip tuntas per relasi Jakarta–Surabaya selama Chapter 5 */
  javaTrips?: Record<string, number>;
  /** Ujian Chapter 6 yang sedang berjalan */
  storm?: StormState;
  /** Petak yang ditandai pemain di Chapter 7 */
  markedTrack?: MarkedTrack;
  /** Pemain sudah membuka ramalan Lebaran */
  hasSeenForecast?: boolean;
  season?: HolidaySeason;
  /** Hari pertama yang ikut dihitung untuk ujian Satu Jawa */
  unionFromDay?: number;
  /** Chapter terakhir yang misi utamanya sudah ada saat keadaan ini dibuat */
  installedThrough?: number;
  starterPackage: StarterPackageRecord | null;
  /** Koridor yang dibeli dengan kas sendiri, termasuk paket perdana */
  corridorsBought: number;
  paidMissionIds: string[];
  /** Bagian hadiah yang masih dibayar per chapter; kurang dari 1 bila misi lama sudah diklaim */
  rewardScale: Record<number, number>;
  trainDetailSeen: boolean;
  /** Rekor yang sudah tercapai saat lapisnya dibuka sudah dicatat */
  recordsOpened: boolean;
  firstTrip: FirstTripReport | null;
  /** Simpanan dari sebelum misi utama ada: fitur yang sudah terbuka tidak dikunci lagi */
  legacy: boolean;
}

export type CampaignFeature = 'research' | 'records' | 'contracts' | 'premium_research' | 'rescue_posts' | 'signal_research' | 'traction_research' | 'national_tender';

/** Chapter tempat sebuah fitur mulai terbuka */
export const CAMPAIGN_FEATURE_CHAPTER: Readonly<Record<CampaignFeature, number>> = {
  research: 2,
  records: 2,
  contracts: 3,
  premium_research: 5,
  rescue_posts: 6,
  signal_research: 7,
  traction_research: 8,
  national_tender: 10,
};

type HasCampaign = Pick<GameState, 'campaign'>;

export function isCampaignFeatureOpen(state: HasCampaign, feature: CampaignFeature): boolean {
  const campaign = state.campaign;
  if (!campaign || !campaign.missionsOn || campaign.legacy) return true;
  return campaign.chapter >= CAMPAIGN_FEATURE_CHAPTER[feature];
}

/** Selama Chapter 1, gangguan dan kejadian acak belum muncul */
export function isCampaignIntro(state: HasCampaign): boolean {
  const campaign = state.campaign;
  return Boolean(campaign && campaign.missionsOn && !campaign.legacy && campaign.chapter === 1);
}

export function getActiveDirection(state: HasCampaign | undefined): CampaignDirectionId | null {
  const campaign = state?.campaign;
  if (!campaign || campaign.chapter > getDirectionUntil(campaign)) return null;
  return campaign.direction;
}

export function getDirectionUntil(campaign: CampaignState): number {
  return campaign.directionUntil ?? FIRST_DIRECTION_LAST_CHAPTER;
}

/** Arah lama sudah habis masanya dan arah baru belum dipilih */
export function canPickDirection(campaign: CampaignState | undefined): boolean {
  if (!campaign?.missionsOn) return false;
  return !campaign.direction || campaign.chapter > getDirectionUntil(campaign);
}

export function getDirectionChoices(campaign: CampaignState): CampaignDirectionDef[] {
  return CAMPAIGN_DIRECTIONS.filter((d) => campaign.chapter >= d.fromChapter);
}

/** Harga koridor setelah potongan arah Jarak Jauh */
export function applyDirectionToCorridorPrice(state: HasCampaign | undefined, priceRp: number): number {
  return getActiveDirection(state) === 'jarak_jauh'
    ? Math.round((priceRp * (100 - DIRECTION_CORRIDOR_DISCOUNT_PCT)) / 100)
    : priceRp;
}

/** Subsidi PSO per trip setelah bonus arah Layanan Publik */
export function applyDirectionToPsoSubsidy(state: HasCampaign | undefined, subsidyRp: number): number {
  return getActiveDirection(state) === 'layanan_publik'
    ? Math.round((subsidyRp * (100 + DIRECTION_PSO_SUBSIDY_BONUS_PCT)) / 100)
    : subsidyRp;
}

export function applyDirectionToFreightRate(state: HasCampaign | undefined, rateRp: number): number {
  return getActiveDirection(state) === 'barang'
    ? Math.round((rateRp * (100 + DIRECTION_FREIGHT_RATE_BONUS_PCT)) / 100)
    : rateRp;
}

export function applyDirectionToTerminalPrice(state: HasCampaign | undefined, priceRp: number): number {
  return getActiveDirection(state) === 'barang'
    ? Math.round((priceRp * (100 - DIRECTION_TERMINAL_DISCOUNT_PCT)) / 100)
    : priceRp;
}

// ── Wilayah baru (Chapter 3) ─────────────────────────────────────────────

/** Jaringan sudah ada di semua Daop saat chapter dimulai, jadi tidak ada lagi wilayah baru */
export function hasEveryDaopAtStart(campaign: CampaignState): boolean {
  return (campaign.chapterStart?.daops.length ?? 0) >= DAOP_COUNT;
}

/** Relasi antara dua Daop, dengan paling sedikit satu ujung di Daop yang baru dimasuki */
export function isNewRegionRoute(
  campaign: CampaignState,
  stations: GameState['stations'],
  route: Pick<Route, 'stationIds'>
): boolean {
  const from = getDaopNumber(stations[route.stationIds[0]]);
  const to = getDaopNumber(stations[route.stationIds[route.stationIds.length - 1]]);
  if (!campaign.chapterStart || from === null || to === null || from === to) return false;
  const known = campaign.chapterStart.daops;
  return hasEveryDaopAtStart(campaign) || !known.includes(from) || !known.includes(to);
}

// ── Lintas Jawa (Chapter 5) ──────────────────────────────────────────────

export const JAKARTA_IDS: readonly string[] = ['GMR', 'PSE'];
export const SURABAYA_IDS: readonly string[] = ['SGU', 'SBI'];

/** Relasi penumpang dengan satu ujung di Jakarta dan ujung lain di Surabaya */
export function isJavaRoute(route: Pick<Route, 'stationIds' | 'serviceType'>): boolean {
  if (route.serviceType === 'commuter' || route.serviceType === 'freight') return false;
  const from = route.stationIds[0];
  const to = route.stationIds[route.stationIds.length - 1];
  return (
    (JAKARTA_IDS.includes(from) && SURABAYA_IDS.includes(to)) ||
    (SURABAYA_IDS.includes(from) && JAKARTA_IDS.includes(to))
  );
}

/** Dipanggil engine setiap trip tuntas */
export function countCampaignTrip(
  campaign: CampaignState | undefined,
  stations: GameState['stations'],
  route: Pick<Route, 'id' | 'stationIds' | 'serviceType'>
): CampaignState | undefined {
  if (!campaign?.missionsOn || campaign.chapterStart?.chapter !== campaign.chapter) return campaign;
  if (campaign.chapter === 5 && isJavaRoute(route)) {
    const trips = campaign.javaTrips ?? {};
    return { ...campaign, javaTrips: { ...trips, [route.id]: (trips[route.id] ?? 0) + 1 } };
  }
  if (campaign.chapter !== 3) return campaign;
  if (!isNewRegionRoute(campaign, stations, route)) return campaign;
  return { ...campaign, regionTrips: (campaign.regionTrips ?? 0) + 1 };
}

export function createInitialCampaign(
  mode: GameMode | undefined,
  simTimeSec: number,
  nowRealMs: number
): CampaignState {
  const missionsOn = mode !== 'sandbox';
  return {
    missionsOn,
    chapter: 1,
    goalId: missionsOn ? 'buy_corridor' : null,
    goalStartedSimSec: simTimeSec,
    goalStartedRealMs: nowRealMs,
    guideOn: missionsOn,
    direction: null,
    starterPackage: null,
    corridorsBought: 0,
    paidMissionIds: [],
    rewardScale: {},
    trainDetailSeen: false,
    recordsOpened: !missionsOn,
    firstTrip: null,
    legacy: false,
    installedThrough: CAMPAIGN_LAST_CHAPTER,
  };
}

// ── Syarat koridor menurut urutan pembelian ──────────────────────────────

export interface CorridorOrderRule {
  /** Urutan koridor yang akan dibeli, mulai dari 2 */
  order: number;
  minRunningTrains: number;
  minTrips?: number;
  minOtpPercent?: number;
}

export function getCorridorOrderRule(corridorsBought: number): CorridorOrderRule {
  const order = Math.max(2, corridorsBought + 1);
  if (order === 2) return { order, minRunningTrains: 1, minTrips: 2 };
  if (order === 3) return { order, minRunningTrains: 2, minTrips: 6 };
  return { order, minRunningTrains: 3, minOtpPercent: 75 };
}

/** Chapter terakhir yang misi utamanya sudah dibuat */
export const CAMPAIGN_LAST_CHAPTER = 10;

/**
 * Di chapter yang sudah punya misi utama, kasnya pindah ke misi utama dan rekor hanya memberi
 * Poin Riset dan reputasi. Rekor chapter lain tetap membayar kas sampai misi utamanya dibuat.
 */
export function doesRecordPayCash(state: HasCampaign, recordChapter: number): boolean {
  return !state.campaign?.missionsOn || recordChapter > CAMPAIGN_LAST_CHAPTER;
}
