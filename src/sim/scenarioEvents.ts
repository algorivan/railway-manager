import opsFinanceTweeRaw from '../../docs/twine/src/sepur-scenarios-ops-finance.twee?raw';
import hrNetworkTweeRaw from '../../docs/twine/src/sepur-scenarios-hr-network.twee?raw';
import eventsEndgameTweeRaw from '../../docs/twine/src/sepur-scenarios-events-endgame.twee?raw';
import {
  TUTORIAL_STEP_BINDINGS,
  parseTweeDialogueStory,
  type DialoguePanelTarget,
  type DialogueRouteTabTarget,
  type ParsedDialogueScene,
} from './tutorialDialogue';
import { evaluateTrainMaintenance } from './maintenance';
import type { GameState } from './types';

export type ScenarioCategory =
  | 'tutorial'
  | 'ops'
  | 'finance'
  | 'hr'
  | 'network'
  | 'event'
  | 'endgame';

export interface ScenarioChoiceEffect {
  /** Twine outcome passage ID (e.g. SC11_A) */
  outcomeSceneId: string;
  /** Compact gameplay effect hint shown on the reply chip */
  effectHint: string;
  cashDelta?: number;
  reputationDelta?: number;
  otpDelta?: number;
  fuelDeltaLiters?: number;
  repairAllLowTrains?: boolean;
  openPanel?: DialoguePanelTarget;
  routeTab?: DialogueRouteTabTarget;
}

export interface ScenarioEvalContext {
  day: number;
  hour: number;
  hasLossRoute: boolean;
  hasIdleTrain3h: boolean;
  hasOverpricedRoute: boolean;
  hasUnassignedRoute: boolean;
  hasCrewShortage: boolean;
  hasDiningCar: boolean;
  hasLuxuryOrExecCar: boolean;
}

export interface DynamicScenarioDef {
  number: number; // 11..44
  id: string;
  title: string;
  category: Exclude<ScenarioCategory, 'tutorial'>;
  priority: number;
  /** 9999 = one-shot milestone/unlock, otherwise repeatable after N sim days */
  cooldownDays: number;
  condition: (state: GameState, ctx: ScenarioEvalContext) => boolean;
  choiceEffects: ScenarioChoiceEffect[];
}

export const DYNAMIC_SCENARIO_SCENES: Record<string, ParsedDialogueScene> = {
  ...parseTweeDialogueStory(opsFinanceTweeRaw),
  ...parseTweeDialogueStory(hrNetworkTweeRaw),
  ...parseTweeDialogueStory(eventsEndgameTweeRaw),
};

const M = 1_000_000_000;
const JT = 1_000_000;

