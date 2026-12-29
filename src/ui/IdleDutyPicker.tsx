import { DataChips } from './Chips';
import { useState } from 'react';
import { Check, Plus, Repeat, Route as RouteIcon, X } from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  evaluateTrainMultiRouteAssignment,
  type RouteDepartureTimeSlotOption,
  getRouteDepartureTimeSlots,
  getTrainAssignedRouteIds,
  getTrainIdleWindowSummary,
} from '../sim/engine';
import type { GameState, Trainset } from '../sim/types';
import { useGameStore } from '../store/useGameStore';

function formatHM(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}j ${m}m` : `${m}m`;
}

export function DepartureSlotTile({
  slot,
  selected,
  status,
  disabled,
  note,
  onClick,
}: {
  slot: RouteDepartureTimeSlotOption;
  selected: boolean;
  status: string;
  disabled?: boolean;
  note?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="ops-slot"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="ops-slot-heading">
        <strong className="mono">{slot.departureHHMM} <small>WIB</small></strong>
        <span className="ops-chip" data-tone={selected ? 'accent' : slot.isAvailable ? 'positive' : 'warning'}>{status}</span>
      </span>
      <DataChips items={[`#${slot.tripNo}`, `${slot.originCode} → ${slot.destCode}`]} />
      {note && (
        <span className="ops-slot-occupant" style={{ color: 'var(--cobalt)' }} title={note}>{note}</span>
      )}
      {!note && !slot.isAvailable && slot.occupiedByTrainNames[0] && (
        <span className="ops-slot-occupant" title={slot.occupiedByTrainNames[0]}>{slot.occupiedByTrainNames[0]}</span>
      )}
    </button>
  );
}

export function IdleRouteSlotSelector({
  game,
  trainId,
  routeId,
  compatibleTripNos,
  sharedStationId,
  onCancel,
  onApprove,
}: {
  game: GameState;
  trainId: string;
  routeId: string;
  compatibleTripNos: number[];
  sharedStationId: string | null;
  onCancel: () => void;
  onApprove: (selectedSlotIds: string[]) => void;
}) {
  const allSlots = getRouteDepartureTimeSlots(game, routeId, trainId);
  const compatTripSet = new Set(compatibleTripNos);
  const tripMatched =
    compatTripSet.size > 0 ? allSlots.filter((s) => compatTripSet.has(s.tripNo)) : allSlots;
  const hubMatched = sharedStationId
    ? tripMatched.filter((s) => s.originId === sharedStationId)
    : tripMatched;
  const eligibleSlots = hubMatched.length > 0 ? hubMatched : tripMatched.length > 0 ? tripMatched : allSlots;

  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    const freeSlots = eligibleSlots.filter((s) => s.isAvailable);
    if (freeSlots.length > 0) return freeSlots.map((s) => s.slotId);
    return eligibleSlots[0] ? [eligibleSlots[0].slotId] : [];
  });

  const toggleSlot = (slotId: string) => {
    sfx.click();
    setSelectedIds((prev) =>
      prev.includes(slotId) ? prev.filter((id) => id !== slotId) : [...prev, slotId]
    );
  };

  return (
    <div className="ops-inset ops-idle-slot-picker">
      <div className="ops-section-heading"><h4>Slot Keberangkatan Idle</h4></div>
      <div className="ops-slot-grid">
        {eligibleSlots.map((slot) => {
          const selected = selectedIds.includes(slot.slotId);
          return (
            <DepartureSlotTile
              key={slot.slotId}
              slot={slot}
              selected={selected}
              status={selected ? 'Dipilih' : slot.isAvailable ? 'Kosong' : 'Terisi'}
              onClick={() => toggleSlot(slot.slotId)}
            />
          );
        })}
      </div>

      <div className="ops-action-row ops-actions-end">
        <button
          type="button"
          className="game-btn"
          onClick={() => {
            sfx.click();
            onCancel();
          }}
        >
          Batal
        </button>
        <button
          type="button"
          className="game-btn primary"
          disabled={selectedIds.length === 0}
          onClick={() => onApprove(selectedIds)}
        >
          <Check size={10} /> Setujui
        </button>
      </div>
    </div>
  );
}

