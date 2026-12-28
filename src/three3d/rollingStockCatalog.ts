/**
 * Katalog Metadata 25 Varian Rolling Stock Non-KRL Indonesia (Vol. 02)
 * Digunakan oleh Previewer Three.js (`RollingStockPreviewModal`) dan integrasi Pohon Riset R&D.
 */

export type NonKrlCatalogGroupId =
  | 'penumpang_lama'
  | 'penumpang_newgen'
  | 'kereta_layanan'
  | 'penolong_maintenance'
  | 'lokomotif';

export interface NonKrlCatalogGroupDef {
  id: NonKrlCatalogGroupId;
  label: string;
  shortLabel: string;
}

export const NON_KRL_CATALOG_GROUPS: NonKrlCatalogGroupDef[] = [
  { id: 'penumpang_lama', label: '1. Penumpang Lama (K1 & K3)', shortLabel: 'Penumpang Lama' },
  { id: 'penumpang_newgen', label: '2. Penumpang New Generation (V1 & V2)', shortLabel: 'New Generation' },
  { id: 'kereta_layanan', label: '3. Kereta Layanan (M1 · MP3 · P)', shortLabel: 'Kereta Layanan' },
  { id: 'penolong_maintenance', label: '4. Penolong & Maintenance (NR · KRD · MTT · PBR)', shortLabel: 'Penolong & Rel' },
  { id: 'lokomotif', label: '5. Lokomotif Pendamping (CC & BB)', shortLabel: 'Lokomotif' },
];

export interface NonKrlVariantMeta {
  id: string;
  slug: string;
  plateNo: number;
  group: NonKrlCatalogGroupId;
  kind: 'loco' | 'coach' | 'special';
  code: string;
  displayName: string;
  workingLabel?: string;
  referenceUnitCode: string;
  era: string;
  liveryDesc: string;
  /** Canonical playable CARRIAGE_CATALOG/LOCO_CATALOG ID when a historical plate shares a unified tier */
  canonicalSpecId?: string;
  modelPath: string;
  rdNodeId: string;
  dimensionsM: { length: number; width: number; height: number; bogiePivot: number };
  sourcedDimensionsNote: string;
  estimatedParts: string[];
}

