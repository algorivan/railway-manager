// Auto-verified ElevenLabs Indonesian Male Railway Announcer (eleven_v4) manifest
// Voice ID: w7c6kDuLchF6YxnSLMmv — 89 Java stations across 3 MP3 audio sprites

export type PaContextId = 'departure' | 'welcome' | 'arrival' | 'safety';
export type StationSpriteKey = 'stations_batch_1' | 'stations_batch_2' | 'stations_batch_3';
export type PaBufferKey = 'pa_departure' | 'pa_welcome' | 'pa_arrival' | 'pa_safety';

export interface PaSpliceSlot {
  /** Exact second in template where "stasiun" finishes */
  cutEndSec: number;
  /** Exact second in template where the next phrase begins */
  resumeStartSec: number;
  /** Tiny natural breath before the station name */
  preGapSec: number;
  /** Natural pause after the station name before resuming */
  postGapSec: number;
}

export interface PaTemplateConfig {
  id: PaContextId;
  bufferKey: PaBufferKey;
  slots: PaSpliceSlot[];
}

export interface StationVoiceClip {
  sprite: StationSpriteKey;
  startSec: number;
  endSec: number;
  spokenName: string;
}

export interface PaScheduledSegment {
  bufferKey: PaBufferKey | StationSpriteKey;
  startAtOffsetSec: number;
  offsetSec: number;
  durationSec: number;
}

export const PA_TEMPLATES: Record<PaContextId, PaTemplateConfig> = {
  departure: {
    id: 'departure',
    bufferKey: 'pa_departure',
    // "Tujuan akhir stasiun [STASIUN]. Kereta api Anda akan segera diberangkatkan..."
    slots: [{ cutEndSec: 5.34, resumeStartSec: 5.74, preGapSec: 0.04, postGapSec: 0.22 }],
  },
  welcome: {
    id: 'welcome',
    bufferKey: 'pa_welcome',
    slots: [],
  },
  arrival: {
    id: 'arrival',
    bufferKey: 'pa_arrival',
    // Slot 1: "...akan tiba di stasiun [STASIUN]." | Slot 2: "Bagi penumpang dengan tujuan stasiun [STASIUN], kami persilakan..."
    slots: [
      { cutEndSec: 6.34, resumeStartSec: 6.96, preGapSec: 0.04, postGapSec: 0.24 },
      { cutEndSec: 9.36, resumeStartSec: 9.77, preGapSec: 0.03, postGapSec: 0.15 },
    ],
  },
  safety: {
    id: 'safety',
    bufferKey: 'pa_safety',
    slots: [],
  },
};

