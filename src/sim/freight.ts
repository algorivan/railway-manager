import { applyDirectionToFreightRate, applyDirectionToTerminalPrice } from './campaign';
import { CARRIAGE_CATALOG } from './javaData';
import {
  getInfrastructureProjectCost,
  isCareerResearchEnforced,
  isExpansionUnlocked,
  isIntermodalLv3Unlocked,
} from './researchTree';
import type {
  CarriageRole,
  CarriageSpec,
  ConsistMetrics,
  FreightCommodityId,
  FreightContract,
  FreightTerminalState,
  GameState,
  Route,
  Station,
  Trainset,
} from './types';

export const FREIGHT_ROLES = new Set<CarriageRole>([
  'freight_flat',
  'freight_box',
  'freight_tank',
  'freight_open',
]);

export function isFreightCarriageRole(role: CarriageRole): boolean {
  return FREIGHT_ROLES.has(role);
}

export function isFreightCarriageSpec(spec?: Pick<CarriageSpec, 'role' | 'serviceKind'> | null): boolean {
  if (!spec) return false;
  return spec.serviceKind === 'freight' || isFreightCarriageRole(spec.role);
}

export function isFreightTrainset(train?: Pick<Trainset, 'carriageSpecIds'> | null): boolean {
  if (!train || train.carriageSpecIds.length === 0) return false;
  return train.carriageSpecIds.some((cid) => isFreightCarriageSpec(CARRIAGE_CATALOG[cid]));
}

export function isFreightRoute(route?: Pick<Route, 'serviceType'> | null): boolean {
  return route?.serviceType === 'freight';
}

export interface FreightCommoditySpec {
  id: FreightCommodityId;
  code: string;
  name: string;
  shortName: string;
  description: string;
  compatibleWagonIds: string[];
  baseRatePerTonKm: number; // Benchmark Rp per ton-km (commercial weekly cycle applied at booking)
  minRatePerTonKm: number;
  maxRatePerTonKm: number;
  /** Typical return-trip cargo backhaul ratio (0..1) relative to outbound load */
  backhaulRatio: number;
  /** Base minutes per wagon for loading/unloading at Lv 1 terminal */
  handlingMinPerWagon: number;
  /** Relative signal priority tier: parcel is faster overnight express (35), bulk heavy is lower (20) */
  signalPriorityBase: number;
  /** Accent hex color for badges, route highlights, and icons */
  color: string;
  rivalSummary: string;
}

export const FREIGHT_COMMODITY_CATALOG: Record<FreightCommodityId, FreightCommoditySpec> = {
  container: {
    id: 'container',
    code: 'KTR',
    name: 'Peti Kemas (Kontainer)',
    shortName: 'Peti Kemas',
    description: 'Kontainer 20ft/40ft antar pelabuhan, dry port, dan kawasan industri utama Jawa.',
    compatibleWagonIds: ['GD_FLAT'],
    baseRatePerTonKm: 1_850,
    minRatePerTonKm: 900,
    maxRatePerTonKm: 3_400,
    backhaulRatio: 0.85,
    handlingMinPerWagon: 2.5,
    signalPriorityBase: 26,
    color: '#0284c7',
    rivalSummary: 'Pesaing: Truk Trailer Tol Trans-Jawa',
  },
  parcel: {
    id: 'parcel',
    code: 'PCL',
    name: 'Paket & Parcel Ekspres',
    shortName: 'Parcel',
    description: 'Logistik paket ritel, e-commerce, dan barang bernilai tinggi berkecepatan 85 km/j.',
    compatibleWagonIds: ['GB_BOX'],
    baseRatePerTonKm: 2_450,
    minRatePerTonKm: 1_200,
    maxRatePerTonKm: 4_500,
    backhaulRatio: 0.82,
    handlingMinPerWagon: 2.0,
    signalPriorityBase: 35,
    color: '#ea580c',
    rivalSummary: 'Pesaing: Kargo Ekspedisi Truk Box & Udara',
  },
  cement_bag: {
    id: 'cement_bag',
    code: 'SMN',
    name: 'Semen Sak & Material',
    shortName: 'Semen',
    description: 'Distribusi semen sak dari pabrik Nambo, Cilacap, dan Arjawinangun ke kota tujuan.',
    compatibleWagonIds: ['GB_BOX'],
    baseRatePerTonKm: 1_400,
    minRatePerTonKm: 750,
    maxRatePerTonKm: 2_600,
    backhaulRatio: 0.35,
    handlingMinPerWagon: 3.0,
    signalPriorityBase: 22,
    color: '#64748b',
    rivalSummary: 'Pesaing: Truk Tronton Distribusi Semen',
  },
  fuel_bbm: {
    id: 'fuel_bbm',
    code: 'BBM',
    name: 'BBM & Avtur Ketel',
    shortName: 'BBM Ketel',
    description: 'Angkutan bahan bakar minyak dan avtur bertekanan dari kilang ke depot pedalaman.',
    compatibleWagonIds: ['KKW_TANK'],
    baseRatePerTonKm: 2_050,
    minRatePerTonKm: 1_100,
    maxRatePerTonKm: 3_600,
    backhaulRatio: 0.22,
    handlingMinPerWagon: 3.5,
    signalPriorityBase: 28,
    color: '#dc2626',
    rivalSummary: 'Pesaing: Truk Tangki BBM & Pipa Distribusi',
  },
  coal: {
    id: 'coal',
    code: 'BTB',
    name: 'Batubara & Energi Curah',
    shortName: 'Batubara',
    description: 'Angkutan curah volume raksasa ke pembangkit listrik dan industri berat — ideal untuk CC 205 & Traksi Ganda.',
    compatibleWagonIds: ['KKBW_OPEN'],
    baseRatePerTonKm: 1_200,
    minRatePerTonKm: 650,
    maxRatePerTonKm: 2_200,
    backhaulRatio: 0.16,
    handlingMinPerWagon: 2.8,
    signalPriorityBase: 20,
    color: '#334155',
    rivalSummary: 'Pesaing: Tongkang Pesisir & Dump Truck Berat',
  },
  steel: {
    id: 'steel',
    code: 'BJA',
    name: 'Baja Gulung & Industri',
    shortName: 'Baja Industri',
    description: 'Baja gulung (coil), komponen berat, dan logistik manufaktur dari Banten ke koridor industri.',
    compatibleWagonIds: ['GD_FLAT', 'KKBW_OPEN'],
    baseRatePerTonKm: 1_700,
    minRatePerTonKm: 850,
    maxRatePerTonKm: 3_100,
    backhaulRatio: 0.42,
    handlingMinPerWagon: 3.2,
    signalPriorityBase: 22,
    color: '#0f766e',
    rivalSummary: 'Pesaing: Truk Flatbed Industri',
  },
};

