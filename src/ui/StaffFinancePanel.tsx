import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  ChevronDown,
  ChevronUp,
  Landmark,
  Map,
  RotateCcw,
  Search,
  Smile,
  TrendingDown,
  TrendingUp,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { getDailyStaffPayroll, getRequiredStaff } from '../sim/economy';
import { getFinancialPolicy, getFinancialPolicyTrustMultiplier } from '../sim/opsSystems';
import {
  LOAN_PRODUCTS,
  buildFinancialPerformanceSeries,
  computeNetworkFinancialAnalysis,
  ensureBankingState,
  getEarlyRepaymentCost,
  getRouteFinanceDay,
  quoteLoanProduct,
  type FinanceTimelineRange,
  type FinancialChartPoint,
  type RouteFinancialReport,
} from '../sim/engine';
import type { LoanProductId, Route } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { DiningVendorHub } from './DiningRestorasiPanel';
import { FullpageWorkspace } from './FullpageWorkspace';
import { InfoGuideButton } from './GuidebookPanel';
import { PriceTag } from './PriceTag';

type ChartMetricMode = 'pnl' | 'cash' | 'margin';

function formatAxisRp(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000_000) return `${sign}${(abs / 1_000_000_000_000).toFixed(1)}T`;
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1)}M`;
  if (abs >= 1_000_000) return `${sign}${Math.round(abs / 1_000_000)}jt`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}rb`;
  return '0';
}

