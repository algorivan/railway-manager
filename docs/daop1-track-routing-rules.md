# Aturan Emplasemen, Routing Jalur & Depo KRL Daop 1 Jakarta (Jabodetabek – Cikarang)

Dokumen ini menjadi acuan baku (single source of truth) untuk layout emplasemen, konfigurasi peron, konektivitas rel lintas utama (open-line), mekanik susul, dan pembagian Depo KRL pada koridor **Daop 1 Jakarta** di **Sepur Simulator**.

---

> **ID segmen pada peta default.** Peta default (`src/sim/mapOverrides.json`) memecah atau mengganti beberapa segmen bawaan, misalnya
> `SEG_JNG_KLD`, `SEG_BKS_BKST`, `SEG_MTM_CKR`, dan `SEG_JAKK_JAY`. Penggantinya menyimpan ID lama di `replacesSegmentId`;
> gunakan `resolveMapSegmentIds` atau `getBuiltInSegmentId` untuk menerjemahkan. Depo Jatinegara, Jakarta Kota, dan Manggarai
> berdiri sebagai simpul sendiri (`DP_DJNG`, `DP_DJAKK`, `DP_DMRI`). KA yang melintas langsung memakai jalur dengan geseran
> samping terkecil antara rel masuk dan rel keluar (`src/sim/straightTrack.ts`), kecuali ada aturan jalur eksplisit dari pemain.

## 1. Perbedaan Infrastruktur Ruas Jatinegara – Bekasi (DDT) vs Bekasi – Cikarang (Double Track)

### A. Ruas Jatinegara – Bekasi: Double-Double Track (DDT — 4 Sepur)
Terdiri atas **6 petak DDT**:
`SEG_JNG_KLD`, `SEG_KLD_BUA`, `SEG_BUA_KLDB`, `SEG_KLDB_CUK`, `SEG_CUK_KRJ`, `SEG_KRJ_BKS`.

- **Sepur Ganda Utara (`KAJJ`, offset lateral `-0.54` & `-0.18`)**: Khusus **KA Jarak Jauh (KAJJ)** / non-KRL (arah barat `-0.54`, arah timur `-0.18`).
- **Sepur Ganda Selatan (`KRL`, offset lateral `+0.18` & `+0.54`)**: Khusus **KRL Commuter Line** berlistrik LAA 1500V DC (arah barat `+0.18`, arah timur `+0.54`).
- **Isolasi Blok Persinyalan**: Blok sinyal KAJJ (`AB_KAJJ` / `BA_KAJJ`) dan blok sinyal KRL (`AB_KRL` / `BA_KRL`) terpisah penuh sehingga tidak saling mengganggu.

### B. Ruas Bekasi – Cikarang: Double Track Biasa (2 Sepur)
Terdiri atas **5 petak Double Track LAA**:
`SEG_BKS_BKST`, `SEG_BKST_TB`, `SEG_TB_CIT`, `SEG_CIT_MTM`, `SEG_MTM_CKR`.

- Menggunakan **2 sepur ganda searah** (barat & timur) yang dipakai bersama oleh **KA Jarak Jauh** dan **KRL Commuter Line** dengan prioritas mutlak **KA Jarak Jauh > KRL**.

---

## 2. Stasiun Kecil KRL Ruas Jatinegara – Bekasi (4 Sepur / DDT)

Berlaku untuk seluruh 5 stasiun kecil KRL pada ruas DDT:
**Klender (`KLD`)**, **Buaran (`BUA`)**, **Klender Baru (`KLDB`)**, **Cakung (`CUK`)**, dan **Kranji (`KRJ`)**.

