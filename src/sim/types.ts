export type TempoMode = 'easy' | 'realistic';
export type LiveryStyle = 'modern' | 'stainless' | 'vintage';
export type StartingHub = 'west' | 'east';
export type TerrainType = 'urban' | 'coastal' | 'highland' | 'valley';
export type StationClass = 'besar' | 'menengah' | 'kecil';
export type CarriageRole = 'economy' | 'executive' | 'luxury' | 'dining' | 'power' | 'dining_power';
export type SteelFinishKind =
  | 'painted_steel'
  | 'brushed_stainless'
  | 'satin_stainless'
  | 'anodized_titanium'
  | 'galvanized_steel';
export type AdvisorId = 'wibowo' | 'hendra' | 'rania';

/**
 * 6-Step Interactive Scenario Onboarding:
 * 1 = Concession handover briefing (Pak Wibowo)
 * 2 = Assemble & buy first locomotive + carriages (Pak Hendra)
 * 3 = Create inaugural route & check tariff (Rania)
 * 4 = Refuel depot solar tank (Pak Hendra)
 * 5 = Assign train to route & dispatch! (Pak Hendra & Rania)
 * 6 = Inspect live train on map -> graduate! (Pak Wibowo)
 * 'done' = Open career & sandbox play
 */
export type TutorialStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 'done';

export type StoryBeatId =
  | 'first_revenue'
  | 'low_fuel_warning'
  | 'first_breakdown'
  | 'first_pso_done'
  | 'first_heritage_reactivated';

export type TrainStatus =
  | 'running'
  | 'boarding'
  | 'turnaround'
  | 'waiting_schedule'
  | 'waiting_signal'
  | 'parked'
  | 'maintenance'
  | 'waiting_fuel'
  | 'breakdown';

export type TrainMotionPhase = 'stopped' | 'accelerating' | 'cruising' | 'decelerating';

export interface Station {
  id: string;
  code: string;
  name: string;
  daop: string;
  stationClass: StationClass;
  lat: number;
  lng: number;
  isMajorHub: boolean;
  hasDepot: boolean;
  platformLengthM: number;
  dailyDemand: number;
  /** Optional explicit class demand shares (0..1, summing to 1.0); auto-derived from stationClass + terrain when omitted */
  classDemandMix?: {
    economy: number;
    executive: number;
    luxury: number;
  };
  terrain: TerrainType;
  unlocked: boolean;
  isHeritageInactive?: boolean;
}

export interface SegmentUnlockRequirement {
  /** Minimum total owned trainsets */
  minTrainsets?: number;
  /** Minimum total completed one-way trips across network */
  minTripsCompleted?: number;
  /** Minimum network On-Time Performance (%) */
  minOtpPercent?: number;
  /** Minimum routes with configured GAPEKA schedule */
  minConfiguredRoutes?: number;
  /** Short tier label for UI badge */
  tierLabel: string;
}

export interface TrackSegment {
  id: string;
  fromId: string;
  toId: string;
  name: string;
  distanceKm: number;
  maxSpeedKmh: number;
  isDoubleTrack: boolean;
  isElectrified: boolean;
  isInactive: boolean;
  unlocked: boolean;
  unlockCost: number;
  doubleTrackCost: number;
  electrificationCost: number;
  grade: 'flat' | 'mountain';
  /** Optional explicit curve speed limit (km/h); auto-derived from waypoints geometry when omitted */
  curveSpeedLimitKmh?: number;
  /** Intermediate geographic curve points [lat, lng] from fromId -> toId */
  waypoints: Array<[number, number]>;
  /** Progressive licensing conditions before player can open this corridor */
  unlockReq?: SegmentUnlockRequirement;
}

