export type TempoMode = 'easy' | 'realistic';
export type LiveryStyle = 'plain' | 'modern' | 'stainless' | 'vintage';
export type LiveryPattern = 'none' | 'classic' | 'double' | 'diagonal' | 'wave';

export interface CustomLivery {
  id: string;
  name: string;
  bodyColor: string;
  roofColor: string;
  primaryStripe: string;
  accentStripe: string;
  pattern: LiveryPattern;
  finish: 'painted' | 'stainless';
  operatorText?: string;
  trainmarkColor?: string;
  /** Drawn from bottom to top. Missing on liveries saved before the livery studio, which only have `pattern`. */
  layers?: LiveryLayer[];
  /** Own paint for locomotives; without it they follow the coaches */
  loco?: LiveryVariant;
  /** Own paint for KRL; without it they follow the coaches */
  krl?: LiveryVariant;
}

export type LiveryLayerKind =
  | 'stripe'
  | 'sash'
  | 'wave'
  | 'swoosh'
  | 'wedge'
  | 'chevron'
  | 'gradient'
  | 'block'
  | 'kawung'
  | 'parang'
  | 'megamendung'
  | 'text'
  | 'image'
  | 'wrap';

/** Positions and sizes are fractions of the side wall: x runs front to rear, y runs roof to sill. */
export interface LiveryLayer {
  id: string;
  kind: LiveryLayerKind;
  color: string;
  color2?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Degrees */
  tilt: number;
  count: number;
  /** Size of the pattern tiles, or height of the waves */
  scale: number;
  opacity: number;
  flip?: boolean;
  hidden?: boolean;
  text?: string;
  /** Key of a picture kept on the device, not in the save */
  imageId?: string;
}

/** Everything that is painted on one kind of vehicle. */
export interface LiveryVariant {
  bodyColor: string;
  roofColor: string;
  finish: 'painted' | 'stainless';
  layers: LiveryLayer[];
}

export type BogieTypeId = 'bogie_k5' | 'bogie_k8' | 'bogie_k9' | 'bogie_k10';

export type SeatLayoutId =
  | 'seat_k3_106'
  | 'seat_k3_80'
  | 'seat_k3_72'
  | 'seat_k1_52'
  | 'seat_k1_50'
  | 'seat_k1_46'
  | 'seat_lx_26'
  | 'seat_lx_22'
  | 'seat_lx_16';

export type CarriageFacilityId =
  | 'fac_ac_central'
  | 'fac_power_socket'
  | 'fac_overhead_bin'
  | 'fac_pids'
  | 'fac_wifi_ife'
  | 'fac_vacuum_toilet';

export interface CarriageCustomConfig {
  bogieId?: BogieTypeId;
  seatLayoutId?: SeatLayoutId;
  facilityIds?: CarriageFacilityId[];
  trainmark?: string;
  livery?: LiveryStyle;
  customLiveryId?: string | null;
}

export interface CoachBlueprint {
  id: string;
  name: string;
  baseSpecId: string;
  bogieId: BogieTypeId;
  seatLayoutId?: SeatLayoutId;
  facilityIds: CarriageFacilityId[];
  livery: LiveryStyle;
  customLiveryId?: string | null;
  depotCode?: string;
}

export type StartingHub = 'west' | 'east';
export type TerrainType = 'urban' | 'coastal' | 'highland' | 'valley';
export type StationClass = 'besar' | 'menengah' | 'kecil';
export type ServiceType = 'passenger' | 'freight' | 'intercity' | 'commuter';
export type RouteServiceType = ServiceType;
export type TractionType = 'diesel' | 'electric_emu';
export type EmuSeriesId =
  | 'krl_t8500'
  | 'krl_203'
  | 'krl_205'
  | 'krl_tm6000'
  | 'krl_tm7000'
  | 'krl_i9000'
  | 'krl_ea203'
  | 'krl_cli'
  | 'krl_cli225';
export type FreightCommodityId =
  | 'container'
  | 'parcel'
  | 'cement_bag'
  | 'fuel_bbm'
  | 'coal'
  | 'steel';
export type CarriageRole =
  | 'economy'
  | 'executive'
  | 'luxury'
  | 'dining'
  | 'power'
  | 'dining_power'
  | 'commuter'
  | 'freight_flat'
  | 'freight_box'
  | 'freight_tank'
  | 'freight_open';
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

export type SignalAspect = 'green' | 'yellow' | 'red';

export type SignalHoldReason =
  | 'crossing'
  | 'overtake'
  | 'headway'
  | 'block_occupied'
  | 'platform_queue'
  | 'blb_block'
  | 'hazard'
  | 'rescue_priority';

export type TrainStablingLocation = 'on_track' | 'station_platform' | 'depot' | 'balai_yasa';

export interface BalaiYasaFacility {
  id: string;
  code: string;
  name: string;
  stationId: string;
  /** Distinct geographic coordinates for the dedicated Balai Yasa workshop branch on the map */
  lat?: number;
  lng?: number;
  regionLabel: string;
  specialty: string;
  unlockCost: number;
  unlocked: boolean;
}

export type TrainServiceCategory = 'intercity' | 'commuter' | 'freight';

export interface SegmentAccessPolicy {
  /** Service categories allowed to traverse this segment (default: all) */
  allowedServices: TrainServiceCategory[];
  /** Optional directional restriction: 'both' (default), 'AB' (fromId->toId only), or 'BA' (toId->fromId only) */
  allowedDirection?: 'both' | 'AB' | 'BA';
}

export interface StationAccessPolicy {
  /** Service categories allowed to pass through this station */
  allowedPassThrough: TrainServiceCategory[];
  /** Service categories allowed to stop at this station (others pass through LS!) */
  allowedStopping: TrainServiceCategory[];
}