| Jalur (Utara → Selatan) | Fungsi | Peron | Arah & Aturan Routing |
|---|---|---|---|
| **Jalur I** (`-0.54`) | Sepur Lurus KAJJ (Utara) | **Tidak ada peron** | KA Jarak Jauh arah **Barat (Jatinegara)** melintas langsung lurus (LS) tanpa belok wesel. |
| **Jalur II** (`-0.18`) | Sepur Lurus KAJJ (Utara) | **Tidak ada peron** | KA Jarak Jauh arah **Timur (Bekasi)** melintas langsung lurus (LS) tanpa belok wesel. |
| **Jalur III** (`+0.18`) | Sepur KRL (Selatan) | **Peron Pulau Tengah (`PERON_KRL`)** | KRL arah **Barat (Jatinegara)** naik-turun penumpang. |
| **Jalur IV** (`+0.54` → melebar `+0.84` di peron) | Sepur KRL (Selatan) | **Peron Pulau Tengah (`PERON_KRL`)** | KRL arah **Timur (Bekasi)** naik-turun penumpang; rel bercabang halus mengapit peron pulau tengah lalu menyatu kembali ke `+0.54` di kedua mulut emplasemen. |

**Aturan Larangan (`forbiddenTracks`):**
- KA Jarak Jauh **dilarang** masuk Jalur III–IV atau jalur lawan arah.
- KRL **dilarang** masuk Jalur I–II atau jalur lawan arah.

---

## 3. Stasiun Bekasi (`BKS`) — 8 Jalur (Transisi DDT Barat → Double Track Timur)

Stasiun Bekasi memiliki **8 jalur (Utara → Selatan)** dan **4 peron pulau** (2 peron utama KAJJ di utara + 2 peron KRL di selatan):

| Jalur (Utara → Selatan) | Zona | Peron | Jenis Kereta & Aturan Routing Tujuan |
|---|---|---|---|
| **Jalur I** | Utara — KAJJ | Peron Utama KAJJ 1 (`I–II`) | Naik-turun / susul **KA Jarak Jauh arah Barat (Jatinegara / Jakarta)**. |
| **Jalur II** | Utara — KAJJ | Peron Utama KAJJ 1 (`I–II`) | **Sepur Lurus Ganda KAJJ arah Barat**: KA Jarak Jauh melintas langsung (LS) tanpa belok wesel. |
| **Jalur III** | Utara — KAJJ | Peron Utama KAJJ 2 (`III–IV`) | **Sepur Lurus Ganda KAJJ arah Timur**: KA Jarak Jauh melintas langsung (LS) tanpa belok wesel. |
| **Jalur IV** | Utara — KAJJ | Peron Utama KAJJ 2 (`III–IV`) | Naik-turun / susul **KA Jarak Jauh arah Timur (Cikarang / Cikampek)**. |
| **Jalur V** | Selatan — KRL | Peron KRL Barat (`V–VI`) | **Khusus keberangkatan / perjalanan KRL arah Jatinegara (Barat)** — sepur utama. |
| **Jalur VI** | Selatan — KRL | Peron KRL Barat (`V–VI`) | **Khusus keberangkatan / turnaround KRL arah Jatinegara (Barat)** — sepur belok. |
| **Jalur VII** | Selatan — KRL | Peron KRL Timur (`VII–VIII`) | **Khusus keberangkatan / perjalanan KRL arah Cikarang (Timur)** — sepur utama. |
| **Jalur VIII** | Selatan — KRL | Peron KRL Timur (`VII–VIII`) | **Khusus keberangkatan / turnaround KRL arah Cikarang (Timur)** — sepur belok. |

