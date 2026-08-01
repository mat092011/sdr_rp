# Test reports

Drop one Markdown file here per **test run / evaluation / benchmark** produced while working the
[Service Quality Strategy](../service-quality-strategy.md). This is the durable evidence behind the
result tables in [../testing-and-acceptance.md](../testing-and-acceptance.md) — that file holds the
**summary rows**; the full write-up lives here.

The existing root-level [../../../live_behavior_stress_test_report.md](../../../live_behavior_stress_test_report.md)
is the reference example of a good report. New reports go **here**, not in the repo root.

## Naming convention

```
YYYY-MM-DD-<phase>-<type>-report.md
```

- `YYYY-MM-DD` — run date (ISO).
- `<phase>` — `phase0` … `phase3` (use `phase1.5` for the realism/harness phase).
- `<type>` — `stress-test` · `model-ab` · `tts-audition` · `latency-benchmark` · `resilience` · `manual-qa`.

Examples: `2026-06-20-phase1.5-stress-test-report.md`, `2026-06-22-phase1.5-model-ab-report.md`,
`2026-07-01-phase3-latency-benchmark-report.md`.

## What a report must contain

1. **Header:** date, author, phase + task IDs covered (e.g. `P15-B1b`), environment (local/prod, models, prompt git ref / dump date).
2. **Method:** exactly what was run, with the command and any config, so it is reproducible.
3. **Results:** the numbers, ideally as the relevant scorecard from [../testing-and-acceptance.md](../testing-and-acceptance.md) (eval-harness / model-A/B / TTS-audition).
4. **Comparison:** vs the baseline (Phase-0 metrics) or the previous run; call out regressions explicitly.
5. **Verdict + follow-ups:** pass/fail against the phase's success criteria; list concrete next actions.

After writing a report: copy the headline numbers into the matching result row in
[../testing-and-acceptance.md](../testing-and-acceptance.md) and link back to the report file.

## Index

| Date | Report | Phase | Type | Author |
|---|---|---|---|---|
| 2026-07-16 | [2026-07-16-phase1.5-stress-test-report.md](2026-07-16-phase1.5-stress-test-report.md) | 1.5 | stress-test (TTS-focused, live) | agent (train-eval, 3× Haiku personas) |
| 2026-07-18 | [2026-07-18-phase1.5-stress-test-report.md](2026-07-18-phase1.5-stress-test-report.md) | 1.5 | stress-test (DRAFT — setup/UI smoke + 2 turns only; matrix never completed, superseded by the 07-19 run) | agent (auto-mode) |
| 2026-07-18 | [2026-07-18-phase2-resilience-report.md](2026-07-18-phase2-resilience-report.md) | 2 | resilience (C1/A4/E2/D2, local fault-injection + instrumented UI) | agent (+ Haiku UI driver) |
| 2026-07-19 | [2026-07-19-phase2-stress-test-report.md](2026-07-19-phase2-stress-test-report.md) | 2 | stress-test (latency + warmth-delta + fillers, live; "502s" root-caused to legacy-key upstream 401s + warmth `+N` parser bug — both fixed same day, see Resolution) | agent (train-eval, 3× Haiku personas) |
| 2026-07-19 | [2026-07-19-phase1.5-stress-test-report.md](2026-07-19-phase1.5-stress-test-report.md) | 1.5 | stress-test (live, cold_call × realistic, 3 personas inline; all PASS — 0 breaks, 0 warmth-flat, TTS TTFB p50 ~1.1s warn) | agent (train-eval, inline) |
| 2026-07-20 | [2026-07-20-phase1.5-stress-test-report.md](2026-07-20-phase1.5-stress-test-report.md) | 1.5 | stress-test (live, 5 call types × realistic, 3 personas, 6 turns, 26/30 calls; PASS w/ warnings — 0 breaks, 0/26 warmth-flat, warmth scalar now over-generous on upside, 1 empty reply, TTS 429 ~12% under concurrent load) | agent (train-eval, 3× Haiku personas) |
| 2026-07-27 | [2026-07-27-phase3-latency-benchmark-report.md](2026-07-27-phase3-latency-benchmark-report.md) | 3 | latency-benchmark (Cartesia Phase A REST-MP3, staging/EU, EN n=24; **latency gate PASS** — client ttsTtfb p50 313 ms vs baseline 1246, ~75% faster, 0 errors; naturalness audition + de/ru/uk still open) | agent (train-eval, tts-probe sweep) |
| 2026-07-31 | [2026-07-31-phase1.5-stress-test-report.md](2026-07-31-phase1.5-stress-test-report.md) | Cartesia D | go/no-go + stress-test (prod, cold_call × realistic, 2 personas; **Phase D NO-GO** — warm streaming TTFB p50 164 ms vs REST 155 ms, gateway hop costs nothing. Found prod Cartesia key stored with a trailing space → engine had never run in prod (fixed mid-run); WS constructor `TypeError` escapes the Standard fallback → 500; idle nudge fires mid-utterance; ~8 dB filler/reply loudness gap; text renders 0.4–1.5 s before audio. Chat quality 2/2 PASS, 0 warmth-flat) | agent (train-eval, inline) |
