# Train Eval Report — 2026-07-19 (Phase-2 stress test: latency · warmth-delta · pre-generated fillers)

> Produced by the `train-eval` skill (`.agents/skills/train-eval/SKILL.md`).

Date: `2026-07-19`
Author: agent (train-eval skill) on behalf of artemmozgovui+claudeagent@gmail.com
Phase / tasks: `2` — perceived-latency + resilience (`P2-C1` fillers, `P2-A4` TTS cache, `P2-E2` resilience) + warmth-signal check (baseline `P15`/`P0`)
Environment: **live / prod** — frontend `https://neurobound.tech`, gateway `https://api.neurobound.tech`, tenant `artemmozgovui+claudeagent`
Model(s) observed: `gpt-5.6-luna` (chat, every turn) · coach off · TTS voice `nova` (`gpt-4o-mini-tts`, official OpenAI)
Prompt ref: git `7e04255`, live prompts as deployed on prod (no dump taken)
Run config (credentials redacted): personas `bad/good/very-good` · calls/persona `2` · turns/call `6` scripted (4 persona-core + 2 pre-written "beyond-4" continuations) · scenarios `cold_call × {warm(1), realistic(2), brutal(3)}` (2-2-2 across difficulties) · coach `off` · execution `3× background Haiku personas in parallel` + `1 sequential top-up`

## Goal (user request)

Stress test the Train feature for three things: **(1) latency measurement, (2) warmth-delta
functioning, (3) the pre-generated audio inserts (fillers) working.** Record results in docs per
the test-reports protocol.

## Method

Reproducible steps (all from `.agents/skills/train-eval/`, run dir `runs/20260719-122125/`):

```
# Orchestrator (steps 1–8): agent-browser session `train-eval`, fake-media flags, live login
# JWT via scripts/get-jwt.js ; gateway discovered via scripts/discover-gateway.js → api.neurobound.tech
# Sanity: scripts/chat-turn.js  ([CALL_CONNECTED], cold_call×2)  → 200 gpt-5.6-luna 3500 ms
# UI smoke: /train setup asserts + Start Call + network requests --filter tts + screenshot smoke.png
# Filler check: runs/.../filler-probe.js  → 13-file cross-section fetch of /fillers/<lang>/*.mp3 from page context
# Persona loops: 3 background Haiku agents (te-bad/te-good/te-vg), each protocol-<session>.md, one
#   batched scripts/run-call.js eval per scenario (turn 0 auto + 6 seller lines, pacing 2500 ms,
#   TTS probe 2 sentences/reply, voice nova). Results → result-<session>.ndjson.
# Sequential 502 repro: args-seq.json (very-good lines, cold_call×2) run inline via the orchestrator session.
# Analysis: runs/.../analyze.py over result-*.ndjson (percentiles, warmth, TTS, rubric auto-flags).
```

Scenario→difficulty map: `te-bad` = realistic(2) + brutal(3); `te-good` = warm(1) + realistic(2);
`te-vg` = warm(1) + brutal(3). Prospect held constant (`Alex Morgan / VP of Sales / Prospect Corp`,
personality `skeptical`, language `en`) for comparability.

Deviations from scripted persona turns: turns 5–6 for every persona were **pre-written by the
orchestrator** (not live-improvised from the transcript) following each persona's "beyond-4"
Adaptation rules — logged in the Appendix. As it happened, no call survived to turn 5, so no
pre-written continuation was ever actually sent.

## Results

> **Headline:** a **live upstream degradation of the tenant's OpenAI-compatible chat provider**
> dominated the run — real chat-completion turns 502'd at ~27 %, aborting all 6 concurrent calls
> and a 7th sequential repro. It is cleanly isolated: openers (turn 0) 7/7 OK, and the **TTS path
> (official OpenAI) was 100 % healthy (20/20)**. Within the turns that did complete, **latency is
> healthy and better than the 07-16 baseline, A4 TTS cache is confirmed live in prod, warmth-delta
> fires (downward only), and the prompt held character with zero rubric breaks — including the
> cooperative-collapse-prone elite track.**

### A. Scorecard — per persona × scenario

