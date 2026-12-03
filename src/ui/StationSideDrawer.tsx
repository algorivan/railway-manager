import { useState } from 'react';
import { CalendarClock, Plus, Route as RouteIcon, TrainFront, Volume2, X } from 'lucide-react';
import { sfx } from '../audio/sfx';
import { getStationVoiceClip } from '../audio/stationVoiceManifest';
import { getStationDynamicDemand } from '../sim/economy';
import {
  computeStationTimetable,
  formatSimClock,
  type StationScheduledEvent,
} from '../sim/engine';
import type { GameState, Station, StationClass } from '../sim/types';
import { useGameStore } from '../store/useGameStore';

const CLASS_LABEL: Record<StationClass, string> = {
  besar: 'Stasiun Besar',
  menengah: 'Stasiun Menengah',
  kecil: 'Stasiun Kecil',
};

const MAX_CURRENT_ROWS = 5;

function stripDaySuffix(hhmm: string): { time: string; dayOffset?: string } {
  const match = hhmm.match(/^(\d{2}:\d{2})\s*\((\+\d+)\)$/);
  if (!match) return { time: hhmm };
  return { time: match[1], dayOffset: match[2] };
}

function StatusCell({ event, showReason = false }: { event: StationScheduledEvent; showReason?: boolean }) {
  if (event.scheduleStatus === 'canceled') {
    const shortReason =
      event.statusReason === 'Tanpa rangkaian'
        ? 'Tanpa KA'
        : showReason && event.statusReason
          ? event.statusReason
          : 'CANCELED';
    return (
      <span className="ssd-status canceled" title={event.statusReason ?? 'Dibatalkan'}>
        <strong>BATAL</strong>
        <small>{shortReason}</small>
      </span>
    );
  }
  if (event.scheduleStatus === 'delay') {
    const est = stripDaySuffix(
      event.role === 'terminus' ? event.estimatedArrivalHHMM : event.estimatedDepartureHHMM
    );
    return (
      <span className="ssd-status delay" title={event.statusReason ?? `Terlambat ${event.delayMin} menit`}>
        <strong>DELAY</strong>
        <small className="mono">
          +{event.delayMin}m · {est.time}
        </small>
      </span>
    );
  }
  return (
    <span className="ssd-status ontime">
      <strong>TEPAT</strong>
      <small>ON TIME</small>
    </span>
  );
}