export const NON_KRL_25_CATALOG: NonKrlVariantMeta[] = [
  // 1. Penumpang Lama (7)
  {
    id: 'K1_GEN2',
    slug: 'k1-gen-2',
    plateNo: 1,
    group: 'penumpang_lama',
    kind: 'coach',
    code: 'K1 · Kaca Pesawat',
    displayName: 'K1 Eksekutif Kaca Pesawat (Argo Jati 2010)',
    referenceUnitCode: 'K1 0 10 01',
    era: '2010–2018 · Mild Steel',
    liveryDesc: 'Putih gading mild steel, pintu biru, pita gelombang oranye-abu, 14 jendela kecil oval-vertikal individual.',
    modelPath: 'models/rolling_stock/K1_GEN2.glb',
    rdNodeId: 'rd_airplane_window_k1',
    dimensionsM: { length: 20.0, width: 2.94, height: 3.9, bogiePivot: 6.85 },
    sourcedDimensionsNote: 'Bodi 20,00 m · Total 20,92 m · Lebar 2,99 m · Sepur 1,067 m (PT INKA)',
    estimatedParts: ['Kotak baterai & reservoir rem bawah lantai', 'Detail interior lorong belakang'],
  },
  {
    id: 'K1_GEN1',
    slug: 'k1-gen-1',
    plateNo: 2,
    group: 'penumpang_lama',
    kind: 'coach',
    code: 'K1 · Kaca Lebar',
    displayName: 'K1 Eksekutif Kaca Lebar (Era Argo Klasik)',
    referenceUnitCode: 'K1 0 98 04',
    era: '1995–2016 · Mild Steel',
    liveryDesc: 'Putih gading mild steel, pintu biru, pita gelombang oranye-abu, 6 jendela panoramik lebar bertirai krem.',
    modelPath: 'models/rolling_stock/K1_GEN1.glb',
    rdNodeId: 'rd_exec_gen1',
    dimensionsM: { length: 20.0, width: 2.94, height: 3.9, bogiePivot: 6.85 },
    sourcedDimensionsNote: 'Bodi 20,00 m · Total 20,92 m · Lebar 2,99 m · Sepur 1,067 m (PT INKA)',
    estimatedParts: ['Susunan tangki udara bawah lantai', 'Plafon kabin'],
  },
  {
    id: 'K3_STD',
    slug: 'k3-106',
    plateNo: 3,
    group: 'penumpang_lama',
    kind: 'coach',
    code: 'K3 · Ekonomi 106',
    displayName: 'K3 Ekonomi 106 (Unit Percontohan)',
    referenceUnitCode: 'K3 0 09 19',
    era: '2009–2023 · Mild Steel',
    liveryDesc: 'Putih gading mild steel, pintu oranye, pita lurus oranye + garis abu, 12 jendela kotak terpisah berpalang, kursi tegak biru 3-2.',
    modelPath: 'models/rolling_stock/K3_STD.glb',
    rdNodeId: 'rd_base_ops',
    dimensionsM: { length: 20.0, width: 2.94, height: 3.88, bogiePivot: 6.85 },
    sourcedDimensionsNote: 'Bodi 20,00 m · Total 20,92 m · Lebar 2,99 m · Sepur 1,067 m (PT INKA)',
    estimatedParts: ['Detail lorong & rangka kursi 3-2', 'Pipa bawah lantai'],
  },
  {
    id: 'K1_NEWIMG',
    slug: 'k1-new-image-2016',
    plateNo: 4,
    group: 'penumpang_lama',
    kind: 'coach',
    code: 'K1 · New Image 2016',
    displayName: 'K1 Eksekutif New Image 2016',
    referenceUnitCode: 'K1 0 16 05',
    era: '2016–2022 · Mild Steel New Image',
    liveryDesc: 'Putih mild steel halus, pintu biru, pita kaca gelap menerus 10 bidang, pita gelombang oranye-abu.',
    canonicalSpecId: 'K1_GEN2',
    modelPath: 'models/rolling_stock/K1_NEWIMG.glb',
    rdNodeId: 'rd_airplane_window_k1',
    dimensionsM: { length: 20.0, width: 2.96, height: 3.92, bogiePivot: 6.85 },
    sourcedDimensionsNote: 'Bodi 20,00 m · Total 20,92 m · Lebar 2,99 m · Sepur 1,067 m (PT INKA)',
    estimatedParts: ['Susunan modul baterai & inverter bawah lantai'],
  },
  {
    id: 'K3_PREM17',
    slug: 'k3-premium-2017',
    plateNo: 5,
    group: 'penumpang_lama',
    kind: 'coach',
    code: 'K3 · Premium 2017',
    displayName: 'K3 Ekonomi Premium 2017 (Mild Steel)',
    referenceUnitCode: 'K3 0 17 08',
    era: '2017–2021 · Mild Steel Krem-Marun',
    liveryDesc: 'Krem atas, marun bawah dengan pita emas-krem, pintu oranye, pita kaca gelap 11 bidang + kursi marun.',
    canonicalSpecId: 'K3_PREM',
    modelPath: 'models/rolling_stock/K3_PREM17.glb',
    rdNodeId: 'rd_stainless_k3',
    dimensionsM: { length: 20.0, width: 2.96, height: 3.92, bogiePivot: 6.85 },
    sourcedDimensionsNote: 'Bodi 20,00 m · Total 20,92 m · Lebar 2,99 m · Sepur 1,067 m (PT INKA)',
    estimatedParts: ['Detail pipa rem & tangki bawah lantai'],
  },
  {
    id: 'K1_SS18',
    slug: 'k1-stainless-2018',
    plateNo: 6,
    group: 'penumpang_lama',
    kind: 'coach',
    code: 'K1 · Stainless 2018',
    displayName: 'K1 Eksekutif Stainless 2018',
    referenceUnitCode: 'K1 0 18 12',
    era: '2018–2024 · Brushed Stainless',
    liveryDesc: 'Bodi & atap stainless steel bergelombang, pintu biru, pita kaca gelap 10 bidang, pita gelombang oranye-abu.',
    canonicalSpecId: 'K1_GEN2',
    modelPath: 'models/rolling_stock/K1_SS18.glb',
    rdNodeId: 'rd_airplane_window_k1',
    dimensionsM: { length: 20.0, width: 2.96, height: 3.92, bogiePivot: 6.85 },
    sourcedDimensionsNote: 'Bodi 20,00 m · Total 20,92 m · Lebar 2,99 m · Sepur 1,067 m (PT INKA)',
    estimatedParts: ['Saluran pipa atap & modul bawah lantai'],
  },
  {
    id: 'K3_PREM',
    slug: 'k3-80',
    plateNo: 7,
    group: 'penumpang_lama',
    kind: 'coach',
    code: 'K3 · Stainless 2018',
    displayName: 'K3 Ekonomi Premium Stainless 2018 (80 Seat)',
    referenceUnitCode: 'K3 0 18 14',
    era: '2018–2024 · Brushed Stainless',
    liveryDesc: 'Stainless bergelombang, pintu oranye, pita kaca gelap 11 bidang, swoosh marun-emas pada ujung bawah.',
    modelPath: 'models/rolling_stock/K3_PREM.glb',
    rdNodeId: 'rd_stainless_k3',
    dimensionsM: { length: 20.0, width: 2.96, height: 3.92, bogiePivot: 6.85 },
    sourcedDimensionsNote: 'Bodi 20,00 m · Total 20,92 m · Lebar 2,99 m · Sepur 1,067 m (PT INKA)',
    estimatedParts: ['Modul inverter & baterai bawah lantai'],
  },

  // 2. Penumpang New Generation (3)
  {
    id: 'K3_NG_V1',
    slug: 'k3-newgen-v1',
    plateNo: 8,
    group: 'penumpang_newgen',
    kind: 'coach',
    code: 'K3 · New Gen V1',
    displayName: 'K3 Ekonomi New Generation (Versi 1 · Modifikasi BY)',
    workingLabel: 'Versi 1 — Modifikasi Balai Yasa Manggarai',
    referenceUnitCode: 'K3 0 23 02',
    era: '2023+ · Mild Steel Modifikasi',
    liveryDesc: 'Putih mild steel, 10 jendela individual persegi-membulat, pintu oranye + tangga kuning, kursi captain-seat abu-oranye.',
    canonicalSpecId: 'K3_NEWGEN',
    modelPath: 'models/rolling_stock/K3_NG_V1.glb',
    rdNodeId: 'rd_k3_newgen',
    dimensionsM: { length: 20.0, width: 2.96, height: 3.92, bogiePivot: 6.85 },
    sourcedDimensionsNote: 'Bodi 20,00 m · Lebar 2,99 m · Sepur 1,067 m (Modifikasi BY Manggarai)',
    estimatedParts: ['Detail inverter & tangki udara bawah lantai'],
  },
  {
    id: 'K1_EXEC',
    slug: 'k1-gen-3',
    plateNo: 9,
    group: 'penumpang_newgen',
    kind: 'coach',
    code: 'K1 · SS New Generation',
    displayName: 'K1 Eksekutif SS New Generation (Versi 2 · INKA SSNG)',
    workingLabel: 'Versi 2 — INKA SSNG',
    referenceUnitCode: 'K1 0 24 01',
    era: '2023–2025 · INKA SSNG',
    liveryDesc: 'Satin stainless bergelombang, pintu geser stainless flush, pita kaca panoramik gelap, fairing HVAC atap rendah.',
    modelPath: 'models/rolling_stock/K1_EXEC.glb',
    rdNodeId: 'rd_k1_newgen',
    dimensionsM: { length: 20.0, width: 2.98, height: 3.96, bogiePivot: 6.9 },
    sourcedDimensionsNote: 'Bodi 20,00 m · Total 20,92 m · Lebar 2,99 m · Sepur 1,067 m (PT INKA SSNG)',
    estimatedParts: ['Saluran udara atap & susunan baterai bawah lantai'],
  },
  {
    id: 'K3_NEWGEN',
    slug: 'k3-ng-72',
    plateNo: 10,
    group: 'penumpang_newgen',
    kind: 'coach',
    code: 'K3 · SS New Generation',
    displayName: 'K3 Ekonomi SS New Generation (Versi 2 · INKA SSNG)',
    workingLabel: 'Versi 2 — INKA SSNG',
    referenceUnitCode: 'K3 0 24 08',
    era: '2024–2025 · INKA SSNG',
    liveryDesc: 'Satin stainless bergelombang, pintu geser elektrik oranye terang, garis bawah oranye-grafit, kursi captain-seat abu-oranye.',
    modelPath: 'models/rolling_stock/K3_NEWGEN.glb',
    rdNodeId: 'rd_k3_newgen',
    dimensionsM: { length: 20.0, width: 2.98, height: 3.96, bogiePivot: 6.9 },
    sourcedDimensionsNote: 'Bodi 20,00 m · Total 20,92 m · Lebar 2,99 m · Sepur 1,067 m (PT INKA SSNG)',
    estimatedParts: ['Modul inverter & tangki air bawah lantai'],
  },

  // 3. Kereta Layanan (5)
  {
    id: 'M1_DINING',
    slug: 'm1',
    plateNo: 17,
    group: 'kereta_layanan',
    kind: 'coach',
    code: 'M1 · Restorasi',
    displayName: 'M1 Kereta Makan / Restorasi (Mild Steel)',
    referenceUnitCode: 'M1 0 08 02',
    era: '2008–2022 · Mild Steel',
    liveryDesc: 'Asimetris: 4 jendela kafe panoramik berlampu meja hangat + zona dapur, pintu abu, 2 pod HVAC ujung + cerobong dapur.',
    modelPath: 'models/rolling_stock/M1_DINING.glb',
    rdNodeId: 'rd_dining_m1',
    dimensionsM: { length: 20.0, width: 2.94, height: 3.92, bogiePivot: 6.85 },
    sourcedDimensionsNote: 'Bodi 20,00 m · Lebar 2,99 m · Sepur 1,067 m (PT INKA)',
    estimatedParts: ['Tata letak sisi kanan dapur & tangki air bersih bawah lantai'],
  },
  {
    id: 'M1_SSNG',
    slug: 'm1-restorasi-ssng',
    plateNo: 18,
    group: 'kereta_layanan',
    kind: 'coach',
    code: 'M1 · Restorasi SSNG',
    displayName: 'M1 Kereta Makan SS New Generation',
    referenceUnitCode: 'M1 0 24 03',
    era: '2024+ · INKA SSNG',
    liveryDesc: 'Fluted stainless, pintu servis ganda lebar di tengah, kaca kafe menerus berlampu gantung hangat + 2 kisi dapur tinggi.',
    modelPath: 'models/rolling_stock/M1_SSNG.glb',
    rdNodeId: 'rd_ssng_support',
    dimensionsM: { length: 20.0, width: 2.98, height: 3.96, bogiePivot: 6.9 },
    sourcedDimensionsNote: 'Bodi 20,00 m · Lebar 2,99 m · Sepur 1,067 m (PT INKA SSNG)',
    estimatedParts: ['Susunan chiller & tangki air bawah lantai'],
  },
  {
    id: 'MP_DINING_POWER',
    slug: 'mp1',
    plateNo: 19,
    group: 'kereta_layanan',
    kind: 'coach',
    code: 'MP3 · Makan Pembangkit',
    displayName: 'MP3 Kereta Makan + Pembangkit Hibrida',
    referenceUnitCode: 'MP3 0 12 04',
    era: '2012–2022 · Mild Steel Hibrida',
    liveryDesc: 'Zona makan 3 jendela + dapur di depan; 4 bay kisi radiator genset besar + muffler knalpot atap di belakang.',
    modelPath: 'models/rolling_stock/MP_DINING_POWER.glb',
    rdNodeId: 'rd_hybrid_mp1',
    dimensionsM: { length: 20.0, width: 2.96, height: 3.94, bogiePivot: 6.85 },
    sourcedDimensionsNote: 'Bodi 20,00 m · Lebar 2,99 m · Sepur 1,067 m (PT INKA)',
    estimatedParts: ['Susunan kisi servis sisi kanan & blok genset internal'],
  },
  {
    id: 'P_POWER',
    slug: 'power-car',
    plateNo: 20,
    group: 'kereta_layanan',
    kind: 'coach',
    code: 'P · Pembangkit',
    displayName: 'P Kereta Pembangkit (Mild Steel)',
    referenceUnitCode: 'P 0 16 07',
    era: '2016–2023 · Mild Steel',
    liveryDesc: '4 bay kisi radiator horizontal masif mengapit pintu servis ganda tengah + 2 bank 3-kipas atap & knalpot ganda.',
    modelPath: 'models/rolling_stock/P_POWER.glb',
    rdNodeId: 'rd_base_ops',
    dimensionsM: { length: 20.0, width: 2.96, height: 3.94, bogiePivot: 6.85 },
    sourcedDimensionsNote: 'Bodi 20,00 m · Lebar 2,99 m · Sepur 1,067 m (PT INKA)',
    estimatedParts: ['Blok mesin generator internal & saluran tangki solar'],
  },
  {
    id: 'P_SSNG',
    slug: 'p-pembangkit-ssng',
    plateNo: 21,
    group: 'kereta_layanan',
    kind: 'coach',
    code: 'P · Pembangkit SSNG',
    displayName: 'P Kereta Pembangkit SS New Generation',
    referenceUnitCode: 'P 0 24 05',
    era: '2024+ · INKA SSNG',
    liveryDesc: 'Fluted stainless bodi & pintu, garis oranye tegas, 5 bay kisi radiator gelap + 2 bank 3-kipas atap & muffler stainless.',
    modelPath: 'models/rolling_stock/P_SSNG.glb',
    rdNodeId: 'rd_ssng_support',
    dimensionsM: { length: 20.0, width: 2.98, height: 3.96, bogiePivot: 6.9 },
    sourcedDimensionsNote: 'Bodi 20,00 m · Lebar 2,99 m · Sepur 1,067 m (PT INKA SSNG)',
    estimatedParts: ['Blok genset & panel switchboard internal'],
  },

  // 4. Penolong & Maintenance (4)
  {
    id: 'NR_RESCUE',
    slug: 'nr-kereta-penolong',
    plateNo: 22,
    group: 'penolong_maintenance',
    kind: 'special',
    code: 'NR · Penolong',
    displayName: 'NR Kereta Penolong & Bengkel Evakuasi',
    referenceUnitCode: 'NR 0 15 01',
    era: '2015+ · Kuning / Navy',
    liveryDesc: 'Kuning keselamatan & navy + chevron sudut, pintu kargo ganda tengah, 2 jendela bengkel (lemari perkakas merah) & 3 pod lampu sorot.',
    modelPath: 'models/rolling_stock/NR_RESCUE.glb',
    rdNodeId: 'rd_rescue_fleet',
    dimensionsM: { length: 20.0, width: 2.94, height: 3.94, bogiePivot: 6.85 },
    sourcedDimensionsNote: 'Sasis kereta 20,00 m · Lebar 2,99 m · Sepur 1,067 m',
    estimatedParts: ['Rak dongkrak sisi kanan & kait derek bawah sasis'],
  },
  {
    id: 'KRD_PENOLONG',
    slug: 'krd-penolong',
    plateNo: 23,
    group: 'penolong_maintenance',
    kind: 'special',
    code: 'KRD · Penolong',
    displayName: 'KRD Penolong & Railclinic Medis',
    referenceUnitCode: 'SI 3 16 01',
    era: '2016+ · Railcar Evakuasi & Medis',
    liveryDesc: 'Kabin depan miring + pilot belang + rotator amber, pintu alat ganda tengah, 3 jendela klinik (ranjang medis & tiang infus).',
    modelPath: 'models/rolling_stock/KRD_PENOLONG.glb',
    rdNodeId: 'rd_rescue_fleet',
    dimensionsM: { length: 20.0, width: 2.96, height: 3.96, bogiePivot: 6.85 },
    sourcedDimensionsNote: 'Sasis KRD 20,00 m · Lebar 2,99 m · Sepur 1,067 m',
    estimatedParts: ['Konfigurasi jendela sisi kanan & mesin penggerak bawah lantai'],
  },
  {
    id: 'MTT_TAMPER',
    slug: 'mtt-perawatan-rel',
    plateNo: 24,
    group: 'penolong_maintenance',
    kind: 'special',
    code: 'MTT · Tamper',
    displayName: 'MTT Multi Tie Tamper (Perawatan Rel)',
    referenceUnitCode: 'MPJR 08-16',
    era: '2010+ · Alat Berat Jalan Rel',
    liveryDesc: 'Kabin miring kembar kuning + rotator amber, jembatan sasis terbuka tengah dengan unit tamping tines hidrolik posisi stowage.',
    modelPath: 'models/rolling_stock/MTT_TAMPER.glb',
    rdNodeId: 'rd_track_maintenance',
    dimensionsM: { length: 17.6, width: 2.86, height: 3.88, bogiePivot: 5.6 },
    sourcedDimensionsNote: 'Kelas Plasser 08-16 · Panjang ~17,6 m · Sepur 1,067 m',
    estimatedParts: ['Silinder internal tamping tines & selang hidrolik (posisi stowage perjalanan)'],
  },
  {
    id: 'PBR_BALLAST',
    slug: 'pbr-perawatan-balas',
    plateNo: 25,
    group: 'penolong_maintenance',
    kind: 'special',
    code: 'PBR · Ballast',
    displayName: 'PBR Ballast Regulator (Perawatan Balas)',
    referenceUnitCode: 'PBR 400-02',
    era: '2012+ · Pengatur Balas 2-Gandar',
    liveryDesc: 'Kabin panoramik depan beratap putih + rotator, bajak V-plow depan, sayap samping terlipat & unit sapu putar balas belakang.',
    modelPath: 'models/rolling_stock/PBR_BALLAST.glb',
    rdNodeId: 'rd_track_maintenance',
    dimensionsM: { length: 11.8, width: 2.84, height: 3.82, bogiePivot: 2.65 },
    sourcedDimensionsNote: 'Kelas Plasser PBR 400 · Panjang ~11,8 m · 2 Gandar tetap · Sepur 1,067 m',
    estimatedParts: ['Mekanisme rantai sapu belakang & silinder lipat sayap samping (posisi stowage)'],
  },

  // 5. Lokomotif Pendamping (6)
  {
    id: 'CC201',
    slug: 'cc201',
    plateNo: 11,
    group: 'lokomotif',
    kind: 'loco',
    code: 'CC 201',
    displayName: 'CC 201 (GE U18C Diesel-Elektrik)',
    referenceUnitCode: 'CC 201 83 04',
    era: '1978–sekarang · Putih-Oranye Pilot Merah',
    liveryDesc: 'Short-hood & long-hood asimetris, putih-oranye pilot merah, walkway + handrail luar, Co-Co 6 gandar.',
    modelPath: 'models/rolling_stock/CC201.glb',
    rdNodeId: 'rd_base_ops',
    dimensionsM: { length: 14.2, width: 2.94, height: 3.85, bogiePivot: 4.05 },
    sourcedDimensionsNote: 'GE U18C · Panjang 14,13 m · Lebar bodi 2,64 m · Co-Co · Sepur 1,067 m',
    estimatedParts: ['Konsol kabin masinis & pipa rem bawah rangka'],
  },
  {
    id: 'CC203',
    slug: 'cc203',
    plateNo: 12,
    group: 'lokomotif',
    kind: 'loco',
    code: 'CC 203',
    displayName: 'CC 203 (GE U20C Hidung Miring)',
    referenceUnitCode: 'CC 203 98 11',
    era: '1995–sekarang · Putih-Oranye Pilot Merah',
    liveryDesc: 'Hidung & kaca depan miring aerodinamis putih-oranye, pilot merah, kisi radiator belakang, Co-Co 6 gandar.',
    modelPath: 'models/rolling_stock/CC203.glb',
    rdNodeId: 'rd_loco_aero',
    dimensionsM: { length: 15.2, width: 2.94, height: 3.88, bogiePivot: 4.35 },
    sourcedDimensionsNote: 'GE U20C · Panjang 15,21 m · Lebar bodi 2,64 m · Co-Co · Sepur 1,067 m',
    estimatedParts: ['Konsol kabin & perpipaan bawah sasis'],
  },
  {
    id: 'CC205',
    slug: 'cc205',
    plateNo: 13,
    group: 'lokomotif',
    kind: 'loco',
    code: 'CC 205',
    displayName: 'CC 205 (EMD GT38ACe Heavy Haul)',
    referenceUnitCode: 'CC 205 13 08',
    era: '2011–sekarang · Heavy Haul AC',
    liveryDesc: 'Kabin lebar EMD, sayap radiator belakang panjang dengan 3 kipas atap besar, putih-oranye pilot merah, Co-Co radial.',
    modelPath: 'models/rolling_stock/CC205.glb',
    rdNodeId: 'rd_heavy_cc205',
    dimensionsM: { length: 18.8, width: 2.98, height: 4.04, bogiePivot: 5.55 },
    sourcedDimensionsNote: 'EMD GT38ACe · Panjang 18,88 m · Lebar 2,74 m · Co-Co · Sepur 1,067 m',
    estimatedParts: ['Interior kabin lebar & komponen inverter AC internal'],
  },
  {
    id: 'CC206',
    slug: 'cc206',
    plateNo: 14,
    group: 'lokomotif',
    kind: 'loco',
    code: 'CC 206',
    displayName: 'CC 206 (GE CM20EMP Kabin Ganda)',
    referenceUnitCode: 'CC 206 13 42',
    era: '2013–sekarang · Dual-Cab Mainliner',
    liveryDesc: 'Kabin ganda ujung A & B wajah putih + pilot merah, pita oranye tengah, bay kisi radiator belakang besar, Co-Co 6 gandar.',
    modelPath: 'models/rolling_stock/CC206.glb',
    rdNodeId: 'rd_heavy_cc206',
    dimensionsM: { length: 15.8, width: 2.96, height: 3.94, bogiePivot: 4.5 },
    sourcedDimensionsNote: 'GE CM20EMP · Panjang 15,85 m · Lebar 2,72 m · Co-Co · Sepur 1,067 m',
    estimatedParts: ['Interior kabin A/B & kotak rem dinamis internal'],
  },
  {
    id: 'BB303',
    slug: 'bb303',
    plateNo: 15,
    group: 'lokomotif',
    kind: 'loco',
    code: 'BB 303',
    displayName: 'BB 303 (Henschel DHG 1000 BB)',
    referenceUnitCode: 'BB 303 78 06',
    era: '1973–sekarang · Diesel-Hidrolik',
    liveryDesc: 'Satu kabin lebar di ujung depan dengan hidung kotak rendah, kap mesin selebar bodi di belakangnya, putih-oranye pilot merah, bogie Bo-Bo 2-gandar.',
    modelPath: 'models/rolling_stock/BB303.glb',
    rdNodeId: 'rd_hydraulic_flood',
    dimensionsM: { length: 12.4, width: 2.86, height: 3.74, bogiePivot: 3.35 },
    sourcedDimensionsNote: 'Henschel DHG 1000 BB · Panjang 12,32 m · Lebar 2,70 m · Bo-Bo · Sepur 1,067 m',
    estimatedParts: ['Kotak transmisi hidrolik bawah rangka & konsol kabin'],
  },
  {
    id: 'BB304',
    slug: 'bb304',
    plateNo: 16,
    group: 'lokomotif',
    kind: 'loco',
    code: 'BB 304',
    displayName: 'BB 304 (Krupp M1500BB Heritage)',
    referenceUnitCode: 'BB 304 84 07',
    era: '1976–sekarang · Heritage Krem-Hijau',
    liveryDesc: 'Bodi selebar rangka dengan kabin di kedua ujung, krem atas + hijau tua bawah, pilot merah, bogie Bo-Bo pegas daun.',
    modelPath: 'models/rolling_stock/BB304.glb',
    rdNodeId: 'rd_hydraulic_flood',
    dimensionsM: { length: 13.4, width: 2.9, height: 3.76, bogiePivot: 3.8 },
    sourcedDimensionsNote: 'Krupp M1500BB · Panjang 13,38 m · Lebar 2,72 m · Bo-Bo · Sepur 1,067 m',
    estimatedParts: ['Detail gardan hidrolik bawah sasis & interior kabin'],
  },
];