export interface LocoSpec {
  id: string;
  code: string;
  name: string;
  maxSpeedKmh: number;
  maxCarriages: number;
  maxWeightTons: number;
  fuelPerKmL: number;
  /** Onboard diesel fuel tank capacity carried by the locomotive (liters) */
  fuelTankCapacityL: number;
  purchasePrice: number;
  lengthM: number;
  reliability: number; // 0.85 - 0.98
  /** True for diesel-hydraulic BB locomotives capable of traversing flooded rail segments */
  floodCapable?: boolean;
  description: string;
}

export interface CarriageSpec {
  id: string;
  code: string;
  name: string;
  role: CarriageRole;
  seats: number;
  comfort: number; // 1 - 100
  weightTons: number;
  lengthM: number;
  powerKw: number; // negative = consumes power, positive = supplies power
  extraFuelPerKmL: number;
  purchasePrice: number;
  description: string;
  /** Exterior metal finish type (mild painted steel, brushed stainless, satin stainless, anodized titanium, galvanized) */
  materialFinish?: SteelFinishKind;
  /** Short human-readable finish label shown in fleet catalog */
  materialLabel?: string;
  /** Distinct color stripe / livery motif label */
  motifLabel?: string;
}

export interface ConsistMetrics {
  totalLengthM: number;
  totalWeightTons: number;
  maxSpeedKmh: number;
  fuelPerKmL: number;
  economySeats: number;
  executiveSeats: number;
  luxurySeats: number;
  totalSeats: number;
  hasDining: boolean;
  hasPowerCar: boolean;
  netPowerKw: number;
  avgComfort: number;
  carriageCount: number;
  maxCarriages: number;
  maxWeightTons: number;
  isValid: boolean;
  warnings: string[];
}

export type TrainDispatchMode = 'auto_pool' | 'pinned_slot';

export interface TrainPendingTransition {
  kind: 'reassign' | 'maintenance';
  /** 'auto' = stops gracefully upon reaching targetStationId; 'manual' = immediate switch */
  mode: 'auto' | 'manual';
  /** Station where the train will finish its current leg & switch to the new schedule or depot maintenance */
  targetStationId: string;
  targetRouteId?: string | null;
  targetDirection?: 1 | -1;
  targetTripNo?: number;
  targetDepartureMin?: number;
  targetSlotId?: string;
  summary: string;
}

export interface PassengerManifestGroup {
  originId: string;
  destId: string;
  classKey: 'economy' | 'executive' | 'luxury';
  count: number;
  /** Exact ticket price paid per passenger for this unique origin->dest segment */
  paidPerPax: number;
  boardedAtSimSec: number;
}

export type BlbReason =
  | 'mechanical'
  | 'brake_failure_derailment'
  | 'collision'
  | 'flood'
  | 'landslide'
  | 'crossing_vehicle'
  | 'earthquake'
  | 'human_error';

export type TrackHazardKind =
  | 'flood'
  | 'landslide'
  | 'crossing_vehicle'
  | 'earthquake'
  | 'derailment'
  | 'collision';

export interface TrackHazard {
  id: string;
  kind: TrackHazardKind;
  segmentIds: string[];
  title: string;
  summary: string;
  createdAtSimSec: number;
  totalWorkSimSec: number;
  remainingWorkSimSec: number;
  assignedRescueIds: string[];
  /** Auto-clears at this sim time (e.g. 1-hour earthquake inspection halt) */
  autoClearAtSimSec?: number;
  resolved: boolean;
}

export interface AccidentIncident {
  id: string;
  kind: 'derailment' | 'collision' | 'crossing_vehicle';
  trainsetId: string;
  trainName: string;
  segmentId: string;
  occurredAtSimSec: number;
  passengersAboard: number;
  passengerCasualties: number;
  crewCasualties: number;
  driverSurvived: boolean;
  totalCasualties: number;
  compensationPaid: boolean;
  compensationAmount: number;
  repPenaltyApplied: number;
}

export interface LocoRepairJob {
  id: string;
  locoSpecId: string;
  stationId: string;
  startedAtSimSec: number;
  remainingSimSec: number;
  totalSimSec: number;
}

