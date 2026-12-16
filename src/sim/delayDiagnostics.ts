import type {
  DelayCauseCategory,
  DelayCauseRecord,
  GameState,
  Route,
  TrainDelayDiagnosis,
  Trainset,
} from './types';

export const DELAY_CAUSE_DEFAULT_LABELS: Record<DelayCauseCategory, string> = {
  crossing: 'Persilangan jalur tunggal',
  overtake: 'Penyusulan KA prioritas',
  headway: 'Antrean blok / headway',
  speed_limit: 'Batas kecepatan lintas & tikungan',
  tsr: 'TASPAT / pembatasan sementara',
  dwell_overcrowd: 'Naik-turun penumpang padat',
  late_departure: 'Berangkat terlambat dari awal',
  fuel: 'Tunggu pasokan BBM solar',
  hazard_blb: 'Hambatan jalur / BLB',
  crew: 'Kekurangan kru operasional',
  rescue_priority: 'Prioritas Kereta Penolong (NR)',
};

export function signalHoldReasonToDelayMeta(
  reason?: Trainset['signalHoldReason']
): { category: DelayCauseCategory; label: string } {
  switch (reason) {
    case 'crossing':
      return { category: 'crossing', label: DELAY_CAUSE_DEFAULT_LABELS.crossing };
    case 'overtake':
      return { category: 'overtake', label: DELAY_CAUSE_DEFAULT_LABELS.overtake };
    case 'headway':
    case 'block_occupied':
      return { category: 'headway', label: 'Antrean blok sinyal' };
    case 'platform_queue':
      return { category: 'headway', label: 'Antrean peron stasiun' };
    case 'blb_block':
      return { category: 'hazard_blb', label: 'Terhalang KA BLB di depan' };
    case 'hazard':
      return { category: 'hazard_blb', label: 'Hambatan / bencana jalur' };
    case 'rescue_priority':
      return { category: 'rescue_priority', label: DELAY_CAUSE_DEFAULT_LABELS.rescue_priority };
    default:
      return { category: 'headway', label: DELAY_CAUSE_DEFAULT_LABELS.headway };
  }
}

/**
 * Mutates/returns an updated list of delay causes for a trainset, merging records by category.
 */
export function recordDelayCause(
  existing: DelayCauseRecord[] | undefined,
  category: DelayCauseCategory,
  minutes: number,
  label?: string,
  detail?: string,
  stationCode?: string
): DelayCauseRecord[] {
  const list = existing ? existing.map((item) => ({ ...item })) : [];
  if (!Number.isFinite(minutes) || minutes <= 0) return list;
  const resolvedLabel = label || DELAY_CAUSE_DEFAULT_LABELS[category];
  const idx = list.findIndex((item) => item.category === category);
  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      minutes: Number((list[idx].minutes + minutes).toFixed(2)),
      label: resolvedLabel,
      detail: detail ?? list[idx].detail,
      stationCode: stationCode ?? list[idx].stationCode,
    };
  } else {
    list.push({
      category,
      minutes: Number(minutes.toFixed(2)),
      label: resolvedLabel,
      detail,
      stationCode,
    });
  }
  return list;
}

export interface DiagnoseTrainDelayInput {
  state: GameState;
  train: Trainset;
  route: Route | null;
  /** Live projected variance vs synchronized GAPEKA (positive = behind schedule, negative = ahead) */
  scheduleVarianceMin: number;
  /** True when the train is actively serving its trip (running, boarding, signal hold, fuel hold, or BLB) */
  isActiveOnTrip: boolean;
  activeSpeedLimitKind?: 'none' | 'mountain' | 'curve' | 'event_tsr';
  activeSpeedLimitLabel?: string | null;
  crewAdequate: boolean;
  locoMaxSpeedKmh: number;
  /** Scheduled crossing extra dwell (min) already encountered/planned on current leg */
  passedCrossingExtraMin?: number;
  /** Scheduled overtake extra dwell (min) already encountered/planned on current leg */
  passedOvertakeExtraMin?: number;
  /** Minutes by which the train departed its origin later than GAPEKA */
  departedLateMin?: number;
}

/**
 * Delay Cause Identification Engine:
 * - Synchronizes recorded incident/signal/speed delays with real-time GAPEKA schedule variance.
 * - Guarantees any behind-schedule train shows exact delay minutes and concrete root causes,
 *   even for legacy saves or cumulative slow-speed stretches where train.delayMin alone stayed 0.
 */
