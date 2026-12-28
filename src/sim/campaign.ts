import type { GameMode, GameState } from './types';

/**
 * Misi utama: keadaan tersimpan dan gerbang fitur per chapter.
 * Daftar tujuan dan pengecekannya ada di campaignGoals.ts. Berkas ini sengaja tidak
 * mengimpor engine supaya bisa dipakai dari mana saja.
 */

export type CampaignDirectionId = 'jarak_jauh' | 'layanan_publik';

export interface CampaignDirectionDef {
  id: CampaignDirectionId;
  title: string;
  bonus: string;
  /** Kapan bonusnya mulai terasa, supaya pemain tidak salah harap */
  note: string;
}

export const DIRECTION_CORRIDOR_DISCOUNT_PCT = 10;
export const DIRECTION_PSO_SUBSIDY_BONUS_PCT = 10;
/** Arah pertama dipilih di Chapter 1 dan berlaku sampai akhir chapter ini */
export const FIRST_DIRECTION_LAST_CHAPTER = 3;

export const CAMPAIGN_DIRECTIONS: readonly CampaignDirectionDef[] = [
  {
    id: 'jarak_jauh',
    title: 'Jarak Jauh',
    bonus: `Harga koridor turun ${DIRECTION_CORRIDOR_DISCOUNT_PCT}%`,
    note: 'Langsung terasa saat membeli koridor berikutnya.',
  },
  {
    id: 'layanan_publik',
    title: 'Layanan Publik',
    bonus: `Subsidi PSO per trip naik ${DIRECTION_PSO_SUBSIDY_BONUS_PCT}%`,
    note: 'Baru terasa setelah kontrak terbuka di Chapter 3.',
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
  | 'full_day';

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

export type CampaignFeature = 'research' | 'records' | 'contracts';

/** Chapter tempat sebuah fitur mulai terbuka */
export const CAMPAIGN_FEATURE_CHAPTER: Readonly<Record<CampaignFeature, number>> = {
  research: 2,
  records: 2,
  contracts: 3,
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
  if (!campaign || campaign.chapter > FIRST_DIRECTION_LAST_CHAPTER) return null;
  return campaign.direction;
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
export const CAMPAIGN_LAST_CHAPTER = 2;

/**
 * Di chapter yang sudah punya misi utama, kasnya pindah ke misi utama dan rekor hanya memberi
 * Poin Riset dan reputasi. Rekor chapter lain tetap membayar kas sampai misi utamanya dibuat.
 */
export function doesRecordPayCash(state: HasCampaign, recordChapter: number): boolean {
  return !state.campaign?.missionsOn || recordChapter > CAMPAIGN_LAST_CHAPTER;
}
