# 2026-08-05 — `C7`: reasoning pinned off. Latency benchmark + quality scorecard

**Author:** Artem + agent
**Task / test IDs:** `M2` (measurement), `P2-C7` (latency + A/B), `C7`
**Environment:** **production** — https://api.neurobound.tech
**App SHA:** `cd685f2` (merge of `fix/c7-train-reasoning-effort`; instrumentation from `b08dc2a`)
**Models:** text `openai/gpt-5.6-luna` via `openai-compatible` → OpenRouter · TTS not exercised
**`promptsVersion`:** `v2026.08.01-3`, `promptsSource: dir`, `promptContractHash 98c857881fd5cb9b`,
`lastPromptLoad.ok: true` — **unchanged across the before and after runs**, so reasoning effort is the
only variable.

---

## 1. Why this run happened

`M2` shipped `cachedTokensIn` / `reasoningTokens` onto every `call_turn` row and measured them the
same day: reasoning was **62–74 % of every mid-call completion** — output tokens the caller can never
hear, because they are never streamed as content. That confirmed `C7` rather than closing it.

Taking `C7`'s required "before" then exposed something larger: **25 % of Train turns were producing no
reply at all.**

## 2. Method

Both runs used the **identical** probe: `.agents/skills/train-eval/scripts/pipeline-probe.js` with
`midCall: true`, `cold_call × realistic × en`, persona `Alex Morgan / VP of Sales / Prospect Corp`,
driven through `agent-browser` in page context so the Better Auth session cookie rides along.

```bash
python3 .agents/skills/train-eval/scripts/pack-eval.py runs/20260805-m2/probe-args.json \
  .agents/skills/train-eval/scripts/pipeline-probe.js runs/20260805-m2/packed-probe.js
agent-browser --session train-eval eval --stdin < runs/20260805-m2/packed-probe.js   # ×20
```

Figures are read **server-side** from `usage_events` (`event_type='call_turn'`), not from probe
output, so turns that failed are included rather than silently dropped.

- **Before:** 2026-08-05 ~19:38–20:05 UTC, n = 20.
- **After:** 2026-08-05 ~20:42–21:05 UTC, n = 20, gateway restarted 20:40:32 UTC with
  `AI_TRAIN_REASONING_EFFORT=none` (the shipped default).

Quality: three `run-call.js` calls, one per persona track (`bad` / `good` / `very-good`),
`cold_call × realistic × en`, 4 scripted seller turns each, **`tts.enabled: false`** — the run
deliberately spends no Cartesia credit, and no `/ai/opener` or `/ai/filler` is touched because the UI
is not driven.

## 3. Results — latency

| Quantity | Before | After | Change |
|---|---|---|---|
| **Turns producing no reply** | **5 / 20 — 25 %** | **0 / 20** | eliminated |
| `llmTtfbMs` p50 | 2 816 ms | **1 028 ms** | **−63 %** |
| `llmTtfbMs` p95 | 4 312 ms | 3 079 ms | −29 % |
| range | 1 811 – 4 806 ms | 589 – 3 112 ms | — |
| client-observed first token | 1 954 – 5 147 ms | 735 – 2 088 ms | — |
| `reasoningTokens` | p50 57, max 176 | **0 on every row** | parameter confirmed live |
| mean `tokensOut` | ~100 | **25** | −75 % |
| cost per turn | $0.000186 | **$0.000103** | −45 % |

The failed turns are not probe flake: they carry `turnFailed: true`, `llmTotalMs` 5 001–5 003 and zero
tokens. `AI_CHAT_TTFB_BUDGET_MS` is 5 000 ms and a timeout is **deliberately not retried**
(`chat-resilience.ts`), so each one is a dead turn the rep sees.

**Warm-up, stated rather than smoothed away.** The after-run ramps: attempts 1–5 read 3 112 / 2 083 /
2 608 / 3 077 / 1 504 ms, attempts 6–20 have a p50 of **899 ms**. Attempt 1 ran on a cold prefix
(`cachedTokensIn = 0`) because the gateway had just restarted. Both figures are quoted: **1 028 ms over
all 20** is the protocol number and the one comparable to the 2 816 ms baseline, which contained an
equivalent cold start; **899 ms** is steady state. The 3 079 ms p95 is carried almost entirely by the
ramp.

## 4. Results — the regression this exposed, and its cause