**Sinkronisasi Rel & Aturan Routing Tujuan (`getBekasiStationPreferredOrder`):**
- **Sisi Barat (`SEG_KRJ_BKS`, DDT 4 sepur)**: Rel DDT Utara (`-0.54`, `-0.18`) lurus ke Jalur `II–III`; Rel DDT Selatan (`+0.18`, `+0.54`) tersambung halus ke Jalur `V–VIII`.
- **Sisi Timur (`SEG_BKS_BKST`, Double Track 2 sepur)**: Seluruh jalur KAJJ (`II–III`) dan jalur KRL (`V–VIII`) menyatu melalui transisi wesel halus ke 2 sepur ganda menuju Bekasi Timur (`BKST`).
- **Routing KAJJ**: LS Barat → `[2, 1]`, LS Timur → `[3, 4]`; Berhenti/Susul Barat → `[1, 2]`, Timur → `[4, 3]`; `forbidden = [5, 6, 7, 8, jalur lawan]`.
- **Routing KRL**:
  - Tujuan / Arah **Jatinegara / Barat** (`KRJ, CUK, KLDB, BUA, KLD, JNG, MTR, MRI, PSE, JAKK` atau `axis < 0`): **`[5, 6]`**, `forbidden = [1, 2, 3, 4, 7, 8]`.
  - Tujuan / Arah **Cikarang / Timur** (`BKST, TB, CIT, MTM, CKR` atau `axis > 0`): **`[7, 8]`**, `forbidden = [1, 2, 3, 4, 5, 6]`.

---

## 4. Stasiun Kecil Ruas Bekasi – Cikarang (4 Jalur, 2 Peron — Mekanik Susul KRL)

Berlaku untuk seluruh 4 stasiun kecil pada ruas Double Track Bekasi–Cikarang:
**Bekasi Timur (`BKST`)**, **Tambun (`TB`)**, **Cibitung (`CIT`)**, dan **Metland Telagamurni (`MTM`)**.

Karena ruas ini menggunakan **Double Track biasa (2 sepur)**, setiap stasiun kecil memiliki **4 jalur (`I, II, III, IV`)** dan **2 peron pulau**, di mana **1 jalur utama bercabang menjadi 2 jalur** dan **setiap peron melayani 2 jalur**:

| Jalur (Utara → Selatan) | Fungsi | Peron | Aturan Operasi & Susul |
|---|---|---|---|
| **Jalur I** | Sepur Belok Barat (cabang dari Jalur II) | Peron 1 (`I–II`) | **KRL berhenti saat disusul** oleh KA Jarak Jauh arah Barat, sehingga sepur lurus tetap bebas. |
| **Jalur II** | **Sepur Lurus Ganda Barat** | Peron 1 (`I–II`) | KA Jarak Jauh melintas langsung (LS) tanpa wesel; KRL berhenti normal bila tidak disusul. |
| **Jalur III** | **Sepur Lurus Ganda Timur** | Peron 2 (`III–IV`) | KA Jarak Jauh melintas langsung (LS) tanpa wesel; KRL berhenti normal bila tidak disusul. |
| **Jalur IV** | Sepur Belok Timur (cabang dari Jalur III) | Peron 2 (`III–IV`) | **KRL berhenti saat disusul** oleh KA Jarak Jauh arah Timur, sehingga sepur lurus tetap bebas. |

**Aturan Susul (`getBekasiCikarangSmallStationPreferredOrder`):**
- **KA Jarak Jauh (LS)**: Selalu di sepur lurus (`II` arah Barat, `III` arah Timur).
- **KRL normal (tidak sedang disusul)**: Berhenti singkat di sepur lurus searah (`II` / `III`, fallback sepur belok `I` / `IV`).
- **KRL saat disusul (`mustDivert === true` / ada KAJJ prioritas lebih tinggi di belakang)**: Otomatis masuk **sepur belok (`I` arah Barat, `IV` arah Timur)** agar KA Jarak Jauh melintas langsung lurus di `II` / `III`!

---

## 5. Stasiun Cikarang (`CKR`) — 8 Jalur (Percabangan dari Double Track)

Mendekati **Stasiun Cikarang (`CKR`)** dari barat (`SEG_MTM_CKR`, **Double Track 2 sepur**), kedua sepur utama ganda bercabang secara halus menyesuaikan **8 jalur (`I..VIII`)** di emplasemen Cikarang:

