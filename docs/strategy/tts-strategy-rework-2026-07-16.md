# TTS Strategy — reworked 2026-07-16

**Status:** approved rework of the TTS workstream (A + related C/E/F tasks) of the
[Service Quality Strategy](service-quality-strategy.md).
**Evidence base:** [2026-07-16 live stress test](test-reports/2026-07-16-phase1.5-stress-test-report.md)
(74 TTS probes, 4 persona calls, 3-way concurrency, controlled TTFB series) — the first measured TTS
baseline this project has.
**Product goal (unchanged, restated):** TTS in prod that is **cheap, fast, realistic, and stable** —
a flagship feature, designed to be extractable as a standalone module for TTS-centric products.

---

## 1. What the measurements changed

| Old strategy belief | Measured reality (2026-07-16, live) |
|---|---|
| `gpt-4o-mini-tts` swap gets ttsTtfbMs toward ≤ 300 ms (P1 target) | TTFB floor ≈ 0.8–1.0 s, p50 ≈ 1.25 s client-side / **1.0 s server-side** (`usage_events`, n=81), p95 ≈ 1.6–1.95 s — provider generation time, independent of text length and of our request shape; only ~240 ms is network/browser. **≤ 300 ms is unreachable on request/response HTTP with this engine.** |
| Tone `instructions` may cost latency/tokens — "keep short" risk note | Latency-free within noise (p50 1566 vs 1520 ms). Realism upside is free. Keep and expand. |
| Sentence-level streaming playback means audio streams | Only long inputs (~300 ch) stream progressively (first chunk 1.2 s / full 3.0 s). Typical 1–2-sentence replies arrive as one burst: `ttfb == total`. The pipeline streams; the *engine* doesn't, on short inputs. |
| TTS is the fragile piece to stress | TTS: 73/73 probes OK under concurrency — slow but **stable**. The fragile piece is **chat**: ~8 % first-attempt 502 (`AI_PROVIDER_REQUEST_FAILED`, openai-compatible), fast-fail, no UI retry. |
| Realtime API stays off the prod path | Reversed 2026-07-11 (phase-3 decision note): Realtime Train is live behind `tenant.settings.features.realtimeTrain`. The HTTP pipeline is the default + universal fallback — **its TTS still carries the product** for compatible-provider tenants and every fallback case. |

Voice-to-voice today (HTTP path, measured): chat p50 2.6 s + TTS TTFB p50 1.25 s ≈ **3.8 s** heard
latency. Both segments are provider floors; no remaining gateway quick-win moves this number.

## 2. Re-baselined targets

| Metric | Old target | New target | Rationale |
|---|---|---|---|
| ttsTtfbMs p50 (HTTP path, REST engine) | ≤ 300 ms (P1) | **≤ 1.4 s p50 / ≤ 2.5 s p95 (SLO on current engine)** | 300 ms was aspiration, not physics. Hold the line where the engine actually sits; alert on regression. |
| *Perceived* silence before prospect audio | — (unmeasured) | **≤ 0.5 s to first sound** (filler counts as sound) | The user hears *something* fast even when generation takes 1.2 s. This is the metric that sells realism. |
| ttsTtfbMs p50 (streaming transport, Phase 3) | ~40–150 ms | unchanged — **this is where sub-second lives** | Confirmed by the long-input streaming behaviour: transport can stream; engine must too. |
| TTS error rate | 0 | 0 (hold; measured 0/73) | |
| TTS cost / 5-min call | — | **≤ $0.05** (≈3 min prospect audio × $0.015/min, minus cache hits) | Cache turns repeated openers/acks into $0. |

## 3. Reworked roadmap (TTS workstream)

### Now — perceived latency + stability on the HTTP path (1 week class)

1. **C1 Filler utterances — PROMOTED to the single highest-leverage TTS move.**
   Unchanged design (phase-2 file): pre-generated persona/language filler plays on turn-submit,
   killed by the first real TTS chunk. With a measured 1.2–1.6 s hard floor, filler is not a
   nice-to-have; it is the only way to hit "≤ 0.5 s to first sound" without a transport rebuild.
   Generate the filler bank with `gpt-4o-mini-tts` using the same per-persona `instructions` so
   timbre matches the real reply.
2. **A4 (new) — Gateway TTS response cache.**
   LRU keyed `hash(text + voice + instructions + model)` → MP3 bytes, TTL hours, size-capped
   (~50 MB). Measured evidence: identical sentences re-pay full generation every time; openers
   ("This is Morgan."), acknowledgements, and filler-adjacent short lines repeat across calls and
   tenants. Serve cache hits at ~0 ms TTFB and $0. Track `cacheHit` in `tts_generated` metadata.
   (Content is tenant-neutral — keyed purely on text+voice+instructions — but keep the key
   tenant-scoped if prompts ever leak tenant data into TTS text.)
