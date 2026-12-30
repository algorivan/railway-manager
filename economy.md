# Sepur Simulator — Riset & Blueprint Desain Ekonomi Seimbang (`economy.md`)

Dokumen analisis mendalam mengenai perancangan **mekanisme ekonomi game yang seimbang** (*tidak terlalu mudah menumpuk uang, namun tidak terlalu menyiksa hingga macet*), **pengemasan reward misi yang natural**, serta **skalabilitas biaya (cost scaling) progresif** seiring pertumbuhan perusahaan kereta api di **Sepur Simulator**.

Analisis ini memadukan **literatur akademis, kerangka kerja desain sistem (GDC / Machinations / Game Balance), studi komparatif game tycoon transportasi**, dan **audit kuantitatif langsung terhadap parameter kode Sepur Simulator saat ini**.

---

## 1. Landasan Teori, Literatur & Studi Kasus Industri

### 1.1 Kerangka Utama Ekonomi Game (*Faucets, Sinks & Feedback Loops*)
Dalam literatur desain sistem game modern—khususnya karya **Ernest Adams & Joris Dormans** (*Game Mechanics: Advanced Game Design*, 2012; pencipta kerangka **Machinations**), **Ian Schreiber** (*Game Balance*, CRC Press, 2021), dan **Prof. Edward Castronova** (*Building Sustainable Game Economies: The Three Design Pillars*, GDC)—ekonomi game dimodelkan sebagai sistem pipa hidrolik yang terdiri dari empat elemen:

1. **Faucets (Sources / Keran Pemasukan):** Semua titik masuk uang atau sumber daya baru ke dalam sistem (penjualan tiket, penjualan makanan restorasi, subsidi PSO, hadiah misi).
2. **Sinks (Drains / Saluran Pengeluaran Permanen):** Semua mekanisme yang menghancurkan/mengeluarkan uang secara permanen dari kas pemain (BBM solar, TAC prasarana, gaji kru, perawatan Depo/Balai Yasa, riset R&D, pajak/PNBP, lisensi vendor, depresiasi/peremajaan armada).
3. **Positive Feedback Loops (*Reinforcing* / Efek Bola Salju):** Siklus di mana modal menghasilkan aset → aset menghasilkan lebih banyak modal → pemain membeli lebih banyak aset. Tanpa peredam, siklus ini menciptakan **Infinite Snowball** (uang menjadi angka tak berarti di *mid-late game*).
4. **Negative Feedback Loops (*Balancing* / Peredam Alami):** Gaya lawan yang makin kuat seiring ukuran kerajaan bisnis membesar (biaya overhead organisasi, perawatan prasarana, penuaan armada, kemacetan koridor, *diminishing returns* permintaan penumpang).

> **Prinsip Rasio Sehat (*Golden Ratio of Accumulation*):**
> Literatur ekonomi virtual dan praktisi Machinations menyarankan rasio akumulasi bersih (*Faucet-to-Sink Ratio*) pada rentang **1,12× hingga 1,30×** di kondisi operasional normal (*margin bersih operasional ~11%–23%*).
> - Jika rasio **> 1,6×** terus-menerus → terjadi **hiperinflasi kas / snowball**, seluruh harga sarana & tantangan terasa sepele.
> - Jika rasio **< 1,03×** terlalu lama → terjadi **starvation / maintenance death spiral**, pemain merasa frustrasi dan berhenti bermain (*churn*).

### 1.2 Menjaga Pemain di "Flow Channel" (Csikszentmihalyi & Dynamic Economy)
Mengacu pada teori **Flow** (Mihaly Csikszentmihalyi) dan kajian akademis *Dynamic Game Balancing* serta *Measuring Inflation within Virtual Economies* (SCITEPRESS / Frontiers in Psychology):
- **Rasa bermakna suatu harga (*Price Rationality* — Castronova):** Harga sarana, riset, dan ekspansi harus selalu menjaga rasio **"jumlah hari operasional untuk membeli target berikutnya"** (*Time-to-Afford / Payback Period*) tetap konsisten di tiap fase, bukan semakin cepat tanpa batas.
- **Peralihan Bottleneck (*CapEx → OpEx → Network Complexity*):**
  - *Early Game*: Tantangan utama adalah **CapEx** (*"Bagaimana mengumpulkan modal untuk kereta & koridor kedua?"*).
  - *Mid Game*: Tantangan bergeser ke **efisiensi OpEx & utilisasi armada** (*"Apakah rotasi GAPEKA, tarif kelas, BBM, dan restorasi cukup menguntungkan untuk menutup biaya kru + perawatan?"*).
  - *Late Game*: Tantangan bergeser ke **skala kompleksitas jaringan & pemeliharaan struktural** (*"Bagaimana menjaga margin profit saat mengelola 30+ rangkaian, 80+ stasiun, jalur ganda, armada menua, dan kemacetan slot jam sibuk?"*).

### 1.3 Studi Komparatif Game Transport Tycoon Ternama

