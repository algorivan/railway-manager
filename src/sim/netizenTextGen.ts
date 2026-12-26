/**
 * 100% Offline Procedural Indonesian Netizen Text Generator.
 *
 * Uses seeded deterministic PRNG + persona-specific Indonesian language styles
 * adapted from Seheta/netizen (MIT © 2026 Moddest Lab) to produce authentic
 * complaints, reviews, sarcastic replies, influencer quote-posts, and Episode 2
 * reactions bound to live Sepur-Simulator entities.
 */

import {
  NETIZEN_INFLUENCERS_BY_ID,
  NETIZEN_PERSONAS_BY_ID,
  type NetizenInfluencerSpec,
  type NetizenPersonaSpec,
} from './netizenCatalog';
import type {
  ComplaintActionKind,
  InfluencerId,
  InfluencerTakeKind,
  NetizenStanceLevel,
  PersonaId,
  SocialIssueCategory,
  SocialReachTier,
} from './netizenTypes';

export interface TextGenContext {
  companyName: string;
  companyCode: string;
  trainName?: string;
  routeName?: string;
  stationName?: string;
  delayMin?: number;
  fareRp?: number;
  loadFactorPct?: number;
  casualties?: number;
  diningItem?: string;
  otpPercent?: number;
  influencerHandle?: string;
  influencerName?: string;
}

export function stepPrng(rngState: number): { value: number; nextRng: number } {
  let t = (rngState + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextRng: (rngState + 0x6d2b79f5) | 0 };
}

export function pickFrom<T>(list: readonly T[], rngState: number): { item: T; nextRng: number } {
  const { value, nextRng } = stepPrng(rngState);
  const idx = Math.min(list.length - 1, Math.floor(value * list.length));
  return { item: list[idx], nextRng };
}

