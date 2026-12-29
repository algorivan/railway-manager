# Indonesia Railway Manager — UI/UX Redesign Style Guide (`design.md`)

Panduan standar wajib desain antarmuka, mikro-kopi, ikonografi, tata letak layar penuh, pohon riset R&D, dan visualisasi peta untuk **Indonesia Railway Manager**.

---

## 1. Standar Soft-Touch Modern UI & Aturan Wajib Non-Wordy
- **Estetika Soft-Touch Modern (Bukan B2B SaaS Dashboard)**:
  - Gunakan pasangan tipografi **`Outfit`** (`500–700`, `tabular-nums` untuk kode stasiun besar, jam, harga, dan judul) + **`DM Sans`** (`400–600` untuk label sentence-case yang lembut). Hindari dominasi kapsul huruf kapital `800` monospace kaku.
  - Gunakan palet permukaan hangat: **Warm Porcelain (`#F7F6F2`)** untuk latar panel, **Pure White (`#FFFFFF`, `border-radius: 20px`)** dengan bayangan ambient lembut untuk kartu utama, serta **Soft Ivory (`#FAF8F4`)** tanpa garis tepi abu-abu kasar untuk placeholder form/input — **dilarang memakai kotak atau pill abu-abu dingin (`#eef3f8` + border `#c5d4e4`)**.
  - Pertahankan aksen identitas **Biru Sepur (`var(--cobalt)` / `#005A9C`)** dan **Oranye Sepur (`var(--rail-orange)` / `#EC7D00`)** pada CTA kapsul (`border-radius: 999px`), filter aktif, dan indikator operasional.
- **Wajib non-wordy & bebas mikro-telemetri berlebihan di SEMUA segmen, menu, drawer, dan kartu**:
  - Dilarang menaruh deskripsi detail, paragraf penjelasan, rumus teknis/akuntansi (`Bebas Solar · Regen -10%`, `BOPO`, `BELF`, `RASK`, `CASK`, `kWh/km`), maupun rincian `Laba hari ini` / `porsi` pada strip ringkasan seperti `Paket Default`.
  - Pemain cukup disajikan metrik inti yang relevan secara instan (mis. kecepatan & kapasitas pada katalog sarana, kode stasiun & jam keberangkatan–kedatangan bergaya boarding-pass, serta Pendapatan/Biaya/Laba Bersih pada keuangan).
- **Seluruh deskripsi detail & panduan wajib dimuat dalam ikon representasi `Info`**:
  - Setiap mekanik, tahap riset, atau segmen yang memerlukan penjelasan detail wajib diakses lewat **ikon/tombol kecil `Info`** (`<InfoGuideButton />` menuju **Guidebook Utama**) atau **kartu detail mengambang on-demand saat hover/klik** (khusus elemen interaktif seperti node pohon riset R&D).
  - Jangan pernah menampilkan blok teks penjelasan permanen di atas/bawah layar atau di dalam kartu default.
- **Hindari Tanda Pisah Garis Miring (`/` atau ` / `) di UI**:
  - Jangan gunakan tanda garis miring (`/`) sebagai pemisah antara label, posisi stasiun/peron, atau beberapa data berbeda (mis. hindari `Posisi / GMR / PERON JALUR 1` atau `Biaya / Durasi`).
  - Pisahkan elemen secara visual menggunakan **rounded-square badge**, **chip metrik kecil terpisah**, atau tata letak **baris/grid terstruktur**. Gunakan `<DataChips />` (`src/ui/Chips.tsx`) untuk beberapa data pendek dan `<StatusMark />` untuk syarat terpenuhi/belum.
  - Pengecualian: rasio jumlah tanpa spasi (`3/12`) boleh dipakai.

---

