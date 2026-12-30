import type { CampaignDirectionId, CampaignGoalId } from '../sim/campaign';
import { getLinkPath, isLinkGoal } from '../sim/javaLink';
import { getSuggestedSharedPair, markTrackAction } from '../sim/trackLoad';
import {
  advanceCampaign,
  chooseDirectionAction,
  collectRecords,
  createLegacyCampaign,
  upgradeCampaign,
  dismissFirstTripReportAction,
  getGoalTrackId,
  getGuideStep,
  markForecastSeen,
  markTrainDetailSeen,
  setGuideOnAction,
  type CampaignEvent,
} from '../sim/campaignGoals';
import { getHomeStationId } from '../sim/homeStations';
import { getNearestNewRegion, getSuggestedRegionPair } from '../sim/newRegion';
import { buyStarterCorridorAction } from '../sim/starterCorridor';
import { formatRupiahCompact } from '../ui/format';
import { describePsoTarget } from '../sim/psoContracts';
import { command, path as findCommuterPath, type Command } from '../sim/commuter';
import { create } from 'zustand';
import { sfx } from '../audio/sfx';
import {
  firstStage,
  type LaunchKind,
  type LaunchStageId,
  type LaunchState,
} from '../ui/menu/journeyStages';
import { dispatchImportantGameNotifications } from '../utils/androidNotifications';
import {
  NO_DEPOT_STATION_IDS,
  migrateDaop1InfrastructureAndDepots,
} from '../sim/facilities';
import {
  INITIAL_PSO_CONTRACTS,
  INITIAL_SEGMENTS,
  INITIAL_STATIONS,
  resolveCanonicalCarriageId,
} from '../sim/javaData';
import { computeConsistMetrics, createDefaultLocalFares } from '../sim/economy';
import {
  POST_TUTORIAL_PRO_HUB_SCENE_ID,
  parseDialogueRichSpans,
  type ChatThreadMessage,
  type DialogueTextSpan,
} from '../sim/tutorialDialogue';
import { executeAiAction, type AiAction } from '../sim/aiActions';
import {
  readClientQuotaState,
  type AdvisorPreference,
  type AiChatHistoryTurn,
} from '../sim/aiGuardrails';
import { requestAiAdvisorReply } from '../sim/aiService';
import {
  formatSimClock,
  acceptPsoContractAction,
  adaptRouteForIdleTrainAction,
  addRouteToTrainsetRosterAction,
  adjustStaffAction,
  advanceTutorialIntroAction,
  applyDiningPresetToTrainsetAction,
  applyOfflineCatchupAsync,
  assignDiningPresetToRouteAction,
  assignTrainsetToRouteAction,
  attachCarriageFromInventoryAction,
  buyFuelAction,
  buyRescueUnitAction,
  buyRollingStockToInventoryAction,
  buyTrainsetAction,
  duplicateTrainsetAction,
  cancelDiningVendorAction,
  cancelPendingTransitionAction,
  changeTrainJourneyAction,
  cheatAddCashAction,
  cheatAdvanceTimeAction,
  cheatRefillAllFuelAction,
  cheatRepairAllTrainsAction,
  cheatUnlockAllNetworkAction,
  completeTutorialInspectAction,
  createDefaultSchedule,
  createDiningPresetAction,
  createNewGame,
  createRouteAction,
  requiresInitialGapeka,
  deleteDiningPresetAction,
  deleteRouteAction,
  deployLocoToStationDepotAction,
  detachCarriageFromTrainsetAction,
  disbandTrainsetToInventoryAction,
  dismissScenarioAction,
  dismissStoryBeatAction,
  dispatchFloodLocoAction,
  dispatchRescueToHazardAction,
  dispatchRescueUnitAction,
  evaluateSegmentUnlock,
  executePendingTransitionNowAction,
  alignRoutesToParallelTracks,
  findPathViaStation,
  findShortestUnlockedPath,
  fulfillResearchComponentAction,
  fundResearchGrantAction,
  type AssignSlotSelection,
  getCorridorBundleForSegment,
  getInterCityCorridorBundles,
  getTempoMultiplier,
  getTrainAssignedRouteIds,
  handleSocialComplaintAction,
  launchKolCampaignAction,
  markSocialPostsReadAction,
  decideConnectionAction,
  type ConnectionOpportunity,
  parkTrainsetForMaintenanceAction,
  payAccidentCompensationAction,
  relocateRescueUnitAction,
  renameRouteAction,
  renameTrainsetAction,
  rerouteRouteViaAction,
  rerouteTrainAroundHazardAction,
  resolveStationBlbPassengersAction,
  DEFAULT_RESCUE_CARRIAGE_SPEC_IDS,
  DEFAULT_RESCUE_LOCO_SPEC_ID,
  getRescueUnitConsist,
  updateFinancialPolicyAction,
  updateRescueUnitAction,
  updateTrainsetAction,
  removeRouteFromTrainsetRosterAction,
  repairBreakdownAction,
  resolveScenarioChoiceAction,
  resyncFleetToGapekaScheduleAction,
  scheduleBulkMaintenanceAction,
  sendToMaintenanceAction,
  ppkaEmergencyReleaseTrainAction,
  setMaintenanceAutoScheduleAction,
  setSalaryAndTrainingAction,
  setTrainsetDiningMenuAction,
  setTrainsetDispatchModeAction,
  shortTurnTrainAction,
  shuntTrainBetweenDepotAndPlatformAction,
  signDiningVendorAction,
  skipTutorialAction,
  swapTrainsetLocoAtTerminusAction,
  swapTrainsetLocoFromInventoryAction,
  switchTrainPlatformTrackAction,
  syncStaffQuotaToNeeds,
  toggleTrainsetDiningItemAction,
  triggerScenarioAction,
  triggerTrackHazardAction,
  unassignDiningPresetFromRouteAction,
  unlockBalaiYasaAction,
  unlockResearchNodeAction,
  unlockSegmentAction,
  applyMarketFaresToRouteAction,
  updateDiningPresetAction,
  updateRouteFaresAction,
  updateRouteLocalFareAction,
  updateRoutePathAction,
  updateRouteScheduleAction,
  getEffectiveKrlDepotCatalog,
  isElectricEmuLoco,
  upgradeBalaiYasaSlotsAction,
  upgradeFuelTankAction,
  upgradeSegmentDoubleTrackAction,
  electrifySegmentAction,
  electrifyCorridorAction,
  isCommuterRoute,
  isDoubleTrackStation,
  isElectricEmuTrain,
  isRouteFullyElectrified,
  upgradeServiceSlotsAction,
  upgradeStationPlatformsAction,
  ensureBalaiYasaMap,
  ensureTrainMaintenanceState,
  evaluateTrainMaintenance,
  getMaintenanceTierSpec,
  getStationMaxPlatformCount,
  getStationPlatformCount,
  repayLoanEarlyAction,
  signGovCoopContractAction,
  stationSupportsDepotStabling,
  applyLiveryToTrainsetsAction,
  applyTrainsetLiveryAction,
  setCompanyLiveryAction,
  deleteCoachBlueprintAction,
  deleteCustomLiveryAction,
  saveCoachBlueprintAction,
  saveCustomLiveryAction,
  takeLoanAction,
  acceptFreightContractAction,
  buildOrUpgradeFreightTerminalAction,
  updateRouteFreightTariffAction,
} from '../sim/engine';
import {
  JABODETABEK_RING_LOCKED_STATION_IDS,
  RESEARCH_NODE_MAP,
  isCarriageUnlockedByResearch,
  isExpansionUnlocked,
  isLocoUnlockedByResearch,
} from '../sim/researchTree';
import {
  deleteCloudSaveSlot,
  downloadSaveSlotFromCloud,
  formatFirebaseAuthError,
  registerCloudWithEmail,
  signInCloudWithEmail,
  signInCloudWithGoogle,
  signOutCloud,
  subscribeCloudAuth,
  syncAllLocalAndCloudSlots,
  uploadSaveSlotToCloud,
  type CloudSlotSummary,
  type CloudUserProfile,
} from '../sim/firebaseCloud';
import { captureAppError, setTelemetryUser, trackGameEvent } from '../utils/telemetry';
import { runSteppedSimulationTick } from '../sim/simWorker';
import { dispatchSimWorkerTick } from '../sim/simWorkerClient';
import {
  clearGameState,
  deleteSaveSlot,
  extractSaveSlotMeta,
  getActiveSaveSlotId,
  listAllSaveSlots,
  loadGameFromSlot,
  saveGameToSlot,
  setActiveSaveSlotId,
  type SaveSlotMeta,
} from '../sim/storage';
import {
  applyMapOverridesToGameState,
  buildCustomTrackSegment,
  clearLocalDraftOverrides,
  cloneMapOverrideBundle,
  computeHaversinePolylineKm,
  createStandaloneDepotNode,
  detachDepotToStandalone,
  getActiveMapOverrides,
  getActiveMapOverridesRev,
  hasAnyMapOverrides,
  loadMapOverridesBackup,
  normalizeMapOverrideBundle,
  repairBrokenRoutesAndTrainsets,
  saveMapOverridesBackup,
  setActiveMapOverrides,
  splitSegmentWithNode,
  transferDepotFacility,
  type CustomIntegratedDepotSpec,
  type CustomStationEmplasemenOverride,
  type MapOverrideBundle,
  type SegmentMapOverride,
  type StationMapOverride,
} from '../sim/mapOverrides';
import { getStationFreightTerminal } from '../sim/freight';
import { invalidateEmplasemenGeometryCaches } from '../game/stationEmplasemen2D';
import { markTickedGame } from './tickedGames';
import {
  rebuildDepotTracksAndWesels,
  resolveStationLayoutConfig,
} from '../game/stationLayoutConfig';
import type {
  ComplaintActionKind,
  InfluencerId,
} from '../sim/netizenTypes';
import type {
  CarriageCustomConfig,
  CoachBlueprint,
  CompanyProfile,
  CustomLivery,
  FinancialPolicySettings,
  FloatingMapEvent,
  FreightCommodityId,
  GameState,
  GovContractSchemeId,
  LiveryStyle,
  LoanProductId,
  JourneyChangeKind,
  MaintenanceFacility,
  MaintenanceKind,
  OfflineCatchupReport,
  RouteFares,
  RouteSchedule,
  SaveSlotId,
  SegmentAccessPolicy,
  ServiceType,
  Station,
  TrackHazardKind,
  TrackSegment,
  TrainDispatchMode,
} from '../sim/types';
import {
  DEFAULT_GAME_SETTINGS,
  loadGameSettings,
  sanitizeGameSettings,
  saveGameSettings,
  type GameSettings,
} from '../sim/gameSettings';

const initialGameSettings = loadGameSettings();
sfx.applyAudioSettings(initialGameSettings);

export type ActivePanel =
  | null
  | 'fleet'
  | 'routes'
  | 'timetable'
  | 'depot'
  | 'staff'
  | 'missions'
  | 'news'
  | 'reputation'
  | 'commuter'
  | 'research'
  | 'saves'
  | 'options'
  | 'guidebook'
  | 'cheat';

export type GuidebookTopic =
  | 'maintenance'
  | 'depo_by'
  | 'platforms'
  | 'rescue'
  | 'ops'
  | 'rd'
  | 'economy'
  | 'krl'
  | 'social';
export type DepotHubTab = 'maintenance' | 'depo' | 'balai_yasa' | 'inventory';

export type RoutePanelTab = 'routes' | 'timetable' | 'new' | 'network';

export type PhoneAppId =
  | 'home'
  | 'guide'
  | 'chat'
  | 'social'
  | 'travelin'
  | 'stations'
  | 'radar'
  | 'taspat'
  | 'demand'
  | 'calc';

export type CameraMode = 'isometric' | 'strategic';
export type MapTheme = 'light' | 'dark';
export type BasemapStyle = 'relief' | 'natgeo' | 'minimal' | 'dark';

export type ToastTone = 'success' | 'info' | 'warning' | 'danger';

export interface ToastNotification {
  id: string;
  title: string;
  message?: string;
  tone: ToastTone;
  createdAtMs: number;
  durationMs: number;
}

export interface ActionLoadingState {
  id: string;
  label: string;
}

export interface AiChatMessage {
  id: string;
  sender: 'player' | 'wibowo' | 'hendra' | 'rania';
  text: string;
  spans: DialogueTextSpan[];
  timeLabel: string;
  actions?: AiAction[];
  source?: 'deepseek' | 'guardrail' | 'offline_fallback';
}

export type TrackEditorTool =
  | 'reshape'
  | 'build_track'
  | 'split_junction'
  | 'add_station'
  | 'signal'
  | 'move_station'
  | 'emplasemen';

export type EmplasemenCanvasMode =
  | 'select'
  | 'place_wesel'
  | 'place_track'
  | 'place_platform'
  | 'place_signal';

export type EmplasemenWeselKindOption =
  | 'auto'
  | 'turnout'
  | 'scissor'
  | 'depot_lead'
  | 'freight_lead';

export interface EmplasemenWeselDraft {
  stationId: string;
  deck: 'ground' | 'upper';
  fromSlot: number;
  fromAlongRatio: number;
  fromLabel: string;
  fromWorld: { x: number; y: number };
}

export interface SelectedEmplasemenItem {
  kind: 'track' | 'platform' | 'wesel' | 'signal' | 'ramp';
  index: number;
  deck: 'ground' | 'upper';
}

import type { TrackBuildMode, TrackBuildSnapping } from '../game/trackBuildGeometry';

export type { TrackBuildMode, TrackBuildSnapping };

export interface TrackEditorDraftBuild {
  fromStationId?: string;
  fromSplit?: {
    segId: string;
    progress01: number;
    geo: { lat: number; lng: number };
  };
  fromFreeGeo?: { lat: number; lng: number };
  fromTangentIso?: { x: number; y: number };
  curvePivotGeo?: { lat: number; lng: number };
  waypoints: Array<[number, number]>;
  isDoubleTrack: boolean;
  isDoubleDoubleTrack: boolean;
  isElectrified: boolean;
  maxSpeedKmh: number;
  grade: 'flat' | 'mountain';
  curveTension: number;
  accessPolicy?: SegmentAccessPolicy;
}

export interface TrackEditorAddStationPreset {
  mode: 'station' | 'depot';
  name: string;
  code: string;
  stationClass: Station['stationClass'];
  hasDepot: boolean;
  depotType: 'intercity' | 'krl' | 'mixed';
  depotSidingCount: number;
  depotHasShed: boolean;
  depotAutoConnect: boolean;
  depotDoubleTrackLead: boolean;
  platformCount: number;
  krlOnly: boolean;
}

export type VduEditorSidePanel = 'none' | 'policy' | 'depo' | 'station';

export interface TrackEditorState {
  active: boolean;
  tool: TrackEditorTool;
  selectedSegmentId: string | null;
  selectedStationId: string | null;
  selectedWaypointIndex: number | null;
  selectedSignalId: string | null;
  highlightRuleId: string | null;
  vduOpen: boolean;
  vduPanel: VduEditorSidePanel;
  activeEmplasemenDeck: 'ground' | 'upper';
  emplasemenCanvasMode: EmplasemenCanvasMode;
  emplasemenShowGrid: boolean;
  emplasemenWeselKind: EmplasemenWeselKindOption;
  emplasemenTrackRole:
    | 'passing_loop'
    | 'mainline'
    | 'dead_end'
    | 'depot_siding'
    | 'freight_siding'
    | 'stabling_siding';
  emplasemenPlatformKind: 'island' | 'side';
  emplasemenSignalKind: 'starter' | 'home' | 'shunt';
  weselDraft: EmplasemenWeselDraft | null;
  selectedEmplasemenItem: SelectedEmplasemenItem | null;
  buildMode: TrackBuildMode;
  buildSnapping: TrackBuildSnapping;
  draftBuild: TrackEditorDraftBuild | null;
  buildDefaults: {
    isDoubleTrack: boolean;
    isDoubleDoubleTrack: boolean;
    isElectrified: boolean;
    maxSpeedKmh: number;
    grade: 'flat' | 'mountain';
    curveTension: number;
    accessPolicy?: SegmentAccessPolicy;
  };
  addStationPreset: TrackEditorAddStationPreset;
  undoStack: MapOverrideBundle[];
  redoStack: MapOverrideBundle[];
  mapOverrideRev: number;
  devWritable: boolean;
  savingToRepo: boolean;
  lastSavedAt: string | null;
  backupUpdatedAt: string | null;
}

/** Lembar misi utama: pilihan koridor, pilihan arah, atau ringkasan chapter yang baru tuntas */
export type CampaignSheet = 'corridor' | 'direction' | 'tracks' | 'forecast' | { chapterDone: number };

interface GameStore {
  game: GameState | null;
  loading: boolean;
  showMainMenu: boolean;
  trackEditor: TrackEditorState;
  activeSaveSlotId: SaveSlotId;
  saveSlots: Record<SaveSlotId, SaveSlotMeta | null>;
  /** Firebase Cloud Auth & Multi-Device 4-Slot Cloud Save state */
  cloudUser: CloudUserProfile | null;
  cloudAuthReady: boolean;
  cloudSlots: Partial<Record<SaveSlotId, CloudSlotSummary>>;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  cloudError: string | null;
  lastCloudSyncMs: number | null;
  actionLoading: ActionLoadingState | null;
  /** Set while a game is being opened. Drives the loading journey. */
  launch: LaunchState | null;
  /** The map has drawn its first frame */
  mapReady: boolean;
  toasts: ToastNotification[];
  activePanel: ActivePanel;
  selectedTrainId: string | null;
  selectedStationId: string | null;
  /** Active station whose waiting-train map bubble popover is currently open */
  stationBubbleStationId: string | null;
  selectedSegmentId: string | null;
  /** Petak yang ditunjuk kartu misi; hanya berlaku selama petak itu yang terpilih */
  focusTrackId: string | null;
  /** Active station ID opened in the full-screen 3D Station Diorama viewer */
  station3DId: string | null;
  /** Kontrak MoU yang suratnya sedang dibaca */
  mouLetterContractId: string | null;
  /** Lembar misi utama yang sedang terbuka */
  campaignSheet: CampaignSheet | null;
  /** Tujuan yang kontrolnya sedang disorot tombol "Tunjukkan" */
  guideSpotlightGoal: CampaignGoalId | null;
  /** Active 3D scene mode: passenger station, Depo Lokomotif, or Balai Yasa */
  scene3DMode: 'station' | 'depo' | 'balai_yasa';
  /** Active Balai Yasa facility ID when scene3DMode === 'balai_yasa' */
  scene3DBalaiYasaId: string | null;
  /** 3D view without any menus around it. Lives only while a 3D scene is open. */
  scene3DCinematic: boolean;
  routeDraftFromId: string | null;
  routeDraftToId: string | null;
  /** Kontrak kargo yang relasinya sedang dibuat */
  routeDraftFreightContractId: string | null;
  routeDraftIdleTrainId: string | null;
  routeDraftAssignTrainId: string | null;
  fleetAssignmentTarget: { trainId: string; routeId: string } | null;
  routeInitialTab: RoutePanelTab | null;
  followTrainId: string | null;
  cameraMode: CameraMode;
  zoomCommand: { dir: 1 | -1; nonce: number } | null;
  mapFocusCommand: { lat: number; lng: number; scale?: number; nonce: number } | null;
  mapTheme: MapTheme;
  basemapStyle: BasemapStyle;
  muted: boolean;
  /** Extra live simulation time multiplier (0 = paused, 1 = normal, 2/5/10/30/60/120 = fast-forward) */
  timeSpeedMultiplier: number;
  floatingEvents: FloatingMapEvent[];
  offlineReport: OfflineCatchupReport | null;
  /** Active Twine dialogue scene override (deep-dive branch or sub-scene within current step) */
  dialogueSceneOverride: string | null;
  /** Active turn index inside the current multi-turn dialogue scene */
  dialogueTurnIndex: number;
  /** Whether player minimized the dialogue card into the compact objective strip */
  dialogueMinimized: boolean;
  /** Active screen/app inside the bottom-left floating smartphone */
  phoneApp: PhoneAppId;
  /** Post-tutorial optional Pro Mechanics Twine dialogue hub (Act 7) */
  postTutorialDialogueSceneId: string | null;
  /** Persistent smartphone group-chat message log across tutorial steps */
  chatHistory: ChatThreadMessage[];
  /** Dedicated AI Advisor thread messages inside SepurChat */
  aiMessages: AiChatMessage[];
  aiLoading: boolean;
  aiSelectedAdvisor: AdvisorPreference;
  aiQuotaUsedToday: number;
  /** Twine outcome passage shown right after player picks a dynamic scenario reply */
  scenarioOutcomeSceneId: string | null;
  /** Optional panel/tab to open after reading a scenario outcome */
  scenarioOutcomeOpenTarget: { panel: ActivePanel; routeTab?: RoutePanelTab | null } | null;
  /** Active Guidebook Utama topic */
  guidebookTopic: GuidebookTopic;
  /** Optional initial tab/selection when opening Fleet or Depot & Balai Yasa hub */
  fleetInitialTab: 'list' | 'inventory' | 'builder' | null;
  fleetInitialBalaiYasaId: string | null;
  fleetInitialTrainId: string | null;
  depotInitialTab: DepotHubTab | null;
  depotInitialTargetId: string | null;
  staffInitialTab: 'finance' | 'bank' | 'policy' | 'staff' | 'dining' | null;

  hydrate: () => Promise<void>;
  beginLaunch: (kind: LaunchKind, title: string) => void;
  advanceLaunch: (stage: LaunchStageId, percent?: number | null) => void;
  setLaunchCovered: () => void;
  endLaunch: () => void;
  setMapReady: (ready: boolean) => void;
  refreshSaveSlots: () => Promise<void>;
  loadSaveSlot: (slotId: SaveSlotId) => Promise<void>;
  saveToSlot: (slotId: SaveSlotId) => Promise<void>;
  deleteSlot: (slotId: SaveSlotId) => Promise<void>;
  returnToMainMenu: () => Promise<void>;
  startNewCompanyInSlot: (slotId: SaveSlotId, profile: CompanyProfile) => Promise<void>;
  startNewCompany: (profile: CompanyProfile) => void;
  resetGame: () => Promise<void>;
  initCloudAuth: () => void;
  loginWithGoogle: () => Promise<boolean>;
  loginWithEmail: (email: string, password: string) => Promise<boolean>;
  registerWithEmail: (email: string, password: string, displayName?: string) => Promise<boolean>;
  logoutCloud: () => Promise<void>;
  syncCloudNow: (silent?: boolean) => Promise<void>;
  uploadSlotToCloud: (slotId: SaveSlotId) => Promise<void>;
  downloadSlotFromCloud: (slotId: SaveSlotId) => Promise<void>;
  clearCloudError: () => void;
  fulfillResearchComponent: (nodeId: string, componentId: string) => void;
  commuterAction: (action: Command) => boolean;
  unlockResearchNode: (nodeId: string) => void;
  fundResearchGrant: () => void;
  tickRealSeconds: (dtRealSec: number) => void;

  setActivePanel: (panel: ActivePanel) => void;
  openGuidebook: (topic?: GuidebookTopic) => void;
  setGuidebookTopic: (topic: GuidebookTopic) => void;
  openFleetAssembly: (balaiYasaId?: string | null) => void;
  openFleetTrainDetail: (trainId: string) => void;
  clearFleetInitialState: () => void;
  openDepotHub: (tab?: DepotHubTab, targetId?: string | null) => void;
  clearDepotInitialState: () => void;
  openDiningHub: () => void;
  openFinanceBankTab: () => void;
  clearStaffInitialState: () => void;
  signDiningVendor: (vendorId: string) => void;
  cancelDiningVendor: (vendorId: string) => void;
  setTrainsetDiningMenu: (trainsetId: string, itemIds: string[]) => void;
  toggleTrainsetDiningItem: (trainsetId: string, itemId: string) => void;
  applyDiningPresetToTrainset: (
    trainsetId: string,
    preset: 'komplit' | 'eksekutif' | 'hemat'
  ) => void;
  createDiningPreset: (payload: { name: string; itemIds: string[] }) => string | null;
  updateDiningPreset: (presetId: string, patch: { name?: string; itemIds?: string[] }) => void;
  deleteDiningPreset: (presetId: string) => void;
  assignDiningPresetToRoute: (presetId: string, routeId: string) => void;
  unassignDiningPresetFromRoute: (routeId: string) => void;
  setSelectedTrainId: (id: string | null) => void;
  setSelectedStationId: (id: string | null) => void;
  setStationBubbleStationId: (id: string | null) => void;
  openStation3DView: (stationId: string) => void;
  openDepo3DView: (stationId: string) => void;
  openBalaiYasa3DView: (balaiYasaId: string) => void;
  closeStation3DView: () => void;
  setScene3DCinematic: (on: boolean) => void;
  openRouteBuilderFromStation: (stationId: string, idleTrainId?: string | null) => void;
  openNewRouteBuilder: (idleTrainId?: string | null) => void;
  openRouteBuilderForAssignment: (trainId: string) => void;
  openFleetForRouteAssignment: (trainId: string, routeId: string) => void;
  clearFleetAssignmentTarget: () => void;
  openCorridorsPanel: () => void;
  openRoutePanelTab: (tab: RoutePanelTab) => void;
  clearRouteDraftFromId: () => void;
  clearRouteInitialTab: () => void;
  /** Pembuat relasi dengan kedua ujung sudah terisi, misalnya dari kontrak */
  openRouteBuilderForPair: (fromId: string, toId: string, freightContractId?: string) => void;
  /** Usulan dipakai sekali saat panel Relasi dibuka */
  clearRoutePairDraft: () => void;
  /** Membuka laci koridor di peta */
  showCorridorOnMap: (segmentId: string) => void;
  /** Memilih petak ini sendiri, supaya laci koridornya menawarkan jalur ganda di petak yang sama */
  showTrackOnMap: (segmentId: string) => void;
  setSelectedSegmentId: (id: string | null) => void;
  setFollowTrainId: (id: string | null) => void;
  setCameraMode: (mode: CameraMode) => void;
  requestZoom: (dir: 1 | -1) => void;
  focusMapLocation: (lat: number, lng: number, scale?: number) => void;
  focusMapForCorridorUnlock: (focusStationId?: string) => void;
  toggleMapTheme: () => void;
  toggleMute: () => void;
  settings: GameSettings;
  updateSettings: (patch: Partial<GameSettings>) => void;
  resetSettings: () => void;
  setTimeSpeedMultiplier: (mult: number) => void;
  dismissOfflineReport: () => void;

