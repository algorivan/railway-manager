import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { getRecommendedFares } from '../sim/economy';
import {
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
} from '../sim/engine';
import type { GameState } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { SaveSlotsPanel } from '../ui/SaveSlotsPanel';
import {
  DEFAULT_NOTIFICATION_PREFS,
  PERSUASIVE_ID_BASE,
  buildPersuasiveNotificationPlan,
  detectImportantGameNotifications,
  isInQuietHours,
  shiftOutOfQuietHours,
  type NotificationPreferences,
} from './androidNotifications';

vi.mock('../store/useGameStore', () => ({
  useGameStore: vi.fn(),
}));

function makeTestGame(): GameState {
  let g = createNewGame(
    {
      name: 'PT Sepur Andalas',
      code: 'SA',
      primaryColor: '#005A9C',
      accentColor: '#F37021',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 1_700_000_000_000,
    },
    1_700_000_000_000,
    77
  );
  g = { ...g, cash: 80_000_000_000, tutorialStep: 'done' };
  g = buyFuelAction(g, 20_000);
  g = buyTrainsetAction(g, {
    name: 'KA Nusantara 01',
    livery: 'modern',
    locoSpecId: 'CC201',
    carriageSpecIds: ['K3_STD', 'K1_EXEC', 'P_POWER'],
  });
  g = createRouteAction(g, {
    name: 'KA Parahyangan',
    fromId: 'GMR',
    toId: 'BD',
    fares: getRecommendedFares(175),
  });
  const tid = Object.keys(g.trainsets)[0];
  const rid = Object.keys(g.routes)[0];
  g = assignTrainsetToRouteAction(g, tid, rid, 'origin', 'manual', undefined, true);
  return g;
}

