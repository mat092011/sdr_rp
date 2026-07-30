# Service Quality Strategy — Train (Call Simulator) & AI Core

**Date:** 2026-06-13 · **Status:** strategy approved for work, not started
**Scope:** TTS quality, prospect realism, latency, audio quality, prompt quality, cost, resilience.

This is the **overview / rationale**. Per-phase implementation detail lives in the phase files below;
testing & sign-off lives in the QA file. Implementation plans are built *from* the phase files.

### Implementation files (this folder)

| File | What it holds |
|---|---|
| [AGENTS.md](AGENTS.md) | **Read first if you're an agent** — workflow, guardrails, Definition of Done, numbering for working this strategy |
| [phase-0-measurability.md](phase-0-measurability.md) | Latency metrics — **already shipped**; how to read it + lock baselines |
| [phase-1-quick-wins.md](phase-1-quick-wins.md) | STT/TTS model swaps, gateway caches, cache fix, model config, telemetry, mic constraints |
| [phase-1.5-realism-and-harness.md](phase-1.5-realism-and-harness.md) | Eval harness, model A/B, prompt-realism pack, TTS audition |
| [phase-2-perceived-latency-and-resilience.md](phase-2-perceived-latency-and-resilience.md) | Filler utterances, AEC barge-in, resilience layer |
| [phase-3-realtime-transport.md](phase-3-realtime-transport.md) | Cartesia + provider abstraction, WebSocket streaming STT/TTS, true barge-in |
| [tts-strategy-rework-2026-07-16.md](tts-strategy-rework-2026-07-16.md) · [cartesia-migration-plan-2026-07-24.md](cartesia-migration-plan-2026-07-24.md) | TTS workstream reworks — re-baselined targets, and the **Cartesia migration** research + staged plan (builds out Phase-3 A1; answers "migrate TTS?" yes/staged, "migrate STT?" no) |
| [testing-and-acceptance.md](testing-and-acceptance.md) | **Colleague-facing QA doc** — test suites, metric tracking, sign-off tables to fill in |
| [test-reports/](test-reports/README.md) | One file per test run / evaluation / benchmark (e.g. stress-test, model-A/B, audition) |

### External companion docs

- [../tts-research-and-plan.md](../tts-research-and-plan.md) — TTS deep-dive (still valid; Phase 1/3 build on it)
- [../phase0-latency-metrics-plan.md](../phase0-latency-metrics-plan.md) — original Phase-0 plan (**shipped**)
- [../../AUDIT_REPORT.md](../../AUDIT_REPORT.md) — security/perf audit (referenced as S*/P*/PR*)
- [../../live_behavior_stress_test_report.md](../../live_behavior_stress_test_report.md) — 90-call behavior test (2026-06-01)

> **Phase 0 (latency metrics) is already merged** (commit `8294e9c`). The action is to read it and lock
> baselines, not build it. See [phase-0-measurability.md](phase-0-measurability.md).

---

## TL;DR — the moves that matter

| # | Move | Impact | Cost | Phase |
|---|------|--------|------|-------|
| 1 | TTS `tts-1` → `gpt-4o-mini-tts` (tone `instructions`), then Cartesia behind an abstraction | Voice realism — the weakest link | ~$0.015/min | 1 → 3 |
| 2 | **Filler utterances** — pre-canned "Mm-hm…" the instant a turn submits, killed when real TTS arrives | Perceived latency ≈ halved | trivial | 2 |
| 3 | Un-hardcode chat model; fix **deprecated `gemini-1.5-flash`**; A/B `gpt-5-mini` / `claude-haiku-4-5` | Prospect realism — partly a *model-capacity* problem | +$0.01–0.06/call | 1 + 1.5 |
| 4 | Prompt-cache fix: move per-turn `[CURRENT_WARMTH]` out of the system prompt | TTFT ↓ + ~40% input-cost ↓ on long calls | free | 1 |
| 5 | Gateway hot-path caching (P1–P3) | −3…5 DB roundtrips per turn | free | 1 |
| 6 | STT fallback `whisper-1` → `gpt-4o-mini-transcribe` | Better WER, 2× cheaper | cheaper | 1 |
| 7 | "Write like speech" rules + hidden persona backstory + anti-drift pressure | Realism that survives the whole call | free | 1.5 |
| 8 | **Resilience** — timeouts, primary→secondary provider fallback, p95 alerts | A hung provider currently hangs the turn | free | 2 |
| 9 | **Eval harness** as the regression gate for every prompt/model change | Quality becomes a number | ~90 calls/run | 1.5 |
| 10 | WebSocket streaming transport for STT + TTS (keeps the component pipeline) | Voice-to-voice → ~0.8–1.2 s | provider $$ | 3 |

---

## 1. Where we are today

### Voice turn pipeline (one rep turn)

