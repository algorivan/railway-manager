import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Eye,
  FlaskConical,
  Lock,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Route as RouteIcon,
  Search,
  TrainFront,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { computeConsistMetrics, evaluateContractConsistOrder } from '../sim/economy';
import {
  ensureBalaiYasaMap,
  evaluateTrainMaintenance,
  evaluateTrainMultiRouteAssignment,
  formatTrainServiceLabel,
  getDepotInventory,
  getDepotInventoryCount,
  getIdleRotationRecommendations,
  getRouteDepartureTimeSlots,
  getTrainAssignedRouteIds,
  getTrainsetBuildCostBreakdown,
  getUnlockedBalaiYasaList,
  resolveNearestUnlockedBalaiYasa,
} from '../sim/engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../sim/javaData';
import { sortRoutesNewestFirst } from '../sim/opsSystems';
import {
  getResearchNodeRequirementForSpec,
  isCarriageUnlockedByResearch,
  isLocoUnlockedByResearch,
} from '../sim/researchTree';
import type { LiveryStyle } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { formatRupiahCompact } from './format';
import { FleetMaintenanceDetail } from './FleetMaintenanceDetail';
import { InfoGuideButton } from './GuidebookPanel';
import { IdleRouteSlotSelector } from './IdleDutyPicker';
import { PanelSideGuide } from './PanelSideGuide';
import { RealTrainUnitSvg } from './RealTrainUnitSvg';
import { SearchableSelect } from './SearchableSelect';
import { StandaloneStockCatalog } from './StandaloneStockCatalog';
import {
  draftSelectDispatchMode,
  draftSelectRoute,
  draftSelectSlot,
  evaluateTrainAssignDraft,
  getLiveTrainAssignState,
  type TrainAssignDraft,
} from './trainAssignDraft';

const LIVERY_OPTIONS: Array<{ id: LiveryStyle; label: string }> = [
  { id: 'modern', label: 'Finishing Standar Pabrik' },
  { id: 'stainless', label: 'Brushed Stainless Steel' },
  { id: 'vintage', label: 'Finishing Baja Klasik' },
];

