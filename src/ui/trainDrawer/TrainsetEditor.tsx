import { useState } from 'react';
import { Building2, Check, Lock, Plus, TrainFront } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { computeConsistMetrics, isElectricEmuLoco, isElectricEmuTrain } from '../../sim/economy';
import {
  getDepotInventory,
  getTrainsetEditCostBreakdown,
  hasUnlockedBalaiYasa,
  resolveNearestUnlockedBalaiYasa,
} from '../../sim/engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../../sim/javaData';
import { isCarriageUnlockedByResearch, isLocoUnlockedByResearch } from '../../sim/researchTree';
import type { GameState, LiveryStyle, Trainset } from '../../sim/types';
import { getHomeWorkshop } from '../../sim/homeStations';
import { useGameStore } from '../../store/useGameStore';
import { PriceTag } from '../PriceTag';
import { RealTrainUnitSvg } from '../RealTrainUnitSvg';
import { ConsistCarousel } from './ConsistCarousel';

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
    isEmuEdit ? l.tractionType === 'electric_emu' : l.tractionType !== 'electric_emu',
  );
  const carriageList = Object.values(CARRIAGE_CATALOG).filter((c) => {
    if (isEmuEdit) {
      return (
        c.role === 'commuter' && (!draftLocoSpec?.emuSeriesId || c.emuSeriesId === draftLocoSpec.emuSeriesId)
      );
    }
    if (c.role === 'commuter') return false;
    if (coachCategory === 'all') return true;
    if (coachCategory === 'economy') return c.role === 'economy';
    if (coachCategory === 'executive') return c.role === 'executive';
    if (coachCategory === 'luxury') return c.role === 'luxury';
    return c.role === 'dining' || c.role === 'power' || c.role === 'dining_power';
  });

  const metrics = computeConsistMetrics(draft.locoSpecId, draft.carriageSpecIds);
  const costInfo = getTrainsetEditCostBreakdown(game, train.id, draft.locoSpecId, draft.carriageSpecIds);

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
    draft.locoSpecId !== train.locoSpecId || draft.livery !== train.livery || costInfo.newPurchaseCount > 0;
  // Sebelum ada Balai Yasa, perubahan rangkaian dikerjakan di bengkel awal
  const homeWorkshop = hasUnlockedBalaiYasa(game) ? null : getHomeWorkshop(game);
  const targetBalaiYasa = homeWorkshop ?? resolveNearestUnlockedBalaiYasa(game, train.lastStationId);
  const hostStation = game.stations[train.lastStationId];
  const facilityCode = needsBalaiYasa ? (homeWorkshop ? 'BKL' : 'BY') : 'DEPO';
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
                needsBalaiYasa ? targetBalaiYasa.id : train.lastStationId,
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
                  <span className="mono">
                    {loco.maxSpeedKmh} km/j · {loco.maxCarriages} grb
                  </span>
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
              spec.seats > 0 ? `${spec.seats} kursi` : spec.powerKw > 0 ? `+${spec.powerKw} kW` : 'Restorasi';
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
                  <span className="mono">
                    {roleMeta} · {spec.weightTons} t
                  </span>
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
            {costInfo.cashCost > 0 ? (
              <PriceTag amount={costInfo.cashCost} prefix="Biaya" total size="xs" />
            ) : (
              'Gratis (pakai stok atau susun ulang)'
            )}
            {costInfo.usedFromDepotCount > 0 ? ` · Gudang -${costInfo.usedFromDepotCount}` : ''}
            {costInfo.returnedToDepotCount > 0 ? ` · Gudang +${costInfo.returnedToDepotCount}` : ''}
          </div>
        )}
      </div>

      <div className="tsd-control-row">
        <button
          type="button"
          className="game-btn u-flex-1"
          onClick={() => {
            sfx.click();
            onClose();
          }}
        >
          Batal
        </button>
        <button type="submit" className="game-btn primary u-flex-1" disabled={!canSave}>
          <Check size={11} /> Simpan
        </button>
      </div>
    </form>
  );
}
