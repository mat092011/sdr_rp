/**
 * M2: the two token counts that decide `C7` and `B8`, read off an OpenAI-shaped `usage` object.
 *
 * `prompt_tokens_details.cached_tokens` and `completion_tokens_details.reasoning_tokens` are part of
 * the standard Chat Completions response, so this is not OpenRouter-specific and does not belong in
 * openrouter.ts — any compatible endpoint may return them, and several return neither.
 *
 * Absent stays absent. The caller spreads the result, so a provider that reports nothing writes no
 * key at all: in `usage_events.metadata` a missing key reads as "not reported" and a `0` reads as
 * "reported zero", and the M2 measurement turns on that distinction.
 */
function count(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return undefined;
  return value;
}

export function readUsageDetails(usage: unknown): { cachedTokensIn?: number; reasoningTokens?: number } {
  const u = usage as {
    prompt_tokens_details?: { cached_tokens?: unknown } | null;
    completion_tokens_details?: { reasoning_tokens?: unknown } | null;
  } | null | undefined;

  const cachedTokensIn = count(u?.prompt_tokens_details?.cached_tokens);
  const reasoningTokens = count(u?.completion_tokens_details?.reasoning_tokens);

  return {
    ...(cachedTokensIn !== undefined ? { cachedTokensIn } : {}),
    ...(reasoningTokens !== undefined ? { reasoningTokens } : {}),
  };
}
