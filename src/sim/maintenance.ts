import { LOCO_CATALOG } from './javaData';
import type {
  GameState,
  MaintenanceFacility,
  MaintenanceKind,
  MaintenanceUrgency,
  PeriodicMaintenanceKind,
  Station,
  TrainMaintenanceState,
  Trainset,
} from './types';

export const SIM_DAY_SEC = 86_400;
export const SIM_MONTH_DAYS = 30;
export const SIM_MONTH_SEC = SIM_MONTH_DAYS * SIM_DAY_SEC;

/** Pemeriksaan Habis Dinas (Harian): maksimal setiap 800 km atau selesai perjalanan */
export const DAILY_CHECK_MAX_KM = 800;
export const DAILY_CHECK_COST_RP = 18_000_000;
export const DAILY_CHECK_MANUAL_DURATION_SEC = 25 * 60; // 25 sim min if run manually
export const DAILY_CHECK_MIN_TURNAROUND_MIN = 20;

/** Petak pegunungan (grade === 'mountain') menghitung beban jarak 1,25x lebih cepat */
export const MOUNTAIN_MAINT_KM_MULT = 1.25;

/** Siklus 12 langkah perawatan berkala (1 langkah = 1 bulan kalender atau 1x batas km/bln) */
export const PERIODIC_MAINTENANCE_CYCLE: readonly PeriodicMaintenanceKind[] = [
  'P1',
  'P1',
  'P3',
  'P1',
  'P1',
  'P6',
  'P1',
  'P1',
  'P3',
  'P1',
  'P1',
  'P12',
] as const;

export const PERIODIC_SERVICE_SPEC: Record<
  PeriodicMaintenanceKind,
  {
    label: string;
    shortLabel: string;
    costRp: number;
    durationSec: number;
    facility: MaintenanceFacility;
  }
> = {
  P1: {
    label: 'Perawatan Berkala P1 (1 Bln)',
    shortLabel: 'P1',
    costRp: 75_000_000,
    durationSec: 3 * 3600,
    facility: 'depot',
  },
  P3: {
    label: 'Perawatan Berkala P3 (3 Bln)',
    shortLabel: 'P3',
    costRp: 175_000_000,
    durationSec: 6 * 3600,
    facility: 'depot',
  },
  P6: {
    label: 'Perawatan Berkala P6 (6 Bln)',
    shortLabel: 'P6',
    costRp: 340_000_000,
    durationSec: 12 * 3600,
    facility: 'depot',
  },
  P12: {
    label: 'Perawatan Berkala P12 (12 Bln)',
    shortLabel: 'P12',
    costRp: 620_000_000,
    durationSec: 24 * 3600,
    facility: 'depot',
  },
};

export const PA_DURATION_SEC = 72 * 3600; // 3 hari sim di Balai Yasa
export const PA_COST_RATIO_OF_LOCO = 0.15; // 15% harga beli lokomotif (~Rp 720 jt - Rp 1,725 M)

export const DEFAULT_BALAI_YASA_SLOTS = 2;
export const MAX_BALAI_YASA_SLOT_LEVEL = 5;

export const URGENCY_RANK: Record<MaintenanceUrgency, number> = {
  ok: 0,
  upcoming: 1,
  due: 2,
  overdue: 3,
  critical: 4,
};

export interface MaintenanceTierSpec {
  kind: MaintenanceKind;
  label: string;
  shortLabel: string;
  costRp: number;
  durationSec: number;
  facility: MaintenanceFacility;
}

export interface DailyCheckStatus {
  kind: 'daily';
  label: string;
  kmUsed: number;
  kmLimit: number;
  tripsSinceCheck: number;
  ratio: number;
  urgency: MaintenanceUrgency;
}

export interface PeriodicCheckStatus {
  kind: PeriodicMaintenanceKind;
  label: string;
  cycleStep: number;
  kmUsed: number;
  kmLimit: number;
  daysElapsed: number;
  daysLimit: number;
  kmRatio: number;
  daysRatio: number;
  ratio: number;
  triggerReason: 'km' | 'calendar';
  urgency: MaintenanceUrgency;
}

export interface PaOverhaulStatus {
  kind: 'PA';
  label: string;
  kmUsed: number;
  kmLimit: number;
  daysElapsed: number;
  daysLimit: number;
  yearsLimit: number;
  kmRatio: number;
  daysRatio: number;
  ratio: number;
  triggerReason: 'km' | 'calendar';
  urgency: MaintenanceUrgency;
}