| Judul Game | Kekuatan Ekonomi | Kelemahan Utama (Pelajaran Kritis) | Adaptasi untuk Sepur Simulator |
| :--- | :--- | :--- | :--- |
| **OpenTTD** | *Sandbox* teknik sinyal & kapasitas sangat memuaskan; pemain bebas berkreasi. | **Infinite Snowball**: biaya operasional linear terlalu kecil dibanding pendapatan koridor jauh; tidak ada *money sink* struktural. | Hindari *upkeep* nol pada prasarana; pastikan pertumbuhan jaringan tetap membawa konsekuensi OpEx. |
| **Transport Fever 1 & 2** | Simulasi makro realistis; biaya kendaraan & prasarana modern memaksa restrukturisasi jaringan. | **Maintenance Chokehold & Opacity**: biaya perawatan stasiun/jalur sering "tersembunyi" dari UI rute, membuat pemain tiba-tiba masuk *death spiral*. | Terapkan biaya prasarana progresif **tetapi 100% transparan** per koridor & stasiun di panel Keuangan. |
| **Railway Empire / Railroad Tycoon** | Misi & kontrak korporasi terintegrasi kuat dengan tujuan ekspansi kota & saham. | Tantangan finansial sering selesai di *early-mid game*; *late game* berubah jadi antrean klik tanpa tekanan biaya. | Ikat kontrak PSO & misi ke performa operasional berkelanjutan (OTP, *load factor*, layanan kelas), bukan hadiah uang instan sekali klik. |

---

## 2. Audit Kuantitatif Ekonomi Sepur Simulator Saat Ini

Hasil inspeksi langsung terhadap kode sumber (`src/sim/engine.ts`, `src/sim/economy.ts`, `src/sim/careerMissions.ts`, `src/sim/javaData.ts`, `src/sim/maintenance.ts`, `src/sim/researchTree.ts`, `src/sim/facilities.ts`) mengungkap **4 ketimpangan struktural utama**:

### 2.1 Temuan #1: "Money Printer" pada 100 Career Missions
Perbandingan total kebutuhan **CapEx seluruh game** vs **hadiah uang tunai misi** saat ini:

| Komponen Ekonomi (Kode Saat Ini) | Nilai Total (Rupiah) | Catatan Audit |
| :--- | ---: | :--- |
| Kas Awal Mode Career (`engine.ts`) | **Rp 48,0 M** | + Rp 10,0 M bonus inspeksi tutorial = **Rp 58,0 M** sebelum operasi matang |
| Total Biaya Buka 343 Segmen Jalur Jawa (`javaData.ts`) | **Rp 23,7 M** | Relatif sangat murah dibanding aliran kas *mid-late game* |
| Total Biaya Upgrade 343 Double-Track (`javaData.ts`) | **Rp 37,7 M** | Sekali bayar, **Rp 0 biaya perawatan harian** setelah dibangun |
| Total Biaya Buka 6 Balai Yasa (`facilities.ts`) | **Rp 17,7 M** | Rp 2,5 M – Rp 3,4 M per Balai Yasa |
| Total Biaya Seluruh Riset & Komponen R&D (`researchTree.ts`) | **Rp 162,1 M** | 79 entri biaya komponen & buka node |
| Estimasi 40 Trainset Lengkap Gen 1–3 (~Rp 32 M/rangkaian) | **~Rp 1.280,0 M** | Target ekspansi armada skala penuh Pulau Jawa |
| **Total Ceiling CapEx Seluruh Konten Game** | **~Rp 1.521,2 M (Rp 1,52 T)** | Seluruh isi game habis dibeli |
| **TOTAL `rewardMoney` 100 Career Missions (`careerMissions.ts`)** | **Rp 5.264,5 M (Rp 5,26 T)** | **3,46× lipat total CapEx seluruh game!** |

Rincian inflasi hadiah misi per blok (`src/sim/careerMissions.ts`):
- **Misi 01–10:** Total **Rp 50,0 M** (rata-rata Rp 5,0 M/misi) → menggandakan modal awal tanpa perlu manajemen rute yang baik.
- **Misi 11–30:** Total **Rp 302,5 M** → cukup membeli seluruh jalur Jawa + semua Balai Yasa + 8 trainset tanpa mengandalkan profit tiket.
- **Misi 31–70:** Total **Rp 1.603,0 M** → uang tunai melebihi kapasitas belanja pemain.
- **Misi 71–100:** Total **Rp 3.309,0 M** (hingga **Rp 250 M** untuk 1 misi!) → *hyperinflation* ekstrem; pendapatan operasional tiket & restorasi menjadi tidak relevan.