function formatRpShort(rp?: number): string {
  if (!rp || rp <= 0) return 'tiket mahal';
  if (rp >= 1_000_000) return `Rp ${(rp / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  return `Rp ${Math.round(rp / 1_000)} rb`;
}

function fillTemplate(tpl: string, ctx: TextGenContext): string {
  return tpl
    .replaceAll('{company}', ctx.companyName)
    .replaceAll('{code}', ctx.companyCode)
    .replaceAll('{train}', ctx.trainName || `KA ${ctx.companyCode}`)
    .replaceAll('{route}', ctx.routeName || 'lintas Jawa')
    .replaceAll('{station}', ctx.stationName || 'stasiun')
    .replaceAll('{delay}', String(Math.max(10, Math.round(ctx.delayMin ?? 25))))
    .replaceAll('{fare}', formatRpShort(ctx.fareRp))
    .replaceAll('{lf}', String(Math.round(ctx.loadFactorPct ?? 112)))
    .replaceAll('{casualties}', String(Math.max(1, Math.round(ctx.casualties ?? 1))))
    .replaceAll('{dining}', ctx.diningItem || 'menu Kereta Makan M1')
    .replaceAll('{otp}', String(Math.round(ctx.otpPercent ?? 70)))
    .replaceAll('{kol}', ctx.influencerName || 'influencer')
    .replaceAll('{kolHandle}', ctx.influencerHandle || '@kol');
}

const PERSONA_OPENERS: Record<PersonaId, { complaint: string[]; praise: string[] }> = {
  p01_emak: {
    complaint: [
      'YA ALLAH MIN {company}!!',
      'Aduh tolong banget nih pihak {company},',
      'Kecewa berat saya sama {company} hari ini!!',
      'Halo admin {company} mohon dibaca ya!!',
    ],
    praise: [
      'Alhamdulillah perjalanan bareng {company} hari ini lancar banget,',
      'MasyaAllah senang banget naik {company},',
      'Bunda-bunda kalau mau bepergian rekomen banget naik {company},',
    ],
  },
  p02_mahasiswa: {
    complaint: [
      'Anjir lah {company},',
      'Bjir serius nanya ke manajemen {company},',
      'Wkwk klasik banget nih {company},',
      'Heran deh sama {company},',
    ],
    praise: [
      'Gokil sih {company} lagi mode waras hari ini,',
      'Tumben nih {company} ngegas bagus banget,',
      'Jujurly respect sama {company},',
    ],
  },
  p03_ojol: {
    complaint: [
      'Waduh bang {company}, jangan begini dong,',
      'Ampun dah {company}, rakyat kecil lagi yang kena,',
      'Parah bener {company} hari ini,',
    ],
    praise: [
      'Mantap jiwa {company}, gas terus lancar jaya!',
      'Salut buat masinis sama kru {company},',
      'Kerjaan rapi begini baru mantap {company},',
    ],
  },
  p04_jaksel: {
    complaint: [
      'Sorry to say tapi {company} hari ini literally red flag banget,',
      'Honestly kecewa sih sama {company}, which is',
      'Gak habis thinking deh sama {company},',
    ],
    praise: [
      'Honestly worth every penny naik {company},',
      'Vibe-nya proper banget hari ini di {company},',
      'Literally best train experience bareng {company},',
    ],
  },
  p05_pns: {
    complaint: [
      'Mohon perhatian jajaran direksi {company},',
      'Yth. Manajemen {company}, izin menyampaikan keluhan:',
      'Sangat disayangkan pelayanan {company} hari ini,',
    ],
    praise: [
      'Apresiasi setinggi-tingginya untuk {company},',
      'Pelayanan {company} patut dicontoh instansi lain,',
      'Terima kasih {company}, perjalanan dinas sangat nyaman,',
    ],
  },
  p06_kol: {
    complaint: [
      'Utas singkat soal layanan {company} hari ini (1/3):',
      'Mari kita bedah pakai data kinerja {company} saat ini:',
      'Catatan kritis untuk operator {company}:',
    ],
    praise: [
      'Data tidak bohong, performa {company} sedang di puncak:',
      'Review objektif soal efisiensi layanan {company}:',
      'Kalau bagus ya kita puji, eksekusi {company} hari ini rapi:',
    ],
  },
  p07_genz: {
    complaint: [
      'Kocak bangettt sih {company} hari ini,',
      'Nangis bangettt liat kelakuan {company},',
      'Plis deh {company} jangan bikin emosi mulu,',
    ],
    praise: [
      'Menyalaaa {company}!! Valid no debat,',
      'Sumpah keren bangettt layanan {company},',
      'Auto bintang 5 sih buat {company},',
    ],
  },
  p08_religius: {
    complaint: [
      'Astaghfirullah, semoga segera diperbaiki ya {company},',
      'Mohon maaf izin mengingatkan pihak {company},',
      'Sangat prihatin dengan kondisi layanan {company},',
    ],
    praise: [
      'Alhamdulillah berkah dan amanah pelayanan {company},',
      'Semoga kru {company} selalu diberi kesehatan,',
      'MasyaAllah nyaman dan tertib sekali naik {company},',
    ],
  },
  p09_lurker: {
    complaint: [
      'Min {company}, tolong dicek ya,',
      'Baru kali ini komplain ke {company},',
      'Capek banget pulang kerja malah kena begini di {company},',
    ],
    praise: [
      'Jarang komen tapi kali ini {company} mantap,',
      'Hari ini {company} lancar, terima kasih.',
    ],
  },
  p10_buzzer: {
    complaint: [
      'Warga sudah resah nih sama {company}!',
      'Cek fakta di lapangan, {company} makin keteteran!',
    ],
    praise: [
      'Terbukti nyata kinerja {company} makin maju dan profesional!',
      'Jangan dengar nyinyiran, {company} pelayanan terbaik se-Jawa!',
    ],
  },
  p11_media: {
    complaint: [
      '[INFO LINTAS] Penumpang keluhkan layanan {company}:',
      '[VIRAL] Warga net soroti kendala operasional {company}:',
      '[KABAR REL] Sejumlah penumpang protes keras ke {company}:',
    ],
    praise: [
      '[KABAR BAIK] Layanan prima {company} tuai pujian penumpang:',
      '[SOROTAN] Ketepatan dan kenyamanan {company} jadi perbincangan positif:',
    ],
  },
  p12_karyawan: {
    complaint: [
      'Aduh {company}, baru juga mau ngejar meeting malah kena drama,',
      'Punten min {company}, ini gimana ceritanya ya wkwk,',
      'Tiap hari naik {company}, tapi hari ini parah banget sih,',
    ],
    praise: [
      'Nuhun pisan {company}, akhirnya bisa nyampe kantor santai!',
      'Asli enak banget perjalanan hari ini bareng {company},',
      'Mantul nih {company}, bisa kerja di gerbong dengan tenang,',
    ],
  },
  p13_edukatif: {
    complaint: [
      'Evaluasi terbuka untuk tim operasional {company}:',
      'Beberapa poin penting yang perlu segera dibenahi {company}:',
      'Sebagai pengguna rutin, izin memberi masukan objektif ke {company}:',
    ],
    praise: [
      'Standar pelayanan publik yang baik terlihat di {company}:',
      'Catatan positif untuk peningkatan mutu {company} hari ini:',
    ],
  },
  p14_pendukung: {
    complaint: [
      'Sebenarnya saya langganan setia {company}, tapi kali ini agak kecewa,',
      'Semoga segera membaik ya {company}, hari ini agak repot,',
    ],
    praise: [
      'Senang sekali lihat kemajuan {company} sekarang, mugi lancar terus,',
      'Langganan keluarga kami memang selalu {company}, nyaman pol!',
    ],
  },
  p15_boomer: {
    complaint: [
      'Selamat pagi/siang Pimpinan {company}. Mohon ditindak tegas,',
      'Sangat mengecewakan standar pelayanan {company} saat ini.',
    ],
    praise: [
      'Selamat dan sukses untuk Direksi {company}.',
      'Luar biasa kemajuan perkeretaapian bersama {company}.',
    ],
  },
  p16_petani: {
    complaint: [
      'Walah piye iki {company},',
      'Repot tenan rek kalau {company} begini terus,',
    ],
    praise: [
      'Matur nuwun {company}, perjalanan ke kota jadi enteng lan nyaman.',
      'Mantap tenan {company}, akses dari daerah makin gampang.',
    ],
  },
};

const CORE_OBSERVATIONS: Record<SocialIssueCategory, string[]> = {
  major_delay: [
    '{train} relasi {route} terlambat +{delay} menit di {station} tanpa kepastian jam berangkat.',
    'nunggu {train} di {station} udah molor +{delay} menit, jadwal GAPEKA ambyar semua.',
    '{train} ({route}) ngaret parah +{delay} menit, penumpang numpuk di peron {station}.',
    'perjalanan {route} naik {train} ketahan sinyal terus sampai telat +{delay} menit.',
  ],
  breakdown: [
    '{train} MOGOK di lintas {route}! Penumpang tertahan lama nunggu Kereta Penolong.',
    'lokomotif {train} ngadat di jalur {route}, semua perjalanan di belakang ikut ketahan.',
    '{train} mengalami gangguan teknis berat di sekitar {station}, penumpang bingung gak ada info jelas.',
  ],
  ac_deficit: [
    'gerbong {train} relasi {route} PANAS BANGET, AC mati gara-gara defisit listrik pembangkit!',
    'naik {train} berasa di sauna, AC redup lampu kedap-kedip di sepanjang {route}.',
    'kok bisa {train} jalan tanpa daya pembangkit cukup? AC kabin mati total bikin penumpang keringetan!',
  ],
  overcrowding: [
    'kabin {train} relasi {route} SESAK banget (okupansi {lf}%), penumpang sampai susah gerak!',
    'gerbong {route} penuh sesak {lf}%, tambah rangkaian dong jangan dibiarkan berdesakan gini.',
    'naik {train} hari ini kayak sarden ({lf}%), bayar tiket penuh tapi ruang gerak nol.',
  ],
  fare_gouging: [
    'tarif {route} dipatok {fare} gak ngotak mahalnya! Mending naik bus atau travel sekalian.',
    'harga tiket {route} ({fare}) kerasa mencekik banget dibanding fasilitasnya, pantes gerbong sepi!',
    'tarif {company} di {route} sekarang {fare}, dompet rakyat menjerit min!',
  ],
  unclean_cabin: [
    'kabin {train} bau dan kotor banget, sisa sampah trip sebelumnya belum dibersihkan!',
    'toilet dan lantai {train} relasi {route} kurang terawat, jeda pembersihannya terlalu mepet ya?',
    'kenyamanan {train} turun drastis, meja kursi lengket dan kabin terasa pengap.',
  ],
  overdue_maintenance: [
    '{train} bergetar keras dan remnya bunyi decit parah sepanjang {route}, perawatan depo telat ya?!',
    'ngeriii naik {train} barusan, suspensi keras banget kayak armada belum masuk Balai Yasa bertahun-tahun.',
    'keselamatan penumpang jangan main-main! {train} kerasa kurang layak jalan di jalur {route}.',
  ],
  accident_crisis: [
    'INSIDEN SERIUS di jalur {company} ({station}) dengan {casualties} korban! Audit keselamatan total sekarang juga!',
    'tragedi kecelakaan rel {company} di sekitar {station} ({casualties} korban) bikin publik merinding, mana tanggung jawab manajemen?!',
    'keselamatan transportasi publik dipertaruhkan pasca insiden {company} di {station} ({casualties} korban jiwa/luka).',
  ],
  ontime_praise: [
    '{train} relasi {route} tiba tepat waktu sesuai jadwal di {station}! Presisi banget OTP-nya.',
    'naik {train} hari ini anti-ngaret, berangkat pas menitnya, sampai {station} on-time!',
    'jadwal {route} makin rapi dan konsisten, berangkat kerja pakai {train} jadi tenang.',
  ],
  dining_praise: [
    'cobain {dining} di Kereta Makan M1 {train}, rasanya hangat, enak, dan pelayanannya ramah!',
    'perjalanan {route} naik {train} makin betah gara-gara jajan {dining} di gerbong restorasi M1.',
    'highlight trip naik {train} hari ini jelas {dining} di M1, harganya masuk akal dan bikin kenyang.',
  ],
  luxury_comfort: [
    'kabin {train} relasi {route} adem, kursi empuk, senyap banget sampai ketiduran pulas!',
    'pengalaman naik kelas unggulan {train} di {route} setara pesawat tapi tanpa ribet bandara.',
    'interior {train} bersih wangi dan AC dingin merata sepanjang {route}, puas maksimal!',
  ],
  expansion_hype: [
    'akhirnya relasi {route} resmi beroperasi! Warga sekitar {station} kebantu banget aksesnya.',
    'rute baru {route} dari {company} bikin perjalanan antar kota makin cepat dan praktis!',
  ],
};

const PERSONA_CLOSERS: Record<PersonaId, { complaint: string[]; praise: string[] }> = {
  p01_emak: {
    complaint: ['Bayar tiket gak murah loh!!', 'Tolong segera ditindak ya min!!', 'Kasihan ibu-ibu bawa anak kecil!'],
    praise: ['Semoga berkah dan makin laris ya!', 'Besok ajak keluarga naik lagi ah!'],
  },
  p02_mahasiswa: {
    complaint: ['Ini manajemennya tidur apa gimana wkwk.', 'Jangan cuma pinter bikin press release doang lah.', 'Benerin operasional dulu baru promosi!'],
    praise: ['Pertahanin ya jangan cuma hangat-hangat tai ayam.', 'Kalau konsisten gini auto langganan sih.'],
  },
  p03_ojol: {
    complaint: ['Cari duit lagi susah malah dibikin ribet.', 'Jangan cuek sama penumpang bang!'],
    praise: ['Jos gandos pokoknya!', 'Lanjutin terus pelayanan begini!'],
  },
  p04_jaksel: {
    complaint: ['Beneran ruin my whole day sih.', 'Needs serious evaluation ASAP.', 'Not worth the stress tbh.'],
    praise: ['Definitely gonna book again next week!', '10/10 no notes sih ini.'],
  },
  p05_pns: {
    complaint: ['Mohon evaluasi menyeluruh demi pelayanan publik.', 'Ditunggu tindak lanjut nyatanya.'],
    praise: ['Semoga standar ini terus terjaga.', 'Sukses selalu untuk seluruh kru bertugas.'],
  },
  p06_kol: {
    complaint: ['Kalau KPI layanan turun, demand bakal kabur ke moda lain.', 'Transparansi dan eksekusi cepat adalah kunci.'],
    praise: ['Efisiensi operasi seperti ini yang bikin pelanggan loyal.', 'Fondasi bisnis yang sehat dimulai dari OTP.'],
  },
  p07_genz: {
    complaint: ['Capek bangettt liatnya wkwk.', 'Plis min jangan bikin viral negatif lagi.', 'Skor minus seribu hari ini!'],
    praise: ['Fix jadi kereta favorittt!', 'Bintang lima tanpa tapi!'],
  },
  p08_religius: {
    complaint: ['Semoga manajemen diberi kesadaran untuk berbenah.', 'Hak penumpang wajib dipenuhi dengan amanah.'],
    praise: ['Barakallah untuk seluruh tim di lapangan.', 'InsyaAllah makin berkah usahanya.'],
  },
  p09_lurker: {
    complaint: ['Tolong diperbaiki.', 'Semoga besok gak kejadian lagi.'],
    praise: ['Mantap, pertahankan.', 'Terima kasih pelayanannya.'],
  },
  p10_buzzer: {
    complaint: ['Wajib viralkan biar manajemen bangun!', 'Rakyat pantau terus kinerjanya!'],
    praise: ['Maju terus layanan transportasi kebanggaan!', 'Bukti nyata kerja keras direksi!'],
  },
  p11_media: {
    complaint: ['Hingga berita ini diturunkan, warganet menanti respons resmi manajemen.', 'Tagar keluhan mulai ramai di linimasa.'],
    praise: ['Warganet berharap standar kualitas ini merata di seluruh lintas Jawa.', 'Kinerja positif ini mendongkrak kepercayaan publik.'],
  },
  p12_karyawan: {
    complaint: ['Bikin telat absen kantor aja wkwk.', 'Aduh hadeuh, tolong beresin dong min.'],
    praise: ['Anti macet tol, pulang kerja jadi hepi.', 'Mantap pisan, besok naik lagi!'],
  },
  p13_edukatif: {
    complaint: ['Semoga jadi bahan perbaikan sistemik, bukan sekadar minta maaf.', 'Komunikasi krisis dan perbaikan teknis harus berjalan beriringan.'],
    praise: ['Kualitas layanan seperti ini mendorong masyarakat beralih ke angkutan rel.', 'Apresiasi untuk konsistensi tim operasi.'],
  },
  p14_pendukung: {
    complaint: ['Tetap semangat berbenah ya min, kami masih percaya.', 'Semoga lekas normal lagi perjalanannya.'],
    praise: ['Makin bangga naik kereta api!', 'Semoga makin jaya terus!'],
  },
  p15_boomer: {
    complaint: ['Mohon pimpinan segera turun ke lapangan mengecek langsung.', 'Utamakan keselamatan dan disiplin waktu.'],
    praise: ['Teruskan pengabdian terbaik untuk penumpang.', 'Salam sehat dan selamat bertugas.'],
  },
  p16_petani: {
    complaint: ['Mbok ya dibenerke dulu biar rakyat nyaman.', 'Semoga cepat beres ya mas.'],
    praise: ['Mugi lancar sak teruse!', 'Penak banget saiki numpak sepur.'],
  },
};

const CATEGORY_HASHTAGS: Record<SocialIssueCategory, string[]> = {
  major_delay: ['#GAPEKA', '#KeretaTelat', '#InfoLintas'],
  breakdown: ['#KeretaMogok', '#GangguanRel', '#DaruratLintas'],
  ac_deficit: ['#ACKeretaMati', '#GerbongPanas', '#KeluhanPenumpang'],
  overcrowding: ['#GerbongSesak', '#TambahRangkaian', '#Komuter'],
  fare_gouging: ['#TarifTiket', '#TiketMahal', '#SuaraPenumpang'],
  unclean_cabin: ['#KebersihanKA', '#LayananKabin'],
  overdue_maintenance: ['#KeselamatanRel', '#AuditSarana', '#BalaiYasa'],
  accident_crisis: ['#DaruratKeselamatan', '#InvestigasiRel', '#Breaking'],
  ontime_praise: ['#TepatWaktu', '#OTPPrima', '#NaikKereta'],
  dining_praise: ['#KeretaMakanM1', '#KulinerKereta', '#Restorasi'],
  luxury_comfort: ['#KabinNyaman', '#ReviewKereta', '#NaikSepur'],
  expansion_hype: ['#RuteBaru', '#KonektivitasJawa', '#InfoKereta'],
};

export function generateSocialPostCopy(
  persona: NetizenPersonaSpec,
  category: SocialIssueCategory,
  isComplaint: boolean,
  ctx: TextGenContext,
  rngState: number
): { text: string; hashtags: string[]; nextRng: number } {
  let rng = rngState;
  const toneKey = isComplaint ? 'complaint' : 'praise';
  const openerPick = pickFrom(PERSONA_OPENERS[persona.id][toneKey], rng);
  rng = openerPick.nextRng;
  const obsPick = pickFrom(CORE_OBSERVATIONS[category], rng);
  rng = obsPick.nextRng;
  const closerPick = pickFrom(PERSONA_CLOSERS[persona.id][toneKey], rng);
  rng = closerPick.nextRng;

  const rawText = `${openerPick.item} ${obsPick.item} ${closerPick.item}`;
  const text = fillTemplate(rawText, ctx);
  const tagPool = CATEGORY_HASHTAGS[category];
  const companyTag = `#${ctx.companyCode.replace(/[^A-Za-z0-9]/g, '') || 'Sepur'}`;
  const hashtags = [tagPool[0], companyTag];
  return { text, hashtags, nextRng: rng };
}