export const FREIGHT_COMMODITY_LIST: FreightCommoditySpec[] = [
  FREIGHT_COMMODITY_CATALOG.container,
  FREIGHT_COMMODITY_CATALOG.parcel,
  FREIGHT_COMMODITY_CATALOG.cement_bag,
  FREIGHT_COMMODITY_CATALOG.fuel_bbm,
  FREIGHT_COMMODITY_CATALOG.coal,
  FREIGHT_COMMODITY_CATALOG.steel,
];

export interface FreightTerminalLevelSpec {
  level: 0 | 1 | 2 | 3;
  name: string;
  shortLabel: string;
  upgradeCostRp: number;
  slots: number;
  sidingLengthM: number;
  handlingSpeedMult: number;
  dailyUpkeepRp: number;
  equipmentLabel: string;
}

export const FREIGHT_TERMINAL_LEVELS: Record<0 | 1 | 2 | 3, FreightTerminalLevelSpec> = {
  0: {
    level: 0,
    name: 'Belum Ada Terminal Barang',
    shortLabel: 'Tidak Ada',
    upgradeCostRp: 0,
    slots: 0,
    sidingLengthM: 0,
    handlingSpeedMult: 1.0,
    dailyUpkeepRp: 0,
    equipmentLabel: '—',
  },
  1: {
    level: 1,
    name: 'Terminal Siding Dasar (Lv 1)',
    shortLabel: 'Terminal Lv 1',
    upgradeCostRp: 1_800_000_000,
    slots: 1,
    sidingLengthM: 320,
    handlingSpeedMult: 1.0,
    dailyUpkeepRp: 120_000_000,
    equipmentLabel: 'Pelataran Beton & Forklift',
  },
  2: {
    level: 2,
    name: 'Terminal Reachstacker (Lv 2)',
    shortLabel: 'Terminal Lv 2',
    upgradeCostRp: 3_600_000_000,
    slots: 2,
    sidingLengthM: 420,
    handlingSpeedMult: 1.45,
    dailyUpkeepRp: 240_000_000,
    equipmentLabel: 'Reachstacker 45t & Pompa Ketel',
  },
  3: {
    level: 3,
    name: 'Terminal Antarmoda RMG (Lv 3)',
    shortLabel: 'Terminal Lv 3',
    upgradeCostRp: 6_800_000_000,
    slots: 3,
    sidingLengthM: 540,
    handlingSpeedMult: 2.0,
    dailyUpkeepRp: 420_000_000,
    equipmentLabel: 'Rail-Mounted Gantry Crane (RMG)',
  },
};

export interface StationFreightProfile {
  stationId: string;
  roleLabel: string;
  isPrimaryFreightHub: boolean;
  /** Daily cargo supply/demand pool (metric tons/day) per commodity */
  dailyTonsByCommodity: Partial<Record<FreightCommodityId, number>>;
}