3. **E2 (promoted, scoped) — turn retry on provider 5xx.**
   Measured ~8 % first-attempt 502 on chat, fast-fail (<900 ms). One automatic retry inside the
   gateway turn (idempotent — the turn hasn't streamed yet at failure point) converts ~8 % dead
   turns into ~0.6 %. This is a stability item for the *call experience* the TTS belongs to; a
   dead chat turn makes TTS latency irrelevant.
4. **A0 close-out.** Engine swap + instructions are live and now measured. Remaining acceptance
   item (naturalness A/B warm-vs-brutal by a human ear) folds into the audition (below). Mark the
   latency sub-criterion superseded by the re-baselined SLO.

### Next — decide the engine with ears and numbers (TTS-audition, updated scope)

5. **TTS-audition (Phase 1.5 task, scope updated).** Candidates now:
   `gpt-4o-mini-tts` (incumbent) · **Cartesia Sonic** (streaming-first) · **OpenAI Realtime voices**
   (already in prod behind the flag — rate its perceived quality as the ceiling reference) · Azure
   (only if procurement asks). Rate naturalness + "real phone prospect" per language (en/de/ru/uk —
   note: UI today offers en/de/ru/uk, not the pl the old doc assumed), per difficulty tone.
   Deliverable unchanged: chosen primary engine + persona→voice map + default audio profile,
   now **plus** measured streaming TTFB per candidate (Cartesia WS vs OpenAI REST) so Phase 3 builds
   against data, not brochure numbers.

### Then — the structural fix (Phase 3, unchanged in spirit, sharpened by data)

6. **A1 `TtsProvider`/Cartesia behind the existing `synthesizeSpeech` contract + F2 streaming TTS
   over WS.** The stress test proved transport streaming works end-to-end when chunks exist —
   the missing piece is an engine that emits audio incrementally on short inputs. This is the only
   road to real sub-500 ms TTFB on the HTTP pipeline. Keep: explicit provider selection, normalized
   errors, no silent cross-provider fallback (per-tenant data rule).
7. **A2 persona→voice map / A3 language wiring + telephony profile** — unchanged, gated on the
   audition decision.
8. **Realtime path (F4, shipped).** Keep as the premium flagged path. TTS strategy treats it as:
   (a) quality ceiling reference in the audition; (b) *not* an excuse to starve the HTTP path —
   compatible-provider tenants and every Realtime failure land on HTTP TTS.

### Module extraction (the "visiting card" goal)

The extractable module already has its seam: `services/ai/contracts.ts` (`synthesizeSpeech` +
`AiSpeechOptions`) + adapters + the tone-instruction builder (`ttsInstructions()` in
`ai-api.service.ts`) + `useTtsQueue` sentence-slot playback on the frontend. A4 (cache) and A1
(second provider) should be built **inside this seam** — after them the module is: contract,
2 providers, cache, tone mapping, streaming playback. Extract when a second consumer exists, not
before. Do not fold Train-specific state (warmth, difficulty semantics) into the module; pass
`instructions` as an opaque string.

## 4. Explicit decisions (kill / keep / change)

- **KILL** the ≤ 300 ms P1 TTFB target (physically wrong for the engine). Replaced by the SLO +
  perceived-latency target in §2.
- **KEEP** `gpt-4o-mini-tts` as the interim engine — stable, tone-capable, instructions free;
  no engine change before the audition.
- **KEEP** sentence-split + `MediaSource` playback and the `instructions` plumbing — all confirmed
  working under load.
- **CHANGE** the audition candidate set (add Realtime-as-ceiling; drop `pl`, add `ru`).
- **CHANGE** perceived latency ownership: filler (C1) + cache (A4) are now the *primary* latency
  program on the HTTP path; engine/transport (Phase 3) is the *structural* one.
- **NEW** A4 gateway TTS cache (this doc, §3.2).
- **NOTE (out of TTS scope, do not lose):** warmth is punish-only (0/31 positive deltas) — file as
  **B7** in the brain workstream; chat 502 retry is E2. The 06-01 collapse modes did **not**
  reproduce on `gpt-5.6-luna` (0 breaks in 4 calls incl. elite track) — the B1b "model A/B"
  candidate list is stale and should be re-anchored on current defaults before any further model
  work.

## 5. Measurement rules going forward

- Every TTS change (engine, cache, filler) reruns the **same probe protocol**
  (train-eval skill, `tts-probe.js`, first-2-sentences per reply + 5×4 controlled series) and
  appends a report per `test-reports/README.md`. Compare against **this run's locked baseline**
  (client-side p50 1246 ms / p95 1948 ms, n=74).
- Server-side confirmation: `select * from latency_stats(7);` (superadmin) — pair every client-side
  claim with the server percentiles when available. Done for this baseline: server-side `ttsTtfbMs`
  p50 1006 ms / p95 1628 ms (n=81, 2026-07-16) vs client-side 1246/1948 — overhead split confirmed.
- Perceived latency (filler on): measure turn-submit → first audible sound in the UI smoke test;
  target ≤ 0.5 s.
