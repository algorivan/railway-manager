/**
 * WargaNet Offline Social Media Simulation & Complaint Handling Engine.
 *
 * Pure deterministic simulation adapted from Seheta/netizen (`spike.py`, `rounds.py`,
 * `run_issue.py`, MIT License © 2026 Moddest Lab):
 * - Round 1: Weighted audience stance mix across 16 Indonesian netizen personas
 * - Round 2: Organic & paid (--hire) influencer spread via `followersMatrix`
 * - Escalation: Unhandled complaints escalate Niche -> Ramai -> Viral on SLA timers
 * - Episode 2: Tactical complaint handling (Clarify, Compensate, Prove Fix, Hire KOL, Ignore)
 */

import { computeConsistMetrics, evaluateCorridorFareMarket } from './economy';
import { evaluateTrainMaintenance } from './maintenance';
import {
  ISSUE_CATEGORY_LABELS,
  NETIZEN_INFLUENCERS,
  NETIZEN_INFLUENCERS_BY_ID,
  NETIZEN_PERSONAS,
  NETIZEN_PERSONAS_BY_ID,
  type NetizenInfluencerSpec,
  type NetizenPersonaSpec,
} from './netizenCatalog';
import {
  generateEpisode2ReactionText,
  generateInfluencerTakeText,
  generateOfficialResponseText,
  generateOrganicReplyText,
  generateSocialPostCopy,
  pickFrom,
  stepPrng,
  type TextGenContext,
} from './netizenTextGen';
import type {
  ComplaintActionKind,
  InfluencerId,
  NetizenStanceLevel,
  PersonaId,
  SocialDemandEffect,
  SocialIssueCategory,
  SocialMediaState,
  SocialPlatform,
  SocialPost,
  SocialReachTier,
  SocialReply,
  SocialSeverity,
  SocialStanceMix,
  SocialTickSignal,
} from './netizenTypes';
import { getFinancialPolicy, getFinancialPolicyTrustMultiplier } from './opsSystems';
import type { GameState } from './types';

export const MAX_SOCIAL_POSTS = 24;
export const MAX_REPLIES_PER_POST = 5;
export const SOCIAL_EVAL_INTERVAL_SIM_SEC = 7_200; // 2 sim-hours

const COMPLAINT_CATEGORIES = new Set<SocialIssueCategory>([
  'major_delay',
  'breakdown',
  'ac_deficit',
  'overcrowding',
  'fare_gouging',
  'unclean_cabin',
  'overdue_maintenance',
  'accident_crisis',
]);

export function isComplaintCategory(category: SocialIssueCategory): boolean {
  return COMPLAINT_CATEGORIES.has(category);
}

export function createInitialSocialState(simTimeSec = 0): SocialMediaState {
  return {
    posts: [],
    lastEvalSimSec: simTimeSec,
    categoryCooldowns: {},
    influencerCooldowns: {},
    routeDemandEffects: {},
    sentimentScore: 68,
    resolvedCount: 0,
    viralCrisisCount: 0,
    backfireCount: 0,
  };
}

export function ensureSocialState(state: Pick<GameState, 'social' | 'simTimeSec'>): SocialMediaState {
  if (!state.social) return createInitialSocialState(state.simTimeSec);
  return {
    ...state.social,
    posts: state.social.posts ?? [],
    categoryCooldowns: state.social.categoryCooldowns ?? {},
    influencerCooldowns: state.social.influencerCooldowns ?? {},
    routeDemandEffects: state.social.routeDemandEffects ?? {},
    sentimentScore: Number.isFinite(state.social.sentimentScore) ? state.social.sentimentScore : 68,
    resolvedCount: state.social.resolvedCount ?? 0,
    viralCrisisCount: state.social.viralCrisisCount ?? 0,
    backfireCount: state.social.backfireCount ?? 0,
  };
}

function getPersonaTopicSensitivity(
  p: NetizenPersonaSpec,
  category: SocialIssueCategory
): number {
  switch (category) {
    case 'major_delay':
    case 'ontime_praise':
      return p.sensitivity.delay;
    case 'fare_gouging':
      return p.sensitivity.fare;
    case 'overcrowding':
      return p.sensitivity.crowding;
    case 'ac_deficit':
      return p.sensitivity.ac_power;
    case 'unclean_cabin':
      return p.sensitivity.cleanliness;
    case 'breakdown':
    case 'overdue_maintenance':
    case 'accident_crisis':
      return p.sensitivity.safety;
    case 'dining_praise':
    case 'luxury_comfort':
    case 'expansion_hype':
      return p.sensitivity.dining_luxury;
  }
}

function severityIntensity(severity: SocialSeverity): number {
  switch (severity) {
    case 'critical':
      return 1.0;
    case 'high':
      return 0.78;
    case 'medium':
      return 0.56;
    case 'low':
    default:
      return 0.36;
  }
}

export interface StanceComputationResult {
  stanceMix: SocialStanceMix;
  reachScore: number;
  likes: number;
  reposts: number;
  views: number;
}

/**
 * Two-round audience stance & engagement simulation adapted from `Seheta/netizen`.
 * Round 1: weighted persona exposure (`weight * presence[platform] * postVolume * topicSensitivity`).
 * Round 2: influencer follower overlap (`followers[personaId]`) shifting opinion polarity.
 */
export function computeAudienceStanceMix(params: {
  category: SocialIssueCategory;
  platform: SocialPlatform;
  severity: SocialSeverity;
  reachTier: SocialReachTier;
  serviceHealth: number; // 0..1 blended OTP & reputation
  organicInfluencerId?: InfluencerId;
  hiredInfluencerId?: InfluencerId;
  episodeShift?: number; // -1..+1 shift after Episode 2 handling / backfire
  rngState: number;
}): StanceComputationResult & { nextRng: number } {
  const {
    category,
    platform,
    severity,
    reachTier,
    serviceHealth,
    organicInfluencerId,
    hiredInfluencerId,
    episodeShift = 0,
  } = params;
  let rng = params.rngState;
  const isComplaint = isComplaintCategory(category);
  const intensity = severityIntensity(severity);
  const pickupScale = reachTier === 'viral' ? 1.0 : reachTier === 'ramai' ? 0.35 : 0.0;
  const organicInf = organicInfluencerId
    ? NETIZEN_INFLUENCERS_BY_ID[organicInfluencerId]
    : undefined;
  const hiredInf = hiredInfluencerId ? NETIZEN_INFLUENCERS_BY_ID[hiredInfluencerId] : undefined;

  let negWeight = 0;
  let neuWeight = 0;
  let posWeight = 0;
  let totalVocal = 0;

  for (const p of NETIZEN_PERSONAS) {
    const sens = getPersonaTopicSensitivity(p, category);
    const audienceWeight = p.weight * (p.presence[platform] ?? 0.2);
    const stopProb = Math.min(0.95, 0.25 + 0.45 * sens * (0.5 + 0.5 * intensity));
    const vocal = audienceWeight * p.postVolume * stopProb;
    if (vocal <= 0) continue;

    // Round 1 polarity in [-1, +1]
    let polarity = isComplaint
      ? -(0.38 + 0.46 * intensity + 0.22 * p.skepticism - 0.28 * serviceHealth)
      : 0.32 + 0.42 * serviceHealth + 0.2 * (1 - p.skepticism);

    // Round 2: Organic influencer exposure (matches Seheta/netizen rounds.py mix)
    if (organicInf && pickupScale > 0) {
      const follow = organicInf.followers[p.id] ?? 0;
      const exposure = follow * pickupScale;
      const take = isComplaint ? organicInf.organicComplaintTake : organicInf.organicPraiseTake;
      const takeDelta =
        take === 'criticize'
          ? -0.42
          : take === 'joke'
            ? -0.22
            : take === 'explain'
              ? isComplaint
                ? 0.08
                : 0.18
              : take === 'endorse'
                ? 0.42
                : 0;
      polarity = polarity * (1 - exposure) + (polarity + takeDelta) * exposure;
    }

    // Round 2: Paid KOL hire exposure (--hire mode)
    if (hiredInf) {
      const follow = hiredInf.followers[p.id] ?? 0;
      const shiftDir =
        episodeShift < 0
          ? -0.55 * (0.5 + 0.5 * p.sensitivity.buzzer_skepticism)
          : 0.48 * hiredInf.credibility * (1 - 0.35 * p.skepticism);
      polarity = polarity * (1 - follow) + (polarity + shiftDir) * follow;
    } else if (episodeShift !== 0) {
      polarity += episodeShift * (0.65 - 0.2 * p.skepticism);
    }

    const clamped = Math.max(-1, Math.min(1, polarity));
    let pNeg = 0;
    let pNeu = 0;
    let pPos = 0;
    if (clamped < -0.15) {
      pNeg = Math.min(0.92, 0.42 + Math.abs(clamped) * 0.52);
      pNeu = Math.max(0.05, (1 - pNeg) * 0.72);
      pPos = Math.max(0.02, 1 - pNeg - pNeu);
    } else if (clamped > 0.15) {
      pPos = Math.min(0.92, 0.42 + clamped * 0.52);
      pNeu = Math.max(0.05, (1 - pPos) * 0.72);
      pNeg = Math.max(0.02, 1 - pPos - pNeu);
    } else {
      pNeu = 0.52;
      pNeg = 0.24 - clamped * 0.4;
      pPos = 1 - pNeu - pNeg;
    }

    negWeight += vocal * pNeg;
    neuWeight += vocal * pNeu;
    posWeight += vocal * pPos;
    totalVocal += vocal;
  }

  const denom = Math.max(0.0001, totalVocal);
  const negative = Number((negWeight / denom).toFixed(3));
  const positive = Number((posWeight / denom).toFixed(3));
  const neutral = Number(Math.max(0, 1 - negative - positive).toFixed(3));

  const tierMult = reachTier === 'viral' ? 28 : reachTier === 'ramai' ? 6.5 : 1.0;
  const infBonus =
    (organicInf ? Math.min(3.5, Math.sqrt(organicInf.followersCount / 400_000)) : 1) *
    (hiredInf ? Math.min(4.0, Math.sqrt(hiredInf.followersCount / 350_000)) : 1);

  const r1 = stepPrng(rng);
  rng = r1.nextRng;
  const jitter = 0.84 + r1.value * 0.34;
  const reachScore = Math.min(
    100,
    Math.round((16 + intensity * 26) * (reachTier === 'viral' ? 2.4 : reachTier === 'ramai' ? 1.55 : 0.85))
  );

  const baseViews = Math.round(1_250 * tierMult * (0.7 + intensity * 0.8) * infBonus * jitter);
  const likes = Math.max(12, Math.round(baseViews * (0.045 + 0.035 * Math.max(negative, positive))));
  const reposts = Math.max(
    3,
    Math.round(likes * (isComplaint ? 0.24 + negative * 0.28 : 0.16 + positive * 0.18))
  );

  return {
    stanceMix: { negative, neutral, positive },
    reachScore,
    likes,
    reposts,
    views: baseViews,
    nextRng: rng,
  };
}

