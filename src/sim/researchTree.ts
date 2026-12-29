import {
  CAMPAIGN_FEATURE_CHAPTER,
  applyDirectionToCorridorPrice,
  isCampaignFeatureOpen,
  type CampaignFeature,
} from './campaign';
import type {
  CareerExpansionId,
  GameMode,
  GameState,
  ResearchBranch,
  ResearchState,
} from './types';

export interface ResearchComponentDef {
  id: string;
  code: string;
  name: string;
  rpCost: number;
  cashCost: number;
  art?: ResearchComponentArt;
}

export type ResearchComponentArt =
  | 'cab' | 'bogie' | 'body' | 'seats' | 'hvac' | 'brake' | 'galley' | 'traction' | 'glass'
  | 'platform' | 'signal' | 'double-track' | 'turnout' | 'catenary' | 'workshop' | 'concourse' | 'dispatch' | 'interchange';

export interface ResearchNodeDef {
  id: string;
  tier: 0 | 1 | 2 | 3 | 4 | 5;
  row: number;
  branch: ResearchBranch;
  title: string;
  eraLabel: string;
  shortDesc: string;
  prereqIds: string[];
  rpCost: number;
  cashCost: number;
  /** Engineering component items that MUST be fulfilled before unlocking this stage */
  components?: ResearchComponentDef[];
  unlocksLocos?: string[];
  unlocksCarriages?: string[];
  unlocksSpecialUnits?: string[];
  unlocksExpansion?: CareerExpansionId;
  unlocksJabodetabekRing?: boolean;
  unlocksDoubleTraction?: boolean;
  unlocksIntermodalLv3?: boolean;
  /** Passive engineering bonus label */
  bonusLabel?: string;
  projectDiscount?: { project: InfrastructureProject; percent: number };
}

export type InfrastructureProject =
  | 'platform'
  | 'corridor'
  | 'double_track'
  | 'workshop'
  | 'freight_terminal'
  | 'electrification';

export interface CareerExpansionDef {
  id: CareerExpansionId;
  order: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  requiredResearchNodeId: string | null;
  highlights: string[];
}

/** 5 Fokus Stasiun Utama Jabodetabek yang terbuka pada awal Career Mode */
export const JABODETABEK_FOCUS_STATION_IDS = new Set(['GMR', 'PSE', 'JNG', 'BKS', 'CKR']);

/** Stasiun Lingkar Jabodetabek & Halte KRL yang terkunci hingga Ekspansi Commuter Line & Elektrifikasi dibuka */
export const JABODETABEK_RING_LOCKED_STATION_IDS = new Set([
  'JAKK',
  'JAY',
  'MGB',
  'SW',
  'JUA',
  'GDD',
  'CKI',
  'MRI',
  'BKD',
  'MTR',
  'KPB',
  'RJW',
  'KMO',
  'GST',
  'KMT',
  'POK',
  'AK',
  'DU',
  'THB',
  'KAT',
  'SUD',
  'KLD',
  'BUA',
  'KLDB',
  'CUK',
  'KRJ',
  'BKST',
  'TB',
  'CIT',
  'MTM',
]);

/** Petak Lingkar Jakarta yang terkunci pada awal permainan dan dibuka lewat Ekspansi Lingkar Jabodetabek */
export const JABODETABEK_RING_SEGMENT_IDS = new Set([
  'SEG_JAKK_JAY',
  'SEG_JAY_MGB',
  'SEG_MGB_SW',
  'SEG_SW_JUA',
  'SEG_JUA_GMR',
  'SEG_JAKK_KPB',
  'SEG_KPB_RJW',
  'SEG_KPB_AK',
  'SEG_RJW_KMO',
  'SEG_KMO_PSE',
  'SEG_AK_DU',
  'SEG_DU_THB',
  'SEG_THB_KAT',
  'SEG_KAT_SUD',
  'SEG_SUD_MRI',
  'SEG_MRI_BKD',
]);

/** Petak lintas antarkota inti Jabodetabek (GMR/PSE -> JNG -> BKS -> CKR) yang tetap bisa dilalui langsung (LS) */
export const JABODETABEK_MAINLINE_PASSTHROUGH_SEGMENTS = [
  'SEG_GMR_GDD',
  'SEG_GDD_CKI',
  'SEG_CKI_MRI',
  'SEG_MRI_MTR',
  'SEG_MTR_JNG',
  'SEG_PSE_GST',
  'SEG_GST_KMT',
  'SEG_KMT_POK',
  'SEG_POK_JNG',
  'SEG_JNG_KLD',
  'SEG_KLD_BUA',
  'SEG_BUA_KLDB',
  'SEG_KLDB_CUK',
  'SEG_CUK_KRJ',
  'SEG_KRJ_BKS',
  'SEG_BKS_BKST',
  'SEG_BKST_TB',
  'SEG_TB_CIT',
  'SEG_CIT_MTM',
  'SEG_MTM_CKR',
];

export const CAREER_EXPANSIONS: CareerExpansionDef[] = [
  {
    id: 'passenger',
    order: 1,
    title: 'Layanan Kereta Api Penumpang',
    shortTitle: 'KA Penumpang',
    subtitle: 'Fondasi operasi antarkota: mulai dari Ekonomi Gen 1 (K3 106) menuju Eksekutif & Suite.',
    requiredResearchNodeId: null,
    highlights: [
      'Akses koridor antarkota utama (Gambir, Pasar Senen, Jatinegara, Bekasi, Cikarang → Bandung)',
      'Pengembangan gerbong Gen 1 → Gen 2 → Gen 3 melalui menu R&D',
    ],
  },
  {
    id: 'freight',
    order: 2,
    title: 'Ekspansi Kereta Api Barang & Logistik',
    shortTitle: 'KA Barang',
    subtitle: 'Hubungkan traksi berat dengan persiapan terminal logistik.',
    requiredResearchNodeId: 'rd_freight_ops',
    highlights: [
      'Lisensi KA Barang dan akses riset CC206',
      'Menambah RP dari perjalanan yang selesai',
    ],
  },
  {
    id: 'tourism',
    order: 3,
    title: 'Ekspansi Kereta Api Wisata & Heritage',
    shortTitle: 'KA Wisata',
    subtitle: 'Gabungkan sarana penumpang dengan kesiapan stasiun Heritage.',
    requiredResearchNodeId: 'rd_tourism_rail',
    highlights: [
      'Lisensi KA Wisata dan akses riset Suite Class',
      'Menambah RP dari perjalanan yang selesai',
    ],
  },
  {
    id: 'commuter_electrification',
    order: 4,
    title: 'Ekspansi Commuter Line & Program Elektrifikasi',
    shortTitle: 'Commuter & LAA',
    subtitle: 'Siapkan persinyalan, stasiun transit, dan LAA 1500V DC untuk membuka Lingkar Jabodetabek & armada KRL.',
    requiredResearchNodeId: 'rd_jabodetabek_electrification',
    highlights: [
      'Membuka seluruh stasiun Lingkar Jabodetabek serta armada KRL Gen 1 (Tokyu 8500, JR 203, JR 205, TM 6000, TM 7000)',
      'Memungkinkan pemasangan LAA 1500V DC di seluruh koridor Pulau Jawa & layanan KRL Commuter hingga 36× PP',
    ],
  },
];