  // Player actions
  buyFuel: (liters: number) => void;
  upgradeFuelTank: () => void;
  upgradeServiceSlots: () => void;
  upgradeBalaiYasaSlots: () => void;
  upgradeStationPlatforms: (stationId: string) => void;
  switchTrainPlatformTrack: (trainsetId: string, targetTrackNo: number) => void;
  shuntTrainBetweenDepotAndPlatform: (
    trainsetId: string,
    target: 'depot' | 'station_platform',
    preferredTrackNo?: number
  ) => void;
  shortTurnTrain: (trainsetId: string) => void;
  ppkaEmergencyReleaseTrain: (trainsetId: string) => void;
  unlockBalaiYasa: (balaiYasaId: string) => void;
  setMaintenanceAutoSchedule: (payload: {
    autoSchedulePeriodic?: boolean;
    autoSchedulePa?: boolean;
  }) => void;
  unlockSegment: (segmentId: string) => void;
  upgradeSegmentDoubleTrack: (segmentId: string) => void;
  electrifySegment: (segmentId: string) => void;
  electrifyCorridor: (segmentIds: string[]) => void;
  buyTrainset: (payload: {
    name: string;
    livery?: LiveryStyle;
    customLiveryId?: string | null;
    locoSpecId: string;
    secondaryLocoSpecId?: string | null;
    carriageSpecIds: string[];
    carriageConfigs?: Array<CarriageCustomConfig | null>;
    balaiYasaId?: string;
    krlDepotStationId?: string;
    quantity?: number;
  }) => void;
  duplicateTrainset: (trainsetId: string, quantity?: number) => string | null;
  createRoute: (payload: {
    name: string;
    fromId: string;
    toId: string;
    viaId?: string;
    fares: RouteFares;
    idleTrainId?: string;
    serviceType?: ServiceType;
    commodityId?: FreightCommodityId;
    freightTariffPerTonKm?: number;
    freightContractId?: string | null;
  }) => string | null;
  updateRouteFreightTariff: (routeId: string, ratePerTonKm: number) => void;
  buildOrUpgradeFreightTerminal: (stationId: string) => void;
  acceptFreightContract: (contractId: string) => void;
  updateRouteFares: (routeId: string, fares: RouteFares) => void;
  applyMarketFaresToRoute: (routeId: string) => void;
  updateRouteLocalFare: (routeId: string, segmentId: string, localFare: RouteFares) => void;
  updateRouteSchedule: (
    routeId: string,
    schedule: RouteSchedule,
    stopStationIds?: string[]
  ) => void;
  rerouteRouteVia: (routeId: string, viaId?: string) => void;
  updateRoutePath: (
    routeId: string,
    payload: {
      fromId?: string;
      toId?: string;
      viaStationIds?: string[];
      stopStationIds?: string[];
    }
  ) => boolean;
  assignTrainsetToRoute: (
    trainsetId: string,
    routeId: string | null,
    startEndOrSlot?: 'origin' | 'terminus' | AssignSlotSelection,
    transitionMode?: 'auto' | 'manual',
    manualStopStationId?: string
  ) => void;
  setTrainsetDispatchMode: (
    trainsetId: string,
    dispatchMode: TrainDispatchMode,
    pinnedSlotIds?: string[]
  ) => void;
  addRouteToTrainsetRoster: (
    trainsetId: string,
    routeId: string,
    selectedSlotIds?: string[]
  ) => void;
  adaptRouteForIdleTrain: (trainsetId: string, routeId: string) => void;
  removeRouteFromTrainsetRoster: (trainsetId: string, routeId: string) => void;
  executePendingTransitionNow: (trainsetId: string) => void;
  cancelPendingTransition: (trainsetId: string) => void;
  resyncFleetToGapekaSchedule: (onlyRouteId?: string) => void;
  renameTrainset: (trainsetId: string, newName: string) => void;
  updateTrainset: (
    trainsetId: string,
    payload: {
      name?: string;
      livery?: LiveryStyle;
      customLiveryId?: string | null;
      locoSpecId?: string;
      carriageSpecIds?: string[];
      carriageConfigs?: Array<CarriageCustomConfig | null>;
    }
  ) => void;
  saveCustomLivery: (livery: CustomLivery) => void;
  deleteCustomLivery: (liveryId: string) => void;
  applyTrainsetLivery: (
    trainsetId: string,
    livery: LiveryStyle,
    customLiveryId?: string | null
  ) => void;
  /** Open livery studio; `trainId` is the trainset it was opened for */
  liveryStudio: { trainId: string | null } | null;
  openLiveryStudio: (trainId?: string | null) => void;
  closeLiveryStudio: () => void;
  /** Paints trainsets; null brings back the factory paint */
  applyLiveryToTrainsets: (trainsetIds: readonly string[], customLiveryId: string | null) => void;
  setCompanyLivery: (liveryId: string | null) => void;
  saveCoachBlueprint: (blueprint: CoachBlueprint) => void;
  deleteCoachBlueprint: (blueprintId: string) => void;
  renameRoute: (routeId: string, newName: string) => void;
  deleteRoute: (routeId: string) => void;
  detachCarriageFromTrainset: (trainsetId: string, carriageIndex: number) => void;
  attachCarriageFromInventory: (trainsetId: string, carriageSpecId: string) => void;
  swapTrainsetLocoFromInventory: (trainsetId: string, newLocoSpecId: string) => void;
  disbandTrainsetToInventory: (trainsetId: string) => void;
  buyRollingStockToInventory: (kind: 'loco' | 'carriage', specId: string) => void;
  changeTrainJourney: (trainId: string, kind: JourneyChangeKind, stationId: string, routeId?: string) => void;
  parkTrainsetForMaintenance: (trainId: string, facility: MaintenanceFacility) => void;
  sendToMaintenance: (
    trainsetId: string,
    transitionMode?: 'auto' | 'manual',
    manualStopStationId?: string,
    explicitKind?: MaintenanceKind
  ) => void;
  scheduleBulkMaintenance: (opts?: {
    minUrgency?: 'upcoming' | 'due' | 'overdue';
    includePa?: boolean;
    maxConditionPct?: number;
    trainsetIds?: string[];
  }) => void;
  repairBreakdown: (trainsetId: string) => void;
  buyRescueUnit: (depotStationId: string) => void;
  relocateRescueUnit: (rescueUnitId: string, targetDepotStationId: string) => void;
  dispatchRescueUnit: (trainsetId: string, preferredRescueUnitId?: string) => void;
  decideConnection: (opportunity: ConnectionOpportunity, decision: 'hold' | 'keep') => boolean;
  updateFinancialPolicy: (patch: Partial<FinancialPolicySettings>) => void;
  resolveStationBlbPassengers: (
    trainsetId: string,
    mode: 'transfer' | 'refund_bus',
    targetTrainsetId?: string
  ) => void;
  rerouteTrainAroundHazard: (trainsetId: string) => void;
  dispatchRescueToHazard: (hazardId: string, preferredRescueUnitId?: string) => void;
  updateRescueUnit: (
    rescueUnitId: string,
    patch: {
      name?: string;
      locoSpecId?: string;
      carriageSpecIds?: string[];
      livery?: LiveryStyle;
    }
  ) => void;
  triggerTrackHazard: (kind: TrackHazardKind, segmentId?: string) => void;
  payAccidentCompensation: (accidentId: string) => void;
  deployLocoToStationDepot: (locoSpecId: string, stationId: string) => void;
  swapTrainsetLocoAtTerminus: (trainsetId: string, newLocoSpecId: string) => void;
  dispatchFloodLoco: (trainsetId: string) => void;
  adjustStaff: (role: 'masinis' | 'kondektur' | 'teknisi' | 'stasiun', delta: number) => void;
  setSalaryAndTraining: (salaryMultiplier: number, trainingLevel: number) => void;
  acceptPsoContract: (contractId: string) => void;
  signGovCoopContract: (contractId: string, schemeId: GovContractSchemeId) => void;
  openMouLetter: (contractId: string) => void;
  closeMouLetter: () => void;
  takeLoan: (productId: LoanProductId, principalRp?: number) => void;
  repayLoanEarly: (loanId: string) => void;
  setCampaignSheet: (sheet: CampaignSheet | null) => void;
  /** Sorot kontrol asli untuk tujuan aktif; menekan lagi mematikan sorotan */
  toggleGuideSpotlight: () => void;
  setGuideOn: (guideOn: boolean) => void;
  buyStarterCorridor: (destinationId: string) => void;
  chooseDirection: (direction: CampaignDirectionId) => void;
  dismissFirstTripReport: () => void;
  openTrackList: () => void;
  openHolidayForecast: () => void;
  markTrack: (segmentId: string) => void;
  advanceTutorialIntro: () => void;
  skipTutorial: () => void;
  dismissStoryBeat: () => void;
  openPanelWithRouteTab: (panel: ActivePanel, routeTab?: RoutePanelTab | null) => void;
  setDialogueScene: (sceneId: string | null) => void;
  nextDialogueTurn: (maxTurns: number) => void;
  prevDialogueTurn: () => void;
  setDialogueMinimized: (minimized: boolean) => void;
  setPhoneApp: (app: PhoneAppId) => void;
  openPhoneApp: (app: PhoneAppId) => void;
  openSocialFromReputation: () => void;
  handleSocialComplaint: (
    postId: string,
    action: ComplaintActionKind,
    influencerId?: InfluencerId
  ) => boolean;
  launchKolCampaign: (influencerId: InfluencerId, targetRouteId?: string) => boolean;
  markSocialPostsRead: () => void;
  openPostTutorialDialogue: (sceneId?: string) => void;
  closePostTutorialDialogue: () => void;
  appendChatMessages: (messages: ChatThreadMessage[]) => void;
  sendAiAdvisorMessage: (rawText: string) => Promise<void>;
  setAiSelectedAdvisor: (advisor: AdvisorPreference) => void;
  clearAiMessages: () => void;
  runAiAction: (action: AiAction) => void;
  triggerScenario: (scenarioId: string) => void;
  resolveScenarioChoice: (
    scenarioId: string,
    outcomeSceneId: string,
    openPanel?: ActivePanel,
    routeTab?: RoutePanelTab | null
  ) => void;
  dismissScenario: () => void;
  closeScenarioOutcome: (openPendingPanel?: boolean) => void;
  cheatAddCash: (amountRp: number) => void;
  cheatAdvanceTime: (minutes: number) => void;
  cheatRefillAllFuel: () => void;
  cheatRepairAllTrains: () => void;
  cheatUnlockAllNetwork: () => void;
  pushToast: (toast: {
    title: string;
    message?: string;
    tone?: ToastTone;
    durationMs?: number;
  }) => void;
  dismissToast: (id: string) => void;
  flashActionLoading: (label: string, durationMs?: number) => void;

  // === Track, Station, Depo & Emplasemen Dev Map Editor ===
  toggleTrackEditor: (force?: boolean) => void;
  setTrackEditorTool: (tool: TrackEditorTool) => void;
  selectEditorSegment: (segId: string | null) => void;
  selectEditorStation: (stationId: string | null) => void;
  setSelectedWaypointIndex: (index: number | null) => void;
  setSelectedEditorSignalId: (signalId: string | null) => void;
  setHighlightRuleId: (ruleId: string | null) => void;
  setActiveEmplasemenDeck: (deck: 'ground' | 'upper') => void;
  setEmplasemenCanvasMode: (mode: EmplasemenCanvasMode) => void;
  setEmplasemenShowGrid: (show: boolean) => void;
  setEmplasemenToolOption: (
    patch: Partial<
      Pick<
        TrackEditorState,
        | 'emplasemenWeselKind'
        | 'emplasemenTrackRole'
        | 'emplasemenPlatformKind'
        | 'emplasemenSignalKind'
      >
    >
  ) => void;
  setWeselDraft: (draft: EmplasemenWeselDraft | null) => void;
  setSelectedEmplasemenItem: (item: SelectedEmplasemenItem | null) => void;
  openStationVdu: (stationId?: string, panel?: VduEditorSidePanel) => void;
  closeStationVdu: () => void;
  setVduPanel: (panel: VduEditorSidePanel) => void;
  syncDepotLayoutAndLeadTrack: (
    stationId: string,
    options: {
      depotPatch?: Partial<CustomIntegratedDepotSpec>;
      disableDepot?: boolean;
      depotMainlineMode?: 'auto' | 'single' | 'double';
      syncConnectedSegments?: boolean;
    }
  ) => void;
  pushTrackEditorUndoSnapshot: () => void;
  updateSegmentOverride: (
    segId: string,
    patch: Partial<SegmentMapOverride>,
    pushUndo?: boolean
  ) => void;
  resetSegmentToDefault: (segId: string) => void;
  deleteCustomSegment: (segId: string) => void;
  updateStationOverride: (
    stationId: string,
    patch: Partial<StationMapOverride>,
    pushUndo?: boolean
  ) => void;
  resetStationToDefault: (stationId: string) => void;
  deleteCustomStation: (stationId: string) => void;
  moveStationCoords: (stationId: string, lat: number, lng: number, pushUndo?: boolean) => void;
  updateStationEmplasemenOverride: (
    stationId: string,
    updater: (prev: CustomStationEmplasemenOverride) => CustomStationEmplasemenOverride | null,
    pushUndo?: boolean
  ) => void;
  setAddStationPreset: (patch: Partial<TrackEditorAddStationPreset>) => void;
  updateDraftBuildOptions: (
    patch: Partial<TrackEditorState['buildDefaults']>
  ) => void;
  setTrackBuildMode: (mode: TrackBuildMode) => void;
  toggleTrackBuildSnap: (key: keyof TrackBuildSnapping) => void;
  startDraftTrackFromStation: (
    stationId: string,
    tangentIso?: { x: number; y: number }
  ) => void;
  startDraftTrackFromSegmentSplit: (
    segId: string,
    progress01: number,
    geo: { lat: number; lng: number },
    tangentIso?: { x: number; y: number }
  ) => void;
  startDraftTrackFromPoint: (
    geo: { lat: number; lng: number },
    tangentIso?: { x: number; y: number }
  ) => void;
  setDraftCurvePivot: (geo: { lat: number; lng: number } | null) => void;
  addDraftTrackWaypoint: (geo: { lat: number; lng: number }) => void;
  popDraftTrackWaypoint: () => void;
  commitDraftTrackToStation: (
    toStationId: string,
    overrideWaypoints?: Array<[number, number]>,
    exitTangentIso?: { x: number; y: number }
  ) => void;
  commitDraftTrackToSegmentSplit: (
    toSegId: string,
    progress01: number,
    geo: { lat: number; lng: number },
    overrideWaypoints?: Array<[number, number]>,
    exitTangentIso?: { x: number; y: number }
  ) => void;
  commitDraftTrackToPoint: (
    geo: { lat: number; lng: number },
    overrideWaypoints?: Array<[number, number]>,
    exitTangentIso?: { x: number; y: number }
  ) => void;
  upgradeSegmentWithBuildDefaults: (segId: string) => void;
  cancelDraftTrack: () => void;
  splitSegmentAtPoint: (
    segId: string,
    progress01: number,
    geo: { lat: number; lng: number },
    nodeKind: 'junction' | 'station'
  ) => void;
  addStandaloneStation: (geo: { lat: number; lng: number }) => void;
  addStandaloneDepot: (
    geo: { lat: number; lng: number },
    autoConnectTarget?:
      | { kind: 'station'; stationId: string }
      | { kind: 'segment'; segId: string; progress01: number; geo: { lat: number; lng: number } }
      | null
  ) => void;
  transferDepotToStation: (fromStationId: string, toStationId: string) => void;
  detachDepotToStandaloneAction: (sourceStationId: string) => void;
  startDepotLeadTrackFrom: (stationId: string) => void;
  undoTrackEdit: () => void;
  redoTrackEdit: () => void;
  importMapOverridesJson: (jsonStr: string) => boolean;
  resetAllMapOverrides: () => void;
  restoreMapOverridesBackup: () => boolean;
  saveMapOverridesToRepo: () => Promise<boolean>;
}

let lastAutoSaveMs = 0;
let lastSyncLsSaveMs = 0;
let lastCloudAutoUploadMs = 0;
let pendingPersistState: GameState | null = null;
let pendingPersistTimer: ReturnType<typeof setTimeout> | null = null;
let cloudAuthUnsubscribe: (() => void) | null = null;
let toastSeq = 0;
let actionLoadingTimer: ReturnType<typeof setTimeout> | null = null;
const toastTimers = new Map<string, ReturnType<typeof setTimeout>>();

