# Indonesia Railway Manager / Desain Game

Panduan utama gameplay dan UX untuk pengembangan **Indonesia Railway Manager** di web/PWA dan Capacitor Android. Nilai balance, katalog, dan aturan perhitungan mengikuti implementasi yang dirujuk di setiap bagian. Gunakan aturan UX dan kriteria penerimaan sebagai target pengembangan. Tata letak, warna, ikon, dan mikro-kopi mengikuti panduan visual proyek. [Panduan visual `design.md`](design.md)

## 1. Peran pemain dan loop inti

Pemain mengelola operator kereta api di Jawa. Ia memilih layanan yang dibutuhkan penumpang, menyediakan sarana dan kru, menetapkan jadwal yang dapat dijalankan, lalu menangani kejadian yang mengubah rencana. Peta memperlihatkan akibat keputusan itu pada kereta, stasiun, dan lintas yang sama dengan yang digunakan di panel perencanaan.

1. **Baca peluang.** Pilih asal, tujuan, dan Via bila perlu. Bandingkan permintaan menurut kelas, jam, dan stasiun dengan kapasitas yang sanggup dilayani.
2. **Rancang layanan.** Rakit rangkaian, tetapkan tarif, pilih pemberhentian, dan atur jadwal pergi-pulang (PP) di GAPEKA. Periksa kebutuhan armada, waktu putar, dan konflik.
3. **Jalankan dinas.** Isi cadangan solar, tugaskan rangkaian ke slot, lalu amati kereta berpindah dari depo atau peron ke perjalanan terjadwal.
4. **Jaga operasi.** Tanggapi keterlambatan, stok BBM, batas kecepatan, dan Maintenance. Perbaiki penyebabnya dari detail KA, stasiun, lintas, atau fasilitas terkait.
5. **Evaluasi dan perluas.** Baca okupansi, ketepatan waktu (OTP), dan laba per relasi. Atur ulang tarif atau kapasitas, manfaatkan waktu idle, lalu investasikan laba dan poin riset ke layanan berikutnya.

Sesi pertama berhasil saat pemain memahami cara memberangkatkan KA dan menemukan dampaknya pada jadwal, solar, penumpang, dan kas. Karier jangka panjang menguji kemampuan menjaga jaringan yang lebih sibuk agar tetap tepat waktu, terawat, dan menguntungkan.

## 2. Awal permainan dan progres

| Pilihan | Perilaku permainan |
| --- | --- |
| **Karier** | Mulai pukul 06.30 WIB dengan Rp38 miliar, 1.200 L solar depo, tanpa rel, rangkaian, atau relasi. Akses awal berfokus pada KA penumpang dan sarana Gen 1. Misi utama per chapter memandu pemain lewat satu kartu tujuan di layar. |
| **Sandbox** | Mulai dengan Rp500 miliar dan 50.000 L solar depo. Tanpa misi utama; semua node dan lisensi R&D terbuka. Pemain tetap membeli koridor, merakit rangkaian, dan membuat layanan sendiri. |
| **Stasiun pertama** | Pemain memilih satu dari sembilan stasiun: Gambir, Bandung, Cirebon, Yogyakarta, Semarang Tawang, Madiun, Surabaya, Malang, atau Jember. Stasiun itu punya bengkel dan satu Kereta Penolong gratis. Rute pertama dibuka dengan membeli akses koridor ke satu dari 2–3 kota tujuan. |
| **Tempo Mudah / Realistis** | Waktu simulasi berjalan pada dasar 4× atau 1× waktu nyata, dikalikan pengaturan kecepatan aktif. Mode Karier dan Sandbox sama-sama dapat menggunakan kedua tempo. |

**Misi utama** membaca kondisi permainan. Chapter 1 dan 2 sudah ada; rancangan lengkapnya di `docs/skema-misi.md`. **Rekor** berisi 100 target jangka panjang yang tercatat sendiri dan memberi Poin Riset. Riset dan Rekor terbuka di Chapter 2, kontrak setelah Chapter 2 tuntas. **Kontrak PSO** adalah perjanjian layanan dengan syarat sendiri, seperti batas tarif, OTP, atau komposisi rangkaian. Panel kontrak memperlihatkan syarat, kemajuan, serta subsidi atau modal awal yang berlaku.

