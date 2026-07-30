// train-eval: generate a coaching report via POST /ai/coach.
// Args via window.__trainEvalArgs = { gatewayUrl?, body, timeoutMs? };
// then: agent-browser eval --stdin < scripts/coach-run.js
// Auth: the Better Auth session is an httpOnly cookie on the .neurobound.tech parent domain,
// sent automatically by the browser — every fetch uses `credentials: 'include'` and NO
// Authorization header. A 401 → `NO_SESSION` (re-login). gatewayUrl is optional and
// auto-discovered from page API traffic when omitted.
// `body` must match gateway/src/routes/ai/coach.ts: { callType, language?, transcript,
// finalWarmth, durationSeconds }. IMPORTANT: transcript roles are 'rep' | 'prospect',
// NOT the chat route's 'user' | 'assistant' - convert before calling.
// NOTE: this route counts against the demo 'calls' limit (2/day for demo tenants) and
// inserts a row into call_reports. parsedAsJson=false means the known {raw:...} coach
// truncation bug fired (phase-1.5 B6.5) - report it as a data-validation finding.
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
  const timer = setTimeout(() => controller.abort(), timeoutMs || 60000);
  const started = performance.now();
  try {
    const res = await fetch(gatewayUrl.replace(/\/$/, '') + '/ai/coach', {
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
    const report = data.report || {};
    return JSON.stringify({
      status: res.status,
      parsedAsJson: !report.raw,
      grade: report.grade,
      overallScore: report.overallScore,
      summary: report.summary,
      pillars: report.pillars,
      talkRatio: report.talkRatio,
      topImprovements: report.topImprovements,
      nextDrill: report.nextDrill,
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
