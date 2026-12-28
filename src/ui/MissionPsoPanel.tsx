import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Banknote,
  CalendarClock,
  CheckCircle2,
  Circle,
  Compass,
  FileText,
  Fuel,
  Lock,
  MapPin,
  Newspaper,
  Sparkles,
  TrainFront,
  Wallet,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  CAREER_CHAPTERS,
  CAREER_MILESTONES,
  type MilestoneDefinition,
  type MissionCategory,
} from '../sim/careerMissions';
import {
  ensureGovCoopState,
  evaluateGovContractForUi,
  evaluateGovMouConditionsForUi,
  formatSimClock,
} from '../sim/engine';
import {
  GOV_MOU_MAX_OPEN_LETTERS,
  GOV_MOU_REISSUE_COOLDOWN_DAYS,
  getGovMouDaysLeft,
  getOpenGovMouLetters,
} from '../sim/govMou';
import { evaluatePsoConditions, getPsoBreachRepayRp, getPsoDurationDays } from '../sim/psoContracts';
import { useGameStore } from '../store/useGameStore';
import { GovMouConditions } from './GovMouConditions';
import { PriceTag } from './PriceTag';
import { formatRupiahCompact, formatRupiahExact } from './format';
import { PanelSideGuide } from './PanelSideGuide';

const MAX_ACTIVE_QUEUE = 4; // Best practice: 1 Primary Mission + 3 Upcoming Active Missions

const CATEGORY_META: Record<
  MissionCategory,
  { label: string; color: string; bg: string }
> = {
  fleet: { label: 'Armada', color: 'var(--cobalt)', bg: 'var(--cobalt-soft)' },
  corridor: { label: 'Koridor', color: 'var(--kai-orange)', bg: 'var(--kai-orange-soft)' },
  schedule: { label: 'GAPEKA', color: '#6d28d9', bg: '#f3e8ff' },
  ops: { label: 'Operasi', color: 'var(--emerald)', bg: 'var(--emerald-soft)' },
  finance: { label: 'Modal', color: '#0f766e', bg: '#ccfbf1' },
  heritage: { label: 'Heritage', color: '#b45309', bg: '#fef3c7' },
};

function CategoryIcon({ category }: { category: MissionCategory }) {
  switch (category) {
    case 'fleet':
      return <TrainFront size={11} />;
    case 'corridor':
      return <Compass size={11} />;
    case 'schedule':
      return <CalendarClock size={11} />;
    case 'ops':
      return <Fuel size={11} />;
    case 'finance':
      return <Wallet size={11} />;
    case 'heritage':
      return <Sparkles size={11} />;
  }
}