export interface FinancialPolicySettings {
  delaySnackMinHours: number;
  delaySnackCostPerPax: number;
  delayMealMinHours: number;
  delayMealCostPerPax: number;
  delayFullRefundMinHours: number;
  delayFullRefundEnabled: boolean;
  cancelRefundPct: number;
  scheduleChangeRefundPct: number;
  busSubstitutionRatePct: number;
  accidentCompensationPerVictim: number;
}

export interface Trainset {
  id: string;
  code: string;
  name: string;
  livery: LiveryStyle;
  locoSpecId: string;
  carriageSpecIds: string[];
  homeDepotId: string;
  condition: number; // 0 - 100
  status: TrainStatus;
  routeId: string | null;
  /** All routes rostered to this physical trainset for non-overlapping idle rotation (includes active routeId) */
  assignedRouteIds?: string[];
  direction: 1 | -1;
  currentSegmentIndex: number;
  segmentProgress: number; // 0..1 along current segment
  timerSimSec: number; // remaining boarding/turnaround/maintenance sim seconds
  totalKm: number;
  passengersOnboard: {
    economy: number;
    executive: number;
    luxury: number;
  };
  lastStationId: string;
  breakdownFixCost: number;
  tripsCompleted: number;
  /** Current diesel fuel remaining inside this locomotive's onboard tank (liters) */
  fuelLiters?: number;
  /** Signal hold reason when waiting at a station siding (single-track crossing, overtake, BLB block, or track hazard) */
  signalHoldReason?: 'crossing' | 'overtake' | 'blb_block' | 'hazard';
  /** Display name of the opposing or faster train causing the signal hold */
  signalBlockedByTrain?: string;
  /** Segment ID currently causing the single-track / overtake signal hold */
  signalBlockedSegId?: string;
  /** Cumulative minutes delayed by signal holds during the current trip */
  delayMin?: number;
  /** Scheduled GAPEKA departure minute-of-day (0..1439) for the current/next leg */
  scheduledDepartureMin?: number;
  /** Simulation clock in seconds when the current one-way trip departed */
  tripDepartureSimSec?: number;
  /** Active GAPEKA PP trip number (1..6) */
  currentTripNo?: number;
  /** Assigned departure time slot ID on active route (e.g. "out_1", "ret_2") */
  assignedSlotId?: string;
  /** Dispatch scheduling strategy: 'auto_pool' (best-effort non-conflicting) or 'pinned_slot' (selected slots) */
  dispatchMode?: TrainDispatchMode;
  /** Optional pinned departure slot IDs when dispatchMode === 'pinned_slot' (e.g. ["out_2", "ret_2"]) */
  pinnedSlotIds?: string[];
  /** Optional preferred departure slot IDs per secondary idle-duty route (e.g. { ROUTE_02: ["out_2"] }) */
  idleRouteSlotIds?: Record<string, string[]>;
  /** Exact simulation second of the upcoming/active claimed departure slot (prevents sibling trainsets colliding on same departure) */
  claimedDepartureSimSec?: number;
  /** Scheduled route reassignment or depot maintenance queued to execute cleanly at targetStationId */
  pendingTransition?: TrainPendingTransition | null;
  /** Cumulative active duty hours worked since last depot maintenance (accelerates mechanical fatigue) */
  activeDutyHours?: number;
  /** Sim timestamp (sec) when the trainset entered breakdown (tracks prolonged unaddressed outage) */
  breakdownSinceSimSec?: number;
  /** One-shot proactive wear alert threshold tracker (<25% warn, <20% critical breakdown risk) */
  wearAlertLevel?: 'none' | 'warn25' | 'crit20';
  /** Active Kereta Penolong (NR) unit ID currently dispatched to rescue this trainset */
  assignedRescueUnitId?: string | null;
  /** Instantaneous real-time speed in km/h (governed by acceleration/deceleration physics) */
  currentSpeedKmh?: number;
  /** Active target speed in km/h after speed-limit lookahead & station approach braking */
  targetSpeedKmh?: number;
  /** Real-time traction/braking phase */
  motionPhase?: TrainMotionPhase;
  /** Per-OD passenger manifest tracking each group's unique origin, destination, class, and exact fare paid */
  passengerManifest?: PassengerManifestGroup[];
  /** Reason code when train enters Berhenti Luar Biasa (BLB) */
  blbReason?: BlbReason;
  /** Short status explanation for BLB */
  blbSummary?: string;
  /** True when BLB occurred at a station (enables player transfer-to-other-train vs refund+bus policy) */
  blbAtStation?: boolean;
  /** True while waiting for player decision to transfer or refund/bus passengers during station BLB */
  blbPendingPaxResolution?: boolean;
  /** Highest delay compensation tier already paid on current trip (0=none, 1=snack 2-6h, 2=meal 6-12h, 3=full refund >12h) */
  delayCompTierPaid?: 0 | 1 | 2 | 3;
  /** Accumulated daily shunting / cleaning / turnaround rest minutes (target >= 180 min / 3 hours per day) */
  dailyRestMin?: number;
  /** Coach interior cleanliness & comfort readiness (0..100, degrades when dailyRestMin < 180) */
  cleanlinessPct?: number;
  /** Temporary dynamic detour station sequence around a blocked track hazard */
  detourStationIds?: string[];
  /** Temporary dynamic detour segment sequence around a blocked track hazard */
  detourSegmentIds?: string[];
}

