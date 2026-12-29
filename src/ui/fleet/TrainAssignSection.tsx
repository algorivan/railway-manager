import type { RefObject } from 'react';
import { ArrowUpDown, Check, ChevronDown, ChevronUp, Eye, Plus } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { getRouteDepartureTimeSlots, getTrainAssignedRouteIds, getTrainParkingPlan } from '../../sim/engine';
import { isFreightRoute } from '../../sim/freight';
import { useGameStore } from '../../store/useGameStore';
import { evaluateTrainAssignDraft, getLiveTrainAssignState } from '../trainAssignDraft';
import type { AssignRouteSortKey } from './assignSort';
import type { ConsistMetrics, GameState, Route, Trainset } from '../../sim/types';
import type { TrainAssignState } from './fleetPanelState';
import { DepartureSlotPicker } from './DepartureSlotPicker';
import { IdleRosterSection } from './IdleRosterSection';
import { AssignRouteTable } from './AssignRouteTable';

interface TrainAssignSectionProps {
  game: GameState;
  assign: TrainAssignState;
  slotSectionRef: RefObject<HTMLDivElement | null>;
  assignedCountByRoute: Record<string, number>;
  requiredTrainsetsByRoute: Record<string, number>;
  routes: Route[];
  newestRouteId: string;
  sortedAssignableRoutes: Route[];
  t: Trainset;
  trainIsFreight: boolean;
  m: ConsistMetrics;
}