export interface RootCauseCheckResult {
  resolved: boolean;
  statusLabel: string;
  fixTarget?: {
    panel: 'train' | 'route' | 'depot' | 'staff';
    entityId?: string;
    buttonLabel: string;
  };
}

/**
 * Evaluates live `GameState` to determine whether the underlying operational root cause
 * of a complaint has actually been fixed by the player.
 */
export function isComplaintRootCauseResolved(
  state: GameState,
  post: SocialPost
): RootCauseCheckResult {
  if (!isComplaintCategory(post.category)) {
    return { resolved: true, statusLabel: 'Ulasan positif' };
  }

  const ref = post.entityRef;
  const train = ref?.trainsetId ? state.trainsets[ref.trainsetId] : undefined;
  const route = ref?.routeId ? state.routes[ref.routeId] : undefined;

  switch (post.category) {
    case 'breakdown': {
      if (train) {
        const ok = train.status !== 'breakdown';
        return {
          resolved: ok,
          statusLabel: ok ? `${train.name} kembali normal` : `${train.name} masih mogok`,
          fixTarget: ok
            ? undefined
            : { panel: 'train', entityId: train.id, buttonLabel: 'Cek KA Mogok' },
        };
      }
      const anyBroken = Object.values(state.trainsets).some((t) => t.status === 'breakdown');
      return {
        resolved: !anyBroken,
        statusLabel: anyBroken ? 'Masih ada KA mogok' : 'Semua armada normal',
        fixTarget: anyBroken ? { panel: 'depot', buttonLabel: 'Buka Depo & NR' } : undefined,
      };
    }

    case 'ac_deficit': {
      if (train) {
        const netKw = computeConsistMetrics(train.locoSpecId, train.carriageSpecIds).netPowerKw;
        const ok = netKw >= 0;
        return {
          resolved: ok,
          statusLabel: ok ? `Daya AC ${train.name} cukup` : `Defisit daya AC (${netKw} kW)`,
          fixTarget: ok
            ? undefined
            : { panel: 'train', entityId: train.id, buttonLabel: 'Pasang Pembangkit' },
        };
      }
      const anyDeficit = Object.values(state.trainsets).some(
        (t) => t.routeId && computeConsistMetrics(t.locoSpecId, t.carriageSpecIds).netPowerKw < 0
      );
      return {
        resolved: !anyDeficit,
        statusLabel: anyDeficit ? 'Masih ada defisit listrik AC' : 'Daya AC armada aman',
        fixTarget: anyDeficit ? { panel: 'depot', buttonLabel: 'Cek Armada' } : undefined,
      };
    }

    case 'overdue_maintenance': {
      if (train) {
        const m = evaluateTrainMaintenance(train, state.simTimeSec);
        const ok = !m.isOverdue;
        return {
          resolved: ok,
          statusLabel: ok ? `Perawatan ${train.name} patuh` : `${train.name} masih overdue`,
          fixTarget: ok
            ? undefined
            : { panel: 'train', entityId: train.id, buttonLabel: 'Jadwalkan Servis' },
        };
      }
      const anyOverdue = Object.values(state.trainsets).some(
        (t) => t.routeId && evaluateTrainMaintenance(t, state.simTimeSec).isOverdue
      );
      return {
        resolved: !anyOverdue,
        statusLabel: anyOverdue ? 'Masih ada KA overdue' : 'Jadwal perawatan aman',
        fixTarget: anyOverdue ? { panel: 'depot', buttonLabel: 'Buka Perawatan' } : undefined,
      };
    }

    case 'overcrowding': {
      if (route) {
        const lf = route.lastLoadFactorPct ?? 0;
        const ok = !route.active || lf <= 100;
        return {
          resolved: ok,
          statusLabel: ok ? `Kepadatan ${route.name} normal` : `Masih sesak (${lf}%)`,
          fixTarget: ok
            ? undefined
            : { panel: 'route', entityId: route.id, buttonLabel: 'Atur Relasi' },
        };
      }
      const anyCrowded = Object.values(state.routes).some(
        (r) => r.active && (r.lastLoadFactorPct ?? 0) > 105
      );
      return {
        resolved: !anyCrowded,
        statusLabel: anyCrowded ? 'Masih ada relasi sesak' : 'Kepadatan kabin normal',
        fixTarget: anyCrowded ? { panel: 'route', buttonLabel: 'Buka Rute' } : undefined,
      };
    }

    case 'fare_gouging': {
      if (route) {
        const market = evaluateCorridorFareMarket(state, {
          stationIds: route.stationIds,
          stopStationIds: route.stopStationIds,
          segmentIds: route.segmentIds,
          distanceKm: route.totalDistanceKm,
          routeId: route.id,
          routeFares: route.fares,
        });
        const ecoFair = market.fares.economy;
        const execFair = market.fares.executive;
        const tooHigh =
          (route.fares.economy > ecoFair * 1.24 && ecoFair > 0) ||
          (route.fares.executive > execFair * 1.24 && execFair > 0);
        const lfOk = (route.lastLoadFactorPct ?? 50) >= 32;
        const ok = !tooHigh || lfOk;
        return {
          resolved: ok,
          statusLabel: ok ? `Tarif ${route.name} wajar` : `Tarif ${route.name} masih tinggi`,
          fixTarget: ok
            ? undefined
            : { panel: 'route', entityId: route.id, buttonLabel: 'Sesuaikan Tarif' },
        };
      }
      return {
        resolved: true,
        statusLabel: 'Tarif dalam batas wajar',
      };
    }

    case 'unclean_cabin': {
      if (train) {
        const clean = train.cleanlinessPct ?? 96;
        const ok = clean >= 72 || train.status === 'maintenance';
        return {
          resolved: ok,
          statusLabel: ok ? `Kabin ${train.name} bersih` : `Kebersihan ${Math.round(clean)}%`,
          fixTarget: ok
            ? undefined
            : { panel: 'train', entityId: train.id, buttonLabel: 'Cek Kebersihan' },
        };
      }
      return { resolved: true, statusLabel: 'Kebersihan kabin terjaga' };
    }

    case 'major_delay': {
      const ok = state.otpPercent >= 80 && (!train || train.status !== 'breakdown');
      return {
        resolved: ok,
        statusLabel: ok
          ? `OTP pulih (${Math.round(state.otpPercent)}%)`
          : `OTP masih rendah (${Math.round(state.otpPercent)}%)`,
        fixTarget: ok
          ? undefined
          : route
            ? { panel: 'route', entityId: route.id, buttonLabel: 'Cek GAPEKA' }
            : { panel: 'route', buttonLabel: 'Cek Jadwal' },
      };
    }

    case 'accident_crisis': {
      const acc = ref?.accidentId
        ? (state.accidentIncidents ?? []).find((a) => a.id === ref.accidentId)
        : (state.accidentIncidents ?? []).find((a) => !a.compensationPaid);
      const ok = !acc || Boolean(acc.compensationPaid);
      return {
        resolved: ok,
        statusLabel: ok ? 'Santunan & evakuasi selesai' : 'Santunan insiden belum dibayar',
        fixTarget: ok ? undefined : { panel: 'depot', buttonLabel: 'Tangani Insiden' },
      };
    }

    default:
      return { resolved: true, statusLabel: 'Layanan normal' };
  }
}

export function estimateComplaintCompensationCost(state: GameState, post: SocialPost): number {
  const baseByTier =
    post.reachTier === 'viral' ? 36_000_000 : post.reachTier === 'ramai' ? 18_000_000 : 8_000_000;
  const sevMult =
    post.severity === 'critical'
      ? 1.9
      : post.severity === 'high'
        ? 1.3
        : post.severity === 'medium'
          ? 1.0
          : 0.75;
  const policy = getFinancialPolicy(state);
  const trustMult = getFinancialPolicyTrustMultiplier(policy);
  // Generous player compensation policy streamlines service recovery cost slightly
  const policyDiscount = trustMult >= 1.04 ? 0.85 : trustMult <= 0.95 ? 1.15 : 1.0;
  const raw = baseByTier * sevMult * policyDiscount;
  return Math.max(5_000_000, Math.round(raw / 500_000) * 500_000);
}

export interface InfluencerHireAssessment {
  influencer: NetizenInfluencerSpec;
  costRp: number;
  cooldownRemainingSec: number;
  canAfford: boolean;
  available: boolean;
  backfireChance: number; // 0..0.95
  riskLevel: 'aman' | 'waspada' | 'rawan';
  riskTag: string;
  estimatedRepGain: number;
  estimatedBackfirePenalty: number;
}

/**
 * Computes transparent pre-hire risk & projected impact for any KOL/Influencer
 * (adapted from Seheta/netizen `rounds.py --hire`).
 */
export function evaluateInfluencerRisk(
  state: GameState,
  influencerId: InfluencerId,
  post?: SocialPost
): InfluencerHireAssessment {
  const inf = NETIZEN_INFLUENCERS_BY_ID[influencerId];
  const social = ensureSocialState(state);
  const readyAt = social.influencerCooldowns[influencerId] ?? 0;
  const cooldownRemainingSec = Math.max(0, Math.round(readyAt - state.simTimeSec));
  const canAfford = state.cash >= inf.hireCostRp;

  let risk = inf.adBackfireSensitivity * 0.35;

  if (post && isComplaintCategory(post.category)) {
    const rootCheck = isComplaintRootCauseResolved(state, post);
    if (!rootCheck.resolved) {
      risk += 0.34;
    } else {
      risk -= 0.14;
    }
    if (inf.riskyCategories.includes(post.category)) {
      risk += 0.36;
    }
    if (inf.bestForCategories.includes(post.category)) {
      risk -= 0.18;
    }
    if (post.reachTier === 'viral' && !rootCheck.resolved) {
      risk += 0.12;
    }
  } else {
    // Proactive brand campaign
    if (state.otpPercent < 75) risk += 0.28;
    if (state.reputation < 45) risk += 0.25;
  }

  if (state.otpPercent < 72) risk += 0.22;
  else if (state.otpPercent >= 88) risk -= 0.1;

  if (state.reputation < 40) risk += 0.18;
  else if (state.reputation >= 75) risk -= 0.08;

  const backfireChance = Number(Math.max(0.04, Math.min(0.92, risk)).toFixed(2));
  const riskLevel: 'aman' | 'waspada' | 'rawan' =
    backfireChance <= 0.24 ? 'aman' : backfireChance <= 0.5 ? 'waspada' : 'rawan';
  const riskTag =
    riskLevel === 'aman'
      ? 'Aman'
      : riskLevel === 'waspada'
        ? 'Waspada #ad'
        : 'Rawan Buzzer';

  const followerFactor = Math.min(1.85, 0.85 + Math.log10(inf.followersCount / 500_000 + 1) * 0.55);
  const estimatedRepGain = Number((1.7 * followerFactor * (0.65 + 0.35 * inf.credibility)).toFixed(1));
  const estimatedBackfirePenalty = Number((-1.6 * followerFactor * (0.7 + 0.3 * inf.adBackfireSensitivity)).toFixed(1));

  return {
    influencer: inf,
    costRp: inf.hireCostRp,
    cooldownRemainingSec,
    canAfford,
    available: cooldownRemainingSec === 0 && canAfford,
    backfireChance,
    riskLevel,
    riskTag,
    estimatedRepGain,
    estimatedBackfirePenalty,
  };
}

