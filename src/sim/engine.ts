import { getHolidayDemandMultiplier } from './holidaySeason';
import {
  applyDirectionToPsoSubsidy,
  createInitialCampaign,
  doesRecordPayCash,
  countCampaignTrip,
  getCorridorOrderRule,
  isCampaignFeatureOpen,
  isCampaignIntro,
  type CampaignState,
} from './campaign';
import { getDaopNumber } from './daop';
import { getHomeStationDef, getHomeWorkshop } from './homeStations';
import { normalizeLivery } from '../livery/model';
import { advanceCommuter, block as commuterBlock, construction, upkeep as commuterUpkeep } from './commuter';
import {
  DELAY_CAUSE_DEFAULT_LABELS,
  diagnoseTrainDelay,
  recordDelayCause,
  signalHoldReasonToDelayMeta,
} from './delayDiagnostics';
export { diagnoseTrainDelay, recordDelayCause } from './delayDiagnostics';
import { getCorridorDemandWeight } from './demandHistory';
import {
  DEFAULT_DINING_PRESET_ID,
  DINING_MENU_BY_ID,
  DINING_VENDOR_BY_ID,
  STARTER_DINING_VENDOR_ID,
  buildDiningPresetMenuIds,
  createInitialDiningState,
  ensureDiningState,
  getDailyDiningVendorFees,
  getTrainDiningCapacity,
  getTrainEffectiveDiningMenuIds,
} from './diningCatalog';
import {
  CARRIAGE_CATALOG,
  CAREER_MILESTONES,
  INITIAL_PSO_CONTRACTS,
  INITIAL_SEGMENTS,
  INITIAL_STATIONS,
  LOCO_CATALOG,
  MAINTENANCE_RESCUE_CATALOG,
  ROUTE_COLORS,
} from './javaData';
import {
  DYNAMIC_SCENARIOS_BY_ID,
  SCENARIO_COOLDOWN_SIM_SEC,
  evaluateDynamicScenarioTrigger,
  type ScenarioEvalContext,
} from './scenarioEvents';
import {
  createInitialSocialState,
  getSocialSummary,
  handleSocialComplaint,
  launchKolCampaign,
  markSocialPostsRead,
  shouldRunSocialTick,
  stepSocialMediaSimulation,
  type SocialActionOutcome,
} from './netizenEngine';
import type {
  ComplaintActionKind,
  InfluencerId,
  SocialTickSignal,
} from './netizenTypes';
export {
  ELECTRICITY_PRICE_PER_KWH,
  KRL_PSO_MAX_FARE,
  KRL_PSO_MIN_OTP,
  computeCommuterPsoSubsidyPerPax,
  computeEmuSegmentElectricityCost,
  getRecommendedCommuterFare,
  getRecommendedCommuterFares,
  isCommuterRoute,
  isElectricEmuCarriage,
  isElectricEmuLoco,
  isElectricEmuTrain,
  isRouteFullyElectrified,
} from './economy';
import {
  FINANCIAL_CYCLE_DAYS,
  calculateFrequencyMultiplier,
  calculateOvercrowdingPenalty,
  calculateTrackAccessCharge,
  computeConsistMetrics,
  computeDailyInfrastructureUpkeep,
  computeEmuSegmentElectricityCost,
  createDefaultLocalFares,
  estimateSegmentBoarding,
  type SegmentBoardingMemo,
  evaluateContractConsistOrder,
  evaluateRouteDynamicDemand,
  getConsistEconomicsProfile,
  getDailyCommuterDemandVariation,
  getDailyStaffPayroll,
  getMarketRecommendedFares,
  getRecommendedCommuterFares,
  getReputationDemandMultiplier,
  getRequiredStaff,
  getStationCityPopulationProfile,
  getStationCommuterWorkWindow,
  getStationDailyDemandByClass,
  getTimeOfDayMultiplier,
  isCommuterRoute,
  isElectricEmuLoco,
  isElectricEmuTrain,
  isRouteFullyElectrified,
  isStationServedByKrl,
  type StationCommuterWorkWindow,
} from './economy';
import {
  EMERGENCY_FUEL_OVERDRAFT_FLOOR_RP,
  createInitialBankingState,
  ensureBankingState,
  evaluateCreditProfile,
  getEarlyRepaymentCost,
  quoteLoanProduct,
  settleDailyBanking,
  type CreditProfile,
} from './banking';
import {
  GOV_BREACH_COOLDOWN_DAYS,
  createInitialGovCoopState,
  doesRouteServeGovContract,
  doesTrainMeetGovConsist,
  ensureGovCoopState,
  evaluateGovContractEligibility,
  getGovSegmentTacDiscountRatio,
} from './govContracts';
import { settleContractBoard } from './contractBoard';
import { isDeadlineNear, pauseContractClock, resumeContractClock } from './contractClock';
import { evaluateGovMouConditions, settleGovMouLetters } from './govMou';
import {
  PSO_BREACH_REPAY_PCT,
  PSO_RETRY_COOLDOWN_DAYS,
  describePsoTarget,
  evaluatePsoConditions,
  failPsoContract,
  isPsoOverdue,
  startPsoContract,
} from './psoContracts';
import { addClassLeg, addClassTrip, closeClassDay, getSimDay } from './serviceClass';
import {
  DEFAULT_FINANCIAL_POLICY,
  alightManifestAtStation,
  buildAccidentIncident,
  buildLegPassengerManifest,
  computeDelayCompensationStep,
  computeMidTrackBlbCompensation,
  computeRoutePolicyRefund,
  evaluateStationPassengerTransfer,
  findDetourUnlockedPath,
  getFinancialPolicy,
  summarizeManifestCounts,
} from './opsSystems';
import {
  buildLiveBlockOccupancy,
  computeSignalQueuePositions,
  detectDeadlockedTrains,
  getBlockDirectionKey,
  getBlockKey,
  getBlockProgressBoundsForSegment,
  getProgressBlockIndex,
  getProgressBlockIndexForSegment,
  getReservedApproachingPlatformsByStation,
  getSegmentBlockCount,
  isDoubleTrackStation,
  isPlatformTrackDiverging,
  isTrainKrlCorridorUser,
  isWrongLineSingleTrackAvailable,
  wouldCauseSingleTrackDeadlock,
} from './blockSignaling';
export {
  computeNetworkSignalSnapshot,
  detectDeadlockedTrains,
  getBlockDirectionKey,
  getBlockKey,
  getBlockProgressBounds,
  getBlockProgressBoundsForSegment,
  getProgressBlockIndex,
  getProgressBlockIndexForSegment,
  getSegmentBlockBoundaries,
  getSegmentBlockCount,
  isDoubleTrackStation,
  isPlatformTrackDiverging,
  type ActiveRouteLock,
  type BlockDirectionKey,
  type BlockOccupant,
  type NetworkSignalSnapshot,
} from './blockSignaling';
import {
  applyMapOverridesToGameState,
  isConnectingTrack,
  openConnectingTracks,
  resolveMapSegmentIds,
  canServicePassStation,
  canServiceStopAtStation,
  canServiceTraverseSegment,
  evaluateStationTrackRoutingPolicy,
  getActiveMapOverrides,
  toTrainServiceCategory,
} from './mapOverrides';
import {
  getStationStablingTracks,
  getTracksOffLimits,
  isTrackOpenToService,
} from './stationTrackRoles';
import {
  BKS_CKR_SMALL_STATION_IDS,
  DDT_SMALL_STATION_IDS,
  DEPOT_TO_STATION_LEAD_SEC,
  KRL_DEPOT_STATION_IDS,
  MAX_NEARBY_STAGING_DISTANCE_KM,
  NO_DEPOT_STATION_IDS,
  SHORT_LAYOVER_NO_SHUNT_SEC,
  createInitialBalaiYasaMap,
  ensureBalaiYasaMap,
  findAvailableFreightSidingSlot,
  findAvailablePlatformTrack,
  getBalaiYasaAtStation,
  getBekasiCikarangSmallStationPreferredOrder,
  getBekasiStationPreferredOrder,
  getCikarangStationPreferredOrder,
  getDdtSmallStationPreferredOrder,
  getDuriPreferredOrder,
  getJakartaKotaCorridorForbiddenTracks,
  getJakartaKotaCorridorPreferredOrder,
  getJatinegaraPreferredOrder,
  getKampungBandanPreferredOrder,
  getManggaraiStationPreferredOrder,
  getOpposingMainlineTrack,
  getPreferredPlatformOrder,
  getServiceZoneForbiddenTracks,
  getStationMainlineMapping,
  getStationMaxPlatformCount,
  getStationPlatformCount,
  getStationPlatformOccupancy,
  getStationPlatformUpgradeCost,
  hasUnlockedBalaiYasa,
  getStationTrackCount,
  getStraightMainlineTrack,
  getTanahAbangPreferredOrder,
  isDoubleDoubleTrackSegment,
  isKrlDepotStation,
  migrateDaop1InfrastructureAndDepots,
  resolveEffectiveDepotStation,
  resolveEffectiveKrlDepotStation,
  resolveNearestUnlockedBalaiYasa,
  shouldTrainBeInDepot,
  stationSupportsDepotStabling,
  stationUsesRemoteDepot,
} from './facilities';
import {
  resolveApproachAxisSign,
  resolveDepartureAxisSign,
  resolveStraightThroughTrack,
  selectParallelTracks,
} from './trackAlignment';
export { resolveApproachAxisSign, resolveDepartureAxisSign } from './trackAlignment';
export {
  BKS_CKR_SMALL_STATION_IDS,
  DDT_SEGMENT_IDS,
  DDT_SMALL_STATION_IDS,
  KRL_DEPOT_CATALOG,
  KRL_DEPOT_STATION_IDS,
  KRL_ONLY_DEPOT_STATION_IDS,
  NO_DEPOT_STATION_IDS,
  NO_FREIGHT_TERMINAL_STATION_IDS,
  REMOTE_DEPOT_FALLBACK_IDS,
  getEffectiveKrlDepotCatalog,
  getBekasiCikarangSmallStationPreferredOrder,
  getBekasiStationPreferredOrder,
  getCikarangStationPreferredOrder,
  getDdtSmallStationPreferredOrder,
  getDuriPreferredOrder,
  getJakartaKotaCorridorForbiddenTracks,
  getJakartaKotaCorridorPreferredOrder,
  getJatinegaraPreferredOrder,
  getKampungBandanPreferredOrder,
  getManggaraiStationPreferredOrder,
  getOpposingMainlineTrack,
  getPreferredPlatformOrder,
  getStationMainlineMapping,
  getStraightMainlineTrack,
  getTanahAbangPreferredOrder,
  isDoubleDoubleTrackSegment,
  isKrlDepotStation,
  migrateDaop1InfrastructureAndDepots,
  resolveEffectiveDepotStation,
  resolveEffectiveKrlDepotStation,
  stationUsesRemoteDepot,
} from './facilities';
import {
  FREIGHT_COMMODITY_CATALOG,
  FREIGHT_TERMINAL_LEVELS,
  computeFreightHandlingDurationSec,
  createInitialFreightContracts,
  createInitialFreightTerminals,
  createTerminalState,
  ensureFreightContracts,
  ensureFreightTerminals,
  estimateFreightLegLoadAndRevenue,
  findMatchingActiveFreightContract,
  getCompatibleCargoTonsForCommodity,
  getFreightMarketBenchmarkRate,
  getFreightTerminalUpgradeInfo,
  getMinFreightSidingLengthM,
  getStationFreightTerminal,
  isFreightRoute,
  isFreightTrainset,
} from './freight';
export {
  ensureFreightContracts,
  ensureFreightTerminals,
  getFreightMarketBenchmarkRate,
  getFreightTerminalUpgradeInfo,
  getStationFreightTerminal,
  isFreightRoute,
  isFreightTrainset,
  stationAllowsFreightTerminal,
} from './freight';
import {
  DAILY_CHECK_COST_RP,
  DAILY_CHECK_MIN_TURNAROUND_MIN,
  DEFAULT_BALAI_YASA_SLOTS,
  MAX_BALAI_YASA_SLOT_LEVEL,
  MOUNTAIN_MAINT_KM_MULT,
  applyMaintenanceCompletion,
  createInitialTrainMaintenance,
  ensureTrainMaintenanceState,
  estimateSegmentMaintenanceCostRp,
  evaluateTrainMaintenance,
  getBalaiYasaSlotLevel,
  getBalaiYasaSlots,
  getBalaiYasaUpgradeCost,
  getLocoMaintenanceLimits,
  getMaintenanceTierSpec,
  resolveBalaiYasaName,
} from './maintenance';
import {
  JABODETABEK_MAINLINE_PASSTHROUGH_SEGMENTS,
  JABODETABEK_RING_LOCKED_STATION_IDS,
  JABODETABEK_RING_SEGMENT_IDS,
  RESEARCH_NODE_MAP,
  canFulfillResearchComponent,
  canUnlockResearchNode,
  createInitialResearchState,
  getInfrastructureProjectCost,
  getResearchState,
  isCarriageUnlockedByResearch,
  isDoubleTractionUnlocked,
  isExpansionUnlocked,
  isLocoUnlockedByResearch,
} from './researchTree';
export {
  canFulfillResearchComponent,
  getResearchComponentProgress,
  getResearchNodeComponents,
} from './researchTree';
import {
  formatTrainmark,
  getTrainmarkPrefix,
  resolveDepotTrainmarkCode,
  resolveEffectiveCarriageStats,
} from './carriageCustomization';
import type {
  AccidentIncident,
  ActiveLoan,
  BlbReason,
  CarriageCustomConfig,
  CoachBlueprint,
  CompanyProfile,
  CustomLivery,
  DepotInventory,
  FinancialPolicySettings,
  FloatingMapEvent,
  FreightCommodityId,
  GameState,
  GovContractSchemeId,
  GovCoopContract,
  InfraUpkeepBreakdown,
  LiveryStyle,
  LoanProductId,
  ServiceType,
  JourneyChangeKind,
  LocoRepairJob,
  MaintenanceFacility,
  MaintenanceKind,
  NewsLogItem,
  OfflineCatchupReport,
  OtpTripOutcome,
  OtpTripRecord,
  ReputationEvent,
  RescueUnit,
  Route,
  RouteFares,
  RouteFinanceDay,
  RouteSchedule,
  Station,
  StoryBeatId,
  TrackHazard,
  TrackHazardKind,
  TemporarySpeedRestriction,
  TrackSegment,
  TrainDelayDiagnosis,
  TrainDispatchMode,
  TrainMotionPhase,
  TrainPendingTransition,
  TrainStablingLocation,
  Trainset,
} from './types';

export {
  BALAI_YASA_CATALOG,
  DEPOT_TO_STATION_LEAD_SEC,
  MAX_NEARBY_STAGING_DISTANCE_KM,
  SHORT_LAYOVER_NO_SHUNT_SEC,
  STATION_PLATFORM_CONFIG,
  createInitialBalaiYasaMap,
  ensureBalaiYasaMap,
  findAvailablePlatformTrack,
  getBalaiYasaAtStation,
  getBalaiYasaGeoPosition,
  getDepotGeoPosition,
  getStationMaxPlatformCount,
  getStationPlatformCount,
  getStationPlatformOccupancy,
  getStationPlatformUpgradeCost,
  getStarterBalaiYasaId,
  getUnlockedBalaiYasaList,
  hasUnlockedBalaiYasa,
  resolveNearestUnlockedBalaiYasa,
  shouldTrainBeInDepot,
  stationHasMapDepot,
  stationSupportsDepotStabling,
} from './facilities';

export type SoundCue = 'whistle' | 'horn' | 'coin' | 'alert' | 'fuel' | 'milestone';

/** Macro economy calibration multipliers (Balanced Tycoon: 52 corridors ~Rp 203M, 121 double-tracks ~Rp 188M) */
export const CORRIDOR_UNLOCK_COST_MULT = 10;
export const DOUBLE_TRACK_COST_MULT = 5;

export {
  CARRIAGE_GEN_ECONOMICS,
  FINANCIAL_CYCLE_DAYS,
  computeDailyInfrastructureUpkeep,
  getConsistEconomicsProfile,
} from './economy';
export {
  LOAN_PRODUCTS,
  LOAN_PRODUCT_BY_ID,
  createInitialBankingState,
  ensureBankingState,
  evaluateCreditProfile,
  getEarlyRepaymentCost,
  quoteLoanProduct,
  type CreditProfile,
  type LoanQuote,
} from './banking';
export {
  GOV_BREACH_COOLDOWN_DAYS,
  INITIAL_GOV_COOP_CONTRACTS,
  computeGovSchemeTerms,
  createInitialGovCoopState,
  doesRouteServeGovContract,
  ensureGovCoopState,
  findGovContractForSegment,
  getGovCorridorDemandMultiplier,
  getGovSegmentTacDiscountRatio,
  type GovSchemeQuote,
} from './govContracts';

export {
  DAILY_CHECK_COST_RP,
  DAILY_CHECK_MAX_KM,
  PERIODIC_MAINTENANCE_CYCLE,
  MOUNTAIN_MAINT_KM_MULT,
  PA_DURATION_SEC,
  PERIODIC_SERVICE_SPEC,
  createInitialTrainMaintenance,
  ensureTrainMaintenanceState,
  evaluateTrainMaintenance,
  formatMaintenanceRemaining,
  getBalaiYasaSlotLevel,
  getBalaiYasaSlots,
  getBalaiYasaUpgradeCost,
  getLocoMaintenanceLimits,
  getMaintenanceTierSpec,
  resolveBalaiYasaName,
} from './maintenance';

export interface TickResult {
  state: GameState;
  events: FloatingMapEvent[];
  cues: SoundCue[];
}

export function nextRandom(rngState: number): { value: number; nextRng: number } {
  let t = (rngState + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextRng: (rngState + 0x6d2b79f5) | 0 };
}

export function getTempoMultiplier(mode: CompanyProfile['tempoMode']): number {
  return mode === 'easy' ? 4 : 1;
}

export function formatSimClock(simTimeSec: number): { day: number; hhmm: string; hour: number } {
  const day = Math.floor(simTimeSec / 86400) + 1;
  const secInDay = ((simTimeSec % 86400) + 86400) % 86400;
  const hour = Math.floor(secInDay / 3600);
  const minute = Math.floor((secInDay % 3600) / 60);
  const hhmm = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return { day, hhmm, hour };
}

export function formatMinutesHHMM(totalMinutes: number): string {
  const norm = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(norm / 60);
  const mm = norm % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** Formats minutes with overnight day-offset badge when crossing 24:00 (e.g. 1530 -> "01:30 (+1)") */
export function formatMinutesWithDay(totalMinutes: number): string {
  const rounded = Math.round(totalMinutes);
  const dayOffset = Math.floor(rounded / 1440);
  const base = formatMinutesHHMM(rounded);
  return dayOffset > 0 ? `${base} (+${dayOffset})` : base;
}

/** Returns the locomotive(s) onboard fuel tank capacity in liters (supports Traksi Ganda) */
export function getLocoFuelCapacityL(
  locoSpecId: string,
  secondaryLocoSpecId?: string | null
): number {
  const primary = LOCO_CATALOG[locoSpecId]?.fuelTankCapacityL ?? 3_000;
  const secondary = secondaryLocoSpecId ? (LOCO_CATALOG[secondaryLocoSpecId]?.fuelTankCapacityL ?? 0) : 0;
  return primary + secondary;
}

/** Returns current fuel carried onboard the train's locomotive(s) (safe fallback for older saves) */
export function getTrainOnboardFuelL(train: Trainset): number {
  const cap = getLocoFuelCapacityL(train.locoSpecId, train.secondaryLocoSpecId);
  if (typeof train.fuelLiters === 'number' && Number.isFinite(train.fuelLiters)) {
    return Math.max(0, Math.min(cap, train.fuelLiters));
  }
  return Math.round(cap * 0.7);
}

/** Returns all route IDs rostered to a trainset (safely falls back to active routeId for older saves) */
export function getTrainAssignedRouteIds(train: Trainset): string[] {
  const list = train.assignedRouteIds && train.assignedRouteIds.length > 0
    ? [...train.assignedRouteIds]
    : train.routeId
      ? [train.routeId]
      : [];
  if (train.routeId && !list.includes(train.routeId)) {
    list.unshift(train.routeId);
  }
  return Array.from(new Set(list));
}

export interface MultiRouteCompatibilityResult {
  compatible: boolean;
  /** True when the idle trainset covers non-conflicting trip slot(s) on a multi-trip route */
  partialSlotFit: boolean;
  compatibleTripNos: number[];
  conflictingTripNos: number[];
  /** True when the route shares an endpoint & the trainset has enough idle rest time to add/shift a frequency slot! */
  canAdaptFrequency: boolean;
  suggestedOutboundStartMin?: number;
  suggestedReturnStartMin?: number;
  sharedStationId: string | null;
  reason: string;
  candidateWindowSummary: string;
}

/** Extracts active running-leg intervals [start, end] (minutes, may exceed 1440) for a route */
function getRouteActiveLegIntervals(
  state: GameState,
  route: Route
): Array<{ start: number; end: number; label: string }> {
  const blocks = computeScheduleBlocks(route, state.stations);
  const legs: Array<{ start: number; end: number; label: string }> = [];
  for (const b of blocks) {
    legs.push({
      start: b.outboundStartMin,
      end: b.outboundEndMin,
      label: `${formatMinutesHHMM(b.outboundStartMin)}–${formatMinutesHHMM(b.outboundEndMin)}`,
    });
    legs.push({
      start: b.returnStartMin,
      end: b.returnEndMin,
      label: `${formatMinutesHHMM(b.returnStartMin)}–${formatMinutesHHMM(b.returnEndMin)}`,
    });
  }
  return legs;
}

/** Checks 24-hour cyclic overlap between two [start, end] intervals with a minimum shunting/turnaround buffer */
function intervalsOverlapCyclic24h(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
  bufferMin = 15
): boolean {
  const norm = (x: number) => ((x % 1440) + 1440) % 1440;
  const aLen = Math.max(1, aEnd - aStart);
  const bLen = Math.max(1, bEnd - bStart);
  const a0 = norm(aStart);
  const b0 = norm(bStart);

  for (const shift of [-1440, 0, 1440]) {
    const s1 = a0 - bufferMin;
    const e1 = a0 + aLen + bufferMin;
    const s2 = b0 + shift;
    const e2 = b0 + shift + bLen;
    if (s1 < e2 && s2 < e1) return true;
  }
  return false;
}

export function requiresInitialGapeka(route: Route): boolean {
  return Boolean(route.prioritizeExistingGapeka && !route.schedule?.configured);
}

/**
 * Returns the paired counterpart slot ID for a Ganjil/Genap PP trip:
 * - Selecting Ganjil (`out_k`) locks its paired Genap (`ret_k`), and vice-versa!
 */
export function getPairedSlotId(slotId: string): string | null {
  const m = slotId.match(/^(out|ret)_(\d+)$/);
  if (!m) return null;
  const dir = m[1] === 'out' ? 'ret' : 'out';
  return `${dir}_${m[2]}`;
}

/** Expands a list of slot IDs to always include each slot's Ganjil <-> Genap paired counterpart. */
export function expandSlotIdsWithPairs(slotIds: string[]): string[] {
  const result = new Set<string>();
  for (const id of slotIds) {
    if (!id) continue;
    result.add(id);
    const pair = getPairedSlotId(id);
    if (pair) result.add(pair);
  }
  return Array.from(result);
}

/**
 * Traces the complete 24-hour closed circulation cycle of directional GAPEKA slots
 * that a single physical trainset starting at `startSlotId` will execute each day.
 *
 * - For normal daily cycles (first round-trip finishes within 24h), automatically includes
 *   the opposing return leg AND every subsequent same-day round-trip that returns to the
 *   starting station in time for `startSlotId` the next day (`<= 1440 min`).
 * - For ultra-long-distance routes where a single round-trip exceeds 24h (`> 1440 min`),
 *   claims only `startSlotId` so the opposite terminus remains open for a second trainset.
 */
export function computeRouteSlotCycle(
  route: Route,
  blocks: TimetableTripBlock[],
  startSlotId: string,
  blockedSlotIds?: ReadonlySet<string>
): string[] {
  if (blocks.length === 0) return [];
  interface DirLeg {
    slotId: string;
    tripNo: number;
    direction: 1 | -1;
    depMod: number;
    durMin: number;
  }
  const legs: DirLeg[] = [];
  const legById = new Map<string, DirLeg>();
  for (const b of blocks) {
    const outLeg: DirLeg = {
      slotId: `out_${b.tripNo}`,
      tripNo: b.tripNo,
      direction: 1,
      depMod: ((b.outboundStartMin % 1440) + 1440) % 1440,
      durMin: Math.max(1, b.outboundEndMin - b.outboundStartMin),
    };
    const retLeg: DirLeg = {
      slotId: `ret_${b.tripNo}`,
      tripNo: b.tripNo,
      direction: -1,
      depMod: ((b.returnStartMin % 1440) + 1440) % 1440,
      durMin: Math.max(1, b.returnEndMin - b.returnStartMin),
    };
    legs.push(outLeg, retLeg);
    legById.set(outLeg.slotId, outLeg);
    legById.set(retLeg.slotId, retLeg);
  }

  const startLeg = legById.get(startSlotId);
  if (!startLeg) return [];

  const minTurn = isCommuterRoute(route) ? 6 : 15;
  const originMod = startLeg.depMod;
  const nextOffsetAfter = (readyElapsed: number, targetDepMod: number): number => {
    const curMod = (originMod + readyElapsed) % 1440;
    const wait = (targetDepMod - curMod + 1440) % 1440;
    return readyElapsed + wait;
  };

  const cycle: string[] = [startLeg.slotId];
  const visited = new Set<string>([startLeg.slotId]);
  const isBlocked = (sid: string) => Boolean(blockedSlotIds?.has(sid)) || visited.has(sid);

  const pickEarliestLeg = (
    dir: 1 | -1,
    readyElapsed: number,
    preferTripNo?: number
  ): { leg: DirLeg; depOffset: number } | null => {
    let best: { leg: DirLeg; depOffset: number } | null = null;
    for (const cand of legs) {
      if (cand.direction !== dir || isBlocked(cand.slotId)) continue;
      const depOffset = nextOffsetAfter(readyElapsed, cand.depMod);
      if (
        !best ||
        depOffset < best.depOffset ||
        (depOffset === best.depOffset && preferTripNo !== undefined && cand.tripNo === preferTripNo)
      ) {
        best = { leg: cand, depOffset };
      }
    }
    return best;
  };

  // First opposing leg back to the starting terminus
  const readyAfterStart = startLeg.durMin + minTurn;
  const firstOpp = pickEarliestLeg((startLeg.direction * -1) as 1 | -1, readyAfterStart, startLeg.tripNo);
  if (!firstOpp) return cycle;

  const finishFirstPP = firstOpp.depOffset + firstOpp.leg.durMin + minTurn;
  // If even 1 round-trip exceeds 24 hours, 1 trainset cannot cover both termini daily
  if (finishFirstPP > 1440) {
    return cycle;
  }

  cycle.push(firstOpp.leg.slotId);
  visited.add(firstOpp.leg.slotId);
  let curReady = finishFirstPP;

  // Trace every additional round-trip this same physical trainset will run within the 24h cycle
  const maxPairs = blocks.length;
  for (let step = 1; step < maxPairs && curReady < 1440; step++) {
    const nextOut = pickEarliestLeg(startLeg.direction, curReady);
    if (!nextOut || nextOut.depOffset >= 1440) break;

    const readyAtOpp = nextOut.depOffset + nextOut.leg.durMin + minTurn;
    // Temporarily exclude nextOut while searching for its return leg
    visited.add(nextOut.leg.slotId);
    const nextRet = pickEarliestLeg((startLeg.direction * -1) as 1 | -1, readyAtOpp, nextOut.leg.tripNo);
    if (!nextRet) {
      visited.delete(nextOut.leg.slotId);
      break;
    }

    const finishNextPP = nextRet.depOffset + nextRet.leg.durMin + minTurn;
    if (finishNextPP > 1440) {
      visited.delete(nextOut.leg.slotId);
      break;
    }

    cycle.push(nextOut.leg.slotId, nextRet.leg.slotId);
    visited.add(nextRet.leg.slotId);
    curReady = finishNextPP;
  }

  return cycle;
}

/**
 * Counts the exact number of physical trainset circulation cycles needed to cover all
 * uncovered slots on a route (handles 1, 2, 3, 4+ trainsets and asymmetric custom schedules).
 */
function countRemainingCyclesNeeded(
  route: Route,
  blocks: TimetableTripBlock[],
  alreadyCoveredSlotIds?: ReadonlySet<string>
): number {
  if (blocks.length === 0) return 0;
  const orderedSlots: Array<{ slotId: string; depMod: number; dir: 1 | -1 }> = [];
  for (const b of blocks) {
    orderedSlots.push(
      { slotId: `out_${b.tripNo}`, depMod: ((b.outboundStartMin % 1440) + 1440) % 1440, dir: 1 },
      { slotId: `ret_${b.tripNo}`, depMod: ((b.returnStartMin % 1440) + 1440) % 1440, dir: -1 }
    );
  }
  // Prefer outbound slots in chronological order first so cycles anchor cleanly
  orderedSlots.sort((a, b) => (a.dir !== b.dir ? b.dir - a.dir : a.depMod - b.depMod));

  const covered = new Set<string>(alreadyCoveredSlotIds ?? []);
  let needed = 0;
  for (const s of orderedSlots) {
    if (covered.has(s.slotId)) continue;
    const cycle = computeRouteSlotCycle(route, blocks, s.slotId, covered);
    needed++;
    for (const cid of cycle) covered.add(cid);
    if (cycle.length === 0) covered.add(s.slotId);
  }
  return needed;
}

/**
 * Computes whether a route still has unfulfilled trainset/slot demand so idle rotation
 * only recommends routes that genuinely need additional rolling stock!
 */
function computeMinRequiredTrainsetsFromBlocks(blocks: TimetableTripBlock[]): number {
  const sweepEvents: Array<{ t: number; delta: number }> = [];
  for (const b of blocks) {
    const start = b.outboundStartMin;
    const end = b.returnEndMin + 15;
    const span = Math.max(1, end - start);
    const fullDays = Math.floor(span / 1440);
    const rem = span % 1440;
    if (fullDays > 0) {
      sweepEvents.push({ t: 0, delta: fullDays }, { t: 1440, delta: -fullDays });
    }
    if (rem > 0) {
      const sMod = ((start % 1440) + 1440) % 1440;
      const eMod = (sMod + rem) % 1440;
      if (sMod + rem <= 1440) {
        sweepEvents.push({ t: sMod, delta: 1 }, { t: sMod + rem, delta: -1 });
      } else {
        sweepEvents.push({ t: sMod, delta: 1 }, { t: 1440, delta: -1 });
        if (eMod > 0) {
          sweepEvents.push({ t: 0, delta: 1 }, { t: eMod, delta: -1 });
        }
      }
    }
  }
  sweepEvents.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.delta - b.delta));
  let curActive = 0;
  let minRequiredTrainsets = 1;
  for (const ev of sweepEvents) {
    curActive += ev.delta;
    if (curActive > minRequiredTrainsets) minRequiredTrainsets = curActive;
  }
  return minRequiredTrainsets;
}

export function getRouteUnfulfilledSlotInfo(
  state: GameState,
  routeId: string,
  excludeTrainsetId?: string
): {
  requiredTrainsets: number;
  assignedTrainsets: number;
  freeTripNos: number[];
  hasUnfulfilledNeed: boolean;
} {
  const route = state.routes[routeId];
  if (!route) {
    return { requiredTrainsets: 0, assignedTrainsets: 0, freeTripNos: [], hasUnfulfilledNeed: false };
  }
  const blocks = computeScheduleBlocks(route, state.stations);
  const requiredTrainsets = Math.max(
    computeMinRequiredTrainsetsFromBlocks(blocks),
    countRemainingCyclesNeeded(route, blocks)
  );
  const slots = getRouteDepartureTimeSlots(state, routeId, excludeTrainsetId);
  const assignedOthers = Object.values(state.trainsets).filter(
    (t) => t.id !== excludeTrainsetId && getTrainAssignedRouteIds(t).includes(routeId)
  );
  const freeTripNos = blocks
    .filter((b) => {
      const outFree = slots.some((s) => s.slotId === `out_${b.tripNo}` && s.isAvailable);
      const retFree = slots.some((s) => s.slotId === `ret_${b.tripNo}` && s.isAvailable);
      return outFree || retFree;
    })
    .map((b) => b.tripNo);
  const uncoveredSlotCount = slots.filter((s) => s.isAvailable).length;

  const extraTripNos = new Set((route.schedule?.extraIdleSlots ?? []).map((e) => e.tripNo));
  const hasFreeExtraIdleSlot = freeTripNos.some((tn) => extraTripNos.has(tn));

  const coveredSlotIdsNow = new Set(slots.filter((s) => !s.isAvailable).map((s) => s.slotId));
  const remainingCyclesNow = countRemainingCyclesNeeded(route, blocks, coveredSlotIdsNow);
  const hasFullSlotCoverage =
    slots.length > 0 && uncoveredSlotCount === 0 && remainingCyclesNow === 0;

  const hasUnfulfilledNeed =
    assignedOthers.length === 0 ||
    hasFreeExtraIdleSlot ||
    (!hasFullSlotCoverage && (uncoveredSlotCount > 0 || assignedOthers.length < requiredTrainsets));

  return {
    requiredTrainsets,
    assignedTrainsets: assignedOthers.length,
    freeTripNos,
    hasUnfulfilledNeed,
  };
}

export interface RouteSlotCoverageSummary {
  totalSlots: number;
  requiredTrainsets: number;
  assignedOtherTrainsets: number;
  coveredByOthersSlotIds: string[];
  draftCycleSlotIds: string[];
  uncoveredSlotIds: string[];
  coveredAfterAssignCount: number;
  remainingTrainsetsNeeded: number;
}

const routeCoverageSummaryCache = new WeakMap<
  Route,
  { sig: string; summary: RouteSlotCoverageSummary }
>();

/**
 * Computes live cyclic slot coverage for a route when previewing or assigning a trainset to
 * a specific starting slot (or pinned slots). Shows:
 * - Which slots are already covered by other trainsets' daily cycles
 * - Which slots will automatically be covered by THIS trainset's daily cycle
 * - Which slots remain uncovered and how many additional trainsets are still needed
 */
export function getRouteSlotCoverageSummary(
  state: GameState,
  routeId: string,
  draftSelection?: {
    dispatchMode: 'auto_pool' | 'pinned_slot';
    startSlotId: string | null;
    pinnedSlotIds?: string[];
  },
  excludeTrainsetId?: string
): RouteSlotCoverageSummary {
  const route = state.routes[routeId];
  if (!route) {
    return {
      totalSlots: 0,
      requiredTrainsets: 0,
      assignedOtherTrainsets: 0,
      coveredByOthersSlotIds: [],
      draftCycleSlotIds: [],
      uncoveredSlotIds: [],
      coveredAfterAssignCount: 0,
      remainingTrainsetsNeeded: 0,
    };
  }

  // Fast cache path for read-only route overview queries (avoids recomputing schedule blocks on every UI render!)
  let cacheSig: string | null = null;
  if (!draftSelection && !excludeTrainsetId) {
    const sc = route.schedule;
    let assignSig = '';
    for (const t of Object.values(state.trainsets)) {
      if (getTrainAssignedRouteIds(t).includes(routeId)) {
        assignSig += `${t.id}:${t.routeId ?? ''}:${t.dispatchMode ?? ''}:${t.assignedSlotId ?? ''}:${t.pinnedSlotIds?.join('.') ?? ''}:${t.idleRouteSlotIds?.[routeId]?.join('.') ?? ''};`;
      }
    }
    cacheSig = `${route.totalDistanceKm}_${route.turnaroundMin}_${route.stopStationIds?.length ?? 0}_${sc?.configured ? 1 : 0}_${sc?.tripsPerDay ?? 0}_${sc?.firstDepartureMin ?? 0}_${sc?.headwayMin ?? 0}_${sc?.extraIdleSlots?.length ?? 0}_${assignSig}`;
    const hit = routeCoverageSummaryCache.get(route);
    if (hit && hit.sig === cacheSig) return hit.summary;
  }

  const blocks = computeScheduleBlocks(route, state.stations);
  const slots = getRouteDepartureTimeSlots(state, routeId, excludeTrainsetId);
  const requiredTrainsets = Math.max(
    computeMinRequiredTrainsetsFromBlocks(blocks),
    countRemainingCyclesNeeded(route, blocks)
  );
  const assignedOtherTrainsets = Object.values(state.trainsets).filter(
    (t) => t.id !== excludeTrainsetId && getTrainAssignedRouteIds(t).includes(routeId)
  ).length;

  const coveredByOthersSet = new Set<string>(
    slots.filter((s) => !s.isAvailable).map((s) => s.slotId)
  );

  let draftCycleSlotIds: string[] = [];
  if (draftSelection) {
    if (draftSelection.dispatchMode === 'pinned_slot') {
      const validIds = new Set(slots.map((s) => s.slotId));
      draftCycleSlotIds = expandSlotIdsWithPairs(draftSelection.pinnedSlotIds ?? []).filter((id) =>
        validIds.has(id)
      );
    } else {
      const anchorSlotId =
        draftSelection.startSlotId ??
        slots.find((s) => s.isAvailable)?.slotId ??
        null;
      if (anchorSlotId) {
        draftCycleSlotIds = computeRouteSlotCycle(route, blocks, anchorSlotId, coveredByOthersSet);
      }
    }
  }

  const combinedCovered = new Set<string>([...coveredByOthersSet, ...draftCycleSlotIds]);
  const uncoveredSlotIds = slots
    .filter((s) => !combinedCovered.has(s.slotId))
    .map((s) => s.slotId);
  const remainingTrainsetsNeeded = countRemainingCyclesNeeded(route, blocks, combinedCovered);

  const summary: RouteSlotCoverageSummary = {
    totalSlots: slots.length,
    requiredTrainsets,
    assignedOtherTrainsets,
    coveredByOthersSlotIds: Array.from(coveredByOthersSet),
    draftCycleSlotIds,
    uncoveredSlotIds,
    coveredAfterAssignCount: combinedCovered.size,
    remainingTrainsetsNeeded,
  };
  if (cacheSig !== null) {
    routeCoverageSummaryCache.set(route, { sig: cacheSig, summary });
  }
  return summary;
}

/**
 * Evaluates whether a candidate route can be added to a trainset's multi-route roster
 * (using the trainset's idle window at a shared endpoint station without schedule overlap).
 */
export function evaluateTrainMultiRouteAssignment(
  state: GameState,
  trainsetId: string,
  candidateRouteId: string
): MultiRouteCompatibilityResult {
  const ts = state.trainsets[trainsetId];
  const cand = state.routes[candidateRouteId];
  if (!ts || !cand || requiresInitialGapeka(cand)) {
    return {
      compatible: false,
      partialSlotFit: false,
      compatibleTripNos: [],
      conflictingTripNos: [],
      canAdaptFrequency: false,
      sharedStationId: null,
      reason: ts && cand ? 'Simpan GAPEKA relasi sebelum menugaskan armada.' : 'Armada atau relasi tidak ditemukan.',
      candidateWindowSummary: '—',
    };
  }
  const metrics = computeConsistMetrics(ts.locoSpecId, ts.carriageSpecIds);
  if (!metrics.isValid) {
    return {
      compatible: false,
      partialSlotFit: false,
      compatibleTripNos: [],
      conflictingTripNos: [],
      canAdaptFrequency: false,
      sharedStationId: null,
      reason: 'Susunan rangkaian belum valid untuk dinas.',
      candidateWindowSummary: '—',
    };
  }

  const candBlocks = computeScheduleBlocks(cand, state.stations);
  const candLegs = getRouteActiveLegIntervals(state, cand);
  const candidateWindowSummary =
    candLegs.length > 0
      ? candLegs.slice(0, 2).map((l) => l.label).join(' & ') + (candLegs.length > 2 ? '…' : '')
      : '—';

  const existingIds = getTrainAssignedRouteIds(ts).filter((id) => Boolean(state.routes[id]));
  if (existingIds.includes(candidateRouteId)) {
    return {
      compatible: false,
      partialSlotFit: false,
      compatibleTripNos: [],
      conflictingTripNos: [],
      canAdaptFrequency: false,
      sharedStationId: null,
      reason: 'Relasi sudah terdaftar pada rangkaian ini.',
      candidateWindowSummary,
    };
  }
  if (existingIds.length === 0) {
    return {
      compatible: true,
      partialSlotFit: false,
      compatibleTripNos: candBlocks.map((b) => b.tripNo),
      conflictingTripNos: [],
      canAdaptFrequency: false,
      sharedStationId: cand.stationIds[0] ?? null,
      reason: 'Siap dijadikan relasi utama.',
      candidateWindowSummary,
    };
  }

  const needInfo = getRouteUnfulfilledSlotInfo(state, candidateRouteId, trainsetId);
  const freeTripSet = new Set(needInfo.freeTripNos);

  // 1. Check shared endpoint station continuity (origin or terminus must connect!)
  const candOrig = cand.stationIds[0];
  const candDest = cand.stationIds[cand.stationIds.length - 1];
  let sharedStationId: string | null = null;
  for (const eid of existingIds) {
    const er = state.routes[eid];
    if (!er) continue;
    const eOrig = er.stationIds[0];
    const eDest = er.stationIds[er.stationIds.length - 1];
    if (candOrig === eOrig || candOrig === eDest) {
      sharedStationId = candOrig;
      break;
    }
    if (candDest === eOrig || candDest === eDest) {
      sharedStationId = candDest;
      break;
    }
  }
  if (!sharedStationId) {
    return {
      compatible: false,
      partialSlotFit: false,
      compatibleTripNos: [],
      conflictingTripNos: candBlocks.map((b) => b.tripNo),
      canAdaptFrequency: false,
      sharedStationId: null,
      reason: `Tidak berbagi stasiun ujung (${candOrig}/${candDest}) dengan relasi aktif rangkaian.`,
      candidateWindowSummary,
    };
  }

  // 2. Check PER-TRIP 24h cyclic schedule compatibility (with 15-minute shunting buffer!)
  const existingLegs: Array<{ start: number; end: number; routeName: string; label: string }> = [];
  for (const eid of existingIds) {
    const er = state.routes[eid];
    if (!er) continue;
    for (const eLeg of getRouteActiveLegIntervals(state, er)) {
      existingLegs.push({ ...eLeg, routeName: er.name });
    }
  }

  // Gather exact station-bound idle windows for THIS physical trainset (handles 1x PP, 48h cycles, and multi-trainset routes!)
  const trainStationWindows = getTrainStationIdleWindows(state, trainsetId);
  const sharedTerminusWindow =
    trainStationWindows.find((w) => w.stationId === sharedStationId && w.usableMin >= 60) ?? null;

  const fitsInsideTerminusWindow = (b: TimetableTripBlock, win: StationIdleWindow): boolean => {
    // Support candidate routes starting AT sharedStationId (outbound first) OR ending AT sharedStationId (return first)
    const startsWithOutbound = candOrig === sharedStationId;
    const rawStart = startsWithOutbound ? b.outboundStartMin : b.returnStartMin;
    const rawEnd = startsWithOutbound
      ? b.returnEndMin
      : (() => {
          let e = b.outboundEndMin;
          while (e < rawStart) e += 1440;
          return e;
        })();
    const startMod = ((rawStart % 1440) + 1440) % 1440;
    const totalSpan = Math.max(1, rawEnd - rawStart);
    let offsetFromUsableStart = startMod - win.usableStartMin;
    if (offsetFromUsableStart < 0) offsetFromUsableStart += 1440;
    return offsetFromUsableStart + totalSpan <= win.usableMin;
  };

  const compatibleTripNos: number[] = [];
  const conflictingTripNos: number[] = [];
  let firstConflictNote = '';

  for (const b of candBlocks) {
    if (!freeTripSet.has(b.tripNo)) {
      conflictingTripNos.push(b.tripNo);
      if (!firstConflictNote) {
        firstConflictNote = `Pasangan slot Trip #${b.tripNo} sudah terisi rangkaian lain`;
      }
      continue;
    }
    const outLabel = `${formatMinutesHHMM(b.outboundStartMin)}–${formatMinutesHHMM(b.outboundEndMin)}`;
    const retLabel = `${formatMinutesHHMM(b.returnStartMin)}–${formatMinutesHHMM(b.returnEndMin)}`;
    if (sharedTerminusWindow && fitsInsideTerminusWindow(b, sharedTerminusWindow)) {
      compatibleTripNos.push(b.tripNo);
      continue;
    }
    let tripConflicts = false;
    for (const eLeg of existingLegs) {
      if (
        intervalsOverlapCyclic24h(b.outboundStartMin, b.outboundEndMin, eLeg.start, eLeg.end, 15) ||
        intervalsOverlapCyclic24h(b.returnStartMin, b.returnEndMin, eLeg.start, eLeg.end, 15)
      ) {
        tripConflicts = true;
        if (!firstConflictNote) {
          firstConflictNote = `Bentrok dengan ${eLeg.routeName} (${eLeg.label} vs ${outLabel}/${retLabel})`;
        }
        break;
      }
    }
    if (tripConflicts) conflictingTripNos.push(b.tripNo);
    else compatibleTripNos.push(b.tripNo);
  }

  // Compute whether a new +1 Idle Frequency slot can be scheduled inside this trainset's idle window AT sharedStationId!
  const candOneWayMin = estimateRouteOneWayMinutes(cand, state.stations);
  let canAdaptFrequency = false;
  let suggestedOutboundStartMin: number | undefined;
  let suggestedReturnStartMin: number | undefined;

  if (sharedTerminusWindow && sharedTerminusWindow.usableMin >= candOneWayMin * 2 + 25) {
    canAdaptFrequency = true;
    suggestedOutboundStartMin = Math.round(sharedTerminusWindow.usableStartMin / 5) * 5;
    suggestedReturnStartMin = suggestedOutboundStartMin + candOneWayMin + 25;
  }

  const sharedSt = state.stations[sharedStationId];
  const sharedLabel = `${sharedSt?.name ?? sharedStationId} (${sharedStationId})`;

  // Fleet-Need Gate for Idle Rotation:
  // Do NOT recommend idle rotation into a route whose fleet requirement & paired Ganjil-Genap slots are already fulfilled!
  // (Manual +1 Extra Idle Frequency adaptation remains available via `canAdaptFrequency` when idle window permits.)
  if (!needInfo.hasUnfulfilledNeed || needInfo.freeTripNos.length === 0) {
    return {
      compatible: false,
      partialSlotFit: false,
      compatibleTripNos: [],
      conflictingTripNos: candBlocks.map((b) => b.tripNo),
      canAdaptFrequency,
      suggestedOutboundStartMin,
      suggestedReturnStartMin,
      sharedStationId,
      reason: 'Kebutuhan rangkaian & pasangan slot Ganjil–Genap relasi ini sudah terpenuhi.',
      candidateWindowSummary,
    };
  }

  if (conflictingTripNos.length === 0 && compatibleTripNos.length > 0) {
    return {
      compatible: true,
      partialSlotFit: false,
      compatibleTripNos,
      conflictingTripNos: [],
      canAdaptFrequency,
      suggestedOutboundStartMin,
      suggestedReturnStartMin,
      sharedStationId,
      reason: `Cocok penuh! Memanfaatkan idle di ${sharedLabel} tanpa bentrok jadwal.`,
      candidateWindowSummary,
    };
  }

  // Multi-trip route partial slot fit: if >=1 trip fits cleanly inside the idle window while other trainset(s) handle the rest!
  if (compatibleTripNos.length > 0 && candBlocks.length >= 2) {
    return {
      compatible: true,
      partialSlotFit: true,
      compatibleTripNos,
      conflictingTripNos,
      canAdaptFrequency,
      suggestedOutboundStartMin,
      suggestedReturnStartMin,
      sharedStationId,
      reason: `Cocok untuk Trip #${compatibleTripNos.join(', #')} di jam idle ${sharedLabel} (Trip #${conflictingTripNos.join(', #')} ditangani rangkaian lain).`,
      candidateWindowSummary,
    };
  }

  return {
    compatible: false,
    partialSlotFit: false,
    compatibleTripNos,
    conflictingTripNos,
    canAdaptFrequency,
    suggestedOutboundStartMin,
    suggestedReturnStartMin,
    sharedStationId,
    reason: canAdaptFrequency
      ? `${firstConflictNote}. Bisa atur/tambah +1 frekuensi idle (${formatMinutesHHMM(suggestedOutboundStartMin ?? 420)} WIB)!`
      : firstConflictNote || 'Jadwal bentrok dan jam istirahat tidak cukup untuk 1× PP.',
    candidateWindowSummary,
  };
}

export interface TrainIdleWindowSummary {
  trainsetId: string;
  trainLabel: string;
  longestIdleMin: number;
  longestIdleRangeHHMM: string;
  totalIdleMinPerDay: number;
  anchorStationIds: string[];
  stationWindows: StationIdleWindow[];
}

/**
 * Single source of truth for a physical trainset's exact station-bound idle windows.
 * - Handles 1x PP, multi-day 48h long-haul cycles (e.g. ML 15:00 <-> GMR 16:00),
 *   pinned-slot trainsets, and multi-trainset routes (where each physical trainset
 *   runs its own assigned trip block instead of all trips of the route simultaneously!).
 * - Deducts already-rostered secondary idle-duty trips at their shared terminus.
 * - Reconciles against the trainset's live waiting timer so reported idle windows
 *   never contradict the physical countdown shown on the train.
 */
export function getTrainStationIdleWindows(
  state: GameState,
  trainsetId: string
): StationIdleWindow[] {
  const ts = state.trainsets[trainsetId];
  if (!ts) return [];

  const rosteredIds = getTrainAssignedRouteIds(ts).filter((id) => Boolean(state.routes[id]));
  const turnaroundBuf = 25;
  const preDepartBuf = 25;

  const makeWindow = (stationId: string, arrAbs: number, depAbs: number): StationIdleWindow => {
    let dep = depAbs;
    while (dep < arrAbs) dep += 1440;
    const idleMin = Math.min(1440, Math.max(0, Math.round(dep - arrAbs)));
    const arrMod = ((Math.round(arrAbs) % 1440) + 1440) % 1440;
    const depMod = ((Math.round(dep) % 1440) + 1440) % 1440;
    const usableMin = Math.max(0, idleMin - turnaroundBuf - preDepartBuf);
    const usableStartMin = (arrMod + turnaroundBuf) % 1440;
    const usableEndMin = (((depMod - preDepartBuf) % 1440) + 1440) % 1440;
    return {
      stationId,
      arriveMin: arrMod,
      nextDepartMin: depMod,
      idleMin,
      usableStartMin,
      usableEndMin,
      usableMin,
      rangeHHMM: `${formatMinutesHHMM(arrMod)}–${formatMinutesHHMM(depMod)}`,
    };
  };

  if (rosteredIds.length === 0) {
    const stId = ts.lastStationId || ts.homeDepotId;
    return stId ? [makeWindow(stId, 0, 1440)] : [];
  }

  const primaryRoute = state.routes[rosteredIds[0]];
  if (!primaryRoute || primaryRoute.stationIds.length < 2) return [];

  const origId = primaryRoute.stationIds[0];
  const destId = primaryRoute.stationIds[primaryRoute.stationIds.length - 1];
  const allBlocks = computeScheduleBlocks(primaryRoute, state.stations);
  if (allBlocks.length === 0) return [];

  const fleetOnPrimary = Object.values(state.trainsets).filter(
    (other) =>
      getTrainAssignedRouteIds(other).includes(primaryRoute.id) &&
      other.status !== 'parked' &&
      other.status !== 'maintenance'
  );

  // Determine the exact trip block(s) operated by THIS physical trainset
  let operatedBlocks = allBlocks;
  if (ts.dispatchMode === 'pinned_slot' && ts.pinnedSlotIds && ts.pinnedSlotIds.length > 0) {
    const pinnedTrips = new Set(
      ts.pinnedSlotIds
        .map((sid) => Number.parseInt(sid.split('_')[1] ?? '', 10))
        .filter((n) => Number.isFinite(n))
    );
    const matched = allBlocks.filter((b) => pinnedTrips.has(b.tripNo));
    if (matched.length > 0) operatedBlocks = matched;
  } else if (allBlocks.length >= 2 && fleetOnPrimary.length >= 2) {
    const slotTripNo = ts.assignedSlotId
      ? Number.parseInt(ts.assignedSlotId.split('_')[1] ?? '', 10)
      : NaN;
    const myTripNo =
      ts.routeId === primaryRoute.id
        ? (Number.isFinite(slotTripNo) ? slotTripNo : ts.currentTripNo ?? 1)
        : 1;
    const matched = allBlocks.find((b) => b.tripNo === myTripNo) ?? allBlocks[0];
    operatedBlocks = [matched];
  }

  const sortedBlocks = [...operatedBlocks].sort((a, b) => a.outboundStartMin - b.outboundStartMin);
  const bestByStation = new Map<string, StationIdleWindow>();
  const consider = (win: StationIdleWindow) => {
    const prev = bestByStation.get(win.stationId);
    if (!prev || win.idleMin > prev.idleMin) {
      bestByStation.set(win.stationId, win);
    }
  };

  for (let i = 0; i < sortedBlocks.length; i++) {
    const cur = sortedBlocks[i];
    const next = sortedBlocks[(i + 1) % sortedBlocks.length];
    consider(makeWindow(destId, cur.outboundEndMin, cur.returnStartMin));
    consider(makeWindow(origId, cur.returnEndMin, next.outboundStartMin));
  }

  // Deduct already-rostered secondary idle-duty trips from their shared terminus window
  for (const secId of rosteredIds.slice(1)) {
    const sr = state.routes[secId];
    if (!sr || sr.stationIds.length < 2) continue;
    const sOrig = sr.stationIds[0];
    const sDest = sr.stationIds[sr.stationIds.length - 1];
    const sharedSt = bestByStation.has(sOrig)
      ? sOrig
      : bestByStation.has(sDest)
        ? sDest
        : null;
    if (!sharedSt) continue;

    const baseWin = bestByStation.get(sharedSt)!;
    const secBlocks = computeScheduleBlocks(sr, state.stations);
    const prefSlots = ts.idleRouteSlotIds?.[secId];
    const usedBlocks =
      prefSlots && prefSlots.length > 0
        ? secBlocks.filter((b) =>
            prefSlots.some((sid) => Number.parseInt(sid.split('_')[1] ?? '', 10) === b.tripNo)
          )
        : secBlocks.slice(0, 1);

    // Compute remaining free gaps inside [0, baseWin.idleMin] after subtracting secondary busy spans
    let freeSpans: Array<[number, number]> = [[0, baseWin.idleMin]];
    for (const sb of usedBlocks) {
      const startsOut = sOrig === sharedSt;
      const bStart = startsOut ? sb.outboundStartMin : sb.returnStartMin;
      let bEnd = startsOut ? sb.returnEndMin : sb.outboundEndMin;
      while (bEnd < bStart) bEnd += 1440;
      const dur = Math.max(1, bEnd - bStart);
      let relStart = (((bStart % 1440) + 1440) % 1440) - baseWin.arriveMin;
      if (relStart < 0) relStart += 1440;
      const relEnd = relStart + dur;
      if (relStart >= baseWin.idleMin) continue;

      const nextSpans: Array<[number, number]> = [];
      for (const [fs, fe] of freeSpans) {
        if (relEnd <= fs || relStart >= fe) {
          nextSpans.push([fs, fe]);
        } else {
          if (relStart > fs) nextSpans.push([fs, relStart]);
          if (relEnd < fe) nextSpans.push([relEnd, fe]);
        }
      }
      freeSpans = nextSpans;
    }

    if (freeSpans.length > 0) {
      freeSpans.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
      const [bestS, bestE] = freeSpans[0];
      bestByStation.set(
        sharedSt,
        makeWindow(sharedSt, baseWin.arriveMin + bestS, baseWin.arriveMin + bestE)
      );
    } else {
      bestByStation.set(sharedSt, makeWindow(sharedSt, baseWin.arriveMin, baseWin.arriveMin));
    }
  }

  // Reconcile with the train's live waiting countdown at its current station so reported idle
  // never contradicts the real physical wait time shown on the trainset!
  if (
    (ts.status === 'waiting_schedule' || ts.status === 'turnaround') &&
    ts.lastStationId &&
    ts.timerSimSec > 0
  ) {
    const liveWaitMin = Math.round(ts.timerSimSec / 60);
    const simMinNow = (((state.simTimeSec / 60) % 1440) + 1440) % 1440;
    const existing = bestByStation.get(ts.lastStationId);
    if (!existing || liveWaitMin > existing.idleMin + 5) {
      bestByStation.set(
        ts.lastStationId,
        makeWindow(ts.lastStationId, simMinNow, simMinNow + liveWaitMin)
      );
    }
  }

  return Array.from(bestByStation.values()).sort((a, b) => b.idleMin - a.idleMin);
}

/**
 * Calculates the longest continuous idle rest window (in minutes & HH:MM range)
 * for a physical trainset across its terminus stations using `getTrainStationIdleWindows`.
 */
export function getTrainIdleWindowSummary(
  state: GameState,
  trainsetId: string
): TrainIdleWindowSummary | null {
  const ts = state.trainsets[trainsetId];
  if (!ts) return null;

  const rosteredIds = getTrainAssignedRouteIds(ts).filter((id) => Boolean(state.routes[id]));
  const stationWindows = getTrainStationIdleWindows(state, trainsetId);
  const anchorSet = new Set<string>(stationWindows.map((w) => w.stationId));

  for (const rid of rosteredIds) {
    const r = state.routes[rid];
    if (!r) continue;
    if (r.stationIds[0]) anchorSet.add(r.stationIds[0]);
    if (r.stationIds[r.stationIds.length - 1]) {
      anchorSet.add(r.stationIds[r.stationIds.length - 1]);
    }
  }

  const trainLabel = formatTrainServiceLabel(state, ts);
  const best = stationWindows[0];
  if (!best) {
    return {
      trainsetId,
      trainLabel,
      longestIdleMin: 1440,
      longestIdleRangeHHMM: '00:00–24:00',
      totalIdleMinPerDay: 1440,
      anchorStationIds: Array.from(anchorSet),
      stationWindows: [],
    };
  }

  const totalIdleMinPerDay = Math.min(
    1440,
    stationWindows.reduce((acc, w) => acc + w.idleMin, 0)
  );

  return {
    trainsetId,
    trainLabel,
    longestIdleMin: best.idleMin,
    longestIdleRangeHHMM: best.rangeHHMM,
    totalIdleMinPerDay: Math.round(totalIdleMinPerDay),
    anchorStationIds: Array.from(anchorSet),
    stationWindows,
  };
}

export interface IdleFitSchedulePreview {
  schedule: RouteSchedule;
  windowStationId: string;
  windowStartMin: number;
  windowEndMin: number;
  windowDurationMin: number;
  windowRangeHHMM: string;
  usableStartMin: number;
  usableMin: number;
  fitsCompletely: boolean;
  maxFitTrips: number;
  ppDurationMin: number;
}

/**
 * Computes an automatic GAPEKA RouteSchedule fitted directly inside an idle trainset's
 * available rest window at the shared endpoint station (supporting daytime & overnight H+1 windows).
 */
export function computeIdleFitScheduleForTrain(
  state: GameState,
  trainsetId: string,
  fromId: string,
  toId: string,
  oneWayMin: number
): IdleFitSchedulePreview | null {
  const stationWindows = getTrainStationIdleWindows(state, trainsetId);
  if (stationWindows.length === 0) return null;

  const chosen =
    stationWindows.find((w) => w.stationId === fromId) ??
    stationWindows.find((w) => w.stationId === toId) ??
    stationWindows[0];

  const windowStationId = chosen.stationId;
  const windowStartMin = chosen.arriveMin;
  const windowEndMin = chosen.nextDepartMin;
  const windowDurationMin = chosen.idleMin;
  const usableStartMin = chosen.usableStartMin;
  const usableMin = chosen.usableMin;

  const turnaround = 25;
  const safeOneWay = Math.max(15, Math.round(oneWayMin));
  const rawFirstDep = Math.ceil(usableStartMin / 15) * 15;
  const firstDepartureMin = ((rawFirstDep % 1440) + 1440) % 1440;
  const roundSlip = (firstDepartureMin - usableStartMin + 1440) % 1440;
  const availSpan = Math.max(0, usableMin - roundSlip);

  const returnDepartureMin = Math.ceil((firstDepartureMin + safeOneWay + turnaround) / 15) * 15;
  const singlePpSpan = returnDepartureMin + safeOneWay - firstDepartureMin;
  const fitsCompletely = availSpan >= singlePpSpan;

  const cycleMin = Math.ceil((singlePpSpan + 20) / 15) * 15;
  const maxFitTrips = fitsCompletely
    ? Math.max(1, Math.min(6, Math.floor((availSpan + 20) / Math.max(45, cycleMin))))
    : 1;
  const tripsPerDay = maxFitTrips;
  const bounds = getHeadwayBoundsForTrips(tripsPerDay);
  const headwayMin =
    tripsPerDay > 1
      ? Math.max(bounds.min, Math.min(bounds.max, cycleMin))
      : Math.max(bounds.min, Math.min(720, cycleMin));

  return {
    schedule: {
      firstDepartureMin,
      returnDepartureMin,
      tripsPerDay,
      headwayMin,
      configured: false,
    },
    windowStationId,
    windowStartMin,
    windowEndMin,
    windowDurationMin,
    windowRangeHHMM: `${formatMinutesHHMM(windowStartMin)}–${formatMinutesHHMM(windowEndMin)}`,
    usableStartMin,
    usableMin,
    fitsCompletely,
    maxFitTrips,
    ppDurationMin: singlePpSpan,
  };
}

export interface IdleRotationMatch {
  trainsetId: string;
  trainLabel: string;
  candidateRouteId: string;
  candidateRouteName: string;
  candidateCorridor: string;
  sharedStationId: string;
  sharedStationName: string;
  routeHasNoTrains: boolean;
  reason: string;
  candidateWindowSummary: string;
}

export interface IdleCandidateTrainHint {
  trainsetId: string;
  trainLabel: string;
  currentRouteName: string;
  idleHoursPerDay: number;
  anchorStationIds: string[];
  primaryIdleStationId: string;
  primaryIdleStationName: string;
}

export interface IdleRotationRecommendationSummary {
  matches: IdleRotationMatch[];
  idleTrainHints: IdleCandidateTrainHint[];
}

/**
 * Analyzes all trainsets & routes to recommend:
 * 1. Ready-to-assign non-conflicting idle rotation pairs (trainset + secondary route)
 * 2. Trainsets with significant daily idle windows (>= 4h/day) that can take on a new secondary route!
 */
const idleRotationRecCache = new WeakMap<GameState, IdleRotationRecommendationSummary>();

export function getIdleRotationRecommendations(
  state: GameState
): IdleRotationRecommendationSummary {
  const cached = idleRotationRecCache.get(state);
  if (cached) return cached;
  const trainsets = Object.values(state.trainsets);
  const routes = Object.values(state.routes).filter((r) => r.active);
  const matches: IdleRotationMatch[] = [];
  const idleTrainHints: IdleCandidateTrainHint[] = [];

  // Pre-compute routes that have at least one assigned trainset and filter to routes with unfulfilled fleet/slot need ONCE (O(R) instead of O(T*R))
  const assignedRouteSet = new Set<string>();
  for (const ts of trainsets) {
    for (const rid of getTrainAssignedRouteIds(ts)) assignedRouteSet.add(rid);
  }
  const candidateRoutes = routes.filter((cand) => {
    if (requiresInitialGapeka(cand)) return false;
    const need = getRouteUnfulfilledSlotInfo(state, cand.id);
    return need.hasUnfulfilledNeed && need.freeTripNos.length > 0;
  });

  for (const ts of trainsets) {
    const rosteredIds = getTrainAssignedRouteIds(ts).filter((id) => Boolean(state.routes[id]));
    if (rosteredIds.length === 0) continue;

    const summary = getTrainIdleWindowSummary(state, ts.id);
    if (!summary) continue;

    const idleHoursPerDay = Math.max(0, Number((summary.longestIdleMin / 60).toFixed(1)));
    const primaryRoute = state.routes[rosteredIds[0]];
    const trainLabel = summary.trainLabel;
    const preferredIdleStationId =
      summary.stationWindows[0]?.stationId ?? summary.anchorStationIds[0] ?? '';

    if (idleHoursPerDay >= 4 && preferredIdleStationId) {
      idleTrainHints.push({
        trainsetId: ts.id,
        trainLabel,
        currentRouteName: primaryRoute?.name ?? ts.name,
        idleHoursPerDay,
        anchorStationIds: summary.anchorStationIds,
        primaryIdleStationId: preferredIdleStationId,
        primaryIdleStationName:
          state.stations[preferredIdleStationId]?.name ?? preferredIdleStationId,
      });
    }

    // Fast pre-check: collect endpoint station IDs for this trainset's active roster
    const rosteredEndpoints = new Set<string>();
    for (const eid of rosteredIds) {
      const er = state.routes[eid];
      if (!er || er.stationIds.length < 2) continue;
      rosteredEndpoints.add(er.stationIds[0]);
      rosteredEndpoints.add(er.stationIds[er.stationIds.length - 1]);
    }

    // Check every non-rostered route with unfulfilled need sharing an endpoint for ready idle compatibility
    for (const cand of candidateRoutes) {
      if (rosteredIds.includes(cand.id)) continue;
      const candOrig = cand.stationIds[0];
      const candDest = cand.stationIds[cand.stationIds.length - 1];
      if (!rosteredEndpoints.has(candOrig) && !rosteredEndpoints.has(candDest)) continue;
      const check = evaluateTrainMultiRouteAssignment(state, ts.id, cand.id);
      if (!check.compatible || !check.sharedStationId) continue;

      const routeHasNoTrains = !assignedRouteSet.has(cand.id);
      matches.push({
        trainsetId: ts.id,
        trainLabel,
        candidateRouteId: cand.id,
        candidateRouteName: cand.name,
        candidateCorridor: `${candOrig}↔${candDest}`,
        sharedStationId: check.sharedStationId,
        sharedStationName: state.stations[check.sharedStationId]?.name ?? check.sharedStationId,
        routeHasNoTrains,
        reason: check.reason,
        candidateWindowSummary: check.candidateWindowSummary,
      });
    }
  }

  // Prioritize unserved routes first, then by route name
  matches.sort((a, b) => {
    if (a.routeHasNoTrains !== b.routeHasNoTrains) return a.routeHasNoTrains ? -1 : 1;
    return a.trainLabel.localeCompare(b.trainLabel);
  });

  // Sort idle trainset candidates by longest available daily idle hours first
  idleTrainHints.sort((a, b) => b.idleHoursPerDay - a.idleHoursPerDay);

  const result = { matches, idleTrainHints };
  idleRotationRecCache.set(state, result);
  return result;
}

export interface StationIdleWindow {
  stationId: string;
  arriveMin: number;
  nextDepartMin: number;
  idleMin: number;
  usableStartMin: number;
  usableEndMin: number;
  usableMin: number;
  rangeHHMM: string;
}

/**
 * Computes exact physical layover / idle windows at each terminus of a route
 * (e.g. ML 15:00 -> GMR 04:00 (+1), GMR 16:00 (+1) -> ML 05:00 (+2) yields
 * 12h idle at GMR [04:00–16:00] and 10h idle at ML [05:00–15:00]).
 */
export function getRouteTerminusIdleWindows(
  route: Route,
  stations?: Record<string, Station>
): StationIdleWindow[] {
  const blocks = computeScheduleBlocks(route, stations);
  if (blocks.length === 0 || route.stationIds.length < 2) return [];
  const origId = route.stationIds[0];
  const destId = route.stationIds[route.stationIds.length - 1];
  const turnaroundBuf = 25;
  const preDepartBuf = 25;

  const buildWindow = (stationId: string, arriveMin: number, nextDepartMin: number): StationIdleWindow => {
    const arrMod = ((Math.round(arriveMin) % 1440) + 1440) % 1440;
    const depMod = ((Math.round(nextDepartMin) % 1440) + 1440) % 1440;
    let idleMin = depMod - arrMod;
    if (idleMin < 0) idleMin += 1440;
    const usableMin = Math.max(0, idleMin - turnaroundBuf - preDepartBuf);
    const usableStartMin = (arrMod + turnaroundBuf) % 1440;
    const usableEndMin = ((depMod - preDepartBuf) % 1440 + 1440) % 1440;
    return {
      stationId,
      arriveMin: arrMod,
      nextDepartMin: depMod,
      idleMin,
      usableStartMin,
      usableEndMin,
      usableMin,
      rangeHHMM: `${formatMinutesHHMM(arrMod)}–${formatMinutesHHMM(depMod)}`,
    };
  };

  // Use primary trip block #1 to evaluate standard layover at terminus (destId) and origin (origId)
  const b0 = blocks[0];
  const destWindow = buildWindow(destId, b0.outboundEndMin, b0.returnStartMin);
  const origWindow = buildWindow(origId, b0.returnEndMin, b0.outboundStartMin);
  return [destWindow, origWindow];
}

/**
 * Picks the best non-conflicting upcoming GAPEKA departure from `currentStationId`:
 * - Enforces Slot-Pool Reservation so sibling trainsets on the same route never claim the same departure slot.
 * - Honors `dispatchMode === 'pinned_slot'` + `pinnedSlotIds` when configured by the player.
 * - Applies the Return-to-Base Guard before taking any secondary idle-rotation route so the primary route
 *   (e.g. ML 15:00 <-> GMR 16:00) is NEVER delayed by an idle trip!
 */
function pickNextRosteredDeparture(
  routesMap: Record<string, Route>,
  train: Trainset,
  currentStationId: string,
  simSec: number,
  allTrainsets?: Record<string, Trainset>,
  stationsMap?: Record<string, Station>
): {
  route: Route;
  direction: 1 | -1;
  startSegIdx: number;
  slotId: string;
  slot: ReturnType<typeof getNextGapekaDeparture>;
} | null {
  const rosteredIds = getTrainAssignedRouteIds(train).filter((rid) => {
    const r = routesMap[rid];
    return Boolean(r && r.active && r.segmentIds.length > 0);
  });
  if (rosteredIds.length === 0) return null;

  const primaryRouteId = rosteredIds[0];
  const simMinOfDay = (((simSec / 60) % 1440) + 1440) % 1440;

  // Build active slot reservations held by sibling trainsets (within ±60 min of the same departure cycle)
  const claimedEntries: Array<{ routeId: string; slotId: string; depSimSec: number }> = [];
  if (allTrainsets) {
    for (const other of Object.values(allTrainsets)) {
      if (other.id === train.id || !other.routeId) continue;
      if (
        other.status === 'parked' ||
        other.status === 'maintenance' ||
        other.status === 'breakdown'
      ) {
        continue;
      }
      const otherSlotId =
        other.assignedSlotId ?? `${other.direction === 1 ? 'out' : 'ret'}_${other.currentTripNo ?? 1}`;
      let otherDepSimSec: number | null = null;
      if (typeof other.claimedDepartureSimSec === 'number') {
        otherDepSimSec = other.claimedDepartureSimSec;
      } else if (
        other.status === 'waiting_schedule' ||
        other.status === 'turnaround' ||
        other.status === 'boarding'
      ) {
        otherDepSimSec = simSec + Math.max(0, other.timerSimSec);
      } else if (other.status === 'running' && typeof other.tripDepartureSimSec === 'number') {
        otherDepSimSec = other.tripDepartureSimSec;
      } else if (typeof other.scheduledDepartureMin === 'number') {
        const otherDepMod = ((other.scheduledDepartureMin % 1440) + 1440) % 1440;
        let diffMin = otherDepMod - simMinOfDay;
        if (diffMin < -360) diffMin += 1440;
        if (diffMin > 1080) diffMin -= 1440;
        otherDepSimSec = simSec + diffMin * 60;
      }
      if (otherDepSimSec !== null) {
        claimedEntries.push({
          routeId: other.routeId,
          slotId: otherSlotId,
          depSimSec: otherDepSimSec,
        });
      }
    }
  }

  const isSlotClaimedBySibling = (
    routeId: string,
    slotId: string,
    candidateDepSimSec: number
  ): boolean =>
    claimedEntries.some(
      (c) =>
        c.routeId === routeId &&
        c.slotId === slotId &&
        Math.abs(c.depSimSec - candidateDepSimSec) < 3600
    );

  const pinnedSet =
    train.dispatchMode === 'pinned_slot' && train.pinnedSlotIds && train.pinnedSlotIds.length > 0
      ? new Set(train.pinnedSlotIds)
      : null;
  const pinnedTripNos = pinnedSet
    ? new Set(
        Array.from(pinnedSet)
          .map((sid) => Number.parseInt(sid.split('_')[1] ?? '', 10))
          .filter((n) => Number.isFinite(n))
      )
    : null;

  interface CandidatePick {
    route: Route;
    direction: 1 | -1;
    startSegIdx: number;
    slotId: string;
    slot: NextGapekaSlot;
    trueDeltaMin: number;
    claimed: boolean;
  }

  const collectCandidatesForRoute = (r: Route, applyPinned: boolean): CandidatePick[] => {
    const origId = r.stationIds[0];
    const destId = r.stationIds[r.stationIds.length - 1];
    const dirs: Array<{ dir: 1 | -1; segIdx: number }> = [];
    if (origId === currentStationId) dirs.push({ dir: 1, segIdx: 0 });
    if (destId === currentStationId) dirs.push({ dir: -1, segIdx: Math.max(0, r.segmentIds.length - 1) });
    if (dirs.length === 0) return [];

    const blocks = computeScheduleBlocks(r, stationsMap);
    const minTurn = r.id === primaryRouteId ? Math.max(15, Math.min(r.turnaroundMin, 20)) : 15;
    const allPicks: CandidatePick[] = [];

    for (const { dir, segIdx } of dirs) {
      for (const b of blocks) {
        const slotId = `${dir === 1 ? 'out' : 'ret'}_${b.tripNo}`;
        const legStart = dir === 1 ? b.outboundStartMin : b.returnStartMin;
        const depMin = ((legStart % 1440) + 1440) % 1440;
        let delta = depMin - simMinOfDay;
        if (delta < minTurn) delta += 1440;
        const candidateDepSimSec = simSec + delta * 60;
        const claimed = isSlotClaimedBySibling(r.id, slotId, candidateDepSimSec);
        allPicks.push({
          route: r,
          direction: dir,
          startSegIdx: segIdx,
          slotId,
          slot: {
            tripNo: b.tripNo,
            departureMin: Math.round(depMin),
            waitSimSec: Math.max(600, Math.round(delta * 60)),
            alignedToSlot: delta > minTurn + 2,
          },
          trueDeltaMin: delta,
          claimed,
        });
      }
    }

    if (applyPinned && pinnedSet && allPicks.length > 0) {
      const exactPinned = allPicks.filter((p) => pinnedSet.has(p.slotId));
      if (exactPinned.length > 0) return exactPinned;
      // If pinned to outbound Trip #k and now at terminus, take matching return Trip #k back cleanly
      if (pinnedTripNos && pinnedTripNos.size > 0) {
        const pairedPinned = allPicks.filter((p) => pinnedTripNos.has(p.slot.tripNo));
        if (pairedPinned.length > 0) return pairedPinned;
      }
    }

    // Secondary idle-duty route explicit slot selection (when user chose specific slot(s) on Dinas Idle!)
    const routeIdlePrefs = !applyPinned ? train.idleRouteSlotIds?.[r.id] : undefined;
    if (routeIdlePrefs && routeIdlePrefs.length > 0 && allPicks.length > 0) {
      const prefSet = new Set(routeIdlePrefs);
      const exactPref = allPicks.filter((p) => prefSet.has(p.slotId));
      if (exactPref.length > 0) return exactPref;
      const prefTripNos = new Set(
        routeIdlePrefs
          .map((sid) => Number.parseInt(sid.split('_')[1] ?? '', 10))
          .filter((n) => Number.isFinite(n))
      );
      if (prefTripNos.size > 0) {
        const pairedPref = allPicks.filter((p) => prefTripNos.has(p.slot.tripNo));
        if (pairedPref.length > 0) return pairedPref;
      }
    }

    return allPicks;
  };

  const pickBest = (list: CandidatePick[]): CandidatePick | null => {
    if (list.length === 0) return null;
    const unclaimed = list.filter((p) => !p.claimed);
    const pool = unclaimed.length > 0 ? unclaimed : list;
    pool.sort((a, b) => a.trueDeltaMin - b.trueDeltaMin);
    return pool[0];
  };

  // 1. Evaluate primary route departure from currentStationId (if train is at an endpoint of primary route)
  const primaryRoute = routesMap[primaryRouteId];
  const primaryPick = primaryRoute
    ? pickBest(collectCandidatesForRoute(primaryRoute, true))
    : null;

  // 2. Evaluate secondary (idle-rotation) routes departing from currentStationId
  const secondaryPicks: CandidatePick[] = [];
  for (const rid of rosteredIds) {
    if (rid === primaryRouteId) continue;
    const secRoute = routesMap[rid];
    if (!secRoute) continue;
    const secCandidates = collectCandidatesForRoute(secRoute, false);

    // If train is currently on the secondary route at its outer terminus (NOT an endpoint of primaryRoute),
    // it MUST take the return leg back to the shared hub without being blocked by the idle guard!
    const isAtPrimaryEndpoint = Boolean(primaryPick);
    if (!isAtPrimaryEndpoint) {
      const retPick = pickBest(secCandidates);
      if (retPick) secondaryPicks.push(retPick);
      continue;
    }

    // RETURN-TO-BASE GUARD: Only take a secondary idle trip from the primary hub if the full
    // round-trip (outbound + turnaround + return back to currentStationId) finishes with >= 30m margin
    // BEFORE the next primary route departure!
    const secOneWay = estimateRouteOneWayMinutes(secRoute, stationsMap);
    const secBlocks = computeScheduleBlocks(secRoute, stationsMap);
    const safeSecCandidates = secCandidates.filter((cand) => {
      if (cand.claimed) return false;
      const secOutEndDelta = cand.trueDeltaMin + secOneWay;
      const retDir: 1 | -1 = cand.direction === 1 ? -1 : 1;
      // Find earliest return departure on secRoute after arriving at its outer terminus
      let bestRetDelta = Infinity;
      const arrivalAtOuterMod = (((simMinOfDay + secOutEndDelta) % 1440) + 1440) % 1440;
      for (const b of secBlocks) {
        const retStartMod = (((retDir === 1 ? b.outboundStartMin : b.returnStartMin) % 1440) + 1440) % 1440;
        let waitAtOuter = retStartMod - arrivalAtOuterMod;
        if (waitAtOuter < 15) waitAtOuter += 1440;
        if (waitAtOuter < bestRetDelta) {
          bestRetDelta = waitAtOuter;
        }
      }
      if (!Number.isFinite(bestRetDelta)) return false;
      const returnToBaseDelta = secOutEndDelta + bestRetDelta + secOneWay;
      return returnToBaseDelta + 30 <= primaryPick!.trueDeltaMin;
    });

    const bestSafeSec = pickBest(safeSecCandidates);
    if (bestSafeSec) secondaryPicks.push(bestSafeSec);
  }

  // Prefer safe idle-rotation departure if it departs sooner than primary AND passes Return-to-Base Guard!
  const bestSec = pickBest(secondaryPicks);
  if (bestSec && (!primaryPick || bestSec.trueDeltaMin < primaryPick.trueDeltaMin)) {
    return {
      route: bestSec.route,
      direction: bestSec.direction,
      startSegIdx: bestSec.startSegIdx,
      slotId: bestSec.slotId,
      slot: bestSec.slot,
    };
  }

  if (primaryPick) {
    return {
      route: primaryPick.route,
      direction: primaryPick.direction,
      startSegIdx: primaryPick.startSegIdx,
      slotId: primaryPick.slotId,
      slot: primaryPick.slot,
    };
  }

  return null;
}

export interface RouteDepartureTimeSlotOption {
  slotId: string;
  tripNo: number;
  direction: 1 | -1;
  departureMin: number;
  departureHHMM: string;
  arrivalHHMM: string;
  originId: string;
  originCode: string;
  destId: string;
  destCode: string;
  directionLabel: string;
  occupiedByTrainNames: string[];
  occupiedByTrainIds?: string[];
  isAvailable: boolean;
}

/**
 * Lists every GAPEKA departure time slot (both Outbound/Ganjil and Return/Genap) for a route,
 * automatically locking the FULL 24-hour circulation cycle traversed by each assigned trainset!
 * Remaining `isAvailable: true` slots accurately indicate uncovered departures requiring a new trainset.
 */
export function getRouteDepartureTimeSlots(
  state: GameState,
  routeId: string,
  excludeTrainsetId?: string
): RouteDepartureTimeSlotOption[] {
  const route = state.routes[routeId];
  if (!route) return [];
  const blocks = computeScheduleBlocks(route, state.stations);
  const origId = route.stationIds[0];
  const destId = route.stationIds[route.stationIds.length - 1];
  const origCode = state.stations[origId]?.code ?? origId;
  const destCode = state.stations[destId]?.code ?? destId;

  const trainsOnRoute = Object.values(state.trainsets).filter(
    (t) => t.id !== excludeTrainsetId && getTrainAssignedRouteIds(t).includes(routeId)
  );

  // Track exact per-slot occupancy (train names + IDs) across each trainset's full 24h cycle
  const lockedTrainNamesBySlotId = new Map<string, string[]>();
  const lockedTrainIdsBySlotId = new Map<string, string[]>();
  const lockedSlotIds = new Set<string>();
  const validSlotIds = new Set<string>();
  for (const b of blocks) {
    validSlotIds.add(`out_${b.tripNo}`);
    validSlotIds.add(`ret_${b.tripNo}`);
  }
  const addSlotLock = (slotId: string, trainId: string, label: string) => {
    if (!validSlotIds.has(slotId)) return;
    lockedSlotIds.add(slotId);
    const names = lockedTrainNamesBySlotId.get(slotId) ?? [];
    if (!names.includes(label)) names.push(label);
    lockedTrainNamesBySlotId.set(slotId, names);
    const ids = lockedTrainIdsBySlotId.get(slotId) ?? [];
    if (!ids.includes(trainId)) ids.push(trainId);
    lockedTrainIdsBySlotId.set(slotId, ids);
  };

  // Process pinned/explicit slots first, then secondary idle-rotation slots, then primary auto-pool cycles
  const isPrimaryForRoute = (t: Trainset) => {
    const rostered = getTrainAssignedRouteIds(t);
    return rostered.length > 0 ? rostered[0] === routeId : t.routeId === routeId;
  };
  const orderedTrains = [...trainsOnRoute].sort((a, b) => {
    const rank = (t: Trainset) => {
      const primary = isPrimaryForRoute(t);
      if (primary && t.dispatchMode === 'pinned_slot' && (t.pinnedSlotIds?.length ?? 0) > 0) return 0;
      if (!primary) return 1;
      return 2;
    };
    const rDiff = rank(a) - rank(b);
    if (rDiff !== 0) return rDiff;
    return a.id.localeCompare(b.id);
  });

  const extraIdleSlotIds = new Set<string>();
  for (const extra of route.schedule?.extraIdleSlots ?? []) {
    extraIdleSlotIds.add(`out_${extra.tripNo}`);
    extraIdleSlotIds.add(`ret_${extra.tripNo}`);
  }

  for (const t of orderedTrains) {
    const label = formatTrainServiceLabel(state, t);
    if (isPrimaryForRoute(t)) {
      if (t.dispatchMode === 'pinned_slot' && t.pinnedSlotIds && t.pinnedSlotIds.length > 0) {
        for (const sid of expandSlotIdsWithPairs(t.pinnedSlotIds)) {
          addSlotLock(sid, t.id, label);
        }
      } else {
        const activeSid =
          (t.routeId === routeId ? t.assignedSlotId : undefined) ??
          `${t.direction === 1 ? 'out' : 'ret'}_${t.currentTripNo ?? 1}`;
        // Preserve dedicated extraIdleSlots for idle-rotation trainsets unless this train explicitly starts on one
        const cycleBlocked = new Set<string>(lockedSlotIds);
        if (!extraIdleSlotIds.has(activeSid)) {
          for (const esid of extraIdleSlotIds) cycleBlocked.add(esid);
        }
        const cycleSlots = computeRouteSlotCycle(route, blocks, activeSid, cycleBlocked);
        for (const sid of cycleSlots) {
          addSlotLock(sid, t.id, label);
        }
      }
    } else {
      // Secondary idle-rotation trainset serving this route (keep consistent whether currently resting or running it!)
      const idleSids = t.idleRouteSlotIds?.[routeId];
      if (idleSids && idleSids.length > 0) {
        for (const sid of expandSlotIdsWithPairs(idleSids)) {
          addSlotLock(sid, t.id, label);
        }
      } else {
        // Unpinned secondary coverage locks every trip block cleanly
        for (const b of blocks) {
          addSlotLock(`out_${b.tripNo}`, t.id, label);
          addSlotLock(`ret_${b.tripNo}`, t.id, label);
        }
      }
    }
  }

  const slots: RouteDepartureTimeSlotOption[] = [];
  for (const b of blocks) {
    const outSlotId = `out_${b.tripNo}`;
    const retSlotId = `ret_${b.tripNo}`;
    const outOccNames = lockedTrainNamesBySlotId.get(outSlotId) ?? [];
    const outOccIds = lockedTrainIdsBySlotId.get(outSlotId) ?? [];
    const retOccNames = lockedTrainNamesBySlotId.get(retSlotId) ?? [];
    const retOccIds = lockedTrainIdsBySlotId.get(retSlotId) ?? [];

    slots.push({
      slotId: outSlotId,
      tripNo: b.tripNo,
      direction: 1,
      departureMin: b.outboundStartMin,
      departureHHMM: formatMinutesWithDay(b.outboundStartMin),
      arrivalHHMM: formatMinutesWithDay(b.outboundEndMin),
      originId: origId,
      originCode: origCode,
      destId,
      destCode,
      directionLabel: 'Ganjil',
      occupiedByTrainNames: [...outOccNames],
      occupiedByTrainIds: [...outOccIds],
      isAvailable: outOccNames.length === 0,
    });

    slots.push({
      slotId: retSlotId,
      tripNo: b.tripNo,
      direction: -1,
      departureMin: b.returnStartMin,
      departureHHMM: formatMinutesWithDay(b.returnStartMin),
      arrivalHHMM: formatMinutesWithDay(b.returnEndMin),
      originId: destId,
      originCode: destCode,
      destId: origId,
      destCode: origCode,
      directionLabel: 'Genap',
      occupiedByTrainNames: [...retOccNames],
      occupiedByTrainIds: [...retOccIds],
      isAvailable: retOccNames.length === 0,
    });
  }

  slots.sort((a, b) => (a.departureMin % 1440) - (b.departureMin % 1440));
  return slots;
}

/**
 * Returns the real 2-digit sequential creation number of a trainset ("01", "02", "03", ...)
 * strictly matching the order in which trainsets were created (never hallucinated).
 */
export function getTrainCreationSeq(state: GameState, train: Trainset): string {
  const keys = Object.keys(state.trainsets);
  const pos = keys.indexOf(train.id);
  if (pos >= 0) {
    return String(pos + 1).padStart(2, '0');
  }
  const seqMatch = train.code.match(/(\d+)$/);
  return seqMatch ? seqMatch[1].padStart(2, '0') : '01';
}

/** Formats sequential train code by creation order: "KA 01", "KA 02", ... */
export function formatTrainCodeLabel(state: GameState, train: Trainset): string {
  return `KA ${getTrainCreationSeq(state, train)}`;
}

/**
 * Formats authentic Indonesian railway display label: "Nama Layanan (Nomor Urut Kereta)"
 * Example: "KA Parahyangan (01)" when assigned to route "KA Parahyangan",
 * or "Trainset 01 (01)" when parked in depot without a route.
 */
export function formatTrainServiceLabel(state: GameState, train: Trainset): string {
  const seqNo = getTrainCreationSeq(state, train);
  const route = train.routeId ? state.routes[train.routeId] : null;
  const serviceName = route?.name?.trim() || train.name.trim();
  return `${serviceName} (${seqNo})`;
}

export function estimateOneWayMinutes(distanceKm: number): number {
  return Math.max(35, Math.round((distanceKm / 72) * 60));
}

/** Returns ordered stop station IDs for a route (always includes origin & terminus). */
export function getRouteStopStationIds(route: Route, override?: string[]): string[] {
  if (route.stationIds.length <= 2) return [...route.stationIds];
  const raw = override ?? route.stopStationIds;
  if (!raw || raw.length === 0) return [...route.stationIds];
  const set = new Set(raw);
  set.add(route.stationIds[0]);
  set.add(route.stationIds[route.stationIds.length - 1]);
  return route.stationIds.filter((sid) => set.has(sid));
}

export type StopPresetId = 'express' | 'intercity' | 'all';

/** Computes 1-tap stop station presets: Express (Major Hubs), Intercity (Major+Medium), or All (Local) */
export function getStopPresetIds(
  state: GameState,
  route: Route,
  preset: StopPresetId
): string[] {
  if (preset === 'all' || route.stationIds.length <= 2) return [...route.stationIds];
  return route.stationIds.filter((sid, idx) => {
    if (idx === 0 || idx === route.stationIds.length - 1) return true;
    const st = state.stations[sid];
    if (!st || st.isJunctionNode) return false;
    if (preset === 'express') return st.stationClass === 'besar';
    return st.stationClass === 'besar' || st.stationClass === 'menengah';
  });
}

export interface SegmentSpeedLimitInfo {
  baseTrackLimitKmh: number;
  effectiveLimitKmh: number;
  isRestricted: boolean;
  restrictionKind: 'none' | 'curve' | 'mountain' | 'event_tsr';
  restrictionLabel: string | null;
  curveMaxDeg: number;
}

/**
 * Computes the sharpest turning angle (degrees, 0..180) along a segment's geographic polyline
 * [from, ...waypoints, to] to automatically identify sharp railway curves!
 */
export function computeSegmentMaxBendDeg(
  from: { lat: number; lng: number } | undefined,
  to: { lat: number; lng: number } | undefined,
  waypoints: Array<[number, number]>
): number {
  if (!from || !to || waypoints.length === 0) return 0;
  const pts: Array<[number, number]> = [
    [from.lat, from.lng],
    ...waypoints,
    [to.lat, to.lng],
  ];
  let maxBend = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const v1x = pts[i][1] - pts[i - 1][1];
    const v1y = pts[i][0] - pts[i - 1][0];
    const v2x = pts[i + 1][1] - pts[i][1];
    const v2y = pts[i + 1][0] - pts[i][0];
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    if (len1 < 1e-6 || len2 < 1e-6) continue;
    const cosA = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (len1 * len2)));
    const bendDeg = (Math.acos(cosA) * 180) / Math.PI;
    if (bendDeg > maxBend) maxBend = bendDeg;
  }
  return Math.round(maxBend);
}

/**
 * Finds the normalized position (0..1) of the sharpest curve vertex along a segment polyline.
 * Clamped to [0.35, 0.65] so the 30% curve band + 15%/15% transition flanks fit cleanly inside [0, 1].
 */
export function computeSegmentCurveCenter01(
  from: { lat: number; lng: number } | undefined,
  to: { lat: number; lng: number } | undefined,
  waypoints: Array<[number, number]>
): number {
  if (!from || !to || waypoints.length === 0) return 0.5;
  const pts: Array<[number, number]> = [
    [from.lat, from.lng],
    ...waypoints,
    [to.lat, to.lng],
  ];
  let maxBend = -1;
  let sharpestIdx = Math.floor(pts.length / 2);
  for (let i = 1; i < pts.length - 1; i++) {
    const v1x = pts[i][1] - pts[i - 1][1];
    const v1y = pts[i][0] - pts[i - 1][0];
    const v2x = pts[i + 1][1] - pts[i][1];
    const v2y = pts[i + 1][0] - pts[i][0];
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    if (len1 < 1e-6 || len2 < 1e-6) continue;
    const cosA = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (len1 * len2)));
    const bendDeg = (Math.acos(cosA) * 180) / Math.PI;
    if (bendDeg > maxBend) {
      maxBend = bendDeg;
      sharpestIdx = i;
    }
  }
  const rawPos = sharpestIdx / Math.max(1, pts.length - 1);
  return Math.max(0.35, Math.min(0.65, rawPos));
}

/**
 * Resolves the active speed limit on a track segment considering:
 * 1. Base track limit (`seg.maxSpeedKmh`)
 * 2. Mountain contour gradient (`grade === 'mountain'`):
 *    - 2.5% sharpest curve core: 10 km/h (Tikungan Pegunungan)
 *    - 12.5% inner curve flank: 20 km/h (Tikungan Pegunungan)
 *    - 15% steep slope transition: 30 km/h (Lereng Pegunungan)
 *    - 30% medium slope approach: 45 km/h (Lereng Pegunungan)
 *    - 40% outer mountain approach: 60 km/h (Pegunungan)
 * 3. Non-mountain sharp curve zones (`curveSpeedLimitKmh` or polyline bend >= 32° -> 60-75 km/h)
 * 4. Active Temporary Speed Restrictions / TASPAT (`state.speedRestrictions`) from weather/landslide/maintenance events
 */
const INITIAL_SEGMENTS_BY_ID: Record<string, TrackSegment> = Object.fromEntries(
  INITIAL_SEGMENTS.map((s) => [s.id, s])
);
const INITIAL_STATIONS_BY_ID: Record<string, Station> = Object.fromEntries(
  INITIAL_STATIONS.map((s) => [s.id, s])
);

/** A segment as the active map defines it, for callers that have no game state at hand. */
function getMapSegment(segId: string): TrackSegment | undefined {
  const map = getActiveMapOverrides();
  const added = map.newSegments[segId];
  if (added) return added;
  const base = INITIAL_SEGMENTS_BY_ID[segId];
  const patch = map.segments[segId];
  return base && patch ? { ...base, distanceKm: patch.distanceKm ?? base.distanceKm } : base;
}

export function getPermanentPointSpeedLimit(
  seg: TrackSegment,
  fromSt: Station | undefined,
  toSt: Station | undefined,
  progress01?: number
): {
  effectiveLimitKmh: number;
  restrictionKind: 'none' | 'curve' | 'mountain';
  restrictionLabel: string | null;
  curveMaxDeg: number;
} {
  const baseTrackLimitKmh = seg.maxSpeedKmh;
  let limit = baseTrackLimitKmh;
  let restrictionKind: 'none' | 'curve' | 'mountain' = 'none';
  let restrictionLabel: string | null = null;

  const curveMaxDeg = computeSegmentMaxBendDeg(fromSt, toSt, seg.waypoints);
  const curveCenter = computeSegmentCurveCenter01(fromSt, toSt, seg.waypoints);
  const p = progress01 ?? curveCenter;

  // 1. Mountain contour speed profile:
  //    2.5% @ 10 km/h | 12.5% @ 20 km/h | 15% @ 30 km/h | 30% @ 45 km/h | 40% @ 60 km/h
  if (seg.grade === 'mountain') {
    const d = Math.abs(p - curveCenter);
    if (d <= 0.0125) {
      limit = Math.min(limit, 10);
      restrictionKind = 'curve';
      restrictionLabel = 'Tikungan Pegunungan 10 km/j';
    } else if (d <= 0.075) {
      limit = Math.min(limit, 20);
      restrictionKind = 'curve';
      restrictionLabel = 'Tikungan Pegunungan 20 km/j';
    } else if (d <= 0.15) {
      limit = Math.min(limit, 30);
      restrictionKind = 'mountain';
      restrictionLabel = 'Lereng Pegunungan 30 km/j';
    } else if (d <= 0.3) {
      limit = Math.min(limit, 45);
      restrictionKind = 'mountain';
      restrictionLabel = 'Lereng Pegunungan 45 km/j';
    } else {
      limit = Math.min(limit, 60);
      restrictionKind = 'mountain';
      restrictionLabel = 'Pegunungan 60 km/j';
    }
  } else {
    // 2. Non-mountain curve speed zone (explicit curveSpeedLimitKmh or derived from waypoints bend angle)
    const inCurveZone =
      progress01 === undefined || (p >= curveCenter - 0.25 && p <= curveCenter + 0.25);
    const curveCap =
      seg.curveSpeedLimitKmh ??
      (curveMaxDeg >= 48 ? 60 : curveMaxDeg >= 32 ? 75 : undefined);
    if (inCurveZone && curveCap !== undefined && curveCap < limit) {
      limit = curveCap;
      restrictionKind = 'curve';
      restrictionLabel = `Tikungan ${curveCap} km/j`;
    }
  }

  // 3. Track Editor custom permanent speed restriction zones (TASPAT)
  if (seg.customSpeedZones && seg.customSpeedZones.length > 0) {
    for (const zone of seg.customSpeedZones) {
      const zMin = Math.min(zone.startFrac, zone.endFrac);
      const zMax = Math.max(zone.startFrac, zone.endFrac);
      if (progress01 === undefined || (p >= zMin && p <= zMax)) {
        if (zone.limitKmh < limit) {
          limit = zone.limitKmh;
          restrictionKind = 'curve';
          restrictionLabel = zone.label?.trim() || `TASPAT ${zone.limitKmh} km/j`;
        }
      }
    }
  }

  return {
    effectiveLimitKmh: Math.max(10, Math.round(limit)),
    restrictionKind,
    restrictionLabel,
    curveMaxDeg,
  };
}

/**
 * Exact harmonic-mean permanent traversal speed of a segment (baked into GAPEKA schedules,
 * so permanent mountain/curve limits NEVER trigger false delays).
 */
const segmentPermSpeedCache = new Map<string, number>();
const segmentAvgSpeedStateCache = new WeakMap<GameState, Map<string, number>>();

export function getSegmentPermanentEffectiveSpeedKmh(
  seg: TrackSegment,
  fromSt?: Station,
  toSt?: Station
): number {
  const wpSig = (seg.waypoints ?? []).map(([la, ln]) => `${la.toFixed(4)},${ln.toFixed(4)}`).join(';');
  const zoneSig = (seg.customSpeedZones ?? [])
    .map((z) => `${z.startFrac.toFixed(2)}-${z.endFrac.toFixed(2)}:${z.limitKmh}`)
    .join(';');
  const cacheKey = `${seg.id}|${seg.maxSpeedKmh}|${seg.curveSpeedLimitKmh ?? ''}|${seg.curveTension ?? ''}|${seg.isDoubleTrack ? 1 : 0}|${seg.grade}|${wpSig}|${zoneSig}|${fromSt?.id ?? ''}:${fromSt?.lat.toFixed(4) ?? ''}|${toSt?.id ?? ''}:${toSt?.lat.toFixed(4) ?? ''}`;
  const cached = segmentPermSpeedCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const samples = 40;
  let invSum = 0;
  for (let i = 0; i < samples; i++) {
    const p = (i + 0.5) / samples;
    const info = getPermanentPointSpeedLimit(seg, fromSt, toSt, p);
    const singleFactor = !seg.isDoubleTrack && info.restrictionKind === 'none' ? 0.9 : 1.0;
    const eff = Math.max(10, info.effectiveLimitKmh * singleFactor);
    invSum += 1 / eff;
  }
  const result = Math.max(10, samples / Math.max(0.0001, invSum));
  if (segmentPermSpeedCache.size < 4000) {
    segmentPermSpeedCache.set(cacheKey, result);
  }
  return result;
}

export function getSegmentEffectiveSpeedLimit(
  state: GameState,
  segmentId: string,
  progress01?: number
): SegmentSpeedLimitInfo {
  const seg = state.segments[segmentId];
  if (!seg) {
    return {
      baseTrackLimitKmh: 100,
      effectiveLimitKmh: 100,
      isRestricted: false,
      restrictionKind: 'none',
      restrictionLabel: null,
      curveMaxDeg: 0,
    };
  }

  const baseTrackLimitKmh = seg.maxSpeedKmh;
  const fromSt = state.stations[seg.fromId];
  const toSt = state.stations[seg.toId];
  const perm = getPermanentPointSpeedLimit(seg, fromSt, toSt, progress01);

  let limit = perm.effectiveLimitKmh;
  let restrictionKind: SegmentSpeedLimitInfo['restrictionKind'] = perm.restrictionKind;
  let restrictionLabel: string | null = perm.restrictionLabel;

  if (construction(state.commuter, segmentId) && limit > 40) {
    limit = 40;
    restrictionKind = 'event_tsr';
    restrictionLabel = 'Pemasangan LAA (40 km/j)';
  }

  // 3. Active Temporary Speed Restrictions (TASPAT Event: Longsor, Banjir, Perawatan Rel)
  const activeTsrs = (state.speedRestrictions ?? []).filter(
    (t) =>
      t.expiresAtSimSec > state.simTimeSec &&
      (t.segmentIds.length === 0 || t.segmentIds.includes(segmentId))
  );
  for (const tsr of activeTsrs) {
    if (tsr.maxSpeedKmh < limit) {
      limit = tsr.maxSpeedKmh;
      restrictionKind = 'event_tsr';
      restrictionLabel = `${tsr.reason} (${tsr.maxSpeedKmh} km/j)`;
    }
  }

  return {
    baseTrackLimitKmh,
    effectiveLimitKmh: Math.max(10, Math.round(limit)),
    isRestricted: restrictionKind !== 'none',
    restrictionKind,
    restrictionLabel,
    curveMaxDeg: perm.curveMaxDeg,
  };
}

/**
 * Estimates exact harmonic-mean effective speed along a segment by integrating 40 spatial samples
 * (exact 2.5% resolution capturing 2.5%@10 / 12.5%@20 / 15%@30 / 30%@45 / 40%@60 mountain profile, curves, & active TSRs).
 */
export function getSegmentAverageEffectiveSpeedKmh(state: GameState, segmentId: string): number {
  let stateMap = segmentAvgSpeedStateCache.get(state);
  if (stateMap) {
    const cached = stateMap.get(segmentId);
    if (cached !== undefined) return cached;
  } else {
    stateMap = new Map<string, number>();
    segmentAvgSpeedStateCache.set(state, stateMap);
  }

  const seg = state.segments[segmentId];
  if (!seg) {
    stateMap.set(segmentId, 100);
    return 100;
  }

  // Fast path: when no active TSR touches this segment, average speed equals cached permanent speed!
  let minActiveTsrKmh = Infinity;
  const tsrs = state.speedRestrictions;
  if (tsrs && tsrs.length > 0) {
    for (let i = 0; i < tsrs.length; i++) {
      const t = tsrs[i];
      if (
        t.expiresAtSimSec > state.simTimeSec &&
        (t.segmentIds.length === 0 || t.segmentIds.includes(segmentId))
      ) {
        if (t.maxSpeedKmh < minActiveTsrKmh) minActiveTsrKmh = t.maxSpeedKmh;
      }
    }
  }

  const fromSt = state.stations[seg.fromId];
  const toSt = state.stations[seg.toId];
  if (minActiveTsrKmh === Infinity) {
    const perm = getSegmentPermanentEffectiveSpeedKmh(seg, fromSt, toSt);
    const rounded = Math.max(10, Math.round(perm * 10) / 10);
    stateMap.set(segmentId, rounded);
    return rounded;
  }

  const samples = 40;
  let invSum = 0;
  for (let i = 0; i < samples; i++) {
    const p = (i + 0.5) / samples;
    const perm = getPermanentPointSpeedLimit(seg, fromSt, toSt, p);
    let limit = perm.effectiveLimitKmh;
    let isRestricted = perm.restrictionKind !== 'none';
    if (minActiveTsrKmh < limit) {
      limit = minActiveTsrKmh;
      isRestricted = true;
    }
    const singleFactor = !seg.isDoubleTrack && !isRestricted ? 0.9 : 1.0;
    const eff = Math.max(10, Math.round(limit) * singleFactor);
    invSum += 1 / eff;
  }
  const res = Math.max(10, Math.round((samples / Math.max(0.0001, invSum)) * 10) / 10);
  stateMap.set(segmentId, res);
  return res;
}

/**
 * Estimates one-way travel time incorporating segment-level speed restrictions
 * (mountain contours, sharp curves, and active event TSRs).
 */
/**
 * Standard minimum station stop dwell duration (minutes):
 * - Stasiun Besar (antarkota): 8 menit
 * - Stasiun Menengah: 6 menit
 * - Stasiun Kecil (lokal): 5 menit
 */
export function getBaseStationDwellMin(
  stationClass?: Station['stationClass'],
  serviceType?: Route['serviceType']
): number {
  if (serviceType === 'commuter') {
    return stationClass === 'besar' ? 2 : 1;
  }
  if (stationClass === 'besar') return 8;
  if (stationClass === 'menengah') return 6;
  return 5;
}

export function estimateRouteOneWayMinutesWithSpeedLimits(
  state: GameState,
  route: Route,
  stopOverride?: string[]
): {
  baseOneWayMin: number;
  speedLimitedOneWayMin: number;
  extraTsrMin: number;
  extraPermanentMin: number;
  activeTsrLabels: string[];
} {
  const baseOneWayMin = estimateRouteOneWayMinutes(route, state.stations, stopOverride, state.segments);
  if (route.segmentIds.length === 0) {
    return {
      baseOneWayMin,
      speedLimitedOneWayMin: baseOneWayMin,
      extraTsrMin: 0,
      extraPermanentMin: 0,
      activeTsrLabels: [],
    };
  }

  const activeStops = getRouteStopStationIds(route, stopOverride);
  const intermediateStops = activeStops.slice(1, -1);
  let stopOverheadMin = 0;
  for (const sid of intermediateStops) {
    const cls = state.stations[sid]?.stationClass;
    stopOverheadMin += getBaseStationDwellMin(cls, route.serviceType);
  }

  let flatNominalRunMin = 0;
  let permRunMin = 0;
  let fullRunMin = 0;
  const tsrLabelSet = new Set<string>();

  const activeTsrs = (state.speedRestrictions ?? []).filter(
    (t) => t.expiresAtSimSec > state.simTimeSec
  );
  const hasAnyActiveTsr = activeTsrs.length > 0;

  for (const segId of route.segmentIds) {
    const seg = state.segments[segId];
    if (!seg) continue;
    const fromSt = state.stations[seg.fromId];
    const toSt = state.stations[seg.toId];
    const permSpd = Math.min(100, getSegmentPermanentEffectiveSpeedKmh(seg, fromSt, toSt));
    const fullSpd = hasAnyActiveTsr
      ? Math.min(100, getSegmentAverageEffectiveSpeedKmh(state, segId))
      : permSpd;
    flatNominalRunMin += (seg.distanceKm / 100) * 60;
    permRunMin += (seg.distanceKm / Math.max(10, permSpd)) * 60;
    fullRunMin += (seg.distanceKm / Math.max(10, fullSpd)) * 60;

    if (hasAnyActiveTsr) {
      const info = getSegmentEffectiveSpeedLimit(state, segId, 0.5);
      if (info.restrictionKind === 'event_tsr' && info.restrictionLabel) {
        tsrLabelSet.add(info.restrictionLabel);
      }
    }
  }

  const flatTotalMin = Math.max(30, Math.round(flatNominalRunMin + stopOverheadMin));
  const permTotalMin = Math.max(30, Math.round(permRunMin + stopOverheadMin));
  const fullTotalMin = Math.max(permTotalMin, Math.round(fullRunMin + stopOverheadMin));
  return {
    baseOneWayMin,
    speedLimitedOneWayMin: fullTotalMin,
    extraPermanentMin: Math.max(0, permTotalMin - flatTotalMin),
    extraTsrMin: Math.max(0, fullTotalMin - permTotalMin),
    activeTsrLabels: Array.from(tsrLabelSet),
  };
}

/**
 * Estimates one-way GAPEKA travel time incorporating:
 * - Every traversed segment's permanent track speed limit (mountain contour 2.5%@10 / 12.5%@20 / 15%@30 / 30%@45 / 40%@60,
 *   sharp curves, and single-track limits — baked into GAPEKA so obeying track limits is NEVER a delay!)
 * - Standard intermediate station dwell (8m besar, 6m menengah, 5m lokal)
 */
const routeOneWayMinCache = new WeakMap<Route, number>();

export function estimateRouteOneWayMinutes(
  route: Route,
  stations?: Record<string, Station>,
  stopOverride?: string[],
  segments?: Record<string, TrackSegment>
): number {
  const canCache = !stopOverride && !segments;
  if (canCache) {
    const cached = routeOneWayMinCache.get(route);
    if (cached !== undefined) return cached;
  }
  const activeStops = getRouteStopStationIds(route, stopOverride);
  const intermediateStops = activeStops.slice(1, -1);
  let runMin = 0;
  if (route.segmentIds.length > 0) {
    for (const segId of route.segmentIds) {
      const seg = segments?.[segId] ?? getMapSegment(segId);
      if (!seg) continue;
      const fromSt = stations?.[seg.fromId] ?? INITIAL_STATIONS_BY_ID[seg.fromId];
      const toSt = stations?.[seg.toId] ?? INITIAL_STATIONS_BY_ID[seg.toId];
      const permSpd = Math.min(100, getSegmentPermanentEffectiveSpeedKmh(seg, fromSt, toSt));
      runMin += (seg.distanceKm / Math.max(10, permSpd)) * 60;
    }
  }
  if (runMin <= 0) {
    runMin = (route.totalDistanceKm / 100) * 60;
  }
  let stopOverheadMin = 0;
  for (const sid of intermediateStops) {
    const cls = stations?.[sid]?.stationClass;
    stopOverheadMin += getBaseStationDwellMin(cls, route.serviceType);
  }
  const minFloor = route.serviceType === 'commuter' ? 12 : 30;
  const result = Math.max(minFloor, Math.round(runMin + stopOverheadMin));
  if (canCache) routeOneWayMinCache.set(route, result);
  return result;
}

export function createDefaultSchedule(
  distanceKm: number,
  oneWayMinOverride?: number,
  serviceType?: Route['serviceType']
): RouteSchedule {
  const oneWayMin = oneWayMinOverride ?? estimateOneWayMinutes(distanceKm);
  if (serviceType === 'commuter') {
    const firstDepartureMin = 300; // 05:00 WIB first KRL commuter train
    const turnaround = 8;
    const returnDepartureMin = Math.round((firstDepartureMin + oneWayMin + turnaround) / 5) * 5;
    const tripsPerDay = 12;
    const headwayMin = 60;
    return {
      firstDepartureMin,
      returnDepartureMin,
      tripsPerDay,
      headwayMin,
      configured: false,
    };
  }
  const firstDepartureMin = 360; // 06:00
  const returnDepartureMin = Math.round((firstDepartureMin + oneWayMin + 30) / 15) * 15;
  const cycleMin = oneWayMin * 2 + 60;
  const tripsPerDay = Math.max(1, Math.min(4, Math.round(960 / Math.max(90, cycleMin))));
  const headwayMin = Math.max(cycleMin, Math.round(900 / Math.max(1, tripsPerDay)));
  return {
    firstDepartureMin,
    returnDepartureMin,
    tripsPerDay,
    headwayMin,
    configured: false,
  };
}

/** Jeda balik bawaan. Dengan 75 menit, rute ke Gambir hanya mencapai 2 trip per hari pada 2× PP. */
export const DEFAULT_TURNAROUND_MIN = 90;
/** Kereta pertama berangkat sekitar 10 menit setelah ditugaskan */
const FIRST_DEPARTURE_LEAD_MIN = 10;

/**
 * Jadwal bawaan relasi di game baru: satu kali pulang-pergi. Jamnya mengikuti penugasan
 * kereta pertama sampai pemain menyimpan jadwalnya sendiri.
 */
function createFollowMeSchedule(simTimeSec: number, oneWayMin: number, startsFromTerminus = false): RouteSchedule {
  const nowMin = Math.floor(simTimeSec / 60) % 1440;
  const departMin = Math.ceil((nowMin + FIRST_DEPARTURE_LEAD_MIN) / 5) * 5;
  const legMin = oneWayMin + DEFAULT_TURNAROUND_MIN;
  // Dari ujung seberang, keberangkatan balik yang jatuh 10 menit lagi
  const first = startsFromTerminus ? departMin - legMin : departMin;
  const firstDepartureMin = ((first % 1440) + 1440) % 1440;
  return {
    firstDepartureMin,
    returnDepartureMin: firstDepartureMin + legMin,
    tripsPerDay: 1,
    headwayMin: getDefaultHeadwayMin(oneWayMin, DEFAULT_TURNAROUND_MIN, 1),
    configured: false,
    autoDefault: true,
  };
}

export interface TimetableTripBlock {
  tripNo: number;
  outboundStartMin: number;
  outboundEndMin: number;
  returnStartMin: number;
  returnEndMin: number;
  turnaroundMin: number;
  hasConflict: boolean;
}

export type GapekaPresetId =
  | 'peak_commuter'
  | 'balanced'
  | 'night_express'
  | 'commuter_dense'
  | 'commuter_rush'
  | 'commuter_max';

export const MAX_INTERCITY_TRIPS_PER_DAY = 6;
export const MAX_COMMUTER_TRIPS_PER_DAY = 36;

export interface GapekaCrossingPoint {
  timeMin: number;
  distanceFraction: number; // 0 = origin, 1 = terminus
  segmentId: string;
  isSingleTrack: boolean;
  outboundTripNo: number;
  returnTripNo: number;
  /** Optional opposing route name when crossing occurs with another active route sharing this corridor */
  otherRouteName?: string;
  otherRouteId?: string;
}

export interface GapekaOvertakePoint {
  timeMin: number;
  distanceFraction: number;
  segmentId: string;
  isSingleTrack: boolean;
  fastRouteName: string;
  slowRouteName: string;
  tripNo: number;
  otherRouteId?: string;
}

export interface GapekaTrackInterval {
  segmentId: string;
  startFrac: number;
  endFrac: number;
  isDoubleTrack: boolean;
}

export interface GapekaAnalysis {
  blocks: TimetableTripBlock[];
  oneWayMin: number;
  turnaroundMin: number;
  minRequiredTrainsets: number;
  assignedTrainsets: number;
  singleTrackSegments: number;
  trackIntervals: GapekaTrackInterval[];
  crossings: GapekaCrossingPoint[];
  singleTrackCrossings: number;
  overtakes: GapekaOvertakePoint[];
  /** Estimated daily signal delay (min) from single-track crossings & station siding overtakes */
  estimatedSignalDelayMin: number;
  peakCapturePct: number;
  avgDemandMultiplier: number;
  frequencyMultiplier: number;
  hasTurnaroundViolation: boolean;
  hasHeadwayOverlap: boolean;
  /** True whenever any trip crosses 24:00 WIB into the next day (H+1) — valid overnight operation! */
  hasMidnightOverflow: boolean;
  /** Semantic alias for overnight (cross-midnight H+1) train schedules */
  hasOvernightService: boolean;
  /** Number of trips that cross 24:00 WIB into H+1 */
  overnightTripsCount: number;
  /** True only when a wrapped overnight return collides with next-day Trip #1 departure */
  hasCyclicCollision: boolean;
  /** Extra travel minutes added by mountain contour, sharp curves, or active event TSRs */
  extraSpeedLimitMin?: number;
  /** True when active speed limits squeeze turnaround or induce a schedule conflict */
  hasSpeedLimitConflict?: boolean;
  /** Active TASPAT / speed restriction labels affecting this route */
  activeSpeedRestrictions?: string[];
  grade: 'A' | 'B' | 'C' | 'D';
  summary: string;
  infoNotes: string[];
  warnings: string[];
}

export interface GapekaTutorialCheckItem {
  id: 'morning_peak' | 'safe_turnaround' | 'multi_trip_clean';
  label: string;
  detail: string;
  met: boolean;
}

export interface GapekaTutorialChecks {
  items: GapekaTutorialCheckItem[];
  allMet: boolean;
  completedCount: number;
}

/** Dynamic flexible headway bounds (30m min for intercity; 10m min & up to 36x PP for KRL commuter) */
export function getHeadwayBoundsForTrips(
  tripsPerDay: number,
  serviceType?: Route['serviceType']
): { min: number; max: number } {
  if (serviceType === 'commuter') {
    const min = 10;
    if (tripsPerDay <= 1) return { min, max: 1440 };
    const max = Math.max(min, Math.floor(1440 / tripsPerDay / 5) * 5);
    return { min, max };
  }
  const min = 30;
  if (tripsPerDay <= 1) return { min, max: 1440 };
  if (tripsPerDay === 2) return { min, max: 960 };
  const max = Math.max(min, Math.floor(1440 / tripsPerDay / 15) * 15);
  return { min, max };
}

/**
 * Jarak antarkeberangkatan bawaan bila satu kereta harus melayani semuanya: jeda yang sama
 * di kedua ujung. Kereta sering tiba 4–44 menit lebih lambat dari perkiraan, jadi jeda pendek
 * di stasiun asal membuatnya melewatkan keberangkatan berikutnya sampai besok.
 */
export function getDefaultHeadwayMin(
  oneWayMin: number,
  turnaroundMin: number,
  tripsPerDay: number,
  serviceType?: Route['serviceType']
): number {
  const bounds = getHeadwayBoundsForTrips(tripsPerDay, serviceType);
  const cycle = Math.ceil(((oneWayMin + turnaroundMin) * 2) / 15) * 15;
  return Math.max(bounds.min, Math.min(bounds.max, cycle));
}

export function getRecommendedGapekaPreset(
  distanceKm: number,
  preset: GapekaPresetId,
  oneWayMinOverride?: number
): RouteSchedule {
  const oneWayMin = oneWayMinOverride ?? estimateOneWayMinutes(distanceKm);
  const roundTo15 = (m: number) => Math.round(m / 15) * 15;
  const roundTo5 = (m: number) => Math.round(m / 5) * 5;

  if (preset === 'commuter_dense' || preset === 'commuter_rush' || preset === 'commuter_max') {
    const isMax = preset === 'commuter_max';
    const isRush = preset === 'commuter_rush';
    const firstDepartureMin = 300; // 05:00 WIB
    const turnaround = isMax || isRush ? 6 : 8;
    const returnDepartureMin = roundTo5(firstDepartureMin + oneWayMin + turnaround);
    const tripsPerDay = isMax ? MAX_COMMUTER_TRIPS_PER_DAY : isRush ? 24 : 18;
    const headwayMin = isMax ? 30 : isRush ? 45 : 55;
    return {
      firstDepartureMin,
      returnDepartureMin,
      tripsPerDay,
      headwayMin,
      configured: true,
    };
  }

  if (preset === 'peak_commuter') {
    const firstDepartureMin = 390; // 06:30 WIB (Puncak Pagi 1.40x)
    const turnaround = 40;
    const returnDepartureMin = Math.min(1320, roundTo15(firstDepartureMin + oneWayMin + turnaround));
    const singleCycle = oneWayMin * 2 + turnaround + 30;
    const tripsPerDay = Math.max(2, Math.min(4, Math.floor((1380 - firstDepartureMin) / Math.max(120, singleCycle))));
    const bounds = getHeadwayBoundsForTrips(tripsPerDay);
    const headwayMin = Math.max(roundTo15(singleCycle), 180);
    return {
      firstDepartureMin,
      returnDepartureMin,
      tripsPerDay,
      headwayMin: Math.max(bounds.min, Math.min(bounds.max, headwayMin)),
      configured: true,
    };
  }

  if (preset === 'night_express') {
    const firstDepartureMin = 1140; // 19:00 WIB (Kereta Malam Lintas Hari -> tiba H+1!)
    const turnaround = 45;
    const returnDepartureMin = roundTo15(firstDepartureMin + oneWayMin + turnaround);
    return {
      firstDepartureMin,
      returnDepartureMin,
      tripsPerDay: 1,
      headwayMin: 720,
      configured: true,
    };
  }

  // 'balanced' — Optimal 2-3x PP catching both morning and afternoon peaks with 1 trainset
  const firstDepartureMin = 390; // 06:30 WIB
  const turnaround = 40;
  const returnDepartureMin = roundTo15(firstDepartureMin + oneWayMin + turnaround);
  const minSafeHeadway = roundTo15(oneWayMin * 2 + turnaround + 30);
  const maxOneTrainTrips = Math.max(
    2,
    Math.min(3, Math.floor((1410 - firstDepartureMin - (oneWayMin * 2 + turnaround)) / Math.max(120, minSafeHeadway)) + 1)
  );
  const bounds = getHeadwayBoundsForTrips(maxOneTrainTrips);
  return {
    firstDepartureMin,
    returnDepartureMin,
    tripsPerDay: maxOneTrainTrips,
    headwayMin: Math.max(bounds.min, Math.min(bounds.max, Math.max(120, minSafeHeadway))),
    configured: true,
  };
}

export function computeScheduleBlocks(
  route: Route,
  stations?: Record<string, Station>,
  stopOverride?: string[]
): TimetableTripBlock[] {
  const isCommuter = isCommuterRoute(route);
  const minTurn = isCommuter ? 6 : 15;
  const maxTrips = isCommuter ? MAX_COMMUTER_TRIPS_PER_DAY : MAX_INTERCITY_TRIPS_PER_DAY;
  const minHeadway = isCommuter ? 10 : 30;
  const sched = route.schedule ?? createDefaultSchedule(route.totalDistanceKm, undefined, route.serviceType);
  const oneWayMin = estimateRouteOneWayMinutes(route, stations, stopOverride);
  const baseTurnaround = sched.returnDepartureMin - (sched.firstDepartureMin + oneWayMin);
  const effectiveTurnaround = Math.max(minTurn, baseTurnaround);
  const blocks: TimetableTripBlock[] = [];

  if (sched.customTripBlocks && sched.customTripBlocks.length > 0) {
    const sortedCustom = [...sched.customTripBlocks].sort((a, b) => a.tripNo - b.tripNo);
    for (let i = 0; i < sortedCustom.length; i++) {
      const cb = sortedCustom[i];
      const outStart = cb.outboundStartMin;
      const outEnd = outStart + oneWayMin;
      // Support next-day return times cleanly (e.g. ML 15:00->04:00 (+1), GMR 16:00 (+1))
      const retStart =
        cb.returnStartMin < outEnd && cb.returnStartMin + 1440 - outEnd >= minTurn
          ? cb.returnStartMin + 1440
          : cb.returnStartMin;
      const retEnd = retStart + oneWayMin;
      const rawTurn = retStart - outEnd;
      blocks.push({
        tripNo: cb.tripNo || i + 1,
        outboundStartMin: outStart,
        outboundEndMin: outEnd,
        returnStartMin: retStart,
        returnEndMin: retEnd,
        turnaroundMin: Math.max(minTurn, rawTurn),
        hasConflict: rawTurn < minTurn,
      });
    }
  } else {
    for (let i = 0; i < Math.max(1, Math.min(maxTrips, sched.tripsPerDay)); i++) {
      const shift = i * Math.max(minHeadway, sched.headwayMin);
      const outStart = sched.firstDepartureMin + shift;
      const outEnd = outStart + oneWayMin;
      const retStart = sched.returnDepartureMin + shift;
      const retEnd = retStart + oneWayMin;
      const hasConflict =
        baseTurnaround < minTurn ||
        (!isCommuter && i > 0 && outStart < blocks[i - 1].returnEndMin + minTurn);
      blocks.push({
        tripNo: i + 1,
        outboundStartMin: outStart,
        outboundEndMin: outEnd,
        returnStartMin: retStart,
        returnEndMin: retEnd,
        turnaroundMin: effectiveTurnaround,
        hasConflict,
      });
    }
  }

  // Append any extra PP frequency slots added specifically for idle-trainset rotation
  if (sched.extraIdleSlots && sched.extraIdleSlots.length > 0) {
    for (const extra of sched.extraIdleSlots) {
      const outStart = extra.outboundStartMin;
      const outEnd = outStart + oneWayMin;
      const retStart = extra.returnStartMin;
      const retEnd = retStart + oneWayMin;
      const turn = Math.max(15, retStart - outEnd);
      blocks.push({
        tripNo: extra.tripNo,
        outboundStartMin: outStart,
        outboundEndMin: outEnd,
        returnStartMin: retStart,
        returnEndMin: retEnd,
        turnaroundMin: turn,
        hasConflict: retStart - outEnd < 15,
      });
    }
  }
  return blocks;
}

const GAPEKA_DAY_MIN = 1440;
const GAPEKA_YIELD_STEP_MIN = 15;
const GAPEKA_CLEARANCE_MIN = 2;

interface GapekaReservation {
  fromId: string;
  start: number;
  end: number;
  followMin: number;
}

export function planGapekaYield(
  state: GameState,
  route: Route,
  schedule = route.schedule,
  stopIds?: string[]
): { shiftMin: number | null; schedule: RouteSchedule; conflictingRoutes: string[] } {
  const assigned = new Set(Object.values(state.trainsets).flatMap(getTrainAssignedRouteIds));
  const sharedSegments = new Set(route.segmentIds);
  const protectedServices = Object.values(state.routes).filter((service) =>
    service.id !== route.id && service.active &&
    (service.schedule?.configured || assigned.has(service.id)) &&
    service.segmentIds.some((id) => sharedSegments.has(id))
  );
  if (!protectedServices.length) return { shiftMin: 0, schedule, conflictingRoutes: [] };

  const reservations = (service: Route, stops?: string[]) => {
    const blocks = computeScheduleBlocks(service, state.stations, stops);
    const runMin = estimateRouteOneWayMinutes(service, state.stations, stops);
    const totalKm = Math.max(1, service.totalDistanceKm);
    const bySegment = new Map<string, GapekaReservation[]>();
    let passedKm = 0;

    service.segmentIds.forEach((id, i) => {
      const segment = state.segments[id];
      const start = (passedKm / totalKm) * runMin;
      passedKm += segment?.distanceKm ?? 20;
      if (!segment || !sharedSegments.has(id)) return;
      const end = (passedKm / totalKm) * runMin;
      const followMin = Math.max(GAPEKA_CLEARANCE_MIN, (end - start) * (segment.isDoubleTrack ? 0.12 : 0.28));
      const windows = bySegment.get(id) ?? [];
      for (const block of blocks) {
        windows.push(
          { fromId: service.stationIds[i], start: block.outboundStartMin + start, end: block.outboundStartMin + end, followMin },
          { fromId: service.stationIds[i + 1], start: block.returnStartMin + runMin - end, end: block.returnStartMin + runMin - start, followMin }
        );
      }
      bySegment.set(id, windows);
    });
    return bySegment;
  };

  const proposed = reservations({ ...route, schedule }, stopIds);
  const offsets = GAPEKA_DAY_MIN / GAPEKA_YIELD_STEP_MIN;
  const blocked = new Int32Array(offsets + 1);
  const conflictingRoutes = new Set<string>();
  for (const oldRoute of protectedServices) {
    for (const [segmentId, oldWindows] of reservations(oldRoute)) {
      const segment = state.segments[segmentId];
      for (const current of proposed.get(segmentId) ?? []) {
        for (const old of oldWindows) {
          const sameDirection = current.fromId === old.fromId;
          if (!sameDirection && segment.isDoubleTrack) continue;

          // Outside this interval the new train either clears the block before the old
          // service or follows it with enough clearance and without passing it on track.
          const latestBefore = sameDirection
            ? Math.min(old.start - current.start - current.followMin, old.end - current.end - GAPEKA_CLEARANCE_MIN)
            : old.start - current.end - GAPEKA_CLEARANCE_MIN;
          const earliestAfter = sameDirection
            ? Math.max(old.start - current.start + old.followMin, old.end - current.end + GAPEKA_CLEARANCE_MIN)
            : old.end - current.start + GAPEKA_CLEARANCE_MIN;

          const firstDay = Math.ceil(-earliestAfter / GAPEKA_DAY_MIN);
          const lastDay = Math.floor((GAPEKA_DAY_MIN - latestBefore) / GAPEKA_DAY_MIN);
          for (let day = firstDay; day <= lastDay; day++) {
            const dayOffset = day * GAPEKA_DAY_MIN;
            const first = Math.max(0, Math.floor((latestBefore + dayOffset) / GAPEKA_YIELD_STEP_MIN) + 1);
            const last = Math.min(offsets - 1, Math.ceil((earliestAfter + dayOffset) / GAPEKA_YIELD_STEP_MIN) - 1);
            if (first > last) continue;
            blocked[first]++;
            blocked[last + 1]--;
            if (first === 0) conflictingRoutes.add(oldRoute.name);
          }
        }
      }
    }
  }

  let active = 0;
  for (let i = 0; i < offsets; i++) {
    active += blocked[i];
    if (active > 0) continue;
    const shiftMin = i * GAPEKA_YIELD_STEP_MIN;
    if (!shiftMin) return { shiftMin, schedule, conflictingRoutes: [] };
    const sameDayShift = shiftMin - Math.floor((schedule.firstDepartureMin + shiftMin) / GAPEKA_DAY_MIN) * GAPEKA_DAY_MIN;
    const shiftBlock = <T extends { outboundStartMin: number; returnStartMin: number }>(block: T): T => ({
      ...block,
      outboundStartMin: block.outboundStartMin + sameDayShift,
      returnStartMin: block.returnStartMin + sameDayShift,
    });
    return {
      shiftMin,
      schedule: {
        ...schedule,
        firstDepartureMin: schedule.firstDepartureMin + sameDayShift,
        returnDepartureMin: schedule.returnDepartureMin + sameDayShift,
        customTripBlocks: schedule.customTripBlocks?.map(shiftBlock),
        extraIdleSlots: schedule.extraIdleSlots?.map(shiftBlock),
      },
      conflictingRoutes: Array.from(conflictingRoutes),
    };
  }
  return { shiftMin: null, schedule, conflictingRoutes: Array.from(conflictingRoutes) };
}

/**
 * Comprehensive GAPEKA engineering evaluation:
 * - Concurrent fleet requirement (sweepline across 00:00–24:00)
 * - Outbound vs Return crossing intersections (highlighting Single-Track Persilangan)
 * - Time-of-Day Peak Hour capture & Frequency Multiplier
 * - Turnaround safety, headway overlap & midnight overflow audit
 */
const routeGapekaStateCache = new WeakMap<GameState, Map<string, GapekaAnalysis>>();
const routeGapekaStructCache = new Map<string, GapekaAnalysis>();
const gapekaNetworkSigByState = new WeakMap<GameState, string>();
const gapekaDoubleHashBySegments = new WeakMap<GameState['segments'], number>();

function getGapekaNetworkSignature(state: GameState): string {
  const cached = gapekaNetworkSigByState.get(state);
  if (cached !== undefined) return cached;
  let routeSig = '';
  for (const r of Object.values(state.routes)) {
    if (!r.active) continue;
    const sc = r.schedule;
    routeSig += `${r.id}:${sc ? `${sc.firstDepartureMin},${sc.returnDepartureMin},${sc.tripsPerDay},${sc.headwayMin},${sc.customTripBlocks?.length ?? 0},${sc.extraIdleSlots?.length ?? 0}` : 'd'}:${r.stopStationIds?.length ?? 0}|`;
  }
  let doubleHash = gapekaDoubleHashBySegments.get(state.segments);
  if (doubleHash === undefined) {
    doubleHash = 0;
    let bit = 1;
    for (const s of Object.values(state.segments)) {
      if (s.isDoubleTrack) doubleHash = (doubleHash * 31 + bit) | 0;
      bit++;
    }
    gapekaDoubleHashBySegments.set(state.segments, doubleHash);
  }
  let tsrSig = '';
  for (const t of state.speedRestrictions ?? []) {
    if (t.expiresAtSimSec > state.simTimeSec) {
      tsrSig += `${t.id}:${t.maxSpeedKmh}:${t.segmentIds.length};`;
    }
  }
  const sig = `${routeSig}#${doubleHash}#${tsrSig}`;
  gapekaNetworkSigByState.set(state, sig);
  return sig;
}

export function evaluateRouteGapeka(
  state: GameState,
  route: Route,
  scheduleOverride?: RouteSchedule,
  stopOverride?: string[]
): GapekaAnalysis {
  const stateRoute = state.routes[route.id];
  const sameRouteConfig =
    stateRoute === route ||
    (Boolean(stateRoute) &&
      stateRoute.active === route.active &&
      stateRoute.schedule === route.schedule &&
      stateRoute.stopStationIds === route.stopStationIds &&
      stateRoute.segmentIds === route.segmentIds &&
      stateRoute.totalDistanceKm === route.totalDistanceKm &&
      stateRoute.serviceType === route.serviceType &&
      stateRoute.name === route.name);
  const canCache = !scheduleOverride && !stopOverride && sameRouteConfig;
  if (canCache) {
    const stateHit = routeGapekaStateCache.get(state)?.get(route.id);
    if (stateHit) return stateHit;

    let assignedCount = 0;
    for (const t of Object.values(state.trainsets)) {
      if (getTrainAssignedRouteIds(t).includes(route.id)) assignedCount++;
    }
    const structKey = `${route.id}|${assignedCount}|${getGapekaNetworkSignature(state)}`;
    const structHit = routeGapekaStructCache.get(structKey);
    if (structHit) {
      let map = routeGapekaStateCache.get(state);
      if (!map) {
        map = new Map<string, GapekaAnalysis>();
        routeGapekaStateCache.set(state, map);
      }
      map.set(route.id, structHit);
      return structHit;
    }

    const result = evaluateRouteGapekaUncached(state, route, scheduleOverride, stopOverride);
    if (routeGapekaStructCache.size > 256) routeGapekaStructCache.clear();
    routeGapekaStructCache.set(structKey, result);
    let map = routeGapekaStateCache.get(state);
    if (!map) {
      map = new Map<string, GapekaAnalysis>();
      routeGapekaStateCache.set(state, map);
    }
    map.set(route.id, result);
    return result;
  }
  return evaluateRouteGapekaUncached(state, route, scheduleOverride, stopOverride);
}

function evaluateRouteGapekaUncached(
  state: GameState,
  route: Route,
  scheduleOverride?: RouteSchedule,
  stopOverride?: string[]
): GapekaAnalysis {
  const sched = scheduleOverride ?? route.schedule ?? createDefaultSchedule(route.totalDistanceKm);
  const effectiveStops = getRouteStopStationIds(route, stopOverride);
  const previewRoute: Route = { ...route, schedule: sched, stopStationIds: effectiveStops };
  const speedTiming = estimateRouteOneWayMinutesWithSpeedLimits(state, previewRoute, effectiveStops);
  const effectiveOneWayMin =
    speedTiming.extraTsrMin > 0
      ? speedTiming.speedLimitedOneWayMin
      : speedTiming.baseOneWayMin;
  const rawBlocks = computeScheduleBlocks(previewRoute, state.stations, effectiveStops);
  // Shift arrival times when active Event TSR slows down the corridor so conflicts are caught accurately!
  const blocks =
    speedTiming.extraTsrMin > 0
      ? rawBlocks.map((b) => {
          const outEnd = b.outboundStartMin + effectiveOneWayMin;
          const retEnd = b.returnStartMin + effectiveOneWayMin;
          const turn = b.returnStartMin - outEnd;
          return {
            ...b,
            outboundEndMin: outEnd,
            returnEndMin: retEnd,
            turnaroundMin: turn,
            hasConflict: turn < 20,
          };
        })
      : rawBlocks;
  const oneWayMin = effectiveOneWayMin;
  const turnaroundMin = sched.returnDepartureMin - (sched.firstDepartureMin + oneWayMin);

  // 1. Minimum physical trainsets needed (exact 24-hour cyclic decomposition, supporting multi-day >24h cycles like ML 15:00 <-> GMR 16:00!)
  const sweepEvents: Array<{ t: number; delta: number }> = [];
  for (const b of blocks) {
    const start = b.outboundStartMin;
    const end = b.returnEndMin + 15;
    const span = Math.max(1, end - start);
    const fullDays = Math.floor(span / 1440);
    const rem = span % 1440;
    if (fullDays > 0) {
      sweepEvents.push({ t: 0, delta: fullDays }, { t: 1440, delta: -fullDays });
    }
    if (rem > 0) {
      const sMod = ((start % 1440) + 1440) % 1440;
      const eMod = (sMod + rem) % 1440;
      if (sMod + rem <= 1440) {
        sweepEvents.push({ t: sMod, delta: 1 }, { t: sMod + rem, delta: -1 });
      } else {
        // Crosses midnight (24:00 -> 00:00 H+1): split into [sMod..1440] and [0..eMod]
        sweepEvents.push({ t: sMod, delta: 1 }, { t: 1440, delta: -1 });
        if (eMod > 0) {
          sweepEvents.push({ t: 0, delta: 1 }, { t: eMod, delta: -1 });
        }
      }
    }
  }
  sweepEvents.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.delta - b.delta));
  let curActive = 0;
  let minRequiredTrainsets = 1;
  for (const ev of sweepEvents) {
    curActive += ev.delta;
    if (curActive > minRequiredTrainsets) minRequiredTrainsets = curActive;
  }
  minRequiredTrainsets = Math.max(
    minRequiredTrainsets,
    countRemainingCyclesNeeded(route, blocks)
  );

  const assignedTrainsets = Object.values(state.trainsets).filter((t) =>
    getTrainAssignedRouteIds(t).includes(route.id)
  ).length;

  // 2. Cumulative segment fractions for crossing & overtake detection (single-track vs double-track)
  const segRanges: Array<{
    id: string;
    fromStId: string;
    toStId: string;
    startFrac: number;
    endFrac: number;
    isDoubleTrack: boolean;
  }> = [];
  let accKm = 0;
  const totalKm = Math.max(1, route.totalDistanceKm);
  let singleTrackSegments = 0;
  for (let sIdx = 0; sIdx < route.segmentIds.length; sIdx++) {
    const segId = route.segmentIds[sIdx];
    const seg = state.segments[segId];
    const len = seg?.distanceKm ?? 20;
    const isDouble = seg?.isDoubleTrack ?? true;
    if (!isDouble) singleTrackSegments++;
    segRanges.push({
      id: segId,
      fromStId: route.stationIds[sIdx] ?? seg?.fromId ?? '',
      toStId: route.stationIds[sIdx + 1] ?? seg?.toId ?? '',
      startFrac: accKm / totalKm,
      endFrac: (accKm + len) / totalKm,
      isDoubleTrack: isDouble,
    });
    accKm += len;
  }

  const trackIntervals: GapekaTrackInterval[] = segRanges.map((sr) => ({
    segmentId: sr.id,
    startFrac: sr.startFrac,
    endFrac: sr.endFrac,
    isDoubleTrack: sr.isDoubleTrack,
  }));

  // 2a. Self-route outbound vs return crossings
  const crossings: GapekaCrossingPoint[] = [];
  for (const outB of blocks) {
    for (const retB of blocks) {
      const tCross = (outB.outboundStartMin + retB.returnStartMin + oneWayMin) / 2;
      if (
        tCross > outB.outboundStartMin + 2 &&
        tCross < outB.outboundEndMin - 2 &&
        tCross > retB.returnStartMin + 2 &&
        tCross < retB.returnEndMin - 2
      ) {
        const frac = (tCross - outB.outboundStartMin) / Math.max(1, oneWayMin);
        const segMatch =
          segRanges.find((sr) => frac >= sr.startFrac && frac <= sr.endFrac) ?? segRanges[0];
        crossings.push({
          timeMin: Math.round(tCross),
          distanceFraction: Number(frac.toFixed(3)),
          segmentId: segMatch?.id ?? '',
          isSingleTrack: segMatch ? !segMatch.isDoubleTrack : false,
          outboundTripNo: outB.tripNo,
          returnTripNo: retB.tripNo,
        });
      }
    }
  }

  // 2b. Cross-route shared corridor Persilangan (Single Track) & Penyusulan (Express vs Local Overtake)!
  const overtakes: GapekaOvertakePoint[] = [];
  const myAvgSpeedKmPerMin = totalKm / Math.max(1, oneWayMin);
  const segIndexById = new Map(segRanges.map((sr) => [sr.id, sr]));

  for (const otherRoute of Object.values(state.routes)) {
    if (otherRoute.id === route.id || !otherRoute.active) continue;
    const sharedSegs = otherRoute.segmentIds.filter((sid) => segIndexById.has(sid));
    if (sharedSegs.length === 0) continue;

    const otherBlocks = computeScheduleBlocks(otherRoute, state.stations);
    const otherOneWay = estimateRouteOneWayMinutes(otherRoute, state.stations);
    const otherTotalKm = Math.max(1, otherRoute.totalDistanceKm);
    const otherAvgSpeedKmPerMin = otherTotalKm / Math.max(1, otherOneWay);

    // Build segment time fractions on otherRoute
    let otherAccKm = 0;
    const otherSegFracs = new Map<
      string,
      { fromStId: string; toStId: string; startFrac: number; endFrac: number }
    >();
    for (let j = 0; j < otherRoute.segmentIds.length; j++) {
      const sid = otherRoute.segmentIds[j];
      const len = state.segments[sid]?.distanceKm ?? 20;
      otherSegFracs.set(sid, {
        fromStId: otherRoute.stationIds[j] ?? '',
        toStId: otherRoute.stationIds[j + 1] ?? '',
        startFrac: otherAccKm / otherTotalKm,
        endFrac: (otherAccKm + len) / otherTotalKm,
      });
      otherAccKm += len;
    }

    // Check shared segments for opposing single-track crossings OR same-direction overtakes
    for (const sid of sharedSegs) {
      const mySR = segIndexById.get(sid)!;
      const otSR = otherSegFracs.get(sid)!;
      const sameOrientation = mySR.fromStId === otSR.fromStId && mySR.toStId === otSR.toStId;

      for (const myB of blocks) {
        const mySegOutS = myB.outboundStartMin + mySR.startFrac * oneWayMin;
        const mySegOutE = myB.outboundStartMin + mySR.endFrac * oneWayMin;
        const mySegRetS = myB.returnStartMin + (1 - mySR.endFrac) * oneWayMin;
        const mySegRetE = myB.returnStartMin + (1 - mySR.startFrac) * oneWayMin;

        for (const otB of otherBlocks) {
          const otSegOutS = otB.outboundStartMin + otSR.startFrac * otherOneWay;
          const otSegOutE = otB.outboundStartMin + otSR.endFrac * otherOneWay;
          const otSegRetS = otB.returnStartMin + (1 - otSR.endFrac) * otherOneWay;
          const otSegRetE = otB.returnStartMin + (1 - otSR.startFrac) * otherOneWay;

          const checkPair = (
            aS: number,
            aE: number,
            bS: number,
            bE: number,
            isOpposite: boolean,
            tripNo: number
          ) => {
            const modA = ((aS % 1440) + 1440) % 1440;
            const modAE = modA + (aE - aS);
            const modB = ((bS % 1440) + 1440) % 1440;
            const modBE = modB + (bE - bS);
            const overlaps = Math.max(modA, modB) < Math.min(modAE, modBE);
            if (!overlaps) return;

            const midT = Math.round((Math.max(modA, modB) + Math.min(modAE, modBE)) / 2);
            const midFrac = Number(((mySR.startFrac + mySR.endFrac) / 2).toFixed(3));

            if (isOpposite && !mySR.isDoubleTrack) {
              if (
                !crossings.some(
                  (c) => c.segmentId === sid && Math.abs(c.timeMin - midT) < 12
                )
              ) {
                crossings.push({
                  timeMin: midT,
                  distanceFraction: midFrac,
                  segmentId: sid,
                  isSingleTrack: true,
                  outboundTripNo: tripNo,
                  returnTripNo: otB.tripNo,
                  otherRouteName: otherRoute.name,
                  otherRouteId: otherRoute.id,
                });
              }
            } else if (
              !isOpposite &&
              Math.abs(myAvgSpeedKmPerMin - otherAvgSpeedKmPerMin) > 0.06
            ) {
              // Same-direction faster train catches slower train -> Penyusulan!
              if (
                !overtakes.some(
                  (ov) => ov.segmentId === sid && Math.abs(ov.timeMin - midT) < 18
                )
              ) {
                const iAmFaster = myAvgSpeedKmPerMin > otherAvgSpeedKmPerMin;
                overtakes.push({
                  timeMin: midT,
                  distanceFraction: midFrac,
                  segmentId: sid,
                  isSingleTrack: !mySR.isDoubleTrack,
                  fastRouteName: iAmFaster ? route.name : otherRoute.name,
                  slowRouteName: iAmFaster ? otherRoute.name : route.name,
                  tripNo,
                  otherRouteId: otherRoute.id,
                });
              }
            }
          };

          // Outbound vs Outbound & Outbound vs Return
          checkPair(mySegOutS, mySegOutE, otSegOutS, otSegOutE, !sameOrientation, myB.tripNo);
          checkPair(mySegOutS, mySegOutE, otSegRetS, otSegRetE, sameOrientation, myB.tripNo);
          // Return vs Outbound & Return vs Return
          checkPair(mySegRetS, mySegRetE, otSegOutS, otSegOutE, sameOrientation, myB.tripNo);
          checkPair(mySegRetS, mySegRetE, otSegRetS, otSegRetE, !sameOrientation, myB.tripNo);
        }
      }
    }
  }

  const singleTrackCrossings = crossings.filter((c) => c.isSingleTrack).length;
  const estimatedSignalDelayMin = singleTrackCrossings * 7 + overtakes.length * 4;

  // 3. Time-of-Day Peak Hour Capture & Avg Demand Multiplier
  const departureTimes: number[] = [];
  for (const b of blocks) {
    departureTimes.push(b.outboundStartMin, b.returnStartMin);
  }
  let peakHits = 0;
  let demandSum = 0;
  for (const mins of departureTimes) {
    const tod = getTimeOfDayMultiplier((mins % 1440) * 60);
    demandSum += tod.multiplier;
    if (tod.multiplier >= 1.35) peakHits++;
  }
  const peakCapturePct =
    departureTimes.length > 0 ? Math.round((peakHits / departureTimes.length) * 100) : 0;
  const avgDemandMultiplier =
    departureTimes.length > 0 ? Number((demandSum / departureTimes.length).toFixed(2)) : 1.0;
  const frequencyMultiplier = calculateFrequencyMultiplier(sched.tripsPerDay);

  // 4. Operational Validation Flags (Crossing 24:00 / H+1 is ALLOWED for overnight trains!)
  const hasTurnaroundViolation = turnaroundMin < 20;
  const hasHeadwayOverlap = blocks.some(
    (b, idx) => idx > 0 && b.outboundStartMin < blocks[idx - 1].returnEndMin + 15
  );
  const overnightBlocks = blocks.filter((b) => b.outboundEndMin > 1440 || b.returnEndMin > 1440);
  const overnightTripsCount = overnightBlocks.length;
  const hasMidnightOverflow = overnightTripsCount > 0;
  const hasOvernightService = hasMidnightOverflow;

  // Cyclic collision only occurs if the last overnight trip wraps around midnight AND overlaps next day's Trip #1!
  const firstStart = blocks[0]?.outboundStartMin ?? 0;
  const lastEnd = blocks[blocks.length - 1]?.returnEndMin ?? 0;
  const hasCyclicCollision =
    lastEnd > 1440 && lastEnd - 1440 > firstStart - 15 && (blocks.length > 1 || lastEnd - firstStart > 1425);

  const infoNotes: string[] = [];
  if (hasOvernightService) {
    const latestArrival = Math.max(...blocks.map((b) => b.returnEndMin));
    infoNotes.push(
      `Operasi Lintas Hari (H+1): ${overnightTripsCount} trip melewati pukul 24:00 WIB (tiba akhir ${formatMinutesWithDay(latestArrival)}). Valid untuk KA malam & jarak jauh.`
    );
  }
  if (overtakes.length > 0) {
    infoNotes.push(
      `Penyusulan Terdeteksi (${overtakes.length} titik): KA berkecepatan lebih rendah otomatis menepi di jalur belok stasiun untuk disusul KA Ekspres (est. antre ~${overtakes.length * 4} mnt).`
    );
  }

  const warnings: string[] = [];
  if (hasTurnaroundViolation) {
    warnings.push(
      `Jeda langsir terlalu sempit (${Math.max(0, Math.round(turnaroundMin))} mnt). Minimal 25 mnt agar kru sempat memutar lokomotif & menjaga OTP.`
    );
  }
  if (hasCyclicCollision) {
    warnings.push(
      `Rotasi lintas hari (H+1) menabrak jadwal Trip #1 keesokan hari (${formatMinutesWithDay(lastEnd)} vs ${formatMinutesHHMM(firstStart)}) — butuh minimal ${minRequiredTrainsets} armada atau kurangi frekuensi.`
    );
  }
  if (hasHeadwayOverlap) {
    warnings.push(
      `Jadwal tumpang tindih — butuh minimal ${minRequiredTrainsets} rangkaian beroperasi paralel pada relasi ini.`
    );
  }
  if (singleTrackCrossings > 0) {
    warnings.push(
      `Terdeteksi ${singleTrackCrossings} titik persilangan di jalur tunggal (est. antre sinyal ~${singleTrackCrossings * 7} mnt/hari). Kereta berprioritas rendah wajib berhenti di stasiun silang — upgrade Jalur Ganda untuk meniadakan antrean!`
    );
  }
  if (peakCapturePct === 0) {
    warnings.push(
      'Belum ada keberangkatan di Jam Puncak (06:00–09:00 / 15:00–19:00). Geser jam berangkat agar okupansi naik hingga 1,40×!'
    );
  }

  // Check origin & destination station platform congestion across all active routes within ±6 min
  const checkEndpointPlatformCongestion = (endpointId: string, myDepMins: number[]) => {
    const epSt = state.stations[endpointId];
    if (!epSt || myDepMins.length === 0) return;
    const totalPlats = getStationPlatformCount(epSt);
    const otherDepMins: number[] = [];
    for (const otherR of Object.values(state.routes)) {
      if (!otherR.active || otherR.id === route.id) continue;
      const oOrig = otherR.stationIds[0];
      const oDest = otherR.stationIds[otherR.stationIds.length - 1];
      if (oOrig !== endpointId && oDest !== endpointId) continue;
      const oBlocks = computeScheduleBlocks(otherR, state.stations);
      for (const ob of oBlocks) {
        if (oOrig === endpointId) otherDepMins.push(((ob.outboundStartMin % 1440) + 1440) % 1440);
        if (oDest === endpointId) otherDepMins.push(((ob.returnStartMin % 1440) + 1440) % 1440);
      }
    }
    if (otherDepMins.length === 0) return;
    let peakSimultaneous = 0;
    let peakMinute = 0;
    for (const m of myDepMins) {
      let count = 1;
      for (const om of otherDepMins) {
        const diff = Math.abs(m - om);
        const circ = Math.min(diff, 1440 - diff);
        if (circ <= 6) count++;
      }
      if (count > peakSimultaneous) {
        peakSimultaneous = count;
        peakMinute = m;
      }
    }
    if (peakSimultaneous > totalPlats) {
      warnings.push(
        `Padat Peron ${epSt.code} (${peakSimultaneous} KA dalam ±6 mnt pukul ${formatMinutesHHMM(peakMinute)} WIB vs ${totalPlats} jalur) — geser jadwal ±5–10 mnt atau tambah jalur stasiun agar masuk/keluar peron lancar.`
      );
    }
  };
  checkEndpointPlatformCongestion(
    route.stationIds[0],
    blocks.map((b) => ((b.outboundStartMin % 1440) + 1440) % 1440)
  );
  checkEndpointPlatformCongestion(
    route.stationIds[route.stationIds.length - 1],
    blocks.map((b) => ((b.returnStartMin % 1440) + 1440) % 1440)
  );

  // 5. Compute Overall GAPEKA Engineering Grade (overnight H+1 service is NOT penalized unless cyclic collision!)
  let score = 100;
  if (hasTurnaroundViolation) score -= 35;
  else if (turnaroundMin < 25) score -= 12;
  if (hasCyclicCollision && assignedTrainsets < minRequiredTrainsets) score -= 18;
  if (hasHeadwayOverlap && assignedTrainsets < minRequiredTrainsets) score -= 18;
  if (peakCapturePct === 0) score -= 22;
  else if (peakCapturePct < 35) score -= 8;
  if (sched.tripsPerDay < 2 && !hasOvernightService) score -= 12;
  if (singleTrackCrossings > 0) score -= Math.min(18, singleTrackCrossings * 5);

  const grade: GapekaAnalysis['grade'] =
    score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 50 ? 'C' : 'D';

  const summary =
    grade === 'A'
      ? hasOvernightService
        ? 'GAPEKA Lintas Hari Prima — rotasi H+1 aman, jeda langsir cukup, bebas bentrok.'
        : 'GAPEKA Prima — Jam Puncak optimal, jeda langsir aman, bebas bentrok.'
      : grade === 'B'
        ? 'GAPEKA Layak Operasi — masih bisa dioptimalkan di jam puncak / headway.'
        : grade === 'C'
          ? 'GAPEKA Kurang Efisien — perbaiki jeda langsir atau jam berangkat.'
          : 'GAPEKA Bermasalah — potensi keterlambatan OTP & bentrok jadwal tinggi!';

  const extraSpeedLimitMin = speedTiming.extraPermanentMin + speedTiming.extraTsrMin;
  const hasSpeedLimitConflict =
    (speedTiming.extraTsrMin > 0 || speedTiming.extraPermanentMin >= 15) &&
    (hasTurnaroundViolation || hasCyclicCollision || hasHeadwayOverlap);

  if (speedTiming.activeTsrLabels.length > 0) {
    warnings.push(
      `TASPAT Aktif (${speedTiming.activeTsrLabels.join(', ')}): durasi tempuh melambat +${speedTiming.extraTsrMin} mnt. Periksa ulang jeda turnaround agar tidak bentrok!`
    );
  } else if (speedTiming.extraPermanentMin >= 10) {
    infoNotes.push(
      `Kontur pegunungan/tikungan menambah estimasi tempuh ~+${speedTiming.extraPermanentMin} mnt dibanding lintas datar.`
    );
  }

  return {
    blocks,
    oneWayMin,
    turnaroundMin,
    minRequiredTrainsets,
    assignedTrainsets,
    singleTrackSegments,
    trackIntervals,
    crossings,
    singleTrackCrossings,
    overtakes,
    estimatedSignalDelayMin,
    peakCapturePct,
    avgDemandMultiplier,
    frequencyMultiplier,
    hasTurnaroundViolation,
    hasHeadwayOverlap,
    hasMidnightOverflow,
    hasOvernightService,
    overnightTripsCount,
    hasCyclicCollision,
    extraSpeedLimitMin,
    hasSpeedLimitConflict,
    activeSpeedRestrictions: speedTiming.activeTsrLabels,
    grade,
    summary,
    infoNotes,
    warnings,
  };
}

/** Interactive 3-step certification checks for Tutorial Step 4 (GAPEKA Academy) */
export function getGapekaTutorialChecks(
  state: GameState,
  route: Route,
  scheduleOverride?: RouteSchedule,
  stopOverride?: string[]
): GapekaTutorialChecks {
  const sched = scheduleOverride ?? route.schedule ?? createDefaultSchedule(route.totalDistanceKm);
  const analysis = evaluateRouteGapeka(state, route, sched, stopOverride);

  const capturesMorningPeak = sched.firstDepartureMin >= 360 && sched.firstDepartureMin <= 510; // 06:00 - 08:30
  const safeTurnaround = analysis.turnaroundMin >= 25 && analysis.turnaroundMin <= 120;
  const secondTripStart =
    sched.tripsPerDay >= 2 ? (sched.firstDepartureMin + sched.headwayMin) % 1440 : -1;
  const hasAfternoonTrip = secondTripStart >= 780 && secondTripStart <= 1170; // 13:00 - 19:30 (sore)
  const multiTripClean =
    sched.tripsPerDay >= 2 &&
    !analysis.hasCyclicCollision &&
    !analysis.hasHeadwayOverlap &&
    !analysis.hasTurnaroundViolation &&
    analysis.grade === 'A';

  const items: GapekaTutorialCheckItem[] = [
    {
      id: 'morning_peak',
      label: 'Berangkat Pagi (06:00–08:30 WIB)',
      detail: capturesMorningPeak
        ? `Berangkat ${formatMinutesHHMM(sched.firstDepartureMin)} WIB memotong Jam Puncak Pagi (1,40× penumpang)!`
        : `Saat ini ${formatMinutesHHMM(sched.firstDepartureMin)} WIB. Geser slider "Berangkat" ke 06:00–08:30 WIB.`,
      met: capturesMorningPeak,
    },
    {
      id: 'safe_turnaround',
      label: 'Jeda Langsir Terminus Aman (25–120 mnt)',
      detail: safeTurnaround
        ? `Jeda langsir ${analysis.turnaroundMin} menit — aman untuk putar lokomotif & bersih kabin.`
        : `Saat ini ${Math.max(0, analysis.turnaroundMin)} menit. Geser slider "Kembali" agar jeda langsir ≥ 25 menit.`,
      met: safeTurnaround,
    },
    {
      id: 'multi_trip_clean',
      label: 'Frekuensi 2× PP Pagi–Sore & Nilai A',
      detail: multiTripClean
        ? `${sched.tripsPerDay}× PP/hari (${hasAfternoonTrip ? 'Pagi–Sore PP' : 'multi-trip'}) tercapai dengan Nilai GAPEKA A!`
        : analysis.hasCyclicCollision
          ? 'Rotasi lintas hari (H+1) menabrak Trip #1 besok pagi — rapatkan headway.'
          : analysis.hasHeadwayOverlap
            ? 'Jadwal tumpang tindih — lebarkan Headway agar 1 armada cukup tanpa bentrok.'
            : sched.tripsPerDay < 2
              ? 'Naikkan slider Frekuensi minimal ke 2× PP/hari (keberangkatan pagi & sore PP).'
              : `Nilai saat ini ${analysis.grade} — atur Headway (7–9 jam) & Jam Berangkat agar tembus Nilai A!`,
      met: multiTripClean,
    },
  ];

  const completedCount = items.filter((i) => i.met).length;
  return {
    items,
    allMet: completedCount === items.length,
    completedCount,
  };
}

export interface NextGapekaSlot {
  tripNo: number;
  departureMin: number;
  waitSimSec: number;
  alignedToSlot: boolean;
}

/**
 * Finds the next GAPEKA departure slot for a train at origin (direction === 1) or terminus (direction === -1).
 * If a GAPEKA slot falls within [minTurnaroundMin .. 150 min] ahead, aligns departure directly to that slot!
 */
export function getNextGapekaDeparture(
  route: Route,
  simTimeSec: number,
  direction: 1 | -1,
  minTurnaroundMin: number
): NextGapekaSlot {
  const blocks = computeScheduleBlocks(route);
  const simMinOfDay = (((simTimeSec / 60) % 1440) + 1440) % 1440;
  const minWaitMin = Math.max(15, minTurnaroundMin);

  let bestDelta = Infinity;
  let bestSlot: { tripNo: number; depMin: number } = {
    tripNo: 1,
    depMin: direction === 1 ? blocks[0].outboundStartMin : blocks[0].returnStartMin,
  };

  for (const b of blocks) {
    const depMin = (direction === 1 ? b.outboundStartMin : b.returnStartMin) % 1440;
    let delta = depMin - simMinOfDay;
    if (delta < minWaitMin) delta += 1440;
    if (delta < bestDelta) {
      bestDelta = delta;
      bestSlot = { tripNo: b.tripNo, depMin };
    }
  }

  // ALWAYS adhere strictly to the next real GAPEKA slot so trains NEVER auto-depart off-schedule!
  return {
    tripNo: bestSlot.tripNo,
    departureMin: Math.round(bestSlot.depMin),
    waitSimSec: Math.max(600, Math.round(bestDelta * 60)),
    alignedToSlot: bestDelta > minWaitMin + 2,
  };
}

export interface TrainStopScheduleItem {
  stationId: string;
  code: string;
  name: string;
  stationClass: Station['stationClass'];
  distanceFromOriginKm: number;
  scheduledHHMM: string;
  /** Synchronized GAPEKA departure time at intermediate stopping stations */
  scheduledDepartureHHMM?: string;
  /** Projected live time at this station when train is behind GAPEKA */
  estimatedHHMM?: string;
  /** Live delay in minutes relative to GAPEKA at this station */
  delayMin?: number;
  dwellMin: number;
  /** Extra dwell minutes added dynamically by scheduled crossing (Silang) or overtake (Susul) */
  dwellExtraMin?: number;
  /** Human-readable reason for extra dwell (e.g. "Silang KA", "Disusul KA Cepat") */
  dwellReason?: string;
  /** True if train stops here to board/alight; false if pass-through (Langsung / LS) */
  isStop: boolean;
  state: 'passed' | 'current' | 'upcoming';
}

export interface RouteGapekaStopTime {
  stationId: string;
  distanceFromOriginKm: number;
  arrivalMin: number;
  departureMin: number;
  dwellMin: number;
  baseDwellMin: number;
  crossingExtraMin: number;
  overtakeExtraMin: number;
  dwellExtraMin: number;
  dwellReason: string | null;
  isStop: boolean;
}

export interface StationDynamicDwellInfo {
  baseMin: number;
  crossingExtraMin: number;
  overtakeExtraMin: number;
  totalMin: number;
  reason: string | null;
}

/**
 * Computes dynamic station dwell time for a station on a route:
 * - Base dwell by station class (Besar >= 8m, Menengah 6m, Kecil/Lokal >= 5m)
 * - Automatically adds +6m when a scheduled Single-Track Crossing (Persilangan) falls on an adjacent segment
 * - Automatically adds +5m when a scheduled Overtake (Penyusulan) slows this route at an adjacent segment
 */
export function getScheduledStationDwellInfo(
  state: GameState,
  route: Route,
  stationId: string,
  analysisOverride?: GapekaAnalysis,
  stopSet: ReadonlySet<string> = new Set(getRouteStopStationIds(route))
): StationDynamicDwellInfo {
  const idx = route.stationIds.indexOf(stationId);
  const st = state.stations[stationId];
  const isEndpoint = idx <= 0 || idx >= route.stationIds.length - 1;
  const isStop = isEndpoint || stopSet.has(stationId);

  const baseMin = !isStop
    ? 0
    : isEndpoint
      ? route.turnaroundMin
      : getBaseStationDwellMin(st?.stationClass, route.serviceType);

  if (isEndpoint || idx === -1) {
    return { baseMin, crossingExtraMin: 0, overtakeExtraMin: 0, totalMin: baseMin, reason: null };
  }

  const analysis = analysisOverride ?? evaluateRouteGapeka(state, route);
  const segBefore = idx > 0 ? route.segmentIds[idx - 1] : null;
  const segAfter = idx < route.segmentIds.length ? route.segmentIds[idx] : null;
  const adjacentSegs = new Set([segBefore, segAfter].filter(Boolean) as string[]);

  // Yielding schedules (including newly saved GAPEKA routes that overlap existing ones)
  // dynamically extend station dwell on crossings (Silang) and overtakes (Susul)!
  const hasCrossingHere = analysis.crossings.some(
    (c) => c.isSingleTrack && adjacentSegs.has(c.segmentId)
  );
  const hasOvertakeHere = analysis.overtakes.some(
    (ov) => ov.slowRouteName === route.name && adjacentSegs.has(ov.segmentId)
  );

  const crossingExtraMin = hasCrossingHere ? 6 : 0;
  const overtakeExtraMin = hasOvertakeHere ? 5 : 0;
  const totalMin = baseMin + crossingExtraMin + overtakeExtraMin;

  const reasonParts: string[] = [];
  if (crossingExtraMin > 0) reasonParts.push(`+${crossingExtraMin}m Silang`);
  if (overtakeExtraMin > 0) reasonParts.push(`+${overtakeExtraMin}m Susul`);

  return {
    baseMin,
    crossingExtraMin,
    overtakeExtraMin,
    totalMin,
    reason: reasonParts.length > 0 ? reasonParts.join(' • ') : null,
  };
}

/**
 * Single authoritative GAPEKA stop-by-stop timeline for a route in a given direction.
 * Shared by Train Details (TrainSideDrawer) and Station Timetable Boards so stop times,
 * minimum dwells (8m besar / 6m menengah / 5m lokal), and Silang/Susul extensions match 100%.
 */
export function computeRouteGapekaStopTimes(
  state: GameState,
  route: Route,
  baseDepMin: number,
  direction: 1 | -1,
  analysisOverride?: GapekaAnalysis
): RouteGapekaStopTime[] {
  const orderedStations =
    direction === 1 ? [...route.stationIds] : [...route.stationIds].reverse();
  const orderedSegIds =
    direction === 1 ? [...route.segmentIds] : [...route.segmentIds].reverse();
  const stopSet = new Set(getRouteStopStationIds(route));
  const analysis = analysisOverride ?? evaluateRouteGapeka(state, route);
  const totalDist = Math.max(1, route.totalDistanceKm);

  const dwellInfos = orderedStations.map((sid) =>
    getScheduledStationDwellInfo(state, route, sid, analysis, stopSet)
  );
  const totalBaseIntermediateDwellMin = dwellInfos.reduce((sum, info, idx) => {
    if (idx === 0 || idx === orderedStations.length - 1) return sum;
    return sum + info.baseMin;
  }, 0);
  const runBudgetMin = Math.max(15, analysis.oneWayMin - totalBaseIntermediateDwellMin);

  // Weight each segment by its actual permanent speed-limited travel time (so mountain contours & curves
  // are baked accurately into every single intermediate station's GAPEKA arrival/departure time!).
  const rawSegRunMins = orderedSegIds.map((segId) => {
    const seg = state.segments[segId];
    if (!seg) return (25 / 100) * 60;
    const fromSt = state.stations[seg.fromId];
    const toSt = state.stations[seg.toId];
    const permSpd = Math.min(100, getSegmentPermanentEffectiveSpeedKmh(seg, fromSt, toSt));
    return (seg.distanceKm / Math.max(10, permSpd)) * 60;
  });
  const totalRawSegRunMin = rawSegRunMins.reduce((s, v) => s + v, 0);
  const runScale = totalRawSegRunMin > 0 ? runBudgetMin / totalRawSegRunMin : 1;

  const results: RouteGapekaStopTime[] = [];
  let accKm = 0;
  let curMin = baseDepMin;

  for (let idx = 0; idx < orderedStations.length; idx++) {
    const sid = orderedStations[idx];
    const isEndpoint = idx === 0 || idx === orderedStations.length - 1;
    const isStop = isEndpoint || stopSet.has(sid);
    const dwellInfo = dwellInfos[idx];
    const dwellExtraMin = dwellInfo.crossingExtraMin + dwellInfo.overtakeExtraMin;

    const arrivalMin = curMin;
    const stopDwellMin = idx === 0 || idx === orderedStations.length - 1 ? 0 : isStop ? dwellInfo.totalMin : 0;
    const departureMin = arrivalMin + stopDwellMin;

    results.push({
      stationId: sid,
      distanceFromOriginKm: Math.round(accKm),
      arrivalMin,
      departureMin,
      dwellMin: dwellInfo.totalMin,
      baseDwellMin: dwellInfo.baseMin,
      crossingExtraMin: dwellInfo.crossingExtraMin,
      overtakeExtraMin: dwellInfo.overtakeExtraMin,
      dwellExtraMin,
      dwellReason: dwellInfo.reason,
      isStop,
    });

    curMin = departureMin;
    if (idx < orderedSegIds.length) {
      const segDist = state.segments[orderedSegIds[idx]]?.distanceKm ?? 25;
      accKm += segDist;
      curMin +=
        totalRawSegRunMin > 0
          ? rawSegRunMins[idx] * runScale
          : (segDist / totalDist) * runBudgetMin;
    }
  }

  return results;
}

export interface TrainLiveTelemetry {
  routeName: string;
  originCode: string;
  destCode: string;
  directionLabel: string;
  overallProgressPct: number;
  elapsedTripMin: number;
  effectiveSpeedKmh: number;
  targetSpeedKmh: number;
  motionPhase: TrainMotionPhase;
  locoMaxSpeedKmh: number;
  trackMaxSpeedKmh: number;
  trackConditionLabel: string;
  activeSpeedLimitKind?: SegmentSpeedLimitInfo['restrictionKind'];
  activeSpeedLimitLabel?: string | null;
  remainingDistanceKm: number;
  remainingToNextStopKm: number;
  etaNextStopMin: number;
  etaTerminusMin: number;
  etaTerminusHHMM: string;
  /** Synchronized GAPEKA scheduled arrival at terminus */
  scheduledTerminusHHMM: string;
  /** Authoritative live delay in minutes (synchronized with GAPEKA schedule variance + holds) */
  liveDelayMin: number;
  /** Structured root-cause diagnosis of any current delay */
  delayDiagnosis: TrainDelayDiagnosis;
  fuelNeededRemainingL: number;
  fuelNeededFullTripL: number;
  /** Onboard diesel fuel currently carried in this locomotive's own tank */
  onboardFuelL: number;
  onboardFuelMaxL: number;
  onboardFuelPct: number;
  /** Estimated remaining range (km) on current onboard locomotive fuel */
  onboardRangeKm: number;
  depotFuelL: number;
  depotFuelMaxL: number;
  depotFuelPct: number;
  estimatedTripsLeft: number;
  activeTripNo: number;
  scheduledDepartureHHMM: string;
  stops: TrainStopScheduleItem[];
}

interface TrainTelemetryCacheEntry {
  trainRef: Trainset;
  simTimeSec: number;
  status: Trainset['status'];
  progress: number;
  track: number | null | undefined;
  result: TrainLiveTelemetry | null;
}

const trainLiveTelemetryCache = new WeakMap<GameState, Map<string, TrainTelemetryCacheEntry>>();

/** Computes complete live telemetry for the Train Side Inspector Drawer (WeakMap-cached per GameState) */
export function computeTrainLiveTelemetry(
  state: GameState,
  train: Trainset
): TrainLiveTelemetry | null {
  let byTrain = trainLiveTelemetryCache.get(state);
  if (!byTrain) {
    byTrain = new Map();
    trainLiveTelemetryCache.set(state, byTrain);
  }
  const hit = byTrain.get(train.id);
  if (
    hit &&
    hit.trainRef === train &&
    hit.simTimeSec === state.simTimeSec &&
    hit.status === train.status &&
    hit.progress === train.segmentProgress &&
    hit.track === train.assignedPlatformTrack
  ) {
    return hit.result;
  }
  const result = computeTrainLiveTelemetryUncached(state, train);
  byTrain.set(train.id, {
    trainRef: train,
    simTimeSec: state.simTimeSec,
    status: train.status,
    progress: train.segmentProgress,
    track: train.assignedPlatformTrack,
    result,
  });
  return result;
}

function computeTrainLiveTelemetryUncached(
  state: GameState,
  train: Trainset
): TrainLiveTelemetry | null {
  const route = train.routeId ? state.routes[train.routeId] : null;
  const metrics = computeConsistMetrics(train.locoSpecId, train.carriageSpecIds);
  const depotFuelL = Math.round(state.fuel.currentLiters);
  const depotFuelMaxL = Math.max(1, Math.round(state.fuel.maxCapacityLiters));
  const depotFuelPct = Math.round((depotFuelL / depotFuelMaxL) * 100);

  const isEmu = Boolean(metrics.isElectricEmu);
  const onboardFuelMaxL = isEmu ? 0 : getLocoFuelCapacityL(train.locoSpecId);
  const onboardFuelL = isEmu ? 0 : Math.round(getTrainOnboardFuelL(train));
  const onboardFuelPct = isEmu
    ? 100
    : Math.max(0, Math.min(100, Math.round((onboardFuelL / Math.max(1, onboardFuelMaxL)) * 100)));
  const onboardRangeKm =
    !isEmu && metrics.fuelPerKmL > 0 ? Math.round(onboardFuelL / metrics.fuelPerKmL) : 0;

  const activeShunt = train.activeShuntRun ?? null;
  const shuntToName = activeShunt
    ? state.stations[activeShunt.toStationId]?.name ?? activeShunt.toStationId
    : '';
  const shuntLiveSpeed = activeShunt
    ? Math.max(
        15,
        Math.round(
          typeof train.currentSpeedKmh === 'number' && train.currentSpeedKmh > 0
            ? train.currentSpeedKmh
            : activeShunt.speedKmh || 45
        )
      )
    : 0;
  const shuntTargetSpeed = activeShunt
    ? Math.round(
        typeof train.targetSpeedKmh === 'number' && train.targetSpeedKmh > 0
          ? train.targetSpeedKmh
          : activeShunt.speedKmh || 45
      )
    : 0;
  const shuntMotionPhase: TrainMotionPhase = activeShunt
    ? train.motionPhase && train.motionPhase !== 'stopped'
      ? train.motionPhase
      : 'cruising'
    : 'stopped';
  const shuntConditionLabel = activeShunt
    ? activeShunt.kind === 'station_to_depot'
      ? `Langsir Pulang → Depo ${shuntToName}`
      : `Langsir → Peron ${shuntToName}`
    : null;

  if (!route || route.segmentIds.length === 0) {
    return {
      routeName: activeShunt
        ? shuntConditionLabel!
        : 'Parkir di Depo (Belum Ditugaskan)',
      originCode: activeShunt
        ? state.stations[activeShunt.fromStationId]?.code ?? activeShunt.fromStationId
        : train.homeDepotId,
      destCode: activeShunt
        ? state.stations[activeShunt.toStationId]?.code ?? activeShunt.toStationId
        : '—',
      directionLabel: activeShunt ? 'Sedang Langsir' : 'Siaga Depo',
      overallProgressPct: activeShunt
        ? Math.round(
            ((activeShunt.currentPathIndex + activeShunt.segmentProgress) /
              Math.max(1, activeShunt.pathSegmentIds.length)) *
              100
          )
        : 0,
      elapsedTripMin: 0,
      effectiveSpeedKmh: shuntLiveSpeed,
      targetSpeedKmh: shuntTargetSpeed,
      motionPhase: shuntMotionPhase,
      locoMaxSpeedKmh: metrics.maxSpeedKmh,
      trackMaxSpeedKmh: activeShunt ? activeShunt.speedKmh || 45 : 0,
      trackConditionLabel: shuntConditionLabel ?? 'Parkir Depo',
      remainingDistanceKm: 0,
      remainingToNextStopKm: 0,
      etaNextStopMin: 0,
      etaTerminusMin: 0,
      etaTerminusHHMM: '--:--',
      scheduledTerminusHHMM: '--:--',
      liveDelayMin: 0,
      delayDiagnosis: {
        totalDelayMin: 0,
        scheduleVarianceMin: 0,
        isDelayed: false,
        statusLabel: 'Siaga Depo',
        primaryCause: null,
        causes: [],
      },
      fuelNeededRemainingL: 0,
      fuelNeededFullTripL: 0,
      onboardFuelL,
      onboardFuelMaxL,
      onboardFuelPct,
      onboardRangeKm,
      depotFuelL,
      depotFuelMaxL,
      depotFuelPct,
      estimatedTripsLeft: 0,
      activeTripNo: 1,
      scheduledDepartureHHMM: '--:--',
      stops: [],
    };
  }

  const orderedStations =
    train.direction === 1 ? [...route.stationIds] : [...route.stationIds].reverse();
  const orderedSegIds =
    train.direction === 1 ? [...route.segmentIds] : [...route.segmentIds].reverse();

  // Map train.currentSegmentIndex into orderedSegIds index (0 .. N-1)
  const orderedSegIdx =
    train.direction === 1
      ? train.currentSegmentIndex
      : Math.max(0, route.segmentIds.length - 1 - train.currentSegmentIndex);

  const reqStaff = getRequiredStaff(state);
  const crewAdequate =
    state.staff.masinis >= reqStaff.masinis && state.staff.kondektur >= reqStaff.kondektur;
  const crewSpeedFactor = crewAdequate ? 1.0 : 0.78;

  const segSpeedKmh = (segId: string): number => {
    const seg = state.segments[segId];
    if (!seg) return 75;
    const avgTrackSpeed = getSegmentAverageEffectiveSpeedKmh(state, segId);
    return Math.max(
      10,
      Math.min(metrics.maxSpeedKmh, avgTrackSpeed) * crewSpeedFactor
    );
  };

  const activeSegId = orderedSegIds[Math.min(orderedSegIdx, orderedSegIds.length - 1)];
  const activeSeg = state.segments[activeSegId];
  const activeLimitInfo = activeSeg
    ? getSegmentEffectiveSpeedLimit(state, activeSegId, train.segmentProgress)
    : null;
  const trackMaxSpeedKmh = activeShunt
    ? activeShunt.speedKmh || 45
    : activeLimitInfo?.effectiveLimitKmh ?? activeSeg?.maxSpeedKmh ?? 100;
  const trackConditionLabel = shuntConditionLabel
    ? shuntConditionLabel
    : !activeSeg
      ? 'Siaga'
      : activeLimitInfo?.restrictionLabel
        ? activeLimitInfo.restrictionLabel
        : activeSeg.grade === 'mountain'
          ? activeSeg.isDoubleTrack
            ? 'Tanjakan • Jalur Ganda'
            : 'Tanjakan • Jalur Tunggal'
          : activeSeg.isDoubleTrack
            ? 'Datar • Jalur Ganda'
            : 'Datar • Jalur Tunggal';
  const fallbackCruiseSpeed = Math.round(Math.min(segSpeedKmh(activeSegId), trackMaxSpeedKmh));
  const currentSpeed = activeShunt
    ? shuntLiveSpeed
    : train.status === 'running'
      ? Math.round(
          typeof train.currentSpeedKmh === 'number' ? train.currentSpeedKmh : fallbackCruiseSpeed
        )
      : 0;
  const targetSpeed = activeShunt
    ? shuntTargetSpeed
    : train.status === 'running'
      ? Math.round(
          typeof train.targetSpeedKmh === 'number' ? train.targetSpeedKmh : fallbackCruiseSpeed
        )
      : 0;
  const motionPhase: TrainMotionPhase = activeShunt
    ? shuntMotionPhase
    : train.status === 'running'
      ? (train.motionPhase ?? 'cruising')
      : 'stopped';

  const stopSet = new Set(getRouteStopStationIds(route));
  const gapekaAudit = evaluateRouteGapeka(state, route);

  // Distance traveled & remaining along the current direction (using synchronized dynamic dwells!)
  let traveledKm = 0;
  let estimatedElapsedMin = 0;
  let remainingKm = 0;
  let remainingToNextStopKm = 0;
  let foundNextStop = false;
  let remainingTimeMin = train.status === 'running' ? 0 : Math.ceil(train.timerSimSec / 60);
  let etaNextStopMin = train.status === 'running' ? 0 : Math.ceil(train.timerSimSec / 60);

  orderedSegIds.forEach((segId, idx) => {
    const seg = state.segments[segId];
    const dist = seg?.distanceKm ?? 25;
    const spd = segSpeedKmh(segId);
    const nextStationId = orderedStations[idx + 1];
    const stopsAtNext = idx + 1 === orderedStations.length - 1 || stopSet.has(nextStationId);
    const dwell =
      idx > 0 && stopSet.has(orderedStations[idx])
        ? getScheduledStationDwellInfo(state, route, orderedStations[idx], gapekaAudit).totalMin
        : 0;

    if (idx < orderedSegIdx) {
      traveledKm += dist;
      estimatedElapsedMin += (dist / spd) * 60 + (idx > 0 ? dwell : 0);
    } else if (idx === orderedSegIdx) {
      const prog = Math.max(0, Math.min(1, train.segmentProgress));
      traveledKm += dist * prog;
      estimatedElapsedMin += (dist * prog / spd) * 60;
      if (idx > 0) estimatedElapsedMin += Math.max(0, dwell - train.timerSimSec / 60);
      const rem = dist * (1 - prog);
      remainingKm += rem;
      const legMin = (rem / spd) * 60;
      remainingTimeMin += legMin;
      if (!foundNextStop) {
        remainingToNextStopKm += rem;
        etaNextStopMin += legMin;
        if (stopsAtNext) foundNextStop = true;
      }
    } else {
      remainingKm += dist;
      const legMin = (dist / spd) * 60;
      remainingTimeMin += dwell + legMin;
      if (!foundNextStop) {
        remainingToNextStopKm += dist;
        etaNextStopMin += dwell + legMin;
        if (stopsAtNext) foundNextStop = true;
      }
    }
  });

  const totalDist = Math.max(1, route.totalDistanceKm);
  const overallProgressPct = Math.max(0, Math.min(100, Math.round((traveledKm / totalDist) * 100)));
  const waitingAtOrigin = orderedSegIdx === 0 && train.status !== 'running' && train.status !== 'breakdown';
  const elapsedTripMin =
    waitingAtOrigin || train.status === 'parked' || train.status === 'maintenance'
      ? 0
      : Math.max(0, Math.floor(
          train.tripDepartureSimSec === undefined
            ? estimatedElapsedMin
            : (state.simTimeSec - train.tripDepartureSimSec) / 60
        ));

  const simMinOfDay = (((state.simTimeSec / 60) % 1440) + 1440) % 1440;
  const etaTerminusMin = Math.max(0, Math.round(remainingTimeMin));
  const etaTerminusHHMM = formatMinutesWithDay(simMinOfDay + etaTerminusMin);

  const fuelNeededRemainingL = Math.ceil(remainingKm * metrics.fuelPerKmL);
  const fuelNeededFullTripL = Math.ceil(totalDist * 2 * metrics.fuelPerKmL);
  const estimatedTripsLeft =
    fuelNeededFullTripL > 0 ? Math.floor(onboardFuelL / fuelNeededFullTripL) : 0;

  // Build synchronized GAPEKA stop times aligned to active block (with 8m/6m/5m + crossing/overtake dwell!)
  const blocks = gapekaAudit.blocks;
  const activeTripNo = Math.max(1, Math.min(blocks.length, train.currentTripNo ?? 1));
  const activeBlock = blocks[activeTripNo - 1] ?? blocks[0];
  const baseDepMin =
    train.scheduledDepartureMin ??
    (train.direction === 1 ? activeBlock.outboundStartMin : activeBlock.returnStartMin);
  const gapekaStops = computeRouteGapekaStopTimes(
    state,
    route,
    baseDepMin,
    train.direction,
    gapekaAudit
  );
  const firstRemainingStationIdx = orderedSegIdx + (train.status === 'running' ? 1 : 0);
  const nextStopIdx = orderedStations.findIndex(
    (id, idx) => idx >= firstRemainingStationIdx && stopSet.has(id)
  );

  const scheduledTerminusMin =
    gapekaStops[gapekaStops.length - 1]?.arrivalMin ?? baseDepMin + gapekaAudit.oneWayMin;
  const scheduledTerminusHHMM = formatMinutesWithDay(scheduledTerminusMin);

  const originLateDelta = circularMinuteDelta(simMinOfDay, baseDepMin);
  const isActiveOnTrip =
    train.status === 'running' ||
    train.status === 'waiting_signal' ||
    train.status === 'waiting_fuel' ||
    train.status === 'breakdown' ||
    (train.status === 'boarding' && (!waitingAtOrigin || (originLateDelta > 1 && originLateDelta <= 360)));

  const terminusVarianceMin = circularMinuteDelta(simMinOfDay + etaTerminusMin, scheduledTerminusMin);
  const nextTargetStop =
    gapekaStops[nextStopIdx >= 0 ? nextStopIdx : Math.min(firstRemainingStationIdx, gapekaStops.length - 1)];
  const nextStopVarianceMin = nextTargetStop
    ? circularMinuteDelta(simMinOfDay + Math.max(0, Math.round(etaNextStopMin)), nextTargetStop.arrivalMin)
    : terminusVarianceMin;
  const rawScheduleVarianceMin = isActiveOnTrip
    ? Math.max(terminusVarianceMin, nextStopVarianceMin)
    : 0;
  const scheduleVarianceMin =
    rawScheduleVarianceMin >= -120 && rawScheduleVarianceMin <= 720 ? rawScheduleVarianceMin : 0;

  let departedLateMin = 0;
  if (typeof train.tripDepartureSimSec === 'number') {
    const depMod = (((train.tripDepartureSimSec / 60) % 1440) + 1440) % 1440;
    const depDelta = circularMinuteDelta(depMod, baseDepMin);
    if (depDelta > 1 && depDelta <= 360) departedLateMin = depDelta;
  }

  let passedCrossingExtraMin = 0;
  let passedOvertakeExtraMin = 0;
  for (let i = 0; i < gapekaStops.length && i <= firstRemainingStationIdx; i++) {
    passedCrossingExtraMin += gapekaStops[i].crossingExtraMin;
    passedOvertakeExtraMin += gapekaStops[i].overtakeExtraMin;
  }

  const delayDiagnosis = diagnoseTrainDelay({
    state,
    train,
    route,
    scheduleVarianceMin,
    isActiveOnTrip,
    activeSpeedLimitKind: activeLimitInfo?.restrictionKind ?? 'none',
    activeSpeedLimitLabel: activeLimitInfo?.restrictionLabel ?? null,
    crewAdequate,
    locoMaxSpeedKmh: metrics.maxSpeedKmh,
    passedCrossingExtraMin,
    passedOvertakeExtraMin,
    departedLateMin,
  });
  const liveDelayMin = delayDiagnosis.totalDelayMin;

  const stops: TrainStopScheduleItem[] = gapekaStops.map((gs, idx) => {
    const st = state.stations[gs.stationId];
    const isIntermediateStop = gs.isStop && idx > 0 && idx < orderedStations.length - 1;
    const currentIdx = gs.isStop ? nextStopIdx : firstRemainingStationIdx;
    const stopState =
      idx < firstRemainingStationIdx ? 'passed' : idx === currentIdx ? 'current' : 'upcoming';

    return {
      stationId: gs.stationId,
      code: st?.code ?? gs.stationId,
      name: st?.name ?? gs.stationId,
      stationClass: st?.stationClass ?? 'menengah',
      distanceFromOriginKm: gs.distanceFromOriginKm,
      scheduledHHMM: formatMinutesWithDay(gs.arrivalMin),
      scheduledDepartureHHMM: isIntermediateStop ? formatMinutesWithDay(gs.departureMin) : undefined,
      estimatedHHMM:
        stopState !== 'passed' && liveDelayMin >= 1
          ? formatMinutesWithDay(gs.arrivalMin + liveDelayMin)
          : undefined,
      delayMin: stopState !== 'passed' && liveDelayMin >= 1 ? liveDelayMin : 0,
      dwellMin: gs.dwellMin,
      dwellExtraMin: gs.dwellExtraMin > 0 ? gs.dwellExtraMin : undefined,
      dwellReason: gs.dwellReason ?? undefined,
      isStop: gs.isStop,
      state: stopState,
    };
  });

  return {
    routeName: route.name,
    originCode: orderedStations[0] ?? activeSeg?.fromId ?? '—',
    destCode: orderedStations[orderedStations.length - 1] ?? activeSeg?.toId ?? '—',
    directionLabel: train.direction === 1 ? 'Berangkat (Ganjil)' : 'Kembali (Genap)',
    overallProgressPct,
    elapsedTripMin,
    effectiveSpeedKmh: currentSpeed,
    targetSpeedKmh: targetSpeed,
    motionPhase,
    locoMaxSpeedKmh: metrics.maxSpeedKmh,
    trackMaxSpeedKmh,
    trackConditionLabel,
    activeSpeedLimitKind: activeLimitInfo?.restrictionKind ?? 'none',
    activeSpeedLimitLabel: activeLimitInfo?.restrictionLabel ?? null,
    remainingDistanceKm: Math.round(remainingKm),
    remainingToNextStopKm: Math.round(remainingToNextStopKm),
    etaNextStopMin: Math.max(0, Math.round(etaNextStopMin)),
    etaTerminusMin,
    etaTerminusHHMM,
    scheduledTerminusHHMM,
    liveDelayMin,
    delayDiagnosis,
    fuelNeededRemainingL,
    fuelNeededFullTripL,
    onboardFuelL,
    onboardFuelMaxL,
    onboardFuelPct,
    onboardRangeKm,
    depotFuelL,
    depotFuelMaxL,
    depotFuelPct,
    estimatedTripsLeft,
    activeTripNo,
    scheduledDepartureHHMM: formatMinutesWithDay(baseDepMin),
    stops,
  };
}

/**
 * Computes authentic Indonesian railway corridor & VIA station summary for a route in a given travel direction.
 * Highlights major/medium intermediate hubs & whether the service traverses Pantura, Selatan, Priangan, Wilis, or Tapal Kuda!
 */
export function getRouteCorridorViaInfo(
  state: GameState,
  route: Route,
  direction: 1 | -1 = 1
): {
  originName: string;
  destName: string;
  corridorLabel: string;
  viaStationNames: string[];
  viaSummary: string;
  stopPatternLabel: string;
} {
  const ordered = direction === 1 ? route.stationIds : [...route.stationIds].reverse();
  const originId = ordered[0];
  const destId = ordered[ordered.length - 1];
  const originName = state.stations[originId]?.name ?? originId;
  const destName = state.stations[destId]?.name ?? destId;

  const idSet = new Set(route.stationIds);
  let corridorLabel = 'Lintas Regional';
  if (idSet.has('SMT') || idSet.has('TG') || idSet.has('PK') || idSet.has('CU') || idSet.has('SBI')) {
    corridorLabel = 'Jalur Utara (Pantura)';
  } else if (idSet.has('CLP') || idSet.has('GM') || idSet.has('KKD')) {
    corridorLabel = 'Lintas Cilacap';
  } else if (idSet.has('YK') || idSet.has('SLO') || idSet.has('PWT') || idSet.has('MN') || idSet.has('KTA')) {
    corridorLabel = 'Jalur Selatan';
  } else if (idSet.has('KD') || idSet.has('TA') || idSet.has('BL')) {
    corridorLabel = 'Lingkar Wilis';
  } else if (idSet.has('PB') || idSet.has('JR') || idSet.has('KBR') || idSet.has('BWI')) {
    corridorLabel = 'Tapal Kuda Timur';
  } else if (idSet.has('PWK') || idSet.has('PDL') || idSet.has('BD') || idSet.has('TSM') || idSet.has('BJR')) {
    corridorLabel = 'Lintas Priangan';
  } else if (idSet.has('SI') || idSet.has('CCR') || idSet.has('CBD')) {
    corridorLabel = 'Lintas Bogor–Sukabumi';
  } else if (idSet.has('NMO') || idSet.has('CBN')) {
    corridorLabel = 'Lintas Nambo';
  } else if (idSet.has('BOO') || idSet.has('DP') || idSet.has('CTA')) {
    corridorLabel = 'Lintas Bogor';
  } else if (idSet.has('BST')) {
    corridorLabel = 'Lintas Bandara Soetta';
  } else if (idSet.has('TNG') || idSet.has('BPR') || idSet.has('KDS')) {
    corridorLabel = 'Lintas Tangerang';
  } else if (idSet.has('TPK') || idSet.has('AC')) {
    corridorLabel = 'Lintas Tanjung Priok';
  } else if (idSet.has('RK') || idSet.has('SG') || idSet.has('MER')) {
    corridorLabel = 'Lintas Banten';
  } else if (idSet.has('SGU') || idSet.has('SDA') || idSet.has('BG') || idSet.has('ML')) {
    corridorLabel = 'Komuter Jatim';
  } else if (idSet.has('GMR') || idSet.has('BKS') || idSet.has('CKR') || idSet.has('CKP')) {
    corridorLabel = 'Lintas Jabodetabek';
  }

  // Pick up to 4 landmark intermediate VIA stations (prioritizing besar -> menengah -> stopped hubs)
  const stopSet = new Set(getRouteStopStationIds(route));
  const mids = ordered.slice(1, -1);
  const landmarks: Station[] = [];
  for (const sid of mids) {
    const st = state.stations[sid];
    if (!st) continue;
    if (st.stationClass === 'besar' || st.isMajorHub || st.stationClass === 'menengah') {
      landmarks.push(st);
    }
  }
  const picked: Station[] = [];
  if (landmarks.length > 0) {
    // Evenly pick up to 4 landmark stations in travel order
    const maxCount = 4;
    if (landmarks.length <= maxCount) {
      picked.push(...landmarks);
    } else {
      for (let i = 0; i < maxCount; i++) {
        const idx = Math.round((i * (landmarks.length - 1)) / (maxCount - 1));
        const st = landmarks[idx];
        if (!picked.some((p) => p.id === st.id)) picked.push(st);
      }
    }
  } else if (mids.length > 0) {
    const midSt = state.stations[mids[Math.floor(mids.length / 2)]];
    if (midSt) picked.push(midSt);
  }

  const viaStationNames = picked.map((s) => s.name);
  const viaSummary =
    viaStationNames.length > 0 ? `via ${viaStationNames.join(' • ')}` : 'Langsung (Direct)';

  const stopRatio = route.stationIds.length > 2 ? (stopSet.size - 2) / (route.stationIds.length - 2) : 1;
  const stopPatternLabel =
    route.stationIds.length <= 2
      ? 'Langsung'
      : stopRatio <= 0.25
        ? 'Ekspres'
        : stopRatio <= 0.65
          ? 'Antarkota'
          : 'Lokal';

  return {
    originName,
    destName,
    corridorLabel,
    viaStationNames,
    viaSummary,
    stopPatternLabel,
  };
}

export interface NetworkLiveTrainRow {
  trainsetId: string;
  code: string;
  name: string;
  locoSpecId: string;
  status: Trainset['status'];
  routeId: string | null;
  routeName: string;
  routeColor: string;
  direction: 1 | -1;
  originCode: string;
  originName: string;
  destCode: string;
  destName: string;
  corridorLabel: string;
  viaSummary: string;
  stopPatternLabel: string;
  serviceClasses: string[];
  directionLabel: string;
  currentStationCode: string;
  nextStopCode: string;
  nextStopName: string;
  etaNextStopMin: number;
  etaTerminusMin: number;
  etaTerminusHHMM: string;
  effectiveSpeedKmh: number;
  paxOnboard: number;
  totalSeats: number;
  loadFactorPct: number;
  overallProgressPct: number;
  activeTripNo: number;
  scheduledDepartureHHMM: string;
  onboardFuelPct: number;
  delayMin: number;
  isIdleRotation: boolean;
}

export interface NetworkDailyScheduleRow {
  id: string;
  routeId: string;
  routeName: string;
  routeColor: string;
  tripNo: number;
  trainNumberLabel: string;
  direction: 1 | -1;
  directionLabel: string;
  originCode: string;
  originName: string;
  destCode: string;
  destName: string;
  corridorLabel: string;
  viaSummary: string;
  stopPatternLabel: string;
  serviceClasses: string[];
  departureMin: number;
  departureHHMM: string;
  arrivalMin: number;
  arrivalHHMM: string;
  oneWayMin: number;
  stopCount: number;
  totalStationCount: number;
  assignedTrainsCount: number;
  assignedTrainsets: Array<{
    id: string;
    label: string;
    status: Trainset['status'];
    hasPendingTransition: boolean;
  }>;
  isOvernight: boolean;
  isExtraIdleFreq: boolean;
}

/** Computes the full network Live Operations Table + Daily GAPEKA Timetable Board */
const networkTimetableBoardCache = new WeakMap<
  GameState,
  { liveRows: NetworkLiveTrainRow[]; dailyScheduleRows: NetworkDailyScheduleRow[] }
>();

export function computeNetworkTimetableBoard(state: GameState): {
  liveRows: NetworkLiveTrainRow[];
  dailyScheduleRows: NetworkDailyScheduleRow[];
} {
  const cached = networkTimetableBoardCache.get(state);
  if (cached) return cached;
  const result = computeNetworkTimetableBoardUncached(state);
  networkTimetableBoardCache.set(state, result);
  return result;
}

function computeNetworkTimetableBoardUncached(state: GameState): {
  liveRows: NetworkLiveTrainRow[];
  dailyScheduleRows: NetworkDailyScheduleRow[];
} {
  const liveRows: NetworkLiveTrainRow[] = [];

  const getClassesForMetrics = (m: ReturnType<typeof computeConsistMetrics>): string[] => {
    const cls: string[] = [];
    if (m.luxurySeats > 0) cls.push('LUX');
    if (m.executiveSeats > 0) cls.push('EKS');
    if (m.economySeats > 0) cls.push('EKO');
    if (m.hasDining) cls.push('M1');
    return cls;
  };

  for (const train of Object.values(state.trainsets)) {
    const metrics = computeConsistMetrics(train.locoSpecId, train.carriageSpecIds);
    const tel = computeTrainLiveTelemetry(state, train);
    if (!tel) continue;
    const route = train.routeId ? state.routes[train.routeId] : null;
    const viaInfo = route
      ? getRouteCorridorViaInfo(state, route, train.direction)
      : {
          originName: state.stations[train.lastStationId]?.name ?? train.lastStationId,
          destName: 'Depo',
          corridorLabel: 'Depo Sarana',
          viaStationNames: [],
          viaSummary: 'Stabling di Depo',
          stopPatternLabel: 'Parkir',
        };
    const paxOnboard =
      train.passengersOnboard.economy +
      train.passengersOnboard.executive +
      train.passengersOnboard.luxury;
    const nextStopItem =
      tel.stops.find((s) => s.state !== 'passed' && s.isStop) ??
      tel.stops[tel.stops.length - 1];

    liveRows.push({
      trainsetId: train.id,
      code: train.code,
      name: formatTrainServiceLabel(state, train),
      locoSpecId: train.locoSpecId,
      status: train.status,
      routeId: train.routeId,
      routeName: tel.routeName,
      routeColor: route?.color ?? '#64748b',
      direction: train.direction,
      originCode: tel.originCode,
      originName: viaInfo.originName,
      destCode: tel.destCode,
      destName: viaInfo.destName,
      corridorLabel: viaInfo.corridorLabel,
      viaSummary: viaInfo.viaSummary,
      stopPatternLabel: viaInfo.stopPatternLabel,
      serviceClasses: getClassesForMetrics(metrics),
      directionLabel: tel.directionLabel,
      currentStationCode: state.stations[train.lastStationId]?.code ?? train.lastStationId,
      nextStopCode: nextStopItem?.code ?? tel.destCode,
      nextStopName: nextStopItem?.name ?? '—',
      etaNextStopMin: tel.etaNextStopMin,
      etaTerminusMin: tel.etaTerminusMin,
      etaTerminusHHMM: tel.etaTerminusHHMM,
      effectiveSpeedKmh: tel.effectiveSpeedKmh,
      paxOnboard,
      totalSeats: metrics.isElectricEmu
        ? (metrics.totalCommuterCapacity ?? metrics.totalSeats)
        : metrics.totalSeats,
      loadFactorPct:
        (metrics.isElectricEmu ? (metrics.totalCommuterCapacity ?? metrics.totalSeats) : metrics.totalSeats) > 0
          ? Math.round(
              (paxOnboard /
                (metrics.isElectricEmu ? (metrics.totalCommuterCapacity ?? metrics.totalSeats) : metrics.totalSeats)) *
                100
            )
          : 0,
      overallProgressPct: tel.overallProgressPct,
      activeTripNo: tel.activeTripNo,
      scheduledDepartureHHMM: tel.scheduledDepartureHHMM,
      onboardFuelPct: tel.onboardFuelPct,
      delayMin: tel.liveDelayMin,
      isIdleRotation: getTrainAssignedRouteIds(train).length > 1,
    });
  }

  // Sort live trains: running first (soonest ETA), then boarding/waiting, then parked
  const statusRank: Record<Trainset['status'], number> = {
    running: 0,
    waiting_signal: 1,
    boarding: 2,
    waiting_schedule: 3,
    turnaround: 4,
    waiting_fuel: 5,
    breakdown: 6,
    maintenance: 7,
    parked: 8,
  };
  liveRows.sort((a, b) => {
    const r = statusRank[a.status] - statusRank[b.status];
    if (r !== 0) return r;
    return a.etaNextStopMin - b.etaNextStopMin;
  });

  const dailyScheduleRows: NetworkDailyScheduleRow[] = [];
  const allRoutes = Object.values(state.routes);
  let nextSeqKaOdd = 1;
  allRoutes.forEach((route) => {
    const blocks = computeScheduleBlocks(route, state.stations);
    const extraTripNos = new Set((route.schedule?.extraIdleSlots ?? []).map((e) => e.tripNo));
    const oneWayMin = estimateRouteOneWayMinutes(route, state.stations);
    const stopCount = getRouteStopStationIds(route).length;
    const assignedTrains = Object.values(state.trainsets).filter((t) =>
      getTrainAssignedRouteIds(t).includes(route.id)
    );
    const assignedTrainsCount = assignedTrains.length;
    const classSet = new Set<string>();
    for (const tr of assignedTrains) {
      for (const c of getClassesForMetrics(computeConsistMetrics(tr.locoSpecId, tr.carriageSpecIds))) {
        classSet.add(c);
      }
    }
    const serviceClasses = classSet.size > 0 ? Array.from(classSet) : ['EKO', 'EKS'];
    const originCode = state.stations[route.stationIds[0]]?.code ?? route.stationIds[0];
    const destCode =
      state.stations[route.stationIds[route.stationIds.length - 1]]?.code ??
      route.stationIds[route.stationIds.length - 1];
    const outVia = getRouteCorridorViaInfo(state, route, 1);
    const retVia = getRouteCorridorViaInfo(state, route, -1);
    const routeSlots = getRouteDepartureTimeSlots(state, route.id);
    const slotById = new Map(routeSlots.map((s) => [s.slotId, s]));

    for (const b of blocks) {
      // Strictly sequential train numbers following creation order (KA 1/2, KA 3/4, KA 5/6, ...) — zero hallucinated 100-series numbers!
      const kaOdd = nextSeqKaOdd;
      const kaEven = nextSeqKaOdd + 1;
      nextSeqKaOdd += 2;
      const isExtraIdleFreq = extraTripNos.has(b.tripNo);
      const outSlotKey = `out_${b.tripNo}`;
      const retSlotKey = `ret_${b.tripNo}`;
      const mapTrainRef = (t: Trainset) => ({
        id: t.id,
        label: formatTrainServiceLabel(state, t),
        status: t.status,
        hasPendingTransition: Boolean(t.pendingTransition),
      });
      const outSlotIds = new Set(slotById.get(outSlotKey)?.occupiedByTrainIds ?? []);
      const retSlotIds = new Set(slotById.get(retSlotKey)?.occupiedByTrainIds ?? []);
      const outSlotTrains = assignedTrains.filter(
        (t) =>
          outSlotIds.has(t.id) ||
          t.assignedSlotId === outSlotKey ||
          (!t.assignedSlotId && t.direction === 1 && (t.currentTripNo ?? 1) === b.tripNo)
      );
      const retSlotTrains = assignedTrains.filter(
        (t) =>
          retSlotIds.has(t.id) ||
          t.assignedSlotId === retSlotKey ||
          (!t.assignedSlotId && t.direction === -1 && (t.currentTripNo ?? 1) === b.tripNo)
      );
      const outRefs = outSlotTrains.map(mapTrainRef);
      const retRefs = retSlotTrains.map(mapTrainRef);

      dailyScheduleRows.push({
        id: `${route.id}_out_${b.tripNo}`,
        routeId: route.id,
        routeName: route.name,
        routeColor: route.color,
        tripNo: b.tripNo,
        trainNumberLabel: `KA ${kaOdd}`,
        direction: 1,
        directionLabel: 'Ganjil (Berangkat)',
        originCode,
        originName: outVia.originName,
        destCode,
        destName: outVia.destName,
        corridorLabel: outVia.corridorLabel,
        viaSummary: outVia.viaSummary,
        stopPatternLabel: outVia.stopPatternLabel,
        serviceClasses,
        departureMin: b.outboundStartMin,
        departureHHMM: formatMinutesWithDay(b.outboundStartMin),
        arrivalMin: b.outboundEndMin,
        arrivalHHMM: formatMinutesWithDay(b.outboundEndMin),
        oneWayMin,
        stopCount,
        totalStationCount: route.stationIds.length,
        assignedTrainsCount,
        assignedTrainsets: outRefs,
        isOvernight: b.outboundEndMin >= 1440,
        isExtraIdleFreq,
      });
      dailyScheduleRows.push({
        id: `${route.id}_ret_${b.tripNo}`,
        routeId: route.id,
        routeName: route.name,
        routeColor: route.color,
        tripNo: b.tripNo,
        trainNumberLabel: `KA ${kaEven}`,
        direction: -1,
        directionLabel: 'Genap (Kembali)',
        originCode: destCode,
        originName: retVia.originName,
        destCode: originCode,
        destName: retVia.destName,
        corridorLabel: retVia.corridorLabel,
        viaSummary: retVia.viaSummary,
        stopPatternLabel: retVia.stopPatternLabel,
        serviceClasses,
        departureMin: b.returnStartMin,
        departureHHMM: formatMinutesWithDay(b.returnStartMin),
        arrivalMin: b.returnEndMin,
        arrivalHHMM: formatMinutesWithDay(b.returnEndMin),
        oneWayMin,
        stopCount,
        totalStationCount: route.stationIds.length,
        assignedTrainsCount,
        assignedTrainsets: retRefs,
        isOvernight: b.returnStartMin >= 1440 || b.returnEndMin >= 1440,
        isExtraIdleFreq,
      });
    }
  });

  dailyScheduleRows.sort((a, b) => (a.departureMin % 1440) - (b.departureMin % 1440));
  return { liveRows, dailyScheduleRows };
}

export type StationScheduleStatus = 'ontime' | 'delay' | 'canceled';

export interface StationLiveTrainEvent {
  trainsetId: string;
  trainCode: string;
  trainName: string;
  routeId: string;
  routeName: string;
  routeColor: string;
  kind: 'departing' | 'arriving';
  status: Trainset['status'];
  originCode: string;
  destCode: string;
  destName: string;
  direction: 1 | -1;
  tripNo: number;
  inMin: number;
  etaHHMM: string;
  distanceKm: number;
  isStop: boolean;
  effectiveSpeedKmh: number;
  scheduleStatus: StationScheduleStatus;
  delayMin: number;
  statusReason?: string;
  /** Assigned or scheduled 1-based platform track (Jalur 1..N) */
  platformTrack?: number;
  /** Live stabling state when trainset is currently staged at this station */
  stablingLocation?: TrainStablingLocation;
}

export interface StationScheduledEvent {
  id: string;
  routeId: string;
  routeName: string;
  routeColor: string;
  tripNo: number;
  trainNumber: string;
  trainNumberLabel: string;
  direction: 1 | -1;
  originCode: string;
  originName: string;
  destCode: string;
  destName: string;
  arrivalMin: number;
  arrivalHHMM: string;
  departureMin: number;
  departureHHMM: string;
  estimatedArrivalHHMM: string;
  estimatedDepartureHHMM: string;
  dwellMin: number;
  dwellExtraMin?: number;
  dwellReason?: string;
  isStop: boolean;
  role: 'origin' | 'terminus' | 'stop' | 'pass';
  trainsetId?: string;
  scheduleStatus: StationScheduleStatus;
  delayMin: number;
  statusReason?: string;
  /** Assigned or scheduled 1-based platform track (Jalur 1..N) */
  platformTrack?: number;
  /** Live stabling state when trainset is currently staged at this station */
  stablingLocation?: TrainStablingLocation;
}

const STATION_DELAY_THRESHOLD_MIN = 3;
const STATION_FUEL_CANCEL_THRESHOLD_MIN = 60;

const SIGNAL_HOLD_LABELS: Record<NonNullable<Trainset['signalHoldReason']>, string> = {
  crossing: 'Tunggu persilangan',
  overtake: 'Tunggu penyusulan',
  headway: 'Antrean blok sinyal',
  block_occupied: 'Antrean blok sinyal',
  platform_queue: 'Antrean peron stasiun',
  blb_block: 'Antrean BLB',
  hazard: 'Hambatan jalur',
  rescue_priority: 'Prioritas Kereta Penolong',
};

export function getSignalHoldLabel(reason: Trainset['signalHoldReason']): string {
  return reason ? SIGNAL_HOLD_LABELS[reason] : 'Tunggu sinyal';
}

function evaluateTrainLiveScheduleStatus(train: Trainset): {
  scheduleStatus: StationScheduleStatus;
  delayMin: number;
  statusReason?: string;
  /** Assigned or scheduled 1-based platform track (Jalur 1..N) */
  platformTrack?: number;
  /** Live stabling state when trainset is currently staged at this station */
  stablingLocation?: TrainStablingLocation;
} {
  const rawDelay = Math.max(0, Math.round(train.delayMin ?? 0));
  if (train.status === 'breakdown') {
    return { scheduleStatus: 'canceled', delayMin: 0, statusReason: 'Gangguan sarana' };
  }
  if (train.status === 'maintenance') {
    return { scheduleStatus: 'canceled', delayMin: 0, statusReason: 'Dalam perawatan' };
  }
  if (train.status === 'parked') {
    return { scheduleStatus: 'canceled', delayMin: 0, statusReason: 'Rangkaian di depo' };
  }
  if (train.status === 'waiting_fuel') {
    if (rawDelay >= STATION_FUEL_CANCEL_THRESHOLD_MIN) {
      return { scheduleStatus: 'canceled', delayMin: 0, statusReason: 'BBM habis' };
    }
    return {
      scheduleStatus: 'delay',
      delayMin: Math.max(1, rawDelay),
      statusReason: 'Menunggu BBM',
    };
  }
  if (train.status === 'waiting_signal') {
    return {
      scheduleStatus: 'delay',
      delayMin: Math.max(1, rawDelay),
      statusReason: getSignalHoldLabel(train.signalHoldReason),
    };
  }
  if (rawDelay >= STATION_DELAY_THRESHOLD_MIN) {
    return {
      scheduleStatus: 'delay',
      delayMin: rawDelay,
      statusReason: 'Keterlambatan lintas',
    };
  }
  return { scheduleStatus: 'ontime', delayMin: 0 };
}

function circularMinuteDelta(targetMin: number, referenceMin: number): number {
  const diff = (((targetMin - referenceMin) % 1440) + 1440) % 1440;
  return diff > 720 ? diff - 1440 : diff;
}

/**
 * Computes Live Upcoming Arrivals/Departures, Daily GAPEKA Schedule, and Current Departure Board
 * (with ontime/delay/canceled status) specifically for a single station (displayed inside StationSideDrawer!).
 */
export function computeStationTimetable(
  state: GameState,
  stationId: string,
  { liveOnly = false }: { liveOnly?: boolean } = {},
): {
  liveEvents: StationLiveTrainEvent[];
  scheduledEvents: StationScheduledEvent[];
  currentDepartures: StationScheduledEvent[];
} {
  const station = state.stations[stationId];
  if (!station) return { liveEvents: [], scheduledEvents: [], currentDepartures: [] };

  const simMinOfDay = (((state.simTimeSec / 60) % 1440) + 1440) % 1440;
  const reqStaff = getRequiredStaff(state);
  const crewAdequate =
    state.staff.masinis >= reqStaff.masinis && state.staff.kondektur >= reqStaff.kondektur;
  const crewSpeedFactor = crewAdequate ? 1.0 : 0.78;

  const liveEvents: StationLiveTrainEvent[] = [];

  for (const train of Object.values(state.trainsets)) {
    if (!train.routeId || train.status === 'parked' || train.status === 'maintenance') continue;
    const route = state.routes[train.routeId];
    if (!route || !route.stationIds.includes(stationId)) continue;

    const orderedStations =
      train.direction === 1 ? [...route.stationIds] : [...route.stationIds].reverse();
    const orderedSegIds =
      train.direction === 1 ? [...route.segmentIds] : [...route.segmentIds].reverse();
    const targetIdx = orderedStations.indexOf(stationId);
    if (targetIdx === -1) continue;

    const orderedSegIdx =
      train.direction === 1
        ? train.currentSegmentIndex
        : Math.max(0, route.segmentIds.length - 1 - train.currentSegmentIndex);

    const stopSet = new Set(getRouteStopStationIds(route));
    const isEndpoint = targetIdx === 0 || targetIdx === orderedStations.length - 1;
    const isStop = isEndpoint || stopSet.has(stationId);
    const originId = orderedStations[0];
    const destId = orderedStations[orderedStations.length - 1];
    const originCode = state.stations[originId]?.code ?? originId;
    const destCode = state.stations[destId]?.code ?? destId;
    const destName = state.stations[destId]?.name ?? destCode;
    const liveStatus = evaluateTrainLiveScheduleStatus(train);

    const metrics = computeConsistMetrics(train.locoSpecId, train.carriageSpecIds);
    const segSpeedKmh = (segId: string) => {
      const seg = state.segments[segId];
      if (!seg) return 75;
      return Math.max(
        30,
        Math.min(metrics.maxSpeedKmh, seg.maxSpeedKmh) *
          (seg.isDoubleTrack ? 1.0 : 0.86) *
          (seg.grade === 'mountain' ? 0.88 : 1.0) *
          crewSpeedFactor
      );
    };

    // Case 1: Train is currently stopped AT this station waiting to depart!
    if (train.status !== 'running' && train.lastStationId === stationId) {
      const waitMin = Math.max(0, Math.ceil(train.timerSimSec / 60));
      liveEvents.push({
        trainsetId: train.id,
        trainCode: train.code,
        trainName: formatTrainServiceLabel(state, train),
        routeId: route.id,
        routeName: route.name,
        routeColor: route.color,
        kind: 'departing',
        status: train.status,
        originCode,
        destCode,
        destName,
        direction: train.direction,
        tripNo: train.currentTripNo ?? 1,
        inMin: waitMin,
        etaHHMM: formatMinutesWithDay(simMinOfDay + waitMin),
        distanceKm: 0,
        isStop: true,
        effectiveSpeedKmh: 0,
        scheduleStatus: liveStatus.scheduleStatus,
        delayMin: liveStatus.delayMin,
        statusReason: liveStatus.statusReason,
      });
      continue;
    }

    // Case 2: Train is ahead of or at an earlier station heading TOWARD this station
    const startSeg = orderedSegIdx;
    if (targetIdx > startSeg) {
      let distKm = 0;
      let etaMin = train.status === 'running' ? 0 : Math.ceil(train.timerSimSec / 60);
      for (let i = startSeg; i < targetIdx && i < orderedSegIds.length; i++) {
        const segId = orderedSegIds[i];
        const seg = state.segments[segId];
        const d = seg?.distanceKm ?? 25;
        const spd = segSpeedKmh(segId);
        if (i === startSeg && train.status === 'running') {
          const rem = d * Math.max(0, 1 - train.segmentProgress);
          distKm += rem;
          etaMin += (rem / spd) * 60;
        } else {
          if (i > startSeg) {
            const interStId = orderedStations[i];
            if (stopSet.has(interStId)) {
              const cls = state.stations[interStId]?.stationClass;
              etaMin += cls === 'besar' ? 6 : cls === 'menengah' ? 4 : 2;
            }
          }
          distKm += d;
          etaMin += (d / spd) * 60;
        }
      }

      const activeSegId = orderedSegIds[Math.min(startSeg, orderedSegIds.length - 1)];
      liveEvents.push({
        trainsetId: train.id,
        trainCode: train.code,
        trainName: formatTrainServiceLabel(state, train),
        routeId: route.id,
        routeName: route.name,
        routeColor: route.color,
        kind: 'arriving',
        status: train.status,
        originCode,
        destCode,
        destName,
        direction: train.direction,
        tripNo: train.currentTripNo ?? 1,
        inMin: Math.max(1, Math.round(etaMin)),
        etaHHMM: formatMinutesWithDay(simMinOfDay + etaMin),
        distanceKm: Math.round(distKm),
        isStop,
        effectiveSpeedKmh: train.status === 'running' ? Math.round(segSpeedKmh(activeSegId)) : 0,
        scheduleStatus: liveStatus.scheduleStatus,
        delayMin: liveStatus.delayMin,
        statusReason: liveStatus.statusReason,
      });
    }
  }

  liveEvents.sort((a, b) => a.inMin - b.inMin);
  if (liveOnly) return { liveEvents, scheduledEvents: [], currentDepartures: [] };

  const liveByTrainId = new Map<string, StationLiveTrainEvent>();
  for (const ev of liveEvents) {
    if (!liveByTrainId.has(ev.trainsetId)) {
      liveByTrainId.set(ev.trainsetId, ev);
    }
  }

  // Daily GAPEKA Schedule for every route passing through this station (with sequential KA numbers & ontime/delay/canceled status)
  const scheduledEvents: StationScheduledEvent[] = [];
  let nextSeqKaOdd = 1;

  for (const route of Object.values(state.routes)) {
    const idxOut = route.stationIds.indexOf(stationId);
    if (idxOut === -1) {
      nextSeqKaOdd += computeScheduleBlocks(route, state.stations).length * 2;
      continue;
    }

    const totalDist = Math.max(1, route.totalDistanceKm);
    let distFromOrigin = 0;
    for (let i = 0; i < idxOut && i < route.segmentIds.length; i++) {
      distFromOrigin += state.segments[route.segmentIds[i]]?.distanceKm ?? 20;
    }
    const fracOut =
      idxOut === 0 ? 0 : idxOut === route.stationIds.length - 1 ? 1 : distFromOrigin / totalDist;
    const fracRet = 1 - fracOut;

    const stopSet = new Set(getRouteStopStationIds(route));
    const oneWayMin = estimateRouteOneWayMinutes(route, state.stations);
    const routeAudit = evaluateRouteGapeka(state, route);
    const blocks = routeAudit.blocks;
    const dwellInfo = getScheduledStationDwellInfo(state, route, stationId, routeAudit);
    const dynamicDwellMin = dwellInfo.totalMin;
    const extraDwellMin = dwellInfo.crossingExtraMin + dwellInfo.overtakeExtraMin;

    const origId = route.stationIds[0];
    const destId = route.stationIds[route.stationIds.length - 1];
    const origCode = state.stations[origId]?.code ?? origId;
    const origName = state.stations[origId]?.name ?? origCode;
    const destCode = state.stations[destId]?.code ?? destId;
    const destName = state.stations[destId]?.name ?? destCode;

    const routeTrains = Object.values(state.trainsets).filter((t) =>
      getTrainAssignedRouteIds(t).includes(route.id)
    );
    const operationalRouteTrains = routeTrains.filter(
      (t) => evaluateTrainLiveScheduleStatus(t).scheduleStatus !== 'canceled'
    );

    const resolveSlotStatus = (
      direction: 1 | -1,
      tripNo: number,
      arrivalMin: number,
      departureMin: number,
      role: StationScheduledEvent['role']
    ): {
      trainsetId?: string;
      scheduleStatus: StationScheduleStatus;
      delayMin: number;
      statusReason?: string;
    } => {
      if (!route.active) {
        return { scheduleStatus: 'canceled', delayMin: 0, statusReason: 'Relasi nonaktif' };
      }
      if (routeTrains.length === 0) {
        return { scheduleStatus: 'canceled', delayMin: 0, statusReason: 'Tanpa rangkaian' };
      }

      const slotKey = `${direction === 1 ? 'out' : 'ret'}_${tripNo}`;
      const exactTrain = routeTrains.find(
        (t) =>
          (t.routeId === route.id &&
            (t.assignedSlotId === slotKey ||
              (!t.assignedSlotId && t.direction === direction && (t.currentTripNo ?? 1) === tripNo))) ||
          Boolean(t.idleRouteSlotIds?.[route.id]?.includes(slotKey))
      );

      if (exactTrain) {
        const evalRes = evaluateTrainLiveScheduleStatus(exactTrain);
        let scheduleStatus = evalRes.scheduleStatus;
        let delayMin = evalRes.delayMin;
        let statusReason = evalRes.statusReason;

        if (scheduleStatus !== 'canceled' && exactTrain.direction === direction) {
          const liveEv = liveByTrainId.get(exactTrain.id);
          if (liveEv) {
            const targetScheduledMin = role === 'terminus' ? arrivalMin : departureMin;
            const liveEtaMin = simMinOfDay + liveEv.inMin;
            const lateByMin = Math.round(circularMinuteDelta(liveEtaMin, targetScheduledMin));
            if (lateByMin >= STATION_DELAY_THRESHOLD_MIN && lateByMin <= 360) {
              scheduleStatus = 'delay';
              delayMin = Math.max(delayMin, lateByMin);
              statusReason = statusReason ?? 'Estimasi terlambat';
            }
          }
        }

        return {
          trainsetId: exactTrain.id,
          scheduleStatus,
          delayMin,
          statusReason,
        };
      }

      // No trainset currently pinned to this exact slot: check if route has enough operational trainsets
      if (operationalRouteTrains.length === 0) {
        const broken = routeTrains.find((t) => t.status === 'breakdown');
        if (broken) {
          return { trainsetId: broken.id, scheduleStatus: 'canceled', delayMin: 0, statusReason: 'Gangguan sarana' };
        }
        const fuelCanceled = routeTrains.find(
          (t) => t.status === 'waiting_fuel' && (t.delayMin ?? 0) >= STATION_FUEL_CANCEL_THRESHOLD_MIN
        );
        if (fuelCanceled) {
          return { trainsetId: fuelCanceled.id, scheduleStatus: 'canceled', delayMin: 0, statusReason: 'BBM habis' };
        }
        const inMaint = routeTrains.find((t) => t.status === 'maintenance');
        if (inMaint) {
          return { trainsetId: inMaint.id, scheduleStatus: 'canceled', delayMin: 0, statusReason: 'Dalam perawatan' };
        }
        return {
          trainsetId: routeTrains[0].id,
          scheduleStatus: 'canceled',
          delayMin: 0,
          statusReason: 'Rangkaian di depo',
        };
      }

      const fallbackTrain =
        routeTrains.find(
          (t) => t.dispatchMode === 'pinned_slot' && t.pinnedSlotIds?.includes(slotKey)
        ) ??
        operationalRouteTrains.find((t) => t.routeId === route.id && t.direction === direction) ??
        operationalRouteTrains.find((t) => t.routeId === route.id) ??
        operationalRouteTrains[0] ??
        routeTrains[0];

      // If fleet count is below minRequiredTrainsets and this departure is imminent ([-15m..+90m])
      // with ALL operational trainsets busy on other legs/directions, mark this uncovered departure as CANCELED!
      if (operationalRouteTrains.length < routeAudit.minRequiredTrainsets && role !== 'terminus') {
        const depDeltaMin = circularMinuteDelta(departureMin, simMinOfDay);
        if (depDeltaMin >= -15 && depDeltaMin <= 90) {
          const canAnyCover = operationalRouteTrains.some((t) => {
            const liveEv = liveByTrainId.get(t.id);
            if (liveEv && liveEv.direction === direction && liveEv.inMin <= Math.max(90, depDeltaMin + 60)) {
              return true;
            }
            return t.routeId === route.id && t.direction === direction && t.lastStationId === stationId;
          });
          if (!canAnyCover) {
            return {
              trainsetId: fallbackTrain?.id,
              scheduleStatus: 'canceled',
              delayMin: 0,
              statusReason: 'Armada kurang',
            };
          }
        }
      }

      return { trainsetId: fallbackTrain?.id, scheduleStatus: 'ontime', delayMin: 0 };
    };

    for (const b of blocks) {
      const kaOdd = nextSeqKaOdd;
      const kaEven = nextSeqKaOdd + 1;
      nextSeqKaOdd += 2;

      const outTimeline = computeRouteGapekaStopTimes(state, route, b.outboundStartMin, 1, routeAudit);
      const outStop = outTimeline[idxOut];
      const retIdx = route.stationIds.length - 1 - idxOut;
      const retTimeline = computeRouteGapekaStopTimes(state, route, b.returnStartMin, -1, routeAudit);
      const retStop = retTimeline[retIdx];

      // Outbound (direction = 1)
      const isOutOrig = idxOut === 0;
      const isOutTerm = idxOut === route.stationIds.length - 1;
      const isOutStop = isOutOrig || isOutTerm || stopSet.has(stationId);
      const outDwell = isOutOrig || isOutTerm ? 0 : (outStop?.dwellMin ?? dynamicDwellMin);
      const outArrMin = Math.round(outStop ? outStop.arrivalMin : b.outboundStartMin + fracOut * oneWayMin);
      const outDepMin = Math.round(outStop ? outStop.departureMin : outArrMin + outDwell);
      const outRole: StationScheduledEvent['role'] = isOutOrig
        ? 'origin'
        : isOutTerm
          ? 'terminus'
          : isOutStop
            ? 'stop'
            : 'pass';
      const outStatus = resolveSlotStatus(1, b.tripNo, outArrMin, outDepMin, outRole);

      const outTrain = outStatus.trainsetId ? state.trainsets[outStatus.trainsetId] : undefined;
      const stPlatCount = getStationPlatformCount(station);
      const outPlatformTrack =
        outTrain && outTrain.lastStationId === stationId && outTrain.assignedPlatformTrack
          ? outTrain.assignedPlatformTrack
          : ((kaOdd - 1) % stPlatCount) + 1;

      scheduledEvents.push({
        id: `${route.id}_out_${b.tripNo}`,
        routeId: route.id,
        routeName: route.name,
        routeColor: route.color,
        tripNo: b.tripNo,
        trainNumber: String(kaOdd),
        trainNumberLabel: `KA ${kaOdd}`,
        direction: 1,
        originCode: origCode,
        originName: origName,
        destCode,
        destName,
        arrivalMin: outArrMin,
        arrivalHHMM: formatMinutesWithDay(outArrMin),
        departureMin: outDepMin,
        departureHHMM: formatMinutesWithDay(outDepMin),
        estimatedArrivalHHMM: formatMinutesWithDay(outArrMin + outStatus.delayMin),
        estimatedDepartureHHMM: formatMinutesWithDay(outDepMin + outStatus.delayMin),
        dwellMin: outDwell,
        dwellExtraMin: !isOutOrig && !isOutTerm && extraDwellMin > 0 ? extraDwellMin : undefined,
        dwellReason: !isOutOrig && !isOutTerm ? dwellInfo.reason ?? undefined : undefined,
        isStop: isOutStop,
        role: outRole,
        trainsetId: outStatus.trainsetId,
        scheduleStatus: outStatus.scheduleStatus,
        delayMin: outStatus.delayMin,
        statusReason: outStatus.statusReason,
        platformTrack: outPlatformTrack,
        stablingLocation:
          outTrain && outTrain.lastStationId === stationId ? outTrain.stablingLocation : undefined,
      });

      // Return (direction = -1)
      const isRetOrig = isOutTerm;
      const isRetTerm = isOutOrig;
      const isRetStop = isRetOrig || isRetTerm || stopSet.has(stationId);
      const retDwell = isRetOrig || isRetTerm ? 0 : (retStop?.dwellMin ?? dynamicDwellMin);
      const retArrMin = Math.round(retStop ? retStop.arrivalMin : b.returnStartMin + fracRet * oneWayMin);
      const retDepMin = Math.round(retStop ? retStop.departureMin : retArrMin + retDwell);
      const retRole: StationScheduledEvent['role'] = isRetOrig
        ? 'origin'
        : isRetTerm
          ? 'terminus'
          : isRetStop
            ? 'stop'
            : 'pass';
      const retStatus = resolveSlotStatus(-1, b.tripNo, retArrMin, retDepMin, retRole);
      const retTrain = retStatus.trainsetId ? state.trainsets[retStatus.trainsetId] : undefined;
      const retPlatformTrack =
        retTrain && retTrain.lastStationId === stationId && retTrain.assignedPlatformTrack
          ? retTrain.assignedPlatformTrack
          : ((kaEven - 1) % stPlatCount) + 1;

      scheduledEvents.push({
        id: `${route.id}_ret_${b.tripNo}`,
        routeId: route.id,
        routeName: route.name,
        routeColor: route.color,
        tripNo: b.tripNo,
        trainNumber: String(kaEven),
        trainNumberLabel: `KA ${kaEven}`,
        direction: -1,
        originCode: destCode,
        originName: destName,
        destCode: origCode,
        destName: origName,
        arrivalMin: retArrMin,
        arrivalHHMM: formatMinutesWithDay(retArrMin),
        departureMin: retDepMin,
        departureHHMM: formatMinutesWithDay(retDepMin),
        estimatedArrivalHHMM: formatMinutesWithDay(retArrMin + retStatus.delayMin),
        estimatedDepartureHHMM: formatMinutesWithDay(retDepMin + retStatus.delayMin),
        dwellMin: retDwell,
        dwellExtraMin: !isRetOrig && !isRetTerm && extraDwellMin > 0 ? extraDwellMin : undefined,
        dwellReason: !isRetOrig && !isRetTerm ? dwellInfo.reason ?? undefined : undefined,
        isStop: isRetStop,
        role: retRole,
        trainsetId: retStatus.trainsetId,
        scheduleStatus: retStatus.scheduleStatus,
        delayMin: retStatus.delayMin,
        statusReason: retStatus.statusReason,
        platformTrack: retPlatformTrack,
        stablingLocation:
          retTrain && retTrain.lastStationId === stationId ? retTrain.stablingLocation : undefined,
      });
    }
  }

  scheduledEvents.sort((a, b) => (a.arrivalMin % 1440) - (b.arrivalMin % 1440));

  // Current Departure Board: upcoming passenger departures relative to live clock (including active delayed trains!)
  const departureHorizonOffset = (ev: StationScheduledEvent): number => {
    const liveEv = ev.trainsetId ? liveByTrainId.get(ev.trainsetId) : undefined;
    if (liveEv && liveEv.kind === 'departing') {
      return liveEv.inMin;
    }
    if (ev.scheduleStatus === 'delay') {
      const estDiff = circularMinuteDelta(ev.departureMin + ev.delayMin, simMinOfDay);
      if (estDiff >= -10 && estDiff <= 360) {
        return Math.max(-5, estDiff);
      }
    }
    const windowStart = (((simMinOfDay - 10) % 1440) + 1440) % 1440;
    const depMod = ((ev.departureMin % 1440) + 1440) % 1440;
    return ((((depMod - windowStart) % 1440) + 1440) % 1440) - 10;
  };

  const currentDepartures = scheduledEvents
    .filter((ev) => ev.isStop && ev.role !== 'terminus')
    .sort((a, b) => departureHorizonOffset(a) - departureHorizonOffset(b));

  return { liveEvents, scheduledEvents, currentDepartures };
}

export interface ConnectionOpportunity {
  stationId: string;
  inbound: StationLiveTrainEvent;
  outbound: StationLiveTrainEvent;
  holdMinutes: number;
}

export function getConnectionOpportunity(state: GameState): ConnectionOpportunity | null {
  if (state.tutorialStep !== 'done' || Object.keys(state.routes).length < 2) return null;

  const stations = new Set(
    Object.values(state.trainsets)
      .filter((train) => train.status === 'waiting_schedule' && !train.pendingTransition &&
        train.timerSimSec > 0 && train.timerSimSec <= 12 * 60)
      .map((train) => train.lastStationId)
  );

  for (const stationId of stations) {
    const { liveEvents } = computeStationTimetable(state, stationId, { liveOnly: true });
    for (const outbound of liveEvents) {
      const train = state.trainsets[outbound.trainsetId];
      const priorDecision = train.connectionDecision;
      if (outbound.kind !== 'departing' || outbound.status !== 'waiting_schedule' ||
          !state.routes[outbound.routeId]?.active || train.pendingTransition ||
          (priorDecision && priorDecision.routeId === train.routeId &&
            priorDecision.slotId === train.assignedSlotId && priorDecision.untilSimSec > state.simTimeSec) ||
          outbound.inMin < 1 || outbound.inMin > 12) continue;

      for (const inbound of liveEvents) {
        const holdMinutes = inbound.inMin + 2 - outbound.inMin;
        if (inbound.kind !== 'arriving' || inbound.status !== 'running' || !inbound.isStop ||
            !state.routes[inbound.routeId]?.active ||
            inbound.routeId === outbound.routeId || inbound.originCode === outbound.destCode ||
            holdMinutes < 1 || holdMinutes + Math.max(0, train.delayMin ?? 0) > 12) continue;

        return { stationId, inbound, outbound, holdMinutes };
      }
    }
  }

  return null;
}

export function decideConnectionAction(
  state: GameState,
  expected: ConnectionOpportunity,
  decision: 'hold' | 'keep'
): GameState {
  const opportunity = getConnectionOpportunity(state);
  if (!opportunity || opportunity.stationId !== expected.stationId ||
      opportunity.inbound.trainsetId !== expected.inbound.trainsetId ||
      opportunity.inbound.routeId !== expected.inbound.routeId ||
      opportunity.outbound.trainsetId !== expected.outbound.trainsetId ||
      opportunity.outbound.routeId !== expected.outbound.routeId ||
      opportunity.outbound.direction !== expected.outbound.direction ||
      opportunity.outbound.tripNo !== expected.outbound.tripNo ||
      (decision === 'hold' && opportunity.holdMinutes > expected.holdMinutes)) return state;

  const { outbound, stationId, holdMinutes } = opportunity;
  const train = state.trainsets[outbound.trainsetId];
  const addedMinutes = decision === 'hold' ? holdMinutes : 0;
  const timerSimSec = train.timerSimSec + addedMinutes * 60;
  const untilSimSec = state.simTimeSec + timerSimSec;
  return {
    ...state,
    trainsets: {
      ...state.trainsets,
      [train.id]: {
        ...train,
        timerSimSec,
        connectionDecision: { routeId: outbound.routeId, slotId: train.assignedSlotId, untilSimSec },
        ...(addedMinutes > 0 ? {
          claimedDepartureSimSec: untilSimSec,
          delayMin: (train.delayMin ?? 0) + addedMinutes,
        } : {}),
      },
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      addedMinutes > 0 ? `${outbound.trainName} ditahan ${holdMinutes} menit` : `Slot ${outbound.trainName} dipertahankan`,
      `Sambungan 12 Menit / ${state.stations[stationId]?.name ?? stationId}`,
      addedMinutes > 0 ? 'warn' : 'info'
    ),
  };
}

export function addNews(
  log: NewsLogItem[],
  simTimeSec: number,
  title: string,
  detail: string,
  severity: NewsLogItem['severity']
): NewsLogItem[] {
  const item: NewsLogItem = {
    id: `news_${Math.floor(simTimeSec)}_${log.length}`,
    simTimeSec,
    title,
    detail,
    severity,
  };
  return [item, ...log].slice(0, 35);
}

export function addReputationEvent(
  log: ReputationEvent[] | undefined,
  simTimeSec: number,
  delta: number,
  reason: string,
  category: ReputationEvent['category']
): ReputationEvent[] {
  const rounded = Number(delta.toFixed(2));
  if (rounded === 0) return log ?? [];
  const item: ReputationEvent = {
    id: `rep_${Math.floor(simTimeSec)}_${(log?.length ?? 0)}_${Math.round(Math.abs(rounded * 100))}`,
    simTimeSec,
    delta: rounded,
    reason,
    category,
  };
  return [item, ...(log ?? [])].slice(0, 28);
}

export interface ReputationFactorItem {
  id: string;
  title: string;
  detail: string;
  impact: 'positive' | 'negative' | 'neutral';
  deltaHint: string;
  category: ReputationEvent['category'];
}

export interface ReputationScorecard {
  score: number;
  stars: number;
  ratingLabel: string;
  demandMultiplier: number;
  fareBonusPct: number;
  estimatedDailyDelta: number;
  factors: ReputationFactorItem[];
  recentEvents: ReputationEvent[];
}

/**
 * Evaluates all live positive & negative factors driving company reputation (0..100, 0..5.0 bintang),
 * surfaced transparently when clicking the Star/OTP pill in TopBar.
 */
export const OTP_ROLLING_WINDOW_SIZE = 20;
/** Reputasi yang hilang bila kabinnya sesak sepanjang perjalanan */
export const CROWDED_TRIP_REP_PENALTY = 1;

/**
 * Reputasi yang bisa didapat sehari dari kereta yang tiba tepat waktu. Makin tinggi bintangnya makin
 * kecil, supaya banyaknya trip tidak menutupi keluhan dan kabin sesak yang dibiarkan.
 */
export function getDailyTripReputationLimit(reputation: number): number {
  return Math.max(0, Math.min(8, (100 - reputation) / 5));
}

/**
 * Scores a completed trip's punctuality (real rail-style arrival thresholds):
 * - < 8 min late (with adequate crew & turnaround >= 15m): 100 (Tepat Waktu)
 * - < 8 min late but understaffed / tight turnaround: 80 (Tepat Waktu bersyarat)
 * - 8..19 min late: 60 (Telat Ringan)
 * - 20..44 min late: 25 (Telat Sedang)
 * - >= 45 min late: 0 (Telat Berat)
 */
export function scoreTripOtp(
  delayMin: number,
  crewAdequate: boolean,
  turnaroundMin: number
): { score: number; outcome: OtpTripOutcome; reason: string } {
  const safeDelay = Math.max(0, Math.round(delayMin));
  if (safeDelay < 8) {
    if (crewAdequate && turnaroundMin >= 15) {
      return { score: 100, outcome: 'ontime', reason: 'Tiba tepat waktu' };
    }
    return {
      score: 80,
      outcome: 'minor_delay',
      reason: !crewAdequate ? 'Kru operasional kurang' : 'Jeda langsir terlalu sempit (<15m)',
    };
  }
  if (safeDelay < 20) {
    return { score: 60, outcome: 'minor_delay', reason: `Terlambat +${safeDelay} mnt` };
  }
  if (safeDelay < 45) {
    return { score: 25, outcome: 'major_delay', reason: `Terlambat +${safeDelay} mnt` };
  }
  return { score: 0, outcome: 'major_delay', reason: `Terlambat berat +${safeDelay} mnt` };
}

/**
 * Computes transparent Rolling-Window OTP% across the last 20 completed trips & incidents.
 * Blends smoothly with a light 4-trip baseline prior while <20 trips are recorded so early
 * single incidents don't crash OTP to 0% AND legacy stuck-at-40% saves recover cleanly in ~4-10 trips!
 */
export function computeRollingOtpPercent(
  history: OtpTripRecord[],
  baselineOtp = 92
): number {
  const recent = history.slice(-OTP_ROLLING_WINDOW_SIZE);
  if (recent.length === 0) {
    return Math.max(15, Math.min(99, Number(baselineOtp.toFixed(1))));
  }
  const priorWeight =
    recent.length >= OTP_ROLLING_WINDOW_SIZE
      ? 0
      : Math.min(4, OTP_ROLLING_WINDOW_SIZE - recent.length);
  const clampedBase = Math.max(15, Math.min(99, baselineOtp));
  const sum = recent.reduce((acc, item) => acc + item.score, 0) + priorWeight * clampedBase;
  const avg = sum / (recent.length + priorWeight);
  return Math.max(15, Math.min(99, Number(avg.toFixed(1))));
}

export interface OtpBreakdownSummary {
  otpPercent: number;
  windowSize: number;
  totalSamples: number;
  ontimeCount: number;
  minorDelayCount: number;
  majorDelayCount: number;
  incidentCount: number;
  recentRecords: OtpTripRecord[];
}

export function getOtpBreakdownSummary(state: GameState): OtpBreakdownSummary {
  const recent = (state.otpHistory ?? []).slice(-OTP_ROLLING_WINDOW_SIZE);
  let ontimeCount = 0;
  let minorDelayCount = 0;
  let majorDelayCount = 0;
  let incidentCount = 0;
  for (const r of recent) {
    if (r.outcome === 'ontime') ontimeCount++;
    else if (r.outcome === 'minor_delay') minorDelayCount++;
    else if (r.outcome === 'major_delay') majorDelayCount++;
    else incidentCount++;
  }
  return {
    otpPercent: Math.round(state.otpPercent),
    windowSize: OTP_ROLLING_WINDOW_SIZE,
    totalSamples: recent.length,
    ontimeCount,
    minorDelayCount,
    majorDelayCount,
    incidentCount,
    recentRecords: [...recent].reverse(),
  };
}

export function evaluateReputationFactors(state: GameState): ReputationScorecard {
  const score = Math.max(0, Math.min(100, Number(state.reputation.toFixed(1))));
  const stars = Number((score / 20).toFixed(1));
  const ratingLabel =
    score >= 88
      ? 'Bintang 5 — Operator Prima'
      : score >= 74
        ? 'Terpercaya & Favorit Penumpang'
        : score >= 55
          ? 'Cukup Baik — Masih Bisa Ditingkatkan'
          : score >= 35
            ? 'Perlu Perbaikan Layanan'
            : 'Krisis Kepercayaan Penumpang';

  const demandMultiplier = Number((0.5 + 0.5 * (score / 100)).toFixed(2));
  const fareBonusPct = Math.round((score / 100) * 12);

  const factors: ReputationFactorItem[] = [];
  let estimatedDailyDelta = 0;

  // 1. OTP & Punctuality
  if (state.otpPercent >= 90) {
    estimatedDailyDelta += 1.2;
    factors.push({
      id: 'otp',
      title: `Ketepatan Waktu Prima (OTP ${Math.round(state.otpPercent)}%)`,
      detail: 'Kereta konsisten tepat waktu sesuai GAPEKA — meningkatkan kepercayaan penumpang setiap hari.',
      impact: 'positive',
      deltaHint: '+1,2 / hari',
      category: 'otp',
    });
  } else if (state.otpPercent < 75) {
    estimatedDailyDelta -= 1.8;
    factors.push({
      id: 'otp',
      title: `Keterlambatan Tinggi (OTP ${Math.round(state.otpPercent)}%)`,
      detail: 'Banyak antrean silang jalur tunggal, jeda langsir sempit, atau gangguan — menurunkan reputasi.',
      impact: 'negative',
      deltaHint: '-1,8 / hari',
      category: 'otp',
    });
  } else {
    factors.push({
      id: 'otp',
      title: `Ketepatan Waktu Standar (OTP ${Math.round(state.otpPercent)}%)`,
      detail: 'Dorong OTP ke ≥90% (upgrade Jalur Ganda & jaga jeda langsir ≥25m) untuk bonus reputasi harian.',
      impact: 'neutral',
      deltaHint: '0,0 / hari',
      category: 'otp',
    });
  }

  // 2. Crew Morale & Staffing
  const req = getRequiredStaff(state);
  const understaffed =
    state.staff.masinis < req.masinis ||
    state.staff.kondektur < req.kondektur ||
    state.staff.teknisi < req.teknisi;
  if (!understaffed && state.staff.morale >= 80) {
    estimatedDailyDelta += 0.8;
    factors.push({
      id: 'crew',
      title: `Pelayanan Kru Ramah (Moral ${state.staff.morale}%)`,
      detail: 'Kuota masinis, kondektur, & teknisi terpenuhi dengan moral tinggi.',
      impact: 'positive',
      deltaHint: '+0,8 / hari',
      category: 'crew',
    });
  } else if (understaffed || state.staff.morale < 55) {
    estimatedDailyDelta -= 1.2;
    factors.push({
      id: 'crew',
      title: understaffed ? 'Kekurangan Kru Operasional' : `Moral Kru Rendah (${state.staff.morale}%)`,
      detail: 'Rekrut kru sesuai kuota atau naikkan skala gaji/pelatihan di menu SDM.',
      impact: 'negative',
      deltaHint: '-1,2 / hari',
      category: 'crew',
    });
  } else {
    factors.push({
      id: 'crew',
      title: `Kinerja Kru Stabil (Moral ${state.staff.morale}%)`,
      detail: 'Naikkan moral kru ≥80% agar pelanggan memberi ulasan pelayanan bintang 5.',
      impact: 'neutral',
      deltaHint: '0,0 / hari',
      category: 'crew',
    });
  }

  // 3. Fleet Maintenance Compliance, AC Power & Cabin Amenities (Dining M1 / Luxury)
  const activeTrains = Object.values(state.trainsets).filter((t) => t.routeId !== null);
  const brokenTrains = activeTrains.filter((t) => t.status === 'breakdown');
  const dryFuelTrains = activeTrains.filter((t) => t.status === 'waiting_fuel');
  const overdueMaintTrains = activeTrains.filter(
    (t) => evaluateTrainMaintenance(t, state.simTimeSec).isOverdue
  );
  const criticalMaintTrains = activeTrains.filter(
    (t) => evaluateTrainMaintenance(t, state.simTimeSec).isCritical
  );
  const powerDeficitTrains = activeTrains.filter(
    (t) => computeConsistMetrics(t.locoSpecId, t.carriageSpecIds).netPowerKw < 0
  );
  const diningTrains = activeTrains.filter(
    (t) => computeConsistMetrics(t.locoSpecId, t.carriageSpecIds).hasDining
  );

  if (brokenTrains.length > 0 || dryFuelTrains.length > 0) {
    estimatedDailyDelta -= brokenTrains.length * 3 + dryFuelTrains.length * 1.5;
    factors.push({
      id: 'incidents',
      title: `Gangguan Aktif (${brokenTrains.length} Mogok, ${dryFuelTrains.length} BBM Habis)`,
      detail: 'Segera perbaiki kereta mogok & isi tangki solar depo agar reputasi tidak terus merosot!',
      impact: 'negative',
      deltaHint: `-${(brokenTrains.length * 3 + dryFuelTrains.length * 1.5).toFixed(1)} insiden`,
      category: 'incident',
    });
  }

  if (activeTrains.length > 0) {
    if (overdueMaintTrains.length > 0) {
      const maintPen = Math.min(3.0, 1.0 + criticalMaintTrains.length * 0.5);
      estimatedDailyDelta -= maintPen;
      factors.push({
        id: 'condition',
        title: `${overdueMaintTrains.length} Armada Overdue Perawatan${criticalMaintTrains.length > 0 ? ` (${criticalMaintTrains.length} Kritis)` : ''}`,
        detail: 'Segera jadwalkan perawatan Depo (P1–P12) atau Overhaul Balai Yasa (PA) sebelum memicu BLB/gagal rem.',
        impact: 'negative',
        deltaHint: `-${maintPen.toFixed(1).replace('.', ',')} / hari`,
        category: 'service',
      });
    } else if (brokenTrains.length === 0) {
      estimatedDailyDelta += 0.6;
      factors.push({
        id: 'condition',
        title: `Armada Taat Jadwal Perawatan (${activeTrains.length} KA Prima)`,
        detail: 'Seluruh rangkaian aktif patuh siklus Habis Dinas, P1–P12, dan Overhaul PA.',
        impact: 'positive',
        deltaHint: '+0,6 / hari',
        category: 'service',
      });
    }

    if (powerDeficitTrains.length > 0) {
      estimatedDailyDelta -= 0.8;
      factors.push({
        id: 'ac_power',
        title: `${powerDeficitTrains.length} Rangkaian Defisit Listrik AC`,
        detail: 'Tambahkan Kereta Pembangkit (P) agar AC & penerangan kabin tidak padam.',
        impact: 'negative',
        deltaHint: '-0,8 / hari',
        category: 'service',
      });
    }

    if (diningTrains.length > 0) {
      estimatedDailyDelta += 0.4;
      factors.push({
        id: 'dining',
        title: `Layanan Restorasi Kereta Makan (${diningTrains.length} KA)`,
        detail: 'Keberadaan Kereta Makan M1 memberi nilai tambah kepuasan penumpang setiap perjalanan.',
        impact: 'positive',
        deltaHint: '+0,25 / trip',
        category: 'service',
      });
    }
  }

  // 4. Fare Fairness & Overcrowding across active routes
  const activeRoutes = Object.values(state.routes).filter((r) => r.active);
  const crowdedRoutes = activeRoutes.filter((r) => (r.lastLoadFactorPct ?? 0) > 105);
  const overpricedRoutes = activeRoutes.filter(
    (r) => r.lastLoadFactorPct !== undefined && r.lastLoadFactorPct > 0 && r.lastLoadFactorPct < 22
  );
  if (crowdedRoutes.length > 0) {
    estimatedDailyDelta -= 0.7;
    factors.push({
      id: 'crowd',
      title: `Kabin Sesak / Overcrowding (${crowdedRoutes.length} Relasi)`,
      detail: 'Okupansi >105% memicu keluhan penumpang — tambah gerbong atau naikkan tarif sedikit.',
      impact: 'negative',
      deltaHint: '-1,0 / trip',
      category: 'fare',
    });
  } else if (overpricedRoutes.length > 0) {
    estimatedDailyDelta -= 0.5;
    factors.push({
      id: 'overpriced',
      title: `Tarif Terlalu Mahal (${overpricedRoutes.length} Relasi Sepi)`,
      detail: 'Okupansi <22% menandakan penumpang mengeluhkan harga tiket — gunakan "Tarif Ideal" di menu Rute.',
      impact: 'negative',
      deltaHint: '-0,5 / hari',
      category: 'fare',
    });
  } else if (activeRoutes.length > 0) {
    factors.push({
      id: 'fare_ok',
      title: 'Kewajaran Tarif & Kepadatan Terjaga',
      detail: 'Tidak ada relasi yang terlalu sesak atau ditinggal penumpang karena kemahalan.',
      impact: 'positive',
      deltaHint: 'Stabil',
      category: 'fare',
    });
  }

  // 5. WargaNet Social Media Sentiment & Viral Crisis Factor
  const socialSummary = getSocialSummary(state);
  if (socialSummary.viralComplaints > 0 || socialSummary.ramaiComplaints > 0) {
    estimatedDailyDelta += socialSummary.estimatedDailyRepDelta;
    factors.push({
      id: 'social',
      title:
        socialSummary.viralComplaints > 0
          ? `Krisis Viral WargaNet (${socialSummary.viralComplaints} Viral)`
          : `Keluhan Ramai WargaNet (${socialSummary.ramaiComplaints} Ramai)`,
      detail: 'Keluhan warga net yang belum ditangani menggerus reputasi harian & demand rute. Buka WargaNet untuk merespons.',
      impact: 'negative',
      deltaHint: `${socialSummary.estimatedDailyRepDelta.toFixed(1).replace('.', ',')} / hari`,
      category: 'social',
    });
  } else if (socialSummary.estimatedDailyRepDelta > 0) {
    estimatedDailyDelta += socialSummary.estimatedDailyRepDelta;
    factors.push({
      id: 'social',
      title: `Sentimen WargaNet Positif (${socialSummary.sentimentScore}%)`,
      detail: 'Ulasan positif & respons cepat media sosial mendongkrak kepercayaan publik setiap hari.',
      impact: 'positive',
      deltaHint: `+${socialSummary.estimatedDailyRepDelta.toFixed(1).replace('.', ',')} / hari`,
      category: 'social',
    });
  } else if (socialSummary.openComplaints > 0) {
    factors.push({
      id: 'social',
      title: `Keluhan WargaNet Terpantau (${socialSummary.openComplaints} Niche)`,
      detail: 'Segera tangani sebelum batas waktu SLA agar tidak meluas menjadi ramai atau viral.',
      impact: 'neutral',
      deltaHint: '0,0 / hari',
      category: 'social',
    });
  }

  return {
    score,
    stars,
    ratingLabel,
    demandMultiplier,
    fareBonusPct,
    estimatedDailyDelta: Number(estimatedDailyDelta.toFixed(1)),
    factors,
    recentEvents: state.reputationLog ?? [],
  };
}

export function createNewGame(
  company: CompanyProfile,
  nowRealMs = Date.now(),
  seed = 123456
): GameState {
  const stations: Record<string, Station> = {};
  for (const s of INITIAL_STATIONS) {
    stations[s.id] = { ...s };
  }
  const segments: Record<string, TrackSegment> = {};
  for (const seg of INITIAL_SEGMENTS) {
    segments[seg.id] = { ...seg };
  }
  const psoContracts: GameState['psoContracts'] = {};
  for (const c of INITIAL_PSO_CONTRACTS) {
    psoContracts[c.id] = { ...c };
  }

  const isWest = company.startingHub === 'west';
  const isSandbox = company.gameMode === 'sandbox';
  // Game baru mulai dari satu stasiun tanpa rel; koridor pertama dibeli lewat paket perdana
  const home = getHomeStationDef(company.homeStationId);
  const starterSegmentIds = home
    ? []
    : isWest
    ? [
        ...(isSandbox ? Array.from(JABODETABEK_RING_SEGMENT_IDS) : []),
        ...JABODETABEK_MAINLINE_PASSTHROUGH_SEGMENTS,
        'SEG_CKR_LMB',
        'SEG_LMB_KDH',
        'SEG_KDH_KRW',
        'SEG_KRW_KLI',
        'SEG_KLI_KOS',
        'SEG_KOS_DWN',
        'SEG_DWN_CKP',
        'SEG_CKP_CBR',
        'SEG_CBR_PWK',
        'SEG_PWK_CA',
        'SEG_CA_SUT',
        'SEG_SUT_PLR',
        'SEG_PLR_RH',
        'SEG_RH_SKT',
        'SEG_SKT_CLE',
        'SEG_CLE_PDL',
        'SEG_PDL_GK',
        'SEG_GK_CMI',
        'SEG_CMI_CMD',
        'SEG_CMD_BD',
        'SEG_BD_KAC',
        'SEG_KAC_GDB',
        'SEG_GDB_CMK',
        'SEG_CMK_RCK',
        'SEG_RCK_HRP',
        'SEG_HRP_CCL',
      ]
    : [
        'SEG_WO_SGU',
        'SEG_WO_WR',
        'SEG_WR_GDG',
        'SEG_GDG_SDA',
        'SEG_SDA_TGA',
        'SEG_TGA_PR',
        'SEG_PR_BG',
        'SEG_BG_SKJ',
        'SEG_SKJ_SN',
        'SEG_SN_LW',
        'SEG_LW_SGS',
        'SEG_SGS_BMG',
        'SEG_BMG_ML',
      ];

  if (home && stations[home.id]) stations[home.id].unlocked = true;
  for (const segId of starterSegmentIds) {
    const seg = segments[segId];
    if (seg) {
      seg.unlocked = true;
      if (stations[seg.fromId]) stations[seg.fromId].unlocked = true;
      if (stations[seg.toId]) stations[seg.toId].unlocked = true;
    }
  }

  // Lock Jabodetabek Ring & Commuter Halts in Career/Default mode so Jabodetabek focuses strictly
  // on Gambir (GMR), Pasar Senen (PSE), Jatinegara (JNG), Bekasi (BKS), and Cikarang (CKR)
  // until Expansion Lingkar Jabodetabek / Commuter Line Electrification is unlocked!
  if (!isSandbox) {
    for (const lockedStId of JABODETABEK_RING_LOCKED_STATION_IDS) {
      if (stations[lockedStId]) {
        stations[lockedStId].unlocked = false;
      }
    }
  }

  // Populate per-station platform track counts by station class & guarantee Depo on eligible 'besar' stations (excluding Gambir!)
  for (const st of Object.values(stations)) {
    st.platformCount = getStationPlatformCount(st);
    st.maxPlatformCount = getStationMaxPlatformCount(st);
    if (NO_DEPOT_STATION_IDS.has(st.id)) {
      st.hasDepot = false;
    } else if (st.stationClass === 'besar') {
      st.hasDepot = true;
    }
  }
  const workshopStationId = home ? (home.workshopStationId ?? home.id) : null;
  if (workshopStationId && stations[workshopStationId]) stations[workshopStationId].hasDepot = true;
  const rescueHomeId = workshopStationId ?? (isWest ? 'JNG' : 'SGU');

  const simStartSec = 6 * 3600 + 30 * 60; // Day 1, 06:30 WIB (morning peak!)

  const initialState: GameState = {
    version: 2,
    initialized: true,
    company,
    simTimeSec: simStartSec,
    lastSavedRealMs: nowRealMs,
    cash: isSandbox ? 500_000_000_000 : 38_000_000_000,
    reputation: isSandbox ? 80 : 58, // ~2.9 stars in Career, 4.0 in Sandbox
    otpPercent: 92,
    otpHistory: [],
    social: createInitialSocialState(simStartSec),
    stations,
    segments,
    trainsets: {}, // Mulai dari 0 armada — pemain merakit & memberangkatkan sendiri lewat skenario!
    depotInventory: { locomotives: {}, carriages: {} },
    routes: {}, // Mulai dari 0 relasi — pemain membuat relasi & tarif sendiri!
    fuel: {
      currentLiters: isSandbox ? 50_000 : 1_200, // Tangki hampir kosong -> mendorong skenario isi solar depo!
      maxCapacityLiters: 60_000, // Kapasitas besar agar bisa menopang hingga 8 armada awal!
      tankLevel: 1,
      marketPricePerLiter: 11_400,
      priceHistory: [12_400, 12_100, 11_750, 11_400],
      pricePhase: 1.4,
      serviceSlots: 3,
      serviceSlotLevel: 1,
      balaiYasaSlots: DEFAULT_BALAI_YASA_SLOTS,
      balaiYasaSlotLevel: 1,
      autoSchedulePeriodic: false,
      autoSchedulePa: false,
    },
    staff: {
      masinis: 10,
      kondektur: 10,
      teknisi: 10,
      stasiun: 12,
      salaryMultiplier: 1.0,
      trainingLevel: 1,
      morale: 84,
    },
    psoContracts,
    claimedMilestones: {},
    finance: {
      todayTicketRevenue: 0,
      todayDiningRevenue: 0,
      todayPsoRevenue: 0,
      todayFreightRevenue: 0,
      todayGovSubsidyRevenue: 0,
      todayFuelSpend: 0,
      todayStaffCost: 0,
      todayTrackAccessCost: 0,
      todayMaintenanceCost: 0,
      todayCabinOpexCost: 0,
      todayInfraUpkeepCost: 0,
      todayLoanInterestCost: 0,
      todayLoanPrincipalPaid: 0,
      todayCompensationCost: 0,
      lifetimeRevenue: 0,
      lifetimePassengers: 0,
      lifetimeCargoTons: 0,
      dailyHistory: [],
      intradayHistory: [],
    },
    newsLog: [
      {
        id: 'news_init',
        simTimeSec: simStartSec,
        title: home ? `${company.name} resmi berdiri` : `Konsesi Lintas Diterbitkan untuk ${company.name}`,
        detail: home
          ? `Stasiun ${stations[home.id]?.name ?? home.shortName} menjadi tempat pertamamu. Beli akses koridor untuk mulai menjalankan kereta.`
          : `Izin koridor ${isWest ? 'Gambir – Bandung' : 'Surabaya – Malang'} aktif. Ikuti arahan Pak Wibowo, Pak Hendra & Rania untuk keberangkatan perdana.`,
        severity: 'good',
      },
    ],
    totalTripsCompleted: 0,
    reactivatedLinesCount: 0,
    fuelPurchasesCount: 0,
    lastDailySettlementDay: 1,
    gapekaSyncedVersion: 2,
    rngState: seed,
    tutorialStep: isSandbox || home ? 'done' : 1,
    activeStoryBeat: null,
    // Pendapatan pertama dan solar menipis sudah diajarkan kartu tujuan di Chapter 1
    seenStoryBeats: home ? { first_revenue: true, low_fuel_warning: true } : {},
    activeScenarioId: null,
    seenScenarios: {},
    rescueUnits: {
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
        homeDepotStationId: rescueHomeId,
        currentStationId: rescueHomeId,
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
    },
    lastScenarioTriggerSec: 0,
    financialPolicy: { ...DEFAULT_FINANCIAL_POLICY },
    trackHazards: {},
    dining: createInitialDiningState(),
    accidentIncidents: [],
    stationLocoDepots: {},
    locoRepairQueue: [],
    balaiYasa: createInitialBalaiYasaMap(home ? null : company.startingHub),
    research: createInitialResearchState(company.gameMode ?? 'career'),
    banking: createInitialBankingState(),
    govCoop: createInitialGovCoopState(),
    freightTerminals: createInitialFreightTerminals(company.gameMode ?? 'career'),
    freightContracts: createInitialFreightContracts(),
    ...(home ? { campaign: createInitialCampaign(company.gameMode, simStartSec, nowRealMs) } : {}),
  };

  migrateDaop1InfrastructureAndDepots(initialState);
  const overriddenState = applyMapOverridesToGameState(initialState);

  return {
    ...overriddenState,
    // Rekor di Sandbox terbuka sejak awal; yang terpenuhi hanya karena letak stasiun awal tidak dihadiahi
    ...(home && company.gameMode === 'sandbox'
      ? {
          claimedMilestones: Object.fromEntries(
            CAREER_MILESTONES.filter((m) => m.isComplete(overriddenState)).map((m) => [m.id, true])
          ),
        }
      : {}),
    staff: syncStaffQuotaToNeeds(overriddenState),
  };
}

/**
 * Automatically grows crew quota (Masinis, Kondektur, Teknisi, Petugas Stasiun)
 * so operational staffing scales seamlessly as fleet and unlocked corridors grow.
 */
export function syncStaffQuotaToNeeds(state: GameState): GameState['staff'] {
  const req = getRequiredStaff(state);
  return {
    ...state.staff,
    masinis: Math.max(state.staff.masinis, req.masinis),
    kondektur: Math.max(state.staff.kondektur, req.kondektur),
    teknisi: Math.max(state.staff.teknisi, req.teknisi),
    stasiun: Math.max(state.staff.stasiun, req.stasiun),
  };
}

type UnlockedAdjMap = Map<string, Array<{ next: string; segId: string; dist: number }>>;
const unlockedAdjCache = new WeakMap<GameState['segments'], UnlockedAdjMap>();

function getUnlockedAdjacency(segments: GameState['segments']): UnlockedAdjMap {
  const cached = unlockedAdjCache.get(segments);
  if (cached) return cached;
  const adj: UnlockedAdjMap = new Map();
  for (const seg of Object.values(segments)) {
    if (!seg.unlocked) continue;
    let a = adj.get(seg.fromId);
    if (!a) {
      a = [];
      adj.set(seg.fromId, a);
    }
    a.push({ next: seg.toId, segId: seg.id, dist: seg.distanceKm });
    let b = adj.get(seg.toId);
    if (!b) {
      b = [];
      adj.set(seg.toId, b);
    }
    b.push({ next: seg.fromId, segId: seg.id, dist: seg.distanceKm });
  }
  unlockedAdjCache.set(segments, adj);
  return adj;
}

function runFastDijkstra(
  adj: UnlockedAdjMap,
  fromId: string,
  toId: string,
  skipSegId?: string,
  edgeAllowed?: (currId: string, nextId: string, segId: string) => boolean,
  extraEdgeCost?: (currId: string, nextId: string, segId: string) => number
): { stationIds: string[]; segmentIds: string[]; distanceKm: number } | null {
  const distMap = new Map<string, number>();
  const prev = new Map<string, { station: string; segId: string; dist: number }>();
  const visited = new Set<string>();
  distMap.set(fromId, 0);

  // Binary min-heap of [distance, nodeId]
  const heapDist: number[] = [0];
  const heapNode: string[] = [fromId];
  const pushHeap = (d: number, node: string) => {
    let i = heapDist.length;
    heapDist.push(d);
    heapNode.push(node);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapDist[p] <= d) break;
      heapDist[i] = heapDist[p];
      heapNode[i] = heapNode[p];
      i = p;
    }
    heapDist[i] = d;
    heapNode[i] = node;
  };
  const popHeap = (): [number, string] => {
    const topD = heapDist[0];
    const topN = heapNode[0];
    const lastD = heapDist.pop()!;
    const lastN = heapNode.pop()!;
    if (heapDist.length > 0) {
      let i = 0;
      const len = heapDist.length;
      while (true) {
        const l = (i << 1) + 1;
        const r = l + 1;
        let smallest = i;
        if (l < len && heapDist[l] < (smallest === i ? lastD : heapDist[smallest])) smallest = l;
        if (r < len && heapDist[r] < (smallest === i ? lastD : heapDist[smallest])) smallest = r;
        if (smallest === i) break;
        heapDist[i] = heapDist[smallest];
        heapNode[i] = heapNode[smallest];
        i = smallest;
      }
      heapDist[i] = lastD;
      heapNode[i] = lastN;
    }
    return [topD, topN];
  };

  while (heapDist.length > 0) {
    const [best, curr] = popHeap();
    if (visited.has(curr)) continue;
    if (curr === toId) break;
    visited.add(curr);

    const edges = adj.get(curr);
    if (!edges) continue;
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      if (skipSegId && edge.segId === skipSegId) continue;
      if (visited.has(edge.next)) continue;
      if (edgeAllowed && !edgeAllowed(curr, edge.next, edge.segId)) continue;
      const penalty = extraEdgeCost ? extraEdgeCost(curr, edge.next, edge.segId) : 0;
      const nd = best + edge.dist + penalty;
      const prevDist = distMap.get(edge.next);
      if (prevDist === undefined || nd < prevDist) {
        distMap.set(edge.next, nd);
        prev.set(edge.next, { station: curr, segId: edge.segId, dist: edge.dist });
        pushHeap(nd, edge.next);
      }
    }
  }

  const finalDist = distMap.get(toId);
  if (finalDist === undefined) return null;

  const stationIds: string[] = [toId];
  const segmentIds: string[] = [];
  let trueDistKm = 0;
  let walk = toId;
  while (walk !== fromId) {
    const p = prev.get(walk);
    if (!p) return null;
    segmentIds.push(p.segId);
    stationIds.push(p.station);
    trueDistKm += p.dist;
    walk = p.station;
  }
  stationIds.reverse();
  segmentIds.reverse();
  return { stationIds, segmentIds, distanceKm: Number(trueDistKm.toFixed(1)) };
}

export function findShortestUnlockedPath(
  state: GameState,
  fromId: string,
  toId: string,
  serviceType?: ServiceType
): { stationIds: string[]; segmentIds: string[]; distanceKm: number } | null {
  if (fromId === toId) return null;
  if (!state.stations[fromId]?.unlocked || !state.stations[toId]?.unlocked) return null;
  const adj = getUnlockedAdjacency(state.segments);
  const serviceCat = serviceType ? toTrainServiceCategory(serviceType) : null;
  const edgeAllowed = serviceCat
    ? (currId: string, nextId: string, segId: string) => {
        const seg = state.segments[segId];
        if (!seg || !canServiceTraverseSegment(seg, serviceCat, currId)) return false;
        if (nextId !== toId) {
          const nextSt = state.stations[nextId];
          if (nextSt && !canServicePassStation(nextSt, serviceCat)) return false;
        }
        return true;
      }
    : undefined;
  return selectParallelTracks(
    state,
    runFastDijkstra(adj, fromId, toId, undefined, edgeAllowed),
    serviceCat
  );
}

/**
 * Emergency pathfinder for Kereta Penolong (NR):
 * Traverses ANY unlocked rail segment regardless of whether intermediate/passthrough commuter halts
 * (e.g. GDD, CKI, MRI, KLD, CUK, KRJ) have station.unlocked === false!
 * Also optionally avoids a blocked segment while approaching its nearest endpoint.
 */
export function findShortestRescuePath(
  state: GameState,
  fromId: string,
  toId: string,
  avoidSegmentId?: string
): { stationIds: string[]; segmentIds: string[]; distanceKm: number } | null {
  if (!state.stations[fromId] || !state.stations[toId]) return null;
  if (fromId === toId) {
    return { stationIds: [fromId], segmentIds: [], distanceKm: 0 };
  }
  const adj = getUnlockedAdjacency(state.segments);
  return (avoidSegmentId ? runFastDijkstra(adj, fromId, toId, avoidSegmentId) : null) ??
    runFastDijkstra(adj, fromId, toId);
}

/**
 * Finds the SHORTEST non-looping unlocked corridor path from `fromId` to `toId`, optionally routing
 * through `viaId`, supporting BOTH:
 * 1. Point-to-point routes (`fromId !== toId`): guaranteed 100% simple path (zero repeated stations or segments),
 *    picking the shortest total distance passing through `viaId` (Pantura vs Selatan, branch corridors, etc.).
 * 2. Circular / Lollipop Round-Trip routes (`fromId === toId`, requires `viaId`):
 *    - Tier 1: True shortest simple cycle (`from -> via -> from` with zero repeated segments & zero repeated interior stations).
 *    - Tier 2: Stem-plus-loop round trip (e.g. KRL Cikarang Loop Line `CKR -> BKS -> JNG -> PSE -> KPB -> THB -> MRI -> JNG -> BKS -> CKR`),
 *      strictly forbidding immediate `A -> B -> A` U-turns while minimizing shared stem segments.
 */
export function findPathViaStation(
  state: GameState,
  fromId: string,
  viaId: string | undefined,
  toId: string,
  serviceType?: ServiceType
): { stationIds: string[]; segmentIds: string[]; distanceKm: number } | null {
  if (!state.stations[fromId]?.unlocked || !state.stations[toId]?.unlocked) return null;
  const adj = getUnlockedAdjacency(state.segments);
  const serviceCat = serviceType ? toTrainServiceCategory(serviceType) : null;

  const runConstrained = (
    startId: string,
    endId: string,
    forbiddenSegs?: ReadonlySet<string>,
    forbiddenStations?: ReadonlySet<string>,
    penaltySegs?: ReadonlySet<string>,
    penaltyStations?: ReadonlySet<string>
  ): { stationIds: string[]; segmentIds: string[]; distanceKm: number } | null => {
    if (startId === endId) return null;
    if (!state.stations[startId]?.unlocked || !state.stations[endId]?.unlocked) return null;
    const edgeAllowed = (currId: string, nextId: string, segId: string) => {
      if (forbiddenSegs?.has(segId)) return false;
      if (nextId !== endId && forbiddenStations?.has(nextId)) return false;
      if (serviceCat) {
        const seg = state.segments[segId];
        if (!seg || !canServiceTraverseSegment(seg, serviceCat, currId)) return false;
        if (nextId !== endId) {
          const nextSt = state.stations[nextId];
          if (nextSt && !canServicePassStation(nextSt, serviceCat)) return false;
        }
      }
      return true;
    };
    const extraCost =
      penaltySegs || penaltyStations
        ? (_currId: string, nextId: string, segId: string) => {
            let extra = 0;
            if (penaltySegs?.has(segId)) extra += 500;
            if (nextId !== endId && penaltyStations?.has(nextId)) extra += 250;
            return extra;
          }
        : undefined;
    return runFastDijkstra(adj, startId, endId, undefined, edgeAllowed, extraCost);
  };

  // 1. Round-Trip / Circular Loop Scheme (`fromId === toId`, requires `viaId !== fromId`)
  if (fromId === toId) {
    if (!viaId || viaId === fromId || !state.stations[viaId]?.unlocked) return null;
    const baseLegA = runConstrained(fromId, viaId);
    if (!baseLegA || baseLegA.segmentIds.length === 0) return null;

    const simpleCandidates: Array<{ stationIds: string[]; segmentIds: string[]; distanceKm: number }> = [];
    const trySimplePair = (legA: { stationIds: string[]; segmentIds: string[]; distanceKm: number } | null) => {
      if (!legA || legA.segmentIds.length === 0) return;
      const forbSegs = new Set(legA.segmentIds);
      const forbInterior = new Set(legA.stationIds.slice(1, -1));
      const legB = runConstrained(viaId, fromId, forbSegs, forbInterior);
      if (!legB || legB.segmentIds.length === 0) return;
      const combinedStations = [...legA.stationIds, ...legB.stationIds.slice(1)];
      const combinedSegments = [...legA.segmentIds, ...legB.segmentIds];
      // Verify zero immediate U-turns and unique interior stations
      if (combinedStations.length < 4) return;
      const interior = combinedStations.slice(1, -1);
      if (new Set(interior).size !== interior.length) return;
      if (new Set(combinedSegments).size !== combinedSegments.length) return;
      simpleCandidates.push({
        stationIds: combinedStations,
        segmentIds: combinedSegments,
        distanceKm: Number((legA.distanceKm + legB.distanceKm).toFixed(1)),
      });
    };

    trySimplePair(baseLegA);
    // Also probe alternate first/last-edge splits so a choke edge on `baseLegA` cannot hide a valid simple loop!
    if (simpleCandidates.length === 0 && baseLegA.segmentIds.length >= 2) {
      const altA1 = runConstrained(fromId, viaId, new Set([baseLegA.segmentIds[0]]));
      trySimplePair(altA1);
      const altA2 = runConstrained(
        fromId,
        viaId,
        new Set([baseLegA.segmentIds[baseLegA.segmentIds.length - 1]])
      );
      trySimplePair(altA2);
    }

    if (simpleCandidates.length > 0) {
      simpleCandidates.sort((a, b) => a.distanceKm - b.distanceKm);
      return selectParallelTracks(state, simpleCandidates[0], serviceCat);
    }

    // Tier 2: Lollipop / Stem-plus-Loop Round Trip (e.g. CKR -> BKS -> JNG -> PSE -> KPB -> THB -> MRI -> JNG -> BKS -> CKR)
    // Strictly forbids immediate U-turn at `viaId` and heavily penalizes reusing `baseLegA` so it uses a real loop!
    const lastIncomingSeg = baseLegA.segmentIds[baseLegA.segmentIds.length - 1];
    const legBLoop = runConstrained(
      viaId,
      fromId,
      new Set([lastIncomingSeg]),
      undefined,
      new Set(baseLegA.segmentIds),
      new Set(baseLegA.stationIds.slice(1, -1))
    );
    if (!legBLoop || legBLoop.segmentIds.length === 0) return null;
    const lollipopStations = [...baseLegA.stationIds, ...legBLoop.stationIds.slice(1)];
    const lollipopSegments = [...baseLegA.segmentIds, ...legBLoop.segmentIds];
    // Reject any immediate `A -> B -> A` U-turn or pure reverse-only out-and-back with zero new loop segments
    for (let i = 0; i + 2 < lollipopStations.length; i++) {
      if (lollipopStations[i] === lollipopStations[i + 2]) return null;
    }
    const legASegSet = new Set(baseLegA.segmentIds);
    const hasDistinctReturnSeg = legBLoop.segmentIds.some((sid) => !legASegSet.has(sid));
    if (!hasDistinctReturnSeg) return null;
    return {
      stationIds: lollipopStations,
      segmentIds: lollipopSegments,
      distanceKm: Number((baseLegA.distanceKm + legBLoop.distanceKm).toFixed(1)),
    };
  }

  // 2. Point-to-Point Direct (no via): shortest simple unlocked path
  if (!viaId || viaId === fromId || viaId === toId) {
    return findShortestUnlockedPath(state, fromId, toId, serviceType);
  }
  if (!state.stations[viaId]?.unlocked) return null;

  // 3. Point-to-Point via `viaId`: evaluate BOTH constrained orders and return the SHORTEST simple path
  //    (zero repeated stations, zero repeated segments — NEVER loops!)
  const candidates: Array<{ stationIds: string[]; segmentIds: string[]; distanceKm: number }> = [];

  const combineSimple = (
    legA: { stationIds: string[]; segmentIds: string[]; distanceKm: number } | null,
    legB: { stationIds: string[]; segmentIds: string[]; distanceKm: number } | null
  ) => {
    if (!legA || !legB || legA.segmentIds.length === 0 || legB.segmentIds.length === 0) return;
    const stationIds = [...legA.stationIds, ...legB.stationIds.slice(1)];
    const segmentIds = [...legA.segmentIds, ...legB.segmentIds];
    if (new Set(stationIds).size !== stationIds.length) return;
    if (new Set(segmentIds).size !== segmentIds.length) return;
    candidates.push({
      stationIds,
      segmentIds,
      distanceKm: Number((legA.distanceKm + legB.distanceKm).toFixed(1)),
    });
  };

  // Order 1: shortest `from -> via` (excluding `to`), then shortest disjoint `via -> to`
  const legA1 = runConstrained(fromId, viaId, undefined, new Set([toId]));
  if (legA1) {
    const legB1 = runConstrained(
      viaId,
      toId,
      new Set(legA1.segmentIds),
      new Set(legA1.stationIds.slice(0, -1))
    );
    combineSimple(legA1, legB1);
  }

  // Order 2: shortest `via -> to` (excluding `from`), then shortest disjoint `from -> via`
  const legB2 = runConstrained(viaId, toId, undefined, new Set([fromId]));
  if (legB2) {
    const legA2 = runConstrained(
      fromId,
      viaId,
      new Set(legB2.segmentIds),
      new Set(legB2.stationIds.slice(1))
    );
    combineSimple(legA2, legB2);
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.distanceKm - b.distanceKm);
  return selectParallelTracks(state, candidates[0], serviceCat);
}

/**
 * Moves existing routes onto the parallel track that lies straight ahead of their service, e.g. after a
 * map update added a second track next to the one the route was planned on.
 */
export function alignRoutesToParallelTracks(
  state: Pick<GameState, 'stations' | 'segments' | 'routes'>
): GameState['routes'] {
  const routes = { ...state.routes };
  for (const route of Object.values(state.routes)) {
    const aligned = selectParallelTracks(
      state,
      {
        stationIds: route.stationIds,
        segmentIds: route.segmentIds,
        distanceKm: route.totalDistanceKm,
      },
      toTrainServiceCategory(route.serviceType)
    );
    if (!aligned || aligned.segmentIds === route.segmentIds) continue;
    const localFares = { ...route.localFares };
    route.segmentIds.forEach((oldId, i) => {
      const newId = aligned.segmentIds[i];
      if (newId === oldId || !localFares[oldId]) return;
      localFares[newId] = localFares[oldId];
      delete localFares[oldId];
    });
    routes[route.id] = {
      ...route,
      segmentIds: aligned.segmentIds,
      totalDistanceKm: aligned.distanceKm,
      localFares,
    };
  }
  return routes;
}

/**
 * Resolves an unlocked rail corridor passing sequentially through 2 or more waypoint stations
 * (`[fromId, ...viaIds, toId]`), supporting both direct point-to-point, multi-via detours,
 * and circular round-trip loops (`fromId === toId` with >= 1 via station).
 */
export function findPathThroughWaypoints(
  state: GameState,
  waypointStationIds: string[],
  serviceType?: ServiceType
): { stationIds: string[]; segmentIds: string[]; distanceKm: number } | null {
  const clean: string[] = [];
  for (const id of waypointStationIds) {
    if (!id) continue;
    if (clean.length > 0 && clean[clean.length - 1] === id) continue;
    clean.push(id);
  }
  if (clean.length < 2) return null;
  if (clean.length === 2) {
    return findPathViaStation(state, clean[0], undefined, clean[1], serviceType);
  }
  if (clean.length === 3) {
    return findPathViaStation(state, clean[0], clean[1], clean[2], serviceType);
  }

  const adj = getUnlockedAdjacency(state.segments);
  const serviceCat = serviceType ? toTrainServiceCategory(serviceType) : null;
  const stationIds: string[] = [];
  const segmentIds: string[] = [];
  let totalDist = 0;

  for (let i = 0; i < clean.length - 1; i++) {
    const legFrom = clean[i];
    const legTo = clean[i + 1];
    if (!state.stations[legFrom]?.unlocked || !state.stations[legTo]?.unlocked) return null;
    const prevSegId = segmentIds[segmentIds.length - 1];
    const edgeAllowed = (currId: string, nextId: string, segId: string) => {
      const seg = state.segments[segId];
      if (!seg) return false;
      if (serviceCat && !canServiceTraverseSegment(seg, serviceCat, currId)) return false;
      if (nextId !== legTo) {
        const nextSt = state.stations[nextId];
        if (nextSt && serviceCat && !canServicePassStation(nextSt, serviceCat)) return false;
      }
      return true;
    };
    const leg =
      (prevSegId ? runFastDijkstra(adj, legFrom, legTo, prevSegId, edgeAllowed) : null) ??
      runFastDijkstra(adj, legFrom, legTo, undefined, edgeAllowed);
    if (!leg || leg.segmentIds.length === 0) return null;
    if (i === 0) {
      stationIds.push(...leg.stationIds);
    } else {
      stationIds.push(...leg.stationIds.slice(1));
    }
    segmentIds.push(...leg.segmentIds);
    totalDist += leg.distanceKm;
  }

  if (segmentIds.length === 0) return null;
  return selectParallelTracks(
    state,
    { stationIds, segmentIds, distanceKm: Number(totalDist.toFixed(1)) },
    serviceCat
  );
}

export interface StationCorridorSupplyDemand {
  stationId: string;
  code: string;
  name: string;
  stationClass: Station['stationClass'];
  isEndpoint: boolean;
  dailyDemandPax: number;
  existingSupplyPax: number;
  unmetDemandPax: number;
  economyDemand: number;
  executiveDemand: number;
  luxuryDemand: number;
}

export interface CorridorClassSupplyDemand {
  economy: number;
  executive: number;
  luxury: number;
}

export interface CorridorSupplyDemandAnalysis {
  dailyDemandPax: number;
  existingDailySupplyPax: number;
  unmetDailyDemandPax: number;
  supplyCoveragePct: number;
  demandStatus: 'deficit' | 'potential' | 'balanced' | 'oversupply';
  demandStatusLabel: string;
  dailyDemandByClass: CorridorClassSupplyDemand;
  existingSupplyByClass: CorridorClassSupplyDemand;
  unmetByClass: CorridorClassSupplyDemand;
  dominantClassLabel: string;
  stationBreakdown: StationCorridorSupplyDemand[];
  /** True when live trains on overlapping routes along this corridor are currently overcrowded (prevents false 'oversupply'!) */
  isOvercrowdedCorridor?: boolean;
  peakObservedLoadPct?: number;
  dailyVariationFactor?: number;
  dailyVariationLabel?: string;
}

export interface KrlCorridorFeasibility {
  laaCoveragePct: number;
  isFullyElectrified: boolean;
  ddtSegmentCount: number;
  roundTripMin: number;
  targetPeakHeadwayMin: number;
  targetOffPeakHeadwayMin: number;
  recommendedPeakFleet: number;
  recommendedFirstDepartureMin: number;
  recommendedFirstDepartureHHMM: string;
  originWorkWindow: StationCommuterWorkWindow;
  destWorkWindow: StationCommuterWorkWindow;
  stationWorkWindows: Array<{
    stationId: string;
    code: string;
    name: string;
    window: StationCommuterWorkWindow;
  }>;
  cbdTransitHubCount: number;
  krlStopCoveragePct: number;
  nearestUnlockedKrlDepotCode: string | null;
  nearestUnlockedKrlDepotName: string | null;
  headwayVerdict: string;
  workScheduleTip: string;
}

export interface RouteEfficiencyAnalysis {
  grade: 'A+' | 'A' | 'B' | 'C';
  score: number;
  avgSpeedKmh: number;
  oneWayMin: number;
  doubleTrackPct: number;
  singleTrackCount: number;
  mountainSegments: number;
  totalCorridorDemand: number;
  recommendedTrainsetsFor2PP: number;
  estimatedNetProfitPerPP: number;
  supplyDemand: CorridorSupplyDemandAnalysis;
  corridorTag: string;
  tip: string;
  /** Populated when evaluating a KRL Commuter route (dedicated headway & work-commute feasibility analysis!) */
  krlFeasibility?: KrlCorridorFeasibility;
}

/**
 * Computes passenger Supply & Demand across ALL traversed stations of a corridor or route:
 * - Demand: aggregates class-segmented daily passenger demand across every traversed station
 *   (endpoints carry primary corridor pull; intermediate stations add boarding/alighting turnover).
 * - Supply: sums live daily seat capacity supplied by all existing active routes & trainsets
 *   stopping at overlapping stations along this corridor, broken down by Economy / Executive / Luxury.
 */
interface CachedRouteSupplyProfile {
  rStops: string[];
  weights: Map<string, number>;
  totalWeight: number;
  totalRouteEco: number;
  totalRouteExec: number;
  totalRouteLux: number;
}

const activeRouteSupplyProfileCache = new WeakMap<GameState, CachedRouteSupplyProfile[]>();

function getActiveRouteSupplyProfiles(state: GameState): CachedRouteSupplyProfile[] {
  const cached = activeRouteSupplyProfileCache.get(state);
  if (cached) return cached;

  const trainsByRoute = new Map<string, Trainset[]>();
  for (const t of Object.values(state.trainsets)) {
    if (t.status === 'parked') continue;
    for (const rid of getTrainAssignedRouteIds(t)) {
      let arr = trainsByRoute.get(rid);
      if (!arr) {
        arr = [];
        trainsByRoute.set(rid, arr);
      }
      arr.push(t);
    }
  }

  const profiles: CachedRouteSupplyProfile[] = [];
  for (const existingRoute of Object.values(state.routes)) {
    if (!existingRoute.active) continue;
    const assignedTrains = trainsByRoute.get(existingRoute.id);
    if (!assignedTrains || assignedTrains.length === 0) continue;

    const rStops = getRouteStopStationIds(existingRoute);
    if (rStops.length === 0) continue;

    let ecoSeatsSum = 0;
    let execSeatsSum = 0;
    let luxSeatsSum = 0;
    for (const tr of assignedTrains) {
      const m = computeConsistMetrics(tr.locoSpecId, tr.carriageSpecIds);
      ecoSeatsSum += m.economySeats;
      execSeatsSum += m.executiveSeats;
      luxSeatsSum += m.luxurySeats;
    }
    const avgEco = ecoSeatsSum / assignedTrains.length;
    const avgExec = execSeatsSum / assignedTrains.length;
    const avgLux = luxSeatsSum / assignedTrains.length;

    const scheduledDepartures = computeScheduleBlocks(existingRoute, state.stations).length * 2;
    const rOneWayMin = estimateRouteOneWayMinutes(existingRoute, state.stations);
    const maxDepsPerTrain = Math.max(2, Math.floor(1260 / Math.max(45, rOneWayMin + 25)));
    const effectiveDepartures = Math.min(
      scheduledDepartures,
      assignedTrains.length * maxDepsPerTrain
    );

    const turnoverFactor = rStops.length <= 2 ? 1.0 : Math.min(1.45, 1.0 + (rStops.length - 2) * 0.06);
    const totalRouteEco = effectiveDepartures * avgEco * turnoverFactor;
    const totalRouteExec = effectiveDepartures * avgExec * turnoverFactor;
    const totalRouteLux = effectiveDepartures * avgLux * turnoverFactor;

    const rOrig = rStops[0];
    const rDest = rStops[rStops.length - 1];
    let totalWeight = 0;
    const weights = new Map<string, number>();
    for (const sid of rStops) {
      const st = state.stations[sid];
      const base = st?.dailyDemand ?? 3000;
      const w = base * (sid === rOrig || sid === rDest ? 1.35 : 0.75);
      weights.set(sid, w);
      totalWeight += w;
    }
    if (totalWeight <= 0) continue;

    profiles.push({
      rStops,
      weights,
      totalWeight,
      totalRouteEco,
      totalRouteExec,
      totalRouteLux,
    });
  }

  activeRouteSupplyProfileCache.set(state, profiles);
  return profiles;
}

export function evaluateCorridorSupplyDemand(
  state: GameState,
  stationIds: string[],
  stopStationIds?: string[],
  serviceType?: ServiceType
): CorridorSupplyDemandAnalysis {
  const activeIds =
    stopStationIds && stopStationIds.length >= 2 ? stopStationIds : stationIds;
  const activeSet = new Set(activeIds);
  const origId = activeIds[0];
  const destId = activeIds[activeIds.length - 1];
  const isCommuterEval = serviceType === 'commuter';

  // 1. Compute per-station corridor demand for every station traversed
  const stationDemandMeta = new Map<
    string,
    {
      st: Station;
      isEndpoint: boolean;
      demand: number;
      eco: number;
      exec: number;
      lux: number;
    }
  >();

  const repEco = getReputationDemandMultiplier(state.reputation, 'economy');
  const repExec = getReputationDemandMultiplier(state.reputation, 'executive');
  const repLux = getReputationDemandMultiplier(state.reputation, 'luxury');
  const dayVarSummary = getDailyCommuterDemandVariation(state.simTimeSec, origId);
  const holidayMult = isCommuterEval ? 1 : getHolidayDemandMultiplier(state);

  for (const sid of activeIds) {
    const st = state.stations[sid];
    if (!st) continue;
    const isEndpoint = sid === origId || sid === destId;
    const captureWeight = getCorridorDemandWeight(st, isEndpoint);
    const byCls = getStationDailyDemandByClass(st);
    const servedByKrl = isCommuterEval || isStationServedByKrl(state, sid);
    let commuterScale = 1.0;
    if (servedByKrl) {
      const pop = getStationCityPopulationProfile(st);
      const extraRatio = pop.krlDemandMult / Math.max(1, pop.intercityDemandMult);
      const stDayVar = getDailyCommuterDemandVariation(state.simTimeSec, sid).multiplier;
      // Full commuter multiplier for KRL route evaluation; elevated urban commuter pool when station is KRL-served!
      commuterScale = isCommuterEval
        ? extraRatio * stDayVar
        : (1 + (extraRatio - 1) * 0.45) * (0.85 + stDayVar * 0.15);
    }
    const eco = Math.max(10, Math.round(byCls.economy * captureWeight * repEco * commuterScale * holidayMult));
    const exec = Math.max(
      2,
      Math.round(byCls.executive * captureWeight * repExec * (isCommuterEval ? 0.35 : holidayMult))
    );
    const lux = Math.max(
      0,
      Math.round(byCls.luxury * captureWeight * repLux * (isCommuterEval ? 0 : holidayMult))
    );
    stationDemandMeta.set(sid, {
      st,
      isEndpoint,
      demand: eco + exec + lux,
      eco,
      exec,
      lux,
    });
  }

  // 2. Accumulate existing daily seat supply at each traversed station using precomputed per-state route profiles
  const supplyByStation = new Map<string, { eco: number; exec: number; lux: number }>();
  for (const sid of activeIds) {
    supplyByStation.set(sid, { eco: 0, exec: 0, lux: 0 });
  }

  const routeProfiles = getActiveRouteSupplyProfiles(state);
  for (let p = 0; p < routeProfiles.length; p++) {
    const prof = routeProfiles[p];
    const overlappingStops: string[] = [];
    for (let i = 0; i < prof.rStops.length; i++) {
      const sid = prof.rStops[i];
      if (activeSet.has(sid)) overlappingStops.push(sid);
    }
    if (overlappingStops.length === 0) continue;

    // Weight overlapping stations stronger when route serves >= 2 overlapping stations (same corridor flow)
    const corridorRelevance = overlappingStops.length >= 2 ? 1.0 : 0.45;
    for (let i = 0; i < overlappingStops.length; i++) {
      const sid = overlappingStops[i];
      const share = ((prof.weights.get(sid) ?? 0) / prof.totalWeight) * corridorRelevance;
      const cur = supplyByStation.get(sid)!;
      cur.eco += prof.totalRouteEco * share;
      cur.exec += prof.totalRouteExec * share;
      cur.lux += prof.totalRouteLux * share;
    }
  }

  // 2b. Check LIVE overcrowding across active trains serving overlapping routes on this corridor
  //     so notifications (Overcrowding) and Route Creator (Supply vs Demand) NEVER contradict each other!
  let peakObservedLoadPct = 0;
  let overcrowdedTrainCount = 0;
  for (const existingRoute of Object.values(state.routes)) {
    if (!existingRoute.active || existingRoute.serviceType === 'freight') continue;
    const rStops = getRouteStopStationIds(existingRoute);
    let overlapCount = 0;
    for (const s of rStops) {
      if (activeSet.has(s)) overlapCount++;
    }
    if (overlapCount < 2) continue;

    const rTrains = Object.values(state.trainsets).filter(
      (t) =>
        t.status !== 'parked' &&
        (t.routeId === existingRoute.id ||
          (t.assignedRouteIds && t.assignedRouteIds.includes(existingRoute.id)))
    );
    for (const tr of rTrains) {
      const m = computeConsistMetrics(tr.locoSpecId, tr.carriageSpecIds);
      const cap = m.isElectricEmu
        ? Math.max(1, m.totalCommuterCapacity ?? m.totalSeats)
        : Math.max(1, m.totalSeats);
      const onboard =
        (tr.passengersOnboard?.economy ?? 0) +
        (tr.passengersOnboard?.executive ?? 0) +
        (tr.passengersOnboard?.luxury ?? 0);
      const livePct = Math.round((onboard / cap) * 100);
      if (livePct > peakObservedLoadPct) peakObservedLoadPct = livePct;

      // Also check projected segment demand/overcrowding pressure on this active train
      const sampleSegId = existingRoute.segmentIds[Math.floor(existingRoute.segmentIds.length / 2)];
      const sampleSegObj = sampleSegId ? state.segments[sampleSegId] : undefined;
      const segCheck =
        sampleSegId && sampleSegObj
          ? estimateSegmentBoarding(state, tr, existingRoute, sampleSegId, sampleSegObj.distanceKm)
          : null;
      const projPct = segCheck ? Math.round(segCheck.loadFactorRatio * 100) : 0;
      if (projPct > peakObservedLoadPct) peakObservedLoadPct = projPct;

      if (livePct >= 95 || (segCheck && segCheck.overcrowdingPenalty > 0.04)) {
        overcrowdedTrainCount++;
      }
    }
  }
  const isOvercrowdedCorridor = overcrowdedTrainCount > 0 || peakObservedLoadPct >= 98;

  // 3. Build full corridor & per-station Supply vs Demand metrics
  let dailyEco = 0;
  let dailyExec = 0;
  let dailyLux = 0;
  let supplyEco = 0;
  let supplyExec = 0;
  let supplyLux = 0;
  const stationBreakdown: StationCorridorSupplyDemand[] = [];

  for (const sid of activeIds) {
    const dm = stationDemandMeta.get(sid);
    if (!dm) continue;
    const sp = supplyByStation.get(sid) ?? { eco: 0, exec: 0, lux: 0 };
    const stSupplyEco = Math.round(sp.eco);
    const stSupplyExec = Math.round(sp.exec);
    const stSupplyLux = Math.round(sp.lux);
    const stSupplyTotal = stSupplyEco + stSupplyExec + stSupplyLux;

    // If live trains on this corridor are actively overcrowded, reflect true observed excess demand cleanly
    const crowdLift =
      isOvercrowdedCorridor && stSupplyTotal > dm.demand
        ? Math.max(1.22, Math.min(1.55, peakObservedLoadPct / 82))
        : 1.0;
    const adjEco = Math.round(dm.eco * crowdLift);
    const adjExec = Math.round(dm.exec * crowdLift);
    const adjLux = Math.round(dm.lux * crowdLift);
    const adjTotal = adjEco + adjExec + adjLux;

    dailyEco += adjEco;
    dailyExec += adjExec;
    dailyLux += adjLux;
    supplyEco += stSupplyEco;
    supplyExec += stSupplyExec;
    supplyLux += stSupplyLux;

    stationBreakdown.push({
      stationId: sid,
      code: dm.st.code,
      name: dm.st.name,
      stationClass: dm.st.stationClass,
      isEndpoint: dm.isEndpoint,
      dailyDemandPax: adjTotal,
      existingSupplyPax: stSupplyTotal,
      unmetDemandPax: Math.max(0, adjTotal - stSupplyTotal),
      economyDemand: adjEco,
      executiveDemand: adjExec,
      luxuryDemand: adjLux,
    });
  }

  let dailyDemandPax = dailyEco + dailyExec + dailyLux;
  const existingDailySupplyPax = supplyEco + supplyExec + supplyLux;
  if (isOvercrowdedCorridor && dailyDemandPax <= existingDailySupplyPax) {
    const boosted = Math.round(existingDailySupplyPax * Math.max(1.25, peakObservedLoadPct / 82));
    const delta = boosted - dailyDemandPax;
    dailyEco += delta;
    dailyDemandPax = boosted;
  }
  const unmetDailyDemandPax = Math.max(0, dailyDemandPax - existingDailySupplyPax);
  const supplyCoveragePct =
    dailyDemandPax > 0 ? Math.round((existingDailySupplyPax / dailyDemandPax) * 100) : 0;

  let demandStatus: CorridorSupplyDemandAnalysis['demandStatus'] =
    supplyCoveragePct < 35
      ? 'deficit'
      : supplyCoveragePct < 75
        ? 'potential'
        : supplyCoveragePct <= 105
          ? 'balanced'
          : 'oversupply';

  // Hard consistency guard: an actively overcrowded corridor can NEVER be labeled 'oversupply' (Jenuh)!
  if (isOvercrowdedCorridor) {
    demandStatus = peakObservedLoadPct >= 102 ? 'deficit' : 'potential';
  }

  const demandStatusLabel = isOvercrowdedCorridor
    ? peakObservedLoadPct >= 102
      ? 'Overcrowding — Butuh Tambah Rangkaian!'
      : 'Padat — Tambah Rangkaian / Frekuensi'
    : demandStatus === 'deficit'
      ? 'Defisit Kursi (Peluang Tinggi)'
      : demandStatus === 'potential'
        ? 'Potensial (Demand > Suplai)'
        : demandStatus === 'balanced'
          ? 'Seimbang (Kompetitif)'
          : 'Jenuh (Oversupply)';

  const unmetEco = Math.max(0, dailyEco - supplyEco);
  const unmetExec = Math.max(0, dailyExec - supplyExec);
  const unmetLux = Math.max(0, dailyLux - supplyLux);

  const dominantClassLabel = isCommuterEval
    ? 'Komuter KRL (Duduk + Berdiri)'
    : unmetLux >= 180 && unmetLux / Math.max(1, unmetDailyDemandPax) >= 0.08
      ? 'Campuran Premium (Eko + Eksekutif + Luxury)'
      : unmetExec / Math.max(1, unmetDailyDemandPax) >= 0.28
        ? 'Eksekutif & Ekonomi Berimbang'
        : 'Dominan Ekonomi / Komuter';

  return {
    dailyDemandPax,
    existingDailySupplyPax,
    unmetDailyDemandPax,
    supplyCoveragePct,
    demandStatus,
    demandStatusLabel,
    dailyDemandByClass: { economy: dailyEco, executive: dailyExec, luxury: dailyLux },
    existingSupplyByClass: { economy: supplyEco, executive: supplyExec, luxury: supplyLux },
    unmetByClass: { economy: unmetEco, executive: unmetExec, luxury: unmetLux },
    dominantClassLabel,
    stationBreakdown,
    isOvercrowdedCorridor,
    peakObservedLoadPct,
    dailyVariationFactor: dayVarSummary.multiplier,
    dailyVariationLabel: dayVarSummary.note,
  };
}

/**
 * Evaluates how effective & efficient a player's custom route plan is before launching it.
 * Uses a dedicated KRL Commuter Feasibility model (headway, LAA/DDT, staggered work-departure windows,
 * transit hub connectivity, & official 4-depot KRL access) when `serviceType === 'commuter'`,
 * distinctly separated from KA Jarak Jauh (intercity) evaluation!
 */
export function evaluateCandidateRouteEfficiency(
  state: GameState,
  path: { stationIds: string[]; segmentIds: string[]; distanceKm: number },
  serviceType: ServiceType = 'passenger',
  stopStationIds?: string[]
): RouteEfficiencyAnalysis {
  let weightedSpeedSum = 0;
  let doubleTrackKm = 0;
  let electrifiedKm = 0;
  let singleTrackCount = 0;
  let mountainSegments = 0;
  let ddtSegmentCount = 0;

  for (const segId of path.segmentIds) {
    const seg = state.segments[segId];
    if (!seg) continue;
    const eff =
      seg.maxSpeedKmh * (seg.isDoubleTrack ? 1.0 : 0.86) * (seg.grade === 'mountain' ? 0.88 : 1.0);
    weightedSpeedSum += eff * seg.distanceKm;
    if (seg.isDoubleTrack) doubleTrackKm += seg.distanceKm;
    else singleTrackCount++;
    if (seg.isElectrified) electrifiedKm += seg.distanceKm;
    if (seg.grade === 'mountain') mountainSegments++;
    if (isDoubleDoubleTrackSegment(seg)) ddtSegmentCount++;
  }

  const totalDist = Math.max(1, path.distanceKm);
  const avgSpeedKmh = Math.round(weightedSpeedSum / totalDist);
  const doubleTrackPct = Math.round((doubleTrackKm / totalDist) * 100);
  const laaCoveragePct = Math.round((electrifiedKm / totalDist) * 100);

  let totalCorridorDemand = 0;
  for (const sid of path.stationIds) {
    totalCorridorDemand += state.stations[sid]?.dailyDemand ?? 8000;
  }
  const avgDemandPerStop = totalCorridorDemand / Math.max(1, path.stationIds.length);
  const supplyDemand = evaluateCorridorSupplyDemand(
    state,
    path.stationIds,
    stopStationIds,
    serviceType
  );
  const fmtPax = (n: number) => n.toLocaleString('id-ID');

  // === DEDICATED KRL COMMUTER LINE FEASIBILITY EVALUATION ===
  if (serviceType === 'commuter') {
    const krlAvgSpeed = Math.min(75, Math.max(42, Math.round(avgSpeedKmh * 0.78)));
    const interStops = Math.max(0, (stopStationIds?.length ?? path.stationIds.length) - 2);
    // KRL realistic dwell ~0.7 min/halt + fast EMU acceleration
    const krlOneWayMin = Math.max(
      14,
      Math.round((totalDist / krlAvgSpeed) * 60 + interStops * 0.75)
    );
    const roundTripMin = Math.max(36, krlOneWayMin * 2 + 16); // 8m turnaround per terminus

    // Target peak & off-peak headway based on corridor infrastructure (DDT / Double Track / Single Track) & commuter volume
    const isFullyElectrified = laaCoveragePct >= 100;
    const targetPeakHeadwayMin =
      singleTrackCount > 0
        ? Math.min(25, Math.max(15, 14 + singleTrackCount * 3))
        : ddtSegmentCount >= 2 || supplyDemand.dailyDemandPax >= 45_000
          ? 8
          : totalDist <= 30
            ? 10
            : 12;
    const targetOffPeakHeadwayMin = Math.min(30, Math.round(targetPeakHeadwayMin * 1.6));
    const recommendedPeakFleet = Math.max(
      1,
      Math.min(18, Math.ceil(roundTripMin / targetPeakHeadwayMin))
    );

    // Staggered commuter work-departure windows per station along the route
    const origSt = state.stations[path.stationIds[0]];
    const destSt = state.stations[path.stationIds[path.stationIds.length - 1]];
    const originWorkWindow = origSt
      ? getStationCommuterWorkWindow(origSt)
      : {
          zone: 'mid_ring' as const,
          zoneLabel: 'Sub-urban',
          morningStartHour: 5.25,
          morningEndHour: 7.75,
          eveningStartHour: 17.5,
          eveningEndHour: 20.25,
          recommendedFirstDepMin: 285,
          windowSummary: 'Berangkat kerja 05:15–07:45 · Pulang 17:30–20:15',
        };
    const destWorkWindow = destSt ? getStationCommuterWorkWindow(destSt) : originWorkWindow;

    const stationWorkWindows = path.stationIds
      .map((sid) => state.stations[sid])
      .filter((s): s is Station => Boolean(s))
      .map((s) => ({
        stationId: s.id,
        code: s.code,
        name: s.name,
        window: getStationCommuterWorkWindow(s),
      }));

    // Earliest commuter departure needed so outer satellite workers arrive CBD before 07:30!
    const earliestFirstDepMin = Math.min(
      originWorkWindow.recommendedFirstDepMin,
      destWorkWindow.recommendedFirstDepMin
    );
    const recommendedFirstDepartureHHMM = formatMinutesHHMM(earliestFirstDepMin);

    const cbdTransitHubCount = stationWorkWindows.filter((sw) => sw.window.zone === 'cbd').length;
    const allKrlHaltsOnPath = path.stationIds.filter((sid) => state.stations[sid]?.krlOnly);
    const activeStopSet = new Set(stopStationIds ?? path.stationIds);
    const servedKrlHalts = allKrlHaltsOnPath.filter((sid) => activeStopSet.has(sid)).length;
    const krlStopCoveragePct =
      allKrlHaltsOnPath.length > 0
        ? Math.round((servedKrlHalts / allKrlHaltsOnPath.length) * 100)
        : 100;

    const nearestKrlDepot =
      resolveEffectiveKrlDepotStation(state.stations, path.stationIds[0], true) ??
      resolveEffectiveKrlDepotStation(state.stations, path.stationIds[path.stationIds.length - 1], true);

    // KRL-specific feasibility score (0..100): LAA, double-track/DDT headway readiness, CBD-to-satellite commuter synergy, stop coverage & KRL depot access!
    let krlScore = 44;
    krlScore += isFullyElectrified ? 18 : -16;
    krlScore += Math.round((doubleTrackPct / 100) * 16);
    if (ddtSegmentCount >= 2) krlScore += 6;
    if (singleTrackCount > 0) krlScore -= Math.min(18, singleTrackCount * 7);
    // Commuter distance sweet spot: 12–85 km (penalize ultra-long intercity KRL > 110 km!)
    if (totalDist >= 10 && totalDist <= 85) krlScore += 10;
    else if (totalDist > 110) krlScore -= 14;
    // Satellite <-> CBD work-commute synergy bonus!
    if (
      cbdTransitHubCount >= 1 &&
      stationWorkWindows.some((sw) => sw.window.zone === 'mid_ring' || sw.window.zone === 'outer_satellite')
    ) {
      krlScore += 8;
    }
    if (krlStopCoveragePct >= 95) krlScore += 5;
    else if (krlStopCoveragePct < 70) krlScore -= 8;
    if (!nearestKrlDepot) krlScore -= 10;
    if (supplyDemand.isOvercrowdedCorridor || supplyDemand.demandStatus === 'deficit') krlScore += 7;
    else if (supplyDemand.demandStatus === 'oversupply') krlScore -= 10;
    krlScore = Math.max(25, Math.min(99, krlScore));

    const krlGrade: RouteEfficiencyAnalysis['grade'] =
      krlScore >= 86 ? 'A+' : krlScore >= 74 ? 'A' : krlScore >= 58 ? 'B' : 'C';

    const headwayVerdict =
      singleTrackCount > 0
        ? `Headway terbatas (${targetPeakHeadwayMin} mnt) karena ${singleTrackCount} petak jalur tunggal — rawan antre silang.`
        : ddtSegmentCount >= 2
          ? `Headway rapat ideal (${targetPeakHeadwayMin} mnt peak / ${targetOffPeakHeadwayMin} mnt off-peak) didukung jalur DDT bebas hambatan KAJJ!`
          : `Headway komuter optimal ${targetPeakHeadwayMin} mnt peak / ${targetOffPeakHeadwayMin} mnt off-peak (${recommendedPeakFleet} rangkaian).`;

    const workScheduleTip =
      originWorkWindow.zone === 'outer_satellite' || destWorkWindow.zone === 'outer_satellite'
        ? `Stasiun satelit jauh (${originWorkWindow.zone === 'outer_satellite' ? origSt?.name : destSt?.name}) memulai arus berangkat kerja 04:30–06:45 WIB — wajib mulai dinas KRL pertama ≤ ${recommendedFirstDepartureHHMM} agar pekerja tiba di CBD sebelum 08:00!`
        : originWorkWindow.zone === 'mid_ring' || destWorkWindow.zone === 'mid_ring'
          ? `Zona sub-urban puncak berangkat kerja 05:15–07:45 WIB (pulang 17:30–20:15 WIB) — jadwalkan KA pertama ≤ ${recommendedFirstDepartureHHMM} dengan frekuensi puncak tiap ${targetPeakHeadwayMin} menit.`
          : `Koridor pusat kota/ring dalam puncak berangkat 06:15–08:30 & pulang kantor 16:30–19:30 WIB — prioritaskan headway rapat di jam pulang kantor!`;

    const krlTag = !isFullyElectrified
      ? 'KRL Belum Ber-LAA (Pasang LAA Dulu)'
      : ddtSegmentCount >= 2
        ? 'KRL Komuter Padat · Koridor DDT'
        : totalDist > 100
          ? 'KRL Jarak Terlalu Jauh (Kurang Ideal)'
          : 'KRL Komuter Urban / Sub-urban';

    const krlTip = !isFullyElectrified
      ? `Koridor ini baru ${laaCoveragePct}% ber-LAA 1500V DC. Pasang LAA penuh terlebih dahulu sebelum meresmikan KRL.`
      : `${headwayVerdict} ${workScheduleTip}`;

    const krlIndicativeNet = Math.max(
      8_000_000,
      Math.round(totalDist * 2 * 480_000 * Math.min(1.5, avgDemandPerStop / 12_000))
    );

    return {
      grade: krlGrade,
      score: krlScore,
      avgSpeedKmh: krlAvgSpeed,
      oneWayMin: krlOneWayMin,
      doubleTrackPct,
      singleTrackCount,
      mountainSegments,
      totalCorridorDemand,
      recommendedTrainsetsFor2PP: recommendedPeakFleet,
      estimatedNetProfitPerPP: krlIndicativeNet,
      supplyDemand,
      corridorTag: krlTag,
      tip: krlTip,
      krlFeasibility: {
        laaCoveragePct,
        isFullyElectrified,
        ddtSegmentCount,
        roundTripMin,
        targetPeakHeadwayMin,
        targetOffPeakHeadwayMin,
        recommendedPeakFleet,
        recommendedFirstDepartureMin: earliestFirstDepMin,
        recommendedFirstDepartureHHMM,
        originWorkWindow,
        destWorkWindow,
        stationWorkWindows,
        cbdTransitHubCount,
        krlStopCoveragePct,
        nearestUnlockedKrlDepotCode: nearestKrlDepot?.code ?? null,
        nearestUnlockedKrlDepotName: nearestKrlDepot?.name ?? null,
        headwayVerdict,
        workScheduleTip,
      },
    };
  }

  // === INTERCITY (KA JARAK JAUH) FEASIBILITY EVALUATION ===
  // Hitungan yang sama dengan jadwal, supaya pratinjau tidak lebih cepat dari kenyataannya
  const draftRoute = {
    stationIds: path.stationIds,
    segmentIds: path.segmentIds,
    totalDistanceKm: path.distanceKm,
    stopStationIds,
    serviceType,
  } as Route;
  const oneWayMin = Math.max(
    30,
    Math.round(estimateRouteOneWayMinutes(draftRoute, state.stations, undefined, state.segments))
  );
  const fullCycleMin = oneWayMin * 2 + 50;
  const recommendedTrainsetsFor2PP = fullCycleMin > 720 ? 2 : 1;

  // Retained for backward compatibility with analytics/tests (UI focuses on Supply & Demand Pax)
  const indicativeRevPerPP = Math.round(
    (15_000 + 620 * totalDist) * 210 * 2 * Math.min(1.25, avgDemandPerStop / 15_000)
  );
  const indicativeOpexPerPP = Math.round(totalDist * 2 * (3.4 * state.fuel.marketPricePerLiter + 38_000));
  const estimatedNetProfitPerPP = Math.max(10_000_000, indicativeRevPerPP - indicativeOpexPerPP);

  // Efficiency score (0..100) rewarding unmet passenger demand, fast double-track speed, and clean corridor balance
  let score = 56;
  score += Math.min(16, Math.round((avgSpeedKmh - 65) * 0.38));
  score += Math.round((doubleTrackPct / 100) * 12);
  score += Math.min(16, Math.round((supplyDemand.unmetDailyDemandPax / 12_000) * 14));
  if (supplyDemand.isOvercrowdedCorridor) score += 6;
  else if (supplyDemand.demandStatus === 'oversupply') score -= 14;
  else if (supplyDemand.demandStatus === 'balanced') score -= 4;
  if (singleTrackCount >= 3) score -= 7;
  if (totalDist > 700) score -= 3;
  score = Math.max(35, Math.min(99, score));

  const grade: RouteEfficiencyAnalysis['grade'] =
    score >= 88 ? 'A+' : score >= 76 ? 'A' : score >= 62 ? 'B' : 'C';

  const corridorTag =
    totalDist >= 650
      ? 'Ekspres Trans-Jawa Jarak Jauh'
      : totalDist >= 280
        ? 'Antar-Kota Menengah'
        : 'Regional Antarkota Cepat';

  const tip = supplyDemand.isOvercrowdedCorridor
    ? `Koridor ini sedang mengalami OVERCROWDING (okupansi puncak ${supplyDemand.peakObservedLoadPct ?? 100}%)! Menambah rangkaian atau frekuensi sangat disarankan untuk mengurai kepadatan penumpang.`
    : supplyDemand.demandStatus === 'oversupply'
      ? `Koridor ini sudah jenuh (suplai ${fmtPax(supplyDemand.existingDailySupplyPax)} kursi/hr melebihi demand ${fmtPax(supplyDemand.dailyDemandPax)} pax/hr). Pertimbangkan jalur via lain atau bedakan kelas layanan.`
      : doubleTrackPct >= 85
        ? `Peluang ${fmtPax(supplyDemand.unmetDailyDemandPax)} pax/hari belum terlayani (${supplyDemand.dominantClassLabel}) di jalur ${doubleTrackPct}% Ganda — ideal untuk frekuensi tinggi!`
        : singleTrackCount >= 2
          ? `Tersedia celah ${fmtPax(supplyDemand.unmetDailyDemandPax)} pax/hari (${supplyDemand.dominantClassLabel}), namun melewati ${singleTrackCount} petak jalur tunggal — atur jeda GAPEKA agar minim persilangan.`
          : `Permintaan koridor ${fmtPax(supplyDemand.dailyDemandPax)} pax/hari (${fmtPax(supplyDemand.unmetDailyDemandPax)} belum terlayani) — cocok untuk ${recommendedTrainsetsFor2PP} rangkaian (${supplyDemand.dominantClassLabel}).`;

  return {
    grade,
    score,
    avgSpeedKmh,
    oneWayMin,
    doubleTrackPct,
    singleTrackCount,
    mountainSegments,
    totalCorridorDemand,
    recommendedTrainsetsFor2PP,
    estimatedNetProfitPerPP,
    supplyDemand,
    corridorTag,
    tip,
  };
}

export interface SegmentUnlockCheckItem {
  label: string;
  met: boolean;
}

export interface CorridorBundle {
  /** Representative segment ID (first locked segment or first segment in corridor) */
  id: string;
  fromCityId: string;
  toCityId: string;
  title: string;
  segmentIds: string[];
  /** Ordered station IDs from fromCityId to toCityId */
  stationIds: string[];
  /** Intermediate small stations unlocked together with this inter-city corridor */
  smallStationIds: string[];
  totalDistanceKm: number;
  totalUnlockCost: number;
  isDoubleTrackAll: boolean;
  isInactive: boolean;
  unlocked: boolean;
  unlockReq?: TrackSegment['unlockReq'];
}

export interface SegmentUnlockEvaluation {
  canUnlock: boolean;
  isConnected: boolean;
  reqsMet: boolean;
  hasCash: boolean;
  tierLabel: string;
  items: SegmentUnlockCheckItem[];
  corridor?: CorridorBundle;
}

/** Corridor graph; free connecting tracks open by themselves and must not cut a corridor in two. */
function buildStationAdjacency(state: GameState): Map<string, TrackSegment[]> {
  const adj = new Map<string, TrackSegment[]>();
  for (const seg of Object.values(state.segments)) {
    if (isConnectingTrack(seg)) continue;
    if (!adj.has(seg.fromId)) adj.set(seg.fromId, []);
    if (!adj.has(seg.toId)) adj.set(seg.toId, []);
    adj.get(seg.fromId)!.push(seg);
    adj.get(seg.toId)!.push(seg);
  }
  return adj;
}

function isCityAnchorStation(
  state: GameState,
  stationId: string,
  adj: Map<string, TrackSegment[]>
): boolean {
  const st = state.stations[stationId];
  if (!st) return true;
  if (st.stationClass === 'besar' || st.stationClass === 'menengah' || st.isMajorHub) return true;
  if (st.isHeritageInactive) return true;
  const degree = adj.get(stationId)?.length ?? 0;
  return degree !== 2;
}

/**
 * Groups consecutive small-station segments between two City Anchor stations
 * (besar/menengah/majorHub/junction/terminus) into a single Inter-City Corridor Bundle.
 * Unlocking ANY segment in this bundle unlocks the entire inter-city corridor + all small stations inside it!
 */
export function getCorridorBundleForSegment(
  state: GameState,
  segmentId: string,
  adjOverride?: Map<string, TrackSegment[]>
): CorridorBundle | null {
  const seed = state.segments[segmentId];
  if (!seed || isConnectingTrack(seed)) return null;
  const adj = adjOverride ?? buildStationAdjacency(state);

  const walkSide = (
    startNode: string,
    cameFromSegId: string
  ): { segs: TrackSegment[]; nodes: string[] } => {
    const segs: TrackSegment[] = [];
    const nodes: string[] = [startNode];
    let cur = startNode;
    let prevSegId = cameFromSegId;
    let guard = 0;

    while (!isCityAnchorStation(state, cur, adj) && guard < 40) {
      guard++;
      const inc = adj.get(cur) ?? [];
      const nextSeg = inc.find(
        (s) => s.id !== prevSegId && Boolean(s.isInactive) === Boolean(seed.isInactive)
      );
      if (!nextSeg) break;
      const nextNode = nextSeg.fromId === cur ? nextSeg.toId : nextSeg.fromId;
      segs.push(nextSeg);
      nodes.push(nextNode);
      prevSegId = nextSeg.id;
      cur = nextNode;
    }
    return { segs, nodes };
  };

  const left = walkSide(seed.fromId, seed.id);
  const right = walkSide(seed.toId, seed.id);

  const orderedSegs = [...left.segs.reverse(), seed, ...right.segs];
  const orderedNodes = [...left.nodes.reverse(), ...right.nodes];

  const fromCityId = orderedNodes[0];
  const toCityId = orderedNodes[orderedNodes.length - 1];
  const fromCity = state.stations[fromCityId];
  const toCity = state.stations[toCityId];
  const smallStationIds = orderedNodes.slice(1, -1);

  const lockedSegs = orderedSegs.filter((s) => !s.unlocked);
  const totalDistanceKm = orderedSegs.reduce((acc, s) => acc + s.distanceKm, 0);
  const costSegments = lockedSegs.length ? lockedSegs : orderedSegs;
  const totalUnlockCost = getInfrastructureProjectCost(
    state,
    'corridor',
    costSegments.reduce((acc, segment) => acc + segment.unlockCost * CORRIDOR_UNLOCK_COST_MULT, 0)
  );

  const unlockReq = orderedSegs.find((s) => s.unlockReq)?.unlockReq;
  const representativeId = lockedSegs[0]?.id ?? orderedSegs[0].id;

  return {
    id: representativeId,
    fromCityId,
    toCityId,
    title: `${fromCity?.name ?? fromCityId} – ${toCity?.name ?? toCityId}`,
    segmentIds: orderedSegs.map((s) => s.id),
    stationIds: orderedNodes,
    smallStationIds,
    totalDistanceKm,
    totalUnlockCost,
    isDoubleTrackAll: orderedSegs.every((s) => s.isDoubleTrack),
    isInactive: orderedSegs.some((s) => s.isInactive),
    unlocked: lockedSegs.length === 0,
    unlockReq,
  };
}

/** Lists all deduplicated Inter-City Corridors across Pulau Jawa */
export function getInterCityCorridorBundles(state: GameState): CorridorBundle[] {
  const adj = buildStationAdjacency(state);
  const visitedSegs = new Set<string>();
  const bundles: CorridorBundle[] = [];

  for (const seg of Object.values(state.segments)) {
    if (visitedSegs.has(seg.id)) continue;
    const bundle = getCorridorBundleForSegment(state, seg.id, adj);
    if (!bundle) continue;
    for (const sid of bundle.segmentIds) visitedSegs.add(sid);
    bundles.push(bundle);
  }
  return bundles;
}

/** Rel yang menjadi bagian lingkar komuter, bukan lintasan kereta jarak jauh lewat Jakarta */
function isCommuterRingSegment(state: GameState, segmentId: string): boolean {
  const seg = state.segments[segmentId];
  // Peta memecah sebagian petak di wesel; pecahannya mengikuti aturan petak asalnya
  const originId = seg?.replacesSegmentId ?? segmentId;
  if (JABODETABEK_RING_SEGMENT_IDS.has(originId)) return true;
  if (JABODETABEK_MAINLINE_PASSTHROUGH_SEGMENTS.includes(originId)) return false;
  return Boolean(
    seg &&
      (JABODETABEK_RING_LOCKED_STATION_IDS.has(seg.fromId) || JABODETABEK_RING_LOCKED_STATION_IDS.has(seg.toId))
  );
}

/** Syarat koridor ke-2 dan seterusnya; koridor pertama dibeli lewat paket perdana */
function getCorridorOrderChecks(state: GameState, campaign: CampaignState): SegmentUnlockCheckItem[] {
  if (!campaign.starterPackage) {
    return [{ label: 'Beli koridor pertama dari stasiun awalmu dulu', met: false }];
  }
  const rule = getCorridorOrderRule(campaign.corridorsBought);
  const running = Object.values(state.trainsets).filter((t) => t.routeId !== null).length;
  const items: SegmentUnlockCheckItem[] = [
    {
      label: `${Math.min(running, rule.minRunningTrains)} dari ${rule.minRunningTrains} kereta beroperasi`,
      met: running >= rule.minRunningTrains,
    },
  ];
  if (rule.minTrips) {
    items.push({
      label: `${Math.min(state.totalTripsCompleted, rule.minTrips)} dari ${rule.minTrips} trip tuntas`,
      met: state.totalTripsCompleted >= rule.minTrips,
    });
  }
  if (rule.minOtpPercent) {
    items.push({
      label: `OTP minimal ${rule.minOtpPercent}%, sekarang ${Math.round(state.otpPercent)}%`,
      met: state.otpPercent >= rule.minOtpPercent,
    });
  }
  return items;
}

/** Checks connectivity, operational licensing requirements, and cash for unlocking an inter-city corridor */
export function evaluateSegmentUnlock(
  state: GameState,
  segmentId: string
): SegmentUnlockEvaluation {
  const seg = state.segments[segmentId];
  if (!seg) {
    return {
      canUnlock: false,
      isConnected: false,
      reqsMet: false,
      hasCash: false,
      tierLabel: 'Tidak Dikenal',
      items: [],
    };
  }

  const corridor = getCorridorBundleForSegment(state, segmentId);
  const checkStationIds = corridor ? corridor.stationIds : [seg.fromId, seg.toId];
  const campaign = state.company.homeStationId ? state.campaign : undefined;
  const isConnected =
    checkStationIds.some((sid) => Boolean(state.stations[sid]?.unlocked)) ||
    // Rel sudah sampai ke stasiun lingkar yang hanya boleh dilewati, misalnya Manggarai
    (Boolean(campaign) &&
      Object.values(state.segments).some(
        (s) => s.unlocked && (checkStationIds.includes(s.fromId) || checkStationIds.includes(s.toId))
      ));
  // Game baru memakai syarat menurut urutan pembelian, bukan syarat per wilayah
  const req = campaign ? undefined : corridor?.unlockReq ?? seg.unlockReq;
  const unlockCost =
    corridor?.totalUnlockCost ??
    getInfrastructureProjectCost(state, 'corridor', seg.unlockCost * CORRIDOR_UNLOCK_COST_MULT);
  const alreadyUnlocked = corridor ? corridor.unlocked : seg.unlocked;

  const items: SegmentUnlockCheckItem[] = [
    {
      label: 'Terhubung stasiun kota terbuka',
      met: isConnected,
    },
  ];

  const ownedTrains = Object.keys(state.trainsets).length;
  const configuredRoutes = Object.values(state.routes).filter((r) => r.schedule?.configured).length;

  const isJabodetabekRingCorridor = campaign
    ? (corridor?.segmentIds ?? [segmentId]).some((sid) => isCommuterRingSegment(state, sid))
    : [segmentId, ...(corridor?.segmentIds ?? [])].some((sid) =>
        JABODETABEK_RING_SEGMENT_IDS.has(state.segments[sid]?.replacesSegmentId ?? sid)
      ) || checkStationIds.some((sid) => JABODETABEK_RING_LOCKED_STATION_IDS.has(sid));
  if (isJabodetabekRingCorridor && !isExpansionUnlocked(state, 'commuter_electrification')) {
    items.push({
      label: 'Ekspansi Lingkar Jabodetabek & Elektrifikasi (Buka di Menu R&D)',
      met: false,
    });
  }
  if (campaign && state.company.gameMode !== 'sandbox') {
    items.push(...getCorridorOrderChecks(state, campaign));
  }

  if (req?.minTrainsets) {
    items.push({
      label: `Min. ${req.minTrainsets} Armada (${ownedTrains}/${req.minTrainsets})`,
      met: ownedTrains >= req.minTrainsets,
    });
  }
  if (req?.minConfiguredRoutes) {
    items.push({
      label: `Min. ${req.minConfiguredRoutes} GAPEKA Disahkan (${configuredRoutes}/${req.minConfiguredRoutes})`,
      met: configuredRoutes >= req.minConfiguredRoutes,
    });
  }
  if (req?.minTripsCompleted) {
    items.push({
      label: `Min. ${req.minTripsCompleted} Trip Tuntas (${state.totalTripsCompleted}/${req.minTripsCompleted})`,
      met: state.totalTripsCompleted >= req.minTripsCompleted,
    });
  }
  if (req?.minOtpPercent) {
    items.push({
      label: `OTP ≥ ${req.minOtpPercent}% (Saat ini ${Math.round(state.otpPercent)}%)`,
      met: state.otpPercent >= req.minOtpPercent,
    });
  }

  const reqsMet = items.every((i) => i.met);
  const hasCash = state.cash >= unlockCost;

  return {
    canUnlock: !alreadyUnlocked && isConnected && reqsMet && hasCash,
    isConnected,
    reqsMet,
    hasCash,
    tierLabel: req?.tierLabel ?? (seg.isInactive ? 'Reaktivasi Heritage' : 'Koridor Antar-Kota'),
    items,
    corridor: corridor ?? undefined,
  };
}

export function getTrainGeoPosition(
  state: GameState,
  train: Trainset
): { lat: number; lng: number; angleRad: number } {
  if (train.activeShuntRun && train.activeShuntRun.pathStationIds.length >= 2) {
    const sh = train.activeShuntRun;
    const idx = Math.max(0, Math.min(sh.pathStationIds.length - 2, sh.currentPathIndex));
    const a = state.stations[sh.pathStationIds[idx]];
    const b = state.stations[sh.pathStationIds[idx + 1]];
    if (a && b) {
      const t = Math.max(0, Math.min(1, sh.segmentProgress));
      return {
        lat: a.lat + (b.lat - a.lat) * t,
        lng: a.lng + (b.lng - a.lng) * t,
        angleRad: Math.atan2(-(b.lat - a.lat), b.lng - a.lng),
      };
    }
  }
  if (
    train.stablingLocation === 'depot' &&
    train.stablingDepotStationId &&
    state.stations[train.stablingDepotStationId]
  ) {
    const depSt = state.stations[train.stablingDepotStationId];
    return { lat: depSt.lat, lng: depSt.lng, angleRad: 0 };
  }
  if (
    train.status !== 'running' &&
    train.stablingLocation === 'station_platform' &&
    train.stagingStationId &&
    state.stations[train.stagingStationId]
  ) {
    const stageSt = state.stations[train.stagingStationId];
    return { lat: stageSt.lat, lng: stageSt.lng, angleRad: 0 };
  }
  if (!train.routeId || !state.routes[train.routeId]) {
    const st = state.stations[train.lastStationId] ?? Object.values(state.stations)[0];
    return { lat: st.lat, lng: st.lng, angleRad: 0 };
  }
  const route = state.routes[train.routeId];
  const segId = route.segmentIds[train.currentSegmentIndex];
  const seg = state.segments[segId];
  if (!seg) {
    const st = state.stations[train.lastStationId] ?? Object.values(state.stations)[0];
    return { lat: st.lat, lng: st.lng, angleRad: 0 };
  }

  const fromStId = route.stationIds[train.currentSegmentIndex];
  const toStId = route.stationIds[train.currentSegmentIndex + 1];
  const a = state.stations[fromStId];
  const b = state.stations[toStId];
  if (!a || !b) return { lat: -7.0, lng: 109.0, angleRad: 0 };

  const start = train.direction === 1 ? a : b;
  const end = train.direction === 1 ? b : a;
  const t = Math.max(0, Math.min(1, train.segmentProgress));
  const lat = start.lat + (end.lat - start.lat) * t;
  const lng = start.lng + (end.lng - start.lng) * t;
  const angleRad = Math.atan2(-(end.lat - start.lat), end.lng - start.lng);
  return { lat, lng, angleRad };
}

/**
 * Unified station track allocation policy supporting:
/**
 * Unified station track policy resolver:
 * 1) DDT 4-track small stations (`KLD, BUA, KLDB, CUK, KRJ`): North KAJJ (`I, II`, no platform) vs South KRL (`III, IV`, 1 center island platform).
 * 2) Bekasi – Cikarang 4-track Double-Track small stations (`BKST, TB, CIT, MTM`): `II, III` straight mainlines, `I, IV` overtaking side loops (KRL yields onto `I/IV` when overtaken by KAJJ!).
 * 3) Bekasi (`BKS`, 8 tracks): `I–IV` North KAJJ (`II–III` LS straight), `V–VI` KRL arah Jatinegara, `VII–VIII` KRL arah Cikarang.
 * 4) Cikarang (`CKR`, 8 tracks): `I–IV` North KAJJ (`II–III` LS straight), `V–VIII` South KRL.
 * 5) Jakarta Kota (`JAKK`, 12 tracks): `IV–V` Pasar Senen, `VIII–IX` Kampung Bandan, `XI–XII` Manggarai.
 * 6) Standard single/double-track stations with strict one-way double-track discipline.
 */
/**
 * Walks ahead along a route skipping pure junction wesel nodes (`isJunctionNode: true`)
 * to return the first real station ID after `stationId` (e.g. `BKST` beyond `JNC_BKST_BKS_254`).
 */
function findNextRealStationId(
  state: Pick<GameState, 'stations'>,
  route: Pick<Route, 'stationIds'> | undefined,
  fromStationId: string,
  immediateNextId: string | undefined,
  direction: 1 | -1
): string | undefined {
  if (!immediateNextId) return undefined;
  if (!state.stations[immediateNextId]?.isJunctionNode) return immediateNextId;
  if (!route || route.stationIds.length < 2) return immediateNextId;
  // Locate the pair (fromStationId -> immediateNextId) in route.stationIds matching direction
  for (let i = 0; i < route.stationIds.length; i++) {
    const nextIdx = i + direction;
    if (
      route.stationIds[i] === fromStationId &&
      nextIdx >= 0 &&
      nextIdx < route.stationIds.length &&
      route.stationIds[nextIdx] === immediateNextId
    ) {
      let cursor = nextIdx;
      while (cursor >= 0 && cursor < route.stationIds.length) {
        const cand = route.stationIds[cursor];
        if (!state.stations[cand]?.isJunctionNode) return cand;
        cursor += direction;
      }
      break;
    }
  }
  return immediateNextId;
}

interface StationPlatformPolicy {
  preferredOrder: number[];
  forbiddenTracks?: ReadonlySet<number>;
  isStrictUserPolicy?: boolean;
  /** Part of `forbiddenTracks` that stays closed even when a full station spills over to other tracks */
  offLimitsTracks?: ReadonlySet<number>;
}

/** Takes stabling tracks, and tracks without a platform where one is needed, out of a policy. */
function withTracksOffLimits(
  policy: StationPlatformPolicy,
  offLimitsTracks: ReadonlySet<number>
): StationPlatformPolicy {
  if (offLimitsTracks.size === 0) return policy;
  const preferredOrder = policy.preferredOrder.filter((t) => !offLimitsTracks.has(t));
  // A player rule that names nothing but such tracks still wins
  if (preferredOrder.length === 0) return policy;
  return {
    ...policy,
    preferredOrder,
    forbiddenTracks: new Set([...(policy.forbiddenTracks ?? []), ...offLimitsTracks]),
    offLimitsTracks,
  };
}

/**
 * Track policy for one train at one station. A train that neither stops nor yields stays on the track
 * lying straight between its entry and exit rails; every other train follows the station policy.
 * Explicit player rules always limit the choice: a passing train takes the straightest track they allow.
 * Stabling tracks are never offered, and a stopping passenger train only gets tracks with a platform.
 */
export function resolveStationPlatformPolicy(
  state: Pick<GameState, 'stations' | 'segments' | 'routes'>,
  st: Station,
  train: Pick<Trainset, 'locoSpecId'>,
  route: (Pick<Route, 'serviceType' | 'stationIds'> & Partial<Pick<Route, 'segmentIds'>>) | undefined,
  travelAxisSign: 1 | -1,
  corridorSegId: string | undefined,
  isStopping: boolean,
  mustDivert: boolean,
  isTerminus: boolean,
  nextStationId?: string,
  incomingSegId?: string,
  nextRealStationId?: string
): StationPlatformPolicy {
  const { userForbiddenTracks, ...basePolicy } = resolveBaseStationPlatformPolicy(
    state,
    st,
    train,
    route,
    travelAxisSign,
    corridorSegId,
    isStopping,
    mustDivert,
    isTerminus,
    nextStationId,
    incomingSegId,
    nextRealStationId
  );
  const policy = withTracksOffLimits(
    basePolicy,
    getTracksOffLimits(st.id, isStopping && !isFreightRoute(route))
  );
  if (isStopping || mustDivert || isTerminus || !incomingSegId || !corridorSegId) return policy;

  const zoneForbidden = policy.isStrictUserPolicy
    ? undefined
    : getStationHardForbiddenTracks(st, train, route, corridorSegId);
  const straight = resolveStraightThroughTrack(state, {
    stationId: st.id,
    incomingSegId,
    outgoingSegId: corridorSegId,
    isKrl: isTrainKrlCorridorUser(train, route),
    route: route?.segmentIds ? { segmentIds: route.segmentIds, serviceType: route.serviceType } : null,
    allowedTracks: policy.isStrictUserPolicy ? policy.preferredOrder : undefined,
    forbiddenTracks: new Set([...(userForbiddenTracks ?? []), ...(zoneForbidden ?? [])]),
    tieBreakOrder: policy.preferredOrder,
  });
  if (straight === null) return policy;
  const stillForbidden = new Set(policy.forbiddenTracks ?? []);
  stillForbidden.delete(straight);
  return {
    ...policy,
    preferredOrder: [straight, ...policy.preferredOrder.filter((t) => t !== straight)],
    forbiddenTracks: stillForbidden.size > 0 ? stillForbidden : undefined,
  };
}

function resolveBaseStationPlatformPolicy(
  state: Pick<GameState, 'stations' | 'segments' | 'routes'>,
  st: Station,
  train: Pick<Trainset, 'locoSpecId'>,
  route: Pick<Route, 'serviceType' | 'stationIds'> | undefined,
  travelAxisSign: 1 | -1,
  corridorSegId: string | undefined,
  isStopping: boolean,
  mustDivert: boolean,
  isTerminus: boolean,
  nextStationId?: string,
  incomingSegId?: string,
  nextRealStationId?: string
): StationPlatformPolicy & { userForbiddenTracks?: ReadonlySet<number> } {
  const isDoubleSt = isDoubleTrackStation(state, st.id);
  const totalPlats = getStationPlatformCount(st);
  const trainIsKrl = isTrainKrlCorridorUser(train, route);

  const resolvedRealNext =
    nextRealStationId ??
    (nextStationId && state.stations[nextStationId]?.isJunctionNode && route
      ? findNextRealStationId(state, route, st.id, nextStationId, 1) !== nextStationId
        ? findNextRealStationId(state, route, st.id, nextStationId, 1)
        : findNextRealStationId(state, route, st.id, nextStationId, -1)
      : nextStationId);

  // Layer 3 Track Editor Policy: custom emplasemen track routing rules & per-track allowedServices
  // User-configured targeted policies take strict top priority over built-in station routing!
  const serviceCategory = toTrainServiceCategory(
    route?.serviceType ?? (trainIsKrl ? 'commuter' : 'passenger')
  );
  const customRouting = evaluateStationTrackRoutingPolicy({
    stationId: st.id,
    serviceCategory,
    corridorSegId,
    incomingSegId,
    outgoingSegId: corridorSegId,
    nextStationId,
    nextRealStationId: resolvedRealNext,
    segments: state.segments,
    travelAxisSign,
    isStopping,
    totalPlatforms: getStationTrackCount(st),
  });
  if (customRouting?.isStrictUserPolicy && !customRouting.isForbidOnly) {
    return { ...customRouting, userForbiddenTracks: customRouting.forbiddenTracks };
  }

  // A rule that only forbids or filters tracks says nothing about order, so the station's own directional
  // order comes first and the remaining allowed tracks follow. Other hints put the player's tracks first.
  const mergeWithSoftUserHint = (
    base: StationPlatformPolicy
  ): StationPlatformPolicy & { userForbiddenTracks?: ReadonlySet<number> } => {
    if (!customRouting) return base;
    const isStrictUserPolicy = customRouting.isStrictUserPolicy;
    const forbidden = new Set<number>([
      ...(base.forbiddenTracks ?? []),
      ...(customRouting.forbiddenTracks ?? []),
    ]);
    const order = customRouting.hasExplicitOrder
      ? [...customRouting.preferredOrder, ...base.preferredOrder]
      : [...base.preferredOrder, ...customRouting.preferredOrder];
    const combined = [...new Set(order)].filter((t) => !forbidden.has(t));
    if (combined.length === 0 && isStrictUserPolicy) {
      return { ...customRouting, userForbiddenTracks: customRouting.forbiddenTracks };
    }
    return {
      preferredOrder: combined.length > 0 ? combined : base.preferredOrder,
      forbiddenTracks: forbidden.size > 0 ? forbidden : undefined,
      isStrictUserPolicy,
      userForbiddenTracks: customRouting.forbiddenTracks,
    };
  };

  if (DDT_SMALL_STATION_IDS.has(st.id)) {
    return mergeWithSoftUserHint(
      getDdtSmallStationPreferredOrder(travelAxisSign, trainIsKrl, isStopping, mustDivert)
    );
  }

  if (BKS_CKR_SMALL_STATION_IDS.has(st.id)) {
    return mergeWithSoftUserHint(
      getBekasiCikarangSmallStationPreferredOrder(travelAxisSign, trainIsKrl, mustDivert)
    );
  }

  if (st.id === 'BKS') {
    const inferredNext =
      resolvedRealNext ??
      nextStationId ??
      (() => {
        if (!corridorSegId) return undefined;
        const seg = state.segments[corridorSegId];
        if (!seg) return undefined;
        if (seg.fromId === 'BKS') return seg.toId;
        if (seg.toId === 'BKS') return seg.fromId;
        return undefined;
      })();
    return mergeWithSoftUserHint(
      getBekasiStationPreferredOrder(
        travelAxisSign,
        trainIsKrl,
        isStopping,
        mustDivert,
        inferredNext,
        route?.stationIds
      )
    );
  }

  if (st.id === 'CKR') {
    return mergeWithSoftUserHint(
      getCikarangStationPreferredOrder(travelAxisSign, trainIsKrl, isStopping, mustDivert)
    );
  }

  if (st.id === 'JNG') {
    return mergeWithSoftUserHint(
      getJatinegaraPreferredOrder(
        travelAxisSign,
        trainIsKrl,
        mustDivert,
        route?.stationIds,
        corridorSegId
      )
    );
  }

  if (st.id === 'MRI') {
    const isGambirKajj =
      !trainIsKrl &&
      Boolean(route?.stationIds?.includes('GMR')) &&
      (corridorSegId === 'SEG_CKI_MRI' || Boolean(route?.stationIds?.includes('JNG')));
    const isUpper =
      !isGambirKajj &&
      (corridorSegId === 'SEG_CKI_MRI' ||
        (corridorSegId === 'SEG_MRI_TEB' &&
          !Boolean(route?.stationIds?.includes('SUD') || route?.stationIds?.includes('THB'))));
    return mergeWithSoftUserHint(
      getManggaraiStationPreferredOrder(
        isUpper,
        travelAxisSign,
        corridorSegId,
        route?.stationIds,
        nextStationId,
        mustDivert
      )
    );
  }

  if (st.id === 'KPB') {
    const isUpper = corridorSegId === 'SEG_JAKK_KPB' || corridorSegId === 'SEG_KPB_AC';
    return mergeWithSoftUserHint(
      getKampungBandanPreferredOrder(isUpper, travelAxisSign, mustDivert)
    );
  }

  if (st.id === 'THB') {
    return mergeWithSoftUserHint(
      getTanahAbangPreferredOrder(travelAxisSign, corridorSegId, route?.stationIds, mustDivert)
    );
  }

  if (st.id === 'DU') {
    return mergeWithSoftUserHint(
      getDuriPreferredOrder(travelAxisSign, corridorSegId, route?.stationIds, mustDivert)
    );
  }

  if (st.id === 'JAKK') {
    const jakkForb = getJakartaKotaCorridorForbiddenTracks(corridorSegId, route?.stationIds);
    return mergeWithSoftUserHint({
      preferredOrder: getJakartaKotaCorridorPreferredOrder(
        corridorSegId,
        route?.stationIds,
        !mustDivert
      ),
      forbiddenTracks: jakkForb.size > 0 ? jakkForb : undefined,
    });
  }

  const mapping = getStationMainlineMapping(totalPlats, isDoubleSt, st.id);
  const allowOpp = isTerminus && mapping.sideTracks.length === 0;
  const opp =
    isDoubleSt && !allowOpp
      ? getOpposingMainlineTrack(totalPlats, true, travelAxisSign, st.id)
      : null;
  return mergeWithSoftUserHint({
    preferredOrder: getPreferredPlatformOrder(
      totalPlats,
      isDoubleSt,
      travelAxisSign,
      !mustDivert,
      allowOpp,
      st.id
    ),
    forbiddenTracks: opp !== null ? new Set<number>([opp]) : undefined,
  });
}

/**
 * Physical hard-incompatibility tracks that a train must NEVER use even during overflow:
 * - DDT 4-track halts (`KLD..KRJ`): KRL must never enter North KAJJ non-platform tracks (I–II); KAJJ stays off South KRL (III–IV).
 * - Bekasi (`BKS`) & Cikarang (`CKR`) 8-track hubs: KAJJ stays in North zone (I–IV), KRL stays in South zone (V–VIII).
 */
function getStationHardForbiddenTracks(
  st: Station,
  train: Pick<Trainset, 'locoSpecId'>,
  route: Pick<Route, 'serviceType' | 'stationIds'> | undefined,
  corridorSegId?: string
): ReadonlySet<number> {
  if (st.id === 'JAKK') {
    return getJakartaKotaCorridorForbiddenTracks(corridorSegId, route?.stationIds);
  }
  return getServiceZoneForbiddenTracks(st.id, isTrainKrlCorridorUser(train, route));
}

/** A wait longer than this is spent on a stabling track, so the platforms stay free for boarding. */
const STABLING_MIN_WAIT_SEC = DEPOT_TO_STATION_LEAD_SEC + 900;
/** Boarding time for a trainset that only got a platform after its departure time. */
const LATE_BOARDING_SEC = 120;

/** Free stabling track for an idle trainset, or null when the station has none that it may use. */
function findFreeStablingTrack(
  st: Station,
  trainsets: Record<string, Trainset>,
  train: Trainset,
  route: Pick<Route, 'serviceType' | 'stationIds'> | undefined,
  corridorSegId: string | undefined,
  reservedTracks?: ReadonlySet<number>
): number | null {
  const stablingTracks = getStationStablingTracks(st.id);
  if (stablingTracks.length === 0) return null;
  const service = toTrainServiceCategory(
    route?.serviceType ?? (isElectricEmuTrain(train) ? 'commuter' : 'passenger')
  );
  const total = getStationTrackCount(st);
  const zoneForbidden = getStationHardForbiddenTracks(st, train, route, corridorSegId);
  const occ = getStationPlatformOccupancy(trainsets, st.id, train.id);
  return (
    stablingTracks.find(
      (t) =>
        t <= total &&
        !occ.has(t) &&
        !reservedTracks?.has(t) &&
        !zoneForbidden.has(t) &&
        isTrackOpenToService(st.id, t, service)
    ) ?? null
  );
}

/**
 * Checks whether an opposing-direction live train is currently approaching `stationId`
 * past `minProgress`, so PPKA knows whether cross-track admission onto the opposing mainline is safe.
 */
function hasOpposingTrainApproachingStation(
  state: Pick<GameState, 'stations' | 'segments' | 'routes'>,
  trainsets: Record<string, Trainset>,
  stationId: string,
  selfTrainId: string,
  selfAxisSign: 1 | -1,
  minProgress = 0.45
): boolean {
  for (const other of Object.values(trainsets)) {
    if (other.id === selfTrainId || !other.routeId) continue;
    if (other.status !== 'running' && other.status !== 'waiting_signal') continue;
    const oRoute = state.routes[other.routeId];
    if (!oRoute) continue;
    const segId = oRoute.segmentIds[other.currentSegmentIndex];
    if (!segId) continue;
    const fromStId =
      other.direction === 1
        ? oRoute.stationIds[other.currentSegmentIndex]
        : oRoute.stationIds[other.currentSegmentIndex + 1];
    const toStId =
      other.direction === 1
        ? oRoute.stationIds[other.currentSegmentIndex + 1]
        : oRoute.stationIds[other.currentSegmentIndex];
    if (toStId !== stationId || !fromStId) continue;
    const prog =
      other.status === 'waiting_signal' && typeof other.signalStopProgress === 'number'
        ? other.signalStopProgress
        : other.segmentProgress;
    if (prog < minProgress) continue;
    const oAxis = resolveApproachAxisSign(state, fromStId, toStId, other.direction);
    if (oAxis !== selfAxisSign) return true;
  }
  return false;
}

/**
 * Finds the nearest unlocked nearby station (within `maxDistanceKm`, default 12 km / <= 6 hops)
 * with an available legal platform track so a train departing within <= 2 hours does NOT shunt to Depo
 * when its own departure station's platforms are temporarily full.
 * Never clogs 1–2 track passing halts or DDT small stations, and leaves through-traffic tracks open!
 */
export function findNearbyStagingStationPlatform(
  state: Pick<GameState, 'stations' | 'segments' | 'routes'>,
  trainsets: Record<string, Trainset>,
  originStationId: string,
  train: Trainset,
  route: Pick<Route, 'serviceType' | 'stationIds'> | undefined,
  reservedByStation?: Map<string, Set<number>>,
  maxDistanceKm = MAX_NEARBY_STAGING_DISTANCE_KM
): {
  station: Station;
  track: number;
  distanceKm: number;
  path: { stationIds: string[]; segmentIds: string[]; distanceKm: number };
} | null {
  if (!state.stations[originStationId]) return null;
  const adj = getUnlockedAdjacency(state.segments);
  const trainIsKrl = isTrainKrlCorridorUser(train, route);
  const serviceCat = toTrainServiceCategory(
    route?.serviceType ?? (trainIsKrl ? 'commuter' : 'passenger')
  );
  const maxHops = 6;

  const dist = new Map<string, number>([[originStationId, 0]]);
  const hops = new Map<string, number>([[originStationId, 0]]);
  const prev = new Map<string, { id: string; segId: string }>();
  const visited = new Set<string>();
  const frontier: string[] = [originStationId];

  while (frontier.length > 0) {
    let bestIdx = 0;
    let bestDist = dist.get(frontier[0]) ?? Infinity;
    for (let i = 1; i < frontier.length; i++) {
      const d = dist.get(frontier[i]) ?? Infinity;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const currId = frontier.splice(bestIdx, 1)[0];
    if (visited.has(currId)) continue;
    visited.add(currId);
    const currDist = dist.get(currId) ?? Infinity;
    const currHops = hops.get(currId) ?? 0;
    if (currHops >= maxHops) continue;

    const edges = adj.get(currId);
    if (!edges) continue;
    for (const edge of edges) {
      const seg = state.segments[edge.segId];
      if (!seg || !seg.unlocked) continue;
      if (trainIsKrl && !seg.isElectrified) continue;
      if (!canServiceTraverseSegment(seg, serviceCat, currId)) continue;
      const nextSt = state.stations[edge.next];
      if (!nextSt || !canServicePassStation(nextSt, serviceCat)) continue;
      const nextDist = currDist + Math.max(0.2, edge.dist);
      if (nextDist > maxDistanceKm) continue;
      const prevDist = dist.get(edge.next);
      if (prevDist === undefined || nextDist < prevDist) {
        dist.set(edge.next, nextDist);
        hops.set(edge.next, currHops + 1);
        prev.set(edge.next, { id: currId, segId: edge.segId });
        if (!visited.has(edge.next)) frontier.push(edge.next);
      }
    }
  }

  const candidates = Array.from(dist.entries())
    .filter(([stId]) => stId !== originStationId)
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));

  for (const [candId, distanceKm] of candidates) {
    const cand = state.stations[candId];
    if (!cand || !cand.unlocked || cand.isJunctionNode || cand.isDepotOnly) continue;
    if (DDT_SMALL_STATION_IDS.has(cand.id)) continue;
    const totalPlats = getStationPlatformCount(cand);
    if (totalPlats < 3) continue;

    const prevEdge = prev.get(candId);
    if (!prevEdge) continue;
    const axisSign = resolveApproachAxisSign(state, prevEdge.id, candId, 1);
    const isDoubleCand = isDoubleTrackStation(state, candId);
    const pol = resolveStationPlatformPolicy(
      state,
      cand,
      train,
      route,
      axisSign,
      prevEdge.segId,
      true,
      true,
      true,
      undefined,
      prevEdge.segId
    );
    const hardForb = pol.isStrictUserPolicy
      ? new Set<number>()
      : getStationHardForbiddenTracks(cand, train, route, prevEdge.segId);
    const occ = getStationPlatformOccupancy(trainsets, candId, train.id);
    const res = reservedByStation?.get(candId);

    const legalTracks: number[] = [];
    for (let t = 1; t <= totalPlats; t++) {
      if (hardForb.has(t) || pol.forbiddenTracks?.has(t)) continue;
      legalTracks.push(t);
    }
    const stablingTrack = findFreeStablingTrack(cand, trainsets, train, route, prevEdge.segId, res);
    if (legalTracks.length < 2 && stablingTrack === null) continue;

    const freeSet = new Set<number>(
      legalTracks.filter((t) => !occ.has(t) && !(res && res.has(t)))
    );
    if (freeSet.size === 0 && stablingTrack === null) continue;

    const orderedCandidates = [
      ...pol.preferredOrder.filter((t) => freeSet.has(t)),
      ...legalTracks.filter((t) => freeSet.has(t) && !pol.preferredOrder.includes(t)),
    ];

    const divergingPick = orderedCandidates.find((t) =>
      isPlatformTrackDiverging(t, isDoubleCand, totalPlats, cand.id)
    );
    // Only use a straight mainline track for nearby staging if at least 2 legal tracks are free
    // so through-traffic always retains an open track!
    const chosenTrack =
      stablingTrack ??
      divergingPick ?? (freeSet.size >= 2 ? orderedCandidates[0] : undefined);
    if (chosenTrack === undefined) continue;

    // Reconstruct path originStationId -> candId
    const stationIds: string[] = [candId];
    const segmentIds: string[] = [];
    let cursor = candId;
    while (cursor !== originStationId) {
      const p = prev.get(cursor);
      if (!p) break;
      segmentIds.push(p.segId);
      stationIds.push(p.id);
      cursor = p.id;
    }
    stationIds.reverse();
    segmentIds.reverse();
    return {
      station: cand,
      track: chosenTrack,
      distanceKm,
      path: { stationIds, segmentIds, distanceKm },
    };
  }

  return null;
}

/**
 * 4-Tier Smart PPKA Platform Track Allocator:
 * - Tier 1: Strict directional PPKA preference (mainline vs side loop, corridor wings, DDT/BKS/CKR zones).
 * - Tier 2: Full station track capacity overflow — uses ANY free side loop first, then safe opposing track
 *           when no conflicting opposing train is approaching (eliminates artificial J1 blockage!).
 * - Tier 3 (when `allowYieldIdleOccupant` is true): Shifts an idle waiting train (`waiting_schedule` >3m /
 *           `turnaround` / `parked`) sitting on a blocked track to a spare side track, stages it onto a
 *           nearby station platform if departing within <= 2 hours, OR pulls it into Depo if > 2h / parked!
 */
export function allocateSmartStationPlatformTrack(
  state: Pick<GameState, 'stations' | 'segments' | 'routes'>,
  trainsets: Record<string, Trainset>,
  st: Station,
  train: Trainset,
  route: Pick<Route, 'serviceType' | 'stationIds'> | undefined,
  travelAxisSign: 1 | -1,
  corridorSegId: string | undefined,
  isStopping: boolean,
  mustDivert: boolean,
  isTerminus: boolean,
  reservedTracks?: ReadonlySet<number>,
  preferredTrack?: number | null,
  nextStationId?: string,
  allowYieldIdleOccupant = false,
  _allowEmergencyCrossMain = false,
  incomingSegId?: string,
  nextRealStationId?: string,
  simTimeSec?: number
): number | null {
  const totalPlats = getStationTrackCount(st);
  const isDoubleSt = isDoubleTrackStation(state, st.id);
  const pol = resolveStationPlatformPolicy(
    state,
    st,
    train,
    route,
    travelAxisSign,
    corridorSegId,
    isStopping,
    mustDivert,
    isTerminus,
    nextStationId,
    incomingSegId,
    nextRealStationId
  );

  // Tier 1: Strict directional & user-policy PPKA track selection
  const strict = findAvailablePlatformTrack(
    st,
    trainsets,
    train.id,
    preferredTrack,
    reservedTracks,
    pol.preferredOrder,
    pol.forbiddenTracks
  );
  if (strict !== null) return strict;

  // Effective forbidden tracks:
  // - When user configured a strict Layer 3 policy at this station (`pol.isStrictUserPolicy`),
  //   USER POLICY WINS EXCLUSIVELY (never spill into non-policy tracks in Tier 2, and never let
  //   built-in `getStationHardForbiddenTracks` override what the user explicitly configured!).
  // - Otherwise combine built-in hard zone restrictions + directional `pol.forbiddenTracks` so
  //   one direction NEVER invades the opposite direction's track (eliminates bidirectional deadlock!).
  const hardForbidden = pol.isStrictUserPolicy
    ? new Set<number>()
    : getStationHardForbiddenTracks(st, train, route, corridorSegId);
  const effectiveForbidden = new Set<number>(pol.forbiddenTracks ?? []);
  for (const hf of hardForbidden) effectiveForbidden.add(hf);

  const occ = getStationPlatformOccupancy(trainsets, st.id, train.id);

  // Tier 2: Only for non-strict-user-policy stations, use remaining LEGAL free side/spare tracks
  // while strictly preserving directional separation on DDT/BKS/CKR/JNG and opposing straight mainlines!
  if (!pol.isStrictUserPolicy) {
    const strictZoneStation =
      DDT_SMALL_STATION_IDS.has(st.id) ||
      st.id === 'BKS' ||
      st.id === 'CKR' ||
      st.id === 'JNG';
    const oppMain = isDoubleSt
      ? getOpposingMainlineTrack(totalPlats, true, travelAxisSign, st.id)
      : null;
    const sideCandidates: number[] = [];
    const crossCandidates: number[] = [];
    for (let trk = 1; trk <= totalPlats; trk++) {
      if (hardForbidden.has(trk) || pol.offLimitsTracks?.has(trk)) continue;
      if (occ.has(trk) || (reservedTracks && reservedTracks.has(trk))) continue;
      const isDiverging = isPlatformTrackDiverging(trk, isDoubleSt, totalPlats, st.id);
      // On DDT/BKS/CKR/JNG hubs, NEVER bypass `pol.forbiddenTracks` (prevents bidirectional DDT deadlock
      // and KRL/KAJJ zone violations!). On standard passing-loop stations (e.g. TB/CIT), free diverging
      // side loops (`isDiverging && trk !== oppMain`) remain available for PPKA overflow.
      if (strictZoneStation && effectiveForbidden.has(trk)) continue;
      if (isDiverging && trk !== oppMain) {
        sideCandidates.push(trk);
      } else if (!effectiveForbidden.has(trk)) {
        crossCandidates.push(trk);
      }
    }
    if (sideCandidates.length > 0) return sideCandidates[0];

    if (crossCandidates.length > 0) {
      const nonOppMain = crossCandidates.find((t) => t !== oppMain);
      if (nonOppMain !== undefined) return nonOppMain;

      const hasBlbOnPlatform = Array.from(occ.values()).some((u) => u.status === 'breakdown');
      if (isTerminus || !isDoubleSt || hasBlbOnPlatform) {
        const opposingApproaching =
          !isTerminus &&
          hasOpposingTrainApproachingStation(state, trainsets, st.id, train.id, travelAxisSign, 0.45);
        if (!opposingApproaching) {
          return crossCandidates[0];
        }
      }
    }

    // Genuine BLB-only emergency wrong-line single-track working (when a broken-down train blocks our own
    // directional track at a non-user-policy station and zero opposing trains are approaching!)
    const hasBlbBlockingOwn = Array.from(occ.entries()).some(
      ([trk, u]) => u.status === 'breakdown' && !effectiveForbidden.has(trk)
    );
    if (hasBlbBlockingOwn) {
      const opposingApproaching =
        !isTerminus &&
        hasOpposingTrainApproachingStation(state, trainsets, st.id, train.id, travelAxisSign, 0.45);
      if (!opposingApproaching) {
        for (let trk = 1; trk <= totalPlats; trk++) {
          if (hardForbidden.has(trk) || pol.offLimitsTracks?.has(trk)) continue;
          if (!occ.has(trk) && !(reservedTracks && reservedTracks.has(trk))) {
            return trk;
          }
        }
      }
    }
  }

  // Tier 3: Active Idle-Occupant Yielding ("Geser Jalur Samping / Langsir Depo Cepat")
  // Respects BOTH incoming train's policy (`effectiveForbidden`) AND occupant's own policy when relocating!
  if (allowYieldIdleOccupant) {
    const yieldableEntries = Array.from(occ.entries())
      .filter(([trk, occupant]) => {
        if (trk < 1 || trk > totalPlats) return false;
        if (effectiveForbidden.has(trk)) return false;
        if (occupant.id === train.id) return false;
        if (occupant.status === 'parked') return true;
        if (
          (occupant.status === 'waiting_schedule' || occupant.status === 'turnaround') &&
          occupant.timerSimSec > 180
        ) {
          return true;
        }
        return false;
      })
      .sort((a, b) => (b[1].timerSimSec ?? 0) - (a[1].timerSimSec ?? 0));

    for (const [occTrack, occupant] of yieldableEntries) {
      const occRoute = occupant.routeId ? state.routes[occupant.routeId] : undefined;
      const occSegId = occRoute?.segmentIds[occupant.currentSegmentIndex];
      const occFromId = occRoute
        ? occupant.direction === 1
          ? occRoute.stationIds[occupant.currentSegmentIndex]
          : occRoute.stationIds[occupant.currentSegmentIndex + 1]
        : undefined;
      const occToId = occRoute
        ? occupant.direction === 1
          ? occRoute.stationIds[occupant.currentSegmentIndex + 1]
          : occRoute.stationIds[occupant.currentSegmentIndex]
        : undefined;
      const occAxis: 1 | -1 =
        occFromId && occToId
          ? resolveDepartureAxisSign(state, occFromId, occToId, occupant.direction)
          : occupant.direction;
      const occPol = resolveStationPlatformPolicy(
        state,
        st,
        occupant,
        occRoute,
        occAxis,
        occSegId,
        true,
        true,
        true,
        occToId
      );
      const occHardForbidden = occPol.isStrictUserPolicy
        ? new Set<number>()
        : getStationHardForbiddenTracks(st, occupant, occRoute);
      const occRemainingSec =
        occupant.status === 'parked'
          ? Infinity
          : simTimeSec !== undefined && occupant.claimedDepartureSimSec !== undefined
            ? Math.max(0, occupant.claimedDepartureSimSec - simTimeSec)
            : Math.max(0, occupant.timerSimSec ?? 0);
      // 3a. Shift idle occupant onto a stabling track, or onto a free track permitted by the occupant's OWN policy
      if (occRemainingSec > DEPOT_TO_STATION_LEAD_SEC) {
        const stablingTrack = findFreeStablingTrack(st, trainsets, occupant, occRoute, occSegId, reservedTracks);
        if (stablingTrack !== null) {
          occupant.assignedPlatformTrack = stablingTrack;
          return occTrack;
        }
      }
      for (const alt of occPol.preferredOrder) {
        if (alt === occTrack || alt < 1 || alt > totalPlats) continue;
        if (occHardForbidden.has(alt) || occPol.forbiddenTracks?.has(alt)) continue;
        if (!occ.has(alt) && !(reservedTracks && reservedTracks.has(alt))) {
          occupant.assignedPlatformTrack = alt;
          return occTrack;
        }
      }
      // 3b. If idle occupant departs within <= 2 hours, stage it onto a free nearby station platform instead of Depo!
      if (occupant.status !== 'parked' && occRemainingSec <= SHORT_LAYOVER_NO_SHUNT_SEC) {
        const nearbyStage = findNearbyStagingStationPlatform(
          state,
          trainsets,
          st.id,
          occupant,
          occRoute
        );
        if (nearbyStage) {
          occupant.stablingLocation = 'station_platform';
          occupant.stablingDepotStationId = null;
          occupant.stagingStationId = nearbyStage.station.id;
          occupant.assignedPlatformTrack = nearbyStage.track;
          return occTrack;
        }
      }
      // 3c. Otherwise (> 2h layover, parked, or no nearby station platform free), pull idle occupant into Depo!
      const occIsKrl = isElectricEmuTrain(occupant);
      if (occIsKrl || stationSupportsDepotStabling(st, false) || stationUsesRemoteDepot(st.id)) {
        const effDepot = resolveEffectiveDepotStation(state.stations, st.id, occIsKrl);
        if (effDepot) {
          occupant.stablingLocation = 'depot';
          occupant.stablingDepotStationId = effDepot.id !== st.id ? effDepot.id : null;
          occupant.stagingStationId = null;
          occupant.assignedPlatformTrack = null;
          return occTrack;
        }
      }
    }
  }

  return null;
}

export function tickSimulation(
  prevState: GameState,
  dtSimSec: number,
  nowRealMs = Date.now(),
  emitVisualEvents = true
): TickResult {
  if (!prevState.initialized || dtSimSec <= 0) {
    return { state: prevState, events: [], cues: [] };
  }

  const events: FloatingMapEvent[] = [];
  const cues: SoundCue[] = [];
  let rng = prevState.rngState;

  const prevSimSec = prevState.simTimeSec;
  const nextSimSec = prevSimSec + dtSimSec;
  prevState = advanceCommuter(prevState, nextSimSec);

  const trainsets: Record<string, Trainset> = {};
  for (const [id, ts] of Object.entries(prevState.trainsets)) {
    trainsets[id] = {
      ...ts,
      passengersOnboard: { ...ts.passengersOnboard },
    };
  }
  const allTrainValues = Object.values(trainsets);
  const rescueUnits: Record<string, RescueUnit> = {};
  for (const [id, ru] of Object.entries(prevState.rescueUnits ?? {})) {
    rescueUnits[id] = {
      ...ru,
      pathStationIds: [...(ru.pathStationIds ?? [])],
      pathSegmentIds: [...(ru.pathSegmentIds ?? [])],
    };
  }
  const routes: Record<string, Route> = {};
  for (const [id, r] of Object.entries(prevState.routes)) {
    routes[id] = { ...r };
  }
  const psoContracts: GameState['psoContracts'] = {};
  for (const [id, c] of Object.entries(prevState.psoContracts)) {
    psoContracts[id] = { ...c };
  }

  const fuel = { ...prevState.fuel, priceHistory: [...prevState.fuel.priceHistory] };
  // Auto-sync crew quota to operational needs (fleet & unlocked stations)
  const staff = syncStaffQuotaToNeeds(prevState);
  const finance = {
    ...prevState.finance,
    dailyHistory: [...(prevState.finance.dailyHistory ?? [])],
    intradayHistory: [...(prevState.finance.intradayHistory ?? [])],
  };
  const prevDining = ensureDiningState(prevState);
  const dining = {
    ...prevDining,
    partneredVendorIds: [...prevDining.partneredVendorIds],
    todaySalesByVendor: Object.fromEntries(
      Object.entries(prevDining.todaySalesByVendor).map(([k, v]) => [k, { ...v }])
    ),
    todaySalesByItem: Object.fromEntries(
      Object.entries(prevDining.todaySalesByItem).map(([k, v]) => [k, { ...v }])
    ),
  };
  const recordLegDiningSales = (
    ts: Trainset,
    b: ReturnType<typeof estimateSegmentBoarding>
  ) => {
    if (b.diningUnitsSold <= 0 && b.diningGrossRevenue <= 0 && b.diningSpoilageCost <= 0) return;
    dining.todayGrossRevenue += b.diningGrossRevenue;
    dining.todayCogs += b.diningCost;
    dining.todaySpoilageCost = (dining.todaySpoilageCost ?? 0) + b.diningSpoilageCost;
    dining.todayNetProfit += b.diningRevenue;
    dining.todayUnitsSold += b.diningUnitsSold;
    dining.lifetimeGrossRevenue += b.diningGrossRevenue;
    dining.lifetimeNetProfit += b.diningRevenue;
    dining.lifetimeUnitsSold += b.diningUnitsSold;
    for (const [vid, s] of Object.entries(b.diningSalesByVendor)) {
      const cur = dining.todaySalesByVendor[vid] ?? { units: 0, revenue: 0, profit: 0 };
      dining.todaySalesByVendor[vid] = {
        units: cur.units + s.units,
        revenue: cur.revenue + s.revenue,
        profit: cur.profit + s.profit,
      };
    }
    for (const [iid, s] of Object.entries(b.diningSalesByItem)) {
      const cur = dining.todaySalesByItem[iid] ?? { units: 0, revenue: 0, profit: 0 };
      dining.todaySalesByItem[iid] = {
        units: cur.units + s.units,
        revenue: cur.revenue + s.revenue,
        profit: cur.profit + s.profit,
      };
    }
    ts.todayDiningRevenue = (ts.todayDiningRevenue ?? 0) + b.diningGrossRevenue;
    ts.todayDiningProfit = (ts.todayDiningProfit ?? 0) + b.diningRevenue;
    ts.todayDiningUnitsSold = (ts.todayDiningUnitsSold ?? 0) + b.diningUnitsSold;
  };
  let cash = prevState.cash;
  let reputation = prevState.reputation;
  let otpPercent = prevState.otpPercent;
  let otpHistory = [...(prevState.otpHistory ?? [])];
  // Legacy saves with empty otpHistory blend smoothly from their saved otpPercent; fresh/populated histories use 92% baseline
  const otpBaseline = (prevState.otpHistory?.length ?? 0) > 0 ? 92 : prevState.otpPercent;
  let otpEventSeq = 0;
  let totalTripsCompleted = prevState.totalTripsCompleted;
  let newsLog = prevState.newsLog;
  let reputationLog = prevState.reputationLog ?? [];
  let lastDailySettlementDay = prevState.lastDailySettlementDay;
  const socialSignals: SocialTickSignal[] = [];

  const recordOtpEvent = (
    trainsetId: string,
    trainName: string,
    routeName: string,
    delayMin: number,
    score: number,
    outcome: OtpTripOutcome,
    reason: string
  ) => {
    otpEventSeq += 1;
    otpHistory = [
      ...otpHistory,
      {
        id: `otp_${Math.floor(nextSimSec)}_${trainsetId}_${otpEventSeq}`,
        simTimeSec: nextSimSec,
        trainsetId,
        trainName,
        routeName,
        delayMin: Math.max(0, Math.round(delayMin)),
        score,
        outcome,
        reason,
      },
    ].slice(-OTP_ROLLING_WINDOW_SIZE);
    otpPercent = computeRollingOtpPercent(otpHistory, otpBaseline);
  };

  const applyRepDelta = (
    delta: number,
    reason: string,
    category: ReputationEvent['category']
  ) => {
    const nextRep = Math.max(5, Math.min(100, Number((reputation + delta).toFixed(2))));
    const actualDelta = Number((nextRep - reputation).toFixed(2));
    reputation = nextRep;
    if (actualDelta !== 0) {
      reputationLog = addReputationEvent(reputationLog, nextSimSec, actualDelta, reason, category);
    }
  };

  const applyTripRepGain = (gain: number, reason: string, category: ReputationEvent['category']) => {
    const earned = finance.todayTripReputation ?? 0;
    const allowed = Math.min(gain, Math.max(0, getDailyTripReputationLimit(reputation) - earned));
    if (allowed < 0.01) return;
    finance.todayTripReputation = earned + allowed;
    applyRepDelta(allowed, reason, category);
  };

  // 1. Update fluctuating solar market price every 30 sim-minutes
  const prevHalfHour = Math.floor(prevSimSec / 1800);
  const nextHalfHour = Math.floor(nextSimSec / 1800);
  if (nextHalfHour > prevHalfHour) {
    const steps = Math.min(24, nextHalfHour - prevHalfHour);
    for (let i = 0; i < steps; i++) {
      fuel.pricePhase += 0.42;
      const r = nextRandom(rng);
      rng = r.nextRng;
      const wave = Math.sin(fuel.pricePhase) * 2_200 + (r.value - 0.5) * 900;
      const nextPrice = Math.max(9_600, Math.min(16_200, Math.round((12_600 + wave) / 100) * 100));
      fuel.marketPricePerLiter = nextPrice;
      fuel.priceHistory.push(nextPrice);
      if (fuel.priceHistory.length > 20) fuel.priceHistory.shift();
    }
  }

  // Clone banking & Ministry/Pemda MoU cooperation state for mutable tick settlement
  let banking = ensureBankingState(prevState);
  const govCoop = ensureGovCoopState(prevState);
  const freightTerminals = ensureFreightTerminals(prevState);
  const freightContracts: Record<string, import('./types').FreightContract> = {};
  for (const [k, v] of Object.entries(ensureFreightContracts(prevState))) {
    freightContracts[k] = { ...v };
  }

  let contractBoard = prevState.contractBoard;

  // 2. Daily settlement (staff payroll + infra upkeep + bank debt/overdraft + Gov MoU & Freight SLA + daily snapshot)
  const currentDay = Math.floor(nextSimSec / 86400) + 1;
  if (currentDay > lastDailySettlementDay) {
    const daysPassed = currentDay - lastDailySettlementDay;
    const dailyPayroll = getDailyStaffPayroll(prevState);
    const dailyDiningFees = getDailyDiningVendorFees({ dining });
    const infraUpkeep = computeDailyInfrastructureUpkeep({
      stations: prevState.stations,
      segments: prevState.segments,
      fuel,
      balaiYasa: prevState.balaiYasa,
      company: prevState.company,
      govCoop,
      freightTerminals,
    });
    const dailyInfraUpkeep = infraUpkeep.total + (prevState.commuter ? commuterUpkeep(prevState.commuter) : 0);
    const totalPayroll = dailyPayroll * daysPassed;
    const totalDiningFees = dailyDiningFees * daysPassed;
    const totalInfraUpkeep = dailyInfraUpkeep * daysPassed;

    // Berita kontrak ditulis sesudah berita tutup buku supaya muncul sebagai pop-up
    const contractNews: Array<{ title: string; detail: string; severity: NewsLogItem['severity'] }> = [];
    const contractsPaused = Boolean(govCoop.contractsPaused);
    const warnIfNear = (deadlineDay: number | undefined, title: string, progress: string) => {
      if (contractsPaused || !isDeadlineNear(deadlineDay, lastDailySettlementDay, currentDay)) return;
      contractNews.push({
        title: `Tenggat dekat: ${title}`,
        detail: `${progress}. Batasnya akhir Hari ${deadlineDay}.`,
        severity: 'warn',
      });
    };

    // PSO: tenggat berhenti selama tutorial, lalu yang lewat mengembalikan uang muka dan denda
    for (const pso of Object.values(psoContracts)) {
      if (!pso.active || pso.deadlineDay === undefined || contractsPaused) continue;
      if (prevState.tutorialStep !== 'done') {
        pso.deadlineDay += daysPassed;
        continue;
      }
      if (!isPsoOverdue(pso, currentDay)) {
        warnIfNear(pso.deadlineDay, pso.title, `${pso.completedTrips} dari ${pso.targetTrips} trip`);
        continue;
      }
      const repay = pso.breachRepayRp ?? 0;
      cash -= repay;
      finance.todayCompensationCost = (finance.todayCompensationCost ?? 0) + repay;
      contractNews.push({
        title: `Kontrak PSO gagal: bayar Rp ${(repay / 1_000_000_000).toFixed(2)} M`,
        detail: `"${pso.title}" baru ${pso.completedTrips} dari ${pso.targetTrips} trip sampai Hari ${pso.deadlineDay}. Uang muka kembali ditambah denda ${PSO_BREACH_REPAY_PCT - 100}%.${
          pso.offer ? '' : ` Bisa diambil lagi mulai Hari ${currentDay + PSO_RETRY_COOLDOWN_DAYS}.`
        }`,
        severity: 'alert',
      });
      failPsoContract(pso, currentDay);
      if (emitVisualEvents) cues.push('alert');
    }

    // Evaluate active B2B Freight Contracts for deadline breaches
    let freightPenaltyToday = 0;
    for (const fc of Object.values(freightContracts)) {
      if (fc.status !== 'active') continue;
      const delivered = `${Math.round(fc.deliveredTons).toLocaleString('id-ID')} dari ${fc.targetTons.toLocaleString('id-ID')} ton`;
      warnIfNear(fc.deadlineDay, fc.title, delivered);
      if (
        !contractsPaused &&
        fc.deadlineDay !== undefined &&
        currentDay > fc.deadlineDay &&
        fc.deliveredTons < fc.targetTons
      ) {
        fc.status = 'breached';
        freightPenaltyToday += fc.breachPenaltyRp;
        cash -= fc.breachPenaltyRp;
        finance.todayCompensationCost = (finance.todayCompensationCost ?? 0) + fc.breachPenaltyRp;
        applyRepDelta(-6, `Wanprestasi Kontrak Kargo: ${fc.title}`, 'service');
        const finePct = Math.round((fc.breachPenaltyRp / Math.max(1, fc.upfrontGrantRp)) * 100) - 100;
        contractNews.push({
          title: `Kontrak kargo gagal: bayar Rp ${(fc.breachPenaltyRp / 1_000_000_000).toFixed(2)} M`,
          detail: `"${fc.title}" baru ${delivered} sampai Hari ${fc.deadlineDay}. ${
            finePct > 0 ? `Uang muka kembali ditambah denda ${finePct}%. ` : ''
          }Reputasi -6.`,
          severity: 'alert',
        });
        if (emitVisualEvents) cues.push('alert');
      }
    }

    // Evaluate active Ministry/Pemda MoUs for route activation & deadline breaches
    let govClawbackToday = freightPenaltyToday;
    for (const c of Object.values(govCoop.contracts)) {
      if (c.status !== 'active') continue;
      // Check if an active route with at least 1 assigned non-parked train serves this MoU
      const hasServingRoute = Object.values(routes).some((r) => {
        if (!r.active) return false;
        const evalRoute = doesRouteServeGovContract(r, c);
        if (!evalRoute.allRouteReqsMet) return false;
        return Object.values(trainsets).some(
          (ts) => ts.status !== 'parked' && getTrainAssignedRouteIds(ts).includes(r.id)
        );
      });
      if (hasServingRoute) {
        c.routeActivated = true;
      }
      warnIfNear(
        c.routeActivated ? c.contractEndDay : c.activationDeadlineDay,
        c.title,
        c.routeActivated ? `${c.completedTrips} dari ${c.targetTrips} trip` : 'Relasinya belum berjalan'
      );
      if (contractsPaused) continue;

      const missedActivation =
        !c.routeActivated &&
        c.activationDeadlineDay !== undefined &&
        currentDay > c.activationDeadlineDay;
      const missedQuota =
        c.contractEndDay !== undefined &&
        currentDay > c.contractEndDay &&
        c.completedTrips < c.targetTrips;

      if (missedActivation || missedQuota) {
        const clawback = Math.round((c.coFundAmountRp * c.clawbackPct) / 100);
        c.status = 'breached';
        govCoop.totalClawbackPaidRp += clawback;
        govCoop.breachCooldownUntilDay = Math.max(
          govCoop.breachCooldownUntilDay,
          currentDay + GOV_BREACH_COOLDOWN_DAYS
        );
        govClawbackToday += clawback;
        cash -= clawback;
        finance.todayCompensationCost = (finance.todayCompensationCost ?? 0) + clawback;
        applyRepDelta(
          -c.breachRepPenalty,
          `Wanprestasi MoU ${c.agencyName}: ${c.title}`,
          'expansion'
        );
        contractNews.push({
          title: `Wanprestasi MoU ${c.agencyName}! Bayar Rp ${(clawback / 1_000_000_000).toFixed(2)} M`,
          detail: `${
            missedActivation
              ? `Relasi untuk "${c.title}" tidak berjalan sampai Hari ${c.activationDeadlineDay}.`
              : `Target "${c.title}" tidak tercapai (${c.completedTrips} dari ${c.targetTrips} trip).`
          } ${
            c.clawbackPct > 100
              ? `Dana patungan kembali ditambah denda ${c.clawbackPct - 100}%.`
              : `Dana patungan kembali ${c.clawbackPct}%.`
          } Surat MoU baru dibekukan ${GOV_BREACH_COOLDOWN_DAYS} hari.`,
          severity: 'alert',
        });
        if (emitVisualEvents) cues.push('alert');
      }
    }

    // Deduct fixed daily payroll + dining licenses + infrastructure upkeep BEFORE banking settlement
    const fixedBeforeDebt = totalPayroll + totalDiningFees + totalInfraUpkeep;
    const cashAfterFixed = cash - fixedBeforeDebt;
    const bankRes = settleDailyBanking(banking, cashAfterFixed, currentDay, daysPassed);
    banking = bankRes.banking;
    const totalDebtInterest = bankRes.interestPaid + bankRes.overdraftInterestPaid;
    const totalDebtOutflow = bankRes.principalPaid + totalDebtInterest;

    if (bankRes.repDelta !== 0) {
      applyRepDelta(
        bankRes.repDelta,
        bankRes.bailoutInjectedRp > 0
          ? 'Restrukturisasi darurat KemenBUMN akibat defisit kas berkepanjangan'
          : 'Kas perusahaan negatif (overdraft perbankan)',
        'incident'
      );
    }
    for (const loanTitle of bankRes.completedLoanTitles) {
      newsLog = addNews(
        newsLog,
        nextSimSec,
        `Kredit Lunas: ${loanTitle}`,
        'Seluruh pokok dan bunga pinjaman telah terbayar lunas. Limit kredit kembali pulih!',
        'good'
      );
    }
    if (bankRes.overdraftInterestPaid > 0 && bankRes.bailoutInjectedRp === 0) {
      newsLog = addNews(
        newsLog,
        nextSimSec,
        `Peringatan Defisit Kas · Bunga Overdraft Rp ${(bankRes.overdraftInterestPaid / 1_000_000).toFixed(1)} jt`,
        `Saldo kas negatif memicu bunga overdraft 1,5%/hari & penalti reputasi. Evaluasi relasi rugi atau ajukan Kredit Modal Kerja di Tab Keuangan.`,
        'alert'
      );
    }
    if (bankRes.bailoutInjectedRp > 0) {
      newsLog = addNews(
        newsLog,
        nextSimSec,
        `Restrukturisasi KemenBUMN (+Rp ${(bankRes.bailoutInjectedRp / 1_000_000_000).toFixed(1)} M)`,
        'Kas defisit >3 hari memicu dana talangan wajib KemenBUMN (tenor 20 hari, bunga 1,4%/hari, reputasi -10).',
        'alert'
      );
      if (emitVisualEvents) cues.push('alert');
    }

    // Record closing daily financial snapshot(s) BEFORE resetting today's counters
    const closingRevenue =
      finance.todayTicketRevenue +
      finance.todayDiningRevenue +
      finance.todayPsoRevenue +
      (finance.todayFreightRevenue ?? 0) +
      (finance.todayGovSubsidyRevenue ?? 0);
    const commuterCrew = prevState.commuter?.lines.reduce((sum, line) => sum + line.last.crew, 0) ?? 0;
    const closingStaff = commuterCrew ? dailyPayroll + commuterCrew : (finance.todayStaffCost > 0 ? finance.todayStaffCost : dailyPayroll);
    const closingCost =
      finance.todayFuelSpend +
      (finance.todayElectricityCost ?? 0) +
      closingStaff +
      dailyDiningFees +
      dailyInfraUpkeep +
      finance.todayTrackAccessCost +
      finance.todayMaintenanceCost +
      (finance.todayCabinOpexCost ?? 0) +
      Math.round(totalDebtInterest / Math.max(1, daysPassed)) +
      (finance.todayCompensationCost ?? 0);
    const closingNet = closingRevenue - closingCost;
    const closingBopo =
      closingRevenue > 0
        ? Math.min(999, Math.round((closingCost / closingRevenue) * 100))
        : closingCost > 0
          ? 100
          : 0;

    cash = cashAfterFixed - totalDebtOutflow + bankRes.bailoutInjectedRp;

    finance.dailyHistory.push({
      day: lastDailySettlementDay,
      demandReputation: reputation,
      revenue: Math.round(closingRevenue),
      cost: Math.round(closingCost),
      netProfit: Math.round(closingNet),
      cashEnd: Math.round(cash),
      fuelCost: Math.round(finance.todayFuelSpend),
      electricityCost: Math.round(finance.todayElectricityCost ?? 0),
      tacCost: Math.round(finance.todayTrackAccessCost),
      staffCost: Math.round(closingStaff),
      maintCost: Math.round(finance.todayMaintenanceCost + (finance.todayCabinOpexCost ?? 0)),
      infraUpkeepCost: Math.round(dailyInfraUpkeep),
      loanCost: Math.round(totalDebtInterest / Math.max(1, daysPassed)),
      bopoPct: closingBopo,
      otpPercent: Math.round(otpPercent),
      trips: finance.todayTrips ?? 0,
      passengers: Math.round(
        Object.values(prevState.routes).reduce(
          (sum, r) => sum + (r.serviceType === 'commuter' ? 0 : (r.todayRiders ?? 0)),
          0
        )
      ),
    });
    for (let d = lastDailySettlementDay + 1; d < currentDay; d++) {
      const idleDailyCost = dailyPayroll + dailyDiningFees + dailyInfraUpkeep;
      finance.dailyHistory.push({
        day: d,
        revenue: 0,
        cost: Math.round(idleDailyCost),
        netProfit: Math.round(-idleDailyCost),
        cashEnd: Math.round(cash),
        fuelCost: 0,
        tacCost: 0,
        staffCost: Math.round(dailyPayroll),
        maintCost: 0,
        infraUpkeepCost: Math.round(dailyInfraUpkeep),
        loanCost: Math.round(totalDebtInterest / Math.max(1, daysPassed)),
        bopoPct: 100,
        otpPercent: Math.round(otpPercent),
        trips: 0,
      });
    }
    if (finance.dailyHistory.length > 90) {
      finance.dailyHistory = finance.dailyHistory.slice(-90);
    }
    finance.intradayHistory = [];

    finance.todayStaffCost = dailyPayroll;
    finance.todayInfraUpkeepCost = dailyInfraUpkeep;
    finance.todayLoanInterestCost = Math.round(totalDebtInterest / Math.max(1, daysPassed));
    finance.todayLoanPrincipalPaid = Math.round(bankRes.principalPaid / Math.max(1, daysPassed));
    finance.todayTrips = 0;
    finance.todayTripReputation = 0;
    finance.todayTicketRevenue = 0;
    finance.todayDiningRevenue = 0;
    finance.todayPsoRevenue = 0;
    finance.todayFreightRevenue = 0;
    finance.todayGovSubsidyRevenue = 0;
    finance.todayElectricityCost = 0;
    finance.todayFuelSpend = 0;
    finance.todayElectricityCost = 0;
    finance.todayTrackAccessCost = 0;
    finance.todayMaintenanceCost = 0;
    finance.todayCabinOpexCost = 0;
    finance.todayCompensationCost = govClawbackToday > 0 ? 0 : 0;
    dining.todayGrossRevenue = 0;
    dining.todayCogs = 0;
    dining.todaySpoilageCost = 0;
    dining.todayNetProfit = 0;
    dining.todayUnitsSold = 0;
    dining.todaySalesByVendor = {};
    dining.todaySalesByItem = {};
    for (const ts of Object.values(trainsets)) {
      ts.todayDiningRevenue = 0;
      ts.todayDiningProfit = 0;
      ts.todayDiningUnitsSold = 0;
    }
    for (const r of Object.values(routes)) {
      const firstServiceDay = Math.floor((r.createdAtSimSec ?? 0) / 86400) + 1;
      if (lastDailySettlementDay >= firstServiceDay) {
        r.dailyFinance = [...(r.dailyFinance ?? []), getRouteFinanceDay(r, lastDailySettlementDay)].slice(-90);
      }
      r.todayRevenue = 0;
      r.todayCompensationCost = 0;
      r.todayTrackAccessCost = 0;
      r.todayFuelCost = 0;
      r.todayMaintenanceCost = 0;
      r.todayPassengers = 0;
      r.todayRiders = 0;
      r.todayCargoTons = 0;
      r.todayTrips = 0;
      r.todayDelayMin = 0;
      r.todayClasses = undefined;
    }

    // Morale trends toward salary + training target
    const req = getRequiredStaff(prevState);
    const understaffed =
      staff.masinis < req.masinis ||
      staff.kondektur < req.kondektur ||
      staff.teknisi < req.teknisi;
    const targetMorale = Math.min(
      100,
      Math.max(
        25,
        Math.round(
          68 +
            (staff.salaryMultiplier - 1.0) * 85 +
            (staff.trainingLevel - 1) * 4 -
            (understaffed ? 18 : 0)
        )
      )
    );
    staff.morale = Math.round(staff.morale + (targetMorale - staff.morale) * 0.35);
    lastDailySettlementDay = currentDay;

    // Daily Reputation Review (OTP, Crew Morale, Active Fleet Condition, AC Power, & Tariff Fairness)
    if (otpPercent >= 90) {
      applyRepDelta(1.2, `OTP Harian Prima (${Math.round(otpPercent)}%)`, 'otp');
    } else if (otpPercent < 75) {
      applyRepDelta(-1.8, `Keluhan Keterlambatan (OTP ${Math.round(otpPercent)}%)`, 'otp');
    }

    if (!understaffed && staff.morale >= 80) {
      applyRepDelta(0.8, `Pelayanan Kru Ramah (Moral ${staff.morale}%)`, 'crew');
    } else if (understaffed || staff.morale < 55) {
      applyRepDelta(-1.2, understaffed ? 'Kekurangan Kru Operasional' : `Moral Kru Rendah (${staff.morale}%)`, 'crew');
    }

    const activeList = Object.values(trainsets).filter((t) => t.routeId !== null);
    if (activeList.length > 0) {
      const overdueList = activeList.filter(
        (t) => evaluateTrainMaintenance(t, nextSimSec).isOverdue
      );
      const critList = activeList.filter(
        (t) => evaluateTrainMaintenance(t, nextSimSec).isCritical
      );
      if (overdueList.length > 0) {
        const maintPen = -Math.min(3.0, 1.0 + critList.length * 0.5);
        applyRepDelta(
          maintPen,
          `${overdueList.length} armada beroperasi overdue perawatan (${critList.length} kritis)`,
          'service'
        );
      } else if (!activeList.some((t) => t.status === 'breakdown')) {
        applyRepDelta(0.6, 'Seluruh armada patuh jadwal perawatan', 'service');
      }
      if (
        activeList.some(
          (t) => computeConsistMetrics(t.locoSpecId, t.carriageSpecIds).netPowerKw < 0
        )
      ) {
        applyRepDelta(-0.8, 'Keluhan AC kabin padam (defisit daya Kereta Pembangkit)', 'service');
      }

      // Daily 3-Hour (180 min) Shunting / Cleaning Rest (Jeda Langsir) Audit!
      let uncleanCount = 0;
      for (const t of activeList) {
        const restMin = t.dailyRestMin ?? 180;
        const prevClean = t.cleanlinessPct ?? 96;
        if (restMin < 180) {
          t.cleanlinessPct = Math.max(35, Math.round(prevClean - 16));
          uncleanCount += 1;
        } else {
          t.cleanlinessPct = Math.min(100, Math.round(prevClean + 12));
        }
        t.dailyRestMin = 0;
      }
      if (uncleanCount > 0) {
        applyRepDelta(
          -Math.min(2.5, uncleanCount * 0.75),
          `${uncleanCount} armada jeda langsir/pembersihan < 3 jam/hari (kenyamanan turun)`,
          'service'
        );
      }
    }

    const activeRouteList = Object.values(routes).filter((r) => r.active);
    if (
      activeRouteList.some(
        (r) => r.lastLoadFactorPct !== undefined && r.lastLoadFactorPct > 0 && r.lastLoadFactorPct < 22
      )
    ) {
      applyRepDelta(-0.5, 'Keluhan tarif tiket terlalu mahal pada relasi sepi', 'fare');
    }

    if (prevState.social && prevState.social.posts.length > 0) {
      const dailySocial = getSocialSummary(prevState);
      if (dailySocial.estimatedDailyRepDelta !== 0) {
        applyRepDelta(
          dailySocial.estimatedDailyRepDelta * Math.min(3, daysPassed),
          dailySocial.estimatedDailyRepDelta < 0
            ? `Tekanan sentimen negatif WargaNet (${dailySocial.viralComplaints} viral, ${dailySocial.ramaiComplaints} ramai)`
            : `Sentimen positif WargaNet mendongkrak citra perusahaan`,
          'social'
        );
      }
    }

    newsLog = addNews(
      newsLog,
      nextSimSec,
      `Tutup Buku Hari ke-${currentDay - 1}`,
      `Gaji kru dibayarkan Rp ${(totalPayroll / 1_000_000).toFixed(1)} jt. Moral kru ${staff.morale}% • Reputasi ${(reputation / 20).toFixed(1)} bintang.`,
      understaffed ? 'warn' : 'info'
    );

    // Kontrak dari pola: tutup tawaran yang lewat waktu, lalu terbitkan yang baru
    const boardResult = settleContractBoard(
      { ...prevState, simTimeSec: nextSimSec, routes, trainsets, govCoop, psoContracts, freightContracts },
      { psoContracts, freightContracts },
      currentDay,
      (st, fromId, toId) => findShortestUnlockedPath(st, fromId, toId, 'passenger')
    );
    contractBoard = boardResult.board;
    for (const contract of boardResult.issued) {
      newsLog = addNews(
        newsLog,
        nextSimSec,
        `Tawaran kontrak: ${contract.title}`,
        `Berlaku sampai akhir Hari ${contract.offer!.expiresAtDay}. Baca di menu Misi, tab Kontrak.`,
        'info'
      );
    }

    // Surat MoU: hanguskan yang lewat tenggat, lalu terbitkan yang syaratnya sudah terpenuhi
    const mou = settleGovMouLetters(
      { ...prevState, simTimeSec: nextSimSec, reputation, otpPercent, totalTripsCompleted, govCoop },
      govCoop,
      currentDay,
      (st, segId) => getCorridorBundleForSegment(st, segId)
    );
    for (const letter of mou.withdrawn) {
      newsLog = addNews(
        newsLog,
        nextSimSec,
        `Tawaran MoU ditarik: ${govCoop.contracts[letter.contractId].agencyName}`,
        `Koridor pada surat ${letter.letterNo} sudah Anda buka sendiri.`,
        'info'
      );
    }
    for (const letter of mou.expired) {
      newsLog = addNews(
        newsLog,
        nextSimSec,
        `Surat MoU hangus: ${govCoop.contracts[letter.contractId].agencyName}`,
        `Surat ${letter.letterNo} tidak ditandatangani sampai Hari ${letter.expiresAtDay}. Instansi bisa bersurat lagi nanti.`,
        'warn'
      );
    }
    for (const letter of mou.issued) {
      newsLog = addNews(
        newsLog,
        nextSimSec,
        `Surat MoU masuk: ${govCoop.contracts[letter.contractId].agencyName}`,
        `Berlaku sampai akhir Hari ${letter.expiresAtDay}. Baca di menu Misi, tab Kontrak.`,
        'good'
      );
    }

    // Kegagalan ditulis paling akhir supaya tidak tertutup berita lain
    for (const item of contractNews.sort((a, b) => Number(a.severity === 'alert') - Number(b.severity === 'alert'))) {
      newsLog = addNews(newsLog, nextSimSec, item.title, item.detail, item.severity);
    }
  }

  // Track Research Points earned during this simulation tick (daily grant + trip completions)
  let researchPointsDelta =
    currentDay > prevState.lastDailySettlementDay ? (otpPercent >= 80 ? 12 : 6) : 0;

  // Crew readiness multiplier
  const reqStaff = getRequiredStaff(prevState);
  const crewAdequate = staff.masinis >= reqStaff.masinis && staff.kondektur >= reqStaff.kondektur;
  const crewSpeedFactor = crewAdequate ? 1.0 : 0.78;

  // ==========================================================================
  // PPKA BLOCK SIGNALING HELPERS (PERSILANGAN JALUR TUNGGAL & PENYUSULAN!)
  // Every station has side passing platforms (peron samping / jalur belok)
  // so lower-priority trains can yield while express/opposing trains clear peron utama!
  // ==========================================================================
  // Clone mutable hazard, incident, station depot, & 6-hour loco repair queues
  const financialPolicy = getFinancialPolicy(prevState);
  const trackHazards: Record<string, TrackHazard> = {};
  for (const [hid, h] of Object.entries(prevState.trackHazards ?? {})) {
    trackHazards[hid] = { ...h, segmentIds: [...h.segmentIds], assignedRescueIds: [...h.assignedRescueIds] };
  }
  const accidentIncidents: AccidentIncident[] = (prevState.accidentIncidents ?? []).map((a) => ({ ...a }));
  const stationLocoDepots: Record<string, Record<string, number>> = {};
  for (const [stId, map] of Object.entries(prevState.stationLocoDepots ?? {})) {
    stationLocoDepots[stId] = { ...map };
  }
  const locoRepairQueue: LocoRepairJob[] = [];
  for (const job of prevState.locoRepairQueue ?? []) {
    const rem = job.remainingSimSec - dtSimSec;
    if (rem <= 0) {
      if (!stationLocoDepots[job.stationId]) stationLocoDepots[job.stationId] = {};
      stationLocoDepots[job.stationId][job.locoSpecId] =
        (stationLocoDepots[job.stationId][job.locoSpecId] ?? 0) + 1;
      const stName = prevState.stations[job.stationId]?.name ?? job.stationId;
      const tierLabel = job.serviceKind
        ? getMaintenanceTierSpec(job.serviceKind, job.locoSpecId).shortLabel
        : 'Servis Depo';
      newsLog = addNews(
        newsLog,
        nextSimSec,
        `Perawatan ${tierLabel} Lokomotif Selesai (${LOCO_CATALOG[job.locoSpecId]?.code ?? job.locoSpecId})`,
        `Lokomotif kembali prima (siklus perawatan segar) dan siap pakai di Depo ${stName}.`,
        'good'
      );
    } else {
      locoRepairQueue.push({ ...job, remainingSimSec: Math.round(rem) });
    }
  }

  // Auto-clear timed hazards (e.g. 1-hour earthquake inspection halt)
  for (const h of Object.values(trackHazards)) {
    if (h.resolved) continue;
    if (h.autoClearAtSimSec && nextSimSec >= h.autoClearAtSimSec) {
      h.resolved = true;
      h.remainingWorkSimSec = 0;
      for (const ts of Object.values(trainsets)) {
        if (ts.status === 'breakdown' && ts.blbReason === 'earthquake') {
          ts.status = 'running';
          ts.blbReason = undefined;
          ts.blbSummary = undefined;
          ts.breakdownSinceSimSec = undefined;
        }
      }
      newsLog = addNews(
        newsLog,
        nextSimSec,
        `Pemeriksaan Jalur Selesai: ${h.title}`,
        `Petugas stasiun menyatakan rel aman dilintasi kembali setelah pemeriksaan 1 jam.`,
        'good'
      );
    }
  }

  // Build fast active-hazard lookup by segmentId
  const activeHazardBySeg = new Map<string, TrackHazard>();
  for (const h of Object.values(trackHazards)) {
    if (h.resolved) continue;
    for (const sid of h.segmentIds) {
      activeHazardBySeg.set(sid, h);
    }
  }

  // Strict Priority Hierarchy:
  // Kereta Penolong (NR, handled before priority) >
  // KA Jarak Jauh Luxury (160) > Eksekutif (130) > Ekonomi Jarak Jauh (100) >
  // KRL Commuter (30) > Parcel Express (28) > Heavy Freight (18-24).
  // Every KA Jarak Jauh ALWAYS outranks every KRL Commuter by >= 65 points!
  const tickTrainPriorityCache = new Map<string, number>();
  const tickRouteStopSetCache = new Map<string, Set<string>>();
  const tickRouteGapekaCache = new Map<string, ReturnType<typeof evaluateRouteGapeka>>();

  const getTickRouteStopSet = (r: Route): Set<string> => {
    const key = `${r.id}:${r.stopStationIds?.join(',') ?? ''}`;
    let cached = tickRouteStopSetCache.get(key);
    if (!cached) {
      cached = new Set(getRouteStopStationIds(r));
      tickRouteStopSetCache.set(key, cached);
    }
    return cached;
  };

  const getTickScheduledDwellInfo = (r: Route, stationId: string) => {
    let audit = tickRouteGapekaCache.get(r.id);
    if (!audit) {
      audit = evaluateRouteGapeka(prevState, r);
      tickRouteGapekaCache.set(r.id, audit);
    }
    return getScheduledStationDwellInfo(prevState, r, stationId, audit);
  };

  const getTrainPriority = (t: Trainset): number => {
    const cacheKey = `${t.id}:${t.routeId ?? ''}:${t.locoSpecId}:${t.secondaryLocoSpecId ?? ''}:${t.carriageSpecIds.length}`;
    const hit = tickTrainPriorityCache.get(cacheKey);
    if (hit !== undefined) return hit;
    const m = computeConsistMetrics(
      t.locoSpecId,
      t.carriageSpecIds,
      540,
      t.carriageConfigs,
      t.secondaryLocoSpecId
    );
    const r = t.routeId ? routes[t.routeId] : null;
    let prio: number;
    if (m.serviceType === 'freight' || isFreightRoute(r)) {
      const freightBase = r?.commodityId
        ? (FREIGHT_COMMODITY_CATALOG[r.commodityId]?.signalPriorityBase ?? 20)
        : 20;
      const yieldPenalty = r?.prioritizeExistingGapeka ? 4 : 0;
      prio = freightBase + m.maxSpeedKmh * 0.1 - yieldPenalty;
    } else {
      const isKrl = isCommuterRoute(r) || isElectricEmuTrain(t);
      const yieldPenalty = r?.prioritizeExistingGapeka ? 6 : 0;
      if (isKrl) {
        prio = 30 + m.maxSpeedKmh * 0.15 - yieldPenalty;
      } else {
        const stopRatio = r
          ? getTickRouteStopSet(r).size / Math.max(2, r.stationIds.length)
          : 1;
        const expressBonus = (1 - stopRatio) * 18;
        const tierBase = m.luxurySeats > 0 ? 160 : m.executiveSeats > 0 ? 130 : 100;
        prio = tierBase + m.maxSpeedKmh * 0.25 + expressBonus - yieldPenalty;
      }
    }
    tickTrainPriorityCache.set(cacheKey, prio);
    return prio;
  };

  const getSegEndpoints = (
    r: Route,
    segIndex: number,
    dir: 1 | -1
  ): { segId: string; fromStId: string; toStId: string } | null => {
    const segId = r.segmentIds[segIndex];
    if (!segId) return null;
    const fromStId = dir === 1 ? r.stationIds[segIndex] : r.stationIds[segIndex + 1];
    const toStId = dir === 1 ? r.stationIds[segIndex + 1] : r.stationIds[segIndex];
    return { segId, fromStId, toStId };
  };

  // Authoritative tick-scoped directional block occupancy, signal queues & reserved destination platforms
  // Enforces strict 1-train-per-directional-block mutual exclusion even when multiple trains depart on the same tick!
  const tickOccupiedBlocks = buildLiveBlockOccupancy({
    segments: prevState.segments,
    routes,
    trainsets,
    rescueUnits,
  });
  const tickSignalQueues = computeSignalQueuePositions(
    { segments: prevState.segments, routes, trainsets },
    nextSimSec,
    getTrainPriority
  );
  const tickReservedPlatforms = getReservedApproachingPlatformsByStation({ routes, trainsets });

  const claimTickBlock = (
    trainObj: Trainset,
    segId: string,
    fromStId: string,
    toStId: string,
    blockIndex: number,
    progress: number
  ) => {
    const seg = prevState.segments[segId];
    if (!seg) return;
    const trainRoute = trainObj.routeId ? routes[trainObj.routeId] : undefined;
    const dirKey = getBlockDirectionKey(seg, fromStId, isTrainKrlCorridorUser(trainObj, trainRoute));
    const key = getBlockKey(segId, dirKey, blockIndex);
    tickOccupiedBlocks.set(key, {
      trainId: trainObj.id,
      trainName: trainObj.name,
      segId,
      dirKey,
      fromStId,
      toStId,
      blockIndex,
      progress,
      isBlb: trainObj.status === 'breakdown',
      isRescue: false,
      isHeldAtSignal: trainObj.status === 'waiting_signal',
    });
  };

  const releaseTickBlock = (
    trainId: string,
    segId: string,
    fromStId: string,
    blockIndex: number
  ) => {
    const seg = prevState.segments[segId];
    if (!seg) return;
    const trainObj = trainsets[trainId];
    const trainRoute = trainObj?.routeId ? routes[trainObj.routeId] : undefined;
    const dirKey = getBlockDirectionKey(
      seg,
      fromStId,
      trainObj ? isTrainKrlCorridorUser(trainObj, trainRoute) : false
    );
    const key = getBlockKey(segId, dirKey, blockIndex);
    if (tickOccupiedBlocks.get(key)?.trainId === trainId) {
      tickOccupiedBlocks.delete(key);
    }
  };

  const reserveStationPlatform = (stationId: string, trackNo: number) => {
    let set = tickReservedPlatforms.get(stationId);
    if (!set) {
      set = new Set<number>();
      tickReservedPlatforms.set(stationId, set);
    }
    set.add(trackNo);
  };

  const unreserveStationPlatform = (stationId: string, trackNo: number | null | undefined) => {
    if (!trackNo) return;
    tickReservedPlatforms.get(stationId)?.delete(trackNo);
  };

  const deadlockBypassTrainIds = new Set<string>();

  const checkBlockEntryClearance = (
    selfId: string,
    segId: string,
    fromStId: string,
    toStId: string,
    myPriority: number
  ): { reason: NonNullable<Trainset['signalHoldReason']>; blockedBy: string } | null => {
    const seg = prevState.segments[segId];
    if (!seg) return null;
    const selfTrain = trainsets[selfId];
    const selfLoco = selfTrain ? LOCO_CATALOG[selfTrain.locoSpecId] : undefined;

    // 00. Kereta Penolong (NR) ABSOLUTE #1 PRIORITY:
    // Regular trains MUST yield when NR traverses/approaches this block — on intermediate double-track
    // segments only yield on NR's travel lane so opposing KRL traffic keeps flowing smoothly!
    for (const ru of Object.values(rescueUnits)) {
      if (ru.status !== 'en_route') continue;
      const lastIdx = ru.pathSegmentIds.length - 1;
      for (const pIdx of [ru.currentPathIndex, ru.currentPathIndex + 1]) {
        if (pIdx < 0 || pIdx > lastIdx) continue;
        if (ru.pathSegmentIds[pIdx] !== segId) continue;
        const nrFrom = ru.pathStationIds[pIdx];
        const isFinalSeg = pIdx === lastIdx;
        if (!seg.isDoubleTrack || isFinalSeg || !nrFrom || nrFrom === fromStId) {
          return {
            reason: 'rescue_priority',
            blockedBy: `${ru.code} (Prioritas Utama)`,
          };
        }
      }
    }

    // 0. Active Track Hazard blocking this segment (Flood bypassable ONLY by BB flood-capable locomotive!)
    const hz = activeHazardBySeg.get(segId);
    if (hz && !hz.resolved) {
      if (!(hz.kind === 'flood' && selfLoco?.floodCapable)) {
        return { reason: 'hazard', blockedBy: hz.title };
      }
    }

    const selfRouteForKey = selfTrain?.routeId ? routes[selfTrain.routeId] : undefined;
    const selfIsKrlForSeg = selfTrain
      ? isTrainKrlCorridorUser(selfTrain, selfRouteForKey)
      : false;
    const isDdtSeg = isDoubleDoubleTrackSegment(seg);

    // On DDT (Jatinegara-Bekasi), KRL runs on the dedicated South double track so it NEVER blocks KA Jarak Jauh on the North double track!
    if (!isDdtSeg || selfIsKrlForSeg) {
      const krlBlock = commuterBlock(prevState.commuter, seg, fromStId);
      if (krlBlock) return { reason: 'crossing', blockedBy: krlBlock };
    }

    // 0b & 1 & 3. STRICT 1-TRAIN-PER-DIRECTIONAL-BLOCK MUTUAL EXCLUSION:
    // - Single Track: dirKey = 'SINGLE', blockCount = 1 -> ONLY 1 trainset in EITHER direction on the entire petak!
    // - Double Track: dirKey = 'AB' | 'BA' -> ONLY 1 trainset inside directional block 0 (opposing lane runs freely!)
    // - Double-Double Track (DDT): KAJJ (North AB_KAJJ/BA_KAJJ) & KRL (South AB_KRL/BA_KRL) run completely independently!
    const dirKey = getBlockDirectionKey(seg, fromStId, selfIsKrlForSeg);
    const entryBlockKey = getBlockKey(segId, dirKey, 0);
    const entryOcc = tickOccupiedBlocks.get(entryBlockKey);
    if (entryOcc && entryOcc.trainId !== selfId) {
      if (entryOcc.isRescue) {
        return { reason: 'rescue_priority', blockedBy: entryOcc.trainName };
      }
      if (entryOcc.isBlb) {
        // Operasi Jalur Tunggal Darurat (Wrong-Line Working): on a double-track segment,
        // if the healthy opposite track is completely clear, allow alternate single-track passage via station crossover!
        if (!isWrongLineSingleTrackAvailable(tickOccupiedBlocks, seg, dirKey)) {
          return { reason: 'blb_block', blockedBy: `${entryOcc.trainName} (BLB)` };
        }
      } else {
        if (!seg.isDoubleTrack && entryOcc.fromStId === toStId && entryOcc.toStId === fromStId) {
          return { reason: 'crossing', blockedBy: entryOcc.trainName };
        }
        return { reason: 'block_occupied', blockedBy: entryOcc.trainName };
      }
    }

    // 1b. Single-Track Deadlock Prevention Interlock:
    // Do not enter a single-track petak if destination platforms are 100% full (incl. reserved approaching)
    // AND an opposing train there is queued for this petak!
    if (!deadlockBypassTrainIds.has(selfId)) {
      const deadlockRisk = wouldCauseSingleTrackDeadlock(
        { stations: prevState.stations, segments: prevState.segments, routes, trainsets },
        segId,
        fromStId,
        toStId,
        selfId,
        tickReservedPlatforms.get(toStId)
      );
      if (deadlockRisk) {
        return { reason: 'crossing', blockedBy: deadlockRisk.blockedBy };
      }
    }

    // 1c. Policy-Aware Double-Track Platform Admission Interlock:
    // Checks ONLY this train's legal/user-policy tracks at `destSt` (never counting tracks reserved for
    // other services or the opposite direction!), and skips pure junction nodes (`isJunctionNode`).
    if (seg.isDoubleTrack && selfTrain?.routeId && !deadlockBypassTrainIds.has(selfId)) {
      const fromSt = prevState.stations[fromStId];
      const destSt = prevState.stations[toStId];
      const selfRoute = routes[selfTrain.routeId];
      if (destSt && !destSt.isJunctionNode && !fromSt?.isJunctionNode && selfRoute) {
        const totalPlats = getStationPlatformCount(destSt);
        const isSelfTerm =
          (selfTrain.direction === 1 && selfTrain.currentSegmentIndex >= selfRoute.segmentIds.length - 1) ||
          (selfTrain.direction === -1 && selfTrain.currentSegmentIndex <= 0);
        const selfStops = getTickRouteStopSet(selfRoute);
        const willStopAtDest = isSelfTerm || selfStops.has(toStId);

        const nextAfterDest = getSegEndpoints(
          selfRoute,
          selfTrain.currentSegmentIndex + selfTrain.direction,
          selfTrain.direction
        );
        let nextBeyondBlocked = false;
        if (!willStopAtDest && nextAfterDest) {
          const nextSeg = prevState.segments[nextAfterDest.segId];
          if (nextSeg) {
            const nextDirKey = getBlockDirectionKey(
              nextSeg,
              nextAfterDest.fromStId,
              selfIsKrlForSeg
            );
            const nextOcc = tickOccupiedBlocks.get(getBlockKey(nextAfterDest.segId, nextDirKey, 0));
            if (nextOcc && nextOcc.trainId !== selfId) {
              nextBeyondBlocked = true;
            }
          }
        }

        if ((willStopAtDest || nextBeyondBlocked) && totalPlats >= 2) {
          const occAtDest = getStationPlatformOccupancy(trainsets, toStId, selfId);
          const reservedAtDest = tickReservedPlatforms.get(toStId);
          const usedTracks = new Set<number>();
          for (const trk of occAtDest.keys()) {
            if (trk >= 1 && trk <= totalPlats) usedTracks.add(trk);
          }
          if (reservedAtDest) {
            for (const r of reservedAtDest) {
              if (r >= 1 && r <= totalPlats) usedTracks.add(r);
            }
          }

          const selfAxis = resolveApproachAxisSign(prevState, fromStId, toStId, selfTrain.direction);
          const nextRealAfterDest = findNextRealStationId(
            prevState,
            selfRoute,
            destSt.id,
            nextAfterDest?.toStId,
            selfTrain.direction
          );
          const destPol = resolveStationPlatformPolicy(
            prevState,
            destSt,
            selfTrain,
            selfRoute,
            selfAxis,
            nextAfterDest?.segId ?? segId,
            willStopAtDest,
            false,
            isSelfTerm,
            nextAfterDest?.toStId,
            segId,
            nextRealAfterDest
          );
          const destForbidden = new Set<number>(destPol.forbiddenTracks ?? []);
          if (!destPol.isStrictUserPolicy) {
            for (const hf of getStationHardForbiddenTracks(destSt, selfTrain, selfRoute)) {
              destForbidden.add(hf);
            }
          }
          const legalTracks = destPol.preferredOrder.filter(
            (trk) => trk >= 1 && trk <= totalPlats && !destForbidden.has(trk)
          );
          const tracksToCheck =
            legalTracks.length > 0
              ? legalTracks
              : Array.from({ length: totalPlats }, (_, i) => i + 1).filter(
                  (trk) => !destForbidden.has(trk)
                );

          let freeLegalTracks = 0;
          for (const trk of tracksToCheck) {
            if (!usedTracks.has(trk)) freeLegalTracks++;
          }

          if (freeLegalTracks === 0) {
            // Destination has zero free legal/policy tracks -> hold at current station rather than
            // clogging open-line rail at 0.93 ONLY if an occupant on those exact legal tracks is stalled!
            const anyWaitingOnLegalTracks = tracksToCheck.some((trk) => {
              const occU = occAtDest.get(trk);
              return Boolean(occU && occU.status === 'waiting_signal');
            });
            if (anyWaitingOnLegalTracks) {
              return {
                reason: 'platform_queue',
                blockedBy: `Peron ${destSt.code} penuh (Anti-Macet)`,
              };
            }
          }
        }
      }
    }

    for (const other of allTrainValues) {
      if (other.id === selfId || !other.routeId || !routes[other.routeId]) continue;

      const oRoute = routes[other.routeId];
      const oMove = getSegEndpoints(oRoute, other.currentSegmentIndex, other.direction);
      if (!oMove) continue;

      // BLB Blockage fallback (only blocks entry when BLB is in entry block 0 or on single track,
      // unless double-track Wrong-Line Single-Track Working is available on the clear opposite track!)
      if (other.status === 'breakdown' && !other.blbAtStation && oMove.segId === segId) {
        const sameDir = oMove.fromStId === fromStId && oMove.toStId === toStId;
        const otherBlkIdx = getProgressBlockIndex(other.segmentProgress, getSegmentBlockCount(seg));
        if ((sameDir && otherBlkIdx === 0) || !seg.isDoubleTrack) {
          if (!isWrongLineSingleTrackAvailable(tickOccupiedBlocks, seg, dirKey)) {
            return { reason: 'blb_block', blockedBy: `${other.name} (BLB)` };
          }
        }
      }

      if (other.status !== 'running') continue;
      const otherPriority = getTrainPriority(other);

      // 2. PENYUSULAN (Station Siding Yield): A faster/higher-priority Express (or ANY KA Jarak Jauh overtaking a KRL)
      //    OR an existing-priority GAPEKA service is imminently arriving at THIS station (fromStId) and will continue onto the SAME next segment!
      const selfRoute = selfTrain?.routeId ? routes[selfTrain.routeId] : null;
      const selfIsKrl = Boolean(selfTrain && (isCommuterRoute(selfRoute) || isElectricEmuTrain(selfTrain)));
      const otherIsKrl = isTrainKrlCorridorUser(other, oRoute);
      // On DDT (Jatinegara-Bekasi), KRL & KAJJ run on separate parallel double tracks -> never yield across pairs!
      if (isDdtSeg && selfIsKrl !== otherIsKrl) continue;
      const otherIsIntercity = !isCommuterRoute(oRoute) && !isElectricEmuTrain(other) && !isFreightRoute(oRoute);
      const yieldsToExisting =
        Boolean(selfRoute?.prioritizeExistingGapeka) && !oRoute.prioritizeExistingGapeka;
      const overtakeApproachThreshold = selfIsKrl && otherIsIntercity ? 0.25 : 0.45;
      if (
        (otherPriority > myPriority + 4 || (yieldsToExisting && otherPriority >= myPriority - 2)) &&
        oMove.toStId === fromStId &&
        other.segmentProgress >= overtakeApproachThreshold
      ) {
        const otherNextIdx = other.currentSegmentIndex + other.direction;
        const otherNextMove = getSegEndpoints(oRoute, otherNextIdx, other.direction);
        if (
          otherNextMove &&
          otherNextMove.segId === segId &&
          otherNextMove.fromStId === fromStId &&
          otherNextMove.toStId === toStId
        ) {
          return { reason: 'overtake', blockedBy: other.name };
        }
      }
    }
    return null;
  };

  // The next block is only occupied by a train running ahead in the same direction on double track
  const isPlainQueue = (
    hold: { reason: NonNullable<Trainset['signalHoldReason']> },
    segId: string
  ): boolean =>
    hold.reason === 'block_occupied' && Boolean(prevState.segments[segId]?.isDoubleTrack);

  // Helper: Detects whether a train approaching `destSt` must divert via wesel onto a side platform
  // ONLY for: (a) crossing (`bersilang`), (b) overtake (`disusul`, incl. KA Jarak Jauh catching up behind KRL/slow train),
  // (c) terminus turnaround/stabling, or (d) blocked next block.
  // Regular & brief stops (< 5m or normal boarding) with clear path STAY STRAIGHT on the directional mainline (NO wesel!).
  const shouldDivertForApproach = (
    selfTrain: Trainset,
    selfRoute: Route,
    selfMove: { segId: string; fromStId: string; toStId: string },
    destSt: Station,
    selfPriority: number,
    isNextTerminus: boolean,
    willStopAtNext: boolean
  ): boolean => {
    if (isNextTerminus) return true;
    if (selfTrain.pendingTransition && selfTrain.pendingTransition.targetStationId === destSt.id) {
      return true;
    }

    // 1. Scheduled GAPEKA crossing (Silang) or overtake (Susul) at this station
    if (willStopAtNext) {
      const dwellInfo = getTickScheduledDwellInfo(selfRoute, destSt.id);
      if (dwellInfo.crossingExtraMin > 0 || dwellInfo.overtakeExtraMin > 0) {
        return true;
      }
    }

    // 2. Live crossing / overtake / rescue / occupied block ahead on the next segment
    const nextPeekMove = getSegEndpoints(
      selfRoute,
      selfTrain.currentSegmentIndex + selfTrain.direction,
      selfTrain.direction
    );
    let waitsForTrainAhead = false;
    if (nextPeekMove) {
      const nextHold = checkBlockEntryClearance(
        selfTrain.id,
        nextPeekMove.segId,
        nextPeekMove.fromStId,
        nextPeekMove.toStId,
        selfPriority
      );
      // Queueing behind a train that runs ahead on double track needs no loop: nobody has to pass.
      // The overtake check below still diverts when a faster train is closing in.
      if (nextHold && !isPlainQueue(nextHold, nextPeekMove.segId)) return true;
      waitsForTrainAhead = nextHold !== null;
    }

    // 3. Proactive single-track crossing (`bersilang`): opposing train already at destSt waiting to enter our incoming single-track segment
    const curSegObj = prevState.segments[selfMove.segId];
    if (curSegObj && !curSegObj.isDoubleTrack) {
      for (const other of allTrainValues) {
        if (other.id === selfTrain.id || !other.routeId || !routes[other.routeId]) continue;
        if (other.lastStationId !== destSt.id) continue;
        if (
          other.status !== 'waiting_signal' &&
          other.status !== 'boarding' &&
          other.status !== 'waiting_schedule'
        ) {
          continue;
        }
        const oMove = getSegEndpoints(routes[other.routeId], other.currentSegmentIndex, other.direction);
        if (oMove && oMove.segId === selfMove.segId && oMove.fromStId === destSt.id) {
          return true;
        }
      }
    }

    // 4. Proactive overtake (`disusul`): a higher-priority train (e.g. KA Jarak Jauh behind KRL, or Express behind Economy)
    //    is closing in behind toward `destSt` in the same direction -> divert onto side platform so it passes straight through!
    if (willStopAtNext || waitsForTrainAhead) {
      for (const other of allTrainValues) {
        if (other.id === selfTrain.id || !other.routeId || !routes[other.routeId]) continue;
        if (other.status !== 'running' && other.status !== 'boarding' && other.status !== 'waiting_signal') {
          continue;
        }
        const otherPrio = getTrainPriority(other);
        if (otherPrio <= selfPriority + 4) continue;
        const oRoute = routes[other.routeId];
        const oMove = getSegEndpoints(oRoute, other.currentSegmentIndex, other.direction);
        if (!oMove) continue;

        // Same incoming segment right behind us (multi-block double track or ready at previous station)
        if (
          oMove.segId === selfMove.segId &&
          oMove.fromStId === selfMove.fromStId &&
          oMove.toStId === destSt.id &&
          (other.status !== 'running' || other.segmentProgress < selfTrain.segmentProgress)
        ) {
          return true;
        }
        // Previous segment approaching `selfMove.fromStId` and continuing onto `selfMove.segId`
        if (other.status === 'running' && oMove.toStId === selfMove.fromStId && other.segmentProgress >= 0.35) {
          const oNext = getSegEndpoints(oRoute, other.currentSegmentIndex + other.direction, other.direction);
          if (oNext && oNext.segId === selfMove.segId && oNext.toStId === destSt.id) {
            return true;
          }
        }
      }
    }

    return false;
  };

  let campaign = prevState.campaign;
  const countFinishedTrip = (train: Trainset, route: Route, delayMin = train.delayMin ?? 0) => {
    campaign = countCampaignTrip(campaign, prevState.stations, route);
    train.tripsCompleted += 1;
    totalTripsCompleted += 1;
    // Dihitung sekali per perjalanan menurut jarak yang sesak, supaya relasi panjang tidak dihukum berkali-kali
    const crowdedShare = Math.min(1, (train.crowdedKm ?? 0) / Math.max(1, route.totalDistanceKm));
    train.crowdedKm = undefined;
    if (crowdedShare >= 0.05) {
      applyRepDelta(-CROWDED_TRIP_REP_PENALTY * crowdedShare, `Kabin ${train.name} terlalu sesak`, 'fare');
    }
    finance.todayTrips = (finance.todayTrips ?? 0) + 1;
    route.todayTrips = (route.todayTrips ?? 0) + 1;
    route.todayDelayMin = (route.todayDelayMin ?? 0) + Math.max(0, delayMin);
    route.todayClasses = addClassTrip(route.todayClasses, train);
    if (train.maintenance) train.maintenance.tripsSinceDailyCheck += 1;
  };
  let contractsCompleted = prevState.contractsCompleted ?? 0;

  // Helper: Start a scheduled or auto-triggered Depot (Habis Dinas / P1-P12) or Balai Yasa (PA) service
  const tryEnterMaintenanceBay = (
    train: Trainset,
    activeRoute: Route | null,
    explicitKind?: MaintenanceKind
  ): boolean => {
    const mEval = evaluateTrainMaintenance(train, nextSimSec);
    const serviceKind: MaintenanceKind =
      explicitKind ?? mEval.recommendedKind ?? mEval.periodic.kind;
    const spec = getMaintenanceTierSpec(serviceKind, train.locoSpecId);
    const isBalaiYasa = spec.facility === 'balai_yasa';
    if (isBalaiYasa && !canOverhaulTrain(prevState, train)) return false;
    const maxSlots = isBalaiYasa ? getBalaiYasaSlots(prevState) : fuel.serviceSlots;
    const activeInFacility = Object.values(trainsets).filter((t) => {
      if (t.status !== 'maintenance') return false;
      const fac = t.maintenance?.activeServiceFacility ?? 'depot';
      return isBalaiYasa ? fac === 'balai_yasa' : fac !== 'balai_yasa';
    }).length;
    if (activeInFacility >= maxSlots || cash < spec.costRp) return false;

    cash -= spec.costRp;
    finance.todayMaintenanceCost += spec.costRp;
    if (activeRoute) {
      activeRoute.totalMaintenanceCost = (activeRoute.totalMaintenanceCost ?? 0) + spec.costRp;
      activeRoute.todayMaintenanceCost = (activeRoute.todayMaintenanceCost ?? 0) + spec.costRp;
    }
    const baseMaint = ensureTrainMaintenanceState(train, nextSimSec);
    const byName = isBalaiYasa
      ? isElectricEmuTrain(train)
        ? 'Balai Yasa Manggarai'
        : resolveNearestUnlockedBalaiYasa(prevState, train.lastStationId).name
      : null;
    train.maintenance = {
      ...baseMaint,
      activeServiceKind: serviceKind,
      activeServiceFacility: spec.facility,
      activeBalaiYasaName: byName,
    };
    train.status = 'maintenance';
    train.stablingLocation = isBalaiYasa ? 'balai_yasa' : 'depot';
    train.stagingStationId = null;
    train.assignedPlatformTrack = null;
    train.currentSpeedKmh = 0;
    train.targetSpeedKmh = 0;
    train.motionPhase = 'stopped';
    train.tripDepartureSimSec = undefined;
    train.timerSimSec = spec.durationSec;
    train.passengersOnboard = { economy: 0, executive: 0, luxury: 0 };
    train.passengerManifest = [];
    train.pendingTransition = null;
    const stName = prevState.stations[train.lastStationId]?.name ?? train.lastStationId;
    newsLog = addNews(
      newsLog,
      nextSimSec,
      isBalaiYasa
        ? `Overhaul PA Dimulai: ${formatTrainServiceLabel(prevState, train)}`
        : `Perawatan ${spec.shortLabel} Dimulai: ${formatTrainServiceLabel(prevState, train)}`,
      isBalaiYasa
        ? `Tiba di ${stName} & ditransfer otomatis ke ${byName} (estimasi ${Math.round(spec.durationSec / 3600)} jam sim).`
        : `Tiba di ${stName} & masuk Bengkel Depo untuk ${spec.label} (${Math.round(spec.durationSec / 3600)} jam sim).`,
      'info'
    );
    return true;
  };

  // Step 0: Self-Healing Wrong-Track / Junction-Stack Reconciler (User-Policy-First!)
  // Automatically cleans up any stationary `waiting_signal` train left sitting on a track that violates
  // the user's Layer 3 policy, violates directional/service separation, exceeds station track count
  // (legacy phantom Track 5), or was stacked on a pure junction wesel (`isJunctionNode: true`).
  const evacuatedDirKeys = new Set<string>();
  for (const t of allTrainValues) {
    if (
      t.status !== 'waiting_signal' ||
      (typeof t.signalStopProgress === 'number' && t.signalStopProgress > 0.02) ||
      !t.routeId ||
      !routes[t.routeId]
    ) {
      continue;
    }
    const curSt = prevState.stations[t.lastStationId];
    if (!curSt) continue;
    const tRoute = routes[t.routeId];
    const mv = getSegEndpoints(tRoute, t.currentSegmentIndex, t.direction);
    const seg = mv ? prevState.segments[mv.segId] : undefined;
    if (!mv || !seg) continue;

    // 0a. Train stuck stationary at a pure junction wesel (e.g. JNC_BKST_BKS_254): clear immediately when block 0 is free!
    if (curSt.isJunctionNode) {
      const dKey = getBlockDirectionKey(seg, mv.fromStId, isTrainKrlCorridorUser(t, tRoute));
      const blk0 = tickOccupiedBlocks.get(getBlockKey(mv.segId, dKey, 0));
      const k = `${mv.segId}:${dKey}`;
      if ((!blk0 || blk0.trainId === t.id) && !evacuatedDirKeys.has(k)) {
        deadlockBypassTrainIds.add(t.id);
        evacuatedDirKeys.add(k);
      }
      continue;
    }

    const assignedTrk = t.assignedPlatformTrack;
    if (assignedTrk == null) continue;
    const totalPlats = getStationPlatformCount(curSt);
    const prevInto = getSegEndpoints(tRoute, t.currentSegmentIndex - t.direction, t.direction);
    const realNext = findNextRealStationId(prevState, tRoute, curSt.id, mv.toStId, t.direction);
    const depAxis = resolveDepartureAxisSign(prevState, mv.fromStId, mv.toStId, t.direction);
    const curPol = resolveStationPlatformPolicy(
      prevState,
      curSt,
      t,
      tRoute,
      depAxis,
      mv.segId,
      true,
      false,
      curSt.id === tRoute.stationIds[0] || curSt.id === tRoute.stationIds[tRoute.stationIds.length - 1],
      mv.toStId,
      prevInto?.segId,
      realNext
    );
    const hardForb = curPol.isStrictUserPolicy
      ? new Set<number>()
      : getStationHardForbiddenTracks(curSt, t, tRoute);
    const onWrongTrack =
      assignedTrk > totalPlats ||
      assignedTrk < 1 ||
      Boolean(curPol.forbiddenTracks?.has(assignedTrk)) ||
      hardForb.has(assignedTrk);
    if (!onWrongTrack) continue;

    // Try shifting onto a free legal track at the SAME station first (zero teleport, strict policy compliance!)
    const occCur = getStationPlatformOccupancy(trainsets, curSt.id, t.id);
    const resCur = tickReservedPlatforms.get(curSt.id);
    let shiftedTrack: number | null = null;
    for (const legal of curPol.preferredOrder) {
      if (legal < 1 || legal > totalPlats) continue;
      if (curPol.forbiddenTracks?.has(legal) || hardForb.has(legal)) continue;
      if (!occCur.has(legal) && !(resCur && resCur.has(legal))) {
        shiftedTrack = legal;
        break;
      }
    }
    if (shiftedTrack !== null) {
      t.assignedPlatformTrack = shiftedTrack;
      continue;
    }

    // Otherwise if the outgoing forward block 0 is clear, evacuate OFF the stolen track immediately
    // (releases blocked tracks for the rightful service/direction in 1 tick!).
    const dKey = getBlockDirectionKey(seg, mv.fromStId, isTrainKrlCorridorUser(t, tRoute));
    const blk0 = tickOccupiedBlocks.get(getBlockKey(mv.segId, dKey, 0));
    const k = `${mv.segId}:${dKey}`;
    if ((!blk0 || blk0.trainId === t.id) && !evacuatedDirKeys.has(k)) {
      deadlockBypassTrainIds.add(t.id);
      evacuatedDirKeys.add(k);
    }
  }

  // Automatic PPKA Deadlock Resolver (AND/OR Wait-For Graph):
  // Detects genuine mutual lock cycles (e.g., ANTRE BLOK <-> ANTRE PERON across single/double-track corridors)
  // and resolves them cleanly & physically while strictly honoring User Layer 3 Policies & directional tracks!
  const waitingSignalCount = allTrainValues.reduce(
    (cnt, t) => (t.status === 'waiting_signal' ? cnt + 1 : cnt),
    0
  );
  const deadlockedTrainIds =
    waitingSignalCount >= 2
      ? detectDeadlockedTrains(
          { stations: prevState.stations, segments: prevState.segments, routes, trainsets },
          tickOccupiedBlocks,
          tickReservedPlatforms
        )
      : new Set<string>();
  // Prolonged Anti-Gridlock Escalation: if any train has been stuck in `platform_queue` or `crossing`
  // for >= 18 sim minutes (e.g. cascading BLB ripple along 2-track corridors like JAKK-BOO),
  // include it for PPKA relief so chains never freeze infinitely!
  for (const t of allTrainValues) {
    if (
      t.status === 'waiting_signal' &&
      (t.signalHoldReason === 'platform_queue' || t.signalHoldReason === 'crossing') &&
      t.routeId &&
      routes[t.routeId] &&
      typeof t.signalQueueEnteredSimSec === 'number' &&
      nextSimSec - t.signalQueueEnteredSimSec >= 18 * 60
    ) {
      deadlockedTrainIds.add(t.id);
    }
  }
  if (deadlockedTrainIds.size > 0) {
    // Step 1: Shunt any idle `waiting_schedule` (>3m) or `parked` train occupying a platform at a station
    // targeted by a deadlocked train back to Depo if that station supports Depo stabling.
    const congestedTargetStations = new Set<string>();
    for (const dId of deadlockedTrainIds) {
      const dt = trainsets[dId];
      if (!dt?.routeId || !routes[dt.routeId]) continue;
      const mv = getSegEndpoints(routes[dt.routeId], dt.currentSegmentIndex, dt.direction);
      if (mv) congestedTargetStations.add(mv.toStId);
    }
    for (const stId of congestedTargetStations) {
      const st = prevState.stations[stId];
      if (!st) continue;
      const occ = getStationPlatformOccupancy(trainsets, stId);
      const stablingTracks = getStationStablingTracks(stId);
      for (const [occTrack, occupant] of occ) {
        // Trainsets on a stabling track block nobody
        if (stablingTracks.includes(occTrack)) continue;
        if (
          !(
            (occupant.status === 'waiting_schedule' && occupant.timerSimSec > 180) ||
            occupant.status === 'parked'
          )
        ) {
          continue;
        }
        // Short layover (<= 2h): relocate onto an open nearby station platform instead of shunting to Depo!
        if (
          occupant.status === 'waiting_schedule' &&
          !shouldTrainBeInDepot(occupant, st, nextSimSec)
        ) {
          const occRoute = occupant.routeId ? routes[occupant.routeId] : undefined;
          const nearby = findNearbyStagingStationPlatform(
            prevState,
            trainsets,
            st.id,
            occupant,
            occRoute,
            tickReservedPlatforms
          );
          if (nearby) {
            occupant.stablingLocation = 'station_platform';
            occupant.stablingDepotStationId = null;
            occupant.stagingStationId = nearby.station.id;
            occupant.assignedPlatformTrack = nearby.track;
            reserveStationPlatform(nearby.station.id, nearby.track);
            continue;
          }
        }
        const occIsKrl = isElectricEmuTrain(occupant);
        if (!occIsKrl && !stationSupportsDepotStabling(st, false) && !stationUsesRemoteDepot(st.id)) continue;
        const effDepot = resolveEffectiveDepotStation(prevState.stations, st.id, occIsKrl);
        if (!effDepot) continue;
        occupant.stablingLocation = 'depot';
        occupant.stablingDepotStationId = effDepot.id !== st.id ? effDepot.id : null;
        occupant.stagingStationId = null;
        occupant.assignedPlatformTrack = null;
      }
    }

    // Step 2: Grant policy-compliant entry to deadlocked mid-track `platform_queue` trains ONLY onto
    // a free track permitted by User Layer 3 Policy & directional separation (NEVER steal another
    // service's or opposite direction's track, and NEVER create phantom Track > totalPlats!).
    const stalledHomeTrains = Array.from(deadlockedTrainIds)
      .map((id) => trainsets[id])
      .filter(
        (t): t is Trainset =>
          Boolean(
            t &&
              t.status === 'waiting_signal' &&
              t.signalHoldReason === 'platform_queue' &&
              typeof t.signalStopProgress === 'number' &&
              t.signalStopProgress > 0.02 &&
              t.routeId &&
              routes[t.routeId]
          )
      )
      .sort(
        (a, b) =>
          (a.signalQueueEnteredSimSec ?? nextSimSec) - (b.signalQueueEnteredSimSec ?? nextSimSec) ||
          getTrainPriority(b) - getTrainPriority(a)
      );

    for (const stalled of stalledHomeTrains) {
      const stRoute = routes[stalled.routeId!];
      const mv = getSegEndpoints(stRoute, stalled.currentSegmentIndex, stalled.direction);
      if (!mv) continue;
      const destSt = prevState.stations[mv.toStId];
      if (!destSt) continue;
      if (destSt.isJunctionNode) {
        stalled.status = 'running';
        stalled.signalHoldReason = undefined;
        stalled.signalBlockedByTrain = undefined;
        stalled.signalBlockedSegId = undefined;
        stalled.signalStopProgress = null;
        stalled.signalQueueEnteredSimSec = undefined;
        stalled.signalQueuePosition = undefined;
        stalled.activeSignalAspect = 'green';
        stalled.motionPhase = 'accelerating';
        continue;
      }
      const totalPlats = getStationPlatformCount(destSt);
      const nextAfter = getSegEndpoints(stRoute, stalled.currentSegmentIndex + stalled.direction, stalled.direction);
      const nextReal = findNextRealStationId(prevState, stRoute, destSt.id, nextAfter?.toStId, stalled.direction);
      const appAxis = resolveApproachAxisSign(prevState, mv.fromStId, mv.toStId, stalled.direction);
      const isTermStalled =
        (stalled.direction === 1 && stalled.currentSegmentIndex >= stRoute.segmentIds.length - 1) ||
        (stalled.direction === -1 && stalled.currentSegmentIndex <= 0);
      const willStopStalled =
        isTermStalled || getRouteStopStationIds(stRoute).includes(destSt.id);
      let reliefTrack = allocateSmartStationPlatformTrack(
        prevState,
        trainsets,
        destSt,
        stalled,
        stRoute,
        appAxis,
        nextAfter?.segId ?? mv.segId,
        willStopStalled,
        true,
        isTermStalled,
        tickReservedPlatforms.get(destSt.id),
        null,
        nextAfter?.toStId,
        true,
        false,
        mv.segId,
        nextReal
      );
      // Last-resort emergency passing-siding relief (`trk > totalPlats`, NEVER stealing another
      // service's or user-policy real platform `1..totalPlats`!) ONLY when a genuine mutual gridlock
      // fills 100% of a non-strict-user-policy station AND blocks both open-line directions!
      if (reliefTrack === null) {
        const stalledPol = resolveStationPlatformPolicy(
          prevState,
          destSt,
          stalled,
          stRoute,
          appAxis,
          nextAfter?.segId ?? mv.segId,
          willStopStalled,
          true,
          isTermStalled,
          nextAfter?.toStId,
          mv.segId,
          nextReal
        );
        const hasAnyUserLayoutRules = Boolean(
          getActiveMapOverrides().stationLayouts[destSt.id]?.trackRoutingRules?.some(
            (r) => (r.preferredTracks?.length ?? 0) > 0 || (r.forbiddenTracks?.length ?? 0) > 0
          )
        );
        const isFixedZoneHub =
          DDT_SMALL_STATION_IDS.has(destSt.id) ||
          destSt.id === 'BKS' ||
          destSt.id === 'CKR' ||
          destSt.id === 'JNG';
        if (!stalledPol.isStrictUserPolicy && !hasAnyUserLayoutRules && !isFixedZoneHub) {
          const occDest = getStationPlatformOccupancy(trainsets, destSt.id, stalled.id);
          const resDest = tickReservedPlatforms.get(destSt.id);
          for (let trk = totalPlats + 1; trk <= Math.max(totalPlats + 4, 8); trk++) {
            if (!occDest.has(trk) && !(resDest && resDest.has(trk))) {
              reliefTrack = trk;
              break;
            }
          }
        }
      }
      if (reliefTrack !== null) {
        stalled.approachingPlatformTrack = reliefTrack;
        reserveStationPlatform(destSt.id, reliefTrack);
        stalled.status = 'running';
        stalled.signalHoldReason = undefined;
        stalled.signalBlockedByTrain = undefined;
        stalled.signalBlockedSegId = undefined;
        stalled.signalStopProgress = null;
        stalled.signalQueueEnteredSimSec = undefined;
        stalled.signalQueuePosition = undefined;
        stalled.activeSignalAspect = 'yellow';
        stalled.motionPhase = 'accelerating';
        const segObj = prevState.segments[mv.segId];
        if (segObj) {
          const blkIdx = getProgressBlockIndex(stalled.segmentProgress, getSegmentBlockCount(segObj));
          claimTickBlock(stalled, mv.segId, mv.fromStId, mv.toStId, blkIdx, stalled.segmentProgress);
        }
      }
    }

    // Step 3: Multi-corridor bidirectional station-to-station deadlock breaker:
    // For EVERY distinct `(segId, dirKey)` where a deadlocked stationary train is held while its
    // outgoing block 0 is clear, grant 1 bypass per direction so mutual lock cycles unwind cleanly
    // in parallel (never gated on Step 1/2)!
    const stationHeld = Array.from(deadlockedTrainIds)
      .map((id) => trainsets[id])
      .filter(
        (t): t is Trainset =>
          Boolean(
            t &&
              t.status === 'waiting_signal' &&
              !(typeof t.signalStopProgress === 'number' && t.signalStopProgress > 0.02) &&
              t.routeId &&
              routes[t.routeId]
          )
      )
      .sort(
        (a, b) =>
          (a.signalQueueEnteredSimSec ?? nextSimSec) - (b.signalQueueEnteredSimSec ?? nextSimSec) ||
          getTrainPriority(b) - getTrainPriority(a)
      );
    for (const cand of stationHeld) {
      const mv = getSegEndpoints(routes[cand.routeId!], cand.currentSegmentIndex, cand.direction);
      const seg = mv ? prevState.segments[mv.segId] : undefined;
      if (!mv || !seg) continue;
      const dirKey = getBlockDirectionKey(
        seg,
        mv.fromStId,
        isTrainKrlCorridorUser(cand, routes[cand.routeId!])
      );
      const bypassKey = `${mv.segId}:${dirKey}`;
      if (evacuatedDirKeys.has(bypassKey)) continue;
      const occ = tickOccupiedBlocks.get(getBlockKey(mv.segId, dirKey, 0));
      if (!occ || occ.trainId === cand.id) {
        deadlockBypassTrainIds.add(cand.id);
        evacuatedDirKeys.add(bypassKey);
      }
    }
  }

  // Deterministic dispatch ordering:
  // 1) Running trains advance FIRST (releasing blocks & platforms they exit this tick),
  // 2) Signal-queued trains evaluate in strict FIFO + priority anti-starvation queue order (pos 1 -> 2 -> 3...),
  // 3) Ready-to-depart & idle trains process next by priority.
  const getPhaseOrder = (t: Trainset): number =>
    t.status === 'running' ? 0 : t.status === 'waiting_signal' ? 1 : 2;
  const orderedTrains = Object.values(trainsets).sort((a, b) => {
    const pa = getPhaseOrder(a);
    const pb = getPhaseOrder(b);
    if (pa !== pb) return pa - pb;
    if (pa === 1) {
      const ba = deadlockBypassTrainIds.has(a.id) ? 0 : 1;
      const bb = deadlockBypassTrainIds.has(b.id) ? 0 : 1;
      if (ba !== bb) return ba - bb;
      const qa = tickSignalQueues.get(a.id)?.position ?? 999;
      const qb = tickSignalQueues.get(b.id)?.position ?? 999;
      if (qa !== qb) return qa - qb;
    }
    return getTrainPriority(b) - getTrainPriority(a);
  });

  // 3. Advance every trainset
  for (const train of orderedTrains) {
    const metrics = computeConsistMetrics(
      train.locoSpecId,
      train.carriageSpecIds,
      540,
      train.carriageConfigs,
      train.secondaryLocoSpecId
    );
    const trainIsFreight = metrics.serviceType === 'freight';
    train.maintenance = { ...ensureTrainMaintenanceState(train, prevSimSec) };

    if (train.status === 'maintenance') {
      train.currentSpeedKmh = 0;
      train.targetSpeedKmh = 0;
      train.motionPhase = 'stopped';
      train.stablingLocation =
        train.maintenance.activeServiceFacility === 'balai_yasa' ? 'balai_yasa' : 'depot';
      train.assignedPlatformTrack = null;
      train.timerSimSec -= dtSimSec;
      if (train.timerSimSec <= 0) {
        const completedKind: MaintenanceKind =
          train.maintenance.activeServiceKind ?? 'P1';
        const completedSpec = getMaintenanceTierSpec(completedKind, train.locoSpecId);
        const completedByName = train.maintenance.activeBalaiYasaName;
        train.maintenance = applyMaintenanceCompletion(
          train.maintenance,
          completedKind,
          nextSimSec
        );
        train.timerSimSec = 0;
        train.condition = 100;
        train.activeDutyHours = 0;
        train.wearAlertLevel = 'none';
        train.breakdownSinceSimSec = undefined;
        train.assignedRescueUnitId = null;
        train.delayMin = 0;
        train.tripDepartureSimSec = undefined;

        const mRoute = train.routeId ? routes[train.routeId] : null;
        if (mRoute && mRoute.active && mRoute.segmentIds.length > 0) {
          const picked = pickNextRosteredDeparture(
            routes,
            train,
            train.lastStationId,
            nextSimSec,
            trainsets,
            prevState.stations
          );
          if (picked) {
            train.routeId = picked.route.id;
            train.direction = picked.direction;
            train.currentSegmentIndex = picked.startSegIdx;
            train.segmentProgress = 0;
            train.status = picked.slot.alignedToSlot ? 'waiting_schedule' : 'turnaround';
            train.timerSimSec = picked.slot.waitSimSec;
            train.scheduledDepartureMin = picked.slot.departureMin;
            train.currentTripNo = picked.slot.tripNo;
            train.assignedSlotId = picked.slotId;
            train.claimedDepartureSimSec = nextSimSec + picked.slot.waitSimSec;
          } else {
            const nextSlot = getNextGapekaDeparture(mRoute, nextSimSec, train.direction, mRoute.turnaroundMin);
            train.segmentProgress = 0;
            train.status = nextSlot.alignedToSlot ? 'waiting_schedule' : 'turnaround';
            train.timerSimSec = nextSlot.waitSimSec;
            train.scheduledDepartureMin = nextSlot.departureMin;
            train.currentTripNo = nextSlot.tripNo;
            train.assignedSlotId = `${train.direction === 1 ? 'out' : 'ret'}_${nextSlot.tripNo}`;
            train.claimedDepartureSimSec = nextSimSec + nextSlot.waitSimSec;
          }
        } else {
          train.status = 'parked';
          train.timerSimSec = 0;
        }
        newsLog = addNews(
          newsLog,
          nextSimSec,
          completedKind === 'PA'
            ? `${formatTrainServiceLabel(prevState, train)} Selesai Overhaul PA`
            : `${formatTrainServiceLabel(prevState, train)} Selesai ${completedSpec.shortLabel}`,
          completedKind === 'PA'
            ? `Selesai overhaul di ${completedByName ?? 'Balai Yasa Yogyakarta'}; seluruh siklus berkala & PA di-reset prima.`
            : train.scheduledDepartureMin !== undefined && train.status === 'waiting_schedule'
              ? `${completedSpec.label} selesai & siap berangkat sesuai GAPEKA pukul ${formatMinutesHHMM(train.scheduledDepartureMin)} WIB.`
              : `${completedSpec.label} selesai; rangkaian prima dan siap melayani penumpang.`,
          'good'
        );
      }
      continue;
    }

    if (
      train.status === 'parked' ||
      train.status === 'turnaround' ||
      train.status === 'waiting_schedule'
    ) {
      train.dailyRestMin = Number(((train.dailyRestMin ?? 0) + dtSimSec / 60).toFixed(1));
    }

    // Physical Depot <-> Station Shunting Run (Langsir 30 Menit Sebelum Berangkat & Pulang ke Depo Pasca Dinas!)
    if (train.activeShuntRun) {
      const shunt = { ...train.activeShuntRun };
      train.activeShuntRun = shunt;
      const shuntRoute = train.routeId ? routes[train.routeId] : undefined;
      const shuntCurSt = prevState.stations[train.lastStationId];

      if (train.status === 'waiting_schedule' || train.status === 'turnaround') {
        train.timerSimSec = Math.max(0, train.timerSimSec - dtSimSec);
      }

      // If heading back to depot (`station_to_depot`) but schedule changes so departure is <= 30m away, reverse straight back to station!
      if (
        shunt.kind === 'station_to_depot' &&
        shuntCurSt &&
        (train.status === 'waiting_schedule' || train.status === 'turnaround') &&
        !shouldTrainBeInDepot(train, shuntCurSt, nextSimSec)
      ) {
        const revStations = [...shunt.pathStationIds].reverse();
        const revSegments = [...shunt.pathSegmentIds].reverse();
        const revIdx = Math.max(0, revSegments.length - 1 - shunt.currentPathIndex);
        shunt.kind = 'depot_to_station';
        shunt.fromStationId = shunt.toStationId;
        shunt.toStationId = shuntCurSt.id;
        shunt.pathStationIds = revStations;
        shunt.pathSegmentIds = revSegments;
        shunt.currentPathIndex = revIdx;
        shunt.segmentProgress = Math.max(0, Math.min(1, 1 - shunt.segmentProgress));
      }

      const needToDockNow =
        shunt.kind === 'depot_to_station' &&
        (train.status === 'waiting_schedule' || train.status === 'turnaround') &&
        train.timerSimSec <= 0;

      // Realistic push-pull cab-change pause when reversing direction at a terminus/junction (maju masuk -> berhenti -> mundur keluar!)
      if (!needToDockNow && shunt.reversalPauseSec && shunt.reversalPauseSec > 0) {
        shunt.reversalPauseSec = Math.max(0, shunt.reversalPauseSec - dtSimSec);
        train.stablingLocation = 'on_track';
        train.assignedPlatformTrack = null;
        train.currentSpeedKmh = 0;
        train.targetSpeedKmh = 0;
        train.motionPhase = 'stopped';
        continue;
      }

      let remDistKm = ((shunt.speedKmh || 45) * dtSimSec) / 3600;
      let arrived = needToDockNow || shunt.pathSegmentIds.length === 0;
      let hitReversalStop = false;
      while (!arrived && remDistKm > 0 && shunt.currentPathIndex < shunt.pathSegmentIds.length) {
        const sSegId = shunt.pathSegmentIds[shunt.currentPathIndex];
        const sSeg = prevState.segments[sSegId];
        const sLenKm = Math.max(0.4, sSeg?.distanceKm ?? 2.5);
        const distLeftKm = (1 - shunt.segmentProgress) * sLenKm;
        if (remDistKm >= distLeftKm) {
          remDistKm -= distLeftKm;
          const prevIdx = shunt.currentPathIndex;
          shunt.currentPathIndex++;
          shunt.segmentProgress = 0;
          if (shunt.currentPathIndex >= shunt.pathSegmentIds.length) {
            arrived = true;
          } else {
            // Check if switching from leg `prevIdx` -> `prevIdx+1` reverses direction (e.g. terminus JAKK or switchback!)
            const midStId = shunt.pathStationIds[shunt.currentPathIndex];
            const prevFrom = prevState.stations[shunt.pathStationIds[prevIdx]];
            const midSt = prevState.stations[midStId];
            const nextTo = prevState.stations[shunt.pathStationIds[shunt.currentPathIndex + 1]];
            let isReversal = midStId === 'JAKK';
            if (!isReversal && prevFrom && midSt && nextTo) {
              const v1x = midSt.lng - prevFrom.lng;
              const v1y = midSt.lat - prevFrom.lat;
              const v2x = nextTo.lng - midSt.lng;
              const v2y = nextTo.lat - midSt.lat;
              const l1 = Math.hypot(v1x, v1y);
              const l2 = Math.hypot(v2x, v2y);
              if (l1 > 1e-6 && l2 > 1e-6 && (v1x * v2x + v1y * v2y) / (l1 * l2) < 0.15) {
                isReversal = true;
              }
            }
            if (isReversal) {
              shunt.reversalPauseSec = 15; // Brief 15s realistic push-pull cab reversal at station platform!
              hitReversalStop = true;
              break;
            }
          }
        } else {
          shunt.segmentProgress = Math.min(1, shunt.segmentProgress + remDistKm / sLenKm);
          remDistKm = 0;
        }
      }
      if (hitReversalStop) {
        train.stablingLocation = 'on_track';
        train.assignedPlatformTrack = null;
        train.currentSpeedKmh = 0;
        train.targetSpeedKmh = 0;
        train.motionPhase = 'stopped';
        continue;
      }

      if (arrived) {
        train.activeShuntRun = null;
        train.currentSpeedKmh = 0;
        train.targetSpeedKmh = 0;
        train.motionPhase = 'stopped';
        if (shunt.kind === 'depot_to_station') {
          const destSt = prevState.stations[shunt.toStationId];
          train.stablingLocation = 'station_platform';
          train.stablingDepotStationId = null;
          train.stagingStationId = null;
          if (destSt) {
            const mvObj = shuntRoute
              ? getSegEndpoints(shuntRoute, train.currentSegmentIndex, train.direction)
              : null;
            const axisSign: 1 | -1 = mvObj
              ? resolveDepartureAxisSign(prevState, mvObj.fromStId, mvObj.toStId, train.direction)
              : train.direction;
            const pol = resolveStationPlatformPolicy(
              prevState,
              destSt,
              train,
              shuntRoute,
              axisSign,
              mvObj?.segId,
              true,
              true,
              true
            );
            train.assignedPlatformTrack =
              allocateSmartStationPlatformTrack(
                prevState,
                trainsets,
                destSt,
                train,
                shuntRoute,
                axisSign,
                mvObj?.segId,
                true,
                true,
                true,
                tickReservedPlatforms.get(destSt.id),
                null,
                mvObj?.toStId,
                true
              ) ?? pol.preferredOrder[0] ?? 1;
            newsLog = addNews(
              newsLog,
              nextSimSec,
              `Tiba Langsir → Jalur ${train.assignedPlatformTrack}: ${formatTrainServiceLabel(prevState, train)}`,
              `Rangkaian tiba dari Depo ${prevState.stations[shunt.fromStationId]?.name ?? shunt.fromStationId} di Peron Jalur ${train.assignedPlatformTrack} Stasiun ${destSt.name}.`,
              'info'
            );
          }
          // If timer already reached 0 while shunting, let this tick proceed straight into scheduled departure!
          if (train.timerSimSec > 0) {
            continue;
          }
        } else {
          train.stablingLocation = 'depot';
          train.stablingDepotStationId =
            shunt.toStationId !== train.lastStationId ? shunt.toStationId : null;
          train.stagingStationId = null;
          train.assignedPlatformTrack = null;
          continue;
        }
      } else {
        train.stablingLocation = 'on_track';
        train.assignedPlatformTrack = null;
        const maxShuntSpd = shunt.speedKmh || 45;
        const totalSegs = Math.max(1, shunt.pathSegmentIds.length);
        const overallFrac = Math.max(
          0,
          Math.min(1, (shunt.currentPathIndex + shunt.segmentProgress) / totalSegs)
        );
        let liveShuntSpd = maxShuntSpd;
        let phase: TrainMotionPhase = 'cruising';
        if (overallFrac < 0.15) {
          liveShuntSpd = Math.round(18 + (maxShuntSpd - 18) * (overallFrac / 0.15));
          phase = 'accelerating';
        } else if (overallFrac > 0.85) {
          liveShuntSpd = Math.round(maxShuntSpd - (maxShuntSpd - 18) * ((overallFrac - 0.85) / 0.15));
          phase = 'decelerating';
        }
        train.currentSpeedKmh = liveShuntSpd;
        train.targetSpeedKmh = phase === 'decelerating' ? 18 : maxShuntSpd;
        train.motionPhase = phase;
        continue;
      }
    }

    if (train.status === 'parked') {
      if (train.stablingLocation === 'balai_yasa' || train.manualStopAtStation) continue;
      const parkedSt = prevState.stations[train.lastStationId];
      const parkedIsKrl = isElectricEmuTrain(train);
      if (
        parkedSt &&
        (parkedIsKrl || stationSupportsDepotStabling(parkedSt, false) || stationUsesRemoteDepot(parkedSt.id))
      ) {
        const effDepot = resolveEffectiveDepotStation(prevState.stations, parkedSt.id, parkedIsKrl);
        if (
          train.stablingLocation === 'station_platform' &&
          effDepot &&
          effDepot.id !== parkedSt.id
        ) {
          const shuntPath = findShortestUnlockedPath(prevState, parkedSt.id, effDepot.id);
          if (shuntPath && shuntPath.segmentIds.length > 0) {
            train.activeShuntRun = {
              kind: 'station_to_depot',
              fromStationId: parkedSt.id,
              toStationId: effDepot.id,
              pathStationIds: shuntPath.stationIds,
              pathSegmentIds: shuntPath.segmentIds,
              currentPathIndex: 0,
              segmentProgress: 0,
              speedKmh: 45,
              startedSimSec: nextSimSec,
            };
            train.stablingLocation = 'on_track';
            train.assignedPlatformTrack = null;
            train.currentSpeedKmh = 45;
            train.targetSpeedKmh = 45;
            train.motionPhase = 'cruising';
            continue;
          }
        }
        train.stablingLocation = 'depot';
        train.stablingDepotStationId = effDepot && effDepot.id !== parkedSt.id ? effDepot.id : null;
        train.stagingStationId = null;
        train.assignedPlatformTrack = null;
      } else if (parkedSt) {
        train.stablingLocation = 'station_platform';
        train.stablingDepotStationId = null;
        train.stagingStationId = null;
        const isStabled = getStationStablingTracks(parkedSt.id).includes(train.assignedPlatformTrack ?? 0);
        const stablingTrack = isStabled
          ? null
          : findFreeStablingTrack(
              parkedSt,
              trainsets,
              train,
              undefined,
              undefined,
              tickReservedPlatforms.get(parkedSt.id)
            );
        if (stablingTrack !== null) {
          train.assignedPlatformTrack = stablingTrack;
          reserveStationPlatform(parkedSt.id, stablingTrack);
        } else if (!train.assignedPlatformTrack) {
          const parkedPol = resolveStationPlatformPolicy(
            prevState,
            parkedSt,
            train,
            undefined,
            1,
            undefined,
            true,
            true,
            true
          );
          train.assignedPlatformTrack =
            allocateSmartStationPlatformTrack(
              prevState,
              trainsets,
              parkedSt,
              train,
              undefined,
              1,
              undefined,
              true,
              true,
              true
            ) ?? parkedPol.preferredOrder[0] ?? 1;
        }
      }
      continue;
    }

    // Tiered Delay Compensation Check (Default: 2-6h Snack, 6-12h Meal, >12h Full Ticket Refund)
    if ((train.delayMin ?? 0) >= financialPolicy.delaySnackMinHours * 60) {
      const tRoute = train.routeId ? routes[train.routeId] : null;
      const fallbackPax =
        train.passengersOnboard.economy +
        train.passengersOnboard.executive +
        train.passengersOnboard.luxury;
      const delayStep = computeDelayCompensationStep(
        train.passengerManifest ?? [],
        fallbackPax,
        tRoute?.fares.economy ?? 95_000,
        train.delayMin ?? 0,
        train.delayCompTierPaid ?? 0,
        financialPolicy
      );
      if (delayStep.nextTier > (train.delayCompTierPaid ?? 0) && delayStep.cost > 0) {
        train.delayCompTierPaid = delayStep.nextTier;
        if (delayStep.nextTier === 3) train.delayRefundPaidAtSimSec = nextSimSec;
        cash -= delayStep.cost;
        finance.todayCompensationCost = (finance.todayCompensationCost ?? 0) + delayStep.cost;
        recordRouteCompensation(tRoute, delayStep.cost);
        newsLog = addNews(
          newsLog,
          nextSimSec,
          `Kompensasi Delay (${Math.floor((train.delayMin ?? 0) / 60)}j): ${train.name}`,
          `${delayStep.label} untuk ${delayStep.paxCount} penumpang (Rp ${(delayStep.cost / 1_000_000).toFixed(1)} jt).`,
          'warn'
        );
      }
    }

    // Prolonged BLB (Berhenti Luar Biasa) Escalation Tracker
    if (train.status === 'breakdown') {
      const startedAt = train.breakdownSinceSimSec ?? prevSimSec;
      train.breakdownSinceSimSec = startedAt;
      const prevBrokenHours = Math.max(0, (prevSimSec - startedAt) / 3600);
      const nextBrokenHours = Math.max(0, (nextSimSec - startedAt) / 3600);
      train.delayMin = (train.delayMin ?? 0) + dtSimSec / 60;
      train.delayCauses = recordDelayCause(
        train.delayCauses,
        'hazard_blb',
        dtSimSec / 60,
        'Berhenti Luar Biasa (BLB)',
        train.blbSummary,
        prevState.stations[train.lastStationId]?.code
      );
      const rescueActive = Boolean(
        train.assignedRescueUnitId && rescueUnits[train.assignedRescueUnitId]?.status !== 'standby'
      );

      const prevBucket = Math.floor(prevBrokenHours / 6);
      const nextBucket = Math.floor(nextBrokenHours / 6);
      if (nextBucket > prevBucket && !rescueActive && train.blbReason !== 'earthquake') {
        const hrs = nextBucket * 6;
        const tRouteName = (train.routeId ? routes[train.routeId]?.name : null) ?? 'Lintas';
        recordOtpEvent(
          train.id,
          train.name,
          tRouteName,
          train.delayMin ?? hrs * 60,
          0,
          'incident',
          `BLB tanpa penanganan ${hrs} jam`
        );
        applyRepDelta(-1.5, `${train.name} BLB tanpa penanganan selama ${hrs} jam`, 'incident');
        newsLog = addNews(
          newsLog,
          nextSimSec,
          `BLB BERKEPANJANGAN (${hrs} Jam): ${train.name}`,
          `Rangkaian belum dievakuasi! Kirim Kereta Penolong (NR) atau alihkan rute perjalanan.`,
          'alert'
        );
        if (emitVisualEvents) cues.push('alert');
      }
      continue;
    }

    // Track cumulative active duty hours worked since last depot maintenance
    const dtHours = dtSimSec / 3600;
    const prevDutyHours = train.activeDutyHours ?? 0;
    train.activeDutyHours = Number((prevDutyHours + dtHours).toFixed(3));
    // Under the 3-tier maintenance model, stationary/idling trains do NOT suffer daily wear % decay.
    // Keep legacy condition field synced from overdue evaluation.
    const preMaintEval = evaluateTrainMaintenance(train, nextSimSec);
    train.condition = preMaintEval.derivedConditionCompat;

    const route = train.routeId ? routes[train.routeId] : null;
    if (!route || !route.active || route.segmentIds.length === 0) {
      train.status = 'parked';
      continue;
    }

    const currentMove = getSegEndpoints(route, train.currentSegmentIndex, train.direction);
    if (!currentMove) continue;
    const currentSegId = currentMove.segId;
    const currentSeg = prevState.segments[currentSegId];
    if (!currentSeg) continue;
    const myPriority = getTrainPriority(train);

    const isEmu = Boolean(metrics.isElectricEmu);
    const locoTankCap = getLocoFuelCapacityL(train.locoSpecId);
    let onboardFuel = isEmu ? 0 : getTrainOnboardFuelL(train);
    train.fuelLiters = isEmu ? 0 : Number(onboardFuel.toFixed(1));

    const tryRefuelFromDepot = (minRequiredL: number, forceFullTopUp: boolean): boolean => {
      if (isEmu) return true;
      if (forceFullTopUp || onboardFuel < minRequiredL || onboardFuel < locoTankCap * 0.35) {
        const spaceL = Math.max(0, locoTankCap - onboardFuel);
        const drawL = Math.min(spaceL, fuel.currentLiters);
        if (drawL > 0) {
          fuel.currentLiters = Math.max(0, fuel.currentLiters - drawL);
          onboardFuel = Math.min(locoTankCap, onboardFuel + drawL);
          train.fuelLiters = Number(onboardFuel.toFixed(1));
        }
      }
      return onboardFuel >= minRequiredL;
    };

    const beginSegment = (preserveMomentum = false) => {
      const originId = train.direction === 1 ? route.stationIds[0] : route.stationIds.at(-1);
      if (currentMove.fromStId === originId) {
        train.tripDepartureSimSec = nextSimSec;
        train.delayCompTierPaid = 0;
        train.delayRefundPaidAtSimSec = undefined;
        train.delayCauses = [];
        if (typeof train.scheduledDepartureMin === 'number') {
          const simMinNow = (((nextSimSec / 60) % 1440) + 1440) % 1440;
          const lateStartMin = circularMinuteDelta(simMinNow, train.scheduledDepartureMin);
          if (lateStartMin > 1 && lateStartMin <= 360) {
            train.delayCauses = recordDelayCause(
              train.delayCauses,
              'late_departure',
              lateStartMin,
              DELAY_CAUSE_DEFAULT_LABELS.late_departure,
              undefined,
              prevState.stations[originId]?.code ?? originId
            );
          }
        }
      }
      train.departingPlatformTrack = train.assignedPlatformTrack ?? train.departingPlatformTrack ?? 1;
      train.assignedPlatformTrack = null;
      train.approachingPlatformTrack = null;
      train.stagingStationId = null;
      train.status = 'running';
      train.segmentProgress = 0;
      train.currentBlockIndex = 0;
      train.signalStopProgress = null;
      train.signalHoldReason = undefined;
      train.signalBlockedByTrain = undefined;
      train.signalBlockedSegId = undefined;
      train.signalQueueEnteredSimSec = undefined;
      train.signalQueuePosition = undefined;
      train.activeSignalAspect = 'green';
      claimTickBlock(train, currentSegId, currentMove.fromStId, currentMove.toStId, 0, 0);
      if (!preserveMomentum) {
        train.currentSpeedKmh = 0;
        train.motionPhase = 'accelerating';
      }
    };

    const enterSignalHold = (
      segId: string,
      stationId: string,
      hold: { reason: NonNullable<Trainset['signalHoldReason']>; blockedBy: string },
      midTrackStopProgress?: number | null
    ) => {
      const wasAlreadyHolding =
        train.status === 'waiting_signal' &&
        train.signalHoldReason === hold.reason &&
        train.signalBlockedSegId === segId;
      train.status = 'waiting_signal';
      train.currentSpeedKmh = 0;
      train.targetSpeedKmh = 0;
      train.motionPhase = 'stopped';
      train.signalHoldReason = hold.reason;
      train.signalBlockedByTrain = hold.blockedBy;
      train.signalBlockedSegId = segId;
      train.activeSignalAspect = 'red';
      if (typeof midTrackStopProgress === 'number' && midTrackStopProgress > 0.02) {
        train.signalStopProgress = midTrackStopProgress;
        train.segmentProgress = midTrackStopProgress;
        train.stablingLocation = 'on_track';
      } else {
        train.signalStopProgress = null;
      }
      if (!wasAlreadyHolding || train.signalQueueEnteredSimSec === undefined) {
        train.signalQueueEnteredSimSec = nextSimSec;
      }
      train.timerSimSec = 0;
      if (!wasAlreadyHolding) {
        const st = prevState.stations[stationId];
        const segName = prevState.segments[segId]?.name ?? segId;
        newsLog = addNews(
          newsLog,
          nextSimSec,
          `${getSignalHoldLabel(hold.reason)} / ${train.name} di ${st?.code ?? stationId}`,
          `${train.name} tertahan sinyal di ${st?.name ?? stationId} pada lintas ${segName} / ${hold.blockedBy}.`,
          'info'
        );
        if (emitVisualEvents && st) {
          events.push({
            id: `evt_sig_${train.id}_${Math.floor(nextSimSec)}`,
            lat: st.lat,
            lng: st.lng,
            text: getSignalHoldLabel(hold.reason),
            kind: 'boarding',
            createdAtMs: nowRealMs,
          });
        }
      }
    };

    // Auto-resume if waiting for fuel and depot solar is now available to refill locomotive tank
    if (train.status === 'waiting_fuel') {
      const neededLiters = Math.ceil(currentSeg.distanceKm * metrics.fuelPerKmL);
      if (tryRefuelFromDepot(neededLiters, true)) {
        const curDelayMin = train.delayMin ?? 0;
        const routeOriginId = route.stationIds[0];
        const routeTerminusId = route.stationIds[route.stationIds.length - 1];
        const isWaitingAtTerminus =
          train.segmentProgress <= 0.02 &&
          (train.lastStationId === routeOriginId || train.lastStationId === routeTerminusId);

        // If the train missed its default departure slot by >= 45m while waiting for fuel at a terminus,
        // cancel the stale missed trip and resynchronize cleanly to the next default GAPEKA departure slot!
        if (isWaitingAtTerminus && curDelayMin >= 45) {
          const picked = pickNextRosteredDeparture(
            routes,
            train,
            train.lastStationId,
            nextSimSec,
            trainsets,
            prevState.stations
          );
          if (picked) {
            train.routeId = picked.route.id;
            train.direction = picked.direction;
            train.currentSegmentIndex = picked.startSegIdx;
            train.segmentProgress = 0;
            train.status = picked.slot.alignedToSlot ? 'waiting_schedule' : 'turnaround';
            train.timerSimSec = picked.slot.waitSimSec;
            train.scheduledDepartureMin = picked.slot.departureMin;
            train.currentTripNo = picked.slot.tripNo;
            train.assignedSlotId = picked.slotId;
            train.claimedDepartureSimSec = nextSimSec + picked.slot.waitSimSec;
          } else {
            const nextDir: 1 | -1 = train.lastStationId === routeOriginId ? 1 : -1;
            const nextSlot = getNextGapekaDeparture(route, nextSimSec, nextDir, route.turnaroundMin);
            train.direction = nextDir;
            train.currentSegmentIndex = nextDir === 1 ? 0 : Math.max(0, route.segmentIds.length - 1);
            train.segmentProgress = 0;
            train.status = nextSlot.alignedToSlot ? 'waiting_schedule' : 'turnaround';
            train.timerSimSec = nextSlot.waitSimSec;
            train.scheduledDepartureMin = nextSlot.departureMin;
            train.currentTripNo = nextSlot.tripNo;
            train.assignedSlotId = `${nextDir === 1 ? 'out' : 'ret'}_${nextSlot.tripNo}`;
            train.claimedDepartureSimSec = nextSimSec + nextSlot.waitSimSec;
          }
          train.tripDepartureSimSec = undefined;
          train.delayMin = 0;
          train.passengersOnboard = { economy: 0, executive: 0, luxury: 0 };
          newsLog = addNews(
            newsLog,
            nextSimSec,
            `Sinkronisasi Jadwal GAPEKA: ${train.name}`,
            `BBM terisi setelah tertunda ${Math.round(curDelayMin)} mnt. Keberangkatan terlewat dibatalkan & rangkaian menunggu slot normal pukul ${formatMinutesHHMM(train.scheduledDepartureMin ?? 360)} WIB.`,
            'info'
          );
          continue;
        }

        const sigHold = checkBlockEntryClearance(
          train.id,
          currentSegId,
          currentMove.fromStId,
          currentMove.toStId,
          myPriority
        );
        if (sigHold) {
          enterSignalHold(currentSegId, currentMove.fromStId, sigHold);
        } else {
          beginSegment();
          if (emitVisualEvents) cues.push('whistle');
        }
      } else {
        train.delayMin = (train.delayMin ?? 0) + dtSimSec / 60;
        train.delayCauses = recordDelayCause(
          train.delayCauses,
          'fuel',
          dtSimSec / 60,
          DELAY_CAUSE_DEFAULT_LABELS.fuel,
          'Tangki lokomotif / depo kosong',
          prevState.stations[train.lastStationId]?.code
        );
      }
      continue;
    }

    // WAITING AT STATION SIDE PLATFORM OR MID-TRACK SIGNAL (HOME / INTERMEDIATE BLOCK) FOR CLEARANCE
    if (train.status === 'waiting_signal') {
      const qEntry = tickSignalQueues.get(train.id);
      train.signalQueuePosition = qEntry?.position ?? 1;
      train.activeSignalAspect = 'red';

      const isHeldMidTrack =
        typeof train.signalStopProgress === 'number' && train.signalStopProgress > 0.02;

      if (isHeldMidTrack) {
        train.stablingLocation = 'on_track';
        train.currentSpeedKmh = 0;
        train.targetSpeedKmh = 0;
        train.motionPhase = 'stopped';
        const stopProg = train.signalStopProgress!;
        const segBlockCount = getSegmentBlockCount(currentSeg);
        const curBlockIdx = getProgressBlockIndex(stopProg, segBlockCount);
        train.currentBlockIndex = curBlockIdx;

        // Case A: Held outside Destination Home Signal (Sinyal Masuk) waiting for a free platform track
        if (train.signalHoldReason === 'platform_queue') {
          const destSt = prevState.stations[currentMove.toStId];
          const destDouble = destSt ? isDoubleTrackStation(prevState, destSt.id) : false;
          const stopSetQ = new Set(getRouteStopStationIds(route));
          const isTermQ =
            (train.direction === 1 && train.currentSegmentIndex >= route.segmentIds.length - 1) ||
            (train.direction === -1 && train.currentSegmentIndex <= 0);
          const willStopQ =
            isTermQ ||
            stopSetQ.has(currentMove.toStId) ||
            Boolean(train.pendingTransition && train.pendingTransition.targetStationId === currentMove.toStId);
          const mustDivertQ = destSt
            ? shouldDivertForApproach(
                train,
                route,
                currentMove,
                destSt,
                myPriority,
                isTermQ,
                willStopQ
              )
            : false;
          const approachAxisQ = resolveApproachAxisSign(
            prevState,
            currentMove.fromStId,
            currentMove.toStId,
            train.direction
          );
          const destTotalQ = destSt ? getStationPlatformCount(destSt) : 2;
          const nextAfterDestQ = getSegEndpoints(
            route,
            train.currentSegmentIndex + train.direction,
            train.direction
          );
          const isProlongedPlatformQueue =
            typeof train.signalQueueEnteredSimSec === 'number' &&
            nextSimSec - train.signalQueueEnteredSimSec >= 12 * 60;
          const nextRealAfterDestQ = destSt
            ? findNextRealStationId(prevState, route, destSt.id, nextAfterDestQ?.toStId, train.direction)
            : nextAfterDestQ?.toStId;
          let freePlat = destSt
            ? allocateSmartStationPlatformTrack(
                prevState,
                trainsets,
                destSt,
                train,
                route,
                approachAxisQ,
                nextAfterDestQ?.segId ?? currentSegId,
                willStopQ,
                mustDivertQ,
                isTermQ,
                tickReservedPlatforms.get(destSt.id),
                train.approachingPlatformTrack,
                nextAfterDestQ?.toStId,
                true,
                isProlongedPlatformQueue,
                currentSegId,
                nextRealAfterDestQ
              )
            : 1;
          // Preserve an active PPKA emergency passing-loop relief track (> destTotalQ) if still free!
          if (
            freePlat === null &&
            destSt &&
            train.approachingPlatformTrack &&
            train.approachingPlatformTrack > destTotalQ
          ) {
            const occQ = getStationPlatformOccupancy(trainsets, destSt.id, train.id);
            const resQ = tickReservedPlatforms.get(destSt.id);
            if (!occQ.has(train.approachingPlatformTrack) && !(resQ && resQ.has(train.approachingPlatformTrack))) {
              freePlat = train.approachingPlatformTrack;
            }
          }
          if (freePlat !== null && destSt) {
            train.approachingPlatformTrack = freePlat;
            reserveStationPlatform(destSt.id, freePlat);
            train.status = 'running';
            train.signalHoldReason = undefined;
            train.signalBlockedByTrain = undefined;
            train.signalBlockedSegId = undefined;
            train.signalStopProgress = null;
            train.signalQueueEnteredSimSec = undefined;
            train.signalQueuePosition = undefined;
            train.activeSignalAspect = isPlatformTrackDiverging(
              freePlat,
              destDouble,
              getStationPlatformCount(destSt),
              destSt.id
            )
              ? 'yellow'
              : 'green';
            train.motionPhase = 'accelerating';
            claimTickBlock(train, currentSegId, currentMove.fromStId, currentMove.toStId, curBlockIdx, train.segmentProgress);
            if (emitVisualEvents) cues.push('whistle');
            continue;
          }
          train.delayMin = (train.delayMin ?? 0) + dtSimSec / 60;
          const holdMeta = signalHoldReasonToDelayMeta('platform_queue');
          train.delayCauses = recordDelayCause(
            train.delayCauses,
            holdMeta.category,
            dtSimSec / 60,
            holdMeta.label,
            train.signalBlockedByTrain,
            destSt?.code
          );
          continue;
        }

        // Case B: Held before Intermediate Automatic Block Signal (ABS) waiting for next directional sub-block
        const nextBlockIdx = Math.min(segBlockCount - 1, curBlockIdx + 1);
        const dirKey = getBlockDirectionKey(
          currentSeg,
          currentMove.fromStId,
          isTrainKrlCorridorUser(train, route)
        );
        const nextBlockKey = getBlockKey(currentSegId, dirKey, nextBlockIdx);
        const nextOcc = tickOccupiedBlocks.get(nextBlockKey);
        const hzNow = activeHazardBySeg.get(currentSegId);
        const hzBlocks = Boolean(hzNow && !hzNow.resolved && !(hzNow.kind === 'flood' && LOCO_CATALOG[train.locoSpecId]?.floodCapable));
        if (!nextOcc && !hzBlocks) {
          releaseTickBlock(train.id, currentSegId, currentMove.fromStId, curBlockIdx);
          const nudgeProg = Math.min(0.99, (nextBlockIdx / segBlockCount) + 0.005);
          train.segmentProgress = Math.max(train.segmentProgress, nudgeProg);
          train.currentBlockIndex = nextBlockIdx;
          train.status = 'running';
          train.signalHoldReason = undefined;
          train.signalBlockedByTrain = undefined;
          train.signalBlockedSegId = undefined;
          train.signalStopProgress = null;
          train.signalQueueEnteredSimSec = undefined;
          train.signalQueuePosition = undefined;
          train.activeSignalAspect = 'green';
          train.motionPhase = 'accelerating';
          claimTickBlock(train, currentSegId, currentMove.fromStId, currentMove.toStId, nextBlockIdx, train.segmentProgress);
          continue;
        }
        train.signalBlockedByTrain = nextOcc ? nextOcc.trainName : hzNow?.title ?? train.signalBlockedByTrain;
        train.delayMin = (train.delayMin ?? 0) + dtSimSec / 60;
        const holdMeta = signalHoldReasonToDelayMeta(train.signalHoldReason);
        train.delayCauses = recordDelayCause(
          train.delayCauses,
          holdMeta.category,
          dtSimSec / 60,
          holdMeta.label,
          train.signalBlockedByTrain,
          prevState.stations[currentMove.toStId]?.code
        );
        continue;
      }

      const holdSt = prevState.stations[train.lastStationId];
      train.stablingLocation = 'station_platform';
      if (holdSt && !train.assignedPlatformTrack) {
        const holdAxisSign = resolveDepartureAxisSign(
          prevState,
          currentMove.fromStId,
          currentMove.toStId,
          train.direction
        );
        const holdPol = resolveStationPlatformPolicy(
          prevState,
          holdSt,
          train,
          route,
          holdAxisSign,
          currentSegId,
          true,
          true,
          false,
          currentMove.toStId
        );
        train.assignedPlatformTrack =
          allocateSmartStationPlatformTrack(
            prevState,
            trainsets,
            holdSt,
            train,
            route,
            holdAxisSign,
            currentSegId,
            true,
            true,
            false,
            tickReservedPlatforms.get(holdSt.id),
            null,
            currentMove.toStId,
            true
          ) ?? holdPol.preferredOrder[0] ?? 1;
      }
      const sigHold = checkBlockEntryClearance(
        train.id,
        currentSegId,
        currentMove.fromStId,
        currentMove.toStId,
        myPriority
      );
      if (sigHold) {
        train.signalHoldReason = sigHold.reason;
        train.signalBlockedByTrain = sigHold.blockedBy;
        train.signalBlockedSegId = currentSegId;
        train.delayMin = (train.delayMin ?? 0) + dtSimSec / 60;
        const holdMeta = signalHoldReasonToDelayMeta(sigHold.reason);
        train.delayCauses = recordDelayCause(
          train.delayCauses,
          holdMeta.category,
          dtSimSec / 60,
          holdMeta.label,
          sigHold.blockedBy,
          holdSt?.code
        );
        // Signal hold delay accumulates in train.delayMin and is scored cleanly ONCE upon terminus arrival (no double-penalty!)
        continue;
      }

      // Signal GREEN (Semboyan 5 Aman)! Resume departure onto the track cleanly!
      beginSegment();
      if (emitVisualEvents) cues.push('whistle');
      continue;
    }

    let activeRunDtSec = dtSimSec;

    if (
      train.status === 'boarding' ||
      train.status === 'turnaround' ||
      train.status === 'waiting_schedule'
    ) {
      train.currentSpeedKmh = 0;
      train.targetSpeedKmh = 0;
      train.motionPhase = 'stopped';

      // Depo Stabling & Automatic 1-Hour Pre-Departure Shunt (Langsir Depo -> Peron / Siding Barang) on Besar & Menengah Stations!
      const curSt = prevState.stations[train.lastStationId];
      if (curSt) {
        const curTerm = getStationFreightTerminal({ freightTerminals, company: prevState.company }, curSt.id);
        const useFreightSiding = (trainIsFreight || isFreightRoute(route)) && curTerm.level > 0;
        if (useFreightSiding) {
          train.stablingLocation = 'station_platform';
          train.stagingStationId = null;
          train.assignedPlatformTrack = null;
          if (!train.assignedFreightSidingSlot) {
            train.assignedFreightSidingSlot =
              findAvailableFreightSidingSlot(curTerm.slots, trainsets, curSt.id, train.id) ?? 1;
          }
        } else if (train.status === 'boarding') {
          train.stablingLocation = 'station_platform';
          train.stagingStationId = null;
          train.assignedFreightSidingSlot = null;
          if (!train.assignedPlatformTrack) {
            const depAxisSign = resolveDepartureAxisSign(
              prevState,
              currentMove.fromStId,
              currentMove.toStId,
              train.direction
            );
            const isAtOriginOrTerm =
              curSt.id === route.stationIds[0] ||
              curSt.id === route.stationIds[route.stationIds.length - 1];
            const prevIntoBoard = getSegEndpoints(
              route,
              train.currentSegmentIndex - train.direction,
              train.direction
            );
            const boardRealNext = findNextRealStationId(
              prevState,
              route,
              curSt.id,
              currentMove.toStId,
              train.direction
            );
            const boardPol = resolveStationPlatformPolicy(
              prevState,
              curSt,
              train,
              route,
              depAxisSign,
              currentSegId,
              true,
              isAtOriginOrTerm,
              isAtOriginOrTerm,
              currentMove.toStId,
              prevIntoBoard?.segId,
              boardRealNext
            );
            train.assignedPlatformTrack =
              allocateSmartStationPlatformTrack(
                prevState,
                trainsets,
                curSt,
                train,
                route,
                depAxisSign,
                currentSegId,
                true,
                isAtOriginOrTerm,
                isAtOriginOrTerm,
                tickReservedPlatforms.get(curSt.id),
                null,
                currentMove.toStId,
                true,
                false,
                prevIntoBoard?.segId,
                boardRealNext
              ) ?? boardPol.preferredOrder[0] ?? 1;
          }
        } else {
          train.assignedFreightSidingSlot = null;
          const wantDepot = shouldTrainBeInDepot(train, curSt, nextSimSec);
          const curTrainIsKrl = isElectricEmuTrain(train);
          if (wantDepot) {
            const effDepot = resolveEffectiveDepotStation(prevState.stations, curSt.id, curTrainIsKrl);
            const wasAtStation =
              train.stablingLocation === 'station_platform' ||
              train.stablingLocation === 'on_track';
            const shuntFromId =
              train.stagingStationId && prevState.stations[train.stagingStationId]
                ? train.stagingStationId
                : curSt.id;
            const shuntFromSt = prevState.stations[shuntFromId] ?? curSt;
            if (wasAtStation && effDepot && effDepot.id !== shuntFromId) {
              const backPath = findShortestUnlockedPath(prevState, shuntFromId, effDepot.id);
              if (backPath && backPath.segmentIds.length > 0) {
                train.activeShuntRun = {
                  kind: 'station_to_depot',
                  fromStationId: shuntFromId,
                  toStationId: effDepot.id,
                  pathStationIds: backPath.stationIds,
                  pathSegmentIds: backPath.segmentIds,
                  currentPathIndex: 0,
                  segmentProgress: 0,
                  speedKmh: 45,
                  startedSimSec: nextSimSec,
                };
                train.stablingLocation = 'on_track';
                train.stablingDepotStationId = null;
                train.stagingStationId = null;
                train.assignedPlatformTrack = null;
                train.currentSpeedKmh = 45;
                train.targetSpeedKmh = 45;
                train.motionPhase = 'cruising';
                newsLog = addNews(
                  newsLog,
                  nextSimSec,
                  `Langsir Pulang → Depo ${effDepot.name}: ${formatTrainServiceLabel(prevState, train)}`,
                  `Dinas harian selesai di ${shuntFromSt.name}; rangkaian berangkat langsir menuju Depo ${effDepot.name} untuk istirahat.`,
                  'info'
                );
                continue;
              }
            }
            train.stablingLocation = 'depot';
            train.stablingDepotStationId = effDepot && effDepot.id !== curSt.id ? effDepot.id : null;
            train.stagingStationId = null;
            train.assignedPlatformTrack = null;
          } else {
            const wasInDepot = train.stablingLocation === 'depot';
            const prevDepotSt = train.stablingDepotStationId
              ? prevState.stations[train.stablingDepotStationId]
              : resolveEffectiveDepotStation(prevState.stations, curSt.id, curTrainIsKrl) ?? curSt;
            const depAxisSignForStage = resolveDepartureAxisSign(
              prevState,
              currentMove.fromStId,
              currentMove.toStId,
              train.direction
            );
            const isStageTermPre =
              curSt.id === route.stationIds[0] ||
              curSt.id === route.stationIds[route.stationIds.length - 1];
            const remWaitForStageSec =
              train.claimedDepartureSimSec !== undefined
                ? Math.max(0, train.claimedDepartureSimSec - nextSimSec)
                : Math.max(0, train.timerSimSec);
            // Pre-departure depot hold guard: if ALL legal platforms at curSt are currently busy and departure is >8m away,
            // stay cleanly inside Depo until a platform track frees up (never stack/block incoming trains on J1!).
            if (wasInDepot && remWaitForStageSec > 480) {
              const probeFreeTrack = allocateSmartStationPlatformTrack(
                prevState,
                trainsets,
                curSt,
                train,
                route,
                depAxisSignForStage,
                currentSegId,
                true,
                true,
                isStageTermPre,
                tickReservedPlatforms.get(curSt.id),
                null,
                currentMove.toStId,
                false,
                false,
                undefined,
                undefined,
                nextSimSec
              );
              if (probeFreeTrack === null) {
                train.stablingLocation = 'depot';
                train.stagingStationId = null;
                train.assignedPlatformTrack = null;
                continue;
              }
            }
            if (wasInDepot && prevDepotSt && prevDepotSt.id !== curSt.id) {
              const outPath = findShortestUnlockedPath(prevState, prevDepotSt.id, curSt.id);
              if (outPath && outPath.segmentIds.length > 0) {
                train.activeShuntRun = {
                  kind: 'depot_to_station',
                  fromStationId: prevDepotSt.id,
                  toStationId: curSt.id,
                  pathStationIds: outPath.stationIds,
                  pathSegmentIds: outPath.segmentIds,
                  currentPathIndex: 0,
                  segmentProgress: 0,
                  speedKmh: 45,
                  startedSimSec: nextSimSec,
                };
                train.stablingLocation = 'on_track';
                train.stablingDepotStationId = null;
                train.stagingStationId = null;
                train.assignedPlatformTrack = null;
                train.currentSpeedKmh = 45;
                train.targetSpeedKmh = 45;
                train.motionPhase = 'cruising';
                newsLog = addNews(
                  newsLog,
                  nextSimSec,
                  `Berangkat Langsir Depo ${prevDepotSt.name} → ${curSt.name}: ${formatTrainServiceLabel(prevState, train)}`,
                  `Rangkaian berangkat dari Depo ${prevDepotSt.name} menuju Stasiun ${curSt.name} (30 menit sebelum jadwal keberangkatan).`,
                  'info'
                );
                continue;
              }
            }

            // Currently staged on a nearby station platform (<= 2h layover overflow, NO Depo shunt!):
            // Return smoothly to departure station `curSt` within 30 min of departure once a track is free (or <= 8m urgency).
            if (!wasInDepot && train.stagingStationId && train.stagingStationId !== curSt.id) {
              const stageStObj = prevState.stations[train.stagingStationId];
              if (!stageStObj) {
                train.stagingStationId = null;
                train.assignedPlatformTrack = null;
              } else if (remWaitForStageSec <= DEPOT_TO_STATION_LEAD_SEC) {
                const originTrackNow = allocateSmartStationPlatformTrack(
                  prevState,
                  trainsets,
                  curSt,
                  train,
                  route,
                  depAxisSignForStage,
                  currentSegId,
                  true,
                  true,
                  isStageTermPre,
                  tickReservedPlatforms.get(curSt.id),
                  null,
                  currentMove.toStId,
                  remWaitForStageSec <= 480,
                  false,
                  undefined,
                  undefined,
                  nextSimSec
                );
                if (originTrackNow !== null || remWaitForStageSec <= 480) {
                  const retPath =
                    remWaitForStageSec > 180
                      ? findShortestUnlockedPath(prevState, stageStObj.id, curSt.id)
                      : null;
                  if (retPath && retPath.segmentIds.length > 0) {
                    train.activeShuntRun = {
                      kind: 'depot_to_station',
                      fromStationId: stageStObj.id,
                      toStationId: curSt.id,
                      pathStationIds: retPath.stationIds,
                      pathSegmentIds: retPath.segmentIds,
                      currentPathIndex: 0,
                      segmentProgress: 0,
                      speedKmh: 45,
                      startedSimSec: nextSimSec,
                    };
                    train.stablingLocation = 'on_track';
                    train.stablingDepotStationId = null;
                    train.stagingStationId = null;
                    train.assignedPlatformTrack = null;
                    train.currentSpeedKmh = 45;
                    train.targetSpeedKmh = 45;
                    train.motionPhase = 'cruising';
                    newsLog = addNews(
                      newsLog,
                      nextSimSec,
                      `Masuk Peron Keberangkatan ${stageStObj.code} → ${curSt.code}: ${formatTrainServiceLabel(prevState, train)}`,
                      `Rangkaian bergerak dari peron penyiapan Stasiun ${stageStObj.name} menuju Stasiun ${curSt.name} menjelang keberangkatan.`,
                      'info'
                    );
                    continue;
                  }
                  const fallbackPol = resolveStationPlatformPolicy(
                    prevState,
                    curSt,
                    train,
                    route,
                    depAxisSignForStage,
                    currentSegId,
                    true,
                    true,
                    isStageTermPre,
                    currentMove.toStId
                  );
                  train.stablingLocation = 'station_platform';
                  train.stablingDepotStationId = null;
                  train.stagingStationId = null;
                  train.assignedPlatformTrack = originTrackNow ?? fallbackPol.preferredOrder[0] ?? 1;
                  reserveStationPlatform(curSt.id, train.assignedPlatformTrack);
                }
              }
            }

            // If still cleanly staged at nearby station, keep waiting there until transfer window opens
            if (!wasInDepot && train.stagingStationId && train.stagingStationId !== curSt.id) {
              train.stablingLocation = 'station_platform';
              train.stablingDepotStationId = null;
            } else {
              train.stablingLocation = 'station_platform';
              train.stablingDepotStationId = null;
              train.stagingStationId = null;
              if (!train.assignedPlatformTrack) {
                const stagePol = resolveStationPlatformPolicy(
                  prevState,
                  curSt,
                  train,
                  route,
                  depAxisSignForStage,
                  currentSegId,
                  true,
                  true,
                  isStageTermPre,
                  currentMove.toStId
                );
                const freeOriginTrack = allocateSmartStationPlatformTrack(
                  prevState,
                  trainsets,
                  curSt,
                  train,
                  route,
                  depAxisSignForStage,
                  currentSegId,
                  true,
                  true,
                  isStageTermPre,
                  tickReservedPlatforms.get(curSt.id),
                  null,
                  currentMove.toStId,
                  false,
                  false,
                  undefined,
                  undefined,
                  nextSimSec
                );
                if (freeOriginTrack !== null) {
                  train.assignedPlatformTrack = freeOriginTrack;
                  reserveStationPlatform(curSt.id, freeOriginTrack);
                } else if (!wasInDepot && remWaitForStageSec > DEPOT_TO_STATION_LEAD_SEC) {
                  // Departure station platforms are full during a <=2h layover:
                  // stage on an open platform at a nearby station (<= 12 km) instead of shunting to Depo!
                  const nearby = findNearbyStagingStationPlatform(
                    prevState,
                    trainsets,
                    curSt.id,
                    train,
                    route,
                    tickReservedPlatforms
                  );
                  if (nearby) {
                    train.stagingStationId = nearby.station.id;
                    train.assignedPlatformTrack = nearby.track;
                    reserveStationPlatform(nearby.station.id, nearby.track);
                    newsLog = addNews(
                      newsLog,
                      nextSimSec,
                      `Siap Peron Sekitar (${nearby.station.code} J${nearby.track}): ${formatTrainServiceLabel(prevState, train)}`,
                      `Peron ${curSt.name} penuh; rangkaian disiapkan di Jalur ${nearby.track} Stasiun ${nearby.station.name} (${nearby.distanceKm.toFixed(1)} km) tanpa langsir ke Depo.`,
                      'info'
                    );
                  } else {
                    train.assignedPlatformTrack =
                      allocateSmartStationPlatformTrack(
                        prevState,
                        trainsets,
                        curSt,
                        train,
                        route,
                        depAxisSignForStage,
                        currentSegId,
                        true,
                        true,
                        isStageTermPre,
                        tickReservedPlatforms.get(curSt.id),
                        null,
                        currentMove.toStId,
                        true,
                        false,
                        undefined,
                        undefined,
                        nextSimSec
                      ) ?? stagePol.preferredOrder[0] ?? 1;
                    reserveStationPlatform(curSt.id, train.assignedPlatformTrack);
                  }
                } else {
                  train.assignedPlatformTrack =
                    allocateSmartStationPlatformTrack(
                      prevState,
                      trainsets,
                      curSt,
                      train,
                      route,
                      depAxisSignForStage,
                      currentSegId,
                      true,
                      true,
                      isStageTermPre,
                      tickReservedPlatforms.get(curSt.id),
                      null,
                      currentMove.toStId,
                      true,
                      false,
                      undefined,
                      undefined,
                      nextSimSec
                    ) ?? stagePol.preferredOrder[0] ?? 1;
                  reserveStationPlatform(curSt.id, train.assignedPlatformTrack);
                }
              }
              if (wasInDepot) {
                const depLabel = prevDepotSt ? `Depo ${prevDepotSt.name}` : 'Depo';
                newsLog = addNews(
                  newsLog,
                  nextSimSec,
                  `Langsir ${depLabel} → Jalur ${train.assignedPlatformTrack}: ${formatTrainServiceLabel(prevState, train)}`,
                  `Kereta dipindah dari ${depLabel} ke Peron Jalur ${train.assignedPlatformTrack} Stasiun ${curSt.name} (≤30 menit sebelum berangkat).`,
                  'info'
                );
              }
            }

            // Long waits are spent on a stabling track. The trainset returns to a platform before it boards.
            const stablingTracks = getStationStablingTracks(curSt.id);
            if (stablingTracks.length > 0 && train.assignedPlatformTrack && !train.stagingStationId) {
              const isStabled = stablingTracks.includes(train.assignedPlatformTrack);
              let nextTrack: number | null = null;
              if (!isStabled && remWaitForStageSec > STABLING_MIN_WAIT_SEC) {
                nextTrack = findFreeStablingTrack(
                  curSt,
                  trainsets,
                  train,
                  route,
                  currentSegId,
                  tickReservedPlatforms.get(curSt.id)
                );
              } else if (isStabled && !trainIsFreight && remWaitForStageSec <= DEPOT_TO_STATION_LEAD_SEC) {
                nextTrack = allocateSmartStationPlatformTrack(
                  prevState,
                  trainsets,
                  curSt,
                  train,
                  route,
                  depAxisSignForStage,
                  currentSegId,
                  true,
                  true,
                  isStageTermPre,
                  tickReservedPlatforms.get(curSt.id),
                  null,
                  currentMove.toStId,
                  remWaitForStageSec <= 480,
                  false,
                  undefined,
                  undefined,
                  nextSimSec
                );
                if (nextTrack !== null) train.timerSimSec = Math.max(train.timerSimSec, LATE_BOARDING_SEC);
              }
              if (nextTrack !== null) {
                unreserveStationPlatform(curSt.id, train.assignedPlatformTrack);
                train.assignedPlatformTrack = nextTrack;
                reserveStationPlatform(curSt.id, nextTrack);
              }
            }
          }
        }
      }
      // Auto-enter queued bulk/scheduled maintenance once the train is at its target station and a bay opens!
      if (
        train.pendingTransition?.kind === 'maintenance' &&
        train.lastStationId === train.pendingTransition.targetStationId
      ) {
        if (tryEnterMaintenanceBay(train, route, train.pendingTransition.maintenanceKind)) {
          continue;
        }
      }

      // Optional Depot Auto-Schedule: if enabled & train is idle at terminus with due Periodic or PA, auto-enter or queue!
      if (
        !train.pendingTransition &&
        (train.status === 'turnaround' || train.status === 'waiting_schedule') &&
        (train.lastStationId === route.stationIds[0] ||
          train.lastStationId === route.stationIds[route.stationIds.length - 1])
      ) {
        const autoEval = evaluateTrainMaintenance(train, nextSimSec);
        if (fuel.autoSchedulePa && autoEval.pa.ratio >= 1.0 && canOverhaulTrain(prevState, train)) {
          if (tryEnterMaintenanceBay(train, route, 'PA')) continue;
        } else if (fuel.autoSchedulePeriodic && autoEval.periodic.ratio >= 1.0) {
          if (tryEnterMaintenanceBay(train, route, autoEval.periodic.kind)) continue;
        }
      }

      train.timerSimSec -= dtSimSec;
      let runDtAfterDepart = 0;
      // Passengers cannot board on a stabling track: departure waits until a platform is free
      if (
        train.timerSimSec <= 0 &&
        !trainIsFreight &&
        train.status !== 'boarding' &&
        train.stablingLocation === 'station_platform' &&
        !train.stagingStationId &&
        train.assignedPlatformTrack &&
        getStationStablingTracks(train.lastStationId).includes(train.assignedPlatformTrack)
      ) {
        train.timerSimSec = 0;
        continue;
      }
      if (train.timerSimSec <= 0) {
        runDtAfterDepart = Math.max(0, -train.timerSimSec);
        train.timerSimSec = 0;

        // ANTI-BUNCHING DEPARTURE GUARD: Prevent two trains of the SAME route & direction from departing
        // bumper-to-bumper at a terminus (e.g. legacy bunched saves or overflow trains on same slot)!
        const originStForDir =
          train.direction === 1 ? route.stationIds[0] : route.stationIds[route.stationIds.length - 1];
        if (train.lastStationId === originStForDir && !train.tripDepartureSimSec) {
          const sameRouteBunched = Object.values(trainsets).some(
            (other) =>
              other.id !== train.id &&
              other.routeId === train.routeId &&
              other.direction === train.direction &&
              other.status === 'running' &&
              typeof other.tripDepartureSimSec === 'number' &&
              nextSimSec - other.tripDepartureSimSec >= 0 &&
              nextSimSec - other.tripDepartureSimSec < 25 * 60
          );
          if (sameRouteBunched) {
            const altPick = pickNextRosteredDeparture(
              routes,
              train,
              train.lastStationId,
              nextSimSec + 25 * 60,
              trainsets,
              prevState.stations
            );
            if (altPick) {
              train.routeId = altPick.route.id;
              train.direction = altPick.direction;
              train.currentSegmentIndex = altPick.startSegIdx;
              train.assignedSlotId = altPick.slotId;
              train.currentTripNo = altPick.slot.tripNo;
              train.scheduledDepartureMin = altPick.slot.departureMin;
              train.status = 'waiting_schedule';
              train.timerSimSec = Math.max(25 * 60, altPick.slot.waitSimSec);
              train.claimedDepartureSimSec = nextSimSec + train.timerSimSec;
            } else {
              train.status = 'waiting_schedule';
              train.timerSimSec = 30 * 60;
              train.claimedDepartureSimSec = nextSimSec + 30 * 60;
            }
            continue;
          }
        }

        // Refuel locomotive onboard tank from depot at termini/depots or when low
        const neededLiters = Math.ceil(currentSeg.distanceKm * metrics.fuelPerKmL);
        const curSt = prevState.stations[train.lastStationId];
        const isTerminusOrDepot =
          Boolean(curSt?.hasDepot) ||
          train.lastStationId === route.stationIds[0] ||
          train.lastStationId === route.stationIds[route.stationIds.length - 1];

        if (!tryRefuelFromDepot(neededLiters, isTerminusOrDepot)) {
          train.status = 'waiting_fuel';
          recordOtpEvent(
            train.id,
            train.name,
            route.name,
            train.delayMin ?? 30,
            15,
            'incident',
            'Tertahan kehabisan BBM solar'
          );
          applyRepDelta(-1.5, `${train.name} tertahan kehabisan BBM solar`, 'incident');
          newsLog = addNews(
            newsLog,
            nextSimSec,
            `BBM Lokomotif & Depo Habis! ${train.name} Tertahan`,
            `Tangki lokomotif tersisa ${Math.round(onboardFuel)} L (butuh ${neededLiters} L untuk ${currentSeg.name}) dan BBM depo kosong!`,
            'alert'
          );
          if (emitVisualEvents) {
            const st = prevState.stations[train.lastStationId];
            if (st) {
              events.push({
                id: `evt_fuel_${train.id}_${nowRealMs}`,
                lat: st.lat,
                lng: st.lng,
                text: 'BBM HABIS!',
                kind: 'alert',
                createdAtMs: nowRealMs,
              });
            }
            cues.push('alert');
          }
          continue;
        }

        let legNetRevenue = 0;
        if (isFreightRoute(route) || trainIsFreight) {
          train.passengerManifest = [];
          train.passengersOnboard = { economy: 0, executive: 0, luxury: 0 };
          if (!train.cargoOnboard) {
            const fEst = estimateFreightLegLoadAndRevenue(
              { ...prevState, freightTerminals, freightContracts },
              train,
              route,
              train.direction,
              Math.max(10, route.totalDistanceKm),
              FINANCIAL_CYCLE_DAYS
            );
            train.cargoOnboard = {
              commodityId: fEst.commodityId,
              tons: fEst.loadedTons,
              contractId: fEst.matchedContractId,
              ratePerTonKm: fEst.effectiveRatePerTonKm,
            };
            route.lastLoadFactorPct = Math.round(fEst.loadFactorRatio * 100);
          }
          const loadedGrossTons = metrics.totalWeightTons + (train.cargoOnboard?.tons ?? 0);
          const tacDiscount = getGovSegmentTacDiscountRatio({ govCoop }, currentSegId);
          const tacCost = Math.round(
            calculateTrackAccessCharge(currentSeg.distanceKm, loadedGrossTons) *
              FINANCIAL_CYCLE_DAYS *
              (1 - tacDiscount)
          );
          const bulkFuelDiscount = fuel.currentLiters >= fuel.maxCapacityLiters * 0.45 ? 0.92 : 1.0;
          const recurringWeeklyFuel = Math.round(
            neededLiters * fuel.marketPricePerLiter * (FINANCIAL_CYCLE_DAYS - 1) * bulkFuelDiscount
          );
          const legFuelCost = Math.round(neededLiters * fuel.marketPricePerLiter) + recurringWeeklyFuel;
          const wagonOpex = Math.round(
            train.carriageSpecIds.length * 1_150 * currentSeg.distanceKm * FINANCIAL_CYCLE_DAYS
          );
          cash -= tacCost + recurringWeeklyFuel + wagonOpex;
          finance.todayTrackAccessCost += tacCost;
          finance.todayFuelSpend += recurringWeeklyFuel;
          finance.todayCabinOpexCost = (finance.todayCabinOpexCost ?? 0) + wagonOpex;
          route.totalTrackAccessCost = (route.totalTrackAccessCost ?? 0) + tacCost;
          route.totalFuelCost = (route.totalFuelCost ?? 0) + legFuelCost;
          route.totalMaintenanceCost = (route.totalMaintenanceCost ?? 0) + wagonOpex;
          route.todayTrackAccessCost = (route.todayTrackAccessCost ?? 0) + tacCost;
          route.todayFuelCost = (route.todayFuelCost ?? 0) + legFuelCost;
          route.todayMaintenanceCost = (route.todayMaintenanceCost ?? 0) + wagonOpex;
        } else {
        // Board passengers for this leg with per-OD unique origin->destination manifest!
        const boarding = estimateSegmentBoarding(
          prevState,
          train,
          route,
          currentSegId,
          currentSeg.distanceKm
        );
        const afterAlight = alightManifestAtStation(train.passengerManifest ?? [], currentMove.fromStId);
        const newGroups = buildLegPassengerManifest(
          prevState,
          route,
          train.direction,
          currentMove.fromStId,
          {
            economy: boarding.economyBoarded,
            executive: boarding.executiveBoarded,
            luxury: boarding.luxuryBoarded,
          },
          nextSimSec
        );
        const mergedManifest = [...afterAlight.remaining, ...newGroups];
        train.passengerManifest = mergedManifest;
        const manifestSummary = summarizeManifestCounts(mergedManifest);
        const maxEcoCap = isEmu
          ? Math.round((metrics.totalCommuterCapacity ?? metrics.economySeats) * 1.2)
          : Math.round(metrics.economySeats * 1.25);
        train.passengersOnboard =
          manifestSummary.total > 0
            ? {
                economy: Math.min(maxEcoCap, manifestSummary.economy),
                executive: Math.min(metrics.executiveSeats, manifestSummary.executive),
                luxury: Math.min(metrics.luxurySeats, manifestSummary.luxury),
              }
            : {
                economy: boarding.economyBoarded,
                executive: boarding.executiveBoarded,
                luxury: boarding.luxuryBoarded,
              };

        const tacDiscount = getGovSegmentTacDiscountRatio({ govCoop }, currentSegId);
        const tacCost = Math.round(
          calculateTrackAccessCharge(currentSeg.distanceKm, metrics.totalWeightTons, isEmu) *
            FINANCIAL_CYCLE_DAYS *
            (1 - tacDiscount)
        );
        let recurringWeeklyFuel = 0;
        let legFuelCost = 0;
        let legElectricityCost = 0;
        if (isEmu) {
          const elec = computeEmuSegmentElectricityCost(
            currentSeg.distanceKm,
            metrics.electricityKwhPerKm ?? 8.5
          );
          legElectricityCost = elec.costRp;
          legFuelCost = legElectricityCost;
        } else {
          const bulkFuelDiscount = fuel.currentLiters >= fuel.maxCapacityLiters * 0.45 ? 0.92 : 1.0;
          recurringWeeklyFuel = Math.round(
            neededLiters * fuel.marketPricePerLiter * (FINANCIAL_CYCLE_DAYS - 1) * bulkFuelDiscount
          );
          legFuelCost = Math.round(neededLiters * fuel.marketPricePerLiter) + recurringWeeklyFuel;
        }
        const cabinOpex = boarding.cabinOpexCost;
        const psoRev = boarding.commuterPsoRevenue ?? 0;
        legNetRevenue = boarding.ticketRevenue + boarding.diningRevenue + psoRev;
        cash += legNetRevenue - tacCost - recurringWeeklyFuel - legElectricityCost - cabinOpex;
        finance.todayTicketRevenue += boarding.ticketRevenue;
        finance.todayDiningRevenue += boarding.diningRevenue;
        finance.todayPsoRevenue += psoRev;
        recordLegDiningSales(train, boarding);
        finance.todayTrackAccessCost += tacCost;
        finance.todayFuelSpend += recurringWeeklyFuel;
        finance.todayElectricityCost = (finance.todayElectricityCost ?? 0) + legElectricityCost;
        finance.todayCabinOpexCost = (finance.todayCabinOpexCost ?? 0) + cabinOpex;
        finance.lifetimeRevenue += legNetRevenue;
        const totalBoarded =
          boarding.economyBoarded + boarding.executiveBoarded + boarding.luxuryBoarded;
        finance.lifetimePassengers += totalBoarded;
        route.totalRevenue += legNetRevenue;
        route.totalPassengers += totalBoarded;
        route.totalTrackAccessCost = (route.totalTrackAccessCost ?? 0) + tacCost;
        route.totalFuelCost = (route.totalFuelCost ?? 0) + legFuelCost;
        route.totalMaintenanceCost = (route.totalMaintenanceCost ?? 0) + cabinOpex;
        route.todayRevenue = (route.todayRevenue ?? 0) + legNetRevenue;
        route.todayTrackAccessCost = (route.todayTrackAccessCost ?? 0) + tacCost;
        route.todayFuelCost = (route.todayFuelCost ?? 0) + legFuelCost;
        route.todayMaintenanceCost = (route.todayMaintenanceCost ?? 0) + cabinOpex;
        route.todayPassengers = (route.todayPassengers ?? 0) + totalBoarded;
        route.todayRiders =
          (route.todayRiders ?? 0) +
          (totalBoarded * currentSeg.distanceKm) / Math.max(currentSeg.distanceKm, route.totalDistanceKm);
        route.lastLoadFactorPct = Math.round(boarding.loadFactorRatio * 100);
        route.todayClasses = addClassLeg(route.todayClasses, metrics, boarding, currentSeg.distanceKm);

        // Overcrowding (>100% LF) affects station dwell time & passenger comfort/reputation — NOT fake per-stop OTP drain!
        if (boarding.overcrowdingPenalty > 0.08) {
          train.crowdedKm = (train.crowdedKm ?? 0) + currentSeg.distanceKm;
        }
        // Fare-gouging reputation penalty if operator sets tariffs aggressively above fair benchmark
        if (boarding.fareGougingPenalty > 0 && train.currentSegmentIndex === 0) {
          applyRepDelta(
            -Number((boarding.fareGougingPenalty * 0.45).toFixed(2)),
            `Tarif ${route.name} dinilai terlalu mahal oleh penumpang`,
            'fare'
          );
        }
        }

        // Check PPKA Block Signal BEFORE entering the track segment (Persilangan / Penyusulan)!
        const sigHold = checkBlockEntryClearance(
          train.id,
          currentSegId,
          currentMove.fromStId,
          currentMove.toStId,
          myPriority
        );
        if (sigHold) {
          enterSignalHold(currentSegId, currentMove.fromStId, sigHold);
          continue;
        }

        beginSegment();

        if (emitVisualEvents) {
          const st = prevState.stations[train.lastStationId];
          if (st && legNetRevenue > 0) {
            events.push({
              id: `evt_inc_${train.id}_${Math.floor(nextSimSec)}`,
              lat: st.lat,
              lng: st.lng,
              text: `+Rp ${(legNetRevenue / 1_000_000).toFixed(1)} jt`,
              kind: 'income',
              createdAtMs: nowRealMs,
            });
          }
          cues.push('coin');
        }
        // If leftover sim-seconds remain in this tick after departure, smoothly step acceleration immediately!
        if (runDtAfterDepart <= 0) {
          continue;
        }
        activeRunDtSec = runDtAfterDepart;
      } else {
        continue;
      }
    }

    // RUNNING along current segment with real-time Acceleration & Deceleration physics!
    // Obeys mountain 2.5%@10 / 12.5%@20 / 15%@30 / 30%@45 / 40%@60 limits, curve zones, active Event TSRs, & station approach braking!
    const segLimitInfo = getSegmentEffectiveSpeedLimit(
      prevState,
      currentSegId,
      train.segmentProgress
    );
    const trackSpeed = segLimitInfo.effectiveLimitKmh;
    const singleTrackFactor =
      !currentSeg.isDoubleTrack && segLimitInfo.restrictionKind === 'none' ? 0.90 : 1.0;
    let targetSpeedKmh =
      Math.min(metrics.maxSpeedKmh, trackSpeed) *
      singleTrackFactor *
      crewSpeedFactor;

    // Semboyan 6 (Yellow Signal — Same-Direction Block Following):
    // If closing within 16% of a slower train ahead on the exact same segment, match its speed safely!
    for (const other of allTrainValues) {
      if (other.id === train.id || other.status !== 'running' || !other.routeId || !routes[other.routeId]) {
        continue;
      }
      const oMove = getSegEndpoints(routes[other.routeId], other.currentSegmentIndex, other.direction);
      if (
        oMove &&
        oMove.segId === currentSegId &&
        oMove.fromStId === currentMove.fromStId &&
        oMove.toStId === currentMove.toStId &&
        other.segmentProgress > train.segmentProgress &&
        other.segmentProgress - train.segmentProgress < 0.16
      ) {
        const oMetrics = computeConsistMetrics(other.locoSpecId, other.carriageSpecIds);
        const oSpd =
          typeof other.currentSpeedKmh === 'number' && other.currentSpeedKmh > 0
            ? other.currentSpeedKmh
            : Math.min(oMetrics.maxSpeedKmh, trackSpeed) * singleTrackFactor * crewSpeedFactor;
        if (oSpd < targetSpeedKmh) {
          targetSpeedKmh = Math.max(8, oSpd * 0.96);
          const headwayDelayDelta = (dtSimSec / 60) * 0.25;
          train.delayMin = (train.delayMin ?? 0) + headwayDelayDelta;
          train.delayCauses = recordDelayCause(
            train.delayCauses,
            'headway',
            headwayDelayDelta,
            DELAY_CAUSE_DEFAULT_LABELS.headway,
            `Mengikuti ${other.name} di petak sama`
          );
        }
      }
    }

    // Traction & Service Braking physics rates (km/h per sim-second; KRL EMU accelerates 1.45x faster!)
    const consistWeightRatio = metrics.totalWeightTons / Math.max(1, metrics.maxWeightTons);
    const baseAccel = Math.max(
      1.0,
      Math.min(
        3.4,
        (currentSeg.grade === 'mountain' ? 1.65 : 2.9) *
          (1.25 - 0.45 * Math.min(1.1, consistWeightRatio))
      )
    );
    const accelKmhPerSec = isEmu ? Math.min(4.6, baseAccel * 1.45) : baseAccel;
    const decelKmhPerSec = (currentSeg.grade === 'mountain' ? 2.6 : 3.2) * (isEmu ? 1.2 : 1.0);

    // 1. Forward Speed-Limit Lookahead (anticipate upcoming curve / mountain / TASPAT drops!)
    const segDistKm = Math.max(1, currentSeg.distanceKm);
    const lookaheadOffsets = [0.04, 0.09, 0.16, 0.24];
    for (const dProg of lookaheadOffsets) {
      const pAhead = Math.min(0.99, train.segmentProgress + dProg);
      if (pAhead <= train.segmentProgress) continue;
      const aheadLimit =
        Math.min(
          metrics.maxSpeedKmh,
          getSegmentEffectiveSpeedLimit(prevState, currentSegId, pAhead).effectiveLimitKmh
        ) *
        singleTrackFactor *
        crewSpeedFactor;
      if (aheadLimit < targetSpeedKmh) {
        const distToZoneKm = (pAhead - train.segmentProgress) * segDistKm;
        // Kinematic braking curve: v^2 = v_ahead^2 + 2 * a * d (converted cleanly to km/h & km)
        const vBrakeCurve = Math.sqrt(
          aheadLimit * aheadLimit + 2 * decelKmhPerSec * 3600 * distToZoneKm * 0.75
        );
        targetSpeedKmh = Math.min(targetSpeedKmh, vBrakeCurve);
      }
    }

    // Block Signaling & Station Approach Platform Reservation (Strict 1-Train-Per-Directional-Block + Home Signal)
    const runBlockCount = getSegmentBlockCount(currentSeg);
    const runReversed = currentMove.fromStId === currentSeg.toId;
    const runDirKey = getBlockDirectionKey(
      currentSeg,
      currentMove.fromStId,
      isTrainKrlCorridorUser(train, route)
    );
    const prevBlockIdx = getProgressBlockIndexForSegment(
      currentSeg,
      train.segmentProgress,
      runReversed
    );
    train.currentBlockIndex = prevBlockIdx;
    let activeAspect: Trainset['activeSignalAspect'] = 'green';
    let midBlockStopCapProg: number | null = null;
    let midBlockStopHold: { reason: NonNullable<Trainset['signalHoldReason']>; blockedBy: string } | null = null;

    // 2a. Intermediate Block Signal (ABS) lookahead on multi-block or custom-signaled segments
    if (runBlockCount >= 2 && prevBlockIdx < runBlockCount - 1) {
      const nextBlockIdx = prevBlockIdx + 1;
      const nextBoundary = getBlockProgressBoundsForSegment(
        currentSeg,
        nextBlockIdx,
        runReversed
      ).start;
      const nextBlockOcc = tickOccupiedBlocks.get(getBlockKey(currentSegId, runDirKey, nextBlockIdx));
      if (nextBlockOcc && nextBlockOcc.trainId !== train.id) {
        activeAspect = 'red';
        const stopProg = Math.max(train.segmentProgress, nextBoundary - 0.012);
        midBlockStopCapProg = stopProg;
        midBlockStopHold = {
          reason: nextBlockOcc.isBlb ? 'blb_block' : nextBlockOcc.isRescue ? 'rescue_priority' : 'block_occupied',
          blockedBy: nextBlockOcc.trainName,
        };
        const distToRedKm = Math.max(0, (stopProg - train.segmentProgress) * segDistKm);
        const vRedBrake = Math.sqrt(2 * decelKmhPerSec * 3600 * distToRedKm * 0.65);
        targetSpeedKmh = Math.min(targetSpeedKmh, Math.max(6, vRedBrake));
      } else if (
        nextBlockIdx + 1 < runBlockCount &&
        tickOccupiedBlocks.has(getBlockKey(currentSegId, runDirKey, nextBlockIdx + 1))
      ) {
        // Semboyan 6 (Yellow Caution) — prepare to stop at next block signal!
        activeAspect = 'yellow';
        targetSpeedKmh = Math.min(targetSpeedKmh, 55);
      }
    }

    // 2. Station Arrival Deceleration Lookahead & Home Signal (Sinyal Masuk) Platform Reservation
    const stopSetNow = new Set(getRouteStopStationIds(route));
    const isNextTerminus =
      (train.direction === 1 && train.currentSegmentIndex >= route.segmentIds.length - 1) ||
      (train.direction === -1 && train.currentSegmentIndex <= 0);
    const ptNow = train.pendingTransition;
    const willStopAtNext =
      isNextTerminus ||
      stopSetNow.has(currentMove.toStId) ||
      Boolean(ptNow && ptNow.targetStationId === currentMove.toStId);

    // Reserve destination platform track early (progress >= 0.65) so wesel & animated route arrows lock smoothly!
    // - Normal/brief stops (< 5m or regular boarding) & pass-through (LS) with NO crossing/overtake stay strictly
    //   on the straight directional mainline (NO wesel switch!).
    // - ONLY trains yielding for crossing (`bersilang`), overtake (`disusul`), or terminus turnaround divert via wesel
    //   onto a side platform (`peron samping`).
    // - Strict One-Way Double-Track Rule: trains NEVER stop on the opposite direction's mainline!
    const destStApproach = prevState.stations[currentMove.toStId];
    if (destStApproach && destStApproach.isJunctionNode && train.segmentProgress >= 0.65) {
      const approachAxisSign = resolveApproachAxisSign(
        prevState,
        currentMove.fromStId,
        currentMove.toStId,
        train.direction
      );
      const nextAfterDestMove = getSegEndpoints(
        route,
        train.currentSegmentIndex + train.direction,
        train.direction
      );
      const nextRealAfterDest = findNextRealStationId(
        prevState,
        route,
        destStApproach.id,
        nextAfterDestMove?.toStId,
        train.direction
      );
      const juncPol = resolveStationPlatformPolicy(
        prevState,
        destStApproach,
        train,
        route,
        approachAxisSign,
        nextAfterDestMove?.segId ?? currentSegId,
        false,
        false,
        false,
        nextAfterDestMove?.toStId,
        currentSegId,
        nextRealAfterDest
      );
      train.approachingPlatformTrack = juncPol.preferredOrder[0] ?? null;
    } else if (destStApproach && !destStApproach.isJunctionNode && train.segmentProgress >= 0.65) {
      const destDouble = isDoubleTrackStation(prevState, destStApproach.id);
      const destTotalPlats = getStationPlatformCount(destStApproach);
      const approachAxisSign = resolveApproachAxisSign(
        prevState,
        currentMove.fromStId,
        currentMove.toStId,
        train.direction
      );
      const mustDivertToSide = shouldDivertForApproach(
        train,
        route,
        currentMove,
        destStApproach,
        myPriority,
        isNextTerminus,
        willStopAtNext
      );
      const preferMainline = !mustDivertToSide;
      const nextAfterDestMove = getSegEndpoints(
        route,
        train.currentSegmentIndex + train.direction,
        train.direction
      );
      const nextRealAfterDest = findNextRealStationId(
        prevState,
        route,
        destStApproach.id,
        nextAfterDestMove?.toStId,
        train.direction
      );
      const appPol = resolveStationPlatformPolicy(
        prevState,
        destStApproach,
        train,
        route,
        approachAxisSign,
        nextAfterDestMove?.segId ?? currentSegId,
        willStopAtNext,
        mustDivertToSide,
        isNextTerminus,
        nextAfterDestMove?.toStId,
        currentSegId,
        nextRealAfterDest
      );
      const forbiddenTracks = appPol.forbiddenTracks;
      const prefOrder = appPol.preferredOrder;
      // Temporarily release our own prior reservation before verifying it's still free
      const prevApproachTrack = train.approachingPlatformTrack;
      if (prevApproachTrack) unreserveStationPlatform(destStApproach.id, prevApproachTrack);
      // Verify prevApproachTrack isn't physically occupied/reserved by another train BEFORE keeping it sticky!
      const occApproachDest = getStationPlatformOccupancy(trainsets, destStApproach.id, train.id);
      const resApproachDest = tickReservedPlatforms.get(destStApproach.id);
      const prevStillPhysicallyFree =
        prevApproachTrack != null &&
        !occApproachDest.has(prevApproachTrack) &&
        !(resApproachDest && resApproachDest.has(prevApproachTrack));
      const prevForbidden = prevApproachTrack != null && Boolean(forbiddenTracks && forbiddenTracks.has(prevApproachTrack));
      const prevMatchesRole =
        prevStillPhysicallyFree &&
        prevApproachTrack != null &&
        !prevForbidden &&
        (appPol.isStrictUserPolicy
          ? prefOrder.includes(prevApproachTrack)
          : preferMainline
            ? prevApproachTrack === prefOrder[0]
            : isPlatformTrackDiverging(prevApproachTrack, destDouble, destTotalPlats, destStApproach.id));
      const stickyTrack =
        prevStillPhysicallyFree && !prevForbidden && (train.segmentProgress >= 0.86 || prevMatchesRole)
          ? prevApproachTrack
          : null;
      let chosenTrack = allocateSmartStationPlatformTrack(
        prevState,
        trainsets,
        destStApproach,
        train,
        route,
        approachAxisSign,
        nextAfterDestMove?.segId ?? currentSegId,
        willStopAtNext,
        mustDivertToSide,
        isNextTerminus,
        tickReservedPlatforms.get(destStApproach.id),
        stickyTrack,
        nextAfterDestMove?.toStId,
        train.segmentProgress >= 0.78,
        false,
        currentSegId,
        nextRealAfterDest
      );
      // Preserve an active PPKA emergency passing-loop relief track (> destTotalPlats) if still free!
      if (chosenTrack === null && prevApproachTrack && prevApproachTrack > destTotalPlats) {
        if (!occApproachDest.has(prevApproachTrack) && !(resApproachDest && resApproachDest.has(prevApproachTrack))) {
          chosenTrack = prevApproachTrack;
        }
      }
      if (chosenTrack !== null) {
        train.approachingPlatformTrack = chosenTrack;
        reserveStationPlatform(destStApproach.id, chosenTrack);
        if (
          activeAspect === 'green' &&
          isPlatformTrackDiverging(chosenTrack, destDouble, destTotalPlats, destStApproach.id)
        ) {
          // Diverging turnout approach speed (Semboyan 6 / wesel belok)
          activeAspect = 'yellow';
          if (train.segmentProgress >= 0.84) {
            targetSpeedKmh = Math.min(targetSpeedKmh, 45);
          }
        }
      } else {
        train.approachingPlatformTrack = null;
        // ALL tracks at destination are physically occupied -> Home Signal (Sinyal Masuk) RED for BOTH stopping and LS trains!
        activeAspect = 'red';
        const homeStopProg = 0.93;
        midBlockStopCapProg = homeStopProg;
        midBlockStopHold = {
          reason: 'platform_queue',
          blockedBy: `Peron ${destStApproach.code} penuh`,
        };
        const distToHomeKm = Math.max(0, (homeStopProg - train.segmentProgress) * segDistKm);
        const vHomeBrake = Math.sqrt(2 * decelKmhPerSec * 3600 * distToHomeKm * 0.65);
        targetSpeedKmh = Math.min(targetSpeedKmh, Math.max(6, vHomeBrake));
      }
    }
    train.activeSignalAspect = activeAspect;

    const remSegKm = Math.max(0, (1 - train.segmentProgress) * segDistKm);
    if (willStopAtNext) {
      const vStationApproach = Math.max(
        8,
        Math.sqrt(2 * decelKmhPerSec * 3600 * remSegKm * 0.65)
      );
      targetSpeedKmh = Math.min(targetSpeedKmh, vStationApproach);
    } else {
      // Non-stop pass-through (LS): peek at next segment's entry speed limit
      const nextSegIdxPeek = train.currentSegmentIndex + train.direction;
      const nextSegIdPeek = route.segmentIds[nextSegIdxPeek];
      if (nextSegIdPeek && prevState.segments[nextSegIdPeek]) {
        const nextEntryLimit = getSegmentEffectiveSpeedLimit(prevState, nextSegIdPeek, 0.05)
          .effectiveLimitKmh;
        if (nextEntryLimit < targetSpeedKmh) {
          const vNextCurve = Math.sqrt(
            nextEntryLimit * nextEntryLimit + 2 * decelKmhPerSec * 3600 * remSegKm * 0.75
          );
          targetSpeedKmh = Math.min(targetSpeedKmh, vNextCurve);
        }
      }
    }

    targetSpeedKmh = Math.max(6, targetSpeedKmh);
    const prevSpeedKmh =
      typeof train.currentSpeedKmh === 'number'
        ? train.currentSpeedKmh
        : train.segmentProgress <= 0.005
          ? 0
          : targetSpeedKmh;

    let nextSpeedKmh: number;
    let motionPhase: TrainMotionPhase;
    if (prevSpeedKmh < targetSpeedKmh - 0.35) {
      nextSpeedKmh = Math.min(targetSpeedKmh, prevSpeedKmh + accelKmhPerSec * activeRunDtSec);
      motionPhase = 'accelerating';
    } else if (prevSpeedKmh > targetSpeedKmh + 0.35) {
      nextSpeedKmh = Math.max(targetSpeedKmh, prevSpeedKmh - decelKmhPerSec * activeRunDtSec);
      motionPhase = 'decelerating';
    } else {
      nextSpeedKmh = targetSpeedKmh;
      motionPhase = 'cruising';
    }

    train.currentSpeedKmh = Number(nextSpeedKmh.toFixed(1));
    train.targetSpeedKmh = Number(targetSpeedKmh.toFixed(1));
    train.motionPhase = motionPhase;

    train.stablingLocation = 'on_track';
    train.assignedPlatformTrack = null;

    const effectiveSpeedKmh = Math.max(5, (prevSpeedKmh + nextSpeedKmh) / 2);
    const kmTraveled = (effectiveSpeedKmh * activeRunDtSec) / 3600;
    const progressDelta = kmTraveled / segDistKm;

    // Enforce Mid-Block ABS / Home Signal Stop BEFORE crossing into an occupied block or full station!
    if (midBlockStopCapProg !== null && midBlockStopHold && train.segmentProgress + progressDelta >= midBlockStopCapProg) {
      const clampedDelta = Math.max(0, midBlockStopCapProg - train.segmentProgress);
      train.totalKm += clampedDelta * segDistKm;
      enterSignalHold(currentSegId, currentMove.toStId, midBlockStopHold, midBlockStopCapProg);
      claimTickBlock(train, currentSegId, currentMove.fromStId, currentMove.toStId, prevBlockIdx, midBlockStopCapProg);
      continue;
    }

    train.segmentProgress += progressDelta;
    train.totalKm += kmTraveled;

    // Update directional sub-block occupancy immediately when crossing a mid-petak block boundary (or leaving segment)
    const nextBlockIdxNow =
      train.segmentProgress >= 1 ? -1 : getProgressBlockIndex(train.segmentProgress, runBlockCount);
    if (nextBlockIdxNow !== prevBlockIdx) {
      releaseTickBlock(train.id, currentSegId, currentMove.fromStId, prevBlockIdx);
      if (nextBlockIdxNow >= 0) {
        train.currentBlockIndex = nextBlockIdxNow;
        claimTickBlock(train, currentSegId, currentMove.fromStId, currentMove.toStId, nextBlockIdxNow, train.segmentProgress);
      }
    }

    // Permanent track speed limits (mountain contours, curves, single-track) are ALREADY baked into GAPEKA
    // and NEVER count as delay! Only genuine abnormal slowdowns (Event TSR / TASPAT Darurat or crew shortage)
    // record a running delay cause relative to the segment's permanent scheduled speed.
    if (segLimitInfo.restrictionKind === 'event_tsr' || !crewAdequate) {
      const permSegSpeed = Math.min(
        100,
        getSegmentPermanentEffectiveSpeedKmh(
          currentSeg,
          prevState.stations[currentSeg.fromId],
          prevState.stations[currentSeg.toId]
        )
      );
      const scheduledLegMin = (kmTraveled / Math.max(10, permSegSpeed)) * 60;
      const actualLegMin = activeRunDtSec / 60;
      if (actualLegMin > scheduledLegMin + 0.015) {
        const lostMin = actualLegMin - scheduledLegMin;
        if (segLimitInfo.restrictionKind === 'event_tsr') {
          train.delayCauses = recordDelayCause(
            train.delayCauses,
            'tsr',
            lostMin,
            segLimitInfo.restrictionLabel
              ? `TASPAT (${segLimitInfo.restrictionLabel})`
              : DELAY_CAUSE_DEFAULT_LABELS.tsr,
            currentSeg.name
          );
        } else if (!crewAdequate) {
          train.delayCauses = recordDelayCause(
            train.delayCauses,
            'crew',
            lostMin,
            DELAY_CAUSE_DEFAULT_LABELS.crew,
            'Kecepatan dibatasi -22%'
          );
        }
      }
    }

    // Continuous real-time fuel burn from the locomotive's own onboard diesel tank (skipped for electric KRL!)
    if (!isEmu) {
      const burnedL = kmTraveled * metrics.fuelPerKmL;
      onboardFuel = Math.max(0, onboardFuel - burnedL);
      train.fuelLiters = Number(onboardFuel.toFixed(1));
    } else {
      train.fuelLiters = 0;
    }

    // Real-World 3-Tier Maintenance Accumulation (NO daily wear % decay):
    // 1. Pemeriksaan Habis Dinas: tracks actual km since last check (max 800 km, auto-checked at terminus turnaround)
    // 2. Perawatan Berkala (P1/P3/P6/P12): tracks effective km (mountain segments 1.25x) & calendar (30 days/step)
    // 3. Perawatan Akhir / Overhaul (PA Balai Yasa): tracks effective km (350k-450k km) & calendar (2y / 4y CC 206)
    const onboardCount =
      train.passengersOnboard.economy +
      train.passengersOnboard.executive +
      train.passengersOnboard.luxury;
    const lfCap = isEmu ? (metrics.totalCommuterCapacity ?? metrics.totalSeats) : metrics.totalSeats;
    const currentLf = lfCap > 0 ? onboardCount / lfCap : 0;
    const isSteepMountain = currentSeg.grade === 'mountain';
    const effectiveMaintKm = kmTraveled * (isSteepMountain ? MOUNTAIN_MAINT_KM_MULT : 1.0);
    train.maintenance.dailyKmSinceCheck = Number(
      (train.maintenance.dailyKmSinceCheck + kmTraveled).toFixed(2)
    );
    train.maintenance.periodicEffectiveKm = Number(
      (train.maintenance.periodicEffectiveKm + effectiveMaintKm).toFixed(2)
    );
    train.maintenance.paEffectiveKm = Number(
      (train.maintenance.paEffectiveKm + effectiveMaintKm).toFixed(2)
    );

    const maintEval = evaluateTrainMaintenance(train, nextSimSec);
    train.condition = maintEval.derivedConditionCompat;

    // One-shot Proactive Maintenance Alerts (only fires when entering a new urgency tier for a cycle)
    if (maintEval.overallUrgency !== 'ok' && train.pendingTransition?.kind !== 'maintenance') {
      const alertKey = `${maintEval.worstKind}_${maintEval.overallUrgency}`;
      if (train.maintenance.lastAlertKey !== alertKey) {
        train.maintenance.lastAlertKey = alertKey;
        const spec = getMaintenanceTierSpec(maintEval.worstKind, train.locoSpecId);
        if (maintEval.overallUrgency === 'critical') {
          train.wearAlertLevel = 'crit20';
          newsLog = addNews(
            newsLog,
            nextSimSec,
            `KRITIS OVERDUE ${spec.shortLabel.toUpperCase()}: ${train.name}`,
            `Melewati batas aman perawatan (${Math.round(maintEval.worstRatio * 100)}%)! Risiko gagal rem & BLB tinggi — segera jadwalkan ${spec.label} atau ganti lokomotif.`,
            'alert'
          );
          if (emitVisualEvents) {
            const pos = getTrainGeoPosition(prevState, train);
            events.push({
              id: `evt_maint_crit_${train.id}_${Math.floor(nextSimSec)}`,
              lat: pos.lat,
              lng: pos.lng,
              text: maintEval.summaryLabel,
              kind: 'alert',
              createdAtMs: nowRealMs,
            });
            cues.push('alert');
          }
        } else if (maintEval.overallUrgency === 'overdue') {
          train.wearAlertLevel = 'warn25';
          newsLog = addNews(
            newsLog,
            nextSimSec,
            `OVERDUE ${spec.shortLabel.toUpperCase()}: ${train.name}`,
            `Perawatan ${spec.label} melewati masa tenggang (${Math.round(maintEval.worstRatio * 100)}%). Risiko BLB mekanis meningkat & reputasi terpengaruh.`,
            'warn'
          );
        } else if (maintEval.overallUrgency === 'due') {
          newsLog = addNews(
            newsLog,
            nextSimSec,
            `Jatuh Tempo ${spec.shortLabel}: ${train.name}`,
            `${spec.label} sudah jatuh tempo (masa tenggang aman s.d. 115%, belum BLB). Jadwalkan masuk ${spec.facility === 'balai_yasa' ? 'Balai Yasa' : 'Depo'} setelah tiba di stasiun akhir.`,
            'warn'
          );
        } else if (maintEval.overallUrgency === 'upcoming') {
          newsLog = addNews(
            newsLog,
            nextSimSec,
            `Segera Jadwal ${spec.shortLabel}: ${train.name}`,
            `${spec.label} telah mencapai ${Math.round(maintEval.worstRatio * 100)}% siklus. Rencanakan jadwal servis di ${spec.facility === 'balai_yasa' ? 'Balai Yasa' : 'Depo'}.`,
            'info'
          );
        }
      }
    } else if (maintEval.overallUrgency === 'ok') {
      train.wearAlertLevel = 'none';
      train.maintenance.lastAlertKey = null;
    }

    // Helper: Trigger Mid-Track BLB + Full Per-OD Ticket Refund + 75% Bus Substitution
    const triggerMidTrackBlb = (
      reason: BlbReason,
      headline: string,
      detail: string,
      fixCost: number,
      repPenalty: number
    ) => {
      train.status = 'breakdown';
      train.currentSpeedKmh = 0;
      train.targetSpeedKmh = 0;
      train.motionPhase = 'stopped';
      train.breakdownSinceSimSec = nextSimSec;
      train.assignedRescueUnitId = null;
      train.breakdownFixCost = fixCost;
      train.blbReason = reason;
      train.blbSummary = detail;
      train.blbAtStation = false;
      train.blbPendingPaxResolution = false;

      const comp = computeMidTrackBlbCompensation(
        train.passengerManifest ?? [],
        financialPolicy,
        train.passengersOnboard,
        route.fares
      );
      if (comp.totalCost > 0) {
        cash -= comp.totalCost;
        finance.todayCompensationCost = (finance.todayCompensationCost ?? 0) + comp.totalCost;
        recordRouteCompensation(route, comp.totalCost);
      }
      train.passengerManifest = [];
      train.passengersOnboard = { economy: 0, executive: 0, luxury: 0 };

      recordOtpEvent(
        train.id,
        train.name,
        route.name,
        train.delayMin ?? 60,
        0,
        'incident',
        `BLB: ${headline}`
      );
      applyRepDelta(repPenalty, `${train.name}: ${headline}`, 'incident');
      socialSignals.push({
        category:
          reason === 'brake_failure_derailment' || reason === 'collision'
            ? 'accident_crisis'
            : 'breakdown',
        severity:
          reason === 'brake_failure_derailment' || reason === 'collision'
            ? 'critical'
            : 'high',
        trainsetId: train.id,
        routeId: route.id,
        stationId: train.lastStationId,
        trainName: train.name,
        routeName: route.name,
        stationName: prevState.stations[train.lastStationId]?.name,
      });
      newsLog = addNews(
        newsLog,
        nextSimSec,
        `BLB! ${headline}: ${train.name}`,
        comp.totalPassengers > 0
          ? `${detail} Kompensasi ${comp.totalPassengers} pnp (${comp.uniqueOdCount} relasi OD): Refund 100% Rp ${(comp.ticketRefund / 1_000_000).toFixed(1)} jt + Bus 75% Rp ${(comp.busCost / 1_000_000).toFixed(1)} jt.`
          : detail,
        'alert'
      );
      if (emitVisualEvents) {
        const pos = getTrainGeoPosition(prevState, train);
        events.push({
          id: `evt_blb_${train.id}_${Math.floor(nextSimSec)}`,
          lat: pos.lat,
          lng: pos.lng,
          text: 'BLB!',
          kind: 'alert',
          createdAtMs: nowRealMs,
        });
        cues.push('alert');
      }
    };

    // Safety Failure Model (ONLY triggers when a maintenance cycle is OVERDUE or CRITICAL!):
    // 1. Critical Overdue (>= 135%) -> 2.5% chance of brake failure per mountain segment transit -> curve overspeed derailment!
    //    On flat segment with a stopped train ahead -> automatic collision!
    if (maintEval.isCritical && kmTraveled > 0) {
      const rBrake = nextRandom(rng);
      rng = rBrake.nextRng;
      const segTransitFraction = kmTraveled / Math.max(1, segDistKm);
      const brakeFailProb = 0.025 * segTransitFraction;
      if (rBrake.value < brakeFailProb) {
        const rFat = nextRandom(rng);
        rng = rFat.nextRng;
        const rDrv = nextRandom(rng);
        rng = rDrv.nextRng;

        const stoppedAhead = Object.values(trainsets).find((o) => {
          if (o.id === train.id || !o.routeId) return false;
          if (o.status !== 'breakdown' && o.status !== 'waiting_signal') return false;
          const oRoute = routes[o.routeId];
          const oMove = oRoute ? getSegEndpoints(oRoute, o.currentSegmentIndex, o.direction) : null;
          return oMove?.segId === currentSegId;
        });

        if (currentSeg.grade === 'mountain') {
          const acc = buildAccidentIncident(prevState, train, 'derailment', currentSegId, rFat.value, rDrv.value);
          accidentIncidents.unshift(acc);
          const workHours = 12 + Math.round(rFat.value * 12); // 12–24 jam (sebanding terbalik jumlah NR)
          const hzId = `HZ_DERAIL_${currentSegId}_${Math.floor(nextSimSec)}`;
          trackHazards[hzId] = {
            id: hzId,
            kind: 'derailment',
            segmentIds: [currentSegId],
            title: `Anjlokan ${train.name} (${currentSeg.name})`,
            summary: `Gagal rem di tikungan pegunungan (${maintEval.summaryLabel}). Butuh evakuasi Kereta Penolong (${workHours} jam dasar).`,
            createdAtSimSec: nextSimSec,
            totalWorkSimSec: workHours * 3600,
            remainingWorkSimSec: workHours * 3600,
            assignedRescueIds: [],
            resolved: false,
          };
          triggerMidTrackBlb(
            'brake_failure_derailment',
            'ANJLOKAN GAGAL REM',
            `Gagal rem akibat perawatan ${maintEval.summaryLabel} di pegunungan ${currentSeg.name}! ${acc.totalCasualties} korban jiwa (masinis ${acc.driverSurvived ? 'selamat' : 'gugur'}). Kirim NR (${workHours}j) & bayar santunan!`,
            480_000_000,
            -acc.repPenaltyApplied
          );
          continue;
        } else if (stoppedAhead) {
          const acc = buildAccidentIncident(prevState, train, 'collision', currentSegId, rFat.value, rDrv.value);
          accidentIncidents.unshift(acc);
          const workHours = 14;
          const hzId = `HZ_COLL_${currentSegId}_${Math.floor(nextSimSec)}`;
          trackHazards[hzId] = {
            id: hzId,
            kind: 'collision',
            segmentIds: [currentSegId],
            title: `Tabrakan ${train.name} × ${stoppedAhead.name}`,
            summary: `Gagal rem (${maintEval.summaryLabel}) menabrak rangkaian berhenti di petak datar ${currentSeg.name}.`,
            createdAtSimSec: nextSimSec,
            totalWorkSimSec: workHours * 3600,
            remainingWorkSimSec: workHours * 3600,
            assignedRescueIds: [],
            resolved: false,
          };
          triggerMidTrackBlb(
            'collision',
            'TABRAKAN KA (GAGAL REM)',
            `Menabrak ${stoppedAhead.name} di ${currentSeg.name}! ${acc.totalCasualties} korban jiwa. Evakuasi NR & bayar santunan!`,
            650_000_000,
            -acc.repPenaltyApplied
          );
          continue;
        }
      }
    }

    // 2. Human Error from severely low crew salary (<0.85x): tiny dispatcher error risk
    if (staff.salaryMultiplier < 0.85 && kmTraveled > 0) {
      const rHum = nextRandom(rng);
      rng = rHum.nextRng;
      if (rHum.value < (0.85 - staff.salaryMultiplier) * 0.0008 * kmTraveled) {
        triggerMidTrackBlb(
          'human_error',
          'BLB HUMAN ERROR PETUGAS',
          `Kesalahan sinyal/pemberangkatan akibat gaji kru rendah (${Math.round(staff.salaryMultiplier * 100)}%) di ${currentSeg.name}.`,
          160_000_000,
          -3.5
        );
        continue;
      }
    }

    // 3. Overdue Mechanical BLB Risk (115%..155% progressive probability; >=155% guaranteed mechanical BLB)
    if (maintEval.isOverdue && kmTraveled > 0) {
      const excess = Math.max(0, maintEval.worstRatio - 1.15);
      const spec = getMaintenanceTierSpec(maintEval.worstKind, train.locoSpecId);
      if (maintEval.worstRatio >= 1.55) {
        triggerMidTrackBlb(
          'mechanical',
          `BLB SARANA (${maintEval.summaryLabel})`,
          `Kereta dipaksa beroperasi jauh melampaui jadwal ${spec.label} (${Math.round(maintEval.worstRatio * 100)}%) di ${currentSeg.name}. Kirim Kereta Penolong (NR)!`,
          220_000_000,
          -3.0
        );
        continue;
      } else {
        const rMech = nextRandom(rng);
        rng = rMech.nextRng;
        const mechProb =
          excess * (maintEval.isCritical ? 0.004 : 0.0012) * kmTraveled * (isSteepMountain ? 1.5 : 1.0);
        if (rMech.value < mechProb) {
          triggerMidTrackBlb(
            'mechanical',
            `BLB SARANA (${maintEval.summaryLabel})`,
            `Gangguan mekanis akibat menunggak ${spec.label} (${Math.round(maintEval.worstRatio * 100)}%) di ${currentSeg.name}. Kirim Kereta Penolong (NR)!`,
            220_000_000,
            -2.5
          );
          continue;
        }
      }
    }

    // Arrived at end of current segment
    if (train.segmentProgress >= 1) {
      train.segmentProgress = 0;
      train.currentBlockIndex = 0;
      train.signalStopProgress = null;
      const arrivedStationId =
        train.direction === 1
          ? route.stationIds[train.currentSegmentIndex + 1]
          : route.stationIds[train.currentSegmentIndex];
      train.lastStationId = arrivedStationId;
      // Inherit the locked approaching platform track seamlessly (no teleport!), verifying zero collision on arrival!
      const lockedArrivalTrack = train.approachingPlatformTrack;
      if (lockedArrivalTrack) {
        unreserveStationPlatform(arrivedStationId, lockedArrivalTrack);
        const occOnArr = getStationPlatformOccupancy(trainsets, arrivedStationId, train.id);
        // Block signals keep trains apart at a junction; it has no platform to swap to
        if (
          prevState.stations[arrivedStationId]?.isJunctionNode ||
          !occOnArr.has(lockedArrivalTrack)
        ) {
          train.assignedPlatformTrack = lockedArrivalTrack;
        } else {
          const arrStGuard = prevState.stations[arrivedStationId];
          const prevStForArr =
            train.direction === 1
              ? route.stationIds[train.currentSegmentIndex]
              : route.stationIds[train.currentSegmentIndex + 1];
          const arrAxisGuard = resolveApproachAxisSign(
            prevState,
            prevStForArr,
            arrivedStationId,
            train.direction
          );
          const nextSegAfterArr = getSegEndpoints(
            route,
            train.currentSegmentIndex + train.direction,
            train.direction
          );
          const nextRealAfterArr = arrStGuard
            ? findNextRealStationId(
                prevState,
                route,
                arrStGuard.id,
                nextSegAfterArr?.toStId,
                train.direction
              )
            : nextSegAfterArr?.toStId;
          const altArrivalTrack = arrStGuard
            ? allocateSmartStationPlatformTrack(
                prevState,
                trainsets,
                arrStGuard,
                train,
                route,
                arrAxisGuard,
                nextSegAfterArr?.segId ?? currentSegId,
                true,
                true,
                false,
                tickReservedPlatforms.get(arrivedStationId),
                null,
                nextSegAfterArr?.toStId,
                true,
                false,
                currentSegId,
                nextRealAfterArr
              )
            : null;
          train.assignedPlatformTrack = altArrivalTrack ?? lockedArrivalTrack;
        }
      }
      train.approachingPlatformTrack = null;
      train.departingPlatformTrack = null;

      const atEndForward =
        train.direction === 1 && train.currentSegmentIndex >= route.segmentIds.length - 1;
      const atEndBackward = train.direction === -1 && train.currentSegmentIndex <= 0;

      // CHECK SCHEDULED AUTOMATIC/MANUAL TRANSITION (Reassignment or Depot Maintenance) upon physically reaching target station!
      // NEVER teleports an active train to the opposite terminus: if targetStationId is on the current route,
      // the train completes its journey (turning around if needed) until it physically arrives at targetStationId!
      const pt = train.pendingTransition;
      const targetOnCurrentRoute = pt ? route.stationIds.includes(pt.targetStationId) : false;
      const reachedPlannedTarget = Boolean(
        pt &&
          (arrivedStationId === pt.targetStationId ||
            (!targetOnCurrentRoute && (atEndForward || atEndBackward)))
      );
      if (pt && reachedPlannedTarget) {
        if (pt.journeyChange) {
          const result = applyJourneyChangeAtStation(
            { ...prevState, simTimeSec: nextSimSec, routes, trainsets }, train, pt
          );
          if (result) {
            Object.assign(train, result.train);
            if (atEndForward || atEndBackward) countFinishedTrip(train, route);
            cash -= result.compensation;
            finance.todayCompensationCost = (finance.todayCompensationCost ?? 0) + result.compensation;
            recordRouteCompensation(route, result.compensation);
            newsLog = addNews(newsLog, nextSimSec, result.title, result.detail, 'info');
            continue;
          }
          train.pendingTransition = null;
          newsLog = addNews(newsLog, nextSimSec, 'Perubahan perjalanan dibatalkan',
            `Stasiun atau relasi tujuan ${train.name} sudah tidak tersedia.`, 'warn');
        } else if (pt.kind === 'maintenance') {
          if (tryEnterMaintenanceBay(train, route, pt.maintenanceKind)) {
            if (atEndForward || atEndBackward) countFinishedTrip(train, route);
            continue;
          }
        } else if (pt.kind === 'reassign') {
          // Penumpangnya sudah diantar dan pendapatannya sudah masuk, jadi tripnya tetap dihitung
          if (atEndForward || atEndBackward) countFinishedTrip(train, route);
          const targetRoute = pt.targetRouteId ? routes[pt.targetRouteId] : null;
          train.passengersOnboard = { economy: 0, executive: 0, luxury: 0 };
          train.pendingTransition = null;
          train.tripDepartureSimSec = undefined;
          train.delayMin = 0;
          train.signalHoldReason = undefined;
          train.signalBlockedByTrain = undefined;
          train.signalBlockedSegId = undefined;

          if (!targetRoute) {
            if (pt.parking) {
              Object.assign(train, parkTrainAtFacility(train, pt.parking));
              const name = pt.parking.facility === 'balai_yasa'
                ? getBalaiYasaAtStation(prevState, pt.parking.stationId)?.name ?? 'Balai Yasa'
                : `Depo ${prevState.stations[pt.parking.stationId]?.name ?? pt.parking.stationId}`;
              newsLog = addNews(newsLog, nextSimSec, `${train.name} Parkir di ${name}`,
                'Rangkaian selesai dinas dan siap untuk Maintenance manual.', 'info');
              continue;
            }
            train.routeId = null;
            train.assignedRouteIds = [];
            train.assignedSlotId = undefined;
            train.status = 'parked';
            train.timerSimSec = 0;
            newsLog = addNews(
              newsLog,
              nextSimSec,
              `${train.name} Selesai Dinas & Parkir Depo`,
              `Berhenti teratur di ${prevState.stations[arrivedStationId]?.name ?? arrivedStationId}.`,
              'info'
            );
            continue;
          } else {
            const newDir: 1 | -1 = pt.targetDirection ?? 1;
            const startSegIdx = newDir === 1 ? 0 : Math.max(0, targetRoute.segmentIds.length - 1);
            const newStartSt =
              newDir === 1
                ? targetRoute.stationIds[0]
                : targetRoute.stationIds[targetRoute.stationIds.length - 1];
            const depMin = pt.targetDepartureMin ?? targetRoute.schedule?.firstDepartureMin ?? 360;
            const simMinNow = (((nextSimSec / 60) % 1440) + 1440) % 1440;
            let waitMin = (((depMin % 1440) + 1440) % 1440) - simMinNow;
            if (waitMin < 0) waitMin += 1440;
            // Strictly wait until the exact scheduled departure minute of the new schedule (never auto-depart early!)
            const waitSec = Math.max(12, Math.round(waitMin * 60));

            const existingRoster = getTrainAssignedRouteIds(train).filter((rid) => Boolean(routes[rid]));
            train.routeId = targetRoute.id;
            train.assignedRouteIds = existingRoster.includes(targetRoute.id)
              ? existingRoster
              : [targetRoute.id];
            train.direction = newDir;
            train.currentSegmentIndex = startSegIdx;
            train.lastStationId = newStartSt;
            train.currentTripNo = pt.targetTripNo ?? 1;
            train.scheduledDepartureMin = depMin;
            train.assignedSlotId = pt.targetSlotId;
            train.status = waitMin <= 2 ? 'boarding' : 'waiting_schedule';
            train.timerSimSec = waitSec;
            newsLog = addNews(
              newsLog,
              nextSimSec,
              `Pindah Jadwal Otomatis: ${targetRoute.name}`,
              `${train.name} berhenti di ${prevState.stations[newStartSt]?.name ?? newStartSt} dan siap berangkat jadwal baru pukul ${formatMinutesHHMM(depMin)} WIB.`,
              'good'
            );
            continue;
          }
        }
      }

      if (atEndForward || atEndBackward) {
        // Reached terminus! Stop completely (0 km/h) & run Slot-Pool Claimer + Return-to-Base Idle Guard!
        train.currentSpeedKmh = 0;
        train.targetSpeedKmh = 0;
        train.motionPhase = 'stopped';
        const tripDelayMin = train.delayMin ?? 0;
        train.tripDepartureSimSec = undefined;
        const rosteredPick = pickNextRosteredDeparture(
          routes,
          train,
          arrivedStationId,
          nextSimSec,
          trainsets,
          prevState.stations
        );
        if (rosteredPick) {
          const rotated = rosteredPick.route.id !== train.routeId;
          train.routeId = rosteredPick.route.id;
          train.direction = rosteredPick.direction;
          train.currentSegmentIndex = rosteredPick.startSegIdx;
          train.status = rosteredPick.slot.alignedToSlot ? 'waiting_schedule' : 'turnaround';
          train.timerSimSec = rosteredPick.slot.waitSimSec;
          train.scheduledDepartureMin = rosteredPick.slot.departureMin;
          train.currentTripNo = rosteredPick.slot.tripNo;
          train.assignedSlotId = rosteredPick.slotId;
          train.claimedDepartureSimSec = nextSimSec + rosteredPick.slot.waitSimSec;
          if (rotated) {
            const stName = prevState.stations[arrivedStationId]?.name ?? arrivedStationId;
            newsLog = addNews(
              newsLog,
              nextSimSec,
              `Rotasi Rangkaian Idle: ${rosteredPick.route.name}`,
              `${train.name} memanfaatkan waktu idle di ${stName} untuk dinas ${rosteredPick.route.name} (brkt ${formatMinutesHHMM(rosteredPick.slot.departureMin)} WIB).`,
              'info'
            );
          }
        } else {
          const nextDir: 1 | -1 = train.direction === 1 ? -1 : 1;
          const nextSlot = getNextGapekaDeparture(route, nextSimSec, nextDir, route.turnaroundMin);
          train.direction = nextDir;
          train.status = nextSlot.alignedToSlot ? 'waiting_schedule' : 'turnaround';
          train.timerSimSec = nextSlot.waitSimSec;
          train.scheduledDepartureMin = nextSlot.departureMin;
          train.currentTripNo = nextSlot.tripNo;
          train.assignedSlotId = `${nextDir === 1 ? 'out' : 'ret'}_${nextSlot.tripNo}`;
          train.claimedDepartureSimSec = nextSimSec + nextSlot.waitSimSec;
        }
        train.delayMin = 0;
        train.delayCauses = [];
        train.signalHoldReason = undefined;
        train.signalBlockedByTrain = undefined;
        train.signalBlockedSegId = undefined;
        countFinishedTrip(train, route, tripDelayMin);

        // Freight cargo delivery, revenue booking, B2B contract crediting & terminal handling dwell!
        if (isFreightRoute(route) || trainIsFreight) {
          const delivered = train.cargoOnboard;
          const destTerm = getStationFreightTerminal(
            { freightTerminals, company: prevState.company },
            arrivedStationId
          );
          const handlingSec = computeFreightHandlingDurationSec(metrics, destTerm.level);
          if (train.timerSimSec < handlingSec) {
            train.timerSimSec = handlingSec;
          }

          if (delivered && delivered.tons > 0) {
            const distKm = Math.max(10, route.totalDistanceKm);
            const freightRev = Math.round(
              delivered.tons * distKm * delivered.ratePerTonKm * FINANCIAL_CYCLE_DAYS
            );
            cash += freightRev;
            finance.todayFreightRevenue = (finance.todayFreightRevenue ?? 0) + freightRev;
            finance.lifetimeRevenue += freightRev;
            finance.lifetimeCargoTons = (finance.lifetimeCargoTons ?? 0) + delivered.tons;
            route.totalRevenue += freightRev;
            route.todayRevenue = (route.todayRevenue ?? 0) + freightRev;
            route.totalCargoTons = (route.totalCargoTons ?? 0) + delivered.tons;
            route.todayCargoTons = (route.todayCargoTons ?? 0) + delivered.tons;
            train.totalTonsDelivered = (train.totalTonsDelivered ?? 0) + delivered.tons;

            if (emitVisualEvents) {
              const st = prevState.stations[arrivedStationId];
              if (st) {
                events.push({
                  id: `evt_freight_${train.id}_${Math.floor(nextSimSec)}`,
                  lat: st.lat,
                  lng: st.lng,
                  text: `+${delivered.tons}t · Rp ${(freightRev / 1_000_000).toFixed(0)}jt`,
                  kind: 'income',
                  createdAtMs: nowRealMs,
                });
              }
            }

            // Credit matching active B2B FreightContract!
            const matchedContract = findMatchingActiveFreightContract(
              { freightContracts },
              route,
              train
            );
            if (matchedContract && freightContracts[matchedContract.id]) {
              const fc = freightContracts[matchedContract.id];
              fc.deliveredTons = Math.min(fc.targetTons, fc.deliveredTons + delivered.tons);
              if (fc.deliveredTons >= fc.targetTons && fc.status === 'active') {
                fc.status = 'completed';
                contractsCompleted += 1;
                cash += fc.completionBonusRp;
                finance.todayFreightRevenue =
                  (finance.todayFreightRevenue ?? 0) + fc.completionBonusRp;
                finance.lifetimeRevenue += fc.completionBonusRp;
                researchPointsDelta += fc.rewardRp;
                applyRepDelta(fc.rewardRep, `Kontrak Kargo Tuntas: ${fc.title}`, 'expansion');
                newsLog = addNews(
                  newsLog,
                  nextSimSec,
                  `Kontrak Kargo Tuntas: ${fc.title}`,
                  `Target ${fc.targetTons.toLocaleString('id-ID')} ton tercapai! Bonus Rp ${(fc.completionBonusRp / 1_000_000_000).toFixed(2)} M, +${fc.rewardRep} Rep & +${fc.rewardRp} RP.`,
                  'good'
                );
                if (emitVisualEvents) cues.push('milestone');
              }
            }
          }
          train.cargoOnboard = null;
        }

        // Automatic Pemeriksaan Habis Dinas (Harian) at Terminus Turnaround:
        // Runs automatically without manual clicking if turnaround rest >= 20 min (15 min during tutorial) & cash >= Rp 4 jt!
        const minRestForDaily =
          prevState.tutorialStep !== 'done' ? 15 : DAILY_CHECK_MIN_TURNAROUND_MIN;
        const availRestMin = Math.max(route.turnaroundMin, train.timerSimSec / 60);
        const shouldDailyCheck =
          train.maintenance.dailyKmSinceCheck >= 10 || train.maintenance.tripsSinceDailyCheck >= 1;
        if (shouldDailyCheck) {
          if (availRestMin >= minRestForDaily && cash >= DAILY_CHECK_COST_RP) {
            cash -= DAILY_CHECK_COST_RP;
            finance.todayMaintenanceCost += DAILY_CHECK_COST_RP;
            route.totalMaintenanceCost = (route.totalMaintenanceCost ?? 0) + DAILY_CHECK_COST_RP;
            route.todayMaintenanceCost = (route.todayMaintenanceCost ?? 0) + DAILY_CHECK_COST_RP;
            train.maintenance.dailyKmSinceCheck = 0;
            train.maintenance.tripsSinceDailyCheck = 0;
            train.maintenance.lastDailyCheckSimSec = nextSimSec;
            const afterDailyEval = evaluateTrainMaintenance(train, nextSimSec);
            train.condition = afterDailyEval.derivedConditionCompat;
            if (afterDailyEval.overallUrgency === 'ok') {
              train.wearAlertLevel = 'none';
              train.maintenance.lastAlertKey = null;
            }
          } else if (train.maintenance.dailyKmSinceCheck >= 600) {
            const skipReason =
              availRestMin < minRestForDaily
                ? `jeda turnaround terlalu singkat (${Math.round(availRestMin)} mnt < ${minRestForDaily} mnt)`
                : 'kas tidak mencukupi (Rp 4 jt)';
            newsLog = addNews(
              newsLog,
              nextSimSec,
              `Habis Dinas Tertunda: ${train.name}`,
              `Pemeriksaan Habis Dinas di ${prevState.stations[arrivedStationId]?.name ?? arrivedStationId} dilewati karena ${skipReason} (${Math.round(train.maintenance.dailyKmSinceCheck)}/800 km).`,
              'warn'
            );
          }
        }

        // Optional Depot Auto-Schedule at Terminus for P1-P12 and/or PA Balai Yasa
        if (!train.pendingTransition) {
          const termMaintEval = evaluateTrainMaintenance(train, nextSimSec);
          if (fuel.autoSchedulePa && termMaintEval.pa.ratio >= 1.0 && canOverhaulTrain(prevState, train)) {
            if (!tryEnterMaintenanceBay(train, route, 'PA')) {
              const stName = prevState.stations[arrivedStationId]?.name ?? arrivedStationId;
              train.pendingTransition = {
                kind: 'maintenance',
                mode: 'auto',
                targetStationId: arrivedStationId,
                maintenanceKind: 'PA',
                summary: `Auto-Jadwal Overhaul PA (${resolveBalaiYasaName(arrivedStationId, prevState.stations, train.locoSpecId)}) di ${stName}`,
              };
            }
          } else if (fuel.autoSchedulePeriodic && termMaintEval.periodic.ratio >= 1.0) {
            const pKind = termMaintEval.periodic.kind;
            if (!tryEnterMaintenanceBay(train, route, pKind)) {
              const stName = prevState.stations[arrivedStationId]?.name ?? arrivedStationId;
              train.pendingTransition = {
                kind: 'maintenance',
                mode: 'auto',
                targetStationId: arrivedStationId,
                maintenanceKind: pKind,
                summary: `Auto-Jadwal Perawatan ${pKind} di Depo ${stName}`,
              };
            }
          }
        }
        researchPointsDelta +=
          isExpansionUnlocked(prevState, 'freight') || isExpansionUnlocked(prevState, 'tourism')
            ? 6
            : 4;

        // Rolling-Window OTP & reputation adjustment based on real arrival punctuality (delayMin), crew readiness, & turnaround!
        const tripOtp = scoreTripOtp(tripDelayMin, crewAdequate, route.turnaroundMin);
        recordOtpEvent(
          train.id,
          train.name,
          route.name,
          tripDelayMin,
          tripOtp.score,
          tripOtp.outcome,
          tripOtp.reason
        );

        if (tripDelayMin >= 8) {
          const delayPen = -Math.min(1.5, Number((0.4 + tripDelayMin * 0.06).toFixed(2)));
          applyRepDelta(
            delayPen,
            `${train.name} tiba terlambat +${Math.round(tripDelayMin)} mnt di ${arrivedStationId}`,
            'otp'
          );
          if (tripDelayMin >= 20) {
            socialSignals.push({
              category: 'major_delay',
              severity: tripDelayMin >= 45 ? 'high' : 'medium',
              trainsetId: train.id,
              routeId: route.id,
              stationId: arrivedStationId,
              trainName: train.name,
              routeName: route.name,
              stationName: prevState.stations[arrivedStationId]?.name ?? arrivedStationId,
              delayMin: Math.round(tripDelayMin),
            });
          }
        } else if (tripDelayMin < 2) {
          const qualityBonus =
            (metrics.hasDining ? 0.2 : 0) +
            (metrics.netPowerKw >= 0 && train.condition >= 85 ? 0.15 : 0);
          applyTripRepGain(
            Number((0.45 + qualityBonus).toFixed(2)),
            qualityBonus > 0
              ? `${train.name} tiba tepat waktu dengan layanan kabin prima`
              : `${train.name} tiba tepat waktu di ${arrivedStationId}`,
            'service'
          );
        } else {
          applyTripRepGain(0.15, `${train.name} menyelesaikan perjalanan ke ${arrivedStationId}`, 'otp');
        }

        // Check active PSO contracts matching route endpoints
        for (const pso of Object.values(psoContracts)) {
          if (!pso.active || pso.completed) continue;
          const startId = route.stationIds[0];
          const endId = route.stationIds[route.stationIds.length - 1];
          const matchesEnds =
            Boolean(pso.anyRoute) ||
            (startId === pso.fromId && endId === pso.toId) ||
            (startId === pso.toId && endId === pso.fromId);
          const matchesOrder = pso.consistOrder
            ? evaluateContractConsistOrder(train.locoSpecId, train.carriageSpecIds, pso.consistOrder)
                .isCompliant
            : true;
          if (
            matchesEnds &&
            matchesOrder &&
            route.fares.economy <= pso.maxEconomyFare &&
            otpPercent >= pso.minOtpPercent
          ) {
            pso.completedTrips += 1;
            const subsidyRp = applyDirectionToPsoSubsidy(prevState, pso.subsidyPerTrip);
            cash += subsidyRp;
            finance.todayPsoRevenue += subsidyRp;
            finance.lifetimeRevenue += subsidyRp;
            if (pso.completedTrips >= pso.targetTrips) {
              pso.completed = true;
              pso.active = false;
              contractsCompleted += 1;
              cash += pso.completionBonus;
              applyRepDelta(pso.rewardRep ?? 5, `Kontrak PSO Tuntas: ${pso.title}`, 'expansion');
              newsLog = addNews(
                newsLog,
                nextSimSec,
                `Kontrak PSO Tuntas: ${pso.title}`,
                `Bonus Rp ${(pso.completionBonus / 1_000_000).toFixed(0)} jt diterima!`,
                'good'
              );
              if (emitVisualEvents) cues.push('milestone');
            }
          }
        }

        // Check active Ministry & Regional Government MoU contracts matching this route & consist SLA
        for (const govC of Object.values(govCoop.contracts)) {
          if (govC.status !== 'active') continue;
          const routeCheck = doesRouteServeGovContract(route, govC);
          if (
            routeCheck.allRouteReqsMet &&
            doesTrainMeetGovConsist(train, govC, metrics) &&
            otpPercent >= govC.minOtpPercent
          ) {
            govC.routeActivated = true;
            govC.completedTrips += 1;
            cash += govC.subsidyPerTrip;
            finance.todayGovSubsidyRevenue = (finance.todayGovSubsidyRevenue ?? 0) + govC.subsidyPerTrip;
            finance.lifetimeRevenue += govC.subsidyPerTrip;
            if (govC.completedTrips >= govC.targetTrips) {
              govC.status = 'completed';
              contractsCompleted += 1;
              cash += govC.completionBonus;
              finance.todayGovSubsidyRevenue =
                (finance.todayGovSubsidyRevenue ?? 0) + govC.completionBonus;
              finance.lifetimeRevenue += govC.completionBonus;
              researchPointsDelta += govC.rewardRp;
              applyRepDelta(
                govC.rewardRep,
                `MoU ${govC.agencyName} Tuntas: ${govC.title}`,
                'expansion'
              );
              newsLog = addNews(
                newsLog,
                nextSimSec,
                `MoU ${govC.agencyName} Tuntas: ${govC.title}`,
                `Bonus +Rp ${(govC.completionBonus / 1_000_000_000).toFixed(1)} M, +${govC.rewardRp} RP & +${govC.rewardRep} Reputasi diterima! Koridor tetap aktif permanen.`,
                'good'
              );
              if (emitVisualEvents) cues.push('milestone');
            }
          }
        }
      } else {
        // Intermediate station: STOP if selected in route.stopStationIds, else PASS THROUGH (Langsung / LS)!
        const stopSet = getTickRouteStopSet(route);
        train.currentSegmentIndex += train.direction;

        if (stopSet.has(arrivedStationId)) {
          // DYNAMIC STATION DWELL TIME:
          // Base class dwell + scheduled GAPEKA crossing/overtake extension + live crossing/overtake extension + crowd penalty!
          const dwellInfo = getTickScheduledDwellInfo(route, arrivedStationId);
          let dynamicDwellSec = dwellInfo.baseMin * 60;
          let extraSec = (dwellInfo.crossingExtraMin + dwellInfo.overtakeExtraMin) * 60;

          // Live check: if next single-track segment is occupied OR a faster Express is closing in behind,
          // automatically add dynamic dwell buffer at this station's side platform!
          const upcomingMove = getSegEndpoints(route, train.currentSegmentIndex, train.direction);
          let liveHoldReason: Trainset['signalHoldReason'] | undefined;
          let liveHoldBy: string | undefined;
          if (upcomingMove && extraSec === 0) {
            const liveHold = checkBlockEntryClearance(
              train.id,
              upcomingMove.segId,
              upcomingMove.fromStId,
              upcomingMove.toStId,
              myPriority
            );
            if (liveHold) {
              extraSec = liveHold.reason === 'crossing' ? 360 : 300;
              liveHoldReason = liveHold.reason;
              liveHoldBy = liveHold.blockedBy;
            }
          }

          const arrStCode = prevState.stations[arrivedStationId]?.code ?? arrivedStationId;
          const crowdPenalty = calculateOvercrowdingPenalty(currentLf);
          const crowdExtraMin = (dynamicDwellSec * crowdPenalty) / 60;
          if (dwellInfo.crossingExtraMin > 0) {
            train.delayCauses = recordDelayCause(
              train.delayCauses,
              'crossing',
              dwellInfo.crossingExtraMin,
              DELAY_CAUSE_DEFAULT_LABELS.crossing,
              `Tambahan silang di ${arrStCode}`,
              arrStCode
            );
          }
          if (dwellInfo.overtakeExtraMin > 0) {
            train.delayCauses = recordDelayCause(
              train.delayCauses,
              'overtake',
              dwellInfo.overtakeExtraMin,
              DELAY_CAUSE_DEFAULT_LABELS.overtake,
              `Menepi jalur belok di ${arrStCode}`,
              arrStCode
            );
          }
          if (liveHoldReason) {
            const lm = signalHoldReasonToDelayMeta(liveHoldReason);
            train.delayCauses = recordDelayCause(
              train.delayCauses,
              lm.category,
              extraSec / 60,
              lm.label,
              liveHoldBy,
              arrStCode
            );
          }
          if (crowdExtraMin >= 0.4) {
            train.delayCauses = recordDelayCause(
              train.delayCauses,
              'dwell_overcrowd',
              crowdExtraMin,
              DELAY_CAUSE_DEFAULT_LABELS.dwell_overcrowd,
              `Okupansi padat di ${arrStCode}`,
              arrStCode
            );
          }

          dynamicDwellSec = Math.ceil(dynamicDwellSec * (1 + crowdPenalty)) + extraSec;
          train.status = 'boarding';
          train.currentSpeedKmh = 0;
          train.targetSpeedKmh = 0;
          train.motionPhase = 'stopped';
          train.timerSimSec = dynamicDwellSec;
        } else {
          // Non-stop pass-through (Langsung / LS): STILL obeys PPKA block signaling!
          // If next single-track segment is occupied or a faster train is overtaking,
          // even an LS train safely pulls into this station's side platform (peron samping)!
          const nextMove = getSegEndpoints(route, train.currentSegmentIndex, train.direction);
          const nextSegId = nextMove?.segId ?? '';
          const nextSeg = nextSegId ? prevState.segments[nextSegId] : undefined;
          if (nextSeg && nextMove) {
            const neededLiters = Math.ceil(nextSeg.distanceKm * metrics.fuelPerKmL);
            if (!tryRefuelFromDepot(neededLiters, false)) {
              train.status = 'waiting_fuel';
              train.currentSpeedKmh = 0;
              train.targetSpeedKmh = 0;
              train.motionPhase = 'stopped';
              recordOtpEvent(
                train.id,
                train.name,
                route.name,
                train.delayMin ?? 30,
                15,
                'incident',
                'Tertahan kehabisan BBM solar'
              );
            } else {
              if (isFreightRoute(route) || trainIsFreight) {
                const loadedGrossTons = metrics.totalWeightTons + (train.cargoOnboard?.tons ?? 0);
                const passTacDiscount = getGovSegmentTacDiscountRatio({ govCoop }, nextSegId);
                const tacCost = Math.round(
                  calculateTrackAccessCharge(nextSeg.distanceKm, loadedGrossTons) *
                    FINANCIAL_CYCLE_DAYS *
                    (1 - passTacDiscount)
                );
                const passBulkDiscount =
                  fuel.currentLiters >= fuel.maxCapacityLiters * 0.45 ? 0.92 : 1.0;
                const passRecurringFuel = Math.round(
                  neededLiters * fuel.marketPricePerLiter * (FINANCIAL_CYCLE_DAYS - 1) * passBulkDiscount
                );
                const passFuelCost =
                  Math.round(neededLiters * fuel.marketPricePerLiter) + passRecurringFuel;
                const passWagonOpex = Math.round(
                  train.carriageSpecIds.length * 1_150 * nextSeg.distanceKm * FINANCIAL_CYCLE_DAYS
                );
                cash -= tacCost + passRecurringFuel + passWagonOpex;
                finance.todayTrackAccessCost += tacCost;
                finance.todayFuelSpend += passRecurringFuel;
                finance.todayCabinOpexCost = (finance.todayCabinOpexCost ?? 0) + passWagonOpex;
                route.totalTrackAccessCost = (route.totalTrackAccessCost ?? 0) + tacCost;
                route.totalFuelCost = (route.totalFuelCost ?? 0) + passFuelCost;
                route.totalMaintenanceCost = (route.totalMaintenanceCost ?? 0) + passWagonOpex;
                route.todayTrackAccessCost = (route.todayTrackAccessCost ?? 0) + tacCost;
                route.todayFuelCost = (route.todayFuelCost ?? 0) + passFuelCost;
                route.todayMaintenanceCost = (route.todayMaintenanceCost ?? 0) + passWagonOpex;
              } else {
              // Collect through-ticket segment revenue, discounted TAC, recurring fuel, & cabin OPEX seamlessly
              const passBoarding = estimateSegmentBoarding(
                prevState,
                train,
                route,
                nextSegId,
                nextSeg.distanceKm
              );
              const passTacDiscount = getGovSegmentTacDiscountRatio({ govCoop }, nextSegId);
              const tacCost = Math.round(
                calculateTrackAccessCharge(nextSeg.distanceKm, metrics.totalWeightTons, isEmu) *
                  FINANCIAL_CYCLE_DAYS *
                  (1 - passTacDiscount)
              );
              let passRecurringFuel = 0;
              let passFuelCost = 0;
              let passElectricityCost = 0;
              if (isEmu) {
                const elec = computeEmuSegmentElectricityCost(
                  nextSeg.distanceKm,
                  metrics.electricityKwhPerKm ?? 8.5
                );
                passElectricityCost = elec.costRp;
                passFuelCost = passElectricityCost;
              } else {
                const passBulkDiscount =
                  fuel.currentLiters >= fuel.maxCapacityLiters * 0.45 ? 0.92 : 1.0;
                passRecurringFuel = Math.round(
                  neededLiters * fuel.marketPricePerLiter * (FINANCIAL_CYCLE_DAYS - 1) * passBulkDiscount
                );
                passFuelCost =
                  Math.round(neededLiters * fuel.marketPricePerLiter) + passRecurringFuel;
              }
              const passCabinOpex = passBoarding.cabinOpexCost;
              const passPsoRev = passBoarding.commuterPsoRevenue ?? 0;
              const legNet = passBoarding.ticketRevenue + passBoarding.diningRevenue + passPsoRev;
              cash += legNet - tacCost - passRecurringFuel - passElectricityCost - passCabinOpex;
              finance.todayTicketRevenue += passBoarding.ticketRevenue;
              finance.todayDiningRevenue += passBoarding.diningRevenue;
              finance.todayPsoRevenue += passPsoRev;
              recordLegDiningSales(train, passBoarding);
              finance.todayTrackAccessCost += tacCost;
              finance.todayFuelSpend += passRecurringFuel;
              finance.todayElectricityCost = (finance.todayElectricityCost ?? 0) + passElectricityCost;
              finance.todayCabinOpexCost = (finance.todayCabinOpexCost ?? 0) + passCabinOpex;
              finance.lifetimeRevenue += legNet;
              route.totalRevenue += legNet;
              route.totalTrackAccessCost = (route.totalTrackAccessCost ?? 0) + tacCost;
              route.totalFuelCost = (route.totalFuelCost ?? 0) + passFuelCost;
              route.totalMaintenanceCost = (route.totalMaintenanceCost ?? 0) + passCabinOpex;
              route.todayRevenue = (route.todayRevenue ?? 0) + legNet;
              route.todayTrackAccessCost = (route.todayTrackAccessCost ?? 0) + tacCost;
              route.todayFuelCost = (route.todayFuelCost ?? 0) + passFuelCost;
              route.todayMaintenanceCost = (route.todayMaintenanceCost ?? 0) + passCabinOpex;
              }

              const lsSigHold = checkBlockEntryClearance(
                train.id,
                nextSegId,
                nextMove.fromStId,
                nextMove.toStId,
                myPriority
              );
              const arrStObj = prevState.stations[arrivedStationId];
              const arrDouble = arrStObj ? isDoubleTrackStation(prevState, arrStObj.id) : nextSeg.isDoubleTrack;
              const arrPlats = arrStObj ? getStationPlatformCount(arrStObj) : 2;
              const depAxisSign = resolveDepartureAxisSign(
                prevState,
                nextMove.fromStId,
                nextMove.toStId,
                train.direction
              );
              if (lsSigHold) {
                // Train must stop to yield for crossing (bersilang) or overtaking (disusul):
                // ensure it parks on a side platform (peron samping) instead of blocking the straight mainline!
                if (
                  arrStObj &&
                  !arrStObj.isJunctionNode &&
                  !isPlainQueue(lsSigHold, nextSegId) &&
                  (!train.assignedPlatformTrack ||
                    !isPlatformTrackDiverging(
                      train.assignedPlatformTrack,
                      arrDouble,
                      arrPlats,
                      arrStObj.id
                    ))
                ) {
                  const sideTrack = allocateSmartStationPlatformTrack(
                    prevState,
                    trainsets,
                    arrStObj,
                    train,
                    route,
                    depAxisSign,
                    nextSegId,
                    false,
                    true,
                    false,
                    tickReservedPlatforms.get(arrStObj.id),
                    null,
                    nextMove.toStId,
                    true
                  );
                  if (sideTrack !== null) {
                    train.assignedPlatformTrack = sideTrack;
                  }
                }
                enterSignalHold(nextSegId, arrivedStationId, lsSigHold);
              } else {
                // Non-stop pass-through (Melintas Langsung / LS)
                const nextRealAfterLs = arrStObj
                  ? findNextRealStationId(
                      prevState,
                      route,
                      arrStObj.id,
                      nextMove.toStId,
                      train.direction
                    )
                  : nextMove.toStId;
                const straightPol = arrStObj
                  ? resolveStationPlatformPolicy(
                      prevState,
                      arrStObj,
                      train,
                      route,
                      depAxisSign,
                      nextSegId,
                      false,
                      false,
                      false,
                      nextMove.toStId,
                      currentSegId,
                      nextRealAfterLs
                    )
                  : null;
                // Leave on the track the train came in on; changing it here would jump it sideways
                train.departingPlatformTrack =
                  train.assignedPlatformTrack ??
                  straightPol?.preferredOrder[0] ??
                  getStraightMainlineTrack(arrPlats, arrDouble, depAxisSign, arrStObj?.id);
                train.assignedPlatformTrack = null;
                train.status = 'running';
                train.timerSimSec = 0;
                train.activeSignalAspect = 'green';
                claimTickBlock(train, nextSegId, nextMove.fromStId, nextMove.toStId, 0, 0);
              }
            }
          }
        }
      }
    }
  }

  // 3a. Advance Kereta Penolong (NR) Rescue Units (en_route -> recovering -> returning -> standby)
  // Kereta Penolong has ABSOLUTE #1 PRIORITY: never yields for crossing/overtake/BLB/hazard,
  // traverses unlocked tracks including passthrough stations, and steps cleanly across short station blocks!
  const recoverBrokenTrainByNr = (targetTrain: Trainset, ru: RescueUnit) => {
    const prevMaint = ensureTrainMaintenanceState(targetTrain, nextSimSec);
    const limits = getLocoMaintenanceLimits(targetTrain.locoSpecId);
    targetTrain.maintenance = {
      ...prevMaint,
      dailyKmSinceCheck: 0,
      tripsSinceDailyCheck: 0,
      lastDailyCheckSimSec: nextSimSec,
      periodicEffectiveKm: Math.min(prevMaint.periodicEffectiveKm, limits.periodicKmInterval * 1.05),
      lastPeriodicCheckSimSec: Math.max(
        prevMaint.lastPeriodicCheckSimSec,
        nextSimSec - 30 * 86_400 * 1.05
      ),
      paEffectiveKm: Math.min(prevMaint.paEffectiveKm, limits.paIntervalKm * 1.05),
      lastPaSimSec: Math.max(
        prevMaint.lastPaSimSec,
        nextSimSec - limits.paIntervalDays * 86_400 * 1.05
      ),
      lastAlertKey: null,
    };
    targetTrain.condition = 100;
    targetTrain.activeDutyHours = 0;
    targetTrain.wearAlertLevel = 'none';
    targetTrain.breakdownFixCost = 0;
    targetTrain.breakdownSinceSimSec = undefined;
    targetTrain.assignedRescueUnitId = null;
    targetTrain.blbReason = undefined;
    targetTrain.blbSummary = undefined;
    targetTrain.blbAtStation = false;
    targetTrain.blbPendingPaxResolution = false;
    targetTrain.delayMin = 0;
    targetTrain.segmentProgress = 0;
    targetTrain.tripDepartureSimSec = undefined;
    targetTrain.signalHoldReason = undefined;
    targetTrain.signalBlockedByTrain = undefined;
    targetTrain.signalBlockedSegId = undefined;

    const tRoute = targetTrain.routeId ? routes[targetTrain.routeId] : null;
    if (tRoute && tRoute.active && tRoute.segmentIds.length > 0) {
      const anchorId = tRoute.stationIds.includes(targetTrain.lastStationId)
        ? targetTrain.lastStationId
        : tRoute.stationIds[0];
      targetTrain.lastStationId = anchorId;
      const picked = pickNextRosteredDeparture(
        routes,
        targetTrain,
        anchorId,
        nextSimSec,
        trainsets,
        prevState.stations
      );
      if (picked) {
        targetTrain.routeId = picked.route.id;
        targetTrain.direction = picked.direction;
        targetTrain.currentSegmentIndex = picked.startSegIdx;
        targetTrain.status = picked.slot.alignedToSlot ? 'waiting_schedule' : 'turnaround';
        targetTrain.timerSimSec = picked.slot.waitSimSec;
        targetTrain.scheduledDepartureMin = picked.slot.departureMin;
        targetTrain.currentTripNo = picked.slot.tripNo;
        targetTrain.assignedSlotId = picked.slotId;
        targetTrain.claimedDepartureSimSec = nextSimSec + picked.slot.waitSimSec;
      } else {
        const nextDir: 1 | -1 =
          anchorId === tRoute.stationIds[tRoute.stationIds.length - 1] ? -1 : 1;
        const nextSlot = getNextGapekaDeparture(tRoute, nextSimSec, nextDir, tRoute.turnaroundMin);
        targetTrain.direction = nextDir;
        targetTrain.currentSegmentIndex =
          nextDir === 1 ? 0 : Math.max(0, tRoute.segmentIds.length - 1);
        targetTrain.status = nextSlot.alignedToSlot ? 'waiting_schedule' : 'turnaround';
        targetTrain.timerSimSec = nextSlot.waitSimSec;
        targetTrain.scheduledDepartureMin = nextSlot.departureMin;
        targetTrain.currentTripNo = nextSlot.tripNo;
        targetTrain.assignedSlotId = `${nextDir === 1 ? 'out' : 'ret'}_${nextSlot.tripNo}`;
        targetTrain.claimedDepartureSimSec = nextSimSec + nextSlot.waitSimSec;
      }
      targetTrain.passengersOnboard = { economy: 0, executive: 0, luxury: 0 };
      targetTrain.passengerManifest = [];
    } else {
      targetTrain.status = 'parked';
      targetTrain.timerSimSec = 0;
    }

    const stObj = prevState.stations[targetTrain.lastStationId];
    if (stObj) {
      const targetIsKrl = isElectricEmuTrain(targetTrain);
      const occAtAnchor = getStationPlatformOccupancy(trainsets, stObj.id, targetTrain.id);
      const totalAnchorPlats = getStationPlatformCount(stObj);
      const anchorCongested = occAtAnchor.size >= Math.max(1, totalAnchorPlats - 1);
      const canDepotEvac =
        targetIsKrl || stationSupportsDepotStabling(stObj, false) || stationUsesRemoteDepot(stObj.id);
      const effDepot = canDepotEvac
        ? resolveEffectiveDepotStation(prevState.stations, stObj.id, targetIsKrl)
        : null;
      if (effDepot && (anchorCongested || targetTrain.status === 'parked' || targetTrain.timerSimSec > 180)) {
        targetTrain.stablingLocation = 'depot';
        targetTrain.stablingDepotStationId = effDepot.id !== stObj.id ? effDepot.id : null;
        targetTrain.stagingStationId = null;
        targetTrain.assignedPlatformTrack = null;
      } else {
        const offLimits = getTracksOffLimits(stObj.id, !isFreightTrainset(targetTrain));
        const freeTrack = findAvailablePlatformTrack(
          stObj,
          trainsets,
          targetTrain.id,
          null,
          undefined,
          undefined,
          offLimits
        );
        targetTrain.stablingLocation = 'station_platform';
        targetTrain.stablingDepotStationId = null;
        targetTrain.stagingStationId = null;
        targetTrain.assignedPlatformTrack = freeTrack ?? 1;
      }
    }
    newsLog = addNews(
      newsLog,
      nextSimSec,
      `Evakuasi Selesai (${ru.code}): ${targetTrain.name}`,
      `Rangkaian dievakuasi ke ${targetTrain.stablingLocation === 'depot' ? `Depo ${prevState.stations[targetTrain.stablingDepotStationId ?? targetTrain.lastStationId]?.name ?? targetTrain.lastStationId}` : stObj?.name ?? targetTrain.lastStationId} & disinkronkan ke jadwal GAPEKA normal${targetTrain.scheduledDepartureMin !== undefined ? ` pukul ${formatMinutesHHMM(targetTrain.scheduledDepartureMin)} WIB` : ''}.`,
      'good'
    );
    if (emitVisualEvents && stObj) {
      events.push({
        id: `evt_nr_done_${ru.id}_${Math.floor(nextSimSec)}`,
        lat: stObj.lat,
        lng: stObj.lng,
        text: `${ru.code} EVAKUASI SELESAI`,
        kind: 'milestone',
        createdAtMs: nowRealMs,
      });
      cues.push('milestone');
    }
  };

  for (const ru of Object.values(rescueUnits)) {
    if (ru.status === 'standby') {
      ru.currentSpeedKmh = 0;
      if ((ru.condition ?? 100) < 100) ru.condition = 100;
      continue;
    }

    if (ru.status === 'en_route') {
      const targetHazard = ru.targetHazardId ? trackHazards[ru.targetHazardId] : null;
      const targetTrain = ru.targetTrainsetId ? trainsets[ru.targetTrainsetId] : null;
      const hasValidTarget =
        (targetHazard && !targetHazard.resolved) ||
        (targetTrain && targetTrain.status === 'breakdown');
      // Abort if target train/hazard was already cleared or removed
      if (!hasValidTarget) {
        const revPath = findShortestRescuePath(prevState, ru.currentStationId, ru.homeDepotStationId);
        ru.targetTrainsetId = null;
        ru.targetHazardId = null;
        if (revPath && revPath.segmentIds.length > 0) {
          ru.status = 'returning';
          ru.currentSpeedKmh = Math.max(55, ru.speedKmh);
          ru.pathStationIds = revPath.stationIds;
          ru.pathSegmentIds = revPath.segmentIds;
          ru.currentPathIndex = 0;
          ru.segmentProgress = 0;
        } else {
          ru.status = 'standby';
          ru.currentSpeedKmh = 0;
          ru.condition = 100;
          ru.currentStationId = ru.homeDepotStationId;
          ru.pathStationIds = [];
          ru.pathSegmentIds = [];
          ru.currentPathIndex = 0;
          ru.segmentProgress = 0;
        }
        continue;
      }

      if (ru.currentPathIndex >= ru.pathSegmentIds.length) {
        ru.status = 'recovering';
        ru.currentSpeedKmh = 0;
        ru.timerSimSec = targetHazard ? targetHazard.remainingWorkSimSec : 30 * 60;
        ru.segmentProgress = 0;
        continue;
      }

      // Advance smoothly across one or more short station blocks without ever getting stuck or yielding!
      let remainingSec = dtSimSec;
      let arrivedNow = false;
      let traveledKm = 0;
      let guard = 0;
      const effSpeed = Math.max(60, ru.speedKmh);
      ru.currentSpeedKmh = effSpeed;
      while (remainingSec > 0 && ru.currentPathIndex < ru.pathSegmentIds.length && guard < 32) {
        guard += 1;
        const segId = ru.pathSegmentIds[ru.currentPathIndex];
        const seg = prevState.segments[segId];
        if (!seg) {
          ru.currentPathIndex = ru.pathSegmentIds.length;
          arrivedNow = true;
          break;
        }
        // Top-priority emergency speed: ignores regular TSR/crossing congestion
        const segDistKm = Math.max(0.5, seg.distanceKm);
        const remDistKm = Math.max(0, 1 - ru.segmentProgress) * segDistKm;
        const kmCanTravel = (effSpeed * remainingSec) / 3600;
        if (kmCanTravel >= remDistKm) {
          traveledKm += remDistKm;
          const usedSec = (remDistKm / effSpeed) * 3600;
          remainingSec = Math.max(0, remainingSec - usedSec);
          ru.segmentProgress = 0;
          ru.currentPathIndex += 1;
          ru.currentStationId =
            ru.pathStationIds[Math.min(ru.currentPathIndex, ru.pathStationIds.length - 1)] ??
            ru.currentStationId;
          if (ru.currentPathIndex >= ru.pathSegmentIds.length) {
            arrivedNow = true;
            break;
          }
        } else {
          traveledKm += kmCanTravel;
          ru.segmentProgress += kmCanTravel / segDistKm;
          remainingSec = 0;
        }
      }
      if (traveledKm > 0) {
        ru.totalKm = Number(((ru.totalKm ?? 0) + traveledKm).toFixed(1));
        ru.condition = Math.max(60, Number(((ru.condition ?? 100) - traveledKm * 0.015).toFixed(1)));
      }

      if (arrivedNow) {
        ru.status = 'recovering';
        ru.currentSpeedKmh = 0;
        ru.timerSimSec = targetHazard && !targetHazard.resolved ? targetHazard.remainingWorkSimSec : 30 * 60;
        const stName = prevState.stations[ru.currentStationId]?.name ?? ru.currentStationId;
        newsLog = addNews(
          newsLog,
          nextSimSec,
          `${ru.code} Tiba di Lokasi: ${targetHazard ? targetHazard.title : targetTrain?.name ?? ''}`,
          targetHazard
            ? `Unit ${ru.code} (Prioritas Utama) tiba & mulai pembersihan hambatan jalur (makin banyak NR = makin cepat).`
            : `Tim Kereta Penolong tiba di lokasi ${targetTrain?.name ?? stName} & mulai evakuasi (~30 mnt).`,
          'info'
        );
      }
      continue;
    }

    if (ru.status === 'recovering') {
      ru.currentSpeedKmh = 0;
      // Multi-NR Hazard Clearing: every NR unit recovering on the same hazard subtracts dtSimSec from remainingWorkSimSec!
      const targetHazard = ru.targetHazardId ? trackHazards[ru.targetHazardId] : null;
      if (targetHazard) {
        if (!targetHazard.resolved) {
          targetHazard.remainingWorkSimSec = Math.max(0, targetHazard.remainingWorkSimSec - dtSimSec);
          ru.timerSimSec = targetHazard.remainingWorkSimSec;
        }
        if (targetHazard.resolved || targetHazard.remainingWorkSimSec <= 0) {
          if (!targetHazard.resolved) {
            targetHazard.resolved = true;
            targetHazard.remainingWorkSimSec = 0;
            newsLog = addNews(
              newsLog,
              nextSimSec,
              `Hambatan Selesai Dibersihkan: ${targetHazard.title}`,
              `Jalur kembali aman dilintasi kereta api berkat kerja tim Kereta Penolong (${ru.code}).`,
              'good'
            );
          }
          // Also recover any linked broken-down trainset on this hazard segment!
          const linkedTrain = ru.targetTrainsetId ? trainsets[ru.targetTrainsetId] : null;
          if (linkedTrain && linkedTrain.status === 'breakdown') {
            recoverBrokenTrainByNr(linkedTrain, ru);
          }
          ru.rescuesCompleted += 1;
          ru.targetHazardId = null;
          ru.targetTrainsetId = null;
          const retPath = findShortestRescuePath(prevState, ru.currentStationId, ru.homeDepotStationId);
          if (retPath && retPath.segmentIds.length > 0) {
            ru.status = 'returning';
            ru.currentSpeedKmh = Math.max(55, ru.speedKmh);
            ru.pathStationIds = retPath.stationIds;
            ru.pathSegmentIds = retPath.segmentIds;
            ru.currentPathIndex = 0;
            ru.segmentProgress = 0;
          } else {
            ru.status = 'standby';
            ru.currentSpeedKmh = 0;
            ru.condition = 100;
            ru.currentStationId = ru.homeDepotStationId;
          }
        }
        continue;
      }

      ru.timerSimSec -= dtSimSec;
      if (ru.timerSimSec <= 0) {
        ru.timerSimSec = 0;
        const targetTrain = ru.targetTrainsetId ? trainsets[ru.targetTrainsetId] : null;
        if (targetTrain && targetTrain.status === 'breakdown') {
          recoverBrokenTrainByNr(targetTrain, ru);
          ru.rescuesCompleted += 1;
        }

        // Send Kereta Penolong back to its home Big Station Depot
        ru.targetTrainsetId = null;
        if (ru.currentStationId === ru.homeDepotStationId) {
          ru.status = 'standby';
          ru.currentSpeedKmh = 0;
          ru.condition = 100;
          ru.pathStationIds = [];
          ru.pathSegmentIds = [];
          ru.currentPathIndex = 0;
          ru.segmentProgress = 0;
        } else {
          const backPath = findShortestRescuePath(
            prevState,
            ru.currentStationId,
            ru.homeDepotStationId
          );
          if (backPath && backPath.segmentIds.length > 0) {
            ru.status = 'returning';
            ru.currentSpeedKmh = Math.max(55, ru.speedKmh);
            ru.pathStationIds = backPath.stationIds;
            ru.pathSegmentIds = backPath.segmentIds;
            ru.currentPathIndex = 0;
            ru.segmentProgress = 0;
          } else {
            ru.status = 'standby';
            ru.currentSpeedKmh = 0;
            ru.condition = 100;
            ru.currentStationId = ru.homeDepotStationId;
            ru.pathStationIds = [];
            ru.pathSegmentIds = [];
            ru.currentPathIndex = 0;
            ru.segmentProgress = 0;
          }
        }
      }
      continue;
    }

    if (ru.status === 'returning') {
      if (ru.currentPathIndex >= ru.pathSegmentIds.length) {
        ru.status = 'standby';
        ru.currentSpeedKmh = 0;
        ru.condition = 100;
        ru.currentStationId = ru.homeDepotStationId;
        ru.pathStationIds = [];
        ru.pathSegmentIds = [];
        ru.currentPathIndex = 0;
        ru.segmentProgress = 0;
        continue;
      }
      let remainingSec = dtSimSec;
      let returnedHome = false;
      let traveledKm = 0;
      let guard = 0;
      const effSpeed = Math.max(55, ru.speedKmh);
      ru.currentSpeedKmh = effSpeed;
      while (remainingSec > 0 && ru.currentPathIndex < ru.pathSegmentIds.length && guard < 32) {
        guard += 1;
        const segId = ru.pathSegmentIds[ru.currentPathIndex];
        const seg = prevState.segments[segId];
        if (!seg) {
          returnedHome = true;
          break;
        }
        const segDistKm = Math.max(0.5, seg.distanceKm);
        const remDistKm = Math.max(0, 1 - ru.segmentProgress) * segDistKm;
        const kmCanTravel = (effSpeed * remainingSec) / 3600;
        if (kmCanTravel >= remDistKm) {
          traveledKm += remDistKm;
          const usedSec = (remDistKm / effSpeed) * 3600;
          remainingSec = Math.max(0, remainingSec - usedSec);
          ru.segmentProgress = 0;
          ru.currentPathIndex += 1;
          ru.currentStationId =
            ru.pathStationIds[Math.min(ru.currentPathIndex, ru.pathStationIds.length - 1)] ??
            ru.currentStationId;
          if (ru.currentPathIndex >= ru.pathSegmentIds.length) {
            returnedHome = true;
            break;
          }
        } else {
          traveledKm += kmCanTravel;
          ru.segmentProgress += kmCanTravel / segDistKm;
          remainingSec = 0;
        }
      }
      if (traveledKm > 0) {
        ru.totalKm = Number(((ru.totalKm ?? 0) + traveledKm).toFixed(1));
      }
      if (returnedHome) {
        ru.status = 'standby';
        ru.currentSpeedKmh = 0;
        ru.condition = 100;
        ru.currentStationId = ru.homeDepotStationId;
        ru.pathStationIds = [];
        ru.pathSegmentIds = [];
        ru.currentPathIndex = 0;
        ru.segmentProgress = 0;
      }
    }
  }

  // 3b. Record 2-hour intraday financial performance point for the 24H timeline chart
  if (Math.floor(nextSimSec / 7200) > Math.floor(prevState.simTimeSec / 7200)) {
    const clkNow = formatSimClock(nextSimSec);
    const curRev =
      finance.todayTicketRevenue +
      finance.todayDiningRevenue +
      finance.todayPsoRevenue +
      (finance.todayFreightRevenue ?? 0) + (finance.todayGovSubsidyRevenue ?? 0);
    const curCost =
      finance.todayFuelSpend +
      (finance.todayElectricityCost ?? 0) +
      finance.todayStaffCost +
      finance.todayTrackAccessCost +
      finance.todayMaintenanceCost;
    finance.intradayHistory.push({
      simTimeSec: nextSimSec,
      label: clkNow.hhmm,
      revenue: Math.round(curRev),
      cost: Math.round(curCost),
      netProfit: Math.round(curRev - curCost),
      cash: Math.round(cash),
    });
    if (finance.intradayHistory.length > 24) {
      finance.intradayHistory = finance.intradayHistory.slice(-24);
    }
  }

  // 4. Contextual Post-Tutorial Story Beats (non-blocking narrative moments)
  let activeStoryBeat = prevState.activeStoryBeat;
  const seenStoryBeats = { ...prevState.seenStoryBeats };

  if (prevState.tutorialStep === 'done' && !isCampaignIntro(prevState) && !activeStoryBeat) {
    const triggerBeat = (beat: StoryBeatId) => {
      if (!seenStoryBeats[beat]) {
        activeStoryBeat = beat;
        seenStoryBeats[beat] = true;
      }
    };

    if (Object.values(trainsets).some((t) => t.status === 'breakdown')) {
      triggerBeat('first_breakdown');
    } else if (Object.values(psoContracts).some((p) => p.completed)) {
      triggerBeat('first_pso_done');
    } else if (
      Object.values(trainsets).some((t) => !isElectricEmuTrain(t)) &&
      fuel.currentLiters / Math.max(1, fuel.maxCapacityLiters) < 0.2
    ) {
      triggerBeat('low_fuel_warning');
    } else if (finance.lifetimeRevenue > 0) {
      triggerBeat('first_revenue');
    }
  }

  // 4b. Auto-expire Temporary Speed Restrictions (TASPAT) once their duration elapses
  const rawSpeedRestrictions = prevState.speedRestrictions ?? [];
  const activeSpeedRestrictions = rawSpeedRestrictions.filter((t) => t.expiresAtSimSec > nextSimSec);
  if (activeSpeedRestrictions.length < rawSpeedRestrictions.length) {
    const expired = rawSpeedRestrictions.filter((t) => t.expiresAtSimSec <= nextSimSec);
    for (const ex of expired) {
      newsLog = addNews(
        newsLog,
        nextSimSec,
        `TASPAT Dicabut: ${ex.reason}`,
        `Batas kecepatan sementara (${ex.maxSpeedKmh} km/j) selesai — lintas kembali ke kecepatan normal.`,
        'good'
      );
    }
  }

  // 5. Dynamic 44-Scenario Twine Engine Trigger (checked on 30-min sim boundary after cooldown)
  let activeScenarioId = prevState.activeScenarioId ?? null;
  let seenScenarios = prevState.seenScenarios ?? {};
  let lastScenarioTriggerSec = prevState.lastScenarioTriggerSec ?? 0;

  const prevHalfHourBucket = Math.floor(prevState.simTimeSec / 1800);
  const nextHalfHourBucket = Math.floor(nextSimSec / 1800);
  const canCheckScenario =
    prevState.tutorialStep === 'done' &&
    !isCampaignIntro(prevState) &&
    !activeScenarioId &&
    !activeStoryBeat &&
    nextHalfHourBucket > prevHalfHourBucket &&
    (lastScenarioTriggerSec === 0 ||
      nextSimSec - lastScenarioTriggerSec >= SCENARIO_COOLDOWN_SIM_SEC);

  const prevResearch = getResearchState(prevState);
  const nextResearch =
    researchPointsDelta > 0
      ? {
          ...prevResearch,
          researchPoints: Number((prevResearch.researchPoints + researchPointsDelta).toFixed(1)),
          lifetimeResearchPoints: Number(
            (prevResearch.lifetimeResearchPoints + researchPointsDelta).toFixed(1)
          ),
        }
      : prevState.research;

  const preSocialState: GameState = {
    ...prevState,
    simTimeSec: nextSimSec,
    lastSavedRealMs: nowRealMs,
    cash,
    reputation,
    otpPercent,
    trainsets,
    routes,
    fuel,
    staff,
    psoContracts,
    ...(campaign ? { campaign } : {}),
    ...(contractBoard ? { contractBoard } : {}),
    ...(contractsCompleted > 0 ? { contractsCompleted } : {}),
    finance,
    newsLog,
    reputationLog,
    otpHistory,
    totalTripsCompleted,
    lastDailySettlementDay,
    rngState: rng,
    activeStoryBeat,
    seenStoryBeats,
    research: nextResearch,
    activeScenarioId,
    seenScenarios,
    lastScenarioTriggerSec,
    speedRestrictions: activeSpeedRestrictions,
    rescueUnits,
    financialPolicy,
    trackHazards,
    accidentIncidents: accidentIncidents.slice(0, 30),
    stationLocoDepots,
    locoRepairQueue,
    dining,
    banking,
    govCoop,
    freightTerminals,
    freightContracts,
  };

  // 6. WargaNet Social Media Simulation (O(1) fast-path skips 99%+ of ticks with zero allocation)
  let nextStateBase: GameState = preSocialState;
  if (shouldRunSocialTick(prevState.social, nextSimSec, socialSignals)) {
    const socialTick = stepSocialMediaSimulation(preSocialState, nextSimSec, rng, socialSignals);
    rng = socialTick.rngState;
    for (const rev of socialTick.repEvents) {
      applyRepDelta(rev.delta, rev.reason, 'social');
    }
    for (const na of socialTick.newsAlerts) {
      newsLog = addNews(newsLog, nextSimSec, na.title, na.detail, na.severity);
    }
    if (socialTick.triggerWarningCue && emitVisualEvents) {
      cues.push('alert');
    }
    nextStateBase = {
      ...preSocialState,
      reputation,
      reputationLog,
      newsLog,
      rngState: rng,
      social: socialTick.social,
    };
  }

  if (canCheckScenario) {
    const ctx = buildScenarioEvalContext(nextStateBase);
    const matched = evaluateDynamicScenarioTrigger(nextStateBase, ctx);
    if (matched) {
      activeScenarioId = matched.id;
      seenScenarios = { ...seenScenarios, [matched.id]: ctx.day };
      lastScenarioTriggerSec = nextSimSec;
    }
  }

  return {
    state: {
      ...nextStateBase,
      activeScenarioId,
      seenScenarios,
      lastScenarioTriggerSec,
    },
    events,
    cues,
  };
}

export function applyOfflineCatchup(
  state: GameState,
  nowRealMs = Date.now()
): { state: GameState; report: OfflineCatchupReport | null } {
  const elapsedRealSec = Math.max(0, Math.floor((nowRealMs - state.lastSavedRealMs) / 1000));
  if (elapsedRealSec < 60) {
    return { state: { ...state, lastSavedRealMs: nowRealMs }, report: null };
  }

  const cappedRealSec = Math.min(elapsedRealSec, 72 * 3600);
  const mult = getTempoMultiplier(state.company.tempoMode);
  const totalSimSec = cappedRealSec * mult;

  const startRevenue = state.finance.lifetimeRevenue;
  const startPax = state.finance.lifetimePassengers;
  const startFuel = state.fuel.currentLiters;
  const startTrips = state.totalTripsCompleted;
  const startNewsCount = state.newsLog.length;

  let cur = pauseContractClock(state);
  let remaining = totalSimSec;
  const stepSec = 120; // 2 sim-minute deterministic slices
  while (remaining > 0) {
    const dt = Math.min(stepSec, remaining);
    cur = tickSimulation(cur, dt, nowRealMs, false).state;
    remaining -= dt;
  }

  cur = resumeContractClock(cur, state.simTimeSec);
  const stoppedForFuel = Object.values(cur.trainsets).some((t) => t.status === 'waiting_fuel');
  const newAlerts = cur.newsLog
    .slice(0, Math.max(0, cur.newsLog.length - startNewsCount + 3))
    .filter((n) => n.severity === 'alert')
    .map((n) => n.title);

  const report: OfflineCatchupReport = {
    elapsedRealSec: cappedRealSec,
    elapsedSimMin: Math.round(totalSimSec / 60),
    revenueEarned: Math.max(0, cur.finance.lifetimeRevenue - startRevenue),
    fuelUsedLiters: Math.max(0, Math.round(startFuel - cur.fuel.currentLiters)),
    tripsCompleted: Math.max(0, cur.totalTripsCompleted - startTrips),
    passengersCarried: Math.max(0, cur.finance.lifetimePassengers - startPax),
    stoppedForFuel,
    incidents: [...new Set(newAlerts)].slice(0, 3),
  };

  return { state: { ...cur, lastSavedRealMs: nowRealMs }, report };
}

function yieldMainThread(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * Non-blocking, time-sliced offline catch-up for interactive save loading.
 * Yields to the browser event loop every ~16ms so large fleets (60+ trains) and
 * multi-day offline gaps never block the main thread or trigger "Page Unresponsive".
 */
export async function applyOfflineCatchupAsync(
  state: GameState,
  nowRealMs = Date.now(),
  onProgress?: (pct: number) => void
): Promise<{ state: GameState; report: OfflineCatchupReport | null }> {
  const elapsedRealSec = Math.max(0, Math.floor((nowRealMs - state.lastSavedRealMs) / 1000));
  if (elapsedRealSec < 60) {
    return { state: { ...state, lastSavedRealMs: nowRealMs }, report: null };
  }

  const cappedRealSec = Math.min(elapsedRealSec, 72 * 3600);
  const mult = getTempoMultiplier(state.company.tempoMode);
  const totalSimSec = cappedRealSec * mult;

  const startRevenue = state.finance.lifetimeRevenue;
  const startPax = state.finance.lifetimePassengers;
  const startFuel = state.fuel.currentLiters;
  const startTrips = state.totalTripsCompleted;
  const startNewsCount = state.newsLog.length;

  let cur = pauseContractClock(state);
  let remaining = totalSimSec;
  let stepSec = totalSimSec > 48 * 3600 ? 240 : totalSimSec > 12 * 3600 ? 180 : 120;
  const overallStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let sliceStartMs = overallStartMs;
  const FRAME_BUDGET_MS = 16;
  const ESCALATE_WALL_MS = 4500;
  const MAX_WALL_MS = 7000;

  while (remaining > 0) {
    const dt = Math.min(stepSec, remaining);
    cur = tickSimulation(cur, dt, nowRealMs, false).state;
    remaining -= dt;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const totalWallMs = nowMs - overallStartMs;
    if (totalWallMs >= MAX_WALL_MS) {
      break;
    }
    if (totalWallMs >= ESCALATE_WALL_MS && stepSec < 360) {
      stepSec = 360;
    }
    if (nowMs - sliceStartMs >= FRAME_BUDGET_MS && remaining > 0) {
      if (onProgress) {
        const pct = Math.min(99, Math.max(1, Math.round(((totalSimSec - remaining) / totalSimSec) * 100)));
        onProgress(pct);
      }
      await yieldMainThread();
      sliceStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    }
  }

  onProgress?.(100);
  const simulatedSimSec = Math.max(0, totalSimSec - remaining);
  const simulatedRealSec = Math.round(simulatedSimSec / Math.max(1, mult));
  cur = resumeContractClock(cur, state.simTimeSec);
  const stoppedForFuel = Object.values(cur.trainsets).some((t) => t.status === 'waiting_fuel');
  const newAlerts = cur.newsLog
    .slice(0, Math.max(0, cur.newsLog.length - startNewsCount + 3))
    .filter((n) => n.severity === 'alert')
    .map((n) => n.title);

  const report: OfflineCatchupReport = {
    elapsedRealSec: simulatedRealSec,
    elapsedSimMin: Math.round(simulatedSimSec / 60),
    revenueEarned: Math.max(0, cur.finance.lifetimeRevenue - startRevenue),
    fuelUsedLiters: Math.max(0, Math.round(startFuel - cur.fuel.currentLiters)),
    tripsCompleted: Math.max(0, cur.totalTripsCompleted - startTrips),
    passengersCarried: Math.max(0, cur.finance.lifetimePassengers - startPax),
    stoppedForFuel,
    incidents: [...new Set(newAlerts)].slice(0, 3),
  };

  return { state: { ...cur, lastSavedRealMs: nowRealMs }, report };
}

// ============================================================================
// PLAYER ACTIONS (Pure Reducers)
// ============================================================================

export function buyFuelAction(state: GameState, liters: number): GameState {
  const space = Math.max(0, state.fuel.maxCapacityLiters - state.fuel.currentLiters);
  const actual = Math.min(space, Math.max(0, Math.round(liters)));
  if (actual <= 0) return state;
  const cost = actual * state.fuel.marketPricePerLiter;
  // Allow emergency diesel purchase down to -Rp 5M overdraft floor so trains can keep operating to recover
  if (state.cash - cost < EMERGENCY_FUEL_OVERDRAFT_FLOOR_RP) return state;

  return {
    ...state,
    cash: state.cash - cost,
    fuel: {
      ...state.fuel,
      currentLiters: state.fuel.currentLiters + actual,
    },
    finance: {
      ...state.finance,
      todayFuelSpend: state.finance.todayFuelSpend + cost,
    },
    fuelPurchasesCount: state.fuelPurchasesCount + 1,
    tutorialStep: state.tutorialStep === 5 ? 6 : state.tutorialStep,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Isi Tangki Solar +${actual.toLocaleString('id-ID')} L`,
      `Dibeli di harga Rp ${state.fuel.marketPricePerLiter.toLocaleString('id-ID')}/L (Total Rp ${(cost / 1_000_000).toFixed(1)} jt).`,
      'info'
    ),
  };
}

export const MAX_FUEL_TANK_LEVEL = 10;
export const MAX_FUEL_TANK_CAPACITY_LITERS = 1_000_000;

export const FUEL_TANK_UPGRADE_TIERS: Array<{
  level: number;
  targetCapacityLiters: number;
  cost: number;
}> = [
  { level: 1, targetCapacityLiters: 60_000, cost: 0 },
  { level: 2, targetCapacityLiters: 100_000, cost: 650_000_000 },
  { level: 3, targetCapacityLiters: 150_000, cost: 1_100_000_000 },
  { level: 4, targetCapacityLiters: 225_000, cost: 1_800_000_000 },
  { level: 5, targetCapacityLiters: 325_000, cost: 2_800_000_000 },
  { level: 6, targetCapacityLiters: 450_000, cost: 4_200_000_000 },
  { level: 7, targetCapacityLiters: 600_000, cost: 6_000_000_000 },
  { level: 8, targetCapacityLiters: 750_000, cost: 8_200_000_000 },
  { level: 9, targetCapacityLiters: 900_000, cost: 10_800_000_000 },
  { level: 10, targetCapacityLiters: MAX_FUEL_TANK_CAPACITY_LITERS, cost: 13_500_000_000 },
];

export function getNextFuelTankUpgrade(state: GameState): {
  isMax: boolean;
  currentLevel: number;
  maxLevel: number;
  nextLevel: number;
  addLiters: number;
  nextCapacityLiters: number;
  cost: number;
} {
  const curCap = state.fuel.maxCapacityLiters;
  const curLv = state.fuel.tankLevel;
  if (curCap >= MAX_FUEL_TANK_CAPACITY_LITERS || curLv >= MAX_FUEL_TANK_LEVEL) {
    return {
      isMax: true,
      currentLevel: Math.min(MAX_FUEL_TANK_LEVEL, curLv),
      maxLevel: MAX_FUEL_TANK_LEVEL,
      nextLevel: MAX_FUEL_TANK_LEVEL,
      addLiters: 0,
      nextCapacityLiters: Math.max(curCap, MAX_FUEL_TANK_CAPACITY_LITERS),
      cost: 0,
    };
  }
  const nextLv = Math.min(MAX_FUEL_TANK_LEVEL, curLv + 1);
  const tier =
    FUEL_TANK_UPGRADE_TIERS.find((t) => t.level === nextLv) ??
    FUEL_TANK_UPGRADE_TIERS[FUEL_TANK_UPGRADE_TIERS.length - 1];
  const nextCap = Math.min(
    MAX_FUEL_TANK_CAPACITY_LITERS,
    Math.max(tier.targetCapacityLiters, curCap + 40_000)
  );
  return {
    isMax: false,
    currentLevel: curLv,
    maxLevel: MAX_FUEL_TANK_LEVEL,
    nextLevel: nextLv,
    addLiters: Math.max(0, nextCap - curCap),
    nextCapacityLiters: nextCap,
    cost: tier.cost,
  };
}

export function upgradeFuelTankAction(state: GameState): GameState {
  const info = getNextFuelTankUpgrade(state);
  if (info.isMax || state.cash < info.cost) return state;
  return {
    ...state,
    cash: state.cash - info.cost,
    fuel: {
      ...state.fuel,
      tankLevel: info.nextLevel,
      maxCapacityLiters: info.nextCapacityLiters,
    },
  };
}

export function getDepotWorkshopUpgradeCost(state: GameState): number {
  return getInfrastructureProjectCost(state, 'workshop', state.fuel.serviceSlotLevel * 850_000_000);
}

export function upgradeServiceSlotsAction(state: GameState): GameState {
  const cost = getDepotWorkshopUpgradeCost(state);
  if (state.cash < cost || state.fuel.serviceSlotLevel >= 5) return state;
  const nextState: GameState = {
    ...state,
    cash: state.cash - cost,
    fuel: {
      ...state.fuel,
      serviceSlotLevel: state.fuel.serviceSlotLevel + 1,
      serviceSlots: state.fuel.serviceSlots + 1,
    },
  };
  return { ...nextState, staff: syncStaffQuotaToNeeds(nextState) };
}

export function upgradeBalaiYasaSlotsAction(state: GameState): GameState {
  const level = getBalaiYasaSlotLevel(state);
  const cost = getBalaiYasaUpgradeCost(state);
  if (state.cash < cost || level >= MAX_BALAI_YASA_SLOT_LEVEL) return state;
  const nextSlots = getBalaiYasaSlots(state) + 1;
  const nextState: GameState = {
    ...state,
    cash: state.cash - cost,
    fuel: {
      ...state.fuel,
      balaiYasaSlotLevel: level + 1,
      balaiYasaSlots: nextSlots,
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Kapasitas Balai Yasa +1 Bay (${nextSlots} Bay)`,
      'Jalur overhaul PA Balai Yasa diperluas untuk mempercepat antrean Perawatan Akhir.',
      'good'
    ),
  };
  return { ...nextState, staff: syncStaffQuotaToNeeds(nextState) };
}

export function setMaintenanceAutoScheduleAction(
  state: GameState,
  payload: { autoSchedulePeriodic?: boolean; autoSchedulePa?: boolean }
): GameState {
  return {
    ...state,
    fuel: {
      ...state.fuel,
      ...(payload.autoSchedulePeriodic !== undefined
        ? { autoSchedulePeriodic: payload.autoSchedulePeriodic }
        : {}),
      ...(payload.autoSchedulePa !== undefined
        ? { autoSchedulePa: payload.autoSchedulePa }
        : {}),
    },
  };
}

/** Expands the number of passenger/stopping platform tracks (Peron / Jalur) at an unlocked station */
export function upgradeStationPlatformsAction(state: GameState, stationId: string): GameState {
  const st = state.stations[stationId];
  if (!st || !st.unlocked) return state;
  const cost = getStationPlatformUpgradeCost(st, state);
  if (cost === null || state.cash < cost) return state;
  const nextCount = getStationPlatformCount(st) + 1;
  const maxCount = getStationMaxPlatformCount(st);
  return {
    ...state,
    cash: state.cash - cost,
    stations: {
      ...state.stations,
      [stationId]: {
        ...st,
        platformCount: nextCount,
        maxPlatformCount: maxCount,
      },
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Penambahan Peron: ${st.name} (${nextCount} Jalur)`,
      `Emplasemen ${st.name} (${st.code}) kini memiliki ${nextCount}/${maxCount} jalur peron aktif untuk menampung lebih banyak KA.`,
      'good'
    ),
  };
}

/**
 * Switches a trainset to another free platform track (Jalur 1..N):
 * - Supports stationary trains at a station/Depo (including `waiting_signal` and station `breakdown` / BLB so broken trains can be pushed off the mainline).
 * - Supports mid-track `waiting_signal` (`platform_queue`) trains approaching a station by assigning `approachingPlatformTrack` and releasing the home-signal hold!
 */
export function switchTrainPlatformTrackAction(
  state: GameState,
  trainsetId: string,
  targetTrackNo: number
): GameState {
  const ts = state.trainsets[trainsetId];
  if (!ts || ts.status === 'running' || ts.status === 'maintenance') return state;
  if (ts.status === 'breakdown' && !ts.blbAtStation) return state;

  const isMidTrackQueued =
    ts.status === 'waiting_signal' &&
    typeof ts.signalStopProgress === 'number' &&
    ts.signalStopProgress > 0.02;

  if (isMidTrackQueued) {
    const route = ts.routeId ? state.routes[ts.routeId] : null;
    if (!route) return state;
    const destStId =
      ts.direction === 1
        ? route.stationIds[ts.currentSegmentIndex + 1]
        : route.stationIds[ts.currentSegmentIndex];
    const destSt = destStId ? state.stations[destStId] : undefined;
    if (!destSt) return state;
    const maxTrack = Math.max(getStationPlatformCount(destSt), targetTrackNo <= getStationPlatformCount(destSt) + 2 ? targetTrackNo : getStationPlatformCount(destSt));
    if (targetTrackNo < 1 || targetTrackNo > maxTrack) return state;
    const occ = getStationPlatformOccupancy(state.trainsets, destSt.id, ts.id);
    if (occ.has(targetTrackNo)) return state;
    if (getTracksOffLimits(destSt.id, !isFreightTrainset(ts)).has(targetTrackNo)) return state;

    return {
      ...state,
      trainsets: {
        ...state.trainsets,
        [trainsetId]: {
          ...ts,
          status: 'running',
          approachingPlatformTrack: targetTrackNo,
          signalHoldReason: undefined,
          signalBlockedByTrain: undefined,
          signalBlockedSegId: undefined,
          signalStopProgress: null,
          signalQueueEnteredSimSec: undefined,
          signalQueuePosition: undefined,
          activeSignalAspect: 'yellow',
          motionPhase: 'accelerating',
          currentSpeedKmh: Math.max(15, ts.currentSpeedKmh ?? 0),
        },
      },
      newsLog: addNews(
        state.newsLog,
        state.simTimeSec,
        `Arahkan Masuk Peron: ${formatTrainServiceLabel(state, ts)} → Jalur ${targetTrackNo}`,
        `PPKA menarik ${ts.name} dari antrean sinyal masuk langsung ke Jalur ${targetTrackNo} Stasiun ${destSt.name} (${destSt.code}).`,
        'info'
      ),
    };
  }

  const physStId =
    ts.stablingLocation === 'station_platform' && ts.stagingStationId && state.stations[ts.stagingStationId]
      ? ts.stagingStationId
      : ts.lastStationId;
  const st = state.stations[physStId];
  if (!st) return state;
  const maxTrack = getStationPlatformCount(st);
  if (targetTrackNo < 1 || targetTrackNo > maxTrack) return state;
  const occ = getStationPlatformOccupancy(state.trainsets, st.id, ts.id);
  if (occ.has(targetTrackNo)) return state;
  const isIdle = ts.status === 'parked' || ts.status === 'waiting_schedule' || ts.status === 'turnaround';
  if (!isIdle && getTracksOffLimits(st.id, !isFreightTrainset(ts)).has(targetTrackNo)) return state;
  if (ts.stablingLocation === 'station_platform' && ts.assignedPlatformTrack === targetTrackNo) {
    return state;
  }

  const fromLabel =
    ts.stablingLocation === 'depot'
      ? 'Depo'
      : ts.assignedPlatformTrack
        ? `Jalur ${ts.assignedPlatformTrack}`
        : 'Stasiun';
  return {
    ...state,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: {
        ...ts,
        stablingLocation: 'station_platform',
        stablingDepotStationId: null,
        stagingStationId: physStId !== ts.lastStationId ? physStId : null,
        assignedPlatformTrack: targetTrackNo,
      },
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Pindah Jalur: ${formatTrainServiceLabel(state, ts)} → Jalur ${targetTrackNo}`,
      `${ts.name} dipindahkan dari ${fromLabel} ke ${
        getStationStablingTracks(st.id).includes(targetTrackNo) ? 'jalur stabling' : 'Peron Jalur'
      } ${targetTrackNo} Stasiun ${st.name} (${st.code}).`,
      'info'
    ),
  };
}

/** Manually shunts an idle, waiting_signal, or station-BLB train between Depo stabling yard and Station Platform */
export function shuntTrainBetweenDepotAndPlatformAction(
  state: GameState,
  trainsetId: string,
  target: 'depot' | 'station_platform',
  preferredTrackNo?: number
): GameState {
  const ts = state.trainsets[trainsetId];
  if (!ts) return state;
  const allowForDepot =
    ts.status === 'parked' ||
    ts.status === 'waiting_schedule' ||
    ts.status === 'turnaround' ||
    ts.status === 'boarding' ||
    ts.status === 'waiting_signal' ||
    (ts.status === 'breakdown' && Boolean(ts.blbAtStation));
  const allowForPlatform =
    ts.status === 'parked' || ts.status === 'waiting_schedule' || ts.status === 'turnaround';
  if (target === 'depot' ? !allowForDepot : !allowForPlatform) {
    return state;
  }

  // If queued outside a depot-capable station, anchor at that destination station when emergency-shunting to Depo
  let anchorStId = ts.lastStationId;
  if (
    target === 'depot' &&
    ts.status === 'waiting_signal' &&
    typeof ts.signalStopProgress === 'number' &&
    ts.signalStopProgress > 0.02 &&
    ts.routeId &&
    state.routes[ts.routeId]
  ) {
    const r = state.routes[ts.routeId];
    const destId = ts.direction === 1 ? r.stationIds[ts.currentSegmentIndex + 1] : r.stationIds[ts.currentSegmentIndex];
    if (destId && state.stations[destId]) anchorStId = destId;
  }
  const st = state.stations[anchorStId];
  const tsIsKrl = isElectricEmuTrain(ts);
  if (!st || (!tsIsKrl && !stationSupportsDepotStabling(st, false) && !stationUsesRemoteDepot(st.id))) return state;

  if (target === 'depot') {
    if (ts.stablingLocation === 'depot' && ts.status !== 'waiting_signal') return state;
    const effDepot = resolveEffectiveDepotStation(state.stations, st.id, tsIsKrl);
    if (!effDepot) return state;
    const nextStatus =
      ts.status === 'breakdown'
        ? 'breakdown'
        : ts.status === 'waiting_signal' || ts.status === 'boarding'
          ? 'waiting_schedule'
          : ts.status;
    return {
      ...state,
      trainsets: {
        ...state.trainsets,
        [trainsetId]: {
          ...ts,
          status: nextStatus,
          lastStationId: anchorStId,
          stablingLocation: 'depot',
          stablingDepotStationId: effDepot.id !== st.id ? effDepot.id : null,
          stagingStationId: null,
          assignedPlatformTrack: null,
          approachingPlatformTrack: null,
          signalHoldReason: undefined,
          signalBlockedByTrain: undefined,
          signalBlockedSegId: undefined,
          signalStopProgress: null,
          signalQueueEnteredSimSec: undefined,
          signalQueuePosition: undefined,
          timerSimSec: nextStatus === 'waiting_schedule' ? Math.max(120, ts.timerSimSec || 180) : ts.timerSimSec,
        },
      },
      newsLog: addNews(
        state.newsLog,
        state.simTimeSec,
        `Langsir Masuk Depo: ${formatTrainServiceLabel(state, ts)}`,
        `${ts.name} dilangsir ke Depo ${effDepot.name} (${effDepot.code}) untuk mengosongkan jalur utama.`,
        'info'
      ),
    };
  }

  const stablingTracks = getStationStablingTracks(st.id);
  const track =
    findAvailablePlatformTrack(
      st,
      state.trainsets,
      ts.id,
      preferredTrackNo,
      undefined,
      undefined,
      // An explicitly chosen stabling track is fine: this action only moves idle trainsets
      preferredTrackNo && stablingTracks.includes(preferredTrackNo)
        ? undefined
        : getTracksOffLimits(st.id, !isFreightTrainset(ts))
    );
  if (!track) return state;
  return switchTrainPlatformTrackAction(state, trainsetId, track);
}

/**
 * Rekayasa Pola Operasi (Putar Balik / Short-Turn Darurat):
 * Reverses a trainset's travel direction on its active route (e.g. turning a KRL back at Depok / Pasar Minggu / Pondok Cina
 * when a BLB blocks the corridor ahead) so queues unwind cleanly instead of piling up infinitely.
 */
export function shortTurnTrainAction(state: GameState, trainsetId: string): GameState {
  const ts = state.trainsets[trainsetId];
  if (!ts || !ts.routeId) return state;
  if (ts.status === 'maintenance' || ts.status === 'breakdown' || ts.status === 'parked') return state;
  const route = state.routes[ts.routeId];
  if (!route || route.segmentIds.length === 0) return state;

  const nextDir: 1 | -1 = ts.direction === 1 ? -1 : 1;
  const isMidTrack =
    ts.status === 'running' ||
    (ts.status === 'waiting_signal' && typeof ts.signalStopProgress === 'number' && ts.signalStopProgress > 0.02);

  if (isMidTrack) {
    const curProg =
      ts.status === 'waiting_signal' && typeof ts.signalStopProgress === 'number'
        ? ts.signalStopProgress
        : ts.segmentProgress;
    const revProg = Math.max(0.02, Math.min(0.96, 1 - curProg));
    const returnOriginStId =
      nextDir === 1 ? route.stationIds[ts.currentSegmentIndex] : route.stationIds[ts.currentSegmentIndex + 1];
    const returnTargetStId =
      nextDir === 1 ? route.stationIds[ts.currentSegmentIndex + 1] : route.stationIds[ts.currentSegmentIndex];
    return {
      ...state,
      trainsets: {
        ...state.trainsets,
        [trainsetId]: {
          ...ts,
          direction: nextDir,
          status: 'running',
          segmentProgress: revProg,
          lastStationId: returnOriginStId ?? ts.lastStationId,
          approachingPlatformTrack: null,
          signalHoldReason: undefined,
          signalBlockedByTrain: undefined,
          signalBlockedSegId: undefined,
          signalStopProgress: null,
          signalQueueEnteredSimSec: undefined,
          signalQueuePosition: undefined,
          activeSignalAspect: 'yellow',
          motionPhase: 'accelerating',
          currentSpeedKmh: 20,
          pendingTransition: null,
        },
      },
      newsLog: addNews(
        state.newsLog,
        state.simTimeSec,
        `Rekayasa Putar Balik: ${formatTrainServiceLabel(state, ts)}`,
        `PPKA memutar balik ${ts.name} menuju ${state.stations[returnTargetStId]?.name ?? returnTargetStId} untuk mengurai kepadatan koridor.`,
        'info'
      ),
    };
  }

  const stIdx = route.stationIds.indexOf(ts.lastStationId);
  const segCount = route.segmentIds.length;
  let nextSegIdx: number;
  let effectiveDir: 1 | -1 = nextDir;
  if (stIdx <= 0) {
    effectiveDir = 1;
    nextSegIdx = 0;
  } else if (stIdx >= route.stationIds.length - 1) {
    effectiveDir = -1;
    nextSegIdx = segCount - 1;
  } else {
    nextSegIdx = nextDir === 1 ? Math.min(segCount - 1, stIdx) : Math.max(0, stIdx - 1);
  }
  const nextTargetId =
    effectiveDir === 1 ? route.stationIds[nextSegIdx + 1] : route.stationIds[nextSegIdx];

  return {
    ...state,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: {
        ...ts,
        direction: effectiveDir,
        currentSegmentIndex: nextSegIdx,
        segmentProgress: 0,
        status: 'boarding',
        timerSimSec: 45,
        approachingPlatformTrack: null,
        signalHoldReason: undefined,
        signalBlockedByTrain: undefined,
        signalBlockedSegId: undefined,
        signalStopProgress: null,
        signalQueueEnteredSimSec: undefined,
        signalQueuePosition: undefined,
        activeSignalAspect: 'yellow',
        pendingTransition: null,
      },
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Rekayasa Putar Balik: ${formatTrainServiceLabel(state, ts)}`,
      `${ts.name} diputar balik di ${state.stations[ts.lastStationId]?.name ?? ts.lastStationId} mengarah ke ${state.stations[nextTargetId]?.name ?? nextTargetId}.`,
      'info'
    ),
  };
}

/**
 * PPKA Emergency Caution Release (Izin Berjalan Hati-Hati / Semboyan 6):
 * Releases a single `waiting_signal` train (platform_queue, crossing, block_occupied, or double-track blb_block)
 * onto any open track / passing loop at cautious speed (25 km/h) so players can manually break severe corridor jams.
 */
export function ppkaEmergencyReleaseTrainAction(state: GameState, trainsetId: string): GameState {
  const ts = state.trainsets[trainsetId];
  if (!ts || ts.status !== 'waiting_signal' || !ts.routeId) return state;
  if (ts.signalHoldReason === 'hazard') return state;
  const route = state.routes[ts.routeId];
  if (!route || route.segmentIds.length === 0) return state;

  const isMidTrack = typeof ts.signalStopProgress === 'number' && ts.signalStopProgress > 0.02;
  const destStId =
    ts.direction === 1
      ? route.stationIds[ts.currentSegmentIndex + 1]
      : route.stationIds[ts.currentSegmentIndex];
  const destSt = destStId ? state.stations[destStId] : undefined;

  let chosenTrack: number | null = ts.approachingPlatformTrack ?? null;
  if (isMidTrack && ts.signalHoldReason === 'platform_queue' && destSt) {
    const totalPlats = getStationPlatformCount(destSt);
    const occ = getStationPlatformOccupancy(state.trainsets, destSt.id, ts.id);
    const maxEmergencyTrack = Math.max(totalPlats + 4, 8);
    chosenTrack = null;
    for (let trk = 1; trk <= maxEmergencyTrack; trk++) {
      if (!occ.has(trk)) {
        chosenTrack = trk;
        break;
      }
    }
    if (chosenTrack === null) return state;
  }

  return {
    ...state,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: {
        ...ts,
        status: 'running',
        stablingLocation: 'on_track',
        assignedPlatformTrack: null,
        approachingPlatformTrack: chosenTrack,
        segmentProgress: isMidTrack ? ts.segmentProgress : Math.max(0.03, ts.segmentProgress),
        signalHoldReason: undefined,
        signalBlockedByTrain: undefined,
        signalBlockedSegId: undefined,
        signalStopProgress: null,
        signalQueueEnteredSimSec: undefined,
        signalQueuePosition: undefined,
        activeSignalAspect: 'yellow',
        motionPhase: 'accelerating',
        currentSpeedKmh: 25,
      },
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Izin PPKA Hati-Hati: ${formatTrainServiceLabel(state, ts)}`,
      chosenTrack && destSt
        ? `${ts.name} dilepas dengan Semboyan 6 menuju Jalur ${chosenTrack} ${destSt.name} (${destSt.code}).`
        : `${ts.name} diberikan izin berjalan hati-hati (Semboyan 6) untuk mengurai antrean sinyal.`,
      'info'
    ),
  };
}

/** Unlocks one of the 6 Balai Yasa facilities (BY Manggarai, Kiaracondong, Cirebon Prujakan, Tegal, Yogyakarta, Surabaya Gubeng) */
export function unlockBalaiYasaAction(state: GameState, balaiYasaId: string): GameState {
  const byMap = ensureBalaiYasaMap(state);
  const by = byMap[balaiYasaId];
  if (!by || by.unlocked) return state;

  // Require either the host station OR any adjacent track segment touching that station to be unlocked
  const hostSt = state.stations[by.stationId];
  const hasAdjacentUnlockedSeg = Object.values(state.segments).some(
    (seg) => seg.unlocked && (seg.fromId === by.stationId || seg.toId === by.stationId)
  );
  if (!hostSt?.unlocked && !hasAdjacentUnlockedSeg) return state;
  if (state.cash < by.unlockCost) return state;

  const nextSlots = Math.min(8, getBalaiYasaSlots(state) + 1);
  return {
    ...state,
    cash: state.cash - by.unlockCost,
    balaiYasa: {
      ...byMap,
      [balaiYasaId]: {
        ...by,
        unlocked: true,
      },
    },
    fuel: {
      ...state.fuel,
      balaiYasaSlots: nextSlots,
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `${by.name} Resmi Dibuka!`,
      `${by.name} (${by.code}) kini aktif untuk perakitan armada baru & overhaul PA (+1 bay Balai Yasa, total ${nextSlots} bay).`,
      'good'
    ),
  };
}

/** Stasiun lingkar komuter hanya dilewati kereta jarak jauh sampai risetnya selesai */
export function staysClosedForCommuterRing(state: GameState, stationId: string): boolean {
  return (
    Boolean(state.company.homeStationId) &&
    JABODETABEK_RING_LOCKED_STATION_IDS.has(stationId) &&
    !isExpansionUnlocked(state, 'commuter_electrification')
  );
}

export function unlockSegmentAction(state: GameState, segmentId: string): GameState {
  const seg = state.segments[segmentId];
  if (!seg || seg.unlocked) return state;
  const evalUnlock = evaluateSegmentUnlock(state, segmentId);
  if (!evalUnlock.canUnlock) return state;

  const corridor = evalUnlock.corridor;
  const segIdsToUnlock = corridor ? corridor.segmentIds : [segmentId];
  const stIdsToUnlock = corridor ? corridor.stationIds : [seg.fromId, seg.toId];
  const unlockCost =
    corridor?.totalUnlockCost ??
    getInfrastructureProjectCost(state, 'corridor', seg.unlockCost * CORRIDOR_UNLOCK_COST_MULT);
  const corridorTitle = corridor ? corridor.title : seg.name;
  const corridorDistKm = corridor ? corridor.totalDistanceKm : seg.distanceKm;
  const smallCount = corridor ? corridor.smallStationIds.length : 0;
  const isHeritage = corridor ? corridor.isInactive : seg.isInactive;

  const triggeredHeritageBeat =
    isHeritage &&
    state.tutorialStep === 'done' &&
    !state.seenStoryBeats['first_heritage_reactivated'];

  const nextSegments = { ...state.segments };
  for (const sid of segIdsToUnlock) {
    if (nextSegments[sid]) {
      nextSegments[sid] = { ...nextSegments[sid], unlocked: true, isInactive: false };
    }
  }
  const nextStations = { ...state.stations };
  for (const stId of stIdsToUnlock) {
    if (nextStations[stId] && !staysClosedForCommuterRing(state, stId)) {
      nextStations[stId] = { ...nextStations[stId], unlocked: true };
    }
  }

  const repGain = isHeritage ? 6 : 2;
  const nextState: GameState = {
    ...state,
    cash: state.cash - unlockCost,
    reputation: Math.min(100, state.reputation + repGain),
    reputationLog: addReputationEvent(
      state.reputationLog,
      state.simTimeSec,
      repGain,
      isHeritage ? `Reaktivasi jalur heritage ${corridorTitle}` : `Pembukaan koridor ${corridorTitle}`,
      'expansion'
    ),
    reactivatedLinesCount: state.reactivatedLinesCount + (isHeritage ? 1 : 0),
    activeStoryBeat: triggeredHeritageBeat ? 'first_heritage_reactivated' : state.activeStoryBeat,
    seenStoryBeats: triggeredHeritageBeat
      ? { ...state.seenStoryBeats, first_heritage_reactivated: true }
      : state.seenStoryBeats,
    ...openConnectingTracks({ segments: nextSegments, stations: nextStations }),
    ...(state.campaign
      ? { campaign: { ...state.campaign, corridorsBought: state.campaign.corridorsBought + 1 } }
      : {}),
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      isHeritage
        ? `Jalur Heritage Direaktivasi: ${corridorTitle}`
        : `Koridor Antar-Kota Dibuka: ${corridorTitle}`,
      smallCount > 0
        ? `Jarak ${corridorDistKm} km termasuk ${smallCount} stasiun kecil di sepanjang lintas kini aktif beroperasi.`
        : `Jarak ${corridorDistKm} km kini dapat dilalui rangkaian perusahaan.`,
      'good'
    ),
  };
  return {
    ...nextState,
    staff: syncStaffQuotaToNeeds(nextState),
  };
}

export function getDoubleTrackUpgradeCost(state: GameState, segment: TrackSegment): number {
  return getInfrastructureProjectCost(
    state,
    'double_track',
    segment.doubleTrackCost * DOUBLE_TRACK_COST_MULT
  );
}

export function upgradeSegmentDoubleTrackAction(state: GameState, segmentId: string): GameState {
  const seg = state.segments[segmentId];
  if (!seg || !seg.unlocked || seg.isDoubleTrack || state.commuter?.projects.some(p => p.stage < 5 && p.segments.includes(segmentId))) return state;
  const cost = getDoubleTrackUpgradeCost(state, seg);
  if (state.cash < cost) return state;
  return {
    ...state,
    cash: state.cash - cost,
    reputation: Math.min(100, Number((state.reputation + 1.5).toFixed(1))),
    reputationLog: addReputationEvent(
      state.reputationLog,
      state.simTimeSec,
      1.5,
      `Upgrade Jalur Ganda ${seg.name}`,
      'expansion'
    ),
    segments: {
      ...state.segments,
      [segmentId]: {
        ...seg,
        isDoubleTrack: true,
        maxSpeedKmh: Math.min(120, seg.maxSpeedKmh + 10),
      },
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Jalur Ganda Rampung: ${seg.name}`,
      'Antrean persilangan berkurang dan batas kecepatan meningkat.',
      'good'
    ),
  };
}

/**
 * Calculates discounted 1500V DC Overhead Catenary (LAA) installation cost for a single track segment
 * (applies 15% discount when `rd_catenary_engineering` is researched).
 */
export function getSegmentElectrificationCost(state: GameState, segment: TrackSegment): number {
  const baseCost = Math.max(80_000_000, Math.round(segment.electrificationCost || segment.distanceKm * 18_000_000));
  return getInfrastructureProjectCost(state, 'electrification', baseCost);
}

/**
 * Quotes total LAA 1500V DC electrification cost & eligibility for a list of unlocked segments.
 */
export function getCorridorElectrificationQuote(
  state: GameState,
  segmentIds: string[]
): {
  segmentIds: string[];
  totalCost: number;
  count: number;
  canElectrify: boolean;
  reason?: string;
} {
  const expansionReady = isExpansionUnlocked(state, 'commuter_electrification');
  const pending = segmentIds.filter((sid) => {
    const seg = state.segments[sid];
    return Boolean(seg && seg.unlocked && !seg.isElectrified);
  });
  const totalCost = pending.reduce((sum, sid) => {
    const seg = state.segments[sid];
    return sum + (seg ? getSegmentElectrificationCost(state, seg) : 0);
  }, 0);
  if (pending.length === 0) {
    return { segmentIds: [], totalCost: 0, count: 0, canElectrify: false, reason: 'Seluruh petak sudah ber-LAA 1500V DC' };
  }
  if (!expansionReady) {
    return {
      segmentIds: pending,
      totalCost,
      count: pending.length,
      canElectrify: false,
      reason: 'Buka Ekspansi Commuter & LAA di menu R&D terlebih dahulu',
    };
  }
  if (state.cash < totalCost) {
    return {
      segmentIds: pending,
      totalCost,
      count: pending.length,
      canElectrify: false,
      reason: 'Kas belum mencukupi biaya pemasangan LAA 1500V DC',
    };
  }
  return { segmentIds: pending, totalCost, count: pending.length, canElectrify: true };
}

/** Installs 1500V DC LAA overhead catenary on a single unlocked track segment. */
export function electrifySegmentAction(state: GameState, segmentId: string): GameState {
  if (!isExpansionUnlocked(state, 'commuter_electrification')) return state;
  const seg = state.segments[segmentId];
  if (!seg || !seg.unlocked || seg.isElectrified) return state;
  const cost = getSegmentElectrificationCost(state, seg);
  if (state.cash < cost) return state;
  return {
    ...state,
    cash: state.cash - cost,
    reputation: Math.min(100, Number((state.reputation + 1.2).toFixed(1))),
    reputationLog: addReputationEvent(
      state.reputationLog,
      state.simTimeSec,
      1.2,
      `Elektrifikasi LAA 1500V ${seg.name}`,
      'expansion'
    ),
    segments: {
      ...state.segments,
      [segmentId]: {
        ...seg,
        isElectrified: true,
      },
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `LAA 1500V DC Aktif: ${seg.name}`,
      'Petak kini siap dilayani armada KRL Commuter Line tanpa konsumsi solar.',
      'good'
    ),
  };
}

/** Installs 1500V DC LAA overhead catenary across an entire unlocked corridor bundle in 1 transaction. */
export function electrifyCorridorAction(state: GameState, segmentIds: string[]): GameState {
  const quote = getCorridorElectrificationQuote(state, segmentIds);
  if (!quote.canElectrify || quote.segmentIds.length === 0) return state;
  const nextSegments: Record<string, TrackSegment> = { ...state.segments };
  for (const sid of quote.segmentIds) {
    const seg = nextSegments[sid];
    if (seg) {
      nextSegments[sid] = { ...seg, isElectrified: true };
    }
  }
  const repGain = Number(Math.min(4.0, quote.count * 0.6).toFixed(1));
  const firstName = state.segments[quote.segmentIds[0]]?.name ?? 'Koridor';
  return {
    ...state,
    cash: state.cash - quote.totalCost,
    reputation: Math.min(100, Number((state.reputation + repGain).toFixed(1))),
    reputationLog: addReputationEvent(
      state.reputationLog,
      state.simTimeSec,
      repGain,
      `Elektrifikasi LAA ${quote.count} petak (${firstName})`,
      'expansion'
    ),
    segments: nextSegments,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Elektrifikasi LAA Rampung (${quote.count} Petak)`,
      `${firstName} dan petak terkait kini tersambung LAA 1500V DC untuk operasional KRL Commuter.`,
      'good'
    ),
  };
}

/** Returns a clean cloned DepotInventory (safe migration fallback for older saves) */
export function getDepotInventory(state: GameState): DepotInventory {
  return {
    locomotives: { ...(state.depotInventory?.locomotives ?? {}) },
    carriages: { ...(state.depotInventory?.carriages ?? {}) },
  };
}

/** Total count of idle locomotives + carriages stored inside the depot inventory */
export function getDepotInventoryCount(state: GameState): {
  locos: number;
  carriages: number;
  total: number;
} {
  const inv = state.depotInventory;
  const locos = Object.values(inv?.locomotives ?? {}).reduce((s, n) => s + Math.max(0, n), 0);
  const carriages = Object.values(inv?.carriages ?? {}).reduce((s, n) => s + Math.max(0, n), 0);
  return { locos, carriages, total: locos + carriages };
}

/**
 * Calculates how much cash is needed to assemble a consist after pulling any owned
 * locomotives and carriages for FREE from the Depot Inventory!
 */
export function getTrainsetBuildCostBreakdown(
  state: GameState,
  locoSpecId: string,
  carriageSpecIds: string[],
  secondaryLocoSpecId?: string | null
): {
  grossCost: number;
  cashCost: number;
  savedFromInventory: number;
  usedInventoryLoco: boolean;
  usedInventoryLocos: number;
  usedInventoryCarriages: number;
  remainingInventory: DepotInventory;
} {
  const inv = getDepotInventory(state);
  const loco = LOCO_CATALOG[locoSpecId];
  const locoPrice = loco?.purchasePrice ?? 0;

  let usedInventoryLoco = false;
  let usedInventoryLocos = 0;
  let cashCost = 0;
  let grossCost = locoPrice;

  if ((inv.locomotives[locoSpecId] ?? 0) > 0) {
    inv.locomotives[locoSpecId] -= 1;
    if (inv.locomotives[locoSpecId] <= 0) delete inv.locomotives[locoSpecId];
    usedInventoryLoco = true;
    usedInventoryLocos += 1;
  } else {
    cashCost += locoPrice;
  }

  if (secondaryLocoSpecId && LOCO_CATALOG[secondaryLocoSpecId]) {
    const secPrice = LOCO_CATALOG[secondaryLocoSpecId].purchasePrice;
    grossCost += secPrice;
    if ((inv.locomotives[secondaryLocoSpecId] ?? 0) > 0) {
      inv.locomotives[secondaryLocoSpecId] -= 1;
      if (inv.locomotives[secondaryLocoSpecId] <= 0) delete inv.locomotives[secondaryLocoSpecId];
      usedInventoryLoco = true;
      usedInventoryLocos += 1;
    } else {
      cashCost += secPrice;
    }
  }

  let usedInventoryCarriages = 0;
  for (const cid of carriageSpecIds) {
    const price = CARRIAGE_CATALOG[cid]?.purchasePrice ?? 0;
    grossCost += price;
    if ((inv.carriages[cid] ?? 0) > 0) {
      inv.carriages[cid] -= 1;
      if (inv.carriages[cid] <= 0) delete inv.carriages[cid];
      usedInventoryCarriages += 1;
    } else {
      cashCost += price;
    }
  }

  return {
    grossCost,
    cashCost,
    savedFromInventory: grossCost - cashCost,
    usedInventoryLoco,
    usedInventoryLocos,
    usedInventoryCarriages,
    remainingInventory: inv,
  };
}

export function getBatchTrainsetBuildCostBreakdown(
  state: GameState,
  locoSpecId: string,
  carriageSpecIds: string[],
  quantity = 1,
  secondaryLocoSpecId?: string | null
): {
  quantity: number;
  grossCost: number;
  cashCost: number;
  savedFromInventory: number;
  usedInventoryLocos: number;
  usedInventoryCarriages: number;
  remainingInventory: DepotInventory;
} {
  const safeQty = Math.max(1, Math.min(20, Math.floor(quantity || 1)));
  let curInv: DepotInventory = getDepotInventory(state);
  let grossCost = 0;
  let cashCost = 0;
  let usedInventoryLocos = 0;
  let usedInventoryCarriages = 0;

  for (let i = 0; i < safeQty; i++) {
    const step = getTrainsetBuildCostBreakdown(
      { ...state, depotInventory: curInv },
      locoSpecId,
      carriageSpecIds,
      secondaryLocoSpecId
    );
    grossCost += step.grossCost;
    cashCost += step.cashCost;
    usedInventoryLocos += step.usedInventoryLocos;
    usedInventoryCarriages += step.usedInventoryCarriages;
    curInv = step.remainingInventory;
  }

  return {
    quantity: safeQty,
    grossCost,
    cashCost,
    savedFromInventory: grossCost - cashCost,
    usedInventoryLocos,
    usedInventoryCarriages,
    remainingInventory: curInv,
  };
}

function formatBatchTrainsetName(baseName: string, unitOffset: number, totalQty: number, seqIdx: number): string {
  const trimmed = baseName.trim();
  if (!trimmed) return `Trainset ${String(seqIdx).padStart(2, '0')}`;
  if (totalQty <= 1) return trimmed;
  // If name ends with a number (e.g. "Trainset 02"), increment cleanly ("Trainset 02", "Trainset 03", ...)
  const numMatch = trimmed.match(/^(.*?)(\d+)$/);
  if (numMatch) {
    const prefix = numMatch[1];
    const width = numMatch[2].length;
    const nextNum = Number(numMatch[2]) + unitOffset;
    return `${prefix}${String(nextNum).padStart(width, '0')}`;
  }
  return `${trimmed} #${unitOffset + 1}`;
}

export interface AssemblySite {
  /** ID Balai Yasa, atau `HOME_WORKSHOP_ID` untuk bengkel awal */
  id: string;
  name: string;
  stationId: string;
  isWorkshop: boolean;
}

/** Tempat merakit trainset jarak jauh dan barang; bengkel awal selalu di urutan pertama */
export function getAssemblySites(state: GameState): AssemblySite[] {
  const sites: AssemblySite[] = [];
  const workshop = getHomeWorkshop(state);
  if (workshop && state.stations[workshop.stationId]?.unlocked) {
    sites.push({ ...workshop, isWorkshop: true });
  }
  for (const by of Object.values(ensureBalaiYasaMap(state))) {
    if (by.unlocked) sites.push({ id: by.id, name: by.name, stationId: by.stationId, isWorkshop: false });
  }
  return sites;
}

export function buyTrainsetAction(
  state: GameState,
  payload: {
    name: string;
    livery?: LiveryStyle;
    customLiveryId?: string | null;
    locoSpecId: string;
    secondaryLocoSpecId?: string | null;
    carriageSpecIds: string[];
    carriageConfigs?: Array<CarriageCustomConfig | null>;
    balaiYasaId?: string;
    /** Exclusive KRL Depot station ID (ONLY DP, MRI, BKD, BOO!) for KRL EMU assembly & stabling */
    krlDepotStationId?: string;
    quantity?: number;
    diningMenuItemIds?: string[];
  }
): GameState {
  const loco = LOCO_CATALOG[payload.locoSpecId];
  if (!loco) return state;
  if (!isLocoUnlockedByResearch(state, payload.locoSpecId)) return state;
  // New trainsets wear the company livery unless the caller chose something else
  const wantedLiveryId =
    payload.customLiveryId === undefined ? state.companyLiveryId : payload.customLiveryId;
  const customLiveryId = state.customLiveries?.some((l) => l.id === wantedLiveryId)
    ? wantedLiveryId
    : null;
  const secondaryLocoId = payload.secondaryLocoSpecId || null;
  if (secondaryLocoId) {
    if (!LOCO_CATALOG[secondaryLocoId]) return state;
    if (!isDoubleTractionUnlocked(state)) return state;
    if (!isLocoUnlockedByResearch(state, secondaryLocoId)) return state;
  }
  if (payload.carriageSpecIds.some((cid) => !isCarriageUnlockedByResearch(state, cid))) {
    return state;
  }
  const hasFreightWagon = payload.carriageSpecIds.some((cid) => {
    const c = CARRIAGE_CATALOG[cid];
    return c?.serviceKind === 'freight' || c?.role.startsWith('freight_');
  });
  const metrics = computeConsistMetrics(
    payload.locoSpecId,
    payload.carriageSpecIds,
    hasFreightWagon ? 540 : 300,
    payload.carriageConfigs,
    secondaryLocoId
  );
  if (!metrics.isValid) return state;

  const isKrlAssembly = isElectricEmuLoco(payload.locoSpecId);
  const byMap = ensureBalaiYasaMap(state);
  const unlockedBys = Object.values(byMap).filter((b) => b.unlocked);

  let chosenById: string | undefined;
  let homeDepotId: string;

  if (isKrlAssembly) {
    // KRL Commuter Line assembly & stabling MUST take place exclusively at 1 of the 4 official KRL Depots:
    // Depok (DP), Manggarai (MRI), Bukit Duri (BKD), or Bogor (BOO) — NEVER at KA Jarak Jauh depots!
    if (payload.krlDepotStationId) {
      if (!isKrlDepotStation(payload.krlDepotStationId, state.stations)) return state;
      const krlSt = state.stations[payload.krlDepotStationId];
      if (!krlSt || !krlSt.unlocked) return state;
      homeDepotId = krlSt.id;
    } else {
      const autoKrlDepot = resolveEffectiveKrlDepotStation(state.stations, 'MRI', true);
      if (!autoKrlDepot) return state;
      homeDepotId = autoKrlDepot.id;
    }
    chosenById = byMap.BY_MRI?.unlocked ? 'BY_MRI' : unlockedBys[0]?.id;
  } else {
    // Kereta jarak jauh dan barang dirakit di bengkel awal atau di Balai Yasa yang sudah terbuka
    const sites = getAssemblySites(state);
    const site = payload.balaiYasaId ? sites.find((s) => s.id === payload.balaiYasaId) : sites[0];
    if (!site) return state;
    chosenById = site.isWorkshop ? undefined : site.id;
    const westFallbackDepot = resolveEffectiveDepotStation(state.stations, 'GMR', false)?.id ?? 'JNG';
    const fallbackHubId =
      getHomeWorkshop(state)?.stationId ?? (state.company.startingHub === 'west' ? westFallbackDepot : 'SGU');
    homeDepotId = state.stations[site.stationId]?.unlocked ? site.stationId : fallbackHubId;
  }

  const requestedQty = state.tutorialStep === 2 ? 1 : (payload.quantity ?? 1);
  const qty = Math.max(1, Math.min(20, Math.floor(requestedQty || 1)));

  const costInfo = getBatchTrainsetBuildCostBreakdown(
    state,
    payload.locoSpecId,
    payload.carriageSpecIds,
    qty,
    secondaryLocoId
  );
  // Add per-carriage customization upgrade delta (bogie / seat layout / facilities)
  let perUnitCustomDelta = 0;
  if (payload.carriageConfigs && payload.carriageConfigs.length > 0) {
    for (let i = 0; i < payload.carriageSpecIds.length; i++) {
      const spec = CARRIAGE_CATALOG[payload.carriageSpecIds[i]];
      const cfg = payload.carriageConfigs[i];
      if (!spec || !cfg) continue;
      const eff = resolveEffectiveCarriageStats(spec, cfg);
      perUnitCustomDelta += Math.max(0, eff.purchasePrice - spec.purchasePrice);
    }
  }
  const totalCashCost = costInfo.cashCost + perUnitCustomDelta * qty;
  if (state.cash < totalCashCost) return state;

  const existingNums = Object.values(state.trainsets).map((t) => {
    const m = t.code.match(/(\d+)$/) ?? t.id.match(/^TS_(\d+)/);
    return m ? Number(m[1]) : 0;
  });
  let nextIdx = Math.max(Object.keys(state.trainsets).length, ...existingNums) + 1;
  const depotMark = resolveDepotTrainmarkCode(homeDepotId);
  const nextSeq: Record<string, number> = { ...(state.trainmarkSeq ?? {}) };

  const nextTrainsets: Record<string, Trainset> = { ...state.trainsets };
  const createdTrains: Trainset[] = [];
  let suffix = Date.now() % 10000;

  for (let u = 0; u < qty; u++) {
    const idx = nextIdx++;
    let id = `TS_${String(idx).padStart(2, '0')}_${suffix}`;
    while (nextTrainsets[id]) {
      suffix += 1;
      id = `TS_${String(idx).padStart(2, '0')}_${suffix}`;
    }
    suffix += 1;

    const unitCarriageConfigs: Array<CarriageCustomConfig | null> = payload.carriageSpecIds.map(
      (cid, ci) => {
        const prefix = getTrainmarkPrefix(cid);
        const seqNum = (nextSeq[prefix] ?? 0) + 1;
        nextSeq[prefix] = seqNum;
        const baseCfg = payload.carriageConfigs?.[ci];
        const autoMark = formatTrainmark(cid, seqNum, depotMark);
        const chosenMark =
          u === 0 && baseCfg?.trainmark?.trim() ? baseCfg.trainmark.trim() : autoMark;
        return {
          ...(baseCfg ?? {}),
          trainmark: chosenMark,
        };
      }
    );

    const newTrain: Trainset = {
      id,
      code: `${state.company.code}-${String(idx).padStart(2, '0')}`,
      name: formatBatchTrainsetName(payload.name, u, qty, idx),
      livery: payload.livery ?? 'plain',
      ...(customLiveryId ? { customLiveryId } : {}),
      locoSpecId: payload.locoSpecId,
      ...(secondaryLocoId ? { secondaryLocoSpecId: secondaryLocoId } : {}),
      carriageSpecIds: [...payload.carriageSpecIds],
      carriageConfigs: unitCarriageConfigs,
      homeDepotId,
      condition: 100,
      status: 'parked',
      routeId: null,
      direction: 1,
      currentSegmentIndex: 0,
      segmentProgress: 0,
      timerSimSec: 0,
      totalKm: 0,
      passengersOnboard: { economy: 0, executive: 0, luxury: 0 },
      lastStationId: homeDepotId,
      breakdownFixCost: 0,
      tripsCompleted: 0,
      // Delivered from Balai Yasa with ferry reserve (0 L for electric 1500V DC KRL EMU!)
      fuelLiters: isElectricEmuLoco(payload.locoSpecId) ? 0 : secondaryLocoId ? 240 : 120,
      maintenance: createInitialTrainMaintenance(state.simTimeSec),
      ...(chosenById ? { assembledAtBalaiYasaId: chosenById } : {}),
      stablingLocation: 'depot',
      stablingDepotStationId: isKrlAssembly ? homeDepotId : null,
      assignedPlatformTrack: null,
      ...(payload.diningMenuItemIds && payload.diningMenuItemIds.length > 0
        ? { diningMenuItemIds: [...payload.diningMenuItemIds] }
        : {}),
    };
    nextTrainsets[id] = newTrain;
    createdTrains.push(newTrain);
  }

  // Check if newly bought trainset satisfies active contract consistOrder for Tutorial Step 9 -> 10
  let nextTutorialStep = state.tutorialStep;
  if (state.tutorialStep === 2) {
    nextTutorialStep = 3;
  } else if (state.tutorialStep === 9) {
    const activeOrderContract = Object.values(state.psoContracts).find(
      (c) => c.active && c.consistOrder
    );
    const meetsOrder = activeOrderContract?.consistOrder
      ? evaluateContractConsistOrder(
          payload.locoSpecId,
          payload.carriageSpecIds,
          activeOrderContract.consistOrder
        ).isCompliant
      : true;
    if (meetsOrder) {
      nextTutorialStep = 10;
    }
  }

  const reusedPartsNote =
    costInfo.savedFromInventory > 0
      ? ` (menggunakan ${costInfo.usedInventoryLocos > 0 ? `${costInfo.usedInventoryLocos} loko + ` : ''}${costInfo.usedInventoryCarriages} gerbong dari Gudang Depo)`
      : '';
  const locoLabel = secondaryLocoId
    ? `${loco.code} + ${LOCO_CATALOG[secondaryLocoId]?.code ?? secondaryLocoId} (Traksi Ganda)`
    : loco.code;
  const unitNoun = metrics.serviceType === 'freight' ? 'gerbong barang' : 'kereta';

  const firstCreated = createdTrains[0];
  const newsTitle =
    qty > 1
      ? `${qty} Armada Baru Tiba: ${firstCreated.name}–${createdTrains[qty - 1].code}`
      : `Armada Baru Tiba: ${firstCreated.name}`;
  const newsBody =
    qty > 1
      ? `${qty}× (${locoLabel} + ${payload.carriageSpecIds.length} ${unitNoun}) siap ditugaskan ke rute${reusedPartsNote}.`
      : `${locoLabel} + ${payload.carriageSpecIds.length} ${unitNoun} siap ditugaskan ke rute${reusedPartsNote}.`;

  const nextState: GameState = {
    ...state,
    cash: state.cash - totalCashCost,
    trainsets: nextTrainsets,
    depotInventory: costInfo.remainingInventory,
    trainmarkSeq: nextSeq,
    tutorialStep: nextTutorialStep,
    newsLog: addNews(state.newsLog, state.simTimeSec, newsTitle, newsBody, 'good'),
  };
  return {
    ...nextState,
    staff: syncStaffQuotaToNeeds(nextState),
  };
}

/**
 * Duplicates an existing trainset's exact consist (loco, carriages, livery, dining menu, & Balai Yasa).
 * Supports duplicating 1..10 copies at once using the same Balai Yasa, research, & inventory rules.
 */
export function duplicateTrainsetAction(
  state: GameState,
  trainsetId: string,
  quantity = 1
): GameState {
  const source = state.trainsets[trainsetId];
  if (!source) return state;

  const byMap = ensureBalaiYasaMap(state);
  const preferredBy =
    source.assembledAtBalaiYasaId && byMap[source.assembledAtBalaiYasaId]?.unlocked
      ? source.assembledAtBalaiYasaId
      : undefined;

  // Build a clean next sequence name (avoiding "Copy Copy")
  const baseLabel = source.name.replace(/\s+#\d+$/, '').trim() || source.code;
  const existingSamePrefix = Object.values(state.trainsets).filter((t) => {
    const normalized = t.name.replace(/\s+#\d+$/, '').trim();
    return normalized.toLowerCase() === baseLabel.toLowerCase();
  });
  let maxCopyNum = existingSamePrefix.length;
  for (const t of existingSamePrefix) {
    const m = t.name.match(/\s+#(\d+)$/);
    if (m) maxCopyNum = Math.max(maxCopyNum, Number(m[1]));
  }
  const startCopyNum = maxCopyNum + 1;
  const safeQty = Math.max(1, Math.min(10, Math.floor(quantity || 1)));
  const duplicateName = `${baseLabel} #${startCopyNum}`;

  const preferredKrlDepot =
    isElectricEmuTrain(source) && KRL_DEPOT_STATION_IDS.has(source.homeDepotId) && state.stations[source.homeDepotId]?.unlocked
      ? source.homeDepotId
      : undefined;

  return buyTrainsetAction(state, {
    name: duplicateName,
    livery: source.livery,
    customLiveryId: source.customLiveryId ?? null,
    locoSpecId: source.locoSpecId,
    carriageSpecIds: [...source.carriageSpecIds],
    balaiYasaId: preferredBy,
    krlDepotStationId: preferredKrlDepot,
    quantity: safeQty,
    diningMenuItemIds: source.diningMenuItemIds ? [...source.diningMenuItemIds] : undefined,
  });
}

export function getDefaultRouteStops(
  state: Pick<GameState, 'stations'>,
  stationIds: string[],
  serviceType: ServiceType = 'passenger'
): string[] {
  if (stationIds.length <= 2) return [...stationIds];
  const isCommuter = serviceType === 'commuter';
  const serviceCat = toTrainServiceCategory(serviceType);
  const unlockedAll = stationIds.filter((id, index) => {
    if (index === 0 || index === stationIds.length - 1) return true;
    const st = state.stations[id];
    if (!st || !st.unlocked) return false;
    // Layer 2 Station Stopping Policy (handles isJunctionNode, stationPolicy.allowedStopping & krlOnly!)
    if (!canServiceStopAtStation(st, serviceCat)) return false;
    return true;
  });
  if (isCommuter) return unlockedAll;
  // On long intercity corridors (>8 stations), omit tiny rural passing halts (dailyDemand < 7500) by default
  // while keeping all major/medium/urban stops (e.g. GMR, JNG, BKS, CKR, CKP, PWK, PDL, CMI, BD) so real 8m/6m/5m
  // dwells stay realistic; players can still enable "Semua Stasiun (Lokal)" anytime in GAPEKA!
  if (stationIds.length > 8) {
    const commercialStops = unlockedAll.filter((id, index) => {
      if (index === 0 || index === unlockedAll.length - 1) return true;
      const st = state.stations[id];
      if (!st) return false;
      return st.stationClass === 'besar' || st.stationClass === 'menengah' || st.dailyDemand >= 7500;
    });
    if (commercialStops.length >= 3) return commercialStops;
  }
  return unlockedAll;
}

export function createRouteAction(
  state: GameState,
  payload: {
    name: string;
    fromId: string;
    toId: string;
    viaId?: string;
    fares: RouteFares;
    idleTrainId?: string;
    prioritizeExistingGapeka?: boolean;
    serviceType?: ServiceType;
    commodityId?: FreightCommodityId;
    freightTariffPerTonKm?: number;
    freightContractId?: string | null;
  }
): GameState {
  const isFreight = payload.serviceType === 'freight';
  if (isFreight && !isExpansionUnlocked(state, 'freight')) return state;
  const serviceType: ServiceType = isFreight
    ? 'freight'
    : payload.serviceType === 'commuter'
      ? 'commuter'
      : 'passenger';
  const serviceCat = toTrainServiceCategory(serviceType);
  const fromSt = state.stations[payload.fromId];
  const toSt = state.stations[payload.toId];
  if (!fromSt || !toSt || fromSt.isJunctionNode || toSt.isJunctionNode) return state;
  if (!canServiceStopAtStation(fromSt, serviceCat) || !canServiceStopAtStation(toSt, serviceCat)) {
    return state;
  }
  const path = findPathViaStation(state, payload.fromId, payload.viaId, payload.toId, serviceType);
  if (!path) return state;
  const isCommuter = serviceType === 'commuter';
  // Commuter KRL routes strictly require 100% electrified 1500V DC LAA segments!
  if (isCommuter && !isRouteFullyElectrified(state, path.segmentIds)) {
    return state;
  }
  const idx = Object.keys(state.routes).length + 1;
  const id = `ROUTE_${String(idx).padStart(2, '0')}_${Date.now() % 1000}`;
  const localFares = createDefaultLocalFares(state, path.segmentIds, id);
  const commuterFares = isCommuter
    ? {
        economy: Math.max(3_000, Math.min(25_000, payload.fares?.economy || getRecommendedCommuterFares(path.distanceKm).economy)),
        executive: Math.max(3_000, Math.min(25_000, payload.fares?.economy || getRecommendedCommuterFares(path.distanceKm).economy)),
        luxury: Math.max(3_000, Math.min(25_000, payload.fares?.economy || getRecommendedCommuterFares(path.distanceKm).economy)),
      }
    : { ...payload.fares };
  const commodityId: FreightCommodityId | undefined = isFreight
    ? (payload.commodityId ?? 'container')
    : undefined;
  const benchmarkFreightRate = commodityId
    ? getFreightMarketBenchmarkRate(commodityId, path.distanceKm)
    : undefined;
  const isRoundTripLoop = payload.fromId === payload.toId;
  const viaCode = payload.viaId ? state.stations[payload.viaId]?.code ?? payload.viaId : null;
  const defaultRouteName = isFreight
    ? `KA Barang ${FREIGHT_COMMODITY_CATALOG[commodityId ?? 'container'].shortName} ${state.stations[payload.fromId].code}–${state.stations[payload.toId].code}`
    : isRoundTripLoop
      ? `${isCommuter ? 'KRL' : 'KA'} Lingkar ${state.stations[payload.fromId].code}${viaCode ? ` via ${viaCode}` : ''}`
      : `${isCommuter ? 'KRL' : 'KA'} ${state.stations[payload.fromId].code}–${state.stations[payload.toId].code}`;
  const stopStationIds = isFreight
    ? [payload.fromId, payload.toId]
    : isCommuter
      ? path.stationIds.filter((sid, index) => {
          if (index === 0 || index === path.stationIds.length - 1) return true;
          const st = state.stations[sid];
          return Boolean(st?.unlocked && canServiceStopAtStation(st, 'commuter'));
        })
      : getDefaultRouteStops(state, path.stationIds, serviceType);
  const baseRoute: Route = {
    id,
    name: payload.name.trim() || defaultRouteName,
    color: isFreight
      ? (FREIGHT_COMMODITY_CATALOG[commodityId ?? 'container']?.color ?? '#d97706')
      : ROUTE_COLORS[(idx - 1) % ROUTE_COLORS.length],
    ...(isFreight
      ? {
          serviceType: 'freight' as const,
          commodityId,
          freightTariffPerTonKm: payload.freightTariffPerTonKm ?? benchmarkFreightRate,
          freightContractId: payload.freightContractId ?? null,
          totalCargoTons: 0,
          todayCargoTons: 0,
        }
      : { serviceType }),
    stationIds: path.stationIds,
    ...(payload.viaId ? { viaStationId: payload.viaId } : {}),
    stopStationIds,
    segmentIds: path.segmentIds,
    totalDistanceKm: path.distanceKm,
    fares: commuterFares,
    localFares,
    schedule: createDefaultSchedule(path.distanceKm, undefined, serviceType),
    turnaroundMin: isCommuter ? 8 : isFreight ? 30 : state.tutorialStep === 3 ? 15 : 25,
    active: true,
    psoContractId: null,
    createdAtSimSec: state.simTimeSec,
    // Relasi pertama belum punya jadwal lain yang harus didahulukan, jadi langsung bisa ditugasi
    prioritizeExistingGapeka:
      payload.prioritizeExistingGapeka &&
      state.tutorialStep !== 3 &&
      !(state.company.homeStationId && Object.keys(state.routes).length === 0),
    totalRevenue: 0,
    totalPassengers: 0,
  };
  const oneWayMin = estimateRouteOneWayMinutes(baseRoute, state.stations);
  // If created as an idle-duty route for a specific trainset, auto-fit the schedule to its idle window!
  const idleFit =
    payload.idleTrainId && state.tutorialStep !== 3
      ? computeIdleFitScheduleForTrain(
          state,
          payload.idleTrainId,
          payload.fromId,
          payload.toId,
          oneWayMin
        )
      : null;
  // During Step 3 onboarding, start with a sub-optimal Subuh draft (04:30, 1x PP, 15m tight turnaround)
  // so Step 4's GAPEKA Academy lets the player visually diagnose & tune it on the stringline chart!
  const defaultSched: RouteSchedule =
    state.tutorialStep === 3
      ? {
          firstDepartureMin: 270, // 04:30 WIB (Subuh, off-peak)
          returnDepartureMin: Math.min(1320, Math.round((270 + estimateOneWayMinutes(path.distanceKm) + 15) / 15) * 15),
          tripsPerDay: 1,
          headwayMin: Math.max(240, Math.round((estimateOneWayMinutes(path.distanceKm) * 2 + 60) / 15) * 15),
          configured: false,
        }
      : idleFit
        ? idleFit.schedule
        : createDefaultSchedule(path.distanceKm, oneWayMin, serviceType);
  const usesFollowMeSchedule =
    Boolean(state.company.homeStationId) &&
    !isCommuter &&
    !idleFit &&
    !baseRoute.prioritizeExistingGapeka;
  const route: Route = {
    ...baseRoute,
    ...(usesFollowMeSchedule ? { turnaroundMin: DEFAULT_TURNAROUND_MIN } : {}),
    schedule: usesFollowMeSchedule
      ? createFollowMeSchedule(state.simTimeSec, oneWayMin)
      : baseRoute.prioritizeExistingGapeka && !idleFit
        ? planGapekaYield(state, baseRoute, defaultSched).schedule
        : defaultSched,
  };
  return {
    ...state,
    routes: { ...state.routes, [id]: route },
    tutorialStep: state.tutorialStep === 3 ? 4 : state.tutorialStep,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Relasi Baru Dibuka: ${route.name}`,
      `${route.stationIds.join(' → ')} (${route.totalDistanceKm} km). Atur jadwal GAPEKA di tab Jadwal.`,
      'good'
    ),
  };
}

/**
 * Re-computes an existing route along the shortest valid non-looping path through an optional `viaId`
 * (supporting both point-to-point and circular round-trip routes), preserving schedule & stops and
 * cleanly remapping assigned trainsets.
 */
/**
 * Updates an existing route's traversed corridor stations (origin, destination, and/or ordered via waypoints)
 * plus optional stop selections, recalculating segments/distance/local fares and cleanly remapping assigned trainsets.
 */
export function updateRoutePathAction(
  state: GameState,
  routeId: string,
  payload: {
    fromId?: string;
    toId?: string;
    viaStationIds?: string[];
    stopStationIds?: string[];
  }
): GameState {
  const route = state.routes[routeId];
  if (!route || route.stationIds.length < 2) return state;
  const origId = payload.fromId ?? route.stationIds[0];
  const destId = payload.toId ?? route.stationIds[route.stationIds.length - 1];
  if (
    !state.stations[origId]?.unlocked ||
    !state.stations[destId]?.unlocked ||
    state.stations[origId]?.isJunctionNode ||
    state.stations[destId]?.isJunctionNode
  ) {
    return state;
  }

  const rawVias =
    payload.viaStationIds !== undefined
      ? payload.viaStationIds
      : route.viaStationIds ?? (route.viaStationId ? [route.viaStationId] : []);
  const cleanVias: string[] = [];
  for (const vid of rawVias) {
    if (!vid || !state.stations[vid]?.unlocked || state.stations[vid]?.isJunctionNode) continue;
    if (cleanVias.length === 0 && vid === origId) continue;
    if (cleanVias.length > 0 && cleanVias[cleanVias.length - 1] === vid) continue;
    cleanVias.push(vid);
  }
  while (cleanVias.length > 0 && cleanVias[cleanVias.length - 1] === destId) {
    cleanVias.pop();
  }
  if (origId === destId && cleanVias.length === 0) return state;

  const path = findPathThroughWaypoints(
    state,
    [origId, ...cleanVias, destId],
    route.serviceType
  );
  if (!path || path.segmentIds.length === 0) return state;
  if (isCommuterRoute(route) && !isRouteFullyElectrified(state, path.segmentIds)) return state;

  const routeServiceCat = toTrainServiceCategory(route.serviceType);
  const explicitStopSet = payload.stopStationIds ? new Set(payload.stopStationIds) : null;
  const oldStopSet = new Set(route.stopStationIds ?? []);
  const viaStopSet = new Set(cleanVias);
  const newStops: string[] = [];
  for (let i = 0; i < path.stationIds.length; i++) {
    const sid = path.stationIds[i];
    const isEnd = i === 0 || i === path.stationIds.length - 1;
    const st = state.stations[sid];
    if (!isEnd && (!st || st.isJunctionNode)) continue;
    if (!isEnd && !isCommuterRoute(route) && st?.krlOnly) continue;
    if (!isEnd && st && !canServiceStopAtStation(st, routeServiceCat)) continue;
    const shouldStop = isEnd
      ? true
      : explicitStopSet
        ? explicitStopSet.has(sid)
        : oldStopSet.has(sid) || viaStopSet.has(sid);
    if (shouldStop) {
      if (!isEnd && origId !== destId && newStops.includes(sid)) continue;
      newStops.push(sid);
    }
  }

  const defaultLocal = createDefaultLocalFares(state, path.segmentIds, route.id);
  const nextLocalFares: Record<string, RouteFares> = {};
  for (const sid of path.segmentIds) {
    nextLocalFares[sid] = route.localFares[sid] ?? defaultLocal[sid];
  }

  const draftUpdatedRoute: Route = {
    ...route,
    stationIds: path.stationIds,
    segmentIds: path.segmentIds,
    stopStationIds: newStops,
    totalDistanceKm: path.distanceKm,
    localFares: nextLocalFares,
    viaStationId: cleanVias[0],
    viaStationIds: cleanVias.length > 0 ? cleanVias : undefined,
  };

  // Preserve valid turnaround if edited corridor became longer
  const nextOneWayMin = estimateRouteOneWayMinutes(draftUpdatedRoute, state.stations, newStops);
  const minTurn = isCommuterRoute(route) ? 8 : 20;
  const curSched = route.schedule;
  const minRetMin = curSched.firstDepartureMin + nextOneWayMin + minTurn;
  const nextSched: RouteSchedule =
    curSched.returnDepartureMin < minRetMin
      ? {
          ...curSched,
          returnDepartureMin: Math.ceil(minRetMin / (isCommuterRoute(route) ? 5 : 15)) * (isCommuterRoute(route) ? 5 : 15),
          customTripBlocks: undefined,
        }
      : curSched;
  const updatedRoute: Route = {
    ...draftUpdatedRoute,
    schedule: nextSched,
    turnaroundMin: Math.max(
      minTurn,
      Math.min(360, nextSched.returnDepartureMin - (nextSched.firstDepartureMin + nextOneWayMin))
    ),
  };

  const nextTrainsets: GameState['trainsets'] = { ...state.trainsets };
  for (const [tId, ts] of Object.entries(state.trainsets)) {
    if (ts.routeId !== routeId) continue;
    const oldSegId = route.segmentIds[ts.currentSegmentIndex];
    const exactSegIdx = oldSegId ? path.segmentIds.indexOf(oldSegId) : -1;
    if (exactSegIdx >= 0) {
      nextTrainsets[tId] = {
        ...ts,
        currentSegmentIndex: exactSegIdx,
        segmentProgress: Math.max(0, Math.min(0.99, ts.segmentProgress)),
      };
      continue;
    }
    const foundPos = path.stationIds.indexOf(ts.lastStationId);
    const anchorPos =
      foundPos >= 0
        ? foundPos
        : ts.direction === 1
          ? 0
          : path.stationIds.length - 1;
    const safeSegIdx =
      ts.direction === 1
        ? Math.min(path.segmentIds.length - 1, anchorPos)
        : Math.max(0, anchorPos - 1);
    nextTrainsets[tId] = {
      ...ts,
      currentSegmentIndex: Math.max(0, Math.min(path.segmentIds.length - 1, safeSegIdx)),
      segmentProgress: 0,
      lastStationId: path.stationIds[anchorPos] ?? path.stationIds[0],
      stagingStationId: null,
      signalStopProgress: null,
      approachingPlatformTrack: null,
      departingPlatformTrack: null,
    };
  }

  return {
    ...state,
    routes: {
      ...state.routes,
      [routeId]: updatedRoute,
    },
    trainsets: nextTrainsets,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Lintasan ${route.name} Diperbarui`,
      `${state.stations[origId]?.code ?? origId} → ${state.stations[destId]?.code ?? destId}${cleanVias.length > 0 ? ` via ${cleanVias.map((id) => state.stations[id]?.code ?? id).join(' · ')}` : ''} (${path.distanceKm} km, ${path.stationIds.filter((sid) => !state.stations[sid]?.isJunctionNode).length} stasiun).`,
      'info'
    ),
  };
}

export function rerouteRouteViaAction(
  state: GameState,
  routeId: string,
  viaId?: string
): GameState {
  const route = state.routes[routeId];
  if (!route || route.stationIds.length < 2) return state;
  const origId = route.stationIds[0];
  const destId = route.stationIds[route.stationIds.length - 1];
  const cleanVia = viaId && viaId !== origId && viaId !== destId ? viaId : undefined;
  return updateRoutePathAction(state, routeId, {
    fromId: origId,
    toId: destId,
    viaStationIds: cleanVia ? [cleanVia] : [],
  });
}

export function updateRouteScheduleAction(
  state: GameState,
  routeId: string,
  schedule: RouteSchedule,
  stopStationIds?: string[]
): GameState {
  const route = state.routes[routeId];
  if (!route) return state;
  const rawNextStops = getRouteStopStationIds(route, stopStationIds);
  const routeServiceCat = toTrainServiceCategory(route.serviceType);
  const nextStops = rawNextStops.filter((sid, idx) => {
    if (idx === 0 || idx === rawNextStops.length - 1) return true;
    const st = state.stations[sid];
    if (!st) return false;
    return canServiceStopAtStation(st, routeServiceCat);
  });
  // Players are ALWAYS allowed to save a GAPEKA schedule even when overlapping existing services:
  // conflicting newly saved schedules yield to existing GAPEKA routes via live crossings (persilangan)
  // and station overtakes (penyusulan) rather than blocking schedule confirmation!
  const yieldCheck = planGapekaYield(state, route, schedule, nextStops);
  const yieldsToExisting =
    Boolean(route.prioritizeExistingGapeka) || yieldCheck.conflictingRoutes.length > 0;
  const oneWayMin = estimateRouteOneWayMinutes(route, state.stations, nextStops);
  const minTurn = isCommuterRoute(route) ? 6 : 15;
  const turnaroundMin = Math.max(
    minTurn,
    Math.min(360, schedule.returnDepartureMin - (schedule.firstDepartureMin + oneWayMin))
  );

  const isStep4Grad = state.tutorialStep === 4;
  const gapekaGrant = isStep4Grad ? 4_000_000_000 : 0; // +Rp 4 M hibah sertifikasi GAPEKA

  const { autoDefault: _autoDefault, ...savedSchedule } = schedule;
  const updatedRoute: Route = {
    ...route,
    stopStationIds: nextStops,
    turnaroundMin,
    prioritizeExistingGapeka: yieldsToExisting,
    schedule: { ...savedSchedule, configured: true },
  };
  const tempState: GameState = {
    ...state,
    routes: {
      ...state.routes,
      [routeId]: updatedRoute,
    },
  };

  // AUTO-REBALANCE EXISTING TRAINS ON THIS ROUTE ACROSS ALL AVAILABLE TIME SLOTS!
  // When frequency increases (e.g. 1x PP -> 3x PP), trainsets already assigned to this route
  // automatically spread across the newly available departure time slots to fulfill route capacity!
  const newSlots = getRouteDepartureTimeSlots(tempState, routeId);
  const assignedTrainsOnRoute = Object.values(state.trainsets).filter((t) => t.routeId === routeId);
  const nextTrainsets = { ...state.trainsets };
  let rebalancedCount = 0;

  if (assignedTrainsOnRoute.length > 0 && newSlots.length > 0) {
    // Spread trainsets across DISTINCT Ganjil–Genap trip pairs first (out_1, out_2, out_3...)
    // so two trainsets never collide on the same PP trip pair!
    const outboundSlots = newSlots.filter((s) => s.direction === 1);
    const returnSlots = newSlots.filter((s) => s.direction === -1);
    const orderedSlots: RouteDepartureTimeSlotOption[] = [...outboundSlots, ...returnSlots];

    // Kereta yang jam trip berjalannya tidak berubah tetap di tripnya. Tanpa ini, menambah
    // frekuensi membuat kereta menganggur sampai keberangkatan pertama keesokan hari.
    const minuteOfDay = (min: number) => ((min % 1440) + 1440) % 1440;
    const keptTripNos = new Set<number>();
    const keptTrainIds = new Set<string>();
    for (const tr of assignedTrainsOnRoute) {
      if (tr.pendingTransition || tr.scheduledDepartureMin === undefined) continue;
      const tripNo = tr.currentTripNo ?? 1;
      const own = newSlots.find((s) => s.tripNo === tripNo && s.direction === tr.direction);
      if (
        !own ||
        keptTripNos.has(tripNo) ||
        minuteOfDay(own.departureMin) !== minuteOfDay(tr.scheduledDepartureMin)
      ) {
        continue;
      }
      keptTripNos.add(tripNo);
      keptTrainIds.add(tr.id);
    }
    const openSlots = orderedSlots.filter((s) => !keptTripNos.has(s.tripNo));
    const slotPool = openSlots.length > 0 ? openSlots : orderedSlots;

    assignedTrainsOnRoute.filter((tr) => !keptTrainIds.has(tr.id)).forEach((tr, idx) => {
      const slot = slotPool[idx % slotPool.length];
      if (!slot) return;
      const alreadySame =
        tr.assignedSlotId === slot.slotId && tr.scheduledDepartureMin === slot.departureMin;
      if (!alreadySame) {
        rebalancedCount++;
        const isOnLine =
          tr.status === 'running' ||
          tr.status === 'waiting_signal' ||
          tr.status === 'boarding' ||
          tr.status === 'waiting_schedule' ||
          tr.status === 'turnaround';
        const needsStationReposition =
          tr.direction !== slot.direction || tr.lastStationId !== slot.originId;
        if (isOnLine && needsStationReposition) {
          // NEVER teleport an active train to the opposite end station!
          // Schedule it realistically to switch onto the new slot once it physically arrives at slot.originId!
          const originStName = state.stations[slot.originId]?.name ?? slot.originId;
          nextTrainsets[tr.id] = {
            ...tr,
            assignedSlotId: slot.slotId,
            pendingTransition: {
              kind: 'reassign',
              mode: 'auto',
              targetStationId: slot.originId,
              targetRouteId: routeId,
              targetDirection: slot.direction,
              targetTripNo: slot.tripNo,
              targetDepartureMin: slot.departureMin,
              targetSlotId: slot.slotId,
              summary: `Pindah ke slot ${slot.departureHHMM} (${slot.originCode}→${slot.destCode}) setelah tiba di ${originStName}`,
            },
          };
        } else {
          nextTrainsets[tr.id] = {
            ...tr,
            assignedSlotId: slot.slotId,
            currentTripNo: slot.tripNo,
            scheduledDepartureMin: slot.departureMin,
          };
        }
      }
    });
  }

  // Apply schedule-change refund policy if player modifies an already-configured active route carrying passengers
  const schedChanged =
    Boolean(route.schedule?.configured) &&
    (route.schedule.firstDepartureMin !== schedule.firstDepartureMin ||
      route.schedule.returnDepartureMin !== schedule.returnDepartureMin ||
      route.schedule.tripsPerDay !== schedule.tripsPerDay);
  const schedRefund = schedChanged
    ? computeRoutePolicyRefund(state, routeId, 'schedule_change')
    : { affectedPassengers: 0, refundCost: 0, repDelta: 0, refundPct: 100 };
  recordRouteCompensation(updatedRoute, schedRefund.refundCost);

  return {
    ...state,
    cash: state.cash + gapekaGrant - schedRefund.refundCost,
    reputation: Math.max(0, Math.min(100, Number((state.reputation + schedRefund.repDelta).toFixed(2)))),
    finance: {
      ...state.finance,
      todayCompensationCost: (state.finance.todayCompensationCost ?? 0) + schedRefund.refundCost,
    },
    tutorialStep: isStep4Grad ? 5 : state.tutorialStep,
    routes: {
      ...state.routes,
      [routeId]: updatedRoute,
    },
    trainsets: nextTrainsets,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      isStep4Grad ? `GAPEKA Tersertifikasi! Hibah +Rp 4 M Cair` : `Jadwal Disahkan: ${route.name}`,
      `Berhenti di ${nextStops.length}/${route.stationIds.length} stasiun • Berangkat ${formatMinutesWithDay(schedule.firstDepartureMin)}, kembali ${formatMinutesWithDay(schedule.returnDepartureMin)}, ${schedule.tripsPerDay}× PP/hari.${
        rebalancedCount > 0
          ? ` ${rebalancedCount} armada otomatis mengisi slot frekuensi terbaru.`
          : ''
      }${
        schedRefund.refundCost > 0
          ? ` Refund ubah jadwal (${schedRefund.refundPct}%): Rp ${(schedRefund.refundCost / 1_000_000).toFixed(1)} jt.`
          : ''
      }`,
      'good'
    ),
  };
}

/** Mencatat tarif lama dan hari perubahannya, supaya misi tarif bisa membandingkan sebelum dan sesudah */
function trackFareChange(state: GameState, route: Route, fares: RouteFares): Partial<Route> {
  const { economy, executive, luxury } = route.fares;
  if (economy === fares.economy && executive === fares.executive && luxury === fares.luxury) return {};
  return {
    fareBefore: route.fareBefore ?? { ...route.fares },
    fareChangedDay: getSimDay(state.simTimeSec),
  };
}

export function updateRouteFaresAction(
  state: GameState,
  routeId: string,
  fares: RouteFares
): GameState {
  const route = state.routes[routeId];
  if (!route) return state;
  // Scale local fares proportionally when corridor-wide base tariff changes
  const ecoRatio = route.fares.economy > 0 ? fares.economy / route.fares.economy : 1;
  const execRatio = route.fares.executive > 0 ? fares.executive / route.fares.executive : 1;
  const luxRatio = route.fares.luxury > 0 ? fares.luxury / route.fares.luxury : 1;
  const existingLocal = route.localFares ?? createDefaultLocalFares(state, route.segmentIds);
  const nextLocal: Record<string, RouteFares> = {};
  const roundTo5k = (v: number) => Math.max(10_000, Math.round(v / 5_000) * 5_000);
  for (const [segId, lf] of Object.entries(existingLocal)) {
    nextLocal[segId] = {
      economy: roundTo5k(lf.economy * ecoRatio),
      executive: roundTo5k(lf.executive * execRatio),
      luxury: roundTo5k(lf.luxury * luxRatio),
    };
  }
  return {
    ...state,
    routes: {
      ...state.routes,
      [routeId]: { ...route, ...trackFareChange(state, route, fares), fares: { ...fares }, localFares: nextLocal },
    },
  };
}

export function updateRouteLocalFareAction(
  state: GameState,
  routeId: string,
  segmentId: string,
  localFare: RouteFares
): GameState {
  const route = state.routes[routeId];
  if (!route) return state;
  const baseLocal = route.localFares ?? createDefaultLocalFares(state, route.segmentIds, routeId);
  return {
    ...state,
    routes: {
      ...state.routes,
      [routeId]: {
        ...route,
        localFares: {
          ...baseLocal,
          [segmentId]: { ...localFare },
        },
      },
    },
  };
}

/**
 * 1-click Market Calibration: aligns both corridor main fares and every segment's local fares
 * to the live station-demand & competition-calibrated equilibrium (Tarif Pasar).
 */
export function applyMarketFaresToRouteAction(
  state: GameState,
  routeId: string
): GameState {
  const route = state.routes[routeId];
  if (!route) return state;
  const marketFares = getMarketRecommendedFares(state, route.stationIds, {
    stopStationIds: route.stopStationIds,
    segmentIds: route.segmentIds,
    distanceKm: route.totalDistanceKm,
    routeId,
  });
  const marketLocal = createDefaultLocalFares(state, route.segmentIds, routeId);
  return {
    ...state,
    routes: {
      ...state.routes,
      [routeId]: {
        ...route,
        ...trackFareChange(state, route, marketFares),
        fares: { ...marketFares },
        localFares: marketLocal,
      },
    },
  };
}

export interface AssignSlotSelection {
  slotId?: string;
  direction: 1 | -1;
  tripNo: number;
  departureMin: number;
}

export function getTrainParkingPlan(state: GameState, train: Trainset, facility: MaintenanceFacility) {
  if (train.status === 'maintenance' || train.status === 'breakdown' || train.status === 'waiting_fuel') return null;
  const route = train.routeId ? state.routes[train.routeId] : null;
  const terminusId = route?.stationIds[train.direction === 1 ? route.stationIds.length - 1 : 0];
  const isAtTerminus = train.lastStationId === terminusId && train.stablingLocation !== 'on_track' &&
    (train.status === 'waiting_schedule' || train.status === 'turnaround');
  const afterStationId = train.status !== 'parked' && !isAtTerminus ? terminusId : undefined;
  const anchorId = afterStationId ?? train.lastStationId;

  if (facility === 'balai_yasa') {
    if (!hasUnlockedBalaiYasa(state)) return null;
    const workshop = resolveNearestUnlockedBalaiYasa(state, anchorId);
    return { facility, stationId: workshop.stationId, name: workshop.name, afterStationId };
  }

  const anchor = state.stations[anchorId];
  const depot = resolveEffectiveDepotStation(state.stations, anchor?.id ?? anchorId);
  return depot ? { facility, stationId: depot.id, name: `Depo ${depot.name}`, afterStationId } : null;
}

function parkTrainAtFacility(train: Trainset, parking: NonNullable<NonNullable<Trainset['pendingTransition']>['parking']>): Trainset {
  return {
    ...train,
    lastStationId: parking.stationId,
    stablingLocation: parking.facility,
    stagingStationId: null,
    routeId: null,
    assignedRouteIds: [],
    assignedSlotId: undefined,
    pinnedSlotIds: [],
    assignedPlatformTrack: null,
    claimedDepartureSimSec: undefined,
    scheduledDepartureMin: undefined,
    currentSpeedKmh: 0,
    targetSpeedKmh: 0,
    motionPhase: 'stopped',
    pendingTransition: null,
    status: 'parked',
    timerSimSec: 0,
    tripDepartureSimSec: undefined,
    passengersOnboard: { economy: 0, executive: 0, luxury: 0 },
    passengerManifest: [],
  };
}

function recordRouteCompensation(route: Route | null | undefined, cost: number) {
  if (!route || cost <= 0) return;
  route.todayCompensationCost = (route.todayCompensationCost ?? 0) + cost;
  route.totalCompensationCost = (route.totalCompensationCost ?? 0) + cost;
}

export function getRouteFinanceDay(route: Route, day: number): RouteFinanceDay {
  return {
    day,
    revenue: Math.round(route.todayRevenue ?? 0),
    cost: Math.round((route.todayFuelCost ?? 0) + (route.todayTrackAccessCost ?? 0) +
      (route.todayMaintenanceCost ?? 0) + (route.todayCompensationCost ?? 0)),
    trips: route.todayTrips ?? 0,
    delayMin: Math.round(route.todayDelayMin ?? 0),
    classes: closeClassDay(route.todayClasses),
  };
}

export function getTrainJourneyPlans(state: GameState, train: Trainset) {
  const current = train.routeId ? state.routes[train.routeId] : undefined;
  if (!current || train.pendingTransition ||
      !['running', 'boarding', 'waiting_signal', 'waiting_schedule', 'turnaround'].includes(train.status)) return [];
  const moving = train.status === 'running';
  const index = moving
    ? train.currentSegmentIndex + (train.direction === 1 ? 1 : 0)
    : current.stationIds.indexOf(train.lastStationId);
  if (index < 0) return [];
  const remaining = (train.direction === 1
    ? current.stationIds.slice(index)
    : current.stationIds.slice(0, index + 1).reverse()).filter((id) => state.stations[id]?.unlocked);
  if (!remaining.length) return [];

  const plans: TrainPendingTransition[] = [];
  const depot = getTrainParkingPlan(state, train, 'depot');
  if (depot) {
    plans.push({
      kind: 'reassign', mode: 'auto', journeyChange: 'depot',
      targetStationId: depot.afterStationId ?? train.lastStationId,
      parking: { facility: depot.facility, stationId: depot.stationId },
      summary: `Kembali ke ${depot.name}`,
    });
  }

  for (const route of Object.values(state.routes)) {
    if (!route.active || requiresInitialGapeka(route) || !route.segmentIds.length) continue;
    const forward = route.stationIds[0];
    const backward = route.stationIds.at(-1);
    const stationId = remaining.find((id) => {
      if (id !== forward && id !== backward) return false;
      return route.id !== current.id || (id === forward ? 1 : -1) !== train.direction;
    });
    if (!stationId) continue;
    plans.push({
      kind: 'reassign', mode: 'auto', journeyChange: 'divert',
      targetStationId: stationId, targetRouteId: route.id,
      targetDirection: stationId === forward ? 1 : -1,
      summary: route.id === current.id ? `Balik arah / ${route.name}` : `Alihkan ke ${route.name}`,
    });
  }

  const stopStationId = remaining.find(
    (id) =>
      findAvailablePlatformTrack(
        state.stations[id],
        state.trainsets,
        train.id,
        null,
        undefined,
        undefined,
        getTracksOffLimits(id, !isFreightTrainset(train))
      ) !== null
  );
  if (stopStationId) {
    plans.push({
      kind: 'reassign', mode: 'auto', journeyChange: 'blb',
      targetStationId: stopStationId,
      summary: 'Berhenti Luar Biasa',
    });
  }
  return plans;
}

export function quoteTrainJourneyCompensation(state: GameState, train: Trainset, stationId: string, preview = false) {
  const route = train.routeId ? state.routes[train.routeId] : undefined;
  const manifest = train.passengerManifest ?? [];
  const delivered = new Set([stationId]);
  if (preview && route) {
    const current = route.stationIds.indexOf(train.lastStationId);
    const target = route.stationIds.indexOf(stationId);
    if (current >= 0 && target >= 0) {
      for (const id of route.stationIds.slice(Math.min(current, target), Math.max(current, target) + 1)) {
        if (getRouteStopStationIds(route).includes(id)) delivered.add(id);
      }
    }
  }
  const terminus = route?.stationIds[train.direction === 1 ? route.stationIds.length - 1 : 0];
  const fallback = !manifest.length && terminus !== stationId ? train.passengersOnboard : undefined;
  const interrupted = manifest.filter((group) => !delivered.has(group.destId));
  const quote = computeMidTrackBlbCompensation(interrupted, getFinancialPolicy(state), fallback, route?.fares);
  if (train.delayCompTierPaid !== 3) return quote;

  const paidAt = train.delayRefundPaidAtSimSec ?? Infinity;
  const ticketRefund = interrupted
    .filter((group) => group.boardedAtSimSec > paidAt)
    .reduce((sum, group) => sum + group.count * group.paidPerPax, 0);
  return { ...quote, ticketRefund, totalCost: ticketRefund + quote.busCost };
}

function applyJourneyChangeAtStation(state: GameState, train: Trainset, plan: TrainPendingTransition) {
  const station = state.stations[plan.targetStationId];
  if (!station || train.lastStationId !== station.id) return null;
  const route = plan.targetRouteId ? state.routes[plan.targetRouteId] : undefined;
  const direction = plan.targetDirection ?? 1;
  if (plan.journeyChange === 'divert' && (!route?.active || requiresInitialGapeka(route) ||
      station.id !== route.stationIds[direction === 1 ? 0 : route.stationIds.length - 1])) return null;

  const compensation = quoteTrainJourneyCompensation(state, train, station.id).totalCost;
  const next = parkTrainAtFacility(train, plan.parking ?? { facility: 'depot', stationId: station.id });
  next.manualStopAtStation = plan.journeyChange === 'blb' || undefined;
  next.segmentProgress = 0;
  next.delayMin = 0;
  next.signalHoldReason = undefined;
  next.signalBlockedByTrain = undefined;
  next.signalBlockedSegId = undefined;
  next.connectionDecision = undefined;
  if (!plan.parking) next.stablingLocation = 'station_platform';
  if (plan.journeyChange === 'blb') {
    const blbPref = getPreferredPlatformOrder(
      getStationPlatformCount(station),
      isDoubleTrackStation(state, station.id),
      direction,
      false
    );
    const platform = findAvailablePlatformTrack(
      station,
      state.trainsets,
      train.id,
      null,
      undefined,
      blbPref,
      getTracksOffLimits(station.id, !isFreightTrainset(train))
    );
    if (platform === null) return null;
    next.assignedPlatformTrack = platform;
  }
  if (route) {
    const roster = route.id === train.routeId ? getTrainAssignedRouteIds(train) : [route.id];
    const picked = pickNextRosteredDeparture(
      { [route.id]: route }, { ...next, routeId: route.id, assignedRouteIds: roster, dispatchMode: 'auto_pool' },
      station.id, state.simTimeSec, state.trainsets, state.stations
    );
    if (!picked) return null;
    const { slot, slotId } = picked;
    Object.assign(next, {
      routeId: route.id,
      assignedRouteIds: roster,
      direction,
      currentSegmentIndex: direction === 1 ? 0 : route.segmentIds.length - 1,
      status: 'waiting_schedule',
      dispatchMode: 'auto_pool',
      timerSimSec: slot.waitSimSec,
      currentTripNo: slot.tripNo,
      scheduledDepartureMin: slot.departureMin,
      assignedSlotId: slotId,
      claimedDepartureSimSec: state.simTimeSec + slot.waitSimSec,
    } satisfies Partial<Trainset>);
  }
  return {
    train: next, compensation,
    title: `${plan.summary} / ${train.name}`,
    detail: `${station.name} / Kompensasi Rp ${compensation.toLocaleString('id-ID')}`,
  };
}

export function changeTrainJourneyAction(
  state: GameState,
  trainId: string,
  kind: JourneyChangeKind,
  targetStationId: string,
  targetRouteId?: string
): GameState {
  const train = state.trainsets[trainId];
  const plan = train && getTrainJourneyPlans(state, train).find((candidate) =>
    candidate.journeyChange === kind && candidate.targetStationId === targetStationId &&
    candidate.targetRouteId === targetRouteId
  );
  if (!plan) return state;
  if (train.status === 'running' || train.lastStationId !== plan.targetStationId) {
    return {
      ...state,
      trainsets: { ...state.trainsets, [trainId]: { ...train, pendingTransition: plan } },
    };
  }
  const result = applyJourneyChangeAtStation(state, train, plan);
  if (!result) return state;
  const route = train.routeId ? state.routes[train.routeId] : null;
  return {
    ...state,
    cash: state.cash - result.compensation,
    finance: {
      ...state.finance,
      todayCompensationCost: (state.finance.todayCompensationCost ?? 0) + result.compensation,
    },
    routes: route ? {
      ...state.routes,
      [route.id]: {
        ...route,
        todayCompensationCost: (route.todayCompensationCost ?? 0) + result.compensation,
        totalCompensationCost: (route.totalCompensationCost ?? 0) + result.compensation,
      },
    } : state.routes,
    trainsets: { ...state.trainsets, [trainId]: result.train },
    newsLog: addNews(state.newsLog, state.simTimeSec, result.title, result.detail, 'info'),
  };
}

export function parkTrainsetForMaintenanceAction(
  state: GameState,
  trainsetId: string,
  facility: MaintenanceFacility
): GameState {
  const train = state.trainsets[trainsetId];
  if (!train || train.pendingTransition) return state;
  const plan = getTrainParkingPlan(state, train, facility);
  if (!plan || (train.status === 'parked' && train.stablingLocation === facility && train.lastStationId === plan.stationId)) return state;

  const parking = { facility, stationId: plan.stationId };
  const nextTrain: Trainset = plan.afterStationId
    ? {
        ...train,
        pendingTransition: {
          kind: 'reassign',
          mode: 'auto',
          targetStationId: plan.afterStationId,
          targetRouteId: null,
          parking,
          summary: `Parkir di ${plan.name} setelah tiba di ${state.stations[plan.afterStationId]?.name ?? plan.afterStationId}.`,
        },
      }
    : parkTrainAtFacility(train, parking);
  return { ...state, trainsets: { ...state.trainsets, [trainsetId]: nextTrain } };
}

export function assignTrainsetToRouteAction(
  state: GameState,
  trainsetId: string,
  routeId: string | null,
  startEndOrSlot?: 'origin' | 'terminus' | AssignSlotSelection,
  transitionMode: 'auto' | 'manual' = 'auto',
  manualStopStationId?: string,
  /** Sandbox/test-only override: depart right away instead of waiting at platform for the GAPEKA slot */
  dispatchImmediately = false
): GameState {
  const ts = state.trainsets[trainsetId];
  if (!ts || ts.pendingTransition?.journeyChange) return state;

  const isActiveOnLine =
    ts.routeId !== null &&
    (ts.status === 'running' ||
      ts.status === 'boarding' ||
      ts.status === 'waiting_signal' ||
      ts.status === 'waiting_schedule' ||
      ts.status === 'turnaround');
  const currentRoute = ts.routeId ? state.routes[ts.routeId] : null;

  if (!routeId) {
    if (isActiveOnLine && currentRoute && (transitionMode === 'auto' || Boolean(manualStopStationId))) {
      const endStId =
        ts.direction === 1
          ? currentRoute.stationIds[currentRoute.stationIds.length - 1]
          : currentRoute.stationIds[0];
      const stopStId =
        transitionMode === 'manual' && manualStopStationId && currentRoute.stationIds.includes(manualStopStationId)
          ? manualStopStationId
          : endStId;
      const stopStName = state.stations[stopStId]?.name ?? stopStId;
      return {
        ...state,
        trainsets: {
          ...state.trainsets,
          [trainsetId]: {
            ...ts,
            pendingTransition: {
              kind: 'reassign',
              mode: transitionMode,
              targetStationId: stopStId,
              targetRouteId: null,
              summary: `Parkir Depo (${transitionMode === 'auto' ? 'otomatis' : 'manual'}) setelah tiba di ${stopStName}`,
            },
          },
        },
      };
    }
    return {
      ...state,
      trainsets: {
        ...state.trainsets,
        [trainsetId]: {
          ...ts,
          routeId: null,
          assignedRouteIds: [],
          assignedSlotId: undefined,
          pendingTransition: null,
          status: 'parked',
          timerSimSec: 0,
          tripDepartureSimSec: undefined,
        },
      },
    };
  }

  let route = state.routes[routeId];
  if (!route || requiresInitialGapeka(route)) return state;

  // Enforce strict Passenger vs Freight & KRL EMU <-> LAA 1500V DC compatibility!
  const trainFreight = isFreightTrainset(ts);
  const routeFreight = isFreightRoute(route);
  if (trainFreight !== routeFreight) return state;
  const isEmu = isElectricEmuTrain(ts);
  const isCommuter = isCommuterRoute(route);
  if (isEmu && !isRouteFullyElectrified(state, route.segmentIds)) {
    return state;
  }
  if (!isEmu && isCommuter) {
    return state;
  }
  if (routeFreight && route.commodityId) {
    const compat = getCompatibleCargoTonsForCommodity(ts.carriageSpecIds, route.commodityId);
    if (compat.compatibleWagons <= 0) return state;
    const minSidingLen = getMinFreightSidingLengthM(state, route.stationIds);
    const consistLen = computeConsistMetrics(
      ts.locoSpecId,
      ts.carriageSpecIds,
      minSidingLen,
      ts.carriageConfigs,
      ts.secondaryLocoSpecId
    ).totalLengthM;
    if (consistLen > minSidingLen) return state;
  }

  // Kereta pertama di jadwal bawaan: geser jamnya supaya berangkat sebentar lagi
  const hasOtherTrains = Object.values(state.trainsets).some(
    (t) => t.id !== trainsetId && getTrainAssignedRouteIds(t).includes(routeId)
  );
  if (route.schedule?.autoDefault && !isActiveOnLine && !hasOtherTrains) {
    const startsFromTerminus =
      startEndOrSlot === 'terminus' ||
      (typeof startEndOrSlot === 'object' && startEndOrSlot?.direction === -1);
    route = {
      ...route,
      schedule: createFollowMeSchedule(
        state.simTimeSec,
        estimateRouteOneWayMinutes(route, state.stations),
        startsFromTerminus
      ),
    };
    state = { ...state, routes: { ...state.routes, [routeId]: route } };
    startEndOrSlot = startsFromTerminus ? 'terminus' : 'origin';
  }

  let nextTutorial = state.tutorialStep;
  if (state.tutorialStep === 6) nextTutorial = 7;
  else if (state.tutorialStep === 10) nextTutorial = 'done';

  // Resolve target departure slot (explicit slot object, legacy 'origin'/'terminus', or auto-pick first available slot!)
  const slots = getRouteDepartureTimeSlots(state, routeId, trainsetId);
  let chosenDir: 1 | -1 = 1;
  let chosenTripNo = 1;
  let chosenDepMin = route.schedule?.firstDepartureMin ?? 360;
  let chosenSlotId: string | undefined;

  if (typeof startEndOrSlot === 'object' && startEndOrSlot !== null) {
    chosenDir = startEndOrSlot.direction;
    chosenTripNo = startEndOrSlot.tripNo;
    chosenDepMin = startEndOrSlot.departureMin;
    chosenSlotId = startEndOrSlot.slotId ?? `${chosenDir === 1 ? 'out' : 'ret'}_${chosenTripNo}`;
  } else if (startEndOrSlot === 'terminus') {
    const firstRet = slots.find((s) => s.direction === -1 && s.isAvailable) ?? slots.find((s) => s.direction === -1);
    chosenDir = -1;
    chosenTripNo = firstRet?.tripNo ?? 1;
    chosenDepMin = firstRet?.departureMin ?? route.schedule?.returnDepartureMin ?? 540;
    chosenSlotId = firstRet?.slotId ?? 'ret_1';
  } else if (startEndOrSlot === 'origin') {
    const firstOut = slots.find((s) => s.direction === 1 && s.isAvailable) ?? slots.find((s) => s.direction === 1);
    chosenDir = 1;
    chosenTripNo = firstOut?.tripNo ?? 1;
    chosenDepMin = firstOut?.departureMin ?? route.schedule?.firstDepartureMin ?? 360;
    chosenSlotId = firstOut?.slotId ?? 'out_1';
  } else {
    // Smart Anti-Bunching Slot Picker: balance outbound/return directions and maximize time separation
    // across existing trainsets on this route so multiple trainsets never bunch up in a convoy!
    const existingOnRoute = Object.values(state.trainsets).filter(
      (t) =>
        t.id !== trainsetId &&
        getTrainAssignedRouteIds(t).includes(routeId) &&
        t.status !== 'parked' &&
        t.status !== 'maintenance' &&
        t.status !== 'breakdown'
    );
    const outCount = existingOnRoute.filter((t) => t.direction === 1).length;
    const retCount = existingOnRoute.filter((t) => t.direction === -1).length;
    const preferredDir: 1 | -1 = outCount <= retCount ? 1 : -1;

    const existingDepMins = existingOnRoute.map((t) => {
      const m = t.scheduledDepartureMin ?? route.schedule?.firstDepartureMin ?? 360;
      return ((m % 1440) + 1440) % 1440;
    });
    const circularDist = (a: number, b: number) => {
      const d = Math.abs((((a - b) % 1440) + 1440) % 1440);
      return Math.min(d, 1440 - d);
    };
    const minDistToExisting = (depMin: number) => {
      if (existingDepMins.length === 0) return 1440;
      const mod = ((depMin % 1440) + 1440) % 1440;
      return Math.min(...existingDepMins.map((em) => circularDist(mod, em)));
    };

    const avail = slots.filter((s) => s.isAvailable);
    const basePool = avail.length > 0 ? avail : slots;
    const dirPool = basePool.filter((s) => s.direction === preferredDir);
    const candidatePool = dirPool.length > 0 ? dirPool : basePool;

    const autoSlot =
      existingDepMins.length === 0
        ? candidatePool[0]
        : [...candidatePool].sort((a, b) => {
            const distDiff = minDistToExisting(b.departureMin) - minDistToExisting(a.departureMin);
            if (distDiff !== 0) return distDiff;
            return (a.departureMin % 1440) - (b.departureMin % 1440);
          })[0];

    if (autoSlot) {
      chosenDir = autoSlot.direction;
      chosenTripNo = autoSlot.tripNo;
      chosenDepMin = autoSlot.departureMin;
      chosenSlotId = autoSlot.slotId;
    }
  }

  const startSegIdx = chosenDir === 1 ? 0 : Math.max(0, route.segmentIds.length - 1);
  const startStationId =
    chosenDir === 1 ? route.stationIds[0] : route.stationIds[route.stationIds.length - 1];

  // REALISTIC SCHEDULED TRANSITION (NEVER teleports a moving train to another station!):
  // - Auto mode: if startStationId is on the train's current route, targetStationId = startStationId so
  //   the train physically runs until arriving at the new schedule's departure station, stops there, and begins the new schedule!
  //   If startStationId is not on currentRoute, it finishes its current leg to its terminus first.
  // - Manual mode with manualStopStationId: stops at the player's chosen station on currentRoute to execute the transition.
  const shouldQueueSchedule =
    isActiveOnLine &&
    currentRoute !== null &&
    (transitionMode === 'auto' || Boolean(manualStopStationId));

  if (shouldQueueSchedule && currentRoute) {
    const endStId =
      ts.direction === 1
        ? currentRoute.stationIds[currentRoute.stationIds.length - 1]
        : currentRoute.stationIds[0];
    const targetStationId =
      transitionMode === 'manual' && manualStopStationId && currentRoute.stationIds.includes(manualStopStationId)
        ? manualStopStationId
        : currentRoute.stationIds.includes(startStationId)
          ? startStationId
          : endStId;
    const targetStName = state.stations[targetStationId]?.name ?? targetStationId;

    return {
      ...state,
      tutorialStep: nextTutorial,
      trainsets: {
        ...state.trainsets,
        [trainsetId]: {
          ...ts,
          pendingTransition: {
            kind: 'reassign',
            mode: transitionMode,
            targetStationId,
            targetRouteId: routeId,
            targetDirection: chosenDir,
            targetTripNo: chosenTripNo,
            targetDepartureMin: chosenDepMin,
            targetSlotId: chosenSlotId,
            summary: `Pindah ke ${route.name} (${formatMinutesHHMM(chosenDepMin)} WIB) setelah tiba di ${targetStName}`,
          },
        },
      },
      newsLog: addNews(
        state.newsLog,
        state.simTimeSec,
        `Pindah Jadwal Terjadwal: ${ts.name}`,
        `Kereta akan menyelesaikan perjalanan hingga tiba di ${targetStName}, lalu beralih menjadi keberangkatan ${route.name} pukul ${formatMinutesHHMM(chosenDepMin)} WIB.`,
        'info'
      ),
    };
  }

  // STRICT GAPEKA SCHEDULE ADHERENCE:
  // Always wait at the departure station platform until the exact scheduled departure minute!
  // Never auto-depart off-schedule when the current clock doesn't match the chosen GAPEKA slot.
  const simMinNow = (((state.simTimeSec / 60) % 1440) + 1440) % 1440;
  let waitMinToSlot = (((chosenDepMin % 1440) + 1440) % 1440) - simMinNow;
  if (waitMinToSlot < -2) waitMinToSlot += 1440;
  const shouldWaitForSlot = !dispatchImmediately && waitMinToSlot > 2;

  const existingRoster = getTrainAssignedRouteIds(ts).filter((rid) => Boolean(state.routes[rid]));
  const nextAssignedRouteIds = existingRoster.includes(routeId) ? existingRoster : [routeId];
  const nextTimerSec = shouldWaitForSlot ? Math.round(waitMinToSlot * 60) : 12;
  const startSt = state.stations[startStationId];
  const tsIsKrl = isElectricEmuTrain(ts);
  const startsInDepot =
    shouldWaitForSlot &&
    Boolean(startSt && (tsIsKrl || stationSupportsDepotStabling(startSt, false) || stationUsesRemoteDepot(startSt.id))) &&
    nextTimerSec > SHORT_LAYOVER_NO_SHUNT_SEC;
  const effStartDepot =
    startsInDepot && startSt ? resolveEffectiveDepotStation(state.stations, startSt.id, tsIsKrl) : null;
  const startNextStationId =
    chosenDir === 1 ? route.stationIds[1] : route.stationIds[route.stationIds.length - 2];
  const startPol =
    !startsInDepot && startSt
      ? resolveStationPlatformPolicy(
          state,
          startSt,
          ts,
          route,
          chosenDir,
          route.segmentIds[startSegIdx],
          true,
          true,
          true,
          startNextStationId
        )
      : null;
  let initialTrack: number | null = null;
  let initialStagingStationId: string | null = null;
  if (!startsInDepot && startSt && startPol) {
    const originFree = allocateSmartStationPlatformTrack(
      state,
      state.trainsets,
      startSt,
      ts,
      route,
      chosenDir,
      route.segmentIds[startSegIdx],
      true,
      true,
      true,
      undefined,
      null,
      startNextStationId,
      false
    );
    if (originFree !== null) {
      initialTrack = originFree;
    } else if (shouldWaitForSlot && nextTimerSec > DEPOT_TO_STATION_LEAD_SEC) {
      const nearby = findNearbyStagingStationPlatform(state, state.trainsets, startSt.id, ts, route);
      if (nearby) {
        initialTrack = nearby.track;
        initialStagingStationId = nearby.station.id;
      } else {
        initialTrack = startPol.preferredOrder[0] ?? 1;
      }
    } else {
      initialTrack = startPol.preferredOrder[0] ?? 1;
    }
  }

  return {
    ...state,
    tutorialStep: nextTutorial,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: {
        ...ts,
        routeId,
        assignedRouteIds: nextAssignedRouteIds,
        assignedSlotId: chosenSlotId,
        claimedDepartureSimSec: state.simTimeSec + nextTimerSec,
        pendingTransition: null,
        activeShuntRun: null,
        direction: chosenDir,
        currentSegmentIndex: startSegIdx,
        segmentProgress: shouldWaitForSlot ? 0 : 0.04,
        lastStationId: startStationId,
        status: shouldWaitForSlot ? 'waiting_schedule' : 'boarding',
        timerSimSec: nextTimerSec,
        scheduledDepartureMin: chosenDepMin,
        tripDepartureSimSec: undefined,
        currentTripNo: chosenTripNo,
        delayMin: 0,
        manualStopAtStation: undefined,
        stablingLocation: startsInDepot ? 'depot' : 'station_platform',
        stablingDepotStationId:
          startsInDepot && effStartDepot && effStartDepot.id !== startStationId
            ? effStartDepot.id
            : null,
        stagingStationId: initialStagingStationId,
        assignedPlatformTrack: initialTrack,
      },
    },
  };
}

/** Switches a trainset between 'auto_pool' (best-effort non-conflicting) and 'pinned_slot' (selected slots) */
export function setTrainsetDispatchModeAction(
  state: GameState,
  trainsetId: string,
  dispatchMode: TrainDispatchMode,
  pinnedSlotIds?: string[]
): GameState {
  const ts = state.trainsets[trainsetId];
  if (!ts) return state;
  const cleanedPinned =
    dispatchMode === 'pinned_slot'
      ? expandSlotIdsWithPairs((pinnedSlotIds ?? ts.pinnedSlotIds ?? []).filter(Boolean))
      : [];
  return {
    ...state,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: {
        ...ts,
        dispatchMode,
        pinnedSlotIds: cleanedPinned,
      },
    },
  };
}

/** Immediately executes a queued pending transition (manual override) */
export function executePendingTransitionNowAction(
  state: GameState,
  trainsetId: string
): GameState {
  const ts = state.trainsets[trainsetId];
  const pt = ts?.pendingTransition;
  if (!ts || !pt) return state;

  if (pt.kind === 'maintenance') {
    return sendToMaintenanceAction(state, trainsetId, 'manual', undefined, pt.maintenanceKind);
  }
  if (pt.parking || pt.journeyChange) return state;
  return assignTrainsetToRouteAction(
    state,
    trainsetId,
    pt.targetRouteId ?? null,
    pt.targetRouteId
      ? {
          slotId: pt.targetSlotId,
          direction: pt.targetDirection ?? 1,
          tripNo: pt.targetTripNo ?? 1,
          departureMin: pt.targetDepartureMin ?? 360,
        }
      : undefined,
    'manual'
  );
}

/** Cancels a queued scheduled reassignment or maintenance */
export function cancelPendingTransitionAction(
  state: GameState,
  trainsetId: string
): GameState {
  const ts = state.trainsets[trainsetId];
  if (!ts || !ts.pendingTransition) return state;
  return {
    ...state,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: { ...ts, pendingTransition: null },
    },
  };
}

/**
 * Resets conflicting/unconfigured route schedules to clean conflict-free default GAPEKA presets
 * and resynchronizes every active trainset's physical position, departure slot, and waiting timer
 * to match the exact live simulation clock (simTimeSec) with zero slot overlap.
 */
export function resyncFleetToGapekaScheduleAction(
  state: GameState,
  onlyRouteId?: string
): GameState {
  const nextRoutes: Record<string, Route> = { ...state.routes };
  const usedStartMinutesBySeg = new Map<string, Set<number>>();
  let fixedRoutesCount = 0;

  // Step 1: Ensure target route(s) have clean, conflict-free GAPEKA timetables with enough slots for assigned fleet!
  const routeList = onlyRouteId
    ? state.routes[onlyRouteId]
      ? [state.routes[onlyRouteId]]
      : []
    : Object.values(state.routes);
  for (const r of routeList) {
    if (requiresInitialGapeka(r)) continue;
    const oneWayMin = estimateRouteOneWayMinutes(r, state.stations);
    const activeCountOnRoute = Object.values(state.trainsets).filter(
      (t) =>
        getTrainAssignedRouteIds(t).includes(r.id) &&
        t.status !== 'parked' &&
        t.status !== 'maintenance' &&
        t.status !== 'breakdown'
    ).length;
    const audit = evaluateRouteGapeka(
      { ...state, routes: nextRoutes },
      r
    );
    const isComm = isCommuterRoute(r);
    const maxRouteTrips = isComm ? MAX_COMMUTER_TRIPS_PER_DAY : MAX_INTERCITY_TRIPS_PER_DAY;
    const minTripsForFleet = Math.min(maxRouteTrips, Math.max(1, Math.ceil(activeCountOnRoute / 2)));
    const needsReset =
      !r.schedule?.configured ||
      audit.hasTurnaroundViolation ||
      audit.hasHeadwayOverlap ||
      audit.hasCyclicCollision ||
      (activeCountOnRoute >= 2 && (r.schedule?.tripsPerDay ?? 1) < minTripsForFleet);

    let sched: RouteSchedule = { ...r.schedule };
    if (needsReset && !r.prioritizeExistingGapeka) {
      const preset = getRecommendedGapekaPreset(
        r.totalDistanceKm,
        isComm ? 'commuter_dense' : 'balanced',
        oneWayMin
      );
      const targetTrips = Math.min(maxRouteTrips, Math.max(preset.tripsPerDay, minTripsForFleet));
      let candidateFirst = r.schedule?.configured ? r.schedule.firstDepartureMin : preset.firstDepartureMin;
      // Stagger departure by +20 min increments if another route already starts on a shared segment at the same minute
      for (let shift = 0; shift < 8; shift++) {
        const testMin = (candidateFirst + shift * 20) % 1440;
        const collides = r.segmentIds.some((sid) => usedStartMinutesBySeg.get(sid)?.has(testMin));
        if (!collides) {
          candidateFirst = testMin;
          break;
        }
      }
      const safeTurnaround = isComm
        ? 8
        : Math.max(25, Math.min(45, Math.round(oneWayMin * 0.22)));
      const hwBounds = getHeadwayBoundsForTrips(targetTrips, r.serviceType);
      const stepMin = isComm ? 5 : 15;
      const spreadHeadway = Math.max(
        isComm ? hwBounds.min : 60,
        Math.min(hwBounds.max, Math.floor(1440 / Math.max(1, targetTrips) / stepMin) * stepMin)
      );
      sched = {
        ...preset,
        firstDepartureMin: candidateFirst,
        returnDepartureMin: candidateFirst + oneWayMin + safeTurnaround,
        tripsPerDay: targetTrips,
        headwayMin: targetTrips > 1 ? spreadHeadway : preset.headwayMin,
        configured: true,
        customTripBlocks: undefined,
        extraIdleSlots: undefined,
      };
      fixedRoutesCount++;
    }

    for (const sid of r.segmentIds) {
      if (!usedStartMinutesBySeg.has(sid)) usedStartMinutesBySeg.set(sid, new Set());
      usedStartMinutesBySeg.get(sid)!.add(sched.firstDepartureMin % 1440);
    }

    const turnaroundMin = Math.max(
      20,
      Math.min(360, sched.returnDepartureMin - (sched.firstDepartureMin + oneWayMin))
    );
    nextRoutes[r.id] = {
      ...r,
      schedule: { ...sched, configured: true },
      turnaroundMin,
    };
  }

  const syncedState: GameState = {
    ...state,
    routes: nextRoutes,
  };

  // Helper to place a trainset at exact proportional distance along route for elapsedMin/oneWayMin
  const placeEnRoute = (
    route: Route,
    direction: 1 | -1,
    frac: number
  ): { segIdx: number; segProg: number; lastStId: string } => {
    const totalKm = Math.max(1, route.totalDistanceKm);
    const targetKm = Math.max(0.01, Math.min(0.98, frac)) * totalKm;
    const segCount = route.segmentIds.length;
    if (segCount === 0) {
      return { segIdx: 0, segProg: 0, lastStId: route.stationIds[0] ?? '' };
    }
    let acc = 0;
    if (direction === 1) {
      for (let i = 0; i < segCount; i++) {
        const len = Math.max(1, state.segments[route.segmentIds[i]]?.distanceKm ?? 20);
        if (acc + len >= targetKm || i === segCount - 1) {
          const prog = Math.max(0.02, Math.min(0.96, (targetKm - acc) / len));
          return { segIdx: i, segProg: prog, lastStId: route.stationIds[i] };
        }
        acc += len;
      }
    } else {
      for (let i = segCount - 1; i >= 0; i--) {
        const len = Math.max(1, state.segments[route.segmentIds[i]]?.distanceKm ?? 20);
        if (acc + len >= targetKm || i === 0) {
          const prog = Math.max(0.02, Math.min(0.96, (targetKm - acc) / len));
          return { segIdx: i, segProg: prog, lastStId: route.stationIds[i + 1] };
        }
        acc += len;
      }
    }
    return {
      segIdx: direction === 1 ? 0 : segCount - 1,
      segProg: 0.05,
      lastStId: direction === 1 ? route.stationIds[0] : route.stationIds[route.stationIds.length - 1],
    };
  };

  // Step 2: Assign every active trainset a maximally separated, alternating-direction GAPEKA slot & sync position!
  const nextTrainsets: Record<string, Trainset> = { ...state.trainsets };
  const nowMin = (((state.simTimeSec / 60) % 1440) + 1440) % 1440;
  let syncedTrainsCount = 0;

  const targetRoutes = onlyRouteId
    ? nextRoutes[onlyRouteId]
      ? [nextRoutes[onlyRouteId]]
      : []
    : Object.values(nextRoutes);

  const circularGapMin = (a: number, b: number) => {
    const d = Math.abs((((a - b) % 1440) + 1440) % 1440);
    return Math.min(d, 1440 - d);
  };

  for (const route of targetRoutes) {
    const activeTrains = Object.values(state.trainsets)
      .filter(
        (t) =>
          t.routeId === route.id &&
          t.status !== 'parked' &&
          t.status !== 'maintenance' &&
          t.status !== 'breakdown'
      )
      .sort((a, b) => a.id.localeCompare(b.id));
    if (activeTrains.length === 0) continue;

    const oneWayMin = estimateRouteOneWayMinutes(route, state.stations);
    const allSlots = getRouteDepartureTimeSlots(syncedState, route.id);
    if (allSlots.length === 0) continue;

    // Greedy farthest-point alternating-direction slot assignment so N trains spread evenly across 24h!
    const claimedSlotIds = new Set<string>();
    const chosenDeps: number[] = [];
    const assignedSlotByTrain = new Map<string, RouteDepartureTimeSlotOption>();

    activeTrains.forEach((tr, idx) => {
      const desiredDir: 1 | -1 = idx % 2 === 0 ? 1 : -1;
      const unclaimed = allSlots.filter((s) => !claimedSlotIds.has(s.slotId));
      const basePool = unclaimed.length > 0 ? unclaimed : allSlots;
      const dirPool = basePool.filter((s) => s.direction === desiredDir);
      const pool = dirPool.length > 0 ? dirPool : basePool;

      const picked =
        chosenDeps.length === 0
          ? pool[0]
          : [...pool].sort((a, b) => {
              const distA = Math.min(...chosenDeps.map((d) => circularGapMin(a.departureMin, d)));
              const distB = Math.min(...chosenDeps.map((d) => circularGapMin(b.departureMin, d)));
              if (distB !== distA) return distB - distA;
              return (a.departureMin % 1440) - (b.departureMin % 1440);
            })[0];

      assignedSlotByTrain.set(tr.id, picked);
      claimedSlotIds.add(picked.slotId);
      chosenDeps.push(picked.departureMin);
    });

    for (const tr of activeTrains) {
      const slot = assignedSlotByTrain.get(tr.id)!;
      const elapsedPrimary = ((nowMin - (slot.departureMin % 1440)) + 1440) % 1440;

      // Check paired opposite leg of the same tripNo (only if no other train owns it)
      const oppSlotId = `${slot.direction === 1 ? 'ret' : 'out'}_${slot.tripNo}`;
      const oppSlot = !claimedSlotIds.has(oppSlotId)
        ? allSlots.find((s) => s.slotId === oppSlotId)
        : undefined;
      const elapsedOpp = oppSlot
        ? ((nowMin - (oppSlot.departureMin % 1440)) + 1440) % 1440
        : Infinity;

      if (elapsedPrimary > 0 && elapsedPrimary < oneWayMin) {
        const pos = placeEnRoute(route, slot.direction, elapsedPrimary / oneWayMin);
        nextTrainsets[tr.id] = {
          ...tr,
          direction: slot.direction,
          currentSegmentIndex: pos.segIdx,
          segmentProgress: pos.segProg,
          lastStationId: pos.lastStId,
          stagingStationId: null,
          status: 'running',
          timerSimSec: 0,
          delayMin: 0,
          pendingTransition: null,
          signalHoldReason: undefined,
          signalBlockedByTrain: undefined,
          signalBlockedSegId: undefined,
          assignedSlotId: slot.slotId,
          currentTripNo: slot.tripNo,
          scheduledDepartureMin: slot.departureMin,
          tripDepartureSimSec: state.simTimeSec - elapsedPrimary * 60,
          claimedDepartureSimSec: state.simTimeSec - elapsedPrimary * 60,
        };
      } else if (oppSlot && elapsedOpp > 0 && elapsedOpp < oneWayMin) {
        const pos = placeEnRoute(route, oppSlot.direction, elapsedOpp / oneWayMin);
        nextTrainsets[tr.id] = {
          ...tr,
          direction: oppSlot.direction,
          currentSegmentIndex: pos.segIdx,
          segmentProgress: pos.segProg,
          lastStationId: pos.lastStId,
          stagingStationId: null,
          status: 'running',
          timerSimSec: 0,
          delayMin: 0,
          pendingTransition: null,
          signalHoldReason: undefined,
          signalBlockedByTrain: undefined,
          signalBlockedSegId: undefined,
          assignedSlotId: oppSlot.slotId,
          currentTripNo: oppSlot.tripNo,
          scheduledDepartureMin: oppSlot.departureMin,
          tripDepartureSimSec: state.simTimeSec - elapsedOpp * 60,
          claimedDepartureSimSec: state.simTimeSec - elapsedOpp * 60,
        };
      } else {
        // Choose whichever unclaimed leg (primary slot or paired oppSlot) departs SOONEST from nowMin!
        let nextSlot = slot;
        let waitMin = (((slot.departureMin % 1440) + 1440) % 1440) - nowMin;
        if (waitMin < 0) waitMin += 1440;
        if (oppSlot) {
          let oppWait = (((oppSlot.departureMin % 1440) + 1440) % 1440) - nowMin;
          if (oppWait < 0) oppWait += 1440;
          if (oppWait < waitMin) {
            nextSlot = oppSlot;
            waitMin = oppWait;
          }
        }
        const startSegIdx =
          nextSlot.direction === 1 ? 0 : Math.max(0, route.segmentIds.length - 1);
        const waitSec = Math.max(12, Math.round(waitMin * 60));
        const syncOrigSt = state.stations[nextSlot.originId];
        const syncIsKrl = isElectricEmuTrain(tr);
        const syncInDepot =
          waitMin > 2 &&
          waitSec > SHORT_LAYOVER_NO_SHUNT_SEC &&
          Boolean(
            syncOrigSt &&
              (syncIsKrl ||
                stationSupportsDepotStabling(syncOrigSt, false) ||
                stationUsesRemoteDepot(syncOrigSt.id))
          );
        const syncDepot =
          syncInDepot && syncOrigSt
            ? resolveEffectiveDepotStation(state.stations, syncOrigSt.id, syncIsKrl)
            : null;
        const syncNextStId =
          nextSlot.direction === 1
            ? route.stationIds[1]
            : route.stationIds[route.stationIds.length - 2];
        let syncAssignedTrack: number | null = null;
        let syncStagingStationId: string | null = null;
        if (!syncInDepot && syncOrigSt) {
          const origFree = allocateSmartStationPlatformTrack(
            syncedState,
            nextTrainsets,
            syncOrigSt,
            tr,
            route,
            nextSlot.direction,
            route.segmentIds[startSegIdx],
            true,
            true,
            true,
            undefined,
            null,
            syncNextStId,
            false
          );
          if (origFree !== null) {
            syncAssignedTrack = origFree;
          } else if (waitMin > 2 && waitSec > DEPOT_TO_STATION_LEAD_SEC) {
            const nearby = findNearbyStagingStationPlatform(
              syncedState,
              nextTrainsets,
              syncOrigSt.id,
              tr,
              route
            );
            if (nearby) {
              syncAssignedTrack = nearby.track;
              syncStagingStationId = nearby.station.id;
            } else {
              syncAssignedTrack = 1;
            }
          } else {
            syncAssignedTrack = 1;
          }
        }
        nextTrainsets[tr.id] = {
          ...tr,
          direction: nextSlot.direction,
          currentSegmentIndex: startSegIdx,
          segmentProgress: 0,
          lastStationId: nextSlot.originId,
          stablingLocation: syncInDepot ? 'depot' : 'station_platform',
          stablingDepotStationId: syncDepot && syncDepot.id !== nextSlot.originId ? syncDepot.id : null,
          stagingStationId: syncStagingStationId,
          assignedPlatformTrack: syncAssignedTrack,
          approachingPlatformTrack: null,
          departingPlatformTrack: null,
          status: waitMin <= 2 ? 'boarding' : 'waiting_schedule',
          timerSimSec: waitSec,
          delayMin: 0,
          pendingTransition: null,
          signalHoldReason: undefined,
          signalBlockedByTrain: undefined,
          signalBlockedSegId: undefined,
          assignedSlotId: nextSlot.slotId,
          currentTripNo: nextSlot.tripNo,
          scheduledDepartureMin: nextSlot.departureMin,
          tripDepartureSimSec: undefined,
          claimedDepartureSimSec: state.simTimeSec + waitSec,
        };
      }
      syncedTrainsCount++;
    }
  }

  return {
    ...state,
    gapekaSyncedVersion: 2,
    routes: nextRoutes,
    trainsets: nextTrainsets,
    newsLog:
      syncedTrainsCount > 0 || fixedRoutesCount > 0
        ? addNews(
            state.newsLog,
            state.simTimeSec,
            `Jadwal GAPEKA Diselaraskan (${syncedTrainsCount} Armada)`,
            `${fixedRoutesCount > 0 ? `${fixedRoutesCount} relasi direset ke jadwal default anti-bentrok & ` : ''}${syncedTrainsCount} rangkaian kini sinkron tepat dengan jam simulasi berjalan.`,
            'good'
          )
        : state.newsLog,
  };
}

/**
 * Adds a non-conflicting secondary route to a trainset's multi-route idle roster
 * (e.g., utilizing a long-distance express trainset's idle window for a regional express).
 */
export function addRouteToTrainsetRosterAction(
  state: GameState,
  trainsetId: string,
  routeId: string,
  selectedSlotIds?: string[]
): GameState {
  const ts = state.trainsets[trainsetId];
  const cand = state.routes[routeId];
  if (!ts || !cand) return state;
  const check = evaluateTrainMultiRouteAssignment(state, trainsetId, routeId);
  if (!check.compatible) return state;

  const existing = getTrainAssignedRouteIds(ts);
  if (existing.length === 0) {
    return assignTrainsetToRouteAction(state, trainsetId, routeId, 'origin');
  }

  const nextAssigned = [...existing, routeId];
  const inferredSlotIds =
    selectedSlotIds && selectedSlotIds.length > 0
      ? selectedSlotIds.filter(Boolean)
      : check.compatibleTripNos.length > 0
        ? check.compatibleTripNos.flatMap((tn) => [`out_${tn}`, `ret_${tn}`])
        : undefined;
  const cleanedIdleSlots =
    inferredSlotIds && inferredSlotIds.length > 0
      ? expandSlotIdsWithPairs(inferredSlotIds)
      : undefined;
  const nextIdleRouteSlotIds = cleanedIdleSlots
    ? { ...(ts.idleRouteSlotIds ?? {}), [routeId]: cleanedIdleSlots }
    : ts.idleRouteSlotIds;
  let updatedTs: Trainset = {
    ...ts,
    assignedRouteIds: nextAssigned,
    idleRouteSlotIds: nextIdleRouteSlotIds,
  };

  // If trainset is currently waiting_schedule / turnaround at a shared station and the new route departs sooner, rotate immediately!
  if (
    (ts.status === 'waiting_schedule' || ts.status === 'turnaround') &&
    ts.lastStationId
  ) {
    const pick = pickNextRosteredDeparture(
      state.routes,
      updatedTs,
      ts.lastStationId,
      state.simTimeSec,
      state.trainsets,
      state.stations
    );
    if (pick && pick.route.id === routeId) {
      updatedTs = {
        ...updatedTs,
        routeId: pick.route.id,
        direction: pick.direction,
        currentSegmentIndex: pick.startSegIdx,
        segmentProgress: 0,
        status: pick.slot.alignedToSlot ? 'waiting_schedule' : 'turnaround',
        timerSimSec: pick.slot.waitSimSec,
        scheduledDepartureMin: pick.slot.departureMin,
        tripDepartureSimSec: undefined,
        currentTripNo: pick.slot.tripNo,
        assignedSlotId: pick.slotId,
        claimedDepartureSimSec: state.simTimeSec + pick.slot.waitSimSec,
      };
    }
  }

  const sharedStName = check.sharedStationId
    ? state.stations[check.sharedStationId]?.name ?? check.sharedStationId
    : '';

  return {
    ...state,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: updatedTs,
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Dinas Idle Ditambahkan: ${cand.name}`,
      `${ts.name} kini merangkap ${nextAssigned.length} relasi (rotasi idle di ${sharedStName} tanpa bentrok GAPEKA).`,
      'good'
    ),
  };
}

/**
 * Adapts a candidate route's GAPEKA to fit an idle trainset's rest window by either:
 * - Shifting a 0-train 1-trip route directly into the idle rest window, OR
 * - Adding a brand-new +1 PP Frequency slot (`extraIdleSlots`) inside the idle rest window
 *   without disturbing existing trips on multi-trainset routes!
 * Then immediately rosters the idle trainset onto the route.
 */
export function adaptRouteForIdleTrainAction(
  state: GameState,
  trainsetId: string,
  routeId: string
): GameState {
  const ts = state.trainsets[trainsetId];
  const cand = state.routes[routeId];
  if (!ts || !cand) return state;

  const check = evaluateTrainMultiRouteAssignment(state, trainsetId, routeId);
  if (!check.canAdaptFrequency || check.suggestedOutboundStartMin === undefined || check.suggestedReturnStartMin === undefined) {
    return state;
  }

  const assignedOthers = Object.values(state.trainsets).filter(
    (other) => other.id !== trainsetId && getTrainAssignedRouteIds(other).includes(routeId)
  ).length;
  const existingSched = cand.schedule ?? createDefaultSchedule(cand.totalDistanceKm);
  const existingBlocks = computeScheduleBlocks(cand, state.stations);
  const nextTripNo =
    existingBlocks.reduce((m, b) => Math.max(m, b.tripNo), existingSched.tripsPerDay) + 1;

  let nextSchedule: RouteSchedule;
  let modeNote: string;
  let adaptedSlotIds: string[];
  if (assignedOthers === 0 && existingBlocks.length <= 1) {
    // Route has no trains yet and only 1 trip -> shift its schedule cleanly into the idle window!
    nextSchedule = {
      ...existingSched,
      firstDepartureMin: check.suggestedOutboundStartMin,
      returnDepartureMin: check.suggestedReturnStartMin,
      configured: true,
    };
    const onlyTripNo = existingBlocks[0]?.tripNo ?? 1;
    adaptedSlotIds = [`out_${onlyTripNo}`, `ret_${onlyTripNo}`];
    modeNote = `Jadwal ${cand.name} disesuaikan ke ${formatMinutesHHMM(check.suggestedOutboundStartMin)}–${formatMinutesHHMM(check.suggestedReturnStartMin)} WIB`;
  } else {
    // Multi-trainset / active route -> append +1 extra PP frequency slot right inside the idle window!
    const prevExtras = existingSched.extraIdleSlots ?? [];
    nextSchedule = {
      ...existingSched,
      configured: true,
      extraIdleSlots: [
        ...prevExtras,
        {
          tripNo: nextTripNo,
          outboundStartMin: check.suggestedOutboundStartMin,
          returnStartMin: check.suggestedReturnStartMin,
          assignedTrainsetId: trainsetId,
        },
      ],
    };
    adaptedSlotIds = [`out_${nextTripNo}`, `ret_${nextTripNo}`];
    modeNote = `+1 frekuensi PP (Trip #${nextTripNo}, brkt ${formatMinutesHHMM(check.suggestedOutboundStartMin)} WIB) ditambahkan untuk dinas idle`;
  }

  const stateWithUpdatedRoute: GameState = {
    ...state,
    routes: {
      ...state.routes,
      [routeId]: {
        ...cand,
        schedule: nextSchedule,
      },
    },
  };

  // Now roster the idle trainset cleanly onto the adapted route with explicit slot lock!
  const rostered = addRouteToTrainsetRosterAction(
    stateWithUpdatedRoute,
    trainsetId,
    routeId,
    adaptedSlotIds
  );
  return {
    ...rostered,
    newsLog: addNews(
      rostered.newsLog,
      state.simTimeSec,
      `Frekuensi Idle Disesuaikan: ${cand.name}`,
      `${modeNote} dengan rangkaian ${ts.name}.`,
      'good'
    ),
  };
}

/** Removes a route from a trainset's multi-route roster cleanly */
export function removeRouteFromTrainsetRosterAction(
  state: GameState,
  trainsetId: string,
  routeId: string
): GameState {
  const ts = state.trainsets[trainsetId];
  if (!ts) return state;
  const existing = getTrainAssignedRouteIds(ts);
  if (!existing.includes(routeId)) return state;

  const remaining = existing.filter((id) => id !== routeId && Boolean(state.routes[id]));
  if (remaining.length === 0) {
    return assignTrainsetToRouteAction(state, trainsetId, null);
  }
  const nextIdleSlotMap = ts.idleRouteSlotIds ? { ...ts.idleRouteSlotIds } : undefined;
  if (nextIdleSlotMap) delete nextIdleSlotMap[routeId];

  if (ts.routeId === routeId) {
    const fallbackRouteId = remaining[0];
    const reassigned = assignTrainsetToRouteAction(
      state,
      trainsetId,
      fallbackRouteId,
      'origin',
      'manual'
    );
    return {
      ...reassigned,
      trainsets: {
        ...reassigned.trainsets,
        [trainsetId]: {
          ...reassigned.trainsets[trainsetId],
          assignedRouteIds: remaining,
          idleRouteSlotIds: nextIdleSlotMap,
        },
      },
    };
  }

  return {
    ...state,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: {
        ...ts,
        assignedRouteIds: remaining,
        idleRouteSlotIds: nextIdleSlotMap,
      },
    },
  };
}

export function renameTrainsetAction(
  state: GameState,
  trainsetId: string,
  newName: string
): GameState {
  const ts = state.trainsets[trainsetId];
  const trimmed = newName.trim().slice(0, 42);
  if (!ts || !trimmed || ts.name === trimmed) return state;
  return {
    ...state,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: { ...ts, name: trimmed },
    },
  };
}

/**
 * Computes exact net cash cost and resulting Depot Inventory when editing an existing trainset's
 * locomotive and/or carriage consist:
 * - Units kept from the current trainset are FREE.
 * - Extra units already available in Depot Inventory are pulled FREE.
 * - Remaining missing units are purchased new from catalog prices.
 * - Removed units from the current trainset are returned cleanly to Depot Inventory.
 */
export function getTrainsetEditCostBreakdown(
  state: GameState,
  trainsetId: string,
  nextLocoSpecId: string,
  nextCarriageSpecIds: string[]
): {
  cashCost: number;
  newPurchaseCount: number;
  usedFromDepotCount: number;
  returnedToDepotCount: number;
  remainingInventory: DepotInventory;
} {
  const ts = state.trainsets[trainsetId];
  const baseInv = getDepotInventory(state);
  if (!ts) {
    return {
      cashCost: 0,
      newPurchaseCount: 0,
      usedFromDepotCount: 0,
      returnedToDepotCount: 0,
      remainingInventory: baseInv,
    };
  }

  const poolLocos: Record<string, number> = { ...baseInv.locomotives };
  const poolCarriages: Record<string, number> = { ...baseInv.carriages };
  const ownLocos: Record<string, number> = { [ts.locoSpecId]: 1 };
  const ownCarriages: Record<string, number> = {};
  for (const cid of ts.carriageSpecIds) {
    ownCarriages[cid] = (ownCarriages[cid] ?? 0) + 1;
  }

  let cashCost = 0;
  let newPurchaseCount = 0;
  let usedFromDepotCount = 0;

  // Allocate target locomotive
  if ((ownLocos[nextLocoSpecId] ?? 0) > 0) {
    ownLocos[nextLocoSpecId] -= 1;
  } else if ((poolLocos[nextLocoSpecId] ?? 0) > 0) {
    poolLocos[nextLocoSpecId] -= 1;
    usedFromDepotCount += 1;
  } else {
    cashCost += LOCO_CATALOG[nextLocoSpecId]?.purchasePrice ?? 0;
    newPurchaseCount += 1;
  }

  // Allocate target carriages
  for (const cid of nextCarriageSpecIds) {
    if ((ownCarriages[cid] ?? 0) > 0) {
      ownCarriages[cid] -= 1;
    } else if ((poolCarriages[cid] ?? 0) > 0) {
      poolCarriages[cid] -= 1;
      usedFromDepotCount += 1;
    } else {
      cashCost += CARRIAGE_CATALOG[cid]?.purchasePrice ?? 0;
      newPurchaseCount += 1;
    }
  }

  // Return any unused units from the original consist back into Depot Inventory
  let returnedToDepotCount = 0;
  for (const [lid, qty] of Object.entries(ownLocos)) {
    if (qty > 0) {
      poolLocos[lid] = (poolLocos[lid] ?? 0) + qty;
      returnedToDepotCount += qty;
    }
  }
  for (const [cid, qty] of Object.entries(ownCarriages)) {
    if (qty > 0) {
      poolCarriages[cid] = (poolCarriages[cid] ?? 0) + qty;
      returnedToDepotCount += qty;
    }
  }

  for (const key of Object.keys(poolLocos)) {
    if (poolLocos[key] <= 0) delete poolLocos[key];
  }
  for (const key of Object.keys(poolCarriages)) {
    if (poolCarriages[key] <= 0) delete poolCarriages[key];
  }

  return {
    cashCost,
    newPurchaseCount,
    usedFromDepotCount,
    returnedToDepotCount,
    remainingInventory: {
      locomotives: poolLocos,
      carriages: poolCarriages,
    },
  };
}

/**
 * Edits an existing trainset's identity (name, livery) and consist formation (locomotive + carriage order/composition),
 * automatically pulling available units from Depot Inventory, purchasing any additional units, and storing removed units back in Depot Inventory.
 */
export function updateTrainsetAction(
  state: GameState,
  trainsetId: string,
  payload: {
    name?: string;
    livery?: LiveryStyle;
    customLiveryId?: string | null;
    locoSpecId?: string;
    carriageSpecIds?: string[];
    carriageConfigs?: Array<CarriageCustomConfig | null>;
  }
): GameState {
  const ts = state.trainsets[trainsetId];
  if (!ts) return state;

  const nextName =
    payload.name !== undefined ? payload.name.trim().slice(0, 42) || ts.name : ts.name;
  const nextLivery = payload.livery ?? ts.livery;
  const nextCustomLiveryId =
    payload.customLiveryId !== undefined ? payload.customLiveryId : (ts.customLiveryId ?? null);
  const nextLocoSpecId = payload.locoSpecId ?? ts.locoSpecId;
  const nextCarriages = payload.carriageSpecIds
    ? [...payload.carriageSpecIds]
    : [...ts.carriageSpecIds];
  const nextCarriageConfigs =
    payload.carriageConfigs !== undefined ? payload.carriageConfigs : ts.carriageConfigs;

  const newLoco = LOCO_CATALOG[nextLocoSpecId];
  if (!newLoco) return state;
  if (nextCarriages.some((cid) => !CARRIAGE_CATALOG[cid])) return state;

  const sameCarriages =
    nextCarriages.length === ts.carriageSpecIds.length &&
    nextCarriages.every((cid, idx) => cid === ts.carriageSpecIds[idx]);
  const configsChanged = payload.carriageConfigs !== undefined;
  const customLiveryChanged = nextCustomLiveryId !== (ts.customLiveryId ?? null);
  if (
    nextName === ts.name &&
    nextLivery === ts.livery &&
    !customLiveryChanged &&
    nextLocoSpecId === ts.locoSpecId &&
    sameCarriages &&
    !configsChanged
  ) {
    return state;
  }

  const nextMetrics = computeConsistMetrics(nextLocoSpecId, nextCarriages, 300, nextCarriageConfigs);
  if (!nextMetrics.isValid) return state;

  const costInfo = getTrainsetEditCostBreakdown(
    state,
    trainsetId,
    nextLocoSpecId,
    nextCarriages
  );
  if (state.cash < costInfo.cashCost) return state;

  const clampedPax = {
    economy: Math.min(ts.passengersOnboard.economy, nextMetrics.economySeats),
    executive: Math.min(ts.passengersOnboard.executive, nextMetrics.executiveSeats),
    luxury: Math.min(ts.passengersOnboard.luxury, nextMetrics.luxurySeats),
  };
  const nextFuelLiters =
    nextLocoSpecId !== ts.locoSpecId
      ? Math.min(getTrainOnboardFuelL(ts), newLoco.fuelTankCapacityL)
      : ts.fuelLiters;

  const consistChanged = nextLocoSpecId !== ts.locoSpecId || !sameCarriages;
  const newsDetailParts: string[] = [];
  if (consistChanged) {
    newsDetailParts.push(
      `${newLoco.code} + ${nextCarriages.length} kereta (${nextMetrics.totalSeats} kursi)`
    );
  }
  if (costInfo.usedFromDepotCount > 0) {
    newsDetailParts.push(`${costInfo.usedFromDepotCount} dari Depo`);
  }
  if (costInfo.returnedToDepotCount > 0) {
    newsDetailParts.push(`${costInfo.returnedToDepotCount} disimpan ke Depo`);
  }
  if (costInfo.newPurchaseCount > 0) {
    newsDetailParts.push(`${costInfo.newPurchaseCount} unit baru dibeli`);
  }

  return {
    ...state,
    cash: state.cash - costInfo.cashCost,
    depotInventory: costInfo.remainingInventory,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: {
        ...ts,
        name: nextName,
        livery: nextLivery,
        customLiveryId: nextCustomLiveryId,
        locoSpecId: nextLocoSpecId,
        ...(nextLocoSpecId !== ts.locoSpecId
          ? {
              condition: 100,
              activeDutyHours: 0,
              wearAlertLevel: 'none' as const,
              maintenance: createInitialTrainMaintenance(state.simTimeSec),
            }
          : {}),
        carriageSpecIds: nextCarriages,
        ...(nextCarriageConfigs ? { carriageConfigs: nextCarriageConfigs } : {}),
        passengersOnboard: clampedPax,
        fuelLiters: nextFuelLiters,
      },
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Rangkaian Diperbarui: ${nextName}`,
      newsDetailParts.length > 0
        ? newsDetailParts.join(' · ')
        : `Identitas/corak ${nextName} telah diperbarui.`,
      'good'
    ),
  };
}

/** Creates or updates a player-designed custom livery in GameState.customLiveries */
export function saveCustomLiveryAction(state: GameState, livery: CustomLivery): GameState {
  const normalized = normalizeLivery(livery);
  const existing = state.customLiveries ?? [];
  const idx = existing.findIndex((item) => item.id === normalized.id);
  const nextList =
    idx >= 0
      ? existing.map((item, i) => (i === idx ? normalized : item))
      : [...existing, normalized];
  return {
    ...state,
    customLiveries: nextList,
  };
}

/** Deletes a custom livery and resets any trainset referencing it back to plain livery */
export function deleteCustomLiveryAction(state: GameState, liveryId: string): GameState {
  const existing = state.customLiveries ?? [];
  if (!existing.some((item) => item.id === liveryId)) return state;
  const nextLiveries = existing.filter((item) => item.id !== liveryId);
  const nextTrainsets: Record<string, Trainset> = {};
  for (const [tid, ts] of Object.entries(state.trainsets)) {
    nextTrainsets[tid] =
      ts.customLiveryId === liveryId
        ? { ...ts, customLiveryId: null, livery: 'plain' }
        : ts;
  }
  return {
    ...state,
    customLiveries: nextLiveries,
    trainsets: nextTrainsets,
    ...(state.companyLiveryId === liveryId ? { companyLiveryId: null } : {}),
  };
}

/** Paints several trainsets at once; null brings back the factory paint. */
export function applyLiveryToTrainsetsAction(
  state: GameState,
  trainsetIds: readonly string[],
  customLiveryId: string | null
): GameState {
  if (customLiveryId && !state.customLiveries?.some((l) => l.id === customLiveryId)) return state;
  const trainsets = { ...state.trainsets };
  let changed = false;
  for (const id of trainsetIds) {
    const ts = trainsets[id];
    if (!ts || (ts.customLiveryId ?? null) === customLiveryId) continue;
    trainsets[id] = { ...ts, customLiveryId };
    changed = true;
  }
  return changed ? { ...state, trainsets } : state;
}

/** Chooses the livery that new trainsets get; null leaves them in factory paint. */
export function setCompanyLiveryAction(state: GameState, liveryId: string | null): GameState {
  if (liveryId && !state.customLiveries?.some((l) => l.id === liveryId)) return state;
  return (state.companyLiveryId ?? null) === liveryId ? state : { ...state, companyLiveryId: liveryId };
}

/** Applies a default or custom livery directly to a trainset */
export function applyTrainsetLiveryAction(
  state: GameState,
  trainsetId: string,
  livery: LiveryStyle,
  customLiveryId: string | null = null
): GameState {
  const ts = state.trainsets[trainsetId];
  if (!ts) return state;
  return {
    ...state,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: {
        ...ts,
        livery,
        customLiveryId,
      },
    },
  };
}

/** Saves or updates a reusable custom coach blueprint (bogie + seat layout + facilities + livery) */
export function saveCoachBlueprintAction(state: GameState, blueprint: CoachBlueprint): GameState {
  const cleanName = blueprint.name.trim().slice(0, 36) || 'Blueprint Gerbong';
  const normalized: CoachBlueprint = {
    ...blueprint,
    id: blueprint.id || `bp_${Date.now().toString(36)}`,
    name: cleanName,
  };
  const existing = state.coachBlueprints ?? [];
  const idx = existing.findIndex((b) => b.id === normalized.id);
  const nextList =
    idx >= 0
      ? existing.map((b, i) => (i === idx ? normalized : b))
      : [...existing, normalized];
  return {
    ...state,
    coachBlueprints: nextList,
  };
}

/** Deletes a saved coach blueprint */
export function deleteCoachBlueprintAction(state: GameState, blueprintId: string): GameState {
  const existing = state.coachBlueprints ?? [];
  if (!existing.some((b) => b.id === blueprintId)) return state;
  return {
    ...state,
    coachBlueprints: existing.filter((b) => b.id !== blueprintId),
  };
}

export function renameRouteAction(
  state: GameState,
  routeId: string,
  newName: string
): GameState {
  const route = state.routes[routeId];
  const trimmed = newName.trim().slice(0, 48);
  if (!route || !trimmed || route.name === trimmed) return state;
  return {
    ...state,
    routes: {
      ...state.routes,
      [routeId]: { ...route, name: trimmed },
    },
  };
}

/** Deletes a route cleanly and parks all trainsets currently assigned to it into their valid Depo */
export function deleteRouteAction(state: GameState, routeId: string): GameState {
  const route = state.routes[routeId];
  if (!route) return state;

  const nextRoutes = { ...state.routes };
  delete nextRoutes[routeId];

  const stripDeletedRouteSlotMap = (
    slotMap: Record<string, string[]> | undefined
  ): Record<string, string[]> | undefined => {
    if (!slotMap || !(routeId in slotMap)) return slotMap;
    const copy = { ...slotMap };
    delete copy[routeId];
    return Object.keys(copy).length > 0 ? copy : undefined;
  };

  const nextTrainsets: Record<string, Trainset> = {};
  let parkedCount = 0;
  const parkedDepotCodes = new Set<string>();
  for (const [tid, ts] of Object.entries(state.trainsets)) {
    const remainingIds = getTrainAssignedRouteIds(ts).filter(
      (id) => id !== routeId && Boolean(nextRoutes[id])
    );
    const cleanedIdleSlotMap = stripDeletedRouteSlotMap(ts.idleRouteSlotIds);
    const cleanedPending =
      ts.pendingTransition?.targetRouteId === routeId ? null : ts.pendingTransition;

    if (ts.routeId === routeId) {
      if (remainingIds.length > 0) {
        const fb = nextRoutes[remainingIds[0]];
        nextTrainsets[tid] = {
          ...ts,
          routeId: fb.id,
          assignedRouteIds: remainingIds,
          idleRouteSlotIds: cleanedIdleSlotMap,
          pendingTransition: cleanedPending,
          activeShuntRun: null,
          assignedSlotId: undefined,
          pinnedSlotIds: undefined,
          approachingPlatformTrack: null,
          departingPlatformTrack: null,
          signalStopProgress: null,
          signalHoldReason: undefined,
          signalBlockedByTrain: undefined,
          signalBlockedSegId: undefined,
          direction: 1,
          currentSegmentIndex: 0,
          segmentProgress: 0,
          tripDepartureSimSec: undefined,
          lastStationId: fb.stationIds[0],
          status: 'boarding',
          stablingLocation: 'station_platform',
          timerSimSec: 15,
          passengersOnboard: { economy: 0, executive: 0, luxury: 0 },
        };
      } else {
        parkedCount++;
        const isKrl = isElectricEmuTrain(ts);
        const targetDepot = isKrl
          ? resolveEffectiveKrlDepotStation(state.stations, ts.homeDepotId, true) ??
            resolveEffectiveKrlDepotStation(state.stations, ts.lastStationId, false) ??
            resolveEffectiveDepotStation(state.stations, ts.lastStationId, true) ??
            state.stations[ts.homeDepotId] ??
            state.stations[ts.lastStationId]
          : resolveEffectiveDepotStation(state.stations, ts.lastStationId, false) ??
            state.stations[ts.homeDepotId] ??
            state.stations[ts.lastStationId];
        const parkedDepotId = targetDepot?.id ?? ts.lastStationId;
        if (targetDepot?.code) parkedDepotCodes.add(targetDepot.code);
        nextTrainsets[tid] = {
          ...ts,
          routeId: null,
          assignedRouteIds: [],
          idleRouteSlotIds: undefined,
          assignedSlotId: undefined,
          pinnedSlotIds: undefined,
          pendingTransition: null,
          activeShuntRun: null,
          assignedPlatformTrack: null,
          approachingPlatformTrack: null,
          departingPlatformTrack: null,
          signalStopProgress: null,
          signalHoldReason: undefined,
          signalBlockedByTrain: undefined,
          signalBlockedSegId: undefined,
          currentSpeedKmh: 0,
          targetSpeedKmh: 0,
          motionPhase: 'stopped',
          manualStopAtStation: undefined,
          status: 'parked',
          stablingLocation: 'depot',
          lastStationId: parkedDepotId,
          stablingDepotStationId: parkedDepotId,
          timerSimSec: 0,
          segmentProgress: 0,
          tripDepartureSimSec: undefined,
          passengersOnboard: { economy: 0, executive: 0, luxury: 0 },
        };
      }
    } else if (
      ts.assignedRouteIds?.includes(routeId) ||
      cleanedIdleSlotMap !== ts.idleRouteSlotIds ||
      cleanedPending !== ts.pendingTransition
    ) {
      nextTrainsets[tid] = {
        ...ts,
        assignedRouteIds: remainingIds,
        idleRouteSlotIds: cleanedIdleSlotMap,
        pendingTransition: cleanedPending,
      };
    } else {
      nextTrainsets[tid] = ts;
    }
  }

  const cancelRefund = computeRoutePolicyRefund(state, routeId, 'cancel');
  const depotListLabel =
    parkedDepotCodes.size > 0 ? ` (${Array.from(parkedDepotCodes).join(', ')})` : '';

  return {
    ...state,
    cash: state.cash - cancelRefund.refundCost,
    reputation: Math.max(0, Math.min(100, Number((state.reputation + cancelRefund.repDelta).toFixed(2)))),
    finance: {
      ...state.finance,
      todayCompensationCost: (state.finance.todayCompensationCost ?? 0) + cancelRefund.refundCost,
    },
    routes: nextRoutes,
    trainsets: nextTrainsets,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Relasi Dihapus: ${route.name}`,
      `${
        parkedCount > 0
          ? `${parkedCount} rangkaian pada relasi ini diparkir utuh ke Depo${depotListLabel} (tersedia di Armada > Depo & Gudang).`
          : `Relasi ${route.stationIds[0]}–${route.stationIds[route.stationIds.length - 1]} telah ditutup.`
      }${
        cancelRefund.refundCost > 0
          ? ` Refund pembatalan (${cancelRefund.refundPct}%): Rp ${(cancelRefund.refundCost / 1_000_000).toFixed(1)} jt untuk ${cancelRefund.affectedPassengers} penumpang.`
          : ''
      }`,
      cancelRefund.refundCost > 0 ? 'warn' : 'info'
    ),
  };
}

/** Detaches a single carriage from a trainset and moves it into the Depot Inventory */
export function detachCarriageFromTrainsetAction(
  state: GameState,
  trainsetId: string,
  carriageIndex: number
): GameState {
  const ts = state.trainsets[trainsetId];
  if (!ts) return state;
  if (carriageIndex < 0 || carriageIndex >= ts.carriageSpecIds.length) return state;

  const removedSpecId = ts.carriageSpecIds[carriageIndex];
  const nextCarriages = ts.carriageSpecIds.filter((_, idx) => idx !== carriageIndex);
  const inv = getDepotInventory(state);
  inv.carriages[removedSpecId] = (inv.carriages[removedSpecId] ?? 0) + 1;

  const nextMetrics = computeConsistMetrics(ts.locoSpecId, nextCarriages);
  const mustPark = !nextMetrics.isValid || nextCarriages.length === 0;
  const clampedPax = {
    economy: Math.min(ts.passengersOnboard.economy, nextMetrics.economySeats),
    executive: Math.min(ts.passengersOnboard.executive, nextMetrics.executiveSeats),
    luxury: Math.min(ts.passengersOnboard.luxury, nextMetrics.luxurySeats),
  };

  const carName = CARRIAGE_CATALOG[removedSpecId]?.code ?? removedSpecId;

  return {
    ...state,
    depotInventory: inv,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: {
        ...ts,
        carriageSpecIds: nextCarriages,
        passengersOnboard: mustPark ? { economy: 0, executive: 0, luxury: 0 } : clampedPax,
        ...(mustPark
          ? {
              routeId: null,
              assignedRouteIds: [],
              assignedSlotId: undefined,
              pendingTransition: null,
              status: 'parked' as const,
              timerSimSec: 0,
            }
          : {}),
      },
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Gerbong Dilepas: ${carName} → Gudang Depo`,
      `${carName} dikeluarkan dari ${ts.name} dan disimpan di Inventory Depo.${mustPark ? ' Rangkaian diparkir karena susunan belum siap operasi.' : ''}`,
      'info'
    ),
  };
}

/** Attaches a stored carriage from the Depot Inventory onto an existing trainset (FREE!) */
export function attachCarriageFromInventoryAction(
  state: GameState,
  trainsetId: string,
  carriageSpecId: string
): GameState {
  const ts = state.trainsets[trainsetId];
  const spec = CARRIAGE_CATALOG[carriageSpecId];
  if (!ts || !spec) return state;

  const inv = getDepotInventory(state);
  if ((inv.carriages[carriageSpecId] ?? 0) <= 0) return state;

  const nextCarriages = [...ts.carriageSpecIds, carriageSpecId];
  const loco = LOCO_CATALOG[ts.locoSpecId];
  const nextMetrics = computeConsistMetrics(ts.locoSpecId, nextCarriages);
  if (
    loco &&
    (nextCarriages.length > loco.maxCarriages || nextMetrics.totalWeightTons > loco.maxWeightTons)
  ) {
    return state;
  }

  inv.carriages[carriageSpecId] -= 1;
  if (inv.carriages[carriageSpecId] <= 0) delete inv.carriages[carriageSpecId];

  return {
    ...state,
    depotInventory: inv,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: {
        ...ts,
        carriageSpecIds: nextCarriages,
      },
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Gerbong Disambung: ${spec.code} → ${ts.name}`,
      `${spec.name} diambil dari Inventory Depo dan digandeng ke rangkaian.`,
      'good'
    ),
  };
}

/** Swaps a trainset's locomotive with a stored locomotive from Depot Inventory */
export function swapTrainsetLocoFromInventoryAction(
  state: GameState,
  trainsetId: string,
  newLocoSpecId: string
): GameState {
  const ts = state.trainsets[trainsetId];
  const newLoco = LOCO_CATALOG[newLocoSpecId];
  if (!ts || !newLoco || ts.locoSpecId === newLocoSpecId) return state;

  const inv = getDepotInventory(state);
  if ((inv.locomotives[newLocoSpecId] ?? 0) <= 0) return state;

  const nextMetrics = computeConsistMetrics(newLocoSpecId, ts.carriageSpecIds);
  if (
    ts.carriageSpecIds.length > newLoco.maxCarriages ||
    nextMetrics.totalWeightTons > newLoco.maxWeightTons
  ) {
    return state;
  }

  inv.locomotives[newLocoSpecId] -= 1;
  if (inv.locomotives[newLocoSpecId] <= 0) delete inv.locomotives[newLocoSpecId];
  inv.locomotives[ts.locoSpecId] = (inv.locomotives[ts.locoSpecId] ?? 0) + 1;

  const oldCode = LOCO_CATALOG[ts.locoSpecId]?.code ?? ts.locoSpecId;
  const clampedFuel = Math.min(getTrainOnboardFuelL(ts), newLoco.fuelTankCapacityL);

  return {
    ...state,
    depotInventory: inv,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: {
        ...ts,
        locoSpecId: newLocoSpecId,
        fuelLiters: clampedFuel,
        condition: 100,
        activeDutyHours: 0,
        wearAlertLevel: 'none',
        maintenance: createInitialTrainMaintenance(state.simTimeSec),
      },
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Tukar Lokomotif: ${oldCode} ↔ ${newLoco.code}`,
      `${ts.name} kini ditarik ${newLoco.code}; ${oldCode} disimpan kembali ke Inventory Depo.`,
      'good'
    ),
  };
}

/** Disbands an entire trainset and stores its locomotive + all carriages inside Depot Inventory */
export function disbandTrainsetToInventoryAction(state: GameState, trainsetId: string): GameState {
  const ts = state.trainsets[trainsetId];
  if (!ts) return state;

  const inv = getDepotInventory(state);
  inv.locomotives[ts.locoSpecId] = (inv.locomotives[ts.locoSpecId] ?? 0) + 1;
  if (ts.secondaryLocoSpecId) {
    inv.locomotives[ts.secondaryLocoSpecId] = (inv.locomotives[ts.secondaryLocoSpecId] ?? 0) + 1;
  }
  for (const cid of ts.carriageSpecIds) {
    inv.carriages[cid] = (inv.carriages[cid] ?? 0) + 1;
  }

  const nextTrainsets = { ...state.trainsets };
  delete nextTrainsets[trainsetId];

  const locoCode = LOCO_CATALOG[ts.locoSpecId]?.code ?? ts.locoSpecId;
  const secLocoCode = ts.secondaryLocoSpecId
    ? (LOCO_CATALOG[ts.secondaryLocoSpecId]?.code ?? ts.secondaryLocoSpecId)
    : null;

  return {
    ...state,
    depotInventory: inv,
    trainsets: nextTrainsets,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Rangkaian Dibongkar ke Depo: ${ts.name}`,
      `${secLocoCode ? `1× ${locoCode} + 1× ${secLocoCode}` : `1× ${locoCode}`} dan ${ts.carriageSpecIds.length} gerbong kini tersimpan di Inventory Depo.`,
      'info'
    ),
  };
}

/** Purchases a standalone locomotive or carriage directly into the Depot Inventory */
export function buyRollingStockToInventoryAction(
  state: GameState,
  kind: 'loco' | 'carriage',
  specId: string
): GameState {
  const inv = getDepotInventory(state);
  if (kind === 'loco') {
    const loco = LOCO_CATALOG[specId];
    if (!loco || !isLocoUnlockedByResearch(state, specId) || state.cash < loco.purchasePrice) return state;
    inv.locomotives[specId] = (inv.locomotives[specId] ?? 0) + 1;
    return {
      ...state,
      cash: state.cash - loco.purchasePrice,
      depotInventory: inv,
      newsLog: addNews(
        state.newsLog,
        state.simTimeSec,
        `Stok Depo +1 ${loco.code}`,
        `${loco.name} dibeli dan disimpan di Inventory Depo.`,
        'good'
      ),
    };
  }

  const car = CARRIAGE_CATALOG[specId];
  if (!car || !isCarriageUnlockedByResearch(state, specId) || state.cash < car.purchasePrice) return state;
  inv.carriages[specId] = (inv.carriages[specId] ?? 0) + 1;
  return {
    ...state,
    cash: state.cash - car.purchasePrice,
    depotInventory: inv,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Stok Depo +1 ${car.code}`,
      `${car.name} dibeli dan disimpan di Inventory Depo.`,
      'good'
    ),
  };
}

/** KRL diurus Balai Yasa Manggarai lewat jaringan komuter; kereta lain butuh Balai Yasa yang sudah dibuka */
export function canOverhaulTrain(state: GameState, train: Trainset): boolean {
  return isElectricEmuTrain(train) || hasUnlockedBalaiYasa(state);
}

export function sendToMaintenanceAction(
  state: GameState,
  trainsetId: string,
  transitionMode: 'auto' | 'manual' = 'auto',
  manualStopStationId?: string,
  explicitKind?: MaintenanceKind
): GameState {
  const ts = state.trainsets[trainsetId];
  if (!ts || ts.status === 'maintenance' || ts.pendingTransition?.journeyChange) return state;

  const maintEval = evaluateTrainMaintenance(ts, state.simTimeSec);
  const serviceKind: MaintenanceKind =
    explicitKind ?? maintEval.recommendedKind ?? maintEval.periodic.kind;
  const spec = getMaintenanceTierSpec(serviceKind, ts.locoSpecId);
  const isBalaiYasa = spec.facility === 'balai_yasa';
  if (isBalaiYasa && !canOverhaulTrain(state, ts)) return state;
  const cost = spec.costRp;

  // If train is actively operating on a route, schedule maintenance gracefully upon reaching terminus or player-chosen stop station!
  // Note: Scheduling terminus maintenance is allowed even if bays are currently occupied (train auto-enters when a bay opens).
  const isActiveOnLine =
    ts.routeId !== null &&
    (ts.status === 'running' ||
      ts.status === 'boarding' ||
      ts.status === 'waiting_signal' ||
      ts.status === 'waiting_schedule' ||
      ts.status === 'turnaround');
  const curRoute = ts.routeId ? state.routes[ts.routeId] : null;
  if (isActiveOnLine && curRoute && (transitionMode === 'auto' || Boolean(manualStopStationId))) {
    const endStId =
      ts.direction === 1
        ? curRoute.stationIds[curRoute.stationIds.length - 1]
        : curRoute.stationIds[0];
    const targetStId =
      transitionMode === 'manual' && manualStopStationId && curRoute.stationIds.includes(manualStopStationId)
        ? manualStopStationId
        : endStId;
    const targetStName = state.stations[targetStId]?.name ?? targetStId;
    const byName = isBalaiYasa ? resolveNearestUnlockedBalaiYasa(state, targetStId).name : null;
    return {
      ...state,
      trainsets: {
        ...state.trainsets,
        [trainsetId]: {
          ...ts,
          pendingTransition: {
            kind: 'maintenance',
            mode: transitionMode,
            targetStationId: targetStId,
            maintenanceKind: serviceKind,
            summary: isBalaiYasa
              ? `Masuk Overhaul PA (${byName}) setelah tiba di ${targetStName}`
              : `Masuk Perawatan ${spec.shortLabel} (Depo) setelah tiba di ${targetStName}`,
          },
        },
      },
      newsLog: addNews(
        state.newsLog,
        state.simTimeSec,
        isBalaiYasa
          ? `Overhaul PA Terjadwal: ${formatTrainServiceLabel(state, ts)}`
          : `Perawatan ${spec.shortLabel} Terjadwal: ${formatTrainServiceLabel(state, ts)}`,
        isBalaiYasa
          ? `Akan ditransfer ke ${byName} (72 jam sim) setelah menyelesaikan perjalanan & tiba di ${targetStName}.`
          : `Akan masuk Bengkel Depo untuk ${spec.label} setelah tiba di ${targetStName}.`,
        'info'
      ),
    };
  }

  const maxSlots = isBalaiYasa ? getBalaiYasaSlots(state) : state.fuel.serviceSlots;
  const activeMaint = Object.values(state.trainsets).filter((t) => {
    if (t.status !== 'maintenance') return false;
    const fac = t.maintenance?.activeServiceFacility ?? 'depot';
    return isBalaiYasa ? fac === 'balai_yasa' : fac !== 'balai_yasa';
  }).length;
  if (activeMaint >= maxSlots) return state;
  if (state.cash < cost) return state;

  const baseMaint = ensureTrainMaintenanceState(ts, state.simTimeSec);
  const byName = isBalaiYasa
    ? isElectricEmuTrain(ts)
      ? 'Balai Yasa Manggarai'
      : resolveNearestUnlockedBalaiYasa(state, ts.lastStationId).name
    : null;

  return {
    ...state,
    cash: state.cash - cost,
    finance: {
      ...state.finance,
      todayMaintenanceCost: state.finance.todayMaintenanceCost + cost,
    },
    trainsets: {
      ...state.trainsets,
      [trainsetId]: {
        ...ts,
        pendingTransition: null,
        status: 'maintenance',
        stablingLocation: isBalaiYasa ? 'balai_yasa' : 'depot',
        assignedPlatformTrack: null,
        timerSimSec: spec.durationSec,
        maintenance: {
          ...baseMaint,
          activeServiceKind: serviceKind,
          activeServiceFacility: spec.facility,
          activeBalaiYasaName: byName,
        },
      },
    },
  };
}

/**
 * Bulk-schedules depot (P1-P12 / Habis Dinas) and/or Balai Yasa (PA) maintenance for all qualifying trainsets:
 * - Operating trains are queued cleanly to enter maintenance right after arriving at their terminus.
 * - Parked trains enter maintenance immediately up to available Depot / Balai Yasa slots.
 */
export function scheduleBulkMaintenanceAction(
  state: GameState,
  opts?: {
    minUrgency?: 'upcoming' | 'due' | 'overdue';
    includePa?: boolean;
    /** Legacy compatibility option (mapped to urgency thresholds) */
    maxConditionPct?: number;
    trainsetIds?: string[];
  }
): GameState {
  const filterSet = opts?.trainsetIds ? new Set(opts.trainsetIds) : null;
  const includePa = opts?.includePa ?? true;
  const minUrgency: 'upcoming' | 'due' | 'overdue' =
    opts?.minUrgency ??
    (opts?.maxConditionPct !== undefined
      ? opts.maxConditionPct < 30
        ? 'overdue'
        : opts.maxConditionPct <= 55
          ? 'due'
          : 'upcoming'
      : 'due');

  let next = state;
  let scheduledCount = 0;
  let immediateCount = 0;

  for (const ts of Object.values(state.trainsets)) {
    if (filterSet && !filterSet.has(ts.id)) continue;
    if (ts.status === 'maintenance' || ts.status === 'breakdown') continue;
    if (ts.pendingTransition?.kind === 'maintenance') continue;

    const mEval = evaluateTrainMaintenance(ts, state.simTimeSec);
    if (!filterSet) {
      const qualifies =
        minUrgency === 'overdue'
          ? mEval.isOverdue
          : minUrgency === 'due'
            ? mEval.isDueOrOverdue
            : mEval.needsAttention;
      if (!qualifies) continue;
    }

    let chosenKind = mEval.recommendedKind ?? mEval.periodic.kind;
    if (chosenKind === 'PA' && !includePa) {
      if (mEval.periodic.ratio >= 0.85) chosenKind = mEval.periodic.kind;
      else if (mEval.daily.ratio >= 0.85) chosenKind = 'daily';
      else continue;
    }

    const updated = sendToMaintenanceAction(next, ts.id, 'auto', undefined, chosenKind);
    if (updated !== next) {
      if (updated.trainsets[ts.id]?.status === 'maintenance') immediateCount += 1;
      else scheduledCount += 1;
      next = updated;
    }
  }

  const total = scheduledCount + immediateCount;
  if (total === 0) return state;

  return {
    ...next,
    newsLog: addNews(
      next.newsLog,
      next.simTimeSec,
      `Jadwal Perawatan Massal: ${total} Rangkaian`,
      `${scheduledCount > 0 ? `${scheduledCount} dijadwalkan masuk bengkel setelah tiba di stasiun akhir` : ''}${scheduledCount > 0 && immediateCount > 0 ? ' · ' : ''}${immediateCount > 0 ? `${immediateCount} langsung masuk bay` : ''}.`,
      'good'
    ),
  };
}

export function repairBreakdownAction(state: GameState, trainsetId: string): GameState {
  const ts = state.trainsets[trainsetId];
  if (!ts || ts.status !== 'breakdown') return state;
  if (state.cash < ts.breakdownFixCost) return state;

  const brokenDelayMin = Math.max(
    ts.delayMin ?? 0,
    ts.breakdownSinceSimSec !== undefined
      ? Math.max(0, (state.simTimeSec - ts.breakdownSinceSimSec) / 60)
      : 0
  );
  const route = ts.routeId ? state.routes[ts.routeId] : null;
  // Emergency field repair resets Habis Dinas and eases critical overdue back into the safe grace period (105%)
  // so the player can bring the train to Depot/Balai Yasa for proper P1-P12 / PA without instant re-breakdown.
  const prevMaint = ensureTrainMaintenanceState(ts, state.simTimeSec);
  const limits = getLocoMaintenanceLimits(ts.locoSpecId);
  const cappedMaint = {
    ...prevMaint,
    dailyKmSinceCheck: 0,
    tripsSinceDailyCheck: 0,
    lastDailyCheckSimSec: state.simTimeSec,
    periodicEffectiveKm: Math.min(prevMaint.periodicEffectiveKm, limits.periodicKmInterval * 1.05),
    lastPeriodicCheckSimSec: Math.max(
      prevMaint.lastPeriodicCheckSimSec,
      state.simTimeSec - 30 * 86_400 * 1.05
    ),
    paEffectiveKm: Math.min(prevMaint.paEffectiveKm, limits.paIntervalKm * 1.05),
    lastPaSimSec: Math.max(
      prevMaint.lastPaSimSec,
      state.simTimeSec - limits.paIntervalDays * 86_400 * 1.05
    ),
    lastAlertKey: null,
  };
  let patched: Trainset = {
    ...ts,
    condition: 100,
    activeDutyHours: 0,
    wearAlertLevel: 'none',
    status: 'running',
    breakdownFixCost: 0,
    breakdownSinceSimSec: undefined,
    assignedRescueUnitId: null,
    delayMin: 0,
    maintenance: cappedMaint,
  };

  // If the train was broken down for >= 45m, resync cleanly to its next default GAPEKA departure slot
  // instead of departing hours off-schedule!
  if (brokenDelayMin >= 45 && route && route.active && route.segmentIds.length > 0) {
    const anchorId = route.stationIds.includes(ts.lastStationId)
      ? ts.lastStationId
      : route.stationIds[0];
    const nextDir: 1 | -1 = anchorId === route.stationIds[route.stationIds.length - 1] ? -1 : 1;
    const nextSlot = getNextGapekaDeparture(route, state.simTimeSec, nextDir, route.turnaroundMin);
    patched = {
      ...patched,
      lastStationId: anchorId,
      direction: nextDir,
      currentSegmentIndex: nextDir === 1 ? 0 : Math.max(0, route.segmentIds.length - 1),
      segmentProgress: 0,
      status: nextSlot.alignedToSlot ? 'waiting_schedule' : 'turnaround',
      timerSimSec: nextSlot.waitSimSec,
      scheduledDepartureMin: nextSlot.departureMin,
      currentTripNo: nextSlot.tripNo,
      assignedSlotId: `${nextDir === 1 ? 'out' : 'ret'}_${nextSlot.tripNo}`,
      claimedDepartureSimSec: state.simTimeSec + nextSlot.waitSimSec,
      tripDepartureSimSec: undefined,
      passengersOnboard: { economy: 0, executive: 0, luxury: 0 },
    };
  }

  return {
    ...state,
    cash: state.cash - ts.breakdownFixCost,
    finance: {
      ...state.finance,
      todayMaintenanceCost: state.finance.todayMaintenanceCost + ts.breakdownFixCost,
    },
    trainsets: {
      ...state.trainsets,
      [trainsetId]: patched,
    },
  };
}

// ============================================================================
// KERETA PENOLONG (NR / NOOD HULP) — BIG STATION DEPOT RESCUE MECHANICS
// ============================================================================

export const RESCUE_UNIT_PURCHASE_COST = 3_800_000_000;
/** Setelah Chapter 5, unit penolong pertama di tiap Daop lebih murah */
export const RESCUE_POST_DISCOUNT_PCT = 50;

export function getRescueUnitPrice(state: GameState, depotStationId: string): number {
  const daop = getDaopNumber(state.stations[depotStationId]);
  const hasPost = Object.values(state.rescueUnits ?? {}).some(
    (u) => getDaopNumber(state.stations[u.homeDepotStationId]) === daop
  );
  const campaign = state.campaign;
  const isOpen = Boolean(campaign?.missionsOn) && isCampaignFeatureOpen(state, 'rescue_posts');
  return isOpen && daop !== null && !hasPost
    ? (RESCUE_UNIT_PURCHASE_COST * (100 - RESCUE_POST_DISCOUNT_PCT)) / 100
    : RESCUE_UNIT_PURCHASE_COST;
}
export const RESCUE_DISPATCH_FEE = 45_000_000;

export const DEFAULT_RESCUE_LOCO_SPEC_ID = 'CC201';
export const DEFAULT_RESCUE_CARRIAGE_SPEC_IDS: readonly string[] = ['NR_RESCUE', 'KRD_PENOLONG'];
export const RESCUE_EDITABLE_LOCO_IDS: readonly string[] = ['CC201', 'BB304', 'CC203', 'CC206'];
export const RESCUE_EDITABLE_CARRIAGE_IDS: readonly string[] = [
  'NR_RESCUE',
  'KRD_PENOLONG',
  'P_POWER',
  'MTT_TAMPER',
  'PBR_BALLAST',
];

export interface RescueUnitConsistSummary {
  locoSpecId: string;
  carriageSpecIds: string[];
  livery: LiveryStyle;
  condition: number;
  fuelLiters: number;
  maxFuelLiters: number;
  totalKm: number;
  totalLengthM: number;
  currentSpeedKmh: number;
}

/** Resolves length (m) and display metadata for any regular carriage or special rescue/maintenance vehicle */
export function getUnitLengthMeters(specId: string): number {
  return (
    LOCO_CATALOG[specId]?.lengthM ??
    CARRIAGE_CATALOG[specId]?.lengthM ??
    MAINTENANCE_RESCUE_CATALOG[specId]?.lengthM ??
    20.0
  );
}

/** Returns normalized trainset consist metadata for any RescueUnit (including legacy saves) */
export function getRescueUnitConsist(ru: RescueUnit): RescueUnitConsistSummary {
  const locoSpecId =
    ru.locoSpecId && LOCO_CATALOG[ru.locoSpecId] ? ru.locoSpecId : DEFAULT_RESCUE_LOCO_SPEC_ID;
  const carriageSpecIds =
    Array.isArray(ru.carriageSpecIds) && ru.carriageSpecIds.length > 0
      ? ru.carriageSpecIds
      : [...DEFAULT_RESCUE_CARRIAGE_SPEC_IDS];
  const livery: LiveryStyle = ru.livery ?? 'vintage';
  const condition = typeof ru.condition === 'number' ? Math.max(0, Math.min(100, ru.condition)) : 100;
  const maxFuelLiters = LOCO_CATALOG[locoSpecId]?.fuelTankCapacityL ?? 3200;
  const fuelLiters =
    typeof ru.fuelLiters === 'number'
      ? Math.max(0, Math.min(maxFuelLiters, ru.fuelLiters))
      : maxFuelLiters;
  const totalKm = typeof ru.totalKm === 'number' ? ru.totalKm : 0;
  const totalLengthM = Number(
    (
      getUnitLengthMeters(locoSpecId) +
      carriageSpecIds.reduce((sum, cid) => sum + getUnitLengthMeters(cid), 0)
    ).toFixed(1)
  );
  const currentSpeedKmh =
    ru.status === 'en_route' || ru.status === 'returning'
      ? typeof ru.currentSpeedKmh === 'number' && ru.currentSpeedKmh > 0
        ? ru.currentSpeedKmh
        : Math.max(55, ru.speedKmh)
      : 0;
  return {
    locoSpecId,
    carriageSpecIds,
    livery,
    condition,
    fuelLiters,
    maxFuelLiters,
    totalKm,
    totalLengthM,
    currentSpeedKmh,
  };
}

/**
 * Projects a Kereta Penolong (RescueUnit) into a canonical Trainset shape so 2D spline rendering,
 * ConsistCarousel previews, and 3D consist builders treat it identically to regular fleet trainsets!
 */
export function rescueUnitToDisplayTrainset(
  state: Pick<GameState, 'trainsets' | 'routes' | 'segments' | 'stations' | 'trackHazards'>,
  ru: RescueUnit
): Trainset {
  const consist = getRescueUnitConsist(ru);
  let activeShuntRun: Trainset['activeShuntRun'] = null;
  let status: Trainset['status'] = 'parked';
  let stablingLocation: Trainset['stablingLocation'] = 'depot';
  let stablingDepotStationId: string | null = ru.homeDepotStationId;
  let lastStationId = ru.currentStationId || ru.homeDepotStationId;

  if ((ru.status === 'en_route' || ru.status === 'returning') && ru.pathSegmentIds.length > 0) {
    status = 'running';
    stablingLocation = 'on_track';
    stablingDepotStationId = null;
    activeShuntRun = {
      kind: ru.status === 'en_route' ? 'depot_to_station' : 'station_to_depot',
      fromStationId: ru.pathStationIds[0] ?? ru.homeDepotStationId,
      toStationId: ru.pathStationIds[ru.pathStationIds.length - 1] ?? ru.currentStationId,
      pathStationIds: ru.pathStationIds,
      pathSegmentIds: ru.pathSegmentIds,
      currentPathIndex: Math.min(ru.currentPathIndex, ru.pathSegmentIds.length - 1),
      segmentProgress: Math.max(0, Math.min(1, ru.segmentProgress)),
      speedKmh: Math.max(55, ru.speedKmh),
      startedSimSec: 0,
    };
  } else if (ru.status === 'recovering') {
    status = 'waiting_signal';
    stablingLocation = 'on_track';
    stablingDepotStationId = null;
    const targetTrain = ru.targetTrainsetId ? state.trainsets[ru.targetTrainsetId] : null;
    const targetRoute = targetTrain?.routeId ? state.routes[targetTrain.routeId] : null;
    const targetHazard = ru.targetHazardId ? state.trackHazards?.[ru.targetHazardId] : null;
    const incidentSegId =
      targetHazard?.segmentIds[0] ??
      (targetTrain && targetRoute && !targetTrain.blbAtStation
        ? targetRoute.segmentIds[targetTrain.currentSegmentIndex]
        : ru.pathSegmentIds[ru.pathSegmentIds.length - 1]);
    const incidentSeg = incidentSegId ? state.segments[incidentSegId] : undefined;
    if (incidentSeg && incidentSegId) {
      const targetProg =
        targetTrain && targetRoute && targetRoute.segmentIds[targetTrain.currentSegmentIndex] === incidentSegId
          ? Math.max(0.08, Math.min(0.92, targetTrain.segmentProgress - 0.06 * targetTrain.direction))
          : 0.5;
      activeShuntRun = {
        kind: 'depot_to_station',
        fromStationId: incidentSeg.fromId,
        toStationId: incidentSeg.toId,
        pathStationIds: [incidentSeg.fromId, incidentSeg.toId],
        pathSegmentIds: [incidentSegId],
        currentPathIndex: 0,
        segmentProgress: targetProg,
        speedKmh: 0,
        startedSimSec: 0,
      };
    } else {
      stablingLocation = 'station_platform';
      lastStationId = targetTrain?.lastStationId ?? ru.currentStationId ?? ru.homeDepotStationId;
    }
  }

  return {
    id: ru.id,
    code: ru.code,
    name: ru.name,
    livery: consist.livery,
    locoSpecId: consist.locoSpecId,
    carriageSpecIds: [...consist.carriageSpecIds],
    homeDepotId: ru.homeDepotStationId,
    condition: consist.condition,
    status,
    routeId: null,
    direction: 1,
    currentSegmentIndex: 0,
    segmentProgress: ru.segmentProgress,
    timerSimSec: ru.timerSimSec,
    totalKm: consist.totalKm,
    passengersOnboard: { economy: 0, executive: 0, luxury: 0 },
    lastStationId,
    breakdownFixCost: 0,
    tripsCompleted: ru.rescuesCompleted,
    fuelLiters: consist.fuelLiters,
    currentSpeedKmh: consist.currentSpeedKmh,
    targetSpeedKmh: ru.status === 'en_route' || ru.status === 'returning' ? ru.speedKmh : 0,
    stablingLocation,
    stablingDepotStationId,
    activeShuntRun,
  };
}

/** Updates a Kereta Penolong's name, locomotive, livery, or rescue consist cars cleanly */
export function updateRescueUnitAction(
  state: GameState,
  rescueUnitId: string,
  patch: {
    name?: string;
    locoSpecId?: string;
    carriageSpecIds?: string[];
    livery?: LiveryStyle;
  }
): GameState {
  const existing = state.rescueUnits ?? {};
  const ru = existing[rescueUnitId];
  if (!ru) return state;

  const current = getRescueUnitConsist(ru);
  const nextName = patch.name?.trim() ? patch.name.trim().slice(0, 32) : ru.name;
  const nextLoco =
    patch.locoSpecId && LOCO_CATALOG[patch.locoSpecId] ? patch.locoSpecId : current.locoSpecId;
  const nextCars =
    Array.isArray(patch.carriageSpecIds) && patch.carriageSpecIds.length > 0
      ? patch.carriageSpecIds
          .filter((cid) => Boolean(MAINTENANCE_RESCUE_CATALOG[cid] || CARRIAGE_CATALOG[cid]))
          .slice(0, 5)
      : current.carriageSpecIds;
  const nextLivery = patch.livery ?? current.livery;
  const locoMax = LOCO_CATALOG[nextLoco]?.maxSpeedKmh ?? 90;
  const carMax = nextCars.reduce(
    (minSpd, cid) =>
      Math.min(
        minSpd,
        MAINTENANCE_RESCUE_CATALOG[cid]?.maxSpeedKmh ?? CARRIAGE_CATALOG[cid]?.maxSpeedKmh ?? 90
      ),
    100
  );
  const nextSpeedKmh = Math.max(70, Math.min(100, locoMax, carMax));

  return {
    ...state,
    rescueUnits: {
      ...existing,
      [rescueUnitId]: {
        ...ru,
        name: nextName,
        locoSpecId: nextLoco,
        carriageSpecIds: nextCars.length > 0 ? nextCars : [...DEFAULT_RESCUE_CARRIAGE_SPEC_IDS],
        livery: nextLivery,
        speedKmh: nextSpeedKmh,
      },
    },
  };
}

function isEligibleRescueDepotStation(st: Station | undefined): st is Station {
  return Boolean(
    st &&
      st.unlocked &&
      !NO_DEPOT_STATION_IDS.has(st.id) &&
      ((st.hasDepot && st.stationClass === 'besar') || st.id === 'JNG' || st.id === 'JAKK')
  );
}

/** Returns all unlocked Major/Daop Depots eligible to station Kereta Penolong (NR) units */
export function getEligibleRescueDepotStations(state: GameState): Station[] {
  return Object.values(state.stations)
    .filter((s) => isEligibleRescueDepotStation(s))
    .sort((a, b) => b.dailyDemand - a.dailyDemand);
}

/** Computes live lat/lng position of a Kereta Penolong (NR) unit for map rendering */
export function getRescueUnitGeoPosition(
  state: GameState,
  ru: RescueUnit
): { lat: number; lng: number } {
  if (ru.status === 'recovering') {
    const targetTrain = ru.targetTrainsetId ? state.trainsets[ru.targetTrainsetId] : null;
    if (targetTrain && targetTrain.status === 'breakdown') {
      return getTrainGeoPosition(state, targetTrain);
    }
    const targetHz = ru.targetHazardId ? state.trackHazards?.[ru.targetHazardId] : null;
    if (targetHz && targetHz.segmentIds[0]) {
      const seg = state.segments[targetHz.segmentIds[0]];
      const sA = seg ? state.stations[seg.fromId] : undefined;
      const sB = seg ? state.stations[seg.toId] : undefined;
      if (sA && sB) {
        return { lat: (sA.lat + sB.lat) * 0.5, lng: (sA.lng + sB.lng) * 0.5 };
      }
    }
  }
  if (
    (ru.status === 'en_route' || ru.status === 'returning') &&
    ru.currentPathIndex < ru.pathSegmentIds.length
  ) {
    const seg = state.segments[ru.pathSegmentIds[ru.currentPathIndex]];
    const fromId = ru.pathStationIds[ru.currentPathIndex];
    const toId = ru.pathStationIds[ru.currentPathIndex + 1];
    const sA = state.stations[fromId];
    const sB = state.stations[toId];
    if (seg && sA && sB) {
      const p = Math.max(0, Math.min(1, ru.segmentProgress));
      return {
        lat: sA.lat + (sB.lat - sA.lat) * p,
        lng: sA.lng + (sB.lng - sA.lng) * p,
      };
    }
  }
  const st = state.stations[ru.currentStationId] ?? state.stations[ru.homeDepotStationId];
  return st ? { lat: st.lat, lng: st.lng } : { lat: -6.1767, lng: 106.8306 };
}

/** Estimates nearest standby Kereta Penolong (NR), rail distance, ETA, and dispatch cost for a broken-down train */
export function estimateRescueDispatch(
  state: GameState,
  trainsetId: string,
  preferredRescueUnitId?: string
): {
  rescueUnit: RescueUnit;
  distanceKm: number;
  etaMin: number;
  dispatchFee: number;
  pathStationIds: string[];
  pathSegmentIds: string[];
} | null {
  const ts = state.trainsets[trainsetId];
  if (!ts) return null;

  // Identify exact incident segment (if mid-track) and both candidate approach endpoints!
  const route = ts.routeId ? state.routes[ts.routeId] : null;
  const incidentSegId =
    route && !ts.blbAtStation && ts.segmentProgress > 0.02
      ? route.segmentIds[ts.currentSegmentIndex]
      : undefined;
  const incidentSeg = incidentSegId ? state.segments[incidentSegId] : undefined;
  const candidateTargets = incidentSeg
    ? Array.from(new Set([incidentSeg.fromId, incidentSeg.toId]))
    : [ts.lastStationId || ts.homeDepotId];

  const standbyUnits = Object.values(state.rescueUnits ?? {}).filter((ru) => {
    if (preferredRescueUnitId && ru.id !== preferredRescueUnitId) return false;
    return ru.status === 'standby';
  });
  if (standbyUnits.length === 0) return null;

  let best: {
    rescueUnit: RescueUnit;
    distanceKm: number;
    etaMin: number;
    dispatchFee: number;
    pathStationIds: string[];
    pathSegmentIds: string[];
  } | null = null;

  for (const ru of standbyUnits) {
    for (const targetStationId of candidateTargets) {
      const basePath = findShortestRescuePath(
        state,
        ru.currentStationId,
        targetStationId,
        incidentSegId
      );
      if (!basePath) continue;

      const pathStationIds = [...basePath.stationIds];
      const pathSegmentIds = [...basePath.segmentIds];
      let totalDistKm = basePath.distanceKm;

      // If broken down mid-track, append the final approach leg directly onto the incident segment
      // so Kereta Penolong physically reaches the troubled train instead of stopping at the station!
      if (incidentSeg && incidentSegId && !pathSegmentIds.includes(incidentSegId)) {
        const otherEnd =
          targetStationId === incidentSeg.fromId ? incidentSeg.toId : incidentSeg.fromId;
        pathSegmentIds.push(incidentSegId);
        pathStationIds.push(otherEnd);
        totalDistKm += incidentSeg.distanceKm * 0.5;
      }

      const travelMin =
        totalDistKm > 0 ? Math.round((totalDistKm / Math.max(60, ru.speedKmh)) * 60) : 0;
      const cand = {
        rescueUnit: ru,
        distanceKm: Number(totalDistKm.toFixed(1)),
        etaMin: travelMin + 30,
        dispatchFee: RESCUE_DISPATCH_FEE,
        pathStationIds,
        pathSegmentIds,
      };
      if (!best || cand.distanceKm < best.distanceKm) best = cand;
    }
  }

  return best;
}

/** Buys & stations a new Kereta Penolong (NR) unit at an unlocked Major/Daop Depot */
export function buyRescueUnitAction(state: GameState, depotStationId: string): GameState {
  const resolvedSt = NO_DEPOT_STATION_IDS.has(depotStationId)
    ? resolveEffectiveDepotStation(state.stations, depotStationId)
    : state.stations[depotStationId];
  const st = resolvedSt ?? undefined;
  if (!isEligibleRescueDepotStation(st)) return state;
  const targetDepotId = st.id;
  const priceRp = getRescueUnitPrice(state, targetDepotId);
  if (state.cash < priceRp) return state;

  const existing = state.rescueUnits ?? {};
  const nextNum = Object.keys(existing).length + 1;
  const id = `NR_${String(nextNum).padStart(2, '0')}`;
  const code = `NR-${String(nextNum).padStart(2, '0')}`;
  const newUnit: RescueUnit = {
    id,
    code,
    name: `Kereta Penolong ${code}`,
    locoSpecId: DEFAULT_RESCUE_LOCO_SPEC_ID,
    carriageSpecIds: [...DEFAULT_RESCUE_CARRIAGE_SPEC_IDS],
    livery: 'vintage',
    condition: 100,
    fuelLiters: 3200,
    totalKm: 0,
    currentSpeedKmh: 0,
    homeDepotStationId: targetDepotId,
    currentStationId: targetDepotId,
    status: 'standby',
    targetTrainsetId: null,
    pathStationIds: [],
    pathSegmentIds: [],
    currentPathIndex: 0,
    segmentProgress: 0,
    timerSimSec: 0,
    speedKmh: 80,
    rescuesCompleted: 0,
  };

  return {
    ...state,
    cash: state.cash - priceRp,
    rescueUnits: {
      ...existing,
      [id]: newUnit,
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Kereta Penolong Baru: ${code} di ${st.name}`,
      `${newUnit.name} resmi siaga di Depo ${st.name} (${st.code}) untuk evakuasi cepat.`,
      'good'
    ),
  };
}

/** Relocates a standby Kereta Penolong (NR) unit to another unlocked Major/Daop Depot along the rail network */
export function relocateRescueUnitAction(
  state: GameState,
  rescueUnitId: string,
  targetDepotStationId: string
): GameState {
  const existing = state.rescueUnits ?? {};
  const ru = existing[rescueUnitId];
  const targetSt = state.stations[targetDepotStationId];
  if (
    !ru ||
    ru.status !== 'standby' ||
    !isEligibleRescueDepotStation(targetSt) ||
    ru.homeDepotStationId === targetDepotStationId
  ) {
    return state;
  }

  const path = findShortestRescuePath(state, ru.currentStationId, targetDepotStationId);
  if (!path) return state;

  return {
    ...state,
    rescueUnits: {
      ...existing,
      [rescueUnitId]: {
        ...ru,
        homeDepotStationId: targetDepotStationId,
        status: path.segmentIds.length > 0 ? 'returning' : 'standby',
        currentStationId: path.segmentIds.length > 0 ? ru.currentStationId : targetDepotStationId,
        pathStationIds: path.stationIds,
        pathSegmentIds: path.segmentIds,
        currentPathIndex: 0,
        segmentProgress: 0,
      },
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Relokasi ${ru.code} → Depo ${targetSt.code}`,
      `${ru.name} sedang berpindah menuju Depo Stasiun Besar ${targetSt.name} (${Math.round(path.distanceKm)} km).`,
      'info'
    ),
  };
}

/** Dispatches the nearest standby Kereta Penolong (NR) from its Big Station Depot to rescue a broken-down trainset */
export function dispatchRescueUnitAction(
  state: GameState,
  trainsetId: string,
  preferredRescueUnitId?: string
): GameState {
  const ts = state.trainsets[trainsetId];
  if (!ts || ts.status !== 'breakdown') return state;
  if (ts.assignedRescueUnitId && state.rescueUnits?.[ts.assignedRescueUnitId]?.status !== 'standby') {
    return state;
  }

  const est = estimateRescueDispatch(state, trainsetId, preferredRescueUnitId);
  if (!est || state.cash < est.dispatchFee) return state;

  const ru = est.rescueUnit;
  const depotName = state.stations[ru.homeDepotStationId]?.code ?? ru.homeDepotStationId;
  const startsImmediately = est.pathSegmentIds.length === 0;

  // Link any active TrackHazard on the broken train's segment so NR clears BOTH hazard & train cleanly!
  const tsRoute = ts.routeId ? state.routes[ts.routeId] : null;
  const tsSegId = tsRoute ? tsRoute.segmentIds[ts.currentSegmentIndex] : undefined;
  const linkedHazard = tsSegId
    ? Object.values(state.trackHazards ?? {}).find(
        (h) => !h.resolved && h.segmentIds.includes(tsSegId)
      )
    : undefined;

  const nextHazards =
    linkedHazard && state.trackHazards
      ? {
          ...state.trackHazards,
          [linkedHazard.id]: {
            ...linkedHazard,
            assignedRescueIds: Array.from(new Set([...linkedHazard.assignedRescueIds, ru.id])),
          },
        }
      : state.trackHazards;

  return {
    ...state,
    cash: state.cash - est.dispatchFee,
    finance: {
      ...state.finance,
      todayMaintenanceCost: state.finance.todayMaintenanceCost + est.dispatchFee,
    },
    trackHazards: nextHazards,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: {
        ...ts,
        assignedRescueUnitId: ru.id,
      },
    },
    rescueUnits: {
      ...(state.rescueUnits ?? {}),
      [ru.id]: {
        ...ru,
        status: startsImmediately ? 'recovering' : 'en_route',
        targetTrainsetId: trainsetId,
        targetHazardId: linkedHazard?.id ?? null,
        pathStationIds: est.pathStationIds,
        pathSegmentIds: est.pathSegmentIds,
        currentPathIndex: 0,
        segmentProgress: 0,
        timerSimSec: startsImmediately
          ? linkedHazard
            ? linkedHazard.remainingWorkSimSec
            : 30 * 60
          : 0,
      },
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Kereta Penolong ${ru.code} Diberangkatkan (Prioritas Utama)!`,
      `Menuju ${ts.name} dari Depo ${depotName} tanpa silang/susul (${Math.round(est.distanceKm)} km · estimasi ~${est.etaMin} mnt).`,
      'good'
    ),
  };
}

export function adjustStaffAction(
  state: GameState,
  role: 'masinis' | 'kondektur' | 'teknisi' | 'stasiun',
  delta: number
): GameState {
  const req = getRequiredStaff(state);
  const minRequired = Math.max(1, req[role]);
  const nextVal = Math.max(minRequired, state.staff[role] + delta);
  const actualAdded = Math.max(0, nextVal - state.staff[role]);
  const hireFee = actualAdded * 12_000_000;
  if (state.cash < hireFee) return state;
  return {
    ...state,
    cash: state.cash - hireFee,
    staff: { ...state.staff, [role]: nextVal },
  };
}

export function setSalaryAndTrainingAction(
  state: GameState,
  salaryMultiplier: number,
  trainingLevel: number
): GameState {
  const clampedSalary = Math.max(0.75, Math.min(1.35, Number(salaryMultiplier.toFixed(2))));
  const clampedTraining = Math.max(1, Math.min(5, Math.round(trainingLevel)));
  const moraleBoost =
    clampedSalary > state.staff.salaryMultiplier ? 3 : clampedSalary < state.staff.salaryMultiplier ? -4 : 0;

  return {
    ...state,
    staff: {
      ...state.staff,
      salaryMultiplier: clampedSalary,
      trainingLevel: clampedTraining,
      morale: Math.max(20, Math.min(100, state.staff.morale + moraleBoost)),
    },
  };
}

export function acceptPsoContractAction(state: GameState, contractId: string): GameState {
  const c = state.psoContracts[contractId];
  if (!c || c.active || c.completed || !evaluatePsoConditions(state, c).canAccept) return state;
  const grant = c.upfrontGrant ?? 0;
  const started = startPsoContract(c, Math.floor(state.simTimeSec / 86_400) + 1);
  return {
    ...state,
    cash: state.cash + grant,
    tutorialStep: state.tutorialStep === 8 ? 9 : state.tutorialStep,
    psoContracts: {
      ...state.psoContracts,
      [contractId]: started,
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      grant > 0
        ? `Suntikan Modal Cair +Rp ${(grant / 1_000_000_000).toFixed(1)} M!`
        : `Mandat PSO Diterima: ${c.title}`,
      `"${c.title}" aktif. Tuntaskan ${describePsoTarget(state, started)} dengan OTP minimal ${c.minOtpPercent}%.`,
      'good'
    ),
  };
}

export function claimMilestoneAction(
  state: GameState,
  milestoneId: string,
  /** Rekor lanjutan yang tercapai hanya karena letak stasiun awal tidak memberi kas dan reputasi */
  researchOnly = false
): GameState {
  if (state.claimedMilestones[milestoneId]) return state;
  const def = CAREER_MILESTONES.find((m) => m.id === milestoneId);
  if (!def || !def.isComplete(state)) return state;
  const prevResearch = getResearchState(state);
  const rpBonus = 25;
  const rewardRp = !researchOnly && doesRecordPayCash(state, def.chapter) ? def.rewardMoney : 0;
  const rewardRep = researchOnly ? 0 : def.rewardRep;
  return {
    ...state,
    cash: state.cash + rewardRp,
    reputation: Math.min(100, state.reputation + rewardRep),
    reputationLog: addReputationEvent(
      state.reputationLog,
      state.simTimeSec,
      rewardRep,
      `Rekor: ${def.title}`,
      'expansion'
    ),
    claimedMilestones: { ...state.claimedMilestones, [milestoneId]: true },
    research: {
      ...prevResearch,
      researchPoints: prevResearch.researchPoints + rpBonus,
      lifetimeResearchPoints: prevResearch.lifetimeResearchPoints + rpBonus,
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Rekor tercatat: ${def.title}`,
      `+${rpBonus} Poin Riset${rewardRp > 0 ? ` dan Rp ${(rewardRp / 1_000_000_000).toFixed(1).replace('.', ',')} M` : ''}.${rewardRep > 0 ? ' Reputasi naik.' : ''}`,
      'good'
    ),
  };
}

export function advanceTutorialIntroAction(state: GameState): GameState {
  if (state.tutorialStep !== 1) return state;
  return { ...state, tutorialStep: 2 };
}

export function completeTutorialInspectAction(state: GameState): GameState {
  if (state.tutorialStep !== 7) return state;
  return {
    ...state,
    tutorialStep: 8,
    cash: state.cash + 3_000_000_000,
    reputation: Math.min(100, state.reputation + 4),
    reputationLog: addReputationEvent(
      state.reputationLog,
      state.simTimeSec,
      4,
      'Lulus Inspeksi Operasi Perdana',
      'expansion'
    ),
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      'Inspeksi Lulus! Insentif +Rp 10 M & Kontrak +Rp 25 M Dibuka',
      'Bonus operasi perdana Rp 10 M masuk kas! Buka Misi → Kontrak untuk mencairkan Suntikan Modal Ekspansi Rp 25 M guna membangun hingga 8 rangkaian!',
      'good'
    ),
  };
}

export function skipTutorialAction(state: GameState): GameState {
  return { ...state, tutorialStep: 'done', activeStoryBeat: null };
}

export function dismissStoryBeatAction(state: GameState): GameState {
  return { ...state, activeStoryBeat: null };
}

export function buildScenarioEvalContext(state: GameState): ScenarioEvalContext {
  const clk = formatSimClock(state.simTimeSec);
  const trains = Object.values(state.trainsets);
  const routes = Object.values(state.routes);
  const fin = computeNetworkFinancialAnalysis(state);
  const hasLossRoute = fin.lossCount > 0;

  let hasIdleTrain3h = false;
  for (const t of trains) {
    if (!t.routeId) continue;
    const wins = getTrainStationIdleWindows(state, t.id);
    if (wins.some((w) => w.idleMin >= 180)) {
      hasIdleTrain3h = true;
      break;
    }
  }

  let hasOverpricedRoute = false;
  let hasUnassignedRoute = false;
  for (const r of routes) {
    const assigned = trains.some((t) => getTrainAssignedRouteIds(t).includes(r.id));
    if (!assigned) hasUnassignedRoute = true;
    const idealEko = Math.max(15_000, r.totalDistanceKm * 650);
    if (r.fares.economy > idealEko * 1.35) {
      hasOverpricedRoute = true;
    }
  }

  const req = getRequiredStaff(state);
  const hasCrewShortage =
    state.staff.masinis < req.masinis ||
    state.staff.kondektur < req.kondektur ||
    state.staff.teknisi < req.teknisi ||
    state.staff.stasiun < req.stasiun;

  const hasDiningCar = trains.some((t) =>
    t.carriageSpecIds.some((cid) => {
      const role = CARRIAGE_CATALOG[cid]?.role;
      return role === 'dining' || role === 'dining_power';
    })
  );
  const hasLuxuryOrExecCar = trains.some((t) =>
    t.carriageSpecIds.some(
      (cid) =>
        CARRIAGE_CATALOG[cid]?.role === 'executive' ||
        CARRIAGE_CATALOG[cid]?.role === 'luxury'
    )
  );

  return {
    day: clk.day,
    hour: clk.hour,
    hasLossRoute,
    hasIdleTrain3h,
    hasOverpricedRoute,
    hasUnassignedRoute,
    hasCrewShortage,
    hasDiningCar,
    hasLuxuryOrExecCar,
  };
}

export function triggerScenarioAction(state: GameState, scenarioId: string): GameState {
  const def = DYNAMIC_SCENARIOS_BY_ID[scenarioId];
  if (!def) return state;
  const clk = formatSimClock(state.simTimeSec);
  return {
    ...state,
    activeScenarioId: def.id,
    seenScenarios: { ...(state.seenScenarios ?? {}), [def.id]: clk.day },
    lastScenarioTriggerSec: state.simTimeSec,
  };
}

export function dismissScenarioAction(state: GameState): GameState {
  if (!state.activeScenarioId) return state;
  return { ...state, activeScenarioId: null };
}

export function resolveScenarioChoiceAction(
  state: GameState,
  scenarioId: string,
  outcomeSceneId: string
): GameState {
  const def = DYNAMIC_SCENARIOS_BY_ID[scenarioId];
  if (!def) return { ...state, activeScenarioId: null };
  const effect =
    def.choiceEffects.find((e) => e.outcomeSceneId === outcomeSceneId) ?? def.choiceEffects[0];
  if (!effect) return { ...state, activeScenarioId: null };

  const cashDelta = effect.cashDelta ?? 0;
  const repDelta = effect.reputationDelta ?? 0;
  const otpDelta = effect.otpDelta ?? 0;
  const fuelDelta = effect.fuelDeltaLiters ?? 0;

  const nextCash = state.cash + cashDelta;
  const nextRep = Math.max(0, Math.min(100, state.reputation + repDelta));
  const nextOtp = Math.max(40, Math.min(100, state.otpPercent + otpDelta));
  const nextFuelLiters = Math.max(
    0,
    Math.min(state.fuel.maxCapacityLiters, state.fuel.currentLiters + fuelDelta)
  );

  let nextTrainsets = state.trainsets;
  if (effect.repairAllLowTrains) {
    nextTrainsets = { ...state.trainsets };
    for (const [tid, ts] of Object.entries(nextTrainsets)) {
      const mEval = evaluateTrainMaintenance(ts, state.simTimeSec);
      if (ts.status === 'breakdown' || mEval.isDueOrOverdue) {
        nextTrainsets[tid] = {
          ...ts,
          condition: 100,
          wearAlertLevel: 'none',
          maintenance: createInitialTrainMaintenance(state.simTimeSec),
          status: ts.status === 'breakdown' ? 'running' : ts.status,
          timerSimSec: ts.status === 'breakdown' ? 0 : ts.timerSimSec,
        };
      }
    }
  }

  let nextRepLog = state.reputationLog ?? [];
  if (repDelta !== 0) {
    nextRepLog = addReputationEvent(
      nextRepLog,
      state.simTimeSec,
      repDelta,
      `Skenario #${def.number}: ${def.title}`,
      repDelta < 0 ? 'incident' : 'service'
    );
  }

  const nextNews = addNews(
    state.newsLog,
    state.simTimeSec,
    `Keputusan #${def.number} · ${def.title}`,
    `Dampak: ${effect.effectHint}`,
    repDelta < 0 ? 'warn' : 'good'
  );

  const resolvedState: GameState = {
    ...state,
    cash: nextCash,
    reputation: nextRep,
    otpPercent: nextOtp,
    fuel: { ...state.fuel, currentLiters: nextFuelLiters },
    trainsets: nextTrainsets,
    reputationLog: nextRepLog,
    newsLog: nextNews,
    activeScenarioId: null,
  };

  // Weather/Disruption scenarios apply real Temporary Speed Restrictions (TASPAT) + auto-reconcile GAPEKA!
  if (scenarioId === 'SC40_Longsor_Selatan' && outcomeSceneId === 'SC40_B') {
    const mountainSegIds = Object.values(state.segments)
      .filter((s) => s.grade === 'mountain')
      .map((s) => s.id);
    return applySpeedRestrictionAction(resolvedState, {
      id: `tsr_longsor_${Math.floor(state.simTimeSec)}`,
      segmentIds: mountainSegIds,
      maxSpeedKmh: 40,
      reason: 'TASPAT Longsor Jalur Selatan',
      expiresAtSimSec: state.simTimeSec + 6 * 3600,
    });
  }
  if (scenarioId === 'SC41_Banjir_Pantura' && outcomeSceneId === 'SC41_B') {
    const panturaSegIds = Object.values(state.segments)
      .filter((s) => s.grade === 'flat' && s.maxSpeedKmh >= 100)
      .slice(0, 8)
      .map((s) => s.id);
    return applySpeedRestrictionAction(resolvedState, {
      id: `tsr_banjir_${Math.floor(state.simTimeSec)}`,
      segmentIds: panturaSegIds,
      maxSpeedKmh: 45,
      reason: 'TASPAT Banjir Rob Pantura',
      expiresAtSimSec: state.simTimeSec + 6 * 3600,
    });
  }

  return resolvedState;
}

/**
 * Inspects all active routes against current speed restrictions (curves, mountain contours,
 * and active event TSRs) and automatically shifts tight turnaround / headway timings so slower
 * speed limits NEVER cause turnaround deadlocks or cyclic GAPEKA collisions!
 */
export function reconcileSchedulesForSpeedLimits(state: GameState): {
  state: GameState;
  adjustedRouteIds: string[];
} {
  const roundTo15 = (m: number) => Math.ceil(m / 15) * 15;
  const nextRoutes = { ...state.routes };
  const adjustedRouteIds: string[] = [];

  for (const [rid, route] of Object.entries(state.routes)) {
    if (!route.active || !route.schedule) continue;
    const sched = route.schedule;
    const timing = estimateRouteOneWayMinutesWithSpeedLimits(state, route);
    const effectiveOneWay = timing.speedLimitedOneWayMin;

    let changed = false;
    let nextReturnDep = sched.returnDepartureMin;
    let nextHeadway = sched.headwayMin;
    let nextTrips = sched.tripsPerDay;
    let nextCustomBlocks = sched.customTripBlocks;

    const minSafeReturn = roundTo15(sched.firstDepartureMin + effectiveOneWay + 30);
    if (nextReturnDep < sched.firstDepartureMin + effectiveOneWay + 20) {
      nextReturnDep = minSafeReturn;
      changed = true;
    }

    const effectiveTurnaround = Math.max(25, nextReturnDep - (sched.firstDepartureMin + effectiveOneWay));
    const singleCycle = effectiveOneWay * 2 + effectiveTurnaround + 20;
    const assignedTrains = Object.values(state.trainsets).filter((t) =>
      getTrainAssignedRouteIds(t).includes(rid)
    ).length;

    // For 1-train multi-trip schedules, widen headway if speed limits would make Trip k overlap Trip k+1
    if (nextTrips > 1 && assignedTrains <= 1 && nextHeadway < singleCycle) {
      const bounds = getHeadwayBoundsForTrips(nextTrips);
      const safeHeadway = Math.min(bounds.max, roundTo15(singleCycle));
      if (safeHeadway !== nextHeadway) {
        nextHeadway = safeHeadway;
        changed = true;
      }
      // Guard against cyclic midnight collision on single-train schedules
      const lastRetEnd =
        sched.firstDepartureMin +
        (nextTrips - 1) * nextHeadway +
        effectiveOneWay +
        effectiveTurnaround +
        effectiveOneWay;
      if (lastRetEnd - sched.firstDepartureMin > 1425 && nextTrips > 1) {
        nextTrips = Math.max(1, nextTrips - 1);
        changed = true;
      }
    }

    // Reconcile customTripBlocks if present
    if (nextCustomBlocks && nextCustomBlocks.length > 0) {
      const fixedBlocks = nextCustomBlocks.map((cb) => {
        const minRet = roundTo15(cb.outboundStartMin + effectiveOneWay + 25);
        const retAdj =
          cb.returnStartMin < cb.outboundStartMin + effectiveOneWay + 20 &&
          cb.returnStartMin + 1440 - (cb.outboundStartMin + effectiveOneWay) > 720
            ? minRet
            : cb.returnStartMin;
        if (retAdj !== cb.returnStartMin) changed = true;
        return { ...cb, returnStartMin: retAdj };
      });
      nextCustomBlocks = fixedBlocks;
    }

    if (changed) {
      adjustedRouteIds.push(rid);
      nextRoutes[rid] = {
        ...route,
        turnaroundMin: effectiveTurnaround,
        schedule: {
          ...sched,
          returnDepartureMin: nextReturnDep,
          headwayMin: nextHeadway,
          tripsPerDay: nextTrips,
          ...(nextCustomBlocks ? { customTripBlocks: nextCustomBlocks } : {}),
        },
      };
    }
  }

  if (adjustedRouteIds.length === 0) {
    return { state, adjustedRouteIds };
  }

  return {
    state: {
      ...state,
      routes: nextRoutes,
    },
    adjustedRouteIds,
  };
}

/**
 * Registers a Temporary Speed Restriction (TASPAT) on specific track segments and immediately
 * reconciles affected GAPEKA schedules to prevent turnaround or cyclic schedule conflicts.
 */
export function applySpeedRestrictionAction(
  state: GameState,
  restriction: TemporarySpeedRestriction
): GameState {
  const existing = (state.speedRestrictions ?? []).filter(
    (t) => t.id !== restriction.id && t.expiresAtSimSec > state.simTimeSec
  );
  const withTsr: GameState = {
    ...state,
    speedRestrictions: [...existing, restriction],
  };

  const { state: reconciled, adjustedRouteIds } = reconcileSchedulesForSpeedLimits(withTsr);
  const adjNote =
    adjustedRouteIds.length > 0
      ? ` ${adjustedRouteIds.length} jadwal relasi otomatis disesuaikan agar bebas bentrok.`
      : '';

  return {
    ...reconciled,
    newsLog: addNews(
      reconciled.newsLog,
      reconciled.simTimeSec,
      `${restriction.reason} (${restriction.maxSpeedKmh} km/j)`,
      `Pembatasan kecepatan sementara aktif di ${restriction.segmentIds.length || 'seluruh'} petak.${adjNote}`,
      'warn'
    ),
  };
}

// ============================================================================
// SANDBOX / CHEAT ACTIONS (CASH, TIME SKIP, FUEL, REPAIR, UNLOCK NETWORK)
// ============================================================================

export function cheatAddCashAction(state: GameState, amountRp: number): GameState {
  const safeAmt = Math.round(amountRp);
  if (!Number.isFinite(safeAmt) || safeAmt <= 0) return state;
  const labelM = safeAmt >= 1_000_000_000_000
    ? `Rp ${(safeAmt / 1_000_000_000_000).toFixed(1)} T`
    : `Rp ${(safeAmt / 1_000_000_000).toFixed(1)} M`;
  return {
    ...state,
    cash: state.cash + safeAmt,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Sandbox Cheat: Kas +${labelM}`,
      `Saldo kas perusahaan ditambah instan sebesar ${labelM}.`,
      'good'
    ),
  };
}

/** Fast-forwards simulation time accurately in 60-second sim chunks */
export function cheatAdvanceTimeAction(
  state: GameState,
  minutes: number,
  nowRealMs = Date.now()
): GameState {
  const safeMin = Math.max(1, Math.min(1440, Math.round(minutes)));
  const totalSimSec = safeMin * 60;
  let cur = state;
  let remaining = totalSimSec;
  const stepSec = 60;
  while (remaining > 0) {
    const dt = Math.min(stepSec, remaining);
    cur = tickSimulation(cur, dt, nowRealMs, false).state;
    remaining -= dt;
  }
  const label = safeMin >= 60 ? `${(safeMin / 60).toFixed(safeMin % 60 === 0 ? 0 : 1)} jam` : `${safeMin} menit`;
  return {
    ...cur,
    newsLog: addNews(
      cur.newsLog,
      cur.simTimeSec,
      `Percepat Waktu: +${label}`,
      `Simulasi dipercepat ${label} ke ${formatSimClock(cur.simTimeSec).hhmm} WIB (Hari ${formatSimClock(cur.simTimeSec).day}).`,
      'info'
    ),
  };
}

export function cheatRefillAllFuelAction(state: GameState): GameState {
  const nextTrainsets: Record<string, Trainset> = {};
  for (const [id, ts] of Object.entries(state.trainsets)) {
    nextTrainsets[id] = {
      ...ts,
      fuelLiters: getLocoFuelCapacityL(ts.locoSpecId),
      ...(ts.status === 'waiting_fuel' ? { status: 'running' as const } : {}),
    };
  }
  return {
    ...state,
    fuel: {
      ...state.fuel,
      currentLiters: state.fuel.maxCapacityLiters,
    },
    trainsets: nextTrainsets,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      'Sandbox Cheat: BBM Depo & Lokomotif Penuh 100%',
      'Tangki solar depo dan seluruh tangki lokomotif telah diisi penuh secara gratis.',
      'good'
    ),
  };
}

export function cheatRepairAllTrainsAction(state: GameState): GameState {
  const nextTrainsets: Record<string, Trainset> = {};
  for (const [id, ts] of Object.entries(state.trainsets)) {
    nextTrainsets[id] = {
      ...ts,
      condition: 100,
      activeDutyHours: 0,
      wearAlertLevel: 'none',
      breakdownFixCost: 0,
      maintenance: createInitialTrainMaintenance(state.simTimeSec),
      ...(ts.status === 'breakdown' || ts.status === 'maintenance'
        ? { status: ts.routeId ? ('boarding' as const) : ('parked' as const), timerSimSec: ts.routeId ? 10 : 0 }
        : {}),
    };
  }
  return {
    ...state,
    trainsets: nextTrainsets,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      'Sandbox Cheat: Semua Armada Prima (Siklus Perawatan Reset)',
      'Seluruh rangkaian telah di-reset ke kondisi prima (Habis Dinas, P1–P12, & PA Balai Yasa segar) dan bebas mogok.',
      'good'
    ),
  };
}

export function cheatUnlockAllNetworkAction(state: GameState): GameState {
  const nextStations: Record<string, Station> = {};
  for (const [id, st] of Object.entries(state.stations)) {
    nextStations[id] = { ...st, unlocked: true };
  }
  const nextSegments: Record<string, TrackSegment> = {};
  for (const [id, seg] of Object.entries(state.segments)) {
    nextSegments[id] = { ...seg, unlocked: true };
  }
  const nextBalaiYasa = ensureBalaiYasaMap(state);
  for (const id of Object.keys(nextBalaiYasa)) {
    nextBalaiYasa[id] = { ...nextBalaiYasa[id], unlocked: true };
  }
  const nextState: GameState = {
    ...state,
    stations: nextStations,
    segments: nextSegments,
    balaiYasa: nextBalaiYasa,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      'Sandbox Cheat: Seluruh Rel & 6 Balai Yasa Terbuka!',
      `Semua ${Object.keys(nextStations).length} stasiun, ${Object.keys(nextSegments).length} ruas rel, & 6 Balai Yasa siap dioperasikan.`,
      'good'
    ),
  };
  return {
    ...nextState,
    staff: syncStaffQuotaToNeeds(nextState),
  };
}

export interface RouteFinancialReport {
  routeId: string;
  routeName: string;
  routeColor: string;
  corridorCode: string;
  distanceKm: number;
  assignedTrainCount: number;
  tripsPerDay: number;
  loadFactorPct: number;
  estDailyRevenue: number;
  estDailyFuelCost: number;
  estDailyTacCost: number;
  estDailyCrewCost: number;
  estDailyMaintCost: number;
  estDailyInfraCost: number;
  estDailyTotalCost: number;
  estDailyProfit: number;
  marginPct: number;
  /** Rasio Operasional (OPEX / Pendapatan × 100%) */
  bopoPct: number;
  /** Break-Even Load Factor (%) */
  belfPct: number;
  /** Revenue per Available Seat-Km (Rp) */
  raskRp: number;
  /** Cost per Available Seat-Km (Rp) */
  caskRp: number;
  /** Estimated trainset CapEx payback period in sim days (null if unprofitable) */
  estPaybackDays: number | null;
  /** Seat-weighted Generation Yield multiplier across assigned trainsets */
  avgYieldMult: number;
  profitStatus: 'untung' | 'tipis' | 'rugi' | 'nonaktif';
  todayRevenue: number;
  todayCost: number;
  todayProfit: number;
  lifetimeRevenue: number;
  lifetimeTrackedCost: number;
  lifetimePassengers: number;
  dynamicDemandMult: number;
  demandWindowLabel: string;
}

export interface NetworkFinancialAnalysis {
  todayIn: number;
  todayOut: number;
  todayNet: number;
  todayBreakdown: {
    ticket: number;
    dining: number;
    pso: number;
    freight: number;
    govSubsidy: number;
    fuel: number;
    electricity: number;
    tac: number;
    staff: number;
    maintenance: number;
    infraUpkeep: number;
    loanInterest: number;
  };
  estDailyRevenue: number;
  estDailyFuelCost: number;
  estDailyElectricityCost: number;
  estDailyTacCost: number;
  estDailyCrewCost: number;
  estDailyMaintCost: number;
  estDailyInfraUpkeepCost: number;
  estDailyLoanInterestCost: number;
  estDailyCost: number;
  estDailyProfit: number;
  estDailyMarginPct: number;
  /** Network-wide Operating Ratio (OPEX / Revenue × 100%) */
  networkBopoPct: number;
  /** Network-wide Break-Even Load Factor (%) */
  networkBelfPct: number;
  /** Network Revenue per Available Seat-Km (Rp) */
  networkRaskRp: number;
  /** Network Cost per Available Seat-Km (Rp) */
  networkCaskRp: number;
  infraUpkeep: InfraUpkeepBreakdown;
  creditProfile: CreditProfile;
  profitableCount: number;
  thinMarginCount: number;
  lossCount: number;
  inactiveCount: number;
  routes: RouteFinancialReport[];
}

/**
 * Evaluates company-wide and per-route profitability (daily projected P&L + actual recorded ledger)
 * including exact cost breakdown: BBM Solar, Akses Rel (TAC), Gaji Kru, Perawatan/Kabin,
 * Upkeep Prasarana Tetap, Beban Bunga Kredit, serta KPI Eksekutif (BOPO, BELF, RASK/CASK, ROI).
 */
const networkFinancialAnalysisCache = new WeakMap<GameState, NetworkFinancialAnalysis>();

export function computeNetworkFinancialAnalysis(state: GameState): NetworkFinancialAnalysis {
  const cached = networkFinancialAnalysisCache.get(state);
  if (cached) return cached;
  const result = computeNetworkFinancialAnalysisUncached(state);
  networkFinancialAnalysisCache.set(state, result);
  return result;
}

function computeNetworkFinancialAnalysisUncached(state: GameState): NetworkFinancialAnalysis {
  const f = state.finance;
  const infraUpkeep = computeDailyInfrastructureUpkeep(state);
  const creditProfile = evaluateCreditProfile(state);
  const banking = ensureBankingState(state);
  const estDailyLoanInterestCost = banking.loans.reduce(
    (s, l) => s + Math.round(l.principalRemaining * (l.dailyRatePct / 100)),
    0
  );

  const todayGovSubsidy = Math.round(f.todayGovSubsidyRevenue ?? 0);
  const todayFreight = Math.round(f.todayFreightRevenue ?? 0);
  const todayIn =
    f.todayTicketRevenue + f.todayDiningRevenue + f.todayPsoRevenue + todayFreight + todayGovSubsidy;
  const todayInfra = Math.round(f.todayInfraUpkeepCost ?? 0);
  const todayCabin = Math.round(f.todayCabinOpexCost ?? 0);
  const todayLoanInt = Math.round(f.todayLoanInterestCost ?? 0);
  const todayElectricity = Math.round(f.todayElectricityCost ?? 0);
  const todayOut =
    f.todayFuelSpend +
    todayElectricity +
    f.todayStaffCost +
    f.todayTrackAccessCost +
    f.todayMaintenanceCost +
    todayCabin +
    todayInfra +
    todayLoanInt +
    (f.todayCompensationCost ?? 0);
  const todayNet = todayIn - todayOut;

  const allTrainsets = Object.values(state.trainsets);
  const activeTrainsets = allTrainsets.filter(
    (t) =>
      getTrainAssignedRouteIds(t).some((rid) => Boolean(state.routes[rid]?.active)) &&
      t.status !== 'parked'
  );
  const totalActiveTrains = Math.max(1, activeTrainsets.length);
  const dailyPayroll = getDailyStaffPayroll(state);
  const bulkFuelDiscount = state.fuel.currentLiters >= state.fuel.maxCapacityLiters * 0.45 ? 0.92 : 1.0;

  const reports: RouteFinancialReport[] = [];
  const segmentMemo: SegmentBoardingMemo = new Map();
  let totalNetworkAsk = 0;

  for (const r of Object.values(state.routes)) {
    const origCode = state.stations[r.stationIds[0]]?.code ?? r.stationIds[0] ?? '—';
    const destCode =
      state.stations[r.stationIds[r.stationIds.length - 1]]?.code ??
      r.stationIds[r.stationIds.length - 1] ??
      '—';
    const corridorCode = `${origCode}↔${destCode}`;

    const assignedTrains = allTrainsets.filter(
      (t) => getTrainAssignedRouteIds(t).includes(r.id) && t.status !== 'parked'
    );
    const blocks = computeScheduleBlocks(r, state.stations);
    const tripsPerDay = Math.max(1, blocks.length);

    const { revenue: todayRevenue, cost: todayCost } = getRouteFinanceDay(r, state.lastDailySettlementDay);
    const todayProfit = todayRevenue - todayCost;
    const lifetimeTrackedCost = Math.round(
      (r.totalFuelCost ?? 0) + (r.totalTrackAccessCost ?? 0) + (r.totalMaintenanceCost ?? 0) + (r.totalCompensationCost ?? 0)
    );

    const dynDemand = evaluateRouteDynamicDemand(state, r, r.segmentIds[0], state.simTimeSec);

    if (!r.active || assignedTrains.length === 0 || r.segmentIds.length === 0) {
      reports.push({
        routeId: r.id,
        routeName: r.name,
        routeColor: r.color,
        corridorCode,
        distanceKm: r.totalDistanceKm,
        assignedTrainCount: assignedTrains.length,
        tripsPerDay,
        loadFactorPct: r.lastLoadFactorPct ?? 0,
        estDailyRevenue: 0,
        estDailyFuelCost: 0,
        estDailyTacCost: 0,
        estDailyCrewCost: 0,
        estDailyMaintCost: 0,
        estDailyInfraCost: 0,
        estDailyTotalCost: 0,
        estDailyProfit: 0,
        marginPct: 0,
        bopoPct: 0,
        belfPct: 0,
        raskRp: 0,
        caskRp: 0,
        estPaybackDays: null,
        avgYieldMult: 1,
        profitStatus: 'nonaktif',
        todayRevenue,
        todayCost,
        todayProfit,
        lifetimeRevenue: Math.round(r.totalRevenue),
        lifetimeTrackedCost,
        lifetimePassengers: r.totalPassengers,
        dynamicDemandMult: dynDemand.totalMultiplier,
        demandWindowLabel: dynDemand.windowLabel,
      });
      continue;
    }

    const legsPerDay = tripsPerDay * 2;
    let avgLegRevenue = 0;
    let avgLegFuel = 0;
    let avgLegTac = 0;
    let avgLegMaint = 0;
    let avgLfSum = 0;
    let avgSeatsSum = 0;
    let avgYieldSum = 0;
    let assignedCapexSum = 0;

    for (const ts of assignedTrains) {
      const metrics = computeConsistMetrics(ts.locoSpecId, ts.carriageSpecIds);
      const econProf = getConsistEconomicsProfile(ts.carriageSpecIds);
      avgSeatsSum += metrics.totalSeats;
      avgYieldSum += econProf.avgYieldMult;
      const locoPrice = LOCO_CATALOG[ts.locoSpecId]?.purchasePrice ?? 4_800_000_000;
      const carsPrice = ts.carriageSpecIds.reduce(
        (s, cid) => s + (CARRIAGE_CATALOG[cid]?.purchasePrice ?? 1_250_000_000),
        0
      );
      assignedCapexSum += locoPrice + carsPrice;

      let tsLegRev = 0;
      let tsLegFuel = 0;
      let tsLegTac = 0;
      let tsLegMaint = 0;
      let tsSegLfAcc = 0;
      let segCount = 0;

      for (const segId of r.segmentIds) {
        const seg = state.segments[segId];
        if (!seg) continue;
        const boarding = estimateSegmentBoarding(state, ts, r, segId, seg.distanceKm, segmentMemo);
        tsLegRev += boarding.ticketRevenue + boarding.diningRevenue + (boarding.commuterPsoRevenue ?? 0);
        const tacDisc = getGovSegmentTacDiscountRatio(state, segId);
        const isEmuTs = Boolean(metrics.isElectricEmu);
        tsLegTac += Math.round(
          calculateTrackAccessCharge(seg.distanceKm, metrics.totalWeightTons, isEmuTs) *
            FINANCIAL_CYCLE_DAYS *
            (1 - tacDisc)
        );
        if (isEmuTs) {
          tsLegFuel += computeEmuSegmentElectricityCost(
            seg.distanceKm,
            metrics.electricityKwhPerKm ?? 8.5
          ).costRp;
        } else {
          const liters = Math.ceil(seg.distanceKm * metrics.fuelPerKmL);
          tsLegFuel +=
            liters * state.fuel.marketPricePerLiter +
            Math.round(liters * state.fuel.marketPricePerLiter * (FINANCIAL_CYCLE_DAYS - 1) * bulkFuelDiscount);
        }

        const isMountain = seg.grade === 'mountain';
        tsLegMaint +=
          estimateSegmentMaintenanceCostRp(ts.locoSpecId, seg.distanceKm, isMountain) +
          boarding.cabinOpexCost;
        tsSegLfAcc += boarding.loadFactorRatio;
        segCount++;
      }

      avgLegRevenue += tsLegRev;
      avgLegFuel += tsLegFuel;
      avgLegTac += tsLegTac;
      avgLegMaint += tsLegMaint;
      avgLfSum += segCount > 0 ? tsSegLfAcc / segCount : 0;
    }

    const nTrains = assignedTrains.length;
    const estDailyRevenue = Math.round((avgLegRevenue / nTrains) * legsPerDay);
    const estDailyFuelCost = Math.round((avgLegFuel / nTrains) * legsPerDay);
    const estDailyTacCost = Math.round((avgLegTac / nTrains) * legsPerDay);
    const estDailyMaintCost = Math.round((avgLegMaint / nTrains) * legsPerDay);

    // Proportional share of daily staff payroll & infra upkeep based on assigned trainsets
    let trainShareUnits = 0;
    for (const ts of assignedTrains) {
      const routeCount = Math.max(
        1,
        getTrainAssignedRouteIds(ts).filter((rid) => Boolean(state.routes[rid]?.active)).length
      );
      trainShareUnits += 1 / routeCount;
    }
    const estDailyCrewCost = Math.round((dailyPayroll / totalActiveTrains) * trainShareUnits);
    const estRouteInfraShare = Math.round((infraUpkeep.total / totalActiveTrains) * trainShareUnits);
    const estDailyTotalCost =
      estDailyFuelCost + estDailyTacCost + estDailyCrewCost + estDailyMaintCost + estRouteInfraShare;
    const estDailyProfit = estDailyRevenue - estDailyTotalCost;
    const marginPct =
      estDailyRevenue > 0
        ? Math.round((estDailyProfit / estDailyRevenue) * 100)
        : estDailyTotalCost > 0
          ? -100
          : 0;
    const bopoPct =
      estDailyRevenue > 0
        ? Math.min(999, Math.round((estDailyTotalCost / estDailyRevenue) * 100))
        : estDailyTotalCost > 0
          ? 100
          : 0;

    const avgLf = Math.max(0.05, avgLfSum / nTrains);
    const fullRevAt100 = estDailyRevenue / avgLf;
    const belfPct =
      fullRevAt100 > 0 ? Math.min(200, Math.round((estDailyTotalCost / fullRevAt100) * 100)) : 100;

    const avgSeats = avgSeatsSum / nTrains;
    const routeAsk = Math.max(1, avgSeats * Math.max(10, r.totalDistanceKm) * legsPerDay * FINANCIAL_CYCLE_DAYS);
    totalNetworkAsk += routeAsk;
    const raskRp = Math.round(estDailyRevenue / routeAsk);
    const caskRp = Math.round(estDailyTotalCost / routeAsk);
    const estPaybackDays =
      estDailyProfit > 0 ? Number((assignedCapexSum / estDailyProfit).toFixed(1)) : null;

    const profitStatus: RouteFinancialReport['profitStatus'] =
      estDailyProfit < 0 ? 'rugi' : marginPct < 18 ? 'tipis' : 'untung';

    reports.push({
      routeId: r.id,
      routeName: r.name,
      routeColor: r.color,
      corridorCode,
      distanceKm: r.totalDistanceKm,
      assignedTrainCount: nTrains,
      tripsPerDay,
      loadFactorPct:
        r.lastLoadFactorPct !== undefined
          ? r.lastLoadFactorPct
          : Math.round((avgLfSum / nTrains) * 100),
      estDailyRevenue,
      estDailyFuelCost,
      estDailyTacCost,
      estDailyCrewCost,
      estDailyMaintCost,
      estDailyInfraCost: estRouteInfraShare,
      estDailyTotalCost,
      estDailyProfit,
      marginPct,
      bopoPct,
      belfPct,
      raskRp,
      caskRp,
      estPaybackDays,
      avgYieldMult: Number((avgYieldSum / nTrains).toFixed(2)),
      profitStatus,
      todayRevenue,
      todayCost,
      todayProfit,
      lifetimeRevenue: Math.round(r.totalRevenue),
      lifetimeTrackedCost,
      lifetimePassengers: r.totalPassengers,
      dynamicDemandMult: dynDemand.totalMultiplier,
      demandWindowLabel: dynDemand.windowLabel,
    });
  }

  // Default sort: highest estimated daily profit first (inactive routes at bottom)
  reports.sort((a, b) => {
    if (a.profitStatus === 'nonaktif' && b.profitStatus !== 'nonaktif') return 1;
    if (a.profitStatus !== 'nonaktif' && b.profitStatus === 'nonaktif') return -1;
    return b.estDailyProfit - a.estDailyProfit;
  });

  const estDailyRevenue = reports.reduce((s, r) => s + r.estDailyRevenue, 0);
  const estDailyElectricityCost = reports.reduce((s, r) => {
    const route = state.routes[r.routeId];
    return isCommuterRoute(route) ? s + r.estDailyFuelCost : s;
  }, 0);
  const estDailyFuelCost = reports.reduce((s, r) => {
    const route = state.routes[r.routeId];
    return isCommuterRoute(route) ? s : s + r.estDailyFuelCost;
  }, 0);
  const estDailyTacCost = reports.reduce((s, r) => s + r.estDailyTacCost, 0);
  const estDailyCrewCost =
    reports.some((r) => r.profitStatus !== 'nonaktif')
      ? reports.reduce((s, r) => s + r.estDailyCrewCost, 0)
      : dailyPayroll;
  const estDailyMaintCost = reports.reduce((s, r) => s + r.estDailyMaintCost, 0);
  const estDailyInfraUpkeepCost = infraUpkeep.total;
  const estDailyCost =
    estDailyFuelCost +
    estDailyElectricityCost +
    estDailyTacCost +
    estDailyCrewCost +
    estDailyMaintCost +
    estDailyInfraUpkeepCost +
    estDailyLoanInterestCost;
  const estDailyProfit = estDailyRevenue - estDailyCost;
  const estDailyMarginPct =
    estDailyRevenue > 0
      ? Math.round((estDailyProfit / estDailyRevenue) * 100)
      : estDailyCost > 0
        ? -100
        : 0;
  const networkBopoPct =
    estDailyRevenue > 0
      ? Math.min(999, Math.round((estDailyCost / estDailyRevenue) * 100))
      : estDailyCost > 0
        ? 100
        : 0;

  const activeReports = reports.filter((r) => r.profitStatus !== 'nonaktif');
  const avgNetworkLf =
    activeReports.length > 0
      ? Math.max(0.05, activeReports.reduce((s, r) => s + r.loadFactorPct, 0) / activeReports.length / 100)
      : 0.8;
  const fullNetRev100 = estDailyRevenue / avgNetworkLf;
  const networkBelfPct =
    fullNetRev100 > 0 ? Math.min(200, Math.round((estDailyCost / fullNetRev100) * 100)) : 0;
  const networkRaskRp = totalNetworkAsk > 0 ? Math.round(estDailyRevenue / totalNetworkAsk) : 0;
  const networkCaskRp = totalNetworkAsk > 0 ? Math.round(estDailyCost / totalNetworkAsk) : 0;

  return {
    todayIn,
    todayOut,
    todayNet,
    todayBreakdown: {
      ticket: Math.round(f.todayTicketRevenue),
      dining: Math.round(f.todayDiningRevenue),
      pso: Math.round(f.todayPsoRevenue),
      freight: todayFreight,
      govSubsidy: todayGovSubsidy,
      fuel: Math.round(f.todayFuelSpend),
      electricity: todayElectricity,
      tac: Math.round(f.todayTrackAccessCost),
      staff: Math.round(f.todayStaffCost),
      maintenance: Math.round(f.todayMaintenanceCost + todayCabin),
      infraUpkeep: todayInfra,
      loanInterest: todayLoanInt,
    },
    estDailyRevenue,
    estDailyFuelCost,
    estDailyElectricityCost,
    estDailyTacCost,
    estDailyCrewCost,
    estDailyMaintCost,
    estDailyInfraUpkeepCost,
    estDailyLoanInterestCost,
    estDailyCost,
    estDailyProfit,
    estDailyMarginPct,
    networkBopoPct,
    networkBelfPct,
    networkRaskRp,
    networkCaskRp,
    infraUpkeep,
    creditProfile,
    profitableCount: reports.filter((r) => r.profitStatus === 'untung').length,
    thinMarginCount: reports.filter((r) => r.profitStatus === 'tipis').length,
    lossCount: reports.filter((r) => r.profitStatus === 'rugi').length,
    inactiveCount: reports.filter((r) => r.profitStatus === 'nonaktif').length,
    routes: reports,
  };
}

export type FinanceTimelineRange = '24H' | '7H' | '30H' | 'ALL';

export interface FinancialChartPoint {
  key: string;
  label: string;
  revenue: number;
  cost: number;
  netProfit: number;
  marginPct: number;
  cash: number;
  isLive?: boolean;
  isProjected?: boolean;
}

export interface FinancialPerformanceSeries {
  range: FinanceTimelineRange;
  points: FinancialChartPoint[];
  periodRevenue: number;
  periodCost: number;
  periodNet: number;
  periodMarginPct: number;
  deltaVsPrevPct: number | null;
  projectedDailyNet: number;
}

function calcMarginPct(rev: number, net: number, cost: number): number {
  if (rev > 0) return Math.round((net / rev) * 100);
  if (cost > 0) return -100;
  return 0;
}

/**
 * Builds consulting-grade time-series financial performance data for 24H, 7H, 30H, or ALL timelines.
 */
export function buildFinancialPerformanceSeries(
  state: GameState,
  range: FinanceTimelineRange
): FinancialPerformanceSeries {
  const analysis = computeNetworkFinancialAnalysis(state);
  const clk = formatSimClock(state.simTimeSec);
  const todayRev = analysis.todayIn;
  const todayCost = analysis.todayOut;
  const todayNet = analysis.todayNet;
  const dailyHistory = state.finance.dailyHistory ?? [];
  const intradayHistory = state.finance.intradayHistory ?? [];

  let points: FinancialChartPoint[] = [];

  if (range === '24H') {
    const basePoints: FinancialChartPoint[] = intradayHistory.map((p, idx) => ({
      key: `intra_${p.simTimeSec}_${idx}`,
      label: p.label,
      revenue: p.revenue,
      cost: p.cost,
      netProfit: p.netProfit,
      marginPct: calcMarginPct(p.revenue, p.netProfit, p.cost),
      cash: p.cash,
    }));

    // Ensure a clean 00:00 anchor if intraday history just started
    if (basePoints.length === 0) {
      basePoints.push({
        key: 'intra_start',
        label: '00:00',
        revenue: 0,
        cost: 0,
        netProfit: 0,
        marginPct: 0,
        cash: Math.round(state.cash - todayNet),
      });
    }

    // Append current live reading
    const lastLabel = basePoints[basePoints.length - 1]?.label;
    if (lastLabel !== clk.hhmm) {
      basePoints.push({
        key: 'intra_live',
        label: `${clk.hhmm}*`,
        revenue: todayRev,
        cost: todayCost,
        netProfit: todayNet,
        marginPct: calcMarginPct(todayRev, todayNet, todayCost),
        cash: Math.round(state.cash),
        isLive: true,
      });
    } else {
      basePoints[basePoints.length - 1] = {
        ...basePoints[basePoints.length - 1],
        label: `${clk.hhmm}*`,
        revenue: todayRev,
        cost: todayCost,
        netProfit: todayNet,
        marginPct: calcMarginPct(todayRev, todayNet, todayCost),
        cash: Math.round(state.cash),
        isLive: true,
      };
    }

    // Add projected end-of-day run-rate marker when routes exist
    if (analysis.estDailyRevenue > 0 || analysis.estDailyCost > 0) {
      basePoints.push({
        key: 'intra_proj',
        label: 'Est.24H',
        revenue: analysis.estDailyRevenue,
        cost: analysis.estDailyCost,
        netProfit: analysis.estDailyProfit,
        marginPct: analysis.estDailyMarginPct,
        cash: Math.round(state.cash + (analysis.estDailyProfit - todayNet)),
        isProjected: true,
      });
    }

    points = basePoints;
  } else {
    const slicedDaily =
      range === '7H'
        ? dailyHistory.slice(-6)
        : range === '30H'
          ? dailyHistory.slice(-29)
          : dailyHistory;

    const histPoints: FinancialChartPoint[] = slicedDaily.map((d) => ({
      key: `day_${d.day}`,
      label: `H${d.day}`,
      revenue: d.revenue,
      cost: d.cost,
      netProfit: d.netProfit,
      marginPct: calcMarginPct(d.revenue, d.netProfit, d.cost),
      cash: d.cashEnd,
    }));

    // Append live current day
    histPoints.push({
      key: `day_${clk.day}_live`,
      label: `H${clk.day}*`,
      revenue: todayRev,
      cost: todayCost,
      netProfit: todayNet,
      marginPct: calcMarginPct(todayRev, todayNet, todayCost),
      cash: Math.round(state.cash),
      isLive: true,
    });

    // If still on Day 1–2, append projected next-day run-rate so chart shows clear trend immediately
    if (histPoints.length < 3 && (analysis.estDailyRevenue > 0 || analysis.estDailyCost > 0)) {
      histPoints.push({
        key: `day_${clk.day + 1}_proj`,
        label: `Est.H${clk.day + 1}`,
        revenue: analysis.estDailyRevenue,
        cost: analysis.estDailyCost,
        netProfit: analysis.estDailyProfit,
        marginPct: analysis.estDailyMarginPct,
        cash: Math.round(state.cash + analysis.estDailyProfit),
        isProjected: true,
      });
    }

    points = histPoints;
  }

  // Aggregate period totals (for 24H, cumulative live reading; for multi-day, sum of actual points)
  const actualPoints = points.filter((p) => !p.isProjected);
  let periodRevenue = 0;
  let periodCost = 0;
  if (range === '24H') {
    const latest = actualPoints[actualPoints.length - 1];
    periodRevenue = latest?.revenue ?? todayRev;
    periodCost = latest?.cost ?? todayCost;
  } else {
    periodRevenue = actualPoints.reduce((s, p) => s + p.revenue, 0);
    periodCost = actualPoints.reduce((s, p) => s + p.cost, 0);
  }
  const periodNet = periodRevenue - periodCost;
  const periodMarginPct = calcMarginPct(periodRevenue, periodNet, periodCost);

  // Delta vs previous point (trend %)
  let deltaVsPrevPct: number | null = null;
  if (actualPoints.length >= 2) {
    const cur = actualPoints[actualPoints.length - 1].netProfit;
    const prev = actualPoints[actualPoints.length - 2].netProfit;
    if (Math.abs(prev) >= 1_000_000) {
      deltaVsPrevPct = Math.round(((cur - prev) / Math.abs(prev)) * 100);
    }
  }

  return {
    range,
    points,
    periodRevenue,
    periodCost,
    periodNet,
    periodMarginPct,
    deltaVsPrevPct,
    projectedDailyNet: analysis.estDailyProfit,
  };
}

// ============================================================================
// ADVANCED OPERATIONS: FINANCIAL POLICY, BLB/HAZARD REROUTE, MULTI-NR,
// ACCIDENT SANTUNAN, BB FLOOD LOCO & TERMINUS LOCOMOTIVE SWAP (6H REPAIR)
// ============================================================================

export function updateFinancialPolicyAction(
  state: GameState,
  patch: Partial<FinancialPolicySettings>
): GameState {
  const nextPolicy: FinancialPolicySettings = {
    ...getFinancialPolicy(state),
    ...patch,
  };
  return {
    ...state,
    financialPolicy: nextPolicy,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      'Kebijakan Keuangan Diperbarui',
      `Refund batal ${nextPolicy.cancelRefundPct}% • Ubah jadwal ${nextPolicy.scheduleChangeRefundPct}% • Delay snack ≥${nextPolicy.delaySnackMinHours}j / makan ≥${nextPolicy.delayMealMinHours}j / refund ≥${nextPolicy.delayFullRefundMinHours}j.`,
      'info'
    ),
  };
}

/**
 * Resolves passengers stranded on a train in BLB or severe delay (>2h) at a station:
 * - 'transfer': Moves compatible OD groups onto a substitute train (unmatched/declining get 100% refund + 75% bus)
 * - 'refund_bus': Gives 100% ticket refund + 75% OD bus ticket to all passengers
 */
export function resolveStationBlbPassengersAction(
  state: GameState,
  trainsetId: string,
  mode: 'transfer' | 'refund_bus',
  targetTrainsetId?: string
): GameState {
  const train = state.trainsets[trainsetId];
  if (!train) return state;

  const plan = evaluateStationPassengerTransfer(state, train, mode, targetTrainsetId);
  const nextTrainsets = { ...state.trainsets };
  nextTrainsets[trainsetId] = {
    ...train,
    passengerManifest: [],
    passengersOnboard: { economy: 0, executive: 0, luxury: 0 },
    blbPendingPaxResolution: false,
  };

  if (plan.targetTrainId && plan.remainingManifestOnTarget.length > 0) {
    const tgt = nextTrainsets[plan.targetTrainId];
    if (tgt) {
      const merged = [...(tgt.passengerManifest ?? []), ...plan.remainingManifestOnTarget];
      const sum = summarizeManifestCounts(merged);
      nextTrainsets[plan.targetTrainId] = {
        ...tgt,
        passengerManifest: merged,
        passengersOnboard: {
          economy: sum.economy,
          executive: sum.executive,
          luxury: sum.luxury,
        },
      };
    }
  }

  const routes = { ...state.routes };
  if (train.routeId && routes[train.routeId] && plan.totalCost > 0) {
    routes[train.routeId] = { ...routes[train.routeId] };
    recordRouteCompensation(routes[train.routeId], plan.totalCost);
  }
  return {
    ...state,
    cash: state.cash - plan.totalCost,
    finance: {
      ...state.finance,
      todayCompensationCost: (state.finance.todayCompensationCost ?? 0) + plan.totalCost,
    },
    routes,
    trainsets: nextTrainsets,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      mode === 'transfer'
        ? `Alih Sarana Penumpang: ${train.name}`
        : `Kompensasi Tiket & Bus: ${train.name}`,
      mode === 'transfer'
        ? `${plan.transferredCount} pnp dialihkan ke ${plan.targetTrainName ?? 'KA lain'}${
            plan.busAndRefundCount > 0
              ? `; ${plan.busAndRefundCount} pnp (relasi tidak cocok/menolak) mendapat refund + bus 75% Rp ${(plan.totalCost / 1_000_000).toFixed(1)} jt.`
              : '.'
          }`
        : `${plan.busAndRefundCount} pnp menerima refund 100% + tiket bus 75% (Rp ${(plan.totalCost / 1_000_000).toFixed(1)} jt).`,
      'info'
    ),
  };
}

/**
 * Triggers an unexpected Track Hazard (Flood, 12h Landslide, 1h Earthquake, Crossing Vehicle, or Derailment).
 */
export function triggerTrackHazardAction(
  state: GameState,
  kind: TrackHazardKind,
  segmentId?: string
): GameState {
  const unlockedSegs = Object.values(state.segments).filter((s) => s.unlocked);
  const seg =
    (segmentId ? state.segments[segmentId] : undefined) ??
    unlockedSegs[Math.floor(state.simTimeSec) % Math.max(1, unlockedSegs.length)];
  if (!seg) return state;

  const hzId = `HZ_${kind.toUpperCase()}_${seg.id}_${Math.floor(state.simTimeSec)}`;
  const isEarthquake = kind === 'earthquake';
  const workHours =
    kind === 'landslide'
      ? 12
      : kind === 'derailment'
        ? 18
        : kind === 'collision'
          ? 14
          : kind === 'flood'
            ? 8
            : kind === 'crossing_vehicle'
              ? 3
              : 1;

  const titles: Record<TrackHazardKind, string> = {
    flood: `Banjir Rel ${seg.name}`,
    landslide: `Longsoran Tebing ${seg.name}`,
    crossing_vehicle: `Kendaraan Terobos Palang ${seg.name}`,
    earthquake: `Gempa Bumi — Inspeksi Jalur 1 Jam`,
    derailment: `Anjlokan Sarana ${seg.name}`,
    collision: `Tabrakan Sarana ${seg.name}`,
    laa_power_outage: `Gangguan Gardu Traksi LAA 1500V (${seg.name})`,
  };
  const summaries: Record<TrackHazardKind, string> = {
    flood: `Genangan banjir merendam ${seg.name}. Alihkan rute atau kerahkan Lokomotif BB (tahan banjir)!`,
    landslide: `Longsor menutup petak ${seg.name}. Kirim Kereta Penolong (NR) untuk pembersihan 12 jam.`,
    crossing_vehicle: `Kendaraan menerobos palang perlintasan di ${seg.name}. Evakuasi jalur diperlukan.`,
    earthquake: `Seluruh kereta di petak terdampak berhenti luar biasa 1 jam untuk pemeriksaan jalur petugas stasiun.`,
    derailment: `Rangkaian anjlok di ${seg.name}. Kirim 1 atau lebih Kereta Penolong (NR).`,
    collision: `Tabrakan kereta di ${seg.name}. Evakuasi segera dengan Kereta Penolong (NR).`,
    laa_power_outage: `Suplai LAA 1500V DC padam sementara di ${seg.name} (pemulihan gardu ~45 menit). Rangkaian KRL berhenti aman; kereta diesel tetap melintas.`,
  };

  const hazard: TrackHazard = {
    id: hzId,
    kind,
    segmentIds: isEarthquake ? unlockedSegs.slice(0, 12).map((s) => s.id) : [seg.id],
    title: titles[kind],
    summary: summaries[kind],
    createdAtSimSec: state.simTimeSec,
    totalWorkSimSec: kind === 'laa_power_outage' ? 45 * 60 : workHours * 3600,
    remainingWorkSimSec: kind === 'laa_power_outage' ? 45 * 60 : workHours * 3600,
    assignedRescueIds: [],
    autoClearAtSimSec: isEarthquake
      ? state.simTimeSec + 3600
      : kind === 'laa_power_outage'
        ? state.simTimeSec + 45 * 60
        : undefined,
    resolved: false,
  };

  const nextTrainsets = { ...state.trainsets };
  for (const [tid, ts] of Object.entries(nextTrainsets)) {
    if (!ts.routeId || ts.status === 'parked' || ts.status === 'maintenance') continue;
    const r = state.routes[ts.routeId];
    const curSeg = r?.segmentIds[ts.currentSegmentIndex];
    if (curSeg && hazard.segmentIds.includes(curSeg)) {
      if (kind === 'flood' && LOCO_CATALOG[ts.locoSpecId]?.floodCapable) continue;
      if (kind === 'laa_power_outage' && !isElectricEmuTrain(ts)) continue;
      nextTrainsets[tid] = {
        ...ts,
        status: 'breakdown',
        currentSpeedKmh: 0,
        targetSpeedKmh: 0,
        motionPhase: 'stopped',
        breakdownSinceSimSec: state.simTimeSec,
        blbReason:
          kind === 'derailment'
            ? 'brake_failure_derailment'
            : kind === 'laa_power_outage'
              ? 'laa_outage'
              : kind,
        blbSummary: hazard.summary,
        blbAtStation: ts.segmentProgress <= 0.05 || ts.segmentProgress >= 0.95,
        blbPendingPaxResolution: ts.segmentProgress <= 0.05 || ts.segmentProgress >= 0.95,
      };
    }
  }

  return {
    ...state,
    trainsets: nextTrainsets,
    trackHazards: {
      ...(state.trackHazards ?? {}),
      [hzId]: hazard,
    },
    newsLog: addNews(state.newsLog, state.simTimeSec, `BLB DARURAT: ${hazard.title}`, hazard.summary, 'alert'),
  };
}

/**
 * Dynamic Reroute around blocked hazard segments (e.g. YK–GMR via PWT blocked at Cirebon -> back to PWT & via Bandung!).
 * Automatically recalculates route path & lets Luxury (1) / Executive (2) lead recovery priority!
 */
export function rerouteTrainAroundHazardAction(
  state: GameState,
  trainsetId: string
): GameState {
  const train = state.trainsets[trainsetId];
  if (!train || !train.routeId) return state;
  const route = state.routes[train.routeId];
  if (!route) return state;

  const blocked = new Set<string>();
  for (const h of Object.values(state.trackHazards ?? {})) {
    if (!h.resolved) {
      for (const sid of h.segmentIds) blocked.add(sid);
    }
  }
  if (train.signalBlockedSegId) blocked.add(train.signalBlockedSegId);

  const curFromStId = train.lastStationId || route.stationIds[0];
  const finalDestId =
    train.direction === 1
      ? route.stationIds[route.stationIds.length - 1]
      : route.stationIds[0];

  const detour = findDetourUnlockedPath(state, curFromStId, finalDestId, blocked);
  if (!detour || detour.segmentIds.length === 0) return state;

  const nextRoute: Route = {
    ...route,
    stationIds: detour.stationIds,
    stopStationIds: [...detour.stationIds],
    segmentIds: detour.segmentIds,
    totalDistanceKm: detour.distanceKm,
  };

  const nextTrain: Trainset = {
    ...train,
    direction: 1,
    currentSegmentIndex: 0,
    segmentProgress: 0,
    status: 'running',
    blbReason: undefined,
    blbSummary: undefined,
    breakdownSinceSimSec: undefined,
    signalHoldReason: undefined,
    signalBlockedByTrain: undefined,
    signalBlockedSegId: undefined,
    detourStationIds: detour.stationIds,
    detourSegmentIds: detour.segmentIds,
    delayMin: Math.round((train.delayMin ?? 0) + 35),
  };

  return {
    ...state,
    routes: { ...state.routes, [route.id]: nextRoute },
    trainsets: { ...state.trainsets, [trainsetId]: nextTrain },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Rute Dialihkan (Memutar): ${train.name}`,
      `Dialihkan dari ${state.stations[curFromStId]?.code ?? curFromStId} menuju ${state.stations[finalDestId]?.code ?? finalDestId} (${detour.distanceKm} km) menghindari hambatan jalur.`,
      'good'
    ),
  };
}

/** Dispatches 1 or more standby Kereta Penolong (NR) units to clear a TrackHazard (inversely speeds up clearing!) */
export function dispatchRescueToHazardAction(
  state: GameState,
  hazardId: string,
  preferredRescueUnitId?: string
): GameState {
  const hazard = state.trackHazards?.[hazardId];
  if (!hazard || hazard.resolved) return state;
  const firstSeg = state.segments[hazard.segmentIds[0]];
  if (!firstSeg) return state;

  const allStandby = Object.values(state.rescueUnits ?? {}).filter((u) => u.status === 'standby');
  if (allStandby.length === 0) return state;

  // Pick nearest standby NR approaching from either endpoint of the blocked hazard segment!
  let chosen = allStandby[0];
  let bestPath: { stationIds: string[]; segmentIds: string[]; distanceKm: number } | null = null;
  const candidates = preferredRescueUnitId
    ? allStandby.filter((u) => u.id === preferredRescueUnitId)
    : allStandby;
  for (const cand of candidates.length > 0 ? candidates : allStandby) {
    for (const endStId of [firstSeg.fromId, firstSeg.toId]) {
      const p = findShortestRescuePath(state, cand.currentStationId, endStId, firstSeg.id);
      if (!p) continue;
      if (!bestPath || p.distanceKm < bestPath.distanceKm) {
        bestPath = p;
        chosen = cand;
      }
    }
  }

  const pathStations = bestPath ? [...bestPath.stationIds] : [chosen.currentStationId];
  const pathSegs = bestPath ? [...bestPath.segmentIds] : [];
  if (bestPath && !pathSegs.includes(firstSeg.id)) {
    const endSt = pathStations[pathStations.length - 1];
    const otherEnd = endSt === firstSeg.fromId ? firstSeg.toId : firstSeg.fromId;
    pathSegs.push(firstSeg.id);
    pathStations.push(otherEnd);
  }
  const arrivedImmediately = pathSegs.length === 0;

  // Also link any broken-down trainset sitting on this hazard segment so NR clears both!
  const linkedBrokenTrain = Object.values(state.trainsets).find((t) => {
    if (t.status !== 'breakdown' || !t.routeId) return false;
    const r = state.routes[t.routeId];
    const segId = r?.segmentIds[t.currentSegmentIndex];
    return Boolean(segId && hazard.segmentIds.includes(segId));
  });

  const updatedUnit: RescueUnit = {
    ...chosen,
    status: arrivedImmediately ? 'recovering' : 'en_route',
    targetTrainsetId: linkedBrokenTrain?.id ?? null,
    targetHazardId: hazardId,
    pathStationIds: pathStations,
    pathSegmentIds: pathSegs,
    currentPathIndex: 0,
    segmentProgress: 0,
    timerSimSec: arrivedImmediately ? hazard.remainingWorkSimSec : 0,
  };

  const assignedIds = Array.from(new Set([...hazard.assignedRescueIds, chosen.id]));
  const updatedHazard: TrackHazard = {
    ...hazard,
    assignedRescueIds: assignedIds,
  };

  const nextTrainsets = linkedBrokenTrain
    ? {
        ...state.trainsets,
        [linkedBrokenTrain.id]: {
          ...linkedBrokenTrain,
          assignedRescueUnitId: chosen.id,
        },
      }
    : state.trainsets;

  return {
    ...state,
    trainsets: nextTrainsets,
    rescueUnits: { ...(state.rescueUnits ?? {}), [chosen.id]: updatedUnit },
    trackHazards: { ...(state.trackHazards ?? {}), [hazardId]: updatedHazard },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `${chosen.code} Dikerahkan (Prioritas Utama) ke ${hazard.title}`,
      `${assignedIds.length} unit NR melaju langsung tanpa silang/susul (estimasi ~${Math.max(1, Math.round(hazard.remainingWorkSimSec / 3600 / assignedIds.length))} jam).`,
      'info'
    ),
  };
}

/** Pays fatality compensation (santunan kematian) for an AccidentIncident to recover company reputation */
export function payAccidentCompensationAction(state: GameState, accidentId: string): GameState {
  const list = state.accidentIncidents ?? [];
  const idx = list.findIndex((a) => a.id === accidentId);
  if (idx === -1 || list[idx].compensationPaid) return state;
  const acc = list[idx];
  const policy = getFinancialPolicy(state);
  const cost = acc.totalCasualties * policy.accidentCompensationPerVictim;
  if (state.cash < cost) return state;

  const repRecovery = Math.min(acc.repPenaltyApplied, Math.round(acc.repPenaltyApplied * 0.7 + (policy.accidentCompensationPerVictim >= 250_000_000 ? 2 : 0)));
  const nextList = list.map((item, i) =>
    i === idx ? { ...item, compensationPaid: true, compensationAmount: cost } : item
  );

  return {
    ...state,
    cash: state.cash - cost,
    reputation: Math.min(100, Number((state.reputation + repRecovery).toFixed(1))),
    reputationLog: addReputationEvent(
      state.reputationLog,
      state.simTimeSec,
      repRecovery,
      `Santunan Korban Kecelakaan ${acc.trainName}`,
      'incident'
    ),
    finance: {
      ...state.finance,
      todayCompensationCost: (state.finance.todayCompensationCost ?? 0) + cost,
    },
    accidentIncidents: nextList,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Santunan Kematian Dibayarkan (${acc.totalCasualties} Korban)`,
      `Santunan Rp ${(cost / 1_000_000).toFixed(0)} jt disalurkan kepada keluarga korban ${acc.trainName}. Reputasi pulih +${repRecovery}.`,
      'good'
    ),
  };
}

/**
 * Stations a spare locomotive (e.g., fresh CC203/CC206 or flood-capable BB304) at a specific station depot.
 * Uses idle locomotive from Gudang Depo if available (free), otherwise purchases a new unit directly!
 */
export function deployLocoToStationDepotAction(
  state: GameState,
  locoSpecId: string,
  stationId: string
): GameState {
  const spec = LOCO_CATALOG[locoSpecId];
  const resolvedSt = NO_DEPOT_STATION_IDS.has(stationId)
    ? resolveEffectiveDepotStation(state.stations, stationId)
    : state.stations[stationId];
  const st = resolvedSt ?? undefined;
  if (!spec || !st || !st.unlocked) return state;
  const targetStationId = st.id;

  const inv = getDepotInventory(state);
  const fromInv = (inv.locomotives[locoSpecId] ?? 0) > 0;
  const cost = fromInv ? 0 : spec.purchasePrice;
  if (state.cash < cost) return state;

  if (fromInv) {
    inv.locomotives[locoSpecId] = Math.max(0, inv.locomotives[locoSpecId] - 1);
  }
  const nextStationDepots: Record<string, Record<string, number>> = {
    ...(state.stationLocoDepots ?? {}),
    [targetStationId]: {
      ...(state.stationLocoDepots?.[targetStationId] ?? {}),
      [locoSpecId]: (state.stationLocoDepots?.[targetStationId]?.[locoSpecId] ?? 0) + 1,
    },
  };

  return {
    ...state,
    cash: state.cash - cost,
    depotInventory: inv,
    stationLocoDepots: nextStationDepots,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Lokomotif ${spec.code} Siaga di Depo ${st.name}`,
      fromInv
        ? `Dipindahkan dari gudang depo ke ${st.name} untuk ganti lokomotif / bantuan lintas.`
        : `Dibeli (Rp ${(cost / 1_000_000_000).toFixed(1)} M) & ditempatkan di Depo ${st.name}.`,
      'good'
    ),
  };
}

/**
 * Swaps a trainset's low-wear locomotive with a fresh spare locomotive stationed at the trainset's terminus/current station depot!
 * The old locomotive automatically enters a 6-hour (21.600s) service repair job at that depot.
 */
export function swapTrainsetLocoAtTerminusAction(
  state: GameState,
  trainsetId: string,
  newLocoSpecId: string
): GameState {
  const train = state.trainsets[trainsetId];
  if (!train || !LOCO_CATALOG[newLocoSpecId]) return state;

  const route = train.routeId ? state.routes[train.routeId] : null;
  const terminusId = route
    ? train.direction === 1
      ? route.stationIds[route.stationIds.length - 1]
      : route.stationIds[0]
    : train.lastStationId;

  // Prefer depot at terminus station, its effective remote depot (e.g. GMR -> JAKK/JNG, PSE -> JNG), else current station or its depot
  const termDepotId = resolveEffectiveDepotStation(state.stations, terminusId)?.id ?? null;
  const curDepotId = resolveEffectiveDepotStation(state.stations, train.lastStationId)?.id ?? null;
  const candidateOrder = [terminusId, termDepotId, train.lastStationId, curDepotId].filter(
    (id): id is string => Boolean(id)
  );
  const candidateStationId =
    candidateOrder.find((stId) => (state.stationLocoDepots?.[stId]?.[newLocoSpecId] ?? 0) > 0) ??
    null;
  if (!candidateStationId) return state;

  const oldLocoSpecId = train.locoSpecId;
  const nextStationDepots: Record<string, Record<string, number>> = {
    ...(state.stationLocoDepots ?? {}),
    [candidateStationId]: {
      ...(state.stationLocoDepots?.[candidateStationId] ?? {}),
      [newLocoSpecId]: Math.max(
        0,
        (state.stationLocoDepots?.[candidateStationId]?.[newLocoSpecId] ?? 1) - 1
      ),
    },
  };

  const oldEval = evaluateTrainMaintenance(train, state.simTimeSec);
  const oldServiceKind = oldEval.recommendedKind ?? oldEval.periodic.kind;
  const oldSpec = getMaintenanceTierSpec(oldServiceKind, oldLocoSpecId);
  const repairDurationSec = Math.max(6 * 3600, oldSpec.durationSec);
  const repairJob: LocoRepairJob = {
    id: `REP_${oldLocoSpecId}_${candidateStationId}_${Math.floor(state.simTimeSec)}`,
    locoSpecId: oldLocoSpecId,
    stationId: candidateStationId,
    startedAtSimSec: state.simTimeSec,
    remainingSimSec: repairDurationSec,
    totalSimSec: repairDurationSec,
    serviceKind: oldServiceKind,
  };

  const nextTrain: Trainset = {
    ...train,
    locoSpecId: newLocoSpecId,
    condition: 100,
    activeDutyHours: 0,
    wearAlertLevel: 'none',
    fuelLiters: LOCO_CATALOG[newLocoSpecId].fuelTankCapacityL,
    maintenance: createInitialTrainMaintenance(state.simTimeSec),
  };

  const stName = state.stations[candidateStationId]?.name ?? candidateStationId;
  const repairHoursLabel = Math.round(repairDurationSec / 3600);
  return {
    ...state,
    trainsets: { ...state.trainsets, [trainsetId]: nextTrain },
    stationLocoDepots: nextStationDepots,
    locoRepairQueue: [...(state.locoRepairQueue ?? []), repairJob],
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Ganti Lokomotif di ${stName}: ${train.name}`,
      `${LOCO_CATALOG[newLocoSpecId].code} cadangan terpasang (siklus perawatan segar). ${LOCO_CATALOG[oldLocoSpecId]?.code ?? oldLocoSpecId} lama masuk perawatan ${oldSpec.shortLabel} (${repairHoursLabel} jam).`,
      'good'
    ),
  };
}

/** Dispatches a stationed BB304 flood-capable locomotive to pull a train through a flooded segment! */
export function dispatchFloodLocoAction(state: GameState, trainsetId: string): GameState {
  const train = state.trainsets[trainsetId];
  if (!train) return state;
  // Find any station depot that has a flood-capable BB locomotive
  const bbEntry = Object.entries(state.stationLocoDepots ?? {}).find(([, map]) =>
    Object.entries(map).some(([lid, qty]) => qty > 0 && Boolean(LOCO_CATALOG[lid]?.floodCapable))
  );
  if (!bbEntry) return state;
  const [depotStId, map] = bbEntry;
  const bbLocoId = Object.keys(map).find((lid) => map[lid] > 0 && LOCO_CATALOG[lid]?.floodCapable)!;

  const nextStationDepots = {
    ...(state.stationLocoDepots ?? {}),
    [depotStId]: {
      ...map,
      [bbLocoId]: Math.max(0, map[bbLocoId] - 1),
    },
  };
  const nextTrain: Trainset = {
    ...train,
    locoSpecId: bbLocoId,
    status: 'running',
    blbReason: undefined,
    blbSummary: undefined,
    breakdownSinceSimSec: undefined,
    signalHoldReason: undefined,
    signalBlockedByTrain: undefined,
    signalBlockedSegId: undefined,
  };
  const inv = getDepotInventory(state);
  inv.locomotives[train.locoSpecId] = (inv.locomotives[train.locoSpecId] ?? 0) + 1;

  return {
    ...state,
    trainsets: { ...state.trainsets, [trainsetId]: nextTrain },
    stationLocoDepots: nextStationDepots,
    depotInventory: inv,
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Lokomotif ${LOCO_CATALOG[bbLocoId].code} Menembus Banjir!`,
      `${train.name} dikawal lokomotif hidrolik BB dari Depo ${state.stations[depotStId]?.name ?? depotStId} dan melanjutkan perjalanan.`,
      'good'
    ),
  };
}

// ============================================================================
// RESEARCH & DEVELOPMENT (KSP-STYLE TECH TREE) & CAREER EXPANSIONS
// ============================================================================

/** Fulfills one required engineering component for an R&D tech tree stage (spending component RP + Cash) */
export function fulfillResearchComponentAction(
  state: GameState,
  nodeId: string,
  componentId: string
): GameState {
  const check = canFulfillResearchComponent(state, nodeId, componentId);
  if (!check.ok) return state;
  const node = RESEARCH_NODE_MAP[nodeId];
  const comp = node?.components?.find((c) => c.id === componentId);
  if (!node || !comp) return state;

  const prevResearch = getResearchState(state);
  const prevMap = prevResearch.fulfilledComponents ?? {};
  const nextIds = Array.from(new Set([...(prevMap[nodeId] ?? []), componentId]));

  return {
    ...state,
    cash: state.cash - comp.cashCost,
    research: {
      ...prevResearch,
      researchPoints: Math.max(0, Number((prevResearch.researchPoints - comp.rpCost).toFixed(1))),
      fulfilledComponents: {
        ...prevMap,
        [nodeId]: nextIds,
      },
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Komponen R&D Terpenuhi: ${comp.name}`,
      `${node.title} (${nextIds.length}/${node.components?.length ?? nextIds.length} komponen).`,
      'info'
    ),
  };
}

/** Terminal barang gratis dari riset barang: di tempat bengkel awal, atau di lokasi lama untuk simpanan lama */
function getFirstFreightTerminalStationId(state: GameState): string {
  const workshop = getHomeWorkshop(state);
  if (workshop) return workshop.stationId;
  return state.company.startingHub === 'west' ? 'CKR' : 'SBI';
}

/** Unlocks a Research & Development tech tree node (spending RP + Cash) and opens its rolling stock / expansion */
export function unlockResearchNodeAction(state: GameState, nodeId: string): GameState {
  const check = canUnlockResearchNode(state, nodeId);
  if (!check.ok) return state;
  const node = RESEARCH_NODE_MAP[nodeId];
  if (!node) return state;

  const prevResearch = getResearchState(state);
  const nextUnlockedNodes = Array.from(new Set([...prevResearch.unlockedNodeIds, nodeId]));
  const nextUnlockedExpansions = node.unlocksExpansion
    ? Array.from(new Set([...prevResearch.unlockedExpansions, node.unlocksExpansion]))
    : prevResearch.unlockedExpansions;

  let nextStations = state.stations;
  let nextSegments = state.segments;
  if (node.unlocksJabodetabekRing) {
    nextStations = { ...state.stations };
    nextSegments = { ...state.segments };
    for (const segId of resolveMapSegmentIds(state.segments, JABODETABEK_RING_SEGMENT_IDS)) {
      nextSegments[segId] = { ...nextSegments[segId], unlocked: true };
    }
    for (const stId of JABODETABEK_RING_LOCKED_STATION_IDS) {
      if (nextStations[stId]) {
        nextStations[stId] = { ...nextStations[stId], unlocked: true };
      }
    }
    const opened = openConnectingTracks({ stations: nextStations, segments: nextSegments });
    nextStations = opened.stations;
    nextSegments = opened.segments;
  }

  let nextFreightTerminals = state.freightTerminals;
  if (nodeId === 'rd_freight_ops') {
    const curTerms = ensureFreightTerminals(state);
    const starterStId = getFirstFreightTerminalStationId(state);
    if (!curTerms[starterStId] || curTerms[starterStId].level === 0) {
      nextFreightTerminals = {
        ...curTerms,
        [starterStId]: createTerminalState(starterStId, 1),
      };
    }
  }

  return {
    ...state,
    cash: state.cash - node.cashCost,
    stations: nextStations,
    segments: nextSegments,
    ...(nextFreightTerminals ? { freightTerminals: nextFreightTerminals } : {}),
    research: {
      ...prevResearch,
      researchPoints: Math.max(0, Number((prevResearch.researchPoints - node.rpCost).toFixed(1))),
      unlockedNodeIds: nextUnlockedNodes,
      unlockedExpansions: nextUnlockedExpansions,
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Riset R&D Selesai: ${node.title}`,
      node.unlocksJabodetabekRing
        ? `Program Elektrifikasi & Lingkar Jabodetabek resmi terbuka! Seluruh stasiun lingkar Jakarta kini aktif.`
        : nodeId === 'rd_freight_ops'
          ? `Lisensi KA Barang resmi aktif! Gerbong GD 50 & GB 42 terbuka + 1 Terminal Barang Lv 1 diaktifkan di ${state.stations[getFirstFreightTerminalStationId(state)]?.name ?? 'stasiun awal'} (${getFirstFreightTerminalStationId(state)}).`
          : `${node.shortDesc}`,
      'good'
    ),
  };
}

/** Invests company funds into Balai Yasa R&D lab to generate +20 Research Points (RP) */
export function fundResearchGrantAction(
  state: GameState,
  cashCost = 2_000_000_000,
  rpGain = 20
): GameState {
  if (state.cash < cashCost || !isCampaignFeatureOpen(state, 'research')) return state;
  const prevResearch = getResearchState(state);
  return {
    ...state,
    cash: state.cash - cashCost,
    research: {
      ...prevResearch,
      researchPoints: Number((prevResearch.researchPoints + rpGain).toFixed(1)),
      lifetimeResearchPoints: Number((prevResearch.lifetimeResearchPoints + rpGain).toFixed(1)),
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Dana Litbang Balai Yasa (+${rpGain} RP)`,
      `Investasi riset Rp ${(cashCost / 1_000_000_000).toFixed(1)} M menghasilkan +${rpGain} Poin Riset.`,
      'info'
    ),
  };
}

// ============================================================================
// RESTORASI KERETA MAKAN — KEMITRAAN VENDOR F&B LOKAL & MENU PER TRAINSET
// ============================================================================

export function signDiningVendorAction(state: GameState, vendorId: string): GameState {
  const vendor = DINING_VENDOR_BY_ID[vendorId];
  if (!vendor) return state;
  const cur = ensureDiningState(state);
  if (cur.partneredVendorIds.includes(vendorId)) return state;
  if (state.cash < vendor.partnershipFee) return state;

  const nextRep = Math.min(100, Number((state.reputation + vendor.reputationBoost).toFixed(2)));
  return {
    ...state,
    cash: state.cash - vendor.partnershipFee,
    reputation: nextRep,
    dining: {
      ...cur,
      partneredVendorIds: [...cur.partneredVendorIds, vendorId],
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Kemitraan Restorasi: ${vendor.name}`,
      `Menu resmi ${vendor.name} (${vendor.originCity}) kini tersedia untuk dipasang pada gerbong restorasi M1 & MP1.`,
      'good'
    ),
  };
}

export function cancelDiningVendorAction(state: GameState, vendorId: string): GameState {
  if (vendorId === STARTER_DINING_VENDOR_ID) return state;
  const vendor = DINING_VENDOR_BY_ID[vendorId];
  if (!vendor) return state;
  const cur = ensureDiningState(state);
  if (!cur.partneredVendorIds.includes(vendorId)) return state;

  const nextPartnered = cur.partneredVendorIds.filter((id) => id !== vendorId);
  const nextTrainsets: Record<string, Trainset> = {};
  for (const [tsId, ts] of Object.entries(state.trainsets)) {
    if (!ts.diningMenuItemIds) {
      nextTrainsets[tsId] = ts;
      continue;
    }
    const filtered = ts.diningMenuItemIds.filter(
      (itemId) => DINING_MENU_BY_ID[itemId]?.vendorId !== vendorId
    );
    nextTrainsets[tsId] = { ...ts, diningMenuItemIds: filtered };
  }

  const nextPresets = (cur.presets ?? []).map((p) => ({
    ...p,
    itemIds: p.itemIds.filter((itemId) => DINING_MENU_BY_ID[itemId]?.vendorId !== vendorId),
  }));

  return {
    ...state,
    trainsets: nextTrainsets,
    dining: {
      ...cur,
      partneredVendorIds: nextPartnered,
      presets: nextPresets,
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Kontrak Vendor Diakhiri: ${vendor.name}`,
      `Seluruh menu ${vendor.name} dicabut dari etalase kereta makan dan biaya lisensi harian dihentikan.`,
      'info'
    ),
  };
}

export function setTrainsetDiningMenuAction(
  state: GameState,
  trainsetId: string,
  itemIds: string[]
): GameState {
  const train = state.trainsets[trainsetId];
  if (!train) return state;
  const capacity = getTrainDiningCapacity(train.carriageSpecIds);
  if (capacity <= 0) return state;

  const cur = ensureDiningState(state);
  const allowedVendors = new Set(cur.partneredVendorIds);
  const nextIds: string[] = [];
  const seen = new Set<string>();
  for (const id of itemIds) {
    if (seen.has(id)) continue;
    const item = DINING_MENU_BY_ID[id];
    if (!item || !allowedVendors.has(item.vendorId)) continue;
    seen.add(id);
    nextIds.push(id);
    if (nextIds.length >= capacity) break;
  }

  return {
    ...state,
    trainsets: {
      ...state.trainsets,
      [trainsetId]: {
        ...train,
        diningMenuItemIds: nextIds,
      },
    },
  };
}

export function toggleTrainsetDiningItemAction(
  state: GameState,
  trainsetId: string,
  itemId: string
): GameState {
  const train = state.trainsets[trainsetId];
  if (!train) return state;
  const capacity = getTrainDiningCapacity(train.carriageSpecIds);
  if (capacity <= 0) return state;

  const cur = ensureDiningState(state);
  const item = DINING_MENU_BY_ID[itemId];
  if (!item || !cur.partneredVendorIds.includes(item.vendorId)) return state;

  const currentIds = getTrainEffectiveDiningMenuIds(state, train);
  if (currentIds.includes(itemId)) {
    return setTrainsetDiningMenuAction(
      state,
      trainsetId,
      currentIds.filter((id) => id !== itemId)
    );
  }
  if (currentIds.length >= capacity) return state;
  return setTrainsetDiningMenuAction(state, trainsetId, [...currentIds, itemId]);
}

export function applyDiningPresetToTrainsetAction(
  state: GameState,
  trainsetId: string,
  preset: 'komplit' | 'eksekutif' | 'hemat'
): GameState {
  const train = state.trainsets[trainsetId];
  if (!train) return state;
  const nextIds = buildDiningPresetMenuIds(state, train, preset);
  if (nextIds.length === 0) return state;
  return setTrainsetDiningMenuAction(state, trainsetId, nextIds);
}

function sanitizePresetItemIds(partneredVendorIds: string[], itemIds: string[]): string[] {
  const allowed = new Set(partneredVendorIds);
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const id of itemIds) {
    if (seen.has(id)) continue;
    const spec = DINING_MENU_BY_ID[id];
    if (!spec || !allowed.has(spec.vendorId)) continue;
    seen.add(id);
    clean.push(id);
    if (clean.length >= 6) break;
  }
  return clean;
}

export function createDiningPresetAction(
  state: GameState,
  payload: { name: string; itemIds: string[] }
): GameState {
  const cur = ensureDiningState(state);
  const existing = cur.presets ?? [];
  const cleanItems = sanitizePresetItemIds(cur.partneredVendorIds, payload.itemIds);
  const name = payload.name.trim() || `Paket Menu ${existing.length + 1}`;
  let seq = existing.length + 1;
  let id = `PRESET_${seq}_${Date.now() % 10000}`;
  while (existing.some((p) => p.id === id)) {
    seq += 1;
    id = `PRESET_${seq}_${Date.now() % 10000}`;
  }
  return {
    ...state,
    dining: {
      ...cur,
      presets: [...existing, { id, name, itemIds: cleanItems }],
    },
  };
}

export function updateDiningPresetAction(
  state: GameState,
  presetId: string,
  patch: { name?: string; itemIds?: string[] }
): GameState {
  const cur = ensureDiningState(state);
  const existing = cur.presets ?? [];
  const target = existing.find((p) => p.id === presetId);
  if (!target) return state;

  const nextName = patch.name !== undefined ? (patch.name.trim() || target.name) : target.name;
  const nextItems =
    patch.itemIds !== undefined
      ? sanitizePresetItemIds(cur.partneredVendorIds, patch.itemIds)
      : target.itemIds;

  return {
    ...state,
    dining: {
      ...cur,
      presets: existing.map((p) =>
        p.id === presetId ? { ...p, name: nextName, itemIds: nextItems } : p
      ),
    },
  };
}

export function deleteDiningPresetAction(state: GameState, presetId: string): GameState {
  if (presetId === DEFAULT_DINING_PRESET_ID) return state;
  const cur = ensureDiningState(state);
  const existing = cur.presets ?? [];
  const target = existing.find((p) => p.id === presetId);
  if (!target || target.isDefault) return state;

  const nextMap: Record<string, string> = {};
  for (const [rid, pid] of Object.entries(cur.routePresetMap ?? {})) {
    if (pid !== presetId) nextMap[rid] = pid;
  }

  return {
    ...state,
    dining: {
      ...cur,
      presets: existing.filter((p) => p.id !== presetId),
      routePresetMap: nextMap,
    },
  };
}

/**
 * Allocates a Restorasi menu preset to a specific route.
 * All dining-equipped trainsets serving that route inherit this preset automatically.
 */
export function assignDiningPresetToRouteAction(
  state: GameState,
  presetId: string,
  routeId: string
): GameState {
  const route = state.routes[routeId];
  if (!route) return state;
  const cur = ensureDiningState(state);
  const preset = (cur.presets ?? []).find((p) => p.id === presetId);
  if (!preset) return state;

  const nextMap = { ...(cur.routePresetMap ?? {}) };
  if (preset.id === DEFAULT_DINING_PRESET_ID || preset.isDefault) {
    delete nextMap[routeId];
  } else {
    nextMap[routeId] = preset.id;
  }

  // Clear legacy per-train overrides on this route so trains follow the allocated route preset cleanly
  const nextTrainsets: Record<string, Trainset> = { ...state.trainsets };
  for (const [tid, ts] of Object.entries(state.trainsets)) {
    if (ts.routeId === routeId && ts.diningMenuItemIds !== undefined) {
      nextTrainsets[tid] = { ...ts, diningMenuItemIds: undefined };
    }
  }

  return {
    ...state,
    trainsets: nextTrainsets,
    dining: {
      ...cur,
      routePresetMap: nextMap,
    },
  };
}

export function unassignDiningPresetFromRouteAction(
  state: GameState,
  routeId: string
): GameState {
  const cur = ensureDiningState(state);
  const prevMap = cur.routePresetMap ?? {};
  if (!prevMap[routeId]) return state;
  const nextMap = { ...prevMap };
  delete nextMap[routeId];
  return {
    ...state,
    dining: {
      ...cur,
      routePresetMap: nextMap,
    },
  };
}

// ============================================================================
// BANK CREDIT, BONDS & GOVERNMENT COOPERATION (KEMENTERIAN / PEMDA MoU)
// ============================================================================

export function takeLoanAction(
  state: GameState,
  productId: LoanProductId,
  principalRp?: number
): GameState {
  const quote = quoteLoanProduct(state, productId, principalRp);
  if (!quote.ok) return state;
  const banking = ensureBankingState(state);
  const currentDay = Math.floor(state.simTimeSec / 86_400) + 1;
  const loan: ActiveLoan = {
    id: `LOAN_${productId.toUpperCase()}_${currentDay}_${banking.loans.length + 1}_${Date.now() % 1000}`,
    productId,
    title: quote.product.title,
    principalOriginal: quote.principalRp,
    principalRemaining: quote.principalRp,
    dailyRatePct: quote.effectiveDailyRatePct,
    tenorDays: quote.product.tenorDays,
    remainingDays: quote.product.tenorDays,
    dailyPrincipalRp: quote.dailyPrincipalRp,
    takenAtDay: currentDay,
    totalInterestPaid: 0,
  };

  const repDelta = quote.product.repDeltaOnTake;
  const nextRep = Math.max(5, Math.min(100, Number((state.reputation + repDelta).toFixed(2))));

  return {
    ...state,
    cash: state.cash + quote.principalRp,
    reputation: nextRep,
    reputationLog:
      repDelta !== 0
        ? addReputationEvent(
            state.reputationLog,
            state.simTimeSec,
            repDelta,
            `Pencairan ${quote.product.title}`,
            'incident'
          )
        : state.reputationLog,
    banking: {
      ...banking,
      loans: [...banking.loans, loan],
      consecutiveNegativeCashDays: state.cash + quote.principalRp >= 0 ? 0 : banking.consecutiveNegativeCashDays,
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `${quote.product.title} Cair +Rp ${(quote.principalRp / 1_000_000_000).toFixed(1)} M`,
      `Tenor ${quote.product.tenorDays} hr · Bunga ${quote.effectiveDailyRatePct}%/hr menurun · Cicilan awal Rp ${(quote.day1InstallmentRp / 1_000_000).toFixed(0)} jt/hr.`,
      'info'
    ),
  };
}

export function repayLoanEarlyAction(state: GameState, loanId: string): GameState {
  const banking = ensureBankingState(state);
  const loan = banking.loans.find((l) => l.id === loanId);
  if (!loan) return state;
  const { totalCost, adminFee } = getEarlyRepaymentCost(loan);
  if (state.cash < totalCost) return state;

  return {
    ...state,
    cash: state.cash - totalCost,
    finance: {
      ...state.finance,
      todayLoanPrincipalPaid: (state.finance.todayLoanPrincipalPaid ?? 0) + loan.principalRemaining,
      todayLoanInterestCost: (state.finance.todayLoanInterestCost ?? 0) + adminFee,
    },
    banking: {
      ...banking,
      loans: banking.loans.filter((l) => l.id !== loanId),
      totalInterestPaidLifetime: banking.totalInterestPaidLifetime + adminFee,
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Pelunasan Dini: ${loan.title}`,
      `Sisa pokok + admin 1% (Rp ${(totalCost / 1_000_000_000).toFixed(2)} M) dibayar lunas — seluruh bunga sisa tenor dihapus!`,
      'good'
    ),
  };
}

export function evaluateGovContractForUi(
  state: GameState,
  contractId: string,
  schemeId: GovContractSchemeId = 'high_cofund_strict'
) {
  const gov = ensureGovCoopState(state);
  const contract = gov.contracts[contractId];
  if (!contract) return null;
  return {
    contract,
    ...evaluateGovContractEligibility(state, contract, schemeId, (st, segId) =>
      getCorridorBundleForSegment(st, segId)
    ),
  };
}

/** Daftar syarat terbit surat MoU untuk ditampilkan di UI */
export function evaluateGovMouConditionsForUi(state: GameState, contractId: string) {
  const contract = ensureGovCoopState(state).contracts[contractId];
  if (!contract) return null;
  return evaluateGovMouConditions(state, contract, (st, segId) => getCorridorBundleForSegment(st, segId));
}

export function signGovCoopContractAction(
  state: GameState,
  contractId: string,
  schemeId: GovContractSchemeId = 'high_cofund_strict'
): GameState {
  const gov = ensureGovCoopState(state);
  const contract = gov.contracts[contractId];
  if (!contract) return state;
  const evalRes = evaluateGovContractEligibility(state, contract, schemeId, (st, segId) =>
    getCorridorBundleForSegment(st, segId)
  );
  if (!evalRes.canSign) return state;

  const { geometry, quote } = evalRes;
  const currentDay = Math.floor(state.simTimeSec / 86_400) + 1;

  // Unlock all corridor segments & stations immediately under Government Co-Funding!
  const nextSegments = { ...state.segments };
  let isHeritage = false;
  for (const sid of geometry.segmentIds) {
    if (nextSegments[sid]) {
      if (nextSegments[sid].isInactive) isHeritage = true;
      nextSegments[sid] = { ...nextSegments[sid], unlocked: true, isInactive: false };
    }
  }
  const nextStations = { ...state.stations };
  for (const stId of geometry.stationIds) {
    if (nextStations[stId]) {
      nextStations[stId] = { ...nextStations[stId], unlocked: true };
    }
  }

  const signedContract: GovCoopContract = {
    ...contract,
    corridorSegmentIds: [...geometry.segmentIds],
    selectedScheme: schemeId,
    coFundPct: quote.coFundPct,
    coFundAmountRp: quote.coFundAmountRp,
    playerPaidUnlockRp: quote.playerPaidUnlockRp,
    tacDiscountPct: quote.tacDiscountPct,
    upkeepSubsidyPct: quote.upkeepSubsidyPct,
    demandBoostPct: quote.demandBoostPct,
    maxEconomyFare: quote.maxEconomyFare,
    minOtpPercent: quote.minOtpPercent,
    minTripsPerDay: quote.minTripsPerDay,
    targetTrips: quote.targetTrips,
    completedTrips: 0,
    activationGraceDays: quote.activationGraceDays,
    contractDurationDays: quote.contractDurationDays,
    signedAtDay: currentDay,
    activationDeadlineDay: currentDay + quote.activationGraceDays,
    contractEndDay: currentDay + quote.contractDurationDays,
    routeActivated: false,
    subsidyPerTrip: quote.subsidyPerTrip,
    completionBonus: quote.completionBonus,
    clawbackPct: quote.clawbackPct,
    breachRepPenalty: quote.breachRepPenalty,
    status: 'active',
  };

  const nextState: GameState = {
    ...state,
    cash: state.cash - quote.playerPaidUnlockRp,
    reputation: Math.min(100, state.reputation + (isHeritage ? 4 : 2)),
    reputationLog: addReputationEvent(
      state.reputationLog,
      state.simTimeSec,
      isHeritage ? 4 : 2,
      `Teken MoU ${contract.agencyName}: ${contract.title}`,
      'expansion'
    ),
    reactivatedLinesCount: state.reactivatedLinesCount + (isHeritage ? 1 : 0),
    segments: nextSegments,
    stations: nextStations,
    govCoop: {
      ...gov,
      contracts: {
        ...gov.contracts,
        [contractId]: signedContract,
      },
      letters: {
        ...gov.letters,
        [contractId]: { ...gov.letters[contractId], status: 'signed', closedAtDay: currentDay },
      },
      totalCoFundedCapexRp: gov.totalCoFundedCapexRp + quote.coFundAmountRp,
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `MoU ${contract.agencyName} Diteken! Patungan APBN/APBD ${quote.coFundPct}%`,
      `Koridor terbuka (porsi Anda Rp ${(quote.playerPaidUnlockRp / 1_000_000_000).toFixed(2)} M · subsidi TAC -${quote.tacDiscountPct}% · upkeep -${quote.upkeepSubsidyPct}%). Wajib aktifkan relasi sebelum Hari ${signedContract.activationDeadlineDay} & tuntas ${quote.targetTrips} trip sebelum Hari ${signedContract.contractEndDay}.`,
      'good'
    ),
  };

  return {
    ...nextState,
    staff: syncStaffQuotaToNeeds(nextState),
  };
}

/** Builds or upgrades a Freight Terminal & Siding (Lv 1 -> Lv 3) at an unlocked station */
export function buildOrUpgradeFreightTerminalAction(
  state: GameState,
  stationId: string
): GameState {
  const info = getFreightTerminalUpgradeInfo(state, stationId);
  if (!info.canUpgrade || !info.nextLevel) return state;
  const station = state.stations[stationId];
  if (!station) return state;

  const curMap = ensureFreightTerminals(state);
  const nextTerminal = createTerminalState(stationId, info.nextLevel);
  const lvlSpec = FREIGHT_TERMINAL_LEVELS[info.nextLevel];

  const nextState: GameState = {
    ...state,
    cash: state.cash - info.costRp,
    freightTerminals: {
      ...curMap,
      [stationId]: nextTerminal,
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `${info.currentLevel === 0 ? 'Terminal Barang Dibangun' : 'Upgrade Terminal Barang'}: ${station.name} (${lvlSpec.shortLabel})`,
      `${lvlSpec.equipmentLabel} · ${lvlSpec.slots} slot bongkar-muat · panjang siding ${lvlSpec.sidingLengthM} m (${lvlSpec.handlingSpeedMult}× kecepatan).`,
      'good'
    ),
  };
  return {
    ...nextState,
    staff: syncStaffQuotaToNeeds(nextState),
  };
}

/** Accepts an available B2B/BUMN Freight Contract, paying upfront mobilization grant */
export function acceptFreightContractAction(
  state: GameState,
  contractId: string
): GameState {
  if (!isExpansionUnlocked(state, 'freight') || !isCampaignFeatureOpen(state, 'contracts')) return state;
  const contracts = ensureFreightContracts(state);
  const target = contracts[contractId];
  if (!target || target.status !== 'available') return state;

  const currentDay = Math.floor(Math.max(0, state.simTimeSec) / 86400) + 1;
  const signed = {
    ...target,
    status: 'active' as const,
    signedAtDay: currentDay,
    deadlineDay: currentDay + target.durationDays,
  };

  return {
    ...state,
    cash: state.cash + signed.upfrontGrantRp,
    freightContracts: {
      ...contracts,
      [contractId]: signed,
    },
    newsLog: addNews(
      state.newsLog,
      state.simTimeSec,
      `Kontrak Kargo Diteken: ${signed.title}`,
      `${signed.partnerName} menyalurkan uang muka Rp ${(signed.upfrontGrantRp / 1_000_000_000).toFixed(2)} M. Target ${signed.targetTons.toLocaleString('id-ID')} ton (+${signed.rateBonusPct}% tarif) sebelum Hari ${signed.deadlineDay}.`,
      'good'
    ),
  };
}

/** Updates freight tariff per ton-km on an existing freight route */
export function updateRouteFreightTariffAction(
  state: GameState,
  routeId: string,
  ratePerTonKm: number
): GameState {
  const route = state.routes[routeId];
  if (!route || !isFreightRoute(route)) return state;
  const comm = FREIGHT_COMMODITY_CATALOG[route.commodityId ?? 'container'];
  const clamped = Math.max(
    comm.minRatePerTonKm,
    Math.min(comm.maxRatePerTonKm, Math.round(ratePerTonKm / 50) * 50)
  );
  return {
    ...state,
    routes: {
      ...state.routes,
      [routeId]: {
        ...route,
        freightTariffPerTonKm: clamped,
      },
    },
  };
}

/** Handles a WargaNet social media complaint (Clarify, Compensate, Prove Fix, Hire KOL, or Ignore) */
export function handleSocialComplaintAction(
  state: GameState,
  postId: string,
  action: ComplaintActionKind,
  influencerId?: InfluencerId
): { state: GameState; outcome: SocialActionOutcome } {
  const outcome = handleSocialComplaint(state, postId, action, influencerId);
  if (outcome.outcome === 'blocked') {
    return { state, outcome };
  }

  const nextCash = state.cash + outcome.cashDelta;
  const nextRep = Math.max(5, Math.min(100, Number((state.reputation + outcome.repDelta).toFixed(2))));
  const actualRepDelta = Number((nextRep - state.reputation).toFixed(2));
  const nextRepLog =
    actualRepDelta !== 0
      ? addReputationEvent(
          state.reputationLog,
          state.simTimeSec,
          actualRepDelta,
          outcome.repReason,
          'social'
        )
      : state.reputationLog;
  const nextNewsLog = outcome.newsAlert
    ? addNews(
        state.newsLog,
        state.simTimeSec,
        outcome.newsAlert.title,
        outcome.newsAlert.detail,
        outcome.newsAlert.severity
      )
    : state.newsLog;
  const spentRp = outcome.cashDelta < 0 ? Math.abs(outcome.cashDelta) : 0;
  const nextFinance =
    spentRp > 0
      ? {
          ...state.finance,
          todayCompensationCost: (state.finance.todayCompensationCost ?? 0) + spentRp,
        }
      : state.finance;

  return {
    state: {
      ...state,
      cash: nextCash,
      reputation: nextRep,
      reputationLog: nextRepLog,
      newsLog: nextNewsLog,
      finance: nextFinance,
      rngState: outcome.rngState,
      social: outcome.social,
    },
    outcome,
  };
}

/** Launches a proactive KOL / Influencer PR campaign on WargaNet */
export function launchKolCampaignAction(
  state: GameState,
  influencerId: InfluencerId,
  targetRouteId?: string
): { state: GameState; outcome: SocialActionOutcome } {
  const outcome = launchKolCampaign(state, influencerId, targetRouteId);
  if (outcome.outcome === 'blocked') {
    return { state, outcome };
  }

  const nextCash = state.cash + outcome.cashDelta;
  const nextRep = Math.max(5, Math.min(100, Number((state.reputation + outcome.repDelta).toFixed(2))));
  const actualRepDelta = Number((nextRep - state.reputation).toFixed(2));
  const nextRepLog =
    actualRepDelta !== 0
      ? addReputationEvent(
          state.reputationLog,
          state.simTimeSec,
          actualRepDelta,
          outcome.repReason,
          'social'
        )
      : state.reputationLog;
  const spentRp = outcome.cashDelta < 0 ? Math.abs(outcome.cashDelta) : 0;
  const nextFinance =
    spentRp > 0
      ? {
          ...state.finance,
          todayCompensationCost: (state.finance.todayCompensationCost ?? 0) + spentRp,
        }
      : state.finance;

  return {
    state: {
      ...state,
      cash: nextCash,
      reputation: nextRep,
      reputationLog: nextRepLog,
      finance: nextFinance,
      rngState: outcome.rngState,
      social: outcome.social,
    },
    outcome,
  };
}

/** Marks all WargaNet posts as read */
export function markSocialPostsReadAction(state: GameState): GameState {
  const nextSocial = markSocialPostsRead(state);
  if (nextSocial === state.social) return state;
  return {
    ...state,
    social: nextSocial,
  };
}

