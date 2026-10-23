/**
 * Page-context generation runner for generate-eval.
 *
 * Reads `window.__generateEvalArgs` and returns a JSON string. Pack it with
 * ../../train-eval/scripts/pack-eval.py, then `agent-browser eval --stdin`.
 *
 * Auth is the Better Auth httpOnly session cookie, attached by the browser via
 * `credentials: 'include'` — no Authorization header, no token in args, none on disk. A 401
 * surfaces as `NO_SESSION` (re-login).
 *
 * Args: {
 *   gatewayUrl?: string,          // discovered from page traffic when omitted
 *   mode: 'preflight' | 'single' | 'sequence',
 *   framework?: 'A'|'B'|'C'|'D',  // single mode
 *   campaignId?: string,
 *   scenarios: Array<{ id: string, request: object }>,
 *   pacingMs?: number,            // default 2500; pacing lives here because shell sleep is blocked
 *   repetitions?: number          // default 1; >1 for reliability runs
 * }
 */
(async () => {
  const args = window.__generateEvalArgs || {};
  const pacing = args.pacingMs ?? 2500;
  const reps = Math.max(1, args.repetitions ?? 1);

  const gatewayUrl =
    args.gatewayUrl ||
    (window.__NB_GATEWAY_URL ??
      // Fall back to same-origin /api; the caller should pass gatewayUrl if neither applies.
      `${location.origin.replace(/\/$/, '')}`);

  const path =
    args.mode === 'preflight'
      ? '/ai/generate-preflight'
      : args.mode === 'sequence'
        ? '/ai/sequences'
        : '/ai/generate-emails';

  const results = [];

  for (const scenario of args.scenarios || []) {
    for (let rep = 0; rep < reps; rep += 1) {
      const body = { ...scenario.request };
      if (args.mode === 'single') body.framework = args.framework || 'A';
      if (args.campaignId) body.campaignId = args.campaignId;

      const started = performance.now();
      try {
        const res = await fetch(`${gatewayUrl}${path}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(body),
        });
        const text = await res.text();
        let parsed = null;
        try {
          parsed = text.trim() ? JSON.parse(text) : null;
        } catch {
          /* keep the raw text below — malformed output is itself a finding */
        }

        results.push({
          id: scenario.id,
          rep,
          status: res.status,
          ms: Math.round(performance.now() - started),
          // Recorded verbatim. An empty 200 is the historical failure this watches for.
          empty: !text.trim(),
          malformed: !!text.trim() && parsed === null,
          raw: parsed === null ? text.slice(0, 2000) : undefined,
          body: parsed,
          errorCode: res.ok
            ? undefined
            : res.status === 401
              ? 'NO_SESSION'
              : parsed?.error?.code,
        });
      } catch (err) {
        results.push({
          id: scenario.id,
          rep,
          status: 0,
          ms: Math.round(performance.now() - started),
          errorCode: 'NETWORK',
          raw: String(err).slice(0, 500),
        });
      }

      // Pacing must happen here: the agent layer cannot call sleep.
      if (pacing > 0) await new Promise((r) => setTimeout(r, pacing));
    }
  }

  return JSON.stringify({ mode: args.mode, path, count: results.length, results });
})();