function getSlaDurationSec(severity: SocialSeverity, fromTier: SocialReachTier): number {
  if (fromTier === 'niche') {
    switch (severity) {
      case 'critical':
        return 3 * 3600;
      case 'high':
        return 6 * 3600;
      case 'medium':
        return 9 * 3600;
      case 'low':
      default:
        return 12 * 3600;
    }
  }
  // ramai -> viral
  switch (severity) {
    case 'critical':
      return 5 * 3600;
    case 'high':
      return 9 * 3600;
    case 'medium':
      return 12 * 3600;
    case 'low':
    default:
      return 16 * 3600;
  }
}

function pickBestPersonaForCategory(
  category: SocialIssueCategory,
  isComplaint: boolean,
  rngState: number
): { persona: NetizenPersonaSpec; platform: SocialPlatform; nextRng: number } {
  let rng = rngState;
  const weighted = NETIZEN_PERSONAS.filter((p) => {
    if (category === 'accident_crisis') return p.id !== 'p10_buzzer';
    if (!isComplaint && p.id === 'p10_buzzer') return false;
    return true;
  }).map((p) => {
    const sens = getPersonaTopicSensitivity(p, category);
    const toneFit = isComplaint ? 0.5 + p.skepticism : 1.25 - p.skepticism * 0.5;
    const score = p.weight * p.postVolume * sens * toneFit;
    return { p, score: Math.max(0.01, score) };
  });

  const total = weighted.reduce((acc, w) => acc + w.score, 0);
  const r = stepPrng(rng);
  rng = r.nextRng;
  let cursor = r.value * total;
  let chosen = weighted[0].p;
  for (const w of weighted) {
    cursor -= w.score;
    if (cursor <= 0) {
      chosen = w.p;
      break;
    }
  }

  const platPick = pickFrom(chosen.primaryPlatforms, rng);
  rng = platPick.nextRng;
  return { persona: chosen, platform: platPick.item, nextRng: rng };
}

function pickOrganicInfluencer(
  category: SocialIssueCategory,
  isComplaint: boolean,
  rngState: number
): { influencer: NetizenInfluencerSpec; nextRng: number } {
  const candidates = NETIZEN_INFLUENCERS.filter((inf) => {
    if (isComplaint) {
      if (category === 'accident_crisis') {
        return inf.id === 'i_kol_politik' || inf.id === 'i_railfan' || inf.id === 'i_base';
      }
      return inf.organicComplaintTake !== 'ignore';
    }
    return inf.organicPraiseTake === 'endorse' || inf.id === 'i_railfan';
  });
  const pick = pickFrom(candidates.length > 0 ? candidates : NETIZEN_INFLUENCERS, rngState);
  return { influencer: pick.item, nextRng: pick.nextRng };
}

function buildContextMetaFromSignal(
  state: GameState,
  signal: SocialTickSignal
): TextGenContext {
  const train = signal.trainsetId ? state.trainsets[signal.trainsetId] : undefined;
  const route = signal.routeId ? state.routes[signal.routeId] : undefined;
  const station = signal.stationId ? state.stations[signal.stationId] : undefined;
  return {
    companyName: state.company.name,
    companyCode: state.company.code,
    trainName: signal.trainName ?? train?.name,
    routeName: signal.routeName ?? route?.name,
    stationName: signal.stationName ?? station?.name,
    delayMin: signal.delayMin,
    fareRp: signal.fareRp,
    loadFactorPct: signal.loadFactorPct,
    casualties: signal.casualties,
    diningItem: signal.diningItem,
    otpPercent: state.otpPercent,
  };
}

function createInitialReplies(
  authorId: PersonaId,
  stanceMix: SocialStanceMix,
  ctx: TextGenContext,
  simTimeSec: number,
  rngState: number
): { replies: SocialReply[]; nextRng: number } {
  let rng = rngState;
  const pool = NETIZEN_PERSONAS.filter((p) => p.id !== authorId && p.id !== 'p09_lurker');
  const count = 2;
  const replies: SocialReply[] = [];
  const used = new Set<string>();

  for (let i = 0; i < count; i++) {
    const pPick = pickFrom(pool.filter((p) => !used.has(p.id)), rng);
    rng = pPick.nextRng;
    const p = pPick.item;
    used.add(p.id);

    const roll = stepPrng(rng);
    rng = roll.nextRng;
    let stance: NetizenStanceLevel = 2;
    if (roll.value < stanceMix.negative) {
      stance = roll.value < stanceMix.negative * 0.55 ? 0 : 1;
    } else if (roll.value < stanceMix.negative + stanceMix.neutral) {
      stance = 2;
    } else {
      stance = roll.value > 1 - stanceMix.positive * 0.5 ? 4 : 3;
    }

    const txt = generateOrganicReplyText(stance, ctx, rng);
    rng = txt.nextRng;
    const likesRoll = stepPrng(rng);
    rng = likesRoll.nextRng;

    replies.push({
      id: `rep_${Math.floor(simTimeSec)}_${p.id}_${i}`,
      authorId: p.id,
      handle: p.handle,
      displayName: p.displayName,
      badge: p.archetypeLabel,
      stance,
      text: txt.text,
      simTimeSec: simTimeSec + (i + 1) * 180,
      likes: Math.max(4, Math.round(6 + likesRoll.value * 48)),
    });
  }

  return { replies, nextRng: rng };
}

function recomputeSentimentScore(posts: SocialPost[], fallback = 68): number {
  const recent = posts.slice(0, 12);
  if (recent.length === 0) return fallback;
  let weightedSum = 0;
  let weightTotal = 0;
  for (let i = 0; i < recent.length; i++) {
    const p = recent[i];
    const recencyW = 1 - i * 0.055;
    const tierW = p.reachTier === 'viral' ? 2.4 : p.reachTier === 'ramai' ? 1.5 : 1.0;
    const unresolvedPenalty =
      p.kind === 'complaint' && (p.status === 'open' || p.status === 'backfired') ? 0.72 : 1.0;
    const w = Math.max(0.2, recencyW * tierW);
    const postScore =
      (p.stanceMix.positive * 100 + p.stanceMix.neutral * 52) * unresolvedPenalty;
    weightedSum += postScore * w;
    weightTotal += w;
  }
  return Math.max(5, Math.min(98, Math.round(weightedSum / Math.max(0.01, weightTotal))));
}

function appendReplies(existing: SocialReply[], added: SocialReply[]): SocialReply[] {
  return [...existing, ...added].slice(-MAX_REPLIES_PER_POST);
}

function pruneSocialPosts(posts: SocialPost[]): SocialPost[] {
  if (posts.length <= MAX_SOCIAL_POSTS) return posts;
  // Always keep active unresolved/backfired complaints first, then newest posts
  const active = posts.filter(
    (p) => p.kind === 'complaint' && (p.status === 'open' || p.status === 'backfired')
  );
  const others = posts.filter((p) => !active.includes(p));
  const merged = [...active, ...others].sort((a, b) => b.simTimeSec - a.simTimeSec);
  return merged.slice(0, MAX_SOCIAL_POSTS);
}

function detectPeriodicSignals(state: GameState): SocialTickSignal[] {
  const signals: SocialTickSignal[] = [];
  const activeTrains = Object.values(state.trainsets).filter((t) => t.routeId !== null);
  const activeRoutes = Object.values(state.routes).filter((r) => r.active);

  // 1. Uncompensated accidents (highest priority)
  for (const acc of state.accidentIncidents ?? []) {
    if (!acc.compensationPaid && acc.totalCasualties > 0) {
      const segName = state.segments[acc.segmentId]?.name ?? acc.trainName;
      signals.push({
        category: 'accident_crisis',
        severity: 'critical',
        accidentId: acc.id,
        trainsetId: acc.trainsetId,
        trainName: acc.trainName,
        stationName: segName,
        casualties: acc.totalCasualties,
      });
    }
  }

  // 2. Broken down trains
  for (const t of activeTrains) {
    if (t.status === 'breakdown') {
      const route = t.routeId ? state.routes[t.routeId] : undefined;
      const st = state.stations[t.lastStationId];
      signals.push({
        category: 'breakdown',
        severity: 'high',
        trainsetId: t.id,
        routeId: route?.id,
        stationId: st?.id,
        trainName: t.name,
        routeName: route?.name,
        stationName: st?.name,
      });
    }
  }

  // 3. AC Power Deficit
  for (const t of activeTrains) {
    const metrics = computeConsistMetrics(t.locoSpecId, t.carriageSpecIds);
    if (metrics.netPowerKw < 0) {
      const route = t.routeId ? state.routes[t.routeId] : undefined;
      signals.push({
        category: 'ac_deficit',
        severity: 'high',
        trainsetId: t.id,
        routeId: route?.id,
        trainName: t.name,
        routeName: route?.name,
      });
    }
  }

  // 4. Overdue maintenance
  for (const t of activeTrains) {
    const m = evaluateTrainMaintenance(t, state.simTimeSec);
    if (m.isOverdue) {
      const route = t.routeId ? state.routes[t.routeId] : undefined;
      signals.push({
        category: 'overdue_maintenance',
        severity: m.isCritical ? 'high' : 'medium',
        trainsetId: t.id,
        routeId: route?.id,
        trainName: t.name,
        routeName: route?.name,
      });
    }
  }

  // 5. Overcrowded & Overpriced routes
  for (const r of activeRoutes) {
    const lf = r.lastLoadFactorPct ?? 0;
    if (lf > 105) {
      const train = activeTrains.find((t) => t.routeId === r.id);
      signals.push({
        category: 'overcrowding',
        severity: lf > 112 ? 'high' : 'medium',
        routeId: r.id,
        trainsetId: train?.id,
        routeName: r.name,
        trainName: train?.name,
        loadFactorPct: lf,
      });
    } else if (lf > 0 && lf < 24) {
      signals.push({
        category: 'fare_gouging',
        severity: 'medium',
        routeId: r.id,
        routeName: r.name,
        fareRp: r.fares.economy,
      });
    }
  }

  // 6. Unclean cabins
  for (const t of activeTrains) {
    if ((t.cleanlinessPct ?? 96) < 58) {
      const route = t.routeId ? state.routes[t.routeId] : undefined;
      signals.push({
        category: 'unclean_cabin',
        severity: 'low',
        trainsetId: t.id,
        routeId: route?.id,
        trainName: t.name,
        routeName: route?.name,
      });
    }
  }

  // 7. Positive reviews when operations are healthy
  if (activeRoutes.length > 0 && state.otpPercent >= 88) {
    const diningTrain = activeTrains.find(
      (t) => computeConsistMetrics(t.locoSpecId, t.carriageSpecIds).hasDining
    );
    if (diningTrain) {
      const route = diningTrain.routeId ? state.routes[diningTrain.routeId] : undefined;
      signals.push({
        category: 'dining_praise',
        severity: 'low',
        trainsetId: diningTrain.id,
        routeId: route?.id,
        trainName: diningTrain.name,
        routeName: route?.name,
        diningItem: 'Nasi Goreng Parahyangan & Kopi M1',
      });
    }

    const luxTrain = activeTrains.find((t) => {
      const m = computeConsistMetrics(t.locoSpecId, t.carriageSpecIds);
      return (m.luxurySeats > 0 || m.executiveSeats > 0) && m.netPowerKw >= 0 && t.condition >= 82;
    });
    if (luxTrain) {
      const route = luxTrain.routeId ? state.routes[luxTrain.routeId] : undefined;
      signals.push({
        category: 'luxury_comfort',
        severity: 'low',
        trainsetId: luxTrain.id,
        routeId: route?.id,
        trainName: luxTrain.name,
        routeName: route?.name,
      });
    }

    const sampleTrain = activeTrains[0];
    const sampleRoute = sampleTrain?.routeId ? state.routes[sampleTrain.routeId] : activeRoutes[0];
    const destSt = sampleRoute
      ? state.stations[sampleRoute.stationIds[sampleRoute.stationIds.length - 1]]
      : undefined;
    signals.push({
      category: 'ontime_praise',
      severity: 'low',
      trainsetId: sampleTrain?.id,
      routeId: sampleRoute?.id,
      stationId: destSt?.id,
      trainName: sampleTrain?.name,
      routeName: sampleRoute?.name,
      stationName: destSt?.name,
    });
  }

  return signals;
}

