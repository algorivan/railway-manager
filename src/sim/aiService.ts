import { validateAiActions, type AiAction } from './aiActions';
import { buildAiGameSnapshot, type AiGameSnapshot, type AiUiFocusContext } from './aiContext';
import {
  checkClientRateLimit,
  parseAndValidateAiOutput,
  pickDefaultAdvisor,
  recordClientAiUsage,
  trimChatHistory,
  validatePlayerMessage,
  type AdvisorPreference,
  type AiChatHistoryTurn,
  type AiStructuredReply,
} from './aiGuardrails';
import { getFirebaseServices } from './firebaseCloud';
import type { AdvisorId, GameState } from './types';

export interface AiRequestResult {
  response: AiStructuredReply;
  source: 'deepseek' | 'guardrail' | 'offline_fallback';
  errorNotice?: string;
}

const DEFAULT_PRODUCTION_PROXY_URL = 'https://sepur-ai-advisor.sepursim.workers.dev';
const REQUEST_TIMEOUT_MS = 22_000;

export function resolveAiProxyUrl(): string | null {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env;
    const explicit = typeof env?.VITE_AI_PROXY_URL === 'string' ? env.VITE_AI_PROXY_URL.trim() : '';
    if (explicit) return explicit;
    if (env?.DEV) return '/api/ai-advisor';
    return DEFAULT_PRODUCTION_PROXY_URL;
  } catch {
    // ignore in non-Vite test environments
  }
  return null;
}

async function readOptionalFirebaseIdToken(): Promise<string | null> {
  try {
    const services = getFirebaseServices();
    const user = services?.auth.currentUser;
    if (!user) return null;
    return await user.getIdToken();
  } catch {
    return null;
  }
}

/**
 * Deterministic offline/fallback summary built purely from the live AiGameSnapshot
 * so SepurChat AI stays helpful even without internet or if DeepSeek times out.
 */
export function buildOfflineFallbackReply(
  snapshot: AiGameSnapshot,
  game: GameState,
  advisor: AdvisorId,
  reasonLabel?: string
): AiStructuredReply {
  const lines: string[] = [];
  const rawActions: AiAction[] = [];

  lines.push(
    `(${reasonLabel ?? 'Mode Diagnostik Lokal'}) Ringkasan Hari ${snapshot.meta.day} · ${snapshot.meta.clock}: ` +
      `Kas Rp ${(snapshot.kpis.cashRp / 1e9).toFixed(2)} M, OTP ${snapshot.kpis.otpPercent}%, Reputasi ${snapshot.kpis.reputation}/100, ` +
      `Solar Depo ${snapshot.kpis.fuel.pct}%.`
  );

  if (snapshot.alerts.length > 0) {
    const top = snapshot.alerts.slice(0, 3);
    lines.push('Prioritas utama sekarang:');
    for (const alert of top) {
      lines.push(`• ${alert.summary}`);
      if (alert.entityId && game.trainsets[alert.entityId] && rawActions.length < 2) {
        rawActions.push({
          type: 'focus_train',
          trainId: alert.entityId,
          label: `Cek ${game.trainsets[alert.entityId].name}`,
        });
      }
    }
  } else if (snapshot.kpis.totalRoutes === 0) {
    lines.push(
      'Belum ada relasi aktif. Rakit rangkaian di Balai Yasa lalu buka rute pertama dengan tarif mendekati harga pasar.'
    );
    rawActions.push({ type: 'open_panel', panel: 'fleet', label: 'Buka Armada' });
    rawActions.push({ type: 'open_route_tab', tab: 'new', label: 'Buat Relasi Baru' });
  } else {
    lines.push(
      'Tidak ada gangguan kritis saat ini. Cek efisiensi BOPO, okupansi relasi, atau lanjutkan pohon R&D.'
    );
    rawActions.push({ type: 'open_panel', panel: 'staff', label: 'Cek Keuangan' });
    rawActions.push({ type: 'open_panel', panel: 'research', label: 'Buka R&D' });
  }

  if (snapshot.kpis.fuel.pct <= 25) {
    rawActions.push({ type: 'open_depot_tab', tab: 'depo', label: 'Isi Solar Depo' });
  }

  return {
    status: 'ok',
    advisor,
    reply: lines.join('\n'),
    actions: validateAiActions(rawActions, game, 3),
  };
}

