import { describe, expect, it, vi } from 'vitest';
import { executeAiAction, type AiActionExecutorStore } from './aiActions';
import { buildAiGameSnapshot, buildQuickPromptSuggestions } from './aiContext';
import { createNewGame } from './engine';
import { SEPUR_AI_HANDBOOK_MARKDOWN } from './aiHandbook';

function makeGame() {
  return createNewGame(
    {
      name: 'PT Sepur Nusantara',
      code: 'PSN',
      primaryColor: '#184a8c',
      accentColor: '#d9381e',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    0
  );
}

describe('AI Context Snapshot, Handbook & Action Bridge', () => {
  it('loads the dedicated SEPUR_AI_HANDBOOK markdown with core guardrails & mechanics', () => {
    expect(SEPUR_AI_HANDBOOK_MARKDOWN).toContain('INDONESIA RAILWAY MANAGER');
    expect(SEPUR_AI_HANDBOOK_MARKDOWN).toContain('refused_off_topic');
    expect(SEPUR_AI_HANDBOOK_MARKDOWN).toContain('BOPO');
    expect(SEPUR_AI_HANDBOOK_MARKDOWN).toContain('Balai Yasa');
  });

  it('produces a compact, structured AI-readable snapshot with alerts and KPIs', () => {
    const game = makeGame();
    game.fuel.currentLiters = 50; // trigger critical low fuel alert
    game.cash = -500_000_000; // trigger negative cash alert

    const snapshot = buildAiGameSnapshot(game, {
      activePanel: 'depot',
      selectedTrainId: null,
      selectedStationId: null,
      selectedSegmentId: null,
    });

    expect(snapshot.meta.companyName).toBe('PT Sepur Nusantara');
    expect(snapshot.uiFocus.activePanel).toBe('depot');
    expect(snapshot.kpis.cashRp).toBe(-500_000_000);
    expect(snapshot.kpis.fuel.currentL).toBe(50);
    expect(snapshot.alerts.some((a) => a.kind === 'cash' && a.severity === 'critical')).toBe(true);
    expect(snapshot.alerts.some((a) => a.kind === 'fuel')).toBe(true);
    expect(snapshot.catalogHints.unlockedBalaiYasa.length).toBeGreaterThanOrEqual(1);

    // Ensure serialized JSON stays compact for LLM token budget
    const serialized = JSON.stringify(snapshot);
    expect(serialized.length).toBeLessThan(12_000);
  });

  it('builds contextual quick prompt suggestions', () => {
    const game = makeGame();
    game.fuel.currentLiters = 100;
    const prompts = buildQuickPromptSuggestions(game);
    expect(prompts.length).toBeGreaterThanOrEqual(2);
    expect(prompts.some((p) => p.id === 'q_fuel')).toBe(true);
  });

  it('executes allowed navigation actions on the store safely', () => {
    const game = makeGame();
    const unlockedStation = Object.values(game.stations).find((s) => s.unlocked)!;

    const mockStore: AiActionExecutorStore = {
      game,
      setActivePanel: vi.fn(),
      setSelectedTrainId: vi.fn(),
      setSelectedStationId: vi.fn(),
      setFollowTrainId: vi.fn(),
      focusMapLocation: vi.fn(),
      openFleetTrainDetail: vi.fn(),
      openDepotHub: vi.fn(),
      openRoutePanelTab: vi.fn(),
      openFinanceBankTab: vi.fn(),
      openGuidebook: vi.fn(),
      setDialogueMinimized: vi.fn(),
    };

    expect(
      executeAiAction(
        { type: 'focus_station', stationId: unlockedStation.id, label: 'Cek Stasiun' },
        mockStore
      )
    ).toBe(true);
    expect(mockStore.setSelectedStationId).toHaveBeenCalledWith(unlockedStation.id);
    expect(mockStore.focusMapLocation).toHaveBeenCalledWith(
      unlockedStation.lat,
      unlockedStation.lng,
      1.35
    );
    expect(mockStore.setDialogueMinimized).toHaveBeenCalledWith(true);

    expect(
      executeAiAction({ type: 'open_depot_tab', tab: 'maintenance', label: 'Buka Maint' }, mockStore)
    ).toBe(true);
    expect(mockStore.openDepotHub).toHaveBeenCalledWith('maintenance');
  });
});
