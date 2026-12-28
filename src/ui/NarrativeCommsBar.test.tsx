import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createNewGame } from '../sim/engine';
import {
  POST_TUTORIAL_PRO_HUB_SCENE_ID,
  TUTORIAL_STEP_BINDINGS,
} from '../sim/tutorialDialogue';
import { useGameStore } from '../store/useGameStore';
import { getPhoneSwipeAction, NarrativeCommsBar } from './NarrativeCommsBar';
import { PhoneHomeScreen } from './PhoneAppsView';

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
  it('separates home paging and edge back gestures from vertical content scrolling', () => {
    const gesture = { dx: -70, dy: 6, fromEdge: false, fromShade: false, shadeOpen: false, home: true };
    expect(getPhoneSwipeAction(gesture)).toBe('tools-page');
    expect(getPhoneSwipeAction({ ...gesture, dx: 65 })).toBe('main-page');
    expect(getPhoneSwipeAction({ ...gesture, dy: 100 })).toBeNull();
    expect(getPhoneSwipeAction({ ...gesture, home: false, dx: 65 })).toBeNull();
    expect(getPhoneSwipeAction({ ...gesture, home: false, dx: 65, fromEdge: true })).toBe('back');
    expect(getPhoneSwipeAction({ ...gesture, dx: 0, dy: 65, fromShade: true })).toBe('open-shade');
  });

  it('opens SepurChat at the chat list and identifies the next action and consequence in the group', () => {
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
    const chipCount = (turn3Html.match(/class="phone-reply-chip /g) ?? []).length;
    expect(chipCount).toBe(2);
    expect(turn3Html).toContain('Baca Mandat');
    expect(turn3Html).toContain('Buka arahan berikutnya di SepurChat.');
    expect(turn3Html).toContain(TUTORIAL_STEP_BINDINGS[1].helpReply.hint);

    bindMockStore(makeMockStore({ dialogueTurnIndex: 5, game: { ...makeMockStore().game, tutorialStep: 6 } }));
    const assignmentHtml = renderToStaticMarkup(<NarrativeCommsBar initialChatView="group" />);
    expect(assignmentHtml).toContain(TUTORIAL_STEP_BINDINGS[6].primaryCtaLabel);
    expect(assignmentHtml).toContain(TUTORIAL_STEP_BINDINGS[6].consequence);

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

  it('shows the cash and reputation consequences before applying a dynamic scenario choice', () => {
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
    expect(scHtml).toContain('-Rp 2,00 M');
    expect(scHtml).toContain('+2 reputasi');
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
    expect(homeHtml).toContain('Radar KA');
    expect(homeHtml).toContain('Peralatan');
    expect(homeHtml).not.toContain('Info TASPAT');
    expect(homeHtml).not.toContain('Radar Demand');

    const toolsHtml = renderToStaticMarkup(<PhoneHomeScreen
      game={homeStore.game} page={1} hasUrgentChat={false} onChangePage={vi.fn()}
      onOpenApp={vi.fn()} onOpenGuide={vi.fn()} onResumeChat={vi.fn()}
    />);
    expect(toolsHtml).toContain('Peralatan Ponsel');
    expect(toolsHtml).toContain('StasiunDB');
    expect(toolsHtml).toContain('TASPAT');
    expect(toolsHtml).toContain('Demand');
    expect(toolsHtml).toContain('Kalkulator');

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

  it('renders Asisten Direksi AI thread in SepurChat list and AI chat view with guardrails & action chips', () => {
    const aiStore = makeMockStore({
      dialogueMinimized: false,
      phoneApp: 'chat',
      aiMessages: [
        {
          id: 'ai_1',
          sender: 'rania',
          text: 'BOPO masih terkendali, coba cek panel keuangan.',
          spans: [{ text: 'BOPO masih terkendali, coba cek panel keuangan.' }],
          timeLabel: '07:15',
          actions: [{ type: 'open_panel', panel: 'staff', label: 'Cek Keuangan' }],
          source: 'deepseek',
        },
      ],
      aiLoading: false,
      aiSelectedAdvisor: 'auto',
      aiQuotaUsedToday: 2,
      sendAiAdvisorMessage: vi.fn(),
      setAiSelectedAdvisor: vi.fn(),
      clearAiMessages: vi.fn(),
      runAiAction: vi.fn(),
    });
    bindMockStore(aiStore);

    const listHtml = renderToStaticMarkup(<NarrativeCommsBar initialChatView="list" />);
    expect(listHtml).toContain('Asisten Direksi AI');

    const aiHtml = renderToStaticMarkup(<NarrativeCommsBar initialChatView="ai" />);
    expect(aiHtml).toContain('Asisten Direksi AI');
    expect(aiHtml).toContain('Khusus Koordinasi Indonesia Railway Manager');
    expect(aiHtml).toContain('Cek Keuangan');
    expect(aiHtml).toContain('Sisa 28/30');
    expect(aiHtml).toContain('Tanya GAPEKA, solar, tarif, R&amp;D...');
  });
});
