import { BookOpen, Info, X } from 'lucide-react';
import { sfx } from '../audio/sfx';
import { useGameStore, type GuidebookTopic } from '../store/useGameStore';

interface GuideSection {
  id: GuidebookTopic;
  tabLabel: string;
  title: string;
  items: Array<{ heading: string; points: string[] }>;
}

export const GUIDEBOOK_SECTIONS: GuideSection[] = [
  {
    id: 'maintenance',
    tabLabel: 'Maintenance KAI',
    title: 'Sistem Maintenance Sarana 3 Tingkat',
    items: [
      {
        heading: '1. Pemeriksaan Habis Dinas (Harian)',
        points: [
          'Wajib setiap selesai perjalanan atau maksimal setiap 800 km.',
          'Otomatis dilakukan saat turnaround di stasiun akhir jika jeda ≥20 menit sim (≥15 menit saat tutorial) dan kas ≥Rp 18 juta.',
          'Melewati 800 km tanpa pemeriksaan memicu status Jatuh Tempo hingga Overdue.',
        ],
      },
      {
        heading: '2. Maintenance Berkala (P1, P3, P6, P12) / Depo',
        points: [
          'Mengikuti siklus 12 langkah KAI: P1 → P1 → P3 → P1 → P1 → P6 → P1 → P1 → P3 → P1 → P1 → P12.',
          'Dihitung mana yang tercapai lebih dulu: 30 hari kalender atau batas jarak seri lokomotif (CC 201 & BB 304: 15.000 km; CC 203: 17.500 km; CC 206: 20.000 km).',
          'Petak pegunungan (mountain) menghitung akumulasi jarak Maintenance 1,25× lebih cepat.',
          'Durasi & biaya di Bengkel Depo: P1 (3j · Rp 75 jt), P3 (6j · Rp 175 jt), P6 (12j · Rp 340 jt), P12 (24j · Rp 620 jt).',
        ],
      },
      {
        heading: '3. Overhaul / Maintenance Akhir (PA) / Balai Yasa',
        points: [
          'Dilakukan di Balai Yasa setiap 2 tahun (720 hari) untuk CC 201/BB 304 (350k km) & CC 203 (400k km), atau 4 tahun (1.440 hari) untuk CC 206 (450k km).',
          'Memakai bay khusus Balai Yasa (terpisah dari Bengkel Depo), durasi 72 jam sim, biaya 15% harga beli lokomotif, dan mereset seluruh siklus.',
        ],
      },
      {
        heading: 'Masa Tenggang & Overdue',
        points: [
          '<85%: Prima · 85–100%: Segera Jadwal · 100–115%: Jatuh Tempo (masa tenggang aman, belum BLB).',
          '115–135%: Overdue (penalti reputasi harian & risiko BLB mekanis bertahap).',
          '≥135%: Overdue Kritis (risiko gagal rem di pegunungan & pasti BLB jika dipaksa melewati 155%).',
        ],
      },
    ],
  },
  {
    id: 'depo_by',
    tabLabel: 'Depo & Balai Yasa',
    title: 'Peran Depo Singgah vs 6 Balai Yasa',
    items: [
      {
        heading: 'Depo Sarana (Maintenance Rutin & Singgah)',
        points: [
          'Tersedia di jalur cabang khusus pada stasiun besar dan stasiun menengah berdepo.',
          'Kereta yang dijadwalkan berangkat kembali dalam ≤2 jam tidak perlu langsir ke Depo dan langsung disiapkan di peron stasiun keberangkatan atau stasiun sekitar terdekat.',
          'Kereta dengan jeda >2 jam disimpan di Depo, lalu otomatis dilangsir kembali ke peron saat ≤30 menit sebelum berangkat.',
          'Depo menangani Maintenance rutin (Habis Dinas, P1–P12), pengisian solar, dan stok lokomotif cadangan.',
        ],
      },
      {
        heading: 'Balai Yasa (Perakitan Armada & Overhaul PA)',
        points: [
          '6 lokasi di peta: BY Manggarai (MRI), BY Kiaracondong (KAC), BY Cirebon Prujakan (CNP), BY Tegal (TG), BY Yogyakarta (YK), dan BY Surabaya Gubeng (SGU).',
          'Hanya 1 Balai Yasa terbuka di awal permainan (BY Manggarai untuk start Barat, BY Surabaya Gubeng untuk start Timur); 5 lainnya dibuka pemain setelah jalur stasiunnya terbuka.',
          'Seluruh perakitan rangkaian armada baru dilakukan di Balai Yasa yang aktif; membuka BY baru menambah +1 bay Overhaul PA.',
        ],
      },
    ],
  },
  {
    id: 'platforms',
    tabLabel: 'Peron & Jalur',
    title: 'Kapasitas Peron & Mekanik Pindah Jalur',
    items: [
      {
        heading: 'Jumlah Peron Menurut Kelas Stasiun',
        points: [
          'Stasiun Besar: 6 jalur awal, dapat diperluas hingga 12 jalur.',
          'Stasiun Menengah: 3 jalur awal, dapat diperluas hingga 6 jalur.',
          'Stasiun Kecil: 2 jalur awal, dapat diperluas hingga 3 jalur.',
        ],
      },
      {
        heading: 'Pindah Jalur & Langsir Manual',
        points: [
          'Buka drawer stasiun atau kereta untuk melihat isi Jalur 1..N secara real-time.',
          'Klik kereta pada jalur terisi lalu pilih jalur kosong untuk Pindah Jalur, atau klik Ke Depo / Langsir ke Peron untuk mengatur emplasemen secara manual.',
        ],
      },
    ],
  },
  {
    id: 'rescue',
    tabLabel: 'Darurat & NR',
    title: 'Kereta Penolong (NR), Hambatan & Insiden',
    items: [
      {
        heading: 'Kereta Penolong (NR) / Prioritas Utama #1',
        points: [
          'Ditempatkan di Depo Stasiun Besar dan dikerahkan langsung ke titik kereta BLB atau hambatan jalur.',
          'NR memiliki prioritas tertinggi: melaju tanpa silang atau disusul (kereta reguler otomatis mengalah di stasiun).',
          'Menugaskan lebih dari 1 unit NR pada hambatan berat (anjlokan/longsor/tabrakan) mempercepat pembersihan secara proporsional.',
        ],
      },
      {
        heading: 'Tabrakan, Korban Jiwa & Banjir',
        points: [
          'Gagal rem saat Overdue Kritis di pegunungan atau di belakang kereta berhenti dapat memicu anjlokan/tabrakan dengan korban jiwa yang ditandai langsung di peta.',
          'Banjir hanya dapat ditembus lokomotif diesel-hidrolik BB 304 yang disiagakan di depo stasiun.',
        ],
      },
    ],
  },
  {
    id: 'ops',
    tabLabel: 'Operasi & GAPEKA',
    title: 'Jadwal GAPEKA, Rotasi Idle & Keuangan',
    items: [
      {
        heading: 'GAPEKA & Jeda Langsir',
        points: [
          'Pastikan jeda turnaround ≥25 menit agar Pemeriksaan Habis Dinas berjalan otomatis dan ketepatan waktu (OTP) terjaga.',
          'Kereta dengan waktu tunggu panjang di stasiun ujung dapat dirotasi ke relasi lain (Dinas Idle) tanpa jadwal bentrok.',
        ],
      },
      {
        heading: 'R&D & Ekspansi Lintas',
        points: [
          'Buka seri lokomotif modern (CC 203, CC 206, BB 304), gerbong generasi baru (Stainless/New Gen), dan ekspansi lintas melalui menu R&D.',
        ],
      },
    ],
  },
  {
    id: 'rd',
    tabLabel: 'R&D & Ekspansi',
    title: 'Pohon Riset, Komponen Rekayasa & Ekspansi Karir',
    items: [
      {
        heading: 'Poin Riset (RP) & Dana Litbang',
        points: [
          'RP diperoleh otomatis dari perjalanan selesai (+4–6 RP), tutup buku harian (+12 RP), dan klaim misi karir (+25 RP).',
          'Pemain juga dapat mendanai Litbang Balai Yasa (+20 RP seharga Rp 2 M) kapan saja dari halaman R&D.',
        ],
      },
      {
        heading: 'Komponen Rekayasa Prasyarat Riset',
        points: [
          'Setiap tahap riset (Tier 1–5) memiliki 2–3 item komponen rekayasa yang harus dipenuhi lebih dulu (mis. Bogie Kecepatan Tinggi, Bodi Stainless Steel, Jaringan LAA 1500V DC).',
          'Arahkan kursor ke node untuk membuka detail. Pindahkan pointer ke kartu untuk memenuhi komponen. Klik atau tap node untuk pin, lalu tutup dengan tombol Tutup atau Esc.',
        ],
      },
      {
        heading: 'Sarana · Prasarana · Career Expansion',
        points: [
          'Sarana mengembangkan lokomotif dan gerbong. Prasarana mengembangkan stasiun, lintas, Depo, terminal, dan kelistrikan.',
          'Buka Career Expansion untuk melihat urutan prasyarat, RP dan kas yang diperlukan, lalu klik Riset Berikutnya.',
        ],
      },
    ],
  },
  {
    id: 'economy',
    tabLabel: 'Ekonomi & Kredit',
    title: 'Ekonomi Balanced Tycoon, Kredit Bank & MoU Pemerintah',
    items: [
      {
        heading: '1. Siklus Buku Mingguan (7 Hari Operasi) & KPI Eksekutif',
        points: [
          'Setiap 1 hari kalender GAPEKA membukukan 7 hari operasi komersial seragam untuk tiket, restorasi F&B, pasokan solar, TAC, gaji kru, dan upkeep prasarana.',
          'BOPO (OPEX ÷ Pendapatan × 100%): target sehat <60% (hijau), waspada 60–80% (kuning), kritis >80% (merah).',
          'BELF (Break-Even Load Factor): persentase keterisian kursi minimum agar relasi impas. RASK & CASK mengukur pendapatan vs biaya per Kursi-Km.',
        ],
      },
      {
        heading: '2. Yield Generasi Gerbong (Gen 1 → Gen 2 → Gen 3)',
        points: [
          'K3 106 (Gen 1) berkapasitas besar untuk lokal/PSO; K3 80 Premium (+62% yield) & K3 New Gen 72 (+98% yield) jauh lebih menguntungkan pada lintas antarkota.',
          'K1 Gen 2 (+18% yield), K1 Gen 3 (+38% yield), dan Suite LX 22 (+36% yield) memaksimalkan laba pada hub besar. Tarif di atas batas wajar (>1,35×) menurunkan permintaan tajam & menggerus reputasi.',
        ],
      },
      {
        heading: '3. Upkeep Prasarana, Overdraft & Kredit Bank KAI',
        points: [
          'Setiap stasiun terbuka, Depo, Balai Yasa, dan jalur ganda/LAA membebankan biaya tetap harian (Upkeep Prasarana) sehingga ekspansi peta harus diimbangi pendapatan.',
          'Kas negatif (< Rp 0) memicu bunga overdraft 1,5%/hari & penalti reputasi -1,5/hari. Manfaatkan KMK, KIA, atau Obligasi Prasarana di Tab Keuangan → Kredit (pelunasan dini menghapus seluruh bunga sisa tenor).',
          'Jika defisit bertahan < -Rp 15 M selama 3 hari berturut-turut, Restrukturisasi KemenBUMN otomatis cair agar operasi tetap berlanjut.',
        ],
      },
      {
        heading: '4. Kontrak Kerja Sama Kementerian & Pemda (MoU Koridor)',
        points: [
          'Ada 14 MoU lintas Jawa (Kemenhub DJKA, Kemenparekraf, KemenBUMN, Pemprov & Pemda) yang menanggung sebagian biaya pembukaan koridor terkunci.',
          'Instansi baru mengirim surat MoU setelah jaringan Anda sampai ke koridornya serta syarat trip, OTP, dan reputasi terpenuhi. Syaratnya tertera di Misi, tab Kerja Sama & PSO. Paling banyak dua surat menunggu bersamaan.',
          'Setiap surat punya batas hari. Surat yang tidak ditandatangani akan hangus, lalu bisa terbit lagi dengan nomor baru. Sisa hari tidak berkurang saat permainan ditutup.',
          'Pilih Skema A (dana patungan besar, syarat ketat) atau Skema B (dana lebih kecil, tarif & tenggat lebih longgar) di dalam surat, lalu tanda tangani.',
          'Kegagalan mengaktifkan relasi (termasuk stasiun wajib singgah) atau memenuhi kuota trip sebelum tenggat membuat seluruh dana patungan harus dikembalikan ditambah denda 10%. Reputasi turun dan MoU baru dibekukan 7 hari.',
        ],
      },
      {
        heading: '5. Tenggat & Denda Kontrak PSO dan Kargo',
        points: [
          'Kontrak PSO baru bisa diterima setelah stasiunnya terbuka dan sarana pesanannya diriset. Kontrak ekspansi perdana dari tutorial tidak menunggu riset.',
          'PSO harus tuntas dalam 8 hari (kontrak ekspansi perdana 14 hari). Bila gagal, uang muka kembali ditambah denda 10%, lalu kontrak bisa diambil lagi setelah 7 hari dengan trip dari nol.',
          'Kontrak kargo yang gagal mengembalikan uang muka ditambah denda 25% dan mengurangi 6 poin reputasi.',
          'Hitungan hari semua kontrak berhenti saat permainan ditutup. Peringatan muncul sehari sebelum tenggat.',
        ],
      },
    ],
  },
  {
    id: 'krl',
    tabLabel: 'KRL & LAA 1500V',
    title: 'Ekspansi KRL Commuter Line & Listrik Aliran Atas (LAA 1500V DC)',
    items: [
      {
        heading: '1. Membuka Ekspansi & Elektrifikasi Koridor Jawa',
        points: [
          'Selesaikan riset Commuter Line & Elektrifikasi Jabodetabek di menu R&D Prasarana untuk membuka Lingkar Jabodetabek, armada KRL Seri 205 (Gen 1), dan pemasangan LAA 1500V DC.',
          '66 petak awal (Jabodetabek & Yogyakarta–Solo) sudah pra-elektrifikasi; koridor Jawa lainnya dapat dipasang LAA 1500V DC lewat klik jalur di peta atau Tab Jaringan (diskon 15% dari riset Engineering LAA).',
          'Petak yang sudah ber-LAA ditandai aksen garis biru-cyan di peta 2D dan dilengkapi portal serta kawat kontak LAA di Stasiun 3D.',
        ],
      },
      {
        heading: '2. Armada KRL EMU (Gen 1 → Gen 3) & Stamformasi SF4–SF12',
        points: [
          'Rakit armada KRL di menu Armada → + Rakit → mode KRL Commuter: pilih KRL 205 (Gen 1), KRL i9000 (Gen 2, hemat listrik 10%), atau KRL CLI (Gen 3 aerodinamis, hemat listrik 18% dengan rem regeneratif).',
          'Gunakan preset stamformasi SF4, SF6, SF8, SF10, atau SF12 (kabin ganda depan-belakang otomatis, tanpa lokomotif diesel & tanpa Kereta Pembangkit P).',
          'KRL bebas konsumsi solar (0 L), tidak pernah tertahan BBM habis, dan mengangkut penumpang duduk + berdiri (crush load aman hingga 110%).',
        ],
      },
      {
        heading: '3. Relasi Komuter, Headway Rapat & Subsidi PSO Kemenhub',
        points: [
          'Buat relasi di menu Rute → + Relasi → mode KRL Commuter pada koridor yang 100% ber-LAA. Relasi KRL memakai dwell singkat (1–2 menit), turnaround 6–10 menit, dan jadwal hingga 36× PP per hari.',
          'Tarif KRL menggunakan 1 kelas tunggal (Rp 3.000–Rp 25.000). Jika tarif ≤ Rp 8.000 dan OTP ≥ 85%, Subsidi PSO Komuter Kemenhub aktif otomatis per penumpang.',
          'Perawatan rutin P1–P12 berlangsung di Depo KRL, sedangkan Overhaul PA KRL dipusatkan di Balai Yasa Manggarai.',
        ],
      },
    ],
  },
  {
    id: 'social',
    tabLabel: 'WargaNet & PR',
    title: 'Media Sosial WargaNet, Eskalasi Viral & Penanganan Complaint',
    items: [
      {
        heading: '1. Simulasi 16 Persona Warga Net & Eskalasi SLA',
        points: [
          'Kejadian nyata di lintas (telat ≥20 menit, KA mogok, AC mati akibat defisit daya, gerbong sesak >105%, tarif mahal, perawatan overdue, hingga layanan prima M1) memicu postingan 16 persona warga net Indonesia.',
          'Keluhan yang dibiarkan melewati batas waktu SLA akan dieskalasi bertahap dari NICHE → RAMAI → VIRAL, mengundang influencer organik menggoreng isu dan menggerus reputasi harian serta demand penumpang rute terkait.',
        ],
      },
      {
        heading: '2. Strategi Penanganan Complaint (Episode 2)',
        points: [
          'Bukti Kerja (Gratis, Bonus Tertinggi): perbaiki dulu akar masalah di lapangan (tambah Pembangkit P, perbaiki KA mogok, turunkan tarif, jadwalkan servis), lalu kirim bukti perbaikan untuk membalik sentimen publik.',
          'Voucher Service Recovery: memotong kas untuk meredam krisis ramai/viral secara cepat dan menghapus penalti demand rute.',
          'Klarifikasi Resmi (Gratis): efektif untuk keluhan ringan atau setelah perbaikan selesai. Jika dikirim saat masalah di lapangan belum beres, warga net akan merujak sebagai "klarifikasi template" (Backfire!).',
        ],
      },
      {
        heading: '3. Hire KOL / Influencer PR & Risiko Backfire #ad',
        points: [
          'Anda dapat mengontrak 8 KOL/influencer untuk meredam keluhan atau kampanye promosi rute sesuai profil audiens masing-masing.',
          'Perhatikan indikator risiko (Aman, Waspada #ad, Rawan Buzzer): menyewa artis atau akun meme saat OTP rendah (<75%) atau akar masalah berat belum beres berisiko tinggi dicap buzzer bayaran (#ad) dan memicu krisis viral baru.',
        ],
      },
    ],
  },
];

