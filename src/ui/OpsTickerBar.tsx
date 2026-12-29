import { useMemo, useRef } from 'react';
import { AlertTriangle, Radio } from 'lucide-react';
import { sfx } from '../audio/sfx';
import { isElectricEmuTrain } from '../sim/economy';
import {
  computeNetworkTimetableBoard,
  evaluateTrainMaintenance,
  formatSimClock,
  formatTrainCodeLabel,
} from '../sim/engine';
import type { AccidentIncident, GameState, TrackHazard, TrainStatus } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { usePacedGame } from './usePacedGame';

const STATUS_SHORT: Record<TrainStatus, string> = {
  running: 'MELAJU',
  boarding: 'BOARDING',
  turnaround: 'LANGSIR',
  waiting_schedule: 'TUNGGU JADWAL',
  waiting_signal: 'SILANG ATAU SUSUL',
  waiting_fuel: 'BBM HABIS',
  breakdown: 'BLB',
  maintenance: 'SERVIS DEPO',
  parked: 'DEPO',
};

const ACCIDENT_KIND_LABEL: Record<AccidentIncident['kind'], string> = {
  derailment: 'PLH ANJLOKAN',
  collision: 'PLH TABRAKAN KA',
  crossing_vehicle: 'PLH TEMPERAN JPL',
};

const HAZARD_KIND_LABEL: Record<TrackHazard['kind'], string> = {
  derailment: 'PLH ANJLOKAN',
  collision: 'PLH TABRAKAN',
  crossing_vehicle: 'PLH TEMPERAN JPL',
  flood: 'PLH BANJIR LINTAS',
  landslide: 'PLH LONGSOR LINTAS',
  earthquake: 'PLH GEMPA BUMI',
  laa_power_outage: 'PLH GANGGUAN LAA',
};

export interface OpsTickerItem {
  key: string;
  trainId?: string;
  openMaintenance?: boolean;
  text: string;
  tone: 'plh' | 'summary' | 'ok' | 'warn' | 'alert';
}

export interface OpsTickerModel {
  hasPlh: boolean;
  items: OpsTickerItem[];
  durationSec: number;
}

function isKrlOrCommuterService(
  game: GameState,
  trainId: string,
  routeId: string | null | undefined
): boolean {
  const train = game.trainsets[trainId];
  if (train && isElectricEmuTrain(train)) return true;
  if (routeId && game.routes[routeId]?.serviceType === 'commuter') return true;
  return false;
}

/**
 * Pure builder for the HUD running-text ticker:
 * - Excludes all KRL / Commuter Line schedules & consists so the ticker focuses on mainline KA.
 * - Prioritizes active PLH (accidents / unresolved track hazards) & BLB emergencies first.
 * - Computes a constant, calm reading speed (~34 px/sec) with no tight duration cap.
 */
