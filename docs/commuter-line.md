# Commuter Line

Di mode karier, buka R&D → Commuter & LAA. Tombol KRL juga tersedia dari panel Armada, Rute, Jadwal, Depo dan Keuangan. Sandbox membuka armada dan jaringan yang sudah dimiliki tanpa syarat riset. Buka rel lain sebagaimana biasa.

## Menjalankan KRL pertama

1. Pilih **Mulai KRL Pertama**, lalu Jakarta Kota–Manggarai via Duri.
2. Pilih depo Jakarta Kota. Depo pertama termasuk dalam riset, depo tambahan dibayar saat konfirmasi.
3. Pertahankan Seri 205 delapan kereta. Satu rangkaian standar berharga Rp20 miliar. Kabin otomatis menghadap keluar.
4. Pilih **Seimbang**. Jam berangkat mengacu pada stasiun asal. Perjalanan pulang mengikuti waktu tempuh dan persiapan balik.
5. Tinjau estimasi satu hari penuh. Jika mulai siang, hanya sisa jadwal hari ini yang akan dijalankan. Menutup wizard sebelum konfirmasi tidak memotong kas.

Untuk mengganti formasi, jeda keberangkatan, tunggu armada selesai bertugas dan pilih **Atur jadwal → Ubah armada**. Kereta yang dilepas masuk inventaris depo. Pergantian seri tidak menghasilkan pengembalian uang. Formasi dinilai dalam satu seri dengan sistem kendali yang sama. Servis memakai interval 5.000 km dan slot depo khusus. Pemain yang mematikan servis otomatis harus menjalankannya dari rincian armada.

## Cara membaca hasil

Tarif dan subsidi dihitung per kelompok asal–tujuan saat turun. Jumlah penumpang fisik tidak dikalikan tujuh. Pendapatan tiket, subsidi dan biaya perjalanan memakai siklus komersial tujuh hari. Biaya harian fasilitas tetap mengikuti buku besar perusahaan. Laba berjalan di kartu relasi belum mencakup beban kru yang dibukukan pada penutupan hari. Perkiraan tidak memasukkan gangguan lintas, kereta diesel yang sedang menempati blok, penutupan untuk servis, utang maupun biaya jaringan bersama.

Proyek listrik memerlukan riset nasional. Pilih rel aktif di **Proyek LAA** dan danai setiap tahap. Petak bersertifikat tidak ditagih kembali. Contoh uji sepanjang 50 km di medan datar dengan jalur ganda, enam stasiun dan tiga gardu menelan Rp210 miliar selama 25 hari jika semua tahap langsung didanai. Progres berhenti di batas tahap saat pemain offline.

## Acuan uji simulasi

Jalankan `pnpm test src/sim/commuter.test.ts` untuk pengujian KRL. Angka berikut berasal dari konfigurasi awal satu rangkaian Seri 205, jadwal Seimbang, depo pertama, hari kerja, rel sudah dibuka dan tanpa layanan lain. Angka dibulatkan. Biaya mencakup pengoperasian depo pertama.

| Lintas | PP terjadwal | Penumpang tiba | Laba layanan | Margin |
|---|---:|---:|---:|---:|
| Jakarta Kota–Manggarai via Duri | 22 | 87.696 | Rp1.582 juta | 39,7% |
| Yogyakarta–Solo Balapan | 7 | 33.084 | Rp498 juta | 26,5% |
| Jakarta Kota–Bogor via Manggarai | 6 | 32.425 | Rp551 juta | 32,3% |
| Tanah Abang–Rangkasbitung | 7 | 33.351 | Rp510 juta | 26,7% |

Simulasi 90 hari layanan pertama mencakup akhir pekan dan servis. Keterisian rata-rata sekitar 77,3%, margin setelah biaya depo sekitar 37,5%, dan waktu pengembalian harga rangkaian sekitar 14 hari. Hasil ini tidak mengukur margin bersih seluruh perusahaan atau pengembalian proyek LAA nasional.

## Batas model

- Armada listrik menggunakan data layanan tersendiri di dalam save game, dengan waktu, kas dan pemeriksaan petak yang terhubung ke mesin utama. Jadwal KRL ditangani di panel KRL. KRL tidak dimasukkan sebagai lokomotif diesel dalam daftar armada reguler.
- Kebutuhan gardu diperkirakan dalam satuan rangkaian delapan kereta. Sambungan depo diverifikasi saat membuat layanan. Perjalanan kosong ke depo dan pencadangan peron bernomor belum dimodelkan.
- Pemeriksaan jadwal menilai kapasitas rotasi tiap layanan. Konflik antarlayanan diperiksa saat perjalanan berjalan. Model ini belum menjamin seluruh slot terbit bebas konflik.
- Uji campuran memuat 50 rangkaian KRL dan 30 rangkaian diesel di satu save. Rangkaian diesel dalam skenario ini belum dijadwalkan. Uji ini tidak mengukur FPS Android atau lalu lintas serentak 80 rangkaian.
