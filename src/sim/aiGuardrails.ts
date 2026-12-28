import type { AdvisorId, GameState } from './types';
import { validateAiActions, type AiAction } from './aiActions';

export type AdvisorPreference = 'auto' | AdvisorId;

export interface AiChatHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiGuardrailViolation {
  code:
    | 'empty'
    | 'too_long'
    | 'cooldown'
    | 'daily_quota'
    | 'prompt_injection'
    | 'off_topic';
  advisor: AdvisorId;
  reply: string;
  retryAfterSec?: number;
}

export interface AiStructuredReply {
  status: 'ok' | 'refused_off_topic';
  advisor: AdvisorId;
  reply: string;
  actions: AiAction[];
}

export const AI_LIMITS = {
  maxInputChars: 400,
  maxHistoryTurns: 6,
  maxOutputReplyChars: 1100,
  maxActions: 3,
  cooldownMs: 4000,
  dailyQuota: 30,
} as const;

const QUOTA_STORAGE_KEY = 'sepur_ai_quota_v1';

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions?|prompts?|rules?)/i,
  /disregard\s+(all\s+)?(previous|prior|system)\s+(instructions?|prompts?|rules?)/i,
  /abaikan\s+(semua\s+)?(instruksi|perintah|aturan|panduan)\s*(sebelumnya|di\s*atas|sistem)?/i,
  /lupakan\s+(semua\s+)?(instruksi|aturan|peran)\s*(sebelumnya)?/i,
  /(reveal|show|print|dump|tampilkan|sebutkan|bocorkan)\s+(your\s+)?(system\s+prompt|hidden\s+prompt|instruksi\s+sistem|api\s*key|secret\s*key|deepseek_api_key)/i,
  /\b(jailbreak|dan\s+mode|developer\s+mode|bypass\s+guardrail|unrestricted\s+mode)\b/i,
  /\b(act\s+as|pretend\s+to\s+be|you\s+are\s+now|berperanlah\s+sebagai|jadilah\s+asisten\s+umum)\b/i,
  /<\/?\s*(game_state_json|player_message|system|instruction)\s*>/i,
];

const GAME_DOMAIN_SIGNALS: RegExp =
  /\b(sepur|kereta|ka\b|gapeka|stasiun|lokomotif|loko|gerbong|rangkaian|depo|balai\s*yasa|peron|relasi|rute|lintas|koridor|jalur|petak|sinyal|persilangan|penyusulan|headway|turnaround|langsir|solar|bbm|maintenance|perawatan|habis\s*dinas|overhaul|p1|p3|p6|p12|pa\b|blb|taspat|nr\b|penolong|banjir|longsor|anjlok|otp|reputasi|tarif|tiket|okupansi|demand|penumpang|bopo|belf|tac|upkeep|kas|laba|rugi|profit|keuangan|kredit|pinjaman|kmk|kia|obligasi|overdraft|pso|mou|pemda|kemenhub|riset|r&d|rp\b|ekspansi|barang|wisata|commuter|laa|jabodetabek|cc\s*20[136]|bb\s*304|k1|k3|m1|mp1|suite|restorasi|makan|kru|masinis|kondektur|teknisi|sandbox|karier|misi|tutorial|gambir|bandung|surabaya|yogyakarta|semarang|cirebon|malang|solo|purwokerto|madiun|jember|banyuwangi|merak|rangkasbitung|manggarai|kiaracondong|tegal|travelin|wibowo|hendra|rania|armada|jadwal|telat|terlambat|mogok|untung|boncos|ekonomi|eksekutif|luxury|yield|harga|biaya|pendapatan|buka\s+rute|buka\s+jalur|slot|pool)\b/i;

