import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  Clock,
  EyeOff,
  Flame,
  Megaphone,
  Send,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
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
  const neuPct = Math.max(
    0,
    Math.min(100 - negPct - posPct, Math.round(neutral * 100) || 100 - negPct - posPct)
  );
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

    return (
      <div className="phone-subapp warganet-app">
        <div className="warganet-header">
          <button
            type="button"
            className="warganet-hdr-btn"
            aria-label="Kembali"
            onClick={() => {
              sfx.click();
              setShowKolPicker(false);
              setSelectedPostId(null);
            }}
          >
            <ChevronLeft size={16} />
          </button>
          <div className="warganet-hdr-title">
            <strong>WargaNet</strong>
            <span className={`warganet-reach-pill tier-${selectedPost.reachTier}`}>
              {getReachTierLabel(selectedPost.reachTier)}
            </span>
          </div>
          <button
            type="button"
            className="warganet-hdr-btn"
            aria-label="Tutup"
            onClick={onMinimize}
          >
            <ChevronLeft size={15} />
          </button>
        </div>

        <div className="phone-subapp-scroll warganet-scroll">
          {/* Original Post — clean without header/footer noise */}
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
              </div>
              <span className="warganet-cat-chip">
                {ISSUE_CATEGORY_LABELS[selectedPost.category]}
              </span>
              {slaLabel && canHandle && (
                <span className="warganet-sla-chip mono">
                  <Clock size={10} /> {slaLabel}
                </span>
              )}
            </div>

            <p className="warganet-body-text">{selectedPost.text}</p>

            <StanceBar
              negative={selectedPost.stanceMix.negative}
              neutral={selectedPost.stanceMix.neutral}
              positive={selectedPost.stanceMix.positive}
            />
          </div>

          {/* Direct Action Controls — zero descriptive sub-tags */}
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
                  <span>{rootCheck.resolved ? 'Siap' : 'Aktif'}</span>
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
                    {rootCheck.resolved ? (
                      <button
                        type="button"
                        className="warganet-act-btn is-emerald is-simple"
                        onClick={() => handleSocialComplaint(selectedPost.id, 'prove_fix')}
                      >
                        <CheckCircle2 size={13} />
                        <strong>Bukti</strong>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="warganet-act-btn is-cobalt is-simple"
                        onClick={() => jumpToOperationalFix(selectedPost)}
                      >
                        <Wrench size={13} />
                        <strong>Perbaiki</strong>
                      </button>
                    )}

                    <button
                      type="button"
                      className="warganet-act-btn is-amber is-simple"
                      disabled={game.cash < compCost}
                      onClick={() => handleSocialComplaint(selectedPost.id, 'compensate')}
                    >
                      <span className="warganet-act-top">
                        <Sparkles size={12} />
                        <strong>Voucher</strong>
                      </span>
                      <PriceTag amount={compCost} tone="cost" size="xs" />
                    </button>

                    <button
                      type="button"
                      className={`warganet-act-btn is-simple ${!rootCheck.resolved ? 'is-warn-outline' : ''}`}
                      onClick={() => handleSocialComplaint(selectedPost.id, 'clarify')}
                    >
                      <Send size={13} />
                      <strong>Klarifikasi</strong>
                    </button>

                    <button
                      type="button"
                      className={`warganet-act-btn is-simple ${showKolPicker ? 'is-cobalt' : ''}`}
                      onClick={() => {
                        sfx.click();
                        setShowKolPicker((v) => !v);
                      }}
                    >
                      <Megaphone size={13} />
                      <strong>KOL</strong>
                    </button>
                  </div>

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
                      <span>Abaikan</span>
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* Replies Thread */}
          {selectedPost.replies.length > 0 && (
            <div className="warganet-replies-list">
              {selectedPost.replies.map((rep) => (
                <div
                  key={rep.id}
                  className={`warganet-reply-card${rep.isOfficial ? ' is-official' : ''}${rep.isInfluencer ? ' is-kol' : ''}`}
                >
                  <div className="warganet-reply-top">
                    <strong>{rep.displayName}</strong>
                    {rep.badge && (
                      <span
                        className={`warganet-reply-badge${rep.isOfficial ? ' official' : rep.isPaidAd ? ' ad' : rep.stance === 0 ? ' neg' : ''}`}
                      >
                        {rep.badge}
                      </span>
                    )}
                  </div>
                  <p>{rep.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // === Main WargaNet App View ===
  return (
    <div className="phone-subapp warganet-app">
      <div className="warganet-header">
        <button
          type="button"
          className="warganet-hdr-btn"
          aria-label="Kembali"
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
          <InfoGuideButton topic="social" label="" title="Panduan WargaNet" />
          <button
            type="button"
            className="warganet-hdr-btn"
            aria-label="Tutup"
            onClick={onMinimize}
          >
            <ChevronLeft size={15} />
          </button>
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
                <select
                  id="warganet-kol-route"
                  aria-label="Relasi Promosi"
                  value={campaignRouteId}
                  onChange={(e) => setCampaignRouteId(e.target.value)}
                >
                  <option value="">Semua Relasi</option>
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
                    </div>
                    <span className={`warganet-risk-pill risk-${evalRes.riskLevel}`}>
                      {evalRes.riskTag}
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
                      {cdHours > 0 ? `${cdHours}j` : 'Sewa'}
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
                  {tab === 'triage' ? 'Tidak ada keluhan' : 'Belum ada postingan'}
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
                    </div>
                    <span className={`warganet-reach-pill tier-${post.reachTier}`}>
                      {post.reachTier === 'viral' && <Flame size={10} />}
                      {getReachTierLabel(post.reachTier)}
                    </span>
                  </div>

                  <div className="warganet-chip-row">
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

                  <div className="warganet-card-foot is-compact">
                    <StanceBar
                      negative={post.stanceMix.negative}
                      neutral={post.stanceMix.neutral}
                      positive={post.stanceMix.positive}
                    />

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
                          ? 'Bukti'
                          : 'Tangani'
                        : 'Buka'}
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