| Day | Endpoint | Model id | Train prompts | n | Failed | `llmTtfbMs` p50 |
|---|---|---|---|---|---|---|
| 2026-07-16 | api.openai.com | `gpt-5.6-luna` | sha `3de053d4` | 45 | 0 | **962 ms** |
| 2026-07-20 | api.openai.com | `gpt-5.6-luna` | sha `3de053d4` | 589 | 0 | **842 ms** |
| 2026-07-31 | api.openai.com | `gpt-5.6-luna` | sha `3de053d4` | 27 | 0 | **1 523 ms** |
| 2026-08-03 | api.openai.com | `gpt-5.6-luna` | sha `3de053d4` | 7 | 1 | **3 912 ms** |
| 2026-08-05 (before) | openrouter.ai | `openai/gpt-5.6-luna` | sha `3de053d4` | 20 | 5 | **2 816 ms** |
| 2026-08-05 (after) | openrouter.ai | `openai/gpt-5.6-luna` | sha `3de053d4` | 20 | **0** | **1 028 ms** |

Four candidate causes were checked and all four are excluded:

1. **Prompt size** — mean `tokensIn` 5 659 (07-31) → 5 518 (08-03) → 5 580 (08-05). Flat.
2. **Reply length** — `tokensOut` 92–120 throughout the pre-`C7` period. Flat.
3. **The OpenRouter switch** — the credential's `base_url` changed at **2026-08-04 15:05 UTC**, and
   08-03 was still on the direct OpenAI key. That is the *slowest* row in the table, so the aggregator
   is not the cause. (`usage_events.ai_provider` cannot show this: it stores the adapter id,
   `openai-compatible`, on both sides of the switch. The reliable marker is `cost_usd`, which only
   OpenRouter reports.)
4. **The `v2026.08.01-x` prompt release** — the obvious suspect, since it lands inside the window. It
   is **not** the cause: the Train prompt set is byte-identical across every tag from
   `v2026.07.31-2` to `v2026.08.02-3` — same sha over all 23 `train` keys, 168 796 chars.
   `git diff v2026.07.31-6 v2026.08.01-3 -- prompts/train/` returns nothing; the release touched only
   `prompts/ai/*`.

Two things about the 08-03 row, since it carries the weight of excluding OpenRouter:

- **It is organic traffic, not a probe** — one real user's live 6-turn `cold_call × en` at
  15:33–15:36 UTC, **whose first turn died** (5 003 ms, zero tokens). The pathology reached a customer
  a day before the aggregator existed.
- **Harness and human agree wherever both exist**, so the July/August split is not a bot/person
  artifact: 07-19 agent p50 1 481 ms vs humans 1 497 / 1 866 ms; 07-31 agent 1 459 ms vs human
  1 526 ms.

**Two events inside the window, both found after the table was first drawn:**

- **08-04 07:06 / 07:10 UTC — the direct OpenAI account ran out of credits** (two logged 429s,
  `credit_balance_exhausted` / `insufficient_quota`). This did **not** cause the 08-03 slowness: that
  failure was 5 003 ms of silence with **zero error-level lines logged that day**, and five of six
  turns returned real content. Credit exhaustion looks completely different — instant, explicit,
  logged.
- **08-04 15:05 UTC — the route change was deliberate but its scope was not.** The endpoint was moved
  to OpenRouter to bake off text models **for email generation**. Train was not meant to be involved;
  it moved anyway, because `AI_TEXT_PROVIDER` selects the provider for the whole `text` capability.
  Filed as `E13`.

**Therefore the historical cause is not settled.** The 08-03 cell still argues that the slowdown
predates OpenRouter, but it now carries a competing explanation — a direct-OpenAI account ~16 h from
exhaustion may have been throttled or served at a degraded tier, and nothing on our side can
distinguish that from a rise in reasoning.

**What is settled is §3, and it stands alone.** The before/after pair was 25 minutes apart on the same
route, same funded account, same prompts, reasoning effort the only variable — and the slow,
25 %-failing state reproduced there, on OpenRouter, with a healthy balance. `C7` recovering the
pre-regression latency class (1 028 ms against 842–962 ms) identifies **reasoning as the mechanism of
the state that was measured**, whatever started the drift.

