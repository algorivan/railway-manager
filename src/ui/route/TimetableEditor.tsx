import { AlertTriangle, CalendarClock, CheckCircle2, Circle, Save, Wand2 } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import {
  computeIdleFitScheduleForTrain,
  estimateRouteOneWayMinutes,
  evaluateRouteGapeka,
  evaluateTrainMultiRouteAssignment,
  formatMinutesHHMM,
  getGapekaTutorialChecks,
  planGapekaYield,
  requiresInitialGapeka,
  getRecommendedGapekaPreset,
  getRouteStopStationIds,
  getTrainIdleWindowSummary,
  type GapekaPresetId,
} from '../../sim/engine';
import type { Route, GameState, RouteSchedule, Station, Trainset } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { GapekaChart } from '../GapekaChart';
import type { Dispatch, SetStateAction } from 'react';
import type { RouteDetailState, ScheduleDraftState } from './routePanelState';
import { StopSelector } from './StopSelector';
import { GapekaKpiStrip } from './GapekaKpiStrip';
import { ScheduleControls } from './ScheduleControls';
import { TimetableBlocks } from './TimetableBlocks';
import { SlotTimetable } from './SlotTimetable';

interface TimetableEditorProps {
  game: GameState;
  detail: RouteDetailState;
  schedule: ScheduleDraftState;
  setTab: Dispatch<SetStateAction<'routes' | 'timetable' | 'new' | 'network'>>;
  unlockedStations: Station[];
  activeSchedRoute: Route;
  currentSched: RouteSchedule;
  activeAssignedTrains: Trainset[];
}

