import { type SetStateAction, type RefObject, type Dispatch, useMemo } from 'react';
import { isElectricEmuTrain } from '../../sim/economy';
import {
  evaluateTrainMaintenance,
  formatTrainServiceLabel,
  getIdleRotationRecommendations,
  getRouteSlotCoverageSummary,
  getTrainAssignedRouteIds,
} from '../../sim/engine';
import { sortRoutesNewestFirst } from '../../sim/opsSystems';
import { sortAssignableRoutes } from './assignSort';
import type { GameState, Trainset } from '../../sim/types';
import type { FleetCardState, TrainAssignState } from './fleetPanelState';
import { IdleRotationHints } from './IdleRotationHints';
import { FleetToolbar } from './FleetToolbar';
import { FleetTrainCard } from './FleetTrainCard';
import { FleetRescueCard } from './FleetRescueCard';

interface FleetListTabProps {
  game: GameState;
  setTab: Dispatch<SetStateAction<'list' | 'inventory' | 'builder'>>;
  cards: FleetCardState;
  assign: TrainAssignState;
  slotSectionRef: RefObject<HTMLDivElement | null>;
  fleetSearch: string;
  setFleetSearch: Dispatch<SetStateAction<string>>;
  fleetFilter: 'depot' | 'krl' | 'rescue' | 'all' | 'operating' | 'idle_rotation' | 'alert';
  setFleetFilter: Dispatch<
    SetStateAction<'depot' | 'krl' | 'rescue' | 'all' | 'operating' | 'idle_rotation' | 'alert'>
  >;
  trains: Trainset[];
  assignedCountByRoute: Record<string, number>;
  storedLocoEntries: [string, number][];
  storedCarriageEntries: [string, number][];
  tab: 'list' | 'inventory' | 'builder';
}

