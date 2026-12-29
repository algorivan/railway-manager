import tutorialTweeRaw from '../../docs/twine/src/sepur-new-player-tutorial-dialogue.twee?raw';
import { getResearchState, RESEARCH_NODE_MAP } from './researchTree';
import type { AdvisorId, GameState, StoryBeatId, TutorialStep } from './types';

export type DialoguePanelTarget =
  | 'fleet'
  | 'routes'
  | 'timetable'
  | 'depot'
  | 'staff'
  | 'missions';

export type DialogueRouteTabTarget = 'routes' | 'timetable' | 'new' | 'network';

export interface DialogueTextSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
}

export interface DialogueTurn {
  id: string;
  speaker: AdvisorId;
  expression?: string;
  text: string;
  spans: DialogueTextSpan[];
}

export interface DialogueLinkChoice {
  label: string;
  targetSceneId: string;
  isDeepDive: boolean;
}

export interface ChatReplyOption {
  id: string;
  /** Varied chat message text sent as player's outgoing bubble */
  text: string;
  /** Optional short action hint shown beside/under the reply */
  hint?: string;
  kind: 'main' | 'question';
  /** Target scene if branching inside chat (e.g. deep-dive or Act0_02_Mandat) */
  nextSceneId?: string;
}

export interface ChatThreadMessage {
  id: string;
  sender: AdvisorId | 'player' | 'system';
  expression?: string;
  text: string;
  spans: DialogueTextSpan[];
  timeLabel?: string;
}

export interface ParsedDialogueScene {
  id: string;
  title: string;
  tags: string[];
  turns: DialogueTurn[];
  choices: DialogueLinkChoice[];
  isDeepDive: boolean;
  isProModule: boolean;
}

export interface TutorialStepBinding {
  step: Exclude<TutorialStep, 'done'>;
  sceneId: string;
  objective: string;
  /** Concise step-by-step hands-on guide shown above open navbar panels */
  guidedChecklist: string;
  primaryCtaLabel: string;
  consequence: string;
  openPanel?: DialoguePanelTarget;
  routeTab?: DialogueRouteTabTarget;
  advanceIntroOnPrimary?: boolean;
  minimizeOnPrimary?: boolean;
  /** 1 Setuju reply + 1 Tanya jika masih bingung reply */
  agreeReply: ChatReplyOption;
  helpReply: ChatReplyOption;
}

const IGNORED_PASSAGES = new Set([
  'StoryTitle',
  'StoryData',
  'StoryStylesheet',
  'Header',
]);

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

/**
 * Converts Twine dialogue HTML fragments (<strong>, <em>, <br>) into safe
 * structured React spans without using dangerouslySetInnerHTML.
 */
export function parseDialogueRichSpans(rawHtml: string): {
  plainText: string;
  spans: DialogueTextSpan[];
} {
  const normalized = rawHtml
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/\r\n/g, '\n')
    .trim();

  // Strip surrounding quotation marks if the entire turn is wrapped in "..."
  const unwrapped =
    normalized.startsWith('"') && normalized.endsWith('"') && normalized.length >= 2
      ? normalized.slice(1, -1).trim()
      : normalized;

  const tokenRegex = /(<\/?(?:strong|b|em|i|code)[^>]*>)/gi;
  const parts = unwrapped.split(tokenRegex);

  let bold = false;
  let italic = false;
  const spans: DialogueTextSpan[] = [];

  for (const part of parts) {
    if (!part) continue;
    const lower = part.toLowerCase();
    if (lower.startsWith('<strong') || lower === '<b>' || lower.startsWith('<code')) {
      bold = true;
      continue;
    }
    if (lower === '</strong>' || lower === '</b>' || lower === '</code>') {
      bold = false;
      continue;
    }
    if (lower.startsWith('<em') || lower === '<i>') {
      italic = true;
      continue;
    }
    if (lower === '</em>' || lower === '</i>') {
      italic = false;
      continue;
    }
    // Strip any other residual HTML tag cleanly
    const stripped = decodeHtmlEntities(part.replace(/<[^>]+>/g, ''));
    if (!stripped) continue;
    spans.push({
      text: stripped,
      ...(bold ? { bold: true } : {}),
      ...(italic ? { italic: true } : {}),
    });
  }

  const plainText = spans.map((s) => s.text).join('').replace(/[ \t]+\n/g, '\n').trim();
  return { plainText, spans };
}

