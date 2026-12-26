/**
 * WargaNet Social Media & Complaint Handling domain types.
 * Adapted offline in TypeScript from the persona, 2-round influencer spread,
 * and episode/clarification mechanics of Seheta/netizen (MIT License, © 2026 Moddest Lab).
 */

export type SocialPlatform = 'X' | 'TikTok' | 'Instagram' | 'Facebook' | 'Threads';

export type SocialReachTier = 'niche' | 'ramai' | 'viral';

export type SocialPostKind = 'complaint' | 'praise' | 'campaign';

export type SocialSeverity = 'low' | 'medium' | 'high' | 'critical';

export type SocialIssueCategory =
  | 'major_delay'
  | 'breakdown'
  | 'ac_deficit'
  | 'overcrowding'
  | 'fare_gouging'
  | 'unclean_cabin'
  | 'overdue_maintenance'
  | 'accident_crisis'
  | 'ontime_praise'
  | 'dining_praise'
  | 'luxury_comfort'
  | 'expansion_hype';

export type ComplaintStatus = 'open' | 'resolved' | 'ignored' | 'backfired';

export type ComplaintActionKind =
  | 'clarify'
  | 'compensate'
  | 'prove_fix'
  | 'hire_kol'
  | 'ignore';

/** 0 = strongly against, 1 = somewhat against, 2 = neutral, 3 = somewhat in favor, 4 = strongly in favor */
export type NetizenStanceLevel = 0 | 1 | 2 | 3 | 4;

export type InfluencerTakeKind = 'ignore' | 'endorse' | 'criticize' | 'explain' | 'joke';

export type PersonaId =
  | 'p01_emak'
  | 'p02_mahasiswa'
  | 'p03_ojol'
  | 'p04_jaksel'
  | 'p05_pns'
  | 'p06_kol'
  | 'p07_genz'
  | 'p08_religius'
  | 'p09_lurker'
  | 'p10_buzzer'
  | 'p11_media'
  | 'p12_karyawan'
  | 'p13_edukatif'
  | 'p14_pendukung'
  | 'p15_boomer'
  | 'p16_petani';

export type InfluencerId =
  | 'i_railfan'
  | 'i_base'
  | 'i_kol_ekonomi'
  | 'i_kol_politik'
  | 'i_selebgram'
  | 'i_meme'
  | 'i_ustadz'
  | 'i_artis';

export interface SocialStanceMix {
  /** Fraction of vocal netizens critical/against (0..1) */
  negative: number;
  /** Fraction of vocal netizens neutral/questioning (0..1) */
  neutral: number;
  /** Fraction of vocal netizens supportive/praising (0..1) */
  positive: number;
}

export interface SocialEntityRef {
  routeId?: string;
  trainsetId?: string;
  stationId?: string;
  accidentId?: string;
  label?: string;
}

export interface SocialReply {
  id: string;
  authorId: string;
  handle: string;
  displayName: string;
  badge?: string;
  isInfluencer?: boolean;
  isOfficial?: boolean;
  isPaidAd?: boolean;
  stance: NetizenStanceLevel;
  text: string;
  simTimeSec: number;
  likes: number;
}

export interface SocialPost {
  id: string;
  simTimeSec: number;
  platform: SocialPlatform;
  kind: SocialPostKind;
  category: SocialIssueCategory;
  severity: SocialSeverity;
  personaId: PersonaId | InfluencerId;
  handle: string;
  displayName: string;
  region: string;
  archetypeLabel: string;
  avatarColor: string;
  text: string;
  hashtags: string[];
  entityRef?: SocialEntityRef;
  /** Snapshot context captured at spawn so Episode 2 replies stay specific */
  contextMeta?: {
    trainName?: string;
    routeName?: string;
    stationName?: string;
    delayMin?: number;
    fareRp?: number;
    loadFactorPct?: number;
    casualties?: number;
    diningItem?: string;
  };
  reachTier: SocialReachTier;
  reachScore: number;
  likes: number;
  reposts: number;
  views: number;
  stanceMix: SocialStanceMix;
  status: ComplaintStatus;
  /** Sim timestamp when an unhandled complaint escalates to next reach tier */
  escalatesAtSimSec?: number;
  handledAction?: ComplaintActionKind;
  handledAtSimSec?: number;
  hiredInfluencerId?: InfluencerId;
  organicInfluencerId?: InfluencerId;
  /** Net reputation impact accrued by this thread (for transparency) */
  cumulativeRepDelta?: number;
  replies: SocialReply[];
  unread: boolean;
}

export interface SocialDemandEffect {
  /** Signed multiplier delta, e.g. -0.12 for viral complaint, +0.08 for viral praise/KOL */
  multiplierDelta: number;
  expiresAtSimSec: number;
  reason: string;
  sourcePostId?: string;
}

export interface SocialMediaState {
  posts: SocialPost[];
  lastEvalSimSec: number;
  /** Per (category:entityId) cooldown expiration simTimeSec */
  categoryCooldowns: Record<string, number>;
  /** Per influencerId cooldown expiration simTimeSec */
  influencerCooldowns: Record<string, number>;
  /** Active route-specific demand impact from viral complaints or praise */
  routeDemandEffects: Record<string, SocialDemandEffect>;
  /** Optional network-wide demand effect (e.g. accident crisis or major artist campaign) */
  networkDemandEffect?: SocialDemandEffect;
  /** Rolling 0..100 netizen sentiment index */
  sentimentScore: number;
  resolvedCount: number;
  viralCrisisCount: number;
  backfireCount: number;
}

/**
 * Pure zero-dependency demand multiplier reader safe to call from `economy.ts`
 * without introducing circular imports with `netizenEngine.ts`.
 * Clamped safely to 0.82..1.15 so viral crises hurt meaningfully without breaking saves.
 */
export function getSocialRouteDemandMultiplier(
  social: SocialMediaState | undefined,
  routeId: string,
  simTimeSec: number
): number {
  if (!social) return 1.0;
  let delta = 0;
  const routeFx = social.routeDemandEffects?.[routeId];
  if (routeFx && routeFx.expiresAtSimSec > simTimeSec) {
    delta += routeFx.multiplierDelta;
  }
  const netFx = social.networkDemandEffect;
  if (netFx && netFx.expiresAtSimSec > simTimeSec) {
    delta += netFx.multiplierDelta;
  }
  return Number(Math.max(0.82, Math.min(1.15, 1 + delta)).toFixed(3));
}

export interface SocialTickSignal {
  category: SocialIssueCategory;
  severity: SocialSeverity;
  routeId?: string;
  trainsetId?: string;
  stationId?: string;
  accidentId?: string;
  trainName?: string;
  routeName?: string;
  stationName?: string;
  delayMin?: number;
  fareRp?: number;
  loadFactorPct?: number;
  casualties?: number;
  diningItem?: string;
}
