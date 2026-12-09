import {
  expandSlotIdsWithPairs,
  getPairedSlotId,
  type AssignSlotSelection,
  type RouteDepartureTimeSlotOption,
} from '../sim/engine';
import type { TrainDispatchMode, Trainset } from '../sim/types';

export interface TrainAssignDraft {
  trainId: string;
  routeId: string; // '' = Parkir di Depo
  dispatchMode: TrainDispatchMode;
  selectedSlotId: string | null; // null = auto-pick best slot for route
  pinnedSlotIds: string[];
}

export interface LiveTrainAssignState {
  routeId: string;
  dispatchMode: TrainDispatchMode;
  slotId: string | null;
  pinnedSlotIds: string[];
}

export interface TrainAssignApplyPlan {
  shouldSetDispatchMode: boolean;
  dispatchMode: TrainDispatchMode;
  pinnedSlotIds: string[];
  shouldAssignRoute: boolean;
  routeId: string | null;
  slotSelection?: AssignSlotSelection;
}

export interface EvaluatedTrainAssignDraft {
  live: LiveTrainAssignState;
  effectiveRouteId: string;
  effectiveDispatchMode: TrainDispatchMode;
  effectiveSlotId: string | null;
  effectivePinnedSlotIds: string[];
  hasChanges: boolean;
  canApprove: boolean;
  needsPinSelection: boolean;
  summaryLabel: string;
  applyPlan: TrainAssignApplyPlan;
}

function sameStringSet(a: string[], b: string[]): boolean {
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size !== setB.size) return false;
  for (const v of setA) {
    if (!setB.has(v)) return false;
  }
  return true;
}

export function getLiveTrainAssignState(train: Trainset): LiveTrainAssignState {
  const isPendingReassign = train.pendingTransition?.kind === 'reassign';
  const routeId = isPendingReassign
    ? (train.pendingTransition?.targetRouteId ?? '')
    : (train.routeId ?? '');
  const dispatchMode: TrainDispatchMode = train.dispatchMode ?? 'auto_pool';
  const pinnedSlotIds = [...(train.pinnedSlotIds ?? [])];
  const slotId =
    isPendingReassign && train.pendingTransition?.targetSlotId
      ? train.pendingTransition.targetSlotId
      : train.routeId
        ? (train.assignedSlotId ?? `${train.direction === 1 ? 'out' : 'ret'}_${train.currentTripNo ?? 1}`)
        : null;

  return { routeId, dispatchMode, slotId, pinnedSlotIds };
}

function baseDraftFrom(train: Trainset, prevDraft: TrainAssignDraft | null): TrainAssignDraft {
  if (prevDraft && prevDraft.trainId === train.id) return prevDraft;
  const live = getLiveTrainAssignState(train);
  return {
    trainId: train.id,
    routeId: live.routeId,
    dispatchMode: live.dispatchMode,
    selectedSlotId: live.slotId,
    pinnedSlotIds: [...live.pinnedSlotIds],
  };
}

export function draftSelectRoute(train: Trainset, routeId: string): TrainAssignDraft | null {
  const live = getLiveTrainAssignState(train);
  if (routeId === live.routeId) {
    return null;
  }
  return {
    trainId: train.id,
    routeId,
    dispatchMode: 'auto_pool',
    selectedSlotId: null,
    pinnedSlotIds: [],
  };
}

export function draftSelectDispatchMode(
  train: Trainset,
  prevDraft: TrainAssignDraft | null,
  nextMode: TrainDispatchMode
): TrainAssignDraft {
  const base = baseDraftFrom(train, prevDraft);
  if (nextMode === 'auto_pool') {
    return {
      ...base,
      dispatchMode: 'auto_pool',
      pinnedSlotIds: [],
    };
  }
  const seededPinned =
    base.pinnedSlotIds.length > 0
      ? expandSlotIdsWithPairs(base.pinnedSlotIds)
      : base.selectedSlotId
        ? expandSlotIdsWithPairs([base.selectedSlotId])
        : [];
  return {
    ...base,
    dispatchMode: 'pinned_slot',
    pinnedSlotIds: seededPinned,
  };
}

export function draftSelectSlot(
  train: Trainset,
  prevDraft: TrainAssignDraft | null,
  slotId: string
): TrainAssignDraft {
  const base = baseDraftFrom(train, prevDraft);
  if (base.dispatchMode === 'pinned_slot') {
    const pairId = getPairedSlotId(slotId);
    const pairIds = pairId ? [slotId, pairId] : [slotId];
    const isAlreadyPinned = base.pinnedSlotIds.includes(slotId);
    const nextPinned = isAlreadyPinned
      ? base.pinnedSlotIds.filter((id) => !pairIds.includes(id))
      : expandSlotIdsWithPairs([...base.pinnedSlotIds, ...pairIds]);
    const nextSelected =
      base.selectedSlotId && nextPinned.includes(base.selectedSlotId)
        ? base.selectedSlotId
        : (nextPinned[0] ?? null);
    return {
      ...base,
      pinnedSlotIds: nextPinned,
      selectedSlotId: nextSelected,
    };
  }
  return {
    ...base,
    selectedSlotId: slotId,
  };
}

