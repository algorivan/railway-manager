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
}

export interface ResearchNodeDef {
  id: string;
  tier: 0 | 1 | 2 | 3 | 4 | 5;
  row: number; // 0..3 vertical lane in KSP-style tree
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
  unlocksExpansion?: CareerExpansionId;
  unlocksJabodetabekRing?: boolean;
  /** Passive engineering bonus label */
  bonusLabel?: string;
}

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
  'MGB',
  'JUA',
  'GDD',
  'CKI',
  'MRI',
  'KPB',
  'RJW',
  'KMO',
  'DU',
  'THB',
  'SUD',
  'KLD',
  'CUK',
  'KRJ',
  'TB',
  'CIT',
]);

/** Petak Lingkar Jakarta yang terkunci pada awal permainan dan dibuka lewat Ekspansi Lingkar Jabodetabek */
export const JABODETABEK_RING_SEGMENT_IDS = new Set([
  'SEG_JAKK_MGB',
  'SEG_MGB_JUA',
  'SEG_JUA_GMR',
  'SEG_JAKK_KPB',
  'SEG_KPB_RJW',
  'SEG_RJW_KMO',
  'SEG_KMO_PSE',
  'SEG_JAKK_DU',
  'SEG_DU_THB',
  'SEG_THB_SUD',
  'SEG_SUD_MRI',
]);

