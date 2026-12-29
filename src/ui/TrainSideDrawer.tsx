import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  ChevronDown,
  Copy,
  Eye,
  Lock,
  Minus,
  Pause,
  Palette,
  Pencil,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  ShieldAlert,
  TrainFront,
  UtensilsCrossed,
  X,
  Zap,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { computeTrainDiningSummary } from '../sim/diningCatalog';
import { computeConsistMetrics, isElectricEmuLoco, isElectricEmuTrain } from '../sim/economy';
import {
  FREIGHT_COMMODITY_CATALOG,
  isFreightCarriageSpec,
  isFreightTrainset,
} from '../sim/freight';
import {
  computeTrainLiveTelemetry,
  estimateRescueDispatch,
  evaluateTrainMaintenance,
  getDepotInventory,
  getEligibleRescueDepotStations,
  getRescueUnitConsist,
  getSegmentBlockCount,
  getSignalHoldLabel,
  getStationPlatformCount,
  getStationPlatformOccupancy,
  getTrainAssignedRouteIds,
  getBatchTrainsetBuildCostBreakdown,
  getTrainsetEditCostBreakdown,
  RESCUE_DISPATCH_FEE,
  RESCUE_EDITABLE_CARRIAGE_IDS,
  RESCUE_EDITABLE_LOCO_IDS,
  rescueUnitToDisplayTrainset,
  resolveNearestUnlockedBalaiYasa,
  stationSupportsDepotStabling,
  stationUsesRemoteDepot,
} from '../sim/engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG, MAINTENANCE_RESCUE_CATALOG } from '../sim/javaData';
import {
  isCarriageUnlockedByResearch,
  isLocoUnlockedByResearch,
} from '../sim/researchTree';
import { getStationStablingTracks, getTracksOffLimits } from '../sim/stationTrackRoles';
import type { GameState, LiveryStyle, RescueUnit, Trainset } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { DoubleTractionIcon, FreightCommodityIcon } from './FreightIcons';
import { PriceTag } from './PriceTag';
import { FleetMaintenanceDetail } from './FleetMaintenanceDetail';
import { IdleDutyPicker } from './IdleDutyPicker';
import { RealTrainUnitSvg } from './RealTrainUnitSvg';
import { TrainJourneyPlan } from './TrainJourneyPlan';