| Jalur (Utara → Selatan) | Zona | Peron | Jenis Kereta & Aturan Routing |
|---|---|---|---|
| **Jalur I** | Utara — KAJJ | Peron KAJJ 1 (`I–II`) | Naik-turun / susul **KA Jarak Jauh arah Barat**. |
| **Jalur II** | Utara — KAJJ | Peron KAJJ 1 (`I–II`) | **Sepur Lurus Ganda KAJJ arah Barat** (LS lurus tanpa wesel, tersambung lurus dengan `SEG_MTM_CKR` & `SEG_CKR_LMB`). |
| **Jalur III** | Utara — KAJJ | Peron KAJJ 2 (`III–IV`) | **Sepur Lurus Ganda KAJJ arah Timur** (LS lurus tanpa wesel, tersambung lurus dengan `SEG_MTM_CKR` & `SEG_CKR_LMB`). |
| **Jalur IV** | Utara — KAJJ | Peron KAJJ 2 (`III–IV`) | Naik-turun / susul **KA Jarak Jauh arah Timur**. |
| **Jalur V – VIII** | Selatan — KRL | Peron KRL 1 (`V–VI`) & Peron KRL 2 (`VII–VIII`) | Percabangan halus dari sepur utama ganda di mulut barat `CKR` untuk naik-turun & turnaround KRL Cikarang. |

**Catatan Depo**: Stasiun Cikarang **BUKAN Depo KRL**; KRL yang selesai dinas di Cikarang tidak distabling/dirakit sebagai depo KRL di sini melainkan menggunakan 4 Depo KRL resmi.

---

## 6. Stasiun Matraman (`MTR`)

- **Lokasi**: Berada di antara **Stasiun Manggarai (`MRI`)** dan **Stasiun Jatinegara (`JNG`)**, membagi lintas menjadi `SEG_MRI_MTR` dan `SEG_MTR_JNG`.
- **Konfigurasi**: Stasiun kecil khusus KRL (`krlOnly: true`), 2 sepur ganda berlistrik LAA dengan 1 peron pulau tengah (`double_island_2j`).
- **Operasi**: Dilayani KRL Commuter Line (berhenti singkat di sepur utama); dilewati langsung (LS) oleh KA Jarak Jauh.

---

## 7. Stasiun Jakarta Kota / Beos (`JAKK`) — 12 Jalur Terminus (3 Sayap Koridor Independen)

Stasiun ujung (buntu / head terminus) dengan koordinat yang direposisi agar 3 koridor keluar menyebar lebar tanpa menumpuk ke satu titik tunggal dan bercabang secara independen:

| Sayap Koridor | Jalur Utama (Sepur Lurus Ganda) | Jalur Belok Lokal | Petak Terhubung |
|---|---|---|---|
| **Sayap Timur Laut (`I–VI`)** | **Jalur IV–V** | `I, II, III, VI` | **Arah Pasar Senen / Kampung Bandan Timur** (`SEG_JAKK_KPB`) |
| **Sayap Tengah–Tenggara (`X–XII`)** | **Jalur XI–XII** | `X` | **Arah Manggarai / Gambir / Bogor Layang** (`SEG_JAKK_JAY`) |
| **Sayap Barat Daya (`VII–IX`)** | **Jalur VIII–IX** | `VII` | **Arah Kampung Bandan Barat / Angke / Lingkar Barat** (`SEG_JAKK_AK`) |
| **Depo JAKK (`D1–D4`)** | — | Non-penumpang (khusus KA Jarak Jauh) | Tersambung di sisi terluar selatan kompleks `JAKK`. |

---

## 8. Aturan Depo Khusus KRL Commuter Line (4 Lokasi Eksklusif)

Perakitan rangkaian KRL (EMU) dan parkir/stabling KRL **HANYA diperbolehkan** di 4 Depo KRL resmi:

1. **Depo KRL Manggarai (`MRI`)**
2. **Depo KRL Bukit Duri (`BKD`)** — terhubung ke Manggarai via jalur LAA `SEG_MRI_BKD`
3. **Depo KRL Depok (`DP`)**
4. **Depo KRL Bogor (`BOO`)**