export const STATION_VOICE_CLIPS: Record<string, StationVoiceClip> = {
  GMR: { sprite: 'stations_batch_1', startSec: 0.025, endSec: 1.235, spokenName: 'Jakarta Gambir' },
  JNG: { sprite: 'stations_batch_1', startSec: 1.575, endSec: 2.555, spokenName: 'Jatinegara' },
  BKS: { sprite: 'stations_batch_1', startSec: 2.905, endSec: 3.625, spokenName: 'Bekasi' },
  CKR: { sprite: 'stations_batch_1', startSec: 3.955, endSec: 4.695, spokenName: 'Cikarang' },
  KRW: { sprite: 'stations_batch_1', startSec: 4.955, endSec: 5.615, spokenName: 'Karawang' },
  CKP: { sprite: 'stations_batch_1', startSec: 5.935, endSec: 6.555, spokenName: 'Cikampek' },
  PWK: { sprite: 'stations_batch_1', startSec: 6.895, endSec: 7.765, spokenName: 'Purwakarta' },
  PDL: { sprite: 'stations_batch_1', startSec: 8.085, endSec: 8.905, spokenName: 'Padalarang' },
  CMI: { sprite: 'stations_batch_1', startSec: 9.155, endSec: 9.855, spokenName: 'Cimahi' },
  BD: { sprite: 'stations_batch_1', startSec: 10.115, endSec: 10.845, spokenName: 'Bandung' },
  CCL: { sprite: 'stations_batch_1', startSec: 11.085, endSec: 11.955, spokenName: 'Cicalengka' },
  GRT: { sprite: 'stations_batch_1', startSec: 12.195, endSec: 12.695, spokenName: 'Garut' },
  JAKK: { sprite: 'stations_batch_1', startSec: 13.005, endSec: 14.095, spokenName: 'Jakarta Kota' },
  PSE: { sprite: 'stations_batch_1', startSec: 14.375, endSec: 15.245, spokenName: 'Pasar Senen' },
  RK: { sprite: 'stations_batch_1', startSec: 15.485, endSec: 16.555, spokenName: 'Rangkasbitung' },
  MER: { sprite: 'stations_batch_1', startSec: 16.785, endSec: 17.225, spokenName: 'Merak' },
  KAC: { sprite: 'stations_batch_1', startSec: 17.515, endSec: 18.515, spokenName: 'Kiaracondong' },
  RCK: { sprite: 'stations_batch_1', startSec: 18.685, endSec: 19.535, spokenName: 'Rancaekek' },
  THB: { sprite: 'stations_batch_1', startSec: 19.775, endSec: 20.665, spokenName: 'Tanah Abang' },
  MRI: { sprite: 'stations_batch_1', startSec: 20.855, endSec: 21.705, spokenName: 'Manggarai' },
  SRP: { sprite: 'stations_batch_1', startSec: 21.945, endSec: 22.675, spokenName: 'Serpong' },
  SG: { sprite: 'stations_batch_1', startSec: 22.865, endSec: 23.565, spokenName: 'Serang' },
  CLG: { sprite: 'stations_batch_1', startSec: 23.765, endSec: 24.505, spokenName: 'Cilegon' },
  CPD: { sprite: 'stations_batch_1', startSec: 24.685, endSec: 25.535, spokenName: 'Cipeundeuy' },
  DP: { sprite: 'stations_batch_1', startSec: 25.715, endSec: 26.235, spokenName: 'Depok' },
  BOO: { sprite: 'stations_batch_1', startSec: 26.485, endSec: 27.185, spokenName: 'Bogor' },
  SI: { sprite: 'stations_batch_1', startSec: 27.395, endSec: 28.305, spokenName: 'Sukabumi' },
  KPB: { sprite: 'stations_batch_1', startSec: 28.475, endSec: 29.545, spokenName: 'Kampung Bandan' },
  TPK: { sprite: 'stations_batch_1', startSec: 29.695, endSec: 30.485, spokenName: 'Tanjung Priok' },
  DU: { sprite: 'stations_batch_1', startSec: 30.725, endSec: 31.325, spokenName: 'Duri' },
  BPR: { sprite: 'stations_batch_2', startSec: 0.015, endSec: 0.945, spokenName: 'Batuceper' },
  TNG: { sprite: 'stations_batch_2', startSec: 1.285, endSec: 1.905, spokenName: 'Tangerang' },
  BST: { sprite: 'stations_batch_2', startSec: 2.335, endSec: 3.835, spokenName: 'Bandara Soekarno-Hatta' },
  NMO: { sprite: 'stations_batch_2', startSec: 4.145, endSec: 4.785, spokenName: 'Nambo' },
  JTB: { sprite: 'stations_batch_2', startSec: 5.125, endSec: 6.065, spokenName: 'Jatibarang' },
  CN: { sprite: 'stations_batch_2', startSec: 6.365, endSec: 7.025, spokenName: 'Cirebon' },
  CNP: { sprite: 'stations_batch_2', startSec: 7.265, endSec: 8.545, spokenName: 'Cirebon Prujakan' },
  BB: { sprite: 'stations_batch_2', startSec: 8.795, endSec: 9.585, spokenName: 'Brebes' },
  TG: { sprite: 'stations_batch_2', startSec: 9.825, endSec: 10.395, spokenName: 'Tegal' },
  PML: { sprite: 'stations_batch_2', startSec: 10.665, endSec: 11.355, spokenName: 'Pemalang' },
  PK: { sprite: 'stations_batch_2', startSec: 11.605, endSec: 12.415, spokenName: 'Pekalongan' },
  WLR: { sprite: 'stations_batch_2', startSec: 12.625, endSec: 13.345, spokenName: 'Weleri' },
  SMC: { sprite: 'stations_batch_2', startSec: 13.555, endSec: 14.765, spokenName: 'Semarang Poncol' },
  SMT: { sprite: 'stations_batch_2', startSec: 14.905, endSec: 16.035, spokenName: 'Semarang Tawang' },
  TSM: { sprite: 'stations_batch_2', startSec: 16.295, endSec: 17.275, spokenName: 'Tasikmalaya' },
  BJR: { sprite: 'stations_batch_2', startSec: 17.475, endSec: 18.195, spokenName: 'Banjar' },
  SDR: { sprite: 'stations_batch_2', startSec: 18.365, endSec: 19.245, spokenName: 'Sidareja' },
  MA: { sprite: 'stations_batch_2', startSec: 19.465, endSec: 20.255, spokenName: 'Maos' },
  CLP: { sprite: 'stations_batch_2', startSec: 20.405, endSec: 20.995, spokenName: 'Cilacap' },
  PWT: { sprite: 'stations_batch_2', startSec: 21.315, endSec: 22.195, spokenName: 'Purwokerto' },
  KYA: { sprite: 'stations_batch_2', startSec: 22.405, endSec: 23.035, spokenName: 'Kroya' },
  GB: { sprite: 'stations_batch_2', startSec: 23.205, endSec: 23.945, spokenName: 'Gombong' },
  KM: { sprite: 'stations_batch_2', startSec: 24.155, endSec: 24.835, spokenName: 'Kebumen' },
  KTA: { sprite: 'stations_batch_2', startSec: 25.035, endSec: 25.955, spokenName: 'Kutoarjo' },
  WT: { sprite: 'stations_batch_2', startSec: 26.125, endSec: 26.945, spokenName: 'Wates' },
  YK: { sprite: 'stations_batch_2', startSec: 27.095, endSec: 28.055, spokenName: 'Yogyakarta' },
  LPN: { sprite: 'stations_batch_2', startSec: 28.255, endSec: 29.175, spokenName: 'Lempuyangan' },
  KT: { sprite: 'stations_batch_2', startSec: 29.355, endSec: 30.035, spokenName: 'Klaten' },
  PWS: { sprite: 'stations_batch_2', startSec: 30.165, endSec: 31.045, spokenName: 'Purwosari' },
  SLO: { sprite: 'stations_batch_2', startSec: 31.195, endSec: 32.325, spokenName: 'Solo Balapan' },
  SK: { sprite: 'stations_batch_3', startSec: 0.035, endSec: 1.215, spokenName: 'Solo Jebres' },
  SR: { sprite: 'stations_batch_3', startSec: 1.465, endSec: 2.125, spokenName: 'Sragen' },
  CU: { sprite: 'stations_batch_3', startSec: 2.535, endSec: 3.095, spokenName: 'Cepu' },
  BJ: { sprite: 'stations_batch_3', startSec: 3.425, endSec: 4.335, spokenName: 'Bojonegoro' },
  BBT: { sprite: 'stations_batch_3', startSec: 4.645, endSec: 5.075, spokenName: 'Babat' },
  LMG: { sprite: 'stations_batch_3', startSec: 5.455, endSec: 6.215, spokenName: 'Lamongan' },
  SBI: { sprite: 'stations_batch_3', startSec: 6.445, endSec: 7.955, spokenName: 'Surabaya Pasarturi' },
  SGU: { sprite: 'stations_batch_3', startSec: 8.205, endSec: 9.485, spokenName: 'Surabaya Gubeng' },
  WO: { sprite: 'stations_batch_3', startSec: 9.765, endSec: 10.675, spokenName: 'Wonokromo' },
  SDA: { sprite: 'stations_batch_3', startSec: 10.935, endSec: 11.865, spokenName: 'Sidoarjo' },
  MN: { sprite: 'stations_batch_3', startSec: 12.135, endSec: 12.835, spokenName: 'Madiun' },
  NJ: { sprite: 'stations_batch_3', startSec: 13.095, endSec: 13.695, spokenName: 'Nganjuk' },
  KTS: { sprite: 'stations_batch_3', startSec: 14.015, endSec: 14.925, spokenName: 'Kertosono' },
  JG: { sprite: 'stations_batch_3', startSec: 15.155, endSec: 15.855, spokenName: 'Jombang' },
  MR: { sprite: 'stations_batch_3', startSec: 16.085, endSec: 16.985, spokenName: 'Mojokerto' },
  KD: { sprite: 'stations_batch_3', startSec: 17.245, endSec: 17.945, spokenName: 'Kediri' },
  TA: { sprite: 'stations_batch_3', startSec: 18.175, endSec: 19.035, spokenName: 'Tulungagung' },
  BL: { sprite: 'stations_batch_3', startSec: 19.275, endSec: 19.935, spokenName: 'Blitar' },
  KPN: { sprite: 'stations_batch_3', startSec: 20.185, endSec: 21.015, spokenName: 'Kepanjen' },
  ML: { sprite: 'stations_batch_3', startSec: 21.195, endSec: 21.875, spokenName: 'Malang' },
  MLK: { sprite: 'stations_batch_3', startSec: 22.045, endSec: 23.195, spokenName: 'Malang Kotalama' },
  LW: { sprite: 'stations_batch_3', startSec: 23.455, endSec: 24.125, spokenName: 'Lawang' },
  BG: { sprite: 'stations_batch_3', startSec: 24.395, endSec: 25.005, spokenName: 'Bangil' },
  PS: { sprite: 'stations_batch_3', startSec: 25.215, endSec: 26.025, spokenName: 'Pasuruan' },
  PB: { sprite: 'stations_batch_3', startSec: 26.245, endSec: 27.165, spokenName: 'Probolinggo' },
  TGL: { sprite: 'stations_batch_3', startSec: 27.395, endSec: 28.075, spokenName: 'Tanggul' },
  JR: { sprite: 'stations_batch_3', startSec: 28.325, endSec: 28.955, spokenName: 'Jember' },
  BWK: { sprite: 'stations_batch_3', startSec: 29.205, endSec: 30.315, spokenName: 'Banyuwangi Kota' },
  BWI: { sprite: 'stations_batch_3', startSec: 30.575, endSec: 31.755, spokenName: 'Banyuwangi Ketapang' },
};