describe('Android Local Notifications — Important Events & Regular Persuasive Scheduler', () => {
  it('enforces quiet hours (22:00–07:00) and shifts scheduled reminders cleanly to 07:15 next morning', () => {
    const lateNight = new Date(2026, 5, 10, 23, 30, 0, 0);
    const earlyMorning = new Date(2026, 5, 11, 3, 15, 0, 0);
    const daytime = new Date(2026, 5, 10, 14, 0, 0, 0);

    expect(isInQuietHours(lateNight, 22, 7)).toBe(true);
    expect(isInQuietHours(earlyMorning, 22, 7)).toBe(true);
    expect(isInQuietHours(daytime, 22, 7)).toBe(false);

    const shiftedLate = shiftOutOfQuietHours(lateNight, 22, 7);
    expect(shiftedLate.getDate()).toBe(11);
    expect(shiftedLate.getHours()).toBe(7);
    expect(shiftedLate.getMinutes()).toBe(15);

    const shiftedEarly = shiftOutOfQuietHours(earlyMorning, 22, 7);
    expect(shiftedEarly.getDate()).toBe(11);
    expect(shiftedEarly.getHours()).toBe(7);
    expect(shiftedEarly.getMinutes()).toBe(15);

    const unchangedDay = shiftOutOfQuietHours(daytime, 22, 7);
    expect(unchangedDay.getTime()).toBe(daytime.getTime());
  });

  it('detects important operational transitions (BLB, fuel empty/critical, cash deficit, scenario, daily settlement) with cooldown dedup', () => {
    const prev = makeTestGame();
    const tid = Object.keys(prev.trainsets)[0];
    const nowMs = 1_700_100_000_000;

    const next: GameState = {
      ...prev,
      cash: -250_000_000,
      activeScenarioId: 'SC11_Mudik',
      lastDailySettlementDay: prev.lastDailySettlementDay + 1,
      trainsets: {
        ...prev.trainsets,
        [tid]: {
          ...prev.trainsets[tid],
          status: 'breakdown',
          blbSummary: 'Lokomotif mogok di lintas Purwakarta',
        },
      },
      fuel: {
        ...prev.fuel,
        currentLiters: prev.fuel.maxCapacityLiters * 0.1,
      },
    };

    const cooldowns: Record<string, number> = {};
    const events = detectImportantGameNotifications(prev, next, nowMs, cooldowns);
    const keys = events.map((e) => e.dedupKey);

    expect(keys).toContain(`blb_${tid}`);
    expect(keys).toContain('fuel_low');
    expect(keys).toContain('cash_deficit');
    expect(keys).toContain('scenario_SC11_Mudik');
    expect(keys).toContain(`daily_${next.lastDailySettlementDay}`);

    const blbEv = events.find((e) => e.dedupKey === `blb_${tid}`)!;
    expect(blbEv.channelId).toBe('sepur_critical');
    expect(blbEv.bypassQuietHours).toBe(true);
    expect(blbEv.deepLink).toEqual({ kind: 'train', trainId: tid });

    // Cooldown prevents spamming the exact same alert 1 minute later
    for (const ev of events) cooldowns[ev.dedupKey] = nowMs;
    const repeatEvents = detectImportantGameNotifications(prev, next, nowMs + 60_000, cooldowns);
    expect(repeatEvents).toHaveLength(0);
  });

  it('builds a regular 7-day persuasive notification plan honoring cadence, quiet hours, and live game context', () => {
    const g = makeTestGame();
    const morningNow = new Date(2026, 5, 10, 9, 0, 0, 0).getTime();

    const gentlePrefs: NotificationPreferences = { ...DEFAULT_NOTIFICATION_PREFS, cadence: 'gentle' };
    const balancedPrefs: NotificationPreferences = { ...DEFAULT_NOTIFICATION_PREFS, cadence: 'balanced' };
    const activePrefs: NotificationPreferences = { ...DEFAULT_NOTIFICATION_PREFS, cadence: 'active' };

    const gentlePlan = buildPersuasiveNotificationPlan(g, gentlePrefs, morningNow, 7);
    const balancedPlan = buildPersuasiveNotificationPlan(g, balancedPrefs, morningNow, 7);
    const activePlan = buildPersuasiveNotificationPlan(g, activePrefs, morningNow, 7);

    // Higher cadence schedules strictly more regular reminders across 7 days
    expect(gentlePlan.length).toBeGreaterThanOrEqual(7);
    expect(balancedPlan.length).toBeGreaterThan(gentlePlan.length);
    expect(activePlan.length).toBeGreaterThan(balancedPlan.length);

    // Every single scheduled persuasive notification stays outside quiet hours (22:00–07:00)
    for (const item of activePlan) {
      expect(isInQuietHours(item.at, activePrefs.quietHoursStart, activePrefs.quietHoursEnd)).toBe(false);
      expect(item.at.getTime()).toBeGreaterThanOrEqual(morningNow + 60 * 60_000);
      expect(item.channelId).toBe('sepur_persuasive');
    }

    // Contextual catch-up (ID 20000) adapts when depot solar is low (<= 35%)
    const lowFuelGame: GameState = {
      ...g,
      fuel: { ...g.fuel, currentLiters: g.fuel.maxCapacityLiters * 0.2 },
    };
    const lowFuelPlan = buildPersuasiveNotificationPlan(lowFuelGame, balancedPrefs, morningNow, 3);
    const catchup = lowFuelPlan.find((p) => p.id === PERSUASIVE_ID_BASE)!;
    expect(catchup).toBeDefined();
    expect(catchup.category).toBe('persuasive_catchup_fuel');
    expect(catchup.deepLink).toEqual({ kind: 'panel', panel: 'depot' });

    // Disabled persuasiveReminders returns empty schedule
    expect(
      buildPersuasiveNotificationPlan(g, { ...balancedPrefs, persuasiveReminders: false }, morningNow, 7)
    ).toHaveLength(0);
  });

  it('renders Android notification settings controls inside SaveSlotsPanel', () => {
    const g = makeTestGame();
    const store = {
      game: g,
      saveSlots: { slot_1: null, slot_2: null, slot_3: null, slot_4: null },
      activeSaveSlotId: 'slot_1',
      setActivePanel: vi.fn(),
      refreshSaveSlots: vi.fn(),
      saveToSlot: vi.fn(),
      loadSaveSlot: vi.fn(),
      deleteSlot: vi.fn(),
      returnToMainMenu: vi.fn(),
      cloudUser: null,
      cloudSlots: { slot_1: null, slot_2: null, slot_3: null, slot_4: null },
      cloudSyncStatus: 'idle',
      cloudError: null,
      signInWithGoogle: vi.fn(),
      signOutCloud: vi.fn(),
      syncAllSlotsWithCloud: vi.fn(),
      uploadSlotToCloud: vi.fn(),
      downloadSlotFromCloud: vi.fn(),
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(store));

    const html = renderToStaticMarkup(<SaveSlotsPanel />);
    expect(html).toContain('Notifikasi Android');
    expect(html).toContain('Event Penting (BLB · BBM · MoU)');
    expect(html).toContain('Ajakan Berkala');
    expect(html).toContain('2×/hari');
    expect(html).toContain('Hening 22:00–07:00');
  });
});
