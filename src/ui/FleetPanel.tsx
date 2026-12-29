import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  Eye,
  FlaskConical,
  Lock,
  Minus,
  Package,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Route as RouteIcon,
  Search,
  TrainFront,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { resolveEffectiveCarriageStats } from '../sim/carriageCustomization';
import {
  computeConsistMetrics,
  evaluateContractConsistOrder,
  isCommuterRoute,
  isElectricEmuCarriage,
  isElectricEmuLoco,
  isElectricEmuTrain,
  isRouteFullyElectrified,
} from '../sim/economy';
import {
  getEffectiveKrlDepotCatalog,
  ensureBalaiYasaMap,
  evaluateTrainMaintenance,
  evaluateTrainMultiRouteAssignment,
  formatTrainServiceLabel,
  getDepotInventory,
  getDepotInventoryCount,
  getIdleRotationRecommendations,
  getRescueUnitConsist,
  getRescueUnitGeoPosition,
  getRouteDepartureTimeSlots,
  getRouteSlotCoverageSummary,
  getSignalHoldLabel,
  getTrainAssignedRouteIds,
  getTrainParkingPlan,
  getBatchTrainsetBuildCostBreakdown,
  getUnlockedBalaiYasaList,
  resolveEffectiveKrlDepotStation,
  resolveNearestUnlockedBalaiYasa,
  requiresInitialGapeka,
} from '../sim/engine';
import {
  FREIGHT_COMMODITY_CATALOG,
  isFreightCarriageSpec,
  isFreightRoute,
  isFreightTrainset,
} from '../sim/freight';
import { CARRIAGE_CATALOG, LOCO_CATALOG, MAINTENANCE_RESCUE_CATALOG } from '../sim/javaData';
import { sortRoutesNewestFirst } from '../sim/opsSystems';
import {
  getResearchNodeRequirementForSpec,
  isCarriageUnlockedByResearch,
  isDoubleTractionUnlocked,
  isExpansionUnlocked,
  isLocoUnlockedByResearch,
} from '../sim/researchTree';
import type {
  CarriageCustomConfig,
  LiveryStyle,
  MaintenanceFacility,
  Route,
} from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { formatRupiahCompact } from './format';
import { TrainDiningSummaryStrip } from './DiningRestorasiPanel';
import { FleetMaintenanceDetail } from './FleetMaintenanceDetail';
import { DoubleTractionIcon, FreightCommodityIcon } from './FreightIcons';
import { InfoGuideButton } from './GuidebookPanel';
import { DepartureSlotTile, IdleRouteSlotSelector } from './IdleDutyPicker';
import { PanelSideGuide } from './PanelSideGuide';
import { PriceTag } from './PriceTag';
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

export type AssignRouteSortKey = 'newest' | 'name' | 'distance' | 'assigned';
export type AssignRouteSortDir = 'asc' | 'desc';

export function sortAssignableRoutes(
  routes: Route[],
  assignedCountByRoute: Record<string, number>,
  sortBy: AssignRouteSortKey = 'newest',
  sortDir: AssignRouteSortDir = 'desc'
): Route[] {
  const newestOrdered = sortRoutesNewestFirst(routes);
  const newestRank = new Map<string, number>();
  newestOrdered.forEach((r, idx) => newestRank.set(r.id, idx));

  const factor = sortDir === 'asc' ? 1 : -1;
  return [...newestOrdered].sort((a, b) => {
    if (sortBy === 'newest') {
      // newestRank 0 = newest created; desc means newest first
      const ra = newestRank.get(a.id) ?? 0;
      const rb = newestRank.get(b.id) ?? 0;
      return sortDir === 'desc' ? ra - rb : rb - ra;
    }
    if (sortBy === 'name') {
      return a.name.localeCompare(b.name, 'id') * factor;
    }
    if (sortBy === 'distance') {
      if (a.totalDistanceKm !== b.totalDistanceKm) {
        return (a.totalDistanceKm - b.totalDistanceKm) * factor;
      }
      return (newestRank.get(a.id) ?? 0) - (newestRank.get(b.id) ?? 0);
    }
    const ca = assignedCountByRoute[a.id] ?? 0;
    const cb = assignedCountByRoute[b.id] ?? 0;
    if (ca !== cb) return (ca - cb) * factor;
    return (newestRank.get(a.id) ?? 0) - (newestRank.get(b.id) ?? 0);
  });
}

