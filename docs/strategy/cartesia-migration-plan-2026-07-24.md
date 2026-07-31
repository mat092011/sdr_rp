# Cartesia TTS Migration — Research & Implementation Plan

**Date:** 2026-07-24 · **Status:** research done · plan approved for staged implementation · **Phase A code
implemented 2026-07-27** (latency gate PASS) · **Phase B + B+ code implemented 2026-07-28** · **Phase C
code implemented 2026-07-31** · **Phase E code implemented 2026-07-31** (branch
`research/cartesia-tts-migration`; audition + live acceptance steps pending) · **Phase D still gated** on
the Phase C staging measurements
**Owner:** _TBD_ · **Handoffs:** [Phase A](cartesia-phase-a-handoff-2026-07-27.md) ·
[Phase B + B+](cartesia-phase-b-handoff-2026-07-28.md) · [Phase C](cartesia-phase-c-handoff-2026-07-31.md) ·
[Phase E](cartesia-phase-e-handoff-2026-07-31.md)
**Decision:** Adopt **Cartesia Sonic** as the primary Train/voice TTS engine, behind the existing
`synthesizeSpeech` provider seam, in stages — REST(MP3) drop-in first as a go/no-go gate, then WebSocket
streaming for the real latency win. **Keep OpenAI (`gpt-4o-mini-tts`) as the automatic fallback.**
**STT: do NOT migrate to Cartesia** (see §4.2 — Ink streaming is English-only; the product ships en/de/ru/uk).

This document is the concrete build-out of **Phase 3, Task A1** ([phase-3-realtime-transport.md](phase-3-realtime-transport.md))
and the "decide the engine with ears and numbers" step of the
[TTS strategy rework](tts-strategy-rework-2026-07-16.md). It supersedes the brochure-level Cartesia notes in
those files with measured-doc facts, a code-level fit analysis, and a task breakdown.

**Product goal (restated):** TTS in prod that is **faster, more stable, and more realistic** — and
extractable later as a standalone TTS module (the `contracts.ts` seam).

---

## 1. TL;DR

| Question | Answer |
|---|---|
| **Is migrating TTS to Cartesia worthwhile?** | **Yes, conditionally and in stages.** It is the single biggest remaining lever on all three goals — *faster* (streaming WS TTFB ~40–150 ms vs our measured **1.0 s server-side floor** on `gpt-4o-mini-tts`), *more realistic* (42 languages incl. native de/ru/uk/pl voices, audition-gated), and *more stable* (persistent WS + our existing OpenAI fallback). Two hard gates before full commit: (a) a **measured** latency/quality/cost spike from our Hetzner-EU region, and (b) a **naturalness audition** — Cartesia is tuned speed-first and a competitor claims it trades expressiveness (§3.6), which cuts directly against "more realistic." |
| **Should we switch STT to Cartesia (Ink)?** | **No.** Cartesia's streaming STT (Ink-2 / Ink-Whisper) is **English-only**; we ship en/de/ru/uk. Web Speech (primary, ~0 ms) + Whisper/`gpt-4o-mini-transcribe` fallback already cover all four. Ink would regress 3/4 languages or fork the STT path. When a *streaming server-side* STT is wanted (barge-in F1/F3), the better option is OpenAI's new **`gpt-realtime-whisper`** — multilingual, GA, $0.017/min — **not** Ink (§11.6). |
| **What about OpenAI's latest (GPT-Live / Realtime)?** | **GPT-Live has no developer API yet** (consumer-only waitlist); `gpt-live-2.5` doesn't exist. OpenAI shipped **no new standalone TTS** in 2026 — so the component pipeline's TTS floor won't improve from their side; a streaming engine (Cartesia) is the only fix that keeps the per-tenant brain. OpenAI Realtime (`gpt-realtime-2.1-mini`, already shipped/flagged) stays the **premium full-duplex lane**. Full comparison + combination options in **§11**. |
| **Biggest risks** | Concurrency caps (15 concurrent TTS on the $299 Scale tier), EU→US network latency added to Cartesia's sub-90 ms generation, per-language voice-quality parity, the `voice` enum → `voiceId` contract change, and emotion control being a **5-value enum** vs OpenAI's free-text `instructions`. |
| **Recommended first move** | **Phase A** — a REST-`/tts/bytes` **MP3** adapter behind `synthesizeSpeech` (frontend playback unchanged), measured with the existing `tts-probe.js` protocol against the locked 07-16 baseline. Cheap, reversible, and the go/no-go gate for the WS build. |

---

## 2. Where we are today (baseline to beat)

From [tts-strategy-rework-2026-07-16.md](tts-strategy-rework-2026-07-16.md) and the
[07-16](test-reports/2026-07-16-phase1.5-stress-test-report.md) / [07-20](test-reports/2026-07-20-phase1.5-stress-test-report.md) reports:

- **Engine:** OpenAI `gpt-4o-mini-tts`, voice `nova`, `response_format: 'mp3'`, tone via free-text `instructions`.
- **Transport:** gateway `POST /ai/tts` streams `audio/mpeg` (chunked) → frontend `useTtsQueue` pipes it into a
  `MediaSource` `SourceBuffer` (`audio/mpeg`) with a filler-clip masking the gap and RMS barge-in.
- **Measured TTS latency:** `ttsTtfbMs` **p50 1006 ms / p95 1628 ms server-side** (n=81), 1246/1948 ms client-side
  (n=74). Floor is provider generation time; only ~240 ms is network/browser. Short (1–2 sentence) replies arrive
  as **one burst** — `ttfb == total`; the pipeline streams but the engine doesn't on short inputs.
- **Stability:** 73/73 TTS probes OK under 3-way concurrency — slow but stable. (The 11.6 % errors in the 07-20 run
  were our own gateway rate-limiter under 3 shared-tenant callers, not a TTS defect.)
- **Cost:** ≈ $0.015/min prospect audio; A4 gateway LRU cache serves repeats at ~0 ms / $0.
- **Voice-to-voice heard latency:** ≈ **3.8 s** (chat p50 2.6 s + TTS TTFB p50 1.25 s).

**What the migration must not break:** the `synthesizeSpeech` contract seam, sentence-split + queued playback,
the filler system, barge-in, the A4 cache, per-tenant credential resolution, and the no-silent-cross-provider-data rule.

---

## 3. Cartesia research findings

> Sources at the bottom (§12). Vendor latency numbers are flagged as **vendor** and must be re-measured with our
> `tts-probe.js` protocol from the prod region — the same discipline that re-baselined OpenAI's TTS in July.

### 3.1 TTS — Sonic

| Property | Finding |
|---|---|
| Models | `sonic-3.5` (current, auto-latest), `sonic-3`, `sonic-2`, `sonic-turbo`, plus dated snapshots (`sonic-3.5-YYYY-MM-DD`) and `sonic-latest` (beta). Pin a **dated snapshot** in prod for reproducibility. |
| Latency (**vendor**) | Sonic 3.5 "sub-90 ms" TTFB; Turbo "~40 ms". This is **generation-only**; add EU→US network. Must be measured (§8). |
| Languages | **42**, incl. **de, ru, uk, pl** ✓ (covers all four UI languages). Quality parity per language is **not** documented — verify by ear in the audition. |
| Transports | **REST** `POST /tts/bytes` (whole-clip) · **SSE** · **WebSocket** `wss://api.cartesia.ai/tts/websocket` (incremental input + output). |
| Output formats | REST/SSE bytes: **MP3** (sample 8–48 kHz, bitrate 32–192 kbps), **WAV** (pcm_s16le/f32le/mulaw/alaw), **RAW**. **WebSocket: RAW PCM only** (`pcm_f32le`/`pcm_s16le`/`pcm_mulaw`/`pcm_alaw`) — **no MP3 container over WS.** |
| Tone / persona control | `generation_config`: `speed` (0.6–1.5×), `volume` (0.5–2.0×), `emotion` ∈ {neutral, calm, angry, content, sad}. Plus SSML tags. **This is a 5-value enum, not OpenAI's free-text `instructions`** — a realism-relevant downgrade in expressiveness granularity (mitigation §7). |
| Voice selection | `voice: { mode: "id", id: "<uuid>" }`. Featured library at `play.cartesia.ai/voices`; **instant** voice cloning (Pro+), **professional** cloning (Startup+). |
| Auth | `X-API-Key` header (server) **or** `access_token` query param (browser) + `cartesia_version` query (`2026-03-01`). The browser token path mirrors our OpenAI-Realtime ephemeral-secret pattern → optional browser-direct streaming (§6, Phase D). |
| SDK | Official **`@cartesia/cartesia-js`** (TypeScript, Stainless-generated, needs `ws` on Node/Bun). Managed WS contexts (push text chunks, receive audio chunks). Good fit for the Bun/Fastify gateway. |
| Compliance | SOC 2 Type II, HIPAA, PCI; a competitor notes **no GDPR cert** — flag for EU-hosted deployment / EU customers (§7). |