export function getStationVoiceClip(stationId?: string | null): StationVoiceClip | null {
  if (!stationId) return null;
  return STATION_VOICE_CLIPS[stationId] ?? null;
}

/**
 * Builds a sample-accurate Web Audio playback schedule for a PA announcement,
 * seamlessly splicing the station name voice clip into every "stasiun [PAUSE]" slot.
 */
export function buildPaPlaybackSchedule(
  context: PaContextId,
  templateDurationSec: number,
  stationClip: StationVoiceClip | null
): { segments: PaScheduledSegment[]; totalDurationSec: number } {
  const tpl = PA_TEMPLATES[context];
  if (templateDurationSec <= 0) return { segments: [], totalDurationSec: 0 };

  if (tpl.slots.length === 0 || !stationClip) {
    return {
      segments: [
        {
          bufferKey: tpl.bufferKey,
          startAtOffsetSec: 0,
          offsetSec: 0,
          durationSec: templateDurationSec,
        },
      ],
      totalDurationSec: templateDurationSec,
    };
  }

  const clipDur = Math.max(0.1, stationClip.endSec - stationClip.startSec);
  const segments: PaScheduledSegment[] = [];
  let timelineSec = 0;
  let cursorSec = 0;

  for (const slot of tpl.slots) {
    const partEnd = Math.min(templateDurationSec, slot.cutEndSec);
    if (partEnd > cursorSec) {
      const dur = partEnd - cursorSec;
      segments.push({
        bufferKey: tpl.bufferKey,
        startAtOffsetSec: timelineSec,
        offsetSec: cursorSec,
        durationSec: dur,
      });
      timelineSec += dur;
    }

    timelineSec += slot.preGapSec;
    segments.push({
      bufferKey: stationClip.sprite,
      startAtOffsetSec: timelineSec,
      offsetSec: stationClip.startSec,
      durationSec: clipDur,
    });
    timelineSec += clipDur + slot.postGapSec;
    cursorSec = Math.min(templateDurationSec, slot.resumeStartSec);
  }

  if (cursorSec < templateDurationSec) {
    const tailDur = templateDurationSec - cursorSec;
    segments.push({
      bufferKey: tpl.bufferKey,
      startAtOffsetSec: timelineSec,
      offsetSec: cursorSec,
      durationSec: tailDur,
    });
    timelineSec += tailDur;
  }

  return { segments, totalDurationSec: Number(timelineSec.toFixed(3)) };
}
