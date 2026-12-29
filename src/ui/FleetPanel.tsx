import { useEffect, useRef, useState } from 'react';
import { TrainFront } from 'lucide-react';
import { getDepotInventory, getDepotInventoryCount, getTrainAssignedRouteIds } from '../sim/engine';
import type { LiveryStyle } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { usePacedGame } from './usePacedGame';
import { InfoGuideButton } from './GuidebookPanel';
import { FullpageWorkspace } from './FullpageWorkspace';
import { PanelSideGuide } from './PanelSideGuide';
import { PriceTag } from './PriceTag';
import { draftSelectRoute } from './trainAssignDraft';
import { useFleetCardState } from './fleet/fleetPanelState';
import { useTrainAssignState } from './fleet/fleetPanelState';
import { useFleetBuilderState } from './fleet/fleetPanelState';
import { FleetListTab } from './fleet/FleetListTab';
import { FleetInventoryTab } from './fleet/FleetInventoryTab';
import { FleetBuilderTab } from './fleet/FleetBuilderTab';

export { sortAssignableRoutes } from './fleet/assignSort';

export function FleetPanel() {
  const game = usePacedGame();
  const fleetInitialTab = useGameStore((s) => s.fleetInitialTab);
  const fleetInitialBalaiYasaId = useGameStore((s) => s.fleetInitialBalaiYasaId);
  const fleetInitialTrainId = useGameStore((s) => s.fleetInitialTrainId);
  const clearFleetInitialState = useGameStore((s) => s.clearFleetInitialState);
  const fleetAssignmentTarget = useGameStore((s) => s.fleetAssignmentTarget);
  const clearFleetAssignmentTarget = useGameStore((s) => s.clearFleetAssignmentTarget);
  const builder = useFleetBuilderState(fleetInitialBalaiYasaId, game);

  const [tab, setTab] = useState<'list' | 'inventory' | 'builder'>(
    () =>
      fleetInitialTab ??
      (game && (Object.keys(game.trainsets).length === 0 || game.tutorialStep === 9) ? 'builder' : 'list'),
  );

  useEffect(() => {
    if (fleetInitialTab) setTab(fleetInitialTab);
    if (fleetInitialBalaiYasaId) builder.setSelectedBalaiYasaId(fleetInitialBalaiYasaId);
    if (fleetInitialTrainId) {
      setTab('list');
      cards.setExpandedTrainId(fleetInitialTrainId);
      cards.setExpandedMode('detail');
    }
    if (fleetInitialTab || fleetInitialBalaiYasaId || fleetInitialTrainId) clearFleetInitialState();
  }, [fleetInitialTab, fleetInitialBalaiYasaId, fleetInitialTrainId, clearFleetInitialState]);
  const cards = useFleetCardState(fleetInitialTrainId, game);
  const assign = useTrainAssignState();
  const slotSectionRef = useRef<HTMLDivElement | null>(null);

  // Route builder -> GAPEKA saved -> return here with the new route pre-selected for this trainset
  useEffect(() => {
    if (!fleetAssignmentTarget) return;
    const latest = useGameStore.getState().game;
    const target = latest?.trainsets[fleetAssignmentTarget.trainId];
    if (target && latest?.routes[fleetAssignmentTarget.routeId]) {
      setTab('list');
      cards.setExpandedTrainId(target.id);
      cards.setExpandedMode('assign');
      assign.setAssignDraft(draftSelectRoute(target, fleetAssignmentTarget.routeId));
    }
    clearFleetAssignmentTarget();
  }, [fleetAssignmentTarget, clearFleetAssignmentTarget]);
  const [attachTargetBySpec, setAttachTargetBySpec] = useState<Record<string, string>>({});
  const [fleetSearch, setFleetSearch] = useState('');
  const [fleetFilter, setFleetFilter] = useState<
    'all' | 'operating' | 'depot' | 'krl' | 'idle_rotation' | 'rescue' | 'alert'
  >('all');
  const livery: LiveryStyle = 'modern';

  if (!game) return null;

  const trains = Object.values(game.trainsets);
  const assignedCountByRoute: Record<string, number> = {};
  for (const tr of trains) {
    for (const rid of getTrainAssignedRouteIds(tr)) {
      assignedCountByRoute[rid] = (assignedCountByRoute[rid] ?? 0) + 1;
    }
  }
  const inv = getDepotInventory(game);
  const invCounts = getDepotInventoryCount(game);
  const storedLocoEntries = Object.entries(inv.locomotives).filter(([, qty]) => qty > 0);
  const storedCarriageEntries = Object.entries(inv.carriages).filter(([, qty]) => qty > 0);
  const isStep2Guided = game.tutorialStep === 2;

  // Guided Tutorial Step 2 Order (NO preset): Gen 1 Starter -> CC201 + 5× K3 106 + 1× P Pembangkit
  const tut2K3Count = builder.carriages.filter((c) => c === 'K3_STD').length;
  const tut2PCount = builder.carriages.filter((c) => c === 'P_POWER' || c === 'MP_DINING_POWER').length;
  const tut2LocoOk = builder.locoId === 'CC201';
  const tut2NextTarget: 'loco' | 'k3' | 'p' | 'buy' | null = !isStep2Guided
    ? null
    : !tut2LocoOk
      ? 'loco'
      : tut2K3Count < 5
        ? 'k3'
        : tut2PCount < 1
          ? 'p'
          : 'buy';
  const tut2Instruction =
    tut2NextTarget === 'loco'
      ? 'Pilih Lokomotif CC 201 (Gen 1) pada daftar lokomotif'
      : tut2NextTarget === 'k3'
        ? `Tambahkan 5 gerbong Ekonomi Gen 1 K3 106 (${tut2K3Count}/5)`
        : tut2NextTarget === 'p'
          ? `Tambahkan 1 gerbong Pembangkit P untuk suplai AC (${tut2PCount}/1)`
          : 'Rangkaian Gen 1 lengkap! Klik Beli & Masuk Depo di bagian bawah.';

  const showSideGuide =
    (tab === 'builder' && isStep2Guided) ||
    (tab === 'list' && (game.tutorialStep === 6 || game.tutorialStep === 10));

  return (
    <FullpageWorkspace
      label="Halaman Armada"
      className="fleet-panel"
      icon={<TrainFront size={16} />}
      title="Armada"
      info={<InfoGuideButton topic="ops" />}
      metrics={<PriceTag amount={game.cash} prefix="Kas" total tone={game.cash < 0 ? 'cost' : 'price'} />}
      guide={
        showSideGuide && (
          <>
            {tab === 'builder' && isStep2Guided && (
              <PanelSideGuide
                tag="PANDUAN RAKIT"
                title="Armada Perdana Gen 1"
                instruction={tut2Instruction}
                checklist={[
                  { label: 'CC 201', ok: tut2LocoOk },
                  { label: `K3 106 (${tut2K3Count}/5)`, ok: tut2K3Count >= 5 },
                  { label: `Pembangkit (${tut2PCount}/1)`, ok: tut2PCount >= 1 },
                ]}
                footerNote="Panduan tetap tampil di samping saat Anda scroll ke bawah."
              />
            )}
            {tab === 'list' && (game.tutorialStep === 6 || game.tutorialStep === 10) && (
              <PanelSideGuide
                tag="TUGASKAN KA"
                title="Keberangkatan Perdana"
                instruction={
                  !assign.assignDraft?.routeId
                    ? '1. Pilih relasi perjalanan (mis. Jakarta – Bandung) pada dropdown di kotak merah.'
                    : '2. Periksa slot keberangkatan lalu klik tombol Setujui (kotak merah) untuk memberangkatkan KA!'
                }
                checklist={[
                  { label: 'Pilih Relasi', ok: Boolean(assign.assignDraft?.routeId) },
                  { label: 'Klik Setujui', ok: false },
                ]}
              />
            )}
          </>
        )
      }
      tabs={
        <>
          <button
            type="button"
            className={`tab-btn ${tab === 'list' ? 'active' : ''}`}
            onClick={() => setTab('list')}
          >
            Daftar Armada ({trains.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'inventory' ? 'active' : ''}`}
            onClick={() => setTab('inventory')}
          >
            Gudang &amp; Beli Satuan ({invCounts.total})
          </button>
        </>
      }
    >
      <div className="panel-body">
        {tab === 'list' ? (
          <FleetListTab
            game={game}
            setTab={setTab}
            cards={cards}
            assign={assign}
            slotSectionRef={slotSectionRef}
            fleetSearch={fleetSearch}
            setFleetSearch={setFleetSearch}
            fleetFilter={fleetFilter}
            setFleetFilter={setFleetFilter}
            trains={trains}
            assignedCountByRoute={assignedCountByRoute}
            storedLocoEntries={storedLocoEntries}
            storedCarriageEntries={storedCarriageEntries}
            tab={tab}
          />
        ) : tab === 'inventory' ? (
          <FleetInventoryTab
            game={game}
            builder={builder}
            setTab={setTab}
            cards={cards}
            attachTargetBySpec={attachTargetBySpec}
            setAttachTargetBySpec={setAttachTargetBySpec}
            setFleetFilter={setFleetFilter}
            livery={livery}
            trains={trains}
            invCounts={invCounts}
            storedLocoEntries={storedLocoEntries}
            storedCarriageEntries={storedCarriageEntries}
          />
        ) : (
          <FleetBuilderTab
            game={game}
            builder={builder}
            setTab={setTab}
            cards={cards}
            livery={livery}
            inv={inv}
            isStep2Guided={isStep2Guided}
            tut2NextTarget={tut2NextTarget}
            tut2K3Count={tut2K3Count}
            tut2PCount={tut2PCount}
            tut2LocoOk={tut2LocoOk}
            trains={trains}
          />
        )}
      </div>
    </FullpageWorkspace>
  );
}
