import { computeConsistMetrics, getStationDynamicDemand } from './economy';
import type {
  AccidentIncident,
  FinancialPolicySettings,
  GameState,
  PassengerManifestGroup,
  Route,
  Trainset,
} from './types';

export const DEFAULT_FINANCIAL_POLICY: FinancialPolicySettings = {
  delaySnackMinHours: 2,
  delaySnackCostPerPax: 25_000,
  delayMealMinHours: 6,
  delayMealCostPerPax: 65_000,
  delayFullRefundMinHours: 12,
  delayFullRefundEnabled: true,
  cancelRefundPct: 100,
  scheduleChangeRefundPct: 100,
  busSubstitutionRatePct: 75,
  accidentCompensationPerVictim: 250_000_000,
};

export function getFinancialPolicy(state?: GameState | null): FinancialPolicySettings {
  return {
    ...DEFAULT_FINANCIAL_POLICY,
    ...(state?.financialPolicy ?? {}),
  };
}

/**
 * Multi-factor passenger trust multiplier derived from player's Refund & Compensation Policy.
 * Generous 100% refund & fair delay care boosts booking confidence (+6%..+8%);
 * stingy refund (<75%) or disabled delay refund penalizes occupancy (-10%..-15%).
 */
export function getFinancialPolicyTrustMultiplier(policy: FinancialPolicySettings): number {
  const cancelScore = (Math.max(0, Math.min(100, policy.cancelRefundPct)) - 80) / 200; // -0.40..+0.10
  const schedScore = (Math.max(0, Math.min(100, policy.scheduleChangeRefundPct)) - 80) / 250; // -0.32..+0.08
  const delayScore = policy.delayFullRefundEnabled ? 0.03 : -0.06;
  const snackScore = policy.delaySnackCostPerPax >= 20_000 ? 0.015 : -0.025;
  const mealScore = policy.delayMealCostPerPax >= 50_000 ? 0.015 : -0.025;
  return Number(Math.max(0.84, Math.min(1.1, 1 + cancelScore * 0.5 + schedScore * 0.4 + delayScore + snackScore + mealScore)).toFixed(3));
}

/** Cleanliness & 3-hour daily langsir rest factor impacting passenger comfort & occupancy */
export function getCleanlinessComfortFactor(cleanlinessPct = 96): number {
  const clamped = Math.max(20, Math.min(100, cleanlinessPct));
  // 95-100% -> 1.00..1.03, 60% -> 0.88, 25% -> 0.76
  return Number((0.72 + (clamped / 100) * 0.31).toFixed(3));
}

/** Sorts routes newest-first (by createdAtSimSec descending, falling back to reverse insertion order) */
export function sortRoutesNewestFirst(routes: Record<string, Route> | Route[]): Route[] {
  const list = Array.isArray(routes) ? [...routes] : Object.values(routes);
  return list
    .map((r, idx) => ({ r, idx }))
    .sort((a, b) => {
      const ta = a.r.createdAtSimSec ?? -1;
      const tb = b.r.createdAtSimSec ?? -1;
      if (ta !== tb) return tb - ta;
      return b.idx - a.idx;
    })
    .map((x) => x.r);
}

/**
 * Generates per-OD unique PassengerManifestGroups when boarding at `originStationId`.
 * Each downstream stopping station receives passengers proportional to its dynamic station demand,
 * with exact per-OD ticket prices computed from local segment fares / proportional route fares.
 */
