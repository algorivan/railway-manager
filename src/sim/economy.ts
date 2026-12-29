import { resolveEffectiveCarriageStats } from './carriageCustomization';
import { computeLegDiningSales, computeTrainDiningSummary } from './diningCatalog';
import { ensureBalaiYasaMap, getStationPlatformCount, STATION_PLATFORM_CONFIG } from './facilities';
import {
  computeDeDupedSubtripFares,
  createMarketLocalFares,
  evaluateCorridorFareMarket,
  evaluateIntraNetworkCompetition,
  evaluateModalCompetition,
  getMarketRecommendedFares,
  getStationMarketProfile,
  type CompetingRouteSnapshot,
  type CompetitionLevel,
  type CorridorFareMarketResult,
  type IntraNetworkClassCompetition,
  type IntraNetworkCompetitionProfile,
  type ModalCompetitionProfile,
  type ModalRegimeId,
  type SeatClassKey,
  type StationMarketProfile,
} from './fareMarket';
import {
  ensureFreightTerminals,
  FREIGHT_TERMINAL_LEVELS,
  isFreightCarriageSpec,
  isFreightTrainset,
} from './freight';
import { getGovCorridorDemandMultiplier, getGovInfraUpkeepSubsidyRatio } from './govContracts';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from './javaData';
import { getSocialRouteDemandMultiplier } from './netizenTypes';

export {
  computeDeDupedSubtripFares,
  createMarketLocalFares,
  evaluateCorridorFareMarket,
  evaluateIntraNetworkCompetition,
  evaluateModalCompetition,
  getMarketRecommendedFares,
  getStationMarketProfile,
  type CompetingRouteSnapshot,
  type CompetitionLevel,
  type CorridorFareMarketResult,
  type IntraNetworkClassCompetition,
  type IntraNetworkCompetitionProfile,
  type ModalCompetitionProfile,
  type ModalRegimeId,
  type SeatClassKey,
  type StationMarketProfile,
};
import {
  getCleanlinessComfortFactor,
  getFinancialPolicy,
  getFinancialPolicyTrustMultiplier,
} from './opsSystems';
import type {
  ConsistMetrics,
  ContractConsistOrder,
  FreightCommodityId,
  GameState,
  InfraUpkeepBreakdown,
  Route,
  RouteFares,
  ServiceType,
  Station,
  Trainset,
} from './types';

/**
 * Balanced Tycoon Weekly Accounting Cycle:
 * 1 simulated GAPEKA day books 7 commercial operating days (1 pekan buku) uniformly across
 * all operating revenues & operating costs (tickets, dining, depot fuel, TAC, cabin OPEX,
 * payroll, & fixed infrastructure upkeep). Keeps authentic Indonesian ticket prices (Rp 95k GMR-BD),
 * solar prices (Rp 9.6k-16.2k/L), and Miliaran CapEx while delivering 35-50% operating margins
 * (BOPO 50-65%) and ~12-22 sim-day fleet payback ROI.
 */
export const FINANCIAL_CYCLE_DAYS = 7;

/** Real-world PLN 1500V DC LAA traction electricity tariff (Rp/kWh; ~40-60% cheaper than diesel per seat-km) */
export const ELECTRICITY_PRICE_PER_KWH = 1_650;
/** Kemenhub Commuter Line PSO eligibility: commuter fare <= Rp 8.000 & network OTP >= 85% */
export const KRL_PSO_MAX_FARE = 8_000;
export const KRL_PSO_MIN_OTP = 85;

export function isElectricEmuLoco(locoSpecId: string): boolean {
  return LOCO_CATALOG[locoSpecId]?.tractionType === 'electric_emu';
}

export function isElectricEmuCarriage(carriageSpecId: string): boolean {
  return CARRIAGE_CATALOG[carriageSpecId]?.tractionType === 'electric_emu';
}

export function isElectricEmuTrain(train: Pick<Trainset, 'locoSpecId'>): boolean {
  return isElectricEmuLoco(train.locoSpecId);
}

export function isCommuterRoute(route?: Pick<Route, 'serviceType'> | null): boolean {
  return route?.serviceType === 'commuter';
}

export function isRouteFullyElectrified(
  state: Pick<GameState, 'segments'>,
  segmentIds: string[]
): boolean {
  if (segmentIds.length === 0) return false;
  return segmentIds.every((sid) => Boolean(state.segments[sid]?.isElectrified));
}

export function getRecommendedCommuterFare(distanceKm: number): number {
  const d = Math.max(5, distanceKm);
  const raw = 3_000 + d * 80;
  return Math.max(3_000, Math.min(12_000, Math.round(raw / 500) * 500));
}

export function getRecommendedCommuterFares(distanceKm: number): RouteFares {
  const f = getRecommendedCommuterFare(distanceKm);
  return { economy: f, executive: f, luxury: f };
}

export function computeCommuterPsoSubsidyPerPax(fare: number, otpPercent: number): number {
  if (fare > KRL_PSO_MAX_FARE || otpPercent < KRL_PSO_MIN_OTP) return 0;
  if (fare <= 5_000) return 3_200;
  const ratio = Math.max(0, Math.min(1, (KRL_PSO_MAX_FARE - fare) / (KRL_PSO_MAX_FARE - 5_000)));
  return Math.round(2_000 + 1_200 * ratio);
}

export function computeEmuSegmentElectricityCost(
  distanceKm: number,
  electricityKwhPerKm: number
): { kwh: number; costRp: number } {
  const kwh = Number(Math.max(0, distanceKm * electricityKwhPerKm).toFixed(2));
  const costRp = Math.round(kwh * ELECTRICITY_PRICE_PER_KWH * FINANCIAL_CYCLE_DAYS);
  return { kwh, costRp };
}

export interface CarriageGenEconSpec {
  /** Passenger willingness-to-pay / sub-class tariff yield multiplier */
  yieldMult: number;
  /** Per-km cabin cleaning, hospitality, & AC maintenance OPEX (Rp/km per physical trip) */
  cabinOpexPerKm: number;
  /** Demand comfort modifier on long-haul (>250 km) journeys */
  longHaulMult: number;
  /** Maximum load factor ratio (1.10 standing for Gen 1 K3; 1.00 strictly seated for Gen 2/3 & K1/LX) */
  maxLoadFactor: number;
}

export const CARRIAGE_GEN_ECONOMICS: Record<string, CarriageGenEconSpec> = {
  K3_STD:          { yieldMult: 1.00, cabinOpexPerKm: 1_800, longHaulMult: 0.86, maxLoadFactor: 1.10 },
  K3_PREM:         { yieldMult: 1.62, cabinOpexPerKm: 2_400, longHaulMult: 1.00, maxLoadFactor: 1.00 },
  K3_NEWGEN:       { yieldMult: 1.98, cabinOpexPerKm: 3_000, longHaulMult: 1.06, maxLoadFactor: 1.00 },
  K1_GEN1:         { yieldMult: 1.00, cabinOpexPerKm: 3_600, longHaulMult: 0.96, maxLoadFactor: 1.00 },
  K1_GEN2:         { yieldMult: 1.18, cabinOpexPerKm: 4_400, longHaulMult: 1.02, maxLoadFactor: 1.00 },
  K1_EXEC:         { yieldMult: 1.38, cabinOpexPerKm: 5_200, longHaulMult: 1.08, maxLoadFactor: 1.00 },
  K1_LUXURY:       { yieldMult: 1.36, cabinOpexPerKm: 7_800, longHaulMult: 1.14, maxLoadFactor: 1.00 },
  M1_DINING:       { yieldMult: 1.00, cabinOpexPerKm: 3_200, longHaulMult: 1.00, maxLoadFactor: 1.00 },
  MP_DINING_POWER: { yieldMult: 1.00, cabinOpexPerKm: 3_800, longHaulMult: 1.00, maxLoadFactor: 1.00 },
  P_POWER:         { yieldMult: 1.00, cabinOpexPerKm: 2_000, longHaulMult: 1.00, maxLoadFactor: 1.00 },
  KRL_T8500_M:     { yieldMult: 0.96, cabinOpexPerKm: 700,   longHaulMult: 0.68, maxLoadFactor: 1.20 },
  KRL_203_M:       { yieldMult: 0.98, cabinOpexPerKm: 730,   longHaulMult: 0.70, maxLoadFactor: 1.20 },
  KRL_205_M:       { yieldMult: 1.00, cabinOpexPerKm: 750,   longHaulMult: 0.72, maxLoadFactor: 1.20 },
  KRL_TM6000_M:    { yieldMult: 1.04, cabinOpexPerKm: 780,   longHaulMult: 0.75, maxLoadFactor: 1.20 },
  KRL_TM7000_M:    { yieldMult: 1.03, cabinOpexPerKm: 770,   longHaulMult: 0.74, maxLoadFactor: 1.20 },
  KRL_I9000_M:     { yieldMult: 1.08, cabinOpexPerKm: 820,   longHaulMult: 0.78, maxLoadFactor: 1.20 },
  KRL_EA203_M:     { yieldMult: 1.28, cabinOpexPerKm: 1_150, longHaulMult: 0.92, maxLoadFactor: 1.05 },
  KRL_CLI_M:       { yieldMult: 1.18, cabinOpexPerKm: 900,   longHaulMult: 0.85, maxLoadFactor: 1.20 },
  KRL_CLI225_M:    { yieldMult: 1.22, cabinOpexPerKm: 920,   longHaulMult: 0.87, maxLoadFactor: 1.20 },
  GD_FLAT:         { yieldMult: 1.00, cabinOpexPerKm: 1_100, longHaulMult: 1.00, maxLoadFactor: 1.00 },
  GB_BOX:          { yieldMult: 1.00, cabinOpexPerKm: 1_150, longHaulMult: 1.00, maxLoadFactor: 1.00 },
  KKW_TANK:        { yieldMult: 1.00, cabinOpexPerKm: 1_300, longHaulMult: 1.00, maxLoadFactor: 1.00 },
  KKBW_OPEN:       { yieldMult: 1.00, cabinOpexPerKm: 1_050, longHaulMult: 1.00, maxLoadFactor: 1.00 },
};

export interface ConsistEconomicsProfile {
  yieldMult: { economy: number; executive: number; luxury: number };
  longHaulMult: { economy: number; executive: number; luxury: number };
  maxEconomyLoadFactor: number;
  cabinOpexPerKm: number;
  avgYieldMult: number;
}

/** Computes seat-weighted generation yield, long-haul comfort factor, standing cap, & cabin OPEX/km */
export function getConsistEconomicsProfile(carriageSpecIds: string[]): ConsistEconomicsProfile {
  const acc = {
    economy: { seats: 0, yieldSum: 0, lhSum: 0, capSum: 0 },
    executive: { seats: 0, yieldSum: 0, lhSum: 0 },
    luxury: { seats: 0, yieldSum: 0, lhSum: 0 },
  };
  let cabinOpexPerKm = 0;

  for (const cid of carriageSpecIds) {
    const spec = CARRIAGE_CATALOG[cid];
    const ge = CARRIAGE_GEN_ECONOMICS[cid] ?? {
      yieldMult: 1.0,
      cabinOpexPerKm: 2_200,
      longHaulMult: 1.0,
      maxLoadFactor: 1.0,
    };
    cabinOpexPerKm += ge.cabinOpexPerKm;
    if (!spec) continue;
    if (spec.role === 'economy' || spec.role === 'commuter') {
      acc.economy.seats += spec.seats;
      acc.economy.yieldSum += spec.seats * ge.yieldMult;
      acc.economy.lhSum += spec.seats * ge.longHaulMult;
      acc.economy.capSum += spec.seats * ge.maxLoadFactor;
    } else if (spec.role === 'executive') {
      acc.executive.seats += spec.seats;
      acc.executive.yieldSum += spec.seats * ge.yieldMult;
      acc.executive.lhSum += spec.seats * ge.longHaulMult;
    } else if (spec.role === 'luxury') {
      acc.luxury.seats += spec.seats;
      acc.luxury.yieldSum += spec.seats * ge.yieldMult;
      acc.luxury.lhSum += spec.seats * ge.longHaulMult;
    }
  }

  const ecoY = acc.economy.seats > 0 ? acc.economy.yieldSum / acc.economy.seats : 1.0;
  const execY = acc.executive.seats > 0 ? acc.executive.yieldSum / acc.executive.seats : 1.0;
  const luxY = acc.luxury.seats > 0 ? acc.luxury.yieldSum / acc.luxury.seats : 1.0;
  const totalPaxSeats = acc.economy.seats + acc.executive.seats + acc.luxury.seats;
  const avgYieldMult =
    totalPaxSeats > 0
      ? Number(
          (
            (acc.economy.yieldSum + acc.executive.yieldSum + acc.luxury.yieldSum) /
            totalPaxSeats
          ).toFixed(2)
        )
      : 1.0;

  return {
    yieldMult: {
      economy: Number(ecoY.toFixed(3)),
      executive: Number(execY.toFixed(3)),
      luxury: Number(luxY.toFixed(3)),
    },
    longHaulMult: {
      economy: acc.economy.seats > 0 ? Number((acc.economy.lhSum / acc.economy.seats).toFixed(3)) : 1.0,
      executive:
        acc.executive.seats > 0 ? Number((acc.executive.lhSum / acc.executive.seats).toFixed(3)) : 1.0,
      luxury: acc.luxury.seats > 0 ? Number((acc.luxury.lhSum / acc.luxury.seats).toFixed(3)) : 1.0,
    },
    maxEconomyLoadFactor:
      acc.economy.seats > 0 ? Number((acc.economy.capSum / acc.economy.seats).toFixed(3)) : 1.0,
    cabinOpexPerKm,
    avgYieldMult,
  };
}