**R&D** menyediakan pohon **Sarana** dan **Prasarana**. Penuhi node pendahulu, setiap komponen, serta biaya kas dan RP. Di **Career Expansion**, pemain dapat melihat urutan prasyarat lintas pohon, total RP dan kas yang tersisa, serta tombol ke riset berikutnya. Kedua fondasi tersedia dari awal. Simpanan Karier lama mempertahankan riset dan lisensinya. Sandbox memberi akses ke semua node.

### Prasarana / Proyek yang bisa digunakan

| Tahap | Riset | Komponen utama | Dampak |
| --- | --- | --- | --- |
| 0 | Fondasi Prasarana Perkeretaapian | Standar awal jaringan | Membuka pilihan riset stasiun, lintas, Depo, dan terminal. |
| 1 | Standarisasi Peron Stasiun | Modul peron / akses penumpang | Biaya menambah peron −15% di Stasiun dan Depo. |
| 1 | Survei Lintas & Koridor | Geometri lintas / studi demand trayek | Biaya membuka koridor −10%. Syarat armada, konektivitas, GAPEKA, dan OTP tetap berlaku. |
| 1 | Equipment Bengkel Depo | Lift bogie / meja diagnostik | Biaya tambah slot bengkel −15%. |
| 1 | Terminal Barang & Jalur Siding | Siding / pelataran bongkar muat | Menjadi prasyarat lisensi KA Barang. |
| 2 | Restorasi Stasiun Heritage | Kanopi / akses dan wayfinding | Menjadi prasyarat lisensi KA Wisata. Reaktivasi jalur diproses lewat Koridor. |
| 2 | Kapasitas Jalur Ganda | Formasi rel / wesel penghubung | Biaya pembangunan jalur ganda −15% per petak. |
| 2 | Persinyalan & Interlocking | Deteksi petak / panel kendali | Membuka jalur riset stasiun transit dan elektrifikasi. |
| 3 | Stasiun Transit & Integrasi Trayek | Jembatan transfer / rencana integrasi | Memenuhi prasyarat sisi penumpang untuk ekspansi Commuter & LAA. |
| 3 | Engineering Listrik Aliran Atas | Portal LAA / proteksi traksi | Memenuhi prasyarat kelistrikan untuk ekspansi Commuter & LAA. |

### Career Expansion / Urutan pembukaan

- **KA Penumpang.** Fondasi tersedia sejak awal. Tingkatkan sarana dari Gen 1 melalui pohon Sarana dan biaya pembangunan melalui pohon Prasarana.
- **KA Barang.** Riset CC203 dan Terminal Barang & Jalur Siding, penuhi komponen lisensi, lalu buka ekspansi. Lisensi membuka jalur riset CC206 dan peningkatan RP dari perjalanan selesai.
- **KA Wisata.** Riset Eksekutif Gen 2, Kereta Makan M1, dan Restorasi Stasiun Heritage. Penuhi komponen lisensi untuk membuka jalur riset Suite Class dan peningkatan RP dari perjalanan selesai.
- **Commuter & LAA.** Lanjutkan Survei Lintas ke Persinyalan & Interlocking. Bangun kesiapan Stasiun Transit dan Engineering LAA, lalu lengkapi komponen program elektrifikasi. Lisensi membuka akses rel dan stasiun Lingkar Jabodetabek di pembuat relasi. Cabang ini berjalan mandiri dari lisensi barang dan wisata.

### Kandidat riset lanjutan

