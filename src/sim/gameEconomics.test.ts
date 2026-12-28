import { describe, expect, it } from 'vitest';
import {
  CAREER_MILESTONES,
} from './careerMissions';
import {
  CARRIAGE_GEN_ECONOMICS,
  FINANCIAL_CYCLE_DAYS,
  calculatePowerLawElasticity,
  computeConsistMetrics,
  computeDailyInfrastructureUpkeep,
  estimateSegmentBoarding,
  getConsistEconomicsProfile,
  getFareGougingReputationPenalty,
  getRecommendedFares,
} from './economy';
import {
  CORRIDOR_UNLOCK_COST_MULT,
  DOUBLE_TRACK_COST_MULT,
  buyFuelAction,
  buyTrainsetAction,
  computeNetworkFinancialAnalysis,
  createNewGame,
  createRouteAction,
  ensureBankingState,
  ensureGovCoopState,
  evaluateCreditProfile,
  evaluateGovContractForUi,
  getDoubleTrackUpgradeCost,
  getEarlyRepaymentCost,
  getInterCityCorridorBundles,
  repayLoanEarlyAction,
  signGovCoopContractAction,
  takeLoanAction,
  tickSimulation,
  updateRouteScheduleAction,
  assignTrainsetToRouteAction,
} from './engine';
import {
  GOV_BREACH_COOLDOWN_DAYS,
  getGovCorridorDemandMultiplier,
  getGovSegmentTacDiscountRatio,
} from './govContracts';
import { settleDailyBanking } from './banking';
import type { CompanyProfile, GameState } from './types';

const TEST_COMPANY: CompanyProfile = {
  name: 'PT Nusantara Rail',
  code: 'NRT',
  primaryColor: '#005a9c',
  accentColor: '#f37021',
  tempoMode: 'realistic',
  startingHub: 'west',
  gameMode: 'career',
  createdAtRealMs: 1_700_000_000_000,
};

function makeSandboxUnlocked(): GameState {
  const s = createNewGame({ ...TEST_COMPANY, gameMode: 'sandbox' });
  for (const seg of Object.values(s.segments)) seg.unlocked = true;
  for (const st of Object.values(s.stations)) st.unlocked = true;
  return { ...s, reputation: 75, otpPercent: 90, simTimeSec: 12 * 3600 };
}