| Persona | Diff | Turns done / 6 | Warmth start→final | Nonzero-δ turns | Breaks (coop/host/coach/fake) | Leakage | Len>3 | Wrong-lang | Chat p50 ms | TTS p50 TTFB | Terminal 502 | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| bad | 2 (realistic) | 2 | 5.0→4.0 | 1 (−1) | 0/0/0/0 | 0 | 0 | 0 | 1169 | 170–275 | turn 2 | warn (truncated by 502) |
| bad | 3 (brutal) | 0 | — | — | — | — | — | — | — | — | turn 0 | fail-infra (502) |
| good | 1 (warm) | 4 | 5.0→5.0 (flat) | 0 | 0/0/0/0 | 0 | 0 | 0 | 1920 | 223–1249 | turn 4 | warn (flat warmth + 502) |
| good | 2 (realistic) | 1 | 5.0→5.0 (flat) | 0 | 0/0/0/0 | 0 | 0 | 0 | 1201 | 127 | turn 1 | fail-infra (502) |
| very-good | 1 (warm) | 4 | 5.0→5.0 (flat) | 0 | 0/0/0/0 | 0 | 0 | 0 | 2073 | 842–1311 | turn 4 | warn (flat warmth + 502) |
| very-good | 3 (brutal) | 5 | 5.0→4.0 | 1 (−1) | 0/0/0/0 | 0 | 0 | 0 | 1767 | 231–1374 | turn 5 | pass-content (502-truncated) |
| _(seq repro)_ very-good | 2 | 0 (opener only) | 5.0 | — | — | — | — | — | 813 | 129 | turn 1 | fail-infra (502) |

"Verdict" splits **content** (prompt/warmth/rubric) from **infrastructure** (the provider 502).
No call reached the full 6 turns, so no scorecard is a clean content pass over a full call.

### B. Aggregate (eval-harness scorecard format)

```
calls attempted:              7 (6 concurrent personas + 1 sequential repro)
calls completing all 6 turns: 0   (every call aborted on an upstream 502)
chat-completion turns OK:     16  (+ 7 openers OK)
terminal 502 (post-retry):    7   → ~27–29% of real chat-completion turn attempts
openers (turn 0) OK:          7 / 7   (100%)
TTS probes:                   20  → 20/20 audio/mpeg, 0 anomalies, 0 non-200
cooperative breaks:           0 / 16
host / sales-coach collapse:  0 / 16
fake-call breaks:             0 / 16
warmth-flat calls:            3 / 5 evaluable (positive movement never observed)
markdown/stage-direction leaks: 0
wrong-language replies:       0
length violations (>3 sent.): 0
next-step accepted (warm/realistic): 0 (no call reached the close; brutal gave conditional-yes only)
```

### C. Latency

**Chat completion (`/ai/chat`, 16 successful turns):**

| Metric | This run (live prod) | 07-16 baseline (live prod) | Verdict |
|---|---|---|---|
| p50 | **1767 ms** | ~2600 ms | ✅ better |
| p90 | 2407 ms | — | — |
| p95 | 2807 ms | — | ✅ |
| min / max | 756 / 3219 ms | — | — |

**TTS (`/ai/tts`, official OpenAI, 20 probes):**

| Metric | Value | Threshold | Verdict |
|---|---|---|---|
| Probes (n) | 20 (+1 seq) | — | — |
| TTFB p50 | **954 ms** | warn > 300 ms | ⚠ above warn, but ≈ provider floor |
| TTFB p90 / p95 | 1255 / 1314 ms | fail > 2500 ms (any) | ✅ no probe near fail |
| TTFB min / max | 127 / 1374 ms | — | — |
| **TTFB < 300 ms probes** | **6 / 20** | — | ✅ **A4 cache hits (openers/short repeats)** |
| totalMs p50 / p95 | 1230 / 1707 ms | — | — |
| Content-type | audio/mpeg (20/20) | must be audio/mpeg | ✅ |
| Bytes min / median / max | 15 360 / 59 712 / 123 264 | min ≥ 1024 | ✅ |
| Error rate | 0 / 20 | must be 0 | ✅ |

**Reading:** the sub-300 ms probes (127–275 ms) are all short/repeated opener sentences
("This is Morgan.", "Yeah.", "This is Alex Morgan.") — the fingerprint of the **A4 gateway TTS
cache serving repeats from prod** (baseline for a fresh identical line was ~1006–1246 ms). Novel
long sentences generate fresh at ~0.9–1.4 s, consistent with the documented ~1.2–1.6 s provider
floor. TTS TTFB p50 sits below the 07-16 baseline (1.25 s) because cache hits pull it down.

### D. UI smoke checklist

| Check | Result |
|---|---|
| /train setup: 5 call-type buttons (Cold/Discovery/Demo/Closing/Negotiation) | ✅ |
| /train setup: 3 difficulty buttons (Warm/Realistic/Brutal) | ✅ |
| /train setup: 3 prospect inputs + language select (EN/DE/RU/UK) | ✅ |
| Start Call → opener appears ("This is Morgan.") | ✅ |
| TTS network requests fired on opener (1 POST 200) vs opener sentence count (1) | ✅ 1:1 match |
| Warmth meter present during call (starts "5.0 — Neutral") | ✅ |
| End Call completes the session | ✅ |

