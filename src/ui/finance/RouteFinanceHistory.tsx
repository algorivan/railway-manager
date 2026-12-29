import { useState } from 'react';
import { getRouteFinanceDay, type FinanceTimelineRange, type FinancialChartPoint } from '../../sim/engine';
import type { Route } from '../../sim/types';
import { FinancialPerformanceChart } from './FinancialPerformanceChart';

export function RouteFinanceHistory({ route, day }: { route: Route; day: number }) {
  const [range, setRange] = useState<FinanceTimelineRange>('7H');
  const days = range === '7H' ? 7 : range === '30H' ? 30 : Infinity;
  const series = [
    ...(route.dailyFinance ?? []).filter((point) => point.day > day - days),
    getRouteFinanceDay(route, day),
  ];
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
