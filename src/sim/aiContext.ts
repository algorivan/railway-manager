import { getOpenGovMouLetters } from './govMou';
import { getCampaignGoal } from './campaignGoals';
import { CAREER_MILESTONES } from './careerMissions';
import {
  computeConsistMetrics,
  computeDailyInfrastructureUpkeep,
  getDailyStaffPayroll,
  getRequiredStaff,
} from './economy';
import { computeTrainLiveTelemetry, formatSimClock } from './engine';
import { getMarketRecommendedFares } from './fareMarket';
import { LOCO_CATALOG } from './javaData';
import { evaluateTrainMaintenance, URGENCY_RANK } from './maintenance';
import {
  RESEARCH_NODE_MAP,
  canUnlockResearchNode,
  getResearchState,
} from './researchTree';
import type { GameState, MaintenanceUrgency, RouteFares, TrainStatus } from './types';

export interface AiUiFocusContext {
  activePanel: string | null;
  selectedTrainId: string | null;
  selectedStationId: string | null;
  selectedSegmentId: string | null;
}

export interface AiAlertItem {
  severity: 'critical' | 'warn' | 'info';
  kind:
    | 'breakdown'
    | 'fuel'
    | 'delay'
    | 'maintenance'
    | 'hazard'
    | 'taspat'
    | 'accident_comp'
    | 'cash'
    | 'crew';
  entityId?: string;
  summary: string;
}

export interface AiRouteSummary {
  id: string;
  name: string;
  origin: string;
  destination: string;
  distanceKm: number;
  tripsPerDay: number;
  turnaroundMin: number;
  activeTrains: number;
  fares: RouteFares;
  marketFares: RouteFares;
  loadFactorPct: number | null;
  todayRevenueRp: number;
  todayDirectCostRp: number;
  todayNetRp: number;
  psoContractId: string | null;
}

export interface AiTrainSummary {
  id: string;
  code: string;
  name: string;
  loco: string;
  status: TrainStatus;
  location: string;
  routeId: string | null;
  routeName: string | null;
  delayMin: number;
  delayCause: string | null;
  fuelPct: number;
  maintUrgency: MaintenanceUrgency;
  nextMaintKind: string | null;
  seats: number;
  hasDining: boolean;
  blbSummary?: string;
}

export interface AiGameSnapshot {
  commuter?: { id: string; origin: string; destination: string; units: number; roundTrips: number; arrivals: number; occupancyPct: number; paused: boolean }[];
  meta: {
    companyName: string;
    day: number;
    clock: string;
    mode: string;
    tempo: string;
    startingHub: string;
    /** Tujuan misi utama yang sedang dikerjakan pemain */
    currentGoal: string | null;
    tutorialStep: string | number;
  };
  uiFocus: {
    activePanel: string | null;
    selectedTrain: string | null;
    selectedStation: string | null;
    selectedSegment: string | null;
  };
  kpis: {
    cashRp: number;
    reputation: number;
    otpPercent: number;
    todayRevenueRp: number;
    todayOpexRp: number;
    todayNetRp: number;
    bopoPct: number | null;
    dailyPayrollRp: number;
    dailyInfraUpkeepRp: number;
    fuel: {
      currentL: number;
      maxL: number;
      pct: number;
      pricePerL: number;
    };
    staffShortage: {
      masinis: number;
      kondektur: number;
      teknisi: number;
      stasiun: number;
    };
    activeLoansCount: number;
    totalDebtRp: number;
    totalTrainsets: number;
    totalRoutes: number;
    totalTripsCompleted: number;
  };
  alerts: AiAlertItem[];
  routes: AiRouteSummary[];
  trainsets: AiTrainSummary[];
  progression: {
    rp: number;
    unlockedExpansions: string[];
    nextResearchNodes: Array<{
      id: string;
      title: string;
      rpCost: number;
      cashCost: number;
      canUnlockNow: boolean;
      missingComponentsCount: number;
    }>;
    activeMissions: Array<{ id: string; title: string; rewardRp?: number; rewardMoney: number }>;
    activePso: Array<{ id: string; title: string; progress: string; maxEcoFare: number; minOtp: number; deadlineDay?: number; repayIfFailedRp?: number }>;
    openMouLetters: Array<{ agency: string; title: string; lastDayToSign: number }>;
    activeGovContracts: Array<{
      id: string;
      title: string;
      agency: string;
      progress: string;
      deadlineDay?: number;
      routeActivated: boolean;
    }>;
  };
  catalogHints: {
    unlockedBalaiYasa: Array<{ id: string; code: string; name: string }>;
    keyUnlockedStations: Array<{ id: string; code: string; name: string; hasDepot: boolean }>;
  };
}

