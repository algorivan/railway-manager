import { Minus, Plus } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { resolveEffectiveCarriageStats } from '../../sim/carriageCustomization';
import { isElectricEmuLoco, isElectricEmuTrain, type OrderComplianceResult } from '../../sim/economy';
import {
  getBatchTrainsetBuildCostBreakdown,
  resolveEffectiveKrlDepotStation,
} from '../../sim/engine';
import { CARRIAGE_CATALOG } from '../../sim/javaData';
import { isCarriageUnlockedByResearch, isLocoUnlockedByResearch } from '../../sim/researchTree';
import { useGameStore } from '../../store/useGameStore';
import { PriceTag } from '../PriceTag';
import type { Dispatch, SetStateAction } from 'react';
import type { ConsistMetrics, GameState, Trainset } from '../../sim/types';
import type { FleetBuilderState, FleetCardState } from './fleetPanelState';
import { isAssignGoal } from './guidedFleet';

interface BuilderCheckoutProps {
  game: GameState;
  builder: FleetBuilderState;
  isStep2Guided: boolean;
  tut2NextTarget: 'loco' | 'k3' | 'p' | 'buy' | null;
  orderCheck: OrderComplianceResult | null;
  metrics: ConsistMetrics;
  doubleTractionUnlocked: boolean;
  activeSecondaryLocoId: string | null;
  activeKrlDepId: string;
  activeSiteId?: string;
  tut2K3Count: number;
  tut2PCount: number;
  tut2LocoOk: boolean;
  setTab: Dispatch<SetStateAction<'builder' | 'list' | 'inventory'>>;
  cards: FleetCardState;
  livery: 'modern';
  trains: Trainset[];
}

