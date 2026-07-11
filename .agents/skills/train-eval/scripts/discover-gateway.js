// train-eval: discover the gateway base URL from the page's own API traffic.
// Run in page context via: agent-browser eval --stdin < scripts/discover-gateway.js
// No args required. Use when environments.<env>.gatewayUrl is empty (e.g. live).
// Requires the app to have made at least one gateway call - navigate to /dashboard first.
// Works for both a separate API origin and a same-origin path prefix (e.g. /api).
(async () => {
  const ROUTE_RE = /\/(ai|usage|tenants|campaigns|reports|apollo|train-prompts|ai-prompts|problem-reports)(\/|$)/;
  const entries = performance.getEntriesByType('resource');
  for (const e of entries) {
    if (e.initiatorType !== 'fetch' && e.initiatorType !== 'xmlhttprequest') continue;
    let u;
    try {
      u = new URL(e.name);
    } catch {
      continue;
    }
    const m = u.pathname.match(ROUTE_RE);
    if (!m) continue;
    const base = u.origin + u.pathname.slice(0, m.index);
    return JSON.stringify({ gatewayUrl: base.replace(/\/$/, '') });
  }
  return JSON.stringify({
    error: 'NOT_FOUND',
    hint: 'No gateway API calls observed yet. Navigate to /dashboard, wait for it to load, then retry.',
  });
})();