export interface AiQuickPromptSuggestion {
  id: string;
  label: string;
  prompt: string;
}

function roundInt(n: number): number {
  return Number.isFinite(n) ? Math.round(n) : 0;
}

/**
 * Builds a compact, deterministic, AI-readable JSON snapshot of the current game state.
 * Reuses authoritative simulation helpers (telemetry, delayDiagnostics, maintenance,
 * economy, fareMarket, researchTree) so AI never has to guess or compute raw formulas.
 */
export function buildAiGameSnapshot(
  game: GameState,
  uiFocus: AiUiFocusContext = {
    activePanel: null,
    selectedTrainId: null,
    selectedStationId: null,
    selectedSegmentId: null,
  }
): AiGameSnapshot {
  const clock = formatSimClock(game.simTimeSec);
  const fin = game.finance;
  const todayRevenueRp = roundInt(
    (fin.todayTicketRevenue ?? 0) +
      (fin.todayDiningRevenue ?? 0) +
      (fin.todayPsoRevenue ?? 0) +
      (fin.todayGovSubsidyRevenue ?? 0)
  );
  const todayOpexRp = roundInt(
    (fin.todayFuelSpend ?? 0) +
      (fin.todayStaffCost ?? 0) +
      (fin.todayTrackAccessCost ?? 0) +
      (fin.todayMaintenanceCost ?? 0) +
      (fin.todayCabinOpexCost ?? 0) +
      (fin.todayInfraUpkeepCost ?? 0) +
      (fin.todayLoanInterestCost ?? 0) +
      (fin.todayCompensationCost ?? 0)
  );
  const todayNetRp = todayRevenueRp - todayOpexRp;
  const bopoPct =
    todayRevenueRp > 0 ? Number(((todayOpexRp / todayRevenueRp) * 100).toFixed(1)) : null;

  const reqStaff = getRequiredStaff(game);
  const staffShortage = {
    masinis: Math.max(0, reqStaff.masinis - game.staff.masinis),
    kondektur: Math.max(0, reqStaff.kondektur - game.staff.kondektur),
    teknisi: Math.max(0, reqStaff.teknisi - game.staff.teknisi),
    stasiun: Math.max(0, reqStaff.stasiun - game.staff.stasiun),
  };

  const fuelMaxL = Math.max(1, roundInt(game.fuel.maxCapacityLiters));
  const fuelCurrentL = roundInt(game.fuel.currentLiters);
  const fuelPct = Math.round((fuelCurrentL / fuelMaxL) * 100);

  const loans = game.banking?.loans ?? [];
  const totalDebtRp = roundInt(loans.reduce((sum, l) => sum + (l.principalRemaining ?? 0), 0));

  const alerts: AiAlertItem[] = [];

  if (game.cash < 0) {
    alerts.push({
      severity: 'critical',
      kind: 'cash',
      summary: `Kas negatif (${roundInt(game.cash).toLocaleString('id-ID')} Rp) — terkena bunga overdraft 1,5%/hari & penalti reputasi.`,
    });
  }

  if (fuelPct <= 20) {
    alerts.push({
      severity: fuelPct <= 8 ? 'critical' : 'warn',
      kind: 'fuel',
      summary: `Stok solar depo menipis (${fuelCurrentL.toLocaleString('id-ID')} L / ${fuelPct}%).`,
    });
  }

  const totalStaffShortage =
    staffShortage.masinis +
    staffShortage.kondektur +
    staffShortage.teknisi +
    staffShortage.stasiun;
  if (totalStaffShortage > 0) {
    alerts.push({
      severity: 'warn',
      kind: 'crew',
      summary: `Kekurangan SDM (masinis -${staffShortage.masinis}, kondektur -${staffShortage.kondektur}, teknisi -${staffShortage.teknisi}, stasiun -${staffShortage.stasiun}) — kecepatan KA bisa terbatasi -22%.`,
    });
  }

  // Track hazards & active TASPAT
  for (const hz of Object.values(game.trackHazards ?? {})) {
    if (hz.resolved) continue;
    alerts.push({
      severity: 'critical',
      kind: 'hazard',
      entityId: hz.id,
      summary: `Hambatan jalur aktif: ${hz.title} (${hz.summary}). NR ditugaskan: ${hz.assignedRescueIds.length}.`,
    });
  }

  for (const sr of game.speedRestrictions ?? []) {
    if (sr.expiresAtSimSec <= game.simTimeSec) continue;
    const remMin = Math.max(1, Math.round((sr.expiresAtSimSec - game.simTimeSec) / 60));
    alerts.push({
      severity: 'warn',
      kind: 'taspat',
      entityId: sr.id,
      summary: `TASPAT maks ${sr.maxSpeedKmh} km/j (${sr.reason}), sisa ~${remMin} menit.`,
    });
  }

  for (const inc of game.accidentIncidents ?? []) {
    if (inc.compensationPaid || inc.compensationAmount <= 0) continue;
    alerts.push({
      severity: 'critical',
      kind: 'accident_comp',
      entityId: inc.trainsetId,
      summary: `Santunan insiden ${inc.trainName} belum dibayar (Rp ${roundInt(inc.compensationAmount).toLocaleString('id-ID')}).`,
    });
  }

  // Trainsets with live telemetry + maintenance evaluation
  const trainEntries = Object.values(game.trainsets).map((train) => {
    const telemetry = computeTrainLiveTelemetry(game, train);
    const maint = evaluateTrainMaintenance(train, game.simTimeSec);
    const metrics = computeConsistMetrics(train.locoSpecId, train.carriageSpecIds);
    const st = game.stations[train.lastStationId];
    const route = train.routeId ? game.routes[train.routeId] : null;
    const delayMin = telemetry?.liveDelayMin ?? Math.max(0, Math.round(train.delayMin ?? 0));
    const delayCause = telemetry?.delayDiagnosis.primaryCause?.label ?? null;

    if (train.status === 'breakdown') {
      alerts.push({
        severity: 'critical',
        kind: 'breakdown',
        entityId: train.id,
        summary: `${train.name} mengalami BLB (${train.blbSummary ?? train.blbReason ?? 'gangguan'}) di ${st?.code ?? train.lastStationId}.`,
      });
    } else if (train.status === 'waiting_fuel') {
      alerts.push({
        severity: 'critical',
        kind: 'fuel',
        entityId: train.id,
        summary: `${train.name} tertahan menunggu solar di ${st?.code ?? train.lastStationId}.`,
      });
    } else if (delayMin >= 8) {
      alerts.push({
        severity: delayMin >= 25 ? 'critical' : 'warn',
        kind: 'delay',
        entityId: train.id,
        summary: `${train.name} terlambat +${delayMin} mnt (${delayCause ?? 'antrean lintas'}).`,
      });
    }

    if (maint.isDueOrOverdue) {
      alerts.push({
        severity: maint.isOverdue ? 'critical' : 'warn',
        kind: 'maintenance',
        entityId: train.id,
        summary: `${train.name} Maintenance ${maint.overallUrgency.toUpperCase()} (${maint.summaryLabel}).`,
      });
    }

    const priorityScore =
      (train.id === uiFocus.selectedTrainId ? 1000 : 0) +
      (train.status === 'breakdown' ? 500 : 0) +
      (train.status === 'waiting_fuel' ? 400 : 0) +
      URGENCY_RANK[maint.overallUrgency] * 60 +
      delayMin * 4;

    const summary: AiTrainSummary = {
      id: train.id,
      code: train.code,
      name: train.name,
      loco: LOCO_CATALOG[train.locoSpecId]?.code ?? train.locoSpecId,
      status: train.status,
      location: st ? `${st.name} (${st.code})` : train.lastStationId,
      routeId: train.routeId,
      routeName: route?.name ?? null,
      delayMin,
      delayCause,
      fuelPct: telemetry?.onboardFuelPct ?? 100,
      maintUrgency: maint.overallUrgency,
      nextMaintKind: maint.recommendedKind,
      seats: metrics.totalSeats,
      hasDining: metrics.hasDining,
      ...(train.blbSummary ? { blbSummary: train.blbSummary } : {}),
    };

    return { summary, priorityScore };
  });

  const trainsets = trainEntries
    .sort((a, b) => b.priorityScore - a.priorityScore)
    .slice(0, 16)
    .map((e) => e.summary);

  // Route summaries (with market fare comparison & daily net)
  const routeEntries = Object.values(game.routes).map((route) => {
    const originSt = game.stations[route.stationIds[0]];
    const destSt = game.stations[route.stationIds[route.stationIds.length - 1]];
    const activeTrains = Object.values(game.trainsets).filter(
      (t) => t.routeId === route.id || Boolean(t.assignedRouteIds?.includes(route.id))
    ).length;
    const marketFares = getMarketRecommendedFares(game, route.stationIds, {
      stopStationIds: route.stopStationIds,
      segmentIds: route.segmentIds,
      distanceKm: route.totalDistanceKm,
      routeId: route.id,
    });
    const todayRev = roundInt(route.todayRevenue ?? 0);
    const todayDirectCost = roundInt(
      (route.todayTrackAccessCost ?? 0) +
        (route.todayFuelCost ?? 0) +
        (route.todayMaintenanceCost ?? 0) +
        (route.todayCompensationCost ?? 0)
    );
    const todayNet = todayRev - todayDirectCost;

    const summary: AiRouteSummary = {
      id: route.id,
      name: route.name,
      origin: originSt ? `${originSt.name} (${originSt.code})` : route.stationIds[0] ?? '',
      destination:
        destSt ? `${destSt.name} (${destSt.code})` : route.stationIds[route.stationIds.length - 1] ?? '',
      distanceKm: roundInt(route.totalDistanceKm),
      tripsPerDay: route.schedule.tripsPerDay,
      turnaroundMin: route.turnaroundMin,
      activeTrains,
      fares: route.fares,
      marketFares,
      loadFactorPct:
        typeof route.lastLoadFactorPct === 'number' ? Math.round(route.lastLoadFactorPct) : null,
      todayRevenueRp: todayRev,
      todayDirectCostRp: todayDirectCost,
      todayNetRp: todayNet,
      psoContractId: route.psoContractId,
    };

    // Prioritize loss-making or low-occupancy routes first
    const sortWeight = (todayNet < 0 ? 500 : 0) + (activeTrains === 0 ? 150 : 0) - todayNet / 1e7;
    return { summary, sortWeight };
  });

  const routes = routeEntries
    .sort((a, b) => b.sortWeight - a.sortWeight)
    .slice(0, 12)
    .map((e) => e.summary);

  // Research & Progression
  const research = getResearchState(game);
  const unlockedSet = new Set(research.unlockedNodeIds);
  const nextResearchNodes = Object.values(RESEARCH_NODE_MAP)
    .filter((node) => {
      if (unlockedSet.has(node.id)) return false;
      return node.prereqIds.every((pid) => unlockedSet.has(pid));
    })
    .slice(0, 6)
    .map((node) => {
      const evalRes = canUnlockResearchNode(game, node.id);
      return {
        id: node.id,
        title: node.title,
        rpCost: node.rpCost,
        cashCost: node.cashCost,
        canUnlockNow: evalRes.ok,
        missingComponentsCount: evalRes.missingComponents.length,
      };
    });

  const activeMissions = CAREER_MILESTONES.filter((m) => !game.claimedMilestones[m.id])
    .slice(0, 4)
    .map((m) => ({
      id: m.id,
      title: m.title,
      rewardMoney: m.rewardMoney,
    }));

  const activePso = Object.values(game.psoContracts)
    .filter((p) => p.active && !p.completed)
    .slice(0, 4)
    .map((p) => ({
      id: p.id,
      title: p.title,
      progress: `${p.completedTrips}/${p.targetTrips} trip`,
      maxEcoFare: p.maxEconomyFare,
      minOtp: p.minOtpPercent,
      deadlineDay: p.deadlineDay,
      repayIfFailedRp: p.breachRepayRp,
    }));

  const openMouLetters = getOpenGovMouLetters(game).map((letter) => ({
    agency: game.govCoop?.contracts[letter.contractId]?.agencyName ?? letter.contractId,
    title: game.govCoop?.contracts[letter.contractId]?.title ?? letter.contractId,
    lastDayToSign: letter.expiresAtDay,
  }));

  const activeGovContracts = Object.values(game.govCoop?.contracts ?? {})
    .filter((c) => c.status === 'active')
    .slice(0, 4)
    .map((c) => ({
      id: c.id,
      title: c.title,
      agency: c.agencyName,
      progress: `${c.completedTrips}/${c.targetTrips} trip`,
      deadlineDay: c.contractEndDay,
      routeActivated: Boolean(c.routeActivated),
    }));

  const unlockedBalaiYasa = Object.values(game.balaiYasa ?? {})
    .filter((b) => b.unlocked)
    .map((b) => ({ id: b.id, code: b.code, name: b.name }));

  const keyUnlockedStations = Object.values(game.stations)
    .filter((s) => s.unlocked && (s.isMajorHub || s.hasDepot || s.id === uiFocus.selectedStationId))
    .slice(0, 14)
    .map((s) => ({ id: s.id, code: s.code, name: s.name, hasDepot: s.hasDepot }));

  // Sort alerts critical first, cap at 10 to keep token budget tight
  const sevRank = { critical: 0, warn: 1, info: 2 } as const;
  const topAlerts = alerts.sort((a, b) => sevRank[a.severity] - sevRank[b.severity]).slice(0, 10);

  const selectedTrainObj = uiFocus.selectedTrainId ? game.trainsets[uiFocus.selectedTrainId] : null;
  const selectedStationObj = uiFocus.selectedStationId
    ? game.stations[uiFocus.selectedStationId]
    : null;
  const selectedSegmentObj = uiFocus.selectedSegmentId
    ? game.segments[uiFocus.selectedSegmentId]
    : null;

  return {
    commuter: game.commuter?.lines.slice(0, 10).map(line => ({
      id: line.id, origin: line.config.from, destination: line.config.to, units: line.fleet.length,
      roundTrips: line.departures.length, arrivals: line.today.pax, paused: line.paused,
      occupancyPct: Math.round(100 * line.today.load / Math.max(1, line.today.capacity)),
    })),
    meta: {
      companyName: game.company.name,
      day: clock.day,
      clock: clock.hhmm,
      mode: game.company.gameMode ?? 'career',
      tempo: game.company.tempoMode,
      startingHub: game.stations[game.company.homeStationId ?? '']?.name ?? game.company.startingHub,
      currentGoal: game.campaign?.goalId ? getCampaignGoal(game.campaign.goalId).getTitle(game) : null,
      tutorialStep: game.tutorialStep,
    },
    uiFocus: {
      activePanel: uiFocus.activePanel,
      selectedTrain: selectedTrainObj ? `${selectedTrainObj.name} (${selectedTrainObj.id})` : null,
      selectedStation: selectedStationObj
        ? `${selectedStationObj.name} (${selectedStationObj.id})`
        : null,
      selectedSegment: selectedSegmentObj ? `${selectedSegmentObj.name} (${selectedSegmentObj.id})` : null,
    },
    kpis: {
      cashRp: roundInt(game.cash),
      reputation: Number(game.reputation.toFixed(1)),
      otpPercent: Number(game.otpPercent.toFixed(1)),
      todayRevenueRp,
      todayOpexRp,
      todayNetRp,
      bopoPct,
      dailyPayrollRp: roundInt(getDailyStaffPayroll(game)),
      dailyInfraUpkeepRp: roundInt(computeDailyInfrastructureUpkeep(game).total),
      fuel: {
        currentL: fuelCurrentL,
        maxL: fuelMaxL,
        pct: fuelPct,
        pricePerL: roundInt(game.fuel.marketPricePerLiter),
      },
      staffShortage,
      activeLoansCount: loans.length,
      totalDebtRp,
      totalTrainsets: Object.keys(game.trainsets).length,
      totalRoutes: Object.keys(game.routes).length,
      totalTripsCompleted: game.totalTripsCompleted,
    },
    alerts: topAlerts,
    routes,
    trainsets,
    progression: {
      rp: roundInt(research.researchPoints),
      unlockedExpansions: research.unlockedExpansions,
      nextResearchNodes,
      activeMissions,
      activePso,
      openMouLetters,
      activeGovContracts,
    },
    catalogHints: {
      unlockedBalaiYasa,
      keyUnlockedStations,
    },
  };
}

