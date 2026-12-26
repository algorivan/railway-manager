import { AlertTriangle, CheckCircle2, Clock, Flame, MessageSquareText, MinusCircle, Star, TrendingDown, TrendingUp, X } from 'lucide-react';
import { evaluateReputationFactors, formatSimClock, getOtpBreakdownSummary } from '../sim/engine';
import { ISSUE_CATEGORY_LABELS } from '../sim/netizenCatalog';
import { getSocialSummary } from '../sim/netizenEngine';
import { getReachTierLabel } from '../sim/netizenTextGen';
import { useGameStore } from '../store/useGameStore';

/**
 * Reputation Breakdown & Quality Audit Modal (opened by tapping the Star ★ / OTP pill in TopBar).
 * Shows real-time positive & negative drivers, commercial impact on demand/fares, and recent log.
 */
export function ReputationPanel() {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openSocialFromReputation = useGameStore((s) => s.openSocialFromReputation);

  if (!game) return null;

  const rep = evaluateReputationFactors(game);
  const otpSummary = getOtpBreakdownSummary(game);
  const socialSummary = getSocialSummary(game);
  const trendColor =
    rep.estimatedDailyDelta > 0
      ? 'var(--emerald)'
      : rep.estimatedDailyDelta < 0
        ? 'var(--vermilion)'
        : 'var(--muted)';

  return (
    <div className="game-panel-backdrop" onClick={() => setActivePanel(null)}>
      <div className="game-panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <div className="panel-title">
            <Star size={16} fill="#facc15" color="#b45309" />
            <span>Reputasi & Kualitas Layanan</span>
          </div>
          <button type="button" className="panel-close" onClick={() => setActivePanel(null)}>
            <X size={15} />
          </button>
        </div>

        <div className="panel-body">
          {/* Headline Star Rating + Commercial Impact */}
          <div className="game-card highlight">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
                  <span className="mono" style={{ fontSize: 22, fontWeight: 900, color: 'var(--ink)' }}>
                    {rep.stars.toFixed(1)} ★
                  </span>
                  <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>
                    ({rep.score}/100)
                  </span>
                </div>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--cobalt)', marginTop: 2 }}>
                  {rep.ratingLabel}
                </div>
              </div>
              <span
                className="badge-tag mono"
                style={{
                  background:
                    rep.estimatedDailyDelta > 0
                      ? 'var(--emerald-soft)'
                      : rep.estimatedDailyDelta < 0
                        ? 'var(--vermilion-soft)'
                        : 'var(--paper)',
                  color: trendColor,
                  border: `1px solid ${trendColor}`,
                  fontSize: 10.5,
                  padding: '4px 8px',
                }}
              >
                {rep.estimatedDailyDelta > 0 ? (
                  <TrendingUp size={11} />
                ) : rep.estimatedDailyDelta < 0 ? (
                  <TrendingDown size={11} />
                ) : null}
                {rep.estimatedDailyDelta > 0 ? '+' : ''}
                {rep.estimatedDailyDelta.toFixed(1)} / hari
              </span>
            </div>

            <div className="meter-track" style={{ height: 8 }}>
              <div
                className="meter-fill"
                style={{
                  width: `${rep.score}%`,
                  background:
                    rep.score >= 75
                      ? 'var(--emerald)'
                      : rep.score >= 50
                        ? 'var(--cobalt)'
                        : rep.score >= 35
                          ? 'var(--amber)'
                          : 'var(--vermilion)',
                }}
              />
            </div>

            <div className="gapeka-kpi-strip" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">DAYA TARIK PAX</span>
                <strong className="mono" style={{ fontSize: 12.5, color: 'var(--cobalt)' }}>
                  ×{rep.demandMultiplier.toFixed(2)}
                </strong>
              </div>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">TARIF IDEAL</span>
                <strong className="mono" style={{ fontSize: 12.5, color: 'var(--emerald)' }}>
                  +{rep.fareBonusPct}%
                </strong>
              </div>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">KETEPATAN OTP</span>
                <strong
                  className="mono"
                  style={{
                    fontSize: 12.5,
                    color: game.otpPercent >= 85 ? 'var(--emerald)' : game.otpPercent < 75 ? 'var(--vermilion)' : 'var(--amber)',
                  }}
                >
                  {Math.round(game.otpPercent)}%
                </strong>
              </div>
            </div>
          </div>

          {/* WargaNet Social Media Sentiment Summary & Direct Shortcut */}
          <div className="game-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 800, color: 'var(--cobalt)', letterSpacing: 0.3 }}>
                <MessageSquareText size={13} />
                <span>SENTIMEN WARGANET</span>
                <span className="mono" style={{ fontSize: 11, fontWeight: 900, color: socialSummary.sentimentScore >= 65 ? 'var(--emerald)' : socialSummary.sentimentScore >= 45 ? 'var(--amber)' : 'var(--vermilion)' }}>
                  {socialSummary.sentimentScore}%
                </span>
              </div>
              <button
                type="button"
                className="warganet-rep-cta"
                onClick={() => openSocialFromReputation?.()}
              >
                Buka WargaNet
              </button>
            </div>

            <div className="warganet-stance-bar" aria-label="Distribusi Sentimen WargaNet">
              {socialSummary.proPct > 0 && <span className="seg-pos" style={{ width: `${socialSummary.proPct}%` }} />}
              {socialSummary.neutralPct > 0 && <span className="seg-neu" style={{ width: `${socialSummary.neutralPct}%` }} />}
              {socialSummary.contraPct > 0 && <span className="seg-neg" style={{ width: `${socialSummary.contraPct}%` }} />}
            </div>

            <div className="gapeka-kpi-strip" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">KELUHAN AKTIF</span>
                <strong className="mono" style={{ fontSize: 12, color: socialSummary.openComplaints > 0 ? 'var(--amber)' : 'var(--emerald)' }}>
                  {socialSummary.openComplaints}
                </strong>
              </div>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">KRISIS VIRAL</span>
                <strong className="mono" style={{ fontSize: 12, color: socialSummary.viralComplaints > 0 ? 'var(--vermilion)' : 'var(--emerald)' }}>
                  {socialSummary.viralComplaints}
                </strong>
              </div>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">EFEK HARIAN</span>
                <strong
                  className="mono"
                  style={{
                    fontSize: 12,
                    color:
                      socialSummary.estimatedDailyRepDelta < 0
                        ? 'var(--vermilion)'
                        : socialSummary.estimatedDailyRepDelta > 0
                          ? 'var(--emerald)'
                          : 'var(--muted)',
                  }}
                >
                  {socialSummary.estimatedDailyRepDelta > 0 ? '+' : ''}
                  {socialSummary.estimatedDailyRepDelta.toFixed(1)}
                </strong>
              </div>
            </div>

            {socialSummary.topPosts.length === 0 ? (
              <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>
                Belum ada sorotan warga net · sentimen publik stabil
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {socialSummary.topPosts.slice(0, 2).map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    className="warganet-rep-preview"
                    onClick={() => openSocialFromReputation?.()}
                  >
                    <div className="warganet-rep-preview-head">
                      <span className="mono" style={{ fontWeight: 800, color: 'var(--ink)' }}>
                        {post.handle}
                      </span>
                      <span className="warganet-cat-chip">
                        {ISSUE_CATEGORY_LABELS[post.category]}
                      </span>
                      <span className={`warganet-reach-pill tier-${post.reachTier}`}>
                        {post.reachTier === 'viral' && <Flame size={9} />}
                        {getReachTierLabel(post.reachTier)}
                      </span>
                    </div>
                    <div className="warganet-rep-preview-text">{post.text}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Transparent Rolling-Window OTP Breakdown */}
          <div className="game-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 800, color: 'var(--cobalt)', letterSpacing: 0.3 }}>
                <Clock size={13} />
                <span>KETEPATAN WAKTU (OTP · {otpSummary.totalSamples}/{otpSummary.windowSize} TRIP)</span>
              </div>
              <span
                className="mono"
                style={{
                  fontSize: 12,
                  fontWeight: 900,
                  color:
                    otpSummary.otpPercent >= 85
                      ? 'var(--emerald)'
                      : otpSummary.otpPercent < 70
                        ? 'var(--vermilion)'
                        : 'var(--amber)',
                }}
              >
                {otpSummary.otpPercent}%
              </span>
            </div>

            <div className="gapeka-kpi-strip" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">TEPAT</span>
                <strong className="mono" style={{ fontSize: 12, color: 'var(--emerald)' }}>
                  {otpSummary.ontimeCount}
                </strong>
              </div>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">RINGAN</span>
                <strong className="mono" style={{ fontSize: 12, color: 'var(--amber)' }}>
                  {otpSummary.minorDelayCount}
                </strong>
              </div>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">BERAT</span>
                <strong className="mono" style={{ fontSize: 12, color: 'var(--vermilion)' }}>
                  {otpSummary.majorDelayCount}
                </strong>
              </div>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">INSIDEN</span>
                <strong className="mono" style={{ fontSize: 12, color: 'var(--vermilion)' }}>
                  {otpSummary.incidentCount}
                </strong>
              </div>
            </div>

            {otpSummary.recentRecords.length === 0 ? (
              <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>
                Belum ada kedatangan tercatat. Selesaikan perjalanan tepat waktu (&lt;8 mnt) untuk menjaga OTP ≥ 90%.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {otpSummary.recentRecords.slice(0, 6).map((rec) => {
                  const clk = formatSimClock(rec.simTimeSec);
                  const badgeColor =
                    rec.outcome === 'ontime'
                      ? 'var(--emerald)'
                      : rec.outcome === 'minor_delay'
                        ? 'var(--amber)'
                        : 'var(--vermilion)';
                  return (
                    <div
                      key={rec.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        padding: '5px 8px',
                        background: 'var(--paper)',
                        border: '1px solid var(--rule-soft)',
                        fontSize: 10.5,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, color: 'var(--ink)' }}>
                          {rec.trainName} · <span style={{ color: 'var(--muted)' }}>{rec.routeName}</span>
                        </div>
                        <div className="mono" style={{ fontSize: 9, color: 'var(--muted)' }}>
                          H{clk.day} {clk.hhmm} · {rec.reason}
                        </div>
                      </div>
                      <span className="mono" style={{ fontWeight: 800, color: badgeColor, whiteSpace: 'nowrap' }}>
                        {rec.score}%
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Positive & Negative Factors */}
          <div className="game-card">
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--muted)', letterSpacing: 0.4 }}>
              FAKTOR REPUTASI
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {rep.factors.map((f) => {
                const isPos = f.impact === 'positive';
                const isNeg = f.impact === 'negative';
                const bg = isPos
                  ? 'var(--emerald-soft)'
                  : isNeg
                    ? 'var(--vermilion-soft)'
                    : 'var(--paper)';
                const border = isPos
                  ? 'var(--emerald)'
                  : isNeg
                    ? 'var(--vermilion)'
                    : 'var(--rule-soft)';
                const accent = isPos
                  ? 'var(--emerald)'
                  : isNeg
                    ? 'var(--vermilion)'
                    : 'var(--muted)';

                return (
                  <div
                    key={f.id}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                      padding: '8px 10px',
                      background: bg,
                      border: `1px solid ${border}`,
                    }}
                  >
                    {isPos ? (
                      <CheckCircle2 size={14} color={accent} style={{ flexShrink: 0, marginTop: 1 }} />
                    ) : isNeg ? (
                      <AlertTriangle size={14} color={accent} style={{ flexShrink: 0, marginTop: 1 }} />
                    ) : (
                      <MinusCircle size={14} color={accent} style={{ flexShrink: 0, marginTop: 1 }} />
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <strong style={{ fontSize: 11.5, color: 'var(--ink)' }}>{f.title}</strong>
                        <span className="mono" style={{ fontSize: 10, fontWeight: 800, color: accent, whiteSpace: 'nowrap' }}>
                          {f.deltaHint}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Reputation Change Log */}
          <div className="game-card">
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--muted)', letterSpacing: 0.4 }}>
              RIWAYAT ({rep.recentEvents.length})
            </div>
            {rep.recentEvents.length === 0 ? (
              <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                Belum ada riwayat
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {rep.recentEvents.slice(0, 14).map((ev) => {
                  const clk = formatSimClock(ev.simTimeSec);
                  const isPos = ev.delta > 0;
                  return (
                    <div
                      key={ev.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        padding: '5px 8px',
                        background: 'var(--paper)',
                        border: '1px solid var(--rule-soft)',
                        fontSize: 10.5,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, color: 'var(--ink)' }}>{ev.reason}</div>
                        <div className="mono" style={{ fontSize: 9, color: 'var(--muted)' }}>
                          Hari {clk.day} • {clk.hhmm} WIB
                        </div>
                      </div>
                      <span
                        className="mono"
                        style={{
                          fontWeight: 800,
                          color: isPos ? 'var(--emerald)' : 'var(--vermilion)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {isPos ? '+' : ''}
                        {ev.delta.toFixed(2)}
                      </span>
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