function FinancialPerformanceChart({
  points,
  range,
  metric,
  onRangeChange,
  onMetricChange,
  deltaVsPrevPct,
  routeName,
}: {
  points: FinancialChartPoint[];
  range: FinanceTimelineRange;
  metric: ChartMetricMode;
  onRangeChange: (r: FinanceTimelineRange) => void;
  onMetricChange: (m: ChartMetricMode) => void;
  deltaVsPrevPct: number | null;
  routeName?: string;
}) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const safeIdx =
    selectedIdx !== null && selectedIdx >= 0 && selectedIdx < points.length
      ? selectedIdx
      : Math.max(0, points.length - 1);
  const activePoint = points[safeIdx] ?? null;

  const W = 540;
  const H = 162;
  const padL = 46;
  const padR = 14;
  const padT = 14;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const n = Math.max(1, points.length);
  const stepX = n === 1 ? 0 : plotW / (n - 1);
  const xFor = (i: number) => (n === 1 ? padL + plotW / 2 : padL + i * stepX);

  // Compute clean Y domain for each consulting chart mode
  let yMin = 0;
  let yMax = 100;

  if (metric === 'pnl') {
    const vals = points.flatMap((p) => [p.revenue, p.cost, p.netProfit, 0]);
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const span = Math.max(1_000_000, rawMax - rawMin);
    yMin = rawMin < 0 ? rawMin - span * 0.12 : 0;
    yMax = rawMax + span * 0.14;
  } else if (metric === 'cash') {
    const vals = points.map((p) => p.cash);
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const span = Math.max(500_000_000, rawMax - rawMin);
    yMin = rawMin - span * 0.15;
    yMax = rawMax + span * 0.15;
  } else {
    const vals = points.flatMap((p) => [p.marginPct, 0]);
    const rawMin = Math.min(...vals, -20);
    const rawMax = Math.max(...vals, 40);
    yMin = Math.max(-100, Math.floor(rawMin / 10) * 10 - 10);
    yMax = Math.min(100, Math.ceil(rawMax / 10) * 10 + 10);
  }

  const yRange = Math.max(1, yMax - yMin);
  const yFor = (v: number) => padT + ((yMax - v) / yRange) * plotH;
  const zeroY = yFor(0);

  const ticks = [yMax, yMin + yRange * 0.5, yMin];
  const barW = Math.max(1, Math.min(16, (plotW / Math.max(3, n)) * 0.24));

  const lineCoords = points
    .map((p, i) => {
      const val = metric === 'pnl' ? p.netProfit : metric === 'cash' ? p.cash : p.marginPct;
      return `${xFor(i).toFixed(1)},${yFor(val).toFixed(1)}`;
    })
    .join(' ');

  const areaPath =
    points.length >= 2 && metric === 'cash'
      ? `M ${xFor(0).toFixed(1)},${(padT + plotH).toFixed(1)} ` +
        points.map((p, i) => `L ${xFor(i).toFixed(1)},${yFor(p.cash).toFixed(1)}`).join(' ') +
        ` L ${xFor(points.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} Z`
      : '';

  // Prevent overcrowded X-axis labels on 30H/ALL timelines
  const labelStride = n > 14 ? Math.ceil(n / 8) : n > 8 ? 2 : 1;

  return (
    <div className="fin-chart-card">
      {/* Control Bar: Metric Switcher + Timeline Range */}
      {routeName ? (
        <div className="ops-section-heading">
          <h3>Riwayat Keuangan {routeName}</h3>
          <span className="ops-meta">Biaya langsung</span>
          <div className="fin-seg-group" role="group" aria-label="Riwayat relasi">
            {([['7H', '7 hari'], ['30H', '30 hari'], ['ALL', 'Semua']] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={range === id}
                className={`fin-seg-btn ${range === id ? 'active' : ''}`}
                onClick={() => { setSelectedIdx(null); onRangeChange(id); }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : (
      <div className="fin-chart-toolbar">
        <div className="fin-seg-group" role="tablist" aria-label="Metrik grafik">
          {(
            [
              ['pnl', 'P&L'],
              ['cash', 'Kas'],
              ['margin', 'Margin'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={metric === id}
              className={`fin-seg-btn ${metric === id ? 'active' : ''}`}
              onClick={() => {
                sfx.click();
                onMetricChange(id);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="fin-seg-group" role="tablist" aria-label="Linimasa grafik">
          {(['24H', '7H', '30H', 'ALL'] as const).map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={range === r}
              className={`fin-seg-btn mono ${range === r ? 'active' : ''}`}
              onClick={() => {
                sfx.click();
                setSelectedIdx(null);
                onRangeChange(r);
              }}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      )}

      {/* Selected Point Soft-Touch Readout */}
      {activePoint && (
        <div className="fin-readout-bar">
          <span className="fin-readout-tag">
            {activePoint.label.replace('*', '')}
          </span>
          <span>
            Pendapatan <PriceTag amount={activePoint.revenue} total tone="profit" size="xs" />
          </span>
          <span>
            Biaya <PriceTag amount={activePoint.cost} total tone="cost" size="xs" />
          </span>
          <span>
            Laba{' '}
            <strong className="mono" style={{ color: activePoint.netProfit >= 0 ? 'var(--emerald)' : 'var(--vermilion)' }}>
              <PriceTag amount={activePoint.netProfit} signed total size="xs" />
            </strong>
          </span>
          {!routeName && (
            <span>Kas <PriceTag amount={activePoint.cash} total tone="cost" size="xs" /></span>
          )}
          {deltaVsPrevPct !== null && (
            <span
              className="fin-delta-pill"
              style={{
                color: deltaVsPrevPct >= 0 ? 'var(--emerald)' : 'var(--vermilion)',
                background: deltaVsPrevPct >= 0 ? 'var(--emerald-soft)' : 'var(--vermilion-soft)',
              }}
            >
              {deltaVsPrevPct >= 0 ? '▲' : '▼'} {Math.abs(deltaVsPrevPct)}%
            </span>
          )}
        </div>
      )}

      {/* Vector Consulting Chart */}
      <div className="fin-svg-wrap">
        <svg viewBox={`0 0 ${W} ${H}`} className="fin-svg" role="img" aria-label={`Grafik performa ${metric} linimasa ${range}`}>
          {/* Horizontal gridlines + Y-axis labels */}
          {ticks.map((t, idx) => {
            const y = yFor(t);
            return (
              <g key={idx}>
                <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="#e2e5ea" strokeWidth="1" />
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="#58606c"
                  fontFamily="Outfit, DM Sans, sans-serif"
                >
                  {metric === 'margin' ? `${Math.round(t)}%` : formatAxisRp(t)}
                </text>
              </g>
            );
          })}

          {/* Zero baseline */}
          {yMin <= 0 && yMax >= 0 && (
            <line
              x1={padL}
              x2={W - padR}
              y1={zeroY}
              y2={zeroY}
              stroke="#94a3b8"
              strokeWidth="1"
              strokeDasharray={metric === 'margin' ? '3 3' : undefined}
            />
          )}

          {/* Cash Area Fill */}
          {metric === 'cash' && areaPath && (
            <path d={areaPath} fill="rgba(24, 74, 140, 0.12)" />
          )}

          {/* P&L Paired Revenue / Cost Bars */}
          {metric === 'pnl' &&
            points.map((p, i) => {
              const cx = xFor(i);
              const revTop = yFor(Math.max(0, p.revenue));
              const revH = Math.max(0, zeroY - revTop);
              const costTop = yFor(Math.max(0, p.cost));
              const costH = Math.max(0, zeroY - costTop);
              const opacity = p.isProjected ? 0.32 : safeIdx === i ? 0.85 : 0.55;
              return (
                <g key={p.key}>
                  <rect
                    x={cx - barW - 1}
                    y={revTop}
                    width={barW}
                    height={revH}
                    fill="#137347"
                    opacity={opacity}
                  />
                  <rect
                    x={cx + 1}
                    y={costTop}
                    width={barW}
                    height={costH}
                    fill="#c81e2b"
                    opacity={opacity}
                  />
                </g>
              );
            })}

          {/* Active Vertical Crosshair */}
          {activePoint && (
            <line
              x1={xFor(safeIdx)}
              x2={xFor(safeIdx)}
              y1={padT}
              y2={padT + plotH}
              stroke="#005a9c"
              strokeWidth="1"
              strokeDasharray="2 2"
              opacity="0.45"
            />
          )}

          {/* Primary Trendline (Net Profit / Cash / Margin %) */}
          {points.length >= 2 && (
            <polyline
              fill="none"
              stroke="#005a9c"
              strokeWidth="2.2"
              points={lineCoords}
            />
          )}

          {/* Interactive Data Nodes + X-axis labels */}
          {points.map((p, i) => {
            const cx = xFor(i);
            const val = metric === 'pnl' ? p.netProfit : metric === 'cash' ? p.cash : p.marginPct;
            const cy = yFor(val);
            const isSel = safeIdx === i;
            const dotFill =
              metric === 'margin'
                ? p.marginPct >= 0
                  ? '#137347'
                  : '#c81e2b'
                : p.isProjected
                  ? '#ffffff'
                  : '#005a9c';
            const showLabel = i === 0 || i === n - 1 || i % labelStride === 0;

            return (
              <g
                className="u-pointer"
                key={p.key}
                onClick={() => setSelectedIdx(i)}
                onMouseEnter={() => setSelectedIdx(i)}
                tabIndex={0}
                role="button"
                aria-pressed={isSel}
                aria-label={p.label}
                onFocus={() => setSelectedIdx(i)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setSelectedIdx(i);
                  }
                }}
              >
                <rect
                  x={cx - Math.max(12, stepX / 2)}
                  y={padT}
                  width={Math.max(24, stepX)}
                  height={plotH}
                  fill="transparent"
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSel ? 4.5 : 3}
                  fill={dotFill}
                  stroke="#005a9c"
                  strokeWidth={isSel ? 2 : 1.5}
                />
                {showLabel && (
                  <text
                    x={cx}
                    y={H - 6}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight={isSel ? '800' : '600'}
                    fill={isSel ? '#005a9c' : '#58606c'}
                    fontFamily="Outfit, DM Sans, sans-serif"
                  >
                    {p.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Compact Legend */}
      <div className="fin-chart-legend">
        {metric === 'pnl' ? (
          <>
            <span><i style={{ background: '#137347' }} />Pendapatan</span>
            <span><i style={{ background: '#c81e2b' }} />Biaya</span>
            <span><i className="u-bg-cobalt" />Laba</span>
          </>
        ) : metric === 'cash' ? (
          <span><i className="u-bg-cobalt" />Saldo Kas</span>
        ) : (
          <>
            <span><i style={{ background: '#137347' }} />Positif</span>
            <span><i style={{ background: '#c81e2b' }} />Negatif</span>
          </>
        )}
      </div>
    </div>
  );
}

function RouteFinanceHistory({ route, day }: { route: Route; day: number }) {
  const [range, setRange] = useState<FinanceTimelineRange>('7H');
  const days = range === '7H' ? 7 : range === '30H' ? 30 : Infinity;
  const series = [...(route.dailyFinance ?? []).filter((point) => point.day > day - days), getRouteFinanceDay(route, day)];
  const points: FinancialChartPoint[] = series.map((point) => ({
    key: String(point.day),
    label: `H${point.day}`,
    revenue: point.revenue,
    cost: point.cost,
    netProfit: point.revenue - point.cost,
    cash: 0,
    marginPct: 0,
    isLive: point.day === day,
  }));
  return (
    <FinancialPerformanceChart
      points={points}
      range={range}
      metric="pnl"
      onRangeChange={setRange}
      onMetricChange={() => {}}
      deltaVsPrevPct={null}
      routeName={route.name}
    />
  );
}

export function StaffFinancePanel() {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const adjustStaff = useGameStore((s) => s.adjustStaff);
  const setSalaryAndTraining = useGameStore((s) => s.setSalaryAndTraining);
  const updateFinancialPolicy = useGameStore((s) => s.updateFinancialPolicy);
  const payAccidentCompensation = useGameStore((s) => s.payAccidentCompensation);
  const takeLoan = useGameStore((s) => s.takeLoan);
  const repayLoanEarly = useGameStore((s) => s.repayLoanEarly);
  const resetGame = useGameStore((s) => s.resetGame);
  const staffInitialTab = useGameStore((s) => s.staffInitialTab);
  const clearStaffInitialState = useGameStore((s) => s.clearStaffInitialState);

  const [tab, setTab] = useState<'finance' | 'bank' | 'policy' | 'staff' | 'dining'>(
    () => staffInitialTab ?? 'finance'
  );
  const [selectedLoanAmt, setSelectedLoanAmt] = useState<Partial<Record<LoanProductId, number>>>({});

  useEffect(() => {
    if (staffInitialTab) {
      setTab(staffInitialTab);
      clearStaffInitialState();
    }
  }, [staffInitialTab, clearStaffInitialState]);
  const [timelineRange, setTimelineRange] = useState<FinanceTimelineRange>('7H');
  const [chartMetric, setChartMetric] = useState<ChartMetricMode>('pnl');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'untung' | 'tipis' | 'rugi' | 'nonaktif'>('all');
  const [sortBy, setSortBy] = useState<'profit_desc' | 'profit_asc' | 'cost_desc' | 'margin_desc'>('profit_desc');
  const [expandedRouteId, setExpandedRouteId] = useState<string | null>(null);

  const financeKey = game
    ? `${Math.floor(game.simTimeSec / 10)}_${Math.round(game.cash)}_${Math.round(game.finance.todayTicketRevenue + game.finance.todayDiningRevenue + (game.finance.todayFreightRevenue ?? 0))}_${Math.round(game.finance.todayFuelSpend + game.finance.todayMaintenanceCost + (game.finance.todayCompensationCost ?? 0))}_${game.finance.dailyHistory?.length ?? 0}_${Object.keys(game.routes).length}_${Object.keys(game.trainsets).length}_${game.staff.masinis}_${game.staff.kondektur}_${game.staff.teknisi}_${game.staff.stasiun}_${game.banking?.loans.length ?? 0}_${game.financialPolicy?.delaySnackMinHours ?? ''}_${game.financialPolicy?.cancelRefundPct ?? ''}`
    : '';
  const analysis = useMemo(
    () => (game ? computeNetworkFinancialAnalysis(game) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [financeKey]
  );
  const series = useMemo(
    () => (game ? buildFinancialPerformanceSeries(game, timelineRange) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [financeKey, timelineRange]
  );

  if (!game || !analysis || !series) return null;

  const req = getRequiredStaff(game);
  const dailyPayroll = getDailyStaffPayroll(game);
  const f = game.finance;

  const roles = [
    { key: 'masinis', label: 'Masinis' },
    { key: 'kondektur', label: 'Kondektur' },
    { key: 'teknisi', label: 'Teknisi' },
    { key: 'stasiun', label: 'Stasiun' },
  ] as const;

  const totalCostDenom = Math.max(1, analysis.estDailyCost);
  const netFuelPct = Math.round((analysis.estDailyFuelCost / totalCostDenom) * 100);
  const netElecPct = Math.round((analysis.estDailyElectricityCost / totalCostDenom) * 100);
  const netTacPct = Math.round((analysis.estDailyTacCost / totalCostDenom) * 100);
  const netCrewPct = Math.round((analysis.estDailyCrewCost / totalCostDenom) * 100);
  const netInfraPct = Math.round((analysis.estDailyInfraUpkeepCost / totalCostDenom) * 100);
  const netMaintPct = Math.max(0, 100 - netFuelPct - netElecPct - netTacPct - netCrewPct - netInfraPct);
  const hasLaaCost = analysis.estDailyElectricityCost > 0 || analysis.todayBreakdown.electricity > 0;
  const bankingState = ensureBankingState(game);
  const credit = analysis.creditProfile;

  const q = search.trim().toLowerCase();
  const filteredRoutes = analysis.routes
    .filter((r) => {
      if (statusFilter !== 'all' && r.profitStatus !== statusFilter) return false;
      if (!q) return true;
      return `${r.routeName} ${r.corridorCode}`.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      if (sortBy === 'profit_asc') {
        if (a.profitStatus === 'nonaktif' && b.profitStatus !== 'nonaktif') return 1;
        if (a.profitStatus !== 'nonaktif' && b.profitStatus === 'nonaktif') return -1;
        return a.estDailyProfit - b.estDailyProfit;
      }
      if (sortBy === 'cost_desc') return b.estDailyTotalCost - a.estDailyTotalCost;
      if (sortBy === 'margin_desc') {
        if (a.profitStatus === 'nonaktif' && b.profitStatus !== 'nonaktif') return 1;
        if (a.profitStatus !== 'nonaktif' && b.profitStatus === 'nonaktif') return -1;
        return b.marginPct - a.marginPct;
      }
      if (a.profitStatus === 'nonaktif' && b.profitStatus !== 'nonaktif') return 1;
      if (a.profitStatus !== 'nonaktif' && b.profitStatus === 'nonaktif') return -1;
      return b.estDailyProfit - a.estDailyProfit;
    });

  const statusStyle = (st: RouteFinancialReport['profitStatus']) => {
    if (st === 'untung') return { bg: 'var(--emerald)', label: 'UNTUNG' };
    if (st === 'tipis') return { bg: 'var(--amber)', label: 'TIPIS' };
    if (st === 'rugi') return { bg: 'var(--vermilion)', label: 'RUGI' };
    return { bg: 'var(--muted)', label: '—' };
  };

  return (
    <FullpageWorkspace
      label="Halaman Keuangan dan SDM"
      icon={<Wallet size={16} />}
      title="Keuangan & SDM"
      info={<InfoGuideButton topic="economy" title="Panduan Keuangan & Kredit" />}
      metrics={<PriceTag amount={game.cash} prefix="Kas" total tone={game.cash < 0 ? 'cost' : 'price'} />}
      tabs={
        <>
          <button type="button" className="tab-btn" onClick={() => setActivePanel('commuter')}>KRL</button>
          <button
            type="button"
            className={`tab-btn ${tab === 'finance' ? 'active' : ''}`}
            onClick={() => {
              sfx.click();
              setTab('finance');
            }}
          >
            <BarChart3 size={13} />
            Keuangan
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'bank' ? 'active' : ''}`}
            onClick={() => {
              sfx.click();
              setTab('bank');
            }}
          >
            <Landmark size={13} />
            Kredit{bankingState.loans.length > 0 ? ` (${bankingState.loans.length})` : ''}
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'policy' ? 'active' : ''}`}
            onClick={() => {
              sfx.click();
              setTab('policy');
            }}
          >
            <Wallet size={13} />
            Kebijakan
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'staff' ? 'active' : ''}`}
            onClick={() => {
              sfx.click();
              setTab('staff');
            }}
          >
            <Users size={13} />
            SDM
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'dining' ? 'active' : ''}`}
            onClick={() => {
              sfx.click();
              setTab('dining');
            }}
          >
            <UtensilsCrossed size={13} />
            Restorasi
          </button>
        </>
      }
    >
        <div className="panel-body">
          {tab === 'finance' && (
            <div className="ws-stack">
              {/* 3 Soft-Touch Primary Finance Summary Cards */}
              <div className="gapeka-kpi-strip u-cols-3">
                <div className="gapeka-kpi-cell">
                  <span className="gapeka-kpi-label">Pendapatan</span>
                  <strong className="mono u-fs-15 u-c-emerald">
                    <PriceTag amount={analysis.estDailyRevenue} total plain />
                  </strong>
                </div>
                <div className="gapeka-kpi-cell">
                  <span className="gapeka-kpi-label">Biaya</span>
                  <strong className="mono u-fs-15 u-c-vermilion">
                    <PriceTag amount={analysis.estDailyCost} total plain />
                  </strong>
                </div>
                <div className="gapeka-kpi-cell">
                  <span className="gapeka-kpi-label">Laba Bersih</span>
                  <strong
                    className="mono u-fs-15"
                    style={{ color: analysis.estDailyProfit >= 0 ? 'var(--emerald)' : 'var(--vermilion)' }}
                  >
                    <PriceTag amount={analysis.estDailyProfit} signed total plain />
                  </strong>
                </div>
              </div>

              <div className="fin-overview">
              {/* Consulting-Style Timeline Performance Chart */}
              <FinancialPerformanceChart
                points={series.points}
                range={timelineRange}
                metric={chartMetric}
                onRangeChange={setTimelineRange}
                onMetricChange={setChartMetric}
                deltaVsPrevPct={series.deltaVsPrevPct}
              />

              <div className="ws-stack">
              {/* Compact 5-Segment Cost Mix Bar (BBM, TAC, KRU, SERVIS, INFRA) */}
              <div className="game-card u-p-7-10 u-gap-5">
                {analysis.estDailyCost > 0 && (
                  <div
                    className="u-flex u-clip u-bg-paper u-r-4"
                    style={{ height: 6 }}
                  >
                    <div className="u-bg-amber-strong" style={{ width: `${netFuelPct}%` }} />
                    {hasLaaCost && <div style={{ width: `${netElecPct}%`, background: '#0284c7' }} />}
                    <div className="u-bg-cobalt" style={{ width: `${netTacPct}%` }} />
                    <div style={{ width: `${netCrewPct}%`, background: '#0f766e' }} />
                    <div style={{ width: `${netMaintPct}%`, background: '#64748b' }} />
                    <div style={{ width: `${netInfraPct}%`, background: '#7c3aed' }} />
                  </div>
                )}
                <div
                  className="mono u-grid u-gap-4 u-fs-9-2"
                  style={{ gridTemplateColumns: hasLaaCost ? 'repeat(6, 1fr)' : 'repeat(5, 1fr)' }}
                >
                  <div>
                    <span className="u-c-amber-ink u-fw-700">BBM {netFuelPct}%</span>
                    <div className="u-fw-800"><PriceTag amount={analysis.estDailyFuelCost} total size="xs" /></div>
                  </div>
                  {hasLaaCost && (
                    <div>
                      <span className="u-fw-700" style={{ color: '#0284c7' }}>LAA {netElecPct}%</span>
                      <div className="u-fw-800"><PriceTag amount={analysis.estDailyElectricityCost} total size="xs" /></div>
                    </div>
                  )}
                  <div>
                    <span className="u-c-cobalt u-fw-700">TAC {netTacPct}%</span>
                    <div className="u-fw-800"><PriceTag amount={analysis.estDailyTacCost} total size="xs" /></div>
                  </div>
                  <div>
                    <span className="u-c-teal-ink u-fw-700">KRU {netCrewPct}%</span>
                    <div className="u-fw-800"><PriceTag amount={analysis.estDailyCrewCost} total size="xs" /></div>
                  </div>
                  <div>
                    <span className="u-c-muted u-fw-700">SERVIS {netMaintPct}%</span>
                    <div className="u-fw-800"><PriceTag amount={analysis.estDailyMaintCost} total size="xs" /></div>
                  </div>
                  <div>
                    <span className="u-c-violet u-fw-700">INFRA {netInfraPct}%</span>
                    <div className="u-fw-800">
                      <PriceTag amount={analysis.estDailyInfraUpkeepCost} total size="xs" />
                    </div>
                  </div>
                </div>
                {analysis.infraUpkeep.govSubsidySavings > 0 && (
                  <div className="mono u-fs-9-2 u-c-emerald u-fw-700">
                    Subsidi Upkeep MoU Pemerintah hemat <PriceTag amount={analysis.infraUpkeep.govSubsidySavings} total size="xs" /> · hr
                  </div>
                )}
                {(analysis.infraUpkeep.freightTerminals ?? 0) > 0 && (
                  <div className="mono u-fs-9-2 u-c-amber-ink u-fw-700">
                    Termasuk Upkeep Terminal Barang: <PriceTag amount={analysis.infraUpkeep.freightTerminals ?? 0} total size="xs" /> · hr
                  </div>
                )}
              </div>

              {/* Compact Revenue Source Breakdown including KA Barang */}
              <div className="game-card u-p-7-10 u-gap-5">
                <div className="u-row u-between">
                  <span className="u-fs-10 u-fw-800 u-c-ink">
                    SUMBER PENDAPATAN HARI INI
                  </span>
                  {(game.finance.lifetimeCargoTons ?? 0) > 0 && (
                    <span className="mono u-fs-9-5 u-c-amber-ink u-fw-700">
                      Total Kargo: {(game.finance.lifetimeCargoTons ?? 0).toLocaleString('id-ID')} ton
                    </span>
                  )}
                </div>
                <div
                  className="mono u-grid u-gap-4"
                  style={{ gridTemplateColumns: 'repeat(4, 1fr)', fontSize: 9.4 }}
                >
                  <div>
                    <span className="u-c-cobalt u-fw-700">Tiket KA</span>
                    <div className="u-fw-800">
                      <PriceTag amount={analysis.todayBreakdown.ticket} total size="xs" />
                    </div>
                  </div>
                  <div>
                    <span className="u-c-amber-ink u-fw-700">Pendapatan KA Barang</span>
                    <div className="u-fw-800 u-c-amber-ink">
                      <PriceTag amount={analysis.todayBreakdown.freight} total size="xs" />
                    </div>
                  </div>
                  <div>
                    <span className="u-c-teal-ink u-fw-700">Restorasi</span>
                    <div className="u-fw-800">
                      <PriceTag amount={analysis.todayBreakdown.dining} total size="xs" />
                    </div>
                  </div>
                  <div>
                    <span className="u-c-emerald u-fw-700">PSO dan Subsidi</span>
                    <div className="u-fw-800">
                      <PriceTag amount={analysis.todayBreakdown.pso + analysis.todayBreakdown.govSubsidy} total size="xs" />
                    </div>
                  </div>
                </div>
              </div>

              {analysis.todayBreakdown.electricity > 0 && <div className="game-card">Listrik KRL · <PriceTag amount={analysis.todayBreakdown.electricity} total size="xs" /></div>}
              </div>
              </div>
              {/* Search, Filter & Sort Controls */}
              {analysis.routes.length > 0 && (
                <div className="game-card u-p-10-12 u-gap-8">
                  <div
                    className="u-row u-gap-7 u-p-7-12 u-r-full u-bg-surface-alt"
                    style={{ border: '1px solid var(--rule-soft)' }}
                  >
                    <Search size={13} color="var(--muted)" />
                    <input
                      className="u-border-none u-bg-none u-fs-11-5 u-fw-600 u-w-full u-c-ink"
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari relasi / kode..."
                      style={{ outline: 'none' }}
                    />
                    {search && (
                      <button
                        className="u-border-none u-bg-none u-pointer u-p-2 u-c-muted"
                        type="button"
                        onClick={() => setSearch('')}
                      >
                        <X size={11} />
                      </button>
                    )}
                  </div>

                  <div className="u-row u-between u-gap-6 u-wrap">
                    <div className="u-flex u-gap-4 u-wrap">
                      {(
                        [
                          ['all', `Semua (${analysis.routes.length})`],
                          ['untung', `Untung (${analysis.profitableCount})`],
                          ['tipis', `Tipis (${analysis.thinMarginCount})`],
                          ['rugi', `Rugi (${analysis.lossCount})`],
                          ['nonaktif', `Kosong (${analysis.inactiveCount})`],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={`game-btn ${statusFilter === id ? 'primary' : ''} u-p-3-7 u-fs-9-5`}
                          onClick={() => {
                            sfx.click();
                            setStatusFilter(id);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="u-flex u-gap-3 u-wrap">
                      {(
                        [
                          ['profit_desc', 'Laba ↓'],
                          ['profit_asc', 'Rugi ↑'],
                          ['cost_desc', 'Biaya ↓'],
                          ['margin_desc', 'Margin ↓'],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={`game-btn ${sortBy === id ? 'primary' : ''} u-p-2-6 u-fs-9`}
                          onClick={() => {
                            sfx.click();
                            setSortBy(id);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Per-Route P&L Accordion */}
              {analysis.routes.length === 0 ? (
                <div className="game-card">
                  <div className="u-fs-11-5 u-c-muted">Belum ada relasi</div>
                </div>
              ) : filteredRoutes.length === 0 ? (
                <div className="game-card">
                  <div className="u-fs-11-5 u-c-muted">Tidak ada hasil</div>
                </div>
              ) : (
                filteredRoutes.map((r) => {
                  const isExpanded = expandedRouteId === r.routeId;
                  const st = statusStyle(r.profitStatus);
                  const costDenom = Math.max(1, r.estDailyTotalCost);
                  const fuelPct = Math.round((r.estDailyFuelCost / costDenom) * 100);
                  const tacPct = Math.round((r.estDailyTacCost / costDenom) * 100);
                  const crewPct = Math.round((r.estDailyCrewCost / costDenom) * 100);
                  const maintPct = Math.max(0, 100 - fuelPct - tacPct - crewPct);

                  return (
                    <div
                      key={r.routeId}
                      className={`game-card ${r.profitStatus === 'rugi' || isExpanded ? 'highlight' : ''}`}
                      style={{
                        padding: isExpanded ? undefined : '8px 10px',
                        gap: isExpanded ? 8 : 0,
                        borderColor: r.profitStatus === 'rugi' ? 'var(--vermilion)' : undefined,
                      }}
                    >
                      <div
                        className="u-row u-between u-gap-8 u-pointer"
                        onClick={() => {
                          sfx.click();
                          setExpandedRouteId(isExpanded ? null : r.routeId);
                        }}
                      >
                        <div className="u-flex-1 u-min-w-0">
                          <div className="u-row u-gap-6 u-wrap">
                            <span
                              className="u-r-full u-shrink-0"
                              style={{ width: 9, height: 9, background: r.routeColor, display: 'inline-block' }}
                            />
                            <span className="u-truncate u-fs-13 u-fw-600">
                              {r.routeName}
                            </span>
                            <span className="mono u-fs-10-5 u-fw-600 u-c-cobalt">
                              {r.corridorCode}
                            </span>
                            <span
                              className="badge-tag mono u-c-white u-fs-9 u-p-2-7"
                              style={{ background: st.bg }}
                            >
                              {st.label}
                              {r.profitStatus !== 'nonaktif'
                                ? ` ${r.marginPct >= 0 ? '+' : ''}${r.marginPct}%`
                                : ''}
                            </span>
                          </div>
                          <div className="u-row u-fs-10-5 u-c-muted u-mt-2 u-gap-8 u-wrap">
                            <span>{r.assignedTrainCount} KA · {r.tripsPerDay}× PP</span>
                            <span>{r.distanceKm} km</span>
                          </div>
                        </div>

                        <div className="u-row u-gap-6 u-shrink-0">
                          <div style={{ textAlign: 'right' }}>
                            <div
                              className="mono u-iflex u-fs-12 u-fw-800 u-items-center u-gap-3"
                              style={{
                                color:
                                    r.profitStatus === 'nonaktif'
                                      ? 'var(--muted)'
                                      : r.estDailyProfit >= 0
                                        ? 'var(--emerald)'
                                        : 'var(--vermilion)',
                              }}
                            >
                              {r.profitStatus !== 'nonaktif' &&
                                (r.estDailyProfit >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />)}
                              {r.profitStatus === 'nonaktif' ? '—' : <PriceTag amount={r.estDailyProfit} signed total plain />}
                            </div>
                            <div className="mono u-fs-8-5 u-c-muted">
                              LF {r.loadFactorPct}%
                            </div>
                          </div>
                          <span className="u-iflex u-c-muted u-items-center">
                            {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                          </span>
                        </div>
                      </div>

                      {isExpanded && (
                        <div
                          className="u-col u-gap-7"
                          style={{ borderTop: '1px solid var(--rule-soft)', paddingTop: 8 }}
                        >
                          {r.estDailyTotalCost > 0 && (
                            <div
                              className="u-flex u-clip u-bg-paper"
                              style={{ height: 6 }}
                            >
                              <div className="u-bg-amber-strong" style={{ width: `${fuelPct}%` }} />
                              <div className="u-bg-cobalt" style={{ width: `${tacPct}%` }} />
                              <div style={{ width: `${crewPct}%`, background: '#0f766e' }} />
                              <div style={{ width: `${maintPct}%`, background: '#64748b' }} />
                            </div>
                          )}

                          <div className="gapeka-kpi-strip has-money">
                            <div className="gapeka-kpi-cell">
                              <span className="gapeka-kpi-label u-c-amber-ink">BBM {fuelPct}%</span>
                              <strong className="mono u-fs-10-5">
                                <PriceTag amount={r.estDailyFuelCost} total size="xs" />
                              </strong>
                            </div>
                            <div className="gapeka-kpi-cell">
                              <span className="gapeka-kpi-label u-c-cobalt">TAC {tacPct}%</span>
                              <strong className="mono u-fs-10-5">
                                <PriceTag amount={r.estDailyTacCost} total size="xs" />
                              </strong>
                            </div>
                            <div className="gapeka-kpi-cell">
                              <span className="gapeka-kpi-label u-c-teal-ink">KRU {crewPct}%</span>
                              <strong className="mono u-fs-10-5">
                                <PriceTag amount={r.estDailyCrewCost} total size="xs" />
                              </strong>
                            </div>
                            <div className="gapeka-kpi-cell">
                              <span className="gapeka-kpi-label">SERVIS {maintPct}%</span>
                              <strong className="mono u-fs-10-5">
                                <PriceTag amount={r.estDailyMaintCost} total size="xs" />
                              </strong>
                            </div>
                          </div>

                          <div className="u-flex u-p-7-10 u-r-12 u-bg-surface-alt u-between u-wrap u-gap-6 u-fs-10-5 u-c-muted"
                          >
                            <span>
                              Total Pendapatan{' '}
                              <PriceTag amount={r.lifetimeRevenue} total tone="cost" size="xs" />
                            </span>
                            <span className="mono">
                              {r.lifetimePassengers.toLocaleString('id-ID')} pax
                            </span>
                          </div>

                          <RouteFinanceHistory
                            key={r.routeId}
                            route={game.routes[r.routeId]}
                            day={game.lastDailySettlementDay}
                          />

                          <div className="u-flex u-justify-end">
                            <button
                              type="button"
                              className="game-btn u-p-4-9 u-fs-10 u-c-cobalt"
                              style={{ borderColor: 'var(--cobalt)' }}
                              onClick={() => {
                                sfx.click();
                                setActivePanel('routes');
                              }}
                            >
                              <Map size={11} /> Tarif & Jadwal →
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'bank' && (
            <div className="ws-stack">
              {/* Credit Profile Hero */}
              <div
                className="game-card highlight u-gap-8"
                style={{ borderColor: credit.isInOverdraft ? 'var(--vermilion)' : 'var(--cobalt)' }}
              >
                <div className="u-row u-between u-gap-8">
                  <div className="u-row u-gap-7">
                    <Landmark size={15} color="var(--cobalt)" />
                    <strong className="u-fs-12-5">Profil Kredit Korporasi</strong>
                  </div>
                  <span
                    className="badge-tag mono u-c-white u-fw-900"
                    style={{
                      background:
                          credit.rating === 'AAA' || credit.rating === 'AA'
                            ? 'var(--emerald)'
                            : credit.rating === 'A' || credit.rating === 'BBB'
                              ? 'var(--cobalt)'
                              : 'var(--vermilion)',
                    }}
                  >
                    RATING {credit.rating} · {credit.score}
                  </span>
                </div>

                {credit.isInOverdraft && (
                  <div
                    className="mono u-row u-gap-6 u-p-6-9 u-r-8 u-c-vermilion u-fs-10-5 u-fw-800"
                    style={{ background: '#fef2f2', border: '1px solid var(--vermilion)' }}
                  >
                    <AlertTriangle size={13} />
                    <span>
                      OVERDRAFT · Bunga 1,5%/hr · Hari defisit: {bankingState.consecutiveNegativeCashDays}/3
                    </span>
                  </div>
                )}

                <div className="gapeka-kpi-strip has-money">
                  <div className="gapeka-kpi-cell">
                    <span className="gapeka-kpi-label">LIMIT</span>
                    <strong className="mono u-fs-11-5">
                      <PriceTag amount={credit.creditLimit} total plain />
                    </strong>
                  </div>
                  <div className="gapeka-kpi-cell">
                    <span className="gapeka-kpi-label">TERSEDIA</span>
                    <strong className="mono u-fs-11-5 u-c-emerald">
                      <PriceTag amount={credit.availableCredit} total plain />
                    </strong>
                  </div>
                  <div className="gapeka-kpi-cell">
                    <span className="gapeka-kpi-label">UTANG</span>
                    <strong className="mono u-fs-11-5" style={{ color: 'var(--rail-orange)' }}>
                      <PriceTag amount={credit.totalDebt} total plain />
                    </strong>
                  </div>
                  <div className="gapeka-kpi-cell">
                    <span className="gapeka-kpi-label">CICILAN/HR</span>
                    <strong className="mono u-fs-11-5 u-c-vermilion">
                      <PriceTag amount={credit.dailyDebtServiceRp} total plain />
                    </strong>
                  </div>
                </div>

                <div className="meter-track">
                  <div
                    className="meter-fill"
                    style={{
                      width: `${Math.min(100, Math.round((credit.totalDebt / Math.max(1, credit.creditLimit)) * 100))}%`,
                      background:
                        credit.debtToAssetPct > 70
                          ? 'var(--vermilion)'
                          : credit.debtToAssetPct > 40
                            ? 'var(--amber)'
                            : 'var(--cobalt)',
                    }}
                  />
                </div>
              </div>

              {/* Active Loans List */}
              {bankingState.loans.length > 0 && (
                <div className="u-col u-gap-6">
                  <div className="u-fs-11 u-fw-800 u-c-muted" style={{ textTransform: 'uppercase' }}>
                    Fasilitas Aktif ({bankingState.loans.length}/{credit.maxActiveLoans})
                  </div>
                  {bankingState.loans.map((loan) => {
                    const repay = getEarlyRepaymentCost(loan);
                    const dayInterest = Math.round(loan.principalRemaining * (loan.dailyRatePct / 100));
                    const dayInstallment = Math.min(loan.principalRemaining, loan.dailyPrincipalRp) + dayInterest;
                    const canRepay = game.cash >= repay.totalCost;
                    return (
                      <div key={loan.id} className="game-card u-gap-6 u-p-9-11">
                        <div className="u-row u-between u-gap-6">
                          <div className="u-row u-gap-6">
                            <strong className="u-fs-12">{loan.title}</strong>
                            <span className="badge-tag mono u-bg-cobalt-soft u-c-cobalt">
                              Sisa {loan.remainingDays} hr · {loan.dailyRatePct}%/hr
                            </span>
                          </div>
                          <PriceTag amount={loan.principalRemaining} total tone="cost" size="xs" />
                        </div>
                        <div className="u-row u-between u-gap-8 u-wrap">
                          <span className="mono u-fs-10 u-c-muted">
                            Cicilan <PriceTag amount={dayInstallment} total suffix="per hari" size="xs" /> Bunga <PriceTag amount={dayInterest} total size="xs" />
                          </span>
                          <button
                            type="button"
                            className={`game-btn ${canRepay ? 'success' : ''} u-p-4-10 u-fs-10-5`}
                            disabled={!canRepay}
                            onClick={() => repayLoanEarly(loan.id)}
                          >
                            Lunasi <PriceTag amount={repay.totalCost} total size="xs" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Loan & Bond Products Catalog */}
              <div className="u-fs-11 u-fw-800 u-c-muted" style={{ textTransform: 'uppercase' }}>
                Produk Kredit Bank &amp; Obligasi
              </div>
              <div className="card-grid ws-columns">
                {LOAN_PRODUCTS.map((prod) => {
                  const chosenAmt = selectedLoanAmt[prod.id] ?? prod.principalOptionsRp[0];
                  const quote = quoteLoanProduct(game, prod.id, chosenAmt);
                  return (
                    <div key={prod.id} className="game-card u-gap-7" style={{ padding: '10px 11px' }}>
                      <div className="u-row u-between u-gap-6">
                        <div className="u-row u-gap-6">
                          <span
                            className="badge-tag mono u-fw-900"
                            style={{ background: prod.id === 'talangan_darurat' ? '#fee2e2' : 'var(--cobalt-soft)', color: prod.id === 'talangan_darurat' ? 'var(--vermilion)' : 'var(--cobalt)' }}
                          >
                            {prod.code}
                          </span>
                          <strong className="u-fs-12">{prod.title}</strong>
                        </div>
                        <span className="mono u-fs-10 u-fw-800 u-c-muted">
                          {prod.tenorDays} hr · {quote.effectiveDailyRatePct}%/hr
                        </span>
                      </div>

                      {prod.principalOptionsRp.length > 1 && (
                        <div className="u-flex u-gap-5">
                          {prod.principalOptionsRp.map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              className={`game-btn ${chosenAmt === amt ? 'primary' : ''} u-p-3-8 u-fs-10`}
                              onClick={() => {
                                sfx.click();
                                setSelectedLoanAmt((prev) => ({ ...prev, [prod.id]: amt }));
                              }}
                            >
                              <PriceTag amount={amt} total size="xs" />
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="u-row u-between u-gap-6 u-wrap">
                        <PriceTag amount={quote.principalRp} total tone="profit" size="xs" />
                        <span className="mono u-fs-10 u-c-muted">
                          Cicilan awal <PriceTag amount={quote.day1InstallmentRp} total size="xs" /> · Bunga ~{quote.estEffectiveTotalPct}%
                        </span>
                      </div>

                      <button
                        type="button"
                        className={`game-btn ${quote.ok ? 'primary' : ''}`}
                        disabled={!quote.ok}
                        onClick={() => takeLoan(prod.id, chosenAmt)}
                      >
                        <Building2 size={13} />
                        {quote.ok ? <>Ajukan <PriceTag amount={chosenAmt} total size="xs" /></> : quote.reason}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'policy' && (() => {
            const policy = getFinancialPolicy(game);
            const trustMult = getFinancialPolicyTrustMultiplier(policy);
            const unpaidAccidents = (game.accidentIncidents ?? []).filter((a) => !a.compensationPaid);
            return (
              <div className="ws-masonry">
                <div className="game-card highlight u-gap-6">
                  <div className="u-row u-between">
                    <strong className="u-fs-12-5 u-c-cobalt">
                      Kebijakan Kompensasi Delay &amp; Refund
                    </strong>
                    <span className="mono badge-tag" style={{ background: trustMult >= 1 ? 'var(--emerald-soft)' : 'var(--rail-orange-soft)', color: trustMult >= 1 ? 'var(--emerald)' : '#b45309' }}>
                      Kepercayaan ×{trustMult.toFixed(2)}
                    </span>
                  </div>
                  <div className="u-fs-10-5 u-c-muted">
                    Kompensasi dibayar hari ini:{' '}
                    <strong className="mono u-c-vermilion">
                      <PriceTag amount={f.todayCompensationCost ?? 0} total size="xs" />
                    </strong>
                  </div>
                </div>

                {/* Tiered Delay Compensation Settings */}
                <div className="game-card u-gap-8">
                  <strong className="u-fs-12">Kompensasi Keterlambatan (Delay)</strong>

                  <div>
                    <div className="u-flex u-between u-fs-11">
                      <span>Delay {policy.delaySnackMinHours}–{policy.delayMealMinHours} jam (Snack &amp; Air Minum)</span>
                      <strong className="mono">Rp {policy.delaySnackCostPerPax.toLocaleString('id-ID')}/pnp</strong>
                    </div>
                    <input
                      type="range"
                      className="game-slider"
                      min={10_000}
                      max={60_000}
                      step={5_000}
                      value={policy.delaySnackCostPerPax}
                      onChange={(e) =>
                        updateFinancialPolicy({ delaySnackCostPerPax: Number(e.target.value) })
                      }
                    />
                  </div>

                  <div>
                    <div className="u-flex u-between u-fs-11">
                      <span>Delay {policy.delayMealMinHours}–{policy.delayFullRefundMinHours} jam (Makan Berat)</span>
                      <strong className="mono">Rp {policy.delayMealCostPerPax.toLocaleString('id-ID')}/pnp</strong>
                    </div>
                    <input
                      type="range"
                      className="game-slider"
                      min={35_000}
                      max={150_000}
                      step={5_000}
                      value={policy.delayMealCostPerPax}
                      onChange={(e) =>
                        updateFinancialPolicy({ delayMealCostPerPax: Number(e.target.value) })
                      }
                    />
                  </div>

                  <div className="u-row u-between u-fs-11">
                    <span>Delay &gt;{policy.delayFullRefundMinHours} jam: Pengembalian Tiket Penuh (100%)</span>
                    <button
                      type="button"
                      className={`game-btn ${policy.delayFullRefundEnabled ? 'success' : ''} u-p-4-10 u-fs-10`}
                      onClick={() =>
                        updateFinancialPolicy({ delayFullRefundEnabled: !policy.delayFullRefundEnabled })
                      }
                    >
                      {policy.delayFullRefundEnabled ? 'Aktif (100%)' : 'Nonaktif'}
                    </button>
                  </div>
                </div>

                {/* Cancellation & Schedule-Change Refund Policy */}
                <div className="game-card u-gap-8">
                  <strong className="u-fs-12">Kebijakan Refund Batal &amp; Ubah Jadwal</strong>

                  <div className="u-row u-between u-fs-11">
                    <span>Refund Pembatalan Relasi</span>
                    <div className="u-flex u-gap-4">
                      {[50, 75, 100].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          className={`game-btn ${policy.cancelRefundPct === pct ? 'primary' : ''} u-fs-10`}
                          style={{ padding: '3px 9px' }}
                          onClick={() => updateFinancialPolicy({ cancelRefundPct: pct })}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="u-row u-between u-fs-11">
                    <span>Refund Perubahan Jadwal GAPEKA</span>
                    <div className="u-flex u-gap-4">
                      {[50, 75, 100].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          className={`game-btn ${policy.scheduleChangeRefundPct === pct ? 'primary' : ''} u-fs-10`}
                          style={{ padding: '3px 9px' }}
                          onClick={() => updateFinancialPolicy({ scheduleChangeRefundPct: pct })}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="u-flex u-between u-fs-11">
                      <span>Santunan Kematian Kecelakaan</span>
                      <PriceTag amount={policy.accidentCompensationPerVictim} total suffix="per korban" size="xs" />
                    </div>
                    <input
                      type="range"
                      className="game-slider"
                      min={150_000_000}
                      max={500_000_000}
                      step={25_000_000}
                      value={policy.accidentCompensationPerVictim}
                      onChange={(e) =>
                        updateFinancialPolicy({ accidentCompensationPerVictim: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>

                {/* Active Unpaid Accident Fatality Compensations */}
                {unpaidAccidents.length > 0 && (
                  <div className="game-card u-bg-vermilion-soft u-gap-7" style={{ borderColor: 'var(--vermilion)' }}>
                    <strong className="u-fs-12 u-c-vermilion">
                      Santunan Korban Kecelakaan Tertunda ({unpaidAccidents.length})
                    </strong>
                    {unpaidAccidents.map((acc) => {
                      const cost = acc.totalCasualties * policy.accidentCompensationPerVictim;
                      return (
                        <div
                          className="u-row u-between u-gap-8 u-p-6-8 u-r-10"
                          key={acc.id}
                          style={{ background: '#ffffff', border: '1px solid rgba(200,30,43,0.25)' }}
                        >
                          <div className="u-fs-10-5">
                            <strong>{acc.trainName}</strong> ({acc.totalCasualties} korban · masinis{' '}
                            {acc.driverSurvived ? 'selamat' : 'gugur'})
                          </div>
                          <button
                            type="button"
                            className="game-btn danger u-p-4-9 u-fs-10 u-shrink-0"
                            disabled={game.cash < cost}
                            onClick={() => payAccidentCompensation(acc.id)}
                          >
                            Bayar <PriceTag amount={cost} total size="xs" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {tab === 'staff' && (
            <div className="ws-masonry">
              <div className="game-card highlight">
                <div className="u-row u-between u-gap-6">
                  <span className="u-fs-11 u-fw-800 u-c-muted">
                    KUOTA KRU <PriceTag amount={12_000_000} suffix="per orang" size="xs" />
                  </span>
                  <span
                    className="badge-tag u-bg-emerald-soft u-c-emerald u-fs-9"
                    style={{ border: '1px solid var(--emerald)' }}
                  >
                    AUTO
                  </span>
                </div>
                {roles.map((r) => {
                  const count = game.staff[r.key];
                  const needed = req[r.key];
                  const short = count < needed;
                  return (
                    <div
                      className="u-row u-between u-p-7-9"
                      key={r.key}
                      style={{ background: short ? 'var(--vermilion-soft)' : 'var(--surface)', border: `1px solid ${short ? 'var(--vermilion)' : 'var(--rule-soft)'}` }}
                    >
                      <div>
                        <div className="u-fs-12 u-fw-800">{r.label}</div>
                        <div className="mono u-fs-10" style={{ color: short ? 'var(--vermilion)' : 'var(--muted)' }}>
                          Min {needed}
                        </div>
                      </div>
                      <div className="u-row u-gap-6">
                        <button
                          type="button"
                          className="game-btn u-p-4-9"
                          disabled={count <= needed}
                          onClick={() => adjustStaff(r.key, -1)}
                        >
                          -
                        </button>
                        <span className="mono u-text-center u-fw-800" style={{ minWidth: 22 }}>
                          {count}
                        </span>
                        <button
                          type="button"
                          className="game-btn primary u-p-4-9"
                          disabled={game.cash < 12_000_000}
                          onClick={() => adjustStaff(r.key, 1)}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="game-card">
                <div className="u-row u-between">
                  <span className="u-row u-gap-6 u-fs-12 u-fw-800">
                    <Smile size={14} color={game.staff.morale < 55 ? 'var(--vermilion)' : 'var(--emerald)'} />
                    Moral {game.staff.morale}%
                  </span>
                  <span className="mono u-fs-11 u-c-cobalt u-fw-800">
                    <PriceTag amount={dailyPayroll} total suffix="per hari" size="xs" />
                  </span>
                </div>
                <div className="meter-track">
                  <div
                    className="meter-fill"
                    style={{
                      width: `${game.staff.morale}%`,
                      background: game.staff.morale < 55 ? 'var(--vermilion)' : 'var(--emerald)',
                    }}
                  />
                </div>

                <div>
                  <div className="u-flex u-between u-fs-11">
                    <span>Gaji</span>
                    <strong className="mono">{Math.round(game.staff.salaryMultiplier * 100)}%</strong>
                  </div>
                  <input
                    type="range"
                    className="game-slider"
                    min={0.75}
                    max={1.35}
                    step={0.05}
                    value={game.staff.salaryMultiplier}
                    onChange={(e) =>
                      setSalaryAndTraining(Number(e.target.value), game.staff.trainingLevel)
                    }
                  />
                </div>

                <div>
                  <div className="u-flex u-between u-fs-11">
                    <span>Pelatihan</span>
                    <strong className="mono">Lv.{game.staff.trainingLevel}/5</strong>
                  </div>
                  <input
                    type="range"
                    className="game-slider"
                    min={1}
                    max={5}
                    step={1}
                    value={game.staff.trainingLevel}
                    onChange={(e) =>
                      setSalaryAndTraining(game.staff.salaryMultiplier, Number(e.target.value))
                    }
                  />
                </div>
              </div>

              <div className="game-card u-between u-items-center" style={{ flexDirection: 'row' }}>
                <span className="u-fs-11-5 u-c-muted" style={{ fontWeight: 750 }}>
                  Akumulasi Pendapatan
                </span>
                <span className="mono u-fs-13 u-fw-800 u-c-cobalt">
                  <PriceTag amount={f.lifetimeRevenue} total size="xs" />
                </span>
              </div>

              <button
                type="button"
                className="game-btn danger ws-end-action"
                onClick={() => {
                  if (window.confirm('Reset save dan mulai perusahaan baru?')) {
                    void resetGame();
                  }
                }}
              >
                <RotateCcw size={13} /> Reset Save
              </button>
            </div>
          )}

          {tab === 'dining' && <DiningVendorHub />}
        </div>
    </FullpageWorkspace>
  );
}