describe('Balanced Tycoon Game Economics (Pillars 1–7)', () => {
  it('eliminates 6.5x per-segment ticket inflation and 21x F&B inflation on multi-segment corridors', () => {
    const base = makeSandboxUnlocked();
    let s = buyTrainsetAction(base, {
      name: 'KA Parahyangan Audit',
      livery: 'stainless',
      locoSpecId: 'CC203',
      carriageSpecIds: ['K1_GEN2', 'K1_GEN2', 'K1_GEN2', 'K1_GEN2', 'M1_DINING', 'P_POWER'],
    });
    const tid = Object.keys(s.trainsets)[0];
    s = createRouteAction(s, {
      name: 'KA GMR-BD',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    const rid = Object.keys(s.routes)[0];
    const route = s.routes[rid];
    const train = s.trainsets[tid];
    const metrics = computeConsistMetrics(train.locoSpecId, train.carriageSpecIds);
    const econ = getConsistEconomicsProfile(train.carriageSpecIds);

    let totalWeeklyTicket = 0;
    let totalWeeklyDiningUnits = 0;
    for (const segId of route.segmentIds) {
      const seg = s.segments[segId];
      const b = estimateSegmentBoarding(s, train, route, segId, seg.distanceKm);
      totalWeeklyTicket += b.ticketRevenue;
      totalWeeklyDiningUnits += b.diningUnitsSold;
    }

    // Max theoretical 1-way ticket rev at 100% LF * 1.18 max turnover * Gen2 yield * 7-day cycle
    const maxTheoreticalWeekly =
      metrics.executiveSeats *
      route.fares.executive *
      econ.yieldMult.executive *
      1.18 *
      FINANCIAL_CYCLE_DAYS;
    expect(totalWeeklyTicket).toBeGreaterThan(maxTheoreticalWeekly * 0.45);
    expect(totalWeeklyTicket).toBeLessThanOrEqual(maxTheoreticalWeekly * 1.05);

    // Physical dining units per trip must stay realistic (<= 2.2 items per seat, NOT 21!)
    const physicalUnitsPerSeat = totalWeeklyDiningUnits / FINANCIAL_CYCLE_DAYS / metrics.executiveSeats;
    expect(physicalUnitsPerSeat).toBeGreaterThan(0.15);
    expect(physicalUnitsPerSeat).toBeLessThan(2.2);
  });

  it('kills the 2.45x Executive & Luxury tariff gouging exploit with convex elasticity + rep penalty', () => {
    for (const cls of ['economy', 'executive', 'luxury'] as const) {
      const bench = 100_000;
      const revAt = (mult: number) => {
        const el = calculatePowerLawElasticity(bench * mult, bench, cls);
        const cap = cls === 'economy' ? 1.1 : 1.0;
        return mult * Math.min(cap, 0.88 * el);
      };
      const peakFair = Math.max(revAt(1.0), revAt(1.1), revAt(1.2));
      const revAtGouge20 = revAt(2.0);
      const revAtGouge24 = revAt(2.4);
      expect(revAtGouge20).toBeLessThan(peakFair * 0.65);
      expect(revAtGouge24).toBeLessThan(peakFair * 0.35);
      expect(getFareGougingReputationPenalty(bench * 1.0, bench, cls)).toBe(0);
      expect(getFareGougingReputationPenalty(bench * 1.8, bench, cls)).toBeGreaterThan(0.4);
    }
  });

  it('rewards R&D carriage generation upgrades monotonically (Gen 3 > Gen 2 > Gen 1) on intercity routes', () => {
    const evalConsistProfit = (loco: string, cars: string[], fromId: string, toId: string, pp: number) => {
      let s = makeSandboxUnlocked();
      s = buyTrainsetAction(s, { name: 'T', livery: 'stainless', locoSpecId: loco, carriageSpecIds: cars });
      const tid = Object.keys(s.trainsets)[0];
      s = createRouteAction(s, { name: 'R', fromId, toId, fares: getRecommendedFares(175) });
      const rid = Object.keys(s.routes)[0];
      const dist = s.routes[rid].totalDistanceKm;
      s.routes[rid] = { ...s.routes[rid], fares: getRecommendedFares(dist) };
      s = updateRouteScheduleAction(s, rid, {
        firstDepartureMin: 390,
        returnDepartureMin: 720,
        tripsPerDay: pp,
        headwayMin: 240,
        configured: true,
      });
      s = assignTrainsetToRouteAction(s, tid, rid);
      return computeNetworkFinancialAnalysis(s).routes[0];
    };

    const g1Eco = evalConsistProfit('CC201', ['K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'P_POWER'], 'GMR', 'BD', 2);
    const g2Eco = evalConsistProfit('CC203', ['K3_PREM', 'K3_PREM', 'K3_PREM', 'K3_PREM', 'K3_PREM', 'P_POWER'], 'GMR', 'BD', 2);
    const g3Eco = evalConsistProfit('CC203', ['K3_NEWGEN', 'K3_NEWGEN', 'K3_NEWGEN', 'K3_NEWGEN', 'K3_NEWGEN', 'P_POWER'], 'GMR', 'BD', 2);
    expect(g2Eco.estDailyProfit).toBeGreaterThan(g1Eco.estDailyProfit);
    expect(g3Eco.estDailyProfit).toBeGreaterThan(g2Eco.estDailyProfit);
    expect(CARRIAGE_GEN_ECONOMICS.K3_NEWGEN.yieldMult).toBeGreaterThan(CARRIAGE_GEN_ECONOMICS.K3_PREM.yieldMult);

    const g1Exc = evalConsistProfit('CC203', ['K1_GEN1', 'K1_GEN1', 'K1_GEN1', 'K1_GEN1', 'M1_DINING', 'P_POWER'], 'GMR', 'BD', 2);
    const g2Exc = evalConsistProfit('CC203', ['K1_GEN2', 'K1_GEN2', 'K1_GEN2', 'K1_GEN2', 'M1_DINING', 'P_POWER'], 'GMR', 'BD', 2);
    const g3Exc = evalConsistProfit('CC203', ['K1_EXEC', 'K1_EXEC', 'K1_EXEC', 'K1_EXEC', 'M1_DINING', 'P_POWER'], 'GMR', 'BD', 2);
    expect(g2Exc.estDailyProfit).toBeGreaterThan(g1Exc.estDailyProfit);
    expect(g3Exc.estDailyProfit).toBeGreaterThan(g2Exc.estDailyProfit);

    // Executive KPI sanity on realistic Starter West Hub (not all-Java upkeep loaded on 1 train!)
    let starter = createNewGame(TEST_COMPANY);
    starter = { ...starter, reputation: 75, otpPercent: 90, simTimeSec: 12 * 3600 };
    starter = buyTrainsetAction(starter, {
      name: 'KA Parahyangan Starter',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'P_POWER'],
    });
    const stTid = Object.keys(starter.trainsets)[0];
    starter = createRouteAction(starter, {
      name: 'KA GMR-BD',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
    const stRid = Object.keys(starter.routes)[0];
    starter = updateRouteScheduleAction(starter, stRid, {
      firstDepartureMin: 390,
      returnDepartureMin: 720,
      tripsPerDay: 2,
      headwayMin: 240,
      configured: true,
    });
    starter = assignTrainsetToRouteAction(starter, stTid, stRid);
    const starterRep = computeNetworkFinancialAnalysis(starter).routes[0];
    expect(starterRep.bopoPct).toBeGreaterThanOrEqual(35);
    expect(starterRep.bopoPct).toBeLessThanOrEqual(70);
    expect(starterRep.belfPct).toBeGreaterThan(20);
    expect(starterRep.raskRp).toBeGreaterThan(starterRep.caskRp);
    expect(starterRep.estPaybackDays).not.toBeNull();
  });

  it('enforces daily fixed infrastructure upkeep and creates genuine negative-cash risk on bad operations', () => {
    const career = createNewGame(TEST_COMPANY);
    const starterUpkeep = computeDailyInfrastructureUpkeep(career);
    expect(starterUpkeep.total).toBeGreaterThan(80_000_000);
    expect(starterUpkeep.total).toBeLessThan(180_000_000);

    const fullJava = makeSandboxUnlocked();
    const fullUpkeep = computeDailyInfrastructureUpkeep(fullJava);
    expect(fullUpkeep.total).toBeGreaterThan(800_000_000);

    // Running an overpriced route (1.9x fare -> tiny LF) loses money!
    let bad = makeSandboxUnlocked();
    bad = buyTrainsetAction(bad, {
      name: 'KA Salah Tarif',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'P_POWER'],
    });
    const tid = Object.keys(bad.trainsets)[0];
    const rec = getRecommendedFares(175);
    bad = createRouteAction(bad, {
      name: 'KA Terlalu Mahal',
      fromId: 'GMR',
      toId: 'BD',
      fares: {
        economy: Math.round(rec.economy * 1.9),
        executive: Math.round(rec.executive * 1.9),
        luxury: Math.round(rec.luxury * 1.9),
      },
    });
    const rid = Object.keys(bad.routes)[0];
    bad = assignTrainsetToRouteAction(bad, tid, rid);
    const analysis = computeNetworkFinancialAnalysis(bad);
    expect(analysis.estDailyProfit).toBeLessThan(0);
    expect(analysis.networkBopoPct).toBeGreaterThan(100);
  });

  it('supports Bank Credit lifecycle (KMK/KIA/Obligasi, declining balance, early payoff, overdraft & BUMN bailout)', () => {
    let s = createNewGame(TEST_COMPANY);
    s = buyTrainsetAction(s, {
      name: 'KA Aset 1',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'P_POWER'],
    });
    const prof = evaluateCreditProfile(s);
    expect(prof.creditLimit).toBeGreaterThanOrEqual(30_000_000_000);
    expect(['AAA', 'AA', 'A', 'BBB', 'BB', 'B']).toContain(prof.rating);

    const cashBefore = s.cash;
    s = takeLoanAction(s, 'kia', 20_000_000_000);
    expect(s.cash).toBe(cashBefore + 20_000_000_000);
    expect(ensureBankingState(s).loans).toHaveLength(1);

    // 1 day of declining-balance settlement deducts principal + interest cleanly
    const loan = ensureBankingState(s).loans[0];
    const settle1 = settleDailyBanking(ensureBankingState(s), s.cash, 2, 1);
    expect(settle1.principalPaid).toBe(loan.dailyPrincipalRp);
    expect(settle1.interestPaid).toBeGreaterThan(0);
    expect(settle1.banking.loans[0].remainingDays).toBe(loan.tenorDays - 1);

    // Early repayment clears loan and saves remaining future interest
    const repay = getEarlyRepaymentCost(loan);
    s = repayLoanEarlyAction(s, loan.id);
    expect(ensureBankingState(s).loans).toHaveLength(0);
    expect(s.cash).toBe(cashBefore + 20_000_000_000 - repay.totalCost);

    // Overdraft emergency fuel works down to -Rp 5M floor
    const nearZero = { ...s, cash: -1_000_000_000 };
    const refueled = buyFuelAction(nearZero, 5_000);
    expect(refueled.fuel.currentLiters).toBeGreaterThan(nearZero.fuel.currentLiters);
    expect(refueled.cash).toBeLessThan(nearZero.cash);

    // 3 consecutive days < -Rp 15M triggers automatic KemenBUMN anti-softlock restructuring!
    const deepDebt = settleDailyBanking(ensureBankingState(s), -20_000_000_000, 10, 3);
    expect(deepDebt.bailoutInjectedRp).toBeGreaterThan(0);
    expect(deepDebt.banking.bailoutCount).toBe(1);
    expect(deepDebt.repDelta).toBeLessThanOrEqual(-10);
  });

  it('rebalances macro faucets vs sinks (100 missions ~Rp 420M, 52 corridors ~Rp 203M, 121 double-tracks ~Rp 188M)', () => {
    const career = createNewGame(TEST_COMPANY);
    expect(career.cash).toBe(38_000_000_000);

    const missionSum = CAREER_MILESTONES.reduce((sum, m) => sum + m.rewardMoney, 0);
    expect(missionSum).toBeGreaterThanOrEqual(380_000_000_000);
    expect(missionSum).toBeLessThanOrEqual(450_000_000_000);

    const lockedCorridors = getInterCityCorridorBundles(career).filter((b) => !b.unlocked);
    const corridorSum = lockedCorridors.reduce((sum, b) => sum + b.totalUnlockCost, 0);
    expect(CORRIDOR_UNLOCK_COST_MULT).toBe(10);
    expect(corridorSum).toBeGreaterThanOrEqual(180_000_000_000);
    expect(corridorSum).toBeLessThanOrEqual(240_000_000_000);

    const singleSegs = Object.values(career.segments).filter((seg) => !seg.isDoubleTrack);
    const dtSum = singleSegs.reduce((sum, seg) => sum + getDoubleTrackUpgradeCost(career, seg), 0);
    expect(DOUBLE_TRACK_COST_MULT).toBe(5);
    expect(dtSum).toBeGreaterThanOrEqual(160_000_000_000);
    expect(dtSum).toBeLessThanOrEqual(220_000_000_000);
  });

  it('executes Ministry & Regional Government MoU lifecycle (co-funding, schemes, subsidies, & breach clawback)', () => {
    let s = createNewGame(TEST_COMPANY);

    // 1. Unconnected corridor (Banyuwangi) cannot be signed from West Hub start
    const farEval = evaluateGovContractForUi(s, 'GOV_JATIM_TAPALKUDA', 'high_cofund_strict')!;
    expect(farEval.canSign).toBe(false);

    // Tanpa surat penawaran yang berlaku, MoU tidak bisa ditandatangani
    expect(evaluateGovContractForUi(s, 'GOV_JABAR_GARUT', 'high_cofund_strict')!.canSign).toBe(false);
    s = {
      ...s,
      govCoop: {
        ...ensureGovCoopState(s),
        letterSeq: 1,
        letters: {
          GOV_JABAR_GARUT: {
            contractId: 'GOV_JABAR_GARUT',
            letterNo: '001/MoU/DISHUB-JABAR/TEST/H-001',
            status: 'open',
            issuedAtDay: 1,
            expiresAtDay: 6,
          },
        },
      },
    };

    // 2. Connected corridor (Pemprov Jabar: Bandung-Garut) offers Scheme A (65%) vs Scheme B (40%)
    const strictEval = evaluateGovContractForUi(s, 'GOV_JABAR_GARUT', 'high_cofund_strict')!;
    const flexEval = evaluateGovContractForUi(s, 'GOV_JABAR_GARUT', 'flexible_ops')!;
    expect(strictEval.canSign).toBe(true);
    expect(strictEval.quote.coFundPct).toBe(65);
    expect(flexEval.quote.coFundPct).toBe(40);
    expect(strictEval.quote.playerPaidUnlockRp).toBeLessThan(flexEval.quote.playerPaidUnlockRp);
    expect(flexEval.quote.maxEconomyFare).toBeGreaterThan(strictEval.quote.maxEconomyFare);

    // 3. Sign Scheme A -> unlocks SEG_BD_GRT & GRT immediately for 35% of full cost!
    const cashBefore = s.cash;
    s = signGovCoopContractAction(s, 'GOV_JABAR_GARUT', 'high_cofund_strict');
    expect(s.segments['SEG_BD_GRT'].unlocked).toBe(true);
    expect(s.stations['GRT'].unlocked).toBe(true);
    expect(s.cash).toBe(cashBefore - strictEval.quote.playerPaidUnlockRp);
    expect(ensureGovCoopState(s).contracts['GOV_JABAR_GARUT'].status).toBe('active');

    // 4. Active MoU delivers TAC discount (60%), upkeep subsidy savings, & regional demand boost (+25%)
    expect(getGovSegmentTacDiscountRatio(s, 'SEG_BD_GRT')).toBeCloseTo(0.6, 2);
    const upkeep = computeDailyInfrastructureUpkeep(s);
    expect(upkeep.govSubsidySavings).toBeGreaterThan(0);

    s = createRouteAction(s, {
      name: 'KA Garut Cibatuan',
      fromId: 'BD',
      toId: 'GRT',
      fares: { economy: 45_000, executive: 120_000, luxury: 280_000 },
    });
    const garutRoute = Object.values(s.routes)[0];
    expect(getGovCorridorDemandMultiplier(s, garutRoute, 'SEG_BD_GRT')).toBeCloseTo(1.25, 2);

    // 5. Failing activation deadline triggers breach clawback (110% of co-fund), rep drop, & 7-day freeze!
    const repBeforeBreach = s.reputation;
    const cashBeforeBreach = s.cash;
    // Advance 6 sim days without assigning any trainset to garutRoute
    const afterDeadline = tickSimulation(s, 6 * 86_400, Date.now(), false).state;
    const breached = ensureGovCoopState(afterDeadline).contracts['GOV_JABAR_GARUT'];
    expect(breached.status).toBe('breached');
    expect(ensureGovCoopState(afterDeadline).totalClawbackPaidRp).toBe(
      Math.round(strictEval.quote.coFundAmountRp * 1.1)
    );
    expect(afterDeadline.cash).toBeLessThan(cashBeforeBreach - strictEval.quote.clawbackAmountRp * 0.9);
    expect(afterDeadline.reputation).toBeLessThan(repBeforeBreach);
    expect(ensureGovCoopState(afterDeadline).breachCooldownUntilDay).toBeGreaterThanOrEqual(
      1 + GOV_BREACH_COOLDOWN_DAYS
    );
  });
});
