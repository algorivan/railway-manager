import { getFinancialPolicy, getFinancialPolicyTrustMultiplier } from '../../sim/opsSystems';
import type { GameState, FinanceLedger } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { PriceTag } from '../PriceTag';

interface PolicyTabProps {
  game: GameState;
  f: FinanceLedger;
}

/** Tab Kebijakan: kompensasi keterlambatan, refund, dan santunan. */
export function PolicyTab({ game, f }: PolicyTabProps) {
  const updateFinancialPolicy = useGameStore((s) => s.updateFinancialPolicy);
  const payAccidentCompensation = useGameStore((s) => s.payAccidentCompensation);
  const policy = getFinancialPolicy(game);
  const trustMult = getFinancialPolicyTrustMultiplier(policy);
  const unpaidAccidents = (game.accidentIncidents ?? []).filter((a) => !a.compensationPaid);
  return (
    <div className="ws-masonry">
      <div className="game-card highlight u-gap-6">
        <div className="u-row u-between">
          <strong className="u-fs-12-5 u-c-cobalt">Kebijakan Kompensasi Delay &amp; Refund</strong>
          <span
            className="mono badge-tag"
            style={{
              background: trustMult >= 1 ? 'var(--emerald-soft)' : 'var(--rail-orange-soft)',
              color: trustMult >= 1 ? 'var(--emerald)' : '#b45309',
            }}
          >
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
            <span>
              Delay {policy.delaySnackMinHours}–{policy.delayMealMinHours} jam (Snack &amp; Air Minum)
            </span>
            <strong className="mono">Rp {policy.delaySnackCostPerPax.toLocaleString('id-ID')}/pnp</strong>
          </div>
          <input
            type="range"
            className="game-slider"
            min={10_000}
            max={60_000}
            step={5_000}
            value={policy.delaySnackCostPerPax}
            onChange={(e) => updateFinancialPolicy({ delaySnackCostPerPax: Number(e.target.value) })}
          />
        </div>

        <div>
          <div className="u-flex u-between u-fs-11">
            <span>
              Delay {policy.delayMealMinHours}–{policy.delayFullRefundMinHours} jam (Makan Berat)
            </span>
            <strong className="mono">Rp {policy.delayMealCostPerPax.toLocaleString('id-ID')}/pnp</strong>
          </div>
          <input
            type="range"
            className="game-slider"
            min={35_000}
            max={150_000}
            step={5_000}
            value={policy.delayMealCostPerPax}
            onChange={(e) => updateFinancialPolicy({ delayMealCostPerPax: Number(e.target.value) })}
          />
        </div>

        <div className="u-row u-between u-fs-11">
          <span>Delay &gt;{policy.delayFullRefundMinHours} jam: Pengembalian Tiket Penuh (100%)</span>
          <button
            type="button"
            className={`game-btn ${policy.delayFullRefundEnabled ? 'success' : ''} u-p-4-10 u-fs-10`}
            onClick={() => updateFinancialPolicy({ delayFullRefundEnabled: !policy.delayFullRefundEnabled })}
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
            onChange={(e) => updateFinancialPolicy({ accidentCompensationPerVictim: Number(e.target.value) })}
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
}
