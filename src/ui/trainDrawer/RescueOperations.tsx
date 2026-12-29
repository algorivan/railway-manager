import { useMemo } from 'react';
import { Building2 } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import {
  estimateRescueDispatch,
  getEligibleRescueDepotStations,
  RESCUE_DISPATCH_FEE,
} from '../../sim/engine';
import type { GameState, RescueUnit, Station } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { PriceTag } from '../PriceTag';

interface RescueOperationsProps {
  game: GameState;
  rescueUnit: RescueUnit;
  homeDepot: Station;
}

/** Tugas evakuasi, pembersihan jalur, dan pindah depo. */
export function RescueOperations({ game, rescueUnit, homeDepot }: RescueOperationsProps) {
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const dispatchRescueUnit = useGameStore((s) => s.dispatchRescueUnit);
  const dispatchRescueToHazard = useGameStore((s) => s.dispatchRescueToHazard);
  const relocateRescueUnit = useGameStore((s) => s.relocateRescueUnit);
  const activeBreakdowns = useMemo(
    () => Object.values(game.trainsets).filter((t) => t.status === 'breakdown'),
    [game.trainsets],
  );
  const activeHazards = useMemo(
    () => Object.values(game.trackHazards ?? {}).filter((h) => !h.resolved && h.kind !== 'flood'),
    [game.trackHazards],
  );
  const eligibleDepots = useMemo(() => getEligibleRescueDepotStations(game), [game]);

  return (
    <section className="tsd-journey tsd-rescue-ops" aria-label="Fungsi khusus evakuasi">
      <div className="tsd-rescue-ops-head">
        <strong>Operasi Evakuasi Khusus</strong>
        <span className="ops-chip mono" data-tone={rescueUnit.status === 'standby' ? 'positive' : 'warning'}>
          {rescueUnit.status === 'standby' ? 'Siap Kerah' : 'Bertugas'}
        </span>
      </div>

      {activeBreakdowns.length > 0 && (
        <div className="tsd-rescue-target-list">
          <span className="tsd-control-label">KA Gangguan / BLB ({activeBreakdowns.length})</span>
          {activeBreakdowns.map((bt) => {
            const est =
              rescueUnit.status === 'standby' ? estimateRescueDispatch(game, bt.id, rescueUnit.id) : null;
            const isAssignedHere = rescueUnit.targetTrainsetId === bt.id;
            const otherAssigned = Object.values(game.rescueUnits ?? {}).find(
              (other) =>
                other.id !== rescueUnit.id && other.targetTrainsetId === bt.id && other.status !== 'standby',
            );
            return (
              <div key={bt.id} className="tsd-rescue-target-row">
                <div className="tsd-rescue-target-info">
                  <strong>{bt.name}</strong>
                  <span className="mono">
                    {isAssignedHere
                      ? 'Ditangani unit ini'
                      : otherAssigned
                        ? `Ditangani ${otherAssigned.code}`
                        : est
                          ? `${Math.round(est.distanceKm)} km · ~${est.etaMin} mnt`
                          : `Stasiun ${game.stations[bt.lastStationId]?.code ?? bt.lastStationId}`}
                  </span>
                </div>
                {rescueUnit.status === 'standby' && !otherAssigned && est ? (
                  <button
                    type="button"
                    className="game-btn primary"
                    disabled={game.cash < est.dispatchFee}
                    onClick={() => {
                      sfx.horn();
                      dispatchRescueUnit(bt.id, rescueUnit.id);
                    }}
                  >
                    Kerahkan <PriceTag amount={est.dispatchFee} size="xs" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="game-btn"
                    onClick={() => {
                      sfx.click();
                      setSelectedTrainId(bt.id);
                      setFollowTrainId(bt.id);
                    }}
                  >
                    Lihat
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {activeHazards.length > 0 && (
        <div className="tsd-rescue-target-list">
          <span className="tsd-control-label">Insiden Jalur ({activeHazards.length})</span>
          {activeHazards.map((hz) => {
            const isAssignedHere = rescueUnit.targetHazardId === hz.id;
            const otherAssigned = Object.values(game.rescueUnits ?? {}).find(
              (other) =>
                other.id !== rescueUnit.id && other.targetHazardId === hz.id && other.status !== 'standby',
            );
            return (
              <div key={hz.id} className="tsd-rescue-target-row">
                <div className="tsd-rescue-target-info">
                  <strong>{hz.title}</strong>
                  <span className="mono">
                    {isAssignedHere
                      ? 'Ditangani unit ini'
                      : otherAssigned
                        ? `Ditangani ${otherAssigned.code}`
                        : 'Butuh evakuasi NR'}
                  </span>
                </div>
                {rescueUnit.status === 'standby' && !otherAssigned && (
                  <button
                    type="button"
                    className="game-btn primary"
                    disabled={game.cash < RESCUE_DISPATCH_FEE}
                    onClick={() => {
                      sfx.horn();
                      dispatchRescueToHazard(hz.id, rescueUnit.id);
                    }}
                  >
                    Evakuasi <PriceTag amount={RESCUE_DISPATCH_FEE} size="xs" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {activeBreakdowns.length === 0 && activeHazards.length === 0 && rescueUnit.status === 'standby' && (
        <div className="tsd-rescue-empty mono">
          Jaringan normal · {rescueUnit.code} siaga penuh di Depo{' '}
          {homeDepot?.name ?? rescueUnit.homeDepotStationId}.
        </div>
      )}

      {rescueUnit.status === 'standby' && eligibleDepots.length > 1 && (
        <label className="tsd-rescue-relocate">
          <span className="tsd-control-label">
            <Building2 size={11} /> Depo Induk Penempatan
          </span>
          <select
            className="game-input"
            aria-label="Depo induk kereta penolong"
            value={rescueUnit.homeDepotStationId}
            onChange={(e) => {
              sfx.click();
              relocateRescueUnit(rescueUnit.id, e.target.value);
            }}
          >
            {eligibleDepots.map((st) => (
              <option key={st.id} value={st.id}>
                Depo {st.code} — {st.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </section>
  );
}
