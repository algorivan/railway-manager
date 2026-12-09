import { CARRIAGE_CATALOG, LOCO_CATALOG } from './javaData';
import type {
  ActiveLoan,
  BankingState,
  CreditRating,
  GameState,
  LoanProductId,
} from './types';

export const MAX_ACTIVE_LOANS = 3;
export const OVERDRAFT_DAILY_INTEREST_PCT = 1.5; // 1.5% per sim-day on negative cash balance
export const OVERDRAFT_DAILY_REP_PENALTY = 1.5;
export const EMERGENCY_FUEL_OVERDRAFT_FLOOR_RP = -5_000_000_000; // Allow emergency fuel/NR down to -Rp 5 M
export const BAILOUT_TRIGGER_CASH_RP = -15_000_000_000;
export const BAILOUT_TRIGGER_DAYS = 3;
export const BAILOUT_TARGET_CASH_RP = 5_000_000_000;
export const EARLY_REPAY_ADMIN_FEE_PCT = 1.0;

export interface LoanProductSpec {
  id: LoanProductId;
  code: string;
  title: string;
  subtitle: string;
  principalOptionsRp: number[];
  tenorDays: number;
  /** Base daily declining-balance interest rate in % (adjusted by credit rating spread) */
  baseDailyRatePct: number;
  minReputation: number;
  minTrainsets: number;
  repDeltaOnTake: number;
  /** Emergency bridge loan ignores regular credit limit headroom */
  bypassesCreditLimit?: boolean;
}

export const LOAN_PRODUCTS: readonly LoanProductSpec[] = [
  {
    id: 'kmk',
    code: 'KMK',
    title: 'Kredit Modal Kerja',
    subtitle: 'Likuiditas BBM, perawatan berkala, atau penutup kas defisit',
    principalOptionsRp: [8_000_000_000, 15_000_000_000],
    tenorDays: 14,
    baseDailyRatePct: 1.1,
    minReputation: 0,
    minTrainsets: 0,
    repDeltaOnTake: 0,
  },
  {
    id: 'kia',
    code: 'KIA',
    title: 'Kredit Investasi Armada',
    subtitle: 'Leverage modal ekspansi lokomotif & rangkaian baru',
    principalOptionsRp: [20_000_000_000, 35_000_000_000],
    tenorDays: 30,
    baseDailyRatePct: 0.85,
    minReputation: 45,
    minTrainsets: 1,
    repDeltaOnTake: 0,
  },
  {
    id: 'obligasi_prasarana',
    code: 'OBL',
    title: 'Obligasi Prasarana KAI',
    subtitle: 'Tenor panjang untuk pembukaan koridor, jalur ganda & R&D',
    principalOptionsRp: [45_000_000_000, 75_000_000_000],
    tenorDays: 45,
    baseDailyRatePct: 0.7,
    minReputation: 65,
    minTrainsets: 3,
    repDeltaOnTake: 0,
  },
  {
    id: 'talangan_darurat',
    code: 'TLG',
    title: 'Dana Talangan Darurat',
    subtitle: 'Pencairan cepat tanpa batas aset saat krisis kas',
    principalOptionsRp: [10_000_000_000],
    tenorDays: 10,
    baseDailyRatePct: 1.8,
    minReputation: 0,
    minTrainsets: 0,
    repDeltaOnTake: -2,
    bypassesCreditLimit: true,
  },
] as const;

export const LOAN_PRODUCT_BY_ID: Record<LoanProductId, LoanProductSpec> = Object.fromEntries(
  LOAN_PRODUCTS.map((p) => [p.id, p])
) as Record<LoanProductId, LoanProductSpec>;

export function createInitialBankingState(): BankingState {
  return {
    loans: [],
    totalInterestPaidLifetime: 0,
    totalOverdraftFeesLifetime: 0,
    consecutiveNegativeCashDays: 0,
    bailoutCount: 0,
  };
}

export function ensureBankingState(state: Pick<GameState, 'banking'>): BankingState {
  const b = state.banking;
  if (!b) return createInitialBankingState();
  return {
    loans: Array.isArray(b.loans) ? b.loans.map((l) => ({ ...l })) : [],
    totalInterestPaidLifetime: b.totalInterestPaidLifetime ?? 0,
    totalOverdraftFeesLifetime: b.totalOverdraftFeesLifetime ?? 0,
    consecutiveNegativeCashDays: b.consecutiveNegativeCashDays ?? 0,
    bailoutCount: b.bailoutCount ?? 0,
  };
}

