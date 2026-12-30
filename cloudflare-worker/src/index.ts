import {
  WORKER_LIMITS,
  checkAndConsumeWorkerRateLimit,
  sanitizeHistory,
  sanitizeModelOutput,
  validateWorkerInput,
  type AdvisorPreference,
} from './guardrails';
import { SEPUR_AI_HANDBOOK } from './handbook';
import { isAllowedOrigin, isUnderRateLimits, readBodyText, type RateLimiter } from './requestGuard';

export interface Env {
  DEEPSEEK_API_KEY: string;
  DEEPSEEK_MODEL?: string;
  /** Extra origins besides the game's own, comma separated */
  ALLOWED_ORIGINS?: string;
  PLAYER_RATE_LIMITER?: RateLimiter;
  TOTAL_RATE_LIMITER?: RateLimiter;
}

const DEEPSEEK_API_URL = 'https://api.deepseek.com/v1/chat/completions';

function buildCorsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin');
  return {
    ...(origin && isAllowedOrigin(origin, env.ALLOWED_ORIGINS)
      ? { 'Access-Control-Allow-Origin': origin }
      : {}),
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(
  payload: unknown,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
    },
  });
}

function resolveActorKey(request: Request): string {
  // Use Cloudflare's authoritative client IP header (falls back to x-forwarded-for in local dev)
  const cfIp = request.headers.get('CF-Connecting-IP')?.trim();
  if (cfIp) return `ip:${cfIp}`;
  const xff = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  return `ip:${xff || 'local'}`;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = buildCorsHeaders(request, env);
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
      return jsonResponse(
        {
          ok: true,
          service: 'sepur-ai-advisor',
          model: env.DEEPSEEK_MODEL || 'deepseek-flash',
        },
        200,
        cors
      );
    }

    if (request.method !== 'POST') {
      return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405, cors);
    }

    // Only the game may call this. A script can fake the header, so rate limits follow below.
    if (!isAllowedOrigin(request.headers.get('Origin'), env.ALLOWED_ORIGINS)) {
      return jsonResponse({ ok: false, error: 'Origin tidak diizinkan.' }, 403, cors);
    }

    const bodyText = await readBodyText(request);
    if (bodyText === null) {
      return jsonResponse({ ok: false, error: 'Permintaan terlalu besar.' }, 413, cors);
    }

    let body: {
      advisorPreference?: AdvisorPreference;
      message?: unknown;
      history?: unknown;
      snapshot?: unknown;
    } = {};

    try {
      body = (JSON.parse(bodyText) ?? {}) as typeof body;
    } catch {
      return jsonResponse({ ok: false, error: 'Body JSON tidak valid.' }, 400, cors);
    }

    const advisorPreference: AdvisorPreference =
      body.advisorPreference === 'wibowo' ||
      body.advisorPreference === 'hendra' ||
      body.advisorPreference === 'rania'
        ? body.advisorPreference
        : 'auto';

    // Layer 1: Input Guardrails (before consuming quota or calling DeepSeek)
    const inputCheck = validateWorkerInput(body.message, advisorPreference);
    if (!inputCheck.ok) {
      return jsonResponse(
        {
          ok: true,
          status: 'refused_off_topic',
          advisor: inputCheck.advisor,
          reply: inputCheck.reply,
          actions: [],
        },
        200,
        cors
      );
    }

    // Layer 2: Limits per minute shared by all Worker instances in a location, then the cooldown and daily quota,
    // which each instance only counts for itself
    const actorKey = resolveActorKey(request);
    if (!(await isUnderRateLimits(actorKey, env.PLAYER_RATE_LIMITER, env.TOTAL_RATE_LIMITER))) {
      return jsonResponse(
        {
          ok: false,
          status: 'refused_off_topic',
          advisor: inputCheck.advisorHint,
          reply: 'Asisten sedang ramai. Coba lagi sekitar satu menit lagi ya.',
          actions: [],
        },
        429,
        cors
      );
    }
    const quota = checkAndConsumeWorkerRateLimit(actorKey);
    if (!quota.allowed) {
      return jsonResponse(
        {
          ok: false,
          status: 'refused_off_topic',
          advisor: inputCheck.advisorHint,
          reply: quota.reply,
          actions: [],
        },
        429,
        cors
      );
    }

    const apiKey = (env.DEEPSEEK_API_KEY || '').trim();
    if (!apiKey) {
      return jsonResponse(
        { ok: false, error: 'DEEPSEEK_API_KEY belum diset di Cloudflare Worker Secrets.' },
        503,
        cors
      );
    }

    let snapshotJson = '{}';
    try {
      snapshotJson = JSON.stringify(body.snapshot ?? {});
      if (snapshotJson.length > WORKER_LIMITS.maxSnapshotChars) {
        snapshotJson = snapshotJson.slice(0, WORKER_LIMITS.maxSnapshotChars);
      }
    } catch {
      snapshotJson = '{}';
    }

    const history = sanitizeHistory(body.history);
    const userContent = [
      `advisorPreference: ${advisorPreference}`,
      `advisorHint: ${inputCheck.advisorHint}`,
      '<GAME_STATE_JSON>',
      snapshotJson,
      '</GAME_STATE_JSON>',
      '<PLAYER_MESSAGE>',
      inputCheck.sanitized,
      '</PLAYER_MESSAGE>',
      'Ingat: kembalikan HANYA JSON valid {status, advisor, reply, actions}.',
    ].join('\n');

    const messages = [
      { role: 'system', content: SEPUR_AI_HANDBOOK },
      ...history,
      { role: 'user', content: userContent },
    ];

    try {
      const dsRes = await fetch(DEEPSEEK_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: env.DEEPSEEK_MODEL || 'deepseek-flash',
          messages,
          response_format: { type: 'json_object' },
          temperature: 0.35,
          max_tokens: 900,
          effort: 'low',
        }),
      });

      if (!dsRes.ok) {
        const errBody = await dsRes.text().catch(() => '');
        console.error('[sepur-ai-advisor] DeepSeek error:', dsRes.status, errBody.slice(0, 300));
        return jsonResponse(
          { ok: false, error: `DeepSeek API error (${dsRes.status})` },
          502,
          cors
        );
      }

      const dsJson = (await dsRes.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = dsJson.choices?.[0]?.message?.content ?? '';
      const clean = sanitizeModelOutput(rawContent, inputCheck.advisorHint);

      return jsonResponse(
        {
          ok: true,
          ...clean,
          remainingToday: quota.remaining,
        },
        200,
        cors
      );
    } catch (err) {
      console.error('[sepur-ai-advisor] Fetch failure:', err);
      return jsonResponse({ ok: false, error: 'Gagal menghubungi DeepSeek API.' }, 504, cors);
    }
  },
};
