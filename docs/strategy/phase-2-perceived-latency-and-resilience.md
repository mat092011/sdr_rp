# Phase 2 — Perceived latency + resilience

> Part of [Service Quality Strategy](service-quality-strategy.md). Testing & sign-off: [testing-and-acceptance.md](testing-and-acceptance.md).

**Status:** ☐ Not started · ☑ In progress (code + A4 shipped 2026-07-18; human A/B + D2 tuning + prod metrics outstanding) · ☐ Done
**Owner:** _TBD_ · **Target window:** ~1 week · **Depends on:** Phase 1 (mic constraints help barge-in).
**Expected outcome:** the call *feels* about twice as fast for near-zero real optimization; a slow/hung
provider no longer hangs the turn.

---

## Goal

Two cheap, high-impact things that don't need the WebSocket rebuild: mask the LLM-think gap with filler
audio, and make the AI calls fail gracefully (timeouts + provider fallback + alerts).

## Scope

- **In:** filler utterances; explicit AEC-based barge-in hardening (the parts that don't need streaming STT);
  resilience layer (timeouts, retries, fallback chain, p95 alerts).
- **Out:** server-side streaming STT and the STT-partials barge-in decision (needs Phase 3 transport).

---

## Tasks

> **2026-07-16 — C1 promoted to the highest-leverage TTS latency move, and E2's retry scoped by live
> data.** Measured TTS TTFB floor is ~1.2–1.6 s (provider generation, unfixable on the current
> engine/transport) and ~8 % of chat first-attempts 502 fast-fail with no UI retry. C1 is the only
> route to "≤ 0.5 s to first sound" before Phase 3; E2's single in-gateway retry converts ~8 % dead
> turns to ~0.6 %. A companion gateway TTS cache is specced as **A4** in
> [tts-strategy-rework-2026-07-16.md](tts-strategy-rework-2026-07-16.md) §3.
> Evidence: [07-16 report](test-reports/2026-07-16-phase1.5-stress-test-report.md).

### Task C1 — Filler utterances (perceived-latency masking)  ☐
- **Files:** `frontend/src/features/train/useTtsQueue.ts`, `frontend/src/features/train/useStreamingTurn.ts` (`runStream`/`consumeChatStream`); a small set of pre-generated audio assets per persona/language.
- **Idea:** the instant a rep turn is submitted (before the first LLM token), play a short pre-canned non-committal sound — "Mm-hm…", a breath, "So…" — chosen by persona/language. Stop/replace it the moment the first real TTS chunk is ready.
- **Why it fits cleanly:** `useTtsQueue` already plays **ordered slots** and `reset()` already tears everything down. A filler is effectively "slot 0" played immediately; the first real sentence is the next slot. The abort/reset machinery is reused, not rebuilt.
- **Implementation notes:**
  - Pre-generate a small bank (a few fillers × persona-tone × language) with the chosen TTS engine; ship as static assets so playback is instant (no network).
  - Trigger on turn-submit; cancel as soon as the first real sentence enqueues (or after a max duration, e.g. 1.2 s, so it never overruns the real reply).
  - Never let a filler block or delay the real audio; it only fills otherwise-silent time.
  - Keep it semantically empty so it can't contradict the prospect's actual reply.
- **Risks:** double-talk if the filler overruns the real reply (cap its duration + cancel on first real chunk); fillers must match persona tone or they break the illusion (warm filler on a brutal persona is worse than silence).
- **Acceptance:** perceived gap between rep finishing and prospect responding drops noticeably; no double-talk; filler never delays real audio.
- **Tests:** manual live-call perception check (with/without filler, A/B by a couple of reps); verify cancel-on-first-chunk; cross-browser playback.

### Task D2 — Barge-in hardening (AEC now; STT-partials later)  ☐
- **Files:** `frontend/src/features/train/useBargeIn.ts` (RMS gate, threshold 0.06 / 6 frames), `useStreamingTurn.ts` (`abortCurrentTurn` already exists).
- **Now (this phase):** rely on the Phase-1 AEC constraints so playback no longer self-triggers the RMS gate; tune the RMS threshold from real false-trigger data (add a barge-in activation counter to `usage_events` metadata).
- **Later (Phase 3):** make the *interrupt-vs-noise* decision on **STT partials** instead of RMS alone — needs the streaming STT from Phase 3. The abort path is already wired.
- **Risks:** thresholds are device/mic dependent — tune with data, not anecdotes.
- **Acceptance:** self-triggered barge-ins during playback approach zero with AEC on; threshold backed by activation data.
- **Tests:** manual call on speakers (provoke echo); barge-in activation count per call from metadata; false-trigger log review.

### Task E2 — Resilience layer  ☐
- **Files:** `gateway/src/services/ai.service.ts` (all of `chatComplete`, `chatCompleteStream`, `transcribe`, `textToSpeech`, `researchWithWebSearch`); alerting off the Phase-0 metrics.
- **Current state:** no explicit timeouts, no cross-provider fallback. The OpenAI SDK retries 5xx/network 2× by default; Anthropic/Gemini paths and timeouts are unaddressed. A hung provider hangs the turn.
- **Target state:**
  - **Timeouts:** a TTFB budget (~5 s) and an overall budget per AI call; abort and surface a typed error past it.
  - **Retries:** ensure 1 retry on network/5xx across *all* providers (OpenAI already does 2× — don't double-stack; add equivalent to Anthropic/Gemini).
  - **Provider fallback chain:** primary → secondary for non-streaming paths (e.g. tenant primary provider down → platform fallback where a key exists); for streaming, define a clean degrade (fail the turn fast with a retryable error rather than hang).
  - **Alerts:** wire p95 thresholds off `latency_stats` (warning > 2 s, danger > 5 s — already the Latency-tab thresholds) into whatever notification path exists; add a turn-hang counter.
- **Implementation notes:** keep the error envelope consistent (`{ error: { code, message, retryAfter } }`); don't break the streaming contract (`track()` must still run; `clientGone` handling preserved).
- **Risks:** fallback can mask a real outage — log every fallback so it's visible; timeouts too tight cause spurious failures — set generously and tune from metrics.
- **Acceptance:** a forced provider stall fails the turn within the budget (no infinite hang) and, on non-streaming paths, falls back; turn-hang rate measurable and < 0.5 %.
- **Tests:** integration/fault-injection (mock a stalled/500 provider) → assert timeout + fallback; chaos check on a live call (kill the primary mid-call); metric review (turn-hang counter, fallback log).

---

## Recommended testing for this phase (summary)

| Test type | Applies to | Notes |
|---|---|---|
| Manual perception A/B (live call) | C1 | with/without filler, a couple of reps |
| Cross-browser audio smoke | C1, D2 | Chrome + Safari; speakers not headphones for echo |
| Fault-injection / chaos | E2 | stalled + 5xx provider; kill primary mid-call |
| Integration (gateway) | E2 | timeout fires, fallback engages, envelope intact |
| Data validation | D2, E2 | barge-in activation count; turn-hang counter; fallback log |

## Success criteria (phase DoD)

- [x] Filler utterances live; perceived gap noticeably shorter; no double-talk; filler never delays real audio. *(Instrumented: turn-submit → first sound ≈ 17 ms vs ~3.8 s baseline; filler cancelled 2 ms after real audio ready; single `<audio>` element. Rep perception A/B still pending — [P2-C1a](testing-and-acceptance.md).)*
- [ ] AEC barge-in: self-triggers during playback ≈ 0; RMS threshold tuned from activation data. *(Instrumentation shipped 07-18: `bargeInCount` in completion `usage_events` metadata. Tuning needs a human with speakers.)*
- [x] Resilience: timeouts + retry + typed errors in place; forced stall no longer hangs the turn. *(As re-scoped by the [07-16 rework](tts-strategy-rework-2026-07-16.md): one in-gateway retry on pre-first-token 5xx; TTFB 5 s + total 30 s budgets; cross-provider fallback and p95 alerting deliberately descoped — provider-isolation rule, no notification path.)*
- [ ] Turn-hang rate measurable and < 0.5 %. *(Measurable now — `retryCount`/`turnFailed` on every `call_turn`; the rate itself needs prod traffic post-deploy. Note: the 07-19 ~27 % failure window was the legacy-key 401 incident, fixed same day — measure the steady-state rate on post-fix traffic only.)*
- [x] `lint` / `typecheck` / `build` green; `graphify update .` run.

## Work log

| Date | Who | Task | Result / measurement |
|---|---|---|---|
| 2026-07-17 | agent | C1 assets | 192-file filler bank (4 langs × {5 personalities × 3 difficulties + neutral} × 3 variants, 4.6 MB) generated via **live gateway `/ai/tts`** (exact `ttsInstructions()` path, tenant key) by `gateway/scripts/generate-fillers.ts`; committed under `frontend/public/fillers/` |
| 2026-07-18 | agent | A4 | In-process LRU TTS cache in `synthesizeSpeech` seam (`services/ai/tts-cache.ts`): sha256(text\|voice\|instructions\|model), 50 MB / 6 h (`AI_TTS_CACHE_*`), store-on-clean-end tee; `cacheHit` in `tts_generated`. Live-local: miss 821 ms → hit 7–12 ms, byte-identical |
| 2026-07-18 | agent | E2 | Retry-once on pre-first-token 5xx + TTFB/total budgets in `routes/ai/chat-resilience.ts` (Train chat only; per-request SDK `maxRetries:0`+`timeout` so nothing double-stacks); typed envelopes with `retryAfter` (502/504 + SSE error payload); `retryCount`/`turnFailed` tracked incl. failure paths. Fault-injection 10/10 |
| 2026-07-18 | agent | C1 frontend | Filler = slot 0 in `useTtsQueue` (`seedFiller` + cancel-on-real-slot-ready + 1.2 s cap), seeded in `runStream` for rep turns only (opener excluded); `useFillerAudio` preloads 3 variants per call with rotation; instrumented UI turn: first sound ≈ 17 ms after submit |
| 2026-07-18 | agent | D2 | `bargeInCount` counter (TrainPage) → `completeSession` → completion `call_turn` metadata. Threshold tuning left manual |
| 2026-07-18 | agent | Verification | [2026-07-18 phase2 resilience report](test-reports/2026-07-18-phase2-resilience-report.md); unit: 22 new gateway tests + 9 new frontend tests; gates green; `graphify update .` run |
| 2026-07-19 | agent (train-eval) | Prod stress test | [07-19 report](test-reports/2026-07-19-phase2-stress-test-report.md): chat p50 1.77 s (was 2.6 s), TTS TTFB p50 0.95 s with 6/20 A4 cache hits **confirmed live in prod**, filler bank 13/13 servable, 0 rubric breaks incl. elite track. Run dominated by ~27 % chat 502s — root-caused same day (below) |
| 2026-07-19 | agent + Artem | E2 root cause + ops | The "502s" were upstream `401 insufficient permissions` from a legacy **user-owned** OpenAI key, masked as generic 502; E2 retry correctly never fired (it only retries ≥ 500). Fixed by swapping both platform credential slots to a **service-account** key; post-swap probe 8/8 chat 200 + TTS 200 |
| 2026-07-19 | agent | E2 hardening | Upstream 401/403 now classified as `AI_PROVIDER_AUTH_FAILED` (502, **no** `retryAfter`, never retried) in both adapters, so a bad key is distinguishable from a provider outage without SSH access (merged PR #34). Tenant Keys modal gained a Clear action (delete stored key + cache bust, PR #33) |
| 2026-07-19 | agent + Artem | C1 robustness | Unknown `/fillers/*` paths returned SPA `index.html` (200) instead of 404 — Caddy `try_files` fallback. Scoped `handle @fillers { file_server }` block added on the server + README (PR #32); verified 200/404/200 via curl |

## Open questions / backlog

- STT-partials barge-in decision is **Phase 3** (needs streaming STT). This phase only does AEC + threshold tuning.
- Filler asset set size vs. variety — start small (a few per persona/language); expand if it feels repetitive.
