import { JABODETABEK_RING_SEGMENT_IDS } from './researchTree';
import type { CompanyProfile, GameState, StartingHub, TrackSegment } from './types';

export type HomeStationId = 'GMR' | 'BD' | 'CN' | 'YK' | 'SMT' | 'MN' | 'SGU' | 'ML' | 'JR';

export type HomeStationDifficulty = 'mudah' | 'sedang' | 'menantang';

export interface HomeStationDef {
  id: HomeStationId;
  /** Nama pendek untuk peta dan kartu, misalnya "Surabaya" untuk Surabaya Gubeng */
  shortName: string;
  difficulty: HomeStationDifficulty;
  /** Satu kalimat yang membedakan kota ini dari delapan pilihan lain */
  pitch: string;
  /** Kota tujuan paket koridor perdana; yang pertama disarankan untuk pemain baru */
  destinationIds: readonly string[];
  /** Tempat bengkel awal bila stasiunnya sendiri tidak punya depo */
  workshopStationId?: string;
}

export const HOME_STATION_DIFFICULTY_LABEL: Record<HomeStationDifficulty, string> = {
  mudah: 'Mudah',
  sedang: 'Sedang',
  menantang: 'Menantang',
};

/**
 * Sembilan stasiun awal, urut dari barat ke timur.
 * Dasar pilihan tujuan dan label kesulitan ada di docs/onboarding-chapter-1.md bagian 5.
 */
export const HOME_STATIONS: readonly HomeStationDef[] = [
  {
    id: 'GMR',
    shortName: 'Gambir',
    difficulty: 'sedang',
    pitch: 'Penumpang terbanyak dari sembilan kota, tetapi koridornya mahal.',
    destinationIds: ['CN', 'BD'],
    workshopStationId: 'JNG',
  },
  {
    id: 'BD',
    shortName: 'Bandung',
    difficulty: 'menantang',
    pitch: 'Penumpang banyak, tetapi jalur pegunungannya lambat.',
    destinationIds: ['TSM', 'GMR', 'CN'],
  },
  {
    id: 'CN',
    shortName: 'Cirebon',
    difficulty: 'mudah',
    pitch: 'Persimpangan jalur utara dan selatan, dengan pasar di tiga arah.',
    destinationIds: ['PWT', 'GMR', 'SMT'],
  },
  {
    id: 'YK',
    shortName: 'Yogyakarta',
    difficulty: 'mudah',
    pitch: 'Penumpang banyak dan jalurnya cepat dilalui.',
    destinationIds: ['PWT', 'MN', 'SMT'],
  },
  {
    id: 'SMT',
    shortName: 'Semarang',
    difficulty: 'mudah',
    pitch: 'Jalur cepat di pesisir utara. Koridor ke Solo pendek dan murah.',
    destinationIds: ['SLO', 'CN', 'SBI'],
  },
  {
    id: 'MN',
    shortName: 'Madiun',
    difficulty: 'sedang',
    pitch: 'Kota menengah di antara dua pasar besar, Surabaya dan Yogyakarta.',
    destinationIds: ['SGU', 'SLO', 'YK'],
  },
  {
    id: 'SGU',
    shortName: 'Surabaya',
    difficulty: 'sedang',
    pitch: 'Pasar terbesar di timur. Koridor ke Malang pendek dan murah.',
    destinationIds: ['ML', 'MN', 'JR'],
  },
  {
    id: 'ML',
    shortName: 'Malang',
    difficulty: 'sedang',
    pitch: 'Dekat Surabaya, tetapi jalurnya menanjak.',
    destinationIds: ['SGU', 'KD', 'JR'],
  },
  {
    id: 'JR',
    shortName: 'Jember',
    difficulty: 'menantang',
    pitch: 'Penumpangnya sedikit dan letaknya jauh dari kota besar.',
    destinationIds: ['BWI', 'ML', 'SGU'],
  },
];

const HOME_STATION_BY_ID: ReadonlyMap<string, HomeStationDef> = new Map(
  HOME_STATIONS.map((def) => [def.id, def])
);

export function getHomeStationDef(id: string | undefined | null): HomeStationDef | null {
  return (id && HOME_STATION_BY_ID.get(id)) || null;
}