function runIdleOrNextTick(fn: () => void): void {
  if (typeof window !== 'undefined' && typeof (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback === 'function') {
    (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(fn, { timeout: 1200 });
  } else {
    setTimeout(fn, 0);
  }
}

/**
 * Flush any debounced save immediately (used on pagehide / beforeunload / visibilitychange).
 */
export function flushPendingPersist(): void {
  if (pendingPersistTimer !== null) {
    clearTimeout(pendingPersistTimer);
    pendingPersistTimer = null;
  }
  const latest = pendingPersistState ?? useGameStore.getState().game;
  pendingPersistState = null;
  if (latest && latest.initialized) {
    lastAutoSaveMs = Date.now();
    lastSyncLsSaveMs = lastAutoSaveMs;
    void saveGameToSlot(getActiveSaveSlotId(), latest, true);
  }
}

/**
 * Non-blocking, debounced save scheduler.
 * Prevents synchronous JSON.stringify + localStorage.setItem from stalling click handlers
 * on the main thread while still coalescing interactive actions to IndexedDB within ~650ms.
 */
function persistIfNeeded(state: GameState, force = false): void {
  const now = Date.now();
  const slotId = getActiveSaveSlotId();

  if (force) {
    pendingPersistState = state;
    if (pendingPersistTimer === null) {
      pendingPersistTimer = setTimeout(() => {
        pendingPersistTimer = null;
        const latest = pendingPersistState;
        pendingPersistState = null;
        if (!latest || !latest.initialized) return;
        const flushNow = Date.now();
        lastAutoSaveMs = flushNow;
        const writeLs = flushNow - lastSyncLsSaveMs >= 15_000;
        if (writeLs) lastSyncLsSaveMs = flushNow;
        runIdleOrNextTick(() => {
          void saveGameToSlot(getActiveSaveSlotId(), latest, writeLs);
        });
      }, 650);
    }
  } else {
    const autoSaveIntervalMs = Math.max(
      15_000,
      (useGameStore.getState().settings?.autoSaveIntervalSec ?? 60) * 1000
    );
    if (now - lastAutoSaveMs >= autoSaveIntervalMs && pendingPersistTimer === null) {
      lastAutoSaveMs = now;
      const snapshot = state;
      runIdleOrNextTick(() => {
        void saveGameToSlot(slotId, snapshot, false);
      });
    }
  }

  // Debounced background cloud upload when signed in (every 45s)
  const cloudUid = useGameStore.getState().cloudUser?.uid;
  if (cloudUid && state.initialized && now - lastCloudAutoUploadMs >= 45_000) {
    lastCloudAutoUploadMs = now;
    const snapshot = state;
    runIdleOrNextTick(() => {
      void uploadSaveSlotToCloud(cloudUid, slotId, { ...snapshot, lastSavedRealMs: now })
        .then((summary) => {
          useGameStore.setState((s) => ({
            cloudSlots: { ...s.cloudSlots, [slotId]: summary },
            cloudSyncStatus: 'synced',
            lastCloudSyncMs: Date.now(),
          }));
        })
        .catch(() => undefined);
    });
  }
}

export function migrateLoadedSave(saved: GameState): GameState {
  // Backfill all active Java stations & prune/migrate split segments cleanly
  for (const def of INITIAL_STATIONS) {
    if (!saved.stations[def.id]) {
      saved.stations[def.id] = { ...def };
    } else {
      if (!saved.stations[def.id].stationClass) {
        saved.stations[def.id].stationClass = def.stationClass;
      }
      if (saved.stations[def.id].code !== def.code) {
        saved.stations[def.id].code = def.code;
      }
      // Always sync canonical station coordinates & krlOnly flags so updated track smoothing & JAKK repositioning apply to loaded saves
      saved.stations[def.id].lat = def.lat;
      saved.stations[def.id].lng = def.lng;
      if (def.krlOnly !== undefined) {
        saved.stations[def.id].krlOnly = def.krlOnly;
      }
    }
  }
  if (saved.stations['BD']?.unlocked && saved.stations['CCL']?.unlocked) {
    for (const sid of ['KAC', 'RCK']) {
      if (saved.stations[sid]) saved.stations[sid].unlocked = true;
    }
  }
  migrateDaop1InfrastructureAndDepots(saved);
  const ringUnlocked = isExpansionUnlocked(saved, 'commuter_electrification');

  // Rebuild segments cleanly from INITIAL_SEGMENTS
  const prevSegs = saved.segments ?? {};
  const hadLegacyMriJngUnlocked = Boolean(
    prevSegs['SEG_MRI_JNG']?.unlocked ||
      (saved.stations['GMR']?.unlocked && saved.stations['JNG']?.unlocked)
  );
  if (ringUnlocked || saved.stations['MRI']?.unlocked) {
    if (saved.stations['BKD']) saved.stations['BKD'].unlocked = true;
    if (saved.stations['MTR']) saved.stations['MTR'].unlocked = true;
  }
  const nextSegs: GameState['segments'] = {};
  const forceWaypointSyncIds = new Set(['SEG_MRI_BKD', 'SEG_KPB_AK']);
  for (const def of INITIAL_SEGMENTS) {
    const existing = prevSegs[def.id];
    if (existing) {
      nextSegs[def.id] = {
        ...existing,
        waypoints: forceWaypointSyncIds.has(def.id)
          ? def.waypoints
          : existing.waypoints ?? def.waypoints,
        unlockReq: def.unlockReq,
        unlockCost: existing.unlocked ? existing.unlockCost : def.unlockCost,
      };
    } else {
      const bothEndpointsUnlocked = Boolean(
        saved.stations[def.fromId]?.unlocked && saved.stations[def.toId]?.unlocked
      );
      const legacyMriSplitUnlocked =
        hadLegacyMriJngUnlocked && (def.id === 'SEG_MRI_MTR' || def.id === 'SEG_MTR_JNG');
      const bkdSpurUnlocked =
        def.id === 'SEG_MRI_BKD' && Boolean(ringUnlocked || saved.stations['MRI']?.unlocked);
      const kpbAkUnlocked =
        def.id === 'SEG_KPB_AK' && Boolean(ringUnlocked || (saved.stations['KPB']?.unlocked && saved.stations['AK']?.unlocked));
      nextSegs[def.id] = {
        ...def,
        unlocked: bothEndpointsUnlocked || legacyMriSplitUnlocked || bkdSpurUnlocked || kpbAkUnlocked,
      };
    }
  }
  // Tracks and nodes added by the map keep what the player opened or upgraded on them
  for (const segId of Object.keys(getActiveMapOverrides().newSegments)) {
    if (prevSegs[segId]) nextSegs[segId] = prevSegs[segId];
  }
  saved.segments = nextSegs;

  // Unlock intermediate stations inside already-unlocked inter-city corridors (respecting Jabodetabek Ring lock)
  // Hanya untuk simpanan lama. Di game baru, dua kota yang terhubung lewat jalur lain bukan berarti koridor ini sudah dibeli.
  for (const bundle of saved.company.homeStationId ? [] : getInterCityCorridorBundles(saved)) {
    if (
      saved.stations[bundle.fromCityId]?.unlocked &&
      saved.stations[bundle.toCityId]?.unlocked &&
      !bundle.isInactive
    ) {
      for (const stId of bundle.stationIds) {
        if (!ringUnlocked && JABODETABEK_RING_LOCKED_STATION_IDS.has(stId)) continue;
        if (saved.stations[stId]) saved.stations[stId].unlocked = true;
      }
      for (const segId of bundle.segmentIds) {
        if (saved.segments[segId]) saved.segments[segId].unlocked = true;
      }
    }
  }

  // Apply custom Track Editor map overrides BEFORE route repair so deleted/replaced segments
  // are already resolved and gap-splicing repairs routes onto the real active track graph!
  const withOverrides = applyMapOverridesToGameState(saved, getActiveMapOverrides(), {
    keepProgress: true,
  });
  saved.stations = withOverrides.stations;
  saved.segments = withOverrides.segments;
  const repairedLoaded = repairBrokenRoutesAndTrainsets(saved);
  saved.routes = repairedLoaded.routes;
  saved.trainsets = repairedLoaded.trainsets;
  saved.routes = alignRoutesToParallelTracks(saved);

  for (const r of Object.values(saved.routes)) {
    if (!r.schedule) {
      r.schedule = createDefaultSchedule(r.totalDistanceKm);
    }
    if (!r.localFares) {
      r.localFares = createDefaultLocalFares(saved, r.segmentIds);
    }
  }
  // Rebuild legacy Commuter KRL lines if any saved segment ID was split or removed (e.g. legacy SEG_JAKK_DU / SEG_JAKK_AK)
  if (saved.commuter?.lines?.length) {
    for (const line of saved.commuter.lines) {
      if (line.segments.some((sid) => !saved.segments[sid])) {
        const legacyVia =
          line.config.from === 'JAKK' &&
          line.config.to === 'MRI' &&
          (line.config.via === 'DU' || line.config.via === 'THB' || line.config.via === 'AK')
            ? 'GMR'
            : line.config.via || undefined;
        const commuterPath = findCommuterPath(saved, line.config.from, line.config.to, legacyVia);
        const rebuilt = commuterPath
          ? {
              stationIds: commuterPath.stations,
              segmentIds: commuterPath.segments,
              distanceKm: commuterPath.km,
            }
          : findPathViaStation(saved, line.config.from, legacyVia, line.config.to, 'commuter') ??
          findShortestUnlockedPath(saved, line.config.from, line.config.to, 'commuter') ??
          findShortestUnlockedPath(saved, line.config.from, line.config.to);
        if (rebuilt) {
          line.stations = rebuilt.stationIds;
          line.segments = rebuilt.segmentIds;
          line.km = rebuilt.distanceKm;
          if (legacyVia && legacyVia !== line.config.via) {
            line.config = { ...line.config, via: legacyVia };
          }
          for (const u of line.fleet) {
            if (u.run) u.run = undefined;
          }
        }
      }
    }
  }
  saved.staff = syncStaffQuotaToNeeds(saved);
  for (const psoDef of INITIAL_PSO_CONTRACTS) {
    if (!saved.psoContracts[psoDef.id]) {
      saved.psoContracts[psoDef.id] = { ...psoDef };
    } else {
      if (saved.psoContracts[psoDef.id].upfrontGrant === undefined) {
        saved.psoContracts[psoDef.id].upfrontGrant = psoDef.upfrontGrant;
      }
      if (!saved.psoContracts[psoDef.id].consistOrder && psoDef.consistOrder) {
        saved.psoContracts[psoDef.id].consistOrder = psoDef.consistOrder;
      }
    }
  }
  if (!saved.tutorialStep) saved.tutorialStep = 'done';
  if (!saved.seenStoryBeats) saved.seenStoryBeats = {};
  if (saved.activeStoryBeat === undefined) saved.activeStoryBeat = null;
  if (!saved.rescueUnits || Object.keys(saved.rescueUnits).length === 0) {
    const homeDepot = saved.company.startingHub === 'west' ? 'JNG' : 'SGU';
    saved.rescueUnits = {
      NR_01: {
        id: 'NR_01',
        code: 'NR-01',
        name: 'Kereta Penolong NR-01',
        locoSpecId: DEFAULT_RESCUE_LOCO_SPEC_ID,
        carriageSpecIds: [...DEFAULT_RESCUE_CARRIAGE_SPEC_IDS],
        livery: 'vintage',
        condition: 100,
        fuelLiters: 3200,
        totalKm: 0,
        currentSpeedKmh: 0,
        homeDepotStationId: homeDepot,
        currentStationId: homeDepot,
        status: 'standby',
        targetTrainsetId: null,
        pathStationIds: [],
        pathSegmentIds: [],
        currentPathIndex: 0,
        segmentProgress: 0,
        timerSimSec: 0,
        speedKmh: 80,
        rescuesCompleted: 0,
      },
    };
  } else {
    for (const ru of Object.values(saved.rescueUnits)) {
      const consist = getRescueUnitConsist(ru);
      if (!ru.locoSpecId) ru.locoSpecId = consist.locoSpecId;
      if (!ru.carriageSpecIds || ru.carriageSpecIds.length === 0) {
        ru.carriageSpecIds = [...consist.carriageSpecIds];
      }
      if (!ru.livery) ru.livery = consist.livery;
      if (typeof ru.condition !== 'number') ru.condition = consist.condition;
      if (typeof ru.fuelLiters !== 'number') ru.fuelLiters = consist.fuelLiters;
      if (typeof ru.totalKm !== 'number') ru.totalKm = consist.totalKm;
      if (typeof ru.currentSpeedKmh !== 'number') ru.currentSpeedKmh = consist.currentSpeedKmh;
    }
  }
  // Smooth migration to 3-tier maintenance (Habis Dinas, P1-P12, PA Balai Yasa) without sudden overdue
  if (saved.fuel) {
    if (saved.fuel.balaiYasaSlots === undefined) saved.fuel.balaiYasaSlots = 2;
    if (saved.fuel.balaiYasaSlotLevel === undefined) saved.fuel.balaiYasaSlotLevel = 1;
    if (saved.fuel.autoSchedulePeriodic === undefined) saved.fuel.autoSchedulePeriodic = false;
    if (saved.fuel.autoSchedulePa === undefined) saved.fuel.autoSchedulePa = false;
  }
  // Remap consolidated overlapping K1/K3 carriage IDs & merged R&D nodes cleanly for old saves
  for (const ts of Object.values(saved.trainsets ?? {})) {
    if (Array.isArray(ts.carriageSpecIds)) {
      ts.carriageSpecIds = ts.carriageSpecIds.map(resolveCanonicalCarriageId);
    }
  }
  if (saved.depotInventory?.carriages) {
    const mergedCarriages: Record<string, number> = {};
    for (const [cid, qty] of Object.entries(saved.depotInventory.carriages)) {
      if (!qty || qty <= 0) continue;
      const canon = resolveCanonicalCarriageId(cid);
      mergedCarriages[canon] = (mergedCarriages[canon] ?? 0) + qty;
    }
    saved.depotInventory.carriages = mergedCarriages;
  }
  if (saved.research?.unlockedNodeIds) {
    const nodeAlias: Record<string, string> = {
      rd_k1_ss18: 'rd_airplane_window_k1',
      rd_k3_ng_v1: 'rd_k3_newgen',
    };
    saved.research.unlockedNodeIds = Array.from(
      new Set(saved.research.unlockedNodeIds.map((nid) => nodeAlias[nid] ?? nid))
    );
  }
  for (const ts of Object.values(saved.trainsets ?? {})) {
    if (!ts.maintenance) {
      ts.maintenance = ensureTrainMaintenanceState(ts, saved.simTimeSec);
      const evalM = evaluateTrainMaintenance(ts, saved.simTimeSec);
      ts.condition = evalM.derivedConditionCompat;
      ts.wearAlertLevel = 'none';
    }
    if (!ts.stablingLocation) {
      const st = saved.stations[ts.lastStationId];
      if (ts.status === 'running') ts.stablingLocation = 'on_track';
      else if (ts.status === 'maintenance') {
        ts.stablingLocation =
          ts.maintenance?.activeServiceFacility === 'balai_yasa' ? 'balai_yasa' : 'depot';
      } else if (ts.status === 'parked' && stationSupportsDepotStabling(st)) {
        ts.stablingLocation = 'depot';
      } else {
        ts.stablingLocation = 'station_platform';
      }
    }
  }
  for (const st of Object.values(saved.stations ?? {})) {
    if (st.platformCount === undefined) st.platformCount = getStationPlatformCount(st);
    if (st.maxPlatformCount === undefined) st.maxPlatformCount = getStationMaxPlatformCount(st);
    if (NO_DEPOT_STATION_IDS.has(st.id)) {
      st.hasDepot = false;
    } else if (
      st.stationClass === 'besar' ||
      st.id === 'BWI' ||
      st.id === 'THB' ||
      st.id === 'JNG'
    ) {
      st.hasDepot = true;
    }
  }
  if (saved.freightTerminals?.GMR) {
    delete saved.freightTerminals.GMR;
  }
  saved.balaiYasa = ensureBalaiYasaMap(saved);
  if (!saved.campaign) {
    // Tutorial lama lewat SepurChat sudah diganti kartu tujuan; langkahnya dibaca dari keadaan game
    saved.tutorialStep = 'done';
    saved.campaign = createLegacyCampaign(saved, Date.now());
  }
  saved = upgradeCampaign(saved, Date.now());
  return applyMapOverridesToGameState(saved, getActiveMapOverrides(), { keepProgress: true });
}

function isDevEditorEnvironment(devWritable = false): boolean {
  const viteDev =
    typeof import.meta !== 'undefined' &&
    Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
  return Boolean(devWritable || viteDev);
}

/**
 * In Dev Mode (Track Editor), ensures all corridors, stations, and Balai Yasa remain unlocked
 * so editing/splitting/undoing tracks NEVER causes a corridor to suddenly re-lock!
 * Honors explicit user `unlocked: false` overrides in `bundle.segments` if intentionally locked.
 */
function ensureDevNetworkUnlocked(
  game: GameState,
  bundle: MapOverrideBundle,
  forceDevUnlock: boolean
): GameState {
  if (!forceDevUnlock) return game;
  let stationsChanged = false;
  const nextStations: Record<string, Station> = { ...game.stations };
  for (const [id, st] of Object.entries(nextStations)) {
    if (!st.unlocked) {
      nextStations[id] = { ...st, unlocked: true };
      stationsChanged = true;
    }
  }
  let segmentsChanged = false;
  const nextSegments: Record<string, TrackSegment> = { ...game.segments };
  for (const [id, seg] of Object.entries(nextSegments)) {
    if (bundle.segments[id]?.unlocked === false) continue;
    if (!seg.unlocked) {
      nextSegments[id] = { ...seg, unlocked: true };
      segmentsChanged = true;
    }
  }
  let byChanged = false;
  const nextBy = ensureBalaiYasaMap(game);
  for (const id of Object.keys(nextBy)) {
    if (!nextBy[id].unlocked) {
      nextBy[id] = { ...nextBy[id], unlocked: true };
      byChanged = true;
    }
  }
  if (!stationsChanged && !segmentsChanged && !byChanged) return game;
  return {
    ...game,
    stations: stationsChanged ? nextStations : game.stations,
    segments: segmentsChanged ? nextSegments : game.segments,
    balaiYasa: byChanged ? nextBy : game.balaiYasa,
  };
}

function rebuildGameWithMapOverrides(
  game: GameState,
  nextBundle: MapOverrideBundle,
  autoUnlockInDev = false
): GameState {
  const baseStations: Record<string, Station> = {};
  for (const def of INITIAL_STATIONS) {
    const cur = game.stations[def.id];
    baseStations[def.id] = {
      ...def,
      unlocked: autoUnlockInDev ? true : cur ? cur.unlocked : def.unlocked,
    };
  }
  const baseSegments: Record<string, TrackSegment> = {};
  for (const def of INITIAL_SEGMENTS) {
    const cur = game.segments[def.id];
    // Never silently re-lock a restored corridor segment whose endpoints are already unlocked!
    const endpointsUnlocked = Boolean(
      baseStations[def.fromId]?.unlocked && baseStations[def.toId]?.unlocked
    );
    baseSegments[def.id] = {
      ...def,
      unlocked: autoUnlockInDev
        ? true
        : cur
          ? cur.unlocked
          : def.unlocked || endpointsUnlocked,
    };
  }
  for (const segId of Object.keys(nextBundle.newSegments)) {
    if (game.segments[segId]) baseSegments[segId] = game.segments[segId];
  }
  for (const stId of Object.keys(nextBundle.newStations)) {
    if (game.stations[stId]) baseStations[stId] = game.stations[stId];
  }
  const rebuilt = applyMapOverridesToGameState(
    { ...game, stations: baseStations, segments: baseSegments },
    nextBundle
  );
  return ensureDevNetworkUnlocked(
    repairBrokenRoutesAndTrainsets(rebuilt),
    nextBundle,
    autoUnlockInDev
  );
}

function createInitialTrackEditorState(): TrackEditorState {
  return {
    active: false,
    tool: 'reshape',
    selectedSegmentId: null,
    selectedStationId: null,
    selectedWaypointIndex: null,
    selectedSignalId: null,
    highlightRuleId: null,
    vduOpen: false,
    vduPanel: 'none',
    activeEmplasemenDeck: 'ground',
    emplasemenCanvasMode: 'select',
    emplasemenShowGrid: true,
    emplasemenWeselKind: 'auto',
    emplasemenTrackRole: 'passing_loop',
    emplasemenPlatformKind: 'island',
    emplasemenSignalKind: 'starter',
    weselDraft: null,
    selectedEmplasemenItem: null,
    buildMode: 'straight',
    buildSnapping: {
      snapAngle: true,
      snapLength: true,
      snapGeometry: true,
      snapGuidelines: true,
      autoChain: true,
    },
    draftBuild: null,
    buildDefaults: {
      isDoubleTrack: true,
      isDoubleDoubleTrack: false,
      isElectrified: false,
      maxSpeedKmh: 100,
      grade: 'flat',
      curveTension: 0.5,
    },
    addStationPreset: {
      mode: 'station',
      name: '',
      code: '',
      stationClass: 'menengah',
      hasDepot: false,
      depotType: 'mixed',
      depotSidingCount: 4,
      depotHasShed: true,
      depotAutoConnect: true,
      depotDoubleTrackLead: false,
      platformCount: 3,
      krlOnly: false,
    },
    undoStack: [],
    redoStack: [],
    mapOverrideRev: getActiveMapOverridesRev(),
    devWritable: false,
    savingToRepo: false,
    lastSavedAt: getActiveMapOverrides().updatedAt ?? null,
    backupUpdatedAt: loadMapOverridesBackup()?.updatedAt ?? null,
  };
}

export const useGameStore = create<GameStore>((set, get) => ({
  game: null,
  loading: true,
  showMainMenu: true,
  trackEditor: createInitialTrackEditorState(),
  activeSaveSlotId: getActiveSaveSlotId(),
  saveSlots: { slot_1: null, slot_2: null, slot_3: null, slot_4: null },
  cloudUser: null,
  cloudAuthReady: false,
  cloudSlots: {},
  cloudSyncStatus: 'idle',
  cloudError: null,
  lastCloudSyncMs: null,
  actionLoading: null,
  launch: null,
  mapReady: false,
  toasts: [],
  activePanel: null,
  selectedTrainId: null,
  selectedStationId: null,
  stationBubbleStationId: null,
  selectedSegmentId: null,
  focusTrackId: null,
  station3DId: null,
  mouLetterContractId: null,
  campaignSheet: null,
  guideSpotlightGoal: null,
  scene3DCinematic: false,
  scene3DMode: 'station',
  scene3DBalaiYasaId: null,
  routeDraftFromId: null,
  routeDraftIdleTrainId: null,
  routeDraftAssignTrainId: null,
  fleetAssignmentTarget: null,
  routeInitialTab: null,
  routeDraftToId: null,
  routeDraftFreightContractId: null,
  guidebookTopic: 'maintenance',
  fleetInitialTab: null,
  fleetInitialBalaiYasaId: null,
  fleetInitialTrainId: null,
  depotInitialTab: null,
  depotInitialTargetId: null,
  staffInitialTab: null,
  followTrainId: null,
  cameraMode: 'isometric',
  zoomCommand: null,
  mapFocusCommand: null,
  mapTheme: initialGameSettings.mapTheme,
  basemapStyle: initialGameSettings.basemapStyle,
  muted: initialGameSettings.muted,
  settings: initialGameSettings,
  timeSpeedMultiplier: 1,
  floatingEvents: [],
  offlineReport: null,
  dialogueSceneOverride: null,
  dialogueTurnIndex: 0,
  dialogueMinimized: false,
  phoneApp: 'chat',
  postTutorialDialogueSceneId: null,
  chatHistory: [],
  aiMessages: [],
  aiLoading: false,
  aiSelectedAdvisor: 'auto',
  aiQuotaUsedToday: readClientQuotaState().count,
  scenarioOutcomeSceneId: null,
  scenarioOutcomeOpenTarget: null,

  beginLaunch: (kind, title) =>
    set((s) => ({
      launch: {
        kind,
        title,
        stage: firstStage(kind),
        percent: null,
        fromMenu: s.showMainMenu || !s.game,
        covered: false,
        done: false,
      },
    })),
  advanceLaunch: (stage, percent = null) =>
    set((s) => (s.launch ? { launch: { ...s.launch, stage, percent } } : s)),
  setLaunchCovered: () =>
    set((s) => (s.launch && !s.launch.covered ? { launch: { ...s.launch, covered: true } } : s)),
  endLaunch: () => set({ launch: null }),
  setMapReady: (ready) => set((s) => (s.mapReady === ready ? s : { mapReady: ready })),

  hydrate: async () => {
    const slots = await listAllSaveSlots();
    const activeSlot = getActiveSaveSlotId();
    set({
      saveSlots: slots,
      activeSaveSlotId: activeSlot,
      loading: false,
      showMainMenu: true,
    });
    get().initCloudAuth();
  },

  initCloudAuth: () => {
    if (cloudAuthUnsubscribe) return;
    cloudAuthUnsubscribe = subscribeCloudAuth((user) => {
      const prevUid = get().cloudUser?.uid ?? null;
      setTelemetryUser(user?.uid ?? null, user?.email);
      set({
        cloudUser: user,
        cloudAuthReady: true,
        cloudError: null,
        ...(user ? {} : { cloudSlots: {}, cloudSyncStatus: 'idle', lastCloudSyncMs: null }),
      });
      if (user && user.uid !== prevUid) {
        void get().syncCloudNow(true);
      }
    });
  },

  loginWithGoogle: async () => {
    set({ cloudError: null, cloudSyncStatus: 'syncing' });
    try {
      const user = await signInCloudWithGoogle();
      set({ cloudUser: user, cloudAuthReady: true });
      await get().syncCloudNow(false);
      return true;
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      set({ cloudError: msg, cloudSyncStatus: 'error' });
      get().pushToast({ title: 'Login Google Gagal', message: msg, tone: 'warning' });
      return false;
    }
  },

  loginWithEmail: async (email, password) => {
    set({ cloudError: null, cloudSyncStatus: 'syncing' });
    try {
      const user = await signInCloudWithEmail(email, password);
      set({ cloudUser: user, cloudAuthReady: true });
      await get().syncCloudNow(false);
      return true;
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      set({ cloudError: msg, cloudSyncStatus: 'error' });
      get().pushToast({ title: 'Login Gagal', message: msg, tone: 'warning' });
      return false;
    }
  },

  registerWithEmail: async (email, password, displayName) => {
    set({ cloudError: null, cloudSyncStatus: 'syncing' });
    try {
      const user = await registerCloudWithEmail(email, password, displayName);
      set({ cloudUser: user, cloudAuthReady: true });
      await get().syncCloudNow(false);
      return true;
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      set({ cloudError: msg, cloudSyncStatus: 'error' });
      get().pushToast({ title: 'Pendaftaran Gagal', message: msg, tone: 'warning' });
      return false;
    }
  },

  logoutCloud: async () => {
    await signOutCloud();
    set({
      cloudUser: null,
      cloudSlots: {},
      cloudSyncStatus: 'idle',
      cloudError: null,
      lastCloudSyncMs: null,
    });
    get().pushToast({
      title: 'Keluar dari Akun Cloud',
      message: 'Save lokal perangkat ini tetap tersimpan aman.',
      tone: 'info',
    });
  },

  syncCloudNow: async (silent = false) => {
    const uid = get().cloudUser?.uid;
    if (!uid) return;
    set({ cloudSyncStatus: 'syncing', cloudError: null });
    try {
      const report = await syncAllLocalAndCloudSlots(uid);
      const localSlots = await listAllSaveSlots();
      lastCloudAutoUploadMs = Date.now();
      set({
        saveSlots: localSlots,
        cloudSlots: report.cloudSlots,
        cloudSyncStatus: 'synced',
        lastCloudSyncMs: Date.now(),
      });
      trackGameEvent('cloud_sync_completed', {
        uploaded: report.uploaded.length,
        downloaded: report.downloaded.length,
      });
      if (!silent) {
        const up = report.uploaded.length;
        const dn = report.downloaded.length;
        const msg =
          up > 0 || dn > 0
            ? `${dn} slot diunduh dari cloud · ${up} slot diunggah ke cloud.`
            : 'Semua 4 slot penyimpanan sudah sinkron dengan akun Anda.';
        get().pushToast({
          title: 'Cloud Save Tersinkron',
          message: msg,
          tone: 'success',
        });
      }
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      set({ cloudSyncStatus: 'error', cloudError: msg });
      if (!silent) {
        get().pushToast({ title: 'Sinkronisasi Cloud Gagal', message: msg, tone: 'warning' });
      }
    }
  },

  uploadSlotToCloud: async (slotId) => {
    const uid = get().cloudUser?.uid;
    if (!uid) return;
    set({ cloudSyncStatus: 'syncing', cloudError: null });
    try {
      const state =
        get().activeSaveSlotId === slotId && get().game
          ? get().game!
          : await loadGameFromSlot(slotId);
      if (!state || !state.initialized) {
        set({ cloudSyncStatus: 'idle' });
        return;
      }
      const summary = await uploadSaveSlotToCloud(uid, slotId, state);
      lastCloudAutoUploadMs = Date.now();
      set((s) => ({
        cloudSlots: { ...s.cloudSlots, [slotId]: summary },
        cloudSyncStatus: 'synced',
        lastCloudSyncMs: Date.now(),
      }));
      get().pushToast({
        title: `Slot ${slotId.replace('slot_', '')} Diunggah ke Cloud`,
        message: `${summary.meta.companyName} · Hari ${summary.meta.day} siap dimainkan di perangkat lain.`,
        tone: 'success',
      });
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      set({ cloudSyncStatus: 'error', cloudError: msg });
      get().pushToast({ title: 'Gagal Mengunggah Cloud', message: msg, tone: 'warning' });
    }
  },

  downloadSlotFromCloud: async (slotId) => {
    const uid = get().cloudUser?.uid;
    if (!uid) return;
    set({ cloudSyncStatus: 'syncing', cloudError: null });
    try {
      const pulled = await downloadSaveSlotFromCloud(uid, slotId);
      if (!pulled) {
        set({ cloudSyncStatus: 'idle' });
        get().pushToast({
          title: 'Slot Cloud Kosong',
          message: `Belum ada data cloud pada Slot ${slotId.replace('slot_', '')}.`,
          tone: 'info',
        });
        return;
      }
      await saveGameToSlot(slotId, pulled.state, true);
      const localSlots = await listAllSaveSlots();
      set((s) => ({
        saveSlots: localSlots,
        cloudSlots: { ...s.cloudSlots, [slotId]: pulled.summary },
        cloudSyncStatus: 'synced',
        lastCloudSyncMs: Date.now(),
      }));
      get().pushToast({
        title: `Slot ${slotId.replace('slot_', '')} Diunduh dari Cloud`,
        message: `${pulled.summary.meta.companyName} · Hari ${pulled.summary.meta.day} siap dimuat.`,
        tone: 'success',
      });
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      set({ cloudSyncStatus: 'error', cloudError: msg });
      get().pushToast({ title: 'Gagal Mengunduh Cloud', message: msg, tone: 'warning' });
    }
  },

  clearCloudError: () => set({ cloudError: null }),

  refreshSaveSlots: async () => {
    const slots = await listAllSaveSlots();
    set({ saveSlots: slots });
  },

  loadSaveSlot: async (slotId) => {
    const yieldFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (!get().launch) {
      get().beginLaunch('load', get().saveSlots[slotId]?.companyName ?? 'Indonesia Railway Manager');
    }
    try {
      await yieldFrame();
      const raw = await loadGameFromSlot(slotId);
      if (!raw || !raw.initialized) {
        set({ launch: null });
        get().pushToast({
          title: 'Slot Kosong',
          message: 'Belum ada data permainan pada slot ini.',
          tone: 'warning',
        });
        return;
      }
      setActiveSaveSlotId(slotId);
      // Restore slot-embedded Track Editor overrides (if present) so local & cloud slots keep their custom maps!
      let restoredSlotOverrides = false;
      if (hasAnyMapOverrides(raw.embeddedMapOverrides)) {
        const curActive = getActiveMapOverrides();
        if (hasAnyMapOverrides(curActive)) {
          saveMapOverridesBackup(curActive);
        }
        setActiveMapOverrides(raw.embeddedMapOverrides!, true);
        invalidateEmplasemenGeometryCaches();
        restoredSlotOverrides = true;
      }
      get().advanceLaunch('network');
      await yieldFrame();
      const migrated = migrateLoadedSave(raw);

      let lastPct = -1;
      const { state: caughtUp, report } = await applyOfflineCatchupAsync(
        migrated,
        Date.now(),
        (pct) => {
          if (pct !== lastPct) {
            lastPct = pct;
            get().advanceLaunch('offline', pct);
          }
        }
      );

      let state = caughtUp;
      if (caughtUp.gapekaSyncedVersion !== 2) {
        get().advanceLaunch('timetable');
        await yieldFrame();
        state = resyncFleetToGapekaScheduleAction(caughtUp);
      }

      get().advanceLaunch('map');
      await yieldFrame();
      let meta = extractSaveSlotMeta(slotId, state);
      try {
        meta = await saveGameToSlot(slotId, state, true);
      } catch {
        // Non-fatal: keep loaded state playable even if storage quota is temporarily tight
      }
      const hasUrgentChat =
        state.tutorialStep !== 'done' ||
        Boolean(state.activeScenarioId) ||
        Boolean(state.activeStoryBeat);
      sfx.click();
      set((s) => ({
        game: state,
        activeSaveSlotId: slotId,
        saveSlots: { ...s.saveSlots, [slotId]: meta },
        showMainMenu: false,
        activePanel: null,
        launch: s.launch ? { ...s.launch, done: true } : null,
        offlineReport: report,
        dialogueMinimized: !hasUrgentChat,
        phoneApp: hasUrgentChat ? 'chat' : 'home',
        selectedTrainId: null,
        selectedStationId: null,
        selectedSegmentId: null,
        trackEditor: {
          ...s.trackEditor,
          mapOverrideRev: getActiveMapOverridesRev(),
          lastSavedAt: getActiveMapOverrides().updatedAt ?? s.trackEditor.lastSavedAt,
          backupUpdatedAt: loadMapOverridesBackup()?.updatedAt ?? s.trackEditor.backupUpdatedAt,
        },
      }));
      get().pushToast({
        title: `Memuat ${state.company.name}`,
        message: restoredSlotOverrides
          ? `Slot ${slotId.replace('slot_', '')} berhasil dimuat beserta data Track Editor tersimpan.`
          : `Slot ${slotId.replace('slot_', '')} (${state.company.gameMode === 'sandbox' ? 'Sandbox' : 'Career'}) berhasil dimuat.`,
        tone: 'success',
      });
      trackGameEvent('save_loaded', {
        slot: slotId,
        mode: state.company.gameMode ?? 'career',
        day: meta.day,
        fleet_count: meta.fleetCount,
        route_count: meta.routeCount,
      });
    } catch (err) {
      captureAppError(err, 'loadSaveSlot');
      set({ launch: null });
      get().pushToast({
        title: 'Gagal Memuat Penyimpanan',
        message:
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat membaca data slot ini.',
        tone: 'warning',
      });
    }
  },

  saveToSlot: async (slotId) => {
    const { game } = get();
    if (!game) return;
    get().flashActionLoading(`Menyimpan ke Slot ${slotId.replace('slot_', '')}...`, 350);
    const meta = await saveGameToSlot(slotId, game, true);
    sfx.click();
    set((s) => ({
      activeSaveSlotId: slotId,
      saveSlots: { ...s.saveSlots, [slotId]: meta },
    }));
    const uid = get().cloudUser?.uid;
    if (uid) {
      void uploadSaveSlotToCloud(uid, slotId, { ...game, lastSavedRealMs: meta.savedAtMs }, meta)
        .then((summary) => {
          lastCloudAutoUploadMs = Date.now();
          set((s) => ({
            cloudSlots: { ...s.cloudSlots, [slotId]: summary },
            cloudSyncStatus: 'synced',
            lastCloudSyncMs: Date.now(),
          }));
        })
        .catch(() => undefined);
    }
    get().pushToast({
      title: `Tersimpan di Slot ${slotId.replace('slot_', '')}`,
      message: `${meta.companyName} · Hari ${meta.day}${uid ? ' · Cloud tersinkron' : ''}`,
      tone: 'success',
    });
  },

  deleteSlot: async (slotId) => {
    await deleteSaveSlot(slotId);
    const uid = get().cloudUser?.uid;
    if (uid) {
      void deleteCloudSaveSlot(uid, slotId).catch(() => undefined);
    }
    const slots = await listAllSaveSlots();
    const isDeletingCurrent = get().activeSaveSlotId === slotId;
    set((s) => {
      const nextCloud = { ...s.cloudSlots };
      delete nextCloud[slotId];
      return {
        saveSlots: slots,
        cloudSlots: nextCloud,
        game: isDeletingCurrent && s.showMainMenu ? null : s.game,
      };
    });
    get().pushToast({
      title: `Slot ${slotId.replace('slot_', '')} Dihapus`,
      message: 'Slot penyimpanan kini kosong dan siap digunakan.',
      tone: 'info',
    });
  },

  returnToMainMenu: async () => {
    const { game, activeSaveSlotId, cloudUser } = get();
    if (game && game.initialized) {
      const meta = await saveGameToSlot(activeSaveSlotId, game, true);
      set((s) => ({ saveSlots: { ...s.saveSlots, [activeSaveSlotId]: meta } }));
      if (cloudUser?.uid) {
        void uploadSaveSlotToCloud(
          cloudUser.uid,
          activeSaveSlotId,
          { ...game, lastSavedRealMs: meta.savedAtMs },
          meta
        )
          .then((summary) => {
            lastCloudAutoUploadMs = Date.now();
            set((s) => ({
              cloudSlots: { ...s.cloudSlots, [activeSaveSlotId]: summary },
              cloudSyncStatus: 'synced',
              lastCloudSyncMs: Date.now(),
            }));
          })
          .catch(() => undefined);
      }
    }
    const slots = await listAllSaveSlots();
    sfx.click();
    set({
      showMainMenu: true,
      activePanel: null,
      selectedTrainId: null,
      selectedStationId: null,
      selectedSegmentId: null,
      saveSlots: slots,
    });
  },

  startNewCompanyInSlot: async (slotId, profile) => {
    if (!get().launch) get().beginLaunch('new', profile.name);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    let fresh: GameState;
    let meta: SaveSlotMeta;
    try {
      setActiveSaveSlotId(slotId);
      fresh = createNewGame(profile, Date.now());
      get().advanceLaunch('save');
      meta = await saveGameToSlot(slotId, fresh, true);
      get().advanceLaunch('map');
    } catch (err) {
      captureAppError(err, 'startNewCompanyInSlot');
      set({ launch: null });
      get().pushToast({
        title: 'Permainan Baru Gagal Dibuat',
        message: 'Perusahaan belum tersimpan. Coba lagi atau periksa sisa ruang penyimpanan.',
        tone: 'warning',
      });
      return;
    }
    const uid = get().cloudUser?.uid;
    if (uid) {
      void uploadSaveSlotToCloud(uid, slotId, fresh, meta)
        .then((summary) => {
          lastCloudAutoUploadMs = Date.now();
          set((s) => ({
            cloudSlots: { ...s.cloudSlots, [slotId]: summary },
            cloudSyncStatus: 'synced',
            lastCloudSyncMs: Date.now(),
          }));
        })
        .catch(() => undefined);
    }
    sfx.click();
    const isSandbox = profile.gameMode === 'sandbox';
    const stationLabel = fresh.stations[getHomeStationId(fresh)]?.name ?? 'stasiun awalmu';
    set((s) => ({
      game: fresh,
      activeSaveSlotId: slotId,
      saveSlots: { ...s.saveSlots, [slotId]: meta },
      showMainMenu: false,
      launch: s.launch ? { ...s.launch, done: true } : null,
      activePanel: null,
      followTrainId: null,
      selectedTrainId: null,
      selectedStationId: null,
      routeDraftFromId: null,
      cameraMode: 'isometric',
      offlineReport: null,
      dialogueSceneOverride: null,
      dialogueTurnIndex: 0,
      dialogueMinimized: true,
      phoneApp: 'home',
      // Sandbox tidak punya kartu tujuan, jadi pilihan koridor langsung ditawarkan
      campaignSheet: isSandbox ? 'corridor' : null,
      guideSpotlightGoal: null,
      postTutorialDialogueSceneId: null,
      chatHistory: [],
      aiMessages: [],
      aiLoading: false,
      scenarioOutcomeSceneId: null,
      scenarioOutcomeOpenTarget: null,
    }));
    get().pushToast({
      title: `${profile.name} resmi berdiri`,
      message: isSandbox
        ? `Mulai dari ${stationLabel}. Semua riset sudah terbuka.`
        : `Mulai dari ${stationLabel}. Beli koridor pertamamu.`,
      tone: 'success',
    });
    trackGameEvent('game_started', {
      mode: isSandbox ? 'sandbox' : 'career',
      hub: profile.startingHub,
      home: getHomeStationId(fresh),
      tempo: profile.tempoMode,
    });
  },

  startNewCompany: (profile) => {
    void get().startNewCompanyInSlot(get().activeSaveSlotId, profile);
  },

  resetGame: async () => {
    set({ actionLoading: { id: `load_${Date.now()}`, label: 'Mereset data konsesi...' } });
    await clearGameState();
    const slots = await listAllSaveSlots();
    set({
      game: null,
      showMainMenu: true,
      saveSlots: slots,
      actionLoading: null,
      activePanel: null,
      selectedTrainId: null,
      selectedStationId: null,
      selectedSegmentId: null,
      routeDraftFromId: null,
      followTrainId: null,
      floatingEvents: [],
      offlineReport: null,
    });
    get().pushToast({
      title: 'Data Permainan Direset',
      message: 'Silakan pilih mode permainan atau slot baru di Menu Utama.',
      tone: 'info',
    });
  },

  tickRealSeconds: (dtRealSec) => {
    const { game, timeSpeedMultiplier } = get();
    if (!game || !game.initialized || timeSpeedMultiplier <= 0) return;

    const baseGame = game;
    const prevTopNewsId = baseGame.newsLog[0]?.id ?? null;
    const prevTutorialStep = baseGame.tutorialStep;
    const prevScenarioId = baseGame.activeScenarioId;
    const prevSettlementDay = baseGame.lastDailySettlementDay;

    const now = Date.now();
    // Apply tempo multiplier (Easy 4x real-time, Realistic 1x real-time) × user fast-forward multiplier
    const totalDtSimSec = dtRealSec * getTempoMultiplier(baseGame.company.tempoMode) * timeSpeedMultiplier;
    const suppressHeavyAudio = timeSpeedMultiplier >= 10;

    const commitTickResult = (
      curState: GameState,
      allEvents: FloatingMapEvent[],
      cues: string[]
    ) => {
      // Guard against overwriting concurrent player mutations while a Web Worker tick was in flight
      if (get().game !== baseGame) return;

      for (const cue of cues) {
        if (cue === 'coin') sfx.coin();
        else if (cue === 'whistle') {
          const departed = Object.values(curState.trainsets).find(
            (t) => t.status === 'running' && baseGame.trainsets[t.id]?.status !== 'running'
          );
          sfx.playDepartureSemboyanSequence(false, {
            isLocomotive: departed ? !isElectricEmuTrain(departed) : true,
            locoSpecId: departed?.locoSpecId,
          });
        } else if (cue === 'horn') sfx.horn();
        else if (cue === 'alert') {
          const hasBreakdown = Object.values(curState.trainsets).some((t) => t.status === 'breakdown');
          if (hasBreakdown) sfx.playSemboyan39Danger();
          else sfx.alert();
        } else if (cue === 'milestone') sfx.milestone();
      }

      const activeFloaters = get().floatingEvents.filter((e) => now - e.createdAtMs < 3_600);
      const mergedFloaters =
        allEvents.length > 0 ? [...activeFloaters, ...allEvents].slice(-16) : activeFloaters;

      persistIfNeeded(curState, false);
      markTickedGame(curState);
      set({ game: curState, floatingEvents: mergedFloaters });

      // Track daily economy balancing telemetry on day rollover
      if (curState.lastDailySettlementDay > prevSettlementDay) {
        trackGameEvent('daily_economy_snapshot', {
          day: curState.lastDailySettlementDay,
          mode: curState.company.gameMode ?? 'career',
          cash_m: Math.round(curState.cash / 1_000_000),
          fleet_count: Object.keys(curState.trainsets).length,
          route_count: Object.keys(curState.routes).length,
          otp: Math.round(curState.otpPercent),
          reputation: Math.round(curState.reputation),
        });
      }

      // Dispatch native Android / background notifications for important state transitions
      void dispatchImportantGameNotifications(baseGame, curState);

      // Trigger pop-up notifications for newly arrived critical/notable engine events
      const nextTopNews = curState.newsLog[0];
      if (nextTopNews && nextTopNews.id !== prevTopNewsId && timeSpeedMultiplier <= 30) {
        if (nextTopNews.severity === 'alert' || nextTopNews.severity === 'warn' || nextTopNews.severity === 'good') {
          const tone: ToastTone =
            nextTopNews.severity === 'alert'
              ? 'danger'
              : nextTopNews.severity === 'warn'
                ? 'warning'
                : 'success';
          get().pushToast({
            title: nextTopNews.title,
            message: nextTopNews.detail,
            tone,
            durationMs: tone === 'danger' ? 4800 : 3800,
          });
        }
      }
      if (!prevScenarioId && curState.activeScenarioId) {
        get().pushToast({
          title: 'Pesan Penting di SepurChat!',
          message: 'Direksi mengirim skenario operasional baru di ponsel.',
          tone: 'warning',
          durationMs: 4500,
        });
      } else if (prevTutorialStep !== curState.tutorialStep) {
        get().pushToast({
          title:
            curState.tutorialStep === 'done'
              ? 'Tutorial Selesai! Selamat Bertugas'
              : `Lanjut ke Tahap ${curState.tutorialStep}/10`,
          message: 'Cek arahan berikutnya di SepurChat atau kotak panduan merah.',
          tone: 'success',
        });
      }
    };

    const dispatched = dispatchSimWorkerTick(
      {
        revision: 0,
        state: baseGame,
        totalDtSimSec,
        nowRealMs: now,
        emitVisualEvents: !suppressHeavyAudio,
      },
      (res) => {
        if (res.error) {
          captureAppError(new Error(res.error), 'simWorker.tick');
          return;
        }
        commitTickResult(res.state, res.events, res.cues);
      }
    );

    if (!dispatched) {
      const syncRes = runSteppedSimulationTick(
        baseGame,
        totalDtSimSec,
        now,
        !suppressHeavyAudio
      );
      commitTickResult(syncRes.state, syncRes.events, syncRes.cues);
    }
  },

  setActivePanel: (panel) => {
    sfx.click();
    set({
      activePanel: panel,
      ...(panel !== 'routes' ? { routeInitialTab: null, routeDraftAssignTrainId: null } : {}),
      ...(panel !== 'fleet' ? { fleetAssignmentTarget: null } : {}),
    });
  },
  openGuidebook: (topic) => {
    set((s) => ({
      activePanel: 'guidebook',
      guidebookTopic: topic ?? s.guidebookTopic,
      selectedTrainId: null,
      selectedStationId: null,
      selectedSegmentId: null,
    }));
  },
  setGuidebookTopic: (topic) => set({ guidebookTopic: topic }),
  openFleetAssembly: (balaiYasaId = null) => {
    set({
      activePanel: 'fleet',
      fleetInitialTab: 'builder',
      fleetInitialBalaiYasaId: balaiYasaId,
      fleetInitialTrainId: null,
      selectedTrainId: null,
      selectedStationId: null,
      selectedSegmentId: null,
    });
  },
  openFleetTrainDetail: (trainId) => {
    set({
      activePanel: 'fleet',
      fleetInitialTab: 'list',
      fleetInitialBalaiYasaId: null,
      fleetInitialTrainId: trainId,
      selectedTrainId: null,
      selectedStationId: null,
      selectedSegmentId: null,
    });
  },
  clearFleetInitialState: () =>
    set({ fleetInitialTab: null, fleetInitialBalaiYasaId: null, fleetInitialTrainId: null }),
  openDepotHub: (tab = 'maintenance', targetId = null) => {
    set({
      activePanel: 'depot',
      depotInitialTab: tab,
      depotInitialTargetId: targetId,
      selectedTrainId: null,
      selectedStationId: null,
      selectedSegmentId: null,
    });
  },
  clearDepotInitialState: () => set({ depotInitialTab: null, depotInitialTargetId: null }),
  openDiningHub: () => {
    set({
      activePanel: 'staff',
      staffInitialTab: 'dining',
      selectedTrainId: null,
      selectedStationId: null,
      selectedSegmentId: null,
    });
  },
  openFinanceBankTab: () => {
    set({
      activePanel: 'staff',
      staffInitialTab: 'bank',
      selectedTrainId: null,
      selectedStationId: null,
      selectedSegmentId: null,
    });
  },
  clearStaffInitialState: () => set({ staffInitialTab: null }),
  signDiningVendor: (vendorId) => {
    const { game } = get();
    if (!game) return;
    const next = signDiningVendorAction(game, vendorId);
    if (next === game) {
      sfx.alert();
      get().pushToast({
        title: 'Kemitraan Belum Bisa Ditandatangani',
        message: 'Kas tidak mencukupi atau vendor sudah aktif.',
        tone: 'warning',
      });
      return;
    }
    sfx.coin();
    persistIfNeeded(next, true);
    set({ game: next });
    get().pushToast({
      title: 'Kemitraan Restorasi Aktif!',
      message: 'Menu vendor lokal siap dipasang pada gerbong restorasi trainset.',
      tone: 'success',
    });
  },
  cancelDiningVendor: (vendorId) => {
    const { game } = get();
    if (!game) return;
    const next = cancelDiningVendorAction(game, vendorId);
    if (next === game) return;
    sfx.click();
    persistIfNeeded(next, true);
    set({ game: next });
    get().pushToast({
      title: 'Kemitraan Vendor Diakhiri',
      message: 'Menu terkait telah dilepas dan biaya lisensi harian dihentikan.',
      tone: 'info',
    });
  },
  setTrainsetDiningMenu: (trainsetId, itemIds) => {
    const { game } = get();
    if (!game) return;
    const next = setTrainsetDiningMenuAction(game, trainsetId, itemIds);
    if (next === game) return;
    sfx.click();
    persistIfNeeded(next, true);
    set({ game: next });
  },
  toggleTrainsetDiningItem: (trainsetId, itemId) => {
    const { game } = get();
    if (!game) return;
    const next = toggleTrainsetDiningItemAction(game, trainsetId, itemId);
    if (next === game) {
      sfx.alert();
      return;
    }
    sfx.click();
    persistIfNeeded(next, true);
    set({ game: next });
  },
  applyDiningPresetToTrainset: (trainsetId, preset) => {
    const { game } = get();
    if (!game) return;
    const next = applyDiningPresetToTrainsetAction(game, trainsetId, preset);
    if (next === game) return;
    sfx.click();
    persistIfNeeded(next, true);
    set({ game: next });
  },
  createDiningPreset: (payload) => {
    const { game } = get();
    if (!game) return null;
    const prevIds = new Set((game.dining?.presets ?? []).map((p) => p.id));
    const next = createDiningPresetAction(game, payload);
    if (next === game) return null;
    sfx.milestone();
    persistIfNeeded(next, true);
    set({ game: next });
    const created = (next.dining?.presets ?? []).find((p) => !prevIds.has(p.id));
    get().pushToast({
      title: `Paket "${created?.name ?? payload.name}" Dibuat`,
      message: `${created?.itemIds.length ?? payload.itemIds.length} menu siap dialokasikan ke relasi.`,
      tone: 'success',
    });
    return created?.id ?? null;
  },
  updateDiningPreset: (presetId, patch) => {
    const { game } = get();
    if (!game) return;
    const next = updateDiningPresetAction(game, presetId, patch);
    if (next === game) return;
    sfx.click();
    persistIfNeeded(next, true);
    set({ game: next });
  },
  deleteDiningPreset: (presetId) => {
    const { game } = get();
    if (!game) return;
    const next = deleteDiningPresetAction(game, presetId);
    if (next === game) return;
    sfx.click();
    persistIfNeeded(next, true);
    set({ game: next });
    get().pushToast({
      title: 'Paket Menu Dihapus',
      message: 'Relasi terkait otomatis kembali ke Paket Default.',
      tone: 'info',
    });
  },
  assignDiningPresetToRoute: (presetId, routeId) => {
    const { game } = get();
    if (!game) return;
    const next = assignDiningPresetToRouteAction(game, presetId, routeId);
    if (next === game) return;
    const presetName =
      (next.dining?.presets ?? []).find((p) => p.id === presetId)?.name ?? 'Paket Menu';
    const routeName = game.routes[routeId]?.name ?? routeId;
    sfx.milestone();
    persistIfNeeded(next, true);
    set({ game: next });
    get().pushToast({
      title: 'Paket Dialokasikan',
      message: `${presetName} aktif pada ${routeName}.`,
      tone: 'success',
    });
  },
  unassignDiningPresetFromRoute: (routeId) => {
    const { game } = get();
    if (!game) return;
    const next = unassignDiningPresetFromRouteAction(game, routeId);
    if (next === game) return;
    sfx.click();
    persistIfNeeded(next, true);
    set({ game: next });
  },
  setSelectedTrainId: (id) => {
    const { game } = get();
    if (id && game && game.tutorialStep === 7) {
      const next = completeTutorialInspectAction(game);
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ selectedTrainId: id, selectedStationId: null, selectedSegmentId: null, game: next });
      get().pushToast({
        title: 'Inspeksi Kereta Selesai! (+Rp 10 M)',
        message: 'Reputasi +4. Lanjut ke tahap Kontrak PSO.',
        tone: 'success',
      });
      return;
    }
    set({
      selectedTrainId: id,
      ...(id ? { selectedStationId: null, stationBubbleStationId: null, selectedSegmentId: null } : {}),
    });
  },
  setSelectedStationId: (id) => {
    set({
      selectedStationId: id,
      ...(id
        ? {
            selectedTrainId: null,
            stationBubbleStationId: null,
            selectedSegmentId: null,
            followTrainId: null,
          }
        : {}),
    });
  },
  setStationBubbleStationId: (id) => {
    set({
      stationBubbleStationId: id,
      ...(id ? { selectedStationId: null, selectedSegmentId: null } : {}),
    });
  },
  openStation3DView: (stationId) => {
    set({
      station3DId: stationId,
      scene3DMode: 'station',
      scene3DBalaiYasaId: null,
      activePanel: null,
      selectedTrainId: null,
      selectedSegmentId: null,
    });
  },
  openDepo3DView: (stationId) => {
    set({
      station3DId: stationId,
      scene3DMode: 'depo',
      scene3DBalaiYasaId: null,
      activePanel: null,
      selectedTrainId: null,
      selectedSegmentId: null,
    });
  },
  openBalaiYasa3DView: (balaiYasaId) => {
    const curGame = get().game;
    if (!curGame) return;
    const byMap = ensureBalaiYasaMap(curGame);
    const by = byMap[balaiYasaId];
    if (!by) return;
    set({
      station3DId: by.stationId,
      scene3DMode: 'balai_yasa',
      scene3DBalaiYasaId: balaiYasaId,
      activePanel: null,
      selectedTrainId: null,
      selectedSegmentId: null,
    });
  },
  setScene3DCinematic: (on) => set({ scene3DCinematic: on }),
  closeStation3DView: () => {
    set({
      station3DId: null,
      scene3DCinematic: false,
      scene3DMode: 'station',
      scene3DBalaiYasaId: null,
    });
  },
  openRouteBuilderFromStation: (stationId, idleTrainId = null) => {
    set({
      selectedStationId: null,
      selectedSegmentId: null,
      routeDraftFromId: stationId,
      routeDraftIdleTrainId: idleTrainId,
      routeDraftAssignTrainId: null,
      routeInitialTab: 'new',
      activePanel: 'routes',
    });
  },
  openNewRouteBuilder: (idleTrainId = null) => {
    sfx.click();
    set({
      selectedStationId: null,
      selectedSegmentId: null,
      routeDraftFromId: '__NEW__',
      routeDraftIdleTrainId: idleTrainId,
      routeDraftAssignTrainId: null,
      routeInitialTab: 'new',
      activePanel: 'routes',
    });
  },
  openRouteBuilderForAssignment: (trainId) => {
    get().openNewRouteBuilder();
    set({ routeDraftAssignTrainId: trainId });
  },
  openFleetForRouteAssignment: (trainId, routeId) => {
    set({ activePanel: 'fleet', fleetInitialTab: 'list', fleetAssignmentTarget: { trainId, routeId } });
  },
  clearFleetAssignmentTarget: () => set({ fleetAssignmentTarget: null }),
  openCorridorsPanel: () => {
    sfx.click();
    set({
      selectedStationId: null,
      selectedSegmentId: null,
      routeDraftFromId: null,
      routeDraftIdleTrainId: null,
      routeDraftAssignTrainId: null,
      routeInitialTab: 'network',
      activePanel: 'routes',
    });
  },
  openRoutePanelTab: (tab) => {
    sfx.click();
    set({
      selectedStationId: null,
      selectedSegmentId: null,
      routeDraftFromId: null,
      routeDraftIdleTrainId: null,
      routeDraftAssignTrainId: null,
      routeInitialTab: tab,
      activePanel: 'routes',
    });
  },
  clearRouteDraftFromId: () => set({ routeDraftFromId: null, routeDraftIdleTrainId: null, routeDraftAssignTrainId: null }),
  clearRouteInitialTab: () => set({ routeInitialTab: null }),
  openRouteBuilderForPair: (fromId, toId, freightContractId) => {
    get().openRouteBuilderFromStation(fromId);
    set({ routeDraftToId: toId, routeDraftFreightContractId: freightContractId ?? null });
  },
  clearRoutePairDraft: () => set({ routeDraftToId: null, routeDraftFreightContractId: null }),
  showTrackOnMap: (segmentId) => {
    const { game } = get();
    const track = game?.segments[segmentId];
    if (!game || !track) return;
    const [from, to] = [game.stations[track.fromId], game.stations[track.toId]];
    sfx.click();
    set({
      activePanel: null,
      selectedTrainId: null,
      selectedStationId: null,
      followTrainId: null,
      selectedSegmentId: segmentId,
      focusTrackId: segmentId,
      mapFocusCommand: {
        lat: (from.lat + to.lat) / 2,
        lng: (from.lng + to.lng) / 2,
        scale: 2.6,
        nonce: Date.now() + Math.random(),
      },
    });
  },
  showCorridorOnMap: (segmentId) => {
    const { game } = get();
    const corridor = game ? getCorridorBundleForSegment(game, segmentId) : null;
    if (!game || !corridor) return;
    const ends = [game.stations[corridor.fromCityId], game.stations[corridor.toCityId]].filter(Boolean);
    sfx.click();
    set({
      activePanel: null,
      selectedTrainId: null,
      selectedStationId: null,
      followTrainId: null,
      selectedSegmentId: corridor.id,
      focusTrackId: null,
      ...(ends.length > 0
        ? {
            mapFocusCommand: {
              lat: ends.reduce((sum, s) => sum + s.lat, 0) / ends.length,
              lng: ends.reduce((sum, s) => sum + s.lng, 0) / ends.length,
              scale: 1.55,
              nonce: Date.now() + Math.random(),
            },
          }
        : {}),
    });
  },
  setSelectedSegmentId: (id) =>
    set({
      selectedSegmentId: id,
      focusTrackId: null,
      ...(id ? { selectedTrainId: null, selectedStationId: null, followTrainId: null } : {}),
    }),
  setFollowTrainId: (id) => set({ followTrainId: id }),
  requestZoom: (dir) => set({ zoomCommand: { dir, nonce: Date.now() + Math.random() } }),
  focusMapLocation: (lat, lng, scale) =>
    set({
      mapFocusCommand: { lat, lng, scale, nonce: Date.now() + Math.random() },
    }),
  focusMapForCorridorUnlock: (focusStationId) => {
    const { game } = get();
    sfx.click();
    if (!game) {
      set({ activePanel: null });
      return;
    }
    const bundles = getInterCityCorridorBundles(game);
    // 1. Prefer locked bundle directly touching focusStationId (if provided)
    let chosen = focusStationId
      ? bundles.find(
          (b) => !b.unlocked && (b.fromCityId === focusStationId || b.toCityId === focusStationId)
        )
      : undefined;
    // 2. Otherwise pick the first locked corridor that is connected & unlockable now
    if (!chosen) {
      const locked = bundles.filter((b) => !b.unlocked);
      chosen =
        locked.find((b) => evaluateSegmentUnlock(game, b.id).canUnlock) ??
        locked.find((b) => evaluateSegmentUnlock(game, b.id).isConnected) ??
        locked[0];
    }

    if (chosen) {
      const fromSt = game.stations[chosen.fromCityId];
      const toSt = game.stations[chosen.toCityId];
      const lat =
        fromSt && toSt
          ? (fromSt.lat + toSt.lat) * 0.5
          : (fromSt?.lat ?? toSt?.lat ?? -7.0);
      const lng =
        fromSt && toSt
          ? (fromSt.lng + toSt.lng) * 0.5
          : (fromSt?.lng ?? toSt?.lng ?? 109.5);
      set({
        activePanel: null,
        selectedTrainId: null,
        selectedStationId: null,
        followTrainId: null,
        selectedSegmentId: chosen.id,
        mapFocusCommand: { lat, lng, scale: 1.55, nonce: Date.now() + Math.random() },
      });
      get().pushToast({
        title: `Koridor ${chosen.title} Disorot`,
        message: 'Klik jalur putus-putus di peta kapan saja untuk membuka koridor baru.',
        tone: 'info',
        durationMs: 4200,
      });
      return;
    }

    set({ activePanel: null, selectedTrainId: null, selectedStationId: null });
    get().pushToast({
      title: 'Klik Jalur di Peta',
      message: 'Klik garis rel di peta untuk membuka koridor terkunci atau upgrade Jalur Ganda.',
      tone: 'info',
    });
  },
  setCameraMode: (mode) => {
    sfx.click();
    set({ cameraMode: mode });
  },
  toggleMapTheme: () => {
    sfx.click();
    const nextDark = get().mapTheme === 'light';
    const nextTheme = nextDark ? 'dark' : 'light';
    const nextBasemap = nextDark ? 'dark' : 'relief';
    const nextSettings = sanitizeGameSettings({
      ...get().settings,
      mapTheme: nextTheme,
      basemapStyle: nextBasemap,
    });
    saveGameSettings(nextSettings);
    set({ mapTheme: nextTheme, basemapStyle: nextBasemap, settings: nextSettings });
  },
  toggleMute: () => {
    const next = !get().muted;
    const nextSettings = sanitizeGameSettings({ ...get().settings, muted: next });
    sfx.applyAudioSettings(nextSettings);
    saveGameSettings(nextSettings);
    if (!next) sfx.click();
    set({ muted: next, settings: nextSettings });
  },
  updateSettings: (patch) => {
    const merged = sanitizeGameSettings({ ...get().settings, ...patch });
    sfx.applyAudioSettings(merged);
    saveGameSettings(merged);
    set({
      settings: merged,
      mapTheme: merged.mapTheme,
      basemapStyle: merged.basemapStyle,
      muted: merged.muted,
    });
  },
  resetSettings: () => {
    const defaults = { ...DEFAULT_GAME_SETTINGS };
    sfx.applyAudioSettings(defaults);
    saveGameSettings(defaults);
    sfx.click();
    set({
      settings: defaults,
      mapTheme: defaults.mapTheme,
      basemapStyle: defaults.basemapStyle,
      muted: defaults.muted,
    });
  },
  setTimeSpeedMultiplier: (mult) => {
    const clamped = Math.max(0, Math.min(120, mult));
    sfx.click();
    set({ timeSpeedMultiplier: clamped });
  },
  dismissOfflineReport: () => {
    sfx.click();
    set({ offlineReport: null });
  },

  buyFuel: (liters) => {
    const { game } = get();
    if (!game) return;
    const next = buyFuelAction(game, liters);
    if (next !== game) {
      sfx.fuelPump();
      persistIfNeeded(next, true);
      set({ game: next });
      get().flashActionLoading('Mengisi tangki solar depo...', 320);
      const added = Math.round(next.fuel.currentLiters - game.fuel.currentLiters);
      get().pushToast({
        title: 'BBM Solar Depo Diisi',
        message: `+${added.toLocaleString('id-ID')} L solar masuk tangki (${Math.round((next.fuel.currentLiters / Math.max(1, next.fuel.maxCapacityLiters)) * 100)}%).`,
        tone: 'success',
      });
    }
  },
  upgradeFuelTank: () => {
    const { game } = get();
    if (!game) return;
    const next = upgradeFuelTankAction(game);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      get().flashActionLoading('Memperluas tangki solar...', 350);
      get().pushToast({
        title: 'Tangki Solar Diperbesar',
        message: `Kapasitas baru: ${next.fuel.maxCapacityLiters.toLocaleString('id-ID')} L (Level ${next.fuel.tankLevel}/6).`,
        tone: 'success',
      });
    }
  },
  upgradeServiceSlots: () => {
    const { game } = get();
    if (!game) return;
    const next = upgradeServiceSlotsAction(game);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      get().flashActionLoading('Menambah jalur bengkel...', 350);
      get().pushToast({
        title: 'Slot Bengkel Bertambah',
        message: `Bengkel Depo kini mendukung ${next.fuel.serviceSlots} rangkaian sekaligus.`,
        tone: 'success',
      });
    }
  },
  upgradeBalaiYasaSlots: () => {
    const { game } = get();
    if (!game) return;
    const next = upgradeBalaiYasaSlotsAction(game);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      get().flashActionLoading('Memperluas bay Balai Yasa...', 350);
      get().pushToast({
        title: 'Bay Balai Yasa Bertambah',
        message: `Balai Yasa kini mendukung ${next.fuel.balaiYasaSlots ?? 2} overhaul PA sekaligus.`,
        tone: 'success',
      });
    }
  },
  upgradeStationPlatforms: (stationId) => {
    const { game } = get();
    if (!game) return;
    const next = upgradeStationPlatformsAction(game, stationId);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      const st = next.stations[stationId];
      get().pushToast({
        title: 'Peron Stasiun Ditambah',
        message: `${st?.name ?? stationId} kini memiliki ${getStationPlatformCount(st)} jalur peron.`,
        tone: 'success',
      });
    }
  },
  switchTrainPlatformTrack: (trainsetId, targetTrackNo) => {
    const { game } = get();
    if (!game) return;
    const next = switchTrainPlatformTrackAction(game, trainsetId, targetTrackNo);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      const ts = next.trainsets[trainsetId];
      get().pushToast({
        title: `Pindah Jalur → Jalur ${targetTrackNo}`,
        message: `${ts?.name ?? 'Kereta'} kini berada di Peron Jalur ${targetTrackNo}.`,
        tone: 'info',
      });
    }
  },
  shuntTrainBetweenDepotAndPlatform: (trainsetId, target, preferredTrackNo) => {
    const { game } = get();
    if (!game) return;
    const next = shuntTrainBetweenDepotAndPlatformAction(game, trainsetId, target, preferredTrackNo);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      const ts = next.trainsets[trainsetId];
      get().pushToast({
        title: target === 'depot' ? 'Langsir ke Depo' : `Langsir ke Jalur ${ts?.assignedPlatformTrack ?? 1}`,
        message: `${ts?.name ?? 'Kereta'} berhasil dipindah posisi.`,
        tone: 'info',
      });
    }
  },
  shortTurnTrain: (trainsetId) => {
    const { game } = get();
    if (!game) return;
    const next = shortTurnTrainAction(game, trainsetId);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      const ts = next.trainsets[trainsetId];
      get().pushToast({
        title: 'Putar Balik Darurat',
        message: `${ts?.name ?? 'Kereta'} dibalik arahnya untuk mengurai kepadatan koridor.`,
        tone: 'info',
      });
    }
  },
  ppkaEmergencyReleaseTrain: (trainsetId) => {
    const { game } = get();
    if (!game) return;
    const next = ppkaEmergencyReleaseTrainAction(game, trainsetId);
    if (next !== game) {
      sfx.whistle();
      persistIfNeeded(next, true);
      set({ game: next });
      const ts = next.trainsets[trainsetId];
      get().pushToast({
        title: 'Izin PPKA (Semboyan 6)',
        message: `${ts?.name ?? 'Kereta'} dilepas berjalan hati-hati untuk mengurai antrean.`,
        tone: 'success',
      });
    }
  },
  unlockBalaiYasa: (balaiYasaId) => {
    const { game } = get();
    if (!game) return;
    const next = unlockBalaiYasaAction(game, balaiYasaId);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      const by = ensureBalaiYasaMap(next)[balaiYasaId];
      get().flashActionLoading(`Membuka ${by?.name ?? 'Balai Yasa'}...`, 400);
      get().pushToast({
        title: `${by?.name ?? 'Balai Yasa'} Terbuka!`,
        message: 'Aktif untuk perakitan armada baru & overhaul PA (+1 bay Balai Yasa).',
        tone: 'success',
      });
    }
  },
  setMaintenanceAutoSchedule: (payload) => {
    const { game } = get();
    if (!game) return;
    const next = setMaintenanceAutoScheduleAction(game, payload);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
    }
  },
  unlockSegment: (segmentId) => {
    const { game } = get();
    if (!game) return;
    const bundleBefore = getCorridorBundleForSegment(game, segmentId);
    const next = unlockSegmentAction(game, segmentId);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      const label = bundleBefore?.title ?? next.segments[segmentId]?.name ?? segmentId;
      get().flashActionLoading(`Membuka koridor ${label}...`, 420);
      get().pushToast({
        title: bundleBefore?.isInactive ? 'Jalur Heritage Direaktivasi!' : 'Koridor Rel Dibuka!',
        message: `Koridor ${label} kini aktif dan siap dilintasi kereta Anda.`,
        tone: 'success',
      });
    }
  },
  upgradeSegmentDoubleTrack: (segmentId) => {
    const { game } = get();
    if (!game) return;
    const next = upgradeSegmentDoubleTrackAction(game, segmentId);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      const segName = next.segments[segmentId]?.name ?? segmentId;
      get().flashActionLoading(`Membangun Jalur Ganda ${segName}...`, 420);
      get().pushToast({
        title: 'Jalur Ganda (Double Track) Aktif',
        message: `${segName} kini bebas antrean silang.`,
        tone: 'success',
      });
    }
  },
  electrifySegment: (segmentId) => {
    const { game } = get();
    if (!game) return;
    const next = electrifySegmentAction(game, segmentId);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      const segName = next.segments[segmentId]?.name ?? segmentId;
      get().flashActionLoading(`Memasang LAA 1500V DC ${segName}...`, 420);
      get().pushToast({
        title: 'LAA 1500V DC Aktif',
        message: `${segName} kini siap dilayani KRL Commuter.`,
        tone: 'success',
      });
    }
  },
  electrifyCorridor: (segmentIds) => {
    const { game } = get();
    if (!game) return;
    const next = electrifyCorridorAction(game, segmentIds);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      get().flashActionLoading('Memasang LAA 1500V DC koridor...', 420);
      get().pushToast({
        title: 'Elektrifikasi Koridor Rampung',
        message: 'Jalur siap untuk relasi dan armada KRL Commuter.',
        tone: 'success',
      });
    }
  },
  buyTrainset: (payload) => {
    const { game } = get();
    if (!game) return;
    const prevIds = new Set(Object.keys(game.trainsets));
    const next = buyTrainsetAction(game, payload);
    if (next !== game) {
      const createdCount = Math.max(1, Object.keys(next.trainsets).length - prevIds.size);
      sfx.horn();
      persistIfNeeded(next, true);
      set({ game: next });
      get().flashActionLoading(
        createdCount > 1
          ? `Merakit ${createdCount} rangkaian di ${isElectricEmuLoco(payload.locoSpecId) ? 'Depo KRL' : 'Balai Yasa'}...`
          : `Merakit ${payload.name} di ${isElectricEmuLoco(payload.locoSpecId) ? 'Depo KRL' : 'Balai Yasa'}...`,
        420
      );
      get().pushToast({
        title: createdCount > 1 ? `${createdCount} Armada Siap!` : `Armada ${payload.name} Siap!`,
        message:
          createdCount > 1
            ? `${createdCount}× (${payload.locoSpecId} + ${payload.carriageSpecIds.length} kereta) masuk Depo.`
            : `${payload.locoSpecId} + ${payload.carriageSpecIds.length} kereta masuk Depo.`,
        tone: 'success',
      });
    } else {
      const isKrl = isElectricEmuLoco(payload.locoSpecId);
      const locked =
        !isLocoUnlockedByResearch(game, payload.locoSpecId) ||
        payload.carriageSpecIds.some((cid) => !isCarriageUnlockedByResearch(game, cid));
      const metrics = computeConsistMetrics(
        payload.locoSpecId,
        payload.carriageSpecIds,
        payload.carriageSpecIds.some((cid) => cid.startsWith('G') || cid.startsWith('K') && cid.includes('KK')) ? 540 : 300,
        payload.carriageConfigs,
        payload.secondaryLocoSpecId
      );
      const unlockedKrlCount = isKrl
        ? getEffectiveKrlDepotCatalog(game.stations).filter((d) => Boolean(game.stations[d.stationId]?.unlocked)).length
        : 1;
      const reason = locked
        ? 'Sarana masih terkunci. Buka melalui menu Riset & R&D terlebih dahulu.'
        : isKrl && unlockedKrlCount === 0
          ? 'Belum ada Depo KRL terbuka. Buka Stasiun Manggarai (MRI), Depok (DP), atau Bukit Duri (BKD) dahulu.'
          : !metrics.isValid
            ? metrics.warnings[0] ?? 'Susunan rangkaian belum memenuhi syarat operasi.'
            : 'Pastikan kas cukup dan lokasi perakitan (Depo KRL / Balai Yasa) sudah aktif.';
      sfx.alert();
      get().pushToast({
        title: 'Gagal Merakit Armada',
        message: reason,
        tone: 'warning',
      });
    }
  },
  duplicateTrainset: (trainsetId, quantity = 1) => {
    const { game } = get();
    if (!game) return null;
    const source = game.trainsets[trainsetId];
    if (!source) return null;
    const prevIds = new Set(Object.keys(game.trainsets));
    const next = duplicateTrainsetAction(game, trainsetId, quantity);
    if (next === game) {
      get().pushToast({
        title: 'Gagal Duplikat Armada',
        message: 'Pastikan kas cukup, sarana terbuka di R&D, dan Balai Yasa aktif.',
        tone: 'warning',
      });
      return null;
    }
    const newIds = Object.keys(next.trainsets).filter((id) => !prevIds.has(id));
    sfx.horn();
    persistIfNeeded(next, true);
    set({ game: next });
    get().flashActionLoading(
      newIds.length > 1
        ? `Menduplikat ${newIds.length}× ${source.name}...`
        : `Menduplikat ${source.name}...`,
      400
    );
    get().pushToast({
      title:
        newIds.length > 1
          ? `${newIds.length} Duplikat Siap!`
          : `Duplikat ${next.trainsets[newIds[0]]?.name ?? source.name} Siap!`,
      message: `${source.locoSpecId} + ${source.carriageSpecIds.length} kereta masuk Depo.`,
      tone: 'success',
    });
    return newIds[0] ?? null;
  },
  createRoute: (payload) => {
    const { game } = get();
    if (!game) return null;
    const prevIds = new Set(Object.keys(game.routes));
    const next = createRouteAction(game, { ...payload, prioritizeExistingGapeka: true });
    if (next !== game) {
      sfx.whistle();
      persistIfNeeded(next, true);
      set({ game: next });
      const createdId = Object.keys(next.routes).find((id) => !prevIds.has(id)) ?? null;
      const created = createdId ? next.routes[createdId] : null;
      const name = created?.name ?? payload.name;
      get().flashActionLoading(`Meresmikan ${name}...`, 380);
      get().pushToast({
        title: `${name} diresmikan`,
        message: created && requiresInitialGapeka(created) ? 'Simpan jadwalnya, lalu tugaskan trainset.' : 'Siap ditugasi trainset.',
        tone: 'success',
      });
      return createdId;
    }
    return null;
  },
  updateRouteFares: (routeId, fares) => {
    const { game } = get();
    if (!game) return;
    const next = updateRouteFaresAction(game, routeId, fares);
    persistIfNeeded(next, true);
    set({ game: next });
  },
  applyMarketFaresToRoute: (routeId) => {
    const { game } = get();
    if (!game) return;
    const next = applyMarketFaresToRouteAction(game, routeId);
    persistIfNeeded(next, true);
    set({ game: next });
  },
  updateRouteLocalFare: (routeId, segmentId, localFare) => {
    const { game } = get();
    if (!game) return;
    const next = updateRouteLocalFareAction(game, routeId, segmentId, localFare);
    persistIfNeeded(next, true);
    set({ game: next });
  },
  updateRouteSchedule: (routeId, schedule, stopStationIds) => {
    const { game } = get();
    if (!game) return;
    const wasStep4 = game.tutorialStep === 4;
    const next = updateRouteScheduleAction(game, routeId, schedule, stopStationIds);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      const routeName = next.routes[routeId]?.name ?? 'Relasi';
      get().flashActionLoading('Menyimpan Grafik GAPEKA 24 Jam...', 380);
      get().pushToast({
        title: `GAPEKA ${routeName} Disimpan`,
        message: wasStep4
          ? 'Sertifikasi GAPEKA lulus! Hibah +Rp 12 Miliar cair.'
          : `${schedule.tripsPerDay}× PP/hari aktif berlaku pada jaringan.`,
        tone: 'success',
      });
    }
  },
  rerouteRouteVia: (routeId, viaId) => {
    const { game } = get();
    if (!game) return;
    const next = rerouteRouteViaAction(game, routeId, viaId);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      const r = next.routes[routeId];
      get().pushToast({
        title: `Jalur ${r?.name ?? 'Relasi'} Dioptimalkan`,
        message: `${r?.stationIds.length ?? 0} stasiun · ${r?.totalDistanceKm ?? 0} km${viaId && next.stations[viaId] ? ` via ${next.stations[viaId].name}` : ' (Jalur Terpendek)'}.`,
        tone: 'success',
      });
    }
  },
  updateRoutePath: (routeId, payload) => {
    const { game } = get();
    if (!game) return false;
    const next = updateRoutePathAction(game, routeId, payload);
    if (next === game) {
      sfx.alert();
      get().pushToast({
        title: 'Lintasan Belum Valid',
        message: 'Pastikan semua stasiun terhubung oleh jalur terbuka (dan ber-LAA 1500V DC untuk relasi KRL).',
        tone: 'warning',
      });
      return false;
    }
    sfx.click();
    persistIfNeeded(next, true);
    set({ game: next });
    const r = next.routes[routeId];
    const visibleStops = (r?.stationIds ?? []).filter((sid) => !next.stations[sid]?.isJunctionNode).length;
    get().pushToast({
      title: `Lintasan ${r?.name ?? 'Relasi'} Diperbarui`,
      message: `${visibleStops} stasiun dilalui · ${r?.totalDistanceKm ?? 0} km.`,
      tone: 'success',
    });
    return true;
  },
  assignTrainsetToRoute: (
    trainsetId,
    routeId,
    startEndOrSlot,
    transitionMode = 'auto',
    manualStopStationId
  ) => {
    const { game } = get();
    if (!game) return;
    const wasStep6 = game.tutorialStep === 6;
    const wasStep10 = game.tutorialStep === 10;
    const next = assignTrainsetToRouteAction(
      game,
      trainsetId,
      routeId,
      startEndOrSlot,
      transitionMode,
      manualStopStationId
    );
    if (next === game && routeId) {
      const ts = game.trainsets[trainsetId];
      const rt = game.routes[routeId];
      if (ts && rt) {
        if (isElectricEmuTrain(ts) && !isRouteFullyElectrified(game, rt.segmentIds)) {
          sfx.alert();
          get().pushToast({
            title: 'Jalur Belum Ber-LAA 1500V DC',
            message: `${rt.name} masih memiliki petak non-listrik. Pasang LAA terlebih dahulu di menu Koridor.`,
            tone: 'warning',
          });
        } else if (!isElectricEmuTrain(ts) && isCommuterRoute(rt)) {
          sfx.alert();
          get().pushToast({
            title: 'Relasi Khusus Armada KRL',
            message: `${rt.name} adalah layanan KRL Commuter. Gunakan rangkaian KRL listrik.`,
            tone: 'warning',
          });
        }
      }
    }
    if (next !== game) {
      if (routeId) {
        const assignedTs = next.trainsets[trainsetId];
        sfx.playDepartureSemboyanSequence(true, {
          isLocomotive: assignedTs ? !isElectricEmuTrain(assignedTs) : true,
          locoSpecId: assignedTs?.locoSpecId,
        });
      }
      persistIfNeeded(next, true);
      const graduatedTutorial = wasStep10 && next.tutorialStep === 'done';
      set({
        game: next,
        ...(wasStep6 && routeId
          ? { activePanel: null, followTrainId: trainsetId, cameraMode: 'isometric' as const }
          : {}),
        ...(graduatedTutorial
          ? {
              activePanel: null,
              dialogueSceneOverride: null,
              dialogueTurnIndex: 0,
              dialogueMinimized: false,
              postTutorialDialogueSceneId: POST_TUTORIAL_PRO_HUB_SCENE_ID,
            }
          : {}),
      });
      const tsName = next.trainsets[trainsetId]?.name ?? 'Armada';
      const rName = routeId ? (next.routes[routeId]?.name ?? 'Relasi') : null;
      get().flashActionLoading(
        rName ? `Menugaskan ${tsName} ke ${rName}...` : `Menarik ${tsName} ke Depo...`,
        360
      );
      get().pushToast({
        title: rName ? `${tsName} Resmi Berdinas!` : `${tsName} Ditarik ke Depo`,
        message: rName ? `Ditugaskan pada relasi ${rName}.` : 'Rangkaian akan parkir di depo.',
        tone: rName ? 'success' : 'info',
      });
    }
  },
  executePendingTransitionNow: (trainsetId) => {
    const { game } = get();
    if (!game) return;
    const next = executePendingTransitionNowAction(game, trainsetId);
    if (next !== game) {
      sfx.whistle();
      persistIfNeeded(next, true);
      set({ game: next });
    }
  },
  setTrainsetDispatchMode: (trainsetId, dispatchMode, pinnedSlotIds) => {
    const { game } = get();
    if (!game) return;
    const next = setTrainsetDispatchModeAction(game, trainsetId, dispatchMode, pinnedSlotIds);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
    }
  },
  cancelPendingTransition: (trainsetId) => {
    const { game } = get();
    if (!game) return;
    const next = cancelPendingTransitionAction(game, trainsetId);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
    }
  },
  resyncFleetToGapekaSchedule: (onlyRouteId) => {
    const { game } = get();
    if (!game) return;
    get().flashActionLoading('Menyelaraskan armada ke slot GAPEKA...', 360);
    const next = resyncFleetToGapekaScheduleAction(game, onlyRouteId);
    sfx.milestone();
    persistIfNeeded(next, true);
    set({ game: next });
    get().pushToast({
      title: 'Armada Diselaraskan',
      message: 'Posisi dan slot GAPEKA seluruh armada aktif diperbarui.',
      tone: 'info',
    });
  },
  addRouteToTrainsetRoster: (trainsetId, routeId, selectedSlotIds) => {
    const { game } = get();
    if (!game) return;
    const next = addRouteToTrainsetRosterAction(game, trainsetId, routeId, selectedSlotIds);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: 'Dinas Idle Ditambahkan',
        message: `${next.trainsets[trainsetId]?.name ?? 'Armada'} mendapat relasi rotasi baru.`,
        tone: 'success',
      });
    }
  },
  adaptRouteForIdleTrain: (trainsetId, routeId) => {
    const { game } = get();
    if (!game) return;
    const next = adaptRouteForIdleTrainAction(game, trainsetId, routeId);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: 'Jadwal Disesuaikan ke Jam Idle',
        message: 'Slot perjalanan relasi sudah disinkronkan.',
        tone: 'success',
      });
    }
  },
  removeRouteFromTrainsetRoster: (trainsetId, routeId) => {
    const { game } = get();
    if (!game) return;
    const next = removeRouteFromTrainsetRosterAction(game, trainsetId, routeId);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: 'Relasi Rotasi Dilepas',
        tone: 'info',
      });
    }
  },
  renameTrainset: (trainsetId, newName) => {
    const { game } = get();
    if (!game) return;
    const next = renameTrainsetAction(game, trainsetId, newName);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({ title: `Nama KA diubah ke ${newName}`, tone: 'info' });
    }
  },
  updateTrainset: (trainsetId, payload) => {
    const { game } = get();
    if (!game) return;
    const next = updateTrainsetAction(game, trainsetId, payload);
    if (next !== game) {
      sfx.coin();
      persistIfNeeded(next, true);
      set({ game: next });
      get().flashActionLoading('Memperbarui susunan rangkaian...', 320);
      get().pushToast({
        title: 'Rangkaian Diperbarui',
        message: `${next.trainsets[trainsetId]?.name ?? 'Trainset'} berhasil dimodifikasi.`,
        tone: 'success',
      });
    }
  },
  saveCustomLivery: (livery) => {
    const { game } = get();
    if (!game) return;
    const next = saveCustomLiveryAction(game, livery);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({ title: `Livery "${livery.name}" disimpan`, tone: 'success' });
    }
  },
  deleteCustomLivery: (liveryId) => {
    const { game } = get();
    if (!game) return;
    const next = deleteCustomLiveryAction(game, liveryId);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({ title: 'Livery kustom dihapus', tone: 'info' });
    }
  },
  liveryStudio: null,
  openLiveryStudio: (trainId = null) => set({ liveryStudio: { trainId } }),
  closeLiveryStudio: () => set({ liveryStudio: null }),
  applyLiveryToTrainsets: (trainsetIds, customLiveryId) => {
    const { game } = get();
    if (!game) return;
    const next = applyLiveryToTrainsetsAction(game, trainsetIds, customLiveryId);
    if (next === game) return;
    persistIfNeeded(next, true);
    set({ game: next });
    get().pushToast({
      title: customLiveryId ? 'Livery diterapkan' : 'Cat pabrik dipasang',
      message: `${trainsetIds.length} rangkaian`,
      tone: 'success',
    });
  },
  setCompanyLivery: (liveryId) => {
    const { game } = get();
    if (!game) return;
    const next = setCompanyLiveryAction(game, liveryId);
    if (next === game) return;
    persistIfNeeded(next, true);
    set({ game: next });
  },
  applyTrainsetLivery: (trainsetId, livery, customLiveryId = null) => {
    const { game } = get();
    if (!game) return;
    const next = applyTrainsetLiveryAction(game, trainsetId, livery, customLiveryId);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({ title: 'Livery rangkaian diterapkan', tone: 'success' });
    }
  },
  saveCoachBlueprint: (blueprint) => {
    const { game } = get();
    if (!game) return;
    const next = saveCoachBlueprintAction(game, blueprint);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({ title: `Blueprint "${blueprint.name}" disimpan`, tone: 'success' });
    }
  },
  deleteCoachBlueprint: (blueprintId) => {
    const { game } = get();
    if (!game) return;
    const next = deleteCoachBlueprintAction(game, blueprintId);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({ title: 'Blueprint dihapus', tone: 'info' });
    }
  },
  renameRoute: (routeId, newName) => {
    const { game } = get();
    if (!game) return;
    const next = renameRouteAction(game, routeId, newName);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({ title: `Nama relasi diubah ke ${newName}`, tone: 'info' });
    }
  },
  deleteRoute: (routeId) => {
    const { game } = get();
    if (!game) return;
    const oldName = game.routes[routeId]?.name ?? 'Relasi';
    const newlyParked = Object.values(game.trainsets).filter(
      (ts) =>
        ts.routeId === routeId &&
        getTrainAssignedRouteIds(ts).filter((id) => id !== routeId && Boolean(game.routes[id])).length === 0
    );
    const next = deleteRouteAction(game, routeId);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: `Relasi ${oldName} Dihapus`,
        message:
          newlyParked.length > 0
            ? `${newlyParked.length} rangkaian diparkir utuh di Depo (siap ditugaskan ulang di Armada > Depo / Gudang).`
            : undefined,
        tone: 'warning',
      });
    }
  },
  detachCarriageFromTrainset: (trainsetId, carriageIndex) => {
    const { game } = get();
    if (!game) return;
    const next = detachCarriageFromTrainsetAction(game, trainsetId, carriageIndex);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
    }
  },
  attachCarriageFromInventory: (trainsetId, carriageSpecId) => {
    const { game } = get();
    if (!game) return;
    const next = attachCarriageFromInventoryAction(game, trainsetId, carriageSpecId);
    if (next !== game) {
      sfx.repair();
      persistIfNeeded(next, true);
      set({ game: next });
    }
  },
  swapTrainsetLocoFromInventory: (trainsetId, newLocoSpecId) => {
    const { game } = get();
    if (!game) return;
    const next = swapTrainsetLocoFromInventoryAction(game, trainsetId, newLocoSpecId);
    if (next !== game) {
      sfx.horn();
      persistIfNeeded(next, true);
      set({ game: next });
    }
  },
  disbandTrainsetToInventory: (trainsetId) => {
    const { game, selectedTrainId, followTrainId } = get();
    if (!game) return;
    const next = disbandTrainsetToInventoryAction(game, trainsetId);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({
        game: next,
        ...(selectedTrainId === trainsetId ? { selectedTrainId: null } : {}),
        ...(followTrainId === trainsetId ? { followTrainId: null } : {}),
      });
    }
  },
  buyRollingStockToInventory: (kind, specId) => {
    const { game } = get();
    if (!game) return;
    const next = buyRollingStockToInventoryAction(game, kind, specId);
    if (next !== game) {
      sfx.coin();
      persistIfNeeded(next, true);
      set({ game: next });
    }
  },
  changeTrainJourney: (trainId, kind, stationId, routeId) => {
    const { game } = get();
    if (!game) return;
    const next = changeTrainJourneyAction(game, trainId, kind, stationId, routeId);
    if (next === game) return;
    persistIfNeeded(next, true);
    set({ game: next });
    get().pushToast({
      title: next.trainsets[trainId].pendingTransition ? 'Perubahan Perjalanan Dijadwalkan' : 'Rencana Perjalanan Diubah',
      message: next.trainsets[trainId].pendingTransition?.summary ?? next.trainsets[trainId].name,
      tone: 'info',
    });
  },
  parkTrainsetForMaintenance: (trainId, facility) => {
    const { game } = get();
    if (!game) return;
    const next = parkTrainsetForMaintenanceAction(game, trainId, facility);
    if (next === game) return;
    persistIfNeeded(next, true);
    set({ game: next });
    const train = next.trainsets[trainId];
    get().pushToast({
      title: train.pendingTransition ? 'Parkir Dijadwalkan' : 'Trainset Sudah Parkir',
      message: train.pendingTransition?.summary ?? `${train.name} siap untuk Maintenance manual.`,
      tone: 'info',
    });
  },
  sendToMaintenance: (trainsetId, transitionMode = 'auto', manualStopStationId, explicitKind) => {
    const { game } = get();
    if (!game) return;
    const next = sendToMaintenanceAction(
      game,
      trainsetId,
      transitionMode,
      manualStopStationId,
      explicitKind
    );
    if (next !== game) {
      sfx.repair();
      persistIfNeeded(next, true);
      set({ game: next });
      const ts = next.trainsets[trainsetId];
      const kind =
        ts?.pendingTransition?.maintenanceKind ??
        ts?.maintenance?.activeServiceKind ??
        explicitKind ??
        'P1';
      const spec = getMaintenanceTierSpec(kind, ts?.locoSpecId ?? 'CC201');
      get().pushToast({
        title: kind === 'PA' ? 'Overhaul PA Balai Yasa Dijadwalkan' : `Perawatan ${spec.shortLabel} Dijadwalkan`,
        message: `${ts?.name ?? 'Armada'} akan menjalani ${spec.label}.`,
        tone: 'info',
      });
    }
  },
  scheduleBulkMaintenance: (opts) => {
    const { game } = get();
    if (!game) return;
    const next = scheduleBulkMaintenanceAction(game, opts);
    if (next !== game) {
      sfx.repair();
      persistIfNeeded(next, true);
      set({ game: next });
      get().flashActionLoading('Menjadwalkan perawatan massal...', 360);
      get().pushToast({
        title: 'Perawatan Massal Dijadwalkan',
        message: 'Armada terjadwal otomatis masuk Depo / Balai Yasa setiba di stasiun akhir.',
        tone: 'success',
      });
    }
  },
  repairBreakdown: (trainsetId) => {
    const { game } = get();
    if (!game) return;
    const next = repairBreakdownAction(game, trainsetId);
    if (next !== game) {
      sfx.repair();
      setTimeout(() => sfx.horn(0, 0.45), 420);
      persistIfNeeded(next, true);
      set({ game: next });
      get().flashActionLoading('Memperbaiki armada mogok...', 360);
      get().pushToast({
        title: 'Perbaikan Darurat Selesai',
        message: `${next.trainsets[trainsetId]?.name ?? 'Armada'} kembali beroperasi.`,
        tone: 'success',
      });
    }
  },
  buyRescueUnit: (depotStationId) => {
    const { game } = get();
    if (!game) return;
    const next = buyRescueUnitAction(game, depotStationId);
    if (next !== game) {
      sfx.coin();
      persistIfNeeded(next, true);
      set({ game: next });
      get().flashActionLoading('Menyiagakan Kereta Penolong (NR)...', 380);
      get().pushToast({
        title: 'Kereta Penolong (NR) Siaga',
        message: `Unit NR baru ditempatkan di Depo ${next.stations[depotStationId]?.name ?? depotStationId}.`,
        tone: 'success',
      });
    }
  },
  relocateRescueUnit: (rescueUnitId, targetDepotStationId) => {
    const { game } = get();
    if (!game) return;
    const next = relocateRescueUnitAction(game, rescueUnitId, targetDepotStationId);
    if (next !== game) {
      sfx.horn();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: 'Relokasi Kereta Penolong',
        message: `Dipindahkan ke Depo ${next.stations[targetDepotStationId]?.name ?? targetDepotStationId}.`,
        tone: 'info',
      });
    }
  },
  dispatchRescueUnit: (trainsetId, preferredRescueUnitId) => {
    const { game } = get();
    if (!game) return;
    const next = dispatchRescueUnitAction(game, trainsetId, preferredRescueUnitId);
    if (next !== game) {
      sfx.horn();
      persistIfNeeded(next, true);
      set({ game: next });
      get().flashActionLoading('Mengerahkan Kereta Penolong (NR)...', 380);
      get().pushToast({
        title: 'Kereta Penolong Dikerahkan!',
        message: `Unit NR meluncur mengevakuasi ${next.trainsets[trainsetId]?.name ?? 'armada mogok'}.`,
        tone: 'warning',
      });
    }
  },
  adjustStaff: (role, delta) => {
    const { game } = get();
    if (!game) return;
    const next = adjustStaffAction(game, role, delta);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
    }
  },
  setSalaryAndTraining: (salaryMultiplier, trainingLevel) => {
    const { game } = get();
    if (!game) return;
    const next = setSalaryAndTrainingAction(game, salaryMultiplier, trainingLevel);
    persistIfNeeded(next, true);
    set({ game: next });
  },
  acceptPsoContract: (contractId) => {
    const { game } = get();
    if (!game) return;
    const next = acceptPsoContractAction(game, contractId);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      const contract = next.psoContracts[contractId];
      get().flashActionLoading('Memproses kontrak & pencairan modal...', 380);
      get().pushToast({
        title: 'Kontrak PSO Diterima!',
        message: `${contract.title}: tuntaskan ${describePsoTarget(next, contract)}.`,
        tone: 'success',
      });
    }
  },
  setCampaignSheet: (sheet) => set({ campaignSheet: sheet }),
  openTrackList: () => set({ campaignSheet: 'tracks', activePanel: null }),
  openHolidayForecast: () => {
    const { game } = get();
    if (!game) return;
    const next = markForecastSeen(game);
    if (next !== game) persistIfNeeded(next, true);
    set({ game: next, campaignSheet: 'forecast', activePanel: null });
  },
  markTrack: (segmentId) => {
    const { game } = get();
    const next = game && markTrackAction(game, segmentId);
    if (!next || next === game) return;
    sfx.click();
    persistIfNeeded(next, true);
    set({ game: next, campaignSheet: null });
  },
  toggleGuideSpotlight: () => {
    const { game, guideSpotlightGoal } = get();
    const goalId = game?.campaign?.goalId ?? null;
    sfx.click();
    if (goalId === 'buy_corridor' || goalId === 'pick_direction') {
      set({ campaignSheet: goalId === 'buy_corridor' ? 'corridor' : 'direction', activePanel: null });
      return;
    }
    if (goalId === 'enter_region') {
      const target = getNearestNewRegion(game!);
      if (target) get().showCorridorOnMap(target.segmentId);
      else get().openCorridorsPanel();
      return;
    }
    if (goalId === 'find_bottleneck') return get().openTrackList();
    if (goalId === 'holiday_forecast') return get().openHolidayForecast();
    const trackId = getGoalTrackId(game!);
    if (trackId) return get().showTrackOnMap(trackId);
    const corridorId = isLinkGoal(goalId) ? getLinkPath(game!, goalId)?.corridors[0].id : undefined;
    if (corridorId) return get().showCorridorOnMap(corridorId);
    const turnsOn = guideSpotlightGoal !== goalId;
    set({ guideSpotlightGoal: turnsOn ? goalId : null });
    if (turnsOn && (goalId === 'region_trips' || goalId === 'share_track') && getGuideStep(game!) === 'create_route') {
      const pair = goalId === 'region_trips' ? getSuggestedRegionPair(game!) : getSuggestedSharedPair(game!);
      if (pair) get().openRouteBuilderForPair(pair.fromId, pair.toId);
    }
  },
  setGuideOn: (guideOn) => {
    const { game } = get();
    if (!game) return;
    const next = setGuideOnAction(game, guideOn);
    if (next === game) return;
    sfx.click();
    persistIfNeeded(next, true);
    set({ game: next, guideSpotlightGoal: null });
    if (!guideOn) {
      trackGameEvent('campaign_guide_skipped', {
        goal: next.campaign?.goalId ?? 'none',
        home: getHomeStationId(next),
      });
      get().pushToast({
        title: 'Panduan disembunyikan',
        message: 'Misi tetap berjalan. Tampilkan lagi lewat panel Misi.',
        tone: 'info',
      });
    }
  },
  buyStarterCorridor: (destinationId) => {
    const { game } = get();
    if (!game) return;
    const next = buyStarterCorridorAction(game, destinationId);
    if (next === game) return;
    sfx.milestone();
    persistIfNeeded(next, true);
    set({ game: next, campaignSheet: null });
    trackGameEvent('starter_corridor_bought', {
      home: getHomeStationId(next),
      destination: destinationId,
    });
  },
  chooseDirection: (direction) => {
    const { game } = get();
    if (!game) return;
    const next = chooseDirectionAction(game, direction);
    if (next === game) return;
    sfx.milestone();
    persistIfNeeded(next, true);
    set({ game: next, campaignSheet: null });
    trackGameEvent('campaign_direction_chosen', { direction, home: getHomeStationId(next) });
  },
  dismissFirstTripReport: () => {
    const { game } = get();
    if (!game) return;
    const next = dismissFirstTripReportAction(game);
    if (next === game) return;
    sfx.click();
    persistIfNeeded(next, true);
    set({ game: next });
  },
  advanceTutorialIntro: () => {
    const { game } = get();
    if (!game) return;
    const next = advanceTutorialIntroAction(game);
    if (next !== game) {
      persistIfNeeded(next, true);
      set({
        game: next,
        dialogueSceneOverride: null,
        dialogueTurnIndex: 0,
        dialogueMinimized: false,
      });
    }
  },
  skipTutorial: () => {
    const { game } = get();
    if (!game) return;
    const next = skipTutorialAction(game);
    persistIfNeeded(next, true);
    set({
      game: next,
      dialogueSceneOverride: null,
      dialogueTurnIndex: 0,
      dialogueMinimized: false,
      postTutorialDialogueSceneId: null,
    });
  },
  dismissStoryBeat: () => {
    const { game } = get();
    if (!game) return;
    const next = dismissStoryBeatAction(game);
    persistIfNeeded(next, true);
    set({ game: next, dialogueTurnIndex: 0 });
  },
  openPanelWithRouteTab: (panel, routeTab = null) => {
    sfx.click();
    set({
      activePanel: panel,
      routeInitialTab: panel === 'routes' ? routeTab : null,
      selectedTrainId: null,
      selectedStationId: null,
    });
  },
  setDialogueScene: (sceneId) => {
    sfx.click();
    set({
      dialogueSceneOverride: sceneId,
      dialogueTurnIndex: 0,
      dialogueMinimized: false,
      phoneApp: 'chat',
    });
  },
  nextDialogueTurn: (maxTurns) => {
    const cur = get().dialogueTurnIndex;
    if (cur + 1 < maxTurns) {
      sfx.click();
      set({ dialogueTurnIndex: cur + 1 });
    }
  },
  prevDialogueTurn: () => {
    const cur = get().dialogueTurnIndex;
    if (cur > 0) {
      sfx.click();
      set({ dialogueTurnIndex: cur - 1 });
    }
  },
  setDialogueMinimized: (minimized) => {
    sfx.click();
    set({ dialogueMinimized: minimized });
  },
  setPhoneApp: (app) => {
    sfx.click();
    set({ phoneApp: app });
  },
  decideConnection: (opportunity, decision) => {
    const { game } = get();
    if (!game) return false;
    const next = decideConnectionAction(game, opportunity, decision);
    if (next === game) return false;
    persistIfNeeded(next, true);
    set({ game: next });
    return true;
  },
  openPhoneApp: (app) => {
    sfx.click();
    set({
      phoneApp: app,
      dialogueMinimized: false,
      activePanel: null,
    });
  },
  openSocialFromReputation: () => {
    sfx.click();
    set({
      activePanel: null,
      phoneApp: 'social',
      dialogueMinimized: false,
    });
  },
  handleSocialComplaint: (postId, action, influencerId) => {
    const { game } = get();
    if (!game) return false;
    const { state: next, outcome } = handleSocialComplaintAction(
      game,
      postId,
      action,
      influencerId
    );
    if (outcome.outcome === 'blocked') {
      sfx.alert();
      get().pushToast({
        title: 'Tidak Dapat Diproses',
        message: outcome.message,
        tone: 'warning',
      });
      return false;
    }
    if (outcome.outcome === 'backfire') {
      sfx.alert();
    } else if (outcome.outcome === 'success') {
      sfx.milestone();
    } else {
      sfx.click();
    }
    persistIfNeeded(next, true);
    set({ game: next });
    get().pushToast({
      title:
        outcome.outcome === 'backfire'
          ? 'Backfire WargaNet!'
          : outcome.outcome === 'ignored'
            ? 'Keluhan Diabaikan'
            : 'Penanganan WargaNet Berhasil',
      message: outcome.message,
      tone:
        outcome.outcome === 'backfire'
          ? 'danger'
          : outcome.outcome === 'ignored'
            ? 'info'
            : 'success',
    });
    return true;
  },
  launchKolCampaign: (influencerId, targetRouteId) => {
    const { game } = get();
    if (!game) return false;
    const { state: next, outcome } = launchKolCampaignAction(game, influencerId, targetRouteId);
    if (outcome.outcome === 'blocked') {
      sfx.alert();
      get().pushToast({
        title: 'Kampanye KOL Ditolak',
        message: outcome.message,
        tone: 'warning',
      });
      return false;
    }
    if (outcome.outcome === 'backfire') sfx.alert();
    else sfx.milestone();
    persistIfNeeded(next, true);
    set({ game: next });
    get().pushToast({
      title: outcome.outcome === 'backfire' ? 'Kampanye #ad Backfire!' : 'Kampanye KOL Tayang',
      message: outcome.message,
      tone: outcome.outcome === 'backfire' ? 'danger' : 'success',
    });
    return true;
  },
  markSocialPostsRead: () => {
    const { game } = get();
    if (!game) return;
    const next = markSocialPostsReadAction(game);
    if (next !== game) {
      set({ game: next });
    }
  },
  openPostTutorialDialogue: (sceneId = POST_TUTORIAL_PRO_HUB_SCENE_ID) => {
    sfx.click();
    set({
      postTutorialDialogueSceneId: sceneId,
      dialogueSceneOverride: null,
      dialogueTurnIndex: 0,
      dialogueMinimized: false,
      phoneApp: 'chat',
    });
  },
  closePostTutorialDialogue: () => {
    sfx.click();
    set({
      postTutorialDialogueSceneId: null,
      dialogueSceneOverride: null,
      dialogueTurnIndex: 0,
      dialogueMinimized: true,
      phoneApp: 'home',
    });
  },
  appendChatMessages: (messages) => {
    if (messages.length === 0) return;
    set((s) => ({
      chatHistory: [...s.chatHistory, ...messages].slice(-60),
    }));
  },
  setAiSelectedAdvisor: (advisor) => set({ aiSelectedAdvisor: advisor }),
  clearAiMessages: () => set({ aiMessages: [] }),
  runAiAction: (action) => {
    const ok = executeAiAction(action, get());
    if (ok) {
      sfx.click();
    } else {
      get().pushToast({
        title: 'Objek Tidak Ditemukan',
        message: 'Kereta atau stasiun tersebut mungkin sudah berubah status.',
        tone: 'info',
      });
    }
  },
  sendAiAdvisorMessage: async (rawText) => {
    const st = get();
    const game = st.game;
    if (!game || st.aiLoading) return;
    const trimmed = rawText.trim();
    if (!trimmed) return;

    const timeLabel = formatSimClock(game.simTimeSec).hhmm;
    const playerParsed = parseDialogueRichSpans(trimmed);
    const playerMsg: AiChatMessage = {
      id: `ai_u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sender: 'player',
      text: playerParsed.plainText,
      spans: playerParsed.spans,
      timeLabel,
    };

    const prevHistory: AiChatHistoryTurn[] = st.aiMessages
      .filter((m) => m.source !== 'guardrail')
      .slice(-6)
      .map((m) => ({
        role: m.sender === 'player' ? 'user' : 'assistant',
        content: m.text,
      }));

    set((s) => ({
      aiMessages: [...s.aiMessages, playerMsg].slice(-40),
      aiLoading: true,
    }));

    try {
      const result = await requestAiAdvisorReply({
        game,
        uiFocus: {
          activePanel: st.activePanel,
          selectedTrainId: st.selectedTrainId,
          selectedStationId: st.selectedStationId,
          selectedSegmentId: st.selectedSegmentId,
        },
        rawMessage: trimmed,
        advisorPreference: st.aiSelectedAdvisor,
        history: prevHistory,
      });

      const curGame = get().game ?? game;
      const replyTime = formatSimClock(curGame.simTimeSec).hhmm;
      const replyParsed = parseDialogueRichSpans(result.response.reply);
      const replyMsg: AiChatMessage = {
        id: `ai_a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        sender: result.response.advisor,
        text: replyParsed.plainText,
        spans: replyParsed.spans,
        timeLabel: replyTime,
        actions: result.response.actions,
        source: result.source,
      };

      set((s) => ({
        aiMessages: [...s.aiMessages, replyMsg].slice(-40),
        aiLoading: false,
        aiQuotaUsedToday: readClientQuotaState().count,
      }));
    } catch {
      set({
        aiLoading: false,
        aiQuotaUsedToday: readClientQuotaState().count,
      });
    }
  },
  triggerScenario: (scenarioId) => {
    const { game } = get();
    if (!game) return;
    const next = triggerScenarioAction(game, scenarioId);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({
        game: next,
        activePanel: null,
        selectedTrainId: null,
        selectedStationId: null,
        dialogueTurnIndex: 0,
        dialogueMinimized: false,
        phoneApp: 'chat',
        scenarioOutcomeSceneId: null,
        scenarioOutcomeOpenTarget: null,
      });
      get().pushToast({
        title: 'Skenario Operasi Masuk di SepurChat',
        message: 'Buka Grup Direksi Operasi untuk mengambil keputusan.',
        tone: 'warning',
      });
    }
  },
  resolveScenarioChoice: (scenarioId, outcomeSceneId, openPanel = null, routeTab = null) => {
    const { game } = get();
    if (!game || game.activeScenarioId !== scenarioId) return;
    get().flashActionLoading('Menerapkan keputusan direksi...', 340);
    const next = resolveScenarioChoiceAction(game, scenarioId, outcomeSceneId);
    sfx.coin();
    persistIfNeeded(next, true);
    set({
      game: next,
      dialogueTurnIndex: 0,
      dialogueMinimized: false,
      phoneApp: 'chat',
      scenarioOutcomeSceneId: outcomeSceneId,
      scenarioOutcomeOpenTarget: openPanel ? { panel: openPanel, routeTab } : null,
    });
    get().pushToast({
      title: 'Keputusan Direksi Diterapkan',
      message: 'Dampak operasional & kas telah diperbarui.',
      tone: 'success',
    });
  },
  dismissScenario: () => {
    const { game } = get();
    if (!game) return;
    const next = dismissScenarioAction(game);
    persistIfNeeded(next, true);
    set({
      game: next,
      dialogueTurnIndex: 0,
      dialogueMinimized: true,
      phoneApp: 'home',
      scenarioOutcomeSceneId: null,
      scenarioOutcomeOpenTarget: null,
    });
  },
  closeScenarioOutcome: (openPendingPanel = false) => {
    const target = get().scenarioOutcomeOpenTarget;
    sfx.click();
    set({
      scenarioOutcomeSceneId: null,
      scenarioOutcomeOpenTarget: null,
      dialogueTurnIndex: 0,
      dialogueMinimized: true,
      phoneApp: 'home',
      ...(openPendingPanel && target?.panel
        ? {
            activePanel: target.panel,
            routeInitialTab: target.panel === 'routes' ? (target.routeTab ?? null) : null,
          }
        : {}),
    });
  },
  cheatAddCash: (amountRp) => {
    const { game } = get();
    if (!game) return;
    const next = cheatAddCashAction(game, amountRp);
    if (next !== game) {
      sfx.coin();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: 'Dana Sandbox Ditambahkan',
        message: `+Rp ${(amountRp / 1_000_000_000).toFixed(0)} Miliar masuk saldo kas.`,
        tone: 'success',
      });
    }
  },
  cheatAdvanceTime: (minutes) => {
    const { game } = get();
    if (!game) return;
    get().flashActionLoading(`Mempercepat simulasi +${minutes} menit...`, 420);
    const next = cheatAdvanceTimeAction(game, minutes, Date.now());
    sfx.milestone();
    persistIfNeeded(next, true);
    set({ game: next });
    get().pushToast({
      title: `Simulasi Dipercepat +${minutes >= 60 ? `${(minutes / 60).toFixed(0)} Jam` : `${minutes} Menit`}`,
      message: 'Jadwal dan posisi kereta telah diperbarui.',
      tone: 'info',
    });
  },
  cheatRefillAllFuel: () => {
    const { game } = get();
    if (!game) return;
    const next = cheatRefillAllFuelAction(game);
    sfx.fuelPump();
    persistIfNeeded(next, true);
    set({ game: next });
    get().pushToast({ title: 'Seluruh Tangki BBM Penuh (100%)', tone: 'success' });
  },
  cheatRepairAllTrains: () => {
    const { game } = get();
    if (!game) return;
    const next = cheatRepairAllTrainsAction(game);
    sfx.repair();
    persistIfNeeded(next, true);
    set({ game: next });
    get().pushToast({ title: 'Seluruh Armada Dipulihkan (100%)', tone: 'success' });
  },
  updateFinancialPolicy: (patch) => {
    const { game } = get();
    if (!game) return;
    const next = updateFinancialPolicyAction(game, patch);
    sfx.click();
    persistIfNeeded(next, true);
    set({ game: next });
    get().pushToast({
      title: 'Kebijakan Keuangan Disimpan',
      message: 'Kompensasi delay, refund & santunan diperbarui.',
      tone: 'success',
    });
  },
  resolveStationBlbPassengers: (trainsetId, mode, targetTrainsetId) => {
    const { game } = get();
    if (!game) return;
    const next = resolveStationBlbPassengersAction(game, trainsetId, mode, targetTrainsetId);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: mode === 'transfer' ? 'Penumpang Dialihkan ke KA Lain' : 'Refund & Tiket Bus 75% Cair',
        tone: 'success',
      });
    }
  },
  rerouteTrainAroundHazard: (trainsetId) => {
    const { game } = get();
    if (!game) return;
    const next = rerouteTrainAroundHazardAction(game, trainsetId);
    if (next !== game) {
      sfx.horn();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: 'Rute Kereta Dialihkan!',
        message: 'Kereta memutar menghindari petak hambatan.',
        tone: 'success',
      });
    } else {
      get().pushToast({
        title: 'Jalur Memutar Belum Terbuka',
        message: 'Buka koridor alternatif atau kirim NR/BB ke lokasi hambatan.',
        tone: 'warning',
      });
    }
  },
  dispatchRescueToHazard: (hazardId, preferredRescueUnitId) => {
    const { game } = get();
    if (!game) return;
    const next = dispatchRescueToHazardAction(game, hazardId, preferredRescueUnitId);
    if (next !== game) {
      sfx.horn();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: 'Kereta Penolong (NR) Dikerahkan!',
        message: 'Makin banyak unit NR = waktu evakuasi makin singkat.',
        tone: 'info',
      });
    }
  },
  updateRescueUnit: (rescueUnitId, patch) => {
    const { game } = get();
    if (!game) return;
    const next = updateRescueUnitAction(game, rescueUnitId, patch);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: 'Rangkaian Penolong Diperbarui',
        message: `${next.rescueUnits?.[rescueUnitId]?.name ?? rescueUnitId} siap bertugas.`,
        tone: 'success',
      });
    }
  },
  triggerTrackHazard: (kind, segmentId) => {
    const { game } = get();
    if (!game) return;
    const next = triggerTrackHazardAction(game, kind, segmentId);
    if (next !== game) {
      sfx.alert();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: 'BLB — Hambatan Jalur!',
        message: 'Cek kereta terdampak untuk alih rute atau kirim NR.',
        tone: 'danger',
      });
    }
  },
  payAccidentCompensation: (accidentId) => {
    const { game } = get();
    if (!game) return;
    const next = payAccidentCompensationAction(game, accidentId);
    if (next !== game) {
      sfx.coin();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: 'Santunan Kematian Dibayarkan',
        message: 'Reputasi perusahaan berangsur pulih.',
        tone: 'success',
      });
    }
  },
  deployLocoToStationDepot: (locoSpecId, stationId) => {
    const { game } = get();
    if (!game) return;
    const next = deployLocoToStationDepotAction(game, locoSpecId, stationId);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: 'Lokomotif Siaga di Depo Stasiun',
        message: 'Siap untuk ganti lokomotif atau tembus banjir.',
        tone: 'success',
      });
    }
  },
  swapTrainsetLocoAtTerminus: (trainsetId, newLocoSpecId) => {
    const { game } = get();
    if (!game) return;
    const next = swapTrainsetLocoAtTerminusAction(game, trainsetId, newLocoSpecId);
    if (next !== game) {
      sfx.repair();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: 'Lokomotif Diganti (100% Prima)!',
        message: 'Lokomotif lama masuk servis 6 jam.',
        tone: 'success',
      });
    }
  },
  dispatchFloodLoco: (trainsetId) => {
    const { game } = get();
    if (!game) return;
    const next = dispatchFloodLocoAction(game, trainsetId);
    if (next !== game) {
      sfx.horn();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: 'Lokomotif BB Menembus Banjir!',
        message: 'Perjalanan dilanjutkan melintasi genangan.',
        tone: 'success',
      });
    }
  },
  fulfillResearchComponent: (nodeId, componentId) => {
    const { game } = get();
    if (!game) return;
    const next = fulfillResearchComponentAction(game, nodeId, componentId);
    if (next !== game) {
      const node = RESEARCH_NODE_MAP[nodeId];
      const comp = node?.components?.find((c) => c.id === componentId);
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: `Komponen Terpenuhi: ${comp?.code ?? componentId}`,
        message: comp?.name ?? node?.title ?? nodeId,
        tone: 'success',
      });
    } else {
      get().pushToast({
        title: 'Komponen Belum Dapat Dipenuhi',
        message: 'Periksa prasyarat, Poin Riset (RP), atau kas perusahaan.',
        tone: 'warning',
      });
    }
  },
  commuterAction: (action) => {
    const { game } = get();
    if (!game) return false;
    const next = command(game, action);
    if (next === game) return false;
    set({ game: next });
    persistIfNeeded(next, true);
    return true;
  },
  unlockResearchNode: (nodeId) => {
    const { game } = get();
    if (!game) return;
    const next = unlockResearchNodeAction(game, nodeId);
    if (next !== game) {
      const node = RESEARCH_NODE_MAP[nodeId];
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next, ...(node?.unlocksJabodetabekRing ? { activePanel: 'commuter' as const } : {}) });
      get().pushToast({
        title: `Riset Selesai: ${node?.title ?? nodeId}`,
        message: node?.unlocksJabodetabekRing
          ? 'Lingkar Jabodetabek & Program Elektrifikasi resmi terbuka!'
          : 'Teknologi baru kini tersedia di katalog Armada.',
        tone: 'success',
      });
    } else {
      get().pushToast({
        title: 'Riset Belum Dapat Dibuka',
        message: 'Periksa prasyarat, Poin Riset (RP), atau kas perusahaan.',
        tone: 'warning',
      });
    }
  },
  fundResearchGrant: () => {
    const { game } = get();
    if (!game) return;
    const next = fundResearchGrantAction(game);
    if (next !== game) {
      sfx.click();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: 'Litbang Balai Yasa +20 RP',
        message: 'Poin Riset bertambah dari investasi kas Rp 2 M.',
        tone: 'success',
      });
    } else {
      get().pushToast({
        title: 'Kas Tidak Cukup',
        message: 'Butuh Rp 2 M untuk mendanai proyek riset Balai Yasa.',
        tone: 'warning',
      });
    }
  },
  cheatUnlockAllNetwork: () => {
    const { game } = get();
    if (!game) return;
    get().flashActionLoading('Membuka seluruh jaringan rel Pulau Jawa...', 450);
    const next = cheatUnlockAllNetworkAction(game);
    sfx.milestone();
    persistIfNeeded(next, true);
    set({ game: next });
    get().pushToast({
      title: 'Seluruh Jalur Pulau Jawa Terbuka!',
      message: 'Semua koridor & stasiun siap dioperasikan.',
      tone: 'success',
    });
  },
  takeLoan: (productId, principalRp) => {
    const { game } = get();
    if (!game) return;
    const next = takeLoanAction(game, productId, principalRp);
    if (next !== game) {
      sfx.coin();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: next.newsLog[0]?.title ?? 'Pinjaman Bank Cair',
        message: next.newsLog[0]?.detail,
        tone: 'success',
      });
    } else {
      get().pushToast({
        title: 'Pengajuan Kredit Ditolak',
        message: 'Periksa limit kredit, reputasi, atau jumlah pinjaman aktif.',
        tone: 'warning',
      });
    }
  },
  repayLoanEarly: (loanId) => {
    const { game } = get();
    if (!game) return;
    const next = repayLoanEarlyAction(game, loanId);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: next.newsLog[0]?.title ?? 'Kredit Lunas',
        message: 'Seluruh bunga sisa tenor dihapus.',
        tone: 'success',
      });
    } else {
      get().pushToast({
        title: 'Kas Belum Cukup',
        message: 'Saldo kas belum mencukupi pelunasan pokok + admin 1%.',
        tone: 'warning',
      });
    }
  },
  openMouLetter: (contractId) => {
    sfx.click();
    set({ mouLetterContractId: contractId });
  },
  closeMouLetter: () => set({ mouLetterContractId: null }),
  signGovCoopContract: (contractId, schemeId) => {
    const { game } = get();
    if (!game) return;
    const next = signGovCoopContractAction(game, contractId, schemeId);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: next.newsLog[0]?.title ?? 'MoU Pemerintah Diteken!',
        message: next.newsLog[0]?.detail,
        tone: 'success',
      });
    } else {
      get().pushToast({
        title: 'MoU Belum Dapat Diteken',
        message: 'Pastikan suratnya masih berlaku, kas cukup untuk porsi patungan, & tidak dalam masa beku.',
        tone: 'warning',
      });
    }
  },
  buildOrUpgradeFreightTerminal: (stationId) => {
    const { game } = get();
    if (!game) return;
    const next = buildOrUpgradeFreightTerminalAction(game, stationId);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: next.newsLog[0]?.title ?? 'Terminal Barang Diperbarui',
        message: next.newsLog[0]?.detail,
        tone: 'success',
      });
    } else {
      get().pushToast({
        title: 'Terminal Barang Belum Dapat Dibangun',
        message: 'Periksa syarat R&D Terminal Barang, status koridor stasiun, dan saldo kas.',
        tone: 'warning',
      });
    }
  },
  acceptFreightContract: (contractId) => {
    const { game } = get();
    if (!game) return;
    const next = acceptFreightContractAction(game, contractId);
    if (next !== game) {
      sfx.milestone();
      persistIfNeeded(next, true);
      set({ game: next });
      get().pushToast({
        title: next.newsLog[0]?.title ?? 'Kontrak Kargo Aktif',
        message: next.newsLog[0]?.detail,
        tone: 'success',
      });
    } else {
      get().pushToast({
        title: 'Kontrak Kargo Belum Tersedia',
        message: 'Buka Ekspansi KA Barang di R&D terlebih dahulu.',
        tone: 'warning',
      });
    }
  },
  updateRouteFreightTariff: (routeId, ratePerTonKm) => {
    const { game } = get();
    if (!game) return;
    const next = updateRouteFreightTariffAction(game, routeId, ratePerTonKm);
    if (next !== game) {
      persistIfNeeded(next, true);
      set({ game: next });
    }
  },
  pushToast: ({ title, message, tone = 'info', durationMs }) => {
    const id = `toast_${Date.now()}_${++toastSeq}`;
    const ttl = durationMs ?? (tone === 'danger' ? 4800 : tone === 'warning' ? 4000 : 3400);
    const item: ToastNotification = {
      id,
      title,
      message,
      tone,
      createdAtMs: Date.now(),
      durationMs: ttl,
    };
    set((s) => ({
      toasts: [item, ...s.toasts].slice(0, 4),
    }));
    const timer = setTimeout(() => {
      toastTimers.delete(id);
      set((s) => ({
        toasts: s.toasts.filter((t) => t.id !== id),
      }));
    }, ttl);
    toastTimers.set(id, timer);
  },
  dismissToast: (id) => {
    const timer = toastTimers.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimers.delete(id);
    }
    set((s) => ({
      toasts: s.toasts.filter((t) => t.id !== id),
    }));
  },
  flashActionLoading: (label, durationMs = 360) => {
    if (actionLoadingTimer) {
      clearTimeout(actionLoadingTimer);
      actionLoadingTimer = null;
    }
    const id = `act_${Date.now()}_${++toastSeq}`;
    set({ actionLoading: { id, label } });
    actionLoadingTimer = setTimeout(() => {
      actionLoadingTimer = null;
      set((s) => (s.actionLoading?.id === id ? { actionLoading: null } : s));
    }, durationMs);
  },

  // === Track, Station, Depo & Emplasemen Dev Map Editor ===
  toggleTrackEditor: (force) => {
    const cur = get().trackEditor;
    const nextActive = force !== undefined ? force : !cur.active;
    sfx.click();
    if (nextActive) {
      // Pause simulation while editing tracks/stations so trains stay safe; clear regular popups.
      // In Dev Mode, automatically ensure all corridors stay unlocked while editing!
      const autoDevUnlock = isDevEditorEnvironment(cur.devWritable);
      set((s) => ({
        ...(s.game && autoDevUnlock
          ? { game: ensureDevNetworkUnlocked(s.game, getActiveMapOverrides(), true) }
          : {}),
        timeSpeedMultiplier: 0,
        activePanel: null,
        selectedTrainId: null,
        selectedStationId: null,
        selectedSegmentId: null,
        stationBubbleStationId: null,
        routeDraftFromId: null,
        trackEditor: {
          ...s.trackEditor,
          active: true,
          draftBuild: null,
          mapOverrideRev: getActiveMapOverridesRev(),
        },
      }));
      // Probe Vite dev middleware availability for 1-click permanent repo saving
      if (typeof fetch === 'function') {
        void fetch('/__dev/map-editor-status')
          .then((r) => (r.ok ? r.json() : null))
          .then((data: { writable?: boolean } | null) => {
            if (data && typeof data.writable === 'boolean') {
              const writable = Boolean(data.writable);
              set((s) => ({
                ...(s.game && writable
                  ? { game: ensureDevNetworkUnlocked(s.game, getActiveMapOverrides(), true) }
                  : {}),
                trackEditor: { ...s.trackEditor, devWritable: writable },
              }));
            }
          })
          .catch(() => {
            set((s) => ({
              trackEditor: { ...s.trackEditor, devWritable: false },
            }));
          });
      }
    } else {
      set((s) => ({
        trackEditor: {
          ...s.trackEditor,
          active: false,
          draftBuild: null,
          selectedWaypointIndex: null,
          selectedSignalId: null,
          highlightRuleId: null,
          vduOpen: false,
          vduPanel: 'none',
          weselDraft: null,
          selectedEmplasemenItem: null,
          emplasemenCanvasMode: 'select',
        },
      }));
    }
  },

  setTrackEditorTool: (tool) => {
    sfx.click();
    set((s) => ({
      trackEditor: {
        ...s.trackEditor,
        tool,
        draftBuild: tool === 'build_track' ? s.trackEditor.draftBuild : null,
        selectedWaypointIndex: null,
        selectedSignalId: null,
        vduOpen: tool === 'emplasemen' ? Boolean(s.trackEditor.selectedStationId) : false,
        weselDraft: tool === 'emplasemen' ? s.trackEditor.weselDraft : null,
        selectedEmplasemenItem: tool === 'emplasemen' ? s.trackEditor.selectedEmplasemenItem : null,
      },
    }));
  },

  selectEditorSegment: (segId) => {
    set((s) => ({
      trackEditor: {
        ...s.trackEditor,
        selectedSegmentId: segId,
        selectedStationId: segId ? null : s.trackEditor.selectedStationId,
        selectedWaypointIndex: null,
        selectedSignalId: null,
        highlightRuleId: null,
        vduOpen: segId ? false : s.trackEditor.vduOpen,
        weselDraft: null,
        selectedEmplasemenItem: null,
      },
    }));
  },

  selectEditorStation: (stationId) => {
    set((s) => {
      const changed = s.trackEditor.selectedStationId !== stationId;
      const autoOpenVdu = Boolean(stationId) && s.trackEditor.tool === 'emplasemen';
      return {
        trackEditor: {
          ...s.trackEditor,
          selectedStationId: stationId,
          selectedSegmentId: stationId ? null : s.trackEditor.selectedSegmentId,
          selectedWaypointIndex: null,
          selectedSignalId: null,
          highlightRuleId: null,
          vduOpen: autoOpenVdu ? true : stationId ? s.trackEditor.vduOpen : false,
          ...(changed
            ? {
                activeEmplasemenDeck: 'ground' as const,
                weselDraft: null,
                selectedEmplasemenItem: null,
              }
            : {}),
        },
      };
    });
  },

  openStationVdu: (stationId, panel) => {
    sfx.click();
    set((s) => {
      const targetId = stationId ?? s.trackEditor.selectedStationId;
      if (!targetId) return s;
      const changed = s.trackEditor.selectedStationId !== targetId;
      return {
        trackEditor: {
          ...s.trackEditor,
          selectedStationId: targetId,
          selectedSegmentId: null,
          vduOpen: true,
          vduPanel: panel !== undefined ? panel : s.trackEditor.vduPanel,
          ...(changed
            ? {
                activeEmplasemenDeck: 'ground' as const,
                weselDraft: null,
                selectedEmplasemenItem: null,
                highlightRuleId: null,
              }
            : {}),
        },
      };
    });
  },

  closeStationVdu: () => {
    sfx.click();
    set((s) => ({
      trackEditor: {
        ...s.trackEditor,
        vduOpen: false,
        weselDraft: null,
      },
    }));
  },

  setVduPanel: (panel) => {
    sfx.click();
    set((s) => ({
      trackEditor: {
        ...s.trackEditor,
        vduPanel: s.trackEditor.vduPanel === panel ? 'none' : panel,
      },
    }));
  },

  setSelectedWaypointIndex: (index) => {
    set((s) => ({
      trackEditor: { ...s.trackEditor, selectedWaypointIndex: index },
    }));
  },

  setSelectedEditorSignalId: (signalId) => {
    set((s) => ({
      trackEditor: { ...s.trackEditor, selectedSignalId: signalId },
    }));
  },

  setHighlightRuleId: (ruleId) => {
    set((s) => ({
      trackEditor: { ...s.trackEditor, highlightRuleId: ruleId },
    }));
  },

  setActiveEmplasemenDeck: (deck) => {
    set((s) => ({
      trackEditor: {
        ...s.trackEditor,
        activeEmplasemenDeck: deck,
        weselDraft: null,
        selectedEmplasemenItem: null,
      },
    }));
  },

  setEmplasemenCanvasMode: (mode) => {
    sfx.click();
    set((s) => ({
      trackEditor: {
        ...s.trackEditor,
        emplasemenCanvasMode: mode,
        weselDraft: null,
        ...(mode !== 'select' ? { selectedEmplasemenItem: null } : {}),
      },
    }));
  },

  setEmplasemenShowGrid: (show) => {
    set((s) => ({
      trackEditor: { ...s.trackEditor, emplasemenShowGrid: show },
    }));
  },

  setEmplasemenToolOption: (patch) => {
    set((s) => ({
      trackEditor: { ...s.trackEditor, ...patch },
    }));
  },

  setWeselDraft: (draft) => {
    set((s) => ({
      trackEditor: { ...s.trackEditor, weselDraft: draft },
    }));
  },

  setSelectedEmplasemenItem: (item) => {
    set((s) => ({
      trackEditor: { ...s.trackEditor, selectedEmplasemenItem: item },
    }));
  },

  syncDepotLayoutAndLeadTrack: (stationId, options) => {
    const { game } = get();
    if (!game || !game.stations[stationId]) return;
    const st = game.stations[stationId];
    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    const nextBundle = cloneMapOverrideBundle(prevBundle);

    const curDbl = isDoubleTrackStation(game, stationId);
    const pCount = getStationPlatformCount(st);
    const freightLevel = (getStationFreightTerminal(game, stationId)?.level ?? 0) as 0 | 1 | 2 | 3;
    const resolved = resolveStationLayoutConfig(st, curDbl, pCount, freightLevel);
    const curLayoutOv: CustomStationEmplasemenOverride = nextBundle.stationLayouts[stationId]
      ? JSON.parse(JSON.stringify(nextBundle.stationLayouts[stationId]))
      : {};

    const nextMainlineMode =
      options.depotMainlineMode ?? curLayoutOv.depotMainlineMode ?? (st.isDepotOnly ? 'auto' : undefined);
    const effectiveDouble = st.isDepotOnly
      ? nextMainlineMode === 'double'
        ? true
        : nextMainlineMode === 'single'
          ? false
          : curDbl
      : curDbl;

    // 1. Update station hasDepot flag
    if (options.disableDepot) {
      if (nextBundle.newStations[stationId]) {
        nextBundle.newStations[stationId] = { ...nextBundle.newStations[stationId], hasDepot: false };
      } else {
        nextBundle.stations[stationId] = { ...(nextBundle.stations[stationId] ?? {}), hasDepot: false };
      }
    } else if (!st.hasDepot) {
      if (nextBundle.newStations[stationId]) {
        nextBundle.newStations[stationId] = { ...nextBundle.newStations[stationId], hasDepot: true };
      } else {
        nextBundle.stations[stationId] = { ...(nextBundle.stations[stationId] ?? {}), hasDepot: true };
      }
    }

    // 2. Resolve next IntegratedDepotSpec
    const baseDepot: CustomIntegratedDepotSpec | null = options.disableDepot
      ? null
      : {
          ...(resolved.integratedDepot
            ? { ...resolved.integratedDepot, sidingLabels: [...resolved.integratedDepot.sidingLabels] }
            : {
                label: `DEPO ${st.code}`,
                connectEnd: st.isDepotOnly ? 'left' : 'right',
                sidingLabels: ['D1', 'D2', 'D3', 'D4'],
                side: 'bottom' as const,
                hasShed: true,
              }),
          ...(curLayoutOv.integratedDepot ?? {}),
          ...(options.depotPatch ?? {}),
        };

    // 3. Rebuild depot siding tracks, ladder wesels, and standalone depot mainlines + crossover!
    const sourceTracks = curLayoutOv.tracks ?? resolved.tracks.map((t) => ({ ...t }));
    const sourceWesels = curLayoutOv.wesels ?? resolved.wesels.map((w) => ({ ...w }));
    const rebuilt = rebuildDepotTracksAndWesels({
      tracks: sourceTracks,
      wesels: sourceWesels,
      depotSpec: baseDepot,
      isDoubleTrack: effectiveDouble,
      isStandaloneDepot: Boolean(st.isDepotOnly),
    });

    nextBundle.stationLayouts[stationId] = {
      ...curLayoutOv,
      ...(nextMainlineMode ? { depotMainlineMode: nextMainlineMode } : {}),
      integratedDepot: baseDepot,
      tracks: rebuilt.tracks,
      platforms:
        curLayoutOv.platforms ??
        resolved.platforms.map((p) => ({ ...p, servesTracks: [...p.servesTracks] })),
      wesels: rebuilt.wesels,
    };

    // 4. Bidirectional Sync: when changing Single <-> Double Track on a Standalone Depo,
    // automatically update connected depot lead segments to match!
    const wantSyncSegs = options.syncConnectedSegments !== false;
    if (
      st.isDepotOnly &&
      wantSyncSegs &&
      (options.depotMainlineMode === 'single' || options.depotMainlineMode === 'double')
    ) {
      const targetSegDouble = options.depotMainlineMode === 'double';
      for (const seg of Object.values(game.segments)) {
        if (seg.fromId !== stationId && seg.toId !== stationId) continue;
        if (nextBundle.newSegments[seg.id]) {
          nextBundle.newSegments[seg.id] = {
            ...nextBundle.newSegments[seg.id],
            isDoubleTrack: targetSegDouble,
            ...(targetSegDouble ? {} : { isDoubleDoubleTrack: false }),
          };
        } else {
          nextBundle.segments[seg.id] = {
            ...(nextBundle.segments[seg.id] ?? {}),
            isDoubleTrack: targetSegDouble,
            ...(targetSegDouble ? {} : { isDoubleDoubleTrack: false }),
          };
        }
      }
    }

    setActiveMapOverrides(nextBundle, true);
    invalidateEmplasemenGeometryCaches();
    const nextGame = applyMapOverridesToGameState(game, nextBundle);
    persistIfNeeded(nextGame, false);
    sfx.click();
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
        redoStack: [],
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
  },

  pushTrackEditorUndoSnapshot: () => {
    const snap = cloneMapOverrideBundle(getActiveMapOverrides());
    set((s) => ({
      trackEditor: {
        ...s.trackEditor,
        undoStack: [...s.trackEditor.undoStack.slice(-49), snap],
        redoStack: [],
      },
    }));
  },

  updateSegmentOverride: (segId, patch, pushUndo = true) => {
    const { game } = get();
    if (!game || !game.segments[segId]) return;
    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    const nextBundle = cloneMapOverrideBundle(prevBundle);
    const curSeg = game.segments[segId];

    const normalizedPatch: Partial<SegmentMapOverride> = { ...patch };
    if (normalizedPatch.isDoubleDoubleTrack === true) {
      normalizedPatch.isDoubleTrack = true;
    } else if (normalizedPatch.isDoubleTrack === false) {
      normalizedPatch.isDoubleDoubleTrack = false;
    }
    if (normalizedPatch.waypoints !== undefined && normalizedPatch.distanceKm === undefined) {
      const fromSt = game.stations[curSeg.fromId];
      const toSt = game.stations[curSeg.toId];
      if (fromSt && toSt) {
        normalizedPatch.distanceKm = computeHaversinePolylineKm(
          fromSt,
          normalizedPatch.waypoints,
          toSt
        );
      }
    }

    if (nextBundle.newSegments[segId]) {
      const target = { ...nextBundle.newSegments[segId] };
      if (normalizedPatch.waypoints !== undefined) {
        target.waypoints = normalizedPatch.waypoints.map(([a, b]) => [a, b] as [number, number]);
      }
      if (normalizedPatch.curveTension !== undefined) target.curveTension = normalizedPatch.curveTension;
      if (normalizedPatch.preserveWaypoints !== undefined) {
        target.preserveWaypoints = normalizedPatch.preserveWaypoints;
      }
      if (normalizedPatch.distanceKm !== undefined) target.distanceKm = normalizedPatch.distanceKm;
      if (normalizedPatch.maxSpeedKmh !== undefined) target.maxSpeedKmh = normalizedPatch.maxSpeedKmh;
      if (normalizedPatch.curveSpeedLimitKmh === null) delete target.curveSpeedLimitKmh;
      else if (normalizedPatch.curveSpeedLimitKmh !== undefined) {
        target.curveSpeedLimitKmh = normalizedPatch.curveSpeedLimitKmh;
      }
      if (normalizedPatch.isDoubleTrack !== undefined) target.isDoubleTrack = normalizedPatch.isDoubleTrack;
      if (normalizedPatch.isDoubleDoubleTrack !== undefined) {
        target.isDoubleDoubleTrack = normalizedPatch.isDoubleDoubleTrack;
      }
      if (normalizedPatch.isElectrified !== undefined) target.isElectrified = normalizedPatch.isElectrified;
      if (normalizedPatch.grade !== undefined) target.grade = normalizedPatch.grade;
      if (normalizedPatch.unlocked !== undefined) target.unlocked = normalizedPatch.unlocked;
      if (normalizedPatch.accessPolicy === null) delete target.accessPolicy;
      else if (normalizedPatch.accessPolicy !== undefined) target.accessPolicy = normalizedPatch.accessPolicy;
      if (normalizedPatch.customBlockSignals !== undefined) {
        target.customBlockSignals = normalizedPatch.customBlockSignals
          .map((s) => ({ ...s }))
          .sort((a, b) => a.progress01 - b.progress01);
      }
      if (normalizedPatch.customSpeedZones !== undefined) {
        target.customSpeedZones = normalizedPatch.customSpeedZones.map((z) => ({ ...z }));
      }
      nextBundle.newSegments[segId] = target;
    } else {
      nextBundle.segments[segId] = {
        ...(nextBundle.segments[segId] ?? {}),
        ...normalizedPatch,
      };
    }

    setActiveMapOverrides(nextBundle, true);
    invalidateEmplasemenGeometryCaches(segId);
    let nextGame = ensureDevNetworkUnlocked(
      applyMapOverridesToGameState(game, nextBundle),
      nextBundle,
      isDevEditorEnvironment(get().trackEditor.devWritable)
    );

    // Reverse Bidirectional Sync: if a segment's Single/Double Track changed and connects to a Standalone Depo,
    // automatically sync that Depo's mainline tracks (`L1` <-> `L1/L2`), crossover & D1..Dn ladder wesels!
    if (normalizedPatch.isDoubleTrack !== undefined) {
      let syncedDepot = false;
      for (const epId of [curSeg.fromId, curSeg.toId]) {
        const epSt = nextGame.stations[epId];
        if (!epSt?.isDepotOnly) continue;
        const targetDouble = isDoubleTrackStation(nextGame, epId);
        const epLayoutOv = nextBundle.stationLayouts[epId]
          ? JSON.parse(JSON.stringify(nextBundle.stationLayouts[epId]))
          : {};
        const epResolved = resolveStationLayoutConfig(
          epSt,
          targetDouble,
          getStationPlatformCount(epSt),
          0
        );
        const depSpec: CustomIntegratedDepotSpec = epLayoutOv.integratedDepot ??
          epResolved.integratedDepot ?? {
            label: `DEPO ${epSt.code}`,
            connectEnd: 'left',
            sidingLabels: ['D1', 'D2', 'D3', 'D4'],
            side: 'bottom',
            hasShed: true,
          };
        const rebuilt = rebuildDepotTracksAndWesels({
          tracks: epLayoutOv.tracks ?? epResolved.tracks,
          wesels: epLayoutOv.wesels ?? epResolved.wesels,
          depotSpec: depSpec,
          isDoubleTrack: targetDouble,
          isStandaloneDepot: true,
        });
        nextBundle.stationLayouts[epId] = {
          ...epLayoutOv,
          depotMainlineMode: targetDouble ? 'double' : 'single',
          integratedDepot: depSpec,
          tracks: rebuilt.tracks,
          wesels: rebuilt.wesels,
        };
        syncedDepot = true;
      }
      if (syncedDepot) {
        setActiveMapOverrides(nextBundle, true);
        invalidateEmplasemenGeometryCaches();
        nextGame = applyMapOverridesToGameState(game, nextBundle);
      }
    }

    persistIfNeeded(nextGame, false);
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        undoStack: pushUndo
          ? [...s.trackEditor.undoStack.slice(-49), prevBundle]
          : s.trackEditor.undoStack,
        redoStack: pushUndo ? [] : s.trackEditor.redoStack,
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
  },

  resetSegmentToDefault: (segId) => {
    const { game } = get();
    if (!game) return;
    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    const nextBundle = cloneMapOverrideBundle(prevBundle);
    delete nextBundle.segments[segId];
    setActiveMapOverrides(nextBundle, true);
    invalidateEmplasemenGeometryCaches(segId);
    const nextGame = rebuildGameWithMapOverrides(
      game,
      nextBundle,
      isDevEditorEnvironment(get().trackEditor.devWritable)
    );
    persistIfNeeded(nextGame, false);
    sfx.click();
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        selectedWaypointIndex: null,
        selectedSignalId: null,
        undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
        redoStack: [],
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
  },

  deleteCustomSegment: (segId) => {
    const { game } = get();
    if (!game || !game.segments[segId]) return;
    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    const nextBundle = cloneMapOverrideBundle(prevBundle);
    if (nextBundle.newSegments[segId]) {
      delete nextBundle.newSegments[segId];
    } else if (!nextBundle.deletedSegmentIds.includes(segId)) {
      nextBundle.deletedSegmentIds.push(segId);
    }
    delete nextBundle.segments[segId];
    setActiveMapOverrides(nextBundle, true);
    invalidateEmplasemenGeometryCaches();
    const nextGame = rebuildGameWithMapOverrides(
      game,
      nextBundle,
      isDevEditorEnvironment(get().trackEditor.devWritable)
    );
    persistIfNeeded(nextGame, true);
    sfx.click();
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        selectedSegmentId:
          s.trackEditor.selectedSegmentId === segId ? null : s.trackEditor.selectedSegmentId,
        selectedWaypointIndex: null,
        selectedSignalId: null,
        undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
        redoStack: [],
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
    get().pushToast({
      title: 'Petak Jalur Dihapus',
      message: `Segmen ${segId} telah dihapus dari peta aktif (Ctrl+Z untuk batalkan).`,
      tone: 'info',
    });
  },

  updateStationOverride: (stationId, patch, pushUndo = true) => {
    const { game } = get();
    if (!game || !game.stations[stationId]) return;
    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    const nextBundle = cloneMapOverrideBundle(prevBundle);

    if (nextBundle.newStations[stationId]) {
      const target = { ...nextBundle.newStations[stationId] };
      if (patch.lat !== undefined) target.lat = patch.lat;
      if (patch.lng !== undefined) target.lng = patch.lng;
      if (patch.name !== undefined) target.name = patch.name;
      if (patch.code !== undefined) target.code = patch.code;
      if (patch.stationClass !== undefined) target.stationClass = patch.stationClass;
      if (patch.platformCount !== undefined) target.platformCount = patch.platformCount;
      if (patch.platformLengthM !== undefined) target.platformLengthM = patch.platformLengthM;
      if (patch.hasDepot !== undefined) target.hasDepot = patch.hasDepot;
      if (patch.isDepotOnly !== undefined) target.isDepotOnly = patch.isDepotOnly;
      if (patch.depotType !== undefined) target.depotType = patch.depotType;
      if (patch.dailyDemand !== undefined) target.dailyDemand = patch.dailyDemand;
      if (patch.krlOnly !== undefined) target.krlOnly = patch.krlOnly;
      if (patch.isJunctionNode !== undefined) target.isJunctionNode = patch.isJunctionNode;
      if (patch.stationPolicy === null) delete target.stationPolicy;
      else if (patch.stationPolicy !== undefined) target.stationPolicy = patch.stationPolicy;
      nextBundle.newStations[stationId] = target;
    } else {
      nextBundle.stations[stationId] = {
        ...(nextBundle.stations[stationId] ?? {}),
        ...patch,
      };
    }

    setActiveMapOverrides(nextBundle, true);
    invalidateEmplasemenGeometryCaches();
    const nextGame = applyMapOverridesToGameState(game, nextBundle);
    persistIfNeeded(nextGame, false);
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        undoStack: pushUndo
          ? [...s.trackEditor.undoStack.slice(-49), prevBundle]
          : s.trackEditor.undoStack,
        redoStack: pushUndo ? [] : s.trackEditor.redoStack,
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
  },

  resetStationToDefault: (stationId) => {
    const { game } = get();
    if (!game) return;
    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    const nextBundle = cloneMapOverrideBundle(prevBundle);
    delete nextBundle.stations[stationId];
    delete nextBundle.stationLayouts[stationId];
    setActiveMapOverrides(nextBundle, true);
    invalidateEmplasemenGeometryCaches();
    const nextGame = rebuildGameWithMapOverrides(
      game,
      nextBundle,
      isDevEditorEnvironment(get().trackEditor.devWritable)
    );
    persistIfNeeded(nextGame, false);
    sfx.click();
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        highlightRuleId: null,
        undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
        redoStack: [],
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
  },

  deleteCustomStation: (stationId) => {
    const { game } = get();
    if (!game || !game.stations[stationId]) return;
    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    const nextBundle = cloneMapOverrideBundle(prevBundle);
    // Remove incident segments first so no dangling segment remains
    for (const seg of Object.values(game.segments)) {
      if (seg.fromId === stationId || seg.toId === stationId) {
        if (nextBundle.newSegments[seg.id]) delete nextBundle.newSegments[seg.id];
        else if (!nextBundle.deletedSegmentIds.includes(seg.id)) {
          nextBundle.deletedSegmentIds.push(seg.id);
        }
        delete nextBundle.segments[seg.id];
      }
    }
    if (nextBundle.newStations[stationId]) {
      delete nextBundle.newStations[stationId];
    } else if (!nextBundle.deletedStationIds.includes(stationId)) {
      nextBundle.deletedStationIds.push(stationId);
    }
    delete nextBundle.stations[stationId];
    delete nextBundle.stationLayouts[stationId];

    setActiveMapOverrides(nextBundle, true);
    invalidateEmplasemenGeometryCaches();
    const nextGame = rebuildGameWithMapOverrides(
      game,
      nextBundle,
      isDevEditorEnvironment(get().trackEditor.devWritable)
    );
    persistIfNeeded(nextGame, true);
    sfx.click();
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        selectedStationId:
          s.trackEditor.selectedStationId === stationId ? null : s.trackEditor.selectedStationId,
        highlightRuleId: null,
        undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
        redoStack: [],
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
    get().pushToast({
      title: 'Simpul / Stasiun Dihapus',
      message: `Stasiun ${stationId} dan segmen terkait telah dihapus (Ctrl+Z untuk batalkan).`,
      tone: 'info',
    });
  },

  moveStationCoords: (stationId, lat, lng, pushUndo = false) => {
    const roundedLat = Number(lat.toFixed(5));
    const roundedLng = Number(lng.toFixed(5));
    get().updateStationOverride(stationId, { lat: roundedLat, lng: roundedLng }, pushUndo);
  },

  updateStationEmplasemenOverride: (stationId, updater, pushUndo = true) => {
    const { game } = get();
    if (!game || !game.stations[stationId]) return;
    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    const nextBundle = cloneMapOverrideBundle(prevBundle);
    const curLayout: CustomStationEmplasemenOverride = nextBundle.stationLayouts[stationId]
      ? JSON.parse(JSON.stringify(nextBundle.stationLayouts[stationId]))
      : {};
    const updated = updater(curLayout);
    if (updated === null || Object.keys(updated).length === 0) {
      delete nextBundle.stationLayouts[stationId];
    } else {
      nextBundle.stationLayouts[stationId] = updated;
    }
    setActiveMapOverrides(nextBundle, true);
    invalidateEmplasemenGeometryCaches();
    // Clone stations map reference so React/Pixi consumers notice layout revision & persist slot-embedded overrides!
    const nextGame: GameState = {
      ...game,
      stations: { ...game.stations },
      embeddedMapOverrides: hasAnyMapOverrides(nextBundle)
        ? cloneMapOverrideBundle(nextBundle)
        : undefined,
    };
    persistIfNeeded(nextGame, false);
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        undoStack: pushUndo
          ? [...s.trackEditor.undoStack.slice(-49), prevBundle]
          : s.trackEditor.undoStack,
        redoStack: pushUndo ? [] : s.trackEditor.redoStack,
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
  },

  setAddStationPreset: (patch) => {
    set((s) => ({
      trackEditor: {
        ...s.trackEditor,
        addStationPreset: { ...s.trackEditor.addStationPreset, ...patch },
      },
    }));
  },

  updateDraftBuildOptions: (patch) => {
    set((s) => {
      const nextDefaults = { ...s.trackEditor.buildDefaults, ...patch };
      if (patch.isDoubleDoubleTrack === true) nextDefaults.isDoubleTrack = true;
      if (patch.isDoubleTrack === false) nextDefaults.isDoubleDoubleTrack = false;
      const nextDraft = s.trackEditor.draftBuild
        ? {
            ...s.trackEditor.draftBuild,
            isDoubleTrack: nextDefaults.isDoubleTrack,
            isDoubleDoubleTrack: nextDefaults.isDoubleDoubleTrack,
            isElectrified: nextDefaults.isElectrified,
            maxSpeedKmh: nextDefaults.maxSpeedKmh,
            grade: nextDefaults.grade,
            curveTension: nextDefaults.curveTension,
            accessPolicy: nextDefaults.accessPolicy,
          }
        : null;
      return {
        trackEditor: {
          ...s.trackEditor,
          buildDefaults: nextDefaults,
          draftBuild: nextDraft,
        },
      };
    });
  },

  setTrackBuildMode: (mode) => {
    sfx.click();
    set((s) => ({
      trackEditor: {
        ...s.trackEditor,
        buildMode: mode,
        draftBuild:
          mode === 'upgrade' || mode === 'bulldoze'
            ? null
            : s.trackEditor.draftBuild
              ? { ...s.trackEditor.draftBuild, curvePivotGeo: undefined }
              : null,
      },
    }));
  },

  toggleTrackBuildSnap: (key) => {
    sfx.click();
    set((s) => ({
      trackEditor: {
        ...s.trackEditor,
        buildSnapping: {
          ...s.trackEditor.buildSnapping,
          [key]: !s.trackEditor.buildSnapping[key],
        },
      },
    }));
  },

  startDraftTrackFromStation: (stationId, tangentIso) => {
    const { game, trackEditor } = get();
    if (!game || !game.stations[stationId]) return;
    sfx.click();
    set((s) => ({
      trackEditor: {
        ...s.trackEditor,
        draftBuild: {
          fromStationId: stationId,
          ...(tangentIso ? { fromTangentIso: tangentIso } : {}),
          waypoints: [],
          ...trackEditor.buildDefaults,
        },
      },
    }));
  },

  startDraftTrackFromSegmentSplit: (segId, progress01, geo, tangentIso) => {
    const { game, trackEditor } = get();
    if (!game || !game.segments[segId]) return;
    sfx.click();
    set((s) => ({
      trackEditor: {
        ...s.trackEditor,
        draftBuild: {
          fromSplit: { segId, progress01, geo },
          ...(tangentIso ? { fromTangentIso: tangentIso } : {}),
          waypoints: [],
          ...trackEditor.buildDefaults,
        },
      },
    }));
  },

  startDraftTrackFromPoint: (geo, tangentIso) => {
    const { game, trackEditor } = get();
    if (!game) return;
    sfx.click();
    set((s) => ({
      trackEditor: {
        ...s.trackEditor,
        draftBuild: {
          fromFreeGeo: { lat: Number(geo.lat.toFixed(5)), lng: Number(geo.lng.toFixed(5)) },
          ...(tangentIso ? { fromTangentIso: tangentIso } : {}),
          waypoints: [],
          ...trackEditor.buildDefaults,
        },
      },
    }));
  },

  setDraftCurvePivot: (geo) => {
    sfx.click();
    set((s) => {
      if (!s.trackEditor.draftBuild) return s;
      return {
        trackEditor: {
          ...s.trackEditor,
          draftBuild: {
            ...s.trackEditor.draftBuild,
            curvePivotGeo: geo
              ? { lat: Number(geo.lat.toFixed(5)), lng: Number(geo.lng.toFixed(5)) }
              : undefined,
          },
        },
      };
    });
  },

  addDraftTrackWaypoint: (geo) => {
    set((s) => {
      if (!s.trackEditor.draftBuild) return s;
      return {
        trackEditor: {
          ...s.trackEditor,
          draftBuild: {
            ...s.trackEditor.draftBuild,
            waypoints: [
              ...s.trackEditor.draftBuild.waypoints,
              [Number(geo.lat.toFixed(5)), Number(geo.lng.toFixed(5))],
            ],
          },
        },
      };
    });
  },

  popDraftTrackWaypoint: () => {
    set((s) => {
      const draft = s.trackEditor.draftBuild;
      if (!draft) return s;
      if (draft.curvePivotGeo) {
        return {
          trackEditor: {
            ...s.trackEditor,
            draftBuild: { ...draft, curvePivotGeo: undefined },
          },
        };
      }
      if (draft.waypoints.length === 0) {
        return { trackEditor: { ...s.trackEditor, draftBuild: null } };
      }
      return {
        trackEditor: {
          ...s.trackEditor,
          draftBuild: {
            ...draft,
            waypoints: draft.waypoints.slice(0, -1),
          },
        },
      };
    });
  },

  commitDraftTrackToStation: (toStationId, overrideWaypoints, _exitTangentIso) => {
    const { game, trackEditor } = get();
    const draft = trackEditor.draftBuild;
    if (!game || !draft || !game.stations[toStationId]) return;
    if (draft.fromStationId === toStationId) return;

    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    let workState = game;
    let workBundle = cloneMapOverrideBundle(prevBundle);
    let fromId = draft.fromStationId;

    if (!fromId && draft.fromSplit) {
      const splitRes = splitSegmentWithNode({
        state: workState,
        bundle: workBundle,
        segId: draft.fromSplit.segId,
        progress01: draft.fromSplit.progress01,
        geo: draft.fromSplit.geo,
        nodeKind: 'junction',
      });
      if (!splitRes) return;
      workState = splitRes.nextState;
      workBundle = splitRes.nextBundle;
      fromId = splitRes.newNode.id;
    } else if (!fromId && draft.fromFreeGeo) {
      const suffix = String(Math.floor(Date.now() % 100_000)).padStart(3, '0');
      let startNodeId = `JNC_END_${suffix}`;
      while (workState.stations[startNodeId]) startNodeId = `${startNodeId}_A`;
      const startNode: Station = {
        id: startNodeId,
        code: `U${suffix.slice(-3)}`,
        name: `Ujung Rel ${suffix.slice(-3)}`,
        daop: workState.stations[toStationId]?.daop ?? 'Jakarta I',
        stationClass: 'kecil',
        lat: Number(draft.fromFreeGeo.lat.toFixed(5)),
        lng: Number(draft.fromFreeGeo.lng.toFixed(5)),
        isMajorHub: false,
        hasDepot: false,
        platformLengthM: 220,
        platformCount: 2,
        maxPlatformCount: 2,
        dailyDemand: 0,
        terrain: 'urban',
        unlocked: true,
        isJunctionNode: true,
        stationPolicy: {
          allowedPassThrough: ['intercity', 'commuter', 'freight'],
          allowedStopping: [],
        },
      };
      workBundle.newStations[startNode.id] = startNode;
      workState = { ...workState, stations: { ...workState.stations, [startNode.id]: startNode } };
      fromId = startNode.id;
    }
    if (!fromId || fromId === toStationId) return;

    const fromSt = workState.stations[fromId];
    const toSt = workState.stations[toStationId];
    if (!fromSt || !toSt) return;

    const finalWaypoints = overrideWaypoints ?? draft.waypoints;
    const newSeg = buildCustomTrackSegment({
      fromSt,
      toSt,
      waypoints: finalWaypoints,
      isDoubleTrack: draft.isDoubleTrack,
      isDoubleDoubleTrack: draft.isDoubleDoubleTrack,
      isElectrified: draft.isElectrified,
      maxSpeedKmh: draft.maxSpeedKmh,
      grade: draft.grade,
      curveTension: draft.curveTension,
      accessPolicy: draft.accessPolicy,
    });
    workBundle.newSegments[newSeg.id] = newSeg;

    // Auto-sync any connected Standalone Depo when attaching a double-track lead segment!
    const draftStateWithSeg: GameState = {
      ...workState,
      segments: { ...workState.segments, [newSeg.id]: newSeg },
    };
    for (const epSt of [fromSt, toSt]) {
      if (!epSt.isDepotOnly) continue;
      const targetDouble = isDoubleTrackStation(draftStateWithSeg, epSt.id);
      const epLayoutOv = workBundle.stationLayouts[epSt.id]
        ? JSON.parse(JSON.stringify(workBundle.stationLayouts[epSt.id]))
        : {};
      if (targetDouble && epLayoutOv.depotMainlineMode !== 'double') {
        const epResolved = resolveStationLayoutConfig(
          epSt,
          targetDouble,
          getStationPlatformCount(epSt),
          0
        );
        const depSpec: CustomIntegratedDepotSpec = epLayoutOv.integratedDepot ??
          epResolved.integratedDepot ?? {
            label: `DEPO ${epSt.code}`,
            connectEnd: 'left',
            sidingLabels: ['D1', 'D2', 'D3', 'D4'],
            side: 'bottom',
            hasShed: true,
          };
        const rebuilt = rebuildDepotTracksAndWesels({
          tracks: epLayoutOv.tracks ?? epResolved.tracks,
          wesels: epLayoutOv.wesels ?? epResolved.wesels,
          depotSpec: depSpec,
          isDoubleTrack: true,
          isStandaloneDepot: true,
        });
        workBundle.stationLayouts[epSt.id] = {
          ...epLayoutOv,
          depotMainlineMode: 'double',
          integratedDepot: depSpec,
          tracks: rebuilt.tracks,
          wesels: rebuilt.wesels,
        };
      }
    }

    setActiveMapOverrides(workBundle, true);
    invalidateEmplasemenGeometryCaches();
    const nextGame: GameState = ensureDevNetworkUnlocked(
      repairBrokenRoutesAndTrainsets(draftStateWithSeg),
      workBundle,
      isDevEditorEnvironment(get().trackEditor.devWritable)
    );
    persistIfNeeded(nextGame, true);
    sfx.coin();
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        draftBuild: null,
        selectedSegmentId: newSeg.id,
        selectedStationId: null,
        selectedWaypointIndex: null,
        undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
        redoStack: [],
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
    get().pushToast({
      title: 'Jalur Baru Tersambung!',
      message: `${fromSt.code} – ${toSt.code} (${newSeg.distanceKm} km) siap dilalui kereta.`,
      tone: 'success',
    });
  },

  commitDraftTrackToSegmentSplit: (toSegId, progress01, geo, overrideWaypoints, _exitTangentIso) => {
    const { game, trackEditor } = get();
    const draft = trackEditor.draftBuild;
    if (!game || !draft || !game.segments[toSegId]) return;

    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    let workState = game;
    let workBundle = cloneMapOverrideBundle(prevBundle);
    let fromId = draft.fromStationId;
    let targetSegId = toSegId;
    let targetProg = progress01;

    // 1. If started on Track 1 mid-point, split Track 1 first with a pure junction wesel!
    if (!fromId && draft.fromSplit) {
      const split1 = splitSegmentWithNode({
        state: workState,
        bundle: workBundle,
        segId: draft.fromSplit.segId,
        progress01: draft.fromSplit.progress01,
        geo: draft.fromSplit.geo,
        nodeKind: 'junction',
      });
      if (!split1) return;
      workState = split1.nextState;
      workBundle = split1.nextBundle;
      fromId = split1.newNode.id;

      // Edge case: connecting two points on the SAME original segment (bypass loop!)
      if (targetSegId === draft.fromSplit.segId) {
        const t1 = Math.max(0.06, Math.min(0.94, draft.fromSplit.progress01));
        if (Math.abs(targetProg - t1) < 0.05) return;
        if (targetProg < t1) {
          targetSegId = split1.segA.id;
          targetProg = Math.max(0.08, Math.min(0.92, targetProg / t1));
        } else {
          targetSegId = split1.segB.id;
          targetProg = Math.max(0.08, Math.min(0.92, (targetProg - t1) / Math.max(0.05, 1 - t1)));
        }
      }
    } else if (!fromId && draft.fromFreeGeo) {
      const suffix = String(Math.floor(Date.now() % 100_000)).padStart(3, '0');
      let startNodeId = `JNC_END_${suffix}`;
      while (workState.stations[startNodeId]) startNodeId = `${startNodeId}_A`;
      const startNode: Station = {
        id: startNodeId,
        code: `U${suffix.slice(-3)}`,
        name: `Ujung Rel ${suffix.slice(-3)}`,
        daop: 'Jakarta I',
        stationClass: 'kecil',
        lat: Number(draft.fromFreeGeo.lat.toFixed(5)),
        lng: Number(draft.fromFreeGeo.lng.toFixed(5)),
        isMajorHub: false,
        hasDepot: false,
        platformLengthM: 220,
        platformCount: 2,
        maxPlatformCount: 2,
        dailyDemand: 0,
        terrain: 'urban',
        unlocked: true,
        isJunctionNode: true,
        stationPolicy: {
          allowedPassThrough: ['intercity', 'commuter', 'freight'],
          allowedStopping: [],
        },
      };
      workBundle.newStations[startNode.id] = startNode;
      workState = { ...workState, stations: { ...workState.stations, [startNode.id]: startNode } };
      fromId = startNode.id;
    }
    if (!fromId) return;

    // 2. Split Track 2 with a pure junction wesel (no bulky station/platforms!)
    const split2 = splitSegmentWithNode({
      state: workState,
      bundle: workBundle,
      segId: targetSegId,
      progress01: targetProg,
      geo,
      nodeKind: 'junction',
    });
    if (!split2) return;
    workState = split2.nextState;
    workBundle = split2.nextBundle;
    const toId = split2.newNode.id;
    const fromSt = workState.stations[fromId];
    const toSt = workState.stations[toId];
    if (!fromSt || !toSt) return;

    // 3. Build the connecting curve chord ("belokan jalur saja") between the two junctions
    const finalWaypoints = overrideWaypoints ?? draft.waypoints;
    const chordSeg = buildCustomTrackSegment({
      fromSt,
      toSt,
      waypoints: finalWaypoints,
      isDoubleTrack: draft.isDoubleTrack,
      isDoubleDoubleTrack: draft.isDoubleDoubleTrack,
      isElectrified: draft.isElectrified,
      maxSpeedKmh: draft.maxSpeedKmh,
      grade: draft.grade,
      curveTension: draft.curveTension,
      accessPolicy: draft.accessPolicy,
    });
    workBundle.newSegments[chordSeg.id] = chordSeg;

    setActiveMapOverrides(workBundle, true);
    invalidateEmplasemenGeometryCaches();
    const nextGame: GameState = ensureDevNetworkUnlocked(
      repairBrokenRoutesAndTrainsets({
        ...workState,
        segments: { ...workState.segments, [chordSeg.id]: chordSeg },
      }),
      workBundle,
      isDevEditorEnvironment(get().trackEditor.devWritable)
    );
    persistIfNeeded(nextGame, true);
    sfx.coin();
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        draftBuild: null,
        selectedSegmentId: chordSeg.id,
        selectedStationId: null,
        selectedWaypointIndex: null,
        undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
        redoStack: [],
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
    get().pushToast({
      title: 'Jalur Belokan / Penghubung Terbentuk!',
      message: `Percabangan ${fromSt.code} ↔ ${toSt.code} (${chordSeg.distanceKm} km) tersambung otomatis.`,
      tone: 'success',
    });
  },

  commitDraftTrackToPoint: (geo, overrideWaypoints, exitTangentIso) => {
    const { game, trackEditor } = get();
    const draft = trackEditor.draftBuild;
    if (!game || !draft) return;

    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    let workState = game;
    let workBundle = cloneMapOverrideBundle(prevBundle);
    let fromId = draft.fromStationId;

    if (!fromId && draft.fromSplit) {
      const splitRes = splitSegmentWithNode({
        state: workState,
        bundle: workBundle,
        segId: draft.fromSplit.segId,
        progress01: draft.fromSplit.progress01,
        geo: draft.fromSplit.geo,
        nodeKind: 'junction',
      });
      if (!splitRes) return;
      workState = splitRes.nextState;
      workBundle = splitRes.nextBundle;
      fromId = splitRes.newNode.id;
    } else if (!fromId && draft.fromFreeGeo) {
      const sfxId = String(Math.floor(Date.now() % 100_000)).padStart(3, '0');
      let startNodeId = `JNC_START_${sfxId}`;
      while (workState.stations[startNodeId]) startNodeId = `${startNodeId}_A`;
      const startNode: Station = {
        id: startNodeId,
        code: `U${sfxId.slice(-3)}`,
        name: `Ujung Rel ${sfxId.slice(-3)}`,
        daop: 'Jakarta I',
        stationClass: 'kecil',
        lat: Number(draft.fromFreeGeo.lat.toFixed(5)),
        lng: Number(draft.fromFreeGeo.lng.toFixed(5)),
        isMajorHub: false,
        hasDepot: false,
        platformLengthM: 220,
        platformCount: 2,
        maxPlatformCount: 2,
        dailyDemand: 0,
        terrain: 'urban',
        unlocked: true,
        isJunctionNode: true,
        stationPolicy: {
          allowedPassThrough: ['intercity', 'commuter', 'freight'],
          allowedStopping: [],
        },
      };
      workBundle.newStations[startNode.id] = startNode;
      workState = { ...workState, stations: { ...workState.stations, [startNode.id]: startNode } };
      fromId = startNode.id;
    }
    if (!fromId) return;

    const fromSt = workState.stations[fromId];
    if (!fromSt) return;

    // Create a clean track-endpoint node at `geo` so the player can immediately continue chaining from it!
    const endSuffix = String(Math.floor((Date.now() + 17) % 100_000)).padStart(3, '0');
    let endNodeId = `JNC_END_${endSuffix}`;
    while (workState.stations[endNodeId]) endNodeId = `${endNodeId}_B`;
    const endNode: Station = {
      id: endNodeId,
      code: `U${endSuffix.slice(-3)}`,
      name: `Ujung Rel ${endSuffix.slice(-3)}`,
      daop: fromSt.daop || 'Jakarta I',
      stationClass: 'kecil',
      lat: Number(geo.lat.toFixed(5)),
      lng: Number(geo.lng.toFixed(5)),
      isMajorHub: false,
      hasDepot: false,
      platformLengthM: 220,
      platformCount: 2,
      maxPlatformCount: 2,
      dailyDemand: 0,
      terrain: fromSt.terrain || 'urban',
      unlocked: true,
      isJunctionNode: true,
      stationPolicy: {
        allowedPassThrough: ['intercity', 'commuter', 'freight'],
        allowedStopping: [],
      },
    };
    workBundle.newStations[endNode.id] = endNode;
    workState = { ...workState, stations: { ...workState.stations, [endNode.id]: endNode } };

    const finalWaypoints = overrideWaypoints ?? draft.waypoints;
    const newSeg = buildCustomTrackSegment({
      fromSt,
      toSt: endNode,
      waypoints: finalWaypoints,
      isDoubleTrack: draft.isDoubleTrack,
      isDoubleDoubleTrack: draft.isDoubleDoubleTrack,
      isElectrified: draft.isElectrified,
      maxSpeedKmh: draft.maxSpeedKmh,
      grade: draft.grade,
      curveTension: draft.curveTension,
      accessPolicy: draft.accessPolicy,
    });
    workBundle.newSegments[newSeg.id] = newSeg;

    setActiveMapOverrides(workBundle, true);
    invalidateEmplasemenGeometryCaches();
    const nextGame: GameState = ensureDevNetworkUnlocked(
      repairBrokenRoutesAndTrainsets({
        ...workState,
        segments: { ...workState.segments, [newSeg.id]: newSeg },
      }),
      workBundle,
      isDevEditorEnvironment(get().trackEditor.devWritable)
    );
    persistIfNeeded(nextGame, true);
    sfx.click();

    const shouldChain = trackEditor.buildSnapping.autoChain;
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        draftBuild: shouldChain
          ? {
              fromStationId: endNode.id,
              ...(exitTangentIso ? { fromTangentIso: exitTangentIso } : {}),
              waypoints: [],
              ...s.trackEditor.buildDefaults,
            }
          : null,
        selectedSegmentId: newSeg.id,
        selectedStationId: null,
        selectedWaypointIndex: null,
        undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
        redoStack: [],
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
  },

  upgradeSegmentWithBuildDefaults: (segId) => {
    const { game, trackEditor } = get();
    const seg = game?.segments[segId];
    if (!game || !seg) return;
    const def = trackEditor.buildDefaults;
    get().updateSegmentOverride(
      segId,
      {
        isDoubleTrack: def.isDoubleDoubleTrack ? true : def.isDoubleTrack,
        isDoubleDoubleTrack: def.isDoubleDoubleTrack,
        isElectrified: def.isElectrified,
        maxSpeedKmh: def.maxSpeedKmh,
        grade: def.grade,
        ...(def.accessPolicy !== undefined ? { accessPolicy: def.accessPolicy } : {}),
      },
      true
    );
    sfx.coin();
    const trackLabel = def.isDoubleDoubleTrack
      ? '4T DDT'
      : def.isDoubleTrack
        ? '2T Double'
        : '1T Single';
    get().pushToast({
      title: `Jalur Di-Upgrade (${seg.name})`,
      message: `${trackLabel}${def.isElectrified ? ' · LAA' : ''} · ${def.maxSpeedKmh} km/j`,
      tone: 'success',
    });
  },

  cancelDraftTrack: () => {
    set((s) => ({
      trackEditor: { ...s.trackEditor, draftBuild: null },
    }));
  },

  splitSegmentAtPoint: (segId, progress01, geo, nodeKind) => {
    const { game, trackEditor } = get();
    if (!game || !game.segments[segId]) return;
    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    const preset = trackEditor.addStationPreset;
    const res = splitSegmentWithNode({
      state: game,
      bundle: prevBundle,
      segId,
      progress01,
      geo,
      nodeKind,
      stationOptions:
        nodeKind === 'station'
          ? {
              name: preset.name || undefined,
              code: preset.code || undefined,
              stationClass: preset.stationClass,
              hasDepot: preset.hasDepot,
              platformCount: preset.platformCount,
              krlOnly: preset.krlOnly,
            }
          : undefined,
    });
    if (!res) return;

    setActiveMapOverrides(res.nextBundle, true);
    invalidateEmplasemenGeometryCaches();
    const unlockedSplitState = ensureDevNetworkUnlocked(
      res.nextState,
      res.nextBundle,
      isDevEditorEnvironment(get().trackEditor.devWritable)
    );
    persistIfNeeded(unlockedSplitState, true);
    sfx.coin();
    set((s) => ({
      game: unlockedSplitState,
      trackEditor: {
        ...s.trackEditor,
        selectedStationId: res.newNode.id,
        selectedSegmentId: null,
        selectedWaypointIndex: null,
        selectedSignalId: null,
        undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
        redoStack: [],
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
    get().pushToast({
      title:
        nodeKind === 'junction'
          ? `Wesel Percabangan ${res.newNode.code} Dibuat`
          : `Stasiun ${res.newNode.name} Disisipkan di Rel`,
      message: `Segmen terbelah menjadi ${res.segA.distanceKm} km + ${res.segB.distanceKm} km tanpa memutus rute aktif.`,
      tone: 'success',
    });
  },

  addStandaloneStation: (geo) => {
    const { game, trackEditor } = get();
    if (!game) return;
    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    const nextBundle = cloneMapOverrideBundle(prevBundle);
    const preset = trackEditor.addStationPreset;
    const suffix = Math.floor(100 + ((Date.now() + Object.keys(game.stations).length * 29) % 899));
    let id = (preset.code.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '') || `ST_${suffix}`).slice(0, 12);
    while (game.stations[id]) {
      id = `${id}_${suffix % 97}`;
    }
    const code = (preset.code.trim().toUpperCase() || id.slice(0, 4)).slice(0, 5);
    const stClass = preset.stationClass;
    const newStation: Station = {
      id,
      code,
      name: preset.name.trim() || `Stasiun ${code}`,
      daop: 'Jakarta I',
      stationClass: stClass,
      lat: Number(geo.lat.toFixed(5)),
      lng: Number(geo.lng.toFixed(5)),
      isMajorHub: stClass === 'besar',
      hasDepot: preset.hasDepot,
      platformLengthM: stClass === 'besar' ? 360 : stClass === 'menengah' ? 280 : 220,
      platformCount: Math.max(2, Math.min(12, preset.platformCount)),
      maxPlatformCount: stClass === 'besar' ? 12 : stClass === 'menengah' ? 6 : 4,
      dailyDemand: stClass === 'besar' ? 18000 : stClass === 'menengah' ? 6500 : 2200,
      terrain: 'urban',
      unlocked: true,
      ...(preset.krlOnly ? { krlOnly: true } : {}),
    };
    nextBundle.newStations[id] = newStation;
    setActiveMapOverrides(nextBundle, true);
    invalidateEmplasemenGeometryCaches();
    const nextGame: GameState = {
      ...game,
      stations: { ...game.stations, [id]: newStation },
    };
    persistIfNeeded(nextGame, true);
    sfx.coin();
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        selectedStationId: id,
        selectedSegmentId: null,
        undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
        redoStack: [],
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
    get().pushToast({
      title: `Stasiun Baru ${newStation.name} (${newStation.code})`,
      message: newStation.hasDepot
        ? 'Lengkap dengan fasilitas Depo! Sambungkan dengan tool Bangun Rel.'
        : 'Gunakan tool Bangun / Sambung Rel untuk menghubungkan stasiun ini ke jaringan.',
      tone: 'success',
    });
  },

  addStandaloneDepot: (geo, autoConnectTarget) => {
    const { game, trackEditor } = get();
    if (!game) return;
    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    const preset = trackEditor.addStationPreset;
    const res = createStandaloneDepotNode({
      state: game,
      bundle: prevBundle,
      geo,
      name: preset.name || undefined,
      code: preset.code || undefined,
      depotType: preset.depotType,
      sidingCount: preset.depotSidingCount,
      hasShed: preset.depotHasShed,
      isDoubleTrackLead: preset.depotDoubleTrackLead,
      leadMaxSpeedKmh: 50,
      autoConnectTarget: preset.depotAutoConnect ? (autoConnectTarget ?? null) : null,
    });

    setActiveMapOverrides(res.nextBundle, true);
    invalidateEmplasemenGeometryCaches();
    const unlockedSplitState = ensureDevNetworkUnlocked(
      res.nextState,
      res.nextBundle,
      isDevEditorEnvironment(get().trackEditor.devWritable)
    );
    persistIfNeeded(unlockedSplitState, true);
    sfx.coin();
    set((s) => ({
      game: unlockedSplitState,
      trackEditor: {
        ...s.trackEditor,
        selectedStationId: res.newDepot.id,
        selectedSegmentId: null,
        selectedWaypointIndex: null,
        selectedSignalId: null,
        undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
        redoStack: [],
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
    get().pushToast({
      title: `Depo Mandiri ${res.newDepot.name} (${res.newDepot.code}) Dibuat!`,
      message: res.leadSegment
        ? `Otomatis tersambung via jalur akses depo ${res.leadSegment.distanceKm} km (${res.leadSegment.isElectrified ? 'LAA KRL' : 'Non-LAA'}).`
        : 'Klik "+ Bangun Jalur Baru dari Depo" atau tool Bangun Rel untuk menghubungkannya ke lintasan.',
      tone: 'success',
    });
  },

  transferDepotToStation: (fromStationId, toStationId) => {
    const { game } = get();
    if (!game || fromStationId === toStationId) return;
    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    const res = transferDepotFacility({
      state: game,
      bundle: prevBundle,
      fromStationId,
      toStationId,
    });
    if (!res) return;

    setActiveMapOverrides(res.nextBundle, true);
    invalidateEmplasemenGeometryCaches();
    persistIfNeeded(res.nextState, true);
    sfx.coin();
    const fromCode = game.stations[fromStationId]?.code ?? fromStationId;
    const toName = res.nextState.stations[toStationId]?.name ?? toStationId;
    set((s) => ({
      game: res.nextState,
      trackEditor: {
        ...s.trackEditor,
        selectedStationId: toStationId,
        selectedSegmentId: null,
        undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
        redoStack: [],
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
    get().pushToast({
      title: `Depo Dipindahkan ke ${toName}`,
      message: `Fasilitas Depo beserta seluruh armada stabling dari ${fromCode} berhasil dipindahkan.`,
      tone: 'success',
    });
  },

  detachDepotToStandaloneAction: (sourceStationId) => {
    const { game } = get();
    if (!game || !game.stations[sourceStationId]) return;
    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    const res = detachDepotToStandalone({
      state: game,
      bundle: prevBundle,
      sourceStationId,
    });
    if (!res) return;

    setActiveMapOverrides(res.nextBundle, true);
    invalidateEmplasemenGeometryCaches();
    const unlockedSplitState = ensureDevNetworkUnlocked(
      res.nextState,
      res.nextBundle,
      isDevEditorEnvironment(get().trackEditor.devWritable)
    );
    persistIfNeeded(unlockedSplitState, true);
    sfx.coin();
    set((s) => ({
      game: unlockedSplitState,
      trackEditor: {
        ...s.trackEditor,
        tool: 'move_station',
        selectedStationId: res.newDepot.id,
        selectedSegmentId: null,
        undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
        redoStack: [],
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
    get().pushToast({
      title: `${res.newDepot.name} Dipisahkan Jadi Depo Mandiri!`,
      message: `Jalur akses ${res.leadSegment.distanceKm} km otomatis dibuat. Seret Depo bebas di peta dengan tool Geser!`,
      tone: 'success',
    });
  },

  startDepotLeadTrackFrom: (stationId) => {
    const { game } = get();
    if (!game || !game.stations[stationId]) return;
    const st = game.stations[stationId];
    const isKrlCapable =
      st.depotType === 'krl' ||
      st.depotType === 'mixed' ||
      Boolean(st.krlOnly) ||
      ['DP', 'MRI', 'BKD', 'BOO'].includes(st.id);
    const accessPolicy =
      st.depotType === 'krl'
        ? { allowedServices: ['commuter' as const], allowedDirection: 'both' as const }
        : st.depotType === 'intercity'
          ? { allowedServices: ['intercity' as const, 'freight' as const], allowedDirection: 'both' as const }
          : undefined;
    const depLayoutOv = getActiveMapOverrides().stationLayouts[stationId];
    const defaultLeadDouble =
      depLayoutOv?.depotMainlineMode === 'double'
        ? true
        : depLayoutOv?.depotMainlineMode === 'single'
          ? false
          : isDoubleTrackStation(game, stationId);
    set((s) => ({
      trackEditor: {
        ...s.trackEditor,
        tool: 'build_track',
        selectedStationId: null,
        selectedSegmentId: null,
        buildDefaults: {
          ...s.trackEditor.buildDefaults,
          isDoubleTrack: defaultLeadDouble,
          isDoubleDoubleTrack: false,
          isElectrified: isKrlCapable,
          maxSpeedKmh: 50,
          grade: 'flat',
          accessPolicy,
        },
        draftBuild: {
          fromStationId: stationId,
          waypoints: [],
          isDoubleTrack: defaultLeadDouble,
          isDoubleDoubleTrack: false,
          isElectrified: isKrlCapable,
          maxSpeedKmh: 50,
          grade: 'flat',
          curveTension: 0.45,
          accessPolicy,
        },
      },
    }));
    sfx.click();
    get().pushToast({
      title: `Bangun Jalur Akses dari ${st.name}`,
      message: 'Klik lahan untuk lengkungan, lalu klik stasiun atau rel eksisting untuk menyambung wesel percabangan.',
      tone: 'info',
    });
  },

  undoTrackEdit: () => {
    const { game, trackEditor } = get();
    if (!game || trackEditor.undoStack.length === 0) return;
    const currentSnap = cloneMapOverrideBundle(getActiveMapOverrides());
    const targetSnap = trackEditor.undoStack[trackEditor.undoStack.length - 1];
    setActiveMapOverrides(targetSnap, true);
    invalidateEmplasemenGeometryCaches();
    const nextGame = rebuildGameWithMapOverrides(
      game,
      targetSnap,
      isDevEditorEnvironment(trackEditor.devWritable)
    );
    persistIfNeeded(nextGame, false);
    sfx.click();
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        draftBuild: null,
        selectedWaypointIndex: null,
        selectedSignalId: null,
        weselDraft: null,
        selectedEmplasemenItem: null,
        undoStack: s.trackEditor.undoStack.slice(0, -1),
        redoStack: [...s.trackEditor.redoStack.slice(-49), currentSnap],
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
  },

  redoTrackEdit: () => {
    const { game, trackEditor } = get();
    if (!game || trackEditor.redoStack.length === 0) return;
    const currentSnap = cloneMapOverrideBundle(getActiveMapOverrides());
    const targetSnap = trackEditor.redoStack[trackEditor.redoStack.length - 1];
    setActiveMapOverrides(targetSnap, true);
    invalidateEmplasemenGeometryCaches();
    const nextGame = rebuildGameWithMapOverrides(
      game,
      targetSnap,
      isDevEditorEnvironment(trackEditor.devWritable)
    );
    persistIfNeeded(nextGame, false);
    sfx.click();
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        draftBuild: null,
        selectedWaypointIndex: null,
        selectedSignalId: null,
        weselDraft: null,
        selectedEmplasemenItem: null,
        undoStack: [...s.trackEditor.undoStack.slice(-49), currentSnap],
        redoStack: s.trackEditor.redoStack.slice(0, -1),
        mapOverrideRev: getActiveMapOverridesRev(),
      },
    }));
  },

  importMapOverridesJson: (jsonStr) => {
    const { game } = get();
    if (!game) return false;
    try {
      const parsed = JSON.parse(jsonStr);
      const normalized = normalizeMapOverrideBundle(parsed);
      const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
      saveMapOverridesBackup(prevBundle);
      setActiveMapOverrides(normalized, true);
      invalidateEmplasemenGeometryCaches();
      const rebuilt = rebuildGameWithMapOverrides(
        game,
        normalized,
        isDevEditorEnvironment(get().trackEditor.devWritable)
      );
      const nextGame: GameState = {
        ...rebuilt,
        embeddedMapOverrides: hasAnyMapOverrides(normalized)
          ? cloneMapOverrideBundle(normalized)
          : undefined,
      };
      persistIfNeeded(nextGame, true);
      sfx.milestone();
      set((s) => ({
        game: nextGame,
        trackEditor: {
          ...s.trackEditor,
          draftBuild: null,
          selectedSegmentId: null,
          selectedStationId: null,
          selectedWaypointIndex: null,
          selectedSignalId: null,
          undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
          redoStack: [],
          mapOverrideRev: getActiveMapOverridesRev(),
          lastSavedAt: getActiveMapOverrides().updatedAt ?? null,
          backupUpdatedAt: loadMapOverridesBackup()?.updatedAt ?? s.trackEditor.backupUpdatedAt,
        },
      }));
      get().pushToast({
        title: 'Override Peta Berhasil Diimpor!',
        message: 'Seluruh perubahan rel, stasiun, sinyal, dan policy langsung aktif.',
        tone: 'success',
      });
      return true;
    } catch {
      get().pushToast({
        title: 'Format JSON Tidak Valid',
        message: 'Pastikan isi file sesuai skema mapOverrides.json (v1).',
        tone: 'danger',
      });
      return false;
    }
  },

  resetAllMapOverrides: () => {
    const { game } = get();
    if (!game) return;
    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    const backedUp = saveMapOverridesBackup(prevBundle);
    const defaultMap = clearLocalDraftOverrides();
    invalidateEmplasemenGeometryCaches();
    const rebuilt = rebuildGameWithMapOverrides(
      game,
      defaultMap,
      isDevEditorEnvironment(get().trackEditor.devWritable)
    );
    const nextGame: GameState = {
      ...rebuilt,
      embeddedMapOverrides: undefined,
    };
    persistIfNeeded(nextGame, true);
    sfx.click();
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        draftBuild: null,
        selectedSegmentId: null,
        selectedStationId: null,
        selectedWaypointIndex: null,
        selectedSignalId: null,
        highlightRuleId: null,
        weselDraft: null,
        selectedEmplasemenItem: null,
        undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
        redoStack: [],
        mapOverrideRev: getActiveMapOverridesRev(),
        backupUpdatedAt: loadMapOverridesBackup()?.updatedAt ?? s.trackEditor.backupUpdatedAt,
      },
    }));
    get().pushToast({
      title: 'Peta Direset ke Default',
      message: backedUp
        ? 'Backup otomatis tersimpan! Klik "Pulihkan Backup" atau tekan Ctrl+Z kapan saja untuk mengembalikan.'
        : 'Semua editan draft dibersihkan (tekan Ctrl+Z jika ingin mengembalikan).',
      tone: 'info',
    });
  },

  restoreMapOverridesBackup: () => {
    const { game } = get();
    if (!game) return false;
    const backup = loadMapOverridesBackup();
    if (!backup) {
      get().pushToast({
        title: 'Belum Ada Backup Tersimpan',
        message: 'Backup otomatis dibuat sebelum Anda melakukan Reset atau Import JSON.',
        tone: 'warning',
      });
      return false;
    }
    const prevBundle = cloneMapOverrideBundle(getActiveMapOverrides());
    setActiveMapOverrides(backup, true);
    invalidateEmplasemenGeometryCaches();
    const rebuilt = rebuildGameWithMapOverrides(
      game,
      backup,
      isDevEditorEnvironment(get().trackEditor.devWritable)
    );
    const nextGame: GameState = {
      ...rebuilt,
      embeddedMapOverrides: cloneMapOverrideBundle(backup),
    };
    persistIfNeeded(nextGame, true);
    sfx.milestone();
    set((s) => ({
      game: nextGame,
      trackEditor: {
        ...s.trackEditor,
        draftBuild: null,
        selectedSegmentId: null,
        selectedStationId: null,
        selectedWaypointIndex: null,
        selectedSignalId: null,
        weselDraft: null,
        selectedEmplasemenItem: null,
        undoStack: [...s.trackEditor.undoStack.slice(-49), prevBundle],
        redoStack: [],
        mapOverrideRev: getActiveMapOverridesRev(),
        lastSavedAt: getActiveMapOverrides().updatedAt ?? null,
      },
    }));
    get().pushToast({
      title: 'Backup Track Editor Dipulihkan!',
      message: 'Seluruh jalur, stasiun, depo, wesel, dan policy dari backup terakhir kembali aktif.',
      tone: 'success',
    });
    return true;
  },

  saveMapOverridesToRepo: async () => {
    const bundle = getActiveMapOverrides();
    set((s) => ({ trackEditor: { ...s.trackEditor, savingToRepo: true } }));
    try {
      const res = await fetch('/__dev/save-map-overrides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bundle),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(errText || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { ok?: boolean; updatedAt?: string };
      const savedAt = data.updatedAt ?? new Date().toISOString();
      sfx.milestone();
      set((s) => ({
        trackEditor: {
          ...s.trackEditor,
          savingToRepo: false,
          devWritable: true,
          lastSavedAt: savedAt,
        },
      }));
      get().pushToast({
        title: 'Tersimpan Permanen ke Repo!',
        message: 'src/sim/mapOverrides.json berhasil diperbarui dan siap di-commit.',
        tone: 'success',
      });
      return true;
    } catch {
      set((s) => ({
        trackEditor: { ...s.trackEditor, savingToRepo: false, devWritable: false },
      }));
      get().pushToast({
        title: 'Mode Dev Server Tidak Terdeteksi',
        message:
          'Perubahan tetap aman di Draft Browser. Gunakan tombol Export JSON lalu salin ke src/sim/mapOverrides.json.',
        tone: 'warning',
      });
      return false;
    }
  },
}));

// ── Misi utama dan rekor ─────────────────────────────────────────────────

const RECORD_CHECK_INTERVAL_MS = 1_000;
let lastRecordCheckMs = 0;

/**
 * Misi utama dibaca dari keadaan game setiap kali berubah, termasuk saat waktu dijeda.
 * Rekor lebih mahal dihitung, jadi cukup dicek sekali per detik.
 */
function syncCampaign(): void {
  const { game, selectedTrainId, activePanel, fleetInitialTrainId } = useGameStore.getState();
  if (!game?.campaign) return;
  const now = Date.now();

  let next = game;
  const openTrainId = selectedTrainId ?? (activePanel === 'fleet' ? fleetInitialTrainId : null);
  if (openTrainId) next = markTrainDetailSeen(next, openTrainId);

  const advance = advanceCampaign(next, now);
  next = advance.state;
  let recorded: ReturnType<typeof collectRecords>['records'] = [];
  if (advance.events.length > 0 || now - lastRecordCheckMs >= RECORD_CHECK_INTERVAL_MS) {
    lastRecordCheckMs = now;
    const result = collectRecords(next);
    next = result.state;
    recorded = result.records;
  }
  if (next === game) return;

  persistIfNeeded(next, true);
  useGameStore.setState({ game: next });
  announceCampaign(next, advance.events);
  if (recorded.length > 0) {
    const news = next.newsLog[0];
    useGameStore.getState().pushToast({ title: news.title, message: news.detail, tone: 'success' });
    trackGameEvent('records_collected', { count: recorded.length, first: recorded[0].id });
  }
}

function announceCampaign(state: GameState, events: CampaignEvent[]): void {
  const store = useGameStore.getState();
  const home = getHomeStationId(state);
  for (const event of events) {
    if (event.type === 'goal_done') {
      trackGameEvent('campaign_goal_done', {
        goal: event.goalId,
        home,
        sim_minutes: event.simMinutes,
        real_seconds: event.realSeconds,
      });
      if (store.guideSpotlightGoal === event.goalId) useGameStore.setState({ guideSpotlightGoal: null });
    } else if (event.type === 'mission_done') {
      sfx.milestone();
      store.pushToast({
        title: `Misi tuntas: ${event.mission.title}`,
        message:
          event.rewardRp > 0
            ? `+${formatRupiahCompact(event.rewardRp)} masuk kas.`
            : 'Hadiahnya sudah kamu terima lewat misi lama.',
        tone: 'success',
      });
      trackGameEvent('campaign_mission_done', { mission: event.mission.id, home });
    } else {
      useGameStore.setState({ campaignSheet: { chapterDone: event.chapter.chapter }, activePanel: null });
      trackGameEvent('campaign_chapter_done', {
        chapter: event.chapter.chapter,
        home,
        day: Math.floor(state.simTimeSec / 86_400) + 1,
      });
    }
  }
  const nextGoal = state.campaign?.goalId;
  if (nextGoal && events.some((event) => event.type === 'goal_done')) {
    trackGameEvent('campaign_goal_started', { goal: nextGoal, home });
  }
}

useGameStore.subscribe((state, prev) => {
  if (
    state.game !== prev.game ||
    state.selectedTrainId !== prev.selectedTrainId ||
    state.fleetInitialTrainId !== prev.fleetInitialTrainId
  ) {
    syncCampaign();
  }
});