**Larangan Keras:**
- Rangkaian KRL **tidak boleh** dirakit atau distabling di depo KA Jarak Jauh (`JAKK`, `JNG`, `THB`, `CKR`, `BD`, `YK`, `SGU`, dll.).
- Sebaliknya, KA Jarak Jauh / Barang **tidak boleh** distabling di depo khusus KRL murni (`BKD`).
- Rangkaian KRL pada save lama yang masih tercatat di depo KA Jarak Jauh akan dimigrasikan otomatis ke Depo KRL terdekat yang sudah terbuka (`MRI` / `BKD` / `DP` / `BOO`).

---

## 9. Hub Daop 1 Lainnya (Manggarai, Kampung Bandan, Jatinegara, Tanah Abang, Duri, Gambir, Pasar Senen)

- **Manggarai (`MRI`, 2 Tingkat — 10 Jalur Total)**:
  - **Jalur Layang Lt. 2 (`L1–L4` / Jalur 7–10, 4 jalur & 2 peron)**: sepur lurus ganda (`L2–L3`) diapit 2 peron dengan masing-masing 1 sepur luar (`L1` & `L4`). Dari kiri: **`L1–L2` khusus arah Bogor**, **`L3–L4` khusus arah Jakarta Kota**.
  - **Peron Tingkat Bawah Lt. 1 (`I–VI`, 6 jalur, diurutkan Utara → Selatan)**: **`I–II` Jatinegara ↔ Gambir** (terhubung ramp utara `WESEL GMR→LT.1`), **`III–IV` Jatinegara ↔ Tanah Abang**, **`V–VI` Tanah Abang ↔ Bogor / Depo KRL Bukit Duri**.
  - **Depo KRL Bukit Duri (`BKD`)**: berada di percabangan tenggara dari lintas Manggarai → Tebet (berbelok ke tenggara sebelum Stasiun Tebet).
  - Kereta bawah yang melintas di bawah jalur layang Manggarai tertutupi overlay jembatan layang (layering Z-order 2 tingkat).
- **Kampung Bandan (`KPB`, Stasiun 2 Tingkat — 8 Jalur, 2 Peron Bawah + 2 Peron Atas)**:
  - **Tingkat Bawah (`I–VI`, 2 peron bawah)**: **`I–III` emplasemen stabling**, **`IV–V` sepur lurus ganda Pasar Senen ↔ Angke (`SEG_KPB_RJW` ↔ `SEG_KPB_AK`)**, `VI` sepur belok.
  - **Tingkat Atas (`VII–VIII`, 2 peron atas)**: khusus rute **Jakarta Kota ↔ Tanjung Priok (`SEG_JAKK_KPB` ↔ `SEG_KPB_AC`)** dengan overlay layang yang menutupi kereta tingkat bawah.
- **Jatinegara (`JNG`, 6 Jalur + Depo Timur Laut)**:
  - **`I`**: emplasemen KA Jarak Jauh (terhubung mulus ke **Depo Jatinegara di sebelah Timur Laut**).
  - **`II–III`**: sepur lurus ganda **KA Jarak Jauh** menyambung lurus **Pasar Senen (`SEG_POK_JNG`) ↔ Bekasi DDT Utara (`SEG_JNG_KLD`)**.
  - **`IV–V`**: sepur lurus ganda **KRL** menyambung lurus **Matraman (`SEG_MTR_JNG`) ↔ Bekasi DDT Selatan (`SEG_JNG_KLD`)**.
  - **`VI`**: emplasemen KRL.
- **Tanah Abang (`THB`, 6 Jalur & 4 Peron, urutan Kiri/Barat → Kanan/Timur)**:
  - **`I–II`**: kereta arah **Rangkasbitung** (`SEG_THB_PLM`), **`III` & `VI`**: emplasemen/stabling, **`IV–V`**: kereta arah **Angke / Duri ↔ Manggarai**.
- **Duri (`DU`, 5 Jalur, urutan Kiri/Barat → Kanan/Timur)**:
  - **`I–II`**: kereta arah **Tangerang** (`SEG_DU_GRG`), **`III–IV`**: sepur lurus ganda arah **Angke ↔ Tanah Abang**, **`V`**: emplasemen/stabling.
