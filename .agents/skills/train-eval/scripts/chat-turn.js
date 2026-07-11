// train-eval: run one seller turn against POST /ai/chat (non-stream).
// Args via window.__trainEvalArgs = { gatewayUrl, token, body, timeoutMs? } set by a
// preceding eval; then: agent-browser eval --stdin < scripts/chat-turn.js
// `body` must match gateway/src/routes/ai/chat.ts: { callType, persona{name,title,company,
// personality?}, language, difficulty, currentWarmth, history[{role:'user'|'assistant',
// content}], userMessage, turnIndex }. Turn 0 uses userMessage '[CALL_CONNECTED]'.
(async () => {
  const args = window.__trainEvalArgs || {};
  const { gatewayUrl, token, body, timeoutMs } = args;
  if (!gatewayUrl || !token || !body) {
    return JSON.stringify({ error: 'BAD_ARGS', need: ['gatewayUrl', 'token', 'body'] });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || 30000);
  const started = performance.now();
  try {
    const res = await fetch(gatewayUrl.replace(/\/$/, '') + '/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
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
        errorCode: err.code || 'HTTP_' + res.status,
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
