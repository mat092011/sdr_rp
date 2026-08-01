# Roadmap — decisions made, and work still open

> Part of the [Service Quality Strategy](README.md). Numbers cited here live in
> [measurements.md](measurements.md); test rows live in
> [testing-and-acceptance.md](testing-and-acceptance.md).

**State on 2026-08-01:** Wave 1 is merged. **Wave 2 is scoped and not started.** Its first task is
`M2` — the measurement that tells you whether `B8` is worth building at all.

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
| — | **Do not migrate STT to Cartesia Ink** | Ink streaming is **English-only**; the product ships en/de/ru/uk. Adopting it would regress three of four languages or fork the STT path for no coverage gain. Today's Web-Speech-primary + `gpt-4o-mini-transcribe` fallback covers all four | If Ink gains de/ru/uk, or as a narrow English-only turn-detection spike decided inside `F1`. For a *streaming multilingual* STT the candidate is OpenAI `gpt-realtime-whisper` (GA, $0.017/min), not Ink |
| **B1b** | **No model A/B; `gpt-5.6-luna` stays** | Both triggers for the comparison are gone: the 06-01 collapse modes do not reproduce on the current default (0 breaks across the 07-16, 07-19, 07-20 and 07-31 runs, including the elite seller track), and warmth-flat was a gateway parser bug, not model capacity | Only as "a cheaper model for demo-plan tenants", i.e. a unit-economics question, not a quality one |
| — | **The ≤ 300 ms TTS TTFB target is dead** | Physically unreachable on request/response HTTP with `gpt-4o-mini-tts` — the floor was provider generation time, independent of text length and request shape | Superseded outright: Cartesia measures ~155 ms |
| — | **The HTTP component pipeline stays the default lane; OpenAI Realtime stays a flagged premium lane** | Realtime *is* the LLM — the speech-to-speech loop runs on OpenAI's own model, so it cannot host a per-tenant text provider and preserves warmth only via the `report_warmth` function tool. The per-tenant brain is the differentiator the strategy protects | Never for the default lane. Realtime remains available behind `features.realtimeTrain`, with HTTP as its fallback |
| — | **No WebRTC orchestrator (LiveKit / Pipecat) — build in place, adopt on a trigger** | An orchestrator would be a *third* transport lane whose only unique value is full-duplex **and** the per-tenant brain together. Latency is not the argument: the dominant term is the LLM, which no transport can fix | Only when **both** hold: full-duplex with the per-tenant brain becomes a priority, **and** Realtime's OpenAI-model-only limit blocks key tenants. If triggered, prefer LiveKit Agents (Node) over Pipecat (Python) |
| — | **Hosted Cartesia API, not self-hosted Sonic on SageMaker** | Self-hosting is a **fixed hourly** GPU cost paid whether or not calls happen, plus MLOps and on-call, against the hosted API's per-minute cost and zero ops. It removes the tier cap but replaces it with provisioned capacity + autoscale lag (minutes) | It is a **scale or compliance play**: revisit when aggregate concurrent load keeps a fleet busy, when the cap becomes a real cross-tenant constraint, or when an EU-enterprise deal needs data residency (Cartesia has SOC 2/HIPAA/PCI but no GDPR cert). The gating unknown is **concurrent real-time streams per instance** — that one number sets the crossover and needs a sizing test. The `synthesizeSpeech` seam keeps the switch mostly an adapter swap |
| — | **Cartesia keys are platform-managed; the HD cap is a quality boundary, not a spend one** | Each large tenant gets a platform-provisioned account with a configurable `settings.hdAudio.concurrency`; calls past the cap run on the Standard engine, which is *cheaper* per minute. So overflow costs less, it just sounds worse | If a shared Enterprise pool with per-tenant sub-limits replaces the per-tenant account model |
| — | **Idle nudge/sign-off lines are a static gateway module, not prompt rows** | No prompt key in this product carries a language axis — prompts are English prose that instruct the model via `{{language}}` — while per-language *prospect utterances* (the openers) are already a static map. New prompt keys would also be invisible in the read-only admin views | Promoting them to editable rows later is a gateway-only change; the wire shape is already just text in the start response |

### Explicitly not doing

