import { type GapekaAnalysis, getRouteSlotCoverageSummary } from '../../sim/engine';
import type { Route, GameState, Trainset } from '../../sim/types';
import { StatusMark } from '../Chips';

interface GapekaKpiStripProps {
  game: GameState;
  activeSchedRoute: Route;
  activeAssignedTrains: Trainset[];
  analysis: GapekaAnalysis;
  gradeColor: 'var(--emerald)' | 'var(--cobalt)' | 'var(--amber)' | 'var(--vermilion)';
}

/** Angka penting jadwal yang sedang disusun. */
export function GapekaKpiStrip({
  game,
  activeSchedRoute,
  activeAssignedTrains,
  analysis,
  gradeColor,
}: GapekaKpiStripProps) {
  return (
    <div className="gapeka-kpi-strip">
      <div className="gapeka-kpi-cell">
        <span className="gapeka-kpi-label">NILAI</span>
        <strong className="mono u-fs-15" style={{ color: gradeColor }}>
          {analysis.grade}
        </strong>
      </div>
      <div className="gapeka-kpi-cell">
        <span className="gapeka-kpi-label">PUNCAK</span>
        <strong
          className="mono u-fs-12"
          style={{ color: analysis.peakCapturePct > 0 ? 'var(--emerald)' : 'var(--vermilion)' }}
        >
          {analysis.peakCapturePct}% (×{analysis.avgDemandMultiplier})
        </strong>
      </div>
      <div className="gapeka-kpi-cell">
        <span className="gapeka-kpi-label">LANGSIR</span>
        <strong
          className="mono u-fs-12"
          style={{
            color: analysis.hasTurnaroundViolation
              ? 'var(--vermilion)'
              : analysis.turnaroundMin < 25
                ? 'var(--amber)'
                : 'var(--emerald)',
          }}
        >
          {Math.max(0, analysis.turnaroundMin)} mnt
        </strong>
      </div>
      {(() => {
        const routeSlotCov = getRouteSlotCoverageSummary(game, activeSchedRoute.id);
        const idleCount = activeAssignedTrains.filter((tr) => tr.routeId !== activeSchedRoute.id).length;
        const allSlotsCovered =
          routeSlotCov.totalSlots > 0 &&
          routeSlotCov.uncoveredSlotIds.length === 0 &&
          routeSlotCov.remainingTrainsetsNeeded === 0;
        const fulfilled =
          allSlotsCovered ||
          (analysis.assignedTrainsets >= analysis.minRequiredTrainsets &&
            routeSlotCov.remainingTrainsetsNeeded === 0);
        return (
          <div className="gapeka-kpi-cell">
            <span className="gapeka-kpi-label">ARMADA / BUTUH</span>
            <strong
              className="mono u-fs-12"
              style={{
                color: fulfilled ? 'var(--emerald)' : !fulfilled ? 'var(--amber)' : 'var(--ink)',
              }}
              title={
                idleCount > 0
                  ? `Termasuk ${idleCount} rangkaian rotasi idle · Slot terisi ${routeSlotCov.coveredByOthersSlotIds.length}/${routeSlotCov.totalSlots}`
                  : `Slot terisi ${routeSlotCov.coveredByOthersSlotIds.length}/${routeSlotCov.totalSlots}`
              }
            >
              {analysis.assignedTrainsets}/{analysis.minRequiredTrainsets} Rangk.
              {idleCount > 0 ? ` (${idleCount} idle)` : ''}
            </strong>
            {routeSlotCov.totalSlots > 0 && (
              <span className="mono u-fs-9" style={{ color: fulfilled ? 'var(--emerald)' : 'var(--amber)' }}>
                {fulfilled ? (
                  <>
                    <StatusMark ok size={9} /> {routeSlotCov.coveredByOthersSlotIds.length}/
                    {routeSlotCov.totalSlots} slot
                  </>
                ) : (
                  `Sisa butuh +${Math.max(routeSlotCov.remainingTrainsetsNeeded, 1)} KA`
                )}
              </span>
            )}
          </div>
        );
      })()}
    </div>
  );
}