export interface SocialTickResult {
  social: SocialMediaState;
  rngState: number;
  repDelta: number;
  repEvents: Array<{ delta: number; reason: string }>;
  newsAlerts: Array<{ title: string; detail: string; severity: 'info' | 'good' | 'warn' | 'alert' }>;
  triggerWarningCue: boolean;
}

/**
 * O(1) fast-path guard so 99%+ of simulation ticks perform zero object/array allocations
 * when no immediate social signals fired, no SLA deadline was crossed, no demand effect
 * expired, and the 2-hour periodic scan interval has not elapsed yet.
 */
export function shouldRunSocialTick(
  social: SocialMediaState | undefined,
  nextSimSec: number,
  immediateSignals: readonly SocialTickSignal[]
): boolean {
  if (immediateSignals.length > 0) return true;
  if (!social) return nextSimSec >= SOCIAL_EVAL_INTERVAL_SIM_SEC;
  if (nextSimSec - social.lastEvalSimSec >= SOCIAL_EVAL_INTERVAL_SIM_SEC) return true;
  if (social.networkDemandEffect && social.networkDemandEffect.expiresAtSimSec <= nextSimSec) {
    return true;
  }
  const posts = social.posts;
  for (let i = 0; i < posts.length; i++) {
    const p = posts[i];
    if (
      p.kind === 'complaint' &&
      p.status !== 'resolved' &&
      p.escalatesAtSimSec !== undefined &&
      nextSimSec >= p.escalatesAtSimSec
    ) {
      return true;
    }
  }
  const routeFx = social.routeDemandEffects;
  for (const rid in routeFx) {
    if (routeFx[rid].expiresAtSimSec <= nextSimSec) return true;
  }
  return false;
}

/**
 * Advances WargaNet simulation inside `tickSimulation`:
 * - Spawns authentic Indonesian netizen posts from immediate signals or periodic operational scans
 * - Escalates unhandled complaints across Niche -> Ramai -> Viral SLA boundaries
 * - Updates route & network demand modifiers and rolling sentiment score
 */