export function diagnoseTrainDelay(input: DiagnoseTrainDelayInput): TrainDelayDiagnosis {
  const {
    state,
    train,
    route,
    scheduleVarianceMin,
    isActiveOnTrip,
    activeSpeedLimitKind,
    activeSpeedLimitLabel,
    crewAdequate,
    locoMaxSpeedKmh,
    passedCrossingExtraMin = 0,
    passedOvertakeExtraMin = 0,
    departedLateMin = 0,
  } = input;

  const recordedDelayMin = Math.max(0, Math.round(train.delayMin ?? 0));
  const hasRecordedGenuineCauses = (train.delayCauses ?? []).some(
    (rec) => rec.category !== 'speed_limit' && rec.minutes >= 0.4
  );
  const rawVarianceLateMin = isActiveOnTrip ? Math.max(0, Math.round(scheduleVarianceMin)) : 0;
  // Standard 2-minute acceleration/braking tolerance when no abnormal incident or hold occurred
  const hasAnyDisruption =
    recordedDelayMin >= 1 ||
    hasRecordedGenuineCauses ||
    departedLateMin >= 1 ||
    passedCrossingExtraMin > 0 ||
    passedOvertakeExtraMin > 0 ||
    !crewAdequate ||
    activeSpeedLimitKind === 'event_tsr' ||
    train.status === 'breakdown' ||
    train.status === 'waiting_fuel' ||
    train.status === 'waiting_signal';
  const varianceLateMin = !hasAnyDisruption && rawVarianceLateMin <= 2 ? 0 : rawVarianceLateMin;
  const totalDelayMin = Math.max(recordedDelayMin, varianceLateMin);

  if (totalDelayMin < 1) {
    const earlyMin = isActiveOnTrip && scheduleVarianceMin <= -2 ? Math.abs(Math.round(scheduleVarianceMin)) : 0;
    return {
      totalDelayMin: 0,
      scheduleVarianceMin: Math.round(scheduleVarianceMin),
      isDelayed: false,
      statusLabel: earlyMin > 0 ? `Lebih Awal ${earlyMin} mnt` : 'Tepat Waktu',
      primaryCause: null,
      causes: [],
    };
  }

  // Start from recorded genuine causes accumulated during tickSimulation
  // (ignore legacy 'speed_limit' records since permanent track speed limits are baked into GAPEKA!)
  const causeMap = new Map<DelayCauseCategory, DelayCauseRecord>();
  for (const rec of train.delayCauses ?? []) {
    if (rec.category === 'speed_limit' || rec.minutes <= 0.15) continue;
    const prev = causeMap.get(rec.category);
    if (prev) {
      causeMap.set(rec.category, {
        ...prev,
        minutes: prev.minutes + rec.minutes,
        detail: rec.detail ?? prev.detail,
        stationCode: rec.stationCode ?? prev.stationCode,
      });
    } else {
      causeMap.set(rec.category, { ...rec });
    }
  }

  const addInferred = (
    category: DelayCauseCategory,
    min: number,
    label?: string,
    detail?: string,
    stationCode?: string
  ) => {
    if (min <= 0) return;
    const prev = causeMap.get(category);
    if (prev) {
      if (prev.minutes < min) {
        causeMap.set(category, {
          ...prev,
          minutes: min,
          label: label ?? prev.label,
          detail: detail ?? prev.detail,
          stationCode: stationCode ?? prev.stationCode,
        });
      }
      return;
    }
    causeMap.set(category, {
      category,
      minutes: min,
      label: label ?? DELAY_CAUSE_DEFAULT_LABELS[category],
      detail,
      stationCode,
    });
  };

  const sumAccounted = () =>
    Array.from(causeMap.values()).reduce((sum, item) => sum + item.minutes, 0);

  const curStationCode = state.stations[train.lastStationId]?.code ?? train.lastStationId;

  // Attribute any currently active incident/hold state if not yet represented
  if (train.status === 'breakdown') {
    const blbMin = Math.max(1, Math.round(train.delayMin ?? totalDelayMin));
    addInferred('hazard_blb', blbMin, 'Berhenti Luar Biasa (BLB)', train.blbSummary, curStationCode);
  }
  if (train.status === 'waiting_fuel') {
    const fuelMin = Math.max(1, Math.round(train.delayMin ?? totalDelayMin));
    addInferred('fuel', fuelMin, DELAY_CAUSE_DEFAULT_LABELS.fuel, 'Tangki lokomotif / depo kosong', curStationCode);
  }
  if (train.status === 'waiting_signal') {
    const meta = signalHoldReasonToDelayMeta(train.signalHoldReason);
    const sigMin = Math.max(1, Math.round(train.delayMin ?? totalDelayMin));
    addInferred(meta.category, sigMin, meta.label, train.signalBlockedByTrain, curStationCode);
  }

  // Attribute unaccounted schedule variance strictly to genuine operational disruptions (NEVER permanent track speed limits!)
  let residual = totalDelayMin - sumAccounted();

  if (residual >= 1 && departedLateMin >= 1) {
    const use = Math.min(residual, Math.round(departedLateMin));
    addInferred('late_departure', use, DELAY_CAUSE_DEFAULT_LABELS.late_departure);
    residual = totalDelayMin - sumAccounted();
  }

  if (residual >= 1 && passedCrossingExtraMin > 0) {
    const use = Math.min(residual, Math.round(passedCrossingExtraMin));
    addInferred('crossing', use, DELAY_CAUSE_DEFAULT_LABELS.crossing, 'Tambahan berhenti silang GAPEKA');
    residual = totalDelayMin - sumAccounted();
  }

  if (residual >= 1 && passedOvertakeExtraMin > 0) {
    const use = Math.min(residual, Math.round(passedOvertakeExtraMin));
    addInferred('overtake', use, DELAY_CAUSE_DEFAULT_LABELS.overtake, 'Menepi jalur belok untuk susul');
    residual = totalDelayMin - sumAccounted();
  }

  if (residual >= 1 && route) {
    const hasRouteTsr =
      activeSpeedLimitKind === 'event_tsr' ||
      (state.speedRestrictions ?? []).some(
        (sr) =>
          sr.expiresAtSimSec > state.simTimeSec &&
          sr.segmentIds.some((segId) => route.segmentIds.includes(segId))
      );
    if (hasRouteTsr) {
      const use = Math.max(1, Math.round(residual * 0.7));
      addInferred(
        'tsr',
        use,
        activeSpeedLimitLabel ? `TASPAT (${activeSpeedLimitLabel})` : DELAY_CAUSE_DEFAULT_LABELS.tsr
      );
      residual = totalDelayMin - sumAccounted();
    }
  }

  if (residual >= 1 && !crewAdequate) {
    const use = Math.max(1, Math.round(residual * 0.6));
    addInferred('crew', use, DELAY_CAUSE_DEFAULT_LABELS.crew, 'Kecepatan dibatasi -22%');
    residual = totalDelayMin - sumAccounted();
  }

  if (residual >= 1) {
    const isSlowLoco = locoMaxSpeedKmh < 100 && route
      ? route.segmentIds.some((sid) => {
          const seg = state.segments[sid];
          return Boolean(seg && seg.grade !== 'mountain' && seg.maxSpeedKmh > locoMaxSpeedKmh);
        })
      : false;
    const fallbackLabel = isSlowLoco
      ? `Kecepatan maksimum lokomotif (${locoMaxSpeedKmh} km/j)`
      : 'Antrean lintas & akumulasi perjalanan';
    const fallbackDetail = isSlowLoco
      ? 'Lokomotif lebih lambat dari kecepatan rancangan GAPEKA'
      : 'Akumulasi antrean petak, pengereman stasiun, atau jeda operasional';

    const existingHeadway = causeMap.get('headway');
    if (existingHeadway) {
      causeMap.set('headway', {
        ...existingHeadway,
        minutes: existingHeadway.minutes + residual,
      });
    } else {
      causeMap.set('headway', {
        category: 'headway',
        minutes: residual,
        label: fallbackLabel,
        detail: fallbackDetail,
      });
    }
  }

  // Round displayed cause minutes cleanly and sort largest first
  const causes = Array.from(causeMap.values())
    .map((c) => ({ ...c, minutes: Math.max(1, Math.round(c.minutes)) }))
    .sort((a, b) => b.minutes - a.minutes);

  return {
    totalDelayMin,
    scheduleVarianceMin: Math.round(scheduleVarianceMin),
    isDelayed: true,
    statusLabel: `Terlambat +${totalDelayMin} mnt`,
    primaryCause: causes[0] ?? null,
    causes,
  };
}
