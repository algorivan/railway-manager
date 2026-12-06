# Sepur Simulator — UI/UX Redesign Style Guide (`design.md`)

Panduan standar desain antarmuka, mikro-kopi, ikonografi, tata letak panel, dan visualisasi peta untuk **Sepur Simulator**.

---

## 1. Prinsip Anti-Wordy & Placeholder Informatif
- **Dilarang menulis paragraf panduan abu-abu** di dalam kartu operasional (`game-card`), banner, atau header tab.
- Setiap kartu hanya menampilkan **judul singkat + metrik numerik / chip status padat** (contoh: `P1 42% · PA 12%`, `6/12 Jalur`, `2/3 Bay`, `15k km / 30 hr`).
- **Placeholder informatif singkat**: untuk kondisi kosong atau keterangan ringkas pada daftar armada, gunakan 1 baris pendek informatif (mis. `Belum ditugaskan · siap rotasi`, `Idle di Depo · auto peron ≤1j`), bukan kalimat penjelasan panjang.
- **Tombol `Info` terpusat ke Guidebook Utama**: setiap mekanik yang butuh penjelasan mendalam cukup menampilkan tombol kecil `Info` (tanpa paragraf panjang). Klik tombol `Info` langsung membuka **Guidebook Utama** (`GuidebookPanel`) pada tab topik terkait (`Perawatan KAI`, `Depo & Balai Yasa`, `Peron & Jalur`, `Darurat & NR`, `Operasi & GAPEKA`).

---

## 2. Disiplin Ikonografi
- Hindari penggunaan emoji dekoratif (`🔧`, `🏭`, `⚠`, `⛽`) secara berulang di dalam label, badge, atau tombol.
- Gunakan ikon vektor `lucide-react` secara hemat (maksimal 1 ikon per header bagian atau tombol utama; chip data dan status cukup memakai tipografi bold/monospace + aksen warna).
- Warna semantik KAI:
  - **Biru Aksen (`var(--cobalt)` / `#0064ad`)**: aksi utama & navigasi primer (termasuk tombol `Rakit` pada toolbar Armada dan penanda Depo).
  - **Oranye KAI (`var(--kai-orange)` / `#f37021`)**: tab aktif, Balai Yasa, dan peringatan jatuh tempo.
  - **Hijau (`var(--emerald)`)**: kondisi prima, siap operasi, keuntungan.
  - **Merah (`var(--vermilion)`)**: gangguan aktif, overdue kritis, insiden/korban jiwa.

---

## 3. Tata Letak Navbar & Toolbar Simetris
- **Bottom Navigation Dock (`.hud-bottom-dock`)**: selalu menggunakan grid kolom dinamis yang persis sesuai jumlah menu (`repeat(7, minmax(0, 1fr))`) agar tidak pernah wrap atau overflow pada desktop maupun mobile.
- **Toolbar Armada (`FleetPanel`)**:
  - Search box (lebar dipersempit, `flex: 0 1 185px`), chip filter status, dan tombol khusus **`+ Rakit`** (aksen biru `var(--cobalt)`) berada sejajar dalam **satu container simetris**.
  - `Rakit` bukan tab datar generik, melainkan CTA biru primer di sisi kanan toolbar.

---

## 4. Arsitektur Skalabel: Hub Terpadu Perawatan, Depo & Balai Yasa
Agar tetap nyaman saat pemain membuka puluhan Depo dan hingga 6 Balai Yasa, seluruh akses perawatan dan fasilitas disatukan dalam panel **Depo & Balai Yasa** dengan pola **Segmented Hub + Master-Detail**:
1. **Perawatan**: Ringkasan operasional harian (Solar, Bengkel Depo `P1–P12`, Overhaul `PA Balai Yasa`, Kereta Penolong `NR`, & Hambatan Aktif).
2. **Depo**: Filter/pencarian Depo + daftar ringkas kiri/atas + kartu detail Depo terpilih (kapasitas peron, KA singgah di Depo, stok lokomotif stasiun, antrean servis loko).
3. **Balai Yasa**: Filter status (`Semua` / `Aktif` / `Terkunci`) + daftar 6 Balai Yasa (`BY Manggarai`, `BY Kiaracondong`, `BY Cirebon Prujakan`, `BY Tegal`, `BY Yogyakarta`, `BY Surabaya Gubeng`) + panel detail (buka kunci, kapasitas bay PA, tombol langsung rakit armada di BY terpilih).
4. **Gudang & Beli Satuan**: Stok gudang + katalog pembelian satuan visual.

---

## 5. Katalog Pembelian Satuan Visual & Terkategori
- Pembelian lokomotif/gerbong satuan **wajib menampilkan ilustrasi gambar sarana (`RealTrainUnitSvg`)** agar pemain mengenali bentuk & livery sarana.
- Wajib menyediakan **filter kategori jenis sarana**: `Semua`, `Lokomotif`, `Ekonomi`, `Eksekutif`, `Luxury`, dan `Makan & Pembangkit`.

---

## 6. Standar Kartografi Peta (`IsoWorldCanvas`)
- **Jalur Cabang Khusus Depo & Balai Yasa**: Depo dan 6 Balai Yasa ditempatkan pada **titik koordinat geografis terpisah** dari stasiun induknya dan dihubungkan oleh **jalur rel cabang (spur track)** tersendiri (biru-baja untuk Depo, oranye-baja untuk Balai Yasa) sehingga mudah dibedakan saat zoom in.
- **Visualisasi Insiden & Korban Jiwa**: apabila terjadi tabrakan antar kereta, anjlokan, atau insiden dengan korban jiwa (`accidentIncidents` dengan `totalCasualties > 0`), peta menampilkan penanda lokasi insiden berwarna merah berkedip beserta label ringkas jumlah korban (mis. `TABRAKAN KA · 12 KORBAN`) tepat pada segmen lokasi kejadian.