export interface TrainMaintenanceEvaluation {
  daily: DailyCheckStatus;
  periodic: PeriodicCheckStatus;
  pa: PaOverhaulStatus;
  overallUrgency: MaintenanceUrgency;
  worstRatio: number;
  worstKind: MaintenanceKind;
  /** Suggested maintenance tier when player clicks schedule service, or null if everything is fresh */
  recommendedKind: MaintenanceKind | null;
  needsAttention: boolean;
  isDueOrOverdue: boolean;
  isOverdue: boolean;
  isCritical: boolean;
  summaryLabel: string;
  /** Compatibility value for legacy condition readers (never decays daily; only drops on overdue/critical) */
  derivedConditionCompat: number;
}

export function getLocoMaintenanceLimits(locoSpecId: string): {
  periodicKmInterval: number;
  paIntervalYears: number;
  paIntervalDays: number;
  paIntervalKm: number;
  paCostRp: number;
} {
  const spec = LOCO_CATALOG[locoSpecId] ?? LOCO_CATALOG.CC201;
  const periodicKmInterval = spec.periodicKmInterval ?? 15_000;
  const paIntervalYears = spec.paIntervalYears ?? 2;
  const paIntervalKm = spec.paIntervalKm ?? 350_000;
  const paCostRp = Math.round((spec.purchasePrice ?? 4_800_000_000) * PA_COST_RATIO_OF_LOCO);
  return {
    periodicKmInterval,
    paIntervalYears,
    paIntervalDays: paIntervalYears * 360,
    paIntervalKm,
    paCostRp,
  };
}

export function getMaintenanceTierSpec(
  kind: MaintenanceKind,
  locoSpecId: string
): MaintenanceTierSpec {
  if (kind === 'daily') {
    return {
      kind: 'daily',
      label: 'Pemeriksaan Habis Dinas',
      shortLabel: 'Habis Dinas',
      costRp: DAILY_CHECK_COST_RP,
      durationSec: DAILY_CHECK_MANUAL_DURATION_SEC,
      facility: 'depot',
    };
  }
  if (kind === 'PA') {
    const limits = getLocoMaintenanceLimits(locoSpecId);
    return {
      kind: 'PA',
      label: 'Perawatan Akhir / Overhaul (PA)',
      shortLabel: 'PA Balai Yasa',
      costRp: limits.paCostRp,
      durationSec: PA_DURATION_SEC,
      facility: 'balai_yasa',
    };
  }
  const p = PERIODIC_SERVICE_SPEC[kind];
  return {
    kind,
    label: p.label,
    shortLabel: p.shortLabel,
    costRp: p.costRp,
    durationSec: p.durationSec,
    facility: p.facility,
  };
}

export function getBalaiYasaSlots(state: GameState): number {
  return state.fuel.balaiYasaSlots ?? DEFAULT_BALAI_YASA_SLOTS;
}

export function getBalaiYasaSlotLevel(state: GameState): number {
  return state.fuel.balaiYasaSlotLevel ?? 1;
}

export function getBalaiYasaUpgradeCost(state: GameState): number {
  return getBalaiYasaSlotLevel(state) * 1_650_000_000;
}

export function resolveBalaiYasaName(
  stationId: string,
  stations: Record<string, Station>,
  locoSpecId?: string
): string {
  // KRL EMU overhauls (PA) default to Balai Yasa Manggarai (authentic Indonesian KRL workshop!)
  if (locoSpecId && LOCO_CATALOG[locoSpecId]?.tractionType === 'electric_emu') {
    return 'Balai Yasa Manggarai';
  }
  const st = stations[stationId];
  if (!st) return 'Balai Yasa Yogyakarta';
  if (st.lng >= 111.3) return 'Balai Yasa Surabaya Gubeng';
  if (st.lng <= 108.1) return 'Balai Yasa Manggarai';
  return 'Balai Yasa Yogyakarta';
}

export function createInitialTrainMaintenance(simTimeSec: number): TrainMaintenanceState {
  return {
    dailyKmSinceCheck: 0,
    lastDailyCheckSimSec: simTimeSec,
    tripsSinceDailyCheck: 0,
    periodicCycleStep: 0,
    periodicEffectiveKm: 0,
    lastPeriodicCheckSimSec: simTimeSec,
    paEffectiveKm: 0,
    lastPaSimSec: simTimeSec,
    activeServiceKind: null,
    activeServiceFacility: null,
    activeBalaiYasaName: null,
    lastAlertKey: null,
  };
}