### 3.2 WebSocket streaming protocol (the latency win)

- Connect `wss://api.cartesia.ai/tts/websocket?cartesia_version=2026-03-01` (+ `X-API-Key` or `access_token`).
- Per-utterance **`context_id`** groups a streaming turn; reuse the same `voice`/`output_format` across it.
- Send transcript chunks with `continue: true`; final chunk `continue: false` "to minimize latency". `flush: true`
  forces buffered text out; server replies `flush_done` with an incrementing `flush_id` to correlate audio.
- `max_buffer_delay_ms` (0–5000, default 3000) trades latency vs natural phrasing — **tune down** for us.
- Server frames: `chunk` (base64 audio, `done`, `step_time`), `timestamps`/`phoneme_timestamps` (optional),
  `flush_done`, `done`, `error` (`error_code`, `status_code`, `doc_url`).
- **Playback implication:** WS emits **raw PCM**, which `MediaSource(audio/mpeg)` cannot play. Streaming TTS
  therefore requires **Web Audio** chunk scheduling on the frontend (this is exactly Phase-3 Task **F2**, which
  already says "sentence-queue logic stays — only the transport changes").

### 3.3 STT — Ink

| Property | Finding |
|---|---|
| Models | `ink-2` (2026-05), `ink-whisper` (Whisper-derived). Endpoint `wss://api.cartesia.ai/stt/websocket`. |
| **Languages** | **English only** for streaming (`language` defaults to `en`; de/ru/uk **not** offered). **This is the decisive fact for §4.2.** |
| Latency (**vendor**) | Ink-Whisper TTCT median **66 ms** / p90 **98 ms** after speech ends. Very fast. |
| Turn detection | **Ink-2 has built-in turn events** (`turn.start/update/eager_end/resume/end`) — attractive for server-side endpointing + barge-in. (The manual WS uses explicit `finalize` instead.) |
| Pricing | 1 credit/sec (≈ $0.13/hr on Scale). STT concurrency 8/12/20/60/custom. |

### 3.4 Pricing & concurrency (the scale question)

| Plan | $/mo | Credits/mo | ~TTS min (Sonic 3.5) | **TTS concurrency** | STT concurrency |
|---|---|---|---|---|---|
| Free | 0 | 20 K | ~27 | 2 | 8 |
| Pro | 5 | 100 K | ~133 | 3 | 12 |
| Startup | 49 | 1.25 M | ~1,667 | 5 | 20 |
| **Scale** | **299** | **8 M** | **~10,667** | **15** | 60 |
| Enterprise | custom | custom | custom | custom | custom |

- **Effective TTS cost** ≈ $299 / 10,667 min ≈ **$0.028/min** (Scale) to ~$0.038/min (Pro) — **~2× `gpt-4o-mini-tts`'s
  $0.015/min**, but still inside the ≤ $0.05/call TTS budget once the A4 cache absorbs repeated openers/acks.
- **Concurrency is the headline scale risk.** 15 simultaneous TTS streams on Scale ≈ **~15 simultaneous active
  calls** (a call is mostly sequential per-sentence requests, so ≈1 stream/active call at any instant, with bursts).
  The `TtsProvider` seam already gives us the mitigation: **overflow/fallback to OpenAI** past the cap, and
  Enterprise for higher limits. Size the tier to *peak simultaneous calls*, not monthly minutes. *(Self-hosting Sonic
  on AWS SageMaker removes the tier cap entirely — trade-offs in [cartesia-self-hosting-aws-2026-07-27.md](cartesia-self-hosting-aws-2026-07-27.md).)*

### 3.5 Fit with our architecture (code-level)

The provider seam is ready; the deltas are small and enumerable:

| Area | File | Change |
|---|---|---|
| Provider id | `gateway/src/services/ai/contracts.ts` | Add `'cartesia'` to `AiProviderId`. |
| Speech options | `contracts.ts` `AiSpeechOptions` | `voice` is a **fixed OpenAI enum** (`alloy…shimmer`). Introduce a provider-neutral `voiceId?: string` (+ keep the enum for OpenAI) so Cartesia UUID voices flow through. Touches the `/ai/tts` zod schema and the frontend `TtsVoice` type. |
| Tone mapping | `ai-api.service.ts` `ttsInstructions()` | Today returns OpenAI free-text. Add a Cartesia branch mapping `personality × difficulty → generation_config` ({emotion, speed}). Keep the value **opaque** to the module (adapters interpret it). |
| Adapter | new `adapters/cartesia.adapter.ts` | Implement `AiProviderAdapter` with `capabilities: {'speech'}` (Phase A: REST MP3; Phase C: WS PCM). Normalize errors to `AiProviderError`. |
| Registry | `ai-api.service.ts` `adapters` map | Register `['cartesia', new CartesiaAdapter()]`. |
| Config | `gateway/src/config.ts` | Widen `AI_TTS_PROVIDER` from `z.literal('openai')` to `z.enum(['openai','cartesia'])`; add `AI_CARTESIA_API_KEY`, `AI_CARTESIA_TTS_MODEL` (default `sonic-3.5`), `AI_CARTESIA_VERSION` (`2026-03-01`), `AI_CARTESIA_SAMPLE_RATE`, optional `AI_TTS_FALLBACK_PROVIDER`. |
| Credentials | `services/ai/credentials.ts` | `envPlatformCredentials()` handles only openai/-compatible → add a `'cartesia'` branch (`AI_CARTESIA_API_KEY`, no `base_url`). **`invalidateProviderCredentials()` hardcodes the two keys** → add `:cartesia`. |
| **DB constraint** | new migration | `tenant_ai_provider_credentials.provider` CHECK is `IN ('openai','openai-compatible')` **and** a second CHECK forces `base_url` semantics that a `cartesia` row satisfies **neither** branch of — it would be **rejected**. Migration must extend both: add `'cartesia'` to the provider set and `OR (provider='cartesia' AND base_url IS NULL)`. Shipped as `db/migrations/0004_cartesia_provider_credentials.sql`; deploys apply it automatically. |
| Admin Keys UI | `frontend/src/features/admin/components/TenantAiKeysModal.tsx` | Add a `cartesia` provider row. **Cartesia keys are platform-managed** (superadmin stores the platform-provisioned per-tenant Scale-account key here — see §10 Q1 / Phase E), *not* tenant-brought. The credential-resolution mechanism is reused ([[project_ai_keys_per_tenant]]); only who fills the row changes. |
| Frontend playback | `useTtsQueue.ts` | **Phase A: unchanged** (MP3 → `MediaSource`). **Phase C:** add a Web-Audio PCM path for WS streaming (the sentence-queue logic stays). |

**Preserved as-is:** the `/ai/tts` route shape (still streams `audio/mpeg` in Phase A), usage tracking
(`tts_generated` + `cacheHit`), the A4 cache (key already includes model+voice+instructions — extend the key to
include provider/format), filler system, barge-in, and per-tenant credential precedence
([[project_ai_keys_per_tenant]]).