export interface CustomBlockSignalSpec {
  id: string;
  /** Fractional position along segment fromId -> toId (0.08..0.92) */
  progress01: number;
  label?: string;
}

export interface CustomSpeedZoneSpec {
  id: string;
  /** Fractional start along segment (0..1) */
  startFrac: number;
  /** Fractional end along segment (0..1) */
  endFrac: number;
  /** Maximum speed inside this zone (km/h) */
  limitKmh: number;
  label?: string;
}

export interface StationTrackRoutingRule {
  id: string;
  label?: string;
  serviceType: 'all' | TrainServiceCategory;
  segmentId?: string;
  nextStationId?: string;
  direction?: 'any' | 'forward' | 'backward';
  stopMode?: 'any' | 'stopping' | 'pass_through';
  /** Priority-ordered logical track numbers (e.g. [1, 2]) */
  preferredTracks: number[];
  /** Explicitly forbidden logical track numbers */
  forbiddenTracks?: number[];
}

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
  /** Number of active passenger/stopping platform tracks (Jalur 1..N) based on stationClass; upgradeable */
  platformCount?: number;
  /** Maximum expandable platform tracks for this station class */
  maxPlatformCount?: number;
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
  /** True for dedicated commuter halts served exclusively by KRL Commuter (intercity KA passes straight through LS!) */
  krlOnly?: boolean;
  /** True for pure track junction / wesel percabangan nodes created in Track Editor (always LS pass-through, no buildings/platforms) */
  isJunctionNode?: boolean;
  /** True for standalone dedicated Depo yards (pure stabling/maintenance yard with no passenger platforms or demand) */
  isDepotOnly?: boolean;
  /** Supported depot traction / service class (default inferred from canonical KRL depots vs KAJJ depots) */
  depotType?: 'intercity' | 'krl' | 'mixed';
  /** Optional explicit station pass-through & stopping policy per train service category */
  stationPolicy?: StationAccessPolicy;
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
  /** True on 4-track Double-Double Track (DDT) corridors (e.g. Jatinegara – Bekasi: North KAJJ + South KRL!) */
  isDoubleDoubleTrack?: boolean;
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
  /** Spline curve tension/smoothness (0.0 = tight/straight, 0.5 = standard Catmull-Rom, 1.0 = wide sweeping curve) */
  curveTension?: number;
  /** Keep multi-waypoint geometry verbatim even on short urban segments (<= 8 km) */
  preserveWaypoints?: boolean;
  /** Explicit train service & directional access policy on this track segment */
  accessPolicy?: SegmentAccessPolicy;
  /** Custom intermediate ABS block signals placed along the segment (defines real simulation block boundaries!) */
  customBlockSignals?: CustomBlockSignalSpec[];
  /** Custom TASPAT permanent speed restriction zones along fractional ranges of this segment */
  customSpeedZones?: CustomSpeedZoneSpec[];
  /** Built-in segment this map edit stands in for (one half of a split, or a redrawn track) */
  replacesSegmentId?: string;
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
  /** Monthly periodic maintenance km threshold (15,000 - 20,000 km depending on locomotive series) */
  periodicKmInterval: number;
  /** Overhaul / PA calendar interval in years (2 years standard, 4 years for modern CC 206) */
  paIntervalYears: number;
  /** Overhaul / PA effective km threshold (350,000 - 450,000 km) */
  paIntervalKm: number;
  /** True for diesel-hydraulic BB locomotives capable of traversing flooded rail segments */
  floodCapable?: boolean;
  /** Traction propulsion type (default 'diesel'; 'electric_emu' for 1500V DC KRL units) */
  tractionType?: TractionType;
  /** Electricity draw in kWh/km for electric EMU lead cab unit (2-cab TC pair baseline) */
  electricityKwhPerKm?: number;
  /** Seated passenger capacity inside the KRL cab car (TC) */
  seats?: number;
  /** Standing commuter capacity inside the KRL cab car (TC) */
  standingCapacity?: number;
  /** Passenger interior comfort score (1-100) for KRL cab car */
  comfort?: number;
  /** EMU series family identifier for matching cab + motor cars */
  emuSeriesId?: EmuSeriesId;
  /** Paired intermediate motor car spec ID for 1-click SF4-SF12 builder */
  pairedMotorCarId?: string;
  /** Regenerative braking energy savings percentage (0..25) */
  regenBrakingPct?: number;
  /** Engineering generation (Gen 1, Gen 2, Gen 3) */
  generation?: 1 | 2 | 3;
  /** Short material finish label for UI */
  materialLabel?: string;
  /** True for heavy freight-geared locomotives (e.g. CC 205 GT38ACe) */
  freightSpecialized?: boolean;
  description: string;
}