/** Total harga, jumlah, dan tombol beli. */
export function BuilderCheckout({
  game,
  builder,
  isStep2Guided,
  tut2NextTarget,
  orderCheck,
  metrics,
  doubleTractionUnlocked,
  activeSecondaryLocoId,
  activeKrlDepId,
  activeSiteId,
  tut2K3Count,
  tut2PCount,
  tut2LocoOk,
  setTab,
  cards,
  livery,
  trains,
}: BuilderCheckoutProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const buyTrainset = useGameStore((s) => s.buyTrainset);
  const effectiveBuyQty = isStep2Guided ? 1 : Math.max(1, Math.min(10, builder.buyQty));
  const costInfo = getBatchTrainsetBuildCostBreakdown(
    game,
    builder.locoId,
    builder.carriages,
    effectiveBuyQty,
    activeSecondaryLocoId,
  );
  const customPartsCostPerUnit = builder.carriages.reduce((sum, cid, idx) => {
    const spec = CARRIAGE_CATALOG[cid];
    const cfg = builder.carriageConfigs[idx];
    if (!spec || !cfg) return sum;
    const eff = resolveEffectiveCarriageStats(spec, cfg);
    return sum + Math.max(0, eff.purchasePrice - spec.purchasePrice);
  }, 0);
  const buildCost = costInfo.cashCost + customPartsCostPerUnit * effectiveBuyQty;
  const hasLockedParts =
    !isLocoUnlockedByResearch(game, builder.locoId) ||
    Boolean(
      activeSecondaryLocoId &&
      (!doubleTractionUnlocked || !isLocoUnlockedByResearch(game, activeSecondaryLocoId)),
    ) ||
    builder.carriages.some((id) => !isCarriageUnlockedByResearch(game, id));
  const missingKrlDepot = Boolean(
    (builder.builderMode === 'krl' || metrics.isElectricEmu) && !activeKrlDepId,
  );
  const needsContractOrder = game.tutorialStep === 9 && Boolean(orderCheck) && !orderCheck?.isCompliant;
  const tut2OrderReady = tut2LocoOk && tut2K3Count >= 5 && tut2PCount >= 1;
  const handleBuy = () => {
    const wasStep2 = game.tutorialStep === 2;
    const isKrlBuild = isElectricEmuLoco(builder.locoId);
    const resolvedKrlDepotId = isKrlBuild
      ? activeKrlDepId || resolveEffectiveKrlDepotStation(game.stations, 'MRI', true)?.id
      : undefined;
    buyTrainset({
      name: builder.newName,
      livery,
      locoSpecId: builder.locoId,
      secondaryLocoSpecId: activeSecondaryLocoId,
      carriageSpecIds: builder.carriages,
      carriageConfigs: builder.carriageConfigs.length > 0 ? builder.carriageConfigs : undefined,
      balaiYasaId: isKrlBuild ? undefined : activeSiteId,
      ...(isKrlBuild && resolvedKrlDepotId ? { krlDepotStationId: resolvedKrlDepotId } : {}),
      quantity: effectiveBuyQty,
    });
    if (useGameStore.getState().game === game) return;
    if (builder.builderMode === 'krl' || isKrlBuild) {
      const nextKrlIdx = trains.filter((tr) => isElectricEmuTrain(tr)).length + effectiveBuyQty + 1;
      builder.setNewName(`KRL ${String(nextKrlIdx).padStart(2, '0')}`);
    } else {
      builder.setNewName(
        `${builder.builderMode === 'freight' ? 'KA Barang' : 'Trainset'} ${String(trains.length + effectiveBuyQty + 1).padStart(2, '0')}`,
      );
    }
    builder.setBuyQty(1);
    builder.setCarriageConfigs([]);
    if (wasStep2) {
      setActivePanel(null);
      return;
    }
    setTab('list');
    const latest = useGameStore.getState().game;
    if (latest && isAssignGoal(latest)) {
      const unassigned = Object.values(latest.trainsets).find((t) => !t.routeId);
      cards.setExpandedTrainId(unassigned?.id ?? null);
      cards.setExpandedMode('assign');
    }
  };

  return (
    <div className="fleet-builder-checkout">
      <div>
        <div className="u-fs-10 u-c-muted u-fw-800">
          {costInfo.savedFromInventory > 0 ? 'BIAYA TUNAI' : 'TOTAL'}
          {effectiveBuyQty > 1 ? ` (${effectiveBuyQty}× UNIT)` : ''}
        </div>
        <div style={{ marginTop: 3 }}>
          <PriceTag
            amount={buildCost}
            label={buildCost === 0 ? 'Rp 0' : undefined}
            tone={buildCost === 0 ? 'free' : 'price'}
            size="md"
          />
        </div>
        {costInfo.savedFromInventory > 0 && (
          <div className="mono u-fs-9-5 u-c-emerald u-fw-700">
            <PriceTag amount={-costInfo.savedFromInventory} suffix="dari gudang" tone="profit" size="xs" />
          </div>
        )}
      </div>
      <div className="fleet-builder-buy">
        <div
          className="u-iflex u-items-center u-gap-2 u-bg-surface u-r-8"
          role="group"
          aria-label="Jumlah beli trainset"
          style={{ padding: 3, border: '1px solid var(--rule)' }}
        >
          <button
            type="button"
            className="game-btn u-p-5-8"
            style={{ minHeight: 30 }}
            aria-label="Kurangi jumlah trainset"
            disabled={isStep2Guided || effectiveBuyQty <= 1}
            onClick={() => {
              sfx.click();
              builder.setBuyQty((q) => Math.max(1, q - 1));
            }}
          >
            <Minus size={12} />
          </button>
          <span
            className="mono u-text-center u-fs-12 u-fw-800 u-c-ink"
            style={{ minWidth: 28 }}
            aria-label={`Jumlah ${effectiveBuyQty} trainset`}
          >
            {effectiveBuyQty}×
          </span>
          <button
            type="button"
            className="game-btn u-p-5-8"
            style={{ minHeight: 30 }}
            aria-label="Tambah jumlah trainset"
            disabled={isStep2Guided || effectiveBuyQty >= 10}
            onClick={() => {
              sfx.click();
              builder.setBuyQty((q) => Math.min(10, q + 1));
            }}
          >
            <Plus size={12} />
          </button>
        </div>
        <button
          type="button"
          data-guide="fleet-buy"
          className={`game-btn primary ${
            tut2NextTarget === 'buy'
              ? 'tutorial-red-box'
              : game.tutorialStep === 9 && orderCheck?.isCompliant
                ? 'tutorial-highlight'
                : ''
          }`}
          disabled={
            !hasLockedParts &&
            (missingKrlDepot ||
              !metrics.isValid ||
              needsContractOrder ||
              game.cash < buildCost ||
              (isStep2Guided && !tut2OrderReady))
          }
          onClick={hasLockedParts ? () => setActivePanel('research') : handleBuy}
        >
          {hasLockedParts
            ? 'Buka R&D untuk Sarana'
            : missingKrlDepot
              ? 'Buka Depo KRL Dahulu'
              : needsContractOrder
                ? 'Pesanan Belum Lengkap'
                : game.cash < buildCost
                  ? 'Kas Tidak Cukup'
                  : buildCost === 0
                    ? effectiveBuyQty > 1
                      ? `Rakit ${effectiveBuyQty}× dari Gudang`
                      : 'Rakit dari Gudang'
                    : effectiveBuyQty > 1
                      ? `Beli ${effectiveBuyQty}× & Masuk Depo`
                      : 'Beli & Masuk Depo'}
        </button>
      </div>
    </div>
  );
}
