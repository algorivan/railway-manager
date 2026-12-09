import type { GameState } from './types';

export type AiAllowedPanel =
  | 'fleet'
  | 'routes'
  | 'timetable'
  | 'depot'
  | 'staff'
  | 'research'
  | 'missions'
  | 'reputation';

export type AiAllowedDepotTab = 'maintenance' | 'depo' | 'balai_yasa' | 'inventory';
export type AiAllowedRouteTab = 'routes' | 'timetable' | 'new' | 'network';
export type AiAllowedGuidebookTopic =
  | 'maintenance'
  | 'depo_by'
  | 'platforms'
  | 'rescue'
  | 'ops'
  | 'rd'
  | 'economy';

export type AiAction =
  | { type: 'focus_train'; trainId: string; label: string }
  | { type: 'focus_station'; stationId: string; label: string }
  | { type: 'open_fleet_train'; trainId: string; label: string }
  | { type: 'open_panel'; panel: AiAllowedPanel; label: string }
  | { type: 'open_depot_tab'; tab: AiAllowedDepotTab; label: string }
  | { type: 'open_route_tab'; tab: AiAllowedRouteTab; label: string }
  | { type: 'open_finance_bank'; label: string }
  | { type: 'open_guidebook'; topic: AiAllowedGuidebookTopic; label: string };

export interface AiActionExecutorStore {
  game: GameState | null;
  setActivePanel: (panel: AiAllowedPanel | 'guidebook' | null) => void;
  setSelectedTrainId: (id: string | null) => void;
  setSelectedStationId: (id: string | null) => void;
  setFollowTrainId: (id: string | null) => void;
  focusMapLocation: (lat: number, lng: number, scale?: number) => void;
  openFleetTrainDetail: (trainId: string) => void;
  openDepotHub: (tab?: AiAllowedDepotTab, targetId?: string | null) => void;
  openRoutePanelTab: (tab: AiAllowedRouteTab) => void;
  openFinanceBankTab: () => void;
  openGuidebook: (topic?: AiAllowedGuidebookTopic) => void;
  setDialogueMinimized: (minimized: boolean) => void;
}

const VALID_PANELS = new Set<AiAllowedPanel>([
  'fleet',
  'routes',
  'timetable',
  'depot',
  'staff',
  'research',
  'missions',
  'reputation',
]);

const VALID_DEPOT_TABS = new Set<AiAllowedDepotTab>([
  'maintenance',
  'depo',
  'balai_yasa',
  'inventory',
]);

const VALID_ROUTE_TABS = new Set<AiAllowedRouteTab>(['routes', 'timetable', 'new', 'network']);

const VALID_GUIDEBOOK_TOPICS = new Set<AiAllowedGuidebookTopic>([
  'maintenance',
  'depo_by',
  'platforms',
  'rescue',
  'ops',
  'rd',
  'economy',
]);

function cleanLabel(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.length > 34 ? `${cleaned.slice(0, 33).trimEnd()}…` : cleaned;
}

/**
 * Validates raw actions emitted by the LLM against the strict allowlist
 * AND verifies referenced train/station IDs actually exist in the active GameState.
 */