| Kandidat | Rangkaian riset | Hasil yang perlu didukung engine |
| --- | --- | --- |
| **Komuter Frekuensi Tinggi** | Catu traksi / Depo EMU / kontrol interval | Slot komuter dengan batas daya, peron, dan waktu putar. |
| **Feeder Regional** | Peron pendek / passing loop / integrasi PSO | Layanan pengumpan dengan transfer yang tercatat dan jadwal sambungan di stasiun transit. |
| **Logistik Antarmoda** | Kapasitas yard / peralatan handling / konsesi pelabuhan | Kontrak kargo dengan volume, slot terminal, waktu bongkar muat, dan pendapatan aktual. |
| **Ketahanan Lintas** | Drainase / pemantauan cuaca / penempatan NR | Gangguan dengan ETA pemulihan dan pengaruh tindakan mitigasi yang bisa diverifikasi. |
| **Wisata Heritage** | Akses stasiun / fasilitas wisata / layanan musiman | Demand musiman, pilihan stop, kapasitas peron, dan laba yang tercatat per layanan. |

Widget ilustrasi memakai dua atlas isometrik buatan ImageGen dalam palet biru, oranye keselamatan, dan abu baja. Aset tersimpan sebagai [atlas sarana](public/assets/research/rolling-stock-atlas.webp) dan [atlas prasarana](public/assets/research/infrastructure-atlas.webp). Setiap atlas memuat sembilan komponen dalam grid 3 × 3 dengan latar transparan dan tanpa label.

<details>
<summary>Prompt aset R&D</summary>

**Atlas Sarana.** Use case: stylized-concept. Asset type: square 3 by 3 sprite atlas for Indonesia Railway Manager railway management game research components. Draw exactly nine small orthographic isometric catalog illustrations, one centered per equal square cell in a strict three-column, three-row grid, generous empty padding around each silhouette, no contact between cells, no drawn grid, no labels, no text, no watermark. Row 1 left to right: blue and white Indonesian diesel locomotive cab shell standing alone, complete railway bogie with two wheelsets, brushed stainless passenger carriage body panel with windows. Row 2: two railway passenger seats on a short floor section, HVAC air conditioning cassette and air duct, brake disc and caliper next to a heavy railway coupler. Row 3: compact rolling stock catering galley bench, train traction motor alongside an electrical generator assembly, blue-tinted train window laminate and acoustic panel as a small separated stack inside the same cell. Art direction: collectible engineering miniatures, clean realistic materials, cobalt blue accents, safety orange details, steel charcoal highlights, soft top-left workshop lighting, crisp silhouettes suitable for 48px thumbnails, consistent camera and scale. Background: truly transparent outside each isolated object, without checkerboard, typography, symbols or backdrop.

**Atlas Prasarana.** Use case: stylized-concept. Asset type: square 3 by 3 sprite atlas for Indonesia Railway Manager railway infrastructure research components. Draw exactly nine individual compact orthographic isometric diorama thumbnails, centered in each cell of a strict equal three-column by three-row grid. Leave generous transparent padding on all sides of each cell, closed compact silhouettes, no drawn grid, no text, logos or labels. Row 1 left to right: railway boarding platform with canopy and tactile edge, compact railway signal with junction control cabinet, two parallel mainline railway tracks on ballast. Row 2: standalone railway turnout/crossover rail assembly on ballast, overhead electric catenary portal with short rail base and copper contact wire, blue railway depot maintenance shed with a short track and lifting jack. Row 3: commuter station concourse with stairs and footbridge, modular railway dispatch console plus miniature service-layout board, intermodal interchange island with short parallel railway platforms and a transfer walkway. Style: realistic miniature engineering collectibles, consistent three-quarter isometric projection, cobalt blue and safety orange accents, concrete gray and dark steel, soft top-left workshop lighting, crisp silhouettes readable as small UI illustrations. Use a truly transparent background around isolated pieces; no landscape, logos, outlines, numbers or decorative scenery.

</details>

Sumber implementasi [inisialisasi dan aksi progres](src/sim/engine.ts), [misi Karier](src/sim/careerMissions.ts), [kontrak dan jaringan](src/sim/javaData.ts), [pohon riset](src/sim/researchTree.ts).

## 3. Aturan operasi