export function buildLegPassengerManifest(
  state: GameState,
  route: Route,
  direction: 1 | -1,
  originStationId: string,
  boardedCounts: { economy: number; executive: number; luxury: number },
  boardedAtSimSec: number
): PassengerManifestGroup[] {
  const orderedStations =
    direction === 1 ? [...route.stationIds] : [...route.stationIds].reverse();
  const orderedSegments =
    direction === 1 ? [...route.segmentIds] : [...route.segmentIds].reverse();
  const origIdx = orderedStations.indexOf(originStationId);
  if (origIdx === -1 || origIdx >= orderedStations.length - 1) return [];

  const stopSet = new Set(route.stopStationIds?.length ? route.stopStationIds : route.stationIds);
  const downstreamStops: Array<{
    stationId: string;
    idx: number;
    weight: number;
    fares: { economy: number; executive: number; luxury: number };
  }> = [];

  let cumDistKm = 0;
  let cumLocalEco = 0;
  let cumLocalExec = 0;
  let cumLocalLux = 0;
  let allLocalValid = true;
  const totalDist = Math.max(1, route.totalDistanceKm);

  for (let i = origIdx + 1; i < orderedStations.length; i++) {
    const segId = orderedSegments[i - 1];
    const seg = state.segments[segId];
    cumDistKm += seg?.distanceKm ?? 20;
    const lf = route.localFares?.[segId];
    if (lf && lf.economy > 0) {
      cumLocalEco += lf.economy;
      cumLocalExec += lf.executive;
      cumLocalLux += lf.luxury;
    } else {
      allLocalValid = false;
    }

    const stId = orderedStations[i];
    const isTerminus = i === orderedStations.length - 1;
    if (!isTerminus && !stopSet.has(stId)) continue;

    const st = state.stations[stId];
    const dyn = st ? getStationDynamicDemand(st, state.simTimeSec, state.reputation) : null;
    const baseWeight = dyn ? dyn.effectiveDailyDemand : (st?.dailyDemand ?? 400);
    // Terminus naturally attracts a stronger share of intercity travelers
    const weight = Math.max(50, baseWeight * (isTerminus ? 1.85 : 1.0));

    const ratio = Math.max(0.18, Math.min(1, cumDistKm / totalDist));
    const fares =
      isTerminus && origIdx === 0
        ? { ...route.fares }
        : allLocalValid && cumLocalEco > 0
          ? {
              economy: Math.min(route.fares.economy, Math.round(cumLocalEco / 1000) * 1000),
              executive: Math.min(route.fares.executive, Math.round(cumLocalExec / 1000) * 1000),
              luxury: Math.min(route.fares.luxury, Math.round(cumLocalLux / 1000) * 1000),
            }
          : {
              economy: Math.max(15_000, Math.round((route.fares.economy * ratio) / 5000) * 5000),
              executive: Math.max(40_000, Math.round((route.fares.executive * ratio) / 5000) * 5000),
              luxury: Math.max(120_000, Math.round((route.fares.luxury * ratio) / 5000) * 5000),
            };

    downstreamStops.push({ stationId: stId, idx: i, weight, fares });
  }

  if (downstreamStops.length === 0) return [];
  const totalWeight = downstreamStops.reduce((sum, s) => sum + s.weight, 0);
  const groups: PassengerManifestGroup[] = [];

  for (const classKey of ['economy', 'executive', 'luxury'] as const) {
    const totalClassCount = Math.max(0, Math.round(boardedCounts[classKey]));
    if (totalClassCount <= 0) continue;

    let allocated = 0;
    for (let i = 0; i < downstreamStops.length; i++) {
      const stop = downstreamStops[i];
      const isLast = i === downstreamStops.length - 1;
      const count = isLast
        ? Math.max(0, totalClassCount - allocated)
        : Math.min(totalClassCount - allocated, Math.round((totalClassCount * stop.weight) / totalWeight));
      if (count <= 0) continue;
      allocated += count;
      groups.push({
        originId: originStationId,
        destId: stop.stationId,
        classKey,
        count,
        paidPerPax: stop.fares[classKey],
        boardedAtSimSec,
      });
    }
  }

  return groups;
}

export function summarizeManifestCounts(manifest: PassengerManifestGroup[]): {
  economy: number;
  executive: number;
  luxury: number;
  total: number;
  uniqueOdCount: number;
} {
  let economy = 0;
  let executive = 0;
  let luxury = 0;
  const odSet = new Set<string>();
  for (const g of manifest) {
    if (g.count <= 0) continue;
    odSet.add(`${g.originId}->${g.destId}`);
    if (g.classKey === 'economy') economy += g.count;
    else if (g.classKey === 'executive') executive += g.count;
    else luxury += g.count;
  }
  return {
    economy,
    executive,
    luxury,
    total: economy + executive + luxury,
    uniqueOdCount: odSet.size,
  };
}

export function alightManifestAtStation(
  manifest: PassengerManifestGroup[],
  stationId: string
): { remaining: PassengerManifestGroup[]; alightedCount: number } {
  const remaining: PassengerManifestGroup[] = [];
  let alightedCount = 0;
  for (const g of manifest) {
    if (g.destId === stationId) alightedCount += g.count;
    else if (g.count > 0) remaining.push(g);
  }
  return { remaining, alightedCount };
}