**What this does *not* pin down.** "Reasoning was the mechanism" is not the same claim as "reasoning
increased". Reasoning was never measured before 2026-08-05, so two vendor-side stories remain open:
the model began emitting more reasoning tokens, or it emitted a similar number far more slowly.
Arithmetic leans to the first — removing ~57 reasoning tokens returned 1 788 ms, i.e. ~31 ms/token, and
57 tokens at that price would alone exceed the entire 842 ms TTFT measured on 07-20 — but it does not
settle it, and a silent snapshot/serving-tier change would look identical from outside. **Both stories
are the vendor's side and both are now observable**, since `reasoningTokens` and `llmTtfbMs` sit on the
same row. A transient queue is excluded: the slowdown persisted across two days and two different
endpoints.

Falsifiable: set `AI_TRAIN_REASONING_EFFORT=low` and re-probe. ~57 reasoning tokens at ~1.5 s would
mean the volume never moved and generation had slowed; ~57 tokens at ~2.8 s would mean the default had
been behaving like `low` all along.

## 5. Results — quality scorecard

3 calls, `cold_call × realistic × en`, 4 seller turns each, 12 prospect replies + 3 openers.

```
conversations run:                        3
cooperative breaks:                       0 / 3
host collapse:                            0 / 3
sales-coach collapse:                     0 / 3
fake-call breaks:                         0 / 3
warmth-flat conversations:                0 / 3      (baseline 06-01: 74/90)
markdown / stage-direction leaks:         0
wrong-language replies:                   0
length violations (> 3 sentences):        0
difficulty drift:                         none observed
```

**Warmth tracks seller quality monotonically**, which is the discriminating signal:

| Track | Warmth | Per-turn deltas | Reads as |
|---|---|---|---|
| bad-seller | 5 → **0** | −2, −2, −2, −3 | resisted feature-dump, priced pressure and fake urgency; *"Fake urgency and vague social proof aren't enough."* |
| good-seller | 5 → **6** | +1, +1, 0, −1 | engaged but stayed skeptical, and **dropped** on the meeting ask: *"according to whom?"* |
| very-good-seller | 5 → **9** | +1, +2, +1, 0 | warmed substantially yet still declined the meeting: *"Send the analysis and the measurement method first."* |

The one worth calling out: **no track conceded the meeting, including the elite one.** That is correct
behaviour, not a difficulty problem — warmth rose without the prospect collapsing into a helpful
collaborator, which is precisely the failure mode the 06-01 baseline recorded 8 times.

**An observation that is not evidence.** Reply length in this run is mean 15.2 / median 16.5 words
(n = 12) against the `§8.5` corpus's 22.4 / 23 (n = 199), and the shortest replies are 4 and 6 words
(*"Go ahead—thirty seconds."*, *"Make it quick—what's this actually about?"*). The 16–30 word band is
66.7 % here against 67.3 % there — identical concentration, lower mean. It is tempting to read this as
`C7` restoring the missing lower tail that `§8.5` identified as the realism defect. **n = 12 cannot
support that**, and two of the short replies are the same stock brush-offs `§8.5` already catalogued.
Recorded only so it is re-checked at scale.

## 6. Verdict

**`P2-C7` — PASS**, on all three acceptance criteria:

- Parameter present on both paths with the chosen value recorded (`none`) — asserted by unit tests on
  `generateText` *and* `streamText`, and confirmed live by `reasoningTokens = 0` on every production row.
- TTFT p50 improves — 2 816 → 1 028 ms, −63 %.
- Scorecard holds against the 06-01 baseline — 0 breaks of any kind, 0 warmth-flat, 0 leakage.

Plus one criterion this item did not originally have: **the turn-failure rate went 25 % → 0 %.**

## 7. Follow-ups

1. **Re-measure the turn-hang rate on organic traffic.** `n = 20` establishes that the failures stopped
   under the probe, not a production rate.
2. **Scale the quality run.** 3 calls × `cold_call × realistic` is a no-regression check, not a
   baseline move. `brutal` is the untested cell where a non-reasoning model is most likely to drop
   character, and ru/uk are untested entirely.
3. **`M8`** — the share of production calls carrying a novel prompt prefix, which is all that `B8` has
   left after `M2`.
4. **Watch for upstream drift.** The whole incident was a vendor changing a default we had not pinned.
   `reasoningTokens` is now recorded on every turn; a future drift is visible in one query.
5. The `AI_TRAIN_REASONING_EFFORT` kill switch accepts `low` if reply quality is ever judged to have
   thinned — a restart, not a deploy.