export interface CarriageSpec {
  id: string;
  code: string;
  name: string;
  role: CarriageRole;
  /** Service kind: defaults to 'passenger' when omitted */
  serviceKind?: ServiceType;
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
  /** Coach engineering generation (Gen 1, Gen 2, Gen 3) for R&D progression */
  generation?: 1 | 2 | 3;
  /** Traction compatibility ('electric_emu' for KRL motor/intermediate cars) */
  tractionType?: TractionType;
  /** Standing commuter passenger capacity for KRL cars */
  standingCapacity?: number;
  /** Incremental electricity draw in kWh/km per KRL motor car */
  electricityKwhPerKm?: number;
  /** EMU series family identifier */
  emuSeriesId?: EmuSeriesId;
  /** Maximum cargo payload in metric tons (freight wagons only) */
  cargoCapacityTons?: number;
  /** Container volume in TEU (flatcar GD only) */
  cargoVolumeTeu?: number;
  /** Supported freight commodities for this wagon */
  supportedCommodities?: FreightCommodityId[];
  /** Maximum permitted operating speed in km/h for freight wagons */
  maxSpeedKmh?: number;
  /** Base loading/unloading handling minutes contributed per wagon */
  loadingMinutesPerCar?: number;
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
  /** True when the consist is an electric 1500V DC KRL EMU trainset */
  isElectricEmu?: boolean;
  /** Total net electricity consumption (kWh/km after regenerative braking savings) */
  electricityKwhPerKm?: number;
  /** Total standing commuter capacity across all KRL cars */
  standingCapacity?: number;
  /** Combined seated + standing commuter capacity */
  totalCommuterCapacity?: number;
  hasDining: boolean;
  hasPowerCar: boolean;
  netPowerKw: number;
  avgComfort: number;
  carriageCount: number;
  maxCarriages: number;
  maxWeightTons: number;
  /** Service category derived from consist units */
  serviceType: ServiceType;
  /** True when consist uses double-headed locomotives (Traksi Ganda) */
  isDoubleTraction: boolean;
  /** Total freight payload capacity in metric tons */
  cargoCapacityTons: number;
  /** Total container capacity in TEU */
  cargoVolumeTeu: number;
  /** Gross consist weight including full cargo payload (tare + payload) */
  grossLoadedWeightTons: number;
  /** Distinct commodities loadable by wagons in this consist */
  supportedCommodities: FreightCommodityId[];
  /** Count of freight wagons in this consist */
  freightWagonCount: number;
  /** Base terminal loading/unloading time in minutes before terminal handling speed multiplier */
  loadingMinutesBase: number;
  isValid: boolean;
  warnings: string[];
}

export type TrainDispatchMode = 'auto_pool' | 'pinned_slot';

export type MaintenanceKind = 'daily' | 'P1' | 'P3' | 'P6' | 'P12' | 'PA';
export type PeriodicMaintenanceKind = 'P1' | 'P3' | 'P6' | 'P12';
export type MaintenanceFacility = 'depot' | 'balai_yasa';
export type MaintenanceUrgency = 'ok' | 'upcoming' | 'due' | 'overdue' | 'critical';

export interface TrainMaintenanceState {
  /** Effective km traveled since last Pemeriksaan Habis Dinas (daily check; max 800 km) */
  dailyKmSinceCheck: number;
  /** Sim timestamp (sec) of last Pemeriksaan Habis Dinas */
  lastDailyCheckSimSec: number;
  /** Trips completed since last Pemeriksaan Habis Dinas */
  tripsSinceDailyCheck: number;
  /** 12-step periodic cycle index (0..11): P1,P1,P3,P1,P1,P6,P1,P1,P3,P1,P1,P12 */
  periodicCycleStep: number;
  /** Effective km accumulated since last periodic service (mountain segments count 1.25x) */
  periodicEffectiveKm: number;
  /** Sim timestamp (sec) when last periodic service (or PA) completed */
  lastPeriodicCheckSimSec: number;
  /** Effective km accumulated since last Balai Yasa PA / Overhaul */
  paEffectiveKm: number;
  /** Sim timestamp (sec) when last Balai Yasa PA / Overhaul completed */
  lastPaSimSec: number;
  /** Active maintenance tier currently being serviced while status === 'maintenance' */
  activeServiceKind?: MaintenanceKind | null;
  /** Facility handling active maintenance ('depot' for Habis Dinas/P1-P12, 'balai_yasa' for PA) */
  activeServiceFacility?: MaintenanceFacility | null;
  /** Assigned Balai Yasa facility name (e.g. 'Balai Yasa Yogyakarta') when undergoing PA */
  activeBalaiYasaName?: string | null;
  /** One-shot alert deduplication key */
  lastAlertKey?: string | null;
}

export type JourneyChangeKind = 'depot' | 'divert' | 'blb';

export interface ActiveShuntRun {
  kind: 'depot_to_station' | 'station_to_depot';
  fromStationId: string;
  toStationId: string;
  pathStationIds: string[];
  pathSegmentIds: string[];
  currentPathIndex: number;
  segmentProgress: number;
  speedKmh: number;
  startedSimSec?: number;
  /** Remaining realistic push-pull cab-change pause (sim sec) at a reversing terminus/station before backing out */
  reversalPauseSec?: number;
}