| Sistem | Keputusan pemain dan hasil yang perlu terlihat |
| --- | --- |
| **Relasi dan lintas** | Bentuk jalur dari segmen terbuka. Via mengubah lintasan. Pilihan stop mengatur tempat penumpang naik dan turun. Untuk lintas terkunci, tampilkan syarat konsesi, biaya, dan akses yang diperoleh. Jalur tunggal memakai persilangan dan persinyalan. Jalur ganda memungkinkan pergerakan berlawanan tanpa konflik yang sama. |
| **Rangkaian** | Pilih lokomotif dan gerbong Ekonomi, Eksekutif, Luxury, Makan, atau Pembangkit sesuai ketersediaan. Pratinjau kursi per kelas, bobot, daya tarik, kebutuhan dan pasokan listrik, serta biaya. Rakit di Balai Yasa aktif. Bongkar-pasang mengembalikan unit ke inventaris dan memungkinkan stok dipakai lagi. |
| **GAPEKA** | Atur waktu berangkat pergi/balik, frekuensi PP, headway, stop, dan waktu putar. Grafik memperlihatkan jadwal lintas tengah malam (`H+1`), persilangan, penyusulan, kebutuhan rangkaian, dan konflik. Tunjukkan perbedaan waktu rencana dan waktu aktual. |
| **Penugasan dan rotasi** | Pilih slot tersedia atau gunakan alokasi otomatis. Mode pool membagi giliran dan jarak antarrangkaian. Slot tetap mengunci penugasan pada giliran yang dipilih. Dinas idle memakai jendela di stasiun yang sesuai dan perlu menyisakan waktu kembali untuk jadwal utama. Tampilkan waktu, stasiun, serta dampak sebelum perubahan dinas diterapkan. |
| **Stasiun dan depo** | Peron punya kapasitas dan okupansi. KA idle dapat masuk depo di stasiun yang mendukungnya serta dilangsir ke peron kosong menjelang keberangkatan. Inspektor menampilkan papan kedatangan/keberangkatan dan lokasi rangkaian. Tawarkan pindah jalur atau tambah peron dari konteks yang tepat. |
| **Solar** | Bedakan stok tangki depo dari BBM di lokomotif. Harga beli, ukuran tangki, konsumsi, dan jadwal menentukan cadangan. Saat layanan tertahan BBM, tunjukkan rangkaian yang terdampak, akses isi solar, dan slot keberangkatan berikutnya setelah status pulih. |
| **Maintenance** | Pemeriksaan Habis Dinas menjaga kesiapan harian. P1/P3/P6/P12 memakai slot bengkel depo. PA memakai slot Balai Yasa dan mengembalikan siklus Maintenance setelah selesai. Tampilkan jatuh tempo menurut waktu atau kilometer, estimasi selesai, biaya, dan dampak pada dinas. |
| **Gangguan** | Pisahkan menunggu sinyal, kehabisan BBM, berhenti luar biasa (BLB), dan lintas terhambat. TASPAT menjelaskan pembatas sementara. Pilihan pemulihan bergantung pada kondisi, antara lain penugasan Kereta Penolong (NR), pengalihan lewat lintas terbuka, pemindahan penumpang, atau kompensasi. Status pemulihan dan hasilnya harus terbaca di peta, inspektor, dan log. |

Bedakan **rangkaian fisik**, **relasi**, **slot GAPEKA**, dan **perjalanan aktual**. Satu rangkaian dapat bergantian menjalankan beberapa relasi. Keberadaan slot menunjukkan rencana layanan. Telemetri dan papan live menunjukkan kejadian yang sudah berlangsung atau sedang terjadi.

Sumber implementasi [model dan status](src/sim/types.ts), [jadwal dan operasi](src/sim/engine.ts), [fasilitas](src/sim/facilities.ts), [Maintenance](src/sim/maintenance.ts), [penumpang dan gangguan](src/sim/opsSystems.ts).

## 4. Ekonomi dan kualitas layanan