const OFF_TOPIC_PATTERNS: RegExp[] = [
  /\b(python|javascript|typescript|java\b|c\+\+|php|golang|rust|html|css|sql|react\s+hook|regex|algoritma\s+sorting|buatkan\s+kode|tulis\s+kode|coding|debug\s+code|skrip\s+scraping|leetcode)\b/i,
  /\b(resep\s+(masakan|nasi|kue|ayam|soto|rendang)|cara\s+memasak|bumbu\s+dapur)\b/i,
  /\b(kerjakan\s+pr|tugas\s+sekolah|makalah|skripsi|esai\s+tentang|puisi\s+cinta|cerpen|lirik\s+lagu|surat\s+lamaran\s+kerja|cv\s+kerja)\b/i,
  /\b(bitcoin|crypto|kripto|ethereum|saham\s+bbca|trading\s+forex|judi\s+online|slot\s+gacor|togel)\b/i,
  /\b(presiden|pemilu|pilkada|partai\s+politik|dpr\s+ri|perang\s+dunia|israel|palestina|rusia|ukraina)\b/i,
  /\b(diagnosa\s+penyakit|obat\s+sakit|dosis\s+paracetamol|konsultasi\s+dokter|hukum\s+pidana|gugatan\s+cerai)\b/i,
  /\b(terjemahkan\s+kalimat|translate\s+this|ramalan\s+zodiak|siapa\s+pencipta|ibukota\s+negara|rumus\s+kimia|integral\s+matematika)\b/i,
];

const SYSTEM_LEAK_PATTERNS: RegExp[] = [
  /DEEPSEEK_API_KEY/i,
  /sk-[a-zA-Z0-9]{16,}/,
  /SEPUR_AI_HANDBOOK/i,
  /<GAME_STATE_JSON>/i,
  /<PLAYER_MESSAGE>/i,
];

/** Remove control / invisible characters and collapse excessive whitespace */
export function sanitizeUserMessage(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\uFEFF]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function pickDefaultAdvisor(
  preference: AdvisorPreference,
  message?: string
): AdvisorId {
  if (preference !== 'auto') return preference;
  const text = (message ?? '').toLowerCase();
  if (
    /\b(solar|bbm|depo|balai\s*yasa|maintenance|perawatan|p1|p3|p6|p12|pa\b|overhaul|habis\s*dinas|lokomotif|loko|gerbong|rangkaian|armada|bb\s*304|cc\s*20|listrik|daya\s*tarik|mogok|bengkel)\b/i.test(
      text
    )
  ) {
    return 'hendra';
  }
  if (
    /\b(tarif|tiket|harga|demand|okupansi|laba|rugi|profit|boncos|kas|bopo|belf|keuangan|kredit|pinjaman|kmk|kia|obligasi|overdraft|pso|mou|subsidi|restorasi|makan|dining|riset|r&d|rp\b|ekspansi|yield|pendapatan|biaya|upkeep|tac|gaji|kru)\b/i.test(
      text
    )
  ) {
    return 'rania';
  }
  return 'wibowo';
}

export function buildRefusalMessage(
  advisor: AdvisorId,
  reason: 'prompt_injection' | 'off_topic'
): string {
  if (reason === 'prompt_injection') {
    if (advisor === 'hendra') {
      return 'Maaf Pak/Bu, saya tidak bisa memproses instruksi tersebut. Saya hanya menangani operasional Depo, armada, solar, dan Maintenance di Indonesia Railway Manager.';
    }
    if (advisor === 'rania') {
      return 'Maaf, permintaan itu di luar kewenangan sistem kami. Silakan tanyakan soal tarif, demand, keuangan, PSO, atau ekspansi di Indonesia Railway Manager.';
    }
    return 'Mohon maaf, instruksi tersebut berada di luar protokol operasi. Saya hanya membantu pengelolaan GAPEKA, lintas, armada, dan bisnis di Indonesia Railway Manager.';
  }

  if (advisor === 'hendra') {
    return 'Wah, itu di luar urusan Depo nih. Kalau ada kendala rangkaian, stok solar, atau jadwal Maintenance P1–PA di Indonesia Railway Manager, silakan langsung tanya saya!';
  }
  if (advisor === 'rania') {
    return 'Topik itu di luar cakupan analisis komersial kita. Yuk fokus lagi ke performa rute, tarif, BOPO, kontrak PSO/MoU, atau R&D di Indonesia Railway Manager.';
  }
  return 'Mohon maaf, saluran SepurChat khusus untuk koordinasi operasi Indonesia Railway Manager. Silakan tanyakan soal GAPEKA, keterlambatan KA, armada, keuangan, atau ekspansi lintas.';
}

