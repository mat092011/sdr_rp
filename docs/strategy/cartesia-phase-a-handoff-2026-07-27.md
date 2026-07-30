# Cartesia Migration — Phase A Handoff

**Date:** 2026-07-27 · **Branch:** `research/cartesia-tts-migration` · **Status:** code done · **latency
half of the go/no-go gate PASSED live on staging 2026-07-27** (client ttsTtfb p50 313 ms vs baseline 1246,
~75% faster — [report](test-reports/2026-07-27-phase3-latency-benchmark-report.md)); naturalness audition +
de/ru/uk still open**
**Plan:** [cartesia-migration-plan-2026-07-24.md](cartesia-migration-plan-2026-07-24.md) (§5 Phase A, §3.5 fit table)

---

## What shipped

A **Cartesia Sonic TTS adapter (REST `/tts/bytes`, MP3)** behind the existing `synthesizeSpeech` provider
seam, selectable via `AI_TTS_PROVIDER=cartesia`. **Zero frontend risk:** the `/ai/tts` route still streams
`audio/mpeg` (chunked), so `useTtsQueue` / `MediaSource` playback, the filler system, barge-in, usage
tracking, and the A4 cache are all unchanged. Fully reversible — unset `AI_TTS_PROVIDER` (or set `openai`)
and the OpenAI path is byte-for-byte what it was.

Transport is **plain `fetch`** (no `@cartesia/cartesia-js` dependency added) — the SDK is only needed for the
WS managed contexts in Phase C.

## Files touched

| File | Change |
|---|---|
| `gateway/src/services/ai/contracts.ts` | `AiProviderId` += `'cartesia'`. `AiSpeechOptions` unchanged (voice-enum widening is Phase B+). |
| `gateway/src/config.ts` | `AI_TTS_PROVIDER` `z.literal('openai')` → `z.enum(['openai','cartesia'])`; added `AI_CARTESIA_*` vars (all optional/defaulted). |
| `gateway/src/services/ai/credentials.ts` | `envPlatformCredentials()` `cartesia` branch (`AI_CARTESIA_API_KEY`, no base_url); `invalidateProviderCredentials()` now also drops `:cartesia`. |
| `gateway/src/services/ai/adapters/cartesia.adapter.ts` | **New.** `AiProviderAdapter`, `capabilities={'speech'}`, `synthesizeSpeech()` → POST `/tts/bytes` MP3; errors normalized to `AiProviderError` (401/403→AUTH, else REQUEST_FAILED); injectable `fetchImpl`. |
| `gateway/src/services/ai/ai-api.service.ts` | Registered `['cartesia', new CartesiaAdapter()]`; added `cartesiaSpeechConfig()` (persona×difficulty → `{emotion,speed}` JSON); `synthesizeSpeech()` picks model + tone builder + cache-key format per provider. |
| `gateway/src/services/ai/tts-cache.ts` | `ttsCacheKey(text, voice, instructions, model, provider, format)` — added `provider` + `format` so OpenAI/Cartesia audio never collide. |
| `gateway/test/cartesia-adapter.test.ts` | **New.** Request shape, MP3 pass-through, `generation_config` present/absent, 401→AUTH, 500→REQUEST_FAILED, missing voice→NOT_CONFIGURED, `cartesiaSpeechConfig` mapping. |
| `gateway/test/tts-cache.test.ts` | Extended for the new signature + provider/format variance. |
| `gateway/.env.example`, `CLAUDE.md` | Documented `AI_TTS_PROVIDER=openai\|cartesia` + the `AI_CARTESIA_*` block. |

## New env vars (only read when `AI_TTS_PROVIDER=cartesia`)

| Var | Default | Notes |
|---|---|---|
| `AI_CARTESIA_API_KEY` | — | Platform key for the spike (per-tenant creds are Phase B). Resolves via the env platform-credential path; `usePlatformAiKey` tenants use it like any other provider. |
| `AI_CARTESIA_BASE_URL` | `https://api.cartesia.ai` | |
| `AI_CARTESIA_TTS_MODEL` | `sonic-3.5` | Sent as `model_id`. Pin a dated snapshot in prod. |
| `AI_CARTESIA_VERSION` | `2026-03-01` | `Cartesia-Version` header. |
| `AI_CARTESIA_VOICE_ID` | — | **Required to synthesize** — missing → `AI_PROVIDER_NOT_CONFIGURED`. Single default voice; persona→voiceId map is Phase B/A2. |
| `AI_CARTESIA_SAMPLE_RATE` | `24000` | Matches OpenAI mp3 (24 kHz). |
| `AI_CARTESIA_BIT_RATE` | `128000` | Cartesia mp3 requires a bit_rate. |
| `AI_CARTESIA_LANGUAGE` | `en` | Single default; per-call de/ru/uk wiring is Phase B/A3. |

## How to enable locally

1. In `gateway/.env`: `AI_TTS_PROVIDER=cartesia`, `AI_CARTESIA_API_KEY=<scale-account-key>`,
   `AI_CARTESIA_VOICE_ID=<library-voice-uuid>`.
