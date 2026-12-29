import { useMemo, useState } from 'react';
import { ArrowRight, Star } from 'lucide-react';
import {
  CAMPAIGN_LAST_CHAPTER,
  FIRST_DIRECTION_LAST_CHAPTER,
  canPickDirection,
  getDirectionChoices,
  isCampaignFeatureOpen,
  type CampaignDirectionId,
  type FirstTripReport,
} from '../../sim/campaign';
import { CAMPAIGN_MISSIONS, getCampaignChapter } from '../../sim/campaignGoals';
import { getHomeStationId } from '../../sim/homeStations';
import { getStarterCorridorOffers } from '../../sim/starterCorridor';
import { useGameStore } from '../../store/useGameStore';
import { formatRupiahCompact } from '../format';
import { PriceTag } from '../PriceTag';
import { HolidayForecastSheet, TrackListSheet } from './PlanningSheets';
import { Sheet } from './Sheet';
import { JavaRailMap, type JavaRailMapPoint } from './JavaRailMap';

function formatDuration(min: number): string {
  const total = Math.round(min);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) return `${minutes} mnt`;
  return minutes === 0 ? `${hours} jam` : `${hours} jam ${minutes} mnt`;
}

function StarterCorridorSheet({ onClose }: { onClose: () => void }) {
  const game = useGameStore((s) => s.game)!;
  const buyStarterCorridor = useGameStore((s) => s.buyStarterCorridor);
  // Harga dan waktu tempuh hanya berubah bila kas, riset, atau paketnya berubah
  const offers = useMemo(
    () => getStarterCorridorOffers(game),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game.cash, game.segments, game.stations, game.research, game.campaign]
  );
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = offers.find((o) => o.destinationId === pickedId) ?? offers[0];
  const routes = useMemo(
    () => offers.map((o) => ({ id: o.destinationId, segmentIds: o.segmentIds, active: o === picked })),
    [offers, picked]
  );
  if (!picked) return null;

  const homeId = getHomeStationId(game);
  const points: JavaRailMapPoint[] = [
    { id: homeId, label: game.stations[homeId]?.name ?? homeId, tone: 'home' },
    ...offers.map((o): JavaRailMapPoint => ({
      id: o.destinationId,
      label: o.destinationName,
      tone: o === picked ? 'destination' : 'option',
    })),
  ];

  return (
    <Sheet
      title="Pilih koridor pertama"
      kicker={`Dari ${game.stations[homeId]?.name ?? homeId}`}
      onClose={onClose}
      footer={
        <button
          type="button"
          className="game-btn primary campaign-cta"
          disabled={!picked.canAfford}
          onClick={() => buyStarterCorridor(picked.destinationId)}
        >
          Beli koridor ke {picked.destinationName}
        </button>
      }
    >
      <JavaRailMap points={points} routes={routes} onSelect={(id) => id !== homeId && setPickedId(id)} />
      <div className="corridor-offers" role="radiogroup" aria-label="Kota tujuan">
        {offers.map((o) => (
          <button
            key={o.destinationId}
            type="button"
            role="radio"
            aria-checked={o === picked}
            className={`corridor-offer ${o === picked ? 'is-selected' : ''}`}
            onClick={() => setPickedId(o.destinationId)}
          >
            <span className="corridor-offer-head">
              <strong>{o.destinationName}</strong>
              {o.recommended && (
                <span className="corridor-offer-tip">
                  <Star size={11} aria-hidden="true" /> Disarankan
                </span>
              )}
            </span>
            <span className="corridor-offer-facts">
              <span className="mono">{Math.round(o.distanceKm)} km</span>
              <span className="mono">{formatDuration(o.oneWayMin)}</span>
            </span>
            <span className="corridor-offer-money">
              <PriceTag amount={o.priceRp} tone="price" />
              <small>Sisa kas {formatRupiahCompact(o.cashAfterRp)}</small>
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

function DirectionSheet({ onClose }: { onClose: () => void }) {
  const chooseDirection = useGameStore((s) => s.chooseDirection);
  const game = useGameStore((s) => s.game);
  const [picked, setPicked] = useState<CampaignDirectionId | null>(null);
  if (!game?.campaign) return null;
  const choices = getDirectionChoices(game.campaign);
  const until = Math.max(FIRST_DIRECTION_LAST_CHAPTER, game.campaign.chapter);
  const isLast = until > CAMPAIGN_LAST_CHAPTER;
  const hasContracts = isCampaignFeatureOpen(game, 'contracts');
  return (
    <Sheet
      title="Pilih arah perusahaan"
      kicker={isLast ? 'Berlaku seterusnya' : `Berlaku sampai akhir Chapter ${until}`}
      onClose={onClose}
      footer={
        <button
          type="button"
          className="game-btn primary campaign-cta"
          disabled={!picked}
          onClick={() => picked && chooseDirection(picked)}
        >
          {picked ? `Pilih ${choices.find((d) => d.id === picked)!.title}` : 'Pilih satu arah'}
        </button>
      }
    >
      <div className="direction-options" role="radiogroup" aria-label="Arah perusahaan">
        {choices.map((d) => (
          <button
            key={d.id}
            type="button"
            role="radio"
            aria-checked={picked === d.id}
            className={`direction-option ${picked === d.id ? 'is-selected' : ''}`}
            onClick={() => setPicked(d.id)}
          >
            <strong>{d.title}</strong>
            <span className="direction-bonus">{d.bonus}</span>
            <small>{(!hasContracts && d.earlyNote) || d.note}</small>
          </button>
        ))}
      </div>
      <p className="campaign-sheet-note">
        {isLast ? 'Pilihan ini tidak bisa diganti lagi.' : `Pilihan ini tidak bisa diganti sebelum Chapter ${until} selesai.`}
      </p>
    </Sheet>
  );
}

function ChapterDoneSheet({ chapter, onClose }: { chapter: number; onClose: () => void }) {
  const campaign = useGameStore((s) => s.game?.campaign);
  const done = getCampaignChapter(chapter);
  const next = getCampaignChapter(chapter + 1);
  if (!done || !campaign) return null;
  return (
    <Sheet
      title={done.title}
      kicker={`Chapter ${chapter} tuntas`}
      onClose={onClose}
      footer={
        <button type="button" className="game-btn primary campaign-cta" onClick={onClose}>
          {next ? `Mulai Chapter ${next.chapter}` : 'Lanjut bermain'}
          <ArrowRight size={15} aria-hidden="true" />
        </button>
      }
    >
      <ul className="chapter-done-missions">
        {CAMPAIGN_MISSIONS.filter((m) => m.chapter === chapter).map((m) => (
          <li key={m.id}>{m.title}</li>
        ))}
      </ul>
      <dl className="chapter-next">
        {!campaign.legacy && (
          <div>
            <dt>Terbuka sekarang</dt>
            <dd>{done.unlocks}</dd>
          </div>
        )}
        <div>
          <dt>{next ? `Chapter ${next.chapter}: ${next.title}` : 'Semua chapter tuntas'}</dt>
          <dd>{next ? next.problem : 'Rekor, kontrak, dan musim Lebaran berikutnya tetap bisa dikejar.'}</dd>
        </div>
      </dl>
    </Sheet>
  );
}

function FirstTripSheet({ report, onClose }: { report: FirstTripReport; onClose: () => void }) {
  const costs = [
    { label: 'Solar', value: report.fuelRp },
    { label: 'Sewa jalur', value: report.trackAccessRp },
    { label: 'Biaya lain', value: report.otherCostRp },
  ].filter((row) => row.value > 0);
  const profit = report.revenueRp - costs.reduce((sum, row) => sum + row.value, 0);
  return (
    <Sheet
      title="Perjalanan pertama selesai"
      kicker={report.routeName}
      onClose={onClose}
      footer={
        <button type="button" className="game-btn primary campaign-cta" onClick={onClose}>
          Lanjut
        </button>
      }
    >
      <dl className="trip-report">
        <div>
          <dt>Pendapatan tiket</dt>
          <dd className="mono">{formatRupiahCompact(report.revenueRp)}</dd>
        </div>
        {costs.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd className="mono is-cost">−{formatRupiahCompact(row.value)}</dd>
          </div>
        ))}
        <div className={`trip-report-total ${profit >= 0 ? 'is-profit' : 'is-loss'}`}>
          <dt>{profit >= 0 ? 'Untung' : 'Rugi'}</dt>
          <dd className="mono">{formatRupiahCompact(Math.abs(profit))}</dd>
        </div>
      </dl>
    </Sheet>
  );
}

/** Lembar misi utama. Hanya satu yang tampil, dan tidak menutupi panel yang sedang dibuka. */
export function CampaignSheets() {
  const sheet = useGameStore((s) => s.campaignSheet);
  const setCampaignSheet = useGameStore((s) => s.setCampaignSheet);
  const dismissFirstTripReport = useGameStore((s) => s.dismissFirstTripReport);
  const firstTrip = useGameStore((s) => s.game?.campaign?.firstTrip ?? null);
  const panelOpen = useGameStore((s) => s.activePanel !== null);

  if (panelOpen) return null;
  const close = () => setCampaignSheet(null);
  // Arah pertama dipilih lewat misi Chapter 2; sesudah Chapter 3, arah lama habis masanya
  const closeChapter = () => {
    const campaign = useGameStore.getState().game?.campaign;
    const needsDirection = campaign !== undefined && campaign.direction !== null && canPickDirection(campaign);
    setCampaignSheet(needsDirection ? 'direction' : null);
  };
  if (firstTrip && !firstTrip.seen) return <FirstTripSheet report={firstTrip} onClose={dismissFirstTripReport} />;
  if (sheet === 'corridor') return <StarterCorridorSheet onClose={close} />;
  if (sheet === 'direction') return <DirectionSheet onClose={close} />;
  if (sheet === 'tracks') return <TrackListSheet onClose={close} />;
  if (sheet === 'forecast') return <HolidayForecastSheet onClose={close} />;
  if (sheet) return <ChapterDoneSheet chapter={sheet.chapterDone} onClose={closeChapter} />;
  return null;
}
