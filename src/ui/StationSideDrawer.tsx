import { useState } from 'react';
import { Box, CalendarClock, Lock, Plus, Route as RouteIcon, TrainFront, Volume2, X } from 'lucide-react';
import { sfx } from '../audio/sfx';
import { getStationVoiceClip } from '../audio/stationVoiceManifest';
import { getStationDynamicDemand, getStationMarketProfile } from '../sim/economy';
import {
  computeStationTimetable,
  formatSimClock,
  formatTrainServiceLabel,
  getBalaiYasaAtStation,
  getStationMaxPlatformCount,
  getStationPlatformCount,
  getStationPlatformOccupancy,
  getStationPlatformUpgradeCost,
  resolveEffectiveDepotStation,
  stationSupportsDepotStabling,
  stationUsesRemoteDepot,
  type StationScheduledEvent,
} from '../sim/engine';
import {
  FREIGHT_COMMODITY_CATALOG,
  FREIGHT_TERMINAL_LEVELS,
  getFreightTerminalUpgradeInfo,
  getStationFreightProfile,
  getStationFreightTerminal,
  stationAllowsFreightTerminal,
} from '../sim/freight';
import { isExpansionUnlocked, isIntermodalLv3Unlocked } from '../sim/researchTree';
import { getStationStablingTracks } from '../sim/stationTrackRoles';
import type { FreightCommodityId, GameState, Station, StationClass } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { hasStation3DView } from '../three3d/station3dAvailability';
import { PriceTag } from './PriceTag';
import { FreightCommodityIcon, FreightTerminalIcon } from './FreightIcons';
import { InfoGuideButton } from './GuidebookPanel';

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
          : '';
    return (
      <span className="ssd-status canceled" title={event.statusReason ?? 'Dibatalkan'}>
        <strong>BATAL</strong>
        {shortReason && <small>{shortReason}</small>}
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
                    <th>Jalur</th>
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
                        <td className="mono" style={{ fontSize: 10.5, fontWeight: 800, textAlign: 'center' }}>
                          {ev.stablingLocation === 'depot'
                            ? 'DEPO'
                            : ev.platformTrack
                              ? `J${ev.platformTrack}`
                              : '—'}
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
  const openFleetAssembly = useGameStore((s) => s.openFleetAssembly);
  const openRouteBuilderFromStation = useGameStore((s) => s.openRouteBuilderFromStation);
  const openCorridorsPanel = useGameStore((s) => s.openCorridorsPanel);
  const station3DId = useGameStore((s) => s.station3DId);
  const openStation3DView = useGameStore((s) => s.openStation3DView);
  const closeStation3DView = useGameStore((s) => s.closeStation3DView);
  const upgradeStationPlatforms = useGameStore((s) => s.upgradeStationPlatforms);
  const switchTrainPlatformTrack = useGameStore((s) => s.switchTrainPlatformTrack);
  const shuntTrainBetweenDepotAndPlatform = useGameStore((s) => s.shuntTrainBetweenDepotAndPlatform);
  const unlockBalaiYasa = useGameStore((s) => s.unlockBalaiYasa);
  const buildOrUpgradeFreightTerminal = useGameStore((s) => s.buildOrUpgradeFreightTerminal);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const [showDetails, setShowDetails] = useState(false);
  const [switchingTrainId, setSwitchingTrainId] = useState<string | null>(null);

  const clock = formatSimClock(game.simTimeSec);
  const commuterLines = game.commuter?.lines.filter(line => line.stations.includes(station.id)) ?? [];
  const waiting = Object.entries(game.commuter?.queues ?? {})
    .filter(([pair]) => pair.startsWith(station.id + '>'))
    .flatMap(([, queue]) => queue.groups)
    .reduce((sum, group) => sum + (game.simTimeSec - group.since < 3600 ? group.count : 0), 0);
  const stationBoard = computeStationTimetable(game, station.id);
  const upcomingRows = stationBoard.currentDepartures.slice(0, MAX_CURRENT_ROWS);
  const classLabel = CLASS_LABEL[station.stationClass] ?? CLASS_LABEL.menengah;
  const statusTag = !station.unlocked
    ? station.isHeritageInactive
      ? 'Heritage'
      : 'Terkunci'
    : null;

  const platformCount = getStationPlatformCount(station);
  const maxPlatformCount = getStationMaxPlatformCount(station);
  const platformUpgradeCost = getStationPlatformUpgradeCost(station, game);
  const platformOcc = getStationPlatformOccupancy(game.trainsets, station.id);
  const stablingTracks = getStationStablingTracks(station.id);
  const supportsDepot = stationSupportsDepotStabling(station);
  const usesRemoteDepot = stationUsesRemoteDepot(station.id);
  const effectivePartnerDepot = usesRemoteDepot
    ? resolveEffectiveDepotStation(game.stations, station.id)
    : null;
  const depotTrains = Object.values(game.trainsets).filter((t) => {
    const isStabledInDepot =
      t.stablingLocation === 'depot' || (t.status === 'parked' && (supportsDepot || usesRemoteDepot));
    if (!isStabledInDepot) return false;
    if (supportsDepot) {
      return (t.stablingDepotStationId ?? t.lastStationId) === station.id;
    }
    if (usesRemoteDepot) {
      return t.lastStationId === station.id;
    }
    return false;
  });
  const balaiYasaHere = getBalaiYasaAtStation(game, station.id);
  const canUnlockByHere =
    Boolean(balaiYasaHere && !balaiYasaHere.unlocked) &&
    (station.unlocked ||
      Object.values(game.segments).some(
        (seg) => seg.unlocked && (seg.fromId === station.id || seg.toId === station.id)
      )) &&
    game.cash >= (balaiYasaHere?.unlockCost ?? Infinity);

  const stationDemand = getStationDynamicDemand(station, game.simTimeSec, game.reputation);
  const stationMarket = getStationMarketProfile(station);
  const demandTone =
    stationDemand.breakdown.totalMultiplier >= 1.2
      ? 'var(--emerald)'
      : stationDemand.breakdown.totalMultiplier < 0.85
        ? 'var(--amber)'
        : 'var(--cobalt)';
  const compTone =
    stationMarket.competitionLevel === 'ketat'
      ? 'var(--vermilion)'
      : stationMarket.competitionLevel === 'sedang'
        ? 'var(--amber)'
        : 'var(--emerald)';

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

          {/* Concise 3-Column Market & Demand Snapshot */}
          <div className="ssd-kpi-strip" aria-label="Ringkasan pasar stasiun">
            <div
              className="ssd-kpi-tile"
              title={`${stationDemand.breakdown.dayLabel} · ${stationDemand.breakdown.windowLabel} · Reputasi ×${stationDemand.breakdown.reputationMultiplier.toFixed(2)}`}
            >
              <span className="ssd-kpi-label">Demand</span>
              <span className="ssd-kpi-val mono" style={{ color: demandTone }}>
                ×{stationDemand.breakdown.totalMultiplier.toFixed(2)}
              </span>
              <span className="ssd-kpi-sub">{stationDemand.breakdown.windowLabel}</span>
            </div>
            <div
              className="ssd-kpi-tile"
              title={`Daya beli penumpang ${stationMarket.wtpLabel} (×${stationMarket.wtpIndex.toFixed(2)})`}
            >
              <span className="ssd-kpi-label">Daya Beli</span>
              <span className="ssd-kpi-val mono" style={{ color: 'var(--cobalt)' }}>
                ×{stationMarket.wtpIndex.toFixed(2)}
              </span>
              <span className="ssd-kpi-sub">{stationMarket.wtpLabel}</span>
            </div>
            <div className="ssd-kpi-tile" title={stationMarket.modalRivalLabel}>
              <span className="ssd-kpi-label">Rivalitas</span>
              <span className="ssd-kpi-val" style={{ color: compTone, textTransform: 'capitalize' }}>
                {stationMarket.competitionLevel}
              </span>
            </div>
          </div>

          {commuterLines.length > 0 && (
            <div className="ssd-facility-card" style={{ marginTop: 8 }}>
              <div className="ssd-facility-row">
                <strong style={{ fontSize: 10, color: 'var(--ink)' }}>Commuter Line</strong>
                <span className="ssd-count-pill mono">{waiting.toLocaleString('id-ID')} antre</span>
              </div>
              <div className="ssd-chip-row">
                {commuterLines.map((line) => (
                  <button
                    key={line.id}
                    type="button"
                    className="game-btn"
                    style={{ padding: '2px 7px', fontSize: 9.5 }}
                    onClick={() => setActivePanel('commuter')}
                  >
                    {line.config.from}–{line.config.to} ·{' '}
                    {line.paused ? 'Dijeda' : `${line.departures.length} PP`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Emplasemen Peron (Jalur 1..N), Pindah Jalur, Depo & Fasilitas */}
          <div className="ssd-ops-stack">
            <div className="ssd-block-head">
              <div className="ssd-block-title">
                <span className="mono">PERON</span>
                <span
                  className="ssd-count-pill mono"
                  title={`Terisi ${platformOcc.size} dari ${platformCount} jalur (Maks ${maxPlatformCount})`}
                >
                  {platformOcc.size}/{platformCount}
                </span>
                <InfoGuideButton topic="platforms" />
              </div>
              {station.unlocked && platformUpgradeCost !== null && (
                <button
                  type="button"
                  className="game-btn"
                  style={{ padding: '3px 8px', fontSize: 9.5 }}
                  disabled={game.cash < platformUpgradeCost}
                  onClick={() => upgradeStationPlatforms(station.id)}
                >
                  +1 Peron <PriceTag amount={platformUpgradeCost} size="xs" />
                </button>
              )}
            </div>

            {/* Symmetrical Platform Track Grid (click occupied track to Pindah Jalur) */}
            <div className="ssd-track-grid">
              {Array.from({ length: platformCount }, (_, i) => i + 1).map((trackNo) => {
                const occTrain = platformOcc.get(trackNo);
                const incomingTrain = !occTrain
                  ? Object.values(game.trainsets).find((ts) => {
                      if (ts.status !== 'running' || ts.approachingPlatformTrack !== trackNo || !ts.routeId) return false;
                      const r = game.routes[ts.routeId];
                      if (!r) return false;
                      const destId =
                        ts.direction === 1
                          ? r.stationIds[ts.currentSegmentIndex + 1]
                          : r.stationIds[ts.currentSegmentIndex];
                      return destId === station.id;
                    })
                  : undefined;
                const isStabling = stablingTracks.includes(trackNo);
                const isPickingTarget = Boolean(switchingTrainId);
                const isSource = Boolean(occTrain && occTrain.id === switchingTrainId);
                const stateAttr = isSource
                  ? 'source'
                  : occTrain
                    ? 'occupied'
                    : incomingTrain
                      ? 'incoming'
                      : isPickingTarget
                        ? 'target'
                        : 'free';
                return (
                  <button
                    key={trackNo}
                    type="button"
                    className="ssd-track-btn"
                    data-state={stateAttr}
                    title={
                      occTrain
                        ? `${formatTrainServiceLabel(game, occTrain)} di Jalur ${trackNo} — klik untuk Pindah Jalur`
                        : incomingTrain
                          ? `${formatTrainServiceLabel(game, incomingTrain)} dikunci masuk ke Jalur ${trackNo}`
                          : isPickingTarget
                            ? `Pindahkan rangkaian ke Jalur ${trackNo}`
                            : isStabling
                              ? `Jalur stabling ${trackNo} kosong, tanpa peron`
                              : `Jalur ${trackNo} kosong`
                    }
                    onClick={() => {
                      if (isPickingTarget && !occTrain && switchingTrainId) {
                        switchTrainPlatformTrack(switchingTrainId, trackNo);
                        setSwitchingTrainId(null);
                      } else if (occTrain) {
                        sfx.click();
                        setSwitchingTrainId(isSource ? null : occTrain.id);
                      }
                    }}
                  >
                    <strong className="mono">J{trackNo}</strong>
                    {occTrain ? (
                      <span className="mono">· {occTrain.code}</span>
                    ) : incomingTrain ? (
                      <span className="mono">→ {incomingTrain.code}</span>
                    ) : isPickingTarget ? (
                      <span>Pilih</span>
                    ) : isStabling ? (
                      <span>Stabling</span>
                    ) : null}
                  </button>
                );
              })}
              {switchingTrainId && game.trainsets[switchingTrainId] && (() => {
                const swTrain = game.trainsets[switchingTrainId];
                const swIsKrl = swTrain.locoSpecId.startsWith('KRL_');
                const canDepotHere =
                  swIsKrl || stationSupportsDepotStabling(station, false) || stationUsesRemoteDepot(station.id);
                if (!canDepotHere) return null;
                return (
                  <button
                    type="button"
                    className="ssd-track-btn"
                    data-state="depot-shunt"
                    title="Langsir darurat rangkaian terpilih masuk Depo agar jalur utama kosong"
                    onClick={() => {
                      shuntTrainBetweenDepotAndPlatform(switchingTrainId, 'depot');
                      setSwitchingTrainId(null);
                    }}
                  >
                    → Depo
                  </button>
                );
              })()}
            </div>

            {(() => {
              const queuedOutside = Object.values(game.trainsets)
                .filter((ts) => {
                  if (ts.status !== 'waiting_signal' || ts.signalHoldReason !== 'platform_queue' || !ts.routeId) {
                    return false;
                  }
                  const r = game.routes[ts.routeId];
                  if (!r) return false;
                  const destId =
                    ts.direction === 1
                      ? r.stationIds[ts.currentSegmentIndex + 1]
                      : r.stationIds[ts.currentSegmentIndex];
                  return destId === station.id;
                })
                .sort((a, b) => (a.signalQueuePosition ?? 99) - (b.signalQueuePosition ?? 99));
              if (queuedOutside.length === 0) return null;
              return (
                <div className="ssd-queue-bar">
                  <span>Antrean Masuk:</span>
                  {queuedOutside.map((qt) => {
                    const isPickedQ = switchingTrainId === qt.id;
                    return (
                      <button
                        key={qt.id}
                        type="button"
                        className="game-btn mono"
                        style={{
                          padding: '2px 7px',
                          fontSize: 9,
                          background: isPickedQ ? 'var(--rail-orange)' : 'var(--surface)',
                          color: isPickedQ ? '#fff' : 'var(--vermilion)',
                          border: `1px solid ${isPickedQ ? 'var(--rail-orange)' : 'var(--vermilion)'}`,
                        }}
                        title={`Klik lalu pilih jalur kosong J1..J${platformCount} untuk menarik ${qt.name} masuk`}
                        onClick={() => {
                          sfx.click();
                          setSwitchingTrainId(isPickedQ ? null : qt.id);
                        }}
                      >
                        #{qt.signalQueuePosition ?? 1} {qt.code}
                      </button>
                    );
                  })}
                </div>
              );
            })()}

            {switchingTrainId && game.trainsets[switchingTrainId] && (
              <div className="ssd-helper-bar">
                <span>
                  Pilih jalur untuk <strong>{game.trainsets[switchingTrainId].code}</strong>
                </span>
                <div style={{ display: 'flex', gap: 4 }}>
                  {(supportsDepot || usesRemoteDepot) && (
                    <button
                      type="button"
                      className="game-btn"
                      style={{ padding: '2px 6px', fontSize: 9 }}
                      onClick={() => {
                        shuntTrainBetweenDepotAndPlatform(switchingTrainId, 'depot');
                        setSwitchingTrainId(null);
                      }}
                    >
                      {usesRemoteDepot && effectivePartnerDepot
                        ? `Depo ${effectivePartnerDepot.code}`
                        : 'Ke Depo'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="game-btn"
                    style={{ padding: '2px 6px', fontSize: 9 }}
                    onClick={() => setSwitchingTrainId(null)}
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}

            {/* Depo Stabling Yard Summary */}
            {(supportsDepot || usesRemoteDepot) && station.unlocked && (() => {
              const depotRescueUnits = Object.values(game.rescueUnits ?? {}).filter(
                (ru) => ru.status === 'standby' && ru.homeDepotStationId === station.id
              );
              const totalDepotUnits = depotTrains.length + depotRescueUnits.length;
              return (
              <div className="ssd-facility-card">
                <div className="ssd-facility-row">
                  <strong className="mono" style={{ fontSize: 10, color: 'var(--cobalt)' }}>
                    {usesRemoteDepot
                      ? `DEPO PENYIMPANAN: ${effectivePartnerDepot ? `DEPO ${effectivePartnerDepot.code}` : 'JNG · JAKK'}`
                      : 'DEPO SINGGAH'}
                  </strong>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span className="ssd-count-pill mono">{totalDepotUnits} KA</span>
                    <InfoGuideButton topic="depo_by" />
                  </div>
                </div>
                {usesRemoteDepot && (
                  <div className="ssd-facility-note">
                    Khusus penumpang (tanpa depo) · simpan di Depo JAKK atau JNG.
                  </div>
                )}
                {(depotTrains.length > 0 || depotRescueUnits.length > 0) && (
                  <div className="ssd-chip-row">
                    {depotTrains.map((dt) => (
                      <button
                        key={dt.id}
                        type="button"
                        className="game-btn"
                        style={{ padding: '2px 7px', fontSize: 9 }}
                        title="Klik untuk langsir manual ke peron kosong"
                        onClick={() => shuntTrainBetweenDepotAndPlatform(dt.id, 'station_platform')}
                      >
                        {dt.code} → Peron
                      </button>
                    ))}
                    {depotRescueUnits.map((ru) => (
                      <button
                        key={ru.id}
                        type="button"
                        className="game-btn"
                        style={{
                          padding: '2px 7px',
                          fontSize: 9,
                          borderColor: 'rgba(217, 119, 6, 0.45)',
                          color: '#b45309',
                          background: 'rgba(245, 158, 11, 0.1)',
                        }}
                        title={`Buka detail rangkaian evakuasi ${ru.name}`}
                        onClick={() => {
                          sfx.horn();
                          setSelectedTrainId(ru.id);
                          setFollowTrainId(ru.id);
                        }}
                      >
                        {ru.code} · Evakuasi
                      </button>
                    ))}
                  </div>
                )}
              </div>
              );
            })()}

            {/* Balai Yasa Workshop Banner (on the 6 BY stations) */}
            {balaiYasaHere && (
              <div
                className="ssd-facility-card"
                data-tone={balaiYasaHere.unlocked ? 'orange' : undefined}
              >
                <div className="ssd-facility-row">
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 800,
                        fontSize: 10.5,
                        color: balaiYasaHere.unlocked ? '#b45309' : 'var(--ink)',
                      }}
                    >
                      {balaiYasaHere.name}
                    </div>
                    <div className="ssd-facility-note mono">
                      {balaiYasaHere.unlocked ? 'Aktif · Perakitan & PA' : 'Terkunci'}
                    </div>
                  </div>
                  {balaiYasaHere.unlocked ? (
                    <button
                      type="button"
                      className="game-btn primary"
                      style={{ padding: '4px 10px', fontSize: 9.5, flexShrink: 0 }}
                      onClick={() => {
                        sfx.click();
                        openFleetAssembly(balaiYasaHere.id);
                      }}
                    >
                      Rakit
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="game-btn primary"
                      style={{ padding: '4px 9px', fontSize: 9.5, flexShrink: 0 }}
                      disabled={!canUnlockByHere}
                      onClick={() => unlockBalaiYasa(balaiYasaHere.id)}
                    >
                      <Lock size={10} /> Buka <PriceTag amount={balaiYasaHere.unlockCost} size="xs" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Terminal Barang & Siding Kargo (Lv 1–3) — Hidden on passenger-only Gambir (`GMR`) */}
            {station.unlocked &&
              stationAllowsFreightTerminal(station.id) &&
              (() => {
                const ft = getStationFreightTerminal(game, station.id);
                const ftCfg = FREIGHT_TERMINAL_LEVELS[ft.level];
                const upInfo = getFreightTerminalUpgradeInfo(game, station.id);
                const nextLevel = upInfo.nextLevel;
                const upgradeCost = upInfo.costRp;
                const freightUnlocked = isExpansionUnlocked(game, 'freight');
                const lv3Unlocked = isIntermodalLv3Unlocked(game);
                const blockedByLv3Rd = nextLevel === 3 && !lv3Unlocked;
                const profile = getStationFreightProfile(station);
                const topSupply = (Object.entries(profile.dailyTonsByCommodity) as [FreightCommodityId, number | undefined][])
                  .filter(([, t]) => (t ?? 0) > 0)
                  .sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0))
                  .slice(0, 3);

                return (
                  <div
                    className="ssd-facility-card"
                    data-tone={ft.level >= 1 ? 'amber' : undefined}
                  >
                    <div className="ssd-facility-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <FreightTerminalIcon size={14} />
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 800,
                              fontSize: 10.5,
                              color: ft.level >= 1 ? '#b45309' : 'var(--ink)',
                            }}
                          >
                            Terminal Barang {ft.level >= 1 ? `Lv ${ft.level}` : ''}
                          </div>
                          <div className="ssd-facility-note mono">
                            {ft.level >= 1
                              ? `${ftCfg.slots} slot · ${ftCfg.sidingLengthM}m`
                              : `${profile.roleLabel} · Lv 1 untuk kargo`}
                          </div>
                        </div>
                      </div>
                      {!freightUnlocked ? (
                        <button
                          type="button"
                          className="game-btn"
                          style={{ padding: '3px 8px', fontSize: 9, flexShrink: 0 }}
                          onClick={() => {
                            sfx.click();
                            setActivePanel('research');
                          }}
                        >
                          <Lock size={9} /> R&amp;D
                        </button>
                      ) : nextLevel ? (
                        blockedByLv3Rd ? (
                          <button
                            type="button"
                            className="game-btn"
                            style={{ padding: '3px 8px', fontSize: 9, flexShrink: 0 }}
                            onClick={() => {
                              sfx.click();
                              setActivePanel('research');
                            }}
                          >
                            <Lock size={9} /> Riset Lv 3
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="game-btn primary"
                            style={{ padding: '3px 8px', fontSize: 9, flexShrink: 0 }}
                            disabled={game.cash < upgradeCost}
                            onClick={() => {
                              sfx.click();
                              buildOrUpgradeFreightTerminal(station.id);
                            }}
                          >
                            {ft.level === 0 ? 'Bangun Lv 1' : `Lv ${nextLevel}`} <PriceTag amount={upgradeCost} size="xs" />
                          </button>
                        )
                      ) : (
                        <span className="ssd-count-pill mono" style={{ color: '#047857' }}>
                          MAKS
                        </span>
                      )}
                    </div>

                    {topSupply.length > 0 && (
                      <div className="ssd-chip-row" style={{ fontSize: 8.8 }}>
                        {topSupply.map(([cid, tons]) => {
                          const cSpec = FREIGHT_COMMODITY_CATALOG[cid];
                          if (!cSpec) return null;
                          return (
                            <span
                              key={`sup_${cid}`}
                              className="mono"
                              title={`Pasokan harian: ${tons} ton/hr`}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                                padding: '2px 6px',
                                borderRadius: 5,
                                background: 'var(--surface)',
                                border: '1px solid var(--rule-soft)',
                              }}
                            >
                              <FreightCommodityIcon commodityId={cid} size={11} />
                              <span>{cSpec.shortName} {tons}t</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
          </div>
        </section>

        {/* Placeholder 2: Papan Jadwal Keberangkatan KA (dengan Jalur / Depo) */}
        <section className="ssd-board" aria-label="Informasi keberangkatan kereta api">
          <div className="ssd-board-banner">
            <span className="ssd-board-emblem" aria-hidden="true">
              <TrainFront size={12} />
            </span>
            <div>
              <strong>Informasi Keberangkatan KA</strong>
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
                      <span className="ssd-ka-no mono">
                        {ev.trainNumber}
                        {ev.stablingLocation === 'depot'
                          ? ' · DEPO'
                          : ev.platformTrack
                            ? ` · J${ev.platformTrack}`
                            : ''}
                      </span>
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

        {/* Placeholder 3: Aksi Cepat (Lihat Stasiun, Details Jadwal & Koridor) */}
        <section className="ssd-actions-bar" aria-label="Navigasi stasiun">
          {(hasStation3DView(station.id) || station3DId === station.id) && (
            <button
              type="button"
              className="game-btn primary"
              onClick={() => {
                sfx.click();
                if (station3DId === station.id) {
                  closeStation3DView();
                } else {
                  openStation3DView(station.id);
                }
              }}
            >
              <Box size={13} />
              {station3DId === station.id ? 'Kembali ke Peta' : 'Lihat Stasiun'}
            </button>
          )}
          <button
            type="button"
            className="game-btn"
            style={{ gridColumn: 'auto' }}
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
            className="game-btn"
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
