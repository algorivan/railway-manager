import { INITIAL_SEGMENTS } from './javaData';
import { getBundledMapOverrides, isConnectingTrack } from './mapOverrides';
import { JABODETABEK_MAINLINE_PASSTHROUGH_SEGMENTS } from './researchTree';
import type { CareerMilestone, GameState, TrackSegment } from './types';

export type MissionCategory =
  | 'fleet'
  | 'corridor'
  | 'schedule'
  | 'ops'
  | 'finance'
  | 'heritage';

export type MissionActionTarget =
  | {
      kind: 'panel';
      panel: 'fleet' | 'routes' | 'timetable' | 'depot' | 'staff' | 'missions';
      routeTab?: 'routes' | 'timetable' | 'new' | 'network';
      missionTab?: 'career' | 'pso' | 'news';
      label: string;
    }
  | {
      kind: 'map_corridor';
      label: string;
      focusStationId?: string;
    };

export interface MissionStep {
  id: string;
  label: string;
  hint?: string;
  isDone: (state: GameState) => boolean;
}

export interface CareerChapterMeta {
  chapter: number;
  title: string;
  subtitle: string;
  badge: string;
  missionRange: [number, number];
}

export interface MilestoneDefinition extends Omit<CareerMilestone, 'claimed'> {
  order: number;
  chapterTitle: string;
  category: MissionCategory;
  capitalPurpose: string;
  steps: MissionStep[];
  actionTarget: MissionActionTarget;
  isComplete: (state: GameState) => boolean;
  getMetricText: (state: GameState) => string;
}

export const CAREER_CHAPTERS: CareerChapterMeta[] = [
  {
    chapter: 1,
    title: 'Konsesi Perdana & Operasi Awal',
    subtitle: 'Rakit armada pertama, buat relasi, atur GAPEKA, isi solar, dan buka koridor pertama di peta.',
    badge: 'Chapter 1',
    missionRange: [1, 10],
  },
  {
    chapter: 2,
    title: 'Armada Ganda & Ekspansi Regional',
    subtitle: 'Gandakan rangkaian, selesaikan kontrak PSO perdana, dan perluas koridor antar-kota awal.',
    badge: 'Chapter 2',
    missionRange: [11, 20],
  },
  {
    chapter: 3,
    title: 'Koridor Lintas Utara & Jalur Heritage',
    subtitle: 'Hadirkan layanan Eksekutif & Restorasi, reaktivasi jalur Heritage, dan bangun Jalur Ganda.',
    badge: 'Chapter 3',
    missionRange: [21, 30],
  },
  {
    chapter: 4,
    title: 'Poros Selatan & Ketangguhan Operasi',
    subtitle: 'Tembus poros pegunungan & Jawa Tengah, perkuat frekuensi GAPEKA, kru, dan unit Penolong NR.',
    badge: 'Chapter 4',
    missionRange: [31, 40],
  },
  {
    chapter: 5,
    title: 'Integrasi Trans-Jawa (Barat ↔ Timur)',
    subtitle: 'Hubungkan Jakarta Gambir & Surabaya Gubeng, luncurkan kelas Luxury, dan capai reputasi 4,0 bintang.',
    badge: 'Chapter 5',
    missionRange: [41, 50],
  },
  {
    chapter: 6,
    title: 'Penguatan Jawa Timur & Tapal Kuda',
    subtitle: 'Perluas jaringan hingga Malang, Madiun, Jember, dan Banyuwangi Ketapang dengan 10+ armada.',
    badge: 'Chapter 6',
    missionRange: [51, 60],
  },
  {
    chapter: 7,
    title: 'Modernisasi Jalur Ganda & Ekspres',
    subtitle: 'Percepat lintas dengan upgrade jalur ganda massal, bengkel kapasitas tinggi, dan tangki jumbo.',
    badge: 'Chapter 7',
    missionRange: [61, 70],
  },
  {
    chapter: 8,
    title: 'Jaringan Terpadu Seluruh Daop',
    subtitle: 'Satukan Pantura, Selatan, Banten–Merak, Bogor–Sukabumi, dan seluruh jalur Heritage Jawa.',
    badge: 'Chapter 8',
    missionRange: [71, 80],
  },
  {
    chapter: 9,
    title: 'Dominasi Nasional & Layanan Bintang 5',
    subtitle: 'Operasikan 20+ rangkaian ekspres lintas Jawa dengan OTP prima, kru ahli, dan kas raksasa.',
    badge: 'Chapter 9',
    missionRange: [81, 90],
  },
  {
    chapter: 10,
    title: 'Mahakarya Perkeretaapian Nusantara',
    subtitle: 'Kuasai seluruh jaringan rel Merak ↔ Banyuwangi dan catatkan rekor operasi kelas dunia.',
    badge: 'Chapter 10',
    missionRange: [91, 100],
  },
];

// ── State inspection helpers (lazy dynamic baseline from INITIAL_SEGMENTS to avoid circular init with javaData!) ──
/**
 * Missions count line sections ("petak") as they are in the game data. The halves of a section that
 * the map splits at a junction count once, and connecting tracks (depot leads, parallel tracks) do
 * not count, so editing the map never completes a mission.
 */
const countSections = (
  segments: Record<string, TrackSegment>,
  matches: (seg: TrackSegment) => boolean = () => true
) => {
  const sections = new Set<string>();
  for (const seg of Object.values(segments)) {
    if (!isConnectingTrack(seg) && matches(seg)) sections.add(seg.replacesSegmentId ?? seg.id);
  }
  return sections.size;
};
let _baseDoubleTrackSegments: number | null = null;
const getBaseDoubleTrackSegments = () => {
  if (_baseDoubleTrackSegments === null) {
    const segments = Object.fromEntries(INITIAL_SEGMENTS.map((seg) => [seg.id, seg]));
    const map = getBundledMapOverrides();
    _baseDoubleTrackSegments = countSections(
      { ...segments, ...map.newSegments },
      (seg) => seg.isDoubleTrack
    );
  }
  return _baseDoubleTrackSegments;
};
let _westStarterSegCount: number | null = null;
const getWestStarterSegCount = () =>
  (_westStarterSegCount ??= JABODETABEK_MAINLINE_PASSTHROUGH_SEGMENTS.length + 28);

const trainCount = (s: GameState) => Object.keys(s.trainsets).length;
const assignedTrainCount = (s: GameState) =>
  Object.values(s.trainsets).filter((t) => Boolean(t.routeId)).length;
const totalCarriages = (s: GameState) =>
  Object.values(s.trainsets).reduce((sum, t) => sum + t.carriageSpecIds.length, 0);
const locoCount = (s: GameState, specId: string) =>
  Object.values(s.trainsets).filter((t) => t.locoSpecId === specId).length;
const carriageSpecCount = (s: GameState, specIds: string[]) =>
  Object.values(s.trainsets).reduce(
    (sum, t) => sum + t.carriageSpecIds.filter((c) => specIds.includes(c)).length,
    0
  );
const multiRouteTrainCount = (s: GameState) =>
  Object.values(s.trainsets).filter((t) => (t.assignedRouteIds?.length ?? 0) >= 2).length;
const routeCount = (s: GameState) => Object.keys(s.routes).length;
const configuredRouteCount = (s: GameState) =>
  Object.values(s.routes).filter((r) => Boolean(r.schedule?.configured)).length;
const maxRouteFreq = (s: GameState) =>
  Object.values(s.routes).reduce((mx, r) => Math.max(mx, r.schedule?.tripsPerDay ?? 0), 0);
const dailyTripsScheduled = (s: GameState) =>
  Object.values(s.routes).reduce(
    (sum, r) => sum + (r.schedule?.configured ? (r.schedule.tripsPerDay ?? 1) * 2 : 0),
    0
  );
const unlockedSegCount = (s: GameState) =>
  countSections(s.segments, (seg) => seg.unlocked);
const totalSegCount = (s: GameState) => Math.max(1, countSections(s.segments));
/** Petak yang terbuka tanpa usaha ekspansi: paket perdana, atau konsesi awal di simpanan lama */
export function getStarterSegmentCount(s: GameState): number {
  if (s.company.homeStationId) {
    const starterIds = new Set(s.campaign?.starterPackage?.segmentIds ?? []);
    return countSections(s.segments, (seg) => starterIds.has(seg.id));
  }
  return s.company.startingHub === 'west' ? getWestStarterSegCount() : 13;
}
const expandedSegCount = (s: GameState) => Math.max(0, unlockedSegCount(s) - getStarterSegmentCount(s));
const unlockedStationCount = (s: GameState) =>
  Object.values(s.stations).filter((st) => st.unlocked).length;
const upgradedDoubleTrackCount = (s: GameState) =>
  Math.max(
    0,
    countSections(s.segments, (seg) => seg.isDoubleTrack) - getBaseDoubleTrackSegments()
  );
const totalStaff = (s: GameState) =>
  s.staff.masinis + s.staff.kondektur + s.staff.teknisi + s.staff.stasiun;
const acceptedOrDonePso = (s: GameState) =>
  Object.values(s.psoContracts).filter((c) => c.active || c.completed).length;
const completedPsoCount = (s: GameState) =>
  Object.values(s.psoContracts).filter((c) => c.completed).length;
const rescueCount = (s: GameState) => Object.keys(s.rescueUnits ?? {}).length;
const stOpen = (s: GameState, id: string) => Boolean(s.stations[id]?.unlocked);
const anyStOpen = (s: GameState, ids: string[]) => ids.some((id) => stOpen(s, id));
const allStOpen = (s: GameState, ids: string[]) => ids.every((id) => stOpen(s, id));
const repStars = (s: GameState) => (s.reputation / 20).toFixed(1);
const fmtM = (rp: number) =>
  rp >= 1_000_000_000_000
    ? `Rp ${(rp / 1_000_000_000_000).toFixed(2)} T`
    : rp >= 1_000_000_000
      ? `Rp ${(rp / 1_000_000_000).toFixed(1)} M`
      : `Rp ${Math.round(rp / 1_000_000)} jt`;

interface RawMissionSpec {
  id: string;
  chapter: number;
  category: MissionCategory;
  title: string;
  description: string;
  capitalPurpose: string;
  rewardMoney: number;
  rewardRep: number;
  steps: MissionStep[];
  actionTarget: MissionActionTarget;
  getMetricText: (s: GameState) => string;
  isComplete?: (s: GameState) => boolean;
}

const CHAPTER_TITLES: Record<number, string> = Object.fromEntries(
  CAREER_CHAPTERS.map((c) => [c.chapter, c.title])
);

/**
 * Balanced Tycoon chapter reward curve across 100 missions:
 * Trims hyper-inflation from Rp 5.26 Trillion down to ~Rp 425 M (~35% expansion capital seed),
 * preserving smooth monotonic progression across Chapters 1..10 (Rp 1.0 M -> Rp 10.0 M).
 */
const CHAPTER_REWARD_BANDS: Record<number, readonly [number, number]> = {
  1: [1_000_000_000, 2_000_000_000],
  2: [1_500_000_000, 2_600_000_000],
  3: [2_000_000_000, 3_200_000_000],
  4: [2_500_000_000, 3_900_000_000],
  5: [3_000_000_000, 4_600_000_000],
  6: [3_600_000_000, 5_300_000_000],
  7: [4_200_000_000, 6_000_000_000],
  8: [4_800_000_000, 6_800_000_000],
  9: [5_400_000_000, 7_600_000_000],
  10: [6_000_000_000, 10_000_000_000],
};

function buildMissions(specs: RawMissionSpec[]): MilestoneDefinition[] {
  const byChapter = new Map<number, number[]>();
  specs.forEach((spec, idx) => {
    const arr = byChapter.get(spec.chapter) ?? [];
    arr.push(idx);
    byChapter.set(spec.chapter, arr);
  });

  return specs.map((spec, idx) => {
    const chapterIndices = byChapter.get(spec.chapter) ?? [idx];
    const posInChapter = Math.max(0, chapterIndices.indexOf(idx));
    const t = chapterIndices.length > 1 ? posInChapter / (chapterIndices.length - 1) : 1;
    const [minRp, maxRp] = CHAPTER_REWARD_BANDS[spec.chapter] ?? [1_000_000_000, 2_000_000_000];
    const curved = minRp + (maxRp - minRp) * Math.pow(t, spec.chapter === 10 ? 1.25 : 1.0);
    const calibratedReward = Math.round(curved / 100_000_000) * 100_000_000;
    return {
      ...spec,
      rewardMoney: calibratedReward,
      order: idx + 1,
      chapterTitle: CHAPTER_TITLES[spec.chapter] ?? `Chapter ${spec.chapter}`,
      isComplete: spec.isComplete ?? ((s: GameState) => spec.steps.every((st) => st.isDone(s))),
    };
  });
}

