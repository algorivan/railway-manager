import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createNewGame } from '../sim/engine';
import {
  POST_TUTORIAL_PRO_HUB_SCENE_ID,
  TUTORIAL_STEP_BINDINGS,
} from '../sim/tutorialDialogue';
import { useGameStore } from '../store/useGameStore';
import { NarrativeCommsBar } from './NarrativeCommsBar';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

function makeMockStore(overrides: Record<string, unknown> = {}) {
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
    0
  );
  return {
    game,
    activePanel: null,
    selectedTrainId: null,
    selectedStationId: null,
    dialogueSceneOverride: null,
    dialogueTurnIndex: 0,
    dialogueMinimized: false,
    phoneApp: 'chat',
    postTutorialDialogueSceneId: null,
    chatHistory: [],
    scenarioOutcomeSceneId: null,
    scenarioOutcomeOpenTarget: null,
    openPanelWithRouteTab: vi.fn(),
    openRouteBuilderFromStation: vi.fn(),
    setSelectedStationId: vi.fn(),
    setSelectedTrainId: vi.fn(),
    setFollowTrainId: vi.fn(),
    advanceTutorialIntro: vi.fn(),
    skipTutorial: vi.fn(),
    dismissStoryBeat: vi.fn(),
    setDialogueScene: vi.fn(),
    nextDialogueTurn: vi.fn(),
    prevDialogueTurn: vi.fn(),
    setDialogueMinimized: vi.fn(),
    setPhoneApp: vi.fn(),
    openPhoneApp: vi.fn(),
    openPostTutorialDialogue: vi.fn(),
    closePostTutorialDialogue: vi.fn(),
    appendChatMessages: vi.fn(),
    resolveScenarioChoice: vi.fn(),
    dismissScenario: vi.fn(),
    closeScenarioOutcome: vi.fn(),
    ...overrides,
  };
}

function bindMockStore(storeObj: Record<string, unknown>) {
  vi.mocked(useGameStore).mockImplementation(
    ((selector?: (s: Record<string, unknown>) => unknown) =>
      selector ? selector(storeObj) : storeObj) as never
  );
}