function formatElapsed(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h} j ${m} mnt` : `${m} mnt`;
}

const ConsistCarousel = memo(function ConsistCarousel({
  train,
  editMode = false,
  onMoveCarriage,
  onRemoveCarriage,
}: {
  train: Trainset;
  editMode?: boolean;
  onMoveCarriage?: (idx: number, delta: -1 | 1) => void;
  onRemoveCarriage?: (idx: number) => void;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const consistRef = useRef<HTMLDivElement>(null);
  const [overflowPx, setOverflowPx] = useState(0);
  const [isPaused, setPaused] = useState(false);
  const isOverflowing = !editMode && overflowPx > 0;

  useLayoutEffect(() => {
    if (editMode) return;
    const viewport = viewportRef.current;
    const consist = consistRef.current;
    if (!viewport || !consist) return;

    const measure = () => setOverflowPx(Math.max(0, consist.offsetWidth - viewport.clientWidth));
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(consist);
    return () => observer.disconnect();
  }, [editMode, train.carriageSpecIds.length, train.locoSpecId, train.secondaryLocoSpecId]);

  if (editMode) {
    return (
      <div className="tsd-carousel is-editing" role="group" aria-label="Editor visual susunan rangkaian">
        <div className="tsd-carousel-edit-track">
          {train.carriageSpecIds.length === 0 ? (
            <div className="tsd-editor-empty">Belum ada gerbong.</div>
          ) : (
            train.carriageSpecIds.map((specId, idx) => {
              const spec = CARRIAGE_CATALOG[specId];
              const rescueSpec = MAINTENANCE_RESCUE_CATALOG[specId];
              const displayName = spec?.name ?? rescueSpec?.name ?? specId;
              const displayCode = spec?.code ?? rescueSpec?.code ?? specId;
              const trainmark = train.carriageConfigs?.[idx]?.trainmark;
              return (
                <div key={`${specId}_${idx}`} className="tsd-visual-unit-card">
                  <div className="tsd-visual-unit-art">
                    <RealTrainUnitSvg
                      kind={rescueSpec ? 'special' : isFreightCarriageSpec(spec) ? 'wagon' : 'coach'}
                      specId={specId}
                      livery={train.livery}
                      trainmark={trainmark}
                      title={displayName}
                      view="side-card"
                      hideBadge
                    />
                  </div>
                  <div className="tsd-visual-unit-bar">
                    <span className="mono tsd-visual-unit-code" title={trainmark ?? displayCode}>
                      #{idx + 1} {trainmark ?? displayCode}
                    </span>
                    <div className="tsd-editor-car-actions">
                      <button
                        type="button"
                        className="tsd-mini-icon-btn"
                        aria-label={`Geser ${displayCode} ke belakang`}
                        title="Geser ke arah ekor"
                        disabled={idx === 0}
                        onClick={() => onMoveCarriage?.(idx, -1)}
                      >
                        <ArrowLeft size={10} />
                      </button>
                      <button
                        type="button"
                        className="tsd-mini-icon-btn"
                        aria-label={`Geser ${displayCode} ke depan`}
                        title="Geser mendekati lokomotif"
                        disabled={idx === train.carriageSpecIds.length - 1}
                        onClick={() => onMoveCarriage?.(idx, 1)}
                      >
                        <ArrowRight size={10} />
                      </button>
                      <button
                        type="button"
                        className="tsd-mini-icon-btn danger"
                        aria-label={`Lepas ${displayCode}`}
                        title="Lepas dari rangkaian"
                        onClick={() => onRemoveCarriage?.(idx)}
                      >
                        <X size={10} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
          {train.secondaryLocoSpecId && (
            <div className="tsd-visual-unit-card is-loco">
              <div className="tsd-visual-unit-art">
                <RealTrainUnitSvg
                  kind="loco"
                  specId={train.secondaryLocoSpecId}
                  livery={train.livery}
                  title={LOCO_CATALOG[train.secondaryLocoSpecId]?.name ?? train.secondaryLocoSpecId}
                  view="side-card"
                  hideBadge
                />
              </div>
              <div className="tsd-visual-unit-bar">
                <span className="mono tsd-visual-unit-code">
                  {LOCO_CATALOG[train.secondaryLocoSpecId]?.code ?? train.secondaryLocoSpecId}
                </span>
                <span className="tsd-visual-loco-pill">Loko 2</span>
              </div>
            </div>
          )}
          <div className="tsd-visual-unit-card is-loco">
            <div className="tsd-visual-unit-art">
              <RealTrainUnitSvg
                kind="loco"
                specId={train.locoSpecId}
                livery={train.livery}
                title={LOCO_CATALOG[train.locoSpecId]?.name ?? train.locoSpecId}
                view="side-card"
                hideBadge
              />
            </div>
            <div className="tsd-visual-unit-bar">
              <span className="mono tsd-visual-unit-code">
                {LOCO_CATALOG[train.locoSpecId]?.code ?? train.locoSpecId}
              </span>
              <span className="tsd-visual-loco-pill">Loko</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isEmuCarousel = isElectricEmuTrain(train);
  const cars = (
    <>
      {train.carriageSpecIds.map((specId, idx) => {
        const isRearCab = isEmuCarousel && idx === 0;
        const rescueSpec = MAINTENANCE_RESCUE_CATALOG[specId];
        const unitKind = isRearCab
          ? 'loco'
          : rescueSpec
            ? 'special'
            : isFreightCarriageSpec(CARRIAGE_CATALOG[specId])
              ? 'wagon'
              : 'coach';
        return (
          <RealTrainUnitSvg
            key={idx}
            kind={unitKind}
            specId={isRearCab ? train.locoSpecId : specId}
            livery={train.livery}
            title={CARRIAGE_CATALOG[specId]?.name ?? rescueSpec?.name ?? specId}
            compact
            hideBadge
            view={isRearCab ? 'side-left' : 'consist'}
          />
        );
      })}
      {train.secondaryLocoSpecId && !isEmuCarousel && (
        <RealTrainUnitSvg
          kind="loco"
          specId={train.secondaryLocoSpecId}
          livery={train.livery}
          title={`Traksi Ganda · ${LOCO_CATALOG[train.secondaryLocoSpecId]?.name ?? train.secondaryLocoSpecId}`}
          compact
          hideBadge
          view="side-left"
        />
      )}
      <RealTrainUnitSvg
        kind="loco"
        specId={train.locoSpecId}
        livery={train.livery}
        title={LOCO_CATALOG[train.locoSpecId]?.name ?? train.locoSpecId}
        compact
        hideBadge
        view="consist"
      />
    </>
  );

  const isRunningMarquee = isOverflowing && !isPaused;

  return (
    <div className="tsd-carousel">
      <div
        className="tsd-carousel-viewport"
        ref={viewportRef}
        onPointerDown={() => {
          if (isOverflowing && !isPaused) setPaused(true);
        }}
        onWheel={(e) => {
          const vp = viewportRef.current;
          if (!vp || !isOverflowing) return;
          if (Math.abs(e.deltaX) > 0 || e.shiftKey) {
            if (!isPaused) setPaused(true);
            if (e.shiftKey && Math.abs(e.deltaY) > 0 && Math.abs(e.deltaX) === 0) {
              vp.scrollLeft += e.deltaY;
            }
          }
        }}
      >
        <div
          className={`tsd-carousel-track${isRunningMarquee ? ' running' : ''}${isPaused ? ' paused' : ''}`}
          style={{
            '--tsd-carousel-offset': `-${overflowPx}px`,
            animationDuration: `${Math.max(8, (train.carriageSpecIds.length + 1) * 2)}s`,
          } as CSSProperties}
        >
          <div className="tsd-carousel-consist" ref={consistRef}>{cars}</div>
          {isRunningMarquee && <div className="tsd-carousel-consist copy" aria-hidden="true">{cars}</div>}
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
}, (prev, next) => {
  if (prev.editMode || next.editMode) return false;
  return (
    prev.train.id === next.train.id &&
    prev.train.locoSpecId === next.train.locoSpecId &&
    prev.train.secondaryLocoSpecId === next.train.secondaryLocoSpecId &&
    prev.train.livery === next.train.livery &&
    prev.train.carriageSpecIds.length === next.train.carriageSpecIds.length &&
    prev.train.carriageSpecIds.every((id, i) => id === next.train.carriageSpecIds[i])
  );
});

export interface TrainsetEditDraft {
  name: string;
  livery: LiveryStyle;
  customLiveryId?: string | null;
  locoSpecId: string;
  carriageSpecIds: string[];
}

type CoachCategoryFilter = 'all' | 'economy' | 'executive' | 'luxury' | 'support';

const COACH_CATEGORY_PILLS: Array<{ id: CoachCategoryFilter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'economy', label: 'Ekonomi' },
  { id: 'executive', label: 'Eksekutif' },
  { id: 'luxury', label: 'Luxury' },
  { id: 'support', label: 'Makan & P' },
];

export function TrainsetEditor({
  game,
  train,
  draft,
  onChangeDraft,
  onClose,
  showInlineVisualConsist = true,
}: {
  game: GameState;
  train: Trainset;
  draft: TrainsetEditDraft;
  onChangeDraft: (next: TrainsetEditDraft) => void;
  onClose: () => void;
  showInlineVisualConsist?: boolean;
}) {
  const updateTrainset = useGameStore((s) => s.updateTrainset);
  const openDepotHub = useGameStore((s) => s.openDepotHub);
  const openFleetTrainDetail = useGameStore((s) => s.openFleetTrainDetail);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const [coachCategory, setCoachCategory] = useState<CoachCategoryFilter>('all');

  const inv = getDepotInventory(game);
  const isEmuEdit = isElectricEmuLoco(draft.locoSpecId) || isElectricEmuTrain(train);
  const draftLocoSpec = LOCO_CATALOG[draft.locoSpecId];
  const locoList = Object.values(LOCO_CATALOG).filter((l) =>
    isEmuEdit ? l.tractionType === 'electric_emu' : l.tractionType !== 'electric_emu'
  );
  const carriageList = Object.values(CARRIAGE_CATALOG).filter((c) => {
    if (isEmuEdit) {
      return c.role === 'commuter' && (!draftLocoSpec?.emuSeriesId || c.emuSeriesId === draftLocoSpec.emuSeriesId);
    }
    if (c.role === 'commuter') return false;
    if (coachCategory === 'all') return true;
    if (coachCategory === 'economy') return c.role === 'economy';
    if (coachCategory === 'executive') return c.role === 'executive';
    if (coachCategory === 'luxury') return c.role === 'luxury';
    return c.role === 'dining' || c.role === 'power' || c.role === 'dining_power';
  });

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
    (draft.customLiveryId ?? null) !== (train.customLiveryId ?? null) ||
    draft.locoSpecId !== train.locoSpecId ||
    !sameCarriages;

  const cashShort = game.cash < costInfo.cashCost;
  const canSave = hasChanges && trimmedName.length > 0 && metrics.isValid && !cashShort;

  // Determine the responsible modification facility (Balai Yasa for heavy mods/purchases, Depo for shunting)
  const needsBalaiYasa =
    draft.locoSpecId !== train.locoSpecId ||
    draft.livery !== train.livery ||
    costInfo.newPurchaseCount > 0;
  const targetBalaiYasa = resolveNearestUnlockedBalaiYasa(game, train.lastStationId);
  const hostStation = game.stations[train.lastStationId];
  const facilityCode = needsBalaiYasa ? 'BY' : 'DEPO';
  const facilityName = needsBalaiYasa
    ? targetBalaiYasa.name
    : `Depo ${hostStation?.name ?? train.lastStationId}`;
  const isAtFacilityNow =
    train.status === 'parked' ||
    train.stablingLocation === 'depot' ||
    train.stablingLocation === 'balai_yasa';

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
      customLiveryId: draft.customLiveryId ?? null,
      locoSpecId: draft.locoSpecId,
      carriageSpecIds: draft.carriageSpecIds,
    });
    onClose();
  };

  const draftPreviewTrain: Trainset = {
    ...train,
    name: trimmedName || train.name,
    livery: draft.livery,
    locoSpecId: draft.locoSpecId,
    carriageSpecIds: draft.carriageSpecIds,
  };

  return (
    <form className="tsd-editor" id="tsd-editor" onSubmit={handleSubmit}>
      {/* Modification Facility Banner + Direct Menu Routing */}
      <div className="tsd-mod-facility" data-kind={needsBalaiYasa ? 'balai_yasa' : 'depot'}>
        <div className="tsd-mod-facility-head">
          <span className="tsd-pos-square is-sm mono">{facilityCode}</span>
          <div className="tsd-mod-facility-meta">
            <strong>{facilityName}</strong>
            <span>
              {isAtFacilityNow
                ? 'Siap dimodifikasi langsung'
                : 'Modifikasi diterapkan pada fasilitas terkait'}
            </span>
          </div>
        </div>
        <div className="tsd-mod-facility-links">
          <button
            type="button"
            className="game-btn"
            onClick={() => {
              sfx.click();
              openDepotHub(
                needsBalaiYasa ? 'balai_yasa' : 'depo',
                needsBalaiYasa ? targetBalaiYasa.id : train.lastStationId
              );
            }}
          >
            <Building2 size={12} /> {needsBalaiYasa ? 'Buka Balai Yasa' : 'Buka Depo'}
          </button>
          <button
            type="button"
            className="game-btn"
            onClick={() => {
              sfx.click();
              openFleetTrainDetail(train.id);
            }}
          >
            <TrainFront size={12} /> Menu Armada
          </button>
        </div>
      </div>

      {/* Consist Capacity Header (+ Inline Visual Consist when rendered standalone) */}
      <div>
        <div className="tsd-editor-row-head">
          <span className="tsd-control-label" style={{ marginBottom: 0 }}>
            Susunan gerbong
          </span>
          <div className="tsd-editor-cap-chips">
            <span className="ops-chip mono">
              {draft.carriageSpecIds.length} dari {metrics.maxCarriages} gerbong
            </span>
            <span className="ops-chip mono">
              {metrics.totalWeightTons} dari {metrics.maxWeightTons} t
            </span>
          </div>
        </div>
        {showInlineVisualConsist && (
          <ConsistCarousel
            train={draftPreviewTrain}
            editMode
            onMoveCarriage={moveCarriage}
            onRemoveCarriage={removeCarriage}
          />
        )}
      </div>

      <div className="tsd-editor-name-livery">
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
      </div>

      {/* Visual Locomotive Picker with RealTrainUnitSvg */}
      <div>
        <div className="tsd-control-label">Lokomotif</div>
        <div className="tsd-editor-visual-grid">
          {locoList.map((loco) => {
            const isSelected = draft.locoSpecId === loco.id;
            const isOwn = train.locoSpecId === loco.id;
            const depotQty = inv.locomotives[loco.id] ?? 0;
            const unlocked = isLocoUnlockedByResearch(game, loco.id);
            return (
              <button
                key={loco.id}
                type="button"
                className={`tsd-editor-visual-card${isSelected ? ' selected' : ''}${!unlocked ? ' is-locked' : ''}`}
                aria-pressed={isSelected}
                onClick={() => {
                  sfx.click();
                  if (!unlocked) {
                    setActivePanel('research');
                    return;
                  }
                  onChangeDraft({ ...draft, locoSpecId: loco.id });
                }}
              >
                <div className="tsd-editor-visual-thumb">
                  <RealTrainUnitSvg
                    kind="loco"
                    specId={loco.id}
                    livery={draft.livery}
                    view="side-card"
                    hideBadge
                    title={loco.name}
                  />
                </div>
                <div className="tsd-editor-visual-info">
                  <strong className="mono">
                    {!unlocked && <Lock size={9} />} {loco.code}
                  </strong>
                  <span className="mono">{loco.maxSpeedKmh} km/j · {loco.maxCarriages} grb</span>
                </div>
                {!unlocked ? (
                  <span className="tsd-editor-visual-price mono">R&amp;D</span>
                ) : isOwn ? (
                  <span className="tsd-editor-visual-price mono">Aktif</span>
                ) : depotQty > 0 ? (
                  <PriceTag label={`Gudang ×${depotQty}`} tone="free" size="xs" />
                ) : (
                  <PriceTag amount={loco.purchasePrice} tone="price" size="xs" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Visual Coach Picker with Category Pills + RealTrainUnitSvg */}
      <div>
        <div className="tsd-editor-row-head">
          <span className="tsd-control-label" style={{ marginBottom: 0 }}>
            Tambah gerbong
          </span>
        </div>
        <div className="tsd-editor-cat-bar" role="group" aria-label="Kategori gerbong">
          {COACH_CATEGORY_PILLS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`game-btn${coachCategory === cat.id ? ' primary' : ''}`}
              onClick={() => {
                sfx.click();
                setCoachCategory(cat.id);
              }}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <div className="tsd-editor-visual-grid">
          {carriageList.map((spec) => {
            const freeQty = freeCarriageStock(spec.id);
            const unlocked = isCarriageUnlockedByResearch(game, spec.id);
            const canFit =
              unlocked &&
              draft.carriageSpecIds.length < metrics.maxCarriages &&
              metrics.totalWeightTons + spec.weightTons <= metrics.maxWeightTons;
            const roleMeta =
              spec.seats > 0
                ? `${spec.seats} kursi`
                : spec.powerKw > 0
                  ? `+${spec.powerKw} kW`
                  : 'Restorasi';
            return (
              <button
                key={spec.id}
                type="button"
                className={`tsd-editor-visual-card${freeQty > 0 && unlocked ? ' has-stock' : ''}${!unlocked ? ' is-locked' : ''}`}
                disabled={unlocked && !canFit}
                title={
                  !unlocked
                    ? `Buka ${spec.name} melalui menu R&D`
                    : canFit
                      ? `Tambah ${spec.name}`
                      : 'Kapasitas tarik atau beban lokomotif penuh'
                }
                onClick={() => {
                  if (!unlocked) {
                    sfx.click();
                    setActivePanel('research');
                    return;
                  }
                  addCarriage(spec.id);
                }}
              >
                <div className="tsd-editor-visual-thumb">
                  <RealTrainUnitSvg
                    kind="coach"
                    specId={spec.id}
                    livery={draft.livery}
                    view="side-card"
                    hideBadge
                    title={spec.name}
                  />
                </div>
                <div className="tsd-editor-visual-info">
                  <strong className="mono">
                    {unlocked ? <Plus size={9} /> : <Lock size={9} />} {spec.code}
                  </strong>
                  <span className="mono">{roleMeta} · {spec.weightTons} t</span>
                </div>
                {!unlocked ? (
                  <span className="tsd-editor-visual-price mono">R&amp;D</span>
                ) : freeQty > 0 ? (
                  <PriceTag label={`Stok ×${freeQty}`} tone="free" size="xs" />
                ) : (
                  <PriceTag amount={spec.purchasePrice} tone="price" size="xs" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="tsd-editor-summary">
        <div className="tsd-editor-cap-chips">
          <span className="ops-chip mono">{metrics.totalSeats} kursi</span>
          <span className="ops-chip mono">{metrics.maxSpeedKmh} km/j</span>
          <span className="ops-chip mono">
            {metrics.netPowerKw >= 0 ? `+${metrics.netPowerKw}` : metrics.netPowerKw} kW
          </span>
        </div>
        {!metrics.isValid ? (
          <div className="tsd-editor-warn">{metrics.warnings[0]}</div>
        ) : cashShort ? (
          <div className="tsd-editor-warn">
            Kas kurang <PriceTag amount={costInfo.cashCost} total size="xs" />
          </div>
        ) : (
          <div className="mono tsd-editor-cost">
            {costInfo.cashCost > 0
              ? <PriceTag amount={costInfo.cashCost} prefix="Biaya" total size="xs" />
              : 'Gratis (pakai stok atau susun ulang)'}
            {costInfo.usedFromDepotCount > 0 ? ` · Gudang -${costInfo.usedFromDepotCount}` : ''}
            {costInfo.returnedToDepotCount > 0 ? ` · Gudang +${costInfo.returnedToDepotCount}` : ''}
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

function TrainGauge({
  label,
  value,
  max,
  unit,
  warning,
}: {
  label: string;
  value: number;
  max: number;
  unit: string;
  warning?: boolean;
}) {
  const ratio = Math.min(1, Math.max(0, value / Math.max(1, max)));
  return (
    <div className="ops-inset tsd-gauge" data-warning={Boolean(warning)}>
      <span>{label}</span>
      <svg viewBox="0 0 88 50" aria-hidden="true">
        <path className="tsd-gauge-track" d="M 8 44 A 36 36 0 0 1 80 44" pathLength="100" />
        <path
          className="tsd-gauge-fill"
          d="M 8 44 A 36 36 0 0 1 80 44"
          pathLength="100"
          strokeDasharray={`${ratio * 100} 100`}
        />
      </svg>
      <strong className="mono">
        {value.toLocaleString('id-ID')} <small>{unit}</small>
      </strong>
    </div>
  );
}

function TrainDetails({ game, train }: { game: GameState; train: Trainset }) {
  const isFollowing = useGameStore((s) => s.followTrainId === train.id);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const switchTrainPlatformTrack = useGameStore((s) => s.switchTrainPlatformTrack);
  const shuntTrainBetweenDepotAndPlatform = useGameStore((s) => s.shuntTrainBetweenDepotAndPlatform);
  const shortTurnTrain = useGameStore((s) => s.shortTurnTrain);
  const ppkaEmergencyReleaseTrain = useGameStore((s) => s.ppkaEmergencyReleaseTrain);
  const dispatchRescueUnit = useGameStore((s) => s.dispatchRescueUnit);
  const repairBreakdown = useGameStore((s) => s.repairBreakdown);
  const resolveStationBlbPassengers = useGameStore((s) => s.resolveStationBlbPassengers);
  const deployLocoToStationDepot = useGameStore((s) => s.deployLocoToStationDepot);
  const swapTrainsetLocoAtTerminus = useGameStore((s) => s.swapTrainsetLocoAtTerminus);
  const dispatchFloodLoco = useGameStore((s) => s.dispatchFloodLoco);
  const dispatchRescueToHazard = useGameStore((s) => s.dispatchRescueToHazard);
  const openDiningHub = useGameStore((s) => s.openDiningHub);
  const duplicateTrainset = useGameStore((s) => s.duplicateTrainset);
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
    [train.locoSpecId, carriageSig]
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
  const { economy, executive, luxury } = train.passengersOnboard;
  const passengers = economy + executive + luxury;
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
        {showDuplicateBar && (() => {
          const dupCost = getBatchTrainsetBuildCostBreakdown(
            game,
            train.locoSpecId,
            train.carriageSpecIds,
            dupQty
          );
          const dupHasLocked =
            !isLocoUnlockedByResearch(game, train.locoSpecId) ||
            train.carriageSpecIds.some((cid) => !isCarriageUnlockedByResearch(game, cid));
          const canAfford = game.cash >= dupCost.cashCost;
          return (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 6,
                flexWrap: 'wrap',
                marginTop: 6,
                padding: '6px 8px',
                background: 'var(--surface-alt)',
                border: '1px solid var(--cobalt)',
                borderRadius: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <div
                  role="group"
                  aria-label="Jumlah duplikat trainset"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 2,
                    padding: 2,
                    background: 'var(--surface)',
                    border: '1px solid var(--rule)',
                    borderRadius: 6,
                  }}
                >
                  <button
                    type="button"
                    className="game-btn"
                    style={{ padding: '2px 5px', minHeight: 22 }}
                    aria-label="Kurangi jumlah duplikat"
                    disabled={dupQty <= 1}
                    onClick={() => {
                      sfx.click();
                      setDupQty((q) => Math.max(1, q - 1));
                    }}
                  >
                    <Minus size={10} />
                  </button>
                  <span className="mono" style={{ minWidth: 22, textAlign: 'center', fontSize: 10.5, fontWeight: 800 }}>
                    {dupQty}×
                  </span>
                  <button
                    type="button"
                    className="game-btn"
                    style={{ padding: '2px 5px', minHeight: 22 }}
                    aria-label="Tambah jumlah duplikat"
                    disabled={dupQty >= 10}
                    onClick={() => {
                      sfx.click();
                      setDupQty((q) => Math.min(10, q + 1));
                    }}
                  >
                    <Plus size={10} />
                  </button>
                </div>
                <PriceTag
                  amount={dupCost.cashCost}
                  label={dupCost.cashCost === 0 ? 'Rp 0' : undefined}
                  tone={dupCost.cashCost === 0 ? 'free' : 'price'}
                  size="xs"
                />
              </div>
              <button
                type="button"
                className="game-btn primary"
                style={{ padding: '4px 8px', fontSize: 10 }}
                disabled={dupHasLocked || !canAfford}
                onClick={() => {
                  const created = duplicateTrainset(train.id, dupQty);
                  if (created) {
                    setShowDuplicateBar(false);
                    setDupQty(1);
                  }
                }}
              >
                <Copy size={10} />{' '}
                {dupHasLocked
                  ? 'Sarana Terkunci'
                  : !canAfford
                    ? 'Kas Kurang'
                    : `Duplikat ${dupQty}×`}
              </button>
            </div>
          );
        })()}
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
            <strong className="mono" style={{ color: '#0369a1' }}>
              {telemetry.trackConditionLabel} · {telemetry.effectiveSpeedKmh} km/j
            </strong>
          </div>
        )}

        {(train.status === 'running' || train.status === 'waiting_signal') &&
          train.routeId &&
          game.routes[train.routeId] &&
          (() => {
            const activeRt = game.routes[train.routeId!];
            const curSeg = game.segments[activeRt.segmentIds[train.currentSegmentIndex]];
            const blkCount = Math.max(1, curSeg ? getSegmentBlockCount(curSeg) : 1);
            const blkIdx = Math.min(blkCount, (train.currentBlockIndex ?? 0) + 1);
            const isDouble = Boolean(curSeg?.isDoubleTrack);
            const asp =
              train.status === 'waiting_signal' ? 'red' : train.activeSignalAspect ?? 'green';
            const aspCode = asp === 'red' ? 'S7' : asp === 'yellow' ? 'S6' : 'S5';
            const aspColor =
              asp === 'red' ? '#dc2626' : asp === 'yellow' ? '#d97706' : '#16a34a';
            const aspLabel =
              asp === 'red'
                ? 'Sinyal Merah (S7)'
                : asp === 'yellow'
                  ? 'Sinyal Kuning (S6)'
                  : 'Sinyal Hijau (S5)';
            const blockW = 112 / blkCount;

            return (
              <div
                className="tsd-aspect-card"
                aria-label={`${aspLabel}, ${isDouble ? 'Jalur Ganda' : 'Jalur Tunggal'} blok ${blkIdx} dari ${blkCount}`}
              >
                <div className="tsd-aspect-signal" title={aspLabel}>
                  <svg viewBox="0 0 18 34" width="16" height="30" aria-hidden="true">
                    <rect x="2" y="1" width="14" height="32" rx="7" fill="#1e293b" />
                    <circle
                      cx="9"
                      cy="8"
                      r="3.2"
                      fill={asp === 'red' ? '#ef4444' : '#475569'}
                      opacity={asp === 'red' ? 1 : 0.4}
                    />
                    <circle
                      cx="9"
                      cy="17"
                      r="3.2"
                      fill={asp === 'yellow' ? '#f59e0b' : '#475569'}
                      opacity={asp === 'yellow' ? 1 : 0.4}
                    />
                    <circle
                      cx="9"
                      cy="26"
                      r="3.2"
                      fill={asp === 'green' ? '#22c55e' : '#475569'}
                      opacity={asp === 'green' ? 1 : 0.4}
                    />
                  </svg>
                  <span
                    className="tsd-aspect-code mono"
                    style={{
                      color: aspColor,
                      borderColor: aspColor,
                    }}
                  >
                    {aspCode}
                  </span>
                </div>

                <div
                  className="tsd-aspect-track"
                  title={`${isDouble ? 'Jalur Ganda' : 'Jalur Tunggal'} · Blok ${blkIdx}/${blkCount}`}
                >
                  <svg viewBox="0 0 120 26" width="100%" height="26" aria-hidden="true">
                    {/* Sleepers */}
                    {Array.from({ length: 15 }, (_, idx) => (
                      <line
                        key={idx}
                        x1={6 + idx * 7.7}
                        y1={isDouble ? 4 : 9}
                        x2={6 + idx * 7.7}
                        y2={isDouble ? 22 : 17}
                        stroke="#cbd5e1"
                        strokeWidth="1.5"
                      />
                    ))}
                    {/* Track rails (Double = 2 parallel tracks, Single = 1 track) */}
                    {isDouble ? (
                      <>
                        <line x1="4" y1="8" x2="116" y2="8" stroke="#64748b" strokeWidth="2.2" strokeLinecap="round" />
                        <line x1="4" y1="18" x2="116" y2="18" stroke="#64748b" strokeWidth="2.2" strokeLinecap="round" />
                      </>
                    ) : (
                      <line x1="4" y1="13" x2="116" y2="13" stroke="#64748b" strokeWidth="2.6" strokeLinecap="round" />
                    )}
                    {/* Block section highlights */}
                    {Array.from({ length: blkCount }, (_, i) => {
                      const x = 4 + i * blockW;
                      const isCur = i === blkIdx - 1;
                      const railY = isDouble ? 18 : 13;
                      return (
                        <g key={i}>
                          {i > 0 && (
                            <line
                              x1={x}
                              y1="3"
                              x2={x}
                              y2="23"
                              stroke="#94a3b8"
                              strokeWidth="1"
                              strokeDasharray="2 2"
                            />
                          )}
                          {isCur && (
                            <>
                              <line
                                x1={x + 2}
                                y1={railY}
                                x2={x + blockW - 2}
                                y2={railY}
                                stroke={aspColor}
                                strokeWidth="4"
                                strokeLinecap="round"
                              />
                              <polygon
                                points={`${x + blockW * 0.5 + 4},${railY} ${x + blockW * 0.5 - 3},${railY - 3.6} ${x + blockW * 0.5 - 3},${railY + 3.6}`}
                                fill="#ffffff"
                                stroke={aspColor}
                                strokeWidth="1"
                              />
                            </>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>

                <div className="tsd-aspect-badges mono">
                  <span className="tsd-aspect-pill" title={isDouble ? 'Jalur Ganda' : 'Jalur Tunggal'}>
                    {isDouble ? '2T' : '1T'}
                  </span>
                  <span className="tsd-aspect-pill" title={`Blok ${blkIdx} dari ${blkCount}`}>
                    {blkIdx}/{blkCount}
                  </span>
                  {train.approachingPlatformTrack ? (
                    <span className="tsd-aspect-pill is-track" title={`Masuk Jalur ${train.approachingPlatformTrack}`}>
                      J{train.approachingPlatformTrack}
                    </span>
                  ) : null}
                  {train.status === 'waiting_signal' && train.signalQueuePosition ? (
                    <span className="tsd-aspect-pill is-queue" title={`Antrean #${train.signalQueuePosition}`}>
                      #{train.signalQueuePosition}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })()}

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
              className="ops-inset"
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: 4,
                padding: '10px 12px',
                background: 'var(--surface-tint-blue)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--cobalt)' }}>
                <Zap size={13} /> LAA 1500V DC
              </div>
              <div className="mono" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)' }}>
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

        <div className="ops-inset tsd-passengers">
          {isFreightTrainset(train) ? (
            (() => {
              const freightMetrics = computeConsistMetrics(
                train.locoSpecId,
                train.carriageSpecIds,
                540,
                train.carriageConfigs,
                train.secondaryLocoSpecId
              );
              const onboard = train.cargoOnboard;
              const comm = onboard ? FREIGHT_COMMODITY_CATALOG[onboard.commodityId] : null;
              const curTons = Math.round(onboard?.tons ?? 0);
              const capTons = Math.max(0, Math.round(freightMetrics.cargoCapacityTons));
              const cargoPct = capTons > 0 ? Math.min(100, Math.round((curTons / capTons) * 100)) : 0;
              return (
                <>
                  <div className="tsd-pax-head">
                    <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      {comm ? <FreightCommodityIcon commodityId={comm.id} size={14} /> : null}
                      Muatan Kargo
                    </h3>
                    <span className="tsd-pax-total mono" style={{ color: '#b45309' }}>
                      {curTons}/{capTons} t
                    </span>
                  </div>
                  <div className="tsd-occ-bar-track is-lg" aria-hidden="true">
                    <div
                      className="tsd-occ-bar-fill"
                      style={{ width: `${cargoPct}%`, background: '#d97706' }}
                    />
                  </div>
                  <div className="tsd-freight-chips mono">
                    <span>{comm?.shortName ?? 'Kosong'}</span>
                    {train.secondaryLocoSpecId && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <DoubleTractionIcon size={11} /> 2× Loko
                      </span>
                    )}
                  </div>
                </>
              );
            })()
          ) : (
            (() => {
              const totalCap = seats.isElectricEmu
                ? seats.totalCommuterCapacity ?? seats.totalSeats
                : seats.totalSeats;
              const totalPct =
                totalCap > 0 ? Math.min(100, Math.round((passengers / totalCap) * 100)) : 0;
              const totalToneColor =
                totalCap > 0 && passengers > totalCap
                  ? 'var(--vermilion)'
                  : totalPct >= 88
                    ? 'var(--rail-orange)'
                    : 'var(--cobalt)';
              const paxRows = seats.isElectricEmu
                ? ([
                    ['DUDUK', Math.min(passengers, seats.totalSeats), seats.totalSeats, 'economy'],
                    [
                      'BERDIRI',
                      Math.max(0, passengers - seats.totalSeats),
                      seats.standingCapacity ?? 0,
                      'executive',
                    ],
                  ] as const)
                : ([
                    ['EKO', economy, seats.economySeats, 'economy'],
                    ['EKS', executive, seats.executiveSeats, 'executive'],
                    ['LUX', luxury, seats.luxurySeats, 'luxury'],
                  ] as const);

              return (
                <>
                  <div className="tsd-pax-head">
                    <div className="tsd-pax-title-group">
                      <h3>Pax onboard</h3>
                      {seats.isElectricEmu && (
                        <span className="tsd-sf-pill mono">
                          SF{1 + train.carriageSpecIds.length}
                        </span>
                      )}
                    </div>
                    <span className="tsd-pax-total mono">
                      {passengers}/{totalCap}
                    </span>
                  </div>
                  <div
                    className="tsd-occ-bar-track is-lg"
                    role="progressbar"
                    aria-label="Keterisian penumpang"
                    aria-valuenow={passengers}
                    aria-valuemin={0}
                    aria-valuemax={totalCap}
                  >
                    <div
                      className="tsd-occ-bar-fill"
                      style={{ width: `${totalPct}%`, background: totalToneColor }}
                    />
                  </div>
                  <div className="tsd-pax-bar-list">
                    {paxRows.map(([label, onboard, capacity, seatClass]) => {
                      const pct =
                        capacity > 0 ? Math.min(100, Math.round((onboard / capacity) * 100)) : 0;
                      return (
                        <div
                          key={label}
                          className={`tsd-pax-bar-row${capacity === 0 ? ' is-empty-cap' : ''}`}
                          data-class={seatClass}
                        >
                          <span className="tsd-pax-bar-label mono">{label}</span>
                          <div className="tsd-occ-bar-track" aria-hidden="true">
                            <div className="tsd-occ-bar-fill" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="tsd-pax-bar-count mono">
                            {onboard}/{capacity}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              );
            })()
          )}
        </div>

        {/* 3-row Maintenance Status + unified Kebersihan & Langsir container */}
        <FleetMaintenanceDetail
          game={game}
          train={train}
          showActions={false}
          layout="rows"
          showCleanliness
        />

        {/* Integrated Compact Manual Control Hub: Emplasemen/Pindah Jalur + Aksi PPKA + Ubah Perjalanan + Penanganan Gangguan/BLB */}
        {(() => {
          const curRoute = train.routeId ? game.routes[train.routeId] : null;
          const isMidTrackQueued =
            train.status === 'waiting_signal' &&
            typeof train.signalStopProgress === 'number' &&
            train.signalStopProgress > 0.02;
          const queuedDestStId =
            isMidTrackQueued && curRoute
              ? train.direction === 1
                ? curRoute.stationIds[train.currentSegmentIndex + 1]
                : curRoute.stationIds[train.currentSegmentIndex]
              : null;
          const controlStId =
            queuedDestStId && game.stations[queuedDestStId]
              ? queuedDestStId
              : train.stablingLocation === 'station_platform' &&
                  train.stagingStationId &&
                  game.stations[train.stagingStationId]
                ? train.stagingStationId
                : train.lastStationId;
          const controlSt = game.stations[controlStId];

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

          const showPosition =
            Boolean(controlSt) &&
            train.status !== 'maintenance' &&
            (isMidTrackQueued ||
              (train.status !== 'running' && (train.status !== 'breakdown' || Boolean(train.blbAtStation))));
          const showLocoSwap =
            evaluateTrainMaintenance(train, game.simTimeSec).isDueOrOverdue &&
            train.status !== 'breakdown';
          const showDisturbance =
            train.status === 'breakdown' ||
            train.signalHoldReason === 'hazard' ||
            (train.delayMin ?? 0) >= 120;

          const canEmergencyRelease =
            train.status === 'waiting_signal' && train.signalHoldReason !== 'hazard' && Boolean(curRoute);
          const canShortTurn =
            Boolean(curRoute) &&
            train.status !== 'maintenance' &&
            train.status !== 'breakdown' &&
            train.status !== 'parked';
          const trainIsKrl = isElectricEmuTrain(train);
          const canQuickDepot =
            Boolean(controlSt) &&
            train.stablingLocation !== 'depot' &&
            train.status !== 'running' &&
            train.status !== 'maintenance' &&
            (train.status !== 'breakdown' || Boolean(train.blbAtStation)) &&
            (trainIsKrl ||
              stationSupportsDepotStabling(controlSt, false) ||
              stationUsesRemoteDepot(controlSt.id));

          const assignedRu = train.assignedRescueUnitId
            ? game.rescueUnits?.[train.assignedRescueUnitId]
            : null;
          const est =
            train.status === 'breakdown' && !assignedRu
              ? estimateRescueDispatch(game, train.id)
              : null;
          const blockingHazard = Object.values(game.trackHazards ?? {}).find(
            (h) =>
              !h.resolved &&
              (h.segmentIds.includes(train.signalBlockedSegId ?? '') || train.blbReason === h.kind)
          );
          const hasBbLocoReady = Object.values(game.stationLocoDepots ?? {}).some((m) =>
            Object.entries(m).some(([lid, qty]) => qty > 0 && Boolean(LOCO_CATALOG[lid]?.floodCapable))
          );
          const paxCount =
            train.passengersOnboard.economy +
            train.passengersOnboard.executive +
            train.passengersOnboard.luxury;

          const quickActionCount = (canEmergencyRelease ? 1 : 0) + (canShortTurn ? 1 : 0);

          return (
            <div
              className={`ops-inset tsd-manual-hub tsd-ppka-card${showDisturbance ? ' has-disturbance' : ''}`}
              aria-label="Kontrol manual PPKA dan perjalanan"
            >
              <div className="tsd-ppka-head">
                <h3>
                  <ShieldAlert
                    size={13}
                    aria-hidden="true"
                    style={{ color: showDisturbance ? 'var(--vermilion)' : 'var(--cobalt)' }}
                  />
                  Kontrol PPKA &amp; Perjalanan
                </h3>
                {train.status === 'breakdown' ? (
                  <span className="ops-chip mono" data-tone="danger">BLB</span>
                ) : train.status === 'waiting_signal' ? (
                  <span className="ops-chip mono" data-tone="warning">ANTRE SINYAL</span>
                ) : null}
              </div>

              {/* Compact BLB & Disturbance Handling inside the unified control hub */}
              {showDisturbance && (
                <div className="tsd-ppka-disturbance">
                  <div className="tsd-ppka-head">
                    <span className="mono" style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--vermilion)' }}>
                      {train.status === 'breakdown' ? 'Penanganan BLB' : 'Penanganan Gangguan'}
                    </span>
                    {est && (
                      <span className="mono" style={{ fontSize: 9, color: 'var(--ink)', fontWeight: 700 }}>
                        {est.rescueUnit.code} · ~{est.etaMin}m · <PriceTag amount={est.dispatchFee} size="xs" />
                      </span>
                    )}
                  </div>
                  {train.blbSummary && (
                    <div style={{ fontSize: 9.5, color: 'var(--ink)', lineHeight: 1.3 }}>
                      {train.blbSummary}
                    </div>
                  )}
                  {assignedRu && assignedRu.status !== 'standby' && (
                    <div className="mono" style={{ fontSize: 9.5, color: 'var(--ink)', fontWeight: 700 }}>
                      {assignedRu.code}:{' '}
                      {assignedRu.status === 'recovering'
                        ? `Evakuasi (~${Math.max(1, Math.ceil(assignedRu.timerSimSec / 60))} mnt)`
                        : `Menuju lokasi dari Depo ${game.stations[assignedRu.homeDepotStationId]?.code ?? assignedRu.homeDepotStationId}`}
                    </div>
                  )}
                  <div className="tsd-ppka-disturbance-actions">
                    {(train.blbReason === 'flood' || blockingHazard?.kind === 'flood') && (
                      <button
                        type="button"
                        className="game-btn success"
                        disabled={!hasBbLocoReady}
                        onClick={() => dispatchFloodLoco(train.id)}
                      >
                        {hasBbLocoReady ? 'Kirim Loko BB' : 'Butuh Loko BB'}
                      </button>
                    )}
                    {blockingHazard && !blockingHazard.autoClearAtSimSec && (
                      <button
                        type="button"
                        className="game-btn primary"
                        onClick={() => dispatchRescueToHazard(blockingHazard.id)}
                      >
                        Kirim NR ({blockingHazard.assignedRescueIds.length})
                      </button>
                    )}
                    {train.status === 'breakdown' && !assignedRu && est && (
                      <button
                        type="button"
                        className="game-btn primary"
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
                        disabled={game.cash < train.breakdownFixCost}
                        onClick={() => repairBreakdown(train.id)}
                      >
                        Evakuasi <PriceTag amount={train.breakdownFixCost} size="xs" />
                      </button>
                    )}
                    {(train.blbPendingPaxResolution || ((train.delayMin ?? 0) >= 120 && paxCount > 0)) && (
                      <>
                        <button
                          type="button"
                          className="game-btn success"
                          onClick={() => resolveStationBlbPassengers(train.id, 'transfer')}
                        >
                          Pindah KA Lain
                        </button>
                        <button
                          type="button"
                          className="game-btn"
                          onClick={() => resolveStationBlbPassengers(train.id, 'refund_bus')}
                        >
                          Refund + Bus
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Compact Emplasemen & Track Switcher (works at station, station BLB, and mid-track ANTRE PERON!) */}
              {showPosition && controlSt && (() => {
                const platCount = getStationPlatformCount(controlSt);
                const occ = getStationPlatformOccupancy(game.trainsets, controlSt.id, train.id);
                const stablingTracks = getStationStablingTracks(controlSt.id);
                const isIdle =
                  train.status === 'parked' || train.status === 'waiting_schedule' || train.status === 'turnaround';
                const closedTracks = isIdle
                  ? null
                  : getTracksOffLimits(controlSt.id, !isFreightTrainset(train));
                const inDepot = train.stablingLocation === 'depot' && !isMidTrackQueued;
                const inBalaiYasa = train.stablingLocation === 'balai_yasa' && !isMidTrackQueued;
                const locKind = inBalaiYasa ? 'balai_yasa' : inDepot ? 'depot' : 'platform';
                const locLabel = isMidTrackQueued
                  ? `ANTRE MASUK ${controlSt.code}`
                  : inBalaiYasa
                    ? 'BALAI YASA'
                    : inDepot
                      ? 'DEPO SINGGAH'
                      : train.stagingStationId && train.stagingStationId !== train.lastStationId
                        ? `SIAP J${train.assignedPlatformTrack ?? 1} → ${game.stations[train.lastStationId]?.code ?? train.lastStationId}`
                        : stablingTracks.includes(train.assignedPlatformTrack ?? 0)
                          ? `STABLING J${train.assignedPlatformTrack}`
                          : `PERON J${train.assignedPlatformTrack ?? 1}`;
                return (
                  <div className="tsd-position-card" aria-label="Posisi stasiun dan peron">
                    <div className="tsd-pos-head">
                      <span className="tsd-pos-square mono" data-kind={locKind}>
                        {controlSt.code}
                      </span>
                      <div className="tsd-pos-meta">
                        <strong>{controlSt.name}</strong>
                        <span className="tsd-pos-badge mono" data-kind={locKind}>
                          {locLabel}
                        </span>
                      </div>
                    </div>
                    <div className="tsd-pos-tracks">
                      <span className="tsd-pos-tracks-label">
                        {isMidTrackQueued ? 'Tarik ke Jalur' : 'Pindah Jalur'}
                      </span>
                      <div className="tsd-track-grid">
                        {Array.from({ length: platCount }, (_, i) => i + 1).map((tNo) => {
                          const busy = occ.has(tNo);
                          const isStabling = stablingTracks.includes(tNo);
                          const isClosed = closedTracks?.has(tNo) ?? false;
                          let tileTitle = `Pindahkan rangkaian ke Jalur ${tNo}`;
                          if (busy) tileTitle = `Jalur ${tNo} terisi`;
                          else if (isClosed) tileTitle = `Jalur ${tNo} tidak punya peron untuk naik turun penumpang`;
                          else if (isStabling) tileTitle = `Simpan rangkaian di jalur stabling ${tNo}`;
                          else if (isMidTrackQueued) tileTitle = `Tarik rangkaian masuk ke Jalur ${tNo} ${controlSt.code}`;
                          const isCurrent =
                            !isMidTrackQueued && !inDepot && !inBalaiYasa && train.assignedPlatformTrack === tNo;
                          return (
                            <button
                              key={tNo}
                              type="button"
                              className={`tsd-track-tile mono${isCurrent ? ' active' : ''}`}
                              disabled={busy || isCurrent || isClosed}
                              title={tileTitle}
                              onClick={() => switchTrainPlatformTrack(train.id, tNo)}
                            >
                              J{tNo}
                            </button>
                          );
                        })}
                        {canQuickDepot && (
                          <button
                            type="button"
                            className="tsd-track-tile mono is-depot"
                            title="Langsir darurat ke Depo agar jalur utama kosong"
                            onClick={() => shuntTrainBetweenDepotAndPlatform(train.id, 'depot')}
                          >
                            Depo
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Symmetrical 2-Column PPKA Quick-Intervention Row */}
              {quickActionCount > 0 && (
                <div className={`tsd-ppka-actions${quickActionCount === 1 ? ' is-single' : ''}`}>
                  {canEmergencyRelease && (
                    <button
                      type="button"
                      className="game-btn success"
                      title="Berikan Semboyan 6 (Izin Berjalan Hati-Hati) untuk mengurai antrean sinyal/peron"
                      onClick={() => ppkaEmergencyReleaseTrain(train.id)}
                    >
                      <Play size={11} /> Izin Hati-Hati (S6)
                    </button>
                  )}
                  {canShortTurn && (
                    <button
                      type="button"
                      className="game-btn"
                      title="Rekayasa pola operasi: putar balik arah rangkaian di posisi/stasiun saat ini"
                      onClick={() => shortTurnTrain(train.id)}
                    >
                      <RotateCcw size={11} /> Putar Balik
                    </button>
                  )}
                </div>
              )}

              {/* Full-Width Centered Journey Plan Control */}
              <TrainJourneyPlan game={game} train={train} compact />

              {showLocoSwap && (
                <div
                  style={{
                    padding: '7px 9px',
                    borderRadius: 10,
                    background: 'var(--rail-orange-soft)',
                    border: '1px solid var(--rail-orange)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <span className="mono" style={{ fontSize: 9.5, fontWeight: 800, color: '#b45309' }}>
                    Loko {terminusSt?.code ?? terminusId}
                  </span>
                  {!readySpareLocoId ? (
                    <button
                      type="button"
                      className="game-btn primary"
                      style={{ fontSize: 9.5, padding: '4px 9px' }}
                      onClick={() => deployLocoToStationDepot(train.locoSpecId, terminusId)}
                    >
                      1. Taruh {LOCO_CATALOG[train.locoSpecId]?.code ?? train.locoSpecId}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="game-btn success"
                      style={{ fontSize: 9.5, padding: '4px 9px' }}
                      onClick={() => swapTrainsetLocoAtTerminus(train.id, readySpareLocoId)}
                    >
                      2. Ganti {LOCO_CATALOG[readySpareLocoId]?.code ?? readySpareLocoId}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {seats.hasDining && (() => {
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
                  className="game-btn primary"
                  style={{ fontSize: 10.5, padding: '5px 12px' }}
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
                          Berhenti {stop.dwellMin}m
                          {stop.dwellReason ? ` · ${stop.dwellReason}` : ''}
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

const RESCUE_LIVERY_OPTIONS: Array<{ id: LiveryStyle; label: string }> = [
  { id: 'vintage', label: 'Kuning NR' },
  { id: 'modern', label: 'Modern' },
  { id: 'stainless', label: 'Stainless' },
  { id: 'plain', label: 'Polos' },
];

function RescueTrainDetails({ game, rescueUnit }: { game: GameState; rescueUnit: RescueUnit }) {
  const isFollowing = useGameStore((s) => s.followTrainId === rescueUnit.id);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const dispatchRescueUnit = useGameStore((s) => s.dispatchRescueUnit);
  const dispatchRescueToHazard = useGameStore((s) => s.dispatchRescueToHazard);
  const relocateRescueUnit = useGameStore((s) => s.relocateRescueUnit);
  const updateRescueUnit = useGameStore((s) => s.updateRescueUnit);

  const consist = useMemo(() => getRescueUnitConsist(rescueUnit), [rescueUnit]);
  const displayTrain = useMemo(
    () => rescueUnitToDisplayTrainset(game, rescueUnit),
    [game, rescueUnit]
  );

  const [editDraft, setEditDraft] = useState<TrainsetEditDraft | null>(null);
  const showEditor = editDraft !== null;

  const previewTrain: Trainset = editDraft
    ? {
        ...displayTrain,
        name: editDraft.name.trim() || rescueUnit.name,
        livery: editDraft.livery,
        locoSpecId: editDraft.locoSpecId,
        carriageSpecIds: editDraft.carriageSpecIds,
      }
    : displayTrain;

  const homeDepot = game.stations[rescueUnit.homeDepotStationId];
  const currentSt = game.stations[rescueUnit.currentStationId];
  const targetTrain = rescueUnit.targetTrainsetId
    ? game.trainsets[rescueUnit.targetTrainsetId]
    : undefined;
  const targetHazard = rescueUnit.targetHazardId
    ? game.trackHazards?.[rescueUnit.targetHazardId]
    : undefined;
  const destStationId =
    rescueUnit.pathStationIds[rescueUnit.pathStationIds.length - 1] ?? rescueUnit.homeDepotStationId;
  const destStation = game.stations[destStationId];
  const originStationId = rescueUnit.pathStationIds[0] ?? rescueUnit.homeDepotStationId;
  const originStation = game.stations[originStationId];

  const statusMeta =
    rescueUnit.status === 'en_route'
      ? { label: 'MENUJU LOKASI · PRIORITAS #1', tone: 'alert' as const }
      : rescueUnit.status === 'recovering'
        ? { label: 'SEDANG EVAKUASI', tone: 'alert' as const }
        : rescueUnit.status === 'returning'
          ? { label: 'KEMBALI KE DEPO', tone: 'active' as const }
          : { label: 'SIAGA DI DEPO', tone: 'ready' as const };

  const missionProgressPct =
    rescueUnit.status === 'en_route' || rescueUnit.status === 'returning'
      ? Math.round(
          ((rescueUnit.currentPathIndex + rescueUnit.segmentProgress) /
            Math.max(1, rescueUnit.pathSegmentIds.length)) *
            100
        )
      : rescueUnit.status === 'recovering'
        ? 100
        : 0;

  const activeBreakdowns = useMemo(
    () => Object.values(game.trainsets).filter((t) => t.status === 'breakdown'),
    [game.trainsets]
  );
  const activeHazards = useMemo(
    () =>
      Object.values(game.trackHazards ?? {}).filter(
        (h) => !h.resolved && h.kind !== 'flood'
      ),
    [game.trackHazards]
  );
  const eligibleDepots = useMemo(() => getEligibleRescueDepotStations(game), [game]);

  const toggleEditor = () => {
    sfx.click();
    if (showEditor) {
      setEditDraft(null);
    } else {
      setEditDraft({
        name: rescueUnit.name,
        livery: consist.livery,
        locoSpecId: consist.locoSpecId,
        carriageSpecIds: [...consist.carriageSpecIds],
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
    if (!editDraft || editDraft.carriageSpecIds.length <= 1) return;
    sfx.click();
    setEditDraft({
      ...editDraft,
      carriageSpecIds: editDraft.carriageSpecIds.filter((_, i) => i !== idx),
    });
  };

  const addDraftCarriage = (specId: string) => {
    if (!editDraft || editDraft.carriageSpecIds.length >= 5) return;
    sfx.click();
    setEditDraft({
      ...editDraft,
      carriageSpecIds: [...editDraft.carriageSpecIds, specId],
    });
  };

  const handleSaveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDraft || editDraft.carriageSpecIds.length === 0) return;
    sfx.click();
    updateRescueUnit(rescueUnit.id, {
      name: editDraft.name.trim() || rescueUnit.name,
      livery: editDraft.livery,
      locoSpecId: editDraft.locoSpecId,
      carriageSpecIds: editDraft.carriageSpecIds,
    });
    setEditDraft(null);
  };

  const locoSpec = LOCO_CATALOG[consist.locoSpecId] ?? LOCO_CATALOG.CC201;

  return (
    <aside
      className={`train-side-drawer tsd-rescue-drawer${showEditor ? ' is-editing' : ''}`}
      aria-label={`Detail kereta penolong ${rescueUnit.name}`}
    >
      <section className="tsd-identity" aria-label="Identitas kereta penolong">
        <div className="tsd-identity-top">
          <div className="tsd-identity-name">
            <span className="tsd-rescue-pill mono" data-tone={statusMeta.tone}>
              <ShieldAlert size={11} /> {statusMeta.label}
            </span>
            <h2>{previewTrain.name}</h2>
            <p className="mono">
              {rescueUnit.code} · Depo {homeDepot?.code ?? rescueUnit.homeDepotStationId}
              {currentSt && rescueUnit.status !== 'standby' ? ` · Posisi ${currentSt.code}` : ''}
            </p>
          </div>
          <div className="tsd-actions">
            <button
              className={`game-btn${isFollowing ? ' primary' : ''}`}
              type="button"
              aria-label="Ikuti kereta penolong"
              aria-pressed={isFollowing}
              title={isFollowing ? 'Lepas ikuti kereta' : 'Ikuti di peta'}
              onClick={() => {
                sfx.click();
                setFollowTrainId(isFollowing ? null : rescueUnit.id);
              }}
            >
              <Eye size={14} />
            </button>
            <button
              className={`game-btn${showEditor ? ' primary' : ''}`}
              type="button"
              aria-label="Edit rangkaian penolong"
              title="Ubah nama, lokomotif & sarana penolong"
              aria-expanded={showEditor}
              onClick={toggleEditor}
            >
              <Pencil size={13} />
            </button>
            <button
              className="panel-close light-bg"
              type="button"
              aria-label="Tutup detail kereta penolong"
              onClick={() => {
                sfx.click();
                setSelectedTrainId(null);
              }}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <ConsistCarousel
          train={previewTrain}
          editMode={showEditor}
          onMoveCarriage={moveDraftCarriage}
          onRemoveCarriage={removeDraftCarriage}
        />

        {showEditor && editDraft && (
          <form className="tsd-editor" onSubmit={handleSaveEditor}>
            <label className="tsd-editor-field">
              <span className="tsd-control-label">Nama rangkaian evakuasi</span>
              <input
                type="text"
                className="game-input"
                maxLength={32}
                value={editDraft.name}
                onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
              />
            </label>

            <div>
              <span className="tsd-control-label">Lokomotif penarik</span>
              <div className="tsd-rescue-chip-grid">
                {RESCUE_EDITABLE_LOCO_IDS.map((lid) => {
                  const lSpec = LOCO_CATALOG[lid];
                  if (!lSpec) return null;
                  const active = editDraft.locoSpecId === lid;
                  return (
                    <button
                      key={lid}
                      type="button"
                      className={`game-btn${active ? ' primary' : ''}`}
                      onClick={() => {
                        sfx.click();
                        setEditDraft({ ...editDraft, locoSpecId: lid });
                      }}
                    >
                      {lSpec.code}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="tsd-control-label">Livery rangkaian</span>
              <div className="tsd-rescue-chip-grid">
                {RESCUE_LIVERY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`game-btn${editDraft.livery === opt.id ? ' primary' : ''}`}
                    onClick={() => {
                      sfx.click();
                      setEditDraft({ ...editDraft, livery: opt.id });
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="tsd-editor-row-head">
                <span className="tsd-control-label" style={{ marginBottom: 0 }}>
                  Tambah sarana penolong
                </span>
                <span className="ops-chip mono">{editDraft.carriageSpecIds.length}/5 unit</span>
              </div>
              <div className="tsd-rescue-chip-grid">
                {RESCUE_EDITABLE_CARRIAGE_IDS.map((cid) => {
                  const rSpec = MAINTENANCE_RESCUE_CATALOG[cid];
                  const cSpec = CARRIAGE_CATALOG[cid];
                  const code = rSpec?.code ?? cSpec?.code ?? cid;
                  return (
                    <button
                      key={cid}
                      type="button"
                      className="game-btn"
                      disabled={editDraft.carriageSpecIds.length >= 5}
                      onClick={() => addDraftCarriage(cid)}
                    >
                      <Plus size={10} /> {code}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="tsd-control-row">
              <button
                type="button"
                className="game-btn"
                style={{ flex: 1 }}
                onClick={() => {
                  sfx.click();
                  setEditDraft(null);
                }}
              >
                Batal
              </button>
              <button type="submit" className="game-btn primary" style={{ flex: 1 }}>
                <Check size={11} /> Simpan
              </button>
            </div>
          </form>
        )}
      </section>

      {rescueUnit.status !== 'standby' && (
        <section className="tsd-endpoints" aria-label="Rute misi evakuasi">
          <div>
            <strong className="mono">{originStation?.code ?? rescueUnit.homeDepotStationId}</strong>
            <span>{originStation?.name ?? 'Depo Induk'}</span>
          </div>
          <div className="tsd-route-bridge" aria-hidden="true">
            <span className="tsd-route-dots">
              <ArrowRight size={14} />
            </span>
            <span className="tsd-route-duration mono">{missionProgressPct}%</span>
          </div>
          <div>
            <strong className="mono">{destStation?.code ?? rescueUnit.currentStationId}</strong>
            <span>{destStation?.name ?? 'Lokasi Insiden'}</span>
          </div>
        </section>
      )}

      <section className="tsd-journey" aria-label="Telemetri rangkaian penolong">
        <div className="tsd-gauges">
          <TrainGauge
            label="Kecepatan"
            value={Math.round(consist.currentSpeedKmh)}
            max={Math.max(80, rescueUnit.speedKmh)}
            unit="km/j"
          />
          <TrainGauge
            label="Kondisi"
            value={Math.round(consist.condition)}
            max={100}
            unit="%"
            warning={consist.condition < 65}
          />
        </div>

        <dl className="tsd-rescue-specs">
          <div>
            <dt>Lokomotif</dt>
            <dd className="mono">{locoSpec.code}</dd>
          </div>
          <div>
            <dt>Formasi</dt>
            <dd className="mono">1 Loko + {consist.carriageSpecIds.length} Sarana</dd>
          </div>
          <div>
            <dt>Panjang</dt>
            <dd className="mono">{consist.totalLengthM} m</dd>
          </div>
          <div>
            <dt>Evakuasi</dt>
            <dd className="mono">{rescueUnit.rescuesCompleted}× · {Math.round(consist.totalKm)} km</dd>
          </div>
        </dl>

        {rescueUnit.status === 'recovering' && (
          <div className="tsd-rescue-mission-box">
            <div className="tsd-rescue-mission-head">
              <strong>Evakuasi di Lokasi Berlangsung</strong>
              <span className="mono">Sisa ~{Math.max(1, Math.ceil(rescueUnit.timerSimSec / 60))} mnt</span>
            </div>
            {targetTrain && (
              <button
                type="button"
                className="game-btn"
                onClick={() => {
                  sfx.click();
                  setSelectedTrainId(targetTrain.id);
                  setFollowTrainId(targetTrain.id);
                }}
              >
                <TrainFront size={12} /> Lihat Target: {targetTrain.name}
              </button>
            )}
            {targetHazard && (
              <span className="mono" style={{ fontSize: 10, color: 'var(--muted)' }}>
                Normalisasi jalur: {targetHazard.title}
              </span>
            )}
          </div>
        )}

        {(rescueUnit.status === 'en_route' || rescueUnit.status === 'returning') && (
          <div className="tsd-rescue-mission-box">
            <div className="tsd-rescue-mission-head">
              <strong>
                {rescueUnit.status === 'en_route'
                  ? 'Prioritas #1 Menuju Insiden'
                  : `Kembali ke Depo ${homeDepot?.code ?? rescueUnit.homeDepotStationId}`}
              </strong>
              <span className="mono">{missionProgressPct}%</span>
            </div>
            <div className="meter-track" style={{ height: 6 }}>
              <div
                className="meter-fill"
                style={{ width: `${Math.max(4, missionProgressPct)}%`, background: '#d97706' }}
              />
            </div>
            {targetTrain && rescueUnit.status === 'en_route' && (
              <button
                type="button"
                className="game-btn"
                onClick={() => {
                  sfx.click();
                  setSelectedTrainId(targetTrain.id);
                  setFollowTrainId(targetTrain.id);
                }}
              >
                <TrainFront size={12} /> Target BLB: {targetTrain.name}
              </button>
            )}
          </div>
        )}
      </section>

      <section className="tsd-journey tsd-rescue-ops" aria-label="Fungsi khusus evakuasi">
        <div className="tsd-rescue-ops-head">
          <strong>Operasi Evakuasi Khusus</strong>
          <span className="ops-chip mono" data-tone={rescueUnit.status === 'standby' ? 'positive' : 'warning'}>
            {rescueUnit.status === 'standby' ? 'Siap Kerah' : 'Bertugas'}
          </span>
        </div>

        {activeBreakdowns.length > 0 && (
          <div className="tsd-rescue-target-list">
            <span className="tsd-control-label">KA Gangguan / BLB ({activeBreakdowns.length})</span>
            {activeBreakdowns.map((bt) => {
              const est =
                rescueUnit.status === 'standby'
                  ? estimateRescueDispatch(game, bt.id, rescueUnit.id)
                  : null;
              const isAssignedHere = rescueUnit.targetTrainsetId === bt.id;
              const otherAssigned = Object.values(game.rescueUnits ?? {}).find(
                (other) => other.id !== rescueUnit.id && other.targetTrainsetId === bt.id && other.status !== 'standby'
              );
              return (
                <div key={bt.id} className="tsd-rescue-target-row">
                  <div className="tsd-rescue-target-info">
                    <strong>{bt.name}</strong>
                    <span className="mono">
                      {isAssignedHere
                        ? 'Ditangani unit ini'
                        : otherAssigned
                          ? `Ditangani ${otherAssigned.code}`
                          : est
                            ? `${Math.round(est.distanceKm)} km · ~${est.etaMin} mnt`
                            : `Stasiun ${game.stations[bt.lastStationId]?.code ?? bt.lastStationId}`}
                    </span>
                  </div>
                  {rescueUnit.status === 'standby' && !otherAssigned && est ? (
                    <button
                      type="button"
                      className="game-btn primary"
                      disabled={game.cash < est.dispatchFee}
                      onClick={() => {
                        sfx.horn();
                        dispatchRescueUnit(bt.id, rescueUnit.id);
                      }}
                    >
                      Kerahkan <PriceTag amount={est.dispatchFee} size="xs" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="game-btn"
                      onClick={() => {
                        sfx.click();
                        setSelectedTrainId(bt.id);
                        setFollowTrainId(bt.id);
                      }}
                    >
                      Lihat
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeHazards.length > 0 && (
          <div className="tsd-rescue-target-list">
            <span className="tsd-control-label">Insiden Jalur ({activeHazards.length})</span>
            {activeHazards.map((hz) => {
              const isAssignedHere = rescueUnit.targetHazardId === hz.id;
              const otherAssigned = Object.values(game.rescueUnits ?? {}).find(
                (other) => other.id !== rescueUnit.id && other.targetHazardId === hz.id && other.status !== 'standby'
              );
              return (
                <div key={hz.id} className="tsd-rescue-target-row">
                  <div className="tsd-rescue-target-info">
                    <strong>{hz.title}</strong>
                    <span className="mono">
                      {isAssignedHere
                        ? 'Ditangani unit ini'
                        : otherAssigned
                          ? `Ditangani ${otherAssigned.code}`
                          : 'Butuh evakuasi NR'}
                    </span>
                  </div>
                  {rescueUnit.status === 'standby' && !otherAssigned && (
                    <button
                      type="button"
                      className="game-btn primary"
                      disabled={game.cash < RESCUE_DISPATCH_FEE}
                      onClick={() => {
                        sfx.horn();
                        dispatchRescueToHazard(hz.id, rescueUnit.id);
                      }}
                    >
                      Evakuasi <PriceTag amount={RESCUE_DISPATCH_FEE} size="xs" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeBreakdowns.length === 0 && activeHazards.length === 0 && rescueUnit.status === 'standby' && (
          <div className="tsd-rescue-empty mono">
            Jaringan normal · {rescueUnit.code} siaga penuh di Depo {homeDepot?.name ?? rescueUnit.homeDepotStationId}.
          </div>
        )}

        {rescueUnit.status === 'standby' && eligibleDepots.length > 1 && (
          <label className="tsd-rescue-relocate">
            <span className="tsd-control-label">
              <Building2 size={11} /> Depo Induk Penempatan
            </span>
            <select
              className="game-input"
              aria-label="Depo induk kereta penolong"
              value={rescueUnit.homeDepotStationId}
              onChange={(e) => {
                sfx.click();
                relocateRescueUnit(rescueUnit.id, e.target.value);
              }}
            >
              {eligibleDepots.map((st) => (
                <option key={st.id} value={st.id}>
                  Depo {st.code} — {st.name}
                </option>
              ))}
            </select>
          </label>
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
  const rescueUnit = selectedTrainId ? game?.rescueUnits?.[selectedTrainId] : undefined;

  if (activePanel !== null || !game) return null;
  if (train) return <TrainDetails key={train.id} game={game} train={train} />;
  if (rescueUnit) return <RescueTrainDetails key={rescueUnit.id} game={game} rescueUnit={rescueUnit} />;
  return null;
}
