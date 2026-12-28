# Spesifikasi onboarding: Chapter 1 "Peluit Pertama"

Status: **usulan, belum diimplementasikan.**

Tanda pada angka:

- **[ukur]**: hasil menjalankan engine saat ini (mode Career, tempo mudah, CC 201 + 5 K3 + 1 P, seed 42 dan 7).
- **[usul]**: angka rancangan, perlu diuji lagi saat balancing.

## 1. Keputusan yang sudah ditetapkan

1. Pemain mulai dengan **satu** stasiun terbuka, dipilih dari sembilan: Gambir, Bandung, Cirebon, Yogyakarta, Semarang Tawang, Madiun, Surabaya, Malang, Jember.
2. Belum ada rel yang terbuka. Rute dibuka dengan **membeli akses koridor**, dan ini diajarkan di onboarding.
3. Misi memakai empat lapis: misi utama, arah perusahaan, kontrak, rekor.
4. Istilah di game dan dokumen adalah **Chapter**.
5. Tutorial tidak bergantung pada HP SepurChat.

"Surabaya" di dokumen ini berarti Surabaya Gubeng (SGU). Data game juga punya Surabaya Pasarturi (SBI).

## 2. Kenapa aturan sekarang belum bisa dipakai

| Masalah | Bukti | Akibat |
|---|---|---|
| Koridor pertama terkunci di 8 dari 9 stasiun | Koridor yang menempel meminta 1–4 armada, jadwal, atau trip. Gambir meminta riset elektrifikasi komuter. Hanya Bandung yang lolos. [ukur] | Pemain tidak bisa mulai |
| Satu rute terdiri dari banyak koridor kecil | Gambir–Bandung = 6 koridor, jadi 6 kali beli [ukur] | Pelajaran "beli koridor" jadi berulang dan membingungkan |
| Harga koridor tidak merata | Gambir–Bandung Rp 28,1 M + trainset Rp 12,8 M = Rp 40,9 M, padahal kas awal Rp 38 M [ukur] | Pilihan ini tidak terjangkau |
| Trainset dikirim ke stasiun yang belum dibeli | Dengan pembagian barat/timur sekarang: Bandung–Tasikmalaya, Cirebon–Purwokerto, Yogyakarta–Purwokerto, dan Semarang–Solo muncul di Jakarta Kota; Malang–Kediri dan Jember–Banyuwangi muncul di Surabaya. [ukur] | Lokasi kereta tidak masuk akal |
| Kereta penolong tidak punya jalur | Terjadi di enam rute yang sama, karena unitnya ada di Jatinegara atau Surabaya [ukur] | Kereta mogok tidak bisa ditolong |

## 3. Aturan baru yang dibutuhkan

### 3.1 Paket koridor perdana

- Satu pembelian membuka seluruh jalur dari stasiun awal ke kota tujuan, termasuk stasiun kecil di antaranya.
- Setiap stasiun awal menawarkan 2–3 paket (tabel di bagian 5).
- Syarat armada, jadwal, trip, OTP, dan riset tidak berlaku untuk paket ini. Lintasan Jabodetabek di dalam paket hanya terbuka untuk kereta jarak jauh, seperti pada awal game sekarang.
- Harga perdana = harga asli, dengan batas atas **Rp 60 juta per km** [usul]. Kas tersisa setelah koridor dan trainset menjadi Rp 11,0–19,4 M.
- Paket hanya berlaku sekali. Koridor berikutnya memakai harga asli.

### 3.2 Syarat koridor berikutnya

Syarat sekarang disusun untuk pemain yang mulai dari barat: makin ke timur, makin berat. Ganti menjadi syarat berdasarkan **urutan pembelian**:

| Pembelian | Syarat [usul] |
|---|---|
| Koridor ke-2 | 1 kereta beroperasi, 2 trip tuntas |
| Koridor ke-3 | 2 kereta, 6 trip tuntas |
| Koridor ke-4 dan seterusnya | 3 kereta, OTP minimal 75% |

Lingkar komuter Jabodetabek tetap dibuka lewat riset.

### 3.3 Bengkel awal

Stasiun awal selalu punya bengkel dan satu kereta penolong secara gratis. Bengkel ini hanya untuk merakit, parkir, dan mengisi solar. Overhaul tetap membutuhkan Balai Yasa, sehingga membeli Balai Yasa tetap punya nilai.