### 2.2 Temuan #2: OpEx Linear & Tanpa Biaya Perawatan Prasarana
- **Gaji SDM (`getDailyStaffPayroll`):** Tumbuh murni linear (`masinis × Rp 420rb + kondektur × Rp 300rb + teknisi × Rp 360rb + stasiun × Rp 260rb`). Pada 1 armada ≈ Rp 13,5 jt/hari; pada 20 armada ≈ Rp 75 jt/hari—sementara 20 armada bisa menghasilkan Rp 3–6 M/hari. Porsi biaya SDM anjlok dari ~20% menjadi **< 2%** di *late game*.
- **Biaya Perawatan Prasarana & Stasiun:** Saat ini **Rp 0/hari**. Membuka 100 stasiun, 343 segmen rel, jalur ganda, dan 6 Balai Yasa tidak menambah beban operasional tetap harian.
- **Biaya Servis Harian (`DAILY_CHECK_COST_RP`):** Flat **Rp 4 jt** untuk semua rangkaian—tidak membedakan rangkaian pendek 3 gerbong K3 Gen 1 dengan rangkaian ekspres 10 gerbong K1 Luxury/NewGen yang sudah menempuh 500.000 km.
- **Track Access Charge (`calculateTrackAccessCharge`):** Linear per km × berat, belum memperhitungkan kepadatan jalur (*peak slot surcharge*) maupun kelas rel berkecepatan tinggi.

### 2.3 Temuan #3: Struktur PSO & Restorasi Sudah di Arah Benar, Namun Tertutup Inflasi Misi
- **Kontrak PSO** (subsidi Rp 20–65 jt/trip + bonus penyelesaian Rp 3–8 M) dan **Restorasi F&B Vendor Lokal** (biaya kontrak Rp 220–550 jt + lisensi harian Rp 2,2–5,5 jt/hari + margin HPP) sudah memiliki fondasi ekonomi sehat (*risk-reward* dan *ongoing sink*).
- Namun, karena misi mencetak puluhan hingga ratusan miliar rupiah secara instan, pemain jarang merasakan urgensi mengoptimalkan tarif kelas, rotasi *idle*, bahan bakar saat harga murah, maupun strategi menu restorasi.

### 2.4 Temuan #4: Risiko "Silent Squeeze" di Awal Permainan Jika Di-nerf Sembarangan
- Jika hadiah misi dan kas awal dipangkas terlalu agresif **tanpa** menyediakan instrumen penyangga (*grace period*, kredit darurat/obligasi, atau PSO awal), pemain pemula yang salah mengatur tarif atau terkena BLB/gangguan awal bisa bangkrut permanen (*soft-lock*).

---

## 3. Arsitektur Mekanisme Ekonomi Balanced (Target Model)

### 3.1 Peta Aliran Sumber Daya (*Machinations-Style System Flow*)

```mermaid
flowchart LR
    subgraph FAUCETS["Faucets (Pemasukan Berbasis Kinerja)"]
        F1["Penjualan Tiket<br/>(Dinamis: Tarif x LF x Reputasi)"]
        F2["Laba Restorasi F&B<br/>(Menu Vendor x Kelas x Sinergi)"]
        F3["Subsidi PSO Pemerintah<br/>(Berbasis Trip & OTP >= Target)"]
        F4["Insentif Misi Natural<br/>(RP, Reputasi, Voucher, Cap Cash)"]
    end

    POOL(("Kas Perusahaan<br/>(Working Capital)"))

    subgraph OPEX["OpEx Sinks (Mengalir Terus & Skala Progresif)"]
        S1["BBM Solar Dinamis<br/>(Fluktuasi Pasar)"]
        S2["TAC & Slot Jam Sibuk<br/>(Jarak x Tonase x Kongesti)"]
        S3["SDM + Overhead Organisasi<br/>(Skala Non-Linear Armada)"]
        S4["Upkeep Prasarana & Stasiun<br/>(Rel, Double-Track, Depo, BY)"]
        S5["Maintenance & Fleet Aging<br/>(P1-P12, PA, Kurva Usia Km)"]
        S6["Lisensi Vendor & PNBP Progresif<br/>(Hanya saat Profit Positif)"]
    end

    subgraph CAPEX["CapEx Sinks (Ekspansi & Sink Late-Game)"]
        C1["Sarana Lokomotif & Gerbong"]
        C2["Buka Koridor, Double-Track & Peron"]
        C3["R&D Komponen & Elektrifikasi"]
        C4["Ekspansi Balai Yasa & Modernisasi"]
    end

    F1 --> POOL
    F2 --> POOL
    F3 --> POOL
    F4 --> POOL

    POOL --> S1
    POOL --> S2
    POOL --> S3
    POOL --> S4
    POOL --> S5
    POOL --> S6
    POOL --> C1
    POOL --> C2
    POOL --> C3
    POOL --> C4

    C1 -. "Menambah Revenue<br/>(Positive Loop)" .-> F1
    C1 -. "Menambah Aging, Kru & Maint<br/>(Negative Loop)" .-> S3
    C2 -. "Menambah Demand<br/>(Positive Loop)" .-> F1
    C2 -. "Menambah Upkeep Rel/Stasiun<br/>(Negative Loop)" .-> S4
```

### 3.2 Empat Fase Progresi & Target *Time-to-Afford* (Pacing Curve)

Agar permainan terasa **menantang namun adil** (*"tidak terlalu mudah, tidak terlalu sulit"*), setiap fase ditargetkan memiliki **Payback Period (ROI)** dan **Margin Bersih** yang terkendali:

