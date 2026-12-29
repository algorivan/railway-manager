import type { RefObject } from 'react';
import { ChevronDown, ChevronUp, Package, Route as RouteIcon } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { computeConsistMetrics } from '../../sim/economy';
import {
  evaluateTrainMaintenance,
  formatTrainServiceLabel,
  getSignalHoldLabel,
  resolveNearestUnlockedBalaiYasa,
} from '../../sim/engine';
import { isNewTraction } from '../../sim/fleetRenewal';
import { isFreightTrainset } from '../../sim/freight';
import { useGameStore } from '../../store/useGameStore';
import { TrainDiningSummaryStrip } from '../DiningRestorasiPanel';
import type { GameState, Route, Trainset } from '../../sim/types';
import type { FleetCardState, TrainAssignState } from './fleetPanelState';
import { TrainDetailSection } from './TrainDetailSection';
import { TrainAssignSection } from './TrainAssignSection';

interface FleetTrainCardProps {
  game: GameState;
  cards: FleetCardState;
  assign: TrainAssignState;
  slotSectionRef: RefObject<HTMLDivElement | null>;
  assignedCountByRoute: Record<string, number>;
  storedLocoEntries: [string, number][];
  storedCarriageEntries: [string, number][];
  requiredTrainsetsByRoute: Record<string, number>;
  routes: Route[];
  newestRouteId: string;
  sortedAssignableRoutes: Route[];
  t: Trainset;
}