/**
 * Game baru mulai dari satu stasiun. Simpanan lama tidak punya `homeStationId`
 * dan tetap memakai konsesi barat atau timur yang sudah terbuka.
 */
export function getHomeStation(state: { company: CompanyProfile }): HomeStationDef | null {
  return getHomeStationDef(state.company.homeStationId);
}

/** Stasiun acuan perusahaan, untuk kamera awal, isian bawaan, dan teks */
export function getHomeStationId(state: { company: CompanyProfile }): string {
  return getHomeStation(state)?.id ?? (state.company.startingHub === 'west' ? 'GMR' : 'SGU');
}

/** Sisi Jawa yang masih dipakai beberapa sistem lama untuk memilih isian bawaan */
export function getHubForHomeStation(id: HomeStationId): StartingHub {
  return id === 'GMR' || id === 'BD' || id === 'CN' ? 'west' : 'east';
}

export const HOME_WORKSHOP_ID = 'BENGKEL_AWAL';

export interface HomeWorkshop {
  id: typeof HOME_WORKSHOP_ID;
  name: string;
  stationId: string;
}

/**
 * Bengkel gratis di stasiun awal: merakit, parkir, dan mengisi solar.
 * Overhaul (PA) tetap membutuhkan Balai Yasa.
 */
export function getHomeWorkshop(state: Pick<GameState, 'company' | 'stations'>): HomeWorkshop | null {
  const home = getHomeStation(state);
  if (!home) return null;
  const stationId = home.workshopStationId ?? home.id;
  return {
    id: HOME_WORKSHOP_ID,
    name: `Bengkel ${state.stations[stationId]?.name ?? home.shortName}`,
    stationId,
  };
}

/** Rangkaian ekonomi yang bisa langsung dibeli tanpa riset */
export const STARTER_CONSIST: readonly string[] = ['K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'K3_STD', 'P_POWER'];

// ── Paket koridor perdana ────────────────────────────────────────────────

/** Batas harga paket perdana. Koridor berikutnya memakai harga asli. */
export const STARTER_PACKAGE_MAX_RP_PER_KM = 60_000_000;

export interface NetworkPath {
  stationIds: string[];
  segmentIds: string[];
  distanceKm: number;
}

/**
 * Jalur terpendek di seluruh rel aktif, termasuk yang belum dibeli.
 * Lingkar komuter Jabodetabek dilewati karena dibuka lewat riset.
 */
export function findStarterCorridorPath(
  segments: Record<string, TrackSegment>,
  fromId: string,
  toId: string
): NetworkPath | null {
  const adj = new Map<string, TrackSegment[]>();
  for (const seg of Object.values(segments)) {
    if (seg.isInactive || JABODETABEK_RING_SEGMENT_IDS.has(seg.id)) continue;
    for (const id of [seg.fromId, seg.toId]) {
      const list = adj.get(id);
      if (list) list.push(seg);
      else adj.set(id, [seg]);
    }
  }

  const dist = new Map<string, number>([[fromId, 0]]);
  const prev = new Map<string, { stationId: string; seg: TrackSegment }>();
  const settled = new Set<string>();
  for (;;) {
    let cur: string | null = null;
    let best = Infinity;
    for (const [id, d] of dist) {
      if (!settled.has(id) && d < best) {
        best = d;
        cur = id;
      }
    }
    if (cur === null) return null;
    if (cur === toId) break;
    settled.add(cur);
    for (const seg of adj.get(cur) ?? []) {
      const next = seg.fromId === cur ? seg.toId : seg.fromId;
      const nd = best + seg.distanceKm;
      if (nd < (dist.get(next) ?? Infinity)) {
        dist.set(next, nd);
        prev.set(next, { stationId: cur, seg });
      }
    }
  }

  const stationIds = [toId];
  const segmentIds: string[] = [];
  let distanceKm = 0;
  for (let walk = toId; walk !== fromId; ) {
    const step = prev.get(walk);
    if (!step) return null;
    segmentIds.push(step.seg.id);
    distanceKm += step.seg.distanceKm;
    walk = step.stationId;
    stationIds.push(walk);
  }
  return {
    stationIds: stationIds.reverse(),
    segmentIds: segmentIds.reverse(),
    distanceKm: Math.round(distanceKm * 10) / 10,
  };
}
