import { useState } from 'react';
import { Award, Banknote, CheckCircle2, FileText, Newspaper, X } from 'lucide-react';
import { formatSimClock } from '../sim/engine';
import { CAREER_MILESTONES } from '../sim/javaData';
import { useGameStore } from '../store/useGameStore';
import { formatRupiahCompact, formatRupiahExact } from './format';

export function MissionPsoPanel({ initialTab = 'career' }: { initialTab?: 'career' | 'pso' | 'news' }) {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const claimMilestone = useGameStore((s) => s.claimMilestone);
  const acceptPsoContract = useGameStore((s) => s.acceptPsoContract);

  const [tab, setTab] = useState<'career' | 'pso' | 'news'>(() =>
    game?.tutorialStep === 8 ? 'pso' : initialTab
  );

  if (!game) return null;

  return (
    <div className="game-panel-backdrop" onClick={() => setActivePanel(null)}>
      <div className="game-panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <div className="panel-title">
            <Award size={16} />
            <span>Misi Karir, Kontrak Modal & Log</span>
          </div>
          <button type="button" className="panel-close" onClick={() => setActivePanel(null)}>
            <X size={15} />
          </button>
        </div>

        <div className="panel-tabs">
          <button
            type="button"
            className={`tab-btn ${tab === 'career' ? 'active' : ''}`}
            onClick={() => setTab('career')}
          >
            Milestone Karir
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'pso' ? 'active' : ''} ${
              game.tutorialStep === 8 && tab !== 'pso' ? 'tutorial-highlight' : ''
            }`}
            onClick={() => setTab('pso')}
          >
            Kontrak & Modal
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'news' ? 'active' : ''}`}
            onClick={() => setTab('news')}
          >
            Log ({game.newsLog.length})
          </button>
        </div>

        <div className="panel-body">
          {tab === 'career' && (
            <div className="card-grid">
              {CAREER_MILESTONES.map((m) => {
                const claimed = Boolean(game.claimedMilestones[m.id]);
                const ready = !claimed && m.isComplete(game);
                return (
                  <div key={m.id} className={`game-card ${ready ? 'highlight' : ''}`}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="badge-tag" style={{ background: 'var(--paper)', border: '1px solid var(--rule-soft)' }}>
                        BAB {m.chapter}
                      </span>
                      <span className="mono" style={{ fontSize: 11.5, color: 'var(--emerald)', fontWeight: 800 }}>
                        +{formatRupiahCompact(m.rewardMoney)}
                      </span>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 800 }}>{m.title}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{m.description}</div>

                    {claimed ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--emerald)', fontWeight: 800 }}>
                        <CheckCircle2 size={14} /> Hadiah Telah Diklaim
                      </div>
                    ) : (
                      <button
                        type="button"
                        className={`game-btn ${ready ? 'success' : ''}`}
                        disabled={!ready}
                        onClick={() => claimMilestone(m.id)}
                      >
                        {ready ? 'Klaim Hadiah & Reputasi' : 'Belum Tercapai'}
                      </button>
                    )}
                  </div>
                );
              })}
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
                const isHighlightTutorial = game.tutorialStep === 8 && c.id === 'PSO_EKSPANSI_PERDANA';
                return (
                  <div key={c.id} className={`game-card ${c.active || isHighlightTutorial ? 'highlight' : ''} ${isHighlightTutorial ? 'tutorial-red-box' : ''}`}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 800 }}>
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
                          padding: '6px 8px',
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
                          padding: '6px 8px',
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
                      <strong className="mono" style={{ color: 'var(--ink)' }}>{formatRupiahExact(c.maxEconomyFare)}</strong> • OTP ≥{' '}
                      <strong className="mono" style={{ color: 'var(--ink)' }}>{c.minOtpPercent}%</strong>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--emerald)', fontWeight: 700 }}>
                      Subsidi: <strong className="mono">{formatRupiahCompact(c.subsidyPerTrip)}</strong>/trip •
                      Bonus tuntas: <strong className="mono">{formatRupiahCompact(c.completionBonus)}</strong>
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
                        className={`game-btn success ${isHighlightTutorial ? 'tutorial-red-box' : ''}`}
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
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 800 }}>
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
