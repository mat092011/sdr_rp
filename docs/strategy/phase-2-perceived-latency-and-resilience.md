# Phase 2 — Perceived latency + resilience

> Part of [Service Quality Strategy](service-quality-strategy.md). Testing & sign-off: [testing-and-acceptance.md](testing-and-acceptance.md).

**Status:** ☐ Not started · ☑ In progress (E2 code complete; D2 counter shipped, tuning pending; C1 filler not started) · ☐ Done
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

- [ ] Filler utterances live; perceived gap noticeably shorter; no double-talk; filler never delays real audio.
- [ ] AEC barge-in: self-triggers during playback ≈ 0; RMS threshold tuned from activation data.
- [ ] Resilience: timeouts + cross-provider fallback + p95 alerts in place; forced stall no longer hangs the turn.
- [ ] Turn-hang rate measurable and < 0.5 %.
- [ ] `lint` / `typecheck` / `build` green; `graphify update .` run.

## Work log

| Date | Who | Task | Result / measurement |
|---|---|---|---|
| 2026-07-08 | Claude | D2 (counter part) | `bargeInCount` now flows session → report → `/ai/coach` → `call_completed` metadata (`useCallSession.ts`, `TrainPage.tsx`, `ReportPage.tsx`, `gateway.ts`, `coach.ts`, `types/index.ts`). Threshold tuning itself stays open — needs real activation data. |
| 2026-07-08 | Claude | E2 | Implemented in `ai.service.ts`: hard budgets (60 s total per AI call, 10 s stream-TTFB, 120 s research) via AbortSignal passed to all three SDKs; typed `AiTimeoutError` (`AI_TIMEOUT`, 504) through the existing error envelope; Gemini single retry for parity with OpenAI/Anthropic built-in retries; cross-provider fallback on retryable failures for non-streaming `chatComplete` (streaming fails fast per spec); every fallback logged (`ai_provider_fallback`); turn-hang counter = `ai_timeout` log event. Fault-injection (dead OpenAI endpoint): retryable classification + fallback attempt + logging verified; found & fixed `.name`-based detection bug (OpenAI connection errors need `instanceof`). Timeout-path live test + p95 alert wiring still open. |

## Open questions / backlog

- STT-partials barge-in decision is **Phase 3** (needs streaming STT). This phase only does AEC + threshold tuning.
- Filler asset set size vs. variety — start small (a few per persona/language); expand if it feels repetitive.