export function stepSocialMediaSimulation(
  state: GameState,
  nextSimSec: number,
  rngState: number,
  immediateSignals: SocialTickSignal[] = []
): SocialTickResult {
  let rng = rngState;
  const prev = ensureSocialState(state);

  if (!shouldRunSocialTick(state.social, nextSimSec, immediateSignals)) {
    return {
      social: prev,
      rngState: rng,
      repDelta: 0,
      repEvents: [],
      newsAlerts: [],
      triggerWarningCue: false,
    };
  }

  // Skip during active intro tutorial unless an active route is already running
  const hasOperations =
    Object.values(state.routes).some((r) => r.active) ||
    Object.values(state.trainsets).some((t) => t.routeId !== null);
  if (state.tutorialStep !== 'done' && !hasOperations) {
    return {
      social: prev,
      rngState: rng,
      repDelta: 0,
      repEvents: [],
      newsAlerts: [],
      triggerWarningCue: false,
    };
  }

  const posts: SocialPost[] = prev.posts.map((p) => ({
    ...p,
    replies: [...p.replies],
  }));
  const categoryCooldowns = { ...prev.categoryCooldowns };
  const influencerCooldowns = { ...prev.influencerCooldowns };
  const routeDemandEffects: Record<string, SocialDemandEffect> = {};
  for (const [rid, fx] of Object.entries(prev.routeDemandEffects)) {
    if (fx.expiresAtSimSec > nextSimSec) routeDemandEffects[rid] = fx;
  }
  let networkDemandEffect =
    prev.networkDemandEffect && prev.networkDemandEffect.expiresAtSimSec > nextSimSec
      ? prev.networkDemandEffect
      : undefined;

  let repDelta = 0;
  const repEvents: Array<{ delta: number; reason: string }> = [];
  const newsAlerts: Array<{
    title: string;
    detail: string;
    severity: 'info' | 'good' | 'warn' | 'alert';
  }> = [];
  let triggerWarningCue = false;
  let viralCrisisCount = prev.viralCrisisCount;
  const serviceHealth = Math.max(
    0,
    Math.min(1, (state.otpPercent / 100) * 0.55 + (state.reputation / 100) * 0.45)
  );

  // 1. Escalate open/backfired/ignored complaints that crossed their SLA deadline
  for (let i = 0; i < posts.length; i++) {
    const post = posts[i];
    if (post.kind !== 'complaint') continue;
    if (post.status === 'resolved') continue;
    if (!post.escalatesAtSimSec || nextSimSec < post.escalatesAtSimSec) continue;

    // If the player quietly fixed the root cause on the map, prevent escalation to viral
    const rootCheck = isComplaintRootCauseResolved(state, post);
    if (rootCheck.resolved && post.status === 'ignored') {
      post.escalatesAtSimSec = undefined;
      continue;
    }

    const ctx: TextGenContext = {
      companyName: state.company.name,
      companyCode: state.company.code,
      ...post.contextMeta,
      otpPercent: state.otpPercent,
    };

    if (post.reachTier === 'niche') {
      post.reachTier = 'ramai';
      post.unread = true;
      post.escalatesAtSimSec = nextSimSec + getSlaDurationSec(post.severity, 'ramai');

      // 35%+ chance an organic influencer picks it up at Ramai
      const roll = stepPrng(rng);
      rng = roll.nextRng;
      if (roll.value < 0.45 || post.severity === 'high' || post.severity === 'critical') {
        const infPick = pickOrganicInfluencer(post.category, true, rng);
        rng = infPick.nextRng;
        post.organicInfluencerId = infPick.influencer.id;
        const infTxt = generateInfluencerTakeText(
          infPick.influencer,
          infPick.influencer.organicComplaintTake,
          post.category,
          false,
          ctx,
          rng
        );
        rng = infTxt.nextRng;
        post.replies = appendReplies(post.replies, [
          {
            id: `inf_${Math.floor(nextSimSec)}_${infPick.influencer.id}`,
            authorId: infPick.influencer.id,
            handle: infPick.influencer.handle,
            displayName: infPick.influencer.displayName,
            badge: `KOL · ${infPick.influencer.followersLabel}`,
            isInfluencer: true,
            stance: infPick.influencer.organicComplaintTake === 'explain' ? 1 : 0,
            text: infTxt.text,
            simTimeSec: nextSimSec,
            likes: Math.round(180 + roll.value * 420),
          },
        ]);
      }

      const stRes = computeAudienceStanceMix({
        category: post.category,
        platform: post.platform,
        severity: post.severity,
        reachTier: 'ramai',
        serviceHealth,
        organicInfluencerId: post.organicInfluencerId,
        episodeShift: post.status === 'backfired' ? -0.35 : 0,
        rngState: rng,
      });
      rng = stRes.nextRng;
      post.stanceMix = stRes.stanceMix;
      post.reachScore = stRes.reachScore;
      post.likes = Math.max(post.likes + 40, stRes.likes);
      post.reposts = Math.max(post.reposts + 18, stRes.reposts);
      post.views = Math.max(post.views + 2_500, stRes.views);

      const pen = post.severity === 'critical' ? -1.4 : post.severity === 'high' ? -1.0 : -0.65;
      repDelta += pen;
      post.cumulativeRepDelta = Number(((post.cumulativeRepDelta ?? 0) + pen).toFixed(2));
      repEvents.push({
        delta: pen,
        reason: `Keluhan ${ISSUE_CATEGORY_LABELS[post.category]} ramai dibahas di WargaNet`,
      });

      if (post.entityRef?.routeId) {
        routeDemandEffects[post.entityRef.routeId] = {
          multiplierDelta: -0.045,
          expiresAtSimSec: nextSimSec + 24 * 3600,
          reason: `Keluhan ramai: ${ISSUE_CATEGORY_LABELS[post.category]}`,
          sourcePostId: post.id,
        };
      }
    } else if (post.reachTier === 'ramai') {
      post.reachTier = 'viral';
      post.unread = true;
      post.escalatesAtSimSec = undefined;
      viralCrisisCount += 1;
      triggerWarningCue = true;

      const infPick = pickOrganicInfluencer(post.category, true, rng);
      rng = infPick.nextRng;
      post.organicInfluencerId = infPick.influencer.id;
      const infTxt = generateInfluencerTakeText(
        infPick.influencer,
        infPick.influencer.organicComplaintTake,
        post.category,
        false,
        ctx,
        rng
      );
      rng = infTxt.nextRng;
      post.replies = appendReplies(post.replies, [
        {
          id: `viral_${Math.floor(nextSimSec)}_${infPick.influencer.id}`,
          authorId: infPick.influencer.id,
          handle: infPick.influencer.handle,
          displayName: infPick.influencer.displayName,
          badge: `VIRAL · ${infPick.influencer.followersLabel}`,
          isInfluencer: true,
          stance: 0,
          text: infTxt.text,
          simTimeSec: nextSimSec,
          likes: 1_250,
        },
      ]);

      const stRes = computeAudienceStanceMix({
        category: post.category,
        platform: post.platform,
        severity: post.severity,
        reachTier: 'viral',
        serviceHealth,
        organicInfluencerId: post.organicInfluencerId,
        episodeShift: -0.28,
        rngState: rng,
      });
      rng = stRes.nextRng;
      post.stanceMix = stRes.stanceMix;
      post.reachScore = stRes.reachScore;
      post.likes = Math.max(post.likes + 450, stRes.likes);
      post.reposts = Math.max(post.reposts + 180, stRes.reposts);
      post.views = Math.max(post.views + 28_000, stRes.views);

      const pen =
        post.severity === 'critical' ? -3.4 : post.severity === 'high' ? -2.4 : -1.8;
      repDelta += pen;
      post.cumulativeRepDelta = Number(((post.cumulativeRepDelta ?? 0) + pen).toFixed(2));
      repEvents.push({
        delta: pen,
        reason: `VIRAL di WargaNet: ${ISSUE_CATEGORY_LABELS[post.category]} tanpa penanganan`,
      });
      newsAlerts.push({
        title: `Krisis Viral WargaNet: ${ISSUE_CATEGORY_LABELS[post.category]}`,
        detail: `${post.handle} menembus linimasa nasional (${infPick.influencer.handle} ikut menyoroti). Buka WargaNet untuk penanganan segera.`,
        severity: 'alert',
      });

      if (post.entityRef?.routeId) {
        routeDemandEffects[post.entityRef.routeId] = {
          multiplierDelta: -0.12,
          expiresAtSimSec: nextSimSec + 36 * 3600,
          reason: `Krisis viral: ${ISSUE_CATEGORY_LABELS[post.category]}`,
          sourcePostId: post.id,
        };
      }
      if (post.severity === 'critical' || post.severity === 'high') {
        networkDemandEffect = {
          multiplierDelta: post.severity === 'critical' ? -0.07 : -0.04,
          expiresAtSimSec: nextSimSec + 24 * 3600,
          reason: `Sentimen negatif viral (${ISSUE_CATEGORY_LABELS[post.category]})`,
          sourcePostId: post.id,
        };
      }
    }
  }

  // 2. Spawn new post from immediate signals or periodic scan
  const shouldPeriodicScan = nextSimSec - prev.lastEvalSimSec >= SOCIAL_EVAL_INTERVAL_SIM_SEC;
  let lastEvalSimSec = prev.lastEvalSimSec;

  const candidateSignals: SocialTickSignal[] = [...immediateSignals];
  if (shouldPeriodicScan) {
    lastEvalSimSec = nextSimSec;
    candidateSignals.push(...detectPeriodicSignals(state));
  }

  // Sort by severity priority (critical -> high -> medium -> low), complaints before praise
  const sevRank: Record<SocialSeverity, number> = {
    critical: 4,
    high: 3,
    medium: 2,
    low: 1,
  };
  candidateSignals.sort((a, b) => {
    const compDiff = (isComplaintCategory(b.category) ? 1 : 0) - (isComplaintCategory(a.category) ? 1 : 0);
    if (compDiff !== 0) return compDiff;
    return sevRank[b.severity] - sevRank[a.severity];
  });

  // Cap open unresolved complaints so feed stays strategic & manageable (max 5 open at once)
  const openComplaintCount = posts.filter(
    (p) => p.kind === 'complaint' && (p.status === 'open' || p.status === 'backfired')
  ).length;

  let spawnedThisTick = 0;
  for (const sig of candidateSignals) {
    if (spawnedThisTick >= 1) break;
    const isComplaint = isComplaintCategory(sig.category);
    if (isComplaint && openComplaintCount >= 5 && sig.severity !== 'critical') continue;

    const entityKey = sig.accidentId ?? sig.trainsetId ?? sig.routeId ?? sig.stationId ?? 'global';
    const cdKey = `${sig.category}:${entityKey}`;
    if ((categoryCooldowns[cdKey] ?? 0) > nextSimSec) continue;

    // Avoid spawning identical open complaint for same entity
    const duplicateOpen = posts.some(
      (p) =>
        p.category === sig.category &&
        p.status === 'open' &&
        (p.entityRef?.trainsetId === sig.trainsetId || p.entityRef?.routeId === sig.routeId)
    );
    if (duplicateOpen) continue;

    const pChoice = pickBestPersonaForCategory(sig.category, isComplaint, rng);
    rng = pChoice.nextRng;
    const ctx = buildContextMetaFromSignal(state, sig);
    const copy = generateSocialPostCopy(pChoice.persona, sig.category, isComplaint, ctx, rng);
    rng = copy.nextRng;

    const initialTier: SocialReachTier =
      sig.severity === 'critical' ? 'ramai' : 'niche';

    const stRes = computeAudienceStanceMix({
      category: sig.category,
      platform: pChoice.platform,
      severity: sig.severity,
      reachTier: initialTier,
      serviceHealth,
      rngState: rng,
    });
    rng = stRes.nextRng;

    const repInit = createInitialReplies(pChoice.persona.id, stRes.stanceMix, ctx, nextSimSec, rng);
    rng = repInit.nextRng;

    const post: SocialPost = {
      id: `soc_${Math.floor(nextSimSec)}_${pChoice.persona.id}_${posts.length}`,
      simTimeSec: nextSimSec,
      platform: pChoice.platform,
      kind: isComplaint ? 'complaint' : 'praise',
      category: sig.category,
      severity: sig.severity,
      personaId: pChoice.persona.id,
      handle: pChoice.persona.handle,
      displayName: pChoice.persona.displayName,
      region: pChoice.persona.region,
      archetypeLabel: pChoice.persona.archetypeLabel,
      avatarColor: pChoice.persona.avatarColor,
      text: copy.text,
      hashtags: copy.hashtags,
      entityRef: {
        routeId: sig.routeId,
        trainsetId: sig.trainsetId,
        stationId: sig.stationId,
        accidentId: sig.accidentId,
        label: sig.trainName ?? sig.routeName ?? sig.stationName,
      },
      contextMeta: {
        trainName: ctx.trainName,
        routeName: ctx.routeName,
        stationName: ctx.stationName,
        delayMin: ctx.delayMin,
        fareRp: ctx.fareRp,
        loadFactorPct: ctx.loadFactorPct,
        casualties: ctx.casualties,
        diningItem: ctx.diningItem,
      },
      reachTier: initialTier,
      reachScore: stRes.reachScore,
      likes: stRes.likes,
      reposts: stRes.reposts,
      views: stRes.views,
      stanceMix: stRes.stanceMix,
      status: isComplaint ? 'open' : 'resolved',
      escalatesAtSimSec: isComplaint
        ? nextSimSec + getSlaDurationSec(sig.severity, initialTier)
        : undefined,
      cumulativeRepDelta: 0,
      replies: repInit.replies,
      unread: true,
    };

    posts.unshift(post);
    spawnedThisTick += 1;

    // Cooldown per (category:entity): 14h for complaints, 20h for praise
    categoryCooldowns[cdKey] = nextSimSec + (isComplaint ? 14 * 3600 : 20 * 3600);

    if (!isComplaint) {
      // Organic praise gives gentle reputation uplift; positive route demand boosts are earned via player actions (Bukti Kerja / KOL PR)
      const bonus = 0.15;
      repDelta += bonus;
      post.cumulativeRepDelta = bonus;
      repEvents.push({
        delta: bonus,
        reason: `Ulasan positif ${pChoice.persona.handle} di WargaNet`,
      });
    } else if (sig.severity === 'critical') {
      triggerWarningCue = true;
      newsAlerts.push({
        title: `Sorotan WargaNet: ${ISSUE_CATEGORY_LABELS[sig.category]}`,
        detail: `${pChoice.persona.handle} mengunggah kritik keras dan langsung ramai dibahas. Segera tangani di WargaNet.`,
        severity: 'warn',
      });
    }
  }

  // Clean expired cooldown entries
  for (const [k, exp] of Object.entries(categoryCooldowns)) {
    if (exp <= nextSimSec) delete categoryCooldowns[k];
  }

  const prunedPosts = pruneSocialPosts(posts);
  const sentimentScore = recomputeSentimentScore(prunedPosts, prev.sentimentScore);

  return {
    social: {
      ...prev,
      posts: prunedPosts,
      lastEvalSimSec,
      categoryCooldowns,
      influencerCooldowns,
      routeDemandEffects,
      networkDemandEffect,
      sentimentScore,
      viralCrisisCount,
    },
    rngState: rng,
    repDelta: Number(repDelta.toFixed(2)),
    repEvents,
    newsAlerts,
    triggerWarningCue,
  };
}

export interface SocialActionOutcome {
  social: SocialMediaState;
  rngState: number;
  repDelta: number;
  repReason: string;
  cashDelta: number;
  outcome: 'success' | 'backfire' | 'ignored' | 'blocked';
  message: string;
  newsAlert?: { title: string; detail: string; severity: 'info' | 'good' | 'warn' | 'alert' };
}

/**
 * Player Episode 2 complaint handling action:
 * - `clarify`: Official apology/clarification (free; backfires as 'template' if root cause still broken!)
 * - `compensate`: Service recovery vouchers/refunds (costs cash; rapidly calms viral outrage)
 * - `prove_fix`: Field proof after fixing live operational issue (free; highest rep & turnaround boost!)
 * - `hire_kol`: Seheta/netizen `--hire` mode (paid KOL PR; risks '#ad buzzer' backfire if service is bad!)
 * - `ignore`: Dismiss from triage queue (still risks organic escalation if root cause persists)
 */