## 2. Tata Letak Full-Page Workspace, Bottom Dock Persisten & Smooth Scroll
- Menu berdensitas data/kanvas tinggi — **Armada (`FleetPanel`)**, **Rute (`RoutePanel`)**, **Jadwal (`TimetableBoardPanel`)**, **Depo (`DepotFuelPanel`)**, **Keuangan (`StaffFinancePanel`)**, dan **R&D (`ResearchPanel`)** — **tidak lagi menggunakan kotak modal floating sempit** yang memotong konten.
- Menu tersebut wajib dirender sebagai **halaman workspace penuh (`fullpage-workspace`)** dengan header navigasi terpadu (tombol kembali ke peta, judul + ikon `Info`, tab segmen, dan metrik inti).
- **Kerangka bersama `<FullpageWorkspace />`** (`src/ui/FullpageWorkspace.tsx`) memegang header, tab, dan rel panduan. Halaman baru memakai komponen ini, bukan menulis header sendiri. Di layar lebar isi halaman dibagi dengan kelas `ws-*` (`ws-masonry`, `ws-columns`, `ws-master-detail`); di ponsel semuanya satu kolom.
- Pada ponsel (`<= 560px`) judul halaman didahulukan: ikon judul, tulisan `Info`, dan awalan `Kas` disembunyikan, sedangkan tombol header minimal `36×36`.
- **Bottom Navigation Bar Persisten + Margin Bawah Menu**: `.hud-bottom-dock` (`z-index: 52`) wajib tetap tampil dan dapat diklik saat membuka menu apa pun (baik modal maupun full-page workspace). Seluruh menu (`game-panel-backdrop`, `fullpage-workspace`, dan `train-side-drawer`) wajib menyediakan ruang/margin bawah `--hud-dock-clearance` agar konten terbawah tidak pernah tertutup dock.
- **Smooth Scrolling & Custom Scrollbar**: `backdrop-filter: blur()` tidak dipakai di mana pun karena memicu recomposition berat saat scroll, jadi pakai latar yang cukup pekat; gunakan `overscroll-behavior: contain`, `contain: layout style paint`, `will-change: scroll-position`, dan scrollbar ramping bertema biru-oranye (`--cobalt` / `--rail-orange`).

---

## 3. Pohon Riset R&D Full-Page, Floating Hover/Click & Komponen Riset
- **Kanvas Pohon Riset Penuh (Anti-Cropped)**:
  - Gunakan tab **Sarana**, **Prasarana**, dan **Career Expansion**. Kontrol ukuran `−` / `Fit` / `+` tetap terlihat saat pemain menggulir pohon. Pertahankan ukuran minimum yang terbaca dan gunakan scroll jika kanvas melebihi layar.
- **Node Ringkas & Detail Mengambang (Hover + Click)**:
  - Node pada pohon riset hanya menampilkan identitas ringkas: label era/tier, judul pendek, status kunci/aktif, progres komponen (`X/Y`), dan biaya inti.
  - Hover membuka kartu detail di sisi node yang punya ruang. Kartu tetap terbuka saat pointer berpindah dari node ke detail, lalu tertutup setelah pointer meninggalkan keduanya. Klik atau tap untuk pin. Tutup dengan tombol tutup atau Esc.
  - Pada layar sempit, kartu mengikuti bawah viewport. Header, biaya, dan tombol buka riset tetap terlihat. Komponen dan prasyarat dapat digulir di badan kartu.
- **Sistem Komponen Prasyarat Riset**:
  - Setiap tahap riset (Tier 1+) memiliki daftar **item komponen rekayasa** yang wajib dipenuhi satu per satu (mis. *Desain Kabin Aerodinamis*, *Bogie Kecepatan Tinggi*, *Bodi Stainless Steel*, *Jaringan LAA 1500V DC*) sebelum tombol **Buka Riset** aktif.
  - Gunakan ilustrasi komponen isometrik dari atlas Sarana / Prasarana. Simpan nama dan biaya sebagai teks UI. Career Expansion menunjukkan urutan prasyarat, perkiraan biaya tersisa, dan tombol menuju riset berikutnya.

---