/**
 * KSP-Style Branching Research & Development Tree
 * Authentic progression of Indonesian railway rolling stock from Gen 1 -> Gen 2 -> Gen 3 + Career Expansions.
 */
export const RESEARCH_TREE_NODES: ResearchNodeDef[] = [
  // TIER 0 — Starting Root
  {
    id: 'rd_base_ops',
    tier: 0,
    row: 1,
    branch: 'coach_eco',
    title: 'Fondasi Perkeretaapian (Gen 1)',
    eraLabel: 'Era Awal (1978–1990)',
    shortDesc: 'Lokomotif klasik CC 201, Ekonomi Gen 1 (K3 106 kursi 3-2) bodi mild steel, dan Kereta Pembangkit P.',
    prereqIds: [],
    rpCost: 0,
    cashCost: 0,
    unlocksLocos: ['CC201'],
    unlocksCarriages: ['K3_STD', 'P_POWER'],
    unlocksExpansion: 'passenger',
  },

  // TIER 1 — First Divergent Branches
  {
    id: 'rd_loco_aero',
    tier: 1,
    row: 0,
    branch: 'traction',
    title: 'Lokomotif Aerodinamis CC 203',
    eraLabel: '1995 · Traksi Cepat',
    shortDesc: 'Hidung miring aerodinamis 115 km/j dengan daya tarik hingga 9 gerbong untuk dinas ekspres.',
    prereqIds: ['rd_base_ops'],
    rpCost: 35,
    cashCost: 2_500_000_000,
    components: [
      { id: 'cmp_aero_cab', code: 'KABIN-A', name: 'Desain Kabin Aerodinamis', rpCost: 6, cashCost: 450_000_000, art: 'cab' },
      { id: 'cmp_hs_bogie', code: 'BOGIE-K8', name: 'Bogie K8 Kecepatan Tinggi', rpCost: 8, cashCost: 500_000_000, art: 'bogie' },
    ],
    unlocksLocos: ['CC203'],
  },
  {
    id: 'rd_exec_gen1',
    tier: 1,
    row: 1,
    branch: 'coach_exec',
    title: 'Eksekutif Gen 1 (Era Klasik)',
    eraLabel: '1995 · Jendela Kotak Lebar',
    shortDesc: 'Kereta Eksekutif K1 Gen 1 bodi baja karbon (52 kursi) dengan jendela kotak lebar khas era Argo perdana.',
    prereqIds: ['rd_base_ops'],
    rpCost: 40,
    cashCost: 3_000_000_000,
    components: [
      { id: 'cmp_k1_frame', code: 'RANGKA-K1', name: 'Rangka Baja Karbon K1', rpCost: 8, cashCost: 500_000_000, art: 'body' },
      { id: 'cmp_central_ac', code: 'AC-SENTRAL', name: 'Sistem AC Sentral Kabin', rpCost: 7, cashCost: 450_000_000, art: 'hvac' },
    ],
    unlocksCarriages: ['K1_GEN1'],
  },
  {
    id: 'rd_dining_m1',
    tier: 1,
    row: 2,
    branch: 'hospitality',
    title: 'Layanan Restorasi & Kuliner (M1)',
    eraLabel: '1996 · Hospitality',
    shortDesc: 'Kereta Makan M1 dengan dapur hangat di atas rel: mendongkrak kenyamanan +7 & pemasukan F&B.',
    prereqIds: ['rd_base_ops'],
    rpCost: 30,
    cashCost: 2_000_000_000,
    components: [
      { id: 'cmp_galley', code: 'DAPUR-M1', name: 'Modul Dapur & Pemanas Rel', rpCost: 5, cashCost: 350_000_000, art: 'galley' },
      { id: 'cmp_dining_int', code: 'REST-INT', name: 'Interior Restorasi & Meja', rpCost: 5, cashCost: 300_000_000, art: 'seats' },
    ],
    unlocksCarriages: ['M1_DINING'],
  },
  {
    id: 'rd_rescue_fleet',
    tier: 1,
    row: 3,
    branch: 'hospitality',
    title: 'Armada Penolong & Medis Rel (NR · KRD)',
    eraLabel: 'Tanggap Darurat BLB',
    shortDesc: 'Standarisasi Kereta Penolong bengkel (NR) dan railcar evakuasi-medis mandiri (KRD Penolong) untuk percepatan pemulihan lintas.',
    prereqIds: ['rd_base_ops'],
    rpCost: 32,
    cashCost: 2_200_000_000,
    components: [
      { id: 'cmp_rescue_rig', code: 'EVAK-NR', name: 'Dongkrak Hidrolik & Lampu Sorot NR', rpCost: 6, cashCost: 420_000_000, art: 'workshop' },
      { id: 'cmp_railclinic', code: 'MED-KRD', name: 'Modul Klinik Medis & Kabin KRD', rpCost: 6, cashCost: 450_000_000, art: 'cab' },
    ],
    unlocksSpecialUnits: ['NR_RESCUE', 'KRD_PENOLONG'],
    bonusLabel: 'Buka unit inspeksi NR Penolong & KRD Penolong',
  },

  // TIER 2 — Stainless Steel, Airplane Windows, Flood Loco & Freight Expansion
  {
    id: 'rd_hydraulic_flood',
    tier: 2,
    row: 0,
    branch: 'traction',
    title: 'Transmisi Hidrolik Tahan Banjir (BB 303 · BB 304)',
    eraLabel: '1976–2005 · Mitigasi Banjir',
    shortDesc: 'Lokomotif diesel-hidrolik BB 303 (Henschel) & BB 304 (Krupp Heritage) tahan genangan untuk langsir, cabang & petak banjir.',
    prereqIds: ['rd_loco_aero'],
    rpCost: 55,
    cashCost: 3_500_000_000,
    components: [
      { id: 'cmp_hydro_tx', code: 'TX-HIDRO', name: 'Transmisi Diesel-Hidrolik', rpCost: 10, cashCost: 650_000_000, art: 'traction' },
      { id: 'cmp_water_seal', code: 'SEAL-AIR', name: 'Segel Kedap Air Gandar', rpCost: 9, cashCost: 550_000_000, art: 'bogie' },
    ],
    unlocksLocos: ['BB303', 'BB304'],
  },
  {
    id: 'rd_airplane_window_k1',
    tier: 2,
    row: 1,
    branch: 'coach_exec',
    title: 'Eksekutif Gen 2 (Kaca Pesawat · Stainless)',
    eraLabel: '2010–2018 · Gen 2 50-Seat',
    shortDesc: 'Evolusi K1 Gen 2 (50 kursi): jendela kabin pesawat, New Image 2016 hingga bodi stainless bergelombang.',
    prereqIds: ['rd_exec_gen1'],
    rpCost: 70,
    cashCost: 4_500_000_000,
    components: [
      { id: 'cmp_ss_body_k1', code: 'BODI-SS', name: 'Panel Bodi Presisi K1', rpCost: 12, cashCost: 800_000_000, art: 'body' },
      { id: 'cmp_aero_win', code: 'KACA-PSW', name: 'Jendela Kabin Pesawat & Pita Gelap', rpCost: 10, cashCost: 600_000_000, art: 'glass' },
      { id: 'cmp_seat_k1_50', code: 'SEAT-50', name: 'Kursi Eksekutif 50-Seat', rpCost: 9, cashCost: 550_000_000, art: 'seats' },
      { id: 'cmp_overhead_bin', code: 'BAGASI-K1', name: 'Kompartemen Bagasi Tertutup', rpCost: 8, cashCost: 500_000_000, art: 'body' },
    ],
    unlocksCarriages: ['K1_GEN2'],
  },
  {
    id: 'rd_stainless_k3',
    tier: 2,
    row: 2,
    branch: 'coach_eco',
    title: 'Ekonomi Gen 2 Premium (K3 80 Seat)',
    eraLabel: '2017–2018 · 80-Seat Stainless',
    shortDesc: 'Transformasi Ekonomi 80 kursi reclining (K3 80) berbodi baja nirkarat beralur & bogie bolsterless.',
    prereqIds: ['rd_base_ops', 'rd_dining_m1'],
    rpCost: 60,
    cashCost: 4_000_000_000,
    components: [
      { id: 'cmp_ss_k3', code: 'RANGKA-SS', name: 'Rangka Stainless K3', rpCost: 10, cashCost: 700_000_000, art: 'body' },
      { id: 'cmp_bogie_k9', code: 'BOGIE-K9', name: 'Bogie K9 Bolsterless', rpCost: 9, cashCost: 600_000_000, art: 'bogie' },
      { id: 'cmp_recline_80', code: 'SEAT-80', name: 'Kursi Reclining 80-Seat', rpCost: 9, cashCost: 550_000_000, art: 'seats' },
    ],
    unlocksCarriages: ['K3_PREM'],
  },
  {
    id: 'rd_freight_ops',
    tier: 2,
    row: 3,
    branch: 'expansion',
    title: 'Ekspansi Kereta Api Barang & Logistik',
    eraLabel: 'Ekspansi Tahap 2',
    shortDesc: 'Sertifikasi traksi, rem, dan terminal untuk membuka lisensi KA Barang, gerbong GD 50 & GB 42, serta riset CC206.',
    prereqIds: ['rd_loco_aero', 'rd_freight_terminal'],
    rpCost: 85,
    cashCost: 6_500_000_000,
    components: [
      { id: 'cmp_heavy_brake', code: 'REM-BRT', name: 'Sistem Rem Rangkaian Berat', rpCost: 12, cashCost: 900_000_000, art: 'brake' },
      { id: 'cmp_hd_coupler', code: 'COUP-HD', name: 'Coupler Tarik Beban Tinggi', rpCost: 10, cashCost: 850_000_000, art: 'brake' },
      { id: 'cmp_cargo_lic', code: 'IZIN-LOG', name: 'Lisensi Koridor Logistik', rpCost: 12, cashCost: 1_000_000_000, art: 'dispatch' },
    ],
    unlocksCarriages: ['GD_FLAT', 'GB_BOX'],
    unlocksExpansion: 'freight',
    bonusLabel: 'Buka KA Barang + GD 50 & GB 42',
  },
  {
    id: 'rd_track_maintenance',
    tier: 2,
    row: 4,
    branch: 'hospitality',
    title: 'Mekanisasi Perawatan Jalan Rel (MTT · PBR)',
    eraLabel: 'Alat Berat Jalan Rel',
    shortDesc: 'Armada Multi Tie Tamper (MTT) & Ballast Regulator (PBR) untuk pemadatan rel, pelurusan geometri & perawatan balas.',
    prereqIds: ['rd_rescue_fleet', 'rd_depot_workshop'],
    rpCost: 65,
    cashCost: 4_200_000_000,
    components: [
      { id: 'cmp_tamping_unit', code: 'TAMP-08', name: 'Unit Tamping Tines Hidrolik MTT', rpCost: 10, cashCost: 700_000_000, art: 'workshop' },
      { id: 'cmp_ballast_plow', code: 'BALAS-PBR', name: 'Bajak V-Plow & Sapu Putar PBR', rpCost: 9, cashCost: 650_000_000, art: 'double-track' },
    ],
    unlocksSpecialUnits: ['MTT_TAMPER', 'PBR_BALLAST'],
    bonusLabel: 'Buka unit inspeksi MTT Tamper & PBR Ballast',
  },

  // TIER 3 — Heavy Dual-Cab, Specialized Freight, Hybrid MP1 & Tourism Expansion
  {
    id: 'rd_heavy_cc206',
    tier: 3,
    row: 0,
    branch: 'traction',
    title: 'Lokomotif Kabin Ganda CC 206',
    eraLabel: '2013 · CM20EMP Heavy',
    shortDesc: 'Lokomotif kabin ganda 120 km/j penarik 12 gerbong & 500 ton — tulang punggung lintas utama Jawa.',
    prereqIds: ['rd_loco_aero', 'rd_freight_ops'],
    rpCost: 110,
    cashCost: 7_500_000_000,
    components: [
      { id: 'cmp_dual_cab', code: 'SASIS-206', name: 'Sasis Kabin Ganda CM20EMP', rpCost: 16, cashCost: 1_200_000_000, art: 'cab' },
      { id: 'cmp_acdc_motor', code: 'TRAKSI-HD', name: 'Motor Traksi AC-DC Berat', rpCost: 14, cashCost: 1_100_000_000, art: 'traction' },
      { id: 'cmp_dyn_brake', code: 'REM-DYN', name: 'Rem Dinamis Elektronik', rpCost: 12, cashCost: 950_000_000, art: 'brake' },
    ],
    unlocksLocos: ['CC206'],
  },
  {
    id: 'rd_freight_specialized',
    tier: 3,
    row: 4,
    branch: 'expansion',
    title: 'Kargo Energi & Traksi Ganda (KKW · KKBW)',
    eraLabel: 'Logistik Berat',
    shortDesc: 'Membuka Gerbong Ketel BBM (KKW 45), Gerbong Curah Batubara (KKBW 50), serta sinkronisasi Multiple-Unit Traksi Ganda (2 Lokomotif).',
    prereqIds: ['rd_freight_ops'],
    rpCost: 95,
    cashCost: 6_800_000_000,
    components: [
      { id: 'cmp_tank_valve', code: 'KATUP-KKW', name: 'Katup Pengaman Tangki Tekan', rpCost: 14, cashCost: 950_000_000, art: 'brake' },
      { id: 'cmp_mu_jumper', code: 'MU-SYNC', name: 'Kabel Sinkronisasi Traksi Ganda', rpCost: 15, cashCost: 1_100_000_000, art: 'traction' },
      { id: 'cmp_bulk_hopper', code: 'BAK-KKBW', name: 'Struktur Bak Curah 50 Ton', rpCost: 12, cashCost: 850_000_000, art: 'body' },
    ],
    unlocksCarriages: ['KKW_TANK', 'KKBW_OPEN'],
    unlocksDoubleTraction: true,
    bonusLabel: 'Buka KKW 45, KKBW 50 & Traksi Ganda',
  },
  {
    id: 'rd_hybrid_mp1',
    tier: 3,
    row: 2,
    branch: 'hospitality',
    title: 'Kereta Campuran Restorasi + Pembangkit (MP1)',
    eraLabel: '2019 · Integrasi Hibrida',
    shortDesc: 'Inovasi 2-in-1: separuh kafe restorasi + separuh genset +260 kW AC dalam satu gerbong.',
    prereqIds: ['rd_dining_m1', 'rd_stainless_k3'],
    rpCost: 95,
    cashCost: 5_500_000_000,
    components: [
      { id: 'cmp_genset_260', code: 'GEN-260', name: 'Genset Kompak 260 kW', rpCost: 14, cashCost: 900_000_000, art: 'traction' },
      { id: 'cmp_acoustic_wall', code: 'PEREDAM', name: 'Sekat Peredam Restorasi', rpCost: 12, cashCost: 750_000_000, art: 'glass' },
    ],
    unlocksCarriages: ['MP_DINING_POWER'],
  },
  {
    id: 'rd_tourism_rail',
    tier: 3,
    row: 3,
    branch: 'expansion',
    title: 'Ekspansi Kereta Api Wisata & Heritage',
    eraLabel: 'Ekspansi Tahap 3',
    shortDesc: 'Sertifikasi sarana dan fasilitas Heritage untuk membuka lisensi KA Wisata serta riset Suite Class.',
    prereqIds: ['rd_airplane_window_k1', 'rd_dining_m1', 'rd_heritage_station'],
    rpCost: 120,
    cashCost: 9_000_000_000,
    components: [
      { id: 'cmp_pano_glass', code: 'KACA-PANO', name: 'Kaca Panorama Anti-UV', rpCost: 16, cashCost: 1_200_000_000, art: 'glass' },
      { id: 'cmp_lounge_her', code: 'LOUNGE-W', name: 'Interior Lounge Heritage', rpCost: 14, cashCost: 1_100_000_000, art: 'seats' },
      { id: 'cmp_tour_cert', code: 'SERT-WST', name: 'Sertifikasi Lintas Wisata', rpCost: 14, cashCost: 1_000_000_000, art: 'dispatch' },
    ],
    unlocksExpansion: 'tourism',
    bonusLabel: 'Buka Ekspansi KA Wisata',
  },

  // TIER 4 — Gen 3 New Generation, Heavy Freight CC 205 & Jabodetabek Electrification
  {
    id: 'rd_heavy_cc205',
    tier: 4,
    row: 0,
    branch: 'traction',
    title: 'Lokomotif Kargo Berat CC 205 (GT38ACe)',
    eraLabel: '2011+ · Heavy Haul AC',
    shortDesc: 'Lokomotif traksi AC 950 ton penarik 20 gerbong barang (tangki 6.000 L) untuk angkutan peti kemas & batubara masif.',
    prereqIds: ['rd_heavy_cc206', 'rd_freight_specialized'],
    rpCost: 155,
    cashCost: 11_500_000_000,
    components: [
      { id: 'cmp_emd_ac_motor', code: 'TRK-AC', name: 'Motor Traksi AC Torsi Ekstrem', rpCost: 20, cashCost: 1_650_000_000, art: 'traction' },
      { id: 'cmp_wide_cab205', code: 'KAB-205', name: 'Kabin Hidung Lebar Heavy Haul', rpCost: 16, cashCost: 1_300_000_000, art: 'cab' },
      { id: 'cmp_emd_bogie', code: 'BOG-EMD', name: 'Bogie Co-Co Heavy Radial', rpCost: 18, cashCost: 1_450_000_000, art: 'bogie' },
    ],
    unlocksLocos: ['CC205'],
  },
  {
    id: 'rd_k1_newgen',
    tier: 4,
    row: 1,
    branch: 'coach_exec',
    title: 'Eksekutif Gen 3 (Stainless New Gen)',
    eraLabel: '2023+ · New Generation',
    shortDesc: 'Eksekutif K1 New Generation: pintu elektrik otomatis, kaca laminasi tolak panas & kabin ultra senyap.',
    prereqIds: ['rd_airplane_window_k1', 'rd_heavy_cc206'],
    rpCost: 150,
    cashCost: 10_000_000_000,
    components: [
      { id: 'cmp_edoor_k1', code: 'PINTU-EL', name: 'Pintu Geser Elektrik Otomatis', rpCost: 18, cashCost: 1_500_000_000, art: 'body' },
      { id: 'cmp_lam_glass', code: 'KACA-UV3', name: 'Kaca Laminasi Tolak Panas', rpCost: 16, cashCost: 1_300_000_000, art: 'glass' },
      { id: 'cmp_air_susp', code: 'BOGIE-K10', name: 'Suspensi Udara Bogie K10', rpCost: 18, cashCost: 1_400_000_000, art: 'bogie' },
    ],
    unlocksCarriages: ['K1_EXEC'],
  },
  {
    id: 'rd_k3_newgen',
    tier: 4,
    row: 2,
    branch: 'coach_eco',
    title: 'Ekonomi Gen 3 (K3 New Gen 72 Seat)',
    eraLabel: '2023+ · Captain Seat',
    shortDesc: 'Ekonomi New Gen 72 kursi captain-seat menghadap laju kereta dengan kaca panoramik gelap & pintu otomatis.',
    prereqIds: ['rd_stainless_k3', 'rd_hybrid_mp1'],
    rpCost: 140,
    cashCost: 8_500_000_000,
    components: [
      { id: 'cmp_captain_72', code: 'SEAT-72', name: 'Kursi Captain-Seat Putar 72', rpCost: 16, cashCost: 1_200_000_000, art: 'seats' },
      { id: 'cmp_pids_k3', code: 'PIDS-NG', name: 'Pintu Elektrik & PIDS Kabin', rpCost: 14, cashCost: 1_100_000_000, art: 'dispatch' },
      { id: 'cmp_tinted_k3', code: 'KACA-NG', name: 'Kaca Gelap Panoramik', rpCost: 14, cashCost: 1_000_000_000, art: 'glass' },
    ],
    unlocksCarriages: ['K3_NEWGEN'],
  },
  {
    id: 'rd_jabodetabek_electrification',
    tier: 4,
    row: 1,
    branch: 'expansion',
    title: 'Commuter Line & Elektrifikasi Jabodetabek',
    eraLabel: 'Ekspansi Tahap 4 · LAA 1500V',
    shortDesc: 'Program elektrifikasi jalur & pembukaan penuh Lingkar Jabodetabek sekaligus membuka armada KRL 205 (Gen 1) & pemasangan LAA di koridor Jawa.',
    prereqIds: ['rd_interchange_operations', 'rd_catenary_engineering'],
    rpCost: 180,
    cashCost: 14_000_000_000,
    components: [
      { id: 'cmp_laa_1500', code: 'LAA-1500V', name: 'Jaringan LAA 1500V DC', rpCost: 22, cashCost: 2_200_000_000, art: 'catenary' },
      { id: 'cmp_substation', code: 'GARDU-TR', name: 'Gardu Traksi Jabodetabek', rpCost: 20, cashCost: 2_000_000_000, art: 'traction' },
      { id: 'cmp_elec_sig', code: 'SINYAL-EL', name: 'Persinyalan Blok Elektrik Padat', rpCost: 18, cashCost: 1_800_000_000, art: 'signal' },
    ],
    unlocksLocos: ['KRL_T8500_TC', 'KRL_203_TC', 'KRL_205_TC', 'KRL_TM6000_TC', 'KRL_TM7000_TC'],
    unlocksCarriages: ['KRL_T8500_M', 'KRL_203_M', 'KRL_205_M', 'KRL_TM6000_M', 'KRL_TM7000_M'],
    unlocksExpansion: 'commuter_electrification',
    unlocksJabodetabekRing: true,
    bonusLabel: 'Buka KRL, depo pertama, Lingkar Jabodetabek & LAA Jawa',
  },
  {
    id: 'rd_krl_i9000',
    tier: 4,
    row: 3,
    branch: 'traction',
    title: 'KRL Modern & Bandara (i9000 · EA203)',
    eraLabel: '2011–2017 · VVVF-IGBT Gen 2',
    shortDesc: 'KRL INKA KfW i9000 (VVVF hemat 10%) serta INKA EA203 Bandara aerodinamis berkecepatan tinggi.',
    prereqIds: ['rd_catenary_engineering', 'rd_stainless_k3'],
    rpCost: 145,
    cashCost: 9_500_000_000,
    components: [
      { id: 'cmp_vvvf_igbt', code: 'VVVF-IGBT', name: 'Inverter Traksi VVVF-IGBT', rpCost: 16, cashCost: 1_300_000_000, art: 'traction' },
      { id: 'cmp_emu_ss_body', code: 'BODI-EMU', name: 'Bodi Aluminium-Stainless 3 & 2 Pintu', rpCost: 14, cashCost: 1_100_000_000, art: 'body' },
    ],
    unlocksLocos: ['KRL_I9000_TC', 'KRL_EA203_TC'],
    unlocksCarriages: ['KRL_I9000_M', 'KRL_EA203_M'],
    bonusLabel: 'Buka KRL KfW i9000 & INKA EA203 Bandara',
  },
  {
    id: 'rd_ssng_support',
    tier: 4,
    row: 4,
    branch: 'hospitality',
    title: 'Kereta Layanan SSNG (M1 SSNG · P SSNG)',
    eraLabel: '2024+ · Pendukung SSNG',
    shortDesc: 'Kereta Makan M1 SSNG berpintu servis ganda tengah & Pembangkit P SSNG 5-bay radiator (+450 kW) berbahan satin stainless.',
    prereqIds: ['rd_hybrid_mp1', 'rd_airplane_window_k1'],
    rpCost: 135,
    cashCost: 8_800_000_000,
    components: [
      { id: 'cmp_m1_ssng_galley', code: 'KAFE-SSNG', name: 'Dapur & Kaca Kafe Panoramik SSNG', rpCost: 16, cashCost: 1_150_000_000, art: 'galley' },
      { id: 'cmp_p_ssng_gen', code: 'GEN-450', name: 'Genset Ganda 450 kW & Radiator 6-Kipas', rpCost: 16, cashCost: 1_250_000_000, art: 'traction' },
    ],
    unlocksCarriages: ['M1_SSNG', 'P_SSNG'],
  },

  // TIER 5 — Pinnacle Suite Class & New Gen KRL CLI
  {
    id: 'rd_luxury_suite',
    tier: 5,
    row: 1,
    branch: 'coach_exec',
    title: 'Suite Class Compartment (Luxury LX 22)',
    eraLabel: '2024+ · First Class Rel',
    shortDesc: '22 kompartemen sleeper privat rebah 180° dengan pintu geser elektrik & yield tarif tertinggi di Indonesia.',
    prereqIds: ['rd_k1_newgen', 'rd_tourism_rail'],
    rpCost: 220,
    cashCost: 16_000_000_000,
    components: [
      { id: 'cmp_sleeper_180', code: 'POD-180', name: 'Kabin Sleeper Rebah 180°', rpCost: 24, cashCost: 2_500_000_000, art: 'seats' },
      { id: 'cmp_suite_door', code: 'PINTU-LX', name: 'Pintu Kompartemen Privat', rpCost: 20, cashCost: 2_000_000_000, art: 'body' },
      { id: 'cmp_first_ife', code: 'IFE-LX', name: 'Sistem Hiburan First Class', rpCost: 18, cashCost: 1_800_000_000, art: 'dispatch' },
    ],
    unlocksCarriages: ['K1_LUXURY'],
  },
  {
    id: 'rd_krl_newgen',
    tier: 5,
    row: 2,
    branch: 'traction',
    title: 'KRL New Generation (CLI-125 · CLI-225)',
    eraLabel: '2025+ · Rem Regeneratif',
    shortDesc: 'KRL aerodinamis CRRC CLI-125 & flagship INKA CLI-225 berkapasitas hingga 194 pax/kereta & rem regeneratif hemat listrik 18–20%.',
    prereqIds: ['rd_jabodetabek_electrification', 'rd_krl_i9000', 'rd_k3_newgen'],
    rpCost: 200,
    cashCost: 14_500_000_000,
    components: [
      { id: 'cmp_z_panto', code: 'PANTO-Z', name: 'Pantograf Z-Arm & Rem Regeneratif', rpCost: 20, cashCost: 2_100_000_000, art: 'catenary' },
      { id: 'cmp_krl_pids', code: 'PIDS-KRL', name: 'PIDS Dinamis & Pintu Otomatis', rpCost: 18, cashCost: 1_750_000_000, art: 'dispatch' },
    ],
    unlocksLocos: ['KRL_CLI_TC', 'KRL_CLI225_TC'],
    unlocksCarriages: ['KRL_CLI_M', 'KRL_CLI225_M'],
  },
  {
    id: 'rd_infra_foundation', tier: 0, row: 1, branch: 'infrastructure',
    title: 'Fondasi Prasarana Perkeretaapian', eraLabel: 'Standar Dasar',
    shortDesc: 'Memulai jalur riset stasiun, lintas, Depo, dan terminal. Proyek konstruksi tetap diajukan dari panel fasilitas.',
    prereqIds: [], rpCost: 0, cashCost: 0,
  },
  {
    id: 'rd_platform_standard', tier: 1, row: 0, branch: 'infrastructure',
    title: 'Standarisasi Peron Stasiun', eraLabel: 'Fasilitas Stasiun',
    shortDesc: 'Standar peron dan akses penumpang mengurangi biaya penambahan jalur peron sebesar 15%.',
    prereqIds: ['rd_infra_foundation'], rpCost: 20, cashCost: 900_000_000,
    projectDiscount: { project: 'platform', percent: 15 },
    components: [
      { id: 'cmp_platform_module', code: 'PERON', name: 'Modul Peron & Kanopi', rpCost: 5, cashCost: 270_000_000, art: 'platform' },
      { id: 'cmp_passenger_access', code: 'AKSES', name: 'Akses Penumpang & Jalur Pemandu', rpCost: 4, cashCost: 180_000_000, art: 'concourse' },
    ],
  },
  {
    id: 'rd_track_survey', tier: 1, row: 1, branch: 'infrastructure',
    title: 'Survei Lintas & Koridor', eraLabel: 'Perencanaan Jalur',
    shortDesc: 'Pemetaan lintas dan studi demand mengurangi biaya pembukaan koridor sebesar 10%. Syarat operasi koridor tetap berlaku.',
    prereqIds: ['rd_infra_foundation'], rpCost: 22, cashCost: 1_100_000_000,
    projectDiscount: { project: 'corridor', percent: 10 },
    components: [
      { id: 'cmp_track_survey', code: 'SURVEI', name: 'Survei Geometri Lintas', rpCost: 6, cashCost: 320_000_000, art: 'double-track' },
      { id: 'cmp_corridor_demand', code: 'DEMAND', name: 'Studi Demand Trayek', rpCost: 5, cashCost: 240_000_000, art: 'dispatch' },
    ],
  },
  {
    id: 'rd_depot_workshop', tier: 1, row: 2, branch: 'infrastructure',
    title: 'Equipment Bengkel Depo', eraLabel: 'Maintenance',
    shortDesc: 'Peralatan standar mengurangi biaya upgrade kapasitas bengkel Depo sebesar 15%.',
    prereqIds: ['rd_infra_foundation'], rpCost: 24, cashCost: 1_250_000_000,
    projectDiscount: { project: 'workshop', percent: 15 },
    components: [
      { id: 'cmp_depot_lift', code: 'LIFT', name: 'Lift Pemeriksaan Bogie', rpCost: 6, cashCost: 320_000_000, art: 'workshop' },
      { id: 'cmp_diagnostic_bench', code: 'DIAG', name: 'Meja Diagnostik Sarana', rpCost: 5, cashCost: 260_000_000, art: 'traction' },
    ],
  },
  {
    id: 'rd_freight_terminal', tier: 1, row: 3, branch: 'infrastructure',
    title: 'Terminal Barang & Jalur Siding', eraLabel: 'Logistik',
    shortDesc: 'Desain terminal dan siding menjadi syarat lisensi KA Barang bersama riset lokomotif CC203.',
    prereqIds: ['rd_infra_foundation'], rpCost: 26, cashCost: 1_600_000_000,
    bonusLabel: 'Prasyarat lisensi KA Barang',
    components: [
      { id: 'cmp_freight_siding', code: 'SIDING', name: 'Jalur Siding Terminal', rpCost: 7, cashCost: 400_000_000, art: 'turnout' },
      { id: 'cmp_loading_pad', code: 'MUAT', name: 'Pelataran Bongkar Muat', rpCost: 6, cashCost: 350_000_000, art: 'interchange' },
    ],
  },
  {
    id: 'rd_heritage_station', tier: 2, row: 0, branch: 'infrastructure',
    title: 'Restorasi Stasiun Heritage', eraLabel: 'Fasilitas Wisata',
    shortDesc: 'Standar fasilitas Heritage menjadi syarat lisensi KA Wisata. Reaktivasi lintas diajukan terpisah dari menu Koridor.',
    prereqIds: ['rd_platform_standard'], rpCost: 34, cashCost: 2_150_000_000,
    bonusLabel: 'Prasyarat lisensi KA Wisata',
    components: [
      { id: 'cmp_heritage_canopy', code: 'KANOPI', name: 'Kanopi Peron Heritage', rpCost: 7, cashCost: 480_000_000, art: 'platform' },
      { id: 'cmp_heritage_wayfinding', code: 'ARAH', name: 'Akses & Wayfinding Stasiun', rpCost: 7, cashCost: 380_000_000, art: 'concourse' },
    ],
  },
  {
    id: 'rd_double_track_planning', tier: 2, row: 1, branch: 'infrastructure',
    title: 'Kapasitas Jalur Ganda', eraLabel: 'Peningkatan Lintas',
    shortDesc: 'Standar konstruksi petak mengurangi biaya upgrade jalur ganda sebesar 15%. Upgrade tetap dilakukan per petak.',
    prereqIds: ['rd_track_survey'], rpCost: 38, cashCost: 2_300_000_000,
    projectDiscount: { project: 'double_track', percent: 15 },
    components: [
      { id: 'cmp_parallel_ballast', code: 'REL-2', name: 'Formasi Rel Paralel & Balas', rpCost: 8, cashCost: 520_000_000, art: 'double-track' },
      { id: 'cmp_track_crossover', code: 'WESEL', name: 'Wesel Penghubung Jalur', rpCost: 7, cashCost: 460_000_000, art: 'turnout' },
    ],
  },
  {
    id: 'rd_signalling_interlocking', tier: 2, row: 2, branch: 'infrastructure',
    title: 'Persinyalan & Interlocking', eraLabel: 'Kontrol Lintas',
    shortDesc: 'Standar blok dan panel kendali menjadi prasyarat untuk stasiun transit dan elektrifikasi.',
    prereqIds: ['rd_track_survey'], rpCost: 42, cashCost: 2_650_000_000,
    bonusLabel: 'Prasyarat transit & elektrifikasi',
    components: [
      { id: 'cmp_section_signal', code: 'BLOK', name: 'Sinyal Blok & Deteksi Petak', rpCost: 9, cashCost: 600_000_000, art: 'signal' },
      { id: 'cmp_interlocking_panel', code: 'KENDALI', name: 'Panel Interlocking', rpCost: 8, cashCost: 580_000_000, art: 'dispatch' },
    ],
  },
  {
    id: 'rd_intermodal_yard', tier: 3, row: 3, branch: 'infrastructure',
    title: 'Logistik Antarmoda & Gantry Crane', eraLabel: 'Terminal Lv 3',
    shortDesc: 'Mengurangi biaya bangun/upgrade Terminal Barang sebesar 15% dan membuka Terminal Lv 3 (Gantry Crane RMG 540 m, 2× kecepatan bongkar muat).',
    prereqIds: ['rd_freight_terminal'], rpCost: 48, cashCost: 3_100_000_000,
    projectDiscount: { project: 'freight_terminal', percent: 15 },
    unlocksIntermodalLv3: true,
    bonusLabel: 'Diskon Terminal -15% & Buka Lv 3 RMG',
    components: [
      { id: 'cmp_rmg_gantry', code: 'GANTRY', name: 'Struktur Rail-Mounted Gantry Crane', rpCost: 11, cashCost: 880_000_000, art: 'interchange' },
      { id: 'cmp_yard_dispatch', code: 'YARD-OS', name: 'Sistem Manajemen Slot Yard Kargo', rpCost: 9, cashCost: 640_000_000, art: 'dispatch' },
    ],
  },
  {
    id: 'rd_interchange_operations', tier: 3, row: 0, branch: 'infrastructure',
    title: 'Stasiun Transit & Integrasi Trayek', eraLabel: 'Jaringan Komuter',
    shortDesc: 'Rencana transfer peron dan koneksi trayek memenuhi syarat sisi penumpang untuk membuka Lingkar Jabodetabek.',
    prereqIds: ['rd_platform_standard', 'rd_signalling_interlocking'], rpCost: 54, cashCost: 3_400_000_000,
    bonusLabel: 'Prasyarat Commuter & LAA',
    components: [
      { id: 'cmp_transfer_bridge', code: 'TRANSIT', name: 'Jembatan Transfer Antarperon', rpCost: 10, cashCost: 820_000_000, art: 'concourse' },
      { id: 'cmp_interchange_plan', code: 'TRAYEK', name: 'Rencana Integrasi Trayek', rpCost: 9, cashCost: 650_000_000, art: 'interchange' },
    ],
  },
  {
    id: 'rd_catenary_engineering', tier: 3, row: 1, branch: 'infrastructure',
    title: 'Engineering Listrik Aliran Atas', eraLabel: 'Elektrifikasi',
    shortDesc: 'Desain portal LAA dan perlindungan suplai mengurangi biaya pemasangan LAA 1500V DC sebesar 15% serta menjadi prasyarat Lingkar Jabodetabek.',
    prereqIds: ['rd_signalling_interlocking'], rpCost: 60, cashCost: 4_000_000_000,
    projectDiscount: { project: 'electrification', percent: 15 },
    bonusLabel: 'Diskon 15% LAA & prasyarat KRL',
    components: [
      { id: 'cmp_catenary_portal', code: 'PORTAL', name: 'Portal LAA & Kawat Kontak', rpCost: 11, cashCost: 960_000_000, art: 'catenary' },
      { id: 'cmp_traction_protection', code: 'PROTEKSI', name: 'Proteksi Suplai Traksi', rpCost: 10, cashCost: 820_000_000, art: 'traction' },
    ],
  },
];

