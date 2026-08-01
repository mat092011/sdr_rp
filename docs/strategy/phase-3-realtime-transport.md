# Phase 3 — Real-time transport (the quarterly bet)

> Part of [Service Quality Strategy](service-quality-strategy.md). Testing & sign-off: [testing-and-acceptance.md](testing-and-acceptance.md).

**Status:** ☐ Not started · ☐ In progress · ☐ Done
**Owner:** _TBD_ · **Target window:** ~3–5 weeks · **Start only after Phase 1 is measured** and Phase 1.5 has
chosen the TTS engine + voice map.
**Expected outcome:** voice-to-voice into the ~0.8–1.2 s band; each prospect sounds like a distinct person;
true barge-in. **The component pipeline (warmth mechanics, prompt matrix, per-tenant providers) is preserved
— only the transport and the TTS engine change.**

---

> **Decision note — 2026-07-11:** The earlier decision to keep OpenAI Realtime speech-to-speech outside
> the production path is reversed for the feature-flagged Train path. Warmth is preserved through the
> `report_warmth` function tool, and the gateway still resolves an official OpenAI key before minting a
> short-lived browser secret. Tenants using compatible-only chat providers remain on the existing HTTP
> pipeline, which is also the fallback when Realtime is unavailable. The former Realtime comparison-only
> scope and the related “do not put it on the production path” backlog item are superseded by this decision.

## Goal

The architectural shift that separates this product from Vapi-tier latency, *without* giving up the warmth
mechanics / matrix / per-tenant model that are its differentiator. Builds on the Phase 1.5 TTS decision and
the existing [../tts-research-and-plan.md](../tts-research-and-plan.md).

## Scope

- **In:** `TtsProvider` abstraction + Cartesia, persona→voice map, de/pl/uk wiring, WebSocket audio channel,
  streaming STT, streaming TTS over WebSocket, STT-partials barge-in, history window.
- **Out:** Replacing the HTTP Train pipeline. The feature-flagged Realtime path uses WebRTC when an official
  OpenAI key is resolvable; HTTP remains the default, compatible-provider path, and failure fallback.

---

## Tasks

### Task A1 — `TtsProvider` abstraction + Cartesia Sonic  ☐
> **Detailed build-out:** [cartesia-migration-plan-2026-07-24.md](cartesia-migration-plan-2026-07-24.md) — Cartesia
> research (measured docs, not brochure), code-level fit analysis, the staged plan (REST-MP3 drop-in gate →
> per-tenant hardening → WS/Web-Audio streaming → optional browser-direct), the concurrency/fallback design, and
> the **STT decision (do not migrate — Ink is English-only)**.
- **Files:** extend `gateway/src/services/ai/` with a Cartesia speech adapter; `gateway/src/config.ts` (provider selector + Cartesia credential); `frontend/src/api/gateway.ts` + `useTtsQueue.ts` only if the wire format changes.
- **Design:** implement the existing provider-neutral `synthesizeSpeech` contract. Provider selection is explicit per capability; an unsupported or failed provider returns a normalized error and never silently sends tenant data to another provider.
- **Acceptance:** TTS routes through the abstraction; Cartesia primary, OpenAI fallback on failure; frontend playback unchanged for the MP3/Opus path.
- **Tests:** integration (provider selection + forced-failure fallback); manual call on Cartesia; `ttsTtfbMs` before/after.

### Task A2 — Persona → voice map  ☐
- **Files:** a config table `personality × gender × language → voiceId` per provider; resolve in `textToSpeech()` from the call's persona when the request doesn't pin a voice.
- **Input:** the locked voice map from the Phase-1.5 audition.
- **Acceptance:** different personas produce audibly different voices; language switches the voice correctly.
- **Tests:** manual matrix listen (personas × languages); blind "distinct person?" check.

### Task A3 — de/pl/uk wiring + telephony profile  ☐
- **Files:** `frontend/src/features/train/TrainPage.tsx` (`SPEECH_LANG` ~L26-30) + setup selector; gateway `audioProfile: 'telephony' | 'hd'` (8kHz μ-law re-encoded in gateway, optional subtle line noise), default per tenant, overridable per call.
- **Acceptance:** German + Polish + Ukrainian selectable and intelligible; telephony profile audibly "phone-like" vs HD; both stream via the existing `MediaSource` path.
- **Tests:** manual per-language call; A/B telephony vs HD; barge-in still works under telephony.

