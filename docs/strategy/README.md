# Service Quality Strategy — Train (Call Simulator) & AI Core

**Scope:** the voice loop — STT, chat, TTS, transport, audio quality, prospect realism, resilience.
**Last consolidated:** 2026-08-01.

> **Where work stopped:** Phase D Wave 1 (the three call-breaking defects) is merged to `main`.
> **Wave 2 — the latency and dead-air work — is under way.** `M2` is **answered** (2026-08-05) and its
> instrumentation is live in production; it confirmed `C7` and re-scoped `B8` down to `low`.
> **`C7` shipped 2026-08-05 and passed** — TTFT p50 2 816 → 1 028 ms, turn failures 25 % → 0 %.
> **`C6` is in progress:** `C6a` (Deepgram adapter + browser→gateway audio uplink) shipped to
> **production on 2026-08-10** (PR #75) after four uplink defects found by live calls on 08-07 and
> 08-10. First prod call: 3 of 3 turns streamed, end-of-speech → transcript **80–223 ms** against a
> 400 ms target. **The win is not banked yet** — the 1200 ms silence detector and Web Speech are
> still in the path, so the rep feels almost none of this until `C6b` removes them.
> **`C6b` is a NO-GO at the current settings:** shadow telemetry over 16 prod turns shows provider
> endpointing would have cut 14 of them, with 39 % of all speech arriving after it called the turn
> over. `C6c` now starts by raising `endpointing`, not by tuning around it.
> See [roadmap.md](roadmap.md#wave-2--the-latency-and-the-dead-air).

---

## 0. Where the service stands

Written so this folder can be read cold.

**Audio transport is solved and is no longer the bottleneck.** Cartesia HD serves a sentence in
**~155 ms** measured from a real browser in production — four to eight times faster than the OpenAI
engine it replaced. Streaming and whole-clip REST are indistinguishable at per-sentence granularity.

**The bottleneck is the language model and speech-to-text.** Chat time-to-first-token is
**1.6–2.2 s**, roughly an order of magnitude above TTS TTFB. Before that, auto mode waits **1200 ms of
silence** to decide the rep has finished, and on the fallback path STT costs a further **810 ms fixed
+ 26.6 ms per second of audio** — all dead time, because nothing overlaps any of it. End to end, from
the rep falling silent to the prospect being audible: **≈ 3.9 s** on a 5 s utterance, **≈ 6.1 s** on a
45 s one. Everything a user calls "slow" lives there. Numbers and provenance:
[measurements.md](measurements.md).

> **Two corrections landed 2026-08-04, both of which had been shaping decisions.** The chain above was
> recorded as 2.7–4.9 s — the 1200 ms endpointing wait fell between two definitions and was counted by
> nobody. And `reasoning_effort` is never sent on the Train path (`C7`), so the standing conclusion
> that chat TTFT is "a provider-side floor with no gateway lever left" is withdrawn pending one
> measurement. Separately: the STT figures describe the **fallback** path — Web Speech is primary
> today, so a Chrome turn pays ≈ 0 for transcription and nothing records which source served a turn.
>
> **That measurement came back on 2026-08-05 and the floor is disproved.**
> [§7.5](measurements.md#75-m2--cached-and-reasoning-tokens-measured-2026-08-05): **62–74 % of every
> mid-call completion is reasoning** — text that cannot be spoken, streamed or shown. The dominant
> term in the chain is a parameter nobody set.

> **A live regression was found and fixed the same day, 2026-08-05.** Chat TTFT had tripled between
> 07-31 and 08-03 (p50 1 523 → 3 912 ms) and **25 % of Train turns were returning nothing at all**,
> missing the 5 000 ms TTFB budget, which is not retried by design — a real user's call on 08-03 lost
> its first turn to it. What *started* the drift is not settled (see §4.4: the prompt release is ruled
> out, but a near-exhausted OpenAI account and a vendor-side reasoning change both remain open). What
> is settled is that **hidden reasoning was the mechanism**: `C7` pinned it and TTFT went p50
> **1 028 ms**, failures **0 %**, output tokens −75 %
> ([§4.4](measurements.md#44-the-c7-before-baseline--and-a-live-ttft-regression-2026-08-05),
> [§4.5](measurements.md#45-c7-after--reasoning-pinned-to-none-2026-08-05)). The harness scorecard is
> still owed before `P2-C7` can be signed off.

**STT is moving to Deepgram Nova-3 streaming and Web Speech is being removed** (owner decision,
2026-08-04) — one measured path instead of two unmeasurable ones, and provider-side endpointing that
retires the 1200 ms wait. **The brain engine is under review** (`B10`) — but the 2026-08-04 deep
research reversed its shortlist. Measured on the metric that matters here, **time to first *answer*
token**, no open-weight candidate beats what we already run: `gpt-oss-120b` cannot disable
chain-of-thought and reaches its first answer token at 1.66 s even on Cerebras, against our 1380 ms.
The first move is therefore `C7` — `gpt-5.6-luna` supports `reasoning_effort: 'none'` — which may
settle `B10` without a migration at all.

**Three ways a call could break outright were fixed on 2026-08-01** (Wave 1: `E8` credential
hygiene, `E6` streaming fallback, `E7` idle clock) and verified live on staging. **Two audible
defects remain**: the filler covers roughly a fifth to a third of the silence it exists to mask
(`C1c`), and prospect text appears on screen 0.4–1.5 s before the voice says it (`D3`). Both are
Wave 2.

**Two things are unmeasurable today.** Call completions almost never land, so abandoned rate, call
duration, mode split and barge-in rate cannot be counted (`E10`). And the HD concurrency cap is set
to 15 — the Cartesia Scale figure — while the production key is free-tier (`E11`).

---

## 1. The folder

Six documents and a folder of evidence. Nothing else belongs here.

| File | What it is | Read it when |
|---|---|---|
| **README.md** | You are here — current state, the map, the delivery log | Orienting |
| [AGENTS.md](AGENTS.md) | Mandatory workflow, guardrails, Definition of Done, numbering | **Before touching code or tests for this initiative** |
| [roadmap.md](roadmap.md) | Decisions already made, and every open item with evidence, size and sequence | Picking up work |
| [measurements.md](measurements.md) | Every recorded number, with `n` and date — the "before" for any comparison | Making or checking a latency/quality claim |
| [operations.md](operations.md) | Live/operator procedures: engine config, assets, caps, direct SQL | Running something against staging or prod |
| [testing-and-acceptance.md](testing-and-acceptance.md) | Test register: one row per test ID, filled in place; phase sign-off | Recording a test result |
| [test-reports/](test-reports/README.md) | One file per run/benchmark — the raw evidence behind every number | Reproducing or auditing a figure |

**The split that matters:** `roadmap.md` says *what to do and why*, `measurements.md` says *what is
true*, `testing-and-acceptance.md` says *what was verified*, `test-reports/` holds *the raw run*.
A number lives in exactly one place and is linked from the others.

---

## 2. What shipped, and when

The factual delivery record. Every row is backed by a merged commit, a test report, or both.

| Date | What shipped | Evidence |
|---|---|---|
| 2026-06-?? | **Phase 0 — latency instrumentation.** Per-stage timings in `usage_events.metadata`, `latency_stats(days)` SQL function, superadmin Latency tab | commit `8294e9c` |
| 2026-06-01 | **Behaviour baseline, 90 calls.** 8 cooperative/host breaks + 3 fake-call breaks; 74/90 warmth-flat (later root-caused to a parser bug, not the prompt) | [report](test-reports/2026-06-01-phase1.5-behavior-stress-test-report.md) |
| 2026-06-17 | **Phase 1 — quick wins (code).** `gpt-4o-mini-tts` + tone instructions, `gpt-4o-mini-transcribe`, hot-path caches (user/tenant/prompts/keys), warmth note moved out of the byte-stable system prompt, `warmthParsed` telemetry, explicit mic constraints in both `getUserMedia` sites | Phase-1 rows in [testing-and-acceptance.md](testing-and-acceptance.md#phase-1) |
| 2026-07-16 | **First measured TTS baseline** (74 probes, live). Killed the ≤ 300 ms TTFB target as physically unreachable on request/response HTTP; promoted filler masking to the primary latency lever | [report](test-reports/2026-07-16-phase1.5-stress-test-report.md) |
| 2026-07-16 | **Phase 1 closed.** The "~2 s voice-to-voice" goal was **not** met — measured ≈ 3.8 s, both remaining segments provider-side floors | close-out notes in [testing-and-acceptance.md](testing-and-acceptance.md#phase-1) |
| 2026-07-18 | **Phase 2 — perceived latency + resilience.** Filler as slot 0 (turn-submit → first sound ≈ 17 ms), A4 gateway TTS cache (LRU 50 MB / 6 h), chat retry-once + TTFB/total budgets, `bargeInCount` instrumentation | [report](test-reports/2026-07-18-phase2-resilience-report.md) |
| 2026-07-19 | **Two long-standing defects root-caused.** Warmth-flat was a gateway regex dropping `+N` (fixed `8ffdaca`); the chat "502s" were a legacy user-owned key returning 401, now typed `AI_PROVIDER_AUTH_FAILED` | [report §Resolution](test-reports/2026-07-19-phase2-stress-test-report.md) |
| 2026-07-19 | **Phase-0 baselines locked** (7 d prod) and the `train-eval` skill adopted as the official eval harness; `B1b` model A/B closed as superseded | [measurements.md](measurements.md#1-locked-baselines-2026-07-19) |
| 2026-07-27 | **Cartesia Phase A — REST(MP3) drop-in.** Latency gate **PASS**: staging client p50 313 ms vs 1246 baseline (~4×), 24/24 clean | [report](test-reports/2026-07-27-phase3-latency-benchmark-report.md) |
| 2026-07-28 | **Phase B + B+.** Per-tenant Cartesia credentials (migration `0004`), OpenAI fallback, persona→voiceId map by gender × language, `marin`/`cedar` Standard voices, `persona.gender` + setup UI | merged in PR #48 |
| 2026-07-29/30 | **Opener identity.** Pre-recorded openers per (language × gender) with fixed native names, warmth-keyed filler bank; both asset packs generated and committed for cartesia + openai | `openers.ts`, `gateway/assets/` |
| 2026-07-31 | **Phase C — WebSocket streaming TTS.** `POST /ai/tts/stream` relaying raw PCM from a persistent per-key Cartesia WS; Web-Audio scheduler on the client. Ships **dark** behind two flags | PR #48 |
| 2026-07-31 | **Phase E — HD-channel admission control + idle lifecycle.** Advisory-locked reservation, engine pinned per call and resolved server-side, 30 s heartbeat + 90 s TTL reclaim, idle nudge/sign-off in en/de/ru/uk (migration `0005`) | PR #48 |
| 2026-07-31 | **Cartesia live in production**, prod and staging both on `AI_TTS_PROVIDER=cartesia` | PR #48 merged |
| 2026-07-31 | **Phase D go/no-go run.** Verdict **NO-GO** on browser-direct streaming; seven defects found | [report](test-reports/2026-07-31-phase1.5-stress-test-report.md) |
| 2026-08-01 | **Wave 1 — the three call-breaking defects.** `E8` (trim + verify + redact + fallback alert), `E6` (socket-constructor throw wrapped as `AiProviderError`), `E7` (idle clock held while the rep speaks). 126 gateway + 68 frontend tests; all three verified live on staging | PR #64, rows `P3-E6`/`P3-E7`/`P3-E8` |
| 2026-08-01 | **Measurement probes promoted into the harness.** `tts-matrix.js`, `pipeline-probe.js` (+ mid-call mode), new `stt-sweep.js` in `.agents/skills/train-eval/scripts/` | `B5c` items 1–3 |
| 2026-08-01 | **M1, M5, M6 answered.** STT cost model, call-completion counts, and the exact blast radius of the `E8` outage | [measurements.md](measurements.md) |
| 2026-07-19 | **`B6.7` — `interpolate()` warns on unresolved tokens.** *Logged retroactively 2026-08-04*; it was shipped and covered by tests but never entered here, which is why `B6.7` read as open work for two weeks | `6ff9752`, PR #37; `gateway/test/interpolate.test.ts` |
| 2026-07-29 | **Sequence generation grounded in the real prompts.** `routes/ai/sequences.ts` stopped building its prompts in TypeScript and now reads `sequences_system` / `sequences_user_template` at request time. *Logged retroactively 2026-08-04* — this is the change that made the "dead code" claim in `R8` false | `a5ccf31` |
| 2026-08-04 | **Mock text adapter.** `AI_TEXT_PROVIDER=mock` answers from a fixture, refused when `NODE_ENV=production`; makes the Generate loop testable without a provider call. **Not valid for latency work** | `5eea6f0`, `config.ts` |
| 2026-08-04 | **Evidence corrections + Deepgram decision recorded.** The dead-air chain gained its missing 1200 ms endpointing term (2.7–4.9 s → 3.9–6.1 s), the rendered prompt was recounted (2 560 → 4 382–6 742 tokens), `R8` closed, `C7`/`B9`/`C1e`/`B10`/`E12` filed, and the `B6` realism pack promoted to its own section | docs only |
| 2026-08-05 | **`E13` — Train gets its own text credential slot.** `openai-compatible-train` (migration `0018`) on the same Compatible adapter, so a model bake-off for email generation can no longer re-engine live calls. An empty slot inherits the shared credential, so it is inert until filled. Adds `metadata.credentialSlot` and a model/endpoint mismatch alarm — the two things whose absence let the 08-04 change go unnoticed. Keys modal regrouped by what each credential drives | [`E13`](roadmap.md#e13--train-has-no-provider-of-its-own-so-a-generate-experiment-silently-re-engines-live-calls), [operations §2.2](operations.md#22-train-has-its-own-text-credential--setting-it-up) |
| 2026-08-05 | **`C7` — reasoning pinned off on the Train turn.** `reasoningEffort` carried on `AiTextOptions` and applied in `generateText`/`streamText` on both adapters, opt-in so every other text call site is byte-identical; set only on the two Train routes, kill switch `AI_TRAIN_REASONING_EFFORT` (default `none`). **TTFT p50 2 816 → 1 028 ms, turn failures 25 % → 0 %, `tokensOut` −75 %, cost/turn −45 %**, quality 0 breaks / 0 warmth-flat. Recovered a live regression whose cause was an **upstream** rise in default reasoning | PR #72, [report](test-reports/2026-08-05-phase2-latency-benchmark-report.md), row `P2-C7` |
| 2026-08-05 | **`M2` instrumentation + answer.** `cachedTokensIn` / `reasoningTokens` read from `prompt_tokens_details` / `completion_tokens_details` in both text adapters and recorded on every `call_turn` row, non-stream and streaming. Measured same day on prod (n = 40): reasoning is **62–74 % of every mid-call completion** → `C7` confirmed; cache A automatic at 93–98 %, cache B 0 % novel / ~100 % repeated → **`B8` re-scoped to `low`** and re-gated on the new `M8` | PR #71, [§7.5](measurements.md#75-m2--cached-and-reasoning-tokens-measured-2026-08-05) |
| 2026-08-06 | **`C6a` — Deepgram adapter + the browser→gateway audio uplink (this is also `F1`).** `GET /ai/transcribe/stream` on the existing Fastify app via `@fastify/websocket`, so the upgrade request passes through `authPlugin`/`tenantPlugin` and Caddy needs no new block; `deepgram` as a fifth credential slot (migration `0019`) on an adapter serving both the prerecorded and the streaming seam. **Ships dark** behind `AI_STT_STREAMING_ENABLED` + `features.streamingStt`, so with either off the Train turn keeps MediaRecorder → `/ai/transcribe` unchanged. Adds `usage_events.metadata.sttSource` on **both** paths — the field whose absence is why [§1](measurements.md#1-locked-baselines-2026-07-19) has to call its own STT baseline "fallback path". No Deepgram account yet: the provider leg is verified end to end against `gateway/scripts/deepgram-stub.ts`, and every latency figure is still owed | [`C6`](roadmap.md#c6--stt-costs-08-s-flat-plus-27-ms-per-second-of-audio), rows `P2-C6a`/`P3-F1`, [operations §2.3](operations.md#23-streaming-stt--setting-it-up) |
| 2026-08-07 | **`C6a` uplink fixes — found by the first live call.** A Deepgram key went in and the branch went to staging; 2 of 3 turns transcribed **nothing** and fell back to `/ai/transcribe`, paying for each turn twice. Three defects, none reachable by the stub: the browser dropped chunk 0 — the **WebM EBML header** — to the socket handshake race, leaving Deepgram unable to decode the container; the half-close overtook MediaRecorder's final `dataavailable`, so the gateway discarded the end of every utterance; and `speechFinalMs` measured wall clock from session start, reporting a speaker's pause as latency. Fixed with **one ordered outbound queue** in `useSttStream` (audio and control frames share it), the half-close moved into `onstop`, and the metric recomputed against Deepgram's audio timeline as `speechFinalLagMs` beside an honest `firstFinalMs`. The stub now fails loudly on a missing EBML header. A re-run the same day took it to 5 of 6 turns with `speechFinalLagMs` at 10–425 ms, and exposed a **fourth** defect one hop later: the gateway dropped audio arriving while it resolved credentials, so the only turn to lose its first chunk was the only one whose lookup missed the 5-minute cache. Fixed with `PendingAudioRelay`, which holds an early `stop` too. **The general lessons: a stream handed to an async setup step must be held, never dropped — three layers needed the same buffer — and a fallback designed to be silent hides what it falls back from**, since only `sttSource`, added for another reason, made any of this visible | [`C6a`](roadmap.md#c6--stt-costs-08-s-flat-plus-27-ms-per-second-of-audio), row `P2-C6a`, [operations §2.3](operations.md#23-streaming-stt--setting-it-up) |
| 2026-08-09 | **`E14` — a failing Train turn showed the rep the browser's own error text, and transcription had no deadline.** A rep on prod saw **"Failed to fetch"** mid-call while the gateway logs for that session were clean end to end — every request 200/204, 6 transcriptions + 2 `call_turn` + 4 `tts_generated` tracked, no Caddy error, no restart. That is the whole tell: the string is the browser's own `TypeError`, and it reached the screen because `useStreamingTurn` set the session error to `err.message` and `ActiveCallScreen` rendered anything that was not the literal `'session.noSpeech'` verbatim. The turn was exposed to it because `aiApi.transcribe()` was the **only** Train call taking no `AbortSignal` — `tts`, `ttsFetch`, `ttsStream` and `chatStream` all did — so an aborted turn (that session recorded `bargeInCount: 3`) left its upload running and could not recognise the eventual failure as its own abort. Fixed by threading the signal, making every value reaching `setSessionError` an i18n key (`session.networkError` for a `TypeError`, `session.turnFailed` otherwise, real message to the console), and translating any `session.*` value rather than special-casing one. The same investigation found `POST /ai/transcribe` awaiting the provider with **no timeout on either adapter**, so `AI_STT_TIMEOUT_MS` (default 15 s) now bounds it and raises `AI_PROVIDER_TIMEOUT` — already **504 + a retry hint** rather than a flat 502. Scoped to the transcription seam on purpose: `chat.ts` re-reads timeouts downstream through `isProviderTimeout`, and reclassifying there would change which turns `chat-resilience` treats as fallback-worthy. **The lesson: a raw `err.message` on a user-facing surface is a latent i18n and support bug** — English-only, names internal routes, and the one time it fires is the one time nobody can read it; here it also cost an investigation, because the reported string appeared in no log at all | [`E14`](roadmap.md#e14--a-failing-train-turn-showed-the-rep-the-browsers-own-error-text-and-transcription-had-no-deadline), row `P2-E14` |
| 2026-08-10 | **`C6c` shadow telemetry, the mic held for the whole call, and keyterms.** Prod calls in all four languages exposed three things at once. **The false-cut rate now exists** (`speechFinalCount` / `speechAfterFinalMs`, class `FalseCutTally`) and its first reading is a **NO-GO for `C6b`**: 14 of 16 turns would have been cut, 39 % of all speech arrived after endpointing called the turn over. **The mic is now acquired once per call, not per turn** — `getUserMedia` on every turn cost 100–300 ms in which the rep was already talking, which is why prod transcripts opened mid-word ("Mean, firstly…", a Russian reply starting "3."); it predates `C6a` and was masked by Web Speech owning the transcript. **Keyterms** (persona name/title/company + product) now ride each socket as repeated `keyterm` parameters, and `AI_DEEPGRAM_MULTILINGUAL` makes `language=multi` available for reps who mix English into another language | [`C6c`](roadmap.md#c6--stt-costs-08-s-flat-plus-27-ms-per-second-of-audio), [operations §2.3](operations.md#23-streaming-stt--setting-it-up) |
| 2026-08-18 | **`C6a` transcript integrity — found by the first socket-kill test.** Running `P2-C6a`'s "kill the socket mid-utterance" leg against prod produced three reports and four defects. The serious one: **a truncated transcript was submitted as the whole turn.** `finalize()` resolved a bare string, but `settle()` is reached from five places and only the gateway's `done` frame means the provider flushed — so a stream cut mid-sentence handed up a *prefix*, `useStreamingTurn` gave it unconditional priority over the recorded blob, and the prospect answered half a sentence with nothing in the UI or telemetry to say so. It now resolves `{ text, complete }`. Alongside it: a dropped connection leaves a WebSocket `OPEN` with frames piling up in `bufferedAmount`, which nothing watched; the fallback `POST /ai/transcribe` was fire-once, so a three-second connectivity drop lost the turn outright. And **the 2026-08-10 first-word fix was a misdiagnosis** — the persistent mic addressed `getUserMedia` latency, but in `auto` mode capture only began when barge-in fired, six frames above an RMS floor a soft onset never clears, so every auto-mode transcript to date opens late. Capture is now armed when the turn becomes the rep's and committed when barge-in fires, pre-roll replayed chunk 0 first | [`C6a`](roadmap.md#c6--stt-costs-08-s-flat-plus-27-ms-per-second-of-audio), [`P2-C6a`](testing-and-acceptance.md) |
| 2026-08-18 | **`M8` answered — and it reverses the `B8` re-scope.** The measurement as filed was unrunnable: it counted `turnIndex = 0` rows, and the pre-recorded opener means production emits **none**, so the 10 rows the roadmap was waiting on were the 08-05 harness run, not traffic. Re-cut against `turnIndex = 1` (n = 18 calls, 64 turns): **17 of 18 production calls open with `cachedTokensIn = 0`, and 88.9 % carry a prefix that differs from the same user's previous call.** Two independent readings — the provider's cache, and the users' own setup choices from `call_sessions` — agree. The 08-05 assumption that production repeats the default persona is **withdrawn**: the persona *is* the prospect, and one internal user ran 4 calls in one language with 4 different personas. **`B8` returns a build, not a close** — a `chat_system.md` reorder in `sdr_rp_prompts`, worth ~2 436 cached tokens of turn-1 prefill, gated on the scorecard rather than the token count because it moves the identity assertion to the end of the prompt | [§7.6](measurements.md#76-m8--the-share-of-production-calls-with-a-novel-prefix-measured-2026-08-18), rows `M8`/`P2-B8`; docs only |
| 2026-08-04 | **`B10` deep research — shortlist reversed.** [§11](measurements.md#11-brain-engine-candidates-b10) rebuilt around **time to first *answer* token**: `gpt-oss-120b` dropped (no `reasoning_effort: none`, 1.66 s on Cerebras vs our 1.38 s), `gemma-4-31b` kept research-only, `gemini-3.5-flash-lite` and `qwen3-30b-a3b-instruct-2507` added, cost shown to be settled (≈$0.011/call with `B8`), aggregator-vs-direct resolved as *OpenRouter for the bake-off, direct in production* | docs only — this change |
| 2026-08-20 | **Call resume retired — which is what let `E10` and `P3-E7`'s accepted leak both close.** Resuming a call the other side hung up on has no counterpart in a real conversation, so the resume banner becomes an offer to build the coach report the rep never reached, or delete the call. The removal is also the unlock: `hd-channels.service.ts` said outright that `status` is never rewritten **because** resume needed stale `active` rows to survive, so nothing had ever deleted a call session and every practice transcript accumulated forever. Three things follow. **`E10`:** there was no `beforeunload`, `pagehide` or beacon anywhere, so a closed tab could never reach `/ai/call-session/complete` — the one branch of that hypothesis the code actually supports; a `pagehide` beacon now emits the completion and frees the HD channel at once instead of at the 90 s TTL. **`P3-E7`:** in `walkie` the mic stays open until a second tap, so a forgotten tab fed the idle clock `repSpeaking: true` forever — the only unbounded channel hold in the system; `AI_IDLE_MAX_OPEN_MIC_MS` (180 s) bounds it without touching the talk-for-a-minute guarantee that row signed off. **Retention:** abandoned and completed drafts expire after 24 h, swept from `aggregate_usage_hourly()` — `pg_cron` is gone and `sdr-usage-aggregate@.timer` already runs on both databases, so the rule ships with the migration rather than needing a systemd unit installed by hand on two servers. A follow-up hardened the beacon's `text/plain` parser: Fastify accepts that type everywhere by default but hands the handler a *string* every schema rejects, so a parent-scoped parser would have promoted `PUT /ai/call-session` from a harmless 400 to writable without a preflight. **Nothing here is verified outside jsdom and a local Postgres** — the beacon has never left a real browser, and both `E10` legs stay open | [`E10`](roadmap.md#e10--call-completions-almost-never-land), rows `P3-E3`/`P3-E7`/`P3-E10`, migration `0022` |
| 2026-09-22 | **Realtime removed from Train; the live coach rebuilt on the default lane.** `POST /ai/realtime-session`, `features.realtimeTrain` (migration `0025`), four `AI_REALTIME_*` vars and ~550 lines of lane-switching gone; Train is STT → LLM → TTS, full stop. The in-call hints that rode the lane are now `POST /ai/coach-hint`, server-throttled and visible beside the phone instead of three gates deep — the placement is why the feature went a quarter unseen. Realtime stays as the voice assistant's transport, documented for the first time | decision row in [roadmap.md](roadmap.md#decisions-already-made), rows `P3-F4a`/`P3-F4b` |
| 2026-09-24 | **Decision layer and A/B switches filed.** TypeSafe's Jev — a typed, calibrated decision model in early access since 09-15 — reviewed against Train: `B12a`–`B12d` (shadow labels → coach hints by category → turn director → coach-report facts) filed behind a new gate, `M9` (ru/uk accuracy and latency from the EU host, neither published), with `R11` for the vendor risk. **Owner decision `E15·ab`:** Jev-driven behaviour and the filler bank must be A/B-switchable per call — filed as `E15`, which also re-scopes `C1e` to one knob, `experiments.fillers`. `A9` filed after a code read showed live replies never follow warmth and Cartesia documents emotion as English-only, so the persona emotion sent for de/ru/uk is most likely inert. `C6` gains a semantic end-of-turn lever; `F7` gains the duplex note and the uk gap in LiveKit's turn detector. The missing `P3-A7` register row was added | [roadmap](roadmap.md#the-decision-layer--b12-jev-experimental), rows `P15-B12a`–`d`, `P3-E15`, `P3-A9`, `P3-A7`; docs only |
| 2026-09-24 | **`E15` step 1 — the filler bank becomes an A/B switch** (branch `feat/e15-filler-ab-switch`, not yet merged). `settings.experiments.fillers` (`"on"`/`"off"`, default `on`) is resolved at call start and pinned on `call_sessions.experiment_arms` (migration `0027`); the start response tells the client, which now waits for the reservation before prefetching — so an `off` call sends no filler request at all, and `C1d`'s double prefetch goes as a side effect. Turn, hint, completion and beacon rows gain `metadata.arms` and `metadata.callSessionId`, the first per-call key the usage log has had. Verified locally end to end; staging owed | [`E15`](roadmap.md#e15--ab-switches-for-jev-and-the-filler-bank-pinned-per-call), rows `P3-E15`/`P2-C1e`/`P2-C1d`, [operations §8](operations.md#8-ab-switches-e15) |
| 2026-10-23 | **`E15` filler switch gets a UI.** Super Admin → Tenants has a "Fillers (A/B)" column beside Train Prompts; it writes `settings.experiments.fillers` as `"on"`/`"off"` with the rest of the settings merged in, and shows only an exact `"off"` as off, matching `resolveExperimentArms`. The arm is still pinned per call, so a flip reaches the tenant's next call. Verified locally both ways against Postgres; `SuperAdminPage.test.tsx` pins the merged payload | [operations §8](operations.md#8-ab-switches-e15) |

### Explicitly not met, and closed as such

- **"Voice-to-voice ~2 s" (Phase 1).** Measured ≈ 3.8 s at the time; the remaining segments were
  provider floors, not gateway overhead. Superseded by the perceived-latency program and the engine swap.
- **"ttsTtfbMs ≤ 300 ms" on the OpenAI engine.** Physically unreachable on request/response HTTP with
  that engine. Replaced by an SLO on the incumbent and then made moot by Cartesia (~155 ms measured).
- **`B1b` model A/B.** Closed without running it: the 06-01 collapse modes do not reproduce on
  `gpt-5.6-luna`, and warmth-flat was a parser bug. Both triggers for the comparison were gone.

---

## 3. History of this folder

Consolidated on **2026-08-01** from 18 documents into the six above. The phase files
(`phase-0` … `phase-3`), the five Cartesia handoff/plan documents, the two runbooks, the TTS
strategy rework and the old strategy overview were **distilled, not discarded**: their decisions are
in [roadmap.md](roadmap.md), their numbers in [measurements.md](measurements.md), their live
procedures in [operations.md](operations.md), and their delivery record in the table above. The
originals remain in git history (`git log -- docs/strategy/`) if a deliberation needs re-reading.

**Test IDs, task IDs and phase numbers were not renumbered.** `P3-E8`, `C1c`, `B8` and the rest keep
the identifiers used in the committed reports and commit messages. "Phase 1.5 / 2 / 3" survives as a
grouping in [testing-and-acceptance.md](testing-and-acceptance.md) for exactly that reason; the
sequencing that matters now is the wave order in [roadmap.md](roadmap.md).