/**
 * Generates contextual quick-question chips for SepurChat AI based on live state.
 */
export function buildQuickPromptSuggestions(game: GameState): AiQuickPromptSuggestion[] {
  const suggestions: AiQuickPromptSuggestion[] = [];
  const trains = Object.values(game.trainsets);
  const hasBlb = trains.some((t) => t.status === 'breakdown');
  const hasDelayed = trains.some((t) => (t.delayMin ?? 0) >= 8);
  const fuelPct =
    game.fuel.maxCapacityLiters > 0
      ? (game.fuel.currentLiters / game.fuel.maxCapacityLiters) * 100
      : 100;

  if (hasBlb) {
    suggestions.push({
      id: 'q_blb',
      label: 'Tangani KA BLB',
      prompt: 'Ada kereta yang sedang BLB. Langkah penanganan terbaik dan dampaknya apa sekarang?',
    });
  }
  if (hasDelayed || game.otpPercent < 85) {
    suggestions.push({
      id: 'q_delay',
      label: 'Audit Keterlambatan',
      prompt: 'Kenapa OTP atau kereta saya terlambat sekarang, dan bagaimana memperbaikinya?',
    });
  }
  if (fuelPct <= 35) {
    suggestions.push({
      id: 'q_fuel',
      label: 'Cek Solar & Depo',
      prompt: 'Apakah stok solar depo aman dan kereta mana yang perlu segera Maintenance?',
    });
  }
  if (Object.keys(game.routes).length > 0) {
    suggestions.push({
      id: 'q_profit',
      label: 'Audit Laba & Tarif',
      prompt: 'Evaluasi BOPO, okupansi, dan tarif relasi saya sekarang. Mana yang perlu dioptimalkan?',
    });
  } else {
    suggestions.push({
      id: 'q_start',
      label: 'Langkah Awal Operasi',
      prompt: 'Apa langkah paling efektif yang harus saya lakukan sekarang untuk memulai layanan pertama?',
    });
  }

  suggestions.push({
    id: 'q_rd',
    label: 'Saran R&D & Ekspansi',
    prompt: 'Berdasarkan kas dan RP saya sekarang, riset R&D atau ekspansi apa yang paling tepat berikutnya?',
  });

  return suggestions.slice(0, 4);
}