```
Mic (MediaRecorder, webm/opus)
  → Web Speech API (primary STT, client-side, ~0ms)          ← already a smart latency win
  → /ai/transcribe → whisper-1 (fallback only)               sttMs
  → /ai/chat/stream → gpt-4o-mini, temp 0.8, max 300 tok     llmTtfbMs / llmTotalMs
  → sentence split → /ai/tts per sentence → tts-1 "nova"     ttsTtfbMs
  → MediaSource streaming playback + RMS barge-in
```

Voice-to-voice today: ~2.5–4.5 s (estimate; lock real p50/p95 from the Latency tab).

### Models in use (all hardcoded in `gateway/src/services/ai.service.ts`)

| Function | Model | Note |
|---|---|---|
| Train chat / coach / generate | `gpt-4o-mini`, `claude-sonnet-4-6`, **`gemini-1.5-flash` (deprecated)** | provider per-tenant, model fixed in code (4 sites) |
| Research | `gpt-4o` (Responses API + web_search) | pinned, OK |
| STT | `whisper-1` | fallback path only (Web Speech primary) |
| TTS | `tts-1`, voice `nova` | oldest piece of the stack |

### What's already good

- Sentence-level TTS streaming, `MediaSource` playback, barge-in — the *pipeline* is sound; engines are the bottleneck.
- Web-Speech-first STT (~0 ms on the happy path) with Whisper fallback + hallucination guards (CJK filter, min-bytes).
- Prompt system: 5×3 behavior matrix + runtime core in DB with tenant overrides and an admin editor.
- **Latency instrumentation (Phase 0) shipped end-to-end.**

### Known weaknesses (evidence-based)

1. **TTS is robotic and persona-blind** — every prospect sounds like the same voiceover.
2. **The prospect breaks under *good* selling** — stress test on `gpt-4o-mini`: cooperative/host collapse in `closing`/`negotiation` and all `warm` modes; coaching-bait jailbreaks succeeded. The 06-10 prompt update targets this **but has not been re-measured**.
3. **WARMTH_DELTA flat in 74/90 scenarios** — the feedback signal barely works on the current model; parse misses are silent (audit PR2).
4. **Per-turn overhead** — 2 auth DB queries + prompt query + key query + AES decrypt + fresh SDK client, ×3 requests/turn (audit P1–P3).
5. **Prompt cache busted every turn** — `[CURRENT_WARMTH]` appended to the system prompt (`chat.ts`).
6. **Unbounded history** — input tokens grow linearly with call length (audit PR4).
7. **Mic capture has no explicit constraints** — two `getUserMedia` calls (`useAudioRecorder.ts`, `useBargeIn.ts:54`); the barge-in one runs *during* playback.
8. **Barge-in is RMS-only** (`useBargeIn.ts:84`) — no speech-vs-noise confirmation.
9. **No resilience in `ai.service.ts`** — no explicit timeouts, no cross-provider fallback.
10. **Persona is thin** — name/title/company only; the model invents contradictory backstory between turns.
11. **`coach_system` is one sentence**; personality overlays are one-liners overridden by the 4.5K matrix.

---

## 2. Workstreams (rationale)

The detailed task breakdown for each item is in the phase files. Summary of *why* each workstream exists:

- **A — Voice realism (TTS):** the weakest link in the illusion. Day-0 engine swap → Cartesia + persona→voice map → telephony profile. Detail in [Phase 1](phase-1-quick-wins.md) (A0) and [Phase 3](phase-3-realtime-transport.md) (A1–A3). See [../tts-research-and-plan.md](../tts-research-and-plan.md).
- **B — Prospect realism (the brain):** the stress-test failures are partly model capacity, partly prompt mechanics. Model A/B + warmth telemetry + cache fix + history window + prompt-content fixes. Detail in [Phase 1](phase-1-quick-wins.md) (B1a/B2a/B3) and [Phase 1.5](phase-1.5-realism-and-harness.md) (B1b/B5/B6).
- **C — Latency:** read the dashboard, then caches, cache fix, STT/TTS swaps, filler. Detail across [Phase 1](phase-1-quick-wins.md) and [Phase 2](phase-2-perceived-latency-and-resilience.md).
- **D — Audio quality:** explicit mic constraints in both sites, smarter barge-in, telephony profile. Detail in [Phase 1](phase-1-quick-wins.md) (D1) and [Phase 2/3](phase-2-perceived-latency-and-resilience.md).
- **E — Prompt governance & resilience:** harness-gated changes, dump-on-change, single JSON helper, resilience layer. Detail in [Phase 1.5](phase-1.5-realism-and-harness.md) and [Phase 2](phase-2-perceived-latency-and-resilience.md).
- **F — Real-time transport:** the quarterly bet — WebSocket streaming STT/TTS that keeps the component pipeline (warmth mechanics, matrix, per-tenant providers). Detail in [Phase 3](phase-3-realtime-transport.md).

---

## 3. Roadmap (sequenced) → phase files

