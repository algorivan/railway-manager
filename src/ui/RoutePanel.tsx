import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Lock,
  LockOpen,
  Map,
  Pencil,
  Plus,
  Save,
  Search,
  Sparkles,
  Tag,
  TrainFront,
  Trash2,
  TrendingUp,
  Users,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  KRL_PSO_MAX_FARE,
  KRL_PSO_MIN_OTP,
  analyzeClassTariff,
  computeCommuterPsoSubsidyPerPax,
  estimateCorridorClassDemandPerTrip,
  evaluateCorridorFareMarket,
  getMarketRecommendedFares,
  getRecommendedCommuterFare,
  getRecommendedCommuterFares,
  isCommuterRoute,
  isRouteFullyElectrified,
} from '../sim/economy';
import { getDailyDemandHistory } from '../sim/demandHistory';
import {
  FREIGHT_COMMODITY_CATALOG,
  getFreightMarketBenchmarkRate,
  isFreightRoute,
} from '../sim/freight';
import { sortRoutesNewestFirst } from '../sim/opsSystems';
import { isExpansionUnlocked } from '../sim/researchTree';
import {
  computeIdleFitScheduleForTrain,
  createDefaultSchedule,
  estimateRouteOneWayMinutes,
  evaluateCandidateRouteEfficiency,
  evaluateCorridorSupplyDemand,
  evaluateRouteGapeka,
  evaluateTrainMultiRouteAssignment,
  evaluateSegmentUnlock,
  formatTrainServiceLabel,
  getCorridorElectrificationQuote,
  getDoubleTrackUpgradeCost,
  findPathThroughWaypoints,
  findPathViaStation,
  formatMinutesHHMM,
  formatMinutesWithDay,
  getDefaultRouteStops,
  getGapekaTutorialChecks,
  planGapekaYield,
  requiresInitialGapeka,
  getHeadwayBoundsForTrips,
  getInterCityCorridorBundles,
  getRecommendedGapekaPreset,
  getRouteSlotCoverageSummary,
  getRouteStopStationIds,
  getRouteFinanceDay,
  getRouteTerminusIdleWindows,
  getStopPresetIds,
  getTrainAssignedRouteIds,
  getTrainIdleWindowSummary,
  type GapekaPresetId,
  type StopPresetId,
} from '../sim/engine';
import { LOCO_CATALOG } from '../sim/javaData';
import type { FreightCommodityId, RouteSchedule, ServiceType, Trainset } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { formatRupiahCompact, formatRupiahExact } from './format';
import { DailyDemandChart } from './DailyDemandChart';
import { FreightCommodityIcon } from './FreightIcons';
import {
  FreightContractsBoard,
  FreightRouteBuilderSection,
  FreightRouteDetailCard,
} from './FreightRouteSection';
import { GapekaChart } from './GapekaChart';
import { InfoGuideButton } from './GuidebookPanel';
import { PanelSideGuide } from './PanelSideGuide';
import { PriceTag } from './PriceTag';
import { RoutePreviewMap } from './RoutePreviewMap';
import { StationSearchSelect } from './StationSearchSelect';