const ORGANIC_NEGATIVE_REPLIES = [
  'Bener banget! Barusan aku juga ngalamin di {route}, parah sih {company}.',
  'Wkwk tiap bulan ada aja dramanya {company}, evaluasi dong min!',
  'Valid banget keluhannya, kemarin naik {train} juga kejadian serupa.',
  'Up biar rame! Manajemen {company} harus baca keluhan penumpang nih.',
  'Pantesan pada pindah ke travel, pelayanan di {route} lagi turun drastis.',
  'Setuju 100%, bayar tiket gak gratis tapi fasilitas di {train} begini amat.',
];

const ORGANIC_NEUTRAL_REPLIES = [
  'Lagi ada gangguan lintas atau perbaikan jalur ya di sekitar {station}?',
  'Coba mention akun resminya {company}, biasanya kalau lagi ramai baru ditanggepin.',
  'Semoga lekas normal lagi ya, besok aku ada jadwal naik {route} soalnya.',
  'Ada update terbaru dari stasiun {station}? Penasaran kondisinya sekarang.',
];

const ORGANIC_POSITIVE_REPLIES = [
  'Setuju banget! Kemarin naik {train} juga nyaman dan tepat waktu kok.',
  'Alhamdulillah makin membaik ya {company}, pertahankan terus pelayanannya!',
  'Real no hoax sih, rute {route} sekarang jauh lebih rapi dibanding dulu.',
  'Langganan banget naik {train}, krunya juga ramah-ramah!',
];