export interface TrainPendingTransition {
  kind: 'reassign' | 'maintenance';
  /** 'auto' = stops gracefully upon reaching targetStationId; 'manual' = immediate switch */
  mode: 'auto' | 'manual';
  /** Station where the train will finish its current leg & switch to the new schedule or depot maintenance */
  targetStationId: string;
  targetRouteId?: string | null;
  parking?: { facility: MaintenanceFacility; stationId: string };
  journeyChange?: JourneyChangeKind;
  targetDirection?: 1 | -1;
  targetTripNo?: number;
  targetDepartureMin?: number;
  targetSlotId?: string;
  /** Specific maintenance kind queued (auto-picked if omitted) */
  maintenanceKind?: MaintenanceKind;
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

export type DelayCauseCategory =
  | 'crossing'
  | 'overtake'
  | 'headway'
  | 'speed_limit'
  | 'tsr'
  | 'dwell_overcrowd'
  | 'late_departure'
  | 'fuel'
  | 'hazard_blb'
  | 'crew'
  | 'rescue_priority';

export interface DelayCauseRecord {
  category: DelayCauseCategory;
  minutes: number;
  label: string;
  detail?: string;
  stationCode?: string;
}

export interface TrainDelayDiagnosis {
  /** Authoritative delay in minutes (max of accumulated hold/incident delay & live GAPEKA schedule variance) */
  totalDelayMin: number;
  /** Live schedule variance in minutes vs synchronized GAPEKA timetable (positive = behind, negative = ahead) */
  scheduleVarianceMin: number;
  /** True when totalDelayMin >= 1 */
  isDelayed: boolean;
  /** Concise Indonesian status badge text */
  statusLabel: string;
  /** Dominant root cause if delayed */
  primaryCause: DelayCauseRecord | null;
  /** Sorted contributing causes (largest delay contribution first) */
  causes: DelayCauseRecord[];
}

export type BlbReason =
  | 'mechanical'
  | 'brake_failure_derailment'
  | 'collision'
  | 'flood'
  | 'landslide'
  | 'crossing_vehicle'
  | 'earthquake'
  | 'human_error'
  | 'laa_outage'
  | 'krl_door_fault';

export type TrackHazardKind =
  | 'flood'
  | 'landslide'
  | 'crossing_vehicle'
  | 'earthquake'
  | 'derailment'
  | 'collision'
  | 'laa_power_outage';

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
  /** Maintenance tier performed on the swapped-out locomotive */
  serviceKind?: MaintenanceKind;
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
  /** Optional ID referencing a player-created CustomLivery in GameState.customLiveries */
  customLiveryId?: string | null;
  locoSpecId: string;
  /** Optional second locomotive for Traksi Ganda (Double Traction) heavy haul consists */
  secondaryLocoSpecId?: string | null;
  carriageSpecIds: string[];
  /** Optional per-carriage customization (bogie, seat layout, facilities, trainmark, livery override) */
  carriageConfigs?: Array<CarriageCustomConfig | null>;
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
  /** One connection decision per waiting departure, expires at the committed departure time. */
  connectionDecision?: { routeId: string; slotId?: string; untilSimSec: number };
  totalKm: number;
  passengersOnboard: {
    economy: number;
    executive: number;
    luxury: number;
  };
  /** Live freight cargo currently loaded aboard a KA Barang trainset */
  cargoOnboard?: {
    commodityId: FreightCommodityId;
    tons: number;
    contractId?: string | null;
    ratePerTonKm: number;
  } | null;
  /** Cumulative metric tons delivered by this trainset */
  totalTonsDelivered?: number;
  lastStationId: string;
  breakdownFixCost: number;
  tripsCompleted: number;
  /** Current diesel fuel remaining inside this locomotive's onboard tank (liters) */
  fuelLiters?: number;
  /** Signal hold reason when waiting at a station siding or block signal */
  signalHoldReason?: SignalHoldReason;
  /** Display name of the opposing or faster train causing the signal hold */
  signalBlockedByTrain?: string;
  /** Segment ID currently causing the single-track / block / overtake signal hold */
  signalBlockedSegId?: string;
  /** Reserved destination platform track (1..N) locked during station approach for smooth wesel routing */
  approachingPlatformTrack?: number | null;
  /** Current directional sub-block index (0..N-1) within currentSegmentIndex */
  currentBlockIndex?: number;
  /** Sim timestamp when train entered current signal queue (FIFO tie-breaker & anti-starvation aging) */
  signalQueueEnteredSimSec?: number;
  /** Live 1-based position in the signal queue for the blocked track/platform (1 = next to clear) */
  signalQueuePosition?: number;
  /** Active signal aspect currently governing this train (green=Semboyan 5, yellow=Semboyan 6, red=Semboyan 7) */
  activeSignalAspect?: SignalAspect;
  /** Segment progress (0..1) where a train is physically halted before a mid-block or home red signal */
  signalStopProgress?: number | null;
  /** Departing platform track (1..N) remembered while exiting station throat wesel onto mainline */
  departingPlatformTrack?: number | null;
  /** Cumulative minutes delayed by signal holds during the current trip */
  delayMin?: number;
  /** Recorded root-cause breakdown of delays accumulated during the current trip */
  delayCauses?: DelayCauseRecord[];
  /** Scheduled GAPEKA departure minute-of-day (0..1439) for the current/next leg */
  scheduledDepartureMin?: number;
  /** Simulation clock in seconds when the current one-way trip departed */
  tripDepartureSimSec?: number;
  /** Active GAPEKA PP trip number (1..6) */
  /** Jarak perjalanan ini yang ditempuh dengan kabin sesak */
  crowdedKm?: number;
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
  manualStopAtStation?: boolean;
  /** Cumulative active duty hours worked since last depot maintenance (accelerates mechanical fatigue) */
  activeDutyHours?: number;
  /** Sim timestamp (sec) when the trainset entered breakdown (tracks prolonged unaddressed outage) */
  breakdownSinceSimSec?: number;
  /** One-shot proactive wear alert threshold tracker (legacy compat) */
  wearAlertLevel?: 'none' | 'warn25' | 'crit20';
  /** Real-world 3-tier maintenance state (Habis Dinas, Berkala P1-P12, Overhaul PA Balai Yasa) */
  maintenance?: TrainMaintenanceState;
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
  delayRefundPaidAtSimSec?: number;
  /** Accumulated daily shunting / cleaning / turnaround rest minutes (target >= 180 min / 3 hours per day) */
  dailyRestMin?: number;
  /** Coach interior cleanliness & comfort readiness (0..100, degrades when dailyRestMin < 180) */
  cleanlinessPct?: number;
  /** Temporary dynamic detour station sequence around a blocked track hazard */
  detourStationIds?: string[];
  /** Physical live depot shunting run (Langsir Depo <-> Stasiun Keberangkatan 30m pre-departure or end-of-day) */
  activeShuntRun?: ActiveShuntRun | null;
  /** Temporary dynamic detour segment sequence around a blocked track hazard */
  detourSegmentIds?: string[];
  /** Currently occupied 1-based platform track number (Jalur 1..N) when staged at a station platform */
  assignedPlatformTrack?: number | null;
  /** Currently occupied 1-based freight siding slot when loading/unloading at a Freight Terminal */
  assignedFreightSidingSlot?: number | null;
  /** Physical stabling location: on track, station platform (Jalur), Depo yard, or Balai Yasa */
  stablingLocation?: TrainStablingLocation;
  /** Physical Depo station ID where this train is stabled when its departure station has no Depo (e.g. GMR -> JAKK / JNG) */
  stablingDepotStationId?: string | null;
  /** Nearby station ID where this train is temporarily staged on an available platform (<=2h layover overflow, avoids remote Depo shunt) */
  stagingStationId?: string | null;
  /** Balai Yasa facility ID where this trainset was originally assembled */
  assembledAtBalaiYasaId?: string;
  /** Configured food & beverage item IDs served in this trainset's dining car (M1/MP1). Undefined = starter menu when hasDining. */
  diningMenuItemIds?: string[];
  /** Today's cumulative dining gross sales on this trainset (Rp) */
  todayDiningRevenue?: number;
  /** Today's cumulative dining net profit after HPP on this trainset (Rp) */
  todayDiningProfit?: number;
  /** Today's total food & beverage portions sold on this trainset */
  todayDiningUnitsSold?: number;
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
  /** Round-trip (PP) frequency per day (1..6 intercity, 1..36 KRL commuter) */
  tripsPerDay: number;
  /** Minutes between successive outbound trips when tripsPerDay > 1 */
  headwayMin: number;
  /** True once player explicitly saves timetable */
  configured?: boolean;
  /** Jadwal bawaan yang belum disentuh pemain; jamnya mengikuti penugasan kereta pertama */
  autoDefault?: boolean;
  /** Optional per-trip custom departure times (overrides uniform headway when set) */
  customTripBlocks?: CustomTripSlotBlock[];
  /** Optional extra PP frequency slots added specifically to utilize idle trainsets */
  extraIdleSlots?: ExtraIdleTripSlot[];
}

