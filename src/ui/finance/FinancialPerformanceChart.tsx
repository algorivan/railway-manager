import { useState } from 'react';
import { sfx } from '../../audio/sfx';
import type { FinanceTimelineRange, FinancialChartPoint } from '../../sim/engine';
import { PriceTag } from '../PriceTag';

export type ChartMetricMode = 'pnl' | 'cash' | 'margin';

function formatAxisRp(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000_000) return `${sign}${(abs / 1_000_000_000_000).toFixed(1)}T`;
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1)}M`;
  if (abs >= 1_000_000) return `${sign}${Math.round(abs / 1_000_000)}jt`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}rb`;
  return '0';
}

export function FinancialPerformanceChart({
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
            {(
              [
                ['7H', '7 hari'],
                ['30H', '30 hari'],
                ['ALL', 'Semua'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={range === id}
                className={`fin-seg-btn ${range === id ? 'active' : ''}`}
                onClick={() => {
                  setSelectedIdx(null);
                  onRangeChange(id);
                }}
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
          <span className="fin-readout-tag">{activePoint.label.replace('*', '')}</span>
          <span>
            Pendapatan <PriceTag amount={activePoint.revenue} total tone="profit" size="xs" />
          </span>
          <span>
            Biaya <PriceTag amount={activePoint.cost} total tone="cost" size="xs" />
          </span>
          <span>
            Laba{' '}
            <strong
              className="mono"
              style={{ color: activePoint.netProfit >= 0 ? 'var(--emerald)' : 'var(--vermilion)' }}
            >
              <PriceTag amount={activePoint.netProfit} signed total size="xs" />
            </strong>
          </span>
          {!routeName && (
            <span>
              Kas <PriceTag amount={activePoint.cash} total tone="cost" size="xs" />
            </span>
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
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="fin-svg"
          role="img"
          aria-label={`Grafik performa ${metric} linimasa ${range}`}
        >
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
          {metric === 'cash' && areaPath && <path d={areaPath} fill="rgba(24, 74, 140, 0.12)" />}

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
                  <rect x={cx + 1} y={costTop} width={barW} height={costH} fill="#c81e2b" opacity={opacity} />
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
            <polyline fill="none" stroke="#005a9c" strokeWidth="2.2" points={lineCoords} />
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
            <span>
              <i style={{ background: '#137347' }} />
              Pendapatan
            </span>
            <span>
              <i style={{ background: '#c81e2b' }} />
              Biaya
            </span>
            <span>
              <i className="u-bg-cobalt" />
              Laba
            </span>
          </>
        ) : metric === 'cash' ? (
          <span>
            <i className="u-bg-cobalt" />
            Saldo Kas
          </span>
        ) : (
          <>
            <span>
              <i style={{ background: '#137347' }} />
              Positif
            </span>
            <span>
              <i style={{ background: '#c81e2b' }} />
              Negatif
            </span>
          </>
        )}
      </div>
    </div>
  );
}