export function generateOrganicReplyText(
  stance: NetizenStanceLevel,
  ctx: TextGenContext,
  rngState: number
): { text: string; nextRng: number } {
  const pool =
    stance <= 1
      ? ORGANIC_NEGATIVE_REPLIES
      : stance === 2
        ? ORGANIC_NEUTRAL_REPLIES
        : ORGANIC_POSITIVE_REPLIES;
  const pick = pickFrom(pool, rngState);
  return { text: fillTemplate(pick.item, ctx), nextRng: pick.nextRng };
}

export function generateInfluencerTakeText(
  inf: NetizenInfluencerSpec,
  take: InfluencerTakeKind,
  category: SocialIssueCategory,
  isPaid: boolean,
  ctx: TextGenContext,
  rngState: number
): { text: string; nextRng: number } {
  let pool: string[];

  if (isPaid) {
    if (inf.id === 'i_railfan') {
      pool = [
        'Baru aja dapat update resmi & cek langsung operasional {company} di {route}. Tim teknis sedang bergerak berbenah, yuk kita kawal bareng! #ad',
        'Kolaborasi bareng {company}: saya cek langsung standar perbaikan {train} di lintas {route}, progresnya transparan dan terukur. #ad',
      ];
    } else if (inf.id === 'i_base') {
      pool = [
        '[sepur! #ad] Info dari min {company} nih nder: layanan {route} lagi ada pembenahan & promo menarik, yuk spill pengalaman positif kalian!',
        '[sepur! #ad] Buat yang mau jalan via {route}, cek update terbaru dari {company} ya nder, makin nyaman!',
      ];
    } else if (inf.id === 'i_kol_ekonomi') {
      pool = [
        'Bahas objektif bareng {company} (#ad): kalau dihitung biaya vs waktu tempuh di {route}, kereta tetap kompetitif selama OTP terus dijaga.',
        'Catatan kerja sama edukasi (#ad): {company} lagi fokus pembenahan layanan {route} dan efisiensi operasional.',
      ];
    } else if (inf.id === 'i_meme') {
      pool = [
        'POV: lagi kesel eh tau-tau {company} gercep beresin {route} wkwk. Yuk kasih kesempatan kedua guys! #ad',
        'Plot twist hari ini: {train} dari {company} ternyata udah makin kece! Gas cobain #ad',
      ];
    } else if (inf.id === 'i_ustadz') {
      pool = [
        'Mari kita doakan dan dukung ikhtiar perbaikan layanan {company} agar perjalanan saudara-saudara kita di {route} senantiasa selamat dan berkah. #ad',
      ];
    } else if (inf.id === 'i_selebgram') {
      pool = [
        'Guys jujurly hari ini aku cobain langsung {train} dari {company} (#ad) — aesthetic dan comfy banget buat trip {route}!',
      ];
    } else {
      pool = [
        'Halo teman-teman! Yuk tetap semangat dukung perjalanan nyaman bersama {company} di lintas {route}! #ad',
      ];
    }
  } else if (take === 'criticize') {
    if (inf.id === 'i_base') {
      pool = [
        '[sepur!] Rame banget nder yang spill soal {train} di {route}! Banyak yang kena imbasnya hari ini, gimana nih min {company}?',
      ];
    } else if (inf.id === 'i_kol_politik') {
      pool = [
        'Bukan sekali dua kali keluhan soal {company} mencuat. Insiden di {route} ini bukti tata kelola operasional wajib diaudit terbuka!',
      ];
    } else {
      pool = [
        'Ramai keluhan penumpang soal {train} ({route}). Manajemen {company} tidak boleh diam saja, segera beri solusi konkret!',
      ];
    }
  } else if (take === 'joke') {
    pool = [
      'Nunggu {train} di {station} berasa nunggu kepastian doi, sama-sama gak jelas wkwk. Semangat penumpang {company}!',
      'POV naik {route} hari ini: beli tiket kereta tapi dapat pengalaman uji kesabaran dari {company} wkwk.',
    ];
  } else if (take === 'explain') {
    pool = [
      'Catatan teknis soal kendala {train} di {route}: biasanya dipicu antrean petak, daya listrik kabin, atau jadwal perawatan. Kita tunggu langkah cepat {company}.',
      'Thread singkat: kenapa isu {category} di {company} cepat viral? Karena berdampak langsung ke mobilitas harian warga di {route}.',
    ].map((s) => s.replaceAll('{category}', category.replace('_', ' ')));
  } else {
    pool = [
      'Keren nih {company}! Banyak penumpang puas naik {train} di lintas {route}, semoga terus konsisten!',
      'Apresiasi buat tim operasional {company}, perjalanan {route} hari ini dapat banyak review bintang 5!',
    ];
  }

  const pick = pickFrom(pool, rngState);
  return { text: fillTemplate(pick.item, ctx), nextRng: pick.nextRng };
}