- **Browser-direct streaming** (`F5` above).
- **Cross-sentence streaming with `continue:true`** — Phase C's only remaining upside, but it needs a
  browser→gateway push channel and there is nothing to win while the bottleneck is the LLM rather than
  the audio transport. Reconsider *after* Wave 2.
- **A telephony 8 kHz μ-law profile** (`A3`) — needs product sign-off first; its old technical blocker
  (`MediaSource(audio/mpeg)`) is gone for streamed slots, but the decision is not a technical one.
- **OpenAI PCM streaming** — the OpenAI TTS limit is a generation floor, not a transport one.

---

## Wave 2 — the latency and the dead air

**Order: `M2` → `C6` → `B8` → `C1c` → `D3`.** `C5` is appended only if `F2·hold` is lifted.

The sequencing is deliberate. `C6` and `B8` attack the two terms that dominate the chain (STT and
1.6–2.2 s TTFT). `C1c` and `D3` are *shaped by* their outcome — both the filler's target gap and the
text lead shrink if `B8` lands, and building `C1c` against today's numbers risks a filler that
overruns the reply once the gap closes.

**Buys:** the largest perceived-quality win available. TTS (155 ms) is not the target here.
**Exit:** re-measured [§4.1](measurements.md#41-from-the-chat-request--production-2026-07-31) and
[§5](measurements.md#5-filler-coverage) with `n ≥ 10` and a date; uncovered filler gap p50 ≤ 200 ms;
|text lead| p50 ≤ 150 ms; a TTFT p50 improvement recorded, or `B8` explicitly closed as "no cache read
observed".

| ID | Item | Severity | Size | Test ID | Depends on |
|---|---|---|---|---|---|
| C6 | STT costs ~0.8 s flat + ~27 ms/s, all dead time | medium | L | `P2-C6` | `M1` ✅ |
| B8 | Chat system prompt is not cache-prefix friendly | medium | L | `P2-B8` | `M2`, contract ships first, harness run |
| C1c | Filler covers a fifth to a third of the silence it masks | medium | M | `P2-C1c` | `B8`, `C6` (they set its target) |
| D3 | Prospect text renders before its audio | medium (product decision) | M | `P2-D3` | a product decision; `B5c` item 2 ✅ |
| C5 | Cold Cartesia WebSocket costs ≈ 450 ms on a call's first sentence | medium | S | `P2-C5` | only if `F2·hold` is lifted |

### C6 — STT costs ~0.8 s flat plus ~27 ms per second of audio

**Evidence.** [measurements.md §3.1](measurements.md#31-cost-model--measured-2026-08-01-m1). Client-observed
STT is **810 ms fixed + 26.6 ms per second of audio** (n = 5 per length, four lengths, staging). Of the
810 ms intercept, 628 ms is provider-side and only 182 ms is the browser→gateway upload.

**Why the framing matters.** At the utterance lengths a real call produces, **the fixed cost is the
larger term**. A fix aimed purely at "long phrases are slow" would chase the smaller half.

**Proposed fix.** Segment audio on silence boundaries and transcribe incrementally, or move to an STT
that streams. This is the only approach that attacks **both** terms — overlapping transcription with
speech removes the slope, and starting before the utterance ends removes most of the intercept. It
also shortens the window in which `E7` can misfire.

**Validation.** Re-run `stt-sweep.js` at the same four lengths, `n ≥ 5`, and compare **both** numbers
against 26.6 ms/s and 810 ms. Flattening the slope while leaving the intercept intact is a near-miss,
not a win.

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

**Proposed fix.** Split the system prompt into two messages: (1) the static rules, output contract and
warmth semantics (chars 230–9974, unchanged for every call and every tenant); (2) the persona identity
header, difficulty block, personality overlay and campaign context. The first block becomes a stable
shared prefix across all Train traffic.

**The risk this carries is larger than a re-ordering.** The identity line is currently the *first*
thing the model reads ("You are {{name}}, {{title}} at {{company}}…"). The split moves it behind
~2 400 tokens of rules. For a roleplay prompt that is a behavioural change, and the trailing
`{{name}}` at char 10 167 has to be reconciled with wherever identity ends up. Treat "no behaviour
change" as a hypothesis the harness must falsify, not as a given.

**Prerequisites.** Splitting the `chat_system` key in the **`sdr_rp_prompts`** repo plus a
`prompt-contract.ts` change — and per the root `CLAUDE.md` the **contract ships first**
(`promptContractHash` is pre-flighted at deploy). `chat_matrix_*` / `chat_personality_*` carry the
`noPlaceholders` contract rule, so the split must not move a placeholder into a position where those
substituted bodies get rescanned. Per [AGENTS.md](AGENTS.md#3-testing-required-not-optional) this is a
prompt change and is **gated by a train-eval harness run before it ships**.

**Validation.**
1. ~~Count tokens~~ — **done** ([§7](measurements.md#7-prompt-shape-the-b8-pre-check)): ~2 560 tokens,
   threshold cleared. Re-run against the live `promptsVersion` before building.
2. Confirm the provider actually reports cache reads: cached-token counts in the response usage
   metadata must rise from ~0. **If they do not rise, stop** — the rest of the task is worthless. This
   is `M2`.
3. Measure TTFT p50 over `n ≥ 20` turns before and after: same model, same scenario mix, same time of day.
4. Harness scorecard against the 06-01 baseline (the 07-31 run is n = 2 and cannot serve): 0
   cooperative breaks, 0 fake-call breaks, 0 warmth-flat, 0 leakage — and specifically check persona
   identity fidelity (right name, no drift), since that is what the re-ordering puts at risk.

### C1c — The filler covers a fifth to a third of the silence it masks

**Evidence.** [measurements.md §5](measurements.md#5-filler-coverage). Clips are 0.70–1.10 s, the
1200 ms cap never binds, and the chain the filler is seeded to cover runs 2.7–4.9 s — leaving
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

**Validation.** Completion count over a week ≈ number of `call_sessions` rows started, and a deliberate
mid-call tab close still produces a completion.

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

### R8 — Merge the prompt-contract change to `main`

**Severity** high for prompt work · **Size** S

The two repos' contract hashes have diverged
([measurements.md §9.4](measurements.md#94-prompt-contract-divergence-r8-2026-08-01)), so **the next
prompt release will be rejected wholesale** — all 42 prompts — over two prompts that are dead code.
Detail and the fix are in the [risk register](#risk-register) below. **`B8` cannot ship until this is
resolved**, since `B8` is itself a contract change.

---

## Wave 3 — audio quality

**Order: `A6` (check) → `A5` (fix).** `A6` is a catalogue lookup that may retire the permanent half of
`A5`, so it changes `A5`'s scope. Do it first.

**Exit:** the [loudness table](measurements.md#6-asset-loudness) re-run with all packs within ±1.5 dB
mean and no peak above −1.0 dB; a live female-ru call confirms filler and reply match by ear and by
measurement.

### A6 — `noHdVoice` personas pay 695–1008 ms

**Severity** low · **Size** S to check · **Test ID** `P3-A6`

Behaviour is correct and deliberate (`AI_CARTESIA_UNSUPPORTED_PERSONAS=female:ru,female:uk`, tagged
`noHdVoice` rather than `fellBack`), but the users behind those personas get a ~5× slower voice and,
until `A5`, a louder filler than reply.

**Proposed action.** Re-check the Cartesia `sonic-3.5` voice catalogue for female ru/uk. If they now
exist, this is an env-only change (`AI_CARTESIA_VOICE_ID_FEMALE_RU` / `_UK` plus shrinking the
unsupported list) that moves two cells from ~850 ms to ~155 ms. Cheap to check; worth checking on the
same cadence as any other vendor-capability review.

**Validation.** Re-run the [TTFB matrix](measurements.md#21-ttfb-by-route-and-persona-cell--production-2026-07-31);
the two cells must land in the HD band. **Requires a naturalness audition before shipping** — do not
ship a voice on latency alone.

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

### E9 — `audioTier` is captured but rendered nowhere

**Severity** low · **Size** S · **Test ID** `P3-E9`

`reservation.audioTier` is read once, at `TrainPage.tsx:436`, purely to store it in session state
(`useCallSession.ts:110`) — and **no component ever renders it**. A rep bumped to Standard by the
concurrency cap gets no indication of why the voice changed. (For the record: the "Стандартний" chip
visible in smoke tests is `modeBadge`, the HTTP-vs-Realtime lane indicator, unrelated to `audioTier`.)

**Fix.** Either render the badge (needs en + ru + uk strings) or drop the unused field and its type.
**Do not leave it half-wired** — an unrendered field is how a reader concludes a feature exists when it
does not. **Validation:** force overflow with `settings.hdAudio.concurrency: 0` on a test tenant → the
call starts, pins Standard, and the UI says so. If the "drop it" branch is chosen, `typecheck` green
after removing the field from `useCallSession`, `gateway.ts` and `TrainPage` is the whole validation.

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
| **M2** | Does the provider actually report cached tokens for `gpt-5.6-luna`? | `B8`'s entire value rests on it; the prompt-shape measurement only proves the prompt is *shaped* wrongly | The gateway does not record `cached_tokens` today and reading it otherwise means decrypting a tenant credential to call the provider directly. **Track `cachedTokensIn` in `usage_events` as the first task of Wave 2** — it is `B8`'s kill switch and is useful permanently, unlike a throwaway probe | **`B8` — kill switch** |
| M3 | TTFB from a browser on a real consumer network | The TTFB matrix was measured from one client; consumer last-mile RTT is not in it | Re-run `tts-matrix.js` from 2–3 rep locations | confidence in `F5` |
| M4 | Does Cartesia now ship female ru/uk voices? | Retires the permanent half of `A5` | Catalogue lookup | `A6`, `A5` scope |
| ~~M1~~ | ~~STT latency vs utterance length~~ | — | **Answered 2026-08-01** — [§3.1](measurements.md#31-cost-model--measured-2026-08-01-m1) | `C6` ✅ |
| ~~M5~~ | ~~Real `abandoned` completion rate~~ | — | **Answered 2026-08-01** — the rate is unmeasurable; became [`E10`](#e10--call-completions-almost-never-land) | — |
| ~~M6~~ | ~~Was the credential ever correct before the outage?~~ | — | **Answered 2026-08-01** — [§9.1](measurements.md#91-the-e8-outage-bounded-exactly-m6-2026-08-01) | — |

---

## Longer-horizon backlog

Real work, not yet sequenced into a wave. Each carries its own evidence.

**Brain / prompts (`B`)**

- **`B6` — prompt-content realism pack.** Speech-likeness rules, hidden persona backstory, anti-drift
  turn pressure, few-shot matrix cells, a `coach_system` rewrite, personality-overlay rewrites (notably
  `champion`, whose "you want to help the rep succeed" contradicts the anti-coaching frame), and an
  `interpolate()` warning on unresolved tokens. All of it is prompt text in the **`sdr_rp_prompts`**
  repo and all of it is **harness-gated**. The 06-01 collapse modes no longer reproduce, so this is now
  a *realism* pack rather than a *fix a broken prospect* pack — size it accordingly.
- **`B4` — history window.** Cap history at ~16 turns with a zod `.max()`, plus a short generated
  summary of the call opening so early context is not lost. Input tokens currently grow linearly with
  call length. Needs a harness no-regression run.
- **A full-matrix harness run.** Every run since 07-16 has been partial (mostly `cold_call`). The 06-10
  prompt update has still never been re-measured against the 06-01 baseline across the full matrix, and
  the ≤ 20/90 warmth-flat target has no post-fix full-scale confirmation.

**Voice / audio (`A`, `D`)**

- **TTS naturalness audition.** Never run. It was a hard gate in the original migration plan and the
  engine shipped on latency evidence alone. Blind, ≥ 2 raters, per language × difficulty, target ≥ 4/5
  with no language regression. This is also the gate `A6` must pass before shipping a new voice.
- **`A3` — telephony profile and the German question.** An 8 kHz μ-law "phone" profile needs product
  sign-off. Separately: the UI ships en/ru/uk while DE voices exist and DE is offered in the Train setup
  screen — **decide whether German is in launch scope**, because it changes the priority of the
  German-STT observations below.
- **ru/uk female voice.** The OpenAI `marin` fallback is understandable but has a mild Slavic accent and
  drags words. Accepted tradeoff today; source or clone a Cartesia voice to remove it (see `A6`).
- **`D2` — barge-in threshold tuning.** Instrumentation shipped (`bargeInCount` per call); the RMS
  threshold still needs tuning from real false-trigger data, which needs a human with speakers.
  Currently blocked in practice by `E10` — the counter rides on the completion event.

**Transport (`F`)**

- **`F1` — WebSocket audio channel + streaming STT**, and **`F3` — true barge-in on STT partials**
  (confirm speech vs cough via a partial before aborting). `F1` is also the natural home of `C6`: the
  two describe the same fix from different angles. Vendor decision deferred to `F1` itself;
  `gpt-realtime-whisper` is multilingual and GA at $0.017/min, Deepgram is the alternative.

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
| **R8** | **The prompt contract has diverged between the two repos, so any new prompt release is rejected on `main`** | **certain — already true** | A prompt release deploys "successfully" and changes nothing; the environment silently serves the `baseline.json` compiled into the build | See below |
| R2 | The Cartesia key that reached the PM2 logs is exfiltrated | low | Provider account compromise, billed usage | **Accepted exposure** — the owner declined rotation (free-tier test key). Redaction shipped, so the leak path is closed for any future key. Historical prod log lines still hold the old value |
| R3 | `B8`'s re-ordering changes prospect behaviour (name drift, tone) | medium — identity moves behind ~2 400 tokens | Silent quality regression in the core product | Harness run against the 06-01 baseline with explicit identity-fidelity checks; contract ships first; roll back by reverting one prompt release (~15 s) |
| R4 | `C1c` is built against today's gap, then `B8`/`C6` close it → the filler overruns the reply | medium if the "longer clips" option is chosen | Re-introduces the exact defect `FILLER_MAX_MS` was added to prevent | Prefer the adaptive options; assert `fillerEndedAt ≤ firstRealAudioAt` on every turn |
| R5 | The measurements go stale (Cartesia region, gateway region, TTS model, prompt release) | certain over time | The decisions above quietly stop being justified | Every figure carries `n` + date; re-measure on any of those four changes |
| R6 | Run artifacts are lost (`.gitignore:44`) | high | The "before" for every comparison disappears | Already mitigated: every number is inlined in [measurements.md](measurements.md), and `B5c` promoted the probes so the measurement is *repeatable*, not merely recorded |
| R7 | A silent fallback hides the next `E8`-class fault | was high — mechanism now instrumented | Another day of degraded audio nobody reports | **Shipped 2026-08-01**: consecutive-fallback counting on `fellBack` only, surfaced as an amber warning in the Keys modal at ≥ 5 and an amber badge on the tenants row |
| ~~R1~~ | ~~`streamingTts` is enabled before `E6` ships → HTTP 500 on every HD sentence~~ | — | — | **Closed 2026-08-01** — `E6` shipped and was verified live on staging. Enabling the flag now degrades gracefully |

### R8 in detail

The divergence is one unmerged change: on `staging/generate-quality-merge`, `sequences_system` and
`sequences_user_template` are widened from "no variables" to `vars: ['tenantContext']` and
`vars: ['context','sequenceLength']`. Release `v2026.08.01-1` uses those placeholders, so under `main`'s
contract it fails validation and **the whole 42-prompt bundle is rejected** — over two prompts that are
dead code (`routes/ai/sequences.ts` builds its prompt inline and never reads them).

Production is unaffected only because its `PROMPTS_DIR` still points at `v2026.07.31-6`, which predates
the divergence. **The next prompt release will hit this on prod too.**

The `promptContractHash` pre-flight does not prevent it: it compares the artifact against the app at
*prompt-deploy* time, which protects against prompts running ahead of code. Here the artifact stayed put
and the **app moved backwards** underneath it. There is no guard for that direction — an inherent cost
of independent deploys.

**Fix:** merge the `prompt-contract.ts` change to `main` before the next prompt release, per the
contract-first rule in the root `CLAUDE.md`. Until then, treat `promptsSource: "bundled"` on `/health`
as "this environment is not running the prompts you think it is".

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
- [ ] Prompt or model change (**`B8`**, **`B6`**) → train-eval harness scorecard before it ships, and
      record `promptsVersion` from `GET /health` — the app git SHA no longer pins prompt behaviour.
- [ ] User-facing strings (**`E9`**, possibly **`D3`**) ship in en + ru + uk.
- [ ] `lint` / `typecheck` / `build` green; `graphify update .` if code changed.
