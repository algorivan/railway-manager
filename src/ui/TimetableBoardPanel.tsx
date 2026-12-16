import { useEffect, useMemo, useState, useTransition } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Filter,
  Gauge,
  LineChart,
  Loader2,
  RefreshCw,
  Repeat,
  Search,
  TrainFront,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  computeNetworkTimetableBoard,
  evaluateRouteGapeka,
  formatSimClock,
  formatTrainCodeLabel,
  formatTrainServiceLabel,
  getTrainAssignedRouteIds,
} from '../sim/engine';
import type { TrainStatus } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { GapekaChart } from './GapekaChart';
import { InfoGuideButton } from './GuidebookPanel';
import { IdleDutyPicker } from './IdleDutyPicker';
import { SearchableSelect } from './SearchableSelect';

const STATUS_BADGE: Record<TrainStatus, { label: string; bg: string; color: string }> = {
  running: { label: 'MELAJU', bg: 'var(--emerald)', color: '#ffffff' },
  boarding: { label: 'BOARDING', bg: 'var(--cobalt)', color: '#ffffff' },
  turnaround: { label: 'LANGSIR', bg: 'var(--amber)', color: '#ffffff' },
  waiting_schedule: { label: 'SLOT GAPEKA', bg: 'var(--cobalt)', color: '#ffffff' },
  waiting_signal: { label: 'SILANG / SUSUL', bg: 'var(--amber)', color: '#ffffff' },
  waiting_fuel: { label: 'BBM HABIS', bg: 'var(--vermilion)', color: '#ffffff' },
  breakdown: { label: 'MOGOK', bg: 'var(--vermilion)', color: '#ffffff' },
  maintenance: { label: 'SERVIS', bg: 'var(--muted)', color: '#ffffff' },
  parked: { label: 'DEPO', bg: 'var(--ink)', color: '#ffffff' },
};

const CLASS_BADGE_STYLE: Record<string, { bg: string; color: string }> = {
  LUX: { bg: '#fef3c7', color: '#92400e' },
  EKS: { bg: '#dbeafe', color: '#1e40af' },
  EKO: { bg: '#ffedd5', color: '#9a3412' },
  M1: { bg: '#fee2e2', color: '#991b1b' },
};