export function generateOfficialResponseText(
  action: ComplaintActionKind,
  ctx: TextGenContext,
  compAmountRp?: number
): string {
  switch (action) {
    case 'clarify':
      return fillTemplate(
        'Halo Kak, mohon maaf atas ketidaknyamanan pada layanan {train} ({route}). Tim operasional {company} telah menerima laporan dan sedang menindaklanjuti sesuai prosedur.',
        ctx
      );
    case 'compensate':
      return fillTemplate(
        `Halo Kak, {company} memohon maaf sebesar-besarnya atas kendala di {route}. Sebagai tanggung jawab Service Recovery, kami menyalurkan kompensasi voucher & refund parsial (alokasi ${formatRpShort(compAmountRp)}) untuk seluruh penumpang terdampak.`,
        ctx
      );
    case 'prove_fix':
      return fillTemplate(
        'Update lapangan dari {company}: kendala pada {train} ({route}) telah selesai ditangani langsung oleh tim operasional kami dan layanan kembali berjalan normal. Terima kasih atas masukannya!',
        ctx
      );
    case 'hire_kol':
      return fillTemplate(
        'Terima kasih atas perhatian warga net. {company} menggandeng {kol} ({kolHandle}) untuk berbagi informasi transparan mengenai pembenahan layanan kami.',
        ctx
      );
    case 'ignore':
    default:
      return '';
  }
}