| Fase Progresi | Skala Perusahaan | Target Margin Bersih Operasional | Payback Period 1 Trainset Baru | Sumber Tekanan Ekonomi Utama | Target Rasio Faucet/Sink |
| :--- | :--- | :---: | :---: | :--- | :---: |
| **Fase 1: Perintis (Hari 1–7)** | 1–3 KA, 1–2 Koridor | **24% – 32%** | **2 – 3 hari simulasi** | Modal awal (CapEx), isi BBM tepat waktu, tarif wajar | **1,28× – 1,35×** *(Grace Period)* |
| **Fase 2: Ekspansi Regional (Hari 8–25)** | 4–10 KA, 3–6 Koridor | **18% – 25%** | **3 – 5 hari simulasi** | Sinkronisasi GAPEKA, slot perawatan Depo, pilih vendor F&B | **1,18× – 1,25×** |
| **Fase 3: Operator Lintas Jawa (Hari 26–60)** | 11–25 KA, Koridor Pantura + Selatan | **14% – 20%** | **5 – 7 hari simulasi** | Upkeep prasarana, overhead kru, *fleet aging*, persaingan slot jam sibuk | **1,14× – 1,20×** |
| **Fase 4: BUMN Perkeretaapian Nasional (Hari 60+)** | 26+ KA, Elektrifikasi & Ekspansi | **10% – 16%** | **6 – 9 hari simulasi** | Peremajaan armada tua, PNBP progresif, proyek mega R&D & elektrifikasi | **1,10× – 1,16×** |

> **Kenapa margin tidak boleh jatuh di bawah 10% pada operasi yang sehat?**
> Karena gangguan acak (*hujan lebat/TASPAT, banjir, BLB, fluktuasi harga solar*) bisa memotong profit harian 5–8%. Margin sehat 12–20% memberi ruang napas agar pemain yang mengelola dengan baik tetap tumbuh, sementara pemain yang mengabaikan perawatan, tarif, atau jalur sepi akan langsung merasakan tekanan kas nyata.

---

## 4. Mengemas Reward Mission Agar Lebih Natural

Berdasarkan prinsip **Reward Rationality**, **Transition from Cash Faucets to Structural/In-Kind Rewards**, dan **Anti-Money-Printer Design** (Schreiber; SCITEPRESS; *Behavioral Game Design*):

### 4.1 Masalah Psikologis & Ekonomis dari Hadiah Uang Polosan
Ketika pemain menyelesaikan misi *"Operasikan 15 kereta"* lalu tiba-tiba mendapat **+Rp 75 Miliar** dari ruang hampa:
1. **Imersi rusak:** Dalam dunia nyata perkeretaapian, mengoperasikan kereta menghasilkan uang dari **penumpang & kontrak layanan**, bukan dari "kotak hadiah tunai".
2. **Core loop melemah:** Pemain berhenti memikirkan optimasi tarif, susunan gerbong, atau efisiensi bahan bakar karena sekadar mengejar *checklist* misi jauh lebih menguntungkan daripada menjalankan bisnis kereta.

### 4.2 Taksonomi 5 Jenis Reward Misi Natural untuk Sepur Simulator

| Tipe Reward Natural | Bentuk dalam Dunia Perkeretaapian | Fase Paling Efektif | Dampak pada Inflasi Kas |
| :--- | :--- | :--- | :--- |
| **1. Dana Pendamping / Hibah Terikat (*Earmarked Grant / Voucher*)** | Voucher Solar Subsidi (mis. `+15.000 L` langsung ke tangki Depo), Voucher Komponen R&D (diskon 40% riset berikutnya), atau *Voucher Overhaul* gratis di Balai Yasa. | Early – Mid | **Nol inflasi kas likuid**; langsung membantu operasi nyata tanpa bisa ditimbun. |
| **2. Poin Riset (RP) & Reputasi Korporasi** | Tambahan `+8 s.d. +40 RP` dan `+1 s.d. +4 Reputasi` (yang secara organik meningkatkan permintaan penumpang kelas Eksekutif & Luxury). | Semua Fase | **Mendorong pendapatan organik** lewat kurva *demand*, bukan mencetak uang. |
| **3. Pembukaan Lisensi & Kontrak Bernilai (*Opportunity Unlocks*)** | Membuka kontrak **PSO Pemerintah** bertingkat, izin koridor strategis, diskon biaya kontrak **Vendor Restorasi Lokal** (-25%), atau slot pinjaman bunga rendah. | Mid – Late | **Horizontal progression**: membuka peluang profit baru yang tetap harus dikelola pemain. |
| **4. Insentif Kinerja Operasional Temporer (*Operational Buff*)** | Promo *Pesona Wisata Rel* (+15% *demand* koridor selama 3 hari), pembebasan TAC 25% pada koridor reaktivasi baru selama 5 hari, atau potongan premi perawatan. | Mid – Late | Meningkatkan **keuntungan hanya jika kereta benar-benar berjalan efektif**. |
| **5. Dana Insentif Tunai Terkendali (*Capped Cash Co-Funding*)** | Bantuan tunai hanya sebagai *co-funding* kecil (mis. **15%–25%** dari CapEx target berikutnya atau **≤ 1,0× rata-rata laba bersih harian**), dikemas secara naratif sebagai *Insentif Kementerian Perhubungan / Penghargaan Kinerja OTP / Sponsor Daerah*. | Early (kecil) → Mengecil proporsinya di Late | **Terkendali penuh**; mempercepat ritme tanpa menggantikan penghasilan tiket. |