/** Computes total replacement value of active trainsets + depot inventory rolling stock */
export function computeFleetAssetValue(state: Pick<GameState, 'trainsets' | 'depotInventory'>): number {
  let total = 0;
  for (const ts of Object.values(state.trainsets)) {
    total += LOCO_CATALOG[ts.locoSpecId]?.purchasePrice ?? 4_800_000_000;
    for (const cid of ts.carriageSpecIds) {
      total += CARRIAGE_CATALOG[cid]?.purchasePrice ?? 1_250_000_000;
    }
  }
  const inv = state.depotInventory;
  if (inv) {
    for (const [locoId, qty] of Object.entries(inv.locomotives ?? {})) {
      total += (LOCO_CATALOG[locoId]?.purchasePrice ?? 4_800_000_000) * Math.max(0, qty);
    }
    for (const [cid, qty] of Object.entries(inv.carriages ?? {})) {
      total += (CARRIAGE_CATALOG[cid]?.purchasePrice ?? 1_250_000_000) * Math.max(0, qty);
    }
  }
  return Math.round(total);
}

export interface CreditProfile {
  rating: CreditRating;
  score: number; // 0..100
  fleetAssetValue: number;
  creditLimit: number;
  totalDebt: number;
  availableCredit: number;
  dailyDebtServiceRp: number;
  debtToAssetPct: number;
  /** Additive spread in percentage points applied to base daily rate */
  rateSpreadPct: number;
  activeLoanCount: number;
  maxActiveLoans: number;
  isInOverdraft: boolean;
}

export function evaluateCreditProfile(
  state: Pick<
    GameState,
    'cash' | 'reputation' | 'otpPercent' | 'trainsets' | 'depotInventory' | 'banking' | 'govCoop'
  >
): CreditProfile {
  const banking = ensureBankingState(state);
  const fleetAssetValue = computeFleetAssetValue(state);
  const totalDebt = banking.loans.reduce((s, l) => s + Math.max(0, l.principalRemaining), 0);
  const dailyDebtServiceRp = banking.loans.reduce((s, l) => {
    const interest = Math.round(l.principalRemaining * (l.dailyRatePct / 100));
    const principal = Math.min(l.principalRemaining, l.dailyPrincipalRp);
    return s + principal + interest;
  }, 0);

  const assetBase = Math.max(25_000_000_000, fleetAssetValue + Math.max(0, state.cash));
  const debtToAssetPct = Math.round((totalDebt / assetBase) * 100);

  const rawLimit =
    25_000_000_000 +
    fleetAssetValue * 0.45 +
    (state.reputation - 50) * 500_000_000 -
    banking.bailoutCount * 8_000_000_000;
  const creditLimit = Math.round(
    Math.max(20_000_000_000, Math.min(250_000_000_000, rawLimit)) / 1_000_000_000
  ) * 1_000_000_000;
  const availableCredit = Math.max(0, creditLimit - totalDebt);

  const isInOverdraft = state.cash < 0;
  const govBreachPenalty = (state.govCoop?.totalClawbackPaidRp ?? 0) > 0 ? 8 : 0;
  let score =
    state.reputation * 0.55 +
    state.otpPercent * 0.35 +
    Math.max(-25, 15 - debtToAssetPct * 0.35) -
    (isInOverdraft ? 14 : 0) -
    banking.consecutiveNegativeCashDays * 4 -
    banking.bailoutCount * 15 -
    govBreachPenalty;
  score = Math.max(5, Math.min(100, Math.round(score)));

  let rating: CreditRating;
  let rateSpreadPct: number;
  if (score >= 86) {
    rating = 'AAA';
    rateSpreadPct = -0.15;
  } else if (score >= 76) {
    rating = 'AA';
    rateSpreadPct = -0.08;
  } else if (score >= 66) {
    rating = 'A';
    rateSpreadPct = 0.0;
  } else if (score >= 54) {
    rating = 'BBB';
    rateSpreadPct = 0.08;
  } else if (score >= 42) {
    rating = 'BB';
    rateSpreadPct = 0.18;
  } else {
    rating = 'B';
    rateSpreadPct = 0.3;
  }

  return {
    rating,
    score,
    fleetAssetValue,
    creditLimit,
    totalDebt,
    availableCredit,
    dailyDebtServiceRp,
    debtToAssetPct,
    rateSpreadPct,
    activeLoanCount: banking.loans.length,
    maxActiveLoans: MAX_ACTIVE_LOANS,
    isInOverdraft,
  };
}

