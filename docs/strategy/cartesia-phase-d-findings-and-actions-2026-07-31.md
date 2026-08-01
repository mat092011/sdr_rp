# Cartesia Phase D — Findings, Roadmap, and Validation Procedures

**Date:** 2026-07-31 · **Source run:** [test-reports/2026-07-31-phase1.5-stress-test-report.md](test-reports/2026-07-31-phase1.5-stress-test-report.md)
**Environment measured:** production — `https://neurobound.tech` / `https://api.neurobound.tech`, app git `635d35a` (main), prompts `v2026.07.31-6`, chat model `gpt-5.6-luna`
**Plan:** [cartesia-migration-plan-2026-07-24.md](cartesia-migration-plan-2026-07-24.md) · **Prior:** [cartesia-phase-c-handoff-2026-07-31.md](cartesia-phase-c-handoff-2026-07-31.md) · [cartesia-phase-e-handoff-2026-07-31.md](cartesia-phase-e-handoff-2026-07-31.md)

**What this document is.** The source report records *what was measured*. This one turns it into *what to
do about it*: a prioritised roadmap in §5, with a re-measurement procedure per item so each fix can be
proven rather than assumed. Nothing here has been implemented. No task is started.

**Revision 2 (2026-07-31, post-validation).** Every figure and code citation was re-verified against the raw
run artifacts and the tree at `635d35a`. Corrections and additions are marked ⟲ inline; §2.6 and §6 are new.
The one substantive correction: the Phase D basis in §1 was restated — see F5.

> **Artifact retention warning.** The raw run artifacts live in `.agents/skills/train-eval/runs/20260731-phaseD/`,
> which is **gitignored** (`.gitignore:44`) and therefore machine-local and impermanent. Every number
> needed for future comparison is inlined in §2 and §4 of this document on purpose — do not rely on the
> run directory still existing.

---

## 0. Where the service stands today

One paragraph so this document can be read cold.

**Audio transport is solved and is not the bottleneck.** Cartesia HD serves a sentence in ~150 ms from the
browser, four to eight times faster than the OpenAI baseline it replaced, and comfortably inside the
Phase C target band. Streaming and whole-clip REST are indistinguishable at this granularity.

**The bottleneck moved to the language model and to speech-to-text.** Chat time-to-first-token is
1.6–2.2 s — roughly an order of magnitude above TTS TTFB — and STT runs after the whole utterance is
uploaded, before any of that starts. Everything the user experiences as "slow" now lives there.

**Three defects can break a call outright**, and none of them is audible as a failure: a credential with
trailing whitespace silently routed 100 % of production speech to the fallback engine for at least a day
(E8); a throwing WebSocket constructor turns any HD outage into an HTTP 500 instead of a graceful
downgrade (E6); and the idle nudge interrupts, then hangs up, a rep who simply talks for 45 s (E7).

**Two defects are audible and constant**: the filler covers under half the silence it exists to mask
(C1c), and prospect text appears on screen up to 1.5 s before the voice says it (D3).

Roadmap in §5. Everything is `proposed`; nothing is started.

---

## 1. Decisions recorded

| ID | Decision | Basis | Revisit when |
|---|---|---|---|
| **F5** | **Phase D (browser-direct `access_token` streaming) — NO-GO** | Client-observed TTS TTFB in production is **~150 ms end to end** (§2.1) — browser → EU gateway → Cartesia US → first audio byte. That already sits inside Phase C's target band of "provider-streaming levels (~40–150 ms + RTT)", so the whole gateway detour is bounded by a margin smaller than the run-to-run spread of a single route. A browser-direct path has nothing material to recover, while it would forfeit the Standard-engine fallback, the server-side TTS cache, usage attribution, and the server-side engine pin. ⟲ | Only if a future measurement isolates the browser→gateway leg and shows it dominating TTFB. Nothing in §2.1 does. |
| **F2·hold** | **Phase C streaming stays dark** (`settings.features.streamingTts` unset) | Functionally correct on prod, but not meaningfully faster than REST at per-sentence granularity — one context per sentence with `continue:false` hands Cartesia the whole sentence either way. Its win would come from cross-sentence streaming, explicitly deferred in Phase C. **It must also stay dark until E6 lands** — see the warning below. | After **E6** lands, and only if cross-sentence streaming is picked up. |

> ⟲ **Correction to the original basis for F5.** The first revision justified the NO-GO with "streaming
> median 164 ms vs REST median 155 ms". That comparison is not sound and it is not needed:
>
> 1. The 164 ms median **includes the 583 ms cold-socket cell**, which this document elsewhere files as a
>    fixable defect (C5). Labelling it "warm" was wrong. Warm-only medians are **REST 151 ms (n=5) vs
>    streaming 136 ms (n=5)** — streaming is nominally *faster*, not slower.
> 2. Both routes traverse the gateway, so the delta between them measures **transport granularity**, not
>    the cost of the gateway hop. It cannot answer the Phase D question either way.
>
> At n = 1 per cell all of these differences are inside noise; the honest reading, and the one the source
> report gives, is that the two routes are **indistinguishable**. The NO-GO stands on the absolute figure
> in the table above, not on a directional comparison between routes.