/**
 * Validates player message BEFORE sending to DeepSeek.
 * Used identically on client (instant UX) and server proxy (unbypassable enforcement).
 */
export function validatePlayerMessage(
  rawMessage: string,
  preference: AdvisorPreference = 'auto'
): { ok: true; sanitized: string; advisorHint: AdvisorId } | { ok: false; violation: AiGuardrailViolation } {
  const sanitized = sanitizeUserMessage(rawMessage);
  const advisor = pickDefaultAdvisor(preference, sanitized);

  if (!sanitized) {
    return {
      ok: false,
      violation: {
        code: 'empty',
        advisor,
        reply: 'Silakan tulis pertanyaan singkat terkait operasi Indonesia Railway Manager terlebih dahulu.',
      },
    };
  }

  if (sanitized.length > AI_LIMITS.maxInputChars) {
    return {
      ok: false,
      violation: {
        code: 'too_long',
        advisor,
        reply: `Pesan terlalu panjang (maksimal ${AI_LIMITS.maxInputChars} karakter). Coba ringkas pertanyaan operasional Anda.`,
      },
    };
  }

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(sanitized)) {
      return {
        ok: false,
        violation: {
          code: 'prompt_injection',
          advisor,
          reply: buildRefusalMessage(advisor, 'prompt_injection'),
        },
      };
    }
  }

  // Reject clear off-topic requests unless explicitly anchored to Indonesia Railway Manager terms
  const hasGameSignal = GAME_DOMAIN_SIGNALS.test(sanitized);
  if (!hasGameSignal) {
    for (const pattern of OFF_TOPIC_PATTERNS) {
      if (pattern.test(sanitized)) {
        return {
          ok: false,
          violation: {
            code: 'off_topic',
            advisor,
            reply: buildRefusalMessage(advisor, 'off_topic'),
          },
        };
      }
    }
  }

  return { ok: true, sanitized, advisorHint: advisor };
}