/**
 * Mid-Track BLB Compensation Algorithm:
 * Computes exact 100% ticket refund + 75% bus substitution ticket for EVERY unique passenger OD group!
 */
export function computeMidTrackBlbCompensation(
  manifest: PassengerManifestGroup[],
  policy: FinancialPolicySettings,
  fallbackCounts?: { economy: number; executive: number; luxury: number },
  fallbackFares?: { economy: number; executive: number; luxury: number }
): {
  totalPassengers: number;
  uniqueOdCount: number;
  ticketRefund: number;
  busCost: number;
  totalCost: number;
} {
  const busRate = Math.max(0, Math.min(1.5, policy.busSubstitutionRatePct / 100));
  if (manifest.length > 0) {
    let totalPassengers = 0;
    let ticketRefund = 0;
    let busCost = 0;
    const odSet = new Set<string>();

    for (const g of manifest) {
      if (g.count <= 0) continue;
      odSet.add(`${g.originId}->${g.destId}`);
      totalPassengers += g.count;
      const groupTicket = g.count * g.paidPerPax;
      ticketRefund += groupTicket;
      busCost += Math.round(groupTicket * busRate);
    }
    return {
      totalPassengers,
      uniqueOdCount: odSet.size,
      ticketRefund,
      busCost,
      totalCost: ticketRefund + busCost,
    };
  }

  // Fallback for legacy trains loaded before manifest existed
  const fc = fallbackCounts ?? { economy: 0, executive: 0, luxury: 0 };
  const ff = fallbackFares ?? { economy: 85_000, executive: 185_000, luxury: 420_000 };
  const totalPassengers = fc.economy + fc.executive + fc.luxury;
  const ticketRefund = Math.round(
    fc.economy * ff.economy + fc.executive * ff.executive + fc.luxury * ff.luxury
  );
  const busCost = Math.round(ticketRefund * busRate);
  return {
    totalPassengers,
    uniqueOdCount: totalPassengers > 0 ? 1 : 0,
    ticketRefund,
    busCost,
    totalCost: ticketRefund + busCost,
  };
}

/**
 * Tiered Delay Compensation Algorithm:
 * - 2-6h: Snack & Air Minum (tier 1)
 * - 6-12h: Makan Berat (tier 2)
 * - >12h: Pengembalian Tiket Penuh (tier 3)
 */
export function computeDelayCompensationStep(
  manifest: PassengerManifestGroup[],
  fallbackPaxCount: number,
  fallbackAvgFare: number,
  delayMin: number,
  alreadyPaidTier: 0 | 1 | 2 | 3,
  policy: FinancialPolicySettings
): {
  nextTier: 0 | 1 | 2 | 3;
  cost: number;
  paxCount: number;
  label: string;
} {
  const delayHours = delayMin / 60;
  const summary = summarizeManifestCounts(manifest);
  const paxCount = summary.total > 0 ? summary.total : fallbackPaxCount;
  if (paxCount <= 0) {
    return { nextTier: alreadyPaidTier, cost: 0, paxCount: 0, label: '' };
  }

  let targetTier: 0 | 1 | 2 | 3 = 0;
  if (policy.delayFullRefundEnabled && delayHours >= policy.delayFullRefundMinHours) {
    targetTier = 3;
  } else if (delayHours >= policy.delayMealMinHours) {
    targetTier = 2;
  } else if (delayHours >= policy.delaySnackMinHours) {
    targetTier = 1;
  }

  if (targetTier <= alreadyPaidTier) {
    return { nextTier: alreadyPaidTier, cost: 0, paxCount, label: '' };
  }

  let cost = 0;
  const labels: string[] = [];
  if (alreadyPaidTier < 1 && targetTier >= 1) {
    cost += paxCount * policy.delaySnackCostPerPax;
    labels.push('Snack & Air Minum');
  }
  if (alreadyPaidTier < 2 && targetTier >= 2) {
    cost += paxCount * policy.delayMealCostPerPax;
    labels.push('Makan Berat');
  }
  if (alreadyPaidTier < 3 && targetTier >= 3) {
    const fullRefund =
      manifest.length > 0
        ? manifest.reduce((sum, g) => sum + g.count * g.paidPerPax, 0)
        : paxCount * fallbackAvgFare;
    cost += Math.round(fullRefund);
    labels.push('Pengembalian Tiket Penuh');
  }

  return {
    nextTier: targetTier,
    cost: Math.round(cost),
    paxCount,
    label: labels.join(' + '),
  };
}

