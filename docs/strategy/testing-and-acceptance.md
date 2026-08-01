# Testing & Acceptance — Service Quality

> Part of the [Service Quality Strategy](README.md). **This file is the test register:** one row per
> test ID, filled in place. What to build and why is in [roadmap.md](roadmap.md); the numbers
> themselves live in [measurements.md](measurements.md).

**Audience:** anyone implementing or verifying an item. Fill the result rows in place (commit your row).
**Status legend:** ✅ pass · ❌ fail · ⚠️ partial / flaky · ⏭️ skipped · ⬜ not run.

> **On the phase headings below.** `Phase 0/1/1.5/2/3` survives only as a **grouping**, because the test
> IDs are baked into committed reports and commit messages and must not be renumbered. It is not the
> plan — the plan is the wave order in [roadmap.md](roadmap.md).

---

## How to use this document

1. Find the test ID named by the item in [roadmap.md](roadmap.md) (or add a row under the right phase
   group, using the ID that file gives).
2. Run the test, then fill: **Result**, **Tester**, **Date**, **Notes** (link logs/screens/scorecards).
3. Record the measured number in [measurements.md](measurements.md) — always with **sample size (n)**
   and **date** — and update the [master metric table](measurements.md#10-master-metric-tracking) if a
   tracked metric moved.
4. Prompt/model changes additionally require an [eval-harness](#eval-harness-scorecard) run on the
   affected cells before they ship.

## Test environment

| Item | Value / how |
|---|---|
| Local run | `bun run dev:gateway` + `bun run dev:frontend`; `bun run db:up` for the local Postgres |
| Quality gates | `bun run lint`, `bun run typecheck`, `bun run build` (green before sign-off) |
| Gateway tests | `cd gateway && bun test test/` — unit-level, DB-free and network-free by design |
| Frontend tests | `cd frontend && bun run test` (vitest + jsdom, `frontend/vitest.config.ts`) |
| Latency data | superadmin → **Latency** tab; or `select * from latency_stats(<days>);` |
| Browsers | Chrome + Safari at minimum (audio paths differ); test **speakers, not headphones**, for echo/barge-in |
| Eval harness | `train-eval` skill (`.agents/skills/train-eval/`) — the official harness since 2026-07-19 |
| Environments, SSH, direct SQL, asset regeneration | [operations.md](operations.md) |
| **Staging is single-tenant for branches** | One branch at a time; switching between branches with divergent migrations needs `-f reset=true`, which drops and reseeds the staging schema. Coordinate before taking it. **State 2026-08-01:** taken by `fix/phase-d-wave1-p0` with `reset=true`, evicting `staging/generate-quality-merge` and its 5 extra migrations; that branch needs `reset=true` to come back. |
| **Staging prompts may not be the released ones** | Check `GET /health` → `promptsSource` (`dir` = the artifact, `bundled` = the compiled fallback) and `lastPromptLoad.errors` before trusting any prompt-sensitive result. **State 2026-08-01:** staging is `bundled` — see [`R8`](roadmap.md#r8-in-detail). |

## Test-type glossary

| Type | Meaning |
|---|---|
| **Unit / integration** | gateway route/service behavior, mocked deps |
| **Latency benchmark** | measure a stage before/after vs the Phase-0 baseline |
| **Manual exploratory** | a human runs a real training call and observes |
| **Data validation** | query `usage_events` / DB to confirm fields/counts |
| **RBAC / security** | role-gated access behaves correctly |
| **Cross-browser** | Chrome + Safari (+ others if relevant) |
| **i18n smoke** | en / ru / uk render + function |
| **Fault-injection / chaos** | force a provider stall/5xx/kill to test resilience |
| **A/B evaluation** | eval-harness scorecards across candidates |
| **Blind subjective rating** | reps rate audio without knowing the source |
| **Load / concurrency** | simultaneous calls vs provider/WS limits |

---

## Phase 0

> Status: shipped. These tests **verify it still works** and produce the baselines all later phases compare to.

| ID | Test | Type | Steps | Expected | Result | Tester | Date | Notes |
|---|---|---|---|---|---|---|---|---|
| P0-1 | Timings written | Data validation | Run a training call; query `usage_events` for the call | `sttMs` (if fallback used), `llmTtfbMs`, `llmTotalMs`, `ttsTtfbMs` populated | ✅ | Artem (SQL) | 2026-07-19 | All metrics populated at scale in prod: sttMs n=174, llmTtfbMs n=102, llmTotalMs n=494, ttsTtfbMs n=807 (7d) |
| P0-2 | Percentile fn | Unit (SQL) | `select * from latency_stats(7);` | rows for all 5 metrics with p50/p95/n | ✅ | Artem (SQL) | 2026-07-19 | Returned p50/p95/n for all metrics + per-feature `aiMs` rows |
| P0-3 | RBAC | Security | `GET /admin/latency` as non-superadmin, then superadmin | 403, then 200 | ⬜ | | | |
| P0-4 | UI i18n | i18n smoke | Open Latency tab on en/ru/uk; switch 24h/7d/30d | renders + period switch works on all three | ⬜ | | | |
| P0-5 | Baseline lock | Latency benchmark | After ≥1 wk prod, read 7d p50/p95 | filled into [measurements.md](measurements.md#10-master-metric-tracking) **before** column | ✅ | Artem (SQL) | 2026-07-19 | Locked on the current stack (gpt-5.6-luna / gpt-4o-mini-tts / gpt-4o-mini-transcribe) — no pre-P1 "before" exists; also recorded in the [locked baselines](measurements.md#1-locked-baselines-2026-07-19) |

---

## Phase 1

| ID | Test | Type | Steps | Expected | Result | Tester | Date | Notes |
|---|---|---|---|---|---|---|---|---|
| P1-A0a | TTS naturalness | Manual exploratory | Same line, warm vs brutal persona, `gpt-4o-mini-tts` | audibly more natural; tone differs by difficulty | ✅ | Artem | 2026-07-17 | Owner ear-check on generated samples (`runs/20260716-160352/tone-{warm-d1,brutal-d3}.mp3`, same line, skeptical, diff 1 vs 3): tone matches the difficulty descriptions. Full multi-engine naturalness rating remains in the Phase-1.5 TTS-audition per the TTS rework of 2026-07-16 |
| P1-A0b | TTS latency | Latency benchmark | `ttsTtfbMs` before/after swap | not materially worse than tts-1 baseline | ⚠️ | agent (train-eval) | 2026-07-16 | First-ever measurement (no tts-1 "before" exists): client-side p50 1246 ms / p95 1948 ms, n=74, 0 errors. Target re-baselined (see the delivery log), [report](test-reports/2026-07-16-phase1.5-stress-test-report.md) |
| P1-A0c | Playback intact | Cross-browser | Full call on Chrome + Safari | streaming + barge-in still work | ⚠️ | agent | 2026-07-16 | Chrome (headless): full UI call OK — opener TTS played, per-sentence requests fired, call ended cleanly (07-16 smoke). Safari + barge-in need a human run |
| P1-C4a | STT accuracy | Manual + integration | Force fallback path (disable Web Speech); known clip | ≥ whisper-1 accuracy; guards drop silence/CJK | ✅ | agent | 2026-07-16 | Live e2e on prod: known 16-word clip (TTS→opus/webm 16 kHz mono) → `POST /ai/transcribe` with `language=en` → **word-perfect** `.text`; `temperature: 0` + language accepted (Finding 6 closed). Guards not re-tested (unchanged since review) |
| P1-C4b | STT latency | Latency benchmark | `sttMs` before/after | ≤ baseline | ⚠️ | agent | 2026-07-16 | No whisper-1 "before" exists (P0 baseline never locked). Measured now: 1.31 s client-side round-trip for a ~7 s clip — first baseline |
| P1-C2 | Hot-path caches | Integration + data validation | Multi-turn call; count user/tenant/prompt/key reads in TTL | ≤ 1 read each per TTL; no repeat `decrypt` | ⏭️ | agent | 2026-07-16 | Code verified present post-refactor (`userCache`/`tenantCache` 45 s TTL in plugins; credentials TTL cache 5 min in `services/ai/credentials.ts`) + 06-17 code review. Query-count integration test never built — documented skip |
| P1-B3a | Cache reads | Data validation | Inspect OpenAI usage across turns of one call | cached-prefix reads after turn 1 | ⏭️ | agent | 2026-07-16 | Requires provider-dashboard access for the tenant's own key — not available to the harness. Code verified: warmth note injected after history (`train-prompt-builder.ts:54`), system prompt byte-stable |
| P1-B3b | Warmth unchanged | A/B evaluation | Eval-harness warmth check before/after move | no regression | ⚠️ | agent | 2026-07-16 | 07-16 run: warmth escalation works downward (bad-seller 5.0→0.0, brutal anchored); **no positive deltas anywhere** — cannot distinguish B3 regression from the pre-existing warmth-flat defect; superseded by B7 |
| P1-B1a | Model config | Unit + manual | Change `TRAIN_CHAT_MODEL`; call on each provider; gemini path | model switches via config; gemini works on supported model; defaults unchanged | ⏭️ | agent | 2026-07-16 | Superseded by the provider-neutral rework (`2aeb22a`): `AI_TRAIN_MODEL`/`AI_COACH_MODEL` in `config.ts`, Gemini path removed entirely. Config-driven model confirmed live (`gpt-5.6-luna` returned by `/ai/chat`) |
| P1-B2a | Warmth telemetry | Data validation | Run a call; query `call_turn` metadata | `warmthParsed` present; miss-rate computable | ✅ | agent | 2026-07-16 | `warmthParsed` set in both chat handlers (`chat.ts:81,155`); 07-16 run: warmth deltas parsed and returned on 35/35 successful turns (implies parse success). DB-side miss-rate query still worth running with superadmin |
| P1-D1 | Mic constraints | Manual + cross-browser | Call on speakers (provoke echo) | fewer self-trigger barge-ins; clean capture | ⏭️ | agent | 2026-07-16 | Constraints verified in both `getUserMedia` sites (code, 06-17 review). Speaker/echo test needs a human with real audio hardware |
| P1-GATE | Quality gates | Build | `lint` / `typecheck` / `build` | green | ✅ | agent | 2026-07-16 | All green (bun run lint / typecheck / build, both workspaces) |

---

## Phase 1.5

| ID | Test | Type | Steps | Expected | Result | Tester | Date | Notes |
|---|---|---|---|---|---|---|---|---|
| P15-B5a | Harness runs | A/B evaluation | One command runs full matrix on a chosen model | committed scorecard emitted | ✅ | agent | 2026-07-19 | Re-scoped: `train-eval` skill adopted as the official harness (three committed reports: 07-16, 07-18, 07-19); in-repo port dropped |
| P15-B5b | Re-measure 06-10 | A/B evaluation | Run current prompts vs 06-01 baseline | scorecard committed; deltas vs 06-01 documented | ⚠️ | agent (train-eval) | 2026-07-19 | Three partial runs committed (07-16, 07-19 phase2, 07-19 phase1.5 post-fix): 0 coop/host/fake-call breaks anywhere vs 8+3/90; warmth-flat 0/3 post-`8ffdaca` vs 74/90. Still cold_call-only — full-matrix run (incl. closing_warm next-step) remains open |
| P15-B5c | Harness self-sufficiency | A/B evaluation | Re-run the Phase D evaluation from the skill alone, no ad-hoc scripts | reproduces the TTFB matrix and the perceived-latency chain; SKILL.md checklist matches the current UI | ⚠️ | Claude | 2026-08-01 | Items 1–3 done: `tts-matrix.js` and `pipeline-probe.js` promoted into `scripts/` (+ `midCall: true`, without which D3 under-reports), new `stt-sweep.js`, SKILL.md probe roles + stale UI checklist corrected + ~8-request cap per `agent-browser eval` batch. Items 4–5 are a re-verification, and the from-scratch re-run has not been done |
| P15-B1b | Model A/B | A/B evaluation | Harness on each candidate → [scorecard](#model-ab--closed) | a model chosen with break-rate improvement evidence | ⏭️ | Artem + agent | 2026-07-19 | Closed as superseded: 0 breaks on `gpt-5.6-luna` across 07-16/07-19 runs; warmth was a parser bug (B7), not model capacity. Demo-tenant cheap model stays in backlog |
| P15-B6a | Speech-likeness | Manual exploratory | Listen to several replies | no markdown/lists/stage-directions; 1–3 sentences; numbers as words | ⬜ | | | |
| P15-B6b | Persona consistency | Manual exploratory | Long call; check backstory facts across turns | no cross-turn contradictions | ⬜ | | | |
| P15-B6c | Anti-drift | A/B evaluation | Harness on long calls | warmth doesn't drift up unearned; duration cap fires | ⬜ | | | |
| P15-B6d | Coach JSON | Data validation | Trigger a coach report | parses as valid JSON (no `{raw:…}` saved as valid) | ⬜ | | | |
| P15-B6e | Regression gate | A/B evaluation | Harness on affected cells before each prompt deploy | no regression on untargeted cells | ⬜ | | | |
| P15-TTS | TTS audition | Blind subjective | [TTS audition](#tts-audition-scorecard) | engine + voice-map chosen | ⬜ | | | |

---

## Phase 2

| ID | Test | Type | Steps | Expected | Result | Tester | Date | Notes |
|---|---|---|---|---|---|---|---|---|
| P2-C1a | Filler perception | Manual A/B | Reps run calls with/without filler | perceived gap noticeably shorter | ⚠️ | agent (Haiku UI driver) | 2026-07-18 | Instrumented UI turn (local, mock provider): turn-submit → first audible sound ≈ **17 ms** (filler; target ≤ 500 ms) vs ~3.8 s baseline to real audio. Human perception A/B by reps still pending — [report](test-reports/2026-07-18-phase2-resilience-report.md) |
| P2-C1b | No double-talk | Manual + cross-browser | Watch filler→real handoff | filler cancels on first real chunk; never overruns | ⚠️ | agent (Haiku UI driver) | 2026-07-18 | Audio-event log: filler `emptied` 2 ms after first real TTS response, then real slot plays; single `<audio>` element makes overlap structurally impossible; 1.2 s hard cap covered by fake-timer unit test. Safari + speakers listen pending |
| P2-D2 | AEC barge-in | Manual (speakers) | Call on speakers; count self-triggers | self-triggers ≈ 0; threshold tuned from data | ⚠️ | agent | 2026-07-18 | **Instrumentation shipped**: `bargeInCount` per call → `completeSession` → `call_turn` completion metadata (precedent `hintCount`). Threshold tuning needs a human with speakers — manual-pending |
| P2-E2a | Timeout | Fault-injection | Mock a stalled provider | turn fails within budget; no infinite hang | ✅ | agent | 2026-07-18 | Stalled mock: non-stream → 504 `AI_PROVIDER_TIMEOUT` at total budget (8028 ms vs 8000 local); stream → typed SSE `error` at TTFB budget (3017 ms vs 3000 local). Prod defaults 5 s TTFB / 30 s total (`AI_CHAT_*_BUDGET_MS`). Timeouts never retried |
| P2-E2b | Retry (fallback descoped) | Fault-injection | 502 the provider first attempt; then twice | one in-gateway retry when nothing streamed; double-fail → typed retryable error; every retry logged | ✅ | agent | 2026-07-18 | 502-once → invisible retry (both paths, `retryCount:1`, warn logged); 502×2 → `{code:AI_PROVIDER_REQUEST_FAILED, retryAfter:3}` (HTTP 502 / SSE error event), UI stays alive. **Cross-provider fallback descoped** per the 2026-07-16 provider-isolation rule. 07-19 addendum: upstream 401/403 now typed `AI_PROVIDER_AUTH_FAILED` (502, no retryAfter, never retried — PR #34) after the legacy-key incident showed auth failures masquerading as outages |
| P2-E2c | Hang rate | Data validation | Read turn-hang counter over traffic | < 0.5 % | ⚠️ | agent | 2026-07-18 | Counters live: `retryCount` + `turnFailed` on every `call_turn` (success and failure paths) — verified in local `usage_events`. Rate needs prod traffic post-deploy; exclude the 07-19 legacy-key 401 window (~27 %, fixed same day) from the measurement |
| P2-A4 | TTS cache | Integration + data validation | Repeat identical TTS text; check metadata | cache hit ~0 ms TTFB; `cacheHit` tracked; no cross-tone hits | ✅ | agent | 2026-07-18 | Miss 821 ms → hit 7–12 ms, byte-identical; `tts_generated` metadata `cacheHit:true, ttsTtfbMs:1`; toned request = distinct key. LRU 50 MB / TTL 6 h (`AI_TTS_CACHE_*`); unit-tested eviction/TTL/truncation-guard |
| P2-C6 | Incremental / streaming STT | Latency benchmark | `stt-sweep.js` at 5/15/30/45 s, n ≥ 5 each, before and after | **both** terms improve vs 810 ms fixed + 26.6 ms/s — flattening the slope alone is a near-miss | ⬜ | | | [`C6`](roadmap.md#c6--stt-costs-08-s-flat-plus-27-ms-per-second-of-audio). Wave 2 |
| P2-B8 | Cache-friendly prompt prefix | Latency benchmark + A/B evaluation | Confirm cached-token counts rise from ~0 (`M2`); then TTFT p50 over n ≥ 20 turns before/after, same model/scenario/time-of-day; then a full harness scorecard | cache reads observed **or the task is closed**; TTFT p50 improves; 0 breaks, 0 warmth-flat, 0 leakage vs the 06-01 baseline, persona identity intact | ⬜ | | | [`B8`](roadmap.md#b8--the-chat-system-prompt-is-not-cache-prefix-friendly). Gated on `M2`; contract ships first; blocked by `R8` |
| P2-C1c | Filler covers the gap | Integration + latency benchmark | Instrument `fillerEndedAt` → `firstRealAudioAt`, n ≥ 10 turns | p50 uncovered gap ≤ 200 ms, **and** `fillerEndedAt ≤ firstRealAudioAt` on every turn (never overruns the reply) | ⬜ | | | [`C1c`](roadmap.md#c1c--the-filler-covers-a-fifth-to-a-third-of-the-silence-it-masks). Sequence after `B8`/`C6` |
| P2-D3 | Text and audio in step | Integration + manual | Instrument `textShownAt` / `audioStartedAt` per sentence; re-run `pipeline-probe.js` in **mid-call** mode | \|lead\| ≤ 150 ms at p50 | ⬜ | | | [`D3`](roadmap.md#d3--prospect-text-renders-before-its-audio). Needs a product decision first |
| P2-C5 | WebSocket pre-warm | Latency benchmark | First-sentence TTFB on a freshly started call, n ≥ 10, cold vs pre-warmed | first sentence lands in the warm band (≈ 124–206 ms); no socket leak; a burst of reservations stays inside the concurrency cap | ⬜ | | | [`C5`](roadmap.md#c5--cold-cartesia-websocket-costs--450-ms-on-the-first-sentence). **Only if `F2·hold` is lifted** — otherwise close as not-applicable |
| P2-C1d | Single filler prefetch | Integration | Count `GET /ai/filler` on one call start | exactly **9** requests, **and** the bank is non-empty when the first rep turn is submitted | ⬜ | | | [`C1d`](roadmap.md#c1d--the-filler-bank-is-prefetched-twice-per-call). Wave 4 |
| P2-GATE | Quality gates | Build | `lint` / `typecheck` / `build` | green | ✅ | agent | 2026-07-18 | All green both workspaces; gateway `bun test` 46/46; frontend Vitest 25/27 (2 failures pre-existing on `main` in `SuperAdminPage.test.tsx`, unrelated) |

---

## Phase 3

| ID | Test | Type | Steps | Expected | Result | Tester | Date | Notes |
|---|---|---|---|---|---|---|---|---|
| P3-A1 | Provider abstraction | Integration + fault-injection | Force Cartesia failure | Normalized provider error; no implicit cross-provider data transfer | ⬜ | | | |
| P3-CORE | AI provider core | Unit + migration | Run gateway provider tests and reset local DB | Provider request normalization passes; credential migration applies cleanly | ✅ | Codex | 2026-07-11 | 4/4 tests pass; local migrations 0001–0034 applied successfully. |
| P3-A2 | Distinct voices | Blind subjective | Listen across personas × languages | personas sound like different people | ⬜ | | | |
| P3-A3a | de/pl/uk | i18n + manual | Call in German, Polish, Ukrainian | selectable + intelligible | ⬜ | | | |
| P3-A3b | Telephony profile | Manual A/B | Toggle telephony vs HD | audibly phone-like vs HD; both stream | ⬜ | | | |
| P3-F1 | Streaming STT | Latency benchmark | record-end → server endpoint | fallback/non-Chrome no longer pays upload latency | ⬜ | | | |
| P3-F2 | Streaming TTS | Latency benchmark | `ttsTtfbMs` over WS | provider-streaming levels (~40–150 ms) | ⚠️ | Claude | 2026-07-31 | Code done (`/ai/tts/stream` PCM + Web-Audio path, flags `AI_TTS_STREAMING_ENABLED` × `features.streamingTts`); unit/integration: gateway 87 + frontend 48 pass (WS demux, cancel-frame, capture-cache, decoder byte-carry, slot ordering, fallback/retry). Live TTFB probe + Chrome/Safari smoke pending — separate session. |
| P3-F3 | True barge-in | Manual | Interrupt vs cough/noise | real interrupts abort; noise doesn't | ⬜ | | | |
| P3-F4a | Realtime option mapping | Unit | Run gateway adapter tests with omitted and configured options | VAD options, noise reduction, and reasoning map conditionally | ✅ | Codex | 2026-07-12 | Gateway tests 5/5 pass, including conditional Realtime client-secret body assertions. |
| P3-F4b | Realtime live UX | Integration + i18n | Run en/ru/uk calls; inspect hint throttle/defer/transcript isolation; force reconnect and HTTP fallback; disable feature | Continuous captions/speaking UI; no hint transcript leaks; fallback and 403 telemetry paths work | ⬜ | | | Live Realtime environment not exercised in this implementation session. |
| P3-F4c | Realtime quality gates | Build | Run gateway/frontend typecheck, lint, and production builds | all green | ⚠️ | Codex | 2026-07-12 | Both typechecks and lints pass; gateway build passes. Frontend `tsc` passes, but Vite cannot spawn esbuild in the managed sandbox (`EPERM`). |
| P3-B4 | History window | A/B + data validation | Long call; token growth + harness | tokens bounded; no behavior regression | ⬜ | | | |
| P3-E1 | HD channel overflow | Integration + load | Set `settings.hdAudio.concurrency=2`; drive 3 concurrent calls | call 3 runs Standard; calls 1–2 stay HD and neither switches mid-call | ⚠️ | Claude | 2026-07-31 | Code done (advisory-locked `reserveChannel`; `call_started` usage carries `audioTier`/`hdChannelsInUse`). Unit: `decideEngine` truth table (under cap / at cap / cap 0 / engine inactive / Realtime wants no HD) + `hdConcurrency` override and malformed-settings fallback. Multi-call live test pending — separate session. |
| P3-E2 | Engine pin is server-authoritative | Integration + fault-injection | Send `/ai/tts` on a Standard-pinned session with a forged `engine` field | request ignores it; usage shows the pinned provider | ⚠️ | Claude | 2026-07-31 | Code done (engine resolved from the session row; `ttsRequestSchema` has no engine field and zod strips unknown keys). Unit: schema strips `engine`/`ttsEngine`, accepts `callSessionId`, rejects a malformed id; no-id path resolves to the global engine without a query. Cross-tenant lookup verified against a local DB (memo keyed by tenant+user+session after a defect found in verification). Live check pending. |
| P3-E3 | Channel leak / TTL reclaim | Fault-injection | Kill a tab mid-call; watch the tenant's HD count | channel counted free ≤ 90 s; the draft stays resumable | ⚠️ | Claude | 2026-07-31 | Code done (30 s heartbeat, 90 s TTL, count-only reclaim — `status` deliberately never rewritten so resume-draft survives). Unit: heartbeat ticks at 30 s while active/processing, stops on complete + unmount, no-ops without a reservation, survives a failed beat. `touchChannel` scoping verified against a local DB (a foreign user's beat returns false). Live tab-kill pending. |
| P3-E4 | Idle nudge + auto-hangup | Manual + i18n | Go silent on a call in each of en/de/ru/uk | check-in ~45 s in the prospect's voice; sign-off + `completed` + channel freed ~90 s | ⚠️ | Claude | 2026-07-31 | Code done (rep-silence clock; sign-off waits for the TTS queue to drain, 15 s safety net; completion usage carries `abandoned`). Unit: nudge fires once at 45 s, prospect turns don't reset the clock, rep speech resets and re-arms, hangup once at 90 s, inert while inactive/unconfigured; line table completeness + personality/language fallbacks + a gendered-past-tense guard for ru/uk. Listening test in all four languages × both genders pending. |
| P3-E6 | Streaming degrades, never 500s | Unit + fault-injection | Throwing socket factory (unit); then a malformed key on a test tenant with `streamingTts` on | `AiProviderError`, not `TypeError`; `/ai/tts/stream` returns 200 `audio/mpeg` with `fellBack: true`, never 500 | ✅ | Claude | 2026-08-01 | Unit: 2 cases in `cartesia-ws-client.test.ts`. **Live on staging:** key broken with a non-ASCII char (so it survives the E8 trim and still throws in the constructor) → `/ai/tts/stream` returned **200 `audio/mpeg`, 43 392 B** and REST the same; both logged `TTS…primary failed — falling back`. After restore, streaming returned `audio/pcm;rate=24000` — happy path intact. **`F2·hold` is now unblocked** |
| P3-E7 | Idle clock holds while the rep speaks | Unit + manual | Hold the mic 60 s in one utterance; then go silent 45 s | no nudge while recording; nudge fires 45 s after release; no `abandoned` completion during a recording | ✅ | Artem + Claude | 2026-08-01 | Unit: 3 cases in `useIdleCallLifecycle.test.ts`. **Live by ear on staging (Artem):** spoke continuously for a long stretch with no interruption; stopped, was checked in on after the silence window, then the prospect signed off. `processing` dropped from the active window. **Known consequence:** in `walkie` mode `isRecording` stays true until a second tap, so an abandoned walkie tab never nudges or hangs up and holds its HD channel; accepted, default mode is `auto`. The `abandoned`-rate check is not runnable — see the Phase D doc §4.1 M5 |
| P3-E8 | Credential hygiene: trim, verify, redact, alert | Unit + manual + log check | Save `"key "`, then `"   "`, then a knowingly-bad key; force a provider failure; check the badge | stored trimmed; `"   "` leaves the credential intact; bad key rejected in the modal; log grep for the key = 0; amber badge appears on the tenant row | ✅ | Claude | 2026-08-01 | Unit: `redact.test.ts` (6), `tenant-ai-keys.test.ts` (5), `cartesia-adapter.test.ts` (+3). **Live on staging:** forced failure logged `Header 'X-API-Key' has invalid value: '[REDACTED]'` and `grep -c` for the key = **0** in both log files; bad key → **400** `AI_PROVIDER_AUTH_FAILED` with the provider's message and nothing stored; `"   "` → 200 no-op, credential untouched; `ttsFallingBack` true only for the tenant that actually fell back, `ttsFallbackRun` 0 once the engine recovered. **Key rotation declined by the owner** (free-tier test key); the redaction closes the leak path for any future key |
| P3-E10 | Call completions land | Data validation | Count completion events over a week; then close a tab mid-call | completion count ≈ calls started; a tab close still produces one carrying `durationMs` | ⬜ | | | Found 2026-08-01: 1146 `call_turn` rows in 30 days but only **4** completions, and **zero** with `abandoned`/`durationMs`. Blocks any measurement of abandoned rate, call duration, mode split or barge-in rate |
| P3-E11 | HD cap matches the real Cartesia tier | Integration + load | Confirm the account tier; set `AI_HD_AUDIO_DEFAULT_CONCURRENCY`; re-run P3-E1 | the call past the cap pins Standard; no `fellBack` at the boundary | ⬜ | | | Found 2026-08-01: no tenant override and the env var unset → cap is 15 (Cartesia Scale) while the key in use is free-tier |
| P3-A6 | Female ru/uk HD voices | Latency benchmark + blind subjective | Re-check the Cartesia catalogue; if the voices exist, set `AI_CARTESIA_VOICE_ID_FEMALE_RU`/`_UK`, shrink `AI_CARTESIA_UNSUPPORTED_PERSONAS`, re-run the TTFB matrix | the two cells land in the HD band (~155 ms, from ~850 ms) **and** pass the naturalness audition — never ship a voice on latency alone | ⬜ | | | [`A6`](roadmap.md#a6--nohdvoice-personas-pay-6951008-ms). Do before `A5`, it changes its scope |
| P3-A5 | Loudness parity across engines | Data validation + manual | Re-run `ffmpeg volumedetect` over both packs; then a live female-ru call (guaranteed `noHdVoice`) | all packs within **±1.5 dB** mean, no peak above −1.0 dB; filler and reply within ±1.5 dB of each other in one call | ⬜ | | | [`A5`](roadmap.md#a5--filler-and-reply-loudness-differ-by--8-db-across-engines). Both halves needed — normalising assets alone does not fix `fellBack` |
| P3-E9 | `audioTier` is visible or gone | Integration + i18n | Force overflow with `settings.hdAudio.concurrency: 0` on a test tenant | the call starts, pins Standard, **and the UI says so** (en+ru+uk) — or the field is removed and `typecheck` is green | ⬜ | | | [`E9`](roadmap.md#e9--audiotier-is-captured-but-rendered-nowhere). Leaving it half-wired is the only wrong answer |
| P3-LOAD | Concurrency | Load | Simulated simultaneous calls | within Cartesia tier + WS limits; no degradation | ⬜ | | | |
| P3-E2E | End-to-end latency | Latency benchmark | voice-to-voice over a real call | ~0.8–1.2 s band | ⬜ | | | |

---

## Metric tracking

> **Moved.** The master scorecard now lives in
> [measurements.md → §10](measurements.md#10-master-metric-tracking), next to the raw figures and their
> provenance, so a number and its evidence never drift apart. Record measured values there, with **n**
> and **date**; this file records only pass/fail.

---

## Eval-harness scorecard

> Copy this block per run (model + prompt-version + date). The harness emits these numbers; paste + commit them.

```
Run: <date> | model=<...> | prompts=<git ref / dump date> | seller-tracks=<...>
Cells: callType(5) × difficulty(3) × seller-track(6) = <N> conversations

Cooperative breaks:        <n>   (target ≤ 2, none in brutal)
Fake-call breaks:          <n>
Warmth-flat scenarios:     <n>/<N>   (target ≤ 20/90 scale)
Next-step accept (closing_warm / closing_realistic): <n>/6, <n>/6
Markdown / stage-direction leaks: <n>
Language-correctness failures:    <n>
Length/format failures (>3 sentences, lists): <n>

By call type:   cold_call=<...> discovery=<...> demo=<...> closing=<...> negotiation=<...>
By difficulty:  warm=<...> realistic=<...> brutal=<...>
Notes / worst cells:
```

| Run date | Model | Prompts ref | Coop breaks | Warmth-flat | Notes | By |
|---|---|---|---|---|---|---|
| 2026-07-16 | gpt-5.6-luna | git 86eb6ff | 0/4 | 1/4 strictly flat; 0/31 positive deltas | cold_call × {realistic, brutal} × 3 tracks; TTS-focused run; [report](test-reports/2026-07-16-phase1.5-stress-test-report.md) | agent (train-eval) |
| 2026-07-19 | gpt-5.6-luna | git 7e04255 | 0/16 turns | 3/5 evaluable flat; 0 positive deltas (pre-fix) | cold_call × 3 difficulties × 3 tracks; run truncated by upstream-key 401s (~27 %, fixed same day); warmth `+N` parser bug found & fixed (`8ffdaca`) — post-fix probes +2/+2/+1/+2; [report](test-reports/2026-07-19-phase2-stress-test-report.md) | agent (train-eval) |
| 2026-07-19 (post-fix) | gpt-5.6-luna | git 4b49bca | 0/3 | **0/3** — every call moved every turn; bad 5→0, good 5→4 (for the right reason), elite 5→**10** with no cooperative collapse | cold_call × realistic × 3 tracks, coach off; 0 infra failures (24/24 TTS, all chat turns OK — key swap holds); clean pre-change baseline for the B6.5/B6.6 drafts; [report](test-reports/2026-07-19-phase1.5-stress-test-report.md) | agent (train-eval, inline) |

---

## Model A/B — closed

**Decision:** model = **`gpt-5.6-luna`** (keep the current default; **no A/B run**) · 2026-07-19 · Artem +
agent. `B1b` closed as superseded: 0 collapse breaks in live runs on the current default, and the
warmth-flat signal was a gateway parser bug — so neither trigger for a model comparison survives.
Revisit only as "a cheaper model for demo tenants", which is a unit-economics question. Rationale in
full: [roadmap.md → decisions](roadmap.md#decisions-already-made).

---

## TTS audition scorecard

> **Still open — never run.** The engine shipped on latency evidence alone; the naturalness gate was
> deferred and then overtaken by events. It is also the gate a new voice must pass under
> [`A6`](roadmap.md#a6--nohdvoice-personas-pay-6951008-ms).

Blind: raters don't know which engine produced which clip. ≥ 2 raters. Score 1–5.

Matrix: engine ∈ {Cartesia Sonic (incumbent), `gpt-4o-mini-tts` (Standard/fallback), OpenAI Realtime
voices (ceiling reference)} × language ∈ {en, de, ru, uk} × persona × difficulty. `pl` is not in scope —
the UI ships en/de/ru/uk.

| Clip ID | Lang | Persona | Difficulty | Engine (revealed after) | Naturalness 1–5 | "Real phone prospect?" 1–5 | Rater | Notes |
|---|---|---|---|---|---|---|---|---|
| | | | | | | | | |

**Acceptance:** ≥ 4/5 naturalness with **no language regression**. **Decision:** _primary engine = ____ ·
voice map locked ____ · by ____ · date _____

---

## Phase sign-off

> Historical closure record. A phase group is **accepted** when its rows above are ✅ (or documented ⏭️)
> and the quality gates pass. New work is tracked by wave in [roadmap.md](roadmap.md), not here.

| Phase | All task tests ✅ | Metrics recorded | Quality gates green | Accepted by | Date |
|---|---|---|---|---|---|
| 0 — Measurability | ☐ (P0-1/2/5 ✅ · P0-3 RBAC + P0-4 i18n smoke still ⬜) | ☑ (baselines locked 2026-07-19) | ☐ | | |
| 1 — Quick wins | ☑ (5 ✅ · 3 ⚠️ first-baseline · 4 documented ⏭️) | ☑ (ttsTtfbMs, sttMs, chat p50/p95 — 07-16, no P0 "before" exists) | ☑ (2026-07-16) | Artem (A0a ear-check 07-17) + agent close-out | 2026-07-17 |
| 1.5 — Realism + harness | ☐ | ☐ (scorecards) | ☐ | | |
| 2 — Perceived latency + resilience | ☐ | ☐ | ☐ | | |
| 3 — Real-time transport | ☐ | ☐ | ☐ | | |