/** Riset yang baru terbuka setelah sebuah chapter tuntas */
const RESEARCH_GATES: ReadonlyArray<{ feature: CampaignFeature; isHeld: (node: ResearchNodeDef) => boolean }> = [
  { feature: 'premium_research', isHeld: (node) => node.branch === 'coach_exec' && node.tier >= 2 },
  { feature: 'signal_research', isHeld: (node) => node.id === 'rd_signalling_interlocking' },
  { feature: 'traction_research', isHeld: (node) => node.branch === 'traction' && node.tier >= 3 },
];

/** Chapter yang harus dituntaskan dulu, atau null. Riset yang sudah mulai dicicil tidak dikunci lagi. */
function getResearchHold(state: GameState, node: ResearchNodeDef): number | null {
  const gate = RESEARCH_GATES.find((g) => g.isHeld(node) && !isCampaignFeatureOpen(state, g.feature));
  if (!gate) return null;
  const research = getResearchState(state);
  if (research.unlockedNodeIds.includes(node.id) || research.fulfilledComponents?.[node.id]?.length) return null;
  return CAMPAIGN_FEATURE_CHAPTER[gate.feature] - 1;
}

export const isResearchHeldByChapter = (state: GameState, node: ResearchNodeDef): boolean =>
  getResearchHold(state, node) !== null;