/**
 * Smooth migration for pre-3-tier saves: populates 3-tier maintenance counters
 * using current odometer / sim time without causing immediate overdue breakdowns.
 */
export function ensureTrainMaintenanceState(
  train: Trainset,
  simTimeSec: number
): TrainMaintenanceState {
  if (train.maintenance) {
    return train.maintenance;
  }
  const limits = getLocoMaintenanceLimits(train.locoSpecId);
  const totalKm = Math.max(0, train.totalKm ?? 0);
  const completedSteps = Math.floor(totalKm / limits.periodicKmInterval);
  const safePeriodicKm = Number(
    Math.min(limits.periodicKmInterval * 0.65, totalKm % limits.periodicKmInterval).toFixed(1)
  );
  const safePaKm = Number(Math.min(limits.paIntervalKm * 0.65, totalKm).toFixed(1));
  const inMaint = train.status === 'maintenance';
  return {
    dailyKmSinceCheck: 0,
    lastDailyCheckSimSec: simTimeSec,
    tripsSinceDailyCheck: 0,
    periodicCycleStep: completedSteps % PERIODIC_MAINTENANCE_CYCLE.length,
    periodicEffectiveKm: safePeriodicKm,
    lastPeriodicCheckSimSec: simTimeSec,
    paEffectiveKm: safePaKm,
    lastPaSimSec: simTimeSec,
    activeServiceKind: inMaint ? PERIODIC_MAINTENANCE_CYCLE[completedSteps % PERIODIC_MAINTENANCE_CYCLE.length] : null,
    activeServiceFacility: inMaint ? 'depot' : null,
    activeBalaiYasaName: null,
    lastAlertKey: null,
  };
}

export function classifyMaintenanceUrgency(ratio: number): MaintenanceUrgency {
  if (ratio >= 1.35) return 'critical';
  if (ratio >= 1.15) return 'overdue';
  if (ratio >= 1.0) return 'due';
  if (ratio >= 0.85) return 'upcoming';
  return 'ok';
}