export function buildOpsTickerModel(
  game: GameState,
  board = computeNetworkTimetableBoard(game)
): OpsTickerModel {
  const clock = formatSimClock(game.simTimeSec);

  // 1. Collect active PLH incidents (accidents + unresolved track hazards)
  const plhItems: OpsTickerItem[] = [];
  const activeHazards = Object.values(game.trackHazards ?? {}).filter((h) => !h.resolved);
  const activeAccidents = (game.accidentIncidents ?? []).filter(
    (a) =>
      !a.compensationPaid ||
      activeHazards.some((h) => h.segmentIds.includes(a.segmentId)) ||
      game.simTimeSec - a.occurredAtSimSec < 6 * 3600
  );

  for (const acc of activeAccidents) {
    const segName = game.segments[acc.segmentId]?.name ?? acc.segmentId;
    const kindLbl = ACCIDENT_KIND_LABEL[acc.kind] ?? 'PLH DARURAT';
    const actionHint = !acc.compensationPaid
      ? 'Perlu Evakuasi'
      : 'Ditangani';
    const casNote = acc.totalCasualties > 0 ? ` • Korban ${acc.totalCasualties}` : '';
    plhItems.push({
      key: `plh_acc_${acc.id}`,
      trainId: game.trainsets[acc.trainsetId]?.status === 'breakdown' ? acc.trainsetId : undefined,
      openMaintenance: game.trainsets[acc.trainsetId]?.status !== 'breakdown',
      text: `${kindLbl} • ${acc.trainName} di ${segName}${casNote} • ${actionHint}`,
      tone: 'plh',
    });
  }

  for (const hz of activeHazards) {
    const firstSeg = hz.segmentIds[0];
    const segName = (firstSeg ? game.segments[firstSeg]?.name : undefined) ?? firstSeg ?? 'Lintas';
    const kindLbl = HAZARD_KIND_LABEL[hz.kind] ?? 'PLH LINTAS';
    const nrStatus =
      hz.assignedRescueIds.length > 0
        ? `NR (${hz.assignedRescueIds.length})`
        : hz.autoClearAtSimSec
          ? 'Inspeksi Lintas'
          : 'Kirim NR';
    plhItems.push({
      key: `plh_hz_${hz.id}`,
      openMaintenance: true,
      text: `${kindLbl} • ${hz.title} (${segName}) • ${nrStatus}`,
      tone: 'plh',
    });
  }

  const hasPlh = plhItems.length > 0;

  // 2. Filter out KRL / Commuter Line schedules & trains completely from normal running text
  const mainlineLiveRows = board.liveRows.filter(
    (r) => !isKrlOrCommuterService(game, r.trainsetId, r.routeId)
  );
  const mainlineScheduleCount = board.dailyScheduleRows.filter(
    (s) => game.routes[s.routeId]?.serviceType !== 'commuter'
  ).length;

  const runningCount = mainlineLiveRows.filter((r) => r.status === 'running').length;
  const stationCount = mainlineLiveRows.filter(
    (r) =>
      r.status === 'boarding' ||
      r.status === 'turnaround' ||
      r.status === 'waiting_schedule' ||
      r.status === 'waiting_signal'
  ).length;
  const alertCount = mainlineLiveRows.filter(
    (r) => r.status === 'waiting_fuel' || r.status === 'breakdown'
  ).length;
  const overdueMaintCount = Object.values(game.trainsets).filter(
    (t) =>
      !isKrlOrCommuterService(game, t.id, t.routeId) &&
      t.status !== 'maintenance' &&
      t.status !== 'breakdown' &&
      t.pendingTransition?.kind !== 'maintenance' &&
      evaluateTrainMaintenance(t, game.simTimeSec).isOverdue
  ).length;

  const summaryItem: OpsTickerItem = {
    key: 'summary',
    text: `HARI ${clock.day} ${clock.hhmm} WIB • ${
      hasPlh ? `${plhItems.length} PLH AKTIF • ` : ''
    }${runningCount} KA MELAJU • ${stationCount} DI STASIUN • ${mainlineScheduleCount} JADWAL KA/HR${
      alertCount > 0 ? ` • ${alertCount} GANGGUAN` : ''
    }${overdueMaintCount > 0 ? ` • ${overdueMaintCount} OVERDUE PERAWATAN` : ''}${
      !hasPlh && alertCount === 0 && overdueMaintCount === 0 ? ' • OPERASI NORMAL' : ''
    }`,
    tone: hasPlh ? 'plh' : alertCount > 0 || overdueMaintCount > 0 ? 'alert' : 'summary',
  };

  // 3. Build mainline train items prioritized by severity (alert -> warn -> ok)
  const alertTrainItems: OpsTickerItem[] = [];
  const warnTrainItems: OpsTickerItem[] = [];
  const okTrainItems: OpsTickerItem[] = [];

  for (const row of mainlineLiveRows) {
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
      (isOverdueMaint || isDueMaint) && maintEval ? ` • ${maintEval.summaryLabel}` : '';

    const detail = row.routeId
      ? row.status === 'running'
        ? `${codeLabel} ${row.routeName} (${row.originCode}→${row.destCode}) • ${statusText} ${row.effectiveSpeedKmh} km/j • Stop ${row.nextStopCode} ~${row.etaNextStopMin}m • Tiba ${row.destCode} ${row.etaTerminusHHMM}${maintTag}`
        : `${codeLabel} ${row.routeName} (${row.originCode}→${row.destCode}) • ${statusText} di ${row.currentStationCode} • Brkt ${row.scheduledDepartureHHMM}${maintTag}`
      : `${codeLabel} ${row.name} • PARKIR DEPO ${row.currentStationCode}${maintTag}`;

    const item: OpsTickerItem = {
      key: `tr_${row.trainsetId}`,
      trainId: row.trainsetId,
      text: detail,
      tone: isAlert ? 'alert' : isWarn ? 'warn' : 'ok',
    };

    if (isAlert) alertTrainItems.push(item);
    else if (isWarn) warnTrainItems.push(item);
    else if (row.routeId || mainlineLiveRows.length <= 4) okTrainItems.push(item);
  }

  // When PLH is active, pin PLH bulletins first + emergency trains + summary (keep routine trains out of the way!)
  const items: OpsTickerItem[] = hasPlh
    ? [...plhItems, ...alertTrainItems, summaryItem]
    : [summaryItem, ...alertTrainItems, ...warnTrainItems, ...okTrainItems];

  if (!hasPlh && mainlineLiveRows.length === 0) {
    items.push({
      key: 'empty_hint',
      text:
        mainlineScheduleCount > 0
          ? `${mainlineScheduleCount} jadwal GAPEKA KA siap`
          : 'Siap beroperasi',
      tone: 'summary',
    });
  }

  // Constant, calm reading speed (~34 px/sec across 10px monospace characters) with NO low duration cap
  const totalChars = items.reduce((acc, it) => acc + it.text.length, 0);
  const estGroupPx = totalChars * 6.4 + items.length * 36;
  const durationSec = Math.max(32, Math.round(estGroupPx / 34));

  return { hasPlh, items, durationSec };
}