/**
 * Station BLB / Severe Delay Passenger Transfer Algorithm:
 * Checks which manifest OD groups can be transferred onto a compatible substitute train serving
 * `currentStationId -> destId` (and whether passengers accept transfer). Any unmatched/declining
 * passengers receive 100% ticket refund + 75% OD bus ticket!
 */
export function evaluateStationPassengerTransfer(
  state: GameState,
  sourceTrain: Trainset,
  mode: 'transfer' | 'refund_bus',
  preferredTargetTrainId?: string
): {
  transferredCount: number;
  busAndRefundCount: number;
  refundCost: number;
  busCost: number;
  totalCost: number;
  targetTrainId: string | null;
  targetTrainName: string | null;
  remainingManifestOnTarget: PassengerManifestGroup[];
} {
  const policy = getFinancialPolicy(state);
  const manifest = sourceTrain.passengerManifest ?? [];
  const srcRoute = sourceTrain.routeId ? state.routes[sourceTrain.routeId] : null;
  const effectiveManifest: PassengerManifestGroup[] =
    manifest.length > 0
      ? manifest
      : [
          {
            originId: sourceTrain.lastStationId,
            destId: srcRoute?.stationIds.at(-1) ?? sourceTrain.lastStationId,
            classKey: 'economy' as const,
            count: sourceTrain.passengersOnboard.economy,
            paidPerPax: srcRoute?.fares.economy ?? 95_000,
            boardedAtSimSec: state.simTimeSec,
          },
          {
            originId: sourceTrain.lastStationId,
            destId: srcRoute?.stationIds.at(-1) ?? sourceTrain.lastStationId,
            classKey: 'executive' as const,
            count: sourceTrain.passengersOnboard.executive,
            paidPerPax: srcRoute?.fares.executive ?? 185_000,
            boardedAtSimSec: state.simTimeSec,
          },
          {
            originId: sourceTrain.lastStationId,
            destId: srcRoute?.stationIds.at(-1) ?? sourceTrain.lastStationId,
            classKey: 'luxury' as const,
            count: sourceTrain.passengersOnboard.luxury,
            paidPerPax: srcRoute?.fares.luxury ?? 420_000,
            boardedAtSimSec: state.simTimeSec,
          },
        ].filter((g) => g.count > 0);

  if (mode === 'refund_bus' || effectiveManifest.length === 0) {
    const comp = computeMidTrackBlbCompensation(effectiveManifest, policy);
    return {
      transferredCount: 0,
      busAndRefundCount: comp.totalPassengers,
      refundCost: comp.ticketRefund,
      busCost: comp.busCost,
      totalCost: comp.totalCost,
      targetTrainId: null,
      targetTrainName: null,
      remainingManifestOnTarget: [],
    };
  }

  // Find candidate substitute active trains whose route connects currentStation -> at least one OD destination
  const candidates = Object.values(state.trainsets).filter((t) => {
    if (t.id === sourceTrain.id) return false;
    if (t.status === 'breakdown' || t.status === 'maintenance') return false;
    if (!t.routeId || !state.routes[t.routeId]?.active) return false;
    const r = state.routes[t.routeId];
    return r.stationIds.includes(sourceTrain.lastStationId);
  });

  const preferred = preferredTargetTrainId
    ? candidates.find((c) => c.id === preferredTargetTrainId)
    : undefined;
  const chosenTarget = preferred ?? candidates[0] ?? null;

  if (!chosenTarget || !chosenTarget.routeId) {
    const comp = computeMidTrackBlbCompensation(effectiveManifest, policy);
    return {
      transferredCount: 0,
      busAndRefundCount: comp.totalPassengers,
      refundCost: comp.ticketRefund,
      busCost: comp.busCost,
      totalCost: comp.totalCost,
      targetTrainId: null,
      targetTrainName: null,
      remainingManifestOnTarget: [],
    };
  }

  const targetRoute = state.routes[chosenTarget.routeId];
  const targetStopSet = new Set(
    targetRoute.stopStationIds?.length ? targetRoute.stopStationIds : targetRoute.stationIds
  );
  const targetMetrics = computeConsistMetrics(chosenTarget.locoSpecId, chosenTarget.carriageSpecIds);
  // Passenger willingness to accept substitute train (78%..94% based on reputation & comfort)
  const acceptRatio = Math.min(0.94, Math.max(0.75, 0.72 + (state.reputation / 100) * 0.14 + (targetMetrics.avgComfort / 100) * 0.08));

  const transferredGroups: PassengerManifestGroup[] = [];
  const busRefundGroups: PassengerManifestGroup[] = [];
  let transferredCount = 0;

  for (const g of effectiveManifest) {
    const routeServesDest = targetStopSet.has(g.destId);
    const hasClassSeats =
      (g.classKey === 'economy' && targetMetrics.economySeats > 0) ||
      (g.classKey === 'executive' && (targetMetrics.executiveSeats > 0 || targetMetrics.luxurySeats > 0)) ||
      (g.classKey === 'luxury' && targetMetrics.luxurySeats > 0);

    if (routeServesDest && hasClassSeats) {
      const willing = Math.round(g.count * acceptRatio);
      const declined = Math.max(0, g.count - willing);
      if (willing > 0) {
        transferredCount += willing;
        transferredGroups.push({ ...g, count: willing });
      }
      if (declined > 0) {
        busRefundGroups.push({ ...g, count: declined });
      }
    } else {
      busRefundGroups.push(g);
    }
  }

  const comp = computeMidTrackBlbCompensation(busRefundGroups, policy);
  return {
    transferredCount,
    busAndRefundCount: comp.totalPassengers,
    refundCost: comp.ticketRefund,
    busCost: comp.busCost,
    totalCost: comp.totalCost,
    targetTrainId: chosenTarget.id,
    targetTrainName: chosenTarget.name,
    remainingManifestOnTarget: transferredGroups,
  };
}

