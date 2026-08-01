// train-eval: how much does STT latency grow with utterance length? (Phase D measurement M1)
//
// `/ai/transcribe` uploads the whole recording after the rep stops speaking, so this delay sits
// *before* the filler even starts and is invisible in the pipeline-probe chain, which begins at the
// chat request. Reported by the operator as "long phrases take much longer to process".
//
// Method: synthesize speech of known durations through the tenant's own /ai/tts, then feed each clip
// back to /ai/transcribe and time it. Synthetic speech transcribes more cleanly than a real rep, so
// treat the absolute numbers as a floor — the quantity of interest is the SLOPE (ms of latency per
// second of audio) and the fixed INTERCEPT, which is what a fix has to flatten.
//
// Args: { gatewayUrl?, durationsSec?: [5,15,30,45], repeats?: 5, language?: 'en',
//         gender?: 'male', callSessionId?, pacingMs?, timeoutMs? }
// Returns: { base, samples: [{durationSec, bytes, sttMs, chars}], summary: [{durationSec, n, p50, min, max}],
//            slopeMsPerSec, interceptMs }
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
  const base = (args.gatewayUrl || discoverGateway() || '').replace(/\/$/, '');
  if (!base) return JSON.stringify({ error: 'NO_GATEWAY' });

  const durations = args.durationsSec || [5, 15, 30, 45];
  const repeats = args.repeats || 5;
  const language = args.language || 'en';
  const gender = args.gender || 'male';
  const pacingMs = args.pacingMs == null ? 400 : args.pacingMs;
  const timeoutMs = args.timeoutMs || 120000;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ~150 words/minute of natural speech = ~2.5 words/second. Repeat a neutral sales sentence until the
  // target duration is reached; content is irrelevant to the measurement, length is not.
  const SENTENCE = 'We looked at the pipeline numbers again this quarter and the slippage is concentrated in the final stage.';
  const WORDS_PER_SEC = 2.5;
  const textFor = (seconds) => {
    const words = SENTENCE.split(' ');
    const need = Math.round(seconds * WORDS_PER_SEC);
    const out = [];
    while (out.length < need) out.push(words[out.length % words.length]);
    return `${out.join(' ')}.`;
  };

  const synthesize = async (seconds) => {
    const res = await fetch(`${base}/ai/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        text: textFor(seconds),
        language,
        gender,
        ...(args.callSessionId ? { callSessionId: args.callSessionId } : {}),
      }),
    });
    if (!res.ok) throw new Error(`tts ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
    return res.blob();
  };

  const transcribe = async (blob) => {
    const form = new FormData();
    form.append('language', language);
    // The route reads the language hint before the file, so field order matters.
    form.append('file', blob, 'sweep.mp3');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const started = performance.now();
    try {
      const res = await fetch(`${base}/ai/transcribe`, {
        method: 'POST', credentials: 'include', body: form, signal: ctrl.signal,
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`transcribe ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
      return { sttMs: Math.round(performance.now() - started), chars: (body.text || '').length };
    } finally {
      clearTimeout(timer);
    }
  };

  const samples = [];
  const errors = [];
  for (const durationSec of durations) {
    let blob;
    try {
      blob = await synthesize(durationSec);
    } catch (e) {
      errors.push({ durationSec, stage: 'tts', message: String(e && e.message || e) });
      continue;
    }
    for (let i = 0; i < repeats; i += 1) {
      try {
        const { sttMs, chars } = await transcribe(blob);
        samples.push({ durationSec, bytes: blob.size, sttMs, chars });
      } catch (e) {
        errors.push({ durationSec, stage: 'stt', message: String(e && e.message || e) });
      }
      if (pacingMs) await sleep(pacingMs);
    }
  }

  const p50 = (xs) => {
    const s = [...xs].sort((a, b) => a - b);
    if (s.length === 0) return null;
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
  };

  const summary = durations.map((durationSec) => {
    const xs = samples.filter((s) => s.durationSec === durationSec).map((s) => s.sttMs);
    return { durationSec, n: xs.length, p50: p50(xs), min: xs.length ? Math.min(...xs) : null, max: xs.length ? Math.max(...xs) : null };
  });

  // Least-squares fit over the per-duration medians: sttMs ≈ intercept + slope * durationSec.
  const fit = summary.filter((row) => row.p50 !== null);
  let slopeMsPerSec = null;
  let interceptMs = null;
  if (fit.length >= 2) {
    const meanX = fit.reduce((a, r) => a + r.durationSec, 0) / fit.length;
    const meanY = fit.reduce((a, r) => a + r.p50, 0) / fit.length;
    const num = fit.reduce((a, r) => a + (r.durationSec - meanX) * (r.p50 - meanY), 0);
    const den = fit.reduce((a, r) => a + (r.durationSec - meanX) ** 2, 0);
    slopeMsPerSec = den === 0 ? null : Math.round(num / den);
    interceptMs = slopeMsPerSec === null ? null : Math.round(meanY - slopeMsPerSec * meanX);
  }

  return JSON.stringify({ base, samples, summary, slopeMsPerSec, interceptMs, errors });
})();
