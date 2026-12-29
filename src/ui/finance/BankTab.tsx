import { AlertTriangle, Building2, Landmark } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import {
  LOAN_PRODUCTS,
  type NetworkFinancialAnalysis,
  getEarlyRepaymentCost,
  quoteLoanProduct,
} from '../../sim/engine';
import type { GameState, BankingState, LoanProductId } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { PriceTag } from '../PriceTag';
import type { Dispatch, SetStateAction } from 'react';

interface BankTabProps {
  game: GameState;
  selectedLoanAmt: Partial<Record<LoanProductId, number>>;
  setSelectedLoanAmt: Dispatch<SetStateAction<Partial<Record<LoanProductId, number>>>>;
  bankingState: BankingState;
  analysis: NetworkFinancialAnalysis;
}

/** Tab Bank: profil kredit, pinjaman aktif, dan produk pinjaman. */
export function BankTab({ game, selectedLoanAmt, setSelectedLoanAmt, bankingState, analysis }: BankTabProps) {
  const takeLoan = useGameStore((s) => s.takeLoan);
  const repayLoanEarly = useGameStore((s) => s.repayLoanEarly);
  const credit = analysis.creditProfile;

  return (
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
                    Cicilan <PriceTag amount={dayInstallment} total suffix="per hari" size="xs" /> Bunga{' '}
                    <PriceTag amount={dayInterest} total size="xs" />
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
                    style={{
                      background: prod.id === 'talangan_darurat' ? '#fee2e2' : 'var(--cobalt-soft)',
                      color: prod.id === 'talangan_darurat' ? 'var(--vermilion)' : 'var(--cobalt)',
                    }}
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
                  Cicilan awal <PriceTag amount={quote.day1InstallmentRp} total size="xs" /> · Bunga ~
                  {quote.estEffectiveTotalPct}%
                </span>
              </div>

              <button
                type="button"
                className={`game-btn ${quote.ok ? 'primary' : ''}`}
                disabled={!quote.ok}
                onClick={() => takeLoan(prod.id, chosenAmt)}
              >
                <Building2 size={13} />
                {quote.ok ? (
                  <>
                    Ajukan <PriceTag amount={chosenAmt} total size="xs" />
                  </>
                ) : (
                  quote.reason
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