export interface LoanQuote {
  ok: boolean;
  reason?: string;
  product: LoanProductSpec;
  principalRp: number;
  effectiveDailyRatePct: number;
  dailyPrincipalRp: number;
  day1InterestRp: number;
  day1InstallmentRp: number;
  estTotalInterestRp: number;
  estEffectiveTotalPct: number;
}

export function quoteLoanProduct(
  state: Pick<
    GameState,
    'cash' | 'reputation' | 'otpPercent' | 'trainsets' | 'depotInventory' | 'banking' | 'govCoop'
  >,
  productId: LoanProductId,
  principalRp?: number
): LoanQuote {
  const product = LOAN_PRODUCT_BY_ID[productId];
  const amount = principalRp ?? product.principalOptionsRp[0];
  const profile = evaluateCreditProfile(state);
  const effectiveDailyRatePct = Number(
    Math.max(0.35, product.baseDailyRatePct + profile.rateSpreadPct).toFixed(2)
  );
  const dailyPrincipalRp = Math.ceil(amount / product.tenorDays);
  const day1InterestRp = Math.round(amount * (effectiveDailyRatePct / 100));
  // Exact declining-balance sum of arithmetic progression: P * r * (N + 1) / 2
  const estTotalInterestRp = Math.round(
    amount * (effectiveDailyRatePct / 100) * ((product.tenorDays + 1) / 2)
  );
  const estEffectiveTotalPct = Number(((estTotalInterestRp / Math.max(1, amount)) * 100).toFixed(1));

  const trainCount = Object.keys(state.trainsets).length;
  let ok = true;
  let reason: string | undefined;

  if (!product.principalOptionsRp.includes(amount)) {
    ok = false;
    reason = 'Nominal pinjaman tidak tersedia';
  } else if (profile.activeLoanCount >= MAX_ACTIVE_LOANS && !product.bypassesCreditLimit) {
    ok = false;
    reason = `Maksimal ${MAX_ACTIVE_LOANS} fasilitas pinjaman aktif`;
  } else if (profile.activeLoanCount >= MAX_ACTIVE_LOANS + 1) {
    ok = false;
    reason = 'Terlalu banyak fasilitas kredit aktif';
  } else if (state.reputation < product.minReputation) {
    ok = false;
    reason = `Butuh Reputasi ≥ ${product.minReputation}%`;
  } else if (trainCount < product.minTrainsets) {
    ok = false;
    reason = `Butuh min. ${product.minTrainsets} armada aktif`;
  } else if (!product.bypassesCreditLimit && amount > profile.availableCredit) {
    ok = false;
    reason = `Melebihi sisa limit kredit`;
  }

  return {
    ok,
    reason,
    product,
    principalRp: amount,
    effectiveDailyRatePct,
    dailyPrincipalRp,
    day1InterestRp,
    day1InstallmentRp: dailyPrincipalRp + day1InterestRp,
    estTotalInterestRp,
    estEffectiveTotalPct,
  };
}

export function getEarlyRepaymentCost(loan: ActiveLoan): {
  principal: number;
  adminFee: number;
  totalCost: number;
} {
  const principal = Math.max(0, Math.round(loan.principalRemaining));
  const adminFee = Math.round(principal * (EARLY_REPAY_ADMIN_FEE_PCT / 100));
  return { principal, adminFee, totalCost: principal + adminFee };
}

export interface DailyBankingSettlementResult {
  banking: BankingState;
  principalPaid: number;
  interestPaid: number;
  overdraftInterestPaid: number;
  repDelta: number;
  completedLoanTitles: string[];
  bailoutInjectedRp: number;
}

/**
 * Settles declining-balance loan installments, negative-cash overdraft interest,
 * and automatic BUMN anti-softlock restructuring across `daysPassed` sim days.
 */
