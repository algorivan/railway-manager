import { useMemo, useRef } from 'react';
import { Radio } from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  computeNetworkTimetableBoard,
  evaluateTrainMaintenance,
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
  breakdown: 'BLB',
  maintenance: 'SERVIS DEPO',
  parked: 'DEPO',
};

/**
 * Live Railway Operations Running-Text Ticker docked right below TopBar.
 * Displays network-wide operations summary & real-time status of all trains in a smooth FIDS marquee.
 */
export function OpsTickerBar() {
  const game = useGameStore((s) => (!s.activePanel ? s.game : null));
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);

  // Memoize expensive network timetable recomputation to at most once per simulated minute
  // or when fleet/route status changes, avoiding redundant recalculations on high-speed ticks.
  const simMinBucket = game ? Math.floor(game.simTimeSec / 60) : -1;
  const routeCount = game ? Object.keys(game.routes).length : 0;
  const trainStatusKey = game
    ? Object.values(game.trainsets)
        .map((t) => `${t.id}:${t.status}:${t.routeId ?? ''}:${t.assignedSlotId ?? ''}`)
        .join('|')
    : '';
  const latestGameRef = useRef(game);
  latestGameRef.current = game;
  const board = useMemo(() => {
    const snap = latestGameRef.current;
    if (!snap) return null;
    return computeNetworkTimetableBoard(snap);
  }, [simMinBucket, routeCount, trainStatusKey]);

  if (!game || !board) return null;

  const clock = formatSimClock(game.simTimeSec);
  const { liveRows, dailyScheduleRows } = board;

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
  const overdueMaintCount = Object.values(game.trainsets).filter(
    (t) =>
      t.status !== 'maintenance' &&
      t.status !== 'breakdown' &&
      t.pendingTransition?.kind !== 'maintenance' &&
      evaluateTrainMaintenance(t, game.simTimeSec).isOverdue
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
      }${overdueMaintCount > 0 ? ` • ⚠ ${overdueMaintCount} OVERDUE PERAWATAN` : ''}${
        alertCount === 0 && overdueMaintCount === 0 ? ' • OPERASI NORMAL' : ''
      }`,
      tone: alertCount > 0 || overdueMaintCount > 0 ? 'alert' : 'summary',
    },
  ];

  for (const row of liveRows) {
    const train = game.trainsets[row.trainsetId];
    const codeLabel = train ? formatTrainCodeLabel(game, train) : row.code;
    const maintEval = train ? evaluateTrainMaintenance(train, game.simTimeSec) : null;
    const isOverdueMaint =
      Boolean(train && maintEval) &&
      maintEval!.isOverdue &&
      train!.status !== 'maintenance' &&
      train!.status !== 'breakdown' &&
      train!.pendingTransition?.kind !== 'maintenance';
    const isDueMaint =
      Boolean(train && maintEval) &&
      maintEval!.overallUrgency === 'due' &&
      train!.status !== 'maintenance' &&
      train!.status !== 'breakdown' &&
      train!.pendingTransition?.kind !== 'maintenance';
    const isAlert = row.status === 'waiting_fuel' || row.status === 'breakdown' || isOverdueMaint;
    const isWarn = row.status === 'waiting_signal' || row.delayMin >= 5 || isDueMaint;
    const statusText = STATUS_SHORT[row.status] ?? 'DEPO';
    const maintTag =
      (isOverdueMaint || isDueMaint) && maintEval ? ` • ⚠ ${maintEval.summaryLabel}` : '';

    const detail = row.routeId
      ? row.status === 'running'
        ? `${codeLabel} ${row.routeName} (${row.originCode}→${row.destCode}) • ${statusText} ${row.effectiveSpeedKmh} km/j • Stop ${row.nextStopCode} ~${row.etaNextStopMin}m • Tiba ${row.destCode} ${row.etaTerminusHHMM}${maintTag}`
        : `${codeLabel} ${row.routeName} (${row.originCode}→${row.destCode}) • ${statusText} di ${row.currentStationCode} • Brkt ${row.scheduledDepartureHHMM}${maintTag}`
      : `${codeLabel} ${row.name} • PARKIR DEPO ${row.currentStationCode}${maintTag}`;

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