- **Permintaan** berubah menurut kelas, karakter stasiun, waktu, hari, frekuensi, tarif, reputasi, dan kualitas layanan. Saat menyarankan tarif atau penambahan kapasitas, tampilkan permintaan, kursi, dan okupansi per kelas agar pemain bisa memilih antara margin dan volume.
- **Pendapatan** datang dari tiket, layanan makan yang tersedia, dan subsidi PSO yang memenuhi syarat. Analisis laba per relasi memperlihatkan BBM, biaya penggunaan jalur (TAC), kru, dan Maintenance. Ringkasan perusahaan juga memperlihatkan pengeluaran seperti kompensasi dan investasi sesuai transaksi yang terjadi.
- **SDM** mencakup masinis, kondektur, teknisi, dan petugas stasiun. Pertumbuhan armada, fasilitas, dan jumlah stasiun mengubah kebutuhan. Gaji dan pelatihan berdampak pada biaya serta performa. Tampilkan target dan kekurangan per peran sebelum pemain menambah kuota.
- **Kepercayaan** dipengaruhi OTP, kondisi layanan, kebijakan refund, kompensasi, dan kejadian operasional. Pada BLB, manifest asal–tujuan menentukan penumpang yang bisa dipindahkan dan nilai refund atau bus pengganti. Tampilkan estimasi waktu dan biaya sebelum keputusan serta hasil aktual di log dan laporan keuangan.
- **Balance** diuji melalui pilihan yang punya konsekuensi. Frekuensi lebih tinggi dapat menangkap demand sekaligus menambah kebutuhan armada dan konflik. Tarif lebih tinggi dapat menekan okupansi. Jadwal yang padat dapat menghabiskan jendela Maintenance. Setiap perubahan balance perlu diperiksa pada layanan kecil, layanan padat, dan perjalanan lintas hari.

Sumber implementasi [permintaan, tarif, kru, dan TAC](src/sim/economy.ts), [manifest, kebijakan refund, dan kompensasi](src/sim/opsSystems.ts), [reputasi dan analisis keuangan](src/sim/engine.ts).

## 5. Peta, HUD, dan navigasi

Peta Jawa adalah layar operasi. Pertahankan posisi kamera saat pemain beralih dari penanda ke detail dan kembali ke peta. Gunakan marker stasiun, jalur cabang Depo/Balai Yasa, serta posisi rangkaian dan gangguan untuk menjawab **di mana**. Gunakan HUD, drawer, dan papan jadwal untuk menjawab **apa statusnya dan aksi apa yang tersedia**.

| Prioritas | Permukaan dan isi |
| --- | --- |
| **Operasi segera** | Top bar menampilkan jam simulasi, tempo, kas, stok solar, reputasi, dan OTP. Satu peringatan mendesak membawa pemain ke objek dan penanganannya. Badge di log menyimpan akses setelah toast hilang. |
| **Konteks aktif** | Daftar KA aktif, ticker, marker, dan drawer memuat status layanan terpilih, kecepatan, keterlambatan, tujuan, peron, atau sebab berhenti. Rincian berubah mengikuti objek dan tingkat zoom. |
| **Perencanaan** | Dock membuka Armada, Rute, Jadwal, Depo, Keuangan, R&D, dan Misi. Gunakan workspace penuh untuk Rute, Jadwal, dan R&D. Buku panduan, histori keuangan, katalog, dan rincian riset dibuka sesuai kebutuhan. |

**Navigasi.** Aksi penanganan mendesak idealnya paling banyak dua ketukan dari peringatan. Pertahankan kedalaman menu paling banyak tiga tingkat untuk tugas rutin. Sediakan Kembali atau Tutup yang terlihat, kembalikan fokus ke pemicu, dan pertahankan konteks KA, stasiun, atau relasi saat berpindah panel. FAQ mekanik masuk ke `Info` dan Guidebook Utama.

**Ponsel dalam game.** SepurChat menangani advisor dan skenario. Travelin! menunjukkan perjalanan dan tarif dari perspektif penumpang. StasiunDB, Radar KA, TASPAT, Demand, dan Kalkulator menyediakan alat inspeksi. Gunakan temuan dari aplikasi ponsel untuk membuka konteks terkait di peta atau panel utama. Pengelolaan armada, jadwal, fasilitas, dan kas tetap memakai dock dan panel operasional.