| Phase | Theme | Effort | File |
|---|---|---|---|
| **0** | Measurability — **DONE** (read & baseline) | — | [phase-0-measurability.md](phase-0-measurability.md) |
| **1** | Quick wins in the current architecture | ~1 wk | [phase-1-quick-wins.md](phase-1-quick-wins.md) |
| **1.5** | Realism pack + eval harness (parallel, no infra) | ~1–2 wk | [phase-1.5-realism-and-harness.md](phase-1.5-realism-and-harness.md) |
| **2** | Perceived-latency + resilience | ~1 wk | [phase-2-perceived-latency-and-resilience.md](phase-2-perceived-latency-and-resilience.md) |
| **3** | Real-time transport (the quarterly bet) | ~3–5 wk | [phase-3-realtime-transport.md](phase-3-realtime-transport.md) |
| Backlog | telephony profile · model-per-plan · warmth fallback judge · Realtime-API comparison spike | — | (tracked at the bottom of each phase file) |

**Critical-path note:** the stress test's core finding is the *brain* breaking under good selling, not just
voice/latency. The model A/B (Phase 1.5, B1b) — decided by the eval harness (B5) — stays a first-class item;
the prompt pack helps but doesn't replace the capacity question. The Realtime speech-to-speech API is
**deliberately deferred**: it would cost the warmth mechanics + per-tenant providers that *are* the product.

> **Update 2026-07-19:** both halves of that critical path are resolved. B5 — the `train-eval` skill
> is adopted as the official harness (in-repo port dropped). B1b — closed as superseded: the collapse
> modes don't reproduce on `gpt-5.6-luna` and warmth-flat was a gateway parser bug, so the capacity
> question is answered. The Realtime deferral was already reversed 2026-07-11 (feature-flagged path;
> see [phase-3](phase-3-realtime-transport.md)). Remaining first-class brain work: the B6 prompt pack
> + TTS audition.

---

## 4. Success metrics (master)

The single source of truth for targets + recorded results is [testing-and-acceptance.md](testing-and-acceptance.md).
Headline targets:

> **2026-07-16 — TTS targets re-baselined.** The first measured TTS baseline (74 probes, live) showed
> the ≤ 300 ms ttsTtfbMs target is not achievable on `gpt-4o-mini-tts` over request/response HTTP
> (provider generation floor ≈ 1 s). See [tts-strategy-rework-2026-07-16.md](tts-strategy-rework-2026-07-16.md)
> for the reworked TTS workstream and
> [the report](test-reports/2026-07-16-phase1.5-stress-test-report.md) for evidence.

> **2026-07-19 — two long-standing defects root-caused and fixed** (see the
> [07-19 report §Resolution](test-reports/2026-07-19-phase2-stress-test-report.md)):
> **(1) warmth-flat** was a gateway parser bug — the regex dropped the `+N` rewards the model was
> emitting (fixed `8ffdaca`, verified live). The 74/90 baseline number predates the fix; the ≤ 20/90
> target needs a fresh harness run. **(2)** the chat "502" noise (~8→27 %) was a legacy user-owned
> OpenAI key intermittently returning 401, masked as generic 502 — replaced with a service-account
> key; upstream 401/403 is now typed `AI_PROVIDER_AUTH_FAILED` so key problems are distinguishable
> from provider outages.

| Metric | Source | Today | Target |
|---|---|---|---|
| Server-side voice-to-voice p50 | Latency tab | ~3.8 s measured client-side 07-16 | ≤ 0.5 s to first sound (filler) · ~0.9 s (P3 streaming) |
| llmTtfbMs p95 | Latency tab | unknown | ≤ 1 s |
| ttsTtfbMs p50 | Latency tab | **1246 ms client-side (07-16, n=74, gpt-4o-mini-tts)** | SLO ≤ 1.4 s p50 / ≤ 2.5 s p95 (current engine); ~40–150 ms (P3 streaming) |
| Cooperative/host breaks per 90-call run | eval harness | 8 + 4 fake-call (06-01) | ≤ 2 total, none in brutal |
| Warmth-flat scenarios per run | eval harness | 74/90 | ≤ 20/90 |
| WARMTH parse-miss rate | usage_events | unmeasured | < 1% |
| Voice realism (blind rep rating 1–5) | audition spike | ~2 | ≥ 4 |
| Turn hang rate | resilience metrics | unmeasured | < 0.5% |
| AI cost per 5-min call | usage_events | ~$0.02 | ≤ $0.15 |

---

## 5. Pricing references (verified 2026-06-12)

- OpenAI chat: gpt-4o-mini $0.15/$0.60, gpt-4.1-mini $0.40/$1.60, gpt-5-mini $0.25/$2.00 per 1M — [openai.com/api/pricing](https://openai.com/api/pricing/), [costgoat.com](https://costgoat.com/pricing/openai-api)
- OpenAI STT: whisper-1 & gpt-4o-transcribe $0.006/min; gpt-4o-mini-transcribe $0.003/min — [costgoat.com/pricing/openai-transcription](https://costgoat.com/pricing/openai-transcription)
- Anthropic: claude-haiku-4-5 $1/$5, claude-sonnet-4-6 $3/$15 per 1M — platform.claude.com pricing docs
- TTS provider pricing & sources: [../tts-research-and-plan.md §10](../tts-research-and-plan.md) (2026-06-08)
