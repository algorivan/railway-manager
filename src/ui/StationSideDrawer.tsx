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
import type { FreightCommodityId, GameState, Station, StationClass } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { formatRupiahCompact } from './format';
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
              <div
                className="mono"
                style={{
                  marginTop: 3,
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 5,
                  fontSize: 9.5,
                  color: 'var(--muted)',
                }}
              >
                <span>
                  Daya Beli <strong style={{ color: 'var(--cobalt)' }}>{stationMarket.wtpLabel} ×{stationMarket.wtpIndex.toFixed(2)}</strong>
                </span>
                <span>·</span>
                <span style={{ color: compTone, fontWeight: 700 }}>
                  {stationMarket.modalRivalLabel}
                </span>
              </div>
            </div>
            {commuterLines.length > 0 && (
              <div className="game-card">
                <strong>Commuter Line · {waiting.toLocaleString('id-ID')} menunggu</strong>
                {commuterLines.map(line => (
                  <button key={line.id} className="game-btn" onClick={() => setActivePanel('commuter')}>
                    {line.id} · {line.config.from}–{line.config.to} · {line.paused ? 'Dijeda' : line.departures.length + ' PP'}
                  </button>
                ))}
              </div>
            )}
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

          {/* Emplasemen Peron (Jalur 1..N), Pindah Jalur, Depo Singgah & Balai Yasa */}
          <div
            style={{
              marginTop: 8,
              paddingTop: 8,
              borderTop: '1px dashed var(--rule-soft)',
              display: 'grid',
              gap: 6,
              fontSize: 10,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <span className="mono" style={{ fontWeight: 800, color: 'var(--ink)' }}>
                  PERON ({platformOcc.size}/{platformCount} · MAKS {maxPlatformCount})
                </span>
                <InfoGuideButton topic="platforms" />
              </div>
              {station.unlocked && platformUpgradeCost !== null && (
                <button
                  type="button"
                  className="game-btn"
                  style={{ padding: '2px 7px', fontSize: 9.5 }}
                  disabled={game.cash < platformUpgradeCost}
                  onClick={() => upgradeStationPlatforms(station.id)}
                >
                  +1 Peron ({formatRupiahCompact(platformUpgradeCost)})
                </button>
              )}
            </div>

            {/* Interactive Platform Track Chips (click occupied track to Pindah Jalur) */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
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
                const isPickingTarget = Boolean(switchingTrainId);
                const isSource = Boolean(occTrain && occTrain.id === switchingTrainId);
                return (
                  <button
                    key={trackNo}
                    type="button"
                    className="game-btn"
                    style={{
                      padding: '2px 6px',
                      fontSize: 9.5,
                      background: isSource
                        ? 'var(--kai-orange)'
                        : occTrain
                          ? 'var(--cobalt-soft)'
                          : incomingTrain
                            ? 'rgba(245, 158, 11, 0.14)'
                            : isPickingTarget
                              ? 'var(--emerald-soft)'
                              : 'var(--surface-alt)',
                      color: isSource
                        ? '#fff'
                        : occTrain
                          ? 'var(--cobalt)'
                          : incomingTrain
                            ? '#b45309'
                            : isPickingTarget
                              ? 'var(--emerald)'
                              : 'var(--muted)',
                      border: `1px solid ${
                        isSource
                          ? 'var(--kai-orange)'
                          : occTrain
                            ? 'var(--cobalt)'
                            : incomingTrain
                              ? '#f59e0b'
                              : isPickingTarget
                                ? 'var(--emerald)'
                                : 'var(--rule-soft)'
                      }`,
                    }}
                    title={
                      occTrain
                        ? `${formatTrainServiceLabel(game, occTrain)} di Jalur ${trackNo} — klik untuk Pindah Jalur`
                        : incomingTrain
                          ? `${formatTrainServiceLabel(game, incomingTrain)} dikunci masuk ke Jalur ${trackNo}`
                          : isPickingTarget
                            ? `Pindahkan rangkaian ke Jalur ${trackNo}`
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
                    {occTrain
                      ? ` · ${occTrain.code}`
                      : incomingTrain
                        ? ` → ${incomingTrain.code}`
                        : isPickingTarget
                          ? ' · Pindah Sini'
                          : ''}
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
                    className="game-btn"
                    style={{
                      padding: '2px 6px',
                      fontSize: 9.5,
                      background: 'var(--amber-soft)',
                      color: '#b45309',
                      border: '1px solid var(--amber)',
                    }}
                    title="Langsir darurat rangkaian terpilih masuk Depo agar jalur utama kosong"
                    onClick={() => {
                      shuntTrainBetweenDepotAndPlatform(switchingTrainId, 'depot');
                      setSwitchingTrainId(null);
                    }}
                  >
                    → Langsir Depo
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
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 4,
                    alignItems: 'center',
                    fontSize: 9.5,
                    color: 'var(--vermilion)',
                    fontWeight: 700,
                  }}
                >
                  <span>🚦 Antrean Masuk (klik lalu pilih jalur kosong):</span>
                  {queuedOutside.map((qt) => {
                    const isPickedQ = switchingTrainId === qt.id;
                    return (
                      <button
                        key={qt.id}
                        type="button"
                        className="game-btn mono"
                        style={{
                          padding: '1px 6px',
                          fontSize: 9,
                          background: isPickedQ ? 'var(--kai-orange)' : 'var(--vermilion-soft)',
                          color: isPickedQ ? '#fff' : 'var(--vermilion)',
                          border: `1px solid ${isPickedQ ? 'var(--kai-orange)' : 'var(--vermilion)'}`,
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
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 7px',
                  borderRadius: 7,
                  background: 'var(--amber-soft)',
                  border: '1px solid var(--amber)',
                  fontSize: 9.5,
                }}
              >
                <span>
                  Pindah Jalur <strong>{game.trainsets[switchingTrainId].code}</strong>: pilih jalur kosong di atas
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
                        ? `Ke Depo ${effectivePartnerDepot.code}`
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

            {/* Depo Stabling Yard Summary (Integrated Depo OR Partner Depo Notice for Gambir!) */}
            {(supportsDepot || usesRemoteDepot) && station.unlocked && (
              <div
                style={{
                  padding: '5px 7px',
                  borderRadius: 7,
                  background: 'var(--surface-alt)',
                  border: '1px solid var(--rule-soft)',
                  display: 'grid',
                  gap: 4,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: 'var(--cobalt)' }}>
                    {usesRemoteDepot
                      ? `DEPO PENYIMPANAN: ${effectivePartnerDepot ? `DEPO ${effectivePartnerDepot.code}` : 'JNG / JAKK'} (${depotTrains.length} KA)`
                      : `DEPO SINGGAH (${depotTrains.length} KA)`}
                  </strong>
                  <InfoGuideButton topic="depo_by" />
                </div>
                {usesRemoteDepot && (
                  <div className="mono" style={{ fontSize: 8.8, color: 'var(--muted)' }}>
                    {station.name} khusus penumpang (tanpa depo &amp; terminal barang) — rangkaian disimpan di Depo Jakarta Kota (JAKK) / Jatinegara (JNG).
                  </div>
                )}
                {depotTrains.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {depotTrains.map((dt) => (
                      <button
                        key={dt.id}
                        type="button"
                        className="game-btn"
                        style={{ padding: '2px 6px', fontSize: 9 }}
                        title="Klik untuk langsir manual ke peron kosong"
                        onClick={() => shuntTrainBetweenDepotAndPlatform(dt.id, 'station_platform')}
                      >
                        {dt.code} · Langsir ke Peron
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Balai Yasa Workshop Banner (on the 6 BY stations) */}
            {balaiYasaHere && (
              <div
                style={{
                  padding: '6px 8px',
                  borderRadius: 8,
                  background: balaiYasaHere.unlocked ? 'var(--kai-orange-soft)' : 'var(--surface-alt)',
                  border: `1.5px solid ${balaiYasaHere.unlocked ? 'var(--kai-orange)' : 'var(--rule-soft)'}`,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, color: balaiYasaHere.unlocked ? '#b45309' : 'var(--ink)' }}>
                    {balaiYasaHere.name}
                  </div>
                  <div className="mono" style={{ fontSize: 9, color: 'var(--muted)' }}>
                    {balaiYasaHere.unlocked ? 'Aktif · Perakitan & PA' : 'Terkunci'}
                  </div>
                </div>
                {balaiYasaHere.unlocked ? (
                  <button
                    type="button"
                    className="game-btn primary"
                    style={{ padding: '4px 8px', fontSize: 9.5, flexShrink: 0 }}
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
                    style={{ padding: '4px 8px', fontSize: 9.5, flexShrink: 0 }}
                    disabled={!canUnlockByHere}
                    onClick={() => unlockBalaiYasa(balaiYasaHere.id)}
                  >
                    <Lock size={10} /> Buka ({formatRupiahCompact(balaiYasaHere.unlockCost)})
                  </button>
                )}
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
                  .slice(0, 4);
                const topDemand: typeof topSupply = [];

                return (
                  <div
                    style={{
                      padding: '6px 8px',
                      borderRadius: 8,
                      background: ft.level >= 1 ? 'rgba(217,119,6,0.09)' : 'var(--surface-alt)',
                      border: `1.5px solid ${ft.level >= 1 ? '#d97706' : 'var(--rule-soft)'}`,
                      display: 'grid',
                      gap: 5,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                        <FreightTerminalIcon size={14} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 800, fontSize: 10.5, color: ft.level >= 1 ? '#b45309' : 'var(--ink)' }}>
                            Terminal Barang {ft.level >= 1 ? `Lv ${ft.level}` : '(Belum Ada)'}
                          </div>
                          <div className="mono" style={{ fontSize: 8.8, color: 'var(--muted)' }}>
                            {ft.level >= 1
                              ? `${ftCfg.shortLabel} · ${ftCfg.slots} slot · ${ftCfg.sidingLengthM}m`
                              : `${profile.roleLabel} · butuh Lv 1 untuk KA Barang`}
                          </div>
                        </div>
                      </div>
                      {!freightUnlocked ? (
                        <button
                          type="button"
                          className="game-btn"
                          style={{ padding: '3px 7px', fontSize: 9, flexShrink: 0 }}
                          onClick={() => {
                            sfx.click();
                            setActivePanel('research');
                          }}
                        >
                          <Lock size={9} /> Riset R&D
                        </button>
                      ) : nextLevel ? (
                        blockedByLv3Rd ? (
                          <button
                            type="button"
                            className="game-btn"
                            style={{ padding: '3px 7px', fontSize: 9, flexShrink: 0 }}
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
                            style={{ padding: '3px 7px', fontSize: 9, flexShrink: 0 }}
                            disabled={game.cash < upgradeCost}
                            onClick={() => {
                              sfx.click();
                              buildOrUpgradeFreightTerminal(station.id);
                            }}
                          >
                            {ft.level === 0 ? `Bangun Lv 1` : `Upgrade Lv ${nextLevel}`} ({formatRupiahCompact(upgradeCost)})
                          </button>
                        )
                      ) : (
                        <span className="mono" style={{ fontSize: 9, fontWeight: 800, color: '#047857' }}>
                          MAKS LV 3
                        </span>
                      )}
                    </div>

                    {(topSupply.length > 0 || topDemand.length > 0) && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, fontSize: 8.8 }}>
                        {topSupply.map(([cid, tons]) => {
                          const cId = cid;
                          const cSpec = FREIGHT_COMMODITY_CATALOG[cId];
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
                                padding: '1px 5px',
                                borderRadius: 4,
                                background: 'var(--surface)',
                                border: '1px solid var(--rule-soft)',
                              }}
                            >
                              <FreightCommodityIcon commodityId={cId} size={11} />
                              <span>↑{cSpec.shortName} {tons}t</span>
                            </span>
                          );
                        })}
                        {topDemand.map(([cid, tons]) => {
                          const cId = cid;
                          const cSpec = FREIGHT_COMMODITY_CATALOG[cId];
                          if (!cSpec) return null;
                          return (
                            <span
                              key={`dem_${cid}`}
                              className="mono"
                              title={`Kebutuhan harian: ${tons} ton/hr`}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                                padding: '1px 5px',
                                borderRadius: 4,
                                background: 'var(--surface)',
                                border: '1px solid var(--rule-soft)',
                                color: 'var(--cobalt)',
                              }}
                            >
                              <FreightCommodityIcon commodityId={cId} size={11} />
                              <span>↓{cSpec.shortName} {tons}t</span>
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
