import { ChevronDown, X } from 'lucide-react';
import { evaluateTrainMultiRouteAssignment } from '../../sim/engine';
import { useGameStore } from '../../store/useGameStore';
import { IdleRouteSlotSelector } from '../IdleDutyPicker';
import type { GameState, Route, Trainset } from '../../sim/types';
import type { TrainAssignState } from './fleetPanelState';

interface IdleRosterSectionProps {
  game: GameState;
  assign: TrainAssignState;
  routes: Route[];
  t: Trainset;
  rosteredIds: string[];
  canAssign: boolean;
}

/** Relasi tambahan untuk mengisi waktu kosong. */
export function IdleRosterSection({
  game,
  assign,
  routes,
  t,
  rosteredIds,
  canAssign,
}: IdleRosterSectionProps) {
  const addRouteToTrainsetRoster = useGameStore((s) => s.addRouteToTrainsetRoster);
  const adaptRouteForIdleTrain = useGameStore((s) => s.adaptRouteForIdleTrain);
  const removeRouteFromTrainsetRoster = useGameStore((s) => s.removeRouteFromTrainsetRoster);
  const anchorIds = new Set<string>();
  for (const rid of rosteredIds) {
    const rr = game.routes[rid];
    if (!rr || rr.stationIds.length < 2) continue;
    anchorIds.add(rr.stationIds[0]);
    anchorIds.add(rr.stationIds[rr.stationIds.length - 1]);
  }
  const otherRoutes = routes.filter((r) => {
    if (rosteredIds.includes(r.id) || r.stationIds.length < 2) return false;
    return anchorIds.has(r.stationIds[0]) || anchorIds.has(r.stationIds[r.stationIds.length - 1]);
  });
  const evaluated = otherRoutes
    .map((r) => ({
      route: r,
      check: evaluateTrainMultiRouteAssignment(game, t.id, r.id),
    }))
    .sort((a, b) => {
      const rank = (c: typeof a.check) => (c.compatible ? 0 : c.canAdaptFrequency ? 1 : 2);
      return rank(a.check) - rank(b.check);
    });
  const readyIdleCount = evaluated.filter(({ check }) => check.compatible || check.canAdaptFrequency).length;
  const shouldOpenByDefault = readyIdleCount > 0 || rosteredIds.length > 1;
  return (
    <details className="ops-inset fleet-idle-dropdown" open={shouldOpenByDefault}>
      <summary className="fleet-idle-summary">
        <div className="ops-section-heading">
          <h3>Rotasi Idle</h3>
          <span className="ops-chip mono" data-tone={readyIdleCount > 0 ? 'positive' : 'neutral'}>
            {readyIdleCount > 0
              ? `${readyIdleCount} siap`
              : rosteredIds.length > 1
                ? `${rosteredIds.length} relasi`
                : 'Tidak tersedia'}
          </span>
        </div>
        <ChevronDown size={13} className="fleet-idle-chevron" aria-hidden="true" />
      </summary>

      <div className="fleet-idle-body">
        {/* Active Roster Chips */}
        <div className="u-flex u-wrap u-gap-4">
          {rosteredIds.map((rid) => {
            const rr = game.routes[rid];
            if (!rr) return null;
            const isNowActive = t.routeId === rid;
            return (
              <span
                key={rid}
                className="badge-tag u-fs-9-5 u-gap-4 u-p-2-6"
                style={{
                  background: isNowActive ? 'var(--cobalt)' : '#ffffff',
                  color: isNowActive ? '#ffffff' : 'var(--ink)',
                  border: `1px solid ${isNowActive ? 'var(--cobalt)' : 'var(--rule)'}`,
                }}
              >
                <span>
                  {isNowActive ? '▶ ' : ''}
                  {rr.name} ({rr.stationIds[0]}↔{rr.stationIds[rr.stationIds.length - 1]})
                </span>
                {rosteredIds.length > 1 && (
                  <button
                    className="u-iflex u-border-none u-bg-none u-pointer u-items-center"
                    type="button"
                    title={`Lepas ${rr.name} dari rotasi dinas`}
                    style={{ color: isNowActive ? '#fde68a' : 'var(--vermilion)', padding: 0 }}
                    onClick={() => removeRouteFromTrainsetRoster(t.id, rid)}
                  >
                    <X size={10} />
                  </button>
                )}
              </span>
            );
          })}
        </div>

        {otherRoutes.length === 0 ? (
          <div className="u-fs-9-5 u-c-muted">
            Belum ada relasi terhubung di{' '}
            {Array.from(anchorIds)
              .map((id) => game.stations[id]?.code ?? id)
              .join(' · ')}
          </div>
        ) : (
          <div className="u-col u-gap-4">
            {evaluated.map(({ route: r, check }) => {
              const isPickingIdle =
                assign.idleSlotPickTarget?.trainId === t.id && assign.idleSlotPickTarget?.routeId === r.id;
              return (
                <div
                  key={r.id}
                  className="ops-inset ops-idle-candidate"
                  data-state={
                    isPickingIdle
                      ? 'selected'
                      : check.canAdaptFrequency && !check.compatible
                        ? 'warning'
                        : 'neutral'
                  }
                >
                  <div className="ops-line">
                    <div className="ops-summary">
                      <strong>{r.name}</strong>
                      <span className="mono">
                        {r.stationIds[0]} ↔ {r.stationIds.at(-1)} · {check.candidateWindowSummary}
                      </span>
                    </div>
                    <div className="ops-action-row">
                      {check.partialSlotFit && (
                        <span className="ops-chip mono">Slot {check.compatibleTripNos.join(' · ')}</span>
                      )}
                      {check.compatible ? (
                        <button
                          type="button"
                          className="game-btn primary"
                          aria-expanded={isPickingIdle}
                          disabled={!canAssign}
                          onClick={() =>
                            assign.setIdleSlotPickTarget(
                              isPickingIdle ? null : { trainId: t.id, routeId: r.id },
                            )
                          }
                        >
                          Pilih Slot
                        </button>
                      ) : check.canAdaptFrequency ? (
                        <button
                          type="button"
                          className="game-btn"
                          disabled={!canAssign}
                          onClick={() => adaptRouteForIdleTrain(t.id, r.id)}
                        >
                          +1 Frekuensi
                        </button>
                      ) : (
                        <span className="ops-chip" data-tone="warning">
                          Bentrok
                        </span>
                      )}
                    </div>
                  </div>

                  {isPickingIdle && check.compatible && canAssign && (
                    <IdleRouteSlotSelector
                      game={game}
                      trainId={t.id}
                      routeId={r.id}
                      compatibleTripNos={check.compatibleTripNos}
                      sharedStationId={check.sharedStationId}
                      onCancel={() => assign.setIdleSlotPickTarget(null)}
                      onApprove={(slotIds) => {
                        addRouteToTrainsetRoster(t.id, r.id, slotIds);
                        assign.setIdleSlotPickTarget(null);
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </details>
  );
}