const describeHold = (chapter: number): string => `Terbuka setelah Chapter ${chapter} tuntas`;

export const RESEARCH_NODE_MAP: Record<string, ResearchNodeDef> = Object.fromEntries(
  RESEARCH_TREE_NODES.map((n) => [n.id, n])
);

export const ALL_RESEARCH_NODE_IDS = RESEARCH_TREE_NODES.map((n) => n.id);
export const RESEARCH_ROOT_NODE_IDS: readonly string[] = ['rd_base_ops', 'rd_infra_foundation'];
export const ALL_EXPANSION_IDS: CareerExpansionId[] = [
  'passenger',
  'freight',
  'tourism',
  'commuter_electrification',
];

export function getResearchTreeGroup(node: ResearchNodeDef): 'rolling_stock' | 'infrastructure' {
  return node.branch === 'infrastructure' || node.unlocksJabodetabekRing ? 'infrastructure' : 'rolling_stock';
}

export function getResearchPath(nodeId: string): ResearchNodeDef[] {
  const visited = new Set<string>();
  const path: ResearchNodeDef[] = [];
  const visit = (id: string) => {
    const node = RESEARCH_NODE_MAP[id];
    if (!node || visited.has(id)) return;
    visited.add(id);
    node.prereqIds.forEach(visit);
    path.push(node);
  };
  visit(nodeId);
  return path;
}