export function FleetPanel() {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openNewRouteBuilder = useGameStore((s) => s.openNewRouteBuilder);
  const openRouteBuilderFromStation = useGameStore((s) => s.openRouteBuilderFromStation);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const assignTrainsetToRoute = useGameStore((s) => s.assignTrainsetToRoute);
  const setTrainsetDispatchMode = useGameStore((s) => s.setTrainsetDispatchMode);
  const addRouteToTrainsetRoster = useGameStore((s) => s.addRouteToTrainsetRoster);
  const adaptRouteForIdleTrain = useGameStore((s) => s.adaptRouteForIdleTrain);
  const removeRouteFromTrainsetRoster = useGameStore((s) => s.removeRouteFromTrainsetRoster);
  const cancelPendingTransition = useGameStore((s) => s.cancelPendingTransition);
  const renameTrainset = useGameStore((s) => s.renameTrainset);
  const detachCarriageFromTrainset = useGameStore((s) => s.detachCarriageFromTrainset);
  const attachCarriageFromInventory = useGameStore((s) => s.attachCarriageFromInventory);
  const swapTrainsetLocoFromInventory = useGameStore((s) => s.swapTrainsetLocoFromInventory);
  const disbandTrainsetToInventory = useGameStore((s) => s.disbandTrainsetToInventory);
  const buyTrainset = useGameStore((s) => s.buyTrainset);
  const unlockBalaiYasa = useGameStore((s) => s.unlockBalaiYasa);
  const fleetInitialTab = useGameStore((s) => s.fleetInitialTab);
  const fleetInitialBalaiYasaId = useGameStore((s) => s.fleetInitialBalaiYasaId);
  const clearFleetInitialState = useGameStore((s) => s.clearFleetInitialState);
  const fleetAssignmentTarget = useGameStore((s) => s.fleetAssignmentTarget);
  const clearFleetAssignmentTarget = useGameStore((s) => s.clearFleetAssignmentTarget);
  const parkTrainsetForMaintenance = useGameStore((s) => s.parkTrainsetForMaintenance);
  const openRouteBuilderForAssignment = useGameStore((s) => s.openRouteBuilderForAssignment);
  const [selectedBalaiYasaId, setSelectedBalaiYasaId] = useState<string>(
    () => fleetInitialBalaiYasaId ?? ''
  );

  const [tab, setTab] = useState<'list' | 'inventory' | 'builder'>(() =>
    fleetInitialTab ??
    (game && (Object.keys(game.trainsets).length === 0 || game.tutorialStep === 9) ? 'builder' : 'list')
  );

  useEffect(() => {
    if (fleetInitialTab) setTab(fleetInitialTab);
    if (fleetInitialBalaiYasaId) setSelectedBalaiYasaId(fleetInitialBalaiYasaId);
    if (fleetInitialTab || fleetInitialBalaiYasaId) clearFleetInitialState();
  }, [fleetInitialTab, fleetInitialBalaiYasaId, clearFleetInitialState]);
  const [newName, setNewName] = useState(() => {
    const nextIdx = (game ? Object.keys(game.trainsets).length : 0) + 1;
    return `Trainset ${String(nextIdx).padStart(2, '0')}`;
  });
  const [editingTrainId, setEditingTrainId] = useState<string | null>(null);
  const [editTrainName, setEditTrainName] = useState('');
  const [confirmDisbandId, setConfirmDisbandId] = useState<string | null>(null);
  const [assignDraft, setAssignDraft] = useState<TrainAssignDraft | null>(null);
  const [idleSlotPickTarget, setIdleSlotPickTarget] = useState<{ trainId: string; routeId: string } | null>(null);
  const [expandedTrainId, setExpandedTrainId] = useState<string | null>(() => {
    if (!game) return null;
    if (game.tutorialStep === 6 || game.tutorialStep === 10) {
      const unassigned = Object.values(game.trainsets).find((t) => !t.routeId);
      return unassigned?.id ?? Object.keys(game.trainsets)[0] ?? null;
    }
    return null;
  });
  const [expandedMode, setExpandedMode] = useState<'assign' | 'detail'>(() =>
    game?.tutorialStep === 6 || game?.tutorialStep === 10 ? 'assign' : 'detail'
  );

  // Route builder -> GAPEKA saved -> return here with the new route pre-selected for this trainset
  useEffect(() => {
    if (!fleetAssignmentTarget) return;
    const latest = useGameStore.getState().game;
    const target = latest?.trainsets[fleetAssignmentTarget.trainId];
    if (target && latest?.routes[fleetAssignmentTarget.routeId]) {
      setTab('list');
      setExpandedTrainId(target.id);
      setExpandedMode('assign');
      setAssignDraft(draftSelectRoute(target, fleetAssignmentTarget.routeId));
    }
    clearFleetAssignmentTarget();
  }, [fleetAssignmentTarget, clearFleetAssignmentTarget]);
  const [attachTargetBySpec, setAttachTargetBySpec] = useState<Record<string, string>>({});
  const [fleetSearch, setFleetSearch] = useState('');
  const [fleetFilter, setFleetFilter] = useState<'all' | 'operating' | 'depot' | 'idle_rotation' | 'alert'>('all');
  const [livery, setLivery] = useState<LiveryStyle>('modern');
  const [locoId, setLocoId] = useState(() => (game?.tutorialStep === 9 ? 'CC203' : 'CC201'));
  // During Tutorial Step 2, start with an EMPTY consist (NO preset!) so the player learns to pick every unit step-by-step
  const [carriages, setCarriages] = useState<string[]>(() =>
    game?.tutorialStep === 2
      ? []
      : game?.tutorialStep === 9
        ? ['K3_STD', 'K3_STD', 'K1_GEN1', 'M1_DINING', 'P_POWER']
        : ['K3_STD', 'K3_STD', 'K1_EXEC', 'P_POWER']
  );

  if (!game) return null;

  const trains = Object.values(game.trainsets);
  const routes = sortRoutesNewestFirst(game.routes);
  const inv = getDepotInventory(game);
  const invCounts = getDepotInventoryCount(game);
  const storedLocoEntries = Object.entries(inv.locomotives).filter(([, qty]) => qty > 0);
  const storedCarriageEntries = Object.entries(inv.carriages).filter(([, qty]) => qty > 0);

  const activeOrderContract = Object.values(game.psoContracts).find(
    (c) => c.active && !c.completed && c.consistOrder
  );
  const orderCheck = activeOrderContract?.consistOrder
    ? evaluateContractConsistOrder(locoId, carriages, activeOrderContract.consistOrder)
    : null;

  const loco = LOCO_CATALOG[locoId];
  const metrics = computeConsistMetrics(locoId, carriages, 300);
  const costInfo = getTrainsetBuildCostBreakdown(game, locoId, carriages);
  const buildCost = costInfo.cashCost;
  const hasLockedParts = !isLocoUnlockedByResearch(game, locoId) ||
    carriages.some((id) => !isCarriageUnlockedByResearch(game, id));
  const needsContractOrder = game.tutorialStep === 9 && Boolean(orderCheck) && !orderCheck?.isCompliant;

  // Guided Tutorial Step 2 Order (NO preset): Gen 1 Starter -> CC201 + 5× K3 106 + 1× P Pembangkit
  const isStep2Guided = game.tutorialStep === 2;
  const tut2K3Count = carriages.filter((c) => c === 'K3_STD').length;
  const tut2PCount = carriages.filter((c) => c === 'P_POWER' || c === 'MP_DINING_POWER').length;
  const tut2LocoOk = locoId === 'CC201';
  const tut2OrderReady = tut2LocoOk && tut2K3Count >= 5 && tut2PCount >= 1;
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

  const handleLoadOrderPreset = () => {
    if (!activeOrderContract?.consistOrder) return;
    sfx.click();
    const ord = activeOrderContract.consistOrder;
    if (ord.allowedLocoIds?.[0]) setLocoId(ord.allowedLocoIds[0]);
    const list: string[] = [];
    for (let i = 0; i < (ord.minEconomyCars ?? 0); i++) list.push('K3_STD');
    const executiveCar = game.tutorialStep === 9 ? 'K1_GEN1' : 'K1_EXEC';
    for (let i = 0; i < (ord.minExecutiveCars ?? 0); i++) list.push(executiveCar);
    for (let i = 0; i < (ord.minLuxuryCars ?? 0); i++) list.push('K1_LUXURY');
    if (ord.requireDiningCar) list.push('M1_DINING');
    if (ord.requirePowerCar) list.push('P_POWER');
    setCarriages(list);
    setNewName(`Trainset ${String(trains.length + 1).padStart(2, '0')}`);
  };

  const handleBuy = () => {
    const wasStep2 = game.tutorialStep === 2;
    const unlockedBys = getUnlockedBalaiYasaList(game);
    const activeById =
      unlockedBys.find((b) => b.id === selectedBalaiYasaId)?.id ?? unlockedBys[0]?.id;
    buyTrainset({
      name: newName,
      livery,
      locoSpecId: locoId,
      carriageSpecIds: carriages,
      balaiYasaId: activeById,
    });
    if (useGameStore.getState().game === game) return;
    setNewName(`Trainset ${String(trains.length + 2).padStart(2, '0')}`);
    if (wasStep2) {
      setActivePanel(null);
    } else {
      setTab('list');
    }
  };

  const showSideGuide =
    (tab === 'builder' && isStep2Guided) ||
    (tab === 'list' && (game.tutorialStep === 6 || game.tutorialStep === 10));

  return (
    <div className="game-panel-backdrop" onClick={() => setActivePanel(null)}>
      <div
        className={`panel-with-guide-shell ${showSideGuide ? 'has-guide' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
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
              !assignDraft?.routeId
                ? '1. Pilih relasi perjalanan (mis. Jakarta – Bandung) pada dropdown di kotak merah.'
                : '2. Periksa slot keberangkatan lalu klik tombol Setujui (kotak merah) untuk memberangkatkan KA!'
            }
            checklist={[
              { label: 'Pilih Relasi', ok: Boolean(assignDraft?.routeId) },
              { label: 'Klik Setujui', ok: false },
            ]}
          />
        )}

      <div className="game-panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <div className="panel-title">
            <TrainFront size={16} />
            <span>Armada</span>
            <InfoGuideButton topic="ops" />
          </div>
          <button type="button" className="panel-close" onClick={() => setActivePanel(null)}>
            <X size={15} />
          </button>
        </div>

        <div className="panel-tabs">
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
        </div>

        <div className="panel-body">
          {tab === 'list' ? (
            <div className="card-grid">
              {/* Smart Idle Rotation Recommendation Placeholder */}
              {trains.length > 0 &&
                (() => {
                  const rec = getIdleRotationRecommendations(game);
                  return (
                    <div
                      className="game-card"
                      style={{
                        background: 'rgba(15,118,110,0.06)',
                        border: '1.5px dashed rgba(15,118,110,0.55)',
                        gap: 7,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 800, color: '#0f766e', letterSpacing: 0.25 }}>
                          <span>ROTASI IDLE</span>
                          <InfoGuideButton topic="ops" />
                        </div>
                        <span
                          className="badge-tag mono"
                          style={{
                            background: rec.matches.length > 0 ? '#0f766e' : 'var(--paper)',
                            color: rec.matches.length > 0 ? '#ffffff' : '#0f766e',
                            border: '1px solid #0f766e',
                            fontSize: 8.5,
                          }}
                        >
                          {rec.matches.length > 0
                            ? `${rec.matches.length} SIAP`
                            : `${rec.idleTrainHints.length} IDLE`}
                        </span>
                      </div>

                      {rec.matches.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          {rec.matches.slice(0, 4).map((m) => (
                            <div
                              key={`${m.trainsetId}_${m.candidateRouteId}`}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 8,
                                padding: '6px 8px',
                                background: '#ffffff',
                                border: '1px solid rgba(15,118,110,0.35)',
                              }}
                            >
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', fontSize: 11 }}>
                                  <strong style={{ color: 'var(--ink)' }}>{m.trainLabel}</strong>
                                  <span style={{ color: '#0f766e', fontWeight: 800 }}>⇄</span>
                                  <strong style={{ color: 'var(--cobalt)' }}>{m.candidateRouteName}</strong>
                                  <span className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                                    ({m.candidateCorridor})
                                  </span>
                                  {m.routeHasNoTrains && (
                                    <span
                                      className="badge-tag"
                                      style={{
                                        background: 'var(--amber-soft)',
                                        color: '#9a5b00',
                                        border: '1px solid var(--amber)',
                                        fontSize: 7.5,
                                        padding: '0 4px',
                                      }}
                                    >
                                      BUTUH ARMADA
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: 9.5, color: 'var(--muted)', marginTop: 1 }}>
                                  Stasiun rotasi: <strong>{m.sharedStationName} ({m.sharedStationId})</strong> • Jam dinas{' '}
                                  <span className="mono">{m.candidateWindowSummary}</span>
                                </div>
                              </div>
                              <button
                                type="button"
                                className="game-btn success"
                                style={{ padding: '4px 8px', fontSize: 9.5, flexShrink: 0 }}
                                onClick={() => addRouteToTrainsetRoster(m.trainsetId, m.candidateRouteId)}
                              >
                                <Plus size={10} /> Tugaskan Idle
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : rec.idleTrainHints.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          {rec.idleTrainHints.slice(0, 3).map((hint) => (
                            <div
                              key={hint.trainsetId}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 8,
                                padding: '6px 8px',
                                background: '#ffffff',
                                border: '1px solid var(--rule-soft)',
                              }}
                            >
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink)' }}>
                                  {hint.trainLabel}{' '}
                                  <span className="mono" style={{ fontSize: 9.5, color: '#0f766e' }}>
                                    • Idle ~{hint.idleHoursPerDay}j/hari
                                  </span>
                                </div>
                                <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)', marginTop: 1 }}>
                                  {hint.anchorStationIds.join(' / ')} · {hint.currentRouteName}
                                </div>
                              </div>
                              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', flexShrink: 0 }}>
                                {hint.anchorStationIds.slice(0, 2).map((stId) => (
                                  <button
                                    key={stId}
                                    type="button"
                                    className="game-btn"
                                    style={{
                                      padding: '4px 7px',
                                      fontSize: 9.5,
                                      color: 'var(--cobalt)',
                                      borderColor: 'var(--cobalt)',
                                    }}
                                    onClick={() => {
                                      sfx.click();
                                      openRouteBuilderFromStation(stId, hint.trainsetId);
                                    }}
                                  >
                                    <RouteIcon size={10} /> + {game.stations[stId]?.code ?? stId}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>
                          Belum ada rangkaian idle
                        </div>
                      )}
                    </div>
                  );
                })()}

              {/* Symmetrical Unified Toolbar: Narrow Search + Filters + Accent Blue Rakit Button */}
              <div className="fleet-toolbar">
                <div className="fleet-toolbar-search">
                  <Search size={12} color="var(--cobalt)" style={{ flexShrink: 0 }} />
                  <input
                    type="text"
                    value={fleetSearch}
                    onChange={(e) => setFleetSearch(e.target.value)}
                    placeholder="Cari armada..."
                    style={{
                      border: 'none',
                      outline: 'none',
                      background: 'transparent',
                      fontSize: 11,
                      fontWeight: 600,
                      width: '100%',
                      color: 'var(--ink)',
                    }}
                  />
                  {fleetSearch && (
                    <button
                      type="button"
                      onClick={() => setFleetSearch('')}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        padding: 2,
                        color: 'var(--muted)',
                      }}
                    >
                      <X size={11} />
                    </button>
                  )}
                </div>

                <div className="fleet-toolbar-filters">
                  {(
                    [
                      ['all', `Semua (${trains.length})`],
                      [
                        'operating',
                        `Operasi (${trains.filter((tr) => tr.routeId !== null && tr.status !== 'parked' && tr.status !== 'maintenance').length})`,
                      ],
                      [
                        'depot',
                        `Depo (${trains.filter((tr) => !tr.routeId || tr.status === 'parked' || tr.status === 'maintenance').length})`,
                      ],
                      [
                        'idle_rotation',
                        `Rotasi (${trains.filter((tr) => getTrainAssignedRouteIds(tr).length > 1).length})`,
                      ],
                      [
                        'alert',
                        `Gangguan (${trains.filter((tr) => tr.status === 'breakdown' || tr.status === 'waiting_fuel' || evaluateTrainMaintenance(tr, game.simTimeSec).isDueOrOverdue).length})`,
                      ],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`game-btn ${fleetFilter === id ? 'primary' : ''}`}
                      style={{ padding: '4px 7px', fontSize: 9.5 }}
                      onClick={() => {
                        sfx.click();
                        setFleetFilter(id);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className={`fleet-rakit-btn ${
                    game.tutorialStep === 2 || game.tutorialStep === 9 ? 'tutorial-highlight' : ''
                  }`}
                  onClick={() => {
                    sfx.click();
                    setTab('builder');
                  }}
                >
                  <Plus size={13} /> Rakit
                </button>
              </div>

              {trains.length === 0 ? (
                <div className="game-card">
                  <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                    Belum ada armada / klik <strong>+ Rakit</strong> di atas.
                  </div>
                </div>
              ) : (
                (() => {
                  const q = fleetSearch.trim().toLowerCase();
                  const filteredTrains = trains.filter((tr) => {
                    const rIds = getTrainAssignedRouteIds(tr).filter((rid) => Boolean(game.routes[rid]));
                    if (fleetFilter === 'operating') {
                      if (!tr.routeId || tr.status === 'parked' || tr.status === 'maintenance') return false;
                    } else if (fleetFilter === 'depot') {
                      if (tr.routeId && tr.status !== 'parked' && tr.status !== 'maintenance') return false;
                    } else if (fleetFilter === 'idle_rotation') {
                      if (rIds.length <= 1) return false;
                    } else if (fleetFilter === 'alert') {
                      if (
                        tr.status !== 'breakdown' &&
                        tr.status !== 'waiting_fuel' &&
                        !evaluateTrainMaintenance(tr, game.simTimeSec).isDueOrOverdue
                      ) {
                        return false;
                      }
                    }

                    if (!q) return true;
                    const serviceLbl = formatTrainServiceLabel(game, tr);
                    const routeNames = rIds
                      .map((rid) => {
                        const rr = game.routes[rid];
                        return rr ? `${rr.name} ${rr.stationIds[0]} ${rr.stationIds[rr.stationIds.length - 1]}` : '';
                      })
                      .join(' ');
                    const hay = `${serviceLbl} ${tr.name} ${tr.code} ${tr.locoSpecId} ${routeNames}`.toLowerCase();
                    return hay.includes(q);
                  });

                  if (filteredTrains.length === 0) {
                    return (
                      <div className="game-card">
                        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                          Tidak ada hasil
                        </div>
                      </div>
                    );
                  }

                  return filteredTrains.map((t) => {
                  const m = computeConsistMetrics(t.locoSpecId, t.carriageSpecIds);
                  const assignedRoute = t.routeId ? game.routes[t.routeId] : null;
                  const rosteredIds = getTrainAssignedRouteIds(t).filter((rid) => Boolean(game.routes[rid]));
                  const isExpanded = expandedTrainId === t.id || editingTrainId === t.id;
                  const maintEval = evaluateTrainMaintenance(t, game.simTimeSec);
                  const isMaintAlert =
                    maintEval.isOverdue && t.status !== 'breakdown' && t.status !== 'maintenance';
                  const isMaintDue =
                    maintEval.overallUrgency === 'due' &&
                    t.status !== 'breakdown' &&
                    t.status !== 'maintenance';
                  const isAlert = t.status === 'breakdown' || t.status === 'waiting_fuel' || isMaintAlert;
                  const activeSvcKind = t.maintenance?.activeServiceKind;
                  const statusLabel =
                    t.status === 'breakdown'
                      ? 'BLB!'
                      : t.status === 'waiting_fuel'
                        ? 'BBM HABIS'
                        : isMaintAlert
                          ? maintEval.summaryLabel
                          : isMaintDue
                            ? maintEval.summaryLabel
                            : t.status === 'running'
                              ? 'MELAJU'
                              : t.status === 'boarding'
                                ? 'BOARDING'
                                : t.status === 'turnaround'
                                  ? 'LANGSIR'
                                  : t.status === 'waiting_schedule'
                                    ? 'SLOT'
                                    : t.status === 'waiting_signal'
                                      ? t.signalHoldReason === 'hazard' || t.signalHoldReason === 'blb_block'
                                        ? 'ANTREAN BLB'
                                        : 'SILANG'
                                      : t.status === 'maintenance'
                                        ? activeSvcKind === 'PA'
                                          ? 'OVERHAUL PA'
                                          : `SERVIS ${activeSvcKind ?? 'DEPO'}`
                                        : 'DEPO';
                  const statusBg =
                    t.status === 'breakdown' || t.status === 'waiting_fuel' || maintEval.isCritical
                      ? 'var(--vermilion)'
                      : isMaintAlert
                        ? 'var(--kai-orange)'
                        : isMaintDue
                          ? 'var(--amber)'
                          : t.status === 'running'
                            ? 'var(--emerald)'
                            : t.status === 'waiting_signal' || t.status === 'turnaround'
                              ? 'var(--amber)'
                              : t.status === 'parked' || t.status === 'maintenance'
                                ? 'var(--muted)'
                                : 'var(--cobalt)';
                  void statusBg;

                  const isAssignOpen = isExpanded && expandedMode === 'assign';
                  const isDetailOpen = isExpanded && expandedMode === 'detail';
                  const toggleCard = (mode: 'assign' | 'detail') => {
                    sfx.click();
                    if (isExpanded && expandedMode === mode) {
                      setExpandedTrainId(null);
                      if (editingTrainId === t.id) setEditingTrainId(null);
                      return;
                    }
                    setExpandedTrainId(t.id);
                    setExpandedMode(mode);
                  };

                  const isTrainOnLine =
                    t.routeId !== null &&
                    t.status !== 'parked' &&
                    t.status !== 'maintenance' &&
                    t.status !== 'breakdown';

                  // Current position: Depo / Balai Yasa / on the line / station platform
                  const curSt = game.stations[t.lastStationId];
                  const curStName = curSt?.name ?? t.lastStationId;
                  const location: { kind: 'alert' | 'depot' | 'balai_yasa' | 'line' | 'platform'; label: string } =
                    t.status === 'breakdown' || t.status === 'waiting_fuel'
                      ? { kind: 'alert', label: `${statusLabel} · ${curStName}` }
                      : t.status === 'maintenance'
                        ? t.maintenance?.activeServiceFacility === 'balai_yasa'
                          ? {
                              kind: 'balai_yasa',
                              label: t.maintenance?.activeBalaiYasaName ?? resolveNearestUnlockedBalaiYasa(game, t.lastStationId).name,
                            }
                          : { kind: 'depot', label: `Depo ${curStName}` }
                        : t.stablingLocation === 'balai_yasa'
                          ? { kind: 'balai_yasa', label: resolveNearestUnlockedBalaiYasa(game, t.lastStationId).name }
                          : t.stablingLocation === 'depot' || t.status === 'parked'
                            ? { kind: 'depot', label: `Depo ${curStName}` }
                            : t.status === 'running' && assignedRoute
                              ? {
                                  kind: 'line',
                                  label: `Menuju ${
                                    game.stations[
                                      assignedRoute.stationIds[t.direction === 1 ? assignedRoute.stationIds.length - 1 : 0]
                                    ]?.name ?? ''
                                  }`,
                                }
                              : {
                                  kind: 'platform',
                                  label: `${curStName}${t.assignedPlatformTrack ? ` · Jalur ${t.assignedPlatformTrack}` : ''}`,
                                };

                  return (
                    <div
                      key={t.id}
                      className={`game-card fleet-card${isAlert ? ' highlight' : ''}${isExpanded ? ' is-open' : ''}`}
                    >
                      {/* Collapsed Header: Nama + Posisi | Tugaskan Relasi + Detail */}
                      <div className="fleet-card-head">
                        <button
                          type="button"
                          className="fleet-card-identity"
                          aria-expanded={isDetailOpen}
                          onClick={() => toggleCard('detail')}
                        >
                          <strong className="fleet-card-name">{formatTrainServiceLabel(game, t)}</strong>
                          <span className="fleet-card-location" data-kind={location.kind} title={statusLabel}>
                            <span className="fleet-card-dot" aria-hidden="true" />
                            {location.label}
                          </span>
                        </button>
                        <div className="fleet-card-actions">
                          <button
                            type="button"
                            className={`game-btn primary fleet-card-assign${isAssignOpen ? ' is-open' : ''}${
                              (game.tutorialStep === 6 || game.tutorialStep === 10) && !t.routeId && !isAssignOpen
                                ? ' tutorial-red-box'
                                : ''
                            }`}
                            aria-expanded={isAssignOpen}
                            onClick={() => toggleCard('assign')}
                          >
                            <RouteIcon size={13} /> Tugaskan Relasi
                            {isAssignOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          </button>
                          <button
                            type="button"
                            className={`game-btn${isDetailOpen ? ' primary' : ''}`}
                            aria-expanded={isDetailOpen}
                            onClick={() => toggleCard('detail')}
                          >
                            Detail
                          </button>
                        </div>
                      </div>

                      {/* Expanded Dropdown Details */}
                      {isExpanded && (
                        <div
                          style={{
                            borderTop: '1px solid var(--rule-soft)',
                            paddingTop: 8,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8,
                          }}
                        >
                          {expandedMode === 'detail' && (
                            <>
                          {/* Rename & Detailed Specs */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            {editingTrainId === t.id ? (
                              <form
                                style={{ display: 'flex', gap: 4, alignItems: 'center', flex: 1 }}
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  renameTrainset(t.id, editTrainName);
                                  setEditingTrainId(null);
                                }}
                              >
                                <input
                                  className="game-input"
                                  style={{ padding: '4px 7px', fontSize: 11.5 }}
                                  value={editTrainName}
                                  maxLength={42}
                                  autoFocus
                                  onChange={(e) => setEditTrainName(e.target.value)}
                                />
                                <button
                                  type="submit"
                                  className="game-btn primary"
                                  style={{ padding: '4px 7px' }}
                                  title="Simpan nama"
                                >
                                  <Check size={12} />
                                </button>
                                <button
                                  type="button"
                                  className="game-btn"
                                  style={{ padding: '4px 6px' }}
                                  onClick={() => setEditingTrainId(null)}
                                >
                                  <X size={12} />
                                </button>
                              </form>
                            ) : (
                              <div style={{ display: 'flex', gap: 10, fontSize: 10.5, flexWrap: 'wrap', alignItems: 'center' }}>
                                <span>
                                  BBM: <strong className="mono">{m.fuelPerKmL} L/km</strong>
                                </span>
                                <span>
                                  Beban: <strong className="mono">{m.totalWeightTons}/{m.maxWeightTons}t</strong>
                                </span>
                                <span>
                                  Jam Dinas: <strong className="mono">{(t.activeDutyHours ?? 0).toFixed(1)}j</strong>
                                </span>
                                <span>
                                  Livery: <strong>{t.livery}</strong>
                                </span>
                                {isTrainOnLine && (
                                  <button
                                    type="button"
                                    className="game-btn"
                                    style={{ padding: '2px 6px', fontSize: 9.5, color: 'var(--cobalt)', borderColor: 'var(--cobalt)' }}
                                    title="Pantau posisi di peta"
                                    onClick={() => {
                                      sfx.click();
                                      setSelectedTrainId(t.id);
                                      setFollowTrainId(t.id);
                                      setActivePanel(null);
                                    }}
                                  >
                                    <Eye size={10} /> Pantau
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="game-btn"
                                  style={{ padding: '2px 6px', fontSize: 9.5 }}
                                  title="Ubah nama rangkaian"
                                  onClick={() => {
                                    sfx.click();
                                    setEditingTrainId(t.id);
                                    setEditTrainName(t.name);
                                  }}
                                >
                                  <Pencil size={9.5} /> Ubah Nama
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Interactive Consist Yard Editor: Detach Carriages to Depot Inventory or Couple from Inventory! */}
                          <div
                            style={{
                              padding: '8px 9px',
                              background: 'var(--paper)',
                              border: '1px solid var(--rule-soft)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 6,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10 }}>
                              <strong style={{ color: 'var(--muted)' }}>
                                SUSUNAN GERBONG
                              </strong>
                              <span className="mono" style={{ fontWeight: 700, color: 'var(--cobalt)' }}>
                                {t.carriageSpecIds.length}/{m.maxCarriages} kereta
                              </span>
                            </div>

                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                              <span
                                className="badge-tag mono"
                                style={{ background: 'var(--ink)', color: '#fff', fontSize: 9.5 }}
                              >
                                {LOCO_CATALOG[t.locoSpecId]?.code ?? t.locoSpecId}
                              </span>
                              {t.carriageSpecIds.length === 0 ? (
                                <span style={{ fontSize: 10, color: 'var(--vermilion)', fontWeight: 700 }}>
                                  Tanpa gerbong
                                </span>
                              ) : (
                                t.carriageSpecIds.map((cid, cIdx) => {
                                  const spec = CARRIAGE_CATALOG[cid];
                                  return (
                                    <button
                                      key={`${cid}_${cIdx}`}
                                      type="button"
                                      className="game-btn"
                                      style={{ padding: '3px 6px', fontSize: 9.5, gap: 4 }}
                                      title={`Keluarkan ${spec?.name ?? cid} dari ${t.name} ke Inventory Depo`}
                                      onClick={() => detachCarriageFromTrainset(t.id, cIdx)}
                                    >
                                      <span className="mono">{spec?.code ?? cid}</span>
                                      <X size={10} color="var(--vermilion)" />
                                    </button>
                                  );
                                })
                              )}
                            </div>

                            {!m.isValid && (
                              <div style={{ fontSize: 10, color: 'var(--vermilion)', fontWeight: 700 }}>
                                {m.warnings[0] ?? 'Susunan rangkaian belum memenuhi syarat operasi.'}
                              </div>
                            )}

                            {storedCarriageEntries.length > 0 && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', paddingTop: 4, borderTop: '1px dashed var(--rule-soft)' }}>
                                <span style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--emerald)' }}>
                                  + Sambung dari Gudang:
                                </span>
                                {storedCarriageEntries.map(([specId, qty]) => {
                                  const spec = CARRIAGE_CATALOG[specId];
                                  if (!spec) return null;
                                  const canFit =
                                    t.carriageSpecIds.length < m.maxCarriages &&
                                    m.totalWeightTons + spec.weightTons <= m.maxWeightTons;
                                  return (
                                    <button
                                      key={specId}
                                      type="button"
                                      className="game-btn success"
                                      style={{ padding: '2px 6px', fontSize: 9.5 }}
                                      disabled={!canFit}
                                      title={
                                        canFit
                                          ? `Sambung 1× ${spec.name} dari Inventory Depo (Gratis)`
                                          : 'Kapasitas tarik / beban lokomotif penuh'
                                      }
                                      onClick={() => attachCarriageFromInventory(t.id, specId)}
                                    >
                                      <Plus size={10} /> {spec.code} (×{qty})
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {storedLocoEntries.length > 0 && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', paddingTop: 4, borderTop: '1px dashed var(--rule-soft)' }}>
                                <span style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--cobalt)' }}>
                                  Tukar Loko:
                                </span>
                                {storedLocoEntries.map(([lSpecId, qty]) => {
                                  const lSpec = LOCO_CATALOG[lSpecId];
                                  if (!lSpec || lSpecId === t.locoSpecId) return null;
                                  const canPull =
                                    t.carriageSpecIds.length <= lSpec.maxCarriages &&
                                    m.totalWeightTons <= lSpec.maxWeightTons;
                                  return (
                                    <button
                                      key={lSpecId}
                                      type="button"
                                      className="game-btn"
                                      style={{ padding: '2px 6px', fontSize: 9.5 }}
                                      disabled={!canPull}
                                      onClick={() => swapTrainsetLocoFromInventory(t.id, lSpecId)}
                                    >
                                      <RefreshCw size={9} /> {lSpec.code} (×{qty})
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                            </>
                          )}

                          {/* Tugaskan Relasi: extended picker (relasi, relasi baru, parkir Depo / Balai Yasa) */}
                          {expandedMode === 'assign' && (
                          <div className="fleet-assign-panel">
                            {(() => {
                              const isActiveOnLine =
                                t.routeId !== null &&
                                t.status !== 'parked' &&
                                t.status !== 'maintenance' &&
                                t.status !== 'breakdown';
                              const liveAssign = getLiveTrainAssignState(t);
                              const activeRouteIdForSlots =
                                assignDraft && assignDraft.trainId === t.id
                                  ? assignDraft.routeId
                                  : liveAssign.routeId;
                              const timeSlots = activeRouteIdForSlots
                                ? getRouteDepartureTimeSlots(game, activeRouteIdForSlots, t.id)
                                : [];
                              const evalDraft = evaluateTrainAssignDraft(
                                t,
                                assignDraft,
                                timeSlots,
                                activeRouteIdForSlots ? game.routes[activeRouteIdForSlots]?.name : undefined
                              );

                              const applyAssignDraft = () => {
                                if (!evalDraft.canApprove) return;
                                const plan = evalDraft.applyPlan;
                                if (plan.shouldSetDispatchMode) {
                                  setTrainsetDispatchMode(t.id, plan.dispatchMode, plan.pinnedSlotIds);
                                }
                                if (plan.shouldAssignRoute) {
                                  assignTrainsetToRoute(t.id, plan.routeId, plan.slotSelection, 'auto');
                                }
                                setAssignDraft(null);
                              };

                              const isTutAssignTarget =
                                (game.tutorialStep === 6 || game.tutorialStep === 10) && !t.routeId;
                              return (
                                <>
                                  <div className={isTutAssignTarget && !evalDraft.hasChanges ? 'tutorial-red-box' : undefined} style={{ padding: isTutAssignTarget && !evalDraft.hasChanges ? 5 : 0 }}>
                                    {isTutAssignTarget && !evalDraft.hasChanges && (
                                      <span className="tutorial-red-tag" style={{ marginBottom: 4 }}>1. Pilih Relasi Dinas</span>
                                    )}
                                    <div className="fleet-assign-options" role="listbox" aria-label="Pilih relasi dinas">
                                      {routes.map((r) => {
                                        const selected = evalDraft.effectiveRouteId === r.id;
                                        const isCurrent = t.routeId === r.id;
                                        const codeA = game.stations[r.stationIds[0]]?.code ?? r.stationIds[0];
                                        const codeB =
                                          game.stations[r.stationIds[r.stationIds.length - 1]]?.code ??
                                          r.stationIds[r.stationIds.length - 1];
                                        return (
                                          <button
                                            key={r.id}
                                            type="button"
                                            role="option"
                                            aria-selected={selected}
                                            className={`fleet-assign-option${selected ? ' selected' : ''}`}
                                            disabled={!m.isValid}
                                            onClick={() => {
                                              sfx.click();
                                              setAssignDraft(draftSelectRoute(t, r.id));
                                            }}
                                          >
                                            <strong>{r.name}</strong>
                                            <span className="mono">
                                              {codeA} ↔ {codeB} · {r.totalDistanceKm} km
                                            </span>
                                            {isCurrent && <em>Aktif</em>}
                                          </button>
                                        );
                                      })}
                                      <button
                                        type="button"
                                        className="fleet-assign-option is-new"
                                        onClick={() => {
                                          sfx.click();
                                          if (rosteredIds.length > 0) openNewRouteBuilder(t.id);
                                          else openRouteBuilderForAssignment(t.id);
                                        }}
                                      >
                                        <strong><Plus size={13} /> Relasi Baru</strong>
                                        <span className="mono">Rancang lalu tugaskan</span>
                                      </button>
                                    </div>
                                    <div className="fleet-assign-park" aria-label="Parkir untuk perawatan manual">
                                      <button
                                        type="button"
                                        className="game-btn"
                                        disabled={t.status === 'maintenance' || t.status === 'breakdown' || (!t.routeId && t.stablingLocation === 'depot')}
                                        onClick={() => parkTrainsetForMaintenance(t.id, 'depot')}
                                      >
                                        <Wrench size={12} /> Parkir di Depo
                                      </button>
                                      <button
                                        type="button"
                                        className="game-btn"
                                        disabled={t.status === 'maintenance' || t.status === 'breakdown' || (!t.routeId && t.stablingLocation === 'balai_yasa')}
                                        onClick={() => parkTrainsetForMaintenance(t.id, 'balai_yasa')}
                                      >
                                        <Wrench size={12} /> Parkir di Balai Yasa
                                      </button>
                                    </div>
                                  </div>

                                  {isActiveOnLine && (
                                    <div
                                      style={{
                                        display: 'flex',
                                        justifyContent: 'flex-end',
                                        marginTop: 6,
                                      }}
                                    >
                                      <button
                                        type="button"
                                        className="game-btn"
                                        style={{ padding: '3px 7px', fontSize: 9, color: 'var(--cobalt)', borderColor: 'var(--cobalt)' }}
                                        onClick={() => {
                                          sfx.click();
                                          setSelectedTrainId(t.id);
                                          setFollowTrainId(t.id);
                                          setActivePanel(null);
                                        }}
                                      >
                                        <Eye size={10} /> Detail KA
                                      </button>
                                    </div>
                                  )}

                                  {/* Active Pending Scheduled Transition Banner */}
                                  {t.pendingTransition && (
                                    <div
                                      style={{
                                        marginTop: 6,
                                        padding: '7px 8px',
                                        background: 'var(--amber-soft)',
                                        border: '1.5px solid var(--amber)',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        gap: 6,
                                        flexWrap: 'wrap',
                                      }}
                                    >
                                      <div style={{ fontSize: 10, fontWeight: 800, color: '#9a5b00', flex: 1 }}>
                                        {t.pendingTransition.summary}
                                      </div>
                                      <button
                                        type="button"
                                        className="game-btn"
                                        style={{ padding: '3px 8px', fontSize: 9.5 }}
                                        onClick={() => cancelPendingTransition(t.id)}
                                      >
                                        Batalkan
                                      </button>
                                    </div>
                                  )}

                                  {/* Multiple-Choice Available Departure Time Slots + Dispatch Mode (Auto Pool vs Pinned Slot) */}
                                  {activeRouteIdForSlots && timeSlots.length > 0 && (() => {
                                    const dispatchMode = evalDraft.effectiveDispatchMode;
                                    const pinnedSet = new Set(evalDraft.effectivePinnedSlotIds);
                                    return (
                                    <div
                                      className={isTutAssignTarget && evalDraft.hasChanges ? 'tutorial-red-box' : undefined}
                                      style={{ marginTop: 6, padding: isTutAssignTarget && evalDraft.hasChanges ? 6 : 0 }}
                                    >
                                      {isTutAssignTarget && evalDraft.hasChanges && (
                                        <span className="tutorial-red-tag" style={{ marginBottom: 4 }}>2. Cek Slot Jam Berangkat</span>
                                      )}
                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                                        <span style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--muted)' }}>
                                          SLOT KEBERANGKATAN
                                        </span>
                                        <div style={{ display: 'flex', gap: 3 }}>
                                          <button
                                            type="button"
                                            className={`game-btn ${dispatchMode === 'auto_pool' ? 'primary' : ''}`}
                                            style={{ padding: '2px 6px', fontSize: 8.5 }}
                                            onClick={() => {
                                              sfx.click();
                                              setAssignDraft((prev) => draftSelectDispatchMode(t, prev, 'auto_pool'));
                                            }}
                                          >
                                            Auto
                                          </button>
                                          <button
                                            type="button"
                                            className={`game-btn ${dispatchMode === 'pinned_slot' ? 'primary' : ''}`}
                                            style={{ padding: '2px 6px', fontSize: 8.5 }}
                                            onClick={() => {
                                              sfx.click();
                                              setAssignDraft((prev) => draftSelectDispatchMode(t, prev, 'pinned_slot'));
                                            }}
                                          >
                                            Pilih Slot
                                          </button>
                                        </div>
                                      </div>
                                      <div
                                        style={{
                                          display: 'grid',
                                          gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))',
                                          gap: 5,
                                        }}
                                      >
                                        {timeSlots.map((slot) => {
                                          const isLiveSlot =
                                            evalDraft.live.routeId === evalDraft.effectiveRouteId &&
                                            evalDraft.live.slotId === slot.slotId;
                                          const isDraftChosen = evalDraft.effectiveSlotId === slot.slotId;
                                          const isPinned = dispatchMode === 'pinned_slot' && pinnedSet.has(slot.slotId);
                                          const isHighlighted = dispatchMode === 'pinned_slot' ? isPinned : isDraftChosen;
                                          return (
                                            <button
                                              key={slot.slotId}
                                              type="button"
                                              className={`game-btn ${isHighlighted ? 'primary' : ''}`}
                                              style={{
                                                padding: '5px 7px',
                                                fontSize: 9.5,
                                                flexDirection: 'column',
                                                alignItems: 'flex-start',
                                                gap: 2,
                                                textAlign: 'left',
                                                opacity: !slot.isAvailable && !isHighlighted ? 0.72 : 1,
                                              }}
                                              disabled={!m.isValid}
                                              onClick={() => {
                                                sfx.click();
                                                setAssignDraft((prev) => draftSelectSlot(t, prev, slot.slotId));
                                              }}
                                            >
                                              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center', gap: 4 }}>
                                                <strong className="mono" style={{ fontSize: 10.5 }}>
                                                  {slot.departureHHMM} WIB
                                                </strong>
                                                <span
                                                  className="mono"
                                                  style={{
                                                    fontSize: 8,
                                                    fontWeight: 800,
                                                    color: isHighlighted
                                                      ? '#fde68a'
                                                      : slot.isAvailable
                                                        ? 'var(--emerald)'
                                                        : 'var(--amber)',
                                                  }}
                                                >
                                                  {isPinned
                                                    ? '● PIN'
                                                    : isDraftChosen
                                                      ? evalDraft.hasChanges && !isLiveSlot
                                                        ? '● PILIHAN'
                                                        : '● AKTIF'
                                                      : isLiveSlot
                                                        ? 'AKTIF'
                                                        : slot.isAvailable
                                                          ? '✓ Kosong'
                                                          : 'Terisi'}
                                                </span>
                                              </div>
                                              <div className="mono" style={{ fontSize: 9, opacity: 0.9 }}>
                                                #{slot.tripNo} {slot.originCode}→{slot.destCode} ({slot.directionLabel})
                                              </div>
                                              {!slot.isAvailable && !isHighlighted && (
                                                <div style={{ fontSize: 8, opacity: 0.85, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' }}>
                                                  {slot.occupiedByTrainNames[0]}
                                                </div>
                                              )}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                    );
                                  })()}

                                  {/* Approval Bar before applying Route / Slot changes */}
                                  {evalDraft.hasChanges && (
                                    <div
                                      style={{
                                        marginTop: 7,
                                        padding: '6px 8px',
                                        background: 'var(--cobalt-soft)',
                                        border: '1.5px solid var(--cobalt)',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        gap: 6,
                                        flexWrap: 'wrap',
                                      }}
                                    >
                                      <span
                                        className="mono"
                                        style={{
                                          fontSize: 10,
                                          fontWeight: 800,
                                          color: evalDraft.needsPinSelection ? 'var(--vermilion)' : 'var(--cobalt)',
                                          flex: 1,
                                          minWidth: 110,
                                        }}
                                      >
                                        {evalDraft.summaryLabel}
                                      </span>
                                      <div style={{ display: 'flex', gap: 5 }}>
                                        <button
                                          type="button"
                                          className="game-btn"
                                          style={{ padding: '4px 8px', fontSize: 9.5 }}
                                          onClick={() => {
                                            sfx.click();
                                            setAssignDraft(null);
                                          }}
                                        >
                                          Batal
                                        </button>
                                        <button
                                          type="button"
                                          className={`game-btn success${isTutAssignTarget && evalDraft.canApprove ? ' tutorial-red-box' : ''}`}
                                          style={{ padding: '4px 10px', fontSize: 9.5 }}
                                          disabled={!m.isValid || !evalDraft.canApprove}
                                          onClick={applyAssignDraft}
                                        >
                                          <Check size={11} /> Setujui
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  {/* Multi-Route Idle Rotation Roster (Dinas Rangkaian Idle) */}
                                  {rosteredIds.length > 0 && (
                                    <div
                                      style={{
                                        marginTop: 7,
                                        padding: '7px 8px',
                                        background: 'rgba(15,118,110,0.06)',
                                        border: '1px solid rgba(15,118,110,0.35)',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 6,
                                      }}
                                    >
                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                                        <span style={{ fontSize: 9.5, fontWeight: 800, color: '#0f766e', letterSpacing: 0.3 }}>
                                          ROTASI IDLE ({rosteredIds.length} RELASI)
                                        </span>
                                      </div>

                                      {/* Active Roster Chips */}
                                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                        {rosteredIds.map((rid) => {
                                          const rr = game.routes[rid];
                                          if (!rr) return null;
                                          const isNowActive = t.routeId === rid;
                                          return (
                                            <span
                                              key={rid}
                                              className="badge-tag"
                                              style={{
                                                background: isNowActive ? 'var(--cobalt)' : '#ffffff',
                                                color: isNowActive ? '#ffffff' : 'var(--ink)',
                                                border: `1px solid ${isNowActive ? 'var(--cobalt)' : 'var(--rule)'}`,
                                                fontSize: 9.5,
                                                gap: 4,
                                                padding: '2px 6px',
                                              }}
                                            >
                                              <span>
                                                {isNowActive ? '▶ ' : ''}
                                                {rr.name} ({rr.stationIds[0]}↔{rr.stationIds[rr.stationIds.length - 1]})
                                              </span>
                                              {rosteredIds.length > 1 && (
                                                <button
                                                  type="button"
                                                  title={`Lepas ${rr.name} dari rotasi dinas`}
                                                  style={{
                                                    border: 'none',
                                                    background: 'transparent',
                                                    color: isNowActive ? '#fde68a' : 'var(--vermilion)',
                                                    cursor: 'pointer',
                                                    padding: 0,
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                  }}
                                                  onClick={() => removeRouteFromTrainsetRoster(t.id, rid)}
                                                >
                                                  <X size={10} />
                                                </button>
                                              )}
                                            </span>
                                          );
                                        })}
                                      </div>

                                      {/* Candidate Secondary Routes Compatibility List (from BOTH origin & terminus) */}
                                      {(() => {
                                        const anchorIds = new Set<string>();
                                        for (const rid of rosteredIds) {
                                          const rr = game.routes[rid];
                                          if (!rr || rr.stationIds.length < 2) continue;
                                          anchorIds.add(rr.stationIds[0]);
                                          anchorIds.add(rr.stationIds[rr.stationIds.length - 1]);
                                        }
                                        const otherRoutes = routes.filter((r) => {
                                          if (rosteredIds.includes(r.id) || r.stationIds.length < 2) return false;
                                          return (
                                            anchorIds.has(r.stationIds[0]) ||
                                            anchorIds.has(r.stationIds[r.stationIds.length - 1])
                                          );
                                        });
                                        if (otherRoutes.length === 0) {
                                          return (
                                            <div style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                                              Belum ada relasi terhubung di {Array.from(anchorIds).map((id) => game.stations[id]?.code ?? id).join(' / ')}
                                            </div>
                                          );
                                        }
                                        const evaluated = otherRoutes
                                          .map((r) => ({
                                            route: r,
                                            check: evaluateTrainMultiRouteAssignment(game, t.id, r.id),
                                          }))
                                          .sort((a, b) => {
                                            const rank = (c: typeof a.check) =>
                                              c.compatible ? 0 : c.canAdaptFrequency ? 1 : 2;
                                            return rank(a.check) - rank(b.check);
                                          });

                                        return (
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                            {evaluated.map(({ route: r, check }) => {
                                              const isPickingIdle =
                                                idleSlotPickTarget?.trainId === t.id &&
                                                idleSlotPickTarget?.routeId === r.id;
                                              return (
                                              <div
                                                key={r.id}
                                                style={{
                                                  padding: '5px 7px',
                                                  background: check.compatible
                                                    ? '#ffffff'
                                                    : check.canAdaptFrequency
                                                      ? 'var(--amber-soft)'
                                                      : 'rgba(248,250,252,0.75)',
                                                  border: `1px solid ${
                                                    isPickingIdle
                                                      ? 'var(--cobalt)'
                                                      : check.compatible
                                                        ? 'rgba(15,118,110,0.45)'
                                                        : check.canAdaptFrequency
                                                          ? 'var(--amber)'
                                                          : 'var(--rule-soft)'
                                                  }`,
                                                }}
                                              >
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                                                  <div style={{ minWidth: 0, flex: 1 }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', fontSize: 10.5, fontWeight: 800, color: check.compatible || check.canAdaptFrequency ? 'var(--ink)' : 'var(--muted)' }}>
                                                      <span>{r.name}</span>
                                                      <span className="mono" style={{ fontSize: 9.5 }}>
                                                        ({r.stationIds[0]}↔{r.stationIds[r.stationIds.length - 1]})
                                                      </span>
                                                      {check.partialSlotFit && (
                                                        <span
                                                          className="badge-tag mono"
                                                          style={{
                                                            background: 'var(--cobalt-soft)',
                                                            color: 'var(--cobalt)',
                                                            border: '1px solid var(--cobalt)',
                                                            fontSize: 7.5,
                                                            padding: '0 4px',
                                                          }}
                                                        >
                                                          SLOT #{check.compatibleTripNos.join(',#')}
                                                        </span>
                                                      )}
                                                    </div>
                                                    <div className="mono" style={{ fontSize: 9, color: 'var(--muted)' }}>
                                                      {check.candidateWindowSummary}
                                                    </div>
                                                  </div>
                                                  {check.compatible ? (
                                                    <button
                                                      type="button"
                                                      className={`game-btn ${isPickingIdle ? 'primary' : 'success'}`}
                                                      style={{ padding: '3px 7px', fontSize: 9.5, flexShrink: 0 }}
                                                      onClick={() => {
                                                        sfx.click();
                                                        setIdleSlotPickTarget(
                                                          isPickingIdle ? null : { trainId: t.id, routeId: r.id }
                                                        );
                                                      }}
                                                    >
                                                      <Plus size={10} /> Dinas Idle
                                                    </button>
                                                  ) : check.canAdaptFrequency ? (
                                                    <button
                                                      type="button"
                                                      className="game-btn primary"
                                                      style={{ padding: '3px 7px', fontSize: 9.5, flexShrink: 0 }}
                                                      onClick={() => adaptRouteForIdleTrain(t.id, r.id)}
                                                    >
                                                      ⚡ +1 Frek
                                                    </button>
                                                  ) : (
                                                    <button
                                                      type="button"
                                                      className="game-btn"
                                                      style={{ padding: '3px 7px', fontSize: 9.5, flexShrink: 0 }}
                                                      disabled
                                                    >
                                                      Bentrok
                                                    </button>
                                                  )}
                                                </div>

                                                {isPickingIdle && check.compatible && (
                                                  <IdleRouteSlotSelector
                                                    game={game}
                                                    trainId={t.id}
                                                    routeId={r.id}
                                                    compatibleTripNos={check.compatibleTripNos}
                                                    sharedStationId={check.sharedStationId}
                                                    onCancel={() => setIdleSlotPickTarget(null)}
                                                    onApprove={(slotIds) => {
                                                      addRouteToTrainsetRoster(t.id, r.id, slotIds);
                                                      setIdleSlotPickTarget(null);
                                                    }}
                                                  />
                                                )}
                                              </div>
                                              );
                                            })}
                                          </div>
                                        );
                                      })()}
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                          )}

                          {expandedMode === 'detail' && (
                            <>
                              <FleetMaintenanceDetail game={game} train={t} />
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {confirmDisbandId === t.id ? (
                              <div style={{ display: 'flex', gap: 4 }}>
                                <button
                                  type="button"
                                  className="game-btn danger"
                                  style={{ padding: '6px 9px', fontSize: 10 }}
                                  onClick={() => {
                                    disbandTrainsetToInventory(t.id);
                                    setConfirmDisbandId(null);
                                  }}
                                >
                                  Yakin Bongkar?
                                </button>
                                <button
                                  type="button"
                                  className="game-btn"
                                  style={{ padding: '6px 8px', fontSize: 10 }}
                                  onClick={() => setConfirmDisbandId(null)}
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="game-btn"
                                style={{ padding: '6px 9px', fontSize: 10.5 }}
                                title="Bongkar rangkaian dan simpan lokomotif + semua gerbong ke Inventory Depo"
                                onClick={() => {
                                  sfx.click();
                                  setConfirmDisbandId(t.id);
                                }}
                              >
                                <Package size={12} /> Bongkar ke Gudang
                              </button>
                            )}
                          </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                });
                })()
              )}
            </div>
          ) : tab === 'inventory' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="game-card highlight">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800 }}>
                    <Package size={15} color="var(--cobalt)" />
                    <span>GUDANG SARANA DEPO</span>
                  </div>
                  <span className="badge-tag mono" style={{ background: 'var(--cobalt)', color: '#fff' }}>
                    {invCounts.locos} Loko • {invCounts.carriages} Gerbong
                  </span>
                </div>
                {invCounts.total > 0 && (
                  <button
                    type="button"
                    className="game-btn primary"
                    style={{ alignSelf: 'flex-start', padding: '7px 12px', fontSize: 11 }}
                    onClick={() => {
                      sfx.click();
                      if (storedLocoEntries[0]) setLocoId(storedLocoEntries[0][0]);
                      const prefillCars: string[] = [];
                      for (const [cid, qty] of storedCarriageEntries) {
                        for (let i = 0; i < Math.min(qty, 6 - prefillCars.length); i++) {
                          prefillCars.push(cid);
                        }
                      }
                      if (prefillCars.length > 0) setCarriages(prefillCars);
                      setTab('builder');
                    }}
                  >
                    <TrainFront size={13} /> Rakit dari Gudang
                  </button>
                )}
              </div>

              {/* Stored Locomotives */}
              <div className="game-card">
                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--muted)' }}>
                  LOKOMOTIF ({invCounts.locos})
                </div>
                {storedLocoEntries.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                    Kosong
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {storedLocoEntries.map(([lSpecId, qty]) => {
                      const lSpec = LOCO_CATALOG[lSpecId];
                      if (!lSpec) return null;
                      return (
                        <div
                          key={lSpecId}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            padding: '8px 10px',
                            background: 'var(--paper)',
                            border: '1px solid var(--rule-soft)',
                          }}
                        >
                          <div className="catalog-unit-thumb">
                            <RealTrainUnitSvg kind="loco" specId={lSpecId} livery={livery} compact hideBadge />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <strong style={{ fontSize: 12.5 }}>{lSpec.code}</strong>
                              <span className="badge-tag mono" style={{ background: 'var(--emerald)', color: '#fff' }}>
                                Stok ×{qty}
                              </span>
                            </div>
                            <div style={{ fontSize: 10, color: 'var(--muted)' }}>
                              Maks {lSpec.maxSpeedKmh} km/j • Tarik {lSpec.maxCarriages} kereta • Tangki {lSpec.fuelTankCapacityL.toLocaleString('id-ID')} L
                            </div>
                          </div>
                          <button
                            type="button"
                            className="game-btn primary"
                            style={{ padding: '5px 9px', fontSize: 10 }}
                            onClick={() => {
                              sfx.click();
                              setLocoId(lSpecId);
                              setTab('builder');
                            }}
                          >
                            Pakai Rakit
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Stored Carriages */}
              <div className="game-card">
                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--muted)' }}>
                  GERBONG ({invCounts.carriages})
                </div>
                {storedCarriageEntries.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                    Kosong
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {storedCarriageEntries.map(([cSpecId, qty]) => {
                      const cSpec = CARRIAGE_CATALOG[cSpecId];
                      if (!cSpec) return null;
                      const targetId = attachTargetBySpec[cSpecId] || trains[0]?.id || '';
                      return (
                        <div
                          key={cSpecId}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                            padding: '9px 10px',
                            background: 'var(--paper)',
                            border: '1px solid var(--rule-soft)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div className="catalog-unit-thumb">
                              <RealTrainUnitSvg kind="coach" specId={cSpecId} livery={livery} compact hideBadge />
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <strong style={{ fontSize: 12 }}>{cSpec.code} / {cSpec.name}</strong>
                                <span className="badge-tag mono" style={{ background: 'var(--emerald)', color: '#fff' }}>
                                  Stok ×{qty}
                                </span>
                              </div>
                              <div style={{ fontSize: 10, color: 'var(--muted)' }}>
                                {cSpec.seats > 0
                                  ? `${cSpec.seats} kursi`
                                  : cSpec.role === 'dining_power'
                                    ? `+${cSpec.powerKw} kW AC + Restorasi`
                                    : cSpec.role === 'power'
                                      ? `+${cSpec.powerKw} kW AC`
                                      : 'Kereta Makan'}{' '}
                                • {cSpec.weightTons} ton
                              </div>
                            </div>
                          </div>

                          {trains.length > 0 && (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <SearchableSelect
                                style={{ flex: 1 }}
                                value={targetId}
                                searchPlaceholder="Cari rangkaian tujuan..."
                                options={trains.map((tr) => ({
                                  value: tr.id,
                                  label: formatTrainServiceLabel(game, tr),
                                  sublabel: `${tr.carriageSpecIds.length}/${LOCO_CATALOG[tr.locoSpecId]?.maxCarriages ?? 8} kereta`,
                                }))}
                                onChange={(val) =>
                                  setAttachTargetBySpec((prev) => ({ ...prev, [cSpecId]: val }))
                                }
                              />
                              <button
                                type="button"
                                className="game-btn success"
                                style={{ padding: '5px 10px', fontSize: 10.5, flexShrink: 0 }}
                                disabled={!targetId}
                                onClick={() => attachCarriageFromInventory(targetId, cSpecId)}
                              >
                                <Plus size={11} /> Sambung
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Buy Standalone Spare Units into Inventory (Visual + Categorized) */}
              <StandaloneStockCatalog game={game} livery={livery} />
            </div>
          ) : (
            <>
              {/* Builder header bar with back to Armada + Info Guide */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  className="game-btn"
                  style={{ padding: '4px 9px', fontSize: 10.5 }}
                  onClick={() => {
                    sfx.click();
                    setTab('list');
                  }}
                >
                  ← Daftar Armada
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--cobalt)' }}>
                    Perakitan di Balai Yasa
                  </span>
                  <InfoGuideButton topic="depo_by" />
                </div>
              </div>

              {/* Balai Yasa Assembly Workshop Selector (compact, minimal icons) */}
              {(() => {
                const allBys = Object.values(ensureBalaiYasaMap(game));
                const unlockedBys = allBys.filter((b) => b.unlocked);
                const activeById =
                  unlockedBys.find((b) => b.id === selectedBalaiYasaId)?.id ?? unlockedBys[0]?.id ?? '';
                return (
                  <div className="game-card" style={{ gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 11, color: 'var(--ink)' }}>
                        LOKASI BALAI YASA ({unlockedBys.length}/{allBys.length} AKTIF)
                      </strong>
                      <InfoGuideButton topic="depo_by" />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(165px, 1fr))', gap: 5 }}>
                      {allBys.map((by) => {
                        const isSelected = by.id === activeById;
                        const hostSt = game.stations[by.stationId];
                        const hasAdjUnlocked = Object.values(game.segments).some(
                          (seg) => seg.unlocked && (seg.fromId === by.stationId || seg.toId === by.stationId)
                        );
                        const corridorReady = Boolean(hostSt?.unlocked || hasAdjUnlocked);
                        const canUnlock = !by.unlocked && corridorReady && game.cash >= by.unlockCost;
                        return (
                          <div
                            key={by.id}
                            style={{
                              padding: '6px 8px',
                              borderRadius: 8,
                              background: isSelected
                                ? 'var(--kai-orange-soft)'
                                : by.unlocked
                                  ? 'var(--surface-alt)'
                                  : 'var(--paper)',
                              border: `1.5px solid ${isSelected ? 'var(--kai-orange)' : 'var(--rule-soft)'}`,
                              display: 'grid',
                              gap: 4,
                              fontSize: 10,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                              <strong style={{ color: by.unlocked ? 'var(--ink)' : 'var(--muted)' }}>
                                {by.name.replace('Balai Yasa ', 'BY ')}
                              </strong>
                              <span className="mono" style={{ fontSize: 9, color: 'var(--muted)' }}>
                                {by.stationId}
                              </span>
                            </div>
                            {by.unlocked ? (
                              <button
                                type="button"
                                className={`game-btn${isSelected ? ' primary' : ''}`}
                                style={{ padding: '3px 6px', fontSize: 9.5 }}
                                onClick={() => {
                                  sfx.click();
                                  setSelectedBalaiYasaId(by.id);
                                }}
                              >
                                {isSelected ? 'Dipilih' : 'Pilih'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="game-btn"
                                style={{ padding: '3px 6px', fontSize: 9.5 }}
                                disabled={!canUnlock}
                                onClick={() => unlockBalaiYasa(by.id)}
                              >
                                <Lock size={9} />{' '}
                                {corridorReady
                                  ? `Buka (${formatRupiahCompact(by.unlockCost)})`
                                  : `Jalur ${by.stationId}`}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Live Contract Order Checklist when assembling for an active custom-order contract! */}
              {activeOrderContract && orderCheck && (
                <div
                  className="game-card highlight"
                  style={{
                    background: orderCheck.isCompliant ? 'var(--emerald-soft)' : 'var(--cobalt-soft)',
                    borderColor: orderCheck.isCompliant ? 'var(--emerald)' : 'var(--cobalt)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 800 }}>
                      <ClipboardCheck size={14} color={orderCheck.isCompliant ? 'var(--emerald)' : 'var(--cobalt)'} />
                      <span>PESANAN KONTRAK: {activeOrderContract.title}</span>
                    </div>
                    <button
                      type="button"
                      className="game-btn"
                      style={{ padding: '4px 8px', fontSize: 9.5 }}
                      onClick={handleLoadOrderPreset}
                    >
                      Muat Preset
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                    {orderCheck.items.map((it) => (
                      <span
                        key={it.label}
                        className="badge-tag"
                        style={{
                          background: it.met ? 'var(--emerald)' : 'var(--surface)',
                          color: it.met ? '#fff' : 'var(--ink)',
                          border: `1px solid ${it.met ? 'var(--emerald)' : 'var(--rule)'}`,
                        }}
                      >
                        {it.met ? '✓' : '○'} {it.label}
                      </span>
                    ))}
                  </div>

                  {orderCheck.isCompliant && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 800, color: 'var(--emerald)' }}>
                      <CheckCircle2 size={13} /> Sesuai kontrak
                    </div>
                  )}
                </div>
              )}

              <div className="game-card highlight">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--muted)' }}>
                    RANGKAIAN
                  </div>
                  <div className="mono" style={{ fontSize: 10.5, fontWeight: 700 }}>
                    {metrics.totalSeats} Kursi • {metrics.totalLengthM}m
                  </div>
                </div>

                <div className="consist-stage" style={{ gap: 0 }}>
                  {carriages.map((cid, idx) => {
                    const c = CARRIAGE_CATALOG[cid];
                    return (
                      <RealTrainUnitSvg
                        key={`${cid}_${idx}`}
                        kind="coach"
                        specId={cid}
                        livery={livery}
                        title={`Klik untuk lepas ${c.name}`}
                        onClick={() => {
                          sfx.click();
                          setCarriages((prev) => prev.filter((_, i) => i !== idx));
                        }}
                      />
                    );
                  })}
                  <RealTrainUnitSvg
                    kind="loco"
                    specId={locoId}
                    livery={livery}
                    accentColor={game.company.accentColor}
                    title={loco.name}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  <div>
                    <div style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 700 }}>
                      Beban ({metrics.totalWeightTons}/{metrics.maxWeightTons}t)
                    </div>
                    <div className="meter-track">
                      <div
                        className="meter-fill"
                        style={{
                          width: `${Math.min(100, (metrics.totalWeightTons / metrics.maxWeightTons) * 100)}%`,
                          background:
                            metrics.totalWeightTons > metrics.maxWeightTons ? 'var(--vermilion)' : 'var(--emerald)',
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 700 }}>
                      Peron ({metrics.totalLengthM}/300m)
                    </div>
                    <div className="meter-track">
                      <div
                        className="meter-fill"
                        style={{
                          width: `${Math.min(100, (metrics.totalLengthM / 300) * 100)}%`,
                          background: metrics.totalLengthM > 300 ? 'var(--vermilion)' : 'var(--cobalt)',
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 700 }}>
                      Listrik ({metrics.netPowerKw >= 0 ? `+${metrics.netPowerKw}` : metrics.netPowerKw} kW)
                    </div>
                    <div className="meter-track">
                      <div
                        className="meter-fill"
                        style={{
                          width: metrics.netPowerKw >= 0 ? '100%' : '25%',
                          background: metrics.netPowerKw < 0 ? 'var(--vermilion)' : 'var(--amber)',
                        }}
                      />
                    </div>
                  </div>
                </div>

                {metrics.warnings.length > 0 && (
                  <div style={{ fontSize: 11, color: 'var(--vermilion)', fontWeight: 800 }}>
                    {metrics.warnings.map((w) => (
                      <div key={w}>{w}</div>
                    ))}
                  </div>
                )}
              </div>

              <div className="game-card">
                <label style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
                  NAMA RANGKAIAN & LIVERY
                </label>
                <input
                  className="game-input"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Contoh: Trainset 01 / KA Argo Nusantara"
                />
                <SearchableSelect
                  value={livery}
                  searchPlaceholder="Cari gaya livery..."
                  options={LIVERY_OPTIONS.map((l) => ({
                    value: l.id,
                    label: l.label,
                  }))}
                  onChange={(val) => setLivery(val as LiveryStyle)}
                />

                <label style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)', marginTop: 4 }}>
                  PILIH LOKOMOTIF
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {Object.values(LOCO_CATALOG).map((l) => {
                    const invQty = inv.locomotives[l.id] ?? 0;
                    const unlocked = isLocoUnlockedByResearch(game, l.id);
                    const reqNode = unlocked ? null : getResearchNodeRequirementForSpec('loco', l.id);
                    return (
                    <button
                      key={l.id}
                      type="button"
                      className={`catalog-unit-card ${locoId === l.id ? 'selected' : ''} ${
                        tut2NextTarget === 'loco' && l.id === 'CC201' ? 'tutorial-red-box' : ''
                      }`}
                      style={!unlocked ? { opacity: 0.68, borderStyle: 'dashed' } : undefined}
                      onClick={() => {
                        sfx.click();
                        if (!unlocked) {
                          setActivePanel('research');
                          return;
                        }
                        setLocoId(l.id);
                      }}
                    >
                      <div className="catalog-unit-thumb">
                        <RealTrainUnitSvg
                          kind="loco"
                          specId={l.id}
                          livery={livery}
                          compact
                          hideBadge
                          title={l.name}
                        />
                      </div>
                      <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <strong style={{ fontSize: 12 }}>{l.code}</strong>
                            {!unlocked && (
                              <span
                                className="badge-tag mono"
                                style={{ background: '#ede9fe', color: '#6d28d9', fontSize: 8.5, padding: '1px 5px', display: 'inline-flex', alignItems: 'center', gap: 3 }}
                              >
                                <Lock size={9} /> R&amp;D
                              </span>
                            )}
                            {unlocked && invQty > 0 && (
                              <span
                                className="badge-tag mono"
                                style={{ background: 'var(--emerald)', color: '#fff', fontSize: 8.5, padding: '1px 5px' }}
                              >
                                GUDANG ×{invQty}
                              </span>
                            )}
                          </span>
                          <span className="mono" style={{ fontSize: 11, fontWeight: 800, color: !unlocked ? '#7c3aed' : locoId === l.id ? '#fff' : 'var(--emerald)' }}>
                            {!unlocked
                              ? 'Buka di R&D'
                              : invQty > 0
                                ? 'GRATIS (Gudang)'
                                : formatRupiahCompact(l.purchasePrice)}
                          </span>
                        </div>
                        <div style={{ fontSize: 10, opacity: 0.85, marginTop: 1 }}>
                          {unlocked
                            ? `Maks ${l.maxSpeedKmh} km/j • Tarik ${l.maxCarriages} kereta • ${l.fuelPerKmL} L/km • Tangki ${l.fuelTankCapacityL.toLocaleString('id-ID')} L`
                            : `Terkunci · Riset "${reqNode?.title ?? 'R&D'}" untuk membuka lokomotif ini.`}
                        </div>
                      </div>
                    </button>
                    );
                  })}
                </div>
              </div>

              <div className="game-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
                    KATALOG GERBONG (GEN 1 → GEN 3)
                  </span>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <button
                      type="button"
                      className="game-btn"
                      style={{ padding: '4px 8px', fontSize: 10, color: '#6d28d9', borderColor: '#c4b5fd' }}
                      onClick={() => setActivePanel('research')}
                    >
                      <FlaskConical size={11} /> Menu R&amp;D
                    </button>
                    <button
                      type="button"
                      className="game-btn"
                      style={{ padding: '4px 8px', fontSize: 10 }}
                      onClick={() => setCarriages([])}
                    >
                      <Trash2 size={11} /> Kosongkan
                    </button>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
                  {Object.values(CARRIAGE_CATALOG).map((c) => {
                    const countInConsist = carriages.filter((id) => id === c.id).length;
                    const invQty = inv.carriages[c.id] ?? 0;
                    const unlocked = isCarriageUnlockedByResearch(game, c.id);
                    const reqNode = unlocked ? null : getResearchNodeRequirementForSpec('carriage', c.id);
                    const isRedBoxCoach =
                      unlocked &&
                      ((tut2NextTarget === 'k3' && c.id === 'K3_STD') ||
                        (tut2NextTarget === 'p' &&
                          (c.id === 'P_POWER' || c.id === 'MP_DINING_POWER')));
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`catalog-coach-card ${countInConsist > 0 ? 'has-units' : ''} ${
                          isRedBoxCoach ? 'tutorial-red-box' : ''
                        }`}
                        style={!unlocked ? { opacity: 0.66, borderStyle: 'dashed' } : undefined}
                        onClick={() => {
                          sfx.click();
                          if (!unlocked) {
                            setActivePanel('research');
                            return;
                          }
                          setCarriages((prev) => [...prev, c.id]);
                        }}
                      >
                        <div className="catalog-coach-thumb">
                          <RealTrainUnitSvg
                            kind="coach"
                            specId={c.id}
                            livery={livery}
                            compact
                            hideBadge
                            title={c.name}
                          />
                          {!unlocked ? (
                            <span
                              className="catalog-count-pill mono"
                              style={{ background: '#6d28d9', display: 'inline-flex', alignItems: 'center', gap: 3 }}
                            >
                              <Lock size={9} /> R&amp;D
                            </span>
                          ) : (
                            countInConsist > 0 && (
                              <span className="catalog-count-pill mono">×{countInConsist}</span>
                            )
                          )}
                        </div>
                        <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', fontWeight: 800, fontSize: 11.5 }}>
                          <span>
                            {unlocked ? <Plus size={11} style={{ verticalAlign: 'middle' }} /> : <Lock size={10} style={{ verticalAlign: 'middle' }} />} {c.code}
                          </span>
                          <span className="mono" style={{ fontSize: 10, color: unlocked ? 'var(--emerald)' : '#7c3aed' }}>
                            {!unlocked
                              ? 'Riset R&D'
                              : invQty > 0
                                ? `Gudang ×${invQty}`
                                : formatRupiahCompact(c.purchasePrice)}
                          </span>
                        </div>
                        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--ink)', textAlign: 'left', lineHeight: 1.2 }}>
                          {c.name.replace('Kereta ', '')}
                        </div>
                        <div style={{ fontSize: 9.5, fontWeight: 600, color: 'var(--muted)', textAlign: 'left' }}>
                          {!unlocked
                            ? `Buka via: ${reqNode?.title ?? 'R&D'}`
                            : c.seats > 0
                              ? `${c.seats} kursi • Nyaman ${c.comfort}`
                              : c.role === 'dining_power'
                                ? `+${c.powerKw} kW AC • Restorasi F&B`
                                : c.role === 'power'
                                  ? `+${c.powerKw} kW AC • ${c.weightTons}t`
                                  : 'Restorasi F&B +Nyaman'}
                        </div>
                        {c.materialLabel && (
                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: 4,
                              width: '100%',
                              marginTop: 2,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 8.5,
                                fontWeight: 800,
                                padding: '1.5px 6px',
                                borderRadius: 999,
                                background: 'var(--surface-alt)',
                                color: 'var(--cobalt)',
                                border: '1px solid var(--rule-soft)',
                              }}
                            >
                              {c.materialLabel}
                            </span>
                            {c.generation && (
                              <span
                                className="mono"
                                style={{
                                  fontSize: 8.5,
                                  fontWeight: 800,
                                  padding: '1.5px 6px',
                                  borderRadius: 999,
                                  background: 'var(--cobalt-soft)',
                                  color: 'var(--cobalt)',
                                }}
                              >
                                GEN {c.generation}
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 12px',
                  background: 'var(--paper)',
                  border: '1px solid var(--rule-soft)',
                }}
              >
                <div>
                  <div style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 800 }}>
                    {costInfo.savedFromInventory > 0 ? 'BIAYA TUNAI' : 'TOTAL'}
                  </div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: buildCost === 0 ? 'var(--emerald)' : 'var(--ink)' }}>
                    {buildCost === 0 ? 'Rp 0' : formatRupiahCompact(buildCost)}
                  </div>
                  {costInfo.savedFromInventory > 0 && (
                    <div className="mono" style={{ fontSize: 9.5, color: 'var(--emerald)', fontWeight: 700 }}>
                      -{formatRupiahCompact(costInfo.savedFromInventory)} gudang
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className={`game-btn primary ${
                    tut2NextTarget === 'buy'
                      ? 'tutorial-red-box'
                      : game.tutorialStep === 9 && orderCheck?.isCompliant
                        ? 'tutorial-highlight'
                        : ''
                  }`}
                  style={{ padding: '10px 16px', fontSize: 12 }}
                  disabled={!hasLockedParts && (!metrics.isValid || needsContractOrder || game.cash < buildCost || (isStep2Guided && !tut2OrderReady))}
                  onClick={hasLockedParts ? () => setActivePanel('research') : handleBuy}
                >
                  {hasLockedParts
                    ? 'Buka R&D untuk Sarana'
                    : needsContractOrder
                      ? 'Pesanan Belum Lengkap'
                      : game.cash < buildCost
                    ? 'Kas Tidak Cukup'
                    : buildCost === 0
                      ? 'Rakit dari Gudang'
                      : 'Beli & Masuk Depo'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