/** 26 Authentic Javanese Rail Logistics Nodes (Ports, Dry Ports, Refineries, Cement & Coal Plants, Parcel Hubs) */
export const STATION_FREIGHT_PROFILES: Record<string, StationFreightProfile> = {
  TPK: {
    stationId: 'TPK',
    roleLabel: 'Pelabuhan Peti Kemas Utama',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { container: 3600, coal: 1600, steel: 1400, fuel_bbm: 900, parcel: 600 },
  },
  CKR: {
    stationId: 'CKR',
    roleLabel: 'Kawasan Industri & Dry Port',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { container: 2800, steel: 1900, parcel: 1100, cement_bag: 900 },
  },
  NMO: {
    stationId: 'NMO',
    roleLabel: 'Pabrik Semen & Tambang',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { cement_bag: 3400, coal: 1200 },
  },
  KRC: {
    stationId: 'KRC',
    roleLabel: 'Sentra Baja & Industri Berat',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { steel: 3200, coal: 1500, container: 900 },
  },
  MER: {
    stationId: 'MER',
    roleLabel: 'Pelabuhan Penyeberangan & Curah',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { coal: 2200, steel: 1400, container: 1100 },
  },
  PSE: {
    stationId: 'PSE',
    roleLabel: 'Hub Parcel Ekspres Barat',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { parcel: 1800, cement_bag: 650 },
  },
  KPB: {
    stationId: 'KPB',
    roleLabel: 'Emplasemen Logistik Jakarta',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { container: 2400, parcel: 1500, steel: 900 },
  },
  KLI: {
    stationId: 'KLI',
    roleLabel: 'Terminal Semen & Industri Karawang',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { cement_bag: 2100, steel: 1300, container: 1000 },
  },
  GDB: {
    stationId: 'GDB',
    roleLabel: 'Dry Port Peti Kemas Bandung',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { container: 2600, steel: 1100, cement_bag: 1200, parcel: 950 },
  },
  KAC: {
    stationId: 'KAC',
    roleLabel: 'Hub Parcel & BBM Priangan',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { parcel: 1250, fuel_bbm: 1400, cement_bag: 1100 },
  },
  BD: {
    stationId: 'BD',
    roleLabel: 'Hub Parcel Bandung',
    isPrimaryFreightHub: false,
    dailyTonsByCommodity: { parcel: 1100 },
  },
  AWN: {
    stationId: 'AWN',
    roleLabel: 'Terminal Semen Pantura Barat',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { cement_bag: 2400, coal: 900 },
  },
  CNP: {
    stationId: 'CNP',
    roleLabel: 'Terminal Kargo & Parcel Cirebon',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { container: 1500, parcel: 1200, cement_bag: 1300, fuel_bbm: 900 },
  },
  CLP: {
    stationId: 'CLP',
    roleLabel: 'Pelabuhan Kilang BBM, Semen & Batubara',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { fuel_bbm: 3400, cement_bag: 2600, coal: 3800, container: 1100 },
  },
  MA: {
    stationId: 'MA',
    roleLabel: 'Depot BBM Selatan Utama',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { fuel_bbm: 2600, cement_bag: 1100, coal: 1200 },
  },
  KKD: {
    stationId: 'KKD',
    roleLabel: 'Terminal Batubara PLTU Selatan',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { coal: 4200 },
  },
  PWT: {
    stationId: 'PWT',
    roleLabel: 'Hub Distribusi Semen & Parcel Banyumas',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { cement_bag: 1850, parcel: 950, fuel_bbm: 900 },
  },
  SMT: {
    stationId: 'SMT',
    roleLabel: 'Terminal Pelabuhan & Kontainer Pantura',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { container: 2400, steel: 1200, coal: 1400, parcel: 1150 },
  },
  SMC: {
    stationId: 'SMC',
    roleLabel: 'Hub Parcel & Semen Semarang',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { parcel: 1350, cement_bag: 1450, container: 1100 },
  },
  LPN: {
    stationId: 'LPN',
    roleLabel: 'Hub Parcel & BBM Yogyakarta',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { parcel: 1250, fuel_bbm: 1500, cement_bag: 1200 },
  },
  YK: {
    stationId: 'YK',
    roleLabel: 'Hub Parcel Ekspres Mataram',
    isPrimaryFreightHub: false,
    dailyTonsByCommodity: { parcel: 1100 },
  },
  SLO: {
    stationId: 'SLO',
    roleLabel: 'Hub Distribusi Solo Raya',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { parcel: 1200, cement_bag: 1500, container: 1150, fuel_bbm: 1100 },
  },
  MN: {
    stationId: 'MN',
    roleLabel: 'Depot BBM & Industri Madiun',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { fuel_bbm: 2200, steel: 1100, cement_bag: 1250, parcel: 900 },
  },
  SBI: {
    stationId: 'SBI',
    roleLabel: 'Hub Peti Kemas & Logistik Timur Utama',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: {
      container: 3800,
      parcel: 1950,
      cement_bag: 1700,
      fuel_bbm: 1800,
      coal: 1800,
      steel: 1650,
    },
  },
  SGU: {
    stationId: 'SGU',
    roleLabel: 'Hub Parcel & Distribusi Surabaya',
    isPrimaryFreightHub: false,
    dailyTonsByCommodity: { parcel: 1450, container: 1200 },
  },
  MLK: {
    stationId: 'MLK',
    roleLabel: 'Depot BBM & Semen Malang',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { fuel_bbm: 2100, cement_bag: 1350, parcel: 950 },
  },
  BWI: {
    stationId: 'BWI',
    roleLabel: 'Pelabuhan Penyeberangan Logistik Bali',
    isPrimaryFreightHub: true,
    dailyTonsByCommodity: { container: 1650, parcel: 1050, cement_bag: 1200, fuel_bbm: 1100 },
  },
};

