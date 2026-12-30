/** Pages and apps that ship the game. ALLOWED_ORIGINS (comma separated) adds more, e.g. a local dev address. */
const GAME_ORIGINS = [
  'https://algorivan.me',
  'https://localhost', // Capacitor Android
  'tauri://localhost', // Tauri on macOS and Linux
  'http://tauri.localhost', // Tauri on Windows
];

/** A normal request is far smaller; the snapshot is cut to 18,000 characters later anyway */
export const MAX_BODY_BYTES = 200_000;

/** Cloudflare's rate limiting binding, see [[ratelimits]] in wrangler.toml */
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export function isAllowedOrigin(origin: string | null, extraOrigins = ''): boolean {
  if (!origin) return false;
  const extra = extraOrigins.split(',').map((s) => s.trim());
  return GAME_ORIGINS.includes(origin) || extra.includes(origin);
}

/** Reads the body without ever holding more than the limit. Returns null when it is too large. */
export async function readBodyText(request: Request, maxBytes = MAX_BODY_BYTES): Promise<string | null> {
  if (Number(request.headers.get('Content-Length') ?? 0) > maxBytes) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

/** True when both the player and the service as a whole are under their limits per minute. */
export async function isUnderRateLimits(
  actorKey: string,
  perPlayer: RateLimiter | undefined,
  overall: RateLimiter | undefined
): Promise<boolean> {
  if (perPlayer && !(await perPlayer.limit({ key: actorKey })).success) return false;
  return !overall || (await overall.limit({ key: 'all' })).success;
}
