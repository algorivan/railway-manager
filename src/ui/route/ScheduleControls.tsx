import { sfx } from '../../audio/sfx';
import { isCommuterRoute } from '../../sim/economy';
import {
  formatMinutesHHMM,
  formatMinutesWithDay,
  type GapekaAnalysis,
  getGapekaTutorialChecks,
  getDefaultHeadwayMin,
  getHeadwayBoundsForTrips,
  requiresInitialGapeka,
  type GapekaPresetId,
} from '../../sim/engine';
import type { Route, GameState, RouteSchedule } from '../../sim/types';
import type { Dispatch, SetStateAction } from 'react';
import type { ScheduleDraftState } from './routePanelState';

interface ScheduleControlsProps {
  game: GameState;
  schedule: ScheduleDraftState;
  setTab: Dispatch<SetStateAction<'routes' | 'timetable' | 'new' | 'network'>>;
  activeSchedRoute: Route;
  currentSched: RouteSchedule;
  currentStops: string[];
  oneWayMin: number;
  analysis: GapekaAnalysis;
  origCode: string;
  destCode: string;
  isStep4: boolean;
  applyPreset: (preset: GapekaPresetId) => void;
}

/** Preset jadwal, jam berangkat, headway, dan waktu putar. */
export function ScheduleControls({
  game,
  schedule,
  setTab,
  activeSchedRoute,
  currentSched,
  currentStops,
  oneWayMin,
  analysis,
  origCode,
  destCode,
  isStep4,
  applyPreset,
}: ScheduleControlsProps) {
  const hasScheduleDraft = currentSched.tripsPerDay !== activeSchedRoute.schedule?.tripsPerDay;
  const minReturnMin = currentSched.firstDepartureMin + oneWayMin + 10;

  return (
    <div className="u-col u-gap-8">
      {/* Quick GAPEKA Presets */}
      <div className="u-grid u-cols-3 u-gap-5">
        {isCommuterRoute(activeSchedRoute) ? (
          <>
            <button
              type="button"
              className="game-btn primary u-p-5-6 u-fs-10"
              onClick={() => applyPreset('commuter_dense')}
            >
              Komuter 18× PP
            </button>
            <button
              type="button"
              className="game-btn u-p-5-6 u-fs-10 u-c-sky-ink"
              style={{ borderColor: '#0284c7' }}
              onClick={() => applyPreset('commuter_rush')}
            >
              Rush Hour 24× PP
            </button>
            <button
              type="button"
              className="game-btn u-p-5-6 u-fs-10 u-c-teal-ink"
              style={{ borderColor: '#0f766e' }}
              onClick={() => applyPreset('commuter_max')}
            >
              Padat 36× PP
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="game-btn u-p-5-6 u-fs-10"
              onClick={() => applyPreset('peak_commuter')}
            >
              Komuter Puncak
            </button>
            <button
              type="button"
              className="game-btn u-p-5-6 u-fs-10"
              onClick={() => applyPreset('balanced')}
            >
              Seimbang
            </button>
            <button
              type="button"
              className="game-btn u-p-5-6 u-fs-10"
              onClick={() => applyPreset('night_express')}
            >
              Ekspres Malam
            </button>
          </>
        )}
      </div>

      {/* Controls: Outbound Departure, Return Departure (supports crossing 24:00 -> H+1!), Frequency, Headway */}
      <div className="responsive-2col-grid">
        <div
          className={isStep4 && schedule.schedRedStep === 2 ? 'tutorial-red-box' : undefined}
          style={{ padding: '10px 12px', borderRadius: 16, background: 'var(--surface-alt)' }}
        >
          {isStep4 && schedule.schedRedStep === 2 && (
            <span className="tutorial-red-tag u-mb-4">2. Berangkat Pagi (06:00–08:30)</span>
          )}
          <div className="u-flex u-between u-fs-11">
            <strong>Berangkat ({origCode})</strong>
            <span className="mono u-c-cobalt u-fw-600">
              {formatMinutesHHMM(currentSched.firstDepartureMin)}
            </span>
          </div>
          <input
            type="range"
            className="game-slider"
            min={0}
            max={1425}
            step={15}
            value={currentSched.firstDepartureMin}
            onChange={(e) => {
              sfx.sliderTick();
              const nextDep = Number(e.target.value);
              const keepTurnaround = Math.max(
                15,
                currentSched.returnDepartureMin - (currentSched.firstDepartureMin + oneWayMin),
              );
              const nextRet = nextDep + oneWayMin + keepTurnaround;
              schedule.setDraftSched({
                ...currentSched,
                customTripBlocks: undefined,
                firstDepartureMin: nextDep,
                returnDepartureMin: Math.round(nextRet / 15) * 15,
              });
              if (isStep4 && schedule.schedRedStep === 2 && nextDep >= 360 && nextDep <= 510) {
                schedule.setSchedRedStep(3);
              }
            }}
          />
          <div className="u-fs-10 u-c-muted">
            Tiba {destCode}{' '}
            <strong className="mono">
              {formatMinutesWithDay(currentSched.firstDepartureMin + oneWayMin)}
            </strong>
          </div>
        </div>

        <div
          className={isStep4 && schedule.schedRedStep === 3 ? 'tutorial-red-box' : undefined}
          style={{ padding: '10px 12px', borderRadius: 16, background: 'var(--surface-alt)' }}
        >
          {isStep4 && schedule.schedRedStep === 3 && (
            <span className="tutorial-red-tag u-mb-4">3. Jeda Langsir ≥ 25 mnt</span>
          )}
          <div className="u-flex u-between u-fs-11">
            <strong>Kembali ({destCode})</strong>
            <span className="mono u-fw-600" style={{ color: 'var(--rail-orange)' }}>
              {formatMinutesWithDay(currentSched.returnDepartureMin)}
            </span>
          </div>
          <input
            type="range"
            className="game-slider"
            min={minReturnMin}
            max={Math.min(2865, minReturnMin + 1380)}
            step={15}
            value={Math.max(minReturnMin, currentSched.returnDepartureMin)}
            onChange={(e) => {
              sfx.sliderTick();
              const nextRetVal = Number(e.target.value);
              schedule.setDraftSched({
                ...currentSched,
                customTripBlocks: undefined,
                returnDepartureMin: nextRetVal,
              });
              const newTurn = nextRetVal - (currentSched.firstDepartureMin + oneWayMin);
              if (isStep4 && schedule.schedRedStep === 3 && newTurn >= 25 && newTurn <= 120) {
                schedule.setSchedRedStep(4);
              }
            }}
          />
          <div className="u-fs-10 u-c-muted">
            Langsir <strong className="mono">{Math.max(0, analysis.turnaroundMin)} mnt</strong>
          </div>
        </div>
      </div>

      <div className="responsive-2col-grid">
        <div
          data-guide={
            hasScheduleDraft || requiresInitialGapeka(activeSchedRoute) ? undefined : 'schedule-trips'
          }
          className={isStep4 && schedule.schedRedStep === 4 ? 'tutorial-red-box' : undefined}
          style={{ padding: '10px 12px', borderRadius: 16, background: 'var(--surface-alt)' }}
        >
          {isStep4 && schedule.schedRedStep === 4 && (
            <span className="tutorial-red-tag u-mb-4">4. Pilih 2× PP (Pagi & Sore)</span>
          )}
          <div className="u-flex u-between u-fs-11">
            <strong>Frekuensi</strong>
            <span className="mono u-fw-600">{currentSched.tripsPerDay}× PP</span>
          </div>
          <input
            type="range"
            className="game-slider"
            min={1}
            max={isCommuterRoute(activeSchedRoute) ? 36 : 6}
            step={1}
            value={currentSched.tripsPerDay}
            onChange={(e) => {
              sfx.sliderTick();
              const freq = Number(e.target.value);
              const isComm = isCommuterRoute(activeSchedRoute);
              const bounds = getHeadwayBoundsForTrips(freq, activeSchedRoute.serviceType);
              const curTurn = Math.max(isComm ? 6 : 25, analysis.turnaroundMin);
              const headwayMin = isComm
                ? Math.max(bounds.min, Math.min(bounds.max, Math.floor(1080 / Math.max(1, freq) / 5) * 5))
                : getDefaultHeadwayMin(oneWayMin, curTurn, freq, activeSchedRoute.serviceType);
              schedule.setDraftSched({
                ...currentSched,
                customTripBlocks: undefined,
                tripsPerDay: freq,
                headwayMin,
              });
              if (isStep4 && schedule.schedRedStep === 4 && freq >= 2) {
                schedule.setSchedRedStep(5);
              }
            }}
          />
        </div>

        {(() => {
          const isComm = isCommuterRoute(activeSchedRoute);
          const hwBounds = getHeadwayBoundsForTrips(currentSched.tripsPerDay, activeSchedRoute.serviceType);
          const clampedHw = Math.max(hwBounds.min, Math.min(hwBounds.max, currentSched.headwayMin));
          const hwH = Math.floor(clampedHw / 60);
          const hwM = clampedHw % 60;
          const hwLabel =
            currentSched.tripsPerDay <= 1
              ? 'Tunggal'
              : hwH > 0 && hwM > 0
                ? `${hwH}j ${hwM}m`
                : hwH > 0
                  ? `${hwH} jam`
                  : `${hwM} mnt`;
          return (
            <div
              className={isStep4 && schedule.schedRedStep === 5 ? 'tutorial-red-box' : undefined}
              style={{ padding: '10px 12px', borderRadius: 16, background: 'var(--surface-alt)' }}
            >
              {isStep4 && schedule.schedRedStep === 5 && (
                <div className="u-row u-between u-gap-4 u-mb-4 u-wrap">
                  <span className="tutorial-red-tag">5. Headway → Nilai A</span>
                  <button
                    type="button"
                    className="game-btn u-fs-9"
                    style={{ padding: '1px 6px' }}
                    onClick={() => {
                      sfx.click();
                      setTab('routes');
                    }}
                  >
                    Tarif →
                  </button>
                </div>
              )}
              <div className="u-flex u-between u-fs-11">
                <strong>Headway</strong>
                <span className="mono u-fw-600">{hwLabel}</span>
              </div>
              <input
                type="range"
                className="game-slider"
                min={hwBounds.min}
                max={hwBounds.max}
                step={isComm ? 5 : 15}
                disabled={currentSched.tripsPerDay <= 1}
                value={clampedHw}
                onChange={(e) => {
                  sfx.sliderTick();
                  const nextHw = Number(e.target.value);
                  const nextDraft = {
                    ...currentSched,
                    customTripBlocks: undefined,
                    headwayMin: nextHw,
                  };
                  schedule.setDraftSched(nextDraft);
                  if (isStep4 && schedule.schedRedStep === 5) {
                    const nextChecks = getGapekaTutorialChecks(
                      game,
                      activeSchedRoute,
                      nextDraft,
                      currentStops,
                    );
                    if (nextChecks.allMet) schedule.setSchedRedStep(6);
                  }
                }}
              />
            </div>
          );
        })()}
      </div>
    </div>
  );
}