### Task F1 — WebSocket audio channel + streaming STT  ☐
- **Files:** new gateway WS endpoint; `frontend/src/features/train/recording/*` (stream chunks instead of record→upload); a streaming-STT provider (Deepgram streaming or OpenAI Realtime transcription) behind an interface.
- **Design:** mic streams chunks immediately; gateway proxies to streaming STT; partials arrive while the rep is still talking; server-side endpointing determines end-of-turn.
- **Honest scoping:** Web Speech already gives ~0 ms STT on the happy path, so this mainly wins on the **fallback path, non-Chrome browsers, and de/pl/uk** where Web Speech is weak — real, but not the common case. Keep Web-Speech-first as an option; the streaming path is the robust universal fallback + the source of partials for barge-in.
- **Acceptance:** end-of-turn detected server-side; partials available; fallback/non-Chrome path no longer pays record+upload latency.
- **Tests:** latency benchmark (record-end → endpoint) vs Phase-0 baseline; cross-browser; de/pl/uk accuracy.

### Task F2 — Streaming TTS over WebSocket  ◑  *(code done 2026-07-31 · live TTFB probe + cross-browser smoke pending — [handoff](cartesia-phase-c-handoff-2026-07-31.md))*
- **Files:** Cartesia/ElevenLabs WS in the `TtsProvider`; `useTtsQueue.ts` playback via WebAudio chunks (the **sentence-queue logic stays — only the transport changes**).
- **Design:** sentences leave as the LLM generates them; audio chunks play as they arrive. This is the unambiguous half of the latency win.
- **Acceptance:** `ttsTtfbMs` drops to provider-streaming levels (~40–150 ms target); sentence ordering + barge-in preserved.
- **Tests:** `ttsTtfbMs` before/after; manual call (ordering, interrupt); cross-browser WebAudio smoke.
- **As built (Cartesia migration plan §5 Phase C):** `POST /ai/tts/stream` (chunked-HTTP browser leg — per-sentence fetch keeps the slot queue + barge-in abort semantics) relaying raw `pcm_s16le` from a persistent per-API-key Cartesia WS (`adapters/cartesia-ws.ts`, hand-rolled, cancel-frame on abort); Content-Type-branched `audio/mpeg` fallback (Standard engine / noHdVoice / flags off) plays progressively via MediaSource — no fallback latency regression. Flags: `AI_TTS_STREAMING_ENABLED` × tenant `features.streamingTts`. Per-sentence contexts (`continue:false`); cross-sentence input streaming deliberately deferred.

### Task F3 — True barge-in on STT partials  ☐
- **Files:** `useBargeIn.ts` (keep RMS as the cheap first filter) + the streaming-STT partials; `abortCurrentTurn` already aborts TTS+LLM.
- **Design:** RMS gate triggers candidate interrupt; confirm it's *speech* (not a cough/noise) via an STT partial before aborting. Abort TTS + LLM on confirmed interrupt.
- **Acceptance:** real interruptions abort fast; coughs/background noise don't; no spurious aborts mid-sentence.
- **Tests:** manual interrupt vs noise trials; false-abort rate (manual log); latency from speech-onset to abort.

### Task F4 — OpenAI Realtime continuous-call upgrade  ☐
- **Files:** Realtime gateway config/adapter/session route; Train Realtime hook; active-call transcript, speaking, and coach components; Train locale files.
- **Design:** tune semantic VAD per difficulty, optionally enable noise reduction/reasoning, mint out-of-band coach instructions, and route text-only hint responses by response ID. Keep the HTTP recorder, streaming-turn, and TTS queue paths unchanged.
- **Acceptance:** disabled tenants receive `REALTIME_DISABLED`; optional adapter fields omit cleanly; hints are throttled, deferred during prospect speech, excluded from the transcript, counted in usage, and reported at completion; Realtime presents a continuous captions UI with speaking indicators and fallback visibility.
- **Tests:** adapter request-body unit test; gateway/frontend typecheck and lint; production builds; live en/ru/uk Realtime call with interruption, hint throttle/defer, reconnect, disabled-feature, and forced-fallback checks. The existing HTTP Train eval harness cannot exercise out-of-band Realtime hint responses, so prompt quality requires the live Realtime test.

### Task B4 — History window  ☐
- **Files:** `gateway/src/routes/ai/chat.ts` (history schema `z.array(messageSchema)` ~L40; `buildChatPromptParts`).
- **Design:** cap at the last ~16 turns with a zod `.max()`, plus a short generated **summary of the call opening** so early context isn't lost.
- **Acceptance:** input tokens per turn stop growing unbounded with call length; behavior unaffected on long calls.
- **Tests:** token-growth check over a long call; eval-harness no-regression run.

---

## Recommended testing for this phase (summary)

