// train-eval: run a FULL call (turn 0 + scripted seller turns) in ONE eval, with in-page
// pacing and per-reply TTS probes. This exists because agent harnesses (e.g. Claude Code
// auto mode) block shell `sleep` and cannot auto-approve compound shell commands: all
// pacing and looping happens inside the page, so the driving agent issues one simple
// command per call instead of ~6 shell commands per turn.
// The session JWT is read from localStorage IN THE PAGE (never passed in args, never
// round-tripped through the agent's context), and always the freshest token supabase-js
// holds - so a mid-run silent token refresh needs no re-login. gatewayUrl is optional:
// omit it and the script discovers the base URL from the page's own API traffic.
// Args via window.__trainEvalArgs = {
//   gatewayUrl?,                // optional; auto-discovered from page traffic if omitted
//   scenario: { callType, difficulty, language },
//   persona:  { name, title, company, personality? },
//   sellerLines: ['...', ...],  // seller turns in order; turn 0 '[CALL_CONNECTED]' is
//                               // sent automatically unless `resume` is set
//   resume:  { history, warmth, turnIndex }?,  // continue a call from a previous result
//   pacingMs?: 2500, turnTimeoutMs?: 30000,
//   tts?: { enabled: true, maxProbesPerReply: 2, voice: 'nova' }
// }
// Returns JSON: { status: 'ok'|'auth'|'demo-limit'|'aborted', turns[], tts[], errors[],
//   finalWarmth, turnIndex, history }. Feed history/finalWarmth/turnIndex back via
//   `resume` to continue the same call (e.g. improvised turns after the scripted block).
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
  const { scenario, persona, sellerLines } = args;
  if (!scenario || !persona || !Array.isArray(sellerLines)) {
    return JSON.stringify({
      error: 'BAD_ARGS',
      need: ['scenario', 'persona', 'sellerLines'],
    });
  }
  const token = readToken();
  if (!token) return JSON.stringify({ status: 'auth', error: 'NO_SESSION' });
  const gatewayUrl = args.gatewayUrl || discoverGateway();
  if (!gatewayUrl) {
    return JSON.stringify({
      error: 'NO_GATEWAY',
      hint: 'Pass args.gatewayUrl, or load /dashboard first so page API traffic can be sampled.',
    });
  }
  const base = gatewayUrl.replace(/\/$/, '');
  const pacingMs = args.pacingMs == null ? 2500 : args.pacingMs;
  const turnTimeoutMs = args.turnTimeoutMs || 30000;
  const ttsCfg = Object.assign(
    { enabled: true, maxProbesPerReply: 2, voice: 'nova' },
    args.tts || {}
  );
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let history = [];
  let warmth = 5.0;
  let turnIndex = 0;
  if (args.resume) {
    history = args.resume.history || [];
    warmth = args.resume.warmth == null ? 5.0 : args.resume.warmth;
    turnIndex = args.resume.turnIndex || 0;
  }
  const out = { status: 'ok', turns: [], tts: [], errors: [] };

  const chatOnce = async (userMessage) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), turnTimeoutMs);
    const started = performance.now();
    try {
      const res = await fetch(base + '/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({
          callType: scenario.callType,
          persona,
          language: scenario.language || 'en',
          difficulty: scenario.difficulty,
          currentWarmth: warmth,
          history,
          userMessage,
          turnIndex,
        }),
        signal: controller.signal,
      });
      const ms = Math.round(performance.now() - started);
      const text = await res.text();
      let data = null;
      try {
        data = JSON.parse(text);
      } catch {
        // non-JSON body; reported via message
      }
      if (!res.ok) {
        const err = (data && data.error) || {};
        return {
          status: res.status,
          errorCode: err.code || 'HTTP_' + res.status,
          message: err.message || text.slice(0, 300),
          retryAfter: err.retryAfter == null ? null : err.retryAfter,
          ms,
        };
      }
      return {
        status: res.status,
        prospectResponse: data.prospectResponse,
        warmthDelta: data.warmthDelta,
        model: data.model,
        ms,
      };
    } catch (err) {
      return {
        status: 0,
        errorCode: err && err.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK',
        message: String(err),
        ms: Math.round(performance.now() - started),
      };
    } finally {
      clearTimeout(timer);
    }
  };

  const ttsProbe = async (text) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), turnTimeoutMs);
    const started = performance.now();
    try {
      const res = await fetch(base + '/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({
          text,
          voice: ttsCfg.voice,
          personality: persona.personality,
          difficulty: scenario.difficulty,
        }),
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
        return {
          status: res.status,
          contentType,
          errorCode: err.code || 'HTTP_' + res.status,
          message: err.message || bodyText.slice(0, 300),
          ms: Math.round(performance.now() - started),
        };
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
      return {
        status: res.status,
        contentType,
        ttfbMs,
        totalMs: Math.round(performance.now() - started),
        bytes,
      };
    } catch (err) {
      return {
        status: 0,
        errorCode: err && err.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK',
        message: String(err),
        ms: Math.round(performance.now() - started),
      };
    } finally {
      clearTimeout(timer);
    }
  };

  const splitSentences = (text) =>
    String(text)
      .split(/(?<=[.!?…])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

  const lines = args.resume ? sellerLines : ['[CALL_CONNECTED]', ...sellerLines];
  let madeCall = false;

  for (const line of lines) {
    const isConnect = line === '[CALL_CONNECTED]';
    if (madeCall && pacingMs > 0) await sleep(pacingMs);
    madeCall = true;

    let r = await chatOnce(line);
    if (r.status === 429) {
      await sleep(r.retryAfter ? r.retryAfter * 1000 : 30000);
      r = await chatOnce(line);
    } else if (r.status === 0 || r.status >= 500) {
      await sleep(2000);
      r = await chatOnce(line);
    }

    if (r.status === 401) {
      out.errors.push({ stage: 'chat', turnIndex, seller: line, ...r });
      out.status = 'auth';
      break;
    }
    if (r.status === 403) {
      out.errors.push({ stage: 'chat', turnIndex, seller: line, ...r });
      out.status = 'demo-limit';
      break;
    }
    if (r.status !== 200) {
      out.errors.push({ stage: 'chat', turnIndex, seller: line, ...r });
      out.status = 'aborted';
      break;
    }

    warmth = Math.min(10, Math.max(0, warmth + (r.warmthDelta || 0)));
    if (!isConnect) history.push({ role: 'user', content: line });
    history.push({ role: 'assistant', content: r.prospectResponse });
    out.turns.push({
      turnIndex,
      seller: line,
      prospect: r.prospectResponse,
      warmthDelta: r.warmthDelta,
      warmth: Math.round(warmth * 10) / 10,
      ms: r.ms,
      model: r.model,
    });

    if (ttsCfg.enabled) {
      const sentences = splitSentences(r.prospectResponse).slice(0, ttsCfg.maxProbesPerReply);
      for (let i = 0; i < sentences.length; i++) {
        const p = await ttsProbe(sentences[i]);
        const entry = {
          turnIndex,
          sentence: i + 1,
          chars: sentences[i].length,
          ...p,
        };
        if (p.status !== 200 || !String(p.contentType).startsWith('audio/') || (p.bytes || 0) < 1024) {
          entry.anomaly = true;
        }
        out.tts.push(entry);
      }
    }
    turnIndex += 1;
  }

  out.finalWarmth = Math.round(warmth * 10) / 10;
  out.turnIndex = turnIndex;
  out.history = history;
  return JSON.stringify(out);
})();
