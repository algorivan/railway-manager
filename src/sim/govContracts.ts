import { getInfrastructureProjectCost, isExpansionUnlocked } from './researchTree';
import type {
  GameState,
  GovContractSchemeId,
  GovCoopContract,
  GovCoopState,
  Route,
  Trainset,
} from './types';

export const GOV_BREACH_COOLDOWN_DAYS = 7;
/** MoU gagal: seluruh dana patungan kembali ditambah denda 10%, sama untuk kedua skema */
export const GOV_BREACH_REPAY_PCT = 110;

/**
 * 14 Authentic Indonesian Ministry & Regional Government Corridor Co-Funding MoUs.
 * Base parameters correspond to Scheme A ('high_cofund_strict'); Scheme B ('flexible_ops')
 * derives lighter co-funding + looser SLA + gentler reputation penalty cleanly via `computeGovSchemeTerms`.
 */
export const INITIAL_GOV_COOP_CONTRACTS: readonly GovCoopContract[] = [
  {
    id: 'GOV_JABAR_GARUT',
    agency: 'pemprov_jabar',
    agencyName: 'Pemprov Jawa Barat',
    agencyBadge: 'PEMPROV JABAR',
    title: 'MoU Reaktivasi Wisata & Komuter Garut',
    corridorAnchorSegIds: ['SEG_BD_GRT'],
    corridorSegmentIds: [],
    fromId: 'BD',
    toId: 'GRT',
    requiredStopStationIds: ['BD', 'GRT'],
    coFundPct: 65,
    coFundAmountRp: 0,
    playerPaidUnlockRp: 0,
    tacDiscountPct: 60,
    upkeepSubsidyPct: 60,
    demandBoostPct: 25,
    maxEconomyFare: 55_000,
    minOtpPercent: 82,
    minTripsPerDay: 2,
    targetTrips: 12,
    completedTrips: 0,
    activationGraceDays: 4,
    contractDurationDays: 18,
    subsidyPerTrip: 180_000_000,
    completionBonus: 2_800_000_000,
    rewardRep: 6,
    rewardRp: 30,
    clawbackPct: GOV_BREACH_REPAY_PCT,
    breachRepPenalty: 9,
    status: 'available',
  },
  {
    id: 'GOV_KEMENHUB_CN',
    agency: 'kemenhub',
    agencyName: 'Kemenhub (DJKA)',
    agencyBadge: 'KEMENHUB DJKA',
    title: 'Penugasan Koridor Strategis Pantura Barat',
    corridorAnchorSegIds: ['SEG_CKP_TJS'],
    corridorSegmentIds: [],
    fromId: 'CKP',
    toId: 'CN',
    requiredStopStationIds: ['JTB', 'CN'],
    coFundPct: 55,
    coFundAmountRp: 0,
    playerPaidUnlockRp: 0,
    tacDiscountPct: 45,
    upkeepSubsidyPct: 45,
    demandBoostPct: 15,
    maxEconomyFare: 135_000,
    minOtpPercent: 84,
    minTripsPerDay: 2,
    targetTrips: 14,
    completedTrips: 0,
    activationGraceDays: 4,
    contractDurationDays: 18,
    subsidyPerTrip: 210_000_000,
    completionBonus: 3_200_000_000,
    rewardRep: 5,
    rewardRp: 35,
    clawbackPct: GOV_BREACH_REPAY_PCT,
    breachRepPenalty: 9,
    status: 'available',
  },
  {
    id: 'GOV_JABAR_PRIANGAN',
    agency: 'pemprov_jabar',
    agencyName: 'Pemprov Jawa Barat',
    agencyBadge: 'PEMPROV JABAR',
    title: 'MoU Lintas Priangan Selatan (Nagreg–Cipeundeuy)',
    corridorAnchorSegIds: ['SEG_CCL_NG'],
    corridorSegmentIds: [],
    fromId: 'KAC',
    toId: 'CPD',
    requiredStopStationIds: ['CCL', 'CPD'],
    coFundPct: 60,
    coFundAmountRp: 0,
    playerPaidUnlockRp: 0,
    tacDiscountPct: 55,
    upkeepSubsidyPct: 55,
    demandBoostPct: 18,
    maxEconomyFare: 65_000,
    minOtpPercent: 80,
    minTripsPerDay: 2,
    targetTrips: 12,
    completedTrips: 0,
    activationGraceDays: 4,
    contractDurationDays: 16,
    subsidyPerTrip: 165_000_000,
    completionBonus: 2_200_000_000,
    rewardRep: 5,
    rewardRp: 25,
    clawbackPct: GOV_BREACH_REPAY_PCT,
    breachRepPenalty: 8,
    status: 'available',
  },
  {
    id: 'GOV_JABAR_PANGRANGO',
    agency: 'pemprov_jabar',
    agencyName: 'Pemprov Jawa Barat',
    agencyBadge: 'PEMPROV JABAR',
    title: 'MoU Kereta Perintis Pangrango (Bogor–Sukabumi)',
    corridorAnchorSegIds: ['SEG_BOO_BOP'],
    corridorSegmentIds: [],
    fromId: 'BOO',
    toId: 'SI',
    requiredStopStationIds: ['BOO', 'SI'],
    coFundPct: 65,
    coFundAmountRp: 0,
    playerPaidUnlockRp: 0,
    tacDiscountPct: 60,
    upkeepSubsidyPct: 60,
    demandBoostPct: 22,
    maxEconomyFare: 55_000,
    minOtpPercent: 82,
    minTripsPerDay: 2,
    targetTrips: 12,
    completedTrips: 0,
    activationGraceDays: 4,
    contractDurationDays: 16,
    subsidyPerTrip: 170_000_000,
    completionBonus: 2_400_000_000,
    rewardRep: 5,
    rewardRp: 25,
    clawbackPct: GOV_BREACH_REPAY_PCT,
    breachRepPenalty: 8,
    status: 'available',
  },
  {
    id: 'GOV_BANTEN_MERAK',
    agency: 'pemprov_banten',
    agencyName: 'Pemprov Banten',
    agencyBadge: 'PEMPROV BANTEN',
    title: 'MoU Angkutan Lokal & Pelabuhan Merak',
    corridorAnchorSegIds: ['SEG_SG_CLG'],
    corridorSegmentIds: [],
    fromId: 'SG',
    toId: 'MER',
    requiredStopStationIds: ['CLG', 'MER'],
    coFundPct: 65,
    coFundAmountRp: 0,
    playerPaidUnlockRp: 0,
    tacDiscountPct: 60,
    upkeepSubsidyPct: 60,
    demandBoostPct: 20,
    maxEconomyFare: 35_000,
    minOtpPercent: 80,
    minTripsPerDay: 3,
    targetTrips: 12,
    completedTrips: 0,
    activationGraceDays: 4,
    contractDurationDays: 16,
    subsidyPerTrip: 140_000_000,
    completionBonus: 1_800_000_000,
    rewardRep: 4,
    rewardRp: 20,
    clawbackPct: GOV_BREACH_REPAY_PCT,
    breachRepPenalty: 8,
    status: 'available',
  },
  {
    id: 'GOV_BUMN_SOETTA',
    agency: 'kemenbumn',
    agencyName: 'Kemenhub & KemenBUMN',
    agencyBadge: 'KEMENHUB · BUMN',
    title: 'Kerja Sama KA Ekspres Bandara Soekarno-Hatta',
    corridorAnchorSegIds: ['SEG_BPR_BST'],
    corridorSegmentIds: [],
    fromId: 'BPR',
    toId: 'BST',
    requiredStopStationIds: ['BST'],
    requiredExpansion: 'commuter_electrification',
    coFundPct: 50,
    coFundAmountRp: 0,
    playerPaidUnlockRp: 0,
    tacDiscountPct: 50,
    upkeepSubsidyPct: 50,
    demandBoostPct: 25,
    maxEconomyFare: 120_000,
    minOtpPercent: 90,
    minTripsPerDay: 3,
    requireExecutiveOrHigher: true,
    targetTrips: 16,
    completedTrips: 0,
    activationGraceDays: 4,
    contractDurationDays: 16,
    subsidyPerTrip: 195_000_000,
    completionBonus: 3_000_000_000,
    rewardRep: 7,
    rewardRp: 40,
    clawbackPct: GOV_BREACH_REPAY_PCT,
    breachRepPenalty: 10,
    status: 'available',
  },
  {
    id: 'GOV_JATENG_PANTURA',
    agency: 'pemprov_jateng',
    agencyName: 'Pemprov Jawa Tengah',
    agencyBadge: 'PEMPROV JATENG',
    title: 'MoU Koridor Pantura Tengah (Tegal–Semarang)',
    corridorAnchorSegIds: ['SEG_TG_LR'],
    corridorSegmentIds: [],
    fromId: 'TG',
    toId: 'SMC',
    requiredStopStationIds: ['PK', 'SMC'],
    coFundPct: 50,
    coFundAmountRp: 0,
    playerPaidUnlockRp: 0,
    tacDiscountPct: 45,
    upkeepSubsidyPct: 45,
    demandBoostPct: 18,
    maxEconomyFare: 115_000,
    minOtpPercent: 83,
    minTripsPerDay: 2,
    targetTrips: 14,
    completedTrips: 0,
    activationGraceDays: 4,
    contractDurationDays: 20,
    subsidyPerTrip: 225_000_000,
    completionBonus: 3_500_000_000,
    rewardRep: 6,
    rewardRp: 35,
    clawbackPct: GOV_BREACH_REPAY_PCT,
    breachRepPenalty: 9,
    status: 'available',
  },
  {
    id: 'GOV_JATENG_DEMAK',
    agency: 'pemprov_jateng',
    agencyName: 'Pemprov Jawa Tengah',
    agencyBadge: 'PEMPROV JATENG',
    title: 'MoU Reaktivasi Heritage Semarang–Demak',
    corridorAnchorSegIds: ['SEG_SMT_DMK'],
    corridorSegmentIds: [],
    fromId: 'SMT',
    toId: 'DMK',
    requiredStopStationIds: ['SMT', 'DMK'],
    coFundPct: 70,
    coFundAmountRp: 0,
    playerPaidUnlockRp: 0,
    tacDiscountPct: 70,
    upkeepSubsidyPct: 70,
    demandBoostPct: 30,
    maxEconomyFare: 35_000,
    minOtpPercent: 82,
    minTripsPerDay: 3,
    targetTrips: 16,
    completedTrips: 0,
    activationGraceDays: 4,
    contractDurationDays: 18,
    subsidyPerTrip: 160_000_000,
    completionBonus: 2_600_000_000,
    rewardRep: 6,
    rewardRp: 30,
    clawbackPct: GOV_BREACH_REPAY_PCT,
    breachRepPenalty: 9,
    status: 'available',
  },
  {
    id: 'GOV_CILACAP_PORT',
    agency: 'pemkab_cilacap',
    agencyName: 'Pemkab Cilacap & DJKA',
    agencyBadge: 'PEMKAB CILACAP',
    title: 'MoU Akses Pelabuhan & Kilang Cilacap',
    corridorAnchorSegIds: ['SEG_MA_KH'],
    corridorSegmentIds: [],
    fromId: 'MA',
    toId: 'CLP',
    requiredStopStationIds: ['MA', 'CLP'],
    coFundPct: 60,
    coFundAmountRp: 0,
    playerPaidUnlockRp: 0,
    tacDiscountPct: 55,
    upkeepSubsidyPct: 55,
    demandBoostPct: 20,
    maxEconomyFare: 40_000,
    minOtpPercent: 82,
    minTripsPerDay: 2,
    targetTrips: 12,
    completedTrips: 0,
    activationGraceDays: 4,
    contractDurationDays: 16,
    subsidyPerTrip: 145_000_000,
    completionBonus: 1_900_000_000,
    rewardRep: 4,
    rewardRp: 22,
    clawbackPct: GOV_BREACH_REPAY_PCT,
    breachRepPenalty: 8,
    status: 'available',
  },
  {
    id: 'GOV_DIY_BUDAYA',
    agency: 'kemenparekraf',
    agencyName: 'Kemenparekraf & Pemda DIY',
    agencyBadge: 'KEMENPAREKRAF · DIY',
    title: 'MoU Koridor Wisata Budaya Yogyakarta',
    corridorAnchorSegIds: ['SEG_KYA_KMN'],
    corridorSegmentIds: [],
    fromId: 'KYA',
    toId: 'YK',
    requiredStopStationIds: ['KTA', 'YK'],
    coFundPct: 55,
    coFundAmountRp: 0,
    playerPaidUnlockRp: 0,
    tacDiscountPct: 40,
    upkeepSubsidyPct: 50,
    demandBoostPct: 25,
    maxEconomyFare: 145_000,
    minOtpPercent: 85,
    minTripsPerDay: 2,
    requireDiningCar: true,
    targetTrips: 14,
    completedTrips: 0,
    activationGraceDays: 4,
    contractDurationDays: 20,
    subsidyPerTrip: 240_000_000,
    completionBonus: 3_800_000_000,
    rewardRep: 7,
    rewardRp: 40,
    clawbackPct: GOV_BREACH_REPAY_PCT,
    breachRepPenalty: 10,
    status: 'available',
  },
  {
    id: 'GOV_JATIM_DHOHO',
    agency: 'pemprov_jatim',
    agencyName: 'Pemprov Jawa Timur',
    agencyBadge: 'PEMPROV JATIM',
    title: 'MoU Lingkar Dhoho–Penataran (Kediri–Blitar–Malang)',
    corridorAnchorSegIds: ['SEG_KD_NDL', 'SEG_BL_GRM'],
    corridorSegmentIds: [],
    fromId: 'KD',
    toId: 'ML',
    requiredStopStationIds: ['BL'],
    coFundPct: 60,
    coFundAmountRp: 0,
    playerPaidUnlockRp: 0,
    tacDiscountPct: 55,
    upkeepSubsidyPct: 55,
    demandBoostPct: 22,
    maxEconomyFare: 65_000,
    minOtpPercent: 82,
    minTripsPerDay: 2,
    targetTrips: 14,
    completedTrips: 0,
    activationGraceDays: 4,
    contractDurationDays: 20,
    subsidyPerTrip: 215_000_000,
    completionBonus: 3_200_000_000,
    rewardRep: 6,
    rewardRp: 35,
    clawbackPct: GOV_BREACH_REPAY_PCT,
    breachRepPenalty: 9,
    status: 'available',
  },
  {
    id: 'GOV_JATIM_TAPALKUDA',
    agency: 'pemkab_banyuwangi',
    agencyName: 'Pemprov Jatim & Banyuwangi',
    agencyBadge: 'JATIM · BANYUWANGI',
    title: 'MoU Wisata Tapal Kuda & Pelabuhan Ketapang',
    corridorAnchorSegIds: ['SEG_JR_AJ'],
    corridorSegmentIds: [],
    fromId: 'JR',
    toId: 'BWI',
    requiredStopStationIds: ['JR', 'BWI'],
    coFundPct: 65,
    coFundAmountRp: 0,
    playerPaidUnlockRp: 0,
    tacDiscountPct: 60,
    upkeepSubsidyPct: 60,
    demandBoostPct: 28,
    maxEconomyFare: 95_000,
    minOtpPercent: 80,
    minTripsPerDay: 2,
    targetTrips: 12,
    completedTrips: 0,
    activationGraceDays: 4,
    contractDurationDays: 20,
    subsidyPerTrip: 230_000_000,
    completionBonus: 3_600_000_000,
    rewardRep: 7,
    rewardRp: 40,
    clawbackPct: GOV_BREACH_REPAY_PCT,
    breachRepPenalty: 9,
    status: 'available',
  },
  {
    id: 'GOV_KRL_BOGOR',
    agency: 'kemenhub',
    agencyName: 'Kemenhub DJKA & Pemprov DKI',
    agencyBadge: 'KRL · KEMENHUB',
    title: 'MoU KRL Commuter Line Bogor–Jakarta Kota',
    corridorAnchorSegIds: ['SEG_MRI_TEB'],
    corridorSegmentIds: [],
    fromId: 'JAKK',
    toId: 'BOO',
    requiredStopStationIds: ['MRI', 'DP', 'BOO'],
    requiredExpansion: 'commuter_electrification',
    coFundPct: 60,
    coFundAmountRp: 0,
    playerPaidUnlockRp: 0,
    tacDiscountPct: 55,
    upkeepSubsidyPct: 55,
    demandBoostPct: 25,
    maxEconomyFare: 8_000,
    minOtpPercent: 85,
    minTripsPerDay: 8,
    targetTrips: 24,
    completedTrips: 0,
    activationGraceDays: 4,
    contractDurationDays: 16,
    subsidyPerTrip: 120_000_000,
    completionBonus: 3_400_000_000,
    rewardRep: 7,
    rewardRp: 40,
    clawbackPct: GOV_BREACH_REPAY_PCT,
    breachRepPenalty: 9,
    status: 'available',
  },
  {
    id: 'GOV_KRL_JOGLO',
    agency: 'pemda_diy',
    agencyName: 'Pemda DIY & Pemprov Jateng',
    agencyBadge: 'KRL · JOGLO',
    title: 'MoU KRL Commuter Yogyakarta–Solo Balapan',
    corridorAnchorSegIds: ['SEG_YK_LPN'],
    corridorSegmentIds: [],
    fromId: 'YK',
    toId: 'SLO',
    requiredStopStationIds: ['YK', 'KT', 'SLO'],
    requiredExpansion: 'commuter_electrification',
    coFundPct: 60,
    coFundAmountRp: 0,
    playerPaidUnlockRp: 0,
    tacDiscountPct: 55,
    upkeepSubsidyPct: 55,
    demandBoostPct: 24,
    maxEconomyFare: 8_000,
    minOtpPercent: 86,
    minTripsPerDay: 6,
    targetTrips: 20,
    completedTrips: 0,
    activationGraceDays: 4,
    contractDurationDays: 16,
    subsidyPerTrip: 115_000_000,
    completionBonus: 3_200_000_000,
    rewardRep: 7,
    rewardRp: 38,
    clawbackPct: GOV_BREACH_REPAY_PCT,
    breachRepPenalty: 9,
    status: 'available',
  },
] as const;