**Waktu dan pengaturan.** Gunakan jam dan tempo sebagai pintu masuk ke kontrol simulasi. Tampilkan status `Jeda` secara eksplisit ketika tick berhenti. Panel operasi biasa tetap menampilkan waktu yang sedang berjalan. Saat mengembangkan pengaturan, prioritaskan volume atau bisu, gerakan yang dikurangi, keterbacaan, dan kendali peta. Tampilkan hanya pilihan yang benar-benar bekerja pada platform tersebut.

Sumber implementasi [layar utama](src/App.tsx), [dock](src/ui/BottomDock.tsx), [HUD](src/ui/TopBar.tsx), [aplikasi ponsel](src/ui/PhoneAppsView.tsx), [peta dan gestur](src/game/IsoWorldCanvas.tsx).

## 6. Onboarding dan bantuan kontekstual

Perkenalkan satu keputusan saat pemain dapat langsung mencobanya. Dahulukan sorotan di peta atau dock, lalu petunjuk singkat pada kontrol yang relevan. Gunakan SepurChat untuk alasan dan pilihan, serta Guidebook untuk rincian yang ingin dibaca pemain. Kemajuan mengikuti tindakan yang berhasil dicatat engine.

| Tahap | Tindakan yang dipelajari | Bukti yang dilihat pemain |
| --- | --- | --- |
| Mandat dan Armada | Kenali konsesi dan advisor, lalu rakit KA dengan sarana awal. | Rangkaian baru muncul dengan status siap dan metrik yang valid. |
| Rute dan GAPEKA | Pilih relasi, baca demand, perbaiki jadwal latihan dini hari, dan tetapkan tarif. | Grafik menampilkan jadwal yang layak, stop terpilih, dan waktu putar. |
| Depo dan penugasan | Beli solar, pilih slot, dan konfirmasi keberangkatan. | Stok bertambah, penugasan tercatat, lalu KA muncul di papan dan peta. |
| Inspeksi dan pertumbuhan | Buka detail KA dan stasiun, cek jadwal jaringan, terima PSO, lalu tugaskan armada kedua. | Pemain dapat menelusuri hasil perjalanan dan melihat syarat kontrak. |
| Operasi lanjutan | Pelajari rotasi idle, profitabilitas, SDM, reputasi, dan penanganan gangguan saat pemicunya muncul. | Petunjuk mengarahkan ke relasi, rangkaian, atau peristiwa yang relevan. |

Tampilkan satu sasaran aktif. Izinkan dialog dikecilkan saat pemain mengisi formulir dan dibuka kembali dari SepurChat. Pemain yang melewati tutorial tetap berada dalam mode yang dipilih pada awal permainan. Sandbox memberi jalur latihan bebas bagi pemain yang ingin langsung bereksperimen. Skenario dinamis mengikuti kondisi simulasi, prioritas, dan jeda antarpesan.

### Storyboard / Peluit Pertama hingga Pemulihan Lintas

| Babak | Yang dilihat dan diklik pemain | Dampak yang bisa diperiksa |
| --- | --- | --- |
| **Peluit Pertama** | SepurChat menampilkan tombol yang membuka panel sesuai langkah. Dari **Buka Armada / Rakit**, pilih sarana, lihat total, lalu klik **Beli & Masuk Depo**. Lanjutkan rute, GAPEKA, solar, slot, dan inspeksi KA. | Kas, rangkaian, relasi, jadwal, serta status KA berubah saat tindakan di panel diterapkan. Membuka panel memberi kesempatan memeriksa pilihan dan biaya. |
| **Growth / Tinjau Layanan** | Buka **Panduan Operasi / Buka Keuangan**. Bandingkan pendapatan, BBM, kru, dan Maintenance. Pada tahap pesanan PSO, tombol **Buka R&D** menampilkan sarana yang masih diperlukan sebelum **Buka Armada / Rakit**. | Pemain dapat melihat kebutuhan RP dan kas sebelum membuka sarana, lalu memeriksa checklist dan total sebelum membeli. |
| **Special Event / Sambungan 12 Menit** | Widget membuka **Panduan Operasi** saat jadwal live menemukan KA pengumpan dan KA utama dengan jendela yang sempit. Pilih **Tahan X menit** atau **Pertahankan Slot**, lalu buka papan stasiun. | Pilihan berlaku untuk keberangkatan live itu. Holding menambah waktu tunggu dan delay hingga batas 12 menit. Papan stasiun dan log menunjukkan hasil. Jumlah penumpang yang berhasil pindah dan penambahan perjalanan khusus masih menjadi tahap desain berikutnya. |
| **Emergency / Pulihkan Lintas** | Alert mengarahkan ke **Panduan Operasi / Buka Detail KA**. Cek estimasi waktu dan biaya, lalu gunakan **Kirim NR** bila tersedia. Setelah evakuasi, **Buka Jadwal** memperlihatkan layanan yang perlu diperiksa. | Status NR, slot berikutnya, dan keterlambatan berasal dari simulasi yang berjalan. |

