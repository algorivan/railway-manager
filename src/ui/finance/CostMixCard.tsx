import type { NetworkFinancialAnalysis } from '../../sim/engine';
import { PriceTag } from '../PriceTag';

interface CostMixCardProps {
  analysis: NetworkFinancialAnalysis;
}

/** Porsi biaya harian: energi, TAC, kru, servis, dan prasarana. */
export function CostMixCard({ analysis }: CostMixCardProps) {
  const totalCostDenom = Math.max(1, analysis.estDailyCost - analysis.estDailyLevyCost);
  const netFuelPct = Math.round((analysis.estDailyFuelCost / totalCostDenom) * 100);
  const netElecPct = Math.round((analysis.estDailyElectricityCost / totalCostDenom) * 100);
  const netTacPct = Math.round((analysis.estDailyTacCost / totalCostDenom) * 100);
  const netCrewPct = Math.round((analysis.estDailyCrewCost / totalCostDenom) * 100);
  const netInfraPct = Math.round((analysis.estDailyInfraUpkeepCost / totalCostDenom) * 100);
  const netMaintPct = Math.max(0, 100 - netFuelPct - netElecPct - netTacPct - netCrewPct - netInfraPct);
  const hasLaaCost = analysis.estDailyElectricityCost > 0 || analysis.todayBreakdown.electricity > 0;

  return (
    <div className="game-card u-p-7-10 u-gap-5">
      {analysis.estDailyCost > 0 && (
        <div className="u-flex u-clip u-bg-paper u-r-4" style={{ height: 6 }}>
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
          <div className="u-fw-800">
            <PriceTag amount={analysis.estDailyFuelCost} total size="xs" />
          </div>
        </div>
        {hasLaaCost && (
          <div>
            <span className="u-fw-700" style={{ color: '#0284c7' }}>
              LAA {netElecPct}%
            </span>
            <div className="u-fw-800">
              <PriceTag amount={analysis.estDailyElectricityCost} total size="xs" />
            </div>
          </div>
        )}
        <div>
          <span className="u-c-cobalt u-fw-700">TAC {netTacPct}%</span>
          <div className="u-fw-800">
            <PriceTag amount={analysis.estDailyTacCost} total size="xs" />
          </div>
        </div>
        <div>
          <span className="u-c-teal-ink u-fw-700">KRU {netCrewPct}%</span>
          <div className="u-fw-800">
            <PriceTag amount={analysis.estDailyCrewCost} total size="xs" />
          </div>
        </div>
        <div>
          <span className="u-c-muted u-fw-700">SERVIS {netMaintPct}%</span>
          <div className="u-fw-800">
            <PriceTag amount={analysis.estDailyMaintCost} total size="xs" />
          </div>
        </div>
        <div>
          <span className="u-c-violet u-fw-700">INFRA {netInfraPct}%</span>
          <div className="u-fw-800">
            <PriceTag amount={analysis.estDailyInfraUpkeepCost} total size="xs" />
          </div>
        </div>
      </div>
      {analysis.estDailyLevyCost > 0 && (
        <div className="mono u-fs-9-2 u-c-muted u-fw-700">
          Pungutan negara atas laba, dipotong saat tutup hari:{' '}
          <PriceTag amount={analysis.estDailyLevyCost} total size="xs" /> · hr
        </div>
      )}
      {analysis.infraUpkeep.govSubsidySavings > 0 && (
        <div className="mono u-fs-9-2 u-c-emerald u-fw-700">
          Subsidi Upkeep MoU Pemerintah hemat{' '}
          <PriceTag amount={analysis.infraUpkeep.govSubsidySavings} total size="xs" /> · hr
        </div>
      )}
      {(analysis.infraUpkeep.freightTerminals ?? 0) > 0 && (
        <div className="mono u-fs-9-2 u-c-amber-ink u-fw-700">
          Termasuk Upkeep Terminal Barang:{' '}
          <PriceTag amount={analysis.infraUpkeep.freightTerminals ?? 0} total size="xs" /> · hr
        </div>
      )}
    </div>
  );
}
