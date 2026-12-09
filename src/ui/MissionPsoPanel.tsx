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
  Landmark,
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
  formatSimClock,
} from '../sim/engine';
import type { GovContractSchemeId } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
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
  const signGovCoopContract = useGameStore((s) => s.signGovCoopContract);

  const [tab, setTab] = useState<'career' | 'pso' | 'news'>(() =>
    game?.tutorialStep === 8 ? 'pso' : initialTab
  );
  const [careerView, setCareerView] = useState<'active' | 'done'>('active');
  const [contractView, setContractView] = useState<'gov' | 'pso'>(() =>
    game?.tutorialStep === 8 ? 'pso' : 'gov'
  );
  const [govSchemes, setGovSchemes] = useState<Record<string, GovContractSchemeId>>({});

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
            const govList = Object.values(govState.contracts)
              .map((c) => {
                const scheme = c.selectedScheme ?? govSchemes[c.id] ?? 'high_cofund_strict';
                const ev = evaluateGovContractForUi(game, c.id, scheme)!;
                return { c, scheme, ev };
              })
              .sort((a, b) => {
                const rank = (x: typeof a) =>
                  x.c.status === 'active'
                    ? 0
                    : x.ev.canSign
                      ? 1
                      : x.ev.geometry.isConnected && x.c.status !== 'completed'
                        ? 2
                        : x.c.status === 'completed'
                          ? 4
                          : 3;
                return rank(a) - rank(b);
              });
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
                    {govList.map(({ c, scheme, ev }) => {
                      const daysLeft =
                        c.status === 'active' && c.contractEndDay !== undefined
                          ? Math.max(0, c.contractEndDay - currentDay)
                          : null;
                      return (
                        <div
                          key={c.id}
                          className={`game-card ${c.status === 'active' ? 'highlight' : ''}`}
                          style={{
                            gap: 7,
                            borderColor:
                              c.status === 'breached'
                                ? 'var(--vermilion)'
                                : c.status === 'completed'
                                  ? 'var(--emerald)'
                                  : undefined,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                              <span
                                className="badge-tag mono"
                                style={{
                                  alignSelf: 'flex-start',
                                  background: 'var(--cobalt-soft)',
                                  color: 'var(--cobalt)',
                                  fontWeight: 800,
                                }}
                              >
                                {c.agencyBadge}
                              </span>
                              <strong style={{ fontSize: 12.5 }}>{c.title}</strong>
                            </div>
                            <span
                              className="badge-tag mono"
                              style={{
                                background:
                                  c.status === 'completed'
                                    ? 'var(--emerald)'
                                    : c.status === 'active'
                                      ? 'var(--kai-orange)'
                                      : c.status === 'breached'
                                        ? 'var(--vermilion)'
                                        : 'var(--emerald-soft)',
                                color:
                                  c.status === 'available' ? 'var(--emerald)' : '#fff',
                              }}
                            >
                              {c.status === 'completed'
                                ? 'TUNTAS'
                                : c.status === 'active'
                                  ? `SISA ${daysLeft} HR`
                                  : c.status === 'breached'
                                    ? 'WANPRESTASI'
                                    : `CO-FUND ${ev.quote.coFundPct}%`}
                            </span>
                          </div>

                          {c.status !== 'active' && c.status !== 'completed' && !ev.geometry.isAlreadyOpen && (
                            <div style={{ display: 'flex', gap: 5 }}>
                              {(['high_cofund_strict', 'flexible_ops'] as const).map((sid) => (
                                <button
                                  key={sid}
                                  type="button"
                                  className={`game-btn ${scheme === sid ? 'primary' : ''}`}
                                  style={{ flex: 1, padding: '3px 6px', fontSize: 10 }}
                                  onClick={() => {
                                    sfx.click();
                                    setGovSchemes((prev) => ({ ...prev, [c.id]: sid }));
                                  }}
                                >
                                  {sid === 'high_cofund_strict' ? 'Modal Besar · SLA Ketat' : 'Fleksibel'}
                                </button>
                              ))}
                            </div>
                          )}

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <span className="mono" style={{ fontSize: 10, color: 'var(--muted)' }}>
                                {c.fromId}↔{c.toId}
                              </span>
                              <PriceTag amount={ev.quote.playerPaidUnlockRp} tone="price" size="xs" />
                            </div>
                            <span className="mono" style={{ fontSize: 9.5, color: 'var(--emerald)', fontWeight: 700 }}>
                              TAC -{ev.quote.tacDiscountPct}% · Upkeep -{ev.quote.upkeepSubsidyPct}% · +{ev.quote.demandBoostPct}% Pax
                            </span>
                          </div>

                          <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <span>Singgah: <strong>{c.requiredStopStationIds.join(', ')}</strong></span>
                            <span>Eko ≤{formatRupiahExact(ev.quote.maxEconomyFare)}</span>
                            <span>≥{ev.quote.minTripsPerDay}×PP</span>
                            <span>OTP ≥{ev.quote.minOtpPercent}%</span>
                            <span>+{formatRupiahCompact(ev.quote.subsidyPerTrip)}/trip</span>
                          </div>

                          {c.status === 'active' ? (
                            <div>
                              <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                                <span>
                                  {c.routeActivated ? 'Relasi Aktif' : `Aktifkan ≤ H${c.activationDeadlineDay}`}
                                </span>
                                <strong>
                                  {c.completedTrips}/{c.targetTrips} trip · Bonus {formatRupiahCompact(c.completionBonus)}
                                </strong>
                              </div>
                              <div className="meter-track" style={{ marginTop: 4 }}>
                                <div
                                  className="meter-fill"
                                  style={{
                                    width: `${Math.min(100, (c.completedTrips / Math.max(1, c.targetTrips)) * 100)}%`,
                                    background: 'var(--emerald)',
                                  }}
                                />
                              </div>
                            </div>
                          ) : c.status === 'completed' ? (
                            <div style={{ fontSize: 11.5, color: 'var(--emerald)', fontWeight: 800 }}>
                              ✓ MoU Tuntas · Koridor Aktif Permanen
                            </div>
                          ) : (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                type="button"
                                className={`game-btn ${ev.canSign ? 'primary' : ''}`}
                                style={{ flex: 1 }}
                                disabled={!ev.canSign}
                                onClick={() => signGovCoopContract(c.id, scheme)}
                              >
                                <Landmark size={13} />
                                {ev.canSign
                                  ? `Teken MoU (${formatRupiahCompact(ev.quote.playerPaidUnlockRp)})`
                                  : ev.reason}
                              </button>
                              <button
                                type="button"
                                className="game-btn"
                                onClick={() => focusMapForCorridorUnlock(c.fromId)}
                              >
                                <MapPin size={12} /> Peta
                              </button>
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