## 4. Disiplin Ikonografi
- Hindari penggunaan emoji dekoratif (`🔧`, `🏭`, `⚠`, `⛽`, `🔒`) secara berulang di dalam label, badge, atau tombol.
- Gunakan ikon vektor `lucide-react` secara hemat (maksimal 1 ikon representatif per header, tombol primer, atau pemicu `Info`; chip data cukup memakai tipografi bold/monospace + aksen warna).
- Warna semantik:
  - **Biru Aksen (`var(--cobalt)` / `#0064ad`)**: aksi utama & navigasi primer (termasuk tombol `+ Rakit` pada toolbar Armada dan penanda Depo).
  - **Oranye Sepur (`var(--rail-orange)` / `#f37021`)**: tab aktif, Balai Yasa, dan peringatan jatuh tempo.
  - **Hijau (`var(--emerald)`)**: kondisi prima, komponen terpenuhi, teknologi aktif, keuntungan.
  - **Merah (`var(--vermilion)`)**: gangguan aktif, overdue kritis, insiden/korban jiwa.
- **Iconic Price Tag (`<PriceTag />` / `.ui-price-tag`)**:
  - Seluruh tampilan harga (menu restorasi, biaya kontrak/lisensi vendor, harga lokomotif & gerbong, biaya perawatan, biaya riset R&D, dll.) **dilarang ditulis secara polosan**.
  - Wajib dikemas menggunakan komponen **Price Tag ikonik** (`.ui-price-tag` dengan ikon `Tag`, kapsul berbingkai, angka `tabular-nums` monospace, serta varian warna semantik `price`, `cost`, `fee`, `profit`, `free`).
  - Untuk total atau saldo pakai `total` (0 tampil `Rp 0`, bukan `Gratis`), untuk selisih pakai `signed`, untuk angka penuh pakai `exact`, dan untuk angka besar yang sudah berada di kartunya sendiri pakai `plain` (tanpa kapsul).

---

## 5. Tata Letak Navbar & Toolbar Simetris
- **Bar Atas (`TopBar`)**: di bawah `900px`, Simpan, Pengaturan, Guidebook, dan Suara masuk ke satu tombol menu (`.topbar-menu`). Yang tetap tampil adalah waktu, ponsel, Log Operasi, editor peta, kas, solar, dan reputasi, masing-masing minimal `40×40`. Lebar `640–899px` memakai satu baris, lebih sempit dari itu dua baris (`--hud-top-h` mengikuti).
- **Tampilan 3D (`Station3DModal`)**:
  - **Mode Sinematik** (tombol `Sinematik` atau tombol `H`) menyembunyikan seluruh HUD dengan satu klik. Hanya tersisa bar waktu, cuaca, sudut kamera, dan `Menu`, yang memudar setelah sekitar 3 detik tanpa sentuhan. Esc atau tombol kembali perangkat keluar dari mode ini dulu, baru dari tampilan 3D.
  - **Klik atau ketuk kereta** membuka kartu ringkas dengan tombol `Ikuti` dan `Detail`. Kereta yang tertutup bangunan tidak terpilih. Menggeser kamera tidak pernah memilih kereta.
- **Bottom Navigation Dock (`.hud-bottom-dock`)**: selalu menggunakan grid kolom dinamis yang persis sesuai jumlah menu (`repeat(7, minmax(0, 1fr))`) agar tidak pernah wrap atau overflow pada desktop maupun mobile.
- **Toolbar Armada (`FleetPanel`)**:
  - Search box (lebar dipersempit, `flex: 0 1 185px`), chip filter status, dan tombol khusus **`+ Rakit`** (aksen biru `var(--cobalt)`) berada sejajar dalam **satu container simetris**.
  - `Rakit` bukan tab datar generik, melainkan CTA biru primer di sisi kanan toolbar.