export function createInitialGovCoopState(): GovCoopState {
  const contracts: Record<string, GovCoopContract> = {};
  for (const def of INITIAL_GOV_COOP_CONTRACTS) {
    contracts[def.id] = {
      ...def,
      corridorAnchorSegIds: [...def.corridorAnchorSegIds],
      corridorSegmentIds: [...def.corridorSegmentIds],
      requiredStopStationIds: [...def.requiredStopStationIds],
    };
  }
  return {
    contracts,
    letters: {},
    letterSeq: 0,
    breachCooldownUntilDay: 0,
    totalCoFundedCapexRp: 0,
    totalClawbackPaidRp: 0,
  };
}

export function ensureGovCoopState(state: Pick<GameState, 'govCoop'>): GovCoopState {
  const base = createInitialGovCoopState();
  const prev = state.govCoop;
  if (!prev) return base;
  const contracts: Record<string, GovCoopContract> = {};
  for (const def of INITIAL_GOV_COOP_CONTRACTS) {
    const existing = prev.contracts?.[def.id];
    contracts[def.id] = existing
      ? {
          ...base.contracts[def.id],
          ...existing,
          corridorAnchorSegIds: existing.corridorAnchorSegIds?.length
            ? [...existing.corridorAnchorSegIds]
            : [...def.corridorAnchorSegIds],
          corridorSegmentIds: existing.corridorSegmentIds ? [...existing.corridorSegmentIds] : [],
          requiredStopStationIds: existing.requiredStopStationIds?.length
            ? [...existing.requiredStopStationIds]
            : [...def.requiredStopStationIds],
        }
      : base.contracts[def.id];
  }
  const letters: GovCoopState['letters'] = {};
  for (const [id, letter] of Object.entries(prev.letters ?? {})) letters[id] = { ...letter };
  return {
    contracts,
    letters,
    letterSeq: prev.letterSeq ?? 0,
    ...(prev.contractsPaused ? { contractsPaused: true } : {}),
    breachCooldownUntilDay: prev.breachCooldownUntilDay ?? 0,
    totalCoFundedCapexRp: prev.totalCoFundedCapexRp ?? 0,
    totalClawbackPaidRp: prev.totalClawbackPaidRp ?? 0,
  };
}