export function getStationFreightProfile(station?: Pick<Station, 'id' | 'stationClass' | 'terrain'> | null): StationFreightProfile {
  if (!station) {
    return {
      stationId: '',
      roleLabel: 'Stasiun Lokal',
      isPrimaryFreightHub: false,
      dailyTonsByCommodity: { parcel: 300 },
    };
  }
  const explicit = STATION_FREIGHT_PROFILES[station.id];
  if (explicit) return explicit;

  // Non-primary stations still have modest regional parcel / cement / container potential
  if (station.stationClass === 'besar') {
    return {
      stationId: station.id,
      roleLabel: 'Hub Distribusi Regional',
      isPrimaryFreightHub: false,
      dailyTonsByCommodity: { parcel: 900, container: 800, cement_bag: 700 },
    };
  }
  if (station.stationClass === 'menengah') {
    return {
      stationId: station.id,
      roleLabel: 'Titik Bongkar Muat Regional',
      isPrimaryFreightHub: false,
      dailyTonsByCommodity: { parcel: 550, cement_bag: 650, fuel_bbm: 450 },
    };
  }
  return {
    stationId: station.id,
    roleLabel: 'Siding Lokal',
    isPrimaryFreightHub: false,
    dailyTonsByCommodity: { parcel: 260, cement_bag: 340 },
  };
}

export function createTerminalState(stationId: string, level: 0 | 1 | 2 | 3): FreightTerminalState {
  const spec = FREIGHT_TERMINAL_LEVELS[level];
  return {
    stationId,
    level,
    slots: spec.slots,
    sidingLengthM: spec.sidingLengthM,
    handlingSpeedMult: spec.handlingSpeedMult,
  };
}

export const SANDBOX_STARTER_TERMINAL_IDS = ['TPK', 'CKR', 'GDB', 'CLP', 'SMT', 'SBI'] as const;

export function createInitialFreightTerminals(
  gameMode: 'career' | 'sandbox' = 'career'
): Record<string, FreightTerminalState> {
  if (gameMode === 'sandbox') {
    const out: Record<string, FreightTerminalState> = {};
    for (const stId of SANDBOX_STARTER_TERMINAL_IDS) {
      out[stId] = createTerminalState(stId, 2);
    }
    return out;
  }
  return {};
}

export function ensureFreightTerminals(
  state: Pick<GameState, 'freightTerminals' | 'company'>
): Record<string, FreightTerminalState> {
  if (state.freightTerminals) return state.freightTerminals;
  return createInitialFreightTerminals(state.company.gameMode ?? 'career');
}

export function stationAllowsFreightTerminal(stationId: string): boolean {
  return stationId !== 'GMR';
}

export function getStationFreightTerminal(
  state: Pick<GameState, 'freightTerminals' | 'company'>,
  stationId: string
): FreightTerminalState {
  if (!stationAllowsFreightTerminal(stationId)) {
    return createTerminalState(stationId, 0);
  }
  const map = ensureFreightTerminals(state);
  return map[stationId] ?? createTerminalState(stationId, 0);
}

