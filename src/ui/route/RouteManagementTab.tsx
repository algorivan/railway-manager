import { Plus, Search } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import {
  createDefaultSchedule,
  evaluateCorridorSupplyDemand,
  getRouteSlotCoverageSummary,
  getTrainAssignedRouteIds,
} from '../../sim/engine';
import type { Route, GameState, RouteSchedule, Station, Trainset } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import type { Dispatch, SetStateAction, RefObject } from 'react';
import type { RouteDetailState, ScheduleDraftState, RoutePathEditState } from './routePanelState';
import { RouteListCard } from './RouteListCard';
import { RouteDetailHeader } from './RouteDetailHeader';
import { TimetableEditor } from './TimetableEditor';
import { RouteFareEditor } from './RouteFareEditor';

interface RouteManagementTabProps {
  game: GameState;
  detail: RouteDetailState;
  schedule: ScheduleDraftState;
  tab: 'routes' | 'timetable';
  setTab: Dispatch<SetStateAction<'routes' | 'timetable' | 'new' | 'network'>>;
  pathEdit: RoutePathEditState;
  routeDetailRef: RefObject<HTMLDivElement | null>;
  routeSearch: string;
  setRouteSearch: Dispatch<SetStateAction<string>>;
  routeFilter: 'all' | 'active' | 'no_fleet' | 'deficit' | 'unconfigured';
  setRouteFilter: Dispatch<SetStateAction<'all' | 'active' | 'no_fleet' | 'deficit' | 'unconfigured'>>;
  unlockedStations: Station[];
  routes: Route[];
}

