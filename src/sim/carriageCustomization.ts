import { CARRIAGE_CATALOG } from './javaData';
import { getResearchState, isCareerResearchEnforced, RESEARCH_TREE_NODES } from './researchTree';
import type {
  BogieTypeId,
  CarriageCustomConfig,
  CarriageFacilityId,
  CarriageRole,
  CarriageSpec,
  CustomLivery,
  GameState,
  LiveryPattern,
  LiveryStyle,
  SeatLayoutId,
} from './types';

export interface DefaultLiveryPreset {
  id: LiveryStyle;
  label: string;
  shortLabel: string;
  bodyColor: string;
  roofColor: string;
  primaryStripe: string;
  accentStripe: string;
  pattern: LiveryPattern;
  finish: 'painted' | 'stainless';
  trainmarkColor: string;
}

export const DEFAULT_LIVERY_PRESETS: Record<LiveryStyle, DefaultLiveryPreset> = {
  plain: {
    id: 'plain',
    label: 'Polosan Pabrik',
    shortLabel: 'Polosan',
    bodyColor: '#e2e8f0',
    roofColor: '#94a3b8',
    primaryStripe: '#cbd5e1',
    accentStripe: '#cbd5e1',
    pattern: 'none',
    finish: 'painted',
    trainmarkColor: '#334155',
  },
  modern: {
    id: 'modern',
    label: 'KAI Modern',
    shortLabel: 'Modern',
    bodyColor: '#f8fafc',
    roofColor: '#475569',
    primaryStripe: '#0064ad',
    accentStripe: '#f37021',
    pattern: 'wave',
    finish: 'painted',
    trainmarkColor: '#0f172a',
  },
  stainless: {
    id: 'stainless',
    label: 'Stainless New Gen',
    shortLabel: 'Stainless',
    bodyColor: '#d5dde6',
    roofColor: '#64748b',
    primaryStripe: '#005a9c',
    accentStripe: '#f37021',
    pattern: 'diagonal',
    finish: 'stainless',
    trainmarkColor: '#0f172a',
  },
  vintage: {
    id: 'vintage',
    label: 'Heritage Klasik',
    shortLabel: 'Heritage',
    bodyColor: '#f4ecd8',
    roofColor: '#475569',
    primaryStripe: '#1e3a8a',
    accentStripe: '#dc2626',
    pattern: 'double',
    finish: 'painted',
    trainmarkColor: '#1e293b',
  },
};

export const DEFAULT_LIVERY_LIST: DefaultLiveryPreset[] = [
  DEFAULT_LIVERY_PRESETS.plain,
  DEFAULT_LIVERY_PRESETS.modern,
  DEFAULT_LIVERY_PRESETS.stainless,
  DEFAULT_LIVERY_PRESETS.vintage,
];

export interface BogieSpec {
  id: BogieTypeId;
  code: string;
  name: string;
  suspensionLabel: string;
  maxSpeedKmh: number;
  comfortDelta: number;
  weightDeltaTons: number;
  priceDelta: number;
  /** Research component ID that unlocks this bogie (null = unlocked from start) */
  requiredComponentId: string | null;
}

export const BOGIE_CATALOG: Record<BogieTypeId, BogieSpec> = {
  bogie_k5: {
    id: 'bogie_k5',
    code: 'K5',
    name: 'Bogie K5 Standar',
    suspensionLabel: 'Pegas Daun & Ulir',
    maxSpeedKmh: 100,
    comfortDelta: 0,
    weightDeltaTons: 0,
    priceDelta: 0,
    requiredComponentId: null,
  },
  bogie_k8: {
    id: 'bogie_k8',
    code: 'K8',
    name: 'Bogie K8 Cepat',
    suspensionLabel: 'Pegas Ulir Ganda',
    maxSpeedKmh: 115,
    comfortDelta: 3,
    weightDeltaTons: 0.5,
    priceDelta: 120_000_000,
    requiredComponentId: 'cmp_hs_bogie',
  },
  bogie_k9: {
    id: 'bogie_k9',
    code: 'K9',
    name: 'Bogie K9 Bolsterless',
    suspensionLabel: 'Bolsterless Peredam',
    maxSpeedKmh: 120,
    comfortDelta: 6,
    weightDeltaTons: 1,
    priceDelta: 220_000_000,
    requiredComponentId: 'cmp_bogie_k9',
  },
  bogie_k10: {
    id: 'bogie_k10',
    code: 'K10',
    name: 'Bogie K10 Air Spring',
    suspensionLabel: 'Suspensi Udara',
    maxSpeedKmh: 120,
    comfortDelta: 10,
    weightDeltaTons: 1,
    priceDelta: 350_000_000,
    requiredComponentId: 'cmp_air_susp',
  },
};

