import {
  BALAI_YASA_CATALOG,
  NO_DEPOT_STATION_IDS,
  getStationMainlineMapping,
  stationHasMapDepot,
} from '../sim/facilities';
import { getStationNonBoardingTracks, getStationStablingTracks } from '../sim/stationTrackRoles';
import { getActiveMapOverrides, type CustomEmplasemenSignalSpec } from '../sim/mapOverrides';
import type { Station, TrainServiceCategory } from '../sim/types';

export type EmplasemenVerificationStatus = 'reference' | 'schematic';

export type EmplasemenTrackRole =
  | 'mainline'
  | 'passing_loop'
  | 'dead_end'
  | 'depot_siding'
  | 'balai_yasa_siding'
  | 'freight_siding'
  /** Numbered station track where idle trainsets are parked: counts towards the station total, has no platform */
  | 'stabling_siding';

export interface StationTrackSpec {
  /** Logical 1-based passenger track number (omitted for depot_siding, balai_yasa_siding, freight_siding & non-passenger stubs) */
  trackNo?: number;
  /** Display label ('I', 'II', ... for passenger tracks; 'D1'..'D4' for depot; 'BY1'..'BY3' for Balai Yasa; 'K1'..'K3' for Terminal Barang) */
  label: string;
  role: EmplasemenTrackRole;
  /**
   * Lateral slot position around station axis 0:
   * - Double-track straight mainlines ALWAYS sit at exact -0.5 and +0.5 (continuous, never split!)
   * - Single-track straight mainline ALWAYS sits at exact 0.0
   * - Side passing loops & depot/Balai Yasa/freight/stub sidings branch outside the mainlines
   */
  slotIndex: number;
  /** 'both' = rejoins mainline at left & right throats; 'left' | 'right' = dead-end stub/terminus track connected at one end */
  connectsAt: 'both' | 'left' | 'right';
  /** Slot index of the parent track this turnout branches from */
  parentSlotIndex?: number;
  /** Optional relative length factor (default 1.0 of platformHalfLen) */
  lengthFactor?: number;
  /** Optional smooth throat convergence slot on the left (-along) end for splaying DDT mainlines (e.g. KRL center island platform split or Bekasi DDT transition!) */
  throatLeftSlotIndex?: number;
  /** Optional smooth throat convergence slot on the right (+along) end for splaying DDT mainlines */
  throatRightSlotIndex?: number;
  /** Whether a mainline's smooth throat splay starts at platformHalfLen (default) or innerThroatHalfLen (when child wesels attach at innerThroat) */
  splayFromInnerThroat?: boolean;
  /** Optional Track Editor per-track allowed service categories */
  allowedServices?: TrainServiceCategory[];
}

export interface StationPlatformSpec {
  id: string;
  kind: 'island' | 'side';
  /** Lateral slot position of platform center (adjustable in Track Editor) */
  slotCenter: number;
  /** Platform width as a multiplier of base track pitch (adjustable in Track Editor) */
  widthFactor: number;
  /** Optional relative platform length factor against platformHalfLen (0.35..1.25, default 0.90) */
  lengthFactor?: number;
  /** Optional longitudinal shift along station axis (-0.50..+0.50 of platformHalfLen, default 0) */
  alongOffset?: number;
  /** Passenger track numbers served by this platform (NEVER includes depot_siding, balai_yasa_siding, or freight_siding!) */
  servesTracks: number[];
}

export interface StationWeselSpec {
  id: string;
  end: 'left' | 'right';
  kind:
    | 'turnout'
    | 'scissor_upper'
    | 'scissor_lower'
    | 'depot_lead'
    | 'balai_yasa_lead'
    | 'freight_lead';
  fromSlot: number;
  toSlot: number;
  /** Optional longitudinal start coordinate normalized to outerThroatHalfLen (-1.05..+1.05) */
  fromAlongRatio?: number;
  /** Optional longitudinal end coordinate normalized to outerThroatHalfLen (-1.05..+1.05) */
  toAlongRatio?: number;
  targetTrackNo?: number;
  targetLabel?: string;
}

export interface IntegratedDepotSpec {
  label: string;
  connectEnd: 'left' | 'right' | 'both';
  sidingLabels: string[];
  side: 'top' | 'bottom';
  /** Has covered workshop shed on first siding */
  hasShed: boolean;
}

export interface IntegratedBalaiYasaSpec {
  balaiYasaId: string;
  code: string;
  label: string;
  connectEnd: 'left' | 'right';
  sidingLabels: string[];
  side: 'top' | 'bottom';
}

export interface IntegratedFreightSpec {
  level: 1 | 2 | 3;
  label: string;
  connectEnd: 'left' | 'right' | 'both';
  sidingLabels: string[];
  side: 'top' | 'bottom';
}

export interface UpperDeckSpec {
  label: string;
  /** Segment IDs served by the elevated upper deck (e.g. Manggarai Jakarta-Bogor viaduct!) */
  segmentIds: string[];
  /** Optional explicit corridor orientation override in degrees (-90..+90) */
  angleDegOverride?: number;
  /** Dedicated descending wesel ramp from Cikini/Gambir viaduct down to Ground Level for KA Jarak Jauh */
  gambirGroundRamp?: boolean;
  tracks: StationTrackSpec[];
  platforms: StationPlatformSpec[];
  wesels: StationWeselSpec[];
  customSignals?: CustomEmplasemenSignalSpec[];
}

export type StationLayoutVariantId =
  | 'double_island_2j'
  | 'double_side_2j'
  | 'double_small_island_4j'
  | 'double_small_side_4j'
  | 'double_small_oneside_4j'
  | 'ddt_small_4j'
  | 'bks_ckr_4j'
  | 'bks_ddt_hub_8j'
  | 'ckr_hub_8j'
  | 'jng_hub_6j'
  | 'thb_hub_6j'
  | 'du_hub_5j'
  | 'kpb_multilevel'
  | 'double_hub_4j'
  | 'double_hub_5j'
  | 'double_hub_6j'
  | 'double_hub_8j'
  | 'small_bilateral_4j'
  | 'small_oneside_multi_4j'
  | 'single_hub_4j'
  | 'single_hub_5j'
  | 'single_hub_7j'
  | 'jakarta_kota_terminus'
  | 'manggarai_multilevel'
  | 'malang_integrated_depot'
  | 'standalone_depot';

export interface StationLayoutConfig {
  id: string;
  stationId: string;
  variant: StationLayoutVariantId;
  /** 'reference' when aligned to verified map references; 'schematic' when unverified/generic */
  verification: EmplasemenVerificationStatus;
  isDoubleTrack: boolean;
  mainlineCount: 1 | 2;
  /** True for true dead-end head termini where NO tracks pass straight through (e.g. Jakarta Kota / Beos!) */
  isTerminus?: boolean;
  /** Which local end is the closed buffer-stop concourse head ('left' = -along dead-end, open throat on 'right') */
  terminusDeadEnd?: 'left' | 'right';
  /** Present whenever this station has a Depo integrated inside the same station complex! */
  integratedDepot?: IntegratedDepotSpec;
  /** Present whenever this station houses a Balai Yasa integrated inside the same station complex! */
  integratedBalaiYasa?: IntegratedBalaiYasaSpec;
  /** Present whenever this station has a built Freight Terminal (Lv 1–3) with traversable cargo sidings K1..K3! */
  integratedFreight?: IntegratedFreightSpec;
  /** Elevated upper deck configuration for multi-level hubs (e.g. Stasiun Manggarai Sentral!) */
  upperDeck?: UpperDeckSpec;
  /** Optional Track Editor corridor axis override in degrees (-90..+90) */
  angleDegOverride?: number;
  /** Optional Track Editor per-segment lateral throat anchor overrides */
  throatAcrossBySegId?: Record<string, number>;
  /** Optional Track Editor custom emplasemen signal heads */
  customSignals?: CustomEmplasemenSignalSpec[];
  tracks: StationTrackSpec[];
  platforms: StationPlatformSpec[];
  wesels: StationWeselSpec[];
}

