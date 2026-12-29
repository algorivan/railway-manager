import { AlertTriangle, CheckCircle2, Clock, Flame, MessageSquareText, MinusCircle, Star, TrendingDown, TrendingUp, X } from 'lucide-react';
import { evaluateReputationFactors, formatSimClock, getOtpBreakdownSummary } from '../sim/engine';
import { ISSUE_CATEGORY_LABELS } from '../sim/netizenCatalog';
import { getSocialSummary } from '../sim/netizenEngine';
import { getReachTierLabel } from '../sim/netizenTextGen';
import { useGameStore } from '../store/useGameStore';
import { usePacedGame } from './usePacedGame';

/**
 * Reputation Breakdown & Quality Audit Modal (opened by tapping the Star ★ / OTP pill in TopBar).
 * Shows real-time positive & negative drivers, commercial impact on demand/fares, and recent log.
 */
export function ReputationPanel() {
  const game = usePacedGame();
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
            <div className="u-row u-between u-gap-10">
              <div>
                <div className="u-flex u-gap-7" style={{ alignItems: 'baseline' }}>
                  <span className="mono u-fw-900 u-c-ink" style={{ fontSize: 22 }}>
                    {rep.stars.toFixed(1)} <Star size={18} fill="var(--rail-orange)" color="var(--rail-orange)" aria-label="bintang" />
                  </span>
                  <span className="mono u-fs-12 u-fw-700 u-c-muted">
                    ({rep.score}/100)
                  </span>
                </div>
                <div className="u-fs-11-5 u-fw-800 u-c-cobalt u-mt-2">
                  {rep.ratingLabel}
                </div>
              </div>
              <span
                className="badge-tag mono u-fs-10-5 u-p-4-8"
                style={{
                  background:
                      rep.estimatedDailyDelta > 0
                        ? 'var(--emerald-soft)'
                        : rep.estimatedDailyDelta < 0
                          ? 'var(--vermilion-soft)'
                          : 'var(--paper)',
                  color: trendColor,
                  border: `1px solid ${trendColor}`,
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

            <div className="gapeka-kpi-strip u-cols-3">
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">Daya Tarik</span>
                <strong className="mono u-fs-13-5 u-c-cobalt">
                  ×{rep.demandMultiplier.toFixed(2)}
                </strong>
              </div>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">Tarif Ideal</span>
                <strong className="mono u-fs-13-5 u-c-emerald">
                  +{rep.fareBonusPct}%
                </strong>
              </div>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">Ketepatan</span>
                <strong
                  className="mono u-fs-13-5"
                  style={{ color: game.otpPercent >= 85 ? 'var(--emerald)' : game.otpPercent < 75 ? 'var(--vermilion)' : 'var(--amber)' }}
                >
                  {Math.round(game.otpPercent)}%
                </strong>
              </div>
            </div>
          </div>

          {/* WargaNet Social Media Sentiment Summary & Direct Shortcut */}
          <div className="game-card">
            <div className="u-row u-between u-gap-8">
              <div className="u-row u-gap-6 u-fs-11 u-fw-800 u-c-cobalt" style={{ letterSpacing: 0.3 }}>
                <MessageSquareText size={13} />
                <span>SENTIMEN WARGANET</span>
                <span
                  className="mono u-fs-11 u-fw-900"
                  style={{ color: socialSummary.sentimentScore >= 65 ? 'var(--emerald)' : socialSummary.sentimentScore >= 45 ? 'var(--amber)' : 'var(--vermilion)' }}
                >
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

            <div className="gapeka-kpi-strip u-cols-3">
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">Keluhan</span>
                <strong
                  className="mono u-fs-13"
                  style={{ color: socialSummary.openComplaints > 0 ? 'var(--amber)' : 'var(--emerald)' }}
                >
                  {socialSummary.openComplaints}
                </strong>
              </div>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">Viral</span>
                <strong
                  className="mono u-fs-13"
                  style={{ color: socialSummary.viralComplaints > 0 ? 'var(--vermilion)' : 'var(--emerald)' }}
                >
                  {socialSummary.viralComplaints}
                </strong>
              </div>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">Efek Harian</span>
                <strong
                  className="mono u-fs-13"
                  style={{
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
              <div className="u-fs-10-5 u-c-muted">
                Belum ada sorotan
              </div>
            ) : (
              <div className="u-col u-gap-5">
                {socialSummary.topPosts.slice(0, 2).map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    className="warganet-rep-preview"
                    onClick={() => openSocialFromReputation?.()}
                  >
                    <div className="warganet-rep-preview-head">
                      <span className="mono u-fw-800 u-c-ink">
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
            <div className="u-row u-between u-gap-6">
              <div className="u-row u-gap-5 u-fs-11 u-fw-800 u-c-cobalt" style={{ letterSpacing: 0.3 }}>
                <Clock size={13} />
                <span>KETEPATAN WAKTU (OTP · {otpSummary.totalSamples}/{otpSummary.windowSize} TRIP)</span>
              </div>
              <span
                className="mono u-fs-12 u-fw-900"
                style={{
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

            <div className="gapeka-kpi-strip">
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">Tepat</span>
                <strong className="mono u-fs-13 u-c-emerald">
                  {otpSummary.ontimeCount}
                </strong>
              </div>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">Ringan</span>
                <strong className="mono u-fs-13 u-c-amber">
                  {otpSummary.minorDelayCount}
                </strong>
              </div>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">Berat</span>
                <strong className="mono u-fs-13 u-c-vermilion">
                  {otpSummary.majorDelayCount}
                </strong>
              </div>
              <div className="gapeka-kpi-cell">
                <span className="gapeka-kpi-label">Insiden</span>
                <strong className="mono u-fs-13 u-c-vermilion">
                  {otpSummary.incidentCount}
                </strong>
              </div>
            </div>

            {otpSummary.recentRecords.length === 0 ? (
              <div className="u-fs-10-5 u-c-muted">
                Belum ada kedatangan tercatat.
              </div>
            ) : (
              <div className="u-col u-gap-4">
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
                      className="u-row u-between u-gap-8 u-p-5-8 u-bg-paper u-fs-10-5"
                      key={rec.id}
                      style={{ border: '1px solid var(--rule-soft)' }}
                    >
                      <div className="u-min-w-0">
                        <div className="u-fw-700 u-c-ink">
                          {rec.trainName} · <span className="u-c-muted">{rec.routeName}</span>
                        </div>
                        <div className="mono u-fs-9 u-c-muted">
                          H{clk.day} {clk.hhmm} · {rec.reason}
                        </div>
                      </div>
                      <span className="mono u-fw-800 u-nowrap" style={{ color: badgeColor }}>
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
            <div className="u-fs-11 u-fw-800 u-c-muted" style={{ letterSpacing: 0.4 }}>
              FAKTOR REPUTASI
            </div>
            <div className="u-col u-gap-7">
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
                    className="u-flex u-items-start u-gap-8 u-p-8-10"
                    key={f.id}
                    style={{ background: bg, border: `1px solid ${border}` }}
                  >
                    {isPos ? (
                      <CheckCircle2 size={14} color={accent} style={{ flexShrink: 0, marginTop: 1 }} />
                    ) : isNeg ? (
                      <AlertTriangle size={14} color={accent} style={{ flexShrink: 0, marginTop: 1 }} />
                    ) : (
                      <MinusCircle size={14} color={accent} style={{ flexShrink: 0, marginTop: 1 }} />
                    )}
                    <div className="u-flex-1 u-min-w-0">
                      <div className="u-row u-between u-gap-6">
                        <strong className="u-fs-11-5 u-c-ink">{f.title}</strong>
                        <span className="mono u-fs-10 u-fw-800 u-nowrap" style={{ color: accent }}>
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
            <div className="u-fs-11 u-fw-800 u-c-muted" style={{ letterSpacing: 0.4 }}>
              RIWAYAT ({rep.recentEvents.length})
            </div>
            {rep.recentEvents.length === 0 ? (
              <div className="u-fs-11-5 u-c-muted">
                Belum ada riwayat
              </div>
            ) : (
              <div className="u-col u-gap-5">
                {rep.recentEvents.slice(0, 14).map((ev) => {
                  const clk = formatSimClock(ev.simTimeSec);
                  const isPos = ev.delta > 0;
                  return (
                    <div
                      className="u-row u-between u-gap-8 u-p-5-8 u-bg-paper u-fs-10-5"
                      key={ev.id}
                      style={{ border: '1px solid var(--rule-soft)' }}
                    >
                      <div className="u-min-w-0">
                        <div className="u-fw-700 u-c-ink">{ev.reason}</div>
                        <div className="mono u-fs-9 u-c-muted">
                          Hari {clk.day} • {clk.hhmm} WIB
                        </div>
                      </div>
                      <span
                        className="mono u-fw-800 u-nowrap"
                        style={{ color: isPos ? 'var(--emerald)' : 'var(--vermilion)' }}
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