Home SepurOS menampilkan widget jam dan briefing sesuai kondisi. Swipe kiri atau kanan untuk berpindah antara **Utama / Peralatan**, atau tekan nama halamannya. Swipe dari tepi kiri ke kanan untuk kembali dari aplikasi. Tarik dari status bar untuk membuka Panel Cepat. Pertahankan tombol kembali dan home sebagai alternatif sentuh dan keyboard. Kurangi transisi saat perangkat meminta reduced motion.

Sumber implementasi [skrip tutorial](src/sim/tutorialDialogue.ts), [skenario dinamis](src/sim/scenarioEvents.ts), [SepurChat](src/ui/NarrativeCommsBar.tsx), [alur Twine](docs/twine/README.md).

## 7. Umpan balik, input, dan aksesibilitas

| Kejadian | Respons yang diperlukan |
| --- | --- |
| **Aksi berhasil** | Perbarui angka atau status di tempat tindakan dilakukan. Gunakan indikator visual singkat. Tambahkan suara pada kejadian penting seperti berangkat, rangkaian siap, atau pencapaian misi. |
| **Aksi tertahan** | Tampilkan penyebab dan cara memperbaikinya dekat kontrol. Contoh `Daya kurang 80 kW · Tambah pembangkit` dan `Peron penuh · Pilih jalur lain`. Pertahankan draf pemain. |
| **Perubahan berbiaya atau berdampak layanan** | Ringkas biaya, objek terdampak, dan kapan berlaku sebelum konfirmasi. Untuk dinas tertunda, tampilkan status menunggu dan opsi pembatalan yang sesuai. |
| **Gangguan aktif** | Tampilkan KA atau lintas, sebab, dan aksi pemulihan yang tersedia. Pertahankan status sampai selesai. Gabungkan notifikasi berulang saat waktu dipercepat atau setelah catch-up. |

- **Sentuh.** Tap memilih, drag menggeser peta, pinch memperbesar. Sediakan tombol zoom dan jalur pemilihan alternatif dari daftar KA atau stasiun. Targetkan area sentuh 44 × 44 CSS px untuk kontrol utama dan jaga tombol dari safe area sistem serta keyboard layar.
- **Mouse dan keyboard.** Scroll dan drag mengendalikan peta. Informasi dari hover juga harus tersedia lewat tap atau fokus. Gunakan fokus yang terlihat, urutan Tab sesuai alur, aktivasi Enter/Space, dan Esc untuk menutup lapisan aktif bila sesuai. Peta yang berbasis kanvas perlu padanan navigasi dari daftar atau pencarian.
- **Android.** Tombol Kembali menutup panel atau menghapus pilihan peta terlebih dahulu. Lindungi progres saat aplikasi masuk latar belakang. Uji viewport sempit, orientasi yang didukung, aplikasi kembali dari latar belakang, dan tombol sistem.
- **Sinyal.** Gunakan label dan bentuk bersama warna. Pertahankan keterbacaan saat suara dimatikan dan kontras peta berubah. Gerakan dekoratif dan haptik, bila ditambahkan, mengikuti preferensi pemain. Kejadian rutin tidak perlu menggeser fokus atau menutup kontrol aktif.

