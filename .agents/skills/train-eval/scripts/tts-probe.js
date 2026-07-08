// train-eval: probe POST /ai/tts and measure streaming behaviour.
// Args via window.__trainEvalArgs = { gatewayUrl, token, text, voice?, personality?,
// difficulty?, timeoutMs? }; then: agent-browser eval --stdin < scripts/tts-probe.js
// TTFB is measured as time-to-first-body-chunk (first reader.read() with data), which is
// what the train UI's MediaSource playback actually waits on. The body is fully drained
// to count bytes; nothing is played.
(async () => {
  const args = window.__trainEvalArgs || {};
  const { gatewayUrl, token, text, voice, personality, difficulty, timeoutMs } = args;
  if (!gatewayUrl || !token || !text) {
    return JSON.stringify({ error: 'BAD_ARGS', need: ['gatewayUrl', 'token', 'text'] });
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
