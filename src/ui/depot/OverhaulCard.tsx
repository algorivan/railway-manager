import {
  formatMaintenanceRemaining,
  formatTrainServiceLabel,
  getMaintenanceTierSpec,
} from '../../sim/engine';
import { useGameStore, type DepotHubTab } from '../../store/useGameStore';
import { InfoGuideButton } from '../GuidebookPanel';
import { PriceTag } from '../PriceTag';
import type { Dispatch, SetStateAction } from 'react';
import type { FuelState, GameState, Trainset } from '../../sim/types';
import type { TrainMaintenanceEvaluation } from '../../sim/maintenance';

interface OverhaulCardProps {
  game: GameState;
  setTab: Dispatch<SetStateAction<DepotHubTab>>;
  balaiYasaSlots: number;
  balaiYasaLevel: number;
  balaiYasaUpgradeCost: number;
  activeBalaiYasaMaint: Trainset[];
  fuel: FuelState;
  trains: Trainset[];
  evaluatedTrains: { train: Trainset; maint: TrainMaintenanceEvaluation }[];
}

/** Slot balai yasa dan kereta yang mendekati perawatan akhir. */
export function OverhaulCard({
  game,
  setTab,
  balaiYasaSlots,
  balaiYasaLevel,
  balaiYasaUpgradeCost,
  activeBalaiYasaMaint,
  fuel,
  trains,
  evaluatedTrains,
}: OverhaulCardProps) {
  const upgradeBalaiYasaSlots = useGameStore((s) => s.upgradeBalaiYasaSlots);
  const setMaintenanceAutoSchedule = useGameStore((s) => s.setMaintenanceAutoSchedule);
  const sendToMaintenance = useGameStore((s) => s.sendToMaintenance);
  const queuedBalaiYasaMaint = trains.filter(
    (t) => t.pendingTransition?.kind === 'maintenance' && t.pendingTransition.maintenanceKind === 'PA',
  );
  const paAttentionTrains = evaluatedTrains.filter(
    ({ train: t, maint }) =>
      maint.pa.ratio >= 0.85 &&
      t.status !== 'maintenance' &&
      t.status !== 'breakdown' &&
      t.pendingTransition?.kind !== 'maintenance',
  );

  return (
    <div className="game-card">
      <div className="u-row u-between u-gap-8">
        <div className="u-row u-gap-6 u-fs-12 u-fw-800">
          <span>
            OVERHAUL PA BALAI YASA ({activeBalaiYasaMaint.length}/{balaiYasaSlots} BAY)
          </span>
          <InfoGuideButton topic="maintenance" />
        </div>
        <div className="u-flex u-gap-5">
          <button type="button" className="game-btn u-p-4-8 u-fs-10" onClick={() => setTab('balai_yasa')}>
            Kelola BY
          </button>
          <button
            type="button"
            className="game-btn u-p-4-8 u-fs-10"
            disabled={balaiYasaLevel >= 5 || game.cash < balaiYasaUpgradeCost}
            onClick={upgradeBalaiYasaSlots}
          >
            {balaiYasaLevel >= 5 ? (
              'Maks'
            ) : (
              <>
                +1 Bay <PriceTag amount={balaiYasaUpgradeCost} size="xs" />
              </>
            )}
          </button>
        </div>
      </div>

      {activeBalaiYasaMaint.length === 0 ? (
        <div className="u-fs-11 u-c-muted">
          Bay PA kosong{queuedBalaiYasaMaint.length > 0 ? ` · ${queuedBalaiYasaMaint.length} antre` : ''}
        </div>
      ) : (
        <div className="u-flex u-gap-6 u-wrap">
          {activeBalaiYasaMaint.map((t) => {
            const hrs = Math.max(1, Math.ceil(t.timerSimSec / 3600));
            return (
              <div
                key={t.id}
                className="badge-tag mono u-c-amber-ink"
                style={{ background: 'var(--rail-orange-soft)', border: '1px solid var(--rail-orange)' }}
              >
                {t.name} ({t.maintenance?.activeBalaiYasaName ?? 'BY'}) · {hrs}j
              </div>
            );
          })}
        </div>
      )}

      {paAttentionTrains.length > 0 && (
        <div className="u-grid u-gap-5">
          {paAttentionTrains.map(({ train: t, maint }) => {
            const paSpec = getMaintenanceTierSpec('PA', t.locoSpecId);
            return (
              <div
                className="u-row u-between u-gap-8 u-p-5-8 u-r-8 u-fs-10-5"
                key={t.id}
                style={{
                  background:
                    maint.pa.urgency === 'critical' || maint.pa.urgency === 'overdue'
                      ? 'var(--vermilion-soft)'
                      : 'var(--amber-soft)',
                  border: `1px solid ${
                    maint.pa.urgency === 'critical' || maint.pa.urgency === 'overdue'
                      ? 'var(--vermilion)'
                      : 'var(--amber)'
                  }`,
                }}
              >
                <span>
                  <strong>{formatTrainServiceLabel(game, t)}</strong> ·{' '}
                  {formatMaintenanceRemaining('pa', maint)} ({Math.round(maint.pa.ratio * 100)}%)
                </span>
                <button
                  type="button"
                  className="game-btn primary u-p-4-8 u-fs-10"
                  onClick={() => sendToMaintenance(t.id, 'auto', undefined, 'PA')}
                >
                  Kirim PA <PriceTag amount={paSpec.costRp} size="xs" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <label
        className="u-row u-between u-gap-8 u-p-5-8 u-r-8 u-bg-surface-alt u-fs-10-5 u-pointer"
        style={{ border: '1px solid var(--rule-soft)' }}
      >
        <span>
          <strong>Auto-Jadwal PA</strong> saat jatuh tempo
        </span>
        <input
          type="checkbox"
          checked={Boolean(fuel.autoSchedulePa)}
          onChange={(e) => setMaintenanceAutoSchedule({ autoSchedulePa: e.target.checked })}
        />
      </label>
    </div>
  );
}