- **Kartu Trainset Armada (Collapsed vs Extended)**:
  - Saat *collapsed*, kartu trainset hanya menampilkan **nama trainset** + **posisi saat ini** (`Depo` / `Balai Yasa` / `Peron` / `Lintas`), beserta 2 tombol aksi kanan: **`Tugaskan Relasi`** dan **`Detail`**.
  - **`Tugaskan Relasi`** membuka **tabel daftar relasi tersedia** (default diurutkan dari **terbaru dibuat**, disertai pengurutan kolom/tombol Terbaru, Nama, Jarak, Armada), tombol **`+ Relasi Baru`**, serta opsi manual **`Parkir di Depo`** dan **`Parkir di Balai Yasa`** untuk perawatan.
  - **`Detail`** membuka ringkasan teknis & **Status Maintenance** visual (angka menonjol sisa `km`/`jam` + cincin persentase berwarna sesuai urgensi + selector tier perawatan 1-klik).
- **Detail Kereta (`TrainSideDrawer`)**:
  - **Status Maintenance 3 Baris + Kebersihan Terpadu**: pada side drawer, 3 tingkat perawatan (`Habis Dinas`, `Berkala`, `Overhaul PA`) disajikan dalam **3 baris vertikal penuh** agar tidak pernah overflow, dengan indikator **Kebersihan** & **Langsir** terintegrasi di dalam kontainer yang sama.
  - **Posisi Stasiun & Peron Berbentuk Rounded Square**: posisi stasiun, Depo/Balai Yasa, dan tombol pindah jalur (`J1`, `J2`, ...) wajib menggunakan penyajian visual **rounded square** (tanpa tanda pisah garis miring).
  - **Edit Susunan Visual Langsung + Lokasi Modifikasi**: saat pemain klik **Edit**, drawer melebar (*extended*) dan carousel rangkaian langsung menjadi editor visual menggunakan gambar asli sarana (`RealTrainUnitSvg`) — bukan sekadar teks dan panah. Pilihan lokomotif & tambah gerbong wajib menyertakan ilustrasi sarana, menampilkan lokasi fasilitas modifikasi (**Balai Yasa** atau **Depo**), serta menyediakan pintasan langsung ke menu yang bertanggung jawab (**Armada** / **Balai Yasa** / **Depo**).
- **Menu Rute (`RoutePanel`) Split Relasi & Perancang 3-Placeholder**:
  - Tab **Tarif** & **Jadwal** disatukan menjadi tab **Relasi** (`50%` kiri daftar relasi ringkas: nama, kode stasiun, trainset, penumpang, laba/rugi · `50%` kanan detail sub-tab `Jadwal GAPEKA` & `Tarif Relasi`), tanpa deskripsi BEP atau pesaing.
  - Halaman **`Tambah Relasi`** memakai layout 3-placeholder: kiri atas **Rancang Skema Relasi**, kanan atas **Supply & Demand** beserta tabel stasiun utama, dan bawah penuh **Preview Lintasan** (`RoutePreviewMap`) dinamis mengikuti Asal, Tujuan, dan Via.

---

## 6. Arsitektur Skalabel: Hub Terpadu Perawatan, Depo & Balai Yasa
Seluruh akses perawatan dan fasilitas disatukan dalam panel **Depo & Balai Yasa** dengan pola **Segmented Hub + Master-Detail**:
1. **Perawatan**: Ringkasan operasional harian (Solar, Bengkel Depo `P1–P12`, Overhaul `PA Balai Yasa`, Kereta Penolong `NR`, & Insiden/Hambatan Aktif).
2. **Depo**: Pencarian & filter Depo + daftar ringkas + inspektor Depo terpilih (kapasitas peron, KA singgah, stok lokomotif stasiun, servis loko, fokus peta).
3. **Balai Yasa**: Filter status (`Semua` / `Aktif` / `Terkunci`) + daftar 6 Balai Yasa (`BY Manggarai`, `BY Kiaracondong`, `BY Cirebon Prujakan`, `BY Tegal`, `BY Yogyakarta`, `BY Surabaya Gubeng`) + inspektor detail (buka kunci, kapasitas bay PA, tombol langsung rakit armada).
4. **Gudang & Beli Satuan**: Stok gudang + katalog pembelian satuan visual berkategori (`RealTrainUnitSvg` + filter `Semua`, `Lokomotif`, `Ekonomi`, `Eksekutif`, `Luxury`, `Makan & Pembangkit`).

