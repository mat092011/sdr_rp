# Test reports

One Markdown file per **test run / evaluation / benchmark** produced while working the
[Service Quality Strategy](../README.md). This folder is the durable evidence behind every figure in
[../measurements.md](../measurements.md) and every result row in
[../testing-and-acceptance.md](../testing-and-acceptance.md).

**Run artifacts are not durable.** `.agents/skills/train-eval/runs/` is gitignored, so raw NDJSON,
audio and probe output are machine-local and impermanent. **Anything needed for a future comparison
must be inlined in the report and in `../measurements.md`.**

## Naming convention

```
YYYY-MM-DD-<phase>-<type>-report.md
```

- `YYYY-MM-DD` — run date (ISO).
- `<phase>` — `phase0` … `phase3` (use `phase1.5` for realism/harness runs). These are the historical
  phase groupings, kept because the IDs are cited in commits and reports.
- `<type>` — `stress-test` · `behavior-stress-test` · `model-ab` · `tts-audition` ·
  `latency-benchmark` · `resilience` · `manual-qa`.

## What a report must contain

1. **Header:** date, author, task/test IDs covered (e.g. `P3-E8`), environment — local/staging/prod,
   models, app git SHA **and `promptsVersion` from `GET /health`** (the SHA alone no longer pins prompt
   behaviour).
2. **Method:** exactly what was run, with the command and any config, so it is reproducible.
3. **Results:** the numbers, with **`n` per figure**.
4. **Comparison:** against the relevant table in [../measurements.md](../measurements.md) or the
   previous run; call out regressions explicitly.
5. **Verdict + follow-ups:** pass/fail against the item's acceptance criteria; concrete next actions.

After writing a report: copy the headline numbers into [../measurements.md](../measurements.md), fill
the matching row in [../testing-and-acceptance.md](../testing-and-acceptance.md), and link back here.

The [2026-06-01 behaviour report](2026-06-01-phase1.5-behavior-stress-test-report.md) is the reference
example of a thorough write-up.

## Index

| Date | Report | Type | What it established |
|---|---|---|---|
| 2026-09-23 | [live coach hints (P3-F4b)](2026-09-23-phase3-manual-qa-report.md) | manual-qa, 4 locales | **First run of `P3-F4b`, open since 2026-07-12.** Hints on the HTTP lane in en/de/ru/uk, 1460–2338 ms on `gpt-5.6-luna`; server throttle refuses in 58 ms with no provider call and no usage row; hint rows resolve the Train credential slot. `/ai/realtime-session` 404s for an authenticated caller. Also records why `train-eval` cannot drive the staging UI (headless-browser artifact). |
| 2026-06-01 | [behaviour stress test](2026-06-01-phase1.5-behavior-stress-test-report.md) | behavior-stress-test, 90 calls | **The quality baseline.** 8 cooperative/host breaks + **3** fake-call breaks; 74/90 warmth-flat (later shown to be a parser artifact). Still the comparison target for any prompt change. *(Corrected 2026-08-04: this row said 4. The source report's own break matrix sums to 3 — see [measurements.md §8.1](../measurements.md#81-the-06-01-baseline).)* |
| 2026-07-16 | [phase1.5 stress test](2026-07-16-phase1.5-stress-test-report.md) | stress-test, TTS-focused, live | **The first measured TTS baseline** (74 probes): client p50 1246 / p95 1948 ms. Killed the ≤ 300 ms target; showed tone `instructions` are latency-free; found chat, not TTS, to be the fragile piece |
| 2026-07-18 | [phase2 resilience](2026-07-18-phase2-resilience-report.md) | resilience, local fault-injection | Filler → first sound ≈ 17 ms; A4 cache miss 821 ms → hit 7–12 ms; 10/10 fault-injection checks; `bargeInCount` instrumentation |
| 2026-07-19 | [phase2 stress test](2026-07-19-phase2-stress-test-report.md) | stress-test, live | Root-caused **both** long-standing defects: the warmth `+N` parser bug and the "502s" that were really upstream 401s from a legacy user-owned key. See its §Resolution |
| 2026-07-19 | [phase1.5 stress test](2026-07-19-phase1.5-stress-test-report.md) | stress-test, live, post-fix | First clean post-fix run: 0 breaks, **0/3 warmth-flat**, bidirectional warmth confirmed at conversation scale (elite track 5.0 → 10.0) |
| 2026-07-20 | [phase1.5 stress test](2026-07-20-phase1.5-stress-test-report.md) | stress-test, live, 5 call types | 26/30 calls, 0 breaks, 0/26 warmth-flat. Flagged warmth as now over-generous on the upside, and a ~12 % TTS 429 rate under concurrent load (our own rate limiter) |
| 2026-07-27 | [phase3 latency benchmark](2026-07-27-phase3-latency-benchmark-report.md) | latency-benchmark, staging | **Cartesia Phase A gate PASS.** Client p50 313 / p95 527 ms vs 1246/1948 (~4×), server p50 95 ms, 24/24 clean — decisive even before WebSocket streaming |
| 2026-07-31 | [phase1.5 stress test / Phase D go-no-go](2026-07-31-phase1.5-stress-test-report.md) | stress-test + go/no-go, prod | **Phase D NO-GO.** TTS TTFB ~155 ms from a browser, so the gateway hop costs nothing. Found the prod Cartesia key stored with a trailing space (the engine had never run in prod), the WS constructor `TypeError` escaping the fallback, the idle nudge firing mid-utterance, the ~8 dB loudness gap and the text-before-audio lead. Chat quality 2/2 PASS |

| 2026-08-05 | [phase2 latency benchmark](2026-08-05-phase2-latency-benchmark-report.md) | latency-benchmark + scorecard, prod | **`C7` PASS.** TTFT p50 2 816 → **1 028 ms**, turn failures **25 % → 0 %**, `tokensOut` −75 %, cost/turn −45 %; quality 0 breaks / 0 warmth-flat over 3 tracks. Found and fixed a live regression whose cause was an **upstream** rise in default reasoning — prompt bytes, prompt size, endpoint and model id were all proven unchanged |

> A 2026-07-18 phase1.5 draft was removed during the 2026-08-01 consolidation: its matrix was never
> completed and it was superseded the next day by the 07-19 runs. It remains in git history.