const infrastructureDiscounts = RESEARCH_TREE_NODES.flatMap((node) =>
  node.projectDiscount ? [{ nodeId: node.id, ...node.projectDiscount }] : []
);

export function getInfrastructureProjectCost(
  state: GameState | undefined,
  project: InfrastructureProject,
  baseCost: number
): number {
  const discount = infrastructureDiscounts.find((item) => item.project === project);
  const researched = discount && (state?.company.gameMode === 'sandbox' ||
    state?.research?.unlockedNodeIds.includes(discount.nodeId));
  const cost = researched ? Math.round(baseCost * (100 - discount.percent) / 100) : baseCost;
  return project === 'corridor' ? applyDirectionToCorridorPrice(state, cost) : cost;
}

export function createInitialResearchState(mode: GameMode = 'career'): ResearchState {
  if (mode === 'sandbox') {
    return {
      researchPoints: 9999,
      lifetimeResearchPoints: 9999,
      unlockedNodeIds: [...ALL_RESEARCH_NODE_IDS],
      unlockedExpansions: [...ALL_EXPANSION_IDS],
    };
  }
  return {
    researchPoints: 15, // Small seed science grant to introduce R&D
    lifetimeResearchPoints: 15,
    unlockedNodeIds: [...RESEARCH_ROOT_NODE_IDS],
    unlockedExpansions: ['passenger'],
  };
}

