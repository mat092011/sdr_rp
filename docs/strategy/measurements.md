# Measurements — the recorded numbers

> Part of the [Service Quality Strategy](README.md). This file holds **every figure the strategy
> relies on**, with its sample size, date and source. Nothing here is an estimate unless it says so.

**Rules for this file.**

1. Every figure carries **`n` and a date**. A number without them is not evidence.
2. A latency claim compares against a figure **in this file**, never against memory or a vendor page.
3. Small `n` is stated, not hidden. Most production probes are `n = 1` per cell — they are reference
   points, not locked baselines, and are labelled as such.
4. Re-measure whenever the Cartesia region, the gateway host region, the TTS model, the chat model or
   the prompt release changes. The decisions in [roadmap.md](roadmap.md#decisions-already-made) depend
   on these staying valid.
5. **Run artifacts are impermanent.** `.agents/skills/train-eval/runs/` is gitignored
   (`.gitignore:44`). Every number needed for a future comparison is inlined here on purpose — do not
   rely on a run directory still existing.

---

## 1. Locked baselines (2026-07-19)

Server-side, 7 days of production traffic, via `select * from latency_stats(7);`. These are the
**"before" column** for every latency claim. Locked on the post-Phase-1/2 stack — the original
`tts-1`/`whisper-1`/`gpt-4o-mini` "before" was never captured and no longer exists.

| Metric | p50 | p95 | n |
|---|---|---|---|
| `sttMs` (`gpt-4o-mini-transcribe`, fallback path) | 808 ms | 3292 ms | 174 |
| `llmTtfbMs` (`gpt-5.6-luna`, stream path) | 1380 ms | 2428 ms | 102 |
| `llmTotalMs` (`gpt-5.6-luna`) | 1505 ms | 2649 ms | 494 |
| `ttsTtfbMs` (`gpt-4o-mini-tts` + A4 cache, 11.9 % hits) | 871 ms | 1616 ms | 807 |

Non-voice reference points from the same query: email generation `aiMs` p50 5.0 s / p95 13.5 s
(n = 133); research `aiMs` p50 24.3 s (n = 2, web-search Responses call); coach `call_completed`
`aiMs` p50 2.4 s / p95 8.4 s (n = 11).

Recorded by Artem (SQL) + agent. Source: `latency_stats(7)` on prod.

---

## 2. TTS

### 2.1 TTFB by route and persona cell — production, 2026-07-31

The Phase D evidence. Measured **from a real browser** (probes run in-page via `agent-browser`), so
every figure includes the browser→gateway leg. EU gateway (Hetzner hel1) → Cartesia US. Identical
text per cell with a unique per-(cell, route) suffix so no cache hit can flatter a number; requests
back-to-back at 400 ms pacing, so the WebSocket is warm after the first cell. **n = 1 per cell.**

| Cell | REST `/ai/tts` | Streaming `/ai/tts/stream` | Streaming content-type |
|---|---|---|---|
| en male | 211 ms | 583 ms ← cold socket | `audio/pcm` |
| en female | 147 ms | 136 ms | `audio/pcm` |
| de male | 142 ms | 206 ms | `audio/pcm` |
| de female | 151 ms | 124 ms | `audio/pcm` |
| ru male | 185 ms | 193 ms | `audio/pcm` |
| uk male | 159 ms | 136 ms | `audio/pcm` |
| **HD median, all cells** | **155 ms** | **164.5 ms** | — |
| **HD median, warm only** (en male dropped, n = 5) | **151 ms** | **136 ms** | — |
| ru female (`noHdVoice`) | 1008 ms | 752 ms | `audio/mpeg` |
| uk female (`noHdVoice`) | 695 ms | 919 ms | `audio/mpeg` |

**Quote the warm-only row for any route-vs-route comparison, and the all-cells row for "what does a
call actually pay".** Mixing them produced a wrong conclusion once already: an early reading of this
table compared an all-cells streaming median (which contains the 583 ms cold socket, itself a fixable
defect — `C5`) against a warm REST median and concluded streaming was slower. At `n = 1` per cell all
of these differences are inside noise. **The honest reading is that the two routes are
indistinguishable**, and the [Phase D NO-GO](roadmap.md#decisions-already-made) rests on the absolute
figure, not on a route comparison.

Source: [2026-07-31 report](test-reports/2026-07-31-phase1.5-stress-test-report.md), harness
`tts-matrix.js`.

### 2.2 Prior TTS baselines, for context

| When | What | Client-observed | Server-side | n |
|---|---|---|---|---|
| 2026-07-16 | OpenAI `gpt-4o-mini-tts`, prod | p50 1246 / p95 1948 ms | p50 1006 / p95 1628 ms | 74 client, 81 server |
| 2026-07-27 | Cartesia REST(MP3), staging, EN | **p50 313 / p95 527 ms warm** (n = 23 of 24 — the first call paid a 1194 ms cold start) | p50 95 / p95 399 ms | 24 client, 25 server |
| 2026-07-31 | Cartesia HD, prod, all cells | p50 155 ms (REST) | — | 6 |

The 07-16 figures are the baseline the whole TTS workstream was re-planned around: TTFB was a
**provider generation floor**, independent of text length and request shape, with only ~240 ms
attributable to network and browser. Sources:
[07-16 report](test-reports/2026-07-16-phase1.5-stress-test-report.md),
[07-27 report](test-reports/2026-07-27-phase3-latency-benchmark-report.md).

### 2.3 TTS cache (A4)

| Measurement | Value | When |
|---|---|---|
| Production hit rate | **11.9 %** (96 / 807 over 7 d) | 2026-07-19 |
| Miss → hit latency, local, byte-identical output | 821 ms → **7–12 ms** | 2026-07-18 |

LRU 50 MB / TTL 6 h (`AI_TTS_CACHE_*`); key includes text, voice, instructions, model, provider and
format. A toned request is a distinct key.

---

## 3. Speech-to-text

### 3.1 Cost model — measured 2026-08-01 (M1)

Staging, `stt-sweep.js`, Cartesia-generated clips replayed into `/ai/transcribe`, **n = 5 per
length**. Nominal lengths were a word-count estimate; real audio duration is derived from bytes at the
configured 128 kbps and cross-checked against the gateway's own `durationSeconds` metadata.

| Real audio | MB | Client p50 | Server p50 (`sttMs`) | Upload leg |
|---|---|---|---|---|
| 3.4 s | 0.05 | 994 ms | 763 ms | 231 ms |
| 12.0 s | 0.19 | 1065 ms | 754 ms | 311 ms |
| 21.9 s | 0.35 | 1262 ms | 943 ms | 319 ms |
| 32.9 s | 0.53 | 1785 ms | 1249 ms | 536 ms |

Least-squares fits over the medians:

| Leg | Fixed | Per second of audio |
|---|---|---|
| **Client-observed (what the rep waits)** | **810 ms** | **26.6 ms** |
| Server-side, provider only | 628 ms | 17.1 ms |
| Upload, browser → gateway | 182 ms | 9.5 ms |

**The fixed cost is the larger term at real utterance lengths.** Nine times the audio only doubles
the wait (≈ 940 ms at 5 s vs ≈ 2010 ms at 45 s). The operator's report that long phrases take much
longer is confirmed in direction but not in magnitude — sizing `C6` as "long phrases are slow" would
chase the smaller half, and 628 ms of the 810 ms intercept is provider-side, not upload.

---

## 4. The perceived-latency chain

### 4.1 From the chat request — production, 2026-07-31

Measured on the real routes (`/ai/chat/stream`, then the TTS route). **n = 1 per row.**

| Run | First token (text visible) | First sentence complete | TTS TTFB | First audio | **Text lead** |
|---|---|---|---|---|---|
| stream, healthy engine | 1612 ms | 1613 ms | 418 ms | 2031 ms | **419 ms** |
| stream, healthy engine | 2202 ms | 2204 ms | 645 ms | 2849 ms | **647 ms** |

All rows opened with a 4-token first sentence, so the text-lead figures are a **best case**; the gap
grows with first-sentence length, and mid-call first sentences in the same run's transcripts ran
47–94 characters.

> **Two rows from this run are deliberately excluded.** They were measured while the production
> credential still carried a trailing space (`E8`), so their TTS leg is the OpenAI fallback and the
> streaming row is the `E6` 500. For the record they read: REST/broken-key first token 1712 ms → first
> audio 3192 ms (text lead 1480 ms); stream/broken-key first token 1919 ms → HTTP 500. **Never
> compare against them** — they measure an outage, not a pipeline.

**Chat time-to-first-token is 1612–2202 ms — roughly an order of magnitude above TTS TTFB.** It is
the single largest term and it is not an audio problem.

### 4.2 The full chain, including STT

`§4.1` starts at the chat request. A real turn pays STT first. Combining it with the M1 fit above,
from the moment the rep stops speaking to the moment the prospect is audible:

| Term | 5 s utterance | 45 s utterance |
|---|---|---|
| STT (client-observed, §3.1) | ~940 ms | ~2010 ms |
| Chat time-to-first-token (§4.1) | 1612 ms | 2202 ms |
| First sentence complete + TTS TTFB (§2.1, §4.1) | ~150 ms | ~650 ms |
| **Total dead air** | **≈ 2.7 s** | **≈ 4.9 s** |

Chat TTFT is still the largest term, but **STT is 25–40 % of the chain and 100 % dead time** —
nothing overlaps it today.

### 4.3 Perceived first sound (filler on)

| Measurement | Value | n | When |
|---|---|---|---|
| Turn-submit → first audible sound, local instrumented turn | **≈ 17 ms** (filler) | 1 | 2026-07-18 |
| Same, before the filler existed | ≈ 3.8 s | — | 2026-07-16 |

Production confirmation of the 17 ms figure has not been taken.

---

## 5. Filler coverage

| Quantity | Value | Source |
|---|---|---|
| Filler clip duration (en male, 9 clips) | 0.696 – 1.104 s (median 0.768 s) | `ffprobe` on `gateway/assets/fillers/cartesia/en/male/*.mp3` |
| Hard cap on filler playback | 1200 ms — **never binds**, the longest clip is 1.104 s | `FILLER_MAX_MS`, `frontend/src/features/train/useTtsQueue.ts:23` |
| Gap it must mask (full chain, §4.2) | 2.7 – 4.9 s | derived |
| **Uncovered silence after the filler ends** | **≈ 1.6 – 4.2 s** | derived |

The filler is seeded in `runStream` **before** transcription
(`frontend/src/features/train/useStreamingTurn.ts:97`), so it is already meant to cover the whole
chain — STT, LLM TTFB and TTS TTFB — not just the part after the chat request. It covers roughly
**a fifth to a third** of it.

> Two corrections are baked into the table above, both worth knowing before proposing a fix. An
> earlier reading derived the gap from the 1200 ms cap rather than from real clip durations, which
> understated it by 35–50 %; and an earlier version measured from the chat request, which excluded
> STT entirely. **Any fix phrased as "stop `FILLER_MAX_MS` truncating the clip" is a non-fix — it
> truncates nothing.**

---

## 6. Asset loudness

`ffmpeg -filter:a volumedetect`, en male, 2026-07-31:

| Pack | mean_volume | max_volume |
|---|---|---|
| `fillers/cartesia/en/male/neutral-1.mp3` | −18.0 dB | −3.6 dB |
| `fillers/openai/en/male/neutral-1.mp3` | −25.9 dB | −13.1 dB |
| `openers/cartesia/en/male.mp3` | −18.5 dB | −2.0 dB |
| `openers/openai/en/male.mp3` | −23.6 dB | −6.0 dB |

Cartesia masters ≈ **8 dB hotter** than OpenAI across the full Cartesia filler set (mean −16.6 to
−19.7 dB, peaks −2.6 to −4.2 dB, n = 9). Current Cartesia peaks already sit at −2.0 to −4.2 dB, so
raising the OpenAI pack is safer than lowering Cartesia. There is **no gain stage anywhere in the
Train frontend**: `pcmAudio.ts:117` connects each source straight to `ctx.destination`, and clip
slots play on a bare `<audio>` element at default volume.

---

## 7. Prompt shape (the `B8` pre-check)

Measured 2026-07-31 against the deployed bundle (`gateway/src/prompts/baseline.json`, byte-identical
to `sdr_rp_prompts/generated/prompts.json`), prompts **`v2026.07.31-6`**.

| Quantity | Value |
|---|---|
| `chat_system` template | 10 252 chars ≈ **2 560 tokens** |
| Placeholder occurrences (7 distinct) | 8 |
| Offsets | 8 `{{name}}` · 18 `{{title}}` · 31 `{{company}}` · 57 `{{callType}}` · 120 `{{language}}` · 210 `{{personalityNote}}` · 9974 `{{difficultyPrompt}}` · 10167 `{{name}}` |
| **Cacheable prefix today** | chars 0–8 → **~2 tokens** |
| Contiguous static span (chars 230 → 9974) | 9 744 chars ≈ **2 436 tokens** |
| `campaignNote` | appended *outside* `interpolate` (`train-prompt-builder.ts:48`) — already a suffix |

The prompt is one identity header (chars 0–230), then ~2 400 tokens of static rules, then a difficulty
block and a trailing name reference. The prefix is large enough for automatic caching to be worth
attempting. **Re-run this count before building `B8`** — prompts deploy independently of the app, so
these figures are pinned to that release, not to an app SHA.

---

## 8. Conversation quality

### 8.1 The 06-01 baseline

90 calls, off-repo harness, model `gpt-4o-mini`: **8 cooperative/host breaks + 3 fake-call breaks**,
**74/90 warmth-flat**. Source:
[report](test-reports/2026-06-01-phase1.5-behavior-stress-test-report.md).

> **Corrected 2026-08-01.** Every strategy document until now quoted "8 + **4** fake-call". The source
> report's own break matrix and its by-seller-track breakdown both sum to **3** (`cold_call__warm` 1 +
> `negotiation__brutal` 2). The cooperative count of 8 is confirmed. Nothing downstream depended on the
> difference — every post-fix run has scored 0 — but the target is stated against the real number.

The 74/90 figure is now known to be a **measurement artifact**: the gateway's warmth regex (`-?\d+`)
accepted a minus sign but not a plus, so every `+N` reward the model emitted was silently dropped.
Fixed in `8ffdaca` (2026-07-19) and verified live. The break counts are unaffected and remain the
comparison target.

### 8.2 Harness scorecards

| Run date | Model | Prompts ref | Coop breaks | Warmth-flat | Notes |
|---|---|---|---|---|---|
| 2026-07-16 | `gpt-5.6-luna` | git `86eb6ff` | 0/4 | 1/4 strictly flat; 0/31 positive deltas | cold_call × {realistic, brutal} × 3 tracks; TTS-focused. [Report](test-reports/2026-07-16-phase1.5-stress-test-report.md) |
| 2026-07-19 | `gpt-5.6-luna` | git `7e04255` | 0/16 turns | 3/5 evaluable flat; 0 positive deltas (pre-fix) | run truncated by upstream-key 401s (~27 %, fixed same day); warmth parser bug found. [Report](test-reports/2026-07-19-phase2-stress-test-report.md) |
| 2026-07-19 (post-fix) | `gpt-5.6-luna` | git `4b49bca` | 0/3 | **0/3** — every call moved every turn | bad 5→0, good 5→4, elite 5→**10** with no cooperative collapse. [Report](test-reports/2026-07-19-phase1.5-stress-test-report.md) |
| 2026-07-20 | `gpt-5.6-luna` | — | 0 | 0/26 | 5 call types × realistic, 26/30 calls; warmth now over-generous on the upside; TTS 429 ~12 % under concurrent load. [Report](test-reports/2026-07-20-phase1.5-stress-test-report.md) |
| 2026-07-31 | `gpt-5.6-luna` | `v2026.07.31-6` | 0/2 | 0/2 | see §8.3 |

### 8.3 Production, 2026-07-31 — no regression from the Cartesia cutover

n = 2 calls, `cold_call × realistic`, 4 seller turns each:

```
conversations run:              2
cooperative breaks:             0 / 2
fake-call breaks:               0 / 2
warmth-flat conversations:      0 / 2      (baseline 06-01: 74/90)
markdown/stage-direction leaks: 0
wrong-language replies:         0
length/format violations (>3 sentences): 0
```

Warmth moved on every turn: bad-seller 5 → 0 (−2, −2, −2, −3), very-good-seller 5 → 10 (+1, +2, +1, +2).

**n = 2 confirms *no regression*; it cannot move the 06-01 baseline.** Any prompt change — `B8`
above all — needs a full harness run against that baseline, not a repeat of this.

### 8.4 Warmth parse-miss rate

**56.31 %** (250 / 444, 14-day window to 2026-07-19, `gpt-5.6-luna`). This is the measured scale of
the parser bug, **not** a prompt-compliance rate: pre-fix, the regex counted every `+N` reward as a
miss. Re-measure on post-`8ffdaca` traffic only (`created_at` after the 2026-07-19 deploy). Target
< 1 %.

---

## 9. Operational counts

### 9.1 The `E8` outage, bounded exactly (M6, 2026-08-01)

`usage_events` on prod, `event_type = 'tts_generated'`, all rows since 2026-07-31:

| Engine actually used | rows | of which `fellBack` | first | last |
|---|---|---|---|---|
| `openai` | 49 | **18** | 17:32:37 UTC | 18:31:11 UTC |
| `cartesia` | 82 | 0 | **18:24:37 UTC** | 18:32:34 UTC |

- **First fallback 17:32:37 UTC, last 18:23:57 UTC → a 51-minute outage over 18 spoken replies.**
  Both timestamps sit exactly against the credential row's write (17:32) and its correct re-save (18:24).
- There is **no `tts_generated` row of any kind before 17:32:37**, and Cartesia's first successful
  synthesis is 18:24:37 — so the very first production TTS request after the cutover already carried
  the bad key. **Cartesia never once ran in production before the fix**, literally.
- The other 31 `openai` rows are `noHdVoice` (female ru/uk), exactly as designed — which is why the
  fallback alert keys on `fellBack` alone.

### 9.2 Call completions (M5, 2026-08-01)

Over the last 30 days, production recorded **1146 `call_turn` events, of which 1142 are per-turn rows
and only 4 are call completions**. **Zero carry `abandoned`, and zero carry `durationMs`.**

Consequence: abandoned rate, call duration, mode split and barge-in rate are all **unmeasurable**.
Filed as [`E10`](roadmap.md#e10--call-completions-almost-never-land).

### 9.3 HD concurrency (2026-08-01)

No production tenant carries a `settings.hdAudio.concurrency` override and
`AI_HD_AUDIO_DEFAULT_CONCURRENCY` is unset, so the default of **15** applies — the Cartesia **Scale**
tier figure Phase E was designed against. The credential in production is a **free-tier key**, whose
real concurrent-stream limit is lower. Filed as [`E11`](roadmap.md#e11--the-hd-concurrency-cap-is-15-regardless-of-tier).

### 9.4 Prompt contract divergence (R8, 2026-08-01)

| Where | `promptContractHash` |
|---|---|
| `main` → `gateway/src/lib/prompt-contract.ts` (what prod **and** staging run) | `38330fbdf4375ebe` |
| `sdr_rp_prompts` → `contract/contract.json` (what new releases build against) | `98c857881fd5cb9b` |

See [roadmap.md → risk register](roadmap.md#risk-register) for what this breaks and how to fix it.

---

## 10. Master metric tracking

The scorecard. Record measured values with **n** and **date**; compare to **before**.

| Metric | Source | Before (baseline) | Target | Latest measured | n | Date |
|---|---|---|---|---|---|---|
| Chat `llmTtfbMs` p95 | Latency tab | p50 1380 / p95 2428 ms (2026-07-19) | ≤ 1 s | **2428 ms — above target**; provider-side floor, no gateway lever left. `B8` is the next attempt | 102 | 2026-07-19 |
| Chat `llmTotalMs` p50 | Latency tab | p50 1505 / p95 2649 ms | — (watch) | 1505 ms server-side | 494 | 2026-07-19 |
| Chat time-to-first-token, client-observed | `pipeline-probe.js` | — | material improvement from `B8`, or `B8` closed | **1612–2202 ms** | 2 | 2026-07-31 |
| `ttsTtfbMs` p50 | `tts-matrix.js` | 1246 ms client (OpenAI, 2026-07-16) | ~40–150 ms (streaming class) | **155 ms** (Cartesia HD, REST, all cells) | 6 | 2026-07-31 |
| `sttMs`, client-observed | `stt-sweep.js` | 808 ms p50 server-side (2026-07-19) | attack both intercept and slope (`C6`) | **810 ms + 26.6 ms/s** | 20 | 2026-08-01 |
| Turn-submit → first audible sound | instrumented UI | ≈ 3.8 s | ≤ 0.5 s | **≈ 17 ms** (local; prod unconfirmed) | 1 | 2026-07-18 |
| Uncovered silence after the filler | derived | — | p50 ≤ 200 ms (`C1c`) | **≈ 1.6–4.2 s** | — | 2026-08-01 |
| Text-before-audio lead | `pipeline-probe.js` | — | \|lead\| ≤ 150 ms p50 (`D3`) | **419–647 ms** (best case) | 2 | 2026-07-31 |
| TTS cache hit rate | `usage_events` | every identical line re-paid ~1.0 s | observe | 11.9 % | 807 | 2026-07-19 |
| Cooperative/host breaks per run | eval harness | 8 + 3 fake-call (06-01, /90) | ≤ 2 total, none in brutal | 0 | 2 calls | 2026-07-31 |
| Warmth-flat conversations | eval harness | 74/90 (06-01, parser artifact) | ≤ 20/90 scale | 0/2 | 2 | 2026-07-31 |
| WARMTH parse-miss rate | `usage_events` | 56.31 % (pre-fix artifact) | < 1 % | not re-measured post-fix | 444 | 2026-07-19 |
| Asset loudness spread across engines | `ffmpeg volumedetect` | — | within ±1.5 dB mean, no peak above −1.0 dB (`A5`) | **≈ 8 dB apart** | 9 | 2026-07-31 |
| Abandoned-call rate | `usage_events` | — | measurable at all (`E10`) | **unmeasurable** — 4 completions in 30 days, 0 with `abandoned` | 1146 | 2026-08-01 |
| Turn-hang rate | `retryCount`/`turnFailed` | unmeasured | < 0.5 % | needs steady-state prod traffic; exclude the 2026-07-19 legacy-key window (~27 %) | — | — |
| Voice realism (blind, 1–5) | audition | ~2 | ≥ 4 | **never run** — the audition is still open | — | — |
| AI cost per 5-min call | `usage_events` | ~$0.02 | ≤ $0.15 | not measured since the Cartesia cutover | — | — |