/**
 * Live Railway Operations Running-Text Ticker docked right below TopBar.
 * Displays mainline KA operations summary & prioritizes active PLH bulletins in a calm, readable FIDS marquee.
 */
export function OpsTickerBar() {
  const game = usePacedGame(2000, true);
  const underPanel = useGameStore((s) => Boolean(s.activePanel));
  const showOpsTicker = useGameStore((s) => s.settings?.showOpsTicker ?? true);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openDepotHub = useGameStore((s) => s.openDepotHub);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);

  const simMinBucket = game ? Math.floor(game.simTimeSec / 60) : -1;
  const routeCount = game ? Object.keys(game.routes).length : 0;
  const trainStatusKey = game
    ? Object.values(game.trainsets)
        .map((t) => `${t.id}:${t.status}:${t.routeId ?? ''}:${t.assignedSlotId ?? ''}`)
        .join('|')
    : '';
  const plhKey = game
    ? [
        ...Object.values(game.trackHazards ?? {})
          .filter((h) => !h.resolved)
          .map((h) => `${h.id}:${h.assignedRescueIds.length}`),
        ...(game.accidentIncidents ?? []).map((a) => `${a.id}:${a.compensationPaid ? 1 : 0}`),
      ].join('|')
    : '';
  const latestGameRef = useRef(game);
  latestGameRef.current = game;
  const model = useMemo(() => {
    const snap = latestGameRef.current;
    if (!snap) return null;
    return buildOpsTickerModel(snap);
  }, [simMinBucket, routeCount, trainStatusKey, plhKey]);

  if (underPanel || !game || !model || (!showOpsTicker && !model.hasPlh)) return null;

  const { hasPlh, items: tickerItems, durationSec } = model;

  const renderTrack = (copyPrefix: string) =>
    tickerItems.map((item) => (
      <span key={`${copyPrefix}_${item.key}`} className="ops-ticker-item">
        {item.trainId || item.openMaintenance ? (
          <button
            type="button"
            className={`ops-ticker-btn tone-${item.tone}`}
            title={
              item.openMaintenance
                ? 'Klik untuk membuka pusat penanganan PLH & Kereta Penolong (NR)'
                : 'Klik untuk membuka detail perjalanan kereta ini'
            }
            onClick={() => {
              if (item.trainId) {
                sfx.horn();
                setSelectedTrainId(item.trainId);
                setFollowTrainId(item.trainId);
                setActivePanel(null);
              } else {
                sfx.click();
                openDepotHub('maintenance');
              }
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
    <div
      className={`hud-ops-ticker${hasPlh ? ' has-plh' : ''}`}
      role="region"
      aria-label="Running Text Informasi Perjalanan Kereta Api"
    >
      <button
        type="button"
        className={`ops-ticker-badge${hasPlh ? ' is-plh' : ''}`}
        title={hasPlh ? 'Buka Pusat Penanganan PLH & Evakuasi' : 'Buka Papan Jadwal Perjalanan KA'}
        onClick={() => {
          sfx.click();
          if (hasPlh) {
            openDepotHub('maintenance');
          } else {
            setActivePanel('timetable');
          }
        }}
      >
        {hasPlh ? <AlertTriangle size={11} /> : <Radio size={11} />}
        <span>{hasPlh ? 'PLH DARURAT' : 'INFO KA'}</span>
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
