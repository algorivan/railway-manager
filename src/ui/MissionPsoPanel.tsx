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
  MapPin,
  Newspaper,
  Search,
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
import { formatSimClock } from '../sim/engine';
import { useGameStore } from '../store/useGameStore';
import { formatRupiahCompact, formatRupiahExact } from './format';

const CATEGORY_META: Record<
  MissionCategory,
  { label: string; color: string; bg: string }
> = {
  fleet: { label: 'Armada', color: 'var(--cobalt)', bg: 'var(--cobalt-soft)' },
  corridor: { label: 'Koridor', color: 'var(--kai-orange)', bg: 'var(--kai-orange-soft)' },
  schedule: { label: 'GAPEKA', color: '#6d28d9', bg: '#f3e8ff' },
  ops: { label: 'Operasi', color: 'var(--emerald)', bg: 'var(--emerald-soft)' },
  finance: { label: 'Modal & PSO', color: '#0f766e', bg: '#ccfbf1' },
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

  const [tab, setTab] = useState<'career' | 'pso' | 'news'>(() =>
    game?.tutorialStep === 8 ? 'pso' : initialTab
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'chapter' | 'ready' | 'pending' | 'claimed'>(
    'chapter'
  );

  // Evaluate all 100 missions cleanly in one memoized pass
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
      const pct = claimed
        ? 100
        : Math.round((doneStepCount / Math.max(1, stepResults.length)) * 100);
      return {
        mission: m,
        claimed,
        ready,
        complete,
        stepResults,
        doneStepCount,
        pct,
        metricText: m.getMetricText(game),
      };
    });
  }, [game]);

  // Spotlight: prefer first ready-to-claim mission, else first unclaimed sequential mission
  const activeGuided = useMemo(() => {
    return (
      evaluated.find((e) => e.ready) ??
      evaluated.find((e) => !e.claimed) ??
      evaluated[evaluated.length - 1]
    );
  }, [evaluated]);

  const defaultChapter = activeGuided?.mission.chapter ?? 1;
  const [selectedChapter, setSelectedChapter] = useState<number>(defaultChapter);

  if (!game) return null;

  const totalCount = evaluated.length;
  const claimedCount = evaluated.filter((e) => e.claimed).length;
  const readyList = evaluated.filter((e) => e.ready);
  const readyTotalMoney = readyList.reduce((sum, e) => sum + e.mission.rewardMoney, 0);
  const overallPct = Math.round((claimedCount / Math.max(1, totalCount)) * 100);

  const chapterStats = CAREER_CHAPTERS.map((ch) => {
    const items = evaluated.filter((e) => e.mission.chapter === ch.chapter);
    const done = items.filter((e) => e.claimed).length;
    const ready = items.filter((e) => e.ready).length;
    return { ...ch, total: items.length, done, ready };
  });

  const activeChapterMeta =
    chapterStats.find((c) => c.chapter === selectedChapter) ?? chapterStats[0];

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

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const visibleMissions = evaluated.filter((entry) => {
    const { mission: m, claimed, ready } = entry;
    if (trimmedQuery) {
      const hay = `${m.order} ${m.title} ${m.description} ${m.capitalPurpose} ${m.chapterTitle} bab ${m.chapter}`.toLowerCase();
      if (!hay.includes(trimmedQuery)) return false;
      if (statusFilter === 'ready') return ready;
      if (statusFilter === 'pending') return !claimed;
      if (statusFilter === 'claimed') return claimed;
      return true;
    }
    if (statusFilter === 'ready') return ready;
    if (statusFilter === 'claimed') return claimed;
    if (statusFilter === 'pending') return !claimed && m.chapter === selectedChapter;
    return m.chapter === selectedChapter;
  });

  return (
    <div className="game-panel-backdrop" onClick={() => setActivePanel(null)}>
      <div className="game-panel mission-panel-wide" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <div className="panel-title">
            <Award size={16} />
            <span>Misi Karir 100 Tingkat, Kontrak & Log</span>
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
            Karir 100 Misi ({claimedCount}/{totalCount})
            {readyList.length > 0 && (
              <span className="mission-tab-pill">{readyList.length}</span>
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
            Kontrak & Modal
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
              {/* 1. Campaign Overall Progress Hero */}
              <div className="mission-campaign-hero">
                <div className="mission-hero-top">
                  <div>
                    <div className="mission-hero-kicker">PETA JALAN EKSPANSI NUSANTARA</div>
                    <div className="mission-hero-title">
                      {claimedCount} / {totalCount} Misi Tuntas ({overallPct}%)
                    </div>
                  </div>
                  {readyList.length > 0 && (
                    <button
                      type="button"
                      className="game-btn kai-orange mission-claim-all-btn"
                      onClick={() => {
                        for (const entry of readyList) {
                          claimMilestone(entry.mission.id);
                        }
                      }}
                    >
                      <Banknote size={14} />
                      Klaim {readyList.length} Misi (+{formatRupiahCompact(readyTotalMoney)})
                    </button>
                  )}
                </div>
                <div className="mission-hero-bar">
                  <div className="mission-hero-bar-fill" style={{ width: `${overallPct}%` }} />
                </div>
                <div className="mission-hero-foot">
                  <span>
                    Setiap misi memberikan modal kas & reputasi untuk membiayai armada, GAPEKA, dan
                    pembukaan koridor berikutnya.
                  </span>
                </div>
              </div>

              {/* 2. Guided Active Mission Spotlight (Step-by-Step Coach) */}
              {activeGuided && !activeGuided.claimed && (
                <div className="mission-spotlight-card">
                  <div className="mission-spotlight-strip">
                    <span>
                      PANDUAN MISI AKTIF · #{activeGuided.mission.order}/{totalCount}
                    </span>
                    <span className="mono">
                      BAB {activeGuided.mission.chapter} · {activeGuided.doneStepCount}/
                      {activeGuided.stepResults.length} LANGKAH
                    </span>
                  </div>

                  <div className="mission-spotlight-body">
                    <div className="mission-spotlight-head">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="mission-spotlight-badges">
                          <span
                            className="mission-cat-pill"
                            style={{
                              color: CATEGORY_META[activeGuided.mission.category].color,
                              background: CATEGORY_META[activeGuided.mission.category].bg,
                            }}
                          >
                            <CategoryIcon category={activeGuided.mission.category} />
                            {CATEGORY_META[activeGuided.mission.category].label}
                          </span>
                          <span className="mission-metric-pill mono">
                            {activeGuided.metricText}
                          </span>
                        </div>
                        <h3 className="mission-spotlight-title">
                          #{activeGuided.mission.order}. {activeGuided.mission.title}
                        </h3>
                        <p className="mission-spotlight-desc">
                          {activeGuided.mission.description}
                        </p>
                      </div>

                      <div className="mission-reward-box">
                        <span className="mission-reward-label">HADIAH MODAL</span>
                        <strong className="mono">
                          +{formatRupiahCompact(activeGuided.mission.rewardMoney)}
                        </strong>
                        <small>+{activeGuided.mission.rewardRep} Reputasi</small>
                      </div>
                    </div>

                    <div className="mission-capital-note">
                      <Banknote size={13} color="var(--emerald)" />
                      <span>
                        <strong>Peruntukan Modal:</strong> {activeGuided.mission.capitalPurpose}
                      </span>
                    </div>

                    {/* Step-by-Step Guided Checklist */}
                    <div className="mission-steps-list">
                      {activeGuided.stepResults.map((sr, idx) => {
                        const isCurrentNext =
                          !sr.done &&
                          activeGuided.stepResults.slice(0, idx).every((prev) => prev.done);
                        return (
                          <div
                            key={sr.step.id}
                            className={`mission-step-item ${
                              sr.done ? 'done' : isCurrentNext ? 'current' : ''
                            }`}
                          >
                            <span className="mission-step-num mono">
                              {sr.done ? <CheckCircle2 size={14} color="var(--emerald)" /> : idx + 1}
                            </span>
                            <div className="mission-step-copy">
                              <div className="mission-step-label">
                                {sr.step.label}
                                {isCurrentNext && (
                                  <span className="mission-next-pill">Langkah Sekarang</span>
                                )}
                              </div>
                              {sr.step.hint && !sr.done && (
                                <div className="mission-step-hint">{sr.step.hint}</div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mission-spotlight-actions">
                      {activeGuided.ready ? (
                        <button
                          type="button"
                          className="game-btn success"
                          onClick={() => claimMilestone(activeGuided.mission.id)}
                        >
                          <CheckCircle2 size={14} /> Klaim Hadiah +
                          {formatRupiahCompact(activeGuided.mission.rewardMoney)}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="game-btn kai-orange"
                          onClick={() => executeMissionTarget(activeGuided.mission)}
                        >
                          {activeGuided.mission.actionTarget.kind === 'map_corridor' ? (
                            <MapPin size={14} />
                          ) : (
                            <ArrowRight size={14} />
                          )}
                          {activeGuided.mission.actionTarget.label}
                        </button>
                      )}
                      {selectedChapter !== activeGuided.mission.chapter && (
                        <button
                          type="button"
                          className="game-btn"
                          onClick={() => {
                            sfx.click();
                            setSelectedChapter(activeGuided.mission.chapter);
                            setStatusFilter('chapter');
                          }}
                        >
                          Lihat Bab {activeGuided.mission.chapter}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 3. Chapter Selector Strip (Bab 1..10) */}
              <div className="mission-chapter-rail" role="tablist" aria-label="Pilih Bab Misi">
                {chapterStats.map((ch) => {
                  const isActive = selectedChapter === ch.chapter && statusFilter !== 'ready' && !trimmedQuery;
                  const allDone = ch.done === ch.total;
                  return (
                    <button
                      key={ch.chapter}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`mission-chapter-pill ${isActive ? 'active' : ''} ${
                        allDone ? 'completed' : ''
                      }`}
                      onClick={() => {
                        sfx.click();
                        setSelectedChapter(ch.chapter);
                        if (statusFilter === 'ready' || statusFilter === 'claimed') {
                          setStatusFilter('chapter');
                        }
                      }}
                    >
                      <span className="mono">{ch.badge}</span>
                      <small className="mono">
                        {ch.done}/{ch.total}
                      </small>
                      {ch.ready > 0 && <span className="mission-ch-dot">{ch.ready}</span>}
                    </button>
                  );
                })}
              </div>

              {/* 4. Search & Filter Bar */}
              <div className="mission-toolbar">
                <div className="mission-search-wrap">
                  <Search size={13} color="var(--muted)" />
                  <input
                    type="search"
                    className="mission-search-input"
                    placeholder="Cari dari 100 misi (mis. CC206, Surabaya, Jalur Ganda, PSO)..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <div className="mission-filter-pills">
                  {(
                    [
                      ['chapter', `Bab ${selectedChapter}`],
                      ['ready', `Siap Klaim (${readyList.length})`],
                      ['pending', 'Aktif'],
                      ['claimed', `Tuntas (${claimedCount})`],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`mission-filter-btn ${statusFilter === id ? 'active' : ''}`}
                      onClick={() => {
                        sfx.click();
                        setStatusFilter(id);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Chapter Info Banner */}
              {!trimmedQuery && (statusFilter === 'chapter' || statusFilter === 'pending') && activeChapterMeta && (
                <div className="mission-chapter-banner">
                  <div>
                    <strong>
                      Bab {activeChapterMeta.chapter}: {activeChapterMeta.title}
                    </strong>
                    <p>{activeChapterMeta.subtitle}</p>
                  </div>
                  <span className="mono mission-ch-progress-badge">
                    Misi #{activeChapterMeta.missionRange[0]}–#{activeChapterMeta.missionRange[1]} ·{' '}
                    {activeChapterMeta.done}/{activeChapterMeta.total}
                  </span>
                </div>
              )}

              {/* 5. Mission Cards Grid */}
              {visibleMissions.length === 0 ? (
                <div className="game-card" style={{ textAlign: 'center', padding: 18 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--muted)' }}>
                    {statusFilter === 'ready'
                      ? 'Belum ada misi yang siap diklaim saat ini. Ikuti Panduan Misi Aktif di atas!'
                      : 'Tidak ada misi yang cocok dengan filter pencarian.'}
                  </div>
                </div>
              ) : (
                <div className="card-grid mission-cards-grid">
                  {visibleMissions.map((entry) => {
                    const { mission: m, claimed, ready, stepResults, metricText } = entry;
                    const cat = CATEGORY_META[m.category];
                    return (
                      <div
                        key={m.id}
                        className={`game-card mission-tier-card ${
                          ready ? 'highlight ready' : claimed ? 'claimed' : ''
                        }`}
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
                            <span>+{m.rewardRep} Rep</span>
                          </div>
                        </div>

                        <div className="mission-card-title">{m.title}</div>
                        <div className="mission-card-desc">{m.description}</div>

                        <div className="mission-card-capital">
                          <Banknote size={11} /> {m.capitalPurpose}
                        </div>

                        {/* Compact Step-by-Step Checklist */}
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
                          {claimed ? (
                            <span className="mission-claimed-tag">
                              <CheckCircle2 size={13} /> Tuntas
                            </span>
                          ) : ready ? (
                            <button
                              type="button"
                              className="game-btn success mission-card-cta"
                              onClick={() => claimMilestone(m.id)}
                            >
                              Klaim Hadiah
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="game-btn primary mission-card-cta"
                              onClick={() => executeMissionTarget(m)}
                            >
                              {m.actionTarget.kind === 'map_corridor' ? 'Buka Peta →' : 'Kerjakan →'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'pso' && (
            <div className="card-grid">
              {game.tutorialStep === 8 && (
                <div className="tutorial-red-guide-bar">
                  <span className="tutorial-red-tag">KONTRAK PSO</span>
                  <span style={{ flex: 1 }}>
                    Klik tombol Terima pada Kontrak Ekspansi (kotak merah) untuk mencairkan modal +Rp 25 M!
                  </span>
                </div>
              )}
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
                          <Banknote size={14} /> SUNTIKAN MODAL DI MUKA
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
                      Syarat: Tarif Ekonomi ≤{' '}
                      <strong className="mono" style={{ color: 'var(--ink)' }}>
                        {formatRupiahExact(c.maxEconomyFare)}
                      </strong>{' '}
                      • OTP ≥{' '}
                      <strong className="mono" style={{ color: 'var(--ink)' }}>
                        {c.minOtpPercent}%
                      </strong>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--emerald)', fontWeight: 700 }}>
                      Subsidi: <strong className="mono">{formatRupiahCompact(c.subsidyPerTrip)}</strong>
                      /trip • Bonus tuntas:{' '}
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
                          if (isHighlightTutorial) setActivePanel('fleet');
                        }}
                      >
                        {c.upfrontGrant > 0
                          ? `Terima (+${formatRupiahCompact(c.upfrontGrant)})`
                          : 'Terima Kontrak'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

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
  );
}
