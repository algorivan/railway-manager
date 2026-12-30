import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Compass,
  FileText,
  Landmark,
  Lock,
  LockOpen,
  MapPin,
  Mountain,
  Plus,
  Sparkles,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  evaluateGovContractForUi,
  evaluateGovMouConditionsForUi,
  evaluateSegmentUnlock,
  findGovContractForSegment,
  getCorridorElectrificationQuote,
  getDoubleTrackUpgradeCost,
  getCorridorBundleForSegment,
  getSegmentEffectiveSpeedLimit,
  getSegmentElectrificationCost,
} from '../sim/engine';
import { getGovMouDaysLeft, getOpenGovMouLetters } from '../sim/govMou';
import { isExpansionUnlocked } from '../sim/researchTree';
import { useGameStore } from '../store/useGameStore';
import { GovMouConditions } from './GovMouConditions';
import { formatKm } from './format';
import { PriceTag } from './PriceTag';

export function CorridorUnlockDrawer() {
  const selectedSegmentId = useGameStore((s) => s.selectedSegmentId);
  const game = useGameStore((s) => (s.selectedSegmentId && !s.activePanel ? s.game : null));
  const focusTrackId = useGameStore((s) => s.focusTrackId);
  const setSelectedSegmentId = useGameStore((s) => s.setSelectedSegmentId);
  const unlockSegment = useGameStore((s) => s.unlockSegment);
  const openMouLetter = useGameStore((s) => s.openMouLetter);
  const upgradeSegmentDoubleTrack = useGameStore((s) => s.upgradeSegmentDoubleTrack);
  const electrifySegment = useGameStore((s) => s.electrifySegment);
  const electrifyCorridor = useGameStore((s) => s.electrifyCorridor);
  const openRouteBuilderFromStation = useGameStore((s) => s.openRouteBuilderFromStation);
  const openCorridorsPanel = useGameStore((s) => s.openCorridorsPanel);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const setCampaignSheet = useGameStore((s) => s.setCampaignSheet);
  const openRoutePanelTab = useGameStore((s) => s.openRoutePanelTab);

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
  const govEval = matchedGov ? evaluateGovContractForUi(game, matchedGov.id, 'high_cofund_strict') : null;
  const govLetter = matchedGov
    ? getOpenGovMouLetters(game).find((letter) => letter.contractId === matchedGov.id)
    : undefined;
  const govLetterDaysLeft = govLetter
    ? getGovMouDaysLeft(govLetter, Math.floor(game.simTimeSec / 86_400) + 1)
    : 0;
  const govConditions =
    matchedGov && !govLetter ? evaluateGovMouConditionsForUi(game, matchedGov.id) : null;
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

  // Electrification (LAA 1500V DC) status & actionable segments for unlocked corridors
  const electrifiedCount = bundleSegments.filter((seg) => seg.isElectrified).length;
  const isAllElectrified = bundleSegments.length > 0 && electrifiedCount === bundleSegments.length;
  const nonElectrifiedSegs = corridor.unlocked
    ? [
        ...(clickedSeg && !clickedSeg.isElectrified ? [clickedSeg] : []),
        ...bundleSegments.filter((seg) => seg.id !== clickedSeg.id && !seg.isElectrified),
      ]
    : [];
  const nextElecSeg = nonElectrifiedSegs[0];
  const corridorElecQuote = corridor.unlocked
    ? getCorridorElectrificationQuote(game, corridor.segmentIds)
    : null;
  const hasCommuterExpansion = isExpansionUnlocked(game, 'commuter_electrification');

  const headerTone = !corridor.unlocked
    ? corridor.isInactive
      ? 'heritage'
      : 'locked'
    : 'unlocked';

  const getQuickJumpForReq = (label: string) => {
    const low = label.toLowerCase();
    if (low.includes('koridor pertama')) {
      return {
        text: 'Pilih koridor',
        onClick: () => {
          setSelectedSegmentId(null);
          setCampaignSheet('corridor');
        },
      };
    }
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

  // Dibuka dari kartu misi: cukup petak itu saja, supaya petanya tetap terlihat di HP
  if (focusTrackId === clickedSeg.id && nextUpgradeSeg?.id === clickedSeg.id) {
    const cost = getDoubleTrackUpgradeCost(game, clickedSeg);
    const canAfford = game.cash >= cost;
    return (
      <aside
        className="train-side-drawer corridor-unlock-drawer is-track-focus"
        aria-label={`Petak ${clickedSeg.name}`}
      >
        <section className="cud-track-focus">
          <div className="cud-track-focus-head">
            <div>
              <strong>{clickedSeg.name}</strong>
              <p>Rel tunggal, {Math.round(clickedSeg.distanceKm)} km. Dengan jalur ganda, kereta tidak saling menunggu.</p>
            </div>
            <button
              type="button"
              className="campaign-icon-btn"
              aria-label="Tutup petak"
              onClick={() => {
                sfx.click();
                setSelectedSegmentId(null);
              }}
            >
              <X size={16} />
            </button>
          </div>
          <button
            type="button"
            className="game-btn success"
            disabled={!canAfford}
            onClick={() => {
              upgradeSegmentDoubleTrack(clickedSeg.id);
              // Kartu misinya muncul lagi dengan langkah berikutnya
              setSelectedSegmentId(null);
            }}
          >
            {canAfford ? 'Jadikan jalur ganda' : 'Kas kurang'} <PriceTag amount={cost} size="xs" />
          </button>
          <button type="button" className="game-btn" onClick={() => setSelectedSegmentId(clickedSeg.id)}>
            Detail koridor
          </button>
        </section>
      </aside>
    );
  }

  return (
    <aside
      className="train-side-drawer corridor-unlock-drawer"
      aria-label={`Detail Koridor ${corridor.title}`}
    >
      {/* Boarding-Pass Top Strip */}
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
            <span className="cud-dist-pill mono">{formatKm(corridor.totalDistanceKm)}</span>
            <ArrowRight size={16} color="var(--rail-orange)" />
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
          {electrifiedCount > 0 && (
            <span
              className="cud-meta-pill mono u-c-sky-ink u-fw-700"
              style={{ background: 'rgba(2, 132, 199, 0.14)', borderColor: 'rgba(2, 132, 199, 0.35)' }}
            >
              <Zap size={10} />
              {isAllElectrified ? 'LAA 1500V Siap' : `LAA ${electrifiedCount} dari ${bundleSegments.length}`}
            </span>
          )}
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
                <Circle size={14} color="var(--rail-orange)" />
              )}
              <div className="cud-check-text">
                <strong>Biaya Konsesi: <PriceTag amount={corridor.totalUnlockCost} size="xs" /></strong>
                <small className="mono">
                  Kas saat ini: <PriceTag amount={game.cash} total size="xs" />
                  {!evalUnlock.hasCash
                    ? <> kurang <PriceTag amount={corridor.totalUnlockCost - game.cash} size="xs" /></>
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

          {/* Tawaran MoU pemerintah untuk koridor ini */}
          {govEval && govEval.contract.status === 'available' && (
            <div className="game-card mou-offer-card">
              <div className="mou-offer-head">
                <span>
                  <Landmark size={14} aria-hidden="true" />
                  {govEval.contract.agencyName}
                </span>
                <span className="badge-tag">
                  {govLetter
                    ? govLetterDaysLeft === 0
                      ? 'Berakhir hari ini'
                      : `Sisa ${govLetterDaysLeft} hari`
                    : 'Belum bersurat'}
                </span>
              </div>
              {govLetter ? (
                <>
                  <div className="mou-offer-price">
                    <s>
                      <PriceTag amount={govEval.quote.fullCorridorCostRp} size="xs" />
                    </s>
                    <PriceTag amount={govEval.quote.playerPaidUnlockRp} tone="profit" size="xs" prefix="mulai " />
                  </div>
                  <button
                    type="button"
                    className="game-btn primary"
                    onClick={() => openMouLetter(govEval.contract.id)}
                  >
                    <FileText size={14} aria-hidden="true" />
                    Baca surat MoU
                  </button>
                </>
              ) : (
                govConditions && <GovMouConditions items={govConditions.items} />
              )}
            </div>
          )}

          <div className="cud-actions">
            <button
              type="button"
              className={`game-btn cud-primary-cta ${evalUnlock.canUnlock ? 'rail-orange' : ''}`}
              disabled={!evalUnlock.canUnlock}
              onClick={() => unlockSegment(corridor.id)}
            >
              <LockOpen size={15} />
              {!evalUnlock.isConnected
                ? 'Belum Tersambung ke Jalur Aktif'
                : !evalUnlock.reqsMet
                  ? 'Penuhi Syarat Operasi di Atas'
                  : !evalUnlock.hasCash
                    ? <>Kas Kurang <PriceTag amount={corridor.totalUnlockCost} size="xs" /></>
                    : corridor.isInactive
                      ? <>Reaktivasi Heritage <PriceTag amount={corridor.totalUnlockCost} size="xs" /></>
                      : <>Buka Koridor Sekarang <PriceTag amount={corridor.totalUnlockCost} size="xs" /></>}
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
                <PriceTag amount={getDoubleTrackUpgradeCost(game, nextUpgradeSeg)} size="xs" />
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
                  ? <>Kas Kurang <PriceTag amount={getDoubleTrackUpgradeCost(game, nextUpgradeSeg)} size="xs" /></>
                  : <>Upgrade Jalur Ganda <PriceTag amount={getDoubleTrackUpgradeCost(game, nextUpgradeSeg)} size="xs" /></>}
              </button>
            </div>
          ) : (
            <div className="cud-active-ok">
              <CheckCircle2 size={15} color="var(--emerald)" />
              <span>Semua petak sudah Jalur Ganda (2T).</span>
            </div>
          )}

          {/* Elektrifikasi LAA 1500V DC Card (KRL Commuter Line) */}
          {isAllElectrified ? (
            <div
              className="cud-active-ok u-c-sky-ink"
              style={{ borderColor: 'rgba(2, 132, 199, 0.35)', background: 'rgba(2, 132, 199, 0.08)' }}
            >
              <Zap size={15} color="#0284c7" />
              <span>LAA 1500V DC aktif penuh · siap relasi KRL Commuter</span>
            </div>
          ) : nextElecSeg && corridorElecQuote ? (
            <div
              className="cud-upgrade-box"
              style={{
                borderColor: 'rgba(2, 132, 199, 0.32)',
                background: 'rgba(2, 132, 199, 0.05)',
              }}
            >
              <div className="cud-upgrade-head">
                <strong className="u-iflex u-items-center u-gap-5 u-c-sky-ink">
                  <Zap size={13} /> Pasang LAA 1500V DC
                </strong>
                <PriceTag amount={getSegmentElectrificationCost(game, nextElecSeg)} tone="price" size="xs" />
              </div>
              <p>
                Petak <strong>{nextElecSeg.name}</strong> · sisa {corridorElecQuote.count} petak belum berlistrik.
              </p>
              {!hasCommuterExpansion ? (
                <button
                  type="button"
                  className="game-btn"
                  onClick={() => {
                    sfx.click();
                    setSelectedSegmentId(null);
                    setActivePanel('research');
                  }}
                >
                  <Lock size={13} /> Buka Ekspansi Commuter & LAA di R&D
                </button>
              ) : (
                <div className="u-flex u-gap-6 u-wrap">
                  <button
                    type="button"
                    className="game-btn primary u-flex-1"
                    style={{ minWidth: 130 }}
                    disabled={game.cash < getSegmentElectrificationCost(game, nextElecSeg)}
                    onClick={() => electrifySegment(nextElecSeg.id)}
                  >
                    <Zap size={13} /> Petak Ini <PriceTag amount={getSegmentElectrificationCost(game, nextElecSeg)} size="xs" />
                  </button>
                  {corridorElecQuote.count > 1 && (
                    <button
                      type="button"
                      className="game-btn success u-flex-1"
                      style={{ minWidth: 145 }}
                      disabled={!corridorElecQuote.canElectrify}
                      onClick={() => electrifyCorridor(corridorElecQuote.segmentIds)}
                    >
                      <Zap size={13} /> Semua {corridorElecQuote.count} Petak <PriceTag amount={corridorElecQuote.totalCost} size="xs" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : null}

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
