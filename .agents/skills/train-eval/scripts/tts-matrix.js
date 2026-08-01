// train-eval (Phase D go/nogo): TTFB matrix across language x gender x route.
// Probes /ai/tts (REST whole-clip, Phase B baseline) and /ai/tts/stream (Phase C WS+PCM) with
// identical text so the delta is purely transport. Unique text per cell defeats the TTS cache —
// a cache hit returns in ~0 ms and would flatter the numbers.
// Args: { gatewayUrl?, cells:[{language,gender}], text, routes:['rest','stream'],
//         callSessionId?, personality?, difficulty?, warmth?, pacingMs?, timeoutMs? }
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

  const cells = args.cells || [];
  const routes = args.routes || ['rest', 'stream'];
  const timeoutMs = args.timeoutMs || 30000;
  const pacingMs = args.pacingMs == null ? 700 : args.pacingMs;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const stamp = Date.now().toString(36);

  const TEXT = args.text || {
    en: 'We already have a vendor for that, and the contract runs through next quarter.',
    de: 'Wir haben dafür bereits einen Anbieter, und der Vertrag läuft noch bis zum nächsten Quartal.',
    ru: 'У нас уже есть поставщик, и договор действует до конца следующего квартала.',
    uk: 'У нас вже є постачальник, і договір діє до кінця наступного кварталу.',
  };

  const results = [];
  for (const cell of cells) {
    for (const route of routes) {
      const path = route === 'rest' ? '/ai/tts' : '/ai/tts/stream';
      // Unique suffix per (cell, route, run) so neither route can serve the other's cache entry.
      const text = (TEXT[cell.language] || TEXT.en) + ' ' + stamp + route.slice(0, 2) + cell.gender[0];
      const body = {
        text,
        language: cell.language,
        gender: cell.gender,
        personality: args.personality,
        difficulty: args.difficulty,
      };
      if (args.warmth != null) body.warmth = args.warmth;
      if (args.callSessionId) body.callSessionId = args.callSessionId;

      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      const t0 = performance.now();
      try {
        const res = await fetch(base + path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          signal: ctrl.signal,
          body: JSON.stringify(body),
        });
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !res.body) {
          const txt = await res.text().catch(() => '');
          results.push({ ...cell, route, status: res.status, contentType, error: txt.slice(0, 200) });
        } else {
          const reader = res.body.getReader();
          let ttfb = null;
          let bytes = 0;
          let chunks = 0;
          for (;;) {
            const { done, value } = await reader.read();
            if (value && value.length > 0) {
              if (ttfb === null) ttfb = Math.round(performance.now() - t0);
              bytes += value.length;
              chunks += 1;
            }
            if (done) break;
          }
          results.push({
            ...cell,
            route,
            status: res.status,
            contentType,
            streamed: contentType.startsWith('audio/pcm'),
            ttfbMs: ttfb,
            totalMs: Math.round(performance.now() - t0),
            bytes,
            chunks,
            chars: text.length,
          });
        }
      } catch (e) {
        results.push({ ...cell, route, errorCode: e && e.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK', message: String(e) });
      } finally {
        clearTimeout(timer);
      }
      if (pacingMs > 0) await sleep(pacingMs);
    }
  }
  return JSON.stringify({ base, results });
})();
