import { describe, expect, it } from 'vitest';
import type { RouteDepartureTimeSlotOption } from '../sim/engine';
import type { Trainset } from '../sim/types';
import {
  draftSelectDispatchMode,
  draftSelectRoute,
  draftSelectSlot,
  evaluateTrainAssignDraft,
} from './trainAssignDraft';

const MOCK_SLOTS: RouteDepartureTimeSlotOption[] = [
  {
    slotId: 'out_1',
    tripNo: 1,
    direction: 1,
    departureMin: 420,
    departureHHMM: '07:00',
    arrivalHHMM: '10:00',
    originId: 'GMR',
    originCode: 'GMR',
    destId: 'BD',
    destCode: 'BD',
    directionLabel: 'Ganjil',
    occupiedByTrainNames: [],
    isAvailable: true,
  },
  {
    slotId: 'ret_1',
    tripNo: 1,
    direction: -1,
    departureMin: 660,
    departureHHMM: '11:00',
    arrivalHHMM: '14:00',
    originId: 'BD',
    originCode: 'BD',
    destId: 'GMR',
    destCode: 'GMR',
    directionLabel: 'Genap',
    occupiedByTrainNames: [],
    isAvailable: true,
  },
  {
    slotId: 'out_2',
    tripNo: 2,
    direction: 1,
    departureMin: 900,
    departureHHMM: '15:00',
    arrivalHHMM: '18:00',
    originId: 'GMR',
    originCode: 'GMR',
    destId: 'BD',
    destCode: 'BD',
    directionLabel: 'Ganjil',
    occupiedByTrainNames: [],
    isAvailable: true,
  },
];

function makeTrain(overrides: Partial<Trainset> = {}): Trainset {
  return {
    id: 'ts_1',
    code: 'TS-01',
    name: 'Argo Parahyangan 1',
    livery: 'modern',
    locoSpecId: 'CC206',
    carriageSpecIds: ['K1_EXEC', 'K3_NEWGEN'],
    homeDepotId: 'GMR',
    routeId: null,
    assignedRouteIds: [],
    dispatchMode: 'auto_pool',
    pinnedSlotIds: [],
    direction: 1,
    currentSegmentIndex: 0,
    segmentProgress: 0,
    status: 'parked',
    timerSimSec: 0,
    lastStationId: 'GMR',
    passengersOnboard: { economy: 0, executive: 0, luxury: 0 },
    condition: 100,
    fuelLiters: 3000,
    breakdownFixCost: 0,
    totalKm: 0,
    tripsCompleted: 0,
    delayMin: 0,
    ...overrides,
  };
}

describe('trainAssignDraft', () => {
  it('stages route + specific slot choice until approved without mutating train', () => {
    const train = makeTrain();
    let draft = draftSelectRoute(train, 'r_gmr_bd');
    expect(draft).not.toBeNull();

    const evalAfterRoute = evaluateTrainAssignDraft(train, draft, MOCK_SLOTS, 'Parahyangan');
    expect(evalAfterRoute.hasChanges).toBe(true);
    expect(evalAfterRoute.canApprove).toBe(true);
    expect(evalAfterRoute.applyPlan.shouldAssignRoute).toBe(true);
    expect(evalAfterRoute.applyPlan.routeId).toBe('r_gmr_bd');
    expect(evalAfterRoute.applyPlan.slotSelection).toBeUndefined();
    expect(evalAfterRoute.summaryLabel).toBe('Parahyangan · Slot Auto');

    draft = draftSelectSlot(train, draft, 'out_2');
    const evalAfterSlot = evaluateTrainAssignDraft(train, draft, MOCK_SLOTS, 'Parahyangan');
    expect(evalAfterSlot.hasChanges).toBe(true);
    expect(evalAfterSlot.canApprove).toBe(true);
    expect(evalAfterSlot.applyPlan.slotSelection?.slotId).toBe('out_2');
    expect(evalAfterSlot.applyPlan.slotSelection?.departureMin).toBe(900);
    expect(evalAfterSlot.summaryLabel).toBe('Parahyangan · 15:00 WIB');
  });

  it('requires at least one slot in pinned_slot mode before approving', () => {
    const train = makeTrain({
      routeId: 'r_gmr_bd',
      assignedRouteIds: ['r_gmr_bd'],
      assignedSlotId: 'out_1',
      status: 'waiting_schedule',
    });

    let draft = draftSelectDispatchMode(train, null, 'pinned_slot');
    let evaluated = evaluateTrainAssignDraft(train, draft, MOCK_SLOTS, 'Parahyangan');
    expect(evaluated.hasChanges).toBe(true);
    expect(evaluated.canApprove).toBe(true);
    expect(evaluated.effectivePinnedSlotIds).toEqual(['out_1']);
    expect(evaluated.applyPlan.shouldSetDispatchMode).toBe(true);
    expect(evaluated.applyPlan.shouldAssignRoute).toBe(false);

    // Pin a second slot
    draft = draftSelectSlot(train, draft, 'ret_1');
    evaluated = evaluateTrainAssignDraft(train, draft, MOCK_SLOTS, 'Parahyangan');
    expect(evaluated.effectivePinnedSlotIds).toEqual(['out_1', 'ret_1']);
    expect(evaluated.summaryLabel).toBe('Parahyangan · Pin 2 slot');

    // Unpin both slots -> blocks approval until a slot is picked
    draft = draftSelectSlot(train, draft, 'out_1');
    draft = draftSelectSlot(train, draft, 'ret_1');
    evaluated = evaluateTrainAssignDraft(train, draft, MOCK_SLOTS, 'Parahyangan');
    expect(evaluated.needsPinSelection).toBe(true);
    expect(evaluated.canApprove).toBe(false);
  });

  it('stages parking at depot and clears changes when reverted to live route', () => {
    const train = makeTrain({
      routeId: 'r_gmr_bd',
      assignedRouteIds: ['r_gmr_bd'],
      assignedSlotId: 'out_1',
      status: 'running',
    });

    const parkDraft = draftSelectRoute(train, '');
    const parkEval = evaluateTrainAssignDraft(train, parkDraft, [], undefined);
    expect(parkEval.hasChanges).toBe(true);
    expect(parkEval.canApprove).toBe(true);
    expect(parkEval.applyPlan.shouldAssignRoute).toBe(true);
    expect(parkEval.applyPlan.routeId).toBeNull();
    expect(parkEval.summaryLabel).toBe('Parkir Depo');

    const revertDraft = draftSelectRoute(train, 'r_gmr_bd');
    expect(revertDraft).toBeNull();
    const revertEval = evaluateTrainAssignDraft(train, revertDraft, MOCK_SLOTS, 'Parahyangan');
    expect(revertEval.hasChanges).toBe(false);
  });
});
