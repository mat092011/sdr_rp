// train-eval: probe POST /ai/tts and measure streaming behaviour.
// Args via window.__trainEvalArgs = { gatewayUrl?, text, voice?, personality?, difficulty?,
// timeoutMs? }; then: agent-browser eval --stdin < scripts/tts-probe.js
// The session JWT is read from localStorage in the page (never passed in args); gatewayUrl
// is optional and auto-discovered from page API traffic when omitted.
// TTFB is measured as time-to-first-body-chunk (first reader.read() with data), which is
// what the train UI's MediaSource playback actually waits on. The body is fully drained
// to count bytes; nothing is played.
(async () => {
  const readToken = () => {
    try {
      const ks = Object.keys(localStorage);
      const baseKey = ks.find((k) => /^sb-.+-auth-token$/.test(k));
      let raw = baseKey
        ? localStorage.getItem(baseKey)
        : ks
            .filter((k) => /^sb-.+-auth-token\.\d+$/.test(k))
            .sort((a, b) => Number(a.split('.').pop()) - Number(b.split('.').pop()))
            .map((k) => localStorage.getItem(k))
            .join('') || null;
      if (!raw) return null;
      if (raw.startsWith('base64-')) raw = atob(raw.slice(7));
      return JSON.parse(raw).access_token || null;
    } catch {
      return null;
    }
  };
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
  const { text, voice, personality, difficulty, timeoutMs } = args;
  if (!text) {
    return JSON.stringify({ error: 'BAD_ARGS', need: ['text'] });
  }
  const token = readToken();
  if (!token) return JSON.stringify({ error: 'NO_SESSION' });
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
    const res = await fetch(gatewayUrl.replace(/\/$/, '') + '/ai/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ text, voice: voice || 'nova', personality, difficulty }),
      signal: controller.signal,
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !res.body) {
      const bodyText = await res.text().catch(() => '');
      let err = {};
      try {
        err = JSON.parse(bodyText).error || {};
      } catch {
        // non-JSON error body
      }
      return JSON.stringify({
        status: res.status,
        contentType,
        errorCode: err.code || 'HTTP_' + res.status,
        message: err.message || bodyText.slice(0, 300),
        ms: Math.round(performance.now() - started),
      });
    }
    const reader = res.body.getReader();
    let ttfbMs = null;
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (value && value.length > 0) {
        if (ttfbMs === null) ttfbMs = Math.round(performance.now() - started);
        bytes += value.length;
      }
      if (done) break;
    }
    return JSON.stringify({
      status: res.status,
      contentType,
      ttfbMs,
      totalMs: Math.round(performance.now() - started),
      bytes,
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