export function generateEpisode2ReactionText(
  outcome: 'resolved_praise' | 'resolved_calm' | 'backfire_template' | 'backfire_ad',
  ctx: TextGenContext,
  rngState: number
): { text: string; nextRng: number } {
  const pools: Record<typeof outcome, string[]> = {
    resolved_praise: [
      'Respect sih min {company}! Baru dikritik langsung eksekusi nyata di {route}. Gini dong pelayanan yang bener!',
      'Nah begini baru gercep! Barusan cek {train} udah normal lagi, terima kasih tanggung jawabnya {company}!',
      'Jujur salut sama transparansi {company}, langsung beres di lapangan bukan cuma omon-omon!',
    ],
    resolved_calm: [
      'Oke min {company}, voucher kompensasinya sudah masuk. Lain kali jangan sampai keulang ya di {route}.',
      'Lumayan lah ada tanggung jawab service recovery dari {company}, ditunggu perbaikan jangka panjangnya.',
      'Terima kasih respons cepatnya min, semoga ke depan perjalanan {train} makin lancar.',
    ],
    backfire_template: [
      'Klarifikasi template doang wkwk! Di lapangan {train} masih bermasalah tuh min, jangan cuma minta maaf di medsos!',
      'Halah klasik banget klarifikasi kertas materai, benerin dulu kendala {route} baru ngomong!',
      'Adminnya cuma copy-paste permohonan maaf sementara penumpang di {station} masih nunggu kejelasan!',
    ],
    backfire_ad: [
      'Keliatan banget #ad bayaran wkwk! Daripada bayar {kol}, mending duitnya dipakai benerin layanan {company} (OTP masih {otp}%)!',
      'Spill ratecard-nya dong {kolHandle} wkwk, penumpang di {route} lagi sengsara malah dipromosiin buzzer!',
      'Tone-deaf parah {company}! Layanan belum beres udah main sewa influencer #ad, makin dirujak warga net deh!',
    ],
  };

  const pick = pickFrom(pools[outcome], rngState);
  return { text: fillTemplate(pick.item, ctx), nextRng: pick.nextRng };
}

export function getReachTierLabel(tier: SocialReachTier): string {
  if (tier === 'viral') return 'VIRAL';
  if (tier === 'ramai') return 'RAMAI';
  return 'NICHE';
}

export function getPersonaById(id: PersonaId): NetizenPersonaSpec {
  return NETIZEN_PERSONAS_BY_ID[id];
}

export function getInfluencerById(id: InfluencerId): NetizenInfluencerSpec {
  return NETIZEN_INFLUENCERS_BY_ID[id];
}