export interface StationClassDemand {
  total: number;
  economy: number;
  executive: number;
  luxury: number;
  economySharePct: number;
  executiveSharePct: number;
  luxurySharePct: number;
  profileLabel: string;
}

export type StationDemandArchetype = 'commuter' | 'airport' | 'tourism' | 'intercity';

export interface DynamicDemandBreakdown {
  /** Combined effective multiplier applied to base demand */
  totalMultiplier: number;
  timeMultiplier: number;
  dayOfWeekMultiplier: number;
  reputationMultiplier: number;
  corridorSynergyMultiplier: number;
  saturationMultiplier: number;
  archetype: StationDemandArchetype;
  windowLabel: string;
  dayLabel: string;
  isWeekend: boolean;
  reputationByClass: {
    economy: number;
    executive: number;
    luxury: number;
  };
}

export interface StationDynamicDemandSnapshot {
  baseDailyDemand: number;
  effectiveDailyDemand: number;
  archetype: StationDemandArchetype;
  breakdown: DynamicDemandBreakdown;
  byClass: StationClassDemand;
}

export interface CorridorClassPool {
  dailyEconomy: number;
  dailyExecutive: number;
  dailyLuxury: number;
  perTripEconomy: number;
  perTripExecutive: number;
  perTripLuxury: number;
}

export interface TariffAnalysis {
  breakEvenPerSeat: number;
  idealFare: number;
  /** Market-calibrated benchmark fare (distance + station WTP + demand + competition) */
  marketBenchmarkFare?: number;
  /** Deviation of current fare from market benchmark in percent (+ = pricier, - = cheaper) */
  marketDeviationPct?: number;
  /** Demand share multiplier from intra-network overlapping route competition (0.70 .. 1.12) */
  intraDemandMult?: number;
  intraStatusLabel?: string;
  modalLevel?: CompetitionLevel;
  /** Raw demand-to-capacity ratio (can exceed 1.0 when underpriced -> overcrowding!) */
  rawLoadRatio: number;
  loadFactor: number; // capped 0..1.35 for display (100%+ = overcrowded)
  overcrowdingPenalty: number; // Phi_overcrowd from SIMULATION_RULES §4.1.2
  mood: 'overcrowd' | 'murah' | 'ideal' | 'mahal' | 'ditinggal';
  moodLabel: string;
  rivalSummary: string;
}

export interface OrderComplianceItem {
  label: string;
  met: boolean;
}

export interface OrderComplianceResult {
  isCompliant: boolean;
  items: OrderComplianceItem[];
}

// Piecewise convex elasticity config (eliminates 2.45x Executive/Luxury fare-gouging exploit!)
const CONVEX_ELASTICITY: Record<
  'economy' | 'executive' | 'luxury',
  { lowExp: number; knee: number; highExp: number; cliff: number }
> = {
  economy:   { lowExp: 1.45, knee: 1.05, highExp: 3.4, cliff: 2.15 },
  executive: { lowExp: 0.95, knee: 1.1, highExp: 3.0, cliff: 2.3 },
  luxury:    { lowExp: 0.8, knee: 1.12, highExp: 2.8, cliff: 2.45 },
};

// Benchmark boarding + per-km rates from railway-manager ECONOMY_RULES.md §3.1.1
const BENCHMARK_BOARDING = { economy: 15_000, executive: 50_000, luxury: 150_000 };
const BENCHMARK_PER_KM = { economy: 450, executive: 1_250, luxury: 3_500 };

/** Checks whether a locomotive + carriages consist fulfills a contract's custom consistOrder */
export function evaluateContractConsistOrder(
  locoSpecId: string,
  carriageSpecIds: string[],
  order: ContractConsistOrder
): OrderComplianceResult {
  const items: OrderComplianceItem[] = [];
  let ecoCount = 0;
  let execCount = 0;
  let luxCount = 0;
  let hasDining = false;
  let hasPower = false;

  for (const cid of carriageSpecIds) {
    const spec = CARRIAGE_CATALOG[cid];
    if (!spec) continue;
    if (spec.role === 'economy') ecoCount++;
    else if (spec.role === 'executive') execCount++;
    else if (spec.role === 'luxury') luxCount++;
    else if (spec.role === 'dining') hasDining = true;
    else if (spec.role === 'power') hasPower = true;
    else if (spec.role === 'dining_power') {
      hasDining = true;
      hasPower = true;
    }
  }

  if (order.allowedLocoIds && order.allowedLocoIds.length > 0) {
    items.push({
      label: `Lokomotif ${order.allowedLocoIds.join(' / ')}`,
      met: order.allowedLocoIds.includes(locoSpecId),
    });
  }
  if (order.minEconomyCars) {
    items.push({
      label: `Min. ${order.minEconomyCars}× Kereta Ekonomi (${ecoCount}/${order.minEconomyCars})`,
      met: ecoCount >= order.minEconomyCars,
    });
  }
  if (order.minExecutiveCars) {
    items.push({
      label: `Min. ${order.minExecutiveCars}× Kereta Eksekutif (${execCount}/${order.minExecutiveCars})`,
      met: execCount >= order.minExecutiveCars,
    });
  }
  if (order.minLuxuryCars) {
    items.push({
      label: `Min. ${order.minLuxuryCars}× Kereta Luxury (${luxCount}/${order.minLuxuryCars})`,
      met: luxCount >= order.minLuxuryCars,
    });
  }
  if (order.requireDiningCar) {
    items.push({
      label: 'Wajib 1× Kereta Makan (M1)',
      met: hasDining,
    });
  }
  if (order.requirePowerCar) {
    items.push({
      label: 'Wajib 1× Kereta Pembangkit (P)',
      met: hasPower,
    });
  }

  return {
    isCompliant: items.every((i) => i.met),
    items,
  };
}

export function computeConsistMetrics(
  locoSpecId: string,
  carriageSpecIds: string[],
  minPlatformLengthM = 300,
  carriageConfigs?: Array<import('./types').CarriageCustomConfig | null>,
  secondaryLocoSpecId?: string | null
): ConsistMetrics {
  const loco = LOCO_CATALOG[locoSpecId] ?? LOCO_CATALOG.CC201;
  const isElectricEmu = loco.tractionType === 'electric_emu';
  const secondaryLoco =
    !isElectricEmu && secondaryLocoSpecId && LOCO_CATALOG[secondaryLocoSpecId]
      ? LOCO_CATALOG[secondaryLocoSpecId]
      : null;
  const isDoubleTraction = Boolean(secondaryLoco);

  let totalLengthM = loco.lengthM + (secondaryLoco ? secondaryLoco.lengthM : 0);
  let totalWeightTons = isElectricEmu ? 35 : 0;
  let fuelPerKmL = isElectricEmu
    ? 0
    : loco.fuelPerKmL + (secondaryLoco ? secondaryLoco.fuelPerKmL * 0.85 : 0);
  let rawElectricityKwhPerKm = isElectricEmu ? (loco.electricityKwhPerKm ?? 2.0) : 0;
  const maxCarriages = secondaryLoco
    ? Math.min(30, Math.round((loco.maxCarriages + secondaryLoco.maxCarriages) * 0.9))
    : loco.maxCarriages;
  const maxWeightTons = secondaryLoco
    ? Math.round((loco.maxWeightTons + secondaryLoco.maxWeightTons) * 0.95)
    : loco.maxWeightTons;
  const locoMaxSpeedKmh = secondaryLoco
    ? Math.min(loco.maxSpeedKmh, secondaryLoco.maxSpeedKmh)
    : loco.maxSpeedKmh;

  let economySeats = isElectricEmu ? (loco.seats ?? 54) : 0;
  let standingCapacity = isElectricEmu ? (loco.standingCapacity ?? 106) : 0;
  let executiveSeats = 0;
  let luxurySeats = 0;
  let hasDining = false;
  let hasPowerCar = isElectricEmu;
  let netPowerKw = isElectricEmu ? 0 : 110;
  let comfortSum = isElectricEmu ? (loco.comfort ?? 70) : 0;
  let passengerCoachCount = isElectricEmu ? 1 : 0;
  let hasMixedIncompatibleCar = false;
  let hasMixedEmuSeries = false;
  let freightWagonCount = 0;
  let cargoCapacityTons = 0;
  let cargoVolumeTeu = 0;
  let loadingMinutesBase = 0;
  const supportedCommoditySet = new Set<FreightCommodityId>();
  let bogieSpeedCap = Infinity;
  let freightSpeedCap = Infinity;

  for (let i = 0; i < carriageSpecIds.length; i++) {
    const cid = carriageSpecIds[i];
    const spec = CARRIAGE_CATALOG[cid];
    if (!spec) continue;
    const isEmuCar = spec.tractionType === 'electric_emu' || spec.role === 'commuter';
    if (isElectricEmu && !isEmuCar) hasMixedIncompatibleCar = true;
    if (!isElectricEmu && isEmuCar) hasMixedIncompatibleCar = true;
    if (isElectricEmu && isEmuCar && loco.emuSeriesId && spec.emuSeriesId && loco.emuSeriesId !== spec.emuSeriesId) {
      hasMixedEmuSeries = true;
    }

    const isFreightWagon = isFreightCarriageSpec(spec);
    const customCfg = !isFreightWagon && !isEmuCar ? (carriageConfigs?.[i] ?? null) : null;
    const eff = customCfg ? resolveEffectiveCarriageStats(spec, customCfg) : null;
    const seats = eff ? eff.seats : spec.seats;
    const comfort = eff ? eff.comfort : spec.comfort;
    const weightTons = eff ? eff.weightTons : spec.weightTons;
    const powerKw = eff ? eff.powerKw : spec.powerKw;
    if (eff && customCfg?.bogieId) {
      bogieSpeedCap = Math.min(bogieSpeedCap, eff.maxSpeedKmh);
    }

    totalLengthM += spec.lengthM;
    totalWeightTons += weightTons;
    if (isElectricEmu) {
      rawElectricityKwhPerKm += spec.electricityKwhPerKm ?? 1.25;
      standingCapacity += spec.standingCapacity ?? 0;
    } else {
      fuelPerKmL += spec.extraFuelPerKmL;
      netPowerKw += powerKw;
    }

    if (isFreightWagon) {
      freightWagonCount++;
      cargoCapacityTons += spec.cargoCapacityTons ?? 0;
      cargoVolumeTeu += spec.cargoVolumeTeu ?? 0;
      loadingMinutesBase += spec.loadingMinutesPerCar ?? 2.5;
      if (spec.maxSpeedKmh) {
        freightSpeedCap = Math.min(freightSpeedCap, spec.maxSpeedKmh);
      }
      for (const comm of spec.supportedCommodities ?? []) {
        supportedCommoditySet.add(comm);
      }
    } else if (spec.role === 'economy' || spec.role === 'commuter') {
      economySeats += seats;
      comfortSum += comfort;
      passengerCoachCount++;
    } else if (spec.role === 'executive') {
      executiveSeats += seats;
      comfortSum += comfort;
      passengerCoachCount++;
    } else if (spec.role === 'luxury') {
      luxurySeats += seats;
      comfortSum += comfort;
      passengerCoachCount++;
    } else if (spec.role === 'dining') {
      hasDining = true;
    } else if (spec.role === 'power') {
      hasPowerCar = true;
    } else if (spec.role === 'dining_power') {
      hasDining = true;
      hasPowerCar = true;
    }
  }

  const regenDiscount = isElectricEmu ? 1 - Math.max(0, Math.min(25, loco.regenBrakingPct ?? 0)) / 100 : 1;
  const electricityKwhPerKm = isElectricEmu
    ? Number((rawElectricityKwhPerKm * regenDiscount).toFixed(2))
    : 0;
  const totalSeats = economySeats + executiveSeats + luxurySeats;
  const totalCommuterCapacity = isElectricEmu ? totalSeats + standingCapacity : totalSeats;
  const hasPassengerUnits = passengerCoachCount > 0 || hasDining || hasPowerCar;
  const hasMixed = freightWagonCount > 0 && hasPassengerUnits;
  const isFreightConsist = !isElectricEmu && freightWagonCount > 0 && !hasPassengerUnits;
  const serviceType: ServiceType = isFreightConsist
    ? 'freight'
    : isElectricEmu
      ? 'commuter'
      : 'passenger';
  const grossLoadedWeightTons = totalWeightTons + cargoCapacityTons;
  const avgComfort =
    passengerCoachCount > 0
      ? Math.min(100, Math.round(comfortSum / passengerCoachCount + (hasDining ? 7 : 0)))
      : 50;

  const warnings: string[] = [];
  if (hasMixedIncompatibleCar) {
    warnings.push(
      isElectricEmu
        ? 'Rangkaian KRL hanya dapat dirangkai dengan kereta motor KRL (tidak boleh campur gerbong antarkota).'
        : 'Kereta motor KRL tidak kompatibel dengan lokomotif diesel.'
    );
  }
  if (hasMixedEmuSeries) {
    warnings.push('Gunakan seri KRL yang seragam dalam satu rangkaian stamformasi.');
  }
  if (isElectricEmu && 1 + carriageSpecIds.length < 4) {
    warnings.push('Stamformasi KRL minimal SF4 (1 kabin + 3 kereta motor).');
  }
  if (hasMixed) {
    warnings.push('Tidak dapat mencampur kereta penumpang/layanan dengan gerbong barang dalam satu rangkaian.');
  }
  if (carriageSpecIds.length > maxCarriages) {
    warnings.push(`Melebihi batas tarik loko (${carriageSpecIds.length}/${maxCarriages} gerbong).`);
  }
  const effectiveCheckWeight = isFreightConsist ? grossLoadedWeightTons : totalWeightTons;
  if (effectiveCheckWeight > maxWeightTons) {
    warnings.push(
      isFreightConsist
        ? `Beban kotor bermuatan (${Math.round(effectiveCheckWeight)}t) melebihi daya tarik (${maxWeightTons}t). Gunakan CC 205 atau Traksi Ganda.`
        : `Beban rangkaian (${totalWeightTons}t) melebihi daya tarik (${maxWeightTons}t).`
    );
  }
  if (totalLengthM > minPlatformLengthM) {
    warnings.push(
      isFreightConsist
        ? `Panjang rangkaian (${Math.round(totalLengthM)}m) melebihi panjang jalur siding (${minPlatformLengthM}m).`
        : `Panjang rangkaian (${Math.round(totalLengthM)}m) melebihi peron (${minPlatformLengthM}m).`
    );
  }
  if (!isElectricEmu && !isFreightConsist && netPowerKw < 0) {
    warnings.push('Daya listrik AC kurang! Tambahkan Kereta Pembangkit (P) atau Campuran (MP1).');
  }
  if (!isFreightConsist && !hasMixed && totalSeats === 0) {
    warnings.push('Tambahkan minimal 1 kereta penumpang.');
  }
  if (isFreightConsist && cargoCapacityTons <= 0) {
    warnings.push('Tambahkan minimal 1 gerbong barang.');
  }

  const weightRatio = effectiveCheckWeight / Math.max(1, maxWeightTons);
  const speedPenalty = !isElectricEmu && weightRatio > 0.85 ? 10 : 0;
  const rawMaxSpeed = Math.max(55, locoMaxSpeedKmh - speedPenalty);
  let effectiveMaxSpeed = Number.isFinite(bogieSpeedCap)
    ? Math.min(rawMaxSpeed, bogieSpeedCap)
    : rawMaxSpeed;
  if (Number.isFinite(freightSpeedCap)) {
    effectiveMaxSpeed = Math.min(effectiveMaxSpeed, freightSpeedCap);
  }

  return {
    totalLengthM: Math.round(totalLengthM),
    totalWeightTons: Math.round(totalWeightTons * 10) / 10,
    maxSpeedKmh: effectiveMaxSpeed,
    fuelPerKmL: isElectricEmu ? 0 : Number(fuelPerKmL.toFixed(2)),
    isElectricEmu,
    electricityKwhPerKm,
    standingCapacity,
    totalCommuterCapacity,
    economySeats,
    executiveSeats,
    luxurySeats,
    totalSeats,
    hasDining: isElectricEmu ? false : hasDining,
    hasPowerCar,
    netPowerKw: isFreightConsist ? 0 : netPowerKw,
    avgComfort,
    carriageCount: carriageSpecIds.length,
    maxCarriages,
    maxWeightTons,
    serviceType,
    isDoubleTraction,
    cargoCapacityTons: Math.round(cargoCapacityTons),
    cargoVolumeTeu,
    grossLoadedWeightTons: Math.round(grossLoadedWeightTons * 10) / 10,
    supportedCommodities: Array.from(supportedCommoditySet),
    freightWagonCount,
    loadingMinutesBase: Math.round(loadingMinutesBase * 10) / 10,
    isValid: warnings.length === 0,
    warnings,
  };
}

