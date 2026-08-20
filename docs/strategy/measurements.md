# Measurements — the recorded numbers

> Part of the [Service Quality Strategy](README.md). This file holds **every figure the strategy
> relies on**, with its sample size, date and source. Nothing here is an estimate unless it says so.

**Rules for this file.**

1. Every figure carries **`n` and a date**. A number without them is not evidence.
2. A latency claim compares against a figure **in this file**, never against memory or a vendor page.
3. Small `n` is stated, not hidden. Most production probes are `n = 1` per cell — they are reference
   points, not locked baselines, and are labelled as such.
4. Re-measure whenever the Cartesia region, the gateway host region, the TTS model, the chat model or
   the prompt release changes. The decisions in [roadmap.md](roadmap.md#decisions-already-made) depend
   on these staying valid.
5. **Run artifacts are impermanent.** `.agents/skills/train-eval/runs/` is gitignored
   (`.gitignore:44`). Every number needed for a future comparison is inlined here on purpose — do not
   rely on a run directory still existing.

---

## 1. Locked baselines (2026-07-19)

Server-side, 7 days of production traffic, via `select * from latency_stats(7);`. These are the
**"before" column** for every latency claim. Locked on the post-Phase-1/2 stack — the original
`tts-1`/`whisper-1`/`gpt-4o-mini` "before" was never captured and no longer exists.

| Metric | p50 | p95 | n |
|---|---|---|---|
| `sttMs` (`gpt-4o-mini-transcribe`, fallback path) | 808 ms | 3292 ms | 174 |
| `llmTtfbMs` (`gpt-5.6-luna`, stream path) | 1380 ms | 2428 ms | 102 |
| `llmTotalMs` (`gpt-5.6-luna`) | 1505 ms | 2649 ms | 494 |
| `ttsTtfbMs` (`gpt-4o-mini-tts` + A4 cache, 11.9 % hits) | 871 ms | 1616 ms | 807 |

> **On the `sttMs` row.** "Fallback path" is load-bearing, not a caveat: these 174 samples are only
> the turns where Web Speech produced nothing. Turns it served are absent from the table entirely, so
> this is **not** a per-turn average. After `C6` it becomes the only path — which is what finally makes
> it the legitimate "before" for a Deepgram comparison. Until then, the honest comparison for a Chrome
> user is Deepgram against ≈ 0, not against 808 ms.
>
> **Since 2026-08-06 the ambiguity is at least recorded.** `C6a` writes
> `usage_events.metadata.sttSource` (`batch` | `deepgram-stream`) on both paths, so a future row of
> this table can say which source it describes instead of inferring it. It does **not** retroactively
> label these 174 samples, and it still cannot see a Web Speech turn — that turn makes no request at
> all. Only `C6b`, which removes Web Speech, closes that gap.

Non-voice reference points from the same query: email generation `aiMs` p50 5.0 s / p95 13.5 s
(n = 133); research `aiMs` p50 24.3 s (n = 2, web-search Responses call); coach `call_completed`
`aiMs` p50 2.4 s / p95 8.4 s (n = 11).

Recorded by Artem (SQL) + agent. Source: `latency_stats(7)` on prod.

---

## 2. TTS

### 2.1 TTFB by route and persona cell — production, 2026-07-31

The Phase D evidence. Measured **from a real browser** (probes run in-page via `agent-browser`), so
every figure includes the browser→gateway leg. EU gateway (Hetzner hel1) → Cartesia US. Identical
text per cell with a unique per-(cell, route) suffix so no cache hit can flatter a number; requests
back-to-back at 400 ms pacing, so the WebSocket is warm after the first cell. **n = 1 per cell.**

| Cell | REST `/ai/tts` | Streaming `/ai/tts/stream` | Streaming content-type |
|---|---|---|---|
| en male | 211 ms | 583 ms ← cold socket | `audio/pcm` |
| en female | 147 ms | 136 ms | `audio/pcm` |
| de male | 142 ms | 206 ms | `audio/pcm` |
| de female | 151 ms | 124 ms | `audio/pcm` |
| ru male | 185 ms | 193 ms | `audio/pcm` |
| uk male | 159 ms | 136 ms | `audio/pcm` |
| **HD median, all cells** | **155 ms** | **164.5 ms** | — |
| **HD median, warm only** (en male dropped, n = 5) | **151 ms** | **136 ms** | — |
| ru female (`noHdVoice`) | 1008 ms | 752 ms | `audio/mpeg` |
| uk female (`noHdVoice`) | 695 ms | 919 ms | `audio/mpeg` |

**Quote the warm-only row for any route-vs-route comparison, and the all-cells row for "what does a
call actually pay".** Mixing them produced a wrong conclusion once already: an early reading of this
table compared an all-cells streaming median (which contains the 583 ms cold socket, itself a fixable
defect — `C5`) against a warm REST median and concluded streaming was slower. At `n = 1` per cell all
of these differences are inside noise. **The honest reading is that the two routes are
indistinguishable**, and the [Phase D NO-GO](roadmap.md#decisions-already-made) rests on the absolute
figure, not on a route comparison.

Source: [2026-07-31 report](test-reports/2026-07-31-phase1.5-stress-test-report.md), harness
`tts-matrix.js`.

### 2.2 Prior TTS baselines, for context

| When | What | Client-observed | Server-side | n |
|---|---|---|---|---|
| 2026-07-16 | OpenAI `gpt-4o-mini-tts`, prod | p50 1246 / p95 1948 ms | p50 1006 / p95 1628 ms | 74 client, 81 server |
| 2026-07-27 | Cartesia REST(MP3), staging, EN | **p50 313 / p95 527 ms warm** (n = 23 of 24 — the first call paid a 1194 ms cold start) | p50 95 / p95 399 ms | 24 client, 25 server |
| 2026-07-31 | Cartesia HD, prod, all cells | p50 155 ms (REST) | — | 6 |

The 07-16 figures are the baseline the whole TTS workstream was re-planned around: TTFB was a
**provider generation floor**, independent of text length and request shape, with only ~240 ms
attributable to network and browser. Sources:
[07-16 report](test-reports/2026-07-16-phase1.5-stress-test-report.md),
[07-27 report](test-reports/2026-07-27-phase3-latency-benchmark-report.md).

### 2.3 TTS cache (A4)

| Measurement | Value | When |
|---|---|---|
| Production hit rate | **11.9 %** (96 / 807 over 7 d) | 2026-07-19 |
| Miss → hit latency, local, byte-identical output | 821 ms → **7–12 ms** | 2026-07-18 |

LRU 50 MB / TTL 6 h (`AI_TTS_CACHE_*`); key includes text, voice, instructions, model, provider and
format. A toned request is a distinct key.

---

## 3. Speech-to-text

### 3.1 Cost model — measured 2026-08-01 (M1)

Staging, `stt-sweep.js`, Cartesia-generated clips replayed into `/ai/transcribe`, **n = 5 per
length**. Nominal lengths were a word-count estimate; real audio duration is derived from bytes at the
configured 128 kbps and cross-checked against the gateway's own `durationSeconds` metadata.

| Real audio | MB | Client p50 | Server p50 (`sttMs`) | Upload leg |
|---|---|---|---|---|
| 3.4 s | 0.05 | 994 ms | 763 ms | 231 ms |
| 12.0 s | 0.19 | 1065 ms | 754 ms | 311 ms |
| 21.9 s | 0.35 | 1262 ms | 943 ms | 319 ms |
| 32.9 s | 0.53 | 1785 ms | 1249 ms | 536 ms |

Least-squares fits over the medians:

| Leg | Fixed | Per second of audio |
|---|---|---|
| **Client-observed (what the rep waits)** | **810 ms** | **26.6 ms** |
| Server-side, provider only | 628 ms | 17.1 ms |
| Upload, browser → gateway | 182 ms | 9.5 ms |

**The fixed cost is the larger term at real utterance lengths.** Nine times the audio only doubles
the wait (≈ 940 ms at 5 s vs ≈ 2010 ms at 45 s). The operator's report that long phrases take much
longer is confirmed in direction but not in magnitude — sizing `C6` as "long phrases are slow" would
chase the smaller half, and 628 ms of the 810 ms intercept is provider-side, not upload.

**Whose turns this describes.** The sweep replays clips straight into `/ai/transcribe`, so it measures
the **fallback** path — the one a Chrome user with working Web Speech never takes (§4.2). Two
consequences for `C6`'s business case: the per-turn saving is large for Safari/Firefox/failure turns
and near-zero for Chrome turns, and the *cost* moves the other way, since Web Speech is free and
Deepgram is metered. `M7` sizes both, and it cannot be sized from this table alone — the missing number
is what share of production turns Web Speech actually serves.

### 3.2 Streaming — first production reading (2026-08-10, n = 3)

`C6a` went live on prod 2026-08-10. The first real call, `en`, three rep turns, all served by the
uplink (`sttSource = 'deepgram-stream'`, no `batch` twin on any of them):

| Utterance | `speechFinalLagMs` |
|---|---|
| 22 s | **80 ms** |
| 15 s | **163 ms** |
| 18 s | **223 ms** |

**What this is, and what it is not.** `speechFinalLagMs` is end of speech → transcript, corrected
against Deepgram's own audio timeline, so a rep pausing mid-sentence is not counted as latency. It is
the term that replaces the **1200 ms** client silence detector — and it is not comparable to §3.1's
810 ms + 26.6 ms/s, which describes the batch path start to finish. What §3.1 predicts for these
three utterances is 1 209 / 1 209 / 1 289 ms of dead time after the rep stops; the measured figures
are one order of magnitude below that, and **flat against utterance length**, which is the point:
transcription now overlaps speech instead of following it.

**n = 3 is an observation, not the acceptance figure.** `P2-C6` needs n ≥ 5 per length bucket at
≈ 5/15/30/45 s, and nothing here has been measured outside `en`. Note also that the saving is only
felt once `C6b` removes the 1200 ms detector — as of this reading the detector still ends every turn,
so the chain in §4.2 is unchanged in practice.

Read `speechFinalLagMs` only; the sibling `firstFinalMs` clustered at 5122/5225/5165 ms across
18/22/15 s turns, which is a provider-side segment cap, not a property of the speech.

### 3.3 Streaming — the `P2-C6` acceptance figure (2026-08-18, n = 54, production)

Every length bucket has cleared `n ≥ 5`, so this is the reading `P2-C6` was waiting for. Production
only — staging carries deliberately broken turns from the socket-kill test and is reported separately
below.

| Utterance bucket | n | p50 | p90 | max |
|---|---|---|---|---|
| ≈ 5 s (1–8 s) | 16 | **265 ms** | 612 ms | 629 ms |
| ≈ 15 s (9–20 s) | 16 | **114 ms** | 7 257 ms | 7 505 ms |
| ≈ 30 s (21–38 s) | 16 | **113 ms** | 229 ms | 277 ms |
| ≈ 45 s+ (39 s+) | 6 | **117 ms** | 273 ms | 422 ms |

**Both halves of the criterion are met.** p50 is inside the ≤ 400 ms target in every bucket, and it
does not rise with utterance length — it *falls*, from 265 ms on the shortest turns to ~115 ms
everywhere above 9 s, because a longer utterance gives the recogniser more context before the rep
stops. The per-second term §3.1 measured for the batch path (26.6 ms/s) is gone rather than reduced:
at 45 s it predicted 2.0 s of dead time, and the measured figure is 117 ms. The single longest turn
in the set, 135 s of continuous speech, settled in **68 ms**.

**The p90 in the 15 s bucket is three turns, not a distribution.** 5 732 / 7 257 / 7 505 ms, all `uk`,
all within five minutes of each other on production on 2026-08-18. Their `firstFinalMs` is normal
(4.8–5.1 s, the usual segment cap), so the provider was answering — the transcript simply arrived
seconds after the audio ended, which is the signature of a stalled uplink. Production was still
running the pre-2026-08-18 build with no liveness check of any kind; `useSttStream` now fails a socket
whose send buffer stops draining, so this turn would fall back to `/ai/transcribe` rather than
arriving late. Recorded here rather than trimmed: the median is the acceptance figure, and these three
are a known defect with a shipped fix, not tail latency to be designed around.

Languages in the pooled set (production + staging, 97 turns): ru 36, en 34, uk 23, de 10 — so the
figure is no longer `en`-only. **Transcript *accuracy* in the four languages is still unmeasured** and
is not readable from `usage_events`; it remains `P2-C6a`'s to close.

Staging, same window, n = 43 with the socket-kill turns excluded: p50 246 / 0 / 69 / 0 ms across the
same buckets, `n < 5` in the 45 s+ bucket. Consistent with production, and not used as the acceptance
figure.

As in §3.2, read `speechFinalLagMs` only — `firstFinalMs` still clusters at ~4.6–5.0 s across every
utterance length, which is the provider's segment cap and says nothing about the speech.

### 3.4 Interim cadence — why the live text reads as jerky (2026-08-18, staging, n = 4)

§3.3 measures when the *turn* settles. It says nothing about the text the rep watches while speaking,
which was reported as arriving late and in chunks. `interimCount` / `interimFirstMs` /
`interimMaxGapMs` were added to answer that, and did on the first call:

| interims | first audio → first interim | longest gap between interims | first-word lead-in |
|---|---|---|---|
| 17 | 1 542 ms | 1 376 ms | 560 ms |
| 13 | 1 701 ms | 1 578 ms | 720 ms |
| 51 | 2 632 ms | 2 970 ms | 1 410 ms |
| 44 | 1 717 ms | 2 155 ms | 560 ms |

**The stream is bursty, not starved, and the pacing is the provider's.** 44–51 interims in a turn is a
generous frame budget; a longest gap of 2.2–3.0 s in those same turns means they arrive in clumps with
long stalls between. No client-side work creates a frame that never arrived, so smoothing the render
was ruled out on these numbers rather than attempted.

Read `interimFirstMs` net of the lead-in: 1.5–2.6 s from the *start of the recording*, minus 0.6–1.4 s
of audio before the first word (`firstWordAudioMs`, §3.3's companion), leaves roughly 0.3–1.2 s from
first word to first drawn text. Late, but a third of what the raw figure suggests — most of "appears
late" is the pre-roll the capture now holds deliberately.

What shipped on these numbers is a **display** change, not a latency one: the panel draws settled
segments solid and the in-flight tail faint, so the provider's ~5 s rewrite of a segment reads as the
tail setting rather than as the line mutating. The stalls remain; they are Deepgram's.

---

## 4. The perceived-latency chain

### 4.1 From the chat request — production, 2026-07-31

Measured on the real routes (`/ai/chat/stream`, then the TTS route). **n = 1 per row.**

| Run | First token (text visible) | First sentence complete | TTS TTFB | First audio | **Text lead** |
|---|---|---|---|---|---|
| stream, healthy engine | 1612 ms | 1613 ms | 418 ms | 2031 ms | **419 ms** |
| stream, healthy engine | 2202 ms | 2204 ms | 645 ms | 2849 ms | **647 ms** |

All rows opened with a 4-token first sentence, so the text-lead figures are a **best case**; the gap
grows with first-sentence length, and mid-call first sentences in the same run's transcripts ran
47–94 characters.

> **Two rows from this run are deliberately excluded.** They were measured while the production
> credential still carried a trailing space (`E8`), so their TTS leg is the OpenAI fallback and the
> streaming row is the `E6` 500. For the record they read: REST/broken-key first token 1712 ms → first
> audio 3192 ms (text lead 1480 ms); stream/broken-key first token 1919 ms → HTTP 500. **Never
> compare against them** — they measure an outage, not a pipeline.

**Chat time-to-first-token is 1612–2202 ms — roughly an order of magnitude above TTS TTFB.** It is
the single largest term and it is not an audio problem.

### 4.2 The full chain, including STT

`§4.1` starts at the chat request. A real turn pays STT first. Combining it with the M1 fit above,
from the moment the rep stops speaking to the moment the prospect is audible:

| Term | 5 s utterance | 45 s utterance |
|---|---|---|
| **Endpointing — silence wait before submit (auto mode)** | **1200 ms** | **1200 ms** |
| STT (client-observed, §3.1) | ~940 ms | ~2010 ms |
| Chat time-to-first-token (§4.1) | 1612 ms | 2202 ms |
| First sentence complete + TTS TTFB (§2.1, §4.1) | ~150 ms | ~650 ms |
| **Total dead air** | **≈ 3.9 s** | **≈ 6.1 s** |

> **Corrected 2026-08-04 — a term was missing entirely.** This table previously totalled ≈ 2.7 s /
> ≈ 4.9 s. In `auto` mode (the default, `TrainPage.tsx:128`) the recorder stops only after **1200 ms of
> continuous silence** (`recording/useSilenceDetector.ts`, RMS 0.015, polled every 100 ms), and
> transcription starts after that. The table is framed "from the moment the rep stops speaking" but
> took STT from the moment of *submit* — so this term fell between the two definitions and appeared in
> no figure. It is the second-largest term at 5 s.

**Which path this describes.** The STT row is the **fallback** path. Web Speech is the primary
transcript source (`useAudioRecorder.ts:110-120`; `preTranscript` wins in `submitStreamingTurn`), so a
Chrome turn where it answers pays ≈ 0 for STT and never calls `/ai/transcribe`. Nothing records which
source served a turn, so the *aggregate* STT cost is unmeasurable today — `C6` collapses this to one
measured path, which is a large part of its value independent of latency.

Chat TTFT is still the largest term. **Endpointing plus STT is 30–55 % of the chain and 100 % dead
time** — nothing overlaps either today, and for a Chrome user the endpointing is most of it.

### 4.3 Perceived first sound (filler on)

| Measurement | Value | n | When |
|---|---|---|---|
| Turn-submit → first audible sound, local instrumented turn | **≈ 17 ms** (filler) | 1 | 2026-07-18 |
| Same, before the filler existed | ≈ 3.8 s | — | 2026-07-16 |

Production confirmation of the 17 ms figure has not been taken.

> **Read the 17 ms with its clock in mind.** It is measured from **turn-submit**, and in auto mode
> turn-submit happens **1200 ms after the rep stops talking** (§4.2). The rep's *felt* time to first
> sound is therefore ≈ 1.2 s, not 17 ms. The figure is correct for what it measures — how fast the
> filler starts once the turn begins — but it is the most easily misread number in this folder, and
> `C1e` exists so the honest version can be measured on the real client.

### 4.4 The `C7` "before" baseline — and a live TTFT regression, 2026-08-05

Taken as `C7`'s required "before", on production, `pipeline-probe.js` in **mid-call** mode,
`cold_call × realistic × en`, **n = 20 attempts**, ~19:38–20:05 UTC. Server-side figures from
`usage_events`, so failed turns are included — a probe-side average would have hidden them.

| Quantity | Value |
|---|---|
| **Turns that produced no reply at all** | **5 / 20 — 25 %** |
| `llmTtfbMs` p50, surviving turns | **2 816 ms** |
| `llmTtfbMs` p95 | 4 312 ms |
| range | 1 811 – 4 806 ms |
| `reasoningTokens` p50 | 57 — **66.2 % of `tokensOut`** |

**The 25 % is not probe flake, it is the product failing.** `AI_CHAT_TTFB_BUDGET_MS` is 5 000 ms and a
timeout is **deliberately not retried** (`chat-resilience.ts` — "retrying a slow provider doubles the
wait"), so a turn whose first token misses the budget is a dead turn the rep sees. The failed rows
carry `turnFailed: true`, `llmTotalMs` 5 001–5 003, zero tokens.

**This is a regression, and it is bracketed.** Same query over 21 days of `call_turn`:

| Day | Endpoint | Model id | Prompts | n | Failed | `llmTtfbMs` p50 |
|---|---|---|---|---|---|---|
| 2026-07-16 | api.openai.com | `gpt-5.6-luna` | — | 45 | 0 | **962 ms** |
| 2026-07-19 | api.openai.com | `gpt-5.6-luna` | — | 359 | 63 | 1 497 ms — the legacy-key 401 window (§8.2) |
| 2026-07-20 | api.openai.com | `gpt-5.6-luna` | — | 589 | 0 | **842 ms** |
| 2026-07-31 | api.openai.com | `gpt-5.6-luna` | `v2026.07.31-*` | 27 | 0 | **1 523 ms** |
| *2026-08-01 18:15 UTC* | — | — | **`v2026.08.01-3` released** | — | — | — |
| 2026-08-03 | api.openai.com | `gpt-5.6-luna` | `v2026.08.01-3` | 7 | 1 | **3 912 ms** |
| *2026-08-04 15:05 UTC* | **→ openrouter.ai** | — | — | — | — | — |
| 2026-08-05 | openrouter.ai | `openai/gpt-5.6-luna` | `v2026.08.01-3` | 63 | 5 | **3 018 ms** |

**What the table rules out.** Prompt *size* did not grow — mean `tokensIn` is 5 659 (07-31) → 5 518
(08-03) → 5 580 (08-05); reply length is flat at 92–120 `tokensOut`. And **the switch to OpenRouter is
not the cause**: 08-03 was still on the direct OpenAI key and is the *slowest* reading in the table.
Moving Train back to a direct endpoint would therefore not recover the ~2 s — we were already there.

**The prompt release is excluded too — checked, not assumed.** The window brackets the
`v2026.08.01-x` release, which made it the obvious suspect. It is not the cause: the **Train prompt set
is byte-identical across every tag from `v2026.07.31-2` to `v2026.08.02-3`** — same sha over all 23
`train` keys, 168 796 chars, verified against `generated/prompts.json` at each tag. That release
touched only `prompts/ai/*` (generate, research, sequences) and the build tooling. `git diff
v2026.07.31-6 v2026.08.01-3 -- prompts/train/` returns nothing.

**What the endpoint column does not say, and it matters.** Two events sit inside this window, neither
of which was known when the table was first drawn:

- **2026-08-04 07:06 and 07:10 UTC — the direct OpenAI account ran out of credits.** Two logged 429s,
  `code: credit_balance_exhausted`, `type: insufficient_quota`. That signature is nothing like the
  08-03 failure: it is instant, explicit and logged, whereas 08-03 was 5 003 ms of silence with **no
  provider error logged at all** (the gateway recorded zero error-level lines that day) and five of six
  turns returning real content. **Credits did not cause the 08-03 slowness.**
- **2026-08-04 15:05 UTC — the route change was deliberate, and its scope was not.** The `base_url` was
  moved to OpenRouter **in order to bake off text models for email generation**. Train was not meant to
  be involved. But `AI_TEXT_PROVIDER` selects the provider for the whole `text` *capability*, and Train
  chat is a text call — so the live call simulator changed vendor, endpoint and billing account in the
  same edit, silently. Filed as [`E13`](roadmap.md#e13--train-has-no-provider-of-its-own-so-a-generate-experiment-silently-re-engines-live-calls).

**So the historical cause is not settled, and this table should not be read as settling it.** The 08-03
cell was the evidence for "the slowdown predates OpenRouter, therefore the aggregator is not the
cause" — and it still is, but it now carries a competing explanation: a direct-OpenAI account roughly
sixteen hours from exhaustion may have been throttled or served at a degraded tier. Nothing on our side
can distinguish that from a rise in reasoning; "no credits" surfaces as a 429, "nearly no credits"
surfaces as nothing.

**What *is* settled is [§4.5](#45-c7-after--reasoning-pinned-to-none-2026-08-05), and it does not
depend on any of the above.** The before/after pair was taken 25 minutes apart, on the same route, the
same funded account and the same prompts, with reasoning effort as the only variable — and the slow,
25 %-failing state reproduced there, on OpenRouter, with a healthy balance. Whatever started the drift
in early August, the state that was measured and fixed was not a credits artifact.

**The lesson that outlives the incident.** With `reasoning_effort` unset, the effort level is the
vendor's default, and the vendor may move it whenever they like. Time-to-first-token was at a
supplier's discretion, with no telemetry to notice and no lever to respond. `C7` pins the lever and
`M2` supplies the telemetry.

**The 08-03 cell is organic traffic, which makes it stronger evidence than a probe.** Those 7 rows are
one real user's live 6-turn `cold_call × en` at 15:33–15:36 UTC — **whose first turn died** (5 003 ms,
zero tokens) before the rest read 3 534–4 795 ms. A real person hit this a day before OpenRouter
entered the picture.

**And harness-vs-human is not a confound**, which is the obvious objection to a table mixing the two.
On every day carrying both, they agree: 07-19 agent p50 1 481 ms against humans 1 497 and 1 866 ms
(n = 8, 5); 07-31 agent 1 459 ms against a human 1 526 ms (n = 11). The July/August split is not a
bot/person split.

**Caveats.** `n = 7` on 08-03 is thin, and it is one call by one user rather than a sample. The 20
baseline attempts were fired back-to-back with identical mid-call history, so every request after the
first ran on a fully cached prefix — a *best case* for prefill, which makes the measured TTFT if
anything flattering. The same protocol was used for the "after" (§4.5); a differently-paced comparison
would have been void.

### 4.5 `C7` after — reasoning pinned to `none`, 2026-08-05

Same probe, same script, same scenario, **n = 20**, taken ~20:42–21:0x UTC, immediately after the
deploy that shipped `AI_TRAIN_REASONING_EFFORT=none` (gateway restarted 20:40:32 UTC, prompts
unchanged at `v2026.08.01-3`, so reasoning effort is the only variable).

| Quantity | Before (§4.4) | After | Change |
|---|---|---|---|
| **Turns producing no reply** | **5 / 20 — 25 %** | **0 / 20** | **eliminated** |
| `llmTtfbMs` p50 | 2 816 ms | **1 028 ms** | **−63 %, 2.7× faster** |
| `llmTtfbMs` p95 | 4 312 ms | 3 079 ms | −29 % |
| range | 1 811 – 4 806 ms | 589 – 3 112 ms | — |
| `reasoningTokens` | p50 57, max 176 | **0 on every row** | parameter confirmed live |
| mean `tokensOut` | ~100 | **25** | −75 % |
| cost per turn | $0.000186 | **$0.000103** | −45 % |

**p50 1 028 ms is back in the pre-regression class** — 842–962 ms on 07-16 and 07-20 (n = 45 and 589).
`C7` did not merely improve the number, it **recovered what was lost between 07-31 and 08-03**, which
retroactively identifies hidden reasoning as the mechanism of that regression.

**Read the warm-up honestly.** The run has a clear ramp: attempts 1–5 read 3 112 / 2 083 / 2 608 /
3 077 / 1 504 ms, attempts 6–20 have a p50 of **899 ms**. Attempt 1 also ran on a cold prefix
(`cachedTokensIn = 0`) because the gateway had just restarted; every later attempt shows 5 565. So two
figures are true and both are quoted: **1 028 ms over all 20** (the protocol figure, and the one
comparable to the 2 816 ms baseline, which contained the same cold start) and **899 ms in steady
state**. The p95 of 3 079 ms is carried almost entirely by that ramp.

**`tokensOut` fell 75 % while visible reply length did not.** Before, a turn spent ~100 completion
tokens of which 57 (p50) were reasoning; after, ~25 with none. The rep sees the same amount of text —
which is the first, weak evidence that quality survived. It is **not** the scorecard, and the harness
run against the 06-01 baseline is still owed (`P2-C7`).

## 5. Filler coverage

| Quantity | Value | Source |
|---|---|---|
| Filler clip duration (en male, 9 clips) | 0.696 – 1.104 s (median 0.768 s) | `ffprobe` on `gateway/assets/fillers/cartesia/en/male/*.mp3` |
| Hard cap on filler playback | 1200 ms — **never binds**, the longest clip is 1.104 s | `FILLER_MAX_MS`, `frontend/src/features/train/useTtsQueue.ts:23` |
| **Silence *before* the filler starts (auto mode)** | **1200 ms** | §4.2 — the filler cannot mask this |
| Gap it must mask (chain from submit, §4.2 minus endpointing) | 2.7 – 4.9 s | derived |
| **Uncovered silence after the filler ends** | **≈ 1.6 – 4.2 s** | derived |

> **The 1200 ms is deliberately *not* folded into "gap it must mask".** The filler is seeded inside
> `runStream` (`useStreamingTurn.ts:97`), which runs only after the silence detector has fired and the
> blob has been handed over — so the endpointing wait is **pre-filler** silence. Adding it to the
> masked gap would relabel front-loaded dead air as post-filler dead air and hand `C1c` a target it
> physically cannot hit. `C1c` owns the 1.6–4.2 s; `C6` owns the 1200 ms.

The filler is seeded in `runStream` **before** transcription
(`frontend/src/features/train/useStreamingTurn.ts:97`), so it is already meant to cover the whole
chain — STT, LLM TTFB and TTS TTFB — not just the part after the chat request. It covers roughly
**a fifth to a third** of it.

> Two corrections are baked into the table above, both worth knowing before proposing a fix. An
> earlier reading derived the gap from the 1200 ms cap rather than from real clip durations, which
> understated it by 35–50 %; and an earlier version measured from the chat request, which excluded
> STT entirely. **Any fix phrased as "stop `FILLER_MAX_MS` truncating the clip" is a non-fix — it
> truncates nothing.**

---

## 6. Asset loudness

`ffmpeg -filter:a volumedetect`, en male, 2026-07-31:

| Pack | mean_volume | max_volume |
|---|---|---|
| `fillers/cartesia/en/male/neutral-1.mp3` | −18.0 dB | −3.6 dB |
| `fillers/openai/en/male/neutral-1.mp3` | −25.9 dB | −13.1 dB |
| `openers/cartesia/en/male.mp3` | −18.5 dB | −2.0 dB |
| `openers/openai/en/male.mp3` | −23.6 dB | −6.0 dB |

Cartesia masters ≈ **8 dB hotter** than OpenAI across the full Cartesia filler set (mean −16.6 to
−19.7 dB, peaks −2.6 to −4.2 dB, n = 9). Current Cartesia peaks already sit at −2.0 to −4.2 dB, so
raising the OpenAI pack is safer than lowering Cartesia. There is **no gain stage anywhere in the
Train frontend**: `pcmAudio.ts:117` connects each source straight to `ctx.destination`, and clip
slots play on a bare `<audio>` element at default volume.

---

## 7. Prompt shape (the `B8` pre-check)

Measured 2026-07-31 against the deployed bundle (`gateway/src/prompts/baseline.json`, byte-identical
to `sdr_rp_prompts/generated/prompts.json`), prompts **`v2026.07.31-6`**.

### 7.1 The template — as authored

| Quantity | Value |
|---|---|
| `chat_system` template | 10 252 chars ≈ **2 560 tokens** |
| Placeholder occurrences (7 distinct) | 8 |
| Offsets | 8 `{{name}}` · 18 `{{title}}` · 31 `{{company}}` · 57 `{{callType}}` · 120 `{{language}}` · 210 `{{personalityNote}}` · 9974 `{{difficultyPrompt}}` · 10167 `{{name}}` |
| **Cacheable prefix today** | chars 0–8 → **~2 tokens** |
| Contiguous static span (chars 230 → 9974) | 9 744 chars ≈ **2 436 tokens** |
| `campaignNote` | appended *outside* `interpolate` (`train-prompt-builder.ts:48`) — already a suffix |

### 7.2 The rendered prompt — what the model actually receives

> **Corrected 2026-08-04.** §7 measured the **template**, before substitution, and the figure was
> recorded as done in `B8`'s validation checklist. `{{difficultyPrompt}}` at offset 9974 is replaced by
> a `chat_matrix_*` cell of **6 708–16 148 chars**, so the real prompt is roughly **twice** the
> recorded size. The error mattered: `B8` was scoped as a two-block split that would have left the
> largest block in the variable half.

Rendered by substituting each of the 15 `chat_matrix_*` cells plus a representative
`chat_personality_*` overlay. **n = 15 renders**, prompts **`v2026.07.31-6`**, same 4 chars/token
method as §7.1, 2026-08-04.

| Matrix cell | Matrix chars | Rendered prompt | ≈ tokens |
|---|---|---|---|
| `discovery_realistic` (max) | 16 148 | 26 968 | **6 742** |
| `cold_call_realistic` | 13 211 | 24 031 | 6 008 |
| `demo_realistic` (median) | 8 649 | 19 469 | **4 867** |
| `closing_brutal` (min) | 6 708 | 17 528 | **4 382** |

**Range 4 382 – 6 742 tokens, median 4 867** — against the 2 560 previously recorded, an understatement
of **1.9 ×**. History is not included and is uncapped (`B4`), so a 20-turn call carries roughly 7 300
input tokens by its last turn.

### 7.3 Block inventory — the evidence behind `B8`'s four-block split

| Order | Block | Chars | Distinct values | Changes with |
|---|---|---|---|---|
| 1 | Static rules, output contract, warmth semantics (chars 230–9974) | 9 744 | 1 | nothing |
| 2 | `{{difficultyPrompt}}` matrix cell | 6 708–16 148 | **15** | call type × difficulty |
| 3 | `{{personalityNote}}` overlay | 589–828 | **5** | persona personality |
| 4 | Identity header (chars 0–230), trailing `{{name}}`, `campaignNote` | ~230 + suffix | unbounded | every call |

Blocks 1–3 are identical for any two calls sharing a cell and a personality — **80–95 % of the
prompt**, tiered so that all Train traffic shares block 1, same-cell traffic shares 1+2, and
same-cell-same-personality shares 1+2+3. The 15 and 5 counts are the `PROMPT_KEYS` vocabulary itself
(5 call types × 3 difficulties; 5 personalities), so the split maps 1:1 onto existing keys.

**Re-run 7.2 and 7.3 before building `B8`** — prompts deploy independently of the app, so these
figures are pinned to `promptsVersion`, not to an app SHA.

### 7.4 Two caches, not one — which one `B8` buys

Derived 2026-08-05 from the offsets above; no new provider call. Prefix caching matches the longest
identical **leading** token sequence from position 0, in 128-token increments, and only once the match
reaches 1 024 tokens ([§11.5](#115-prompt-caching-is-not-one-feature)). One differing byte at position
N discards everything after N, static text included. Two independent caches follow from that, and
`B8` moves only one of them.

| | **Cache A** — within one call, turn over turn | **Cache B** — across calls |
|---|---|---|
| Why the prefix matches | messages are appended, so turn N+1 is a strict prefix-extension of turn N, and the interpolated system prompt is byte-identical for every turn of one call | different calls share the static rules text of block 1 |
| Status today | **Confirmed 2026-08-05 (§7.5)** — served automatically, 93–98 % of input from turn 2 on | **Confirmed zero 2026-08-05 (§7.5)** on a prefix the provider has not seen — but ~100 % when the persona and matrix cell repeat, which the default path does |
| Share of a 20-turn call's input | **≈ 94 %** | **≈ 4 %** |
| Moved by `B8` | no | yes |

Shares derived from the 120 140-token, 20-turn call of [§11.4](#114-cost-against-our-own-prompt):
cache A cannot serve turn 1's system prompt (4 867) or each turn's new user message (~120 × 20),
leaving ≈ 112 900 of 120 140. Cache B serves at most one system prompt per call, 4 867 of 120 140.

**So `B8`'s headline — lift the cacheable prefix from ~2 400 tokens to 80–95 % of the prompt — is a
statement about cache B, which is ~4 % of input tokens.** The other ~94 % may already be free.

> **Settled 2026-08-05 by `M2` — [§7.5](#75-m2--cached-and-reasoning-tokens-measured-2026-08-05).**
> The other ~94 % *is* already free, and cache B is zero only for a prefix that has not been seen. The
> derivation above holds; what it could not know is that production's default persona repeats, so a
> large share of calls already get cache B without `B8`.

**Placement rule for volatile content.** Anything that is not constant across all calls belongs after
everything that is:

- **Per-call** values — persona identity, campaign note, and a materialised `SESSION STATE` — leave
  cache A intact wherever they sit, because they do not change during the call. Put them last anyway,
  so cache B survives too. This is what `B8` block 4 already does.
- **Per-turn** values **must not sit in the system message at all.** History follows the system
  message, so a system message that differs each turn diverges the prefix ahead of history and costs
  cache A as well as cache B — ≈ 94 %, not ≈ 4 %. The only safe home is the end of the message array,
  where the warmth note already sits (`B8` root cause, roadmap).

`SESSION STATE` (char 469, ~117 tokens in; 1 077 chars ≈ 269 tokens) is static instruction text today,
so it falls inside block 1. It leaves block 1 the moment the state is generated per call instead of
being chosen by the model — see `B6.2`.

### 7.5 M2 — cached and reasoning tokens, measured 2026-08-05

The instrumentation `M2` asked for shipped the same day (`cachedTokensIn` / `reasoningTokens` on every
`call_turn` row) and this is its first read. **Production**, model `openai/gpt-5.6-luna` reached
through the `openai-compatible` adapter on **OpenRouter**, prompts **`v2026.08.01-3`**,
`promptContractHash 98c857881fd5cb9b`. **n = 40 turns** — 37 on `/ai/chat`, 3 on `/ai/chat/stream`.
Source: `run-call.js` (7-turn `cold_call × realistic × en` call, repeated) + `pipeline-probe.js`
mid-call + one novel-persona control.

**The provider reports both counts, on both routes.** That was not a given — streaming usage arrives
in a separate final payload — and it is the half of `M2` that had to be true before anything else
could be read.

> **Which route this was measured on, and since when.** Train chat has **no provider of its own**: it
> shares the `text` capability with Generate, sequences, campaign chat and the coach, all of which
> resolve `AI_TEXT_PROVIDER`. What *is* Train-specific is the **model** — `AI_TRAIN_MODEL` is pinned at
> the call site, so the runtime model override in the super-admin panel does not move it. Provider
> shared, model separate; it is easy to remember it the other way round.
>
> **The endpoint behind that provider changed on 2026-08-04 at 15:05 UTC** — the `openai-compatible`
> credential's `base_url` went from `https://api.openai.com/v1` to `https://openrouter.ai/api/v1`.
> **`usage_events.ai_provider` cannot show this**: it records the *adapter* id, which is
> `openai-compatible` on both sides of the switch. The reliable marker is `cost_usd`, which only
> OpenRouter reports — it is NULL for every Train row before 2026-08-05 and populated for every row
> after. Read the date, not the adapter column, or you will conclude the route has always been what it
> is today.

| Turn | n | `tokensIn` | `cachedTokensIn` | Cached share | `reasoningTokens` p50 (min–max) | Reasoning share of `tokensOut` |
|---|---|---|---|---|---|---|
| 0 | 6 | 5 485 | 0 … 5 482 | 83.3 % | **0** (0–38) | 11.7 % |
| 1 | 5 | 5 514 | 0 … 5 511 | 80.0 % | 83 (36–127) | **72.1 %** |
| 2 | 8 | 5 558–5 568 | 5 393 … 5 565 | 98.1 % | 74 (58–118) | **70.1 %** |
| 3 | 5 | 5 609–5 629 | 5 393 | 96.0 % | 70 (38–78) | 63.9 % |
| 4 | 5 | 5 655–5 677 | 5 393 | 95.2 % | 61 (57–129) | 62.4 % |
| 5 | 5 | 5 714–5 743 | 5 393 | 94.2 % | 102 (90–134) | **72.4 %** |
| 6 | 5 | 5 776–5 800 | 5 393 | 93.2 % | 139 (127–176) | **74.2 %** |

The `0` in the turn-0 and turn-1 cached columns is one row each — the **first** call of the session,
before any identical prefix existed. It is a natural control, not an anomaly, and it is the same
reading as the deliberate control below.

#### The `C7` half — reasoning is 62–74 % of every substantive completion

**`reasoningTokens` is non-zero on every turn that carries a real reply, so `C7` does not close — it
is confirmed.** Turn 0 is the exception at a p50 of 0, and it is not evidence of anything: its user
message is `[CALL_CONNECTED]`, which elicits a two-word brush-off ("Yeah.").

The magnitude is larger than `C7` assumed. `reasoningTokens` counts *inside* `tokensOut`, so on a
mid-call turn **roughly two thirds to three quarters of the completion the gateway pays for is
reasoning the caller can never hear** — 139 of 180 tokens on turn 6. Nothing downstream can consume
it: it is not text, so it cannot be sentence-split, cannot be sent to TTS, and cannot appear on
screen. It is silence, billed at the output rate.

**This independently explains the shape [§1](#1-locked-baselines-2026-07-19) recorded and could not
account for** — `llmTtfbMs` p50 1 380 ms against `llmTotalMs` p50 1 505 ms, i.e. 92 % of generation
elapsing before the first token, for a reply capped at 300 tokens. That was read as prefill or a
provider floor. It is the model thinking, and `reasoning_effort` has never reached this path.

#### The `B8` half — cache A is live, cache B is exactly zero

Both halves of [§7.4](#74-two-caches-not-one--which-one-b8-buys)'s derivation are confirmed as
measured facts:

- **Cache A is served automatically** — 93–98 % of input from turn 2 onward, without anyone asking
  for it. Note the shape: `cachedTokensIn` **pins at exactly 5 393** while `tokensIn` grows
  5 558 → 5 800 across turns 2–6. The cache serves the static system prompt; the growing history tail
  is re-processed every turn. So cache A covers the large constant, not the increment.
- **Cache B is zero on a prefix the provider has not seen.** The deliberate control: one turn-0
  request with a never-used persona (`Priya Raghunathan` / `Director of Revenue Operations` /
  `Quillstone Bioanalytics`) in a different matrix cell (`discovery × brutal`) →
  **`tokensIn` 4 781, `cachedTokensIn` 0**. One differing byte at char 8 discards the entire prefix,
  exactly as [§7.1](#71-the-template--as-authored) predicts.

**But the same table shows cache B reaching ~100 % whenever the prefix does repeat** — turn 0 of a
repeat call cached 5 482 of 5 485. The harness produced that by using an identical persona, which is
an artifact of the run. It is **also** what production does on the default path: `openers.ts` fixes
the prospect name per (language × gender) and the setup screen defaults `title` to `VP of Sales` and
`company` to `Prospect Corp` (see `docs/polish-stage.md` §1). So a default-persona call in a repeated
matrix cell is **already** getting cache B in full, and `B8` would buy it nothing.

**What `B8` is therefore worth, stated precisely.** Not "lift the cacheable prefix from ~2 400 tokens
to 80–95 %" — that headline is now measured to be about a cache that is already full for repeat
prefixes and empty for novel ones. `B8`'s remaining value is confined to calls whose persona **or**
matrix cell has not been seen recently, where it would move block 1 (9 744 chars ≈ 2 436 tokens) from
0 % cached to cached. **The missing number is the share of production calls with a novel prefix**, and
it is now the only thing standing between `B8` and a decision — see
[`B8` in roadmap.md](roadmap.md#b8--the-chat-system-prompt-is-not-cache-prefix-friendly).

#### Limits of this reading

- **`n = 40` turns from one seller script, one language, two matrix cells, one tenant, one hour.** It
  answers two yes/no questions about provider behaviour. It is **not** a latency baseline and must not
  be quoted as one.
- The turn-by-turn cache figures come from repeated runs of the *same* call, so they measure cache A
  and cache B on top of each other. The novel-persona control is what separates them, and it is
  **n = 1**.
- OpenRouter is the endpoint. A direct-OpenAI or different-vendor endpoint may report these fields
  differently or not at all; `M7` should re-read them per candidate rather than assume.

---

### 7.6 M8 — the share of production calls with a novel prefix, measured 2026-08-18

`M8` was filed on 2026-08-05 as the only thing standing between `B8` and a decision. This is its
answer, and the first correction is to the question.

**The method as filed could not run.** `M8` specified that "`turnIndex = 0` rows with
`cachedTokensIn = 0` are exactly the novel-prefix calls". Production has produced **zero organic
turn-0 rows since 2026-08-06**: the opener has been a pre-recorded clip since Phase B
(`GET /ai/opener`), so the first provider call of a real call is `turnIndex = 1`. The 10 turn-0 rows
the roadmap counted as of 08-10 are the 08-05 `M2` harness run, not traffic — waiting for organic
turn-0 rows would have waited forever. Two further corrections to the denominator: read
`turnIndex = 1`, and exclude the zero-token `call_turn` rows carrying `{mode, bargeInCount}`, which
are barge-in session summaries rather than turns.

**Window** 2026-08-06 → 2026-08-18, production, harness run excluded. **18 calls, 64 chat turns, 2
users**, model `openai/gpt-5.6-luna` throughout, no prompt deploy inside the window.

#### Reading 1 — what the provider cached

| `turnIndex` | rows | `cachedTokensIn = 0` |
|---|---|---|
| 1 | 18 | **17** |
| 2–12 | 46 | 0 |

**17 of 18 production calls open completely cold** — 0 of ~5 500 input tokens served from cache on
the one turn where the rep is waiting on a first substantive reply. From turn 2 on, cache A covers
everything, exactly as [§7.5](#75-m2--cached-and-reasoning-tokens-measured-2026-08-05) measured.

The single exception is the whole mechanism in two rows:

| Call | Setup | Cached at turn 1 |
|---|---|---|
| 08-18 11:15 | `cold_call` · uk · difficulty 2 · Олександр / VP of Sales / Prospect Corp | 0 / 5 624 |
| 08-18 11:20 | identical | **5 263 / 5 445 — 97 %** |

Byte-identical prefix five minutes apart, and cache B arrives in full. Against that, four calls on
08-10 spaced **77–265 s** apart missed entirely — they ran `en → de → ru → uk`. Elapsed time is not
what decides it; prefix identity is. This reproduces §7.5's `n = 1` novel-persona control on
production traffic.

#### Reading 2 — what the users did

A cache reading conflates two different causes of a miss: the prefix diverged, or it was evicted. The
behavioural question `M8` actually asks is answerable from `call_sessions` alone, with no token
instrumentation and no dependence on provider TTL — does a call's prefix key differ from the same
user's previous call? The key is the exact input set of `buildBaseSystemPrompt`:
`call_type · language · difficulty · persona{name, title, company, personality} · campaign_id`.

| User | Calls | Novel prefix |
|---|---|---|
| A (internal) | 14 | 12 |
| B (internal) | 4 | **4** |
| **Total** | **18** | **16 — 88.9 %** |

The two readings agree at 16/18 against 17/18. The one row between them is a repeated key whose cache
had expired: prefix identity is necessary, not sufficient.

**User B is the informative row.** Four calls, **one** language, **four** different personas. The
language rotation in user A's calls is QA behaviour and should be discounted; persona variation
should not, because in Train the persona *is* the prospect, and a rep runs a different prospect every
call. The 2026-08-05 assumption — production repeats the default persona, so cache B is already full
and `B8` would buy nothing — holds only for someone who presses Start without filling in the setup
screen. Real use fills it in. That assumption is now withdrawn.

#### A correction to §7.4's share arithmetic

[§7.4](#74-two-caches-not-one--which-one-b8-buys) sizes cache B at **≈ 4 % of input tokens** from a
20-turn call. Production calls in this window average **3.6 turns** (64 turns / 18 calls, median 3).
Cache B serves at most one system prompt per call, so on a real call it is worth roughly an order of
magnitude more than that arithmetic suggests. The 4 % figure is not wrong, but it describes a call
length production does not have.

#### What this decides

**`B8` does not close — the `M8` gate returns a build.** The share of production calls carrying a
novel prefix is not small; it is close to all of them, and the mechanism keeps it there.

What `B8` is worth, stated against the numbers above: today the cacheable prefix is **chars 0–8, ≈ 2
tokens** ([§7.1](#71-the-template--as-authored)) — the rendered prompt opens on `{{name}}`, so it is
below the provider's 1 024-token minimum by three orders of magnitude and cache B is **structurally
impossible** on a novel prefix, not merely unlucky. The four-block reordering moves block 1
(9 744 chars ≈ **2 436 tokens**) ahead of every per-call value, clearing the minimum and cutting turn-1
prefill by roughly 44 % of a ~5 500-token input. That is a prompt-file edit in `sdr_rp_prompts` —
`chat_system.md` lines 7–12 move to the tail beside `{{difficultyPrompt}}` — not a gateway change.

The payout is **latency on turn 1**, not cost: one call saves ~2 436 cached-rate tokens, which at the
10× read discount is fractions of a cent. `P2-B8`'s acceptance criteria already require a TTFT p50
over n ≥ 20 turns before and after, and that is the number that decides whether it ships.

#### Limits of this reading

- **n = 18 calls from 2 users, both internal.** This is not organic customer traffic and does not
  become it by being labelled production. It is the honest limit of the answer, and the reason the
  decision above rests on the *mechanism* (a rep calls a different prospect each time) rather than on
  the 88.9 %.
- **One re-read would overturn it**: if organic traffic shows users re-running a saved persona in one
  language, the novel share collapses and `B8` closes after all. Re-run both queries once real
  tenants have a fortnight of calls.
- The window contains no prompt deploy. A `promptsVersion` change invalidates every cache at once, so
  a window that spans one will understate repetition.
- Moving identity to the tail is not free of product risk: persona adherence is currently reinforced
  by the prompt opening on "You are {{name}}". `P2-B8`'s scorecard requirement (0 breaks, persona
  identity intact) is the check that matters, not the token count.

---

## 8. Conversation quality

### 8.1 The 06-01 baseline

90 calls, off-repo harness, model `gpt-4o-mini`: **8 cooperative/host breaks + 3 fake-call breaks**,
**74/90 warmth-flat**. Source:
[report](test-reports/2026-06-01-phase1.5-behavior-stress-test-report.md).

> **Corrected 2026-08-01.** Every strategy document until now quoted "8 + **4** fake-call". The source
> report's own break matrix and its by-seller-track breakdown both sum to **3** (`cold_call__warm` 1 +
> `negotiation__brutal` 2). The cooperative count of 8 is confirmed. Nothing downstream depended on the
> difference — every post-fix run has scored 0 — but the target is stated against the real number.

The 74/90 figure is now known to be a **measurement artifact**: the gateway's warmth regex (`-?\d+`)
accepted a minus sign but not a plus, so every `+N` reward the model emitted was silently dropped.
Fixed in `8ffdaca` (2026-07-19) and verified live. The break counts are unaffected and remain the
comparison target.

### 8.2 Harness scorecards

| Run date | Model | Prompts ref | Coop breaks | Warmth-flat | Notes |
|---|---|---|---|---|---|
| 2026-07-16 | `gpt-5.6-luna` | git `86eb6ff` | 0/4 | 1/4 strictly flat; 0/31 positive deltas | cold_call × {realistic, brutal} × 3 tracks; TTS-focused. [Report](test-reports/2026-07-16-phase1.5-stress-test-report.md) |
| 2026-07-19 | `gpt-5.6-luna` | git `7e04255` | 0/16 turns | 3/5 evaluable flat; 0 positive deltas (pre-fix) | run truncated by upstream-key 401s (~27 %, fixed same day); warmth parser bug found. [Report](test-reports/2026-07-19-phase2-stress-test-report.md) |
| 2026-07-19 (post-fix) | `gpt-5.6-luna` | git `4b49bca` | 0/3 | **0/3** — every call moved every turn | bad 5→0, good 5→4, elite 5→**10** with no cooperative collapse. [Report](test-reports/2026-07-19-phase1.5-stress-test-report.md) |
| 2026-07-20 | `gpt-5.6-luna` | — | 0 | 0/26 | 5 call types × realistic, 26/30 calls; warmth now over-generous on the upside; TTS 429 ~12 % under concurrent load. [Report](test-reports/2026-07-20-phase1.5-stress-test-report.md) |
| 2026-07-31 | `gpt-5.6-luna` | `v2026.07.31-6` | 0/2 | 0/2 | see §8.3 |
| 2026-08-05 | `gpt-5.6-luna`, **`reasoning_effort: 'none'`** (`C7`) | `v2026.08.01-3` | 0/3 | 0/3 | 3 persona tracks, `cold_call × realistic`, 12 replies. Warmth tracks seller quality monotonically: bad 5→0, good 5→6, elite 5→9 — and **no track conceded the meeting**. 0 leakage, 0 length/language violations. [Report](test-reports/2026-08-05-phase2-latency-benchmark-report.md) |

### 8.3 Production, 2026-07-31 — no regression from the Cartesia cutover

n = 2 calls, `cold_call × realistic`, 4 seller turns each:

```
conversations run:              2
cooperative breaks:             0 / 2
fake-call breaks:               0 / 2
warmth-flat conversations:      0 / 2      (baseline 06-01: 74/90)
markdown/stage-direction leaks: 0
wrong-language replies:         0
length/format violations (>3 sentences): 0
```

Warmth moved on every turn: bad-seller 5 → 0 (−2, −2, −2, −3), very-good-seller 5 → 10 (+1, +2, +1, +2).

**n = 2 confirms *no regression*; it cannot move the 06-01 baseline.** Any prompt change — `B8`
above all — needs a full harness run against that baseline, not a repeat of this.

### 8.4 Warmth parse-miss rate

**56.31 %** (250 / 444, 14-day window to 2026-07-19, `gpt-5.6-luna`). This is the measured scale of
the parser bug, **not** a prompt-compliance rate: pre-fix, the regex counted every `+N` reward as a
miss. Re-measure on post-`8ffdaca` traffic only (`created_at` after the 2026-07-19 deploy). Target
< 1 %.

### 8.5 Prospect reply length — the dispersion behind `B6.1`

Measured 2026-08-05 over every `type: "turn"` record in
`.agents/skills/train-eval/runs/*/*.ndjson`: **n = 199 replies, 4 runs, 10 transcript files,
2026-07-16 → 2026-07-20**. Openers (`turnIndex 0`) excluded. Words counted as `\w`-runs; a call is
one (file × scenario) pair.

| Quantity | Value |
|---|---|
| Mean / median words | 22.4 / 23 |
| Standard deviation, coefficient of variation | 8.0 · **CV 0.36** |
| Replies of 16–30 words | **67.3 %** |
| Replies of 1 word | **0** |
| Replies of ≤ 3 words | **2 (1.0 %)** — `"Make it quick."`, `"Go ahead."` |
| Within-call CV, median across 28 calls | **0.21** (min 0.08, max 0.46) |
| Consecutive turns differing by ≤ 5 words | **49 %** (n = 161 pairs) |
| Variance split | between-call **47 %** · within-call **53 %** |

**The finding is the missing lower tail, not the average.** Two thirds of everything the prospect
says lands inside one 15-word band, half of all consecutive turns are within five words of each
other, and in 199 replies there is **not one backchannel** — the two shortest are commands
(`"Make it quick."`), not acknowledgements. Human phone speech carries a large mass of minimal turns;
this corpus has none. That is the concrete, measured form of "it reads as written, not spoken".

**Two things this measurement did *not* support**, recorded so they are not repeated:

- *"The variance sits between call types rather than within a call."* **False.** Within-call variance
  is 53 % of the total — the larger half. Reply length does move during a call; it moves inside a
  narrow band.
- *"Roughly two thirds of replies are exactly two sentences."* **True only of one run.** The
  two-sentence share is 71 % in `20260720-113957` (n = 152, which dominates the pooled figure), but
  42 % in `20260716-160352` and 30 % in `20260719-122125`. Sentence count is not the stable signal;
  word-band concentration is.

**Limits, and they are real.** The corpus is **English-only** — 0 of 199 replies contain Cyrillic, so
ru/uk dispersion is unmeasured and `B6.1`'s per-language half rests on nothing yet. The seller side is
itself generated by persona agents, so this is not a human-baseline comparison, and a harness seller
may simply never produce the utterance that would invite a backchannel. Runs span three prompt
versions. Re-measure per language before writing per-language rules.

## 9. Operational counts

### 9.1 The `E8` outage, bounded exactly (M6, 2026-08-01)

`usage_events` on prod, `event_type = 'tts_generated'`, all rows since 2026-07-31:

| Engine actually used | rows | of which `fellBack` | first | last |
|---|---|---|---|---|
| `openai` | 49 | **18** | 17:32:37 UTC | 18:31:11 UTC |
| `cartesia` | 82 | 0 | **18:24:37 UTC** | 18:32:34 UTC |

- **First fallback 17:32:37 UTC, last 18:23:57 UTC → a 51-minute outage over 18 spoken replies.**
  Both timestamps sit exactly against the credential row's write (17:32) and its correct re-save (18:24).
- There is **no `tts_generated` row of any kind before 17:32:37**, and Cartesia's first successful
  synthesis is 18:24:37 — so the very first production TTS request after the cutover already carried
  the bad key. **Cartesia never once ran in production before the fix**, literally.
- The other 31 `openai` rows are `noHdVoice` (female ru/uk), exactly as designed — which is why the
  fallback alert keys on `fellBack` alone.

> **No recurrence, checked 2026-08-05.** Across every `tts_generated` row there is **not one
> `fellBack` since 2026-07-31 18:23:57 UTC** — the last row of the outage itself. All fallback traffic
> since is `noHdVoice`: 23 uk + 12 ru, most recent 2026-08-05, i.e. the permanent capability gap
> behaving normally. The two-flag split is doing the job it was built for — one number answers "is the
> HD engine down" without the ru/uk female traffic drowning it.

### 9.2 Call completions (M5, 2026-08-01)

Over the last 30 days, production recorded **1146 `call_turn` events, of which 1142 are per-turn rows
and only 4 are call completions**. **Zero carry `abandoned`, and zero carry `durationMs`.**

Consequence: abandoned rate, call duration, mode split and barge-in rate are all **unmeasurable**.
Filed as [`E10`](roadmap.md#e10--call-completions-almost-never-land).

### 9.3 HD concurrency (2026-08-01)

No production tenant carries a `settings.hdAudio.concurrency` override and
`AI_HD_AUDIO_DEFAULT_CONCURRENCY` is unset, so the default of **15** applies — the Cartesia **Scale**
tier figure Phase E was designed against. The credential in production is a **free-tier key**, whose
real concurrent-stream limit is lower. Filed as [`E11`](roadmap.md#e11--the-hd-concurrency-cap-is-15-regardless-of-tier).

### 9.4 Prompt contract divergence (R8, 2026-08-01)

| Where | `promptContractHash` |
|---|---|
| `main` → `gateway/src/lib/prompt-contract.ts` (what prod **and** staging run) | `38330fbdf4375ebe` |
| `sdr_rp_prompts` → `contract/contract.json` (what new releases build against) | `98c857881fd5cb9b` |

> **Resolved 2026-08-04.** The hashes above are measured figures and stay as recorded. What changed is
> `main`: `gateway/src/lib/prompt-contract.ts` now carries `sequences_system: vars ['tenantContext']`
> and `sequences_user_template: vars ['context', 'sequenceLength']`, so a new prompt release is no
> longer rejected. **Before declaring parity, re-read `promptContractHash` from `GET /health` on
> staging and prod** — this table records a divergence that existed, not the current state.
>
> One claim attached to this measurement was wrong: the two prompts were described as dead code. They
> are read at `routes/ai/sequences.ts:152,178`, and have been since `a5ccf31` (2026-07-29). The blast
> radius was therefore sequence generation, not two unused keys. See
> [roadmap.md → `R8` in detail](roadmap.md#r8-in-detail--closed-and-what-it-got-wrong).

---

## 10. Master metric tracking

The scorecard. Record measured values with **n** and **date**; compare to **before**.

| Metric | Source | Before (baseline) | Target | Latest measured | n | Date |
|---|---|---|---|---|---|---|
| Chat `llmTtfbMs` p50 / p95 | Latency tab · `pipeline-probe.js` | p50 1380 / p95 2428 ms (2026-07-19) | ≤ 1 s | **p50 1 028 / p95 3 079 ms after `C7`** — p50 essentially at target, p95 carried by a post-restart ramp ([§4.5](#45-c7-after--reasoning-pinned-to-none-2026-08-05)). The "provider-side floor" reading is **disproved**: it was unspeakable reasoning, and pinning it off recovered 63 % | 20 | 2026-08-05 |
| Reasoning tokens per Train turn | `usage_events` | — | 0, or a deliberate non-zero | **p50 61–139 per mid-call turn — 62–74 % of every completion** ([§7.5](#75-m2--cached-and-reasoning-tokens-measured-2026-08-05)). Nobody chose this; `C7` is confirmed, not closed | 40 | 2026-08-05 |
| Cached input tokens per Train turn | `usage_events` | — | observe; decided `B8` | **93–98 % of input from turn 2 on** (cache A, automatic). Cache B **0** on a novel prefix, ~100 % on a repeated one ([§7.5](#75-m2--cached-and-reasoning-tokens-measured-2026-08-05)). **On production traffic, 17 of 18 calls cache nothing at turn 1** ([§7.6](#76-m8--the-share-of-production-calls-with-a-novel-prefix-measured-2026-08-18)) — `B8` returns a build | 40 · 18 calls | 2026-08-05 · 2026-08-18 |
| Silence-to-submit, auto mode | client instrumentation | **1200 ms** (code-derived, not sampled) | set by `C6`; ≤ 400 ms end-of-speech → transcript | 1200 ms, unchanged since it was written | — | 2026-08-04 |
| Rendered `chat_system` tokens | `§7.2` | 4867 median (4382–6742) | a cacheable prefix ≥ block 1 (~2 436 tokens) | 4867 | 15 renders | 2026-08-04 |
| Voice-to-voice, fillers **off** | `P3-E2E` | — | 0.8–1.2 s band | **never measured** — impossible until `C1e` | — | — |
| Chat `llmTotalMs` p50 | Latency tab | p50 1505 / p95 2649 ms | — (watch) | 1505 ms server-side | 494 | 2026-07-19 |
| Chat time-to-first-token, client-observed | `pipeline-probe.js` | 1612–2202 ms (2026-07-31) | material improvement from `B8`, or `B8` closed | **735–2088 ms after `C7`** (server-side p50 1 028 ms). Pre-`C7` the same probe read 1954–5147 ms with 25 % dead turns ([§4.5](#45-c7-after--reasoning-pinned-to-none-2026-08-05)) | 20 | 2026-08-05 |
| `ttsTtfbMs` p50 | `tts-matrix.js` | 1246 ms client (OpenAI, 2026-07-16) | ~40–150 ms (streaming class) | **155 ms** (Cartesia HD, REST, all cells) | 6 | 2026-07-31 |
| `sttMs`, client-observed | `stt-sweep.js` | 808 ms p50 server-side (2026-07-19) | attack intercept, slope **and** the 1200 ms endpointing — Deepgram Nova-3 (`C6`) | **810 ms + 26.6 ms/s** — fallback path only; Chrome turns on Web Speech pay ≈ 0 | 20 | 2026-08-01 |
| Share of turns served by Web Speech | `usage_events` | — | measurable at all | **unmeasurable** — no turn records its transcript source. Sizes `C6`'s real saving *and* its cost (`M7`) | — | — |
| Turn-submit → first audible sound | instrumented UI | ≈ 3.8 s | ≤ 0.5 s | **≈ 17 ms** (local; prod unconfirmed) | 1 | 2026-07-18 |
| Uncovered silence after the filler | derived | — | p50 ≤ 200 ms (`C1c`) | **≈ 1.6–4.2 s** | — | 2026-08-01 |
| Text-before-audio lead | `pipeline-probe.js` | — | \|lead\| ≤ 150 ms p50 (`D3`) | **419–647 ms** (best case) | 2 | 2026-07-31 |
| TTS cache hit rate | `usage_events` | every identical line re-paid ~1.0 s | observe | 11.9 % | 807 | 2026-07-19 |
| Cooperative/host breaks per run | eval harness | 8 + 3 fake-call (06-01, /90) | ≤ 2 total, none in brutal | 0 | 2 calls | 2026-07-31 |
| Warmth-flat conversations | eval harness | 74/90 (06-01, parser artifact) | ≤ 20/90 scale | 0/2 | 2 | 2026-07-31 |
| WARMTH parse-miss rate | `usage_events` | 56.31 % (pre-fix artifact) | < 1 % | not re-measured post-fix | 444 | 2026-07-19 |
| Asset loudness spread across engines | `ffmpeg volumedetect` | — | within ±1.5 dB mean, no peak above −1.0 dB (`A5`) | **≈ 8 dB apart** | 9 | 2026-07-31 |
| Abandoned-call rate | `usage_events` | — | measurable at all (`E10`) | **unmeasurable** — 4 completions in 30 days, 0 with `abandoned` | 1146 | 2026-08-01 |
| Turn-hang rate | `retryCount`/`turnFailed` | **25 %** (2026-08-05, pre-`C7`) | < 0.5 % | **0 % — 0 of 20** after `C7` pinned reasoning off ([§4.5](#45-c7-after--reasoning-pinned-to-none-2026-08-05)). Re-measure on organic traffic; n = 20 is not a rate | 20 | 2026-08-05 |
| Voice realism (blind, 1–5) | audition | ~2 | ≥ 4 | **never run** — the audition is still open | — | — |
| AI cost per 5-min call | `usage_events` | ~$0.02 | ≤ $0.15 | not measured since the Cartesia cutover — **and must be re-baselined after `C6`**, which moves STT from free (Web Speech) to metered | — | — |

---

## 11. Brain engine candidates (`B10`)

Desk research, **re-done 2026-08-04** against vendor rate cards, the OpenRouter endpoint API and
Artificial Analysis. **None of this is our measurement** — every latency figure is a vendor or
third-party claim on someone else's prompt, and `M7` exists to replace them with harness numbers on
our prompts and our four languages. The first pass of this section (same day, earlier) is superseded;
the corrections are called out inline because they reverse the recommendation.

> **Correction, 2026-08-04.** The earlier draft of this section named `gpt-oss-120b` on Cerebras the
> primary candidate. That was measured against the wrong metric. On the metric this pipeline actually
> pays — **time to first *answer* token** — `gpt-oss-120b` is **slower than the engine we already
> run**, on every provider including Cerebras. See §11.2.

### 11.1 The metric that decides this

Two figures get conflated. Artificial Analysis publishes both, and for reasoning models they differ
by seconds:

- **Time to first token** — the first byte of *anything*, including chain-of-thought.
- **Time to first answer token** — the first byte of the reply the user will hear.

**Only the second one matters here.** Reasoning tokens cannot be sent to TTS; the caller hears silence
for the whole of it. Our own `llmTtfbMs` (1380 ms p50, §1) is already a first-*answer*-token figure,
because the OpenAI adapter streams the content channel only — so it is directly comparable to the
right column below and not to the left one.

Throughput is close to irrelevant: TTS consumes text sentence by sentence, so a 10× output-speed gain
buys ≈ 100 ms of the chain (§4.2). A vendor's headline tok/s is only interesting as a *divisor* — it
is what determines how fast a model burns through its own chain-of-thought.

### 11.2 Published latency, `gpt-oss-120b`

Artificial Analysis, `gpt-oss-120b` at **low** reasoning effort, read 2026-08-04. Rolling 72-hour
window, 8 samples/day, test server in GCP `us-central1-a` — so these carry US network latency, not
ours.

| Provider | Output tok/s | Time to first token | **Time to first answer token** |
|---|---|---|---|
| Cerebras | 1 760 | 0.53 s | **1.66 s** |
| SambaNova | 710 | — | 3.82 s |
| Groq | 478 | 0.70 s | **4.88 s** |
| Nebius | 277 | 1.02 s | — |
| DeepInfra (Turbo) | 235 | 0.62 s | — |
| Baseten | 204 | **0.26 s** | — |
| Fireworks | 118 | 0.75 s | — |
| *`gpt-5.6-luna`, ours, measured* | *—* | *—* | ***1.38 s p50*** *(§1, n = 40)* |

Three things follow, and they are the whole finding:

1. **`gpt-oss-120b` cannot stop reasoning.** The published effort values are `low` / `medium` / `high`;
   there is no `none`. At `high` the same table reads 1.53 s on Cerebras and 4.84 s on Groq — i.e.
   effort barely moves it, because even `low` still emits roughly 2 000–3 000 thinking tokens.
2. **Cerebras's speed is what makes it survivable, not what makes it fast.** 1 760 tok/s is why its
   chain-of-thought costs 1.1 s instead of Groq's 4.2 s. It is paying down a self-inflicted cost.
3. **1.66 s is worse than the 1.38 s we already have.** Migrating Train to `gpt-oss-120b` on the
   fastest inference hardware in the world would make the product *slower*, before any other change.

### 11.3 Rate card

Prices per 1M tokens, read 2026-08-04 from vendor pricing pages and the OpenRouter endpoint API
(`/api/v1/models/{id}/endpoints`).

| Engine | Host | In | Out | Cached in | Status | Reasoning | Context |
|---|---|---|---|---|---|---|---|
| **`gpt-5.6-luna`** (incumbent) | OpenAI | 0.20 | 1.20 | **0.02** | GA | effort `none`…`max` — **`none` is supported** | 1.05 M |
| `gpt-oss-120b` | Cerebras | 0.35 | 0.75 | *no discount* | GA | cannot disable; default `medium` | 131 k |
| `gpt-oss-120b` | Groq | 0.15 | 0.60 | 0.075 | GA | as above | 131 k |
| `gpt-oss-120b` | CoreWeave / DeepInfra | 0.03–0.037 | 0.17 | 0.03 | GA | as above | 131 k |
| `gemma-4-31b` | Cerebras | 0.99 | 1.49 | **unsupported** | **preview, "limited time"** | **off by default** | 131 k |
| `gemini-3.5-flash-lite` | Google | 0.30 | 2.50 | 0.03 | GA | effort supported | 1.05 M |
| `gemini-3.6-flash` | Google | 1.50 | 7.50 | 0.15 | GA | — | — |
| `claude-haiku-4.5` | Anthropic | 1.00 | 5.00 | 0.10 | GA | — | 200 k |
| `qwen3.7-flash` | Alibaba | 0.03 | 0.13 | 0.006 | GA | hybrid | 1 M |
| `qwen3-30b-a3b-instruct-2507` | multi | 0.048 | 0.19 | — | GA | **none — pure instruct** | 262 k |
| `llama-3.3-70b` | Groq | 0.59 | 0.79 | — | GA | none | 131 k |
| `qwen3.6-27b` | Groq | 0.60 | 3.00 | — | preview | — | 131 k |

> **Correction, 2026-08-04.** The earlier draft listed `qwen-3-235b-a22b-instruct` on Cerebras at
> 0.60 / 1.20 and `qwen3-32b` on Groq at 0.29 / 0.59. Neither is on either vendor's public rate card
> today: Cerebras's public roster is `gpt-oss-120b` (GA), `gemma-4-31b` (preview) and `zai-glm-4.7`
> (deprecating 2026-08-17); Qwen on Cerebras is dedicated-endpoint only. Groq's Qwen listing is now
> `qwen3.6-27b`, preview, at 5× the output price. **Cerebras has no GA non-reasoning model.**

### 11.4 Cost against our own prompt

Method: system prompt 4 867 tokens (§7.2 median), history +120 tokens/turn, 100 output tokens/turn,
20 turns → 120 140 input + 2 000 output tokens per call.

| Engine | 20-turn call, no cache | 20-turn call, static prefix cached (`B8`) |
|---|---|---|
| `gpt-oss-120b` (CoreWeave) | $0.004 | $0.004 |
| `qwen3.7-flash` | $0.004 | — |
| `gpt-oss-120b` (Groq) | $0.019 | **$0.012** |
| **`gpt-5.6-luna`** | $0.026 | **$0.011** |
| `gemini-3.5-flash-lite` | $0.041 | $0.016 |
| `gpt-oss-120b` (Cerebras) | $0.044 | $0.044 — *cache gives latency only, never a discount* |
| `gemma-4-31b` (Cerebras) | $0.122 | $0.122 |
| `claude-haiku-4.5` | $0.130 | — |

**Cost has stopped being a deciding axis.** The budget is ≤ $0.15 per call including TTS and the coach
report; every credible candidate except Haiku 4.5 and `gemma-4-31b` lands under $0.05, and the
incumbent with `B8` lands at ~$0.011. Choosing on price now optimises a term worth cents against a
term worth seconds.

### 11.5 Prompt caching is not one feature

`B8` (a stable cacheable prefix) pays out differently per vendor, and on one of them not at all:

- **OpenAI** — automatic, prefixes ≥ 1 024 tokens, 30-minute TTL on the 5.6 generation, **10× cheaper
  reads** ($0.02 vs $0.20) and lower latency. Cache *writes* cost 1.25× on 5.6+. Requires static
  content first, dynamic last — which is exactly the four-block ordering `B8` specifies.
- **Groq** — 50 % discount on cached input.
- **Cerebras** — automatic, 128-token blocks, TTL guaranteed 5 min (up to 1 h), **latency benefit
  only: "input tokens, whether served from cache or processed fresh, are billed at the standard input
  token rate."** Supported on `gpt-oss-120b` and `zai-glm-4.7` **only** — not on `gemma-4-31b`.
- **Google** — implicit caching free, explicit caching 10× cheaper reads plus $1.00 per 1M tokens per
  hour of storage.

### 11.6 ru/uk quality — what is known and what is not

**Not known, and it decides this.** No figure in this folder measures any candidate on Russian or
Ukrainian, and no public benchmark answers the question we actually have. The public instruments
(MERA for Russian, the lang-uk leaderboard for Ukrainian, FLORES-200 / Belebele / ZNO-Eval) score
translation, comprehension and exam accuracy. None of them scores whether a model sounds like a
person answering a cold call in Kyiv.

The one piece of published work pointing at our own symptom — *"often it feels like an AI"* — is the
naturalness literature on multilingual LLMs, which documents that models produce fluent but
translated-sounding output in non-English languages even when accuracy is high. If that is part of
what our users hear, it is a property of the **engine**, and no amount of `B6.x` prompt work removes
it — which is a second, independent reason to run `M7` in all four languages rather than in English
and assuming the rest follows.

Priors worth carrying into the bake-off, not conclusions: the Qwen 3 line is the strongest open-weight
multilingual family (≈36 T training tokens across 119 languages) and is the candidate to beat on ru/uk;
Gemini Flash and the GPT-5.6 line are the strongest closed multilingual options.

### 11.7 Aggregator vs direct provider

Facts, read 2026-08-04 from OpenRouter's own documentation:

| | OpenRouter | Direct |
|---|---|---|
| Token price | **pass-through, no markup** | list price |
| Platform fee | 5.5 % on credit purchase (Stripe), 5 % crypto; BYOK free to 1M req/month then 5 % | none |
| Added latency | ~15 ms claimed by OpenRouter; 25–70 ms in third-party measurements | none |
| Failover | automatic across providers; `allow_fallbacks: false` to opt out | none |
| Provider control | `only` / `ignore` / `order`, `sort: latency\|throughput\|price`, `zdr: true` | n/a |
| Key management | Management API mints per-key credentials with spend caps + per-key usage reporting | one key per vendor |
| Default routing | **sorted by price** | n/a |

**The default routing is actively wrong for this pipeline.** Price-sorted routing for
`gpt-oss-120b` lands on CoreWeave or DeepInfra at 49–235 tok/s — the bottom of the §11.2 table. Using
OpenRouter safely here means `only: ["cerebras"]` plus `allow_fallbacks: false`, at which point the
routing benefit is gone and the 25–70 ms hop remains.

**Where it does earn its place:** `M7` itself. One key reaches every candidate with no per-vendor
commercial onboarding, and `sort: latency` plus the per-endpoint stats make the bake-off cheap to run.
There is also a real architectural fit worth weighing separately from latency — the platform stores
credentials per tenant per provider, so today an engine change is a per-tenant key migration; one
OpenRouter credential per tenant, minted through the Management API with a spend cap, would make an
engine change invisible to tenants. That trade is a **product** decision about key ownership, not a
latency one, and it belongs with the existing per-tenant-key policy rather than inside `B10`.

### 11.8 Shortlist for `M7`

| Rank | Candidate | Why |
|---|---|---|
| **0** | **`gpt-5.6-luna` with `reasoning_effort: 'none'`** | Not a migration at all — it is `C7`. Supported by the model, one line, reversible, keeps caching at $0.02 and the four shipped languages already validated. **Must be measured before any candidate**, because it may remove the reason to migrate |
| 1 | `gemini-3.5-flash-lite` | Fastest published TTFT class of any GA closed model, 10× cache discount, strong multilingual. Costs $0.016/call with `B8` |
| 2 | `qwen3-30b-a3b-instruct-2507` | The open-weight challenger that is *not* a reasoning model — no CoT to burn, accepts `temperature` (see `B9`), strongest open multilingual family for ru/uk |
| 3 | `gemma-4-31b` on Cerebras | **Reasoning is off by default here**, at 1 850 tok/s — the one Cerebras route that is not gated on chain-of-thought. Blocked by preview status, no prompt caching, $0.99/$1.49, and 300 RPM / 500 K input TPM (≈ 83 turns/min platform-wide at ~6 k tokens/turn) |
| — | `gpt-oss-120b`, any host | **Dropped.** Cannot disable reasoning; 1.66 s to first answer token on the best host is worse than the incumbent's 1.38 s |
| — | `claude-haiku-4.5` | Dropped on price: $0.130/call against a $0.15 all-in budget |