export function handleSocialComplaint(
  state: GameState,
  postId: string,
  action: ComplaintActionKind,
  influencerId?: InfluencerId
): SocialActionOutcome {
  const prev = ensureSocialState(state);
  let rng = state.rngState;
  const idx = prev.posts.findIndex((p) => p.id === postId);
  if (idx === -1) {
    return {
      social: prev,
      rngState: rng,
      repDelta: 0,
      repReason: '',
      cashDelta: 0,
      outcome: 'blocked',
      message: 'Postingan tidak ditemukan.',
    };
  }

  const target = prev.posts[idx];
  if (target.kind !== 'complaint' || target.status === 'resolved') {
    return {
      social: prev,
      rngState: rng,
      repDelta: 0,
      repReason: '',
      cashDelta: 0,
      outcome: 'blocked',
      message: 'Keluhan ini sudah selesai ditangani.',
    };
  }

  const posts = prev.posts.map((p) => ({ ...p, replies: [...p.replies] }));
  const post = posts[idx];
  const routeDemandEffects = { ...prev.routeDemandEffects };
  let networkDemandEffect = prev.networkDemandEffect;
  const influencerCooldowns = { ...prev.influencerCooldowns };
  let resolvedCount = prev.resolvedCount;
  let backfireCount = prev.backfireCount;
  let viralCrisisCount = prev.viralCrisisCount;

  const ctx: TextGenContext = {
    companyName: state.company.name,
    companyCode: state.company.code,
    ...post.contextMeta,
    otpPercent: state.otpPercent,
  };
  const rootCheck = isComplaintRootCauseResolved(state, post);
  const serviceHealth = Math.max(
    0,
    Math.min(1, (state.otpPercent / 100) * 0.55 + (state.reputation / 100) * 0.45)
  );
  const officialHandle = `@${state.company.code.toLowerCase()}_official`;

  const clearNegativeDemandForPost = () => {
    if (post.entityRef?.routeId) {
      const cur = routeDemandEffects[post.entityRef.routeId];
      if (cur && cur.multiplierDelta < 0) {
        delete routeDemandEffects[post.entityRef.routeId];
      }
    }
    if (networkDemandEffect && networkDemandEffect.sourcePostId === post.id) {
      networkDemandEffect = undefined;
    }
  };

  if (action === 'ignore') {
    post.status = 'ignored';
    post.handledAction = 'ignore';
    post.handledAtSimSec = state.simTimeSec;
    post.unread = false;
    return {
      social: {
        ...prev,
        posts,
        sentimentScore: recomputeSentimentScore(posts, prev.sentimentScore),
      },
      rngState: rng,
      repDelta: 0,
      repReason: '',
      cashDelta: 0,
      outcome: 'ignored',
      message: 'Keluhan diabaikan dari antrean utama. Tetap berisiko viral jika akar masalah belum dibereskan.',
    };
  }

  if (action === 'prove_fix') {
    if (!rootCheck.resolved) {
      return {
        social: prev,
        rngState: rng,
        repDelta: 0,
        repReason: '',
        cashDelta: 0,
        outcome: 'blocked',
        message: `Belum bisa kirim bukti kerja: ${rootCheck.statusLabel}. Selesaikan perbaikan operasional dulu.`,
      };
    }

    const officialText = generateOfficialResponseText('prove_fix', ctx);
    const react = generateEpisode2ReactionText('resolved_praise', ctx, rng);
    rng = react.nextRng;
    const reactor = NETIZEN_PERSONAS_BY_ID.p12_karyawan;

    post.replies = appendReplies(post.replies, [
      {
        id: `off_${Math.floor(state.simTimeSec)}`,
        authorId: 'official',
        handle: officialHandle,
        displayName: `${state.company.name} Care`,
        badge: 'Resmi',
        isOfficial: true,
        stance: 4,
        text: officialText,
        simTimeSec: state.simTimeSec,
        likes: post.reachTier === 'viral' ? 1_400 : 210,
      },
      {
        id: `ep2_${Math.floor(state.simTimeSec)}`,
        authorId: reactor.id,
        handle: reactor.handle,
        displayName: reactor.displayName,
        badge: 'Update WargaNet',
        stance: 4,
        text: react.text,
        simTimeSec: state.simTimeSec + 120,
        likes: post.reachTier === 'viral' ? 920 : 145,
      },
    ]);

    const stRes = computeAudienceStanceMix({
      category: post.category,
      platform: post.platform,
      severity: post.severity,
      reachTier: post.reachTier,
      serviceHealth,
      organicInfluencerId: post.organicInfluencerId,
      episodeShift: 0.95,
      rngState: rng,
    });
    rng = stRes.nextRng;

    post.stanceMix = stRes.stanceMix;
    post.status = 'resolved';
    post.handledAction = 'prove_fix';
    post.handledAtSimSec = state.simTimeSec;
    post.escalatesAtSimSec = undefined;
    post.unread = false;
    resolvedCount += 1;
    clearNegativeDemandForPost();

    const repDelta =
      post.reachTier === 'viral' ? 4.2 : post.reachTier === 'ramai' ? 2.8 : 1.9;
    post.cumulativeRepDelta = Number(((post.cumulativeRepDelta ?? 0) + repDelta).toFixed(2));

    if (post.entityRef?.routeId) {
      routeDemandEffects[post.entityRef.routeId] = {
        multiplierDelta: post.reachTier === 'viral' ? 0.08 : 0.05,
        expiresAtSimSec: state.simTimeSec + 24 * 3600,
        reason: 'Turnaround positif · bukti perbaikan cepat',
        sourcePostId: post.id,
      };
    }

    return {
      social: {
        ...prev,
        posts,
        routeDemandEffects,
        networkDemandEffect,
        resolvedCount,
        sentimentScore: recomputeSentimentScore(posts, prev.sentimentScore),
      },
      rngState: rng,
      repDelta,
      repReason: `Bukti perbaikan lapangan diapresiasi warga net (${ISSUE_CATEGORY_LABELS[post.category]})`,
      cashDelta: 0,
      outcome: 'success',
      message: `Bukti perbaikan terkirim! Warga net memuji respons nyata (+${repDelta.toFixed(1)} reputasi).`,
      newsAlert: {
        title: `Turnaround Positif di WargaNet`,
        detail: `Bukti perbaikan ${post.entityRef?.label ?? state.company.name} membalik sentimen publik (+${repDelta.toFixed(1)} rep).`,
        severity: 'good',
      },
    };
  }

  if (action === 'compensate') {
    const costRp = estimateComplaintCompensationCost(state, post);
    if (state.cash < costRp) {
      return {
        social: prev,
        rngState: rng,
        repDelta: 0,
        repReason: '',
        cashDelta: 0,
        outcome: 'blocked',
        message: `Kas tidak mencukupi untuk voucher Service Recovery.`,
      };
    }

    const officialText = generateOfficialResponseText('compensate', ctx, costRp);
    const react = generateEpisode2ReactionText('resolved_calm', ctx, rng);
    rng = react.nextRng;
    const reactor = NETIZEN_PERSONAS_BY_ID.p01_emak;

    post.replies = appendReplies(post.replies, [
      {
        id: `off_${Math.floor(state.simTimeSec)}`,
        authorId: 'official',
        handle: officialHandle,
        displayName: `${state.company.name} Care`,
        badge: 'Service Recovery',
        isOfficial: true,
        stance: 4,
        text: officialText,
        simTimeSec: state.simTimeSec,
        likes: post.reachTier === 'viral' ? 880 : 160,
      },
      {
        id: `ep2_${Math.floor(state.simTimeSec)}`,
        authorId: reactor.id,
        handle: reactor.handle,
        displayName: reactor.displayName,
        badge: reactor.archetypeLabel,
        stance: 3,
        text: react.text,
        simTimeSec: state.simTimeSec + 120,
        likes: 95,
      },
    ]);

    const stRes = computeAudienceStanceMix({
      category: post.category,
      platform: post.platform,
      severity: post.severity,
      reachTier: post.reachTier,
      serviceHealth,
      organicInfluencerId: post.organicInfluencerId,
      episodeShift: 0.72,
      rngState: rng,
    });
    rng = stRes.nextRng;

    post.stanceMix = stRes.stanceMix;
    post.status = 'resolved';
    post.handledAction = 'compensate';
    post.handledAtSimSec = state.simTimeSec;
    post.escalatesAtSimSec = undefined;
    post.unread = false;
    resolvedCount += 1;
    clearNegativeDemandForPost();

    const repDelta =
      post.reachTier === 'viral' ? 3.2 : post.reachTier === 'ramai' ? 2.1 : 1.3;
    post.cumulativeRepDelta = Number(((post.cumulativeRepDelta ?? 0) + repDelta).toFixed(2));

    return {
      social: {
        ...prev,
        posts,
        routeDemandEffects,
        networkDemandEffect,
        resolvedCount,
        sentimentScore: recomputeSentimentScore(posts, prev.sentimentScore),
      },
      rngState: rng,
      repDelta,
      repReason: `Service Recovery & voucher meredam keluhan ${ISSUE_CATEGORY_LABELS[post.category]}`,
      cashDelta: -costRp,
      outcome: 'success',
      message: `Kompensasi Service Recovery disalurkan (+${repDelta.toFixed(1)} reputasi, penalti demand dihapus).`,
    };
  }

  if (action === 'clarify') {
    const officialText = generateOfficialResponseText('clarify', ctx);
    // Clarification works if root cause is fixed OR low severity & decent OTP; otherwise risks 'template' backfire!
    const willBackfire =
      !rootCheck.resolved &&
      (post.severity === 'critical' ||
        post.severity === 'high' ||
        post.status === 'backfired' ||
        state.otpPercent < 78);

    if (willBackfire) {
      const react = generateEpisode2ReactionText('backfire_template', ctx, rng);
      rng = react.nextRng;
      const critic = NETIZEN_PERSONAS_BY_ID.p02_mahasiswa;

      post.replies = appendReplies(post.replies, [
        {
          id: `off_${Math.floor(state.simTimeSec)}`,
          authorId: 'official',
          handle: officialHandle,
          displayName: `${state.company.name} Care`,
          badge: 'Klarifikasi',
          isOfficial: true,
          stance: 2,
          text: officialText,
          simTimeSec: state.simTimeSec,
          likes: 18,
        },
        {
          id: `bf_${Math.floor(state.simTimeSec)}`,
          authorId: critic.id,
          handle: critic.handle,
          displayName: critic.displayName,
          badge: 'Rujak WargaNet',
          stance: 0,
          text: react.text,
          simTimeSec: state.simTimeSec + 90,
          likes: post.reachTier === 'viral' ? 1_900 : 410,
        },
      ]);

      const stRes = computeAudienceStanceMix({
        category: post.category,
        platform: post.platform,
        severity: post.severity,
        reachTier: post.reachTier,
        serviceHealth,
        organicInfluencerId: post.organicInfluencerId,
        episodeShift: -0.65,
        rngState: rng,
      });
      rng = stRes.nextRng;

      post.stanceMix = stRes.stanceMix;
      post.status = 'backfired';
      post.handledAction = 'clarify';
      post.handledAtSimSec = state.simTimeSec;
      post.unread = false;
      backfireCount += 1;
      if (post.escalatesAtSimSec) {
        const rem = Math.max(1800, post.escalatesAtSimSec - state.simTimeSec);
        post.escalatesAtSimSec = state.simTimeSec + Math.round(rem * 0.5);
      }

      const repDelta = post.reachTier === 'viral' ? -1.5 : -0.9;
      post.cumulativeRepDelta = Number(((post.cumulativeRepDelta ?? 0) + repDelta).toFixed(2));

      return {
        social: {
          ...prev,
          posts,
          backfireCount,
          sentimentScore: recomputeSentimentScore(posts, prev.sentimentScore),
        },
        rngState: rng,
        repDelta,
        repReason: `Klarifikasi dianggap template karena ${rootCheck.statusLabel}`,
        cashDelta: 0,
        outcome: 'backfire',
        message: `Backfire! Warga net merujak klarifikasi karena masalah di lapangan belum beres (${repDelta.toFixed(1)} rep).`,
      };
    }

    // Clarification accepted
    const react = generateEpisode2ReactionText('resolved_calm', ctx, rng);
    rng = react.nextRng;
    const reactor = NETIZEN_PERSONAS_BY_ID.p05_pns;

    post.replies = appendReplies(post.replies, [
      {
        id: `off_${Math.floor(state.simTimeSec)}`,
        authorId: 'official',
        handle: officialHandle,
        displayName: `${state.company.name} Care`,
        badge: 'Resmi',
        isOfficial: true,
        stance: 3,
        text: officialText,
        simTimeSec: state.simTimeSec,
        likes: 94,
      },
      {
        id: `ep2_${Math.floor(state.simTimeSec)}`,
        authorId: reactor.id,
        handle: reactor.handle,
        displayName: reactor.displayName,
        badge: reactor.archetypeLabel,
        stance: 3,
        text: react.text,
        simTimeSec: state.simTimeSec + 120,
        likes: 42,
      },
    ]);

    const stRes = computeAudienceStanceMix({
      category: post.category,
      platform: post.platform,
      severity: post.severity,
      reachTier: post.reachTier,
      serviceHealth,
      organicInfluencerId: post.organicInfluencerId,
      episodeShift: 0.45,
      rngState: rng,
    });
    rng = stRes.nextRng;

    post.stanceMix = stRes.stanceMix;
    post.status = 'resolved';
    post.handledAction = 'clarify';
    post.handledAtSimSec = state.simTimeSec;
    post.escalatesAtSimSec = undefined;
    post.unread = false;
    resolvedCount += 1;
    clearNegativeDemandForPost();

    const repDelta = rootCheck.resolved ? 1.3 : 0.7;
    post.cumulativeRepDelta = Number(((post.cumulativeRepDelta ?? 0) + repDelta).toFixed(2));

    return {
      social: {
        ...prev,
        posts,
        routeDemandEffects,
        networkDemandEffect,
        resolvedCount,
        sentimentScore: recomputeSentimentScore(posts, prev.sentimentScore),
      },
      rngState: rng,
      repDelta,
      repReason: `Klarifikasi resmi diterima penumpang (${ISSUE_CATEGORY_LABELS[post.category]})`,
      cashDelta: 0,
      outcome: 'success',
      message: `Klarifikasi resmi diterima warga net (+${repDelta.toFixed(1)} reputasi).`,
    };
  }

  // action === 'hire_kol' (Seheta/netizen `--hire` paid endorsement mechanic)
  if (!influencerId || !NETIZEN_INFLUENCERS_BY_ID[influencerId]) {
    return {
      social: prev,
      rngState: rng,
      repDelta: 0,
      repReason: '',
      cashDelta: 0,
      outcome: 'blocked',
      message: 'Pilih KOL / influencer terlebih dahulu.',
    };
  }

  const assessment = evaluateInfluencerRisk(state, influencerId, post);
  if (assessment.cooldownRemainingSec > 0) {
    return {
      social: prev,
      rngState: rng,
      repDelta: 0,
      repReason: '',
      cashDelta: 0,
      outcome: 'blocked',
      message: `${assessment.influencer.displayName} sedang dalam masa jeda kontrak.`,
    };
  }
  if (!assessment.canAfford) {
    return {
      social: prev,
      rngState: rng,
      repDelta: 0,
      repReason: '',
      cashDelta: 0,
      outcome: 'blocked',
      message: `Kas tidak cukup untuk mengontrak ${assessment.influencer.displayName}.`,
    };
  }

  const inf = assessment.influencer;
  const kolCtx: TextGenContext = {
    ...ctx,
    influencerHandle: inf.handle,
    influencerName: inf.displayName,
  };
  influencerCooldowns[influencerId] = state.simTimeSec + inf.cooldownDays * 86400;

  const kolPost = generateInfluencerTakeText(inf, 'endorse', post.category, true, kolCtx, rng);
  rng = kolPost.nextRng;

  const roll = stepPrng(rng);
  rng = roll.nextRng;
  const isBackfire = roll.value < assessment.backfireChance;

  if (isBackfire) {
    const roast = generateEpisode2ReactionText('backfire_ad', kolCtx, rng);
    rng = roast.nextRng;
    const critic = NETIZEN_PERSONAS_BY_ID.p02_mahasiswa;

    post.replies = appendReplies(post.replies, [
      {
        id: `kol_${Math.floor(state.simTimeSec)}_${inf.id}`,
        authorId: inf.id,
        handle: inf.handle,
        displayName: inf.displayName,
        badge: `#ad · ${inf.followersLabel}`,
        isInfluencer: true,
        isPaidAd: true,
        stance: 4,
        text: kolPost.text,
        simTimeSec: state.simTimeSec,
        likes: 112,
      },
      {
        id: `roast_${Math.floor(state.simTimeSec)}`,
        authorId: critic.id,
        handle: critic.handle,
        displayName: critic.displayName,
        badge: 'Rujak #ad',
        stance: 0,
        text: roast.text,
        simTimeSec: state.simTimeSec + 100,
        likes: 2_350,
      },
    ]);

    const prevTier = post.reachTier;
    post.reachTier = 'viral';
    if (prevTier !== 'viral') viralCrisisCount += 1;

    const stRes = computeAudienceStanceMix({
      category: post.category,
      platform: post.platform,
      severity: post.severity,
      reachTier: 'viral',
      serviceHealth,
      organicInfluencerId: post.organicInfluencerId,
      hiredInfluencerId: inf.id,
      episodeShift: -0.85,
      rngState: rng,
    });
    rng = stRes.nextRng;

    post.stanceMix = stRes.stanceMix;
    post.reachScore = stRes.reachScore;
    post.likes = Math.max(post.likes + 700, stRes.likes);
    post.reposts = Math.max(post.reposts + 320, stRes.reposts);
    post.views = Math.max(post.views + 45_000, stRes.views);
    post.status = 'backfired';
    post.handledAction = 'hire_kol';
    post.handledAtSimSec = state.simTimeSec;
    post.hiredInfluencerId = inf.id;
    post.escalatesAtSimSec = undefined;
    post.unread = false;
    backfireCount += 1;

    const repDelta = assessment.estimatedBackfirePenalty;
    post.cumulativeRepDelta = Number(((post.cumulativeRepDelta ?? 0) + repDelta).toFixed(2));

    if (post.entityRef?.routeId) {
      routeDemandEffects[post.entityRef.routeId] = {
        multiplierDelta: -0.11,
        expiresAtSimSec: state.simTimeSec + 30 * 3600,
        reason: `Backfire #ad buzzer (${inf.handle})`,
        sourcePostId: post.id,
      };
    }

    return {
      social: {
        ...prev,
        posts,
        influencerCooldowns,
        routeDemandEffects,
        networkDemandEffect,
        backfireCount,
        viralCrisisCount,
        sentimentScore: recomputeSentimentScore(posts, prev.sentimentScore),
      },
      rngState: rng,
      repDelta,
      repReason: `Endorse ${inf.handle} dirujak warga net sebagai #ad buzzer`,
      cashDelta: -inf.hireCostRp,
      outcome: 'backfire',
      message: `Backfire #ad! Warga net mengecam endorse ${inf.displayName} karena layanan belum beres (${repDelta.toFixed(1)} rep).`,
      newsAlert: {
        title: `Backfire PR #ad di WargaNet`,
        detail: `Kontrak ${inf.handle} menuai sindiran buzzer bayaran karena kondisi operasional belum pulih (${repDelta.toFixed(1)} rep).`,
        severity: 'alert',
      },
    };
  }

  // Paid KOL succeeded!
  const praise = generateEpisode2ReactionText('resolved_praise', kolCtx, rng);
  rng = praise.nextRng;
  const fan = NETIZEN_PERSONAS_BY_ID.p04_jaksel;

  post.replies = appendReplies(post.replies, [
    {
      id: `kol_${Math.floor(state.simTimeSec)}_${inf.id}`,
      authorId: inf.id,
      handle: inf.handle,
      displayName: inf.displayName,
      badge: `Partner · ${inf.followersLabel}`,
      isInfluencer: true,
      isPaidAd: true,
      stance: 4,
      text: kolPost.text,
      simTimeSec: state.simTimeSec,
      likes: Math.round(450 + inf.credibility * 1_100),
    },
    {
      id: `ep2_${Math.floor(state.simTimeSec)}`,
      authorId: fan.id,
      handle: fan.handle,
      displayName: fan.displayName,
      badge: fan.archetypeLabel,
      stance: 4,
      text: praise.text,
      simTimeSec: state.simTimeSec + 120,
      likes: 280,
    },
  ]);

  const stRes = computeAudienceStanceMix({
    category: post.category,
    platform: post.platform,
    severity: post.severity,
    reachTier: post.reachTier,
    serviceHealth,
    organicInfluencerId: post.organicInfluencerId,
    hiredInfluencerId: inf.id,
    episodeShift: 0.85,
    rngState: rng,
  });
  rng = stRes.nextRng;

  post.stanceMix = stRes.stanceMix;
  post.status = 'resolved';
  post.handledAction = 'hire_kol';
  post.handledAtSimSec = state.simTimeSec;
  post.hiredInfluencerId = inf.id;
  post.escalatesAtSimSec = undefined;
  post.unread = false;
  resolvedCount += 1;
  clearNegativeDemandForPost();

  const repDelta = assessment.estimatedRepGain;
  post.cumulativeRepDelta = Number(((post.cumulativeRepDelta ?? 0) + repDelta).toFixed(2));

  if (post.entityRef?.routeId) {
    routeDemandEffects[post.entityRef.routeId] = {
      multiplierDelta: 0.08,
      expiresAtSimSec: state.simTimeSec + 30 * 3600,
      reason: `Amplifikasi KOL ${inf.handle}`,
      sourcePostId: post.id,
    };
  }

  return {
    social: {
      ...prev,
      posts,
      influencerCooldowns,
      routeDemandEffects,
      networkDemandEffect,
      resolvedCount,
      sentimentScore: recomputeSentimentScore(posts, prev.sentimentScore),
    },
    rngState: rng,
    repDelta,
    repReason: `Kolaborasi ${inf.handle} sukses memulihkan sentimen publik`,
    cashDelta: -inf.hireCostRp,
    outcome: 'success',
    message: `Kolaborasi ${inf.displayName} sukses meredam isu & menaikkan reputasi (+${repDelta.toFixed(1)} rep).`,
  };
}

