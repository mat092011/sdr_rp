// train-eval: extract the Supabase session JWT from localStorage.
// Run in page context via: agent-browser eval --stdin < scripts/get-jwt.js
// No args required. Never hardcodes the Supabase project ref: the storage key is
// sb-<ref>-auth-token (supabase-js v2 default), optionally chunked as .0/.1/... suffixes.
(async () => {
  try {
    const keys = Object.keys(localStorage);
    let raw = null;
    const base = keys.find((k) => /^sb-.+-auth-token$/.test(k));
    if (base) {
      raw = localStorage.getItem(base);
    } else {
      const chunkKeys = keys
        .filter((k) => /^sb-.+-auth-token\.\d+$/.test(k))
        .sort((a, b) => Number(a.split('.').pop()) - Number(b.split('.').pop()));
      if (chunkKeys.length > 0) {
        raw = chunkKeys.map((k) => localStorage.getItem(k)).join('');
      }
    }
    if (!raw) return JSON.stringify({ error: 'NO_SESSION' });
    if (raw.startsWith('base64-')) raw = atob(raw.slice(7));
    const session = JSON.parse(raw);
    return JSON.stringify({
      accessToken: session.access_token || null,
      expiresAt: session.expires_at || null,
      userEmail: (session.user && session.user.email) || null,
    });
  } catch (err) {
    return JSON.stringify({ error: 'PARSE_FAILED', message: String(err) });
  }
})();