export function IdleDutyPicker({
  game,
  train,
  onAfterCreateRoute,
}: {
  game: GameState;
  train: Trainset;
  onAfterCreateRoute?: () => void;
}) {
  const addRouteToTrainsetRoster = useGameStore((s) => s.addRouteToTrainsetRoster);
  const adaptRouteForIdleTrain = useGameStore((s) => s.adaptRouteForIdleTrain);
  const removeRouteFromTrainsetRoster = useGameStore((s) => s.removeRouteFromTrainsetRoster);
  const openRouteBuilderFromStation = useGameStore((s) => s.openRouteBuilderFromStation);
  const [pickingRouteId, setPickingRouteId] = useState<string | null>(null);

  const rosteredIds = getTrainAssignedRouteIds(train).filter((rid) => Boolean(game.routes[rid]));
  const idleSummary = getTrainIdleWindowSummary(game, train.id);
  const anchorStationIds = idleSummary?.anchorStationIds ?? (train.lastStationId ? [train.lastStationId] : []);
  const anchorSet = new Set(anchorStationIds);
  const stationWindows = idleSummary?.stationWindows ?? [];
  const currentStationWin =
    stationWindows.find((w) => w.stationId === train.lastStationId) ?? stationWindows[0];
  const anchorStationId = currentStationWin?.stationId || train.lastStationId || anchorStationIds[0] || '';
  const anchorCode = game.stations[anchorStationId]?.code ?? anchorStationId;
  const waitMin =
    train.status === 'waiting_schedule' || train.status === 'turnaround'
      ? Math.max(0, Math.round(train.timerSimSec / 60))
      : 0;

  // Show ALL candidate routes connected to EITHER origin or terminus of this trainset (never slice off terminus routes!)
  const candidateRoutes = Object.values(game.routes)
    .filter((r) => {
      if (rosteredIds.includes(r.id) || r.stationIds.length < 2) return false;
      const rOrig = r.stationIds[0];
      const rDest = r.stationIds[r.stationIds.length - 1];
      return anchorSet.size === 0 || anchorSet.has(rOrig) || anchorSet.has(rDest);
    })
    .map((route) => ({
      route,
      check: evaluateTrainMultiRouteAssignment(game, train.id, route.id),
    }))
    .sort((a, b) => {
      const rank = (c: typeof a.check) => (c.compatible ? 0 : c.canAdaptFrequency ? 1 : 2);
      const rDiff = rank(a.check) - rank(b.check);
      if (rDiff !== 0) return rDiff;
      return a.route.name.localeCompare(b.route.name);
    });

  return (
    <div className="ops-inset">
      <div className="ops-section-heading">
        <h3 className="ops-action-row"><Repeat size={14} /> Rotasi Idle</h3>
        <span className="ops-chip mono">
          {waitMin > 0
            ? `Sisa ${formatHM(waitMin)} · ${anchorCode}${currentStationWin ? ` (${currentStationWin.rangeHHMM})` : ''}`
            : currentStationWin
              ? `${anchorCode} ${formatHM(currentStationWin.idleMin)} (${currentStationWin.rangeHHMM})`
              : anchorCode}
        </span>
      </div>

      {rosteredIds.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {rosteredIds.map((rid, idx) => {
            const r = game.routes[rid];
            if (!r) return null;
            const isActive = train.routeId === rid;
            return (
              <span
                key={rid}
                className="badge-tag"
                style={{
                  background: isActive ? 'var(--cobalt)' : 'var(--surface)',
                  color: isActive ? '#ffffff' : 'var(--ink)',
                  border: `1px solid ${isActive ? 'var(--cobalt)' : 'var(--rule)'}`,
                  fontSize: 9.5,
                  gap: 4,
                  padding: '2px 6px',
                }}
              >
                <span>
                  {isActive ? '▶ ' : '⇄ '}
                  {r.name}
                  {idx === 0 && rosteredIds.length > 1 ? ' · UTAMA' : ''}
                </span>
                {rosteredIds.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Lepas ${r.name}`}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: isActive ? '#fde68a' : 'var(--vermilion)',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                    }}
                    onClick={() => removeRouteFromTrainsetRoster(train.id, rid)}
                  >
                    <X size={10} />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      )}

      {candidateRoutes.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 240, overflowY: 'auto' }}>
          {candidateRoutes.map(({ route: r, check }) => {
            const isPicking = pickingRouteId === r.id;
            const sharedCode = check.sharedStationId
              ? (game.stations[check.sharedStationId]?.code ?? check.sharedStationId)
              : null;
            return (
              <div key={r.id} className="ops-inset ops-idle-candidate"
                data-state={isPicking ? 'selected' : check.canAdaptFrequency && !check.compatible ? 'warning' : 'neutral'}>
                <div className="ops-line">
                  <div className="ops-summary">
                    <strong>{r.name}</strong>
                    <DataChips
                      items={[
                        `${game.stations[r.stationIds[0]]?.code ?? r.stationIds[0]} → ${game.stations[r.stationIds.at(-1) ?? '']?.code ?? r.stationIds.at(-1)}`,
                        sharedCode,
                        check.candidateWindowSummary,
                      ]}
                    />
                  </div>
                  {check.compatible ? (
                    <button
                      type="button"
                      className="game-btn primary"
                      aria-expanded={isPicking}
                      onClick={() => {
                        sfx.click();
                        setPickingRouteId(isPicking ? null : r.id);
                      }}
                    >
                      <Plus size={10} /> Dinas Idle
                    </button>
                  ) : check.canAdaptFrequency ? (
                    <button
                      type="button"
                      className="game-btn primary"
                      style={{ padding: '3px 7px', fontSize: 9.5, flexShrink: 0 }}
                      onClick={() => adaptRouteForIdleTrain(train.id, r.id)}
                    >
                      <Plus size={10} /> 1 Frekuensi
                    </button>
                  ) : (
                    <span className="mono" style={{ fontSize: 9, color: 'var(--muted)', flexShrink: 0 }}>
                      Bentrok
                    </span>
                  )}
                </div>

                {isPicking && check.compatible && (
                  <IdleRouteSlotSelector
                    game={game}
                    trainId={train.id}
                    routeId={r.id}
                    compatibleTripNos={check.compatibleTripNos}
                    sharedStationId={check.sharedStationId}
                    onCancel={() => setPickingRouteId(null)}
                    onApprove={(slotIds) => {
                      addRouteToTrainsetRoster(train.id, r.id, slotIds);
                      setPickingRouteId(null);
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ fontSize: 10, color: 'var(--muted)' }}>
          Belum ada relasi terhubung di {anchorStationIds.map((id) => game.stations[id]?.code ?? id).join(', ')}
        </div>
      )}

      {anchorStationIds.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {anchorStationIds.map((stId) => {
            const stCode = game.stations[stId]?.code ?? stId;
            const win = stationWindows.find((w) => w.stationId === stId);
            return (
              <button
                key={stId}
                type="button"
                className="game-btn"
                style={{
                  flex: 1,
                  minWidth: 115,
                  padding: '5px 7px',
                  fontSize: 9.5,
                  color: 'var(--cobalt)',
                  borderColor: 'var(--cobalt)',
                }}
                onClick={() => {
                  sfx.click();
                  onAfterCreateRoute?.();
                  openRouteBuilderFromStation(stId, train.id);
                }}
              >
                <RouteIcon size={10} /> + Relasi {stCode}
                {win ? ` (${formatHM(win.idleMin)})` : ''}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
