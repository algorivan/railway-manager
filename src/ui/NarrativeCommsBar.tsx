import { useEffect, useRef } from 'react';
import {
  BatteryFull,
  Check,
  CheckCheck,
  FastForward,
  HelpCircle,
  LayoutGrid,
  MessageCircle,
  Minus,
  SendHorizontal,
  Signal,
  Smartphone,
  Sparkles,
  Wifi,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { formatSimClock } from '../sim/engine';
import {
  DEEPDIVE_RETURN_VARIANTS,
  MANDAT_REPLY_VARIANTS,
  POST_TUTORIAL_PRO_HUB_SCENE_ID,
  STORY_BEAT_DIALOGUES,
  TUTORIAL_DIALOGUE_SCENES,
  getTutorialStepBinding,
  parseDialogueRichSpans,
  type ChatReplyOption,
  type ChatThreadMessage,
  type DialogueTextSpan,
  type DialogueTurn,
} from '../sim/tutorialDialogue';
import {
  DYNAMIC_SCENARIOS_BY_ID,
  DYNAMIC_SCENARIO_SCENES,
} from '../sim/scenarioEvents';
import { useGameStore, type PhoneAppId } from '../store/useGameStore';
import { ADVISOR_META, AdvisorPortrait } from './AdvisorPortrait';
import {
  DemandPulseApp,
  FareFuelCalcApp,
  PhoneHomeScreen,
  StationDatabaseApp,
  TaspatMonitorApp,
  TrainRadarApp,
} from './PhoneAppsView';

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

export function NarrativeCommsBar() {
  const game = useGameStore((s) => s.game);
  const activePanel = useGameStore((s) => s.activePanel);
  const hasDrawerOpen = useGameStore((s) => Boolean(s.selectedTrainId || s.selectedStationId));
  const dialogueSceneOverride = useGameStore((s) => s.dialogueSceneOverride);
  const dialogueTurnIndex = useGameStore((s) => s.dialogueTurnIndex);
  const dialogueMinimized = useGameStore((s) => s.dialogueMinimized);
  const phoneApp = useGameStore((s) => s.phoneApp);
  const postTutorialDialogueSceneId = useGameStore((s) => s.postTutorialDialogueSceneId);
  const chatHistory = useGameStore((s) => s.chatHistory);
  const scenarioOutcomeSceneId = useGameStore((s) => s.scenarioOutcomeSceneId);
  const scenarioOutcomeOpenTarget = useGameStore((s) => s.scenarioOutcomeOpenTarget);

  const openPanelWithRouteTab = useGameStore((s) => s.openPanelWithRouteTab);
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
  const resolveScenarioChoice = useGameStore((s) => s.resolveScenarioChoice);
  const dismissScenario = useGameStore((s) => s.dismissScenario);
  const closeScenarioOutcome = useGameStore((s) => s.closeScenarioOutcome);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const tutorialStep = game?.tutorialStep ?? 'done';
  const activeStoryBeat = game?.activeStoryBeat ?? null;
  const activeScenarioId = game?.activeScenarioId ?? null;

  // Reset sub-scene / turn index whenever the engine advances to a new tutorial step
  useEffect(() => {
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

  // Reset turn index whenever a new post-tutorial story beat or dynamic scenario pops up
  useEffect(() => {
    if (activeStoryBeat || activeScenarioId) {
      useGameStore.setState({
        dialogueTurnIndex: 0,
        dialogueMinimized: false,
        phoneApp: 'chat',
      });
    }
  }, [activeStoryBeat, activeScenarioId]);

  const isTutorial = Boolean(game && game.tutorialStep !== 'done');
  const stepBinding = game && isTutorial ? getTutorialStepBinding(game.tutorialStep) : null;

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
  const isChatVisible =
    Boolean(game) &&
    hasUrgentChat &&
    effectivePhoneApp === 'chat' &&
    activePanel === null &&
    !dialogueMinimized &&
    !hasDrawerOpen;

  // Natural staggered chat message arrival (typing indicator -> next bubble)
  useEffect(() => {
    if (!isChatVisible || isLastTurn) return;
    const timer = window.setTimeout(() => {
      nextDialogueTurn(turns.length);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [isChatVisible, isLastTurn, safeTurnIndex, turns.length, nextDialogueTurn]);

  // Keep newest chat message & reply options scrolled into view
  useEffect(() => {
    if (!isChatVisible) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [isChatVisible, safeTurnIndex, chatHistory.length, activeSceneKey]);

  if (!game) return null;

  const clock = formatSimClock(game.simTimeSec);
  const timeLabel = clock.hhmm;
  const activeTsrCount = (game.speedRestrictions ?? []).filter(
    (r) => r.expiresAtSimSec > game.simTimeSec
  ).length;

  // Compact top objective strip when a full modal panel is open (if urgent tutorial/chat active)
  if (activePanel !== null) {
    if (!hasUrgentChat) return null;
    return (
      <div className="am4-tutorial-mini-strip">
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <Sparkles size={13} color="#ffffff" style={{ flexShrink: 0 }} />
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 700 }}>
            {stepBinding ? stepBinding.guidedChecklist : headerBadge}
          </span>
        </span>
        {stepBinding ? (
          <button
            type="button"
            className="am4-mini-skip"
            onClick={() => {
              sfx.click();
              skipTutorial();
            }}
          >
            Lewati
          </button>
        ) : (
          <button
            type="button"
            className="am4-mini-skip"
            onClick={() => {
              if (activeDynamicOutcomeScene) closeScenarioOutcome(false);
              else if (activeDynamicScene) dismissScenario();
              else if (activeProScene) closePostTutorialDialogue();
              else dismissStoryBeat();
            }}
          >
            Tutup
          </button>
        )}
      </div>
    );
  }

  // When a side drawer is open during active tutorial/scenario -> keep guided strip at top
  if (hasDrawerOpen && hasUrgentChat && !dialogueMinimized) {
    return (
      <div className="am4-tutorial-mini-strip">
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <Sparkles size={13} color="#ffffff" style={{ flexShrink: 0 }} />
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 700 }}>
            {stepBinding ? stepBinding.guidedChecklist : headerBadge}
          </span>
        </span>
        {stepBinding ? (
          <button
            type="button"
            className="am4-mini-skip"
            onClick={() => {
              sfx.click();
              skipTutorial();
            }}
          >
            Lewati
          </button>
        ) : (
          <button
            type="button"
            className="am4-mini-skip"
            onClick={() => {
              if (activeDynamicOutcomeScene) closeScenarioOutcome(false);
              else if (activeDynamicScene) dismissScenario();
              else if (activeProScene) closePostTutorialDialogue();
              else dismissStoryBeat();
            }}
          >
            Tutup
          </button>
        )}
      </div>
    );
  }

  // Always-available floating collapsible bottom-left Smartphone Pill
  if (dialogueMinimized || hasDrawerOpen) {
    return (
      <div className="phone-minimized-dock">
        <button
          type="button"
          className="phone-minimized-pill"
          aria-label={hasUrgentChat ? 'Buka SepurChat' : 'Buka Menu Ponsel SepurOS'}
          onClick={() => {
            if (!hasUrgentChat && effectivePhoneApp === 'chat') {
              setPhoneApp?.('home');
            }
            setDialogueMinimized(false);
          }}
        >
          <span className="phone-mini-icon">
            <Smartphone size={15} />
          </span>
          <span className="phone-mini-copy">
            <strong>{hasUrgentChat ? 'SepurChat · Grup Direksi' : 'SepurOS · Ponsel'}</strong>
            <small>
              {hasUrgentChat
                ? stepBinding
                  ? stepBinding.objective
                  : headerBadge
                : activeTsrCount > 0
                  ? `${activeTsrCount} TASPAT · StasiunDB · Radar`
                  : 'Menu · StasiunDB · Radar'}
            </small>
          </span>
          <span className={`phone-mini-badge${hasUrgentChat ? '' : ' neutral'}`}>
            {hasUrgentChat ? (
              <>
                <MessageCircle size={12} /> Buka
              </>
            ) : (
              <>
                <LayoutGrid size={12} /> Menu
              </>
            )}
          </span>
        </button>
      </div>
    );
  }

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
      setDialogueMinimized(true);
      return;
    }

    if (stepBinding.openPanel) {
      openPanelWithRouteTab(stepBinding.openPanel, stepBinding.routeTab ?? null);
    }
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
      className="phone-chat-shell"
      role="region"
      aria-label="SepurChat — Panduan Tutorial"
    >
      <div className="phone-bezel">
        {/* Slim Samsung-Style Punch-Hole Front Camera */}
        <div className="phone-punch-hole" aria-hidden="true" />

        <div className="phone-screen">
          {/* Phone Status Bar */}
          <div className="phone-status-bar mono">
            <span>{timeLabel} WIB</span>
            <span className="phone-status-icons">
              <Signal size={11} />
              <Wifi size={11} />
              <BatteryFull size={12} />
            </span>
          </div>

          {/* Active App Router inside Smartphone Screen */}
          {effectivePhoneApp === 'home' ? (
            <PhoneHomeScreen
              game={game}
              hasUrgentChat={hasUrgentChat}
              urgentChatLabel={stepBinding ? stepBinding.objective : headerBadge}
              onOpenApp={(app) => setPhoneApp?.(app)}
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
          ) : (
            <>
              {/* Chat App Header */}
              <div className="phone-chat-header">
                <div className="phone-group-avatars" aria-hidden="true">
                  <AdvisorPortrait advisor="wibowo" size={30} />
                  <AdvisorPortrait advisor="hendra" size={30} />
                  <AdvisorPortrait advisor="rania" size={30} />
                </div>
                <div className="phone-chat-title">
                  <strong>Grup Direksi Operasi</strong>
                  <span className={typingMeta ? 'typing' : ''}>
                    {typingMeta
                      ? `${typingMeta.name} sedang mengetik...`
                      : 'Pak Wibowo, Pak Hendra, Rania · Aktif'}
                  </span>
                </div>
                <div className="phone-header-actions">
                  <button
                    type="button"
                    className="phone-head-btn"
                    title="Menu Utama HP"
                    aria-label="Menu Utama HP"
                    onClick={() => setPhoneApp?.('home')}
                  >
                    <LayoutGrid size={13} />
                  </button>
                  <button
                    type="button"
                    className="phone-head-btn"
                    title="Minimalkan ponsel"
                    aria-label="Minimalkan dialog"
                    onClick={() => setDialogueMinimized(true)}
                  >
                    <Minus size={14} />
                  </button>
                  {stepBinding ? (
                    <button
                      type="button"
                      className="phone-skip-btn"
                      onClick={() => {
                        sfx.click();
                        skipTutorial();
                      }}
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

              {/* Step Objective & 10-Step Progress Strip */}
              {hasUrgentChat && (
                <div className="phone-objective-bar">
                  <div className="phone-objective-row">
                    <span className="phone-objective-label">{headerBadge}</span>
                    {turns.length > 1 && (
                      <span className="mono phone-turn-counter">
                        {safeTurnIndex + 1}/{turns.length}
                      </span>
                    )}
                  </div>
                  {stepBinding && typeof game.tutorialStep === 'number' && (
                    <div
                      className="tutorial-progress-strip"
                      style={{ marginTop: 4 }}
                      aria-label={`Progres ${game.tutorialStep}/10`}
                    >
                      {Array.from({ length: 10 }, (_, idx) => {
                        const stepNum = idx + 1;
                        const cur = game.tutorialStep as number;
                        const cls = stepNum < cur ? 'done' : stepNum === cur ? 'current' : '';
                        return <span key={stepNum} className={`tut-seg ${cls}`} />;
                      })}
                    </div>
                  )}
                </div>
              )}

          {/* Scrollable Chat Message Feed */}
          <div className="phone-chat-messages">
            {!hasUrgentChat && chatHistory.length === 0 && (
              <div className="chat-day-divider">
                <span>Belum ada laporan baru — skenario & pesan direksi akan masuk di sini.</span>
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
                    <AdvisorPortrait advisor={msg.sender} size={32} />
                  </div>
                  <div
                    className="chat-bubble incoming"
                    style={{ borderLeftColor: advMeta.accent }}
                  >
                    <div className="chat-sender-row">
                      <strong style={{ color: advMeta.accent === '#38bdf8' ? '#0369a1' : advMeta.accent === '#f59e0b' ? '#b45309' : '#15803d' }}>
                        {advMeta.name}
                      </strong>
                      <span>{advMeta.role}</span>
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

            {/* Current Section Divider */}
            <div className="chat-day-divider">
              <span>{headerBadge}</span>
            </div>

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
                    <AdvisorPortrait advisor={turn.speaker} size={34} />
                  </div>
                  <div
                    className="chat-bubble incoming"
                    style={{ borderLeftColor: advMeta.accent }}
                  >
                    <div className="chat-sender-row">
                      <strong style={{ color: nameColor }}>{advMeta.name}</strong>
                      <span>
                        {advMeta.role}
                        {turn.expression ? ` · ${turn.expression}` : ''}
                      </span>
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
                  <AdvisorPortrait advisor={typingTurn.speaker} size={34} />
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

            <div ref={messagesEndRef} />
          </div>

          {/* Interactive Player Reply Composer */}
          <div className="phone-reply-composer">
            {!isLastTurn ? (
              <button
                type="button"
                className="phone-fast-next-btn"
                onClick={() => nextDialogueTurn(turns.length)}
              >
                Lanjut pesan berikutnya ({safeTurnIndex + 1}/{turns.length})
              </button>
            ) : activeTutorialScene && stepBinding ? (
              <>
                <div className="phone-reply-prompt">Pilih pesan balasan Anda:</div>
                <div className="phone-reply-list">
                  {tutorialReplies.map((reply) => (
                    <button
                      key={reply.id}
                      type="button"
                      className={`phone-reply-chip ${reply.kind === 'question' ? 'question' : 'main'}`}
                      onClick={() => handleTutorialReplyClick(reply)}
                    >
                      <span className="phone-reply-icon">
                        {reply.kind === 'question' ? (
                          <HelpCircle size={15} />
                        ) : (
                          <SendHorizontal size={14} />
                        )}
                      </span>
                      <span className="phone-reply-body">
                        <span className="phone-reply-text">{reply.text}</span>
                        {reply.hint && <span className="phone-reply-hint">{reply.hint}</span>}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            ) : activeDynamicOutcomeScene ? (
              <>
                <div className="phone-reply-prompt">Langkah selanjutnya:</div>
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
                      <span className="phone-reply-icon">
                        <SendHorizontal size={14} />
                      </span>
                      <span className="phone-reply-body">
                        <span className="phone-reply-text">Siap, saya langsung buka menunya sekarang!</span>
                        <span className="phone-reply-hint">Buka panel terkait</span>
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
                    <span className="phone-reply-icon">
                      <Check size={15} />
                    </span>
                    <span className="phone-reply-body">
                      <span className="phone-reply-text">Oke tim, terima kasih laporannya!</span>
                      <span className="phone-reply-hint">Tutup & lanjut operasi</span>
                    </span>
                  </button>
                </div>
              </>
            ) : activeDynamicScene && activeDynamicDef ? (
              <>
                <div className="phone-reply-prompt">Pilih keputusan Anda:</div>
                <div className="phone-reply-list">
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
                        <span className="phone-reply-icon">
                          <SendHorizontal size={14} />
                        </span>
                        <span className="phone-reply-body">
                          <span className="phone-reply-text">{ch.label}</span>
                          {eff?.effectHint && (
                            <span className="phone-reply-hint">{eff.effectHint}</span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : activeProScene ? (
              <>
                <div className="phone-reply-prompt">Pilih topik atau mulai bermain:</div>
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
                        <span className="phone-reply-icon">
                          <Check size={15} />
                        </span>
                        <span className="phone-reply-body">
                          <span className="phone-reply-text">
                            Terima kasih tim! Siap memimpin jaringan kereta Jawa!
                          </span>
                          <span className="phone-reply-hint">Mulai Operasi Bebas</span>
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
                        <span className="phone-reply-icon">
                          <HelpCircle size={15} />
                        </span>
                        <span className="phone-reply-body">
                          <span className="phone-reply-text">
                            Sebentar, saya mau cek lagi daftar mekanik pro.
                          </span>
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
                            <span className="phone-reply-icon">
                              {isFinish ? <SendHorizontal size={14} /> : <HelpCircle size={15} />}
                            </span>
                            <span className="phone-reply-body">
                              <span className="phone-reply-text">{ch.label}</span>
                            </span>
                          </button>
                        );
                      })
                  )}
                </div>
              </>
            ) : activeStoryBeatDialogue ? (
              <>
                <div className="phone-reply-prompt">Pilih balasan Anda:</div>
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
                      <span className="phone-reply-icon">
                        <SendHorizontal size={14} />
                      </span>
                      <span className="phone-reply-body">
                        <span className="phone-reply-text">
                          Oke, saya langsung buka {activeStoryBeatDialogue.ctaLabel ?? 'menunya'} sekarang!
                        </span>
                        <span className="phone-reply-hint">{activeStoryBeatDialogue.ctaLabel}</span>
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
                    <span className="phone-reply-icon">
                      <Check size={15} />
                    </span>
                    <span className="phone-reply-body">
                      <span className="phone-reply-text">Siap, terima kasih laporannya tim!</span>
                      <span className="phone-reply-hint">Tutup chat</span>
                    </span>
                  </button>
                </div>
              </>
            ) : !hasUrgentChat ? (
              <div className="phone-reply-list">
                <button
                  type="button"
                  className="phone-reply-chip main"
                  onClick={() => openPostTutorialDialogue(POST_TUTORIAL_PRO_HUB_SCENE_ID)}
                >
                  <span className="phone-reply-icon">
                    <Sparkles size={14} />
                  </span>
                  <span className="phone-reply-body">
                    <span className="phone-reply-text">Buka Panduan Mekanik Pro (Act 7)</span>
                    <span className="phone-reply-hint">Tanya Pak Wibowo, Pak Hendra & Rania</span>
                  </span>
                </button>
              </div>
            ) : null}
          </div>
            </>
          )}

          {/* Clickable Smartphone Home Indicator Bar */}
          <button
            type="button"
            className="phone-home-bar"
            aria-label="Kembali ke Menu Utama Ponsel"
            title="Menu Utama Ponsel"
            onClick={() => setPhoneApp?.('home')}
          >
            <span />
          </button>
        </div>
      </div>
    </aside>
  );
}