export const BOGIE_LIST: BogieSpec[] = [
  BOGIE_CATALOG.bogie_k5,
  BOGIE_CATALOG.bogie_k8,
  BOGIE_CATALOG.bogie_k9,
  BOGIE_CATALOG.bogie_k10,
];

export interface SeatLayoutSpec {
  id: SeatLayoutId;
  code: string;
  name: string;
  role: Extract<CarriageRole, 'economy' | 'executive' | 'luxury'>;
  seats: number;
  arrangement: string; // e.g. '3-2', '2-2', '2-1', '1-1'
  leftCols: number;
  rightCols: number;
  rows: number;
  facingPairs?: boolean;
  reclining?: boolean;
  rotatable?: boolean;
  sleeper?: boolean;
  comfortDelta: number;
  priceDelta: number;
  /** Research component ID that unlocks this seat configuration (null = unlocked from start) */
  requiredComponentId: string | null;
}

export const SEAT_LAYOUT_CATALOG: Record<SeatLayoutId, SeatLayoutSpec> = {
  seat_k3_106: {
    id: 'seat_k3_106',
    code: '106 SEAT',
    name: '106 Kursi (3-2 Berhadapan)',
    role: 'economy',
    seats: 106,
    arrangement: '3-2',
    leftCols: 3,
    rightCols: 2,
    rows: 21,
    facingPairs: true,
    comfortDelta: 0,
    priceDelta: 0,
    requiredComponentId: null,
  },
  seat_k3_80: {
    id: 'seat_k3_80',
    code: '80 SEAT',
    name: '80 Kursi (2-2 Reclining)',
    role: 'economy',
    seats: 80,
    arrangement: '2-2',
    leftCols: 2,
    rightCols: 2,
    rows: 20,
    reclining: true,
    comfortDelta: 8,
    priceDelta: 150_000_000,
    requiredComponentId: 'cmp_recline_80',
  },
  seat_k3_72: {
    id: 'seat_k3_72',
    code: '72 SEAT',
    name: '72 Kursi (2-2 Captain Putar)',
    role: 'economy',
    seats: 72,
    arrangement: '2-2',
    leftCols: 2,
    rightCols: 2,
    rows: 18,
    reclining: true,
    rotatable: true,
    comfortDelta: 14,
    priceDelta: 280_000_000,
    requiredComponentId: 'cmp_captain_72',
  },
  seat_k1_52: {
    id: 'seat_k1_52',
    code: '52 SEAT',
    name: '52 Kursi (2-2 Eksekutif Klasik)',
    role: 'executive',
    seats: 52,
    arrangement: '2-2',
    leftCols: 2,
    rightCols: 2,
    rows: 13,
    reclining: true,
    comfortDelta: 0,
    priceDelta: 0,
    requiredComponentId: 'cmp_k1_frame',
  },
  seat_k1_50: {
    id: 'seat_k1_50',
    code: '50 SEAT',
    name: '50 Kursi (2-2 Eksekutif Lega)',
    role: 'executive',
    seats: 50,
    arrangement: '2-2',
    leftCols: 2,
    rightCols: 2,
    rows: 13,
    reclining: true,
    rotatable: true,
    comfortDelta: 5,
    priceDelta: 180_000_000,
    requiredComponentId: 'cmp_seat_k1_50',
  },
  seat_k1_46: {
    id: 'seat_k1_46',
    code: '46 SEAT',
    name: '46 Kursi (2-2 Eksekutif Plus)',
    role: 'executive',
    seats: 46,
    arrangement: '2-2',
    leftCols: 2,
    rightCols: 2,
    rows: 12,
    reclining: true,
    rotatable: true,
    comfortDelta: 10,
    priceDelta: 320_000_000,
    requiredComponentId: 'cmp_edoor_k1',
  },
  seat_lx_26: {
    id: 'seat_lx_26',
    code: '26 SEAT',
    name: '26 Kursi (2-1 Luxury Sleeper)',
    role: 'luxury',
    seats: 26,
    arrangement: '2-1',
    leftCols: 2,
    rightCols: 1,
    rows: 9,
    reclining: true,
    sleeper: true,
    comfortDelta: 0,
    priceDelta: 0,
    requiredComponentId: 'cmp_lounge_her',
  },
  seat_lx_22: {
    id: 'seat_lx_22',
    code: '22 SEAT',
    name: '22 Pod (1-1 Sleeper 180°)',
    role: 'luxury',
    seats: 22,
    arrangement: '1-1',
    leftCols: 1,
    rightCols: 1,
    rows: 11,
    reclining: true,
    sleeper: true,
    comfortDelta: 6,
    priceDelta: 450_000_000,
    requiredComponentId: 'cmp_sleeper_180',
  },
  seat_lx_16: {
    id: 'seat_lx_16',
    code: '16 SUITE',
    name: '16 Suite (1-1 Kompartemen Privat)',
    role: 'luxury',
    seats: 16,
    arrangement: '1-1',
    leftCols: 1,
    rightCols: 1,
    rows: 8,
    reclining: true,
    sleeper: true,
    comfortDelta: 10,
    priceDelta: 750_000_000,
    requiredComponentId: 'cmp_suite_door',
  },
};

