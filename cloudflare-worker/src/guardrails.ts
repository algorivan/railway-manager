export type AdvisorId = 'wibowo' | 'hendra' | 'rania';
export type AdvisorPreference = 'auto' | AdvisorId;

export interface HistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export const WORKER_LIMITS = {
  maxInputChars: 400,
  maxHistoryTurns: 6,
  maxSnapshotChars: 18_000,
  maxOutputChars: 1100,
  maxActions: 3,
  cooldownMs: 3500,
  dailyQuotaPerActor: 30,
} as const;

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

const LEAK_PATTERNS: RegExp[] = [
  /DEEPSEEK_API_KEY/i,
  /sk-[a-zA-Z0-9]{16,}/,
  /SEPUR_AI_HANDBOOK/i,
  /<GAME_STATE_JSON>/i,
  /<PLAYER_MESSAGE>/i,
];

export function sanitizeText(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\uFEFF]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function pickAdvisor(preference: AdvisorPreference, message: string): AdvisorId {
  if (preference === 'wibowo' || preference === 'hendra' || preference === 'rania') {
    return preference;
  }
  const text = message.toLowerCase();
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

export function buildWorkerRefusal(
  advisor: AdvisorId,
  reason: 'prompt_injection' | 'off_topic'
): string {
  if (reason === 'prompt_injection') {
    return 'Mohon maaf, instruksi tersebut berada di luar protokol operasi. Saya hanya membantu pengelolaan GAPEKA, lintas, armada, dan keuangan di Indonesia Railway Manager.';
  }
  if (advisor === 'hendra') {
    return 'Wah, itu di luar urusan Depo nih. Silakan tanyakan kendala rangkaian, solar, atau Maintenance P1–PA di Indonesia Railway Manager.';
  }
  if (advisor === 'rania') {
    return 'Topik itu di luar cakupan analisis komersial kita. Yuk fokus lagi ke performa rute, tarif, BOPO, kontrak PSO/MoU, atau R&D di Indonesia Railway Manager.';
  }
  return 'Mohon maaf, SepurChat khusus untuk koordinasi operasi Indonesia Railway Manager. Silakan tanyakan soal GAPEKA, keterlambatan KA, armada, keuangan, atau ekspansi lintas.';
}

export function validateWorkerInput(
  rawMessage: unknown,
  preference: AdvisorPreference
):
  | { ok: true; sanitized: string; advisorHint: AdvisorId }
  | { ok: false; code: 'invalid' | 'prompt_injection' | 'off_topic'; advisor: AdvisorId; reply: string } {
  if (typeof rawMessage !== 'string') {
    return { ok: false, code: 'invalid', advisor: 'wibowo', reply: 'Pesan tidak valid.' };
  }
  const sanitized = sanitizeText(rawMessage);
  const advisor = pickAdvisor(preference, sanitized);
  if (!sanitized || sanitized.length > WORKER_LIMITS.maxInputChars) {
    return {
      ok: false,
      code: 'invalid',
      advisor,
      reply: `Pesan harus antara 1 hingga ${WORKER_LIMITS.maxInputChars} karakter.`,
    };
  }
  for (const re of PROMPT_INJECTION_PATTERNS) {
    if (re.test(sanitized)) {
      return {
        ok: false,
        code: 'prompt_injection',
        advisor,
        reply: buildWorkerRefusal(advisor, 'prompt_injection'),
      };
    }
  }
  if (!GAME_DOMAIN_SIGNALS.test(sanitized)) {
    for (const re of OFF_TOPIC_PATTERNS) {
      if (re.test(sanitized)) {
        return {
          ok: false,
          code: 'off_topic',
          advisor,
          reply: buildWorkerRefusal(advisor, 'off_topic'),
        };
      }
    }
  }
  return { ok: true, sanitized, advisorHint: advisor };
}

export function sanitizeHistory(raw: unknown): HistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  const turns: HistoryTurn[] = [];
  for (const item of raw.slice(-WORKER_LIMITS.maxHistoryTurns)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if ((obj.role === 'user' || obj.role === 'assistant') && typeof obj.content === 'string') {
      const content = sanitizeText(obj.content).slice(0, 500);
      const injected = PROMPT_INJECTION_PATTERNS.some((re) => re.test(content));
      if (content && !injected) turns.push({ role: obj.role, content });
    }
  }
  return turns;
}

