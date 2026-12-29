import { Check, Pencil, Trash2, X } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import type { Route, GameState } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import type { RouteDetailState, ScheduleDraftState } from './routePanelState';

interface RouteTitleActionsProps {
  game: GameState;
  detail: RouteDetailState;
  schedule: ScheduleDraftState;
  r: Route;
}

/** Lintasan relasi, ganti nama, dan hapus. */
export function RouteTitleActions({ game, detail, schedule, r }: RouteTitleActionsProps) {
  const renameRoute = useGameStore((s) => s.renameRoute);
  const deleteRoute = useGameStore((s) => s.deleteRoute);

  return (
    <div className="u-row u-between u-gap-6 u-wrap">
      {detail.editingRouteId === r.id ? (
        <form
          className="u-row u-gap-4 u-flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            renameRoute(r.id, detail.editRouteName);
            detail.setEditingRouteId(null);
          }}
        >
          <input
            className="game-input u-p-4-7 u-fs-11-5"
            value={detail.editRouteName}
            maxLength={48}
            autoFocus
            onChange={(e) => detail.setEditRouteName(e.target.value)}
          />
          <button type="submit" className="game-btn primary u-p-4-7">
            <Check size={12} />
          </button>
          <button type="button" className="game-btn u-p-4-6" onClick={() => detail.setEditingRouteId(null)}>
            <X size={12} />
          </button>
        </form>
      ) : (
        <>
          <div className="mono u-fs-10 u-c-muted u-flex-1" style={{ minWidth: 160 }}>
            {r.stationIds
              .filter((sid) => !game.stations[sid]?.isJunctionNode)
              .map((sid) => game.stations[sid]?.code ?? sid)
              .join(' → ')}
          </div>
          <div className="u-flex u-gap-4 u-shrink-0">
            <button
              type="button"
              className="game-btn u-p-3-7 u-fs-10"
              onClick={() => {
                sfx.click();
                detail.setEditingRouteId(r.id);
                detail.setEditRouteName(r.name);
              }}
            >
              <Pencil size={10} /> Ubah Nama
            </button>
            {detail.confirmDeleteRouteId === r.id ? (
              <>
                <button
                  type="button"
                  className="game-btn danger u-p-3-7 u-fs-10"
                  onClick={() => {
                    deleteRoute(r.id);
                    detail.setConfirmDeleteRouteId(null);
                    if (schedule.selectedScheduleRouteId === r.id) {
                      schedule.setSelectedScheduleRouteId('');
                      schedule.setDraftSched(null);
                      schedule.setDraftStops(null);
                    }
                  }}
                >
                  Yakin Hapus?
                </button>
                <button
                  type="button"
                  className="game-btn u-p-3-6 u-fs-10"
                  onClick={() => detail.setConfirmDeleteRouteId(null)}
                >
                  Batal
                </button>
              </>
            ) : (
              <button
                type="button"
                className="game-btn u-p-3-7 u-fs-10 u-c-vermilion"
                onClick={() => {
                  sfx.click();
                  detail.setConfirmDeleteRouteId(r.id);
                }}
              >
                <Trash2 size={10} /> Hapus
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
