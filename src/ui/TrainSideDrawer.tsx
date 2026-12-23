import { useLayoutEffect, useRef, useState } from 'react';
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
  getSegmentBlockCount,
  getSignalHoldLabel,
  getStationPlatformCount,
  getStationPlatformOccupancy,
  getTrainAssignedRouteIds,
  getBatchTrainsetBuildCostBreakdown,
  getTrainsetEditCostBreakdown,
  resolveNearestUnlockedBalaiYasa,
  stationSupportsDepotStabling,
  stationUsesRemoteDepot,
} from '../sim/engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../sim/javaData';
import {
  isCarriageUnlockedByResearch,
  isLocoUnlockedByResearch,
} from '../sim/researchTree';
import type { GameState, LiveryStyle, Trainset } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { formatRupiahCompact } from './format';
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

function ConsistCarousel({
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
            <div className="tsd-editor-empty">Belum ada gerbong. Pilih dari katalog di bawah.</div>
          ) : (
            train.carriageSpecIds.map((specId, idx) => {
              const spec = CARRIAGE_CATALOG[specId];
              const trainmark = train.carriageConfigs?.[idx]?.trainmark;
              return (
                <div key={`${specId}_${idx}`} className="tsd-visual-unit-card">
                  <div className="tsd-visual-unit-art">
                    <RealTrainUnitSvg
                      kind={isFreightCarriageSpec(spec) ? 'wagon' : 'coach'}
                      specId={specId}
                      livery={train.livery}
                      trainmark={trainmark}
                      title={spec?.name ?? specId}
                      view="side-card"
                      hideBadge
                    />
                  </div>
                  <div className="tsd-visual-unit-bar">
                    <span className="mono tsd-visual-unit-code" title={trainmark ?? spec?.code ?? specId}>
                      #{idx + 1} {trainmark ?? spec?.code ?? specId}
                    </span>
                    <div className="tsd-editor-car-actions">
                      <button
                        type="button"
                        className="tsd-mini-icon-btn"
                        aria-label={`Geser ${spec?.code ?? specId} ke belakang`}
                        title="Geser ke arah ekor"
                        disabled={idx === 0}
                        onClick={() => onMoveCarriage?.(idx, -1)}
                      >
                        <ArrowLeft size={10} />
                      </button>
                      <button
                        type="button"
                        className="tsd-mini-icon-btn"
                        aria-label={`Geser ${spec?.code ?? specId} ke depan`}
                        title="Geser mendekati lokomotif"
                        disabled={idx === train.carriageSpecIds.length - 1}
                        onClick={() => onMoveCarriage?.(idx, 1)}
                      >
                        <ArrowRight size={10} />
                      </button>
                      <button
                        type="button"
                        className="tsd-mini-icon-btn danger"
                        aria-label={`Lepas ${spec?.code ?? specId}`}
                        title="Lepas ke Gudang Depo"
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
        const unitKind = isRearCab
          ? 'loco'
          : isFreightCarriageSpec(CARRIAGE_CATALOG[specId])
            ? 'wagon'
            : 'coach';
        return (
          <RealTrainUnitSvg
            key={idx}
            kind={unitKind}
            specId={isRearCab ? train.locoSpecId : specId}
            livery={train.livery}
            title={CARRIAGE_CATALOG[specId]?.name ?? specId}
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
            Kas kurang ({formatRupiahCompact(costInfo.cashCost)})
          </div>
        ) : (
          <div className="mono tsd-editor-cost">
            {costInfo.cashCost > 0
              ? `Biaya ${formatRupiahCompact(costInfo.cashCost)}`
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
  const [editDraft, setEditDraft] = useState<TrainsetEditDraft | null>(null);
  const [showDuplicateBar, setShowDuplicateBar] = useState(false);
  const [dupQty, setDupQty] = useState(1);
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
  const seats = computeConsistMetrics(train.locoSpecId, train.carriageSpecIds);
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
          <ArrowRight size={21} aria-hidden="true" />
          <div>
            <strong className="mono">{destination?.code ?? '-'}</strong>
            {destination && <span>{destination.name}</span>}
          </div>
        </section>
      )}

      <section className="tsd-journey" aria-label="Informasi perjalanan">
        <dl className="tsd-times">
          <div>
            <dt title="Jadwal keberangkatan GAPEKA">Keberangkatan</dt>
            <dd className="mono">{origin ? telemetry.scheduledDepartureHHMM : '-'}</dd>
          </div>
          <div>
            <dt title="Perkiraan tiba di tujuan (dan jadwal GAPEKA)">Kedatangan</dt>
            <dd className="mono">
              {origin ? telemetry.etaTerminusHHMM : '-'}
              {origin && telemetry.liveDelayMin >= 1 && (
                <small className="tsd-sched-ref">GAPEKA {telemetry.scheduledTerminusHHMM}</small>
              )}
            </dd>
          </div>
          {origin && telemetry.liveDelayMin >= 1 && (
            <div className="tsd-delay">
              <dt>
                Keterlambatan
                <strong className="mono tsd-delay-mins">
                  +{telemetry.liveDelayMin} mnt
                </strong>
              </dt>
              <dd>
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
                  train.signalHoldReason && <span>{getSignalHoldLabel(train.signalHoldReason)}</span>
                )}
              </dd>
            </div>
          )}
          {train.activeShuntRun && (
            <div className="tsd-ontime-row">
              <dt>Status Langsir</dt>
              <dd className="mono" style={{ color: '#0369a1', fontWeight: 800 }}>
                {telemetry.trackConditionLabel} · {telemetry.effectiveSpeedKmh} km/j
              </dd>
            </div>
          )}
          {origin && telemetry.liveDelayMin === 0 && train.status === 'running' && (
            <div className="tsd-ontime-row">
              <dt>Ketepatan GAPEKA</dt>
              <dd className="mono">{telemetry.delayDiagnosis.statusLabel}</dd>
            </div>
          )}
          {(train.status === 'running' || train.status === 'waiting_signal') && train.routeId && game.routes[train.routeId] && (() => {
            const activeRt = game.routes[train.routeId!];
            const curSeg = game.segments[activeRt.segmentIds[train.currentSegmentIndex]];
            const blkCount = curSeg ? getSegmentBlockCount(curSeg) : 1;
            const blkIdx = Math.min(blkCount, (train.currentBlockIndex ?? 0) + 1);
            const asp =
              train.status === 'waiting_signal'
                ? 'red'
                : train.activeSignalAspect ?? 'green';
            const aspColor =
              asp === 'red' ? '#ef4444' : asp === 'yellow' ? '#f59e0b' : '#22c55e';
            const aspText =
              asp === 'red'
                ? 'Semboyan 7 (Berhenti)'
                : asp === 'yellow'
                  ? 'Semboyan 6 (Hati-hati)'
                  : 'Semboyan 5 (Aman)';
            return (
              <div className="tsd-ontime-row">
                <dt>Aspek Jalur</dt>
                <dd className="mono" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 5 }}>
                  <span
                    style={{
                      display: 'inline-block',
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: aspColor,
                      boxShadow: `0 0 6px ${aspColor}`,
                    }}
                  />
                  <span>{aspText}</span>
                  {curSeg && (
                    <span style={{ color: 'var(--muted)' }}>
                      · {curSeg.isDoubleTrack ? 'Ganda' : 'Tunggal'} ({blkIdx}/{blkCount})
                    </span>
                  )}
                  {train.approachingPlatformTrack ? (
                    <span style={{ color: 'var(--cobalt)', fontWeight: 800 }}>
                      · Masuk J{train.approachingPlatformTrack}
                    </span>
                  ) : null}
                  {train.status === 'waiting_signal' && train.signalQueuePosition ? (
                    <span style={{ color: 'var(--vermilion)', fontWeight: 800 }}>
                      · Antrean #{train.signalQueuePosition}
                    </span>
                  ) : null}
                </dd>
              </div>
            );
          })()}
        </dl>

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
                padding: '8px 10px',
                borderColor: 'rgba(2, 132, 199, 0.35)',
                background: 'rgba(2, 132, 199, 0.08)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10.5, fontWeight: 800, color: '#0369a1' }}>
                <Zap size={13} /> Traksi LAA 1500V DC
              </div>
              <div className="mono" style={{ fontSize: 12, fontWeight: 800, color: 'var(--ink)' }}>
                {seats.electricityKwhPerKm ?? 0} kWh · km
              </div>
              <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                Bebas Solar{(LOCO_CATALOG[train.locoSpecId]?.regenBrakingPct ?? 0) > 0 ? ` · Regen -${LOCO_CATALOG[train.locoSpecId]?.regenBrakingPct}%` : ''}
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
              return (
                <>
                  <div className="ops-section-heading">
                    <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      {comm ? <FreightCommodityIcon commodityId={comm.id} size={14} /> : null}
                      Muatan Kargo
                    </h3>
                    <span className="ops-chip mono" style={{ color: '#b45309' }}>
                      {Math.round(onboard?.tons ?? 0)}{' '}
                      <small>dari {freightMetrics.cargoCapacityTons} ton</small>
                    </span>
                  </div>
                  <dl className="tsd-pax-classes">
                    <div>
                      <dt>KOMODITAS</dt>
                      <dd className="mono">{comm?.shortName ?? 'Kosong'}</dd>
                    </div>
                    <div>
                      <dt>TRAKSI</dt>
                      <dd className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        {train.secondaryLocoSpecId ? (
                          <>
                            <DoubleTractionIcon size={12} /> 2× Loko
                          </>
                        ) : (
                          '1× Loko'
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>TERKIRIM</dt>
                      <dd className="mono">
                        {Math.round(train.totalTonsDelivered ?? 0).toLocaleString('id-ID')}t
                      </dd>
                    </div>
                  </dl>
                </>
              );
            })()
          ) : (
            <>
              <div className="ops-section-heading">
                <h3>Pax onboard</h3>
                <span className="ops-chip mono">
                  {passengers}{' '}
                  <small>
                    dari {seats.isElectricEmu ? (seats.totalCommuterCapacity ?? seats.totalSeats) : seats.totalSeats}
                  </small>
                </span>
              </div>
              {seats.isElectricEmu ? (
                <dl className="tsd-pax-classes">
                  <div data-class="economy">
                    <dt>DUDUK</dt>
                    <dd className="mono">
                      {Math.min(passengers, seats.totalSeats)} <small>dari {seats.totalSeats}</small>
                    </dd>
                  </div>
                  <div data-class="executive">
                    <dt>BERDIRI</dt>
                    <dd className="mono">
                      {Math.max(0, passengers - seats.totalSeats)} <small>dari {seats.standingCapacity ?? 0}</small>
                    </dd>
                  </div>
                  <div data-class="luxury">
                    <dt>SF</dt>
                    <dd className="mono">
                      SF{1 + train.carriageSpecIds.length} <small>EMU</small>
                    </dd>
                  </div>
                </dl>
              ) : (
                <dl className="tsd-pax-classes">
                  {(
                    [
                      ['EKO', economy, seats.economySeats, 'economy'],
                      ['EKS', executive, seats.executiveSeats, 'executive'],
                      ['LUX', luxury, seats.luxurySeats, 'luxury'],
                    ] as const
                  ).map(([label, onboard, capacity, seatClass]) => (
                    <div key={label} data-class={seatClass}>
                      <dt>{label}</dt>
                      <dd className="mono">
                        {onboard} <small>dari {capacity}</small>
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </>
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
          const controlStId = queuedDestStId && game.stations[queuedDestStId] ? queuedDestStId : train.lastStationId;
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

          return (
            <div
              className="ops-inset tsd-manual-hub"
              aria-label="Kontrol manual PPKA dan perjalanan"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                padding: '7px 8px',
                borderColor: showDisturbance ? 'var(--vermilion)' : undefined,
              }}
            >
              <div
                className="ops-section-heading"
                style={{ marginBottom: 0, gap: 6, alignItems: 'center' }}
              >
                <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5 }}>
                  <ShieldAlert
                    size={12}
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
                <div
                  style={{
                    padding: '6px 7px',
                    borderRadius: 9,
                    background: 'var(--vermilion-soft)',
                    border: '1px solid var(--vermilion)',
                    display: 'grid',
                    gap: 5,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 4,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span className="mono" style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--vermilion)' }}>
                      {train.status === 'breakdown' ? 'Penanganan BLB' : 'Penanganan Gangguan'}
                    </span>
                    {est && (
                      <span className="mono" style={{ fontSize: 9, color: 'var(--ink)', fontWeight: 700 }}>
                        {est.rescueUnit.code} · ~{est.etaMin}m · {formatRupiahCompact(est.dispatchFee)}
                      </span>
                    )}
                  </div>
                  {train.blbSummary && (
                    <div style={{ fontSize: 9.5, color: 'var(--ink)', lineHeight: 1.25 }}>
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
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {(train.blbReason === 'flood' || blockingHazard?.kind === 'flood') && (
                      <button
                        type="button"
                        className="game-btn success"
                        style={{ fontSize: 9.5, padding: '4px 6px' }}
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
                        style={{ fontSize: 9.5, padding: '4px 6px' }}
                        onClick={() => dispatchRescueToHazard(blockingHazard.id)}
                      >
                        Kirim NR ({blockingHazard.assignedRescueIds.length})
                      </button>
                    )}
                    {train.status === 'breakdown' && !assignedRu && est && (
                      <button
                        type="button"
                        className="game-btn primary"
                        style={{ fontSize: 9.5, padding: '4px 6px' }}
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
                        style={{ fontSize: 9.5, padding: '4px 6px' }}
                        disabled={game.cash < train.breakdownFixCost}
                        onClick={() => repairBreakdown(train.id)}
                      >
                        Evakuasi ({formatRupiahCompact(train.breakdownFixCost)})
                      </button>
                    )}
                    {(train.blbPendingPaxResolution || ((train.delayMin ?? 0) >= 120 && paxCount > 0)) && (
                      <>
                        <button
                          type="button"
                          className="game-btn success"
                          style={{ fontSize: 9.5, padding: '4px 6px' }}
                          onClick={() => resolveStationBlbPassengers(train.id, 'transfer')}
                        >
                          Pindah KA Lain
                        </button>
                        <button
                          type="button"
                          className="game-btn"
                          style={{ fontSize: 9.5, padding: '4px 6px' }}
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
                const inDepot = train.stablingLocation === 'depot' && !isMidTrackQueued;
                const inBalaiYasa = train.stablingLocation === 'balai_yasa' && !isMidTrackQueued;
                const locKind = inBalaiYasa ? 'balai_yasa' : inDepot ? 'depot' : 'platform';
                const locLabel = isMidTrackQueued
                  ? `ANTRE MASUK ${controlSt.code}`
                  : inBalaiYasa
                    ? 'BALAI YASA'
                    : inDepot
                      ? 'DEPO SINGGAH'
                      : `PERON J${train.assignedPlatformTrack ?? 1}`;
                return (
                  <div className="tsd-position-card" aria-label="Posisi stasiun dan peron" style={{ padding: '5px 7px' }}>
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
                          const isCurrent =
                            !isMidTrackQueued && !inDepot && !inBalaiYasa && train.assignedPlatformTrack === tNo;
                          return (
                            <button
                              key={tNo}
                              type="button"
                              className={`tsd-track-tile mono${isCurrent ? ' active' : ''}`}
                              disabled={busy || isCurrent}
                              title={
                                busy
                                  ? `Jalur ${tNo} terisi`
                                  : isMidTrackQueued
                                    ? `Tarik rangkaian masuk ke Jalur ${tNo} ${controlSt.code}`
                                    : `Pindahkan rangkaian ke Jalur ${tNo}`
                              }
                              onClick={() => switchTrainPlatformTrack(train.id, tNo)}
                            >
                              J{tNo}
                            </button>
                          );
                        })}
                        {canQuickDepot && (
                          <button
                            type="button"
                            className="tsd-track-tile mono"
                            style={{ borderColor: 'var(--amber)', color: '#b45309' }}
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

              {/* Compact PPKA Quick-Intervention Row + Ubah Rencana Perjalanan */}
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                {canEmergencyRelease && (
                  <button
                    type="button"
                    className="game-btn success"
                    style={{ fontSize: 9.5, padding: '4px 7px' }}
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
                    style={{ fontSize: 9.5, padding: '4px 7px' }}
                    title="Rekayasa pola operasi: putar balik arah rangkaian di posisi/stasiun saat ini"
                    onClick={() => shortTurnTrain(train.id)}
                  >
                    <RotateCcw size={11} /> Putar Balik
                  </button>
                )}
                <div style={{ flex: '1 1 100%' }}>
                  <TrainJourneyPlan game={game} train={train} compact />
                </div>
              </div>

              {showLocoSwap && (
                <div
                  style={{
                    padding: '6px 7px',
                    borderRadius: 9,
                    background: 'var(--kai-orange-soft)',
                    border: '1px solid var(--kai-orange)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    flexWrap: 'wrap',
                  }}
                >
                  <span className="mono" style={{ fontSize: 9.5, fontWeight: 800, color: '#b45309' }}>
                    Loko {terminusSt?.code ?? terminusId}
                  </span>
                  {!readySpareLocoId ? (
                    <button
                      type="button"
                      className="game-btn primary"
                      style={{ fontSize: 9.5, padding: '4px 7px' }}
                      onClick={() => deployLocoToStationDepot(train.locoSpecId, terminusId)}
                    >
                      1. Taruh {LOCO_CATALOG[train.locoSpecId]?.code ?? train.locoSpecId}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="game-btn success"
                      style={{ fontSize: 9.5, padding: '4px 7px' }}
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
          return (
            <div className="tsd-dining-strip">
              <div className="tsd-dining-strip-head">
                <span className="tsd-dining-title">
                  <UtensilsCrossed size={11} aria-hidden="true" /> {diningSummary.activePresetName}
                </span>
                <span className="tsd-dining-meta mono">
                  {diningSummary.selectedIds.length} dari {diningSummary.capacity} menu ·{' '}
                  {(train.todayDiningUnitsSold ?? 0).toLocaleString('id-ID')} porsi ·{' '}
                  {(train.todayDiningProfit ?? 0) >= 0 ? '+' : ''}
                  {formatRupiahCompact(train.todayDiningProfit ?? 0)}
                </span>
              </div>
              <div className="tsd-dining-actions">
                <button
                  type="button"
                  className="game-btn primary"
                  style={{ fontSize: 9.5, padding: '3px 8px' }}
                  onClick={() => {
                    sfx.click();
                    openDiningHub();
                  }}
                >
                  Atur di Restorasi
                </button>
              </div>
            </div>
          );
        })()}

        {train.routeId && (
          <div className="ops-inset ops-line tsd-idle-cta-row">
            {isStationIdle && idleWaitMin >= 15 && (
              <span className="mono tsd-idle-wait-badge">
                Idle {formatElapsed(idleWaitMin)} ·{' '}
                {game.stations[train.lastStationId]?.code ?? train.lastStationId}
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

export function TrainSideDrawer() {
  const selectedTrainId = useGameStore((s) => s.selectedTrainId);
  const activePanel = useGameStore((s) => s.activePanel);
  const game = useGameStore((s) => (s.selectedTrainId && s.activePanel === null ? s.game : null));
  const train = selectedTrainId ? game?.trainsets[selectedTrainId] : undefined;

  if (activePanel !== null || !game || !train) return null;
  return <TrainDetails key={train.id} game={game} train={train} />;
}
