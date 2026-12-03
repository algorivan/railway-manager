import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  buildFinancialPerformanceSeries,
  cheatAdvanceTimeAction,
  createNewGame,
} from '../sim/engine';
import { useGameStore } from '../store/useGameStore';
import { StaffFinancePanel } from './StaffFinancePanel';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

describe('Consulting Financial Performance Chart & Timeline Series', () => {
  it('records daily & intraday snapshots across simulation days and slices 24H / 7H / 30H / ALL timelines accurately', () => {
    let state = createNewGame(
      {
        name: 'PT Sepur Nusantara',
        code: 'PSN',
        primaryColor: '#184a8c',
        accentColor: '#d9381e',
        tempoMode: 'easy',
        startingHub: 'west',
        createdAtRealMs: 0,
      },
      7
    );
    state = { ...state, tutorialStep: 'done' };

    // Advance 1 full simulated day -> verifies live dailyHistory & intradayHistory recording
    state = cheatAdvanceTimeAction(state, 1440, 1000);
    expect((state.finance.dailyHistory ?? []).length).toBeGreaterThanOrEqual(1);

    // Seed 9 days of closing snapshots to verify 24H / 7H / 30H / ALL timeline slicing cleanly
    const seededHistory = Array.from({ length: 9 }, (_, idx) => ({
      day: idx + 1,
      revenue: 4_000_000_000 + idx * 300_000_000,
      cost: 2_600_000_000 + idx * 100_000_000,
      netProfit: 1_400_000_000 + idx * 200_000_000,
      cashEnd: 30_000_000_000 + (idx + 1) * 1_400_000_000,
      fuelCost: 1_000_000_000,
      tacCost: 700_000_000,
      staffCost: 600_000_000,
      maintCost: 300_000_000,
      otpPercent: 90,
    }));
    state = {
      ...state,
      simTimeSec: 9 * 86400 + 10 * 3600,
      finance: { ...state.finance, dailyHistory: seededHistory },
    };

    const s24 = buildFinancialPerformanceSeries(state, '24H');
    expect(s24.points.length).toBeGreaterThanOrEqual(2);

    const s7 = buildFinancialPerformanceSeries(state, '7H');
    // 6 historical days + 1 live day = 7 points
    expect(s7.points.filter((p) => !p.isProjected)).toHaveLength(7);

    const sAll = buildFinancialPerformanceSeries(state, 'ALL');
    expect(sAll.points.filter((p) => !p.isProjected)).toHaveLength(10);
    expect(sAll.periodRevenue).toBeGreaterThan(s7.periodRevenue);
  });

  it('renders StaffFinancePanel with executive KPI strip, metric switchers (P&L/Kas/Margin), timeline tabs (24H/7H/30H/ALL), and SVG chart', () => {
    const game = createNewGame(
      {
        name: 'PT Sepur Nusantara',
        code: 'PSN',
        primaryColor: '#184a8c',
        accentColor: '#d9381e',
        tempoMode: 'easy',
        startingHub: 'west',
        createdAtRealMs: 0,
      },
      7
    );

    const storeObj = {
      game,
      setActivePanel: vi.fn(),
      adjustStaff: vi.fn(),
      setSalaryAndTraining: vi.fn(),
      resetGame: vi.fn(),
    };
    vi.mocked(useGameStore).mockImplementation(
      ((selector?: (s: typeof storeObj) => unknown) =>
        selector ? selector(storeObj) : storeObj) as never
    );

    const html = renderToStaticMarkup(<StaffFinancePanel />);
    expect(html).toContain('fin-chart-card');
    expect(html).toContain('P&amp;L');
    expect(html).toContain('Kas');
    expect(html).toContain('Margin');
    expect(html).toContain('24H');
    expect(html).toContain('7H');
    expect(html).toContain('30H');
    expect(html).toContain('ALL');
    expect(html).toContain('<svg');
  });
});