const DAY_LABELS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;

const AIRPORT_STATION_IDS = new Set(['BST']);
const COMMUTER_HUB_IDS = new Set([
  'JAKK', 'MRI', 'THB', 'JNG', 'BKS', 'CKR', 'BOO', 'DP', 'TNG', 'TPK', 'NMO',
  'SRP', 'PDL', 'CCL', 'CMI', 'KAC', 'SDA', 'WO',
]);
const TOURISM_HERITAGE_IDS = new Set([
  'BD', 'YK', 'LPN', 'SLO', 'ML', 'MLK', 'SI', 'GRT', 'BWI', 'KTG', 'CP', 'PWT',
]);

export function classifyStationArchetype(station: Station): StationDemandArchetype {
  if (AIRPORT_STATION_IDS.has(station.id)) return 'airport';
  if (COMMUTER_HUB_IDS.has(station.id) || station.stationClass === 'kecil') return 'commuter';
  if (TOURISM_HERITAGE_IDS.has(station.id) || station.terrain === 'highland') return 'tourism';
  return 'intercity';
}

/**
 * Class-differentiated Reputation Demand Multiplier (baseline 1.00x at reputation = 50):
 * - Economy:   0.72x (rep 0) -> 1.00x (rep 50) -> 1.24x (rep 100)
 * - Executive: 0.56x (rep 0) -> 1.00x (rep 50) -> 1.40x (rep 100)
 * - Luxury:    0.38x (rep 0) -> 1.00x (rep 50) -> 1.62x (rep 100)
 */
export function getReputationDemandMultiplier(
  reputation: number,
  seatClass?: 'economy' | 'executive' | 'luxury'
): number {
  const rep = Math.max(0, Math.min(100, reputation));
  const delta = (rep - 50) / 50; // -1.0 .. +1.0
  if (seatClass === 'economy') {
    return Number((1.0 + (delta >= 0 ? delta * 0.24 : delta * 0.28)).toFixed(3));
  }
  if (seatClass === 'executive') {
    return Number((1.0 + (delta >= 0 ? delta * 0.4 : delta * 0.44)).toFixed(3));
  }
  if (seatClass === 'luxury') {
    return Number((1.0 + (delta >= 0 ? delta * 0.62 : delta * 0.62)).toFixed(3));
  }
  // Weighted network average
  return Number((1.0 + (delta >= 0 ? delta * 0.34 : delta * 0.36)).toFixed(3));
}

export function getSimDayOfWeekInfo(simTimeSec: number): {
  dayIndex: number; // 0=Sen .. 6=Min
  dayLabel: string;
  isWeekend: boolean;
  isFridayEvening: boolean;
  hour: number;
} {
  const dayNumber = Math.floor(Math.max(0, simTimeSec) / 86400);
  const dayIndex = dayNumber % 7;
  const hour = Math.floor((Math.max(0, simTimeSec) / 3600) % 24);
  const isWeekend = dayIndex === 5 || dayIndex === 6;
  const isFridayEvening = dayIndex === 4 && hour >= 16;
  return {
    dayIndex,
    dayLabel: DAY_LABELS_ID[dayIndex],
    isWeekend,
    isFridayEvening,
    hour,
  };
}

/**
 * Archetype-aware Time-of-Day & Day-of-Week demand curve:
 * - Commuter: sharp morning (06-09) & evening (16-19) weekday rush; quieter weekends & late night
 * - Airport: strong early flights (04-08) & evening arrivals (17-22) all week
 * - Tourism/Highland: strong Fri evening + Sat/Sun leisure surge + daytime sightseeing (09-16)
 * - Intercity: strong morning express (06-09) + evening/night sleeper (18-23) + weekend surge
 */
export function getContextualTimeDemand(
  simTimeSec: number,
  archetype: StationDemandArchetype = 'intercity',
  routeDistanceKm?: number
): {
  timeMultiplier: number;
  dayOfWeekMultiplier: number;
  windowLabel: string;
  dayLabel: string;
  isWeekend: boolean;
  hour: number;
} {
  const { dayLabel, isWeekend, isFridayEvening, hour } = getSimDayOfWeekInfo(simTimeSec);
  const isLongHaul = (routeDistanceKm ?? 0) >= 320;
  const isShortCommuter = routeDistanceKm !== undefined && routeDistanceKm <= 110;

  let timeMultiplier = 1.0;
  let windowLabel = 'Normal';

  if (archetype === 'airport') {
    if (hour >= 4 && hour < 9) {
      timeMultiplier = 1.48;
      windowLabel = 'Flight Pagi';
    } else if (hour >= 17 && hour < 22) {
      timeMultiplier = 1.44;
      windowLabel = 'Flight Malam';
    } else if (hour >= 9 && hour < 17) {
      timeMultiplier = 1.08;
      windowLabel = 'Flight Siang';
    } else {
      timeMultiplier = 0.58;
      windowLabel = 'Dini Hari';
    }
  } else if (archetype === 'commuter' || isShortCommuter) {
    if (hour >= 6 && hour < 9) {
      timeMultiplier = isWeekend ? 1.12 : 1.85;
      windowLabel = isWeekend ? 'Pagi Santai' : 'Rush Pagi';
    } else if (hour >= 16 && hour < 20) {
      timeMultiplier = isWeekend ? 1.18 : 1.82;
      windowLabel = isWeekend ? 'Sore Libur' : 'Rush Sore';
    } else if (hour >= 9 && hour < 16) {
      timeMultiplier = 0.88;
      windowLabel = 'Siang';
    } else if (hour >= 4 && hour < 6) {
      timeMultiplier = 0.92;
      windowLabel = 'Subuh';
    } else if (hour >= 20 && hour < 23) {
      timeMultiplier = 0.78;
      windowLabel = 'Malam';
    } else {
      timeMultiplier = 0.25;
      windowLabel = 'Dini Hari';
    }
  } else if (archetype === 'tourism') {
    if (hour >= 7 && hour < 11) {
      timeMultiplier = 1.42;
      windowLabel = 'Wisata Pagi';
    } else if (hour >= 11 && hour < 16) {
      timeMultiplier = 1.24;
      windowLabel = 'Wisata Siang';
    } else if (hour >= 16 && hour < 20) {
      timeMultiplier = 1.36;
      windowLabel = 'Arus Balik';
    } else if (hour >= 20 && hour < 23) {
      timeMultiplier = 1.02;
      windowLabel = 'Malam';
    } else if (hour >= 5 && hour < 7) {
      timeMultiplier = 0.9;
      windowLabel = 'Subuh';
    } else {
      timeMultiplier = 0.32;
      windowLabel = 'Dini Hari';
    }
  } else {
    // Intercity / Trans-Jawa
    if (hour >= 6 && hour < 9) {
      timeMultiplier = 1.42;
      windowLabel = 'Puncak Pagi';
    } else if (hour >= 15 && hour < 19) {
      timeMultiplier = 1.36;
      windowLabel = 'Puncak Sore';
    } else if (hour >= 19 && hour < 23) {
      timeMultiplier = isLongHaul ? 1.46 : 1.18;
      windowLabel = isLongHaul ? 'KA Malam Prima' : 'Kereta Malam';
    } else if (hour >= 9 && hour < 15) {
      timeMultiplier = 0.94;
      windowLabel = 'Siang Normal';
    } else if (hour >= 4 && hour < 6) {
      timeMultiplier = 0.82;
      windowLabel = 'Subuh';
    } else {
      timeMultiplier = isLongHaul ? 0.52 : 0.35;
      windowLabel = 'Dini Hari';
    }
  }

  let dayOfWeekMultiplier = 1.0;
  if (archetype === 'commuter') {
    dayOfWeekMultiplier = isWeekend ? 0.84 : 1.08;
  } else if (archetype === 'tourism') {
    dayOfWeekMultiplier = isWeekend ? 1.32 : isFridayEvening ? 1.24 : 0.95;
  } else if (archetype === 'airport') {
    dayOfWeekMultiplier = isWeekend || isFridayEvening ? 1.14 : 1.02;
  } else {
    dayOfWeekMultiplier = isWeekend ? 1.18 : isFridayEvening ? 1.16 : 1.0;
  }

  return {
    timeMultiplier: Number(timeMultiplier.toFixed(2)),
    dayOfWeekMultiplier: Number(dayOfWeekMultiplier.toFixed(2)),
    windowLabel,
    dayLabel,
    isWeekend,
    hour,
  };
}

/** 6-window Time-of-Day demand multiplier curve from SIMULATION_RULES §5.2.2 */
export function getTimeOfDayMultiplier(simTimeSec: number): {
  multiplier: number;
  label: string;
  hour: number;
} {
  const hour = Math.floor((simTimeSec / 3600) % 24);
  if (hour >= 6 && hour < 9) return { multiplier: 1.4, label: 'Puncak Pagi', hour };
  if (hour >= 15 && hour < 19) return { multiplier: 1.35, label: 'Puncak Sore', hour };
  if (hour >= 19 && hour < 23) return { multiplier: 1.1, label: 'Kereta Malam', hour };
  if (hour >= 9 && hour < 15) return { multiplier: 0.9, label: 'Siang Normal', hour };
  if (hour >= 4 && hour < 6) return { multiplier: 0.8, label: 'Subuh', hour };
  return { multiplier: 0.35, label: 'Dini Hari', hour };
}

