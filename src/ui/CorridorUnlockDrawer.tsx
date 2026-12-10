import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Compass,
  Landmark,
  Lock,
  LockOpen,
  MapPin,
  Mountain,
  Plus,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  evaluateGovContractForUi,
  evaluateSegmentUnlock,
  findGovContractForSegment,
  getDoubleTrackUpgradeCost,
  getCorridorBundleForSegment,
  getSegmentEffectiveSpeedLimit,
} from '../sim/engine';
import type { GovContractSchemeId } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { PriceTag } from './PriceTag';
import { formatRupiahCompact } from './format';

export function CorridorUnlockDrawer() {
  const selectedSegmentId = useGameStore((s) => s.selectedSegmentId);
  const game = useGameStore((s) => (s.selectedSegmentId && !s.activePanel ? s.game : null));
  const setSelectedSegmentId = useGameStore((s) => s.setSelectedSegmentId);
  const unlockSegment = useGameStore((s) => s.unlockSegment);
  const signGovCoopContract = useGameStore((s) => s.signGovCoopContract);
  const upgradeSegmentDoubleTrack = useGameStore((s) => s.upgradeSegmentDoubleTrack);
  const openRouteBuilderFromStation = useGameStore((s) => s.openRouteBuilderFromStation);
  const openCorridorsPanel = useGameStore((s) => s.openCorridorsPanel);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openRoutePanelTab = useGameStore((s) => s.openRoutePanelTab);
  const [govScheme, setGovScheme] = useState<GovContractSchemeId>('high_cofund_strict');

  if (!game || !selectedSegmentId) return null;

  const clickedSeg = game.segments[selectedSegmentId];
  if (!clickedSeg) return null;

  const bundle = getCorridorBundleForSegment(game, selectedSegmentId);
  const representativeId = bundle?.id ?? selectedSegmentId;
  const evalUnlock = evaluateSegmentUnlock(game, representativeId);
  const corridor = evalUnlock.corridor ?? bundle;

  if (!corridor) return null;

  const fromStation = game.stations[corridor.fromCityId];
  const toStation = game.stations[corridor.toCityId];
  const fromCode = fromStation?.code ?? corridor.fromCityId;
  const toCode = toStation?.code ?? corridor.toCityId;
  const fromName = fromStation?.name ?? corridor.fromCityId;
  const toName = toStation?.name ?? corridor.toCityId;

  const bundleSegments = corridor.segmentIds
    .map((sid) => game.segments[sid])
    .filter((seg): seg is NonNullable<typeof seg> => Boolean(seg));
  const matchedGov = !corridor.unlocked
    ? findGovContractForSegment(game, corridor.id, corridor.segmentIds)
    : null;
  const govEval = matchedGov ? evaluateGovContractForUi(game, matchedGov.id, govScheme) : null;
  const hasMountainGrade = bundleSegments.some((seg) => seg.grade === 'mountain');
  const maxSpeed = bundleSegments.reduce((mx, seg) => Math.max(mx, seg.maxSpeedKmh), 60);
  const minEffectiveSpeed = bundleSegments.reduce(
    (mn, seg) => Math.min(mn, getSegmentEffectiveSpeedLimit(game, seg.id).effectiveLimitKmh),
    maxSpeed
  );

  // For unlocked corridors, find single-track segments that can be upgraded (prefer clicked segment first)
  const upgradableSingleSegs = corridor.unlocked
    ? [
        ...(clickedSeg && !clickedSeg.isDoubleTrack && clickedSeg.doubleTrackCost > 0
          ? [clickedSeg]
          : []),
        ...bundleSegments.filter(
          (seg) =>
            seg.id !== clickedSeg.id && !seg.isDoubleTrack && seg.doubleTrackCost > 0
        ),
      ]
    : [];
  const nextUpgradeSeg = upgradableSingleSegs[0];
  const singleTrackCount = bundleSegments.filter((seg) => !seg.isDoubleTrack).length;

  const headerTone = !corridor.unlocked
    ? corridor.isInactive
      ? 'heritage'
      : 'locked'
    : 'unlocked';

  const getQuickJumpForReq = (label: string) => {
    const low = label.toLowerCase();
    if (low.includes('armada')) {
      return {
        text: 'Armada',
        onClick: () => {
          setSelectedSegmentId(null);
          setActivePanel('fleet');
        },
      };
    }
    if (low.includes('gapeka')) {
      return {
        text: 'GAPEKA',
        onClick: () => {
          setSelectedSegmentId(null);
          openRoutePanelTab('timetable');
        },
      };
    }
    if (low.includes('trip') || low.includes('perjalanan') || low.includes('otp')) {
      return {
        text: 'Jadwal',
        onClick: () => {
          setSelectedSegmentId(null);
          setActivePanel('timetable');
        },
      };
    }
    return null;
  };

  return (
    <aside
      className="train-side-drawer corridor-unlock-drawer"
      aria-label={`Detail Koridor ${corridor.title}`}
    >
      {/* KAI Boarding-Pass Top Strip */}
      <div className={`cud-banner tone-${headerTone}`}>
        <div className="cud-banner-left">
          {!corridor.unlocked ? (
            corridor.isInactive ? (
              <Sparkles size={14} />
            ) : (
              <Lock size={14} />
            )
          ) : (
            <Compass size={14} />
          )}
          <span className="cud-banner-title">
            {!corridor.unlocked
              ? corridor.isInactive
                ? 'REAKTIVASI JALUR HERITAGE'
                : 'BUKA KORIDOR TERKUNCI'
              : 'KORIDOR AKTIF'}
          </span>
        </div>
        <button
          type="button"
          className="cud-close-btn"
          aria-label="Tutup detail koridor"
          onClick={() => {
            sfx.click();
            setSelectedSegmentId(null);
          }}
        >
          <X size={15} />
        </button>
      </div>

      {/* Boarding-Pass Route Hero */}
      <section className="cud-hero">
        <div className="cud-endpoint-row">
          <div className="cud-endpoint">
            <span className="cud-city-name">{fromName}</span>
            <strong className="cud-code mono">{fromCode}</strong>
          </div>
          <div className="cud-arrow-wrap">
            <span className="cud-dist-pill mono">{corridor.totalDistanceKm} km</span>
            <ArrowRight size={16} color="var(--kai-orange)" />
          </div>
          <div className="cud-endpoint right">
            <span className="cud-city-name">{toName}</span>
            <strong className="cud-code mono">{toCode}</strong>
          </div>
        </div>

        <div className="cud-chip-row">
          <span className={`cud-status-pill tone-${headerTone}`}>
            {!corridor.unlocked
              ? evalUnlock.tierLabel
              : corridor.isDoubleTrackAll
                ? '2T Jalur Ganda'
                : `1T Jalur Tunggal (${singleTrackCount} petak)`}
          </span>
          <span className="cud-meta-pill">
            {hasMountainGrade ? <Mountain size={11} /> : <MapPin size={11} />}
            {hasMountainGrade
              ? `Pegunungan (batas ${minEffectiveSpeed}–${maxSpeed} km/j)`
              : `Lintas Datar (maks ${maxSpeed} km/j)`}
          </span>
          <span className="cud-meta-pill mono">
            {corridor.segmentIds.length} petak · {corridor.stationIds.length} stasiun
          </span>
        </div>

        <div className="cud-perforation" aria-hidden="true" />

        {/* Intermediate Stations Preview */}
        <div className="cud-stations-block">
          <div className="cud-section-label">
            {!corridor.unlocked
              ? `Stasiun yang ikut terbuka (${corridor.stationIds.length})`
              : `Daftar stasiun koridor (${corridor.stationIds.length})`}
          </div>
          <div className="cud-station-chips">
            {corridor.stationIds.slice(0, 10).map((sid) => {
              const st = game.stations[sid];
              const isEndpoint = sid === corridor.fromCityId || sid === corridor.toCityId;
              return (
                <span
                  key={sid}
                  className={`cud-st-chip ${isEndpoint ? 'anchor' : ''}`}
                >
                  <strong className="mono">{st?.code ?? sid}</strong> {st?.name ?? sid}
                </span>
              );
            })}
            {corridor.stationIds.length > 10 && (
              <span className="cud-st-chip more">
                +{corridor.stationIds.length - 10} stasiun lainnya
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Action & Requirements Section */}
      {!corridor.unlocked ? (
        <section className="cud-requirements">
          <div className="cud-section-label">Langkah & Syarat Pembukaan Koridor</div>
          <div className="cud-checklist">
            {/* Step 1: Network Connection */}
            <div className={`cud-check-row ${evalUnlock.isConnected ? 'met' : ''}`}>
              {evalUnlock.isConnected ? (
                <CheckCircle2 size={14} color="var(--emerald)" />
              ) : (
                <Circle size={14} color="var(--muted)" />
              )}
              <div className="cud-check-text">
                <strong>Koneksi jaringan</strong>
                <small>
                  {evalUnlock.isConnected
                    ? 'Tersambung ke jalur aktif'
                    : 'Buka koridor penghubung dulu'}
                </small>
              </div>
            </div>

            {/* Step 2..N: Operational License Requirements */}
            {evalUnlock.items.map((item) => {
              const jump = !item.met ? getQuickJumpForReq(item.label) : null;
              return (
                <div key={item.label} className={`cud-check-row ${item.met ? 'met' : ''}`}>
                  {item.met ? (
                    <CheckCircle2 size={14} color="var(--emerald)" />
                  ) : (
                    <Circle size={14} color="var(--muted)" />
                  )}
                  <div className="cud-check-text">
                    <strong>{item.label}</strong>
                  </div>
                  {jump && (
                    <button
                      type="button"
                      className="cud-mini-jump"
                      onClick={jump.onClick}
                    >
                      {jump.text} →
                    </button>
                  )}
                </div>
              );
            })}

            {/* Final Step: Cash Requirement */}
            <div className={`cud-check-row ${evalUnlock.hasCash ? 'met' : ''}`}>
              {evalUnlock.hasCash ? (
                <CheckCircle2 size={14} color="var(--emerald)" />
              ) : (
                <Circle size={14} color="var(--kai-orange)" />
              )}
              <div className="cud-check-text">
                <strong>Biaya Konsesi: {formatRupiahCompact(corridor.totalUnlockCost)}</strong>
                <small className="mono">
                  Kas saat ini: {formatRupiahCompact(game.cash)}
                  {!evalUnlock.hasCash
                    ? ` (kurang ${formatRupiahCompact(corridor.totalUnlockCost - game.cash)})`
                    : ' · Siap bayar'}
                </small>
              </div>
              {!evalUnlock.hasCash && (
                <button
                  type="button"
                  className="cud-mini-jump"
                  onClick={() => {
                    setSelectedSegmentId(null);
                    setActivePanel('missions');
                  }}
                >
                  Cari Modal →
                </button>
              )}
            </div>
          </div>

          {/* Ministry & Regional Government Co-Funding MoU Offer (if available for this corridor) */}
          {govEval && govEval.contract.status !== 'completed' && govEval.contract.status !== 'active' && (
            <div
              className="game-card highlight"
              style={{
                padding: '9px 10px',
                gap: 7,
                borderColor: 'var(--cobalt)',
                background: 'var(--cobalt-soft)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 800, color: 'var(--cobalt)' }}>
                  <Landmark size={13} />
                  MoU {govEval.contract.agencyBadge}
                </span>
                <span className="badge-tag mono" style={{ background: 'var(--emerald)', color: '#fff' }}>
                  CO-FUND {govEval.quote.coFundPct}%
                </span>
              </div>

              <div style={{ display: 'flex', gap: 5 }}>
                {(['high_cofund_strict', 'flexible_ops'] as const).map((sid) => (
                  <button
                    key={sid}
                    type="button"
                    className={`game-btn ${govScheme === sid ? 'primary' : ''}`}
                    style={{ flex: 1, padding: '4px 6px', fontSize: 10 }}
                    onClick={() => {
                      sfx.click();
                      setGovScheme(sid);
                    }}
                  >
                    {sid === 'high_cofund_strict' ? 'Modal Besar · SLA Ketat' : 'Fleksibel'}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="mono" style={{ fontSize: 10, color: 'var(--muted)', textDecoration: 'line-through' }}>
                    {formatRupiahCompact(govEval.quote.fullCorridorCostRp)}
                  </span>
                  <PriceTag amount={govEval.quote.playerPaidUnlockRp} tone="profit" size="xs" />
                </div>
                <span className="mono" style={{ fontSize: 9.5, color: 'var(--ink)', fontWeight: 700 }}>
                  TAC -{govEval.quote.tacDiscountPct}% · Upkeep -{govEval.quote.upkeepSubsidyPct}% · +{govEval.quote.demandBoostPct}% Pax
                </span>
              </div>

              <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <span>{govEval.quote.targetTrips} trip · {govEval.quote.contractDurationDays} hr</span>
                <span>OTP ≥{govEval.quote.minOtpPercent}%</span>
                <span>Eko ≤{formatRupiahCompact(govEval.quote.maxEconomyFare)}</span>
                <span style={{ color: 'var(--vermilion)' }}>Clawback {govEval.quote.clawbackPct}%</span>
              </div>

              <button
                type="button"
                className={`game-btn ${govEval.canSign ? 'primary' : ''}`}
                disabled={!govEval.canSign}
                onClick={() => signGovCoopContract(govEval.contract.id, govScheme)}
              >
                <Landmark size={13} />
                {govEval.canSign
                  ? `Teken MoU & Buka (${formatRupiahCompact(govEval.quote.playerPaidUnlockRp)})`
                  : govEval.reason}
              </button>
            </div>
          )}

          <div className="cud-actions">
            <button
              type="button"
              className={`game-btn cud-primary-cta ${evalUnlock.canUnlock ? 'kai-orange' : ''}`}
              disabled={!evalUnlock.canUnlock}
              onClick={() => unlockSegment(corridor.id)}
            >
              <LockOpen size={15} />
              {!evalUnlock.isConnected
                ? 'Belum Tersambung ke Jalur Aktif'
                : !evalUnlock.reqsMet
                  ? 'Penuhi Syarat Operasi di Atas'
                  : !evalUnlock.hasCash
                    ? `Kas Kurang (${formatRupiahCompact(corridor.totalUnlockCost)})`
                    : corridor.isInactive
                      ? `Reaktivasi Heritage (${formatRupiahCompact(corridor.totalUnlockCost)})`
                      : `Buka Koridor Sekarang (${formatRupiahCompact(corridor.totalUnlockCost)})`}
            </button>
            <button
              type="button"
              className="game-btn"
              onClick={openCorridorsPanel}
            >
              Lihat Daftar Semua Koridor
            </button>
          </div>
        </section>
      ) : (
        <section className="cud-requirements">
          <div className="cud-section-label">Pengelolaan Koridor Aktif</div>

          {nextUpgradeSeg ? (
            <div className="cud-upgrade-box">
              <div className="cud-upgrade-head">
                <strong>Upgrade ke Jalur Ganda (Double Track)</strong>
                <span className="mono">{formatRupiahCompact(getDoubleTrackUpgradeCost(game, nextUpgradeSeg))}</span>
              </div>
              <p>
                Petak <strong>{nextUpgradeSeg.name}</strong> · bebas antrean silang &amp; +10 km/j.
              </p>
              <button
                type="button"
                className="game-btn success"
                disabled={game.cash < getDoubleTrackUpgradeCost(game, nextUpgradeSeg)}
                onClick={() => upgradeSegmentDoubleTrack(nextUpgradeSeg.id)}
              >
                <TrendingUp size={14} />
                {game.cash < getDoubleTrackUpgradeCost(game, nextUpgradeSeg)
                  ? `Kas Kurang (${formatRupiahCompact(getDoubleTrackUpgradeCost(game, nextUpgradeSeg))})`
                  : `Upgrade Jalur Ganda (${formatRupiahCompact(getDoubleTrackUpgradeCost(game, nextUpgradeSeg))})`}
              </button>
            </div>
          ) : (
            <div className="cud-active-ok">
              <CheckCircle2 size={15} color="var(--emerald)" />
              <span>Seluruh petak koridor ini sudah Jalur Ganda (2T) dan siap operasi ekspres!</span>
            </div>
          )}

          <div className="cud-actions">
            <button
              type="button"
              className="game-btn primary"
              onClick={() => openRouteBuilderFromStation(corridor.fromCityId)}
            >
              <Plus size={14} /> Buat Relasi dari {fromName}
            </button>
            <button
              type="button"
              className="game-btn"
              onClick={openCorridorsPanel}
            >
              Semua Koridor Jawa
            </button>
          </div>
        </section>
      )}
    </aside>
  );
}
