import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Landmark, Users, UtensilsCrossed, Wallet } from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  buildFinancialPerformanceSeries,
  computeNetworkFinancialAnalysis,
  ensureBankingState,
  type FinanceTimelineRange,
} from '../sim/engine';
import type { LoanProductId } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { DiningVendorHub } from './DiningRestorasiPanel';
import { FullpageWorkspace } from './FullpageWorkspace';
import { InfoGuideButton } from './GuidebookPanel';
import { PriceTag } from './PriceTag';
import type { ChartMetricMode } from './finance/FinancialPerformanceChart';
import { FinanceTab } from './finance/FinanceTab';
import { BankTab } from './finance/BankTab';
import { PolicyTab } from './finance/PolicyTab';
import { StaffTab } from './finance/StaffTab';

export function StaffFinancePanel() {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const staffInitialTab = useGameStore((s) => s.staffInitialTab);
  const clearStaffInitialState = useGameStore((s) => s.clearStaffInitialState);

  const [tab, setTab] = useState<'finance' | 'bank' | 'policy' | 'staff' | 'dining'>(
    () => staffInitialTab ?? 'finance',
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
  const [sortBy, setSortBy] = useState<'profit_desc' | 'profit_asc' | 'cost_desc' | 'margin_desc'>(
    'profit_desc',
  );
  const [expandedRouteId, setExpandedRouteId] = useState<string | null>(null);

  const financeKey = game
    ? `${Math.floor(game.simTimeSec / 10)}_${Math.round(game.cash)}_${Math.round(game.finance.todayTicketRevenue + game.finance.todayDiningRevenue + (game.finance.todayFreightRevenue ?? 0))}_${Math.round(game.finance.todayFuelSpend + game.finance.todayMaintenanceCost + (game.finance.todayCompensationCost ?? 0))}_${game.finance.dailyHistory?.length ?? 0}_${Object.keys(game.routes).length}_${Object.keys(game.trainsets).length}_${game.staff.masinis}_${game.staff.kondektur}_${game.staff.teknisi}_${game.staff.stasiun}_${game.banking?.loans.length ?? 0}_${game.financialPolicy?.delaySnackMinHours ?? ''}_${game.financialPolicy?.cancelRefundPct ?? ''}`
    : '';
  const analysis = useMemo(
    () => (game ? computeNetworkFinancialAnalysis(game) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [financeKey],
  );
  const series = useMemo(
    () => (game ? buildFinancialPerformanceSeries(game, timelineRange) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [financeKey, timelineRange],
  );

  if (!game || !analysis || !series) return null;
  const f = game.finance;
  const bankingState = ensureBankingState(game);

  return (
    <FullpageWorkspace
      label="Halaman Keuangan dan SDM"
      icon={<Wallet size={16} />}
      title="Keuangan & SDM"
      info={<InfoGuideButton topic="economy" title="Panduan Keuangan & Kredit" />}
      metrics={<PriceTag amount={game.cash} prefix="Kas" total tone={game.cash < 0 ? 'cost' : 'price'} />}
      tabs={
        <>
          <button type="button" className="tab-btn" onClick={() => setActivePanel('commuter')}>
            KRL
          </button>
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
          <FinanceTab
            game={game}
            timelineRange={timelineRange}
            setTimelineRange={setTimelineRange}
            chartMetric={chartMetric}
            setChartMetric={setChartMetric}
            search={search}
            setSearch={setSearch}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            sortBy={sortBy}
            setSortBy={setSortBy}
            expandedRouteId={expandedRouteId}
            setExpandedRouteId={setExpandedRouteId}
            analysis={analysis}
            series={series}
          />
        )}

        {tab === 'bank' && (
          <BankTab
            game={game}
            selectedLoanAmt={selectedLoanAmt}
            setSelectedLoanAmt={setSelectedLoanAmt}
            bankingState={bankingState}
            analysis={analysis}
          />
        )}

        {tab === 'policy' && <PolicyTab game={game} f={f} />}

        {tab === 'staff' && <StaffTab game={game} f={f} />}

        {tab === 'dining' && <DiningVendorHub />}
      </div>
    </FullpageWorkspace>
  );
}