export async function requestAiAdvisorReply(params: {
  game: GameState;
  uiFocus: AiUiFocusContext;
  rawMessage: string;
  advisorPreference: AdvisorPreference;
  history: AiChatHistoryTurn[];
}): Promise<AiRequestResult> {
  const { game, uiFocus, rawMessage, advisorPreference, history } = params;

  // Layer 1a: Cooldown & daily quota check (client UX)
  const rateViolation = checkClientRateLimit(advisorPreference);
  if (rateViolation) {
    return {
      source: 'guardrail',
      response: {
        status: 'refused_off_topic',
        advisor: rateViolation.advisor,
        reply: rateViolation.reply,
        actions: [],
      },
    };
  }

  // Layer 1b: Input sanitization, prompt-injection & off-topic guardrails
  const inputCheck = validatePlayerMessage(rawMessage, advisorPreference);
  if (!inputCheck.ok) {
    return {
      source: 'guardrail',
      response: {
        status: 'refused_off_topic',
        advisor: inputCheck.violation.advisor,
        reply: inputCheck.violation.reply,
        actions: [],
      },
    };
  }

  const snapshot = buildAiGameSnapshot(game, uiFocus);
  const fallbackAdvisor = pickDefaultAdvisor(advisorPreference, inputCheck.sanitized);

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      source: 'offline_fallback',
      errorNotice: 'Perangkat sedang offline.',
      response: buildOfflineFallbackReply(snapshot, game, fallbackAdvisor, 'Offline · Diagnostik Lokal'),
    };
  }

  const proxyUrl = resolveAiProxyUrl();
  if (!proxyUrl) {
    return {
      source: 'offline_fallback',
      errorNotice: 'VITE_AI_PROXY_URL (Cloudflare Worker) belum dikonfigurasi untuk build produksi.',
      response: buildOfflineFallbackReply(
        snapshot,
        game,
        fallbackAdvisor,
        'Proxy AI Belum Diset · Diagnostik Lokal'
      ),
    };
  }
  const idToken = await readOptionalFirebaseIdToken();
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }

    const res = await fetch(proxyUrl, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        advisorPreference,
        message: inputCheck.sanitized,
        history: trimChatHistory(history),
        snapshot,
      }),
    });

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      status?: 'ok' | 'refused_off_topic';
      advisor?: AdvisorId;
      reply?: string;
      actions?: unknown;
      rawContent?: string;
      error?: string;
    } | null;

    if (!res.ok) {
      if (res.status === 429) {
        return {
          source: 'guardrail',
          response: {
            status: 'refused_off_topic',
            advisor: fallbackAdvisor,
            reply:
              data?.reply ||
              data?.error ||
              'Permintaan terlalu cepat atau kuota harian server tercapai. Coba lagi sebentar ya.',
            actions: [],
          },
        };
      }
      if (data?.status === 'refused_off_topic' && typeof data.reply === 'string') {
        return {
          source: 'guardrail',
          response: {
            status: 'refused_off_topic',
            advisor: data.advisor ?? fallbackAdvisor,
            reply: data.reply,
            actions: [],
          },
        };
      }
      throw new Error(data?.error || `HTTP ${res.status}`);
    }

    // Record successful API call toward daily client quota
    recordClientAiUsage();

    const payloadToValidate =
      typeof data?.rawContent === 'string'
        ? data.rawContent
        : JSON.stringify({
            status: data?.status ?? 'ok',
            advisor: data?.advisor ?? fallbackAdvisor,
            reply: data?.reply ?? '',
            actions: data?.actions ?? [],
          });

    const validated = parseAndValidateAiOutput(payloadToValidate, game, fallbackAdvisor);
    return {
      source: 'deepseek',
      response: validated,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Koneksi AI terputus';
    return {
      source: 'offline_fallback',
      errorNotice: errMsg,
      response: buildOfflineFallbackReply(
        snapshot,
        game,
        fallbackAdvisor,
        'Server AI Sibuk · Diagnostik Lokal'
      ),
    };
  } finally {
    clearTimeout(timeoutHandle);
  }
}