export const NON_KRL_VARIANT_BY_ID: Record<string, NonKrlVariantMeta> = Object.fromEntries(
  NON_KRL_25_CATALOG.map((v) => [v.id, v])
);

export type InspectorMeshCategory = 'roof' | 'underframe' | 'interior' | 'glass' | 'other';

/**
 * Classifies actual GLB mesh names emitted by Blender (`Roof_*`, `Underframe_*`,
 * `Interior_*`, `Glass_*`, `Body_*`, `Doors_*`, `Bogie_*`, `WheelSet_*`, `Coupler_*`,
 * `WorkEquipment_*`, `Decal_*`) so the Three.js previewer can hide/show sections dynamically!
 */
export function classifyRollingStockMesh(meshName: string): InspectorMeshCategory {
  if (/^(Roof_|CoachRoof|CabRoof|HoodRoof|PBR_CabRoof|MTT_CabRoof|MTT_HydCooler)/i.test(meshName)) {
    return 'roof';
  }
  if (/^(Underframe_|Chassis|FuelTank|UF_|PBR_Chassis|MTT_Deck)/i.test(meshName)) {
    return 'underframe';
  }
  if (/^(Interior_|Int_|CabDesk|CabSeat)/i.test(meshName)) {
    return 'interior';
  }
  if (/^(Glass_|CabinGlass|Wind_|KRDWind)/i.test(meshName)) {
    return 'glass';
  }
  return 'other';
}

