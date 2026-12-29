import { Lock, Package, TrainFront, Zap } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import {
  computeConsistMetrics,
  evaluateContractConsistOrder,
  isElectricEmuCarriage,
  isElectricEmuLoco,
  isElectricEmuTrain,
} from '../../sim/economy';
import { getAssemblySites, getEffectiveKrlDepotCatalog } from '../../sim/engine';
import { isFreightCarriageSpec } from '../../sim/freight';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../../sim/javaData';
import {
  isCarriageUnlockedByResearch,
  isDoubleTractionUnlocked,
  isExpansionUnlocked,
  isLocoUnlockedByResearch,
} from '../../sim/researchTree';
import { useGameStore } from '../../store/useGameStore';
import { InfoGuideButton } from '../GuidebookPanel';
import type { Dispatch, SetStateAction } from 'react';
import type { GameState, DepotInventory, Trainset } from '../../sim/types';
import type { FleetBuilderState, FleetCardState } from './fleetPanelState';
import { getDefaultConsist } from './guidedFleet';
import { WorkshopPicker } from './WorkshopPicker';
import { KrlDepotPicker } from './KrlDepotPicker';
import { ContractOrderChecklist } from './ContractOrderChecklist';
import { BuilderPreviewCard } from './BuilderPreviewCard';
import { BuilderLocoPicker } from './BuilderLocoPicker';
import { BuilderCarriageCatalog } from './BuilderCarriageCatalog';
import { BuilderCheckout } from './BuilderCheckout';

interface FleetBuilderTabProps {
  game: GameState;
  builder: FleetBuilderState;
  setTab: Dispatch<SetStateAction<'list' | 'inventory' | 'builder'>>;
  cards: FleetCardState;
  livery: 'modern';
  inv: DepotInventory;
  isStep2Guided: boolean;
  tut2NextTarget: 'loco' | 'k3' | 'p' | 'buy' | null;
  tut2K3Count: number;
  tut2PCount: number;
  tut2LocoOk: boolean;
  trains: Trainset[];
}

