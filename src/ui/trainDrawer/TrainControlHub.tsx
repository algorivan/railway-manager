import { quoteFullLocoService } from '../../sim/locoWear';
import { PriceTag } from '../PriceTag';
import { Play, RotateCcw, ShieldAlert } from 'lucide-react';
import { evaluateTrainMaintenance } from '../../sim/engine';
import { LOCO_CATALOG } from '../../sim/javaData';
import type { GameState, Trainset } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { TrainJourneyPlan } from '../TrainJourneyPlan';
import { DisturbanceActions } from './DisturbanceActions';
import { PlatformSwitcher } from './PlatformSwitcher';

interface TrainControlHubProps {
  game: GameState;
  train: Trainset;
}

/** Kendali manual: posisi peron, tindakan PPKA, gangguan, dan ubah perjalanan. */
export function TrainControlHub({ game, train }: TrainControlHubProps) {
  const shortTurnTrain = useGameStore((s) => s.shortTurnTrain);
  const ppkaEmergencyReleaseTrain = useGameStore((s) => s.ppkaEmergencyReleaseTrain);
  const deployLocoToStationDepot = useGameStore((s) => s.deployLocoToStationDepot);
  const swapTrainsetLocoAtTerminus = useGameStore((s) => s.swapTrainsetLocoAtTerminus);
  const curRoute = train.routeId ? game.routes[train.routeId] : null;
  const isMidTrackQueued =
    train.status === 'waiting_signal' &&
    typeof train.signalStopProgress === 'number' &&
    train.signalStopProgress > 0.02;
  const queuedDestStId =
    isMidTrackQueued && curRoute
      ? train.direction === 1
        ? curRoute.stationIds[train.currentSegmentIndex + 1]
        : curRoute.stationIds[train.currentSegmentIndex]
      : null;
  const controlStId =
    queuedDestStId && game.stations[queuedDestStId]
      ? queuedDestStId
      : train.stablingLocation === 'station_platform' &&
          train.stagingStationId &&
          game.stations[train.stagingStationId]
        ? train.stagingStationId
        : train.lastStationId;
  const controlSt = game.stations[controlStId];

  const terminusId = curRoute
    ? train.direction === 1
      ? curRoute.stationIds[curRoute.stationIds.length - 1]
      : curRoute.stationIds[0]
    : train.lastStationId;
  const terminusSt = game.stations[terminusId];
  const spareAtTerminus = Object.entries(game.stationLocoDepots?.[terminusId] ?? {}).find(
    ([, qty]) => qty > 0,
  );
  const spareAtCurrent = Object.entries(game.stationLocoDepots?.[train.lastStationId] ?? {}).find(
    ([, qty]) => qty > 0,
  );
  const readySpareLocoId = spareAtTerminus?.[0] ?? spareAtCurrent?.[0] ?? null;

  const swapServiceCostRp = quoteFullLocoService(train, game.simTimeSec).costRp;

  const showPosition =
    Boolean(controlSt) &&
    train.status !== 'maintenance' &&
    (isMidTrackQueued ||
      (train.status !== 'running' && (train.status !== 'breakdown' || Boolean(train.blbAtStation))));
  const showLocoSwap =
    evaluateTrainMaintenance(train, game.simTimeSec).isDueOrOverdue && train.status !== 'breakdown';
  const showDisturbance =
    train.status === 'breakdown' || train.signalHoldReason === 'hazard' || (train.delayMin ?? 0) >= 120;

  const canEmergencyRelease =
    train.status === 'waiting_signal' && train.signalHoldReason !== 'hazard' && Boolean(curRoute);
  const canShortTurn =
    Boolean(curRoute) &&
    train.status !== 'maintenance' &&
    train.status !== 'breakdown' &&
    train.status !== 'parked';

  const quickActionCount = (canEmergencyRelease ? 1 : 0) + (canShortTurn ? 1 : 0);

  return (
    <div
      className={`ops-inset tsd-manual-hub tsd-ppka-card${showDisturbance ? ' has-disturbance' : ''}`}
      aria-label="Kontrol manual PPKA dan perjalanan"
    >
      <div className="tsd-ppka-head">
        <h3>
          <ShieldAlert
            size={13}
            aria-hidden="true"
            style={{ color: showDisturbance ? 'var(--vermilion)' : 'var(--cobalt)' }}
          />
          Kontrol PPKA &amp; Perjalanan
        </h3>
        {train.status === 'breakdown' ? (
          <span className="ops-chip mono" data-tone="danger">
            BLB
          </span>
        ) : train.status === 'waiting_signal' ? (
          <span className="ops-chip mono" data-tone="warning">
            ANTRE SINYAL
          </span>
        ) : null}
      </div>

      {/* Compact BLB & Disturbance Handling inside the unified control hub */}
      {showDisturbance && <DisturbanceActions game={game} train={train} />}

      {/* Compact Emplasemen & Track Switcher (works at station, station BLB, and mid-track ANTRE PERON!) */}
      {showPosition && controlSt && (
        <PlatformSwitcher
          game={game}
          train={train}
          isMidTrackQueued={isMidTrackQueued}
          controlSt={controlSt}
        />
      )}

      {/* Symmetrical 2-Column PPKA Quick-Intervention Row */}
      {quickActionCount > 0 && (
        <div className={`tsd-ppka-actions${quickActionCount === 1 ? ' is-single' : ''}`}>
          {canEmergencyRelease && (
            <button
              type="button"
              className="game-btn success"
              title="Berikan Semboyan 6 (Izin Berjalan Hati-Hati) untuk mengurai antrean sinyal/peron"
              onClick={() => ppkaEmergencyReleaseTrain(train.id)}
            >
              <Play size={11} /> Izin Hati-Hati (S6)
            </button>
          )}
          {canShortTurn && (
            <button
              type="button"
              className="game-btn"
              title="Rekayasa pola operasi: putar balik arah rangkaian di posisi/stasiun saat ini"
              onClick={() => shortTurnTrain(train.id)}
            >
              <RotateCcw size={11} /> Putar Balik
            </button>
          )}
        </div>
      )}

      {/* Full-Width Centered Journey Plan Control */}
      <TrainJourneyPlan game={game} train={train} compact />

      {showLocoSwap && (
        <div
          className="u-row u-p-7-9 u-r-10 u-between u-gap-8"
          style={{ background: 'var(--rail-orange-soft)', border: '1px solid var(--rail-orange)' }}
        >
          <span className="mono u-fs-9-5 u-fw-800 u-c-amber-ink">Loko {terminusSt?.code ?? terminusId}</span>
          {!readySpareLocoId ? (
            <button
              type="button"
              className="game-btn primary u-fs-9-5 u-p-4-9"
              onClick={() => deployLocoToStationDepot(train.locoSpecId, terminusId)}
            >
              1. Taruh {LOCO_CATALOG[train.locoSpecId]?.code ?? train.locoSpecId}
            </button>
          ) : (
            <button
              type="button"
              className="game-btn success u-fs-9-5 u-p-4-9"
              disabled={game.cash < swapServiceCostRp}
              onClick={() => swapTrainsetLocoAtTerminus(train.id, readySpareLocoId)}
            >
              2. Ganti {LOCO_CATALOG[readySpareLocoId]?.code ?? readySpareLocoId} · servis{' '}
              <PriceTag amount={swapServiceCostRp} tone="price" size="xs" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
