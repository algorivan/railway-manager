import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  ChevronDown,
  Copy,
  Eye,
  Palette,
  Pencil,
  Repeat,
  UtensilsCrossed,
  X,
  Zap,
} from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { computeTrainDiningSummary } from '../../sim/diningCatalog';
import { computeConsistMetrics } from '../../sim/economy';
import { computeTrainLiveTelemetry, getSignalHoldLabel, getTrainAssignedRouteIds } from '../../sim/engine';
import type { GameState, Trainset } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { FleetMaintenanceDetail } from '../FleetMaintenanceDetail';
import { IdleDutyPicker } from '../IdleDutyPicker';
import { ConsistCarousel } from './ConsistCarousel';
import { type TrainsetEditDraft, TrainsetEditor } from './TrainsetEditor';
import { TrainGauge } from './TrainGauge';
import { TrainDuplicateBar } from './TrainDuplicateBar';
import { OnboardLoadCard } from './OnboardLoadCard';
import { TrainControlHub } from './TrainControlHub';
import { SignalAspectCard } from './SignalAspectCard';

function formatElapsed(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h} j ${m} mnt` : `${m} mnt`;
}

export function TrainDetails({ game, train }: { game: GameState; train: Trainset }) {
  const isFollowing = useGameStore((s) => s.followTrainId === train.id);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const openDiningHub = useGameStore((s) => s.openDiningHub);
  const openLiveryStudio = useGameStore((s) => s.openLiveryStudio);
  const [editDraft, setEditDraft] = useState<TrainsetEditDraft | null>(null);
  const [showDuplicateBar, setShowDuplicateBar] = useState(false);
  const [dupQty, setDupQty] = useState(1);
  const [showIdleDuty, setShowIdleDuty] = useState(false);
  const telemetry = useMemo(() => computeTrainLiveTelemetry(game, train), [game, train]);
  const carriageSig = train.carriageSpecIds.join(',');
  const seats = useMemo(
    () => computeConsistMetrics(train.locoSpecId, train.carriageSpecIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [train.locoSpecId, carriageSig],
  );
  if (!telemetry) return null;

  const showEditor = editDraft !== null;
  const previewTrain: Trainset = editDraft
    ? {
        ...train,
        name: editDraft.name.trim() || train.name,
        livery: editDraft.livery,
        locoSpecId: editDraft.locoSpecId,
        carriageSpecIds: editDraft.carriageSpecIds,
      }
    : train;

  const stops = telemetry.stops.filter((stop) => stop.isStop);
  const origin = stops[0];
  const destination = stops.at(-1);
  const { elapsedTripMin, onboardFuelPct } = telemetry;
  const progress = telemetry.overallProgressPct / 100;
  const isStationIdle = train.status === 'waiting_schedule' || train.status === 'turnaround';
  const idleWaitMin = isStationIdle ? Math.max(0, Math.round(train.timerSimSec / 60)) : 0;
  const rosteredCount = getTrainAssignedRouteIds(train).filter((rid) => Boolean(game.routes[rid])).length;

  const toggleEditor = () => {
    sfx.click();
    if (showEditor) {
      setEditDraft(null);
    } else {
      setEditDraft({
        name: train.name,
        livery: train.livery,
        locoSpecId: train.locoSpecId,
        carriageSpecIds: [...train.carriageSpecIds],
      });
    }
  };

  const moveDraftCarriage = (idx: number, delta: -1 | 1) => {
    if (!editDraft) return;
    const target = idx + delta;
    if (target < 0 || target >= editDraft.carriageSpecIds.length) return;
    sfx.click();
    const next = [...editDraft.carriageSpecIds];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setEditDraft({ ...editDraft, carriageSpecIds: next });
  };

  const removeDraftCarriage = (idx: number) => {
    if (!editDraft) return;
    sfx.click();
    setEditDraft({
      ...editDraft,
      carriageSpecIds: editDraft.carriageSpecIds.filter((_, i) => i !== idx),
    });
  };

  return (
    <aside
      className={`train-side-drawer${showEditor ? ' is-editing' : ''}`}
      aria-label={`Detail kereta ${train.name}`}
    >
      <section className="tsd-identity" aria-label="Identitas dan relasi">
        <div className="tsd-identity-top">
          <div className="tsd-identity-name">
            <h2>{origin ? telemetry.routeName : 'Belum ada relasi'}</h2>
            {(!origin || telemetry.routeName !== previewTrain.name) && <p>{previewTrain.name}</p>}
          </div>
          <div className="tsd-actions">
            <button
              className={`game-btn${isFollowing ? ' primary' : ''}`}
              type="button"
              aria-label="Ikuti kereta"
              aria-pressed={isFollowing}
              title={isFollowing ? 'Lepas ikuti kereta' : 'Ikuti kereta'}
              onClick={() => {
                sfx.click();
                setFollowTrainId(isFollowing ? null : train.id);
              }}
            >
              <Eye size={14} />
            </button>
            <button
              className={`game-btn${showEditor ? ' primary' : ''}`}
              type="button"
              aria-label="Edit trainset"
              title="Edit nama & rangkaian"
              aria-expanded={showEditor}
              aria-controls="tsd-editor"
              onClick={toggleEditor}
            >
              <Pencil size={13} />
            </button>
            <button
              className="game-btn"
              type="button"
              aria-label="Livery kereta"
              title="Buat atau pasang livery"
              onClick={() => {
                sfx.click();
                openLiveryStudio(train.id);
              }}
            >
              <Palette size={13} />
            </button>
            <button
              className={`game-btn${showDuplicateBar ? ' primary' : ''}`}
              type="button"
              aria-label="Duplikat trainset"
              title="Duplikat rangkaian trainset"
              aria-expanded={showDuplicateBar}
              onClick={() => {
                sfx.click();
                setShowDuplicateBar((v) => !v);
                setDupQty(1);
              }}
            >
              <Copy size={13} />
            </button>
            <button
              className="panel-close light-bg"
              type="button"
              aria-label="Tutup detail kereta"
              onClick={() => {
                sfx.click();
                setSelectedTrainId(null);
              }}
            >
              <X size={15} />
            </button>
          </div>
        </div>
        {showDuplicateBar && (
          <TrainDuplicateBar
            game={game}
            train={train}
            setShowDuplicateBar={setShowDuplicateBar}
            dupQty={dupQty}
            setDupQty={setDupQty}
          />
        )}
        <ConsistCarousel
          train={previewTrain}
          editMode={showEditor}
          onMoveCarriage={moveDraftCarriage}
          onRemoveCarriage={removeDraftCarriage}
        />
        {showEditor && editDraft && (
          <TrainsetEditor
            game={game}
            train={train}
            draft={editDraft}
            onChangeDraft={setEditDraft}
            onClose={() => setEditDraft(null)}
            showInlineVisualConsist={false}
          />
        )}
      </section>

      {origin && (
        <section className="tsd-endpoints" aria-label="Stasiun awal dan akhir">
          <div>
            <strong className="mono">{origin?.code ?? '-'}</strong>
            {origin && <span>{origin.name}</span>}
          </div>
          <div className="tsd-route-bridge" aria-hidden="true">
            <span className="tsd-route-dots">
              <ArrowRight size={14} />
            </span>
            {elapsedTripMin > 0 && (
              <span className="tsd-route-duration">{formatElapsed(elapsedTripMin)}</span>
            )}
          </div>
          <div>
            <strong className="mono">{destination?.code ?? '-'}</strong>
            {destination && <span>{destination.name}</span>}
          </div>
        </section>
      )}

      <section className="tsd-journey" aria-label="Informasi perjalanan">
        <dl className="tsd-times">
          <div className="tsd-time-cell">
            <dt title="Jadwal keberangkatan GAPEKA">Keberangkatan</dt>
            <dd className="mono">{origin ? telemetry.scheduledDepartureHHMM : '-'}</dd>
          </div>
          <span className="tsd-time-spacer" aria-hidden="true" />
          <div className="tsd-time-cell">
            <dt title="Perkiraan tiba di tujuan (dan jadwal GAPEKA)">Kedatangan</dt>
            <dd className="mono">
              {origin ? telemetry.etaTerminusHHMM : '-'}
              {origin && telemetry.liveDelayMin >= 1 && (
                <small className="tsd-sched-ref">GAPEKA {telemetry.scheduledTerminusHHMM}</small>
              )}
            </dd>
          </div>
        </dl>

        {origin && telemetry.liveDelayMin >= 1 && (
          <div className="tsd-delay">
            <div className="tsd-delay-head">
              <span>Keterlambatan</span>
              <strong className="mono tsd-delay-mins">+{telemetry.liveDelayMin} mnt</strong>
            </div>
            <div className="tsd-delay-body">
              {telemetry.delayDiagnosis.causes.length > 0 ? (
                <div role="list" className="tsd-delay-causes" aria-label="Penyebab keterlambatan">
                  {telemetry.delayDiagnosis.causes.slice(0, 3).map((cause) => (
                    <div key={cause.category} role="listitem" className="tsd-delay-cause-item">
                      <span className="tsd-delay-cause-label">
                        {cause.label}
                        {cause.detail ? ` · ${cause.detail}` : ''}
                      </span>
                      <strong className="mono">+{cause.minutes} mnt</strong>
                    </div>
                  ))}
                </div>
              ) : (
                train.signalHoldReason && (
                  <span className="tsd-delay-single">{getSignalHoldLabel(train.signalHoldReason)}</span>
                )
              )}
            </div>
          </div>
        )}

        {train.activeShuntRun && (
          <div className="tsd-status-row">
            <span>Langsir</span>
            <strong className="mono u-c-sky-ink">
              {telemetry.trackConditionLabel} · {telemetry.effectiveSpeedKmh} km/j
            </strong>
          </div>
        )}

        {(train.status === 'running' || train.status === 'waiting_signal') &&
          train.routeId &&
          game.routes[train.routeId] && <SignalAspectCard game={game} train={train} />}

        <div className="tsd-progress">
          <div className="tsd-progress-label">
            <span>Progres</span>
            <strong className="mono">{origin ? formatElapsed(elapsedTripMin) : '-'}</strong>
          </div>
          <progress aria-label="Progres perjalanan" max={1} value={progress} />
        </div>

        <div className="tsd-gauge-row" aria-label="Telemetri kereta">
          <TrainGauge
            label="Speed"
            value={telemetry.effectiveSpeedKmh}
            max={telemetry.locoMaxSpeedKmh}
            unit="kmj"
          />
          {seats.isElectricEmu ? (
            <div
              className="ops-inset u-col u-flex-1 u-justify-center u-gap-4 u-p-10-12"
              style={{ background: 'var(--surface-tint-blue)' }}
            >
              <div className="u-row u-gap-5 u-fs-11 u-fw-600 u-c-cobalt">
                <Zap size={13} /> LAA 1500V DC
              </div>
              <div className="mono u-fs-12-5 u-fw-600 u-c-ink">
                SF{1 + train.carriageSpecIds.length} · Listrik
              </div>
            </div>
          ) : (
            <TrainGauge
              label="Fuel"
              value={telemetry.onboardFuelL}
              max={telemetry.onboardFuelMaxL}
              unit="L"
              warning={onboardFuelPct < 25}
            />
          )}
        </div>

        <OnboardLoadCard train={train} seats={seats} />

        {/* 3-row Maintenance Status + unified Kebersihan & Langsir container */}
        <FleetMaintenanceDetail game={game} train={train} showActions={false} layout="rows" showCleanliness />

        {/* Integrated Compact Manual Control Hub: Emplasemen/Pindah Jalur + Aksi PPKA + Ubah Perjalanan + Penanganan Gangguan/BLB */}
        <TrainControlHub game={game} train={train} />

        {seats.hasDining &&
          (() => {
            const diningSummary = computeTrainDiningSummary(game, train);
            const menuUsed = diningSummary.selectedIds.length;
            const menuCap = Math.max(1, diningSummary.capacity);
            const menuPct = Math.min(100, Math.round((menuUsed / menuCap) * 100));
            return (
              <div className="tsd-dining-strip">
                <div className="tsd-dining-strip-head">
                  <div className="tsd-dining-brand">
                    <span className="tsd-dining-icon-sq" aria-hidden="true">
                      <UtensilsCrossed size={12} />
                    </span>
                    <strong className="tsd-dining-title">{diningSummary.activePresetName}</strong>
                  </div>
                  <button
                    type="button"
                    className="game-btn primary u-fs-10-5"
                    style={{ padding: '5px 12px' }}
                    onClick={() => {
                      sfx.click();
                      openDiningHub();
                    }}
                  >
                    Restorasi
                  </button>
                </div>
                <div className="tsd-pax-bar-row tsd-dining-bar-row">
                  <span className="tsd-pax-bar-label mono">MENU</span>
                  <div className="tsd-occ-bar-track" aria-hidden="true">
                    <div className="tsd-occ-bar-fill" style={{ width: `${menuPct}%` }} />
                  </div>
                  <span className="tsd-pax-bar-count mono">
                    {menuUsed}/{diningSummary.capacity}
                  </span>
                </div>
              </div>
            );
          })()}

        {train.routeId && (
          <div className="ops-line tsd-idle-cta-row">
            {isStationIdle && idleWaitMin >= 15 && (
              <span className="tsd-idle-wait-badge">
                Idle {formatElapsed(idleWaitMin)} ·{' '}
                {game.stations[train.lastStationId]?.code ?? train.lastStationId}
              </span>
            )}
            <button
              type="button"
              className={`game-btn${showIdleDuty || (isStationIdle && idleWaitMin >= 60) ? ' primary' : ''}`}
              style={{ flex: 1, padding: '7px 12px', fontSize: 11.5 }}
              aria-expanded={showIdleDuty}
              onClick={() => {
                sfx.click();
                setShowIdleDuty((v) => !v);
              }}
            >
              <Repeat size={12} />
              Rotasi Idle{rosteredCount > 1 ? ` (${rosteredCount})` : ''}
            </button>
          </div>
        )}

        {showIdleDuty && train.routeId && (
          <IdleDutyPicker game={game} train={train} onAfterCreateRoute={() => setSelectedTrainId(null)} />
        )}

        {stops.length > 0 && (
          <details className="tsd-schedule">
            <summary>
              <CalendarClock size={14} aria-hidden="true" />
              Jadwal pemberhentian
              {telemetry.liveDelayMin >= 1 && (
                <span className="tsd-schedule-delay-pill mono">+{telemetry.liveDelayMin}m</span>
              )}
              <ChevronDown size={14} aria-hidden="true" />
            </summary>
            <ol>
              {stops.map((stop, idx) => {
                const isIntermediate = idx > 0 && idx < stops.length - 1;
                return (
                  <li key={`${stop.stationId}_${idx}`} className={stop.state}>
                    <strong className="mono">{stop.code}</strong>
                    <div className="tsd-stop-info">
                      <span className="tsd-stop-name">{stop.name}</span>
                      {isIntermediate && (
                        <span className="tsd-stop-dwell mono">
                          Berhenti {stop.dwellMin}m{stop.dwellReason ? ` · ${stop.dwellReason}` : ''}
                        </span>
                      )}
                    </div>
                    <div className="tsd-stop-times mono">
                      <span>
                        {stop.scheduledHHMM}
                        {stop.scheduledDepartureHHMM ? `→${stop.scheduledDepartureHHMM}` : ''}
                      </span>
                      {stop.estimatedHHMM && (stop.delayMin ?? 0) >= 1 && (
                        <small className="tsd-stop-eta-late">
                          Est. {stop.estimatedHHMM} (+{stop.delayMin}m)
                        </small>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </details>
        )}
      </section>
    </aside>
  );
}