export function FleetPanel() {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openRouteBuilderFromStation = useGameStore((s) => s.openRouteBuilderFromStation);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const focusMapLocation = useGameStore((s) => s.focusMapLocation);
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
  const duplicateTrainset = useGameStore((s) => s.duplicateTrainset);
  const openLiveryStudio = useGameStore((s) => s.openLiveryStudio);
  const unlockBalaiYasa = useGameStore((s) => s.unlockBalaiYasa);
  const fleetInitialTab = useGameStore((s) => s.fleetInitialTab);
  const fleetInitialBalaiYasaId = useGameStore((s) => s.fleetInitialBalaiYasaId);
  const fleetInitialTrainId = useGameStore((s) => s.fleetInitialTrainId);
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
    if (fleetInitialTrainId) {
      setTab('list');
      setExpandedTrainId(fleetInitialTrainId);
      setExpandedMode('detail');
    }
    if (fleetInitialTab || fleetInitialBalaiYasaId || fleetInitialTrainId) clearFleetInitialState();
  }, [fleetInitialTab, fleetInitialBalaiYasaId, fleetInitialTrainId, clearFleetInitialState]);
  const [newName, setNewName] = useState(() => {
    const nextIdx = (game ? Object.keys(game.trainsets).length : 0) + 1;
    return `Trainset ${String(nextIdx).padStart(2, '0')}`;
  });
  const [editingTrainId, setEditingTrainId] = useState<string | null>(null);
  const [editTrainName, setEditTrainName] = useState('');
  const [confirmDisbandId, setConfirmDisbandId] = useState<string | null>(null);
  const [assignDraft, setAssignDraft] = useState<TrainAssignDraft | null>(null);
  const [parkingTarget, setParkingTarget] = useState<{ trainId: string; facility: MaintenanceFacility } | null>(null);
  const [idleSlotPickTarget, setIdleSlotPickTarget] = useState<{ trainId: string; routeId: string } | null>(null);
  const [expandedTrainId, setExpandedTrainId] = useState<string | null>(() => {
    if (fleetInitialTrainId) return fleetInitialTrainId;
    if (!game) return null;
    if (game.tutorialStep === 6 || game.tutorialStep === 10) {
      const unassigned = Object.values(game.trainsets).find((t) => !t.routeId);
      return unassigned?.id ?? Object.keys(game.trainsets)[0] ?? null;
    }
    return null;
  });
  const [expandedMode, setExpandedMode] = useState<'menu' | 'assign' | 'detail'>(() =>
    fleetInitialTrainId
      ? 'detail'
      : game?.tutorialStep === 6 || game?.tutorialStep === 10
        ? 'assign'
        : 'menu'
  );
  const slotSectionRef = useRef<HTMLDivElement | null>(null);
  const scrollToSlotSection = () => {
    if (typeof window === 'undefined') return;
    window.requestAnimationFrame(() => {
      slotSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      slotSectionRef.current?.focus({ preventScroll: true });
    });
  };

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
  const [fleetFilter, setFleetFilter] = useState<'all' | 'operating' | 'depot' | 'krl' | 'idle_rotation' | 'rescue' | 'alert'>('all');
  const [assignSortBy, setAssignSortBy] = useState<AssignRouteSortKey>('newest');
  const [assignSortDir, setAssignSortDir] = useState<AssignRouteSortDir>('desc');
  const livery: LiveryStyle = 'modern';
  const [locoId, setLocoId] = useState(() => (game?.tutorialStep === 9 ? 'CC203' : 'CC201'));
  const [builderMode, setBuilderMode] = useState<'passenger' | 'krl' | 'freight'>('passenger');
  const [selectedKrlDepotId, setSelectedKrlDepotId] = useState<string>('MRI');
  const [secondaryLocoId, setSecondaryLocoId] = useState<string | null>(null);
  const [buyQty, setBuyQty] = useState<number>(1);
  const [dupTargetId, setDupTargetId] = useState<string | null>(null);
  const [dupQty, setDupQty] = useState<number>(1);
  // During Tutorial Step 2, start with an EMPTY consist (NO preset!) so the player learns to pick every unit step-by-step
  const [carriages, setCarriages] = useState<string[]>(() =>
    game?.tutorialStep === 2
      ? []
      : game?.tutorialStep === 9
        ? ['K3_STD', 'K3_STD', 'K1_GEN1', 'M1_DINING', 'P_POWER']
        : ['K3_STD', 'K3_STD', 'K1_EXEC', 'P_POWER']
  );
  const [carriageConfigs, setCarriageConfigs] = useState<Array<CarriageCustomConfig | null>>([]);

  // Memoize expensive idle rotation recommendations on structural assignment changes ONLY (NOT every 500ms sim tick!)
  const idleRecsSig = useMemo(() => {
    if (!game || tab !== 'list') return '';
    let sig = '';
    for (const r of Object.values(game.routes)) {
      sig += `R:${r.id}:${r.active ? 1 : 0}:${r.schedule?.configured ? 1 : 0}:${r.schedule?.tripsPerDay ?? 0}:${r.schedule?.firstDepartureMin ?? 0}:${r.schedule?.headwayMin ?? 0};`;
    }
    for (const t of Object.values(game.trainsets)) {
      sig += `T:${t.id}:${t.routeId ?? ''}:${t.assignedRouteIds?.join('.') ?? ''}:${t.dispatchMode ?? ''}:${t.assignedSlotId ?? ''}:${t.pinnedSlotIds?.join('.') ?? ''};`;
    }
    return sig;
  }, [game?.routes, game?.trainsets, tab]);

  const idleRecs = useMemo(
    () =>
      game && tab === 'list' && Object.keys(game.trainsets).length > 0
        ? getIdleRotationRecommendations(game)
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [idleRecsSig, tab]
  );

  const requiredTrainsetsByRoute = useMemo(() => {
    const out: Record<string, number> = {};
    if (!game) return out;
    for (const r of Object.values(game.routes)) {
      if (!r.active) continue;
      out[r.id] = Math.max(1, getRouteSlotCoverageSummary(game, r.id).requiredTrainsets);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idleRecsSig]);

  if (!game) return null;

  const trains = Object.values(game.trainsets);
  const rescueUnits = Object.values(game.rescueUnits ?? {});
  const routes = sortRoutesNewestFirst(game.routes);
  const activeRoutes = routes.filter((r) => r.active);
  const newestRouteId = activeRoutes[0]?.id ?? null;
  const assignedCountByRoute: Record<string, number> = {};
  for (const tr of trains) {
    for (const rid of getTrainAssignedRouteIds(tr)) {
      assignedCountByRoute[rid] = (assignedCountByRoute[rid] ?? 0) + 1;
    }
  }
  const sortedAssignableRoutes = sortAssignableRoutes(
    activeRoutes,
    assignedCountByRoute,
    assignSortBy,
    assignSortDir
  );
  const toggleAssignSort = (key: AssignRouteSortKey) => {
    sfx.click();
    if (assignSortBy === key) {
      setAssignSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setAssignSortBy(key);
      setAssignSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };
  const renderSortIcon = (key: AssignRouteSortKey) => {
    if (assignSortBy !== key) return <ArrowUpDown size={10} />;
    return assignSortDir === 'desc' ? <ChevronDown size={11} /> : <ChevronUp size={11} />;
  };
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
  const freightExpansionUnlocked = isExpansionUnlocked(game, 'freight');
  const doubleTractionUnlocked = isDoubleTractionUnlocked(game);
  const activeSecondaryLocoId = builderMode === 'freight' ? secondaryLocoId : null;
  const maxBuilderLengthM = builderMode === 'freight' ? 540 : 300;
  const metrics = computeConsistMetrics(
    locoId,
    carriages,
    maxBuilderLengthM,
    carriageConfigs,
    activeSecondaryLocoId
  );
  const isStep2Guided = game.tutorialStep === 2;
  const effectiveBuyQty = isStep2Guided ? 1 : Math.max(1, Math.min(10, buyQty));
  const costInfo = getBatchTrainsetBuildCostBreakdown(
    game,
    locoId,
    carriages,
    effectiveBuyQty,
    activeSecondaryLocoId
  );
  const customPartsCostPerUnit = carriages.reduce((sum, cid, idx) => {
    const spec = CARRIAGE_CATALOG[cid];
    const cfg = carriageConfigs[idx];
    if (!spec || !cfg) return sum;
    const eff = resolveEffectiveCarriageStats(spec, cfg);
    return sum + Math.max(0, eff.purchasePrice - spec.purchasePrice);
  }, 0);
  const buildCost = costInfo.cashCost + customPartsCostPerUnit * effectiveBuyQty;
  const hasLockedParts =
    !isLocoUnlockedByResearch(game, locoId) ||
    Boolean(
      activeSecondaryLocoId &&
        (!doubleTractionUnlocked || !isLocoUnlockedByResearch(game, activeSecondaryLocoId))
    ) ||
    carriages.some((id) => !isCarriageUnlockedByResearch(game, id));
  const krlDepotCatalog = getEffectiveKrlDepotCatalog(game.stations);
  const unlockedKrlDeps = krlDepotCatalog.filter((d) => Boolean(game.stations[d.stationId]?.unlocked));
  const activeKrlDepId =
    unlockedKrlDeps.find((d) => d.stationId === selectedKrlDepotId)?.stationId ??
    unlockedKrlDeps[0]?.stationId ??
    '';
  const missingKrlDepot = Boolean((builderMode === 'krl' || metrics.isElectricEmu) && !activeKrlDepId);
  const needsContractOrder = game.tutorialStep === 9 && Boolean(orderCheck) && !orderCheck?.isCompliant;

  // Guided Tutorial Step 2 Order (NO preset): Gen 1 Starter -> CC201 + 5× K3 106 + 1× P Pembangkit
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

  const switchBuilderMode = (nextMode: 'passenger' | 'krl' | 'freight') => {
    sfx.click();
    if (nextMode === 'freight' && !freightExpansionUnlocked) {
      setActivePanel('research');
      return;
    }
    setBuilderMode(nextMode);
    setCarriageConfigs([]);
    if (nextMode === 'freight') {
      if (isElectricEmuLoco(locoId)) setLocoId('CC201');
      const hasOnlyFreight = carriages.length > 0 && carriages.every((id) => isFreightCarriageSpec(CARRIAGE_CATALOG[id]));
      if (!hasOnlyFreight) {
        setCarriages(
          isCarriageUnlockedByResearch(game, 'GD_FLAT')
            ? ['GD_FLAT', 'GD_FLAT', 'GD_FLAT', 'GD_FLAT']
            : []
        );
      }
      if (newName.startsWith('Trainset ') || newName.startsWith('KRL ')) {
        setNewName(`KA Barang ${String(trains.length + 1).padStart(2, '0')}`);
      }
    } else if (nextMode === 'krl') {
      setSecondaryLocoId(null);
      const currentLocoIsKrl = isElectricEmuLoco(locoId);
      const currentLocoUnlocked = currentLocoIsKrl && isLocoUnlockedByResearch(game, locoId);
      const targetKrlLoco = currentLocoUnlocked
        ? locoId
        : Object.values(LOCO_CATALOG).find(
            (l) => l.tractionType === 'electric_emu' && isLocoUnlockedByResearch(game, l.id)
          )?.id ?? (currentLocoIsKrl ? locoId : 'KRL_205_TC');
      const motorId = LOCO_CATALOG[targetKrlLoco]?.pairedMotorCarId ?? 'KRL_205_M';
      if (targetKrlLoco !== locoId) setLocoId(targetKrlLoco);
      const hasValidMatchingKrlCars =
        carriages.length >= 3 &&
        carriages.length <= (LOCO_CATALOG[targetKrlLoco]?.maxCarriages ?? 11) &&
        carriages.every((cid) => cid === motorId);
      if (!hasValidMatchingKrlCars) {
        setCarriages(Array(7).fill(motorId));
      }
      if (newName.startsWith('Trainset ') || newName.startsWith('KA Barang ')) {
        const nextIdx = trains.filter((tr) => isElectricEmuTrain(tr)).length + 1;
        setNewName(`KRL ${String(nextIdx).padStart(2, '0')}`);
      }
    } else {
      setSecondaryLocoId(null);
      if (isElectricEmuLoco(locoId)) setLocoId('CC201');
      const hasOnlyPax =
        carriages.length > 0 &&
        carriages.every((id) => !isFreightCarriageSpec(CARRIAGE_CATALOG[id]) && !isElectricEmuCarriage(id));
      if (!hasOnlyPax) {
        setCarriages(game.tutorialStep === 2 ? [] : ['K3_STD', 'K3_STD', 'K1_EXEC', 'P_POWER']);
      }
      if (newName.startsWith('KA Barang ') || newName.startsWith('KRL ')) {
        setNewName(`Trainset ${String(trains.length + 1).padStart(2, '0')}`);
      }
    }
  };

  const handleLoadOrderPreset = () => {
    if (!activeOrderContract?.consistOrder) return;
    sfx.click();
    setBuilderMode('passenger');
    setSecondaryLocoId(null);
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
    setCarriageConfigs([]);
    setNewName(`Trainset ${String(trains.length + 1).padStart(2, '0')}`);
  };

  const handleBuy = () => {
    const wasStep2 = game.tutorialStep === 2;
    const isKrlBuild = isElectricEmuLoco(locoId);
    const unlockedBys = getUnlockedBalaiYasaList(game);
    const activeById =
      unlockedBys.find((b) => b.id === selectedBalaiYasaId)?.id ?? unlockedBys[0]?.id;
    const resolvedKrlDepotId = isKrlBuild
      ? activeKrlDepId || resolveEffectiveKrlDepotStation(game.stations, 'MRI', true)?.id
      : undefined;
    buyTrainset({
      name: newName,
      livery,
      locoSpecId: locoId,
      secondaryLocoSpecId: activeSecondaryLocoId,
      carriageSpecIds: carriages,
      carriageConfigs: carriageConfigs.length > 0 ? carriageConfigs : undefined,
      balaiYasaId: activeById,
      ...(isKrlBuild && resolvedKrlDepotId ? { krlDepotStationId: resolvedKrlDepotId } : {}),
      quantity: effectiveBuyQty,
    });
    if (useGameStore.getState().game === game) return;
    if (builderMode === 'krl' || isKrlBuild) {
      const nextKrlIdx = trains.filter((tr) => isElectricEmuTrain(tr)).length + effectiveBuyQty + 1;
      setNewName(`KRL ${String(nextKrlIdx).padStart(2, '0')}`);
    } else {
      setNewName(
        `${builderMode === 'freight' ? 'KA Barang' : 'Trainset'} ${String(trains.length + effectiveBuyQty + 1).padStart(2, '0')}`
      );
    }
    setBuyQty(1);
    setCarriageConfigs([]);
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

      <div className="game-panel fleet-panel" onClick={(e) => e.stopPropagation()}>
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
              {trains.length > 0 && idleRecs && (() => {
                const { matches, idleTrainHints } = idleRecs;
                const hasMatches = matches.length > 0;
                return (
                  <details className="game-card ops-idle-card fleet-idle-dropdown" open={hasMatches}>
                    <summary className="fleet-idle-summary">
                      <div className="ops-section-heading">
                        <h3>Rotasi Idle</h3>
                        <InfoGuideButton topic="ops" label="" />
                        <span className="ops-chip mono" data-tone={hasMatches ? 'positive' : 'neutral'}>
                          {hasMatches ? `${matches.length} siap` : idleTrainHints.length > 0 ? `${idleTrainHints.length} idle` : 'Kosong'}
                        </span>
                      </div>
                      <ChevronDown size={13} className="fleet-idle-chevron" aria-hidden="true" />
                    </summary>
                    <div className="fleet-idle-body">
                    {hasMatches ? matches.slice(0, 4).map((match) => {
                      const choosing = idleSlotPickTarget?.trainId === match.trainsetId &&
                        idleSlotPickTarget.routeId === match.candidateRouteId;
                      const fit = choosing ? evaluateTrainMultiRouteAssignment(game, match.trainsetId, match.candidateRouteId) : null;
                      return (
                        <div className="ops-inset" key={`${match.trainsetId}-${match.candidateRouteId}`}>
                          <div className="ops-line">
                            <div className="ops-summary">
                              <strong>{match.trainLabel} / {match.candidateRouteName}</strong>
                              <span className="mono">{match.candidateCorridor} / {match.sharedStationId} / {match.candidateWindowSummary}</span>
                            </div>
                            <button
                              type="button"
                              className="game-btn primary"
                              aria-expanded={choosing}
                              onClick={() => setIdleSlotPickTarget(choosing ? null : { trainId: match.trainsetId, routeId: match.candidateRouteId })}
                            >
                              Pilih Slot
                            </button>
                          </div>
                          {fit && (
                            <IdleRouteSlotSelector
                              game={game}
                              trainId={match.trainsetId}
                              routeId={match.candidateRouteId}
                              compatibleTripNos={fit.compatibleTripNos}
                              sharedStationId={fit.sharedStationId}
                              onCancel={() => setIdleSlotPickTarget(null)}
                              onApprove={(slotIds) => {
                                addRouteToTrainsetRoster(match.trainsetId, match.candidateRouteId, slotIds);
                                setIdleSlotPickTarget(null);
                              }}
                            />
                          )}
                        </div>
                      );
                    }) : idleTrainHints.slice(0, 3).map((hint) => (
                      <div className="ops-inset ops-line" key={hint.trainsetId}>
                        <div className="ops-summary">
                          <strong>{hint.trainLabel}</strong>
                          <span className="mono">Idle {hint.idleHoursPerDay} jam / hari</span>
                        </div>
                        <div className="ops-action-row">
                          {hint.anchorStationIds.slice(0, 2).map((stationId) => (
                            <button
                              key={stationId}
                              type="button"
                              className="game-btn"
                              onClick={() => openRouteBuilderFromStation(stationId, hint.trainsetId)}
                            >
                              <Plus size={14} /> Relasi {game.stations[stationId]?.code ?? stationId}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    {!hasMatches && !idleTrainHints.length && <span className="ops-meta">Belum ada trainset idle.</span>}
                    </div>
                  </details>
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
                  {(() => {
                    let operatingCount = 0;
                    let depotCount = 0;
                    let krlCount = 0;
                    let rotasiCount = 0;
                    let alertCount = 0;
                    for (let i = 0; i < trains.length; i++) {
                      const tr = trains[i];
                      const isOperating =
                        tr.routeId !== null && tr.status !== 'parked' && tr.status !== 'maintenance';
                      if (isOperating) operatingCount++;
                      else depotCount++;
                      if (isElectricEmuTrain(tr)) krlCount++;
                      if (getTrainAssignedRouteIds(tr).length > 1) rotasiCount++;
                      if (
                        tr.status === 'breakdown' ||
                        tr.status === 'waiting_fuel' ||
                        evaluateTrainMaintenance(tr, game.simTimeSec).isDueOrOverdue
                      ) {
                        alertCount++;
                      }
                    }
                    return (
                      [
                        ['all', `Semua (${trains.length + rescueUnits.length})`],
                        ['operating', `Operasi (${operatingCount})`],
                        ['depot', `Depo (${depotCount})`],
                        ['krl', `KRL (${krlCount})`],
                        ['idle_rotation', `Rotasi (${rotasiCount})`],
                        ['rescue', `Evakuasi (${rescueUnits.length})`],
                        ['alert', `Gangguan (${alertCount})`],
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
                    ));
                  })()}
                </div>

                <button
                  type="button"
                  className="game-btn"
                  onClick={() => {
                    sfx.click();
                    openLiveryStudio();
                  }}
                >
                  <Palette size={13} /> Livery
                </button>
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

              {trains.length === 0 && rescueUnits.length === 0 ? (
                <div className="game-card">
                  <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                    Belum ada armada / klik <strong>+ Rakit</strong> di atas.
                  </div>
                </div>
              ) : (
                (() => {
                  const q = fleetSearch.trim().toLowerCase();
                  const filteredTrains =
                    fleetFilter === 'rescue'
                      ? []
                      : trains.filter((tr) => {
                          const rIds = getTrainAssignedRouteIds(tr).filter((rid) => Boolean(game.routes[rid]));
                          if (fleetFilter === 'operating') {
                            if (!tr.routeId || tr.status === 'parked' || tr.status === 'maintenance') return false;
                          } else if (fleetFilter === 'depot') {
                            if (tr.routeId && tr.status !== 'parked' && tr.status !== 'maintenance') return false;
                          } else if (fleetFilter === 'krl') {
                            if (!isElectricEmuTrain(tr)) return false;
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

                  const filteredRescueUnits = rescueUnits.filter((ru) => {
                    if (fleetFilter === 'krl' || fleetFilter === 'idle_rotation' || fleetFilter === 'alert') {
                      return false;
                    }
                    if (fleetFilter === 'operating' && ru.status === 'standby') return false;
                    if (fleetFilter === 'depot' && ru.status !== 'standby') return false;
                    if (!q) return true;
                    const homeSt = game.stations[ru.homeDepotStationId];
                    const hay = `${ru.name} ${ru.code} evakuasi penolong nr ${homeSt?.name ?? ''} ${homeSt?.code ?? ''}`.toLowerCase();
                    return hay.includes(q);
                  });

                  if (filteredTrains.length === 0 && filteredRescueUnits.length === 0) {
                    return (
                      <div className="game-card">
                        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                          Tidak ada hasil
                        </div>
                      </div>
                    );
                  }

                  return (
                    <>
                      {trains.length === 0 && fleetFilter !== 'rescue' && (
                        <div className="game-card">
                          <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                            Belum ada rangkaian komersial / klik <strong>+ Rakit</strong> di atas.
                          </div>
                        </div>
                      )}
                      {filteredTrains.map((t) => {
                  const trainIsFreight = isFreightTrainset(t);
                  const m = computeConsistMetrics(
                    t.locoSpecId,
                    t.carriageSpecIds,
                    trainIsFreight ? 540 : 300,
                    t.carriageConfigs,
                    t.secondaryLocoSpecId
                  );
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
                                ? trainIsFreight ? 'BONGKAR MUAT' : 'BOARDING'
                                : t.status === 'turnaround'
                                  ? 'LANGSIR'
                                  : t.status === 'waiting_schedule'
                                    ? 'SLOT'
                                    : t.status === 'waiting_signal'
                                      ? getSignalHoldLabel(t.signalHoldReason)
                                      : t.status === 'maintenance'
                                        ? activeSvcKind === 'PA'
                                          ? 'OVERHAUL PA'
                                          : `SERVIS ${activeSvcKind ?? 'DEPO'}`
                                        : 'DEPO';
                  const isAssignOpen = isExpanded && expandedMode === 'assign';
                  const isDetailOpen = isExpanded && expandedMode === 'detail';
                  const toggleCard = (mode: 'assign' | 'detail') => {
                    sfx.click();
                    setParkingTarget(null);
                    if (isExpanded && expandedMode === mode) {
                      setExpandedMode('menu');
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
                  const stagingSt =
                    t.stablingLocation === 'station_platform' &&
                    t.stagingStationId &&
                    t.stagingStationId !== t.lastStationId
                      ? game.stations[t.stagingStationId]
                      : null;
                  const depotStId = t.stablingDepotStationId ?? t.lastStationId;
                  const depotStName = game.stations[depotStId]?.name ?? curStName;
                  const location: { kind: 'alert' | 'depot' | 'balai_yasa' | 'line' | 'platform'; label: string } =
                    t.status === 'breakdown' || t.status === 'waiting_fuel'
                      ? { kind: 'alert', label: `${statusLabel} · ${curStName}` }
                      : t.status === 'maintenance'
                        ? t.maintenance?.activeServiceFacility === 'balai_yasa'
                          ? {
                              kind: 'balai_yasa',
                              label: t.maintenance?.activeBalaiYasaName ?? resolveNearestUnlockedBalaiYasa(game, t.lastStationId).name,
                            }
                          : { kind: 'depot', label: `Depo ${depotStName}` }
                        : t.stablingLocation === 'balai_yasa'
                          ? { kind: 'balai_yasa', label: resolveNearestUnlockedBalaiYasa(game, t.lastStationId).name }
                          : t.stablingLocation === 'depot' || t.status === 'parked'
                            ? { kind: 'depot', label: `Depo ${depotStName}` }
                            : t.status === 'running' && assignedRoute
                              ? {
                                  kind: 'line',
                                  label: `Menuju ${
                                    game.stations[
                                      assignedRoute.stationIds[t.direction === 1 ? assignedRoute.stationIds.length - 1 : 0]
                                    ]?.name ?? ''
                                  }`,
                                }
                              : trainIsFreight && t.assignedFreightSidingSlot
                                ? {
                                    kind: 'platform',
                                    label: `Terminal ${curStName} · Siding ${t.assignedFreightSidingSlot}`,
                                  }
                                : stagingSt
                                  ? {
                                      kind: 'platform',
                                      label: `Peron ${stagingSt.name}${t.assignedPlatformTrack ? ` · J${t.assignedPlatformTrack}` : ''} (→ ${curSt?.code ?? t.lastStationId})`,
                                    }
                                  : {
                                      kind: 'platform',
                                      label: `Peron ${curStName}${t.assignedPlatformTrack ? ` · Jalur ${t.assignedPlatformTrack}` : ''}`,
                                    };

                  return (
                    <div
                      key={t.id}
                      className={`game-card fleet-card${isAlert ? ' highlight' : ''}${isExpanded ? ' is-open' : ''}`}
                    >
                      {/* Single-line Bar Header: Nama + Posisi + Chevron (Tugaskan Relasi & Detail muncul di dropdown) */}
                      <button
                        type="button"
                        className={`fleet-card-head fleet-card-bar${
                          (game.tutorialStep === 6 || game.tutorialStep === 10) && !t.routeId && !isExpanded
                            ? ' tutorial-red-box'
                            : ''
                        }`}
                        aria-expanded={isExpanded}
                        onClick={() => {
                          sfx.click();
                          setParkingTarget(null);
                          if (isExpanded) {
                            setExpandedTrainId(null);
                            if (editingTrainId === t.id) setEditingTrainId(null);
                            return;
                          }
                          setExpandedTrainId(t.id);
                          setExpandedMode('menu');
                        }}
                      >
                        <strong className="fleet-card-name" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                          {trainIsFreight && (
                            <span
                              className="badge-tag mono"
                              style={{ background: '#b45309', color: '#fff', fontSize: 8, padding: '1px 4px' }}
                            >
                              BARANG · {m.cargoCapacityTons}t
                            </span>
                          )}
                          {t.secondaryLocoSpecId && (
                            <span
                              className="badge-tag mono"
                              style={{ background: '#334155', color: '#fde68a', fontSize: 8, padding: '1px 4px' }}
                            >
                              2× LOKO
                            </span>
                          )}
                          <span>{assignedRoute ? formatTrainServiceLabel(game, t) : t.name}</span>
                        </strong>
                        <span className="fleet-card-bar-right">
                          <span className="fleet-card-location" data-kind={location.kind} title={statusLabel}>
                            <span className="fleet-card-dot" aria-hidden="true" />
                            <span className="fleet-card-location-text">{location.label}</span>
                          </span>
                          <span className="fleet-card-chevron" aria-hidden="true">
                            {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                          </span>
                        </span>
                      </button>

                      {/* Expanded Dropdown Details */}
                      {isExpanded && (
                        <div className="fleet-card-dropdown">
                          <div className="fleet-card-actions fleet-card-dropdown-actions">
                            <button
                              type="button"
                              className={`game-btn primary fleet-card-assign${isAssignOpen ? ' is-open' : ''}${
                                (game.tutorialStep === 6 || game.tutorialStep === 10) && !t.routeId && !isAssignOpen
                                  ? ' tutorial-red-box'
                                  : ''
                              }`}
                              aria-pressed={isAssignOpen}
                              onClick={() => toggleCard('assign')}
                            >
                              <RouteIcon size={13} /> Tugaskan Relasi
                            </button>
                            <button
                              type="button"
                              className={`game-btn${isDetailOpen ? ' primary' : ''}`}
                              aria-pressed={isDetailOpen}
                              onClick={() => toggleCard('detail')}
                            >
                              Detail
                            </button>
                          </div>
                          {expandedMode === 'detail' && (
                            <>
                          <FleetMaintenanceDetail game={game} train={t} />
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
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                                {isTrainOnLine && (
                                  <button
                                    type="button"
                                    className="game-btn"
                                    style={{ padding: '5px 11px', fontSize: 10.5 }}
                                    title="Pantau posisi di peta"
                                    onClick={() => {
                                      sfx.click();
                                      setSelectedTrainId(t.id);
                                      setFollowTrainId(t.id);
                                      setActivePanel(null);
                                    }}
                                  >
                                    <Eye size={11} /> Pantau
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="game-btn"
                                  style={{ padding: '5px 11px', fontSize: 10.5 }}
                                  title="Ubah nama rangkaian"
                                  onClick={() => {
                                    sfx.click();
                                    setEditingTrainId(t.id);
                                    setEditTrainName(t.name);
                                  }}
                                >
                                  <Pencil size={10.5} /> Ubah Nama
                                </button>
                                <button
                                  type="button"
                                  className="game-btn"
                                  style={{ padding: '5px 11px', fontSize: 10.5 }}
                                  title="Buat atau pasang livery"
                                  onClick={() => {
                                    sfx.click();
                                    openLiveryStudio(t.id);
                                  }}
                                >
                                  <Palette size={10.5} /> Livery
                                </button>
                                <button
                                  type="button"
                                  className={`game-btn${dupTargetId === t.id ? ' primary' : ''}`}
                                  style={{ padding: '5px 11px', fontSize: 10.5 }}
                                  aria-expanded={dupTargetId === t.id}
                                  title="Duplikat susunan rangkaian & livery ini"
                                  onClick={() => {
                                    sfx.click();
                                    if (dupTargetId === t.id) {
                                      setDupTargetId(null);
                                    } else {
                                      setDupTargetId(t.id);
                                      setDupQty(1);
                                    }
                                  }}
                                >
                                  <Copy size={10.5} /> Duplikat
                                </button>
                              </div>
                            )}
                          </div>

                          {dupTargetId === t.id && (() => {
                            const dupCostInfo = getBatchTrainsetBuildCostBreakdown(
                              game,
                              t.locoSpecId,
                              t.carriageSpecIds,
                              dupQty
                            );
                            const dupHasLocked =
                              !isLocoUnlockedByResearch(game, t.locoSpecId) ||
                              t.carriageSpecIds.some((cid) => !isCarriageUnlockedByResearch(game, cid));
                            const dupCanAfford = game.cash >= dupCostInfo.cashCost;
                            return (
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: 8,
                                  flexWrap: 'wrap',
                                  padding: '7px 9px',
                                  background: 'var(--surface-alt)',
                                  border: '1px solid var(--cobalt)',
                                  borderRadius: 8,
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--ink)' }}>
                                    Duplikat {t.code}
                                  </span>
                                  <div
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 2,
                                      background: 'var(--surface)',
                                      border: '1px solid var(--rule)',
                                      borderRadius: 6,
                                      padding: 2,
                                    }}
                                    role="group"
                                    aria-label="Jumlah duplikat"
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
                                    <span className="mono" style={{ minWidth: 24, textAlign: 'center', fontSize: 10.5, fontWeight: 800 }}>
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
                                    amount={dupCostInfo.cashCost}
                                    label={dupCostInfo.cashCost === 0 ? 'Rp 0' : undefined}
                                    tone={dupCostInfo.cashCost === 0 ? 'free' : 'price'}
                                    size="xs"
                                  />
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <button
                                    type="button"
                                    className="game-btn primary"
                                    style={{ padding: '4px 9px', fontSize: 10 }}
                                    disabled={dupHasLocked || !dupCanAfford}
                                    onClick={() => {
                                      const created = duplicateTrainset(t.id, dupQty);
                                      if (created) {
                                        setDupTargetId(null);
                                        setDupQty(1);
                                      }
                                    }}
                                  >
                                    <Copy size={10} />{' '}
                                    {dupHasLocked
                                      ? 'Sarana Terkunci'
                                      : !dupCanAfford
                                        ? 'Kas Kurang'
                                        : `Beli Duplikat ${dupQty > 1 ? `${dupQty}×` : ''}`.trim()}
                                  </button>
                                  <button
                                    type="button"
                                    className="game-btn"
                                    style={{ padding: '4px 6px' }}
                                    aria-label="Tutup duplikat"
                                    onClick={() => setDupTargetId(null)}
                                  >
                                    <X size={11} />
                                  </button>
                                </div>
                              </div>
                            );
                          })()}

                          <div className="ops-inset fleet-consist">
                            <div className="ops-section-heading">
                              <h3>Susunan Rangkaian</h3>
                              <span className="ops-chip mono">{t.carriageSpecIds.length}/{m.maxCarriages} gerbong</span>
                            </div>
                            <div className="fleet-consist-track" role="group" aria-label="Lokomotif dan gerbong sesuai urutan rangkaian">
                              {t.carriageSpecIds.map((specId, index) => {
                                const carriageName = CARRIAGE_CATALOG[specId]?.name ?? specId;
                                return (
                                  <button
                                    key={`${specId}-${index}`}
                                    type="button"
                                    className="fleet-consist-coach"
                                    aria-label={`Lepas gerbong ${index + 1}, ${carriageName}, ke Gudang Depo`}
                                    title={`Lepas ${carriageName} ke Gudang Depo`}
                                    onClick={() => detachCarriageFromTrainset(t.id, index)}
                                  >
                                    <RealTrainUnitSvg
                                      kind={m.isElectricEmu && index === 0 ? 'loco' : 'coach'}
                                      specId={m.isElectricEmu && index === 0 ? t.locoSpecId : specId}
                                      livery={t.livery}
                                      title={carriageName}
                                      hideBadge
                                      view={m.isElectricEmu && index === 0 ? 'side-left' : 'consist'}
                                    />
                                    <X className="fleet-consist-remove" size={15} aria-hidden="true" />
                                  </button>
                                );
                              })}
                              <div className="fleet-consist-loco">
                                <RealTrainUnitSvg kind="loco" specId={t.locoSpecId} livery={t.livery} title={LOCO_CATALOG[t.locoSpecId]?.name ?? t.locoSpecId} hideBadge view="consist" />
                              </div>
                              {!t.carriageSpecIds.length && <span className="ops-meta">Belum ada gerbong.</span>}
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
                                {storedCarriageEntries
                                  .filter(([specId]) => Boolean(m.isElectricEmu) === isElectricEmuCarriage(specId))
                                  .map(([specId, qty]) => {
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
                              const canAssign = m.isValid && t.status !== 'maintenance' && t.status !== 'breakdown' &&
                                t.status !== 'waiting_fuel' && t.pendingTransition?.kind !== 'maintenance' && !t.pendingTransition?.parking && !t.pendingTransition?.journeyChange;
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
                                if (!canAssign || !evalDraft.canApprove) return;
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
                              const trainCompatibleRoutes = sortedAssignableRoutes.filter(
                                (r) => isFreightRoute(r) === trainIsFreight
                              );
                              return (
                                <>
                                  <div className={isTutAssignTarget && !evalDraft.hasChanges ? 'tutorial-red-box' : undefined} style={{ padding: isTutAssignTarget && !evalDraft.hasChanges ? 5 : 0 }}>
                                    {isTutAssignTarget && !evalDraft.hasChanges && (
                                      <span className="tutorial-red-tag" style={{ marginBottom: 4 }}>1. Pilih Relasi Dinas</span>
                                    )}
                                    <div className="fleet-assign-toolbar">
                                      <div className="fleet-assign-toolbar-meta">
                                        <span className="fleet-assign-toolbar-title">
                                          {trainIsFreight ? 'Relasi KA Barang Tersedia' : 'Relasi Tersedia'}
                                        </span>
                                        <span className="fleet-assign-count-pill mono">{trainCompatibleRoutes.length}</span>
                                        <div className="fleet-assign-sort-group" role="group" aria-label="Urutkan daftar relasi">
                                          <button
                                            type="button"
                                            className={`fleet-assign-sort-btn${assignSortBy === 'newest' ? ' active' : ''}`}
                                            onClick={() => toggleAssignSort('newest')}
                                          >
                                            {assignSortBy === 'newest' && assignSortDir === 'asc' ? 'Terlama' : 'Terbaru'}
                                            {renderSortIcon('newest')}
                                          </button>
                                          <button
                                            type="button"
                                            className={`fleet-assign-sort-btn${assignSortBy === 'name' ? ' active' : ''}`}
                                            onClick={() => toggleAssignSort('name')}
                                          >
                                            Nama
                                            {renderSortIcon('name')}
                                          </button>
                                          <button
                                            type="button"
                                            className={`fleet-assign-sort-btn${assignSortBy === 'distance' ? ' active' : ''}`}
                                            onClick={() => toggleAssignSort('distance')}
                                          >
                                            Jarak
                                            {renderSortIcon('distance')}
                                          </button>
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        className="fleet-assign-new-btn"
                                        disabled={!canAssign}
                                        onClick={() => {
                                          sfx.click();
                                          openRouteBuilderForAssignment(t.id);
                                        }}
                                      >
                                        <Plus size={12} /> Relasi Baru
                                      </button>
                                    </div>

                                    <div className="fleet-assign-table-wrap" role="region" aria-label="Tabel pilihan relasi dinas">
                                      {trainCompatibleRoutes.length === 0 ? (
                                        <div className="fleet-assign-empty">
                                          {trainIsFreight
                                            ? 'Belum ada relasi KA Barang aktif.'
                                            : 'Belum ada relasi aktif.'}
                                        </div>
                                      ) : (
                                        <table className="fleet-assign-table">
                                          <thead>
                                            <tr>
                                              <th>
                                                <button
                                                  type="button"
                                                  className={`fleet-assign-th-btn${assignSortBy === 'name' ? ' active' : ''}`}
                                                  onClick={() => toggleAssignSort('name')}
                                                >
                                                  Relasi {renderSortIcon('name')}
                                                </button>
                                              </th>
                                              <th>Lintas</th>
                                              <th className="col-hide-sm">
                                                <button
                                                  type="button"
                                                  className={`fleet-assign-th-btn${assignSortBy === 'distance' ? ' active' : ''}`}
                                                  onClick={() => toggleAssignSort('distance')}
                                                >
                                                  Jarak {renderSortIcon('distance')}
                                                </button>
                                              </th>
                                              <th className="col-hide-sm">
                                                <button
                                                  type="button"
                                                  className={`fleet-assign-th-btn${assignSortBy === 'assigned' ? ' active' : ''}`}
                                                  onClick={() => toggleAssignSort('assigned')}
                                                >
                                                  Armada {renderSortIcon('assigned')}
                                                </button>
                                              </th>
                                              <th>Aksi</th>
                                            </tr>
                                          </thead>
                                          <tbody>
                                            {trainCompatibleRoutes.map((r) => {
                                              const selected = evalDraft.effectiveRouteId === r.id;
                                              const isCurrent = t.routeId === r.id;
                                              const needsGapeka = requiresInitialGapeka(r);
                                              const trainIsEmu = isElectricEmuTrain(t);
                                              const routeIsCommuter = isCommuterRoute(r);
                                              const routeIsLaa = isRouteFullyElectrified(game, r.segmentIds);
                                              const tractionBlocked =
                                                (trainIsEmu && !routeIsLaa) || (!trainIsEmu && routeIsCommuter);
                                              const isDisabled = !canAssign || needsGapeka || tractionBlocked;
                                              const codeA = game.stations[r.stationIds[0]]?.code ?? r.stationIds[0];
                                              const codeB =
                                                game.stations[r.stationIds[r.stationIds.length - 1]]?.code ??
                                                r.stationIds[r.stationIds.length - 1];
                                              const assignedCount = assignedCountByRoute[r.id] ?? 0;
                                              const routeReqCount = requiredTrainsetsByRoute[r.id] ?? 1;
                                              const handleSelectRow = () => {
                                                if (isDisabled) return;
                                                sfx.click();
                                                setAssignDraft(draftSelectRoute(t, r.id));
                                                scrollToSlotSection();
                                              };
                                              return (
                                                <tr
                                                  key={r.id}
                                                  className={`${selected ? 'selected' : ''}${isDisabled ? ' is-disabled' : ''}`}
                                                  aria-selected={selected}
                                                  onClick={handleSelectRow}
                                                >
                                                  <td>
                                                    <div className="fleet-assign-route-cell">
                                                      <span
                                                        className="fleet-assign-color-dot"
                                                        style={{ background: r.color }}
                                                        aria-hidden="true"
                                                      />
                                                      <div className="fleet-assign-route-name">
                                                        <strong>{r.name}</strong>
                                                        <div className="fleet-assign-route-badges">
                                                          {routeIsCommuter && (
                                                            <span
                                                              className="fleet-assign-tag"
                                                              style={{ background: 'rgba(2, 132, 199, 0.14)', color: '#0369a1' }}
                                                            >
                                                              KRL
                                                            </span>
                                                          )}
                                                          {routeIsLaa && !routeIsCommuter && (
                                                            <span
                                                              className="fleet-assign-tag"
                                                              style={{ background: 'rgba(14, 165, 233, 0.12)', color: '#0284c7' }}
                                                            >
                                                              LAA
                                                            </span>
                                                          )}
                                                          {r.id === newestRouteId && sortedAssignableRoutes.length > 1 && (
                                                            <span className="fleet-assign-tag is-new">Terbaru</span>
                                                          )}
                                                          {isCurrent && (
                                                            <span className="fleet-assign-tag is-active">Aktif</span>
                                                          )}
                                                          {needsGapeka && (
                                                            <span className="fleet-assign-tag is-warn">Simpan GAPEKA</span>
                                                          )}
                                                          {trainIsEmu && !routeIsLaa && (
                                                            <span className="fleet-assign-tag is-warn">Butuh LAA</span>
                                                          )}
                                                          {!trainIsEmu && routeIsCommuter && (
                                                            <span className="fleet-assign-tag is-warn">Khusus KRL</span>
                                                          )}
                                                        </div>
                                                      </div>
                                                    </div>
                                                  </td>
                                                  <td>
                                                    <div className="fleet-assign-corridor mono">
                                                      <span className="fleet-assign-code-sq">{codeA}</span>
                                                      <span aria-hidden="true">↔</span>
                                                      <span className="fleet-assign-code-sq">{codeB}</span>
                                                    </div>
                                                  </td>
                                                  <td className="col-hide-sm fleet-assign-num-cell mono">
                                                    {r.totalDistanceKm} km
                                                  </td>
                                                  <td className="col-hide-sm fleet-assign-num-cell mono">
                                                    <span
                                                      style={{
                                                        color:
                                                          assignedCount >= routeReqCount
                                                            ? 'var(--emerald)'
                                                            : 'var(--amber)',
                                                        fontWeight: 800,
                                                      }}
                                                      title={`Terisi ${assignedCount} dari ${routeReqCount} rangkaian yang dibutuhkan`}
                                                    >
                                                      {assignedCount}/{routeReqCount} KA
                                                    </span>
                                                  </td>
                                                  <td>
                                                    <button
                                                      type="button"
                                                      aria-pressed={selected}
                                                      className={`fleet-assign-pick-btn${selected ? ' selected' : ''}`}
                                                      disabled={isDisabled}
                                                      onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleSelectRow();
                                                      }}
                                                    >
                                                      {selected ? (
                                                        <>
                                                          <Check size={11} /> Dipilih
                                                        </>
                                                      ) : needsGapeka ? (
                                                        'GAPEKA'
                                                      ) : (
                                                        'Pilih'
                                                      )}
                                                    </button>
                                                  </td>
                                                </tr>
                                              );
                                            })}
                                          </tbody>
                                        </table>
                                      )}
                                    </div>
                                    <div className="fleet-assign-park" aria-label="Parkir untuk Maintenance manual">
                                      {(['depot', 'balai_yasa'] as const).map((facility) => (
                                        <button
                                          type="button"
                                          key={facility}
                                          className="game-btn"
                                          aria-pressed={parkingTarget?.trainId === t.id && parkingTarget.facility === facility}
                                          disabled={Boolean(t.pendingTransition) || !getTrainParkingPlan(game, t, facility) || (!t.routeId && t.stablingLocation === facility)}
                                          onClick={() => setParkingTarget({ trainId: t.id, facility })}
                                        >
                                          Parkir di {facility === 'depot' ? 'Depo' : 'Balai Yasa'}
                                        </button>
                                      ))}
                                    </div>
                                    {parkingTarget?.trainId === t.id && (() => {
                                      const plan = getTrainParkingPlan(game, t, parkingTarget.facility);
                                      if (!plan || t.pendingTransition) return null;
                                      return (
                                        <div className="ops-inset ops-line fleet-parking-review">
                                          <div className="ops-summary">
                                            <strong>{plan.name}</strong>
                                            <span>{plan.afterStationId ? `Setelah tiba di ${game.stations[plan.afterStationId]?.name ?? plan.afterStationId}` : 'Parkir sekarang'} · {t.routeId ? 'Penugasan dilepas' : 'Maintenance manual'}</span>
                                          </div>
                                          <div className="ops-action-row">
                                            <button type="button" className="game-btn" onClick={() => setParkingTarget(null)}>Batal</button>
                                            <button type="button" className="game-btn primary" onClick={() => {
                                              parkTrainsetForMaintenance(t.id, plan.facility);
                                              setParkingTarget(null);
                                              setAssignDraft(null);
                                            }}>Konfirmasi Parkir</button>
                                          </div>
                                        </div>
                                      );
                                    })()}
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
                                    const slotCoverage = getRouteSlotCoverageSummary(
                                      game,
                                      activeRouteIdForSlots,
                                      {
                                        dispatchMode,
                                        startSlotId: evalDraft.effectiveSlotId,
                                        pinnedSlotIds: evalDraft.effectivePinnedSlotIds,
                                      },
                                      t.id
                                    );
                                    const cycleSlotSet = new Set(slotCoverage.draftCycleSlotIds);
                                    const activeAnchorSlotId =
                                      dispatchMode === 'pinned_slot'
                                        ? null
                                        : (evalDraft.effectiveSlotId ?? slotCoverage.draftCycleSlotIds[0] ?? null);
                                    const trainsAfterAssign =
                                      slotCoverage.assignedOtherTrainsets +
                                      (slotCoverage.draftCycleSlotIds.length > 0 ? 1 : 0);
                                    return (
                                    <div
                                      ref={slotSectionRef}
                                      tabIndex={-1}
                                      className={`ops-inset ${isTutAssignTarget && evalDraft.hasChanges ? 'tutorial-red-box' : ''}`}
                                      style={{ outline: 'none' }}
                                    >
                                      {isTutAssignTarget && evalDraft.hasChanges && (
                                        <span className="tutorial-red-tag">2. Cek Slot Jam Berangkat</span>
                                      )}
                                      <div className="ops-section-heading">
                                        <h3>Slot Keberangkatan</h3>
                                        <div className="ops-action-row">
                                          {(['auto_pool', 'pinned_slot'] as const).map((mode) => (
                                            <button
                                              key={mode}
                                              type="button"
                                              className="game-btn"
                                              aria-pressed={dispatchMode === mode}
                                              onClick={() => {
                                                sfx.click();
                                                setAssignDraft((prev) => draftSelectDispatchMode(t, prev, mode));
                                              }}
                                            >
                                              {mode === 'auto_pool' ? 'Auto' : 'Pilih Slot'}
                                            </button>
                                          ))}
                                        </div>
                                      </div>
                                      <div
                                        style={{
                                          display: 'flex',
                                          justifyContent: 'space-between',
                                          alignItems: 'center',
                                          flexWrap: 'wrap',
                                          gap: 6,
                                          padding: '5px 8px',
                                          borderRadius: 7,
                                          fontSize: 10,
                                          fontWeight: 700,
                                          background:
                                            slotCoverage.uncoveredSlotIds.length === 0
                                              ? 'rgba(16, 185, 129, 0.12)'
                                              : 'rgba(245, 158, 11, 0.12)',
                                          border: `1px solid ${
                                            slotCoverage.uncoveredSlotIds.length === 0
                                              ? 'rgba(16, 185, 129, 0.35)'
                                              : 'rgba(245, 158, 11, 0.38)'
                                          }`,
                                          color: 'var(--ink)',
                                        }}
                                      >
                                        <span className="mono">
                                          Terjadwal: {slotCoverage.coveredAfterAssignCount}/{slotCoverage.totalSlots} slot ·{' '}
                                          {trainsAfterAssign}/{slotCoverage.requiredTrainsets} rangkaian
                                        </span>
                                        <span
                                          style={{
                                            fontWeight: 800,
                                            color:
                                              slotCoverage.uncoveredSlotIds.length === 0
                                                ? 'var(--emerald)'
                                                : '#b45309',
                                          }}
                                        >
                                          {slotCoverage.uncoveredSlotIds.length === 0
                                            ? 'Semua jadwal relasi terpenuhi'
                                            : `${slotCoverage.uncoveredSlotIds.length} slot kosong · butuh ${slotCoverage.remainingTrainsetsNeeded} rangkaian baru`}
                                        </span>
                                      </div>
                                      <div className="ops-slot-grid">
                                        {timeSlots.map((slot) => {
                                          const isLiveAnchor =
                                            evalDraft.live.routeId === evalDraft.effectiveRouteId &&
                                            evalDraft.live.slotId === slot.slotId;
                                          const pinned = dispatchMode === 'pinned_slot' && pinnedSet.has(slot.slotId);
                                          const isAnchorSlot =
                                            dispatchMode !== 'pinned_slot' && activeAnchorSlotId === slot.slotId;
                                          const isCycleCovered =
                                            dispatchMode !== 'pinned_slot' &&
                                            cycleSlotSet.has(slot.slotId) &&
                                            !isAnchorSlot;
                                          const selected =
                                            dispatchMode === 'pinned_slot'
                                              ? pinned
                                              : isAnchorSlot || isCycleCovered;
                                          const status = pinned
                                            ? 'Terkunci'
                                            : isLiveAnchor && isAnchorSlot
                                              ? 'Aktif'
                                              : isAnchorSlot
                                                ? 'Dipilih'
                                                : isCycleCovered
                                                  ? 'Terjadwal'
                                                  : slot.isAvailable
                                                    ? 'Kosong'
                                                    : 'Terisi';
                                          const cycleNote = isCycleCovered
                                            ? 'Otomatis dijalani rangkaian ini'
                                            : undefined;
                                          return (
                                            <DepartureSlotTile
                                              key={slot.slotId}
                                              slot={slot}
                                              selected={selected}
                                              status={status}
                                              note={cycleNote}
                                              disabled={!canAssign || (!slot.isAvailable && !selected)}
                                              onClick={() => {
                                                sfx.click();
                                                setAssignDraft((prev) => draftSelectSlot(t, prev, slot.slotId));
                                              }}
                                            />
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
                                          disabled={!canAssign || !evalDraft.canApprove}
                                          onClick={applyAssignDraft}
                                        >
                                          <Check size={11} /> Setujui
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  {/* Multi-Route Idle Rotation Roster — collapses into dropdown when no eligible idle rotation exists */}
                                  {rosteredIds.length > 0 && (() => {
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
                                    const readyIdleCount = evaluated.filter(
                                      ({ check }) => check.compatible || check.canAdaptFrequency
                                    ).length;
                                    const shouldOpenByDefault = readyIdleCount > 0 || rosteredIds.length > 1;
                                    return (
                                    <details className="ops-inset fleet-idle-dropdown" open={shouldOpenByDefault}>
                                      <summary className="fleet-idle-summary">
                                        <div className="ops-section-heading">
                                          <h3>Rotasi Idle</h3>
                                          <span
                                            className="ops-chip mono"
                                            data-tone={readyIdleCount > 0 ? 'positive' : 'neutral'}
                                          >
                                            {readyIdleCount > 0
                                              ? `${readyIdleCount} siap`
                                              : rosteredIds.length > 1
                                                ? `${rosteredIds.length} relasi`
                                                : 'Tidak tersedia'}
                                          </span>
                                        </div>
                                        <ChevronDown size={13} className="fleet-idle-chevron" aria-hidden="true" />
                                      </summary>

                                      <div className="fleet-idle-body">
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

                                      {otherRoutes.length === 0 ? (
                                        <div style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                                          Belum ada relasi terhubung di {Array.from(anchorIds).map((id) => game.stations[id]?.code ?? id).join(' · ')}
                                        </div>
                                      ) : (
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                            {evaluated.map(({ route: r, check }) => {
                                              const isPickingIdle =
                                                idleSlotPickTarget?.trainId === t.id &&
                                                idleSlotPickTarget?.routeId === r.id;
                                              return (
                                              <div
                                                key={r.id}
                                                className="ops-inset ops-idle-candidate"
                                                data-state={isPickingIdle ? 'selected' : check.canAdaptFrequency && !check.compatible ? 'warning' : 'neutral'}
                                              >
                                                 <div className="ops-line">
                                                  <div className="ops-summary">
                                                    <strong>{r.name}</strong>
                                                    <span className="mono">{r.stationIds[0]} ↔ {r.stationIds.at(-1)} · {check.candidateWindowSummary}</span>
                                                  </div>
                                                  <div className="ops-action-row">
                                                    {check.partialSlotFit && <span className="ops-chip mono">Slot {check.compatibleTripNos.join(' · ')}</span>}
                                                    {check.compatible ? (
                                                      <button
                                                        type="button"
                                                        className="game-btn primary"
                                                        aria-expanded={isPickingIdle}
                                                        disabled={!canAssign}
                                                        onClick={() => setIdleSlotPickTarget(isPickingIdle ? null : { trainId: t.id, routeId: r.id })}
                                                      >
                                                        Pilih Slot
                                                      </button>
                                                    ) : check.canAdaptFrequency ? (
                                                      <button
                                                        type="button"
                                                        className="game-btn"
                                                        disabled={!canAssign}
                                                        onClick={() => adaptRouteForIdleTrain(t.id, r.id)}
                                                      >
                                                        +1 Frekuensi
                                                      </button>
                                                    ) : <span className="ops-chip" data-tone="warning">Bentrok</span>}
                                                  </div>
                                                </div>

                                                {isPickingIdle && check.compatible && canAssign && (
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
                                      )}
                                      </div>
                                    </details>
                                    );
                                  })()}
                                </>
                              );
                            })()}
                          </div>
                          )}

                          {expandedMode === 'detail' && (
                            <>
                          <TrainDiningSummaryStrip game={game} train={t} />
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
                })}
                      {filteredRescueUnits.map((ru) => {
                        const consist = getRescueUnitConsist(ru);
                        const isExpanded = expandedTrainId === ru.id;
                        const homeSt = game.stations[ru.homeDepotStationId];
                        const curSt = game.stations[ru.currentStationId];
                        const ruLocKind: 'alert' | 'depot' | 'line' =
                          ru.status === 'en_route' || ru.status === 'recovering'
                            ? 'alert'
                            : ru.status === 'returning'
                              ? 'line'
                              : 'depot';
                        const ruLocLabel =
                          ru.status === 'en_route'
                            ? `Prioritas · Menuju ${curSt?.code ?? ru.currentStationId}`
                            : ru.status === 'recovering'
                              ? `Evakuasi · ${curSt?.name ?? ru.currentStationId}`
                              : ru.status === 'returning'
                                ? `Kembali ke Depo ${homeSt?.code ?? ru.homeDepotStationId}`
                                : `Depo ${homeSt?.name ?? ru.homeDepotStationId}`;

                        return (
                          <div
                            key={ru.id}
                            className={`game-card fleet-card${ru.status !== 'standby' ? ' highlight' : ''}${isExpanded ? ' is-open' : ''}`}
                          >
                            <button
                              type="button"
                              className="fleet-card-head fleet-card-bar"
                              aria-expanded={isExpanded}
                              onClick={() => {
                                sfx.click();
                                setExpandedTrainId(isExpanded ? null : ru.id);
                                setExpandedMode('menu');
                              }}
                            >
                              <strong className="fleet-card-name" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                                <span
                                  className="badge-tag mono"
                                  style={{ background: '#d97706', color: '#fff', fontSize: 8, padding: '1px 5px' }}
                                >
                                  EVAKUASI · {ru.code}
                                </span>
                                <span>{ru.name}</span>
                              </strong>
                              <span className="fleet-card-bar-right">
                                <span className="fleet-card-location" data-kind={ruLocKind}>
                                  <span className="fleet-card-dot" aria-hidden="true" />
                                  <span className="fleet-card-location-text">{ruLocLabel}</span>
                                </span>
                                <span className="fleet-card-chevron" aria-hidden="true">
                                  {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                                </span>
                              </span>
                            </button>

                            {isExpanded && (
                              <div className="fleet-card-body" style={{ display: 'grid', gap: 8, paddingTop: 8 }}>
                                <div className="consist-strip" style={{ overflowX: 'auto' }}>
                                  {consist.carriageSpecIds.map((cid, idx) => {
                                    const rSpec = MAINTENANCE_RESCUE_CATALOG[cid];
                                    const cSpec = CARRIAGE_CATALOG[cid];
                                    return (
                                      <RealTrainUnitSvg
                                        key={`${ru.id}_${cid}_${idx}`}
                                        kind={rSpec ? 'special' : 'coach'}
                                        specId={cid}
                                        livery={consist.livery}
                                        title={rSpec?.name ?? cSpec?.name ?? cid}
                                        compact
                                        view="consist"
                                      />
                                    );
                                  })}
                                  <RealTrainUnitSvg
                                    kind="loco"
                                    specId={consist.locoSpecId}
                                    livery={consist.livery}
                                    title={LOCO_CATALOG[consist.locoSpecId]?.name ?? consist.locoSpecId}
                                    compact
                                    view="consist"
                                  />
                                </div>
                                <div className="mono" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 10, color: 'var(--muted)' }}>
                                  <span>{LOCO_CATALOG[consist.locoSpecId]?.code ?? consist.locoSpecId} + {consist.carriageSpecIds.length} Sarana</span>
                                  <span>· {consist.totalLengthM} m</span>
                                  <span>· Kondisi {Math.round(consist.condition)}%</span>
                                  <span>· {ru.rescuesCompleted}× evakuasi</span>
                                </div>
                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                  <button
                                    type="button"
                                    className="game-btn primary"
                                    style={{ padding: '5px 10px', fontSize: 10.5 }}
                                    onClick={() => {
                                      sfx.horn();
                                      const geo = getRescueUnitGeoPosition(game, ru);
                                      setActivePanel(null);
                                      focusMapLocation(geo.lat, geo.lng, 2.2);
                                      setSelectedTrainId(ru.id);
                                      setFollowTrainId(ru.id);
                                    }}
                                  >
                                    <Eye size={12} /> Buka di Peta &amp; Evakuasi
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </>
                  );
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
                      if (prefillCars.length > 0) {
                        setCarriages(prefillCars);
                        setCarriageConfigs([]);
                      }
                      setTab('builder');
                    }}
                  >
                    <TrainFront size={13} /> Rakit dari Gudang
                  </button>
                )}
              </div>

              {/* Parked Complete Trainsets Ready in Depo (including KRL & KA after route deletion) */}
              {(() => {
                const parkedUnassigned = trains.filter(
                  (tr) => !tr.routeId && tr.status === 'parked'
                );
                if (parkedUnassigned.length === 0) return null;
                return (
                  <div className="game-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--cobalt)' }}>
                        RANGKAIAN UTUH PARKIR DI DEPO ({parkedUnassigned.length})
                      </div>
                      <span style={{ fontSize: 10, color: 'var(--muted)' }}>
                        Siap ditugaskan ulang atau dibongkar ke stok satuan
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {parkedUnassigned.map((tr) => {
                        const lSpec = LOCO_CATALOG[tr.locoSpecId];
                        const isKrl = isElectricEmuTrain(tr);
                        const depId = tr.stablingDepotStationId ?? tr.lastStationId;
                        const depCode = game.stations[depId]?.code ?? depId;
                        const unitTotal = isKrl
                          ? tr.carriageSpecIds.length + 1
                          : tr.carriageSpecIds.length;
                        return (
                          <div
                            key={tr.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              padding: '7px 10px',
                              background: 'var(--paper)',
                              border: '1px solid var(--rule-soft)',
                              flexWrap: 'wrap',
                            }}
                          >
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <strong style={{ fontSize: 12 }}>{tr.name}</strong>
                                <span className="badge-tag mono" style={{ background: isKrl ? '#0369a1' : 'var(--ink)', color: '#fff' }}>
                                  {isKrl ? `KRL SF${unitTotal}` : `${lSpec?.code ?? tr.locoSpecId} + ${unitTotal}K`}
                                </span>
                                <span className="mono" style={{ fontSize: 10, color: 'var(--muted)' }}>
                                  Depo {depCode}
                                </span>
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                              <button
                                type="button"
                                className="game-btn primary"
                                style={{ padding: '4px 9px', fontSize: 10 }}
                                onClick={() => {
                                  sfx.click();
                                  setFleetFilter('all');
                                  setTab('list');
                                  setExpandedTrainId(tr.id);
                                  setExpandedMode('assign');
                                }}
                              >
                                <RouteIcon size={11} /> Tugaskan
                              </button>
                              <button
                                type="button"
                                className="game-btn"
                                style={{ padding: '4px 8px', fontSize: 10 }}
                                title="Bongkar rangkaian utuh ini menjadi lokomotif & kereta satuan di Gudang"
                                onClick={() => {
                                  sfx.click();
                                  disbandTrainsetToInventory(tr.id);
                                }}
                              >
                                <Package size={11} /> Bongkar
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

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
                            <RealTrainUnitSvg kind="loco" specId={lSpecId} livery={livery} view="side-card" hideBadge />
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
                              <RealTrainUnitSvg kind="coach" specId={cSpecId} livery={livery} view="side-card" hideBadge />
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
                    {builderMode === 'krl' || metrics.isElectricEmu ? 'Perakitan di Depo KRL' : 'Perakitan di Balai Yasa'}
                  </span>
                  <InfoGuideButton topic={builderMode === 'krl' || metrics.isElectricEmu ? 'krl' : 'depo_by'} />
                </div>
              </div>

              {/* Builder Service Mode Toggle (placed at top so switching mode never shifts buttons under cursor/touch!) */}
              {!isStep2Guided && (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <button
                    type="button"
                    className={`game-btn ${builderMode === 'passenger' ? 'primary' : ''}`}
                    style={{ flex: 1, justifyContent: 'center', padding: '7px 8px', fontSize: 10.5, fontWeight: 800, touchAction: 'manipulation' }}
                    onClick={() => switchBuilderMode('passenger')}
                  >
                    <TrainFront size={13} /> KA Penumpang
                  </button>
                  <button
                    type="button"
                    className={`game-btn ${builderMode === 'krl' ? 'primary' : ''}`}
                    style={{
                      flex: 1,
                      justifyContent: 'center',
                      padding: '7px 8px',
                      fontSize: 10.5,
                      fontWeight: 800,
                      touchAction: 'manipulation',
                      ...(builderMode === 'krl'
                        ? { background: '#0284c7', borderColor: '#0284c7', color: '#fff' }
                        : {}),
                    }}
                    onClick={() => switchBuilderMode('krl')}
                  >
                    <Zap size={13} /> KRL {!isExpansionUnlocked(game, 'commuter_electrification') && '(R&D)'}
                  </button>
                  <button
                    type="button"
                    className={`game-btn ${builderMode === 'freight' ? 'primary' : ''}`}
                    style={{
                      flex: 1,
                      justifyContent: 'center',
                      padding: '7px 8px',
                      fontSize: 10.5,
                      fontWeight: 800,
                      touchAction: 'manipulation',
                      ...(builderMode === 'freight'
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
              {builderMode === 'krl' || metrics.isElectricEmu ? (
                  <div className="game-card" style={{ gap: 6, borderColor: 'rgba(2, 132, 199, 0.35)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 11, color: '#0369a1' }}>
                        DEPO KRL KHUSUS ({unlockedKrlDeps.length}/{krlDepotCatalog.length} AKTIF)
                      </strong>
                      <InfoGuideButton topic="krl" />
                    </div>
                    {unlockedKrlDeps.length === 0 && (
                      <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--vermilion)' }}>
                        Buka minimal 1 Stasiun Depo KRL (MRI / DP / BKD) untuk merakit KRL.
                      </div>
                    )}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 6 }}>
                      {krlDepotCatalog.map((dep) => {
                        const unlocked = Boolean(game.stations[dep.stationId]?.unlocked);
                        const isSelected = unlocked && dep.stationId === activeKrlDepId;
                        return (
                          <button
                            key={dep.stationId}
                            type="button"
                            disabled={!unlocked}
                            onClick={() => {
                              if (!unlocked) return;
                              sfx.click();
                              setSelectedKrlDepotId(dep.stationId);
                            }}
                            style={{
                              padding: '8px 10px',
                              borderRadius: 9,
                              background: isSelected
                                ? 'rgba(2, 132, 199, 0.14)'
                                : unlocked
                                  ? 'var(--surface-alt)'
                                  : 'var(--paper)',
                              border: `1.5px solid ${isSelected ? '#0284c7' : 'var(--rule-soft)'}`,
                              display: 'grid',
                              gap: 4,
                              fontSize: 10,
                              textAlign: 'left',
                              cursor: unlocked ? 'pointer' : 'not-allowed',
                              touchAction: 'manipulation',
                              opacity: unlocked ? 1 : 0.72,
                              fontFamily: 'inherit',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                              <strong style={{ color: unlocked ? 'var(--ink)' : 'var(--muted)' }}>
                                {dep.name}
                              </strong>
                              <span className="mono" style={{ fontSize: 9, color: 'var(--muted)' }}>
                                {dep.stationId}
                              </span>
                            </div>
                            {unlocked ? (
                              <span
                                style={{
                                  fontSize: 9.5,
                                  fontWeight: 800,
                                  color: isSelected ? '#0284c7' : 'var(--muted)',
                                }}
                              >
                                {isSelected ? '✓ Dipilih' : 'Pilih Depo KRL'}
                              </span>
                            ) : (
                              <span style={{ fontSize: 9.5, color: 'var(--muted)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                <Lock size={9} /> Buka Stasiun {dep.stationId}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
              ) : (() => {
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
                                ? 'var(--rail-orange-soft)'
                                : by.unlocked
                                  ? 'var(--surface-alt)'
                                  : 'var(--paper)',
                              border: `1.5px solid ${isSelected ? 'var(--rail-orange)' : 'var(--rule-soft)'}`,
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
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 800, color: 'var(--muted)' }}>
                    <span>
                      {metrics.isElectricEmu
                        ? `STAMFORMASI SF${1 + carriages.length}`
                        : builderMode === 'freight'
                          ? 'RANGKAIAN KA BARANG'
                          : 'RANGKAIAN'}
                    </span>
                    {metrics.isElectricEmu && <InfoGuideButton topic="krl" />}
                  </div>
                  <div className="mono" style={{ fontSize: 10.5, fontWeight: 700 }}>
                    {metrics.isElectricEmu
                      ? `${metrics.totalCommuterCapacity ?? metrics.totalSeats} Pax (${metrics.totalSeats} ddk + ${metrics.standingCapacity ?? 0} bdr) · ${metrics.totalLengthM}m`
                      : builderMode === 'freight' || metrics.serviceType === 'freight'
                        ? `${metrics.cargoCapacityTons}t${metrics.cargoVolumeTeu > 0 ? ` · ${metrics.cargoVolumeTeu} TEU` : ''} · ${metrics.totalLengthM}m · ${metrics.maxSpeedKmh} km/j`
                        : `${metrics.totalSeats} Kursi · ${metrics.totalLengthM}m`}
                  </div>
                </div>

                {/* 1-Click KRL Stamformasi Presets (SF4, SF6, SF8, SF10, SF12) */}
                {metrics.isElectricEmu && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 10, fontWeight: 800, color: '#0369a1' }}>Preset SF:</span>
                    {([4, 6, 8, 10, 12] as const).map((sf) => {
                      const activeSf = 1 + carriages.length === sf;
                      const motorId = loco.pairedMotorCarId ?? 'KRL_205_M';
                      return (
                        <button
                          key={sf}
                          type="button"
                          className={`game-btn ${activeSf ? 'primary' : ''}`}
                          style={{ padding: '5px 10px', minHeight: 30, fontSize: 10.5, fontWeight: 800, touchAction: 'manipulation' }}
                          onClick={() => {
                            sfx.click();
                            setCarriages(Array(sf - 1).fill(motorId));
                            setCarriageConfigs([]);
                          }}
                        >
                          SF{sf}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="consist-stage" style={{ gap: 0 }}>
                  {carriages.map((cid, idx) => {
                    const c = CARRIAGE_CATALOG[cid];
                    const isKrlRearCab = Boolean(metrics.isElectricEmu && idx === 0);
                    return (
                      <RealTrainUnitSvg
                        key={`${cid}_${idx}`}
                        kind={isKrlRearCab ? 'loco' : isFreightCarriageSpec(c) ? 'wagon' : 'coach'}
                        specId={isKrlRearCab ? locoId : cid}
                        livery={livery}
                        view={isKrlRearCab ? 'side-left' : 'consist'}
                        title={`Klik untuk lepas ${c?.name ?? cid}`}
                        onClick={() => {
                          sfx.click();
                          setCarriages((prev) => prev.filter((_, i) => i !== idx));
                          setCarriageConfigs((prev) => prev.filter((_, i) => i !== idx));
                        }}
                      />
                    );
                  })}
                  {activeSecondaryLocoId && (
                    <RealTrainUnitSvg
                      kind="loco"
                      specId={activeSecondaryLocoId}
                      livery={livery}
                      view="side-left"
                      accentColor={game.company.accentColor}
                      title={`Traksi Ganda · ${LOCO_CATALOG[activeSecondaryLocoId]?.name ?? activeSecondaryLocoId}`}
                    />
                  )}
                  <RealTrainUnitSvg
                    kind="loco"
                    specId={locoId}
                    livery={livery}
                    view="consist"
                    accentColor={game.company.accentColor}
                    title={loco.name}
                  />
                </div>

                {builderMode === 'freight' || metrics.serviceType === 'freight' ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 700 }}>
                        Beban Penuh ({metrics.grossLoadedWeightTons} dari {metrics.maxWeightTons}t)
                      </div>
                      <div className="meter-track">
                        <div
                          className="meter-fill"
                          style={{
                            width: `${Math.min(100, (metrics.grossLoadedWeightTons / Math.max(1, metrics.maxWeightTons)) * 100)}%`,
                            background:
                              metrics.grossLoadedWeightTons > metrics.maxWeightTons ? 'var(--vermilion)' : 'var(--emerald)',
                          }}
                        />
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 700 }}>
                        Siding ({metrics.totalLengthM} dari {maxBuilderLengthM}m)
                      </div>
                      <div className="meter-track">
                        <div
                          className="meter-fill"
                          style={{
                            width: `${Math.min(100, (metrics.totalLengthM / maxBuilderLengthM) * 100)}%`,
                            background: metrics.totalLengthM > maxBuilderLengthM ? 'var(--vermilion)' : '#b45309',
                          }}
                        />
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 700 }}>
                        Komoditas ({metrics.supportedCommodities.length})
                      </div>
                      <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', marginTop: 2 }}>
                        {metrics.supportedCommodities.slice(0, 4).map((cid) => (
                          <span
                            key={cid}
                            title={FREIGHT_COMMODITY_CATALOG[cid]?.name}
                            style={{ display: 'inline-flex', alignItems: 'center' }}
                          >
                            <FreightCommodityIcon commodityId={cid} size={13} />
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 700 }}>
                        {metrics.isElectricEmu
                          ? `Kapasitas (${metrics.totalCommuterCapacity ?? metrics.totalSeats} pax)`
                          : `Beban (${metrics.totalWeightTons} dari ${metrics.maxWeightTons}t)`}
                      </div>
                      <div className="meter-track">
                        <div
                          className="meter-fill"
                          style={{
                            width: metrics.isElectricEmu
                              ? '100%'
                              : `${Math.min(100, (metrics.totalWeightTons / Math.max(1, metrics.maxWeightTons)) * 100)}%`,
                            background:
                              !metrics.isElectricEmu && metrics.totalWeightTons > metrics.maxWeightTons
                                ? 'var(--vermilion)'
                                : 'var(--emerald)',
                          }}
                        />
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 700 }}>
                        Peron ({metrics.totalLengthM} dari 300m)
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
                      <div style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 600 }}>
                        {metrics.isElectricEmu
                          ? 'LAA 1500V DC'
                          : `Listrik (${metrics.netPowerKw >= 0 ? `+${metrics.netPowerKw}` : metrics.netPowerKw} kW)`}
                      </div>
                      <div className="meter-track">
                        <div
                          className="meter-fill"
                          style={{
                            width: metrics.isElectricEmu ? '100%' : metrics.netPowerKw >= 0 ? '100%' : '25%',
                            background: metrics.isElectricEmu
                              ? '#0284c7'
                              : metrics.netPowerKw < 0
                                ? 'var(--vermilion)'
                                : 'var(--amber)',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )}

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
                  NAMA RANGKAIAN
                </label>
                <input
                  className="game-input"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={builderMode === 'freight' ? 'KA Barang 01' : 'Trainset 01'}
                />

                <label style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)', marginTop: 4 }}>
                  {builderMode === 'krl'
                    ? 'PILIH SERI KRL COMMUTER (GEN 1 → GEN 3)'
                    : `PILIH LOKOMOTIF ${builderMode === 'freight' ? '(UTAMA)' : ''}`}
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {Object.values(LOCO_CATALOG)
                    .filter((l) => (builderMode === 'krl' ? l.tractionType === 'electric_emu' : l.tractionType !== 'electric_emu'))
                    .map((l) => {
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
                        if (l.tractionType === 'electric_emu' && l.pairedMotorCarId) {
                          const targetCount = Math.max(3, Math.min(l.maxCarriages, carriages.length || 7));
                          setCarriages(Array(targetCount).fill(l.pairedMotorCarId));
                          setCarriageConfigs([]);
                        }
                      }}
                    >
                      <div className="catalog-unit-thumb">
                        <RealTrainUnitSvg
                          kind="loco"
                          specId={l.id}
                          livery={livery}
                          view="side-card"
                          hideBadge
                          title={l.name}
                        />
                      </div>
                      <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <strong style={{ fontSize: 12 }}>{l.code}</strong>
                            {l.freightSpecialized && (
                              <span
                                className="badge-tag mono"
                                style={{ background: '#b45309', color: '#fff', fontSize: 8, padding: '1px 4px' }}
                              >
                                KARGO BERAT
                              </span>
                            )}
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
                          {!unlocked ? (
                            <span className="mono" style={{ fontSize: 10.5, fontWeight: 800, color: '#7c3aed' }}>
                              Buka di R&amp;D
                            </span>
                          ) : invQty > 0 ? (
                            <PriceTag label="Gratis" suffix="Gudang" tone="free" size="xs" />
                          ) : (
                            <PriceTag amount={l.purchasePrice} tone="price" size="xs" />
                          )}
                        </div>
                        <div style={{ fontSize: 10.5, opacity: 0.85, marginTop: 1 }}>
                          {unlocked
                            ? l.tractionType === 'electric_emu'
                              ? `${l.maxSpeedKmh} km/j · ${(l.seats ?? 54) + (l.standingCapacity ?? 106)} pax`
                              : `${l.maxSpeedKmh} km/j · ${l.maxCarriages} ${l.freightSpecialized ? 'gerbong' : 'kereta'}`
                            : `Riset "${reqNode?.title ?? 'R&D'}"`}
                        </div>
                      </div>
                    </button>
                    );
                  })}
                </div>

                {/* Traksi Ganda (Double Traction) Section for Freight Mode */}
                {builderMode === 'freight' && (
                  <div
                    style={{
                      marginTop: 6,
                      padding: '7px 9px',
                      borderRadius: 8,
                      background: activeSecondaryLocoId ? 'rgba(217,119,6,0.1)' : 'var(--paper)',
                      border: `1px solid ${activeSecondaryLocoId ? '#d97706' : 'var(--rule-soft)'}`,
                      display: 'grid',
                      gap: 6,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, fontWeight: 800, color: '#b45309' }}>
                        <DoubleTractionIcon size={15} /> Traksi Ganda (2 Lokomotif)
                      </span>
                      {!doubleTractionUnlocked ? (
                        <button
                          type="button"
                          className="game-btn"
                          style={{ padding: '3px 7px', fontSize: 9.5 }}
                          onClick={() => {
                            sfx.click();
                            setActivePanel('research');
                          }}
                        >
                          <Lock size={10} /> Riset di R&amp;D
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={`game-btn ${activeSecondaryLocoId ? 'primary' : ''}`}
                          style={{ padding: '3px 8px', fontSize: 9.5 }}
                          onClick={() => {
                            sfx.click();
                            setSecondaryLocoId((prev) => (prev ? null : locoId));
                          }}
                        >
                          {activeSecondaryLocoId ? 'Nonaktifkan' : '+ Tambah Loko ke-2'}
                        </button>
                      )}
                    </div>
                    <div style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                      {doubleTractionUnlocked
                        ? '+90% daya tarik & tangki solar ganda.'
                        : 'Terkunci · Riset di R&D.'}
                    </div>
                    {doubleTractionUnlocked && activeSecondaryLocoId && (
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                        {Object.values(LOCO_CATALOG)
                          .filter((l) => isLocoUnlockedByResearch(game, l.id))
                          .map((l) => (
                            <button
                              key={`sec_${l.id}`}
                              type="button"
                              className={`game-btn ${activeSecondaryLocoId === l.id ? 'primary' : ''}`}
                              style={{ padding: '3px 7px', fontSize: 9.5 }}
                              onClick={() => {
                                sfx.click();
                                setSecondaryLocoId(l.id);
                              }}
                            >
                              {l.code} (+{Math.round(l.maxWeightTons * 0.9)}t)
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="game-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
                    {builderMode === 'krl'
                      ? 'KERETA MOTOR KRL (PANTOGRAF)'
                      : builderMode === 'freight'
                        ? 'KATALOG GERBONG BARANG (GD · GB · KKW · KKBW)'
                        : 'KATALOG GERBONG (GEN 1 → GEN 3)'}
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
                      onClick={() => {
                        setCarriages([]);
                        setCarriageConfigs([]);
                      }}
                    >
                      <Trash2 size={11} /> Kosongkan
                    </button>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
                  {Object.values(CARRIAGE_CATALOG)
                    .filter((c) => {
                      if (builderMode === 'krl') {
                        return c.role === 'commuter' && (!loco.emuSeriesId || c.emuSeriesId === loco.emuSeriesId);
                      }
                      if (builderMode === 'freight') {
                        return isFreightCarriageSpec(c);
                      }
                      return c.role !== 'commuter' && !isFreightCarriageSpec(c);
                    })
                    .map((c) => {
                    const countInConsist = carriages.filter((id) => id === c.id).length;
                    const invQty = inv.carriages[c.id] ?? 0;
                    const unlocked = isCarriageUnlockedByResearch(game, c.id);
                    const reqNode = unlocked ? null : getResearchNodeRequirementForSpec('carriage', c.id);
                    const isFreightWagon = isFreightCarriageSpec(c);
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
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          touchAction: 'manipulation',
                          ...(!unlocked ? { opacity: 0.66, borderStyle: 'dashed' } : {}),
                        }}
                        onClick={() => {
                          sfx.click();
                          if (!unlocked) {
                            setActivePanel('research');
                            return;
                          }
                          if (builderMode === 'krl' && carriages.length >= loco.maxCarriages) {
                            sfx.alert();
                            return;
                          }
                          setCarriages((prev) => [...prev, c.id]);
                          setCarriageConfigs((prev) => [...prev, null]);
                        }}
                      >
                          <div className="catalog-coach-thumb">
                            <RealTrainUnitSvg
                              kind={isFreightWagon ? 'wagon' : 'coach'}
                              specId={c.id}
                              livery={livery}
                              view="side-card"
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
                            {!unlocked ? (
                              <span className="mono" style={{ fontSize: 10, color: '#7c3aed', fontWeight: 800 }}>
                                Riset R&amp;D
                              </span>
                            ) : invQty > 0 ? (
                              <PriceTag label={`Gudang ×${invQty}`} tone="free" size="xs" />
                            ) : (
                              <PriceTag amount={c.purchasePrice} tone="price" size="xs" />
                            )}
                          </div>
                          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--ink)', textAlign: 'left', lineHeight: 1.2 }}>
                            {c.name.replace('Kereta ', '')}
                          </div>
                          <div style={{ fontSize: 10, fontWeight: 500, color: 'var(--muted)', textAlign: 'left' }}>
                            {!unlocked
                              ? `Riset: ${reqNode?.title ?? 'R&D'}`
                              : isFreightWagon
                                ? `${c.cargoCapacityTons ?? 0} ton`
                                : c.role === 'commuter'
                                  ? `${c.seats + (c.standingCapacity ?? 0)} pax`
                                  : c.seats > 0
                                    ? `${c.seats} kursi`
                                    : c.role === 'dining_power'
                                      ? `Restorasi · +${c.powerKw} kW`
                                      : c.role === 'power'
                                        ? `Pembangkit · +${c.powerKw} kW`
                                        : 'Restorasi'}
                          </div>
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
                  flexWrap: 'wrap',
                  padding: '10px 12px',
                  background: 'var(--paper)',
                  border: '1px solid var(--rule-soft)',
                }}
              >
                <div>
                  <div style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 800 }}>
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
                    <div className="mono" style={{ fontSize: 9.5, color: 'var(--emerald)', fontWeight: 700 }}>
                      -{formatRupiahCompact(costInfo.savedFromInventory)} gudang
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <div
                    role="group"
                    aria-label="Jumlah beli trainset"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 2,
                      padding: 3,
                      background: 'var(--surface)',
                      border: '1px solid var(--rule)',
                      borderRadius: 8,
                    }}
                  >
                    <button
                      type="button"
                      className="game-btn"
                      style={{ padding: '5px 8px', minHeight: 30 }}
                      aria-label="Kurangi jumlah trainset"
                      disabled={isStep2Guided || effectiveBuyQty <= 1}
                      onClick={() => {
                        sfx.click();
                        setBuyQty((q) => Math.max(1, q - 1));
                      }}
                    >
                      <Minus size={12} />
                    </button>
                    <span
                      className="mono"
                      style={{
                        minWidth: 28,
                        textAlign: 'center',
                        fontSize: 12,
                        fontWeight: 800,
                        color: 'var(--ink)',
                      }}
                      aria-label={`Jumlah ${effectiveBuyQty} trainset`}
                    >
                      {effectiveBuyQty}×
                    </span>
                    <button
                      type="button"
                      className="game-btn"
                      style={{ padding: '5px 8px', minHeight: 30 }}
                      aria-label="Tambah jumlah trainset"
                      disabled={isStep2Guided || effectiveBuyQty >= 10}
                      onClick={() => {
                        sfx.click();
                        setBuyQty((q) => Math.min(10, q + 1));
                      }}
                    >
                      <Plus size={12} />
                    </button>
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
                    style={{ padding: '10px 16px', fontSize: 12, touchAction: 'manipulation' }}
                    disabled={!hasLockedParts && (missingKrlDepot || !metrics.isValid || needsContractOrder || game.cash < buildCost || (isStep2Guided && !tut2OrderReady))}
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
            </>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
