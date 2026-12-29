import { ChevronDown, ChevronUp, Map, TrendingDown, TrendingUp } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import type { RouteFinancialReport } from '../../sim/engine';
import { useGameStore } from '../../store/useGameStore';
import { PriceTag } from '../PriceTag';
import { RouteFinanceHistory } from './RouteFinanceHistory';
import type { Dispatch, SetStateAction } from 'react';
import type { GameState } from '../../sim/types';

interface RouteProfitListProps {
  game: GameState;
  expandedRouteId: string | null;
  setExpandedRouteId: Dispatch<SetStateAction<string | null>>;
  filteredRoutes: RouteFinancialReport[];
}

/** Laba rugi tiap relasi, dengan rincian yang bisa dibuka. */
export function RouteProfitList({
  game,
  expandedRouteId,
  setExpandedRouteId,
  filteredRoutes,
}: RouteProfitListProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const statusStyle = (st: RouteFinancialReport['profitStatus']) => {
    if (st === 'untung') return { bg: 'var(--emerald)', label: 'UNTUNG' };
    if (st === 'tipis') return { bg: 'var(--amber)', label: 'TIPIS' };
    if (st === 'rugi') return { bg: 'var(--vermilion)', label: 'RUGI' };
    return { bg: 'var(--muted)', label: '—' };
  };

  return filteredRoutes.map((r) => {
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
              <span className="u-truncate u-fs-13 u-fw-600">{r.routeName}</span>
              <span className="mono u-fs-10-5 u-fw-600 u-c-cobalt">{r.corridorCode}</span>
              <span className="badge-tag mono u-c-white u-fs-9 u-p-2-7" style={{ background: st.bg }}>
                {st.label}
                {r.profitStatus !== 'nonaktif' ? ` ${r.marginPct >= 0 ? '+' : ''}${r.marginPct}%` : ''}
              </span>
            </div>
            <div className="u-row u-fs-10-5 u-c-muted u-mt-2 u-gap-8 u-wrap">
              <span>
                {r.assignedTrainCount} KA · {r.tripsPerDay}× PP
              </span>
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
                {r.profitStatus === 'nonaktif' ? (
                  '—'
                ) : (
                  <PriceTag amount={r.estDailyProfit} signed total plain />
                )}
              </div>
              <div className="mono u-fs-8-5 u-c-muted">LF {r.loadFactorPct}%</div>
            </div>
            <span className="u-iflex u-c-muted u-items-center">
              {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </span>
          </div>
        </div>

        {isExpanded && (
          <div className="u-col u-gap-7" style={{ borderTop: '1px solid var(--rule-soft)', paddingTop: 8 }}>
            {r.estDailyTotalCost > 0 && (
              <div className="u-flex u-clip u-bg-paper" style={{ height: 6 }}>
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

            <div className="u-flex u-p-7-10 u-r-12 u-bg-surface-alt u-between u-wrap u-gap-6 u-fs-10-5 u-c-muted">
              <span>
                Total Pendapatan <PriceTag amount={r.lifetimeRevenue} total tone="cost" size="xs" />
              </span>
              <span className="mono">{r.lifetimePassengers.toLocaleString('id-ID')} pax</span>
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
  });
}