export const DYNAMIC_SCENARIOS: DynamicScenarioDef[] = [
  // ==========================================================================
  // KATEGORI 2: OPERASIONAL HARIAN & TEKNIS ARMADA (11–18)
  // ==========================================================================
  {
    number: 11,
    id: 'SC11_Overheat',
    title: 'Lokomotif Overheat Jam Sibuk',
    category: 'ops',
    priority: 95,
    cooldownDays: 5,
    condition: (s, ctx) =>
      Object.values(s.trainsets).some(
        (t) => t.status === 'breakdown' || evaluateTrainMaintenance(t, s.simTimeSec).isOverdue
      ) &&
      (ctx.hour >= 6 && ctx.hour <= 20),
    choiceEffects: [
      {
        outcomeSceneId: 'SC11_A',
        effectHint: '-Rp 2 M · Pulihkan Armada · +2 Rep',
        cashDelta: -2 * M,
        reputationDelta: 2,
        repairAllLowTrains: true,
      },
      {
        outcomeSceneId: 'SC11_B',
        effectHint: 'Gratis · -1 Rep',
        reputationDelta: -1,
      },
      {
        outcomeSceneId: 'SC11_C',
        effectHint: 'Hemat kas · -4 Rep',
        reputationDelta: -4,
      },
    ],
  },
  {
    number: 12,
    id: 'SC12_Solar_Kritis',
    title: 'Stok Solar Depo Kritis (<20%)',
    category: 'ops',
    priority: 92,
    cooldownDays: 3,
    condition: (s) =>
      Object.keys(s.trainsets).length > 0 &&
      s.fuel.currentLiters / Math.max(1, s.fuel.maxCapacityLiters) < 0.2,
    choiceEffects: [
      {
        outcomeSceneId: 'SC12_A',
        effectHint: '-Rp 45 jt · +3.000 L Solar',
        cashDelta: -45 * JT,
        fuelDeltaLiters: 3_000,
      },
      {
        outcomeSceneId: 'SC12_B',
        effectHint: 'Buka Depo Solar',
        openPanel: 'depot',
      },
    ],
  },
  {
    number: 13,
    id: 'SC13_Bengkel_Penuh',
    title: 'Antrean Bengkel Depo Penuh',
    category: 'ops',
    priority: 82,
    cooldownDays: 6,
    condition: (s) => {
      const trains = Object.values(s.trainsets);
      const inMaint = trains.filter(
        (t) => t.status === 'maintenance' && (t.maintenance?.activeServiceFacility ?? 'depot') !== 'balai_yasa'
      ).length;
      const needsMaint = trains.filter(
        (t) => evaluateTrainMaintenance(t, s.simTimeSec).isDueOrOverdue
      ).length;
      return inMaint >= s.fuel.serviceSlots && needsMaint > inMaint;
    },
    choiceEffects: [
      {
        outcomeSceneId: 'SC13_A',
        effectHint: '-Rp 1,5 M · Pulihkan Armada',
        cashDelta: -1.5 * M,
        repairAllLowTrains: true,
      },
      {
        outcomeSceneId: 'SC13_B',
        effectHint: 'Buka Depo Bengkel',
        openPanel: 'depot',
      },
    ],
  },
  {
    number: 14,
    id: 'SC14_Solar_Mahal',
    title: 'Lonjakan Harga Solar Industri',
    category: 'ops',
    priority: 65,
    cooldownDays: 7,
    condition: (s) => s.fuel.marketPricePerLiter >= 14_000,
    choiceEffects: [
      {
        outcomeSceneId: 'SC14_A',
        effectHint: '-Rp 44 jt · +4.000 L Solar',
        cashDelta: -44 * JT,
        fuelDeltaLiters: 4_000,
      },
      {
        outcomeSceneId: 'SC14_B',
        effectHint: 'Buka Analisis Keuangan',
        openPanel: 'staff',
      },
    ],
  },
  {
    number: 15,
    id: 'SC15_Solar_Murah',
    title: 'Promo Harga Solar Industri Turun',
    category: 'ops',
    priority: 64,
    cooldownDays: 7,
    condition: (s) =>
      s.fuel.marketPricePerLiter <= 11_000 &&
      s.fuel.currentLiters / Math.max(1, s.fuel.maxCapacityLiters) < 0.85,
    choiceEffects: [
      {
        outcomeSceneId: 'SC15_A',
        effectHint: '-Rp 48 jt · +5.000 L Solar',
        cashDelta: -48 * JT,
        fuelDeltaLiters: 5_000,
      },
      {
        outcomeSceneId: 'SC15_B',
        effectHint: 'Buka Depo Solar',
        openPanel: 'depot',
      },
    ],
  },
  {
    number: 16,
    id: 'SC16_Dinas_Idle',
    title: 'Peluang Optimasi Dinas Idle Kereta',
    category: 'ops',
    priority: 70,
    cooldownDays: 8,
    condition: (s, ctx) => Object.keys(s.trainsets).length >= 1 && ctx.hasIdleTrain3h,
    choiceEffects: [
      {
        outcomeSceneId: 'SC16_A',
        effectHint: 'Buka Menu Armada',
        openPanel: 'fleet',
      },
      {
        outcomeSceneId: 'SC16_B',
        effectHint: '+1 Reputasi',
        reputationDelta: 1,
      },
    ],
  },
  {
    number: 17,
    id: 'SC17_Turnaround_Mepet',
    title: 'Keterlambatan Berantai Turnaround Mepet',
    category: 'ops',
    priority: 76,
    cooldownDays: 7,
    condition: (s) =>
      s.otpPercent < 80 && Object.values(s.routes).some((r) => r.turnaroundMin < 25),
    choiceEffects: [
      {
        outcomeSceneId: 'SC17_A',
        effectHint: 'Buka Jadwal 24H',
        openPanel: 'routes',
        routeTab: 'timetable',
      },
      {
        outcomeSceneId: 'SC17_B',
        effectHint: '-Rp 1 M · +3% OTP · +2 Rep',
        cashDelta: -1 * M,
        otpDelta: 3,
        reputationDelta: 2,
      },
    ],
  },
  {
    number: 18,
    id: 'SC18_Sidak_Keselamatan',
    title: 'Sidak Keselamatan Balai Yasa & Dirjen KA',
    category: 'ops',
    priority: 58,
    cooldownDays: 10,
    condition: (s, ctx) => ctx.day >= 4 && Object.keys(s.trainsets).length >= 2,
    choiceEffects: [
      {
        outcomeSceneId: 'SC18_A',
        effectHint: '+Rp 1,75 M bersih · +4 Rep',
        cashDelta: 1.75 * M,
        reputationDelta: 4,
      },
      {
        outcomeSceneId: 'SC18_B',
        effectHint: '+1 Reputasi',
        reputationDelta: 1,
      },
    ],
  },

  // ==========================================================================
  // KATEGORI 3: KOMERSIAL, TARIF & ANALISIS KEUANGAN (19–25)
  // ==========================================================================
  {
    number: 19,
    id: 'SC19_Tiket_Perdana',
    title: 'Pendapatan Tiket Perdana & Pembukuan',
    category: 'finance',
    priority: 88,
    cooldownDays: 9999,
    condition: (s) => s.finance.lifetimeRevenue > 0,
    choiceEffects: [
      {
        outcomeSceneId: 'SC19_A',
        effectHint: 'Buka Analisis Keuangan',
        openPanel: 'staff',
      },
      {
        outcomeSceneId: 'SC19_B',
        effectHint: 'Lanjut Operasi',
      },
    ],
  },
  {
    number: 20,
    id: 'SC20_Relasi_Rugi',
    title: 'Peringatan Audit: Ada Relasi Merugi',
    category: 'finance',
    priority: 86,
    cooldownDays: 6,
    condition: (_s, ctx) => ctx.hasLossRoute,
    choiceEffects: [
      {
        outcomeSceneId: 'SC20_A',
        effectHint: 'Buka Analisis Keuangan',
        openPanel: 'staff',
      },
      {
        outcomeSceneId: 'SC20_B',
        effectHint: '-Rp 1,2 M · +3 Rep',
        cashDelta: -1.2 * M,
        reputationDelta: 3,
      },
    ],
  },
  {
    number: 21,
    id: 'SC21_Perang_Tarif_Tol',
    title: 'Persaingan Bus AKAP & Tol Trans-Jawa',
    category: 'finance',
    priority: 55,
    cooldownDays: 10,
    condition: (s, ctx) => ctx.day >= 3 && Object.keys(s.routes).length >= 1,
    choiceEffects: [
      {
        outcomeSceneId: 'SC21_A',
        effectHint: '-Rp 1,8 M · +4 Rep',
        cashDelta: -1.8 * M,
        reputationDelta: 4,
      },
      {
        outcomeSceneId: 'SC21_B',
        effectHint: 'Buka Rute → Tarif',
        openPanel: 'routes',
        routeTab: 'routes',
      },
    ],
  },
  {
    number: 22,
    id: 'SC22_Charter_Korporat',
    title: 'Permintaan Charter Kereta Korporat',
    category: 'finance',
    priority: 62,
    cooldownDays: 8,
    condition: (s, ctx) =>
      ctx.hasLuxuryOrExecCar && s.fuel.currentLiters >= 2_000 && ctx.day >= 2,
    choiceEffects: [
      {
        outcomeSceneId: 'SC22_A',
        effectHint: '+Rp 3 M · -1.500 L Solar · +2 Rep',
        cashDelta: 3 * M,
        fuelDeltaLiters: -1_500,
        reputationDelta: 2,
      },
      {
        outcomeSceneId: 'SC22_B',
        effectHint: '+1 Reputasi',
        reputationDelta: 1,
      },
    ],
  },
  {
    number: 23,
    id: 'SC23_Keluhan_Tarif',
    title: 'Keluhan Penumpang: Tarif Terlalu Tinggi',
    category: 'finance',
    priority: 74,
    cooldownDays: 6,
    condition: (_s, ctx) => ctx.hasOverpricedRoute,
    choiceEffects: [
      {
        outcomeSceneId: 'SC23_A',
        effectHint: 'Buka Rute → Tarif',
        openPanel: 'routes',
        routeTab: 'routes',
      },
      {
        outcomeSceneId: 'SC23_B',
        effectHint: '-Rp 1 M · +3 Rep',
        cashDelta: -1 * M,
        reputationDelta: 3,
      },
    ],
  },
  {
    number: 24,
    id: 'SC24_Koridor_Defisit',
    title: 'Peluang Emas: Koridor Defisit Penumpang',
    category: 'finance',
    priority: 52,
    cooldownDays: 9,
    condition: (s, ctx) => ctx.day >= 2 && Object.keys(s.routes).length < 6,
    choiceEffects: [
      {
        outcomeSceneId: 'SC24_A',
        effectHint: '+Rp 1 M · Buka + Relasi',
        cashDelta: 1 * M,
        openPanel: 'routes',
        routeTab: 'new',
      },
      {
        outcomeSceneId: 'SC24_B',
        effectHint: 'Simpan untuk nanti',
      },
    ],
  },
  {
    number: 25,
    id: 'SC25_Evaluasi_TAC',
    title: 'Negosiasi Biaya Akses Rel (TAC) & Efisiensi',
    category: 'finance',
    priority: 56,
    cooldownDays: 12,
    condition: (s) => s.totalTripsCompleted >= 6 && s.otpPercent >= 82,
    choiceEffects: [
      {
        outcomeSceneId: 'SC25_A',
        effectHint: '+Rp 1,75 M · Buka Keuangan',
        cashDelta: 1.75 * M,
        openPanel: 'staff',
      },
      {
        outcomeSceneId: 'SC25_B',
        effectHint: '+Rp 750 jt · +3 Rep',
        cashDelta: 0.75 * M,
        reputationDelta: 3,
      },
    ],
  },

  // ==========================================================================
  // KATEGORI 4: SDM, KRU & LAYANAN PENUMPANG (26–30)
  // ==========================================================================
  {
    number: 26,
    id: 'SC26_Kurang_Kru',
    title: 'Krisis Kekurangan Masinis & Kondektur',
    category: 'hr',
    priority: 84,
    cooldownDays: 6,
    condition: (_s, ctx) => ctx.hasCrewShortage,
    choiceEffects: [
      {
        outcomeSceneId: 'SC26_A',
        effectHint: '-Rp 1,5 M · +2% OTP · +2 Rep',
        cashDelta: -1.5 * M,
        otpDelta: 2,
        reputationDelta: 2,
      },
      {
        outcomeSceneId: 'SC26_B',
        effectHint: 'Buka Keuangan → SDM',
        openPanel: 'staff',
      },
    ],
  },
  {
    number: 27,
    id: 'SC27_Pelatihan_Kru',
    title: 'Program Pelatihan & Sertifikasi Kru',
    category: 'hr',
    priority: 54,
    cooldownDays: 11,
    condition: (s) =>
      s.staff.masinis + s.staff.kondektur + s.staff.teknisi + s.staff.stasiun >= 12 &&
      s.cash >= 3 * M,
    choiceEffects: [
      {
        outcomeSceneId: 'SC27_A',
        effectHint: '-Rp 2,5 M · +5 Rep · +3% OTP',
        cashDelta: -2.5 * M,
        reputationDelta: 5,
        otpDelta: 3,
      },
      {
        outcomeSceneId: 'SC27_B',
        effectHint: '-Rp 600 jt · +2 Rep',
        cashDelta: -600 * JT,
        reputationDelta: 2,
      },
    ],
  },
  {
    number: 28,
    id: 'SC28_Viral_Kereta_Makan',
    title: 'Viral Positif: Kuliner Kereta Makan & Kabin Bersih',
    category: 'hr',
    priority: 60,
    cooldownDays: 10,
    condition: (s, ctx) => ctx.hasDiningCar && s.otpPercent >= 85 && s.totalTripsCompleted >= 3,
    choiceEffects: [
      {
        outcomeSceneId: 'SC28_A',
        effectHint: '+Rp 1,5 M · +4 Rep',
        cashDelta: 1.5 * M,
        reputationDelta: 4,
      },
      {
        outcomeSceneId: 'SC28_B',
        effectHint: '+5 Reputasi',
        reputationDelta: 5,
      },
    ],
  },
  {
    number: 29,
    id: 'SC29_Protes_Batal',
    title: 'Protes Penumpang Akibat Status BATAL',
    category: 'hr',
    priority: 78,
    cooldownDays: 6,
    condition: (_s, ctx) => ctx.hasUnassignedRoute,
    choiceEffects: [
      {
        outcomeSceneId: 'SC29_A',
        effectHint: '-Rp 1,2 M · +3 Rep · Buka Armada',
        cashDelta: -1.2 * M,
        reputationDelta: 3,
        openPanel: 'fleet',
      },
      {
        outcomeSceneId: 'SC29_B',
        effectHint: 'Buka Papan Jadwal',
        openPanel: 'timetable',
      },
    ],
  },
  {
    number: 30,
    id: 'SC30_Reputasi_Bintang4',
    title: 'Reputasi 4,0 bintang dan Layanan Priority',
    category: 'hr',
    priority: 85,
    cooldownDays: 9999,
    condition: (s) => s.reputation >= 80,
    choiceEffects: [
      {
        outcomeSceneId: 'SC30_A',
        effectHint: '+Rp 8 M',
        cashDelta: 8 * M,
      },
      {
        outcomeSceneId: 'SC30_B',
        effectHint: '+Rp 8 M · Buka Armada',
        cashDelta: 8 * M,
        openPanel: 'fleet',
      },
    ],
  },

  // ==========================================================================
  // KATEGORI 5: EKSPANSI JARINGAN, REGIONAL & HERITAGE (31–37)
  // ==========================================================================
  {
    number: 31,
    id: 'SC31_Jabodetabek',
    title: 'Mandat Komuter Lingkar Jabodetabek',
    category: 'network',
    priority: 66,
    cooldownDays: 9999,
    condition: (s) => Boolean(s.stations['JAKK']?.unlocked || s.stations['MRI']?.unlocked),
    choiceEffects: [
      {
        outcomeSceneId: 'SC31_A',
        effectHint: '+Rp 4 M · Buka Koridor',
        cashDelta: 4 * M,
        openPanel: 'routes',
        routeTab: 'network',
      },
      {
        outcomeSceneId: 'SC31_B',
        effectHint: '+Rp 2 M',
        cashDelta: 2 * M,
      },
    ],
  },
  {
    number: 32,
    id: 'SC32_Bandara_Soetta',
    title: 'Proyek Kereta Bandara Soekarno-Hatta',
    category: 'network',
    priority: 68,
    cooldownDays: 9999,
    condition: (s) => Boolean(s.stations['BST']?.unlocked),
    choiceEffects: [
      {
        outcomeSceneId: 'SC32_A',
        effectHint: '+Rp 3 M · +2 Rep',
        cashDelta: 3 * M,
        reputationDelta: 2,
      },
      {
        outcomeSceneId: 'SC32_B',
        effectHint: 'Buka Koridor',
        openPanel: 'routes',
        routeTab: 'network',
      },
    ],
  },
  {
    number: 33,
    id: 'SC33_Sukabumi',
    title: 'Jalur Pegunungan Jakarta Kota – Sukabumi',
    category: 'network',
    priority: 67,
    cooldownDays: 9999,
    condition: (s) => Boolean(s.stations['SI']?.unlocked || s.stations['BOO']?.unlocked),
    choiceEffects: [
      {
        outcomeSceneId: 'SC33_A',
        effectHint: '+Rp 3 M · Buka + Relasi',
        cashDelta: 3 * M,
        openPanel: 'routes',
        routeTab: 'new',
      },
      {
        outcomeSceneId: 'SC33_B',
        effectHint: '+1 Reputasi',
        reputationDelta: 1,
      },
    ],
  },
  {
    number: 34,
    id: 'SC34_Cilacap',
    title: 'Cabang Selatan Maos – Cilacap',
    category: 'network',
    priority: 67,
    cooldownDays: 9999,
    condition: (s) => Boolean(s.stations['CP']?.unlocked || s.stations['MA']?.unlocked),
    choiceEffects: [
      {
        outcomeSceneId: 'SC34_A',
        effectHint: '+Rp 3 M · Buka + Relasi',
        cashDelta: 3 * M,
        openPanel: 'routes',
        routeTab: 'new',
      },
      {
        outcomeSceneId: 'SC34_B',
        effectHint: '+1 Reputasi',
        reputationDelta: 1,
      },
    ],
  },
  {
    number: 35,
    id: 'SC35_Heritage_Garut',
    title: 'Reaktivasi Jalur Heritage Cibatu – Garut',
    category: 'network',
    priority: 63,
    cooldownDays: 9999,
    condition: (s) => Boolean(s.stations['BD']?.unlocked) && s.totalTripsCompleted >= 4,
    choiceEffects: [
      {
        outcomeSceneId: 'SC35_A',
        effectHint: '+Rp 4 M · +3 Rep · Buka Koridor',
        cashDelta: 4 * M,
        reputationDelta: 3,
        openPanel: 'routes',
        routeTab: 'network',
      },
      {
        outcomeSceneId: 'SC35_B',
        effectHint: 'Tinjau nanti',
      },
    ],
  },
  {
    number: 36,
    id: 'SC36_Heritage_Demak',
    title: 'Reaktivasi Jalur Heritage Demak',
    category: 'network',
    priority: 63,
    cooldownDays: 9999,
    condition: (s) => Boolean(s.stations['SMT']?.unlocked || s.stations['CN']?.unlocked) && s.totalTripsCompleted >= 6,
    choiceEffects: [
      {
        outcomeSceneId: 'SC36_A',
        effectHint: '+Rp 4 M · +3 Rep · Buka Koridor',
        cashDelta: 4 * M,
        reputationDelta: 3,
        openPanel: 'routes',
        routeTab: 'network',
      },
      {
        outcomeSceneId: 'SC36_B',
        effectHint: 'Simpan untuk nanti',
      },
    ],
  },
  {
    number: 37,
    id: 'SC37_Trans_Jawa',
    title: 'Tantangan Besar: Lintas Trans-Jawa Penuh',
    category: 'network',
    priority: 80,
    cooldownDays: 9999,
    condition: (s) => Boolean(s.stations['GMR']?.unlocked && s.stations['SGU']?.unlocked),
    choiceEffects: [
      {
        outcomeSceneId: 'SC37_A',
        effectHint: '+Rp 10 M · +4 Rep · Buka + Relasi',
        cashDelta: 10 * M,
        reputationDelta: 4,
        openPanel: 'routes',
        routeTab: 'new',
      },
      {
        outcomeSceneId: 'SC37_B',
        effectHint: '+Rp 10 M · Buka Armada',
        cashDelta: 10 * M,
        openPanel: 'fleet',
      },
    ],
  },

  // ==========================================================================
  // KATEGORI 6: EVENT MUSIMAN, CUACA & DINAMIKA PUBLIK (38–42)
  // ==========================================================================
  {
    number: 38,
    id: 'SC38_Mudik_Lebaran',
    title: 'Puncak Angkutan Mudik & Arus Balik Lebaran',
    category: 'event',
    priority: 72,
    cooldownDays: 14,
    condition: (s, ctx) => ctx.day >= 5 && ctx.day % 14 === 5 && Object.keys(s.trainsets).length >= 2,
    choiceEffects: [
      {
        outcomeSceneId: 'SC38_A',
        effectHint: '+Rp 6 M · -2.500 L Solar · +3 Rep',
        cashDelta: 6 * M,
        fuelDeltaLiters: -2_500,
        reputationDelta: 3,
      },
      {
        outcomeSceneId: 'SC38_B',
        effectHint: '+Rp 3 M · +6 Rep',
        cashDelta: 3 * M,
        reputationDelta: 6,
      },
    ],
  },
  {
    number: 39,
    id: 'SC39_Libur_Nataru',
    title: 'Musim Libur Nataru & Wisata Jawa',
    category: 'event',
    priority: 69,
    cooldownDays: 14,
    condition: (s, ctx) => ctx.day >= 9 && ctx.day % 14 === 9 && Object.keys(s.routes).length >= 1,
    choiceEffects: [
      {
        outcomeSceneId: 'SC39_A',
        effectHint: '+Rp 4 M · +3 Rep',
        cashDelta: 4 * M,
        reputationDelta: 3,
      },
      {
        outcomeSceneId: 'SC39_B',
        effectHint: '+Rp 2 M · +5 Rep',
        cashDelta: 2 * M,
        reputationDelta: 5,
      },
    ],
  },
  {
    number: 40,
    id: 'SC40_Longsor_Selatan',
    title: 'Gangguan Cuaca: Longsor Jalur Selatan',
    category: 'event',
    priority: 73,
    cooldownDays: 12,
    condition: (s, ctx) => ctx.day >= 7 && ctx.day % 12 === 7 && Object.keys(s.trainsets).length >= 1,
    choiceEffects: [
      {
        outcomeSceneId: 'SC40_A',
        effectHint: '-Rp 2,5 M · +4 Rep',
        cashDelta: -2.5 * M,
        reputationDelta: 4,
      },
      {
        outcomeSceneId: 'SC40_B',
        effectHint: '-Rp 500 jt · -1% OTP · +1 Rep',
        cashDelta: -500 * JT,
        otpDelta: -1,
        reputationDelta: 1,
      },
    ],
  },
  {
    number: 41,
    id: 'SC41_Banjir_Pantura',
    title: 'Banjir Rob Lintas Pantura',
    category: 'event',
    priority: 71,
    cooldownDays: 12,
    condition: (s, ctx) => ctx.day >= 10 && ctx.day % 12 === 10 && Object.keys(s.trainsets).length >= 1,
    choiceEffects: [
      {
        outcomeSceneId: 'SC41_A',
        effectHint: '-Rp 2 M · +3 Rep',
        cashDelta: -2 * M,
        reputationDelta: 3,
      },
      {
        outcomeSceneId: 'SC41_B',
        effectHint: '-Rp 1 M · +2 Rep',
        cashDelta: -1 * M,
        reputationDelta: 2,
      },
    ],
  },
  {
    number: 42,
    id: 'SC42_Hari_KA_Nasional',
    title: 'Hari Kereta Api Nasional & Festival Railfans',
    category: 'event',
    priority: 61,
    cooldownDays: 15,
    condition: (s, ctx) => ctx.day >= 6 && ctx.day % 15 === 6 && Object.keys(s.trainsets).length >= 2,
    choiceEffects: [
      {
        outcomeSceneId: 'SC42_A',
        effectHint: '-Rp 1 M · +7 Rep',
        cashDelta: -1 * M,
        reputationDelta: 7,
      },
      {
        outcomeSceneId: 'SC42_B',
        effectHint: '+Rp 2 M · +4 Rep',
        cashDelta: 2 * M,
        reputationDelta: 4,
      },
    ],
  },

  // ==========================================================================
  // KATEGORI 7: MISI STRATEGIS & ENDGAME DIREKSI (43–44)
  // ==========================================================================
  {
    number: 43,
    id: 'SC43_Audit_Nasional',
    title: 'Audit Kinerja & Tender Konsesi Nasional',
    category: 'endgame',
    priority: 90,
    cooldownDays: 9999,
    condition: (s) =>
      Object.keys(s.trainsets).length >= 4 && s.reputation >= 75 && s.totalTripsCompleted >= 12,
    choiceEffects: [
      {
        outcomeSceneId: 'SC43_A',
        effectHint: '+Rp 15 M · +5 Rep',
        cashDelta: 15 * M,
        reputationDelta: 5,
      },
      {
        outcomeSceneId: 'SC43_B',
        effectHint: '+Rp 10 M · +8 Rep',
        cashDelta: 10 * M,
        reputationDelta: 8,
      },
    ],
  },
  {
    number: 44,
    id: 'SC44_Endgame_Nusantara',
    title: 'Puncak Karir: Operator Kereta Api Terbaik Nusantara',
    category: 'endgame',
    priority: 98,
    cooldownDays: 9999,
    condition: (s) =>
      Boolean(s.stations['GMR']?.unlocked && s.stations['SGU']?.unlocked) &&
      s.reputation >= 80 &&
      s.totalTripsCompleted >= 20,
    choiceEffects: [
      {
        outcomeSceneId: 'SC44_A',
        effectHint: '+Rp 25 M · +10 Rep',
        cashDelta: 25 * M,
        reputationDelta: 10,
      },
      {
        outcomeSceneId: 'SC44_B',
        effectHint: '+Rp 15 M · +12 Rep',
        cashDelta: 15 * M,
        reputationDelta: 12,
      },
    ],
  },
];