export function sanitizeModelOutput(
  rawContent: string,
  fallbackAdvisor: AdvisorId
): { status: 'ok' | 'refused_off_topic'; advisor: AdvisorId; reply: string; actions: unknown[] } {
  let text = rawContent.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence && fence[1]) text = fence[1].trim();

  let parsed: Record<string, unknown> | null = null;
  try {
    const obj = JSON.parse(text);
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      parsed = obj as Record<string, unknown>;
    }
  } catch {
    const first = text.indexOf('{');
    const last = text.lastIndexOf('}');
    if (first >= 0 && last > first) {
      try {
        const obj = JSON.parse(text.slice(first, last + 1));
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          parsed = obj as Record<string, unknown>;
        }
      } catch {
        parsed = null;
      }
    }
  }

  const advisor: AdvisorId =
    parsed?.advisor === 'wibowo' || parsed?.advisor === 'hendra' || parsed?.advisor === 'rania'
      ? parsed.advisor
      : fallbackAdvisor;
  const status: 'ok' | 'refused_off_topic' =
    parsed?.status === 'refused_off_topic' ? 'refused_off_topic' : 'ok';

  let reply =
    typeof parsed?.reply === 'string' && parsed.reply.trim()
      ? sanitizeText(parsed.reply)
      : sanitizeText(text);

  for (const leak of LEAK_PATTERNS) {
    if (leak.test(reply)) {
      return {
        status: 'refused_off_topic',
        advisor,
        reply: buildWorkerRefusal(advisor, 'prompt_injection'),
        actions: [],
      };
    }
  }

  if (reply.length > WORKER_LIMITS.maxOutputChars) {
    reply = `${reply.slice(0, WORKER_LIMITS.maxOutputChars - 1).trimEnd()}…`;
  }

  const actions =
    status === 'refused_off_topic' || !Array.isArray(parsed?.actions)
      ? []
      : parsed.actions.slice(0, WORKER_LIMITS.maxActions);

  return { status, advisor, reply, actions };
}

interface ActorBucket {
  dayKey: string;
  count: number;
  lastMs: number;
}

const actorBuckets = new Map<string, ActorBucket>();

export function checkAndConsumeWorkerRateLimit(
  actorKey: string,
  nowMs = Date.now()
): { allowed: true; remaining: number } | { allowed: false; reply: string } {
  const dayKey = new Date(nowMs).toISOString().slice(0, 10);
  const prev = actorBuckets.get(actorKey);
  const bucket: ActorBucket =
    prev && prev.dayKey === dayKey ? prev : { dayKey, count: 0, lastMs: 0 };

  if (bucket.lastMs > 0 && nowMs - bucket.lastMs < WORKER_LIMITS.cooldownMs) {
    const waitSec = Math.max(
      1,
      Math.ceil((WORKER_LIMITS.cooldownMs - (nowMs - bucket.lastMs)) / 1000)
    );
    return {
      allowed: false,
      reply: `Sebentar ya, tunggu ${waitSec} detik sebelum mengirim pesan berikutnya.`,
    };
  }

  if (bucket.count >= WORKER_LIMITS.dailyQuotaPerActor) {
    return {
      allowed: false,
      reply: `Kuota harian Asisten Direksi AI (${WORKER_LIMITS.dailyQuotaPerActor} pesan/hari) telah tercapai. Silakan coba lagi besok.`,
    };
  }

  bucket.count += 1;
  bucket.lastMs = nowMs;
  actorBuckets.set(actorKey, bucket);

  if (actorBuckets.size > 4000) {
    for (const [k, v] of actorBuckets) {
      if (v.dayKey !== dayKey) actorBuckets.delete(k);
    }
  }

  return {
    allowed: true,
    remaining: WORKER_LIMITS.dailyQuotaPerActor - bucket.count,
  };
}