### 3.6 Honest downsides (from a competitor comparison + docs)

- **Speed-first tuning may cost expressiveness** — the exact axis ("more realistic") we care about. **Must** be
  settled by the audition, not the brochure.
- **Emotion control is coarser** than OpenAI's free-text `instructions` (5 enums + speed/volume vs arbitrary tone
  prose). Persona realism leans harder on **voice selection/cloning** than on per-turn tone text.
- **No GDPR cert** (has SOC 2/HIPAA/PCI) — matters for EU hosting/customers.
- **US-hosted API** — network latency from Hetzner-EU is added to every request; the browser-direct path (Phase D)
  can bypass the gateway hop for media.
- **Concurrency caps** — the real ceiling; see §3.4.

---

## 4. The two open questions — answered

### 4.1 Is the migration worthwhile overall?

**Yes — as a staged TTS migration, gated on measurement and an audition.** Rationale per goal:

- **Faster — strongest case.** Our latency floor is the TTS engine (1.0 s server-side p50), and no gateway
  quick-win moves it. Cartesia is the only candidate that streams audio incrementally on *short* inputs — the
  exact failure mode measured on `gpt-4o-mini-tts`. WS streaming targets **~40–150 ms** TTFB; even the **REST MP3**
  path may land ~200–500 ms total (Sonic generation + one EU→US round trip) — plausibly **2–3× better than today
  before any WS work**. This is the headline win and it is measurable in Phase A.
