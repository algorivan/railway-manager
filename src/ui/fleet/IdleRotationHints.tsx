import { ChevronDown, Plus } from 'lucide-react';
import { evaluateTrainMultiRouteAssignment, type IdleRotationRecommendationSummary } from '../../sim/engine';
import { useGameStore } from '../../store/useGameStore';
import { DataChips } from '../Chips';
import { InfoGuideButton } from '../GuidebookPanel';
import { IdleRouteSlotSelector } from '../IdleDutyPicker';
import type { GameState } from '../../sim/types';
import type { TrainAssignState } from './fleetPanelState';

interface IdleRotationHintsProps {
  game: GameState;
  assign: TrainAssignState;
  idleRecs: IdleRotationRecommendationSummary;
}

/** Saran memakai rangkaian yang sedang menganggur. */
export function IdleRotationHints({ game, assign, idleRecs }: IdleRotationHintsProps) {
  const openRouteBuilderFromStation = useGameStore((s) => s.openRouteBuilderFromStation);
  const addRouteToTrainsetRoster = useGameStore((s) => s.addRouteToTrainsetRoster);
  const { matches, idleTrainHints } = idleRecs;
  const hasMatches = matches.length > 0;
  return (
    <details className="game-card ops-idle-card fleet-idle-dropdown" open={hasMatches}>
      <summary className="fleet-idle-summary">
        <div className="ops-section-heading">
          <h3>Rotasi Idle</h3>
          <InfoGuideButton topic="ops" label="" />
          <span className="ops-chip mono" data-tone={hasMatches ? 'positive' : 'neutral'}>
            {hasMatches
              ? `${matches.length} siap`
              : idleTrainHints.length > 0
                ? `${idleTrainHints.length} idle`
                : 'Kosong'}
          </span>
        </div>
        <ChevronDown size={13} className="fleet-idle-chevron" aria-hidden="true" />
      </summary>
      <div className="fleet-idle-body">
        {hasMatches
          ? matches.slice(0, 4).map((match) => {
              const choosing =
                assign.idleSlotPickTarget?.trainId === match.trainsetId &&
                assign.idleSlotPickTarget.routeId === match.candidateRouteId;
              const fit = choosing
                ? evaluateTrainMultiRouteAssignment(game, match.trainsetId, match.candidateRouteId)
                : null;
              return (
                <div className="ops-inset" key={`${match.trainsetId}-${match.candidateRouteId}`}>
                  <div className="ops-line">
                    <div className="ops-summary">
                      <strong>{match.trainLabel}</strong>
                      <DataChips
                        items={[
                          match.candidateRouteName,
                          match.candidateCorridor,
                          match.sharedStationId,
                          match.candidateWindowSummary,
                        ]}
                      />
                    </div>
                    <button
                      type="button"
                      className="game-btn primary"
                      aria-expanded={choosing}
                      onClick={() =>
                        assign.setIdleSlotPickTarget(
                          choosing ? null : { trainId: match.trainsetId, routeId: match.candidateRouteId },
                        )
                      }
                    >
                      Pilih Slot
                    </button>
                  </div>
                  {fit && (
                    <IdleRouteSlotSelector
                      game={game}
                      trainId={match.trainsetId}
                      routeId={match.candidateRouteId}
                      compatibleTripNos={fit.compatibleTripNos}
                      sharedStationId={fit.sharedStationId}
                      onCancel={() => assign.setIdleSlotPickTarget(null)}
                      onApprove={(slotIds) => {
                        addRouteToTrainsetRoster(match.trainsetId, match.candidateRouteId, slotIds);
                        assign.setIdleSlotPickTarget(null);
                      }}
                    />
                  )}
                </div>
              );
            })
          : idleTrainHints.slice(0, 3).map((hint) => (
              <div className="ops-inset ops-line" key={hint.trainsetId}>
                <div className="ops-summary">
                  <strong>{hint.trainLabel}</strong>
                  <span className="mono">Idle {hint.idleHoursPerDay} jam / hari</span>
                </div>
                <div className="ops-action-row">
                  {hint.anchorStationIds.slice(0, 2).map((stationId) => (
                    <button
                      key={stationId}
                      type="button"
                      className="game-btn"
                      onClick={() => openRouteBuilderFromStation(stationId, hint.trainsetId)}
                    >
                      <Plus size={14} /> Relasi {game.stations[stationId]?.code ?? stationId}
                    </button>
                  ))}
                </div>
              </div>
            ))}
        {!hasMatches && !idleTrainHints.length && <span className="ops-meta">Belum ada trainset idle.</span>}
      </div>
    </details>
  );
}
