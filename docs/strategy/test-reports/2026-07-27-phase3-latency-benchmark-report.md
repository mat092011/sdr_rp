# Cartesia Sonic — Phase A REST(MP3) TTS latency benchmark

**Date:** 2026-07-27 · **Author:** agent (train-eval, tts-probe sweep, inline) · **Phase/Task:** Phase 3
Task **A1** / Cartesia migration **Phase A** (go/no-go gate, latency half) ·
**Plan:** [../roadmap.md](../roadmap.md) *(the migration plan was folded into it on 2026-08-01)* ·
**Handoff:** [../README.md](../README.md#2-what-shipped-and-when) *(Phase A handoff folded into the delivery log on 2026-08-01)*

## Environment

- **Instance:** staging (`https://staging.neurobound.tech` / gateway `https://api-staging.neurobound.tech`),
  branch `research/cartesia-tts-migration` deployed via `deploy-staging`. Gateway on Hetzner-EU (Helsinki).
- **Engine under test:** Cartesia **Sonic 3.5** via the new REST `/tts/bytes` MP3 adapter, `output_format`
  mp3 / 24 kHz / 128 kbps, single default English library voice (`AI_CARTESIA_VOICE_ID`), `language=en`.
  Tone via `generation_config` (`cartesiaSpeechConfig`, emotion+speed) per personality×difficulty.
- **Credential:** platform Cartesia key in the staging gateway `.env` (**Free tier** — 2 concurrent TTS,
  ~20 K credits/mo); every staging tenant falls back to the platform key.
- **Baseline for comparison:** locked 2026-07-16 `gpt-4o-mini-tts` client-side probe (n=74):
  **p50 1246 ms / p95 1948 ms** ttsTtfb; server p50 1006 / p95 1628.

## Method

- Harness: `train-eval` — agent-browser login to staging (basic-auth + app login), then a page-context
  sequential batch probe (`runs/20260727-cartesia-phaseA/sweep.js`) that POSTs `/ai/tts` with the session
  JWT and measures **client-side TTFB** = time to first response-body chunk (what the UI's `MediaSource`
  playback waits on), draining the body to count bytes. Nothing is played.
- **Controlled set:** 8 EN prospect utterances (mix of 1-sentence short + 2-sentence medium),
  each run at **difficulty 1/2/3** = **24 probes**, `personality=skeptical`, **strictly sequential**
  (awaits, ~300 ms pacing) to respect Free-tier concurrency 2 and the 40/min route limit.
- Raw args/results under `.agents/skills/train-eval/runs/20260727-cartesia-phaseA/` (gitignored).
- Client = the operator machine → staging gateway (EU) → Cartesia (US) → back; comparable topology to the
  07-16 baseline probe.

## Results

24/24 probes `200 · audio/mpeg`, **0 errors**, all clips valid MP3 (min 25 389 bytes).

| Client-side ttsTtfb | p50 | p95 | min | max | mean |
|---|---|---|---|---|---|
| **All 24 samples** | 315 ms | 626 ms | 246 | 1194 | 376 |
| **Warm (drop 1st cold-start, n=23)** | **313 ms** | **527 ms** | 246 | 643 | 340 |

- **Cold-start:** only the **first** request paid 1194 ms; every subsequent (warm) call was 246–643 ms.
- **Per difficulty (p50 / p95, all samples):** d1 264 / 906 · d2 313 / 591 · d3 340 / 491 — consistent;
  d1's p95 is inflated by the single cold-start sample landing in that bucket.
- totalMs (full clip received): p50 820 / p95 1111 (warm).

## Comparison vs baseline (the "faster" gate)

| Metric (client-side) | Cartesia REST-MP3 (warm) | Baseline 07-16 `gpt-4o-mini-tts` | Improvement |
|---|---|---|---|
| ttsTtfb **p50** | **313 ms** | 1246 ms | **~75% faster (~4×)** |
| ttsTtfb **p95** | **527 ms** | 1948 ms | **~73% faster** |
| error rate | 0/24 | 0/73 | on par |

**Server-side** (from `usage_events` via `latency_stats(1)`, `tts_generated`/`cartesia`/`ttsTtfbMs`, n=25 =
smoke + sweep) — the gateway(EU)→Cartesia(US) leg only, directly comparable to the 07-16 **server** baseline:

| ttsTtfb (server) | Cartesia | Baseline 07-16 server | Improvement |
|---|---|---|---|
| **p50** | **95 ms** | 1006 ms | **~90% faster (~10×)** |
| **p95** | **399 ms** | 1628 ms | **~75% faster** |

The server-side number isolates the win from the operator's client network and lands near Cartesia's vendor
"sub-90 ms generation" claim + EU→US network. It confirms the client-side result is not a location artifact.

Even on the **whole-clip REST path** (which generates the full MP3 before sending — *not yet* the
incremental WS streaming of Phase C), Cartesia clears the OpenAI ~1 s generation floor by a wide margin.
This is the exact failure mode measured on `gpt-4o-mini-tts` (short replies arrived as one ~1 s burst).

## Verdict + follow-ups

- **Latency half of the Phase A gate: PASS (decisive).** Measured TTFB materially beats the locked baseline
  (~75% p50). The WS streaming win (Phase C) is *on top of* this, not required to beat the incumbent.
- **Gate NOT fully closed — the naturalness audition is still open.** The Phase A gate is *latency AND*
  *audition ≥ 4/5 with no language regression*. This run covers latency + EN only. Remaining:
  1. **Blind naturalness audition** (1–5) per language × difficulty, Cartesia vs `gpt-4o-mini-tts` vs
     Realtime voices — a human listening task; not run here.
  2. **de/ru/uk** — Phase A pins a single `AI_CARTESIA_LANGUAGE`/voice via env; a fair multilingual sweep
     needs the Phase B/A3 per-call language + per-language voice wiring (or 4 env-swap runs).
  3. **Concurrency-cap** test is deferred (Free tier = 2). *(Server-side TTFB — done: p50 95 / p95 399 ms,
     see Comparison.)*
- **Cost:** Free tier sufficed for the sweep; effective $/min re-baseline for Cartesia stays a Phase B item.
- **Recommendation:** proceed toward Phase B/C on the strength of the latency result, **contingent on the
  audition** confirming naturalness. Do not credit the realism win until ears confirm it.