export interface GovSchemeQuote {
  schemeId: GovContractSchemeId;
  schemeLabel: string;
  fullCorridorCostRp: number;
  coFundPct: number;
  coFundAmountRp: number;
  playerPaidUnlockRp: number;
  tacDiscountPct: number;
  upkeepSubsidyPct: number;
  demandBoostPct: number;
  maxEconomyFare: number;
  minOtpPercent: number;
  minTripsPerDay: number;
  targetTrips: number;
  activationGraceDays: number;
  contractDurationDays: number;
  subsidyPerTrip: number;
  completionBonus: number;
  clawbackPct: number;
  clawbackAmountRp: number;
  breachRepPenalty: number;
}

/**
 * Computes exact terms for Scheme A ('high_cofund_strict') vs Scheme B ('flexible_ops').
 */
export function computeGovSchemeTerms(
  contract: GovCoopContract,
  fullCorridorCostRp: number,
  schemeId: GovContractSchemeId
): GovSchemeQuote {
  const isStrict = schemeId === 'high_cofund_strict';
  const coFundPct = isStrict ? contract.coFundPct : Math.max(25, contract.coFundPct - 25);
  const coFundAmountRp = Math.round((fullCorridorCostRp * coFundPct) / 100);
  const playerPaidUnlockRp = Math.max(0, fullCorridorCostRp - coFundAmountRp);
  const tacDiscountPct = isStrict ? contract.tacDiscountPct : Math.round(contract.tacDiscountPct * 0.6);
  const upkeepSubsidyPct = isStrict ? contract.upkeepSubsidyPct : Math.round(contract.upkeepSubsidyPct * 0.6);
  const demandBoostPct = isStrict ? contract.demandBoostPct : Math.round(contract.demandBoostPct * 0.55);
  const maxEconomyFare = isStrict
    ? contract.maxEconomyFare
    : Math.round((contract.maxEconomyFare * 1.2) / 5_000) * 5_000;
  const minOtpPercent = isStrict ? contract.minOtpPercent : Math.max(75, contract.minOtpPercent - 4);
  const minTripsPerDay = isStrict ? contract.minTripsPerDay : Math.max(1, contract.minTripsPerDay - 1);
  const targetTrips = isStrict ? contract.targetTrips : Math.max(6, Math.round(contract.targetTrips * 0.75));
  const activationGraceDays = isStrict ? contract.activationGraceDays : contract.activationGraceDays + 2;
  const contractDurationDays = isStrict ? contract.contractDurationDays : contract.contractDurationDays + 4;
  const subsidyPerTrip = isStrict ? contract.subsidyPerTrip : Math.round(contract.subsidyPerTrip * 0.75);
  const completionBonus = isStrict ? contract.completionBonus : Math.round(contract.completionBonus * 0.7);
  // Dibaca dari konstanta, bukan dari kontrak: simpanan lama masih membawa angka 55%
  const clawbackPct = GOV_BREACH_REPAY_PCT;
  const clawbackAmountRp = Math.round((coFundAmountRp * clawbackPct) / 100);
  const breachRepPenalty = isStrict ? contract.breachRepPenalty : Math.max(4, Math.round(contract.breachRepPenalty * 0.45));

  return {
    schemeId,
    schemeLabel: isStrict ? 'Modal Besar · SLA Ketat' : 'Kemitraan Fleksibel',
    fullCorridorCostRp,
    coFundPct,
    coFundAmountRp,
    playerPaidUnlockRp,
    tacDiscountPct,
    upkeepSubsidyPct,
    demandBoostPct,
    maxEconomyFare,
    minOtpPercent,
    minTripsPerDay,
    targetTrips,
    activationGraceDays,
    contractDurationDays,
    subsidyPerTrip,
    completionBonus,
    clawbackPct,
    clawbackAmountRp,
    breachRepPenalty,
  };
}

