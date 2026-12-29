import type { JSX, RefObject } from 'react';
import { Check } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { isCommuterRoute, isElectricEmuTrain, isRouteFullyElectrified } from '../../sim/economy';
import { requiresInitialGapeka } from '../../sim/engine';
import { draftSelectRoute, type EvaluatedTrainAssignDraft } from '../trainAssignDraft';
import type { AssignRouteSortKey } from './assignSort';
import type { GameState, Route, Trainset } from '../../sim/types';
import type { TrainAssignState } from './fleetPanelState';
import { isGuidedRoute } from './guidedFleet';

interface AssignRouteTableProps {
  game: GameState;
  assign: TrainAssignState;
  assignedCountByRoute: Record<string, number>;
  requiredTrainsetsByRoute: Record<string, number>;
  newestRouteId: string;
  sortedAssignableRoutes: Route[];
  t: Trainset;
  trainIsFreight: boolean;
  toggleAssignSort: (key: AssignRouteSortKey) => void;
  renderSortIcon: (key: AssignRouteSortKey) => JSX.Element;
  canAssign: boolean;
  evalDraft: EvaluatedTrainAssignDraft;
  trainCompatibleRoutes: Route[];
  slotSectionRef: RefObject<HTMLDivElement | null>;
}

/** Tabel relasi yang bisa dilayani rangkaian ini. */
export function AssignRouteTable({
  game,
  assign,
  assignedCountByRoute,
  requiredTrainsetsByRoute,
  newestRouteId,
  sortedAssignableRoutes,
  t,
  trainIsFreight,
  toggleAssignSort,
  renderSortIcon,
  canAssign,
  evalDraft,
  trainCompatibleRoutes,
  slotSectionRef,
}: AssignRouteTableProps) {
  const scrollToSlotSection = () => {
    if (typeof window === 'undefined') return;
    window.requestAnimationFrame(() => {
      slotSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      slotSectionRef.current?.focus({ preventScroll: true });
    });
  };

  return (
    <div className="fleet-assign-table-wrap" role="region" aria-label="Tabel pilihan relasi dinas">
      {trainCompatibleRoutes.length === 0 ? (
        <div className="fleet-assign-empty">
          {trainIsFreight ? 'Belum ada relasi KA Barang aktif.' : 'Belum ada relasi aktif.'}
        </div>
      ) : (
        <table className="fleet-assign-table">
          <thead>
            <tr>
              <th>
                <button
                  type="button"
                  className={`fleet-assign-th-btn${assign.assignSortBy === 'name' ? ' active' : ''}`}
                  onClick={() => toggleAssignSort('name')}
                >
                  Relasi {renderSortIcon('name')}
                </button>
              </th>
              <th>Lintas</th>
              <th className="col-hide-sm">
                <button
                  type="button"
                  className={`fleet-assign-th-btn${assign.assignSortBy === 'distance' ? ' active' : ''}`}
                  onClick={() => toggleAssignSort('distance')}
                >
                  Jarak {renderSortIcon('distance')}
                </button>
              </th>
              <th className="col-hide-sm">
                <button
                  type="button"
                  className={`fleet-assign-th-btn${assign.assignSortBy === 'assigned' ? ' active' : ''}`}
                  onClick={() => toggleAssignSort('assigned')}
                >
                  Armada {renderSortIcon('assigned')}
                </button>
              </th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {trainCompatibleRoutes.map((r) => {
              const selected = evalDraft.effectiveRouteId === r.id;
              const isCurrent = t.routeId === r.id;
              const needsGapeka = requiresInitialGapeka(r);
              const trainIsEmu = isElectricEmuTrain(t);
              const routeIsCommuter = isCommuterRoute(r);
              const routeIsLaa = isRouteFullyElectrified(game, r.segmentIds);
              const tractionBlocked = (trainIsEmu && !routeIsLaa) || (!trainIsEmu && routeIsCommuter);
              const isDisabled = !canAssign || needsGapeka || tractionBlocked;
              const codeA = game.stations[r.stationIds[0]]?.code ?? r.stationIds[0];
              const codeB =
                game.stations[r.stationIds[r.stationIds.length - 1]]?.code ??
                r.stationIds[r.stationIds.length - 1];
              const assignedCount = assignedCountByRoute[r.id] ?? 0;
              const routeReqCount = requiredTrainsetsByRoute[r.id] ?? 1;
              const handleSelectRow = () => {
                if (isDisabled) return;
                sfx.click();
                assign.setAssignDraft(draftSelectRoute(t, r.id));
                scrollToSlotSection();
              };
              return (
                <tr
                  key={r.id}
                  data-guide={!t.routeId && !isDisabled && isGuidedRoute(game, r, t) ? 'assign-route' : undefined}
                  className={`${selected ? 'selected' : ''}${isDisabled ? ' is-disabled' : ''}`}
                  aria-selected={selected}
                  onClick={handleSelectRow}
                >
                  <td>
                    <div className="fleet-assign-route-cell">
                      <span
                        className="fleet-assign-color-dot"
                        style={{ background: r.color }}
                        aria-hidden="true"
                      />
                      <div className="fleet-assign-route-name">
                        <strong>{r.name}</strong>
                        <div className="fleet-assign-route-badges">
                          {routeIsCommuter && (
                            <span
                              className="fleet-assign-tag u-c-sky-ink"
                              style={{ background: 'rgba(2, 132, 199, 0.14)' }}
                            >
                              KRL
                            </span>
                          )}
                          {routeIsLaa && !routeIsCommuter && (
                            <span
                              className="fleet-assign-tag"
                              style={{ background: 'rgba(14, 165, 233, 0.12)', color: '#0284c7' }}
                            >
                              LAA
                            </span>
                          )}
                          {r.id === newestRouteId && sortedAssignableRoutes.length > 1 && (
                            <span className="fleet-assign-tag is-new">Terbaru</span>
                          )}
                          {isCurrent && <span className="fleet-assign-tag is-active">Aktif</span>}
                          {needsGapeka && <span className="fleet-assign-tag is-warn">Simpan GAPEKA</span>}
                          {trainIsEmu && !routeIsLaa && (
                            <span className="fleet-assign-tag is-warn">Butuh LAA</span>
                          )}
                          {!trainIsEmu && routeIsCommuter && (
                            <span className="fleet-assign-tag is-warn">Khusus KRL</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="fleet-assign-corridor mono">
                      <span className="fleet-assign-code-sq">{codeA}</span>
                      <span aria-hidden="true">↔</span>
                      <span className="fleet-assign-code-sq">{codeB}</span>
                    </div>
                  </td>
                  <td className="col-hide-sm fleet-assign-num-cell mono">{r.totalDistanceKm} km</td>
                  <td className="col-hide-sm fleet-assign-num-cell mono">
                    <span
                      className="u-fw-800"
                      style={{
                        color: assignedCount >= routeReqCount ? 'var(--emerald)' : 'var(--amber)',
                      }}
                      title={`Terisi ${assignedCount} dari ${routeReqCount} rangkaian yang dibutuhkan`}
                    >
                      {assignedCount}/{routeReqCount} KA
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      aria-pressed={selected}
                      className={`fleet-assign-pick-btn${selected ? ' selected' : ''}`}
                      disabled={isDisabled}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectRow();
                      }}
                    >
                      {selected ? (
                        <>
                          <Check size={11} /> Dipilih
                        </>
                      ) : needsGapeka ? (
                        'GAPEKA'
                      ) : (
                        'Pilih'
                      )}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
