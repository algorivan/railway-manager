import { Building2, Clock, Eye, Info, TrainFront, X } from 'lucide-react';
import { sfx } from '../audio/sfx';
import { formatMinutesHHMM, formatTrainServiceLabel } from '../sim/engine';
import type { Trainset } from '../sim/types';
import { useGameStore } from '../store/useGameStore';

function isWaitingAtStation(t: Trainset): boolean {
  return (
    !t.activeShuntRun &&
    (t.status === 'waiting_schedule' || t.status === 'turnaround' || t.status === 'boarding')
  );
}

export function StationTrainsBubblePopover() {
  const game = useGameStore((s) => s.game);
  const stationId = useGameStore((s) => s.stationBubbleStationId);
  const setStationBubbleStationId = useGameStore((s) => s.setStationBubbleStationId);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const setSelectedStationId = useGameStore((s) => s.setSelectedStationId);
  const activePanel = useGameStore((s) => s.activePanel);

  if (!game || !stationId || activePanel) return null;
  const station = game.stations[stationId];
  if (!station) return null;

  const waitingTrains = Object.values(game.trainsets)
    .filter((t) => {
      const physStId =
        t.stablingLocation === 'station_platform' && t.stagingStationId
          ? t.stagingStationId
          : t.lastStationId;
      return physStId === stationId && isWaitingAtStation(t);
    })
    .sort((a, b) => {
      const ta = a.timerSimSec ?? 0;
      const tb = b.timerSimSec ?? 0;
      return ta - tb;
    });

  return (
    <aside
      className="station-bubble-popover"
      role="dialog"
      aria-label={`Kereta menunggu di Stasiun ${station.name}`}
    >
      <div className="sbp-header">
        <div className="sbp-title-group">
          <span className="sbp-code mono">{station.code}</span>
          <div>
            <strong>Stasiun {station.name}</strong>
            <div className="sbp-sub">
              {waitingTrains.length} kereta sedang berdinas / menunggu jadwal
            </div>
          </div>
        </div>
        <button
          type="button"
          className="game-btn"
          style={{ padding: '4px 6px' }}
          aria-label="Tutup daftar kereta stasiun"
          onClick={() => {
            sfx.click();
            setStationBubbleStationId(null);
          }}
        >
          <X size={13} />
        </button>
      </div>

      <div className="sbp-list">
        {waitingTrains.length === 0 ? (
          <div className="sbp-empty">Semua kereta di stasiun ini sudah berangkat.</div>
        ) : (
          waitingTrains.map((train) => {
            const route = train.routeId ? game.routes[train.routeId] : null;
            const serviceLabel = formatTrainServiceLabel(game, train);
            const origCode = route ? game.stations[route.stationIds[0]]?.code ?? route.stationIds[0] : null;
            const destCode = route
              ? game.stations[route.stationIds[route.stationIds.length - 1]]?.code ??
                route.stationIds[route.stationIds.length - 1]
              : null;
            const waitMin = Math.max(0, Math.ceil((train.timerSimSec ?? 0) / 60));
            const statusPill =
              train.status === 'boarding'
                ? 'Boarding'
                : train.status === 'turnaround'
                  ? `Putar Arah · ${waitMin}m`
                  : train.scheduledDepartureMin !== undefined
                    ? `Berangkat ${formatMinutesHHMM(train.scheduledDepartureMin)}`
                    : `Tunggu ${waitMin}m`;
            const locPill =
              train.stablingLocation === 'depot'
                ? `Depo ${train.stablingDepotStationId ?? station.code}`
                : train.stagingStationId && train.stagingStationId !== train.lastStationId
                  ? `Siap J${train.assignedPlatformTrack ?? 1} → ${game.stations[train.lastStationId]?.code ?? train.lastStationId}`
                  : train.assignedPlatformTrack
                    ? `Jalur ${train.assignedPlatformTrack}`
                    : 'Peron';

            return (
              <div key={train.id} className="sbp-row">
                <div className="sbp-row-info">
                  <div className="sbp-train-name">
                    <TrainFront size={12} color="var(--cobalt)" />
                    <span>{serviceLabel}</span>
                  </div>
                  <div className="sbp-meta mono">
                    {origCode && destCode ? <span>{origCode} → {destCode}</span> : null}
                    <span className="sbp-pill">
                      <Clock size={10} /> {statusPill}
                    </span>
                    <span className="sbp-pill sbp-pill-loc">{locPill}</span>
                  </div>
                </div>
                <div className="sbp-row-actions">
                  <button
                    type="button"
                    className="game-btn primary"
                    style={{ padding: '4px 8px', fontSize: 10.5 }}
                    onClick={() => {
                      sfx.click();
                      setSelectedTrainId(train.id);
                    }}
                  >
                    <Info size={11} /> Detail
                  </button>
                  <button
                    type="button"
                    className="game-btn"
                    style={{ padding: '4px 6px', fontSize: 10.5 }}
                    title="Ikuti kereta"
                    aria-label={`Ikuti ${serviceLabel}`}
                    onClick={() => {
                      sfx.click();
                      setFollowTrainId(train.id);
                      setSelectedTrainId(train.id);
                    }}
                  >
                    <Eye size={11} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="sbp-footer">
        <button
          type="button"
          className="game-btn"
          style={{ width: '100%', justifyContent: 'center', fontSize: 11, padding: '6px 10px' }}
          onClick={() => {
            sfx.click();
            setSelectedStationId(station.id);
          }}
        >
          <Building2 size={12} /> Buka Detail Stasiun {station.name}
        </button>
      </div>
    </aside>
  );
}