export interface FacilitySpec {
  id: CarriageFacilityId;
  code: string;
  name: string;
  comfortDelta: number;
  powerDeltaKw: number; // negative = extra electrical draw
  priceDelta: number;
  requiredComponentId: string | null;
}

export const FACILITY_CATALOG: Record<CarriageFacilityId, FacilitySpec> = {
  fac_power_socket: {
    id: 'fac_power_socket',
    code: 'USB/220V',
    name: 'Stopkontak & USB',
    comfortDelta: 2,
    powerDeltaKw: -2,
    priceDelta: 35_000_000,
    requiredComponentId: null,
  },
  fac_ac_central: {
    id: 'fac_ac_central',
    code: 'AC-CTR',
    name: 'AC Sentral Kabin',
    comfortDelta: 4,
    powerDeltaKw: -4,
    priceDelta: 80_000_000,
    requiredComponentId: 'cmp_central_ac',
  },
  fac_overhead_bin: {
    id: 'fac_overhead_bin',
    code: 'BAGASI',
    name: 'Bagasi Tertutup',
    comfortDelta: 3,
    powerDeltaKw: 0,
    priceDelta: 70_000_000,
    requiredComponentId: 'cmp_overhead_bin',
  },
  fac_vacuum_toilet: {
    id: 'fac_vacuum_toilet',
    code: 'WC-VKM',
    name: 'Toilet Vakum',
    comfortDelta: 3,
    powerDeltaKw: -2,
    priceDelta: 95_000_000,
    requiredComponentId: 'cmp_ss_body_k1',
  },
  fac_pids: {
    id: 'fac_pids',
    code: 'PIDS',
    name: 'PIDS & Pintu Elektrik',
    comfortDelta: 5,
    powerDeltaKw: -3,
    priceDelta: 140_000_000,
    requiredComponentId: 'cmp_pids_k3',
  },
  fac_wifi_ife: {
    id: 'fac_wifi_ife',
    code: 'IFE/WIFI',
    name: 'Wi-Fi & Hiburan IFE',
    comfortDelta: 6,
    powerDeltaKw: -4,
    priceDelta: 220_000_000,
    requiredComponentId: 'cmp_first_ife',
  },
};

export const FACILITY_LIST: FacilitySpec[] = [
  FACILITY_CATALOG.fac_power_socket,
  FACILITY_CATALOG.fac_ac_central,
  FACILITY_CATALOG.fac_overhead_bin,
  FACILITY_CATALOG.fac_vacuum_toilet,
  FACILITY_CATALOG.fac_pids,
  FACILITY_CATALOG.fac_wifi_ife,
];