/** Penyusun jadwal GAPEKA untuk satu relasi. */
export function TimetableEditor({
  game,
  detail,
  schedule,
  setTab,
  unlockedStations,
  activeSchedRoute,
  currentSched,
  activeAssignedTrains,
}: TimetableEditorProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const updateRouteSchedule = useGameStore((s) => s.updateRouteSchedule);
  const resyncFleetToGapekaSchedule = useGameStore((s) => s.resyncFleetToGapekaSchedule);
  const addRouteToTrainsetRoster = useGameStore((s) => s.addRouteToTrainsetRoster);
  const openFleetForRouteAssignment = useGameStore((s) => s.openFleetForRouteAssignment);
  const currentStops: string[] = activeSchedRoute
    ? getRouteStopStationIds(activeSchedRoute, schedule.draftStops ?? undefined)
    : [];
  const handleSaveSchedule = () => {
    if (!activeSchedRoute || !currentSched) return;
    const wasStep4 = game.tutorialStep === 4;
    const savedRouteId = activeSchedRoute.id;
    updateRouteSchedule(savedRouteId, currentSched, currentStops);
    const savedRoute = useGameStore.getState().game?.routes[savedRouteId];
    if (!savedRoute?.schedule?.configured) return;
    if (detail.idleTargetForRoute && detail.idleTargetForRoute.routeId === savedRouteId) {
      addRouteToTrainsetRoster(detail.idleTargetForRoute.trainId, savedRouteId);
      detail.setIdleTargetForRoute(null);
    }
    schedule.setDraftSched(null);
    schedule.setDraftStops(null);
    if (wasStep4) {
      setActivePanel(null);
    } else if (detail.assignmentTarget?.routeId === savedRouteId) {
      openFleetForRouteAssignment(detail.assignmentTarget.trainId, savedRouteId);
    }
  };
  const oneWayMin = estimateRouteOneWayMinutes(activeSchedRoute, game.stations, currentStops);
  const yieldPlan = requiresInitialGapeka(activeSchedRoute)
    ? planGapekaYield(game, activeSchedRoute, currentSched, currentStops)
    : null;
  const hasPriorityConflict = yieldPlan !== null && yieldPlan.shiftMin !== 0;
  const idlePreview =
    detail.idleTargetForRoute?.routeId === activeSchedRoute.id
      ? evaluateTrainMultiRouteAssignment(
          {
            ...game,
            routes: {
              ...game.routes,
              [activeSchedRoute.id]: {
                ...activeSchedRoute,
                stopStationIds: currentStops,
                schedule: { ...currentSched, configured: true },
              },
            },
          },
          detail.idleTargetForRoute.trainId,
          activeSchedRoute.id,
        )
      : null;
  const analysis = evaluateRouteGapeka(game, activeSchedRoute, currentSched, currentStops);
  const blocks = analysis.blocks;
  const tutChecks = getGapekaTutorialChecks(game, activeSchedRoute, currentSched, currentStops);
  const origCode = activeSchedRoute.stationIds[0];
  const destCode = activeSchedRoute.stationIds[activeSchedRoute.stationIds.length - 1];
  const isStep4 = game.tutorialStep === 4;
  const hasScheduleDraft = currentSched.tripsPerDay !== activeSchedRoute.schedule?.tripsPerDay;

  const gradeColor =
    analysis.grade === 'A'
      ? 'var(--emerald)'
      : analysis.grade === 'B'
        ? 'var(--cobalt)'
        : analysis.grade === 'C'
          ? 'var(--amber)'
          : 'var(--vermilion)';

  const applyPreset = (preset: GapekaPresetId) => {
    sfx.click();
    schedule.setDraftSched(getRecommendedGapekaPreset(activeSchedRoute.totalDistanceKm, preset, oneWayMin));
  };

  return (
    <>
      {isStep4 && (
        <div className="gapeka-coach-card">
          <div className="gapeka-checklist">
            {tutChecks.items.map((item) => (
              <div key={item.id} className={`gapeka-check-item ${item.met ? 'met' : ''}`}>
                {item.met ? (
                  <CheckCircle2 size={14} color="var(--emerald)" style={{ flexShrink: 0, marginTop: 1 }} />
                ) : (
                  <Circle size={14} color="var(--muted)" style={{ flexShrink: 0, marginTop: 1 }} />
                )}
                <div
                  className="u-fs-11 u-fw-800"
                  style={{ color: item.met ? 'var(--emerald)' : 'var(--ink)' }}
                >
                  {item.label}
                </div>
              </div>
            ))}
          </div>

          <div className="u-row u-between u-gap-8">
            <span
              className="mono u-fs-10-5 u-fw-800"
              style={{ color: tutChecks.allMet ? 'var(--emerald)' : 'var(--cobalt)' }}
            >
              {tutChecks.completedCount}/3
            </span>
            <button
              type="button"
              className="game-btn u-p-5-9 u-fs-10-5"
              onClick={() => applyPreset('balanced')}
            >
              <Wand2 size={12} /> Auto-Tune
            </button>
          </div>
        </div>
      )}

      <div className="game-card highlight">
        <div className="u-row u-between u-gap-6 u-wrap">
          <div className="u-row u-gap-6 u-fs-12 u-fw-800">
            <CalendarClock size={15} color="var(--cobalt)" />
            <span>GAPEKA 24H</span>
          </div>
          {analysis.assignedTrainsets >= 2 && (
            <button
              type="button"
              className="game-btn u-p-3-7 u-fs-9-5 u-c-cobalt"
              style={{ borderColor: 'var(--cobalt)' }}
              onClick={() => {
                resyncFleetToGapekaSchedule(activeSchedRoute.id);
                schedule.setDraftSched(null);
              }}
            >
              Sebar {analysis.assignedTrainsets} Armada
            </button>
          )}
        </div>

        {yieldPlan && (
          <div className="ops-inset">
            <div className="ops-section-heading">
              <h3>Prioritas Relasi Eksisting</h3>
              {yieldPlan.shiftMin === 0 ? (
                <span className="ops-chip" data-tone="positive">
                  Bebas silang
                </span>
              ) : (
                <span className="ops-chip" data-tone="warning">
                  Mengalah · Silang/Susul
                </span>
              )}
            </div>
            {hasPriorityConflict && (
              <div className="ops-line">
                <span className="ops-meta">
                  Berpotongan dengan {yieldPlan.conflictingRoutes.join(', ')}. Tetap bisa disimpan (relasi ini
                  akan mengalah saat persilangan/penyusulan).
                </span>
                {yieldPlan.shiftMin !== null && (
                  <button
                    type="button"
                    className="game-btn"
                    onClick={() => schedule.setDraftSched(yieldPlan.schedule)}
                  >
                    Opsi Geser +{yieldPlan.shiftMin} mnt (
                    {formatMinutesHHMM(yieldPlan.schedule.firstDepartureMin)})
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {idlePreview && !idlePreview.compatible && (
          <div className="ops-inset ops-line">
            <span className="ops-meta">{idlePreview.reason}</span>
            <button type="button" className="game-btn" onClick={() => detail.setIdleTargetForRoute(null)}>
              Lepas Target Rotasi Idle
            </button>
          </div>
        )}

        {/* INTERACTIVE STOP STATION SELECTOR (Express vs Intercity vs All Local Stops!) */}
        <StopSelector
          game={game}
          schedule={schedule}
          unlockedStations={unlockedStations}
          activeSchedRoute={activeSchedRoute}
          currentStops={currentStops}
          oneWayMin={oneWayMin}
          isStep4={isStep4}
          origCode={origCode}
          destCode={destCode}
          currentSched={currentSched}
        />

        {/* Live GAPEKA Engineering Audit KPI Strip */}
        <GapekaKpiStrip
          game={game}
          activeSchedRoute={activeSchedRoute}
          activeAssignedTrains={activeAssignedTrains}
          analysis={analysis}
          gradeColor={gradeColor}
        />

        {/* Idle-Duty Window Snap Bar when configuring a newly created idle route */}
        {detail.idleTargetForRoute &&
          detail.idleTargetForRoute.routeId === activeSchedRoute.id &&
          (() => {
            const idleInfo = getTrainIdleWindowSummary(game, detail.idleTargetForRoute.trainId);
            const idleFit = computeIdleFitScheduleForTrain(
              game,
              detail.idleTargetForRoute.trainId,
              activeSchedRoute.stationIds[0],
              activeSchedRoute.stationIds[activeSchedRoute.stationIds.length - 1],
              oneWayMin,
            );
            if (!idleInfo || !idleFit) return null;
            return (
              <div
                className="u-row u-p-6-8 u-between u-gap-6 u-wrap"
                style={{ background: 'rgba(15,118,110,0.08)', border: '1.5px solid #0f766e' }}
              >
                <span className="mono u-fs-10 u-fw-800 u-c-teal-ink">
                  {idleInfo.trainLabel} · Idle {idleFit.windowRangeHHMM} ({idleFit.maxFitTrips}× PP)
                </span>
                <button
                  type="button"
                  className="game-btn success u-p-3-8 u-fs-9-5"
                  onClick={() => {
                    sfx.click();
                    schedule.setDraftSched(idleFit.schedule);
                  }}
                >
                  Pas Jam Idle
                </button>
              </div>
            );
          })()}

        {/* Quick GAPEKA Presets + Individual Red-Boxed Schedule Controls */}
        <ScheduleControls
          game={game}
          schedule={schedule}
          setTab={setTab}
          activeSchedRoute={activeSchedRoute}
          currentSched={currentSched}
          currentStops={currentStops}
          oneWayMin={oneWayMin}
          analysis={analysis}
          origCode={origCode}
          destCode={destCode}
          isStep4={isStep4}
          applyPreset={applyPreset}
        />

        {/* View Toggle: Authentic SVG GAPEKA Stringline vs 24H Horizontal Blocks */}
        <div className="u-grid u-cols-2 u-gap-5">
          <button
            type="button"
            className={`game-btn ${schedule.scheduleView === 'gapeka' ? 'primary' : ''} u-p-5-8 u-fs-10-5`}
            onClick={() => schedule.setScheduleView('gapeka')}
          >
            Grafik GAPEKA (Garis)
          </button>
          <button
            type="button"
            className={`game-btn ${schedule.scheduleView === 'blocks' ? 'primary' : ''} u-p-5-8 u-fs-10-5`}
            onClick={() => schedule.setScheduleView('blocks')}
          >
            Blok Dinas 24 Jam
          </button>
        </div>

        {schedule.scheduleView === 'gapeka' ? (
          <GapekaChart
            game={game}
            route={activeSchedRoute}
            analysis={analysis}
            stopStationIds={currentStops}
          />
        ) : (
          <TimetableBlocks blocks={blocks} origCode={origCode} destCode={destCode} />
        )}

        {/* Terminus Idle Windows + Editable Per-Slot Timetable Table */}
        <SlotTimetable
          game={game}
          schedule={schedule}
          activeSchedRoute={activeSchedRoute}
          currentSched={currentSched}
          currentStops={currentStops}
          oneWayMin={oneWayMin}
          blocks={blocks}
          origCode={origCode}
          destCode={destCode}
        />

        {/* Engineering Warnings, Overnight Info Notes & Summary */}
        <div className="u-fs-11 u-fw-700" style={{ color: gradeColor }}>
          {analysis.summary}
        </div>

        {analysis.infoNotes.length > 0 && (
          <div className="u-col u-gap-4">
            {analysis.infoNotes.map((note, idx) => (
              <div
                className="u-flex u-items-start u-gap-6 u-p-6-8 u-bg-cobalt-soft u-fs-10-5 u-c-cobalt u-fw-700"
                key={idx}
                style={{ border: '1px solid var(--cobalt)', lineHeight: 1.35 }}
              >
                <CalendarClock size={13} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{note}</span>
              </div>
            ))}
          </div>
        )}

        {analysis.warnings.length > 0 && (
          <div className="u-col u-gap-4">
            {analysis.warnings.map((w, idx) => (
              <div
                className="u-flex u-items-start u-gap-6 u-p-6-8 u-bg-vermilion-soft u-fs-10-5 u-c-vermilion u-fw-700"
                key={idx}
                style={{ border: '1px solid var(--vermilion)', lineHeight: 1.35 }}
              >
                <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          data-guide={hasScheduleDraft || requiresInitialGapeka(activeSchedRoute) ? 'schedule-save' : undefined}
          className={`game-btn primary ${
            isStep4 && (schedule.schedRedStep === 6 || tutChecks.allMet) ? 'tutorial-red-box' : ''
          }`}
          disabled={idlePreview?.compatible === false || (isStep4 && !tutChecks.allMet)}
          onClick={handleSaveSchedule}
        >
          <Save size={14} />{' '}
          {isStep4 && !tutChecks.allMet
            ? `Syarat (${tutChecks.completedCount}/3) · Nilai ${analysis.grade}`
            : detail.assignmentTarget?.routeId === activeSchedRoute.id
              ? 'Simpan GAPEKA & Buka Penugasan'
              : 'Simpan GAPEKA'}
        </button>
      </div>
    </>
  );
}
