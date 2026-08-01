/**
 * Secret scrubbing for log lines and error causes.
 *
 * A leaf module with no imports: the adapters, the error handler and the logger all need it, and
 * importing config/logger here would be a cycle.
 *
 * Why this exists rather than pino's `redact.paths`: a provider key leaks *inside a free-form string*,
 * not at a known key path. The production incident (E8) was a credential stored with a trailing space —
 * undici rejects the illegal header with `TypeError: Header 'X-API-Key' has invalid value: 'sk_car_… '`,
 * quoting the key verbatim, and that message was logged at level 50. Path-based redaction cannot see
 * inside a string, so it would have read as a fix and done nothing.
 */

const CENSOR = '[REDACTED]';

// A secret shorter than this is more likely to be a placeholder than a key, and `replaceAll('')`
// would splice the censor between every character of the message.
const MIN_SECRET_LENGTH = 8;

const PATTERNS: ReadonlyArray<[RegExp, string]> = [
  // Keys on the *message shape that quotes a secret* rather than on the secret's own shape, so it
  // covers any header value any runtime rejects, for any provider we add later.
  [/(has invalid value: )'[^']*'/g, `$1'${CENSOR}'`],
  // `\b` + a mandatory separator so this cannot swallow model ids (`sonic-3.5`,
  // `gpt-4o-mini-tts-2025-12-15`) or the hyphenated voice UUIDs in AI_CARTESIA_VOICE_ID_*.
  [/\bsk[-_][A-Za-z0-9_-]{8,}/g, CENSOR],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, CENSOR],
];

/**
 * Removes secrets from `text` before it reaches a log or an error cause.
 *
 * Pass `secret` whenever the key is in lexical scope — an exact-value replace is format-agnostic and
 * has no false positives, so it still works for a provider whose key shape none of the patterns know.
 * The patterns are only the backstop for call sites that hold no key.
 */
export function redactSecrets(text: string, secret?: string): string {
  let result = text;
  if (secret && secret.length >= MIN_SECRET_LENGTH) {
    result = result.replaceAll(secret, CENSOR);
    // The incident key ended in a space, so the stored value and the value quoted back by the runtime
    // can differ by exactly that whitespace.
    const trimmed = secret.trim();
    if (trimmed.length >= MIN_SECRET_LENGTH && trimmed !== secret) {
      result = result.replaceAll(trimmed, CENSOR);
    }
  }
  for (const [pattern, replacement] of PATTERNS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}