/** Menugaskan rangkaian ke relasi, jam berangkat, dan rotasi idle. */
export function TrainAssignSection({
  game,
  assign,
  slotSectionRef,
  assignedCountByRoute,
  requiredTrainsetsByRoute,
  routes,
  newestRouteId,
  sortedAssignableRoutes,
  t,
  trainIsFreight,
  m,
}: TrainAssignSectionProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const assignTrainsetToRoute = useGameStore((s) => s.assignTrainsetToRoute);
  const setTrainsetDispatchMode = useGameStore((s) => s.setTrainsetDispatchMode);
  const cancelPendingTransition = useGameStore((s) => s.cancelPendingTransition);
  const parkTrainsetForMaintenance = useGameStore((s) => s.parkTrainsetForMaintenance);
  const openRouteBuilderForAssignment = useGameStore((s) => s.openRouteBuilderForAssignment);
  const toggleAssignSort = (key: AssignRouteSortKey) => {
    sfx.click();
    if (assign.assignSortBy === key) {
      assign.setAssignSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      assign.setAssignSortBy(key);
      assign.setAssignSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };
  const renderSortIcon = (key: AssignRouteSortKey) => {
    if (assign.assignSortBy !== key) return <ArrowUpDown size={10} />;
    return assign.assignSortDir === 'desc' ? <ChevronDown size={11} /> : <ChevronUp size={11} />;
  };
  const rosteredIds = getTrainAssignedRouteIds(t).filter((rid) => Boolean(game.routes[rid]));

  return (
    <div className="fleet-assign-panel">
      {(() => {
        const isActiveOnLine =
          t.routeId !== null &&
          t.status !== 'parked' &&
          t.status !== 'maintenance' &&
          t.status !== 'breakdown';
        const canAssign =
          m.isValid &&
          t.status !== 'maintenance' &&
          t.status !== 'breakdown' &&
          t.status !== 'waiting_fuel' &&
          t.pendingTransition?.kind !== 'maintenance' &&
          !t.pendingTransition?.parking &&
          !t.pendingTransition?.journeyChange;
        const liveAssign = getLiveTrainAssignState(t);
        const activeRouteIdForSlots =
          assign.assignDraft && assign.assignDraft.trainId === t.id
            ? assign.assignDraft.routeId
            : liveAssign.routeId;
        const timeSlots = activeRouteIdForSlots
          ? getRouteDepartureTimeSlots(game, activeRouteIdForSlots, t.id)
          : [];
        const evalDraft = evaluateTrainAssignDraft(
          t,
          assign.assignDraft,
          timeSlots,
          activeRouteIdForSlots ? game.routes[activeRouteIdForSlots]?.name : undefined,
        );

        const applyAssignDraft = () => {
          if (!canAssign || !evalDraft.canApprove) return;
          const plan = evalDraft.applyPlan;
          if (plan.shouldSetDispatchMode) {
            setTrainsetDispatchMode(t.id, plan.dispatchMode, plan.pinnedSlotIds);
          }
          if (plan.shouldAssignRoute) {
            assignTrainsetToRoute(t.id, plan.routeId, plan.slotSelection, 'auto');
          }
          assign.setAssignDraft(null);
        };

        const isTutAssignTarget = (game.tutorialStep === 6 || game.tutorialStep === 10) && !t.routeId;
        const trainCompatibleRoutes = sortedAssignableRoutes.filter(
          (r) => isFreightRoute(r) === trainIsFreight,
        );
        return (
          <>
            <div
              className={isTutAssignTarget && !evalDraft.hasChanges ? 'tutorial-red-box' : undefined}
              style={{ padding: isTutAssignTarget && !evalDraft.hasChanges ? 5 : 0 }}
            >
              {isTutAssignTarget && !evalDraft.hasChanges && (
                <span className="tutorial-red-tag u-mb-4">1. Pilih Relasi Dinas</span>
              )}
              <div className="fleet-assign-toolbar">
                <div className="fleet-assign-toolbar-meta">
                  <span className="fleet-assign-toolbar-title">
                    {trainIsFreight ? 'Relasi KA Barang Tersedia' : 'Relasi Tersedia'}
                  </span>
                  <span className="fleet-assign-count-pill mono">{trainCompatibleRoutes.length}</span>
                  <div className="fleet-assign-sort-group" role="group" aria-label="Urutkan daftar relasi">
                    <button
                      type="button"
                      className={`fleet-assign-sort-btn${assign.assignSortBy === 'newest' ? ' active' : ''}`}
                      onClick={() => toggleAssignSort('newest')}
                    >
                      {assign.assignSortBy === 'newest' && assign.assignSortDir === 'asc'
                        ? 'Terlama'
                        : 'Terbaru'}
                      {renderSortIcon('newest')}
                    </button>
                    <button
                      type="button"
                      className={`fleet-assign-sort-btn${assign.assignSortBy === 'name' ? ' active' : ''}`}
                      onClick={() => toggleAssignSort('name')}
                    >
                      Nama
                      {renderSortIcon('name')}
                    </button>
                    <button
                      type="button"
                      className={`fleet-assign-sort-btn${assign.assignSortBy === 'distance' ? ' active' : ''}`}
                      onClick={() => toggleAssignSort('distance')}
                    >
                      Jarak
                      {renderSortIcon('distance')}
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  className="fleet-assign-new-btn"
                  disabled={!canAssign}
                  onClick={() => {
                    sfx.click();
                    openRouteBuilderForAssignment(t.id);
                  }}
                >
                  <Plus size={12} /> Relasi Baru
                </button>
              </div>

              <AssignRouteTable
                game={game}
                assign={assign}
                assignedCountByRoute={assignedCountByRoute}
                requiredTrainsetsByRoute={requiredTrainsetsByRoute}
                newestRouteId={newestRouteId}
                sortedAssignableRoutes={sortedAssignableRoutes}
                t={t}
                trainIsFreight={trainIsFreight}
                toggleAssignSort={toggleAssignSort}
                renderSortIcon={renderSortIcon}
                canAssign={canAssign}
                evalDraft={evalDraft}
                trainCompatibleRoutes={trainCompatibleRoutes}
                slotSectionRef={slotSectionRef}
              />
              <div className="fleet-assign-park" aria-label="Parkir untuk Maintenance manual">
                {(['depot', 'balai_yasa'] as const).map((facility) => (
                  <button
                    type="button"
                    key={facility}
                    className="game-btn"
                    aria-pressed={
                      assign.parkingTarget?.trainId === t.id && assign.parkingTarget.facility === facility
                    }
                    disabled={
                      Boolean(t.pendingTransition) ||
                      !getTrainParkingPlan(game, t, facility) ||
                      (!t.routeId && t.stablingLocation === facility)
                    }
                    onClick={() => assign.setParkingTarget({ trainId: t.id, facility })}
                  >
                    Parkir di {facility === 'depot' ? 'Depo' : 'Balai Yasa'}
                  </button>
                ))}
              </div>
              {assign.parkingTarget?.trainId === t.id &&
                (() => {
                  const plan = getTrainParkingPlan(game, t, assign.parkingTarget.facility);
                  if (!plan || t.pendingTransition) return null;
                  return (
                    <div className="ops-inset ops-line fleet-parking-review">
                      <div className="ops-summary">
                        <strong>{plan.name}</strong>
                        <span>
                          {plan.afterStationId
                            ? `Setelah tiba di ${game.stations[plan.afterStationId]?.name ?? plan.afterStationId}`
                            : 'Parkir sekarang'}{' '}
                          · {t.routeId ? 'Penugasan dilepas' : 'Maintenance manual'}
                        </span>
                      </div>
                      <div className="ops-action-row">
                        <button
                          type="button"
                          className="game-btn"
                          onClick={() => assign.setParkingTarget(null)}
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          className="game-btn primary"
                          onClick={() => {
                            parkTrainsetForMaintenance(t.id, plan.facility);
                            assign.setParkingTarget(null);
                            assign.setAssignDraft(null);
                          }}
                        >
                          Konfirmasi Parkir
                        </button>
                      </div>
                    </div>
                  );
                })()}
            </div>

            {isActiveOnLine && (
              <div className="u-flex u-justify-end u-mt-6">
                <button
                  type="button"
                  className="game-btn u-p-3-7 u-fs-9 u-c-cobalt"
                  style={{ borderColor: 'var(--cobalt)' }}
                  onClick={() => {
                    sfx.click();
                    setSelectedTrainId(t.id);
                    setFollowTrainId(t.id);
                    setActivePanel(null);
                  }}
                >
                  <Eye size={10} /> Detail KA
                </button>
              </div>
            )}

            {/* Active Pending Scheduled Transition Banner */}
            {t.pendingTransition && (
              <div
                className="u-row u-mt-6 u-bg-amber-soft u-between u-gap-6 u-wrap"
                style={{ padding: '7px 8px', border: '1.5px solid var(--amber)' }}
              >
                <div className="u-fs-10 u-fw-800 u-flex-1" style={{ color: '#9a5b00' }}>
                  {t.pendingTransition.summary}
                </div>
                <button
                  type="button"
                  className="game-btn u-p-3-8 u-fs-9-5"
                  onClick={() => cancelPendingTransition(t.id)}
                >
                  Batalkan
                </button>
              </div>
            )}

            {/* Multiple-Choice Available Departure Time Slots + Dispatch Mode (Auto Pool vs Pinned Slot) */}
            {activeRouteIdForSlots && timeSlots.length > 0 && (
              <DepartureSlotPicker
                game={game}
                assign={assign}
                slotSectionRef={slotSectionRef}
                t={t}
                canAssign={canAssign}
                activeRouteIdForSlots={activeRouteIdForSlots}
                timeSlots={timeSlots}
                evalDraft={evalDraft}
                isTutAssignTarget={isTutAssignTarget}
              />
            )}

            {/* Approval Bar before applying Route / Slot changes */}
            {evalDraft.hasChanges && (
              <div
                className="u-row u-p-6-8 u-bg-cobalt-soft u-between u-gap-6 u-wrap"
                style={{ marginTop: 7, border: '1.5px solid var(--cobalt)' }}
              >
                <span
                  className="mono u-fs-10 u-fw-800 u-flex-1"
                  style={{
                    color: evalDraft.needsPinSelection ? 'var(--vermilion)' : 'var(--cobalt)',
                    minWidth: 110,
                  }}
                >
                  {evalDraft.summaryLabel}
                </span>
                <div className="u-flex u-gap-5">
                  <button
                    type="button"
                    className="game-btn u-p-4-8 u-fs-9-5"
                    onClick={() => {
                      sfx.click();
                      assign.setAssignDraft(null);
                    }}
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    data-guide="assign-approve"
                    className={`game-btn success${isTutAssignTarget && evalDraft.canApprove ? ' tutorial-red-box' : ''}`}
                    style={{ padding: '4px 10px', fontSize: 9.5 }}
                    disabled={!canAssign || !evalDraft.canApprove}
                    onClick={applyAssignDraft}
                  >
                    <Check size={11} /> Setujui
                  </button>
                </div>
              </div>
            )}

            {/* Multi-Route Idle Rotation Roster — collapses into dropdown when no eligible idle rotation exists */}
            {rosteredIds.length > 0 && (
              <IdleRosterSection
                game={game}
                assign={assign}
                routes={routes}
                t={t}
                rosteredIds={rosteredIds}
                canAssign={canAssign}
              />
            )}
          </>
        );
      })()}
    </div>
  );
}
