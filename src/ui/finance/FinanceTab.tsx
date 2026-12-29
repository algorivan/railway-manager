import type {
  FinanceTimelineRange,
  NetworkFinancialAnalysis,
  FinancialPerformanceSeries,
} from '../../sim/engine';
import { PriceTag } from '../PriceTag';
import { type ChartMetricMode, FinancialPerformanceChart } from './FinancialPerformanceChart';
import type { Dispatch, SetStateAction } from 'react';
import type { GameState } from '../../sim/types';
import { CostMixCard } from './CostMixCard';
import { RevenueSourceCard } from './RevenueSourceCard';
import { RouteProfitFilters } from './RouteProfitFilters';
import { RouteProfitList } from './RouteProfitList';

interface FinanceTabProps {
  game: GameState;
  timelineRange: FinanceTimelineRange;
  setTimelineRange: Dispatch<SetStateAction<FinanceTimelineRange>>;
  chartMetric: ChartMetricMode;
  setChartMetric: Dispatch<SetStateAction<ChartMetricMode>>;
  search: string;
  setSearch: Dispatch<SetStateAction<string>>;
  statusFilter: 'all' | 'untung' | 'tipis' | 'rugi' | 'nonaktif';
  setStatusFilter: Dispatch<SetStateAction<'all' | 'untung' | 'tipis' | 'rugi' | 'nonaktif'>>;
  sortBy: 'profit_desc' | 'profit_asc' | 'cost_desc' | 'margin_desc';
  setSortBy: Dispatch<SetStateAction<'profit_desc' | 'profit_asc' | 'cost_desc' | 'margin_desc'>>;
  expandedRouteId: string | null;
  setExpandedRouteId: Dispatch<SetStateAction<string | null>>;
  analysis: NetworkFinancialAnalysis;
  series: FinancialPerformanceSeries;
}

/** Tab Keuangan: ringkasan, grafik, porsi biaya, dan laba per relasi. */
export function FinanceTab({
  game,
  timelineRange,
  setTimelineRange,
  chartMetric,
  setChartMetric,
  search,
  setSearch,
  statusFilter,
  setStatusFilter,
  sortBy,
  setSortBy,
  expandedRouteId,
  setExpandedRouteId,
  analysis,
  series,
}: FinanceTabProps) {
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

  return (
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
          <CostMixCard analysis={analysis} />

          {/* Compact Revenue Source Breakdown including KA Barang */}
          <RevenueSourceCard game={game} analysis={analysis} />

          {analysis.todayBreakdown.electricity > 0 && (
            <div className="game-card">
              Listrik KRL · <PriceTag amount={analysis.todayBreakdown.electricity} total size="xs" />
            </div>
          )}
        </div>
      </div>
      {/* Search, Filter & Sort Controls */}
      {analysis.routes.length > 0 && (
        <RouteProfitFilters
          search={search}
          setSearch={setSearch}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          sortBy={sortBy}
          setSortBy={setSortBy}
          analysis={analysis}
        />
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
        <RouteProfitList
          game={game}
          expandedRouteId={expandedRouteId}
          setExpandedRouteId={setExpandedRouteId}
          filteredRoutes={filteredRoutes}
        />
      )}
    </div>
  );
}