/**
 * Resolves all segment IDs & station IDs belonging to a GovCoopContract using the corridor bundle lookup.
 */
export function resolveGovContractGeometry(
  state: GameState,
  contract: GovCoopContract,
  getBundle: (st: GameState, segId: string) => { segmentIds: string[]; stationIds: string[]; totalUnlockCost: number } | null
): {
  segmentIds: string[];
  stationIds: string[];
  lockedSegmentIds: string[];
  fullCorridorCostRp: number;
  isAlreadyOpen: boolean;
  isConnected: boolean;
} {
  const segSet = new Set<string>();
  const stSet = new Set<string>();
  let fullCost = 0;

  for (const anchorId of contract.corridorAnchorSegIds) {
    const bundle = getBundle(state, anchorId);
    if (bundle) {
      for (const sid of bundle.segmentIds) segSet.add(sid);
      for (const stId of bundle.stationIds) stSet.add(stId);
      fullCost += bundle.totalUnlockCost;
    } else {
      const seg = state.segments[anchorId];
      if (seg) {
        segSet.add(seg.id);
        stSet.add(seg.fromId);
        stSet.add(seg.toId);
        fullCost += getInfrastructureProjectCost(state, 'corridor', seg.unlockCost * 10);
      }
    }
  }
  const segmentIds = Array.from(segSet);
  const stationIds = Array.from(stSet);
  const lockedSegmentIds = segmentIds.filter((sid) => !state.segments[sid]?.unlocked);
  const isAlreadyOpen = segmentIds.length > 0 && lockedSegmentIds.length === 0;
  const isConnected = stationIds.some((stId) => Boolean(state.stations[stId]?.unlocked));

  return {
    segmentIds,
    stationIds,
    lockedSegmentIds,
    fullCorridorCostRp: fullCost,
    isAlreadyOpen,
    isConnected,
  };
}