/** Satu kartu rangkaian, dengan menu, penugasan, dan rincian. */
export function FleetTrainCard({
  game,
  cards,
  assign,
  slotSectionRef,
  assignedCountByRoute,
  storedLocoEntries,
  storedCarriageEntries,
  requiredTrainsetsByRoute,
  routes,
  newestRouteId,
  sortedAssignableRoutes,
  t,
}: FleetTrainCardProps) {
  const disbandTrainsetToInventory = useGameStore((s) => s.disbandTrainsetToInventory);
  const trainIsFreight = isFreightTrainset(t);
  const m = computeConsistMetrics(
    t.locoSpecId,
    t.carriageSpecIds,
    trainIsFreight ? 540 : 300,
    t.carriageConfigs,
    t.secondaryLocoSpecId,
  );
  const assignedRoute = t.routeId ? game.routes[t.routeId] : null;
  const isExpanded = cards.expandedTrainId === t.id || cards.editingTrainId === t.id;
  const maintEval = evaluateTrainMaintenance(t, game.simTimeSec);
  const isMaintAlert = maintEval.isOverdue && t.status !== 'breakdown' && t.status !== 'maintenance';
  const isMaintDue =
    maintEval.overallUrgency === 'due' && t.status !== 'breakdown' && t.status !== 'maintenance';
  const isAlert = t.status === 'breakdown' || t.status === 'waiting_fuel' || isMaintAlert;
  const activeSvcKind = t.maintenance?.activeServiceKind;
  const statusLabel =
    t.status === 'breakdown'
      ? 'BLB!'
      : t.status === 'waiting_fuel'
        ? 'BBM HABIS'
        : isMaintAlert
          ? maintEval.summaryLabel
          : isMaintDue
            ? maintEval.summaryLabel
            : t.status === 'running'
              ? 'MELAJU'
              : t.status === 'boarding'
                ? trainIsFreight
                  ? 'BONGKAR MUAT'
                  : 'BOARDING'
                : t.status === 'turnaround'
                  ? 'LANGSIR'
                  : t.status === 'waiting_schedule'
                    ? 'SLOT'
                    : t.status === 'waiting_signal'
                      ? getSignalHoldLabel(t.signalHoldReason)
                      : t.status === 'maintenance'
                        ? activeSvcKind === 'PA'
                          ? 'OVERHAUL PA'
                          : `SERVIS ${activeSvcKind ?? 'DEPO'}`
                        : 'DEPO';
  const isAssignOpen = isExpanded && cards.expandedMode === 'assign';
  const isDetailOpen = isExpanded && cards.expandedMode === 'detail';
  const toggleCard = (mode: 'assign' | 'detail') => {
    sfx.click();
    assign.setParkingTarget(null);
    if (isExpanded && cards.expandedMode === mode) {
      cards.setExpandedMode('menu');
      if (cards.editingTrainId === t.id) cards.setEditingTrainId(null);
      return;
    }
    cards.setExpandedTrainId(t.id);
    cards.setExpandedMode(mode);
  };

  // Current position: Depo / Balai Yasa / on the line / station platform
  const curSt = game.stations[t.lastStationId];
  const curStName = curSt?.name ?? t.lastStationId;
  const stagingSt =
    t.stablingLocation === 'station_platform' && t.stagingStationId && t.stagingStationId !== t.lastStationId
      ? game.stations[t.stagingStationId]
      : null;
  const depotStId = t.stablingDepotStationId ?? t.lastStationId;
  const depotStName = game.stations[depotStId]?.name ?? curStName;
  const location: { kind: 'alert' | 'depot' | 'balai_yasa' | 'line' | 'platform'; label: string } =
    t.status === 'breakdown' || t.status === 'waiting_fuel'
      ? { kind: 'alert', label: `${statusLabel} · ${curStName}` }
      : t.status === 'maintenance'
        ? t.maintenance?.activeServiceFacility === 'balai_yasa'
          ? {
              kind: 'balai_yasa',
              label:
                t.maintenance?.activeBalaiYasaName ??
                resolveNearestUnlockedBalaiYasa(game, t.lastStationId).name,
            }
          : { kind: 'depot', label: `Depo ${depotStName}` }
        : t.stablingLocation === 'balai_yasa'
          ? { kind: 'balai_yasa', label: resolveNearestUnlockedBalaiYasa(game, t.lastStationId).name }
          : t.stablingLocation === 'depot' || t.status === 'parked'
            ? { kind: 'depot', label: `Depo ${depotStName}` }
            : t.status === 'running' && assignedRoute
              ? {
                  kind: 'line',
                  label: `Menuju ${
                    game.stations[
                      assignedRoute.stationIds[t.direction === 1 ? assignedRoute.stationIds.length - 1 : 0]
                    ]?.name ?? ''
                  }`,
                }
              : trainIsFreight && t.assignedFreightSidingSlot
                ? {
                    kind: 'platform',
                    label: `Terminal ${curStName} · Siding ${t.assignedFreightSidingSlot}`,
                  }
                : stagingSt
                  ? {
                      kind: 'platform',
                      label: `Peron ${stagingSt.name}${t.assignedPlatformTrack ? ` · J${t.assignedPlatformTrack}` : ''} (→ ${curSt?.code ?? t.lastStationId})`,
                    }
                  : {
                      kind: 'platform',
                      label: `Peron ${curStName}${t.assignedPlatformTrack ? ` · Jalur ${t.assignedPlatformTrack}` : ''}`,
                    };

  return (
    <div className={`game-card fleet-card${isAlert ? ' highlight' : ''}${isExpanded ? ' is-open' : ''}`}>
      {/* Single-line Bar Header: Nama + Posisi + Chevron (Tugaskan Relasi & Detail muncul di dropdown) */}
      <button
        type="button"
        data-guide={
          !isExpanded ? (!t.routeId ? 'fleet-card' : !isNewTraction(t.locoSpecId) ? 'fleet-old' : undefined) : undefined
        }
        className={`fleet-card-head fleet-card-bar${
          (game.tutorialStep === 6 || game.tutorialStep === 10) && !t.routeId && !isExpanded
            ? ' tutorial-red-box'
            : ''
        }`}
        aria-expanded={isExpanded}
        onClick={() => {
          sfx.click();
          assign.setParkingTarget(null);
          if (isExpanded) {
            cards.setExpandedTrainId(null);
            if (cards.editingTrainId === t.id) cards.setEditingTrainId(null);
            return;
          }
          cards.setExpandedTrainId(t.id);
          cards.setExpandedMode('menu');
        }}
      >
        <strong className="fleet-card-name u-iflex u-items-center u-gap-5 u-wrap">
          {trainIsFreight && (
            <span className="badge-tag mono u-bg-amber-ink u-c-white u-fs-8 u-p-1-4">
              BARANG · {m.cargoCapacityTons}t
            </span>
          )}
          {t.secondaryLocoSpecId && (
            <span
              className="badge-tag mono u-fs-8 u-p-1-4"
              style={{ background: '#334155', color: '#fde68a' }}
            >
              2× LOKO
            </span>
          )}
          <span>{assignedRoute ? formatTrainServiceLabel(game, t) : t.name}</span>
        </strong>
        <span className="fleet-card-bar-right">
          <span className="fleet-card-location" data-kind={location.kind} title={statusLabel}>
            <span className="fleet-card-dot" aria-hidden="true" />
            <span className="fleet-card-location-text">{location.label}</span>
          </span>
          <span className="fleet-card-chevron" aria-hidden="true">
            {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </span>
        </span>
      </button>

      {/* Expanded Dropdown Details */}
      {isExpanded && (
        <div className="fleet-card-dropdown">
          <div className="fleet-card-actions fleet-card-dropdown-actions">
            <button
              type="button"
              data-guide={!t.routeId && !isAssignOpen ? 'assign-open' : undefined}
              className={`game-btn primary fleet-card-assign${isAssignOpen ? ' is-open' : ''}${
                (game.tutorialStep === 6 || game.tutorialStep === 10) && !t.routeId && !isAssignOpen
                  ? ' tutorial-red-box'
                  : ''
              }`}
              aria-pressed={isAssignOpen}
              onClick={() => toggleCard('assign')}
            >
              <RouteIcon size={13} /> Tugaskan Relasi
            </button>
            <button
              type="button"
              className={`game-btn${isDetailOpen ? ' primary' : ''}`}
              aria-pressed={isDetailOpen}
              onClick={() => toggleCard('detail')}
            >
              Detail
            </button>
          </div>
          {cards.expandedMode === 'detail' && (
            <TrainDetailSection
              game={game}
              cards={cards}
              storedLocoEntries={storedLocoEntries}
              storedCarriageEntries={storedCarriageEntries}
              t={t}
              m={m}
            />
          )}

          {/* Tugaskan Relasi: extended picker (relasi, relasi baru, parkir Depo / Balai Yasa) */}
          {cards.expandedMode === 'assign' && (
            <TrainAssignSection
              game={game}
              assign={assign}
              slotSectionRef={slotSectionRef}
              assignedCountByRoute={assignedCountByRoute}
              requiredTrainsetsByRoute={requiredTrainsetsByRoute}
              routes={routes}
              newestRouteId={newestRouteId}
              sortedAssignableRoutes={sortedAssignableRoutes}
              t={t}
              trainIsFreight={trainIsFreight}
              m={m}
            />
          )}

          {cards.expandedMode === 'detail' && (
            <>
              <TrainDiningSummaryStrip game={game} train={t} />
              <div className="u-flex u-gap-6 u-wrap">
                {cards.confirmDisbandId === t.id ? (
                  <div className="u-flex u-gap-4">
                    <button
                      type="button"
                      className="game-btn danger u-p-6-9 u-fs-10"
                      onClick={() => {
                        disbandTrainsetToInventory(t.id);
                        cards.setConfirmDisbandId(null);
                      }}
                    >
                      Yakin Bongkar?
                    </button>
                    <button
                      type="button"
                      className="game-btn u-p-6-8 u-fs-10"
                      onClick={() => cards.setConfirmDisbandId(null)}
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="game-btn u-p-6-9 u-fs-10-5"
                    title="Bongkar rangkaian dan simpan lokomotif + semua gerbong ke Inventory Depo"
                    onClick={() => {
                      sfx.click();
                      cards.setConfirmDisbandId(t.id);
                    }}
                  >
                    <Package size={12} /> Bongkar ke Gudang
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
