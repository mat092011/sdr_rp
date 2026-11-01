# Roadmap — decisions made, and work still open

> Part of the [Service Quality Strategy](README.md). Numbers cited here live in
> [measurements.md](measurements.md); test rows live in
> [testing-and-acceptance.md](testing-and-acceptance.md).

**State on 2026-08-18:** Wave 1 is merged. **Wave 2 is under way.** `M2` is answered
([§7.5](measurements.md#75-m2--cached-and-reasoning-tokens-measured-2026-08-05)) and its
instrumentation is in production. It confirmed `C7` — 62–74 % of every mid-call completion was
unspeakable reasoning — and re-scoped `B8` on a default-persona assumption that `M8` has since
withdrawn. **`C7` shipped 2026-08-05 and passed** (`P2-C7`: TTFT p50 2 816 → 1 028 ms,
turn failures 25 % → 0 %). **`C6` is in progress: `C6a` shipped to production 2026-08-10** after four
uplink defects that only live calls could find; the first prod call streamed 3 of 3 turns at
80–223 ms end-of-speech → transcript. **The win is not banked** — the 1200 ms detector and Web Speech
still run, so `C6b` is what the rep will actually feel, and it stays held until `C6c` measures a
false-cut rate. **`M8` was answered 2026-08-18 and unblocked `B8` into a build, not a close**: 88.9 %
of production calls carry a novel prompt prefix, because the persona is the prospect and a rep runs a
different one every call ([§7.6](measurements.md#76-m8--the-share-of-production-calls-with-a-novel-prefix-measured-2026-08-18)).

**Added 2026-09-24:** a decision-layer workstream,
[`B12`](#the-decision-layer--b12-jev-experimental) (TypeSafe's Jev), gated on the new `M9` and on
[`E15`](#e15--ab-switches-for-jev-and-the-filler-bank-pinned-per-call) — the owner's requirement that
Jev-driven behaviour and the filler bank be switchable per call for A/B tests, which also re-scopes
`C1e`. The same review filed
[`A9`](#a9--live-replies-do-not-follow-warmth-their-tone-is-fixed-per-persona): live replies never
follow warmth, and Cartesia documents emotion control as English-only.

**How to read an item.** *Severity* is operational impact, not effort. *Size* is t-shirt: **S** ≈
hours, **M** ≈ a day, **L** ≈ multi-day or needs a decision first. Task IDs are the workstream letter
plus a number and are **stable across every document, commit and report — never renumber them**.
Workstreams: `A` = TTS/voice · `B` = brain/prompts/harness · `C` = latency · `D` = audio ·
`E` = governance/resilience · `F` = real-time transport.

---

## Decisions already made

Do not re-litigate these without new evidence. Each states what it rests on and what would reopen it.

| ID | Decision | Basis | Revisit when |
|---|---|---|---|
| **F5** | **Browser-direct Cartesia streaming (the old "Phase D") — NO-GO** | Client-observed TTS TTFB in production is **~155 ms end to end** (browser → EU gateway → Cartesia US → first byte), already inside the target band for provider streaming. The whole gateway detour is bounded by a margin smaller than the run-to-run spread of a single route, while a browser-direct path would forfeit the Standard-engine fallback, the server-side TTS cache, usage attribution and the server-side engine pin | Only if a measurement isolates the browser→gateway leg and shows it dominating TTFB. Nothing measured so far does |
| **F2·hold** | **Phase C streaming stays dark** (`settings.features.streamingTts` unset) | Functionally correct in production and now safe to enable (`E6` shipped 2026-08-01), but **not meaningfully faster than REST at per-sentence granularity** — one context per sentence with `continue:false` hands Cartesia the whole sentence either way. Its win would come from cross-sentence streaming | If cross-sentence streaming is picked up — which is itself deferred until `B8`/`C6` move the bottleneck off the LLM |
| — | **Do not migrate STT to Cartesia Ink** | Ink streaming is **English-only**; the product ships en/de/ru/uk. Adopting it would regress three of four languages or fork the STT path for no coverage gain | If Ink gains de/ru/uk, or as a narrow English-only turn-detection spike. The *streaming multilingual* vendor question is closed by the row below |
| **C6·vendor** | **STT migrates to Deepgram Nova-3 streaming, and Web Speech is removed entirely** | Nova-3 covers all four shipped languages (en/de/ru/uk) and streams at sub-300 ms. The win is **not** faster transcription — it is that `speech_final` arrives with the transcript already complete, so the 1200 ms client silence detector **and** the 810 ms + 26.6 ms/s batch call collapse into one provider-side value of ≈250–400 ms that does not grow with utterance length. Web Speech goes rather than staying as a fallback: it is an unconfigurable, untelemetered dependency on Google, absent in Firefox, and two transcript sources means tuning endpointing twice. Owner decision, 2026-08-04 | Nova-3 drops a shipped language, or measured ru/uk WER fails the harness |
| **D3·mode** | **Transcript becomes a toggle, not a removal; prospect text renders in step with its audio; a non-text liveness cue carries the pause; `auto` becomes the only input mode** | Answers the product question `D3` posed — *call simulator or coached transcript?* — with **both, per user**. Reading ahead is what makes a call read as a chat, but non-native reps train in en/de and rely on reading, so the fix is option 2 (sentence-by-sentence reveal) plus a switch, **not** withholding. The warmth meter and coach hints **stay** — only the transcript is in scope. With text gone the screen has no liveness signal at all, hence the cue. `auto`-only follows from the same metaphor: hold-to-talk is a walkie-talkie, not a phone. Owner decision, 2026-08-05 | Measured evidence that the reveal-in-step version still reads as a chat, or that `auto` false-cut rate stays unacceptable after `C6c` |
| **B1b** | **No model A/B; `gpt-5.6-luna` stays** | Both triggers for the comparison are gone: the 06-01 collapse modes do not reproduce on the current default (0 breaks across the 07-16, 07-19, 07-20 and 07-31 runs, including the elite seller track), and warmth-flat was a gateway parser bug, not model capacity | **Reopened on the other axis, 2026-08-04, as [`B10`](#b10--choose-the-train-brain-engine)** — latency and unit economics, which this row explicitly left open. `B1b` stays closed on *quality*: nothing here is re-litigated |
| — | **The ≤ 300 ms TTS TTFB target is dead** | Physically unreachable on request/response HTTP with `gpt-4o-mini-tts` — the floor was provider generation time, independent of text length and request shape | Superseded outright: Cartesia measures ~155 ms |
| — | **The HTTP component pipeline stays the default lane; OpenAI Realtime stays a flagged premium lane** | Realtime *is* the LLM — the speech-to-speech loop runs on OpenAI's own model, so it cannot host a per-tenant text provider and preserves warmth only via the `report_warmth` function tool. The per-tenant brain is the differentiator the strategy protects | **SUPERSEDED 2026-09-22 — Realtime was removed from Train entirely; see the 2026-09-22 decision row. Kept verbatim because the reasoning is what justifies the removal.** Never for the default lane. Realtime remains available behind `features.realtimeTrain`, with HTTP as its fallback. **Re-affirmed 2026-09-12** during the `F6` review: Realtime is a premium lane, **not a path to full duplex on the default lane**, and nothing about `gpt-live-1` changes that. `gpt-realtime-2.1-mini` is not deprecated, so the lane is under no vendor pressure |
| — | **Realtime removed from Train; live coach hints rebuilt on the HTTP lane** | The flagged lane was never on a default path and could not host the per-tenant brain, so it earned nothing the strategy protects — but it carried the only implementation of a feature that does: the live in-call coach. Keeping a whole second transport alive for one passenger feature, behind a flag one demo tenant had, is what let that feature go a quarter unseen and untested. Removing the lane retires `POST /ai/realtime-session`, four env vars, `features.realtimeTrain` (migration `0025`) and ~550 lines; the hints become `POST /ai/coach-hint`, server-throttled, reachable by every tenant, and covered by tests the HTTP-only `train-eval` harness can finally run | **2026-09-22.** Realtime stays as the voice assistant's transport (`POST /ai/assistant-session`) and is not to be reintroduced in Train — see [AGENTS.md §2](AGENTS.md#2-while-you-work--project-guardrails) |
| **F6** | **`gpt-live-1` (OpenAI Live API) — NO-GO** | Reviewed 2026-09-12, two days after GA. Three independent blockers. **Cost:** $0.05/min for the voice layer alone, with the backend model billed separately — **$0.25 for a 5-minute call** against a ≤ $0.15 all-in budget and a measured ~$0.02 today. **Coverage:** OpenAI publishes no language list; the launch material claims optimisation for "most spoken languages" and openly admits accent and fluency gaps elsewhere. Russian shows up as second tier in third-party write-ups; **Ukrainian appears in no source at all**, and the product ships uk. **Maturity:** a brand-new endpoint (`v1/live/sessions` — *not* `v1/realtime`) with a new event protocol and no production report on ru/uk anywhere. Concurrency is capped per tier (25 sessions on Tier 1), below even today's HD cap question in `E11`. It also cannot serve the Standard TTS path at all: the model supports the Live endpoint only, so it is **not** a replacement for `gpt-4o-mini-tts` on `noHdVoice` personas — and `gpt-4o-mini-tts-2025-12-15`, already pinned, is OpenAI's current TTS snapshot | **Context changed 2026-09-22: Train has no speech-to-speech lane at all**, so this row is now about a capability the product does not have rather than one it might promote; the cost and uk-coverage blockers stand unchanged. Revisit when OpenAI publishes a language list that covers **uk**, or when the per-minute price lands inside the call budget. What the review *did* change is the row below |
| **F4** | **No WebRTC orchestrator (LiveKit / Pipecat) — build in place, adopt on a trigger** | An orchestrator would be a *third* transport lane whose only unique value is full-duplex **and** the per-tenant brain together. Latency is not the argument: the dominant term is the LLM, which no transport can fix | **REOPENED 2026-09-12 — the trigger as written could never fire.** It required **both** "full duplex with the per-tenant brain becomes a priority" **and** "Realtime's OpenAI-model-only limit blocks key tenants". The second condition was written against *Realtime* and **does not apply to an orchestrator**, which never had that limit — an orchestrator runs whatever brain it is handed. Waiting on it meant waiting on a condition belonging to a different option, so anyone reading this row would have deferred the work for a reason that cannot arrive. **The trigger is the first condition alone.** **Strengthened 2026-09-22:** with Realtime gone from Train, an orchestrator is no longer a *third* lane but the only route to full duplex with the per-tenant brain, which is exactly what the first condition asks about. Scoped as [`F7`](#longer-horizon-backlog); preference for LiveKit Agents (Node) over Pipecat (Python) is unchanged |
| — | **Hosted Cartesia API, not self-hosted Sonic on SageMaker** | Self-hosting is a **fixed hourly** GPU cost paid whether or not calls happen, plus MLOps and on-call, against the hosted API's per-minute cost and zero ops. It removes the tier cap but replaces it with provisioned capacity + autoscale lag (minutes) | It is a **scale or compliance play**: revisit when aggregate concurrent load keeps a fleet busy, when the cap becomes a real cross-tenant constraint, or when an EU-enterprise deal needs data residency (Cartesia has SOC 2/HIPAA/PCI but no GDPR cert). The gating unknown is **concurrent real-time streams per instance** — that one number sets the crossover and needs a sizing test. The `synthesizeSpeech` seam keeps the switch mostly an adapter swap |
| — | **Cartesia keys are platform-managed; the HD cap is a quality boundary, not a spend one** | Each large tenant gets a platform-provisioned account with a configurable `settings.hdAudio.concurrency`; calls past the cap run on the Standard engine, which is *cheaper* per minute. So overflow costs less, it just sounds worse | If a shared Enterprise pool with per-tenant sub-limits replaces the per-tenant account model |
| **E15·ab** | **Jev-driven behaviour and the filler bank must be switchable off per call, for A/B tests** | Owner decision, 2026-09-24. Both change what the rep hears in the same few seconds of a turn, so without an arm recorded per call neither effect can be attributed — and the filler's own perception A/B (`P2-C1a`) has waited since 2026-07-18 because nothing can switch the filler off. One mechanism serves both: [`E15`](#e15--ab-switches-for-jev-and-the-filler-bank-pinned-per-call), which also re-scopes `C1e` | Not for the switch itself — for Jev it doubles as the outage path. A given experiment's share is retired once its result is in [measurements.md](measurements.md) with n and date |
| — | **Idle nudge/sign-off lines are a static gateway module, not prompt rows** | No prompt key in this product carries a language axis — prompts are English prose that instruct the model via `{{language}}` — while per-language *prospect utterances* (the openers) are already a static map. New prompt keys would also be invisible in the read-only admin views | Promoting them to editable rows later is a gateway-only change; the wire shape is already just text in the start response |

### Explicitly not doing

- **Keeping a second, browser-side transcript source.** Two sources means two accuracy profiles, two
  endpointing behaviours to tune, and an STT term that cannot be measured in aggregate because nothing
  records which source served a turn — which is precisely why
  [§1](measurements.md#1-locked-baselines-2026-07-19)'s baseline has to be labelled "fallback path".
  The cost is real and is stated in `C6`: Chrome turns go from free to metered, and a Deepgram outage
  takes Train down where today it would silently degrade (`R9`).
- **Browser-direct streaming** (`F5` above).
- **Cross-sentence streaming with `continue:true`** — Phase C's only remaining upside, but it needs a
  browser→gateway push channel and there is nothing to win while the bottleneck is the LLM rather than
  the audio transport. Reconsider *after* Wave 2.
- **A telephony 8 kHz μ-law profile** (`A3`) — needs product sign-off first; its old technical blocker
  (`MediaSource(audio/mpeg)`) is gone for streamed slots, but the decision is not a technical one.
- **OpenAI PCM streaming** — the OpenAI TTS limit is a generation floor, not a transport one.

---

## Wave 2 — the latency and the dead air

**Order: ~~`M2`~~ ✅ → ~~`C7`~~ ✅ → `C6` ◐ → `B8` → `C1e` → `C1c` → `D3`.** `C5` is appended only if
`F2·hold` is lifted.

The sequencing is deliberate. **`C7` leads because it is one line, reversible, and changes what every
later measurement means** — the Train turn *has* been paying for reasoning tokens all along
([§7.5](measurements.md#75-m2--cached-and-reasoning-tokens-measured-2026-08-05), 2026-08-05), so every
TTFT figure in this file describes a configuration nobody chose. `C6` and `B8` then attack the two
terms that dominate the chain (STT and 1.6–2.2 s TTFT). `C1e` precedes `C1c` because you cannot size a
filler against a gap you can only measure with the filler switched on. `C1c` and `D3` are *shaped by*
all of the above — both the filler's target gap and the text lead shrink if `C7` and `B8` land, and
building `C1c` against today's numbers risks a filler that overruns the reply once the gap closes.

**Buys:** the largest perceived-quality win available. TTS (155 ms) is not the target here.
**Exit:** re-measured [§4.1](measurements.md#41-from-the-chat-request--production-2026-07-31) and
[§5](measurements.md#5-filler-coverage) with `n ≥ 10` and a date; uncovered filler gap p50 ≤ 200 ms;
|text lead| p50 ≤ 150 ms; a TTFT p50 improvement recorded, or `B8` explicitly closed as "no cache read
observed".

| ID | Item | Severity | Size | Test ID | Depends on |
|---|---|---|---|---|---|
| C7 | `reasoning_effort` never reaches the Train hot path | high | S | `P2-C7` | `M2` ✅ — **shipped 08-05, passed** |
| C6 | STT costs ~0.8 s flat + ~27 ms/s + 1200 ms endpointing, all dead time | medium | L | `P2-C6a/b/c` | `M1` ✅, `M7` for the cost delta — **`C6a` live service-wide; `P2-C6` PASSED 08-18 (p50 113–265 ms, flat); `C6b` NO-GO at `endpointing=300` (65 % of turns would be cut, n = 51); `C6c` sweep at 700/1000 is the open work** |
| B8 | Chat system prompt is not cache-prefix friendly | **low (was medium)** | L | `P2-B8` | `M2` ✅ — **re-scoped**; now blocked on the novel-prefix share, not on `M2` |
| B11 | Prompts order interruptions the half-duplex lane cannot perform, so they arrive as non-sequiturs | medium | S | `P15-B11` | nothing — **decided 2026-09-12: option 1 (reframe), restore hook in `F7`**; prompt release + harness run |
| C1e | Filler audio has no off switch, so no clean latency figure exists — **and no filler A/B** | medium | S | `P2-C1e` | — (built as `E15`'s `fillers` key since 2026-09-24; depends on nothing, so it need not wait for `B8`) |
| C1c | Filler covers a fifth to a third of the silence it masks | medium | M | `P2-C1c` | `C1e`, `B8`, `C6` (they set its target) |
| D3 | Prospect text renders before its audio | medium (product decision) | M | `P2-D3` | a product decision; `B5c` item 2 ✅ |
| C5 | Cold Cartesia WebSocket costs ≈ 450 ms on a call's first sentence | medium | S | `P2-C5` | only if `F2·hold` is lifted |

### C7 — `reasoning_effort` never reaches the Train hot path

**Evidence.** The codebase classifies `gpt-5.6-luna` as a reasoning model — `usesReasoningEffort()`
matches `/^gpt-5(\.|-|$)/i` (`services/ai/model-parameters.ts:7`) — and sets
`reasoning_effort: 'none'` accordingly. But it does so **only in `chatCompleteWithTools`**
(`adapters/openai-compatible.adapter.ts:109`, `adapters/openai.adapter.ts:80`). The Train turn runs
through `streamText` (and `generateText` on the non-stream path), and **neither passes the parameter
at all**. Both adapters behave identically, so the provider choice does not mask it.

**Supporting signal, not proof.** `llmTtfbMs` p50 1380 ms against `llmTotalMs` p50 1505 ms
([§1](measurements.md#1-locked-baselines-2026-07-19)) — **92 % of generation elapses before the first
token**, for a reply capped at 300 tokens. That is the shape of hidden reasoning or heavy prefill, not
of network. The rendered prompt is 4382–6742 tokens ([§7](measurements.md#7-prompt-shape-the-b8-pre-check)),
which explains part of it but implausibly all of it. The two figures come from different samples
(n = 102 and n = 494), which is exactly why `M2` measures both on the same rows.

**Why this is `high` severity at size `S`.** The strategy has recorded chat TTFT as a "provider-side
floor, no gateway lever left" ([§10](measurements.md#10-master-metric-tracking)). If this is the
cause, that conclusion is wrong and has been shaping the roadmap: `B8` exists largely to work around a
number that a one-line change may move.

**It may also settle `B10` without a migration.** `gpt-5.6-luna` supports `reasoning_effort: 'none'`
(OpenAI reasoning guide, read 2026-08-04), and no candidate engine beats the incumbent's 1380 ms once
that engine's own chain-of-thought is counted — the fastest open-weight route, `gpt-oss-120b` on
Cerebras, reaches its first *answer* token at 1.66 s
([§11.2](measurements.md#112-published-latency-gpt-oss-120b)). So `C7` is not merely a prerequisite
for `B10`; run it first and `B10` may have nothing left to decide. At minimum, every reasoning-capable
candidate defaults to a non-zero effort, so a bake-off measured before this fix compares
configurations nobody intended.

**Proposed fix.** Carry `reasoningEffort` as an optional field on `AiTextOptions` and apply the same
spread already used in `chatCompleteWithTools` to `streamText` and `generateText`. Keep it opt-in at
the call site so coach, research, emails, sequences and campaign chat — which share those seams —
are untouched. Set it only on the Train chat route.

**`M2` answered this, 2026-08-05 — the item stands and is larger than written above.** Measured on
production over `n = 40` turns
([§7.5](measurements.md#75-m2--cached-and-reasoning-tokens-measured-2026-08-05)): `reasoningTokens` is
non-zero on every substantive turn, p50 61–139, and it is **62–74 % of `tokensOut`**. Since reasoning
tokens are counted inside the completion, the Train turn is spending two thirds to three quarters of
its output budget on text that can never be spoken, streamed or displayed. The "92 % of generation
elapses before the first token" shape in [§1](measurements.md#1-locked-baselines-2026-07-19) is
explained by this, not by prefill.

**It is now also the candidate fix for a live regression, and that raises the stakes.** Chat TTFT
tripled between 2026-07-31 and 2026-08-03 (p50 1 523 → 3 912 ms) and **25 % of turns now produce no
reply at all**, missing the 5 000 ms TTFB budget — which is deliberately not retried, so those are
dead turns the rep sees ([§4.4](measurements.md#44-the-c7-before-baseline--and-a-live-ttft-regression-2026-08-05)).
Prompt size, reply length, the endpoint **and the prompt release** are all ruled out — the Train prompt
set is byte-identical across every tag from `v2026.07.31-2` to `v2026.08.02-3`, and the 08-03 cell is a
real user's call on the direct OpenAI key. **What started the drift is not settled** — two candidates
survive: a vendor-side change in `gpt-5.6-luna` (more reasoning, or the same reasoning generated far
slower), and a direct-OpenAI account that ran out of credits the next morning and may have been
degraded before it did. Neither is separable retrospectively, since reasoning was uninstrumented before
2026-08-05. **What is settled is the mechanism**, because the before/after pair below was taken on one
route with a funded account and reasoning as the only variable.

**Shipped 2026-08-05 and it worked**
([§4.5](measurements.md#45-c7-after--reasoning-pinned-to-none-2026-08-05)): TTFT p50 2 816 → **1 028 ms**,
turn failures 25 % → **0 %**, `tokensOut` −75 %, cost per turn −45 %, `reasoningTokens` 0 on every row.
p50 is back in the pre-regression class, which retroactively identifies reasoning as the mechanism.

**The durable lesson is not the speed-up.** With `reasoning_effort` unset, the effort level is the
vendor's default and the vendor can move it silently — so time-to-first-token was at a supplier's
discretion, with no telemetry to notice and no lever to pull. `C7` pins it and `M2` makes a future
drift visible. **Still owed:** the harness scorecard against the 06-01 baseline — reasoning is exactly
what a roleplay model would spend on quality, so "faster" is not a pass on its own.

**Validation.** ~~`M2` first~~ ✅ done. **"Before" taken 2026-08-05** — TTFT p50 2 816 / p95 4 312 ms,
25 % failures, `n = 20` ([§4.4](measurements.md#44-the-c7-before-baseline--and-a-live-ttft-regression-2026-08-05)).
The "after" must use the **identical** probe and protocol; the baseline ran back-to-back on a cached
prefix, and a differently-paced "after" would not be comparable. Measure TTFT p50 with
**`pipeline-probe.js`** over `n ≥ 20` turns before and after,
same scenario mix and time of day — use its **mid-call mode**, since the default `turnIndex: 0` path
elicits a short opener and is not representative. Then run the harness: reply quality on a roleplay
model is exactly what reasoning is supposed to buy, so "faster" is only a win if the scorecard holds
against the 06-01 baseline.

### C6 — STT costs ~0.8 s flat plus ~27 ms per second of audio

**Evidence.** [measurements.md §3.1](measurements.md#31-cost-model--measured-2026-08-01-m1). Client-observed
STT is **810 ms fixed + 26.6 ms per second of audio** (n = 5 per length, four lengths, staging). Of the
810 ms intercept, 628 ms is provider-side and only 182 ms is the browser→gateway upload.

**Why the framing matters.** At the utterance lengths a real call produces, **the fixed cost is the
larger term**. A fix aimed purely at "long phrases are slow" would chase the smaller half.

**A third term the measurement never counted.** Auto mode — the default — stops recording only after
**1200 ms of continuous silence** (`TrainPage.tsx:128`, `recording/useSilenceDetector.ts`, RMS
threshold 0.015, polled every 100 ms), and transcription starts after that. `measurements.md §4.2`
frames the chain as "from the moment the rep stops speaking" but takes STT from the moment of
*submit*, so this 1200 ms fell between the two definitions and appears in no figure. Real dead air is
**3.9–6.1 s**, not the 2.7–4.9 s the strategy has been quoting. See
[§4.2](measurements.md#42-the-full-chain-including-stt).

**Read this before quoting a saving.** The 810 ms + 26.6 ms/s model describes the **fallback path
only**. Web Speech is the *primary* transcript source today — `useAudioRecorder.ts:110-120` returns
the captured transcript and `submitStreamingTurn` lets `preTranscript` win, so **a Chrome turn where
Web Speech answers pays ≈ 0 for STT** and never calls `/ai/transcribe`. The honest framing of `C6` is
therefore **not** "everyone saves 940 ms". It is:

- **Safari, Firefox and every Web-Speech failure** save the full 810 ms + 26.6 ms/s.
- **Chrome turns** trade ≈ 0 ms of transcription for a metered provider call, and win only the
  1200 ms endpointing (`C6b` below) and the accuracy/telemetry the current path cannot give.
- **Everyone** gains one measurable path. Today the STT term is unmeasurable in aggregate because
  which source served a turn is not recorded — which is why [§1](measurements.md#1-locked-baselines-2026-07-19)
  labels its own baseline "fallback path".

**The fix — Deepgram Nova-3 streaming**, per the [vendor decision](#decisions-already-made). It is the
only approach that attacks all three terms at once: transcription overlaps speech (kills the slope),
the transcript is complete when speech ends (kills most of the intercept), and provider-side
endpointing replaces the client detector (kills the 1200 ms). It also shortens the window in which
`E7` can misfire and unblocks `F3`.

Three sub-items, sequenced:

**`C6a` — adapter and transport.** A `deepgram` adapter behind the existing `transcribe` seam, plus the
browser→gateway WebSocket channel that `F1` describes — **`C6a` is how `F1` gets executed**; the two
have always been the same fix from different angles. Widen the `AiProviderId` union and
`AI_TRANSCRIPTION_PROVIDER`, which is `z.literal('openai')` today (`config.ts:30`). A migration widens
the `provider` CHECK on `tenant_ai_provider_credentials` — copy
`db/migrations/0004_cartesia_provider_credentials.sql`, which did exactly this for Cartesia, and add
the Deepgram row to the admin Keys modal the same way.

**`C6b` — retire Web Speech and the silence detector.** Delete `recording/useWebSpeech.ts`,
`recording/useWhisperInterim.ts` and `recording/useSilenceDetector.ts`; `useAudioRecorder` takes
`speech_final` as the end-of-turn signal instead of `MediaRecorder.onstop`, and
`submitStreamingTurn`'s `preTranscript` argument loses its second source. **This changes unit
economics:** Web Speech was free and currently carries an unmeasured share of turns, so every turn
becomes billable. Size it before shipping — the query is in `M7`.

**`C6b` also carries the `auto`-only decision (`D3·mode`), and the ordering is not optional.** Dropping
`walkie` and `hold` is nearly free to build — `handsFreeOnly` already exists and
`ActiveCallScreen.tsx:170` hides the mode switcher when it is set. The cost is elsewhere:
`TrainPage.tsx:128` arms the 1200 ms detector **only** in `auto`
(`silenceTimeoutMs: inputMode === 'auto' ? 1200 : null`), so today a rep who hits false cuts can
escape to hold-to-talk. *(Both line citations are historical: the switcher shipped on 2026-09-06 and
the ternary went with it, and the Realtime lane this paragraph used as its precedent was removed from
Train on 2026-09-22.)* Shipping `auto`-only **before** provider-side endpointing removes that
escape hatch and makes every call pay the full 1200 ms — a latency regression for anyone currently on
`hold`, with no recovery path. **Ship `auto`-only after `C6c` has a measured false-cut rate, not
before**, and delete `HoldToRecordButton` in the same change rather than leaving it unreachable.

**`C6c` — endpointing and keyterm tuning.** Trigger on `speech_final`, keep `UtteranceEnd`
(`utterance_end_ms`, min 1000 ms, needs `interim_results=true`) as the fallback for noisy rooms, since
the audio VAD is the half that fails on background noise. Tune the `endpointing` value against
measured false-cut rate, not by ear. Separately, seed **Keyterm Prompting** — up to 100 terms, and
supported in ru/uk — per call from the persona `name`/`title`/`company` and
`campaignContext.productName`. Those are precisely the proper nouns the current STT mangles, and they
are already in the request the gateway builds.

**The false-cut rate is now collected in shadow (2026-08-10).** It could not have been measured by
running calls: the 1200 ms client detector still ends every turn, so `endpointing` decides nothing
and any observed cut would describe the mechanism being replaced. The evidence was already crossing
the route, uncounted — a `speech_final` is Deepgram saying the rep finished, and speech arriving after
it says they had not. `usage_events.metadata.speechFinalCount` and `speechAfterFinalMs` (route class
`FalseCutTally`, measured on the audio timeline so jitter cannot inflate them) record exactly that,
per turn, with no behaviour change. **Every ordinary call now accumulates `C6c`'s gating number**, so
the tuning sweep can be judged against organic traffic instead of a staged session. Deliberately raw:
the threshold separating a breath from a cut-off is `C6c`'s to choose against the data. Query in
[operations §2.3](operations.md#23-streaming-stt--setting-it-up).

**First reading, and it is a NO-GO for `C6b` at `endpointing=300` (2026-08-10, n = 16 prod turns,
en/de/ru/uk).** Fourteen of sixteen turns produced more than one `speech_final`, and **157 of the
400 seconds spoken — 39 % — came after endpointing had already declared the turn over.** On an 85 s
reply it called the end at the third second. Shipping `C6b` on these settings would cut almost every
reply mid-sentence, which is exactly the failure `R9` and the `hold`-mode escape hatch were written
against. The sweep therefore starts by raising `AI_DEEPGRAM_ENDPOINTING_MS` (300 → 700 → 1000) rather
than by tuning around 300, and `UtteranceEnd` remains the noisy-room backstop. No env or code change
is needed to run it — the value is already configuration, so a sweep is a reload and a call.

**Two accuracy findings from the same calls, both now addressed in code but unmeasured.** Proper
nouns came back wrong in every language (`ШІ` → «шиї», a company name spelled phonetically), so the
persona `name`/`title`/`company` and `campaignContext.productName` are now sent as Deepgram
**`keyterm`** parameters — repeated once per term, since the API processes each separately and would
treat a separator as part of the term. And English inside another language ("sales", "deals") tripped
the per-language model, which is code-switching rather than a vocabulary problem: `language=multi` is
now available behind **`AI_DEEPGRAM_MULTILINGUAL`**, off by default because it swaps the per-language
models for a general one and that trade has not been measured. Both belong to `C6c`'s acceptance.

**A lever this item opens but does not claim — speculative generation.** Partials give the gateway
sight of the rep's speech *while it is still happening*, so the model call could start on a
stabilised partial rather than on `speech_final`. That is latency, not realism, and it is not in
`C6`'s scope as written — recorded here only so the option is not lost when the partials arrive. The
cost is real and must be measured before adopting: a partial that changes after the call fires means a
discarded generation, paid for in tokens and possibly in a wrong reply if the abort races. Treat it as
a follow-on experiment gated on `C6c`'s measured partial-stability, never as part of the migration.

**A second lever, recorded 2026-09-24 — a semantic end-of-turn check.** The `C6b` NO-GO is an
acoustic failure: endpointing hears a pause, not a finished thought, and 39 % of speech arrived after
it had called the turn. A classifier asked "is this utterance complete, or mid-thought?" on the
transcript at each `speech_final` could end the turn early only when it is confident, leaving the
1200 ms detector — or whatever `C6c` settles on — in charge otherwise. Two candidates: Jev
([`B12`](#the-decision-layer--b12-jev-experimental)), and LiveKit's multilingual turn detector (local
CPU, < 500 MB, ~50–160 ms per turn, 14 languages including ru but **not uk**, docs read 2026-09-24),
which ships as a LiveKit Agents plugin and so belongs to [`F7`](#longer-horizon-backlog) rather than
to this lane. Gated on `C6c`'s sweep, so the gain is judged against the tuned value rather than
300 ms, and on `M9`'s latency — a check slower than the silence it replaces is a loss. The shadow
counters already say which turns had a premature `speech_final`, which is half an evaluation set; the
other half — the transcript as it stood at that `speech_final` — is not stored today and would have to
be captured in shadow first.

**`C6a` built 2026-08-06 — and it ships dark.** The adapter and the transport are in; nothing is
routed to them yet.

- **Transport.** `GET /ai/transcribe/stream` on the *existing* Fastify app via `@fastify/websocket`,
  not a second listener. That choice is load-bearing rather than cosmetic: @fastify/websocket runs the
  full hook chain on the **upgrade** request, so `authPlugin`/`tenantPlugin` resolve the Better Auth
  cookie exactly as on every other route — no second auth path, no token in the browser — and Caddy
  needs no new block, because `reverse_proxy` passes upgrades through as-is. Verified under Bun before
  anything was written on top of it.
- **Provider.** `deepgram` is a fifth credential slot (migration `0019`, `base_url` NULL like
  Cartesia — the endpoint lives in config so a key rotation never restates it) on a new adapter
  implementing **both** seams: prerecorded REST behind the existing `transcribe`, and the socket
  behind the new `transcribeStream`. `AI_TRANSCRIPTION_PROVIDER` moves both together, deliberately:
  one provider per capability is what keeps "which source served this turn" answerable.
- **The `sttSource` field is the point, not a detail.** `usage_events.metadata.sttSource`
  (`batch` | `deepgram-stream`) is now written on **both** paths, plus `firstFinalMs` and
  `speechFinalLagMs` on the streaming one. Until now nothing recorded which source served a turn — which is exactly why
  [§1](measurements.md#1-locked-baselines-2026-07-19) has to label its own STT baseline "fallback
  path" and why `M7`'s cost delta was unanswerable.
- **Inert until switched on**, the same shape as `E13`'s empty credential slot: `AI_STT_STREAMING_ENABLED`
  (default **false**). With it off no socket survives and the route refuses the upgrade, so the Train
  turn keeps MediaRecorder → `/ai/transcribe` byte for byte. A frontend test pins that. It was also
  gated per tenant at first; **that opt-in was inverted on 2026-08-11** — it had reached one prod
  tenant of four, the flag is SQL-only, and the capability is service-wide, so an opt-in default
  stranded every new tenant on the batch path. `settings.features.streamingStt` now only matters set
  to `false`, as a per-tenant hold-back.
- **Failure is not fatal, by construction.** A dead socket resolves the client's `finalize()` with an
  empty string, which means "no pre-transcript", which drops the turn onto the recorded blob and
  `/ai/transcribe`. The turn survives; it just costs today's latency. That is also why the blob is
  still assembled on the streaming path.

**Two things `C6a` did not do, on purpose.** Web Speech, the 1200 ms silence detector,
`useWhisperInterim` and `hold` mode are all untouched — that is `C6b`, and the sequencing note above
holds it until `C6c` has a measured false-cut rate. And the audio format is the **existing**
MediaRecorder `webm;codecs=opus` timeslice forwarded verbatim (Deepgram auto-detects containerized
audio, so no `encoding` param and no new capture graph). Raw `linear16` over an AudioWorklet is the
alternative if cluster-boundary buffering shows up in `C6c`'s numbers — recorded here so it is a
measured decision later rather than a rebuild.

**What is verified, and what is not.** There is no Deepgram account yet, so the provider leg was
driven end to end against `gateway/scripts/deepgram-stub.ts`, which speaks the real frame shapes:
URL construction (no `encoding`), header auth, pre-handshake audio buffering, the `CloseStream`
half-close and the event mapping all hold. What that cannot cover is transcription itself — accuracy
in en/de/ru/uk, and every latency figure. `P2-C6a` therefore stays open; see its row for the split.

**The first live call found three defects — fixed 2026-08-07.** A key was entered and the branch went
to staging; three turns produced one usable streamed transcript. What the stub could not have caught:

1. **The browser dropped audio recorded before the handshake.** `useSttStream.sendChunk` returned
   early unless the socket was already `OPEN`, and the socket is opened one statement before
   `recorder.start(100)` — so chunk 0, the one carrying the **WebM EBML header**, routinely lost the
   race. Deepgram then cannot decode the container and returns empty results for the whole turn. Two
   of three turns transcribed nothing this way and silently fell back to `POST /ai/transcribe`,
   paying for the turn twice. Byte accounting proved it: 35 061 B reached the gateway of a 36 189 B
   blob. The gateway's provider client had buffered pre-handshake chunks since day one; the browser
   side had not, and the test suite asserted the broken behaviour on the reasoning that the
   gateway-side buffer covered it — it cannot cover a chunk that never left the browser.
2. **The half-close overtook the last chunk.** `stopRecording` sent `stop` before `recorder.stop()`,
   which is what makes MediaRecorder emit its final `dataavailable`. By then the gateway had written
   `CloseStream` and `deepgram-ws.ts` discards audio after that, so the end of every utterance was
   thrown away — precisely what half-closing exists to prevent.
3. **`speechFinalMs` measured the wrong thing.** It was wall clock from session start to the first
   final of any kind, presented as end-of-speech → transcript. Its 5 256 ms reading was a rep pausing
   mid-sentence, not latency.

The fix is one ordered outbound queue in `useSttStream` carrying audio *and* control frames (so
neither can overtake the other), the half-close moved into `onstop`, and the metric recomputed against
Deepgram's own audio timeline (`start + duration` on `Results`) as `speechFinalLagMs`, alongside an
honestly-named `firstFinalMs`. The stub now fails loudly when the first binary frame lacks the EBML
header, which is the only signal the real API gives for defect 1 short of an empty transcript.

**A fourth defect, found by the re-run the same day.** With the client fixed, 5 of 6 turns streamed
cleanly and `speechFinalLagMs` came back at 10–425 ms — inside the ≤ 400 ms target at p50. One turn
still transcribed nothing, and it was **the first turn of the call**: the gateway's own
`if (!session) return` dropped audio arriving between the `start` frame and the provider session
existing, and opening that session resolves credentials — a DB read plus a decrypt on a cache miss.
The logs put `AI provider credentials resolved / deepgram / env` at 11:24:19.788, and the only turn
that lost its first chunk was the only one that paid that lookup; every later turn was served from
the 5-minute cache. The byte delta was 1128 B again — one chunk. Fixed with `PendingAudioRelay`,
which also holds an early `stop` (half-closing a session that does not exist yet stranded the turn
until the client's finalize timeout).

That makes **three layers that each needed the same buffer**: `useSttStream` until the uplink opens,
`PendingAudioRelay` until credentials resolve, `deepgram-ws.ts` until the provider socket opens. Any
new hop in an audio path needs this by default — the general shape is that **a stream handed to an
async setup step must be held, never dropped**, because the first chunk is the one carrying the
container header.

The other lesson generalises past C6a: **a fallback designed to be silent hides the thing it falls
back from.** Nothing in the UI, the logs or the health check said the uplink was failing — only the
paired `batch`/`deepgram-stream` rows in `usage_events` did, and only because `C6` had added
`sttSource` for a different reason.

**The first socket-kill test found four more — fixed 2026-08-18.** `P2-C6a` owes a "kill the socket
mid-utterance" leg, and running it against prod produced three reports. Each traced to a different
defect, and the first is the one that matters:

1. **A truncated transcript was submitted as if it were the whole turn.** `finalize()` resolved a
   bare string, but `settle()` is reached from five places and only one of them — the gateway's
   `done` frame — means the provider flushed. `useAudioRecorder` put that string straight into
   `transcriptionResult`, and `useStreamingTurn` gives a non-empty `preTranscript` unconditional
   priority over the recorded blob. So a stream cut mid-utterance yielded a *prefix* of the sentence
   and the prospect answered it. **This is the failure mode the whole "failure is not fatal" design
   was supposed to exclude, and it was worse than an outage: nothing in the UI or the telemetry said
   the turn had been cut.** `finalize()` now resolves `{ text, complete }` and only `complete` may
   speak for a turn.
2. **A wedged socket was indistinguishable from a healthy one.** A dropped connection does not close
   an established WebSocket: `readyState` stays `OPEN`, `send()` keeps succeeding, and frames pile up
   in `bufferedAmount` forever. There was no liveness signal of any kind, so the client streamed into
   a black hole for the rest of the turn. Now `flush()` reads `bufferedAmount` and fails the stream
   past 128 kB — about eight seconds of undelivered audio, which a healthy uplink never reaches.
3. **The fallback transcription was fire-once.** With the uplink dead, `POST /ai/transcribe` is the
   only remaining copy of the turn, and a single attempt meant a three-second connectivity drop lost
   it outright. It now waits for `online` (capped at 10 s) and retries a network-level failure twice
   — and only a network-level one: a gateway that answered is a verdict, not a dropped packet.
4. **`auto` mode never recorded the first word — and the 2026-08-10 "fix" was a misdiagnosis.** That
   change made the microphone persistent, blaming `getUserMedia` latency. Real term, wrong one: in
   `auto` mode `startRecording` had exactly one caller, `handleBargeIn`, and `useBargeIn` fires only
   after six consecutive frames above `thresholdRms: 0.06`, resetting on any frame below. A soft
   onset never clears that bar — "I" in "I mean" is quiet, "mean" is loud — so the recorder started
   at the loud syllable and prod read "Mean, firstly". **Every auto-mode turn ever recorded is
   affected, which is why the de/ru/uk accuracy verdicts could not be judged before this.** Capture
   is now *armed* when the turn becomes the rep's and *committed* when barge-in fires; the held
   pre-roll is replayed into the uplink chunk 0 first, so no WebM splicing is involved and the
   detector is out of the audio path entirely.

The generalisable lesson this time: **a fallback needs a signal that says whether it should run, not
just a value that might be empty.** Defect 1 existed because "" and "half the sentence" took the same
path out of the same function; every other layer downstream was correct and had nothing to go on.

**Noted for `C6b`, then closed 2026-08-18.** Every turn also posted one ~1 s clip to `/ai/transcribe`
around the 1200 ms mark: `useWhisperInterim` renders interim text until Web Speech reports itself
working. With the uplink live that is redundant — the socket already streams interims — and once
`AI_TRANSCRIPTION_PROVIDER=deepgram` moved both seams it was a billed prerecorded call per turn. It
went when the uplink took over the live transcript (below), which needed the same predicate anyway.

**The live transcript came from the wrong recogniser — fixed 2026-08-18.** `useSttStream` was
constructed with no `onInterim`, so Deepgram's interim frames crossed the wire and were discarded;
what drew the screen was Web Speech. That lost on both axes by construction. It starts in
`commitRecording`, i.e. after barge-in fires — measured at 80 ms *after* the first word on a turn
where the rep answers instantly — so it never hears the onset the uplink already holds in its
pre-roll. And it receives only `lang`, never the `keyterm` list, so it mangles exactly the persona and
product names keyterms exist for. The symptom was reported as "the first word is eaten", and the
telling detail that separated it from the earlier capture defects came from the rep: **the word is
missing only while speaking, and present in the final transcript.** Precedence is keyed on
`sttStream.isActive()`, not on who spoke last, so a socket that dies mid-turn returns the screen to
the local recognisers rather than freezing it — and with streaming off nothing changes at all.

**This was not `C6b`, though it looked adjacent.** `C6b`'s hold is about *who ends the turn*: deleting
the silence detector hands that to endpointing, which at 300 ms would cut 65 % of turns. Who draws the
preview is a separate question with no bearing on the false-cut rate, and conflating the two would
have parked a one-file fix behind a measurement it does not depend on.

**Validation — corrected 2026-08-10.** `stt-sweep.js` cannot be used for the "after". It drives
`POST /ai/transcribe`, so re-running it now compares batch-OpenAI with batch-Deepgram and says
nothing about the uplink; the batch path survives only as the fallback. The streaming term is
`usage_events.metadata.speechFinalLagMs`, recorded on every turn, so the "after" is a query over real
Train turns at ≈ 5/15/30/45 s of speech, `n ≥ 5` per bucket. The old model below is kept because it is
what the fallback still costs and what the saving is quoted against.

Re-run `stt-sweep.js` at the same four lengths, `n ≥ 5`, and compare **both** numbers
against 26.6 ms/s and 810 ms. Flattening the slope while leaving the intercept intact is a near-miss,
not a win. Add a third check the old framing did not need: **end-of-speech → transcript available**
must land ≤ 400 ms, which is the term that replaces the 1200 ms detector — now readable directly as
`usage_events.metadata.speechFinalLagMs` rather than needing a bespoke probe. Read it only from rows
written after 2026-08-07: before that the field was `speechFinalMs` and measured wall clock from
session start, so a rep who paused mid-sentence logged the pause as latency.

### B8 — The chat system prompt is not cache-prefix friendly

**Evidence.** Chat TTFT 1612–2202 ms dominates the chain
([§4.1](measurements.md#41-from-the-chat-request--production-2026-07-31)); prompt-shape figures in
[§7](measurements.md#7-prompt-shape-the-b8-pre-check).

**Root cause — confirmed with figures.** `buildChatPromptParts`
(`gateway/src/services/train-prompt-builder.ts:52`) returns four parts:

```
[ system: buildBaseSystemPrompt(...)     ← chat_system, interpolated
, ...history
, system: warmthNote                     ← per-turn, sits after history
, user:   userMessage ]
```

Provider-side automatic prompt caching keys on an **identical leading prefix**. The first placeholder
sits at **character 8 of 10 252**, so today's cacheable prefix is about **two tokens**, while ~2 400
tokens of genuinely static rules sit behind a persona header that changes every call. (Note: the
per-turn warmth note is a *second* `system` message that sits after history, so it does not affect the
prefix — that was fixed back in Phase 1. And `difficultyLabel` is never substituted into the template;
it only selects the `chat_matrix_*` key.)

**The prompt is twice the size this item was scoped against.** `§7` measured the *template* —
10 252 chars ≈ 2 560 tokens. But `{{difficultyPrompt}}` at offset 9974 is replaced by a matrix cell of
**6.7–16.1 KB**, so the prompt that actually reaches the model is **4 382–6 742 tokens, median 4 867**
([§7](measurements.md#7-prompt-shape-the-b8-pre-check), recount 2026-08-04). That is more cacheable
material than assumed, and it changes the shape of the fix.

**Proposed fix — four blocks by change frequency, not two.** The two-block split this item originally
proposed leaves the matrix cell — the single largest block — inside the variable half, which throws
away most of the available prefix. Order the system content by how often each part changes:

| Order | Block | Distinct values | Shared across |
|---|---|---|---|
| 1 | Static rules, output contract, warmth semantics (chars 230–9974) | 1 | all Train traffic, all tenants |
| 2 | `{{difficultyPrompt}}` matrix cell | 15 (5 call types × 3 difficulties) | every call of that cell |
| 3 | `{{personalityNote}}` overlay | 5 | every call with that personality |
| 4 | Persona identity, campaign context | unbounded | one call |

Blocks 1–3 are a stable prefix for any two calls sharing a cell and personality — **roughly 80–95 % of
the prompt**, against the ~2 400 tokens (under half) the two-block split would have reached.

> **Scoped down, 2026-08-05.** That 80–95 % is a share of *one system prompt*, not of a call's input
> tokens, and the two are not the same thing.
> [§7.4](measurements.md#74-two-caches-not-one--which-one-b8-buys) separates them: within a call the
> prompt is already byte-identical turn over turn, so **≈ 94 % of a 20-turn call's input may already
> be cached automatically, with no change to this item**. Re-ordering the blocks buys the remaining
> **≈ 4 %** — the first turn of each call, shared across calls. Worth having, and it also cuts turn-1
> prefill latency, but this is an M-sized win on a 4 % base, not the L-sized one the item was written
> against. **`M2` reports which of the two caches is live before any of this is built.**

> **Scoped down again, 2026-08-05 — `M2` answered, and the 4 % is not the right number either.**
> [§7.5](measurements.md#75-m2--cached-and-reasoning-tokens-measured-2026-08-05), `n = 40` on
> production. Cache A is confirmed live and automatic (93–98 % of input from turn 2 on), so the
> paragraph above is right that this item cannot touch it. But cache B is **not** a flat 4 %: it is
> **0 % for a prefix the provider has not seen and ~100 % for one it has**, and the default Train path
> repeats its prefix — `openers.ts` fixes the prospect name per (language × gender) and the setup
> screen defaults `title`/`company` to `VP of Sales`/`Prospect Corp`. A default-persona call in a
> repeated matrix cell **already gets cache B in full, and `B8` would buy it nothing.**
>
> **What is left of this item:** calls whose persona or matrix cell is novel, where re-ordering would
> move block 1 (~2 436 tokens) from uncached to cached. **Severity drops to `low` and the blocker
> changes.** It is no longer gated on `M2`; it is gated on **the share of production calls that carry a
> novel prefix**, which is one `usage_events` query away now that `cachedTokensIn` is recorded —
> filed as **`M8`** in [Open measurements](#open-measurements). Do not build `B8` before `M8`: if that
> share is small, this item closes.

> **`M8` answered 2026-08-18 — the gate returns a build, and the paragraph above is withdrawn.**
> [§7.6](measurements.md#76-m8--the-share-of-production-calls-with-a-novel-prefix-measured-2026-08-18),
> n = 18 production calls. **88.9 % carry a novel prefix; 17 of 18 open with `cachedTokensIn = 0`.**
> The "default persona repeats" assumption holds only for someone who presses Start without filling in
> the setup screen — real use fills it in, because in Train **the persona is the prospect** and a rep
> runs a different one every call. One internal user's 4 calls used one language and 4 different
> personas.
>
> **So this item is a build**, and a small one: `chat_system.md` lines 7–12 (`{{name}}`, `{{title}}`,
> `{{company}}`, `{{callType}}`, `{{language}}`, `{{personalityNote}}`) move to the tail beside
> `{{difficultyPrompt}}`. A prompt-file edit in `sdr_rp_prompts`, no gateway change. The payout is
> **turn-1 latency, not cost**: block 1 (~2 436 tokens) goes from structurally uncacheable — today the
> rendered prompt opens on `{{name}}`, leaving a 2-token prefix against the provider's 1 024-token
> minimum — to cached, roughly 44 % of a ~5 500-token turn-1 input. Severity stays `low`; the risk to
> watch is persona adherence, since the prompt currently opens by asserting the identity. `P2-B8`'s
> scorecard, not the token count, decides whether it ships. Still sequenced behind `B10` — caching is
> engine-dependent.

**Two placement rules follow, and they outlive the split** ([§7.4](measurements.md#74-two-caches-not-one--which-one-b8-buys)):

1. **Per-call** content goes in block 4 — already the design.
2. **Per-turn content must never enter the system message.** History is appended after it, so a
   system message that differs each turn diverges the prefix *ahead of history* and forfeits the
   ≈ 94 %, not the ≈ 4 %. Today's warmth note is correct precisely because it is a second `system`
   message placed after history. Anything added later that varies within a call — an evolving
   `SESSION STATE`, a per-turn hint, a retrieved snippet — belongs in that same tail position.

**Engine-dependent, so `B10` sequences first.** This whole item pays out only if the provider does
automatic prefix caching. On Cerebras that is true for `gpt-oss-120b` and **false for
`gemma-4-31b`** — and Cerebras bills cached tokens at the full input rate regardless, so there the
payout is latency only, never cost. Confirm the engine before building.

**Take `B4` in the same pass.** The four blocks above are the *system* prompt only; history is appended
after it and is **capped by nothing**, so input tokens grow linearly with call length and a 20-turn
call carries roughly 7 300 input tokens by its last turn ([§7.2](measurements.md#72-the-rendered-prompt--what-the-model-actually-receives)).
A stable prefix in front of an unbounded suffix still leaves the suffix growing. `B4` (cap history at
~16 turns plus a short generated summary of the call opening) is listed in the
[backlog](#longer-horizon-backlog) and is the natural other half of this work — and on any per-token
engine from `B10` it stops being an optimisation and becomes a unit-economics precondition.

**How `B4` caps matters more than that it caps.** A *sliding* window — drop the oldest message every
turn once the cap is reached — rewrites the prefix immediately after the system prompt on **every**
turn, so it forfeits cache A's history portion permanently, which is the ≈ 94 % term of
[§7.4](measurements.md#74-two-caches-not-one--which-one-b8-buys). Dropping in **chunks** (over the
cap → discard the oldest half at once) takes the same miss once every several turns instead. The
generated summary has the same property: regenerate it per turn and it behaves like a sliding window;
write it once when the window slides and it does not. Two implementations of one backlog line, with
most of `B8`'s value sitting between them.

**The risk this carries is larger than a re-ordering, and larger than first assessed.** The identity
line is currently the *first* thing the model reads ("You are {{name}}, {{title}} at {{company}}…").
The four-block split moves it behind **4 200–6 500 tokens** — rules *and* the matrix cell *and* the
personality overlay — not the ~2 400 the two-block version assumed. For a roleplay prompt that is a
behavioural change, and the trailing `{{name}}` at char 10 167 has to be reconciled with wherever
identity ends up. Treat "no behaviour change" as a hypothesis the harness must falsify, not as a
given, and check persona identity fidelity explicitly (`R3`).

**Prerequisites.** Splitting the `chat_system` key in the **`sdr_rp_prompts`** repo plus a
`prompt-contract.ts` change — and per the root `CLAUDE.md` the **contract ships first**
(`promptContractHash` is pre-flighted at deploy). `chat_matrix_*` / `chat_personality_*` carry the
`noPlaceholders` contract rule, so the split must not move a placeholder into a position where those
substituted bodies get rescanned. Per [AGENTS.md](AGENTS.md#3-testing-required-not-optional) this is a
prompt change and is **gated by a train-eval harness run before it ships**.

**Validation.**
1. ~~Count tokens~~ — **re-done 2026-08-04**
   ([§7.2](measurements.md#72-the-rendered-prompt--what-the-model-actually-receives)): **4 382–6 742
   tokens rendered, median 4 867**. The earlier "~2 560 tokens, threshold cleared" entry measured the
   *template* and was wrong by 1.9 ×; it is the reason this item was scoped as a two-block split.
   Re-run against the live `promptsVersion` before building — prompts deploy independently.
2. Confirm the provider actually reports cache reads: cached-token counts in the response usage
   metadata must rise from ~0. **If they do not rise, stop** — the rest of the task is worthless. This
   is `M2`.
3. Measure TTFT p50 over `n ≥ 20` turns before and after: same model, same scenario mix, same time of day.
4. Harness scorecard against the 06-01 baseline (the 07-31 run is n = 2 and cannot serve): 0
   cooperative breaks, 0 fake-call breaks, 0 warmth-flat, 0 leakage — and specifically check persona
   identity fidelity (right name, no drift), since that is what the re-ordering puts at risk.

### C1e — The filler has no off switch, so no clean latency figure exists

**Severity** medium · **Size** S · **Test ID** `P2-C1e`

**Evidence.** The filler is seeded before transcription (`useStreamingTurn.ts:146-150`, re-read
2026-09-24; `useFillerAudio` is enabled by call state alone, `TrainPage.tsx:216-217`) on every
turn, and nothing can disable it. Every end-to-end number this strategy holds is therefore either
measured with audio deliberately covering the gap, or measured on a probe path that bypasses the UI
entirely — never the real client with the mask removed.

**Why it blocks `C1c`.** `C1c`'s whole job is to size a filler against a gap. Sizing it against a gap
you can only observe *through* the filler is circular, and the 07-18 "≈ 17 ms to first audible sound"
figure measures the filler's own start, not the silence behind it.

**It now also blocks an A/B test (2026-09-24).** The owner wants the filler switchable for the same
A/B tests as Jev ([`E15·ab`](#decisions-already-made)). `P2-C1a` — reps judging the gap with and
without the filler — has been pending since 2026-07-18 for exactly this reason, and once `B12c`/`A9`
change what follows the filler, its effect and theirs can only be separated if every call records
which arm it was in.

**Proposed fix — re-scoped 2026-09-24: delivered by
[`E15`](#e15--ab-switches-for-jev-and-the-filler-bank-pinned-per-call), not by a flag of its own.**
The filler becomes `E15`'s `fillers` key (`settings.experiments.fillers`, default `on`), replacing the
`settings.features.trainFillers` flag first proposed here — one knob per feature, serving both the
clean measurement and the A/B test. The call-session start response tells the client its arm; off
means `useFillerAudio` seeds nothing and issues no `GET /ai/filler`. It depends on nothing, so it
need not wait for its slot behind `B8`. **Built 2026-09-24 as `E15` step 1** — see that item for what
exists and what was verified.

Per-tenant rather than env, deliberately: it makes the measurement reproducible on **staging and
production** on a test tenant without a PM2 restart or a redeploy, and it doubles as the kill switch
for `R4` — the risk that `C1c`'s filler starts overrunning the reply once `C7`/`C6` close the gap.

**Validation.** With the `fillers` arm off: zero `GET /ai/filler` on a call start, and the call still
runs end to end. Then the two measurements it exists for — `P3-E2E` (clean latency) and `P2-C1a`
(perception A/B, on a per-call share).

### C1c — The filler covers a fifth to a third of the silence it masks

**Evidence.** [measurements.md §5](measurements.md#5-filler-coverage). Clips are 0.70–1.10 s, the
1200 ms cap never binds, and the chain the filler is seeded to cover runs 2.7–4.9 s (the from-submit
chain — the 1200 ms endpointing happens *before* the filler is seeded and is `C6`'s, not `C1c`'s,
per [§5](measurements.md#5-filler-coverage)) — leaving
≈ 1.6–4.2 s uncovered.

**Proposed fix**, cheapest first:

1. **Queue a second (and third) filler** from the same warmth bucket when the first ends and no real
   slot is ready. The bank already holds 3 variants per bucket and rotation exists.
2. **Hold a low "line noise" bed** under the whole gap, faded out when the reply starts. Covers an
   arbitrary gap length with one asset.
3. Lengthen the generated clips toward ~2 s.

> **Sequencing warning — read before picking option 3.** `C1c` and the latency work pull in opposite
> directions: `B8` and `C6` exist to *shrink* the very gap `C1c` is padding. A 2 s clip sized against
> today's gap becomes an overrun the moment TTFT drops by a second, and overrunning the reply is
> precisely the failure `FILLER_MAX_MS` was added to prevent. **Prefer options 1 or 2**, which adapt
> to whatever the gap turns out to be, and re-derive the target after the rest of the wave lands.

**Validation.** Instrument the client for `fillerEndedAt` → `firstRealAudioAt`; require the p50
uncovered gap to be **≤ 200 ms** over `n ≥ 10` turns. Guard the opposite failure too: assert
`fillerEndedAt ≤ firstRealAudioAt` on **every** turn, not just at p50.

### D3 — Prospect text renders before its audio

**Evidence.** Text lead **419–647 ms** with a healthy engine, and these are best cases (4-token first
sentences; mid-call first sentences run 47–94 characters).

**Root cause — structural, not a defect.** `useStreamingTurn` calls `setStreamingContent` on **every
token** (`useStreamingTurn.ts:65`) while `ttsQueue.enqueue` fires only once `splitIntoSentences` sees a
**completed** sentence (`:70`). Text is therefore always ahead by (time to finish the first sentence) +
(TTS TTFB), and the lead grows with sentence length.

**Proposed fix — product decision required.** In ascending effort:

1. Render not-yet-spoken text dimmed; reveal fully as each sentence starts playing. Cheap.
2. Reveal text sentence-by-sentence in step with playback — the queue already knows when a slot starts.
   Best fidelity to a real call. **Recommended**, with 1 as an interim.
3. Withhold the bubble until first audio. Simplest, but penalises users who read rather than listen.

**The decision to put to the product owner, in one line:** *is Train a call simulator (the rep should
only know what they have heard) or a coached transcript (reading ahead is a feature)?* Option 2 answers
"call simulator", option 3 answers it harder, option 1 refuses to answer.

> **Decided 2026-08-05 (`D3·mode`): option 2, plus a visibility toggle.** Both readings are legitimate
> for different users, so the answer is a switch rather than a removal. Three things ship with it.

**1. Reveal in step with playback.** `useTtsQueue` already knows when a slot starts, so the hook is a
subscription, not new machinery. **Two safety details decide whether this is shippable:**

- **Text must never be hostage to audio.** If a slot errors, falls back to `/ai/tts`, or is muted, the
  sentence still has to appear — otherwise a TTS outage becomes a blank screen and the call looks
  frozen. Render on `slot started` **or** a timeout, whichever comes first.
- **Nothing gets faster.** This drives the `D3` metric to ~0 by construction without touching latency;
  it removes a *perception* defect. Do not let the improved number read as a latency win in a report.

**2. The toggle is finer-grained than "transcript on/off".** Two different texts are on screen and only
one of them is the defect:

- the **prospect's** reply — the read-ahead problem, and what the switch hides;
- the rep's **own interim transcript** — mic-and-STT confirmation, no read-ahead at all. Under
  `auto`-only there is no held button either, so this is the **only** evidence the rep has that they
  are being heard. Hiding it is a different and larger risk; keep it, or replace it with an explicit
  "I hear you" state in the cue below.

**3. A non-text liveness cue** — an animated glow on the prospect avatar. `SpeakingIndicator` today has
exactly two states, `user` and `prospect`, so the 3.9–6.1 s gap between them renders as **both chips
inactive**, i.e. indistinguishable from a dead call. The missing third state — *thinking* — is already
computed as `isProcessingState` (`ActiveCallScreen.tsx:70-80`) and merely rendered as words. Drive the
cue from that same flag and from the filler-audio state (`B6.1a`), so the visual and the audio cannot
disagree about whether the prospect is thinking.

**Consequence — filler audio stops being optional.** With the prospect's text hidden, audio is the only
proof the call is alive. `C1c` ("the filler covers a fifth to a third of the silence") moves from an
improvement to a requirement, and `C1e`'s off switch stays a *measurement* tool, not a product state.

**Validation.** Instrument `textShownAt` and `audioStartedAt` per sentence; require |lead| ≤ 150 ms at
p50. Use `pipeline-probe.js` **in its mid-call mode** so the first sentence is representative — the
default `turnIndex: 0` path always elicits a short opener and under-reports the lead.

### C5 — Cold Cartesia WebSocket costs ≈ 450 ms on the first sentence

**Evidence.** First matrix cell 583 ms vs 124–206 ms once warm. `AI_CARTESIA_WS_IDLE_CLOSE_MS` defaults
to 60 000 ms, so on low-traffic production the socket is essentially always cold when a call starts.

**Proposed fix.** Pre-warm the socket in `POST /ai/call-session/start` when the reservation pins
`cartesia`. Preferred over simply raising the idle-close window, which holds connections open for no
traffic.

**Applies only if streaming is ever enabled** — REST does not use the WebSocket. **If `F2·hold` is
never lifted, close this as "not applicable" rather than leaving it open forever.**

**Validation.** Compare first-sentence TTFB on a freshly started call, `n ≥ 10`, cold vs pre-warmed;
expect the first sentence to land in the warm band (≈ 124–206 ms). Confirm no socket leak: idle close
still fires when a reserved call never synthesizes anything, and a burst of reservations does not
exceed the concurrent-stream cap Phase E exists to respect.

---

## Standalone — do not wait for a wave

These block measurement or carry live risk, and none depends on Wave 2.

### E10 — Call completions almost never land

**Severity** medium · **Size** M · **Test ID** `P3-E10`

**Evidence.** [measurements.md §9.2](measurements.md#92-call-completions-m5-2026-08-01): over 30 days,
1146 `call_turn` events of which only **4** are completions, and **zero** carry `abandoned` or
`durationMs`.

**Root cause hypothesis (unverified).** The completion event is written only when the client sends a
`usage` payload (`gateway/src/routes/ai/call-sessions.ts:281`); in practice that payload almost never
arrives. Whether the client omits it, fails to reach the route, or the call is usually ended by closing
the tab has not been traced.

**Why it matters beyond one metric.** `abandoned`, `durationMs`, `mode`, `hintCount` and
`bargeInCount` are the *only* per-call telemetry the platform has. With completions missing, call
duration, mode split and barge-in rate are all unmeasurable — and `E7`'s regression watch had to be
struck from its validation because there was nothing to count.

**Proposed fix.** **Trace the client path first**; the fix is worthless before the cause is known. If
it is a lost beacon on tab close, `navigator.sendBeacon` is the standard answer.

**Shipped 2026-08-20 (`fe970a3`) — as part of removing call resume, not as a trace of this item.**
The client path was read rather than traced: there was no `beforeunload`, no `pagehide` and no
beacon anywhere, so a closed tab could never reach `POST /ai/call-session/complete`. That makes the
third branch of the hypothesis above ("the call is usually ended by closing the tab") the only one
consistent with the code, and it is now acted on: `useReleaseOnUnload` fires `navigator.sendBeacon`
at `pagehide` to a new `POST /ai/call-session/release`, which emits the `call_turn` completion with
`abandoned: true` and frees the HD channel in the same moment.

Two caveats, both load-bearing:

- **The other two branches were never ruled out.** If the client also omits the payload for reasons
  unrelated to unload, this fixes only part of the gap, and the week-long count is what will say so.
- **The beacon has never run outside jsdom with `sendBeacon` mocked.** It rests on `text/plain`
  escaping the CORS preflight cross-origin and on the request surviving page teardown. Both are
  standard, neither is verified here, and if either is wrong the failure is silent — the row stays
  `active` and the TTL cleans up exactly as before.

**Validation.** Unchanged and still open: completion count over a week ≈ number of `call_sessions`
rows started, and a deliberate mid-call tab close still produces a completion. Do the tab-close leg
first — it is a minute's work and it gates whether the week-long count means anything.

### E11 — The HD concurrency cap is 15 regardless of tier

**Severity** medium · **Size** S (one env variable, once the tier is confirmed) · **Test ID** `P3-E11`

**Evidence.** [measurements.md §9.3](measurements.md#93-hd-concurrency-2026-08-01). No tenant override,
`AI_HD_AUDIO_DEFAULT_CONCURRENCY` unset → the default 15 applies, which is the Cartesia **Scale** tier
figure. The production credential is a **free-tier key**, whose real limit is lower.

**Consequence.** Admission control believes it has 15 channels and hands out HD to calls the provider
will refuse. Past the real cap Cartesia rejects the stream: before `E6` that was an HTTP 500 on the
streaming path; it now degrades to Standard and, thanks to `E8`'s alert, is finally visible. The cap is
a quality boundary, so an over-large cap does not overspend — it silently downgrades whichever reps are
past it, which is exactly the class of fault `E8` was about.

**Proposed fix.** Confirm the account's tier and set `AI_HD_AUDIO_DEFAULT_CONCURRENCY` to its real limit.

**Validation.** Re-run the force-overflow test (`P3-E1`) against the corrected cap: the call past the
cap pins Standard rather than failing, and no `fellBack` events appear at the boundary.

### ~~R8 — Merge the prompt-contract change to `main`~~ — RESOLVED 2026-08-04

`gateway/src/lib/prompt-contract.ts` on `main` now carries `sequences_system: vars ['tenantContext']`
and `sequences_user_template: vars ['context', 'sequenceLength']`, with a comment recording why they
were declared ahead of the route change. The hashes no longer diverge and **`B8` is no longer blocked
by it.**

**Two claims this item made were wrong and are retracted**, because both survive in other files and
would mislead a future cleanup:

1. **`sequences_system` / `sequences_user_template` are not dead code.**
   `routes/ai/sequences.ts:152,178` interpolates both at request time — since `a5ccf31`
   (2026-07-29), which *predates* this item being written. The route stopped building its prompts in
   TypeScript; the roadmap did not notice.
2. **The blast radius was never "two dead prompts".** Because the route reads them, a rejected bundle
   takes sequence generation down with it, not just the other 40 prompts.

Follow-up, filed as part of [`E12`](#e12--dead-code-and-stale-claims-a-swept-inventory): the same
false claim survives as a code comment at `gateway/src/lib/prompt-keys.ts:62` ("dead: routes/ai/
sequences.ts builds its prompt in code and never reads these"). That comment is now the most dangerous
copy of it, since it sits next to the keys someone would delete.

### B9 — `temperature` is silently dropped, so replies are less varied than intended

**Severity** medium · **Size** S · **Test ID** `P15-B9`

**Evidence.** `routes/ai/chat.ts` asks for `temperature: 0.8` on every Train turn — deliberately, for
variety — at **both** call sites, `:72` (non-stream) and `:157` (stream).
`supportsTemperature('gpt-5.6-luna')` returns `false` (`services/ai/model-parameters.ts:1-3`), so both
adapters omit the parameter entirely and the model runs at its default.
`test/ai-model-parameters.test.ts` pins this as expected behaviour.

**Nothing here is a bug** — `gpt-5.6` genuinely rejects `temperature`. The defect is that a deliberate
product decision is discarded between layers **with no signal**: the route reads as though variety was
configured, and nobody looking at it would know otherwise. It is a plausible contributor to the
owner's "it often feels like an AI" report, since identical openings produce near-identical replies.

**Probe before fixing.** `supportsTemperature` excludes `gpt-5.6` deliberately. One probe call with
`temperature` set decides the branch: a 400 means the exclusion is right and the fix is *deletion*; a
200 means the regex is too broad and the fix is narrowing it. **Do not "fix" this by sending a
parameter the provider rejects** — that breaks every Train turn, which is the one outcome worse than
the status quo.

**Proposed fix.** Pick one and make it visible, do not leave the current silent state:
1. Drop both arguments and put the reason in a comment (honest, zero behaviour change).
2. Narrow `supportsTemperature` — only if the probe returns 200.
3. Express the variety requirement in prompt text instead, where the current engine can act on it —
   fold into `B6.1`.
4. Resolve it via `B10`. **Confirmed 2026-08-04:** `gpt-5.6-luna` does not list `temperature` among
   its supported parameters, so `supportsTemperature()` is correct and option 2 is dead — but
   `qwen3-30b-a3b-instruct-2507` accepts `temperature`, `top_p`, `top_k` and `min_p`, so on that
   candidate the two existing lines start working with no code change. **Check this before spending
   effort on 1–3.**

If the parameter starts taking effect, this becomes a model-behaviour change and is harness-gated.

**Validation.** Same opening turn × `n ≥ 10` on a fixed persona; replies must differ materially, not
just in punctuation. Run it before and after so the "before" is on record — no such measurement exists.

### B10 — Choose the Train brain engine

**Severity** medium · **Size** L (mostly evaluation) · **Test ID** `P3-B10` · **Gated on** `M7`, and
`C7` **must ship first**

**Why this is open when `B1b` closed the model question.** `B1b` closed a *quality* comparison: the
06-01 collapse modes stopped reproducing and warmth-flat turned out to be a parser bug, so neither
trigger survived. It explicitly left the other axis open — "a cheaper model for demo-plan tenants,
i.e. a unit-economics question". `B10` is that axis plus latency, which `B1b` never examined.

**Evidence.** Chat TTFT is 1380 ms p50 / 2428 ms p95 and dominates the chain. The full candidate
comparison — rate card, published latency, cache semantics, cost against *this product's* real
4867-token prompt, and the aggregator-vs-direct question — is
[§11](measurements.md#11-brain-engine-candidates-b10), re-done 2026-08-04.

**Read the framing before comparing anything.** The metric is **time to first *answer* token**, not
time to first token and not throughput. Reasoning tokens cannot be sent to TTS, so the caller hears
silence for the whole of the chain-of-thought; and because TTS consumes text sentence by sentence, a
10× output-speed gain buys ≈100 ms. Vendor headline tok/s figures matter only as the divisor that
says how fast a model burns through its own thinking. Our 1380 ms is already a first-*answer*-token
figure — the adapter streams the content channel only — so it compares directly with the right-hand
column of [§11.2](measurements.md#112-published-latency-gpt-oss-120b).

> **Shortlist reversed, 2026-08-04.** This section previously named `gpt-oss-120b` on Cerebras the
> primary candidate. Re-checked against time to first *answer* token, that recommendation was wrong
> and is withdrawn: `gpt-oss-120b` has no `reasoning_effort: none`, so it always emits
> chain-of-thought, and it reaches its first answer token in **1.66 s on Cerebras and 4.88 s on
> Groq** — against the **1.38 s we already measure**. Cerebras's 1 760 tok/s is what makes that
> survivable, not what makes it fast. The engine is dropped, not deferred.

**Candidate shortlist**, in the order `M7` should take them:

1. **`gpt-5.6-luna` with `reasoning_effort: 'none'` — which is `C7`, not a migration.** The value is
   supported on this model. If the incumbent's 1380 ms is mostly hidden reasoning, one line recovers
   it while keeping the $0.02 cached-input rate, the 1.05 M context and four languages already
   validated in production. **Measure this before any candidate**: it may remove the reason to run the
   rest of `B10`.
2. **`gemini-3.5-flash-lite`** — fastest published TTFT class among GA closed models, 10× cache
   discount, strong multilingual, $0.016 per 20-turn call with `B8`.
3. **`qwen3-30b-a3b-instruct-2507`** — the open-weight challenger that is *not* a reasoning model, so
   there is no chain-of-thought to burn. It also accepts `temperature`, which the incumbent does not
   (see [`B9`](#b9--temperature-is-silently-dropped-so-replies-are-less-varied-than-intended)), and
   the Qwen 3 line is the strongest
   open-weight family on ru/uk.
4. **`gemma-4-31b` on Cerebras — research only.** It is the one Cerebras route not gated on
   chain-of-thought (reasoning is **off by default**, enabled by opting in) at 1 850 tok/s. It stays
   research-only because Cerebras ships it "in public preview for a limited time", it is the most
   expensive candidate at $0.99/$1.49, it is excluded from Cerebras prompt caching, and its 300 RPM /
   500 K input TPM cap is ≈ 83 Train turns per minute across the whole platform. The prospect brain is
   the product's stated differentiator; it does not go on a preview model.

**Three traps.**
- **`C7` first, or the bake-off is void.** Every reasoning-capable candidate defaults to a non-zero
  effort — `gpt-oss-120b` to `medium`, and our own is unset. Measuring candidates before `C7`
  compares configurations nobody chose.
- **`B8`'s value is engine-dependent.** Cerebras supports prompt caching on `gpt-oss-120b` but not on
  `gemma-4-31b`, and **bills cached tokens at the full input rate either way — the benefit there is
  latency only, never price.** OpenAI gives 10× and Groq 50 %. Sequence `B10` before finishing `B8`,
  and treat `B4` (cap the history window) as a precondition rather than an optimisation on any
  per-token engine.
- **Cost is no longer a deciding axis; do not let it act like one.** With `B8` the incumbent costs
  ≈ $0.011 per 20-turn call against a $0.15 all-in budget ([§11.4](measurements.md#114-cost-against-our-own-prompt)).
  Every candidate except `claude-haiku-4.5` and `gemma-4-31b` lands under $0.05. Choosing on price
  optimises cents against a term worth seconds.

**Aggregator or direct.** OpenRouter passes provider prices through with no markup and charges 5.5 %
on credit purchase, adding 25–70 ms. Its **default routing sorts by price**, which for
`gpt-oss-120b` lands on the 49–235 tok/s tail of [§11.2](measurements.md#112-published-latency-gpt-oss-120b)
— actively wrong for this pipeline. Use it **for `M7`**, where one key reaches every candidate with no
per-vendor onboarding; keep the production lane **direct**. The separate question it raises — one
OpenRouter credential per tenant, minted with a spend cap, so an engine change stops being a
per-tenant key migration — is a key-ownership decision that belongs with the per-tenant-key policy,
not inside `B10`.

**Validation.** Per `M7`: full harness matrix in all four languages per candidate — ru/uk quality is
the unknown that decides this, and no open-weight model has ever been measured on it here —
`pipeline-probe.js` in mid-call mode for **time to first *answer* token** p50/p95, and cost per
20-turn call from `usage_events`. A candidate that wins on latency and loses on the 06-01 baseline
does not win.

**One thing `M7` should not expect published benchmarks to answer.** MERA (ru) and the lang-uk
leaderboard (uk) score translation, comprehension and exam accuracy. Neither scores whether a model
sounds like a person answering a cold call, and the naturalness literature on multilingual LLMs
documents fluent-but-translated-sounding output in non-English languages even at high accuracy. If
part of what users hear as "it feels like an AI" is that, it is a property of the **engine** and no
amount of `B6.x` prompt text removes it — which is the second reason the bake-off runs in all four
languages rather than in English on the assumption the rest follows. See
[§11.6](measurements.md#116-ruuk-quality--what-is-known-and-what-is-not).

### E14 — A failing Train turn showed the rep the browser's own error text, and transcription had no deadline

**Severity** medium · **Size** S · **Test ID** `P2-E14` · **Depends on** nothing

**What happened, 2026-08-09.** A rep mid-call on prod saw **"Failed to fetch"** on the call screen. The
gateway logs for that session are clean end to end: one call session 19:39:55–19:40:57 UTC, every
request 200/204, 6 transcriptions + 2 `call_turn` + 4 `tts_generated` tracked, no Caddy upstream error,
no restart, no problem report. Nothing failed server-side, which is exactly why the string is
interesting — it is the browser's own `TypeError`, raised when a `fetch` never gets a response, and it
reached the screen untranslated because two layers passed raw text straight through:
`useStreamingTurn.ts` set the session error to `err.message`, and `ActiveCallScreen.tsx` rendered
anything that was not the literal `'session.noSpeech'` verbatim.

**Why that turn was the one exposed to it.** `aiApi.transcribe()` was the only Train call that took no
`AbortSignal` — `tts`, `ttsFetch`, `ttsStream` and `chatStream` all did. So an aborted turn (that
session recorded `bargeInCount: 3`) left the multipart upload running, and when it later failed at the
network layer the rejection was a bare `TypeError`: neither an `AbortError` the turn would have
swallowed as its own, nor the `EmptyTranscriptError` sentinel, so it fell to the raw-message branch.

**The second half — no deadline on the prerecorded seam.** `routes/ai/transcribe.ts` awaited
`aiApi.transcribe()` with no timeout on either provider, so a provider that accepted the upload and
then went quiet held the route open forever. Staging shows the shape of it: two `POST /ai/transcribe`
at 19:57:44 the same day produced no completion line at all.

**Fix, 2026-08-09.** The signal is threaded into `transcribe()` like every other Train call. Every value
reaching `setSessionError` is now an i18n key — `session.networkError` for a `TypeError` (the turn was
never sent, so "check the network and speak again" is true advice) and `session.turnFailed` for
everything else, with the real message going to the console instead of the rep. `ActiveCallScreen`
translates any `session.*` value rather than special-casing one key. `AI_STT_TIMEOUT_MS` (default 15 s,
against an observed 0.6–3.0 s spread) bounds the provider call on both adapters and raises
`AI_PROVIDER_TIMEOUT`, which `plugins/error-handler.ts` already answers with **504 + a retry hint**
rather than a flat 502 — so a silent upstream reads as a retryable turn.

**Scoped deliberately to the transcription seam.** The timeout classification is *not* added to the
OpenAI adapter's shared `providerFailure`: `routes/ai/chat.ts` already re-reads timeouts through
`isProviderTimeout` downstream, and reclassifying there would change which turns `chat-resilience`
treats as fallback-worthy — a live-path behaviour change this item did not ask for.

**The general lesson.** A raw `err.message` on a user-facing surface is a latent i18n and support bug:
it is English-only, it names internal routes, and the one time it fires is the one time nobody can read
it. It also cost an investigation — the reported string existed nowhere in the logs, because it never
came from the server at all.

### E13 — Train has no provider of its own, so a Generate experiment silently re-engines live calls

**Severity** high · **Size** S · **Test ID** `P2-E13` · **Depends on** nothing

**What happened, 2026-08-04.** The `openai-compatible` credential's `base_url` was changed from
`https://api.openai.com/v1` to `https://openrouter.ai/api/v1` at 15:05 UTC, **deliberately, in order to
bake off text models for email generation**. Nobody intended to touch Train. But `AI_TEXT_PROVIDER`
selects the provider for the whole `text` **capability**, and Train chat is a text call, so the Train
call simulator — the live, customer-facing one — moved to a different vendor, a different endpoint and
a different billing account in the same edit. It was discovered a day later, by accident, while
baselining `C7`.

**Why the mental model was reasonable.** Train genuinely *is* insulated on one axis: `AI_TRAIN_MODEL`
is pinned at the call site, so the runtime text-model override in the super-admin panel does not move
it, and root `CLAUDE.md` says so explicitly ("Train and the coach report … are unaffected by design").
That sentence is about the **model**. The **provider** is shared and nothing says so. Model separate,
provider shared, is a distinction nobody should have to hold in their head while running an
experiment.

**Blast radius.** An experiment scoped to Generate can change, for every live Train call: the vendor,
the network path, the credential and the billing account, the reported model id (`gpt-5.6-luna` →
`openai/gpt-5.6-luna`), and whether `cost_usd` is reported at all. It cannot change the model, which is
what makes the change so easy to miss — Train keeps *claiming* the same model.

**Fix — the pattern already exists in this codebase.** TTS solved exactly this with
`TtsSynthesisOptions.engine` (Phase E): a per-request override resolved as
`options.engine ?? capabilityProviders.speech`, so the pinned engine beats the global setting. Mirror
it for text:

- `AI_TRAIN_TEXT_PROVIDER` in `config.ts`, empty meaning "inherit `AI_TEXT_PROVIDER`" — so the default
  behaviour is unchanged and nothing has to be set to keep working.
- `ai-api.service.ts`: `streamText` takes an explicit provider the way `generateTextWithProvider`
  already does — that seam exists on the non-stream path and is simply missing on the streaming one.
- `routes/ai/chat.ts` passes it.

**One coupling this creates, and it must be documented at the same time:** the model id format is
provider-specific. OpenRouter wants `openai/gpt-5.6-luna`, direct OpenAI rejects it. So
`AI_TRAIN_TEXT_PROVIDER` and `AI_TRAIN_MODEL` become a pair that has to move together, and getting it
wrong is a 400 on every Train turn. Note also that pinning Train to direct OpenAI **costs the cost
telemetry** — only OpenRouter reports `cost_usd`.

**Do not treat this as a decision about which provider is better.** It is about blast radius: whichever
provider Train should use, moving it must be a deliberate act, not a side effect of an unrelated
experiment.

**Built 2026-08-05.** `openai-compatible-train` is a fourth credential slot on the *same*
`OpenAiCompatibleAdapter` instance (migration `0018`), selected by `trainTextProvider()` only when the
global text provider is already Compatible — so `AI_TEXT_PROVIDER=mock` and any future direct-`openai`
global are untouched. `streamText` gained the explicit-provider twin `generateTextWithProvider` already
had. **An empty slot inherits the shared credential**, so the change is inert until someone fills it in.
Two additions make a repeat visible: `metadata.credentialSlot` (`train` | `shared`) on every
`call_turn`, and an `error`-level log when `AI_TRAIN_MODEL`'s shape does not match the slot's endpoint.
The Keys modal is now grouped by *what each credential drives*, with `inherited` as a first-class badge
state. Setup for both environments: [operations.md §2.2](operations.md#22-train-has-its-own-text-credential--setting-it-up).

**Accepted cost, stated once:** with Train on a direct-OpenAI endpoint, `cost_usd` is NULL for Train —
only OpenRouter reports a price. Train spend stops being tracked, which is the price of leaving the
aggregator and was chosen knowingly.

### E12 — Dead code and stale claims: a swept inventory

**Severity** low · **Size** M if taken as one pass, S per group · **Test ID** none (`typecheck` +
`build` green is the whole gate for the delete-only groups)

Swept 2026-08-04 across `gateway/src` and `frontend/src`, each candidate verified by symbol grep,
whole-repo case-insensitive grep, and an explicit hunt for template-literal composition. Recorded here
so it is triaged deliberately rather than found again. `E9` (`audioTier` rendered nowhere) is the
already-filed instance of group 4 — **do not duplicate it**.

| # | Group | Contents |
|---|---|---|
| 1 | **Correctness fix — do first** | **Done 2026-11-01.** `lib/prompt-keys.ts:62` comment claimed `sequences_*` are dead. It is false (see `R8` above) and sits next to the keys a cleanup would delete |
| 2 | **Delete-only, zero risk** | **Done 2026-11-01** (plus `ui/EmptyState.tsx` and `styles.ts` → `cardStyle`, `btnPrimary`, `btnSecondary`, `DARKER_BG`, `gradientBtnStyle`, found by `knip`; `SummaryView.tsx` was already gone). Whole files: `dashboard/components/FeatureCard.tsx`, `dashboard/components/StatCard.tsx`, `campaigns/components/SummaryView.tsx`. Symbols: `Spinner.tsx` → `LoadingBlock` (+ its barrel re-export), `Reveal.tsx` → `RevealGroup`, `i18n/index.ts` → `BRAND_LOWER`, `types/index.ts` → `AiResponse`, `SequenceResponse`, `prompt-contract.ts:42` → `PromptContractEntry.deprecated` |
| 3 | **Delete or adopt — a decision each** | `plugins/guards.ts:18` `requireFeature()` is unused while two sites hand-roll the same check (`routes/ai/sequences.ts:170`, `generation-evidence.service.ts:297`) — adopt it or drop it. Also `lib/prompt-validation.ts:9` `promptTextSchema`, `services/usage.service.ts:133` `getDailyUsage`, `services/auth-users.service.ts:94` `newUserId` (whose doc comment claims a caller that does not exist), `hd-channels.service.ts:224` `forgetSessionEngine` (claims "used by tests"; no test uses it) |
| 4 | **Plumbed to the client, rendered nowhere** | `ttsEngine` — computed, persisted and returned but never read by any component, the same defect as `E9` and in the **same reservation payload**; triage the two together. Then `QualitySummary.byFeature`, `reviewedBy`/`reviewedAt`, `screenshotPath`, `gateEnabled`, `likedAt`/`correctedAt` |
| 5 | **Unfinished feature, not cruft** | `capabilityApi.updateProof` + `PATCH /proof-units/:id` + `updateProofUnit` form a complete unreachable path, because `ProofLibrary.tsx:87` omits `update` and `helpers.ts:73` hides the edit button on that basis. **Product decision — finish it or remove all three**, don't delete one end |
| 6 | **Schema, needs a migration** | Insert-only columns: `message_briefs.{owner_fit,capability_fit,proof_fit,allowed_sequence_length}` (a redundant second copy of what `usage_events.metadata` already carries), `generation_feedback.{variant_index,generated_email_id,corrected_text}` (the second has an index nothing queries), `generated_emails.corrected_by`. Never-written-at-all: `tenant_capabilities.source_context_version`. Pre-migration leftovers: `tenant_ai_keys.{openai_key_enc,chat_base_url,chat_api_key_enc}` |
| 7 | **Blocked on group 3** | `usage_events.ai_model` is written but readable only through `GET /usage/events`, which has no client. It becomes live again the moment anyone wires that route up — decide the route first |

**Explicitly checked and NOT dead**, so nobody re-litigates: all 27 prompt keys (13 are composed at
runtime, e.g. `chat_matrix_${callType}_${difficultyLabel}`), every `config.ts` var (the 10
`AI_CARTESIA_VOICE_ID_*` keys resolve by template lookup in `tts-voices.ts:60`), all 33 route plugins,
all 26 frontend hooks, and all 7 assistant tools.

### E15 — A/B switches for Jev and the filler bank, pinned per call

**Severity** medium · **Size** M · **Test ID** `P3-E15` · **Depends on** nothing

**Owner decision, 2026-09-24** ([`E15·ab`](#decisions-already-made)): every Jev-driven behaviour
([`B12`](#the-decision-layer--b12-jev-experimental)) and the filler bank
([`C1e`](#c1e--the-filler-has-no-off-switch-so-no-clean-latency-figure-exists)) must be switchable
off for A/B tests, through one simple mechanism.

**Why one mechanism, and why before `B12`.** Both change what the rep hears in the same few seconds
of a turn — the filler covers the gap, and `B12c`/`A9` would change the content and tone of what
follows it. With separate switches and separate telemetry their effects cannot be told apart: `R10`'s
attribution problem, one level down. Built first, the switch costs `B12` nothing to adopt; retrofitted
later, every early `B12` result is unattributable.

**What "simple" means here — two steps, and the first is enough to start:**

1. **On/off per tenant, recorded on every turn.** `settings.experiments.<key>` set to `'on'` or
   `'off'`. Keys: `fillers` (default `on`), `jev` (default `off`) and one sub-key per `B12` item
   (`jev.shadow`, `jev.hints`, `jev.director`, `jev.report`), so an effect can be pinned on one of
   them; `jev: 'off'` forces every sub-key off. Jev also gets an env master switch
   (`AI_JEV_ENABLED`, default off), because it is an external dependency and an outage has to be one
   reload away, not one SQL update per tenant. This step already serves the harness — one test tenant
   per arm — and `P3-E2E`.
2. **A share per tenant, randomised per call.** The same setting may be a number between 0 and 1: the
   share of calls that get the `on` arm. This is what an A/B test on real traffic needs, because with
   a handful of production tenants a tenant-level split confounds the tenant with the arm.

**Rules the mechanism must keep:**

- **The arm is resolved once per call, server-side, at `POST /ai/call-session/start`** — the same
  place, and for the same reason, as the TTS engine pin
  ([AGENTS.md §2](AGENTS.md#2-while-you-work--project-guardrails)): the client never chooses an arm,
  and no request schema carries one. It is persisted on the `call_sessions` row (a migration; `0005`'s
  `tts_engine` is the precedent) and returned in the start response, which is how the client learns
  whether to prefetch fillers. Persisting rather than re-deriving is what keeps a settings edit
  mid-call from moving a call between arms.
- **Every route that acts on an arm resolves it from `callSessionId`.** `/ai/tts` and the asset routes
  already carry one; `/ai/chat`, `/ai/chat/stream` and `/ai/coach-hint` do not (checked 2026-09-24)
  and gain it as an optional field, looked up with the tenant predicate —
  `hd-channels.service.ts` memoises per tenant+user+session for the same reason. No `callSessionId`
  means the default arm, so older clients and direct harness calls behave exactly as today.
- **`off` is byte-identical to the path before the feature** — no Jev request whose answer is
  ignored, no `GET /ai/filler` whose clip is never played. An arm that still makes the call is not an
  off arm: it keeps the cost, the latency and the data transfer. Pin it with a test, the way `C6a`'s
  dark path was pinned.
- **The arm rides on every usage row the feature touches**: `usage_events.metadata.arms` on each
  `call_turn` row — turns, hints and the completion. Metadata, not a new event type (`event_type` is
  CHECK-constrained). An analysis is then a `GROUP BY` over one table.
- **Arms are independent.** `fillers` and the `jev.*` keys are randomised separately, so a report on
  one must not pool across the other.

**Out of scope:** each experiment's outcome metric. That belongs to the item under test — `P2-C1a`'s
perceived gap for the filler, the harness scorecard and rep feedback for `B12`. `E15` guarantees only
that every call says which arm it was in.

**Validation.** Per key, on a staging test tenant: `on`, `off`, then a 0.5 share over n ≥ 20 calls.
`off` shows no Jev request and zero `GET /ai/filler` in the network log; the 0.5 share lands both arms;
each call keeps one arm for its whole length; every `call_turn` row of a call carries the same
`metadata.arms`; an arm forged into a request body is stripped, as `P3-E2` shows for the engine.

**Step 1 built 2026-09-24, for the `fillers` key only** (branch `feat/e15-filler-ab-switch`, migration
`0027`; not yet merged or deployed). What exists:

- `call_sessions.experiment_arms` (jsonb, NULL on older rows) is written at call start by
  `resolveExperimentArms()` (`services/train/experiment-arms.service.ts`), which accepts exactly
  `"on"`/`"off"` and sends anything else to the default. The start response carries `arms`.
- `callSessionId` is now an optional field on `/ai/chat`, `/ai/chat/stream`, `/ai/coach-hint`,
  `/ai/call-session/complete` and `/ai/call-session/release`. Each route looks the arms up with the
  tenant and user predicates and stamps `metadata.arms` **and** `metadata.callSessionId` — the id
  too, because nothing recorded which call a usage row belonged to, and the `call_sessions` row is
  swept 24 h after the call ends. `call_started` carries both, which makes it the per-call row. An id
  that does not resolve for the caller stamps nothing. The lookup runs beside the model call and is
  awaited only at `track`.
- The client obeys the arm: `fillerBankEnabled()` keeps the bank off until the reservation settles,
  and off for good on an `off` arm. A failed reservation falls back to the default arms, as before.

**Deliberately not built yet:** the `jev.*` keys and `AI_JEV_ENABLED` — they land with `B12a`, since a
switch with no consumer is untestable; and the per-call share (step 2).

**Verified locally, 2026-09-24** (Docker Postgres, both gateways on this branch, one test tenant):
`off` → `arms: {fillers: "off"}` in the start response and **zero** `GET /ai/filler`; `on` → exactly
**9**, every one carrying the `callSessionId` and none sent before the start response (see `C1d`). An
arm forged into the start body was ignored. Stamps confirmed in `usage_events` on `call_started`, a
successful turn, a failed streamed turn, a coach hint, a completion and a beacon release; a turn
quoting an unknown `callSessionId` was left unstamped. Staging and the prod test tenant are still
owed — `P3-E15`, `P2-C1e`.

---

### B11 — The prompts instruct interruptions the pipeline cannot perform

**Evidence.** At least six places across the matrix and personality prompts order the prospect to cut
the rep off:

```
chat_matrix_demo_realistic:67       VP: interrupts when explanation runs 3+ sentences without a question.
chat_matrix_demo_realistic:68       C-suite: after 2 sentences if no specific outcome named.
chat_matrix_cold_call_realistic:44  VP interrupts after 2 meandering sentences; C-suite after 1 long explanation.
chat_matrix_discovery_realistic:170 VP: interrupts when explanation runs 3+ sentences without a question.
chat_matrix_cold_call_brutal:159    …interruptions stop for one exchange
chat_personality_busy:9             Short sentences. Clipped. You interrupt preamble: "Get to it."
```

**Root cause.** The HTTP lane is half-duplex: the model is not called until the rep's turn is complete,
so there is no point in time at which it *could* interrupt. The model therefore satisfies the
instruction the only way the transport allows — by emitting the interruption as its next turn, which
arrives **after** the rep finished and after 3.9–6.1 s of silence
([§4.2](measurements.md#42-the-full-chain-including-stt)).

**Why this is worse than having no rule.** An interruption delivered after a pause is not an
interruption; it is a non-sequitur. `"Get to it."` four seconds after the rep stopped talking reads as
the prospect answering a different question. The instruction does not fail silently — it manufactures
the artefact. And it is not even producing short turns: [§8.5](measurements.md#85-prospect-reply-length--the-dispersion-behind-b61)
finds 0 backchannels and 67 % of replies inside one 15-word band.

**DECIDED 2026-09-12 — option 1 (reframe), with a restore hook in [`F7`](#longer-horizon-backlog).**
Owner decision. The two options on the table were (1) remove or reframe every interruption instruction
until the transport can execute one, restating the intent in terms the lane *can* honour, or (2) keep
them and record the artefact. **Option 1 ships.** It is available today, depends on nothing, and also
shrinks the matrix cells — the largest block in `B8`. **It is not part of the `B6` pack** and must not
wait for Wave 2: the pack adds realism, this removes an anti-realism instruction, and the two have
different risk profiles.

**The objection that was raised and answered: "if `F7` lands, interruption becomes possible — are we
not just undoing this?"** No, for two reasons, both checked against the prompt text rather than assumed.

*One — the instructions are two layers in one block, and only the thin layer moves.* Take
`prompts/train/chat_matrix_cold_call_realistic.md:39`:

```
PATIENCE + INTERRUPTION MODEL
- Start at 1.5 patience units.
- Trigger event or exact incumbent-friction recognition -> +1 unit.
- Generic personalization, long setup, or feature pitch -> -1 unit.
- At 0 units, end the call or route to "send something."
- VP interrupts after 2 meandering sentences; C-suite after 1 long explanation without point.
```

The patience economy — the thresholds, the seniority axis, what spends a unit and what returns one —
is **transport-independent and is where the authored work actually sits**. Only the verb on the last
line is unexecutable on a half-duplex lane. So this is a **verb swap inside existing blocks, not a
deletion of blocks**, and the reverse operation is the same size.

*Two — the restored text would not be this text.* Today's wording is written for a model that emits a
**whole turn**: "interrupts when explanation runs 3+ sentences without a question" tells it which turn
to produce. Under full duplex, interruption stops being that kind of instruction and becomes a timing
one — whether to speak over or backchannel, how long to wait, what to do when both talk at once — and
part of the decision moves out of the prompt into VAD and transport config entirely. Preserving the
current phrasing "for later" preserves a draft that gets rewritten regardless.

**The real risk is not rework, it is forgetting** — a reframe that hardens "answer in one clipped
sentence and stop" into a rule will keep the prospect silent on a transport that can finally cut in,
and nobody will trace that to a prompt changed months earlier. Hence the restore hook: **returning the
interruption instructions is part of `F7`'s definition of done.** Record the prompts-repo commit that
removes them here when it lands — `B6.5`/`B6.6` are the precedent for recovering removed prompt text
from git history, so the pointer is the whole mechanism.

> **Removal commit (`sdr_rp_prompts`):** _to be filled when the reframe ships._

**Scope — eight blocks, not six.** The evidence list above was assembled from the matrix and
personality prompts; a 2026-09-12 sweep of `prompts/train/` found two more that carry the same verb and
must be reframed in the same pass:

- `chat_matrix_cold_call_warm.md:38` (`PATIENCE + INTERRUPTION MODEL`) and `:43` —
  "Manager tolerates one extra sentence. VP/C-suite interrupt sooner."
- `chat_matrix_discovery_brutal.md:124` (`INTERRUPTION CALIBRATION`) and `:125` —
  "VP: interrupts when rep builds toward a point rather than stating it."

Note that `INTERRUPTION MODEL` / `INTERRUPTION CALIBRATION` headings and the several *nouns*
("this is an unsolicited interruption", "tie the interruption to a signal") are **not in scope** — they
describe the call's framing, which is accurate, not a behaviour the lane must execute.

**Scope note — three different capabilities get conflated here, and only one is `C6`'s:**

| Capability | Status |
|---|---|
| **Rep interrupts prospect** | **Shipped, crude.** `useBargeIn.ts` aborts playback after 6 frames ≈ 100 ms above RMS 0.06. Coughs trigger it; `F3` is the refinement via STT partials |
| **Prospect interrupts rep** | **Not built, and `C6` does not deliver it.** Partials give the gateway sight of speech in progress; they do not give an interrupt *decision* nor audio playback while the mic is open |
| **Prospect backchannels over the rep** | Needs full duplex. The pseudo-version — an acknowledgement token in the pause — is `B6.1a`, size S |

**The real blocker was a closed decision, not a missing feature — and that decision was reopened on
2026-09-12.** Full duplex on the default lane is governed by the
["no WebRTC orchestrator"](#decisions-already-made) row, now `F4`. Its trigger used to require *both*
"full duplex with the per-tenant brain becomes a priority" **and** "Realtime's OpenAI-model-only limit
blocks key tenants" — and the second condition, written against Realtime, could never be satisfied by
an orchestrator that never had that limit. **The trigger is now the first condition alone**, and the
work is scoped as [`F7`](#longer-horizon-backlog). Sizing full duplex as engineering work was a
category error while the row stood; what gates it now is a product priority, not a vendor event.

Worth stating plainly in the same breath: **full duplex is a solved problem in speech-to-speech, and
the product cannot use that solution.** Train ran such a lane until 2026-09-22 and it was the most
lifelike thing in the product — and it was kept off by default the whole time, because it cannot host
the per-tenant brain that the strategy protects. It was removed rather than promoted for exactly that
reason. That is an accepted trade, not a defect — but a realism section that does not name it is
incomplete.

---

## The realism pack — `B6` (prompt work, runs after Wave 2)

**Order: `B6.1` → `B6.6` → `B6.2` → `B6.3` → `B6.4`, with `B6.5` independent. `B6.7` already shipped.**

**Recover the two drafts before starting.** `B6.5` and `B6.6` were written once already, as
`supabase/migrations/0042_*.sql` and `0043_*.sql`, back when prompts were database rows. `supabase/`
is no longer in the tree, so that text survives **only in git history** — `git show e6da0d5` and
`git show 74aca6d`. Port it into `sdr_rp_prompts`; do not rewrite from scratch.

**Buys:** the thing the owner actually reports — "it is stable, but it often feels like an AI".
**Exit:** a full-matrix harness run at or better than the 06-01 baseline on every existing counter,
**plus** `P15-B6a` (speech-likeness) passing by ear in all four languages.

### Why this is a *realism* pack and not a *fix the prospect* pack

**The model's behaviour is not the problem, and the evidence is unambiguous.** Every run since
2026-07-16 scores **0 cooperative breaks, 0 fake-call breaks, 0 markdown or stage-direction leaks, 0
wrong-language replies, 0 length violations** ([§8.2](measurements.md#82-harness-scorecards)). The
06-01 collapse modes do not reproduce. Whatever makes a call read as artificial is not the prospect
losing character — it is everything around the words.

**So the ordering matters more than the contents.** A 3.9–6.1 s pause before every reply
([§4.2](measurements.md#42-the-full-chain-including-stt)) reads to a human as *the machine is
thinking*. Shipping speech-likeness rules into that gap buys less than it looks like it should, and
worse, it spends the harness budget that Wave 2 will need. **Do Wave 2 first.** This section is
written now so the work is scoped, not so it starts now.

### The items

`B6.1`–`B6.7` are already declared in use in [AGENTS.md §5](AGENTS.md#5-numbering--naming) but were
never defined anywhere — these are those numbers, claimed.

| ID | Item | Note |
|---|---|---|
| `B6.1` | **Speech-likeness rules** | Measured, not assumed — see [§8.5](measurements.md#85-prospect-reply-length--the-dispersion-behind-b61) and the sub-section below. The gap is the **missing lower tail**: 0 backchannels in n = 199 replies. Split into `B6.1a`/`B6.1b`/`B6.1c` before scheduling |
| `B6.2` | **Hidden persona backstory** that stays consistent across turns | `SESSION STATE` already picks silent defaults (mood, budget context, prep level); this extends them into facts the prospect can be *caught* contradicting |
| `B6.3` | **Anti-drift turn pressure** | Warmth must not climb unearned on long calls. 07-20 found warmth "over-generous on the upside" — that is the failure this targets |
| `B6.4` | **Few-shot exemplars in the weakest matrix cells** | Sizing note: the matrix already contributes 6.7–16.1 KB to a 4382–6742-token prompt ([§7](measurements.md#7-prompt-shape-the-b8-pre-check)). Exemplars make that worse, and `B8` is trying to make it better. Coordinate, or spend the tokens only where a cell measurably fails |
| `B6.5` | **`coach_system` rewrite** | **Draft exists**, in git history only (`e6da0d5`, as `supabase/migrations/0043_coach_system_v2.sql`). The 07-19 run is its clean baseline; the `{raw:…}` truncation bug is tagged `B6.5` in `train-eval/SKILL.md` |
| `B6.6` | **Personality-overlay rewrites** | `champion`'s "you want to help the rep succeed" contradicts the anti-coaching frame the rest of the prompt enforces. Highest-certainty defect in the pack — fix it early. **Draft exists**, in git history only (`74aca6d`, as `supabase/migrations/0042_personality_overlays_v2.sql`, from the era when prompts lived in the DB). This is a **port**, not a rewrite |
| ~~`B6.7`~~ | ~~`interpolate()` warns on unresolved tokens~~ | **SHIPPED 2026-07-19** (`6ff9752`, merged in PR #37). Live at `services/train-prompts.service.ts:53-62`, covered by `gateway/test/interpolate.test.ts`. It was never entered in the delivery log, which is why it looked open |

### `B6.1` in detail — what the corpus actually shows

**`STYLE` was described wrongly in this section's first draft.** It is five lines, and it governs the
*match between length and engagement*, not length itself. Length is the most heavily regulated
quantity in the corpus, but the rules live in the 15 `chat_matrix_*` cells and the 5
`chat_personality_*` overlays ("One sentence or less per answer", "Keep most answers to 1-2
sentences", "Short sentences. Clipped."). And one speech-likeness rule does exist:
`chat_matrix_cold_call_realistic:16`, **"C-suite: fragments over sentences"** — one rule, one cell,
one seniority level.

**What [§8.5](measurements.md#85-prospect-reply-length--the-dispersion-behind-b61) establishes.**
67 % of replies fall in a single 15-word band, 49 % of consecutive turns differ by ≤ 5 words, and
**0 of 199 replies is a backchannel**. The defect is the absent lower tail, not the mean.

**Two structural blockers, both of which will silently defeat a rule written into `STYLE`:**

- **The Non-Empty Reply Rule forbids the most human turns.** `chat_system` requires "at least one
  short in-character sentence before `WARMTH_DELTA`" on every non-opening turn, plus the mandatory
  `WARMTH_DELTA: <int>` line. A grunt, a single word, or a deliberate near-silence is therefore
  out of contract. The rule is correct — it exists to stop empty replies — but it is also a
  realism ceiling, and `B6.1` meets it immediately.
- **`EXECUTION PRIORITY` ranks "Microreactions and style" 6th of 6.** Style loses every conflict by
  instruction, and conflict is certain ("be clipped" against "emit a full sentence"). Rules added to
  `STYLE` are placed where they are designed to be dropped first.

**So `B6.1` is three items with different costs, not one M:**

| | Item | Size | Note |
|---|---|---|---|
| `B6.1a` | **Acknowledgement tokens in the filler bank** | **S** | Not prompt work at all — see the sub-section below. Highest payoff per unit of effort in the whole pack |
| `B6.1b` | **Spoken form of numbers, dates and money** | S | Narrow, language-robust, no structural conflict |
| `B6.1c` | **Per-language speech markers** | **L**, not M | Four rule sets, not one: contractions are an en/de phenomenon, while ru/uk realism runs on particles, ellipsis and inversion. Needs both blockers above resolved, per-engine audition, and a per-language re-run of §8.5 first |

### `B6.1a` — the filler bank is the delivery vehicle, and it costs no latency

A backchannel is realistic because it is *immediate*. Emitted as the model's own turn it costs a full
round trip — today 3.9–6.1 s of silence to deliver one word, which reads worse than saying nothing.
Emitted as **filler audio it lands during the pause**, ahead of the substantive reply, which is the
real structure of a spoken turn.

That bank already exists: `gateway/scripts/generate-fillers.ts` (`PHRASES`, `BUCKET_WARMTH`),
3 variants × 3 warmth buckets × 4 languages × 2 genders, regenerated by the train-eval skill's
`generate-assets.mjs`. Its current content is **non-verbal only** — `['Hmm…', 'Mm-hm.', 'So…']`,
`['Хм-м.', 'Мм-м.', 'Так.']` — and the generator already carries a scar from that choice: *"ultra-short
interjections like `Хм…` render as ~0.12 s near-silence"*, worked around with a doubled vowel. Real
words do not have that failure mode, so this change **also retires a known TTS defect**.

Scope: ~12 strings plus one asset regeneration per engine. No prompt, no contract, no code, no
harness gate.

**Two constraints on the wording, and the first is the actual cost of this item:**

- **A filler is spoken before the reply exists, so it can contradict it.** Today's tokens are
  semantically empty and therefore cannot. Words that commit — "Интересно", "Понятно" — can be
  followed a second later by "Sorry, what?", and the rep hears both. Prefer tokens that acknowledge
  receipt and promise nothing ("Ага", "Так", "Got it"), and **keep the `cold` bucket non-verbal**,
  where a contradicting reply is likeliest.
- **No question/statement classification is needed.** The warmth bucket already carries the signal,
  and detecting an interrogative from the transcript is unreliable — STT punctuation is unstable, and
  a Russian question is often marked by intonation alone, which STT flattens.

**The prompt-side version of this idea — the prospect sometimes answering with only an acknowledgement
— is deferred to after Wave 2**, and it is gated on latency, not on prompt work: it only becomes an
improvement once the pause is near 1 s. It also needs the dice roll in the gateway rather than in the
model (same failure as `SESSION STATE`, `B6.2`) and, being per-turn, must sit in the message-array
tail, never in the system prompt ([§7.4](measurements.md#74-two-caches-not-one--which-one-b8-buys)).

### Two realism defects that are not prompt text

Recorded here so the pack is not mistaken for the whole answer:

- **Every call opens with one of eight byte-identical recordings.** `OPENER_IDENTITY`
  (`frontend/src/features/train/openers.ts:20`) fixes one name and one line per (language × gender),
  and the audio is pre-recorded — so every English male cold call in the product's history has opened
  `"Hello, this is James."` with the same waveform. Cheapest realism win available: generate several
  variants per cell and rotate, exactly as the filler bank already does.
- **One voice per (gender × language).** Every male English prospect is the same Cartesia voice, so
  personas cannot sound like different people. Related to `A2` in the test register, which has never
  been run.

Neither is prompt text, so neither is harness-gated — but both change the *first three seconds* of
every call, which is where "this is an AI" is decided.

### Gate

Every `B6.x` item except `B6.7` is prompt text in **`sdr_rp_prompts`** and is
**harness-gated** ([AGENTS.md §3](AGENTS.md#3-testing-required-not-optional)): a scorecard on the
affected cells before it ships, no exceptions. Two specific traps for this pack:

- `chat_matrix_*` and `chat_personality_*` carry the `noPlaceholders` contract rule. `B6.6` edits
  personality overlays directly — a `{{token}}` introduced there reaches the model literally.
- The full-matrix baseline still does not exist. Every run since 07-16 has been mostly `cold_call`, so
  "no regression" currently means "no regression in one call type". `B6.3` and `B6.4` are exactly the
  items that would regress a *different* cell. Run the full matrix once before the pack, not after.
- **Do not ship this pack in the same release as `B8`** (`R10`). `B8` restructures `chat_system` into
  four blocks; `B6.x` rewrites the content inside those blocks. Together, a scorecard drop has two
  candidate causes and no way to bisect — and the usual response is reverting both, losing the good
  change with the bad. Structure first, then content.

## The decision layer — `B12` (Jev, experimental)

**Filed 2026-09-24 from a vendor review. Nothing is built, and nothing below has been measured on our
traffic.** Gated on [`M9`](#open-measurements); every behaviour ships behind
[`E15`](#e15--ab-switches-for-jev-and-the-filler-bank-pinned-per-call).

**What Jev is.** [Jev](https://docs.typesafe.ai/models.md) (TypeSafe AI; limited early access since
2026-09-15; current model `jev-1.13.0`) is what its vendor calls a *System One* model: text state in,
typed answers out. Three question types — `Choice` (one of up to 255 options), `Score` (a position on
2–10 described levels, fractional between them) and `Noul` (the probability that a statement is true)
— each with calibrated probabilities, every question in a request answered in one parallel pass. It
writes no text and reads no audio, and by its own documentation it does not count, does not order
dates, handles double negatives and indirection poorly, and loses accuracy as irrelevant state grows.
Vendor figures, read 2026-09-24 and **none measured here**: 70–500 ms end to end, $0.042 per million
input tokens with output free, 64 k tokens per request, 1 200 requests per minute. The one
independent latency figure found is slower: **378–884 ms** for a five-check review at ~960 input
tokens, from a draft LiveKit plugin (`livekit/agents#7386`). On language the docs say "Jev's primary
training language is English; other languages … are accepted but currently have lower accuracy", and
no multilingual evaluation is published. Reachable directly (`POST https://api.typesafe.ai/v1/systemone`;
Node SDK `@typesafe-ai/sdk`, Node ≥ 20 — Bun is not mentioned) or through Vercel AI Gateway
(`typesafe-ai/jev`); the `B10` rule applies — an aggregator for the evaluation, direct in production.

**Why it belongs in this strategy.** Several open items already ask for per-turn judgement as a
*value* the gateway can act on, rather than prose the model may or may not honour: the dice roll "in
the gateway rather than in the model" (`B6.1`, `B6.2`), warmth that does not climb unearned (`B6.3`),
a patience economy the prompts spell out in countable units (`B11`), and a live coach that speaks when
there is something to say rather than on a 20 s interval. A calibrated typed answer is that value.
What Jev does **not** do matters as much: it cannot be the prospect, and it does not touch the
dominant latency term, the LLM ([§4.5](measurements.md#45-c7-after--reasoning-pinned-to-none-2026-08-05)).

**Design rules — every sub-item inherits them.**

1. **Never on the serial path.** Nothing waits on Jev before the LLM call. A decision is computed
   speculatively on the stabilised Deepgram partial, inside the endpointing wait that exists anyway
   (`C6`), or in parallel with the LLM call, under a hard budget. Late or failed means the turn runs
   exactly as today — the same best-effort contract as `/ai/coach-hint`.
2. **Behind `E15`, one key per sub-item, `off` byte-identical.**
3. **Shadow before behaviour.** No sub-item acts on a label until `B12a` has measured, per language,
   how well that label agrees with the current judge.
4. **Questions are prompts.** Instructions and criteria live in `sdr_rp_prompts` behind the prompt
   contract, and a change to them is harness-gated like any prompt change
   ([AGENTS.md §3](AGENTS.md#3-testing-required-not-optional)).
5. **Pin the version.** `jev-latest` moves silently. Thresholds are tuned against `jev-1.13.0` and
   re-tuned on every bump — `C7`'s lesson that an unpinned vendor default is the vendor's decision.
6. **Arithmetic stays in code.** Counts, sums and the running warmth total are computed in the gateway
   from per-turn labels; Jev is never asked "how many".

| ID | Item | What Jev answers | Depends on |
|---|---|---|---|
| `B12a` | **Shadow labelling** — record, change nothing | Per rep turn: the move (`Choice`: opener, discovery question, pitch, objection handling, close attempt, small talk, off-topic), specificity (`Score`), and a handful of `Noul`s — asked a question; the question was open; named a specific pain; generic personalisation; feature dump; ignored the prospect's last point; repeated an earlier question; asked for a next step | `M9`, `E15` |
| `B12b` | **Coach hints by category** | Whether a coachable moment just happened (`Noul`), and which kind (`Choice`) | `B12a` |
| `B12c` | **Turn director** | The inputs to a per-turn directive — mood, reaction shape, which objection — and the turn's warmth delta before the reply is written | `B12a`; after `B8` and `B6.6` |
| `B12d` | **Coach report facts** | Nothing new at call time: call-level facts aggregated in code from `B12a`'s labels, plus a check that each pillar's cited rep line supports its claim | `B12a`, `B6.5` |

A fifth use is recorded under [`C6`](#c6--stt-costs-08-s-flat-plus-27-ms-per-second-of-audio)
instead, because it is a latency lever: a semantic end-of-turn check. A sixth belongs to
[`F7`](#longer-horizon-backlog): timing decisions under full duplex.

### `B12a` — shadow labelling

**Test ID** `P15-B12a` · **Size** M

Everything else stands on it. It runs in parallel with the turn, writes the labels to the turn's
`call_turn` metadata beside the LLM's own `WARMTH_DELTA`, and changes nothing the rep sees. Before
any behaviour item starts it must answer, per language: how often each label agrees with the current
judge (the direction of the LLM's `WARMTH_DELTA`, and a human spot-check on a sample); the latency
distribution from the production host; and cost per call — which is not expected to matter: at the
rate card, ~1.5 k input tokens per turn is under $0.002 for a 20-turn call, against a ≤ $0.15 budget.

**Prerequisites.** A platform-managed key in gateway env, like Cartesia's — a per-tenant credential
slot (a migration widening the provider CHECK, precedents `0004`/`0019`) only if billing attribution
needs one. A DPA in place and the privacy disclosure updated **before** production transcripts are
sent (`R11`). `callSessionId` on `/ai/chat*` (`E15`).

### `B12b` — coach hints by category

**Test ID** `P15-B12b` · **Size** M

Today `/ai/coach-hint` is one `gpt-5.6-luna` completion per finished exchange, gated by a 20 s
interval (`AI_COACH_HINT_MIN_INTERVAL_MS`) under a 6 s timeout — so the clock decides when the coach
speaks, not the call. Proposed: Jev decides whether a coachable moment just happened and which kind
it is; the text comes from a curated set keyed by category and rendered by the client in the UI
language, with the LLM kept for an `other` category. That buys a hint in one Jev round trip instead
of an LLM completion, in every UI language by construction, with no free text to sanitise. The costs:
the curated strings are user-facing (every UI language), and a category set that is too coarse reads
as canned — hence the `other` path, and an A/B on `jev.hints` rather than a switch-over.

### `B12c` — turn director

**Test ID** `P15-B12c` · **Size** L

Two jobs, both delivered in the per-turn tail beside `[CURRENT_WARMTH]`
(`train-prompt-builder.ts:54-58`) and never in the system message — `B8`'s placement rule.

1. **Warmth before the reply.** Today the turn's warmth is decided inside the completion, as its last
   line (`routes/ai/chat.ts:237`), while the client enqueues TTS per completed sentence during the
   stream (`useStreamingTurn.ts:121-123`). So nothing that plays before the completion ends can reflect
   it — not the filler, seeded from the *pre*-turn value (`useStreamingTurn.ts:146-150`), and not the
   reply's tone (`A9`). A delta computed in code from `B12a`'s labels — clamped to ±3 as the route
   already does — is known before the reply starts, can be stated to the model as a fact instead of
   asked of it, and is where `B6.3`'s anti-drift rule can live as code. Whether it replaces the LLM's
   `WARMTH_DELTA` or only cross-checks it is for `B12a`'s agreement data to decide. Note that dropping
   `WARMTH_DELTA` from the completion takes only one of `B6.1`'s two structural blockers away: the
   mandatory line goes, the Non-Empty Reply Rule's "at least one short in-character sentence" does
   not.
2. **Directives, with the dice in code.** The gateway turns labels into one short directive line:
   mood, reaction shape (a full answer, or an acknowledgement only — `B6.1`'s prompt-side backchannel,
   deferred there until the pause is near 1 s), which objection to raise (`B6.2`'s facts), and whether
   patience has just run out (`B11`'s economy kept as a counter). A `Noul`'s probability can serve
   directly as the dice's weight, which is what calibration is for.

Harness-gated, since it changes what the model is told. It ships after `B8` so the harness is never
asked to bisect two changes in one run (`R10`), and after `B6.6` because a directive layered over
overlays about to be rewritten is measured against the wrong baseline. The per-call `E15` arm is what
lets it be measured on real traffic while other prompt work continues.

### `B12d` — coach report facts

**Test ID** `P15-B12d` · **Size** M

`coach_system` is a multi-gate rubric — a primary gate, grade bands, critical failures that cap the
grade — which is multi-hop judgement, the kind Jev's documentation says it handles least reliably. So
the grade stays with the LLM. Jev supplies what the rubric now infers from the raw transcript:
call-level facts aggregated in code from `B12a`'s per-turn labels (questions asked, open against
closed, objections met or deflected, the moments warmth moved and what the rep did just before),
passed to the report as data; and a check that each pillar's cited rep line supports what the
feedback says about it. After `B6.5`, so the report does not change twice at once.

## Wave 3 — audio quality

**Order: `A7` (model pin) → `A6` (ru voice) → `A8` (uk clone) → `A5` (loudness).** `A9`
(warmth-reactive reply tone, filed 2026-09-24) is independent of the last three and follows `A7` as
soon as an early warmth signal exists. `A7` comes first
because every voice decision below must be auditioned on the model we will actually run. `A6` and `A8`
together retire the permanent half of `A5`, so they change its scope — `A6` removes `female:ru` from it
immediately, `A8` removes `female:uk` when the clone ships.

**Exit:** the [loudness table](measurements.md#6-asset-loudness) re-run with all packs within ±1.5 dB
mean and no peak above −1.0 dB; a live female-ru call confirms filler and reply match by ear and by
measurement.

### A7 — the engine is pinned to `sonic-3.5`; move to `sonic-3.6`

**Severity** low · **Size** S · **Test ID** `P3-A7`

`AI_CARTESIA_TTS_MODEL` defaults to `sonic-3.5` (`config.ts`). Cartesia's current GA model is
**`sonic-3.6`**, documented as **fully backwards compatible with 3.5** and sold on naturalness —
contextual pacing and intonation, which is the exact axis the naturalness audition scores. It also
widens coverage to 44 languages (all four shipped languages included).

**Action.** Bump the default and the deployed env. Backwards compatibility means the voice UUIDs,
the WebSocket contract and the request shape are unchanged, so this is a one-line default plus an env
set on staging and prod.

**Validation.** `sonic-3.6` must be the model under the `A6` and `A8` auditions — auditioning a voice
on 3.5 and shipping it on 3.6 measures the wrong thing. Re-run the
[TTFB matrix](measurements.md#21-ttfb-by-route-and-persona-cell--production-2026-07-31) to confirm the
HD band holds; a naturalness regression against 3.5 is a revert, not a debate.

### A6 — `noHdVoice` personas pay 695–1008 ms

**Severity** low · **Size** S · **Test ID** `P3-A6`

Behaviour is correct and deliberate (`AI_CARTESIA_UNSUPPORTED_PERSONAS=female:ru,female:uk`, tagged
`noHdVoice` rather than `fellBack`), but the users behind those personas get a ~5× slower voice and,
until `A5`, a louder filler than reply.

**`M4` is answered — 2026-09-12 vendor review, and the two halves split.** `sonic-3.6` supports both
`ru` and `uk` as *languages*, but language support and a shippable library voice are not the same
thing, and the catalogue check found only one of the two:

| Persona | Catalogue | Action |
|---|---|---|
| `female:ru` | **A library voice exists** | **This item.** Env-only: set `AI_CARTESIA_VOICE_ID_FEMALE_RU`, drop `female:ru` from `AI_CARTESIA_UNSUPPORTED_PERSONAS`. **Cartesia becomes the default engine for the Russian female persona** |
| `female:uk` | **No library voice** | **Not env-only — see [`A8`](#a8--clone-a-ukrainian-female-voice).** `female:uk` stays in the unsupported list until that clone ships |

**Action.** Ship the Russian female voice on Cartesia. One cell moves from ~850 ms to ~155 ms and
loses the `marin` Slavic accent; `AI_CARTESIA_UNSUPPORTED_PERSONAS` shrinks from `female:ru,female:uk`
to `female:uk`.

**Validation.** Re-run the [TTFB matrix](measurements.md#21-ttfb-by-route-and-persona-cell--production-2026-07-31);
the `female:ru` cell must land in the HD band. **Requires a naturalness audition before shipping** —
do not ship a voice on latency alone — and the audition runs on `sonic-3.6` (`A7`), not 3.5.

**Do not forget the asset banks.** Openers and fillers are generated per engine into
`gateway/assets/{openers,fillers}/<engine>/`. A Russian female persona that flips to the Cartesia pin
serves Cartesia assets; if the `cartesia` ru-female pack was never generated (it was in the
`noHdVoice` set when the packs were built), the opener 404s and `playPrerecordedOpener` silently falls
back to a live LLM+TTS opener. Generate the pack in the same change, or the latency win is spent on a
worse opener.

### A8 — clone a Ukrainian female voice

**Severity** low · **Size** M · **Test ID** `P3-A8`

**Decision, 2026-09-12: we build our own voice.** Cartesia ships no Ukrainian female library voice, so
`female:uk` is the one persona with no vendor-supplied path. Cartesia's instant voice cloning takes
~10 s of approved audio, which makes this a sourcing and rights problem rather than an engineering one.

**Action.**
1. **Source the audio with explicit written consent** for synthetic-voice use — this is the gating
   step, not the cloning. A cloned voice without a signed release is a liability, not an asset.
2. Clone into Cartesia, set `AI_CARTESIA_VOICE_ID_FEMALE_UK`, drop `female:uk` from
   `AI_CARTESIA_UNSUPPORTED_PERSONAS` — which then becomes empty, and the `noHdVoice` branch goes
   permanently dark.
3. Generate the `cartesia` uk-female opener and filler packs (same trap as `A6`).

**Validation.** Same gate as `A6`: HD band on the TTFB matrix **and** the naturalness audition on
`sonic-3.6`, judged by a native Ukrainian speaker. A cloned voice fails differently from a library
one — it can be faithful to the sample and still wrong for a cold call — so the audition is not a
formality here.

**Knock-on.** With both cells on Cartesia, the permanent half of `A5` is gone entirely and `E9`'s
`audioTier` display no longer has to explain a tier the user never chose.

### A5 — Filler and reply loudness differ by ≈ 8 dB across engines

**Severity** medium · **Size** M · **Test ID** `P3-A5`

**Evidence.** [measurements.md §6](measurements.md#6-asset-loudness). There is no gain stage anywhere
in the Train frontend.

**Where it survives** — wherever an engine boundary falls inside one call:

- **`noHdVoice` personas (female ru/uk):** an HD-pinned call serves Cartesia fillers, because the asset
  routes follow the pin, while every reply is routed to OpenAI. Permanent mismatch for those personas.
- **`fellBack` sentences:** any transient Cartesia failure mid-call.

**Proposed fix.** Both halves are needed: (1) loudness-normalise both packs at generation time
(EBU R128, ~−16 LUFS) in `generate-assets.mjs`; (2) route all playback through a shared `GainNode` with
a per-engine trim, so **live** audio is corrected too. Normalising the assets alone does not fix
`fellBack`, since that audio is synthesized at runtime.

**Check `A6` first.** If Cartesia now ships female ru/uk voices, the permanent half disappears and only
the transient `fellBack` case remains — which turns "must ship both halves" into "half 2 is a nice-to-have".

### A9 — Live replies do not follow warmth; their tone is fixed per persona

**Severity** low · **Size** S once an early warmth signal exists · **Test ID** `P3-A9` ·
**Depends on** `A7`, and on an early warmth signal (`B12c`, or `WARMTH_DELTA` moved to the first line)

**Evidence — code read 2026-09-24.** A live reply's TTS request carries `personality` and `difficulty`
and nothing else about tone (`useTtsQueue.ts:281-282`), so `cartesiaSpeechConfig` gives every sentence
of the call the same `emotion` (`neutral`/`content`/`calm` by personality) and `speed` (by difficulty)
(`ai-api.service.ts:173-181`). A warmth-reactive mapping already exists — `cartesiaWarmthConfig`
(`ai-api.service.ts:226`) — but it is reached only when a request carries `warmth`, and only the
filler generator sends one (`ai-api.service.ts:469-473`). A prospect who has gone from 5 to 2 sounds
exactly as they did at 5; only the filler reflects the change, and from the pre-turn value.

**Why this is not a one-line fix.** The turn's warmth arrives after its audio has started:
`WARMTH_DELTA` is the completion's last line, while TTS is enqueued per completed sentence during the
stream (detail under [`B12c`](#b12c--turn-director)). Either of two changes gets it early: `B12c`
scores the rep's turn before the reply exists, or `chat_system` emits `WARMTH_DELTA` as the **first**
line — a prompt change that costs a few tokens ahead of the first answer token and is harness-gated
like any other. Neither needs the other.

**What Cartesia actually offers — docs read 2026-09-24, narrower than it looks.**

- **Emotion is documented as English-only**: "Emotion tags are supported only for English", on the
  page that also defines `generation_config.emotion`; treat both the same until an audition says
  otherwise. It is marked beta, "only work[s] when the emotion is consistent with the transcript", and
  mid-generation shifts are "highly experimental". **Consequence for today:** the persona emotion the
  gateway sends for de/ru/uk personas is most likely inert.
- `speed` (0.6–1.5) and `volume` (0.5–2.0) exist on `sonic-3` and later with no documented language
  restriction — the controls that plausibly reach all four languages.
- The docs name the voices with the best emotional response (Leo, Jace, Kyle, Gavin, Maya, Tessa,
  Dana, Marian, plus voices tagged "Emotive"). The audition-chosen voice map has never been checked
  against that list.
- `sonic-3.6` adds no control field. It adapts pacing to the text itself — in-transcript disfluencies
  produce a "thinking" pace — so for de/ru/uk the lever is the words the model writes (`B12c`'s
  directive, `B6.1c`), not a parameter.
- The docs recommend a separate context per emotion. One context per sentence (`continue:false`)
  already is that, so per-sentence tone needs no transport change.

**Proposed fix.** Per sentence, tone from the post-turn warmth bucket through the same
`cartesiaWarmthConfig` the filler bank uses, so filler and reply agree: English gets `emotion` +
`speed`, de/ru/uk get `speed` only. Ship it behind an `E15` key so the audition and a real-traffic A/B
can both run.

**Validation.** Blind audition on `sonic-3.6` (after `A7`), en and ru, one line per warmth bucket,
≥ 2 raters: the buckets must be distinguishable and none worse than today's static tone. TTFB matrix
unchanged — tone is a request field, not a round trip.

---

## Wave 4 — hygiene

**`C1d`, `E9`, `B5c` items 4–5.** Low impact individually.

**Exit:** exactly 9 `GET /ai/filler` requests per call start; `audioTier` either rendered in en+ru+uk
or gone from the tree; the harness SKILL.md checklist matches the current UI.

### C1d — The filler bank is prefetched twice per call

**Severity** low · **Size** S · **Test ID** `P2-C1d`

18 `GET /ai/filler` requests observed on one call start: 9 without `callSessionId`, then 9 with.
`useFillerAudio.ts:89` lists `callSessionId` in the effect deps and it starts `undefined`. The first
batch also resolves its engine from the global `AI_TTS_PROVIDER` rather than the pin, so a
Standard-pinned call briefly builds an HD-voiced bank before replacing it. Self-correcting and not
user-visible, but it doubles asset traffic on every call start.

**Fix.** Wait for the reservation before prefetching, or key the effect so the pre-reservation pass does
not run. **Validation:** exactly 9 requests per call start, *and* assert the bank is non-empty at the
moment the first rep turn is submitted — do not trade the duplicate away for a filler that arrives too
late to be seeded.

**Fixed as a side effect of `E15` step 1, 2026-09-24 (branch, not deployed).** An `off` arm has to
issue no filler request at all, so the bank now waits for the reservation to say which arm the call is
in — which is this item's first proposed fix. A local call counted exactly **9** requests, all quoting
the `callSessionId`, all after the start response. The second leg — the bank non-empty when the first
rep turn is submitted — is still owed: the browser pane used for the check has no microphone, so no
rep turn was spoken.

### E9 — `audioTier` is captured but rendered nowhere

**Severity** low · **Size** S · **Test ID** `P3-E9`

`reservation.audioTier` is read once, at `TrainPage.tsx:436`, purely to store it in session state
(`useCallSession.ts:110`) — and **no component ever renders it**. A rep bumped to Standard by the
concurrency cap gets no indication of why the voice changed. (For the record: the "Стандартний" chip
visible in those smoke tests was `modeBadge`, the HTTP-vs-Realtime lane indicator, unrelated to
`audioTier`. It was deleted with the lane on 2026-09-22, so the chip is gone and `audioTier` still has
nothing rendering it.)

**It has a sibling — fix them together.** `ttsEngine` rides in the *same* reservation payload
(`routes/ai/call-sessions.ts:154,162`), is computed and persisted server-side
(`hd-channels.service.ts:103,118`), is typed on the client (`api/gateway.ts:996`) — and is never read
at all, not even into state. Whatever this item decides for `audioTier` applies to it. Found in the
[`E12`](#e12--dead-code-and-stale-claims-a-swept-inventory) sweep.

**Fix.** Either render the badge (needs en + ru + uk strings) or drop both unused fields and their
types. **Do not leave it half-wired** — an unrendered field is how a reader concludes a feature exists
when it does not. **Validation:** force overflow with `settings.hdAudio.concurrency: 0` on a test
tenant → the call starts, pins Standard, and the UI says so. If the "drop it" branch is chosen,
`typecheck` green after removing both fields from `useCallSession`, `gateway.ts` and `TrainPage` is the
whole validation.

### B5c items 4–5 — harness hygiene

**Severity** low · **Size** S · **Test ID** `P15-B5c`

Items 1–3 are done (probes promoted, mid-call mode, STT sweep). Remaining:

4. The SKILL.md **UI smoke checklist is stale**: it expects per-sentence TTS requests on the opener, but
   the opener has been a pre-recorded clip since Phase B (`GET /ai/opener`); and it expects "3 prospect
   detail inputs" where the UI now has 2 text inputs plus a name/gender picker. *(Corrected 2026-08-01 —
   verify it stays correct.)*
5. One `agent-browser eval` batch of 16 sequential requests exceeded the daemon's response window and
   had to be split. Recorded as an ~8-request cap in the harness constraints; confirm it holds.

**Validation for the whole item.** Re-run the Phase D evaluation **from the skill alone**, with no
ad-hoc scripts, and reproduce
[§2.1](measurements.md#21-ttfb-by-route-and-persona-cell--production-2026-07-31) and
[§4.1](measurements.md#41-from-the-chat-request--production-2026-07-31).

---

## Open measurements

Gaps in *knowledge*, distinct from the work items above. Each is cheap relative to the work it would
authorise or cancel.

| # | Unknown | Why it matters | How to close it | Gates |
|---|---|---|---|---|
| ~~**M2**~~ | ~~Does the provider report cached tokens — and does the Train turn spend reasoning tokens?~~ | — | **Answered 2026-08-05** — [§7.5](measurements.md#75-m2--cached-and-reasoning-tokens-measured-2026-08-05). Both are reported, on both routes. Reasoning is **62–74 % of every mid-call completion** → `C7` confirmed. Cache A is automatic (93–98 %); cache B is **0** on a novel prefix and ~100 % on a repeated one → `B8` re-scoped | `C7` ✅ · `B8` re-scoped |
| **M7** | Which brain engine wins on quality, latency and cost **together**? | `B10` cannot be decided without it, and two of the three axes have never been measured at all: no open-weight model has been evaluated on ru/uk here, and AI cost per call has not been measured since the Cartesia cutover | One bake-off on staging per candidate — `AI_TEXT_PROVIDER=openai-compatible` plus a base URL, so no code change. Point that base URL at **OpenRouter** for the bake-off only: one key reaches every candidate with no per-vendor onboarding, but pin `only: [<provider>]` and `allow_fallbacks: false`, because its default routing sorts by **price** and would silently measure the slowest host. Full harness matrix in **all four languages**, `pipeline-probe.js` in mid-call mode for TTFT p50/p95 — recorded as **time to first *answer* token**, since reasoning tokens are unspeakable dead air — and cost per 20-turn call from `usage_events`. **Run `C7` first** or every candidate is measured with reasoning silently on. Include the STT cost delta from `C6b`, since Web Speech was free and its share of turns is unknown. Cost is a **gate, not a ranking**: [§11.4](measurements.md#114-cost-against-our-own-prompt) puts every credible candidate under $0.05 against a $0.15 budget | **`B10`**, and the `C6b` cost question |
| **M9** | Is Jev accurate enough on **our** rep turns in ru/uk (and de), and fast enough from the gateway's host? | Every [`B12`](#the-decision-layer--b12-jev-experimental) item acts on its labels. The vendor publishes no multilingual evaluation and says non-English accuracy is lower; its latency figures are vendor-run, and the one independent figure (378–884 ms, five checks, ~960 tokens) sits above the vendor's own band | Offline, no product change. Take ~200 rep turns per language from harness transcripts, label them with the current LLM judge plus a human spot-check, and ask the `B12a` question set twice — criteria in English, and criteria in the call's language — since which one wins in ru/uk is itself unknown. Report agreement and calibration per language and per question. Probe p50/p95 latency **from the production host** at the `B12a` payload size, direct and via Vercel AI Gateway. Record in [measurements.md](measurements.md) with n and date | **`B12`** (all), the `C6` end-of-turn lever |
| ~~**M8**~~ | ~~What share of production Train turns carry a **novel** prompt prefix?~~ | — | **Answered 2026-08-18** — [§7.6](measurements.md#76-m8--the-share-of-production-calls-with-a-novel-prefix-measured-2026-08-18). **88.9 % of calls (16/18) and 17 of 18 turn-1 rows.** The method as filed was unrunnable: the pre-recorded opener means production emits **no organic turn-0 rows at all**, so the query reads `turnIndex = 1` and excludes zero-token barge-in rows. Two readings agree — provider cache (17/18 open cold) and user behaviour (prefix key differs from the same user's previous call). The 08-05 assumption that production repeats the default persona is **withdrawn**: the persona *is* the prospect, and one internal user ran 4 calls in one language with 4 different personas. **`B8` returns a build, not a close** | **`B8`** → build |
| M3 | TTFB from a browser on a real consumer network | The TTFB matrix was measured from one client; consumer last-mile RTT is not in it | Re-run `tts-matrix.js` from 2–3 rep locations | confidence in `F5` |
| ~~**M4**~~ | ~~Does Cartesia now ship female ru/uk voices?~~ | — | **Answered 2026-09-12 — one of two.** `sonic-3.6` supports `ru` and `uk` as languages, but the catalogue carries a **female ru library voice and no female uk one**. So the question splits: `female:ru` is an env-only fix ([`A6`](#a6--nohdvoice-personas-pay-6951008-ms)), `female:uk` needs a voice we build ([`A8`](#a8--clone-a-ukrainian-female-voice)). The permanent half of `A5` shrinks now and disappears when `A8` ships | `A6` ✅ · `A8` opened · `A5` scope |
| ~~M1~~ | ~~STT latency vs utterance length~~ | — | **Answered 2026-08-01** — [§3.1](measurements.md#31-cost-model--measured-2026-08-01-m1) | `C6` ✅ |
| ~~M5~~ | ~~Real `abandoned` completion rate~~ | — | **Answered 2026-08-01** — the rate is unmeasurable; became [`E10`](#e10--call-completions-almost-never-land) | — |
| ~~M6~~ | ~~Was the credential ever correct before the outage?~~ | — | **Answered 2026-08-01** — [§9.1](measurements.md#91-the-e8-outage-bounded-exactly-m6-2026-08-01) | — |

---

## Longer-horizon backlog

Real work, not yet sequenced into a wave. Each carries its own evidence.

**Brain / prompts (`B`)**

- **`B6` — prompt-content realism pack.** **Promoted out of this backlog** into its own section with
  `B6.1`–`B6.7` defined: [the realism pack](#the-realism-pack--b6-prompt-work-runs-after-wave-2).
- **`B4` — history window.** Cap history at ~16 turns with a zod `.max()`, plus a short generated
  summary of the call opening so early context is not lost. Input tokens currently grow linearly with
  call length. Needs a harness no-regression run.
- **A full-matrix harness run.** Every run since 07-16 has been partial (mostly `cold_call`). The 06-10
  prompt update has still never been re-measured against the 06-01 baseline across the full matrix, and
  the ≤ 20/90 warmth-flat target has no post-fix full-scale confirmation.

**Voice / audio (`A`, `D`)**

- **TTS naturalness audition.** Never run. It was a hard gate in the original migration plan and the
  engine shipped on latency evidence alone. Blind, ≥ 2 raters, per language × difficulty, target ≥ 4/5
  with no language regression. This is also the gate `A6`, `A7` and `A8` must pass before shipping a
  new voice or a new engine pin.
- **`A3` — telephony profile and the German question.** An 8 kHz μ-law "phone" profile needs product
  sign-off. Separately: the UI ships en/ru/uk while DE voices exist and DE is offered in the Train setup
  screen — **decide whether German is in launch scope**, because it changes the priority of the
  German-STT observations below.
- **ru/uk female voice.** **Sequenced into Wave 3 on 2026-09-12** — no longer an unsequenced backlog
  line. The OpenAI `marin` fallback has a mild Slavic accent and drags words; `A6` replaces it with a
  Cartesia library voice for `female:ru`, and `A8` with a voice we clone ourselves for `female:uk`,
  which the catalogue does not carry.
- **`D2` — barge-in threshold tuning.** Instrumentation shipped (`bargeInCount` per call); the RMS
  threshold still needs tuning from real false-trigger data, which needs a human with speakers.
  Currently blocked in practice by `E10` — the counter rides on the completion event.

**Transport (`F`)**

- **`F1` — WebSocket audio channel + streaming STT.** **Built 2026-08-06 as part of `C6a`** —
  `GET /ai/transcribe/stream` on the main Fastify app, authenticated by the ordinary session cookie on
  the upgrade request. **Promoted into Wave 2 and executed by
  [`C6a`](#c6--stt-costs-08-s-flat-plus-27-ms-per-second-of-audio)**; the vendor question is closed by
  the [Deepgram decision](#decisions-already-made). It is `C6`'s *prerequisite*, not its sibling:
  [AGENTS.md §2](AGENTS.md#2-while-you-work--project-guardrails) requires AI calls to originate in the
  gateway, so a gateway-proxied Deepgram socket needs a browser→gateway audio uplink — which is F1's
  definition. The only alternative is a browser-direct provider connection on an ephemeral key, a
  second Realtime-shaped exception the same guardrail refuses to widen.
- **`F3` — true barge-in on STT partials** (confirm speech vs cough via a partial before aborting).
  **Unblocked by `C6a`** — it was waiting on there being partials at all, and Deepgram's interim
  results supply them. Note that `useBargeIn.ts` references `SpeechRecognition` today, so `C6b` touches
  it; carry that in `C6b`'s scope rather than discovering it mid-implementation.
- **`F7` — orchestrator spike: full duplex *with* the per-tenant brain.** Opened 2026-09-12 by the
  reopening of [`F4`](#decisions-already-made). **The question is not "which vendor" — it is "what does
  full duplex cost us when the brain stays ours".** An orchestrator (LiveKit Agents, Node) keeps
  Deepgram, the per-tenant text provider and Cartesia exactly where they are and replaces only the
  transport, so unlike [`F6`](#decisions-already-made) it carries no per-minute voice tax and no
  dependency on a vendor shipping Ukrainian.
  **What the spike must answer, in this order:** (1) **echo.** Today the mic is deliberately disarmed
  while the prospect speaks — `useBargeInController.ts` states the reason: *"otherwise the mic hears the
  speaker output and the AI transcribes itself"*. `echoCancellation: true` is already requested
  (`useAudioRecorder.ts:235`), but on an `<audio>` element it does not carry the guarantee a WebRTC
  remote track does. **This is the actual blocker for duplex in our own stack, and it is an audio
  problem, not an LLM one** — if an orchestrator's AEC closes it, most of the rest is plumbing.
  (2) **turn-taking latency** against the current chain (`llmTtfbMs` p50 1 028 ms after `C7` plus
  ~155 ms TTS), measured, not assumed — the dominant term is still the LLM and no transport fixes that.
  (3) **hosting and ops cost** of a third lane, against the ~$0.02/call baseline.
  **Sequencing:** this is *not* a prerequisite for `B11`, `F3` or `B6.1a` — those three improve the
  half-duplex lane and must not wait on it. Run the spike only when full duplex is a stated product
  priority; the first condition of `F4`'s trigger is now the whole trigger.
  **Definition of done carries a restore hook from [`B11`](#b11--the-prompts-instruct-interruptions-the-pipeline-cannot-perform).**
  `B11` reframes every interruption instruction out of the prompts on 2026-09-12, because the current
  lane cannot execute one. A transport that *can* must put them back, or the prospect stays politely
  silent on a duplex lane and nobody connects that to a prompt changed months earlier. **`F7` is not
  done until the interruption behaviour is authored for duplex** — which is a rewrite, not a revert:
  under duplex the instruction is about timing (speak over, backchannel, or wait) and part of it moves
  into VAD config, whereas the removed text told a turn-based model which whole turn to emit. `B11`
  records the removal commit; start from it, do not restore it verbatim.
  **Decision layer under duplex — noted 2026-09-24.** The restore hook turns interruption into timing
  decisions (speak over, backchannel, wait) taken again and again on streaming partials. That is the
  workload [`B12`](#the-decision-layer--b12-jev-experimental) is scoped for, and it keeps the patience
  economy in code: Jev classifies the events that spend or return a unit, the gateway keeps the count.
  No plugin is needed — LiveKit's TypeSafe plugin is a Python draft (`livekit/agents#7386`) with no
  agents-js counterpart, but Jev is one HTTP endpoint with a Node SDK. **One gap for the spike to
  carry:** LiveKit's multilingual turn detector covers ru but **not uk** (14 languages, local CPU,
  ~50–160 ms per turn; docs read 2026-09-24), so a Ukrainian call under `F7` needs another end-of-turn
  path — the same class of gap as `F6`'s.

**Observability**

- **Turn-hang rate.** Counters are live (`retryCount`, `turnFailed` on every `call_turn`); the rate
  itself needs steady-state prod traffic. Exclude the 2026-07-19 legacy-key window (~27 % failures,
  fixed same day) from any measurement.
- **Per-language latency.** `language` is tagged on both `transcription` and `call_turn` usage rows
  since 2026-07-29, and the query is ready in [operations.md](operations.md#5-per-language-latency-pull)
  — it has never been run on production. The 07-29 staging impression was that the gap is in **STT**,
  with LLM secondary; `C6` now supplies the mechanism, and this would confirm the per-language shape.
- **Prompt localization check.** Confirm Train prompts behave in the call language — the "thinks longer
  on non-EN" symptom is consistent with English prompts driving non-EN output, and has never been
  isolated from the STT cost.
- **AI cost per call** has not been measured since the Cartesia cutover. Cartesia is ~2× OpenAI's
  per-minute TTS rate, so the old ≤ $0.05/call TTS sub-budget probably needs re-baselining even though
  the ≤ $0.15 total stays comfortable.

---

## Risk register

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| ~~R8~~ | ~~The prompt contract has diverged between the two repos~~ | — | — | **Closed 2026-08-04** — the contract change is on `main`. See [`R8`](#r8--merge-the-prompt-contract-change-to-main--resolved-2026-08-04) for the two claims it made that were wrong |
| **R9** | **Removing Web Speech makes Deepgram a single point of failure for transcription** | medium | A Deepgram outage takes Train down entirely, where today a Chrome user would keep working on the browser's own recogniser | Accepted deliberately (see [Explicitly not doing](#explicitly-not-doing)) — a silent second source is what makes the STT term unmeasurable. Mitigate with an explicit, *visible* degradation path in `C6a`, not a hidden fallback: the rep is told transcription is unavailable rather than served a worse transcript without knowing |
| **R10** | **`B8`'s structural split and `B6.x`'s content rewrites ship together, so a harness regression cannot be attributed to either** | medium — both target `chat_system` | A scorecard drop with two candidate causes and no way to bisect; the likely response is reverting both and losing a good change | Sequence them: `B8` restructures the blocks, `B6.x` rewrites the content inside them. The wave order already separates them — this row exists so nobody "saves a harness run" by combining them |
| **R11** | **`B12` rests on a days-old, English-primary, US-hosted dependency** | high that at least one of these fails: ru/uk accuracy, latency from the EU host, commercial or data terms | Labels that are wrong in two of four languages would steer the prospect and the coach silently; rep transcripts would reach a new processor | `M9` before any build; `E15` off switch per sub-item, `off` byte-identical; fail-open under a hard budget, never on the serial path; pin `jev-1.13.0`; DPA and privacy disclosure before production traffic (TypeSafe states it does not train on customer data and offers zero retention to enterprise customers; hosting region is not published) |
| R2 | The Cartesia key that reached the PM2 logs is exfiltrated | low | Provider account compromise, billed usage | **Accepted exposure** — the owner declined rotation (free-tier test key). Redaction shipped, so the leak path is closed for any future key. Historical prod log lines still hold the old value |
| R3 | `B8`'s re-ordering changes prospect behaviour (name drift, tone) | medium-high — identity now moves behind **4 400–6 700** tokens, not the ~2 400 first estimated | Silent quality regression in the core product | Harness run against the 06-01 baseline with explicit identity-fidelity checks; contract ships first; roll back by reverting one prompt release (~15 s) |
| R4 | `C1c` is built against today's gap, then `B8`/`C6` close it → the filler overruns the reply | medium if the "longer clips" option is chosen | Re-introduces the exact defect `FILLER_MAX_MS` was added to prevent | Prefer the adaptive options; assert `fillerEndedAt ≤ firstRealAudioAt` on every turn |
| R5 | The measurements go stale (Cartesia region, gateway region, TTS model, prompt release) | certain over time | The decisions above quietly stop being justified | Every figure carries `n` + date; re-measure on any of those four changes |
| R6 | Run artifacts are lost (`.gitignore:44`) | high | The "before" for every comparison disappears | Already mitigated: every number is inlined in [measurements.md](measurements.md), and `B5c` promoted the probes so the measurement is *repeatable*, not merely recorded |
| R7 | A silent fallback hides the next `E8`-class fault | was high — mechanism now instrumented | Another day of degraded audio nobody reports | **Shipped 2026-08-01**: consecutive-fallback counting on `fellBack` only, surfaced as an amber warning in the Keys modal at ≥ 5 and an amber badge on the tenants row |
| ~~R1~~ | ~~`streamingTts` is enabled before `E6` ships → HTTP 500 on every HD sentence~~ | — | — | **Closed 2026-08-01** — `E6` shipped and was verified live on staging. Enabling the flag now degrades gracefully |

### R8 in detail — closed, and what it got wrong

**What happened.** `sequences_system` and `sequences_user_template` were widened from "no variables" to
`vars: ['tenantContext']` and `vars: ['context','sequenceLength']` on a feature branch. Release
`v2026.08.01-1` used those placeholders, so under `main`'s older contract it failed validation and **the
whole 42-prompt bundle was rejected**. Production was unaffected only because its `PROMPTS_DIR` still
pointed at `v2026.07.31-6`, which predates the divergence.

**Closed 2026-08-04:** the contract change is on `main`. The hashes match and a prompt release can land.

**The mechanism is worth keeping** even though this instance is closed. The `promptContractHash`
pre-flight compares the artifact against the app at *prompt-deploy* time, which protects against prompts
running ahead of code. Here the artifact stayed put and the **app moved backwards** underneath it —
there is no guard for that direction, and that is an inherent cost of independent deploys. Treat
`promptsSource: "bundled"` on `/health` as "this environment is not running the prompts you think it
is".

**What this item asserted and got wrong.** It called the two prompts "dead code
(`routes/ai/sequences.ts` builds its prompt inline and never reads them)". That stopped being true at
`a5ccf31` (2026-07-29) — the route reads both via `interpolate` at `sequences.ts:152,178` — which is
*before* this item was written. Two consequences worth carrying forward:

- The blast radius was understated. A rejected bundle takes **sequence generation** down, not merely 40
  unrelated prompts.
- The same false claim survives as a code comment at `lib/prompt-keys.ts:62`, where it is more dangerous
  than it ever was here. Filed as group 1 of
  [`E12`](#e12--dead-code-and-stale-claims-a-swept-inventory).

The general lesson, which is why this stays in the register rather than being deleted: **"dead code" is
a claim with a shelf life.** This one was stale within a week and was repeated across three files.

---

## Definition of done for anything picked up here

In addition to the general [Definition of Done](AGENTS.md#4-when-you-finish-a-task--definition-of-done):

- [ ] Re-measure the relevant [measurements.md](measurements.md) table and record **n + date**; compare
      against the figure that was there before.
- [ ] Update the [master metric table](measurements.md#10-master-metric-tracking) where the item moves a
      tracked metric.
- [ ] Fill the matching row in [testing-and-acceptance.md](testing-and-acceptance.md), using the test ID
      named in this file.
- [ ] Add a row to the delivery log in [README.md](README.md#2-what-shipped-and-when).
- [ ] Full run or benchmark → a report in [test-reports/](test-reports/README.md), then headline numbers
      copied back into [measurements.md](measurements.md).
- [ ] Prompt or model change (**`B8`**, **`B6.x`**, **`B9`**, **`B10`**, **`B12`**, and **`C7`**) →
      train-eval harness scorecard before it ships, and record `promptsVersion` from `GET /health` —
      the app git SHA no longer pins prompt behaviour. **`C7` and `B9` count**: a model *parameter*
      change is a model change, and `reasoning_effort` in particular alters exactly what the harness
      measures. **`B12` counts too**: its questions are prompts, and its directives change what the
      model is told.
- [ ] Anything behind an [`E15`](#e15--ab-switches-for-jev-and-the-filler-bank-pinned-per-call) key →
      the `off` arm verified byte-identical to the path before the feature (no provider call, no asset
      fetch), and the arm present on every usage row the feature touches.
- [ ] User-facing strings (**`E9`**, **`B12b`**, possibly **`D3`**) ship in en + ru + uk.
- [ ] `lint` / `typecheck` / `build` green; `graphify update .` if code changed.