export function evaluateGovContractEligibility(
  state: GameState,
  contract: GovCoopContract,
  schemeId: GovContractSchemeId,
  getBundle: (st: GameState, segId: string) => { segmentIds: string[]; stationIds: string[]; totalUnlockCost: number } | null
): {
  canSign: boolean;
  reason?: string;
  geometry: ReturnType<typeof resolveGovContractGeometry>;
  quote: GovSchemeQuote;
} {
  const gov = ensureGovCoopState(state);
  const currentDay = Math.floor(state.simTimeSec / 86_400) + 1;
  const geometry = resolveGovContractGeometry(state, contract, getBundle);
  const quote = computeGovSchemeTerms(contract, geometry.fullCorridorCostRp, schemeId);

  if (contract.status === 'active') {
    return { canSign: false, reason: 'MoU sedang berjalan', geometry, quote };
  }
  if (contract.status === 'completed') {
    return { canSign: false, reason: 'MoU sudah tuntas', geometry, quote };
  }
  if (geometry.isAlreadyOpen) {
    return { canSign: false, reason: 'Koridor sudah terbuka penuh', geometry, quote };
  }
  if (currentDay < gov.breachCooldownUntilDay) {
    return {
      canSign: false,
      reason: `Beku wanprestasi s/d Hari ${gov.breachCooldownUntilDay}`,
      geometry,
      quote,
    };
  }
  if (contract.requiredExpansion && !isExpansionUnlocked(state, contract.requiredExpansion)) {
    return { canSign: false, reason: 'Butuh Ekspansi R&D terkait', geometry, quote };
  }
  if (!geometry.isConnected) {
    return { canSign: false, reason: 'Belum terhubung stasiun aktif', geometry, quote };
  }
  const letter = gov.letters[contract.id];
  if (!letter || letter.status !== 'open' || currentDay > letter.expiresAtDay) {
    return { canSign: false, reason: 'Belum ada surat penawaran yang berlaku', geometry, quote };
  }
  if (state.cash < quote.playerPaidUnlockRp) {
    return { canSign: false, reason: 'Kas kurang untuk porsi patungan', geometry, quote };
  }
  return { canSign: true, geometry, quote };
}