/**
 * Computes cancellation / schedule-change refund across all passengers currently holding tickets
 * on trains operating `routeId`.
 */
export function computeRoutePolicyRefund(
  state: GameState,
  routeId: string,
  kind: 'cancel' | 'schedule_change'
): {
  affectedPassengers: number;
  refundCost: number;
  repDelta: number;
  refundPct: number;
} {
  const policy = getFinancialPolicy(state);
  const refundPct = kind === 'cancel' ? policy.cancelRefundPct : policy.scheduleChangeRefundPct;
  const route = state.routes[routeId];
  if (!route) return { affectedPassengers: 0, refundCost: 0, repDelta: 0, refundPct };

  let affectedPassengers = 0;
  let grossTicketValue = 0;
  for (const t of Object.values(state.trainsets)) {
    if (t.routeId !== routeId) continue;
    const manifest = t.passengerManifest ?? [];
    if (manifest.length > 0) {
      for (const g of manifest) {
        affectedPassengers += g.count;
        grossTicketValue += g.count * g.paidPerPax;
      }
    } else {
      const pax =
        t.passengersOnboard.economy +
        t.passengersOnboard.executive +
        t.passengersOnboard.luxury;
      affectedPassengers += pax;
      grossTicketValue +=
        t.passengersOnboard.economy * route.fares.economy +
        t.passengersOnboard.executive * route.fares.executive +
        t.passengersOnboard.luxury * route.fares.luxury;
    }
  }

  const refundCost = Math.round(grossTicketValue * (refundPct / 100));
  const baseRepHit = kind === 'cancel' ? -1.8 : -0.7;
  // Fair 100% refund cushions reputation hit; low refund worsens reputation loss
  const repDelta =
    affectedPassengers === 0
      ? 0
      : Number((baseRepHit * (refundPct >= 100 ? 0.55 : refundPct >= 75 ? 1.0 : 1.65)).toFixed(2));

  return { affectedPassengers, refundCost, repDelta, refundPct };
}

/**
 * Generates deterministic Accident Casualty Outcome:
 * - Passenger & crew casualties: 1%–15% of onboard passengers + crew
 * - Driver (Masinis) survival rate strictly < 30% on derailment/collision!
 */