- Balai Yasa di atau dekat stasiun awal sudah ada untuk Gambir, Bandung, Cirebon, Yogyakarta, dan Surabaya.
- Belum ada untuk Semarang Tawang, Madiun, Malang, dan Jember.
- Gambir dan Jember tidak punya depo di data game. Gambir bisa memakai Manggarai karena ikut terbuka dalam paketnya. Jember perlu depo baru.

### 3.4 Jadwal bawaan

- Keberangkatan pertama: slot berikutnya, sekitar 10 menit simulasi setelah alokasi.
- Jeda balik bawaan: **90 menit**. Dengan 75 menit, empat rute dari atau ke Gambir hanya mencapai 2 trip per hari walau dijadwalkan 2× PP. Dengan 90 menit, semua pilihan di bagian 5 mencapai 4 trip per hari. [ukur]
- Tujuan bawaan relasi: kota tujuan paket yang dibeli.

## 4. Alur Chapter 1

| # | Tujuan di HUD | Yang dilakukan pemain | Yang dipelajari | Selesai saat |
|---|---|---|---|---|
| 1 | Pilih stasiun pertamamu | Memilih satu dari sembilan titik di peta | Setiap kota punya potensi penumpang dan medan berbeda | Stasiun dikonfirmasi |
| 2 | Beli akses koridor pertama | Membandingkan 2–3 koridor, lalu membeli satu | Kereta hanya bisa lewat di koridor yang aksesnya sudah dibeli | Koridor terbuka |
| 3 | Buat relasi ke [kota] | Mengetuk stasiun awal, memilih tujuan, menyimpan tarif bawaan | Relasi = asal, tujuan, dan tarif | Relasi tersimpan |
| 4 | Rakit trainset untuk relasi ini | Memakai paket siap pakai atau merakit sendiri | Lokomotif harus kuat, kereta harus punya listrik, kapasitas mengikuti permintaan | Trainset memenuhi syarat relasi dan terbeli |
| 5 | Tugaskan trainset ke relasi | Memilih trainset, menekan Tugaskan | Relasi baru menghasilkan uang setelah ada kereta yang bertugas | Slot keberangkatan terisi |
| 6 | Lihat kereta berangkat | Kamera mengikuti kereta, pemain mempercepat waktu | Kontrol kecepatan waktu | Kereta benar-benar berjalan |
| 7 | Buka detail kereta | Mengetuk kereta di peta | Posisi, penumpang, solar, perkiraan tiba | Panel detail dibuka saat kereta berjalan |
| 8 | Tunggu kereta tiba | Membaca laporan perjalanan | Pendapatan dikurangi biaya = hasil bersih | Trip pertama tuntas |
| 9 | Isi solar depo | Membeli solar | Stok depo habis setelah pengisian pertama | Stok depo di atas kebutuhan satu PP |
| 10 | Tambah perjalanan | Mengubah jadwal dari 1× menjadi 2× PP | Kereta yang sama bisa menghasilkan lebih banyak | Jadwal 2× PP disimpan |
| 11 | Pilih arah, lalu berkembang sendiri | Memilih arah perusahaan, lalu membeli koridor kedua **atau** trainset kedua **tanpa panduan** | Mengulang langkah 2–5 secara mandiri | Pembelian kedua selesai |

Catatan rancangan:

- Langkah 11 adalah ujian. Pemain mengulang hal yang sudah diajarkan tanpa sorotan tombol. Kalau banyak pemain berhenti di sini, berarti langkah 2–5 belum mengajar dengan baik.
- Langkah 9 berlaku untuk semua stasiun awal: stok depo 0 L saat kereta pertama tiba di seluruh 26 pilihan. [ukur]
- Langkah 10 terasa langsung: trip naik dari 2 menjadi 4 per hari, hasil bersih naik sekitar 1,6–2,7 kali. [ukur]
- Perjalanan pertama memakan 95–274 menit simulasi, atau sekitar 0,8–2,3 menit nyata pada kecepatan 30×. [ukur]
- Riset, perawatan, gangguan, kontrak PSO, jalur ganda, dan barang tidak muncul sebelum Chapter 2.

### Kartu tujuan (pengganti HP)

- Satu kartu kecil di HUD: satu kalimat tujuan, satu tombol "Tunjukkan", dan kemajuan "3 dari 11".
- "Tunjukkan" menyorot kontrol asli. Kartu tidak menutupi panel dan tidak melakukan aksi untuk pemain.
- Langkah dicek dari keadaan game, bukan dari tombol yang ditekan. Pemain yang sudah melakukan langkah berikutnya otomatis maju.
- "Lewati panduan" selalu tersedia. Pilihan stasiun dan koridor tetap berlaku, hanya kartunya yang hilang.
- SepurChat hanya untuk cerita dan kejadian. Chapter 1 harus bisa tamat tanpa membukanya.
- Pengatur kecepatan waktu harus tampil di HUD. Sekarang pengaturnya berada di panel cheat.