/** Returns TAC discount ratio (0..0.7) for a segment covered by an active Gov MoU */
export function getGovSegmentTacDiscountRatio(
  state: Pick<GameState, 'govCoop'>,
  segmentId: string
): number {
  const gov = state.govCoop;
  if (!gov) return 0;
  let bestPct = 0;
  for (const c of Object.values(gov.contracts)) {
    if (c.status !== 'active') continue;
    if (
      c.corridorSegmentIds.includes(segmentId) ||
      c.corridorAnchorSegIds.includes(segmentId)
    ) {
      bestPct = Math.max(bestPct, c.tacDiscountPct);
    }
  }
  return Math.min(0.75, bestPct / 100);
}

/** Returns regional promotional demand boost multiplier (1.0 .. 1.35) for a route/segment under an active Gov MoU */
export function getGovCorridorDemandMultiplier(
  state: Pick<GameState, 'govCoop'>,
  route: Route,
  segmentId?: string
): number {
  const gov = state.govCoop;
  if (!gov) return 1.0;
  let bestBoostPct = 0;
  for (const c of Object.values(gov.contracts)) {
    if (c.status !== 'active') continue;
    const touchesSeg =
      (segmentId && (c.corridorSegmentIds.includes(segmentId) || c.corridorAnchorSegIds.includes(segmentId))) ||
      route.segmentIds.some((sid) => c.corridorSegmentIds.includes(sid) || c.corridorAnchorSegIds.includes(sid));
    if (touchesSeg) {
      bestBoostPct = Math.max(bestBoostPct, c.demandBoostPct);
    }
  }
  return Number((1 + bestBoostPct / 100).toFixed(3));
}

