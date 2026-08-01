// train-eval (Phase D go/nogo): measure the REAL perceived-latency chain of one Train turn.
// Mirrors what useStreamingTurn.ts actually does: stream /ai/chat/stream, render text per token,
// but only enqueue TTS once a COMPLETE sentence exists. This quantifies the user-reported
// "prospect text appears long before the voice" gap and separates its three contributors:
//   firstTokenMs      -> text becomes visible
//   firstSentenceMs   -> first complete sentence exists (earliest TTS can even be requested)
//   ttsTtfbMs         -> time from that request to the first audio byte
//   firstAudioMs      -> firstSentenceMs + ttsTtfbMs  (voice becomes audible)
//   textLeadMs        -> firstAudioMs - firstTokenMs  (the gap the user hears)
// Args: { gatewayUrl?, scenario:{callType,difficulty,language}, persona, userMessage,
//         route: 'stream'|'rest', reserve?: true, timeoutMs?, midCall?: true, history?: [...] }
//
// midCall matters. Turn 0 with empty history always elicits a short opener ("Make it quick."), whose
// 4-token first sentence makes textLeadMs a best case and UNDER-reports the gap. Real mid-call first
// sentences run 47-94 characters. Pass `midCall: true` for a representative measurement, or supply
// your own `history` ([{role:'user'|'assistant', content}]).
(async () => {
  const discoverGateway = () => {
    const RE = /\/(ai|usage|tenants|campaigns|reports|apollo|train-prompts|ai-prompts|problem-reports)(\/|$)/;
    for (const e of performance.getEntriesByType('resource')) {
      if (e.initiatorType !== 'fetch' && e.initiatorType !== 'xmlhttprequest') continue;
      let u;
      try { u = new URL(e.name); } catch { continue; }
      const m = u.pathname.match(RE);
      if (!m) continue;
      return (u.origin + u.pathname.slice(0, m.index)).replace(/\/$/, '');
    }
    return null;
  };

  const args = window.__trainEvalArgs || {};
  const { scenario, persona } = args;
  const base = (args.gatewayUrl || discoverGateway() || '').replace(/\/$/, '');
  if (!base) return JSON.stringify({ error: 'NO_GATEWAY' });
  if (!scenario || !persona) return JSON.stringify({ error: 'BAD_ARGS', need: ['scenario', 'persona'] });

  const timeoutMs = args.timeoutMs || 45000;
  const route = args.route === 'rest' ? '/ai/tts' : '/ai/tts/stream';

  // A short, neutral discovery exchange: enough context that the prospect answers in full sentences
  // rather than with a one-line brush-off, without steering the content.
  const MID_CALL_USER_MESSAGE = 'That makes sense. How are you handling that process today?';
  const DEFAULT_MID_CALL_HISTORY = [
    { role: 'assistant', content: 'Yes? Make it quick.' },
    { role: 'user', content: "Thanks for taking the call. I'll be brief — we work with teams on pipeline slippage." },
    { role: 'assistant', content: "We've heard that pitch before. What exactly is different about yours?" },
    { role: 'user', content: 'Fair question. Rather than pitch, can I ask how your team tracks it now?' },
  ];
  const history = args.history ?? (args.midCall ? DEFAULT_MID_CALL_HISTORY : []);

  // Same helpers as frontend/src/features/train/streamParsing.ts (kept in sync by hand).
  const stripWarmthDelta = (s) => s.replace(/\s*WARMTH_DELTA:[\s\S]*$/, '');
  const stripStage = (s) => s.replace(/\([^)]*\)/g, '').replace(/[ \t]{2,}/g, ' ');
  const firstSentenceOf = (buffer) => {
    const m = buffer.match(/^([\s\S]*?[.!?…]+)(\s+|$)/);
    return m ? m[1].trim() : null;
  };

  const out = { route, base };

  // Phase E: reserve a channel so the engine pin is exercised exactly like a real call.
  if (args.reserve) {
    const t = performance.now();
    try {
      const res = await fetch(base + '/ai/call-session/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          callType: scenario.callType,
          language: scenario.language,
          difficulty: scenario.difficulty,
          persona,
          mode: 'http',
        }),
      });
      const body = await res.json().catch(() => ({}));
      out.reserve = {
        status: res.status,
        ms: Math.round(performance.now() - t),
        callSessionId: body.callSessionId,
        ttsEngine: body.ttsEngine,
        audioTier: body.audioTier,
        idle: body.idle,
      };
    } catch (e) {
      out.reserve = { error: String(e) };
    }
  }
  const callSessionId = out.reserve && out.reserve.callSessionId;

  // ── Leg 1: the chat SSE stream ──────────────────────────────────────────────────────────
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = performance.now();
  let firstTokenMs = null;
  let firstSentenceMs = null;
  let firstSentence = null;
  let acc = '';
  let tokenCount = 0;

  try {
    const res = await fetch(base + '/ai/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      signal: ctrl.signal,
      body: JSON.stringify({
        callType: scenario.callType,
        persona,
        language: scenario.language || 'en',
        difficulty: scenario.difficulty,
        currentWarmth: 5,
        history,
        userMessage: args.userMessage || (history.length ? MID_CALL_USER_MESSAGE : '[CALL_CONNECTED]'),
        turnIndex: history.filter((turn) => turn.role === 'assistant').length,
      }),
    });
    if (!res.ok || !res.body) {
      const txt = await res.text().catch(() => '');
      clearTimeout(timer);
      return JSON.stringify({
        ...out,
        status: res.status,
        errorCode: res.status === 401 ? 'NO_SESSION' : 'HTTP_' + res.status,
        message: txt.slice(0, 300),
      });
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let done = false;
    while (!done) {
      const r = await reader.read();
      if (r.done) break;
      buf += dec.decode(r.value, { stream: true });
      const parts = buf.split('\n\n');
      buf = parts.pop() || '';
      for (const part of parts) {
        let ev = '';
        let dataStr = '';
        for (const line of part.trim().split('\n')) {
          if (line.startsWith('event: ')) ev = line.slice(7).trim();
          else if (line.startsWith('data: ')) dataStr = line.slice(6).trim();
        }
        if (!dataStr) continue;
        let payload;
        try { payload = JSON.parse(dataStr); } catch { continue; }
        if (ev === 'token') {
          tokenCount += 1;
          if (firstTokenMs === null) firstTokenMs = Math.round(performance.now() - t0);
          acc += payload.text;
          if (firstSentenceMs === null) {
            const s = firstSentenceOf(stripWarmthDelta(acc));
            if (s && /[\p{L}\p{N}]/u.test(s)) {
              firstSentenceMs = Math.round(performance.now() - t0);
              firstSentence = stripStage(s).trim();
              done = true; // stop reading; the UI would fire TTS right here
              break;
            }
          }
        } else if (ev === 'done') {
          out.fullReply = payload.prospectResponse;
          out.warmthDelta = payload.warmthDelta;
          done = true;
          break;
        }
      }
    }
    try { await reader.cancel(); } catch { /* already closed */ }
  } catch (e) {
    clearTimeout(timer);
    return JSON.stringify({ ...out, errorCode: e && e.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK', message: String(e) });
  }
  clearTimeout(timer);

  out.firstTokenMs = firstTokenMs;
  out.firstSentenceMs = firstSentenceMs;
  out.firstSentence = firstSentence;
  out.tokensToFirstSentence = tokenCount;

  if (!firstSentence) return JSON.stringify({ ...out, note: 'no complete sentence captured' });

  // ── Leg 2: TTS for that first sentence, timed exactly as the queue would ────────────────
  const ctrl2 = new AbortController();
  const timer2 = setTimeout(() => ctrl2.abort(), timeoutMs);
  const t1 = performance.now();
  try {
    const body = {
      text: firstSentence,
      personality: persona.personality,
      difficulty: scenario.difficulty,
      language: scenario.language || 'en',
      gender: persona.gender,
    };
    if (callSessionId) body.callSessionId = callSessionId;
    const res = await fetch(base + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      signal: ctrl2.signal,
      body: JSON.stringify(body),
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !res.body) {
      const txt = await res.text().catch(() => '');
      clearTimeout(timer2);
      return JSON.stringify({ ...out, tts: { status: res.status, contentType, message: txt.slice(0, 300) } });
    }
    const reader = res.body.getReader();
    let ttfb = null;
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (value && value.length > 0) {
        if (ttfb === null) ttfb = Math.round(performance.now() - t1);
        bytes += value.length;
      }
      if (done) break;
    }
    clearTimeout(timer2);
    out.tts = {
      status: res.status,
      contentType,
      ttfbMs: ttfb,
      totalMs: Math.round(performance.now() - t1),
      bytes,
      chars: firstSentence.length,
      streamed: contentType.startsWith('audio/pcm'),
    };
    out.firstAudioMs = firstSentenceMs + ttfb;
    out.textLeadMs = out.firstAudioMs - firstTokenMs;
  } catch (e) {
    clearTimeout(timer2);
    out.tts = { errorCode: e && e.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK', message: String(e) };
  }

  return JSON.stringify(out);
})();
