import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import {
  Bell,
  Bot,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FastForward,
  Gauge,
  HelpCircle,
  House,
  MessageCircle,
  Radio,
  RotateCcw,
  Search,
  SendHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { buildQuickPromptSuggestions } from '../sim/aiContext';
import { AI_LIMITS, type AdvisorPreference } from '../sim/aiGuardrails';
import { formatSimClock } from '../sim/engine';
import {
  DEEPDIVE_RETURN_VARIANTS,
  MANDAT_REPLY_VARIANTS,
  POST_TUTORIAL_PRO_HUB_SCENE_ID,
  STORY_BEAT_DIALOGUES,
  TUTORIAL_DIALOGUE_SCENES,
  getTutorialStepBinding,
  getTutorialResearchRequirements,
  parseDialogueRichSpans,
  type ChatReplyOption,
  type ChatThreadMessage,
  type DialogueTextSpan,
  type DialogueTurn,
} from '../sim/tutorialDialogue';
import {
  DYNAMIC_SCENARIOS_BY_ID,
  DYNAMIC_SCENARIO_SCENES,
  type ScenarioChoiceEffect,
} from '../sim/scenarioEvents';
import type { GameState } from '../sim/types';
import { useGameStore, type PhoneAppId } from '../store/useGameStore';
import { usePacedGame } from './usePacedGame';
import { ADVISOR_META, AdvisorPortrait } from './AdvisorPortrait';
import {
  DemandPulseApp,
  FareFuelCalcApp,
  PhoneHomeScreen,
  StationDatabaseApp,
  TaspatMonitorApp,
  TrainRadarApp,
} from './PhoneAppsView';
import { TravelinApp } from './TravelinApp';
import { SocialMediaApp } from './SocialMediaApp';
import { DataChips } from './Chips';
import { PriceTag } from './PriceTag';
import { PhoneOperationsGuide } from './PhoneOperationsGuide';

const PANEL_LABELS = {
  fleet: 'Armada', routes: 'Rute', timetable: 'Jadwal', depot: 'Depo',
  staff: 'Keuangan', missions: 'Misi',
};

export function getPhoneSwipeAction({
  dx, dy, fromEdge, fromShade, shadeOpen, home,
}: {
  dx: number;
  dy: number;
  fromEdge: boolean;
  fromShade: boolean;
  shadeOpen: boolean;
  home: boolean;
}): 'open-shade' | 'close-shade' | 'main-page' | 'tools-page' | 'back' | null {
  if (fromShade && Math.abs(dy) > 38 && Math.abs(dy) > Math.abs(dx) * 1.3) {
    return dy > 0 ? 'open-shade' : 'close-shade';
  }
  if (shadeOpen || Math.abs(dx) <= 44 || Math.abs(dx) <= Math.abs(dy) * 1.4) return null;
  if (home) return dx < 0 ? 'tools-page' : 'main-page';
  return fromEdge && dx > 0 ? 'back' : null;
}

function getScenarioConsequence(game: GameState, effect: ScenarioChoiceEffect): ReactNode {
  const changes: ReactNode[] = [];
  const signed = (value: number) => `${value > 0 ? '+' : ''}${Number(value.toFixed(1)).toLocaleString('id-ID')}`;
  const rep = Math.min(100, Math.max(0, game.reputation + (effect.reputationDelta ?? 0))) - game.reputation;
  const otp = Math.min(100, Math.max(40, game.otpPercent + (effect.otpDelta ?? 0))) - game.otpPercent;
  const fuel = Math.min(game.fuel.maxCapacityLiters, Math.max(0,
    game.fuel.currentLiters + (effect.fuelDeltaLiters ?? 0))) - game.fuel.currentLiters;

  if (effect.cashDelta) changes.push(<PriceTag amount={effect.cashDelta} tone={effect.cashDelta > 0 ? 'profit' : 'cost'} signed plain />);
  if (rep) changes.push(`${signed(rep)} reputasi`);
  if (otp) changes.push(`${signed(otp)} pp OTP`);
  if (fuel) changes.push(`${signed(fuel)} L solar`);
  if (effect.repairAllLowTrains) changes.push('Pulihkan KA mogok dan Maintenance jatuh tempo');
  if (effect.outcomeSceneId === 'SC40_B') changes.push('TASPAT 40 km/j selama 6 jam');
  if (effect.outcomeSceneId === 'SC41_B') changes.push('TASPAT 45 km/j selama 6 jam');
  if (effect.openPanel) changes.push(`Lanjut ke ${PANEL_LABELS[effect.openPanel]}`);
  return changes.length > 0 ? <DataChips items={changes} /> : 'Status operasi tetap';
}

function RichDialogueText({ spans }: { spans: DialogueTextSpan[] }) {
  return (
    <>
      {spans.map((span, idx) => {
        if (span.bold && span.italic) {
          return (
            <strong key={idx}>
              <em>{span.text}</em>
            </strong>
          );
        }
        if (span.bold) {
          return <strong key={idx}>{span.text}</strong>;
        }
        if (span.italic) {
          return <em key={idx}>{span.text}</em>;
        }
        return <span key={idx}>{span.text}</span>;
      })}
    </>
  );
}

function makePlayerMessage(text: string, timeLabel: string): ChatThreadMessage {
  const { plainText, spans } = parseDialogueRichSpans(text);
  return {
    id: `player_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    sender: 'player',
    text: plainText,
    spans,
    timeLabel,
  };
}

function turnsToHistoryMessages(
  turns: DialogueTurn[],
  sceneKey: string,
  timeLabel: string
): ChatThreadMessage[] {
  return turns.map((t, idx) => ({
    id: `${sceneKey}_${t.id}_${idx}_${Date.now()}`,
    sender: t.speaker,
    expression: t.expression,
    text: t.text,
    spans: t.spans,
    timeLabel,
  }));
}

export function NarrativeCommsBar({
  initialChatView = 'list',
}: {
  initialChatView?: 'list' | 'group' | 'ai';
} = {}) {
  const game = usePacedGame();
  const dialogueSceneOverride = useGameStore((s) => s.dialogueSceneOverride);
  const dialogueTurnIndex = useGameStore((s) => s.dialogueTurnIndex);
  const dialogueMinimized = useGameStore((s) => s.dialogueMinimized);
  const phoneApp = useGameStore((s) => s.phoneApp);
  const postTutorialDialogueSceneId = useGameStore((s) => s.postTutorialDialogueSceneId);
  const chatHistory = useGameStore((s) => s.chatHistory);
  const aiMessages = useGameStore((s) => s.aiMessages) ?? [];
  const aiLoading = useGameStore((s) => s.aiLoading) ?? false;
  const aiSelectedAdvisor = useGameStore((s) => s.aiSelectedAdvisor) ?? 'auto';
  const aiQuotaUsedToday = useGameStore((s) => s.aiQuotaUsedToday) ?? 0;
  const scenarioOutcomeSceneId = useGameStore((s) => s.scenarioOutcomeSceneId);
  const scenarioOutcomeOpenTarget = useGameStore((s) => s.scenarioOutcomeOpenTarget);

  const openPanelWithRouteTab = useGameStore((s) => s.openPanelWithRouteTab);
  const openFleetAssembly = useGameStore((s) => s.openFleetAssembly);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const advanceTutorialIntro = useGameStore((s) => s.advanceTutorialIntro);
  const skipTutorial = useGameStore((s) => s.skipTutorial);
  const dismissStoryBeat = useGameStore((s) => s.dismissStoryBeat);
  const setDialogueScene = useGameStore((s) => s.setDialogueScene);
  const nextDialogueTurn = useGameStore((s) => s.nextDialogueTurn);
  const setDialogueMinimized = useGameStore((s) => s.setDialogueMinimized);
  const setPhoneApp = useGameStore((s) => s.setPhoneApp);
  const openPostTutorialDialogue = useGameStore((s) => s.openPostTutorialDialogue);
  const closePostTutorialDialogue = useGameStore((s) => s.closePostTutorialDialogue);
  const appendChatMessages = useGameStore((s) => s.appendChatMessages);
  const sendAiAdvisorMessage = useGameStore((s) => s.sendAiAdvisorMessage);
  const setAiSelectedAdvisor = useGameStore((s) => s.setAiSelectedAdvisor);
  const clearAiMessages = useGameStore((s) => s.clearAiMessages);
  const runAiAction = useGameStore((s) => s.runAiAction);
  const resolveScenarioChoice = useGameStore((s) => s.resolveScenarioChoice);
  const dismissScenario = useGameStore((s) => s.dismissScenario);
  const closeScenarioOutcome = useGameStore((s) => s.closeScenarioOutcome);
  const muted = useGameStore((s) => s.muted);
  const toggleMute = useGameStore((s) => s.toggleMute);

  const [quickShadeOpen, setQuickShadeOpen] = useState(false);
  const [skipPrompt, setSkipPrompt] = useState(false);
  const [homePage, setHomePage] = useState(0);
  const [chatView, setChatView] = useState<'list' | 'group' | 'ai'>(initialChatView);
  const [chatSearch, setChatSearch] = useState('');
  const [chatFilter, setChatFilter] = useState<'all' | 'unread' | 'groups'>('all');
  const [aiDraft, setAiDraft] = useState('');
  const firstNewTurnRef = useRef<HTMLDivElement | null>(null);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const aiMessagesScrollRef = useRef<HTMLDivElement | null>(null);
  const lastPositionedSceneRef = useRef<string>('');
  const gestureRef = useRef<{ id: number; x: number; y: number; edge: boolean; shade: boolean; target: EventTarget } | null>(null);
  const swipeClickRef = useRef<{ target: EventTarget; time: number } | null>(null);
  const tutorialStep = game?.tutorialStep ?? 'done';
  const activeStoryBeat = game?.activeStoryBeat ?? null;
  const activeScenarioId = game?.activeScenarioId ?? null;

  // Reset sub-scene / turn index whenever the engine advances to a new tutorial step
  useEffect(() => {
    setSkipPrompt(false);
    if (tutorialStep === 'done') {
      const cur = useGameStore.getState();
      if (!cur.postTutorialDialogueSceneId && !cur.game?.activeScenarioId && !cur.game?.activeStoryBeat) {
        useGameStore.setState({
          dialogueSceneOverride: null,
          dialogueTurnIndex: 0,
          dialogueMinimized: true,
          phoneApp: 'home',
        });
      }
      return;
    }
    useGameStore.setState({
      dialogueSceneOverride: null,
      dialogueTurnIndex: 0,
      dialogueMinimized: false,
      phoneApp: 'chat',
    });
  }, [tutorialStep]);

  useEffect(() => {
    if (activeStoryBeat || activeScenarioId) {
      useGameStore.setState({ dialogueTurnIndex: 0 });
    }
  }, [activeStoryBeat, activeScenarioId]);

  const isTutorial = Boolean(game && game.tutorialStep !== 'done');
  const stepBinding = game && isTutorial ? getTutorialStepBinding(game.tutorialStep) : null;
  const missingResearch = game ? getTutorialResearchRequirements(game) : [];

  const activeTutorialScene =
    stepBinding != null
      ? TUTORIAL_DIALOGUE_SCENES[dialogueSceneOverride ?? stepBinding.sceneId] ??
        TUTORIAL_DIALOGUE_SCENES[stepBinding.sceneId]
      : null;

  const activeDynamicOutcomeScene =
    !isTutorial && scenarioOutcomeSceneId
      ? DYNAMIC_SCENARIO_SCENES[scenarioOutcomeSceneId] ?? null
      : null;

  const activeDynamicDef =
    !isTutorial && !activeDynamicOutcomeScene && activeScenarioId
      ? DYNAMIC_SCENARIOS_BY_ID[activeScenarioId] ?? null
      : null;

  const activeDynamicScene =
    activeDynamicDef != null ? DYNAMIC_SCENARIO_SCENES[activeDynamicDef.id] ?? null : null;

  const activeProScene =
    game && !isTutorial && !activeDynamicOutcomeScene && !activeDynamicScene && postTutorialDialogueSceneId
      ? TUTORIAL_DIALOGUE_SCENES[postTutorialDialogueSceneId] ?? null
      : null;

  const activeStoryBeatDialogue =
    game &&
    !isTutorial &&
    !activeDynamicOutcomeScene &&
    !activeDynamicScene &&
    !activeProScene &&
    game.activeStoryBeat
      ? STORY_BEAT_DIALOGUES[game.activeStoryBeat]
      : null;

  let turns: DialogueTurn[] = [];
  let activeSceneKey = '';
  let headerBadge = '';

  if (activeTutorialScene && stepBinding) {
    turns = activeTutorialScene.turns;
    activeSceneKey = `step${stepBinding.step}_${activeTutorialScene.id}`;
    headerBadge = activeTutorialScene.isDeepDive
      ? `Tanya Detail · ${activeTutorialScene.title.replace(/^Penjelasan\s*·\s*/i, '')}`
      : stepBinding.objective;
  } else if (activeDynamicOutcomeScene) {
    turns = activeDynamicOutcomeScene.turns;
    activeSceneKey = `sc_out_${activeDynamicOutcomeScene.id}`;
    headerBadge = activeDynamicOutcomeScene.title.replace(/^Hasil\s+/i, '');
  } else if (activeDynamicScene && activeDynamicDef) {
    turns = activeDynamicScene.turns;
    activeSceneKey = `sc_${activeDynamicDef.id}`;
    headerBadge = `Skenario #${activeDynamicDef.number} · ${activeDynamicDef.title}`;
  } else if (activeProScene) {
    turns = activeProScene.turns;
    activeSceneKey = `pro_${activeProScene.id}`;
    headerBadge = activeProScene.title.replace(/^(Act 7\s*·\s*|Mekanik Pro \d+\s*·\s*)/i, 'Panduan Pro · ');
  } else if (activeStoryBeatDialogue && game?.activeStoryBeat) {
    turns = activeStoryBeatDialogue.turns;
    activeSceneKey = `beat_${game.activeStoryBeat}`;
    headerBadge = activeStoryBeatDialogue.title;
  }

  const hasUrgentChat = turns.length > 0;
  const effectivePhoneApp: PhoneAppId = phoneApp ?? (hasUrgentChat ? 'chat' : 'home');
  const safeTurnIndex = Math.max(0, Math.min(dialogueTurnIndex, Math.max(0, turns.length - 1)));
  const isLastTurn = turns.length === 0 || safeTurnIndex >= turns.length - 1;
  const isCollapsed = dialogueMinimized;
  const isChatVisible =
    Boolean(game) &&
    hasUrgentChat &&
    effectivePhoneApp === 'chat' &&
    chatView === 'group' &&
    !isCollapsed;

  // Reset SepurChat back to main chat list menu whenever leaving SepurChat
  useEffect(() => {
    if (effectivePhoneApp !== 'chat') {
      setChatView('list');
    }
  }, [effectivePhoneApp]);

  // Natural staggered chat message arrival (typing indicator -> next bubble)
  useEffect(() => {
    if (!isChatVisible || isLastTurn) return;
    const timer = window.setTimeout(() => {
      nextDialogueTurn(turns.length);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [isChatVisible, isLastTurn, safeTurnIndex, turns.length, nextDialogueTurn]);

  // Position scroll cleanly at the FIRST message of a newly arrived chat scene (NEVER auto-scroll to bottom!)
  useEffect(() => {
    if (!isChatVisible || !activeSceneKey) {
      lastPositionedSceneRef.current = '';
      return;
    }
    if (lastPositionedSceneRef.current === activeSceneKey) return;
    lastPositionedSceneRef.current = activeSceneKey;
    if (chatHistory.length === 0) {
      if (messagesScrollRef.current) messagesScrollRef.current.scrollTop = 0;
    } else {
      firstNewTurnRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  }, [isChatVisible, activeSceneKey, chatHistory.length]);

  useEffect(() => {
    if (chatView === 'ai' && aiMessagesScrollRef.current) {
      aiMessagesScrollRef.current.scrollTop = aiMessagesScrollRef.current.scrollHeight;
    }
  }, [chatView, aiMessages.length, aiLoading]);

  if (!game) return null;

  const goHome = () => {
    setQuickShadeOpen(false);
    setChatView('list');
    setPhoneApp('home');
  };

  const goBack = () => {
    if (quickShadeOpen) setQuickShadeOpen(false);
    else if (effectivePhoneApp === 'chat' && (chatView === 'group' || chatView === 'ai')) setChatView('list');
    else if (effectivePhoneApp !== 'home') goHome();
    else setDialogueMinimized(true);
  };

  const openGuide = () => {
    setQuickShadeOpen(false);
    setPhoneApp('guide');
  };

  const resumeChat = () => {
    setQuickShadeOpen(false);
    setChatView('group');
    setPhoneApp('chat');
  };

  const tutorialActionLabel = missingResearch.length ? 'Buka R&D' : stepBinding?.primaryCtaLabel;

  const startSwipe = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' || !event.isPrimary || !(event.target instanceof Element) ||
        event.target.closest('input, select, textarea, [contenteditable]')) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    gestureRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      edge: event.clientX - bounds.left < 26,
      shade: Boolean(event.target.closest('.phone-status-bar, .oneui-shade-head')),
      target: event.target.closest('button') ?? event.target,
    };
  };

  const finishSwipe = (event: PointerEvent<HTMLDivElement>) => {
    const start = gestureRef.current;
    gestureRef.current = null;
    if (!start || start.id !== event.pointerId) return;
    const action = getPhoneSwipeAction({
      dx: event.clientX - start.x,
      dy: event.clientY - start.y,
      fromEdge: start.edge,
      fromShade: start.shade,
      shadeOpen: quickShadeOpen,
      home: effectivePhoneApp === 'home',
    });
    if (!action) return;
    if (action === 'back') goBack();
    else if (action === 'tools-page' || action === 'main-page') setHomePage(action === 'tools-page' ? 1 : 0);
    else setQuickShadeOpen(action === 'open-shade');
    swipeClickRef.current = { target: start.target, time: performance.now() };
  };

  const clock = formatSimClock(game.simTimeSec);
  const timeLabel = clock.hhmm;
  const activeTsrCount = (game.speedRestrictions ?? []).filter(
    (r) => r.expiresAtSimSec > game.simTimeSec
  ).length;

  const visibleTurns = turns.slice(0, safeTurnIndex + 1);
  const typingTurn = !isLastTurn ? turns[safeTurnIndex + 1] : null;
  const typingMeta = typingTurn ? ADVISOR_META[typingTurn.speaker] : null;

  // Strictly 2 clean reply options per tutorial beat: 1 Setuju + 1 Tanya jika masih bingung
  const buildTutorialReplyOptions = (): ChatReplyOption[] => {
    if (!activeTutorialScene || !stepBinding) return [];

    // Inside a deep-dive explanation -> 1 Setuju praktik + 1 Kembali ke arahan tahap
    if (activeTutorialScene.isDeepDive) {
      return [
        {
          ...DEEPDIVE_RETURN_VARIANTS[0],
          hint: stepBinding.step === 1 ? 'Setuju · Terima mandat' : `Setuju · ${stepBinding.primaryCtaLabel}`,
          nextSceneId: stepBinding.step === 1 ? 'Act0_02_Mandat' : undefined,
        },
        {
          ...DEEPDIVE_RETURN_VARIANTS[1],
          hint: 'Kembali',
          nextSceneId: stepBinding.sceneId,
        },
      ];
    }

    // Step 1 second scene (Mandat diterima) -> 1 Setuju mulai Step 2 + 1 Tanya ulang
    if (stepBinding.step === 1 && activeTutorialScene.id === 'Act0_02_Mandat') {
      return MANDAT_REPLY_VARIANTS;
    }

    // Standard tutorial step -> strictly 1 Agree reply + 1 Ask-if-confused reply
    return [stepBinding.agreeReply, stepBinding.helpReply];
  };

  const handleTutorialReplyClick = (reply: ChatReplyOption) => {
    if (!activeTutorialScene || !stepBinding) return;

    // Archive current scene's advisor messages + player's chosen outgoing bubble in persistent chat history
    appendChatMessages([
      ...turnsToHistoryMessages(turns, activeSceneKey, timeLabel),
      makePlayerMessage(reply.text, timeLabel),
    ]);

    // Branch inside the same phone chat (e.g. deep-dive question or Act0_01 -> Act0_02_Mandat)
    if (reply.nextSceneId && TUTORIAL_DIALOGUE_SCENES[reply.nextSceneId]) {
      setDialogueScene(reply.nextSceneId);
      return;
    }

    // Main progression action (all varied replies lead to the exact same game step!)
    if (stepBinding.advanceIntroOnPrimary) {
      sfx.milestone();
      advanceTutorialIntro();
      return;
    }

    if (stepBinding.minimizeOnPrimary) {
      const assigned = Object.values(game.trainsets).find((train) => train.routeId);
      setActivePanel(null);
      if (assigned) setSelectedTrainId(assigned.id);
      setDialogueMinimized(true);
      return;
    }

    if (missingResearch.length) {
      setActivePanel('research');
    } else if (stepBinding.step === 2 || stepBinding.step === 9) {
      openFleetAssembly();
    } else if (stepBinding.openPanel) {
      openPanelWithRouteTab(stepBinding.openPanel, stepBinding.routeTab ?? null);
    }
    setDialogueMinimized(true);
  };

  const handleProChoiceClick = (label: string, targetSceneId: string) => {
    if (!activeProScene) return;
    appendChatMessages([
      ...turnsToHistoryMessages(turns, activeSceneKey, timeLabel),
      makePlayerMessage(label, timeLabel),
    ]);
    if (targetSceneId === '__CLOSE__') {
      closePostTutorialDialogue();
      return;
    }
    if (TUTORIAL_DIALOGUE_SCENES[targetSceneId]) {
      openPostTutorialDialogue(targetSceneId);
    }
  };

  const handleStoryBeatReply = (replyText: string, openTargetPanel: boolean) => {
    if (!activeStoryBeatDialogue) return;
    appendChatMessages([
      ...turnsToHistoryMessages(turns, activeSceneKey, timeLabel),
      makePlayerMessage(replyText, timeLabel),
    ]);
    const target = activeStoryBeatDialogue.openPanel;
    dismissStoryBeat();
    if (openTargetPanel && target) {
      openPanelWithRouteTab(target);
    }
  };

  const tutorialReplies = activeTutorialScene && stepBinding ? buildTutorialReplyOptions() : [];

  return (
    <aside
      className={`phone-chat-shell${isCollapsed ? ' collapsed' : ''}`}
      role="region"
      aria-label="SepurOS / Ponsel Direksi"
    >
      {/* Side-edge slide toggle handle: right arrow '>' to expand when slid off left, left arrow '<' to collapse */}
      <button
        type="button"
        className={`phone-slide-handle${hasUrgentChat || activeTsrCount > 0 ? ' has-alert' : ''}`}
        aria-label={isCollapsed ? 'Buka layar ponsel' : 'Geser ponsel ke samping'}
        title={isCollapsed ? 'Buka ponsel' : 'Geser ke samping'}
        aria-expanded={!isCollapsed}
        onClick={() => {
          if (isCollapsed) {
            if (!hasUrgentChat && effectivePhoneApp === 'chat') {
              setPhoneApp?.('home');
            }
            setDialogueMinimized(false);
          } else {
            setDialogueMinimized(true);
          }
        }}
      >
        {isCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={16} />}
        {(hasUrgentChat || activeTsrCount > 0) && isCollapsed && (
          <span className="phone-handle-dot" aria-hidden="true" />
        )}
      </button>

      <div className="phone-bezel" inert={isCollapsed}>
        <span className="phone-side-key vol" aria-hidden="true" />
        <span className="phone-side-key pwr" aria-hidden="true" />

        <div className="phone-punch-hole" aria-hidden="true" />

        <div
          className={`phone-screen${effectivePhoneApp === 'home' || quickShadeOpen ? ' is-oneui-dark' : ''}`}
          onPointerDown={startSwipe}
          onPointerUp={finishSwipe}
          onPointerCancel={() => { gestureRef.current = null; }}
          onClickCapture={(event) => {
            const handled = swipeClickRef.current;
            swipeClickRef.current = null;
            if (handled && event.detail > 0 && event.target instanceof Element &&
                event.target.closest('button') === handled.target && performance.now() - handled.time < 350) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              goBack();
            }
          }}
        >
          <button
            type="button"
            className="phone-status-bar mono"
            aria-label="Buka Panel Cepat"
            title="Panel Cepat / Notifikasi"
            aria-expanded={quickShadeOpen}
            onClick={() => setQuickShadeOpen((prev) => !prev)}
          >
            <span>{timeLabel}</span>
            <span className="phone-status-icons">
              <Bell size={12} aria-hidden="true" />
            </span>
          </button>

          {quickShadeOpen && (
            <div className="oneui-quick-shade" role="region" aria-label="Panel Cepat">
              <div className="oneui-shade-head">
                <strong className="mono">{timeLabel}</strong>
                <span>Hari {clock.day} · WIB</span>
                <button
                  type="button"
                  className="oneui-shade-close"
                  aria-label="Tutup Panel Cepat"
                  onClick={() => setQuickShadeOpen(false)}
                >
                  <X size={13} />
                </button>
              </div>

              <div className="oneui-quick-tiles">
                <button
                  type="button"
                  className={`oneui-qtile${!muted ? ' on' : ''}`}
                  onClick={() => toggleMute?.()}
                >
                  <span className="oneui-qtile-circle">
                    {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                  </span>
                  <span>{muted ? 'Senyap' : 'Suara'}</span>
                </button>
                <button
                  type="button"
                  className="oneui-qtile on"
                  onClick={() => {
                    setQuickShadeOpen(false);
                    setPhoneApp?.('radar');
                  }}
                >
                  <span className="oneui-qtile-circle">
                    <Radio size={15} />
                  </span>
                  <span>Radar KA</span>
                </button>
                <button
                  type="button"
                  className="oneui-qtile"
                  onClick={openGuide}
                >
                  <span className="oneui-qtile-circle">
                    <Sparkles size={15} />
                  </span>
                  <span>Panduan</span>
                </button>
                <button
                  type="button"
                  className={`oneui-qtile${activeTsrCount > 0 ? ' on' : ''}`}
                  onClick={() => {
                    setQuickShadeOpen(false);
                    setPhoneApp?.('taspat');
                  }}
                >
                  <span className="oneui-qtile-circle">
                    <Gauge size={15} />
                  </span>
                  <span>TASPAT</span>
                </button>
              </div>

              <div className="oneui-notif-stack">
                <button
                  type="button"
                  className="oneui-notif-card"
                  onClick={() => {
                    setQuickShadeOpen(false);
                    setChatView('list');
                    setPhoneApp?.('chat');
                  }}
                >
                  <span className="oneui-notif-ico green">
                    <MessageCircle size={13} />
                  </span>
                  <div className="oneui-notif-body">
                    <div>
                      <strong>SepurChat</strong>
                      <span className="mono">{timeLabel}</span>
                    </div>
                    <p>
                      {hasUrgentChat
                        ? stepBinding?.objective ?? headerBadge
                        : 'Grup Direksi Operasi siap menerima laporan'}
                    </p>
                  </div>
                </button>

                {activeTsrCount > 0 && (
                  <button
                    type="button"
                    className="oneui-notif-card"
                    onClick={() => {
                      setQuickShadeOpen(false);
                      setPhoneApp?.('taspat');
                    }}
                  >
                    <span className="oneui-notif-ico amber">
                      <Bell size={13} />
                    </span>
                    <div className="oneui-notif-body">
                      <div>
                        <strong>TASPAT</strong>
                        <span className="mono">{activeTsrCount} aktif</span>
                      </div>
                      <p>Pembatasan kecepatan operasional sedang berlangsung</p>
                    </div>
                  </button>
                )}
              </div>
            </div>
          )}

          <div
            className="phone-app-viewport"
            data-app={effectivePhoneApp}
            key={effectivePhoneApp === 'chat' ? `chat-${chatView}` : effectivePhoneApp}
            inert={quickShadeOpen}
          >
          {effectivePhoneApp === 'home' ? (
            <PhoneHomeScreen
              game={game}
              hasUrgentChat={hasUrgentChat}
              urgentChatLabel={stepBinding ? stepBinding.objective : headerBadge}
              onOpenApp={(app) => {
                if (app === 'chat') setChatView('list');
                setPhoneApp?.(app);
              }}
              page={homePage}
              onChangePage={setHomePage}
              onOpenGuide={openGuide}
              onResumeChat={resumeChat}
              onMinimize={() => setDialogueMinimized(true)}
            />
          ) : effectivePhoneApp === 'guide' ? (
            <PhoneOperationsGuide
              game={game}
              onBack={goHome}
              onResumeGuide={resumeChat}
              onOpenLessons={() => {
                openPostTutorialDialogue(POST_TUTORIAL_PRO_HUB_SCENE_ID);
                setChatView('group');
              }}
            />
          ) : effectivePhoneApp === 'social' ? (
            <SocialMediaApp
              game={game}
              onBack={() => setPhoneApp?.('home')}
              onMinimize={() => setDialogueMinimized(true)}
            />
          ) : effectivePhoneApp === 'travelin' ? (
            <TravelinApp
              game={game}
              onBack={() => setPhoneApp?.('home')}
              onMinimize={() => setDialogueMinimized(true)}
            />
          ) : effectivePhoneApp === 'stations' ? (
            <StationDatabaseApp
              game={game}
              onBack={() => setPhoneApp?.('home')}
              onMinimize={() => setDialogueMinimized(true)}
            />
          ) : effectivePhoneApp === 'radar' ? (
            <TrainRadarApp
              game={game}
              onBack={() => setPhoneApp?.('home')}
              onMinimize={() => setDialogueMinimized(true)}
            />
          ) : effectivePhoneApp === 'taspat' ? (
            <TaspatMonitorApp
              game={game}
              onBack={() => setPhoneApp?.('home')}
              onMinimize={() => setDialogueMinimized(true)}
            />
          ) : effectivePhoneApp === 'demand' ? (
            <DemandPulseApp
              game={game}
              onBack={() => setPhoneApp?.('home')}
              onMinimize={() => setDialogueMinimized(true)}
            />
          ) : effectivePhoneApp === 'calc' ? (
            <FareFuelCalcApp
              game={game}
              onBack={() => setPhoneApp?.('home')}
              onMinimize={() => setDialogueMinimized(true)}
            />
          ) : chatView === 'list' ? (
            (() => {
              const latestGroupPreview =
                stepBinding?.objective ??
                turns[0]?.text ??
                chatHistory[chatHistory.length - 1]?.text ??
                'Siap menerima laporan operasional rel Jawa.';
              const qChat = chatSearch.trim().toLowerCase();
              const threads = [
                {
                  id: 'direksi',
                  title: 'Grup Direksi Operasi',
                  preview: latestGroupPreview,
                  time: timeLabel,
                  unreadCount: hasUrgentChat ? Math.max(1, turns.length) : 0,
                  isGroup: true,
                  onOpen: () => {
                    sfx.click();
                    setChatView('group');
                  },
                },
                {
                  id: 'ai_assistant',
                  title: 'Asisten Direksi AI',
                  preview:
                    aiMessages[aiMessages.length - 1]?.text ??
                    'Tanya GAPEKA, keterlambatan, solar, laba & R&D',
                  time: 'AI',
                  unreadCount: 0,
                  isGroup: true,
                  onOpen: () => {
                    sfx.click();
                    setChatView('ai');
                  },
                },
                {
                  id: 'panduan',
                  title: 'Panduan Mekanik Pro',
                  preview: 'Dinas Idle, GAPEKA, Keuangan & Reputasi',
                  time: 'Info',
                  unreadCount: 0,
                  isGroup: false,
                  onOpen: () => {
                    sfx.click();
                    openPostTutorialDialogue(POST_TUTORIAL_PRO_HUB_SCENE_ID);
                    setChatView('group');
                  },
                },
                {
                  id: 'taspat',
                  title: 'Saluran Info TASPAT',
                  preview:
                    activeTsrCount > 0
                      ? `${activeTsrCount} pembatasan kecepatan aktif di lintas`
                      : 'Semua lintas bebas pembatasan kecepatan',
                  time: activeTsrCount > 0 ? 'Aktif' : 'Aman',
                  unreadCount: activeTsrCount,
                  isGroup: false,
                  onOpen: () => {
                    sfx.click();
                    setPhoneApp('taspat');
                  },
                },
              ].filter((t) => {
                if (chatFilter === 'unread' && t.unreadCount === 0) return false;
                if (chatFilter === 'groups' && !t.isGroup) return false;
                if (qChat && !`${t.title} ${t.preview}`.toLowerCase().includes(qChat)) return false;
                return true;
              });

              return (
                <div className="wa-list-shell">
                  <div className="wa-list-header">
                    <strong>SepurChat</strong>
                    <button
                      type="button"
                      className="phone-header-btn"
                      aria-label="Geser ponsel ke samping"
                      title="Geser ke samping"
                      onClick={() => setDialogueMinimized(true)}
                    >
                      <ChevronLeft size={15} />
                    </button>
                  </div>

                  <div className="wa-list-search-wrap">
                    <div className="wa-list-search">
                      <Search size={13} />
                      <input
                        type="text"
                        value={chatSearch}
                        onChange={(e) => setChatSearch(e.target.value)}
                        placeholder="Cari percakapan..."
                      />
                    </div>

                    <div className="wa-list-filters">
                      {(
                        [
                          ['all', 'Semua'],
                          ['unread', 'Belum dibaca'],
                          ['groups', 'Grup'],
                        ] as const
                      ).map(([fid, flabel]) => (
                        <button
                          key={fid}
                          type="button"
                          className={`wa-filter-pill${chatFilter === fid ? ' active' : ''}`}
                          onClick={() => setChatFilter(fid)}
                        >
                          {flabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="wa-thread-list" role="list" aria-label="Daftar Obrolan SepurChat">
                    {threads.length === 0 ? (
                      <div className="wa-thread-empty">Tidak ada percakapan cocok</div>
                    ) : (
                      threads.map((th) => (
                        <button
                          key={th.id}
                          type="button"
                          className="wa-thread-row"
                          onClick={th.onOpen}
                        >
                          {th.id === 'direksi' ? (
                            <div className="wa-thread-avatar-group" aria-hidden="true">
                              <AdvisorPortrait advisor="wibowo" size={32} />
                            </div>
                          ) : th.id === 'ai_assistant' ? (
                            <span className="wa-thread-avatar-ico ai" aria-hidden="true">
                              <Bot size={16} />
                            </span>
                          ) : th.id === 'panduan' ? (
                            <span className="wa-thread-avatar-ico indigo" aria-hidden="true">
                              <Sparkles size={16} />
                            </span>
                          ) : (
                            <span className="wa-thread-avatar-ico amber" aria-hidden="true">
                              <Gauge size={16} />
                            </span>
                          )}

                          <div className="wa-thread-copy">
                            <div className="wa-thread-top">
                              <strong>{th.title}</strong>
                              <span className={`mono${th.unreadCount > 0 ? ' unread' : ''}`}>
                                {th.time}
                              </span>
                            </div>
                            <div className="wa-thread-bottom">
                              <p>{th.preview}</p>
                              {th.unreadCount > 0 && (
                                <span className="wa-unread-pill mono">{th.unreadCount}</span>
                              )}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              );
            })()
          ) : chatView === 'ai' ? (
            (() => {
              const quickPrompts = buildQuickPromptSuggestions(game);
              const remainingQuota = Math.max(0, AI_LIMITS.dailyQuota - aiQuotaUsedToday);
              const submitAiDraft = (customText?: string) => {
                const payload = (customText ?? aiDraft).trim();
                if (!payload || aiLoading || !sendAiAdvisorMessage) return;
                sfx.click();
                if (!customText) setAiDraft('');
                void sendAiAdvisorMessage(payload);
              };

              return (
                <>
                  <div className="phone-chat-header wa-header">
                    <button
                      type="button"
                      className="phone-wa-back"
                      title="Kembali ke Daftar Chat"
                      aria-label="Kembali ke Daftar Chat"
                      onClick={() => setChatView('list')}
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <span className="wa-thread-avatar-ico ai compact" aria-hidden="true">
                      <Bot size={15} />
                    </span>
                    <div className="phone-chat-title">
                      <strong>Asisten Direksi AI</strong>
                      <span className={aiLoading ? 'typing' : ''}>
                        {aiLoading
                          ? 'Menganalisis data operasi...'
                          : `Operasi Live · Sisa ${remainingQuota}/${AI_LIMITS.dailyQuota}`}
                      </span>
                    </div>
                    <div className="phone-header-actions">
                      {aiMessages.length > 0 && (
                        <button
                          type="button"
                          className="phone-head-btn"
                          title="Bersihkan percakapan AI"
                          aria-label="Bersihkan percakapan AI"
                          onClick={() => {
                            sfx.click();
                            clearAiMessages?.();
                          }}
                        >
                          <RotateCcw size={13} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="ai-advisor-strip" role="tablist" aria-label="Pilih Advisor AI">
                    {(
                      [
                        ['auto', 'Auto'],
                        ['wibowo', 'Wibowo'],
                        ['hendra', 'Hendra'],
                        ['rania', 'Rania'],
                      ] as Array<[AdvisorPreference, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={aiSelectedAdvisor === id}
                        className={`ai-advisor-pill${aiSelectedAdvisor === id ? ' active' : ''}`}
                        onClick={() => {
                          sfx.click();
                          setAiSelectedAdvisor?.(id);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="phone-chat-messages wa-wallpaper" ref={aiMessagesScrollRef}>
                    <div className="chat-day-divider">
                      <span>Khusus Koordinasi Indonesia Railway Manager</span>
                    </div>

                    {aiMessages.length === 0 && (
                      <div className="ai-welcome-card">
                        <strong>Tim Direksi AI Siap Membantu</strong>
                        <p>
                          Tanyakan penyebab keterlambatan KA, efisiensi BOPO &amp; tarif, stok
                          solar, jadwal Maintenance P1–PA, atau prioritas R&amp;D berdasarkan data
                          live perusahaan Anda.
                        </p>
                      </div>
                    )}

                    {aiMessages.map((msg) => {
                      if (msg.sender === 'player') {
                        return (
                          <div key={msg.id} className="chat-row outgoing">
                            <div className="chat-bubble outgoing">
                              <p className="chat-bubble-text">
                                <RichDialogueText spans={msg.spans} />
                              </p>
                              <div className="chat-bubble-meta outgoing mono">
                                <span>{msg.timeLabel}</span>
                                <CheckCheck size={12} />
                              </div>
                            </div>
                          </div>
                        );
                      }

                      const advMeta = ADVISOR_META[msg.sender];
                      const nameColor =
                        msg.sender === 'wibowo'
                          ? '#0369a1'
                          : msg.sender === 'hendra'
                            ? '#b45309'
                            : '#15803d';

                      return (
                        <div key={msg.id} className="chat-row incoming">
                          <div className="chat-avatar">
                            <AdvisorPortrait advisor={msg.sender} size={30} />
                          </div>
                          <div className="chat-bubble incoming">
                            <div className="chat-sender-row">
                              <strong style={{ color: nameColor }}>{advMeta.name}</strong>
                              {msg.source === 'offline_fallback' && (
                                <span className="ai-source-tag offline">Lokal</span>
                              )}
                              {msg.source === 'guardrail' && (
                                <span className="ai-source-tag guard">Protokol</span>
                              )}
                            </div>
                            <p className="chat-bubble-text ai-multiline">
                              <RichDialogueText spans={msg.spans} />
                            </p>
                            {msg.actions && msg.actions.length > 0 && (
                              <div className="ai-action-chip-row">
                                {msg.actions.map((act, idx) => (
                                  <button
                                    key={`${msg.id}_act_${idx}`}
                                    type="button"
                                    className="ai-action-chip"
                                    onClick={() => runAiAction?.(act)}
                                  >
                                    <span>{act.label}</span>
                                    <ExternalLink size={11} />
                                  </button>
                                ))}
                              </div>
                            )}
                            <div className="chat-bubble-meta mono">
                              <span>{msg.timeLabel}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {aiLoading && (
                      <div className="chat-row incoming">
                        <div className="chat-avatar">
                          <AdvisorPortrait
                            advisor={aiSelectedAdvisor === 'auto' ? 'wibowo' : aiSelectedAdvisor}
                            size={30}
                          />
                        </div>
                        <div className="chat-bubble typing-bubble">
                          <span className="typing-label">Direksi AI menganalisis</span>
                          <span className="typing-dots" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="phone-reply-composer wa-composer ai-composer">
                    <div className="ai-quick-prompts" aria-label="Pertanyaan cepat">
                      {quickPrompts.map((qp) => (
                        <button
                          key={qp.id}
                          type="button"
                          className="ai-quick-chip"
                          disabled={aiLoading}
                          onClick={() => submitAiDraft(qp.prompt)}
                        >
                          <Sparkles size={11} />
                          <span>{qp.label}</span>
                        </button>
                      ))}
                    </div>

                    <form
                      className="ai-input-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitAiDraft();
                      }}
                    >
                      <input
                        type="text"
                        className="ai-text-input"
                        value={aiDraft}
                        maxLength={AI_LIMITS.maxInputChars}
                        disabled={aiLoading}
                        onChange={(e) => setAiDraft(e.target.value)}
                        placeholder="Tanya GAPEKA, solar, tarif, R&D..."
                        aria-label="Tanya Asisten Direksi AI"
                      />
                      <button
                        type="submit"
                        className="ai-send-btn"
                        disabled={aiLoading || !aiDraft.trim()}
                        aria-label="Kirim ke Asisten Direksi AI"
                      >
                        <SendHorizontal size={15} />
                      </button>
                    </form>
                    {aiDraft.length > 260 && (
                      <div className="ai-char-counter mono">
                        {aiDraft.length}/{AI_LIMITS.maxInputChars}
                      </div>
                    )}
                  </div>
                </>
              );
            })()
          ) : (
            <>
              {/* WhatsApp-Style Chat Header (NO progress bar!) */}
              <div className="phone-chat-header wa-header">
                <button
                  type="button"
                  className="phone-wa-back"
                  title="Kembali ke Daftar Chat"
                  aria-label="Kembali ke Daftar Chat"
                  onClick={() => setChatView('list')}
                >
                  <ChevronLeft size={18} />
                </button>
                <div className="phone-group-avatars" aria-hidden="true">
                  <AdvisorPortrait advisor="wibowo" size={28} />
                  <AdvisorPortrait advisor="hendra" size={28} />
                  <AdvisorPortrait advisor="rania" size={28} />
                </div>
                <div className="phone-chat-title">
                  <strong>Grup Direksi Operasi</strong>
                  <span className={typingMeta ? 'typing' : ''}>
                    {typingMeta
                      ? `${typingMeta.name} sedang mengetik...`
                      : 'Pak Wibowo, Pak Hendra, Rania'}
                  </span>
                </div>
                <div className="phone-header-actions">
                  {stepBinding ? (
                    <button
                      type="button"
                      className="phone-skip-btn"
                      onClick={() => {
                        sfx.click();
                        setSkipPrompt((open) => !open);
                      }}
                      aria-expanded={skipPrompt}
                    >
                      <FastForward size={11} /> Lewati
                    </button>
                  ) : hasUrgentChat ? (
                    <button
                      type="button"
                      className="phone-head-btn"
                      title="Tutup chat"
                      aria-label="Tutup dialog"
                      onClick={() => {
                        sfx.click();
                        if (activeDynamicOutcomeScene) closeScenarioOutcome(false);
                        else if (activeDynamicScene) dismissScenario();
                        else if (activeProScene) closePostTutorialDialogue();
                        else dismissStoryBeat();
                      }}
                    >
                      <X size={14} />
                    </button>
                  ) : null}
                </div>
              </div>

          {/* Scrollable WhatsApp Chat Message Feed */}
          <div className="phone-chat-messages wa-wallpaper" ref={messagesScrollRef}>
            {!hasUrgentChat && chatHistory.length === 0 && (
              <div className="chat-day-divider">
                <span>Belum ada pesan baru</span>
              </div>
            )}
            {/* Persisted chat history from earlier turns / steps */}
            {chatHistory.map((msg) => {
              if (msg.sender === 'player') {
                return (
                  <div key={msg.id} className="chat-row outgoing">
                    <div className="chat-bubble outgoing">
                      <p className="chat-bubble-text">
                        <RichDialogueText spans={msg.spans} />
                      </p>
                      <div className="chat-bubble-meta outgoing mono">
                        <span>{msg.timeLabel ?? timeLabel}</span>
                        <CheckCheck size={12} />
                      </div>
                    </div>
                  </div>
                );
              }
              if (msg.sender === 'system') {
                return (
                  <div key={msg.id} className="chat-day-divider">
                    <span>{msg.text}</span>
                  </div>
                );
              }
              const advMeta = ADVISOR_META[msg.sender];
              return (
                <div key={msg.id} className="chat-row incoming past">
                  <div className="chat-avatar">
                    <AdvisorPortrait advisor={msg.sender} size={30} />
                  </div>
                  <div className="chat-bubble incoming">
                    <div className="chat-sender-row">
                      <strong style={{ color: advMeta.accent === '#38bdf8' ? '#0369a1' : advMeta.accent === '#f59e0b' ? '#b45309' : '#15803d' }}>
                        {advMeta.name}
                      </strong>
                    </div>
                    <p className="chat-bubble-text">
                      <RichDialogueText spans={msg.spans} />
                    </p>
                    <div className="chat-bubble-meta mono">
                      <span>{msg.timeLabel ?? timeLabel}</span>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Current Section Date/Context Pill */}
            {hasUrgentChat && (
              <div className="chat-day-divider" ref={firstNewTurnRef}>
                <span>{headerBadge}</span>
              </div>
            )}

            {/* Active Scene Revealed Advisor Bubbles */}
            {visibleTurns.map((turn) => {
              const advMeta = ADVISOR_META[turn.speaker];
              const nameColor =
                turn.speaker === 'wibowo'
                  ? '#0369a1'
                  : turn.speaker === 'hendra'
                    ? '#b45309'
                    : '#15803d';
              return (
                <div key={turn.id} className="chat-row incoming">
                  <div className="chat-avatar">
                    <AdvisorPortrait advisor={turn.speaker} size={30} />
                  </div>
                  <div className="chat-bubble incoming">
                    <div className="chat-sender-row">
                      <strong style={{ color: nameColor }}>{advMeta.name}</strong>
                    </div>
                    <p className="chat-bubble-text">
                      <RichDialogueText spans={turn.spans} />
                    </p>
                    <div className="chat-bubble-meta mono">
                      <span>{timeLabel}</span>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Typing Indicator Bubble while next advisor message is arriving */}
            {typingTurn && typingMeta && (
              <div className="chat-row incoming">
                <div className="chat-avatar">
                  <AdvisorPortrait advisor={typingTurn.speaker} size={30} />
                </div>
                <button
                  type="button"
                  className="chat-bubble typing-bubble"
                  onClick={() => nextDialogueTurn(turns.length)}
                  title="Ketuk untuk tampilkan pesan langsung"
                >
                  <span className="typing-label">{typingMeta.name} mengetik</span>
                  <span className="typing-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                </button>
              </div>
            )}
          </div>

          <div className="phone-reply-composer wa-composer">
            {skipPrompt && stepBinding ? (
              <div className="phone-reply-list">
                <p className="phone-action-impact">Lewati sisa onboarding. Progres perusahaan yang sudah tercatat tetap tersimpan.</p>
                <button type="button" className="game-btn danger" onClick={skipTutorial}>Lewati Onboarding</button>
                <button type="button" className="game-btn" onClick={() => setSkipPrompt(false)}>Lanjutkan Panduan</button>
              </div>
            ) : !isLastTurn ? (
              <button
                type="button"
                className="phone-fast-next-btn"
                onClick={() => nextDialogueTurn(turns.length)}
              >
                Pesan berikutnya ({safeTurnIndex + 1}/{turns.length})
              </button>
            ) : activeTutorialScene && stepBinding ? (
              <div className="phone-reply-list">
                {tutorialReplies.map((reply) => (
                  <button
                    key={reply.id}
                    type="button"
                    className={`phone-reply-chip ${reply.kind === 'question' ? 'question' : 'main'}`}
                    onClick={() => handleTutorialReplyClick(reply)}
                  >
                    <span className="phone-reply-body">
                      {reply.kind === 'main' && (
                        <>
                          <strong className="phone-action-label">
                            {reply.nextSceneId ? 'Baca Mandat' : tutorialActionLabel}
                          </strong>
                          <small className="phone-action-impact">
                            {missingResearch.length
                              ? `Penuhi komponen dan buka ${missingResearch.map((node) => node.title).join(', ')}. Setelah itu, kembali ke Armada.`
                              : reply.nextSceneId
                                ? 'Buka arahan berikutnya di SepurChat.'
                                : stepBinding.consequence}
                          </small>
                        </>
                      )}
                      {reply.kind === 'question' && <span className="phone-reply-text">{reply.hint ?? 'Tanya Detail'}</span>}
                    </span>
                    <span className="phone-reply-icon">
                      {reply.kind === 'question' ? (
                        <HelpCircle size={14} />
                      ) : (
                        <SendHorizontal size={14} />
                      )}
                    </span>
                  </button>
                ))}
              </div>
            ) : activeDynamicOutcomeScene ? (
              <div className="phone-reply-list">
                {scenarioOutcomeOpenTarget?.panel && (
                  <button
                    type="button"
                    className="phone-reply-chip main"
                    onClick={() => {
                      appendChatMessages([
                        ...turnsToHistoryMessages(turns, activeSceneKey, timeLabel),
                        makePlayerMessage('Siap, saya langsung buka menunya sekarang!', timeLabel),
                      ]);
                      closeScenarioOutcome(true);
                    }}
                  >
                    <span className="phone-reply-body">
                      <span className="phone-reply-text">
                        Buka {PANEL_LABELS[scenarioOutcomeOpenTarget.panel as keyof typeof PANEL_LABELS] ?? 'Panel Operasi'}
                      </span>
                    </span>
                    <span className="phone-reply-icon">
                      <SendHorizontal size={14} />
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  className={`phone-reply-chip ${scenarioOutcomeOpenTarget?.panel ? 'question' : 'main'}`}
                  onClick={() => {
                    appendChatMessages([
                      ...turnsToHistoryMessages(turns, activeSceneKey, timeLabel),
                      makePlayerMessage('Oke tim, terima kasih laporannya!', timeLabel),
                    ]);
                    closeScenarioOutcome(false);
                  }}
                >
                  <span className="phone-reply-body">
                    <span className="phone-reply-text">Oke tim, terima kasih laporannya!</span>
                  </span>
                  <span className="phone-reply-icon">
                    <Check size={14} />
                  </span>
                </button>
              </div>
            ) : activeDynamicScene && activeDynamicDef ? (
              <div className="phone-reply-list">
                {activeDynamicDef.id === 'SC11_Overheat' && Object.values(game.trainsets).some((train) => train.status === 'breakdown') && (
                  <button type="button" className="game-btn" onClick={openGuide}>Buka Penanganan KA</button>
                )}
                {activeDynamicScene.choices.map((ch, idx) => {
                  const eff =
                    activeDynamicDef.choiceEffects.find(
                      (e) => e.outcomeSceneId === ch.targetSceneId
                    ) ?? activeDynamicDef.choiceEffects[idx];
                  return (
                    <button
                      key={ch.targetSceneId}
                      type="button"
                      className={`phone-reply-chip ${idx === 0 ? 'main' : 'question'}`}
                      onClick={() => {
                        appendChatMessages([
                          ...turnsToHistoryMessages(turns, activeSceneKey, timeLabel),
                          makePlayerMessage(ch.label, timeLabel),
                        ]);
                        resolveScenarioChoice(
                          activeDynamicDef.id,
                          eff?.outcomeSceneId ?? ch.targetSceneId,
                          eff?.openPanel ?? null,
                          eff?.routeTab ?? null
                        );
                      }}
                    >
                      <span className="phone-reply-body">
                        <span className="phone-reply-text">{ch.label}</span>
                        {eff && <small className="phone-action-impact">{getScenarioConsequence(game, eff)}</small>}
                      </span>
                      <span className="phone-reply-icon">
                        <SendHorizontal size={14} />
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : activeProScene ? (
              <div className="phone-reply-list">
                {activeProScene.id === 'Ending_Tutorial_Lulus' ? (
                  <>
                    <button
                      type="button"
                      className="phone-reply-chip main"
                      onClick={() =>
                        handleProChoiceClick(
                          'Terima kasih tim! Siap memimpin jaringan kereta Jawa!',
                          '__CLOSE__'
                        )
                      }
                    >
                      <span className="phone-reply-body">
                        <span className="phone-reply-text">
                          Terima kasih tim! Siap memimpin jaringan kereta Jawa!
                        </span>
                      </span>
                      <span className="phone-reply-icon">
                        <Check size={14} />
                      </span>
                    </button>
                    <button
                      type="button"
                      className="phone-reply-chip question"
                      onClick={() =>
                        handleProChoiceClick(
                          'Sebentar, saya mau cek lagi daftar mekanik pro.',
                          POST_TUTORIAL_PRO_HUB_SCENE_ID
                        )
                      }
                    >
                      <span className="phone-reply-body">
                        <span className="phone-reply-text">
                          Sebentar, saya mau cek lagi daftar mekanik pro.
                        </span>
                      </span>
                      <span className="phone-reply-icon">
                        <HelpCircle size={14} />
                      </span>
                    </button>
                  </>
                ) : (
                  activeProScene.choices
                    .filter((c) => Boolean(TUTORIAL_DIALOGUE_SCENES[c.targetSceneId]))
                    .map((ch) => {
                      const isFinish = ch.targetSceneId === 'Ending_Tutorial_Lulus';
                      return (
                        <button
                          key={ch.targetSceneId}
                          type="button"
                          className={`phone-reply-chip ${isFinish ? 'main' : 'question'}`}
                          onClick={() => handleProChoiceClick(ch.label, ch.targetSceneId)}
                        >
                          <span className="phone-reply-body">
                            <span className="phone-reply-text">{ch.label}</span>
                          </span>
                          <span className="phone-reply-icon">
                            {isFinish ? <SendHorizontal size={14} /> : <HelpCircle size={14} />}
                          </span>
                        </button>
                      );
                    })
                )}
              </div>
            ) : activeStoryBeatDialogue ? (
              <div className="phone-reply-list">
                {activeStoryBeatDialogue.openPanel && (
                  <button
                    type="button"
                    className="phone-reply-chip main"
                    onClick={() =>
                      handleStoryBeatReply(
                        `Oke, saya langsung buka ${activeStoryBeatDialogue.ctaLabel ?? 'menunya'} sekarang!`,
                        true
                      )
                    }
                  >
                    <span className="phone-reply-body">
                      <span className="phone-reply-text">
                        Oke, saya langsung buka {activeStoryBeatDialogue.ctaLabel ?? 'menunya'} sekarang!
                      </span>
                    </span>
                    <span className="phone-reply-icon">
                      <SendHorizontal size={14} />
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  className="phone-reply-chip question"
                  onClick={() =>
                    handleStoryBeatReply('Siap, terima kasih laporannya tim!', false)
                  }
                >
                  <span className="phone-reply-body">
                    <span className="phone-reply-text">Siap, terima kasih laporannya tim!</span>
                  </span>
                  <span className="phone-reply-icon">
                    <Check size={14} />
                  </span>
                </button>
              </div>
            ) : !hasUrgentChat ? (
              <div className="phone-reply-list">
                <button
                  type="button"
                  className="phone-reply-chip main"
                  onClick={() => openPostTutorialDialogue(POST_TUTORIAL_PRO_HUB_SCENE_ID)}
                >
                  <span className="phone-reply-body">
                    <span className="phone-reply-text">Buka Panduan Mekanik Pro</span>
                  </span>
                  <span className="phone-reply-icon">
                    <Sparkles size={14} />
                  </span>
                </button>
              </div>
            ) : null}
          </div>
            </>
          )}
          </div>

          <nav className="oneui-nav-bar" aria-label="Navigasi SepurOS">
            <button
              type="button"
              className="oneui-nav-btn"
              aria-label="Panel Cepat"
              title="Panel Cepat"
              onClick={() => setQuickShadeOpen((prev) => !prev)}
            >
              <Bell size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="oneui-nav-btn"
              aria-label="Kembali ke Menu Utama Ponsel"
              title="Menu Utama Ponsel"
              onClick={goHome}
            >
              <House size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="oneui-nav-btn"
              aria-label="Kembali"
              title="Kembali"
              onClick={goBack}
            >
              <ChevronLeft size={15} strokeWidth={2.2} />
            </button>
          </nav>
        </div>
      </div>
    </aside>
  );
}