function fmtDur(min: number): string {
  if (min <= 0) return '<1m';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}j ${m}m` : `${m}m`;
}

/**
 * Standard Railway Operations Timetable Board (Papan Informasi Perjalanan KA / FIDS & Buku GAPEKA):
 * - Tab 1: Perjalanan Aktif (Live FIDS) — real-time trains with service classes, direction, corridor & VIA landmarks
 * - Tab 2: Buku Jadwal GAPEKA — official train number (Ganjil/Genap), route direction, corridor & VIA stations, WIB (+1)
 * - Tab 3: Grafik GAPEKA — visual 24h Time-Distance chart with live train markers
 */
const TABLE_PAGE_SIZE = 20;
const CHART_PAGE_SIZE = 3;

function buildPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: Array<number | 'ellipsis'> = [1];
  if (current > 3) pages.push('ellipsis');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let p = start; p <= end; p++) pages.push(p);
  if (current < total - 2) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export function TimetableBoardPanel() {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const resyncFleetToGapekaSchedule = useGameStore((s) => s.resyncFleetToGapekaSchedule);

  const [tab, setTab] = useState<'live' | 'daily' | 'chart'>('daily');
  const [isPendingTab, startTabTransition] = useTransition();
  const [statusFilter, setStatusFilter] = useState<'all' | 'running' | 'station'>('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | '1' | '-1'>('all');
  const [routeFilter, setRouteFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [idlePickerTrainId, setIdlePickerTrainId] = useState<string | null>(null);

  // Throttle heavy timetable board computation to 30-second sim buckets (or route/fleet structure changes)
  const simBucket = game ? Math.floor(game.simTimeSec / 30) : 0;
  const routesRef = game?.routes;
  const trainsetsRef = game?.trainsets;
  const routeCountKey = routesRef ? Object.keys(routesRef).length : 0;
  const trainCountKey = trainsetsRef ? Object.keys(trainsetsRef).length : 0;

  const boardData = useMemo(() => {
    if (!game) return { liveRows: [], dailyScheduleRows: [] };
    return computeNetworkTimetableBoard(game);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routesRef, routeCountKey, trainCountKey, simBucket]);

  const { liveRows, dailyScheduleRows } = boardData;
  const routes = useMemo(() => (routesRef ? Object.values(routesRef) : []), [routesRef]);

  const q = searchQuery.trim().toLowerCase();

  // Full-dataset search across 100% of live rows (pagination applied AFTER filtering!)
  const filteredLive = useMemo(
    () =>
      liveRows.filter((row) => {
        if (routeFilter !== 'all' && row.routeId !== routeFilter) return false;
        if (directionFilter !== 'all' && String(row.direction) !== directionFilter) return false;
        if (statusFilter === 'running' && row.status !== 'running') return false;
        if (statusFilter === 'station') {
          const atSt =
            row.status === 'boarding' ||
            row.status === 'turnaround' ||
            row.status === 'waiting_schedule' ||
            row.status === 'waiting_signal';
          if (!atSt) return false;
        }
        if (q) {
          const hay = `${row.name} ${row.code} ${row.routeName} ${row.originCode} ${row.originName} ${row.destCode} ${row.destName} ${row.corridorLabel} ${row.viaSummary} ${row.nextStopName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      }),
    [liveRows, routeFilter, directionFilter, statusFilter, q]
  );

  // Full-dataset search across 100% of daily schedule rows (pagination applied AFTER filtering!)
  const filteredDaily = useMemo(
    () =>
      dailyScheduleRows.filter((row) => {
        if (routeFilter !== 'all' && row.routeId !== routeFilter) return false;
        if (directionFilter !== 'all' && String(row.direction) !== directionFilter) return false;
        if (q) {
          const hay = `${row.trainNumberLabel} ${row.routeName} ${row.originCode} ${row.originName} ${row.destCode} ${row.destName} ${row.corridorLabel} ${row.viaSummary} ${row.directionLabel}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      }),
    [dailyScheduleRows, routeFilter, directionFilter, q]
  );

  const filteredChartRoutes = useMemo(
    () => routes.filter((r) => routeFilter === 'all' || r.id === routeFilter),
    [routes, routeFilter]
  );

  // Reset to page 1 whenever tab or any search/filter query changes
  useEffect(() => {
    setPage(1);
  }, [tab, searchQuery, routeFilter, directionFilter, statusFilter]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (idlePickerTrainId) setIdlePickerTrainId(null);
        else setActivePanel(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [idlePickerTrainId, setActivePanel]);

  if (!game) return null;

  const clock = formatSimClock(game.simTimeSec);

  const activeTotalCount =
    tab === 'daily'
      ? filteredDaily.length
      : tab === 'live'
        ? filteredLive.length
        : filteredChartRoutes.length;
  const activePageSize = tab === 'chart' ? CHART_PAGE_SIZE : TABLE_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(activeTotalCount / activePageSize));
  const safePage = Math.min(page, totalPages);
  const pageStartIdx = (safePage - 1) * activePageSize;
  const pageEndIdx = Math.min(activeTotalCount, pageStartIdx + activePageSize);

  const pagedDaily = filteredDaily.slice(pageStartIdx, pageEndIdx);
  const pagedLive = filteredLive.slice(pageStartIdx, pageEndIdx);
  const pagedChartRoutes = filteredChartRoutes.slice(pageStartIdx, pageEndIdx);

  const runningCount = liveRows.filter((r) => r.status === 'running').length;
  const stationCount = liveRows.filter(
    (r) =>
      r.status === 'boarding' ||
      r.status === 'turnaround' ||
      r.status === 'waiting_schedule' ||
      r.status === 'waiting_signal'
  ).length;
  const alertCount = liveRows.filter(
    (r) => r.status === 'waiting_fuel' || r.status === 'breakdown'
  ).length;

  return (
    <div className="fullpage-workspace" role="region" aria-label="Halaman Jadwal Perjalanan KA">
      <div className="fullpage-panel">
        <div className="panel-header">
          <div className="panel-title">
            <button
              type="button"
              className="fullpage-back-btn"
              onClick={() => {
                sfx.click();
                setActivePanel(null);
              }}
            >
              <ArrowLeft size={13} /> Peta
            </button>
            <CalendarClock size={16} />
            <span>Papan Jadwal Perjalanan KA</span>
            <InfoGuideButton topic="ops" />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="game-btn"
              style={{ padding: '4px 8px', fontSize: 10.5 }}
              title="Sebar posisi armada berjauhan & selaraskan GAPEKA"
              onClick={() => resyncFleetToGapekaSchedule(routeFilter !== 'all' ? routeFilter : undefined)}
            >
              <RefreshCw size={11} /> {routeFilter !== 'all' ? 'Sebar Relasi' : 'Sebar & Sinkron'}
            </button>
            <span className="mono" style={{ fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.92)' }}>
              H{clock.day} · {clock.hhmm}
            </span>
            <button type="button" className="panel-close" onClick={() => setActivePanel(null)}>
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="panel-tabs">
          <button type="button" className="tab-btn" onClick={() => setActivePanel('commuter')}>KRL</button>
          <button
            type="button"
            className={`tab-btn ${tab === 'daily' ? 'active' : ''}`}
            onClick={() => {
              sfx.click();
              startTabTransition(() => setTab('daily'));
            }}
          >
            Buku Jadwal KA ({dailyScheduleRows.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'live' ? 'active' : ''}`}
            onClick={() => {
              sfx.click();
              startTabTransition(() => setTab('live'));
            }}
          >
            Operasi Live ({liveRows.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'chart' ? 'active' : ''}`}
            onClick={() => {
              sfx.click();
              startTabTransition(() => setTab('chart'));
            }}
          >
            <LineChart size={11} style={{ verticalAlign: 'middle', marginRight: 3 }} />
            Grafik ({routes.length})
          </button>
          {isPendingTab && (
            <span
              style={{
                marginLeft: 'auto',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 10.5,
                fontWeight: 700,
                color: 'var(--cobalt)',
              }}
            >
              <Loader2 size={12} className="spin-icon" /> Memuat...
            </span>
          )}
        </div>

        <div
          className="panel-body"
          style={{
            padding: '10px 14px 12px',
            gap: 8,
            overflowY: 'hidden',
            overflowX: 'hidden',
          }}
        >
          {/* Compact 2-Column Top Bar: Left = Search & Filter | Right = Compact Live Status Summary */}
          <div className="tt-top-grid">
            <div className="tt-filter-col">
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {tab !== 'chart' && (
                  <div
                    style={{
                      flex: '1 1 170px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 10px',
                      borderRadius: 10,
                      background: 'var(--surface-alt)',
                      border: '1.5px solid #d4dfeb',
                    }}
                  >
                    <Search size={12} color="var(--cobalt)" style={{ flexShrink: 0 }} />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari No. KA, relasi, koridor, atau stasiun via..."
                      style={{
                        border: 'none',
                        outline: 'none',
                        background: 'transparent',
                        fontSize: 11,
                        fontWeight: 600,
                        width: '100%',
                        color: 'var(--ink)',
                      }}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 2, color: 'var(--muted)' }}
                      >
                        <X size={11} />
                      </button>
                    )}
                  </div>
                )}

                {routes.length > 0 && (
                  <SearchableSelect
                    style={{ flex: '1 1 150px', minWidth: 150 }}
                    value={routeFilter}
                    searchPlaceholder="Cari relasi atau kode stasiun..."
                    options={[
                      { value: 'all', label: `Semua Relasi (${routes.length})` },
                      ...routes.map((r) => ({
                        value: r.id,
                        label: r.name,
                        sublabel: `${r.stationIds[0]}–${r.stationIds[r.stationIds.length - 1]}`,
                      })),
                    ]}
                    onChange={(val) => setRouteFilter(val)}
                  />
                )}
              </div>

              {tab !== 'chart' && (
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Filter size={11} color="var(--muted)" />
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {(
                      [
                        ['all', 'Semua Arah'],
                        ['1', '▲ Ganjil'],
                        ['-1', '▼ Genap'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className={`game-btn ${directionFilter === id ? 'primary' : ''}`}
                        style={{ padding: '2px 7px', fontSize: 9.5 }}
                        onClick={() => {
                          sfx.click();
                          setDirectionFilter(id);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {tab === 'live' && (
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginLeft: 'auto' }}>
                      {(
                        [
                          ['all', 'Semua'],
                          ['running', 'Melaju'],
                          ['station', 'Di Stasiun'],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={`game-btn ${statusFilter === id ? 'primary' : ''}`}
                          style={{ padding: '2px 7px', fontSize: 9.5 }}
                          onClick={() => {
                            sfx.click();
                            setStatusFilter(id);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Column: Compact Live Operations Status Placeholder */}
            <div className="tt-status-col" aria-label="Status Operasi Saat Ini">
              <div className="tt-status-pill">
                <span className="tt-status-lbl">MELAJU</span>
                <strong className="mono" style={{ fontSize: 12, color: 'var(--emerald)' }}>
                  {runningCount} KA
                </strong>
              </div>
              <div className="tt-status-pill">
                <span className="tt-status-lbl">DI STASIUN</span>
                <strong className="mono" style={{ fontSize: 12, color: 'var(--cobalt)' }}>
                  {stationCount} KA
                </strong>
              </div>
              <div className="tt-status-pill">
                <span className="tt-status-lbl">JADWAL/HR</span>
                <strong className="mono" style={{ fontSize: 12 }}>
                  {dailyScheduleRows.length}
                </strong>
              </div>
              <div className="tt-status-pill">
                <span className="tt-status-lbl">GANGGUAN</span>
                <strong
                  className="mono"
                  style={{ fontSize: 12, color: alertCount > 0 ? 'var(--vermilion)' : 'var(--muted)' }}
                >
                  {alertCount}
                </strong>
              </div>
            </div>
          </div>

          {tab === 'live' ? (
            filteredLive.length === 0 ? (
              <div className="game-card">
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                  Belum ada perjalanan aktif
                </div>
              </div>
            ) : (
              <div className="tt-scroll-container">
                <table className="tt-table" style={{ textAlign: 'left', fontSize: 10.5 }}>
                  <thead>
                    <tr>
                      <th className="tt-sticky-col" style={{ textAlign: 'left', width: '20%' }}>KA / Layanan & Kelas</th>
                      <th style={{ textAlign: 'left', width: '31%' }}>Relasi, Arah & Lintasan (Via)</th>
                      <th style={{ textAlign: 'left', width: '14%' }}>Stop Berikut</th>
                      <th style={{ width: '10%' }}>Est. Tiba</th>
                      <th style={{ width: '11%' }}>Laju / Pax</th>
                      <th style={{ width: '9%' }}>Status</th>
                      <th style={{ width: '5%' }}>Atur</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedLive.map((row) => {
                      const badge = STATUS_BADGE[row.status] ?? STATUS_BADGE.parked;
                      const liveTrain = game.trainsets[row.trainsetId];
                      const seqCode = liveTrain ? formatTrainCodeLabel(game, liveTrain) : row.code;
                      const openTrainDetail = () => {
                        sfx.horn();
                        setSelectedTrainId(row.trainsetId);
                        setFollowTrainId(row.trainsetId);
                        setActivePanel(null);
                      };
                      return (
                        <tr
                          key={row.trainsetId}
                          className="clickable-row"
                          title="Klik untuk membuka Detail KA & jadwalkan pindah slot atau servis"
                          onClick={openTrainDetail}
                        >
                          <td className="tt-sticky-col" style={{ textAlign: 'left' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <span
                                style={{
                                  width: 4,
                                  height: 22,
                                  background: row.routeColor,
                                  display: 'inline-block',
                                  flexShrink: 0,
                                }}
                              />
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 800, color: 'var(--ink)' }}>{row.name}</div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 3, marginTop: 1, flexWrap: 'wrap' }}>
                                  <span className="mono" style={{ fontSize: 8.5, fontWeight: 800, color: 'var(--cobalt)' }}>
                                    {seqCode}
                                  </span>
                                  <span className="mono" style={{ fontSize: 8.5, color: 'var(--muted)' }}>
                                    {row.locoSpecId}
                                  </span>
                                  {row.serviceClasses.map((cls) => {
                                    const st = CLASS_BADGE_STYLE[cls] ?? { bg: 'var(--paper)', color: 'var(--ink)' };
                                    return (
                                      <span
                                        key={cls}
                                        className="mono"
                                        style={{
                                          fontSize: 7.5,
                                          fontWeight: 800,
                                          padding: '0 3px',
                                          background: st.bg,
                                          color: st.color,
                                        }}
                                      >
                                        {cls}
                                      </span>
                                    );
                                  })}
                                  {row.isIdleRotation && (
                                    <span
                                      className="mono"
                                      style={{
                                        fontSize: 7.5,
                                        fontWeight: 800,
                                        padding: '0 3px',
                                        background: 'rgba(15,118,110,0.14)',
                                        color: '#0f766e',
                                      }}
                                    >
                                      IDLE
                                    </span>
                                  )}
                                  {liveTrain?.pendingTransition && (
                                    <span
                                      className="mono"
                                      style={{
                                        fontSize: 7.5,
                                        fontWeight: 800,
                                        padding: '0 3px',
                                        background: 'var(--amber-soft)',
                                        color: '#9a5b00',
                                      }}
                                    >
                                      ⏳ TERJADWAL
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td style={{ textAlign: 'left' }}>
                            <div style={{ fontWeight: 800, color: 'var(--ink)', fontSize: 10.5 }}>
                              {row.originName} <span className="mono" style={{ color: 'var(--cobalt)' }}>({row.originCode})</span>
                              {' → '}
                              {row.destName} <span className="mono" style={{ color: 'var(--cobalt)' }}>({row.destCode})</span>
                            </div>
                            <div style={{ fontSize: 9.5, color: '#0f766e', fontWeight: 700, marginTop: 1 }}>
                              {row.viaSummary}
                            </div>
                            <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginTop: 2, flexWrap: 'wrap' }}>
                              <span
                                className="badge-tag"
                                style={{
                                  background: 'var(--cobalt-soft)',
                                  color: 'var(--cobalt)',
                                  fontSize: 7.5,
                                  padding: '0 4px',
                                }}
                              >
                                {row.corridorLabel}
                              </span>
                              <span className="mono" style={{ fontSize: 8.5, color: 'var(--muted)' }}>
                                {row.direction === 1 ? '▲ Ganjil' : '▼ Genap'} • {row.stopPatternLabel} ({row.overallProgressPct}%)
                              </span>
                            </div>
                          </td>
                          <td style={{ textAlign: 'left' }}>
                            {row.routeId ? (
                              <>
                                <div style={{ fontWeight: 800 }}>
                                  <span className="mono">{row.nextStopCode}</span> {row.nextStopName}
                                </div>
                                <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                                  ~{fmtDur(row.etaNextStopMin)} lagi
                                </div>
                              </>
                            ) : (
                              <span style={{ color: 'var(--muted)' }}>Depo {row.currentStationCode}</span>
                            )}
                          </td>
                          <td className="mono">
                            {row.routeId ? (
                              <>
                                <div style={{ fontWeight: 800 }}>{row.etaTerminusHHMM}</div>
                                <div style={{ fontSize: 9, color: 'var(--muted)' }}>
                                  {row.destCode} ({fmtDur(row.etaTerminusMin)})
                                </div>
                              </>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="mono">
                            <div style={{ fontWeight: 800, color: row.effectiveSpeedKmh > 0 ? 'var(--cobalt)' : 'var(--muted)' }}>
                              <Gauge size={10} style={{ verticalAlign: 'middle', marginRight: 2 }} />
                              {row.effectiveSpeedKmh} km/j
                            </div>
                            <div style={{ fontSize: 9, color: 'var(--muted)' }}>
                              {row.paxOnboard}/{row.totalSeats} ({row.loadFactorPct}%)
                            </div>
                          </td>
                          <td>
                            <div>
                              <span
                                className="badge-tag"
                                style={{
                                  background: badge.bg,
                                  color: badge.color,
                                  fontSize: 8,
                                  padding: '2px 5px',
                                }}
                              >
                                {badge.label}
                              </span>
                            </div>
                            {row.routeId && (
                              <div
                                className="mono"
                                style={{
                                  fontSize: 8,
                                  fontWeight: 800,
                                  marginTop: 2,
                                  color: row.delayMin >= 5 ? 'var(--vermilion)' : 'var(--emerald)',
                                }}
                              >
                                {row.delayMin >= 2 ? `+${row.delayMin}m` : 'Tepat'}
                              </div>
                            )}
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <div style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
                              {row.routeId && (
                                <button
                                  type="button"
                                  className={`game-btn ${
                                    row.status === 'waiting_schedule' || row.status === 'turnaround' ? 'success' : ''
                                  }`}
                                  style={{ padding: '4px 6px', fontSize: 9 }}
                                  title="Atur Dinas Idle"
                                  onClick={() => {
                                    sfx.click();
                                    setIdlePickerTrainId(row.trainsetId);
                                  }}
                                >
                                  <Repeat size={11} />
                                </button>
                              )}
                              <button
                                type="button"
                                className="game-btn primary"
                                style={{ padding: '4px 6px', fontSize: 9 }}
                                title="Buka Detail KA"
                                onClick={openTrainDetail}
                              >
                                <Eye size={11} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : tab === 'chart' ? (
            (() => {
              if (filteredChartRoutes.length === 0) {
                return (
                  <div className="game-card">
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      Belum ada relasi
                    </div>
                  </div>
                );
              }
              return (
                <div className="tt-scroll-container" style={{ background: 'transparent', border: 'none', boxShadow: 'none', paddingRight: 2 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {pagedChartRoutes.map((route) => {
                    const analysis = evaluateRouteGapeka(game, route);
                    const assigned = Object.values(game.trainsets).filter((t) =>
                      getTrainAssignedRouteIds(t).includes(route.id)
                    );
                    const orig = route.stationIds[0];
                    const dest = route.stationIds[route.stationIds.length - 1];
                    return (
                      <div key={route.id} className="game-card" style={{ gap: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span
                              style={{
                                width: 9,
                                height: 9,
                                background: route.color,
                                border: '1px solid var(--ink)',
                                display: 'inline-block',
                              }}
                            />
                            <strong style={{ fontSize: 12.5 }}>{route.name}</strong>
                            <span className="mono" style={{ fontSize: 10, color: 'var(--cobalt)', fontWeight: 700 }}>
                              {orig} ↔ {dest} ({route.totalDistanceKm} km)
                            </span>
                          </div>
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                            <span className="badge-tag mono" style={{ background: 'var(--paper)', border: '1px solid var(--rule-soft)', fontSize: 9 }}>
                              {analysis.blocks.length}× PP • {assigned.length} Armada
                            </span>
                            {analysis.singleTrackCrossings > 0 && (
                              <span className="badge-tag mono" style={{ background: 'var(--vermilion-soft)', color: 'var(--vermilion)', border: '1px solid var(--vermilion)', fontSize: 9 }}>
                                ⊗ {analysis.singleTrackCrossings} Silang
                              </span>
                            )}
                            {analysis.overtakes.length > 0 && (
                              <span className="badge-tag mono" style={{ background: 'rgba(15,118,110,0.1)', color: '#0f766e', border: '1px solid #0f766e', fontSize: 9 }}>
                                » {analysis.overtakes.length} Susul
                              </span>
                            )}
                          </div>
                        </div>

                        <GapekaChart game={game} route={route} analysis={analysis} />
                      </div>
                    );
                  })}
                  </div>
                </div>
              );
            })()
          ) : filteredDaily.length === 0 ? (
            <div className="game-card">
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                Belum ada jadwal
              </div>
            </div>
          ) : (
            /* Standard Railway Timetable Board (Buku Perjalanan KA) — Vertical-only scroll, zero horizontal scroll + clickable trainsets! */
            <div className="tt-scroll-container">
              <table className="tt-table" style={{ textAlign: 'left', fontSize: 10.5 }}>
                <thead>
                  <tr>
                    <th className="tt-sticky-col" style={{ textAlign: 'left', width: '18%' }}>Nama Layanan & Kelas</th>
                    <th style={{ width: '10%' }}>No. KA</th>
                    <th style={{ textAlign: 'left', width: '32%' }}>Relasi Tujuan & Lintasan (Via)</th>
                    <th style={{ width: '9%' }}>Berangkat</th>
                    <th style={{ width: '9%' }}>Tiba</th>
                    <th style={{ width: '10%' }}>Tempuh / Pola</th>
                    <th style={{ width: '12%' }}>Armada</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedDaily.map((row) => (
                    <tr
                      key={row.id}
                      className={row.assignedTrainsets.length > 0 ? 'clickable-row' : undefined}
                      onClick={() => {
                        const firstTs = row.assignedTrainsets[0];
                        if (!firstTs) return;
                        sfx.horn();
                        setSelectedTrainId(firstTs.id);
                        setFollowTrainId(firstTs.id);
                        setActivePanel(null);
                      }}
                    >
                      <td className="tt-sticky-col" style={{ textAlign: 'left' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <span
                            style={{
                              width: 4,
                              height: 22,
                              background: row.routeColor,
                              display: 'inline-block',
                              flexShrink: 0,
                            }}
                          />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 800, color: 'var(--ink)' }}>{row.routeName}</div>
                            <div style={{ display: 'flex', gap: 3, marginTop: 1, flexWrap: 'wrap' }}>
                              {row.serviceClasses.map((cls) => {
                                const st = CLASS_BADGE_STYLE[cls] ?? { bg: 'var(--paper)', color: 'var(--ink)' };
                                return (
                                  <span
                                    key={cls}
                                    className="mono"
                                    style={{
                                      fontSize: 7.5,
                                      fontWeight: 800,
                                      padding: '0 3px',
                                      background: st.bg,
                                      color: st.color,
                                    }}
                                  >
                                    {cls}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="mono">
                        <div style={{ fontWeight: 800, color: 'var(--ink)' }}>
                          {row.trainNumberLabel}
                        </div>
                        <div
                          style={{
                            fontSize: 8.5,
                            fontWeight: 700,
                            color: row.direction === 1 ? 'var(--cobalt)' : 'var(--vermilion)',
                          }}
                        >
                          {row.direction === 1 ? '▲ Ganjil' : '▼ Genap'}
                        </div>
                        {row.isExtraIdleFreq && (
                          <span
                            className="badge-tag"
                            style={{
                              marginTop: 2,
                              background: 'rgba(15,118,110,0.12)',
                              color: '#0f766e',
                              border: '1px solid #0f766e',
                              fontSize: 7,
                              padding: '0 3px',
                            }}
                          >
                            +FREK IDLE
                          </span>
                        )}
                      </td>
                      <td style={{ textAlign: 'left' }}>
                        <div style={{ fontWeight: 800, color: 'var(--ink)', fontSize: 10.5 }}>
                          {row.originName}{' '}
                          <span className="mono" style={{ color: 'var(--cobalt)' }}>({row.originCode})</span>
                          {' → '}
                          {row.destName}{' '}
                          <span className="mono" style={{ color: 'var(--cobalt)' }}>({row.destCode})</span>
                        </div>
                        <div style={{ fontSize: 9.5, fontWeight: 700, color: '#0f766e', marginTop: 1 }}>
                          {row.viaSummary}
                        </div>
                        <div style={{ marginTop: 2 }}>
                          <span
                            className="badge-tag"
                            style={{
                              background: 'var(--cobalt-soft)',
                              color: 'var(--cobalt)',
                              fontSize: 7.5,
                              padding: '0 4px',
                            }}
                          >
                            {row.corridorLabel}
                          </span>
                        </div>
                      </td>
                      <td className="mono">
                        <strong style={{ color: 'var(--cobalt)', fontSize: 11 }}>{row.departureHHMM}</strong>
                        <div style={{ fontSize: 8.5, color: 'var(--muted)' }}>
                          {row.originCode} • WIB
                        </div>
                      </td>
                      <td className="mono">
                        <strong style={{ color: row.isOvernight ? 'var(--cobalt)' : 'var(--ink)', fontSize: 11 }}>
                          {row.arrivalHHMM}
                        </strong>
                        <div style={{ fontSize: 8.5, color: 'var(--muted)' }}>
                          {row.destCode} {row.isOvernight ? '• H+1' : '• WIB'}
                        </div>
                      </td>
                      <td className="mono">
                        <div style={{ fontWeight: 800 }}>
                          <Clock size={9.5} style={{ verticalAlign: 'middle', marginRight: 2 }} />
                          {fmtDur(row.oneWayMin)}
                        </div>
                        <div style={{ fontSize: 8.5, color: 'var(--muted)' }}>
                          {row.stopPatternLabel} • {row.stopCount}/{row.totalStationCount}
                        </div>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        {row.assignedTrainsets.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'center' }}>
                            {row.assignedTrainsets.slice(0, 2).map((tsRef) => (
                              <div key={tsRef.id} style={{ display: 'flex', gap: 3, width: '100%' }}>
                                <button
                                  type="button"
                                  className="game-btn"
                                  style={{
                                    padding: '2px 5px',
                                    fontSize: 8.5,
                                    flex: 1,
                                    minWidth: 0,
                                    justifyContent: 'center',
                                    borderColor: tsRef.hasPendingTransition ? 'var(--amber)' : 'var(--cobalt)',
                                    color: tsRef.hasPendingTransition ? '#9a5b00' : 'var(--cobalt)',
                                  }}
                                  title="Detail KA"
                                  onClick={() => {
                                    sfx.horn();
                                    setSelectedTrainId(tsRef.id);
                                    setFollowTrainId(tsRef.id);
                                    setActivePanel(null);
                                  }}
                                >
                                  <TrainFront size={9} />
                                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 82 }}>
                                    {tsRef.hasPendingTransition ? '⏳ ' : ''}
                                    {tsRef.label}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="game-btn"
                                  style={{ padding: '2px 5px', fontSize: 8.5, color: '#0f766e', borderColor: '#0f766e', flexShrink: 0 }}
                                  title="Dinas Idle"
                                  aria-label={`Dinas Idle ${tsRef.label}`}
                                  onClick={() => {
                                    sfx.click();
                                    setIdlePickerTrainId(tsRef.id);
                                  }}
                                >
                                  <Repeat size={9} />
                                </button>
                              </div>
                            ))}
                            {row.assignedTrainsets.length > 2 && (
                              <span className="mono" style={{ fontSize: 8, color: 'var(--muted)' }}>
                                +{row.assignedTrainsets.length - 2} KA lain
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="mono" style={{ color: 'var(--amber)', fontWeight: 800, fontSize: 9.5 }}>
                            Kosong
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTotalCount > 0 && (
            <div className="tt-pagination-bar">
              <span className="mono" style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)' }}>
                Menampilkan <strong style={{ color: 'var(--ink)' }}>{pageStartIdx + 1}–{pageEndIdx}</strong> dari{' '}
                <strong style={{ color: 'var(--cobalt)' }}>{activeTotalCount}</strong>{' '}
                {tab === 'chart' ? 'relasi' : 'jadwal'}
                {q ? ` (pencarian "${searchQuery.trim()}")` : ''}
              </span>

              {totalPages > 1 && (
                <div className="tt-pagination-controls" role="navigation" aria-label="Navigasi Halaman Jadwal">
                  <button
                    type="button"
                    className="tt-page-btn"
                    disabled={safePage <= 1}
                    aria-label="Halaman sebelumnya"
                    onClick={() => {
                      sfx.click();
                      setPage((p) => Math.max(1, p - 1));
                    }}
                  >
                    <ChevronLeft size={13} />
                  </button>
                  {buildPageNumbers(safePage, totalPages).map((item, idx) =>
                    item === 'ellipsis' ? (
                      <span
                        key={`el-${idx}`}
                        className="mono"
                        style={{ padding: '0 4px', fontSize: 11, color: 'var(--muted)' }}
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        className={`tt-page-btn mono ${safePage === item ? 'active' : ''}`}
                        onClick={() => {
                          sfx.click();
                          setPage(item);
                        }}
                      >
                        {item}
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    className="tt-page-btn"
                    disabled={safePage >= totalPages}
                    aria-label="Halaman berikutnya"
                    onClick={() => {
                      sfx.click();
                      setPage((p) => Math.min(totalPages, p + 1));
                    }}
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {idlePickerTrainId && game.trainsets[idlePickerTrainId] && (
        <div
          className="game-panel-backdrop"
          style={{ zIndex: 40 }}
          onClick={() => setIdlePickerTrainId(null)}
        >
          <div
            className="game-panel"
            style={{ maxWidth: 440 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="panel-header">
              <div className="panel-title">
                <Repeat size={15} />
                <span>Dinas Idle · {formatTrainServiceLabel(game, game.trainsets[idlePickerTrainId])}</span>
              </div>
              <button
                type="button"
                className="panel-close"
                onClick={() => setIdlePickerTrainId(null)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="panel-body">
              <IdleDutyPicker
                game={game}
                train={game.trainsets[idlePickerTrainId]}
                onAfterCreateRoute={() => setIdlePickerTrainId(null)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