export function evaluateTrainMaintenance(
  train: Trainset,
  simTimeSec: number
): TrainMaintenanceEvaluation {
  const m = ensureTrainMaintenanceState(train, simTimeSec);
  const limits = getLocoMaintenanceLimits(train.locoSpecId);

  // 1. Pemeriksaan Habis Dinas (maks 800 km)
  const dailyKm = Math.max(0, m.dailyKmSinceCheck);
  const dailyRatio = dailyKm / DAILY_CHECK_MAX_KM;
  const dailyUrgency = classifyMaintenanceUrgency(dailyRatio);
  const daily: DailyCheckStatus = {
    kind: 'daily',
    label: 'Habis Dinas',
    kmUsed: Number(dailyKm.toFixed(1)),
    kmLimit: DAILY_CHECK_MAX_KM,
    tripsSinceCheck: m.tripsSinceDailyCheck,
    ratio: dailyRatio,
    urgency: dailyUrgency,
  };

  // 2. Perawatan Berkala (P1, P3, P6, P12) — 30 hari kalender atau 15k-20k km (mana duluan)
  const cycleStep = ((m.periodicCycleStep % PERIODIC_MAINTENANCE_CYCLE.length) + PERIODIC_MAINTENANCE_CYCLE.length) % PERIODIC_MAINTENANCE_CYCLE.length;
  const nextPeriodicKind = PERIODIC_MAINTENANCE_CYCLE[cycleStep];
  const periodicKm = Math.max(0, m.periodicEffectiveKm);
  const periodicDays = Math.max(0, (simTimeSec - m.lastPeriodicCheckSimSec) / SIM_DAY_SEC);
  const periodicKmRatio = periodicKm / limits.periodicKmInterval;
  const periodicDaysRatio = periodicDays / SIM_MONTH_DAYS;
  const periodicRatio = Math.max(periodicKmRatio, periodicDaysRatio);
  const periodicUrgency = classifyMaintenanceUrgency(periodicRatio);
  const periodic: PeriodicCheckStatus = {
    kind: nextPeriodicKind,
    label: nextPeriodicKind,
    cycleStep,
    kmUsed: Number(periodicKm.toFixed(1)),
    kmLimit: limits.periodicKmInterval,
    daysElapsed: Number(periodicDays.toFixed(1)),
    daysLimit: SIM_MONTH_DAYS,
    kmRatio: periodicKmRatio,
    daysRatio: periodicDaysRatio,
    ratio: periodicRatio,
    triggerReason: periodicKmRatio >= periodicDaysRatio ? 'km' : 'calendar',
    urgency: periodicUrgency,
  };

  // 3. Perawatan Akhir / Overhaul (PA Balai Yasa) — 2 thn (4 thn CC 206) atau 350k-450k km (mana duluan)
  const paKm = Math.max(0, m.paEffectiveKm);
  const paDays = Math.max(0, (simTimeSec - m.lastPaSimSec) / SIM_DAY_SEC);
  const paKmRatio = paKm / limits.paIntervalKm;
  const paDaysRatio = paDays / limits.paIntervalDays;
  const paRatio = Math.max(paKmRatio, paDaysRatio);
  const paUrgency = classifyMaintenanceUrgency(paRatio);
  const pa: PaOverhaulStatus = {
    kind: 'PA',
    label: 'PA Balai Yasa',
    kmUsed: Number(paKm.toFixed(1)),
    kmLimit: limits.paIntervalKm,
    daysElapsed: Number(paDays.toFixed(1)),
    daysLimit: limits.paIntervalDays,
    yearsLimit: limits.paIntervalYears,
    kmRatio: paKmRatio,
    daysRatio: paDaysRatio,
    ratio: paRatio,
    triggerReason: paKmRatio >= paDaysRatio ? 'km' : 'calendar',
    urgency: paUrgency,
  };

  // Determine overall worst urgency & tier
  const entries: Array<{ kind: MaintenanceKind; ratio: number; urgency: MaintenanceUrgency; short: string }> = [
    { kind: 'PA', ratio: pa.ratio, urgency: pa.urgency, short: 'PA' },
    { kind: periodic.kind, ratio: periodic.ratio, urgency: periodic.urgency, short: periodic.kind },
    { kind: 'daily', ratio: daily.ratio, urgency: daily.urgency, short: 'Habis Dinas' },
  ];
  let worst = entries[0];
  for (const e of entries) {
    if (
      URGENCY_RANK[e.urgency] > URGENCY_RANK[worst.urgency] ||
      (URGENCY_RANK[e.urgency] === URGENCY_RANK[worst.urgency] && e.ratio > worst.ratio)
    ) {
      worst = e;
    }
  }

  // Pick recommended serviceable kind
  let recommendedKind: MaintenanceKind | null = null;
  if (pa.ratio >= 0.85) {
    recommendedKind = 'PA';
  } else if (periodic.ratio >= 0.85) {
    recommendedKind = periodic.kind;
  } else if (daily.ratio >= 0.85) {
    recommendedKind = 'daily';
  } else if (periodic.ratio >= 0.35) {
    recommendedKind = periodic.kind;
  } else if (daily.kmUsed >= 100) {
    recommendedKind = 'daily';
  }

  const overallUrgency = worst.urgency;
  const summaryLabel =
    overallUrgency === 'critical'
      ? `KRITIS ${worst.short.toUpperCase()}`
      : overallUrgency === 'overdue'
        ? `OVERDUE ${worst.short.toUpperCase()}`
        : overallUrgency === 'due'
          ? `JATUH TEMPO ${worst.short.toUpperCase()}`
          : overallUrgency === 'upcoming'
            ? `SEGERA ${worst.short.toUpperCase()}`
            : 'PRIMA';

  const derivedConditionCompat =
    train.status === 'breakdown'
      ? 0
      : overallUrgency === 'critical'
        ? 15
        : overallUrgency === 'overdue'
          ? 55
          : 100;

  return {
    daily,
    periodic,
    pa,
    overallUrgency,
    worstRatio: worst.ratio,
    worstKind: worst.kind,
    recommendedKind,
    needsAttention: overallUrgency !== 'ok',
    isDueOrOverdue:
      overallUrgency === 'due' || overallUrgency === 'overdue' || overallUrgency === 'critical',
    isOverdue: overallUrgency === 'overdue' || overallUrgency === 'critical',
    isCritical: overallUrgency === 'critical',
    summaryLabel,
    derivedConditionCompat,
  };
}