/** Petak lintas antarkota inti Jabodetabek (GMR/PSE -> JNG -> BKS -> CKR) yang tetap bisa dilalui langsung (LS) */
export const JABODETABEK_MAINLINE_PASSTHROUGH_SEGMENTS = [
  'SEG_GMR_GDD',
  'SEG_GDD_CKI',
  'SEG_CKI_MRI',
  'SEG_MRI_JNG',
  'SEG_PSE_JNG',
  'SEG_JNG_KLD',
  'SEG_KLD_CUK',
  'SEG_CUK_KRJ',
  'SEG_KRJ_BKS',
  'SEG_BKS_TB',
  'SEG_TB_CIT',
  'SEG_CIT_CKR',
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
    subtitle: 'Buka lisensi angkutan kargo peti kemas, semen & logistik antarkota dengan kontrak stabil.',
    requiredResearchNodeId: 'rd_freight_ops',
    highlights: [
      'Membuka operasi kontrak logistik & bonus pendapatan lintas pelabuhan/industri',
      'Efisiensi konsumsi solar & ketahanan beban tarik rangkaian berat',
    ],
  },
  {
    id: 'tourism',
    order: 3,
    title: 'Ekspansi Kereta Api Wisata & Heritage',
    shortTitle: 'KA Wisata',
    subtitle: 'Buka layanan kereta tematik, panorama & perjalanan rekreasi margin tinggi di jalur pegunungan.',
    requiredResearchNodeId: 'rd_tourism_rail',
    highlights: [
      'Lonjakan okupansi & tarif kelas premium di koridor pegunungan & kota wisata',
      'Prasyarat pengembangan Suite Class Compartment & layanan hospitality papan atas',
    ],
  },
  {
    id: 'commuter_electrification',
    order: 4,
    title: 'Ekspansi Commuter Line & Program Elektrifikasi',
    shortTitle: 'Commuter & LAA',
    subtitle: 'Elektrifikasi jalur LAA 1500V DC dan pembukaan penuh seluruh Stasiun Lingkar Jabodetabek.',
    requiredResearchNodeId: 'rd_jabodetabek_electrification',
    highlights: [
      'Membuka seluruh stasiun Lingkar Jabodetabek (Jakarta Kota, Manggarai, Tanah Abang, Sudirman, Duri, Kampung Bandan, dll.)',
      'Membuka akses ekspansi cabang KRL Bogor, Tangerang/Soetta, Serpong, Tanjung Priok & Nambo',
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
      { id: 'cmp_aero_cab', code: 'KABIN-A', name: 'Desain Kabin Aerodinamis', rpCost: 6, cashCost: 450_000_000 },
      { id: 'cmp_hs_bogie', code: 'BOGIE-K5', name: 'Bogie Kecepatan Tinggi', rpCost: 8, cashCost: 500_000_000 },
    ],
    unlocksLocos: ['CC203'],
  },
  {
    id: 'rd_exec_gen1',
    tier: 1,
    row: 1,
    branch: 'coach_exec',
    title: 'Eksekutif Gen 1 (Era Argo Klasik)',
    eraLabel: '1995 · Jendela Kotak Lebar',
    shortDesc: 'Kereta Eksekutif K1 Gen 1 bodi baja karbon (52 kursi) dengan jendela kotak lebar khas era Argo perdana.',
    prereqIds: ['rd_base_ops'],
    rpCost: 40,
    cashCost: 3_000_000_000,
    components: [
      { id: 'cmp_k1_frame', code: 'RANGKA-K1', name: 'Rangka Baja Karbon K1', rpCost: 8, cashCost: 500_000_000 },
      { id: 'cmp_central_ac', code: 'AC-SENTRAL', name: 'Sistem AC Sentral Kabin', rpCost: 7, cashCost: 450_000_000 },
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
      { id: 'cmp_galley', code: 'DAPUR-M1', name: 'Modul Dapur & Pemanas Rel', rpCost: 5, cashCost: 350_000_000 },
      { id: 'cmp_dining_int', code: 'REST-INT', name: 'Interior Restorasi & Meja', rpCost: 5, cashCost: 300_000_000 },
    ],
    unlocksCarriages: ['M1_DINING'],
  },

  // TIER 2 — Stainless Steel, Airplane Windows, Flood Loco & Freight Expansion
  {
    id: 'rd_hydraulic_flood',
    tier: 2,
    row: 0,
    branch: 'traction',
    title: 'Transmisi Hidrolik Tahan Banjir (BB 304)',
    eraLabel: '2005 · Mitigasi Banjir',
    shortDesc: 'Lokomotif diesel-hidrolik BB 304 tahan genangan; siagakan di depo stasiun untuk menembus petak banjir.',
    prereqIds: ['rd_loco_aero'],
    rpCost: 55,
    cashCost: 3_500_000_000,
    components: [
      { id: 'cmp_hydro_tx', code: 'TX-HIDRO', name: 'Transmisi Diesel-Hidrolik', rpCost: 10, cashCost: 650_000_000 },
      { id: 'cmp_water_seal', code: 'SEAL-AIR', name: 'Segel Kedap Air Gandar', rpCost: 9, cashCost: 550_000_000 },
    ],
    unlocksLocos: ['BB304'],
  },
  {
    id: 'rd_airplane_window_k1',
    tier: 2,
    row: 1,
    branch: 'coach_exec',
    title: 'Eksekutif Gen 2 (Jendela Pesawat)',
    eraLabel: '2014–2018 · New Image',
    shortDesc: 'Bodi baja nirkarat (stainless steel) dengan jendela kecil individual ala kabin pesawat & bagasi tertutup.',
    prereqIds: ['rd_exec_gen1'],
    rpCost: 70,
    cashCost: 4_500_000_000,
    components: [
      { id: 'cmp_ss_body_k1', code: 'BODI-SS', name: 'Panel Bodi Stainless Steel', rpCost: 12, cashCost: 800_000_000 },
      { id: 'cmp_aero_win', code: 'KACA-PSW', name: 'Jendela Kabin Pesawat', rpCost: 10, cashCost: 600_000_000 },
      { id: 'cmp_overhead_bin', code: 'BAGASI-K1', name: 'Kompartemen Bagasi Tertutup', rpCost: 8, cashCost: 500_000_000 },
    ],
    unlocksCarriages: ['K1_GEN2'],
  },
  {
    id: 'rd_stainless_k3',
    tier: 2,
    row: 2,
    branch: 'coach_eco',
    title: 'Ekonomi Gen 2 Premium (K3 80)',
    eraLabel: '2016–2018 · Stainless',
    shortDesc: 'Transformasi Ekonomi dari 106 kursi berhadapan menjadi 80 kursi reclining berbodi stainless steel.',
    prereqIds: ['rd_base_ops', 'rd_dining_m1'],
    rpCost: 60,
    cashCost: 4_000_000_000,
    components: [
      { id: 'cmp_ss_k3', code: 'RANGKA-SS', name: 'Rangka Stainless K3', rpCost: 10, cashCost: 700_000_000 },
      { id: 'cmp_recline_80', code: 'SEAT-80', name: 'Kursi Reclining 80-Seat', rpCost: 9, cashCost: 550_000_000 },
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
    shortDesc: 'Membuka divisi angkutan barang & logistik antarkota (+10% efisiensi beban tarik & kontrak logistik).',
    prereqIds: ['rd_loco_aero'],
    rpCost: 85,
    cashCost: 6_500_000_000,
    components: [
      { id: 'cmp_heavy_brake', code: 'REM-BRT', name: 'Sistem Rem Rangkaian Berat', rpCost: 12, cashCost: 900_000_000 },
      { id: 'cmp_hd_coupler', code: 'COUP-HD', name: 'Coupler Tarik Beban Tinggi', rpCost: 10, cashCost: 850_000_000 },
      { id: 'cmp_cargo_lic', code: 'IZIN-LOG', name: 'Lisensi Koridor Logistik', rpCost: 12, cashCost: 1_000_000_000 },
    ],
    unlocksExpansion: 'freight',
    bonusLabel: 'Buka Ekspansi KA Barang',
  },

  // TIER 3 — Heavy Dual-Cab, Hybrid MP1 & Tourism Expansion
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
      { id: 'cmp_dual_cab', code: 'SASIS-206', name: 'Sasis Kabin Ganda CM20EMP', rpCost: 16, cashCost: 1_200_000_000 },
      { id: 'cmp_acdc_motor', code: 'TRAKSI-HD', name: 'Motor Traksi AC-DC Berat', rpCost: 14, cashCost: 1_100_000_000 },
      { id: 'cmp_dyn_brake', code: 'REM-DYN', name: 'Rem Dinamis Elektronik', rpCost: 12, cashCost: 950_000_000 },
    ],
    unlocksLocos: ['CC206'],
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
      { id: 'cmp_genset_260', code: 'GEN-260', name: 'Genset Kompak 260 kW', rpCost: 14, cashCost: 900_000_000 },
      { id: 'cmp_acoustic_wall', code: 'PEREDAM', name: 'Sekat Peredam Restorasi', rpCost: 12, cashCost: 750_000_000 },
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
    shortDesc: 'Membuka divisi Kereta Wisata & Panorama untuk jalur pegunungan dan destinasi rekreasi unggulan.',
    prereqIds: ['rd_airplane_window_k1', 'rd_dining_m1'],
    rpCost: 120,
    cashCost: 9_000_000_000,
    components: [
      { id: 'cmp_pano_glass', code: 'KACA-PANO', name: 'Kaca Panorama Anti-UV', rpCost: 16, cashCost: 1_200_000_000 },
      { id: 'cmp_lounge_her', code: 'LOUNGE-W', name: 'Interior Lounge Heritage', rpCost: 14, cashCost: 1_100_000_000 },
      { id: 'cmp_tour_cert', code: 'SERT-WST', name: 'Sertifikasi Lintas Wisata', rpCost: 14, cashCost: 1_000_000_000 },
    ],
    unlocksExpansion: 'tourism',
    bonusLabel: 'Buka Ekspansi KA Wisata',
  },

  // TIER 4 — Gen 3 New Generation & Jabodetabek Electrification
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
      { id: 'cmp_edoor_k1', code: 'PINTU-EL', name: 'Pintu Geser Elektrik Otomatis', rpCost: 18, cashCost: 1_500_000_000 },
      { id: 'cmp_lam_glass', code: 'KACA-UV3', name: 'Kaca Laminasi Tolak Panas', rpCost: 16, cashCost: 1_300_000_000 },
      { id: 'cmp_air_susp', code: 'BOGIE-K10', name: 'Suspensi Udara Bogie K10', rpCost: 18, cashCost: 1_400_000_000 },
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
      { id: 'cmp_captain_72', code: 'SEAT-72', name: 'Kursi Captain-Seat Putar 72', rpCost: 16, cashCost: 1_200_000_000 },
      { id: 'cmp_pids_k3', code: 'PIDS-NG', name: 'Pintu Elektrik & PIDS Kabin', rpCost: 14, cashCost: 1_100_000_000 },
      { id: 'cmp_tinted_k3', code: 'KACA-NG', name: 'Kaca Gelap Panoramik', rpCost: 14, cashCost: 1_000_000_000 },
    ],
    unlocksCarriages: ['K3_NEWGEN'],
  },
  {
    id: 'rd_jabodetabek_electrification',
    tier: 4,
    row: 3,
    branch: 'expansion',
    title: 'Commuter Line & Elektrifikasi Jabodetabek',
    eraLabel: 'Ekspansi Tahap 4 · LAA 1500V',
    shortDesc: 'Program elektrifikasi jalur & pembukaan penuh Lingkar Jabodetabek (Jakarta Kota, Manggarai, Tanah Abang, Sudirman, Duri, dll.).',
    prereqIds: ['rd_freight_ops', 'rd_tourism_rail'],
    rpCost: 180,
    cashCost: 14_000_000_000,
    components: [
      { id: 'cmp_laa_1500', code: 'LAA-1500V', name: 'Jaringan LAA 1500V DC', rpCost: 22, cashCost: 2_200_000_000 },
      { id: 'cmp_substation', code: 'GARDU-TR', name: 'Gardu Traksi Jabodetabek', rpCost: 20, cashCost: 2_000_000_000 },
      { id: 'cmp_elec_sig', code: 'SINYAL-EL', name: 'Persinyalan Blok Elektrik Padat', rpCost: 18, cashCost: 1_800_000_000 },
    ],
    unlocksExpansion: 'commuter_electrification',
    unlocksJabodetabekRing: true,
    bonusLabel: 'Buka Lingkar Jabodetabek & KRL',
  },

  // TIER 5 — Pinnacle Suite Class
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
      { id: 'cmp_sleeper_180', code: 'POD-180', name: 'Kabin Sleeper Rebah 180°', rpCost: 24, cashCost: 2_500_000_000 },
      { id: 'cmp_suite_door', code: 'PINTU-LX', name: 'Pintu Kompartemen Privat', rpCost: 20, cashCost: 2_000_000_000 },
      { id: 'cmp_first_ife', code: 'IFE-LX', name: 'Sistem Hiburan First Class', rpCost: 18, cashCost: 1_800_000_000 },
    ],
    unlocksCarriages: ['K1_LUXURY'],
  },
];