/** Tab Relasi dan Jadwal: daftar relasi di kiri, rincian di kanan. */
export function RouteManagementTab({
  game,
  detail,
  schedule,
  tab,
  setTab,
  pathEdit,
  routeDetailRef,
  routeSearch,
  setRouteSearch,
  routeFilter,
  setRouteFilter,
  unlockedStations,
  routes,
}: RouteManagementTabProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openFleetTrainDetail = useGameStore((s) => s.openFleetTrainDetail);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const activeSchedRoute = routes.find((r) => r.id === schedule.selectedScheduleRouteId) ?? routes[0] ?? null;
  const currentSched: RouteSchedule | null = activeSchedRoute
    ? (schedule.draftSched ??
      activeSchedRoute.schedule ??
      createDefaultSchedule(activeSchedRoute.totalDistanceKm))
    : null;
  const trainList = Object.values(game.trainsets);
  const describeTrainStatus = (tr: Trainset): string => {
    const stCode = game.stations[tr.lastStationId]?.code ?? tr.lastStationId;
    if (tr.status === 'running') {
      const r = tr.routeId ? game.routes[tr.routeId] : null;
      const destId = r ? r.stationIds[tr.direction === 1 ? r.stationIds.length - 1 : 0] : null;
      return `Melaju → ${destId ? (game.stations[destId]?.code ?? destId) : stCode}`;
    }
    if (tr.status === 'boarding') return `Boarding · ${stCode}`;
    if (tr.status === 'waiting_signal') return `Sinyal · ${stCode}`;
    if (tr.status === 'waiting_schedule') return `Siap Slot · ${stCode}`;
    if (tr.status === 'turnaround') return `Langsir · ${stCode}`;
    if (tr.status === 'waiting_fuel') return `BBM Habis · ${stCode}`;
    if (tr.status === 'breakdown') return `BLB · ${stCode}`;
    if (tr.status === 'maintenance') return `Perawatan · ${stCode}`;
    return `Depo · ${stCode}`;
  };
  const inspectAssignedTrain = (tr: Trainset) => {
    sfx.click();
    const isOnLine = tr.routeId !== null && tr.status !== 'parked' && tr.status !== 'maintenance';
    if (isOnLine) {
      setSelectedTrainId(tr.id);
      setFollowTrainId(tr.id);
      setActivePanel(null);
    } else {
      openFleetTrainDetail(tr.id);
    }
  };
  const routeMeta = routes.map((route) => {
    const assignedTrains = trainList.filter((train) => getTrainAssignedRouteIds(train).includes(route.id));
    const assignedCount = assignedTrains.length;
    const slotCov = getRouteSlotCoverageSummary(game, route.id);
    const requiredCount = Math.max(1, slotCov.requiredTrainsets);
    const sd = evaluateCorridorSupplyDemand(game, route.stationIds, route.stopStationIds, route.serviceType);
    const isConfigured = Boolean(route.schedule?.configured);
    const isDeficit = sd.demandStatus === 'deficit' || sd.demandStatus === 'potential';
    return {
      route,
      assignedTrains,
      assignedCount,
      requiredCount,
      remainingNeeded: slotCov.remainingTrainsetsNeeded,
      isConfigured,
      isDeficit,
    };
  });
  const query = routeSearch.trim().toLowerCase();
  const filteredMeta = routeMeta.filter(({ route, assignedCount, isConfigured, isDeficit }) => {
    if (routeFilter === 'active' && assignedCount === 0) return false;
    if (routeFilter === 'no_fleet' && assignedCount > 0) return false;
    if (routeFilter === 'deficit' && !isDeficit) return false;
    if (routeFilter === 'unconfigured' && isConfigured) return false;
    if (!query) return true;
    const stations = route.stationIds
      .map((id) => `${id} ${game.stations[id]?.code ?? ''} ${game.stations[id]?.name ?? ''}`)
      .join(' ');
    return `${route.name} ${stations}`.toLowerCase().includes(query);
  });

  return (
    <div className="route-management-layout">
      <div className="route-management-list" aria-label="Daftar relasi">
        <div className="game-card route-management-tools">
          <div className="route-management-search">
            <label className="route-search-field">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                aria-label="Cari relasi, stasiun, atau kode"
                placeholder="Cari relasi, stasiun, atau kode"
                value={routeSearch}
                onChange={(e) => setRouteSearch(e.target.value)}
              />
            </label>
            <button
              type="button"
              className={`game-btn primary ${game.tutorialStep === 3 ? 'tutorial-highlight' : ''}`}
              onClick={() => setTab('new')}
            >
              <Plus size={15} /> Tambah Relasi
            </button>
          </div>
          <div className="route-management-filters" aria-label="Filter relasi">
            {(
              [
                ['all', `Semua (${routeMeta.length})`],
                ['active', `Beroperasi (${routeMeta.filter((m) => m.assignedCount > 0).length})`],
                ['no_fleet', `Tanpa Armada (${routeMeta.filter((m) => m.assignedCount === 0).length})`],
                ['deficit', `Peluang (${routeMeta.filter((m) => m.isDeficit).length})`],
                ['unconfigured', `Belum GAPEKA (${routeMeta.filter((m) => !m.isConfigured).length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                type="button"
                key={id}
                className={`game-btn ${routeFilter === id ? 'primary' : ''}`}
                aria-pressed={routeFilter === id}
                onClick={() => {
                  sfx.click();
                  setRouteFilter(id);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {filteredMeta.length === 0 && (
          <div className="game-card">
            {routes.length ? 'Tidak ada relasi yang cocok.' : 'Belum ada relasi.'}
          </div>
        )}
        {filteredMeta.map(({ route, assignedTrains, assignedCount, requiredCount, remainingNeeded }) => (
          <RouteListCard
            key={route.id}
            game={game}
            detail={detail}
            schedule={schedule}
            routeDetailRef={routeDetailRef}
            activeSchedRoute={activeSchedRoute}
            trainList={trainList}
            describeTrainStatus={describeTrainStatus}
            inspectAssignedTrain={inspectAssignedTrain}
            route={route}
            assignedTrains={assignedTrains}
            assignedCount={assignedCount}
            requiredCount={requiredCount}
            remainingNeeded={remainingNeeded}
          />
        ))}
      </div>
      <div className="route-management-detail" id="route-selected-detail" ref={routeDetailRef} tabIndex={-1}>
        {activeSchedRoute && currentSched ? (
          (() => {
            const activeAssignedTrains = trainList.filter((tr) =>
              getTrainAssignedRouteIds(tr).includes(activeSchedRoute.id),
            );
            return (
              <>
                <RouteDetailHeader
                  game={game}
                  detail={detail}
                  schedule={schedule}
                  tab={tab}
                  setTab={setTab}
                  pathEdit={pathEdit}
                  unlockedStations={unlockedStations}
                  activeSchedRoute={activeSchedRoute}
                  trainList={trainList}
                  describeTrainStatus={describeTrainStatus}
                  inspectAssignedTrain={inspectAssignedTrain}
                  activeAssignedTrains={activeAssignedTrains}
                  routes={routes}
                />
                {tab === 'routes' ? (
                  <RouteFareEditor
                    game={game}
                    detail={detail}
                    schedule={schedule}
                    setTab={setTab}
                    activeSchedRoute={activeSchedRoute}
                  />
                ) : (
                  <TimetableEditor
                    game={game}
                    detail={detail}
                    schedule={schedule}
                    setTab={setTab}
                    unlockedStations={unlockedStations}
                    activeSchedRoute={activeSchedRoute}
                    currentSched={currentSched}
                    activeAssignedTrains={activeAssignedTrains}
                  />
                )}
              </>
            );
          })()
        ) : (
          <div className="game-card u-gap-8">
            <strong className="u-fs-12-5">Belum ada relasi dipilih</strong>
            <span className="u-fs-11 u-c-muted">
              Buat relasi baru untuk mengatur Jadwal GAPEKA dan Tarif Relasi.
            </span>
            <button
              type="button"
              className="game-btn primary"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => setTab('new')}
            >
              <Plus size={14} /> Tambah Relasi
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