/**
 * Applies completion of a maintenance service tier to a train's maintenance state.
 */
export function applyMaintenanceCompletion(
  prev: TrainMaintenanceState,
  completedKind: MaintenanceKind,
  simTimeSec: number
): TrainMaintenanceState {
  if (completedKind === 'PA') {
    return {
      dailyKmSinceCheck: 0,
      lastDailyCheckSimSec: simTimeSec,
      tripsSinceDailyCheck: 0,
      periodicCycleStep: 0,
      periodicEffectiveKm: 0,
      lastPeriodicCheckSimSec: simTimeSec,
      paEffectiveKm: 0,
      lastPaSimSec: simTimeSec,
      activeServiceKind: null,
      activeServiceFacility: null,
      activeBalaiYasaName: null,
      lastAlertKey: null,
    };
  }
  if (completedKind === 'daily') {
    return {
      ...prev,
      dailyKmSinceCheck: 0,
      lastDailyCheckSimSec: simTimeSec,
      tripsSinceDailyCheck: 0,
      activeServiceKind: null,
      activeServiceFacility: null,
      activeBalaiYasaName: null,
      lastAlertKey: null,
    };
  }
  // Periodic (P1 / P3 / P6 / P12) also covers daily check
  return {
    ...prev,
    dailyKmSinceCheck: 0,
    lastDailyCheckSimSec: simTimeSec,
    tripsSinceDailyCheck: 0,
    periodicCycleStep: (prev.periodicCycleStep + 1) % PERIODIC_MAINTENANCE_CYCLE.length,
    periodicEffectiveKm: 0,
    lastPeriodicCheckSimSec: simTimeSec,
    activeServiceKind: null,
    activeServiceFacility: null,
    activeBalaiYasaName: null,
    lastAlertKey: null,
  };
}

/**
 * Computes amortized realistic maintenance cost per route segment for Route Profitability estimates.
 */
export function estimateSegmentMaintenanceCostRp(
  locoSpecId: string,
  segDistanceKm: number,
  isMountain: boolean
): number {
  const limits = getLocoMaintenanceLimits(locoSpecId);
  const effKm = segDistanceKm * (isMountain ? MOUNTAIN_MAINT_KM_MULT : 1.0);
  // 12-step average periodic cost: (8*75 + 2*175 + 1*340 + 1*620) / 12 = 159.17 jt per periodic interval
  const avgPeriodicStepCost = (8 * 75_000_000 + 2 * 175_000_000 + 340_000_000 + 620_000_000) / 12;
  const dailyAmortized = (segDistanceKm / DAILY_CHECK_MAX_KM) * DAILY_CHECK_COST_RP;
  const periodicAmortized = (effKm / limits.periodicKmInterval) * avgPeriodicStepCost;
  const paAmortized = (effKm / limits.paIntervalKm) * limits.paCostRp;
  return dailyAmortized + periodicAmortized + paAmortized;
}

export function formatMaintenanceRemaining(
  kind: 'daily' | 'periodic' | 'pa',
  evalResult: TrainMaintenanceEvaluation
): string {
  if (kind === 'daily') {
    const remKm = Math.round(evalResult.daily.kmLimit - evalResult.daily.kmUsed);
    if (remKm < 0) return `Lewat ${Math.abs(remKm).toLocaleString('id-ID')} km`;
    return `${Math.round(evalResult.daily.kmUsed).toLocaleString('id-ID')} / ${evalResult.daily.kmLimit.toLocaleString('id-ID')} km`;
  }
  if (kind === 'periodic') {
    const p = evalResult.periodic;
    const kmStr = `${Math.round(p.kmUsed).toLocaleString('id-ID')}/${(p.kmLimit / 1000).toFixed(1).replace('.0', '')}k km`;
    const dayStr = `${Math.floor(p.daysElapsed)}/${p.daysLimit} hr`;
    return `${kmStr} · ${dayStr}`;
  }
  const pa = evalResult.pa;
  const kmStr = `${(pa.kmUsed / 1000).toFixed(1)}k/${Math.round(pa.kmLimit / 1000)}k km`;
  const dayStr = `${Math.floor(pa.daysElapsed)}/${pa.daysLimit} hr (${pa.yearsLimit} thn)`;
  return `${kmStr} · ${dayStr}`;
}