/** Tab Rakit: menyusun dan membeli rangkaian baru. */
export function FleetBuilderTab({
  game,
  builder,
  setTab,
  cards,
  livery,
  inv,
  isStep2Guided,
  tut2NextTarget,
  tut2K3Count,
  tut2PCount,
  tut2LocoOk,
  trains,
}: FleetBuilderTabProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const assemblySites = getAssemblySites(game);
  const activeSite = assemblySites.find((site) => site.id === builder.selectedBalaiYasaId) ?? assemblySites[0];
  const activeOrderContract = Object.values(game.psoContracts).find(
    (c) => c.active && !c.completed && c.consistOrder,
  );
  const orderCheck = activeOrderContract?.consistOrder
    ? evaluateContractConsistOrder(builder.locoId, builder.carriages, activeOrderContract.consistOrder)
    : null;
  const loco = LOCO_CATALOG[builder.locoId];
  const freightExpansionUnlocked = isExpansionUnlocked(game, 'freight');
  const doubleTractionUnlocked = isDoubleTractionUnlocked(game);
  const activeSecondaryLocoId = builder.builderMode === 'freight' ? builder.secondaryLocoId : null;
  const maxBuilderLengthM = builder.builderMode === 'freight' ? 540 : 300;
  const metrics = computeConsistMetrics(
    builder.locoId,
    builder.carriages,
    maxBuilderLengthM,
    builder.carriageConfigs,
    activeSecondaryLocoId,
  );
  const krlDepotCatalog = getEffectiveKrlDepotCatalog(game.stations);
  const unlockedKrlDeps = krlDepotCatalog.filter((d) => Boolean(game.stations[d.stationId]?.unlocked));
  const activeKrlDepId =
    unlockedKrlDeps.find((d) => d.stationId === builder.selectedKrlDepotId)?.stationId ??
    unlockedKrlDeps[0]?.stationId ??
    '';
  const switchBuilderMode = (nextMode: 'passenger' | 'krl' | 'freight') => {
    sfx.click();
    if (nextMode === 'freight' && !freightExpansionUnlocked) {
      setActivePanel('research');
      return;
    }
    builder.setBuilderMode(nextMode);
    builder.setCarriageConfigs([]);
    if (nextMode === 'freight') {
      if (isElectricEmuLoco(builder.locoId)) builder.setLocoId('CC201');
      const hasOnlyFreight =
        builder.carriages.length > 0 &&
        builder.carriages.every((id) => isFreightCarriageSpec(CARRIAGE_CATALOG[id]));
      if (!hasOnlyFreight) {
        builder.setCarriages(
          isCarriageUnlockedByResearch(game, 'GD_FLAT') ? ['GD_FLAT', 'GD_FLAT', 'GD_FLAT', 'GD_FLAT'] : [],
        );
      }
      if (builder.newName.startsWith('Trainset ') || builder.newName.startsWith('KRL ')) {
        builder.setNewName(`KA Barang ${String(trains.length + 1).padStart(2, '0')}`);
      }
    } else if (nextMode === 'krl') {
      builder.setSecondaryLocoId(null);
      const currentLocoIsKrl = isElectricEmuLoco(builder.locoId);
      const currentLocoUnlocked = currentLocoIsKrl && isLocoUnlockedByResearch(game, builder.locoId);
      const targetKrlLoco = currentLocoUnlocked
        ? builder.locoId
        : (Object.values(LOCO_CATALOG).find(
            (l) => l.tractionType === 'electric_emu' && isLocoUnlockedByResearch(game, l.id),
          )?.id ?? (currentLocoIsKrl ? builder.locoId : 'KRL_205_TC'));
      const motorId = LOCO_CATALOG[targetKrlLoco]?.pairedMotorCarId ?? 'KRL_205_M';
      if (targetKrlLoco !== builder.locoId) builder.setLocoId(targetKrlLoco);
      const hasValidMatchingKrlCars =
        builder.carriages.length >= 3 &&
        builder.carriages.length <= (LOCO_CATALOG[targetKrlLoco]?.maxCarriages ?? 11) &&
        builder.carriages.every((cid) => cid === motorId);
      if (!hasValidMatchingKrlCars) {
        builder.setCarriages(Array(7).fill(motorId));
      }
      if (builder.newName.startsWith('Trainset ') || builder.newName.startsWith('KA Barang ')) {
        const nextIdx = trains.filter((tr) => isElectricEmuTrain(tr)).length + 1;
        builder.setNewName(`KRL ${String(nextIdx).padStart(2, '0')}`);
      }
    } else {
      builder.setSecondaryLocoId(null);
      if (isElectricEmuLoco(builder.locoId)) builder.setLocoId('CC201');
      const hasOnlyPax =
        builder.carriages.length > 0 &&
        builder.carriages.every(
          (id) => !isFreightCarriageSpec(CARRIAGE_CATALOG[id]) && !isElectricEmuCarriage(id),
        );
      if (!hasOnlyPax) {
        builder.setCarriages(game.tutorialStep === 2 ? [] : getDefaultConsist(game));
      }
      if (builder.newName.startsWith('KA Barang ') || builder.newName.startsWith('KRL ')) {
        builder.setNewName(`Trainset ${String(trains.length + 1).padStart(2, '0')}`);
      }
    }
  };

  return (
    <>
      {/* Builder header bar with back to Armada + Info Guide */}
      <div className="u-row u-between u-gap-8">
        <button
          type="button"
          className="game-btn u-p-4-9 u-fs-10-5"
          onClick={() => {
            sfx.click();
            setTab('list');
          }}
        >
          ← Daftar Armada
        </button>
        <div className="u-row u-gap-6">
          <span className="u-fs-11 u-fw-800 u-c-cobalt">
            {builder.builderMode === 'krl' || metrics.isElectricEmu
              ? 'Perakitan di Depo KRL'
              : activeSite?.isWorkshop
                ? 'Perakitan di bengkel'
                : 'Perakitan di Balai Yasa'}
          </span>
          <InfoGuideButton
            topic={builder.builderMode === 'krl' || metrics.isElectricEmu ? 'krl' : 'depo_by'}
          />
        </div>
      </div>

      {/* Builder Service Mode Toggle (placed at top so switching mode never shifts buttons under cursor/touch!) */}
      {!isStep2Guided && (
        <div className="u-row u-gap-6">
          <button
            type="button"
            className={`game-btn ${builder.builderMode === 'passenger' ? 'primary' : ''} u-flex-1 u-justify-center u-fs-10-5 u-fw-800`}
            style={{ padding: '7px 8px', touchAction: 'manipulation' }}
            onClick={() => switchBuilderMode('passenger')}
          >
            <TrainFront size={13} /> KA Penumpang
          </button>
          <button
            type="button"
            className={`game-btn ${builder.builderMode === 'krl' ? 'primary' : ''}`}
            style={{
              flex: 1,
              justifyContent: 'center',
              padding: '7px 8px',
              fontSize: 10.5,
              fontWeight: 800,
              touchAction: 'manipulation',
              ...(builder.builderMode === 'krl'
                ? { background: '#0284c7', borderColor: '#0284c7', color: '#fff' }
                : {}),
            }}
            onClick={() => switchBuilderMode('krl')}
          >
            <Zap size={13} /> KRL {!isExpansionUnlocked(game, 'commuter_electrification') && '(R&D)'}
          </button>
          <button
            type="button"
            className={`game-btn ${builder.builderMode === 'freight' ? 'primary' : ''}`}
            style={{
              flex: 1,
              justifyContent: 'center',
              padding: '7px 8px',
              fontSize: 10.5,
              fontWeight: 800,
              touchAction: 'manipulation',
              ...(builder.builderMode === 'freight'
                ? { background: '#b45309', borderColor: '#b45309', color: '#fff' }
                : {}),
            }}
            onClick={() => switchBuilderMode('freight')}
          >
            {freightExpansionUnlocked ? <Package size={13} /> : <Lock size={12} />}
            KA Barang {!freightExpansionUnlocked && '(R&D)'}
          </button>
        </div>
      )}

      {/* Workshop / Depo Selector: Exclusive KRL Depots for KRL EMU, Balai Yasa for Intercity/Freight */}
      {builder.builderMode === 'krl' || metrics.isElectricEmu ? (
        <KrlDepotPicker
          game={game}
          builder={builder}
          krlDepotCatalog={krlDepotCatalog}
          unlockedKrlDeps={unlockedKrlDeps}
          activeKrlDepId={activeKrlDepId}
        />
      ) : (
        <WorkshopPicker game={game} builder={builder} assemblySites={assemblySites} activeSiteId={activeSite?.id ?? ''} />
      )}

      {/* Live Contract Order Checklist when assembling for an active custom-order contract! */}
      {activeOrderContract && orderCheck && (
        <ContractOrderChecklist
          game={game}
          activeOrderContract={activeOrderContract}
          orderCheck={orderCheck}
          builder={builder}
          trains={trains}
        />
      )}

      <BuilderPreviewCard
        game={game}
        builder={builder}
        livery={livery}
        loco={loco}
        activeSecondaryLocoId={activeSecondaryLocoId}
        maxBuilderLengthM={maxBuilderLengthM}
        metrics={metrics}
      />

      <div className="fleet-builder-columns">
        <BuilderLocoPicker
          game={game}
          builder={builder}
          livery={livery}
          inv={inv}
          tut2NextTarget={tut2NextTarget}
          doubleTractionUnlocked={doubleTractionUnlocked}
          activeSecondaryLocoId={activeSecondaryLocoId}
        />

        <BuilderCarriageCatalog
          game={game}
          builder={builder}
          livery={livery}
          inv={inv}
          tut2NextTarget={tut2NextTarget}
          loco={loco}
        />
      </div>

      <BuilderCheckout
        game={game}
        builder={builder}
        isStep2Guided={isStep2Guided}
        tut2NextTarget={tut2NextTarget}
        orderCheck={orderCheck}
        metrics={metrics}
        doubleTractionUnlocked={doubleTractionUnlocked}
        activeSecondaryLocoId={activeSecondaryLocoId}
        activeKrlDepId={activeKrlDepId}
        activeSiteId={activeSite?.id}
        tut2K3Count={tut2K3Count}
        tut2PCount={tut2PCount}
        tut2LocoOk={tut2LocoOk}
        setTab={setTab}
        cards={cards}
        livery={livery}
        trains={trains}
      />
    </>
  );
}
