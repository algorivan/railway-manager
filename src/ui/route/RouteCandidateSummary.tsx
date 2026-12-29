import { X, Zap } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { getRecommendedCommuterFare, isRouteFullyElectrified } from '../../sim/economy';
import {
  computeIdleFitScheduleForTrain,
  getCorridorElectrificationQuote,
  formatMinutesHHMM,
  formatMinutesWithDay,
  getTrainIdleWindowSummary,
  type RouteEfficiencyAnalysis,
} from '../../sim/engine';
import { useGameStore } from '../../store/useGameStore';
import { DataChips } from '../Chips';
import { PriceTag } from '../PriceTag';
import type { GameState } from '../../sim/types';
import type { NewRouteState } from './routePanelState';

interface RouteCandidateSummaryProps {
  game: GameState;
  newRoute: NewRouteState;
  effectiveFrom: string;
  effectiveTo: string;
  isCandidateRoundTrip: boolean;
  candidatePath: { stationIds: string[]; segmentIds: string[]; distanceKm: number };
  candidateEfficiency: RouteEfficiencyAnalysis;
}

/** Ringkasan lintasan calon relasi. */
export function RouteCandidateSummary({
  game,
  newRoute,
  effectiveFrom,
  effectiveTo,
  isCandidateRoundTrip,
  candidatePath,
  candidateEfficiency,
}: RouteCandidateSummaryProps) {
  const electrifyCorridor = useGameStore((s) => s.electrifyCorridor);
  const routeDraftIdleTrainId = useGameStore((s) => s.routeDraftIdleTrainId);
  const clearRouteDraftFromId = useGameStore((s) => s.clearRouteDraftFromId);

  return (
    <div
      className={`ops-inset ${game.tutorialStep === 3 && newRoute.newRouteRedStep === 3 ? 'tutorial-red-box' : ''}`}
    >
      <div className="ops-line">
        <span className="ops-chip">
          {isCandidateRoundTrip
            ? 'Lingkar'
            : newRoute.newRouteServiceType === 'commuter'
              ? 'Komuter'
              : candidateEfficiency.corridorTag}
        </span>
        <span className="ops-chip mono" data-tone={candidateEfficiency.score >= 80 ? 'positive' : 'accent'}>
          {candidateEfficiency.grade} · {candidateEfficiency.score}
        </span>
      </div>
      <dl className="route-demand-kpis">
        <div>
          <dt>Jarak</dt>
          <dd className="mono">{candidatePath.distanceKm} km</dd>
        </div>
        <div>
          <dt>Tempuh</dt>
          <dd className="mono">
            {Math.floor(candidateEfficiency.oneWayMin / 60)}j {candidateEfficiency.oneWayMin % 60}m
          </dd>
        </div>
        <div>
          <dt>Ganda</dt>
          <dd className="mono">{candidateEfficiency.doubleTrackPct}%</dd>
        </div>
      </dl>

      {newRoute.newRouteServiceType === 'commuter' &&
        (() => {
          const laaReady = isRouteFullyElectrified(game, candidatePath.segmentIds);
          const elecQuote = getCorridorElectrificationQuote(game, candidatePath.segmentIds);
          const krlF = candidateEfficiency.krlFeasibility;
          return (
            <div className="krl-new-summary">
              <div className={`krl-new-laa-row${laaReady ? ' is-ready' : ' is-warn'}`}>
                <span className="krl-new-laa-label">
                  <Zap size={12} aria-hidden="true" />
                  {laaReady ? 'LAA 1500V Siap' : `${elecQuote.count} Petak Non-LAA`}
                </span>
                {laaReady ? (
                  <PriceTag
                    amount={getRecommendedCommuterFare(candidatePath.distanceKm)}
                    tone="price"
                    size="xs"
                  />
                ) : (
                  <button
                    type="button"
                    className="game-btn primary u-p-4-8 u-fs-10"
                    disabled={!elecQuote.canElectrify}
                    title={elecQuote.reason}
                    onClick={() => {
                      sfx.click();
                      electrifyCorridor(elecQuote.segmentIds);
                    }}
                  >
                    <Zap size={11} /> Pasang
                    <PriceTag amount={elecQuote.totalCost} tone="price" size="xs" />
                  </button>
                )}
              </div>

              {krlF && (
                <div className="krl-new-kpi-grid mono">
                  <div className="krl-new-kpi-cell">
                    <span>HEADWAY</span>
                    <strong>
                      {krlF.targetPeakHeadwayMin}m · {krlF.targetOffPeakHeadwayMin}m
                    </strong>
                  </div>
                  <div className="krl-new-kpi-cell">
                    <span>ARMADA</span>
                    <strong>{krlF.recommendedPeakFleet} KA</strong>
                  </div>
                  <div className="krl-new-kpi-cell">
                    <span>DEPO KRL</span>
                    <strong>
                      {krlF.nearestUnlockedKrlDepotName
                        ? krlF.nearestUnlockedKrlDepotName.replace(/^Depo\s+KRL\s+/i, '')
                        : 'Terkunci'}
                    </strong>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

      {/* Live Idle-Train PP Rest Window Check when creating a route from an idle trainset! */}
      {routeDraftIdleTrainId &&
        (() => {
          const idleInfo = getTrainIdleWindowSummary(game, routeDraftIdleTrainId);
          const idleFit = computeIdleFitScheduleForTrain(
            game,
            routeDraftIdleTrainId,
            effectiveFrom,
            effectiveTo,
            candidateEfficiency.oneWayMin,
          );
          if (!idleInfo || !idleFit) return null;
          const requiredPpMin = idleFit.ppDurationMin;
          const sharesAnchor =
            idleInfo.anchorStationIds.length === 0 ||
            idleInfo.anchorStationIds.includes(effectiveFrom) ||
            idleInfo.anchorStationIds.includes(effectiveTo);
          const fitsIdle = sharesAnchor && idleFit.fitsCompletely;
          const diffMin = Math.abs(idleFit.usableMin - requiredPpMin);
          const fmtHM = (m: number) => `${Math.floor(m / 60)}j ${m % 60}m`;

          return (
            <div className="ops-inset">
              <div className="ops-section-heading">
                <h3>Rotasi Idle</h3>
                <span className="ops-chip" data-tone={fitsIdle ? 'positive' : 'warning'}>
                  {fitsIdle
                    ? `Sisa ${fmtHM(diffMin)}`
                    : !sharesAnchor
                      ? 'Stasiun ujung berbeda'
                      : `Lewat ${fmtHM(diffMin)}`}
                </span>
                <button
                  type="button"
                  className="game-btn"
                  aria-label="Lepas konteks Rotasi Idle"
                  onClick={clearRouteDraftFromId}
                >
                  <X size={15} />
                </button>
              </div>
              <div className="ops-summary">
                <strong>{idleInfo.trainLabel}</strong>
                <DataChips
                  items={[
                    idleFit.windowRangeHHMM,
                    `PP ${fmtHM(requiredPpMin)}`,
                    `${formatMinutesHHMM(idleFit.schedule.firstDepartureMin)} → ${formatMinutesWithDay(idleFit.schedule.returnDepartureMin)}`,
                    `${idleFit.schedule.tripsPerDay}× PP`,
                  ]}
                />
              </div>
              {idleInfo.stationWindows.length > 1 && (
                <div className="ops-action-row">
                  {idleInfo.stationWindows.map((window) => (
                    <button
                      key={window.stationId}
                      type="button"
                      className="game-btn"
                      aria-pressed={effectiveFrom === window.stationId}
                      onClick={() => newRoute.setFromId(window.stationId)}
                    >
                      {game.stations[window.stationId]?.code ?? window.stationId}{' '}
                      <span className="data-chip mono">{fmtHM(window.idleMin)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
    </div>
  );
}