export const RESEARCH_NODE_MAP: Record<string, ResearchNodeDef> = Object.fromEntries(
  RESEARCH_TREE_NODES.map((n) => [n.id, n])
);

export const ALL_RESEARCH_NODE_IDS = RESEARCH_TREE_NODES.map((n) => n.id);
export const ALL_EXPANSION_IDS: CareerExpansionId[] = [
  'passenger',
  'freight',
  'tourism',
  'commuter_electrification',
];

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
    unlockedNodeIds: ['rd_base_ops'],
    unlockedExpansions: ['passenger'],
  };
}

export function getResearchState(state?: GameState | null): ResearchState {
  if (!state) return createInitialResearchState('career');
  if (state.company.gameMode === 'sandbox') {
    return state.research ?? createInitialResearchState('sandbox');
  }
  if (!state.research) {
    // Legacy save before R&D existed: keep existing unlocked gear working seamlessly
    return {
      researchPoints: 60,
      lifetimeResearchPoints: 60,
      unlockedNodeIds: [...ALL_RESEARCH_NODE_IDS],
      unlockedExpansions: [...ALL_EXPANSION_IDS],
    };
  }
  return state.research;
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
  const research = getResearchState(state);
  if (research.unlockedNodeIds.includes(nodeId)) {
    return { ok: false, reason: 'Tahap riset sudah terbuka' };
  }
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
