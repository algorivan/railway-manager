import {
  formatMinutesHHMM,
  formatMinutesWithDay,
  getRouteTerminusIdleWindows,
  type TimetableTripBlock,
} from '../../sim/engine';
import type { Route, GameState, RouteSchedule } from '../../sim/types';
import type { ScheduleDraftState } from './routePanelState';

interface SlotTimetableProps {
  game: GameState;
  schedule: ScheduleDraftState;
  activeSchedRoute: Route;
  currentSched: RouteSchedule;
  currentStops: string[];
  oneWayMin: number;
  blocks: TimetableTripBlock[];
  origCode: string;
  destCode: string;
}

/** Tabel jam tiap perjalanan yang bisa diubah. */
export function SlotTimetable({
  game,
  schedule,
  activeSchedRoute,
  currentSched,
  currentStops,
  oneWayMin,
  blocks,
  origCode,
  destCode,
}: SlotTimetableProps) {
  const idleWins = getRouteTerminusIdleWindows(
    { ...activeSchedRoute, schedule: currentSched, stopStationIds: currentStops },
    game.stations,
  ).filter((w) => w.idleMin >= 180);
  const parseHHMM = (val: string): number | null => {
    const [hStr, mStr] = val.split(':');
    const hh = Number(hStr);
    const mm = Number(mStr);
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
    return Math.max(0, Math.min(1435, hh * 60 + mm));
  };
  const updateTripTime = (tripNo: number, field: 'outboundStartMin' | 'returnStartMin', hhmmVal: string) => {
    const parsed = parseHHMM(hhmmVal);
    if (parsed === null) return;
    const baseBlocks = blocks.map((blk) => ({
      tripNo: blk.tripNo,
      outboundStartMin: blk.outboundStartMin,
      returnStartMin: blk.returnStartMin,
    }));
    const nextBlocks = baseBlocks.map((blk) => {
      if (blk.tripNo !== tripNo) return blk;
      if (field === 'outboundStartMin') {
        return { ...blk, outboundStartMin: parsed };
      }
      const outEnd = blk.outboundStartMin + oneWayMin;
      const normalizedRet = parsed < outEnd && parsed + 1440 - outEnd >= 15 ? parsed + 1440 : parsed;
      return { ...blk, returnStartMin: normalizedRet };
    });
    schedule.setDraftSched({
      ...currentSched,
      firstDepartureMin: nextBlocks[0]?.outboundStartMin ?? currentSched.firstDepartureMin,
      returnDepartureMin: nextBlocks[0]?.returnStartMin ?? currentSched.returnDepartureMin,
      customTripBlocks: nextBlocks,
    });
  };
  return (
    <>
      {(idleWins.length > 0 || currentSched.customTripBlocks) && (
        <div className="u-row u-between u-gap-6 u-wrap">
          <div className="u-flex u-gap-5 u-wrap">
            {idleWins.map((w) => (
              <span
                key={w.stationId}
                className="badge-tag mono u-c-teal-ink u-fs-9"
                style={{ background: 'rgba(15,118,110,0.1)', border: '1px solid rgba(15,118,110,0.4)' }}
              >
                Idle {w.stationId}: {Math.floor(w.idleMin / 60)}j {w.idleMin % 60}m ({w.rangeHHMM})
              </span>
            ))}
          </div>
          {currentSched.customTripBlocks && (
            <button
              type="button"
              className="game-btn u-p-2-7 u-fs-9"
              onClick={() =>
                schedule.setDraftSched({
                  ...currentSched,
                  customTripBlocks: undefined,
                })
              }
            >
              Reset Headway
            </button>
          )}
        </div>
      )}
      <table className="tt-table mono">
        <thead>
          <tr>
            <th>Trip</th>
            <th>Brkt {origCode}</th>
            <th>Tiba {destCode}</th>
            <th>Brkt {destCode}</th>
            <th>Tiba {origCode}</th>
          </tr>
        </thead>
        <tbody>
          {blocks.map((b) => (
            <tr key={b.tripNo}>
              <td>#{b.tripNo}</td>
              <td>
                <input
                  type="time"
                  className="mono u-fs-10 u-fw-800 u-c-cobalt u-bg-surface"
                  aria-label={`Brkt ${origCode} #${b.tripNo}`}
                  value={formatMinutesHHMM(b.outboundStartMin)}
                  onChange={(e) => updateTripTime(b.tripNo, 'outboundStartMin', e.target.value)}
                  style={{ width: 72, padding: '2px 3px', border: '1px solid var(--rule-soft)' }}
                />
              </td>
              <td style={b.outboundEndMin >= 1440 ? { color: 'var(--cobalt)', fontWeight: 700 } : undefined}>
                {formatMinutesWithDay(b.outboundEndMin)}
              </td>
              <td>
                <input
                  type="time"
                  className="mono u-fs-10 u-fw-800 u-c-vermilion u-bg-surface"
                  aria-label={`Brkt ${destCode} #${b.tripNo}`}
                  value={formatMinutesHHMM(b.returnStartMin)}
                  onChange={(e) => updateTripTime(b.tripNo, 'returnStartMin', e.target.value)}
                  style={{ width: 72, padding: '2px 3px', border: '1px solid var(--rule-soft)' }}
                />
              </td>
              <td style={b.returnEndMin >= 1440 ? { color: 'var(--cobalt)', fontWeight: 800 } : undefined}>
                {formatMinutesWithDay(b.returnEndMin)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