interface StationLayoutOverride {
  variant?: StationLayoutVariantId;
  verification: EmplasemenVerificationStatus;
  doubleTrackPlatformStyle?: 'island' | 'side';
  integratedDepot?: IntegratedDepotSpec;
  integratedBalaiYasa?: IntegratedBalaiYasaSpec;
  includeDeadEndStub?: 'left' | 'right';
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV'];
export function toRomanNumeral(n: number): string {
  return ROMAN[n - 1] ?? String(n);
}

/**
 * Jabodetabek KRL Commuter Line small double-track stations (excluding Jatinegara–Bekasi 6-track DDT stations)
 * that physically consist of 2 straight main tracks with island or side platforms.
 */
export const JABODETABEK_KRL_2J_STATIONS: ReadonlySet<string> = new Set([
  // Jakarta Kota – Bogor KRL Line (elevated + suburban 2-track small stations)
  'JAY', 'MGB', 'SW', 'JUA', 'GDD', 'CKI',
  'TEB', 'CW', 'DRN', 'PSMB', 'PSM', 'TNT', 'LNA', 'UP', 'UI', 'POC', 'DPB', 'CTA', 'BJD', 'CLT',
  // Lingkar Timur (PSE - JNG), Matraman (MRI - JNG), Depo KRL Bukit Duri, Tanjung Priok & Lingkar Barat (JAKK - DU - THB - SUD)
  'AC', 'RJW', 'KMO', 'GST', 'KMT', 'POK', 'MTR', 'BKD', 'AK', 'KAT', 'SUD',
  // Lin Rangkasbitung (THB - RK)
  'PLM', 'KBY', 'PDJ', 'JMU', 'SDM', 'RU', 'SRP', 'CSK', 'CC', 'PRP', 'CJT', 'DAR', 'TEJ', 'TGS', 'CKY', 'CTR', 'MJ',
  // Lin Tangerang (DU - TNG)
  'GRG', 'PSG', 'TKO', 'BOI', 'RW', 'KDS', 'PI', 'TTI',
]);

/** Fast lookup of canonical Balai Yasa facilities by host stationId (all unified inside their host station complex!) */
export const BALAI_YASA_BY_STATION_ID: Readonly<Record<string, (typeof BALAI_YASA_CATALOG)[number]>> =
  Object.fromEntries(BALAI_YASA_CATALOG.map((by) => [by.stationId, by]));

/**
 * Per-station reusable layout registry.
 * - Stations present in the provided Jakarta & Solo Balapan references are marked `verification: 'reference'`.
 * - Every station with a Depo integrates its Depo sidings (`D1..D3/D4`) directly inside the station complex
 *   (Madiun, Solo Balapan, Semarang Tawang, Surabaya Gubeng, Surabaya Pasarturi, Banyuwangi Ketapang,
 *    Cikarang, Tanah Abang, Jatinegara, Bogor, Jakarta Kota, Blitar, Malang, Manggarai, etc.).
 * - Jakarta Kota (`JAKK`) is a true head terminus (`jakarta_kota_terminus`, closed buffer stops on NW concourse,
 *   open fan throat on SE end, zero pass-through tracks!).
 * - Jakarta Gambir (`GMR`) has NO Depo and NO Freight Terminal (trains stable at Depo JAKK / Depo JNG).
 * - Manggarai (`MRI`) configures its authentic 2-level elevated hub (Ground: 2 main + 2 left + 2 right; Upper:
 *   2 main + 1 side) WITH both Depo Manggarai AND Balai Yasa Manggarai unified on the SOUTH side!
 * - All 6 Balai Yasa host stations (`MRI, KAC, CNP, TG, YK, SGU`) unify their Balai Yasa workshop inside 1 complex!
 */
export const STATION_LAYOUT_OVERRIDES: Readonly<Record<string, StationLayoutOverride>> = {
  // Reference Jakarta & Jabodetabek stations
  JAKK: {
    variant: 'jakarta_kota_terminus',
    verification: 'reference',
    doubleTrackPlatformStyle: 'island',
    integratedDepot: {
      label: 'DEPO JAKK',
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2', 'D3', 'D4'],
      side: 'bottom',
      hasShed: true,
    },
  },
  KPB: { variant: 'kpb_multilevel', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  AC: { variant: 'double_island_2j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  TPK: { variant: 'double_hub_8j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  DU: { variant: 'du_hub_5j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  THB: {
    variant: 'thb_hub_6j',
    verification: 'reference',
    doubleTrackPlatformStyle: 'island',
    integratedDepot: {
      label: 'DEPO THB',
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2', 'D3'],
      side: 'top',
      hasShed: true,
    },
  },
  SUD: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  // Gambir: strictly 4 tracks (2 straight mainlines II & III + 2 side tracks I & IV), NO Depo!
  GMR: { variant: 'double_hub_4j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  // Pasar Senen: strictly 6 tracks (2 straight mainlines III & IV + 2 left I, II + 2 right V, VI), NO Depo!
  PSE: { variant: 'double_hub_6j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  MRI: {
    variant: 'manggarai_multilevel',
    verification: 'reference',
    doubleTrackPlatformStyle: 'island',
    // Both Depo Manggarai AND Balai Yasa Manggarai sit on the SOUTH side (`side: 'bottom'`) in 1 unified complex!
    integratedDepot: {
      label: 'DEPO MRI',
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2', 'D3'],
      side: 'bottom',
      hasShed: true,
    },
    integratedBalaiYasa: {
      balaiYasaId: 'BY_MRI',
      code: 'BY MRI',
      label: 'BALAI YASA MRI',
      connectEnd: 'right',
      sidingLabels: ['BY1', 'BY2', 'BY3'],
      side: 'bottom',
    },
  },
  TEB: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  // Jatinegara: 6 platformed tracks (I KAJJ empl., II-III KAJJ lurus PSE<->BKS, IV-V KRL lurus MTR<->BKS, VI KRL empl.)
  // + integrated Depo Jatinegara on the NORTHEAST (`side: 'top', connectEnd: 'right'`)!
  JNG: {
    variant: 'jng_hub_6j',
    verification: 'reference',
    doubleTrackPlatformStyle: 'island',
    integratedDepot: {
      label: 'DEPO JNG',
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2', 'D3', 'D4'],
      side: 'top',
      hasShed: true,
    },
  },
  // Matraman (between Manggarai and Jatinegara): 2-track KRL halt with center island platform
  MTR: { variant: 'double_island_2j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  // Depo KRL Bukit Duri (exclusive KRL Depot connected off Manggarai!)
  BKD: {
    variant: 'double_island_2j',
    verification: 'reference',
    doubleTrackPlatformStyle: 'island',
    integratedDepot: {
      label: 'DEPO KRL BKD',
      connectEnd: 'left',
      sidingLabels: ['D1', 'D2', 'D3', 'D4'],
      side: 'bottom',
      hasShed: true,
    },
  },
  // Jatinegara – Bekasi DDT 4-track small stations (North I–II KAJJ no-platform straight; South III–IV KRL split around 1 center island platform!)
  KLD: { variant: 'ddt_small_4j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  BUA: { variant: 'ddt_small_4j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  KLDB: { variant: 'ddt_small_4j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  CUK: { variant: 'ddt_small_4j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  KRJ: { variant: 'ddt_small_4j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  // Stasiun Bekasi: 8 tracks (I–IV North KAJJ with II–III LS straight; V–VI KRL Jatinegara; VII–VIII KRL Cikarang!)
  BKS: { variant: 'bks_ddt_hub_8j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  // Bekasi – Cikarang Double-Track 4-track small stations (2 island platforms x 2 tracks each; KRL diverts to side loop when overtaken by KAJJ!)
  BKST: { variant: 'bks_ckr_4j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  TB: { variant: 'bks_ckr_4j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  CIT: { variant: 'bks_ckr_4j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  MTM: { variant: 'bks_ckr_4j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  // Stasiun Cikarang: 8 tracks branching cleanly from double track (I–IV North KAJJ with II–III LS straight; V–VIII South KRL; NO KRL depot!)
  CKR: { variant: 'ckr_hub_8j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  BOO: {
    variant: 'double_hub_8j',
    verification: 'reference',
    doubleTrackPlatformStyle: 'island',
    integratedDepot: {
      label: 'DEPO BOO',
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2', 'D3', 'D4'],
      side: 'bottom',
      hasShed: true,
    },
  },
  PLM: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },

  // Major & Regional Integrated Station + Depo / Balai Yasa Complexes across Java
  SLO: {
    variant: 'double_hub_8j',
    verification: 'reference',
    doubleTrackPlatformStyle: 'island',
    integratedDepot: {
      label: 'DEPO SLO',
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2', 'D3', 'D4'],
      side: 'bottom',
      hasShed: true,
    },
  },
  MN: {
    verification: 'schematic',
    doubleTrackPlatformStyle: 'island',
    integratedDepot: {
      label: 'DEPO MN',
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2', 'D3'],
      side: 'bottom',
      hasShed: true,
    },
  },
  SMT: {
    variant: 'double_hub_8j',
    verification: 'schematic',
    doubleTrackPlatformStyle: 'island',
    integratedDepot: {
      label: 'DEPO SMT',
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2', 'D3', 'D4'],
      side: 'bottom',
      hasShed: true,
    },
  },
  SGU: {
    variant: 'double_hub_8j',
    verification: 'schematic',
    doubleTrackPlatformStyle: 'island',
    integratedDepot: {
      label: 'DEPO SGU',
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2', 'D3', 'D4'],
      side: 'bottom',
      hasShed: true,
    },
    integratedBalaiYasa: {
      balaiYasaId: 'BY_SGU',
      code: 'BY SGU',
      label: 'BALAI YASA SGU',
      connectEnd: 'left',
      sidingLabels: ['BY1', 'BY2', 'BY3'],
      side: 'top',
    },
  },
  SBI: {
    variant: 'double_hub_8j',
    verification: 'schematic',
    doubleTrackPlatformStyle: 'island',
    integratedDepot: {
      label: 'DEPO SBI',
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2', 'D3', 'D4'],
      side: 'bottom',
      hasShed: true,
    },
  },
  BWI: {
    verification: 'schematic',
    integratedDepot: {
      label: 'DEPO BWI',
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2', 'D3'],
      side: 'bottom',
      hasShed: true,
    },
  },
  BL: {
    verification: 'schematic',
    integratedDepot: {
      label: 'DEPO BL',
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2', 'D3'],
      side: 'bottom',
      hasShed: true,
    },
  },
  ML: {
    variant: 'malang_integrated_depot',
    verification: 'schematic',
    integratedDepot: {
      label: 'DEPO ML',
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2', 'D3'],
      side: 'bottom',
      hasShed: true,
    },
  },
  YK: {
    variant: 'double_hub_8j',
    verification: 'schematic',
    doubleTrackPlatformStyle: 'island',
    integratedDepot: {
      label: 'DEPO YK',
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2', 'D3', 'D4'],
      side: 'bottom',
      hasShed: true,
    },
    integratedBalaiYasa: {
      balaiYasaId: 'BY_YK',
      code: 'BY YK',
      label: 'BALAI YASA YK',
      connectEnd: 'left',
      sidingLabels: ['BY1', 'BY2', 'BY3'],
      side: 'top',
    },
  },
  KAC: {
    verification: 'schematic',
    integratedBalaiYasa: {
      balaiYasaId: 'BY_KAC',
      code: 'BY KAC',
      label: 'BALAI YASA KAC',
      connectEnd: 'right',
      sidingLabels: ['BY1', 'BY2', 'BY3'],
      side: 'bottom',
    },
  },
  CNP: {
    verification: 'schematic',
    integratedBalaiYasa: {
      balaiYasaId: 'BY_CNP',
      code: 'BY CNP',
      label: 'BALAI YASA CNP',
      connectEnd: 'right',
      sidingLabels: ['BY1', 'BY2', 'BY3'],
      side: 'bottom',
    },
  },
  TG: {
    verification: 'schematic',
    integratedBalaiYasa: {
      balaiYasaId: 'BY_TG',
      code: 'BY TG',
      label: 'BALAI YASA TG',
      connectEnd: 'right',
      sidingLabels: ['BY1', 'BY2', 'BY3'],
      side: 'bottom',
    },
  },

  // Jabodetabek KRL 2-track small stations (Jakarta Kota – Bogor & commuter lines: 2 mainlines only!)
  MGB: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  JUA: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  GDD: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  CKI: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  CW: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  DRN: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  PSM: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  TNT: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  LNA: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  UI: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  DPB: { variant: 'double_island_2j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  CTA: { variant: 'double_island_2j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  BJD: { variant: 'double_island_2j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  CLT: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  KMO: { variant: 'double_island_2j', verification: 'schematic', doubleTrackPlatformStyle: 'island' },

  // Schematic small single-track station variations (all >= 4J: bilateral kiri-kanan OR one-side kiri-kiri)
  PLR: { variant: 'small_bilateral_4j', verification: 'schematic' },
  CMI: { variant: 'small_bilateral_4j', verification: 'schematic' },
  PDL: { variant: 'small_oneside_multi_4j', verification: 'schematic', includeDeadEndStub: 'left' },
  CLL: { variant: 'small_bilateral_4j', verification: 'schematic' },
  CBI: { variant: 'small_oneside_multi_4j', verification: 'schematic', includeDeadEndStub: 'right' },
  GRT: { variant: 'small_oneside_multi_4j', verification: 'schematic', includeDeadEndStub: 'left' },
  PB: { variant: 'small_bilateral_4j', verification: 'schematic' },
  KBR: { variant: 'small_oneside_multi_4j', verification: 'schematic', includeDeadEndStub: 'left' },
};

/**
 * Returns true if this station houses its Depo inside the main station emplasemen complex.
 * Every station that has a map Depo (excluding no-depot Gambir) now integrates its Depo directly in 1 complex!
 */
export function stationHasIntegratedDepot(
  stationId: string,
  station?: Pick<Station, 'id' | 'stationClass' | 'hasDepot'>
): boolean {
  if (NO_DEPOT_STATION_IDS.has(stationId)) return false;
  if (station) return stationHasMapDepot(station);
  return Boolean(STATION_LAYOUT_OVERRIDES[stationId]?.integratedDepot);
}

/** Returns true if this station houses a Balai Yasa unified directly inside its station complex. */
export function stationHasIntegratedBalaiYasa(stationId: string): boolean {
  return Boolean(BALAI_YASA_BY_STATION_ID[stationId]);
}

/** Deterministic string hash for assigning varied schematic generic layouts consistently per station ID */
function hashStationId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Builds standard straight wesel turnouts for all passing loops, dead-end stubs, depot sidings,
 * Balai Yasa sidings, and optional scissor crossovers on multi-track double-track hubs.
 * When `terminusDeadEnd` is set (e.g. Jakarta Kota `JAKK`), scissor crossovers are placed ONLY on the open throat!
 */
function buildWeselsFromTracks(
  tracks: StationTrackSpec[],
  isDoubleTrack: boolean,
  includeScissor: boolean,
  terminusDeadEnd?: 'left' | 'right'
): StationWeselSpec[] {
  const wesels: StationWeselSpec[] = [];
  const mainTracks = tracks.filter((t) => t.role === 'mainline');
  const topMain = mainTracks[0] ?? tracks[0];
  const botMain = mainTracks[mainTracks.length - 1] ?? tracks[tracks.length - 1];

  let leftIdx = 1;
  let rightIdx = 1;

  for (const t of tracks) {
    if (t.role === 'mainline') continue;
    const parentSlot =
      t.parentSlotIndex !== undefined
        ? t.parentSlotIndex
        : t.slotIndex < 0
          ? topMain.slotIndex
          : botMain.slotIndex;
    const kind: StationWeselSpec['kind'] =
      t.role === 'depot_siding'
        ? 'depot_lead'
        : t.role === 'balai_yasa_siding'
          ? 'balai_yasa_lead'
          : t.role === 'freight_siding'
            ? 'freight_lead'
            : 'turnout';

    if (t.connectsAt === 'both' || t.connectsAt === 'left') {
      wesels.push({
        id: `W${leftIdx}A`,
        end: 'left',
        kind,
        fromSlot: parentSlot,
        toSlot: t.slotIndex,
        targetTrackNo: t.trackNo,
        targetLabel: t.label,
      });
      leftIdx++;
    }
    if (t.connectsAt === 'both' || t.connectsAt === 'right') {
      wesels.push({
        id: `W${rightIdx}B`,
        end: 'right',
        kind,
        fromSlot: parentSlot,
        toSlot: t.slotIndex,
        targetTrackNo: t.trackNo,
        targetLabel: t.label,
      });
      rightIdx++;
    }
  }

  // Scissor crossover on double-track stations with >= 3 tracks or explicit hubs (skip closed terminus dead-end!)
  if (includeScissor && isDoubleTrack && mainTracks.length >= 2 && topMain !== botMain) {
    if (terminusDeadEnd !== 'left') {
      wesels.push(
        {
          id: 'W5A',
          end: 'left',
          kind: 'scissor_upper',
          fromSlot: topMain.slotIndex,
          toSlot: botMain.slotIndex,
        },
        {
          id: 'W6A',
          end: 'left',
          kind: 'scissor_lower',
          fromSlot: botMain.slotIndex,
          toSlot: topMain.slotIndex,
        }
      );
    }
    if (terminusDeadEnd !== 'right') {
      wesels.push(
        {
          id: 'W7A',
          end: 'right',
          kind: 'scissor_upper',
          fromSlot: topMain.slotIndex,
          toSlot: botMain.slotIndex,
        },
        {
          id: 'W8A',
          end: 'right',
          kind: 'scissor_lower',
          fromSlot: botMain.slotIndex,
          toSlot: topMain.slotIndex,
        }
      );
    }
  }

  return wesels;
}

/**
 * Attaches integrated in-complex Depo sidings (`D1..D3/D4`), unified Balai Yasa overhaul sidings (`BY1..BY3`),
 * and traversable Freight Terminal cargo tracks (`K1..K3`) directly into any station's `StationLayoutConfig`
 * using strictly connected ladder wesels (zero floating tracks!).
 */
function attachIntegratedFacilities(
  station: Pick<Station, 'id' | 'stationClass' | 'platformCount'> & Partial<Pick<Station, 'hasDepot' | 'code'>>,
  override: StationLayoutOverride | undefined,
  base: StationLayoutConfig,
  freightTerminalLevel = 0
): StationLayoutConfig {
  const code = station.code ?? station.id;

  // Resolve integrated Depo spec: explicit override OR automatic for any depot station (excluding Gambir!)
  let dep: IntegratedDepotSpec | undefined = override?.integratedDepot;
  if (!dep && !NO_DEPOT_STATION_IDS.has(station.id)) {
    const wantsDepot =
      station.hasDepot === true ||
      (station.hasDepot !== false && station.stationClass === 'besar');
    if (wantsDepot) {
      const count = station.stationClass === 'besar' ? 4 : 3;
      dep = {
        label: `DEPO ${code}`,
        connectEnd: base.terminusDeadEnd === 'right' ? 'left' : 'right',
        sidingLabels: Array.from({ length: count }, (_, i) => `D${i + 1}`),
        side: 'bottom',
        hasShed: true,
      };
    }
  }

  // Resolve integrated Balai Yasa spec for all 6 canonical Balai Yasa host stations!
  let bySpec: IntegratedBalaiYasaSpec | undefined = override?.integratedBalaiYasa;
  if (!bySpec) {
    const byCatalog = BALAI_YASA_BY_STATION_ID[station.id];
    if (byCatalog) {
      bySpec = {
        balaiYasaId: byCatalog.id,
        code: byCatalog.code,
        label: `BALAI YASA ${code}`,
        connectEnd: dep && dep.side === 'bottom' ? 'left' : 'right',
        sidingLabels: ['BY1', 'BY2', 'BY3'],
        side: dep && dep.side === 'bottom' ? 'top' : 'bottom',
      };
    }
  }

  // Resolve integrated Freight Terminal & traversable cargo tracks (`K1`..`K3`) whenever Lv 1–3 is built!
  let freightSpec: IntegratedFreightSpec | undefined;
  if (freightTerminalLevel >= 1) {
    const lv = (freightTerminalLevel >= 3 ? 3 : freightTerminalLevel === 2 ? 2 : 1) as 1 | 2 | 3;
    const freightSide: 'top' | 'bottom' =
      dep?.side === 'bottom' && bySpec?.side !== 'top'
        ? 'top'
        : dep?.side === 'top' && bySpec?.side !== 'bottom'
          ? 'bottom'
          : bySpec?.side === 'top'
            ? 'bottom'
            : 'top';
    const freightConnectEnd: 'left' | 'right' | 'both' =
      base.isTerminus && base.terminusDeadEnd
        ? base.terminusDeadEnd === 'left'
          ? 'right'
          : 'left'
        : 'both';
    freightSpec = {
      level: lv,
      label: `TERMINAL BARANG ${code} LV ${lv}`,
      connectEnd: freightConnectEnd,
      sidingLabels: Array.from({ length: lv }, (_, i) => `K${i + 1}`),
      side: freightSide,
    };
  }

  if (!dep && !bySpec && !freightSpec) return base;

  const tracks = [...base.tracks];

  const addedFacilityTracks: StationTrackSpec[] = [];
  const appendLadderYard = (
    role: 'depot_siding' | 'balai_yasa_siding' | 'freight_siding',
    side: 'top' | 'bottom',
    connectEnd: 'left' | 'right' | 'both',
    sidingLabels: string[],
    lengthFactor: number
  ) => {
    const sign = side === 'top' ? -1 : 1;
    // Anchor onto the outermost existing track on `side` that reaches `connectEnd`
    const eligible = tracks.filter((t) => {
      if (connectEnd === 'both') {
        return t.connectsAt === 'both';
      }
      return (
        (t.role === 'mainline' && t.connectsAt !== (connectEnd === 'left' ? 'right' : 'left')) ||
        t.connectsAt === 'both' ||
        t.connectsAt === connectEnd
      );
    });
    const anchorPool = eligible.length > 0 ? eligible : tracks;
    const anchorSlot =
      sign > 0
        ? Math.max(...anchorPool.map((t) => t.slotIndex))
        : Math.min(...anchorPool.map((t) => t.slotIndex));
    const extremeSlotOnSide =
      sign > 0
        ? Math.max(...tracks.map((t) => t.slotIndex))
        : Math.min(...tracks.map((t) => t.slotIndex));
    const baseGap = role === 'freight_siding' ? 1.15 : 1.05;
    const baseSlot = extremeSlotOnSide + sign * baseGap;

    let prevSlot = anchorSlot;
    sidingLabels.forEach((lbl, idx) => {
      const slot = baseSlot + sign * (idx * (role === 'freight_siding' ? 0.78 : 0.72));
      const spec: StationTrackSpec = {
        label: lbl,
        role,
        slotIndex: slot,
        connectsAt: connectEnd,
        parentSlotIndex: prevSlot,
        lengthFactor,
      };
      tracks.push(spec);
      addedFacilityTracks.push(spec);
      prevSlot = slot;
    });
  };

  if (dep && !tracks.some((t) => t.role === 'depot_siding')) {
    appendLadderYard('depot_siding', dep.side, dep.connectEnd, dep.sidingLabels, 0.90);
  }
  if (bySpec && !tracks.some((t) => t.role === 'balai_yasa_siding')) {
    appendLadderYard('balai_yasa_siding', bySpec.side, bySpec.connectEnd, bySpec.sidingLabels, 0.88);
  }
  if (freightSpec && !tracks.some((t) => t.role === 'freight_siding')) {
    appendLadderYard(
      'freight_siding',
      freightSpec.side,
      freightSpec.connectEnd,
      freightSpec.sidingLabels,
      freightSpec.level >= 3 ? 0.96 : 0.92
    );
  }

  // Preserve custom wesels from `base.wesels` (e.g. Jakarta Kota's 3 independent wing scissors!) and append only facility ladder leads!
  const nextWesels: StationWeselSpec[] = [...base.wesels];
  let leadIdx = nextWesels.length + 1;
  for (const ft of addedFacilityTracks) {
    const kind: StationWeselSpec['kind'] =
      ft.role === 'depot_siding'
        ? 'depot_lead'
        : ft.role === 'balai_yasa_siding'
          ? 'balai_yasa_lead'
          : 'freight_lead';
    if (ft.connectsAt === 'left' || ft.connectsAt === 'both') {
      nextWesels.push({
        id: `WD${leadIdx++}A`,
        end: 'left',
        kind,
        fromSlot: ft.parentSlotIndex ?? 0,
        toSlot: ft.slotIndex,
        targetLabel: ft.label,
      });
    }
    if (ft.connectsAt === 'right' || ft.connectsAt === 'both') {
      nextWesels.push({
        id: `WD${leadIdx++}B`,
        end: 'right',
        kind,
        fromSlot: ft.parentSlotIndex ?? 0,
        toSlot: ft.slotIndex,
        targetLabel: ft.label,
      });
    }
  }

  return {
    ...base,
    integratedDepot: dep,
    integratedBalaiYasa: bySpec,
    integratedFreight: freightSpec,
    tracks,
    wesels: nextWesels,
  };
}

/**
 * Rebuilds depot stabling sidings (`D1..Dn`), their ladder connecting wesels (`WD*`),
 * and (for standalone depots) lead mainline tracks (`L1` single vs `L1/L2` double + crossover wesels)
 * while preserving any custom non-depot tracks and custom user wesels!
 */
export function rebuildDepotTracksAndWesels(params: {
  tracks: StationTrackSpec[];
  wesels: StationWeselSpec[];
  depotSpec: IntegratedDepotSpec | null;
  isDoubleTrack: boolean;
  isStandaloneDepot: boolean;
}): {
  tracks: StationTrackSpec[];
  wesels: StationWeselSpec[];
} {
  const { depotSpec, isDoubleTrack, isStandaloneDepot } = params;

  // 1. Strip old depot_siding tracks and auto-generated depot_lead / standalone crossover wesels
  let baseTracks: StationTrackSpec[] = params.tracks
    .filter((t) => t.role !== 'depot_siding')
    .map((t) => ({ ...t }));
  let baseWesels: StationWeselSpec[] = params.wesels
    .filter((w) => w.kind !== 'depot_lead')
    .map((w) => ({ ...w }));

  if (isStandaloneDepot) {
    // Rebuild standalone depot mainlines (`L1` for single track, `L1 (-0.5) & L2 (+0.5)` for double track)
    const nonMainTracks = baseTracks.filter((t) => t.role !== 'mainline');
    const mainTracks: StationTrackSpec[] = isDoubleTrack
      ? [
          { trackNo: 1, label: 'L1', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
          { trackNo: 2, label: 'L2', role: 'mainline', slotIndex: 0.5, connectsAt: 'both' },
        ]
      : [{ trackNo: 1, label: 'L1', role: 'mainline', slotIndex: 0, connectsAt: 'both' }];
    baseTracks = [...mainTracks, ...nonMainTracks];

    // Refresh automatic standalone crossover wesels (WDX_*) while keeping user-placed custom wesels
    baseWesels = baseWesels.filter((w) => !w.id.startsWith('WDX_'));
    if (isDoubleTrack) {
      const connectEnd = depotSpec?.connectEnd ?? 'left';
      if (connectEnd === 'left' || connectEnd === 'both') {
        baseWesels.push(
          { id: 'WDX_L1', end: 'left', kind: 'scissor_upper', fromSlot: -0.5, toSlot: 0.5 },
          { id: 'WDX_L2', end: 'left', kind: 'scissor_lower', fromSlot: 0.5, toSlot: -0.5 }
        );
      }
      if (connectEnd === 'right' || connectEnd === 'both') {
        baseWesels.push(
          { id: 'WDX_R1', end: 'right', kind: 'scissor_upper', fromSlot: -0.5, toSlot: 0.5 },
          { id: 'WDX_R2', end: 'right', kind: 'scissor_lower', fromSlot: 0.5, toSlot: -0.5 }
        );
      }
    }
  }

  if (!depotSpec || depotSpec.sidingLabels.length === 0) {
    return { tracks: baseTracks, wesels: baseWesels };
  }

  const sign = depotSpec.side === 'top' ? -1 : 1;
  const connectEnd = depotSpec.connectEnd;
  const eligible = baseTracks.filter((t) => {
    if (connectEnd === 'both') return t.connectsAt === 'both';
    return (
      (t.role === 'mainline' && t.connectsAt !== (connectEnd === 'left' ? 'right' : 'left')) ||
      t.connectsAt === 'both' ||
      t.connectsAt === connectEnd
    );
  });
  const anchorPool = eligible.length > 0 ? eligible : baseTracks;
  const anchorSlot =
    anchorPool.length > 0
      ? sign > 0
        ? Math.max(...anchorPool.map((t) => t.slotIndex))
        : Math.min(...anchorPool.map((t) => t.slotIndex))
      : 0;
  const extremeSlotOnSide =
    baseTracks.length > 0
      ? sign > 0
        ? Math.max(...baseTracks.map((t) => t.slotIndex))
        : Math.min(...baseTracks.map((t) => t.slotIndex))
      : 0;

  const baseSlot = extremeSlotOnSide + sign * 1.05;
  const addedDepotTracks: StationTrackSpec[] = [];
  let prevSlot = anchorSlot;
  depotSpec.sidingLabels.forEach((lbl, idx) => {
    const slot = Number((baseSlot + sign * (idx * 0.72)).toFixed(3));
    const spec: StationTrackSpec = {
      label: lbl,
      role: 'depot_siding',
      slotIndex: slot,
      connectsAt: connectEnd,
      parentSlotIndex: prevSlot,
      lengthFactor: 0.90,
    };
    addedDepotTracks.push(spec);
    prevSlot = slot;
  });

  const nextWesels: StationWeselSpec[] = [...baseWesels];
  let leadIdx = 1;
  for (const ft of addedDepotTracks) {
    if (connectEnd === 'left' || connectEnd === 'both') {
      nextWesels.push({
        id: `WD${leadIdx++}A`,
        end: 'left',
        kind: 'depot_lead',
        fromSlot: ft.parentSlotIndex ?? anchorSlot,
        toSlot: ft.slotIndex,
        targetLabel: ft.label,
      });
    }
    if (connectEnd === 'right' || connectEnd === 'both') {
      nextWesels.push({
        id: `WD${leadIdx++}B`,
        end: 'right',
        kind: 'depot_lead',
        fromSlot: ft.parentSlotIndex ?? anchorSlot,
        toSlot: ft.slotIndex,
        targetLabel: ft.label,
      });
    }
  }

  return {
    tracks: [...baseTracks, ...addedDepotTracks],
    wesels: nextWesels,
  };
}

/**
 * Resolves the complete, data-driven `StationLayoutConfig` for any station on the Java map.
 * - Uses per-station overrides when registered (`STATION_LAYOUT_OVERRIDES`).
 * - Falls back to deterministic schematic generic layouts separating mainlines, platforms, and wesels.
 * - Strictly preserves continuous parallel mainlines (±0.5 on double-track, 0.0 on single-track) and aligns
 *   passenger track numbers with `getStationMainlineMapping`!
 * - Integrates Depo (`D1..D3/D4`), Balai Yasa (`BY1..BY3`), and traversable Terminal Barang (`K1..K3`) inside the complex!
 */
export function resolveStationLayoutConfig(
  station: Pick<Station, 'id' | 'stationClass' | 'platformCount'> &
    Partial<Pick<Station, 'hasDepot' | 'code' | 'isJunctionNode' | 'isDepotOnly'>>,
  isDoubleTrack: boolean,
  logicalPlatformCount: number,
  freightTerminalLevel = 0
): StationLayoutConfig {
  const customLayoutOv = getActiveMapOverrides().stationLayouts[station.id];

  // Standalone Dedicated Depo Yard (`isDepotOnly`): ALWAYS stays on standalone_depot pipeline even after custom edits!
  if (station.isDepotOnly) {
    const effectiveDouble =
      customLayoutOv?.depotMainlineMode === 'double'
        ? true
        : customLayoutOv?.depotMainlineMode === 'single'
          ? false
          : isDoubleTrack;
    const depSpec: IntegratedDepotSpec = customLayoutOv?.integratedDepot ?? {
      label: `DEPO ${station.code ?? station.id}`,
      connectEnd: 'left',
      sidingLabels: ['D1', 'D2', 'D3', 'D4'],
      side: 'bottom',
      hasShed: true,
    };

    const hasCustomTracks = Array.isArray(customLayoutOv?.tracks) && customLayoutOv.tracks.length > 0;
    let resolvedTracks: StationTrackSpec[];
    let resolvedWesels: StationWeselSpec[];
    if (hasCustomTracks) {
      resolvedTracks = customLayoutOv!.tracks!.map((t) => ({ ...t }));
      resolvedWesels = Array.isArray(customLayoutOv?.wesels)
        ? customLayoutOv!.wesels!.map((w) => ({ ...w }))
        : [];
    } else {
      const built = rebuildDepotTracksAndWesels({
        tracks: [],
        wesels: [],
        depotSpec: depSpec,
        isDoubleTrack: effectiveDouble,
        isStandaloneDepot: true,
      });
      resolvedTracks = built.tracks;
      resolvedWesels = built.wesels;
    }

    return {
      id: `${station.id}_standalone_depot`,
      stationId: station.id,
      variant: 'standalone_depot',
      verification: 'reference',
      isDoubleTrack: effectiveDouble,
      mainlineCount: effectiveDouble ? 2 : 1,
      integratedDepot: { ...depSpec, sidingLabels: [...depSpec.sidingLabels] },
      ...(customLayoutOv?.angleDegOverride !== undefined
        ? { angleDegOverride: customLayoutOv.angleDegOverride }
        : {}),
      ...(customLayoutOv?.throatAcrossBySegId
        ? { throatAcrossBySegId: { ...customLayoutOv.throatAcrossBySegId } }
        : {}),
      ...(customLayoutOv?.signals
        ? { customSignals: customLayoutOv.signals.map((s) => ({ ...s })) }
        : {}),
      tracks: resolvedTracks,
      platforms: Array.isArray(customLayoutOv?.platforms)
        ? customLayoutOv!.platforms!.map((p) => ({ ...p, servesTracks: [...p.servesTracks] }))
        : [],
      wesels: resolvedWesels,
    };
  }

  // Pure Track-to-Track Wesel Junction node (`isJunctionNode`): compact platform-less wesel switch!
  if (station.isJunctionNode && !customLayoutOv) {
    const tracks: StationTrackSpec[] = isDoubleTrack
      ? [
          { trackNo: 1, label: 'I', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
          { trackNo: 2, label: 'II', role: 'mainline', slotIndex: 0.5, connectsAt: 'both' },
        ]
      : [{ trackNo: 1, label: 'I', role: 'mainline', slotIndex: 0, connectsAt: 'both' }];
    return {
      id: `${station.id}_junction`,
      stationId: station.id,
      variant: isDoubleTrack ? 'double_island_2j' : 'small_bilateral_4j',
      verification: 'reference',
      isDoubleTrack,
      mainlineCount: isDoubleTrack ? 2 : 1,
      tracks,
      platforms: [],
      wesels: [],
    };
  }

  const override = STATION_LAYOUT_OVERRIDES[station.id];
  const base = resolveBaseStationLayoutConfig(station, override, isDoubleTrack, logicalPlatformCount);

  if (!customLayoutOv) {
    return attachIntegratedFacilities(station, override, base, freightTerminalLevel);
  }

  const effectiveOverride: StationLayoutOverride | undefined =
    customLayoutOv.integratedDepot !== undefined
      ? {
          ...(override ?? { verification: 'reference' }),
          integratedDepot: customLayoutOv.integratedDepot ?? undefined,
        }
      : override;

  const mergedUpperDeck: UpperDeckSpec | undefined = base.upperDeck
    ? {
        ...base.upperDeck,
        ...(customLayoutOv.upperDeck?.label !== undefined
          ? { label: customLayoutOv.upperDeck.label }
          : {}),
        ...(Array.isArray(customLayoutOv.upperDeck?.segmentIds)
          ? { segmentIds: [...customLayoutOv.upperDeck.segmentIds] }
          : {}),
        ...(customLayoutOv.upperDeck?.angleDegOverride !== undefined
          ? { angleDegOverride: customLayoutOv.upperDeck.angleDegOverride }
          : {}),
        ...(customLayoutOv.upperDeck?.gambirGroundRamp !== undefined
          ? { gambirGroundRamp: customLayoutOv.upperDeck.gambirGroundRamp }
          : {}),
        ...(Array.isArray(customLayoutOv.upperDeck?.tracks) &&
        customLayoutOv.upperDeck.tracks.length > 0
          ? { tracks: customLayoutOv.upperDeck.tracks.map((t) => ({ ...t })) }
          : {}),
        ...(Array.isArray(customLayoutOv.upperDeck?.platforms)
          ? {
              platforms: customLayoutOv.upperDeck.platforms.map((p) => ({
                ...p,
                servesTracks: [...p.servesTracks],
              })),
            }
          : {}),
        ...(Array.isArray(customLayoutOv.upperDeck?.wesels)
          ? { wesels: customLayoutOv.upperDeck.wesels.map((w) => ({ ...w })) }
          : {}),
        ...(Array.isArray(customLayoutOv.upperDeck?.signals)
          ? { customSignals: customLayoutOv.upperDeck.signals.map((s) => ({ ...s })) }
          : {}),
      }
    : undefined;

  const mergedBase: StationLayoutConfig = {
    ...base,
    verification: 'reference',
    ...(mergedUpperDeck ? { upperDeck: mergedUpperDeck } : {}),
    ...(customLayoutOv.isTerminus !== undefined ? { isTerminus: customLayoutOv.isTerminus } : {}),
    ...(customLayoutOv.terminusDeadEnd !== undefined
      ? { terminusDeadEnd: customLayoutOv.terminusDeadEnd }
      : {}),
    ...(customLayoutOv.angleDegOverride !== undefined
      ? { angleDegOverride: customLayoutOv.angleDegOverride }
      : {}),
    ...(customLayoutOv.throatAcrossBySegId
      ? { throatAcrossBySegId: { ...customLayoutOv.throatAcrossBySegId } }
      : {}),
    ...(customLayoutOv.signals
      ? { customSignals: customLayoutOv.signals.map((s) => ({ ...s })) }
      : {}),
    ...(Array.isArray(customLayoutOv.tracks) && customLayoutOv.tracks.length > 0
      ? { tracks: customLayoutOv.tracks.map((t) => ({ ...t })) }
      : {}),
    ...(Array.isArray(customLayoutOv.platforms)
      ? { platforms: customLayoutOv.platforms.map((p) => ({ ...p, servesTracks: [...p.servesTracks] })) }
      : {}),
    ...(Array.isArray(customLayoutOv.wesels)
      ? { wesels: customLayoutOv.wesels.map((w) => ({ ...w })) }
      : {}),
  };

  // If user explicitly disabled integratedDepot (`null`), ensure attachIntegratedFacilities does not auto-attach one
  const effectiveStation =
    customLayoutOv.integratedDepot === null
      ? { ...station, hasDepot: false, stationClass: 'kecil' as const }
      : customLayoutOv.integratedDepot
        ? { ...station, hasDepot: true }
        : station;

  return attachIntegratedFacilities(
    effectiveStation,
    effectiveOverride,
    mergedBase,
    freightTerminalLevel
  );
}

/** Large stations whose 3D model has islands between tracks (I, II), (III, IV) instead of a side platform at track I. */
const ISLAND_ONLY_HUBS: ReadonlySet<string> = new Set(['GMR']);

/** Side tracks of the generic hubs are passing loops, except the ones this station uses for stabling. */
function hubSideTrackRole(stationId: string, trackNo: number | undefined): EmplasemenTrackRole {
  return trackNo !== undefined && getStationStablingTracks(stationId).includes(trackNo)
    ? 'stabling_siding'
    : 'passing_loop';
}

/**
 * Platforms of the generic medium and large hubs. `tracks` must be sorted by slot.
 * - Medium stations pair neighbouring tracks from the left: (1st, 2nd), (3rd, 4th), ...
 * - Large stations follow their 3D model: a side platform at track I, islands (II, III), (IV, V), ..., and a side
 *   platform at the last track when the count is even.
 * Stabling and relief tracks never get a platform edge.
 */
function buildHubPlatforms(
  station: Pick<Station, 'id' | 'stationClass'>,
  tracks: StationTrackSpec[]
): StationPlatformSpec[] {
  const noBoarding = getStationNonBoardingTracks(station.id);
  const boardingNos = (list: StationTrackSpec[]): number[] =>
    list.flatMap((t) => (typeof t.trackNo === 'number' && !noBoarding.includes(t.trackNo) ? [t.trackNo] : []));
  const platforms: StationPlatformSpec[] = [];
  const addSide = (id: string, track: StationTrackSpec, dir: -1 | 1): void => {
    const served = boardingNos([track]);
    if (served.length === 0) return;
    platforms.push({
      id,
      kind: 'side',
      slotCenter: track.slotIndex + dir * 0.46,
      widthFactor: 0.4,
      servesTracks: served,
    });
  };

  const startsWithSide = station.stationClass === 'besar' && !ISLAND_ONLY_HUBS.has(station.id);
  if (startsWithSide) addSide('PERON_1', tracks[0], -1);
  let i = startsWithSide ? 1 : 0;
  for (; i + 1 < tracks.length; i += 2) {
    const served = boardingNos([tracks[i], tracks[i + 1]]);
    if (served.length === 0) continue;
    platforms.push({
      id: `PERON_${platforms.length + 1}`,
      kind: 'island',
      slotCenter: (tracks[i].slotIndex + tracks[i + 1].slotIndex) * 0.5,
      widthFactor: 0.54,
      servesTracks: served,
    });
  }
  if (i < tracks.length) addSide('PERON_SIDE', tracks[i], 1);
  return platforms;
}

function resolveBaseStationLayoutConfig(
  station: Pick<Station, 'id' | 'stationClass' | 'platformCount'> & Partial<Pick<Station, 'hasDepot' | 'code'>>,
  override: StationLayoutOverride | undefined,
  isDoubleTrack: boolean,
  logicalPlatformCount: number
): StationLayoutConfig {
  const verification: EmplasemenVerificationStatus = override?.verification ?? 'schematic';
  const h = hashStationId(station.id);

  // 0A. Special Case: Stasiun Jakarta Kota / Beos (`JAKK`) — Authentic 12-Track Head Terminus with Dedicated JAKK–GMR–MRI Wing!
  // - NO cross-wing scissor or shared single pinch point: each destination corridor branches independently from its own track group!
  //   - Wing 1 (NE, -across, `SEG_JAKK_KPB` Pasar Senen): Tracks I–VI (`IV–V` straight mainlines + local `VI` loop + `I–III` stabling without platforms)
  //   - Wing 2 (Center-SE, `SEG_JAKK_JAY` Khusus Relasi Layang JAKK–GMR–MRI / Bogor): Tracks X–XII (`XI–XII` mainlines + `X` loop, dedicated `PERON_JAKK_MRI_GMR`!)
  //   - Wing 3 (SW, +across, `SEG_JAKK_KPB` Kampung Bandan / Tanjung Priok): Tracks VII–IX (`VIII–IX` straight mainlines + local `VII` loop)
  if (override?.variant === 'jakarta_kota_terminus' && isDoubleTrack) {
    const tracks: StationTrackSpec[] = [
      // Wing 1 (NE): Pasar Senen via KPB (`IV–V` mainlines at -2.5, -1.5)
      { trackNo: 1, label: 'I', role: 'stabling_siding', slotIndex: -5.5, connectsAt: 'right', parentSlotIndex: -4.5 },
      { trackNo: 2, label: 'II', role: 'stabling_siding', slotIndex: -4.5, connectsAt: 'right', parentSlotIndex: -3.5 },
      { trackNo: 3, label: 'III', role: 'stabling_siding', slotIndex: -3.5, connectsAt: 'right', parentSlotIndex: -2.5 },
      { trackNo: 4, label: 'IV', role: 'mainline', slotIndex: -2.5, connectsAt: 'right' },
      { trackNo: 5, label: 'V', role: 'mainline', slotIndex: -1.5, connectsAt: 'right' },
      { trackNo: 6, label: 'VI', role: 'passing_loop', slotIndex: -0.5, connectsAt: 'right', parentSlotIndex: -1.5 },
      // Wing 2 (Center-SE): Khusus Relasi JAKK <-> MRI via Gambir (`X–XII`, dedicated `SEG_JAKK_JAY` platform & tracks!)
      { trackNo: 10, label: 'X', role: 'passing_loop', slotIndex: 0.5, connectsAt: 'right', parentSlotIndex: 1.5 },
      { trackNo: 11, label: 'XI', role: 'mainline', slotIndex: 1.5, connectsAt: 'right' },
      { trackNo: 12, label: 'XII', role: 'mainline', slotIndex: 2.5, connectsAt: 'right' },
      // Wing 3 (SW): Kampung Bandan / Tanjung Priok (`VII–IX`)
      { trackNo: 7, label: 'VII', role: 'passing_loop', slotIndex: 3.5, connectsAt: 'right', parentSlotIndex: 4.5 },
      { trackNo: 8, label: 'VIII', role: 'mainline', slotIndex: 4.5, connectsAt: 'right' },
      { trackNo: 9, label: 'IX', role: 'mainline', slotIndex: 5.5, connectsAt: 'right' },
    ];

    // Strictly isolated per-wing platforms:
    // - Wing 1 (Pasar Senen via KPB): PERON_2 [IV], PERON_3 [V, VI] (I–III are stabling tracks)
    // - Wing 2 (KHUSUS Relasi Layang JAKK <-> MRI via Gambir): PERON_JAKK_MRI_GMR_1 [X, XI] + PERON_JAKK_MRI_GMR_2 [XII]
    //   (ZERO shared platform with non-Gambir/non-Manggarai corridors!)
    // - Wing 3 (Kampung Bandan / Tanjung Priok): PERON_4 [VII, VIII], PERON_5 [IX]
    const platforms: StationPlatformSpec[] = [
      { id: 'PERON_2', kind: 'side', slotCenter: -3.0, widthFactor: 0.54, servesTracks: [4] },
      { id: 'PERON_3', kind: 'island', slotCenter: -1.0, widthFactor: 0.54, servesTracks: [5, 6] },
      {
        id: 'PERON_JAKK_MRI_GMR_1',
        kind: 'island',
        slotCenter: 1.0,
        widthFactor: 0.54,
        servesTracks: [10, 11],
      },
      {
        id: 'PERON_JAKK_MRI_GMR_2',
        kind: 'side',
        slotCenter: 2.95,
        widthFactor: 0.34,
        servesTracks: [12],
      },
      { id: 'PERON_4', kind: 'island', slotCenter: 4.0, widthFactor: 0.54, servesTracks: [7, 8] },
      { id: 'PERON_5', kind: 'side', slotCenter: 5.95, widthFactor: 0.34, servesTracks: [9] },
    ];

    // Independent local wesels + independent pair-only scissor crossovers for each of the 3 wings (ZERO cross-wing dependency!)
    const wesels: StationWeselSpec[] = [
      ...buildWeselsFromTracks(tracks, true, false, 'left'),
      // Wing 1 local scissor (IV <-> V)
      { id: 'W1_S1', end: 'right', kind: 'scissor_upper', fromSlot: -2.5, toSlot: -1.5 },
      { id: 'W1_S2', end: 'right', kind: 'scissor_lower', fromSlot: -1.5, toSlot: -2.5 },
      // Wing 2 local scissor (XI <-> XII)
      { id: 'W2_S1', end: 'right', kind: 'scissor_upper', fromSlot: 1.5, toSlot: 2.5 },
      { id: 'W2_S2', end: 'right', kind: 'scissor_lower', fromSlot: 2.5, toSlot: 1.5 },
      // Wing 3 local scissor (VIII <-> IX)
      { id: 'W3_S1', end: 'right', kind: 'scissor_upper', fromSlot: 4.5, toSlot: 5.5 },
      { id: 'W3_S2', end: 'right', kind: 'scissor_lower', fromSlot: 5.5, toSlot: 4.5 },
    ];

    return {
      id: `${station.id}_jakarta_kota_terminus`,
      stationId: station.id,
      variant: 'jakarta_kota_terminus',
      verification,
      isDoubleTrack: true,
      mainlineCount: 2,
      isTerminus: true,
      terminusDeadEnd: 'left',
      tracks,
      platforms,
      wesels,
    };
  }

  // 0C. Special Case: Jatinegara – Bekasi DDT 4-Track Small Stations (`KLD, BUA, KLDB, CUK, KRJ`):
  // - North pair (KA Jarak Jauh, NO PLATFORM, dead-straight express through):
  //     I  (-1.5 -> -0.54): KAJJ westbound straight express, NO PLATFORM!
  //     II (-0.5 -> -0.18): KAJJ eastbound straight express, NO PLATFORM!
  // - South pair (KRL Commuter Line, 100% DEAD-STRAIGHT double track with 1 slim center island platform `PERON_KRL`!):
  //     III (+0.5 -> +0.18): KRL westbound dead-straight mainline
  //     IV  (+1.5 -> +0.54): KRL eastbound dead-straight mainline (ZERO bend!)
  if (override?.variant === 'ddt_small_4j' && isDoubleTrack) {
    const tracks: StationTrackSpec[] = [
      { trackNo: 1, label: 'I', role: 'mainline', slotIndex: -1.5, connectsAt: 'both' },
      { trackNo: 2, label: 'II', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
      { trackNo: 3, label: 'III', role: 'mainline', slotIndex: 0.5, connectsAt: 'both' },
      { trackNo: 4, label: 'IV', role: 'mainline', slotIndex: 1.5, connectsAt: 'both' },
    ];
    const platforms: StationPlatformSpec[] = [
      {
        id: 'PERON_KRL',
        kind: 'island',
        slotCenter: 1.0,
        widthFactor: 0.44,
        servesTracks: [3, 4],
      },
    ];
    return {
      id: `${station.id}_ddt_small_4j`,
      stationId: station.id,
      variant: 'ddt_small_4j',
      verification,
      isDoubleTrack: true,
      mainlineCount: 2,
      tracks,
      platforms,
      wesels: [],
    };
  }

  // 0G. Special Case: Stasiun Jatinegara (`JNG`, 6 tracks North -> South + Northeast Depo JNG!):
  // - I (-2.5): Emplasemen / sepur samping KA Jarak Jauh (tersambung mulus ke Depo JNG Timur Laut)
  // - II (-1.5) & III (-0.5): Sepur lurus ganda KA Jarak Jauh (Pasar Senen `SEG_POK_JNG` <-> Bekasi DDT Utara `SEG_JNG_KLD`)
  // - IV (+0.5) & V (+1.5): Sepur lurus ganda KRL (Matraman `SEG_MTR_JNG` <-> Bekasi DDT Selatan `SEG_JNG_KLD`)
  // - VI (+2.5): Emplasemen / sepur samping KRL
  if (override?.variant === 'jng_hub_6j' && isDoubleTrack) {
    const tracks: StationTrackSpec[] = [
      { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -2.5, connectsAt: 'both', parentSlotIndex: -1.5 },
      { trackNo: 2, label: 'II', role: 'mainline', slotIndex: -1.5, connectsAt: 'both' },
      { trackNo: 3, label: 'III', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
      { trackNo: 4, label: 'IV', role: 'mainline', slotIndex: 0.5, connectsAt: 'both' },
      { trackNo: 5, label: 'V', role: 'mainline', slotIndex: 1.5, connectsAt: 'both' },
      { trackNo: 6, label: 'VI', role: 'passing_loop', slotIndex: 2.5, connectsAt: 'both', parentSlotIndex: 1.5 },
    ];
    const platforms: StationPlatformSpec[] = [
      { id: 'PERON_KAJJ_1', kind: 'island', slotCenter: -2.0, widthFactor: 0.50, servesTracks: [1, 2] },
      { id: 'PERON_TENGAH', kind: 'island', slotCenter: 0.0, widthFactor: 0.50, servesTracks: [3, 4] },
      { id: 'PERON_KRL_1', kind: 'island', slotCenter: 2.0, widthFactor: 0.50, servesTracks: [5, 6] },
    ];
    const wesels: StationWeselSpec[] = [
      { id: 'W1A', end: 'left', kind: 'turnout', fromSlot: -1.5, toSlot: -2.5, targetTrackNo: 1, targetLabel: 'I' },
      { id: 'W1B', end: 'right', kind: 'turnout', fromSlot: -1.5, toSlot: -2.5, targetTrackNo: 1, targetLabel: 'I' },
      { id: 'W2A', end: 'left', kind: 'turnout', fromSlot: 1.5, toSlot: 2.5, targetTrackNo: 6, targetLabel: 'VI' },
      { id: 'W2B', end: 'right', kind: 'turnout', fromSlot: 1.5, toSlot: 2.5, targetTrackNo: 6, targetLabel: 'VI' },
      // Local scissor crossovers per double-track corridor (II<->III KAJJ, IV<->V KRL)
      { id: 'W3A', end: 'left', kind: 'scissor_upper', fromSlot: -1.5, toSlot: -0.5 },
      { id: 'W4A', end: 'left', kind: 'scissor_lower', fromSlot: -0.5, toSlot: -1.5 },
      { id: 'W5A', end: 'right', kind: 'scissor_upper', fromSlot: -1.5, toSlot: -0.5 },
      { id: 'W6A', end: 'right', kind: 'scissor_lower', fromSlot: -0.5, toSlot: -1.5 },
      { id: 'W7A', end: 'left', kind: 'scissor_upper', fromSlot: 0.5, toSlot: 1.5 },
      { id: 'W8A', end: 'left', kind: 'scissor_lower', fromSlot: 1.5, toSlot: 0.5 },
      { id: 'W9A', end: 'right', kind: 'scissor_upper', fromSlot: 0.5, toSlot: 1.5 },
      { id: 'W10A', end: 'right', kind: 'scissor_lower', fromSlot: 1.5, toSlot: 0.5 },
    ];
    return {
      id: `${station.id}_jng_hub_6j`,
      stationId: station.id,
      variant: 'jng_hub_6j',
      verification,
      isDoubleTrack: true,
      mainlineCount: 2,
      tracks,
      platforms,
      wesels,
    };
  }

  // 0H. Special Case: Stasiun Tanah Abang (`THB`, 6 tracks & 5 platforms; corridor angle ~+72° SSE so +slot = WEST, -slot = EAST!):
  // - VI (-2.5): Sepur samping timur dengan peron sisi (terhubung ke Depo THB di sisi timur)
  // - IV–V (-0.5, -1.5): Sepur lurus ganda arah Angke/Duri (`SEG_DU_THB`) <-> Manggarai (`SEG_THB_KAT`) di sisi TIMUR
  // - III (+0.5): Emplasemen / Stabling tengah + penghubung antar sayap
  // - I–II (+2.5, +1.5): Kereta & peron arah Rangkasbitung (`SEG_THB_PLM`) di sisi BARAT -> ZERO crossing dengan jalur Manggarai!
  if (override?.variant === 'thb_hub_6j' && isDoubleTrack) {
    const tracks: StationTrackSpec[] = [
      { trackNo: 6, label: 'VI', role: 'passing_loop', slotIndex: -2.5, connectsAt: 'both', parentSlotIndex: -1.5 },
      { trackNo: 5, label: 'V', role: 'mainline', slotIndex: -1.5, connectsAt: 'both' },
      { trackNo: 4, label: 'IV', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
      { trackNo: 3, label: 'III', role: 'passing_loop', slotIndex: 0.5, connectsAt: 'both', parentSlotIndex: -0.5 },
      { trackNo: 2, label: 'II', role: 'mainline', slotIndex: 1.5, connectsAt: 'right' },
      { trackNo: 1, label: 'I', role: 'mainline', slotIndex: 2.5, connectsAt: 'right' },
    ];
    const platforms: StationPlatformSpec[] = [
      { id: 'PERON_5', kind: 'side', slotCenter: -3.02, widthFactor: 0.42, servesTracks: [6] },
      { id: 'PERON_4', kind: 'island', slotCenter: -1.0, widthFactor: 0.48, servesTracks: [4, 5] },
      { id: 'PERON_3', kind: 'island', slotCenter: 0.0, widthFactor: 0.46, servesTracks: [3, 4] },
      { id: 'PERON_2', kind: 'island', slotCenter: 2.0, widthFactor: 0.48, servesTracks: [1, 2] },
      { id: 'PERON_1', kind: 'side', slotCenter: 3.02, widthFactor: 0.42, servesTracks: [1] },
    ];
    const wesels: StationWeselSpec[] = [
      { id: 'W1A', end: 'left', kind: 'turnout', fromSlot: -0.5, toSlot: 0.5, targetTrackNo: 3, targetLabel: 'III' },
      { id: 'W1B', end: 'right', kind: 'turnout', fromSlot: -0.5, toSlot: 0.5, targetTrackNo: 3, targetLabel: 'III' },
      { id: 'W2A', end: 'left', kind: 'turnout', fromSlot: -1.5, toSlot: -2.5, targetTrackNo: 6, targetLabel: 'VI' },
      { id: 'W2B', end: 'right', kind: 'turnout', fromSlot: -1.5, toSlot: -2.5, targetTrackNo: 6, targetLabel: 'VI' },
      // South Rangkasbitung scissor crossover (I <-> II) + compact connector turnout (II -> III)
      { id: 'W3B', end: 'right', kind: 'scissor_upper', fromSlot: 1.5, toSlot: 2.5 },
      { id: 'W4B', end: 'right', kind: 'scissor_lower', fromSlot: 2.5, toSlot: 1.5 },
      { id: 'W9B', end: 'right', kind: 'turnout', fromSlot: 1.5, toSlot: 0.5, targetTrackNo: 3, targetLabel: 'III' },
      // Mainline Angke <-> Manggarai scissors (IV <-> V) at both throats
      { id: 'W5A', end: 'left', kind: 'scissor_upper', fromSlot: -1.5, toSlot: -0.5 },
      { id: 'W6A', end: 'left', kind: 'scissor_lower', fromSlot: -0.5, toSlot: -1.5 },
      { id: 'W7A', end: 'right', kind: 'scissor_upper', fromSlot: -1.5, toSlot: -0.5 },
      { id: 'W8A', end: 'right', kind: 'scissor_lower', fromSlot: -0.5, toSlot: -1.5 },
    ];
    return {
      id: `${station.id}_thb_hub_6j`,
      stationId: station.id,
      variant: 'thb_hub_6j',
      verification,
      isDoubleTrack: true,
      mainlineCount: 2,
      tracks,
      platforms,
      wesels,
    };
  }

  // 0I. Special Case: Stasiun Duri (`DU`, 5 tracks; corridor angle ~+82.5° S so +slot = WEST toward Tangerang, -slot = EAST, left = NORTH toward AK, right = SOUTH toward THB/GRG!):
  // - V (-1.5): Emplasemen / Stabling timur
  // - III–IV (+0.5, -0.5): Sepur lurus ganda arah Angke (`SEG_AK_DU`) <-> Tanah Abang (`SEG_DU_THB`)
  // - I–II (+2.5, +1.5): Kereta & peron arah Tangerang (`SEG_DU_GRG`) di sisi BARAT, tersambung ke Angke (utara/left) & Tanah Abang (selatan/right) lewat wesel belok kecil!
  if (override?.variant === 'du_hub_5j' && isDoubleTrack) {
    const tracks: StationTrackSpec[] = [
      { trackNo: 5, label: 'V', role: 'passing_loop', slotIndex: -1.5, connectsAt: 'both', parentSlotIndex: -0.5 },
      { trackNo: 4, label: 'IV', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
      { trackNo: 3, label: 'III', role: 'mainline', slotIndex: 0.5, connectsAt: 'both' },
      { trackNo: 2, label: 'II', role: 'mainline', slotIndex: 1.5, connectsAt: 'right' },
      { trackNo: 1, label: 'I', role: 'mainline', slotIndex: 2.5, connectsAt: 'right' },
    ];
    const platforms: StationPlatformSpec[] = [
      { id: 'PERON_AK', kind: 'island', slotCenter: 0.0, widthFactor: 0.50, servesTracks: [3, 4] },
      { id: 'PERON_TNG', kind: 'island', slotCenter: 2.0, widthFactor: 0.50, servesTracks: [1, 2] },
    ];
    const wesels: StationWeselSpec[] = [
      { id: 'W1A', end: 'left', kind: 'turnout', fromSlot: -0.5, toSlot: -1.5, targetTrackNo: 5, targetLabel: 'V' },
      { id: 'W1B', end: 'right', kind: 'turnout', fromSlot: -0.5, toSlot: -1.5, targetTrackNo: 5, targetLabel: 'V' },
      { id: 'W2A', end: 'left', kind: 'scissor_upper', fromSlot: -0.5, toSlot: 0.5 },
      { id: 'W3A', end: 'left', kind: 'scissor_lower', fromSlot: 0.5, toSlot: -0.5 },
      { id: 'W4A', end: 'right', kind: 'scissor_upper', fromSlot: -0.5, toSlot: 0.5 },
      { id: 'W5A', end: 'right', kind: 'scissor_lower', fromSlot: 0.5, toSlot: -0.5 },
      // South Tangerang scissor crossover (I <-> II) toward Grogol/Tangerang (`right` = south throat)
      { id: 'W6A', end: 'right', kind: 'scissor_upper', fromSlot: 1.5, toSlot: 2.5 },
      { id: 'W7A', end: 'right', kind: 'scissor_lower', fromSlot: 2.5, toSlot: 1.5 },
      // Small curved turnout connectors (wesel belok kecil) linking Tangerang (II) <-> BOTH Angke (North/left) & Tanah Abang (South/right)!
      { id: 'W8A', end: 'left', kind: 'turnout', fromSlot: 0.5, toSlot: 1.5, targetTrackNo: 2, targetLabel: 'II' },
      { id: 'W8B', end: 'right', kind: 'turnout', fromSlot: 0.5, toSlot: 1.5, targetTrackNo: 2, targetLabel: 'II' },
    ];
    return {
      id: `${station.id}_du_hub_5j`,
      stationId: station.id,
      variant: 'du_hub_5j',
      verification,
      isDoubleTrack: true,
      mainlineCount: 2,
      tracks,
      platforms,
      wesels,
    };
  }

  // 0J. Special Case: Stasiun Kampung Bandan (`KPB`) — Authentic 2-Level Crossing Station!
  // - Ground Level (Tingkat Bawah, 6 tracks `I–VI`, 2 platforms):
  //   - I–III (-3.5, -2.5, -1.5): Emplasemen / Stabling kereta
  //   - IV–V (-0.5, +0.5): Sepur lurus ganda Pasar Senen (`SEG_KPB_RJW`) <-> Angke (`SEG_KPB_AK`)
  //   - VI (+1.5): Sepur belok bawah
  // - Upper Level (Tingkat Atas / Layang, 2 tracks `VII–VIII`, 2 platforms):
  //   - VII–VIII (-0.5, +0.5): Kereta arah Jakarta Kota (`SEG_JAKK_KPB`) <-> Tanjung Priok (`SEG_KPB_AC`)
  if (override?.variant === 'kpb_multilevel' && isDoubleTrack) {
    const groundTracks: StationTrackSpec[] = [
      { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -3.5, connectsAt: 'both', parentSlotIndex: -2.5 },
      { trackNo: 2, label: 'II', role: 'passing_loop', slotIndex: -2.5, connectsAt: 'both', parentSlotIndex: -1.5 },
      { trackNo: 3, label: 'III', role: 'passing_loop', slotIndex: -1.5, connectsAt: 'both', parentSlotIndex: -0.5 },
      { trackNo: 4, label: 'IV', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
      { trackNo: 5, label: 'V', role: 'mainline', slotIndex: 0.5, connectsAt: 'both' },
      { trackNo: 6, label: 'VI', role: 'passing_loop', slotIndex: 1.5, connectsAt: 'both', parentSlotIndex: 0.5 },
    ];
    const groundPlatforms: StationPlatformSpec[] = [
      { id: 'PERON_BAWAH_1', kind: 'island', slotCenter: -1.0, widthFactor: 0.50, servesTracks: [3, 4] },
      { id: 'PERON_BAWAH_2', kind: 'island', slotCenter: 1.0, widthFactor: 0.50, servesTracks: [5, 6] },
    ];
    const upperTracks: StationTrackSpec[] = [
      { trackNo: 7, label: 'VII', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
      { trackNo: 8, label: 'VIII', role: 'mainline', slotIndex: 0.5, connectsAt: 'both' },
    ];
    const upperPlatforms: StationPlatformSpec[] = [
      { id: 'PERON_ATAS_1', kind: 'side', slotCenter: -1.08, widthFactor: 0.44, servesTracks: [7] },
      { id: 'PERON_ATAS_2', kind: 'side', slotCenter: 1.08, widthFactor: 0.44, servesTracks: [8] },
    ];
    return {
      id: `${station.id}_kpb_multilevel`,
      stationId: station.id,
      variant: 'kpb_multilevel',
      verification,
      isDoubleTrack: true,
      mainlineCount: 2,
      tracks: groundTracks,
      platforms: groundPlatforms,
      wesels: buildWeselsFromTracks(groundTracks, true, true),
      upperDeck: {
        label: 'LT. 2 ATAS (JAKK–PRIOK)',
        segmentIds: ['SEG_JAKK_KPB', 'SEG_KPB_AC'],
        gambirGroundRamp: false,
        tracks: upperTracks,
        platforms: upperPlatforms,
        wesels: [
          { id: 'U_S1', end: 'left', kind: 'scissor_upper', fromSlot: -0.5, toSlot: 0.5 },
          { id: 'U_S2', end: 'left', kind: 'scissor_lower', fromSlot: 0.5, toSlot: -0.5 },
          { id: 'U_S3', end: 'right', kind: 'scissor_upper', fromSlot: -0.5, toSlot: 0.5 },
          { id: 'U_S4', end: 'right', kind: 'scissor_lower', fromSlot: 0.5, toSlot: -0.5 },
        ],
      },
    };
  }

  // 0D. Special Case: Bekasi – Cikarang Double-Track 4-Track Small Stations (`BKST, TB, CIT, MTM`):
  // - 2 island platforms, each serving 2 tracks: PERON_1 [I, II] (Westbound) & PERON_2 [III, IV] (Eastbound)!
  // - Mainline II (-0.5) branches to side loop I (-1.5); Mainline III (+0.5) branches to side loop IV (+1.5)!
  // - When KRL is overtaken by KA Jarak Jauh, KRL diverts into side loop I / IV while KAJJ passes straight on II / III!
  if (override?.variant === 'bks_ckr_4j' && isDoubleTrack) {
    const tracks: StationTrackSpec[] = [
      { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -1.5, connectsAt: 'both', parentSlotIndex: -0.5 },
      { trackNo: 2, label: 'II', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
      { trackNo: 3, label: 'III', role: 'mainline', slotIndex: 0.5, connectsAt: 'both' },
      { trackNo: 4, label: 'IV', role: 'passing_loop', slotIndex: 1.5, connectsAt: 'both', parentSlotIndex: 0.5 },
    ];
    const platforms: StationPlatformSpec[] = [
      { id: 'PERON_1', kind: 'island', slotCenter: -1.0, widthFactor: 0.54, servesTracks: [1, 2] },
      { id: 'PERON_2', kind: 'island', slotCenter: 1.0, widthFactor: 0.54, servesTracks: [3, 4] },
    ];
    return {
      id: `${station.id}_bks_ckr_4j`,
      stationId: station.id,
      variant: 'bks_ckr_4j',
      verification,
      isDoubleTrack: true,
      mainlineCount: 2,
      tracks,
      platforms,
      wesels: buildWeselsFromTracks(tracks, true, false),
    };
  }

  // 0E. Special Case: Stasiun Bekasi (`BKS`) — 8 Tracks (North -> South), DDT 4-Track West <-> Double-Track East!
  // - Jalur I–IV (North, 2 main platforms): KA Jarak Jauh (`II, III` straight LS mainlines at exact -0.54, -0.18!)
  // - Jalur V–VI (South-West KRL): KRL arah Jatinegara (V throatLeft = +0.18 matching DDT South Rail 3; East merges into III!)
  // - Jalur VII–VIII (South-East KRL): KRL arah Cikarang (VII throatLeft = +0.54 matching DDT South Rail 4; East merges into V!)
  if (override?.variant === 'bks_ddt_hub_8j' && isDoubleTrack) {
    const tracks: StationTrackSpec[] = [
      { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -2.5, connectsAt: 'both', parentSlotIndex: -1.5 },
      { trackNo: 2, label: 'II', role: 'mainline', slotIndex: -1.5, connectsAt: 'both' },
      { trackNo: 3, label: 'III', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
      { trackNo: 4, label: 'IV', role: 'passing_loop', slotIndex: 0.5, connectsAt: 'both', parentSlotIndex: -0.5 },
      {
        trackNo: 5,
        label: 'V',
        role: 'mainline',
        slotIndex: 1.5,
        connectsAt: 'both',
        throatLeftSlotIndex: 0.5,
        throatRightSlotIndex: -0.5,
        splayFromInnerThroat: true,
      },
      { trackNo: 6, label: 'VI', role: 'passing_loop', slotIndex: 2.5, connectsAt: 'both', parentSlotIndex: 1.5 },
      {
        trackNo: 7,
        label: 'VII',
        role: 'mainline',
        slotIndex: 3.5,
        connectsAt: 'both',
        throatLeftSlotIndex: 1.5,
        throatRightSlotIndex: -0.5,
        splayFromInnerThroat: true,
      },
      { trackNo: 8, label: 'VIII', role: 'stabling_siding', slotIndex: 4.5, connectsAt: 'both', parentSlotIndex: 3.5 },
    ];
    const platforms: StationPlatformSpec[] = [
      { id: 'PERON_KAJJ_1', kind: 'island', slotCenter: -2.0, widthFactor: 0.54, servesTracks: [1, 2] },
      { id: 'PERON_KAJJ_2', kind: 'island', slotCenter: 0.0, widthFactor: 0.54, servesTracks: [3, 4] },
      { id: 'PERON_KRL_JNG', kind: 'island', slotCenter: 2.0, widthFactor: 0.54, servesTracks: [5, 6] },
      { id: 'PERON_KRL_CKR', kind: 'side', slotCenter: 4.0, widthFactor: 0.54, servesTracks: [7] },
    ];
    const wesels: StationWeselSpec[] = [
      // KAJJ turnouts (I <-> II, IV <-> III)
      { id: 'W1A', end: 'left', kind: 'turnout', fromSlot: -1.5, toSlot: -2.5, targetTrackNo: 1, targetLabel: 'I' },
      { id: 'W1B', end: 'right', kind: 'turnout', fromSlot: -1.5, toSlot: -2.5, targetTrackNo: 1, targetLabel: 'I' },
      { id: 'W2A', end: 'left', kind: 'turnout', fromSlot: -0.5, toSlot: 0.5, targetTrackNo: 4, targetLabel: 'IV' },
      { id: 'W2B', end: 'right', kind: 'turnout', fromSlot: -0.5, toSlot: 0.5, targetTrackNo: 4, targetLabel: 'IV' },
      // KRL turnouts (VI <-> V, VIII <-> VII)
      { id: 'W3A', end: 'left', kind: 'turnout', fromSlot: 1.5, toSlot: 2.5, targetTrackNo: 6, targetLabel: 'VI' },
      { id: 'W3B', end: 'right', kind: 'turnout', fromSlot: 1.5, toSlot: 2.5, targetTrackNo: 6, targetLabel: 'VI' },
      { id: 'W4A', end: 'left', kind: 'turnout', fromSlot: 3.5, toSlot: 4.5, targetTrackNo: 8, targetLabel: 'VIII' },
      { id: 'W4B', end: 'right', kind: 'turnout', fromSlot: 3.5, toSlot: 4.5, targetTrackNo: 8, targetLabel: 'VIII' },
      // KAJJ scissor crossover on mainlines II <-> III
      { id: 'W5A', end: 'left', kind: 'scissor_upper', fromSlot: -1.5, toSlot: -0.5 },
      { id: 'W6A', end: 'left', kind: 'scissor_lower', fromSlot: -0.5, toSlot: -1.5 },
      { id: 'W7A', end: 'right', kind: 'scissor_upper', fromSlot: -1.5, toSlot: -0.5 },
      { id: 'W8A', end: 'right', kind: 'scissor_lower', fromSlot: -0.5, toSlot: -1.5 },
    ];
    return {
      id: `${station.id}_bks_ddt_hub_8j`,
      stationId: station.id,
      variant: 'bks_ddt_hub_8j',
      verification,
      isDoubleTrack: true,
      mainlineCount: 2,
      tracks,
      platforms,
      wesels,
    };
  }

  // 0F. Special Case: Stasiun Cikarang (`CKR`) — 8 Tracks Branching Cleanly from Double Track (`SEG_MTM_CKR` <-> `SEG_CKR_LMB`)!
  // - Jalur I–IV (North): KA Jarak Jauh (`II = -0.18` & `III = +0.18` dead-straight LS mainlines; `I` & `IV` boarding loops!)
  // - Jalur V–VIII (South): 4 KRL tracks branching smoothly off the West double track approach (`III -> IV -> V -> VI -> VII -> VIII`)!
  if (override?.variant === 'ckr_hub_8j' && isDoubleTrack) {
    const tracks: StationTrackSpec[] = [
      { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -1.5, connectsAt: 'both', parentSlotIndex: -0.5 },
      { trackNo: 2, label: 'II', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
      { trackNo: 3, label: 'III', role: 'mainline', slotIndex: 0.5, connectsAt: 'both' },
      { trackNo: 4, label: 'IV', role: 'passing_loop', slotIndex: 1.5, connectsAt: 'both', parentSlotIndex: 0.5 },
      { trackNo: 5, label: 'V', role: 'passing_loop', slotIndex: 2.5, connectsAt: 'left', parentSlotIndex: 1.5 },
      { trackNo: 6, label: 'VI', role: 'passing_loop', slotIndex: 3.5, connectsAt: 'left', parentSlotIndex: 2.5 },
      { trackNo: 7, label: 'VII', role: 'passing_loop', slotIndex: 4.5, connectsAt: 'left', parentSlotIndex: 3.5 },
      { trackNo: 8, label: 'VIII', role: 'passing_loop', slotIndex: 5.5, connectsAt: 'left', parentSlotIndex: 4.5 },
    ];
    const platforms: StationPlatformSpec[] = [
      { id: 'PERON_KAJJ_1', kind: 'island', slotCenter: -1.0, widthFactor: 0.54, servesTracks: [1, 2] },
      { id: 'PERON_KAJJ_2', kind: 'island', slotCenter: 1.0, widthFactor: 0.54, servesTracks: [3, 4] },
      { id: 'PERON_KRL_1', kind: 'island', slotCenter: 3.0, widthFactor: 0.54, servesTracks: [5, 6] },
      { id: 'PERON_KRL_2', kind: 'island', slotCenter: 5.0, widthFactor: 0.54, servesTracks: [7, 8] },
    ];
    return {
      id: `${station.id}_ckr_hub_8j`,
      stationId: station.id,
      variant: 'ckr_hub_8j',
      verification,
      isDoubleTrack: true,
      mainlineCount: 2,
      tracks,
      platforms,
      wesels: buildWeselsFromTracks(tracks, true, true),
    };
  }

  // 0B. Special Case: Stasiun Manggarai Sentral (`MRI`) — Authentic 2-Level Elevated Hub!
  // - Ground Level (Tingkat Dasar, 6 tracks ordered North -> South):
  //   - I–II (-2.5, -1.5, North): Jatinegara <-> Gambir (via descending north ramp `WESEL GMR->LT.1`)
  //   - III–IV (-0.5, +0.5, Center): Sepur lurus ganda Jatinegara (`SEG_MRI_MTR`) <-> Tanah Abang (`SEG_SUD_MRI`)
  //   - V–VI (+1.5, +2.5, South): Tanah Abang (`SEG_SUD_MRI`) <-> Bogor (`SEG_MRI_TEB` / `SEG_MRI_BKD`)
  // - Upper Level (Tingkat Atas / Layang, 4 tracks & 2 platforms, Left/West -> Right/East):
  //   - Track 7 (L1, -1.5) & Track 8 (L2, -0.5 mainline): Arah **Bogor** (`PERON_L2_BOGOR` between L1 & L2)
  //   - Track 9 (L3, +0.5 mainline) & Track 10 (L4, +1.5): Arah **Jakarta Kota** (`PERON_L2_JAKK` between L3 & L4)
  //   (Center straight double track L2 & L3 flanked by 2 platforms with 1 extra track outside each platform!)
  // - South Side (`bottom`): Depo Manggarai (`DEPO MRI`) + Balai Yasa Manggarai (`BY MRI`) unified in 1 complex!
  if (override?.variant === 'manggarai_multilevel' && isDoubleTrack) {
    const groundTracks: StationTrackSpec[] = [
      { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -2.5, connectsAt: 'both', parentSlotIndex: -1.5 },
      { trackNo: 2, label: 'II', role: 'passing_loop', slotIndex: -1.5, connectsAt: 'both', parentSlotIndex: -0.5 },
      { trackNo: 3, label: 'III', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
      { trackNo: 4, label: 'IV', role: 'mainline', slotIndex: 0.5, connectsAt: 'both' },
      { trackNo: 5, label: 'V', role: 'passing_loop', slotIndex: 1.5, connectsAt: 'both', parentSlotIndex: 0.5 },
      { trackNo: 6, label: 'VI', role: 'passing_loop', slotIndex: 2.5, connectsAt: 'both', parentSlotIndex: 1.5 },
    ];

    const groundPlatforms: StationPlatformSpec[] = [
      { id: 'PERON_L1_UTARA', kind: 'island', slotCenter: -2.0, widthFactor: 0.52, servesTracks: [1, 2] },
      { id: 'PERON_L1_TENGAH', kind: 'island', slotCenter: 0.0, widthFactor: 0.52, servesTracks: [3, 4] },
      { id: 'PERON_L1_SELATAN', kind: 'island', slotCenter: 2.0, widthFactor: 0.52, servesTracks: [5, 6] },
    ];

    // Elevated Upper Deck (Tingkat Atas / Layang — Jakarta Kota <-> Bogor):
    // 4 tracks & 2 platforms: [L1] | PERON 1 | [L2 straight] [L3 straight] | PERON 2 | [L4]
    const upperTracks: StationTrackSpec[] = [
      { trackNo: 7, label: 'L1', role: 'passing_loop', slotIndex: -1.5, connectsAt: 'both', parentSlotIndex: -0.5 },
      { trackNo: 8, label: 'L2', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
      { trackNo: 9, label: 'L3', role: 'mainline', slotIndex: 0.5, connectsAt: 'both' },
      { trackNo: 10, label: 'L4', role: 'passing_loop', slotIndex: 1.5, connectsAt: 'both', parentSlotIndex: 0.5 },
    ];
    const upperPlatforms: StationPlatformSpec[] = [
      { id: 'PERON_L2_BOGOR', kind: 'island', slotCenter: -1.0, widthFactor: 0.50, servesTracks: [7, 8] },
      { id: 'PERON_L2_JAKK', kind: 'island', slotCenter: 1.0, widthFactor: 0.50, servesTracks: [9, 10] },
    ];

    return {
      id: `${station.id}_manggarai_multilevel`,
      stationId: station.id,
      variant: 'manggarai_multilevel',
      verification,
      isDoubleTrack: true,
      mainlineCount: 2,
      tracks: groundTracks,
      platforms: groundPlatforms,
      wesels: buildWeselsFromTracks(groundTracks, true, true),
      upperDeck: {
        label: 'LT. 2 LAYANG (JAKARTA–BOGOR)',
        segmentIds: ['SEG_CKI_MRI', 'SEG_MRI_TEB'],
        gambirGroundRamp: true,
        tracks: upperTracks,
        platforms: upperPlatforms,
        wesels: buildWeselsFromTracks(upperTracks, true, true),
      },
    };
  }

  // 1. Special Case: Malang Kota Baru (`ML`) — 4-Track Passenger Plan (Integrated Depo attached uniformly below!)
  if (override?.variant === 'malang_integrated_depot') {
    const passengerCount = Math.max(4, Math.min(6, logicalPlatformCount));
    const map = getStationMainlineMapping(passengerCount, isDoubleTrack);
    const tracks: StationTrackSpec[] = [];
    const platforms: StationPlatformSpec[] = [];

    if (isDoubleTrack) {
      const slotByTrack = new Map<number, number>([
        [map.negMainTrack, -0.5],
        [map.posMainTrack, 0.5],
      ]);
      map.negSideTracks.forEach((tn, idx) => slotByTrack.set(tn, -0.5 - (idx + 1)));
      map.posSideTracks.forEach((tn, idx) => slotByTrack.set(tn, 0.5 + (idx + 1)));
      for (let tn = 1; tn <= passengerCount; tn++) {
        const isMain = map.mainlineTracks.includes(tn);
        const slot = slotByTrack.get(tn) ?? 0;
        const parentSlot = isMain ? undefined : slot < 0 ? slot + 1 : slot - 1;
        tracks.push({
          trackNo: tn,
          label: toRomanNumeral(tn),
          role: isMain ? 'mainline' : 'passing_loop',
          slotIndex: slot,
          connectsAt: 'both',
          parentSlotIndex: parentSlot,
        });
      }
      tracks.sort((a, b) => a.slotIndex - b.slotIndex);
      for (let i = 0; i + 1 < tracks.length; i += 2) {
        const a = tracks[i];
        const b = tracks[i + 1];
        const served = [a.trackNo, b.trackNo].filter((n): n is number => typeof n === 'number');
        if (served.length > 0) {
          platforms.push({
            id: `PERON_${i / 2 + 1}`,
            kind: 'island',
            slotCenter: (a.slotIndex + b.slotIndex) * 0.5,
            widthFactor: 0.54,
            servesTracks: served,
          });
        }
      }
    } else {
      tracks.push(
        { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
        { trackNo: 2, label: 'II', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
        { trackNo: 3, label: 'III', role: 'passing_loop', slotIndex: 1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
        {
          ...(logicalPlatformCount >= 4 ? { trackNo: 4 } : {}),
          label: 'IV',
          role: 'passing_loop',
          slotIndex: 2.0,
          connectsAt: 'both',
          parentSlotIndex: 1.0,
        }
      );
      platforms.push(
        { id: 'PERON_1', kind: 'island', slotCenter: -0.5, widthFactor: 0.54, servesTracks: [1, 2] },
        { id: 'PERON_2', kind: 'side', slotCenter: 1.44, widthFactor: 0.40, servesTracks: [3] }
      );
    }

    return {
      id: `${station.id}_malang_depo`,
      stationId: station.id,
      variant: 'malang_integrated_depot',
      verification,
      isDoubleTrack,
      mainlineCount: isDoubleTrack ? 2 : 1,
      tracks,
      platforms,
      wesels: buildWeselsFromTracks(tracks, isDoubleTrack, isDoubleTrack),
    };
  }

  // 2. Double-Track Stations (Continuous Parallel Mainlines ALWAYS at -0.5 and +0.5!)
  if (isDoubleTrack) {
    // Jabodetabek KRL small double-track commuter halts (especially Jakarta Kota – Bogor):
    // Strictly 2 straight main tracks ONLY (no side passing loops!), with either island or outer side PERONs!
    if (station.stationClass === 'kecil' && JABODETABEK_KRL_2J_STATIONS.has(station.id)) {
      const style: 'island' | 'side' =
        override?.doubleTrackPlatformStyle ?? (h % 2 === 0 ? 'island' : 'side');
      const variant: StationLayoutVariantId = style === 'side' ? 'double_side_2j' : 'double_island_2j';
      const tracks: StationTrackSpec[] = [
        { trackNo: 1, label: 'I', role: 'mainline', slotIndex: -0.5, connectsAt: 'both' },
        { trackNo: 2, label: 'II', role: 'mainline', slotIndex: 0.5, connectsAt: 'both' },
      ];
      const platforms: StationPlatformSpec[] =
        style === 'side'
          ? [
              { id: 'PERON_1', kind: 'side', slotCenter: -0.98, widthFactor: 0.44, servesTracks: [1] },
              { id: 'PERON_2', kind: 'side', slotCenter: 0.98, widthFactor: 0.44, servesTracks: [2] },
            ]
          : [
              { id: 'PERON_1', kind: 'island', slotCenter: 0.0, widthFactor: 0.54, servesTracks: [1, 2] },
            ];
      return {
        id: `${station.id}_${variant}`,
        stationId: station.id,
        variant,
        verification,
        isDoubleTrack: true,
        mainlineCount: 2,
        tracks,
        platforms,
        wesels: buildWeselsFromTracks(tracks, true, false),
      };
    }

    // Other small double-track stations outside Jabodetabek KRL 2J halts: >= 4 emplasemen tracks!
    if (station.stationClass === 'kecil') {
      const visualCount = Math.max(4, Math.min(6, logicalPlatformCount));
      const logicalTracks = Math.max(2, Math.min(visualCount, logicalPlatformCount));
      const map = getStationMainlineMapping(logicalTracks, true);
      const style: 'island' | 'side' =
        override?.doubleTrackPlatformStyle ?? (h % 2 === 0 ? 'island' : 'side');
      const useOneSide =
        override?.variant === 'double_small_oneside_4j' ||
        (!override?.variant && !override?.doubleTrackPlatformStyle && h % 3 === 2);

      const tracks: StationTrackSpec[] = [
        {
          trackNo: map.negMainTrack,
          label: toRomanNumeral(map.negMainTrack),
          role: 'mainline',
          slotIndex: -0.5,
          connectsAt: 'both',
        },
        {
          trackNo: map.posMainTrack,
          label: toRomanNumeral(map.posMainTrack),
          role: 'mainline',
          slotIndex: 0.5,
          connectsAt: 'both',
        },
      ];

      // Build side passing loop pool (first logical side tracks, then extra emplasemen loops to reach visualCount >= 4)
      const sideEntries: Array<{ trackNo?: number; label: string }> = [];
      const usedNums = new Set<number>(map.mainlineTracks);
      for (const tn of [...map.negSideTracks, ...map.posSideTracks]) {
        sideEntries.push({ trackNo: tn, label: toRomanNumeral(tn) });
        usedNums.add(tn);
      }
      let nextLabelNo = 1;
      while (tracks.length + sideEntries.length < visualCount) {
        while (usedNums.has(nextLabelNo)) nextLabelNo++;
        sideEntries.push({ label: toRomanNumeral(nextLabelNo) });
        usedNums.add(nextLabelNo);
        nextLabelNo++;
      }

      if (useOneSide) {
        // Kiri-kiri formation: all side loops stacked on left/top (-1.5, -2.5, ...)
        sideEntries.forEach((entry, idx) => {
          const slot = -0.5 - (idx + 1);
          tracks.push({
            ...entry,
            role: 'passing_loop',
            slotIndex: slot,
            connectsAt: 'both',
            parentSlotIndex: slot + 1,
          });
        });
      } else {
        // Kiri-kanan bilateral formation: balanced loops on both sides (-1.5, +1.5, ...)
        let negDepth = 0;
        let posDepth = 0;
        sideEntries.forEach((entry, idx) => {
          if (idx % 2 === 0) {
            negDepth++;
            const slot = -0.5 - negDepth;
            tracks.push({
              ...entry,
              role: 'passing_loop',
              slotIndex: slot,
              connectsAt: 'both',
              parentSlotIndex: slot + 1,
            });
          } else {
            posDepth++;
            const slot = 0.5 + posDepth;
            tracks.push({
              ...entry,
              role: 'passing_loop',
              slotIndex: slot,
              connectsAt: 'both',
              parentSlotIndex: slot - 1,
            });
          }
        });
      }

      tracks.sort((a, b) => a.slotIndex - b.slotIndex);

      const platforms: StationPlatformSpec[] = [];
      let variant: StationLayoutVariantId;
      if (useOneSide) {
        variant = 'double_small_oneside_4j';
        platforms.push({
          id: 'PERON_1',
          kind: 'island',
          slotCenter: 0,
          widthFactor: 0.52,
          servesTracks: [map.negMainTrack, map.posMainTrack],
        });
      } else if (style === 'side') {
        variant = 'double_small_side_4j';
        const minSlot = Math.min(...tracks.map((t) => t.slotIndex));
        const maxSlot = Math.max(...tracks.map((t) => t.slotIndex));
        platforms.push(
          {
            id: 'PERON_1',
            kind: 'side',
            slotCenter: minSlot - 0.48,
            widthFactor: 0.42,
            servesTracks: [map.negMainTrack],
          },
          {
            id: 'PERON_2',
            kind: 'side',
            slotCenter: maxSlot + 0.48,
            widthFactor: 0.42,
            servesTracks: [map.posMainTrack],
          }
        );
      } else {
        variant = 'double_small_island_4j';
        platforms.push({
          id: 'PERON_1',
          kind: 'island',
          slotCenter: 0,
          widthFactor: 0.52,
          servesTracks: [map.negMainTrack, map.posMainTrack],
        });
      }

      return {
        id: `${station.id}_${variant}`,
        stationId: station.id,
        variant,
        verification,
        isDoubleTrack: true,
        mainlineCount: 2,
        tracks,
        platforms,
        wesels: buildWeselsFromTracks(tracks, true, true),
      };
    }

    // Menengah (5..8 tracks) & Besar (6..12 tracks, the same total as the 3D model)
    const explicitFixedCount =
      override?.variant === 'double_hub_4j'
        ? 4
        : override?.variant === 'double_hub_5j'
          ? 5
          : override?.variant === 'double_hub_6j'
            ? 6
            : null;
    const visualCount =
      explicitFixedCount !== null
        ? explicitFixedCount
        : station.stationClass === 'besar'
          ? Math.max(4, Math.min(12, logicalPlatformCount))
          : Math.max(5, Math.min(8, logicalPlatformCount));
    const logicalTracks = Math.max(2, Math.min(visualCount, logicalPlatformCount));
    const map = getStationMainlineMapping(logicalTracks, true);

    const tracks: StationTrackSpec[] = [
      {
        trackNo: map.negMainTrack,
        label: toRomanNumeral(map.negMainTrack),
        role: 'mainline',
        slotIndex: -0.5,
        connectsAt: 'both',
      },
      {
        trackNo: map.posMainTrack,
        label: toRomanNumeral(map.posMainTrack),
        role: 'mainline',
        slotIndex: 0.5,
        connectsAt: 'both',
      },
    ];

    const negEntries: Array<{ trackNo?: number; label: string }> = map.negSideTracks.map((tn) => ({
      trackNo: tn,
      label: toRomanNumeral(tn),
    }));
    const posEntries: Array<{ trackNo?: number; label: string }> = map.posSideTracks.map((tn) => ({
      trackNo: tn,
      label: toRomanNumeral(tn),
    }));

    // Rebalance overflow posSideTracks so medium stations stay symmetric. Besar hubs keep I, II, III, ... in the
    // same order as their 3D model.
    while (station.stationClass !== 'besar' && posEntries.length > negEntries.length + 1) {
      const moved = posEntries.pop()!;
      negEntries.push(moved);
    }

    // Pad with extra connected passing loops until the class minimum is met
    const usedNums = new Set<number>([
      ...map.mainlineTracks,
      ...map.negSideTracks,
      ...map.posSideTracks,
    ]);
    let nextLabelNo = 1;
    while (2 + negEntries.length + posEntries.length < visualCount) {
      while (usedNums.has(nextLabelNo)) nextLabelNo++;
      const entry = { label: toRomanNumeral(nextLabelNo) };
      usedNums.add(nextLabelNo);
      nextLabelNo++;
      if (negEntries.length <= posEntries.length) {
        negEntries.push(entry);
      } else {
        posEntries.push(entry);
      }
    }

    negEntries.forEach((entry, idx) => {
      const slot = -0.5 - (idx + 1);
      tracks.push({
        ...entry,
        role: hubSideTrackRole(station.id, entry.trackNo),
        slotIndex: slot,
        connectsAt: 'both',
        parentSlotIndex: slot + 1,
      });
    });
    posEntries.forEach((entry, idx) => {
      const slot = 0.5 + (idx + 1);
      tracks.push({
        ...entry,
        role: hubSideTrackRole(station.id, entry.trackNo),
        slotIndex: slot,
        connectsAt: 'both',
        parentSlotIndex: slot - 1,
      });
    });

    tracks.sort((a, b) => a.slotIndex - b.slotIndex);

    const platforms = buildHubPlatforms(station, tracks);
    const variant: StationLayoutVariantId =
      visualCount >= 8
        ? 'double_hub_8j'
        : visualCount === 6
          ? 'double_hub_6j'
          : visualCount === 5
            ? 'double_hub_5j'
            : 'double_hub_4j';

    // Optional dead-end stabling siding on configured hubs
    if (override?.includeDeadEndStub) {
      const topSlot = Math.min(...tracks.map((t) => t.slotIndex));
      tracks.push({
        label: 'B1',
        role: 'dead_end',
        slotIndex: topSlot - 0.95,
        connectsAt: override.includeDeadEndStub,
        parentSlotIndex: topSlot,
        lengthFactor: 0.72,
      });
    }

    return {
      id: `${station.id}_${variant}`,
      stationId: station.id,
      variant,
      verification,
      isDoubleTrack: true,
      mainlineCount: 2,
      tracks,
      platforms,
      wesels: buildWeselsFromTracks(tracks, true, true),
    };
  }

  // 3. Single-Track Stations (Straight Mainline ALWAYS at 0.0!)
  // Small single-track stations: ALWAYS 1 mainline + 3 side passing loops (= 4 emplasemen tracks!)
  // in either bilateral kiri-kanan (`small_bilateral_4j`) or one-side kiri-kiri (`small_oneside_multi_4j`)!
  if (station.stationClass === 'kecil') {
    const chosenVariant: StationLayoutVariantId =
      override?.variant === 'small_oneside_multi_4j' || override?.variant === 'small_bilateral_4j'
        ? override.variant
        : h % 2 === 0
          ? 'small_bilateral_4j'
          : 'small_oneside_multi_4j';

    if (chosenVariant === 'small_oneside_multi_4j') {
      // Kiri-kiri formation: 1 mainline (0.0) + 3 passing loops on the left side (-1, -2, -3), ALL rejoining at both ends!
      const tracks: StationTrackSpec[] =
        logicalPlatformCount <= 2
          ? [
              { trackNo: 1, label: 'I', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
              { trackNo: 2, label: 'II', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { label: 'III', role: 'passing_loop', slotIndex: -2.0, connectsAt: 'both', parentSlotIndex: -1.0 },
              { label: 'IV', role: 'passing_loop', slotIndex: -3.0, connectsAt: 'both', parentSlotIndex: -2.0 },
            ]
          : [
              { trackNo: 2, label: 'II', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
              { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { trackNo: 3, label: 'III', role: 'passing_loop', slotIndex: -2.0, connectsAt: 'both', parentSlotIndex: -1.0 },
              { label: 'IV', role: 'passing_loop', slotIndex: -3.0, connectsAt: 'both', parentSlotIndex: -2.0 },
            ];

      // Optional dead-end stabling/parking stub on configured stations
      const stubEnd = override?.includeDeadEndStub;
      if (stubEnd) {
        tracks.push({
          label: 'B1',
          role: 'dead_end',
          slotIndex: 0.95,
          connectsAt: stubEnd,
          parentSlotIndex: 0.0,
          lengthFactor: 0.72,
        });
      }

      tracks.sort((a, b) => a.slotIndex - b.slotIndex);
      const platforms: StationPlatformSpec[] = [
        { id: 'PERON_1', kind: 'island', slotCenter: -0.5, widthFactor: 0.54, servesTracks: [1, 2] },
      ];
      return {
        id: `${station.id}_small_oneside_multi_4j`,
        stationId: station.id,
        variant: 'small_oneside_multi_4j',
        verification,
        isDoubleTrack: false,
        mainlineCount: 1,
        tracks,
        platforms,
        wesels: buildWeselsFromTracks(tracks, false, false),
      };
    }

    // Kiri-kanan bilateral formation (`small_bilateral_4j`):
    // 1 straight mainline (0.0) + 3 passing loops across BOTH sides (either 2 left + 1 right OR 1 left + 2 right),
    // ALL rejoining the mainline cleanly via ladder wesels at both ends!
    const twoOnLeft = h % 2 === 0;
    const tracks: StationTrackSpec[] =
      logicalPlatformCount <= 2
        ? twoOnLeft
          ? [
              { label: 'IV', role: 'passing_loop', slotIndex: -2.0, connectsAt: 'both', parentSlotIndex: -1.0 },
              { label: 'III', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { trackNo: 1, label: 'I', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
              { trackNo: 2, label: 'II', role: 'passing_loop', slotIndex: 1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
            ]
          : [
              { label: 'III', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { trackNo: 1, label: 'I', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
              { trackNo: 2, label: 'II', role: 'passing_loop', slotIndex: 1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { label: 'IV', role: 'passing_loop', slotIndex: 2.0, connectsAt: 'both', parentSlotIndex: 1.0 },
            ]
        : twoOnLeft
          ? [
              { label: 'IV', role: 'passing_loop', slotIndex: -2.0, connectsAt: 'both', parentSlotIndex: -1.0 },
              { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { trackNo: 2, label: 'II', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
              { trackNo: 3, label: 'III', role: 'passing_loop', slotIndex: 1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
            ]
          : [
              { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { trackNo: 2, label: 'II', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
              { trackNo: 3, label: 'III', role: 'passing_loop', slotIndex: 1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { label: 'IV', role: 'passing_loop', slotIndex: 2.0, connectsAt: 'both', parentSlotIndex: 1.0 },
            ];

    tracks.sort((a, b) => a.slotIndex - b.slotIndex);
    const platforms: StationPlatformSpec[] = [
      {
        id: 'PERON_1',
        kind: 'island',
        slotCenter: logicalPlatformCount <= 2 ? 0.5 : -0.5,
        widthFactor: 0.54,
        servesTracks: [1, 2],
      },
    ];
    return {
      id: `${station.id}_small_bilateral_4j`,
      stationId: station.id,
      variant: 'small_bilateral_4j',
      verification,
      isDoubleTrack: false,
      mainlineCount: 1,
      tracks,
      platforms,
      wesels: buildWeselsFromTracks(tracks, false, false),
    };
  }

  // Single-track Menengah (4..6J) & Besar (6..12J, the same total as the 3D model)
  const visualCount =
    station.stationClass === 'besar'
      ? Math.max(4, Math.min(12, logicalPlatformCount))
      : Math.max(4, Math.min(6, logicalPlatformCount));
  const logicalTracks = Math.max(2, Math.min(visualCount, logicalPlatformCount));
  const map = getStationMainlineMapping(logicalTracks, false);

  const tracks: StationTrackSpec[] = [
    {
      trackNo: map.posMainTrack,
      label: toRomanNumeral(map.posMainTrack),
      role: 'mainline',
      slotIndex: 0.0,
      connectsAt: 'both',
    },
  ];

  const negEntries: Array<{ trackNo?: number; label: string }> = map.negSideTracks.map((tn) => ({
    trackNo: tn,
    label: toRomanNumeral(tn),
  }));
  const posEntries: Array<{ trackNo?: number; label: string }> = map.posSideTracks.map((tn) => ({
    trackNo: tn,
    label: toRomanNumeral(tn),
  }));

  while (station.stationClass !== 'besar' && posEntries.length > negEntries.length + 1) {
    const moved = posEntries.pop()!;
    negEntries.push(moved);
  }

  const usedNums = new Set<number>([
    ...map.mainlineTracks,
    ...map.negSideTracks,
    ...map.posSideTracks,
  ]);
  let nextLabelNo = 1;
  while (1 + negEntries.length + posEntries.length < visualCount) {
    while (usedNums.has(nextLabelNo)) nextLabelNo++;
    const entry = { label: toRomanNumeral(nextLabelNo) };
    usedNums.add(nextLabelNo);
    nextLabelNo++;
    if (negEntries.length <= posEntries.length) {
      negEntries.push(entry);
    } else {
      posEntries.push(entry);
    }
  }

  negEntries.forEach((entry, idx) => {
    const slot = -(idx + 1);
    tracks.push({
      ...entry,
      role: hubSideTrackRole(station.id, entry.trackNo),
      slotIndex: slot,
      connectsAt: 'both',
      parentSlotIndex: slot + 1,
    });
  });
  posEntries.forEach((entry, idx) => {
    const slot = idx + 1;
    tracks.push({
      ...entry,
      role: hubSideTrackRole(station.id, entry.trackNo),
      slotIndex: slot,
      connectsAt: 'both',
      parentSlotIndex: slot - 1,
    });
  });

  tracks.sort((a, b) => a.slotIndex - b.slotIndex);

  const platforms = buildHubPlatforms(station, tracks);

  const variant: StationLayoutVariantId =
    visualCount >= 7 ? 'single_hub_7j' : visualCount >= 5 ? 'single_hub_5j' : 'single_hub_4j';
  return {
    id: `${station.id}_${variant}`,
    stationId: station.id,
    variant,
    verification,
    isDoubleTrack: false,
    mainlineCount: 1,
    tracks,
    platforms,
    wesels: buildWeselsFromTracks(tracks, false, false),
  };
}