describe('NarrativeCommsBar Smartphone Chat UI', () => {
  it('renders slim Samsung phone UI with typing indicator on Turn 1 and strictly 2 replies (1 Setuju + 1 Tanya) on final turn', () => {
    bindMockStore(makeMockStore({ dialogueTurnIndex: 0 }));
    const turn1Html = renderToStaticMarkup(<NarrativeCommsBar />);
    expect(turn1Html).toContain('phone-chat-shell');
    expect(turn1Html).toContain('phone-punch-hole');
    expect(turn1Html).toContain('Grup Direksi Operasi');
    expect(turn1Html).toContain('Pak Wibowo');
    expect(turn1Html).toContain('Pak Hendra sedang mengetik');
    expect(turn1Html).toContain('1/3');

    bindMockStore(makeMockStore({ dialogueTurnIndex: 2 }));
    const turn3Html = renderToStaticMarkup(<NarrativeCommsBar />);
    // All 3 advisors visible in chat feed
    expect(turn3Html).toContain('Pak Wibowo');
    expect(turn3Html).toContain('Pak Hendra');
    expect(turn3Html).toContain('Rania');
    expect(turn3Html).toContain('3/3');
    // Strictly 2 reply chips: 1 Setuju + 1 Tanya jika masih bingung
    const chipCount = (turn3Html.match(/class="phone-reply-chip /g) ?? []).length;
    expect(chipCount).toBe(2);
    expect(turn3Html).toContain(TUTORIAL_STEP_BINDINGS[1].agreeReply.text);
    expect(turn3Html).toContain(TUTORIAL_STEP_BINDINGS[1].helpReply.text);

    // When a navbar panel is open -> collapses into guided micro-checklist top strip
    bindMockStore(makeMockStore({ activePanel: 'fleet' }));
    const compactHtml = renderToStaticMarkup(<NarrativeCommsBar />);
    expect(compactHtml).toContain('am4-tutorial-mini-strip');
    expect(compactHtml).toContain(TUTORIAL_STEP_BINDINGS[1].guidedChecklist);

    // When minimized without panel -> renders floating phone pill
    bindMockStore(makeMockStore({ dialogueMinimized: true }));
    const miniHtml = renderToStaticMarkup(<NarrativeCommsBar />);
    expect(miniHtml).toContain('phone-minimized-pill');
    expect(miniHtml).toContain('SepurChat');
  });

  it('renders Post-Tutorial Act 7 Pro Mechanics Hub choices inside the phone chat', () => {
    const base = makeMockStore({
      postTutorialDialogueSceneId: POST_TUTORIAL_PRO_HUB_SCENE_ID,
      dialogueTurnIndex: 1,
    });
    base.game = { ...base.game, tutorialStep: 'done' };
    bindMockStore(base);

    const proHtml = renderToStaticMarkup(<NarrativeCommsBar />);
    expect(proHtml).toContain('phone-chat-shell');
    expect(proHtml).toContain('Dinas Idle Kereta');
    expect(proHtml).toContain('Analisis Keuangan');
    expect(proHtml).toContain('Reputasi Bintang');
  });

  it('renders a dynamic Twine scenario (#11..#44) with real choice hints inside SepurChat', () => {
    const base = makeMockStore({ dialogueTurnIndex: 1 });
    base.game = {
      ...base.game,
      tutorialStep: 'done',
      activeScenarioId: 'SC11_Overheat',
    };
    bindMockStore(base);

    const scHtml = renderToStaticMarkup(<NarrativeCommsBar />);
    expect(scHtml).toContain('Skenario #11');
    expect(scHtml).toContain('overheat pendingin');
    expect(scHtml).toContain('-Rp 2 M · Pulihkan Armada · +2 Rep');
  });

  it('stays available as a bottom-left floating collapsible phone with SepurOS Home Menu and functional apps (StasiunDB, Radar KA, TASPAT, Demand, Kalkulator)', () => {
    // 1. Post-tutorial idle & minimized -> renders persistent floating bottom-left SepurOS pill
    const idleCollapsed = makeMockStore({ dialogueMinimized: true, phoneApp: 'home' });
    idleCollapsed.game = { ...idleCollapsed.game, tutorialStep: 'done' };
    bindMockStore(idleCollapsed);
    const pillHtml = renderToStaticMarkup(<NarrativeCommsBar />);
    expect(pillHtml).toContain('phone-minimized-dock');
    expect(pillHtml).toContain('SepurOS · Ponsel');
    expect(pillHtml).toContain('StasiunDB');

    // 2. Expanded Home Menu -> shows KPI widget & all 6 functional apps
    const homeStore = makeMockStore({ dialogueMinimized: false, phoneApp: 'home' });
    homeStore.game = { ...homeStore.game, tutorialStep: 'done' };
    bindMockStore(homeStore);
    const homeHtml = renderToStaticMarkup(<NarrativeCommsBar />);
    expect(homeHtml).toContain('Menu Utama Ponsel');
    expect(homeHtml).toContain('SepurChat');
    expect(homeHtml).toContain('StasiunDB');
    expect(homeHtml).toContain('Radar KA');
    expect(homeHtml).toContain('Info TASPAT');
    expect(homeHtml).toContain('Radar Demand');
    expect(homeHtml).toContain('Kalkulator');

    // 3. StasiunDB app -> renders station search, filters, and Java stations with live dynamic demand
    const stDbStore = makeMockStore({ dialogueMinimized: false, phoneApp: 'stations' });
    stDbStore.game = { ...stDbStore.game, tutorialStep: 'done' };
    bindMockStore(stDbStore);
    const stDbHtml = renderToStaticMarkup(<NarrativeCommsBar />);
    expect(stDbHtml).toContain('StasiunDB');
    expect(stDbHtml).toContain('Cari stasiun di database');
    expect(stDbHtml).toContain('Jakarta Gambir');
    expect(stDbHtml).toContain('Bandung');

    // 4. Info TASPAT & Radar Demand & Kalkulator render cleanly
    const taspatStore = makeMockStore({ dialogueMinimized: false, phoneApp: 'taspat' });
    taspatStore.game = { ...taspatStore.game, tutorialStep: 'done' };
    bindMockStore(taspatStore);
    expect(renderToStaticMarkup(<NarrativeCommsBar />)).toContain('TASPAT EVENT AKTIF');

    const demandStore = makeMockStore({ dialogueMinimized: false, phoneApp: 'demand' });
    demandStore.game = { ...demandStore.game, tutorialStep: 'done' };
    bindMockStore(demandStore);
    expect(renderToStaticMarkup(<NarrativeCommsBar />)).toContain('EFEK REPUTASI PER KELAS');

    const calcStore = makeMockStore({ dialogueMinimized: false, phoneApp: 'calc' });
    calcStore.game = { ...calcStore.game, tutorialStep: 'done' };
    bindMockStore(calcStore);
    expect(renderToStaticMarkup(<NarrativeCommsBar />)).toContain('KALKULATOR TARIF RELASI');
  });
});