/** Tab Armada: saran rotasi, pencarian, dan kartu tiap rangkaian. */
export function FleetListTab({
  game,
  setTab,
  cards,
  assign,
  slotSectionRef,
  fleetSearch,
  setFleetSearch,
  fleetFilter,
  setFleetFilter,
  trains,
  assignedCountByRoute,
  storedLocoEntries,
  storedCarriageEntries,
  tab,
}: FleetListTabProps) {
  // Memoize expensive idle rotation recommendations on structural assignment changes ONLY (NOT every 500ms sim tick!)
  const idleRecsSig = useMemo(() => {
    if (!game || tab !== 'list') return '';
    let sig = '';
    for (const r of Object.values(game.routes)) {
      sig += `R:${r.id}:${r.active ? 1 : 0}:${r.schedule?.configured ? 1 : 0}:${r.schedule?.tripsPerDay ?? 0}:${r.schedule?.firstDepartureMin ?? 0}:${r.schedule?.headwayMin ?? 0};`;
    }
    for (const t of Object.values(game.trainsets)) {
      sig += `T:${t.id}:${t.routeId ?? ''}:${t.assignedRouteIds?.join('.') ?? ''}:${t.dispatchMode ?? ''}:${t.assignedSlotId ?? ''}:${t.pinnedSlotIds?.join('.') ?? ''};`;
    }
    return sig;
  }, [game?.routes, game?.trainsets, tab]);
  const idleRecs = useMemo(
    () =>
      game && tab === 'list' && Object.keys(game.trainsets).length > 0
        ? getIdleRotationRecommendations(game)
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [idleRecsSig, tab],
  );
  const requiredTrainsetsByRoute = useMemo(() => {
    const out: Record<string, number> = {};
    if (!game) return out;
    for (const r of Object.values(game.routes)) {
      if (!r.active) continue;
      out[r.id] = Math.max(1, getRouteSlotCoverageSummary(game, r.id).requiredTrainsets);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idleRecsSig]);
  const rescueUnits = Object.values(game.rescueUnits ?? {});
  const routes = sortRoutesNewestFirst(game.routes);
  const activeRoutes = routes.filter((r) => r.active);
  const newestRouteId = activeRoutes[0]?.id ?? null;
  const sortedAssignableRoutes = sortAssignableRoutes(
    activeRoutes,
    assignedCountByRoute,
    assign.assignSortBy,
    assign.assignSortDir,
  );

  return (
    <div className="card-grid">
      {trains.length > 0 && idleRecs && <IdleRotationHints game={game} assign={assign} idleRecs={idleRecs} />}

      {/* Symmetrical Unified Toolbar: Narrow Search + Filters + Accent Blue Rakit Button */}
      <FleetToolbar
        game={game}
        setTab={setTab}
        fleetSearch={fleetSearch}
        setFleetSearch={setFleetSearch}
        fleetFilter={fleetFilter}
        setFleetFilter={setFleetFilter}
        trains={trains}
        rescueUnits={rescueUnits}
      />

      {trains.length === 0 && rescueUnits.length === 0 ? (
        <div className="game-card">
          <div className="u-fs-11-5 u-c-muted">
            Belum ada armada / klik <strong>+ Rakit</strong> di atas.
          </div>
        </div>
      ) : (
        (() => {
          const q = fleetSearch.trim().toLowerCase();
          const filteredTrains =
            fleetFilter === 'rescue'
              ? []
              : trains.filter((tr) => {
                  const rIds = getTrainAssignedRouteIds(tr).filter((rid) => Boolean(game.routes[rid]));
                  if (fleetFilter === 'operating') {
                    if (!tr.routeId || tr.status === 'parked' || tr.status === 'maintenance') return false;
                  } else if (fleetFilter === 'depot') {
                    if (tr.routeId && tr.status !== 'parked' && tr.status !== 'maintenance') return false;
                  } else if (fleetFilter === 'krl') {
                    if (!isElectricEmuTrain(tr)) return false;
                  } else if (fleetFilter === 'idle_rotation') {
                    if (rIds.length <= 1) return false;
                  } else if (fleetFilter === 'alert') {
                    if (
                      tr.status !== 'breakdown' &&
                      tr.status !== 'waiting_fuel' &&
                      !evaluateTrainMaintenance(tr, game.simTimeSec).isDueOrOverdue
                    ) {
                      return false;
                    }
                  }

                  if (!q) return true;
                  const serviceLbl = formatTrainServiceLabel(game, tr);
                  const routeNames = rIds
                    .map((rid) => {
                      const rr = game.routes[rid];
                      return rr
                        ? `${rr.name} ${rr.stationIds[0]} ${rr.stationIds[rr.stationIds.length - 1]}`
                        : '';
                    })
                    .join(' ');
                  const hay =
                    `${serviceLbl} ${tr.name} ${tr.code} ${tr.locoSpecId} ${routeNames}`.toLowerCase();
                  return hay.includes(q);
                });

          const filteredRescueUnits = rescueUnits.filter((ru) => {
            if (fleetFilter === 'krl' || fleetFilter === 'idle_rotation' || fleetFilter === 'alert') {
              return false;
            }
            if (fleetFilter === 'operating' && ru.status === 'standby') return false;
            if (fleetFilter === 'depot' && ru.status !== 'standby') return false;
            if (!q) return true;
            const homeSt = game.stations[ru.homeDepotStationId];
            const hay =
              `${ru.name} ${ru.code} evakuasi penolong nr ${homeSt?.name ?? ''} ${homeSt?.code ?? ''}`.toLowerCase();
            return hay.includes(q);
          });

          if (filteredTrains.length === 0 && filteredRescueUnits.length === 0) {
            return (
              <div className="game-card">
                <div className="u-fs-11-5 u-c-muted">Tidak ada hasil</div>
              </div>
            );
          }

          return (
            <>
              {trains.length === 0 && fleetFilter !== 'rescue' && (
                <div className="game-card">
                  <div className="u-fs-11-5 u-c-muted">
                    Belum ada rangkaian komersial / klik <strong>+ Rakit</strong> di atas.
                  </div>
                </div>
              )}
              {filteredTrains.map((t) => (
                <FleetTrainCard
                  key={t.id}
                  game={game}
                  cards={cards}
                  assign={assign}
                  slotSectionRef={slotSectionRef}
                  assignedCountByRoute={assignedCountByRoute}
                  storedLocoEntries={storedLocoEntries}
                  storedCarriageEntries={storedCarriageEntries}
                  requiredTrainsetsByRoute={requiredTrainsetsByRoute}
                  routes={routes}
                  newestRouteId={newestRouteId}
                  sortedAssignableRoutes={sortedAssignableRoutes}
                  t={t}
                />
              ))}
              {filteredRescueUnits.map((ru) => (
                <FleetRescueCard key={ru.id} game={game} cards={cards} ru={ru} />
              ))}
            </>
          );
        })()
      )}
    </div>
  );
}
