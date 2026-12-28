/**
 * The loading journey: each stop is a real step of opening a game, so the train only
 * reaches a stop once that work is finished.
 */
export type LaunchKind = 'load' | 'new';
export type LaunchStageId = 'save' | 'network' | 'offline' | 'timetable' | 'map';

export interface LaunchState {
  kind: LaunchKind;
  /** Company being opened */
  title: string;
  stage: LaunchStageId;
  /** Only the offline simulation reports how far along it is */
  percent: number | null;
  /** True when the title screen is still underneath */
  fromMenu: boolean;
  /** The loading screen has fully faded in */
  covered: boolean;
  /** Game state is in place, only the map still has to draw its first frame */
  done: boolean;
}

interface JourneyStage {
  id: LaunchStageId;
  stop: string;
  label: string;
}

const STAGES: Record<LaunchKind, readonly JourneyStage[]> = {
  load: [
    { id: 'save', stop: 'Simpanan', label: 'Membuka simpanan' },
    { id: 'network', stop: 'Jaringan', label: 'Memeriksa jaringan dan armada' },
    { id: 'offline', stop: 'Simulasi', label: 'Menjalankan dinas selama Anda pergi' },
    { id: 'timetable', stop: 'GAPEKA', label: 'Menyelaraskan jadwal' },
    { id: 'map', stop: 'Peta', label: 'Menggambar peta' },
  ],
  new: [
    { id: 'network', stop: 'Jaringan', label: 'Membangun jaringan rel Jawa' },
    { id: 'save', stop: 'Simpanan', label: 'Menyimpan perusahaan baru' },
    { id: 'map', stop: 'Peta', label: 'Menggambar peta' },
  ],
};

export const JOURNEY_TIPS: readonly string[] = [
  'Kereta langsung otomatis memilih sepur lurus agar tidak melambat di wesel.',
  'Buka Balai Yasa baru untuk menambah tempat overhaul dan perakitan.',
  'KRL memakai depo khusus, misalnya Depok, Manggarai, Bukit Duri, dan Bogor.',
  'Di Track Editor Anda bisa menggambar percabangan, mengatur batas kecepatan, dan memasang sinyal.',
  'Sisakan jeda balik minimal 20 menit agar lokomotif tetap prima.',
];

export interface JourneyView {
  label: string;
  /** 0..1 along the line */
  progress: number;
  stops: Array<{ id: LaunchStageId; name: string; at: number; done: boolean }>;
}

export function firstStage(kind: LaunchKind): LaunchStageId {
  return STAGES[kind][0].id;
}

export function getJourneyView(launch: Pick<LaunchState, 'kind' | 'stage' | 'percent'>): JourneyView {
  const stages = STAGES[launch.kind];
  const current = Math.max(0, stages.findIndex((s) => s.id === launch.stage));
  const within = Math.min(100, Math.max(0, launch.percent ?? 0)) / 100;
  return {
    label: stages[current].label,
    progress: (current + within) / stages.length,
    stops: stages.map((s, i) => ({
      id: s.id,
      name: s.stop,
      at: (i + 1) / stages.length,
      done: i < current,
    })),
  };
}