### 4.3 Formula Pembatasan Reward Tunai Misi (*Natural S-Curve Cap*)
Gantikan kurva eksponensial misi saat ini (Rp 3 M → Rp 250 M, total Rp 5,26 T) dengan kurva **S-Curve / Sub-Linear Terikat**:

$$\text{CashReward}(m) = \text{round}\!\left(\text{Base}_0 \cdot \left(1 + 0.45 \cdot \ln(1 + m) + 0.018 \cdot m^{1.35}\right)\right)$$

Dengan $\text{Base}_0 = \text{Rp } 800\text{ Jt}$ (bukan Rp 3–5 M) dan **hard cap** Rp 12 M pada misi akhir (Misi 91–100):

| Blok Misi (1–100) | Total Cash Saat Ini | **Usulan Cash Natural** | Kompensasi Reward Non-Tunai (Pengganti) |
| :--- | ---: | ---: | :--- |
| Misi 01–10 (Perintis) | Rp 50,0 M | **Rp 12,0 M** *(~Rp 1,2 M/misi)* | + Solar 10–15k L, +15 RP, Reputasi, Voucher Servis Depo |
| Misi 11–30 (Regional) | Rp 302,5 M | **Rp 42,0 M** *(~Rp 2,1 M/misi)* | + Diskon kontrak Vendor F&B, +40 RP, Insentif TAC Koridor Baru |
| Misi 31–60 (Antar-Provinsi) | Rp 1.031,0 M | **Rp 96,0 M** *(~Rp 3,2 M/misi)* | + Voucher Komponen R&D, +90 RP, Promo Demand Wisata 3 Hari |
| Misi 61–90 (Nasional) | Rp 2.266,0 M | **Rp 145,0 M** *(~Rp 4,8 M/misi)* | + Lisensi Koridor Premium, Voucher Overhaul PA, +150 RP |
| Misi 91–100 (Endgame) | Rp 1.615,0 M | **Rp 85,0 M** *(~Rp 8,5 M/misi)* | + Gelar/Livery Khusus, Bonus Reputasi Maksimal, +120 RP |
| **TOTAL 100 MISI** | **Rp 5.264,5 M** | **Rp 380,0 M (~25% Total CapEx)** | **75% pembiayaan ekspansi wajib datang dari kinerja operasi kereta!** |

> **Dampak langsung:** Misi tetap terasa sangat memuaskan untuk diselesaikan (karena memberi RP, reputasi, solar gratis, voucher R&D/overhaul, dan tambahan modal yang terasa pas), tetapi **keberhasilan finansial perusahaan 100% ditentukan oleh kepintaran pemain mengelola jaringan rel**.

---

## 5. Optimisasi Cost Scaling Seiring Perkembangan Pemain

Mengacu pada pelajaran dari *Transport Fever*, *Railway Empire*, dan teori *Negative Feedback Loops* (Adams & Dormans), biaya operasional (**OpEx**) harus berevolusi dari **ringan di awal** menjadi **tantangan optimasi strategis di *mid-late game*** melalui 5 tuas terukur:

### 5.1 Biaya Perawatan Prasarana & Stasiun Harian (*Infrastructure Upkeep*)
Setiap aset jaringan yang dibuka memberikan pendapatan potensial, namun juga membawa beban tetap harian (listrik stasiun, persinyalan PPKA, petugas peron, perawatan rel/wesel):

$$\text{DailyInfraUpkeep} = \sum_{s \in \text{UnlockedStations}} U_{\text{station}}(s) + \sum_{e \in \text{UnlockedSegments}} \left(d_e \cdot U_{\text{track}}(e)\right) + \sum_{b \in \text{UnlockedBY}} U_{\text{BY}}(b)$$

Parameter terkalibrasi (ringan di awal, terasa saat jaringan meluas):
- **Stasiun Aktif:**
  - Stasiun Kecil: **Rp 450 rb / hari**
  - Stasiun Menengah: **Rp 1,4 jt / hari** + Rp 250 rb per jalur peron tambahan di atas standar
  - Stasiun Besar / Hub: **Rp 3,8 jt / hari** + Rp 550 rb per jalur peron tambahan + Rp 1,5 jt jika memiliki Depo aktif
- **Segmen Rel Aktif (per km per hari):**
  - Jalur Tunggal (*Single Track*): **Rp 35 rb / km / hari**
  - Jalur Ganda (*Double Track*): **Rp 68 rb / km / hari** *(~1,94×; memaksa pemain memprioritaskan double-track pada koridor padat, bukan asal klik di jalur sepi!)*
  - Jalur Elektrifikasi (LAA 1500V DC): **+Rp 28 rb / km / hari** *(ditutup oleh penghematan energi & kapasitas KRL listrik)*