export function getResearchState(state?: GameState | null): ResearchState {
  if (!state) return createInitialResearchState('career');
  const sandbox = state.company.gameMode === 'sandbox';
  const research = state.research;
  if (!research) {
    if (sandbox) return createInitialResearchState('sandbox');
    // Legacy save before R&D existed: keep existing unlocked gear working seamlessly
    return {
      researchPoints: 60,
      lifetimeResearchPoints: 60,
      unlockedNodeIds: [...RESEARCH_ROOT_NODE_IDS, ...RESEARCH_TREE_NODES.filter((node) => node.branch !== 'infrastructure' && node.id !== 'rd_base_ops').map((node) => node.id)],
      unlockedExpansions: [...ALL_EXPANSION_IDS],
    };
  }
  const requiredNodes = sandbox ? ALL_RESEARCH_NODE_IDS : RESEARCH_ROOT_NODE_IDS;
  const missingNodes = requiredNodes.filter((id) => !research.unlockedNodeIds.includes(id));
  if (!missingNodes.length) return research;
  return { ...research, unlockedNodeIds: [...research.unlockedNodeIds, ...missingNodes] };
}

export function isCareerResearchEnforced(state?: GameState | null): boolean {
  return Boolean(state && state.company.gameMode === 'career');
}

export function getResearchNodeRequirementForSpec(
  kind: 'loco' | 'carriage',
  specId: string
): ResearchNodeDef | null {
  return (
    RESEARCH_TREE_NODES.find((n) =>
      kind === 'loco'
        ? Boolean(n.unlocksLocos?.includes(specId))
        : Boolean(n.unlocksCarriages?.includes(specId))
    ) ?? null
  );
}