/** Service Frequency Multiplier F(f) = 1.0 - 0.7 * e^(-0.45 * f) (SIMULATION_RULES §5.2.4) */
export function calculateFrequencyMultiplier(tripsPerDay: number): number {
  const f = Math.max(1, tripsPerDay);
  return Number((1.0 - 0.7 * Math.exp(-0.45 * f)).toFixed(3));
}

/** Overcrowding Dwell Penalty Phi_overcrowd (SIMULATION_RULES §4.1.2) */
export function calculateOvercrowdingPenalty(loadFactorRatio: number): number {
  if (loadFactorRatio <= 1.0) return 0;
  if (loadFactorRatio <= 1.5) return Number((1.5 * (loadFactorRatio - 1.0)).toFixed(3));
  return Number((0.75 + 3.0 * (loadFactorRatio - 1.5)).toFixed(3));
}

/** Authoritative benchmark fare P_boarding + P_per_km * D_km (ECONOMY_RULES §3.1.1) */
export function getRecommendedFares(distanceKm: number): RouteFares {
  const d = Math.max(10, distanceKm);
  const roundTo5k = (v: number) => Math.max(15_000, Math.round(v / 5_000) * 5_000);
  return {
    economy: roundTo5k(BENCHMARK_BOARDING.economy + BENCHMARK_PER_KM.economy * d),
    executive: roundTo5k(BENCHMARK_BOARDING.executive + BENCHMARK_PER_KM.executive * d),
    luxury: roundTo5k(BENCHMARK_BOARDING.luxury + BENCHMARK_PER_KM.luxury * d),
  };
}

/** Builds default local station-to-station fares calibrated by each segment's station demand & competition */
export function createDefaultLocalFares(
  state: GameState,
  segmentIds: string[],
  routeId?: string
): Record<string, RouteFares> {
  return createMarketLocalFares(state, segmentIds, routeId);
}

/**
 * Piecewise Convex Elasticity:
 * - Moderate sensitivity near benchmark fare (allows strategic premium pricing for Exec/Luxury)
 * - Steep elastic drop above knee threshold (eliminates the 2.45x gouging exploit!)
 * - Scales steepness above knee by modalElasticityMult (>1 in hyper-competitive Whoosh/Flight/KRL corridors, <1 in captive rail)
 */
export function calculatePowerLawElasticity(
  fare: number,
  benchmarkFare: number,
  seatClass: 'economy' | 'executive' | 'luxury',
  modalElasticityMult = 1.0
): number {
  if (benchmarkFare <= 0) return 1;
  const ratio = fare / benchmarkFare;
  const cfg = CONVEX_ELASTICITY[seatClass];
  if (ratio >= cfg.cliff) return 0;
  const clamped = Math.max(0.4, ratio);
  if (clamped <= cfg.knee) {
    return Math.pow(clamped, -cfg.lowExp);
  }
  const atKnee = Math.pow(cfg.knee, -cfg.lowExp);
  const excess = clamped / cfg.knee;
  const effHighExp = cfg.highExp * Math.max(0.82, Math.min(1.25, modalElasticityMult));
  return atKnee * Math.pow(excess, -effHighExp);
}

/**
 * Routes of the same service type between the same two terminals share one pool of passengers,
 * so splitting a fleet over copies of a route does not create new demand.
 */
export function getDuplicateRouteDemandMultiplier(
  state: Pick<GameState, 'routes'>,
  route: Route
): number {
  const terminalKey = (r: Route) =>
    [r.stationIds[0], r.stationIds[r.stationIds.length - 1]].sort().join('|');
  const serviceType = (r: Route) =>
    r.serviceType === 'freight' || r.serviceType === 'commuter' ? r.serviceType : 'intercity';
  const key = terminalKey(route);
  const twins = Object.values(state.routes).filter(
    (r) => r.active && serviceType(r) === serviceType(route) && terminalKey(r) === key
  ).length;
  return twins <= 1 ? 1 : Math.max(0.25, Math.pow(twins, -0.45));
}

/** Upper bound of each daily profit bracket and the share the state takes inside it */
const CONCESSION_LEVY_BRACKETS: Array<{ upToRp: number; rate: number }> = [
  { upToRp: 3_000_000_000, rate: 0 },
  { upToRp: 8_000_000_000, rate: 0.1 },
  { upToRp: 20_000_000_000, rate: 0.22 },
  { upToRp: 50_000_000_000, rate: 0.38 },
  { upToRp: Infinity, rate: 0.55 },
];

/** Progressive concession levy (PNBP) on one day's profit. Losses and small profits pay nothing. */
export function computeDailyConcessionLevy(dailyProfitRp: number): number {
  let levy = 0;
  let floor = 0;
  for (const { upToRp, rate } of CONCESSION_LEVY_BRACKETS) {
    if (dailyProfitRp <= floor) break;
    levy += (Math.min(dailyProfitRp, upToRp) - floor) * rate;
    floor = upToRp;
  }
  return Math.round(levy);
}

/** Load above ~113% of the seats is what passengers complain about */
export const OVERCROWDING_COMPLAINT_THRESHOLD = 0.2;
export const OVERCROWDING_REP_PENALTY = 0.15;

/** Reputation erosion per trip when operator prices fares aggressively above fair benchmark */
export function getFareGougingReputationPenalty(
  fare: number,
  effectiveBenchmark: number,
  seatClass: 'economy' | 'executive' | 'luxury'
): number {
  if (effectiveBenchmark <= 0) return 0;
  const ratio = fare / effectiveBenchmark;
  const threshold = seatClass === 'luxury' ? 1.45 : seatClass === 'executive' ? 1.38 : 1.3;
  if (ratio <= threshold) return 0;
  return Number(Math.min(1.8, (ratio - threshold) * 2.2).toFixed(2));
}

export function analyzeClassTariff(
  fare: number,
  seatClass: 'economy' | 'executive' | 'luxury',
  distanceKm: number,
  fuelPricePerLiter: number,
  reputation: number,
  otpPercent: number,
  avgComfort: number,
  tripsPerDay = 3,
  marketContext?: CorridorFareMarketResult
): TariffAnalysis {
  const idealFares = marketContext ? marketContext.fares : getRecommendedFares(distanceKm);
  const baseIdeal = idealFares[seatClass];
  const modalElasticityMult = marketContext ? marketContext.modal.elasticityMult : 1.0;
  const intraClass = marketContext?.intra.byClass[seatClass];
  const intraDemandMult = intraClass ? intraClass.demandShareMult : 1.0;

  // Quality Q(q) & Reputation R(rep) & Frequency F(f) from SIMULATION_RULES §5.2
  const qualityIndex = 0.7 + 0.3 * (avgComfort / 100);
  const repFactor = 0.5 + 0.5 * (reputation / 100);
  const freqFactor = calculateFrequencyMultiplier(tripsPerDay);
  const otpFactor = 0.85 + 0.15 * (otpPercent / 100);

  const idealFare = Math.max(
    15_000,
    Math.round((baseIdeal * (0.88 + (reputation / 100) * 0.12 + (avgComfort / 100) * 0.06)) / 5_000) *
      5_000
  );

  // Power-law elasticity + modal steepness + intra-network route competition share shift
  const elasticity = calculatePowerLawElasticity(fare, baseIdeal, seatClass, modalElasticityMult);
  const rawLoadRatio = Number(
    (
      0.86 *
      elasticity *
      intraDemandMult *
      (0.65 + 0.45 * freqFactor) *
      qualityIndex *
      repFactor *
      otpFactor *
      1.18
    ).toFixed(3)
  );
  const loadFactor = Math.min(1.35, Math.max(0, rawLoadRatio));
  const overcrowdingPenalty = calculateOvercrowdingPenalty(loadFactor);

  // Direct OPEX per seat including weight-based TAC (ECONOMY_RULES §4.1)
  const tripFuelCost = distanceKm * 3.4 * fuelPricePerLiter;
  const tacCost = distanceKm * (25_000 + 5_000 * 2.4);
  const fixedCrewShare = 1_600_000 * Math.min(1, distanceKm / 120);
  const seatWeight = seatClass === 'economy' ? 280 : seatClass === 'executive' ? 140 : 65;
  const breakEvenPerSeat = Math.max(
    10_000,
    Math.round((tripFuelCost + tacCost + fixedCrewShare) / seatWeight / 1_000) * 1_000
  );

  let mood: TariffAnalysis['mood'];
  let moodLabel: string;
  if (loadFactor > 1.04) {
    mood = 'overcrowd';
    moodLabel = 'Penuh Sesak! (Dwell Melar)';
  } else if (loadFactor >= 0.92) {
    mood = 'murah';
    moodLabel = 'Laris Tinggi (Sangat Diminati)';
  } else if (loadFactor >= 0.72) {
    mood = 'ideal';
    moodLabel = 'Okupansi Sehat (75–95%)';
  } else if (loadFactor >= 0.4) {
    mood = 'mahal';
    moodLabel = 'Agak Mahal (Sepi Sebagian)';
  } else {
    mood = 'ditinggal';
    moodLabel = 'Terlalu Mahal (Ditinggal)';
  }

  const rivalSummary = marketContext
    ? `Pesaing: ${marketContext.modal.rivalByClass[seatClass]}`
    : distanceKm > 300
      ? seatClass === 'economy'
        ? 'Pesaing: Bus AKAP Trans-Jawa'
        : 'Pesaing: Pesawat & Tol'
      : 'Pesaing: Shuttle & Bus Tol';

  const marketDeviationPct =
    baseIdeal > 0 ? Math.round(((fare - baseIdeal) / baseIdeal) * 100) : 0;

  return {
    breakEvenPerSeat,
    idealFare,
    marketBenchmarkFare: baseIdeal,
    marketDeviationPct,
    intraDemandMult,
    intraStatusLabel: intraClass?.statusLabel,
    modalLevel: marketContext?.modal.level,
    rawLoadRatio,
    loadFactor,
    overcrowdingPenalty,
    mood,
    moodLabel,
    rivalSummary,
  };
}

export function getRequiredStaff(state: GameState): {
  masinis: number;
  kondektur: number;
  teknisi: number;
  stasiun: number;
} {
  const trainList = Object.values(state.trainsets);
  const trainCount = Math.max(1, trainList.length);
  let passengerTrains = 0;
  let doubleTractionCount = 0;
  for (const t of trainList) {
    if (!isFreightTrainset(t)) passengerTrains++;
    if (t.secondaryLocoSpecId) doubleTractionCount++;
  }
  const effectivePassengerCount = trainList.length === 0 ? 1 : passengerTrains;
  let weightedStations = 0;
  for (const s of Object.values(state.stations)) {
    if (!s.unlocked) continue;
    if (s.stationClass === 'besar') weightedStations += 2;
    else if (s.stationClass === 'menengah') weightedStations += 1;
    else weightedStations += 0.25;
  }
  const freightTerminals = ensureFreightTerminals(state);
  let terminalStaffWeight = 0;
  for (const term of Object.values(freightTerminals)) {
    if (term.level > 0) terminalStaffWeight += term.level * 0.5;
  }
  return {
    masinis: trainCount * 2 + doubleTractionCount,
    kondektur: effectivePassengerCount * 2,
    teknisi: Math.max(2, trainCount + state.fuel.serviceSlots),
    stasiun: Math.max(3, Math.ceil(weightedStations + terminalStaffWeight)),
  };
}

export function getDailyStaffPayroll(state: GameState): number {
  const { masinis, kondektur, teknisi, stasiun, salaryMultiplier, trainingLevel } = state.staff;
  const base =
    masinis * 420_000 + kondektur * 300_000 + teknisi * 360_000 + stasiun * 260_000;
  const trainingCost = (trainingLevel - 1) * 450_000;
  return Math.round((base * salaryMultiplier + trainingCost) * FINANCIAL_CYCLE_DAYS);
}

/**
 * Daily Fixed Infrastructure Upkeep (weekly accounting basis per sim-day):
 * Unlocked stations (by class + extra platforms), Depots (+ workshop bays),
 * unlocked Balai Yasa (+ PA bays), Double-Track / Electrified corridors, and Freight Terminals.
 * Automatically deducts active Ministry/Pemda MoU upkeep subsidies (25-70%).
 */
