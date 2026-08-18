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
| **Staging prompts may not be the released ones** | Check `GET /health` → `promptsSource` (`dir` = the artifact, `bundled` = the compiled fallback) and `lastPromptLoad.errors` before trusting any prompt-sensitive result. **State 2026-08-04:** [`R8`](roadmap.md#r8-in-detail--closed-and-what-it-got-wrong) is resolved on `main`, so a release can land again — but **re-check `promptsSource` yourself**; the environment stays `bundled` until a release is actually deployed to it. |
| **Text provider without a provider call** | `AI_TEXT_PROVIDER=mock` answers from a fixture (`AI_MOCK_MODE=valid\|invalid`), refused when `NODE_ENV=production` (`config.ts`). Good for exercising route/DB behaviour. **Never for latency work** — it removes the term being measured (see `P3-E2E`). |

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
| P15-B6a | Speech-likeness (**`B6.1`**) | Manual exploratory | Listen to several replies | no markdown/lists/stage-directions; 1–3 sentences; numbers as words; **and** contractions, hesitation and self-correction present — today `chat_system` has no rule about any of them | ⬜ | | | |
| P15-B11 | Interruption instructions vs a half-duplex lane (**`B11`**) | A/B evaluation | Harness on the cells that carry an interruption rule (`demo_realistic`, `cold_call_realistic`, `discovery_realistic`, personality `busy`); count replies that read as a cut-off delivered *after* the rep's completed turn | after the reframe, no reply presents itself as an interruption; scorecard on those cells unchanged; **matrix token count recorded** — this shrinks the largest `B8` block | ⬜ | | | Baseline the count *before* editing, or the improvement is unprovable |
| P15-B6b | Persona consistency (**`B6.2`**) | Manual exploratory | Long call; check backstory facts across turns | no cross-turn contradictions | ⬜ | | | |
| P15-B6c | Anti-drift (**`B6.3`**) | A/B evaluation | Harness on long calls | warmth doesn't drift up unearned; duration cap fires | ⬜ | | | 07-20 found warmth "over-generous on the upside" — that is the failure this targets |
| P15-B6d | Coach JSON (**`B6.5`**) | Data validation | Trigger a coach report | parses as valid JSON (no `{raw:…}` saved as valid) | ⬜ | | | Draft survives in git history only (`e6da0d5`) |
| P15-B6e | Regression gate | A/B evaluation | Harness on affected cells before each prompt deploy | no regression on untargeted cells | ⬜ | | | |
| P15-B6f | Few-shot matrix cells (**`B6.4`**) | A/B evaluation | Harness on the cells that receive exemplars, plus two that do not | targeted cells improve; untargeted cells unchanged; **prompt token growth recorded** — this pulls against `B8` | ⬜ | | | |
| P15-B6g | Personality overlays (**`B6.6`**) | A/B evaluation | Harness across all 5 personalities | `champion` no longer coaches the rep; no `{{token}}` leaks — these bodies carry the `noPlaceholders` contract rule | ⬜ | | | Draft in git history only (`74aca6d`) |
| P15-B6h | Unresolved-token warning (**`B6.7`**) | Unit | `interpolate()` with a missing var | warns/throws rather than passing `{{var}}` to the model | ✅ | PR #37 | 2026-07-19 | **Filled retroactively 2026-08-04.** Shipped in `6ff9752`; live at `services/train-prompts.service.ts:53-62`, covered by `gateway/test/interpolate.test.ts`. Never entered in the delivery log, which is why `B6.7` still read as open |
| P15-B9 | Reply variety (**`B9`**) | A/B evaluation | Probe the provider once with `temperature` on `gpt-5.6-luna` to pick the branch; then same opening turn × n ≥ 10 on a fixed persona, before and after | replies differ materially, not just in punctuation; **a 400 on the probe is a pass too** — it means the fix is deleting two dead call-site lines | ⬜ | | | [`B9`](roadmap.md#b9--temperature-is-silently-dropped-so-replies-are-less-varied-than-intended). No "before" exists — record it |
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
| P2-E14 | No raw error text on the call screen; transcription has a deadline | Unit + fault-injection + i18n | Reject the transcription fetch with `TypeError`, with a `GatewayError`, and with an `AbortError`; assert what reaches `setSessionError`. Then a silent upstream on both STT adapters. Then read the banner in en/de/ru/uk | The rep never sees a provider or browser message — only a translated key; an aborted turn stays silent; a stalled provider raises `AI_PROVIDER_TIMEOUT` (504 + retry hint) within `AI_STT_TIMEOUT_MS` instead of hanging | ◐ **BUILT, LIVE LEG OWED** | Artem + agent | 2026-08-09 | **Code complete 2026-08-09.** 4 frontend tests (`useStreamingTurn.errors.test.ts`) pin the three rejection shapes plus the regression cause — transcription now receives the turn's `AbortSignal`, which it never did, so an aborted turn could not recognise its own failure. 3 gateway tests (`stt-timeout.test.ts`) drive a provider that accepts the upload and then says nothing, on **both** adapters, and assert `AI_PROVIDER_TIMEOUT` rather than a hang; a third pins that a call with no `timeoutMs` still sends no signal, so existing callers are byte-identical. Full suites green: 492 gateway, 117 frontend; lint/typecheck/build green. **Owed:** the banner has not been read on a real device in the four languages, and no prod turn has yet hit the new deadline — both need a traffic window, not a probe. Note for whoever re-runs this: the OpenAI adapter caches clients per `apiKey`, so a test that injects a hanging fetch **must** use a distinct key or it poisons every later file (cost one debugging cycle here). [`E14`](roadmap.md#e14--a-failing-train-turn-showed-the-rep-the-browsers-own-error-text-and-transcription-had-no-deadline) |
| P2-A4 | TTS cache | Integration + data validation | Repeat identical TTS text; check metadata | cache hit ~0 ms TTFB; `cacheHit` tracked; no cross-tone hits | ✅ | agent | 2026-07-18 | Miss 821 ms → hit 7–12 ms, byte-identical; `tts_generated` metadata `cacheHit:true, ttsTtfbMs:1`; toned request = distinct key. LRU 50 MB / TTL 6 h (`AI_TTS_CACHE_*`); unit-tested eviction/TTL/truncation-guard |
| P2-C7 | `reasoning_effort` reaches the Train hot path | Unit + latency benchmark + A/B evaluation | Assert the request body of `streamText`/`generateText` for a `gpt-5.6-*` model; then `pipeline-probe.js` in **mid-call** mode for TTFT p50 over n ≥ 20 turns before/after, same scenario mix and time of day; then a harness scorecard | Parameter present on both paths with the **chosen** value recorded; TTFT p50 improves or the item is closed; scorecard holds vs the 06-01 baseline — reasoning is what a roleplay model would spend on quality, so "faster" alone is not a pass | ✅ **PASS** | Artem + agent | 2026-08-05 | **All three criteria met, plus one the item did not have.** Parameter asserted on `generateText` *and* `streamText` by unit tests and confirmed live (`reasoningTokens` 0 on every prod row); TTFT p50 **2 816 → 1 028 ms (−63 %)**, n = 20 each, identical probe; scorecard 0 breaks / 0 warmth-flat / 0 leakage over 3 tracks. **Turn-failure rate 25 % → 0 %** — the 5 000 ms TTFB budget was killing a quarter of turns. Chosen value `none`, kill switch `AI_TRAIN_REASONING_EFFORT`. [Report](test-reports/2026-08-05-phase2-latency-benchmark-report.md) · [§4.5](measurements.md#45-c7-after--reasoning-pinned-to-none-2026-08-05). *Owed:* re-measure the hang rate on organic traffic; `brutal` and ru/uk cells untested. [`C7`](roadmap.md#c7--reasoning_effort-never-reaches-the-train-hot-path). **`M2` gate PASSED 2026-08-05 — the item is confirmed, not closed:** reasoning is 62–74 % of every mid-call completion, p50 61–139 tokens, n = 40 prod ([§7.5](measurements.md#75-m2--cached-and-reasoning-tokens-measured-2026-08-05)). The `n ≥ 20` TTFT "before" is **not yet taken** — take it immediately before shipping the change, since `AI_TRAIN_REASONING_EFFORT` alters the very thing being measured. Leads Wave 2 |
| P2-C6 | Streaming STT — Deepgram migration | Latency benchmark | Umbrella row; run `P2-C6a/b/c`. Record the "after" here by **reading `usage_events`, not by running `stt-sweep.js`** — real Train turns at ≈ 5/15/30/45 s of speech, n ≥ 5 per bucket, then `select metadata->>'durationSeconds', metadata->>'speechFinalLagMs' … where metadata->>'sttSource' = 'deepgram-stream'` | end-of-speech → transcript ≤ 400 ms at p50 and **flat against utterance length** — the per-second term should vanish, not shrink, because transcription now overlaps speech | ⬜ | | | [`C6`](roadmap.md#c6--stt-costs-08-s-flat-plus-27-ms-per-second-of-audio). Wave 2, after `F1`/`C6a`. **The "before" is the fallback path only** — Chrome turns on Web Speech pay ≈ 0 today, so do not quote a per-turn saving without saying which path. **Steps corrected 2026-08-10:** `stt-sweep.js` drives `POST /ai/transcribe`, so it cannot see the uplink at all — re-running it would compare batch-OpenAI against batch-Deepgram and say nothing about streaming. The old 810 ms + 26.6 ms/s model describes a path that only survives as the fallback; the streaming term is `speechFinalLagMs`, which the route already records per turn, so no bespoke probe is needed. First prod reading 2026-08-10: **80 / 163 / 223 ms** on 15/18/22 s utterances (n = 3, `en`) — inside the target and already showing no length dependence, but far short of the required n |
| P2-C6a | Deepgram adapter + gateway uplink | Integration + i18n | Live call in en/de/ru/uk over the browser→gateway WebSocket; kill the socket mid-utterance | Correct transcript in all four languages; reconnect without losing the turn; no provider key ever reaches the browser | ◐ **BUILT, NOT SIGNED OFF** | Artem + agent | 2026-08-06 | **Code complete 2026-08-06; the live leg is blocked on there being no Deepgram account yet, and that is the whole of what is missing.** Verified without a key: the upgrade path under Bun carries `request.user` (so auth is the ordinary session cookie, not a second path); the connect URL carries `model`/`language`/`interim_results`/`endpointing`/`utterance_end_ms` and **no** `encoding` — naming one would make Deepgram read Opus frames as raw PCM; the key travels in a header, never the URL (`E8`); audio sent before the handshake is buffered, not dropped, so the first word of an utterance survives; `finish()` half-closes with `CloseStream` so the last segment is not lost; a socket constructor throw becomes a pre-failed stream rather than an HTTP 500 (`E6`); a 401 maps to `AI_PROVIDER_AUTH_FAILED`. Whole provider leg driven end to end against `gateway/scripts/deepgram-stub.ts`. **Flag off constructs no socket** — pinned by `frontend/src/__tests__/useSttStream.test.ts`, and it is what makes this safe to merge dark. 12 gateway + 9 frontend tests; migration `0019` applied locally and its CHECK proven to accept `deepgram` only with a NULL `base_url`. **First live call 2026-08-07 (staging, real key) failed 2 of 3 turns and found three defects the stub could not** — the browser dropped chunk 0 (the WebM EBML header) to the handshake race, so Deepgram decoded nothing and the turns fell back to `/ai/transcribe` while being billed twice; the half-close overtook MediaRecorder's final chunk, truncating every utterance; and `speechFinalMs` measured wall clock from session start rather than end-of-speech. Fixed the same day: one ordered outbound queue in `useSttStream`, the half-close moved into `onstop`, and the metric recomputed against the provider's audio timeline as `speechFinalLagMs` (with `firstFinalMs` kept under an honest name). A re-run the same day reached **5 of 6 turns streamed**, `speechFinalLagMs` 10 / 121 / 191 / 220 / 425 ms, and found a fourth defect one hop later: the gateway dropped audio arriving while credentials resolved, so the one failing turn was the one whose lookup missed the 5-minute cache (`PendingAudioRelay` now holds it, and an early `stop` with it). Regression cover added: `useAudioRecorder.stt.test.ts` (proven to fail on the old ordering), the inverted buffering test, `stt-metrics.test.ts` (metric + relay), and an EBML-header assertion in `deepgram-stub.ts`. 22 gateway + 11 frontend C6a tests. **Merged to `main` and live on prod 2026-08-10** (PR #75, `3d2809e`; `AI_TRANSCRIPTION_PROVIDER=deepgram` + `AI_STT_STREAMING_ENABLED=true`, key resolving from the tenant row, not env). First prod call: 3 rep turns, **all three `deepgram-stream`, no `batch` twin, zero `transcribe-stream:` log lines**, `speechFinalLagMs` 223 / 80 / 163 ms. The first turn is the direct proof of `PendingAudioRelay` — its credential lookup resolved at 09:03:16.011, ~500 ms after the session opened, so on the pre-relay build it would have lost chunk 0 and transcribed nothing. Caveat on reading these rows: `firstFinalMs` clustered at 5122/5225/5165 ms across 18/22/15 s turns, which is a provider-side segment cap rather than anything about the speech — do not read it as "when the first words settled". **Socket-kill leg run 2026-08-18 (prod) — FAILED, four more defects, fixed the same day.** Killing the uplink mid-utterance and going quiet lost the turn entirely; killing it and continuing submitted a *prefix* of the sentence as though it were the whole turn, and the prospect answered that; and the first word was still being eaten on every turn. Causes: `finalize()` resolved a bare string, so the four ways a stream can be cut short were indistinguishable from the one that means the provider flushed (now `{ text, complete }`, and only `complete` may be submitted); a dropped connection leaves a WebSocket `OPEN` with frames piling up in `bufferedAmount`, which nothing watched (now failed past 128 kB); the fallback `POST /ai/transcribe` was fire-once (now waits for `online`, then retries a network-level failure twice); and in `auto` mode capture only began when barge-in fired, six frames above an RMS floor a soft onset never clears — the 2026-08-10 persistent-mic change had addressed a smaller term and left this one, so **every auto-mode transcript to date opens late**. Capture is now armed when the turn becomes the rep's and committed when barge-in fires, with the pre-roll replayed chunk 0 first. Cover: 8 frontend tests across `useSttStream`, `useAudioRecorder.stt`, `useBargeIn` (new) and `useStreamingTurn.errors`. **Still owed:** the re-run of this row on the fixed build — transcript accuracy in en/de/ru/uk (not judgeable before this fix), socket-kill behaviour re-tested, and every latency figure. Note the earlier recipe conflated two failures: DevTools Offline kills HTTP too, where a real socket death (proxy, LB) leaves the fallback path working — test both. `C6a` executes [`F1`](roadmap.md#longer-horizon-backlog) |
| P2-C6b | Web Speech removed | Cross-browser + data validation | Full call on Chrome, Safari **and Firefox**; grep the network log | All three produce a transcript; **zero** requests to `/ai/transcribe`; `useBargeIn` still arms without `SpeechRecognition` | ⬜ | | | `C6b`. Firefox is new coverage — it has never had working transcription |
| P2-C6c | Endpointing + keyterms tuned | Latency benchmark + manual | Sweep `AI_DEEPGRAM_ENDPOINTING_MS` (300 → 700 → 1000, env + `pm2 reload`, no deploy); read `speechFinalCount` / `speechAfterFinalMs` over n ≥ 20 turns per value; then a call with persona/product proper nouns, and one mixing English words into de/ru with `AI_DEEPGRAM_MULTILINGUAL` on and off | End-of-speech → transcript ≤ 400 ms **with no increase in mid-sentence cut-offs** (guard the opposite failure, as `P2-C1c` does); keyterms measurably improve name/company accuracy | ⬜ | | | `C6c`. Keyterm Prompting is supported in ru/uk. **Baseline measured 2026-08-10, n = 16 prod turns at `endpointing=300`: 14 turns would have been cut, 39 % of all speech (157 s of 400 s) arrived after endpointing declared the turn over — so `C6b` is a NO-GO until this figure comes down.** The rate is collected in shadow, so it accumulates from ordinary calls; nothing acts on it while the 1200 ms detector still ends turns |
| P2-B8 | Cache-friendly prompt prefix | Latency benchmark + A/B evaluation | Confirm cached-token counts rise from ~0 (`M2`); split into the **four** blocks by change frequency (static rules → matrix → personality → identity); then TTFT p50 over n ≥ 20 turns before/after, same model/scenario/time-of-day; then a full harness scorecard | cache reads observed **or the task is closed**; TTFT p50 improves; 0 breaks, 0 warmth-flat, 0 leakage vs the 06-01 baseline, persona identity intact | ⬜ | | | [`B8`](roadmap.md#b8--the-chat-system-prompt-is-not-cache-prefix-friendly). **`M2` gate RETURNED A RE-SCOPE 2026-08-05, not a go.** Cache A is already automatic (93–98 % of input) and cache B is 0 % on a novel prefix / ~100 % on a repeated one, and the default persona repeats ([§7.5](measurements.md#75-m2--cached-and-reasoning-tokens-measured-2026-08-05)). The acceptance criterion "cache reads observed or the task is closed" is therefore **already satisfied without building anything** — do not run this row as written. It is now gated on **`M8`** (share of production calls with a novel prefix); if that share is small, `B8` closes. Still gated on `B10` (cache support is engine-dependent); contract ships first. **`R8` no longer blocks — resolved 2026-08-04.** Prompt is 4382–6742 tokens rendered, not the 2560 first recorded |
| P2-C1e | Filler toggle | Integration + data validation | Absent key → filler seeds as today; `features.trainFillers: false` → start a call and count `GET /ai/filler`; flip it on a staging **and** a prod test tenant | Default-on when the key is absent; **zero** filler requests and no seeded slot when off; the call still runs end to end | ⬜ | | | [`C1e`](roadmap.md#c1e--the-filler-has-no-off-switch-so-no-clean-latency-figure-exists). The instrument `P3-E2E` depends on |
| P2-C1c | Filler covers the gap | Integration + latency benchmark | Instrument `fillerEndedAt` → `firstRealAudioAt`, n ≥ 10 turns | p50 uncovered gap ≤ 200 ms, **and** `fillerEndedAt ≤ firstRealAudioAt` on every turn (never overruns the reply) | ⬜ | | | [`C1c`](roadmap.md#c1c--the-filler-covers-a-fifth-to-a-third-of-the-silence-it-masks). Sequence after `B8`/`C6` |
| P2-D3 | Text and audio in step | Integration + manual | Instrument `textShownAt` / `audioStartedAt` per sentence; re-run `pipeline-probe.js` in **mid-call** mode. Also cover the two failure paths: a TTS slot that errors or falls back must still render its sentence (timeout path), and with the transcript toggle **off** the rep's own interim must still appear | \|lead\| ≤ 150 ms at p50; no sentence unrendered when audio fails | ⬜ | | | [`D3`](roadmap.md#d3--prospect-text-renders-before-its-audio). Product decision made 2026-08-05 (`D3·mode`): reveal in step **plus** a visibility toggle |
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
| P3-F1 | Browser→gateway audio uplink | Latency benchmark | Measure audio-chunk send → gateway receipt over the WebSocket, and rep-speech-end → transcript available | uplink adds no measurable latency over the current multipart POST; provider keys never leave the gateway | ◐ **BUILT** | Artem + agent | 2026-08-06 | Transport shipped with `C6a` (`GET /ai/transcribe/stream`). The key-containment half is structural and holds: the browser opens a socket to the gateway and the provider key is read server-side, so nothing to measure. The latency half needs the live endpoint — `rep-speech-end → transcript` is recorded per turn as `usage_events.metadata.speechFinalLagMs`, so it needs a traffic window rather than a bespoke probe. (Through 2026-08-07 the field was `speechFinalMs` and measured wall clock from session start, which is a speaker's pauses, not latency; do not use rows written before that date.) | **Executed by `C6a`** — see `P2-C6a`. Expected reworded 2026-08-04: the old wording ("fallback/non-Chrome no longer pays upload latency") assumed a Web-Speech-primary split that `C6b` removes |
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
| P3-B10 | Brain engine bake-off | A/B evaluation + latency benchmark | Per candidate: point `AI_TEXT_PROVIDER=openai-compatible` at its base URL on staging (no code change), run the **full harness matrix in all four languages**, `pipeline-probe.js` in mid-call mode for TTFT p50/p95, and cost per 20-turn call from `usage_events` | A candidate wins only on all three axes: **time to first *answer* token** materially better than 1380 ms p50, scorecard at or above the 06-01 baseline **including ru/uk**, and cost inside the ≤ $0.15 per-call budget | ⬜ | | | [`B10`](roadmap.md#b10--choose-the-train-brain-engine), closes `M7`. **Run `C7` first** — it may settle this without a migration. Record first-*answer*-token, not first token: reasoning output is unspeakable dead air. If routing through OpenRouter, pin `only:` + `allow_fallbacks:false` — its default routing sorts by price and lands on the slowest host. `gpt-oss-120b` is **dropped** (no `reasoning_effort: none`; 1.66 s first-answer-token on Cerebras); `gemma-4-31b` is research-only — preview status |
| P3-E2E | End-to-end latency, clean | Latency benchmark | **Set `features.trainFillers: false`** on the test tenant (`C1e`), then voice-to-voice over a real call, n ≥ 10 turns. Record filler-off **and** filler-on so `C1c`'s target can be re-derived | ~0.8–1.2 s band, measured as real dead air rather than filler coverage | ⬜ | | | This is the clean measurement the whole latency wave is judged by. **Blocked on `C1e`.** Do **not** run it on `AI_TEXT_PROVIDER=mock` — that erases the LLM term, which is the largest one |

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
