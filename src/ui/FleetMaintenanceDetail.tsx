import { useState } from 'react';
import type { CSSProperties } from 'react';
import { Wrench } from 'lucide-react';
import {
  evaluateTrainMaintenance,
  getBalaiYasaSlots,
  getMaintenanceTierSpec,
  resolveNearestUnlockedBalaiYasa,
} from '../sim/engine';
import type { GameState, MaintenanceKind, Trainset } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { formatRupiahCompact, formatRupiahExact } from './format';
import { PriceTag } from './PriceTag';
import { InfoGuideButton } from './GuidebookPanel';

const numberFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });

function formatHours(seconds: number) {
  if (seconds > 0 && seconds < 3600) return `${Math.ceil(seconds / 60)} mnt`;
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(Math.max(0, seconds) / 3600)} jam`;
}

/**
 * Status Maintenance (Detail Armada):
 * - 3 metric tiles with a highlighted remaining km / hours number + colored percentage ring
 * - Segmented tier picker (Habis Dinas / Berkala / PA) with one primary action
 */
export function FleetMaintenanceDetail({
  game,
  train,
  showActions = true,
  layout = 'grid',
  showCleanliness = false,
}: {
  game: GameState;
  train: Trainset;
  showActions?: boolean;
  layout?: 'grid' | 'rows';
  showCleanliness?: boolean;
}) {
  const sendToMaintenance = useGameStore((store) => store.sendToMaintenance);
  const repairBreakdown = useGameStore((store) => store.repairBreakdown);
  const cancelPendingTransition = useGameStore((store) => store.cancelPendingTransition);
  const [selectedKind, setSelectedKind] = useState<MaintenanceKind | null>(null);

  const evaluation = evaluateTrainMaintenance(train, game.simTimeSec);
  const tierOptions = ['daily', evaluation.periodic.kind, 'PA'] as const;
  const defaultKind: MaintenanceKind =
    train.stablingLocation === 'balai_yasa' ? 'PA' : evaluation.recommendedKind ?? 'daily';
  const kind: MaintenanceKind =
    selectedKind && (tierOptions as readonly MaintenanceKind[]).includes(selectedKind) ? selectedKind : defaultKind;
  const spec = getMaintenanceTierSpec(kind, train.locoSpecId);
  const activeKind = train.maintenance?.activeServiceKind;
  const pending = train.pendingTransition;
  const route = train.routeId ? game.routes[train.routeId] : null;
  const terminusId = route?.stationIds[train.direction === 1 ? route.stationIds.length - 1 : 0];
  const serviceStationId = terminusId ?? train.lastStationId;
  const facility =
    spec.facility === 'balai_yasa'
      ? resolveNearestUnlockedBalaiYasa(game, serviceStationId).name
      : `Depo ${game.stations[serviceStationId]?.code ?? serviceStationId}`;
  const activeAtFacility = Object.values(game.trainsets).filter(
    (other) =>
      other.status === 'maintenance' && (other.maintenance?.activeServiceFacility ?? 'depot') === spec.facility
  ).length;
  const facilityCapacity = spec.facility === 'balai_yasa' ? getBalaiYasaSlots(game) : game.fuel.serviceSlots;
  const blockingReason =
    game.cash < spec.costRp
      ? 'Kas kurang'
      : !terminusId && activeAtFacility >= facilityCapacity
        ? `Slot penuh (${activeAtFacility} dari ${facilityCapacity})`
        : '';

  const cleanPct = Math.round(train.cleanlinessPct ?? 96);
  const cleanUrgency = cleanPct < 75 ? 'due' : cleanPct < 88 ? 'upcoming' : 'ok';
  const restHours = Number(((train.dailyRestMin ?? 0) / 60).toFixed(1));
  const restUrgency = restHours >= 3 ? 'ok' : 'due';

  const metrics = [
    {
      title: 'Habis Dinas',
      info: evaluation.daily,
      remaining: evaluation.daily.kmLimit - evaluation.daily.kmUsed,
      unit: 'km',
    },
    ...[
      { title: `Berkala ${evaluation.periodic.kind}`, info: evaluation.periodic },
      { title: 'Overhaul PA', info: evaluation.pa },
    ].map(({ title, info }) => ({
      title,
      info,
      remaining:
        info.triggerReason === 'calendar' ? (info.daysLimit - info.daysElapsed) * 24 : info.kmLimit - info.kmUsed,
      unit: info.triggerReason === 'calendar' ? 'jam' : 'km',
    })),
  ];

  return (
    <div className="fleet-maintenance">
      <div className="fleet-maintenance-heading">
        <h3>
          <Wrench size={15} aria-hidden="true" /> Status Maintenance
        </h3>
        <InfoGuideButton topic="maintenance" />
        <span className="fleet-maintenance-status" data-urgency={evaluation.overallUrgency}>
          {evaluation.summaryLabel}
        </span>
      </div>

      <div className={`fleet-maintenance-metrics${layout === 'rows' ? ' is-rows' : ''}`}>
        {metrics.map(({ title, info, remaining, unit }) => {
          const pct = Math.max(0, Math.round(info.ratio * 100));
          const subText = remaining < 0 ? 'lewat batas' : remaining === 0 ? 'saatnya cek' : 'sisa';
          return (
            <div className="fleet-maintenance-metric" key={title} data-urgency={info.urgency}>
              <span
                className="fleet-maintenance-ring mono"
                style={{ '--pct': Math.min(100, pct) } as CSSProperties}
                aria-label={`${pct}% dari interval`}
              >
                {pct}%
              </span>
              {layout === 'rows' ? (
                <>
                  <div className="fleet-maintenance-metric-body">
                    <span className="fleet-maintenance-metric-title">{title}</span>
                    <span className="fleet-maintenance-metric-sub">{subText}</span>
                  </div>
                  <strong className="fleet-maintenance-number mono">
                    {remaining < 0 ? '-' : ''}
                    {numberFormat.format(Math.abs(remaining))}
                    <small>{unit}</small>
                  </strong>
                </>
              ) : (
                <div className="fleet-maintenance-metric-body">
                  <span className="fleet-maintenance-metric-title">{title}</span>
                  <strong className="fleet-maintenance-number mono">
                    {remaining < 0 ? '-' : ''}
                    {numberFormat.format(Math.abs(remaining))}
                    <small>{unit}</small>
                  </strong>
                  <span className="fleet-maintenance-metric-sub">{subText}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {showCleanliness && (
        <div className="fleet-maintenance-hygiene" aria-label="Kebersihan dan jeda langsir">
          <div className="fleet-maintenance-hygiene-tile" data-urgency={cleanUrgency}>
            <span className="fleet-maintenance-metric-title">Kebersihan</span>
            <strong className="fleet-maintenance-hygiene-val mono">{cleanPct}%</strong>
          </div>
          <div className="fleet-maintenance-hygiene-tile" data-urgency={restUrgency}>
            <span className="fleet-maintenance-metric-title">Langsir Harian</span>
            <strong className="fleet-maintenance-hygiene-val mono">
              {restHours} <small>jam</small>
            </strong>
            <span className="fleet-maintenance-metric-sub">Target 3 jam</span>
          </div>
        </div>
      )}

      {!showActions && train.status !== 'maintenance' ? null : train.status === 'breakdown' ? (
        <div className="fleet-maintenance-action">
          <span className="fleet-maintenance-note" data-tone="danger">BLB · evakuasi dulu</span>
          <button
            type="button"
            className="game-btn danger"
            disabled={game.cash < train.breakdownFixCost}
            onClick={() => repairBreakdown(train.id)}
          >
            Evakuasi BLB · {formatRupiahCompact(train.breakdownFixCost)}
          </button>
        </div>
      ) : train.status === 'maintenance' ? (
        <div className="fleet-maintenance-action" aria-live="polite">
          <span className="fleet-maintenance-note">
            {activeKind ? getMaintenanceTierSpec(activeKind, train.locoSpecId).shortLabel : 'Servis'} berjalan
          </span>
          <strong className="mono">
            Sisa {formatHours(train.timerSimSec)}
            {activeKind &&
              ` · ${Math.max(
                0,
                Math.min(
                  100,
                  Math.floor(
                    100 * (1 - train.timerSimSec / getMaintenanceTierSpec(activeKind, train.locoSpecId).durationSec)
                  )
                )
              )}%`}
          </strong>
        </div>
      ) : pending ? (
        <div className="fleet-maintenance-action">
          <span className="fleet-maintenance-note">{pending.summary}</span>
          <button type="button" className="game-btn" onClick={() => cancelPendingTransition(train.id)}>
            Batalkan
          </button>
        </div>
      ) : train.status === 'waiting_fuel' ? (
        <div className="fleet-maintenance-action">
          <span className="fleet-maintenance-note" data-tone="danger">BBM habis · isi solar Depo dulu</span>
        </div>
      ) : (
        <div className="fleet-maintenance-manage">
          <div className="fleet-maintenance-tiers" role="group" aria-label="Pilih jenis Maintenance">
            {tierOptions.map((option) => {
              const optSpec = getMaintenanceTierSpec(option, train.locoSpecId);
              const isActive = option === kind;
              const isRecommended = option === evaluation.recommendedKind;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={isActive}
                  className={`fleet-maintenance-tier${isActive ? ' active' : ''}`}
                  onClick={() => setSelectedKind(option)}
                >
                  <strong>{optSpec.shortLabel}</strong>
                  {isRecommended && <em>Disarankan</em>}
                </button>
              );
            })}
          </div>
          <dl className="maintenance-quote" aria-label="Biaya dan durasi Maintenance">
            <div className="ops-inset">
              <dt>Biaya</dt>
              <dd>
                <PriceTag label={formatRupiahExact(spec.costRp)} tone="fee" size="xs" />
              </dd>
            </div>
            <div className="ops-inset">
              <dt>Durasi</dt>
              <dd className="mono">{formatHours(spec.durationSec)}</dd>
            </div>
          </dl>
          <div className="fleet-maintenance-cta">
            <span className="mono" title={formatRupiahExact(spec.costRp)}>
              {facility}
              {terminusId ? ` · setelah tiba ${game.stations[terminusId]?.code ?? terminusId}` : ' · mulai sekarang'}
            </span>
            {blockingReason && (
              <span className="fleet-maintenance-note" data-tone="danger" role="status">
                {blockingReason}
              </span>
            )}
            <button
              type="button"
              className="game-btn primary"
              disabled={Boolean(blockingReason)}
              onClick={() => sendToMaintenance(train.id, 'auto', undefined, kind)}
            >
              <Wrench size={13} /> {terminusId ? 'Jadwalkan' : 'Mulai'} {spec.shortLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