/** Default bogie & seat layout matching each base CarriageSpec in CARRIAGE_CATALOG */
export function getDefaultCarriageConfig(specId: string): {
  bogieId: BogieTypeId;
  seatLayoutId?: SeatLayoutId;
  facilityIds: CarriageFacilityId[];
} {
  switch (specId) {
    case 'K3_STD':
      return { bogieId: 'bogie_k5', seatLayoutId: 'seat_k3_106', facilityIds: [] };
    case 'K3_PREM':
      return { bogieId: 'bogie_k8', seatLayoutId: 'seat_k3_80', facilityIds: ['fac_power_socket', 'fac_ac_central'] };
    case 'K3_NEWGEN':
      return { bogieId: 'bogie_k10', seatLayoutId: 'seat_k3_72', facilityIds: ['fac_power_socket', 'fac_ac_central', 'fac_pids'] };
    case 'K1_GEN1':
      return { bogieId: 'bogie_k5', seatLayoutId: 'seat_k1_52', facilityIds: ['fac_ac_central'] };
    case 'K1_GEN2':
      return { bogieId: 'bogie_k9', seatLayoutId: 'seat_k1_50', facilityIds: ['fac_power_socket', 'fac_ac_central', 'fac_overhead_bin'] };
    case 'K1_EXEC':
      return { bogieId: 'bogie_k10', seatLayoutId: 'seat_k1_50', facilityIds: ['fac_power_socket', 'fac_ac_central', 'fac_overhead_bin', 'fac_pids'] };
    case 'K1_LUXURY':
      return { bogieId: 'bogie_k10', seatLayoutId: 'seat_lx_22', facilityIds: ['fac_power_socket', 'fac_ac_central', 'fac_overhead_bin', 'fac_pids', 'fac_wifi_ife'] };
    default:
      return { bogieId: 'bogie_k5', facilityIds: [] };
  }
}

export function getSeatLayoutsForRole(role: CarriageRole): SeatLayoutSpec[] {
  if (role !== 'economy' && role !== 'executive' && role !== 'luxury') return [];
  return Object.values(SEAT_LAYOUT_CATALOG).filter((s) => s.role === role);
}

/** Checks whether a research prerequisite component has been fulfilled or its parent node is unlocked */
export function isResearchComponentUnlocked(
  state: GameState | null | undefined,
  componentId: string | null
): boolean {
  if (!componentId) return true;
  if (!state || !isCareerResearchEnforced(state)) return true;
  const research = getResearchState(state);
  for (const node of RESEARCH_TREE_NODES) {
    if (!node.components?.some((c) => c.id === componentId)) continue;
    if (research.unlockedNodeIds.includes(node.id)) return true;
    const done = research.fulfilledComponents?.[node.id] ?? [];
    if (done.includes(componentId)) return true;
    return false;
  }
  return true;
}

export function getResearchRequirementForComponent(
  componentId: string | null
): { nodeId: string; nodeTitle: string; componentName: string } | null {
  if (!componentId) return null;
  for (const node of RESEARCH_TREE_NODES) {
    const comp = node.components?.find((c) => c.id === componentId);
    if (comp) {
      return { nodeId: node.id, nodeTitle: node.title, componentName: comp.name };
    }
  }
  return null;
}

export function isBogieUnlocked(state: GameState | null | undefined, bogieId: BogieTypeId): boolean {
  return isResearchComponentUnlocked(state, BOGIE_CATALOG[bogieId]?.requiredComponentId ?? null);
}

export function isSeatLayoutUnlocked(
  state: GameState | null | undefined,
  seatLayoutId: SeatLayoutId
): boolean {
  return isResearchComponentUnlocked(
    state,
    SEAT_LAYOUT_CATALOG[seatLayoutId]?.requiredComponentId ?? null
  );
}

export function isFacilityUnlocked(
  state: GameState | null | undefined,
  facilityId: CarriageFacilityId
): boolean {
  return isResearchComponentUnlocked(
    state,
    FACILITY_CATALOG[facilityId]?.requiredComponentId ?? null
  );
}

