import { useState } from 'react';
import {
  Award,
  Banknote,
  FileText,
  Lock,
  MapPin,
  Newspaper,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { applyDirectionToPsoSubsidy, isCampaignFeatureOpen } from '../sim/campaign';
import type { MilestoneDefinition } from '../sim/careerMissions';
import { getOpenOffers } from '../sim/contractBoard';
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
import { CampaignMissionTab } from './campaign/CampaignMissionTab';
import { ContractOffers } from './campaign/ContractOffers';
import { RecordsTab } from './campaign/RecordsTab';
import { GovMouConditions } from './GovMouConditions';
import { PriceTag } from './PriceTag';
import { StatusMark } from './Chips';
import { formatRupiahCompact, formatRupiahExact } from './format';
import { PanelSideGuide } from './PanelSideGuide';

type MissionTab = 'career' | 'records' | 'pso' | 'news';

export function MissionPsoPanel({
  initialTab = 'career',
}: {
  initialTab?: MissionTab;
}) {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openRoutePanelTab = useGameStore((s) => s.openRoutePanelTab);
  const focusMapForCorridorUnlock = useGameStore((s) => s.focusMapForCorridorUnlock);
  const acceptPsoContract = useGameStore((s) => s.acceptPsoContract);
  const openMouLetter = useGameStore((s) => s.openMouLetter);

  const hasMissions = Boolean(game?.campaign?.missionsOn);
  const [tab, setTab] = useState<MissionTab>(() =>
    game?.tutorialStep === 8 ? 'pso' : initialTab === 'career' && !hasMissions ? 'records' : initialTab
  );
  const [contractView, setContractView] = useState<'offers' | 'gov' | 'pso'>(() =>
    game?.tutorialStep === 8 ? 'pso' : 'offers'
  );

  if (!game) return null;

  const openRecordTarget = (m: MilestoneDefinition) => {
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

  const openOfferCount = getOpenOffers(game).length;
  const openLetterCount = getOpenGovMouLetters(game).length;
  const waitingCount = openOfferCount + openLetterCount;
  const specialPso = Object.values(game.psoContracts).filter((c) => !c.offer);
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
            <span>Misi</span>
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
          {hasMissions && (
            <button
              type="button"
              className={`tab-btn ${tab === 'career' ? 'active' : ''}`}
              onClick={() => {
                sfx.click();
                setTab('career');
              }}
            >
              Misi
            </button>
          )}
          <button
            type="button"
            className={`tab-btn ${tab === 'records' ? 'active' : ''}`}
            onClick={() => {
              sfx.click();
              setTab('records');
            }}
          >
            Rekor
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'pso' ? 'active' : ''} ${
              game.tutorialStep === 8 && tab !== 'pso' ? 'tutorial-highlight' : ''
            }`}
            data-guide={tab !== 'pso' ? 'contract-tab' : undefined}
            onClick={() => {
              sfx.click();
              setTab('pso');
            }}
          >
            Kontrak
            {waitingCount > 0 && <span className="mission-tab-pill">{waitingCount}</span>}
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'news' ? 'active' : ''}`}
            onClick={() => {
              sfx.click();
              setTab('news');
            }}
          >
            Log
          </button>
        </div>

        <div className="panel-body">
          {tab === 'career' && hasMissions && <CampaignMissionTab game={game} />}
          {tab === 'records' && <RecordsTab game={game} onOpenTarget={openRecordTarget} />}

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

            return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {!isCampaignFeatureOpen(game, 'contracts') && (
                <p className="feature-locked">
                  <Lock size={16} aria-hidden="true" /> Kontrak terbuka setelah Chapter 2 tuntas.
                </p>
              )}
              <div className="mission-view-switch">
                <button
                  type="button"
                  className={`mission-filter-btn ${contractView === 'offers' ? 'active' : ''}`}
                  data-guide={contractView !== 'offers' ? 'contract-offers' : undefined}
                  onClick={() => {
                    sfx.click();
                    setContractView('offers');
                  }}
                >
                  Penawaran{openOfferCount > 0 ? ` (${openOfferCount})` : ''}
                </button>
                <button
                  type="button"
                  className={`mission-filter-btn ${contractView === 'gov' ? 'active' : ''}`}
                  onClick={() => {
                    sfx.click();
                    setContractView('gov');
                  }}
                >
                  MoU{openLetterCount > 0 ? ` (${openLetterCount})` : ''}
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
                  PSO khusus
                </button>
              </div>

              {contractView === 'offers' && <ContractOffers game={game} />}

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
              {specialPso.map((c) => {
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
                      Subsidi <strong className="mono">{formatRupiahCompact(applyDirectionToPsoSubsidy(game, c.subsidyPerTrip))}</strong>
                      /trip • Bonus{' '}
                      <strong className="mono">{formatRupiahCompact(c.completionBonus)}</strong>
                    </div>

                    {!c.completed && (!c.active || c.deadlineDay !== undefined) && (
                      <div className="mou-card-meta">
                        <span>
                          {c.active && game.tutorialStep === 'done'
                            ? `Batas akhir Hari ${c.deadlineDay}`
                            : `${c.targetTrips} trip dalam ${getPsoDurationDays(c)} hari`}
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
                        <StatusMark ok /> Kontrak Tuntas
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