export function MissionPsoPanel({
  initialTab = 'career',
}: {
  initialTab?: 'career' | 'pso' | 'news';
}) {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openRoutePanelTab = useGameStore((s) => s.openRoutePanelTab);
  const focusMapForCorridorUnlock = useGameStore((s) => s.focusMapForCorridorUnlock);
  const claimMilestone = useGameStore((s) => s.claimMilestone);
  const acceptPsoContract = useGameStore((s) => s.acceptPsoContract);
  const openMouLetter = useGameStore((s) => s.openMouLetter);

  const [tab, setTab] = useState<'career' | 'pso' | 'news'>(() =>
    game?.tutorialStep === 8 ? 'pso' : initialTab
  );
  const [careerView, setCareerView] = useState<'active' | 'done'>('active');
  const [contractView, setContractView] = useState<'gov' | 'pso'>(() =>
    game?.tutorialStep === 8 ? 'pso' : 'gov'
  );

  const evaluated = useMemo(() => {
    if (!game) return [];
    return CAREER_MILESTONES.map((m) => {
      const claimed = Boolean(game.claimedMilestones[m.id]);
      const stepResults = m.steps.map((st) => ({
        step: st,
        done: claimed || st.isDone(game),
      }));
      const complete = claimed || m.isComplete(game);
      const ready = !claimed && complete;
      const doneStepCount = stepResults.filter((sr) => sr.done).length;
      return {
        mission: m,
        claimed,
        ready,
        stepResults,
        doneStepCount,
        metricText: m.getMetricText(game),
      };
    });
  }, [game]);

  if (!game) return null;

  const totalCount = evaluated.length;
  const claimedEntries = evaluated.filter((e) => e.claimed);
  const unclaimedEntries = evaluated.filter((e) => !e.claimed);
  const readyEntries = unclaimedEntries.filter((e) => e.ready);
  const pendingEntries = unclaimedEntries.filter((e) => !e.ready);

  // Best-practice progressive queue: show ONLY current ready + next few sequential missions (max 4, or all ready if >4)
  const activeQueue = [
    ...readyEntries,
    ...pendingEntries.slice(0, Math.max(0, MAX_ACTIVE_QUEUE - readyEntries.length)),
  ];
  const primaryMission = activeQueue[0] ?? null;
  const secondaryMissions = activeQueue.slice(1);
  const hiddenFutureCount = Math.max(0, unclaimedEntries.length - activeQueue.length);

  const currentChapterNum = primaryMission?.mission.chapter ?? 10;
  const currentChapterMeta =
    CAREER_CHAPTERS.find((c) => c.chapter === currentChapterNum) ?? CAREER_CHAPTERS[0];
  const overallPct = Math.round((claimedEntries.length / Math.max(1, totalCount)) * 100);
  const readyTotalMoney = readyEntries.reduce((sum, e) => sum + e.mission.rewardMoney, 0);

  const executeMissionTarget = (m: MilestoneDefinition) => {
    const target = m.actionTarget;
    if (target.kind === 'map_corridor') {
      focusMapForCorridorUnlock(target.focusStationId);
      return;
    }
    sfx.click();
    if (target.panel === 'missions' && target.missionTab) {
      setTab(target.missionTab);
      return;
    }
    if (target.panel === 'routes' && target.routeTab) {
      openRoutePanelTab(target.routeTab);
      return;
    }
    setActivePanel(target.panel);
  };

  const openLetterCount = getOpenGovMouLetters(game).length;
  const showPsoGuide = tab === 'pso' && game.tutorialStep === 8;

  return (
    <div className="game-panel-backdrop" onClick={() => setActivePanel(null)}>
      <div
        className={`panel-with-guide-shell ${showPsoGuide ? 'has-guide' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        {showPsoGuide && (
          <PanelSideGuide
            tag="KONTRAK PSO"
            title="Modal Ekspansi +Rp 10 M"
            instruction="Klik tombol Terima pada Kontrak Ekspansi (kotak merah) untuk mendapatkan modal +Rp 10 M + subsidi per trip."
          />
        )}
      <div className="game-panel mission-panel-compact" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <div className="panel-title">
            <Award size={16} />
            <span>Misi & Kontrak</span>
          </div>
          <button
            type="button"
            className="panel-close"
            aria-label="Tutup panel misi"
            onClick={() => setActivePanel(null)}
          >
            <X size={15} />
          </button>
        </div>

        <div className="panel-tabs">
          <button
            type="button"
            className={`tab-btn ${tab === 'career' ? 'active' : ''}`}
            onClick={() => {
              sfx.click();
              setTab('career');
            }}
          >
            Misi ({claimedEntries.length}/{totalCount})
            {readyEntries.length > 0 && (
              <span className="mission-tab-pill">{readyEntries.length}</span>
            )}
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'pso' ? 'active' : ''} ${
              game.tutorialStep === 8 && tab !== 'pso' ? 'tutorial-highlight' : ''
            }`}
            onClick={() => {
              sfx.click();
              setTab('pso');
            }}
          >
            Kerja Sama &amp; PSO
            {openLetterCount > 0 && <span className="mission-tab-pill">{openLetterCount}</span>}
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'news' ? 'active' : ''}`}
            onClick={() => {
              sfx.click();
              setTab('news');
            }}
          >
            Log ({game.newsLog.length})
          </button>
        </div>

        <div className="panel-body">
          {tab === 'career' && (
            <div className="mission-campaign-wrap">
              {/* Compact Progress Header */}
              <div className="mission-campaign-hero compact">
                <div className="mission-hero-top">
                  <div>
                    <div className="mission-hero-kicker">
                      {currentChapterMeta.badge} · {currentChapterMeta.title}
                    </div>
                    <div className="mission-hero-title">
                      {claimedEntries.length} / {totalCount} Tuntas
                    </div>
                  </div>
                  {readyEntries.length > 0 && (
                    <button
                      type="button"
                      className="game-btn kai-orange mission-claim-all-btn"
                      onClick={() => {
                        for (const entry of readyEntries) {
                          claimMilestone(entry.mission.id);
                        }
                      }}
                    >
                      <Banknote size={14} />
                      Klaim {readyEntries.length} (+{formatRupiahCompact(readyTotalMoney)})
                    </button>
                  )}
                </div>
                <div className="mission-hero-bar">
                  <div className="mission-hero-bar-fill" style={{ width: `${overallPct}%` }} />
                </div>
              </div>

              {/* Clean 2-pill switcher: Active Queue vs Completed History */}
              <div className="mission-view-switch">
                <button
                  type="button"
                  className={`mission-filter-btn ${careerView === 'active' ? 'active' : ''}`}
                  onClick={() => {
                    sfx.click();
                    setCareerView('active');
                  }}
                >
                  Aktif ({activeQueue.length})
                </button>
                <button
                  type="button"
                  className={`mission-filter-btn ${careerView === 'done' ? 'active' : ''}`}
                  onClick={() => {
                    sfx.click();
                    setCareerView('done');
                  }}
                >
                  Selesai ({claimedEntries.length})
                </button>
              </div>

              {careerView === 'active' && (
                <>
                  {!primaryMission ? (
                    <div className="game-card" style={{ textAlign: 'center', padding: 20 }}>
                      <strong style={{ color: 'var(--emerald)', fontSize: 14 }}>
                        Semua 100 Misi Tuntas!
                      </strong>
                    </div>
                  ) : (
                    <>
                      {/* 1. Primary Current Mission (Spotlight) */}
                      <div className="mission-spotlight-card">
                        <div className="mission-spotlight-strip">
                          <span>
                            MISI UTAMA · #{primaryMission.mission.order}
                          </span>
                          <span className="mono">
                            {primaryMission.doneStepCount}/{primaryMission.stepResults.length} LANGKAH
                          </span>
                        </div>

                        <div className="mission-spotlight-body">
                          <div className="mission-spotlight-head">
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div className="mission-spotlight-badges">
                                <span
                                  className="mission-cat-pill"
                                  style={{
                                    color: CATEGORY_META[primaryMission.mission.category].color,
                                    background: CATEGORY_META[primaryMission.mission.category].bg,
                                  }}
                                >
                                  <CategoryIcon category={primaryMission.mission.category} />
                                  {CATEGORY_META[primaryMission.mission.category].label}
                                </span>
                                <span className="mission-metric-pill mono">
                                  {primaryMission.metricText}
                                </span>
                              </div>
                              <h3 className="mission-spotlight-title">
                                {primaryMission.mission.title}
                              </h3>
                            </div>

                            <div className="mission-reward-box">
                              <strong className="mono">
                                +{formatRupiahCompact(primaryMission.mission.rewardMoney)}
                              </strong>
                              <small>+{primaryMission.mission.rewardRep} Rep</small>
                            </div>
                          </div>

                          {/* Crisp Step-by-Step Checklist */}
                          <div className="mission-steps-list">
                            {primaryMission.stepResults.map((sr, idx) => {
                              const isCurrentNext =
                                !sr.done &&
                                primaryMission.stepResults.slice(0, idx).every((prev) => prev.done);
                              return (
                                <div
                                  key={sr.step.id}
                                  className={`mission-step-item ${
                                    sr.done ? 'done' : isCurrentNext ? 'current' : ''
                                  }`}
                                >
                                  <span className="mission-step-num mono">
                                    {sr.done ? (
                                      <CheckCircle2 size={14} color="var(--emerald)" />
                                    ) : (
                                      idx + 1
                                    )}
                                  </span>
                                  <div className="mission-step-label">
                                    {sr.step.label}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="mission-spotlight-actions">
                            {primaryMission.ready ? (
                              <button
                                type="button"
                                className="game-btn success"
                                onClick={() => claimMilestone(primaryMission.mission.id)}
                              >
                                <CheckCircle2 size={14} /> Klaim +
                                {formatRupiahCompact(primaryMission.mission.rewardMoney)}
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="game-btn kai-orange"
                                onClick={() => executeMissionTarget(primaryMission.mission)}
                              >
                                {primaryMission.mission.actionTarget.kind === 'map_corridor' ? (
                                  <MapPin size={14} />
                                ) : (
                                  <ArrowRight size={14} />
                                )}
                                {primaryMission.mission.actionTarget.label}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 2. Next 2–3 Active Missions (Compact Queue) */}
                      {secondaryMissions.length > 0 && (
                        <div className="mission-queue-section">
                          <div className="mission-queue-heading">Misi Terkini Lainnya</div>
                          <div className="mission-queue-list">
                            {secondaryMissions.map((entry) => {
                              const { mission: m, ready, stepResults, metricText } = entry;
                              const cat = CATEGORY_META[m.category];
                              return (
                                <div
                                  key={m.id}
                                  className={`game-card mission-compact-card ${ready ? 'ready' : ''}`}
                                >
                                  <div className="mission-card-top">
                                    <div className="mission-card-badges">
                                      <span className="mission-order-pill mono">#{m.order}</span>
                                      <span
                                        className="mission-cat-pill"
                                        style={{ color: cat.color, background: cat.bg }}
                                      >
                                        <CategoryIcon category={m.category} />
                                        {cat.label}
                                      </span>
                                    </div>
                                    <div className="mission-card-reward mono">
                                      +{formatRupiahCompact(m.rewardMoney)}
                                    </div>
                                  </div>

                                  <div className="mission-card-title">{m.title}</div>

                                  <div className="mission-card-steps">
                                    {stepResults.map((sr) => (
                                      <div
                                        key={sr.step.id}
                                        className={`mission-mini-step ${sr.done ? 'done' : ''}`}
                                      >
                                        {sr.done ? (
                                          <CheckCircle2 size={12} color="var(--emerald)" />
                                        ) : (
                                          <Circle size={12} color="var(--muted)" />
                                        )}
                                        <span>{sr.step.label}</span>
                                      </div>
                                    ))}
                                  </div>

                                  <div className="mission-card-footer">
                                    <span className="mono mission-card-metric">{metricText}</span>
                                    {ready ? (
                                      <button
                                        type="button"
                                        className="game-btn success mission-card-cta"
                                        onClick={() => claimMilestone(m.id)}
                                      >
                                        Klaim
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        className="game-btn primary mission-card-cta"
                                        onClick={() => executeMissionTarget(m)}
                                      >
                                        {m.actionTarget.kind === 'map_corridor'
                                          ? 'Peta →'
                                          : 'Buka →'}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* 3. Subtle Locked Frontier Footer (Never floods future 96 missions) */}
                      {hiddenFutureCount > 0 && (
                        <div className="mission-locked-teaser">
                          <Lock size={12} />
                          <span>
                            {hiddenFutureCount} misi lanjutan terbuka otomatis setelah misi aktif
                            tuntas
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}

              {careerView === 'done' && (
                <div className="mission-done-list">
                  {claimedEntries.length === 0 ? (
                    <div className="game-card" style={{ textAlign: 'center', padding: 16 }}>
                      <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                        Belum ada misi yang diselesaikan.
                      </span>
                    </div>
                  ) : (
                    [...claimedEntries].reverse().map(({ mission: m }) => (
                      <div key={m.id} className="mission-done-row">
                        <CheckCircle2 size={14} color="var(--emerald)" />
                        <span className="mono mission-done-num">#{m.order}</span>
                        <strong className="mission-done-title">{m.title}</strong>
                        <span className="mono mission-done-reward">
                          +{formatRupiahCompact(m.rewardMoney)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'pso' && (() => {
            const govState = ensureGovCoopState(game);
            const currentDay = Math.floor(game.simTimeSec / 86_400) + 1;
            const openLetters = getOpenGovMouLetters(game);
            const govList = Object.values(govState.contracts)
              .map((c) => {
                const ev = evaluateGovContractForUi(
                  game,
                  c.id,
                  c.selectedScheme ?? 'high_cofund_strict'
                )!;
                const isOpenLetter = openLetters.some((x) => x.contractId === c.id);
                const conditions =
                  c.status === 'available' && !isOpenLetter && !ev.geometry.isAlreadyOpen
                    ? evaluateGovMouConditionsForUi(game, c.id)
                    : null;
                const unmetCount = conditions?.items.filter((item) => !item.met).length ?? 0;
                const rank = isOpenLetter
                  ? 0
                  : c.status === 'active'
                    ? 1
                    : conditions
                      ? 2 + unmetCount
                      : c.status === 'completed'
                        ? 20
                        : 21;
                return { c, ev, isOpenLetter, conditions, rank, letter: govState.letters[c.id] };
              })
              .sort((x, y) => x.rank - y.rank);
            const activeGovCount = govList.filter((x) => x.c.status === 'active').length;
            const doneGovCount = govList.filter((x) => x.c.status === 'completed').length;

            return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="mission-view-switch">
                <button
                  type="button"
                  className={`mission-filter-btn ${contractView === 'gov' ? 'active' : ''}`}
                  onClick={() => {
                    sfx.click();
                    setContractView('gov');
                  }}
                >
                  MoU Kementerian &amp; Pemda ({doneGovCount}/{govList.length}
                  {activeGovCount > 0 ? ` · ${activeGovCount} aktif` : ''})
                </button>
                <button
                  type="button"
                  className={`mission-filter-btn ${contractView === 'pso' ? 'active' : ''} ${
                    game.tutorialStep === 8 && contractView !== 'pso' ? 'tutorial-red-box' : ''
                  }`}
                  onClick={() => {
                    sfx.click();
                    setContractView('pso');
                  }}
                >
                  Mandat PSO ({Object.values(game.psoContracts).filter((x) => x.completed).length}/
                  {Object.keys(game.psoContracts).length})
                </button>
              </div>

              {contractView === 'gov' && (
                <>
                  {currentDay < govState.breachCooldownUntilDay && (
                    <div
                      className="game-card mono"
                      style={{
                        borderColor: 'var(--vermilion)',
                        background: '#fef2f2',
                        color: 'var(--vermilion)',
                        fontSize: 10.5,
                        fontWeight: 800,
                      }}
                    >
                      Akses MoU Pemerintah dibekukan akibat wanprestasi s/d Hari {govState.breachCooldownUntilDay}
                    </div>
                  )}
                  <div className="card-grid">
                    {govList.map(({ c, ev, isOpenLetter, conditions, letter }) => {
                      const letterDaysLeft = letter ? getGovMouDaysLeft(letter, currentDay) : 0;
                      const status = isOpenLetter
                        ? {
                            text: letterDaysLeft === 0 ? 'Berakhir hari ini' : `Sisa ${letterDaysLeft} hari`,
                            tone: letterDaysLeft <= 1 ? 'urgent' : 'open',
                          }
                        : c.status === 'active'
                          ? {
                              text: `Kontrak sisa ${Math.max(0, (c.contractEndDay ?? currentDay) - currentDay)} hari`,
                              tone: 'open',
                            }
                          : c.status === 'completed'
                            ? { text: 'Tuntas', tone: 'signed' }
                            : c.status === 'breached'
                              ? { text: 'Wanprestasi', tone: 'urgent' }
                              : ev.geometry.isAlreadyOpen
                                ? { text: 'Koridor sudah terbuka', tone: 'void' }
                                : letter?.status === 'expired'
                                  ? { text: 'Surat hangus', tone: 'void' }
                                  : { text: 'Belum bersurat', tone: 'void' };
                      const reissueDay =
                        letter?.status === 'expired'
                          ? (letter.closedAtDay ?? letter.expiresAtDay) + GOV_MOU_REISSUE_COOLDOWN_DAYS
                          : null;
                      const waitsForReissue = reissueDay !== null && currentDay < reissueDay;
                      return (
                        <div
                          key={c.id}
                          className={`game-card mou-card ${isOpenLetter ? 'has-letter' : ''} ${
                            c.status === 'active' ? 'highlight' : ''
                          }`}
                        >
                          <div className="mou-card-head">
                            <span className="mou-card-agency">{c.agencyName}</span>
                            <span className={`mou-status tone-${status.tone}`}>{status.text}</span>
                          </div>
                          <strong className="mou-card-title">{c.title}</strong>

                          {isOpenLetter && (
                            <div className="mou-card-meta">
                              <span>
                                {c.fromId}–{c.toId}
                              </span>
                              <PriceTag amount={ev.quote.playerPaidUnlockRp} tone="price" size="xs" prefix="mulai " />
                            </div>
                          )}

                          {c.status === 'active' && (
                            <div>
                              <div className="mou-card-meta">
                                <span>
                                  {c.routeActivated
                                    ? 'Relasi berjalan'
                                    : `Jalankan relasi sampai Hari ${c.activationDeadlineDay}`}
                                </span>
                                <strong>
                                  {c.completedTrips} dari {c.targetTrips} trip
                                </strong>
                              </div>
                              <div className="meter-track" style={{ marginTop: 5 }}>
                                <div
                                  className="meter-fill"
                                  style={{
                                    width: `${Math.min(100, (c.completedTrips / Math.max(1, c.targetTrips)) * 100)}%`,
                                    background: 'var(--emerald)',
                                  }}
                                />
                              </div>
                            </div>
                          )}

                          {conditions && !conditions.allMet && <GovMouConditions items={conditions.items} />}
                          {conditions && (conditions.allMet || waitsForReissue) && (
                            <div className="mou-card-meta">
                              <span>
                                {waitsForReissue
                                  ? `Surat baru paling cepat Hari ${reissueDay}`
                                  : openLetters.length >= GOV_MOU_MAX_OPEN_LETTERS
                                    ? 'Syarat lengkap. Menunggu giliran setelah surat lain dijawab.'
                                    : 'Syarat lengkap. Surat menyusul saat pergantian hari.'}
                              </span>
                            </div>
                          )}

                          {(isOpenLetter || letter?.status === 'signed' || conditions) && (
                            <div className="mou-card-actions">
                              {(isOpenLetter || letter?.status === 'signed') && (
                                <button
                                  type="button"
                                  className={`game-btn ${isOpenLetter ? 'primary' : ''}`}
                                  onClick={() => openMouLetter(c.id)}
                                >
                                  <FileText size={14} aria-hidden="true" />
                                  {isOpenLetter ? 'Baca surat' : 'Lihat naskah'}
                                </button>
                              )}
                              {(isOpenLetter || conditions) && (
                                <button
                                  type="button"
                                  className="game-btn"
                                  onClick={() => focusMapForCorridorUnlock(c.fromId)}
                                >
                                  <MapPin size={13} aria-hidden="true" /> Peta
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {contractView === 'pso' && (
            <div className="card-grid">
              {Object.values(game.psoContracts).map((c) => {
                const isHighlightTutorial =
                  game.tutorialStep === 8 && c.id === 'PSO_EKSPANSI_PERDANA';
                const conditions = evaluatePsoConditions(game, c);
                const daysLeft =
                  c.active && c.deadlineDay !== undefined ? Math.max(0, c.deadlineDay - currentDay) : null;
                return (
                  <div
                    key={c.id}
                    className={`game-card ${c.active || isHighlightTutorial ? 'highlight' : ''} ${
                      isHighlightTutorial ? 'tutorial-red-box' : ''
                    }`}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 6,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: 13,
                          fontWeight: 800,
                        }}
                      >
                        <FileText size={14} color="var(--cobalt)" />
                        <span>{c.title}</span>
                      </div>
                      {daysLeft !== null && (
                        <span className={`mou-status tone-${daysLeft <= 1 ? 'urgent' : 'open'}`}>
                          {game.tutorialStep !== 'done'
                            ? 'Tenggat mulai setelah tutorial'
                            : daysLeft === 0
                              ? 'Berakhir hari ini'
                              : `Sisa ${daysLeft} hari`}
                        </span>
                      )}
                    </div>

                    {c.upfrontGrant > 0 && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '6px 10px',
                          borderRadius: 10,
                          background: 'var(--emerald-soft)',
                          border: '1px solid var(--emerald)',
                          fontSize: 11,
                          fontWeight: 800,
                          color: 'var(--emerald)',
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <Banknote size={14} /> MODAL DI MUKA
                        </span>
                        <span className="mono">+{formatRupiahCompact(c.upfrontGrant)}</span>
                      </div>
                    )}

                    {c.consistOrder && (
                      <div
                        style={{
                          padding: '6px 10px',
                          borderRadius: 10,
                          background: 'var(--cobalt-soft)',
                          border: '1px solid var(--cobalt)',
                          fontSize: 10.5,
                          color: 'var(--ink)',
                        }}
                      >
                        <strong style={{ color: 'var(--cobalt)' }}>Rangkaian:</strong>{' '}
                        {c.consistOrder.summary}
                      </div>
                    )}

                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      Ekonomi ≤{' '}
                      <strong className="mono" style={{ color: 'var(--ink)' }}>
                        {formatRupiahExact(c.maxEconomyFare)}
                      </strong>{' '}
                      • OTP ≥{' '}
                      <strong className="mono" style={{ color: 'var(--ink)' }}>
                        {c.minOtpPercent}%
                      </strong>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--emerald)', fontWeight: 700 }}>
                      Subsidi <strong className="mono">{formatRupiahCompact(c.subsidyPerTrip)}</strong>
                      /trip • Bonus{' '}
                      <strong className="mono">{formatRupiahCompact(c.completionBonus)}</strong>
                    </div>

                    {!c.completed && (!c.active || c.deadlineDay !== undefined) && (
                      <div className="mou-card-meta">
                        <span>
                          {c.active && game.tutorialStep === 'done'
                            ? `Batas akhir Hari ${c.deadlineDay}`
                            : `${c.targetTrips} trip dalam ${getPsoDurationDays(c.id)} hari`}
                        </span>
                        <span className="pso-fail-cost">
                          Bila gagal, bayar {formatRupiahCompact(c.breachRepayRp ?? getPsoBreachRepayRp(c))}
                        </span>
                      </div>
                    )}
                    {!c.completed && !c.active && !conditions.canAccept && (
                      <GovMouConditions items={conditions.items} />
                    )}

                    {c.completed ? (
                      <div style={{ fontSize: 12, color: 'var(--emerald)', fontWeight: 800 }}>
                        ✓ Kontrak Tuntas!
                      </div>
                    ) : c.active ? (
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                          <span>Progres</span>
                          <span className="mono" style={{ fontWeight: 800 }}>
                            {c.completedTrips}/{c.targetTrips} trip
                          </span>
                        </div>
                        <div className="meter-track" style={{ marginTop: 4 }}>
                          <div
                            className="meter-fill"
                            style={{
                              width: `${Math.min(100, (c.completedTrips / c.targetTrips) * 100)}%`,
                              background: 'var(--emerald)',
                            }}
                          />
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className={`game-btn success ${
                          isHighlightTutorial ? 'tutorial-red-box' : ''
                        }`}
                        disabled={!conditions.canAccept}
                        onClick={() => {
                          acceptPsoContract(c.id);
                          if (isHighlightTutorial && useGameStore.getState().game?.tutorialStep === 9) {
                            setActivePanel(null);
                          }
                        }}
                      >
                        {c.upfrontGrant > 0
                          ? `Terima Kontrak (+${formatRupiahCompact(c.upfrontGrant)})`
                          : 'Terima Kontrak'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
              )}
            </div>
            );
          })()}

          {tab === 'news' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {game.newsLog.map((n) => {
                const { day, hhmm } = formatSimClock(n.simTimeSec);
                const border =
                  n.severity === 'alert'
                    ? 'var(--vermilion)'
                    : n.severity === 'warn'
                      ? 'var(--amber)'
                      : n.severity === 'good'
                        ? 'var(--emerald)'
                        : 'var(--rule)';
                return (
                  <div
                    key={n.id}
                    className="game-card"
                    style={{ borderLeft: `4px solid ${border}`, padding: '8px 10px', gap: 3 }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 11.5,
                        fontWeight: 800,
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Newspaper size={12} color={border} /> {n.title}
                      </span>
                      <span className="mono" style={{ fontSize: 10, color: 'var(--muted)' }}>
                        H{day} {hhmm}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>{n.detail}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