> ⚠️ **Live risk behind F2·hold.** `AI_TTS_STREAMING_ENABLED` **defaults to `true`**
> ([config.ts:77-80](../../gateway/src/config.ts#L77)). Streaming is dark today only because the tenant
> flag is unset — production is **one `settings.features.streamingTts` write away** from serving HTTP 500
> on every HD sentence while E6 is unfixed. Do not enable it for any tenant, including for a demo, before
> E6 ships. ⟲

Both decisions are latency-driven and depend on the measurements in §2 remaining valid. Re-check them if
the Cartesia region, the gateway host region, or the TTS model changes.

### 1.1 ID map — this document vs the source report ⟲

The source report numbers its defects **F1–F7** in discovery order. Those are not task IDs: `F` is the
real-time-transport workstream letter (AGENTS.md §5) and F1–F4 are already allocated in
[phase-3-realtime-transport.md](phase-3-realtime-transport.md). This document re-files every finding under
its correct workstream letter. **Read this table before cross-referencing the two documents** — `F2` and
`F5` mean different things in each.

| Source report | This document | Workstream |
|---|---|---|
| F1 — credential with trailing whitespace | **E8** | E = governance/resilience |
| F2 — WebSocket constructor escapes fallback | **E6** | E |
| F3 — idle nudge fires while rep is speaking | **E7** | E |
| F4 — filler/reply loudness differs by ≈ 8 dB | **A5** | A = TTS/voice |
| F5 — prospect text renders before its audio | **D3** | D = audio |
| F6 — filler bank prefetched twice | **C1d** | C = latency |
| F7 — `audioTier` captured but never rendered | **E9** | E |
| (report §Verdict) Phase D go/no-go | **F5** | F = real-time transport |
| (report §Verdict) Phase C streaming hold | **F2** | F |
| (report §Method + Appendix) harness gaps | **B5c** | B = brain/prompts/harness |
| — (new, from §2.2 analysis) chat TTFT | **B8** | B |
| — (new, from §2.3 analysis) filler coverage | **C1c** | C |
| — (new, operator report) STT scaling | **C6** | C |
| — (new, from §2.1) cold WebSocket | **C5** | C |
| — (new, from §2.1) `noHdVoice` cost | **A6** | A |

**Numbering basis** (verified 2026-07-31): `E6–E9` follow `E5`, the highest E in use
([cartesia-migration-plan-2026-07-24.md](cartesia-migration-plan-2026-07-24.md) Phase E steps E0–E5, and
test rows `P3-E1…P3-E4`). `C1c/C1d` follow task `C1a` and test row `P2-C1b`. `B5c` follows test rows
`P15-B5a`/`P15-B5b`. `A5/A6`, `B8`, `C5/C6`, `D3`, `F5` are the next free numbers in their letters. No
renumbering is required.

---

## 2. Reference measurements (the "before" for every future comparison)

All figures are production, 2026-07-31, EU gateway (Hetzner hel1) → Cartesia US, measured **from a real
browser** (the probes run in-page via `agent-browser`, so every number includes the browser→gateway leg).
Sample sizes are small and stated per table; treat them as a reference point, not a locked baseline.

### 2.1 TTS TTFB by route — the Phase D evidence

Method: identical text per cell, unique per-(cell, route) suffix so no cache hit can flatter a number;
requests back-to-back at 400 ms pacing, so the WebSocket is warm after the first cell. n = 1 per cell.

| Cell | REST `/ai/tts` | Streaming `/ai/tts/stream` | Streaming content-type |
|---|---|---|---|
| en male | 211 ms | 583 ms ← cold socket | `audio/pcm` |
| en female | 147 ms | 136 ms | `audio/pcm` |
| de male | 142 ms | 206 ms | `audio/pcm` |
| de female | 151 ms | 124 ms | `audio/pcm` |
| ru male | 185 ms | 193 ms | `audio/pcm` |
| uk male | 159 ms | 136 ms | `audio/pcm` |
| **HD median, all cells** | **155 ms** | **164.5 ms** | — |
| **HD median, warm only** (en male dropped, n = 5) ⟲ | **151 ms** | **136 ms** | — |
| ru female (`noHdVoice`) | 1008 ms | 752 ms | `audio/mpeg` |
| uk female (`noHdVoice`) | 695 ms | 919 ms | `audio/mpeg` |

Quote the **warm-only** row for any route-vs-route comparison and the **all-cells** row for
"what does a call actually pay". Mixing them is what produced the error corrected in §1.

Prior locked baselines for context: Cartesia REST staging **313 ms p50 warm (2026-07-27, n = 23 of 24 —
the first call paid a 1194 ms cold start)** ⟲; OpenAI 1246 ms p50 (2026-07-16, n = 74).

### 2.2 Perceived-latency chain — one Train turn, end to end

Measured on the real routes (`/ai/chat/stream` then the TTS route), n = 1 per row.

| Run | first token (text visible) | first sentence complete | TTS TTFB | first audio | **text lead** |
|---|---|---|---|---|---|
| stream, broken key ¹ | 1919 ms | 1920 ms | — (HTTP 500) | — | — |
| REST, broken key ¹ | 1712 ms | 1713 ms | 1479 ms | 3192 ms | **1480 ms** |
| stream, fixed key | 1612 ms | 1613 ms | 418 ms | 2031 ms | **419 ms** |
| stream, fixed key | 2202 ms | 2204 ms | 645 ms | 2849 ms | **647 ms** |

¹ ⟲ **Not comparable to anything future.** These two rows were measured while the production credential
still carried the trailing space (E8), so their TTS leg is the OpenAI fallback, not Cartesia, and the
streaming row is the E6 500. They are kept only to show what the outage cost. **Never re-compare against
them** — the "before" for D3 and B8 is the two `fixed key` rows.

All four opened with a 4-token first sentence, so the text-lead figures are a **best case**; the gap grows
with first-sentence length, and mid-call first sentences in the same run's transcripts ran 47–94 characters.

**Chat time-to-first-token is 1612–2202 ms — roughly an order of magnitude above TTS TTFB.** This is the
single largest term in the chain and is not an audio problem.

### 2.3 Filler coverage vs the gap it must mask ⟲

| Quantity | Value | Source |
|---|---|---|
| Filler clip duration (en male, 9 clips) | 0.696 – 1.104 s (median 0.768 s) | `ffprobe` on `gateway/assets/fillers/cartesia/en/male/*.mp3` |
| Hard cap on filler playback | 1200 ms — **never binds today**, the longest clip is 1.104 s | `FILLER_MAX_MS`, [useTtsQueue.ts:23](../../frontend/src/features/train/useTtsQueue.ts#L23) |
| First real audio after turn submit | 2031 – 2849 ms | §2.2 |
| **Uncovered silence after the filler ends** | **0.93 – 2.15 s** | derived: `2031 − 1104` … `2849 − 696` |

⟲ The first revision gave this range as "≈ 0.8–1.6 s", derived from the 1200 ms cap rather than from the
real clip durations. Since no clip reaches the cap, that understated the gap by 35–50 %. Two consequences:

- The filler covers roughly **a quarter to a third** of the silence it exists to mask, not "under half".
- Any proposed fix phrased as "stop `FILLER_MAX_MS` truncating the clip" is a non-fix: it truncates
  nothing. See C1c.

This is measured from the chat request; a real turn also pays STT first (C6), so the true gap is larger.

### 2.4 Asset loudness

`ffmpeg -filter:a volumedetect`, en male:

| Pack | mean_volume | max_volume |
|---|---|---|
| `fillers/cartesia/en/male/neutral-1.mp3` | −18.0 dB | −3.6 dB |
| `fillers/openai/en/male/neutral-1.mp3` | −25.9 dB | −13.1 dB |
| `openers/cartesia/en/male.mp3` | −18.5 dB | −2.0 dB |
| `openers/openai/en/male.mp3` | −23.6 dB | −6.0 dB |

Cartesia masters ≈ **8 dB** hotter than OpenAI across the full Cartesia filler set (mean −16.6 to −19.7 dB,
peaks −2.6 to −4.2 dB, n = 9 — re-verified 2026-07-31).

### 2.5 Conversation quality (no regression)

n = 2 calls, `cold_call × realistic`, 4 seller turns each.

```
conversations run:            2
cooperative breaks:           0 / 2
fake-call breaks:             0 / 2
warmth-flat conversations:    0 / 2     (baseline 06-01: 74/90)
markdown/stage-direction leaks: 0
wrong-language replies:       0
length/format violations (>3 sentences): 0
```

Warmth moved on every turn: bad-seller 5 → 0 (−2, −2, −2, −3), very-good-seller 5 → 10 (+1, +2, +1, +2).

n = 2 confirms *no regression*; it cannot move the 06-01 baseline. Any prompt change (B8) needs a full
harness run against that baseline, not a repeat of this.

### 2.6 Prompt-prefix measurement — the B8 pre-check, already done ⟲

B8's validation step 1 ("count the tokens, the idea may be dead below ~1024") was run during this review
against the deployed prompt bundle (`gateway/src/prompts/baseline.json`, byte-identical to
`sdr_rp_prompts/generated/prompts.json`). It passes with room to spare:

| Quantity | Value |
|---|---|
| `chat_system` template | 10 252 chars ≈ **2 560 tokens** |
| Placeholder occurrences (7 distinct) | 8 |
| Offsets | 8 `{{name}}` · 18 `{{title}}` · 31 `{{company}}` · 57 `{{callType}}` · 120 `{{language}}` · 210 `{{personalityNote}}` · 9974 `{{difficultyPrompt}}` · 10167 `{{name}}` |
| **Cacheable prefix today** | chars 0–8 → **~2 tokens** |
| Contiguous static span (chars 230 → 9974) | 9 744 chars ≈ **2 436 tokens** |
| `campaignNote` | appended *outside* `interpolate` ([train-prompt-builder.ts:48](../../gateway/src/services/train-prompt-builder.ts#L48)) — already a suffix |

So the prompt is one identity header (chars 0–230) followed by ~2 400 tokens of static rules, then a
difficulty block and a trailing name reference. The hypothesis in B8 is confirmed quantitatively, and the
prefix is large enough for automatic caching to be worth attempting. **Re-run this count before building**
— the prompt repo deploys independently of the app, so these figures are pinned to `v2026.07.31-6`.

---

## 3. Findings and proposed actions

Severity is operational impact, not effort. Size is t-shirt: **S** ≈ hours, **M** ≈ a day, **L** ≈
multi-day or needs a decision first.

> **Status, 2026-08-01.** Wave 1 (**E8, E6, E7**) and the Wave 0 probe promotion (**B5c** items 1–3)
> are **done on branch `fix/phase-d-wave1-p0`** — 126 gateway + 68 frontend tests, lint/typecheck/build
> green, and all three defects **verified live on staging** (`P3-E6` / `P3-E7` / `P3-E8` in
> [testing-and-acceptance.md](testing-and-acceptance.md)). **`F2·hold` is unblocked.** Outstanding: the
> merge to `main`, and the **M1 / M2** measurements. **Key rotation was declined by the owner** — the
> exposed credential is a free-tier test key; the redaction closes the leak path for any future one.
> Every other item below remains `proposed`.

| ID | Finding | Severity | Size | Lands in | Test ID | Depends on |
|---|---|---|---|---|---|---|
| E8 | Provider key stored with trailing whitespace → silent total engine outage; key also leaks to logs | critical | S | [phase-3](phase-3-realtime-transport.md) | `P3-E8` | code done; rotation pending |
| E6 | WebSocket constructor `TypeError` escapes the Standard-engine fallback → HTTP 500 | high | S | [phase-3](phase-3-realtime-transport.md) | `P3-E6` | code done; live check pending |
| E7 | Idle nudge fires while the rep is still speaking; hangup follows at 90 s | high | S | [phase-3](phase-3-realtime-transport.md) | `P3-E7` | code done; live check pending |
| C1c | Filler covers roughly a third of the silence it exists to mask | medium | M | [phase-2](phase-2-perceived-latency-and-resilience.md) | `P2-C1c` | B8, C6 (target depends on them) |
| D3 | Prospect text renders 0.4–1.5 s before its audio | medium (product decision) | M | [phase-2](phase-2-perceived-latency-and-resilience.md) | `P2-D3` | product decision |
| B8 | Chat system prompt is not cache-prefix friendly → avoidable TTFT | medium | L | [phase-2](phase-2-perceived-latency-and-resilience.md) | `P2-B8` | §2.6 ✅, contract ships first, harness run |
| C6 | STT latency scales with utterance length; unmasked | medium | L | [phase-2](phase-2-perceived-latency-and-resilience.md) | `P2-C6` | measurement first |
| C5 | Cold Cartesia WebSocket costs ≈ 450 ms on the first sentence of every call | medium | S | [phase-2](phase-2-perceived-latency-and-resilience.md) | `P2-C5` | E6; only if streaming is enabled |
| A5 | Filler/reply loudness differs by ≈ 8 dB across engines; no gain stage exists | medium | M | [phase-3](phase-3-realtime-transport.md) | `P3-A5` | A6 (may shrink its scope) |
| A6 | `noHdVoice` personas (female ru/uk) pay 695–1008 ms | low | S to check | [phase-3](phase-3-realtime-transport.md) | `P3-A6` | Cartesia catalogue; audition |
| C1d | Filler bank prefetched twice per call (18 requests) | low | S | [phase-2](phase-2-perceived-latency-and-resilience.md) | `P2-C1d` | — |
| E9 | `audioTier` captured but rendered nowhere | low | S | [phase-3](phase-3-realtime-transport.md) | `P3-E9` | i18n en+ru+uk |
| B5c | Harness lacks streaming-route and text-vs-voice coverage; UI checklist stale | low | S | [phase-1.5](phase-1.5-realism-and-harness.md) | `P15-B5c` | items 1–3 done |
| E10 | Call-completion events almost never land, so `abandoned` is unmeasurable | medium | M | [phase-3](phase-3-realtime-transport.md) | `P3-E10` | — |
| E11 | HD concurrency cap is set to 15 regardless of the account's real Cartesia tier | medium | S | [phase-3](phase-3-realtime-transport.md) | `P3-E11` | confirm the tier |

**E10 and E11 were found on 2026-08-01 while implementing Wave 1**, not during the Phase D run. Their
evidence is in §4.1.

**Filing rule used for "Lands in"**: each item goes where its parent task already lives — the Cartesia
migration (A/E workstreams) is logged in phase-3, the filler and perceived-latency work (C/D) in phase-2,
the harness (B5) in phase-1.5. B8 is a B-workstream task but a phase-2 concern (perceived latency), and is
filed there.

---

### E8 — Trailing whitespace in a provider credential causes a silent engine outage

**Evidence.** Production log, before the fix:

```
{"level":50,"provider":"cartesia","model":"sonic-3.5",
 "message":"Header 'X-API-Key' has invalid value: 'sk_car_…uK '","msg":"cartesia request failed"}
{"level":40,"primary":"cartesia","fallback":"openai",
 "code":"AI_PROVIDER_REQUEST_FAILED","msg":"TTS primary failed — falling back"}
```

The stored key ended in a space, which is not a legal HTTP header value. For as long as that row was in
place, Cartesia **never once ran in production**: every reply was voiced by the OpenAI fallback at
677–2128 ms instead of ~155 ms, `/ai/tts/stream` returned 500 (E6), and fillers still came from the
Cartesia pack because the asset routes follow the *pinned* engine — so every call paired a Cartesia filler
with an OpenAI reply, producing both a voice change and the 8 dB jump in A5.

⟲ **Confirmed and bounded, 2026-08-01 (§4.1, M6).** The `tenant_ai_provider_credentials` row (Platform
tenant) was written 17:32 UTC and re-saved correctly at 18:24 UTC. `usage_events` shows the **first
fallback at 17:32:37 UTC and the last at 18:23:57 UTC — a 51-minute outage over 18 spoken replies** —
with no `tts_generated` row of any kind before it and Cartesia's first successful synthesis at
18:24:37 UTC. The very first production TTS request after the cutover carried the bad key, so "never
ran in production" is literally accurate.

The fallback is what made this silent: it converted a total outage into "sounds like the old voice and it's slow".

**Proposed fix.**
1. Trim whitespace when writing a credential in the admin Keys path, and defensively on read.
2. Validate a key before storing it — one live provider call, surfacing the failure in the modal instead of
   accepting a key that cannot work.
3. **Redact provider error bodies before logging.** The message embeds the key, so the Cartesia key is
   currently sitting in plaintext in the production PM2 logs and must also be rotated once redaction ships.
4. Surface a persistent admin warning when a tenant's primary TTS engine has been falling back for more
   than N consecutive requests — this class of fault should not be inaudible. The `fellBack` flag is
   already tracked per usage event, so the signal exists; only the surfacing is missing.

**Validation.**
- Unit: a credential saved as `"key "` is stored and read as `"key"`.
- Manual: paste a key with a trailing space → the modal rejects it with the provider's error.
- Log check: `pm2 logs gateway | grep -c "sk_car_"` returns **0** after a forced provider failure.
  ✅ Verified on staging 2026-08-01: the forced failure logged
  `Header 'X-API-Key' has invalid value: '[REDACTED]'` and the grep returned 0 in both log files.
  **Rotation was declined** (free-tier test key) — so the historical prod log lines still hold that
  value. That is an accepted exposure, not an open task; the fix prevents recurrence.
- Regression for the silent-outage class: force a bad key, confirm the fallback still serves audio **and**
  that the condition is visible somewhere an operator will see it.
- **Key rotation is part of done**, not a follow-up — the current key is in the logs.

---

### E6 — A throwing WebSocket constructor escapes the Standard-engine fallback

**Evidence.** With the bad key, `POST /ai/tts/stream` returned `500 INTERNAL_ERROR`:

```
TypeError: Type error
  at WebSocket (unknown)
  at defaultSocketFactory (services/ai/adapters/cartesia-ws.js:6:52)
  at acquire (cartesia-ws.js:110:29)  →  streamContext  →  streamSpeech  →  captureGeneratorForCache
```

(The `:6` and `:110` in that trace are offsets in the **compiled `.js`**, not the TypeScript source.)

REST fell back correctly on the identical fault, so the two transports disagreed on the same failure.

**Root cause — confirmed in the tree at `635d35a`.** Phase C's design states every pre-audio error
"funnels through the existing Standard-engine fallback *before response headers commit*". That holds for
`AiProviderError`, but [`defaultSocketFactory`](../../gateway/src/services/ai/adapters/cartesia-ws.ts#L25)
(**line 25** ⟲, reached via `acquire` at [:139](../../gateway/src/services/ai/adapters/cartesia-ws.ts#L139))
throws a raw `TypeError` **synchronously from the constructor**, and the facade's fallback branch is
guarded by [`error instanceof AiProviderError`](../../gateway/src/services/ai/ai-api.service.ts#L446) —
so the `TypeError` walks straight past it to the route's 500 handler.

**Proposed fix.** Wrap the socket construction so any throw becomes an `AiProviderError`. This is the
difference between "HD is down, calls continue on Standard" and "HD is down, calls 500".

**Validation.**
- Unit (extends `gateway/test/cartesia-ws-client.test.ts`): inject a socket factory that throws synchronously →
  expect `AiProviderError`, not `TypeError`.
- Unit (facade): with a throwing factory, `synthesizeSpeechStream` resolves to the `mp3` fallback branch.
- Live: set a deliberately malformed key on a test tenant with `streamingTts` on → `/ai/tts/stream` must
  return **200 `audio/mpeg`** with `fellBack: true` in the usage event, never 500.

**Why this is P0 despite streaming being dark.** `AI_TTS_STREAMING_ENABLED` defaults to `true`
([config.ts:77-80](../../gateway/src/config.ts#L77)), so the only thing standing between production and
these 500s is an unset tenant flag that an admin can set from the UI. Until E6 lands, treat
`settings.features.streamingTts` as a production incident switch. ⟲

---

### E7 — The idle nudge fires while the rep is still speaking

**Evidence.** Reservation response confirms prod runs the defaults: `nudgeMs: 45000`, `hangupMs: 90000`,
`nudgeText: "Hello? Can you still hear me?"`, `signOffText: "I think we've lost the connection…"`.
`AI_IDLE_NUDGE_MS` / `AI_IDLE_HANGUP_MS` are unset in the prod env
([config.ts:101-102](../../gateway/src/config.ts#L101) confirms the defaults).

**Root cause.** [TrainPage.tsx:387-389](../../frontend/src/features/train/TrainPage.tsx#L387-L389):

```ts
useEffect(() => {
  if (isRecording) noteRepActivity();
}, [isRecording, noteRepActivity]);
```

An effect runs on dependency *change*, and `noteRepActivity` is a `useCallback` with an empty dep list, so
it is stable — meaning this effect fires only when `isRecording` flips. Rep activity is therefore recorded
once, at the instant recording starts, and never while it continues. A rep speaking one continuous stretch
longer than 45 s is interrupted with the mic still open; at 90 s the prospect signs off and the call
completes as `abandoned`.

Compounding it: `active` includes `session.state === 'processing'`
([TrainPage.tsx:353](../../frontend/src/features/train/TrainPage.tsx#L353)), and
`useIdleCallLifecycle` only re-seeds its clock when `active` itself changes — a transition *within* the
active set (`active` → `processing`) does not reset it. So STT + LLM time counts as silence, which is why
long utterances (slow STT, see C6) are hit twice.

The comment above the effect — "Recording covers hands-free/PTT alike" — shows the intent was for the
recording *state* to hold the clock; the implementation samples only its edge.

⟲ **One consequence to state accurately.** The nudge does play out while the microphone is open, but the
recorder opens the stream with `echoCancellation: true, noiseSuppression: true`
([useAudioRecorder.ts:86](../../frontend/src/features/train/useAudioRecorder.ts#L86),
[useBargeIn.ts:55](../../frontend/src/features/train/useBargeIn.ts#L55)), so browser AEC should suppress
most of the bleed. The defect worth fixing is the interruption and the `abandoned` hangup, not audio
feedback; do not size the work around the feedback story.

**Proposed fix.** Hold the clock while `isRecording` is true (tick a reset, or treat recording as an explicit
hold that suppresses nudge and hangup outright). Exclude `processing` from the active window, and suppress
the nudge while TTS is playing.

**Validation.**
- Unit (extends `frontend/src/__tests__/useIdleCallLifecycle.test.ts`): with recording held true across a
  fake-timer advance past `nudgeMs`, `onNudge` is **not** called; released, the clock resumes from release.
- Unit: with `session.state` moving `active → processing → active`, the clock must not advance during
  `processing` (guards the second half of the root cause, which is easy to fix and easy to forget).
- Live: hold-to-talk for 60 s in one utterance → no interruption; go silent for 45 s → nudge fires as designed.
- ⚠️ **The two `abandoned`-rate checks originally listed here are not currently runnable** — §4.1 M5
  found only 4 call completions in 30 days and **zero** carrying `abandoned`, so there is nothing to
  count. Validate by ear plus the unit tests until completion tracking is understood.

---

### C1c — The filler covers roughly a third of the silence it exists to mask

**Evidence.** §2.3 — clips are 0.70–1.10 s (the 1200 ms cap never binds), first real audio lands at
2.0–2.9 s measured from the chat request, leaving 0.93–2.15 s of silence after the filler ends.

⟲ **Worse once STT is counted (§4.2).** The filler is seeded in `runStream` **before** transcription
([useStreamingTurn.ts:97](../../frontend/src/features/train/useStreamingTurn.ts#L97) — verified; the
comment there says it masks "STT + LLM TTFB + TTS TTFB"), so it is already meant to cover the *whole*
chain, not just the part after the chat request. Against a real turn of 2.7–4.9 s, a 0.70–1.10 s clip
leaves **≈ 1.6–4.2 s uncovered** — the filler covers roughly a fifth to a third of what it exists to mask.

**Proposed fix.** ⟲ The original "let the clip run past `FILLER_MAX_MS`" idea is dropped — the cap
truncates nothing today. Real options, cheapest first:

1. **Queue a second (and third) filler** from the same warmth bucket when the first ends and no real slot
   is ready. The bank already holds 3 variants per bucket and rotation exists.
2. **Hold a low "line noise" bed** under the whole gap, faded out when the reply starts. Covers an
   arbitrary gap length with one asset.
3. Lengthen the generated clips toward ~2 s.

> **Sequencing warning — read before picking option 3.** C1c and the latency work pull in opposite
> directions: B8 and C6 exist to *shrink* the very gap C1c is padding. A 2 s clip sized against today's
> 2.0–2.9 s gap becomes an overrun the moment TTFT drops by a second, and overrunning the reply is
> precisely the failure `FILLER_MAX_MS` was added to prevent. **Prefer options 1 or 2**, which adapt to
> whatever the gap turns out to be, and re-derive the target after the P2 wave lands.

**Validation.** Instrument the client for `fillerEndedAt` → `firstRealAudioAt` and require the p50 uncovered
gap to be **≤ 200 ms**; re-measure the §2.3 row with n ≥ 10 turns. Guard against the opposite failure — the
filler must still never overrun the reply, so assert `fillerEndedAt ≤ firstRealAudioAt` on every turn, not
just at p50.

---

### D3 — Prospect text renders before its audio

**Evidence.** §2.2 — text lead **419–647 ms** with a healthy engine, **1480 ms** on the degraded path (that
last figure is historical only, see footnote ¹), and these are best cases (4-token first sentences).

**Root cause.** Structural, not a defect: `useStreamingTurn` calls `setStreamingContent` on **every token**
([useStreamingTurn.ts:65](../../frontend/src/features/train/useStreamingTurn.ts#L65)) while `ttsQueue.enqueue`
fires only once `splitIntoSentences` sees a **completed** sentence
([useStreamingTurn.ts:70](../../frontend/src/features/train/useStreamingTurn.ts#L70)). Text is therefore always
ahead by (time to finish the first sentence) + (TTS TTFB), and the lead grows with sentence length.

**Proposed fix — product decision required.** Options, in ascending effort:
1. Render not-yet-spoken text dimmed; reveal fully as each sentence starts playing. Cheap, keeps readers happy.
2. Reveal text sentence-by-sentence in step with playback — the queue already knows when a slot starts.
   Best fidelity to a real call.
3. Withhold the bubble until first audio. Simplest, but penalises users who read rather than listen.

Recommend 2, with 1 as an interim. Note the filler was designed to mask *silence* and does; it cannot mask
text that is already on screen.

**The decision to put to the product owner, in one line:** *is Train a call simulator (the rep should only
know what they have heard) or a coached transcript (reading ahead is a feature)?* Option 2 answers "call
simulator", option 3 answers it harder, option 1 refuses to answer. Everything else follows.

**Validation.** Instrument `textShownAt` and `audioStartedAt` per sentence; require |lead| ≤ 150 ms at p50.
Re-run the §2.2 probe against a mid-call turn (not turn 0) so the first sentence is representative — the
existing probe always sends `turnIndex: 0` with empty history and therefore always elicits a short opener
(B5c item 2 fixes the probe; do that first or this measurement repeats the same under-report).

---

### B8 — The chat system prompt is not cache-prefix friendly

**Evidence.** Chat TTFT 1612–2202 ms (§2.2) dominates the perceived-latency chain. Prompt-shape
measurements in **§2.6**.

**Root cause — confirmed, with figures.** ⟲ `buildChatPromptParts`
([train-prompt-builder.ts:52](../../gateway/src/services/train-prompt-builder.ts#L52)) returns four parts:

```
[ system: buildBaseSystemPrompt(...)     ← chat_system, interpolated
, ...history
, system: warmthNote                     ← per-turn, sits after history
, user:   userMessage ]
```

Two corrections to the first revision: it is **two** `system` messages, not one (the second is the per-turn
warmth note, which sits *after* history and so does not affect the prefix); and **`difficultyLabel` is
never substituted into the template** — it is an allowed contract var used only to select the
`chat_matrix_*` key at [:27-29](../../gateway/src/services/train-prompt-builder.ts#L27). The actual
substituted vars are `name`, `title`, `company`, `callType`, `language`, `personalityNote`,
`difficultyPrompt`.

Provider-side automatic prompt caching keys on an **identical leading prefix**. Per §2.6 the first
placeholder sits at **character 8 of 10 252** — so today's cacheable prefix is about **two tokens**, and
~2 400 tokens of genuinely static rules sit behind a persona header that changes every call.

**Proposed fix.** Split the system prompt in two messages:
1. `system` — the static rules, output contract and warmth semantics (chars 230–9974: unchanged for every
   call, every tenant).
2. `system` — persona identity header, difficulty block, personality overlay, campaign context.

The first block then becomes a stable shared prefix across all Train traffic.

**Risk this carries — larger than a re-ordering.** ⟲ The identity line is currently the *first* thing the
model reads ("You are {{name}}, {{title}} at {{company}}. You are in a {{callType}}…"). The split moves it
to *after* ~2 400 tokens of rules. For a roleplay prompt that is a behavioural change, not a cosmetic one,
and the trailing `{{name}}` at char 10 167 has to be reconciled with wherever the identity ends up.
"Byte-identical content, re-ordered" is the *goal*; treat "no behaviour change" as a hypothesis the harness
must falsify, not as a given.

**Prerequisites and cost.** Requires splitting the `chat_system` key in the **`sdr_rp_prompts`** repo plus a
`prompt-contract.ts` change, and per root `CLAUDE.md` the contract must ship **first**
(`promptContractHash` is pre-flighted at deploy). Per AGENTS.md §3 this is a prompt change and therefore
**gated by a train-eval harness run before it ships**. Note also that `chat_matrix_*` / `chat_personality_*`
carry the `noPlaceholders` contract rule — the split must not move a placeholder into a position where
those substituted bodies are rescanned.

**Validation.**
1. ~~Count tokens~~ — **done, §2.6: ~2 560 tokens, prefix threshold cleared.** Re-run against the live
   `promptsVersion` before building, since prompts deploy independently of the app.
2. Confirm the provider actually reports cache reads: cached-token counts in the response usage metadata
   must rise from ~0. **If they do not rise, stop** — the rest of the task is worthless.
3. Measure TTFT p50 over n ≥ 20 turns before and after, same model, same scenario mix, same time of day.
4. Harness scorecard against the 06-01 baseline (§2.5 is n = 2 and cannot serve as the comparison):
   0 cooperative breaks, 0 fake-call breaks, 0 warmth-flat, 0 leakage — and specifically check persona
   identity fidelity (right name, no drift), since that is what the re-ordering puts at risk.

---

### C6 — STT costs ~0.8 s flat plus ~27 ms per second of audio, all of it dead time ⟲

*Retitled 2026-08-01: the original title said "scales with utterance length", which turns out to be the
smaller half of the problem.*

**Evidence — measured, §4.1 M1.** Client-observed STT is **810 ms fixed + 26.6 ms per second of audio**
(n = 5 per length, four lengths, staging).

| Utterance | Client-observed STT |
|---|---|
| 5 s | ~940 ms |
| 15 s | ~1210 ms |
| 30 s | ~1610 ms |
| 45 s | ~2010 ms |

The operator's report ("текст обрабатывается гораздо дольше" on long phrases) is confirmed — but nine
times the audio only doubles the wait. **At the utterance lengths a real call produces, the fixed cost is
the larger term**, and 628 ms of the 810 ms is provider-side; only 182 ms is the browser→gateway upload.
A fix aimed purely at "long phrases are slow" would chase the smaller half.

**Proposed fix.** Segment audio on silence boundaries and transcribe incrementally, or move to an STT that
streams. Still the right fix, now for a sharper reason: it is the only approach that attacks **both** terms
— overlapping transcription with speech removes the slope, and starting before the utterance ends removes
most of the intercept. It also shortens the window in which E7 can misfire.

**Validation.** Re-run `stt-sweep.js` (`.agents/skills/train-eval/scripts/`) at the same four lengths,
n ≥ 5, and compare **both** numbers against 26.6 ms/s and 810 ms. Flattening the slope while leaving the
intercept intact is a near-miss, not a win.

---

### C5 — Cold Cartesia WebSocket costs ≈ 450 ms on the first sentence of every call

**Evidence.** First matrix cell 583 ms vs 124–206 ms once warm (§2.1) — a ≈ 450 ms penalty, and the reason
the all-cells streaming median (164.5 ms) sits above the warm-only one (136 ms). The spaced-out pipeline
probes, each > 60 s apart, paid 418–647 ms consistently. `AI_CARTESIA_WS_IDLE_CLOSE_MS` defaults to
60 000 ms ([config.ts:86](../../gateway/src/config.ts#L86)), so on low-traffic production the socket is
essentially always cold when a call starts.

**Proposed fix.** Pre-warm the socket in `POST /ai/call-session/start` when the reservation pins `cartesia`.
Preferred over simply raising the idle-close window, which holds connections open for no traffic.

**Applies only if streaming is ever enabled** (see F2·hold) — REST does not use the WebSocket. Sequence this
after E6. If F2·hold is never lifted, close C5 as "not applicable" rather than leaving it open forever.

**Validation.** Compare first-sentence TTFB on a freshly started call, n ≥ 10, cold vs pre-warmed; expect the
first sentence to land in the warm band (≈ 124–206 ms). Confirm no socket leak: idle close still fires when a
reserved call never synthesizes anything, and a burst of reservations does not exceed the Cartesia
concurrent-stream cap that Phase E exists to respect.

---

### A5 — Filler and reply loudness differ by ≈ 8 dB across engines

**Evidence.** §2.4. There is **no gain stage anywhere in the Train frontend**: `pcmAudio.ts` connects each
source straight to `ctx.destination` ([pcmAudio.ts:117](../../frontend/src/features/train/pcmAudio.ts#L117)),
and clip slots play on a bare `<audio>` element at default volume.

**Where it survives the E8 data fix** — whenever an engine boundary falls inside one call:
- **`noHdVoice` personas (female ru/uk):** an HD-pinned call serves Cartesia fillers, because the asset routes
  follow the pin, while every reply is routed to OpenAI. Permanent mismatch for those personas.
- **`fellBack` sentences:** any transient Cartesia failure mid-call.

**Proposed fix.** Both halves are needed:
1. Loudness-normalise both packs at generation time (EBU R128, ~−16 LUFS) in `generate-assets.mjs`.
2. Route all playback through a shared `GainNode` with a per-engine trim, so **live** audio is corrected too.

Normalising the assets alone does not fix `fellBack`, since that audio is synthesized at runtime.

**Check A6 first.** If Cartesia now ships female ru/uk voices, the permanent half of this defect disappears
and only the transient `fellBack` case remains — which changes A5 from "must ship both halves" to "half 2 is
a nice-to-have". A6 is a catalogue lookup; do it before sizing A5.

**Validation.** Re-run the §2.4 table — all packs within **±1.5 dB** mean. Then a live female-ru call
(guaranteed `noHdVoice`): record the output and confirm filler and reply sit within ±1.5 dB of each other.
Check nothing now clips: max_volume must stay below −1.0 dB. Note the current Cartesia peaks are already
−2.0 to −4.2 dB, so raising the OpenAI pack is safer than lowering Cartesia.

---

### A6 — `noHdVoice` personas pay 695–1008 ms

**Evidence.** §2.1, ru/uk female on both routes. Behaviour is correct and deliberate
(`AI_CARTESIA_UNSUPPORTED_PERSONAS=female:ru,female:uk`, tagged `noHdVoice` rather than `fellBack`), but the
users behind those personas get a ~5× slower voice and, until A5, a louder filler than reply.

**Proposed action.** Re-check the Cartesia `sonic-3.5` voice catalogue for female ru/uk. If they now exist,
this is an env-only change (`AI_CARTESIA_VOICE_ID_FEMALE_RU` / `_UK` plus shrinking the unsupported list) that
moves two cells from ~850 ms to ~155 ms. Cheap to check, worth checking periodically — put it on the same
cadence as any other vendor-capability review.

**Validation.** Re-run the §2.1 matrix; the two cells must return `audio/pcm` (or Cartesia MP3 on REST) and
land in the HD band. Requires a naturalness audition before shipping (same rubric as the original
`TTS-audition`) — do not ship a voice on latency alone.

---

### C1d — The filler bank is prefetched twice per call

**Evidence.** 18 `GET /ai/filler` requests observed on one call start: 9 without `callSessionId`, then 9 with.

**Root cause.** [useFillerAudio.ts:89](../../frontend/src/features/train/useFillerAudio.ts#L89) lists
`callSessionId` in the effect deps and it starts `undefined`. The first batch also resolves its engine from
the global `AI_TTS_PROVIDER` rather than the pin, so a Standard-pinned call briefly builds an HD-voiced bank
before replacing it. Self-correcting and not user-visible, but it doubles asset traffic on every call start.

**Proposed fix.** Wait for the reservation before prefetching, or key the effect so the pre-reservation pass
does not run.

**Validation.** Exactly 9 `GET /ai/filler` requests per call start; the filler bank still populated before the
first turn (do not trade the duplicate away for a filler that arrives too late to be seeded — assert the bank
is non-empty at the moment the first rep turn is submitted, not merely that it eventually fills).

---

### E9 — `audioTier` is captured but rendered nowhere

**Evidence.** ⟲ `reservation.audioTier` is read once, at
[TrainPage.tsx:436](../../frontend/src/features/train/TrainPage.tsx#L436), purely to store it in session
state ([useCallSession.ts:110](../../frontend/src/features/train/useCallSession.ts#L110)) — and **no
component ever renders it**. The Phase E handoff describes it as "informational for the client (an
'HD/Standard' badge)", but no badge exists — a rep bumped to Standard by the concurrency cap gets no
indication of why the voice changed.

For the record: the "Стандартний" chip visible during the smoke test is `modeBadge`
(`train.json → modeBadge.standard`), the HTTP-vs-Realtime lane indicator, and is unrelated to `audioTier`.

**Proposed fix.** Either render the badge (needs en + ru + uk strings per AGENTS.md §2) or drop the unused
field and its type. Do not leave it half-wired — an unrendered field is how a reader concludes the feature
exists when it does not.

**Validation.** Force overflow by setting `settings.hdAudio.concurrency: 0` on a test tenant → the call starts,
pins Standard, and the UI says so. If the "drop it" branch is chosen instead, `typecheck` green after removing
the field from `useCallSession`, `gateway.ts` and `TrainPage` is the whole validation.

---

### E10 — Call completions almost never land, so `abandoned` cannot be measured

**Evidence.** §4.1 M5: over 30 days production recorded **1146 `call_turn` events, of which 1142 are
per-turn rows and only 4 are call completions**, and **zero** carry `abandoned` or `durationMs`.

**Root cause hypothesis (unverified).** The completion event is written only when the client sends a
`usage` payload ([call-sessions.ts:281](../../gateway/src/routes/ai/call-sessions.ts#L281)); in practice
that payload almost never arrives. Whether the client omits it, fails to reach the route, or the call is
usually ended by closing the tab has not been traced.

**Why it matters beyond E7.** `abandoned`, `durationMs`, `mode`, `hintCount` and `bargeInCount` are the
only per-call telemetry the platform has. With completions missing, call duration, mode split and
barge-in rate are all unmeasurable — and E7's proposed regression watch had to be struck from its
validation because there is nothing to count.

**Proposed fix.** Trace the client path first; the fix is worthless before the cause is known. If it is
a lost beacon on tab close, `navigator.sendBeacon` is the standard answer.

**Validation.** Completion count over a week ≈ number of calls started (`call_sessions` rows), and a
deliberate mid-call tab close still produces a completion.

---

### E11 — The HD concurrency cap is 15 regardless of the account's real Cartesia tier

**Evidence.** §4.1: no production tenant carries a `settings.hdAudio.concurrency` override and
`AI_HD_AUDIO_DEFAULT_CONCURRENCY` is unset, so the default of 15 applies — the Cartesia **Scale** tier
figure Phase E was designed against. The credential in production is a **free-tier key**, whose real
concurrent-stream limit is lower.

**Consequence.** Admission control believes it has 15 channels and hands out HD to calls the provider
will refuse. Past the real cap Cartesia rejects the stream: before E6 that was an HTTP 500 on the
streaming path; it now degrades to Standard and, thanks to E8's alert, is finally visible. Phase E's cap
is a *quality* boundary, so an over-large cap does not overspend — it just silently downgrades the reps
who happen to be past it, which is exactly the class of fault E8 was about.

**Proposed fix.** Confirm the account's tier and set `AI_HD_AUDIO_DEFAULT_CONCURRENCY` to its real
limit. One env variable. The migration plan already names this as the main scale risk (2 → 15 → custom).

**Validation.** `P3-E1` (force-overflow) re-run against the corrected cap: the call past the cap pins
Standard rather than failing, and no `fellBack` events appear at the boundary.

---

### B5c — Harness gaps found while running this evaluation

1. The skill had **no coverage of `POST /ai/tts/stream`** and no way to measure the text-vs-voice gap. Two
   probes were written for this run and currently live only in the gitignored run directory:
   `pipeline-probe.js` (chat SSE → first sentence → TTS, reports `textLeadMs`) and `tts-matrix.js`
   (language × gender × route TTFB with cache-defeating unique text). **Promote both into
   `.agents/skills/train-eval/scripts/`** or they are lost. *(Both files still exist as of this revision —
   promote them now, not later.)*
2. `pipeline-probe.js` always sends `turnIndex: 0` with empty history, so it always elicits a short opener
   sentence and therefore under-reports D3. Add a mid-call mode that seeds history. **D3's own validation
   depends on this**, so it is a prerequisite, not hygiene.
3. Neither probe times **STT**, which C6 needs and which is the missing first term of the §2.2 chain. Add an
   utterance-length sweep against `/ai/transcribe`.
4. The SKILL.md **UI smoke checklist is stale**: it expects per-sentence TTS requests on the opener, but the
   opener has been a pre-recorded clip since Phase B (`GET /ai/opener`); and it expects "3 prospect detail
   inputs" where the UI now has 2 text inputs plus a name/gender picker.
5. One `agent-browser eval` batch of 16 sequential requests exceeded the daemon's response window and had to
   be split. Worth noting in the skill's harness-constraints section alongside the existing `sleep` and
   compound-command rules.

**Validation.** Re-run this exact evaluation from the skill alone, with no ad-hoc scripts, and reproduce §2.1
and §2.2.

---

## 4. Open measurements — what is not yet known

Distinct from §3: these are gaps in *knowledge*, and three roadmap items are gated on them. Each is cheap
relative to the work it would authorise or cancel.

| # | Unknown | Why it matters | How to close it | Gates |
|---|---|---|---|---|
| M1 | STT latency vs utterance length | The §2.2 chain starts at the chat request; a real turn pays STT first, so the user-perceived total is unknown | 5/15/30/45 s sweep, n ≥ 5 each (C6 validation) | C6, and the true target for C1c — **answered 2026-08-01, §4.1** |
| M2 | Does the provider actually report cached tokens for `gpt-5.6-luna`? | B8's entire value rests on it; §2.6 only proves the prompt is *shaped* wrongly | One instrumented call, read usage metadata | B8 (kill switch) |
| M3 | TTFB from a browser on a real network, not the harness host | §2.1 was measured from one client; consumer last-mile RTT is not in it | Re-run `tts-matrix.js` from 2–3 rep locations | confidence in F5 |
| M4 | Does Cartesia now ship female ru/uk? | Retires the permanent half of A5 | Catalogue lookup | A6, A5 scope |
| M5 | Real `abandoned` completion rate in prod | Sizes E7's actual user impact rather than its theoretical one | `usage_events` query over the last 30 days | E7 priority confirmation |
| M6 | Was the credential ever correct before 17:32 UTC? | Bounds the E8 blast radius for any incident write-up | Row history / audit | E8 narrative only |

M2 should be done **before** the P2 wave is scoped. M1 is closed — see §4.1 and §4.2.

### 4.1 Results — 2026-08-01

**M6 — answered. The E8 outage is now bounded exactly, and "never ran in production" is confirmed.**
Queried `usage_events` on prod (`event_type = 'tts_generated'`, all rows since 2026-07-31):

| Engine actually used | rows | of which `fellBack` | first | last |
|---|---|---|---|---|
| `openai` | 49 | **18** | 17:32:37 UTC | 18:31:11 UTC |
| `cartesia` | 82 | 0 | **18:24:37 UTC** | 18:32:34 UTC |

- **First fallback 17:32:37 UTC, last 18:23:57 UTC → a 51-minute outage affecting 18 spoken replies.**
  Both timestamps sit exactly against the credential row's write (17:32) and re-save (18:24).
- There is **no `tts_generated` row of any kind before 17:32:37**, and Cartesia's first successful
  synthesis is 18:24:37 — so the very first production TTS request after the Cartesia cutover already
  carried the bad key. The §3 E8 claim that Cartesia **never ran in production** stands; the ⟲ caveat
  added in revision 2 is resolved in favour of the original wording.
- The other 31 `openai` rows are `noHdVoice` (female ru/uk), exactly as designed — which is why the
  E8 alert keys on `fellBack` alone.

**M5 — answered, and it invalidates E7's proposed validation.** Over the last 30 days prod recorded
**1146 `call_turn` events, of which 1142 are per-turn rows and only 4 are call *completions*** (the
completion branch is the only writer of `mode`/`bargeInCount`). **Zero rows carry `abandoned`, and zero
carry `durationMs`.**

So E7's real-world impact cannot be sized from `usage_events`, and neither "confirm no `abandoned`
completions occur while recording" nor "re-check the `abandoned` rate after a week" can work as
written — there is nothing to count. **New finding, not yet filed as a task:** call completions are
tracked on `body.usage` being present ([call-sessions.ts:281](../../gateway/src/routes/ai/call-sessions.ts#L281)),
and in practice that payload almost never arrives. Until that is understood, E7 has to be validated
by ear and by the unit tests, and any claim about abandoned calls is unmeasurable. Worth its own
E-workstream task.

**New, found while closing M6 — the HD concurrency cap is calibrated to a tier the account may not
be on.** No prod tenant carries an `settings.hdAudio.concurrency` override and
`AI_HD_AUDIO_DEFAULT_CONCURRENCY` is unset, so admission control admits **15 concurrent HD streams per
tenant** — the Cartesia Scale figure Phase E was designed against. The credential in use is a
**free-tier key**, whose real concurrent limit is lower; past it Cartesia rejects streams. Before E6
that surfaced as an HTTP 500 on the streaming path; now it degrades and, thanks to E8's alert, is
finally visible. The plan already names this as the main scale risk (2 → 15 → custom). Fix is one
variable: set `AI_HD_AUDIO_DEFAULT_CONCURRENCY` to the tier's actual limit. Not filed as a task yet.

**M1 — answered. STT is dominated by a fixed cost, not by length.** Run on staging with
`stt-sweep.js`, n = 5 per length, Cartesia-generated clips replayed into `/ai/transcribe`. Nominal
lengths were a word-count estimate; the real audio duration below is derived from bytes at the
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

**This reframes C6.** The operator's report is confirmed — a 45 s utterance costs ~2.0 s against
~0.94 s for a 5 s one — but the growth is modest: nine times the audio roughly doubles the wait. At the
utterance lengths a real call produces, **the 810 ms fixed cost is the larger term**, and 628 ms of it
is provider-side, not upload. Sizing C6 as "long phrases are slow" would target the smaller half;
incremental STT is still the right fix precisely because it attacks *both* terms, but the headline win
is the intercept.

**M2 — not run.** It cannot be answered read-only: the gateway does not record `cached_tokens`, and
reading it otherwise means decrypting a tenant credential to call the provider directly. The clean
route is to **track `cachedTokensIn` in `usage_events` as the first task of Wave 2** — it is B8's kill
switch and it is useful permanently, unlike a throwaway probe.

### 4.2 The full perceived-latency chain — §2.2 was missing its first term ⟲

§2.2 starts at the chat request. A real turn pays STT before that, and M1 now supplies it. From the
moment the rep stops speaking to the moment the prospect is audible:

| Term | 5 s utterance | 45 s utterance |
|---|---|---|
| STT (M1, client-observed) | ~940 ms | ~2010 ms |
| Chat time-to-first-token (§2.2) | 1612 ms | 2202 ms |
| First sentence complete + TTS TTFB (§2.1, §2.2) | ~150 ms | ~650 ms |
| **Total dead air** | **≈ 2.7 s** | **≈ 4.9 s** |

Two consequences worth carrying into Wave 2:

- **Chat TTFT is still the single largest term**, but STT is no longer negligible: it is 25–40 % of the
  chain, and it is 100 % dead time because nothing overlaps it today.
- **C1c is worse than §2.3 states.** The filler is seeded in `runStream` *before* transcription
  ([useStreamingTurn.ts:97](../../frontend/src/features/train/useStreamingTurn.ts#L97) — verified; its
  comment says it masks "STT + LLM TTFB + TTS TTFB"), so it is already covering the whole chain, not
  just the part after the chat request. Against a 0.70–1.10 s clip and a 2.7–4.9 s chain, the uncovered
  silence is **≈ 1.6–4.2 s**, not the 0.93–2.15 s in §2.3 — which excluded STT. A single longer clip
  cannot close that; see the sequencing warning under C1c.

---

## 5. Roadmap

Four waves. Each wave states what it buys, what it costs, and the condition that says it is finished.
Nothing here is started.

### Wave 0 — Measure (before anything in Wave 2 is scoped)

**M1, M2, M5** from §4, plus **B5c items 1–3** so the probes that produce those numbers survive in the repo.

Buys: the right to scope Wave 2 honestly, and the ability to re-run this evaluation at all.
Cost: hours. No product input. No code risk.
**Exit:** M1/M2/M5 answered and recorded; `pipeline-probe.js` and `tts-matrix.js` live in
`.agents/skills/train-eval/scripts/` with a mid-call mode and an STT sweep.

### Wave 1 — P0: stop the ways a call breaks

**E8 → E6 → E7** (in that order; all independent, but E8 includes a key rotation that should not wait).

- **E8** leaves a live API key in production logs and makes whitespace a silent total outage.
- **E6** turns any HD outage into a 500 instead of a graceful downgrade, and is one admin toggle away from
  being live (§1 warning).
- **E7** interrupts and then terminates legitimate long-utterance calls.

Buys: the service stops having three ways to fail that nobody can hear.
Cost: hours each, all S. No product input, no prompt changes, no migrations.
**Exit:** all three validations in §3 green; key rotated; `abandoned` rate (M5) re-checked after a week.

### Wave 2 — P1/P2: the latency and the dead air

Order within the wave: **C6 → B8 → C1c → D3**, with **C5** appended only if F2·hold is lifted.

The sequencing is deliberate. C6 and B8 attack the two terms that actually dominate the chain (STT and
1.6–2.2 s TTFT). C1c and D3 are *shaped by* their outcome — C1c's target gap and D3's text lead both shrink
if B8 lands, and building C1c against today's numbers risks a filler that overruns the reply once the gap
closes (see the sequencing warning under C1c).

- **C6** — gated on M1. Removes a delay that sits *before* the filler even starts.
- **B8** — gated on M2. Prompt change: contract ships first, harness run before merge.
- **C1c** — prefer the adaptive options (queue a second filler / noise bed) over longer clips.
- **D3** — needs a product decision first (see the one-line question in §3). Nothing else in the wave is blocked by it.
- **C5** — only if streaming is enabled; sequence after E6; otherwise close as not-applicable.

Buys: the largest perceived-quality win available. TTS (155 ms) is not the target here — chat TTFT and STT are.
Cost: C6 and B8 are L, C1c and D3 are M, C5 is S.
**Exit:** re-measured §2.2 and §2.3 rows with n ≥ 10 and a date; uncovered filler gap p50 ≤ 200 ms;
|text lead| p50 ≤ 150 ms; TTFT p50 improvement recorded against §2.2 or B8 explicitly closed as
"no cache read observed".

### Wave 3 — P3: audio quality

**A6 (check) → A5 (fix)**.

A6 is a catalogue lookup that may retire the permanent half of A5 for ~850 ms → ~155 ms on two persona cells.
Do it first; it changes A5's scope. A5 is a permanent defect for female ru/uk until then.

Cost: A6 is a lookup plus an audition; A5 is M.
**Exit:** §2.4 table re-run, all packs within ±1.5 dB mean, no peak above −1.0 dB; a live female-ru call
confirms filler and reply match by ear and by measurement.

### Wave 4 — P4: hygiene

**C1d, E9, B5c items 4–5.**

Low impact individually. E9 is a decision — render the badge or delete the field; leaving it as-is is the
only wrong answer.
**Exit:** 9 filler requests per call start; `audioTier` either rendered in en+ru+uk or gone from the tree;
SKILL.md checklist matches the current UI.

### Explicitly not doing

- **Phase D** (§1, F5) — browser-direct streaming. Revisit only on a measurement that isolates the
  browser→gateway leg.
- **Cross-sentence streaming with `continue:true`** — Phase C's only remaining upside, but it needs a
  browser→gateway push channel, and there is nothing to win while the bottleneck is the LLM rather than the
  audio transport. Reconsider *after* Wave 2, when B8 and C6 have moved the bottleneck.

---

## 6. Risk register

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | `settings.features.streamingTts` gets enabled for a tenant before E6 ships | medium — it is a normal-looking admin toggle | HTTP 500 on every HD sentence for that tenant | Ship E6 in Wave 1. Until then treat the flag as an incident switch and say so in the admin UI or the runbook |
| R2 | The Cartesia key currently in the PM2 logs is exfiltrated | low | Provider account compromise, billed usage | E8 fix 3 + **rotate the key as part of E8's done**, not after |
| R3 | B8 re-ordering changes prospect behaviour (name drift, tone) | medium — identity moves behind ~2 400 tokens | Silent quality regression in the core product | Harness run against the 06-01 baseline with explicit identity-fidelity checks; contract ships first; roll back by reverting one prompt release (~15 s) |
| R4 | C1c built against today's gap, then B8/C6 close the gap → filler overruns the reply | medium if option 3 is chosen | Re-introduces the exact defect `FILLER_MAX_MS` was added to prevent | Prefer adaptive options 1/2; assert `fillerEndedAt ≤ firstRealAudioAt` on every turn |
| R5 | §2 measurements go stale (Cartesia region, gateway region, TTS model, prompt release) | certain over time | Decisions in §1 quietly stop being justified | §2 figures are inlined here and each carries n + date; re-measure on any of those four changes |
| R6 | Run artifacts are lost (`.gitignore:44`) | high | The "before" for every comparison disappears | Already mitigated: every number is inlined in §2. B5c promotes the probes so the measurement is *repeatable*, not just recorded |
| R7 | A silent fallback hides the next E8-class fault | high — the mechanism is unchanged | Another day of degraded audio nobody reports | E8 fix 4 (consecutive-fallback alert). This is the single highest-leverage item in Wave 1 — **shipped 2026-08-01** |
| **R8** | **The prompt contract has diverged between the two repos, so any new prompt release is rejected on `main`** | **certain — already happening** | A prompt release deploys "successfully" and changes nothing; the environment silently serves the `baseline.json` compiled into the build | See below |

### R8 in detail — recorded 2026-08-01

Measured, not inferred:

| Where | `promptContractHash` |
|---|---|
| `main` → `gateway/src/lib/prompt-contract.ts` (what prod **and** staging now run) | `38330fbdf4375ebe` |
| `sdr_rp_prompts` → `contract/contract.json` (what new releases are built against) | `98c857881fd5cb9b` |

The divergence is one unmerged change: on `staging/generate-quality-merge`,
`sequences_system` and `sequences_user_template` are widened from "no variables" to
`vars: ['tenantContext']` and `vars: ['context','sequenceLength']`. Release `v2026.08.01-1` uses those
placeholders, so under `main`'s contract it fails validation and **the whole 42-prompt bundle is
rejected** — over two prompts that are dead code (`routes/ai/sequences.ts` builds its prompt inline and
never reads them; confirmed by grep).

Prod is unaffected only because its `PROMPTS_DIR` still points at `v2026.07.31-6`, which predates the
divergence. **The next prompt release will hit this on prod too.**

The `promptContractHash` pre-flight does not prevent it: it compares the artifact against the app at
*prompt-deploy* time, which protects against prompts running ahead of code. Here the artifact stayed
put and the **app moved backwards** underneath it (staging went from that branch to a `main`-based one).
There is no guard for that direction — an inherent cost of independent deploys.

**Fix:** merge the `prompt-contract.ts` change to `main` before the next prompt release, per the
contract-first rule in the root `CLAUDE.md`. Until then, treat `promptsSource: "bundled"` on `/health`
as "this environment is not running the prompts you think it is".

---

## 7. Definition of done for anything picked up here

Per [AGENTS.md](AGENTS.md) §4, and specifically for this set:

- [ ] Re-measure the relevant §2 table and record **n + date**; compare against the figures above.
- [ ] Record the result in the [Metric tracking](testing-and-acceptance.md#metric-tracking) table where the
      item moves a tracked metric (TTS TTFB, chat TTFT, `abandoned` rate).
- [ ] Fill the matching row in [testing-and-acceptance.md](testing-and-acceptance.md) — these tasks have **no
      rows yet**; add them under the phase named in the §3 table, using the test IDs in that same table.
- [ ] Add a Work log row in the phase file named in the §3 "Lands in" column —
      [phase-3](phase-3-realtime-transport.md) for A/E items, [phase-2](phase-2-perceived-latency-and-resilience.md)
      for B8/C/D items, [phase-1.5](phase-1.5-realism-and-harness.md) for B5c.
- [ ] Tick the matching **Success criteria** checkbox in that phase file, if the item is named in one.
- [ ] Full run or benchmark → a report in [test-reports/](test-reports/README.md), then headline numbers
      copied back into §2 here.
- [ ] Prompt or model change (**B8**) → train-eval harness scorecard before it ships; record `promptsVersion`
      from `GET /health`, since the app git SHA no longer pins prompt behaviour.
- [ ] User-facing strings (**E9**, possibly **D3**) ship in en + ru + uk (AGENTS.md §2).
- [ ] `lint` / `typecheck` / `build` green; `graphify update .` if code changed.
- [ ] Update the stale "Branch: `research/cartesia-tts-migration`" headers — that work is merged into `main`
      (PR #48, merged 2026-07-31). Stale in: [phase-a](cartesia-phase-a-handoff-2026-07-27.md#L3),
      [phase-b](cartesia-phase-b-handoff-2026-07-28.md#L3), [phase-c](cartesia-phase-c-handoff-2026-07-31.md#L3),
      [phase-e](cartesia-phase-e-handoff-2026-07-31.md#L3),
      [train-opener runbook](train-opener-and-prompt-runbook.md#L3),
      [migration plan](cartesia-migration-plan-2026-07-24.md#L6) (header + 4 progress notes),
      [go-live runbook](cartesia-go-live-runbook.md#L4) (3 places). ⟲
