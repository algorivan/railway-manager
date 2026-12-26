import { describe, expect, it } from 'vitest';
import { evaluateRouteDynamicDemand } from './economy';
import {
  assignTrainsetToRouteAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  evaluateReputationFactors,
  handleSocialComplaintAction,
  launchKolCampaignAction,
  markSocialPostsReadAction,
} from './engine';
import { NETIZEN_INFLUENCERS, NETIZEN_PERSONAS } from './netizenCatalog';
import {
  computeAudienceStanceMix,
  estimateComplaintCompensationCost,
  evaluateInfluencerRisk,
  getSocialSummary,
  isComplaintRootCauseResolved,
  SOCIAL_EVAL_INTERVAL_SIM_SEC,
  stepSocialMediaSimulation,
} from './netizenEngine';
import { compactGameState, expandGameState } from './stateCompact';
import type { CompanyProfile, GameState } from './types';

const TEST_COMPANY: CompanyProfile = {
  name: 'PT Sepur Nusantara',
  code: 'PSN',
  primaryColor: '#005a9c',
  accentColor: '#f37021',
  tempoMode: 'realistic',
  startingHub: 'west',
  gameMode: 'sandbox',
  createdAtRealMs: 1_700_000_000_000,
};

function setupActiveOperationGame(withPowerCar = false): {
  state: GameState;
  trainId: string;
  routeId: string;
} {
  let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 99123);
  state = { ...state, tutorialStep: 'done', cash: 50_000_000_000 };
  state = buyTrainsetAction(state, {
    name: 'KA Argo Parahyangan',
    livery: 'modern',
    locoSpecId: 'CC206',
    carriageSpecIds: ['K1_EXEC', 'K1_EXEC', 'K1_EXEC', 'P_POWER'],
  });
  const trainId = Object.keys(state.trainsets)[0];
  state = createRouteAction(state, {
    name: 'Jakarta - Bandung',
    fromId: 'GMR',
    toId: 'BD',
    fares: { economy: 110_000, executive: 200_000, luxury: 420_000 },
  });
  const routeId = Object.keys(state.routes)[0];
  state = assignTrainsetToRouteAction(state, trainId, routeId);
  if (!withPowerCar) {
    // Simulate detached power car creating an active AC power deficit (-10 kW)
    state = {
      ...state,
      trainsets: {
        ...state.trainsets,
        [trainId]: {
          ...state.trainsets[trainId],
          carriageSpecIds: ['K1_EXEC', 'K1_EXEC', 'K1_EXEC'],
        },
      },
    };
  }
  return { state, trainId, routeId };
}