export function evaluateTrainAssignDraft(
  train: Trainset,
  draft: TrainAssignDraft | null,
  timeSlots: RouteDepartureTimeSlotOption[],
  routeName?: string
): EvaluatedTrainAssignDraft {
  const live = getLiveTrainAssignState(train);
  const activeDraft = draft && draft.trainId === train.id ? draft : null;

  const effectiveRouteId = activeDraft ? activeDraft.routeId : live.routeId;
  const effectiveDispatchMode: TrainDispatchMode = activeDraft
    ? activeDraft.dispatchMode
    : live.dispatchMode;
  const effectiveSlotId = activeDraft ? activeDraft.selectedSlotId : live.slotId;
  const rawPinned = activeDraft ? activeDraft.pinnedSlotIds : live.pinnedSlotIds;
  const validPinnedSlotIds =
    effectiveRouteId !== ''
      ? rawPinned.filter((id) => timeSlots.some((s) => s.slotId === id))
      : [];

  const routeChanged = effectiveRouteId !== live.routeId;
  const modeChanged = effectiveRouteId !== '' && effectiveDispatchMode !== live.dispatchMode;
  const pinnedChanged =
    effectiveRouteId !== '' &&
    effectiveDispatchMode === 'pinned_slot' &&
    !sameStringSet(validPinnedSlotIds, live.pinnedSlotIds);
  const slotChanged =
    effectiveRouteId !== '' &&
    effectiveSlotId !== null &&
    effectiveSlotId !== live.slotId;

  const hasChanges = Boolean(activeDraft) && (routeChanged || modeChanged || pinnedChanged || slotChanged);
  const needsPinSelection =
    effectiveRouteId !== '' &&
    effectiveDispatchMode === 'pinned_slot' &&
    validPinnedSlotIds.length === 0;
  const canApprove = hasChanges && !needsPinSelection;

  let applyPlan: TrainAssignApplyPlan;
  if (!effectiveRouteId) {
    applyPlan = {
      shouldSetDispatchMode: live.dispatchMode !== 'auto_pool' || live.pinnedSlotIds.length > 0,
      dispatchMode: 'auto_pool',
      pinnedSlotIds: [],
      shouldAssignRoute: routeChanged,
      routeId: null,
      slotSelection: undefined,
    };
  } else {
    const finalMode: TrainDispatchMode = effectiveDispatchMode;
    const finalPinned = finalMode === 'pinned_slot' ? validPinnedSlotIds : [];
    const targetSlot =
      finalMode === 'pinned_slot'
        ? (timeSlots.find((s) => s.slotId === effectiveSlotId && finalPinned.includes(s.slotId)) ??
            timeSlots.find((s) => s.slotId === finalPinned[0]))
        : effectiveSlotId
          ? timeSlots.find((s) => s.slotId === effectiveSlotId)
          : undefined;

    const shouldSetDispatchMode =
      modeChanged ||
      pinnedChanged ||
      (routeChanged && (live.dispatchMode !== finalMode || live.pinnedSlotIds.length > 0));
    const shouldAssignRoute =
      routeChanged ||
      (Boolean(targetSlot) && targetSlot!.slotId !== live.slotId) ||
      (finalMode === 'pinned_slot' && live.slotId !== null && !finalPinned.includes(live.slotId));

    applyPlan = {
      shouldSetDispatchMode,
      dispatchMode: finalMode,
      pinnedSlotIds: finalPinned,
      shouldAssignRoute,
      routeId: effectiveRouteId,
      slotSelection: targetSlot
        ? {
            slotId: targetSlot.slotId,
            direction: targetSlot.direction,
            tripNo: targetSlot.tripNo,
            departureMin: targetSlot.departureMin,
          }
        : undefined,
    };
  }

  let summaryLabel: string;
  if (!effectiveRouteId) {
    summaryLabel = 'Parkir Depo';
  } else if (needsPinSelection) {
    summaryLabel = 'Pilih min. 1 slot';
  } else {
    let slotSummary: string;
    if (effectiveDispatchMode === 'pinned_slot') {
      if (validPinnedSlotIds.length === 1) {
        const s = timeSlots.find((slot) => slot.slotId === validPinnedSlotIds[0]);
        slotSummary = s ? `${s.departureHHMM} WIB (Pin)` : 'Pin 1 slot';
      } else {
        slotSummary = `Pin ${validPinnedSlotIds.length} slot`;
      }
    } else if (effectiveSlotId) {
      const s = timeSlots.find((slot) => slot.slotId === effectiveSlotId);
      slotSummary = s ? `${s.departureHHMM} WIB` : 'Slot Auto';
    } else {
      slotSummary = 'Slot Auto';
    }
    summaryLabel = routeName ? `${routeName} · ${slotSummary}` : slotSummary;
  }

  return {
    live,
    effectiveRouteId,
    effectiveDispatchMode,
    effectiveSlotId,
    effectivePinnedSlotIds: validPinnedSlotIds,
    hasChanges,
    canApprove,
    needsPinSelection,
    summaryLabel,
    applyPlan,
  };
}