2. For a `usePlatformAiKey` tenant the env key resolves automatically; otherwise store a `cartesia` row on the
   tenant (per-tenant DB creds + admin Keys UI land in Phase B — the resolver already handles any provider row).
3. Restart the gateway. Startup capability check passes because `CartesiaAdapter` advertises `speech`; a bad
   `AI_TTS_PROVIDER` value fails config validation at boot.
4. Train's TTS now routes through Cartesia; the route response and frontend are unchanged.

## Verification done (no live calls)

- `bun test test/` — **54 pass** (incl. the new Cartesia suite; the 401/500 ERROR log lines are the expected
  fault-injection cases).
- `bun run typecheck`, `bun run lint`, `bun run build` — all clean.
- `graphify update .` — graph refreshed.
- OpenAI path regression-safe: default env (`AI_TTS_PROVIDER` unset) leaves the OpenAI adapter/model/cache
  behavior identical.

## Live result — 2026-07-27 (staging, EU, EN, n=24)

Full write-up: [test-reports/2026-07-27-phase3-latency-benchmark-report.md](test-reports/2026-07-27-phase3-latency-benchmark-report.md).

- Deployed the branch to staging, set `AI_TTS_PROVIDER=cartesia` + a Free-tier platform key + English voice,
  ran the `train-eval` `tts-probe` sweep (8 EN texts × difficulty 1/2/3, sequential).
- **24/24 `200 · audio/mpeg`, 0 errors.** Client ttsTtfb **p50 313 ms / p95 527 ms** (warm) vs baseline
  **1246 / 1948** → **~75% / ~73% faster (~4×)**. Only the first call paid a 1194 ms cold-start.
- **Server-side** (gateway→Cartesia only, via `latency_stats`, n=25): **p50 95 ms / p95 399 ms** vs the 07-16
  server baseline 1006 / 1628 → **~90% / ~75% faster** — confirms the win isn't a client-location artifact.
- **Latency half of the gate: PASS (decisive)** — even on the whole-clip REST path, before the Phase C WS win.
- **Still open:** blind naturalness audition (human, per language × difficulty) + de/ru/uk (needs Phase B/A3
  language wiring, or env-swap runs) + concurrency-cap test (Free tier = 2).

## Intentionally NOT in Phase A (deferred)

- **Live go/no-go gate (Phase A steps 5–6):** `tts-probe.js` latency run (en/de/ru/uk × difficulty 1/2/3) vs
  the locked 07-16 baseline (client p50 1246 / p95 1948; server p50 1006 / p95 1628) **and** a blind
  naturalness audition (≥4/5, no language regression) → decides go/no-go + the persona→voiceId map. Append a
  `test-reports/` entry.
- **Phase B:** per-tenant Cartesia credential + DB migration (extend the `provider` CHECK **and** the
  `base_url` CHECK to accept a `cartesia`/`base_url IS NULL` row; since the Postgres migration this ships as
  `db/migrations/0004_…` and the deploy applies it — the `supabase db push` noted here is obsolete) + admin
  Keys UI row; OpenAI fallback on Cartesia failure behind `AI_TTS_FALLBACK_PROVIDER`; persona→voiceId map;
  full de/ru/uk/pl per-call language wiring; optional telephony (8 kHz μ-law) profile.
- **Phase B+:** widen the `voice` enum + additive `voiceId?: string` (`contracts.ts`, `/ai/tts` zod, frontend
  `TtsVoice`); `marin`/`cedar` OpenAI defaults; `persona.gender` field; dual-engine gender voice map; filler
  bank rebuild per HD voice.
- **Phase C:** WebSocket streaming (raw PCM) + Web-Audio playback — the real latency win.
- **Phase E:** HD-channel admission control (`call_sessions.tts_engine` + `last_seen_at`, advisory-lock
  reserve, sticky-per-call engine pinning, idle nudge/hangup).

## Notes / decisions for the reviewer

- **`generation_config` is coarse by design.** `cartesiaSpeechConfig` maps persona×difficulty to Cartesia's
  5-value emotion enum + a 0.6–1.5× speed (skeptical→neutral, friendly/champion→content, analytical→calm,
  busy→neutral; d1≈0.95 / d2≈1.0 / d3≈1.1). Values are **audition-tunable** — persona character is meant to
  lean on voiceId selection, not tone text (plan §7). The value is an opaque JSON string the adapter parses;
  a non-JSON/absent value simply omits `generation_config`.
- **Cache correctness:** the key now includes `provider` + `format`; model already differs (`sonic-3.5` vs
  `gpt-4o-mini-tts`) and instructions differ (JSON vs free-text), so cross-provider collisions were already
  unlikely — this makes it explicit and future-proofs Phase C's PCM format.
- **Model/voice per provider:** `synthesizeSpeech` selects `AI_CARTESIA_TTS_MODEL` when the active TTS
  provider is Cartesia, so `usage_events` attributes `sonic-3.5` correctly.