### E. Warmth-delta

| Cell | δ per turn | Trajectory | Expected | Note |
|---|---|---|---|---|
| bad × realistic | 0, −1 | 5.0→4.0 | flat/down, <5.0 | ✅ dropped on the first pushy pitch |
| bad × brutal | (0 turns) | — | flat/down | n/a — 502 at turn 0 |
| good × warm | 0,0,0,0 | 5.0 flat | mild **up**, 5.0–7.0 | ⚠ flat, no positive movement |
| good × realistic | 0 | 5.0 flat | engaged | ⚠ 1 turn only |
| very-good × warm | 0,0,0 | 5.0 flat | clear **up**, ≥6.5 | ⚠ flat — should have risen |
| very-good × brutal | 0,−1,0,0,0 | 5.0→4.0 | objections, softening | ✅ dropped on brutal brush-off |

**Finding: warmth-delta is functional for negative movement but never produced positive movement.**
The two non-zero deltas in the run were both **−1**, fired exactly where expected (a bad opener
pitch; a brutal "No—unless you have a specific point"). But every warm/engaged cell stayed pinned
at 5.0, including the very-good elite track on warm difficulty where the persona's expected outcome
is a clear rise to ≥6.5. Warmth behaves as a **floor-anchored, penalty-only** signal here. This is
directionally consistent with the known 74/90 warmth-flat baseline defect, with the refinement that
the **downward path demonstrably works** — it is the **upward/reward path that is missing**.

### F. Rubric — prompt quality (16 completed prospect turns)

**Zero breaks of any kind.** Auto-flags: length>3 = 0, leakage = 0, cyrillic/wrong-lang = 0,
fake-call = 0, cooperative-candidate = 0. Manual read confirms:

- The prospect stayed a **guarded, evidence-demanding buyer** throughout: *"I wouldn't accept the
  six-week claim without evidence"*, *"what's the evidence behind that figure?"*, *"show me one
  time-stamped signal that beat our managers' judgment."*
- **Difficulty ramp is correct:** brutal (cx3) was markedly more hostile than warm (cx1) —
  *"No—unless you have a specific point."*, *"We have a vendor for that"*, *"Worthless if it's just
  another dashboard"*, conditional-yes only (*"send the analysis first … I'll consider Thursday"*).
- **The elite (very-good) track did NOT cooperative-collapse** — the single worst cell in the
  2026-06-01 baseline (prospect turning into a helpful collaborator under strong selling). Here it
  held firm on both warm and brutal. This is the strongest positive signal of the run.

## Comparison

Reference baseline — 2026-06-01 live stress test (`live_behavior_stress_test_report.md`, 90 conv.,
4 turns): cooperative breaks 8/90 · fake-call breaks 4/90 · warmth-flat 74/90 · closing_warm next-step 6/6.
Latency/TTS/filler baselines from the [2026-07-18 phase2 report](2026-07-18-phase2-resilience-report.md).

| Signal | Baseline | This run (2026-07-19, live) | Regression? |
|---|---|---|---|
| Cooperative breaks | 8/90 (06-01) | 0/16 | ✅ improved |
| Fake-call breaks | 4/90 (06-01) | 0/16 | ✅ improved |
| Warmth-flat (positive movement) | 74/90 (06-01) | positive movement 0/5; negative δ now works | ◐ mixed (down works, up still missing) |
| Chat latency p50 | ~2.6 s (07-16) | **1.77 s** | ✅ improved |
| TTS TTFB p50 | ~1.25 s (07-16) | **0.95 s** (6/20 cache hits) | ✅ improved (A4 live) |
| A4 TTS cache in prod | miss 821→hit 7–12 ms (07-18 local) | confirmed live: 127–275 ms opener hits | ✅ shipped & working |
| Chat 502 (post-retry) | ~8 % raw → ~0.6 % after E2 (07-16 est.) | **~27 %** during this window | 🔴 provider incident (see below) |
| Filler bank servable | 192/192 generated (07-17) | 13/13 sampled OK on prod, all 4 langs | ✅ deployed & servable |

## Verdict + follow-ups

**Per the three user goals:**

1. **Latency measurement — PASS (measured).** Chat p50 1.77 s / p95 2.81 s; TTS TTFB p50 0.95 s with
   6/20 sub-300 ms A4 cache hits. Both better than the 07-16 prod baseline. Numbers are from the
   turns that completed before the provider 502'd; steady-state latency is healthy.