/** Returns upkeep subsidy ratio (0..0.7) for a station or track segment covered by an active Gov MoU */
export function getGovInfraUpkeepSubsidyRatio(
  state: Pick<GameState, 'govCoop' | 'segments'>,
  target: { stationId?: string; segmentId?: string }
): number {
  const gov = state.govCoop;
  if (!gov) return 0;
  let bestPct = 0;
  for (const c of Object.values(gov.contracts)) {
    if (c.status !== 'active') continue;
    if (target.segmentId) {
      if (
        c.corridorSegmentIds.includes(target.segmentId) ||
        c.corridorAnchorSegIds.includes(target.segmentId)
      ) {
        bestPct = Math.max(bestPct, c.upkeepSubsidyPct);
      }
    } else if (target.stationId) {
      const matchSt =
        c.fromId === target.stationId ||
        c.toId === target.stationId ||
        c.requiredStopStationIds.includes(target.stationId) ||
        c.corridorSegmentIds.some((sid) => {
          const seg = state.segments[sid];
          return seg && (seg.fromId === target.stationId || seg.toId === target.stationId);
        });
      if (matchSt) {
        bestPct = Math.max(bestPct, c.upkeepSubsidyPct);
      }
    }
  }
  return Math.min(0.75, bestPct / 100);
}

