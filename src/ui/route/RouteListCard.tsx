import { ChevronDown, ChevronUp, TrainFront } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { FREIGHT_COMMODITY_CATALOG, isFreightRoute } from '../../sim/freight';
import { formatTrainServiceLabel, getRouteFinanceDay } from '../../sim/engine';
import { LOCO_CATALOG } from '../../sim/javaData';
import type { Route, GameState, Trainset } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { formatRupiahExact } from '../format';
import { FreightCommodityIcon } from '../FreightIcons';
import { PriceTag } from '../PriceTag';
import type { RefObject } from 'react';
import type { RouteDetailState, ScheduleDraftState } from './routePanelState';

interface RouteListCardProps {
  game: GameState;
  detail: RouteDetailState;
  schedule: ScheduleDraftState;
  routeDetailRef: RefObject<HTMLDivElement | null>;
  activeSchedRoute: Route;
  trainList: Trainset[];
  describeTrainStatus: (tr: Trainset) => string;
  inspectAssignedTrain: (tr: Trainset) => void;
  route: Route;
  assignedTrains: Trainset[];
  assignedCount: number;
  requiredCount: number;
  remainingNeeded: number;
}

/** Satu relasi di daftar kiri. */
export function RouteListCard({
  game,
  detail,
  schedule,
  routeDetailRef,
  activeSchedRoute,
  trainList,
  describeTrainStatus,
  inspectAssignedTrain,
  route,
  assignedTrains,
  assignedCount,
  requiredCount,
  remainingNeeded,
}: RouteListCardProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openFleetForRouteAssignment = useGameStore((s) => s.openFleetForRouteAssignment);
  const firstId = route.stationIds[0];
  const lastId = route.stationIds[route.stationIds.length - 1];
  const today = getRouteFinanceDay(route, game.lastDailySettlementDay);
  const todayNet = today.revenue - today.cost;
  const isTrainsetsOpen = detail.expandedTrainsetsRouteId === route.id;
  const selectRouteCard = () => {
    sfx.click();
    if (route.id !== activeSchedRoute?.id) {
      schedule.setSelectedScheduleRouteId(route.id);
      schedule.setDraftSched(null);
      schedule.setDraftStops(null);
      schedule.setDraftRouteViaId(null);
      detail.setEditingRouteId(null);
      detail.setConfirmDeleteRouteId(null);
      detail.setShowDetailTrainsets(false);
    }
    if (window.matchMedia('(max-width: 760px)').matches) {
      routeDetailRef.current?.focus({ preventScroll: true });
      routeDetailRef.current?.scrollIntoView({ block: 'start' });
    }
  };
  return (
    <div
      role="button"
      tabIndex={0}
      className="game-card route-list-card"
      aria-pressed={activeSchedRoute?.id === route.id}
      aria-controls="route-selected-detail"
      onClick={selectRouteCard}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectRouteCard();
        }
      }}
    >
      <span className="route-list-card-title">
        <strong className="u-iflex u-items-center u-gap-5">
          {isFreightRoute(route) && (
            <span className="badge-tag mono u-bg-amber-ink u-c-white u-fs-8 u-p-1-4">KA BARANG</span>
          )}
          {route.name}
        </strong>
        <span className="mono">
          {game.stations[firstId]?.code ?? firstId} ↔ {game.stations[lastId]?.code ?? lastId}
        </span>
      </span>
      {isFreightRoute(route) ? (
        <span className="route-fare-tokens" aria-label="Info kargo relasi">
          <span className="u-iflex u-items-center u-gap-4">
            <FreightCommodityIcon commodityId={route.commodityId ?? 'container'} size={12} />
            <strong>{FREIGHT_COMMODITY_CATALOG[route.commodityId ?? 'container'].shortName}</strong>
          </span>
          <span>
            <span>TARIF</span>
            <strong className="mono">
              Rp {(route.freightTariffPerTonKm ?? 800).toLocaleString('id-ID')}/tkm
            </strong>
          </span>
          <span>
            <span>HARI INI</span>
            <strong className="mono">{Math.round(route.todayCargoTons ?? 0)}t</strong>
          </span>
        </span>
      ) : (
        <span className="route-fare-tokens" aria-label="Tarif per kelas">
          {(
            [
              ['economy', 'EKO'],
              ['executive', 'EKS'],
              ['luxury', 'LUX'],
            ] as const
          ).map(([key, label]) => (
            <span key={key} data-class={key} title={formatRupiahExact(route.fares[key])}>
              <span>{label}</span>
              <PriceTag amount={route.fares[key]} total size="xs" />
            </span>
          ))}
        </span>
      )}
      <span className="route-data-values">
        <button
          type="button"
          className={`route-trainset-trigger${isTrainsetsOpen ? ' is-open' : ''}`}
          aria-expanded={isTrainsetsOpen}
          title="Lihat daftar trainset yang bertugas di relasi ini"
          onClick={(e) => {
            e.stopPropagation();
            sfx.click();
            detail.setExpandedTrainsetsRouteId((prev) => (prev === route.id ? null : route.id));
          }}
        >
          <strong
            className="mono"
            style={{
              color:
                assignedCount > 0 && remainingNeeded === 0
                  ? 'var(--emerald)'
                  : assignedCount > 0
                    ? 'var(--amber)'
                    : undefined,
            }}
          >
            {assignedCount}/{requiredCount}
          </strong>
          <span className="route-trainset-trigger-lbl">
            {remainingNeeded > 0 ? `Kurang ${remainingNeeded}` : 'Trainset'}{' '}
            {isTrainsetsOpen ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
          </span>
        </button>
        <span>
          <strong className="mono">{route.totalPassengers.toLocaleString('id-ID')}</strong>pax
        </span>
        <span title="Okupansi terakhir yang tercatat saat boarding">
          <strong className="mono">
            {route.lastLoadFactorPct === undefined ? '–' : `${route.lastLoadFactorPct}%`}
          </strong>
          isi
        </span>
        <span data-tone={todayNet < 0 ? 'negative' : todayNet > 0 ? 'positive' : 'neutral'}>
          <strong className="mono" title={formatRupiahExact(todayNet)}>
            <PriceTag amount={todayNet} signed total plain />
          </strong>
          hari ini
        </span>
      </span>
      {isTrainsetsOpen && (
        <div
          className="route-assigned-trainsets"
          aria-label={`Trainset bertugas di ${route.name}`}
          onClick={(e) => e.stopPropagation()}
        >
          {assignedTrains.length === 0 ? (
            <div className="route-assigned-empty">
              <span>Belum ada trainset ditugaskan</span>
              <button
                type="button"
                className="game-btn primary"
                onClick={() => {
                  sfx.click();
                  const freeTrain = trainList.find((tr) => !tr.routeId);
                  if (freeTrain) {
                    openFleetForRouteAssignment(freeTrain.id, route.id);
                  } else {
                    setActivePanel('fleet');
                  }
                }}
              >
                <TrainFront size={11} /> Tugaskan Armada
              </button>
            </div>
          ) : (
            <ul className="route-assigned-list">
              {assignedTrains.map((tr) => {
                const locoCode = LOCO_CATALOG[tr.locoSpecId]?.code ?? tr.locoSpecId;
                const isSecondary = tr.routeId !== route.id;
                return (
                  <li key={tr.id} className="route-assigned-item">
                    <button
                      type="button"
                      className="route-assigned-row-btn"
                      onClick={() => inspectAssignedTrain(tr)}
                    >
                      <span className="route-assigned-code mono">{tr.code}</span>
                      <span className="route-assigned-name">
                        <strong>{formatTrainServiceLabel(game, tr)}</strong>
                        <small className="mono">
                          {locoCode} · {describeTrainStatus(tr)}
                          {isSecondary ? ' · Rotasi Idle' : ''}
                        </small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