export type PreviewCameraPresetId =
  | 'samping_kiri'
  | 'samping_kanan'
  | 'ujung_a'
  | 'ujung_b'
  | 'atas'
  | 'bawah'
  | 'perspektif_34_atas'
  | 'perspektif_34_bawah';

export interface PreviewCameraPresetDef {
  id: PreviewCameraPresetId;
  label: string;
  shortLabel: string;
}

export const PREVIEW_CAMERA_PRESETS: PreviewCameraPresetDef[] = [
  { id: 'samping_kiri', label: 'Samping Kiri', shortLabel: 'Kiri' },
  { id: 'samping_kanan', label: 'Samping Kanan', shortLabel: 'Kanan' },
  { id: 'ujung_a', label: 'Ujung A (Depan)', shortLabel: 'Ujung A' },
  { id: 'ujung_b', label: 'Ujung B (Belakang)', shortLabel: 'Ujung B' },
  { id: 'atas', label: 'Atas', shortLabel: 'Atas' },
  { id: 'bawah', label: 'Bawah', shortLabel: 'Bawah' },
  { id: 'perspektif_34_atas', label: '¾ Atas', shortLabel: '¾ Atas' },
  { id: 'perspektif_34_bawah', label: '¾ Bawah', shortLabel: '¾ Bawah' },
];