export function getFreightTerminalUpgradeInfo(
  state: GameState,
  stationId: string
): {
  currentLevel: 0 | 1 | 2 | 3;
  nextLevel: 1 | 2 | 3 | null;
  costRp: number;
  canUpgrade: boolean;
  lockedReason?: string;
} {
  if (!stationAllowsFreightTerminal(stationId)) {
    return {
      currentLevel: 0,
      nextLevel: null,
      costRp: 0,
      canUpgrade: false,
      lockedReason: 'Stasiun Gambir khusus penumpang — tidak memiliki depo maupun terminal barang',
    };
  }
  const cur = getStationFreightTerminal(state, stationId);
  if (cur.level >= 3) {
    return {
      currentLevel: 3,
      nextLevel: null,
      costRp: 0,
      canUpgrade: false,
      lockedReason: 'Sudah mencapai level maksimal (Lv 3 RMG)',
    };
  }
  const nextLevel = (cur.level + 1) as 1 | 2 | 3;
  const spec = FREIGHT_TERMINAL_LEVELS[nextLevel];
  const costRp = applyDirectionToTerminalPrice(
    state,
    getInfrastructureProjectCost(state, 'freight_terminal', spec.upgradeCostRp)
  );

  const station = state.stations[stationId];
  if (!station || !station.unlocked) {
    return {
      currentLevel: cur.level,
      nextLevel,
      costRp,
      canUpgrade: false,
      lockedReason: 'Stasiun masih terkunci — buka koridor terlebih dahulu',
    };
  }
  if (isCareerResearchEnforced(state)) {
    const hasFreightTerminalNode =
      isExpansionUnlocked(state, 'freight') ||
      Boolean(state.research?.unlockedNodeIds.includes('rd_freight_terminal'));
    if (!hasFreightTerminalNode) {
      return {
        currentLevel: cur.level,
        nextLevel,
        costRp,
        canUpgrade: false,
        lockedReason: 'Riset "Terminal Barang & Jalur Siding" di menu R&D',
      };
    }
    if (nextLevel === 3 && !isIntermodalLv3Unlocked(state)) {
      return {
        currentLevel: cur.level,
        nextLevel,
        costRp,
        canUpgrade: false,
        lockedReason: 'Riset "Logistik Antarmoda & Gantry Crane" untuk Lv 3',
      };
    }
  }
  if (state.cash < costRp) {
    return {
      currentLevel: cur.level,
      nextLevel,
      costRp,
      canUpgrade: false,
      lockedReason: 'Kas tidak mencukupi',
    };
  }
  return {
    currentLevel: cur.level,
    nextLevel,
    costRp,
    canUpgrade: true,
  };
}

export function getMinFreightSidingLengthM(
  state: Pick<GameState, 'freightTerminals' | 'company'>,
  stationIds: string[]
): number {
  if (stationIds.length < 2) return FREIGHT_TERMINAL_LEVELS[1].sidingLengthM;
  const orig = getStationFreightTerminal(state, stationIds[0]);
  const dest = getStationFreightTerminal(state, stationIds[stationIds.length - 1]);
  const minLen = Math.min(orig.sidingLengthM || 320, dest.sidingLengthM || 320);
  return Math.max(320, minLen);
}

/** Kontrak kargo gagal: uang muka kembali ditambah denda 25% */
export const FREIGHT_BREACH_REPAY_PCT = 125;

export function getFreightBreachPenaltyRp(upfrontGrantRp: number): number {
  return Math.round((upfrontGrantRp * FREIGHT_BREACH_REPAY_PCT) / 100);
}

