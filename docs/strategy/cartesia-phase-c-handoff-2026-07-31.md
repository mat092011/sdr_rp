# Cartesia Migration — Phase C Handoff

**Date:** 2026-07-31 · **Branch:** `research/cartesia-tts-migration` · **Status:** **code done**
(gateway 87 + frontend 48 tests, typecheck / lint / build all green; `graphify update` done) · **live steps
gate enablement** (staging TTFB probe, Chrome/Safari smoke, barge-in-under-streaming — done separately;
the feature ships dark behind two flags until they pass)
**Plan:** [cartesia-migration-plan-2026-07-24.md](cartesia-migration-plan-2026-07-24.md) (§3.2 WS protocol, §5 Phase C, §9 checklist) ·
[phase-3-realtime-transport.md](phase-3-realtime-transport.md) (Task **F2**)
**Prior:** [cartesia-phase-b-handoff-2026-07-28.md](cartesia-phase-b-handoff-2026-07-28.md) (per-tenant creds, fallback, gender/language voice map)

---

## What shipped

**Phase C — streaming TTS over the Cartesia WebSocket + Web-Audio playback** (Task F2, "the latency win").
Target: `ttsTtfbMs` from the whole-clip REST ~313 ms (staging EN probe, 07-27) toward provider-streaming
levels (~40–150 ms + EU→US RTT — to be measured live). The sentence queue, filler machinery, barge-in, and
opener flow are untouched; only the transport and decode changed, exactly as F2 specified. **Dark by
default:** nothing changes for any tenant until `AI_TTS_STREAMING_ENABLED` (env, default on) *and*
`settings.features.streamingTts` (per tenant, default absent) are both set.

### Architecture (decisions vs the plan sketch)

- **Browser leg = chunked HTTP, not a browser WebSocket.** New `POST /ai/tts/stream` (same request contract
  as `/ai/tts`). Per-sentence fetch + AbortController maps 1:1 onto the existing slot queue and barge-in;
  cookie auth, rate-limit (40/min), and Caddy need nothing new. Server→client chunked streaming has no
  latency penalty vs WS for a unidirectional stream. (The plan allowed "gateway WS **or chunked binary**".)
- **Gateway↔Cartesia leg = one persistent WS per API key** (`services/ai/adapters/cartesia-ws.ts`),
  **hand-rolled on Bun's native WebSocket** instead of `@cartesia/cartesia-js` — the protocol is a handful
  of JSON frames; no Stainless/`ws` dependency in the hot path. One `context_id` per sentence, sent whole
  (`continue: false` → per-sentence prosody, same as REST, which passed the audition). Frames demux by
  context; lazy connect; idle close (60 s); a lost socket fails in-flight contexts and the next request
  reconnects. **Early abort sends `{context_id, cancel: true}`** so a barge-in frees the US-side
  concurrency slot instead of silently burning it.
- **Response format branches by Content-Type** (CORS-safelisted — no `exposedHeaders` change):
  `audio/pcm;rate=24000;encoding=pcm_s16le` when HD audio streams; `audio/mpeg` (whole clip) for every
  fallback — noHdVoice personas, pre-audio Cartesia failure (→ Standard engine, `fellBack`), non-streaming
  engine, flags off. The frontend stays engine-agnostic.
- **The facade resolves after the first audio chunk.** `synthesizeSpeechStream` pulls the first generator
  event before returning: every pre-audio error funnels through the existing Standard-engine fallback
  *before response headers commit*, and `ttsTtfbMs` keeps its exact "time to first audio available"
  semantics — **no `latency_stats` migration, LatencyTab unchanged**. A mid-stream error after bytes were
  sent destroys the socket (`reply.raw.destroy()`) — raw PCM has no end marker, so a clean end would be
  indistinguishable from success.
- **PCM caching:** `captureGeneratorForCache` accumulates chunks while re-yielding and caches **only on
  clean completion** (never on error / early return); key format tag `pcm:<rate>:<lang>` so REST-MP3 and
  WS-PCM audio for the same line never collide. Cache hit → whole buffer as the first chunk (TTFB ≈ 0).
  Note: PCM entries are ~3× MP3 size — the 50 MB LRU covers ~17 min of distinct lines.