export function isLocoUnlockedByResearch(state: GameState | null, locoId: string): boolean {
  if (!state || !isCareerResearchEnforced(state)) return true;
  const req = getResearchNodeRequirementForSpec('loco', locoId);
  if (!req) return true;
  return getResearchState(state).unlockedNodeIds.includes(req.id);
}

export function isCarriageUnlockedByResearch(state: GameState | null, carriageId: string): boolean {
  if (!state || !isCareerResearchEnforced(state)) return true;
  const req = getResearchNodeRequirementForSpec('carriage', carriageId);
  if (!req) return true;
  return getResearchState(state).unlockedNodeIds.includes(req.id);
}

export function isExpansionUnlocked(
  state: GameState | null,
  expId: CareerExpansionId
): boolean {
  if (!state) return expId === 'passenger';
  if (state.company.gameMode === 'sandbox') return true;
  return getResearchState(state).unlockedExpansions.includes(expId);
}

export function isDoubleTractionUnlocked(state: GameState | null | undefined): boolean {
  if (!state || !isCareerResearchEnforced(state)) return true;
  return getResearchState(state).unlockedNodeIds.includes('rd_freight_specialized');
}

export function isIntermodalLv3Unlocked(state: GameState | null | undefined): boolean {
  if (!state || !isCareerResearchEnforced(state)) return true;
  return getResearchState(state).unlockedNodeIds.includes('rd_intermodal_yard');
}