/**
 * Proactive KOL promotional campaign (even without an open complaint)
 * directly inspired by `Seheta/netizen/spike/rounds.py --hire`.
 */
export function launchKolCampaign(
  state: GameState,
  influencerId: InfluencerId,
  targetRouteId?: string
): SocialActionOutcome {
  const prev = ensureSocialState(state);
  let rng = state.rngState;
  const inf = NETIZEN_INFLUENCERS_BY_ID[influencerId];
  if (!inf) {
    return {
      social: prev,
      rngState: rng,
      repDelta: 0,
      repReason: '',
      cashDelta: 0,
      outcome: 'blocked',
      message: 'KOL tidak valid.',
    };
  }

  const assessment = evaluateInfluencerRisk(state, influencerId);
  if (assessment.cooldownRemainingSec > 0) {
    return {
      social: prev,
      rngState: rng,
      repDelta: 0,
      repReason: '',
      cashDelta: 0,
      outcome: 'blocked',
      message: `${inf.displayName} sedang jeda kontrak.`,
    };
  }
  if (!assessment.canAfford) {
    return {
      social: prev,
      rngState: rng,
      repDelta: 0,
      repReason: '',
      cashDelta: 0,
      outcome: 'blocked',
      message: `Kas tidak cukup untuk kampanye ${inf.displayName}.`,
    };
  }

  const route =
    (targetRouteId ? state.routes[targetRouteId] : undefined) ??
    Object.values(state.routes).find((r) => r.active);
  const train = route
    ? Object.values(state.trainsets).find((t) => t.routeId === route.id)
    : Object.values(state.trainsets)[0];

  const ctx: TextGenContext = {
    companyName: state.company.name,
    companyCode: state.company.code,
    routeName: route?.name ?? 'seluruh lintas Jawa',
    trainName: train?.name ?? `Armada ${state.company.code}`,
    otpPercent: state.otpPercent,
    influencerHandle: inf.handle,
    influencerName: inf.displayName,
  };

  const serviceHealth = Math.max(
    0,
    Math.min(1, (state.otpPercent / 100) * 0.55 + (state.reputation / 100) * 0.45)
  );
  const roll = stepPrng(rng);
  rng = roll.nextRng;
  const isBackfire = roll.value < assessment.backfireChance;

  const kolCopy = generateInfluencerTakeText(inf, 'endorse', 'ontime_praise', true, ctx, rng);
  rng = kolCopy.nextRng;
  const replyTxt = generateEpisode2ReactionText(
    isBackfire ? 'backfire_ad' : 'resolved_praise',
    ctx,
    rng
  );
  rng = replyTxt.nextRng;

  const platform = inf.platforms[0] ?? 'X';
  const tier: SocialReachTier = inf.followersCount >= 8_000_000 ? 'viral' : 'ramai';
  const stRes = computeAudienceStanceMix({
    category: 'ontime_praise',
    platform,
    severity: 'medium',
    reachTier: tier,
    serviceHealth,
    hiredInfluencerId: inf.id,
    episodeShift: isBackfire ? -0.9 : 0.75,
    rngState: rng,
  });
  rng = stRes.nextRng;

  const reactor = isBackfire ? NETIZEN_PERSONAS_BY_ID.p02_mahasiswa : NETIZEN_PERSONAS_BY_ID.p07_genz;
  const newPost: SocialPost = {
    id: `camp_${Math.floor(state.simTimeSec)}_${inf.id}`,
    simTimeSec: state.simTimeSec,
    platform,
    kind: 'campaign',
    category: 'expansion_hype',
    severity: 'low',
    personaId: inf.id,
    handle: inf.handle,
    displayName: inf.displayName,
    region: 'Nasional',
    archetypeLabel: `${inf.archetypeLabel} · #ad`,
    avatarColor: inf.avatarColor,
    text: kolCopy.text,
    hashtags: [`#${state.company.code}`, '#PromosiKOL', '#ad'],
    entityRef: route ? { routeId: route.id, label: route.name } : undefined,
    contextMeta: { routeName: ctx.routeName, trainName: ctx.trainName },
    reachTier: tier,
    reachScore: stRes.reachScore,
    likes: stRes.likes,
    reposts: stRes.reposts,
    views: stRes.views,
    stanceMix: stRes.stanceMix,
    status: isBackfire ? 'backfired' : 'resolved',
    hiredInfluencerId: inf.id,
    cumulativeRepDelta: isBackfire ? assessment.estimatedBackfirePenalty : assessment.estimatedRepGain,
    replies: [
      {
        id: `crep_${Math.floor(state.simTimeSec)}`,
        authorId: reactor.id,
        handle: reactor.handle,
        displayName: reactor.displayName,
        badge: isBackfire ? 'Sindiran #ad' : reactor.archetypeLabel,
        stance: isBackfire ? 0 : 4,
        text: replyTxt.text,
        simTimeSec: state.simTimeSec + 180,
        likes: isBackfire ? 1_450 : 390,
      },
    ],
    unread: false,
  };

  const posts = pruneSocialPosts([newPost, ...prev.posts]);
  const influencerCooldowns = {
    ...prev.influencerCooldowns,
    [influencerId]: state.simTimeSec + inf.cooldownDays * 86400,
  };
  const routeDemandEffects = { ...prev.routeDemandEffects };
  let networkDemandEffect = prev.networkDemandEffect;

  if (isBackfire) {
    networkDemandEffect = {
      multiplierDelta: -0.04,
      expiresAtSimSec: state.simTimeSec + 24 * 3600,
      reason: `Kampanye #ad ${inf.handle} dirujak warga net`,
      sourcePostId: newPost.id,
    };
  } else if (route) {
    routeDemandEffects[route.id] = {
      multiplierDelta: inf.followersCount >= 8_000_000 ? 0.11 : 0.08,
      expiresAtSimSec: state.simTimeSec + 48 * 3600,
      reason: `Kampanye KOL ${inf.handle}`,
      sourcePostId: newPost.id,
    };
  } else {
    networkDemandEffect = {
      multiplierDelta: 0.06,
      expiresAtSimSec: state.simTimeSec + 36 * 3600,
      reason: `Kampanye brand ${inf.handle}`,
      sourcePostId: newPost.id,
    };
  }

  const repDelta = isBackfire ? assessment.estimatedBackfirePenalty : assessment.estimatedRepGain;

  return {
    social: {
      ...prev,
      posts,
      influencerCooldowns,
      routeDemandEffects,
      networkDemandEffect,
      backfireCount: isBackfire ? prev.backfireCount + 1 : prev.backfireCount,
      sentimentScore: recomputeSentimentScore(posts, prev.sentimentScore),
    },
    rngState: rng,
    repDelta,
    repReason: isBackfire
      ? `Kampanye #ad ${inf.handle} jadi bumerang (layanan masih lemah)`
      : `Kampanye KOL ${inf.handle} mendongkrak citra ${state.company.name}`,
    cashDelta: -inf.hireCostRp,
    outcome: isBackfire ? 'backfire' : 'success',
    message: isBackfire
      ? `Kampanye ${inf.displayName} backfire! Warga net menyindir #ad saat OTP belum prima (${repDelta.toFixed(1)} rep).`
      : `Kampanye ${inf.displayName} sukses viral positif (+${repDelta.toFixed(1)} rep & lonjakan penumpang)!`,
  };
}