| Test type | Applies to | Notes |
|---|---|---|
| Latency benchmark (end-to-end) | F1, F2 | the headline ~0.8–1.2 s target; vs Phase-0/Phase-1 baselines |
| Integration + fault-injection | A1, F1, F2 | provider fallback, WS drop/reconnect |
| Manual exploratory (live call) | A2, A3, F3 | distinct voices, telephony, real barge-in |
| Cross-browser audio | F2, F3 | WebAudio + WS on Chrome + Safari |
| Blind subjective rating | A2, A3 | "distinct person?", telephony realism |
| Load / concurrency | A1, F1, F2 | **Cartesia concurrency caps** + WS connection limits under simultaneous calls |
| Eval-harness regression | B4 | history window doesn't change behavior |
| i18n | A3 | de/pl/uk selectable + intelligible |
| Realtime integration + i18n | F4 | Hint routing/throttle/defer, continuous-call UI, fallback telemetry, en/ru/uk |

## Success criteria (phase DoD)

- [ ] Speech provider abstraction live; Cartesia selectable with explicit failure behavior; persona→voice map producing distinct voices.
- [ ] de/pl/uk selectable and intelligible; telephony vs HD profile working, both stream + play.
- [ ] WebSocket audio channel + streaming STT; endpointing server-side; partials available.
- [ ] Streaming TTS over WS; `ttsTtfbMs` at provider-streaming levels.
- [ ] True barge-in (STT-confirmed); spurious aborts near zero.
- [ ] History window bounded; eval-harness shows no behavior regression.
- [ ] **End-to-end voice-to-voice in the ~0.8–1.2 s band** (record vs baselines).
- [ ] Concurrency validated against expected simultaneous-call volume (Cartesia tier + WS limits).
- [ ] `lint` / `typecheck` / `build` green; `graphify update .`; any schema change ships as a `db/migrations/` file (the deploy applies it).

## Work log