export function validateAiActions(
  rawActions: unknown,
  game: GameState,
  maxActions = 3
): AiAction[] {
  if (!Array.isArray(rawActions)) return [];
  const valid: AiAction[] = [];
  const seenKeys = new Set<string>();

  for (const entry of rawActions) {
    if (valid.length >= maxActions) break;
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const type = obj.type;

    if (type === 'focus_train' && typeof obj.trainId === 'string') {
      const train = game.trainsets[obj.trainId];
      if (!train) continue;
      const key = `focus_train:${train.id}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      valid.push({
        type: 'focus_train',
        trainId: train.id,
        label: cleanLabel(obj.label, `Cek ${train.name}`),
      });
    } else if (type === 'open_fleet_train' && typeof obj.trainId === 'string') {
      const train = game.trainsets[obj.trainId];
      if (!train) continue;
      const key = `open_fleet_train:${train.id}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      valid.push({
        type: 'open_fleet_train',
        trainId: train.id,
        label: cleanLabel(obj.label, `Detail ${train.name}`),
      });
    } else if (type === 'focus_station' && typeof obj.stationId === 'string') {
      const station = game.stations[obj.stationId];
      if (!station || !station.unlocked) continue;
      const key = `focus_station:${station.id}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      valid.push({
        type: 'focus_station',
        stationId: station.id,
        label: cleanLabel(obj.label, `Cek Stasiun ${station.code}`),
      });
    } else if (type === 'open_panel' && typeof obj.panel === 'string') {
      if (!VALID_PANELS.has(obj.panel as AiAllowedPanel)) continue;
      const panel = obj.panel as AiAllowedPanel;
      const key = `open_panel:${panel}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      valid.push({
        type: 'open_panel',
        panel,
        label: cleanLabel(obj.label, `Buka ${panel}`),
      });
    } else if (type === 'open_depot_tab' && typeof obj.tab === 'string') {
      if (!VALID_DEPOT_TABS.has(obj.tab as AiAllowedDepotTab)) continue;
      const tab = obj.tab as AiAllowedDepotTab;
      const key = `open_depot_tab:${tab}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      valid.push({
        type: 'open_depot_tab',
        tab,
        label: cleanLabel(obj.label, 'Buka Depo'),
      });
    } else if (type === 'open_route_tab' && typeof obj.tab === 'string') {
      if (!VALID_ROUTE_TABS.has(obj.tab as AiAllowedRouteTab)) continue;
      const tab = obj.tab as AiAllowedRouteTab;
      const key = `open_route_tab:${tab}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      valid.push({
        type: 'open_route_tab',
        tab,
        label: cleanLabel(obj.label, 'Buka Rute'),
      });
    } else if (type === 'open_finance_bank') {
      const key = 'open_finance_bank';
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      valid.push({
        type: 'open_finance_bank',
        label: cleanLabel(obj.label, 'Buka Kredit Bank'),
      });
    } else if (type === 'open_guidebook' && typeof obj.topic === 'string') {
      if (!VALID_GUIDEBOOK_TOPICS.has(obj.topic as AiAllowedGuidebookTopic)) continue;
      const topic = obj.topic as AiAllowedGuidebookTopic;
      const key = `open_guidebook:${topic}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      valid.push({
        type: 'open_guidebook',
        topic,
        label: cleanLabel(obj.label, 'Buka Guidebook'),
      });
    }
  }

  return valid;
}

/** Executes a validated read-only navigation action on the live game store. */
export function executeAiAction(action: AiAction, store: AiActionExecutorStore): boolean {
  const game = store.game;
  if (!game) return false;

  switch (action.type) {
    case 'focus_train': {
      const train = game.trainsets[action.trainId];
      if (!train) return false;
      store.setActivePanel(null);
      store.setSelectedTrainId(train.id);
      store.setFollowTrainId(train.id);
      store.setDialogueMinimized(true);
      return true;
    }
    case 'focus_station': {
      const st = game.stations[action.stationId];
      if (!st) return false;
      store.setActivePanel(null);
      store.setSelectedStationId(st.id);
      store.focusMapLocation(st.lat, st.lng, 1.35);
      store.setDialogueMinimized(true);
      return true;
    }
    case 'open_fleet_train': {
      const train = game.trainsets[action.trainId];
      if (!train) return false;
      store.openFleetTrainDetail(train.id);
      store.setDialogueMinimized(true);
      return true;
    }
    case 'open_panel': {
      store.setActivePanel(action.panel);
      store.setDialogueMinimized(true);
      return true;
    }
    case 'open_depot_tab': {
      store.openDepotHub(action.tab);
      store.setDialogueMinimized(true);
      return true;
    }
    case 'open_route_tab': {
      store.openRoutePanelTab(action.tab);
      store.setDialogueMinimized(true);
      return true;
    }
    case 'open_finance_bank': {
      store.openFinanceBankTab();
      store.setDialogueMinimized(true);
      return true;
    }
    case 'open_guidebook': {
      store.openGuidebook(action.topic);
      store.setDialogueMinimized(true);
      return true;
    }
    default:
      return false;
  }
}