## 5. Sembilan stasiun awal dan paket koridornya

Harga asli, waktu, dan hasil bersih adalah [ukur]. Harga perdana adalah [usul]. Waktu adalah estimasi engine sekali jalan; waktu nyata di simulasi 4–44 menit lebih lama. Hasil bersih adalah per hari pada 2× PP dengan jeda 90 menit, belum termasuk biaya beli koridor dan trainset. ★ = koridor yang disarankan untuk pemain baru.

| Stasiun awal | Koridor | Jarak | Waktu | Harga asli | Harga perdana | Sisa kas | Bersih/hari |
|---|---|---|---|---|---|---|---|
| **Gambir** | ★ Cirebon | 220 km | 195 mnt | 22,1 M | 13,2 M | 12,0 M | 0,90 M |
| | Bandung | 175 km | 232 mnt | 28,1 M | 10,5 M | 14,7 M | 0,61 M |
| **Bandung** | ★ Tasikmalaya | 113 km | 184 mnt | 17,5 M | 6,8 M | 18,4 M | 0,51 M |
| | Gambir | 175 km | 232 mnt | 28,1 M | 10,5 M | 14,7 M | 0,58 M |
| | Cirebon | 227 km | 236 mnt | 23,0 M | 13,6 M | 11,6 M | 0,77 M |
| **Cirebon** | ★ Purwokerto | 135 km | 165 mnt | 9,7 M | 8,1 M | 17,1 M | 0,61 M |
| | Gambir | 220 km | 195 mnt | 22,1 M | 13,2 M | 12,0 M | 0,78 M |
| | Semarang Tawang | 225 km | 183 mnt | 18,3 M | 13,5 M | 11,7 M | 0,83 M |
| **Yogyakarta** | ★ Purwokerto | 166 km | 135 mnt | 13,8 M | 10,0 M | 15,2 M | 0,77 M |
| | Madiun | 159 km | 161 mnt | 14,7 M | 9,5 M | 15,7 M | 0,68 M |
| | Semarang Tawang | 178 km | 166 mnt | 12,1 M | 10,7 M | 14,5 M | 0,90 M |
| **Semarang Tawang** | ★ Solo Balapan | 117 km | 89 mnt | 6,0 M | 6,0 M | 19,2 M | 0,58 M |
| | Cirebon | 225 km | 183 mnt | 18,3 M | 13,5 M | 11,7 M | 0,87 M |
| | Surabaya Pasarturi | 273 km | 200 mnt | 14,2 M | 14,2 M | 11,0 M | 1,08 M |
| **Madiun** | ★ Surabaya | 163 km | 139 mnt | 12,0 M | 9,8 M | 15,4 M | 0,70 M |
| | Solo Balapan | 98 km | 84 mnt | 8,6 M | 5,9 M | 19,3 M | 0,41 M |
| | Yogyakarta | 159 km | 161 mnt | 14,7 M | 9,5 M | 15,7 M | 0,58 M |
| **Surabaya** | ★ Malang | 96 km | 146 mnt | 9,0 M | 5,8 M | 19,4 M | 0,54 M |
| | Madiun | 163 km | 139 mnt | 12,0 M | 9,8 M | 15,4 M | 0,74 M |
| | Jember | 193 km | 193 mnt | 14,1 M | 11,6 M | 13,6 M | 0,87 M |
| **Malang** | ★ Surabaya | 96 km | 146 mnt | 9,0 M | 5,8 M | 19,4 M | 0,53 M |
| | Kediri | 139 km | 188 mnt | 9,9 M | 8,3 M | 16,9 M | 0,73 M |
| | Jember | 193 km | 206 mnt | 14,1 M | 11,6 M | 13,6 M | 0,89 M |
| **Jember** | ★ Banyuwangi | 110 km | 121 mnt | 11,4 M | 6,6 M | 18,6 M | 0,41 M |
| | Malang | 193 km | 206 mnt | 14,1 M | 11,6 M | 13,6 M | 0,79 M |
| | Surabaya | 193 km | 193 mnt | 14,1 M | 11,6 M | 13,6 M | 0,80 M |

Yogyakarta–Solo sengaja tidak ditawarkan. Jaraknya hanya 61 km dan pada 1× PP hasil bersihnya mendekati nol. [ukur]

Perbedaan tingkat kesulitan antar stasiun cukup lebar. Usulan label di layar pilih stasiun:

- **Mudah**: Semarang Tawang, Yogyakarta, Cirebon
- **Sedang**: Gambir, Madiun, Surabaya, Malang
- **Menantang**: Bandung, Jember

Label ini penilaian dari tabel di atas (hasil bersih, harga, waktu), belum diuji ke pemain.

## 6. Hubungan dengan misi empat lapis

| Lapis | Isi | Kapan muncul |
|---|---|---|
| 1. Misi utama | Satu tujuan aktif. Chapter 1 = 11 langkah di atas | Sejak awal |
| 2. Arah perusahaan | Jarak jauh, layanan publik, atau barang. Dipilih ulang setiap chapter | Langkah 11 |
| 3. Kontrak | PSO, pemerintah, kargo. Ada tenggat, syarat, dan risiko | Chapter 2 |
| 4. Rekor | Misi hitungan lama ("20 trip", "5 armada") | Chapter 2, klaim lama tetap berlaku |

### Misi utama tidak boleh terikat wilayah

Dari 100 misi lama, 15 meminta stasiun tertentu, dan Chapter 3–6 disusun dengan urutan barat ke timur. Pemain yang mulai dari Jember sudah berada di wilayah Chapter 6 ("Jawa Timur & Tapal Kuda") sejak awal, tetapi harus menembus Jawa Tengah dan Jakarta dulu untuk menuntaskan Chapter 3–5. Misi utama perlu memakai ukuran relatif: "wilayah kedua", "kota besar di luar daerah asal".

Draf kerangka 10 chapter, untuk dibahas:

| Chapter | Masalah utama yang harus dipecahkan |
|---|---|
| 1. Peluit Pertama | Membuat satu kereta berjalan dan untung |
| 2. Dua Kereta, Satu Rel | Persilangan di jalur tunggal, keterlambatan, perawatan |
| 3. Wilayah Kedua | Keluar dari daerah asal, kontrak pertama |
| 4. Kelas dan Tarif | Eksekutif atau ekonomi, menghadapi pesaing |
| 5. Kota Besar | Menghubungkan stasiun awal ke Jakarta atau Surabaya |
| 6. Hari Buruk | Gangguan besar, cadangan, kereta penolong |
| 7. Rel yang Penuh | Jalur ganda, kapasitas stasiun, pembagian slot |
| 8. Tenaga Baru | Riset lanjutan, elektrifikasi, armada generasi baru |
| 9. Musim Lebaran | Lonjakan permintaan dengan armada terbatas |
| 10. Menyatukan Jawa | Merak sampai Ketapang dalam satu jaringan |

Chapter 5 menjadi tujuan jangka panjang yang berbeda untuk tiap stasiun awal. Pemain dari Gambir dan Surabaya diarahkan ke kota seberangnya.

## 7. Dampak ke kode

- `startingHub: 'west' | 'east'` menjadi ID stasiun. Dipakai di 12 file. Save lama: `west` → `GMR`, `east` → `SGU`, jaringan yang sudah terbuka tidak berubah.
- `tutorialStep` linear diganti daftar langkah yang dicek dari keadaan game. Save yang masih di tengah tutorial lama dianggap selesai agar pemain tidak tertahan.
- `evaluateSegmentUnlock` dan `unlockSegmentAction` perlu jalur khusus untuk paket perdana dan syarat berbasis urutan.
- `buyTrainsetAction` dan unit penolong memakai bengkel awal.
- `careerMissions.ts` masih menulis "BAB 1"–"BAB 10" dan "di Bab N". Semua diganti "Chapter", termasuk naskah Twine dan `game-design.md`.
- ID misi lama dipertahankan supaya hadiah yang sudah diklaim tidak hilang.

## 8. Ukuran keberhasilan

Belum ada pencatatan per langkah tutorial. Tambahkan event saat langkah mulai, selesai, dan dilewati, lengkap dengan stasiun awal dan lama waktunya.

Target awal [usul], tanpa data pembanding dari game ini:

- Kereta pertama berangkat dalam 5 menit nyata.
- Chapter 1 selesai dalam 15 menit nyata.
- Langkah 11 diselesaikan tanpa menekan "Tunjukkan" oleh sebagian besar pemain.

## 9. Yang belum diuji

- Keseimbangan ekonomi setelah Chapter 1, terutama jarak waktu sampai mampu membeli koridor kedua dan ketiga.
- Syarat koridor berbasis urutan (3.2).
- Alur UI dari awal sampai akhir. Angka di dokumen ini berasal dari engine, bukan dari pemain yang mencoba.
