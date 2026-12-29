import { Wrench } from 'lucide-react';
import { getDepotWorkshopUpgradeCost } from '../../sim/engine';
import { useGameStore } from '../../store/useGameStore';
import { InfoGuideButton } from '../GuidebookPanel';
import { PriceTag } from '../PriceTag';
import type { FuelState, GameState, Trainset } from '../../sim/types';
import type { TrainMaintenanceEvaluation } from '../../sim/maintenance';

interface DepotWorkshopCardProps {
  game: GameState;
  fuel: FuelState;
  trains: Trainset[];
  evaluatedTrains: { train: Trainset; maint: TrainMaintenanceEvaluation }[];
}

/** Slot bengkel depo dan antrean perawatan P1 sampai P12. */
export function DepotWorkshopCard({ game, fuel, trains, evaluatedTrains }: DepotWorkshopCardProps) {
  const upgradeServiceSlots = useGameStore((s) => s.upgradeServiceSlots);
  const setMaintenanceAutoSchedule = useGameStore((s) => s.setMaintenanceAutoSchedule);
  const scheduleBulkMaintenance = useGameStore((s) => s.scheduleBulkMaintenance);
  const slotUpgradeCost = getDepotWorkshopUpgradeCost(game);
  const activeDepotMaint = trains.filter(
    (t) => t.status === 'maintenance' && (t.maintenance?.activeServiceFacility ?? 'depot') !== 'balai_yasa',
  );
  const queuedDepotMaint = trains.filter(
    (t) => t.pendingTransition?.kind === 'maintenance' && t.pendingTransition.maintenanceKind !== 'PA',
  );
  const overdueDepotTrains = evaluatedTrains.filter(
    ({ train: t, maint }) =>
      maint.isOverdue &&
      t.status !== 'maintenance' &&
      t.status !== 'breakdown' &&
      t.pendingTransition?.kind !== 'maintenance',
  );
  const dueDepotTrains = evaluatedTrains.filter(
    ({ train: t, maint }) =>
      maint.isDueOrOverdue &&
      t.status !== 'maintenance' &&
      t.status !== 'breakdown' &&
      t.pendingTransition?.kind !== 'maintenance',
  );
  const upcomingTrains = evaluatedTrains.filter(
    ({ train: t, maint }) =>
      maint.needsAttention &&
      t.status !== 'maintenance' &&
      t.status !== 'breakdown' &&
      t.pendingTransition?.kind !== 'maintenance',
  );

  return (
    <div className="game-card">
      <div className="u-row u-between u-gap-8">
        <div className="u-row u-gap-6 u-fs-12 u-fw-800">
          <Wrench size={14} color="var(--cobalt)" />
          <span>
            BENGKEL DEPO P1–P12 ({activeDepotMaint.length}/{fuel.serviceSlots})
          </span>
          <InfoGuideButton topic="maintenance" />
        </div>
        <button
          type="button"
          className="game-btn u-p-4-9 u-fs-10-5"
          disabled={fuel.serviceSlotLevel >= 5 || game.cash < slotUpgradeCost}
          onClick={upgradeServiceSlots}
        >
          {fuel.serviceSlotLevel >= 5 ? (
            'Maks'
          ) : (
            <>
              +1 Slot <PriceTag amount={slotUpgradeCost} size="xs" />
            </>
          )}
        </button>
      </div>

      {activeDepotMaint.length === 0 ? (
        <div className="u-fs-11 u-c-muted">Tidak ada KA dalam perawatan berkala</div>
      ) : (
        <div className="u-flex u-gap-6 u-wrap">
          {activeDepotMaint.map((t) => {
            const tier = t.maintenance?.activeServiceKind ?? 'P1';
            const hrs = (t.timerSimSec / 3600).toFixed(1);
            return (
              <div
                key={t.id}
                className="badge-tag mono u-bg-amber-soft u-c-amber"
                style={{ border: '1px solid var(--amber)' }}
              >
                {t.name} ({tier}) · {hrs}j
              </div>
            );
          })}
        </div>
      )}

      <div className="u-grid u-gap-6" style={{ paddingTop: 6, borderTop: '1px dashed var(--rule-soft)' }}>
        <div className="u-row u-between u-fs-10-5">
          <strong className="u-c-ink">JADWAL MASSAL</strong>
          {queuedDepotMaint.length > 0 && (
            <span className="mono u-c-cobalt u-fw-800">{queuedDepotMaint.length} antre</span>
          )}
        </div>
        <div className="u-flex u-gap-5 u-wrap">
          <button
            type="button"
            className={`game-btn${overdueDepotTrains.length > 0 ? ' danger' : ''} u-flex-1 u-fs-10-5 u-p-5-7`}
            data-guide="maintenance-overdue"
            disabled={overdueDepotTrains.length === 0}
            onClick={() => scheduleBulkMaintenance({ minUrgency: 'overdue', includePa: false })}
          >
            Overdue ({overdueDepotTrains.length})
          </button>
          <button
            type="button"
            className="game-btn u-flex-1 u-fs-10-5 u-p-5-7"
            disabled={dueDepotTrains.length === 0}
            onClick={() => scheduleBulkMaintenance({ minUrgency: 'due', includePa: false })}
          >
            Jatuh Tempo ({dueDepotTrains.length})
          </button>
          <button
            type="button"
            className="game-btn u-flex-1 u-fs-10-5 u-p-5-7"
            disabled={upcomingTrains.length === 0}
            onClick={() => scheduleBulkMaintenance({ minUrgency: 'upcoming', includePa: false })}
          >
            ≥85% ({upcomingTrains.length})
          </button>
        </div>
        <label
          className="u-row u-between u-gap-8 u-p-5-8 u-r-8 u-bg-surface-alt u-fs-10-5 u-pointer"
          style={{ border: '1px solid var(--rule-soft)' }}
        >
          <span>
            <strong>Auto-Jadwal P1–P12</strong> saat jatuh tempo
          </span>
          <input
            type="checkbox"
            checked={Boolean(fuel.autoSchedulePeriodic)}
            onChange={(e) => setMaintenanceAutoSchedule({ autoSchedulePeriodic: e.target.checked })}
          />
        </label>
      </div>
    </div>
  );
}