---

## 7. Standar Kartografi Peta (`IsoWorldCanvas`)
- **Jalur Cabang Khusus Depo & Balai Yasa**: Depo dan 6 Balai Yasa ditempatkan pada **titik koordinat geografis terpisah** dari stasiun induknya dan dihubungkan oleh **jalur rel cabang (spur track)** tersendiri (biru-baja untuk Depo, oranye-baja untuk Balai Yasa).
- **Visualisasi Insiden & Korban Jiwa**: apabila terjadi tabrakan antar kereta, anjlokan, atau insiden dengan korban jiwa (`accidentIncidents` dengan `totalCasualties > 0`), peta menampilkan penanda lokasi insiden berwarna merah berkedip beserta label ringkas jumlah korban (mis. `TABRAKAN KA · 12 KORBAN`) tepat pada segmen lokasi kejadian.

---

## 8. Livery, Trainmark & Kustomisasi Gerbong
- **Cat pabrik**: rangkaian baru memakai cat pabrik, kecuali pemain sudah memilih livery perusahaan lewat `Pakai untuk kereta baru`. Ganti livery gratis.
- **Studio Livery** (`src/ui/livery/LiveryStudio.tsx`): halaman penuh yang dibuka dari tombol **Livery** di Armada atau di detail kereta. Pratinjau 3D selalu terlihat, dengan 3 tab: `Desain` (koleksi, impor, ekspor, preset), `Lapisan` (warna dasar, motif, teks, gambar), `Pasang` (pilih rangkaian).
- **Lapisan**: maksimal 12 per desain, digambar dari bawah ke atas. Lokomotif dan KRL mengikuti desain kereta sampai pemain mengaktifkan desain khusus.
- **Cat ditempel dengan proyeksi samping** (`src/three3d/customLiveryTexture.ts`) pada tinggi yang sama untuk semua sarana, supaya garis menyambung antar kereta. File GLB tidak berubah.
- **Gambar pemain** disimpan di perangkat (`src/livery/imageStore.ts`), bukan di simpanan game. Berbagi dan pindah perangkat lewat file `.sepurlivery`.
- **Tanpa merek**: preset tidak boleh memuat logo atau nama operator nyata.
- **Trainmark**: dibuat otomatis berformat `K3 0 26 01 JAKK` (kelas, 0, tahun, nomor urut, kode depo) dan dapat diubah di konfigurator.
- **Konfigurator Gerbong** (`CoachConfiguratorModal`): opsional via tombol **Kustom** pada kartu gerbong. Jalur cepat beli standar tetap 1 klik.
  - **Bogie** K5, K8, K9, K10 (batas kecepatan, kenyamanan, bobot).
  - **Susunan Kursi** berfokus pada jumlah seat (mis. 106, 80, 72 untuk Ekonomi) dengan denah kursi `SeatFloorplanSvg`.
  - **Fasilitas** (stopkontak, AC sentral, bagasi kabin, toilet vakum, PIDS, Wi-Fi & hiburan).
  - Setiap opsi menampilkan ilustrasi SVG (`CoachPartIllustrations.tsx`) dan selisih harga via `<PriceTag>`.
- **Prasyarat R&D**: bogie, kursi & fasilitas lanjutan terkunci di mode Karier sampai komponen riset terkait terpenuhi (mis. `BOGIE-K8`, `SEAT-50`, `BOGIE-K9`, suspensi udara). Kartu terkunci menampilkan ikon gembok dan membuka node riset terkait.
- **Blueprint**: konfigurasi gerbong dapat disimpan sebagai blueprint dan ditambahkan ulang ke rangkaian dengan 1 klik.