/**
 * Pure Twee 3 parser: transforms our Twine `.twee` scenario file directly into
 * typed multi-turn DialogueScene objects.
 */
export function parseTweeDialogueStory(tweeSource: string): Record<string, ParsedDialogueScene> {
  const scenes: Record<string, ParsedDialogueScene> = {};
  const headerRegex = /^::\s*([^\[\{\n]+?)(?:\s*\[([^\]]*)\])?(?:\s*\{[^\}]*\})?\s*$/gm;
  const matches: Array<{ name: string; tags: string[]; start: number; bodyStart: number }> = [];

  let m: RegExpExecArray | null;
  while ((m = headerRegex.exec(tweeSource)) !== null) {
    matches.push({
      name: m[1].trim(),
      tags: m[2] ? m[2].trim().split(/\s+/).filter(Boolean) : [],
      start: m.index,
      bodyStart: m.index + m[0].length,
    });
  }

  // First pass: collect raw passage bodies and tags
  const passageTagsById: Record<string, string[]> = {};
  for (const item of matches) {
    passageTagsById[item.name] = item.tags;
  }

  for (let i = 0; i < matches.length; i++) {
    const item = matches[i];
    if (IGNORED_PASSAGES.has(item.name)) continue;
    const bodyEnd = i + 1 < matches.length ? matches[i + 1].start : tweeSource.length;
    const body = tweeSource.slice(item.bodyStart, bodyEnd);

    // Extract title from markdown heading (## or ###)
    const headingMatch = body.match(/^#{2,3}\s+(.+)$/m);
    const title = headingMatch ? headingMatch[1].trim() : item.name;

    // Extract multi-speaker dialogue bubbles
    const bubbleRegex =
      /<div\s+class="dlg-bubble\s+dlg-(wibowo|hendra|rania)"[^>]*>([\s\S]*?)<\/div>\s*(?=<div\s+class="dlg-bubble|<\/div>)/g;
    const turns: DialogueTurn[] = [];
    let bm: RegExpExecArray | null;
    let turnIdx = 0;

    while ((bm = bubbleRegex.exec(body)) !== null) {
      const speaker = bm[1] as AdvisorId;
      const inner = bm[2];
      // Extract optional expression from .dlg-role ("Kepala Depo Senior · Ekspresi: Siaga")
      const roleMatch = inner.match(/<span\s+class="dlg-role">([\s\S]*?)<\/span>/i);
      const roleText = roleMatch ? decodeHtmlEntities(roleMatch[1]) : '';
      const exprMatch = roleText.match(/Ekspresi:\s*([^<·]+)/i);
      const expression = exprMatch ? exprMatch[1].trim() : undefined;

      // Remove header speaker div to isolate spoken dialogue text
      const spokenHtml = inner.replace(/<div\s+class="dlg-speaker">[\s\S]*?<\/div>/i, '').trim();
      const { plainText, spans } = parseDialogueRichSpans(spokenHtml);
      if (!plainText) continue;

      turns.push({
        id: `${item.name}_t${turnIdx++}`,
        speaker,
        expression,
        text: plainText,
        spans,
      });
    }

    // Extract Twine choices [[Label->Target]]
    const choices: DialogueLinkChoice[] = [];
    const linkRegex = /\[\[([^\]]+)\]\]/g;
    let lm: RegExpExecArray | null;
    while ((lm = linkRegex.exec(body)) !== null) {
      const rawLink = lm[1].trim();
      let label = rawLink;
      let targetSceneId = rawLink;
      if (rawLink.includes('->')) {
        const idx = rawLink.lastIndexOf('->');
        label = rawLink.slice(0, idx).trim();
        targetSceneId = rawLink.slice(idx + 2).trim();
      } else if (rawLink.includes('|')) {
        const idx = rawLink.lastIndexOf('|');
        label = rawLink.slice(0, idx).trim();
        targetSceneId = rawLink.slice(idx + 1).trim();
      }
      label = label.replace(/^"+|"+$/g, '').trim();
      const targetTags = passageTagsById[targetSceneId] ?? [];
      choices.push({
        label,
        targetSceneId,
        isDeepDive: targetTags.includes('deep-dive'),
      });
    }

    scenes[item.name] = {
      id: item.name,
      title,
      tags: item.tags,
      turns,
      choices,
      isDeepDive: item.tags.includes('deep-dive'),
      isProModule: item.name.startsWith('Act7_') || item.name === 'Ending_Tutorial_Lulus',
    };
  }

  return scenes;
}

export const TUTORIAL_DIALOGUE_SCENES: Record<string, ParsedDialogueScene> =
  parseTweeDialogueStory(tutorialTweeRaw);

export const TUTORIAL_STEP_BINDINGS: Record<Exclude<TutorialStep, 'done'>, TutorialStepBinding> = {
  1: {
    step: 1,
    sceneId: 'Act0_01_Pembukaan',
    objective: '1/10 · Terima Mandat Konsesi',
    guidedChecklist: '1/10 · Terima Mandat Konsesi untuk memulai operasional',
    primaryCtaLabel: 'Terima Mandat',
    consequence: 'Buka tahap Rakit Armada. Kas belum berubah.',
    advanceIntroOnPrimary: true,
    agreeReply: {
      id: 's1_agree',
      text: 'Siap tim! Terima mandat dan mulai tahap pertama.',
      hint: 'Setuju · Lanjut',
      kind: 'main',
      nextSceneId: 'Act0_02_Mandat',
    },
    helpReply: {
      id: 's1_help',
      text: 'Masih bingung. Boleh jelaskan dulu cara kerja game ini?',
      hint: 'Tanya penjelasan',
      kind: 'question',
      nextSceneId: 'Act0_DeepDive_Overview',
    },
  },
  2: {
    step: 2,
    sceneId: 'Act1_01_Pengenalan_Armada',
    objective: '2/10 · Rakit Armada Perdana (Gen 1)',
    guidedChecklist:
      '2/10 · Pesanan Perdana: Lokomotif CC 201 → 5× K3 106 (Ekonomi Gen 1) → 1× P Pembangkit → Beli & Masuk Depo',
    primaryCtaLabel: 'Buka Armada / Rakit',
    consequence: 'Beli & Masuk Depo memakai kas sesuai total dan menyiapkan KA pertama.',
    openPanel: 'fleet',
    agreeReply: {
      id: 's2_agree',
      text: 'Siap! Buka menu Armada untuk merakit 5 gerbong K3 106 perdana.',
      hint: 'Setuju · Buka Armada',
      kind: 'main',
    },
    helpReply: {
      id: 's2_help',
      text: 'Masih bingung. Kenapa harus mulai dari K3 106 & gerbong Pembangkit?',
      hint: 'Tanya detail',
      kind: 'question',
      nextSceneId: 'Act1_DeepDive_Inventory',
    },
  },
  3: {
    step: 3,
    sceneId: 'Act2_01_Buka_Relasi',
    objective: '3/10 · Buat Relasi Perdana',
    guidedChecklist:
      'Pilih asal / tujuan. Cek demand, beri nama KA, lalu klik Resmikan Relasi Baru.',
    primaryCtaLabel: 'Buka + Relasi',
    consequence: 'Relasi tersimpan sebagai draft jadwal. KA berangkat setelah ditugaskan ke slot.',
    openPanel: 'routes',
    routeTab: 'new',
    agreeReply: {
      id: 's3_agree',
      text: 'Buka + Relasi untuk pilih asal dan tujuan dari hub saya.',
      hint: 'Setuju · Buka + Relasi',
      kind: 'main',
    },
    helpReply: {
      id: 's3_help',
      text: 'Masih bingung. Tips memilih stasiun awal-akhir & baca Supply-Demand?',
      hint: 'Tanya detail',
      kind: 'question',
      nextSceneId: 'Act2_DeepDive_Koridor',
    },
  },
  4: {
    step: 4,
    sceneId: 'Act3_01_Gapeka_Intro',
    objective: '4/10 · Susun Jadwal 2× PP Pagi–Sore (Nilai A)',
    guidedChecklist:
      '4/10 · Jadwal Sendiri: Stasiun Stop → Berangkat Pagi → Langsir ≥25 menit / Frekuensi 2× PP / Headway pagi–sore / Simpan GAPEKA',
    primaryCtaLabel: 'Buka Jadwal 24H',
    consequence: 'Jadwal Nilai A mengesahkan slot dan mencairkan hibah Rp 12 miliar.',
    openPanel: 'routes',
    routeTab: 'timetable',
    agreeReply: {
      id: 's4_agree',
      text: 'Siap! Buka Jadwal (24H) untuk menyusun jadwal 2× PP pagi–sore sampai Nilai A.',
      hint: 'Setuju · Buka Jadwal 24H',
      kind: 'main',
    },
    helpReply: {
      id: 's4_help',
      text: 'Masih bingung. Cara atur keberangkatan, langsir, frekuensi 2× PP & headway hingga Nilai A?',
      hint: 'Tanya detail',
      kind: 'question',
      nextSceneId: 'Act3_DeepDive_Gapeka',
    },
  },
  5: {
    step: 5,
    sceneId: 'Act4_01_Depo_Solar',
    objective: '5/10 · Isi Tangki Solar Depo',
    guidedChecklist: '5/10 · Depo Solar: Cek grafik harga solar → Klik Penuhkan tangki solar',
    primaryCtaLabel: 'Buka Depo Solar',
    consequence: 'Penuhkan menambah stok depo. Kas berkurang sesuai harga pada tombol.',
    openPanel: 'depot',
    agreeReply: {
      id: 's5_agree',
      text: 'Siap Pak Hendra! Buka menu Depo dan penuhkan tangki solar.',
      hint: 'Setuju · Buka Depo',
      kind: 'main',
    },
    helpReply: {
      id: 's5_help',
      text: 'Masih bingung. Kapan waktu beli solar murah & pakai Bengkel Servis?',
      hint: 'Tanya detail',
      kind: 'question',
      nextSceneId: 'Act4_DeepDive_Bengkel',
    },
  },
  6: {
    step: 6,
    sceneId: 'Act4_02_Tugaskan_Armada',
    objective: '6/10 · Tugaskan Armada ke Slot',
    guidedChecklist: '6/10 · Tugaskan Armada: Pilih Relasi → Pilih Slot Jam Berangkat → Klik Setujui',
    primaryCtaLabel: 'Buka Armada / Penugasan',
    consequence: 'Setujui menempatkan KA pada slot pilihan. Cek arah dan jam berangkat sebelum menerapkan.',
    openPanel: 'fleet',
    agreeReply: {
      id: 's6_agree',
      text: 'Oke! Buka menu Armada untuk pilih slot berangkat lalu klik Setujui.',
      hint: 'Setuju · Buka Armada',
      kind: 'main',
    },
    helpReply: {
      id: 's6_help',
      text: 'Masih bingung. Apa bedanya slot Pergi, Balik, dan tombol Setujui?',
      hint: 'Tanya detail',
      kind: 'question',
      nextSceneId: 'Act4_DeepDive_Tugaskan',
    },
  },
  7: {
    step: 7,
    sceneId: 'Act5_01_Inspeksi_Peta',
    objective: '7/10 · Ketuk Kereta di Peta',
    guidedChecklist:
      '7/10 · Inspeksi Peta: Ketuk ikon kereta bergerak di peta (Detail Kereta) · +Rp 3 M & +4 Rep',
    primaryCtaLabel: 'Buka Detail KA',
    consequence: 'Inspeksi KA menyelesaikan tahap ini. Kas +Rp 3 miliar dan reputasi +4.',
    minimizeOnPrimary: true,
    agreeReply: {
      id: 's7_agree',
      text: 'Keren! Minimalkan chat dulu lalu saya ketuk keretanya di peta.',
      hint: 'Setuju · Pantau Peta',
      kind: 'main',
    },
    helpReply: {
      id: 's7_help',
      text: 'Masih bingung. Apa saja informasi di Detail Kereta & Detail Stasiun?',
      hint: 'Tanya detail',
      kind: 'question',
      nextSceneId: 'Act5_DeepDive_Peta',
    },
  },
  8: {
    step: 8,
    sceneId: 'Act6_01_Kontrak_PSO',
    objective: '8/10 · Terima Kontrak (+Rp 3 M)',
    guidedChecklist:
      '8/10 · Kontrak PSO: Misi / Kontrak PSO / Terima Kontrak Ekspansi (+Rp 3 miliar di muka)',
    primaryCtaLabel: 'Buka Misi / Kontrak PSO',
    consequence: 'Kontrak ekspansi memberi Rp 3 miliar di muka, subsidi per trip, dan Rp 12 miliar saat tuntas, dengan syarat tarif, OTP, dan rangkaian.',
    openPanel: 'missions',
    agreeReply: {
      id: 's8_agree',
      text: 'Siap! Buka menu Misi dan terima Kontrak Ekspansi (+Rp 3 M di muka).',
      hint: 'Setuju · Buka Misi',
      kind: 'main',
    },
    helpReply: {
      id: 's8_help',
      text: 'Masih bingung. Apa bedanya Milestone Karir dengan Kontrak PSO?',
      hint: 'Tanya detail',
      kind: 'question',
      nextSceneId: 'Act6_DeepDive_Misi',
    },
  },
  9: {
    step: 9,
    sceneId: 'Act6_02_Rakit_Kontrak',
    objective: '9/10 · Rakit Rangkaian Kontrak',
    guidedChecklist:
      'Klik Pakai Rakit pada pesanan kontrak. Periksa checklist dan total sebelum membeli.',
    primaryCtaLabel: 'Buka Armada / Rakit',
    consequence: 'Rangkaian yang memenuhi pesanan membuka tahap penugasan kedua.',
    openPanel: 'fleet',
    agreeReply: {
      id: 's9_agree',
      text: 'Siap Pak Hendra! Buka Armada dan rakit rangkaian pesanan kontrak.',
      hint: 'Setuju · Buka Armada',
      kind: 'main',
    },
    helpReply: {
      id: 's9_help',
      text: 'Masih bingung. Bagaimana cara cek checklist pesanan kontraknya?',
      hint: 'Tanya detail',
      kind: 'question',
      nextSceneId: 'Act6_DeepDive_RakitKontrak',
    },
  },
  10: {
    step: 10,
    sceneId: 'Act6_03_Tugaskan_Kedua',
    objective: '10/10 · Tugaskan Armada Kedua',
    guidedChecklist:
      '10/10 · Tugaskan Armada Kedua: Pilih Relasi → Pilih Slot Jadwal Kosong → Klik Setujui',
    primaryCtaLabel: 'Buka Armada / Penugasan',
    consequence: 'Setujui menyimpan penugasan KA kedua dan menyelesaikan onboarding.',
    openPanel: 'fleet',
    agreeReply: {
      id: 's10_agree',
      text: 'Siap! Buka menu Armada dan berangkatkan armada kedua sekarang.',
      hint: 'Setuju · Buka Armada',
      kind: 'main',
    },
    helpReply: {
      id: 's10_help',
      text: 'Masih bingung. Lebih baik taruh di relasi sama atau relasi baru?',
      hint: 'Tanya detail',
      kind: 'question',
      nextSceneId: 'Act6_DeepDive_ArmadaKedua',
    },
  },
};

/** Strictly 2 replies for Act0_02_Mandat (1 Setuju, 1 Tanya ulang) */
export const MANDAT_REPLY_VARIANTS: ChatReplyOption[] = [
  {
    id: 'mandat_agree',
    text: 'Mandat diterima! Lanjut ke Tahap 2 (Rakit Armada).',
    hint: 'Setuju · Mulai Step 2',
    kind: 'main',
  },
  {
    id: 'mandat_help',
    text: 'Tunggu, boleh ulangi ringkasan 4 roda permainan dulu?',
    hint: 'Tanya ulang',
    kind: 'question',
    nextSceneId: 'Act0_DeepDive_Overview',
  },
];

/** Strictly 2 replies inside any Deep-Dive explanation (1 Setuju praktik, 1 Kembali ke arahan) */
export const DEEPDIVE_RETURN_VARIANTS: ChatReplyOption[] = [
  {
    id: 'dd_agree',
    text: 'Oke, sekarang paham! Langsung praktik sekarang.',
    kind: 'main',
  },
  {
    id: 'dd_back',
    text: 'Kembali baca arahan tahap ini dulu.',
    kind: 'question',
  },
];

export const POST_TUTORIAL_PRO_HUB_SCENE_ID = 'Act7_01_Briefing_Lanjutan';

export const FIRST_PSO_CONTRACT_ID = 'PSO_EKSPANSI_PERDANA';
const FIRST_PSO_RESEARCH = ['rd_loco_aero', 'rd_exec_gen1', 'rd_dining_m1'];

export function getTutorialResearchRequirements(game: GameState) {
  if (game.tutorialStep !== 9 || game.company.gameMode !== 'career' ||
      !game.psoContracts[FIRST_PSO_CONTRACT_ID]?.active) return [];

  const { unlockedNodeIds } = getResearchState(game);
  return FIRST_PSO_RESEARCH.filter((id) => !unlockedNodeIds.includes(id)).map((id) => RESEARCH_NODE_MAP[id]);
}

export function getTutorialStepBinding(
  step: TutorialStep
): TutorialStepBinding | null {
  if (step === 'done') return null;
  return TUTORIAL_STEP_BINDINGS[step] ?? null;
}

export interface StoryBeatDialogue {
  title: string;
  turns: DialogueTurn[];
  openPanel?: DialoguePanelTarget;
  ctaLabel?: string;
}

function makeTurn(id: string, speaker: AdvisorId, text: string): DialogueTurn {
  const { plainText, spans } = parseDialogueRichSpans(text);
  return { id, speaker, text: plainText, spans };
}

export const STORY_BEAT_DIALOGUES: Record<StoryBeatId, StoryBeatDialogue> = {
  first_revenue: {
    title: 'Pendapatan Tiket Perdana',
    openPanel: 'staff',
    ctaLabel: 'Lihat Analisis Keuangan',
    turns: [
      makeTurn(
        'beat_rev_1',
        'rania',
        'Tiket perdana resmi terjual dan kas operasional mulai mengalir! Ini tanda relasi awal Anda diminati penumpang.'
      ),
      makeTurn(
        'beat_rev_2',
        'rania',
        'Buka menu <strong>Keuangan</strong> kapan saja untuk memantau relasi mana yang <strong>Untung</strong>, <strong>Tipis</strong>, atau <strong>Rugi</strong> beserta rincian biaya BBM, akses rel, dan kru.'
      ),
    ],
  },
  low_fuel_warning: {
    title: 'Peringatan Stok Solar <20%',
    openPanel: 'depot',
    ctaLabel: 'Buka Depo Solar',
    turns: [
      makeTurn(
        'beat_fuel_1',
        'hendra',
        'Cadangan solar di tangki depo turun di bawah <strong>20%</strong>! Jika kosong, rangkaian di stasiun awal tidak bisa mengisi BBM dan jadwal akan tertahan.'
      ),
      makeTurn(
        'beat_fuel_2',
        'hendra',
        'Segera isi stok lewat menu <strong>Depo</strong>, dan pertimbangkan upgrade level tangki agar kita bisa menimbun saat harga solar industri sedang murah.'
      ),
    ],
  },
  first_breakdown: {
    title: 'Darurat · Rangkaian Mogok',
    openPanel: 'fleet',
    ctaLabel: 'Cek Armada & Bengkel',
    turns: [
      makeTurn(
        'beat_brk_1',
        'hendra',
        'Ada rangkaian yang mengalami gangguan mekanis di lintas! Perjalanan tertahan sampai perbaikan darurat dilakukan.'
      ),
      makeTurn(
        'beat_brk_2',
        'hendra',
        'Buka menu <strong>Armada</strong> untuk perbaikan segera, dan biasakan servis rutin di <strong>Depo → Bengkel</strong> saat kondisi turun di bawah 40%.'
      ),
    ],
  },
  first_pso_done: {
    title: 'Kontrak PSO Selesai',
    openPanel: 'missions',
    ctaLabel: 'Buka Misi & Kontrak',
    turns: [
      makeTurn(
        'beat_pso_1',
        'wibowo',
        'Selamat, Direktur! Kontrak layanan publik (PSO) pertama berhasil dituntaskan dengan standar OTP dan tarif yang terjaga.'
      ),
      makeTurn(
        'beat_pso_2',
        'rania',
        'Bonus penyelesaian sudah masuk kas. Anda bisa mengklaim <strong>Milestone Karir</strong> dan mengambil kontrak PSO regional baru di menu <strong>Misi</strong>!'
      ),
    ],
  },
  first_heritage_reactivated: {
    title: 'Jalur Heritage Aktif',
    openPanel: 'routes',
    ctaLabel: 'Buka Relasi Baru',
    turns: [
      makeTurn(
        'beat_her_1',
        'wibowo',
        'Luar biasa! Jalur bersejarah yang lama nonaktif kini kembali hidup dan siap melayani masyarakat.'
      ),
      makeTurn(
        'beat_her_2',
        'rania',
        'Reaktivasi ini mendongkrak reputasi operator dan membuka pasar wisata baru. Segera buka relasi untuk melayani jalur tersebut!'
      ),
    ],
  },
};
