// Captures auth tokens from the URL hash before Supabase's async `detectSessionInUrl`
// can consume and clear it. `captureAuthHashParams()` must run synchronously at app
// entry (main.tsx) — earlier than the lazy-loaded auth pages render — so the invite /
// recovery tokens survive even after Supabase wipes the hash from the URL.

export interface AuthHashParams {
  access_token?: string;
  refresh_token?: string;
  type?: string;
  // When a one-time link is already consumed or expired, Supabase redirects
  // with these instead of tokens (e.g. error_code=otp_expired).
  error?: string;
  error_code?: string;
  error_description?: string;
}

export function parseHash(hash: string): Record<string, string> {
  const out: Record<string, string> = {};
  const trimmed = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!trimmed) return out;
  for (const part of trimmed.split('&')) {
    const [k, v] = part.split('=');
    if (k) out[decodeURIComponent(k)] = decodeURIComponent(v ?? '');
  }
  return out;
}

// Module-level snapshot, populated once at startup.
export const capturedAuthParams: AuthHashParams = {};

export function captureAuthHashParams(): void {
  const params = parseHash(window.location.hash);
  capturedAuthParams.access_token = params.access_token;
  capturedAuthParams.refresh_token = params.refresh_token;
  capturedAuthParams.type = params.type;
  capturedAuthParams.error = params.error;
  capturedAuthParams.error_code = params.error_code;
  capturedAuthParams.error_description = params.error_description;
}