export function StationScheduleModal({
  station,
  clockDay,
  clockHHMM,
  events,
  onClose,
  onSelectTrain,
}: {
  station: Station;
  clockDay: number;
  clockHHMM: string;
  events: StationScheduledEvent[];
  onClose: () => void;
  onSelectTrain: (trainsetId: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'depart' | 'arrive' | 'pass'>('all');

  const departCount = events.filter((ev) => ev.isStop && ev.role !== 'terminus').length;
  const arriveCount = events.filter((ev) => ev.isStop && ev.role !== 'origin').length;
  const passCount = events.filter((ev) => !ev.isStop).length;

  const visibleEvents = events.filter((ev) => {
    if (filter === 'depart') return ev.isStop && ev.role !== 'terminus';
    if (filter === 'arrive') return ev.isStop && ev.role !== 'origin';
    if (filter === 'pass') return !ev.isStop;
    return true;
  });

  return (
    <div
      className="game-panel-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Jadwal lengkap stasiun ${station.name}`}
      onClick={onClose}
    >
      <div className="game-panel ssd-detail-modal" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <div className="panel-title">
            <CalendarClock size={15} />
            <span>
              Jadwal KA · {station.name} ({station.code})
            </span>
          </div>
          <div className="ssd-modal-header-right">
            <span className="mono ssd-modal-clock">
              H{clockDay} · {clockHHMM}
            </span>
            <button
              type="button"
              className="panel-close"
              aria-label="Tutup jadwal lengkap"
              onClick={onClose}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="panel-tabs">
          <button
            type="button"
            className={`tab-btn${filter === 'all' ? ' active' : ''}`}
            onClick={() => {
              sfx.click();
              setFilter('all');
            }}
          >
            Semua ({events.length})
          </button>
          <button
            type="button"
            className={`tab-btn${filter === 'depart' ? ' active' : ''}`}
            onClick={() => {
              sfx.click();
              setFilter('depart');
            }}
          >
            Berangkat ({departCount})
          </button>
          <button
            type="button"
            className={`tab-btn${filter === 'arrive' ? ' active' : ''}`}
            onClick={() => {
              sfx.click();
              setFilter('arrive');
            }}
          >
            Tiba ({arriveCount})
          </button>
          {passCount > 0 && (
            <button
              type="button"
              className={`tab-btn${filter === 'pass' ? ' active' : ''}`}
              onClick={() => {
                sfx.click();
                setFilter('pass');
              }}
            >
              Langsung ({passCount})
            </button>
          )}
        </div>

        <div className="panel-body ssd-modal-body">
          {visibleEvents.length === 0 ? (
            <div className="ssd-modal-empty">Belum ada jadwal kereta pada stasiun ini.</div>
          ) : (
            <div className="ssd-detail-table-wrap">
              <table className="ssd-detail-table">
                <thead>
                  <tr>
                    <th>KA</th>
                    <th>Kereta Api</th>
                    <th>Tujuan</th>
                    <th>Datang</th>
                    <th>Berangkat</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleEvents.map((ev) => {
                    const arr = stripDaySuffix(ev.arrivalHHMM);
                    const dep = stripDaySuffix(ev.departureHHMM);
                    const clickable = Boolean(ev.trainsetId);
                    return (
                      <tr
                        key={ev.id}
                        className={`${!ev.isStop ? 'is-pass' : ''}${clickable ? ' is-clickable' : ''}`.trim()}
                        onClick={
                          ev.trainsetId
                            ? () => {
                                sfx.horn();
                                onSelectTrain(ev.trainsetId!);
                              }
                            : undefined
                        }
                      >
                        <td className="mono ssd-detail-ka">{ev.trainNumberLabel}</td>
                        <td>
                          <div className="ssd-detail-name">{ev.routeName}</div>
                          <div className="mono ssd-detail-rel">
                            {ev.originCode} → {ev.destCode}
                            {!ev.isStop && <span className="ssd-pill-ls">LS</span>}
                            {ev.role === 'terminus' && <span className="ssd-pill-term">AKHIR</span>}
                          </div>
                        </td>
                        <td className="ssd-detail-dest">{ev.destName}</td>
                        <td className="mono ssd-detail-time">
                          {ev.role === 'origin' ? (
                            '—'
                          ) : (
                            <>
                              {arr.time}
                              {arr.dayOffset && <sup>{arr.dayOffset}</sup>}
                            </>
                          )}
                        </td>
                        <td className="mono ssd-detail-time dep">
                          {ev.role === 'terminus' ? (
                            '—'
                          ) : (
                            <>
                              {dep.time}
                              {dep.dayOffset && <sup>{dep.dayOffset}</sup>}
                            </>
                          )}
                        </td>
                        <td className="ssd-detail-status">
                          <StatusCell event={ev} showReason />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StationDetails({ game, station }: { game: GameState; station: Station }) {
  const setSelectedStationId = useGameStore((s) => s.setSelectedStationId);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const openRouteBuilderFromStation = useGameStore((s) => s.openRouteBuilderFromStation);
  const openCorridorsPanel = useGameStore((s) => s.openCorridorsPanel);
  const [showDetails, setShowDetails] = useState(false);

  const clock = formatSimClock(game.simTimeSec);
  const stationBoard = computeStationTimetable(game, station.id);
  const upcomingRows = stationBoard.currentDepartures.slice(0, MAX_CURRENT_ROWS);
  const classLabel = CLASS_LABEL[station.stationClass] ?? CLASS_LABEL.menengah;
  const statusTag = !station.unlocked
    ? station.isHeritageInactive
      ? 'Heritage'
      : 'Terkunci'
    : null;

  const stationDemand = getStationDynamicDemand(station, game.simTimeSec, game.reputation);
  const demandTone =
    stationDemand.breakdown.totalMultiplier >= 1.2
      ? 'var(--emerald)'
      : stationDemand.breakdown.totalMultiplier < 0.85
        ? 'var(--amber)'
        : 'var(--cobalt)';

  return (
    <>
      <aside className="train-side-drawer" aria-label={`Detail stasiun ${station.name}`}>
        {/* Placeholder 1: Identitas Stasiun */}
        <section className="tsd-identity ssd-identity" aria-label="Identitas stasiun">
          <div className="tsd-identity-top">
            <div className="tsd-identity-name">
              <h2>{station.name}</h2>
              <p>
                {classLabel} · <span className="mono">{station.code}</span>
                {statusTag && <span className="ssd-lock-tag">{statusTag}</span>}
              </p>
              <div
                className="mono"
                style={{
                  marginTop: 5,
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 5,
                  fontSize: 10,
                  color: 'var(--muted)',
                }}
              >
                <strong style={{ color: demandTone }}>
                  Demand ×{stationDemand.breakdown.totalMultiplier.toFixed(2)}
                </strong>
                <span>·</span>
                <span>
                  {stationDemand.breakdown.dayLabel} · {stationDemand.breakdown.windowLabel}
                </span>
                <span>·</span>
                <span>Rep ×{stationDemand.breakdown.reputationMultiplier.toFixed(2)}</span>
              </div>
            </div>
            <div className="tsd-actions">
              <button
                className="game-btn"
                type="button"
                aria-label="Putar pengumuman stasiun"
                title={
                  getStationVoiceClip(station.id)
                    ? `Putar pengumuman Stasiun ${station.name} (ElevenLabs)`
                    : `Putar pengumuman Stasiun ${station.name} (Hybrid Browser TTS)`
                }
                onClick={() => {
                  void sfx.playDynamicPaAnnouncement('arrival', station.id, {
                    force: true,
                    volume: 1.0,
                    stationName: station.name,
                  });
                }}
              >
                <Volume2 size={14} />
              </button>
              {station.unlocked && (
                <button
                  className="game-btn"
                  type="button"
                  aria-label="Buat relasi dari stasiun ini"
                  title="Buat relasi dari stasiun ini"
                  onClick={() => {
                    sfx.click();
                    openRouteBuilderFromStation(station.id);
                  }}
                >
                  <Plus size={14} />
                </button>
              )}
              <button
                className="panel-close light-bg"
                type="button"
                aria-label="Tutup detail stasiun"
                onClick={() => {
                  sfx.click();
                  setSelectedStationId(null);
                }}
              >
                <X size={15} />
              </button>
            </div>
          </div>
        </section>

        {/* Placeholder 2: Papan Jadwal Keberangkatan KA (Terkini, tanpa Peron) */}
        <section className="ssd-board" aria-label="Informasi keberangkatan kereta api">
          <div className="ssd-board-banner">
            <span className="ssd-board-emblem" aria-hidden="true">
              <TrainFront size={12} />
            </span>
            <div>
              <strong>Informasi Keberangkatan KA</strong>
              <span>Train Departure Information</span>
            </div>
          </div>

          <div className="ssd-board-subbar">
            <strong className="ssd-board-station">{station.name}</strong>
            <span className="ssd-board-day">Hari {clock.day}</span>
            <span className="ssd-board-clock mono">{clock.hhmm}</span>
          </div>

          <div className="ssd-board-head" aria-hidden="true">
            <span>Waktu</span>
            <span>Kereta Api</span>
            <span>Tujuan</span>
            <span>Status</span>
          </div>

          {upcomingRows.length === 0 ? (
            <div className="ssd-board-empty">
              {!station.unlocked
                ? 'Stasiun terkunci'
                : stationBoard.scheduledEvents.length > 0
                  ? `${stationBoard.scheduledEvents.length} KA melintas langsung`
                  : 'Belum ada keberangkatan KA'}
            </div>
          ) : (
            <ul className="ssd-board-rows">
              {upcomingRows.map((ev) => {
                const dep = stripDaySuffix(ev.departureHHMM);
                const rowContent = (
                  <>
                    <span className="ssd-col-time mono">
                      {dep.time}
                      {dep.dayOffset && <sup>{dep.dayOffset}</sup>}
                    </span>
                    <span className="ssd-col-train">
                      <span className="ssd-ka-no mono">{ev.trainNumber}</span>
                      <strong className="ssd-ka-name">{ev.routeName}</strong>
                    </span>
                    <span className="ssd-col-dest">{ev.destName}</span>
                    <span className="ssd-col-status">
                      <StatusCell event={ev} />
                    </span>
                  </>
                );
                return (
                  <li key={ev.id} className={`ssd-board-row status-${ev.scheduleStatus}`}>
                    {ev.trainsetId ? (
                      <button
                        type="button"
                        className="ssd-row-btn"
                        onClick={() => {
                          sfx.horn();
                          setSelectedTrainId(ev.trainsetId!);
                          setFollowTrainId(ev.trainsetId!);
                        }}
                      >
                        {rowContent}
                      </button>
                    ) : (
                      <div className="ssd-row-static">{rowContent}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Placeholder 3: Aksi Cepat (Details Jadwal & Koridor) */}
        <section className="ssd-actions-bar" aria-label="Navigasi stasiun">
          <button
            type="button"
            className="game-btn"
            onClick={() => {
              sfx.click();
              setShowDetails(true);
            }}
          >
            <CalendarClock size={13} />
            Details
          </button>
          <button
            type="button"
            className="game-btn primary"
            onClick={() => {
              openCorridorsPanel();
            }}
          >
            <RouteIcon size={13} />
            Koridor
          </button>
        </section>
      </aside>

      {showDetails && (
        <StationScheduleModal
          station={station}
          clockDay={clock.day}
          clockHHMM={clock.hhmm}
          events={stationBoard.scheduledEvents}
          onClose={() => {
            sfx.click();
            setShowDetails(false);
          }}
          onSelectTrain={(trainsetId) => {
            setShowDetails(false);
            setSelectedTrainId(trainsetId);
            setFollowTrainId(trainsetId);
          }}
        />
      )}
    </>
  );
}

export function StationSideDrawer() {
  const selectedStationId = useGameStore((s) => s.selectedStationId);
  const activePanel = useGameStore((s) => s.activePanel);
  const game = useGameStore((s) => (s.selectedStationId && s.activePanel === null ? s.game : null));
  const station = selectedStationId ? game?.stations[selectedStationId] : undefined;

  if (activePanel !== null || !game || !station) return null;
  return <StationDetails key={station.id} game={game} station={station} />;
}