export function getResearchNodeComponents(nodeId: string): ResearchComponentDef[] {
  return RESEARCH_NODE_MAP[nodeId]?.components ?? [];
}

export function getResearchComponentProgress(
  state: GameState | null,
  nodeId: string
): {
  total: number;
  done: number;
  remaining: number;
  allMet: boolean;
  items: Array<{ def: ResearchComponentDef; fulfilled: boolean }>;
} {
  const defs = getResearchNodeComponents(nodeId);
  const research = getResearchState(state);
  const alreadyUnlocked = research.unlockedNodeIds.includes(nodeId);
  const doneSet = new Set(research.fulfilledComponents?.[nodeId] ?? []);
  const items = defs.map((def) => ({
    def,
    fulfilled: alreadyUnlocked || doneSet.has(def.id),
  }));
  const done = items.filter((it) => it.fulfilled).length;
  const total = items.length;
  return {
    total,
    done,
    remaining: Math.max(0, total - done),
    allMet: done >= total,
    items,
  };
}

export function canFulfillResearchComponent(
  state: GameState,
  nodeId: string,
  componentId: string
): { ok: boolean; reason?: string } {
  const node = RESEARCH_NODE_MAP[nodeId];
  if (!node) return { ok: false, reason: 'Node riset tidak ditemukan' };
  const comp = (node.components ?? []).find((c) => c.id === componentId);
  if (!comp) return { ok: false, reason: 'Komponen riset tidak ditemukan' };
  if (!isCampaignFeatureOpen(state, 'research')) return { ok: false, reason: 'Riset terbuka di Chapter 2' };
  const research = getResearchState(state);
  if (research.unlockedNodeIds.includes(nodeId)) {
    return { ok: false, reason: 'Tahap riset sudah terbuka' };
  }
  const hold = getResearchHold(state, node);
  if (hold !== null) return { ok: false, reason: describeHold(hold) };
  const missingPrereqs = node.prereqIds.filter((pid) => !research.unlockedNodeIds.includes(pid));
  if (missingPrereqs.length > 0) {
    return { ok: false, reason: 'Buka tahap prasyarat terlebih dahulu' };
  }
  const doneIds = research.fulfilledComponents?.[nodeId] ?? [];
  if (doneIds.includes(componentId)) {
    return { ok: false, reason: 'Komponen sudah terpenuhi' };
  }
  if (research.researchPoints < comp.rpCost) {
    return { ok: false, reason: `Butuh ${comp.rpCost} RP` };
  }
  if (state.cash < comp.cashCost) {
    return { ok: false, reason: 'Kas tidak mencukupi' };
  }
  return { ok: true };
}

export function canUnlockResearchNode(
  state: GameState,
  nodeId: string
): {
  ok: boolean;
  reason?: string;
  missingPrereqs: string[];
  missingComponents: ResearchComponentDef[];
} {
  const node = RESEARCH_NODE_MAP[nodeId];
  if (!node) {
    return { ok: false, reason: 'Node riset tidak ditemukan', missingPrereqs: [], missingComponents: [] };
  }
  const research = getResearchState(state);
  if (research.unlockedNodeIds.includes(nodeId)) {
    return { ok: false, reason: 'Sudah diriset', missingPrereqs: [], missingComponents: [] };
  }
  if (!isCampaignFeatureOpen(state, 'research')) {
    return { ok: false, reason: 'Riset terbuka di Chapter 2', missingPrereqs: [], missingComponents: [] };
  }
  const hold = getResearchHold(state, node);
  if (hold !== null) {
    return { ok: false, reason: describeHold(hold), missingPrereqs: [], missingComponents: [] };
  }
  const missingPrereqs = node.prereqIds.filter((pid) => !research.unlockedNodeIds.includes(pid));
  if (missingPrereqs.length > 0) {
    return {
      ok: false,
      reason: 'Selesaikan prasyarat terlebih dahulu',
      missingPrereqs,
      missingComponents: [],
    };
  }
  const compProgress = getResearchComponentProgress(state, nodeId);
  const missingComponents = compProgress.items.filter((i) => !i.fulfilled).map((i) => i.def);
  if (missingComponents.length > 0) {
    return {
      ok: false,
      reason: `Penuhi komponen riset (${compProgress.done}/${compProgress.total})`,
      missingPrereqs: [],
      missingComponents,
    };
  }
  if (research.researchPoints < node.rpCost) {
    return {
      ok: false,
      reason: `Butuh ${node.rpCost} RP (tersedia ${Math.floor(research.researchPoints)} RP)`,
      missingPrereqs: [],
      missingComponents: [],
    };
  }
  if (state.cash < node.cashCost) {
    return {
      ok: false,
      reason: 'Kas belum mencukupi biaya riset',
      missingPrereqs: [],
      missingComponents: [],
    };
  }
  return { ok: true, missingPrereqs: [], missingComponents: [] };
}

/** Riset yang masih kurang sampai node ini terbuka, urut dari syarat paling awal */
export function getMissingResearch(state: GameState, nodeId: string): ResearchNodeDef[] {
  const done = new Set(getResearchState(state).unlockedNodeIds);
  const missing: ResearchNodeDef[] = [];
  const visit = (id: string) => {
    const node = RESEARCH_NODE_MAP[id];
    if (!node || done.has(id)) return;
    done.add(id);
    node.prereqIds.forEach(visit);
    missing.push(node);
  };
  visit(nodeId);
  return missing;
}