export interface RouteFares {
  economy: number;
  executive: number;
  luxury: number;
}

export interface ExtraIdleTripSlot {
  tripNo: number;
  outboundStartMin: number;
  returnStartMin: number;
  assignedTrainsetId?: string;
}

export interface CustomTripSlotBlock {
  tripNo: number;
  outboundStartMin: number;
  returnStartMin: number;
}

export interface RouteSchedule {
  /** Minutes from 00:00 (e.g. 360 = 06:00) for first outbound departure */
  firstDepartureMin: number;
  /** Minutes from 00:00 (e.g. 570 = 09:30) for first return departure from terminus */
  returnDepartureMin: number;
  /** Round-trip (PP) frequency per day (1..6) */
  tripsPerDay: number;
  /** Minutes between successive outbound trips when tripsPerDay > 1 */
  headwayMin: number;
  /** True once player explicitly saves timetable */
  configured?: boolean;
  /** Optional per-trip custom departure times (overrides uniform headway when set) */
  customTripBlocks?: CustomTripSlotBlock[];
  /** Optional extra PP frequency slots added specifically to utilize idle trainsets */
  extraIdleSlots?: ExtraIdleTripSlot[];
}

export interface Route {
  id: string;
  name: string;
  color: string;
  stationIds: string[];
  /** Subset of stationIds where trains actually stop to board/alight (always includes origin & terminus). Defaults to all stationIds. */
  stopStationIds?: string[];
  segmentIds: string[];
  totalDistanceKm: number;
  fares: RouteFares;
  /** Per-segment local station-to-station fare overrides keyed by segmentId */
  localFares: Record<string, RouteFares>;
  schedule: RouteSchedule;
  turnaroundMin: number;
  active: boolean;
  psoContractId: string | null;
  /** Sim timestamp when this route was created (used to sort newest-first in UI) */
  createdAtSimSec?: number;
  totalRevenue: number;
  totalPassengers: number;
  lastLoadFactorPct?: number;
  /** Actual accumulated direct operating costs recorded on this route */
  totalTrackAccessCost?: number;
  totalFuelCost?: number;
  totalMaintenanceCost?: number;
  /** Daily rolling actuals (reset at 00:00 daily settlement) */
  todayRevenue?: number;
  todayTrackAccessCost?: number;
  todayFuelCost?: number;
  todayMaintenanceCost?: number;
  todayPassengers?: number;
}