export function RoutePanel() {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const updateRouteFares = useGameStore((s) => s.updateRouteFares);
  const applyMarketFaresToRoute = useGameStore((s) => s.applyMarketFaresToRoute);
  const updateRouteLocalFare = useGameStore((s) => s.updateRouteLocalFare);
  const updateRouteSchedule = useGameStore((s) => s.updateRouteSchedule);
  const rerouteRouteVia = useGameStore((s) => s.rerouteRouteVia);
  const updateRoutePath = useGameStore((s) => s.updateRoutePath);
  const renameRoute = useGameStore((s) => s.renameRoute);
  const deleteRoute = useGameStore((s) => s.deleteRoute);
  const createRoute = useGameStore((s) => s.createRoute);
  const unlockSegment = useGameStore((s) => s.unlockSegment);
  const upgradeSegmentDoubleTrack = useGameStore((s) => s.upgradeSegmentDoubleTrack);
  const electrifyCorridor = useGameStore((s) => s.electrifyCorridor);
  const resyncFleetToGapekaSchedule = useGameStore((s) => s.resyncFleetToGapekaSchedule);
  const addRouteToTrainsetRoster = useGameStore((s) => s.addRouteToTrainsetRoster);

  const openFleetForRouteAssignment = useGameStore((s) => s.openFleetForRouteAssignment);
  const openFleetTrainDetail = useGameStore((s) => s.openFleetTrainDetail);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const routeDraftAssignTrainId = useGameStore((s) => s.routeDraftAssignTrainId);
  const routeDraftFromId = useGameStore((s) => s.routeDraftFromId);
  const routeDraftIdleTrainId = useGameStore((s) => s.routeDraftIdleTrainId);
  const routeInitialTab = useGameStore((s) => s.routeInitialTab);
  const clearRouteDraftFromId = useGameStore((s) => s.clearRouteDraftFromId);
  const clearRouteInitialTab = useGameStore((s) => s.clearRouteInitialTab);

  const [expandedLocalRouteId, setExpandedLocalRouteId] = useState<string | null>(() =>
    game?.tutorialStep === 10 ? Object.keys(game.routes)[0] ?? null : null
  );
  const [expandedTrainsetsRouteId, setExpandedTrainsetsRouteId] = useState<string | null>(null);
  const [showDetailTrainsets, setShowDetailTrainsets] = useState(false);
  // Step-by-step Red Box spotlight walkthrough inside Route & Timetable tabs during tutorial
  const [newRouteRedStep, setNewRouteRedStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [schedRedStep, setSchedRedStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);

  const [tab, setTab] = useState<'routes' | 'timetable' | 'new' | 'network'>(() => {
    if (!game) return 'routes';
    if (routeInitialTab) return routeInitialTab;
    if (routeDraftFromId) return 'new';
    if (game.tutorialStep === 4) return 'timetable';
    if (game.tutorialStep === 3) return 'new';
    return 'routes';
  });

  useEffect(() => {
    if (routeInitialTab) {
      setTab(routeInitialTab);
      clearRouteInitialTab();
    }
  }, [routeInitialTab, clearRouteInitialTab]);

  useEffect(() => {
    if (routeDraftFromId && routeDraftFromId !== '__NEW__') {
      setFromId(routeDraftFromId);
      setTab('new');
    } else if (routeDraftIdleTrainId) {
      const latestGame = useGameStore.getState().game;
      const idleSummary = latestGame
        ? getTrainIdleWindowSummary(latestGame, routeDraftIdleTrainId)
        : null;
      const bestSt = idleSummary?.stationWindows[0]?.stationId ?? idleSummary?.anchorStationIds[0];
      if (bestSt) setFromId(bestSt);
      setTab('new');
    }
  }, [routeDraftFromId, routeDraftIdleTrainId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActivePanel(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActivePanel]);

  const [routeName, setRouteName] = useState(() =>
    game?.company.startingHub === 'east' ? 'KA Penataran Perdana' : 'KA Parahyangan Perdana'
  );
  const [newRouteServiceType, setNewRouteServiceType] = useState<ServiceType>('passenger');
  const [freightCommodityId, setFreightCommodityId] = useState<FreightCommodityId>('container');
  const [freightRatePerTonKm, setFreightRatePerTonKm] = useState<number>(850);
  const [linkedContractId, setLinkedContractId] = useState<string>('');
  const [fromId, setFromId] = useState(() => {
    if (routeDraftFromId && routeDraftFromId !== '__NEW__') return routeDraftFromId;
    if (routeDraftIdleTrainId && game) {
      const idleSummary = getTrainIdleWindowSummary(game, routeDraftIdleTrainId);
      return idleSummary?.stationWindows[0]?.stationId ?? idleSummary?.anchorStationIds[0] ?? '';
    }
    return '';
  });
  const [viaId, setViaId] = useState('');
  const [toId, setToId] = useState('');
  const [selectedScheduleRouteId, setSelectedScheduleRouteId] = useState('');
  const [draftSched, setDraftSched] = useState<RouteSchedule | null>(null);
  const [draftStops, setDraftStops] = useState<string[] | null>(null);
  const [draftRouteViaId, setDraftRouteViaId] = useState<string | null>(null);
  const [editingPathRouteId, setEditingPathRouteId] = useState<string | null>(null);
  const [editPathFromId, setEditPathFromId] = useState<string>('');
  const [editPathToId, setEditPathToId] = useState<string>('');
  const [editPathViaIds, setEditPathViaIds] = useState<string[]>([]);
  const [editPathAddViaId, setEditPathAddViaId] = useState<string>('');
  const routeDetailRef = useRef<HTMLDivElement>(null);
  const [scheduleView, setScheduleView] = useState<'gapeka' | 'blocks'>('gapeka');
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [editRouteName, setEditRouteName] = useState('');
  const [confirmDeleteRouteId, setConfirmDeleteRouteId] = useState<string | null>(null);
  const [showAllSdStations, setShowAllSdStations] = useState(false);
  const [routeSearch, setRouteSearch] = useState('');
  const [routeFilter, setRouteFilter] = useState<'all' | 'active' | 'no_fleet' | 'deficit' | 'unconfigured'>('all');
  const [corridorSearch, setCorridorSearch] = useState('');
  const [corridorFilter, setCorridorFilter] = useState<'all' | 'ready' | 'locked' | 'unlocked' | 'heritage'>('all');
  const [expandedCorridorId, setExpandedCorridorId] = useState<string | null>(null);
  const [assignmentTarget, setAssignmentTarget] = useState<{ routeId: string; trainId: string } | null>(null);
  const [idleTargetForRoute, setIdleTargetForRoute] = useState<{ routeId: string; trainId: string } | null>(null);

  const unlockedStations = useMemo(
    () => (game ? Object.values(game.stations).filter((s) => s.unlocked && !s.isJunctionNode) : []),
    [game?.stations]
  );
  const selectableEndpointStations = useMemo(
    () => unlockedStations.filter((s) => !s.isDepotOnly),
    [unlockedStations]
  );
  const effectiveFrom = fromId || selectableEndpointStations[0]?.id || unlockedStations[0]?.id || '';
  const effectiveTo =
    toId ||
    selectableEndpointStations[selectableEndpointStations.length - 1]?.id ||
    unlockedStations[unlockedStations.length - 1]?.id ||
    '';
  const effectiveVia =
    viaId && viaId !== effectiveFrom && viaId !== effectiveTo ? viaId : undefined;

  // Lazy-gate pathfinding & corridor efficiency strictly to the "Tambah Relasi" tab
  // Supports both shortest non-looping point-to-point AND Round-Trip / Circular Loop (`from === to` with `via`)!
  const isCandidateRoundTrip = Boolean(effectiveFrom && effectiveTo && effectiveFrom === effectiveTo);
  const candidatePath = useMemo(() => {
    if (!game || tab !== 'new') return null;
    if (!effectiveFrom || !effectiveTo) return null;
    if (effectiveFrom === effectiveTo && !effectiveVia) return null;
    return findPathViaStation(
      game,
      effectiveFrom,
      effectiveVia,
      effectiveTo,
      newRouteServiceType
    );
  }, [game?.segments, game?.stations, tab, effectiveFrom, effectiveVia, effectiveTo, newRouteServiceType]);

  const candidateStops = useMemo(
    () => (game && candidatePath ? getDefaultRouteStops(game, candidatePath.stationIds) : []),
    [game?.stations, candidatePath]
  );

  const candidateEfficiency = useMemo(
    () =>
      game && tab === 'new' && candidatePath
        ? evaluateCandidateRouteEfficiency(
            game,
            candidatePath,
            newRouteServiceType,
            candidateStops
          )
        : null,
    [game, tab, candidatePath, newRouteServiceType, candidateStops]
  );

  if (!game) return null;

  const freightExpansionUnlocked = isExpansionUnlocked(game, 'freight');
  const routes = sortRoutesNewestFirst(game.routes);
  const allStationsCount = Object.values(game.stations).filter((s) => !s.isJunctionNode).length;
  const ketapangUnlocked = Boolean(game.stations['BWI']?.unlocked);
  const ownedTrainsCount = Object.keys(game.trainsets).length;
  const configuredGapekaCount = routes.filter((r) => r.schedule?.configured).length;

  const activeSchedRoute =
    routes.find((r) => r.id === selectedScheduleRouteId) ?? routes[0] ?? null;
  const currentSched: RouteSchedule | null = activeSchedRoute
    ? draftSched ?? activeSchedRoute.schedule ?? createDefaultSchedule(activeSchedRoute.totalDistanceKm)
    : null;
  const currentStops: string[] = activeSchedRoute
    ? getRouteStopStationIds(activeSchedRoute, draftStops ?? undefined)
    : [];

  const handleCreateRoute = () => {
    if (!candidatePath) return;
    const isCommuter = newRouteServiceType === 'commuter';
    if (isCommuter && !isRouteFullyElectrified(game, candidatePath.segmentIds)) return;
    const idleTrainId = routeDraftIdleTrainId ?? undefined;
    const isFreight = newRouteServiceType === 'freight';
    const createdId = createRoute({
      name:
        routeName.trim() ||
        (isFreight
          ? `KA Kargo ${FREIGHT_COMMODITY_CATALOG[freightCommodityId].shortName} ${game.stations[effectiveFrom]?.code ?? effectiveFrom}-${game.stations[effectiveTo]?.code ?? effectiveTo}`
          : routeName),
      fromId: effectiveFrom,
      toId: effectiveTo,
      viaId: effectiveVia,
      fares: isCommuter
        ? getRecommendedCommuterFares(candidatePath.distanceKm)
        : getMarketRecommendedFares(game, candidatePath.stationIds, {
            segmentIds: candidatePath.segmentIds,
            distanceKm: candidatePath.distanceKm,
          }),
      idleTrainId,
      serviceType: newRouteServiceType,
      commodityId: isFreight ? freightCommodityId : undefined,
      freightTariffPerTonKm: isFreight ? freightRatePerTonKm : undefined,
      freightContractId: isFreight && linkedContractId ? linkedContractId : null,
    });
    if (!createdId) return;
    setRouteName('');
    setViaId('');
    setLinkedContractId('');
    clearRouteDraftFromId();
    setDraftSched(null);
    setDraftStops(null);
    setSelectedScheduleRouteId(createdId);
    setAssignmentTarget(routeDraftAssignTrainId ? { routeId: createdId, trainId: routeDraftAssignTrainId } : null);
    setIdleTargetForRoute(idleTrainId ? { routeId: createdId, trainId: idleTrainId } : null);
    setTab('timetable');
  };

  const openRoutePathEditor = (route: typeof routes[number]) => {
    sfx.click();
    setEditingPathRouteId(route.id);
    setEditPathFromId(route.stationIds[0] ?? '');
    setEditPathToId(route.stationIds[route.stationIds.length - 1] ?? '');
    setEditPathViaIds(
      route.viaStationIds && route.viaStationIds.length > 0
        ? [...route.viaStationIds]
        : route.viaStationId
          ? [route.viaStationId]
          : []
    );
    setEditPathAddViaId('');
  };

  const handleSaveSchedule = () => {
    if (!activeSchedRoute || !currentSched) return;
    const wasStep4 = game.tutorialStep === 4;
    const savedRouteId = activeSchedRoute.id;
    updateRouteSchedule(savedRouteId, currentSched, currentStops);
    const savedRoute = useGameStore.getState().game?.routes[savedRouteId];
    if (!savedRoute?.schedule?.configured) return;
    if (idleTargetForRoute && idleTargetForRoute.routeId === savedRouteId) {
      addRouteToTrainsetRoster(idleTargetForRoute.trainId, savedRouteId);
      setIdleTargetForRoute(null);
    }
    setDraftSched(null);
    setDraftStops(null);
    if (wasStep4) {
      setActivePanel(null);
    } else if (assignmentTarget?.routeId === savedRouteId) {
      openFleetForRouteAssignment(assignmentTarget.trainId, savedRouteId);
    }
  };

  const showNewRouteGuide = tab === 'new' && game.tutorialStep === 3;
  const showScheduleGuide = tab === 'timetable' && game.tutorialStep === 4 && routes.length > 0;
  const showRouteSideGuide = showNewRouteGuide || showScheduleGuide;

  return (
    <div className="fullpage-workspace" role="region" aria-label="Halaman Rute, Jadwal dan Jaringan">
      <div className="fullpage-workspace-shell">
        {showRouteSideGuide && (
          <div className="fullpage-guide-rail">
            {showNewRouteGuide && (
              <PanelSideGuide
                tag={`RELASI ${newRouteRedStep}/5`}
                title="Panduan Buat Relasi"
                instruction={
                  newRouteRedStep === 1
                    ? game.company.startingHub === 'east'
                      ? '1. Pilih Stasiun Awal: Surabaya Gubeng (SGU)'
                      : '1. Pilih Stasiun Awal: Jakarta Gambir (GMR)'
                    : newRouteRedStep === 2
                      ? game.company.startingHub === 'east'
                        ? '2. Pilih Stasiun Tujuan: Malang (ML)'
                        : '2. Pilih Stasiun Tujuan: Bandung (BD)'
                      : newRouteRedStep === 3
                        ? '3. Kenali Karakteristik Relasi (Jarak, Jalur Ganda, Efisiensi)'
                        : newRouteRedStep === 4
                          ? '4. Baca Supply & Demand penumpang koridor ini'
                          : '5. Beri Nama Layanan KA lalu klik Resmikan Relasi Baru'
                }
                actions={
                  <button
                    type="button"
                    className="game-btn primary"
                    style={{ padding: '4px 10px', fontSize: 10 }}
                    onClick={() => {
                      sfx.click();
                      setNewRouteRedStep((s) => (s >= 5 ? 1 : ((s + 1) as 1 | 2 | 3 | 4 | 5)));
                    }}
                  >
                    {newRouteRedStep < 5 ? 'Lanjut →' : 'Ulang'}
                  </button>
                }
              />
            )}
            {showScheduleGuide && (
              <PanelSideGuide
                tag={`JADWAL ${schedRedStep}/6`}
                title="Panduan GAPEKA (Nilai A)"
                instruction={
                  schedRedStep === 1
                    ? '1. Pilih Stasiun Pemberhentian (Ekspres / Antarkota / Lokal).'
                    : schedRedStep === 2
                      ? '2. Geser slider Berangkat ke jam pagi 06:00–08:30 WIB.'
                      : schedRedStep === 3
                        ? '3. Geser slider Kembali agar jeda langsir aman ≥ 25 mnt.'
                        : schedRedStep === 4
                          ? '4. Geser Frekuensi ke 2× PP (keberangkatan Pagi & Sore PP).'
                          : schedRedStep === 5
                            ? '5. Atur Headway Pagi–Sore (7–9 jam) hingga Nilai GAPEKA = A.'
                            : '6. Nilai A tercapai! Tinjau grafik lalu klik Simpan GAPEKA (+Rp 12 M).'
                }
                actions={
                  <div style={{ display: 'inline-flex', gap: 5 }}>
                    {schedRedStep > 1 && (
                      <button
                        type="button"
                        className="game-btn"
                        style={{ padding: '4px 9px', fontSize: 10 }}
                        onClick={() => {
                          sfx.click();
                          setSchedRedStep((prev) => Math.max(1, prev - 1) as 1 | 2 | 3 | 4 | 5 | 6);
                        }}
                      >
                        ← Sebelumnya
                      </button>
                    )}
                    {schedRedStep < 6 && (
                      <button
                        type="button"
                        className="game-btn primary"
                        style={{ padding: '4px 10px', fontSize: 10 }}
                        onClick={() => {
                          sfx.click();
                          setSchedRedStep((prev) => Math.min(6, prev + 1) as 1 | 2 | 3 | 4 | 5 | 6);
                        }}
                      >
                        Lanjut →
                      </button>
                    )}
                  </div>
                }
              />
            )}
          </div>
        )}
      <div className="fullpage-panel">
        <div className="panel-header">
          <div className="panel-title">
            <button
              type="button"
              className="fullpage-back-btn"
              onClick={() => {
                sfx.click();
                setActivePanel(null);
              }}
            >
              <ArrowLeft size={13} /> Peta
            </button>
            <Map size={16} />
            <span>Rute, Jadwal &amp; Jaringan</span>
            <InfoGuideButton topic="ops" />
          </div>
          <button type="button" className="panel-close" onClick={() => setActivePanel(null)}>
            <X size={15} />
          </button>
        </div>

        <div className="panel-tabs">
          <button type="button" className="tab-btn" onClick={() => setActivePanel('commuter')}>KRL</button>
          {tab === 'new' ? (
            <button type="button" className="tab-btn" onClick={() => { clearRouteDraftFromId(); setTab('routes'); }}>
              <ArrowLeft size={15} /> Kembali ke Relasi
            </button>
          ) : (
            <button
              type="button"
              className={`tab-btn ${tab !== 'network' ? 'active' : ''}`}
              onClick={() => { if (tab === 'network') setTab('routes'); }}
            >
              Relasi ({routes.length})
            </button>
          )}
          <button
            type="button"
            className={`tab-btn ${tab === 'network' ? 'active' : ''}`}
            onClick={() => setTab('network')}
          >
            Koridor
          </button>
        </div>

        <div className="panel-body">
          {(tab === 'routes' || tab === 'timetable') && (() => {
            const trainList = Object.values(game.trainsets);
            const describeTrainStatus = (tr: Trainset): string => {
              const stCode = game.stations[tr.lastStationId]?.code ?? tr.lastStationId;
              if (tr.status === 'running') {
                const r = tr.routeId ? game.routes[tr.routeId] : null;
                const destId = r
                  ? r.stationIds[tr.direction === 1 ? r.stationIds.length - 1 : 0]
                  : null;
                return `Melaju → ${destId ? (game.stations[destId]?.code ?? destId) : stCode}`;
              }
              if (tr.status === 'boarding') return `Boarding · ${stCode}`;
              if (tr.status === 'waiting_signal') return `Sinyal · ${stCode}`;
              if (tr.status === 'waiting_schedule') return `Siap Slot · ${stCode}`;
              if (tr.status === 'turnaround') return `Langsir · ${stCode}`;
              if (tr.status === 'waiting_fuel') return `BBM Habis · ${stCode}`;
              if (tr.status === 'breakdown') return `BLB · ${stCode}`;
              if (tr.status === 'maintenance') return `Perawatan · ${stCode}`;
              return `Depo · ${stCode}`;
            };
            const inspectAssignedTrain = (tr: Trainset) => {
              sfx.click();
              const isOnLine =
                tr.routeId !== null &&
                tr.status !== 'parked' &&
                tr.status !== 'maintenance';
              if (isOnLine) {
                setSelectedTrainId(tr.id);
                setFollowTrainId(tr.id);
                setActivePanel(null);
              } else {
                openFleetTrainDetail(tr.id);
              }
            };
            const routeMeta = routes.map((route) => {
              const assignedTrains = trainList.filter((train) =>
                getTrainAssignedRouteIds(train).includes(route.id)
              );
              const assignedCount = assignedTrains.length;
              const slotCov = getRouteSlotCoverageSummary(game, route.id);
              const requiredCount = Math.max(1, slotCov.requiredTrainsets);
              const sd = evaluateCorridorSupplyDemand(
                game,
                route.stationIds,
                route.stopStationIds,
                route.serviceType
              );
              const isConfigured = Boolean(route.schedule?.configured);
              const isDeficit = sd.demandStatus === 'deficit' || sd.demandStatus === 'potential';
              return { route, assignedTrains, assignedCount, requiredCount, remainingNeeded: slotCov.remainingTrainsetsNeeded, isConfigured, isDeficit };
            });
            const query = routeSearch.trim().toLowerCase();
            const filteredMeta = routeMeta.filter(({ route, assignedCount, isConfigured, isDeficit }) => {
              if (routeFilter === 'active' && assignedCount === 0) return false;
              if (routeFilter === 'no_fleet' && assignedCount > 0) return false;
              if (routeFilter === 'deficit' && !isDeficit) return false;
              if (routeFilter === 'unconfigured' && isConfigured) return false;
              if (!query) return true;
              const stations = route.stationIds
                .map((id) => `${id} ${game.stations[id]?.code ?? ''} ${game.stations[id]?.name ?? ''}`)
                .join(' ');
              return `${route.name} ${stations}`.toLowerCase().includes(query);
            });

            return (
              <div className="route-management-layout">
                <div className="route-management-list" aria-label="Daftar relasi">
                  <div className="game-card route-management-tools">
                    <div className="route-management-search">
                      <label className="route-search-field">
                        <Search size={15} aria-hidden="true" />
                        <input
                          type="search"
                          aria-label="Cari relasi, stasiun, atau kode"
                          placeholder="Cari relasi, stasiun, atau kode"
                          value={routeSearch}
                          onChange={(e) => setRouteSearch(e.target.value)}
                        />
                      </label>
                      <button
                        type="button"
                        className={`game-btn primary ${game.tutorialStep === 3 ? 'tutorial-highlight' : ''}`}
                        onClick={() => setTab('new')}
                      >
                        <Plus size={15} /> Tambah Relasi
                      </button>
                    </div>
                    <div className="route-management-filters" aria-label="Filter relasi">
                      {([
                        ['all', `Semua (${routeMeta.length})`],
                        ['active', `Beroperasi (${routeMeta.filter((m) => m.assignedCount > 0).length})`],
                        ['no_fleet', `Tanpa Armada (${routeMeta.filter((m) => m.assignedCount === 0).length})`],
                        ['deficit', `Peluang (${routeMeta.filter((m) => m.isDeficit).length})`],
                        ['unconfigured', `Belum GAPEKA (${routeMeta.filter((m) => !m.isConfigured).length})`],
                      ] as const).map(([id, label]) => (
                        <button
                          type="button"
                          key={id}
                          className={`game-btn ${routeFilter === id ? 'primary' : ''}`}
                          aria-pressed={routeFilter === id}
                          onClick={() => { sfx.click(); setRouteFilter(id); }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {filteredMeta.length === 0 && (
                    <div className="game-card">{routes.length ? 'Tidak ada relasi yang cocok.' : 'Belum ada relasi.'}</div>
                  )}
                  {filteredMeta.map(({ route, assignedTrains, assignedCount, requiredCount, remainingNeeded }) => {
                    const firstId = route.stationIds[0];
                    const lastId = route.stationIds[route.stationIds.length - 1];
                    const today = getRouteFinanceDay(route, game.lastDailySettlementDay);
                    const todayNet = today.revenue - today.cost;
                    const isTrainsetsOpen = expandedTrainsetsRouteId === route.id;
                    const selectRouteCard = () => {
                      sfx.click();
                      if (route.id !== activeSchedRoute?.id) {
                        setSelectedScheduleRouteId(route.id);
                        setDraftSched(null);
                        setDraftStops(null);
                        setDraftRouteViaId(null);
                        setEditingRouteId(null);
                        setConfirmDeleteRouteId(null);
                        setShowDetailTrainsets(false);
                      }
                      if (window.matchMedia('(max-width: 760px)').matches) {
                        routeDetailRef.current?.focus({ preventScroll: true });
                        routeDetailRef.current?.scrollIntoView({ block: 'start' });
                      }
                    };
                    return (
                      <div
                        key={route.id}
                        role="button"
                        tabIndex={0}
                        className="game-card route-list-card"
                        aria-pressed={activeSchedRoute?.id === route.id}
                        aria-controls="route-selected-detail"
                        onClick={selectRouteCard}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            selectRouteCard();
                          }
                        }}
                      >
                        <span className="route-list-card-title">
                          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            {isFreightRoute(route) && (
                              <span
                                className="badge-tag mono"
                                style={{ background: '#b45309', color: '#fff', fontSize: 8, padding: '1px 4px' }}
                              >
                                KA BARANG
                              </span>
                            )}
                            {route.name}
                          </strong>
                          <span className="mono">{game.stations[firstId]?.code ?? firstId} / {game.stations[lastId]?.code ?? lastId}</span>
                        </span>
                        {isFreightRoute(route) ? (
                          <span className="route-fare-tokens" aria-label="Info kargo relasi">
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <FreightCommodityIcon
                                commodityId={route.commodityId ?? 'container'}
                                size={12}
                              />
                              <strong>{FREIGHT_COMMODITY_CATALOG[route.commodityId ?? 'container'].shortName}</strong>
                            </span>
                            <span>
                              <span>TARIF</span>
                              <strong className="mono">
                                Rp {(route.freightTariffPerTonKm ?? 800).toLocaleString('id-ID')}/tkm
                              </strong>
                            </span>
                            <span>
                              <span>HARI INI</span>
                              <strong className="mono">{Math.round(route.todayCargoTons ?? 0)}t</strong>
                            </span>
                          </span>
                        ) : (
                          <span className="route-fare-tokens" aria-label="Tarif per kelas">
                            {([
                              ['economy', 'EKO'],
                              ['executive', 'EKS'],
                              ['luxury', 'LUX'],
                            ] as const).map(([key, label]) => (
                              <span key={key} data-class={key} title={formatRupiahExact(route.fares[key])}>
                                <span>{label}</span>
                                <strong className="mono">{formatRupiahCompact(route.fares[key])}</strong>
                              </span>
                            ))}
                          </span>
                        )}
                        <span className="route-data-values">
                          <button
                            type="button"
                            className={`route-trainset-trigger${isTrainsetsOpen ? ' is-open' : ''}`}
                            aria-expanded={isTrainsetsOpen}
                            title="Lihat daftar trainset yang bertugas di relasi ini"
                            onClick={(e) => {
                              e.stopPropagation();
                              sfx.click();
                              setExpandedTrainsetsRouteId((prev) => (prev === route.id ? null : route.id));
                            }}
                          >
                            <strong
                              className="mono"
                              style={{
                                color:
                                  assignedCount > 0 && remainingNeeded === 0
                                    ? 'var(--emerald)'
                                    : assignedCount > 0
                                      ? 'var(--amber)'
                                      : undefined,
                              }}
                            >
                              {assignedCount}/{requiredCount}
                            </strong>
                            <span className="route-trainset-trigger-lbl">
                              {remainingNeeded > 0 ? `Kurang ${remainingNeeded}` : 'Trainset'}{' '}
                              {isTrainsetsOpen ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
                            </span>
                          </button>
                          <span><strong className="mono">{route.totalPassengers.toLocaleString('id-ID')}</strong>Penumpang terlayani</span>
                          <span title="Okupansi terakhir yang tercatat saat boarding">
                            <strong className="mono">{route.lastLoadFactorPct === undefined ? '–' : `${route.lastLoadFactorPct}%`}</strong>
                            Okupansi
                          </span>
                          <span data-tone={todayNet < 0 ? 'negative' : todayNet > 0 ? 'positive' : 'neutral'}>
                            <strong className="mono" title={formatRupiahExact(todayNet)}>{todayNet > 0 ? '+' : ''}{formatRupiahCompact(todayNet)}</strong>
                            {todayNet < 0 ? 'Rugi hari ini' : todayNet > 0 ? 'Laba hari ini' : 'Laba / rugi hari ini'}
                          </span>
                        </span>
                        {isTrainsetsOpen && (
                          <div
                            className="route-assigned-trainsets"
                            aria-label={`Trainset bertugas di ${route.name}`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {assignedTrains.length === 0 ? (
                              <div className="route-assigned-empty">
                                <span>Belum ada trainset ditugaskan</span>
                                <button
                                  type="button"
                                  className="game-btn primary"
                                  onClick={() => {
                                    sfx.click();
                                    const freeTrain = trainList.find((tr) => !tr.routeId);
                                    if (freeTrain) {
                                      openFleetForRouteAssignment(freeTrain.id, route.id);
                                    } else {
                                      setActivePanel('fleet');
                                    }
                                  }}
                                >
                                  <TrainFront size={11} /> Tugaskan Armada
                                </button>
                              </div>
                            ) : (
                              <ul className="route-assigned-list">
                                {assignedTrains.map((tr) => {
                                  const locoCode = LOCO_CATALOG[tr.locoSpecId]?.code ?? tr.locoSpecId;
                                  const isSecondary = tr.routeId !== route.id;
                                  return (
                                    <li key={tr.id} className="route-assigned-item">
                                      <button
                                        type="button"
                                        className="route-assigned-row-btn"
                                        onClick={() => inspectAssignedTrain(tr)}
                                      >
                                        <span className="route-assigned-code mono">{tr.code}</span>
                                        <span className="route-assigned-name">
                                          <strong>{formatTrainServiceLabel(game, tr)}</strong>
                                          <small className="mono">
                                            {locoCode} · {describeTrainStatus(tr)}
                                            {isSecondary ? ' · Rotasi Idle' : ''}
                                          </small>
                                        </span>
                                      </button>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="route-management-detail" id="route-selected-detail" ref={routeDetailRef} tabIndex={-1}>
                  {activeSchedRoute && currentSched ? (() => {
                    const activeAssignedTrains = trainList.filter((tr) =>
                      getTrainAssignedRouteIds(tr).includes(activeSchedRoute.id)
                    );
                    return (
                    <>
                      <div className="game-card route-detail-header">
                        <div className="route-detail-title-row">
                          <h2>{activeSchedRoute.name}</h2>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className={`game-btn${editingPathRouteId === activeSchedRoute.id ? ' primary' : ''}`}
                              style={{ padding: '4px 9px', fontSize: 10.5 }}
                              aria-expanded={editingPathRouteId === activeSchedRoute.id}
                              onClick={() => {
                                if (editingPathRouteId === activeSchedRoute.id) {
                                  sfx.click();
                                  setEditingPathRouteId(null);
                                } else {
                                  openRoutePathEditor(activeSchedRoute);
                                }
                              }}
                            >
                              <Map size={12} aria-hidden="true" />
                              <span>Edit Lintasan</span>
                            </button>
                            <button
                              type="button"
                              className={`route-detail-trainset-pill mono${showDetailTrainsets ? ' is-open' : ''}`}
                              aria-expanded={showDetailTrainsets}
                              onClick={() => {
                                sfx.click();
                                setShowDetailTrainsets((v) => !v);
                              }}
                            >
                              <TrainFront size={12} aria-hidden="true" />
                              <span>{activeAssignedTrains.length} Trainset</span>
                              {showDetailTrainsets ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                            </button>
                          </div>
                        </div>
                        {editingPathRouteId === activeSchedRoute.id && (() => {
                          const selectableStations = unlockedStations.filter(
                            (s) => !s.isJunctionNode && !s.isDepotOnly
                          );
                          const isEditLoop = Boolean(editPathFromId && editPathFromId === editPathToId);
                          const editPathPreview =
                            editPathFromId && editPathToId && (!isEditLoop || editPathViaIds.length > 0)
                              ? findPathThroughWaypoints(
                                  game,
                                  [editPathFromId, ...editPathViaIds, editPathToId],
                                  activeSchedRoute.serviceType
                                )
                              : null;
                          const editNeedsLaa = Boolean(
                            editPathPreview &&
                              isCommuterRoute(activeSchedRoute) &&
                              !isRouteFullyElectrified(game, editPathPreview.segmentIds)
                          );
                          const previewVisibleStations = editPathPreview
                            ? editPathPreview.stationIds.filter((sid) => !game.stations[sid]?.isJunctionNode)
                            : [];
                          const canSavePath = Boolean(editPathPreview && !editNeedsLaa);
                          const addableViaStations = selectableStations.filter(
                            (s) =>
                              s.id !== editPathFromId &&
                              s.id !== editPathToId &&
                              !editPathViaIds.includes(s.id)
                          );
                          return (
                            <div
                              className="ops-inset route-path-editor"
                              role="region"
                              aria-label="Edit stasiun yang dilalui relasi"
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                                <strong style={{ fontSize: 11, color: 'var(--cobalt)' }}>
                                  Edit Stasiun yang Dilalui
                                </strong>
                                <button
                                  type="button"
                                  className="game-btn"
                                  style={{ padding: '2px 7px', fontSize: 10 }}
                                  onClick={() => {
                                    sfx.click();
                                    setEditingPathRouteId(null);
                                  }}
                                >
                                  <X size={11} /> Tutup
                                </button>
                              </div>

                              <div className="route-builder-stations">
                                <div>
                                  <label style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', display: 'block', marginBottom: 3 }}>
                                    STASIUN ASAL
                                  </label>
                                  <StationSearchSelect
                                    stations={selectableStations}
                                    inlineOptions
                                    ariaLabel="Edit Stasiun Asal"
                                    value={editPathFromId}
                                    onChange={(sid) => {
                                      setEditPathFromId(sid);
                                      setEditPathViaIds((prev) => prev.filter((id) => id !== sid));
                                    }}
                                  />
                                </div>
                                <div>
                                  <label style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', display: 'block', marginBottom: 3 }}>
                                    STASIUN TUJUAN
                                  </label>
                                  <StationSearchSelect
                                    stations={selectableStations}
                                    inlineOptions
                                    ariaLabel="Edit Stasiun Tujuan"
                                    value={editPathToId}
                                    onChange={(sid) => {
                                      setEditPathToId(sid);
                                      setEditPathViaIds((prev) => prev.filter((id) => id !== sid));
                                    }}
                                  />
                                </div>
                              </div>

                              <div style={{ display: 'grid', gap: 5 }}>
                                <label style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)' }}>
                                  {isEditLoop
                                    ? 'STASIUN VIA LINGKAR (WAJIB MIN. 1)'
                                    : 'STASIUN VIA / LINTASAN TAMBAHAN (OPSIONAL)'}
                                </label>
                                {editPathViaIds.length > 0 && (
                                  <div className="route-via-chips">
                                    {editPathViaIds.map((vid, idx) => {
                                      const vst = game.stations[vid];
                                      return (
                                        <span key={`${vid}-${idx}`} className="route-via-chip mono">
                                          <span>
                                            {idx + 1}. {vst?.code ?? vid}
                                          </span>
                                          {idx > 0 && (
                                            <button
                                              type="button"
                                              className="route-via-chip-btn"
                                              aria-label={`Geser ${vst?.code ?? vid} lebih awal`}
                                              onClick={() => {
                                                sfx.click();
                                                setEditPathViaIds((prev) => {
                                                  const copy = [...prev];
                                                  [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                                                  return copy;
                                                });
                                              }}
                                            >
                                              ↑
                                            </button>
                                          )}
                                          {idx < editPathViaIds.length - 1 && (
                                            <button
                                              type="button"
                                              className="route-via-chip-btn"
                                              aria-label={`Geser ${vst?.code ?? vid} lebih akhir`}
                                              onClick={() => {
                                                sfx.click();
                                                setEditPathViaIds((prev) => {
                                                  const copy = [...prev];
                                                  [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                                                  return copy;
                                                });
                                              }}
                                            >
                                              ↓
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            className="route-via-chip-btn is-remove"
                                            aria-label={`Hapus via ${vst?.code ?? vid}`}
                                            onClick={() => {
                                              sfx.click();
                                              setEditPathViaIds((prev) => prev.filter((_, i) => i !== idx));
                                            }}
                                          >
                                            ×
                                          </button>
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <StationSearchSelect
                                      stations={addableViaStations}
                                      inlineOptions
                                      ariaLabel="Tambah stasiun via"
                                      placeholder="Tambah stasiun yang dilalui..."
                                      value={editPathAddViaId}
                                      onChange={(sid) => setEditPathAddViaId(sid)}
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    className="game-btn"
                                    style={{ padding: '6px 10px', fontSize: 10.5, flexShrink: 0 }}
                                    disabled={!editPathAddViaId}
                                    onClick={() => {
                                      if (!editPathAddViaId) return;
                                      sfx.click();
                                      setEditPathViaIds((prev) =>
                                        prev.includes(editPathAddViaId) ? prev : [...prev, editPathAddViaId]
                                      );
                                      setEditPathAddViaId('');
                                    }}
                                  >
                                    <Plus size={12} /> Via
                                  </button>
                                </div>
                              </div>

                              {editPathPreview ? (
                                <div className="route-path-preview">
                                  <div className="route-path-preview-head mono">
                                    <span>
                                      {previewVisibleStations.length} stasiun · {editPathPreview.distanceKm} km
                                    </span>
                                    {editNeedsLaa && (
                                      <span style={{ color: 'var(--vermilion)', fontWeight: 800 }}>
                                        Belum seluruhnya ber-LAA 1500V DC
                                      </span>
                                    )}
                                  </div>
                                  <div className="route-path-chain-scroll mono">
                                    {previewVisibleStations.map((sid, i) => (
                                      <span key={`${sid}-${i}`} className="route-path-chain-item">
                                        {i > 0 && <span className="route-path-chain-arrow">→</span>}
                                        <span className="route-path-chain-pill">
                                          {game.stations[sid]?.code ?? sid}
                                        </span>
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              ) : (
                                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--vermilion)' }}>
                                  {isEditLoop
                                    ? 'Tambahkan minimal 1 stasiun via untuk relasi lingkar.'
                                    : 'Jalur rel terbuka belum menghubungkan urutan stasiun tersebut.'}
                                </div>
                              )}

                              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                                <button
                                  type="button"
                                  className="game-btn"
                                  style={{ padding: '5px 10px', fontSize: 10.5 }}
                                  onClick={() => {
                                    sfx.click();
                                    setEditingPathRouteId(null);
                                  }}
                                >
                                  Batal
                                </button>
                                <button
                                  type="button"
                                  className="game-btn primary"
                                  style={{ padding: '5px 12px', fontSize: 10.5 }}
                                  disabled={!canSavePath}
                                  onClick={() => {
                                    const ok = updateRoutePath(activeSchedRoute.id, {
                                      fromId: editPathFromId,
                                      toId: editPathToId,
                                      viaStationIds: editPathViaIds,
                                    });
                                    if (ok) {
                                      setDraftStops(null);
                                      setDraftSched(null);
                                      setDraftRouteViaId(null);
                                      setEditingPathRouteId(null);
                                    }
                                  }}
                                >
                                  <Check size={12} /> Simpan Lintasan
                                </button>
                              </div>
                            </div>
                          );
                        })()}
                        {showDetailTrainsets && (
                          <div className="route-assigned-trainsets" aria-label={`Armada pada ${activeSchedRoute.name}`}>
                            {activeAssignedTrains.length === 0 ? (
                              <div className="route-assigned-empty">
                                <span>Belum ada trainset ditugaskan</span>
                                <button
                                  type="button"
                                  className="game-btn primary"
                                  onClick={() => {
                                    sfx.click();
                                    const freeTrain = trainList.find((tr) => !tr.routeId);
                                    if (freeTrain) {
                                      openFleetForRouteAssignment(freeTrain.id, activeSchedRoute.id);
                                    } else {
                                      setActivePanel('fleet');
                                    }
                                  }}
                                >
                                  <TrainFront size={11} /> Tugaskan Armada
                                </button>
                              </div>
                            ) : (
                              <ul className="route-assigned-list">
                                {activeAssignedTrains.map((tr) => {
                                  const locoCode = LOCO_CATALOG[tr.locoSpecId]?.code ?? tr.locoSpecId;
                                  const isSecondary = tr.routeId !== activeSchedRoute.id;
                                  return (
                                    <li key={tr.id} className="route-assigned-item">
                                      <button
                                        type="button"
                                        className="route-assigned-row-btn"
                                        onClick={() => inspectAssignedTrain(tr)}
                                      >
                                        <span className="route-assigned-code mono">{tr.code}</span>
                                        <span className="route-assigned-name">
                                          <strong>{formatTrainServiceLabel(game, tr)}</strong>
                                          <small className="mono">
                                            {locoCode} · {describeTrainStatus(tr)}
                                            {isSecondary ? ' · Rotasi Idle' : ''}
                                          </small>
                                        </span>
                                      </button>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </div>
                        )}
                        <div className="panel-tabs" aria-label="Detail relasi">
                          <button type="button" className={`tab-btn ${tab === 'timetable' ? 'active' : ''}`} aria-pressed={tab === 'timetable'} onClick={() => setTab('timetable')}>
                            <CalendarClock size={15} /> Jadwal GAPEKA
                          </button>
                          <button type="button" className={`tab-btn ${tab === 'routes' ? 'active' : ''}`} aria-pressed={tab === 'routes'} onClick={() => setTab('routes')}>
                            <Tag size={15} /> Tarif Relasi
                          </button>
                        </div>
                      </div>
                      {tab === 'routes' ? (() => {
                        const r = activeSchedRoute;
                        const isLocalExpanded = expandedLocalRouteId === r.id;
                        const sd = evaluateCorridorSupplyDemand(
                          game,
                          r.stationIds,
                          r.stopStationIds,
                          r.serviceType
                        );
                        const originCode = game.stations[r.stationIds[0]]?.code ?? r.stationIds[0];
                        const destCode =
                          game.stations[r.stationIds[r.stationIds.length - 1]]?.code ??
                          r.stationIds[r.stationIds.length - 1];
                        const tripsPerDay = r.schedule?.tripsPerDay ?? 3;

                        const moodColor = (m: string) =>
                          m === 'overcrowd'
                            ? 'var(--vermilion)'
                            : m === 'murah'
                              ? 'var(--cobalt)'
                              : m === 'ideal'
                                ? 'var(--emerald)'
                                : m === 'mahal'
                                  ? 'var(--amber)'
                                  : 'var(--vermilion)';

                        const stColor =
                          sd.demandStatus === 'deficit'
                            ? 'var(--emerald)'
                            : sd.demandStatus === 'potential'
                              ? 'var(--cobalt)'
                              : sd.demandStatus === 'balanced'
                                ? 'var(--amber)'
                                : 'var(--vermilion)';

                        const classPool = estimateCorridorClassDemandPerTrip(game, r);
                        const corridorMarket = evaluateCorridorFareMarket(game, {
                          stationIds: r.stationIds,
                          stopStationIds: r.stopStationIds,
                          segmentIds: r.segmentIds,
                          distanceKm: r.totalDistanceKm,
                          routeId: r.id,
                          routeFares: r.fares,
                        });
                        const eco = analyzeClassTariff(
                          r.fares.economy,
                          'economy',
                          r.totalDistanceKm,
                          game.fuel.marketPricePerLiter,
                          game.reputation,
                          game.otpPercent,
                          72,
                          tripsPerDay,
                          corridorMarket
                        );
                        const exec = analyzeClassTariff(
                          r.fares.executive,
                          'executive',
                          r.totalDistanceKm,
                          game.fuel.marketPricePerLiter,
                          game.reputation,
                          game.otpPercent,
                          88,
                          tripsPerDay,
                          corridorMarket
                        );
                        const lux = analyzeClassTariff(
                          r.fares.luxury,
                          'luxury',
                          r.totalDistanceKm,
                          game.fuel.marketPricePerLiter,
                          game.reputation,
                          game.otpPercent,
                          96,
                          tripsPerDay,
                          corridorMarket
                        );
                        const modalTone =
                          corridorMarket.modal.level === 'ketat'
                            ? 'var(--vermilion)'
                            : corridorMarket.modal.level === 'sedang'
                              ? 'var(--amber)'
                              : 'var(--emerald)';
                        const marketNeedsSync =
                          Math.abs(eco.marketDeviationPct ?? 0) >= 8 ||
                          Math.abs(exec.marketDeviationPct ?? 0) >= 8 ||
                          Math.abs(lux.marketDeviationPct ?? 0) >= 8;

                        return (
                          <div className="game-card route-fare-editor">
                            {/* Route Path + Rename / Delete Actions */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              {editingRouteId === r.id ? (
                                <form
                                  style={{ display: 'flex', gap: 4, alignItems: 'center', flex: 1 }}
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    renameRoute(r.id, editRouteName);
                                    setEditingRouteId(null);
                                  }}
                                >
                                  <input
                                    className="game-input"
                                    style={{ padding: '4px 7px', fontSize: 11.5 }}
                                    value={editRouteName}
                                    maxLength={48}
                                    autoFocus
                                    onChange={(e) => setEditRouteName(e.target.value)}
                                  />
                                  <button type="submit" className="game-btn primary" style={{ padding: '4px 7px' }}>
                                    <Check size={12} />
                                  </button>
                                  <button type="button" className="game-btn" style={{ padding: '4px 6px' }} onClick={() => setEditingRouteId(null)}>
                                    <X size={12} />
                                  </button>
                                </form>
                              ) : (
                                <>
                                  <div className="mono" style={{ fontSize: 10, color: 'var(--muted)', flex: 1, minWidth: 160 }}>
                                    {r.stationIds
                                      .filter((sid) => !game.stations[sid]?.isJunctionNode)
                                      .map((sid) => game.stations[sid]?.code ?? sid)
                                      .join(' → ')}
                                  </div>
                                  <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                                    <button
                                      type="button"
                                      className="game-btn"
                                      style={{ padding: '3px 7px', fontSize: 10 }}
                                      onClick={() => {
                                        sfx.click();
                                        setEditingRouteId(r.id);
                                        setEditRouteName(r.name);
                                      }}
                                    >
                                      <Pencil size={10} /> Ubah Nama
                                    </button>
                                    {confirmDeleteRouteId === r.id ? (
                                      <>
                                        <button
                                          type="button"
                                          className="game-btn danger"
                                          style={{ padding: '3px 7px', fontSize: 10 }}
                                          onClick={() => {
                                            deleteRoute(r.id);
                                            setConfirmDeleteRouteId(null);
                                            if (selectedScheduleRouteId === r.id) {
                                              setSelectedScheduleRouteId('');
                                              setDraftSched(null);
                                              setDraftStops(null);
                                            }
                                          }}
                                        >
                                          Yakin Hapus?
                                        </button>
                                        <button
                                          type="button"
                                          className="game-btn"
                                          style={{ padding: '3px 6px', fontSize: 10 }}
                                          onClick={() => setConfirmDeleteRouteId(null)}
                                        >
                                          Batal
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        className="game-btn"
                                        style={{ padding: '3px 7px', fontSize: 10, color: 'var(--vermilion)' }}
                                        onClick={() => {
                                          sfx.click();
                                          setConfirmDeleteRouteId(r.id);
                                        }}
                                      >
                                        <Trash2 size={10} /> Hapus
                                      </button>
                                    )}
                                  </div>
                                </>
                              )}
                            </div>

                            {/* Supply & Demand Compact Strip / Freight Detail */}
                            {isFreightRoute(r) ? (
                              <FreightRouteDetailCard game={game} route={r} />
                            ) : (
                              <>
                            <div
                              style={{
                                padding: '6px 8px',
                                background: 'var(--paper)',
                                border: '1px solid var(--rule-soft)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 8,
                                flexWrap: 'wrap',
                                fontSize: 10,
                              }}
                            >
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <Users size={11} color="var(--cobalt)" />
                                Demand <strong className="mono">{sd.dailyDemandPax.toLocaleString('id-ID')}</strong>
                              </span>
                              <span>
                                Suplai <strong className="mono" style={{ color: 'var(--cobalt)' }}>{sd.existingDailySupplyPax.toLocaleString('id-ID')}</strong>
                              </span>
                              <span>
                                Celah{' '}
                                <strong className="mono" style={{ color: sd.unmetDailyDemandPax > 0 ? 'var(--emerald)' : 'var(--vermilion)' }}>
                                  {sd.unmetDailyDemandPax > 0 ? `+${sd.unmetDailyDemandPax.toLocaleString('id-ID')}` : '0'}
                                </strong>
                              </span>
                              <span className="badge-tag mono" style={{ background: stColor, color: '#ffffff', fontSize: 8.5, padding: '1px 5px' }}>
                                {sd.demandStatusLabel} ({sd.supplyCoveragePct}%)
                              </span>
                            </div>

                            {/* Market & Competition Compact Strip */}
                            <div
                              style={{
                                padding: '5px 8px',
                                background: 'var(--surface-alt)',
                                border: '1px solid var(--rule-soft)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 8,
                                flexWrap: 'wrap',
                                fontSize: 9.5,
                              }}
                            >
                              <span>
                                Daya Beli{' '}
                                <strong className="mono" style={{ color: 'var(--cobalt)' }}>
                                  {corridorMarket.wtpLabel} ×{corridorMarket.wtpIndex.toFixed(2)}
                                </strong>
                              </span>
                              <span>
                                Moda{' '}
                                <strong style={{ color: modalTone }}>
                                  {corridorMarket.modal.label}
                                </strong>
                              </span>
                              <span
                                className="mono"
                                style={{
                                  fontWeight: 700,
                                  color:
                                    corridorMarket.intra.overlappingCount > 0
                                      ? 'var(--amber)'
                                      : 'var(--emerald)',
                                }}
                              >
                                {corridorMarket.intra.summaryLabel}
                              </span>
                            </div>

                            {/* Class Fares Header + Tarif Ideal */}
                            <div
                              className={game.tutorialStep === 4 || game.tutorialStep === 10 ? 'tutorial-red-box' : undefined}
                              style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: game.tutorialStep === 4 || game.tutorialStep === 10 ? 6 : 0 }}
                            >
                              {(game.tutorialStep === 4 || game.tutorialStep === 10) && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                                  <span className="tutorial-red-tag">Atur Tarif & Okupansi Kelas</span>
                                  {game.tutorialStep === 4 && (
                                    <button
                                      type="button"
                                      className="game-btn primary"
                                      style={{ padding: '2px 7px', fontSize: 9.5 }}
                                      onClick={() => {
                                        sfx.click();
                                        setSchedRedStep(6);
                                        setTab('timetable');
                                      }}
                                    >
                                      ← Kembali ke Jadwal
                                    </button>
                                  )}
                                </div>
                              )}
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                  {isCommuterRoute(r) ? <Zap size={11} color="#0284c7" /> : <Tag size={11} />}
                                  {isCommuterRoute(r)
                                    ? `TARIF KOMUTER KRL (${originCode} ↔ ${destCode})`
                                    : `TARIF UTAMA (${originCode} ↔ ${destCode})`}
                                </span>
                                <button
                                  type="button"
                                  className={`game-btn${marketNeedsSync ? ' primary' : ''}`}
                                  style={{ padding: '3px 8px', fontSize: 10 }}
                                  title="Sesuaikan tarif dengan acuan pasar"
                                  onClick={() => {
                                    sfx.click();
                                    if (isCommuterRoute(r)) {
                                      updateRouteFares(r.id, getRecommendedCommuterFares(r.totalDistanceKm));
                                    } else {
                                      applyMarketFaresToRoute(r.id);
                                    }
                                  }}
                                >
                                  <Wand2 size={11} /> {isCommuterRoute(r) ? 'Tarif Ideal KRL' : 'Tarif Pasar'}
                                </button>
                              </div>

                              {isCommuterRoute(r) ? (() => {
                                const krlFare = Math.max(3_000, Math.min(25_000, r.fares.economy));
                                const krlBenchmark = getRecommendedCommuterFare(r.totalDistanceKm);
                                const psoPerPax = computeCommuterPsoSubsidyPerPax(krlFare, game.otpPercent);
                                const psoActive = psoPerPax > 0;
                                return (
                                  <div
                                    style={{
                                      padding: '10px 12px',
                                      background: 'var(--surface)',
                                      border: '1px solid rgba(2, 132, 199, 0.35)',
                                      borderRadius: 10,
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: 8,
                                    }}
                                  >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                      <strong style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                        <Zap size={12} color="#0284c7" /> Tarif Tunggal KRL Commuter
                                      </strong>
                                      <PriceTag amount={krlFare} tone="price" size="xs" />
                                    </div>
                                    <input
                                      type="range"
                                      className="game-slider"
                                      min={3_000}
                                      max={25_000}
                                      step={500}
                                      value={krlFare}
                                      onChange={(e) => {
                                        sfx.sliderTick();
                                        const val = Number(e.target.value);
                                        updateRouteFares(r.id, { economy: val, executive: val, luxury: val });
                                      }}
                                    />
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 10 }}>
                                      <span className="mono" style={{ color: 'var(--muted)' }}>
                                        Acuan pasar: <strong>{formatRupiahExact(krlBenchmark)}</strong>
                                      </span>
                                      <span
                                        className="badge-tag mono"
                                        style={{
                                          background: psoActive ? 'var(--emerald-soft)' : 'var(--paper)',
                                          color: psoActive ? 'var(--emerald)' : 'var(--muted)',
                                          border: `1px solid ${psoActive ? 'var(--emerald)' : 'var(--rule-soft)'}`,
                                          fontSize: 9.5,
                                          padding: '2px 7px',
                                        }}
                                      >
                                        {psoActive
                                          ? `PSO Kemenhub Aktif (+${formatRupiahExact(psoPerPax)} per pax)`
                                          : `PSO Nonaktif (syarat ≤ ${formatRupiahExact(KRL_PSO_MAX_FARE)} · OTP ≥ ${KRL_PSO_MIN_OTP}%)`}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })() : (
                              <div className="card-grid">
                                {(
                                  [
                                    ['economy', 'Ekonomi', eco, classPool.perTripEconomy, 15_000, Math.max(250_000, eco.idealFare * 2)],
                                    ['executive', 'Eksekutif', exec, classPool.perTripExecutive, 45_000, Math.max(550_000, exec.idealFare * 2)],
                                    ['luxury', 'Luxury', lux, classPool.perTripLuxury, 120_000, Math.max(1_200_000, lux.idealFare * 2)],
                                  ] as const
                                ).map(([key, label, analysis, poolPax, minF, maxF]) => {
                                  const intraCls = corridorMarket.intra.byClass[key];
                                  const intraTone =
                                    intraCls.status === 'kalah_saing'
                                      ? 'var(--vermilion)'
                                      : intraCls.status === 'unggul'
                                        ? 'var(--emerald)'
                                        : 'var(--muted)';
                                  return (
                                    <div
                                      key={key}
                                      style={{
                                        padding: '8px 10px',
                                        background: 'var(--surface)',
                                        border: '1px solid var(--rule-soft)',
                                      }}
                                    >
                                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                                        <strong>{label}</strong>
                                        <span className="mono" style={{ color: 'var(--cobalt)', fontWeight: 800 }}>
                                          {formatRupiahExact(r.fares[key])}
                                        </span>
                                      </div>
                                      <input
                                        type="range"
                                        className="game-slider"
                                        min={minF}
                                        max={maxF}
                                        step={5_000}
                                        value={r.fares[key]}
                                        onChange={(e) => {
                                          sfx.sliderTick();
                                          updateRouteFares(r.id, {
                                            ...r.fares,
                                            [key]: Number(e.target.value),
                                          });
                                        }}
                                      />
                                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5 }}>
                                        <span style={{ color: moodColor(analysis.mood), fontWeight: 800 }}>
                                          {analysis.moodLabel}
                                        </span>
                                        <span className="mono">
                                          ~{Math.round(poolPax * analysis.loadFactor)} pax • {Math.round(analysis.loadFactor * 100)}%
                                        </span>
                                      </div>
                                      <div
                                        style={{
                                          display: 'flex',
                                          justifyContent: 'space-between',
                                          alignItems: 'center',
                                          gap: 6,
                                          marginTop: 4,
                                          paddingTop: 4,
                                          borderTop: '1px dashed var(--rule-soft)',
                                          fontSize: 9,
                                          color: 'var(--muted)',
                                        }}
                                      >
                                        <span className="mono">
                                          Pasar <strong>{formatRupiahCompact(corridorMarket.fares[key])}</strong>
                                        </span>
                                        <span>{corridorMarket.modal.rivalByClass[key]}</span>
                                        {intraCls.overlappingRouteCount > 0 && (
                                          <span className="mono" style={{ color: intraTone, fontWeight: 700 }}>
                                            {intraCls.statusLabel}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              )}
                            </div>

                            {/* Local Station-to-Station Segment Tariff Sub-Dropdown */}
                            <div style={{ borderTop: '1px solid var(--rule-soft)', paddingTop: 6 }}>
                              <button
                                type="button"
                                className={`game-btn ${isLocalExpanded ? 'primary' : ''}`}
                                style={{ width: '100%', justifyContent: 'space-between', fontSize: 10.5 }}
                                onClick={() => {
                                  sfx.click();
                                  setExpandedLocalRouteId(isLocalExpanded ? null : r.id);
                                }}
                              >
                                <span>Tarif Lokal ({r.segmentIds.length} Segmen)</span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                  {isLocalExpanded ? 'Tutup' : 'Atur'}
                                  {isLocalExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                </span>
                              </button>

                              {isLocalExpanded && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                                  {r.segmentIds.map((segId) => {
                                    const seg = game.segments[segId];
                                    if (!seg) return null;
                                    const segMarket = evaluateCorridorFareMarket(game, {
                                      stationIds: [seg.fromId, seg.toId],
                                      segmentIds: [segId],
                                      distanceKm: seg.distanceKm,
                                      routeId: r.id,
                                      segmentId: segId,
                                    });
                                    const lf = r.localFares?.[segId] ?? segMarket.fares;
                                    const segEco = analyzeClassTariff(
                                      lf.economy,
                                      'economy',
                                      seg.distanceKm,
                                      game.fuel.marketPricePerLiter,
                                      game.reputation,
                                      game.otpPercent,
                                      72,
                                      r.schedule?.tripsPerDay ?? 3,
                                      segMarket
                                    );
                                    const segExec = analyzeClassTariff(
                                      lf.executive,
                                      'executive',
                                      seg.distanceKm,
                                      game.fuel.marketPricePerLiter,
                                      game.reputation,
                                      game.otpPercent,
                                      88,
                                      r.schedule?.tripsPerDay ?? 3,
                                      segMarket
                                    );
                                    return (
                                      <div
                                        key={segId}
                                        style={{
                                          padding: '7px 9px',
                                          background: 'var(--surface)',
                                          border: '1px solid var(--rule)',
                                        }}
                                      >
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, fontWeight: 800 }}>
                                          <span>
                                            {seg.fromId} ↔ {seg.toId} ({seg.distanceKm} km)
                                          </span>
                                          <span className="mono" style={{ color: moodColor(segEco.mood) }}>
                                            LF {Math.round(segEco.loadFactor * 100)}%
                                            {segEco.overcrowdingPenalty > 0 ? ' (SESAK!)' : ''}
                                          </span>
                                        </div>
                                        <div
                                          className="mono"
                                          style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            gap: 6,
                                            fontSize: 8.5,
                                            color: 'var(--muted)',
                                            marginTop: 2,
                                          }}
                                        >
                                          <span>{segMarket.modal.label}</span>
                                          <span>
                                            Pasar EKO {formatRupiahCompact(segMarket.fares.economy)} · EKS {formatRupiahCompact(segMarket.fares.executive)}
                                          </span>
                                        </div>

                                        <div style={{ marginTop: 4 }}>
                                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5 }}>
                                            <span>Ekonomi</span>
                                            <strong className="mono">{formatRupiahExact(lf.economy)}</strong>
                                          </div>
                                          <input
                                            type="range"
                                            className="game-slider"
                                            min={10_000}
                                            max={Math.max(120_000, segEco.idealFare * 2)}
                                            step={5_000}
                                            value={lf.economy}
                                            onChange={(e) => {
                                              sfx.sliderTick();
                                              updateRouteLocalFare(r.id, segId, {
                                                ...lf,
                                                economy: Number(e.target.value),
                                              });
                                            }}
                                          />
                                        </div>

                                        <div>
                                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5 }}>
                                            <span>Eksekutif (LF {Math.round(segExec.loadFactor * 100)}%)</span>
                                            <strong className="mono">{formatRupiahExact(lf.executive)}</strong>
                                          </div>
                                          <input
                                            type="range"
                                            className="game-slider"
                                            min={25_000}
                                            max={Math.max(250_000, segExec.idealFare * 2)}
                                            step={5_000}
                                            value={lf.executive}
                                            onChange={(e) => {
                                              sfx.sliderTick();
                                              updateRouteLocalFare(r.id, segId, {
                                                ...lf,
                                                executive: Number(e.target.value),
                                              });
                                            }}
                                          />
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                              </>
                            )}

                            <button
                              type="button"
                              className="game-btn primary"
                              style={{ padding: '6px 10px', fontSize: 10.5 }}
                              onClick={() => {
                                sfx.milestone();
                                setActivePanel('fleet');
                              }}
                            >
                              <TrainFront size={13} /> Pilih Armada →
                            </button>
                            <FreightContractsBoard game={game} />
                          </div>
                        );
                      })() : (() => {
                        const oneWayMin = estimateRouteOneWayMinutes(
                          activeSchedRoute,
                          game.stations,
                          currentStops
                        );
                        const allStopOneWayMin = estimateRouteOneWayMinutes(
                          activeSchedRoute,
                          game.stations,
                          activeSchedRoute.stationIds
                        );
                        const savedMinutes = Math.max(0, allStopOneWayMin - oneWayMin);
                        const minReturnMin = currentSched.firstDepartureMin + oneWayMin + 10;
                        const yieldPlan = requiresInitialGapeka(activeSchedRoute)
                          ? planGapekaYield(game, activeSchedRoute, currentSched, currentStops)
                          : null;
                        const hasPriorityConflict = yieldPlan !== null && yieldPlan.shiftMin !== 0;
                        const idlePreview = idleTargetForRoute?.routeId === activeSchedRoute.id
                          ? evaluateTrainMultiRouteAssignment(
                              {
                                ...game,
                                routes: {
                                  ...game.routes,
                                  [activeSchedRoute.id]: {
                                    ...activeSchedRoute,
                                    stopStationIds: currentStops,
                                    schedule: { ...currentSched, configured: true },
                                  },
                                },
                              },
                              idleTargetForRoute.trainId,
                              activeSchedRoute.id
                            )
                          : null;
                        const analysis = evaluateRouteGapeka(
                          game,
                          activeSchedRoute,
                          currentSched,
                          currentStops
                        );
                        const blocks = analysis.blocks;
                        const tutChecks = getGapekaTutorialChecks(
                          game,
                          activeSchedRoute,
                          currentSched,
                          currentStops
                        );
                        const origCode = activeSchedRoute.stationIds[0];
                        const destCode = activeSchedRoute.stationIds[activeSchedRoute.stationIds.length - 1];
                        const isStep4 = game.tutorialStep === 4;
                        const stopSet = new Set(currentStops);

                        const gradeColor =
                          analysis.grade === 'A'
                            ? 'var(--emerald)'
                            : analysis.grade === 'B'
                              ? 'var(--cobalt)'
                              : analysis.grade === 'C'
                                ? 'var(--amber)'
                                : 'var(--vermilion)';

                        const applyPreset = (preset: GapekaPresetId) => {
                          sfx.click();
                          setDraftSched(
                            getRecommendedGapekaPreset(activeSchedRoute.totalDistanceKm, preset, oneWayMin)
                          );
                        };

                        const applyStops = (nextStops: string[]) => {
                          const sanitized = getRouteStopStationIds(activeSchedRoute, nextStops);
                          setDraftStops(sanitized);
                          const nextOneWay = estimateRouteOneWayMinutes(
                            activeSchedRoute,
                            game.stations,
                            sanitized
                          );
                          const minRet = currentSched.firstDepartureMin + nextOneWay + 20;
                          if (currentSched.returnDepartureMin < minRet) {
                            setDraftSched({
                              ...currentSched,
                              returnDepartureMin: Math.ceil(minRet / 15) * 15,
                            });
                          }
                        };

                        const applyStopPreset = (preset: StopPresetId) => {
                          sfx.click();
                          applyStops(getStopPresetIds(game, activeSchedRoute, preset));
                        };

                        const toggleStopStation = (stationId: string) => {
                          if (stationId === origCode || stationId === destCode) return;
                          const st = game.stations[stationId];
                          if (!isCommuterRoute(activeSchedRoute) && st?.krlOnly) return;
                          sfx.click();
                          const next = stopSet.has(stationId)
                            ? currentStops.filter((id) => id !== stationId)
                            : [...currentStops, stationId];
                          applyStops(next);
                        };

                        return (
                          <>
                            {isStep4 && (
                              <div className="gapeka-coach-card">
                                <div className="gapeka-checklist">
                                  {tutChecks.items.map((item) => (
                                    <div
                                      key={item.id}
                                      className={`gapeka-check-item ${item.met ? 'met' : ''}`}
                                    >
                                      {item.met ? (
                                        <CheckCircle2 size={14} color="var(--emerald)" style={{ flexShrink: 0, marginTop: 1 }} />
                                      ) : (
                                        <Circle size={14} color="var(--muted)" style={{ flexShrink: 0, marginTop: 1 }} />
                                      )}
                                      <div style={{ fontSize: 11, fontWeight: 800, color: item.met ? 'var(--emerald)' : 'var(--ink)' }}>
                                        {item.label}
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                  <span className="mono" style={{ fontSize: 10.5, fontWeight: 800, color: tutChecks.allMet ? 'var(--emerald)' : 'var(--cobalt)' }}>
                                    {tutChecks.completedCount}/3
                                  </span>
                                  <button
                                    type="button"
                                    className="game-btn"
                                    style={{ padding: '5px 9px', fontSize: 10.5 }}
                                    onClick={() => applyPreset('balanced')}
                                  >
                                    <Wand2 size={12} /> Auto-Tune
                                  </button>
                                </div>
                              </div>
                            )}

                            <div className="game-card highlight">
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800 }}>
                                  <CalendarClock size={15} color="var(--cobalt)" />
                                  <span>GAPEKA 24H</span>
                                </div>
                                {analysis.assignedTrainsets >= 2 && (
                                  <button
                                    type="button"
                                    className="game-btn"
                                    style={{ padding: '3px 7px', fontSize: 9.5, color: 'var(--cobalt)', borderColor: 'var(--cobalt)' }}
                                    onClick={() => {
                                      resyncFleetToGapekaSchedule(activeSchedRoute.id);
                                      setDraftSched(null);
                                    }}
                                  >
                                    Sebar {analysis.assignedTrainsets} Armada
                                  </button>
                                )}
                              </div>

                              {yieldPlan && (
                                <div className="ops-inset">
                                  <div className="ops-section-heading">
                                    <h3>Prioritas Relasi Eksisting</h3>
                                    {yieldPlan.shiftMin === 0 ? (
                                      <span className="ops-chip" data-tone="positive">Bebas silang</span>
                                    ) : (
                                      <span className="ops-chip" data-tone="warning">Mengalah · Silang/Susul</span>
                                    )}
                                  </div>
                                  {hasPriorityConflict && (
                                    <div className="ops-line">
                                      <span className="ops-meta">
                                        Berpotongan dengan {yieldPlan.conflictingRoutes.join(', ')}. Tetap bisa disimpan (relasi ini akan mengalah saat persilangan/penyusulan).
                                      </span>
                                      {yieldPlan.shiftMin !== null && (
                                        <button type="button" className="game-btn" onClick={() => setDraftSched(yieldPlan.schedule)}>
                                          Opsi Geser +{yieldPlan.shiftMin} mnt ({formatMinutesHHMM(yieldPlan.schedule.firstDepartureMin)})
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}

                              {idlePreview && !idlePreview.compatible && (
                                <div className="ops-inset ops-line">
                                  <span className="ops-meta">{idlePreview.reason}</span>
                                  <button type="button" className="game-btn" onClick={() => setIdleTargetForRoute(null)}>
                                    Lepas Target Rotasi Idle
                                  </button>
                                </div>
                              )}

                              {/* INTERACTIVE STOP STATION SELECTOR (Express vs Intercity vs All Local Stops!) */}
                              <div
                                className={isStep4 && schedRedStep === 1 ? 'tutorial-red-box' : undefined}
                                style={{
                                  padding: 8,
                                  background: 'var(--paper)',
                                  border: '1px solid var(--rule-soft)',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: 6,
                                }}
                              >
                                {isStep4 && schedRedStep === 1 && (
                                  <span className="tutorial-red-tag">1. Stasiun Pemberhentian</span>
                                )}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--ink)' }}>
                                    STASIUN PEMBERHENTIAN ({currentStops.filter((sid) => !game.stations[sid]?.isJunctionNode).length}/{activeSchedRoute.stationIds.filter((sid) => !game.stations[sid]?.isJunctionNode).length})
                                  </span>
                                  <span className="mono" style={{ fontSize: 10, color: savedMinutes > 0 ? 'var(--emerald)' : 'var(--muted)', fontWeight: 800 }}>
                                    {savedMinutes > 0
                                      ? `Hemat ${savedMinutes} mnt (${oneWayMin} mnt/arah)`
                                      : `Semua Stop (${oneWayMin} mnt/arah)`}
                                  </span>
                                </div>

                                {(() => {
                                  const rOrig = activeSchedRoute.stationIds[0];
                                  const rDest = activeSchedRoute.stationIds[activeSchedRoute.stationIds.length - 1];
                                  const isLoopRoute = rOrig === rDest;
                                  const currentViaVal = draftRouteViaId ?? activeSchedRoute.viaStationId ?? '';
                                  const viaPreview = findPathViaStation(
                                    game,
                                    rOrig,
                                    currentViaVal || undefined,
                                    rDest,
                                    activeSchedRoute.serviceType
                                  );
                                  const pathDiffers = Boolean(
                                    viaPreview &&
                                      (viaPreview.segmentIds.join(',') !== activeSchedRoute.segmentIds.join(',') ||
                                        (currentViaVal || undefined) !== activeSchedRoute.viaStationId)
                                  );
                                  return (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                      <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)' }}>
                                        {isLoopRoute ? 'VIA LINGKAR' : 'VIA JALUR'}
                                      </span>
                                      <select
                                        className="game-input"
                                        style={{ flex: 1, minWidth: 130, padding: '3px 6px', fontSize: 10.5 }}
                                        value={currentViaVal}
                                        onChange={(e) => setDraftRouteViaId(e.target.value)}
                                        aria-label="Pilih Stasiun Via"
                                      >
                                        {isLoopRoute ? (
                                          <option value="">Pilih stasiun via...</option>
                                        ) : (
                                          <option value="">Otomatis (Jarak Terdekat)</option>
                                        )}
                                        {unlockedStations
                                          .filter((s) => !s.isJunctionNode && s.id !== rOrig && s.id !== rDest)
                                          .map((s) => (
                                            <option key={s.id} value={s.id}>
                                              {s.code} · {s.name}
                                            </option>
                                          ))}
                                      </select>
                                      <button
                                        type="button"
                                        className="game-btn"
                                        style={{ padding: '4px 8px', fontSize: 10 }}
                                        disabled={!viaPreview || !pathDiffers}
                                        title={
                                          viaPreview
                                            ? `Perbarui jalur terpendek (${viaPreview.distanceKm} km · ${viaPreview.stationIds.filter((sid) => !game.stations[sid]?.isJunctionNode).length} stasiun)`
                                            : 'Jalur via stasiun tersebut belum tersambung'
                                        }
                                        onClick={() => {
                                          rerouteRouteVia(activeSchedRoute.id, currentViaVal || undefined);
                                          setDraftRouteViaId(null);
                                          setDraftStops(null);
                                        }}
                                      >
                                        {pathDiffers && viaPreview
                                          ? `Terapkan (${viaPreview.distanceKm} km)`
                                          : 'Jalur Optimal'}
                                      </button>
                                    </div>
                                  );
                                })()}

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                                  <button
                                    type="button"
                                    className="game-btn"
                                    style={{ padding: '4px 5px', fontSize: 9.5 }}
                                    onClick={() => applyStopPreset('express')}
                                  >
                                    Ekspres (Hub)
                                  </button>
                                  <button
                                    type="button"
                                    className="game-btn"
                                    style={{ padding: '4px 5px', fontSize: 9.5 }}
                                    onClick={() => applyStopPreset('intercity')}
                                  >
                                    Antarkota
                                  </button>
                                  <button
                                    type="button"
                                    className="game-btn"
                                    style={{ padding: '4px 5px', fontSize: 9.5 }}
                                    onClick={() => applyStopPreset('all')}
                                  >
                                    Semua (Lokal)
                                  </button>
                                </div>

                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                  {activeSchedRoute.stationIds.map((sid, idx) => {
                                    const st = game.stations[sid];
                                    if (st?.isJunctionNode) return null;
                                    const isEndpoint =
                                      idx === 0 || idx === activeSchedRoute.stationIds.length - 1;
                                    const isKrlOnlyLocked =
                                      !isEndpoint &&
                                      !isCommuterRoute(activeSchedRoute) &&
                                      Boolean(st?.krlOnly);
                                    const isStop = !isKrlOnlyLocked && (isEndpoint || stopSet.has(sid));
                                    return (
                                      <button
                                        key={`${sid}-${idx}`}
                                        type="button"
                                        disabled={isEndpoint || isKrlOnlyLocked}
                                        onClick={() => toggleStopStation(sid)}
                                        title={
                                          isEndpoint
                                            ? `${st?.name ?? sid} (Stasiun Asal/Tujuan — wajib berhenti)`
                                            : isKrlOnlyLocked
                                              ? `${st?.name ?? sid} (Stasiun Kecil Khusus KRL — KA Jarak Jauh melintas langsung lurus / LS)`
                                              : isStop
                                                ? `${st?.name ?? sid} — Klik agar KERETA LANGSUNG (LS)`
                                                : `${st?.name ?? sid} — Klik agar KERETA BERHENTI`
                                        }
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: 3,
                                          padding: '4px 9px',
                                          fontSize: 10,
                                          fontWeight: 800,
                                          borderRadius: 999,
                                          cursor: isEndpoint || isKrlOnlyLocked ? 'default' : 'pointer',
                                          border: isStop
                                            ? '1.5px solid var(--cobalt)'
                                            : '1px dashed var(--rule-soft)',
                                          background: isEndpoint
                                            ? 'var(--ink)'
                                            : isStop
                                              ? 'var(--cobalt)'
                                              : 'var(--surface)',
                                          color: isStop ? '#ffffff' : 'var(--muted)',
                                          opacity: isEndpoint ? 0.92 : isKrlOnlyLocked ? 0.65 : 1,
                                        }}
                                      >
                                        <span className="mono">{st?.code ?? sid}</span>
                                        <span style={{ fontSize: 9, fontWeight: 600 }}>
                                          {isEndpoint ? '★' : isKrlOnlyLocked ? 'KRL·LS' : isStop ? '●' : 'LS'}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Live GAPEKA Engineering Audit KPI Strip */}
                              <div className="gapeka-kpi-strip">
                                <div className="gapeka-kpi-cell">
                                  <span className="gapeka-kpi-label">NILAI</span>
                                  <strong className="mono" style={{ fontSize: 15, color: gradeColor }}>
                                    {analysis.grade}
                                  </strong>
                                </div>
                                <div className="gapeka-kpi-cell">
                                  <span className="gapeka-kpi-label">PUNCAK</span>
                                  <strong className="mono" style={{ fontSize: 12, color: analysis.peakCapturePct > 0 ? 'var(--emerald)' : 'var(--vermilion)' }}>
                                    {analysis.peakCapturePct}% (×{analysis.avgDemandMultiplier})
                                  </strong>
                                </div>
                                <div className="gapeka-kpi-cell">
                                  <span className="gapeka-kpi-label">LANGSIR</span>
                                  <strong
                                    className="mono"
                                    style={{
                                      fontSize: 12,
                                      color: analysis.hasTurnaroundViolation
                                        ? 'var(--vermilion)'
                                        : analysis.turnaroundMin < 25
                                          ? 'var(--amber)'
                                          : 'var(--emerald)',
                                    }}
                                  >
                                    {Math.max(0, analysis.turnaroundMin)} mnt
                                  </strong>
                                </div>
                                {(() => {
                                  const routeSlotCov = getRouteSlotCoverageSummary(game, activeSchedRoute.id);
                                  const idleCount = activeAssignedTrains.filter((tr) => tr.routeId !== activeSchedRoute.id).length;
                                  const allSlotsCovered =
                                    routeSlotCov.totalSlots > 0 &&
                                    routeSlotCov.uncoveredSlotIds.length === 0 &&
                                    routeSlotCov.remainingTrainsetsNeeded === 0;
                                  const fulfilled =
                                    allSlotsCovered ||
                                    (analysis.assignedTrainsets >= analysis.minRequiredTrainsets &&
                                      routeSlotCov.remainingTrainsetsNeeded === 0);
                                  return (
                                    <div className="gapeka-kpi-cell">
                                      <span className="gapeka-kpi-label">ARMADA / BUTUH</span>
                                      <strong
                                        className="mono"
                                        style={{
                                          fontSize: 12,
                                          color: fulfilled
                                            ? 'var(--emerald)'
                                            : !fulfilled
                                              ? 'var(--amber)'
                                              : 'var(--ink)',
                                        }}
                                        title={
                                          idleCount > 0
                                            ? `Termasuk ${idleCount} rangkaian rotasi idle · Slot terisi ${routeSlotCov.coveredByOthersSlotIds.length}/${routeSlotCov.totalSlots}`
                                            : `Slot terisi ${routeSlotCov.coveredByOthersSlotIds.length}/${routeSlotCov.totalSlots}`
                                        }
                                      >
                                        {analysis.assignedTrainsets}/{analysis.minRequiredTrainsets} Rangk.
                                        {idleCount > 0 ? ` (${idleCount} idle)` : ''}
                                      </strong>
                                      {routeSlotCov.totalSlots > 0 && (
                                        <span
                                          className="mono"
                                          style={{
                                            fontSize: 9,
                                            color: fulfilled ? 'var(--emerald)' : 'var(--amber)',
                                          }}
                                        >
                                          {fulfilled
                                            ? `✓ ${routeSlotCov.coveredByOthersSlotIds.length}/${routeSlotCov.totalSlots} slot`
                                            : `Sisa butuh +${Math.max(routeSlotCov.remainingTrainsetsNeeded, 1)} KA`}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })()}
                              </div>

                              {/* Idle-Duty Window Snap Bar when configuring a newly created idle route */}
                              {idleTargetForRoute &&
                                idleTargetForRoute.routeId === activeSchedRoute.id &&
                                (() => {
                                  const idleInfo = getTrainIdleWindowSummary(game, idleTargetForRoute.trainId);
                                  const idleFit = computeIdleFitScheduleForTrain(
                                    game,
                                    idleTargetForRoute.trainId,
                                    activeSchedRoute.stationIds[0],
                                    activeSchedRoute.stationIds[activeSchedRoute.stationIds.length - 1],
                                    oneWayMin
                                  );
                                  if (!idleInfo || !idleFit) return null;
                                  return (
                                    <div
                                      style={{
                                        padding: '6px 8px',
                                        background: 'rgba(15,118,110,0.08)',
                                        border: '1.5px solid #0f766e',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        gap: 6,
                                        flexWrap: 'wrap',
                                      }}
                                    >
                                      <span className="mono" style={{ fontSize: 10, fontWeight: 800, color: '#0f766e' }}>
                                        {idleInfo.trainLabel} · Idle {idleFit.windowRangeHHMM} ({idleFit.maxFitTrips}× PP)
                                      </span>
                                      <button
                                        type="button"
                                        className="game-btn success"
                                        style={{ padding: '3px 8px', fontSize: 9.5 }}
                                        onClick={() => {
                                          sfx.click();
                                          setDraftSched(idleFit.schedule);
                                        }}
                                      >
                                        Pas Jam Idle
                                      </button>
                                    </div>
                                  );
                                })()}

                              {/* Quick GAPEKA Presets + Individual Red-Boxed Schedule Controls */}
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {/* Quick GAPEKA Presets */}
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
                                  {isCommuterRoute(activeSchedRoute) ? (
                                    <>
                                      <button
                                        type="button"
                                        className="game-btn primary"
                                        style={{ padding: '5px 6px', fontSize: 10 }}
                                        onClick={() => applyPreset('commuter_dense')}
                                      >
                                        Komuter 18× PP
                                      </button>
                                      <button
                                        type="button"
                                        className="game-btn"
                                        style={{ padding: '5px 6px', fontSize: 10, borderColor: '#0284c7', color: '#0369a1' }}
                                        onClick={() => applyPreset('commuter_rush')}
                                      >
                                        Rush Hour 24× PP
                                      </button>
                                      <button
                                        type="button"
                                        className="game-btn"
                                        style={{ padding: '5px 6px', fontSize: 10, borderColor: '#0f766e', color: '#0f766e' }}
                                        onClick={() => applyPreset('commuter_max')}
                                      >
                                        Padat 36× PP
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        className="game-btn"
                                        style={{ padding: '5px 6px', fontSize: 10 }}
                                        onClick={() => applyPreset('peak_commuter')}
                                      >
                                        Komuter Puncak
                                      </button>
                                      <button
                                        type="button"
                                        className="game-btn"
                                        style={{ padding: '5px 6px', fontSize: 10 }}
                                        onClick={() => applyPreset('balanced')}
                                      >
                                        Seimbang
                                      </button>
                                      <button
                                        type="button"
                                        className="game-btn"
                                        style={{ padding: '5px 6px', fontSize: 10 }}
                                        onClick={() => applyPreset('night_express')}
                                      >
                                        Ekspres Malam
                                      </button>
                                    </>
                                  )}
                                </div>

                                {/* Controls: Outbound Departure, Return Departure (supports crossing 24:00 -> H+1!), Frequency, Headway */}
                                <div className="responsive-2col-grid">
                                  <div
                                    className={isStep4 && schedRedStep === 2 ? 'tutorial-red-box' : undefined}
                                    style={{ padding: 8, background: 'var(--paper)', border: '1px solid var(--rule-soft)' }}
                                  >
                                    {isStep4 && schedRedStep === 2 && (
                                      <span className="tutorial-red-tag" style={{ marginBottom: 4 }}>2. Berangkat Pagi (06:00–08:30)</span>
                                    )}
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                                      <strong>Berangkat ({origCode})</strong>
                                      <span className="mono" style={{ color: 'var(--cobalt)', fontWeight: 800 }}>
                                        {formatMinutesHHMM(currentSched.firstDepartureMin)}
                                      </span>
                                    </div>
                                    <input
                                      type="range"
                                      className="game-slider"
                                      min={0}
                                      max={1425}
                                      step={15}
                                      value={currentSched.firstDepartureMin}
                                      onChange={(e) => {
                                        sfx.sliderTick();
                                        const nextDep = Number(e.target.value);
                                        const keepTurnaround = Math.max(
                                          15,
                                          currentSched.returnDepartureMin - (currentSched.firstDepartureMin + oneWayMin)
                                        );
                                        const nextRet = nextDep + oneWayMin + keepTurnaround;
                                        setDraftSched({
                                          ...currentSched,
                                          customTripBlocks: undefined,
                                          firstDepartureMin: nextDep,
                                          returnDepartureMin: Math.round(nextRet / 15) * 15,
                                        });
                                        if (isStep4 && schedRedStep === 2 && nextDep >= 360 && nextDep <= 510) {
                                          setSchedRedStep(3);
                                        }
                                      }}
                                    />
                                    <div style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                                      Tiba {destCode}:{' '}
                                      <strong className="mono">
                                        {formatMinutesWithDay(currentSched.firstDepartureMin + oneWayMin)}
                                      </strong>{' '}
                                      (~{oneWayMin} mnt)
                                    </div>
                                  </div>

                                  <div
                                    className={isStep4 && schedRedStep === 3 ? 'tutorial-red-box' : undefined}
                                    style={{ padding: 8, background: 'var(--paper)', border: '1px solid var(--rule-soft)' }}
                                  >
                                    {isStep4 && schedRedStep === 3 && (
                                      <span className="tutorial-red-tag" style={{ marginBottom: 4 }}>3. Jeda Langsir ≥ 25 mnt</span>
                                    )}
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                                      <strong>Kembali ({destCode})</strong>
                                      <span className="mono" style={{ color: 'var(--vermilion)', fontWeight: 800 }}>
                                        {formatMinutesWithDay(currentSched.returnDepartureMin)}
                                      </span>
                                    </div>
                                    <input
                                      type="range"
                                      className="game-slider"
                                      min={minReturnMin}
                                      max={Math.min(2865, minReturnMin + 1380)}
                                      step={15}
                                      value={Math.max(minReturnMin, currentSched.returnDepartureMin)}
                                      onChange={(e) => {
                                        sfx.sliderTick();
                                        const nextRetVal = Number(e.target.value);
                                        setDraftSched({
                                          ...currentSched,
                                          customTripBlocks: undefined,
                                          returnDepartureMin: nextRetVal,
                                        });
                                        const newTurn = nextRetVal - (currentSched.firstDepartureMin + oneWayMin);
                                        if (isStep4 && schedRedStep === 3 && newTurn >= 25 && newTurn <= 120) {
                                          setSchedRedStep(4);
                                        }
                                      }}
                                    />
                                    <div style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                                      Jeda langsir: <strong>{Math.max(0, analysis.turnaroundMin)} mnt</strong>
                                      {currentSched.returnDepartureMin + oneWayMin >= 1440 && (
                                        <span style={{ color: 'var(--cobalt)', fontWeight: 700 }}> • Lintas Hari (H+1)</span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="responsive-2col-grid">
                                  <div
                                    className={isStep4 && schedRedStep === 4 ? 'tutorial-red-box' : undefined}
                                    style={{ padding: 8, background: 'var(--paper)', border: '1px solid var(--rule-soft)' }}
                                  >
                                    {isStep4 && schedRedStep === 4 && (
                                      <span className="tutorial-red-tag" style={{ marginBottom: 4 }}>4. Pilih 2× PP (Pagi & Sore)</span>
                                    )}
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                                      <strong>Frekuensi / Hari</strong>
                                      <span className="mono" style={{ fontWeight: 800 }}>
                                        {currentSched.tripsPerDay}× PP
                                      </span>
                                    </div>
                                    <input
                                      type="range"
                                      className="game-slider"
                                      min={1}
                                      max={isCommuterRoute(activeSchedRoute) ? 36 : 6}
                                      step={1}
                                      value={currentSched.tripsPerDay}
                                      onChange={(e) => {
                                        sfx.sliderTick();
                                        const freq = Number(e.target.value);
                                        const isComm = isCommuterRoute(activeSchedRoute);
                                        const bounds = getHeadwayBoundsForTrips(freq, activeSchedRoute.serviceType);
                                        const curTurn = Math.max(isComm ? 6 : 25, analysis.turnaroundMin);
                                        const minCycle = isComm
                                          ? Math.max(10, Math.floor(1080 / Math.max(1, freq) / 5) * 5)
                                          : oneWayMin * 2 + curTurn + 20;
                                        const stepRound = isComm ? 5 : 15;
                                        const roundedCycle = Math.ceil(minCycle / stepRound) * stepRound;
                                        setDraftSched({
                                          ...currentSched,
                                          customTripBlocks: undefined,
                                          tripsPerDay: freq,
                                          headwayMin: Math.max(bounds.min, Math.min(bounds.max, roundedCycle)),
                                        });
                                        if (isStep4 && schedRedStep === 4 && freq >= 2) {
                                          setSchedRedStep(5);
                                        }
                                      }}
                                    />
                                    <div style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                                      Daya tarik: ×{analysis.frequencyMultiplier}
                                    </div>
                                  </div>

                                  {(() => {
                                    const isComm = isCommuterRoute(activeSchedRoute);
                                    const hwBounds = getHeadwayBoundsForTrips(currentSched.tripsPerDay, activeSchedRoute.serviceType);
                                    const clampedHw = Math.max(
                                      hwBounds.min,
                                      Math.min(hwBounds.max, currentSched.headwayMin)
                                    );
                                    const hwH = Math.floor(clampedHw / 60);
                                    const hwM = clampedHw % 60;
                                    const hwLabel =
                                      currentSched.tripsPerDay <= 1
                                        ? 'Tunggal'
                                        : hwH > 0 && hwM > 0
                                          ? `${hwH}j ${hwM}m`
                                          : hwH > 0
                                            ? `${hwH} jam`
                                            : `${hwM} mnt`;
                                    return (
                                  <div
                                    className={isStep4 && schedRedStep === 5 ? 'tutorial-red-box' : undefined}
                                    style={{ padding: 8, background: 'var(--paper)', border: '1px solid var(--rule-soft)' }}
                                  >
                                    {isStep4 && schedRedStep === 5 && (
                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4, marginBottom: 4, flexWrap: 'wrap' }}>
                                        <span className="tutorial-red-tag">5. Headway → Nilai A</span>
                                        <button
                                          type="button"
                                          className="game-btn"
                                          style={{ padding: '1px 6px', fontSize: 9 }}
                                          onClick={() => {
                                            sfx.click();
                                            setTab('routes');
                                          }}
                                        >
                                          Tarif →
                                        </button>
                                      </div>
                                    )}
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                                      <strong>Headway (Jarak KA)</strong>
                                      <span className="mono" style={{ fontWeight: 800 }}>
                                        {hwLabel}
                                      </span>
                                    </div>
                                    <input
                                      type="range"
                                      className="game-slider"
                                      min={hwBounds.min}
                                      max={hwBounds.max}
                                      step={isComm ? 5 : 15}
                                      disabled={currentSched.tripsPerDay <= 1}
                                      value={clampedHw}
                                      onChange={(e) => {
                                        sfx.sliderTick();
                                        const nextHw = Number(e.target.value);
                                        const nextDraft = {
                                          ...currentSched,
                                          customTripBlocks: undefined,
                                          headwayMin: nextHw,
                                        };
                                        setDraftSched(nextDraft);
                                        if (isStep4 && schedRedStep === 5) {
                                          const nextChecks = getGapekaTutorialChecks(game, activeSchedRoute, nextDraft, currentStops);
                                          if (nextChecks.allMet) setSchedRedStep(6);
                                        }
                                      }}
                                    />
                                    <div style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                                      Silang: <strong>{analysis.singleTrackCrossings}</strong> (1T) • Susul:{' '}
                                      <strong>{analysis.overtakes.length}</strong>
                                      {analysis.estimatedSignalDelayMin > 0
                                        ? ` • Antre ~${analysis.estimatedSignalDelayMin}m`
                                        : ''}
                                    </div>
                                  </div>
                                    );
                                  })()}
                                </div>
                              </div>

                              {/* View Toggle: Authentic SVG GAPEKA Stringline vs 24H Horizontal Blocks */}
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                                <button
                                  type="button"
                                  className={`game-btn ${scheduleView === 'gapeka' ? 'primary' : ''}`}
                                  style={{ padding: '5px 8px', fontSize: 10.5 }}
                                  onClick={() => setScheduleView('gapeka')}
                                >
                                  Grafik GAPEKA (Garis)
                                </button>
                                <button
                                  type="button"
                                  className={`game-btn ${scheduleView === 'blocks' ? 'primary' : ''}`}
                                  style={{ padding: '5px 8px', fontSize: 10.5 }}
                                  onClick={() => setScheduleView('blocks')}
                                >
                                  Blok Dinas 24 Jam
                                </button>
                              </div>

                              {scheduleView === 'gapeka' ? (
                                <GapekaChart
                                  game={game}
                                  route={activeSchedRoute}
                                  analysis={analysis}
                                  stopStationIds={currentStops}
                                />
                              ) : (
                                <div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, marginBottom: 4 }}>
                                    <span style={{ fontWeight: 800, textTransform: 'uppercase' }}>
                                      BLOK PERJALANAN HARIAN (00:00 – 24:00)
                                    </span>
                                    <span style={{ display: 'flex', gap: 8, fontSize: 9.5 }}>
                                      <span style={{ color: 'var(--cobalt)', fontWeight: 800 }}>■ Berangkat</span>
                                      <span style={{ color: 'var(--muted)', fontWeight: 800 }}>▤ Langsir</span>
                                      <span style={{ color: 'var(--vermilion)', fontWeight: 800 }}>■ Kembali</span>
                                    </span>
                                  </div>

                                  <div className="timetable-grid">
                                    <div className="timetable-axis">
                                      <div style={{ padding: '4px 6px', borderRight: '1px solid var(--rule-soft)', textAlign: 'center' }}>
                                        DINAS
                                      </div>
                                      <div className="timetable-hours mono">
                                        <span>00</span>
                                        <span>04</span>
                                        <span>08</span>
                                        <span>12</span>
                                        <span>16</span>
                                        <span>20</span>
                                        <span>24</span>
                                      </div>
                                    </div>

                                    {blocks.map((b) => {
                                      const toWrappedSlices = (startMin: number, endMin: number) => {
                                        const slices: Array<{ left: number; width: number; isH1: boolean }> = [];
                                        if (endMin <= startMin) return slices;
                                        let cur = startMin;
                                        for (let guard = 0; guard < 3 && cur < endMin; guard++) {
                                          const day = Math.floor(cur / 1440);
                                          const nextMid = (day + 1) * 1440;
                                          const segEnd = Math.min(endMin, nextMid);
                                          const l = ((cur - day * 1440) / 1440) * 100;
                                          const w = Math.max(1.2, ((segEnd - cur) / 1440) * 100);
                                          slices.push({ left: l, width: Math.min(100 - l, w), isH1: day > 0 });
                                          cur = segEnd;
                                        }
                                        return slices;
                                      };

                                      const outSlices = toWrappedSlices(b.outboundStartMin, b.outboundEndMin);
                                      const turnSlices = toWrappedSlices(b.outboundEndMin, b.returnStartMin);
                                      const retSlices = toWrappedSlices(b.returnStartMin, b.returnEndMin);

                                      return (
                                        <div key={b.tripNo} className="timetable-row">
                                          <div className="timetable-row-label mono">PP #{b.tripNo}</div>
                                          <div className="timetable-track">
                                            {outSlices.map((s, i) => (
                                              <div
                                                key={`o_${i}`}
                                                className="tt-block outbound"
                                                style={{ left: `${s.left}%`, width: `${s.width}%` }}
                                                title={`Berangkat ${formatMinutesWithDay(b.outboundStartMin)}–${formatMinutesWithDay(b.outboundEndMin)}`}
                                              >
                                                {s.isH1 ? `+1 ${origCode}→${destCode}` : `${origCode}→${destCode}`}
                                              </div>
                                            ))}
                                            {turnSlices.map((s, i) => (
                                              <div
                                                key={`t_${i}`}
                                                className="tt-block turnaround"
                                                style={{ left: `${s.left}%`, width: `${s.width}%` }}
                                                title={`Jeda langsir ${b.turnaroundMin} menit`}
                                              />
                                            ))}
                                            {retSlices.map((s, i) => (
                                              <div
                                                key={`r_${i}`}
                                                className="tt-block return"
                                                style={{ left: `${s.left}%`, width: `${s.width}%` }}
                                                title={`Kembali ${formatMinutesWithDay(b.returnStartMin)}–${formatMinutesWithDay(b.returnEndMin)}`}
                                              >
                                                {s.isH1 ? `+1 ${destCode}→${origCode}` : `${destCode}→${origCode}`}
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* Terminus Idle Windows + Editable Per-Slot Timetable Table */}
                              {(() => {
                                const idleWins = getRouteTerminusIdleWindows(
                                  { ...activeSchedRoute, schedule: currentSched, stopStationIds: currentStops },
                                  game.stations
                                ).filter((w) => w.idleMin >= 180);
                                const parseHHMM = (val: string): number | null => {
                                  const [hStr, mStr] = val.split(':');
                                  const hh = Number(hStr);
                                  const mm = Number(mStr);
                                  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
                                  return Math.max(0, Math.min(1435, hh * 60 + mm));
                                };
                                const updateTripTime = (
                                  tripNo: number,
                                  field: 'outboundStartMin' | 'returnStartMin',
                                  hhmmVal: string
                                ) => {
                                  const parsed = parseHHMM(hhmmVal);
                                  if (parsed === null) return;
                                  const baseBlocks = blocks.map((blk) => ({
                                    tripNo: blk.tripNo,
                                    outboundStartMin: blk.outboundStartMin,
                                    returnStartMin: blk.returnStartMin,
                                  }));
                                  const nextBlocks = baseBlocks.map((blk) => {
                                    if (blk.tripNo !== tripNo) return blk;
                                    if (field === 'outboundStartMin') {
                                      return { ...blk, outboundStartMin: parsed };
                                    }
                                    const outEnd = blk.outboundStartMin + oneWayMin;
                                    const normalizedRet =
                                      parsed < outEnd && parsed + 1440 - outEnd >= 15 ? parsed + 1440 : parsed;
                                    return { ...blk, returnStartMin: normalizedRet };
                                  });
                                  setDraftSched({
                                    ...currentSched,
                                    firstDepartureMin: nextBlocks[0]?.outboundStartMin ?? currentSched.firstDepartureMin,
                                    returnDepartureMin: nextBlocks[0]?.returnStartMin ?? currentSched.returnDepartureMin,
                                    customTripBlocks: nextBlocks,
                                  });
                                };
                                return (
                                  <>
                                    {(idleWins.length > 0 || currentSched.customTripBlocks) && (
                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                                          {idleWins.map((w) => (
                                            <span
                                              key={w.stationId}
                                              className="badge-tag mono"
                                              style={{
                                                background: 'rgba(15,118,110,0.1)',
                                                color: '#0f766e',
                                                border: '1px solid rgba(15,118,110,0.4)',
                                                fontSize: 9,
                                              }}
                                            >
                                              Idle {w.stationId}: {Math.floor(w.idleMin / 60)}j {w.idleMin % 60}m ({w.rangeHHMM})
                                            </span>
                                          ))}
                                        </div>
                                        {currentSched.customTripBlocks && (
                                          <button
                                            type="button"
                                            className="game-btn"
                                            style={{ padding: '2px 7px', fontSize: 9 }}
                                            onClick={() =>
                                              setDraftSched({
                                                ...currentSched,
                                                customTripBlocks: undefined,
                                              })
                                            }
                                          >
                                            Reset Headway
                                          </button>
                                        )}
                                      </div>
                                    )}
                                    <table className="tt-table mono">
                                      <thead>
                                        <tr>
                                          <th>Trip</th>
                                          <th>Brkt {origCode}</th>
                                          <th>Tiba {destCode}</th>
                                          <th>Brkt {destCode}</th>
                                          <th>Tiba {origCode}</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {blocks.map((b) => (
                                          <tr key={b.tripNo}>
                                            <td>#{b.tripNo}</td>
                                            <td>
                                              <input
                                                type="time"
                                                className="mono"
                                                aria-label={`Brkt ${origCode} #${b.tripNo}`}
                                                value={formatMinutesHHMM(b.outboundStartMin)}
                                                onChange={(e) =>
                                                  updateTripTime(b.tripNo, 'outboundStartMin', e.target.value)
                                                }
                                                style={{
                                                  width: 72,
                                                  padding: '2px 3px',
                                                  fontSize: 10,
                                                  fontWeight: 800,
                                                  color: 'var(--cobalt)',
                                                  border: '1px solid var(--rule-soft)',
                                                  background: 'var(--surface)',
                                                }}
                                              />
                                            </td>
                                            <td style={b.outboundEndMin >= 1440 ? { color: 'var(--cobalt)', fontWeight: 700 } : undefined}>
                                              {formatMinutesWithDay(b.outboundEndMin)}
                                            </td>
                                            <td>
                                              <input
                                                type="time"
                                                className="mono"
                                                aria-label={`Brkt ${destCode} #${b.tripNo}`}
                                                value={formatMinutesHHMM(b.returnStartMin)}
                                                onChange={(e) =>
                                                  updateTripTime(b.tripNo, 'returnStartMin', e.target.value)
                                                }
                                                style={{
                                                  width: 72,
                                                  padding: '2px 3px',
                                                  fontSize: 10,
                                                  fontWeight: 800,
                                                  color: 'var(--vermilion)',
                                                  border: '1px solid var(--rule-soft)',
                                                  background: 'var(--surface)',
                                                }}
                                              />
                                            </td>
                                            <td style={b.returnEndMin >= 1440 ? { color: 'var(--cobalt)', fontWeight: 800 } : undefined}>
                                              {formatMinutesWithDay(b.returnEndMin)}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </>
                                );
                              })()}

                              {/* Engineering Warnings, Overnight Info Notes & Summary */}
                              <div style={{ fontSize: 11, fontWeight: 700, color: gradeColor }}>
                                {analysis.summary}
                              </div>

                              {analysis.infoNotes.length > 0 && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                  {analysis.infoNotes.map((note, idx) => (
                                    <div
                                      key={idx}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        gap: 6,
                                        padding: '6px 8px',
                                        background: 'var(--cobalt-soft)',
                                        border: '1px solid var(--cobalt)',
                                        fontSize: 10.5,
                                        color: 'var(--cobalt)',
                                        fontWeight: 700,
                                        lineHeight: 1.35,
                                      }}
                                    >
                                      <CalendarClock size={13} style={{ flexShrink: 0, marginTop: 1 }} />
                                      <span>{note}</span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {analysis.warnings.length > 0 && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                  {analysis.warnings.map((w, idx) => (
                                    <div
                                      key={idx}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        gap: 6,
                                        padding: '6px 8px',
                                        background: 'var(--vermilion-soft)',
                                        border: '1px solid var(--vermilion)',
                                        fontSize: 10.5,
                                        color: 'var(--vermilion)',
                                        fontWeight: 700,
                                        lineHeight: 1.35,
                                      }}
                                    >
                                      <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 1 }} />
                                      <span>{w}</span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              <button
                                type="button"
                                className={`game-btn primary ${
                                  isStep4 && (schedRedStep === 6 || tutChecks.allMet)
                                    ? 'tutorial-red-box'
                                    : ''
                                }`}
                                disabled={idlePreview?.compatible === false || (isStep4 && !tutChecks.allMet)}
                                onClick={handleSaveSchedule}
                              >
                                <Save size={14} />{' '}
                                {isStep4 && !tutChecks.allMet
                                  ? `Syarat (${tutChecks.completedCount}/3) · Nilai ${analysis.grade}`
                                  : assignmentTarget?.routeId === activeSchedRoute.id
                          ? 'Simpan GAPEKA & Buka Penugasan'
                          : 'Simpan GAPEKA'}
                              </button>
                            </div>
                          </>
                        );
                      })()}
                    </>
                    );
                  })() : (
                    <div className="game-card" style={{ gap: 8 }}>
                      <strong style={{ fontSize: 12.5 }}>Belum ada relasi dipilih</strong>
                      <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                        Buat relasi baru untuk mengatur Jadwal GAPEKA dan Tarif Relasi.
                      </span>
                      <button
                        type="button"
                        className="game-btn primary"
                        style={{ alignSelf: 'flex-start' }}
                        onClick={() => setTab('new')}
                      >
                        <Plus size={14} /> Tambah Relasi
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {tab === 'new' && (
            <div className="route-builder-layout">
              <section className="game-card route-builder-scheme">
                <div className="ops-section-heading">
                  <h2>Rancang Skema Relasi</h2>
                  <span className="ops-chip mono">{selectableEndpointStations.length} stasiun</span>
                </div>
                <div className="route-service-segbar" role="group" aria-label="Jenis layanan relasi">
                  <button
                    type="button"
                    className={`game-btn ${newRouteServiceType === 'passenger' || newRouteServiceType === 'intercity' ? 'primary' : ''}`}
                    aria-pressed={newRouteServiceType === 'passenger' || newRouteServiceType === 'intercity'}
                    onClick={() => {
                      sfx.click();
                      setNewRouteServiceType('passenger');
                    }}
                  >
                    <TrainFront size={12} /> Antarkota
                  </button>
                  <button
                    type="button"
                    className={`game-btn ${newRouteServiceType === 'commuter' ? 'primary is-krl' : ''}`}
                    aria-pressed={newRouteServiceType === 'commuter'}
                    onClick={() => {
                      sfx.click();
                      setNewRouteServiceType('commuter');
                      if (!routeName || routeName.includes('Perdana') || routeName.startsWith('KA ')) {
                        setRouteName('');
                      }
                    }}
                  >
                    <Zap size={12} /> KRL
                    {!isExpansionUnlocked(game, 'commuter_electrification') && (
                      <Lock size={10} aria-label="Perlu R&D" />
                    )}
                  </button>
                  <button
                    type="button"
                    className={`game-btn ${newRouteServiceType === 'freight' ? 'primary is-freight' : ''}`}
                    aria-pressed={newRouteServiceType === 'freight'}
                    onClick={() => {
                      sfx.click();
                      if (!freightExpansionUnlocked) {
                        setActivePanel('research');
                        return;
                      }
                      setNewRouteServiceType('freight');
                      const bench = getFreightMarketBenchmarkRate(
                        freightCommodityId,
                        Math.max(20, candidatePath?.distanceKm ?? 150)
                      );
                      setFreightRatePerTonKm(bench);
                      if (!routeName || routeName.includes('Perdana')) {
                        setRouteName(`KA Kargo ${FREIGHT_COMMODITY_CATALOG[freightCommodityId].shortName}`);
                      }
                    }}
                  >
                    {!freightExpansionUnlocked && <Lock size={10} />}
                    Barang
                  </button>
                </div>
                <div className="route-builder-scroll">
                  {routeDraftAssignTrainId && game.trainsets[routeDraftAssignTrainId] && (
                    <span className="ops-meta">{game.trainsets[routeDraftAssignTrainId].name} · Tugaskan setelah GAPEKA</span>
                  )}
                  <div className="route-builder-stations">
                    <div className={game.tutorialStep === 3 && newRouteRedStep === 1 ? 'tutorial-red-box' : undefined}>
                      <label style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)', display: 'block', marginBottom: 3 }}>
                        ASAL
                      </label>
                      <StationSearchSelect
                        stations={selectableEndpointStations}
                        inlineOptions
                        ariaLabel="Stasiun Asal"
                        value={effectiveFrom}
                        onChange={(sid) => {
                          setFromId(sid);
                          if (game.tutorialStep === 3 && newRouteRedStep === 1) setNewRouteRedStep(2);
                        }}
                        placeholder="Pilih asal..."
                      />
                    </div>
                    <div className={game.tutorialStep === 3 && newRouteRedStep === 2 ? 'tutorial-red-box' : undefined}>
                      <label style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)', display: 'block', marginBottom: 3 }}>
                        TUJUAN
                      </label>
                      <StationSearchSelect
                        stations={selectableEndpointStations}
                        inlineOptions
                        ariaLabel="Stasiun Tujuan"
                        value={effectiveTo}
                        onChange={(sid) => {
                          setToId(sid);
                          if (game.tutorialStep === 3 && newRouteRedStep === 2) setNewRouteRedStep(3);
                        }}
                        placeholder="Pilih tujuan..."
                      />
                    </div>
                  </div>

                  {selectableEndpointStations.length >= 4 && (
                    <div>
                      <label style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)', display: 'block', marginBottom: 3 }}>
                        {isCandidateRoundTrip ? 'VIA LINGKAR' : 'VIA (OPSIONAL)'}
                      </label>
                      <StationSearchSelect
                        stations={selectableEndpointStations.filter(
                          (s) => s.id !== effectiveFrom && s.id !== effectiveTo
                        )}
                        inlineOptions
                        ariaLabel="Via"
                        value={effectiveVia ?? ''}
                        onChange={(sid) => setViaId(sid)}
                        emptyOptionLabel={
                          isCandidateRoundTrip
                            ? 'Pilih stasiun via...'
                            : 'Otomatis'
                        }
                      />
                      {isCandidateRoundTrip && !effectiveVia && (
                        <span className="ops-chip mono" style={{ marginTop: 5 }} data-tone="accent">
                          Lingkar {game.stations[effectiveFrom]?.code} ↻ {game.stations[effectiveTo]?.code} · pilih 1 via
                        </span>
                      )}
                    </div>
                  )}

                  <div className={game.tutorialStep === 3 && newRouteRedStep === 5 ? 'tutorial-red-box' : undefined}>
                    <label style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)' }}>
                      NAMA RELASI
                    </label>
                    <input
                      className="game-input"
                      value={routeName}
                      onChange={(e) => setRouteName(e.target.value)}
                      placeholder={
                        newRouteServiceType === 'commuter'
                          ? `KRL ${game.stations[effectiveFrom]?.code ?? 'BOO'}–${game.stations[effectiveTo]?.code ?? 'JAKK'}`
                          : newRouteServiceType === 'freight'
                            ? 'KA Peti Kemas TPK–SBI'
                            : 'KA Argo Wilis'
                      }
                    />
                  </div>

                  {newRouteServiceType === 'freight' && candidatePath && (
                    <FreightRouteBuilderSection
                      game={game}
                      fromId={effectiveFrom}
                      toId={effectiveTo}
                      distanceKm={candidatePath.distanceKm}
                      commodityId={freightCommodityId}
                      onChangeCommodity={setFreightCommodityId}
                      ratePerTonKm={freightRatePerTonKm}
                      onChangeRatePerTonKm={setFreightRatePerTonKm}
                      linkedContractId={linkedContractId}
                      onChangeLinkedContractId={setLinkedContractId}
                    />
                  )}

                  {candidatePath && candidateEfficiency ? (
                    <div className={`ops-inset ${game.tutorialStep === 3 && newRouteRedStep === 3 ? 'tutorial-red-box' : ''}`}>
                      <div className="ops-line">
                        <span className="ops-chip">
                          {isCandidateRoundTrip
                            ? 'Lingkar'
                            : newRouteServiceType === 'commuter'
                              ? 'Komuter'
                              : candidateEfficiency.corridorTag}
                        </span>
                        <span className="ops-chip mono" data-tone={candidateEfficiency.score >= 80 ? 'positive' : 'accent'}>
                          {candidateEfficiency.grade} · {candidateEfficiency.score}
                        </span>
                      </div>
                      <dl className="route-demand-kpis">
                        <div><dt>Jarak</dt><dd className="mono">{candidatePath.distanceKm} km</dd></div>
                        <div><dt>Tempuh</dt><dd className="mono">{Math.floor(candidateEfficiency.oneWayMin / 60)}j {candidateEfficiency.oneWayMin % 60}m</dd></div>
                        <div><dt>Ganda</dt><dd className="mono">{candidateEfficiency.doubleTrackPct}%</dd></div>
                      </dl>

                      {newRouteServiceType === 'commuter' && (() => {
                        const laaReady = isRouteFullyElectrified(game, candidatePath.segmentIds);
                        const elecQuote = getCorridorElectrificationQuote(game, candidatePath.segmentIds);
                        const krlF = candidateEfficiency.krlFeasibility;
                        return (
                          <div className="krl-new-summary">
                            <div className={`krl-new-laa-row${laaReady ? ' is-ready' : ' is-warn'}`}>
                              <span className="krl-new-laa-label">
                                <Zap size={12} aria-hidden="true" />
                                {laaReady ? 'LAA 1500V Siap' : `${elecQuote.count} Petak Non-LAA`}
                              </span>
                              {laaReady ? (
                                <PriceTag amount={getRecommendedCommuterFare(candidatePath.distanceKm)} tone="price" size="xs" />
                              ) : (
                                <button
                                  type="button"
                                  className="game-btn primary"
                                  style={{ padding: '4px 8px', fontSize: 10 }}
                                  disabled={!elecQuote.canElectrify}
                                  title={elecQuote.reason}
                                  onClick={() => {
                                    sfx.click();
                                    electrifyCorridor(elecQuote.segmentIds);
                                  }}
                                >
                                  <Zap size={11} /> Pasang
                                  <PriceTag amount={elecQuote.totalCost} tone="price" size="xs" />
                                </button>
                              )}
                            </div>

                            {krlF && (
                              <div className="krl-new-kpi-grid mono">
                                <div className="krl-new-kpi-cell">
                                  <span>HEADWAY</span>
                                  <strong>{krlF.targetPeakHeadwayMin}m · {krlF.targetOffPeakHeadwayMin}m</strong>
                                </div>
                                <div className="krl-new-kpi-cell">
                                  <span>ARMADA</span>
                                  <strong>{krlF.recommendedPeakFleet} KA</strong>
                                </div>
                                <div className="krl-new-kpi-cell">
                                  <span>DEPO KRL</span>
                                  <strong>
                                    {krlF.nearestUnlockedKrlDepotName
                                      ? krlF.nearestUnlockedKrlDepotName.replace(/^Depo\s+KRL\s+/i, '')
                                      : 'Terkunci'}
                                  </strong>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Live Idle-Train PP Rest Window Check when creating a route from an idle trainset! */}
                      {routeDraftIdleTrainId &&
                        (() => {
                          const idleInfo = getTrainIdleWindowSummary(game, routeDraftIdleTrainId);
                          const idleFit = computeIdleFitScheduleForTrain(
                            game,
                            routeDraftIdleTrainId,
                            effectiveFrom,
                            effectiveTo,
                            candidateEfficiency.oneWayMin
                          );
                          if (!idleInfo || !idleFit) return null;
                          const requiredPpMin = idleFit.ppDurationMin;
                          const sharesAnchor =
                            idleInfo.anchorStationIds.length === 0 ||
                            idleInfo.anchorStationIds.includes(effectiveFrom) ||
                            idleInfo.anchorStationIds.includes(effectiveTo);
                          const fitsIdle = sharesAnchor && idleFit.fitsCompletely;
                          const diffMin = Math.abs(idleFit.usableMin - requiredPpMin);
                          const fmtHM = (m: number) => `${Math.floor(m / 60)}j ${m % 60}m`;

                          return (
                            <div className="ops-inset">
                              <div className="ops-section-heading">
                                <h3>Rotasi Idle</h3>
                                <span className="ops-chip" data-tone={fitsIdle ? 'positive' : 'warning'}>
                                  {fitsIdle ? `Sisa ${fmtHM(diffMin)}` : !sharesAnchor ? 'Stasiun ujung berbeda' : `Lewat ${fmtHM(diffMin)}`}
                                </span>
                                <button type="button" className="game-btn" aria-label="Lepas konteks Rotasi Idle" onClick={clearRouteDraftFromId}>
                                  <X size={15} />
                                </button>
                              </div>
                              <div className="ops-summary">
                                <strong>{idleInfo.trainLabel}</strong>
                                <span className="mono">{idleFit.windowRangeHHMM} / PP {fmtHM(requiredPpMin)}</span>
                                <span className="mono">{formatMinutesHHMM(idleFit.schedule.firstDepartureMin)} → {formatMinutesWithDay(idleFit.schedule.returnDepartureMin)} / {idleFit.schedule.tripsPerDay}× PP</span>
                              </div>
                              {idleInfo.stationWindows.length > 1 && (
                                <div className="ops-action-row">
                                  {idleInfo.stationWindows.map((window) => (
                                    <button
                                      key={window.stationId}
                                      type="button"
                                      className="game-btn"
                                      aria-pressed={effectiveFrom === window.stationId}
                                      onClick={() => setFromId(window.stationId)}
                                    >
                                      {game.stations[window.stationId]?.code ?? window.stationId} / {fmtHM(window.idleMin)}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                    </div>
                  ) : (
                    <div style={{ fontSize: 11.5, color: 'var(--vermilion)' }}>
                      Jalur tidak terhubung
                    </div>
                  )}

                </div>
                <button
                  type="button"
                  className={`game-btn primary ${
                    game.tutorialStep === 3 && newRouteRedStep === 5 ? 'tutorial-red-box' : ''
                  }`}
                  disabled={
                    !candidatePath ||
                    (newRouteServiceType === 'commuter' && !isRouteFullyElectrified(game, candidatePath.segmentIds))
                  }
                  onClick={handleCreateRoute}
                >
                  {newRouteServiceType === 'commuter' ? <Zap size={14} /> : <Plus size={14} />}{' '}
                  {newRouteServiceType === 'commuter'
                    ? candidatePath && !isRouteFullyElectrified(game, candidatePath.segmentIds)
                      ? 'Pasang LAA Dulu'
                      : 'Buat Relasi KRL'
                    : newRouteServiceType === 'freight'
                      ? 'Buat Relasi Barang'
                      : 'Resmikan Relasi Baru'}
                </button>
              </section>
              <section className="game-card route-builder-demand">
                <h2>
                  <Users size={16} aria-hidden="true" />{' '}
                  {newRouteServiceType === 'freight' ? 'Kontrak Kargo B2B / BUMN' : 'Supply & Demand'}
                </h2>
                <div className="route-builder-scroll">
                  {newRouteServiceType === 'freight' ? (
                    <FreightContractsBoard game={game} />
                  ) : candidatePath ? (() => {
                    const sd = evaluateCorridorSupplyDemand(
                      game,
                      candidatePath.stationIds,
                      candidateStops,
                      newRouteServiceType
                    );
                    const anchors = new Set([effectiveFrom, effectiveVia, effectiveTo]);
                    const ranked = [...sd.stationBreakdown].sort((a, b) =>
                      Number(anchors.has(b.stationId)) - Number(anchors.has(a.stationId)) ||
                      b.dailyDemandPax - a.dailyDemandPax
                    );
                    const visibleStations = showAllSdStations ? sd.stationBreakdown : ranked.slice(0, 4);
                    return (
                      <div className={`route-demand-content ${game.tutorialStep === 3 && newRouteRedStep === 4 ? 'tutorial-red-box' : ''}`}>
                        <div className="ops-line" style={{ marginBottom: 4 }}>
                          <span
                            className="ops-chip"
                            data-tone={
                              sd.isOvercrowdedCorridor || sd.demandStatus === 'deficit'
                                ? 'warning'
                                : sd.demandStatus === 'oversupply'
                                  ? 'accent'
                                  : 'positive'
                            }
                          >
                            {sd.demandStatusLabel}
                          </span>
                          {sd.dailyVariationLabel && (
                            <span className="ops-chip mono">{sd.dailyVariationLabel}</span>
                          )}
                        </div>
                        <dl className="route-demand-kpis">
                          <div className="ops-inset"><dt>Demand / hari</dt><dd className="mono">{sd.dailyDemandPax.toLocaleString('id-ID')}</dd></div>
                          <div className="ops-inset"><dt>Supply / hari</dt><dd className="mono">{sd.existingDailySupplyPax.toLocaleString('id-ID')}</dd></div>
                          <div className="ops-inset"><dt>Belum terlayani</dt><dd className="mono">{sd.unmetDailyDemandPax.toLocaleString('id-ID')}</dd></div>
                        </dl>
                        <DailyDemandChart history={getDailyDemandHistory(game, candidateStops, 'corridor')} />
                        <div className="ops-section-heading">
                          <h3>{showAllSdStations ? 'Semua Pemberhentian' : 'Stasiun Utama'}</h3>
                          {ranked.length > 4 && (
                            <button type="button" className="game-btn" aria-pressed={showAllSdStations} onClick={() => setShowAllSdStations(!showAllSdStations)}>
                              {showAllSdStations ? 'Ringkas' : 'Lihat Semua'}
                            </button>
                          )}
                        </div>
                        <div className="route-demand-table-wrap">
                          <table className="route-demand-table">
                            <thead>
                              <tr><th scope="col">Stasiun</th><th scope="col">Demand</th><th scope="col">Supply</th><th scope="col">Celah</th></tr>
                            </thead>
                            <tbody>
                              {visibleStations.map((station) => (
                                <tr key={station.stationId}>
                                  <th scope="row"><strong className="mono">{station.code}</strong><span>{station.name}</span></th>
                                  <td className="mono">{station.dailyDemandPax.toLocaleString('id-ID')}</td>
                                  <td className="mono">{station.existingSupplyPax.toLocaleString('id-ID')}</td>
                                  <td className="mono" data-gap={station.unmetDemandPax > 0}>{station.unmetDemandPax.toLocaleString('id-ID')}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <details className="ops-inset route-demand-by-class">
                          <summary>Demand / Supply per kelas</summary>
                          <dl className="route-demand-kpis">
                            {(['economy', 'executive', 'luxury'] as const).map((seatClass, index) => (
                              <div key={seatClass}>
                                <dt>{['Ekonomi', 'Eksekutif', 'Luxury'][index]}</dt>
                                <dd className="mono">{sd.dailyDemandByClass[seatClass].toLocaleString('id-ID')} / {sd.existingSupplyByClass[seatClass].toLocaleString('id-ID')}</dd>
                              </div>
                            ))}
                          </dl>
                        </details>
                      </div>
                    );
                  })() : <p className="ops-meta">Hubungkan stasiun asal dan tujuan untuk melihat Demand.</p>}
                </div>
              </section>
              <div className="game-card route-builder-preview">
                <h2><Map size={16} aria-hidden="true" /> Preview Lintasan</h2>
                <RoutePreviewMap
                  game={game}
                  stationIds={candidatePath?.stationIds ?? []}
                  segmentIds={candidatePath?.segmentIds ?? []}
                  stopIds={candidateStops}
                  viaId={effectiveVia}
                />
              </div>
            </div>
          )}

          {tab === 'network' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* Trans-Java -> Banyuwangi Ketapang Expansion Tracker */}
              <div className="game-card highlight" style={{ background: ketapangUnlocked ? 'var(--emerald-soft)' : 'var(--cobalt-soft)', borderColor: ketapangUnlocked ? 'var(--emerald)' : 'var(--cobalt)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: ketapangUnlocked ? 'var(--emerald)' : 'var(--cobalt)' }}>
                    {ketapangUnlocked
                      ? '✓ KORIDOR TRANS-JAWA HINGGA KETAPANG (BWI) TERBUKA!'
                      : 'EKSPEDISI LINTAS JAWA → BANYUWANGI KETAPANG (BWI)'}
                  </div>
                  <span className="mono" style={{ fontSize: 11, fontWeight: 800 }}>
                    {unlockedStations.length}/{allStationsCount} Stasiun
                  </span>
                </div>
                <div className="meter-track" style={{ height: 7 }}>
                  <div
                    className="meter-fill"
                    style={{
                      width: `${Math.round((unlockedStations.length / Math.max(1, allStationsCount)) * 100)}%`,
                      background: ketapangUnlocked ? 'var(--emerald)' : 'var(--cobalt)',
                    }}
                  />
                </div>
                <div className="gapeka-kpi-strip">
                  <div className="gapeka-kpi-cell">
                    <span className="gapeka-kpi-label">ARMADA</span>
                    <strong className="mono" style={{ fontSize: 12 }}>{ownedTrainsCount}</strong>
                  </div>
                  <div className="gapeka-kpi-cell">
                    <span className="gapeka-kpi-label">TRIP</span>
                    <strong className="mono" style={{ fontSize: 12 }}>{game.totalTripsCompleted}</strong>
                  </div>
                  <div className="gapeka-kpi-cell">
                    <span className="gapeka-kpi-label">OTP</span>
                    <strong className="mono" style={{ fontSize: 12, color: game.otpPercent >= 80 ? 'var(--emerald)' : 'var(--amber)' }}>
                      {Math.round(game.otpPercent)}%
                    </strong>
                  </div>
                  <div className="gapeka-kpi-cell">
                    <span className="gapeka-kpi-label">GAPEKA</span>
                    <strong className="mono" style={{ fontSize: 12 }}>{configuredGapekaCount}</strong>
                  </div>
                </div>
              </div>

              {(() => {
                const allBundles = getInterCityCorridorBundles(game)
                  .map((corridor) => ({
                    corridor,
                    evalU: evaluateSegmentUnlock(game, corridor.id),
                  }))
                  .sort((a, b) => {
                    const rank = (c: typeof a.corridor, e: typeof a.evalU) =>
                      e.canUnlock ? 0 : !c.unlocked && e.isConnected ? 1 : !c.unlocked ? 2 : 3;
                    return rank(a.corridor, a.evalU) - rank(b.corridor, b.evalU);
                  });

                const cq = corridorSearch.trim().toLowerCase();
                const filteredBundles = allBundles.filter(({ corridor, evalU }) => {
                  if (corridorFilter === 'ready' && !evalU.canUnlock) return false;
                  if (corridorFilter === 'locked' && corridor.unlocked) return false;
                  if (corridorFilter === 'unlocked' && !corridor.unlocked) return false;
                  if (corridorFilter === 'heritage' && !corridor.isInactive) return false;
                  if (!cq) return true;
                  const stHay = corridor.stationIds
                    .map((sid) => `${sid} ${game.stations[sid]?.code ?? ''} ${game.stations[sid]?.name ?? ''}`)
                    .join(' ');
                  return `${corridor.title} ${evalU.tierLabel} ${stHay}`.toLowerCase().includes(cq);
                });

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div
                      className="game-card"
                      style={{ padding: '7px 9px', gap: 6, background: 'var(--paper)' }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '4px 8px',
                          background: 'var(--surface)',
                          border: '1px solid var(--rule-soft)',
                        }}
                      >
                        <Search size={13} color="var(--muted)" />
                        <input
                          type="text"
                          value={corridorSearch}
                          onChange={(e) => setCorridorSearch(e.target.value)}
                          placeholder="Cari koridor, kota, atau stasiun..."
                          style={{
                            border: 'none',
                            outline: 'none',
                            background: 'transparent',
                            fontSize: 11.5,
                            fontWeight: 600,
                            width: '100%',
                            color: 'var(--ink)',
                          }}
                        />
                        {corridorSearch && (
                          <button
                            type="button"
                            onClick={() => setCorridorSearch('')}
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
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {(
                          [
                            ['all', `Semua (${allBundles.length})`],
                            ['ready', `Siap Buka (${allBundles.filter((x) => x.evalU.canUnlock).length})`],
                            ['locked', `Terkunci (${allBundles.filter((x) => !x.corridor.unlocked).length})`],
                            ['unlocked', `Terbuka (${allBundles.filter((x) => x.corridor.unlocked).length})`],
                            ['heritage', `Heritage (${allBundles.filter((x) => x.corridor.isInactive).length})`],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            className={`game-btn ${corridorFilter === id ? 'primary' : ''}`}
                            style={{ padding: '3px 7px', fontSize: 9.5 }}
                            onClick={() => {
                              sfx.click();
                              setCorridorFilter(id);
                            }}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredBundles.length === 0 ? (
                      <div className="game-card">
                        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                          Tidak ada hasil
                        </div>
                      </div>
                    ) : (
                      filteredBundles.map(({ corridor, evalU }) => {
                        const isExpanded = expandedCorridorId === corridor.id;
                        const isKetapangCorr = corridor.toCityId === 'BWI' || corridor.fromCityId === 'BWI';
                        const firstSingleSeg = corridor.unlocked
                          ? corridor.segmentIds
                              .map((sid) => game.segments[sid])
                              .find((s) => s && !s.isDoubleTrack && s.doubleTrackCost > 0)
                          : undefined;
                        const fromCode = game.stations[corridor.fromCityId]?.code ?? corridor.fromCityId;
                        const toCode = game.stations[corridor.toCityId]?.code ?? corridor.toCityId;

                        return (
                          <div
                            key={corridor.id}
                            className={`game-card ${evalU.canUnlock || isExpanded ? 'highlight' : ''}`}
                            style={{ padding: isExpanded ? undefined : '8px 10px', gap: isExpanded ? 7 : 0 }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 8,
                                cursor: 'pointer',
                              }}
                              onClick={() => {
                                sfx.click();
                                setExpandedCorridorId(isExpanded ? null : corridor.id);
                              }}
                            >
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: 12.5, fontWeight: 800 }}>
                                    {corridor.title}
                                  </span>
                                  <span className="mono" style={{ fontSize: 10, fontWeight: 700, color: 'var(--cobalt)' }}>
                                    {fromCode}↔{toCode}
                                  </span>
                                  {!corridor.unlocked ? (
                                    <span
                                      className="badge-tag"
                                      style={{
                                        background: corridor.isInactive
                                          ? 'var(--amber-soft)'
                                          : isKetapangCorr
                                            ? 'var(--vermilion-soft)'
                                            : 'var(--cobalt-soft)',
                                        color: corridor.isInactive
                                          ? 'var(--amber)'
                                          : isKetapangCorr
                                            ? 'var(--vermilion)'
                                            : 'var(--cobalt)',
                                        border: `1px solid ${
                                          corridor.isInactive
                                            ? 'var(--amber)'
                                            : isKetapangCorr
                                              ? 'var(--vermilion)'
                                              : 'var(--cobalt)'
                                        }`,
                                        fontSize: 8.5,
                                        padding: '1px 5px',
                                      }}
                                    >
                                      {corridor.isInactive && <Sparkles size={9} />} {evalU.tierLabel}
                                    </span>
                                  ) : (
                                    <span
                                      className="badge-tag mono"
                                      style={{
                                        background: 'var(--emerald-soft)',
                                        color: 'var(--emerald)',
                                        border: '1px solid var(--emerald)',
                                        fontSize: 8.5,
                                        padding: '1px 5px',
                                      }}
                                    >
                                      {corridor.isDoubleTrackAll ? '2T AKTIF' : '1T AKTIF'}
                                    </span>
                                  )}
                                </div>
                                <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)', marginTop: 2 }}>
                                  {corridor.totalDistanceKm} km • {corridor.isDoubleTrackAll ? 'Jalur Ganda' : 'Jalur Tunggal'}
                                  {corridor.smallStationIds.length > 0 ? ` • +${corridor.smallStationIds.length} Stasiun` : ''}
                                  {!corridor.unlocked ? ` • ${formatRupiahCompact(corridor.totalUnlockCost)}` : ''}
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                                {!corridor.unlocked && evalU.canUnlock && (
                                  <button
                                    type="button"
                                    className="game-btn primary"
                                    style={{ padding: '4px 8px', fontSize: 10 }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      sfx.click();
                                      unlockSegment(corridor.id);
                                    }}
                                  >
                                    <LockOpen size={11} /> Buka
                                  </button>
                                )}
                                <span style={{ color: 'var(--muted)', display: 'inline-flex', alignItems: 'center' }}>
                                  {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                                </span>
                              </div>
                            </div>

                            {isExpanded && (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid var(--rule-soft)', paddingTop: 7 }}>
                                <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                                  {corridor.stationIds.map((sid) => game.stations[sid]?.name ?? sid).join(' → ')}
                                </div>

                                {!corridor.unlocked && evalU.items.length > 0 && (
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                    {evalU.items.map((item) => (
                                      <span
                                        key={item.label}
                                        className="badge-tag"
                                        style={{
                                          fontSize: 9,
                                          background: item.met ? 'var(--emerald-soft)' : 'var(--paper)',
                                          color: item.met ? 'var(--emerald)' : 'var(--muted)',
                                          border: `1px solid ${item.met ? 'var(--emerald)' : 'var(--rule-soft)'}`,
                                        }}
                                      >
                                        {item.met ? '✓' : '○'} {item.label}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {!corridor.unlocked ? (
                                  <button
                                    type="button"
                                    className={`game-btn ${evalU.canUnlock ? 'primary' : ''}`}
                                    disabled={!evalU.canUnlock}
                                    onClick={() => {
                                      sfx.click();
                                      unlockSegment(corridor.id);
                                    }}
                                  >
                                    <LockOpen size={13} />
                                    {!evalU.isConnected
                                      ? 'Belum Terhubung'
                                      : !evalU.reqsMet
                                        ? 'Syarat Belum Terpenuhi'
                                        : !evalU.hasCash
                                          ? `Kas Kurang (${formatRupiahCompact(corridor.totalUnlockCost)})`
                                          : `${corridor.isInactive ? 'Reaktivasi' : 'Buka Koridor'} (${formatRupiahCompact(corridor.totalUnlockCost)})`}
                                  </button>
                                ) : (
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                                    {firstSingleSeg ? (
                                      <button
                                        type="button"
                                        className="game-btn success"
                                        disabled={game.cash < getDoubleTrackUpgradeCost(game, firstSingleSeg)}
                                        onClick={() => upgradeSegmentDoubleTrack(firstSingleSeg.id)}
                                      >
                                        <TrendingUp size={13} /> Jalur Ganda {firstSingleSeg.fromId}–{firstSingleSeg.toId} (
                                        {formatRupiahCompact(getDoubleTrackUpgradeCost(game, firstSingleSeg))})
                                      </button>
                                    ) : (
                                      <span style={{ fontSize: 10.5, color: 'var(--emerald)', fontWeight: 800 }}>
                                        ✓ Jalur Ganda Aktif
                                      </span>
                                    )}
                                    {(() => {
                                      const laaAll = isRouteFullyElectrified(game, corridor.segmentIds);
                                      if (laaAll) {
                                        return (
                                          <span
                                            className="badge-tag mono"
                                            style={{
                                              background: 'rgba(2, 132, 199, 0.14)',
                                              color: '#0369a1',
                                              fontSize: 9.5,
                                              padding: '2px 7px',
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: 3,
                                            }}
                                          >
                                            <Zap size={10} /> LAA 1500V Aktif
                                          </span>
                                        );
                                      }
                                      const elecQ = getCorridorElectrificationQuote(game, corridor.segmentIds);
                                      return (
                                        <button
                                          type="button"
                                          className="game-btn primary"
                                          style={{ fontSize: 10, padding: '4px 8px' }}
                                          disabled={!elecQ.canElectrify}
                                          title={elecQ.reason}
                                          onClick={() => electrifyCorridor(elecQ.segmentIds)}
                                        >
                                          <Zap size={11} /> Pasang LAA ({elecQ.count} petak · {formatRupiahCompact(elecQ.totalCost)})
                                        </button>
                                      );
                                    })()}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