/** Checks whether a route fulfills a Gov MoU's trayek, required stops, fare, & schedule SLA */
export function doesRouteServeGovContract(
  route: Route,
  contract: GovCoopContract
): {
  matchesCorridor: boolean;
  stopsMet: boolean;
  fareMet: boolean;
  freqMet: boolean;
  allRouteReqsMet: boolean;
} {
  const hasFrom = route.stationIds.includes(contract.fromId);
  const hasTo = route.stationIds.includes(contract.toId);
  const touchesSeg = route.segmentIds.some(
    (sid) => contract.corridorSegmentIds.includes(sid) || contract.corridorAnchorSegIds.includes(sid)
  );
  const matchesCorridor = (hasFrom && hasTo) || (touchesSeg && (hasFrom || hasTo));

  const stops = new Set(
    route.stopStationIds && route.stopStationIds.length >= 2 ? route.stopStationIds : route.stationIds
  );
  const stopsMet = contract.requiredStopStationIds.every((sid) => stops.has(sid));
  const fareMet = route.fares.economy <= contract.maxEconomyFare;
  const freqMet = (route.schedule?.tripsPerDay ?? 1) >= contract.minTripsPerDay;

  return {
    matchesCorridor,
    stopsMet,
    fareMet,
    freqMet,
    allRouteReqsMet: matchesCorridor && stopsMet && fareMet && freqMet,
  };
}

/** Checks whether a trainset's consist meets a Gov MoU's optional service standard */
export function doesTrainMeetGovConsist(
  _train: Pick<Trainset, 'carriageSpecIds'>,
  contract: GovCoopContract,
  metrics: { executiveSeats: number; luxurySeats: number; hasDining: boolean }
): boolean {
  if (contract.requireExecutiveOrHigher && metrics.executiveSeats + metrics.luxurySeats <= 0) {
    return false;
  }
  if (contract.requireDiningCar && !metrics.hasDining) {
    return false;
  }
  return true;
}

/** Finds any Gov MoU whose corridor includes the given segmentId (for CorridorUnlockDrawer CTA) */
export function findGovContractForSegment(
  state: Pick<GameState, 'govCoop'>,
  segmentId: string,
  bundleSegmentIds?: string[]
): GovCoopContract | null {
  const gov = ensureGovCoopState(state);
  const segSet = new Set<string>([segmentId, ...(bundleSegmentIds ?? [])]);
  for (const c of Object.values(gov.contracts)) {
    if (
      c.corridorAnchorSegIds.some((id) => segSet.has(id)) ||
      c.corridorSegmentIds.some((id) => segSet.has(id))
    ) {
      return c;
    }
  }
  return null;
}