| Date | Who | Task | Result / measurement |
|---|---|---|---|
| 2026-07-11 | Codex | AI provider foundation | Added capability registry, OpenAI and OpenAI-compatible adapters, normalized credentials/errors, and migrated every gateway AI route. Focused tests 4/4 and full lint/typecheck/build pass. |
| 2026-07-12 | Codex | F4 Realtime continuous-call upgrade | Implemented conditional VAD/noise/reasoning options, out-of-band coach hints, continuous captions/speaking UI, and fallback telemetry. Gateway tests 5/5, gateway/frontend typecheck and lint pass, gateway build passes; frontend Vite bundle blocked by sandbox `spawn EPERM`, live Realtime test not run. |
| 2026-07-31 | Claude | Phase E — HD-channel admission control + idle lifecycle (code) | Cartesia migration plan §5 Phase E shipped on `research/cartesia-tts-migration`: migration `0005` (`call_sessions.tts_engine` + `last_seen_at` + partial index), advisory-locked `reserveChannel` (`services/train/hd-channels.service.ts`), `POST /ai/call-session/start` + `/heartbeat`, server-authoritative engine pinning on `/ai/tts`, `/ai/tts/stream` and the opener/filler packs (client sends only a `callSessionId`; a forged `engine` is stripped), `TtsSynthesisOptions.engine` seam, static idle line bank (`services/train/idle-lines.ts`, en/de/ru/uk × personality × difficulty), 30 s heartbeat + rep-silence nudge/auto-hangup hooks, `settings.hdAudio.concurrency` + admin field. Gateway 103 + frontend 62 tests, lint/typecheck/build green; `0005` applied and re-verified idempotent locally. Live acceptance (force-overflow, TTL reclaim, idle by ear ×4 languages) deferred to a separate session. |
| 2026-07-31 | Claude | F2 Streaming TTS over WS (code) | Cartesia migration plan §5 Phase C shipped on `research/cartesia-tts-migration`: `POST /ai/tts/stream` (chunked-HTTP browser leg, raw `audio/pcm` s16le, Content-Type fallback to `audio/mpeg`), persistent per-API-key Cartesia WS client (hand-rolled, cancel-frame on barge-in), `synthesizeSpeechStream` facade (first-chunk resolution, Standard-engine fallback, `pcm:` cache key), Web-Audio scheduler + `url\|pcm` slot union in `useTtsQueue` (fillers/openers unchanged). Flags: `AI_TTS_STREAMING_ENABLED` + tenant `features.streamingTts`. Gateway 87 + frontend 48 tests, lint/typecheck/build green. Live TTFB measurement + Chrome/Safari smoke deferred to a separate session. |
| 2026-08-01 | Claude | E8 Credential hygiene + fallback visibility (code) | Phase D wave 1, [findings doc](cartesia-phase-d-findings-and-actions-2026-07-31.md) §3 E8. A Cartesia key stored with a trailing space made every header value illegal, so Cartesia never ran in prod and the OpenAI fallback disguised a total outage as slowness — while the runtime quoted the key back into the PM2 logs. Four parts: **trim** (`z.string().trim()` on the ai-keys route + defensive trim in `credentials.ts` covering all three sources + `.trim()` on the three env keys; `''` now maps to `undefined` not `null`, so a whitespace-only key can no longer delete a credential row); **redact** (new leaf `lib/redact.ts`, exact-value-first then shape patterns, applied at both Cartesia adapters, the openai-compatible log, and `tts-stream.ts`; `error-handler.ts` no longer logs an `AiProviderError`'s cause chain, which is what carried the OpenAI SDK's undici cause; `server.ts` now reuses `lib/logger.ts` instead of building a second redact-less pino); **verify** (optional `verifyCredentials` on the adapter contract — Cartesia probes the real synthesis path, OpenAI/compatible use token-free `models.list()`; only a definitive `AI_PROVIDER_AUTH_FAILED` blocks a save, anything else saves anyway); **alert** (`countConsecutiveTtsFallbacks` + `tenantsWithRecentTtsFallback` on `fellBack` only — never `noHdVoice` — surfaced as an amber warning in the Keys modal at ≥5 and an amber badge on the tenants row, en/ru/uk). Gateway 126 + frontend 68 tests, lint/typecheck/build green. **Live checks and the key rotation + `pm2 flush` are still outstanding.** |
| 2026-08-01 | Claude | E6 Streaming fallback fix (code) | Phase D wave 1 §3 E6. `defaultSocketFactory` throws a synchronous `TypeError` on a malformed key, and `acquire()` runs *before* `streamContext`'s try block, so it escaped the facade's `instanceof AiProviderError` guard and returned HTTP 500 while the REST path degraded to Standard on the identical fault. Caught inside `acquire` rather than by moving the call into the try — `streamContext`'s `finally` dereferences `conn`, which would be undefined. Throw is scrubbed and rewrapped as `AiProviderError`. 2 new tests. This is the precondition for lifting `F2·hold`: `AI_TTS_STREAMING_ENABLED` defaults to `true`, so prod was one tenant-settings write away from 500s. |
| 2026-08-01 | Claude | E7 Idle nudge fix (code) | Phase D wave 1 §3 E7. The clock sampled `isRecording` on its *edge*, recording activity once when recording started, so a rep talking for 45 s was interrupted and the call completed `abandoned` at 90 s. `useIdleCallLifecycle` now takes two required signals with deliberately different semantics: `repSpeaking` resets the clock every tick (activity), `prospectSpeaking` only suppresses (a reset would let the nudge's own audio re-arm the nudge forever and the hangup would never fire). `noteRepActivity` and its edge-triggered effect deleted; `processing` dropped from the active window since STT+LLM time is not rep silence. 3 new tests. **Known consequence:** `walkie` mode holds `isRecording` true until a second tap, so an abandoned walkie tab never nudges or hangs up and keeps its HD channel — accepted (default mode is `auto`), pinned by a test. |
| | | | |

## Open questions / backlog

- **E11 — the cap is currently 15 while the key is free-tier.** Measured 2026-08-01: no tenant carries a
  `settings.hdAudio.concurrency` override and `AI_HD_AUDIO_DEFAULT_CONCURRENCY` is unset, so admission
  control hands out HD to calls the provider will refuse. One env variable once the tier is confirmed —
  see [Phase D findings](cartesia-phase-d-findings-and-actions-2026-07-31.md) §3 E11.
- **E10 — call-completion events almost never land.** Measured 2026-08-01: 1146 `call_turn` rows over 30
  days but only **4** completions, none carrying `abandoned` or `durationMs`. Abandoned rate, call
  duration, mode split and barge-in rate are therefore all unmeasurable, and E7's regression watch had
  to be struck. Trace the client path before fixing — §3 E10.
- **Cartesia concurrency caps (2→15→custom)** are the main scale risk — size the tier to peak simultaneous calls; the `TtsProvider` abstraction enables overflow/fallback to OpenAI/Azure.
- Streaming STT vendor (Deepgram vs OpenAI Realtime transcription) — decide during F1 on cost + de/pl/uk accuracy.
- The old Realtime comparison-only decision is superseded by the 2026-07-11 decision note above.
- Telephony "phone sound" defaults per tenant — confirm with stakeholders.
