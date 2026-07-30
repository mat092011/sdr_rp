// train-eval: run one seller turn against POST /ai/chat (non-stream).
// Args via window.__trainEvalArgs = { gatewayUrl?, body, timeoutMs? } set by a preceding
// eval; then: agent-browser eval --stdin < scripts/chat-turn.js
// Auth: the Better Auth session is an httpOnly cookie on the .neurobound.tech parent domain,
// sent automatically by the browser on same-parent-domain requests — every fetch uses
// `credentials: 'include'` and NO Authorization header (there is no bearer token). A 401 →
// `NO_SESSION` (re-login). gatewayUrl is optional and auto-discovered from page API traffic.
// `body` must match gateway/src/routes/ai/chat.ts: { callType, persona{name,title,company,
// personality?}, language, difficulty, currentWarmth, history[{role:'user'|'assistant',
// content}], userMessage, turnIndex }. Turn 0 uses userMessage '[CALL_CONNECTED]'.
(async () => {
  const discoverGateway = () => {
    const RE = /\/(ai|usage|tenants|campaigns|reports|apollo|train-prompts|ai-prompts|problem-reports)(\/|$)/;
    for (const e of performance.getEntriesByType('resource')) {
      if (e.initiatorType !== 'fetch' && e.initiatorType !== 'xmlhttprequest') continue;
      let u;
      try {
        u = new URL(e.name);
      } catch {
        continue;
      }
      const m = u.pathname.match(RE);
      if (!m) continue;
      return (u.origin + u.pathname.slice(0, m.index)).replace(/\/$/, '');
    }
    return null;
  };

  const args = window.__trainEvalArgs || {};
  const { body, timeoutMs } = args;
  if (!body) {
    return JSON.stringify({ error: 'BAD_ARGS', need: ['body'] });
  }
  const gatewayUrl = args.gatewayUrl || discoverGateway();
  if (!gatewayUrl) {
    return JSON.stringify({
      error: 'NO_GATEWAY',
      hint: 'Pass args.gatewayUrl, or load /dashboard first so page API traffic can be sampled.',
    });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || 30000);
  const started = performance.now();
  try {
    const res = await fetch(gatewayUrl.replace(/\/$/, '') + '/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const ms = Math.round(performance.now() - started);
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      // non-JSON body; reported below via message
    }
    if (!res.ok) {
      const err = (data && data.error) || {};
      return JSON.stringify({
        status: res.status,
        errorCode: res.status === 401 ? 'NO_SESSION' : err.code || 'HTTP_' + res.status,
        message: err.message || text.slice(0, 300),
        retryAfter: err.retryAfter == null ? null : err.retryAfter,
        ms,
      });
    }
    return JSON.stringify({
      status: res.status,
      prospectResponse: data.prospectResponse,
      warmthDelta: data.warmthDelta,
      model: data.model,
      ms,
    });
  } catch (err) {
    return JSON.stringify({
      status: 0,
      errorCode: err && err.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK',
      message: String(err),
      ms: Math.round(performance.now() - started),
    });
  } finally {
    clearTimeout(timer);
  }
})();