- **Jakarta Gambir (`GMR`)**: 4 jalur tetap (`II–III` sepur lurus ganda, `I` & `IV` sepur samping), **tanpa Depo** (KAJJ stabling di Depo `JAKK` / Depo `JNG`).
- **Pasar Senen (`PSE`)**: 6 jalur tetap (`III–IV` sepur lurus ganda, `I–II` kiri, `V–VI` kanan), **tanpa Depo** (KAJJ stabling di Depo `JNG`).
- **Ruas DDT Stasiun Kecil (`KLD, BUA, KLDB, CUK, KRJ`)**: keempat sepur (`I–II` KAJJ utara tanpa peron & `III–IV` KRL selatan dengan 1 peron pulau tengah) seluruhnya **lurus tanpa belokan**.
- **Berhenti di Ujung Peron & Langsir Realistis Maju–Mundur**: kereta berhenti tepat di ujung peron (`0.90 × platformHalfLen`) agar transisi perlambatan → berhenti mulus tanpa lompat, dan kereta langsir/berbalik arah wajib maju masuk stasiun lalu berhenti singkat dan mundur mengikuti rel abu & wesel (bebas tekukan V/U-turn).

---

## 10. Aturan Masuk Jalur & Penanganan Peron Terhalang (PPKA 4-Tier)

Agar kereta yang masuk stasiun (misalnya menuju Jalur 1 / `J1`) tidak pernah terhalang secara tidak perlu oleh rangkaian lain yang sedang berhenti di `J1`:

1. **Tier 1 — Jalur Arah Ideal**: PPKA memilih jalur utama lurus (untuk KA melintas langsung / berhenti singkat tanpa silang-susul) atau sepur belok searah (untuk berhenti lama / bersilang / disusul / terminus), mematuhi zona KRL vs KAJJ.
2. **Tier 2 — Pemanfaatan Kapasitas Jalur Stasiun (Overflow Cerdas)**:
   - Jika jalur utama/searah (misalnya `J1`) terisi, kereta yang mendekat **langsung dialihkan otomatis** melalui wesel ke sepur belok kosong mana pun yang legal (mis. `J3/J4`), atau ke jalur berlawanan arah (mis. `J2` di stasiun 2 jalur) selama **tidak ada kereta lawan arah yang sedang mendekat** (aspek Sinyal Masuk Kuning / Semboyan 6, max 45 km/j).
   - **Batas Keamanan Keras tetap terjaga**: KRL di stasiun DDT kecil (`KLD..KRJ`) tidak pernah dialihkan ke jalur KAJJ non-peron (`I–II`), dan zona KAJJ (`I–IV`) vs KRL (`V–VIII`) di `BKS`/`CKR` tetap dipisahkan.
3. **Tier 3 — Pengosongan Jalur Aktif (Geser Rangkaian / Langsir Depo Cepat)**:
   - Jika seluruh jalur legal terisi oleh rangkaian idle (`waiting_schedule > 3 menit`, `turnaround`, atau `parked`), PPKA otomatis **menggeser rangkaian idle ke sepur samping kosong** atau **menariknya lebih awal ke Depo** agar kereta aktif yang masuk langsung mendapat jalur tanpa menumpuk di Sinyal Masuk.
4. **Tier 4 — Penjagaan Langsir & Jadwal GAPEKA**:
   - Rangkaian yang baru akan langsir dari Depo ke Peron ditahan sejenak di Depo apabila seluruh peron sedang penuh dan keberangkatan masih >8 menit (mencegah *double-parking* di `J1`).
   - Evaluasi GAPEKA memperingatkan bila jadwal keberangkatan serentak di stasiun pangkal/tujuan dalam ±6 menit melebihi jumlah jalur stasiun (`platformCount`), agar pemain dapat menggeser jadwal ±5–10 menit atau menambah jalur.