export interface Route {
  id: string;
  name: string;
  color: string;
  /** Service category: defaults to 'passenger'/'intercity'; 'freight' for KA Barang; 'commuter' for KRL LAA 1500V DC */
  serviceType?: ServiceType;
  /** Primary cargo commodity hauled on a freight route */
  commodityId?: FreightCommodityId;
  /** Operator freight tariff in Rp per ton-km */
  freightTariffPerTonKm?: number;
  /** Optional active B2B FreightContract ID paired with this freight route */
  freightContractId?: string | null;
  stationIds: string[];
  /** Optional user-selected intermediate via station used for shortest-path routing and circular round-trips */
  viaStationId?: string;
  /** Ordered list of user-selected intermediate via stations when editing a multi-waypoint corridor */
  viaStationIds?: string[];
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
  /** Reserve existing services when publishing the first GAPEKA. */
  prioritizeExistingGapeka?: boolean;
  totalRevenue: number;
  totalPassengers: number;
  /** Cumulative metric tons hauled on this freight route */
  totalCargoTons?: number;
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
  /** Penumpang hari ini ditimbang jarak; todayPassengers menghitung ulang orang yang sama di tiap petak */
  todayRiders?: number;
  /** Today's rolling metric tons hauled on this freight route */
  todayCargoTons?: number;
  /** Trip yang tuntas hari ini */
  todayTrips?: number;
  /** Jumlah menit terlambat dari semua trip hari ini */
  todayDelayMin?: number;
  /** Pemakaian kursi hari ini per kelas */
  todayClasses?: Partial<Record<ServiceClass, RouteClassToday>>;
  /** Tarif sebelum diubah pertama kali di chapter yang sedang berjalan, dan hari perubahan terakhir */
  fareBefore?: RouteFares;
  fareChangedDay?: number;
  todayCompensationCost?: number;
  totalCompensationCost?: number;
  dailyFinance?: RouteFinanceDay[];
}

/** Kelas pasar penumpang; kursi luxury dihitung sebagai eksekutif */
export type ServiceClass = 'economy' | 'executive';

export interface RouteClassToday {
  /** Kursi-km yang disediakan dan yang terisi, untuk okupansi rata-rata harian */
  seatKm: number;
  filledSeatKm: number;
  /** Trainset yang sudah menuntaskan trip */
  trainIds: string[];
}

export interface RouteClassDay {
  trains: number;
  loadPct: number;
}