export function computeDailyInfrastructureUpkeep(
  state: Pick<
    GameState,
    'stations' | 'segments' | 'fuel' | 'balaiYasa' | 'company' | 'govCoop' | 'freightTerminals'
  >
): InfraUpkeepBreakdown {
  let stationsGross = 0;
  let stationsNet = 0;
  let depots = 0;
  let balaiYasa = 0;
  let tracksGross = 0;
  let tracksNet = 0;
  let freightTerminalsCost = 0;

  for (const st of Object.values(state.stations)) {
    if (!st.unlocked) continue;
    const base =
      st.stationClass === 'besar'
        ? 9_000_000
        : st.stationClass === 'menengah'
          ? 4_500_000
          : 800_000;
    const defPlat =
      STATION_PLATFORM_CONFIG[st.stationClass]?.defaultCount ??
      STATION_PLATFORM_CONFIG.menengah.defaultCount;
    const extraPlat = Math.max(0, getStationPlatformCount(st) - defPlat);
    const stCost = base + extraPlat * 1_500_000;
    const subRatio = getGovInfraUpkeepSubsidyRatio(state, { stationId: st.id });
    stationsGross += stCost;
    stationsNet += Math.round(stCost * (1 - subRatio));

    if (st.hasDepot) {
      depots += 8_000_000;
    }
  }

  depots += Math.max(0, (state.fuel.serviceSlotLevel ?? 1) - 1) * 3_000_000;

  const byMap = ensureBalaiYasaMap(state);
  for (const by of Object.values(byMap)) {
    if (by.unlocked) balaiYasa += 16_000_000;
  }
  balaiYasa += Math.max(0, (state.fuel.balaiYasaSlotLevel ?? 1) - 1) * 5_000_000;

  for (const seg of Object.values(state.segments)) {
    if (!seg.unlocked) continue;
    let segCost = 0;
    if (seg.isDoubleTrack) segCost += seg.distanceKm * 140_000;
    if (seg.isElectrified) segCost += seg.distanceKm * 180_000;
    if (segCost <= 0) continue;
    const subRatio = getGovInfraUpkeepSubsidyRatio(state, { segmentId: seg.id });
    tracksGross += segCost;
    tracksNet += Math.round(segCost * (1 - subRatio));
  }

  const fTerminals = state.freightTerminals ?? {};
  for (const term of Object.values(fTerminals)) {
    if (term.level > 0) {
      freightTerminalsCost += FREIGHT_TERMINAL_LEVELS[term.level]?.dailyUpkeepRp ?? 0;
    }
  }

  const govSubsidySavings = Math.max(0, Math.round(stationsGross - stationsNet + (tracksGross - tracksNet)));
  const total = Math.round(stationsNet + depots + balaiYasa + tracksNet + freightTerminalsCost);

  return {
    stations: Math.round(stationsNet),
    depots: Math.round(depots),
    balaiYasa: Math.round(balaiYasa),
    tracks: Math.round(tracksNet),
    freightTerminals: Math.round(freightTerminalsCost),
    govSubsidySavings,
    total,
  };
}

/** Weight-based Track Access Charge (ECONOMY_RULES §4.1; 0.45x commuter urban EMU LAA tariff) */
export function calculateTrackAccessCharge(
  distanceKm: number,
  totalConsistWeightTons: number,
  isElectricEmu = false
): number {
  const ratePerKm = 25_000 + 5_000 * (totalConsistWeightTons / 100);
  const commuterFactor = isElectricEmu ? 0.45 : 1.0;
  return Math.round(distanceKm * ratePerKm * commuterFactor);
}

export function computeRouteDistance(state: GameState, segmentIds: string[]): number {
  return segmentIds.reduce((acc, sid) => acc + (state.segments[sid]?.distanceKm ?? 0), 0);
}

export interface StationCityPopulationProfile {
  cityName: string;
  /** Served city / metropolitan catchment population in millions (BPS 2024–2025 reference) */
  populationMillions: number;
  /** Demand multiplier for intercity passenger rail (1.00 .. 1.55) */
  intercityDemandMult: number;
  /** High-volume urban commuter multiplier specifically for KRL Commuter mode (1.35 .. 3.25) */
  krlDemandMult: number;
}

interface MetroPopulationCenter {
  cityName: string;
  lat: number;
  lng: number;
  radiusDeg: number;
  populationMillions: number;
  intercityDemandMult: number;
  krlDemandMult: number;
}

const JAVA_METRO_POPULATION_CENTERS: readonly MetroPopulationCenter[] = [
  { cityName: 'DKI Jakarta', lat: -6.195, lng: 106.835, radiusDeg: 0.16, populationMillions: 11.1, intercityDemandMult: 1.24, krlDemandMult: 3.25 },
  { cityName: 'Bekasi – Cikarang', lat: -6.245, lng: 107.065, radiusDeg: 0.18, populationMillions: 6.5, intercityDemandMult: 1.18, krlDemandMult: 3.05 },
  { cityName: 'Depok – Bogor Raya', lat: -6.495, lng: 106.81, radiusDeg: 0.23, populationMillions: 8.7, intercityDemandMult: 1.18, krlDemandMult: 3.10 },
  { cityName: 'Tangerang Raya', lat: -6.225, lng: 106.625, radiusDeg: 0.20, populationMillions: 6.8, intercityDemandMult: 1.16, krlDemandMult: 2.95 },
  { cityName: 'Surabaya Raya', lat: -7.285, lng: 112.735, radiusDeg: 0.25, populationMillions: 10.1, intercityDemandMult: 1.22, krlDemandMult: 2.75 },
  { cityName: 'Bandung Raya', lat: -6.915, lng: 107.61, radiusDeg: 0.24, populationMillions: 8.8, intercityDemandMult: 1.20, krlDemandMult: 2.55 },
  { cityName: 'Semarang Raya', lat: -6.985, lng: 110.425, radiusDeg: 0.23, populationMillions: 6.0, intercityDemandMult: 1.16, krlDemandMult: 2.25 },
  { cityName: 'Yogyakarta', lat: -7.79, lng: 110.37, radiusDeg: 0.20, populationMillions: 3.8, intercityDemandMult: 1.18, krlDemandMult: 2.35 },
  { cityName: 'Solo Raya', lat: -7.565, lng: 110.825, radiusDeg: 0.21, populationMillions: 4.6, intercityDemandMult: 1.15, krlDemandMult: 2.20 },
  { cityName: 'Malang Raya', lat: -7.975, lng: 112.635, radiusDeg: 0.20, populationMillions: 3.6, intercityDemandMult: 1.14, krlDemandMult: 2.05 },
  { cityName: 'Serang – Banten', lat: -6.18, lng: 106.16, radiusDeg: 0.22, populationMillions: 3.4, intercityDemandMult: 1.10, krlDemandMult: 2.10 },
  { cityName: 'Karawang', lat: -6.305, lng: 107.305, radiusDeg: 0.16, populationMillions: 2.5, intercityDemandMult: 1.10, krlDemandMult: 2.20 },
  { cityName: 'Cirebon Raya', lat: -6.715, lng: 108.555, radiusDeg: 0.18, populationMillions: 2.6, intercityDemandMult: 1.12, krlDemandMult: 1.85 },
  { cityName: 'Tasikmalaya – Garut', lat: -7.30, lng: 108.15, radiusDeg: 0.24, populationMillions: 2.8, intercityDemandMult: 1.09, krlDemandMult: 1.75 },
  { cityName: 'Sukabumi', lat: -6.92, lng: 106.93, radiusDeg: 0.18, populationMillions: 2.7, intercityDemandMult: 1.09, krlDemandMult: 1.80 },
  { cityName: 'Jember', lat: -8.17, lng: 113.70, radiusDeg: 0.20, populationMillions: 2.6, intercityDemandMult: 1.10, krlDemandMult: 1.75 },
  { cityName: 'Tegal – Brebes', lat: -6.87, lng: 109.10, radiusDeg: 0.18, populationMillions: 2.3, intercityDemandMult: 1.08, krlDemandMult: 1.65 },
  { cityName: 'Pekalongan', lat: -6.89, lng: 109.67, radiusDeg: 0.16, populationMillions: 2.0, intercityDemandMult: 1.07, krlDemandMult: 1.60 },
  { cityName: 'Purwokerto – Banyumas', lat: -7.425, lng: 109.23, radiusDeg: 0.18, populationMillions: 1.8, intercityDemandMult: 1.09, krlDemandMult: 1.70 },
  { cityName: 'Kediri', lat: -7.82, lng: 112.01, radiusDeg: 0.16, populationMillions: 1.9, intercityDemandMult: 1.08, krlDemandMult: 1.65 },
  { cityName: 'Banyuwangi', lat: -8.21, lng: 114.37, radiusDeg: 0.20, populationMillions: 1.8, intercityDemandMult: 1.08, krlDemandMult: 1.60 },
  { cityName: 'Madiun', lat: -7.62, lng: 111.52, radiusDeg: 0.16, populationMillions: 1.5, intercityDemandMult: 1.07, krlDemandMult: 1.55 },
];

const stationPopProfileCache = new WeakMap<Station, StationCityPopulationProfile>();

/**
 * Resolves the served city/metropolitan population catchment profile for any Java station.
 * Scales baseline passenger demand & especially KRL Commuter demand by real city population!
 */