export const DYNAMIC_SCENARIOS_BY_ID: Record<string, DynamicScenarioDef> = Object.fromEntries(
  DYNAMIC_SCENARIOS.map((sc) => [sc.id, sc])
);

export interface UnifiedScenarioSummary {
  number: number;
  id: string;
  title: string;
  category: ScenarioCategory;
}

/** Complete catalog of all 44 Twine scenarios (1–10 Tutorial + 11–44 Dynamic) */
export const ALL_44_SCENARIOS: UnifiedScenarioSummary[] = [
  ...Object.values(TUTORIAL_STEP_BINDINGS).map((b) => ({
    number: b.step,
    id: b.sceneId,
    title: b.objective,
    category: 'tutorial' as const,
  })),
  ...DYNAMIC_SCENARIOS.map((d) => ({
    number: d.number,
    id: d.id,
    title: d.title,
    category: d.category,
  })),
];

export const SCENARIO_COOLDOWN_SIM_SEC = 6 * 3600; // minimum 6 sim hours between dynamic popups

/**
 * Pure trigger evaluator: picks the highest-priority eligible dynamic scenario
 * whose condition matches live GameState and whose cooldown has elapsed.
 */
export function evaluateDynamicScenarioTrigger(
  state: GameState,
  ctx: ScenarioEvalContext
): DynamicScenarioDef | null {
  if (state.tutorialStep !== 'done') return null;
  if (state.activeScenarioId || state.activeStoryBeat) return null;

  const lastTrigger = state.lastScenarioTriggerSec ?? 0;
  if (lastTrigger > 0 && state.simTimeSec - lastTrigger < SCENARIO_COOLDOWN_SIM_SEC) {
    return null;
  }

  const seen = state.seenScenarios ?? {};
  const eligible = DYNAMIC_SCENARIOS.filter((sc) => {
    const lastDay = seen[sc.id];
    if (lastDay !== undefined) {
      if (sc.cooldownDays >= 9999) return false;
      if (ctx.day - lastDay < sc.cooldownDays) return false;
    }
    return sc.condition(state, ctx);
  });

  if (eligible.length === 0) return null;
  eligible.sort((a, b) => b.priority - a.priority || a.number - b.number);
  return eligible[0];
}