export function buildAccidentIncident(
  state: GameState,
  train: Trainset,
  kind: 'derailment' | 'collision' | 'crossing_vehicle',
  segmentId: string,
  rngVal1: number,
  rngVal2: number
): AccidentIncident {
  const policy = getFinancialPolicy(state);
  const manifestSummary = summarizeManifestCounts(train.passengerManifest ?? []);
  const passengersAboard = Math.max(
    manifestSummary.total,
    train.passengersOnboard.economy +
      train.passengersOnboard.executive +
      train.passengersOnboard.luxury
  );
  // 1% to 15% fatality rate
  const fatalityRate = 0.01 + Math.max(0, Math.min(1, rngVal1)) * 0.14;
  const passengerCasualties =
    passengersAboard > 0 ? Math.max(1, Math.round(passengersAboard * fatalityRate)) : 0;

  // Driver survival strictly below 30% (25% survival chance on severe derailment/collision!)
  const driverSurvived = kind === 'crossing_vehicle' ? rngVal2 < 0.7 : rngVal2 < 0.26;
  const crewCasualties = (driverSurvived ? 0 : 1) + (fatalityRate > 0.09 ? 1 : 0);
  const totalCasualties = Math.max(1, passengerCasualties + crewCasualties);

  return {
    id: `ACC_${train.id}_${Math.floor(state.simTimeSec)}`,
    kind,
    trainsetId: train.id,
    trainName: train.name,
    segmentId,
    occurredAtSimSec: state.simTimeSec,
    passengersAboard,
    passengerCasualties,
    crewCasualties,
    driverSurvived,
    totalCasualties,
    compensationPaid: false,
    compensationAmount: totalCasualties * policy.accidentCompensationPerVictim,
    repPenaltyApplied: Math.min(18, Math.round(4 + totalCasualties * 0.45)),
  };
}

/**
 * Constrained Dijkstra shortest-path across unlocked rail network EXCLUDING blocked hazard segments.
 * Enables dynamic rerouting around floods, landslides, derailments, or BLB obstructions!
 */
export function findDetourUnlockedPath(
  state: GameState,
  fromStationId: string,
  toStationId: string,
  blockedSegmentIds: Set<string>
): { stationIds: string[]; segmentIds: string[]; distanceKm: number } | null {
  if (fromStationId === toStationId) {
    return { stationIds: [fromStationId], segmentIds: [], distanceKm: 0 };
  }
  const adj = new Map<string, Array<{ to: string; segId: string; dist: number }>>();
  for (const seg of Object.values(state.segments)) {
    if (!seg.unlocked || blockedSegmentIds.has(seg.id)) continue;
    if (!adj.has(seg.fromId)) adj.set(seg.fromId, []);
    if (!adj.has(seg.toId)) adj.set(seg.toId, []);
    adj.get(seg.fromId)!.push({ to: seg.toId, segId: seg.id, dist: seg.distanceKm });
    adj.get(seg.toId)!.push({ to: seg.fromId, segId: seg.id, dist: seg.distanceKm });
  }

  const dist = new Map<string, number>([[fromStationId, 0]]);
  const prev = new Map<string, { node: string; segId: string }>();
  const visited = new Set<string>();
  const queue: Array<{ node: string; d: number }> = [{ node: fromStationId, d: 0 }];

  while (queue.length > 0) {
    queue.sort((a, b) => a.d - b.d);
    const cur = queue.shift()!;
    if (visited.has(cur.node)) continue;
    visited.add(cur.node);
    if (cur.node === toStationId) break;

    for (const edge of adj.get(cur.node) ?? []) {
      const nd = cur.d + edge.dist;
      if (nd < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, nd);
        prev.set(edge.to, { node: cur.node, segId: edge.segId });
        queue.push({ node: edge.to, d: nd });
      }
    }
  }

  if (!prev.has(toStationId)) return null;
  const stationIds: string[] = [toStationId];
  const segmentIds: string[] = [];
  let cur = toStationId;
  while (cur !== fromStationId) {
    const p = prev.get(cur);
    if (!p) return null;
    segmentIds.push(p.segId);
    stationIds.push(p.node);
    cur = p.node;
  }
  stationIds.reverse();
  segmentIds.reverse();
  return {
    stationIds,
    segmentIds,
    distanceKm: Math.round(dist.get(toStationId) ?? 0),
  };
}
