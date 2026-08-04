import { config } from '../../config.js';

/**
 * Everything OpenRouter-specific, in one leaf module.
 *
 * OpenRouter is reached through the generic `openai-compatible` adapter — same SDK, same Chat
 * Completions shape — so the adapter must stay generic. The extras below (routing fields, app
 * attribution headers, the cost field) exist only on OpenRouter, and Azure/vLLM/plain-OpenAI
 * endpoints must keep seeing a byte-identical request. Hence every helper here is gated on the
 * endpoint host, and the adapter spreads the result rather than branching.
 */

/** Routing preferences for one model slot. Persisted in `tenants.settings.aiModels`. */
export interface OpenRouterRouting {
  // Tried in order after the primary `model` when it errors (rate limit, downtime, context length,
  // moderation). Priced by whichever model actually answered.
  fallbacks?: string[];
  // Provider-selection bias among the providers serving the chosen model.
  sort?: 'price' | 'throughput';
}

export function isOpenRouter(baseUrl: string | undefined): boolean {
  if (!baseUrl) return false;
  let host: string;
  try {
    host = new URL(baseUrl).hostname.toLowerCase();
  } catch {
    return false;
  }
  // Suffix match on a dot-prefixed domain, never a bare endsWith — `openrouter.ai.evil.example`
  // would otherwise be treated as OpenRouter and be handed the attribution headers.
  return host === 'openrouter.ai' || host.endsWith('.openrouter.ai');
}

// Labels this app's traffic in the OpenRouter dashboard. Sent as client defaultHeaders, so they
// never appear on a request to any other compatible endpoint.
export function openRouterHeaders(): Record<string, string> {
  return { 'HTTP-Referer': config.FRONTEND_URL, 'X-Title': 'Neurobound' };
}

/**
 * Extra top-level body fields for a request to OpenRouter. Empty for every other endpoint, and
 * empty for a slot that declares no routing, so the default request body is unchanged.
 */
export function openRouterBodyExtras(
  baseUrl: string | undefined,
  routing: OpenRouterRouting | undefined,
): Record<string, unknown> {
  if (!isOpenRouter(baseUrl) || !routing) return {};
  return {
    ...(routing.fallbacks?.length ? { models: routing.fallbacks } : {}),
    ...(routing.sort ? { provider: { sort: routing.sort } } : {}),
  };
}

/**
 * USD charged to the OpenRouter account for one request, read off the response `usage` object.
 * OpenRouter includes it automatically on every response and in the final SSE chunk — the old
 * `usage: { include: true }` request flag is deprecated and inert, so nothing has to be asked for.
 *
 * Undefined for every other provider (OpenAI direct returns no price), which is why `cost_usd` is
 * nullable in the database.
 */
export function readCost(usage: unknown): number | undefined {
  const cost = (usage as { cost?: unknown } | null | undefined)?.cost;
  if (typeof cost !== 'number' || !Number.isFinite(cost) || cost < 0) return undefined;
  return cost;
}
