import { useState } from 'react';
import { Check, Plus, Repeat, Route as RouteIcon, X } from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  evaluateTrainMultiRouteAssignment,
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
    const firstFree = eligibleSlots.find((s) => s.isAvailable) ?? eligibleSlots[0];
    return firstFree ? [firstFree.slotId] : [];
  });

  const toggleSlot = (slotId: string) => {
    sfx.click();
    setSelectedIds((prev) =>
      prev.includes(slotId) ? prev.filter((id) => id !== slotId) : [...prev, slotId]
    );
  };

  return (
    <div
      style={{
        marginTop: 5,
        paddingTop: 5,
        borderTop: '1px solid var(--rule-soft)',
        display: 'flex',
        flexDirection: 'column',
        gap: 5,
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(128px, 1fr))',
          gap: 4,
        }}
      >
        {eligibleSlots.map((slot) => {
          const isSelected = selectedIds.includes(slot.slotId);
          return (
            <button
              key={slot.slotId}
              type="button"
              className={`game-btn${isSelected ? ' primary' : ''}`}
              style={{
                padding: '4px 6px',
                fontSize: 9,
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: 1,
                textAlign: 'left',
                opacity: !slot.isAvailable && !isSelected ? 0.72 : 1,
              }}
              onClick={() => toggleSlot(slot.slotId)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 4 }}>
                <strong className="mono" style={{ fontSize: 10 }}>
                  {slot.departureHHMM}
                </strong>
                <span
                  className="mono"
                  style={{
                    fontSize: 8,
                    fontWeight: 800,
                    color: isSelected
                      ? '#fde68a'
                      : slot.isAvailable
                        ? 'var(--emerald)'
                        : 'var(--amber)',
                  }}
                >
                  {isSelected ? '● PILIH' : slot.isAvailable ? 'Kosong' : 'Terisi'}
                </span>
              </div>
              <div className="mono" style={{ fontSize: 8.5, opacity: 0.9 }}>
                #{slot.tripNo} {slot.originCode}→{slot.destCode}
              </div>
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
        <button
          type="button"
          className="game-btn"
          style={{ padding: '3px 7px', fontSize: 9.5 }}
          onClick={() => {
            sfx.click();
            onCancel();
          }}
        >
          Batal
        </button>
        <button
          type="button"
          className="game-btn success"
          style={{ padding: '3px 8px', fontSize: 9.5 }}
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
    <div className="tsd-idle-panel">
      <div className="tsd-idle-head">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 800, color: '#0f766e' }}>
          <Repeat size={12} /> DINAS IDLE
        </span>
        <span className="mono" style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)' }}>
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
              <div
                key={r.id}
                style={{
                  padding: '5px 7px',
                  background: 'var(--surface)',
                  border: `1px solid ${
                    isPicking
                      ? 'var(--cobalt)'
                      : check.compatible
                        ? 'rgba(15,118,110,0.45)'
                        : check.canAdaptFrequency
                          ? 'var(--amber)'
                          : 'var(--rule-soft)'
                  }`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontSize: 10.5,
                        fontWeight: 800,
                        color: check.compatible || check.canAdaptFrequency ? 'var(--ink)' : 'var(--muted)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {r.name}{' '}
                      <span className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                        {game.stations[r.stationIds[0]]?.code ?? r.stationIds[0]}↔
                        {game.stations[r.stationIds[r.stationIds.length - 1]]?.code ?? r.stationIds[r.stationIds.length - 1]}
                      </span>
                    </div>
                    <div className="mono" style={{ fontSize: 9, color: 'var(--muted)' }}>
                      {sharedCode ? `${sharedCode} · ` : ''}
                      {check.candidateWindowSummary}
                    </div>
                  </div>
                  {check.compatible ? (
                    <button
                      type="button"
                      className={`game-btn ${isPicking ? 'primary' : 'success'}`}
                      style={{ padding: '3px 7px', fontSize: 9.5, flexShrink: 0 }}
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
                      ⚡ +1 Frek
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
          Belum ada relasi terhubung di {anchorStationIds.map((id) => game.stations[id]?.code ?? id).join(' / ')}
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
