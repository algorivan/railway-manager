import type { NetworkFinancialAnalysis } from '../../sim/engine';
import { PriceTag } from '../PriceTag';
import type { GameState } from '../../sim/types';

interface RevenueSourceCardProps {
  game: GameState;
  analysis: NetworkFinancialAnalysis;
}

/** Rincian sumber pendapatan hari ini. */
export function RevenueSourceCard({ game, analysis }: RevenueSourceCardProps) {
  return (
    <div className="game-card u-p-7-10 u-gap-5">
      <div className="u-row u-between">
        <span className="u-fs-10 u-fw-800 u-c-ink">SUMBER PENDAPATAN HARI INI</span>
        {(game.finance.lifetimeCargoTons ?? 0) > 0 && (
          <span className="mono u-fs-9-5 u-c-amber-ink u-fw-700">
            Total Kargo: {(game.finance.lifetimeCargoTons ?? 0).toLocaleString('id-ID')} ton
          </span>
        )}
      </div>
      <div className="mono u-grid u-gap-4" style={{ gridTemplateColumns: 'repeat(4, 1fr)', fontSize: 9.4 }}>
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
            <PriceTag
              amount={analysis.todayBreakdown.pso + analysis.todayBreakdown.govSubsidy}
              total
              size="xs"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