const RAW_MISSIONS: RawMissionSpec[] = [
  // =========================================================================
  // Chapter 1 (Misi 1–10): Konsesi Perdana & Operasi Awal
  // =========================================================================
  {
    id: 'M01_FIRST_FLEET',
    chapter: 1,
    category: 'fleet',
    title: 'Rakit Rangkaian Perdana',
    description: 'Beli dan rakit minimal 1 rangkaian kereta lengkap (lokomotif + minimal 3 kereta).',
    capitalPurpose: 'Modal awal pembukaan relasi & pengisian BBM solar depo',
    rewardMoney: 3_500_000_000,
    rewardRep: 3,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Buka Menu Armada' },
    getMetricText: (s) => `${trainCount(s)}/1 rangkaian · ${totalCarriages(s)} kereta`,
    steps: [
      {
        id: 's1',
        label: 'Beli 1 lokomotif di Armada',
        isDone: (s) => trainCount(s) >= 1,
      },
      {
        id: 's2',
        label: 'Pasang min. 3 kereta',
        isDone: (s) => totalCarriages(s) >= 3,
      },
    ],
  },
  {
    id: 'M02_FIRST_ROUTE',
    chapter: 1,
    category: 'corridor',
    title: 'Buka Relasi Perdana',
    description: 'Buat 1 relasi penumpang di menu Rute.',
    capitalPurpose: 'Modal GAPEKA & kas operasi',
    rewardMoney: 3_000_000_000,
    rewardRep: 3,
    actionTarget: { kind: 'panel', panel: 'routes', routeTab: 'new', label: 'Buat Relasi' },
    getMetricText: (s) => `${routeCount(s)}/1 relasi`,
    steps: [
      {
        id: 's1',
        label: 'Pilih stasiun asal & tujuan',
        isDone: (s) => routeCount(s) >= 1,
      },
      {
        id: 's2',
        label: 'Simpan 1 relasi aktif',
        isDone: (s) => routeCount(s) >= 1 && Object.values(s.routes).some((r) => r.active),
      },
    ],
  },
  {
    id: 'M03_FIRST_GAPEKA',
    chapter: 1,
    category: 'schedule',
    title: 'Atur Jadwal GAPEKA',
    description: 'Simpan jadwal GAPEKA min. 2× PP.',
    capitalPurpose: 'Modal BBM solar & langsir',
    rewardMoney: 3_500_000_000,
    rewardRep: 3,
    actionTarget: { kind: 'panel', panel: 'routes', routeTab: 'timetable', label: 'Atur GAPEKA' },
    getMetricText: (s) => `${configuredRouteCount(s)}/1 GAPEKA · ${maxRouteFreq(s)}× PP`,
    steps: [
      {
        id: 's1',
        label: 'Buka tab GAPEKA & simpan jadwal',
        isDone: (s) => configuredRouteCount(s) >= 1,
      },
      {
        id: 's2',
        label: 'Set frekuensi min. 2× PP',
        isDone: (s) => configuredRouteCount(s) >= 1 && maxRouteFreq(s) >= 2,
      },
    ],
  },
  {
    id: 'M1_FUEL_SUPPLY', // Preserved legacy ID
    chapter: 1,
    category: 'ops',
    title: 'Tangki Depo Terjaga',
    description: 'Beli solar 1× dan jaga stok ≥ 5.000 L.',
    capitalPurpose: 'Modal operasional perdana',
    rewardMoney: 3_000_000_000,
    rewardRep: 4,
    actionTarget: { kind: 'panel', panel: 'depot', label: 'Isi BBM Depo' },
    getMetricText: (s) => `${s.fuelPurchasesCount}/1 beli · ${Math.round(s.fuel.currentLiters).toLocaleString('id-ID')} L`,
    isComplete: (s) => s.fuelPurchasesCount >= 1 && s.fuel.currentLiters >= 5_000,
    steps: [
      {
        id: 's1',
        label: 'Beli solar depo min. 1×',
        isDone: (s) => s.fuelPurchasesCount >= 1,
      },
      {
        id: 's2',
        label: 'Stok solar ≥ 5.000 L',
        isDone: (s) => s.fuel.currentLiters >= 5_000,
      },
    ],
  },
  {
    id: 'M05_DISPATCH_FIRST',
    chapter: 1,
    category: 'fleet',
    title: 'Dinas Keberangkatan Perdana',
    description: 'Tugaskan rangkaian pertama ke relasi aktif.',
    capitalPurpose: 'Modal perawatan & kru dinas',
    rewardMoney: 4_000_000_000,
    rewardRep: 4,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Tugaskan Armada' },
    getMetricText: (s) => `${assignedTrainCount(s)}/1 bertugas`,
    steps: [
      {
        id: 's1',
        label: 'Miliki 1 rangkaian & 1 relasi',
        isDone: (s) => trainCount(s) >= 1 && routeCount(s) >= 1,
      },
      {
        id: 's2',
        label: 'Tugaskan rangkaian ke relasi',
        isDone: (s) => assignedTrainCount(s) >= 1 || s.totalTripsCompleted >= 1,
      },
    ],
  },
  {
    id: 'M1_FIRST_TRIPS', // Preserved legacy ID
    chapter: 1,
    category: 'ops',
    title: 'Peluit Pertama',
    description: 'Selesaikan 2 perjalanan dengan OTP ≥ 80%.',
    capitalPurpose: 'Modal ekspansi & armada ke-2',
    rewardMoney: 4_000_000_000,
    rewardRep: 6,
    actionTarget: { kind: 'panel', panel: 'timetable', label: 'Pantau Jadwal' },
    getMetricText: (s) => `${s.totalTripsCompleted}/2 trip · OTP ${Math.round(s.otpPercent)}%`,
    isComplete: (s) => s.totalTripsCompleted >= 2 && s.otpPercent >= 80,
    steps: [
      {
        id: 's1',
        label: 'Selesaikan 2 trip penumpang',
        isDone: (s) => s.totalTripsCompleted >= 2,
      },
      {
        id: 's2',
        label: 'Jaga OTP ≥ 80%',
        isDone: (s) => s.otpPercent >= 80,
      },
    ],
  },
  {
    id: 'M07_FIRST_PSO_SIGN',
    chapter: 1,
    category: 'finance',
    title: 'Ambil Kontrak PSO',
    description: 'Terima 1 kontrak subsidi PSO.',
    capitalPurpose: 'Suntikan modal rangkaian ke-2',
    rewardMoney: 5_000_000_000,
    rewardRep: 4,
    actionTarget: { kind: 'panel', panel: 'missions', missionTab: 'pso', label: 'Buka Kontrak' },
    getMetricText: (s) => `${acceptedOrDonePso(s)}/1 kontrak`,
    steps: [
      {
        id: 's1',
        label: 'Buka tab Kontrak di menu Misi',
        isDone: (s) => acceptedOrDonePso(s) >= 1,
      },
      {
        id: 's2',
        label: 'Terima min. 1 kontrak PSO',
        isDone: (s) => acceptedOrDonePso(s) >= 1,
      },
    ],
  },
  {
    id: 'M08_FIRST_TANK_UPGRADE',
    chapter: 1,
    category: 'ops',
    title: 'Upgrade Tangki Solar Lv. 2',
    description: 'Perluas tangki BBM depo ke Level 2.',
    capitalPurpose: 'Modal bengkel & lokomotif baru',
    rewardMoney: 6_000_000_000,
    rewardRep: 4,
    actionTarget: { kind: 'panel', panel: 'depot', label: 'Buka Depo' },
    getMetricText: (s) => `Tangki Lv.${s.fuel.tankLevel}/2`,
    steps: [
      {
        id: 's1',
        label: 'Buka menu Depo',
        isDone: (s) => s.fuel.tankLevel >= 2,
      },
      {
        id: 's2',
        label: 'Upgrade tangki ke Level 2',
        isDone: (s) => s.fuel.tankLevel >= 2,
      },
    ],
  },
  {
    id: 'M09_FIRST_CORRIDOR_MAP',
    chapter: 1,
    category: 'corridor',
    title: 'Buka Koridor Pertama',
    description: 'Klik jalur terkunci di peta dan buka 1 koridor.',
    capitalPurpose: 'Modal armada ke-2 lintas baru',
    rewardMoney: 8_000_000_000,
    rewardRep: 6,
    actionTarget: { kind: 'map_corridor', label: 'Buka di Peta' },
    getMetricText: (s) => `+${expandedSegCount(s)} petak baru`,
    steps: [
      {
        id: 's1',
        label: 'Klik garis putus-putus di peta',
        isDone: (s) => expandedSegCount(s) >= 1,
      },
      {
        id: 's2',
        label: 'Buka min. 1 koridor baru',
        isDone: (s) => expandedSegCount(s) >= 1,
      },
    ],
  },
  {
    id: 'M10_CHAPTER1_GRAD',
    chapter: 1,
    category: 'finance',
    title: 'Fondasi Operasi Solid',
    description: '6 trip tuntas & pendapatan Rp 500 jt.',
    capitalPurpose: 'Modal armada ke-2 (+Rp 10 M)',
    rewardMoney: 10_000_000_000,
    rewardRep: 6,
    actionTarget: { kind: 'panel', panel: 'staff', label: 'Cek Keuangan' },
    getMetricText: (s) => `${s.totalTripsCompleted}/6 trip · ${fmtM(s.finance.lifetimeRevenue)}`,
    steps: [
      {
        id: 's1',
        label: 'Selesaikan 6 trip penumpang',
        isDone: (s) => s.totalTripsCompleted >= 6,
      },
      {
        id: 's2',
        label: 'Pendapatan kumulatif ≥ Rp 500 jt',
        isDone: (s) => s.finance.lifetimeRevenue >= 500_000_000,
      },
    ],
  },

  // =========================================================================
  // Chapter 2 (Misi 11–20): Armada Ganda & Ekspansi Wilayah Awal
  // =========================================================================
  {
    id: 'M2_FLEET_THREE', // Preserved legacy ID
    chapter: 2,
    category: 'fleet',
    title: 'Armada Berkembang',
    description: 'Operasikan minimal 2 rangkaian kereta aktif dan rekrut total 16 kru.',
    capitalPurpose: 'Modal relasi ke-2 dan tambahan kereta penumpang',
    rewardMoney: 8_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Rakit Armada ke-2' },
    getMetricText: (s) => `${trainCount(s)}/2 armada · ${totalStaff(s)}/16 kru`,
    isComplete: (s) => trainCount(s) >= 2 && totalStaff(s) >= 16,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 2 rangkaian kereta di menu Armada',
        isDone: (s) => trainCount(s) >= 2,
      },
      {
        id: 's2',
        label: 'Miliki total minimal 16 kru (Masinis, Kondektur, Teknisi, Stasiun)',
        isDone: (s) => totalStaff(s) >= 16,
      },
    ],
  },
  {
    id: 'M12_SECOND_ROUTE',
    chapter: 2,
    category: 'schedule',
    title: 'Dua Relasi Berjadwal GAPEKA',
    description: 'Buat minimal 2 relasi berbeda dan simpan jadwal GAPEKA pada keduanya.',
    capitalPurpose: 'Modal penugasan armada ganda & peningkatan layanan',
    rewardMoney: 9_000_000_000,
    rewardRep: 5,
    actionTarget: { kind: 'panel', panel: 'routes', routeTab: 'new', label: 'Tambah Relasi Baru' },
    getMetricText: (s) => `${routeCount(s)}/2 relasi · ${configuredRouteCount(s)}/2 GAPEKA`,
    steps: [
      {
        id: 's1',
        label: 'Buat minimal 2 relasi aktif di menu Rute',
        isDone: (s) => routeCount(s) >= 2,
      },
      {
        id: 's2',
        label: 'Konfigurasi dan simpan GAPEKA pada minimal 2 relasi',
        isDone: (s) => configuredRouteCount(s) >= 2,
      },
    ],
  },
  {
    id: 'M13_TWO_ASSIGNED',
    chapter: 2,
    category: 'fleet',
    title: 'Operasi Serentak 2 Rangkaian',
    description: 'Tugaskan minimal 2 rangkaian agar beroperasi bersamaan melayani penumpang.',
    capitalPurpose: 'Modal pelatihan kru & perluasan koridor antar-kota',
    rewardMoney: 9_500_000_000,
    rewardRep: 5,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Tugaskan 2 Armada' },
    getMetricText: (s) => `${assignedTrainCount(s)}/2 rangkaian bertugas`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 2 rangkaian kereta aktif',
        isDone: (s) => trainCount(s) >= 2,
      },
      {
        id: 's2',
        label: 'Tugaskan minimal 2 rangkaian ke relasi aktif',
        isDone: (s) => assignedTrainCount(s) >= 2,
      },
    ],
  },
  {
    id: 'M14_CREW_TRAINING_2',
    chapter: 2,
    category: 'ops',
    title: 'Diklat Masinis & Kru Lv. 2',
    description: 'Tingkatkan pelatihan SDM ke Level 2 agar keandalan & ketepatan waktu meningkat.',
    capitalPurpose: 'Modal upgrade bengkel perawatan & stok solar',
    rewardMoney: 9_000_000_000,
    rewardRep: 5,
    actionTarget: { kind: 'panel', panel: 'staff', label: 'Buka SDM & Diklat' },
    getMetricText: (s) => `Pelatihan Lv.${s.staff.trainingLevel}/2 · Moral ${Math.round(s.staff.morale)}%`,
    steps: [
      {
        id: 's1',
        label: 'Buka menu Keuangan → SDM & Pelatihan',
        isDone: (s) => s.staff.trainingLevel >= 2,
      },
      {
        id: 's2',
        label: 'Naikkan level pelatihan kru minimal ke Level 2',
        isDone: (s) => s.staff.trainingLevel >= 2,
      },
    ],
  },
  {
    id: 'M2_PSO_HERO', // Preserved legacy ID
    chapter: 2,
    category: 'finance',
    title: 'Pelayan Publik Andal',
    description: 'Selesaikan minimal 1 Kontrak Subsidi Pemerintah (PSO).',
    capitalPurpose: 'Modal besar membeli rangkaian ke-3 & membuka koridor jauh',
    rewardMoney: 10_000_000_000,
    rewardRep: 10,
    actionTarget: { kind: 'panel', panel: 'missions', missionTab: 'pso', label: 'Cek Progres PSO' },
    getMetricText: (s) => `${completedPsoCount(s)}/1 kontrak PSO tuntas`,
    isComplete: (s) => completedPsoCount(s) >= 1,
    steps: [
      {
        id: 's1',
        label: 'Aktifkan minimal 1 Kontrak PSO di menu Misi, tab Kontrak',
        isDone: (s) => acceptedOrDonePso(s) >= 1,
      },
      {
        id: 's2',
        label: 'Capai target jumlah trip hingga kontrak PSO tuntas',
        isDone: (s) => completedPsoCount(s) >= 1,
      },
    ],
  },
  {
    id: 'M16_EXPAND_CORRIDOR_8',
    chapter: 2,
    category: 'corridor',
    title: 'Perluasan Lintas Antar-Kota I',
    description: 'Klik jalur terkunci di peta dan buka minimal 8 petak rel baru melampaui konsesi awal.',
    capitalPurpose: 'Modal menambah kereta Eksekutif & lokomotif CC203',
    rewardMoney: 12_000_000_000,
    rewardRep: 6,
    actionTarget: { kind: 'map_corridor', label: 'Ekspansi Jalur di Peta' },
    getMetricText: (s) => `+${expandedSegCount(s)}/8 petak ekspansi`,
    steps: [
      {
        id: 's1',
        label: 'Klik koridor terkunci yang tersambung ke jaringan Anda di peta',
        isDone: (s) => expandedSegCount(s) >= 4,
      },
      {
        id: 's2',
        label: 'Buka total minimal 8 petak baru di luar jaringan awal',
        isDone: (s) => expandedSegCount(s) >= 8,
      },
    ],
  },
  {
    id: 'M17_WORKSHOP_LV2',
    chapter: 2,
    category: 'ops',
    title: 'Ekspansi Bengkel Depo (4 Jalur)',
    description: 'Tambah kapasitas jalur bengkel depo menjadi 4 slot agar perawatan serentak cepat.',
    capitalPurpose: 'Modal pengadaan rangkaian ke-3',
    rewardMoney: 11_000_000_000,
    rewardRep: 5,
    actionTarget: { kind: 'panel', panel: 'depot', label: 'Upgrade Bengkel Depo' },
    getMetricText: (s) => `Bengkel ${s.fuel.serviceSlots}/4 slot (Lv.${s.fuel.serviceSlotLevel})`,
    steps: [
      {
        id: 's1',
        label: 'Buka menu Depo → Jalur Perawatan & Bengkel',
        isDone: (s) => s.fuel.serviceSlotLevel >= 2,
      },
      {
        id: 's2',
        label: 'Tingkatkan bengkel hingga minimal 4 jalur perawatan',
        isDone: (s) => s.fuel.serviceSlots >= 4,
      },
    ],
  },
  {
    id: 'M18_FLEET_THREE_UNITS',
    chapter: 2,
    category: 'fleet',
    title: 'Tiga Rangkaian Siap Dinas',
    description: 'Miliki minimal 3 rangkaian kereta dengan total 15 kereta penumpang/layanan.',
    capitalPurpose: 'Modal koridor Cirebon / Semarang / Surabaya regional',
    rewardMoney: 14_000_000_000,
    rewardRep: 6,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Tambah Armada ke-3' },
    getMetricText: (s) => `${trainCount(s)}/3 armada · ${totalCarriages(s)}/15 kereta`,
    steps: [
      {
        id: 's1',
        label: 'Rakit armada hingga memiliki minimal 3 rangkaian kereta',
        isDone: (s) => trainCount(s) >= 3,
      },
      {
        id: 's2',
        label: 'Kumpulkan total minimal 15 kereta (K3/K1/M1/P) pada armada',
        isDone: (s) => totalCarriages(s) >= 15,
      },
    ],
  },
  {
    id: 'M19_TRIPS_15_OTP',
    chapter: 2,
    category: 'ops',
    title: 'Ketepatan Waktu Regional',
    description: 'Tuntaskan 15 perjalanan kereta dengan OTP ≥ 85% dan reputasi ≥ 3,3 bintang.',
    capitalPurpose: 'Modal ekspansi koridor Pantura atau Selatan di Chapter 3',
    rewardMoney: 15_000_000_000,
    rewardRep: 6,
    actionTarget: { kind: 'panel', panel: 'timetable', label: 'Evaluasi OTP Jadwal' },
    getMetricText: (s) => `${s.totalTripsCompleted}/15 trip · OTP ${Math.round(s.otpPercent)}% · ${repStars(s)} bintang`,
    steps: [
      {
        id: 's1',
        label: 'Tuntaskan minimal 15 perjalanan kereta penumpang',
        isDone: (s) => s.totalTripsCompleted >= 15,
      },
      {
        id: 's2',
        label: 'Pertahankan OTP ≥ 85% & reputasi minimal 3,3 bintang (66 poin)',
        isDone: (s) => s.otpPercent >= 85 && s.reputation >= 66,
      },
    ],
  },
  {
    id: 'M20_CHAPTER2_REVENUE',
    chapter: 2,
    category: 'finance',
    title: 'Pendapatan 2 Miliar Pertama',
    description: 'Catatkan total pendapatan kumulatif Rp 2 Miliar & 5.000 penumpang terangkut.',
    capitalPurpose: 'Modal lokomotif CC203/CC206 + kelas Eksekutif di Chapter 3 (Rp 18 M!)',
    rewardMoney: 18_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'panel', panel: 'staff', label: 'Buka Keuangan' },
    getMetricText: (s) => `${fmtM(s.finance.lifetimeRevenue)}/Rp 2 M · ${s.finance.lifetimePassengers.toLocaleString('id-ID')} pnp`,
    steps: [
      {
        id: 's1',
        label: 'Angkut minimal 5.000 penumpang secara kumulatif',
        isDone: (s) => s.finance.lifetimePassengers >= 5_000,
      },
      {
        id: 's2',
        label: 'Capai pendapatan kumulatif minimal Rp 2 Miliar',
        isDone: (s) => s.finance.lifetimeRevenue >= 2_000_000_000,
      },
    ],
  },

  // =========================================================================
  // Chapter 3 (Misi 21–30): Koridor Lintas Utara & Jalur Heritage
  // =========================================================================
  {
    id: 'M21_EXEC_DINING_SERVICE',
    chapter: 3,
    category: 'fleet',
    title: 'Layanan Eksekutif & Restorasi',
    description: 'Operasikan minimal 2 kereta Eksekutif (K1) dan 1 kereta Makan (M1) dalam armada Anda.',
    capitalPurpose: 'Modal pengadaan rangkaian ekspres ke-4',
    rewardMoney: 14_000_000_000,
    rewardRep: 6,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Lengkapi K1 & M1' },
    getMetricText: (s) => `${carriageSpecCount(s, ['K1_EXEC'])}/2 K1 · ${carriageSpecCount(s, ['M1_DINING', 'MP_DINING_POWER'])}/1 M1/MP1`,
    steps: [
      {
        id: 's1',
        label: 'Pasang minimal 2 Kereta Eksekutif (K1) pada armada',
        isDone: (s) => carriageSpecCount(s, ['K1_EXEC']) >= 2,
      },
      {
        id: 's2',
        label: 'Pasang minimal 1 Kereta Makan (M1) atau Campuran (MP1)',
        isDone: (s) => carriageSpecCount(s, ['M1_DINING', 'MP_DINING_POWER']) >= 1,
      },
    ],
  },
  {
    id: 'M22_FIRST_DOUBLE_TRACK',
    chapter: 3,
    category: 'corridor',
    title: 'Upgrade Jalur Ganda Pertama',
    description: 'Klik petak jalur tunggal (warna kuning emas) di peta dan tingkatkan menjadi Jalur Ganda!',
    capitalPurpose: 'Modal reaktivasi jalur Heritage & ekspansi koridor',
    rewardMoney: 15_000_000_000,
    rewardRep: 6,
    actionTarget: { kind: 'map_corridor', label: 'Klik Jalur Tunggal di Peta' },
    getMetricText: (s) => `${upgradedDoubleTrackCount(s)}/1 petak di-upgrade ke 2T`,
    steps: [
      {
        id: 's1',
        label: 'Klik petak rel tunggal yang sudah terbuka di peta',
        hint: 'Jalur tunggal memiliki garis tengah kuning; klik lalu pilih Upgrade Jalur Ganda',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 1,
      },
      {
        id: 's2',
        label: 'Selesaikan minimal 1 upgrade Jalur Ganda',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 1,
      },
    ],
  },
  {
    id: 'M3_HERITAGE', // Preserved legacy ID
    chapter: 3,
    category: 'heritage',
    title: 'Kebangkitan Jalur Heritage',
    description: 'Reaktivasi minimal 1 jalur nonaktif bersejarah (Garut atau Demak) langsung di peta.',
    capitalPurpose: 'Modal beli lokomotif CC206 kabin ganda untuk lintas berat',
    rewardMoney: 16_000_000_000,
    rewardRep: 12,
    actionTarget: { kind: 'map_corridor', label: 'Cari Jalur Heritage (Oranye) di Peta', focusStationId: 'GRT' },
    getMetricText: (s) => `${s.reactivatedLinesCount}/1 jalur heritage aktif`,
    isComplete: (s) => s.reactivatedLinesCount >= 1,
    steps: [
      {
        id: 's1',
        label: 'Buka koneksi koridor hingga menyentuh cabang Garut (GRT) atau Demak (DMK)',
        isDone: (s) => s.reactivatedLinesCount >= 1 || anyStOpen(s, ['GRT', 'DMK']),
      },
      {
        id: 's2',
        label: 'Klik jalur nonaktif berwarna oranye di peta lalu klik Reaktivasi',
        isDone: (s) => s.reactivatedLinesCount >= 1,
      },
    ],
  },
  {
    id: 'M24_CC206_POWER',
    chapter: 3,
    category: 'fleet',
    title: 'Lokomotif Kabin Ganda CC 206',
    description: 'Miliki minimal 1 rangkaian bertenaga CC 206 untuk menaklukkan tanjakan & lintas jarak jauh.',
    capitalPurpose: 'Modal menambah kereta kelas New Generation & Eksekutif',
    rewardMoney: 16_000_000_000,
    rewardRep: 6,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Rakit CC 206' },
    getMetricText: (s) => `${locoCount(s, 'CC206')}/1 lokomotif CC 206`,
    steps: [
      {
        id: 's1',
        label: 'Buka tab Rakit Rangkaian di menu Armada',
        isDone: (s) => locoCount(s, 'CC206') >= 1,
      },
      {
        id: 's2',
        label: 'Beli dan operasikan minimal 1 lokomotif CC 206',
        isDone: (s) => locoCount(s, 'CC206') >= 1,
      },
    ],
  },
  {
    id: 'M25_THREE_ROUTES_GAPEKA',
    chapter: 3,
    category: 'schedule',
    title: 'Jaringan 3 Relasi Terjadwal',
    description: 'Operasikan minimal 3 relasi dengan jadwal GAPEKA tersimpan dan 10 keberangkatan/hari.',
    capitalPurpose: 'Modal pembukaan koridor menuju Jawa Tengah',
    rewardMoney: 17_000_000_000,
    rewardRep: 6,
    actionTarget: { kind: 'panel', panel: 'routes', routeTab: 'timetable', label: 'Kelola GAPEKA' },
    getMetricText: (s) => `${configuredRouteCount(s)}/3 GAPEKA · ${dailyTripsScheduled(s)}/10 jadwal/hari`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 3 relasi dengan jadwal GAPEKA tersimpan',
        isDone: (s) => configuredRouteCount(s) >= 3,
      },
      {
        id: 's2',
        label: 'Capai total minimal 10 slot keberangkatan per hari',
        isDone: (s) => dailyTripsScheduled(s) >= 10,
      },
    ],
  },
  {
    id: 'M26_EXPAND_CORRIDOR_20',
    chapter: 3,
    category: 'corridor',
    title: 'Ekspansi Koridor Antardaerah',
    description: 'Buka minimal 20 petak rel baru di peta untuk memperluas jangkauan antar kota.',
    capitalPurpose: 'Modal pengadaan rangkaian ke-4 & ke-5',
    rewardMoney: 19_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'map_corridor', label: 'Buka Koridor di Peta' },
    getMetricText: (s) => `+${expandedSegCount(s)}/20 petak ekspansi`,
    steps: [
      {
        id: 's1',
        label: 'Buka minimal 14 petak ekspansi di luar koridor awal',
        isDone: (s) => expandedSegCount(s) >= 14,
      },
      {
        id: 's2',
        label: 'Capai total minimal 20 petak ekspansi terbuka',
        isDone: (s) => expandedSegCount(s) >= 20,
      },
    ],
  },
  {
    id: 'M27_FLEET_FOUR',
    chapter: 3,
    category: 'fleet',
    title: 'Skuadron 4 Rangkaian Aktif',
    description: 'Operasikan 4 rangkaian kereta yang semuanya bertugas di relasi aktif.',
    capitalPurpose: 'Modal pembelian Solar skala besar & upgrade tangki Lv.3',
    rewardMoney: 20_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Kelola 4 Armada' },
    getMetricText: (s) => `${trainCount(s)}/4 rangkaian · ${assignedTrainCount(s)}/4 bertugas`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 4 rangkaian kereta',
        isDone: (s) => trainCount(s) >= 4,
      },
      {
        id: 's2',
        label: 'Pastikan minimal 4 rangkaian sedang bertugas di relasi',
        isDone: (s) => assignedTrainCount(s) >= 4,
      },
    ],
  },
  {
    id: 'M28_GATEWAY_CN_OR_MN',
    chapter: 3,
    category: 'corridor',
    title: 'Gerbang Trans-Regional (Cirebon / Madiun)',
    description: 'Buka akses stasiun gerbang regional Cirebon (CN) atau Madiun (MN) langsung lewat peta.',
    capitalPurpose: 'Modal menembus Semarang / Yogyakarta di Chapter 4',
    rewardMoney: 22_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'map_corridor', label: 'Buka Jalur Menuju CN / MN', focusStationId: 'CN' },
    getMetricText: (s) =>
      stOpen(s, 'CN') && stOpen(s, 'MN')
        ? 'CN & MN Terbuka'
        : stOpen(s, 'CN')
          ? 'Cirebon (CN) Terbuka'
          : stOpen(s, 'MN')
            ? 'Madiun (MN) Terbuka'
            : 'Belum terbuka',
    steps: [
      {
        id: 's1',
        label: 'Klik koridor terkunci secara berurutan menuju Cirebon (CN) atau Madiun (MN)',
        isDone: (s) => anyStOpen(s, ['CN', 'CNP', 'MN']),
      },
      {
        id: 's2',
        label: 'Buka Stasiun Cirebon (CN) atau Stasiun Madiun (MN)',
        isDone: (s) => anyStOpen(s, ['CN', 'MN']),
      },
    ],
  },
  {
    id: 'M29_TRIPS_35',
    chapter: 3,
    category: 'ops',
    title: '35 Perjalanan Andal',
    description: 'Selesaikan 35 perjalanan penumpang dengan stok solar aman & reputasi ≥ 3,6 bintang.',
    capitalPurpose: 'Modal membeli rangkaian ke-5 & unit Penolong NR tambahan',
    rewardMoney: 22_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'panel', panel: 'timetable', label: 'Pantau Operasi' },
    getMetricText: (s) => `${s.totalTripsCompleted}/35 trip · ${repStars(s)} dari 3,6 bintang`,
    steps: [
      {
        id: 's1',
        label: 'Selesaikan minimal 35 perjalanan kereta penumpang',
        isDone: (s) => s.totalTripsCompleted >= 35,
      },
      {
        id: 's2',
        label: 'Capai reputasi layanan minimal 3,6 bintang (72 poin)',
        isDone: (s) => s.reputation >= 72,
      },
    ],
  },
  {
    id: 'M30_CHAPTER3_FINANCE',
    chapter: 3,
    category: 'finance',
    title: 'Tonggak Pendapatan Rp 6 Miliar',
    description: 'Bukukan pendapatan kumulatif Rp 6 Miliar dan 15.000 penumpang terangkut.',
    capitalPurpose: 'Modal utama ekspansi Jawa Tengah & armada ke-5 di Chapter 4 (Rp 26 M!)',
    rewardMoney: 26_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'staff', label: 'Lihat Laporan Keuangan' },
    getMetricText: (s) => `${fmtM(s.finance.lifetimeRevenue)}/Rp 6 M · ${s.finance.lifetimePassengers.toLocaleString('id-ID')} pnp`,
    steps: [
      {
        id: 's1',
        label: 'Angkut minimal 15.000 penumpang kumulatif',
        isDone: (s) => s.finance.lifetimePassengers >= 15_000,
      },
      {
        id: 's2',
        label: 'Capai pendapatan kumulatif minimal Rp 6 Miliar',
        isDone: (s) => s.finance.lifetimeRevenue >= 6_000_000_000,
      },
    ],
  },

  // =========================================================================
  // Chapter 4 (Misi 31–40): Poros Selatan & Ketangguhan Operasional
  // =========================================================================
  {
    id: 'M31_FLEET_FIVE',
    chapter: 4,
    category: 'fleet',
    title: 'Lima Rangkaian Utama',
    description: 'Miliki 5 rangkaian kereta dengan total minimal 28 kereta penumpang/layanan.',
    capitalPurpose: 'Modal tambah unit Kereta Penolong NR & koridor Jawa Tengah',
    rewardMoney: 20_000_000_000,
    rewardRep: 6,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Tambah Armada ke-5' },
    getMetricText: (s) => `${trainCount(s)}/5 rangkaian · ${totalCarriages(s)}/28 kereta`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 5 rangkaian kereta aktif',
        isDone: (s) => trainCount(s) >= 5,
      },
      {
        id: 's2',
        label: 'Kumpulkan total minimal 28 kereta di seluruh rangkaian',
        isDone: (s) => totalCarriages(s) >= 28,
      },
    ],
  },
  {
    id: 'M32_RESCUE_UNIT_2',
    chapter: 4,
    category: 'ops',
    title: 'Siaga 2 Unit Kereta Penolong (NR)',
    description: 'Beli Kereta Penolong (NR) kedua di Stasiun Depo Besar agar respons gangguan cepat.',
    capitalPurpose: 'Modal ekspansi koridor lintas pegunungan & selatan',
    rewardMoney: 18_000_000_000,
    rewardRep: 6,
    actionTarget: { kind: 'panel', panel: 'depot', label: 'Beli Unit Penolong NR' },
    getMetricText: (s) => `${rescueCount(s)}/2 unit Kereta Penolong`,
    steps: [
      {
        id: 's1',
        label: 'Buka menu Depo → bagian Kereta Penolong (NR)',
        isDone: (s) => rescueCount(s) >= 2,
      },
      {
        id: 's2',
        label: 'Beli dan tempatkan unit Penolong ke-2 di stasiun depo besar terbuka',
        isDone: (s) => rescueCount(s) >= 2,
      },
    ],
  },
  {
    id: 'M33_FREQ_3X_GAPEKA',
    chapter: 4,
    category: 'schedule',
    title: 'Koridor Padat 3x PP Harian',
    description: 'Atur minimal 1 relasi dengan frekuensi 3x PP/hari dan miliki 4 relasi ber-GAPEKA.',
    capitalPurpose: 'Modal upgrade jalur ganda untuk mengurangi antrean persilangan',
    rewardMoney: 22_000_000_000,
    rewardRep: 6,
    actionTarget: { kind: 'panel', panel: 'routes', routeTab: 'timetable', label: 'Tingkatkan Frekuensi' },
    getMetricText: (s) => `${configuredRouteCount(s)}/4 GAPEKA · maks ${maxRouteFreq(s)}/3x PP`,
    steps: [
      {
        id: 's1',
        label: 'Konfigurasi jadwal GAPEKA pada minimal 4 relasi',
        isDone: (s) => configuredRouteCount(s) >= 4,
      },
      {
        id: 's2',
        label: 'Tingkatkan frekuensi minimal 1 relasi utama menjadi ≥ 3x PP/hari',
        isDone: (s) => maxRouteFreq(s) >= 3,
      },
    ],
  },
  {
    id: 'M34_CENTRAL_JAVA_HUB',
    chapter: 4,
    category: 'corridor',
    title: 'Menembus Jantung Jawa Tengah',
    description: 'Buka salah satu hub besar Jawa Tengah/DIY: Semarang (SMT), Yogyakarta (YK), atau Solo (SLO).',
    capitalPurpose: 'Modal pembelian rangkaian ke-6 untuk layanan lintas Jawa Tengah',
    rewardMoney: 26_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'map_corridor', label: 'Buka Jalur ke SMT/YK/SLO', focusStationId: 'YK' },
    getMetricText: (s) =>
      ['SMT', 'YK', 'SLO'].filter((id) => stOpen(s, id)).join(', ') || 'Belum terbuka',
    steps: [
      {
        id: 's1',
        label: 'Buka koridor lintas Utara atau Selatan di peta menuju Jawa Tengah',
        isDone: (s) => anyStOpen(s, ['TG', 'PK', 'PWT', 'KYA', 'KTA', 'SMT', 'YK', 'SLO']),
      },
      {
        id: 's2',
        label: 'Buka akses stasiun SMT (Semarang), YK (Yogyakarta), atau SLO (Solo)',
        isDone: (s) => anyStOpen(s, ['SMT', 'YK', 'SLO']),
      },
    ],
  },
  {
    id: 'M35_TANK_LV3_FUEL',
    chapter: 4,
    category: 'ops',
    title: 'Logistik Solar Tangki Lv. 3',
    description: 'Tingkatkan tangki depo ke Level 3 (90.000 L) dan lakukan minimal 5 kali pengisian BBM.',
    capitalPurpose: 'Modal upgrade jalur ganda & pelatihan kru Lv. 3',
    rewardMoney: 22_000_000_000,
    rewardRep: 5,
    actionTarget: { kind: 'panel', panel: 'depot', label: 'Upgrade Tangki Lv.3' },
    getMetricText: (s) => `Tangki Lv.${s.fuel.tankLevel}/3 · ${s.fuelPurchasesCount}/5 beli solar`,
    steps: [
      {
        id: 's1',
        label: 'Upgrade Tangki Solar Depo ke Level 3',
        isDone: (s) => s.fuel.tankLevel >= 3,
      },
      {
        id: 's2',
        label: 'Lakukan pembelian stok solar minimal 5 kali',
        isDone: (s) => s.fuelPurchasesCount >= 5,
      },
    ],
  },
  {
    id: 'M36_DOUBLE_TRACK_3',
    chapter: 4,
    category: 'corridor',
    title: 'Tiga Petak Jalur Ganda Baru',
    description: 'Upgrade minimal 3 petak rel tunggal menjadi Jalur Ganda di peta untuk kelancaran GAPEKA.',
    capitalPurpose: 'Modal ekspansi koridor panjang menuju poros Trans-Jawa',
    rewardMoney: 25_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'map_corridor', label: 'Upgrade Jalur Ganda di Peta' },
    getMetricText: (s) => `${upgradedDoubleTrackCount(s)}/3 petak di-upgrade`,
    steps: [
      {
        id: 's1',
        label: 'Pilih petak jalur tunggal yang padat dilewati kereta Anda di peta',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 2,
      },
      {
        id: 's2',
        label: 'Selesaikan upgrade Jalur Ganda pada total minimal 3 petak',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 3,
      },
    ],
  },
  {
    id: 'M37_CREW_TRAINING_3',
    chapter: 4,
    category: 'ops',
    title: 'Korps SDM Profesional (Lv. 3)',
    description: 'Miliki minimal 40 kru terlatih dengan level diklat minimal Level 3 dan moral ≥ 80%.',
    capitalPurpose: 'Modal rangkaian ke-6 & ekspansi stasiun',
    rewardMoney: 24_000_000_000,
    rewardRep: 6,
    actionTarget: { kind: 'panel', panel: 'staff', label: 'Kelola SDM & Pelatihan' },
    getMetricText: (s) => `${totalStaff(s)}/40 kru · Lv.${s.staff.trainingLevel}/3 · Moral ${Math.round(s.staff.morale)}%`,
    steps: [
      {
        id: 's1',
        label: 'Rekrut total minimal 40 kru operasional',
        isDone: (s) => totalStaff(s) >= 40,
      },
      {
        id: 's2',
        label: 'Tingkatkan Pelatihan SDM ke Level 3 & jaga moral ≥ 80%',
        isDone: (s) => s.staff.trainingLevel >= 3 && s.staff.morale >= 80,
      },
    ],
  },
  {
    id: 'M38_FLEET_SIX_FIVE_ROUTES',
    chapter: 4,
    category: 'fleet',
    title: 'Enam Armada & Lima Relasi',
    description: 'Operasikan minimal 6 rangkaian kereta melayani minimal 5 relasi aktif.',
    capitalPurpose: 'Modal pembukaan koridor lintas panjang Jawa',
    rewardMoney: 28_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Tambah Armada ke-6' },
    getMetricText: (s) => `${trainCount(s)}/6 armada · ${routeCount(s)}/5 relasi`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 6 rangkaian kereta',
        isDone: (s) => trainCount(s) >= 6,
      },
      {
        id: 's2',
        label: 'Buka dan aktifkan minimal 5 relasi berbeda',
        isDone: (s) => routeCount(s) >= 5,
      },
    ],
  },
  {
    id: 'M39_EXPAND_CORRIDOR_40',
    chapter: 4,
    category: 'corridor',
    title: 'Jaringan 40 Petak Ekspansi',
    description: 'Buka total 40 petak rel baru di peta untuk menghubungkan wilayah barat, tengah, dan timur.',
    capitalPurpose: 'Modal membeli kereta Luxury Suite & rangkaian ke-7',
    rewardMoney: 30_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'map_corridor', label: 'Buka Koridor Lanjutan' },
    getMetricText: (s) => `+${expandedSegCount(s)}/40 petak ekspansi`,
    steps: [
      {
        id: 's1',
        label: 'Buka minimal 30 petak rel baru di peta',
        isDone: (s) => expandedSegCount(s) >= 30,
      },
      {
        id: 's2',
        label: 'Capai total 40 petak ekspansi terbuka',
        isDone: (s) => expandedSegCount(s) >= 40,
      },
    ],
  },
  {
    id: 'M40_CHAPTER4_MILESTONE',
    chapter: 4,
    category: 'ops',
    title: '75 Perjalanan & Reputasi 3,8 bintang',
    description: 'Tuntaskan 75 perjalanan penumpang dengan OTP ≥ 85% dan reputasi ≥ 3,8 bintang.',
    capitalPurpose: 'Modal besar integrasi Trans-Jawa Jakarta ↔ Surabaya di Chapter 5 (Rp 34 M!)',
    rewardMoney: 34_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'timetable', label: 'Pantau Kinerja Jaringan' },
    getMetricText: (s) => `${s.totalTripsCompleted}/75 trip · ${repStars(s)} dari 3,8 bintang`,
    steps: [
      {
        id: 's1',
        label: 'Tuntaskan minimal 75 perjalanan penumpang',
        isDone: (s) => s.totalTripsCompleted >= 75,
      },
      {
        id: 's2',
        label: 'Jaga OTP ≥ 85% dan reputasi minimal 3,8 bintang (76 poin)',
        isDone: (s) => s.otpPercent >= 85 && s.reputation >= 76,
      },
    ],
  },

  // =========================================================================
  // Chapter 5 (Misi 41–50): Integrasi Trans-Jawa (Barat ↔ Timur)
  // =========================================================================
  {
    id: 'M41_LUXURY_SUITE',
    chapter: 5,
    category: 'fleet',
    title: 'Peluncuran Kelas Luxury Suite',
    description: 'Pasang minimal 2 Kereta Luxury / Suite (LX) pada armada ekspres untuk margin tertinggi.',
    capitalPurpose: 'Modal rangkaian ke-7 & pembukaan koridor lintas utara/selatan',
    rewardMoney: 26_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Rakit Kelas Luxury' },
    getMetricText: (s) => `${carriageSpecCount(s, ['K1_LUXURY'])}/2 kereta Luxury`,
    steps: [
      {
        id: 's1',
        label: 'Pasang minimal 1 Kereta Luxury / Suite (LX) di armada Anda',
        isDone: (s) => carriageSpecCount(s, ['K1_LUXURY']) >= 1,
      },
      {
        id: 's2',
        label: 'Operasikan minimal 2 Kereta Luxury / Suite (LX)',
        isDone: (s) => carriageSpecCount(s, ['K1_LUXURY']) >= 2,
      },
    ],
  },
  {
    id: 'M42_BOTH_PANTURA_SOUTH',
    chapter: 5,
    category: 'corridor',
    title: 'Dua Poros Jawa Tengah (SMT & YK)',
    description: 'Buka kedua simpul utama Jawa Tengah & DIY: Semarang Tawang (SMT) dan Yogyakarta (YK).',
    capitalPurpose: 'Modal menembus koridor menuju Surabaya Gubeng',
    rewardMoney: 30_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'map_corridor', label: 'Buka Jalur SMT & YK', focusStationId: 'SMT' },
    getMetricText: (s) => `SMT: ${stOpen(s, 'SMT') ? 'terbuka' : 'terkunci'} · YK: ${stOpen(s, 'YK') ? 'terbuka' : 'terkunci'}`,
    steps: [
      {
        id: 's1',
        label: 'Buka Stasiun Semarang Tawang (SMT) melalui koridor Pantura',
        isDone: (s) => stOpen(s, 'SMT'),
      },
      {
        id: 's2',
        label: 'Buka Stasiun Yogyakarta (YK) melalui koridor Selatan',
        isDone: (s) => stOpen(s, 'YK'),
      },
    ],
  },
  {
    id: 'M43_SOLO_AND_PURWOKERTO',
    chapter: 5,
    category: 'corridor',
    title: 'Simpul Solo Balapan & Purwokerto',
    description: 'Buka akses stasiun strategis Purwokerto (PWT) dan Solo Balapan (SLO) di peta.',
    capitalPurpose: 'Modal rangkaian ke-7 & ke-8 untuk dinas Trans-Jawa',
    rewardMoney: 30_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'map_corridor', label: 'Buka Koridor PWT & SLO', focusStationId: 'SLO' },
    getMetricText: (s) => `PWT: ${stOpen(s, 'PWT') ? 'terbuka' : 'terkunci'} · SLO: ${stOpen(s, 'SLO') ? 'terbuka' : 'terkunci'}`,
    steps: [
      {
        id: 's1',
        label: 'Buka Stasiun Purwokerto (PWT) di peta',
        isDone: (s) => stOpen(s, 'PWT'),
      },
      {
        id: 's2',
        label: 'Buka Stasiun Solo Balapan (SLO) di peta',
        isDone: (s) => stOpen(s, 'SLO'),
      },
    ],
  },
  {
    id: 'M44_FLEET_EIGHT',
    chapter: 5,
    category: 'fleet',
    title: 'Delapan Rangkaian Lintas Jawa',
    description: 'Miliki 8 rangkaian kereta dengan minimal 3 lokomotif CC 206 kabin ganda.',
    capitalPurpose: 'Modal koridor terakhir menuju Surabaya / Jakarta',
    rewardMoney: 34_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Rakit Armada ke-8' },
    getMetricText: (s) => `${trainCount(s)}/8 armada · ${locoCount(s, 'CC206')}/3 CC206`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 8 rangkaian kereta',
        isDone: (s) => trainCount(s) >= 8,
      },
      {
        id: 's2',
        label: 'Miliki minimal 3 lokomotif CC 206 dalam armada',
        isDone: (s) => locoCount(s, 'CC206') >= 3,
      },
    ],
  },
  {
    id: 'M45_SIX_ROUTES_GAPEKA',
    chapter: 5,
    category: 'schedule',
    title: '6 Relasi GAPEKA & 24 Keberangkatan',
    description: 'Konfigurasi jadwal GAPEKA pada 6 relasi dengan total minimal 24 keberangkatan/hari.',
    capitalPurpose: 'Modal peningkatan bengkel ke Level 3 & tangki Level 4',
    rewardMoney: 32_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'panel', panel: 'routes', routeTab: 'timetable', label: 'Optimalkan GAPEKA' },
    getMetricText: (s) => `${configuredRouteCount(s)}/6 GAPEKA · ${dailyTripsScheduled(s)}/24 jadwal/hari`,
    steps: [
      {
        id: 's1',
        label: 'Simpan jadwal GAPEKA untuk minimal 6 relasi berbeda',
        isDone: (s) => configuredRouteCount(s) >= 6,
      },
      {
        id: 's2',
        label: 'Capai total minimal 24 keberangkatan terjadwal per hari',
        isDone: (s) => dailyTripsScheduled(s) >= 24,
      },
    ],
  },
  {
    id: 'M3_TRANS_JAVA', // Preserved legacy ID
    chapter: 5,
    category: 'corridor',
    title: 'Penguasa Lintas Jawa',
    description: 'Buka stasiun Jakarta Gambir (GMR) dan Surabaya Gubeng (SGU) dengan reputasi minimal 4,0 bintang.',
    capitalPurpose: 'Modal ekspansi besar Jawa Timur & Tapal Kuda (Rp 40 M!)',
    rewardMoney: 40_000_000_000,
    rewardRep: 15,
    actionTarget: { kind: 'map_corridor', label: 'Sambungkan GMR ↔ SGU di Peta', focusStationId: 'SGU' },
    getMetricText: (s) => `GMR: ${stOpen(s, 'GMR') ? 'terbuka' : 'terkunci'} SGU: ${stOpen(s, 'SGU') ? 'terbuka' : 'terkunci'} · ${repStars(s)} dari 4,0 bintang`,
    isComplete: (s) => stOpen(s, 'GMR') && stOpen(s, 'SGU') && s.reputation >= 80,
    steps: [
      {
        id: 's1',
        label: 'Buka Stasiun Jakarta Gambir (GMR) & Surabaya Gubeng (SGU)',
        isDone: (s) => stOpen(s, 'GMR') && stOpen(s, 'SGU'),
      },
      {
        id: 's2',
        label: 'Capai reputasi perusahaan minimal 4,0 bintang (80 poin)',
        isDone: (s) => s.reputation >= 80,
      },
    ],
  },
  {
    id: 'M47_PSO_DUO',
    chapter: 5,
    category: 'finance',
    title: 'Dua Kontrak PSO Tuntas',
    description: 'Selesaikan minimal 2 Kontrak Subsidi Pemerintah (PSO) berbeda dengan OTP terjaga.',
    capitalPurpose: 'Modal armada ke-9 & pengadaan kereta K3 New Gen',
    rewardMoney: 32_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'missions', missionTab: 'pso', label: 'Buka Kontrak PSO' },
    getMetricText: (s) => `${completedPsoCount(s)}/2 kontrak PSO tuntas`,
    steps: [
      {
        id: 's1',
        label: 'Ambil dan jalankan minimal 2 Kontrak PSO berbeda',
        isDone: (s) => acceptedOrDonePso(s) >= 2,
      },
      {
        id: 's2',
        label: 'Selesaikan minimal 2 Kontrak PSO hingga tuntas',
        isDone: (s) => completedPsoCount(s) >= 2,
      },
    ],
  },
  {
    id: 'M48_WORKSHOP_LV3',
    chapter: 5,
    category: 'ops',
    title: 'Depo Induk Modern (5 Jalur Bengkel)',
    description: 'Tingkatkan bengkel ke 5 jalur perawatan (Lv.3) & tangki solar ke Level 4 (105.000 L).',
    capitalPurpose: 'Modal perawatan rutin untuk 10+ rangkaian',
    rewardMoney: 34_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'panel', panel: 'depot', label: 'Upgrade Depo Induk' },
    getMetricText: (s) => `Bengkel ${s.fuel.serviceSlots}/5 · Tangki Lv.${s.fuel.tankLevel}/4`,
    steps: [
      {
        id: 's1',
        label: 'Upgrade Jalur Bengkel Depo hingga minimal 5 slot (Lv.3)',
        isDone: (s) => s.fuel.serviceSlots >= 5,
      },
      {
        id: 's2',
        label: 'Upgrade Tangki Solar Depo hingga Level 4',
        isDone: (s) => s.fuel.tankLevel >= 4,
      },
    ],
  },
  {
    id: 'M49_FLEET_TEN',
    chapter: 5,
    category: 'fleet',
    title: 'Sepuluh Rangkaian Trans-Jawa',
    description: 'Operasikan minimal 10 rangkaian kereta dengan minimal 8 rangkaian aktif bertugas.',
    capitalPurpose: 'Modal koridor Surabaya Pasarturi, Malang, & Jember di Chapter 6',
    rewardMoney: 42_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Capai 10 Armada' },
    getMetricText: (s) => `${trainCount(s)}/10 armada · ${assignedTrainCount(s)}/8 bertugas`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 10 rangkaian kereta',
        isDone: (s) => trainCount(s) >= 10,
      },
      {
        id: 's2',
        label: 'Tugaskan minimal 8 rangkaian pada relasi aktif',
        isDone: (s) => assignedTrainCount(s) >= 8,
      },
    ],
  },
  {
    id: 'M50_CHAPTER5_FINANCE',
    chapter: 5,
    category: 'finance',
    title: 'Separuh Perjalanan: 150 Trip & Rp 25 M',
    description: 'Tuntaskan 150 perjalanan dan bukukan pendapatan kumulatif Rp 25 Miliar.',
    capitalPurpose: 'Modal ekspansi masif Jawa Timur & Tapal Kuda di Chapter 6 (Rp 48 M!)',
    rewardMoney: 48_000_000_000,
    rewardRep: 10,
    actionTarget: { kind: 'panel', panel: 'staff', label: 'Cek Keuangan' },
    getMetricText: (s) => `${s.totalTripsCompleted}/150 trip · ${fmtM(s.finance.lifetimeRevenue)}/Rp 25 M`,
    steps: [
      {
        id: 's1',
        label: 'Selesaikan minimal 150 perjalanan penumpang',
        isDone: (s) => s.totalTripsCompleted >= 150,
      },
      {
        id: 's2',
        label: 'Capai pendapatan kumulatif minimal Rp 25 Miliar',
        isDone: (s) => s.finance.lifetimeRevenue >= 25_000_000_000,
      },
    ],
  },

  // =========================================================================
  // Chapter 6 (Misi 51–60): Penguatan Jawa Timur & Tapal Kuda
  // =========================================================================
  {
    id: 'M51_SURABAYA_DUAL_HUB',
    chapter: 6,
    category: 'corridor',
    title: 'Hub Ganda Surabaya (SGU & SBI)',
    description: 'Buka Stasiun Surabaya Gubeng (SGU) dan Surabaya Pasarturi (SBI) di peta.',
    capitalPurpose: 'Modal koridor Pantura Timur & Lingkar Malang–Blitar',
    rewardMoney: 34_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'map_corridor', label: 'Buka Jalur SBI & SGU', focusStationId: 'SBI' },
    getMetricText: (s) => `SGU: ${stOpen(s, 'SGU') ? 'terbuka' : 'terkunci'} · SBI: ${stOpen(s, 'SBI') ? 'terbuka' : 'terkunci'}`,
    steps: [
      {
        id: 's1',
        label: 'Buka Stasiun Surabaya Gubeng (SGU)',
        isDone: (s) => stOpen(s, 'SGU'),
      },
      {
        id: 's2',
        label: 'Buka Stasiun Surabaya Pasarturi (SBI)',
        isDone: (s) => stOpen(s, 'SBI'),
      },
    ],
  },
  {
    id: 'M52_MALANG_KEDIRI_RING',
    chapter: 6,
    category: 'corridor',
    title: 'Lingkar Jawa Timur (ML, KD, BL)',
    description: 'Buka koridor lingkar Jawa Timur meliputi Malang (ML), Kediri (KD), dan Blitar (BL).',
    capitalPurpose: 'Modal rangkaian ke-11 untuk layanan lingkar Jatim',
    rewardMoney: 38_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'map_corridor', label: 'Buka Lingkar ML–BL–KD', focusStationId: 'ML' },
    getMetricText: (s) =>
      `${['ML', 'KD', 'BL'].filter((id) => stOpen(s, id)).length}/3 stasiun (ML, KD, BL)`,
    steps: [
      {
        id: 's1',
        label: 'Buka Stasiun Malang (ML) di peta',
        isDone: (s) => stOpen(s, 'ML'),
      },
      {
        id: 's2',
        label: 'Buka Stasiun Blitar (BL) dan Kediri (KD)',
        isDone: (s) => allStOpen(s, ['BL', 'KD']),
      },
    ],
  },
  {
    id: 'M53_TAPAL_KUDA_JEMBER',
    chapter: 6,
    category: 'corridor',
    title: 'Menembus Tapal Kuda (Jember)',
    description: 'Buka koridor ujung timur Jawa hingga Stasiun Jember (JR) melalui peta.',
    capitalPurpose: 'Modal menembus ujung timur Pulau Jawa: Banyuwangi Ketapang',
    rewardMoney: 40_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'map_corridor', label: 'Buka Jalur ke Jember (JR)', focusStationId: 'JR' },
    getMetricText: (s) => `Jember (JR): ${stOpen(s, 'JR') ? 'Terbuka' : 'Terkunci'}`,
    steps: [
      {
        id: 's1',
        label: 'Buka jalur lintas timur dari Surabaya menuju Probolinggo/Jember',
        isDone: (s) => stOpen(s, 'JR') || unlockedSegCount(s) >= 140,
      },
      {
        id: 's2',
        label: 'Buka Stasiun Jember (JR) di peta',
        isDone: (s) => stOpen(s, 'JR'),
      },
    ],
  },
  {
    id: 'M54_BANYUWANGI_KETAPANG',
    chapter: 6,
    category: 'corridor',
    title: 'Ujung Timur Jawa: Banyuwangi Ketapang',
    description: 'Buka koridor terjauh timur Pulau Jawa hingga Stasiun Banyuwangi Ketapang (BWI)!',
    capitalPurpose: 'Modal armada ekspres jarak jauh ke-12 & rangkaian sleeper',
    rewardMoney: 48_000_000_000,
    rewardRep: 10,
    actionTarget: { kind: 'map_corridor', label: 'Buka Koridor Ketapang (BWI)', focusStationId: 'BWI' },
    getMetricText: (s) => `Banyuwangi Ketapang (BWI): ${stOpen(s, 'BWI') ? 'Terbuka' : 'Terkunci'}`,
    steps: [
      {
        id: 's1',
        label: 'Pastikan Jember (JR) sudah terbuka sebagai penghubung',
        isDone: (s) => stOpen(s, 'JR'),
      },
      {
        id: 's2',
        label: 'Klik jalur menuju BWI di peta lalu buka koridor hingga Ketapang (BWI)',
        isDone: (s) => stOpen(s, 'BWI'),
      },
    ],
  },
  {
    id: 'M55_IDLE_ROSTER_PRO',
    chapter: 6,
    category: 'schedule',
    title: 'Optimalisasi Rotasi Multi-Relasi',
    description: 'Operasikan minimal 8 relasi berjadwal GAPEKA atau tugaskan 1 rangkaian untuk dinas multi-relasi.',
    capitalPurpose: 'Modal menambah rangkaian ke-12 & efisiensi bahan bakar',
    rewardMoney: 38_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'panel', panel: 'routes', routeTab: 'routes', label: 'Kelola Relasi & Rotasi' },
    getMetricText: (s) => `${configuredRouteCount(s)}/8 GAPEKA · ${multiRouteTrainCount(s)} multi-relasi`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 7 relasi aktif di seluruh Pulau Jawa',
        isDone: (s) => routeCount(s) >= 7,
      },
      {
        id: 's2',
        label: 'Simpan GAPEKA pada minimal 8 relasi ATAU atur 1 armada untuk multi-relasi',
        isDone: (s) => configuredRouteCount(s) >= 8 || multiRouteTrainCount(s) >= 1,
      },
    ],
  },
  {
    id: 'M56_RESCUE_NETWORK_3',
    chapter: 6,
    category: 'ops',
    title: 'Jaringan Siaga 3 Kereta Penolong',
    description: 'Tempatkan minimal 3 unit Kereta Penolong (NR) di stasiun-stasiun depo besar lintas Jawa.',
    capitalPurpose: 'Modal ekspansi armada ke-12 & perawatan berat',
    rewardMoney: 36_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'panel', panel: 'depot', label: 'Tambah Unit NR ke-3' },
    getMetricText: (s) => `${rescueCount(s)}/3 unit Kereta Penolong`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 2 unit Kereta Penolong (NR)',
        isDone: (s) => rescueCount(s) >= 2,
      },
      {
        id: 's2',
        label: 'Beli unit Kereta Penolong ke-3 di stasiun depo besar',
        isDone: (s) => rescueCount(s) >= 3,
      },
    ],
  },
  {
    id: 'M57_FLEET_TWELVE',
    chapter: 6,
    category: 'fleet',
    title: 'Dua Belas Rangkaian & 65 Kereta',
    description: 'Perbesar armada hingga 12 rangkaian dengan total minimal 65 kereta penumpang/layanan.',
    capitalPurpose: 'Modal modernisasi jalur ganda skala besar di Chapter 7',
    rewardMoney: 46_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Perbesar Armada (12)' },
    getMetricText: (s) => `${trainCount(s)}/12 armada · ${totalCarriages(s)}/65 kereta`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 12 rangkaian kereta',
        isDone: (s) => trainCount(s) >= 12,
      },
      {
        id: 's2',
        label: 'Operasikan minimal 65 kereta (K3/K1/LX/M1/P)',
        isDone: (s) => totalCarriages(s) >= 65,
      },
    ],
  },
  {
    id: 'M58_DOUBLE_TRACK_6',
    chapter: 6,
    category: 'corridor',
    title: 'Enam Petak Jalur Ganda Rampung',
    description: 'Upgrade minimal 6 petak jalur tunggal menjadi Jalur Ganda di peta.',
    capitalPurpose: 'Modal memperluas koridor hingga 150 petak aktif',
    rewardMoney: 44_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'map_corridor', label: 'Upgrade 6 Jalur Ganda' },
    getMetricText: (s) => `${upgradedDoubleTrackCount(s)}/6 petak di-upgrade`,
    steps: [
      {
        id: 's1',
        label: 'Upgrade minimal 4 petak rel tunggal menjadi jalur ganda',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 4,
      },
      {
        id: 's2',
        label: 'Capai total minimal 6 petak upgrade jalur ganda',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 6,
      },
    ],
  },
  {
    id: 'M59_TRIPS_240_REP_42',
    chapter: 6,
    category: 'ops',
    title: '240 Perjalanan & Reputasi 4,2 bintang',
    description: 'Tuntaskan 240 perjalanan penumpang dengan reputasi minimal 4,2 bintang dan OTP ≥ 86%.',
    capitalPurpose: 'Modal persiapan modernisasi jalur ganda Chapter 7',
    rewardMoney: 50_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'timetable', label: 'Pantau Ketepatan Waktu' },
    getMetricText: (s) => `${s.totalTripsCompleted}/240 trip · ${repStars(s)} dari 4,2 bintang`,
    steps: [
      {
        id: 's1',
        label: 'Selesaikan minimal 240 perjalanan penumpang',
        isDone: (s) => s.totalTripsCompleted >= 240,
      },
      {
        id: 's2',
        label: 'Pertahankan reputasi ≥ 4,2 bintang (84 poin) & OTP ≥ 86%',
        isDone: (s) => s.reputation >= 84 && s.otpPercent >= 86,
      },
    ],
  },
  {
    id: 'M60_CHAPTER6_FINANCE',
    chapter: 6,
    category: 'finance',
    title: 'Skala Korporasi: Rp 60 Miliar',
    description: 'Capai pendapatan kumulatif Rp 60 Miliar dan 80.000 penumpang terangkut.',
    capitalPurpose: 'Modal proyek Jalur Ganda massal & armada ke-14 di Chapter 7 (Rp 60 M!)',
    rewardMoney: 60_000_000_000,
    rewardRep: 9,
    actionTarget: { kind: 'panel', panel: 'staff', label: 'Buka Laporan Keuangan' },
    getMetricText: (s) => `${fmtM(s.finance.lifetimeRevenue)}/Rp 60 M · ${s.finance.lifetimePassengers.toLocaleString('id-ID')} pnp`,
    steps: [
      {
        id: 's1',
        label: 'Angkut minimal 80.000 penumpang secara kumulatif',
        isDone: (s) => s.finance.lifetimePassengers >= 80_000,
      },
      {
        id: 's2',
        label: 'Bukukan pendapatan kumulatif ≥ Rp 60 Miliar',
        isDone: (s) => s.finance.lifetimeRevenue >= 60_000_000_000,
      },
    ],
  },

  // =========================================================================
  // Chapter 7 (Misi 61–70): Modernisasi Jalur Ganda & Kapasitas Ekspres
  // =========================================================================
  {
    id: 'M61_DOUBLE_TRACK_10',
    chapter: 7,
    category: 'corridor',
    title: 'Proyek Jalur Ganda 10 Petak',
    description: 'Selesaikan upgrade Jalur Ganda pada minimal 10 petak tunggal di peta.',
    capitalPurpose: 'Modal menambah kereta Eksekutif & Luxury ekspres',
    rewardMoney: 48_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'map_corridor', label: 'Upgrade Jalur Ganda (10)' },
    getMetricText: (s) => `${upgradedDoubleTrackCount(s)}/10 petak di-upgrade`,
    steps: [
      {
        id: 's1',
        label: 'Upgrade minimal 8 petak rel tunggal menjadi jalur ganda',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 8,
      },
      {
        id: 's2',
        label: 'Capai total 10 petak upgrade jalur ganda',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 10,
      },
    ],
  },
  {
    id: 'M62_WORKSHOP_MAX',
    chapter: 7,
    category: 'ops',
    title: 'Bengkel Induk Kapasitas Maksimal',
    description: 'Tingkatkan bengkel ke level maksimal (Lv.5 / 7 slot) & tangki solar minimal Level 5.',
    capitalPurpose: 'Modal armada ke-14 & perawatan kecepatan tinggi',
    rewardMoney: 45_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'panel', panel: 'depot', label: 'Maksimalkan Depo' },
    getMetricText: (s) => `Bengkel Lv.${s.fuel.serviceSlotLevel}/5 · Tangki Lv.${s.fuel.tankLevel}/5`,
    steps: [
      {
        id: 's1',
        label: 'Upgrade Bengkel Depo hingga Level 5 (maksimal)',
        isDone: (s) => s.fuel.serviceSlotLevel >= 5,
      },
      {
        id: 's2',
        label: 'Upgrade Tangki Solar Depo minimal Level 5 (120.000 L)',
        isDone: (s) => s.fuel.tankLevel >= 5,
      },
    ],
  },
  {
    id: 'M63_FLEET_FOURTEEN',
    chapter: 7,
    category: 'fleet',
    title: '14 Rangkaian & 6 Lokomotif CC 206',
    description: 'Miliki 14 rangkaian kereta dengan minimal 6 lokomotif CC 206 kabin ganda.',
    capitalPurpose: 'Modal perluasan jaringan hingga 50% petak rel Pulau Jawa',
    rewardMoney: 52_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Tambah Armada ke-14' },
    getMetricText: (s) => `${trainCount(s)}/14 armada · ${locoCount(s, 'CC206')}/6 CC206`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 14 rangkaian kereta',
        isDone: (s) => trainCount(s) >= 14,
      },
      {
        id: 's2',
        label: 'Operasikan minimal 6 lokomotif CC 206',
        isDone: (s) => locoCount(s, 'CC206') >= 6,
      },
    ],
  },
  {
    id: 'M64_HALF_JAVA_TRACKS',
    chapter: 7,
    category: 'corridor',
    title: 'Separuh Jaringan Rel Pulau Jawa',
    description: 'Buka minimal 50% dari seluruh petak rel di Pulau Jawa langsung melalui peta!',
    capitalPurpose: 'Modal menyusun 10 relasi GAPEKA lintas regional',
    rewardMoney: 58_000_000_000,
    rewardRep: 9,
    actionTarget: { kind: 'map_corridor', label: 'Buka Koridor hingga 50%' },
    getMetricText: (s) => `${unlockedSegCount(s)}/${Math.ceil(totalSegCount(s) * 0.5)} petak (${Math.round((unlockedSegCount(s) / totalSegCount(s)) * 100)}%)`,
    steps: [
      {
        id: 's1',
        label: 'Buka minimal 40% petak rel Pulau Jawa',
        isDone: (s) => unlockedSegCount(s) >= Math.ceil(totalSegCount(s) * 0.4),
      },
      {
        id: 's2',
        label: 'Capai minimal 50% petak rel Pulau Jawa terbuka',
        isDone: (s) => unlockedSegCount(s) >= Math.ceil(totalSegCount(s) * 0.5),
      },
    ],
  },
  {
    id: 'M65_TEN_ROUTES_GAPEKA',
    chapter: 7,
    category: 'schedule',
    title: '10 Relasi GAPEKA & 40 Keberangkatan',
    description: 'Kelola 10 relasi berjadwal GAPEKA dengan total minimal 40 keberangkatan setiap hari.',
    capitalPurpose: 'Modal rekrutmen & diklat kru Level 4',
    rewardMoney: 54_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'routes', routeTab: 'timetable', label: 'Perluas GAPEKA' },
    getMetricText: (s) => `${configuredRouteCount(s)}/10 GAPEKA · ${dailyTripsScheduled(s)}/40 jadwal/hari`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 10 relasi dengan jadwal GAPEKA tersimpan',
        isDone: (s) => configuredRouteCount(s) >= 10,
      },
      {
        id: 's2',
        label: 'Capai minimal 40 slot keberangkatan terjadwal per hari',
        isDone: (s) => dailyTripsScheduled(s) >= 40,
      },
    ],
  },
  {
    id: 'M66_CREW_TRAINING_4',
    chapter: 7,
    category: 'ops',
    title: 'Akademi Perkeretaapian Lv. 4',
    description: 'Tingkatkan pelatihan SDM ke Level 4 dengan minimal 80 kru dan moral ≥ 85%.',
    capitalPurpose: 'Modal layanan Eksekutif & Luxury skala besar',
    rewardMoney: 52_000_000_000,
    rewardRep: 7,
    actionTarget: { kind: 'panel', panel: 'staff', label: 'Upgrade Pelatihan Lv.4' },
    getMetricText: (s) => `${totalStaff(s)}/80 kru · Lv.${s.staff.trainingLevel}/4 · Moral ${Math.round(s.staff.morale)}%`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 80 kru operasional',
        isDone: (s) => totalStaff(s) >= 80,
      },
      {
        id: 's2',
        label: 'Upgrade Diklat SDM ke Level 4 & jaga moral ≥ 85%',
        isDone: (s) => s.staff.trainingLevel >= 4 && s.staff.morale >= 85,
      },
    ],
  },
  {
    id: 'M67_PREMIUM_COACHES_20',
    chapter: 7,
    category: 'fleet',
    title: 'Armada Ekspres Kelas Atas',
    description: 'Operasikan minimal 16 Kereta Eksekutif (K1) dan 4 Kereta Luxury / Suite (LX).',
    capitalPurpose: 'Modal proyek Jalur Ganda tahap 2 (16 petak)',
    rewardMoney: 58_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Tambah K1 & Luxury' },
    getMetricText: (s) => `${carriageSpecCount(s, ['K1_EXEC'])}/16 K1 · ${carriageSpecCount(s, ['K1_LUXURY'])}/4 LX`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 16 Kereta Eksekutif (K1) pada armada',
        isDone: (s) => carriageSpecCount(s, ['K1_EXEC']) >= 16,
      },
      {
        id: 's2',
        label: 'Miliki minimal 4 Kereta Luxury / Suite (LX) pada armada',
        isDone: (s) => carriageSpecCount(s, ['K1_LUXURY']) >= 4,
      },
    ],
  },
  {
    id: 'M68_DOUBLE_TRACK_16',
    chapter: 7,
    category: 'corridor',
    title: 'Koridor Ekspres 16 Jalur Ganda',
    description: 'Selesaikan total 16 upgrade Jalur Ganda untuk menghilangkan antrean silang di jalur padat.',
    capitalPurpose: 'Modal membeli rangkaian ke-16 & koridor cabang barat',
    rewardMoney: 64_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'map_corridor', label: 'Upgrade Jalur Ganda (16)' },
    getMetricText: (s) => `${upgradedDoubleTrackCount(s)}/16 petak di-upgrade`,
    steps: [
      {
        id: 's1',
        label: 'Upgrade minimal 13 petak rel tunggal menjadi jalur ganda',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 13,
      },
      {
        id: 's2',
        label: 'Capai total 16 petak upgrade jalur ganda',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 16,
      },
    ],
  },
  {
    id: 'M69_FLEET_SIXTEEN_PSO3',
    chapter: 7,
    category: 'fleet',
    title: '16 Rangkaian & 3 Kontrak PSO',
    description: 'Operasikan minimal 16 rangkaian dan tuntaskan total 3 Kontrak PSO.',
    capitalPurpose: 'Modal konsolidasi jaringan seluruh Daop di Chapter 8',
    rewardMoney: 66_000_000_000,
    rewardRep: 9,
    actionTarget: { kind: 'panel', panel: 'missions', missionTab: 'pso', label: 'Tuntaskan PSO ke-3' },
    getMetricText: (s) => `${trainCount(s)}/16 armada · ${completedPsoCount(s)}/3 PSO tuntas`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 16 rangkaian kereta',
        isDone: (s) => trainCount(s) >= 16,
      },
      {
        id: 's2',
        label: 'Selesaikan minimal 3 Kontrak Subsidi Pemerintah (PSO)',
        isDone: (s) => completedPsoCount(s) >= 3,
      },
    ],
  },
  {
    id: 'M70_CHAPTER7_SCALE',
    chapter: 7,
    category: 'finance',
    title: '360 Perjalanan & Rp 120 Miliar',
    description: 'Selesaikan 360 perjalanan dengan reputasi ≥ 4,4 bintang dan pendapatan kumulatif Rp 120 Miliar.',
    capitalPurpose: 'Modal penyatuan seluruh Daop & jalur cabang di Chapter 8 (Rp 75 M!)',
    rewardMoney: 75_000_000_000,
    rewardRep: 9,
    actionTarget: { kind: 'panel', panel: 'staff', label: 'Lihat Laporan Keuangan' },
    getMetricText: (s) => `${s.totalTripsCompleted}/360 trip · ${fmtM(s.finance.lifetimeRevenue)}/Rp 120 M · ${repStars(s)} bintang`,
    steps: [
      {
        id: 's1',
        label: 'Selesaikan minimal 360 perjalanan & reputasi ≥ 4,4 bintang (88 poin)',
        isDone: (s) => s.totalTripsCompleted >= 360 && s.reputation >= 88,
      },
      {
        id: 's2',
        label: 'Bukukan pendapatan kumulatif minimal Rp 120 Miliar',
        isDone: (s) => s.finance.lifetimeRevenue >= 120_000_000_000,
      },
    ],
  },

  // =========================================================================
  // Chapter 8 (Misi 71–80): Jaringan Terpadu Seluruh Daop
  // =========================================================================
  {
    id: 'M71_BANTEN_MERAK',
    chapter: 8,
    category: 'corridor',
    title: 'Ujung Barat Jawa: Pelabuhan Merak',
    description: 'Buka koridor lintas barat melalui Rangkasbitung (RK) hingga Stasiun Merak (MER)!',
    capitalPurpose: 'Modal penghubungan penuh Merak ↔ Banyuwangi & armada ke-18',
    rewardMoney: 58_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'map_corridor', label: 'Buka Koridor Merak (MER)', focusStationId: 'MER' },
    getMetricText: (s) => `RK: ${stOpen(s, 'RK') ? 'terbuka' : 'terkunci'} · MER: ${stOpen(s, 'MER') ? 'terbuka' : 'terkunci'}`,
    steps: [
      {
        id: 's1',
        label: 'Buka Stasiun Rangkasbitung (RK) di peta',
        isDone: (s) => stOpen(s, 'RK'),
      },
      {
        id: 's2',
        label: 'Buka koridor hingga Pelabuhan Merak (MER)',
        isDone: (s) => stOpen(s, 'MER'),
      },
    ],
  },
  {
    id: 'M72_BOGOR_SUKABUMI',
    chapter: 8,
    category: 'corridor',
    title: 'Lintas Pegunungan Bogor – Sukabumi',
    description: 'Buka jalur lintas selatan pegunungan Bogor (BOO) hingga Sukabumi (SI) di peta.',
    capitalPurpose: 'Modal reaktivasi penuh seluruh jalur Heritage Jawa',
    rewardMoney: 56_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'map_corridor', label: 'Buka Jalur BOO – SI', focusStationId: 'SI' },
    getMetricText: (s) => `BOO: ${stOpen(s, 'BOO') ? 'terbuka' : 'terkunci'} · SI: ${stOpen(s, 'SI') ? 'terbuka' : 'terkunci'}`,
    steps: [
      {
        id: 's1',
        label: 'Buka Stasiun Bogor (BOO) di peta',
        isDone: (s) => stOpen(s, 'BOO'),
      },
      {
        id: 's2',
        label: 'Buka jalur pegunungan hingga Stasiun Sukabumi (SI)',
        isDone: (s) => stOpen(s, 'SI'),
      },
    ],
  },
  {
    id: 'M73_ALL_HERITAGE_ACTIVE',
    chapter: 8,
    category: 'heritage',
    title: 'Pelestari Sejarah Rel (Garut & Demak)',
    description: 'Reaktivasi kedua jalur Heritage Pulau Jawa: Garut (GRT) dan Demak (DMK)!',
    capitalPurpose: 'Modal armada wisata & cabang pesisir selatan Cilacap',
    rewardMoney: 68_000_000_000,
    rewardRep: 12,
    actionTarget: { kind: 'map_corridor', label: 'Reaktivasi GRT & DMK', focusStationId: 'DMK' },
    getMetricText: (s) => `${s.reactivatedLinesCount}/2 jalur heritage (GRT: ${stOpen(s, 'GRT') ? 'terbuka' : 'terkunci'} DMK: ${stOpen(s, 'DMK') ? 'terbuka' : 'terkunci'})`,
    steps: [
      {
        id: 's1',
        label: 'Reaktivasi jalur Heritage Garut (GRT) di Jawa Barat',
        isDone: (s) => stOpen(s, 'GRT'),
      },
      {
        id: 's2',
        label: 'Reaktivasi jalur Heritage Demak (DMK) di Jawa Tengah',
        isDone: (s) => stOpen(s, 'DMK') && s.reactivatedLinesCount >= 2,
      },
    ],
  },
  {
    id: 'M74_SOUTH_COAST_CILACAP',
    chapter: 8,
    category: 'corridor',
    title: 'Poros Priangan Timur & Cilacap',
    description: 'Buka lintas selatan Tasikmalaya (TSM), Banjar (BJR), Kroya (KYA), dan Cilacap (CLP).',
    capitalPurpose: 'Modal armada ke-18 untuk melayani cabang selatan',
    rewardMoney: 66_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'map_corridor', label: 'Buka Lintas TSM–BJR–CLP', focusStationId: 'CLP' },
    getMetricText: (s) =>
      `${['TSM', 'BJR', 'KYA', 'CLP'].filter((id) => stOpen(s, id)).length}/4 stasiun selatan`,
    steps: [
      {
        id: 's1',
        label: 'Buka Stasiun Tasikmalaya (TSM) dan Banjar (BJR)',
        isDone: (s) => allStOpen(s, ['TSM', 'BJR']),
      },
      {
        id: 's2',
        label: 'Buka Stasiun Kroya (KYA) dan Pelabuhan Cilacap (CLP)',
        isDone: (s) => allStOpen(s, ['KYA', 'CLP']),
      },
    ],
  },
  {
    id: 'M75_FLEET_EIGHTEEN',
    chapter: 8,
    category: 'fleet',
    title: '18 Rangkaian & 100 Kereta',
    description: 'Miliki 18 rangkaian kereta dengan total 100 kereta penumpang/layanan di seluruh Daop.',
    capitalPurpose: 'Modal 12 relasi GAPEKA & penguatan BBM',
    rewardMoney: 70_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Capai 18 Armada' },
    getMetricText: (s) => `${trainCount(s)}/18 armada · ${totalCarriages(s)}/100 kereta`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 18 rangkaian kereta',
        isDone: (s) => trainCount(s) >= 18,
      },
      {
        id: 's2',
        label: 'Capai total minimal 100 kereta penumpang/restorasi/pembangkit',
        isDone: (s) => totalCarriages(s) >= 100,
      },
    ],
  },
  {
    id: 'M76_TWELVE_ROUTES_GAPEKA',
    chapter: 8,
    category: 'schedule',
    title: '12 Relasi GAPEKA Terpadu',
    description: 'Konfigurasi jadwal GAPEKA pada 12 relasi aktif dengan minimal 50 keberangkatan/hari.',
    capitalPurpose: 'Modal jalur ganda tahap 3 (24 petak)',
    rewardMoney: 68_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'routes', routeTab: 'timetable', label: 'Kelola 12 GAPEKA' },
    getMetricText: (s) => `${configuredRouteCount(s)}/12 GAPEKA · ${dailyTripsScheduled(s)}/50 jadwal/hari`,
    steps: [
      {
        id: 's1',
        label: 'Simpan GAPEKA pada minimal 12 relasi aktif',
        isDone: (s) => configuredRouteCount(s) >= 12,
      },
      {
        id: 's2',
        label: 'Capai minimal 50 keberangkatan terjadwal per hari',
        isDone: (s) => dailyTripsScheduled(s) >= 50,
      },
    ],
  },
  {
    id: 'M77_TRACKS_65_PERCENT',
    chapter: 8,
    category: 'corridor',
    title: 'Penguasaan 65% Jalur Rel Jawa',
    description: 'Buka minimal 65% dari seluruh petak rel Pulau Jawa melalui peta interaktif.',
    capitalPurpose: 'Modal rangkaian ke-20 & 24 petak jalur ganda',
    rewardMoney: 74_000_000_000,
    rewardRep: 9,
    actionTarget: { kind: 'map_corridor', label: 'Buka Jalur hingga 65%' },
    getMetricText: (s) => `${unlockedSegCount(s)}/${Math.ceil(totalSegCount(s) * 0.65)} petak (${Math.round((unlockedSegCount(s) / totalSegCount(s)) * 100)}%)`,
    steps: [
      {
        id: 's1',
        label: 'Buka minimal 58% petak rel Pulau Jawa',
        isDone: (s) => unlockedSegCount(s) >= Math.ceil(totalSegCount(s) * 0.58),
      },
      {
        id: 's2',
        label: 'Capai minimal 65% petak rel Pulau Jawa terbuka',
        isDone: (s) => unlockedSegCount(s) >= Math.ceil(totalSegCount(s) * 0.65),
      },
    ],
  },
  {
    id: 'M78_DOUBLE_TRACK_24',
    chapter: 8,
    category: 'corridor',
    title: '24 Petak Jalur Ganda Nasional',
    description: 'Selesaikan upgrade Jalur Ganda pada total 24 petak jalur tunggal di seluruh Jawa.',
    capitalPurpose: 'Modal armada ke-20 & tangki solar level maksimal',
    rewardMoney: 78_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'map_corridor', label: 'Upgrade Jalur Ganda (24)' },
    getMetricText: (s) => `${upgradedDoubleTrackCount(s)}/24 petak di-upgrade`,
    steps: [
      {
        id: 's1',
        label: 'Upgrade minimal 20 petak jalur tunggal menjadi jalur ganda',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 20,
      },
      {
        id: 's2',
        label: 'Capai total 24 petak upgrade jalur ganda',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 24,
      },
    ],
  },
  {
    id: 'M79_FLEET_TWENTY_PSO4',
    chapter: 8,
    category: 'fleet',
    title: '20 Rangkaian & 4 Kontrak PSO',
    description: 'Capai 20 rangkaian kereta aktif dan tuntaskan minimal 4 Kontrak PSO Pemerintah.',
    capitalPurpose: 'Modal ekspansi dominasi nasional di Chapter 9',
    rewardMoney: 84_000_000_000,
    rewardRep: 9,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Capai 20 Armada' },
    getMetricText: (s) => `${trainCount(s)}/20 armada · ${completedPsoCount(s)}/4 PSO tuntas`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 20 rangkaian kereta',
        isDone: (s) => trainCount(s) >= 20,
      },
      {
        id: 's2',
        label: 'Selesaikan minimal 4 Kontrak PSO Pemerintah',
        isDone: (s) => completedPsoCount(s) >= 4,
      },
    ],
  },
  {
    id: 'M80_CHAPTER8_FINANCE',
    chapter: 8,
    category: 'finance',
    title: '500 Perjalanan & Rp 240 Miliar',
    description: 'Selesaikan 500 perjalanan, angkut 200.000 penumpang, dan raih pendapatan Rp 240 Miliar.',
    capitalPurpose: 'Modal armada super & layanan Bintang 5 di Chapter 9 (Rp 92 M!)',
    rewardMoney: 92_000_000_000,
    rewardRep: 10,
    actionTarget: { kind: 'panel', panel: 'staff', label: 'Cek Laporan Keuangan' },
    getMetricText: (s) => `${s.totalTripsCompleted}/500 trip · ${fmtM(s.finance.lifetimeRevenue)}/Rp 240 M`,
    steps: [
      {
        id: 's1',
        label: 'Selesaikan 500 perjalanan & angkut 200.000 penumpang',
        isDone: (s) => s.totalTripsCompleted >= 500 && s.finance.lifetimePassengers >= 200_000,
      },
      {
        id: 's2',
        label: 'Bukukan pendapatan kumulatif minimal Rp 240 Miliar',
        isDone: (s) => s.finance.lifetimeRevenue >= 240_000_000_000,
      },
    ],
  },

  // =========================================================================
  // Chapter 9 (Misi 81–90): Dominasi Nasional & Layanan Prima Bintang 5
  // =========================================================================
  {
    id: 'M81_TANK_MAX_RESCUE4',
    chapter: 9,
    category: 'ops',
    title: 'Infrastruktur Depo Puncak (Lv.6 & 4 NR)',
    description: 'Upgrade Tangki BBM ke level maksimal (Lv.6 / 135.000 L) dan siagakan 4 unit Penolong NR.',
    capitalPurpose: 'Modal armada ke-22 & upgrade pelatihan SDM maksimal',
    rewardMoney: 75_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'depot', label: 'Maksimalkan Tangki & NR' },
    getMetricText: (s) => `Tangki Lv.${s.fuel.tankLevel}/6 · ${rescueCount(s)}/4 unit NR`,
    steps: [
      {
        id: 's1',
        label: 'Upgrade Tangki Solar Depo ke Level 6 (maksimal)',
        isDone: (s) => s.fuel.tankLevel >= 6,
      },
      {
        id: 's2',
        label: 'Miliki minimal 4 unit Kereta Penolong (NR) siaga',
        isDone: (s) => rescueCount(s) >= 4,
      },
    ],
  },
  {
    id: 'M82_CREW_MAX_LV5',
    chapter: 9,
    category: 'ops',
    title: 'SDM Kelas Dunia (Diklat Lv. 5)',
    description: 'Tingkatkan Pelatihan SDM ke level maksimal (Lv.5) dengan 120+ kru dan moral ≥ 88%.',
    capitalPurpose: 'Modal menjaga OTP 90%+ untuk reputasi Bintang 5',
    rewardMoney: 78_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'staff', label: 'Upgrade Diklat Lv.5' },
    getMetricText: (s) => `${totalStaff(s)}/120 kru · Lv.${s.staff.trainingLevel}/5 · Moral ${Math.round(s.staff.morale)}%`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 120 kru aktif',
        isDone: (s) => totalStaff(s) >= 120,
      },
      {
        id: 's2',
        label: 'Capai Pelatihan Lv.5 (maksimal) & moral ≥ 88%',
        isDone: (s) => s.staff.trainingLevel >= 5 && s.staff.morale >= 88,
      },
    ],
  },
  {
    id: 'M83_FLEET_22',
    chapter: 9,
    category: 'fleet',
    title: '22 Rangkaian & 10 Lokomotif CC 206',
    description: 'Operasikan minimal 22 rangkaian dengan tulang punggung 10 lokomotif CC 206.',
    capitalPurpose: 'Modal membuka 75% jalur rel Pulau Jawa',
    rewardMoney: 85_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Rakit Armada ke-22' },
    getMetricText: (s) => `${trainCount(s)}/22 armada · ${locoCount(s, 'CC206')}/10 CC206`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 22 rangkaian kereta',
        isDone: (s) => trainCount(s) >= 22,
      },
      {
        id: 's2',
        label: 'Operasikan minimal 10 lokomotif CC 206',
        isDone: (s) => locoCount(s, 'CC206') >= 10,
      },
    ],
  },
  {
    id: 'M84_TRACKS_75_PERCENT',
    chapter: 9,
    category: 'corridor',
    title: 'Tiga Perempat Pulau Jawa (75%)',
    description: 'Buka minimal 75% dari seluruh petak rel di Pulau Jawa langsung melalui peta!',
    capitalPurpose: 'Modal ekspansi 15 relasi GAPEKA lintas provinsi',
    rewardMoney: 92_000_000_000,
    rewardRep: 9,
    actionTarget: { kind: 'map_corridor', label: 'Buka Koridor hingga 75%' },
    getMetricText: (s) => `${unlockedSegCount(s)}/${Math.ceil(totalSegCount(s) * 0.75)} petak (${Math.round((unlockedSegCount(s) / totalSegCount(s)) * 100)}%)`,
    steps: [
      {
        id: 's1',
        label: 'Buka minimal 70% petak rel Pulau Jawa',
        isDone: (s) => unlockedSegCount(s) >= Math.ceil(totalSegCount(s) * 0.7),
      },
      {
        id: 's2',
        label: 'Capai minimal 75% petak rel Pulau Jawa terbuka',
        isDone: (s) => unlockedSegCount(s) >= Math.ceil(totalSegCount(s) * 0.75),
      },
    ],
  },
  {
    id: 'M85_FIFTEEN_ROUTES',
    chapter: 9,
    category: 'schedule',
    title: '15 Relasi GAPEKA & 65 Keberangkatan',
    description: 'Atur jadwal GAPEKA pada 15 relasi dengan minimal 65 keberangkatan terjadwal tiap hari.',
    capitalPurpose: 'Modal jalur ganda tahap 4 (35 petak)',
    rewardMoney: 95_000_000_000,
    rewardRep: 8,
    actionTarget: { kind: 'panel', panel: 'routes', routeTab: 'timetable', label: 'Perluas 15 GAPEKA' },
    getMetricText: (s) => `${configuredRouteCount(s)}/15 GAPEKA · ${dailyTripsScheduled(s)}/65 jadwal/hari`,
    steps: [
      {
        id: 's1',
        label: 'Simpan GAPEKA pada minimal 15 relasi berbeda',
        isDone: (s) => configuredRouteCount(s) >= 15,
      },
      {
        id: 's2',
        label: 'Capai minimal 65 slot keberangkatan per hari',
        isDone: (s) => dailyTripsScheduled(s) >= 65,
      },
    ],
  },
  {
    id: 'M86_DOUBLE_TRACK_35',
    chapter: 9,
    category: 'corridor',
    title: '35 Petak Jalur Ganda Modern',
    description: 'Tingkatkan 35 petak jalur tunggal menjadi Jalur Ganda di seluruh koridor sibuk.',
    capitalPurpose: 'Modal armada ke-25 & kelas Luxury Nusantara',
    rewardMoney: 100_000_000_000,
    rewardRep: 9,
    actionTarget: { kind: 'map_corridor', label: 'Upgrade Jalur Ganda (35)' },
    getMetricText: (s) => `${upgradedDoubleTrackCount(s)}/35 petak di-upgrade`,
    steps: [
      {
        id: 's1',
        label: 'Upgrade minimal 30 petak rel tunggal menjadi jalur ganda',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 30,
      },
      {
        id: 's2',
        label: 'Capai total 35 petak upgrade jalur ganda',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 35,
      },
    ],
  },
  {
    id: 'M87_FLEET_25_LUXURY8',
    chapter: 9,
    category: 'fleet',
    title: '25 Rangkaian & 8 Kereta Luxury',
    description: 'Miliki 25 rangkaian kereta aktif dengan minimal 8 Kereta Luxury / Suite (LX).',
    capitalPurpose: 'Modal mempercepat target 700 trip & reputasi 4,7 bintang',
    rewardMoney: 105_000_000_000,
    rewardRep: 9,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Capai 25 Armada' },
    getMetricText: (s) => `${trainCount(s)}/25 armada · ${carriageSpecCount(s, ['K1_LUXURY'])}/8 LX`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 25 rangkaian kereta',
        isDone: (s) => trainCount(s) >= 25,
      },
      {
        id: 's2',
        label: 'Operasikan minimal 8 Kereta Luxury / Suite (LX)',
        isDone: (s) => carriageSpecCount(s, ['K1_LUXURY']) >= 8,
      },
    ],
  },
  {
    id: 'M88_REP_47_OTP_90',
    chapter: 9,
    category: 'ops',
    title: 'Standar Emas: Reputasi 4,7 bintang & OTP 90%',
    description: 'Raih reputasi 4,7 bintang (94 poin) dengan ketepatan waktu jaringan minimal 90%.',
    capitalPurpose: 'Modal penyelesaian seluruh Kontrak PSO & ekspansi Chapter 10',
    rewardMoney: 110_000_000_000,
    rewardRep: 10,
    actionTarget: { kind: 'panel', panel: 'timetable', label: 'Evaluasi OTP 90%' },
    getMetricText: (s) => `Reputasi ${repStars(s)} dari 4,7 bintang · OTP ${Math.round(s.otpPercent)}%/90%`,
    steps: [
      {
        id: 's1',
        label: 'Pertahankan ketepatan waktu jaringan (OTP) minimal 90%',
        isDone: (s) => s.otpPercent >= 90,
      },
      {
        id: 's2',
        label: 'Capai reputasi layanan minimal 4,7 bintang (94 poin)',
        isDone: (s) => s.reputation >= 94,
      },
    ],
  },
  {
    id: 'M89_TRIPS_680_PSO5',
    chapter: 9,
    category: 'finance',
    title: '680 Perjalanan & 5 Kontrak PSO',
    description: 'Tuntaskan 680 perjalanan penumpang serta selesaikan minimal 5 Kontrak PSO.',
    capitalPurpose: 'Modal babak final Mahakarya Perkeretaapian Nusantara',
    rewardMoney: 115_000_000_000,
    rewardRep: 9,
    actionTarget: { kind: 'panel', panel: 'missions', missionTab: 'pso', label: 'Selesaikan 5 PSO' },
    getMetricText: (s) => `${s.totalTripsCompleted}/680 trip · ${completedPsoCount(s)}/5 PSO`,
    steps: [
      {
        id: 's1',
        label: 'Selesaikan minimal 680 perjalanan penumpang',
        isDone: (s) => s.totalTripsCompleted >= 680,
      },
      {
        id: 's2',
        label: 'Tuntaskan minimal 5 Kontrak Subsidi Pemerintah (PSO)',
        isDone: (s) => completedPsoCount(s) >= 5,
      },
    ],
  },
  {
    id: 'M90_CHAPTER9_HALF_TRILLION',
    chapter: 9,
    category: 'finance',
    title: 'Raksasa Rel: Pendapatan Rp 450 Miliar',
    description: 'Bukukan pendapatan kumulatif Rp 450 Miliar dan 400.000 penumpang terangkut.',
    capitalPurpose: 'Modal penuh menguasai 100% rel Pulau Jawa di Chapter 10 (Rp 125 M!)',
    rewardMoney: 125_000_000_000,
    rewardRep: 10,
    actionTarget: { kind: 'panel', panel: 'staff', label: 'Buka Keuangan' },
    getMetricText: (s) => `${fmtM(s.finance.lifetimeRevenue)}/Rp 450 M · ${s.finance.lifetimePassengers.toLocaleString('id-ID')} pnp`,
    steps: [
      {
        id: 's1',
        label: 'Angkut minimal 400.000 penumpang kumulatif',
        isDone: (s) => s.finance.lifetimePassengers >= 400_000,
      },
      {
        id: 's2',
        label: 'Capai pendapatan kumulatif minimal Rp 450 Miliar',
        isDone: (s) => s.finance.lifetimeRevenue >= 450_000_000_000,
      },
    ],
  },

  // =========================================================================
  // Chapter 10 (Misi 91–100): Mahakarya Perkeretaapian Nusantara
  // =========================================================================
  {
    id: 'M91_MERAK_TO_KETAPANG',
    chapter: 10,
    category: 'corridor',
    title: 'Poros Agung Merak ↔ Ketapang',
    description: 'Buka seluruh simpul utama dari ujung barat Merak (MER) hingga ujung timur Ketapang (BWI)!',
    capitalPurpose: 'Modal menuntaskan 85% jalur rel & armada ke-28',
    rewardMoney: 110_000_000_000,
    rewardRep: 10,
    actionTarget: { kind: 'map_corridor', label: 'Lengkapkan Merak ↔ BWI' },
    getMetricText: (s) =>
      `${['MER', 'GMR', 'BD', 'CN', 'SMT', 'YK', 'SLO', 'SGU', 'ML', 'BWI'].filter((id) => stOpen(s, id)).length}/10 simpul utama`,
    steps: [
      {
        id: 's1',
        label: 'Buka simpul barat & tengah (MER, GMR, BD, CN, SMT, YK, SLO)',
        isDone: (s) => allStOpen(s, ['MER', 'GMR', 'BD', 'CN', 'SMT', 'YK', 'SLO']),
      },
      {
        id: 's2',
        label: 'Buka simpul timur hingga ujung Jawa (SGU, SBI, ML, JR, BWI)',
        isDone: (s) => allStOpen(s, ['SGU', 'SBI', 'ML', 'JR', 'BWI']),
      },
    ],
  },
  {
    id: 'M92_FLEET_28',
    chapter: 10,
    category: 'fleet',
    title: '28 Rangkaian & 160 Kereta',
    description: 'Kembangkan armada hingga 28 rangkaian aktif dengan minimal 160 kereta.',
    capitalPurpose: 'Modal 18 relasi GAPEKA lintas seluruh Jawa',
    rewardMoney: 120_000_000_000,
    rewardRep: 9,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Capai 28 Armada' },
    getMetricText: (s) => `${trainCount(s)}/28 armada · ${totalCarriages(s)}/160 kereta`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 28 rangkaian kereta',
        isDone: (s) => trainCount(s) >= 28,
      },
      {
        id: 's2',
        label: 'Capai total minimal 160 kereta di seluruh rangkaian',
        isDone: (s) => totalCarriages(s) >= 160,
      },
    ],
  },
  {
    id: 'M93_TRACKS_85_PERCENT',
    chapter: 10,
    category: 'corridor',
    title: '85% Jalur Rel Pulau Jawa Aktif',
    description: 'Buka minimal 85% dari seluruh petak rel Pulau Jawa melalui peta.',
    capitalPurpose: 'Modal penyelesaian upgrade Jalur Ganda tahap puncak (50 petak)',
    rewardMoney: 130_000_000_000,
    rewardRep: 10,
    actionTarget: { kind: 'map_corridor', label: 'Buka Jalur hingga 85%' },
    getMetricText: (s) => `${unlockedSegCount(s)}/${Math.ceil(totalSegCount(s) * 0.85)} petak (${Math.round((unlockedSegCount(s) / totalSegCount(s)) * 100)}%)`,
    steps: [
      {
        id: 's1',
        label: 'Buka minimal 80% petak rel Pulau Jawa',
        isDone: (s) => unlockedSegCount(s) >= Math.ceil(totalSegCount(s) * 0.8),
      },
      {
        id: 's2',
        label: 'Capai minimal 85% petak rel Pulau Jawa terbuka',
        isDone: (s) => unlockedSegCount(s) >= Math.ceil(totalSegCount(s) * 0.85),
      },
    ],
  },
  {
    id: 'M94_EIGHTEEN_ROUTES',
    chapter: 10,
    category: 'schedule',
    title: '18 Relasi GAPEKA & 80 Keberangkatan',
    description: 'Operasikan 18 relasi berjadwal GAPEKA dengan minimal 80 keberangkatan setiap hari.',
    capitalPurpose: 'Modal armada 30+ rangkaian ekspres',
    rewardMoney: 135_000_000_000,
    rewardRep: 9,
    actionTarget: { kind: 'panel', panel: 'routes', routeTab: 'timetable', label: 'Kelola 18 GAPEKA' },
    getMetricText: (s) => `${configuredRouteCount(s)}/18 GAPEKA · ${dailyTripsScheduled(s)}/80 jadwal/hari`,
    steps: [
      {
        id: 's1',
        label: 'Simpan GAPEKA pada minimal 18 relasi aktif',
        isDone: (s) => configuredRouteCount(s) >= 18,
      },
      {
        id: 's2',
        label: 'Capai minimal 80 keberangkatan terjadwal per hari',
        isDone: (s) => dailyTripsScheduled(s) >= 80,
      },
    ],
  },
  {
    id: 'M95_DOUBLE_TRACK_50',
    chapter: 10,
    category: 'corridor',
    title: '50 Petak Jalur Ganda Nusantara',
    description: 'Upgrade minimal 50 petak jalur tunggal menjadi Jalur Ganda di seluruh jaringan.',
    capitalPurpose: 'Modal menuntaskan sisa koridor hingga 95–100%',
    rewardMoney: 145_000_000_000,
    rewardRep: 10,
    actionTarget: { kind: 'map_corridor', label: 'Upgrade Jalur Ganda (50)' },
    getMetricText: (s) => `${upgradedDoubleTrackCount(s)}/50 petak di-upgrade`,
    steps: [
      {
        id: 's1',
        label: 'Upgrade minimal 42 petak jalur tunggal menjadi jalur ganda',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 42,
      },
      {
        id: 's2',
        label: 'Capai total 50 petak upgrade jalur ganda',
        isDone: (s) => upgradedDoubleTrackCount(s) >= 50,
      },
    ],
  },
  {
    id: 'M96_FLEET_32_ALL_ASSIGNED',
    chapter: 10,
    category: 'fleet',
    title: 'Armada Raksasa 32 Rangkaian',
    description: 'Operasikan 32 rangkaian kereta dengan minimal 28 rangkaian aktif berdinas di lintas.',
    capitalPurpose: 'Modal pencapaian 1.000 perjalanan & Rp 1 Triliun',
    rewardMoney: 160_000_000_000,
    rewardRep: 10,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Capai 32 Armada' },
    getMetricText: (s) => `${trainCount(s)}/32 armada · ${assignedTrainCount(s)}/28 bertugas`,
    steps: [
      {
        id: 's1',
        label: 'Miliki minimal 32 rangkaian kereta',
        isDone: (s) => trainCount(s) >= 32,
      },
      {
        id: 's2',
        label: 'Tugaskan minimal 28 rangkaian aktif melayani relasi',
        isDone: (s) => assignedTrainCount(s) >= 28,
      },
    ],
  },
  {
    id: 'M97_PSO_MASTER_7',
    chapter: 10,
    category: 'finance',
    title: 'Bakti Negeri: 7 Kontrak PSO Tuntas',
    description: 'Selesaikan minimal 7 Kontrak Subsidi Pemerintah (PSO) dan siagakan 5 unit Penolong NR.',
    capitalPurpose: 'Modal membuka 100% stasiun Pulau Jawa',
    rewardMoney: 165_000_000_000,
    rewardRep: 10,
    actionTarget: { kind: 'panel', panel: 'missions', missionTab: 'pso', label: 'Cek Kontrak PSO' },
    getMetricText: (s) => `${completedPsoCount(s)}/7 PSO tuntas · ${rescueCount(s)}/5 unit NR`,
    steps: [
      {
        id: 's1',
        label: 'Selesaikan minimal 7 Kontrak PSO Pemerintah',
        isDone: (s) => completedPsoCount(s) >= 7,
      },
      {
        id: 's2',
        label: 'Miliki minimal 5 unit Kereta Penolong (NR) siaga',
        isDone: (s) => rescueCount(s) >= 5,
      },
    ],
  },
  {
    id: 'M98_FULL_JAVA_NETWORK',
    chapter: 10,
    category: 'corridor',
    title: 'Penyatuan Penuh Jaringan Rel Jawa (95%+)',
    description: 'Buka minimal 95% petak rel & 315+ stasiun di seluruh Pulau Jawa lewat peta!',
    capitalPurpose: 'Modal pencapaian rekor 1 Triliun & Bintang 5 Sempurna',
    rewardMoney: 190_000_000_000,
    rewardRep: 12,
    actionTarget: { kind: 'map_corridor', label: 'Tuntaskan Seluruh Peta Jawa' },
    getMetricText: (s) =>
      `${Math.round((unlockedSegCount(s) / totalSegCount(s)) * 100)}%/95% rel · ${unlockedStationCount(s)}/315 stasiun`,
    steps: [
      {
        id: 's1',
        label: 'Buka minimal 95% dari seluruh petak rel di Pulau Jawa',
        isDone: (s) => unlockedSegCount(s) >= Math.ceil(totalSegCount(s) * 0.95),
      },
      {
        id: 's2',
        label: 'Aktifkan minimal 315 stasiun di seluruh Pulau Jawa',
        isDone: (s) => unlockedStationCount(s) >= 315,
      },
    ],
  },
  {
    id: 'M99_TRILLION_CLUB',
    chapter: 10,
    category: 'finance',
    title: 'Klub Satu Triliun & 900 Perjalanan',
    description: 'Catatkan pendapatan kumulatif Rp 1 Triliun, 900 perjalanan, dan 800.000 penumpang!',
    capitalPurpose: 'Modal puncak menuju gelar Maharaja Rel Nusantara',
    rewardMoney: 210_000_000_000,
    rewardRep: 12,
    actionTarget: { kind: 'panel', panel: 'staff', label: 'Lihat Rekor Keuangan' },
    getMetricText: (s) => `${fmtM(s.finance.lifetimeRevenue)}/Rp 1,00 T · ${s.totalTripsCompleted}/900 trip`,
    steps: [
      {
        id: 's1',
        label: 'Selesaikan 900 perjalanan & angkut 800.000 penumpang',
        isDone: (s) => s.totalTripsCompleted >= 900 && s.finance.lifetimePassengers >= 800_000,
      },
      {
        id: 's2',
        label: 'Bukukan pendapatan kumulatif minimal Rp 1 Triliun',
        isDone: (s) => s.finance.lifetimeRevenue >= 1_000_000_000_000,
      },
    ],
  },
  {
    id: 'M100_MAHARAJA_NUSANTARA',
    chapter: 10,
    category: 'ops',
    title: 'Maharaja Rel Nusantara (Misi #100)',
    description: 'Puncak kejayaan: 35+ rangkaian, 20+ relasi GAPEKA, 1.000+ trip, reputasi 4,9 bintang ke atas, dan OTP ≥ 92%!',
    capitalPurpose: 'Penghargaan Tertinggi Perkeretaapian Nusantara (+Rp 10 M!)',
    rewardMoney: 250_000_000_000,
    rewardRep: 15,
    actionTarget: { kind: 'panel', panel: 'fleet', label: 'Sempurnakan Armada' },
    getMetricText: (s) =>
      `${trainCount(s)}/35 KA · ${configuredRouteCount(s)}/20 GAPEKA · ${s.totalTripsCompleted}/1000 trip · ${repStars(s)} bintang`,
    steps: [
      {
        id: 's1',
        label: 'Operasikan minimal 35 rangkaian & 20 relasi berjadwal GAPEKA',
        isDone: (s) => trainCount(s) >= 35 && configuredRouteCount(s) >= 20,
      },
      {
        id: 's2',
        label: 'Selesaikan minimal 1.000 perjalanan penumpang',
        isDone: (s) => s.totalTripsCompleted >= 1_000,
      },
      {
        id: 's3',
        label: 'Pertahankan reputasi ≥ 4,9 bintang (98 poin) & OTP ≥ 92%',
        isDone: (s) => s.reputation >= 98 && s.otpPercent >= 92,
      },
    ],
  },
];

export const CAREER_MILESTONES: MilestoneDefinition[] = buildMissions(RAW_MISSIONS);
