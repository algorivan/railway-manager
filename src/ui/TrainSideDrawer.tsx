import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  ChevronDown,
  Eye,
  Fuel,
  Gauge,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Settings2,
  Users,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { computeConsistMetrics } from '../sim/economy';
import {
  computeTrainLiveTelemetry,
  estimateRescueDispatch,
  getDoubleTrackUpgradeCost,
  evaluateTrainMaintenance,
  formatMaintenanceRemaining,
  getDepotInventory,
  getMaintenanceTierSpec,
  getRouteDepartureTimeSlots,
  getRouteStopStationIds,
  getStationPlatformCount,
  getStationPlatformOccupancy,
  getTrainAssignedRouteIds,
  getTrainsetEditCostBreakdown,
  stationSupportsDepotStabling,
} from '../sim/engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../sim/javaData';
import { sortRoutesNewestFirst } from '../sim/opsSystems';
import type { GameState, LiveryStyle, Trainset } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { formatRupiahCompact } from './format';
import { InfoGuideButton } from './GuidebookPanel';
import { IdleDutyPicker } from './IdleDutyPicker';
import { RealTrainUnitSvg } from './RealTrainUnitSvg';
import { SearchableSelect } from './SearchableSelect';
import {
  draftSelectDispatchMode,
  draftSelectRoute,
  draftSelectSlot,
  evaluateTrainAssignDraft,
  getLiveTrainAssignState,
  type TrainAssignDraft,
} from './trainAssignDraft';