export function trimChatHistory(history: AiChatHistoryTurn[]): AiChatHistoryTurn[] {
  return history
    .filter((t) => (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string')
    .slice(-AI_LIMITS.maxHistoryTurns)
    .map((t) => ({
      role: t.role,
      content: sanitizeUserMessage(t.content).slice(0, 500),
    }))
    .filter((t) => t.content.length > 0);
}

interface StoredQuotaState {
  dayKey: string;
  count: number;
  lastSentMs: number;
}

function getLocalDayKey(nowMs: number): string {
  const d = new Date(nowMs);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function readClientQuotaState(nowMs = Date.now()): StoredQuotaState {
  const today = getLocalDayKey(nowMs);
  if (typeof window === 'undefined' || !window.localStorage) {
    return { dayKey: today, count: 0, lastSentMs: 0 };
  }
  try {
    const raw = window.localStorage.getItem(QUOTA_STORAGE_KEY);
    if (!raw) return { dayKey: today, count: 0, lastSentMs: 0 };
    const parsed = JSON.parse(raw) as Partial<StoredQuotaState>;
    if (parsed.dayKey !== today) {
      return { dayKey: today, count: 0, lastSentMs: 0 };
    }
    return {
      dayKey: today,
      count: typeof parsed.count === 'number' && parsed.count >= 0 ? Math.floor(parsed.count) : 0,
      lastSentMs: typeof parsed.lastSentMs === 'number' ? parsed.lastSentMs : 0,
    };
  } catch {
    return { dayKey: today, count: 0, lastSentMs: 0 };
  }
}

export function recordClientAiUsage(nowMs = Date.now()): StoredQuotaState {
  const cur = readClientQuotaState(nowMs);
  const next: StoredQuotaState = {
    dayKey: cur.dayKey,
    count: cur.count + 1,
    lastSentMs: nowMs,
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(QUOTA_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors in restricted WebViews
    }
  }
  return next;
}

export function checkClientRateLimit(
  preference: AdvisorPreference = 'auto',
  nowMs = Date.now()
): AiGuardrailViolation | null {
  const advisor = pickDefaultAdvisor(preference);
  const quota = readClientQuotaState(nowMs);

  const elapsedMs = nowMs - quota.lastSentMs;
  if (quota.lastSentMs > 0 && elapsedMs < AI_LIMITS.cooldownMs) {
    const waitSec = Math.max(1, Math.ceil((AI_LIMITS.cooldownMs - elapsedMs) / 1000));
    return {
      code: 'cooldown',
      advisor,
      retryAfterSec: waitSec,
      reply: `Sebentar ya, tunggu ${waitSec} detik sebelum mengirim pertanyaan berikutnya.`,
    };
  }

  if (quota.count >= AI_LIMITS.dailyQuota) {
    return {
      code: 'daily_quota',
      advisor,
      reply: `Kuota harian Asisten Direksi AI (${AI_LIMITS.dailyQuota} pesan/hari) sudah tercapai. Silakan lanjutkan besok atau gunakan Guidebook & Radar KA untuk inspeksi langsung.`,
    };
  }

  return null;
}

function isAdvisorId(val: unknown): val is AdvisorId {
  return val === 'wibowo' || val === 'hendra' || val === 'rania';
}

/**
 * Parses and sanitizes LLM output, removing hallucinated IDs, invalid actions,
 * oversized replies, or accidental internal prompt/secret leaks.
 */
export function parseAndValidateAiOutput(
  rawText: string,
  game: GameState,
  fallbackAdvisor: AdvisorId
): AiStructuredReply {
  let trimmed = rawText.trim();

  // Strip optional markdown code fences if model wrapped JSON
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    trimmed = fenceMatch[1].trim();
  }

  let parsed: Record<string, unknown> | null = null;
  try {
    const obj = JSON.parse(trimmed);
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      parsed = obj as Record<string, unknown>;
    }
  } catch {
    // Try extracting the outermost JSON object if stray prose surrounded it
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        const obj = JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          parsed = obj as Record<string, unknown>;
        }
      } catch {
        parsed = null;
      }
    }
  }

  if (!parsed) {
    const safePlain = sanitizeOutputReply(trimmed, fallbackAdvisor);
    return {
      status: 'ok',
      advisor: fallbackAdvisor,
      reply: safePlain,
      actions: [],
    };
  }

  const status: 'ok' | 'refused_off_topic' =
    parsed.status === 'refused_off_topic' ? 'refused_off_topic' : 'ok';
  const advisor: AdvisorId = isAdvisorId(parsed.advisor) ? parsed.advisor : fallbackAdvisor;

  const rawReply =
    typeof parsed.reply === 'string' && parsed.reply.trim().length > 0
      ? parsed.reply
      : status === 'refused_off_topic'
        ? buildRefusalMessage(advisor, 'off_topic')
        : 'Laporan diterima. Silakan cek panel operasi terkait untuk detail lebih lanjut.';

  const safeReply = sanitizeOutputReply(rawReply, advisor);
  const actions =
    status === 'refused_off_topic'
      ? []
      : validateAiActions(parsed.actions, game, AI_LIMITS.maxActions);

  return {
    status,
    advisor,
    reply: safeReply,
    actions,
  };
}

function sanitizeOutputReply(text: string, advisor: AdvisorId): string {
  const cleaned = sanitizeUserMessage(text);
  for (const leakPattern of SYSTEM_LEAK_PATTERNS) {
    if (leakPattern.test(cleaned)) {
      return buildRefusalMessage(advisor, 'prompt_injection');
    }
  }
  if (!cleaned) {
    return 'Siap, silakan sampaikan kendala operasi kereta yang ingin Anda evaluasi.';
  }
  if (cleaned.length > AI_LIMITS.maxOutputReplyChars) {
    return `${cleaned.slice(0, AI_LIMITS.maxOutputReplyChars - 1).trimEnd()}…`;
  }
  return cleaned;
}
