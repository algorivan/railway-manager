import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  assignTrainsetToRouteAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
} from '../sim/engine';
import {
  SOCIAL_EVAL_INTERVAL_SIM_SEC,
  stepSocialMediaSimulation,
} from '../sim/netizenEngine';
import type { CompanyProfile, GameState } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { ReputationPanel } from './ReputationPanel';
import { SocialMediaApp } from './SocialMediaApp';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

const TEST_COMPANY: CompanyProfile = {
  name: 'PT Sepur Ekspres',
  code: 'SEP',
  primaryColor: '#005A9C',
  accentColor: '#EC7D00',
  tempoMode: 'realistic',
  startingHub: 'west',
  gameMode: 'sandbox',
  createdAtRealMs: 1_700_000_000_000,
};

function makeStateWithComplaint(): GameState {
  let state = createNewGame(TEST_COMPANY, 1_700_000_000_000, 7771);
  state = { ...state, tutorialStep: 'done', cash: 50_000_000_000 };
  state = buyTrainsetAction(state, {
    name: 'KA Bima Ekspres',
    livery: 'stainless',
    locoSpecId: 'CC206',
    carriageSpecIds: ['K1_EXEC', 'K1_EXEC', 'K1_EXEC', 'P_POWER'],
  });
  const trainId = Object.keys(state.trainsets)[0];
  state = createRouteAction(state, {
    name: 'Gambir - Bandung',
    fromId: 'GMR',
    toId: 'BD',
    fares: { economy: 110_000, executive: 210_000, luxury: 450_000 },
  });
  const routeId = Object.keys(state.routes)[0];
  state = assignTrainsetToRouteAction(state, trainId, routeId);
  // Detach P_POWER to induce AC power deficit complaint on KA Bima Ekspres
  state = {
    ...state,
    trainsets: {
      ...state.trainsets,
      [trainId]: {
        ...state.trainsets[trainId],
        carriageSpecIds: ['K1_EXEC', 'K1_EXEC', 'K1_EXEC'],
      },
    },
  };

  const t1 = state.simTimeSec + SOCIAL_EVAL_INTERVAL_SIM_SEC + 60;
  const res = stepSocialMediaSimulation(state, t1, state.rngState);
  return {
    ...state,
    simTimeSec: t1,
    social: res.social,
    rngState: res.rngState,
  };
}

function bindMockStore(game: GameState) {
  const storeObj = {
    game,
    setActivePanel: vi.fn(),
    openSocialFromReputation: vi.fn(),
    openGuidebook: vi.fn(),
    handleSocialComplaint: vi.fn(),
    launchKolCampaign: vi.fn(),
    markSocialPostsRead: vi.fn(),
    setSelectedTrainId: vi.fn(),
    setFollowTrainId: vi.fn(),
    openRoutePanelTab: vi.fn(),
  };
  vi.mocked(useGameStore).mockImplementation(
    ((selector?: (s: Record<string, unknown>) => unknown) =>
      selector ? selector(storeObj) : storeObj) as never
  );
}

describe('WargaNet Phone App & ReputationPanel Sentiment Integration', () => {
  it('renders WargaNet phone app with Indonesian netizen complaint cards, stance bar, and triage actions', () => {
    const state = makeStateWithComplaint();
    bindMockStore(state);

    const html = renderToStaticMarkup(
      <SocialMediaApp game={state} onBack={vi.fn()} onMinimize={vi.fn()} />
    );

    expect(html).toContain('WargaNet');
    expect(html).toContain('Beranda');
    expect(html).toContain('Keluhan');
    expect(html).toContain('KOL PR');
    expect(html).toContain('KA Bima Ekspres');
    expect(html).toContain('AC Padam');
    expect(html).toContain('NICHE');
    expect(html).toContain('Tangani');
    expect(html).toContain('warganet-stance-bar');
  });

  it('renders WargaNet sentiment summary card and shortcut button inside ReputationPanel', () => {
    const state = makeStateWithComplaint();
    bindMockStore(state);

    const html = renderToStaticMarkup(<ReputationPanel />);

    expect(html).toContain('SENTIMEN WARGANET');
    expect(html).toContain('Buka WargaNet');
    expect(html).toContain('KELUHAN AKTIF');
    expect(html).toContain('KRISIS VIRAL');
    expect(html).toContain('KA Bima Ekspres');
  });
});