/** Compact Info button that opens the main Guidebook directly to the relevant topic */
export function InfoGuideButton({
  topic,
  label = 'Info',
  title,
}: {
  topic: GuidebookTopic;
  label?: string;
  title?: string;
}) {
  const openGuidebook = useGameStore((s) => s.openGuidebook);
  return (
    <button
      type="button"
      className={`info-guide-btn${!label ? ' is-icon-only' : ''}`}
      title={title ?? 'Buka panduan di Guidebook Utama'}
      aria-label={title ?? 'Buka panduan di Guidebook Utama'}
      onClick={(e) => {
        e.stopPropagation();
        sfx.click();
        openGuidebook(topic);
      }}
    >
      <Info size={11} />
      {label ? <span>{label}</span> : null}
    </button>
  );
}

export function GuidebookPanel({ onClose }: { onClose?: () => void } = {}) {
  const activeTopic = useGameStore((s) => s.guidebookTopic);
  const setGuidebookTopic = useGameStore((s) => s.setGuidebookTopic);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const handleClose = onClose ?? (() => setActivePanel(null));

  const current =
    GUIDEBOOK_SECTIONS.find((s) => s.id === activeTopic) ?? GUIDEBOOK_SECTIONS[0];

  return (
    <div className="game-panel-backdrop" onClick={handleClose}>
      <div
        className="game-panel"
        style={{ maxWidth: 680 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Guidebook Utama Sepur Simulator"
      >
        <div className="panel-header">
          <div className="panel-title">
            <BookOpen size={15} />
            <span>Guidebook Utama</span>
          </div>
          <button
            type="button"
            className="panel-close"
            aria-label="Tutup Guidebook"
            onClick={handleClose}
          >
            <X size={15} />
          </button>
        </div>

        <div className="panel-tabs">
          {GUIDEBOOK_SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              className={`tab-btn ${current.id === sec.id ? 'active' : ''}`}
              onClick={() => {
                sfx.click();
                setGuidebookTopic(sec.id);
              }}
            >
              {sec.tabLabel}
            </button>
          ))}
        </div>

        <div className="panel-body">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--ink)' }}>
              {current.title}
            </div>
            {current.items.map((item) => (
              <div key={item.heading} className="game-card" style={{ gap: 6 }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--cobalt)' }}>
                  {item.heading}
                </div>
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: 16,
                    display: 'grid',
                    gap: 4,
                    fontSize: 11.5,
                    lineHeight: 1.45,
                    color: 'var(--ink)',
                  }}
                >
                  {item.points.map((pt) => (
                    <li key={pt}>{pt}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