export const INITIAL_FREIGHT_CONTRACTS: readonly FreightContract[] = [
  {
    id: 'FC_CONT_TPK_GDB',
    partnerName: 'PT Pelabuhan Nusantara',
    partnerBadge: 'PELABUHAN BUMN',
    title: 'Kontrak Peti Kemas Priok–Gedebage',
    commodityId: 'container',
    fromId: 'TPK',
    toId: 'GDB',
    targetTons: 3_600,
    deliveredTons: 0,
    rateBonusPct: 18,
    upfrontGrantRp: 1_200_000_000,
    completionBonusRp: 2_600_000_000,
    breachPenaltyRp: getFreightBreachPenaltyRp(1_200_000_000),
    minOtpPercent: 80,
    durationDays: 14,
    rewardRep: 6,
    rewardRp: 35,
    status: 'available',
  },
  {
    id: 'FC_BBM_CLP_MN',
    partnerName: 'PT Energi Kilang Selatan',
    partnerBadge: 'ENERGI BUMN',
    title: 'Distribusi BBM Ketel Cilacap–Madiun',
    commodityId: 'fuel_bbm',
    fromId: 'CLP',
    toId: 'MN',
    targetTons: 2_800,
    deliveredTons: 0,
    rateBonusPct: 22,
    upfrontGrantRp: 1_400_000_000,
    completionBonusRp: 3_100_000_000,
    breachPenaltyRp: getFreightBreachPenaltyRp(1_400_000_000),
    minOtpPercent: 85,
    durationDays: 14,
    rewardRep: 7,
    rewardRp: 40,
    status: 'available',
  },
  {
    id: 'FC_SMN_NMO_PWT',
    partnerName: 'PT Semen Priangan Raya',
    partnerBadge: 'INDUSTRI SEMEN',
    title: 'Pasokan Semen Sak Nambo–Purwokerto',
    commodityId: 'cement_bag',
    fromId: 'NMO',
    toId: 'PWT',
    targetTons: 4_000,
    deliveredTons: 0,
    rateBonusPct: 16,
    upfrontGrantRp: 1_100_000_000,
    completionBonusRp: 2_400_000_000,
    breachPenaltyRp: getFreightBreachPenaltyRp(1_100_000_000),
    minOtpPercent: 78,
    durationDays: 16,
    rewardRep: 5,
    rewardRp: 32,
    status: 'available',
  },
  {
    id: 'FC_COAL_CLP_KKD',
    partnerName: 'PT Pembangkit Listrik Selatan',
    partnerBadge: 'PLTU ENERGI',
    title: 'Angkutan Batubara Berat PLTU Karangkandri',
    commodityId: 'coal',
    fromId: 'CLP',
    toId: 'KKD',
    targetTons: 5_400,
    deliveredTons: 0,
    rateBonusPct: 24,
    upfrontGrantRp: 1_600_000_000,
    completionBonusRp: 3_500_000_000,
    breachPenaltyRp: getFreightBreachPenaltyRp(1_600_000_000),
    minOtpPercent: 78,
    durationDays: 12,
    rewardRep: 7,
    rewardRp: 45,
    requireDoubleTractionOrCC205: true,
    status: 'available',
  },
  {
    id: 'FC_PARCEL_PSE_SBI',
    partnerName: 'PT Logistik Express Jawa',
    partnerBadge: 'PARCEL EKSPRES',
    title: 'KA Parcel Malam Jakarta–Surabaya',
    commodityId: 'parcel',
    fromId: 'PSE',
    toId: 'SBI',
    targetTons: 1_800,
    deliveredTons: 0,
    rateBonusPct: 20,
    upfrontGrantRp: 1_000_000_000,
    completionBonusRp: 2_800_000_000,
    breachPenaltyRp: getFreightBreachPenaltyRp(1_000_000_000),
    minOtpPercent: 88,
    durationDays: 14,
    rewardRep: 8,
    rewardRp: 38,
    status: 'available',
  },
  {
    id: 'FC_STEEL_KRC_CKR',
    partnerName: 'PT Baja Banten Nusantara',
    partnerBadge: 'INDUSTRI BAJA',
    title: 'Distribusi Baja Gulung Krenceng–Cikarang',
    commodityId: 'steel',
    fromId: 'KRC',
    toId: 'CKR',
    targetTons: 3_200,
    deliveredTons: 0,
    rateBonusPct: 18,
    upfrontGrantRp: 1_150_000_000,
    completionBonusRp: 2_500_000_000,
    breachPenaltyRp: getFreightBreachPenaltyRp(1_150_000_000),
    minOtpPercent: 80,
    durationDays: 15,
    rewardRep: 6,
    rewardRp: 34,
    status: 'available',
  },
  {
    id: 'FC_CONT_TPK_SBI',
    partnerName: 'Konsorsium Antarmoda Trans-Jawa',
    partnerBadge: 'ANTARMODA',
    title: 'Koridor Peti Kemas Pantura Priok–Surabaya',
    commodityId: 'container',
    fromId: 'TPK',
    toId: 'SBI',
    targetTons: 6_500,
    deliveredTons: 0,
    rateBonusPct: 25,
    upfrontGrantRp: 2_200_000_000,
    completionBonusRp: 5_200_000_000,
    breachPenaltyRp: getFreightBreachPenaltyRp(2_200_000_000),
    minOtpPercent: 84,
    durationDays: 20,
    rewardRep: 10,
    rewardRp: 60,
    requireDoubleTractionOrCC205: true,
    status: 'available',
  },
  {
    id: 'FC_BBM_MA_MLK',
    partnerName: 'PT Energi Kilang Selatan',
    partnerBadge: 'ENERGI BUMN',
    title: 'Pasokan BBM Ketel Maos–Malang Kotalama',
    commodityId: 'fuel_bbm',
    fromId: 'MA',
    toId: 'MLK',
    targetTons: 3_400,
    deliveredTons: 0,
    rateBonusPct: 22,
    upfrontGrantRp: 1_500_000_000,
    completionBonusRp: 3_600_000_000,
    breachPenaltyRp: getFreightBreachPenaltyRp(1_500_000_000),
    minOtpPercent: 84,
    durationDays: 16,
    rewardRep: 8,
    rewardRp: 45,
    status: 'available',
  },
];

export function createInitialFreightContracts(): Record<string, FreightContract> {
  const out: Record<string, FreightContract> = {};
  for (const c of INITIAL_FREIGHT_CONTRACTS) {
    out[c.id] = { ...c };
  }
  return out;
}