/**
 * Computes exact Three.js camera position & look-at target matching Blender multi-view labels:
 *   Blender (-Y front, +Z up, +X left-cam) -> Three.js (+Z front, +Y up, +X left-cam)
 */
export function getPreviewCameraPose(
  preset: PreviewCameraPresetId,
  lengthMeters: number
): { position: [number, number, number]; target: [number, number, number] } {
  const cy = 2.05;
  const dSide = Math.max(15, lengthMeters * 1.18 + 3.5);
  const dEnd = Math.max(10.5, lengthMeters * 0.58 + 5.2);
  const d34 = Math.max(14, lengthMeters * 1.04 + 4.2);

  switch (preset) {
    case 'samping_kiri':
      // Blender +X looking -X (front -Y on LEFT) => Three.js +X looking -X (front +Z on LEFT!)
      return { position: [dSide, cy, 0], target: [0, cy, 0] };
    case 'samping_kanan':
      // Blender -X looking +X (front -Y on RIGHT) => Three.js -X looking +X (front +Z on RIGHT!)
      return { position: [-dSide, cy, 0], target: [0, cy, 0] };
    case 'ujung_a':
      // Blender -Y front => Three.js +Z front!
      return { position: [0, cy, dEnd], target: [0, cy, 0] };
    case 'ujung_b':
      // Blender +Y rear => Three.js -Z rear!
      return { position: [0, cy, -dEnd], target: [0, cy, 0] };
    case 'atas':
      return { position: [0.02, dSide * 1.08, 0], target: [0, cy, 0] };
    case 'bawah':
      return { position: [0.02, -dSide * 0.96, 0], target: [0, 1.4, 0] };
    case 'perspektif_34_bawah':
      return {
        position: [-d34 * 0.72, 0.95, d34 * 0.54],
        target: [0, 1.75, 0],
      };
    case 'perspektif_34_atas':
    default:
      return {
        position: [d34 * 0.72, cy + d34 * 0.24, d34 * 0.54],
        target: [0, cy, 0],
      };
  }
}