export interface FuelState {
  currentLiters: number;
  maxCapacityLiters: number;
  tankLevel: number;
  marketPricePerLiter: number; // Rupiah per liter
  priceHistory: number[];
  pricePhase: number;
  serviceSlots: number;
  serviceSlotLevel: number;
}

export interface StaffState {
  masinis: number;
  kondektur: number;
  teknisi: number;
  stasiun: number;
  salaryMultiplier: number; // 0.75 - 1.35
  trainingLevel: number; // 1 - 5
  morale: number; // 0 - 100
}

export interface ContractConsistOrder {
  allowedLocoIds?: string[];
  minEconomyCars?: number;
  minExecutiveCars?: number;
  minLuxuryCars?: number;
  requireDiningCar?: boolean;
  requirePowerCar?: boolean;
  summary: string;
}

export interface PsoContract {
  id: string;
  title: string;
  fromId: string;
  toId: string;
  anyRoute?: boolean;
  maxEconomyFare: number;
  minOtpPercent: number;
  upfrontGrant: number; // Immediate capital injection when contract is accepted!
  subsidyPerTrip: number;
  targetTrips: number;
  completedTrips: number;
  completionBonus: number;
  consistOrder?: ContractConsistOrder;
  active: boolean;
  completed: boolean;
}

export interface CareerMilestone {
  id: string;
  chapter: number;
  title: string;
  description: string;
  rewardMoney: number;
  rewardRep: number;
  claimed: boolean;
}

export interface DailyFinanceSnapshot {
  day: number;
  revenue: number;
  cost: number;
  netProfit: number;
  cashEnd: number;
  fuelCost: number;
  tacCost: number;
  staffCost: number;
  maintCost: number;
  otpPercent: number;
}

export interface IntradayFinanceSnapshot {
  simTimeSec: number;
  label: string;
  revenue: number;
  cost: number;
  netProfit: number;
  cash: number;
}

export interface FinanceLedger {
  todayTicketRevenue: number;
  todayDiningRevenue: number;
  todayPsoRevenue: number;
  todayFuelSpend: number;
  todayStaffCost: number;
  todayTrackAccessCost: number;
  todayMaintenanceCost: number;
  /** Refunds, bus substitution, delay snacks/meals, & accident compensation paid today */
  todayCompensationCost?: number;
  lifetimeRevenue: number;
  lifetimePassengers: number;
  /** Recorded closing daily financial snapshots (up to 90 sim days) */
  dailyHistory?: DailyFinanceSnapshot[];
  /** Recorded 2-hour intraday cumulative snapshots for the current day */
  intradayHistory?: IntradayFinanceSnapshot[];
}

export interface FloatingMapEvent {
  id: string;
  lat: number;
  lng: number;
  text: string;
  kind: 'income' | 'boarding' | 'alert' | 'fuel' | 'milestone';
  createdAtMs: number;
}

export interface NewsLogItem {
  id: string;
  simTimeSec: number;
  title: string;
  detail: string;
  severity: 'info' | 'good' | 'warn' | 'alert';
}

export interface ReputationEvent {
  id: string;
  simTimeSec: number;
  delta: number;
  reason: string;
  category: 'otp' | 'service' | 'incident' | 'fare' | 'crew' | 'expansion';
}

export interface OfflineCatchupReport {
  elapsedRealSec: number;
  elapsedSimMin: number;
  revenueEarned: number;
  fuelUsedLiters: number;
  tripsCompleted: number;
  passengersCarried: number;
  stoppedForFuel: boolean;
  incidents: string[];
}

export interface CompanyProfile {
  name: string;
  code: string; // 2-4 chars painted on locomotive emblem
  primaryColor: string;
  accentColor: string;
  tempoMode: TempoMode;
  startingHub: StartingHub;
  createdAtRealMs: number;
}

export interface DepotInventory {
  /** Idle locomotives stored in the depot yard (locoSpecId -> quantity) */
  locomotives: Record<string, number>;
  /** Idle carriages stored in the depot yard (carriageSpecId -> quantity) */
  carriages: Record<string, number>;
}