export function ensureFreightContracts(
  state: Pick<GameState, 'freightContracts'>
): Record<string, FreightContract> {
  const existing = state.freightContracts ?? {};
  const result: Record<string, FreightContract> = {};
  for (const def of INITIAL_FREIGHT_CONTRACTS) {
    const saved = existing[def.id];
    result[def.id] = { ...def, ...saved };
    // Simpanan lama membawa angka penalti lama; yang belum diteken memakai aturan sekarang
    if (saved?.status === 'available') result[def.id].breachPenaltyRp = def.breachPenaltyRp;
  }
  for (const contract of Object.values(existing)) {
    if (contract.offer) result[contract.id] = contract;
  }
  return result;
}

/**
 * Market benchmark freight rate (Rp per ton-km), tapering gently on long-haul corridors
 * where rail outcompetes Trans-Java highway trucking.
 */
export function getFreightMarketBenchmarkRate(
  commodityId: FreightCommodityId,
  distanceKm: number
): number {
  const spec = FREIGHT_COMMODITY_CATALOG[commodityId] ?? FREIGHT_COMMODITY_CATALOG.container;
  const distFactor =
    distanceKm <= 100
      ? 1.12
      : distanceKm <= 300
        ? 1.0
        : distanceKm <= 550
          ? 0.94
          : 0.88;
  return Math.round((spec.baseRatePerTonKm * distFactor) / 50) * 50;
}

/**
 * Freight rate elasticity vs highway trucking:
 * - At or below benchmark: strong volume capture (1.0 .. 1.15)
 * - Above 1.15x benchmark: steeper customer loss to trucks; cliff at 1.95x
 */
export function calculateFreightTariffElasticity(
  ratePerTonKm: number,
  benchmarkRate: number
): number {
  if (benchmarkRate <= 0) return 1;
  const ratio = ratePerTonKm / benchmarkRate;
  if (ratio >= 1.95) return 0;
  const clamped = Math.max(0.5, ratio);
  if (clamped <= 1.15) {
    return Number(Math.pow(clamped, -0.85).toFixed(3));
  }
  const atKnee = Math.pow(1.15, -0.85);
  return Number((atKnee * Math.pow(clamped / 1.15, -3.1)).toFixed(3));
}

/** Computes realistic terminal loading/unloading duration in simulation seconds (15..45 min) */
export function computeFreightHandlingDurationSec(
  metrics: Pick<ConsistMetrics, 'loadingMinutesBase' | 'freightWagonCount'>,
  terminalLevel: 0 | 1 | 2 | 3
): number {
  const lvlSpec = FREIGHT_TERMINAL_LEVELS[terminalLevel] ?? FREIGHT_TERMINAL_LEVELS[1];
  const baseMin = Math.max(12, metrics.loadingMinutesBase || metrics.freightWagonCount * 2.5);
  const effectiveMin = Math.max(10, Math.min(48, Math.round(baseMin / Math.max(0.8, lvlSpec.handlingSpeedMult))));
  return effectiveMin * 60;
}

export function getCompatibleCargoTonsForCommodity(
  carriageSpecIds: string[],
  commodityId: FreightCommodityId
): { compatibleWagons: number; compatibleCapacityTons: number; compatibleTeu: number } {
  let compatibleWagons = 0;
  let compatibleCapacityTons = 0;
  let compatibleTeu = 0;
  for (const cid of carriageSpecIds) {
    const spec = CARRIAGE_CATALOG[cid];
    if (!spec || !isFreightCarriageSpec(spec)) continue;
    if (spec.supportedCommodities?.includes(commodityId)) {
      compatibleWagons++;
      compatibleCapacityTons += spec.cargoCapacityTons ?? 0;
      compatibleTeu += spec.cargoVolumeTeu ?? 0;
    }
  }
  return { compatibleWagons, compatibleCapacityTons, compatibleTeu };
}

export function findMatchingActiveFreightContract(
  state: Pick<GameState, 'freightContracts'>,
  route: Pick<Route, 'stationIds' | 'commodityId' | 'freightContractId'>,
  train?: Pick<Trainset, 'locoSpecId' | 'secondaryLocoSpecId'>
): FreightContract | null {
  if (!route.commodityId || route.stationIds.length < 2) return null;
  const contracts = ensureFreightContracts(state);
  const startId = route.stationIds[0];
  const endId = route.stationIds[route.stationIds.length - 1];

  const isMatch = (c: FreightContract): boolean => {
    if (c.status !== 'active') return false;
    if (c.commodityId !== route.commodityId) return false;
    const sameEnds =
      (startId === c.fromId && endId === c.toId) ||
      (startId === c.toId && endId === c.fromId);
    if (!sameEnds) return false;
    if (c.requireDoubleTractionOrCC205 && train) {
      const hasHeavy = train.locoSpecId === 'CC205' || Boolean(train.secondaryLocoSpecId);
      if (!hasHeavy) return false;
    }
    return true;
  };

  if (route.freightContractId && contracts[route.freightContractId] && isMatch(contracts[route.freightContractId])) {
    return contracts[route.freightContractId];
  }
  return Object.values(contracts).find(isMatch) ?? null;
}

