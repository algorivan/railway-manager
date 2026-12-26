// Auto-verified ElevenLabs Indonesian Male Railway Announcer (eleven_v4) manifest
// Batches 1-3: Voice ID w7c6kDuLchF6YxnSLMmv (89 stations)
// Batches 4-13: Voice ID gQQvBatMocMgEreeSqHb (Baron - Calm & Mature, 278 stations)
// Total: 367/367 Java stations across 13 MP3 audio sprites

export type PaContextId = 'departure' | 'welcome' | 'arrival' | 'safety';
export type StationSpriteKey =
  | 'stations_batch_1'
  | 'stations_batch_2'
  | 'stations_batch_3'
  | 'stations_batch_4'
  | 'stations_batch_5'
  | 'stations_batch_6'
  | 'stations_batch_7'
  | 'stations_batch_8'
  | 'stations_batch_9'
  | 'stations_batch_10'
  | 'stations_batch_11'
  | 'stations_batch_12'
  | 'stations_batch_13';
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
  PLR: { sprite: 'stations_batch_4', startSec: 0.050, endSec: 0.500, spokenName: 'Plered' },
  DMK: { sprite: 'stations_batch_4', startSec: 1.635, endSec: 2.115, spokenName: 'Demak' },
  BMA: { sprite: 'stations_batch_4', startSec: 2.925, endSec: 3.730, spokenName: 'Bumiayu' },
  GD: { sprite: 'stations_batch_4', startSec: 4.340, endSec: 5.055, spokenName: 'Gundih' },
  KBR: { sprite: 'stations_batch_4', startSec: 5.645, endSec: 6.430, spokenName: 'Kalibaru' },
  RGP: { sprite: 'stations_batch_4', startSec: 7.045, endSec: 8.040, spokenName: 'Rogojampi' },
  CB: { sprite: 'stations_batch_4', startSec: 8.500, endSec: 9.215, spokenName: 'Cibatu' },
  CI: { sprite: 'stations_batch_4', startSec: 9.770, endSec: 10.640, spokenName: 'Ciamis' },
  HGL: { sprite: 'stations_batch_4', startSec: 11.055, endSec: 12.070, spokenName: 'Haurgeulis' },
  NBO: { sprite: 'stations_batch_4', startSec: 12.505, endSec: 13.220, spokenName: 'Ngrombo' },
  PPK: { sprite: 'stations_batch_4', startSec: 13.715, endSec: 14.215, spokenName: 'Prupuk' },
  PA: { sprite: 'stations_batch_4', startSec: 14.740, endSec: 15.360, spokenName: 'Ngawi' },
  KK: { sprite: 'stations_batch_4', startSec: 15.810, endSec: 16.490, spokenName: 'Klakah' },
  KLT: { sprite: 'stations_batch_4', startSec: 16.830, endSec: 17.395, spokenName: 'Kalisat' },
  PRP: { sprite: 'stations_batch_4', startSec: 17.875, endSec: 18.770, spokenName: 'Parung Panjang' },
  TGS: { sprite: 'stations_batch_4', startSec: 19.220, endSec: 20.035, spokenName: 'Tigaraksa' },
  MJ: { sprite: 'stations_batch_4', startSec: 20.510, endSec: 21.125, spokenName: 'Maja' },
  CTN: { sprite: 'stations_batch_4', startSec: 21.485, endSec: 22.120, spokenName: 'Catang' },
  KRC: { sprite: 'stations_batch_4', startSec: 22.470, endSec: 23.175, spokenName: 'Krenceng' },
  CUK: { sprite: 'stations_batch_4', startSec: 23.490, endSec: 24.150, spokenName: 'Cakung' },
  TB: { sprite: 'stations_batch_4', startSec: 24.535, endSec: 25.190, spokenName: 'Tambun' },
  CIT: { sprite: 'stations_batch_4', startSec: 25.480, endSec: 26.220, spokenName: 'Cibitung' },
  LMB: { sprite: 'stations_batch_4', startSec: 26.550, endSec: 27.410, spokenName: 'Lemahabang' },
  KDH: { sprite: 'stations_batch_4', startSec: 27.750, endSec: 28.550, spokenName: 'Kedunggedeh' },
  KLI: { sprite: 'stations_batch_4', startSec: 28.860, endSec: 29.445, spokenName: 'Klari' },
  KOS: { sprite: 'stations_batch_4', startSec: 29.770, endSec: 30.500, spokenName: 'Kosambi' },
  DWN: { sprite: 'stations_batch_4', startSec: 30.870, endSec: 31.570, spokenName: 'Dawuan' },
  CBR: { sprite: 'stations_batch_4', startSec: 31.790, endSec: 32.540, spokenName: 'Cibungur' },
  CA: { sprite: 'stations_batch_5', startSec: 0.005, endSec: 0.850, spokenName: 'Ciganea' },
  SUT: { sprite: 'stations_batch_5', startSec: 1.620, endSec: 2.565, spokenName: 'Sukatani' },
  RH: { sprite: 'stations_batch_5', startSec: 3.265, endSec: 4.025, spokenName: 'Rendeh' },
  SKT: { sprite: 'stations_batch_5', startSec: 4.585, endSec: 5.495, spokenName: 'Sasaksaat' },
  CLE: { sprite: 'stations_batch_5', startSec: 6.085, endSec: 6.805, spokenName: 'Cilame' },
  GK: { sprite: 'stations_batch_5', startSec: 7.285, endSec: 8.290, spokenName: 'Gadobangkong' },
  CMD: { sprite: 'stations_batch_5', startSec: 8.800, endSec: 9.535, spokenName: 'Cimindi' },
  GDB: { sprite: 'stations_batch_5', startSec: 10.035, endSec: 10.925, spokenName: 'Gedebage' },
  CMK: { sprite: 'stations_batch_5', startSec: 11.295, endSec: 12.140, spokenName: 'Cimekar' },
  HRP: { sprite: 'stations_batch_5', startSec: 12.455, endSec: 13.485, spokenName: 'Haurpugur' },
  NG: { sprite: 'stations_batch_5', startSec: 13.855, endSec: 14.395, spokenName: 'Nagreg' },
  LL: { sprite: 'stations_batch_5', startSec: 14.920, endSec: 15.685, spokenName: 'Leles' },
  KRP: { sprite: 'stations_batch_5', startSec: 16.025, endSec: 17.330, spokenName: 'Karangsari Priangan' },
  WNR: { sprite: 'stations_batch_5', startSec: 17.715, endSec: 18.585, spokenName: 'Warungbandrek' },
  BM: { sprite: 'stations_batch_5', startSec: 19.065, endSec: 20.075, spokenName: 'Bumiwaluya' },
  CAW: { sprite: 'stations_batch_5', startSec: 20.430, endSec: 21.165, spokenName: 'Ciawi' },
  RHJ: { sprite: 'stations_batch_5', startSec: 21.485, endSec: 22.490, spokenName: 'Rajapolah' },
  AW: { sprite: 'stations_batch_5', startSec: 22.770, endSec: 23.615, spokenName: 'Awipari' },
  MNJ: { sprite: 'stations_batch_5', startSec: 23.975, endSec: 24.960, spokenName: 'Manonjaya' },
  BJG: { sprite: 'stations_batch_5', startSec: 25.270, endSec: 25.950, spokenName: 'Bojong' },
  LN: { sprite: 'stations_batch_5', startSec: 26.305, endSec: 26.900, spokenName: 'Langen' },
  TJS: { sprite: 'stations_batch_5', startSec: 27.245, endSec: 28.280, spokenName: 'Tanjungrasa' },
  PAB: { sprite: 'stations_batch_5', startSec: 28.540, endSec: 29.380, spokenName: 'Pabuaran' },
  PGB: { sprite: 'stations_batch_5', startSec: 29.715, endSec: 30.680, spokenName: 'Pegadenbaru' },
  CRA: { sprite: 'stations_batch_5', startSec: 31.020, endSec: 32.030, spokenName: 'Cipunegara' },
  CLH: { sprite: 'stations_batch_5', startSec: 32.315, endSec: 33.060, spokenName: 'Cilegeh' },
  TIS: { sprite: 'stations_batch_5', startSec: 33.360, endSec: 34.075, spokenName: 'Terisi' },
  TLS: { sprite: 'stations_batch_5', startSec: 34.400, endSec: 35.305, spokenName: 'Telagasari' },
  KTM: { sprite: 'stations_batch_6', startSec: 0.010, endSec: 1.210, spokenName: 'Kertasemaya' },
  AWN: { sprite: 'stations_batch_6', startSec: 2.130, endSec: 3.335, spokenName: 'Arjawinangun' },
  BDW: { sprite: 'stations_batch_6', startSec: 3.905, endSec: 4.960, spokenName: 'Bangoduwa' },
  WDW: { sprite: 'stations_batch_6', startSec: 5.450, endSec: 6.395, spokenName: 'Waruduwur' },
  BBK: { sprite: 'stations_batch_6', startSec: 6.850, endSec: 7.755, spokenName: 'Babakan' },
  LOS: { sprite: 'stations_batch_6', startSec: 8.185, endSec: 8.950, spokenName: 'Losari' },
  TGN: { sprite: 'stations_batch_6', startSec: 9.410, endSec: 10.145, spokenName: 'Tanjung' },
  BKA: { sprite: 'stations_batch_6', startSec: 10.545, endSec: 11.535, spokenName: 'Bulakamba' },
  LR: { sprite: 'stations_batch_6', startSec: 11.940, endSec: 13.085, spokenName: 'Larangan Tegal' },
  SD: { sprite: 'stations_batch_6', startSec: 13.475, endSec: 14.420, spokenName: 'Suradadi' },
  PTA: { sprite: 'stations_batch_6', startSec: 14.800, endSec: 15.710, spokenName: 'Petarukan' },
  CO: { sprite: 'stations_batch_6', startSec: 16.060, endSec: 16.700, spokenName: 'Comal' },
  SRI: { sprite: 'stations_batch_6', startSec: 17.060, endSec: 17.855, spokenName: 'Sragi' },
  BTG: { sprite: 'stations_batch_6', startSec: 18.205, endSec: 18.855, spokenName: 'Batang' },
  UJN: { sprite: 'stations_batch_6', startSec: 19.240, endSec: 20.285, spokenName: 'Ujungnegoro' },
  KRM: { sprite: 'stations_batch_6', startSec: 20.620, endSec: 21.360, spokenName: 'Kuripan' },
  PLB: { sprite: 'stations_batch_6', startSec: 21.750, endSec: 22.540, spokenName: 'Plabuan' },
  KRN: { sprite: 'stations_batch_6', startSec: 22.885, endSec: 23.660, spokenName: 'Krengseng' },
  KBD: { sprite: 'stations_batch_6', startSec: 23.985, endSec: 24.860, spokenName: 'Kalibodri' },
  KLN: { sprite: 'stations_batch_6', startSec: 25.245, endSec: 26.110, spokenName: 'Kaliwungu' },
  MKG: { sprite: 'stations_batch_6', startSec: 26.440, endSec: 27.170, spokenName: 'Mangkang' },
  ATA: { sprite: 'stations_batch_6', startSec: 27.565, endSec: 28.440, spokenName: 'Alastua' },
  BBG: { sprite: 'stations_batch_6', startSec: 28.795, endSec: 29.525, spokenName: 'Brumbung' },
  GUB: { sprite: 'stations_batch_6', startSec: 29.895, endSec: 30.580, spokenName: 'Gubug' },
  KGT: { sprite: 'stations_batch_6', startSec: 30.890, endSec: 31.815, spokenName: 'Karangjati' },
  SBO: { sprite: 'stations_batch_6', startSec: 32.160, endSec: 32.935, spokenName: 'Sedadi' },
  JBN: { sprite: 'stations_batch_6', startSec: 33.290, endSec: 33.980, spokenName: 'Jambon' },
  KDN: { sprite: 'stations_batch_6', startSec: 34.340, endSec: 35.140, spokenName: 'Kradenan' },
  DPL: { sprite: 'stations_batch_7', startSec: 0.000, endSec: 0.825, spokenName: 'Doplang' },
  RBG: { sprite: 'stations_batch_7', startSec: 1.745, endSec: 2.825, spokenName: 'Randublatung' },
  WDU: { sprite: 'stations_batch_7', startSec: 3.425, endSec: 4.185, spokenName: 'Wadu' },
  TGG: { sprite: 'stations_batch_7', startSec: 4.785, endSec: 5.638, spokenName: 'Tanggung' },
  KEJ: { sprite: 'stations_batch_7', startSec: 6.065, endSec: 7.065, spokenName: 'Kedungjati' },
  TW: { sprite: 'stations_batch_7', startSec: 7.585, endSec: 8.265, spokenName: 'Telawa' },
  SMB: { sprite: 'stations_batch_7', startSec: 8.865, endSec: 9.865, spokenName: 'Sumberlawang' },
  KDO: { sprite: 'stations_batch_7', startSec: 10.305, endSec: 11.145, spokenName: 'Kalioso' },
  LWG: { sprite: 'stations_batch_7', startSec: 11.745, endSec: 12.345, spokenName: 'Luwung' },
  SDU: { sprite: 'stations_batch_7', startSec: 12.865, endSec: 13.865, spokenName: 'Sindanglaut' },
  CLD: { sprite: 'stations_batch_7', startSec: 14.289, endSec: 14.985, spokenName: 'Ciledug' },
  KGG: { sprite: 'stations_batch_7', startSec: 15.409, endSec: 16.345, spokenName: 'Ketanggungan' },
  SGG: { sprite: 'stations_batch_7', startSec: 16.785, endSec: 17.545, spokenName: 'Songgom' },
  LGK: { sprite: 'stations_batch_7', startSec: 17.969, endSec: 18.825, spokenName: 'Linggapura' },
  KRT: { sprite: 'stations_batch_7', startSec: 19.249, endSec: 19.865, spokenName: 'Kretek' },
  PTG: { sprite: 'stations_batch_7', startSec: 20.273, endSec: 21.065, spokenName: 'Patuguran' },
  KRR: { sprite: 'stations_batch_7', startSec: 21.425, endSec: 22.905, spokenName: 'Karangsari Banyumas' },
  KGD: { sprite: 'stations_batch_7', startSec: 23.393, endSec: 24.265, spokenName: 'Karanggandul' },
  MLW: { sprite: 'stations_batch_7', startSec: 24.817, endSec: 25.385, spokenName: 'Meluwung' },
  CP: { sprite: 'stations_batch_7', startSec: 25.809, endSec: 26.505, spokenName: 'Cipari' },
  GDM: { sprite: 'stations_batch_7', startSec: 26.929, endSec: 28.065, spokenName: 'Gandrungmangu' },
  KWG: { sprite: 'stations_batch_7', startSec: 28.289, endSec: 29.345, spokenName: 'Kawunganten' },
  JRL: { sprite: 'stations_batch_7', startSec: 29.633, endSec: 30.545, spokenName: 'Jeruklegi' },
  NTG: { sprite: 'stations_batch_7', startSec: 30.961, endSec: 31.385, spokenName: 'Notog' },
  KBS: { sprite: 'stations_batch_7', startSec: 31.825, endSec: 32.625, spokenName: 'Kebasen' },
  RDN: { sprite: 'stations_batch_7', startSec: 33.041, endSec: 33.625, spokenName: 'Randegan' },
  KMN: { sprite: 'stations_batch_7', startSec: 34.012, endSec: 34.825, spokenName: 'Kemranjen' },
  SPH: { sprite: 'stations_batch_7', startSec: 35.009, endSec: 35.945, spokenName: 'Sumpiuh' },
  TBK: { sprite: 'stations_batch_8', startSec: 0.030, endSec: 0.480, spokenName: 'Tambak' },
  IJ: { sprite: 'stations_batch_8', startSec: 1.630, endSec: 2.155, spokenName: 'Ijo' },
  KA: { sprite: 'stations_batch_8', startSec: 3.115, endSec: 4.340, spokenName: 'Karanganyar Kebumen' },
  SRW: { sprite: 'stations_batch_8', startSec: 4.850, endSec: 5.525, spokenName: 'Sruweng' },
  KWN: { sprite: 'stations_batch_8', startSec: 6.150, endSec: 7.080, spokenName: 'Kutowinangun' },
  PBG: { sprite: 'stations_batch_8', startSec: 7.625, endSec: 8.240, spokenName: 'Prembun' },
  BTO: { sprite: 'stations_batch_8', startSec: 8.720, endSec: 9.370, spokenName: 'Butuh' },
  JN: { sprite: 'stations_batch_8', startSec: 9.785, endSec: 10.345, spokenName: 'Jenar' },
  WJ: { sprite: 'stations_batch_8', startSec: 10.815, endSec: 11.435, spokenName: 'Wojo' },
  STL: { sprite: 'stations_batch_8', startSec: 11.810, endSec: 12.570, spokenName: 'Sentolo' },
  RWL: { sprite: 'stations_batch_8', startSec: 12.970, endSec: 13.620, spokenName: 'Rewulu' },
  PTN: { sprite: 'stations_batch_8', startSec: 14.020, endSec: 14.700, spokenName: 'Patukan' },
  MGW: { sprite: 'stations_batch_8', startSec: 15.105, endSec: 15.805, spokenName: 'Maguwo' },
  BBN: { sprite: 'stations_batch_8', startSec: 16.200, endSec: 16.975, spokenName: 'Brambanan' },
  SWT: { sprite: 'stations_batch_8', startSec: 17.245, endSec: 17.820, spokenName: 'Srowot' },
  CE: { sprite: 'stations_batch_8', startSec: 18.295, endSec: 18.805, spokenName: 'Ceper' },
  DL: { sprite: 'stations_batch_8', startSec: 19.145, endSec: 19.850, spokenName: 'Delanggu' },
  GW: { sprite: 'stations_batch_8', startSec: 20.225, endSec: 20.710, spokenName: 'Gawok' },
  PL: { sprite: 'stations_batch_8', startSec: 21.180, endSec: 21.735, spokenName: 'Palur' },
  KMR: { sprite: 'stations_batch_8', startSec: 22.020, endSec: 22.625, spokenName: 'Kemiri' },
  MSR: { sprite: 'stations_batch_8', startSec: 22.960, endSec: 23.660, spokenName: 'Masaran' },
  KDB: { sprite: 'stations_batch_8', startSec: 23.990, endSec: 24.955, spokenName: 'Kedungbanteng' },
  WK: { sprite: 'stations_batch_8', startSec: 25.285, endSec: 26.110, spokenName: 'Walikukun' },
  KDU: { sprite: 'stations_batch_8', startSec: 26.430, endSec: 27.370, spokenName: 'Kedunggalar' },
  GG: { sprite: 'stations_batch_8', startSec: 27.655, endSec: 28.175, spokenName: 'Geneng' },
  BGT: { sprite: 'stations_batch_8', startSec: 28.515, endSec: 29.230, spokenName: 'Magetan' },
  BBD: { sprite: 'stations_batch_8', startSec: 29.580, endSec: 30.305, spokenName: 'Babadan' },
  CRB: { sprite: 'stations_batch_8', startSec: 30.540, endSec: 31.235, spokenName: 'Caruban' },
  SRD: { sprite: 'stations_batch_9', startSec: 0.000, endSec: 0.830, spokenName: 'Saradan' },
  BGR: { sprite: 'stations_batch_9', startSec: 1.910, endSec: 2.620, spokenName: 'Bagor' },
  SKM: { sprite: 'stations_batch_9', startSec: 3.465, endSec: 4.390, spokenName: 'Sukomoro' },
  BRN: { sprite: 'stations_batch_9', startSec: 5.025, endSec: 5.705, spokenName: 'Baron' },
  SMG: { sprite: 'stations_batch_9', startSec: 6.340, endSec: 7.060, spokenName: 'Sembung' },
  PTR: { sprite: 'stations_batch_9', startSec: 7.695, endSec: 8.485, spokenName: 'Peterongan' },
  SUM: { sprite: 'stations_batch_9', startSec: 9.010, endSec: 9.970, spokenName: 'Sumobito' },
  CRM: { sprite: 'stations_batch_9', startSec: 10.515, endSec: 11.555, spokenName: 'Curahmalang' },
  PWA: { sprite: 'stations_batch_9', startSec: 12.035, endSec: 13.025, spokenName: 'Purwoasri' },
  PPR: { sprite: 'stations_batch_9', startSec: 13.550, endSec: 14.255, spokenName: 'Papar' },
  MNG: { sprite: 'stations_batch_9', startSec: 14.735, endSec: 15.505, spokenName: 'Minggiran' },
  NDL: { sprite: 'stations_batch_9', startSec: 16.070, endSec: 17.010, spokenName: 'Ngadiluwih' },
  KRS: { sprite: 'stations_batch_9', startSec: 17.450, endSec: 18.120, spokenName: 'Kras' },
  NJG: { sprite: 'stations_batch_9', startSec: 18.535, endSec: 19.250, spokenName: 'Ngujang' },
  SBL: { sprite: 'stations_batch_9', startSec: 19.710, endSec: 20.785, spokenName: 'Sumbergempol' },
  NT: { sprite: 'stations_batch_9', startSec: 21.245, endSec: 21.725, spokenName: 'Ngunut' },
  RJ: { sprite: 'stations_batch_9', startSec: 22.205, endSec: 23.185, spokenName: 'Rejotangan' },
  GRM: { sprite: 'stations_batch_9', startSec: 23.645, endSec: 24.295, spokenName: 'Garum' },
  TLN: { sprite: 'stations_batch_9', startSec: 24.725, endSec: 25.330, spokenName: 'Talun' },
  WG: { sprite: 'stations_batch_9', startSec: 25.790, endSec: 26.430, spokenName: 'Wlingi' },
  KSB: { sprite: 'stations_batch_9', startSec: 26.800, endSec: 27.565, spokenName: 'Kesamben' },
  PGJ: { sprite: 'stations_batch_9', startSec: 27.995, endSec: 28.865, spokenName: 'Pohgajih' },
  SBP: { sprite: 'stations_batch_9', startSec: 29.210, endSec: 30.170, spokenName: 'Sumberpucung' },
  NBK: { sprite: 'stations_batch_9', startSec: 30.620, endSec: 31.250, spokenName: 'Ngebruk' },
  PSJ: { sprite: 'stations_batch_9', startSec: 31.655, endSec: 32.600, spokenName: 'Pakisaji' },
  TBO: { sprite: 'stations_batch_9', startSec: 32.980, endSec: 33.615, spokenName: 'Tobo' },
  KTT: { sprite: 'stations_batch_9', startSec: 33.890, endSec: 34.795, spokenName: 'Kalitidu' },
  KPS: { sprite: 'stations_batch_9', startSec: 35.025, endSec: 35.760, spokenName: 'Kapas' },
  SRO: { sprite: 'stations_batch_10', startSec: 0.010, endSec: 0.995, spokenName: 'Sumberrejo' },
  BWO: { sprite: 'stations_batch_10', startSec: 2.235, endSec: 2.985, spokenName: 'Bowerno' },
  PCG: { sprite: 'stations_batch_10', startSec: 4.000, endSec: 4.695, spokenName: 'Pucuk' },
  DD: { sprite: 'stations_batch_10', startSec: 5.345, endSec: 5.790, spokenName: 'Duduk' },
  CME: { sprite: 'stations_batch_10', startSec: 6.670, endSec: 7.280, spokenName: 'Cerme' },
  BNW: { sprite: 'stations_batch_10', startSec: 7.940, endSec: 8.615, spokenName: 'Benowo' },
  KDA: { sprite: 'stations_batch_10', startSec: 9.270, endSec: 10.135, spokenName: 'Kandangan' },
  TRK: { sprite: 'stations_batch_10', startSec: 10.655, endSec: 11.260, spokenName: 'Tarik' },
  KRI: { sprite: 'stations_batch_10', startSec: 11.760, endSec: 12.360, spokenName: 'Krian' },
  BH: { sprite: 'stations_batch_10', startSec: 12.915, endSec: 13.690, spokenName: 'Boharan' },
  SPJ: { sprite: 'stations_batch_10', startSec: 14.150, endSec: 15.020, spokenName: 'Sepanjang' },
  WR: { sprite: 'stations_batch_10', startSec: 15.555, endSec: 16.105, spokenName: 'Waru' },
  GDG: { sprite: 'stations_batch_10', startSec: 16.620, endSec: 17.375, spokenName: 'Gedangan' },
  TGA: { sprite: 'stations_batch_10', startSec: 17.785, endSec: 18.695, spokenName: 'Tanggulangin' },
  PR: { sprite: 'stations_batch_10', startSec: 19.185, endSec: 19.760, spokenName: 'Porong' },
  SKJ: { sprite: 'stations_batch_10', startSec: 20.150, endSec: 21.050, spokenName: 'Sukorejo' },
  SN: { sprite: 'stations_batch_10', startSec: 21.500, endSec: 22.150, spokenName: 'Sengon' },
  SGS: { sprite: 'stations_batch_10', startSec: 22.555, endSec: 23.490, spokenName: 'Singosari' },
  BMG: { sprite: 'stations_batch_10', startSec: 23.880, endSec: 24.535, spokenName: 'Blimbing' },
  GI: { sprite: 'stations_batch_10', startSec: 24.910, endSec: 25.585, spokenName: 'Grati' },
  BYS: { sprite: 'stations_batch_10', startSec: 25.960, endSec: 26.675, spokenName: 'Bayeman' },
  LEC: { sprite: 'stations_batch_10', startSec: 27.015, endSec: 27.730, spokenName: 'Leces' },
  MLG: { sprite: 'stations_batch_10', startSec: 27.965, endSec: 28.750, spokenName: 'Malasan' },
  RN: { sprite: 'stations_batch_10', startSec: 28.990, endSec: 29.915, spokenName: 'Ranuyoso' },
  JTR: { sprite: 'stations_batch_10', startSec: 30.250, endSec: 31.145, spokenName: 'Jatiroto' },
  BGS: { sprite: 'stations_batch_10', startSec: 31.415, endSec: 32.405, spokenName: 'Bangsalsari' },
  RBP: { sprite: 'stations_batch_10', startSec: 32.660, endSec: 33.680, spokenName: 'Rambipuji' },
  AJ: { sprite: 'stations_batch_10', startSec: 33.895, endSec: 34.705, spokenName: 'Arjasa' },
  KOT: { sprite: 'stations_batch_11', startSec: 0.035, endSec: 0.690, spokenName: 'Kotok' },
  LD: { sprite: 'stations_batch_11', startSec: 1.340, endSec: 2.375, spokenName: 'Ledokombo' },
  SMR: { sprite: 'stations_batch_11', startSec: 2.930, endSec: 3.880, spokenName: 'Sempolan' },
  GRH: { sprite: 'stations_batch_11', startSec: 4.350, endSec: 5.220, spokenName: 'Garahan' },
  MRW: { sprite: 'stations_batch_11', startSec: 5.650, endSec: 6.390, spokenName: 'Mrawan' },
  GLM: { sprite: 'stations_batch_11', startSec: 6.825, endSec: 7.660, spokenName: 'Glenmore' },
  SWD: { sprite: 'stations_batch_11', startSec: 8.095, endSec: 9.155, spokenName: 'Sumberwadung' },
  KSL: { sprite: 'stations_batch_11', startSec: 9.580, endSec: 10.520, spokenName: 'Kalisetail' },
  TGR: { sprite: 'stations_batch_11', startSec: 10.885, endSec: 11.770, spokenName: 'Temuguruh' },
  SGL: { sprite: 'stations_batch_11', startSec: 12.090, endSec: 13.060, spokenName: 'Singojuruh' },
  AG: { sprite: 'stations_batch_11', startSec: 13.445, endSec: 14.365, spokenName: 'Argopuro' },
  KH: { sprite: 'stations_batch_11', startSec: 14.710, endSec: 15.610, spokenName: 'Kasugihan' },
  KKD: { sprite: 'stations_batch_11', startSec: 15.990, endSec: 16.965, spokenName: 'Karangkandri' },
  GM: { sprite: 'stations_batch_11', startSec: 17.305, endSec: 18.100, spokenName: 'Gumilir' },
  MGB: { sprite: 'stations_batch_11', startSec: 18.395, endSec: 19.380, spokenName: 'Mangga Besar' },
  JUA: { sprite: 'stations_batch_11', startSec: 19.670, endSec: 20.465, spokenName: 'Juanda' },
  GDD: { sprite: 'stations_batch_11', startSec: 20.815, endSec: 21.780, spokenName: 'Gondangdia' },
  CKI: { sprite: 'stations_batch_11', startSec: 22.075, endSec: 22.820, spokenName: 'Cikini' },
  TEB: { sprite: 'stations_batch_11', startSec: 23.145, endSec: 23.580, spokenName: 'Tebet' },
  CW: { sprite: 'stations_batch_11', startSec: 23.885, endSec: 24.550, spokenName: 'Cawang' },
  DRN: { sprite: 'stations_batch_11', startSec: 24.920, endSec: 26.115, spokenName: 'Duren Kalibata' },
  PSM: { sprite: 'stations_batch_11', startSec: 26.440, endSec: 27.335, spokenName: 'Pasar Minggu' },
  TNT: { sprite: 'stations_batch_11', startSec: 27.675, endSec: 28.490, spokenName: 'Tanjung Barat' },
  LNA: { sprite: 'stations_batch_11', startSec: 28.845, endSec: 29.890, spokenName: 'Lenteng Agung' },
  UI: { sprite: 'stations_batch_11', startSec: 30.180, endSec: 31.820, spokenName: 'Universitas Indonesia' },
  DPB: { sprite: 'stations_batch_11', startSec: 32.120, endSec: 33.090, spokenName: 'Depok Baru' },
  CTA: { sprite: 'stations_batch_11', startSec: 33.380, endSec: 34.155, spokenName: 'Citayam' },
  BJD: { sprite: 'stations_batch_11', startSec: 34.430, endSec: 35.350, spokenName: 'Bojong Gede' },
  CLT: { sprite: 'stations_batch_12', startSec: 0.000, endSec: 0.665, spokenName: 'Cilebut' },
  BOP: { sprite: 'stations_batch_12', startSec: 1.633, endSec: 2.985, spokenName: 'Bogor Paledang' },
  BTT: { sprite: 'stations_batch_12', startSec: 3.553, endSec: 4.505, spokenName: 'Batutulis' },
  MSG: { sprite: 'stations_batch_12', startSec: 5.057, endSec: 5.865, spokenName: 'Maseng' },
  CGB: { sprite: 'stations_batch_12', startSec: 6.449, endSec: 7.305, spokenName: 'Cigombong' },
  CCR: { sprite: 'stations_batch_12', startSec: 7.809, endSec: 8.585, spokenName: 'Cicurug' },
  PRK: { sprite: 'stations_batch_12', startSec: 9.073, endSec: 10.025, spokenName: 'Parungkuda' },
  CBD: { sprite: 'stations_batch_12', startSec: 10.289, endSec: 11.065, spokenName: 'Cibadak' },
  KE: { sprite: 'stations_batch_12', startSec: 11.553, endSec: 12.505, spokenName: 'Karangtengah' },
  CSA: { sprite: 'stations_batch_12', startSec: 12.769, endSec: 13.545, spokenName: 'Cisaat' },
  AC: { sprite: 'stations_batch_12', startSec: 14.081, endSec: 14.585, spokenName: 'Ancol' },
  RJW: { sprite: 'stations_batch_12', startSec: 15.009, endSec: 15.985, spokenName: 'Rajawali' },
  KMO: { sprite: 'stations_batch_12', startSec: 16.209, endSec: 17.185, spokenName: 'Kemayoran' },
  SUD: { sprite: 'stations_batch_12', startSec: 17.409, endSec: 18.185, spokenName: 'Sudirman' },
  PSG: { sprite: 'stations_batch_12', startSec: 18.657, endSec: 19.265, spokenName: 'Pesing' },
  RW: { sprite: 'stations_batch_12', startSec: 19.505, endSec: 20.625, spokenName: 'Rawa Buaya' },
  KDS: { sprite: 'stations_batch_12', startSec: 20.913, endSec: 21.705, spokenName: 'Kalideres' },
  PI: { sprite: 'stations_batch_12', startSec: 22.177, endSec: 22.825, spokenName: 'Poris' },
  PLM: { sprite: 'stations_batch_12', startSec: 23.137, endSec: 23.865, spokenName: 'Palmerah' },
  KBY: { sprite: 'stations_batch_12', startSec: 24.049, endSec: 24.985, spokenName: 'Kebayoran' },
  PDJ: { sprite: 'stations_batch_12', startSec: 25.169, endSec: 26.225, spokenName: 'Pondok Ranji' },
  SDM: { sprite: 'stations_batch_12', startSec: 26.449, endSec: 27.385, spokenName: 'Sudimara' },
  KLD: { sprite: 'stations_batch_12', startSec: 27.569, endSec: 28.345, spokenName: 'Klender' },
  KRJ: { sprite: 'stations_batch_12', startSec: 28.529, endSec: 29.305, spokenName: 'Kranji' },
  MTR: { sprite: 'stations_batch_12', startSec: 29.617, endSec: 30.385, spokenName: 'Matraman' },
  BKD: { sprite: 'stations_batch_12', startSec: 30.737, endSec: 32.465, spokenName: 'Depo KRL Bukit Duri' },
  BUA: { sprite: 'stations_batch_12', startSec: 32.689, endSec: 33.465, spokenName: 'Buaran' },
  KLDB: { sprite: 'stations_batch_12', startSec: 33.649, endSec: 34.665, spokenName: 'Klender Baru' },
  BKST: { sprite: 'stations_batch_13', startSec: 0.005, endSec: 1.060, spokenName: 'Bekasi Timur' },
  MTM: { sprite: 'stations_batch_13', startSec: 2.030, endSec: 3.585, spokenName: 'Metland Telagamurni' },
  GST: { sprite: 'stations_batch_13', startSec: 4.320, endSec: 5.350, spokenName: 'Gang Sentiong' },
  KMT: { sprite: 'stations_batch_13', startSec: 5.935, endSec: 6.430, spokenName: 'Kramat' },
  POK: { sprite: 'stations_batch_13', startSec: 7.120, endSec: 8.135, spokenName: 'Pondok Jati' },
  JAY: { sprite: 'stations_batch_13', startSec: 8.665, endSec: 9.630, spokenName: 'Jayakarta' },
  SW: { sprite: 'stations_batch_13', startSec: 10.145, endSec: 11.155, spokenName: 'Sawah Besar' },
  PSMB: { sprite: 'stations_batch_13', startSec: 11.710, endSec: 12.825, spokenName: 'Pasar Minggu Baru' },
  UP: { sprite: 'stations_batch_13', startSec: 13.425, endSec: 15.120, spokenName: 'Universitas Pancasila' },
  POC: { sprite: 'stations_batch_13', startSec: 15.565, endSec: 16.500, spokenName: 'Pondok Cina' },
  AK: { sprite: 'stations_batch_13', startSec: 16.990, endSec: 17.535, spokenName: 'Angke' },
  KAT: { sprite: 'stations_batch_13', startSec: 18.075, endSec: 18.520, spokenName: 'Karet' },
  JMU: { sprite: 'stations_batch_13', startSec: 19.075, endSec: 20.050, spokenName: 'Jurangmangu' },
  RU: { sprite: 'stations_batch_13', startSec: 20.450, endSec: 21.475, spokenName: 'Rawa Buntu' },
  CSK: { sprite: 'stations_batch_13', startSec: 21.865, endSec: 22.470, spokenName: 'Cisauk' },
  CC: { sprite: 'stations_batch_13', startSec: 22.970, endSec: 23.740, spokenName: 'Cicayur' },
  CJT: { sprite: 'stations_batch_13', startSec: 24.170, endSec: 24.790, spokenName: 'Cilejit' },
  DAR: { sprite: 'stations_batch_13', startSec: 25.195, endSec: 25.780, spokenName: 'Daru' },
  TEJ: { sprite: 'stations_batch_13', startSec: 26.205, endSec: 26.800, spokenName: 'Tenjo' },
  CKY: { sprite: 'stations_batch_13', startSec: 27.220, endSec: 27.955, spokenName: 'Cikoya' },
  CTR: { sprite: 'stations_batch_13', startSec: 28.275, endSec: 29.160, spokenName: 'Citeras' },
  GRG: { sprite: 'stations_batch_13', startSec: 29.360, endSec: 30.105, spokenName: 'Grogol' },
  TKO: { sprite: 'stations_batch_13', startSec: 30.455, endSec: 31.360, spokenName: 'Taman Kota' },
  BOI: { sprite: 'stations_batch_13', startSec: 31.705, endSec: 32.730, spokenName: 'Bojong Indah' },
  TTI: { sprite: 'stations_batch_13', startSec: 33.095, endSec: 34.000, spokenName: 'Tanah Tinggi' },
  CBN: { sprite: 'stations_batch_13', startSec: 34.270, endSec: 35.030, spokenName: 'Cibinong' },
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