export function markSocialPostsRead(state: GameState): SocialMediaState {
  const prev = ensureSocialState(state);
  if (!prev.posts.some((p) => p.unread)) return prev;
  return {
    ...prev,
    posts: prev.posts.map((p) => (p.unread ? { ...p, unread: false } : p)),
  };
}

export interface SocialDashboardSummary {
  sentimentScore: number;
  proPct: number;
  neutralPct: number;
  contraPct: number;
  openComplaints: number;
  ramaiComplaints: number;
  viralComplaints: number;
  unreadCount: number;
  estimatedDailyRepDelta: number;
  trendingHashtag: string;
  topPosts: SocialPost[];
}

export function getSocialSummary(state: GameState): SocialDashboardSummary {
  const social = ensureSocialState(state);
  const open = social.posts.filter(
    (p) => p.kind === 'complaint' && (p.status === 'open' || p.status === 'backfired')
  );
  const ramai = open.filter((p) => p.reachTier === 'ramai');
  const viral = open.filter((p) => p.reachTier === 'viral');
  const activeTurnaroundOrCampaign = social.posts.filter(
    (p) =>
      ((p.kind === 'campaign' && p.status !== 'backfired') ||
        (p.kind === 'complaint' &&
          p.status === 'resolved' &&
          (p.handledAction === 'prove_fix' || p.handledAction === 'hire_kol'))) &&
      state.simTimeSec - (p.handledAtSimSec ?? p.simTimeSec) <= 48 * 3600
  );

  const dailyDrag = -(ramai.length * 0.4 + viral.length * 1.5);
  const dailyBoost = activeTurnaroundOrCampaign.length > 0 && viral.length === 0 ? 0.45 : 0;
  const estimatedDailyRepDelta = Number(Math.max(-4.0, dailyDrag + dailyBoost).toFixed(2));

  const recent = social.posts.slice(0, 10);
  let neg = 0;
  let neu = 0;
  let pos = 0;
  if (recent.length > 0) {
    for (const p of recent) {
      neg += p.stanceMix.negative;
      neu += p.stanceMix.neutral;
      pos += p.stanceMix.positive;
    }
    neg /= recent.length;
    neu /= recent.length;
    pos /= recent.length;
  } else {
    pos = 0.55;
    neu = 0.3;
    neg = 0.15;
  }

  const proPct = Math.round(pos * 100);
  const contraPct = Math.round(neg * 100);
  const neutralPct = Math.max(0, 100 - proPct - contraPct);

  const sortedTop = [...social.posts].sort((a, b) => {
    const urg = (p: SocialPost) =>
      (p.kind === 'complaint' && (p.status === 'open' || p.status === 'backfired') ? 10 : 0) +
      (p.reachTier === 'viral' ? 5 : p.reachTier === 'ramai' ? 2 : 0);
    const diff = urg(b) - urg(a);
    return diff !== 0 ? diff : b.simTimeSec - a.simTimeSec;
  });

  const trendingHashtag =
    sortedTop[0]?.hashtags[0] ?? `#${state.company.code.replace(/[^A-Za-z0-9]/g, '') || 'Sepur'}`;

  return {
    sentimentScore: social.sentimentScore,
    proPct,
    neutralPct,
    contraPct,
    openComplaints: open.length,
    ramaiComplaints: ramai.length,
    viralComplaints: viral.length,
    unreadCount: social.posts.filter((p) => p.unread).length,
    estimatedDailyRepDelta,
    trendingHashtag,
    topPosts: sortedTop.slice(0, 3),
  };
}
