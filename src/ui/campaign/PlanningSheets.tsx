import { useMemo, useState } from 'react';
import { HOLIDAY_DAYS, HOLIDAY_DEMAND_PCT } from '../../sim/holidaySeason';
import { getHolidayForecast } from '../../sim/holidayExam';
import { getBottlenecks } from '../../sim/trackLoad';
import { useGameStore } from '../../store/useGameStore';
import { Sheet } from './Sheet';

/** Chapter 7: jalur tersibuk milik pemain, untuk menandai satu yang mau dibenahi */
export function TrackListSheet({ onClose }: { onClose: () => void }) {
  const game = useGameStore((s) => s.game)!;
  const markTrack = useGameStore((s) => s.markTrack);
  const canMark = game.campaign?.goalId === 'find_bottleneck';
  // Kepadatannya dihitung dari hari yang sudah ditutup
  const tracks = useMemo(
    () => getBottlenecks(game),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game.lastDailySettlementDay, game.segments]
  );
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = tracks.find((t) => t.segmentId === pickedId) ?? tracks[0];

  return (
    <Sheet
      title="Jalur tersibuk"
      kicker={`Hari ${game.lastDailySettlementDay - 1}`}
      onClose={onClose}
      footer={
        <button
          type="button"
          className="game-btn primary campaign-cta"
          disabled={canMark && !picked}
          onClick={() => (canMark && picked ? markTrack(picked.segmentId) : onClose())}
        >
          {canMark ? 'Tandai jalur ini' : 'Tutup'}
        </button>
      }
    >
      {tracks.length === 0 && <p className="campaign-sheet-note">Belum ada kereta yang menuntaskan trip kemarin.</p>}
      <div className="corridor-offers" role="radiogroup" aria-label="Jalur tersibuk">
        {tracks.map((t) => (
          <button
            key={t.segmentId}
            type="button"
            role="radio"
            aria-checked={canMark && t === picked}
            disabled={!canMark}
            className={`corridor-offer ${canMark && t === picked ? 'is-selected' : ''}`}
            onClick={() => setPickedId(t.segmentId)}
          >
            <span className="corridor-offer-head">
              <strong>{t.title}</strong>
            </span>
            <span className="corridor-offer-facts">
              <span>{t.singleCount > 0 ? `${t.singleCount} petak tunggal` : 'Jalur ganda'}</span>
              <span>Terlambat {Math.round(t.avgDelayMin)} mnt</span>
            </span>
            <span className="corridor-offer-money">
              <strong className="mono">{t.trips}</strong>
              <small>kereta</small>
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/** Chapter 9: kursi terisi hari ini dibanding ramalan Lebaran, per relasi */
export function HolidayForecastSheet({ onClose }: { onClose: () => void }) {
  const game = useGameStore((s) => s.game)!;
  const rows = useMemo(
    () => getHolidayForecast(game),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game.lastDailySettlementDay, game.routes]
  );
  return (
    <Sheet
      title="Ramalan Lebaran"
      kicker={`Permintaan naik ${HOLIDAY_DEMAND_PCT - 100}% selama ${HOLIDAY_DAYS} hari`}
      onClose={onClose}
      footer={
        <button type="button" className="game-btn primary campaign-cta" onClick={onClose}>
          Mengerti
        </button>
      }
    >
      <ul className="forecast-rows">
        {rows.map((row) => (
          <li key={row.route.id}>
            <strong>{row.route.name}</strong>
            <span className="mono">
              Terisi {row.loadPct}%, ramalan {row.forecastPct}%
            </span>
            <small className={row.shortSeats > 0 ? 'is-short' : undefined}>
              {row.shortSeats > 0 ? `Kurang ${row.shortSeats.toLocaleString('id-ID')} kursi per hari` : 'Kursinya cukup'}
            </small>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