- **Frontend: mixed-engine slot queue.** `useTtsQueue` slots became a `url | pcm` union. `url` slots
  (fillers, openers, `enqueueClip`, MP3 fallbacks) play on the shared `<audio>` element exactly as before —
  the filler machinery and its tests are untouched. `pcm` slots play through `features/train/pcmAudio.ts`:
  s16le→Float32 decode with a **1-byte carry** across network chunks, gapless `AudioBufferSourceNode`
  scheduling on the audio clock (underrun re-bases forward), one shared AudioContext per call, Safari
  `resume()` on every play. A slot turns ready — and the filler hands over — on the **first decoded chunk**
  (audio truly exists; slightly stronger than the MediaSource path's headers-arrived).
- **Failure policy (client):** a stream that dies with *zero* scheduled audio retries **once** via the
  stable `/ai/tts` route; after audible audio the slot finishes with what arrived — a half-heard sentence
  is never replayed. `reset()` (barge-in / End Call) aborts fetches, stops all scheduled sources, and the
  request close propagates to the Cartesia cancel frame.
- **Fallback latency parity:** in streaming mode, `audio/mpeg` replies pipe **progressively through
  MediaSource** (same as `/ai/tts`) on MSE browsers — noHdVoice personas (female ru/uk) and Standard-engine
  fallbacks pay zero latency regression vs Phase B. Blob is used only without MSE and on the double-failure
  retry.
- **OpenAI engine is regression-safe:** the OpenAI adapter has no `streamSpeech`, so the streaming route
  degrades to the identical whole-clip pipeline; deliberately no OpenAI PCM path — the July baseline showed
  `gpt-4o-mini-tts` does not stream incrementally on short inputs, so its ~1 s floor is generation, not
  transport.

## Files touched

| Area | File | Change |
|---|---|---|
| Contract | `gateway/src/services/ai/contracts.ts` | `AiSpeechStreamEvent`; optional `AiProviderAdapter.streamSpeech?` (no new `AiCapability` — facade feature-detects). |
| WS client | `gateway/src/services/ai/adapters/cartesia-ws.ts` | **New.** `CartesiaWsClient`: per-key persistent socket, context demux, TTFB timer, cancel frames, idle close, injectable socket factory + singleton. |
| Adapter | `gateway/src/services/ai/adapters/cartesia.adapter.ts` | Shared `baseRequestFields()` (REST body byte-identical); `streamSpeech()` → raw `pcm_s16le` frame with `context_id` / `continue:false`. |
| Cache | `gateway/src/services/ai/tts-cache.ts` | `captureGeneratorForCache()` — clean-done-only capture for generators. |
| Facade | `gateway/src/services/ai/ai-api.service.ts` | `SpeechStreamResult` union; `resolveSynthPlan()` extracted (voice/tone can't drift between transports); `synthesizeSpeechStream()` with noHdVoice / fallback / cache / first-chunk logic. |
| Route | `gateway/src/routes/ai/tts-stream.ts` (new) · `tts.ts` · `server.ts` | `POST /ai/tts/stream` (clientGone→cancel, `setNoDelay`, `X-Accel-Buffering: no`, track **after** stream — never taxes TTFB); `ttsRequestSchema` exported and shared; route registered. `/ai/tts` itself untouched. |
| Usage type | `gateway/src/types/index.ts` | `UsageEventMetadata` += `transport: 'ws' \| 'rest'`, `clientAborted`. |
| Config | `gateway/src/config.ts` | 5 new vars (below); kill switch uses the enum+transform bool pattern (`z.coerce.boolean()` turns `"false"` into `true`). |
| Frontend API | `frontend/src/api/gateway.ts` | `aiApi.ttsStream()` — raw `Response` off `/ai/tts/stream`. |
| PCM player | `frontend/src/features/train/pcmAudio.ts` | **New.** `Pcm16Decoder` (byte-carry) + `PcmPlayer`/`PcmSlot` Web-Audio scheduler (injectable ctx factory for jsdom). |
| Queue | `frontend/src/features/train/useTtsQueue.ts` | Slot union `url \| pcm`; `playPcmResponse`; `finishAsMediaSourceSlot`/`finishAsBlobSlot`; opts += `streaming`; AudioContext close on unmount. Public API unchanged. |
| Flag | `frontend/src/features/train/TrainPage.tsx` | `streamingTtsEnabled = features.streamingTts === true && AudioContext supported` → `useTtsQueue` opts. |
| Tests | `gateway/test/cartesia-ws-client.test.ts` (new, 9) · `cartesia-adapter.test.ts` (+2) · `tts-cache.test.ts` (+4) · `frontend .../pcmAudio.test.ts` (new, 9) · `useTtsQueue.streaming.test.ts` (new, 6) | Demux/cancel/reconnect/timeout; stream frame assembly; capture semantics; decoder carry + scheduler; queue ordering/handover/retry/reset. |
| Docs | `gateway/.env.example` · `CLAUDE.md` · plan §5/§9 · phase-3 Work log · testing-and-acceptance P3-F2 | Env block + TTS section + progress notes. |

## New / changed env vars (all optional — OpenAI-only deployments unaffected)

| Var | Default | Notes |
|---|---|---|
| `AI_TTS_STREAMING_ENABLED` | `true` | Server kill switch; `"false"` → route replies whole-clip MP3. Tenant opt-in is `settings.features.streamingTts`. |
| `AI_CARTESIA_WS_URL` | — | Default derived: `AI_CARTESIA_BASE_URL` https→wss + `/tts/websocket`. |
| `AI_CARTESIA_WS_TTFB_TIMEOUT_MS` | `5000` | No first audio frame in time → `AI_PROVIDER_TIMEOUT` → Standard-engine fallback (pre-headers). |
| `AI_CARTESIA_WS_IDLE_CLOSE_MS` | `60000` | Close the socket after this long with no active contexts; next request reconnects lazily. |
| `AI_CARTESIA_MAX_BUFFER_DELAY_MS` | — | Passed through when set; **inert** while contexts are sent whole (`continue:false`) — reserved for cross-sentence streaming. |

## Verification done (no live calls)

- Gateway: `bun test test/` — **87 pass** (incl. the new `cartesia-ws-client` suite: interleaved-context
  demux, 401→`AI_PROVIDER_AUTH_FAILED`, cancel-frame on early return **and** on TTFB timeout, socket-loss
  reject + lazy reconnect); `typecheck` / `lint` / `build` clean.
- Frontend: `vitest` — **48 pass** (decoder odd-byte reconstruction, gapless/underrun scheduling, onEnded
  gating, filler handover on first chunk, strict slot ordering across two PCM streams, zero-audio retry,
  mid-stream-loss no-replay, reset stops sources); `typecheck` / `lint` / `build` clean.
- All pre-Phase-C tests pass unmodified (REST body assembly guarded by the extraction refactor; filler
  suite untouched).
- `graphify update .` — graph refreshed.

## Live steps that gate enablement (done separately — the flags stay off until they pass)

1. **Deploy the branch to staging**; set `settings.features.streamingTts: true` on a test tenant
   (`AI_TTS_STREAMING_ENABLED` already defaults on; staging is already `AI_TTS_PROVIDER=cartesia`).
2. **TTFB probe** (train-eval `tts-probe.js` protocol, en/de/ru/uk): client `ttsTtfbMs` + first-audible
   vs the locked baselines (REST Cartesia 313/527; OpenAI 1246/1948). Target: provider-streaming levels
   (~40–150 ms + RTT). Report per `test-reports/README.md`; check `transport: 'ws'` in usage events.
3. **Cross-browser smoke:** Chrome + Safari (incl. iOS) — PCM playback, no gaps/clicks at chunk
   boundaries, opener → filler → reply handover with no timbre jump, `isPlaying`-gated barge-in arming.
4. **Barge-in under streaming:** interrupt mid-reply → audio stops instantly, gateway logs the Cartesia
   `cancel` frame, usage carries `clientAborted`; call continues normally.
5. **Fault injection vs real Cartesia:** bad key → Standard fallback (`fellBack`, `audio/mpeg`); kill the
   WS mid-utterance → client finishes or retries per policy, next sentence reconnects. Female ru/uk call →
   `noHdVoice` + progressive MP3 (no latency regression vs Phase B).
6. **Deploy-side check:** if the Caddy config ever gains a custom `encode` matcher, it must exclude
   `audio/*` (defaults are safe). Then tune `AI_CARTESIA_WS_TTFB_TIMEOUT_MS` / idle-close if measurements
   suggest it.

## Intentionally NOT in Phase C (deferred)

- **Cross-sentence input streaming** (one context per reply with `continue: true` + `max_buffer_delay_ms`
  tuning) — would need a browser→gateway push channel; per-sentence contexts already deliver the headline
  win. The config pass-through is wired if this is ever revisited.
- **Telephony 8 kHz μ-law profile (A3)** — its Phase-B blocker (`MediaSource(audio/mpeg)`) is now gone for
  streamed slots, but it stays out of scope; needs product sign-off first.
- **OpenAI PCM streaming** — deliberate (generation floor, not transport; see above).
- **Phase D** (browser-direct `access_token` streaming) — gate on the Phase C staging measurements: only
  worth it if the gateway hop proves a meaningful latency tax.
- **Phase E** (HD-channel admission control + idle lifecycle) — next phase; its B+ prerequisite is met and
  Phase C adds no new prerequisite for it.