- **Balai Yasa Aktif:** **Rp 4,5 jt / hari** + Rp 1,8 jt per level slot tambahan.

*Efek Gameplay:* Pada Hari 1 (koridor `GMR–BD`, ~175 km jalur tunggal, ~7 stasiun), total *infra upkeep* hanya ~**Rp 14 jt/hari** (sangat ringan). Namun jika pemain membuka seluruh 343 segmen + double-track tanpa mengoperasikan kereta yang cukup di atasnya, *infra upkeep* membengkak hingga **Rp 350–550 jt/hari**—menciptakan keputusan bisnis nyata (*"Buka koridor baru hanya jika sudah siap diisi armada!"*).

### 5.2 Overhead Kompleksitas Organisasi SDM (*Non-Linear Payroll Scaling*)
Di dunia nyata, mengelola 30 rangkaian membutuhkan manajer operasional, pusat kendali OC (*Operation Control*), shift cadangan, dan administrasi yang tumbuh **super-linear** terhadap jumlah armada:

$$\text{OrgOverheadMult}(N_{\text{train}}) = 1 + 0.022 \cdot \max(0, N_{\text{train}} - 3)^{1.32}$$

$$\text{DailyPayroll}_{\text{eff}} = \text{BasePayroll} \times \text{salaryMultiplier} \times \text{OrgOverheadMult}(N_{\text{train}}) + \text{TrainingCost}(N_{\text{train}})$$

| Jumlah Armada ($N_{\text{train}}$) | Multiplier Overhead | Efek pada Bisnis |
| :---: | :---: | :--- |
| 1 – 3 Trainset (Early) | **1,00×** | Nol penalti; ramah pemula |
| 6 Trainset | **1,09×** | Mulai terasa biaya manajemen Daop |
| 12 Trainset | **1,40×** | Mendorong optimasi rotasi *idle* (memaksimalkan jam produktif tiap KA) |
| 25 Trainset | **2,28×** | Armada yang menganggur / rute merugi harus segera dipangkas atau dirotasi |
| 40 Trainset | **3,55×** | Membutuhkan manajemen koridor *trunk* bervolume tinggi + restorasi & Eksekutif/Luxury |

*(Catatan: Riset R&D kategori **Sistem Manajemen / Digitalisasi Operasi** dapat memberi potongan permanen `-10% s.d. -20%` terhadap koefisien overhead ini, sehingga R&D memberi nilai ekonomis strategis di late game!)*

### 5.3 Skala Biaya Perawatan Berdasarkan Rangkaian & Usia Armada (*Fleet Aging Curve*)
Saat ini `DAILY_CHECK_COST_RP` flat Rp 4 jt. Agar pilihan lokomotif & gerbong lebih strategis dan *late game* memiliki *sink* peremajaan armada:

1. **Biaya Perawatan Proporsional Komposisi Rangkaian:**
   $$\text{DailyCheckCost} = \text{Rp } 2.0\text{ jt} + (\text{JumlahGerbong} \times \text{Rp } 450\text{ rb}) + (\text{LocoTier} \times \text{Rp } 800\text{ rb})$$
   - Rangkaian starter 5 gerbong Gen 1 ≈ **Rp 5,05 jt**; rangkaian ekspres 10 gerbong Gen 3 Luxury ≈ **Rp 8,9 jt**.
2. **Kurva Penuaan Armada (*Fleet Aging Multiplier*):**
   Berdasarkan akumulasi jarak tempuh sejak Overhaul PA terakhir atau total kilometer seumur hidup (`totalKm`):
   $$\text{AgingMult}(\text{totalKm}) = 1 + \min\!\left(0.85,\; 0.12 \cdot \left(\frac{\text{totalKm}}{100{,}000}\right)^{1.25}\right)$$
   - Di bawah 50.000 km: **1,00× – 1,05×**.
   - Pada 200.000 km: **1,28×** biaya servis & probabilitas gangguan naik halus.
   - Pada 500.000+ km: **1,85×** → memberi alasan ekonomis alami untuk melakukan **Overhaul Besar (PA)** di Balai Yasa (yang mereset 60% penalti penuaan) atau **peremajaan ke sarana Gen 2 / Gen 3**!

### 5.4 Kongesti Stasiun Hub & Saturasi Koridor (*Diminishing Returns*)
Untuk mencegah pemain sekadar menumpuk 15 rangkaian di koridor tergemuk (`GMR–BD` atau `GMR–SGU`):
- **Dynamic Peak-Hour TAC Surcharge:** Bila okupansi peron/slot di stasiun besar (`stationClass === 'besar'`) melebihi **75%** pada jam sibuk (`06:00–09:00` & `16:00–19:30`), tarif TAC masuk stasiun dikenai tambahan **+15% hingga +35%** (*congestion pricing*)—yang bisa ditekan kembali dengan **upgrade jumlah jalur peron** atau menggeser jadwal GAPEKA ke jam non-sibuk!
- **Corridor Market Share Saturation (Soft Cap):** Penambahan frekuensi trip di koridor yang sama mengikuti kurva logaritmik (*diminishing marginal demand* setelah melampaui 100% potensi penumpang harian koridor), sehingga rute ke-2/ke-3 di kota baru selalu lebih menguntungkan daripada membanjiri 1 rute saja.