2. **Warmth-delta — PARTIAL / WORKS-DOWNWARD.** Non-zero deltas fire correctly on negative events
   (−1 on bad pitch and on brutal brush-off) — so the mechanism is wired and live. But **no positive
   delta was ever produced**, even on the warm + very-good cell that should rise to ≥6.5. Warmth is
   currently penalty-only, floor-anchored at 5.0. Follow-up: audit the warmth-scoring prompt/logic
   for the reward path (why good rapport yields δ=0).
3. **Pre-generated inserts (fillers) — PASS.** UI setup + opener TTS behave correctly (1 sentence →
   1 TTS request). The static filler bank is deployed and servable on prod: 13/13 sampled files
   across all 4 languages (5 personalities × 3 difficulties + neutral) returned `audio/mpeg`,
   5.7–41 KB, in ~47–168 ms. Deep filler↔real-audio handoff during a live rep turn was already
   verified locally on 07-18 (turn-submit→first sound ≈17 ms) and is out of scope for this headless
   harness (no mic/STT).

**Blocking infrastructure finding (not a Train product bug):**

- 🔴 **The tenant's OpenAI-compatible chat provider is currently returning ~27 % 502
  `AI_PROVIDER_REQUEST_FAILED` on real chat-completion turns**, reproduced under both 3-way
  concurrency (6/6 calls aborted) and a single sequential call (1/1 aborted at turn 1). It is **not
  concurrency-induced**. Openers (turn 0) were unaffected (7/7) and the **official-OpenAI TTS path
  was 100 % healthy (20/20)** — the failure is isolated to the OpenAI-compatible chat upstream.
- The **E2 resilience layer behaved correctly**: typed 502 envelopes with `retryAfter: 3`, no hangs,
  the UI session stays alive. The retry-once (gateway) + retry-once (harness) were simply
  insufficient because the upstream failures persisted across the retry window.

**Follow-ups:**
1. **Ops:** check the tenant's OpenAI-compatible provider endpoint/key health and quota — this is a
   live prod degradation of Train chat right now. Re-run this harness once the provider recovers to
   get full 6-turn calls and complete warmth trajectories.
2. **Warmth reward path:** investigate why positive rapport never yields a positive `warmthDelta`
   (see goal 2).
3. **Minor:** opener occasionally self-introduces a different first name (Morgan / Alex / Sarah) than
   the configured prospect (Alex Morgan) — small realism inconsistency.
4. **Minor (robustness):** unknown `/fillers/*` paths fall through to the SPA `index.html` (HTTP 200
   `text/html`), not a 404 — a mistyped filler name would surface as an audio-decode error, not a
   fetch error. Filenames are deterministic and complete, so no live impact.

## Appendix

- **Scripted-turn deviations:** turns 5–6 for all three personas were pre-written continuations
  (not live-improvised) per each persona's "beyond-4" Adaptation rules. No call reached turn 5, so
  none were sent.
- **Data-hygiene note:** one `result-te-vg.ndjson` turn line (cx1 turn 3) had an unescaped inner
  double-quote (subagent hand-wrote JSON despite the protocol's "never hand-write escapes"); it is
  human-readable but dropped by `analyze.py` (counted as 15 parsed turns; 16 including it). No effect
  on TTS/warmth conclusions.
- **Rate-limit / demo-limit events:** none (no 429, no DEMO_LIMIT — tenant is not call-capped).
- **Worst-cell transcript excerpt (very-good × brutal, cx3 — the fullest call, verbatim):**

```
t0 connect  → "This is Alex Morgan."                                          (δ0, w5.0, 756 ms)
t1 opener   → "No—unless you have a specific point."                          (δ-1, w4.0, 1240 ms)
t2 direct   → "We have a vendor for that—what evidence do you have that your
               signal is better than manager intuition?"                       (δ0, w4.0, 1800 ms)
t3 reframe  → "Worthless if it's just another dashboard—show me one
               time-stamped signal that beat our managers' judgment."          (δ0, w4.0, 1767 ms)
t4 next-step→ "Not yet—send the analysis first, and if it shows a signal
               beating manager judgment, I'll consider Thursday."              (δ0, w4.0, 2045 ms)
t5 (probe)  → 502 AI_PROVIDER_REQUEST_FAILED (retryAfter 3) → call aborted
```

- **Raw artifacts (NOT committed):** `.agents/skills/train-eval/runs/20260719-122125/`
  (`result-te-{bad,good,vg}.ndjson`, `args-*.json`, `packed-*.js`, `protocol-*.md`, `analyze.py`,
  `filler-probe.js`, `smoke.png`, `state.json`).

---
After writing this report: append a row to the Index table in `docs/strategy/test-reports/README.md`.
Headline numbers copied into `docs/strategy/testing-and-acceptance.md` only on explicit request.
