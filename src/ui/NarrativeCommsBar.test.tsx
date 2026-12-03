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
  it('opens SepurChat to the main Chat List menu first (not directly into group chat), and renders WhatsApp group chat with plain reply chips when opened', () => {
    // 1. Default opening of SepurChat -> shows WhatsApp Chat List main screen FIRST!
    bindMockStore(makeMockStore({ dialogueTurnIndex: 0 }));
    const listHtml = renderToStaticMarkup(<NarrativeCommsBar />);
    expect(listHtml).toContain('phone-chat-shell');
    expect(listHtml).toContain('wa-list-shell');
    expect(listHtml).toContain('SepurChat');
    expect(listHtml).toContain('Cari percakapan');
    expect(listHtml).toContain('Grup Direksi Operasi');
    expect(listHtml).toContain('wa-unread-pill');
    expect(listHtml).not.toContain('wa-wallpaper');

    // 2. Inside Group Chat -> Turn 1 typing indicator, no progress bar
    const turn1Html = renderToStaticMarkup(<NarrativeCommsBar initialChatView="group" />);
    expect(turn1Html).toContain('phone-punch-hole');
    expect(turn1Html).toContain('wa-header');
    expect(turn1Html).toContain('Grup Direksi Operasi');
    expect(turn1Html).toContain('Pak Wibowo');
    expect(turn1Html).toContain('Pak Hendra sedang mengetik');
    // No progress bar strip inside WhatsApp chat
    expect(turn1Html).not.toContain('phone-objective-bar');
    expect(turn1Html).not.toContain('tutorial-progress-strip');

    bindMockStore(makeMockStore({ dialogueTurnIndex: 2 }));
    const turn3Html = renderToStaticMarkup(<NarrativeCommsBar initialChatView="group" />);
    // All 3 advisors visible in chat feed
    expect(turn3Html).toContain('Pak Wibowo');
    expect(turn3Html).toContain('Pak Hendra');
    expect(turn3Html).toContain('Rania');
    // Strictly 2 plain-text reply chips without blue hint descriptions
    const chipCount = (turn3Html.match(/class="phone-reply-chip /g) ?? []).length;
    expect(chipCount).toBe(2);
    expect(turn3Html).not.toContain('phone-reply-hint');
    expect(turn3Html).toContain(TUTORIAL_STEP_BINDINGS[1].agreeReply.text);
    expect(turn3Html).toContain(TUTORIAL_STEP_BINDINGS[1].helpReply.text);

    // When a navbar panel is open and phone is NOT collapsed -> phone stays visible alongside menu!
    bindMockStore(makeMockStore({ activePanel: 'fleet', dialogueMinimized: false }));
    const besidePanelHtml = renderToStaticMarkup(<NarrativeCommsBar />);
    expect(besidePanelHtml).toContain('phone-chat-shell');
    expect(besidePanelHtml).not.toContain('phone-chat-shell collapsed');
    expect(besidePanelHtml).toContain('Grup Direksi Operasi');

    // When collapsed -> slides off left with right-arrow expand handle
    bindMockStore(makeMockStore({ dialogueMinimized: true }));
    const collapsedHtml = renderToStaticMarkup(<NarrativeCommsBar />);
    expect(collapsedHtml).toContain('phone-chat-shell collapsed');
    expect(collapsedHtml).toContain('phone-slide-handle');
    expect(collapsedHtml).toContain('Buka layar ponsel');
  });

  it('renders Post-Tutorial Act 7 Pro Mechanics Hub choices inside the phone chat', () => {
    const base = makeMockStore({
      postTutorialDialogueSceneId: POST_TUTORIAL_PRO_HUB_SCENE_ID,
      dialogueTurnIndex: 1,
    });
    base.game = { ...base.game, tutorialStep: 'done' };
    bindMockStore(base);

    const proHtml = renderToStaticMarkup(<NarrativeCommsBar initialChatView="group" />);
    expect(proHtml).toContain('phone-chat-shell');
    expect(proHtml).toContain('Dinas Idle Kereta');
    expect(proHtml).toContain('Analisis Keuangan');
    expect(proHtml).toContain('Reputasi Bintang');
  });

  it('renders a dynamic Twine scenario (#11..#44) with plain choice buttons (no blue hint text) inside SepurChat', () => {
    const base = makeMockStore({ dialogueTurnIndex: 1 });
    base.game = {
      ...base.game,
      tutorialStep: 'done',
      activeScenarioId: 'SC11_Overheat',
    };
    bindMockStore(base);

    const scHtml = renderToStaticMarkup(<NarrativeCommsBar initialChatView="group" />);
    expect(scHtml).toContain('Skenario #11');
    expect(scHtml).toContain('overheat pendingin');
    expect(scHtml).not.toContain('phone-reply-hint');
  });

  it('stays available with Samsung One UI Home Screen (no game stats, no navbar overlap, distinct icons), side-slide collapse, and functional apps', () => {
    // 1. Post-tutorial idle & collapsed -> slides off-left with right-arrow expand handle
    const idleCollapsed = makeMockStore({ dialogueMinimized: true, phoneApp: 'home' });
    idleCollapsed.game = { ...idleCollapsed.game, tutorialStep: 'done' };
    bindMockStore(idleCollapsed);
    const collapsedHtml = renderToStaticMarkup(<NarrativeCommsBar />);
    expect(collapsedHtml).toContain('phone-chat-shell collapsed');
    expect(collapsedHtml).toContain('phone-slide-handle');
    expect(collapsedHtml).toContain('Buka layar ponsel');

    // 2. Expanded Samsung One UI Home Screen -> Clock & Now Brief widgets (NO game stats), 6 distinct squircle apps (icon+name only, NO main navbar overlap), & 3-button nav bar
    const homeStore = makeMockStore({ dialogueMinimized: false, phoneApp: 'home' });
    homeStore.game = { ...homeStore.game, tutorialStep: 'done' };
    bindMockStore(homeStore);
    const homeHtml = renderToStaticMarkup(<NarrativeCommsBar />);
    expect(homeHtml).toContain('oneui-clock-card');
    expect(homeHtml).toContain('oneui-brief-pill');
    expect(homeHtml).toContain('oneui-nav-bar');
    expect(homeHtml).toContain('phone-app-grid');
    expect(homeHtml).not.toContain('oneui-kpi-row');
    expect(homeHtml).not.toContain('aria-label="Misi"');
    expect(homeHtml).toContain('SepurChat');
    expect(homeHtml).toContain('StasiunDB');
    expect(homeHtml).toContain('Radar KA');
    expect(homeHtml).toContain('TASPAT');
    expect(homeHtml).toContain('Demand');
    expect(homeHtml).toContain('Kalkulator');
    expect(homeHtml).not.toContain('Info TASPAT');
    expect(homeHtml).not.toContain('Radar Demand');

    // 3. StasiunDB app -> renders station search, filters, and Java stations with live dynamic demand
    const stDbStore = makeMockStore({ dialogueMinimized: false, phoneApp: 'stations' });
    stDbStore.game = { ...stDbStore.game, tutorialStep: 'done' };
    bindMockStore(stDbStore);
    const stDbHtml = renderToStaticMarkup(<NarrativeCommsBar />);
    expect(stDbHtml).toContain('StasiunDB');
    expect(stDbHtml).toContain('Cari stasiun di database');
    expect(stDbHtml).toContain('Jakarta Gambir');
    expect(stDbHtml).toContain('Bandung');

    // 4. TASPAT & Demand & Kalkulator render cleanly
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