export interface TemporarySpeedRestriction {
  id: string;
  /** Segment IDs affected by this temporary speed restriction (TASPAT) */
  segmentIds: string[];
  maxSpeedKmh: number;
  reason: string;
  expiresAtSimSec: number;
}

export type RescueUnitStatus = 'standby' | 'en_route' | 'recovering' | 'returning';

export interface RescueUnit {
  id: string;
  code: string;
  name: string;
  /** Big Station Depot ID where this Kereta Penolong (NR) is stationed */
  homeDepotStationId: string;
  currentStationId: string;
  status: RescueUnitStatus;
  targetTrainsetId: string | null;
  /** Active TrackHazard ID this Kereta Penolong (NR) is dispatched to clear/evacuate */
  targetHazardId?: string | null;
  pathStationIds: string[];
  pathSegmentIds: string[];
  currentPathIndex: number;
  segmentProgress: number;
  timerSimSec: number;
  speedKmh: number;
  rescuesCompleted: number;
}

export interface GameState {
  version: number;
  initialized: boolean;
  company: CompanyProfile;
  simTimeSec: number; // seconds since Day 1 06:00 (0 = 00:00 Day 1)
  lastSavedRealMs: number;
  cash: number;
  reputation: number; // 0..100 (displayed as 0.0..5.0 stars)
  otpPercent: number; // 0..100 On-Time Performance
  stations: Record<string, Station>;
  segments: Record<string, TrackSegment>;
  trainsets: Record<string, Trainset>;
  /** Depot rolling stock inventory storing detached / idle locomotives & carriages */
  depotInventory?: DepotInventory;
  routes: Record<string, Route>;
  fuel: FuelState;
  staff: StaffState;
  psoContracts: Record<string, PsoContract>;
  claimedMilestones: Record<string, boolean>;
  finance: FinanceLedger;
  newsLog: NewsLogItem[];
  /** Recent history of positive & negative reputation changes */
  reputationLog?: ReputationEvent[];
  totalTripsCompleted: number;
  reactivatedLinesCount: number;
  fuelPurchasesCount: number;
  lastDailySettlementDay: number;
  /** Migration version tracking automatic GAPEKA clock & slot resynchronization for existing saves */
  gapekaSyncedVersion?: number;
  rngState: number;
  tutorialStep: TutorialStep;
  activeStoryBeat: StoryBeatId | null;
  seenStoryBeats: Record<string, boolean>;
  /** Currently active dynamic Twine scenario ID (SC11..SC44) displayed in SepurChat */
  activeScenarioId?: string | null;
  /** Map of triggered scenarioId -> last sim day it fired (supports one-shot & cooldowns) */
  seenScenarios?: Record<string, number>;
  /** Sim timestamp (sec) when the last dynamic scenario fired */
  lastScenarioTriggerSec?: number;
  /** Active Temporary Speed Restrictions (TASPAT) from weather/landslide/maintenance events */
  speedRestrictions?: TemporarySpeedRestriction[];
  /** Kereta Penolong (NR) rescue units stationed at Big Station Depots */
  rescueUnits?: Record<string, RescueUnit>;
  /** Player-configurable financial compensation & refund policies */
  financialPolicy?: FinancialPolicySettings;
  /** Active track hazards (flood, landslide, derailment, collision, earthquake, crossing incident) */
  trackHazards?: Record<string, TrackHazard>;
  /** Accident casualty records requiring fatality compensation (santunan) */
  accidentIncidents?: AccidentIncident[];
  /** Spare locomotives stationed at specific station depots (stationId -> locoSpecId -> qty) for terminus swap & BB flood ops */
  stationLocoDepots?: Record<string, Record<string, number>>;
  /** Old low-wear locomotives currently undergoing 6-hour depot service repair */
  locoRepairQueue?: LocoRepairJob[];
}