### 5.5 PNBP Konsesi Progresif & Kredit Darurat (*Progressive Levy + Safety Valve*)
> **Status di game (Des 2026):** pungutan sudah aktif dengan lapisan yang lebih longgar daripada tabel di bawah: 0% sampai Rp 3 M laba per hari, 10% sampai Rp 8 M, 22% sampai Rp 20 M, 38% sampai Rp 50 M, 55% di atasnya (`computeDailyConcessionLevy`).

1. **PNBP Konsesi & Dividen Negara Progresif (Anti-Snowball Tanpa Memicu Kebangkrutan):**
   Dihitung **hanya dari Laba Bersih Harian Positif** (`DailyNetProfit > 0`, **Rp 0** jika rugi atau saat masa perintis Hari 1–7):

   | Lapisan Laba Bersih Harian | Tarif PNBP / Pajak Progresif |
   | :--- | :---: |
   | Rp 0 – Rp 150 Jt / hari | **0%** *(bebas pajak fase perintis)* |
   | Rp 150 Jt – Rp 500 Jt / hari | **10%** dari kelebihan di atas Rp 150 Jt |
   | Rp 500 Jt – Rp 1,5 M / hari | **18%** dari kelebihan di atas Rp 500 Jt |
   | Di atas Rp 1,5 M / hari | **26%** dari kelebihan di atas Rp 1,5 M |

   *Keunggulan:* Tidak pernah mendorong pemain yang sedang merugi ke jurang kebangkrutan, tetapi secara lembut menahan laju penimbunan kas tak terbatas di *late game*—mendorong pemain menginvestasikan laba ke R&D, ekspansi koridor, dan modernisasi armada (karena belanja CapEx produktif mengurangi pajak kas menganggur).

2. **Fasilitas Pinjaman Bank / Obligasi Prasarana (*Anti-Soft-Lock Safety Valve*):**
   - Jika kas pemain menipis (< Rp 2 M), pemain dapat mengajukan **Kredit Modal Kerja** (mis. Rp 10 M / Rp 25 M / Rp 50 M sesuai reputasi) dengan cicilan pokok + bunga ringan (mis. 0,35%/hari selama 20 hari).
   - Ini memungkinkan kita memperketat ekonomi tanpa membuat pemain kehilangan *save game* akibat kesalahan taktis di awal.

---

## 6. Keseimbangan Psikologis & Transparansi UI (*Anti-Frustration Guardrails*)

Belajar dari kritik terbesar pemain *Transport Fever* (biaya perawatan yang membingungkan dan terasa "tiba-tiba minus"):

1. **Transparansi Penuh 100% di Panel Keuangan (`StaffFinancePanel`):**
   - Pisahkan baris biaya harian secara eksplisit: **BBM Solar**, **TAC & Kongesti**, **SDM + Overhead**, **Perawatan Armada**, **Upkeep Prasarana & Stasiun**, **Lisensi Vendor F&B**, dan **PNBP Konsesi**.
   - Tampilkan **Profitabilitas per Koridor & per Trainset** termasuk porsi biaya perawatan & bahan bakarnya agar pemain langsung tahu rangkaian mana yang merugi (*logistical pruning* jadi terasa cerdas, bukan misterius).
2. **Masa Tenggang Perintis (*Early-Game Grace Period*, Hari 1–7):**
   - Upkeep prasarana diskon 50% di 7 hari pertama, PNBP 0%, dan *overhead* organisasi 1,00× hingga 3 rangkaian.
   - Modal awal Mode Career disesuaikan dari **Rp 48 M → Rp 24 M** *(cukup untuk membeli 1 rangkaian Gen 1 lengkap ~Rp 13 M + isi solar 15.000 L + dana darurat 7 hari + persiapan koridor kedua)*, sehingga **uang terasa berharga sejak menit pertama** namun tidak bikin panik.
3. **Umpan Balik Visual Harga & ROI (`<PriceTag />` + Estimasi Break-Even):**
   - Saat membeli lokomotif, membuka koridor, atau meneken kerja sama vendor restorasi, tampilkan biaya awal + **estimasi beban harian** berdampingan dengan **estimasi pemasukan harian** agar pemain bisa mengambil keputusan bisnis berbasis data.

---

## 7. Ringkasan Perbandingan Parameter (*Before vs After*)