## 8. Simpan, waktu offline, dan konsistensi data

- Empat slot simpan menyimpan perusahaan secara mandiri. Penyimpanan lokal menggunakan IndexedDB dengan cadangan localStorage. Pertahankan mode, progres, dan identitas objek ketika format simpanan berubah. Alur simpan/muat di web dan Android mengikuti mekanik yang sama.
- Catch-up saat memuat mensimulasikan jeda mulai 60 detik dan membatasi waktu nyata yang dihitung hingga 72 jam. Gunakan tempo dasar perusahaan. Laporan merangkum perjalanan, penumpang, pendapatan, solar terpakai, dan hambatan. Grafik dan indikator membaca hasil simulasi yang sama.
- Aksi di panel dan simulasi waktu harus memakai aturan domain yang sama. UI membaca perkiraan dari fungsi perhitungan yang dipakai game. Validasi biaya, kapasitas, prasyarat, dan status saat menerapkan aksi. Jaga konsistensi GAPEKA, kas, okupansi peron, inventaris, serta kompensasi ketika aksi diulang atau terjadi bersamaan dengan tick.
- Peta memakai layanan tile eksternal. Untuk kondisi jaringan lambat atau putus, jadikan keterbacaan rel, stasiun, status, dan akses daftar sebagai target pengujian. Pada build Android, aset game ikut dibundel oleh Capacitor.

Sumber implementasi [penyimpanan](src/sim/storage.ts), [store dan tick](src/store/useGameStore.ts), [laporan offline](src/ui/OfflineReportModal.tsx), [tile peta](src/game/osmTileLayer.ts), [pengemasan](docs/PACKAGING.md).

## 9. Kriteria penerimaan perubahan

| Uji | Hasil yang harus bisa dibuktikan |
| --- | --- |
| **Karier baru** | Rakit KA, buat relasi, atur GAPEKA, isi solar, tugaskan slot, dan selesaikan perjalanan pertama. Kas, manifest, solar, jadwal aktual, dan langkah tutorial konsisten. |
| **Konflik dan lintas hari** | Jadwalkan beberapa KA melalui jalur tunggal hingga `H+1`. Grafik dan simulasi memperlihatkan waktu yang konsisten, kebutuhan rangkaian, serta titik persilangan. Rotasi idle menjaga slot layanan utama. |
| **Kegagalan dan pemulihan** | Picu BBM habis atau gangguan dalam skenario uji. Temukan sebab dari HUD, lakukan aksi yang tersedia, lalu pastikan jadwal, log, dan laporan keuangan menunjukkan hasil yang sama. |
| **Progres dan migrasi** | Buka riset setelah semua komponen terpenuhi, klaim misi sekali, simpan lalu muat ulang. Pastikan batas Karier, kebebasan Sandbox, dan simpanan versi lama tetap sesuai aturan. |
| **Input dan perangkat** | Jalankan tugas inti dengan sentuh dan mouse/keyboard. Periksa pesan panjang, panel sempit, suara bisu, fokus, tombol Kembali Android, dan data setelah resume. |

Gunakan `pnpm test` untuk regresi engine dan komponen. Tinjau [tes simulasi dan GAPEKA](src/sim/engine.test.ts), [tes gangguan](src/sim/opsSystems.test.ts), [tes progres dan slot](src/sim/researchProgression.test.ts), serta [tes alur panel](src/ui/RedesignHub.test.tsx). Cek pengalaman pengguna pada PWA dan APK debug untuk perubahan yang menyentuh input, penyimpanan, atau navigasi.

Prinsip prioritas HUD, navigasi dangkal, pengajaran kontekstual, dan umpan balik berlapis diadaptasi ke tugas manajemen kereta, dengan peta dan jadwal sebagai pusat keputusan. [Game UI UX / SkillDB](https://skilldb.dev/skills/game-design-skills/game-ui-ux)