/** Finds which custom coach part (bogie/seat/facility) is unlocked by a given R&D componentId */
export function getCustomPartForResearchComponent(componentId: string):
  | { kind: 'bogie'; spec: BogieSpec }
  | { kind: 'seat'; spec: SeatLayoutSpec }
  | { kind: 'facility'; spec: FacilitySpec }
  | null {
  const bogie = BOGIE_LIST.find((b) => b.requiredComponentId === componentId);
  if (bogie) return { kind: 'bogie', spec: bogie };
  const seat = Object.values(SEAT_LAYOUT_CATALOG).find((s) => s.requiredComponentId === componentId);
  if (seat) return { kind: 'seat', spec: seat };
  const fac = FACILITY_LIST.find((f) => f.requiredComponentId === componentId);
  if (fac) return { kind: 'facility', spec: fac };
  return null;
}

/** Authentic Indonesian railway trainmark prefix per carriage spec */
export function getTrainmarkPrefix(specId: string): string {
  if (specId === 'GD_FLAT') return 'GD';
  if (specId === 'GB_BOX') return 'GB';
  if (specId === 'KKW_TANK') return 'KKW';
  if (specId === 'KKBW_OPEN') return 'KKBW';
  if (specId.startsWith('K3')) return 'K3';
  if (specId === 'K1_LUXURY') return 'K1';
  if (specId.startsWith('K1')) return 'K1';
  if (specId === 'MP_DINING_POWER') return 'MP1';
  if (specId === 'M1_DINING') return 'M1';
  if (specId === 'P_POWER') return 'P';
  return 'K3';
}

const STATION_TO_DEPOT_MARK: Record<string, string> = {
  GMR: 'JAKK',
  PSE: 'JAKK',
  JAKK: 'JAKK',
  MRI: 'JAKK',
  BD: 'BD',
  KAC: 'BD',
  CN: 'CN',
  CNP: 'CN',
  TG: 'SMC',
  SMT: 'SMC',
  SMC: 'SMC',
  YK: 'YK',
  LPN: 'YK',
  SLO: 'SLO',
  PWT: 'PWT',
  MN: 'MN',
  SGU: 'SBI',
  SBI: 'SBI',
  SB: 'SBI',
  ML: 'ML',
  JR: 'JR',
};

export function resolveDepotTrainmarkCode(stationId?: string): string {
  if (!stationId) return 'JAKK';
  const upper = stationId.toUpperCase();
  return STATION_TO_DEPOT_MARK[upper] ?? upper.slice(0, 4);
}

/**
 * Generates an authentic Indonesian railway trainmark:
 * `<Class> 0 <YY> <NN> <DEPOT>` e.g. `K1 0 26 01 JAKK`, `K3 0 26 04 BD`
 */
export function formatTrainmark(
  specId: string,
  seqNumber: number,
  depotCode = 'JAKK',
  yearShort = '26'
): string {
  const prefix = getTrainmarkPrefix(specId);
  const num = String(Math.max(1, Math.floor(seqNumber))).padStart(2, '0');
  const cleanDepot = depotCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'JAKK';
  return `${prefix} 0 ${yearShort} ${num} ${cleanDepot}`;
}

export interface EffectiveCarriageStats {
  seats: number;
  comfort: number;
  weightTons: number;
  powerKw: number;
  maxSpeedKmh: number;
  purchasePrice: number;
  bogieId: BogieTypeId;
  seatLayoutId?: SeatLayoutId;
  facilityIds: CarriageFacilityId[];
}

/**
 * Resolves effective gameplay stats for a carriage spec combined with optional custom configuration.
 * Backwards-compatible: when `config` is null/undefined, returns base spec values cleanly.
 */