function formatElapsed(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h} j ${m} mnt` : `${m} mnt`;
}

function ConsistCarousel({ train }: { train: Trainset }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const consistRef = useRef<HTMLDivElement>(null);
  const [overflowPx, setOverflowPx] = useState(0);
  const [isPaused, setPaused] = useState(false);
  const isOverflowing = overflowPx > 0;

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const consist = consistRef.current;
    if (!viewport || !consist) return;

    const measure = () => setOverflowPx(Math.max(0, consist.offsetWidth - viewport.clientWidth));
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(consist);
    return () => observer.disconnect();
  }, []);

  const cars = (
    <>
      {train.carriageSpecIds.map((specId, idx) => (
        <RealTrainUnitSvg
          key={idx}
          kind="coach"
          specId={specId}
          livery={train.livery}
          title={CARRIAGE_CATALOG[specId]?.name ?? specId}
          compact
          hideBadge
        />
      )).reverse()}
      <RealTrainUnitSvg
        kind="loco"
        specId={train.locoSpecId}
        livery={train.livery}
        title={LOCO_CATALOG[train.locoSpecId]?.name ?? train.locoSpecId}
        compact
        hideBadge
      />
    </>
  );

  return (
    <div className="tsd-carousel">
      <div className="tsd-carousel-viewport" ref={viewportRef}>
        <div
          className={`tsd-carousel-track${isOverflowing ? ' running' : ''}${isPaused ? ' paused' : ''}`}
          style={{
            '--tsd-carousel-offset': `-${overflowPx}px`,
            animationDuration: `${Math.max(8, (train.carriageSpecIds.length + 1) * 2)}s`,
          } as CSSProperties}
        >
          <div className="tsd-carousel-consist" ref={consistRef}>{cars}</div>
          {isOverflowing && <div className="tsd-carousel-consist copy" aria-hidden="true">{cars}</div>}
        </div>
      </div>
      {isOverflowing && (
        <button
          className="game-btn tsd-carousel-toggle"
          type="button"
          aria-label={isPaused ? 'Putar rangkaian' : 'Jeda rangkaian'}
          onClick={() => setPaused(!isPaused)}
        >
          {isPaused ? <Play size={11} /> : <Pause size={11} />}
        </button>
      )}
    </div>
  );
}

function TrainControls({ game, train }: { game: GameState; train: Trainset }) {
  const renameTrainset = useGameStore((s) => s.renameTrainset);
  const assignTrainsetToRoute = useGameStore((s) => s.assignTrainsetToRoute);
  const setTrainsetDispatchMode = useGameStore((s) => s.setTrainsetDispatchMode);
  const sendToMaintenance = useGameStore((s) => s.sendToMaintenance);
  const repairBreakdown = useGameStore((s) => s.repairBreakdown);
  const executePendingTransitionNow = useGameStore((s) => s.executePendingTransitionNow);
  const cancelPendingTransition = useGameStore((s) => s.cancelPendingTransition);
  const upgradeSegmentDoubleTrack = useGameStore((s) => s.upgradeSegmentDoubleTrack);
  const [draftName, setDraftName] = useState(train.name);
  const [assignDraft, setAssignDraft] = useState<TrainAssignDraft | null>(null);
  const [manualStopId, setManualStopId] = useState('');

  const currentRoute = train.routeId ? game.routes[train.routeId] : undefined;
  const isActiveOnLine = currentRoute &&
    train.status !== 'parked' && train.status !== 'maintenance' && train.status !== 'breakdown';
  const liveAssign = getLiveTrainAssignState(train);
  const effectiveRouteId =
    assignDraft && assignDraft.trainId === train.id ? assignDraft.routeId : liveAssign.routeId;
  const slots = effectiveRouteId ? getRouteDepartureTimeSlots(game, effectiveRouteId, train.id) : [];
  const evalDraft = evaluateTrainAssignDraft(
    train,
    assignDraft,
    slots,
    effectiveRouteId ? game.routes[effectiveRouteId]?.name : undefined
  );
  const stopIds = isActiveOnLine ? getRouteStopStationIds(currentRoute) : [];
  const stopId = stopIds.includes(manualStopId) ? manualStopId : undefined;
  const mode = stopId ? 'manual' : 'auto';
  const pending = train.pendingTransition;
  const blockedSegment = train.signalHoldReason === 'crossing' && train.signalBlockedSegId
    ? game.segments[train.signalBlockedSegId]
    : undefined;

  const applyAssignDraft = () => {
    if (!evalDraft.canApprove) return;
    const plan = evalDraft.applyPlan;
    if (plan.shouldSetDispatchMode) {
      setTrainsetDispatchMode(train.id, plan.dispatchMode, plan.pinnedSlotIds);
    }
    if (plan.shouldAssignRoute) {
      assignTrainsetToRoute(train.id, plan.routeId, plan.slotSelection, mode, stopId);
    }
    setAssignDraft(null);
  };

  return (
    <div className="tsd-controls" id="tsd-controls">
      <form
        className="tsd-control-row"
        onSubmit={(e) => {
          e.preventDefault();
          renameTrainset(train.id, draftName);
        }}
      >
        <input
          className="game-input"
          aria-label="Nama trainset"
          value={draftName}
          maxLength={42}
          onChange={(e) => setDraftName(e.target.value)}
        />
        <button className="game-btn" type="submit">Simpan nama</button>
      </form>

      {pending && (
        <>
          <strong>{pending.summary}</strong>
          <div className="tsd-control-row">
            {!pending.parking && (train.status === 'parked' || (
              train.status !== 'running' && train.status !== 'waiting_signal' &&
              train.lastStationId === pending.targetStationId
            )) && (
              <button className="game-btn primary" type="button" onClick={() => executePendingTransitionNow(train.id)}>
                Jalankan sekarang
              </button>
            )}
            <button className="game-btn" type="button" onClick={() => cancelPendingTransition(train.id)}>
              Batalkan jadwal
            </button>
          </div>
        </>
      )}

      {stopIds.length > 0 && (
        <div>
          <div className="tsd-control-label">Stasiun transisi</div>
          <SearchableSelect
            value={stopId ?? ''}
            searchPlaceholder="Cari stasiun pemberhentian"
            options={[
              { value: '', label: 'Otomatis' },
              ...stopIds.map((id) => ({
                value: id,
                label: `${game.stations[id]?.name ?? id} (${game.stations[id]?.code ?? id})`,
              })),
            ]}
            onChange={setManualStopId}
          />
        </div>
      )}

      <div>
        <div className="tsd-control-label">Relasi tujuan</div>
        <SearchableSelect
          value={evalDraft.effectiveRouteId}
          searchPlaceholder="Cari relasi tujuan"
          options={[
            { value: '', label: 'Parkir di depo' },
            ...sortRoutesNewestFirst(game.routes).map((route) => ({ value: route.id, label: route.name })),
          ]}
          onChange={(id) => {
            sfx.click();
            setAssignDraft(draftSelectRoute(train, id));
          }}
        />
      </div>

      {slots.length > 0 && (() => {
        const dispatchMode = evalDraft.effectiveDispatchMode;
        const pinnedSet = new Set(evalDraft.effectivePinnedSlotIds);
        return (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <span className="tsd-control-label" style={{ marginBottom: 0 }}>Slot keberangkatan</span>
              <span style={{ display: 'flex', gap: 3 }}>
                <button
                  className={`game-btn${dispatchMode === 'auto_pool' ? ' primary' : ''}`}
                  type="button"
                  style={{ padding: '1px 5px', fontSize: 9 }}
                  onClick={() => {
                    sfx.click();
                    setAssignDraft((prev) => draftSelectDispatchMode(train, prev, 'auto_pool'));
                  }}
                >
                  Auto
                </button>
                <button
                  className={`game-btn${dispatchMode === 'pinned_slot' ? ' primary' : ''}`}
                  type="button"
                  style={{ padding: '1px 5px', fontSize: 9 }}
                  onClick={() => {
                    sfx.click();
                    setAssignDraft((prev) => draftSelectDispatchMode(train, prev, 'pinned_slot'));
                  }}
                >
                  Pin
                </button>
              </span>
            </div>
            <div className="tsd-slot-grid">
              {slots.map((slot) => {
                const isLiveSlot =
                  evalDraft.live.routeId === evalDraft.effectiveRouteId &&
                  evalDraft.live.slotId === slot.slotId;
                const isDraftChosen = evalDraft.effectiveSlotId === slot.slotId;
                const isPinned = dispatchMode === 'pinned_slot' && pinnedSet.has(slot.slotId);
                const selected = dispatchMode === 'pinned_slot' ? isPinned : isDraftChosen;
                return (
                  <button
                    key={slot.slotId}
                    className={`game-btn${selected ? ' primary' : ''}`}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      sfx.click();
                      setAssignDraft((prev) => draftSelectSlot(train, prev, slot.slotId));
                    }}
                  >
                    <strong className="mono">{slot.departureHHMM}</strong>
                    <span>
                      {isPinned
                        ? 'Pin'
                        : isDraftChosen && evalDraft.hasChanges && !isLiveSlot
                          ? 'Pilihan'
                          : isLiveSlot
                            ? 'Aktif'
                            : slot.isAvailable
                              ? 'Kosong'
                              : 'Terisi'}
                    </span>
                    <span className="mono">{slot.originCode} → {slot.destCode}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {evalDraft.hasChanges && (
        <div
          style={{
            padding: '6px 8px',
            background: 'var(--cobalt-soft)',
            border: '1.5px solid var(--cobalt)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <span
            className="mono"
            style={{
              fontSize: 10,
              fontWeight: 800,
              color: evalDraft.needsPinSelection ? 'var(--vermilion)' : 'var(--cobalt)',
            }}
          >
            {evalDraft.summaryLabel}
          </span>
          <div className="tsd-control-row">
            <button
              className="game-btn"
              type="button"
              onClick={() => {
                sfx.click();
                setAssignDraft(null);
              }}
            >
              Batal
            </button>
            <button
              className="game-btn success"
              type="button"
              disabled={!evalDraft.canApprove}
              onClick={applyAssignDraft}
            >
              <Check size={11} /> Setujui
            </button>
          </div>
        </div>
      )}

      <div className="tsd-control-row">
        {train.status === 'breakdown' ? (
          <button
            className="game-btn danger"
            type="button"
            disabled={game.cash < train.breakdownFixCost}
            onClick={() => repairBreakdown(train.id)}
          >
            Perbaiki ({formatRupiahCompact(train.breakdownFixCost)})
          </button>
        ) : (
          (() => {
            const mEval = evaluateTrainMaintenance(train, game.simTimeSec);
            const recKind = mEval.recommendedKind;
            const recSpec = recKind ? getMaintenanceTierSpec(recKind, train.locoSpecId) : null;
            return (
              <button
                className={`game-btn${mEval.isOverdue ? ' danger' : mEval.isDueOrOverdue ? ' primary' : ''}`}
                type="button"
                disabled={train.status === 'maintenance' || !recKind}
                onClick={() => recKind && sendToMaintenance(train.id, mode, stopId, recKind)}
              >
                {!recSpec
                  ? 'Maintenance Prima'
                  : isActiveOnLine
                    ? `Jadwalkan ${recSpec.shortLabel}`
                    : `${recSpec.shortLabel} (${formatRupiahCompact(recSpec.costRp)})`}
              </button>
            );
          })()
        )}
        {blockedSegment && !blockedSegment.isDoubleTrack && blockedSegment.doubleTrackCost > 0 && (
          <button
            className="game-btn"
            type="button"
            disabled={game.cash < getDoubleTrackUpgradeCost(game, blockedSegment)}
            onClick={() => upgradeSegmentDoubleTrack(blockedSegment.id)}
          >
            Jalur ganda ({formatRupiahCompact(getDoubleTrackUpgradeCost(game, blockedSegment))})
          </button>
        )}
      </div>
    </div>
  );
}

export interface TrainsetEditDraft {
  name: string;
  livery: LiveryStyle;
  locoSpecId: string;
  carriageSpecIds: string[];
}

const LIVERY_PILLS: Array<{ id: LiveryStyle; label: string }> = [
  { id: 'modern', label: 'Modern' },
  { id: 'stainless', label: 'Stainless' },
  { id: 'vintage', label: 'Heritage' },
];

export function TrainsetEditor({
  game,
  train,
  draft,
  onChangeDraft,
  onClose,
}: {
  game: GameState;
  train: Trainset;
  draft: TrainsetEditDraft;
  onChangeDraft: (next: TrainsetEditDraft) => void;
  onClose: () => void;
}) {
  const updateTrainset = useGameStore((s) => s.updateTrainset);
  const inv = getDepotInventory(game);
  const locoList = Object.values(LOCO_CATALOG);
  const carriageList = Object.values(CARRIAGE_CATALOG);

  const metrics = computeConsistMetrics(draft.locoSpecId, draft.carriageSpecIds);
  const costInfo = getTrainsetEditCostBreakdown(
    game,
    train.id,
    draft.locoSpecId,
    draft.carriageSpecIds
  );

  // Remaining free stock for each carriage spec if we were to add 1 more
  const freeCarriageStock = (specId: string) => {
    const ownedInOriginal = train.carriageSpecIds.filter((c) => c === specId).length;
    const inDepot = inv.carriages[specId] ?? 0;
    const usedInDraft = draft.carriageSpecIds.filter((c) => c === specId).length;
    return Math.max(0, ownedInOriginal + inDepot - usedInDraft);
  };

  const trimmedName = draft.name.trim().slice(0, 42);
  const sameCarriages =
    draft.carriageSpecIds.length === train.carriageSpecIds.length &&
    draft.carriageSpecIds.every((cid, idx) => cid === train.carriageSpecIds[idx]);
  const hasChanges =
    (trimmedName.length > 0 && trimmedName !== train.name) ||
    draft.livery !== train.livery ||
    draft.locoSpecId !== train.locoSpecId ||
    !sameCarriages;

  const cashShort = game.cash < costInfo.cashCost;
  const canSave = hasChanges && trimmedName.length > 0 && metrics.isValid && !cashShort;

  const moveCarriage = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= draft.carriageSpecIds.length) return;
    sfx.click();
    const next = [...draft.carriageSpecIds];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onChangeDraft({ ...draft, carriageSpecIds: next });
  };

  const removeCarriage = (idx: number) => {
    sfx.click();
    onChangeDraft({
      ...draft,
      carriageSpecIds: draft.carriageSpecIds.filter((_, i) => i !== idx),
    });
  };

  const addCarriage = (specId: string) => {
    const spec = CARRIAGE_CATALOG[specId];
    if (!spec) return;
    if (
      draft.carriageSpecIds.length >= metrics.maxCarriages ||
      metrics.totalWeightTons + spec.weightTons > metrics.maxWeightTons
    ) {
      return;
    }
    sfx.click();
    onChangeDraft({
      ...draft,
      carriageSpecIds: [...draft.carriageSpecIds, specId],
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    updateTrainset(train.id, {
      name: trimmedName,
      livery: draft.livery,
      locoSpecId: draft.locoSpecId,
      carriageSpecIds: draft.carriageSpecIds,
    });
    onClose();
  };

  return (
    <form className="tsd-editor" id="tsd-editor" onSubmit={handleSubmit}>
      <div>
        <div className="tsd-control-label">Nama trainset</div>
        <input
          className="game-input"
          aria-label="Edit nama trainset"
          value={draft.name}
          maxLength={42}
          onChange={(e) => onChangeDraft({ ...draft, name: e.target.value })}
        />
      </div>

      <div>
        <div className="tsd-control-label">Corak rangkaian</div>
        <div className="tsd-editor-grid-3">
          {LIVERY_PILLS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`game-btn${draft.livery === opt.id ? ' primary' : ''}`}
              aria-pressed={draft.livery === opt.id}
              onClick={() => {
                sfx.click();
                onChangeDraft({ ...draft, livery: opt.id });
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="tsd-control-label">Lokomotif</div>
        <div className="tsd-editor-grid-3">
          {locoList.map((loco) => {
            const isSelected = draft.locoSpecId === loco.id;
            const isOwn = train.locoSpecId === loco.id;
            const depotQty = inv.locomotives[loco.id] ?? 0;
            const subLabel = isOwn
              ? 'Aktif'
              : depotQty > 0
                ? `Depo ×${depotQty}`
                : formatRupiahCompact(loco.purchasePrice);
            return (
              <button
                key={loco.id}
                type="button"
                className={`game-btn tsd-editor-unit-btn${isSelected ? ' primary' : ''}`}
                aria-pressed={isSelected}
                onClick={() => {
                  sfx.click();
                  onChangeDraft({ ...draft, locoSpecId: loco.id });
                }}
              >
                <strong className="mono">{loco.code}</strong>
                <span className="mono">{subLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="tsd-editor-row-head">
          <span className="tsd-control-label" style={{ marginBottom: 0 }}>
            Susunan gerbong
          </span>
          <span className="mono tsd-editor-cap">
            {draft.carriageSpecIds.length}/{metrics.maxCarriages} · {metrics.totalWeightTons}/{metrics.maxWeightTons}t
          </span>
        </div>
        {draft.carriageSpecIds.length === 0 ? (
          <div className="tsd-editor-empty">Belum ada gerbong / tambahkan di bawah.</div>
        ) : (
          <div className="tsd-editor-consist-list">
            {draft.carriageSpecIds.map((cid, idx) => {
              const spec = CARRIAGE_CATALOG[cid];
              return (
                <div key={`${cid}_${idx}`} className="tsd-editor-car-chip">
                  <span className="mono tsd-editor-car-code">
                    #{idx + 1} {spec?.code ?? cid}
                  </span>
                  <div className="tsd-editor-car-actions">
                    <button
                      type="button"
                      className="tsd-mini-icon-btn"
                      aria-label={`Geser ${spec?.code ?? cid} ke depan`}
                      title="Geser mendekati lokomotif"
                      disabled={idx === 0}
                      onClick={() => moveCarriage(idx, -1)}
                    >
                      <ArrowRight size={10} />
                    </button>
                    <button
                      type="button"
                      className="tsd-mini-icon-btn"
                      aria-label={`Geser ${spec?.code ?? cid} ke belakang`}
                      title="Geser ke arah ekor"
                      disabled={idx === draft.carriageSpecIds.length - 1}
                      onClick={() => moveCarriage(idx, 1)}
                    >
                      <ArrowLeft size={10} />
                    </button>
                    <button
                      type="button"
                      className="tsd-mini-icon-btn danger"
                      aria-label={`Lepas ${spec?.code ?? cid}`}
                      title="Lepas ke Gudang Depo"
                      onClick={() => removeCarriage(idx)}
                    >
                      <X size={10} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <div className="tsd-control-label">Tambah gerbong</div>
        <div className="tsd-editor-grid-3">
          {carriageList.map((spec) => {
            const freeQty = freeCarriageStock(spec.id);
            const canFit =
              draft.carriageSpecIds.length < metrics.maxCarriages &&
              metrics.totalWeightTons + spec.weightTons <= metrics.maxWeightTons;
            return (
              <button
                key={spec.id}
                type="button"
                className={`game-btn tsd-editor-unit-btn${freeQty > 0 ? ' success' : ''}`}
                disabled={!canFit}
                title={
                  canFit
                    ? `${spec.name}${freeQty > 0 ? ` (Gratis · stok ${freeQty})` : ` (${formatRupiahCompact(spec.purchasePrice)})`}`
                    : 'Kapasitas tarik / berat penuh'
                }
                onClick={() => addCarriage(spec.id)}
              >
                <strong className="mono">
                  <Plus size={9} /> {spec.code}
                </strong>
                <span className="mono">
                  {freeQty > 0 ? `Stok ×${freeQty}` : formatRupiahCompact(spec.purchasePrice)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="tsd-editor-summary">
        <div className="mono tsd-editor-stats">
          {metrics.totalSeats} kursi · {metrics.maxSpeedKmh} km/j ·{' '}
          {metrics.netPowerKw >= 0 ? `+${metrics.netPowerKw}` : metrics.netPowerKw}kW
        </div>
        {!metrics.isValid ? (
          <div className="tsd-editor-warn">{metrics.warnings[0]}</div>
        ) : cashShort ? (
          <div className="tsd-editor-warn">
            Kas kurang ({formatRupiahCompact(costInfo.cashCost)})
          </div>
        ) : (
          <div className="mono tsd-editor-cost">
            {costInfo.cashCost > 0
              ? `Biaya ${formatRupiahCompact(costInfo.cashCost)}`
              : 'Gratis (pakai stok/susun ulang)'}
            {costInfo.usedFromDepotCount > 0 ? ` · Depo -${costInfo.usedFromDepotCount}` : ''}
            {costInfo.returnedToDepotCount > 0 ? ` · Depo +${costInfo.returnedToDepotCount}` : ''}
          </div>
        )}
      </div>

      <div className="tsd-control-row">
        <button
          type="button"
          className="game-btn"
          style={{ flex: 1 }}
          onClick={() => {
            sfx.click();
            onClose();
          }}
        >
          Batal
        </button>
        <button
          type="submit"
          className="game-btn primary"
          style={{ flex: 1 }}
          disabled={!canSave}
        >
          <Check size={11} /> Simpan
        </button>
      </div>
    </form>
  );
}

function TrainDetails({ game, train }: { game: GameState; train: Trainset }) {
  const isFollowing = useGameStore((s) => s.followTrainId === train.id);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const sendToMaintenance = useGameStore((s) => s.sendToMaintenance);
  const switchTrainPlatformTrack = useGameStore((s) => s.switchTrainPlatformTrack);
  const shuntTrainBetweenDepotAndPlatform = useGameStore((s) => s.shuntTrainBetweenDepotAndPlatform);
  const dispatchRescueUnit = useGameStore((s) => s.dispatchRescueUnit);
  const repairBreakdown = useGameStore((s) => s.repairBreakdown);
  const rerouteTrainAroundHazard = useGameStore((s) => s.rerouteTrainAroundHazard);
  const resolveStationBlbPassengers = useGameStore((s) => s.resolveStationBlbPassengers);
  const deployLocoToStationDepot = useGameStore((s) => s.deployLocoToStationDepot);
  const swapTrainsetLocoAtTerminus = useGameStore((s) => s.swapTrainsetLocoAtTerminus);
  const dispatchFloodLoco = useGameStore((s) => s.dispatchFloodLoco);
  const dispatchRescueToHazard = useGameStore((s) => s.dispatchRescueToHazard);
  const [showControls, setShowControls] = useState(false);
  const [editDraft, setEditDraft] = useState<TrainsetEditDraft | null>(null);
  const [showIdleDuty, setShowIdleDuty] = useState(false);
  const telemetry = computeTrainLiveTelemetry(game, train);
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
  const { economy, executive, luxury } = train.passengersOnboard;
  const passengers = economy + executive + luxury;
  const { totalSeats } = computeConsistMetrics(train.locoSpecId, train.carriageSpecIds);
  const { elapsedTripMin, etaTerminusMin, onboardFuelPct } = telemetry;
  const progress = elapsedTripMin > 0 ? elapsedTripMin / (elapsedTripMin + etaTerminusMin) : 0;
  const isStationIdle = train.status === 'waiting_schedule' || train.status === 'turnaround';
  const idleWaitMin = isStationIdle ? Math.max(0, Math.round(train.timerSimSec / 60)) : 0;
  const rosteredCount = getTrainAssignedRouteIds(train).filter((rid) => Boolean(game.routes[rid])).length;

  const toggleEditor = () => {
    sfx.click();
    if (showEditor) {
      setEditDraft(null);
    } else {
      setShowControls(false);
      setEditDraft({
        name: train.name,
        livery: train.livery,
        locoSpecId: train.locoSpecId,
        carriageSpecIds: [...train.carriageSpecIds],
      });
    }
  };

  return (
    <aside className="train-side-drawer" aria-label={`Detail kereta ${train.name}`}>
      <section className="tsd-identity" aria-label="Identitas dan relasi">
        <div className="tsd-identity-top">
          <div className="tsd-identity-name">
            <h2>{origin ? telemetry.routeName : 'Belum ada relasi'}</h2>
            <p>{previewTrain.name}</p>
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
              className={`game-btn${showControls ? ' primary' : ''}`}
              type="button"
              aria-label="Kelola kereta"
              title="Kelola kereta"
              aria-expanded={showControls}
              aria-controls="tsd-controls"
              onClick={() => {
                sfx.click();
                if (!showControls) setEditDraft(null);
                setShowControls(!showControls);
              }}
            >
              <Settings2 size={14} />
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
        <ConsistCarousel train={previewTrain} />
        {showEditor && editDraft && (
          <TrainsetEditor
            game={game}
            train={train}
            draft={editDraft}
            onChangeDraft={setEditDraft}
            onClose={() => setEditDraft(null)}
          />
        )}
        {showControls && <TrainControls game={game} train={train} />}
      </section>

      <section className="tsd-endpoints" aria-label="Stasiun awal dan akhir">
        <div>
          <strong className="mono">{origin?.code ?? '-'}</strong>
          {origin && <span>{origin.name}</span>}
        </div>
        <ArrowRight size={21} aria-hidden="true" />
        <div>
          <strong className="mono">{destination?.code ?? '-'}</strong>
          {destination && <span>{destination.name}</span>}
        </div>
      </section>

      <section className="tsd-journey" aria-label="Informasi perjalanan">
        <dl className="tsd-times">
          <div>
            <dt title="Jadwal keberangkatan">Keberangkatan</dt>
            <dd className="mono">{origin ? telemetry.scheduledDepartureHHMM : '-'}</dd>
          </div>
          <div>
            <dt title="Perkiraan kedatangan">Kedatangan</dt>
            <dd className="mono">{origin ? telemetry.etaTerminusHHMM : '-'}</dd>
          </div>
        </dl>

        <div className="tsd-progress">
          <div className="tsd-progress-label">
            <span>Progres</span>
            <strong className="mono">{origin ? formatElapsed(elapsedTripMin) : '-'}</strong>
          </div>
          <progress aria-label="Progres perjalanan" max={1} value={progress} />
        </div>

        <dl className="tsd-metrics">
          <div>
            <dt><Gauge size={12} /> Speed</dt>
            <dd className="mono">{telemetry.effectiveSpeedKmh} <small>km/jam</small></dd>
          </div>
          <div className={onboardFuelPct < 25 ? 'low-fuel' : undefined}>
            <dt><Fuel size={12} /> Fuel</dt>
            <dd className="mono" title={`${telemetry.onboardFuelL.toLocaleString('id-ID')} L`}>{onboardFuelPct}%</dd>
          </div>
          <div>
            <dt><Users size={12} /> Pax onboard</dt>
            <dd className="mono">{passengers.toLocaleString('id-ID')} <small>/ {totalSeats.toLocaleString('id-ID')}</small></dd>
          </div>
        </dl>

        {/* Real-Time Speedometer, Acceleration/Deceleration Phase & Active Track Speed Limit */}
        {origin && (
          <div className="tsd-speed-strip" aria-label="Telemetri kecepatan real-time">
            <div className="tsd-speed-strip-top">
              <span className={`tsd-motion-pill phase-${telemetry.motionPhase}`}>
                {telemetry.motionPhase === 'accelerating'
                  ? '▲ Akselerasi'
                  : telemetry.motionPhase === 'decelerating'
                    ? '▼ Deselerasi'
                    : telemetry.motionPhase === 'cruising'
                      ? '● Konstan'
                      : '■ Berhenti'}
              </span>
              <span className="mono tsd-limit-readout">
                Batas <strong>{telemetry.trackMaxSpeedKmh}</strong> km/j
                {telemetry.targetSpeedKmh > 0 && telemetry.targetSpeedKmh < telemetry.trackMaxSpeedKmh
                  ? ` · Target ${telemetry.targetSpeedKmh}`
                  : ''}
              </span>
            </div>
            <div className="tsd-speed-gauge">
              <div
                className={`tsd-speed-fill phase-${telemetry.motionPhase}`}
                style={{
                  width: `${Math.min(
                    100,
                    Math.round(
                      (telemetry.effectiveSpeedKmh / Math.max(10, telemetry.locoMaxSpeedKmh)) * 100
                    )
                  )}%`,
                }}
              />
              {telemetry.trackMaxSpeedKmh > 0 && telemetry.trackMaxSpeedKmh < telemetry.locoMaxSpeedKmh && (
                <span
                  className="tsd-speed-limit-mark"
                  style={{
                    left: `${Math.min(
                      98,
                      Math.round(
                        (telemetry.trackMaxSpeedKmh / Math.max(10, telemetry.locoMaxSpeedKmh)) * 100
                      )
                    )}%`,
                  }}
                  title={`Batas kecepatan jalur ${telemetry.trackMaxSpeedKmh} km/j`}
                />
              )}
            </div>
            <div className="tsd-speed-sub">
              <span>{telemetry.activeSpeedLimitLabel ?? telemetry.trackConditionLabel}</span>
              <span className="mono">Maks Loko {telemetry.locoMaxSpeedKmh} km/j</span>
            </div>
          </div>
        )}

        {/* Kebersihan & Jeda Langsir (Min. 3 jam/hari) + Guided Low-Wear Terminus Loco Swap */}
        {(() => {
          const restHours = Number(((train.dailyRestMin ?? 0) / 60).toFixed(1));
          const cleanPct = Math.round(train.cleanlinessPct ?? 96);
          const curRoute = train.routeId ? game.routes[train.routeId] : null;
          const terminusId = curRoute
            ? train.direction === 1
              ? curRoute.stationIds[curRoute.stationIds.length - 1]
              : curRoute.stationIds[0]
            : train.lastStationId;
          const terminusSt = game.stations[terminusId];
          const spareAtTerminus = Object.entries(game.stationLocoDepots?.[terminusId] ?? {}).find(
            ([, qty]) => qty > 0
          );
          const spareAtCurrent = Object.entries(game.stationLocoDepots?.[train.lastStationId] ?? {}).find(
            ([, qty]) => qty > 0
          );
          const readySpareLocoId = spareAtTerminus?.[0] ?? spareAtCurrent?.[0] ?? null;

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  padding: '5px 8px',
                  borderRadius: 10,
                  background: cleanPct < 75 ? 'var(--kai-orange-soft)' : 'var(--surface-alt)',
                  border: `1px solid ${cleanPct < 75 ? 'var(--kai-orange)' : 'var(--rule-soft)'}`,
                  fontSize: 10,
                }}
              >
                <span style={{ fontWeight: 700, color: 'var(--ink)' }}>
                  Kebersihan <strong className="mono">{cleanPct}%</strong>
                </span>
                <span className="mono" style={{ color: restHours >= 3 ? 'var(--emerald)' : 'var(--kai-orange)', fontWeight: 800 }}>
                  Langsir {restHours}j / 3j
                </span>
              </div>

              {(() => {
                const mEval = evaluateTrainMaintenance(train, game.simTimeSec);
                const rows = [
                  {
                    key: 'daily',
                    label: 'Habis Dinas',
                    detail: formatMaintenanceRemaining('daily', mEval),
                    ratio: mEval.daily.ratio,
                    urgency: mEval.daily.urgency,
                  },
                  {
                    key: 'periodic',
                    label: `Berkala ${mEval.periodic.kind}`,
                    detail: formatMaintenanceRemaining('periodic', mEval),
                    ratio: mEval.periodic.ratio,
                    urgency: mEval.periodic.urgency,
                  },
                  {
                    key: 'pa',
                    label: 'Overhaul PA',
                    detail: formatMaintenanceRemaining('pa', mEval),
                    ratio: mEval.pa.ratio,
                    urgency: mEval.pa.urgency,
                  },
                ];
                return (
                  <div
                    style={{
                      padding: '6px 8px',
                      borderRadius: 10,
                      background: 'var(--surface-alt)',
                      border: '1px solid var(--rule-soft)',
                      display: 'grid',
                      gap: 4,
                      fontSize: 9.5,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <strong style={{ color: 'var(--ink)' }}>Maintenance KAI</strong>
                        <InfoGuideButton topic="maintenance" />
                      </div>
                      <span
                        className="mono"
                        style={{
                          fontWeight: 800,
                          color: mEval.isOverdue
                            ? 'var(--vermilion)'
                            : mEval.isDueOrOverdue || mEval.overallUrgency === 'upcoming'
                              ? 'var(--amber)'
                              : 'var(--emerald)',
                        }}
                      >
                        {mEval.summaryLabel}
                      </span>
                    </div>
                    {rows.map((r) => {
                      const col =
                        r.urgency === 'critical' || r.urgency === 'overdue'
                          ? 'var(--vermilion)'
                          : r.urgency === 'due'
                            ? 'var(--kai-orange)'
                            : r.urgency === 'upcoming'
                              ? 'var(--amber)'
                              : 'var(--emerald)';
                      return (
                        <div key={r.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                          <span style={{ fontWeight: 700, color: 'var(--ink)' }}>{r.label}</span>
                          <span className="mono" style={{ color: r.urgency === 'ok' ? 'var(--muted)' : col, fontWeight: 700 }}>
                            {r.detail} ({Math.round(r.ratio * 100)}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Posisi Peron / Depo & Pindah Jalur Cepat */}
              {train.status !== 'running' &&
                train.status !== 'maintenance' &&
                train.status !== 'breakdown' &&
                game.stations[train.lastStationId] &&
                (() => {
                  const st = game.stations[train.lastStationId];
                  const platCount = getStationPlatformCount(st);
                  const occ = getStationPlatformOccupancy(game.trainsets, st.id, train.id);
                  const canDepot = stationSupportsDepotStabling(st);
                  const inDepot = train.stablingLocation === 'depot';
                  return (
                    <div
                      style={{
                        padding: '6px 8px',
                        borderRadius: 10,
                        background: 'var(--surface-alt)',
                        border: '1px solid var(--rule-soft)',
                        display: 'grid',
                        gap: 4,
                        fontSize: 9.5,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ color: 'var(--ink)' }}>
                          Posisi di {st.code}:{' '}
                          <span className="mono" style={{ color: inDepot ? 'var(--cobalt)' : 'var(--emerald)' }}>
                            {inDepot ? 'DEPO SINGGAH' : `PERON JALUR ${train.assignedPlatformTrack ?? 1}`}
                          </span>
                        </strong>
                        {canDepot && !inDepot && (
                          <button
                            type="button"
                            className="game-btn"
                            style={{ padding: '2px 6px', fontSize: 9 }}
                            onClick={() => shuntTrainBetweenDepotAndPlatform(train.id, 'depot')}
                          >
                            Ke Depo
                          </button>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'center' }}>
                        <span style={{ color: 'var(--muted)', fontSize: 9 }}>Pindah Jalur:</span>
                        {Array.from({ length: platCount }, (_, i) => i + 1).map((tNo) => {
                          const busy = occ.has(tNo);
                          const isCurrent = !inDepot && train.assignedPlatformTrack === tNo;
                          return (
                            <button
                              key={tNo}
                              type="button"
                              className={`game-btn${isCurrent ? ' primary' : ''}`}
                              style={{ padding: '1px 5px', fontSize: 9 }}
                              disabled={busy || isCurrent}
                              onClick={() => switchTrainPlatformTrack(train.id, tNo)}
                            >
                              J{tNo}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

              {evaluateTrainMaintenance(train, game.simTimeSec).isDueOrOverdue && train.status !== 'breakdown' && (
                <div
                  style={{
                    padding: '7px 8px',
                    borderRadius: 11,
                    background: 'var(--kai-orange-soft)',
                    border: '1.5px solid var(--kai-orange)',
                    display: 'grid',
                    gap: 5,
                  }}
                >
                  <div className="mono" style={{ fontSize: 10, fontWeight: 800, color: '#b45309' }}>
                    ⚠ {evaluateTrainMaintenance(train, game.simTimeSec).summaryLabel} / GANTI LOKOMOTIF DI DEPO {terminusSt?.code ?? terminusId}
                  </div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {!readySpareLocoId ? (
                      <button
                        type="button"
                        className="game-btn primary"
                        style={{ flex: 1, fontSize: 10, padding: '5px 7px' }}
                        onClick={() => deployLocoToStationDepot(train.locoSpecId, terminusId)}
                      >
                        1. Taruh {LOCO_CATALOG[train.locoSpecId]?.code ?? train.locoSpecId} di {terminusSt?.code ?? terminusId}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="game-btn success"
                        style={{ flex: 1, fontSize: 10, padding: '5px 7px' }}
                        onClick={() => swapTrainsetLocoAtTerminus(train.id, readySpareLocoId)}
                      >
                        2. Ganti {LOCO_CATALOG[readySpareLocoId]?.code ?? readySpareLocoId} (Siklus Segar)
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {(train.status === 'breakdown' || train.signalHoldReason === 'hazard' || (train.delayMin ?? 0) >= 120) && (() => {
          const assignedRu = train.assignedRescueUnitId
            ? game.rescueUnits?.[train.assignedRescueUnitId]
            : null;
          const est = train.status === 'breakdown' && !assignedRu ? estimateRescueDispatch(game, train.id) : null;
          const blockingHazard = Object.values(game.trackHazards ?? {}).find(
            (h) => !h.resolved && (h.segmentIds.includes(train.signalBlockedSegId ?? '') || train.blbReason === h.kind)
          );
          const hasBbLocoReady = Object.values(game.stationLocoDepots ?? {}).some((m) =>
            Object.entries(m).some(([lid, qty]) => qty > 0 && Boolean(LOCO_CATALOG[lid]?.floodCapable))
          );
          const paxCount =
            train.passengersOnboard.economy +
            train.passengersOnboard.executive +
            train.passengersOnboard.luxury;

          return (
            <div
              style={{
                padding: '8px 9px',
                borderRadius: 12,
                background: 'var(--vermilion-soft)',
                border: '1.5px solid var(--vermilion)',
                display: 'grid',
                gap: 6,
              }}
            >
              <div className="mono" style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--vermilion)' }}>
                ⚠ {train.status === 'breakdown' ? 'BERHENTI LUAR BIASA (BLB)' : 'TERTAHAN / DELAY'} ({Math.round(train.delayMin ?? 0)} mnt)
              </div>
              {train.blbSummary && (
                <div style={{ fontSize: 10, color: 'var(--ink)', lineHeight: 1.3 }}>
                  {train.blbSummary}
                </div>
              )}

              {assignedRu && assignedRu.status !== 'standby' && (
                <div className="mono" style={{ fontSize: 10, color: 'var(--ink)', fontWeight: 700 }}>
                  {assignedRu.code}:{' '}
                  {assignedRu.status === 'recovering'
                    ? `Evakuasi (~${Math.max(1, Math.ceil(assignedRu.timerSimSec / 60))} mnt)`
                    : `Menuju lokasi dari Depo ${game.stations[assignedRu.homeDepotStationId]?.code ?? assignedRu.homeDepotStationId}`}
                </div>
              )}

              {est && (
                <div className="mono" style={{ fontSize: 10, color: 'var(--ink)' }}>
                  {est.rescueUnit.code} / estimasi {est.etaMin} menit / {formatRupiahCompact(est.dispatchFee)}
                </div>
              )}

              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="game-btn primary"
                  style={{ fontSize: 10, padding: '5px 7px' }}
                  onClick={() => rerouteTrainAroundHazard(train.id)}
                >
                  Alihkan Rute (Memutar)
                </button>

                {(train.blbReason === 'flood' || blockingHazard?.kind === 'flood') && (
                  <button
                    type="button"
                    className="game-btn success"
                    style={{ fontSize: 10, padding: '5px 7px' }}
                    disabled={!hasBbLocoReady}
                    onClick={() => dispatchFloodLoco(train.id)}
                  >
                    {hasBbLocoReady ? 'Kirim Loko BB (Banjir)' : 'Butuh Loko BB di Depo'}
                  </button>
                )}

                {blockingHazard && !blockingHazard.autoClearAtSimSec && (
                  <button
                    type="button"
                    className="game-btn primary"
                    style={{ fontSize: 10, padding: '5px 7px' }}
                    onClick={() => dispatchRescueToHazard(blockingHazard.id)}
                  >
                    Kirim NR ke Hambatan ({blockingHazard.assignedRescueIds.length} aktif)
                  </button>
                )}

                {train.status === 'breakdown' && !assignedRu && est && (
                  <button
                    type="button"
                    className="game-btn primary"
                    style={{ fontSize: 10, padding: '5px 7px' }}
                    disabled={game.cash < est.dispatchFee}
                    onClick={() => dispatchRescueUnit(train.id)}
                  >
                    Kirim {est.rescueUnit.code}
                  </button>
                )}

                {train.status === 'breakdown' && (
                  <button
                    type="button"
                    className="game-btn danger"
                    style={{ fontSize: 10, padding: '5px 7px' }}
                    disabled={game.cash < train.breakdownFixCost}
                    onClick={() => repairBreakdown(train.id)}
                  >
                    Evakuasi Darurat ({formatRupiahCompact(train.breakdownFixCost)})
                  </button>
                )}
              </div>

              {(train.blbPendingPaxResolution || ((train.delayMin ?? 0) >= 120 && paxCount > 0)) && (
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', borderTop: '1px dashed rgba(200,30,43,0.3)', paddingTop: 5 }}>
                  <button
                    type="button"
                    className="game-btn success"
                    style={{ flex: 1, fontSize: 9.5, padding: '4px 6px' }}
                    onClick={() => resolveStationBlbPassengers(train.id, 'transfer')}
                  >
                    Pindahkan ke KA Lain
                  </button>
                  <button
                    type="button"
                    className="game-btn"
                    style={{ flex: 1, fontSize: 9.5, padding: '4px 6px' }}
                    onClick={() => resolveStationBlbPassengers(train.id, 'refund_bus')}
                  >
                    Refund 100% + Bus 75%
                  </button>
                </div>
              )}
            </div>
          );
        })()}

        {(() => {
          if (
            train.status === 'breakdown' ||
            train.status === 'maintenance' ||
            train.pendingTransition?.kind === 'maintenance'
          ) {
            return null;
          }
          const mEval = evaluateTrainMaintenance(train, game.simTimeSec);
          if (!mEval.isDueOrOverdue) return null;
          const recKind = mEval.recommendedKind ?? mEval.periodic.kind;
          const recSpec = getMaintenanceTierSpec(recKind, train.locoSpecId);
          return (
            <div
              style={{
                padding: '6px 8px',
                background: mEval.isOverdue ? 'var(--vermilion-soft)' : 'var(--amber-soft)',
                border: `1px solid ${mEval.isOverdue ? 'var(--vermilion)' : 'var(--amber)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
              }}
            >
              <span
                className="mono"
                style={{
                  fontSize: 10,
                  fontWeight: 800,
                  color: mEval.isOverdue ? 'var(--vermilion)' : 'var(--amber)',
                }}
              >
                ⚠ {mEval.summaryLabel} ({Math.round(mEval.worstRatio * 100)}%)
              </span>
              <button
                type="button"
                className={`game-btn${mEval.isOverdue ? ' danger' : ''}`}
                style={{ padding: '3px 7px', fontSize: 9.5, flexShrink: 0 }}
                onClick={() => sendToMaintenance(train.id, 'auto', undefined, recKind)}
              >
                Jadwalkan {recSpec.shortLabel}
              </button>
            </div>
          );
        })()}

        {telemetry.activeSpeedLimitLabel && (
          <div
            className="mono"
            style={{
              padding: '4px 8px',
              fontSize: 10,
              fontWeight: 800,
              background:
                telemetry.activeSpeedLimitKind === 'event_tsr'
                  ? 'var(--vermilion-soft)'
                  : 'var(--amber-soft)',
              color:
                telemetry.activeSpeedLimitKind === 'event_tsr'
                  ? 'var(--vermilion)'
                  : 'var(--amber)',
              border: `1px solid ${
                telemetry.activeSpeedLimitKind === 'event_tsr'
                  ? 'var(--vermilion)'
                  : 'var(--amber)'
              }`,
            }}
          >
            Batas Kecepatan: {telemetry.activeSpeedLimitLabel}
          </div>
        )}

        {train.routeId && (
          <div className="tsd-idle-cta-row">
            {isStationIdle && idleWaitMin >= 15 && (
              <span className="mono tsd-idle-wait-badge">
                Idle {formatElapsed(idleWaitMin)} · {game.stations[train.lastStationId]?.code ?? train.lastStationId}
              </span>
            )}
            <button
              type="button"
              className={`game-btn${showIdleDuty || (isStationIdle && idleWaitMin >= 60) ? ' primary' : ''}`}
              style={{ flex: 1, padding: '6px 9px', fontSize: 10.5 }}
              aria-expanded={showIdleDuty}
              onClick={() => {
                sfx.click();
                setShowIdleDuty((v) => !v);
              }}
            >
              <Repeat size={12} />
              Dinas Idle{rosteredCount > 1 ? ` (${rosteredCount})` : ''}
            </button>
          </div>
        )}

        {showIdleDuty && train.routeId && (
          <IdleDutyPicker
            game={game}
            train={train}
            onAfterCreateRoute={() => setSelectedTrainId(null)}
          />
        )}

        {stops.length > 0 && (
          <details className="tsd-schedule">
            <summary>
              <CalendarClock size={14} aria-hidden="true" />
              Jadwal pemberhentian
              <ChevronDown size={14} aria-hidden="true" />
            </summary>
            <ol>
              {stops.map((stop, idx) => (
                <li key={`${stop.stationId}_${idx}`} className={stop.state}>
                  <strong className="mono">{stop.code}</strong>
                  <span>{stop.name}</span>
                  <span className="mono">{stop.scheduledHHMM}</span>
                </li>
              ))}
            </ol>
          </details>
        )}
      </section>
    </aside>
  );
}

export function TrainSideDrawer() {
  const selectedTrainId = useGameStore((s) => s.selectedTrainId);
  const activePanel = useGameStore((s) => s.activePanel);
  const game = useGameStore((s) => (s.selectedTrainId && s.activePanel === null ? s.game : null));
  const train = selectedTrainId ? game?.trainsets[selectedTrainId] : undefined;

  if (activePanel !== null || !game || !train) return null;
  return <TrainDetails key={train.id} game={game} train={train} />;
}