- **More realistic — plausible but unproven, and only *part* of the realism goal.** Upside: **native de/ru/uk/pl
  voices** (OpenAI's multilingual voices are thinner for these) + a distinct-voice-per-persona map + optional voice
  cloning. Risk: the speed-first expressiveness trade-off (§3.6). **Caveat from competitor evidence (§11.7):** the
  realism of best-in-class roleplay (Hyperbound) is driven mainly by **persona-data + coaching depth, not the TTS
  engine** — so the Cartesia swap raises the *voice* ceiling, but the realism goal stays bounded by brain/persona
  work. Keep the **B6 prompt/persona pack** as a first-class, parallel lever. **Net: audition-gated — do not claim
  the realism win until ears confirm it, and do not credit it to the engine alone.**
- **More stable — net positive, one new risk.** Positives: persistent WS avoids per-request cold starts; our
  `TtsProvider` seam keeps **OpenAI as automatic fallback** so a Cartesia outage degrades, not breaks. New risk:
  the concurrency cap — mitigated by tier sizing + overflow-to-OpenAI.
- **Cost — acceptable, but the ≤ $0.05/call TTS target is tight.** ~2× per-minute vs incumbent → ~3 min prospect
  audio × ~$0.03 ≈ **$0.09/call before cache**, so the ≤ $0.05/call TTS sub-budget likely needs re-baselining (or a
  real cache-hit rate) for Cartesia — still well inside the ≤ $0.15/call *total* budget. Cartesia keys are
  **platform-managed** (per-tenant Scale account, §10 Q1); overflow to OpenAI Standard is *cheaper* per minute, so
  the concurrency cap is a quality boundary, not a spend one.

**Recommendation:** proceed, but treat **Phase A (REST MP3 spike + probe + audition)** as an explicit **go/no-go
gate** before investing in the WS/Web-Audio rebuild. If Phase A doesn't beat the baseline on measured latency *and*
pass the audition, stop at the incumbent — the seam makes this a cheap experiment to run and to unwind.

### 4.2 Should we adopt Cartesia STT (Ink)?

**No — do not migrate STT.** Decisive reason: **Ink streaming is English-only**, and the product ships
**en/de/ru/uk** (`SPEECH_LANG` in `TrainPage.tsx`; UI language select). Adopting Ink would either regress 3 of 4
languages or fork STT into "English → Ink, everything else → Whisper," adding complexity for no coverage gain.
Today's STT is already good: **Web Speech API primary (~0 ms, client-side)** with **Whisper / `gpt-4o-mini-transcribe`
fallback** covering all four languages, plus hallucination guards (CJK filter, min-bytes).

**Nuance / optional future item (not a migration):** Ink-2's **built-in turn detection** (66–98 ms TTCT) is
genuinely attractive for **server-side endpointing → true barge-in** (Phase-3 F1/F3) on **English** calls. If an
English-only barge-in improvement is ever prioritized, Ink is a strong candidate for that *narrow* path — but the
premium continuous-call experience is already covered by **OpenAI Realtime** (shipped, flagged), which also does
de/ru/uk. **Verdict: keep STT as-is; revisit Ink only if it gains de/ru/uk, or as an optional English-only
barge-in spike decided in F1.**

---

## 5. Implementation plan — phased

Each phase is independently shippable and reversible via the provider selector. Aligns to Phase-3 task numbers.

### Phase A — REST(MP3) drop-in + measurement gate  ◑  *(code done 2026-07-27 · go/no-go gate pending live measurement)*

*Goal: prove latency/quality/cost from prod region with **zero frontend risk**.*

> **Progress 2026-07-27 (branch `research/cartesia-tts-migration`):** code steps 1–4 shipped behind
> `AI_TTS_PROVIDER=cartesia` — see [handoff](cartesia-phase-a-handoff-2026-07-27.md) for exact files, env, and
> how to enable. `bun test`/typecheck/lint/build green; `graphify update` done.
> **Step 5 (latency probe) — DONE, PASS:** deployed to staging (EU) and ran the `tts-probe` sweep (EN, n=24):
> client ttsTtfb **p50 313 ms / p95 527 ms** vs the locked 07-16 baseline 1246 / 1948 → **~75% faster**,
> 0 errors ([report](test-reports/2026-07-27-phase3-latency-benchmark-report.md)). The latency half of the
> gate passes decisively even on the whole-clip REST path.
> **Step 6 (naturalness audition) — still open**, plus de/ru/uk (needs Phase B/A3 language wiring). Gate not
> fully closed until the audition confirms naturalness ≥ 4/5 with no language regression.

1. Add `'cartesia'` to `AiProviderId`; create `CartesiaAdapter.synthesizeSpeech()` calling `POST /tts/bytes` with
   `output_format` MP3 (match current sample rate), returning the byte stream typed as the existing contract.
2. Config + credentials + `invalidate` wiring (§3.5). Platform key via env for the spike; per-tenant later.
3. Tone mapping `personality×difficulty → generation_config` in a Cartesia branch of the tone builder.
4. Extend the A4 cache key with `provider` (+ output format) so OpenAI/Cartesia audio never collide.
5. **Measure**: rerun the `tts-probe.js` protocol (first-2-sentences per reply + the 5×4 controlled series) for
   **en/de/ru/uk** at difficulty 1/2/3, vs the locked 07-16 baseline (client p50 1246 / p95 1948; server p50 1006 /
   p95 1628). Record per-language TTFB, total, bytes, error rate; append a report per `test-reports/README.md`.
6. **Audition**: blind naturalness rating (1–5) per language × difficulty, Cartesia vs `gpt-4o-mini-tts` vs the
   Realtime voices as the quality ceiling. Deliverable: chosen engine + **persona→voiceId map** + default audio profile.
- **Acceptance / gate:** measured TTFB materially beats baseline **and** audition ≥ 4/5 naturalness with no
  language regression → proceed to Phase B/C. Otherwise stay on the incumbent.

### Phase B — Production hardening of the REST path  ◑  *(code done 2026-07-28 · live steps pending)*

> **Progress 2026-07-28 (branch `research/cartesia-tts-migration`):** all code shipped — see
> [handoff](cartesia-phase-b-handoff-2026-07-28.md). Per-tenant creds (migration `0004`), OpenAI fallback
> (`AI_TTS_FALLBACK_PROVIDER`), per-call de/ru/uk language, and the persona→voiceId resolver
> (`services/ai/tts-voices.ts`) are in; typecheck/lint/tests/build green. **Still live:** applying `0004`
> (next deploy does it), the naturalness audition, and the de/ru/uk smoke. Telephony A3 (8 kHz μ-law) deferred to Phase C
> (breaks `MediaSource(audio/mpeg)`); `pl` is not a product language.

- Per-tenant Cartesia credential (migration for the provider CHECK + `base_url` CHECK; admin Keys UI row;
  applied to prod by the deploy).
- **Fallback**: on Cartesia `AiProviderError`, fall back to OpenAI TTS for that request (normalized error, **no
  silent tenant-data cross-send** — same voice-neutral text only), behind `AI_TTS_FALLBACK_PROVIDER`.
- Persona→voiceId map wired from the call persona when the request doesn't pin a voice (Task **A2**).
- de/ru/uk/pl language wiring end-to-end; optional **telephony audio profile** (8 kHz μ-law) via Cartesia
  `output_format` (Task **A3**).
- **Acceptance:** Cartesia primary + OpenAI fallback on forced failure; distinct voice per persona; languages
  selectable + intelligible; playback unchanged.

### Phase B+ — Voice identity: best voices, gender map & filler rebuild  ◑  *(code done 2026-07-28 · prerequisite of Phase E · voice picks/filler audio pending)*

> **Progress 2026-07-28:** voice contract widened (`voice`/`voiceId`/`language`, `TtsVoice` incl.
> `marin`/`cedar`, `AI_TTS_MODEL` pinned); `persona.gender` field (setup selector + i18n + session + chat
> schema); dual-engine gender voice map (`AI_TTS_VOICE_*` + layered `AI_CARTESIA_VOICE_ID_<GENDER>[_<LANG>]`);
> filler bank gained a gender axis (`public/fillers/<lang>/<gender>/…`, code only). **Still live (ears
> decide):** blind audition to fill the HD voice UUIDs + regenerate the per-gender filler audio. Path uses
> `<gender>` (client-resolvable) rather than `<voice>` — the HD voice is implied by gender × deployment engine.
> See [handoff](cartesia-phase-b-handoff-2026-07-28.md).

*Goal: replace the single robotic `nova` with the **best available** voice per engine × gender (× language for HD),
add a prospect-gender field, and rebuild the filler bank to match. Final picks are audition-gated (ears decide).*

- **Widen the voice contract.** `AiSpeechOptions.voice` is locked to 6 legacy voices; `gpt-4o-mini-tts` now accepts
  `alloy, ash, ballad, coral, echo, sage, shimmer, verse, marin, cedar` (+ Cartesia UUIDs). Add an additive
  `voiceId?: string`, widen the OpenAI enum; update `contracts.ts`, `/ai/tts` zod, frontend `TtsVoice`. Pin
  `gpt-4o-mini-tts-2025-12-15`.
- **Best-voice defaults (research 2026-07-24; confirm by audition):**

  | Slot | HD — Cartesia Sonic (primary) | Standard — OpenAI (fallback) |
  |---|---|---|
  | Female | stable/realistic library voice — candidates **Skylar / Katie / Gemma**; native per language where quality holds | **`marin`** — OpenAI's recommended best-quality, female |
  | Male | stable/realistic library voice — candidates **Jameson / Carson / Archie** | **`cedar`** — OpenAI's recommended best-quality, male |

  - Cartesia: prefer **stable, realistic over emotive** (Cartesia's own agent guidance); pick native de/ru/uk voices
    from the dashboard where quality holds, else a strong multilingual voice (non-English Cartesia reportedly has
    less natural pacing — audition per language). voiceId UUIDs are resolved at the audition.
  - OpenAI: **`marin`/`cedar` ARE on the standalone `gpt-4o-mini-tts` endpoint** (corrects the earlier "Realtime-only"
    note) and are the best pair — conveniently one female, one male; keep richer `instructions` for liveliness. One
    voice speaks all languages (accented on de/ru/uk — acceptable for the rare fallback).
- **Gender field + dual-engine voice map.** Add `persona.gender` (`'female'|'male'`) to the Train setup (+ i18n) and
  the session persona JSON. Resolve from `{ gender, language }`: `map[gender] = { cartesia: <voiceId per lang>,
  openai: 'marin' | 'cedar' }`, matched so a Standard fallback changes only quality, not the person.
- **Filler-bank rebuild.** Fillers are timbre-matched to live TTS by design (`gateway/scripts/generate-fillers.ts`).
  New voices + gender ⇒ the bank gains a voice dimension: `public/fillers/<lang>/<voice>/<cell>-<n>.mp3`; regenerate
  per chosen **HD** voice (match the primary engine; a rare Standard fallback tolerates a minor filler mismatch).
  Update `fillerCell()`, `useFillerAudio.ts`, `generate-fillers.ts`.
- **Acceptance.** Blind A/B by ear per gender × language: HD voice ≥ 4/5 naturalness, no language regression;
  `marin`/`cedar` clearly beat `nova`; the gender selector yields the right-gender voice on **both** engines; fillers
  match the HD voice; no mid-reply timbre jump.

### Phase C — WebSocket streaming + Web-Audio playback  ◑  *(the latency win — Task F2 · code done 2026-07-31 · live measurement + cross-browser smoke pending)*

> **Progress 2026-07-31 (branch `research/cartesia-tts-migration`):** all code shipped — see
> [handoff](cartesia-phase-c-handoff-2026-07-31.md) for exact files, env vars, and the live gate.
> Implementation choices vs the sketch below: the browser leg is **chunked HTTP** (`POST /ai/tts/stream`, new route; per-sentence
> fetch + AbortController maps 1:1 onto the existing slot queue and barge-in), not a browser WS; the
> gateway↔Cartesia leg is a **persistent WS per API key** with one `context_id` per sentence
> (`continue:false` — per-sentence prosody, same as REST), **hand-rolled on Bun's native WebSocket**
> (`adapters/cartesia-ws.ts`, ~200 lines, injectable socket factory) instead of `@cartesia/cartesia-js`;
> abort sends a `cancel` frame so barge-in frees the US-side concurrency slot. The route replies
> `audio/pcm;rate=…;encoding=pcm_s16le` on success and **falls back to `audio/mpeg`** (whole-clip, Standard
> engine) for noHdVoice personas, pre-audio failures, non-streaming engines, or flags off — the client
> branches on Content-Type, so the frontend stays engine-agnostic. `synthesizeSpeechStream` resolves after
> the **first audio chunk** (ttsTtfbMs semantics preserved — no `latency_stats` change); PCM cached under a
> `pcm:<rate>:<lang>` key, never on error/abort. Frontend: `useTtsQueue` slot union (`url` slots — filler/
> opener/MP3 fallback — stay on the `<audio>` element; `pcm` slots play via the Web-Audio scheduler in
> `pcmAudio.ts` with cross-chunk byte carry + gapless scheduling); zero-audio stream failure retries once via
> `/ai/tts`. Flags: env `AI_TTS_STREAMING_ENABLED` + tenant `settings.features.streamingTts` (+ client
> AudioContext support). Gateway 87 + frontend 48 tests green; lint/typecheck/build green. **Still live
> (separate session):** staging TTFB probe vs the 313 ms REST result, Chrome+Safari (incl. iOS) smoke,
> barge-in-under-streaming, WS-drop fault injection against real Cartesia.

- Gateway: `CartesiaAdapter` WS mode using `@cartesia/cartesia-js` managed contexts; stream LLM sentences in with
  `continue`, low `max_buffer_delay_ms`; relay PCM chunks to the browser (gateway WS or chunked binary).
- Frontend: Web-Audio PCM chunk scheduler in `useTtsQueue` (keep the sentence-queue + filler + barge-in logic;
  swap only the transport/decode). Feature-flag it; MediaSource/MP3 path stays as fallback.
- **Acceptance:** `ttsTtfbMs` at provider-streaming levels (~40–150 ms target, measured); sentence ordering +
  barge-in preserved; cross-browser (Chrome + Safari) WebAudio smoke.

### Phase D — (Optional) browser-direct streaming  ☐  *(still gated — not started, by decision 2026-07-31)*

- Mint a short-lived Cartesia `access_token` on the gateway (mirror the Realtime `client_secrets` route);
  browser streams media **directly** to Cartesia, cutting the EU gateway media hop. Instructions/voice map/key
  stay server-side. Gate on Phase C data — only if the gateway hop proves to be a meaningful latency tax.
- **Gate status 2026-07-31:** the deciding input is the Phase C staging TTFB probe, which has not been run.
  Phase E was implemented ahead of D deliberately; revisit D only once the probe shows the gateway hop
  costing meaningful milliseconds.

### Phase E — HD-audio channel admission control & idle lifecycle  ◑  *(code done 2026-07-31 · live acceptance pending)*

> **Progress 2026-07-31 (branch `research/cartesia-tts-migration`):** all code shipped — see
> [handoff](cartesia-phase-e-handoff-2026-07-31.md). Implementation decisions vs the sketch below:
> **(E0, new)** the facade read its provider from a module-level constant, so a per-request
> `TtsSynthesisOptions.engine` override had to come first — with `engine: 'openai'` the existing
> fallback/`noHdVoice` branches become no-ops on their own. **(E2)** `/ai/tts` + `/ai/tts/stream` take an
> optional `callSessionId`, never an engine; `ttsRequestSchema` has no engine field and zod strips unknown
> keys, so a forged `engine` is ignored (asserted in a test). The pinned engine is memoised per
> tenant+user+session — keying by session id alone let a warm entry answer a request the tenant predicate
> would have rejected, caught during DB verification. **(E2b, new)** `/ai/opener` + `/ai/filler` now pick
> their pack by the *pinned* engine, not the global one; otherwise a Standard-tier call opens with an
> HD-voiced clip and jumps timbre into its first live reply. **(E3)** reclaim is count-only — never
> rewriting `status`, because the resume-draft feature depends on stale `active` rows surviving.
> **(E5)** the nudge/sign-off lines ship as a **static gateway module** (`services/train/idle-lines.ts`)
> rather than `train_prompts` rows: no prompt key in this product has a language axis, the repo seeds no
> prompt rows at all, and new keys would be invisible in the admin UI — while the openers already
> establish the static per-language prospect-utterance pattern. The wire shape (text in the start
> response) is identical either way, so promoting them to editable rows later is gateway-only.
> The Realtime lane pins `openai`, consumes no channel, and keeps its in-model silence handling.
> Gateway 103 + frontend 62 tests green; lint/typecheck/build green; migration `0005` applied and
> verified idempotent locally. **Still live (separate session):** force-overflow at cap=2, engine-override
> rejection, tab-kill TTL reclaim, idle nudge/hangup by ear in en/de/ru/uk, Standard-pack check.

*Goal: platform-managed Cartesia ("HD audio") with a per-tenant concurrent-channel cap; the engine is chosen once
at call start and pinned for the whole call; calls over the cap use OpenAI ("Standard audio"); idle calls self-end.
Low added cost — reuses `call_sessions` + Postgres, no new infra. Decisions ratified with stakeholder 2026-07-24.*

**Provisioning & framing.** Platform manages **all** keys; each large tenant gets a platform-provisioned Cartesia
**Scale account** (no per-firm negotiation). Cartesia = **"high resolution audio" (HD)**; OpenAI `gpt-4o-mini-tts` =
**"Standard audio"**. New tenant setting **`settings.hdAudio.concurrency`** (admin-configurable, default 15 = Scale);
calls beyond it use Standard. **Cost:** Standard (~$0.015/min) is *cheaper* than HD (~$0.03/min) → the cap is a
quality boundary, not a spend one; the Scale account is a fixed ~$299/mo/tenant.

- **E1 — Channel registry (Postgres, server-authoritative).** Reuse `call_sessions`; add `tts_engine text`
  (`'cartesia'|'openai'`) + `last_seen_at timestamptz`. HD channels in use =
  `count(*) where tenant_id=X and status='active' and tts_engine='cartesia' and last_seen_at > now() - interval '90s'`.
  **Atomic reserve** under a per-tenant `pg_advisory_xact_lock(hashtext(tenant_id))`: inside the lock, count HD
  channels; if `< hdAudio.concurrency` pin `'cartesia'`, else `'openai'`. Kills the count-then-insert race that would
  over-admit a 16th call.
- **E2 — Reserve at start + engine pinning.** New **`POST /ai/call-session/start`** → E1 admission → inserts the
  active session (pinned `tts_engine`, `last_seen_at=now()`) → returns `{ callSessionId, ttsEngine, audioTier }`.
  Runs **before the opener** (its TTS already consumes the channel). **`/ai/tts` becomes session-aware:** requires
  `callSessionId`, the gateway resolves the session's pinned `tts_engine` **server-side** (client cannot choose the
  engine) and synthesises on it. **Sticky for the whole call — never switch mid-call** (the "notices nothing" rule).
- **E3 — Heartbeat + TTL reclaim.** Client heartbeat every **~30 s** while active → refresh `last_seen_at`. A channel
  stale > **90 s** (3 missed beats) is counted free by E1 → reclaims channels from crashed/closed tabs; a clean
  `complete` releases immediately.
- **E4 — Idle lifecycle (designed silence UX).** Timer = time since the **rep** last spoke (reset on rep speech;
  prospect turns don't reset it). **45 s idle → nudge:** prospect speaks a short pre-scripted check-in ("Hello? Are
  you still there?"), persona/difficulty-toned, call language, synthesised live via the **pinned engine** (voice
  matches; latency irrelevant here); does not reset the timer. **90 s idle → auto-hangup:** prospect speaks a short
  sign-off, then the client calls `POST /ai/call-session/complete` → session `completed`, channel released, call ends
  (same path as End Call; coach report per current behaviour, marked abandoned). Configurable `AI_IDLE_NUDGE_MS=45000`
  / `AI_IDLE_HANGUP_MS=90000` (hangup == channel TTL by design); E3's server TTL is the backstop if the client dies.
- **E5 — New prospect utterances.** Author check-in + sign-off lines per **personality × difficulty × en/de/ru/uk**
  in the prompt/i18n system (new `ai_prompts`/`train_prompts` keys), interpolated with persona. E.g. friendly nudge
  "You still with me?"; brutal sign-off "I don't have time to wait — goodbye."
- **Prereq (dependency).** Phase E needs the **prospect gender field + dual-engine persona→voice map** — both
  delivered by **Phase B+** (§5: best voices `marin`/`cedar` + Cartesia HD + gender + filler rebuild). Do B+ first.
- **Schema (migration; prod = manual `db push`).** `call_sessions.tts_engine`, `call_sessions.last_seen_at`;
  `persona.gender` (session `persona` JSON + setup); tenant `settings.hdAudio.concurrency`.
- **Acceptance / tests.** (1) Set `hdAudio.concurrency=2`, drive 3 concurrent calls via train-eval → call 3 is
  Standard, calls 1–2 stay HD and **neither switches** ("notices nothing"). (2) Kill a tab mid-call → its HD channel
  reclaimed ≤ 90 s. (3) Idle: no rep speech → nudge ~45 s, auto-hangup + `completed` + channel freed ~90 s, all four
  languages. (4) `/ai/tts` ignores any client attempt to override the pinned engine. Configurable cap makes both
  engines deterministically testable (simulate "all channels busy").

### STT — no migration (see §4.2)

- Keep Web-Speech-first + Whisper/`gpt-4o-mini-transcribe` fallback. **Optional** English-only Ink streaming for
  server-side turn detection is deferred into F1/F3 as an independent spike, not part of this migration.

---

## 6. Concurrency & fallback design

- **Provisioning (decided 2026-07-24):** platform-managed per-tenant Cartesia **Scale account** (HD audio); a
  per-tenant configurable cap `settings.hdAudio.concurrency` (default 15). Overflow uses OpenAI **Standard audio** —
  *cheaper* per minute, so the cap is a quality boundary, not a spend one.
- **Admission at call start, sticky per call** (not per-request overflow): the engine is chosen once under a
  per-tenant advisory lock, pinned on the `call_session`, and used for every utterance of that call — a mid-call rep
  never switches engines. **Concrete design + idle lifecycle: Phase E (§5).**
- Size the tier from **peak simultaneous active calls** (not monthly minutes); Enterprise for > 15.
- Channel accounting reuses `call_sessions` + a `last_seen_at` heartbeat (no Redis); dead-tab channels self-reclaim
  via TTL. Log the HD-vs-Standard split as a scaling signal.

---

## 7. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Vendor latency ≠ our latency (EU→US network) | Phase A measures real TTFB per region/language before any WS spend; Phase D can bypass the gateway hop. |
| Naturalness traded for speed (§3.6) | Audition is a **hard gate**; prefer voice selection/cloning over tone text for persona expressiveness. |
| Emotion = 5-enum vs free-text `instructions` | Map persona×difficulty to {emotion, speed}; lean on per-persona **voiceId** (and cloning) for character. |
| Concurrency cap (15 on Scale) | Per-tenant configurable HD cap + admission-control-at-start with **sticky per-call** overflow to OpenAI Standard (Phase E) + Enterprise path. |
| Channel leak (tab closed → phantom HD channel) | `last_seen_at` heartbeat (~30 s) + 90 s TTL reclaim + idle auto-hangup (Phase E E3/E4); else all channels drift to Standard. |
| Mid-call engine switch (voice changes mid-reply) | Engine pinned on the session at start, resolved server-side per `/ai/tts`; never re-decided mid-call (Phase E E2). |
| `voice` enum → `voiceId` contract change | Additive `voiceId?: string`; keep the OpenAI enum; update `/ai/tts` zod + frontend `TtsVoice`. |
| DB CHECK rejects `cartesia` rows | Migration extends **both** the provider set and the `base_url` CHECK; test on local reset before `db push`. |
| Cache collisions across providers/formats | Extend A4 cache key with provider + output format. |
| GDPR cert gap | Flag for EU customers/hosting; confirm with stakeholders before onboarding EU tenants on Cartesia. |
| WS raw-PCM playback complexity/browser support | Web-Audio path feature-flagged with MediaSource/MP3 fallback retained. |

---

## 8. Measurement & acceptance (reuse the harness)

Every phase reruns the **same probe protocol** the July baseline used (train-eval `tts-probe.js`,
first-2-sentences per reply + 5×4 controlled series) and appends a `test-reports/` entry:

- **Latency:** client-side p50/p95 `ttsTtfbMs` **per language (en/de/ru/uk)** and per difficulty, vs locked
  baseline (client 1246/1948; server 1006/1628). Pair with server percentiles (`select * from latency_stats(7);`).
- **Stability:** error rate under 3-way concurrency (baseline 0/73); plus a **concurrency-cap test** — drive > tier
  limit and confirm graceful overflow-to-OpenAI, not user-visible failure.
- **Realism:** blind naturalness 1–5 per language × difficulty; target ≥ 4, no language regression.
- **Cost:** effective $/min from `usage_events`; target ≤ $0.05/call after cache.
- **Perceived latency:** turn-submit → first audible sound with filler on; target ≤ 0.5 s.
- Green `lint`/`typecheck`/`build`; `graphify update .`; prod migration applied if schema changed.

---

## 9. Task checklist (for the implementation plan built from this doc)

- [x] A. `CartesiaAdapter` (REST MP3) + `AiProviderId` + config + credentials + `invalidate` + cache-key extension. *(2026-07-27)*
- [x] A. Tone mapping (persona×difficulty → `generation_config`). *(2026-07-27, `cartesiaSpeechConfig`)*
- [◑] A. Probe run + audition report → **go/no-go**. *(2026-07-27: EN latency probe DONE, **PASS** — p50 313 ms vs 1246, [report](test-reports/2026-07-27-phase3-latency-benchmark-report.md); audition + de/ru/uk still open)*
- [◑] B. Migration (provider + base_url CHECK) + admin Keys UI + per-tenant resolution. *(2026-07-28; `0044` written, prod `db push` pending)*
- [x] B. OpenAI fallback path + `AI_TTS_FALLBACK_PROVIDER`. *(2026-07-28)*
- [x] B. Persona→voiceId map (A2) + de/ru/uk wiring. *(2026-07-28, `tts-voices.ts`; telephony A3 deferred to Phase C, `pl` n/a)*
- [x] B+. Widen voice enum (`marin`/`cedar`) + `voiceId`; best-voice defaults (HD Cartesia + Standard `marin`/`cedar`). *(2026-07-28)*
- [x] B+. `persona.gender` field + setup UI + dual-engine gender voice map. *(2026-07-28)*
- [◑] B+. Filler-bank rebuild per HD voice (`generate-fillers.ts`, `useFillerAudio.ts`, `<lang>/<gender>/` paths). *(2026-07-28 code; audio regen is a live step)*
- [◑] C. WS streaming adapter + Web-Audio playback (F2) + measured TTFB + cross-browser. *(2026-07-31 code done — `/ai/tts/stream` chunked-HTTP browser leg + hand-rolled per-key Cartesia WS (`cartesia-ws.ts`) + `pcmAudio.ts` scheduler + Content-Type fallback branching; live TTFB probe + Chrome/Safari smoke pending)*
- [ ] D. (Optional) browser-direct `access_token` route. *(gate unresolved — needs the Phase C staging TTFB probe first)*
- [x] E. `call_sessions.tts_engine` + `last_seen_at` migration; per-tenant `hdAudio.concurrency` setting + admin UI. *(2026-07-31, `0005`; field in EditTenantModal)*
- [x] E. `POST /ai/call-session/start` admission (advisory-lock reserve) + server-authoritative engine pinning on `/ai/tts`. *(2026-07-31; also `/ai/tts/stream` + the opener/filler packs, and the `TtsSynthesisOptions.engine` seam it needed)*
- [x] E. Heartbeat (~30 s) + 90 s TTL reclaim; idle nudge (45 s) + auto-hangup (90 s); nudge/sign-off lines en/de/ru/uk × persona. *(2026-07-31; lines are a static gateway module, not prompt rows — see the Phase E note in §5)*
- [x] E. Prereq: **Phase B+** (voice/gender/filler) completed first. *(2026-07-28)*
- [ ] E. Force-overflow test (cap=2, 3 calls) + leak/TTL test + idle test + engine-override rejection. *(live — deferred to a separate session)*
- [ ] STT: **no change**; log the English-only Ink turn-detection idea in F1/F3 backlog.

---

## 10. Open questions for stakeholders

1. ~~**Tier / billing model**~~ — **DECIDED 2026-07-24:** platform manages all keys; each large tenant gets a
   platform-provisioned Scale account; per-tenant HD-channel cap configurable (`settings.hdAudio.concurrency`),
   overflow → OpenAI Standard. Implemented in Phase E (§5). *(Future cost options: one shared Enterprise pool with
   per-tenant sub-limits instead of a Scale account per tenant; or **self-hosting Sonic on AWS SageMaker** at scale /
   for GDPR data-residency — analysis in [cartesia-self-hosting-aws-2026-07-27.md](cartesia-self-hosting-aws-2026-07-27.md).)*
2. **GDPR** — acceptable for current/near-term EU customers given Cartesia's cert gap?
3. **Voice identity** — use featured-library voices, or invest in **cloned** brand/persona voices (Startup+)?
4. **Telephony profile default** — 8 kHz "phone" sound per tenant, or HD default? (Carried from Phase-3 A3.)
5. **Fallback policy** — always fall back to OpenAI on Cartesia failure, or fail closed for tenants who configured
   Cartesia only?
6. **Transport architecture (Phase 3)** — keep building our own streaming path (MediaRecorder/MediaSource + a custom
   gateway WS) or **adopt a WebRTC orchestrator (LiveKit / Pipecat-class)** as voice-agent competitors do? Decides how
   far the latency program can reach and how much transport code we own vs the extractable-module goal. See §11.7.

> **Decision box — recommended 2026-07-24 (pending stakeholder ratification): Build now, adopt on a trigger.**
> *Framing:* we already run **two** transports — **Lane 1** HTTP component pipeline (default; `useStreamingTurn.ts` +
> RMS barge-in `useBargeIn.ts`) and **Lane 2** hand-rolled OpenAI-Realtime WebRTC (flagged; `useRealtimeCall.ts`, **no
> LiveKit dependency**). An orchestrator would be a *third* lane whose only unique value is *full-duplex **and** the
> per-tenant brain (§11.2) together*.
> - **Build now.** Improve Lane 1 in place: Cartesia **WS streaming TTS (F2)** + **cheap true barge-in (F3)** =
>   STT-partial confirmation (`gpt-realtime-whisper`/Deepgram) layered over the existing RMS gate, + the parallel
>   **chat-TTFB** program. Keeps the Bun gateway, the per-tenant brain, the single-box ops profile, and the
>   extractable-module goal; buys ~80 % of an orchestrator's barge-in value with **no platform change**.
> - **Adopt on a trigger — do NOT pay now.** Re-evaluate a WebRTC orchestrator only when **both** hold: (a) full-duplex
>   *with* the per-tenant brain becomes a priority, **and** (b) OpenAI Realtime's "OpenAI-model-only" limit blocks key
>   tenants. If triggered, prefer **LiveKit Agents (Node)** over Pipecat (Python) — closer to the Bun/TS stack — and
>   budget a new runtime + WebRTC (SFU/TURN) ops + relocating warmth/matrix/per-tenant-key logic into the agent worker.
> - **Latency truth.** Transport is **not** today's dominant lever: voice-to-voice ~3.8 s = chat-LLM TTFB **~2.6 s** +
>   TTS ~1.0 s. Cartesia removes the TTS segment *inside Lane 1* (no orchestrator needed); the remaining ~2.6 s is the
>   **LLM**, which no transport (WebRTC/LiveKit/Pipecat) can fix — only a faster model / streaming / prompt-cache
>   (§11.3). Adopting an orchestrator *for latency* is the wrong tool for the dominant problem.

---

## 11. OpenAI 2026 audio landscape — comparison & combinations

> Added 2026-07-24 in response to "research OpenAI's latest voice/live products (e.g. gpt-live-2.5) and compare."
> Same goals: **faster, more stable, more realistic.** All OpenAI facts below are web-sourced (§12), not from
> model memory — the current model IDs post-date the training cutoff, so treat vendor latency as **unverified**
> until probed. **`gpt-live-2.5` does not exist** as a public product; the real line is **GPT-Live-1 / -mini**.

### 11.1 What OpenAI actually shipped (as of 2026-07-24)

| Product | What it is | API status | Cost (sourced) | Notes |
|---|---|---|---|---|
| **GPT-Live-1 / GPT-Live-1-mini** (Jul 8 2026) | Full-duplex speech-to-speech (listen + speak simultaneously); replaces ChatGPT Advanced Voice; can delegate hard work to GPT-5.5 in the background | **Consumer ChatGPT only — no developer API yet** (waitlist / "coming soon", "weeks not months"); no published API price | consumer $8/$20/$100 tiers; API "~3–5× text APIs" (analyst estimate) | Best human-preferred naturalness. **Not buildable today.** No "2.5" version exists; only v1 + mini. |
| **gpt-realtime-2.1** (May 2026 GA) | Speech-to-speech w/ GPT-5-class reasoning, 128K ctx, built-in VAD/barge-in, 5 reasoning tiers | **GA** (Realtime API, WS/WebRTC) | audio in $32/M, out $64/M → ~$0.04–0.10/min effective | First-audio latency by reasoning: minimal ~1.12 s · low ~1.3–1.5 s · medium ~1.7 s · high ~2.33 s |
| **gpt-realtime-2.1-mini** | Cheaper Realtime tier | **GA** — **already the `AI_REALTIME_MODEL` default in this repo** | audio in $10/M, out $20/M (~3× cheaper) → ~$0.013–0.033/min | Powers the shipped, flagged Realtime Train path. |
| **gpt-realtime-whisper** | **Streaming, multilingual STT** (transcription-only); WS/WebRTC via Realtime API; adjustable emit-vs-correction latency | **GA** | **$0.017/min** (by audio duration) | "Designed for multilingual transcription", ISO-639-1 hint; accuracy varies by language — **validate de/ru/uk** by probe. |
| **gpt-realtime-translate** | Live speech translation, 70+ in → 13 out | **GA** | $0.034/min | Not relevant to Train (we don't translate). |
| **gpt-4o-mini-tts** (standalone REST TTS) | The current Train engine | GA | ~$0.015/min | **No newer standalone TTS shipped in 2026** — see 11.2. |

### 11.2 The decisive structural fact

**OpenAI shipped no new *standalone* (REST) TTS in 2026 — all voice innovation went into Realtime/full-duplex.**
Consequently the **component HTTP pipeline's ~1.0 s TTS floor will not improve from OpenAI's side.** OpenAI's
"faster/more realistic voice" answer *is* Realtime/GPT-Live — but Realtime **is** the LLM: the speech-to-speech
loop runs on OpenAI's own model, so it **cannot host a per-tenant text provider** (Claude, an openai-compatible
tenant model) and only preserves warmth via the `report_warmth` function tool + out-of-band responses (already
how the shipped Realtime path works). That is exactly the differentiator the strategy protects by keeping the
HTTP pipeline as the default.

**So the choice is not "Cartesia vs OpenAI" — it is "which lane":**
- **Lane 1 — component pipeline** (per-tenant LLM + warmth matrix, all languages, default & universal fallback).
  Its TTS is the bottleneck, and **only a streaming TTS engine fixes it. OpenAI doesn't sell one standalone →
  Cartesia is the answer for this lane.**
- **Lane 2 — full speech-to-speech** (premium, flagged). Best *raw* latency, but gives up the per-tenant brain.
  **Owned by OpenAI Realtime today; GPT-Live tomorrow.** Cartesia does not compete here (no S2S reasoning model).

### 11.3 Latency, honestly (why both lanes exist)

- **Realtime/GPT-Live collapses STT→LLM→TTS into one pass** → voice-to-voice ~1.1–1.5 s (reasoning minimal/low).
- **Component pipeline is 3 hops:** chat-LLM TTFB (**~2.6 s today** on `gpt-5.6-luna`) + TTS TTFB. Cartesia cuts
  the TTS segment from ~1.0 s to ~0.1–0.4 s, but **voice-to-voice stays gated by the chat-LLM TTFB** → ~2.7 s.
- **Implication:** Cartesia is the biggest *single* TTS win, but to make the component pipeline *competitive with
  Realtime on total latency*, the **chat-LLM TTFB must be attacked separately** (faster model / streaming / prompt-cache
  — a different workstream). Framed together: *Cartesia now (TTS) + chat-TTFB program → component pipeline ~0.9–1.3 s
  voice-to-voice while keeping the per-tenant brain*; that is the bet. If raw latency alone mattered, Lane 2 wins —
  but it costs the differentiator.

### 11.4 Option comparison against the three goals

Legend: ✅ strong · ➖ neutral/partial · ❌ weak. Latency = TTS-segment TTFB unless noted.

| Option | Faster | More realistic | More stable | Cost/min | de/ru/uk | Keeps per-tenant brain | Buildable now |
|---|---|---|---|---|---|---|---|
| **Current** — `gpt-4o-mini-tts` REST | ❌ ~1.0 s floor | ➖ ~2/5 | ✅ 0/73 errs | $0.015 | ✅ (thin voices) | ✅ | shipped |
| **Cartesia Sonic** (streaming TTS) | ✅ ~0.1–0.4 s (WS) | ✅ native voices (audition-gated) | ✅ +OpenAI fallback; ➖ concurrency cap | ~$0.03 | ✅ native | ✅ | ✅ (this plan) |
| **OpenAI Realtime** `gpt-realtime-2.1-mini` (S2S) | ✅ ~1.1–1.5 s *voice-to-voice* | ✅ ~4/5 (quality ceiling) | ✅ GA, VAD/barge-in | ~$0.013–0.033 | ✅ | ❌ OpenAI model only | ✅ **shipped, flagged** |
| **GPT-Live-1** (full-duplex) | ✅ best | ✅ best (human-preferred) | — | unknown | ✅ (assumed) | ❌ + delegates to GPT-5.5 | ❌ **no API yet** |
| **STT: `gpt-realtime-whisper`** | ✅ streaming, low-latency | n/a | ✅ GA | $0.017 | ✅ **multilingual** (verify) | ✅ (STT only) | ✅ |
| **STT: Cartesia Ink-2** | ✅ 66–98 ms TTCT | n/a | ✅ | ~$0.13/hr | ❌ **English only** | ✅ (STT only) | ✅ |

### 11.5 Combination options ("варианты комбинирования")

**A — Best-of-breed component pipeline (RECOMMENDED).**
Cartesia streaming TTS (Lane 1) · Web-Speech-first STT with **`gpt-realtime-whisper`** as the multilingual streaming
fallback + server-side endpointing for true barge-in (F1/F3) · OpenAI Realtime (`gpt-realtime-2.1-mini`) kept as the
**flagged premium** Lane-2 path · GPT-Live a watch item. Pair with a separate chat-TTFB program (11.3).
*Why:* each vendor on its strength; keeps the per-tenant brain + all languages; single biggest latency+realism win
on the default path; no lock-in (provider seam).

**B — All-in OpenAI Realtime / GPT-Live.**
Make full duplex the default. *Pro:* lowest raw voice-to-voice latency, one vendor, best naturalness. *Con:* **loses
the per-tenant text LLM and native warmth mechanics** (only `report_warmth`-tool approximation), kills the
extractable-TTS-module goal, and the best version (GPT-Live) **has no API**. → keep as the **premium flagged lane**,
not the default.

**C — Cartesia end-to-end (TTS + Ink STT).** *Rejected:* Ink streaming is English-only; regresses de/ru/uk.

**D — Wait for GPT-Live API.** *Not actionable now* (waitlist). Monitor GA; re-evaluate Lane 2 when it lands —
especially whether its GPT-5.5 delegation can carry any tenant-specific logic.

**Net recommendation:** proceed with **Option A**. It is a superset of the Cartesia plan (§1–§10) plus two refinements:
(1) STT streaming/barge-in should target **`gpt-realtime-whisper` (multilingual)**, not Cartesia Ink; (2) open a
**chat-LLM TTFB** workstream so Lane 1's total latency approaches Lane 2 without surrendering the per-tenant brain.

### 11.6 Refinement to the STT decision (§4.2)

§4.2 still holds — **do not migrate the STT default** off Web-Speech-first. New nuance from this research: when a
*streaming server-side STT* is wanted (barge-in F1/F3, non-Chrome/fallback robustness), the best option is now
**`gpt-realtime-whisper`** (multilingual, GA, $0.017/min, already an OpenAI-integrated provider) rather than
Cartesia **Ink** (English-only). Candidates for the F1 probe: `gpt-realtime-whisper` and **Deepgram Nova-3** (the
market-standard streaming STT for voice agents — multilingual, ~300 ms, strong noise robustness); Cartesia Ink only
for English-only calls. Decide the exact streaming-STT vendor inside F1 with a de/ru/uk accuracy probe.

### 11.7 Competitive reference — Hyperbound (scan 2026-07-24)

Hyperbound (YC S23) is the closest competitor to Train — AI buyer roleplay + coaching. Its **voice stack is not
public**; the points below are derived from its product behaviour + the standard voice-agent architecture (the full
competitor scan is intentionally kept out of this doc). Actionable takeaways:

1. **Realism is a data/product moat, not a TTS trick.** Its edge is buyer personas modelled on **2M+ hours of real
   B2B calls** + deep scorecards/methodology coaching. **Implication (folded into §4.1):** treat the **B6 prompt/persona
   pack** as a first-class realism lever alongside the engine swap; the Cartesia migration alone will not deliver
   "more realistic."
2. **Transport — the industry adopts a WebRTC orchestrator.** Browser realtime voice-agent products of this class
   typically run on **LiveKit / Pipecat-class** orchestration (WebRTC; built-in turn-taking / barge-in / endpointing)
   with best-of-breed components — the canonical stack is *LiveKit + Deepgram (STT) + Cartesia (TTS) + OpenAI/Claude
   (LLM)*, i.e. **our Cartesia bet is one component of it.** Phase 3 (F1/F2) currently assumes we *build* the streaming
   transport; the **build vs adopt** decision is resolved in the **§10 Q6 decision box** (recommended: build now, adopt
   on a trigger). Adopting could shortcut true barge-in (F3) + streaming STT (F1); building keeps full control + the
   extractable-module goal.
3. **External latency bar.** Competitor-class products target **voice-to-voice < 800 ms** (barge-in < 200 ms). Use it
   as the external bar beside our internal targets (§11.3); today's ~3.8 s is the gap the streaming transport +
   streaming TTS close.

**Net: no change to the Cartesia core — Hyperbound validates it.** Additions are only the three above: realism caveat
(§4.1), the build-vs-adopt-transport question (§10 Q6), and Deepgram Nova-3 as an F1 STT candidate (§11.6).

---

## 12. Sources (accessed 2026-07-24)

- Cartesia TTS WebSocket — https://docs.cartesia.ai/api-reference/tts/websocket
- Cartesia TTS bytes (REST, output formats incl. MP3) — https://docs.cartesia.ai/api-reference/tts/bytes
- Cartesia TTS models / languages — https://docs.cartesia.ai/build-with-cartesia/models/tts
- Cartesia STT models (Ink) — https://docs.cartesia.ai/build-with-cartesia/models/stt
- Cartesia STT streaming WebSocket — https://docs.cartesia.ai/api-reference/stt/stt
- Introducing Ink (STT, latency, English) — https://www.cartesia.ai/blog/introducing-ink-speech-to-text
- Cartesia pricing & concurrency — https://www.cartesia.ai/pricing
- JS/TS SDK — https://github.com/cartesia-ai/cartesia-js · https://www.npmjs.com/package/@cartesia/cartesia-js
- Sonic 3 on SageMaker (42 languages, Sonic 3) — https://aws.amazon.com/about-aws/whats-new/2026/02/cartesia-sonic-3-on-sagemaker-jumpstart
- Competitor comparison (downsides: expressiveness, GDPR) — https://inworld.ai/resources/inworld-vs-cartesia
- OpenAI GPT-Live launch (consumer, no API yet) — https://openai.com/index/introducing-gpt-live/ · https://simonwillison.net/2026/Jul/8/introducing-gptlive/ · https://www.eesel.ai/blog/gpt-live-pricing
- GPT-Live API status ("coming soon", waitlist) — https://wavespeed.ai/blog/audio-and-voice-models/gpt-live-api/ · https://apidog.com/blog/gpt-live-api/
- OpenAI next-gen audio API models (May 2026: gpt-realtime-2, translate, whisper) — https://openai.com/index/advancing-voice-intelligence-with-new-models-in-the-api/ · https://chatforest.com/builders-log/openai-realtime-api-ga-gpt-realtime-2-voice-agent-builder-guide/
- Realtime API pricing (gpt-realtime-2.1 / -mini / translate / whisper) — https://aireiter.com/blog/openai-realtime-api-pricing · https://tokencost.app/blog/openai-gpt-realtime-2-voice-pricing
- gpt-realtime-whisper (streaming multilingual STT) — https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/gpt-realtime-whisper · https://developers.openai.com/api/docs/models/gpt-realtime-whisper