export function settleDailyBanking(
  prevBanking: BankingState,
  currentCashAfterOpex: number,
  currentDay: number,
  daysPassed: number
): DailyBankingSettlementResult {
  let loans = prevBanking.loans.map((l) => ({ ...l }));
  let totalInterestPaidLifetime = prevBanking.totalInterestPaidLifetime;
  let totalOverdraftFeesLifetime = prevBanking.totalOverdraftFeesLifetime;
  let consecutiveNegativeCashDays = prevBanking.consecutiveNegativeCashDays;
  let bailoutCount = prevBanking.bailoutCount;

  let simCash = currentCashAfterOpex;
  let principalPaid = 0;
  let interestPaid = 0;
  let overdraftInterestPaid = 0;
  let repDelta = 0;
  const completedLoanTitles: string[] = [];
  let bailoutInjectedRp = 0;

  const steps = Math.max(1, Math.min(30, daysPassed));
  for (let d = 0; d < steps; d++) {
    const nextLoans: ActiveLoan[] = [];
    for (const loan of loans) {
      if (loan.principalRemaining <= 0 || loan.remainingDays <= 0) continue;
      const dayInterest = Math.round(loan.principalRemaining * (loan.dailyRatePct / 100));
      const dayPrincipal =
        loan.remainingDays <= 1
          ? loan.principalRemaining
          : Math.min(loan.principalRemaining, loan.dailyPrincipalRp);
      loan.principalRemaining = Math.max(0, loan.principalRemaining - dayPrincipal);
      loan.remainingDays = Math.max(0, loan.remainingDays - 1);
      loan.totalInterestPaid += dayInterest;

      principalPaid += dayPrincipal;
      interestPaid += dayInterest;
      totalInterestPaidLifetime += dayInterest;
      simCash -= dayPrincipal + dayInterest;

      if (loan.principalRemaining <= 0 || loan.remainingDays <= 0) {
        completedLoanTitles.push(loan.title);
      } else {
        nextLoans.push(loan);
      }
    }
    loans = nextLoans;

    if (simCash < 0) {
      consecutiveNegativeCashDays += 1;
      const odFee = Math.round(Math.abs(simCash) * (OVERDRAFT_DAILY_INTEREST_PCT / 100));
      overdraftInterestPaid += odFee;
      totalOverdraftFeesLifetime += odFee;
      simCash -= odFee;
      repDelta -= OVERDRAFT_DAILY_REP_PENALTY;

      // Anti-softlock safeguard: BUMN emergency restructuring if cash stays < -Rp 15M for 3+ days
      if (
        simCash <= BAILOUT_TRIGGER_CASH_RP &&
        consecutiveNegativeCashDays >= BAILOUT_TRIGGER_DAYS
      ) {
        const needed = Math.ceil((BAILOUT_TARGET_CASH_RP - simCash) / 1_000_000_000) * 1_000_000_000;
        const tenorDays = 20;
        const bailoutLoan: ActiveLoan = {
          id: `LOAN_BUMN_${currentDay}_${bailoutCount + 1}`,
          productId: 'talangan_darurat',
          title: `Restrukturisasi KemenBUMN #${bailoutCount + 1}`,
          principalOriginal: needed,
          principalRemaining: needed,
          dailyRatePct: 1.4,
          tenorDays,
          remainingDays: tenorDays,
          dailyPrincipalRp: Math.ceil(needed / tenorDays),
          takenAtDay: currentDay,
          totalInterestPaid: 0,
          isBailout: true,
        };
        loans.push(bailoutLoan);
        simCash += needed;
        bailoutInjectedRp += needed;
        bailoutCount += 1;
        consecutiveNegativeCashDays = 0;
        repDelta -= 10;
      }
    } else {
      consecutiveNegativeCashDays = 0;
    }
  }

  return {
    banking: {
      loans,
      totalInterestPaidLifetime,
      totalOverdraftFeesLifetime,
      consecutiveNegativeCashDays,
      bailoutCount,
    },
    principalPaid,
    interestPaid,
    overdraftInterestPaid,
    repDelta: Number(repDelta.toFixed(2)),
    completedLoanTitles,
    bailoutInjectedRp,
  };
}
