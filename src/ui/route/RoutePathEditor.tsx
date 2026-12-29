import { Check, Plus, X } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { isCommuterRoute, isRouteFullyElectrified } from '../../sim/economy';
import { findPathThroughWaypoints } from '../../sim/engine';
import type { Route, GameState, Station } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { StationSearchSelect } from '../StationSearchSelect';
import type { ScheduleDraftState, RoutePathEditState } from './routePanelState';

interface RoutePathEditorProps {
  game: GameState;
  schedule: ScheduleDraftState;
  pathEdit: RoutePathEditState;
  unlockedStations: Station[];
  activeSchedRoute: Route;
}

/** Mengubah stasiun asal, tujuan, dan lintasan. */
export function RoutePathEditor({
  game,
  schedule,
  pathEdit,
  unlockedStations,
  activeSchedRoute,
}: RoutePathEditorProps) {
  const updateRoutePath = useGameStore((s) => s.updateRoutePath);
  const selectableStations = unlockedStations.filter((s) => !s.isJunctionNode && !s.isDepotOnly);
  const isEditLoop = Boolean(pathEdit.editPathFromId && pathEdit.editPathFromId === pathEdit.editPathToId);
  const editPathPreview =
    pathEdit.editPathFromId && pathEdit.editPathToId && (!isEditLoop || pathEdit.editPathViaIds.length > 0)
      ? findPathThroughWaypoints(
          game,
          [pathEdit.editPathFromId, ...pathEdit.editPathViaIds, pathEdit.editPathToId],
          activeSchedRoute.serviceType,
        )
      : null;
  const editNeedsLaa = Boolean(
    editPathPreview &&
    isCommuterRoute(activeSchedRoute) &&
    !isRouteFullyElectrified(game, editPathPreview.segmentIds),
  );
  const previewVisibleStations = editPathPreview
    ? editPathPreview.stationIds.filter((sid) => !game.stations[sid]?.isJunctionNode)
    : [];
  const canSavePath = Boolean(editPathPreview && !editNeedsLaa);
  const addableViaStations = selectableStations.filter(
    (s) =>
      s.id !== pathEdit.editPathFromId &&
      s.id !== pathEdit.editPathToId &&
      !pathEdit.editPathViaIds.includes(s.id),
  );
  return (
    <div className="ops-inset route-path-editor" role="region" aria-label="Edit stasiun yang dilalui relasi">
      <div className="u-row u-between u-gap-6">
        <strong className="u-fs-11 u-c-cobalt">Edit Stasiun yang Dilalui</strong>
        <button
          type="button"
          className="game-btn u-p-2-7 u-fs-10"
          onClick={() => {
            sfx.click();
            pathEdit.setEditingPathRouteId(null);
          }}
        >
          <X size={11} /> Tutup
        </button>
      </div>

      <div className="route-builder-stations">
        <div>
          <label className="u-block u-fs-10 u-fw-700 u-c-muted u-mb-3">STASIUN ASAL</label>
          <StationSearchSelect
            stations={selectableStations}
            inlineOptions
            ariaLabel="Edit Stasiun Asal"
            value={pathEdit.editPathFromId}
            onChange={(sid) => {
              pathEdit.setEditPathFromId(sid);
              pathEdit.setEditPathViaIds((prev) => prev.filter((id) => id !== sid));
            }}
          />
        </div>
        <div>
          <label className="u-block u-fs-10 u-fw-700 u-c-muted u-mb-3">STASIUN TUJUAN</label>
          <StationSearchSelect
            stations={selectableStations}
            inlineOptions
            ariaLabel="Edit Stasiun Tujuan"
            value={pathEdit.editPathToId}
            onChange={(sid) => {
              pathEdit.setEditPathToId(sid);
              pathEdit.setEditPathViaIds((prev) => prev.filter((id) => id !== sid));
            }}
          />
        </div>
      </div>

      <div className="u-grid u-gap-5">
        <label className="u-fs-10 u-fw-700 u-c-muted">
          {isEditLoop ? 'STASIUN VIA LINGKAR (WAJIB MIN. 1)' : 'STASIUN VIA (OPSIONAL)'}
        </label>
        {pathEdit.editPathViaIds.length > 0 && (
          <div className="route-via-chips">
            {pathEdit.editPathViaIds.map((vid, idx) => {
              const vst = game.stations[vid];
              return (
                <span key={`${vid}-${idx}`} className="route-via-chip mono">
                  <span>
                    {idx + 1}. {vst?.code ?? vid}
                  </span>
                  {idx > 0 && (
                    <button
                      type="button"
                      className="route-via-chip-btn"
                      aria-label={`Geser ${vst?.code ?? vid} lebih awal`}
                      onClick={() => {
                        sfx.click();
                        pathEdit.setEditPathViaIds((prev) => {
                          const copy = [...prev];
                          [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                          return copy;
                        });
                      }}
                    >
                      ↑
                    </button>
                  )}
                  {idx < pathEdit.editPathViaIds.length - 1 && (
                    <button
                      type="button"
                      className="route-via-chip-btn"
                      aria-label={`Geser ${vst?.code ?? vid} lebih akhir`}
                      onClick={() => {
                        sfx.click();
                        pathEdit.setEditPathViaIds((prev) => {
                          const copy = [...prev];
                          [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                          return copy;
                        });
                      }}
                    >
                      ↓
                    </button>
                  )}
                  <button
                    type="button"
                    className="route-via-chip-btn is-remove"
                    aria-label={`Hapus via ${vst?.code ?? vid}`}
                    onClick={() => {
                      sfx.click();
                      pathEdit.setEditPathViaIds((prev) => prev.filter((_, i) => i !== idx));
                    }}
                  >
                    ×
                  </button>
                </span>
              );
            })}
          </div>
        )}
        <div className="u-row u-gap-6">
          <div className="u-flex-1 u-min-w-0">
            <StationSearchSelect
              stations={addableViaStations}
              inlineOptions
              ariaLabel="Tambah stasiun via"
              placeholder="Tambah stasiun yang dilalui..."
              value={pathEdit.editPathAddViaId}
              onChange={(sid) => pathEdit.setEditPathAddViaId(sid)}
            />
          </div>
          <button
            type="button"
            className="game-btn u-p-6-10 u-fs-10-5 u-shrink-0"
            disabled={!pathEdit.editPathAddViaId}
            onClick={() => {
              if (!pathEdit.editPathAddViaId) return;
              sfx.click();
              pathEdit.setEditPathViaIds((prev) =>
                prev.includes(pathEdit.editPathAddViaId) ? prev : [...prev, pathEdit.editPathAddViaId],
              );
              pathEdit.setEditPathAddViaId('');
            }}
          >
            <Plus size={12} /> Via
          </button>
        </div>
      </div>

      {editPathPreview ? (
        <div className="route-path-preview">
          <div className="route-path-preview-head mono">
            <span>
              {previewVisibleStations.length} stasiun · {editPathPreview.distanceKm} km
            </span>
            {editNeedsLaa && (
              <span className="u-c-vermilion u-fw-800">Belum seluruhnya ber-LAA 1500V DC</span>
            )}
          </div>
          <div className="route-path-chain-scroll mono">
            {previewVisibleStations.map((sid, i) => (
              <span key={`${sid}-${i}`} className="route-path-chain-item">
                {i > 0 && <span className="route-path-chain-arrow">→</span>}
                <span className="route-path-chain-pill">{game.stations[sid]?.code ?? sid}</span>
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="u-fs-10 u-fw-700 u-c-vermilion">
          {isEditLoop
            ? 'Tambahkan minimal 1 stasiun via untuk relasi lingkar.'
            : 'Jalur rel terbuka belum menghubungkan urutan stasiun tersebut.'}
        </div>
      )}

      <div className="u-flex u-justify-end u-gap-6">
        <button
          type="button"
          className="game-btn u-p-5-10 u-fs-10-5"
          onClick={() => {
            sfx.click();
            pathEdit.setEditingPathRouteId(null);
          }}
        >
          Batal
        </button>
        <button
          type="button"
          className="game-btn primary u-fs-10-5"
          style={{ padding: '5px 12px' }}
          disabled={!canSavePath}
          onClick={() => {
            const ok = updateRoutePath(activeSchedRoute.id, {
              fromId: pathEdit.editPathFromId,
              toId: pathEdit.editPathToId,
              viaStationIds: pathEdit.editPathViaIds,
            });
            if (ok) {
              schedule.setDraftStops(null);
              schedule.setDraftSched(null);
              schedule.setDraftRouteViaId(null);
              pathEdit.setEditingPathRouteId(null);
            }
          }}
        >
          <Check size={12} /> Simpan Lintasan
        </button>
      </div>
    </div>
  );
}
