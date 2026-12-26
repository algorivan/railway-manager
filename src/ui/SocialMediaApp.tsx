import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  Clock,
  EyeOff,
  Flame,
  Heart,
  Megaphone,
  MessageCircle,
  Repeat2,
  Send,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { formatSimClock } from '../sim/engine';
import { ISSUE_CATEGORY_LABELS, NETIZEN_INFLUENCERS } from '../sim/netizenCatalog';
import {
  ensureSocialState,
  estimateComplaintCompensationCost,
  evaluateInfluencerRisk,
  getSocialSummary,
  isComplaintRootCauseResolved,
} from '../sim/netizenEngine';
import { getReachTierLabel } from '../sim/netizenTextGen';
import type { InfluencerId, SocialPost } from '../sim/netizenTypes';
import type { GameState } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { InfoGuideButton } from './GuidebookPanel';
import { PriceTag } from './PriceTag';

type SocialTab = 'feed' | 'triage' | 'kol';
type FeedFilter = 'all' | 'complaint' | 'viral' | 'praise';

function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)} jt`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)} rb`;
  return String(n);
}

function formatRemainingSla(targetSec: number | undefined, nowSec: number): string | null {
  if (!targetSec) return null;
  const remMin = Math.max(1, Math.round((targetSec - nowSec) / 60));
  const h = Math.floor(remMin / 60);
  const m = remMin % 60;
  return h > 0 ? `${h}j ${m}m` : `${m}m`;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function StanceBar({
  negative,
  neutral,
  positive,
}: {
  negative: number;
  neutral: number;
  positive: number;
}) {
  const negPct = Math.round(negative * 100);
  const posPct = Math.round(positive * 100);
  const neuPct = Math.max(0, Math.min(100 - negPct - posPct, Math.round(neutral * 100) || (100 - negPct - posPct)));
  return (
    <div
      className="warganet-stance-bar"
      aria-label={`Sentimen: Positif ${posPct}%, Netral ${neuPct}%, Kontra ${negPct}%`}
    >
      {posPct > 0 && <span className="seg-pos" style={{ width: `${posPct}%` }} />}
      {neuPct > 0 && <span className="seg-neu" style={{ width: `${neuPct}%` }} />}
      {negPct > 0 && <span className="seg-neg" style={{ width: `${negPct}%` }} />}
    </div>
  );
}

export function SocialMediaApp({
  game,
  onBack,
  onMinimize,
}: {
  game: GameState;
  onBack: () => void;
  onMinimize: () => void;
}) {
  const handleSocialComplaint = useGameStore((s) => s.handleSocialComplaint);
  const launchKolCampaign = useGameStore((s) => s.launchKolCampaign);
  const markSocialPostsRead = useGameStore((s) => s.markSocialPostsRead);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openRoutePanelTab = useGameStore((s) => s.openRoutePanelTab);

  const [tab, setTab] = useState<SocialTab>('feed');
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [showKolPicker, setShowKolPicker] = useState(false);
  const [campaignRouteId, setCampaignRouteId] = useState<string>('');

  const social = useMemo(() => ensureSocialState(game), [game]);
  const summary = useMemo(() => getSocialSummary(game), [game]);

  useEffect(() => {
    if (summary.unreadCount > 0 && markSocialPostsRead) {
      markSocialPostsRead();
    }
  }, [summary.unreadCount, markSocialPostsRead]);

  const activeRoutes = useMemo(
    () => Object.values(game.routes).filter((r) => r.active),
    [game.routes]
  );

  const selectedPost = useMemo(
    () => (selectedPostId ? social.posts.find((p) => p.id === selectedPostId) ?? null : null),
    [social.posts, selectedPostId]
  );

  const filteredPosts = useMemo(() => {
    return social.posts.filter((p) => {
      if (filter === 'complaint') return p.kind === 'complaint';
      if (filter === 'viral') return p.reachTier === 'viral' || p.reachTier === 'ramai';
      if (filter === 'praise') return p.kind === 'praise' || p.kind === 'campaign';
      return true;
    });
  }, [social.posts, filter]);

  const triagePosts = useMemo(() => {
    const rankTier = (t: SocialPost['reachTier']) =>
      t === 'viral' ? 3 : t === 'ramai' ? 2 : 1;
    return social.posts
      .filter((p) => p.kind === 'complaint' && (p.status === 'open' || p.status === 'backfired'))
      .sort((a, b) => {
        const td = rankTier(b.reachTier) - rankTier(a.reachTier);
        return td !== 0 ? td : (a.escalatesAtSimSec ?? Infinity) - (b.escalatesAtSimSec ?? Infinity);
      });
  }, [social.posts]);

  const jumpToOperationalFix = (post: SocialPost) => {
    const root = isComplaintRootCauseResolved(game, post);
    const target = root.fixTarget;
    if (!target) return;
    sfx.click();
    if (target.panel === 'train' && target.entityId && game.trainsets[target.entityId]) {
      setSelectedTrainId(target.entityId);
      setFollowTrainId(target.entityId);
      onMinimize();
      return;
    }
    if (target.panel === 'route') {
      openRoutePanelTab('routes');
      onMinimize();
      return;
    }
    if (target.panel === 'depot') {
      setActivePanel('depot');
      onMinimize();
      return;
    }
    setActivePanel('staff');
    onMinimize();
  };

  const sentimentTone =
    summary.sentimentScore >= 68
      ? 'good'
      : summary.sentimentScore >= 46
        ? 'warn'
        : 'danger';

  // === Post Detail & Complaint Handling Sub-View ===
  if (selectedPost) {
    const rootCheck = isComplaintRootCauseResolved(game, selectedPost);
    const compCost = estimateComplaintCompensationCost(game, selectedPost);
    const canHandle =
      selectedPost.kind === 'complaint' && selectedPost.status !== 'resolved';
    const slaLabel = formatRemainingSla(selectedPost.escalatesAtSimSec, game.simTimeSec);
    const clk = formatSimClock(selectedPost.simTimeSec);
    const posPct = Math.round(selectedPost.stanceMix.positive * 100);
    const negPct = Math.round(selectedPost.stanceMix.negative * 100);
    const neuPct = Math.max(0, 100 - posPct - negPct);

    return (
      <div className="phone-subapp warganet-app">
        <div className="warganet-header">
          <button
            type="button"
            className="warganet-hdr-btn"
            aria-label="Kembali ke Linimasa"
            onClick={() => {
              sfx.click();
              setShowKolPicker(false);
              setSelectedPostId(null);
            }}
          >
            <ChevronLeft size={16} />
          </button>
          <div className="warganet-hdr-title">
            <strong>Utas WargaNet</strong>
            <span className={`warganet-reach-pill tier-${selectedPost.reachTier}`}>
              {getReachTierLabel(selectedPost.reachTier)}
            </span>
          </div>
          <button
            type="button"
            className="warganet-hdr-btn"
            aria-label="Geser ponsel ke samping"
            onClick={onMinimize}
          >
            <ChevronLeft size={15} />
          </button>
        </div>

        <div className="phone-subapp-scroll warganet-scroll">
          {/* Original Post */}
          <div className={`warganet-card detail tier-${selectedPost.reachTier}`}>
            <div className="warganet-post-head">
              <span
                className="warganet-avatar"
                style={{ background: selectedPost.avatarColor }}
              >
                {initialsOf(selectedPost.displayName)}
              </span>
              <div className="warganet-author">
                <strong>{selectedPost.displayName}</strong>
                <span className="mono">{selectedPost.handle}</span>
              </div>
              <span className="warganet-plat-chip">{selectedPost.platform}</span>
            </div>

            <div className="warganet-chip-row">
              <span className="warganet-cat-chip">
                {ISSUE_CATEGORY_LABELS[selectedPost.category]}
              </span>
              <span className="warganet-meta-chip mono">
                H{clk.day} {clk.hhmm}
              </span>
              {selectedPost.entityRef?.label && (
                <span className="warganet-meta-chip">{selectedPost.entityRef.label}</span>
              )}
              {slaLabel && canHandle && (
                <span className="warganet-sla-chip mono">
                  <Clock size={10} /> {slaLabel}
                </span>
              )}
            </div>

            <p className="warganet-body-text">{selectedPost.text}</p>

            {selectedPost.hashtags.length > 0 && (
              <div className="warganet-tags">
                {selectedPost.hashtags.map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
            )}

            <StanceBar
              negative={selectedPost.stanceMix.negative}
              neutral={selectedPost.stanceMix.neutral}
              positive={selectedPost.stanceMix.positive}
            />

            <div className="warganet-stance-legend mono">
              <span className="pos">Pro {posPct}%</span>
              <span className="neu">Netral {neuPct}%</span>
              <span className="neg">Kontra {negPct}%</span>
            </div>

            <div className="warganet-metrics-row mono">
              <span>
                <Heart size={11} /> {formatCompactCount(selectedPost.likes)}
              </span>
              <span>
                <Repeat2 size={11} /> {formatCompactCount(selectedPost.reposts)}
              </span>
              <span>
                <MessageCircle size={11} /> {selectedPost.replies.length}
              </span>
            </div>
          </div>

          {/* Root Cause Status + Action Matrix */}
          {selectedPost.kind === 'complaint' && (
            <div className="warganet-action-box">
              <div className="warganet-action-head">
                <span
                  className={`warganet-root-badge ${rootCheck.resolved ? 'is-ok' : 'is-bad'}`}
                >
                  {rootCheck.resolved ? (
                    <CheckCircle2 size={11} />
                  ) : (
                    <AlertTriangle size={11} />
                  )}
                  <span>{rootCheck.statusLabel}</span>
                </span>
                <span className={`warganet-status-badge st-${selectedPost.status}`}>
                  {selectedPost.status === 'resolved'
                    ? 'Selesai'
                    : selectedPost.status === 'backfired'
                      ? 'Backfire'
                      : selectedPost.status === 'ignored'
                        ? 'Diabaikan'
                        : 'Aktif'}
                </span>
              </div>

              {canHandle && (
                <>
                  <div className="warganet-action-grid">
                    {/* 1. Operational Fix OR Prove Fix */}
                    {rootCheck.resolved ? (
                      <button
                        type="button"
                        className="warganet-act-btn is-emerald"
                        onClick={() => handleSocialComplaint(selectedPost.id, 'prove_fix')}
                      >
                        <span className="warganet-act-top">
                          <CheckCircle2 size={12} />
                          <strong>Bukti Kerja</strong>
                        </span>
                        <PriceTag amount={0} size="xs" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="warganet-act-btn is-cobalt"
                        onClick={() => jumpToOperationalFix(selectedPost)}
                      >
                        <span className="warganet-act-top">
                          <Wrench size={12} />
                          <strong>{rootCheck.fixTarget?.buttonLabel ?? 'Perbaiki'}</strong>
                        </span>
                        <span className="warganet-act-tag">Lapangan</span>
                      </button>
                    )}

                    {/* 2. Service Recovery Voucher */}
                    <button
                      type="button"
                      className="warganet-act-btn is-amber"
                      disabled={game.cash < compCost}
                      onClick={() => handleSocialComplaint(selectedPost.id, 'compensate')}
                    >
                      <span className="warganet-act-top">
                        <Sparkles size={12} />
                        <strong>Voucher</strong>
                      </span>
                      <PriceTag amount={compCost} tone="cost" size="xs" />
                    </button>

                    {/* 3. Official Clarification */}
                    <button
                      type="button"
                      className={`warganet-act-btn ${!rootCheck.resolved ? 'is-warn-outline' : ''}`}
                      onClick={() => handleSocialComplaint(selectedPost.id, 'clarify')}
                    >
                      <span className="warganet-act-top">
                        <Send size={12} />
                        <strong>Klarifikasi</strong>
                      </span>
                      <span className="warganet-act-tag">
                        {!rootCheck.resolved ? 'Rawan Rujak' : 'Gratis'}
                      </span>
                    </button>

                    {/* 4. Hire KOL PR */}
                    <button
                      type="button"
                      className={`warganet-act-btn ${showKolPicker ? 'is-cobalt' : ''}`}
                      onClick={() => {
                        sfx.click();
                        setShowKolPicker((v) => !v);
                      }}
                    >
                      <span className="warganet-act-top">
                        <Megaphone size={12} />
                        <strong>Hire KOL</strong>
                      </span>
                      <span className="warganet-act-tag">8 Partner</span>
                    </button>
                  </div>

                  {/* Inline KOL Picker (--hire) */}
                  {showKolPicker && (
                    <div className="warganet-kol-picker">
                      {NETIZEN_INFLUENCERS.map((inf) => {
                        const evalRes = evaluateInfluencerRisk(game, inf.id, selectedPost);
                        return (
                          <button
                            key={inf.id}
                            type="button"
                            className="warganet-kol-mini-row"
                            disabled={!evalRes.available}
                            onClick={() => {
                              const ok = handleSocialComplaint(
                                selectedPost.id,
                                'hire_kol',
                                inf.id
                              );
                              if (ok) setShowKolPicker(false);
                            }}
                          >
                            <div className="warganet-kol-mini-left">
                              <strong>{inf.displayName}</strong>
                              <span className="mono">
                                {inf.handle} · {inf.followersLabel}
                              </span>
                            </div>
                            <div className="warganet-kol-mini-right">
                              <span className={`warganet-risk-pill risk-${evalRes.riskLevel}`}>
                                {evalRes.riskTag}
                              </span>
                              <PriceTag amount={evalRes.costRp} tone="fee" size="xs" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {selectedPost.status !== 'ignored' && (
                    <button
                      type="button"
                      className="warganet-ignore-btn"
                      onClick={() => handleSocialComplaint(selectedPost.id, 'ignore')}
                    >
                      <EyeOff size={11} />
                      <span>Abaikan Keluhan</span>
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* Replies Thread */}
          <div className="warganet-replies-head">
            <span>BALASAN ({selectedPost.replies.length})</span>
          </div>
          <div className="warganet-replies-list">
            {selectedPost.replies.map((rep) => (
              <div
                key={rep.id}
                className={`warganet-reply-card${rep.isOfficial ? ' is-official' : ''}${rep.isInfluencer ? ' is-kol' : ''}`}
              >
                <div className="warganet-reply-top">
                  <strong>{rep.displayName}</strong>
                  <span className="mono">{rep.handle}</span>
                  {rep.badge && (
                    <span
                      className={`warganet-reply-badge${rep.isOfficial ? ' official' : rep.isPaidAd ? ' ad' : rep.stance === 0 ? ' neg' : ''}`}
                    >
                      {rep.badge}
                    </span>
                  )}
                </div>
                <p>{rep.text}</p>
                <div className="warganet-reply-foot mono">
                  <span>
                    <Heart size={10} /> {formatCompactCount(rep.likes)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // === Main WargaNet App View ===
  return (
    <div className="phone-subapp warganet-app">
      {/* Header */}
      <div className="warganet-header">
        <button
          type="button"
          className="warganet-hdr-btn"
          aria-label="Kembali ke Menu Utama HP"
          onClick={onBack}
        >
          <ChevronLeft size={16} />
        </button>
        <div className="warganet-hdr-title">
          <strong>WargaNet</strong>
          <span className={`warganet-sent-pill tone-${sentimentTone} mono`}>
            {summary.sentimentScore}%
          </span>
        </div>
        <div className="warganet-hdr-actions">
          <InfoGuideButton topic="social" label="Info" title="Panduan WargaNet & Penanganan Complaint" />
          <button
            type="button"
            className="warganet-hdr-btn"
            aria-label="Geser ponsel ke samping"
            onClick={onMinimize}
          >
            <ChevronLeft size={15} />
          </button>
        </div>
      </div>

      {/* Pulse Strip */}
      <div className="warganet-pulse-strip">
        <span className="warganet-trend-chip">{summary.trendingHashtag}</span>
        <div className="warganet-pulse-kpis mono">
          <span className={summary.viralComplaints > 0 ? 'is-danger' : ''}>
            {summary.viralComplaints > 0 ? `${summary.viralComplaints} Viral` : `${summary.openComplaints} Aktif`}
          </span>
          <span
            className={
              summary.estimatedDailyRepDelta < 0
                ? 'is-danger'
                : summary.estimatedDailyRepDelta > 0
                  ? 'is-good'
                  : ''
            }
          >
            {summary.estimatedDailyRepDelta > 0 ? '+' : ''}
            {summary.estimatedDailyRepDelta.toFixed(1)} rep/hr
          </span>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="warganet-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'feed'}
          className={`warganet-tab-btn${tab === 'feed' ? ' active' : ''}`}
          onClick={() => {
            sfx.click();
            setTab('feed');
          }}
        >
          Beranda
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'triage'}
          className={`warganet-tab-btn${tab === 'triage' ? ' active' : ''}`}
          onClick={() => {
            sfx.click();
            setTab('triage');
          }}
        >
          <span>Keluhan</span>
          {triagePosts.length > 0 && (
            <span className="warganet-tab-badge mono">{triagePosts.length}</span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'kol'}
          className={`warganet-tab-btn${tab === 'kol' ? ' active' : ''}`}
          onClick={() => {
            sfx.click();
            setTab('kol');
          }}
        >
          KOL PR
        </button>
      </div>

      {/* Feed Filter Bar */}
      {tab === 'feed' && (
        <div className="phone-subapp-toolbar warganet-filter-bar">
          <div className="phone-filter-row">
            {(
              [
                ['all', 'Semua'],
                ['complaint', 'Komplain'],
                ['viral', 'Ramai'],
                ['praise', 'Ulasan'],
              ] as const
            ).map(([fid, label]) => (
              <button
                key={fid}
                type="button"
                className={`phone-filter-chip${filter === fid ? ' active' : ''}`}
                onClick={() => {
                  sfx.click();
                  setFilter(fid);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Scroll Area */}
      <div className="phone-subapp-scroll warganet-scroll">
        {tab === 'kol' ? (
          <>
            {activeRoutes.length > 0 && (
              <div className="warganet-kol-route-bar">
                <label htmlFor="warganet-kol-route">Target Relasi</label>
                <select
                  id="warganet-kol-route"
                  value={campaignRouteId}
                  onChange={(e) => setCampaignRouteId(e.target.value)}
                >
                  <option value="">Seluruh Jaringan</option>
                  {activeRoutes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {NETIZEN_INFLUENCERS.map((inf) => {
              const evalRes = evaluateInfluencerRisk(game, inf.id);
              const cdHours = Math.ceil(evalRes.cooldownRemainingSec / 3600);
              return (
                <div key={inf.id} className="warganet-kol-card">
                  <div className="warganet-post-head">
                    <span
                      className="warganet-avatar"
                      style={{ background: inf.avatarColor }}
                    >
                      {initialsOf(inf.displayName)}
                    </span>
                    <div className="warganet-author">
                      <strong>{inf.displayName}</strong>
                      <span className="mono">
                        {inf.handle} · {inf.followersLabel}
                      </span>
                    </div>
                    <span className={`warganet-risk-pill risk-${evalRes.riskLevel}`}>
                      {evalRes.riskTag}
                    </span>
                  </div>

                  <div className="warganet-chip-row">
                    <span className="warganet-meta-chip">{inf.archetypeLabel}</span>
                    <span className="warganet-meta-chip mono">
                      Kredibilitas {Math.round(inf.credibility * 100)}%
                    </span>
                    <span className="warganet-meta-chip mono">
                      +{evalRes.estimatedRepGain} rep
                    </span>
                  </div>

                  <div className="warganet-kol-foot">
                    <PriceTag amount={evalRes.costRp} tone="fee" size="sm" />
                    <button
                      type="button"
                      className="warganet-cta-btn"
                      disabled={!evalRes.available}
                      onClick={() =>
                        launchKolCampaign(
                          inf.id as InfluencerId,
                          campaignRouteId || undefined
                        )
                      }
                    >
                      {cdHours > 0 ? `Jeda ${cdHours}j` : 'Sewa Promosi'}
                    </button>
                  </div>
                </div>
              );
            })}
          </>
        ) : (
          (() => {
            const list = tab === 'triage' ? triagePosts : filteredPosts;
            if (list.length === 0) {
              return (
                <div className="phone-empty-note">
                  {tab === 'triage'
                    ? 'Tidak ada keluhan aktif · sentimen terkendali'
                    : 'Belum ada postingan · operasikan rute untuk memicu reaksi warga net'}
                </div>
              );
            }

            return list.map((post) => {
              const slaLabel = formatRemainingSla(post.escalatesAtSimSec, game.simTimeSec);
              const isActionable =
                post.kind === 'complaint' && post.status !== 'resolved';
              const rootCheck = isActionable
                ? isComplaintRootCauseResolved(game, post)
                : null;

              return (
                <article
                  key={post.id}
                  className={`warganet-card tier-${post.reachTier}${isActionable ? ' is-open' : ''}`}
                >
                  <div className="warganet-post-head">
                    <span
                      className="warganet-avatar"
                      style={{ background: post.avatarColor }}
                    >
                      {initialsOf(post.displayName)}
                    </span>
                    <div className="warganet-author">
                      <strong>{post.displayName}</strong>
                      <span className="mono">{post.handle}</span>
                    </div>
                    <span className={`warganet-reach-pill tier-${post.reachTier}`}>
                      {post.reachTier === 'viral' && <Flame size={10} />}
                      {getReachTierLabel(post.reachTier)}
                    </span>
                  </div>

                  <div className="warganet-chip-row">
                    <span className="warganet-plat-chip">{post.platform}</span>
                    <span className="warganet-cat-chip">
                      {ISSUE_CATEGORY_LABELS[post.category]}
                    </span>
                    {slaLabel && isActionable && (
                      <span className="warganet-sla-chip mono">
                        <Clock size={10} /> {slaLabel}
                      </span>
                    )}
                    {post.status === 'resolved' && post.kind === 'complaint' && (
                      <span className="warganet-status-badge st-resolved">Selesai</span>
                    )}
                    {post.status === 'backfired' && (
                      <span className="warganet-status-badge st-backfired">
                        <ShieldAlert size={10} /> Backfire
                      </span>
                    )}
                  </div>

                  <p className="warganet-body-text">{post.text}</p>

                  <StanceBar
                    negative={post.stanceMix.negative}
                    neutral={post.stanceMix.neutral}
                    positive={post.stanceMix.positive}
                  />

                  <div className="warganet-card-foot">
                    <div className="warganet-metrics-row mono">
                      <span>
                        <Heart size={11} /> {formatCompactCount(post.likes)}
                      </span>
                      <span>
                        <Repeat2 size={11} /> {formatCompactCount(post.reposts)}
                      </span>
                      <span>
                        <MessageCircle size={11} /> {post.replies.length}
                      </span>
                    </div>

                    <button
                      type="button"
                      className={`warganet-open-btn${isActionable ? (rootCheck?.resolved ? ' is-ready' : ' is-urgent') : ''}`}
                      onClick={() => {
                        sfx.click();
                        setShowKolPicker(false);
                        setSelectedPostId(post.id);
                      }}
                    >
                      {isActionable
                        ? rootCheck?.resolved
                          ? 'Kirim Bukti'
                          : 'Tangani'
                        : 'Utas'}
                    </button>
                  </div>
                </article>
              );
            });
          })()
        )}
      </div>
    </div>
  );
}