## 9. Layar Pembuka & Layar Muat
- **Malang ke Bandung** (`src/ui/menu/`): animasi 44 detik berisi Depo, Malang, Perjalanan, Bandung. Rangkaian selalu CC206, 4 Eksekutif, 1 Restorasi, 4 Ekonomi Premium, 1 Pembangkit. Semua posisi dihitung dari waktu (`dutyDayTimeline.ts`), lalu digambar oleh `drawDutyDay()`. Fungsi yang sama bisa dipakai Remotion untuk membuat trailer.
- **Urutan lapisan**: muka Stasiun Malang (`dutyDayBuildings.ts`) digambar setelah kereta, jadi kereta masuk ke balik bangunan. Terowongan menjadi transisi ke Bandung, dan kartu peta Jawa membesar selama kereta di dalamnya.
- **Bangunan tanpa merek**: bentuk mengikuti stasiun aslinya, tetapi logo operator dan nama toko nyata tidak digambar.
- **Adegan tidak boleh tertutup menu**: ruang bebas ditandai `.mm-stage-focus`, dan adegan dibingkai mengikuti elemen itu.
- **Satu tombol utama**: `Lanjutkan` bila ada simpanan, selain itu `Permainan Baru`.
- **Layar muat jujur**: kereta baru mencapai pemberhentian setelah tahapnya selesai (`journeyStages.ts`). Jangan menambah jeda buatan. Muat di bawah sekitar setengah detik tidak menampilkan layar muat.
- **Layar muat awal** (`src/boot/`) disisipkan ke `index.html` agar tampil sebelum JavaScript terunduh. Jaga ukurannya tetap kecil.
- **Menu berupa laman yang bergeser** (`src/ui/menu/`): Permainan Baru, Muat Simpanan, Akun Cloud, Galeri Armada, Panduan, dan Pengaturan dibuka sebagai laman penuh (`MenuPage`) yang bergeser masuk dari kanan, bukan jendela melayang. Kembali menggeser ke arah sebaliknya, juga lewat tombol atau gestur kembali perangkat (`useMenuPages`).
  - Hanya `transform` yang dianimasikan. Adegan latar dijeda dan kanvas 3D menunggu sampai laman tiba.
  - `Kurangi Animasi Dekoratif` dan setelan sistem `prefers-reduced-motion` mengganti laman tanpa geseran.

## 10. Struktur CSS
- Gaya dibagi per area di `src/styles/` dan diimpor berurutan oleh `src/styles/index.css`: `tokens`, `utilities`, `components`, `workspace`, `hud`, `phone`, `phone-apps`, `drawers`, `fleet`, `routes-timetable`, `depot-finance`, `research`, `missions`, `menu`, `editors`, `station3d`. Urutan impor menentukan aturan mana yang menang, jadi jangan diacak.
- Aturan baru ditaruh di modul areanya. Warna, bayangan, dan ukuran HUD diambil dari variabel di `tokens.css`.
- Gaya kecil yang berulang (jarak, ukuran huruf, warna teks, flex) memakai kelas utilitas `u-` dari `utilities.css`, misalnya `u-row u-gap-6 u-fs-11 u-c-muted`. `style={{}}` hanya untuk nilai yang dihitung saat berjalan atau yang jarang dipakai.
- Kelas utilitas selalu menang atas kelas komponen, sama seperti gaya inline. Kalau sebuah gaya harus berubah saat hover, aktif, atau di layar sempit, tulis di kelas komponen, bukan sebagai utilitas.
- Panel besar dipecah per tab dan per kartu di foldernya: `src/ui/fleet/`, `route/`, `depot/`, `finance/`, `trainDrawer/`, `vdu/`. Berkas panel hanya memegang tab dan state yang harus bertahan saat pindah tab.
- `src/ui/designGuards.test.ts` menggagalkan tes bila ada `backdrop-filter`, emoji dekoratif di antarmuka, modul CSS yang lupa diimpor, atau kelas `u-` yang tidak ada di `utilities.css`.