export interface FreightLegEstimate {
  commodityId: FreightCommodityId;
  capacityTons: number;
  loadedTons: number;
  loadFactorRatio: number;
  effectiveRatePerTonKm: number;
  benchmarkRatePerTonKm: number;
  grossRevenueRp: number;
  wagonOpexRp: number;
  matchedContractId: string | null;
  contractBonusPct: number;
  originTerminalLevel: 0 | 1 | 2 | 3;
  destTerminalLevel: 0 | 1 | 2 | 3;
}

/**
 * Computes cargo tonnage loaded, commercial weekly revenue (7-day cycle), and wagon handling OPEX
 * for a single freight leg between origin and destination terminals.
 */
export function estimateFreightLegLoadAndRevenue(
  state: GameState,
  train: Pick<Trainset, 'locoSpecId' | 'secondaryLocoSpecId' | 'carriageSpecIds'>,
  route: Route,
  direction: 1 | -1,
  distanceKm: number,
  financialCycleDays = 7
): FreightLegEstimate {
  const commodityId: FreightCommodityId = route.commodityId ?? 'container';
  const commSpec = FREIGHT_COMMODITY_CATALOG[commodityId];
  const compat = getCompatibleCargoTonsForCommodity(train.carriageSpecIds, commodityId);
  const capacityTons = compat.compatibleCapacityTons;

  const startId = direction === 1 ? route.stationIds[0] : route.stationIds[route.stationIds.length - 1];
  const endId = direction === 1 ? route.stationIds[route.stationIds.length - 1] : route.stationIds[0];

  const origTerm = getStationFreightTerminal(state, startId);
  const destTerm = getStationFreightTerminal(state, endId);
  const origProfile = getStationFreightProfile(state.stations[startId]);
  const destProfile = getStationFreightProfile(state.stations[endId]);

  const origPool = origProfile.dailyTonsByCommodity[commodityId] ?? 320;
  const destPool = destProfile.dailyTonsByCommodity[commodityId] ?? 280;
  const corridorDailyPool = Math.round(origPool * 0.6 + destPool * 0.4);

  const tripsPerDay = Math.max(1, route.schedule?.tripsPerDay ?? 2);
  const dirBackhaulMult = direction === 1 ? 1.0 : commSpec.backhaulRatio;

  const benchmarkRate = getFreightMarketBenchmarkRate(commodityId, distanceKm);
  const tariffRate = route.freightTariffPerTonKm ?? benchmarkRate;
  const elasticity = calculateFreightTariffElasticity(tariffRate, benchmarkRate);
  const repMult = 0.8 + 0.35 * (Math.max(0, Math.min(100, state.reputation)) / 100);
  // Terminal Lv 2/3 boosts intermodal throughput & shipper confidence
  const terminalBonus = 1 + Math.min(origTerm.level, destTerm.level) * 0.08;

  const matchedContract = findMatchingActiveFreightContract(state, route, train);
  const contractDemandBoost = matchedContract ? 1.35 : 1.0;
  const contractBonusPct = matchedContract ? matchedContract.rateBonusPct : 0;

  const rawDemandTons =
    (corridorDailyPool / Math.max(1, tripsPerDay)) *
    dirBackhaulMult *
    elasticity *
    repMult *
    terminalBonus *
    contractDemandBoost;

  const loadedTons =
    capacityTons > 0
      ? Math.max(0, Math.min(capacityTons, Math.round(rawDemandTons)))
      : 0;
  const loadFactorRatio = capacityTons > 0 ? loadedTons / capacityTons : 0;

  const effectiveRatePerTonKm = applyDirectionToFreightRate(
    state,
    Math.round(tariffRate * (1 + contractBonusPct / 100))
  );
  // Commercial 7-day booking cycle matching passenger economy
  const grossRevenueRp = Math.round(
    loadedTons * Math.max(10, distanceKm) * effectiveRatePerTonKm * financialCycleDays
  );
  // Modest wagon maintenance/handling OPEX per km (lower than passenger cabin hospitality OPEX)
  const wagonOpexRp = Math.round(
    train.carriageSpecIds.length * 1_150 * Math.max(10, distanceKm) * financialCycleDays
  );

  return {
    commodityId,
    capacityTons,
    loadedTons,
    loadFactorRatio: Number(loadFactorRatio.toFixed(3)),
    effectiveRatePerTonKm,
    benchmarkRatePerTonKm: benchmarkRate,
    grossRevenueRp,
    wagonOpexRp,
    matchedContractId: matchedContract?.id ?? null,
    contractBonusPct,
    originTerminalLevel: origTerm.level,
    destTerminalLevel: destTerm.level,
  };
}