export function getStationCityPopulationProfile(station: Station): StationCityPopulationProfile {
  const cached = stationPopProfileCache.get(station);
  if (cached) return cached;

  let best: MetroPopulationCenter | null = null;
  let bestScore = -1;
  for (let i = 0; i < JAVA_METRO_POPULATION_CENTERS.length; i++) {
    const c = JAVA_METRO_POPULATION_CENTERS[i];
    const dist = Math.hypot(station.lat - c.lat, station.lng - c.lng);
    if (dist <= c.radiusDeg) {
      // Prefer closest high-population metro core
      const score = c.populationMillions * (1.25 - (dist / c.radiusDeg) * 0.5);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
  }

  let profile: StationCityPopulationProfile;
  if (best) {
    profile = {
      cityName: best.cityName,
      populationMillions: best.populationMillions,
      intercityDemandMult: best.intercityDemandMult,
      krlDemandMult: best.krlDemandMult,
    };
  } else {
    const clsPop =
      station.stationClass === 'besar' ? 1.4 : station.stationClass === 'menengah' ? 0.9 : 0.55;
    profile = {
      cityName: station.name,
      populationMillions: clsPop,
      intercityDemandMult: station.stationClass === 'besar' ? 1.14 : station.stationClass === 'menengah' ? 1.06 : 1.0,
      krlDemandMult: station.stationClass === 'besar' ? 1.55 : station.stationClass === 'menengah' ? 1.42 : 1.35,
    };
  }

  stationPopProfileCache.set(station, profile);
  return profile;
}

/**
 * Splits a station's daily passenger demand across Economy, Executive, and Luxury classes
 * based on Station Class ('besar' / 'menengah' / 'kecil') & Terrain ('urban' / 'highland' / 'coastal' / 'valley').
 * - Stasiun Besar: strong Executive & Luxury business/tourism share (~56% Eko / 33% Ekse / 11% Lux)
 * - Stasiun Menengah: balanced intercity mix (~70% Eko / 25% Ekse / 5% Lux)
 * - Stasiun Kecil / Lokal: heavily commuter & local Economy (~86% Eko / 12.5% Ekse / 1.5% Lux)
 */
export function getStationDailyDemandByClass(station: Station): StationClassDemand {
  let ecoShare: number;
  let execShare: number;
  let luxShare: number;

  if (station.classDemandMix) {
    ecoShare = station.classDemandMix.economy;
    execShare = station.classDemandMix.executive;
    luxShare = station.classDemandMix.luxury;
  } else {
    if (station.stationClass === 'besar') {
      ecoShare = 0.56;
      execShare = 0.33;
      luxShare = 0.11;
    } else if (station.stationClass === 'menengah') {
      ecoShare = 0.7;
      execShare = 0.25;
      luxShare = 0.05;
    } else {
      ecoShare = 0.86;
      execShare = 0.125;
      luxShare = 0.015;
    }

    if (station.terrain === 'urban') {
      execShare += 0.03;
      luxShare += 0.015;
      ecoShare -= 0.045;
    } else if (station.terrain === 'highland') {
      execShare += 0.02;
      luxShare += 0.01;
      ecoShare -= 0.03;
    } else {
      ecoShare += 0.015;
      execShare -= 0.01;
      luxShare -= 0.005;
    }
  }

  const sum = Math.max(0.001, ecoShare + execShare + luxShare);
  ecoShare = Math.max(0.05, ecoShare / sum);
  execShare = Math.max(0.02, execShare / sum);
  luxShare = Math.max(0.005, luxShare / sum);
  const norm = ecoShare + execShare + luxShare;
  ecoShare /= norm;
  execShare /= norm;
  luxShare /= norm;

  const popProfile = getStationCityPopulationProfile(station);
  const total = Math.max(0, Math.round(station.dailyDemand * popProfile.intercityDemandMult));
  const economy = Math.round(total * ecoShare);
  const executive = Math.round(total * execShare);
  const luxury = Math.max(0, total - economy - executive);

  const economySharePct = Math.round(ecoShare * 100);
  const executiveSharePct = Math.round(execShare * 100);
  const luxurySharePct = Math.max(1, 100 - economySharePct - executiveSharePct);

  const profileLabel =
    station.stationClass === 'besar'
      ? 'Hub Bisnis & Ekspres (Eksekutif/Luxury Kuat)'
      : station.stationClass === 'menengah'
        ? 'Pasar Campuran Antarkota (Eko + Ekse)'
        : 'Komuter & KA Lokal (Dominan Ekonomi)';

  return {
    total,
    economy,
    executive,
    luxury,
    economySharePct,
    executiveSharePct,
    luxurySharePct,
    profileLabel,
  };
}

export type CommuterCatchmentZone = 'cbd' | 'inner_ring' | 'mid_ring' | 'outer_satellite';

export interface StationCommuterWorkWindow {
  zone: CommuterCatchmentZone;
  zoneLabel: string;
  /** Morning work-departure rush start hour (e.g. 4.5 = 04:30 for Cikarang/Bogor vs 6.25 = 06:15 for Klender/Tebet!) */
  morningStartHour: number;
  morningEndHour: number;
  /** Evening return-home rush window */
  eveningStartHour: number;
  eveningEndHour: number;
  /** Recommended earliest KRL first departure minute-of-day from this station */
  recommendedFirstDepMin: number;
  windowSummary: string;
}

const CBD_WORK_HUB_IDS = new Set([
  'SUD',
  'THB',
  'KAT',
  'GMR',
  'MRI',
  'GDD',
  'JUA',
  'CKI',
  'JAKK',
  'PSE',
  'SW',
  'SGU',
  'SBI',
  'BD',
  'YK',
  'SMT',
]);

const METRO_CBD_CORES: readonly { lat: number; lng: number; maxRadiusKm: number }[] = [
  { lat: -6.195, lng: 106.825, maxRadiusKm: 85 }, // Jakarta CBD (Sudirman / Thamrin / Gambir)
  { lat: -7.265, lng: 112.752, maxRadiusKm: 55 }, // Surabaya CBD
  { lat: -6.915, lng: 107.603, maxRadiusKm: 45 }, // Bandung CBD
  { lat: -7.789, lng: 110.364, maxRadiusKm: 65 }, // Yogyakarta – Solo CBD
];

function approxKmBetween(latA: number, lngA: number, latB: number, lngB: number): number {
  const dLatKm = (latA - latB) * 111.0;
  const dLngKm = (lngA - lngB) * 111.0 * Math.cos((((latA + latB) * 0.5) * Math.PI) / 180);
  return Math.hypot(dLatKm, dLngKm);
}

/**
 * Computes staggered commuter work-departure & return-home windows for any station!
 * Reflects real Jabodetabek commuter research: workers at outer satellite stations (Cikarang, Bogor, Rangkasbitung)
 * must depart far earlier (04:30–06:45) than inner urban feeder stations (Klender, Tebet, Matraman: 06:15–08:30),
 * while CBD job centers (Sudirman, Tanah Abang, Gondangdia, Manggarai) peak sharply during evening return (16:30–19:30).
 */
export function getStationCommuterWorkWindow(
  station: Pick<Station, 'id' | 'lat' | 'lng' | 'stationClass'>
): StationCommuterWorkWindow {
  if (CBD_WORK_HUB_IDS.has(station.id)) {
    return {
      zone: 'cbd',
      zoneLabel: 'Pusat Kerja / CBD',
      morningStartHour: 7.0,
      morningEndHour: 9.25,
      eveningStartHour: 16.5,
      eveningEndHour: 19.5,
      recommendedFirstDepMin: 300, // 05:00
      windowSummary: 'Tiba kerja 07:00–09:15 · Pulang kantor 16:30–19:30',
    };
  }

  let distKm = 18;
  for (const core of METRO_CBD_CORES) {
    const d = approxKmBetween(station.lat, station.lng, core.lat, core.lng);
    if (d < distKm || distKm === 18) {
      if (d <= core.maxRadiusKm) distKm = Math.min(distKm, d);
    }
  }
  // Direct closest distance to nearest metro CBD core
  distKm = Math.min(...METRO_CBD_CORES.map((c) => approxKmBetween(station.lat, station.lng, c.lat, c.lng)));

  if (distKm <= 5.5) {
    return {
      zone: 'cbd',
      zoneLabel: 'Pusat Kerja / CBD',
      morningStartHour: 7.0,
      morningEndHour: 9.25,
      eveningStartHour: 16.5,
      eveningEndHour: 19.5,
      recommendedFirstDepMin: 300,
      windowSummary: 'Tiba kerja 07:00–09:15 · Pulang kantor 16:30–19:30',
    };
  }
  if (distKm <= 14) {
    return {
      zone: 'inner_ring',
      zoneLabel: 'Ring Dalam (Urban)',
      morningStartHour: 6.25,
      morningEndHour: 8.5,
      eveningStartHour: 17.0,
      eveningEndHour: 19.5,
      recommendedFirstDepMin: 300, // 05:00
      windowSummary: 'Berangkat kerja 06:15–08:30 · Pulang 17:00–19:30',
    };
  }
  if (distKm <= 28) {
    return {
      zone: 'mid_ring',
      zoneLabel: 'Sub-urban (Penyangga)',
      morningStartHour: 5.25,
      morningEndHour: 7.75,
      eveningStartHour: 17.5,
      eveningEndHour: 20.25,
      recommendedFirstDepMin: 285, // 04:45
      windowSummary: 'Berangkat kerja 05:15–07:45 · Pulang 17:30–20:15',
    };
  }
  return {
    zone: 'outer_satellite',
    zoneLabel: 'Satelit Jauh',
    morningStartHour: 4.5,
    morningEndHour: 6.75,
    eveningStartHour: 18.25,
    eveningEndHour: 21.0,
    recommendedFirstDepMin: 260, // 04:20
    windowSummary: 'Berangkat sangat pagi 04:30–06:45 · Pulang 18:15–21:00',
  };
}

/**
 * Computes day-to-day commuter demand variation so KRL station ridership is higher on office workdays
 * and genuinely differs from one day to the next (weekday rhythm + deterministic daily organic ripple!).
 */
export function getDailyCommuterDemandVariation(
  simTimeSec: number,
  stationId?: string
): { multiplier: number; dayLabel: string; isWorkday: boolean; note: string } {
  const dayIndex = Math.max(0, Math.floor(simTimeSec / 86400));
  const dow = dayIndex % 7; // 0 = Senin .. 4 = Jumat, 5 = Sabtu, 6 = Minggu
  const DOW_LABELS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'] as const;
  const DOW_MULT = [1.22, 1.14, 1.16, 1.13, 1.20, 0.88, 0.80] as const;

  let stSeed = 0;
  if (stationId) {
    for (let i = 0; i < stationId.length; i++) {
      stSeed = (stSeed * 31 + stationId.charCodeAt(i)) | 0;
    }
  }
  // Deterministic daily organic variation (±7%, different every day!)
  const hash = Math.sin((dayIndex + 1) * 12.9898 + stSeed * 0.137) * 43758.5453;
  const frac = hash - Math.floor(hash); // [0..1)
  const organicRipple = 0.93 + frac * 0.14; // [0.93 .. 1.07]

  const isWorkday = dow < 5;
  const multiplier = Number((DOW_MULT[dow] * organicRipple).toFixed(3));
  const dayLabel = DOW_LABELS[dow];
  const pctDelta = Math.round((multiplier - 1) * 100);
  const note = isWorkday
    ? `${dayLabel} · Hari Kerja (${pctDelta >= 0 ? '+' : ''}${pctDelta}%)`
    : `${dayLabel} · Akhir Pekan (${pctDelta >= 0 ? '+' : ''}${pctDelta}%)`;

  return { multiplier, dayLabel, isWorkday, note };
}

/** Returns true when a station is served by KRL Commuter Line (krlOnly halt, electrified segment, or active KRL route). */
export function isStationServedByKrl(
  state: Pick<GameState, 'stations' | 'segments' | 'routes'>,
  stationId: string
): boolean {
  const st = state.stations[stationId];
  if (!st) return false;
  if (st.krlOnly) return true;
  for (const r of Object.values(state.routes)) {
    if (r.active && isCommuterRoute(r) && (r.stopStationIds ?? r.stationIds).includes(stationId)) {
      return true;
    }
  }
  for (const seg of Object.values(state.segments)) {
    if (seg.unlocked && seg.isElectrified && (seg.fromId === stationId || seg.toId === stationId)) {
      return true;
    }
  }
  return false;
}

/**
 * Computes effective per-trip demand pool for Economy, Executive, and Luxury on a route or segment,
 * blending local segment station demand (55%) with through-corridor endpoint demand (45%), GAPEKA frequency,
 * staggered KRL commuter work-departure hours, daily commuter variation, and active fleet capacity spreading
 * (so adding more trainsets logically reduces overcrowding!).
 */
export function estimateCorridorClassDemandPerTrip(
  state: GameState,
  route: Route,
  segmentId?: string
): CorridorClassPool {
  const isCommuter = isCommuterRoute(route);
  const dailyVar = isCommuter
    ? getDailyCommuterDemandVariation(state.simTimeSec, route.stationIds[0])
    : null;
  const simHour = ((state.simTimeSec % 86400) + 86400) % 86400 / 3600;

  const getScaledStationClass = (st: Station) => {
    const base = getStationDailyDemandByClass(st);
    if (!isCommuter) return base;
    // Commuter KRL receives full city-population urban ridership scaling (up to 3.25x in Jabodetabek!)
    // plus daily weekday/weekend & organic commuter variation AND station-specific work-commute rush wave!
    const pop = getStationCityPopulationProfile(st);
    const extraKrlRatio = pop.krlDemandMult / Math.max(1, pop.intercityDemandMult);
    const stDayVar = getDailyCommuterDemandVariation(state.simTimeSec, st.id).multiplier;
    const workWin = getStationCommuterWorkWindow(st);
    const inMorningRush = simHour >= workWin.morningStartHour && simHour <= workWin.morningEndHour;
    const inEveningRush = simHour >= workWin.eveningStartHour && simHour <= workWin.eveningEndHour;
    const workWaveMult = dailyVar?.isWorkday
      ? inMorningRush || inEveningRush
        ? 1.18
        : 0.94
      : 0.96;
    const mult = extraKrlRatio * stDayVar * workWaveMult;
    return {
      ...base,
      economy: Math.round(base.economy * mult),
      executive: Math.round(base.executive * mult),
      luxury: Math.round(base.luxury * mult),
    };
  };

  const origSt = state.stations[route.stationIds[0]];
  const destSt = state.stations[route.stationIds[route.stationIds.length - 1]];
  const origD = origSt ? getScaledStationClass(origSt) : null;
  const destD = destSt ? getScaledStationClass(destSt) : null;

  const endpointEco = origD && destD ? (origD.economy + destD.economy) / 2 : 7000;
  const endpointExec = origD && destD ? (origD.executive + destD.executive) / 2 : 2000;
  const endpointLux = origD && destD ? (origD.luxury + destD.luxury) / 2 : 400;

  let localEco = endpointEco;
  let localExec = endpointExec;
  let localLux = endpointLux;

  if (segmentId && state.segments[segmentId]) {
    const seg = state.segments[segmentId];
    const sA = state.stations[seg.fromId];
    const sB = state.stations[seg.toId];
    if (sA && sB) {
      const dA = getScaledStationClass(sA);
      const dB = getScaledStationClass(sB);
      localEco = (dA.economy + dB.economy) / 2;
      localExec = (dA.executive + dB.executive) / 2;
      localLux = (dA.luxury + dB.luxury) / 2;
    }
  } else if (route.stationIds.length > 2) {
    const activeStops =
      route.stopStationIds && route.stopStationIds.length >= 2
        ? route.stopStationIds
        : route.stationIds;
    let eSum = 0;
    let xSum = 0;
    let lSum = 0;
    let cnt = 0;
    for (const sid of activeStops) {
      const st = state.stations[sid];
      if (!st) continue;
      const d = getScaledStationClass(st);
      eSum += d.economy;
      xSum += d.executive;
      lSum += d.luxury;
      cnt++;
    }
    if (cnt > 0) {
      localEco = eSum / cnt;
      localExec = xSum / cnt;
      localLux = lSum / cnt;
    }
  }

  const dailyEconomy = Math.round(localEco * 0.55 + endpointEco * 0.45);
  const dailyExecutive = Math.round(localExec * 0.55 + endpointExec * 0.45);
  const dailyLuxury = Math.round(localLux * 0.55 + endpointLux * 0.45);

  // Count active non-parked trainsets assigned to this route so adding more trainsets logically relieves per-train overcrowding!
  let activeFleetCount = 0;
  for (const ts of Object.values(state.trainsets)) {
    if (ts.status === 'parked' || ts.status === 'maintenance') continue;
    if (
      ts.routeId === route.id ||
      (ts.assignedRouteIds && ts.assignedRouteIds.includes(route.id))
    ) {
      activeFleetCount++;
    }
  }
  const fleetReliefFactor =
    activeFleetCount <= 1
      ? 1.0
      : isCommuter
        ? 1 / Math.pow(activeFleetCount, 0.36)
        : 1 / Math.pow(activeFleetCount, 0.34);

  const tripsPerDay = Math.max(1, route.schedule?.tripsPerDay ?? 3);
  const freqFactor = calculateFrequencyMultiplier(tripsPerDay);
  // Effective rail operator market share per one-way departure:
  // KRL Commuter unlocks much stronger urban modal shift at high frequencies (up to 36x PP)!
  const oneWayTrips = tripsPerDay * 2;
  const captureRatio =
    (isCommuter
      ? (0.21 * (0.78 + 0.58 * freqFactor)) / Math.pow(oneWayTrips, 0.48)
      : (0.145 * (0.72 + 0.55 * freqFactor)) / Math.pow(oneWayTrips, 0.72)) * fleetReliefFactor;

  return {
    dailyEconomy,
    dailyExecutive,
    dailyLuxury,
    perTripEconomy: Math.max(12, Math.round(dailyEconomy * captureRatio)),
    perTripExecutive: Math.max(4, Math.round(dailyExecutive * captureRatio)),
    perTripLuxury: Math.max(1, Math.round(dailyLuxury * captureRatio)),
  };
}

/**
 * Computes live station-level dynamic demand incorporating station archetype,
 * hour-of-day, day-of-week (weekday vs weekend), staggered commuter work windows,
 * daily commuter variation, and operator reputation by class.
 */
export function getStationDynamicDemand(
  station: Station,
  simTimeSec: number,
  reputation: number
): StationDynamicDemandSnapshot {
  const archetype = classifyStationArchetype(station);
  const ctx = getContextualTimeDemand(simTimeSec, archetype);
  const repEco = getReputationDemandMultiplier(reputation, 'economy');
  const repExec = getReputationDemandMultiplier(reputation, 'executive');
  const repLux = getReputationDemandMultiplier(reputation, 'luxury');
  const repAvg = getReputationDemandMultiplier(reputation);

  const baseClass = getStationDailyDemandByClass(station);
  const isKrlOnlyStation = Boolean(station.krlOnly);
  const pop = getStationCityPopulationProfile(station);
  const krlCommuterLift = isKrlOnlyStation
    ? Math.min(2.2, Math.max(1.15, (pop.krlDemandMult / Math.max(1, pop.intercityDemandMult)) * 0.82))
    : 1.0;
  const dailyVarMult = isKrlOnlyStation
    ? getDailyCommuterDemandVariation(simTimeSec, station.id).multiplier
    : 1.0;

  let timeMult = ctx.timeMultiplier;
  if (isKrlOnlyStation && !ctx.isWeekend) {
    const workWin = getStationCommuterWorkWindow(station);
    const hourNow = (((simTimeSec % 86400) + 86400) % 86400) / 3600;
    if (hourNow >= workWin.morningStartHour && hourNow <= workWin.morningEndHour) {
      timeMult = Math.max(timeMult, 1.88);
    } else if (hourNow >= workWin.eveningStartHour && hourNow <= workWin.eveningEndHour) {
      timeMult = Math.max(timeMult, 1.84);
    }
  }

  const timeAndDay = timeMult * (isKrlOnlyStation ? dailyVarMult : ctx.dayOfWeekMultiplier) * krlCommuterLift;
  const eco = Math.max(0, Math.round(baseClass.economy * timeAndDay * repEco));
  const exec = Math.max(0, Math.round(baseClass.executive * timeAndDay * repExec));
  const lux = Math.max(0, Math.round(baseClass.luxury * timeAndDay * repLux));
  const total = eco + exec + lux;

  const totalMult = Number((timeAndDay * repAvg).toFixed(2));
  const ecoPct = total > 0 ? Math.round((eco / total) * 100) : baseClass.economySharePct;
  const execPct = total > 0 ? Math.round((exec / total) * 100) : baseClass.executiveSharePct;
  const luxPct = Math.max(0, 100 - ecoPct - execPct);

  return {
    baseDailyDemand: baseClass.total,
    effectiveDailyDemand: total,
    archetype,
    breakdown: {
      totalMultiplier: totalMult,
      timeMultiplier: Number(timeMult.toFixed(2)),
      dayOfWeekMultiplier: Number((isKrlOnlyStation ? dailyVarMult : ctx.dayOfWeekMultiplier).toFixed(2)),
      reputationMultiplier: repAvg,
      corridorSynergyMultiplier: 1,
      saturationMultiplier: 1,
      archetype,
      windowLabel: ctx.windowLabel,
      dayLabel: ctx.dayLabel,
      isWeekend: ctx.isWeekend,
      reputationByClass: {
        economy: repEco,
        executive: repExec,
        luxury: repLux,
      },
    },
    byClass: {
      ...baseClass,
      total,
      economy: eco,
      executive: exec,
      luxury: lux,
      economySharePct: ecoPct,
      executiveSharePct: execPct,
      luxurySharePct: luxPct,
    },
  };
}

const MAJOR_JAKARTA_IDS = new Set(['GMR', 'PSE', 'JAKK', 'MRI', 'JNG', 'THB']);
const MAJOR_EAST_IDS = new Set(['SGU', 'SBI', 'ML', 'YK', 'SLO', 'SMT', 'BWI']);
const MAJOR_WEST_TOURISM_IDS = new Set(['BD', 'SI', 'GRT', 'CP']);

/**
 * Evaluates full dynamic demand multipliers for a route (or specific segment) at a given sim time:
 * combines station/route archetype, time-of-day, day-of-week, corridor city-pair synergy,
 * overlapping route saturation, and class-differentiated operator reputation.
 */
export function evaluateRouteDynamicDemand(
  state: GameState,
  route: Route,
  segmentId?: string,
  simTimeSec = state.simTimeSec
): DynamicDemandBreakdown {
  const origId = route.stationIds[0];
  const destId = route.stationIds[route.stationIds.length - 1];
  const origSt = state.stations[origId];
  const destSt = state.stations[destId];

  // Determine route archetype from serviceType, endpoints & distance
  let archetype: StationDemandArchetype = 'intercity';
  if (route.serviceType === 'commuter') {
    archetype = 'commuter';
  } else if (route.stationIds.some((sid) => AIRPORT_STATION_IDS.has(sid))) {
    archetype = 'airport';
  } else if (
    route.totalDistanceKm <= 95 &&
    ((origSt && classifyStationArchetype(origSt) === 'commuter') ||
      (destSt && classifyStationArchetype(destSt) === 'commuter'))
  ) {
    archetype = 'commuter';
  } else if (
    (origSt && classifyStationArchetype(origSt) === 'tourism') ||
    (destSt && classifyStationArchetype(destSt) === 'tourism')
  ) {
    archetype = 'tourism';
  }

  const ctx = getContextualTimeDemand(simTimeSec, archetype, route.totalDistanceKm);

  // Corridor synergy (real city-pair gravity & express/local alignment)
  let synergy = 1.0;
  const touchesJakarta = route.stationIds.some((sid) => MAJOR_JAKARTA_IDS.has(sid));
  const touchesEast = route.stationIds.some((sid) => MAJOR_EAST_IDS.has(sid));
  const touchesWestTourism = route.stationIds.some((sid) => MAJOR_WEST_TOURISM_IDS.has(sid));
  if (archetype === 'airport') {
    synergy += 0.16;
  } else if (touchesJakarta && touchesWestTourism) {
    synergy += 0.14;
  } else if (touchesJakarta && touchesEast) {
    synergy += 0.15;
  } else if (touchesWestTourism && touchesEast) {
    synergy += 0.1;
  }
  if (origSt?.stationClass === 'besar' && destSt?.stationClass === 'besar') {
    synergy += 0.06;
  }

  // Corridor saturation: when multiple separate active routes overlap the same segment,
  // per-route demand adjusts cleanly instead of infinitely duplicating demand
  let overlappingRoutes = 1;
  if (segmentId) {
    overlappingRoutes = Math.max(
      1,
      Object.values(state.routes).filter(
        (r) => r.active && r.segmentIds.includes(segmentId)
      ).length
    );
  }
  const corridorOverlapMultiplier =
    overlappingRoutes <= 1 ? 1.0 : Math.max(0.58, 1 / Math.pow(overlappingRoutes, 0.28));
  const saturationMultiplier = Number(
    (corridorOverlapMultiplier * getDuplicateRouteDemandMultiplier(state, route)).toFixed(3)
  );

  const repEco = getReputationDemandMultiplier(state.reputation, 'economy');
  const repExec = getReputationDemandMultiplier(state.reputation, 'executive');
  const repLux = getReputationDemandMultiplier(state.reputation, 'luxury');
  const repAvg = getReputationDemandMultiplier(state.reputation);

  const corridorSynergyMultiplier = Number(synergy.toFixed(2));
  const socialDemandMult = getSocialRouteDemandMultiplier(state.social, route.id, simTimeSec);
  const totalMultiplier = Number(
    (
      ctx.timeMultiplier *
      ctx.dayOfWeekMultiplier *
      corridorSynergyMultiplier *
      saturationMultiplier *
      repAvg *
      socialDemandMult
    ).toFixed(2)
  );

  return {
    totalMultiplier,
    timeMultiplier: ctx.timeMultiplier,
    dayOfWeekMultiplier: ctx.dayOfWeekMultiplier,
    reputationMultiplier: repAvg,
    corridorSynergyMultiplier,
    saturationMultiplier,
    archetype,
    windowLabel: ctx.windowLabel,
    dayLabel: ctx.dayLabel,
    isWeekend: ctx.isWeekend,
    reputationByClass: {
      economy: repEco,
      executive: repExec,
      luxury: repLux,
    },
  };
}

const segmentBoardingCorridorMarketCache = new WeakMap<
  GameState,
  Map<string, ReturnType<typeof evaluateCorridorFareMarket>>
>();

/**
 * Results that do not depend on the train, shared by callers that evaluate many trains on one unchanged
 * state. Never keep one across simulation ticks.
 */
export type SegmentBoardingMemo = Map<string, unknown>;

function memoize<T>(memo: SegmentBoardingMemo | undefined, key: string, compute: () => T): T {
  if (!memo) return compute();
  if (!memo.has(key)) memo.set(key, compute());
  return memo.get(key) as T;
}

export function estimateSegmentBoarding(
  state: GameState,
  train: Trainset,
  route: Route,
  segmentId: string,
  segmentDistanceKm: number,
  memo?: SegmentBoardingMemo
): {
  economyBoarded: number;
  executiveBoarded: number;
  luxuryBoarded: number;
  ticketRevenue: number;
  commuterPsoRevenue: number;
  diningRevenue: number;
  diningGrossRevenue: number;
  diningCost: number;
  diningSpoilageCost: number;
  diningUnitsSold: number;
  diningSalesByVendor: Record<string, { units: number; revenue: number; profit: number }>;
  diningSalesByItem: Record<string, { units: number; revenue: number; profit: number }>;
  cabinOpexCost: number;
  fareGougingPenalty: number;
  avgYieldMult: number;
  loadFactorRatio: number;
  overcrowdingPenalty: number;
  dynamicDemandMultiplier: number;
} {
  const metrics = computeConsistMetrics(train.locoSpecId, train.carriageSpecIds);
  const econProfile = getConsistEconomicsProfile(train.carriageSpecIds);
  const isCommuterOps = isCommuterRoute(route) || Boolean(metrics.isElectricEmu);
  const diningSummary = !isCommuterOps && metrics.hasDining ? computeTrainDiningSummary(state, train) : null;
  const dyn = memoize(memo, `demand|${route.id}|${segmentId}`, () =>
    evaluateRouteDynamicDemand(state, route, segmentId, state.simTimeSec)
  );
  const govDemandMult = getGovCorridorDemandMultiplier(state, route, segmentId);
  const socialDemandMult = getSocialRouteDemandMultiplier(state.social, route.id, state.simTimeSec);
  const moraleBonus = 0.85 + (state.staff.morale / 100) * 0.25;
  const tripsPerDay = route.schedule?.tripsPerDay ?? (isCommuterOps ? 12 : 3);
  const policy = getFinancialPolicy(state);
  const policyTrustMult = getFinancialPolicyTrustMultiplier(policy);
  const cleanlinessFactor = getCleanlinessComfortFactor(train.cleanlinessPct ?? 96);
  const effectiveComfort = Math.max(
    25,
    Math.min(100, Math.round((metrics.avgComfort + (diningSummary?.comfortBonus ?? 0)) * cleanlinessFactor))
  );

  // Distance-proportional corridor revenue accrual (eliminates 6.5x-7.5x per-segment boarding fee inflation!)
  const routeDistKm = Math.max(10, route.totalDistanceKm || segmentDistanceKm);
  const segShare = Math.min(1, Math.max(0.015, segmentDistanceKm / routeDistKm));

  // Dedicated high-volume KRL Commuter boarding & Kemenhub PSO calculation!
  if (isCommuterOps) {
    const commuterFare = Math.max(3_000, Math.min(25_000, route.fares?.economy ?? getRecommendedCommuterFare(routeDistKm)));
    const commuterBenchmark = getRecommendedCommuterFare(routeDistKm);
    const fareElasticity = calculatePowerLawElasticity(commuterFare, commuterBenchmark, 'economy', 1.18);
    const freqFactor = calculateFrequencyMultiplier(tripsPerDay);
    const classPool = estimateCorridorClassDemandPerTrip(state, route, segmentId);
    const stopCount =
      route.stopStationIds && route.stopStationIds.length >= 2
        ? route.stopStationIds.length
        : route.stationIds.length;
    const intermediateStops = Math.max(0, stopCount - 2);
    // Commuter lines enjoy high hop-on/hop-off passenger turnover across dense urban halts!
    const commuterTurnoverMult = 1 + Math.min(0.65, intermediateStops * 0.065);
    const envMult =
      dyn.timeMultiplier *
      dyn.dayOfWeekMultiplier *
      dyn.corridorSynergyMultiplier *
      dyn.saturationMultiplier *
      govDemandMult *
      socialDemandMult *
      moraleBonus *
      policyTrustMult *
      cleanlinessFactor;
    const commuterTotalPool = classPool.perTripEconomy + classPool.perTripExecutive * 0.65;
    const rawCommuterDemand = Math.round(
      commuterTotalPool *
        1.55 *
        fareElasticity *
        (0.75 + 0.45 * freqFactor) *
        envMult *
        dyn.reputationByClass.economy
    );
    const totalCap = Math.max(120, metrics.totalCommuterCapacity ?? metrics.totalSeats);
    const maxCrushCap = Math.round(totalCap * 1.18);
    const economyBoarded = Math.min(maxCrushCap, Math.max(0, rawCommuterDemand));

    const physicalTicket = economyBoarded * commuterFare * econProfile.yieldMult.economy * segShare * commuterTurnoverMult;
    const ticketRevenue = Math.round(physicalTicket * FINANCIAL_CYCLE_DAYS);

    const psoPerPax = computeCommuterPsoSubsidyPerPax(commuterFare, state.otpPercent);
    const commuterPsoRevenue = Math.round(
      economyBoarded * psoPerPax * segShare * commuterTurnoverMult * FINANCIAL_CYCLE_DAYS
    );
    const cabinOpexCost = Math.round(
      segmentDistanceKm * (econProfile.cabinOpexPerKm + 750) * FINANCIAL_CYCLE_DAYS
    );
    const fareGougingPenalty = getFareGougingReputationPenalty(commuterFare, commuterBenchmark, 'economy');
    const loadFactorRatio = totalCap > 0 ? economyBoarded / totalCap : 0;
    // Standing commuters are normal up to 100% total commuter capacity; dwell penalty only above 110% crush load
    const overcrowdingPenalty = loadFactorRatio > 1.10 ? calculateOvercrowdingPenalty(loadFactorRatio - 0.10) : 0;

    return {
      economyBoarded,
      executiveBoarded: 0,
      luxuryBoarded: 0,
      ticketRevenue,
      commuterPsoRevenue,
      diningRevenue: 0,
      diningGrossRevenue: 0,
      diningCost: 0,
      diningSpoilageCost: 0,
      diningUnitsSold: 0,
      diningSalesByVendor: {},
      diningSalesByItem: {},
      cabinOpexCost,
      fareGougingPenalty,
      avgYieldMult: econProfile.avgYieldMult,
      loadFactorRatio,
      overcrowdingPenalty,
      dynamicDemandMultiplier: Number((dyn.totalMultiplier * govDemandMult).toFixed(2)),
    };
  }

  const localFare = route.localFares?.[segmentId];

  // Reuse corridor market evaluation across all segments of the same multi-segment route & comfort level
  let baseCorridorMarket: ReturnType<typeof evaluateCorridorFareMarket> | undefined;
  const isMultiSegRoute = route.segmentIds.length > 1;
  if (isMultiSegRoute) {
    let stateCache = segmentBoardingCorridorMarketCache.get(state);
    const cacheKey = `${route.id}|${effectiveComfort}|${route.fares.economy}|${route.fares.executive}|${route.fares.luxury}`;
    baseCorridorMarket = stateCache?.get(cacheKey);
    if (!baseCorridorMarket) {
      baseCorridorMarket = evaluateCorridorFareMarket(state, {
        stationIds: route.stationIds,
        stopStationIds: route.stopStationIds,
        segmentIds: route.segmentIds,
        distanceKm: routeDistKm,
        routeId: route.id,
        routeFares: route.fares,
        segmentId,
        ourComfortByClass: {
          economy: effectiveComfort,
          executive: effectiveComfort,
          luxury: effectiveComfort,
        },
      });
      if (!stateCache) {
        stateCache = new Map();
        segmentBoardingCorridorMarketCache.set(state, stateCache);
      }
      stateCache.set(cacheKey, baseCorridorMarket);
    }
  } else {
    baseCorridorMarket = evaluateCorridorFareMarket(state, {
      stationIds: route.stationIds,
      stopStationIds: route.stopStationIds,
      segmentIds: route.segmentIds,
      distanceKm: routeDistKm,
      routeId: route.id,
      routeFares: route.fares,
      segmentId,
      ourComfortByClass: {
        economy: effectiveComfort,
        executive: effectiveComfort,
        luxury: effectiveComfort,
      },
    });
  }
  const corridorBenchmark = baseCorridorMarket.fares;

  // Compute segment default market ONLY when localFares[segmentId] is actually present!
  let segDefaultMarket: RouteFares | null = null;
  if (localFare) {
    const segObj = state.segments[segmentId];
    segDefaultMarket = segObj
      ? memoize(memo, `fares|${route.id}|${segmentId}`, () =>
          evaluateCorridorFareMarket(state, {
            stationIds: [segObj.fromId, segObj.toId],
            segmentIds: [segmentId],
            distanceKm: segmentDistanceKm,
            routeId: route.id,
            segmentId,
          })
        ).fares
      : getRecommendedFares(segmentDistanceKm);
  }

  // Determine effective corridor-equivalent fare ratio:
  // Only override route corridor fare when player explicitly customized localFares[segmentId]
  // beyond a single Rp 5.000 roundTo5k quantization step AND >15% deviation from segment default;
  // otherwise honor the route's corridor fare (route.fares) directly.
  const resolveClassCorridorFare = (cls: 'economy' | 'executive' | 'luxury'): number => {
    const baseCorridorFare = route.fares?.[cls] ?? corridorBenchmark[cls];
    if (localFare && segDefaultMarket && segDefaultMarket[cls] > 0) {
      const absDiff = Math.abs(localFare[cls] - segDefaultMarket[cls]);
      const localRatio = localFare[cls] / segDefaultMarket[cls];
      if (absDiff > 5_000 && Math.abs(localRatio - 1) > 0.15) {
        return Math.round(corridorBenchmark[cls] * Math.max(0.45, Math.min(2.1, localRatio)));
      }
    }
    return baseCorridorFare;
  };

  const ecoCorridorFare = resolveClassCorridorFare('economy');
  const execCorridorFare = resolveClassCorridorFare('executive');
  const luxCorridorFare = resolveClassCorridorFare('luxury');

  // Re-evaluate intra-network demand share if effective segment fare differs from corridor base fare
  const effectiveMarket =
    ecoCorridorFare !== route.fares.economy ||
    execCorridorFare !== route.fares.executive ||
    luxCorridorFare !== route.fares.luxury
      ? evaluateCorridorFareMarket(state, {
          stationIds: route.stationIds,
          stopStationIds: route.stopStationIds,
          segmentIds: route.segmentIds,
          distanceKm: routeDistKm,
          routeId: route.id,
          routeFares: {
            economy: ecoCorridorFare,
            executive: execCorridorFare,
            luxury: luxCorridorFare,
          },
          segmentId,
          ourComfortByClass: {
            economy: effectiveComfort,
            executive: effectiveComfort,
            luxury: effectiveComfort,
          },
        })
      : baseCorridorMarket;

  const ecoAnalysis = analyzeClassTariff(
    ecoCorridorFare,
    'economy',
    routeDistKm,
    state.fuel.marketPricePerLiter,
    state.reputation,
    state.otpPercent,
    effectiveComfort,
    tripsPerDay,
    effectiveMarket
  );
  const execAnalysis = analyzeClassTariff(
    execCorridorFare,
    'executive',
    routeDistKm,
    state.fuel.marketPricePerLiter,
    state.reputation,
    state.otpPercent,
    effectiveComfort,
    tripsPerDay,
    effectiveMarket
  );
  const luxAnalysis = analyzeClassTariff(
    luxCorridorFare,
    'luxury',
    routeDistKm,
    state.fuel.marketPricePerLiter,
    state.reputation,
    state.otpPercent,
    effectiveComfort,
    tripsPerDay,
    effectiveMarket
  );

  // Modest intermediate-stop seat turnover (+0% express non-stop .. +18% all-stop local)
  const stopCount =
    route.stopStationIds && route.stopStationIds.length >= 2
      ? route.stopStationIds.length
      : route.stationIds.length;
  const intermediateStops = Math.max(0, stopCount - 2);
  const stopTurnoverMult =
    1 + Math.min(0.18, (intermediateStops / Math.max(4, route.segmentIds.length)) * 0.35);

  const isLongHaul = routeDistKm > 250;

  // Multi-factor occupancy: overall corridor demand + segment demand, convex price elasticity,
  // facilities/comfort, cleanliness (3h daily langsir), reputation, refund trust, & Gov MoU promo boost!
  const classPool = estimateCorridorClassDemandPerTrip(state, route, segmentId);
  const envMult =
    dyn.timeMultiplier *
    dyn.dayOfWeekMultiplier *
    dyn.corridorSynergyMultiplier *
    dyn.saturationMultiplier *
    govDemandMult *
    socialDemandMult *
    moraleBonus *
    policyTrustMult *
    cleanlinessFactor;

  const ecoDemand = Math.round(
    classPool.perTripEconomy *
      ecoAnalysis.loadFactor *
      envMult *
      dyn.reputationByClass.economy *
      (isLongHaul ? econProfile.longHaulMult.economy : 1.0)
  );
  const execDemand = Math.round(
    classPool.perTripExecutive *
      execAnalysis.loadFactor *
      envMult *
      dyn.reputationByClass.executive *
      (isLongHaul ? econProfile.longHaulMult.executive : 1.0)
  );
  const luxDemand = Math.round(
    classPool.perTripLuxury *
      luxAnalysis.loadFactor *
      envMult *
      dyn.reputationByClass.luxury *
      (isLongHaul ? econProfile.longHaulMult.luxury : 1.0)
  );

  // Gen 1 K3 106 allows up to 110% standing overcrowding; Gen 2/3 Economy & Executive/Luxury strictly seated 100%
  const sharedWithKrl = state.commuter?.lines.some(line => !line.paused && line.segments.includes(segmentId));
  const economyBoarded = Math.min(
    Math.round(metrics.economySeats * econProfile.maxEconomyLoadFactor),
    Math.max(0, sharedWithKrl ? Math.round(ecoDemand * 0.85) : ecoDemand)
  );
  const executiveBoarded = Math.min(metrics.executiveSeats, Math.max(0, execDemand));
  const luxuryBoarded = Math.min(metrics.luxurySeats, Math.max(0, luxDemand));

  // Sub-class generation yield (K3 106 1.0x -> K3 80 1.46x -> K3 NG 72 1.78x; K1 G1 1.0x -> G2 1.18x -> G3 1.38x)
  const physicalLegTicket =
    (economyBoarded * ecoCorridorFare * econProfile.yieldMult.economy +
      executiveBoarded * execCorridorFare * econProfile.yieldMult.executive +
      luxuryBoarded * luxCorridorFare * econProfile.yieldMult.luxury) *
    segShare *
    stopTurnoverMult;
  const ticketRevenue = Math.round(physicalLegTicket * FINANCIAL_CYCLE_DAYS);

  // Per-km cabin hospitality & cleaning OPEX accrued for this segment (weekly accounting cycle)
  const cabinOpexCost = Math.round(segmentDistanceKm * econProfile.cabinOpexPerKm * FINANCIAL_CYCLE_DAYS);

  // Fare gouging reputation penalty if any active class is priced excessively above fair benchmark
  let fareGougingPenalty = 0;
  if (metrics.economySeats > 0) {
    fareGougingPenalty = Math.max(
      fareGougingPenalty,
      getFareGougingReputationPenalty(ecoCorridorFare, corridorBenchmark.economy, 'economy')
    );
  }
  if (metrics.executiveSeats > 0) {
    fareGougingPenalty = Math.max(
      fareGougingPenalty,
      getFareGougingReputationPenalty(execCorridorFare, corridorBenchmark.executive, 'executive')
    );
  }
  if (metrics.luxurySeats > 0) {
    fareGougingPenalty = Math.max(
      fareGougingPenalty,
      getFareGougingReputationPenalty(luxCorridorFare, corridorBenchmark.luxury, 'luxury')
    );
  }

  // Restorasi F&B Sales normalized across total route distance (kills 21x multi-segment inflation!)
  const diningSales = metrics.hasDining
    ? computeLegDiningSales(
        state,
        train,
        { economy: economyBoarded, executive: executiveBoarded, luxury: luxuryBoarded },
        segmentDistanceKm,
        routeDistKm,
        FINANCIAL_CYCLE_DAYS,
        { route, simTimeSec: state.simTimeSec }
      )
    : {
        grossRevenue: 0,
        cogs: 0,
        spoilageCost: 0,
        netProfit: 0,
        unitsSold: 0,
        comfortBonus: 0,
        salesByVendor: {},
        salesByItem: {},
      };
  const diningRevenue = diningSales.netProfit;

  const totalBoarded = economyBoarded + executiveBoarded + luxuryBoarded;
  const loadFactorRatio = metrics.totalSeats > 0 ? totalBoarded / metrics.totalSeats : 0;
  const overcrowdingPenalty = calculateOvercrowdingPenalty(loadFactorRatio);

  return {
    economyBoarded,
    executiveBoarded,
    luxuryBoarded,
    ticketRevenue,
    commuterPsoRevenue: 0,
    diningRevenue,
    diningGrossRevenue: diningSales.grossRevenue,
    diningCost: diningSales.cogs,
    diningSpoilageCost: diningSales.spoilageCost,
    diningUnitsSold: diningSales.unitsSold,
    diningSalesByVendor: diningSales.salesByVendor,
    diningSalesByItem: diningSales.salesByItem,
    cabinOpexCost,
    fareGougingPenalty,
    avgYieldMult: econProfile.avgYieldMult,
    loadFactorRatio,
    overcrowdingPenalty,
    dynamicDemandMultiplier: Number((dyn.totalMultiplier * govDemandMult).toFixed(2)),
  };
}