| Dimensi Ekonomi | Kondisi Saat Ini | Rekomendasi Balanced (`economy.md`) | Tujuan Utama |
| :--- | :--- | :--- | :--- |
| **Kas Awal Career** | Rp 48,0 M (+Rp 10 M tutorial) | **Rp 24,0 M** (+Voucher Solar & RP tutorial) | Keputusan investasi awal terasa bermakna |
| **Total Cash 100 Misi** | **Rp 5.264,5 M (Rp 5,26 T)** | **Rp 380,0 M** + RP, Voucher, Reputasi, Buff | Menghapus *money printer*; core loop jadi raja |
| **Upkeep Prasarana/Stasiun** | Rp 0 / hari | **Rp 14 jt/hr (awal) → Rp 400+ jt/hr (penuh)** | Mencegah ekspansi jalur kosong tanpa armada |
| **Skala Gaji SDM** | Linear | **Super-linear $\times(1 + 0.022(N-3)^{1.32})$** | Tekanan efisiensi organisasi di *mid-late game* |
| **Biaya Maintenance** | Flat Rp 4 jt/cek | **Proporsional gerbong × Kurva Usia (1,0×–1,85×)** | Mendorong Overhaul PA & peremajaan armada |
| **Kongesti & Saturasi** | Belum ada *surcharge* peron | **Peak TAC +15–35% bila peron >75% penuh** | Mendorong upgrade peron & jadwal GAPEKA merata |
| **Pajak / PNBP Konsesi** | Rp 0 | **Progresif 0% → 10% → 18% → 26% dari laba bersih** | Anti-snowball tanpa risiko *death spiral* |
| **Safety Net Pemain** | Tidak ada pinjaman | **Kredit Modal Kerja berbunga berbasis reputasi** | Mencegah *soft-lock* saat krisis kas |

---

## 8. Rencana Verifikasi Simulasi (*Automated Economy Stress-Test*)

Sebelum parameter di atas dikunci ke produksi, jalankan **simulasi otomatis 90 hari (Vitest / headless tick script)** ala *Machinations* untuk menguji 4 arketipe pemain:

1. **Pemain Pemula (*Casual*, 1–3 KA, tarif default, 1x kesalahan BLB):**
   - *Kriteria Lulus:* Tidak bangkrut di 14 hari pertama; mampu membeli KA ke-2 pada Hari 3–4 dan membuka koridor ke-2 pada Hari 6–8.
2. **Pemain Optimal (*Min-Maxer*, rotasi idle penuh, GAPEKA padat, Restorasi Paket Komplit):**
   - *Kriteria Lulus:* Tumbuh cepat, tetapi **tidak mencapai kas tak terbatas sebelum Hari 45**; rasio Faucet/Sink stabil di **1,15×–1,25×**; PNBP + overhead + upkeep menjaga kebutuhan optimasi tetap aktif.
3. **Pemain Ekspansi Agresif (*Over-Expander*, buka 20 koridor tapi hanya 3 KA):**
   - *Kriteria Lulus:* Terkena tekanan arus kas nyata dari *infra upkeep* dan segera diberi peringatan transparan di panel Keuangan (sehingga belajar menyeimbangkan ekspansi jalur dengan jumlah armada).
4. **Pemain Pasif (*Hoarder*, 5 KA tua tidak pernah overhaul):**
   - *Kriteria Lulus:* Kurva *aging* menaikkan biaya servis hingga mendorong pemain masuk Balai Yasa atau meremajakan armada.

---

## 9. Referensi Literatur & Sumber Riset

1. **Adams, E., & Dormans, J. (2012).** *Game Mechanics: Advanced Game Design*. New Riders / Peachpit Press — Fondasi teori *Machinations*, *Resource Flows*, *Positive & Negative Feedback Loops*, dan struktur ekonomi internal game.
2. **Schreiber, I., & Romero, B. (2021).** *Game Balance*. CRC Press / Taylor & Francis — Pemodelan kurva progresi, *cost scaling*, *payback period*, keseimbangan matematis vs dinamis, serta *transitive/intransitive balance*.
3. **Castronova, E.** *Building Sustainable Game Economies: The Three Design Pillars* (GDC Talk & *Synthetic Worlds*, University of Chicago Press) — Prinsip *Currency Stability*, *Price Rationality*, dan *Proper Allocation* dalam ekonomi virtual.
4. **Machinations.io & GDC Vault Sessions.** *Balancing Your Game Economy: Lessons Learned* & *Macroeconomics of a Game Economy* — Pemodelan *Faucets vs Sinks*, deteksi inflasi/hiperinflasi, dan simulasi Monte Carlo sebelum rilis.
5. **SCITEPRESS / Academic Research on Virtual Economies.** *Measuring Inflation within Virtual Economies using Deep Reinforcement Learning* — Analisis *Money Printer Quest Problem*, kontrol inflasi melalui *sinks* progresif, dan pengujian keseimbangan ekonomi berbasis agen.
6. **Frontiers in Psychology — Behavioral Game Design & Reward Schedules.** Kajian *Reward Prediction Error* dan jadwal penguatan non-tunai untuk menjaga motivasi pemain tanpa menyuntikkan mata uang cair berlebih.
7. **Studi Komparatif Desain Transport Tycoon.** Analisis komunitas & desain ekonomi *OpenTTD* (permasalahan *infinite snowball*), *Transport Fever 1 & 2* (tekanan *compounding maintenance* & pentingnya transparansi biaya infrastruktur), serta *Railway Empire / Railroad Tycoon* (integrasi kontrak korporasi & batas ruang jaringan).