export interface RouteFinanceDay {
  day: number;
  revenue: number;
  cost: number;
  /** Trip yang tuntas hari itu. Kosong di riwayat dari versi lama. */
  trips?: number;
  /** Jumlah menit terlambat dari semua trip hari itu */
  delayMin?: number;
  /** Pemakaian kursi hari itu per kelas. Kosong untuk kelas yang tidak dijual. */
  classes?: Partial<Record<ServiceClass, RouteClassDay>>;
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
  /** Separate Balai Yasa overhaul bays (starts at 2, upgradeable up to level 5) */
  balaiYasaSlots?: number;
  balaiYasaSlotLevel?: number;
  /** Optional Depot automation: auto-queue P1-P12 when due at terminus */
  autoSchedulePeriodic?: boolean;
  /** Optional Depot automation: auto-queue PA Balai Yasa when due at terminus */
  autoSchedulePa?: boolean;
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

export type ContractOfferKind = 'fare' | 'new_route' | 'new_region' | 'freight';

/** Penanda kontrak yang dibuat dari pola jaringan pemain, bukan kontrak khusus bawaan game */
export interface ContractOffer {
  kind: ContractOfferKind;
  issuedAtDay: number;
  /** Hari terakhir (inklusif) tawaran bisa diterima */
  expiresAtDay: number;
  /** Hari kontraknya tuntas atau gagal dicatat papan kontrak */
  closedAtDay?: number;
}

export interface ContractBoardState {
  seq: number;
  /** Pasangan stasiun yang belum boleh ditawarkan lagi, sampai hari yang tercatat */
  pairReadyDay: Record<string, number>;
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
  /** Hari terakhir (inklusif) untuk menuntaskan kontrak; kosong pada kontrak dari simpanan lama */
  deadlineDay?: number;
  /** Jumlah yang dibayar bila gagal, dikunci saat kontrak diterima */
  breachRepayRp?: number;
  /** Hari kontrak terakhir gagal; menentukan kapan boleh diambil lagi */
  failedAtDay?: number;
  durationDays?: number;
  /** Reputasi saat tuntas; kontrak khusus memakai nilai bawaan */
  rewardRep?: number;
  offer?: ContractOffer;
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
  demandReputation?: number;
  revenue: number;
  cost: number;
  netProfit: number;
  cashEnd: number;
  fuelCost: number;
  electricityCost?: number;
  tacCost: number;
  staffCost: number;
  maintCost: number;
  infraUpkeepCost?: number;
  loanCost?: number;
  bopoPct?: number;
  otpPercent: number;
  /** Trip antarkota dan barang yang tuntas hari itu. Kosong di riwayat dari versi lama. */
  trips?: number;
  /** Penumpang antarkota hari itu. Kosong di riwayat dari versi lama. */
  passengers?: number;
}

export interface IntradayFinanceSnapshot {
  simTimeSec: number;
  label: string;
  revenue: number;
  cost: number;
  netProfit: number;
  cash: number;
}

export interface InfraUpkeepBreakdown {
  stations: number;
  depots: number;
  balaiYasa: number;
  tracks: number;
  freightTerminals?: number;
  govSubsidySavings: number;
  total: number;
}

export interface FinanceLedger {
  todayTicketRevenue: number;
  /** Trip antarkota dan barang yang tuntas hari ini */
  todayTrips?: number;
  /** Reputasi yang sudah didapat hari ini dari kereta yang tiba tepat waktu */
  todayTripReputation?: number;
  todayDiningRevenue: number;
  todayPsoRevenue: number;
  /** Freight cargo & B2B logistics contract revenue booked today */
  todayFreightRevenue?: number;
  /** Regional/Ministry MoU trip & completion subsidies received today */
  todayGovSubsidyRevenue?: number;
  todayFuelSpend: number;
  /** Daily 1500V DC overhead catenary (LAA) traction electricity spend (Rp) */
  todayElectricityCost?: number;
  todayStaffCost: number;
  todayTrackAccessCost: number;
  todayMaintenanceCost: number;
  /** Per-km cabin hospitality & cleaning OPEX accrued today */
  todayCabinOpexCost?: number;
  /** Daily fixed infrastructure upkeep (stations, depots, Balai Yasa, double-track/LAA, freight terminals) */
  todayInfraUpkeepCost?: number;
  /** Daily bank loan interest & overdraft fees paid today */
  todayLoanInterestCost?: number;
  /** Daily bank loan principal amortized today */
  todayLoanPrincipalPaid?: number;
  /** Refunds, bus substitution, delay snacks/meals, clawbacks, & accident compensation paid today */
  todayCompensationCost?: number;
  lifetimeRevenue: number;
  lifetimePassengers: number;
  /** Cumulative metric tons of cargo delivered across lifetime */
  lifetimeCargoTons?: number;
  /** Recorded closing daily financial snapshots (up to 90 sim days) */
  dailyHistory?: DailyFinanceSnapshot[];
  /** Recorded 2-hour intraday cumulative snapshots for the current day */
  intradayHistory?: IntradayFinanceSnapshot[];
}

export type LoanProductId = 'kmk' | 'kia' | 'obligasi_prasarana' | 'talangan_darurat';
export type CreditRating = 'AAA' | 'AA' | 'A' | 'BBB' | 'BB' | 'B';

export interface ActiveLoan {
  id: string;
  productId: LoanProductId;
  title: string;
  principalOriginal: number;
  principalRemaining: number;
  /** Daily declining-balance interest rate in percent (e.g. 0.85 = 0.85%/sim-day) */
  dailyRatePct: number;
  tenorDays: number;
  remainingDays: number;
  dailyPrincipalRp: number;
  takenAtDay: number;
  totalInterestPaid: number;
  isBailout?: boolean;
}

export interface BankingState {
  loans: ActiveLoan[];
  totalInterestPaidLifetime: number;
  totalOverdraftFeesLifetime: number;
  consecutiveNegativeCashDays: number;
  bailoutCount: number;
}

export type GovPartnerAgency =
  | 'kemenhub'
  | 'kemenparekraf'
  | 'kemenbumn'
  | 'pemprov_jabar'
  | 'pemprov_jateng'
  | 'pemda_diy'
  | 'pemprov_jatim'
  | 'pemprov_banten'
  | 'pemkab_banyuwangi'
  | 'pemkab_cilacap';

export type GovContractSchemeId = 'high_cofund_strict' | 'flexible_ops';
export type GovContractStatus = 'available' | 'active' | 'completed' | 'breached';

export interface GovCoopContract {
  id: string;
  agency: GovPartnerAgency;
  agencyName: string;
  agencyBadge: string;
  title: string;
  /** Representative segment IDs (corridor bundle anchors) unlocked upon signing */
  corridorAnchorSegIds: string[];
  /** All individual segment IDs covered by this MoU (resolved dynamically if empty) */
  corridorSegmentIds: string[];
  /** Required corridor endpoints that active train route must connect or traverse */
  fromId: string;
  toId: string;
  /** Intermediate regional stations that the MoU route MUST stop at */
  requiredStopStationIds: string[];
  /** Optional career expansion prerequisite (e.g., commuter_electrification for Soetta) */
  requiredExpansion?: CareerExpansionId;
  /** Active chosen scheme once signed */
  selectedScheme?: GovContractSchemeId;
  /** Effective financial & SLA terms (base = high_cofund_strict; adjusted on signing flexible_ops) */
  coFundPct: number;
  coFundAmountRp: number;
  playerPaidUnlockRp: number;
  tacDiscountPct: number;
  upkeepSubsidyPct: number;
  demandBoostPct: number;
  maxEconomyFare: number;
  minOtpPercent: number;
  minTripsPerDay: number;
  requireExecutiveOrHigher?: boolean;
  requireDiningCar?: boolean;
  targetTrips: number;
  completedTrips: number;
  activationGraceDays: number;
  contractDurationDays: number;
  signedAtDay?: number;
  activationDeadlineDay?: number;
  contractEndDay?: number;
  routeActivated?: boolean;
  subsidyPerTrip: number;
  completionBonus: number;
  rewardRep: number;
  rewardRp: number;
  /** Persen dana patungan yang dibayar saat wanprestasi; di atas 100 berarti ditambah denda */
  clawbackPct: number;
  breachRepPenalty: number;
  status: GovContractStatus;
}

export type GovMouLetterStatus = 'open' | 'signed' | 'expired' | 'withdrawn';

/** Surat penawaran MoU: terbit saat syarat terpenuhi dan hangus bila tidak ditandatangani. */
export interface GovMouLetter {
  contractId: string;
  /** Nomor surat unik per simpanan (nomor urut tidak pernah dipakai ulang) */
  letterNo: string;
  status: GovMouLetterStatus;
  issuedAtDay: number;
  /** Hari terakhir surat masih bisa ditandatangani (inklusif) */
  expiresAtDay: number;
  /** Hari surat ditandatangani, hangus, atau ditarik */
  closedAtDay?: number;
}

export interface GovCoopState {
  contracts: Record<string, GovCoopContract>;
  /** Surat terakhir per kontrak MoU */
  letters: Record<string, GovMouLetter>;
  /** Nomor urut surat terakhir yang diterbitkan */
  letterSeq: number;
  /** Aktif selama catch-up offline: surat dan semua tenggat kontrak berhenti dihitung */
  contractsPaused?: boolean;
  /** Sim day until which new government MoUs are frozen after a breach */
  breachCooldownUntilDay: number;
  totalCoFundedCapexRp: number;
  totalClawbackPaidRp: number;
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
  category: 'otp' | 'service' | 'incident' | 'fare' | 'crew' | 'expansion' | 'social';
}

export type OtpTripOutcome = 'ontime' | 'minor_delay' | 'major_delay' | 'incident';

export interface OtpTripRecord {
  id: string;
  simTimeSec: number;
  trainsetId: string;
  trainName: string;
  routeName: string;
  delayMin: number;
  /** 100 = tepat waktu (<8 mnt), 80 = kru/turnaround ketat, 60 = telat ringan (8-20m), 25 = telat sedang (20-45m), 0-15 = telat berat/insiden */
  score: number;
  outcome: OtpTripOutcome;
  reason: string;
}

export interface OfflineCatchupReport {
  elapsedRealSec: number;
  elapsedSimMin: number;
  revenueEarned: number;
  fuelUsedLiters: number;
  tripsCompleted: number;
  passengersCarried: number;
  cargoTonsCarried?: number;
  stoppedForFuel: boolean;
  incidents: string[];
}

export type GameMode = 'career' | 'sandbox';
export type SaveSlotId = 'slot_1' | 'slot_2' | 'slot_3' | 'slot_4';
export type CareerExpansionId =
  | 'passenger'
  | 'freight'
  | 'tourism'
  | 'commuter_electrification';

export type ResearchBranch =
  | 'traction'
  | 'coach_eco'
  | 'coach_exec'
  | 'hospitality'
  | 'infrastructure'
  | 'expansion';

export interface ResearchState {
  researchPoints: number;
  lifetimeResearchPoints: number;
  unlockedNodeIds: string[];
  unlockedExpansions: CareerExpansionId[];
  /** Fulfilled engineering component IDs per research node (nodeId -> componentId[]) */
  fulfilledComponents?: Record<string, string[]>;
}

export interface CompanyProfile {
  name: string;
  code: string; // 2-4 chars painted on locomotive emblem
  primaryColor: string;
  accentColor: string;
  tempoMode: TempoMode;
  startingHub: StartingHub;
  /** Stasiun awal pilihan pemain. Kosong di simpanan lama yang mulai dari konsesi barat atau timur. */
  homeStationId?: import('./homeStations').HomeStationId;
  gameMode?: GameMode;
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
  /** Trainset consist metadata so Kereta Penolong is treated like a full fleet trainset with evacuation role */
  locoSpecId?: string;
  carriageSpecIds?: string[];
  livery?: LiveryStyle;
  condition?: number; // 0 - 100
  fuelLiters?: number;
  totalKm?: number;
  currentSpeedKmh?: number;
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

export type DiningCategory = 'heavy' | 'drink' | 'snack';

export interface DiningVendorSpec {
  id: string;
  name: string;
  tagline: string;
  originCity: string;
  accentColor: string;
  badgeText: string;
  logoPath: string;
  partnershipFee: number; // One-time contract signing fee (Rp)
  dailyLicenseFee: number; // Daily supply & brand partnership fee (Rp/day)
  isStarter?: boolean;
  reputationBoost: number; // Reputation gain on signing
}

export type DiningPerishability = 'high' | 'medium' | 'low';
export type DiningServingTemp = 'hot' | 'cold' | 'ambient';
export type DiningPriceTier = 'budget' | 'mid' | 'premium';

export interface DiningMenuPreset {
  id: string;
  name: string;
  itemIds: string[];
  isDefault?: boolean;
}

export interface DiningMenuItemSpec {
  id: string;
  vendorId: string;
  name: string;
  category: DiningCategory;
  imagePath: string;
  sellPrice: number; // Harga jual ke penumpang (Rp)
  unitCost: number; // HPP / modal dari vendor (Rp)
  baseAttachRate: number; // Base purchase probability per eligible pax per full leg
  comfortBonus: number; // Extra comfort point contribution (0..3)
  classAffinity: {
    economy: number;
    executive: number;
    luxury: number;
  };
  perishability: DiningPerishability;
  servingTemp: DiningServingTemp;
  priceTier: DiningPriceTier;
  tag: string;
}

export interface DiningState {
  partneredVendorIds: string[];
  /** Custom & default menu preset packages managed centrally in Restorasi */
  presets?: DiningMenuPreset[];
  /** Route-to-preset allocation map (routeId -> presetId). Unmapped routes inherit default preset. */
  routePresetMap?: Record<string, string>;
  todayGrossRevenue: number;
  todayCogs: number;
  todaySpoilageCost?: number;
  todayNetProfit: number;
  todayUnitsSold: number;
  lifetimeGrossRevenue: number;
  lifetimeNetProfit: number;
  lifetimeUnitsSold: number;
  todaySalesByVendor: Record<string, { units: number; revenue: number; profit: number }>;
  todaySalesByItem: Record<string, { units: number; revenue: number; profit: number }>;
}

export interface FreightTerminalState {
  stationId: string;
  level: 0 | 1 | 2 | 3;
  slots: number;
  sidingLengthM: number;
  handlingSpeedMult: number;
}

export interface FreightContract {
  id: string;
  partnerName: string;
  partnerBadge: string;
  title: string;
  commodityId: FreightCommodityId;
  fromId: string;
  toId: string;
  targetTons: number;
  deliveredTons: number;
  rateBonusPct: number;
  upfrontGrantRp: number;
  completionBonusRp: number;
  breachPenaltyRp: number;
  minOtpPercent: number;
  durationDays: number;
  signedAtDay?: number;
  deadlineDay?: number;
  rewardRep: number;
  rewardRp: number;
  requireDoubleTractionOrCC205?: boolean;
  status: 'available' | 'active' | 'completed' | 'breached';
  offer?: ContractOffer;
}

export interface GameState {
  commuter?: import('./commuter').CommuterState;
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
  /** Embedded Track Editor map overrides snapshot saved per-slot (local & cloud) so custom layouts survive resets/device switches */
  embeddedMapOverrides?: import('./mapOverrides').MapOverrideBundle;
  trainsets: Record<string, Trainset>;
  /** Depot rolling stock inventory storing detached / idle locomotives & carriages */
  depotInventory?: DepotInventory;
  routes: Record<string, Route>;
  fuel: FuelState;
  staff: StaffState;
  psoContracts: Record<string, PsoContract>;
  /** Papan tawaran kontrak dari pola */
  contractBoard?: ContractBoardState;
  /** Kontrak yang tuntas sejak pencatatan ini ada: PSO, MoU, dan kargo */
  contractsCompleted?: number;
  claimedMilestones: Record<string, boolean>;
  finance: FinanceLedger;
  newsLog: NewsLogItem[];
  /** Recent history of positive & negative reputation changes */
  reputationLog?: ReputationEvent[];
  /** Rolling 20-trip punctuality & incident history driving transparent OTP% */
  otpHistory?: OtpTripRecord[];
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
  /** 6 Javanese Balai Yasa workshop facilities (1 unlocked at start; rest locked until unlocked by player) */
  balaiYasa?: Record<string, BalaiYasaFacility>;
  /** Research & Development (KSP-style tech tree) & Career Expansion unlocks */
  research?: ResearchState;
  /** Kereta Makan (Restorasi) local F&B vendor partnerships & live sales metrics */
  dining?: DiningState;
  /** Bank credit facilities, bonds, & negative-cash solvency tracking */
  banking?: BankingState;
  /** Ministry & Regional Government (Pemda/Pemprov) corridor co-funding MoU contracts */
  govCoop?: GovCoopState;
  /** Freight terminals & sidings built/upgraded per station (stationId -> FreightTerminalState) */
  freightTerminals?: Record<string, FreightTerminalState>;
  /** B2B / BUMN Freight cargo contracts across Java */
  freightContracts?: Record<string, FreightContract>;
  /** Player-designed custom liveries created in the built-in Livery Editor */
  customLiveries?: CustomLivery[];
  /** Livery that new trainsets get, from customLiveries */
  companyLiveryId?: string | null;
  /** Saved custom carriage blueprints (bogie + seat layout + facilities + livery) for 1-click ordering */
  coachBlueprints?: CoachBlueprint[];
  /** Running serial numbers per rolling-stock class prefix for auto-generated authentic trainmarks */
  trainmarkSeq?: Record<string, number>;
  /** WargaNet Indonesian social media feed, viral escalation & complaint handling state */
  social?: import('./netizenTypes').SocialMediaState;
  /** Misi utama per chapter, arah perusahaan, dan kartu tujuan */
  campaign?: import('./campaign').CampaignState;
}
