import type { RefObject } from 'react';
import { sfx } from '../../audio/sfx';
import { getRouteSlotCoverageSummary, type RouteDepartureTimeSlotOption } from '../../sim/engine';
import { DepartureSlotTile } from '../IdleDutyPicker';
import {
  draftSelectDispatchMode,
  draftSelectSlot,
  type EvaluatedTrainAssignDraft,
} from '../trainAssignDraft';
import type { GameState, Trainset } from '../../sim/types';
import type { TrainAssignState } from './fleetPanelState';

interface DepartureSlotPickerProps {
  game: GameState;
  assign: TrainAssignState;
  slotSectionRef: RefObject<HTMLDivElement | null>;
  t: Trainset;
  canAssign: boolean;
  activeRouteIdForSlots: string;
  timeSlots: RouteDepartureTimeSlotOption[];
  evalDraft: EvaluatedTrainAssignDraft;
  isTutAssignTarget: boolean;
}

/** Pilihan jam berangkat dan cara dinas. */
export function DepartureSlotPicker({
  game,
  assign,
  slotSectionRef,
  t,
  canAssign,
  activeRouteIdForSlots,
  timeSlots,
  evalDraft,
  isTutAssignTarget,
}: DepartureSlotPickerProps) {
  const dispatchMode = evalDraft.effectiveDispatchMode;
  const pinnedSet = new Set(evalDraft.effectivePinnedSlotIds);
  const slotCoverage = getRouteSlotCoverageSummary(
    game,
    activeRouteIdForSlots,
    {
      dispatchMode,
      startSlotId: evalDraft.effectiveSlotId,
      pinnedSlotIds: evalDraft.effectivePinnedSlotIds,
    },
    t.id,
  );
  const cycleSlotSet = new Set(slotCoverage.draftCycleSlotIds);
  const activeAnchorSlotId =
    dispatchMode === 'pinned_slot'
      ? null
      : (evalDraft.effectiveSlotId ?? slotCoverage.draftCycleSlotIds[0] ?? null);
  const trainsAfterAssign =
    slotCoverage.assignedOtherTrainsets + (slotCoverage.draftCycleSlotIds.length > 0 ? 1 : 0);
  return (
    <div
      ref={slotSectionRef}
      tabIndex={-1}
      className={`ops-inset ${isTutAssignTarget && evalDraft.hasChanges ? 'tutorial-red-box' : ''}`}
      style={{ outline: 'none' }}
    >
      {isTutAssignTarget && evalDraft.hasChanges && (
        <span className="tutorial-red-tag">2. Cek Slot Jam Berangkat</span>
      )}
      <div className="ops-section-heading">
        <h3>Slot Keberangkatan</h3>
        <div className="ops-action-row">
          {(['auto_pool', 'pinned_slot'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className="game-btn"
              aria-pressed={dispatchMode === mode}
              onClick={() => {
                sfx.click();
                assign.setAssignDraft((prev) => draftSelectDispatchMode(t, prev, mode));
              }}
            >
              {mode === 'auto_pool' ? 'Auto' : 'Pilih Slot'}
            </button>
          ))}
        </div>
      </div>
      <div
        className="u-row u-between u-wrap u-gap-6 u-p-5-8 u-fs-10 u-fw-700 u-c-ink"
        style={{
          borderRadius: 7,
          background:
            slotCoverage.uncoveredSlotIds.length === 0
              ? 'rgba(16, 185, 129, 0.12)'
              : 'rgba(245, 158, 11, 0.12)',
          border: `1px solid ${
            slotCoverage.uncoveredSlotIds.length === 0
              ? 'rgba(16, 185, 129, 0.35)'
              : 'rgba(245, 158, 11, 0.38)'
          }`,
        }}
      >
        <span className="mono">
          Terjadwal: {slotCoverage.coveredAfterAssignCount}/{slotCoverage.totalSlots} slot ·{' '}
          {trainsAfterAssign}/{slotCoverage.requiredTrainsets} rangkaian
        </span>
        <span
          className="u-fw-800"
          style={{
            color: slotCoverage.uncoveredSlotIds.length === 0 ? 'var(--emerald)' : '#b45309',
          }}
        >
          {slotCoverage.uncoveredSlotIds.length === 0
            ? 'Semua jadwal relasi terpenuhi'
            : `${slotCoverage.uncoveredSlotIds.length} slot kosong · butuh ${slotCoverage.remainingTrainsetsNeeded} rangkaian baru`}
        </span>
      </div>
      <div className="ops-slot-grid">
        {timeSlots.map((slot) => {
          const isLiveAnchor =
            evalDraft.live.routeId === evalDraft.effectiveRouteId && evalDraft.live.slotId === slot.slotId;
          const pinned = dispatchMode === 'pinned_slot' && pinnedSet.has(slot.slotId);
          const isAnchorSlot = dispatchMode !== 'pinned_slot' && activeAnchorSlotId === slot.slotId;
          const isCycleCovered =
            dispatchMode !== 'pinned_slot' && cycleSlotSet.has(slot.slotId) && !isAnchorSlot;
          const selected = dispatchMode === 'pinned_slot' ? pinned : isAnchorSlot || isCycleCovered;
          const status = pinned
            ? 'Terkunci'
            : isLiveAnchor && isAnchorSlot
              ? 'Aktif'
              : isAnchorSlot
                ? 'Dipilih'
                : isCycleCovered
                  ? 'Terjadwal'
                  : slot.isAvailable
                    ? 'Kosong'
                    : 'Terisi';
          const cycleNote = isCycleCovered ? 'Otomatis dijalani rangkaian ini' : undefined;
          return (
            <DepartureSlotTile
              key={slot.slotId}
              slot={slot}
              selected={selected}
              status={status}
              note={cycleNote}
              disabled={!canAssign || (!slot.isAvailable && !selected)}
              onClick={() => {
                sfx.click();
                assign.setAssignDraft((prev) => draftSelectSlot(t, prev, slot.slotId));
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
