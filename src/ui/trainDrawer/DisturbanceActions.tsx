import { estimateRescueDispatch } from '../../sim/engine';
import { LOCO_CATALOG } from '../../sim/javaData';
import type { GameState, Trainset } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { PriceTag } from '../PriceTag';

interface DisturbanceActionsProps {
  game: GameState;
  train: Trainset;
}

/** Penanganan gangguan dan berhenti luar biasa. */
export function DisturbanceActions({ game, train }: DisturbanceActionsProps) {
  const dispatchRescueUnit = useGameStore((s) => s.dispatchRescueUnit);
  const repairBreakdown = useGameStore((s) => s.repairBreakdown);
  const resolveStationBlbPassengers = useGameStore((s) => s.resolveStationBlbPassengers);
  const dispatchFloodLoco = useGameStore((s) => s.dispatchFloodLoco);
  const dispatchRescueToHazard = useGameStore((s) => s.dispatchRescueToHazard);
  const assignedRu = train.assignedRescueUnitId ? game.rescueUnits?.[train.assignedRescueUnitId] : null;
  const est = train.status === 'breakdown' && !assignedRu ? estimateRescueDispatch(game, train.id) : null;
  const blockingHazard = Object.values(game.trackHazards ?? {}).find(
    (h) =>
      !h.resolved && (h.segmentIds.includes(train.signalBlockedSegId ?? '') || train.blbReason === h.kind),
  );
  const hasBbLocoReady = Object.values(game.stationLocoDepots ?? {}).some((m) =>
    Object.entries(m).some(([lid, qty]) => qty > 0 && Boolean(LOCO_CATALOG[lid]?.floodCapable)),
  );
  const paxCount =
    train.passengersOnboard.economy + train.passengersOnboard.executive + train.passengersOnboard.luxury;

  return (
    <div className="tsd-ppka-disturbance">
      <div className="tsd-ppka-head">
        <span className="mono u-fs-9-5 u-fw-800 u-c-vermilion">
          {train.status === 'breakdown' ? 'Penanganan BLB' : 'Penanganan Gangguan'}
        </span>
        {est && (
          <span className="mono u-fs-9 u-c-ink u-fw-700">
            {est.rescueUnit.code} · ~{est.etaMin}m · <PriceTag amount={est.dispatchFee} size="xs" />
          </span>
        )}
      </div>
      {train.blbSummary && (
        <div className="u-fs-9-5 u-c-ink" style={{ lineHeight: 1.3 }}>
          {train.blbSummary}
        </div>
      )}
      {assignedRu && assignedRu.status !== 'standby' && (
        <div className="mono u-fs-9-5 u-c-ink u-fw-700">
          {assignedRu.code}:{' '}
          {assignedRu.status === 'recovering'
            ? `Evakuasi (~${Math.max(1, Math.ceil(assignedRu.timerSimSec / 60))} mnt)`
            : `Menuju lokasi dari Depo ${game.stations[assignedRu.homeDepotStationId]?.code ?? assignedRu.homeDepotStationId}`}
        </div>
      )}
      <div className="tsd-ppka-disturbance-actions">
        {(train.blbReason === 'flood' || blockingHazard?.kind === 'flood') && (
          <button
            type="button"
            className="game-btn success"
            disabled={!hasBbLocoReady}
            onClick={() => dispatchFloodLoco(train.id)}
          >
            {hasBbLocoReady ? 'Kirim Loko BB' : 'Butuh Loko BB'}
          </button>
        )}
        {blockingHazard && !blockingHazard.autoClearAtSimSec && (
          <button
            type="button"
            className="game-btn primary"
            onClick={() => dispatchRescueToHazard(blockingHazard.id)}
          >
            Kirim NR ({blockingHazard.assignedRescueIds.length})
          </button>
        )}
        {train.status === 'breakdown' && !assignedRu && est && (
          <button
            type="button"
            className="game-btn primary"
            disabled={game.cash < est.dispatchFee}
            onClick={() => dispatchRescueUnit(train.id)}
          >
            Kirim {est.rescueUnit.code}
          </button>
        )}
        {train.status === 'breakdown' && (
          <button
            type="button"
            className="game-btn danger"
            disabled={game.cash < train.breakdownFixCost}
            onClick={() => repairBreakdown(train.id)}
          >
            Evakuasi <PriceTag amount={train.breakdownFixCost} size="xs" />
          </button>
        )}
        {(train.blbPendingPaxResolution || ((train.delayMin ?? 0) >= 120 && paxCount > 0)) && (
          <>
            <button
              type="button"
              className="game-btn success"
              onClick={() => resolveStationBlbPassengers(train.id, 'transfer')}
            >
              Pindah KA Lain
            </button>
            <button
              type="button"
              className="game-btn"
              onClick={() => resolveStationBlbPassengers(train.id, 'refund_bus')}
            >
              Refund + Bus
            </button>
          </>
        )}
      </div>
    </div>
  );
}
