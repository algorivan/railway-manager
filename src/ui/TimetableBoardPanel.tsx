import { useEffect, useMemo, useState, useTransition } from 'react';
import {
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
import { FullpageWorkspace } from './FullpageWorkspace';
import { GapekaChart } from './GapekaChart';
import { InfoGuideButton } from './GuidebookPanel';
import { IdleDutyPicker } from './IdleDutyPicker';
import { SearchableSelect } from './SearchableSelect';

const STATUS_BADGE: Record<TrainStatus, { label: string; bg: string; color: string }> = {
  running: { label: 'MELAJU', bg: 'var(--emerald)', color: '#ffffff' },
  boarding: { label: 'BOARDING', bg: 'var(--cobalt)', color: '#ffffff' },
  turnaround: { label: 'LANGSIR', bg: 'var(--amber)', color: '#ffffff' },
  waiting_schedule: { label: 'SLOT GAPEKA', bg: 'var(--cobalt)', color: '#ffffff' },
  waiting_signal: { label: 'SILANG ATAU SUSUL', bg: 'var(--amber)', color: '#ffffff' },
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
    <>
    <FullpageWorkspace
      label="Halaman Jadwal Perjalanan KA"
      icon={<CalendarClock size={16} />}
      title="Jadwal KA"
      info={<InfoGuideButton topic="ops" />}
      metrics={
        <>
          <button
            type="button"
            className="game-btn fullpage-header-action"
            title="Sebar posisi armada berjauhan & selaraskan GAPEKA"
            aria-label={routeFilter !== 'all' ? 'Sebar Relasi' : 'Sebar & Sinkron'}
            onClick={() => resyncFleetToGapekaSchedule(routeFilter !== 'all' ? routeFilter : undefined)}
          >
            <RefreshCw size={12} /> <span>{routeFilter !== 'all' ? 'Sebar Relasi' : 'Sebar & Sinkron'}</span>
          </button>
          <span className="mono fullpage-header-clock">
            H{clock.day} · {clock.hhmm}
          </span>
        </>
      }
      tabs={
        <>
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
              className="u-iflex u-items-center u-gap-5 u-fs-10-5 u-fw-700 u-c-cobalt"
              style={{ marginLeft: 'auto' }}
            >
              <Loader2 size={12} className="spin-icon" /> Memuat...
            </span>
          )}
        </>
      }
    >

        <div
          className="panel-body u-gap-8"
          style={{ padding: '10px 14px 12px', overflowY: 'hidden', overflowX: 'hidden' }}
        >
          {/* Compact 2-Column Top Bar: Left = Search & Filter | Right = Compact Live Status Summary */}
          <div className="tt-top-grid">
            <div className="tt-filter-col">
              <div className="u-row u-gap-6 u-wrap">
                {tab !== 'chart' && (
                  <div
                    className="u-row u-gap-6 u-p-7-12 u-r-full u-bg-surface-alt"
                    style={{ flex: '1 1 170px', border: '1px solid var(--rule-soft)' }}
                  >
                    <Search size={12} color="var(--cobalt)" style={{ flexShrink: 0 }} />
                    <input
                      className="u-border-none u-bg-none u-fs-11-5 u-fw-500 u-w-full u-c-ink"
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari KA atau stasiun..."
                      style={{ outline: 'none' }}
                    />
                    {searchQuery && (
                      <button
                        className="u-border-none u-bg-none u-pointer u-p-2 u-c-muted"
                        type="button"
                        onClick={() => setSearchQuery('')}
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
                <div className="u-row u-gap-5 u-wrap">
                  <Filter size={11} color="var(--muted)" />
                  <div className="u-flex u-gap-4 u-wrap">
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
                        className={`game-btn ${directionFilter === id ? 'primary' : ''} u-p-2-7 u-fs-9-5`}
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
                    <div className="u-flex u-gap-4 u-wrap" style={{ marginLeft: 'auto' }}>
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
                          className={`game-btn ${statusFilter === id ? 'primary' : ''} u-p-2-7 u-fs-9-5`}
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
                <strong className="mono u-fs-12 u-c-emerald">
                  {runningCount} KA
                </strong>
              </div>
              <div className="tt-status-pill">
                <span className="tt-status-lbl">DI STASIUN</span>
                <strong className="mono u-fs-12 u-c-cobalt">
                  {stationCount} KA
                </strong>
              </div>
              <div className="tt-status-pill">
                <span className="tt-status-lbl">JADWAL/HR</span>
                <strong className="mono u-fs-12">
                  {dailyScheduleRows.length}
                </strong>
              </div>
              <div className="tt-status-pill">
                <span className="tt-status-lbl">GANGGUAN</span>
                <strong
                  className="mono u-fs-12"
                  style={{ color: alertCount > 0 ? 'var(--vermilion)' : 'var(--muted)' }}
                >
                  {alertCount}
                </strong>
              </div>
            </div>
          </div>

          {tab === 'live' ? (
            filteredLive.length === 0 ? (
              <div className="game-card">
                <div className="u-fs-12 u-c-muted">
                  Belum ada perjalanan aktif
                </div>
              </div>
            ) : (
              <div className="tt-scroll-container">
                <table className="tt-table u-text-left u-fs-10-5">
                  <thead>
                    <tr>
                      <th className="tt-sticky-col u-text-left" style={{ width: '20%' }}>KA</th>
                      <th className="u-text-left" style={{ width: '31%' }}>Relasi</th>
                      <th className="u-text-left" style={{ width: '14%' }}>Berikut</th>
                      <th style={{ width: '10%' }}>Tiba</th>
                      <th style={{ width: '11%' }}>Laju dan pax</th>
                      <th style={{ width: '9%' }}>Status</th>
                      <th style={{ width: '5%' }}>Aksi</th>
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
                          <td className="tt-sticky-col u-text-left">
                            <div className="u-row u-gap-5">
                              <span
                                className="u-shrink-0"
                                style={{ width: 4, height: 22, background: row.routeColor, display: 'inline-block' }}
                              />
                              <div className="u-min-w-0">
                                <div className="u-fw-800 u-c-ink">{row.name}</div>
                                <div className="u-row u-gap-3 u-mt-1 u-wrap">
                                  <span className="mono u-fs-8-5 u-fw-700 u-c-cobalt">
                                    {seqCode}
                                  </span>
                                  {row.serviceClasses.map((cls) => {
                                    const st = CLASS_BADGE_STYLE[cls] ?? { bg: 'var(--paper)', color: 'var(--ink)' };
                                    return (
                                      <span
                                        key={cls}
                                        className="mono u-fs-7-5 u-fw-800"
                                        style={{ padding: '0 3px', background: st.bg, color: st.color }}
                                      >
                                        {cls}
                                      </span>
                                    );
                                  })}
                                  {row.isIdleRotation && (
                                    <span
                                      className="mono u-fs-7-5 u-fw-800 u-c-teal-ink"
                                      style={{ padding: '0 3px', background: 'rgba(15,118,110,0.14)' }}
                                    >
                                      IDLE
                                    </span>
                                  )}
                                  {liveTrain?.pendingTransition && (
                                    <span
                                      className="mono u-fs-7-5 u-fw-800 u-bg-amber-soft"
                                      style={{ padding: '0 3px', color: '#9a5b00' }}
                                    >
                                      TERJADWAL
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="u-text-left">
                            <div className="u-fw-800 u-c-ink u-fs-10-5">
                              {row.originName} <span className="mono u-c-cobalt">({row.originCode})</span>
                              {' → '}
                              {row.destName} <span className="mono u-c-cobalt">({row.destCode})</span>
                            </div>
                            <div className="u-fs-9-5 u-c-teal-ink u-fw-700 u-mt-1">
                              {row.viaSummary}
                            </div>
                            <div className="u-row u-gap-4 u-mt-2 u-wrap">
                              <span
                                className="badge-tag u-bg-cobalt-soft u-c-cobalt u-fs-7-5 u-p-0-4"
                              >
                                {row.corridorLabel}
                              </span>
                              <span className="mono u-fs-8-5 u-c-muted">
                                {row.direction === 1 ? '▲ Ganjil' : '▼ Genap'} • {row.stopPatternLabel} ({row.overallProgressPct}%)
                              </span>
                            </div>
                          </td>
                          <td className="u-text-left">
                            {row.routeId ? (
                              <>
                                <div className="u-fw-800">
                                  <span className="mono">{row.nextStopCode}</span> {row.nextStopName}
                                </div>
                                <div className="mono u-fs-9-5 u-c-muted">
                                  ~{fmtDur(row.etaNextStopMin)} lagi
                                </div>
                              </>
                            ) : (
                              <span className="u-c-muted">Depo {row.currentStationCode}</span>
                            )}
                          </td>
                          <td className="mono">
                            {row.routeId ? (
                              <>
                                <div className="u-fw-800">{row.etaTerminusHHMM}</div>
                                <div className="u-fs-9 u-c-muted">
                                  {row.destCode} ({fmtDur(row.etaTerminusMin)})
                                </div>
                              </>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="mono">
                            <div
                              className="u-fw-800"
                              style={{ color: row.effectiveSpeedKmh > 0 ? 'var(--cobalt)' : 'var(--muted)' }}
                            >
                              <Gauge size={10} style={{ verticalAlign: 'middle', marginRight: 2 }} />
                              {row.effectiveSpeedKmh} km/j
                            </div>
                            <div className="u-fs-9 u-c-muted">
                              {row.paxOnboard}/{row.totalSeats} ({row.loadFactorPct}%)
                            </div>
                          </td>
                          <td>
                            <div>
                              <span
                                className="badge-tag u-fs-8 u-p-2-5"
                                style={{ background: badge.bg, color: badge.color }}
                              >
                                {badge.label}
                              </span>
                            </div>
                            {row.routeId && (
                              <div
                                className="mono u-fs-8 u-fw-800 u-mt-2"
                                style={{ color: row.delayMin >= 5 ? 'var(--vermilion)' : 'var(--emerald)' }}
                              >
                                {row.delayMin >= 2 ? `+${row.delayMin}m` : 'Tepat'}
                              </div>
                            )}
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <div className="u-flex u-gap-4 u-justify-center">
                              {row.routeId && (
                                <button
                                  type="button"
                                  className={`game-btn ${
                                    row.status === 'waiting_schedule' || row.status === 'turnaround' ? 'success' : ''
                                  } u-p-4-6 u-fs-9`}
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
                                className="game-btn primary u-p-4-6 u-fs-9"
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
                    <div className="u-fs-12 u-c-muted">
                      Belum ada relasi
                    </div>
                  </div>
                );
              }
              return (
                <div className="tt-scroll-container u-bg-none u-border-none" style={{ boxShadow: 'none', paddingRight: 2 }}>
                  <div className="u-col u-gap-10">
                  {pagedChartRoutes.map((route) => {
                    const analysis = evaluateRouteGapeka(game, route);
                    const assigned = Object.values(game.trainsets).filter((t) =>
                      getTrainAssignedRouteIds(t).includes(route.id)
                    );
                    const orig = route.stationIds[0];
                    const dest = route.stationIds[route.stationIds.length - 1];
                    return (
                      <div key={route.id} className="game-card u-gap-8">
                        <div className="u-row u-between u-gap-6 u-wrap">
                          <div className="u-row u-gap-6">
                            <span
                              style={{
                                width: 9,
                                height: 9,
                                background: route.color,
                                border: '1px solid var(--ink)',
                                display: 'inline-block',
                              }}
                            />
                            <strong className="u-fs-12-5">{route.name}</strong>
                            <span className="mono u-fs-10 u-c-cobalt u-fw-700">
                              {orig} ↔ {dest} ({route.totalDistanceKm} km)
                            </span>
                          </div>
                          <div className="u-row u-gap-5 u-wrap">
                            <span className="badge-tag mono u-bg-paper u-fs-9" style={{ border: '1px solid var(--rule-soft)' }}>
                              {analysis.blocks.length}× PP • {assigned.length} Armada
                            </span>
                            {analysis.singleTrackCrossings > 0 && (
                              <span
                                className="badge-tag mono u-bg-vermilion-soft u-c-vermilion u-fs-9"
                                style={{ border: '1px solid var(--vermilion)' }}
                              >
                                ⊗ {analysis.singleTrackCrossings} Silang
                              </span>
                            )}
                            {analysis.overtakes.length > 0 && (
                              <span
                                className="badge-tag mono u-c-teal-ink u-fs-9"
                                style={{ background: 'rgba(15,118,110,0.1)', border: '1px solid #0f766e' }}
                              >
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
              <div className="u-fs-12 u-c-muted">
                Belum ada jadwal
              </div>
            </div>
          ) : (
            /* Standard Railway Timetable Board (Buku Perjalanan KA) — Vertical-only scroll, zero horizontal scroll + clickable trainsets! */
            <div className="tt-scroll-container">
              <table className="tt-table u-text-left u-fs-10-5">
                <thead>
                  <tr>
                    <th className="tt-sticky-col u-text-left" style={{ width: '18%' }}>Layanan</th>
                    <th style={{ width: '10%' }}>No. KA</th>
                    <th className="u-text-left" style={{ width: '32%' }}>Relasi</th>
                    <th style={{ width: '9%' }}>Berangkat</th>
                    <th style={{ width: '9%' }}>Tiba</th>
                    <th style={{ width: '10%' }}>Tempuh</th>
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
                      <td className="tt-sticky-col u-text-left">
                        <div className="u-row u-gap-5">
                          <span
                            className="u-shrink-0"
                            style={{ width: 4, height: 22, background: row.routeColor, display: 'inline-block' }}
                          />
                          <div className="u-min-w-0">
                            <div className="u-fw-800 u-c-ink">{row.routeName}</div>
                            <div className="u-flex u-gap-3 u-mt-1 u-wrap">
                              {row.serviceClasses.map((cls) => {
                                const st = CLASS_BADGE_STYLE[cls] ?? { bg: 'var(--paper)', color: 'var(--ink)' };
                                return (
                                  <span
                                    key={cls}
                                    className="mono u-fs-7-5 u-fw-800"
                                    style={{ padding: '0 3px', background: st.bg, color: st.color }}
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
                        <div className="u-fw-800 u-c-ink">
                          {row.trainNumberLabel}
                        </div>
                        <div
                          className="u-fs-8-5 u-fw-700"
                          style={{ color: row.direction === 1 ? 'var(--cobalt)' : 'var(--vermilion)' }}
                        >
                          {row.direction === 1 ? '▲ Ganjil' : '▼ Genap'}
                        </div>
                        {row.isExtraIdleFreq && (
                          <span
                            className="badge-tag u-mt-2 u-c-teal-ink"
                            style={{ background: 'rgba(15,118,110,0.12)', border: '1px solid #0f766e', fontSize: 7, padding: '0 3px' }}
                          >
                            +FREK IDLE
                          </span>
                        )}
                      </td>
                      <td className="u-text-left">
                        <div className="u-fw-800 u-c-ink u-fs-10-5">
                          {row.originName}{' '}
                          <span className="mono u-c-cobalt">({row.originCode})</span>
                          {' → '}
                          {row.destName}{' '}
                          <span className="mono u-c-cobalt">({row.destCode})</span>
                        </div>
                        <div className="u-fs-9-5 u-fw-700 u-c-teal-ink u-mt-1">
                          {row.viaSummary}
                        </div>
                        <div className="u-mt-2">
                          <span
                            className="badge-tag u-bg-cobalt-soft u-c-cobalt u-fs-7-5 u-p-0-4"
                          >
                            {row.corridorLabel}
                          </span>
                        </div>
                      </td>
                      <td className="mono">
                        <strong className="u-c-cobalt u-fs-11-5">{row.departureHHMM}</strong>
                        <div className="u-fs-9 u-c-muted">
                          {row.originCode}
                        </div>
                      </td>
                      <td className="mono">
                        <strong className="u-fs-11-5" style={{ color: row.isOvernight ? 'var(--cobalt)' : 'var(--ink)' }}>
                          {row.arrivalHHMM}
                        </strong>
                        <div className="u-fs-9 u-c-muted">
                          {row.destCode}{row.isOvernight ? ' · +1' : ''}
                        </div>
                      </td>
                      <td className="mono">
                        <div className="u-fw-800">
                          <Clock size={9.5} style={{ verticalAlign: 'middle', marginRight: 2 }} />
                          {fmtDur(row.oneWayMin)}
                        </div>
                        <div className="u-fs-8-5 u-c-muted">
                          {row.stopPatternLabel} • {row.stopCount}/{row.totalStationCount}
                        </div>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        {row.assignedTrainsets.length > 0 ? (
                          <div className="u-row u-column u-gap-3">
                            {row.assignedTrainsets.slice(0, 2).map((tsRef) => (
                              <div className="u-flex u-gap-3 u-w-full" key={tsRef.id}>
                                <button
                                  type="button"
                                  className="game-btn u-p-2-5 u-fs-8-5 u-flex-1 u-min-w-0 u-justify-center"
                                  style={{ borderColor: tsRef.hasPendingTransition ? 'var(--amber)' : 'var(--cobalt)', color: tsRef.hasPendingTransition ? '#9a5b00' : 'var(--cobalt)' }}
                                  title="Detail KA"
                                  onClick={() => {
                                    sfx.horn();
                                    setSelectedTrainId(tsRef.id);
                                    setFollowTrainId(tsRef.id);
                                    setActivePanel(null);
                                  }}
                                >
                                  <TrainFront size={9} />
                                  <span className="u-truncate" style={{ maxWidth: 82 }}>
                                    {tsRef.hasPendingTransition && <Clock size={9} aria-label="Perubahan terjadwal" />}
                                    {tsRef.label}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="game-btn u-p-2-5 u-fs-8-5 u-c-teal-ink u-shrink-0"
                                  style={{ borderColor: '#0f766e' }}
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
                              <span className="mono u-fs-8 u-c-muted">
                                +{row.assignedTrainsets.length - 2} KA lain
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="mono u-c-amber u-fw-800 u-fs-9-5">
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
              <span className="mono u-fs-11 u-fw-600 u-c-muted">
                <strong className="u-c-ink">{pageStartIdx + 1}–{pageEndIdx}</strong> /{' '}
                <strong className="u-c-cobalt">{activeTotalCount}</strong>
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
                        className="mono u-p-0-4 u-fs-11 u-c-muted"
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
    </FullpageWorkspace>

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
    </>
  );
}
