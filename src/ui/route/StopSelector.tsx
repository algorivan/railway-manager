import { sfx } from '../../audio/sfx';
import { isCommuterRoute } from '../../sim/economy';
import {
  estimateRouteOneWayMinutes,
  findPathViaStation,
  getRouteStopStationIds,
  getStopPresetIds,
  type StopPresetId,
} from '../../sim/engine';
import type { Route, GameState, RouteSchedule, Station } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import type { ScheduleDraftState } from './routePanelState';

interface StopSelectorProps {
  game: GameState;
  schedule: ScheduleDraftState;
  unlockedStations: Station[];
  activeSchedRoute: Route;
  currentStops: string[];
  oneWayMin: number;
  isStep4: boolean;
  origCode: string;
  destCode: string;
  currentSched: RouteSchedule;
}

/** Memilih stasiun yang disinggahi. */
export function StopSelector({
  game,
  schedule,
  unlockedStations,
  activeSchedRoute,
  currentStops,
  oneWayMin,
  isStep4,
  origCode,
  destCode,
  currentSched,
}: StopSelectorProps) {
  const rerouteRouteVia = useGameStore((s) => s.rerouteRouteVia);
  const allStopOneWayMin = estimateRouteOneWayMinutes(
    activeSchedRoute,
    game.stations,
    activeSchedRoute.stationIds,
  );
  const savedMinutes = Math.max(0, allStopOneWayMin - oneWayMin);
  const stopSet = new Set(currentStops);
  const applyStops = (nextStops: string[]) => {
    const sanitized = getRouteStopStationIds(activeSchedRoute, nextStops);
    schedule.setDraftStops(sanitized);
    const nextOneWay = estimateRouteOneWayMinutes(activeSchedRoute, game.stations, sanitized);
    const minRet = currentSched.firstDepartureMin + nextOneWay + 20;
    if (currentSched.returnDepartureMin < minRet) {
      schedule.setDraftSched({
        ...currentSched,
        returnDepartureMin: Math.ceil(minRet / 15) * 15,
      });
    }
  };
  const applyStopPreset = (preset: StopPresetId) => {
    sfx.click();
    applyStops(getStopPresetIds(game, activeSchedRoute, preset));
  };
  const toggleStopStation = (stationId: string) => {
    if (stationId === origCode || stationId === destCode) return;
    const st = game.stations[stationId];
    if (!isCommuterRoute(activeSchedRoute) && st?.krlOnly) return;
    sfx.click();
    const next = stopSet.has(stationId)
      ? currentStops.filter((id) => id !== stationId)
      : [...currentStops, stationId];
    applyStops(next);
  };

  return (
    <div
      className={isStep4 && schedule.schedRedStep === 1 ? 'tutorial-red-box' : undefined}
      style={{
        padding: 8,
        background: 'var(--paper)',
        border: '1px solid var(--rule-soft)',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      {isStep4 && schedule.schedRedStep === 1 && (
        <span className="tutorial-red-tag">1. Stasiun Pemberhentian</span>
      )}
      <div className="u-row u-between u-gap-6 u-wrap">
        <span className="u-fs-10-5 u-fw-800 u-c-ink">
          STASIUN PEMBERHENTIAN ({currentStops.filter((sid) => !game.stations[sid]?.isJunctionNode).length}/
          {activeSchedRoute.stationIds.filter((sid) => !game.stations[sid]?.isJunctionNode).length})
        </span>
        <span
          className="mono u-fs-10 u-fw-800"
          style={{ color: savedMinutes > 0 ? 'var(--emerald)' : 'var(--muted)' }}
        >
          {savedMinutes > 0
            ? `Hemat ${savedMinutes} mnt (${oneWayMin} mnt/arah)`
            : `Semua Stop (${oneWayMin} mnt/arah)`}
        </span>
      </div>

      {(() => {
        const rOrig = activeSchedRoute.stationIds[0];
        const rDest = activeSchedRoute.stationIds[activeSchedRoute.stationIds.length - 1];
        const isLoopRoute = rOrig === rDest;
        const currentViaVal = schedule.draftRouteViaId ?? activeSchedRoute.viaStationId ?? '';
        const viaPreview = findPathViaStation(
          game,
          rOrig,
          currentViaVal || undefined,
          rDest,
          activeSchedRoute.serviceType,
        );
        const pathDiffers = Boolean(
          viaPreview &&
          (viaPreview.segmentIds.join(',') !== activeSchedRoute.segmentIds.join(',') ||
            (currentViaVal || undefined) !== activeSchedRoute.viaStationId),
        );
        return (
          <div className="u-row u-gap-6 u-wrap">
            <span className="u-fs-10 u-fw-700 u-c-muted">{isLoopRoute ? 'VIA LINGKAR' : 'VIA JALUR'}</span>
            <select
              className="game-input u-flex-1 u-p-3-6 u-fs-10-5"
              style={{ minWidth: 130 }}
              value={currentViaVal}
              onChange={(e) => schedule.setDraftRouteViaId(e.target.value)}
              aria-label="Pilih Stasiun Via"
            >
              {isLoopRoute ? (
                <option value="">Pilih stasiun via...</option>
              ) : (
                <option value="">Otomatis (Jarak Terdekat)</option>
              )}
              {unlockedStations
                .filter((s) => !s.isJunctionNode && s.id !== rOrig && s.id !== rDest)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
            </select>
            <button
              type="button"
              className="game-btn u-p-4-8 u-fs-10"
              disabled={!viaPreview || !pathDiffers}
              title={
                viaPreview
                  ? `Perbarui jalur terpendek (${viaPreview.distanceKm} km · ${viaPreview.stationIds.filter((sid) => !game.stations[sid]?.isJunctionNode).length} stasiun)`
                  : 'Jalur via stasiun tersebut belum tersambung'
              }
              onClick={() => {
                rerouteRouteVia(activeSchedRoute.id, currentViaVal || undefined);
                schedule.setDraftRouteViaId(null);
                schedule.setDraftStops(null);
              }}
            >
              {pathDiffers && viaPreview ? `Terapkan (${viaPreview.distanceKm} km)` : 'Jalur Optimal'}
            </button>
          </div>
        );
      })()}

      <div className="u-grid u-cols-3 u-gap-4">
        <button
          type="button"
          className="game-btn u-fs-9-5"
          style={{ padding: '4px 5px' }}
          onClick={() => applyStopPreset('express')}
        >
          Ekspres (Hub)
        </button>
        <button
          type="button"
          className="game-btn u-fs-9-5"
          style={{ padding: '4px 5px' }}
          onClick={() => applyStopPreset('intercity')}
        >
          Antarkota
        </button>
        <button
          type="button"
          className="game-btn u-fs-9-5"
          style={{ padding: '4px 5px' }}
          onClick={() => applyStopPreset('all')}
        >
          Semua (Lokal)
        </button>
      </div>

      <div className="u-flex u-wrap u-gap-4">
        {activeSchedRoute.stationIds.map((sid, idx) => {
          const st = game.stations[sid];
          if (st?.isJunctionNode) return null;
          const isEndpoint = idx === 0 || idx === activeSchedRoute.stationIds.length - 1;
          const isKrlOnlyLocked = !isEndpoint && !isCommuterRoute(activeSchedRoute) && Boolean(st?.krlOnly);
          const isStop = !isKrlOnlyLocked && (isEndpoint || stopSet.has(sid));
          return (
            <button
              className="u-iflex u-items-center u-gap-3 u-p-4-9 u-fs-10 u-fw-800 u-r-full"
              key={`${sid}-${idx}`}
              type="button"
              disabled={isEndpoint || isKrlOnlyLocked}
              onClick={() => toggleStopStation(sid)}
              title={
                isEndpoint
                  ? `${st?.name ?? sid} (Stasiun Asal/Tujuan — wajib berhenti)`
                  : isKrlOnlyLocked
                    ? `${st?.name ?? sid} (Stasiun Kecil Khusus KRL — KA Jarak Jauh melintas langsung)`
                    : isStop
                      ? `${st?.name ?? sid} — Klik agar KERETA LANGSUNG (LS)`
                      : `${st?.name ?? sid} — Klik agar KERETA BERHENTI`
              }
              style={{
                cursor: isEndpoint || isKrlOnlyLocked ? 'default' : 'pointer',
                border: isStop ? '1.5px solid var(--cobalt)' : '1px dashed var(--rule-soft)',
                background: isEndpoint ? 'var(--ink)' : isStop ? 'var(--cobalt)' : 'var(--surface)',
                color: isStop ? '#ffffff' : 'var(--muted)',
                opacity: isEndpoint ? 0.92 : isKrlOnlyLocked ? 0.65 : 1,
              }}
            >
              <span className="mono">{st?.code ?? sid}</span>
              <span className="u-fs-9 u-fw-600">
                {isEndpoint ? 'Ujung' : isKrlOnlyLocked ? 'KRL' : isStop ? 'Stop' : 'LS'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