describe('WargaNet Offline Netizen Engine (Seheta/netizen Adaptation)', () => {
  it('defines 16 personas and 8 KOL influencers with complete follower overlap matrices', () => {
    expect(NETIZEN_PERSONAS).toHaveLength(16);
    expect(NETIZEN_INFLUENCERS).toHaveLength(8);

    const personaIds = NETIZEN_PERSONAS.map((p) => p.id);
    for (const p of NETIZEN_PERSONAS) {
      expect(p.weight).toBeGreaterThan(0);
      expect(p.postVolume).toBeGreaterThan(0);
      expect(p.primaryPlatforms.length).toBeGreaterThanOrEqual(1);
    }

    for (const inf of NETIZEN_INFLUENCERS) {
      expect(inf.hireCostRp).toBeGreaterThan(0);
      for (const pid of personaIds) {
        expect(inf.followers[pid]).toBeGreaterThanOrEqual(0);
        expect(inf.followers[pid]).toBeLessThanOrEqual(1);
      }
    }
  });

  it('computes deterministic two-round stance mix and responds to influencer exposure', () => {
    const baseA = computeAudienceStanceMix({
      category: 'major_delay',
      platform: 'X',
      severity: 'high',
      reachTier: 'ramai',
      serviceHealth: 0.65,
      organicInfluencerId: 'i_kol_politik',
      rngState: 4242,
    });
    const baseB = computeAudienceStanceMix({
      category: 'major_delay',
      platform: 'X',
      severity: 'high',
      reachTier: 'ramai',
      serviceHealth: 0.65,
      organicInfluencerId: 'i_kol_politik',
      rngState: 4242,
    });

    expect(baseA).toEqual(baseB);
    expect(baseA.stanceMix.negative + baseA.stanceMix.neutral + baseA.stanceMix.positive).toBeCloseTo(
      1,
      2
    );
    expect(baseA.stanceMix.negative).toBeGreaterThan(baseA.stanceMix.positive);

    const shifted = computeAudienceStanceMix({
      category: 'major_delay',
      platform: 'X',
      severity: 'high',
      reachTier: 'ramai',
      serviceHealth: 0.88,
      hiredInfluencerId: 'i_railfan',
      episodeShift: 0.9,
      rngState: 4242,
    });
    expect(shifted.stanceMix.positive).toBeGreaterThan(baseA.stanceMix.positive);
  });

  it('spawns authentic Indonesian complaint on AC power deficit and escalates Niche -> Ramai -> Viral with demand & rep impact', () => {
    const { state: init, routeId } = setupActiveOperationGame(false);
    const baselineDemand = evaluateRouteDynamicDemand(init, init.routes[routeId]).totalMultiplier;

    // Trigger periodic scan after 2 sim hours
    const t1 = init.simTimeSec + SOCIAL_EVAL_INTERVAL_SIM_SEC + 60;
    const step1 = stepSocialMediaSimulation(init, t1, init.rngState);
    expect(step1.social.posts.length).toBe(1);
    const post = step1.social.posts[0];
    expect(post.kind).toBe('complaint');
    expect(post.category).toBe('ac_deficit');
    expect(post.reachTier).toBe('niche');
    expect(post.text).toContain('KA Argo Parahyangan');
    expect(post.escalatesAtSimSec).toBeDefined();

    // Advance past first SLA -> Niche escalates to Ramai
    const state1: GameState = {
      ...init,
      simTimeSec: t1,
      social: step1.social,
      rngState: step1.rngState,
    };
    const t2 = (post.escalatesAtSimSec ?? t1) + 60;
    const step2 = stepSocialMediaSimulation(state1, t2, state1.rngState);
    const escalatedRamai = step2.social.posts.find((p) => p.id === post.id)!;
    expect(escalatedRamai.reachTier).toBe('ramai');
    expect(step2.repDelta).toBeLessThan(0);

    // Advance past second SLA -> Ramai escalates to Viral + hurts route demand + adds ReputationPanel factor
    const state2: GameState = {
      ...state1,
      simTimeSec: t2,
      social: step2.social,
      rngState: step2.rngState,
    };
    const t3 = (escalatedRamai.escalatesAtSimSec ?? t2) + 60;
    const step3 = stepSocialMediaSimulation(state2, t3, state2.rngState);
    const escalatedViral = step3.social.posts.find((p) => p.id === post.id)!;
    expect(escalatedViral.reachTier).toBe('viral');
    expect(step3.triggerWarningCue).toBe(true);
    expect(step3.repDelta).toBeLessThan(-1.5);
    expect(step3.newsAlerts.some((n) => n.severity === 'alert')).toBe(true);

    const viralState: GameState = {
      ...state2,
      simTimeSec: t3,
      social: step3.social,
      rngState: step3.rngState,
    };
    const viralDemand = evaluateRouteDynamicDemand(
      viralState,
      viralState.routes[routeId],
      undefined,
      t3
    ).totalMultiplier;
    expect(viralDemand).toBeLessThan(baselineDemand);

    const repCard = evaluateReputationFactors(viralState);
    expect(repCard.factors.some((f) => f.category === 'social' && f.impact === 'negative')).toBe(
      true
    );
  });

  it('backfires on template clarification when root cause is unfixed, blocks prove_fix until fixed, then rewards prove_fix', () => {
    const { state: init, trainId } = setupActiveOperationGame(false);
    const t1 = init.simTimeSec + SOCIAL_EVAL_INTERVAL_SIM_SEC + 60;
    const step1 = stepSocialMediaSimulation(init, t1, init.rngState);
    let state: GameState = {
      ...init,
      simTimeSec: t1,
      social: step1.social,
      rngState: step1.rngState,
    };
    const postId = state.social!.posts[0].id;

    // 1. prove_fix must be blocked while AC deficit still exists
    expect(isComplaintRootCauseResolved(state, state.social!.posts[0]).resolved).toBe(false);
    const blocked = handleSocialComplaintAction(state, postId, 'prove_fix');
    expect(blocked.outcome.outcome).toBe('blocked');

    // 2. Clarifying without fixing a high-severity AC deficit triggers 'template' backfire!
    const repBeforeClarify = state.reputation;
    const clarified = handleSocialComplaintAction(state, postId, 'clarify');
    expect(clarified.outcome.outcome).toBe('backfire');
    expect(clarified.state.reputation).toBeLessThan(repBeforeClarify);
    expect(clarified.state.social!.posts[0].status).toBe('backfired');

    // 3. Player actually adds a Power Car (P_POWER) to fix the AC deficit live!
    state = {
      ...clarified.state,
      trainsets: {
        ...clarified.state.trainsets,
        [trainId]: {
          ...clarified.state.trainsets[trainId],
          carriageSpecIds: [
            ...clarified.state.trainsets[trainId].carriageSpecIds,
            'P_POWER',
          ],
        },
      },
    };
    expect(isComplaintRootCauseResolved(state, state.social!.posts[0]).resolved).toBe(true);

    // 4. Now prove_fix succeeds with big reputation boost!
    const repBeforeFix = state.reputation;
    const proved = handleSocialComplaintAction(state, postId, 'prove_fix');
    expect(proved.outcome.outcome).toBe('success');
    expect(proved.state.reputation).toBeGreaterThan(repBeforeFix);
    expect(proved.state.social!.posts[0].status).toBe('resolved');
  });

  it('supports Service Recovery vouchers, KOL --hire risk/backfire & campaign, and lossless save compaction', () => {
    const { state: init, routeId } = setupActiveOperationGame(false);
    const t1 = init.simTimeSec + SOCIAL_EVAL_INTERVAL_SIM_SEC + 60;
    const step1 = stepSocialMediaSimulation(init, t1, init.rngState);
    const state: GameState = {
      ...init,
      simTimeSec: t1,
      social: step1.social,
      rngState: step1.rngState,
    };
    const post = state.social!.posts[0];

    // Service recovery deducts exact cost and logs todayCompensationCost
    const expectedCost = estimateComplaintCompensationCost(state, post);
    const comp = handleSocialComplaintAction(state, post.id, 'compensate');
    expect(comp.outcome.outcome).toBe('success');
    expect(comp.state.cash).toBe(state.cash - expectedCost);
    expect(comp.state.finance.todayCompensationCost).toBeGreaterThanOrEqual(expectedCost);
    expect(comp.state.social!.posts[0].status).toBe('resolved');

    // Risk assessment differentiates tone-deaf artist on unresolved crisis vs railfan on healthy ops
    const poorState: GameState = { ...state, otpPercent: 60, reputation: 35 };
    const artistRisk = evaluateInfluencerRisk(poorState, 'i_artis', post);
    const railfanRisk = evaluateInfluencerRisk(
      { ...comp.state, otpPercent: 95, reputation: 85 },
      'i_railfan'
    );
    expect(artistRisk.backfireChance).toBeGreaterThan(railfanRisk.backfireChance);
    expect(artistRisk.riskLevel).toBe('rawan');
    expect(railfanRisk.riskLevel).toBe('aman');

    // Proactive KOL campaign deducts fee, sets cooldown, and adds campaign post
    const healthyState: GameState = { ...comp.state, otpPercent: 95, reputation: 86 };
    const camp = launchKolCampaignAction(healthyState, 'i_railfan', routeId);
    expect(camp.outcome.outcome).not.toBe('blocked');
    expect(camp.state.cash).toBeLessThan(healthyState.cash);
    expect(camp.state.social!.posts[0].kind).toBe('campaign');
    expect(camp.state.social!.influencerCooldowns.i_railfan).toBeGreaterThan(
      healthyState.simTimeSec
    );

    // Mark posts read & verify lossless compactGameState / expandGameState roundtrip
    const readState = markSocialPostsReadAction(camp.state);
    expect(getSocialSummary(readState).unreadCount).toBe(0);
    const compacted = compactGameState(readState);
    const expanded = expandGameState(compacted);
    expect(expanded?.social?.posts.length).toBe(readState.social?.posts.length);
    expect(expanded?.social?.sentimentScore).toBe(readState.social?.sentimentScore);
  });
});
