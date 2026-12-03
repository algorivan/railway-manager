import { Radio } from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  computeNetworkTimetableBoard,
  formatSimClock,
  formatTrainCodeLabel,
} from '../sim/engine';
import type { TrainStatus } from '../sim/types';
import { useGameStore } from '../store/useGameStore';

const STATUS_SHORT: Record<TrainStatus, string> = {
  running: 'MELAJU',
  boarding: 'BOARDING',
  turnaround: 'LANGSIR',
  waiting_schedule: 'TUNGGU JADWAL',
  waiting_signal: 'SILANG/SUSUL',
  waiting_fuel: 'BBM HABIS',
  breakdown: 'MOGOK',
  maintenance: 'SERVIS DEPO',
  parked: 'DEPO',
};

/**
 * Live Railway Operations Running-Text Ticker docked right below TopBar.
 * Displays network-wide operations summary & real-time status of all trains in a smooth FIDS marquee.
 */
export function OpsTickerBar() {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);

  if (!game) return null;

  const clock = formatSimClock(game.simTimeSec);
  const { liveRows, dailyScheduleRows } = computeNetworkTimetableBoard(game);

  const runningCount = liveRows.filter((r) => r.status === 'running').length;
  const stationCount = liveRows.filter(
    (r) =>
      r.status === 'boarding' ||
      r.status === 'turnaround' ||
      r.status === 'waiting_schedule' ||
      r.status === 'waiting_signal'
  ).length;
  const alertCount = liveRows.filter(
    (r) => r.status === 'waiting_fuel' || r.status === 'breakdown'
  ).length;
  const critWearCount = Object.values(game.trainsets).filter(
    (t) =>
      t.condition < 20 &&
      t.status !== 'maintenance' &&
      t.status !== 'breakdown' &&
      t.pendingTransition?.kind !== 'maintenance'
  ).length;

  const tickerItems: Array<{
    key: string;
    trainId?: string;
    text: string;
    tone: 'summary' | 'ok' | 'warn' | 'alert';
  }> = [
    {
      key: 'summary',
      text: `HARI ${clock.day} ${clock.hhmm} WIB • ${runningCount} MELAJU • ${stationCount} DI STASIUN • ${dailyScheduleRows.length} JADWAL/HR${
        alertCount > 0 ? ` • ⚠ ${alertCount} GANGGUAN` : ''
      }${critWearCount > 0 ? ` • ⚠ ${critWearCount} WEAR <20%` : ''}${
        alertCount === 0 && critWearCount === 0 ? ' • OPERASI NORMAL' : ''
      }`,
      tone: alertCount > 0 || critWearCount > 0 ? 'alert' : 'summary',
    },
  ];

  for (const row of liveRows) {
    const train = game.trainsets[row.trainsetId];
    const codeLabel = train ? formatTrainCodeLabel(game, train) : row.code;
    const isCritWear =
      Boolean(train) &&
      train.condition < 20 &&
      train.status !== 'maintenance' &&
      train.status !== 'breakdown' &&
      train.pendingTransition?.kind !== 'maintenance';
    const isAlert = row.status === 'waiting_fuel' || row.status === 'breakdown' || isCritWear;
    const isWarn = row.status === 'waiting_signal' || row.delayMin >= 5 || (Boolean(train) && train.condition < 25);
    const statusText = STATUS_SHORT[row.status] ?? 'DEPO';
    const wearTag = isCritWear && train ? ` • ⚠ WEAR ${Math.round(train.condition)}%` : '';

    const detail = row.routeId
      ? row.status === 'running'
        ? `${codeLabel} ${row.routeName} (${row.originCode}→${row.destCode}) • ${statusText} ${row.effectiveSpeedKmh} km/j • Stop ${row.nextStopCode} ~${row.etaNextStopMin}m • Tiba ${row.destCode} ${row.etaTerminusHHMM}${wearTag}`
        : `${codeLabel} ${row.routeName} (${row.originCode}→${row.destCode}) • ${statusText} di ${row.currentStationCode} • Brkt ${row.scheduledDepartureHHMM}${wearTag}`
      : `${codeLabel} ${row.name} • PARKIR DEPO ${row.currentStationCode}${wearTag}`;

    tickerItems.push({
      key: `tr_${row.trainsetId}`,
      trainId: row.trainsetId,
      text: detail,
      tone: isAlert ? 'alert' : isWarn ? 'warn' : 'ok',
    });
  }

  if (liveRows.length === 0) {
    tickerItems.push({
      key: 'empty_hint',
      text:
        dailyScheduleRows.length > 0
          ? `${dailyScheduleRows.length} jadwal GAPEKA siap`
          : 'Siap beroperasi',
      tone: 'summary',
    });
  }

  // Scale scroll duration smoothly with content length so reading speed stays comfortable
  const durationSec = Math.max(24, Math.min(90, tickerItems.length * 9 + 14));

  const renderTrack = (copyPrefix: string) =>
    tickerItems.map((item) => (
      <span key={`${copyPrefix}_${item.key}`} className="ops-ticker-item">
        {item.trainId ? (
          <button
            type="button"
            className={`ops-ticker-btn tone-${item.tone}`}
            title="Klik untuk membuka detail perjalanan kereta ini"
            onClick={() => {
              sfx.horn();
              setSelectedTrainId(item.trainId!);
              setFollowTrainId(item.trainId!);
              setActivePanel(null);
            }}
          >
            {item.text}
          </button>
        ) : (
          <span className={`ops-ticker-text tone-${item.tone}`}>{item.text}</span>
        )}
        <span className="ops-ticker-sep" aria-hidden="true">
          ◆
        </span>
      </span>
    ));

  return (
    <div className="hud-ops-ticker" role="region" aria-label="Running Text Informasi Perjalanan Kereta Api">
      <button
        type="button"
        className="ops-ticker-badge"
        title="Buka Papan Jadwal Perjalanan KA"
        onClick={() => {
          sfx.click();
          setActivePanel('timetable');
        }}
      >
        <Radio size={11} />
        <span>INFO KA</span>
      </button>

      <div className="ops-ticker-viewport">
        <div
          className="ops-ticker-track"
          style={{ animationDuration: `${durationSec}s` }}
        >
          <div className="ops-ticker-group">{renderTrack('a')}</div>
          <div className="ops-ticker-group" aria-hidden="true">
            {renderTrack('b')}
          </div>
        </div>
      </div>
    </div>
  );
}
