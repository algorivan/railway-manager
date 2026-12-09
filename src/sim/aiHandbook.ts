import handbookRaw from '../../docs/ai/SEPUR_AI_HANDBOOK.md?raw';

/**
 * Static system prompt built directly from docs/ai/SEPUR_AI_HANDBOOK.md.
 * Kept byte-stable across requests to maximize DeepSeek prompt cache hits.
 */
export const SEPUR_AI_HANDBOOK_MARKDOWN: string = handbookRaw.trim();

export function buildStaticSystemPrompt(): string {
  return SEPUR_AI_HANDBOOK_MARKDOWN;
}
