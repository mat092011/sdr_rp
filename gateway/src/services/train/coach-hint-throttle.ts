import { config } from '../../config.js';

/**
 * How often one rep may be served a live coach hint.
 *
 * The Realtime lane shipped this interval as a number the gateway *told the browser*
 * (`minIntervalMs: 20000`), which is a suggestion rather than a throttle: a modified or buggy client
 * could bill a hint per token. Nothing depended on that trust — the feature never ran in production —
 * so the interval moves to the server and the client keeps its own gate purely to avoid a round trip
 * it knows will be refused.
 *
 * In memory rather than in Postgres because the gateway runs a single PM2 instance (no cluster mode),
 * the same assumption `hd-channels.service.ts` already makes for its per-session memo. A restart at
 * worst allows one extra hint.
 */
const lastServed = new Map<string, number>();

export function hintKey(tenantId: string, userId: string): string {
  return `${tenantId}:${userId}`;
}

export interface HintDecision {
  serve: boolean;
  /** Milliseconds until the next hint is allowed. Only meaningful when `serve` is false. */
  retryInMs: number;
}

export function shouldServeHint(key: string, now: number = Date.now()): HintDecision {
  const interval = config.AI_COACH_HINT_MIN_INTERVAL_MS;
  const previous = lastServed.get(key);
  if (previous === undefined) return { serve: true, retryInMs: 0 };
  const elapsed = now - previous;
  // A clock that moved backwards (NTP step) would otherwise lock the rep out for the whole call.
  if (elapsed < 0 || elapsed >= interval) return { serve: true, retryInMs: 0 };
  return { serve: false, retryInMs: interval - elapsed };
}

export function noteServed(key: string, now: number = Date.now()): void {
  lastServed.set(key, now);
  evictStale(now);
}

/**
 * Drop entries far older than the interval so a long-lived process cannot accumulate one key per
 * user who ever took a call. Ten intervals is well past the point where an entry can refuse anything.
 */
function evictStale(now: number): void {
  const horizon = config.AI_COACH_HINT_MIN_INTERVAL_MS * 10;
  for (const [key, at] of lastServed) {
    if (now - at > horizon) lastServed.delete(key);
  }
}

/** Test seam — the module-level map would otherwise leak state between cases. */
export function resetHintThrottle(): void {
  lastServed.clear();
}
