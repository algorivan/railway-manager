import { CalendarClock, ChevronDown, ChevronUp, Map, Tag, TrainFront } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { formatTrainServiceLabel } from '../../sim/engine';
import { LOCO_CATALOG } from '../../sim/javaData';
import type { Route, GameState, Station, Trainset } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import type { Dispatch, SetStateAction } from 'react';
import type { RouteDetailState, ScheduleDraftState, RoutePathEditState } from './routePanelState';
import { RoutePathEditor } from './RoutePathEditor';

interface RouteDetailHeaderProps {
  game: GameState;
  detail: RouteDetailState;
  schedule: ScheduleDraftState;
  tab: 'routes' | 'timetable';
  setTab: Dispatch<SetStateAction<'routes' | 'timetable' | 'new' | 'network'>>;
  pathEdit: RoutePathEditState;
  unlockedStations: Station[];
  activeSchedRoute: Route;
  trainList: Trainset[];
  describeTrainStatus: (tr: Trainset) => string;
  inspectAssignedTrain: (tr: Trainset) => void;
  activeAssignedTrains: Trainset[];
  routes: Route[];
}

/** Judul relasi, ringkasan, dan tindakan. */
export function RouteDetailHeader({
  game,
  detail,
  schedule,
  tab,
  setTab,
  pathEdit,
  unlockedStations,
  activeSchedRoute,
  trainList,
  describeTrainStatus,
  inspectAssignedTrain,
  activeAssignedTrains,
  routes,
}: RouteDetailHeaderProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openFleetForRouteAssignment = useGameStore((s) => s.openFleetForRouteAssignment);
  const openRoutePathEditor = (route: (typeof routes)[number]) => {
    sfx.click();
    pathEdit.setEditingPathRouteId(route.id);
    pathEdit.setEditPathFromId(route.stationIds[0] ?? '');
    pathEdit.setEditPathToId(route.stationIds[route.stationIds.length - 1] ?? '');
    pathEdit.setEditPathViaIds(
      route.viaStationIds && route.viaStationIds.length > 0
        ? [...route.viaStationIds]
        : route.viaStationId
          ? [route.viaStationId]
          : [],
    );
    pathEdit.setEditPathAddViaId('');
  };

  return (
    <div className="game-card route-detail-header">
      <div className="route-detail-title-row">
        <h2>{activeSchedRoute.name}</h2>
        <div className="u-iflex u-items-center u-gap-6 u-wrap">
          <button
            type="button"
            className={`game-btn${pathEdit.editingPathRouteId === activeSchedRoute.id ? ' primary' : ''} u-p-4-9 u-fs-10-5`}
            aria-expanded={pathEdit.editingPathRouteId === activeSchedRoute.id}
            onClick={() => {
              if (pathEdit.editingPathRouteId === activeSchedRoute.id) {
                sfx.click();
                pathEdit.setEditingPathRouteId(null);
              } else {
                openRoutePathEditor(activeSchedRoute);
              }
            }}
          >
            <Map size={12} aria-hidden="true" />
            <span>Edit Lintasan</span>
          </button>
          <button
            type="button"
            className={`route-detail-trainset-pill mono${detail.showDetailTrainsets ? ' is-open' : ''}`}
            aria-expanded={detail.showDetailTrainsets}
            onClick={() => {
              sfx.click();
              detail.setShowDetailTrainsets((v) => !v);
            }}
          >
            <TrainFront size={12} aria-hidden="true" />
            <span>{activeAssignedTrains.length} Trainset</span>
            {detail.showDetailTrainsets ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        </div>
      </div>
      {pathEdit.editingPathRouteId === activeSchedRoute.id && (
        <RoutePathEditor
          game={game}
          schedule={schedule}
          pathEdit={pathEdit}
          unlockedStations={unlockedStations}
          activeSchedRoute={activeSchedRoute}
        />
      )}
      {detail.showDetailTrainsets && (
        <div className="route-assigned-trainsets" aria-label={`Armada pada ${activeSchedRoute.name}`}>
          {activeAssignedTrains.length === 0 ? (
            <div className="route-assigned-empty">
              <span>Belum ada trainset ditugaskan</span>
              <button
                type="button"
                className="game-btn primary"
                onClick={() => {
                  sfx.click();
                  const freeTrain = trainList.find((tr) => !tr.routeId);
                  if (freeTrain) {
                    openFleetForRouteAssignment(freeTrain.id, activeSchedRoute.id);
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
              {activeAssignedTrains.map((tr) => {
                const locoCode = LOCO_CATALOG[tr.locoSpecId]?.code ?? tr.locoSpecId;
                const isSecondary = tr.routeId !== activeSchedRoute.id;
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
      <div className="panel-tabs" aria-label="Detail relasi">
        <button
          type="button"
          className={`tab-btn ${tab === 'timetable' ? 'active' : ''}`}
          aria-pressed={tab === 'timetable'}
          onClick={() => setTab('timetable')}
        >
          <CalendarClock size={15} /> Jadwal GAPEKA
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'routes' ? 'active' : ''}`}
          aria-pressed={tab === 'routes'}
          onClick={() => setTab('routes')}
        >
          <Tag size={15} /> Tarif Relasi
        </button>
      </div>
    </div>
  );
}