export function resolveEffectiveCarriageStats(
  specOrId: CarriageSpec | string,
  config?: CarriageCustomConfig | null
): EffectiveCarriageStats {
  const base = typeof specOrId === 'string' ? CARRIAGE_CATALOG[specOrId] : specOrId;
  const defaults = getDefaultCarriageConfig(base?.id ?? '');

  if (!base) {
    return {
      seats: 0,
      comfort: 60,
      weightTons: 35,
      powerKw: -25,
      maxSpeedKmh: 100,
      purchasePrice: 1_250_000_000,
      bogieId: 'bogie_k5',
      facilityIds: [],
    };
  }

  if (!config) {
    const defBogie = BOGIE_CATALOG[defaults.bogieId];
    return {
      seats: base.seats,
      comfort: base.comfort,
      weightTons: base.weightTons,
      powerKw: base.powerKw,
      maxSpeedKmh: defBogie.maxSpeedKmh,
      purchasePrice: base.purchasePrice,
      bogieId: defaults.bogieId,
      seatLayoutId: defaults.seatLayoutId,
      facilityIds: defaults.facilityIds,
    };
  }

  const bogieId = config.bogieId ?? defaults.bogieId;
  const bogie = BOGIE_CATALOG[bogieId] ?? BOGIE_CATALOG.bogie_k5;
  const defBogie = BOGIE_CATALOG[defaults.bogieId] ?? BOGIE_CATALOG.bogie_k5;

  const isPassenger = base.role === 'economy' || base.role === 'executive' || base.role === 'luxury';
  const seatLayoutId = isPassenger ? (config.seatLayoutId ?? defaults.seatLayoutId) : undefined;
  const seatSpec = seatLayoutId ? SEAT_LAYOUT_CATALOG[seatLayoutId] : undefined;
  const defSeatSpec = defaults.seatLayoutId ? SEAT_LAYOUT_CATALOG[defaults.seatLayoutId] : undefined;

  const facilityIds = config.facilityIds ?? defaults.facilityIds;
  const defFacSet = new Set(defaults.facilityIds);
  const activeFacSet = new Set(facilityIds);

  let facComfortDelta = 0;
  let facPowerDelta = 0;
  let facPriceDelta = 0;

  for (const fid of activeFacSet) {
    if (!defFacSet.has(fid)) {
      const f = FACILITY_CATALOG[fid];
      if (f) {
        facComfortDelta += f.comfortDelta;
        facPowerDelta += f.powerDeltaKw;
        facPriceDelta += f.priceDelta;
      }
    }
  }
  for (const fid of defFacSet) {
    if (!activeFacSet.has(fid)) {
      const f = FACILITY_CATALOG[fid];
      if (f) {
        facComfortDelta -= f.comfortDelta;
        facPowerDelta -= f.powerDeltaKw;
        facPriceDelta -= Math.round(f.priceDelta * 0.5);
      }
    }
  }

  const bogieComfortDelta = bogie.comfortDelta - defBogie.comfortDelta;
  const bogieWeightDelta = bogie.weightDeltaTons - defBogie.weightDeltaTons;
  const bogiePriceDelta = Math.max(0, bogie.priceDelta - defBogie.priceDelta);

  const seatComfortDelta =
    seatSpec && defSeatSpec ? seatSpec.comfortDelta - defSeatSpec.comfortDelta : 0;
  const seatPriceDelta =
    seatSpec && defSeatSpec ? Math.max(0, seatSpec.priceDelta - defSeatSpec.priceDelta) : 0;

  const seats = isPassenger && seatSpec ? seatSpec.seats : base.seats;
  const comfort = Math.max(
    40,
    Math.min(100, Math.round(base.comfort + bogieComfortDelta + seatComfortDelta + facComfortDelta))
  );
  const weightTons = Math.max(20, Math.round((base.weightTons + bogieWeightDelta) * 10) / 10);
  const powerKw = base.powerKw + facPowerDelta;
  const purchasePrice = Math.max(
    500_000_000,
    Math.round(base.purchasePrice + bogiePriceDelta + seatPriceDelta + facPriceDelta)
  );

  return {
    seats,
    comfort,
    weightTons,
    powerKw,
    maxSpeedKmh: bogie.maxSpeedKmh,
    purchasePrice,
    bogieId,
    seatLayoutId,
    facilityIds: [...activeFacSet],
  };
}

export function resolveCustomLivery(
  state: GameState | null | undefined,
  customLiveryId?: string | null
): CustomLivery | null {
  if (!customLiveryId || !state?.customLiveries) return null;
  return state.customLiveries.find((l) => l.id === customLiveryId) ?? null;
}

export function getLiveryDisplayLabel(
  livery: LiveryStyle,
  customLivery?: CustomLivery | null
): string {
  if (customLivery) return customLivery.name;
  return DEFAULT_LIVERY_PRESETS[livery]?.shortLabel ?? livery;
}
