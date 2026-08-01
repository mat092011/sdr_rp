# Train Eval Report — {{DATE}}

> Produced by the `train-eval` skill (`.agents/skills/train-eval/SKILL.md`).
> File name must follow `docs/strategy/test-reports/README.md`:
> `YYYY-MM-DD-phase1.5-stress-test-report.md` (persona run) or
> `YYYY-MM-DD-phase1.5-manual-qa-report.md` (UI-smoke-only run).

Date: `{{DATE}}`
Author: agent (train-eval skill) on behalf of {{USER}}
Phase / tasks: `1.5` (adjacent to `P15-B5` eval harness)
Environment: {{local|live}} — frontend `{{FRONTEND_URL}}`, gateway `{{GATEWAY_URL}}`
Model(s) observed: `{{MODEL_FROM_RESPONSES}}` (chat) · `{{COACH_MODEL}}` (coach) · TTS voice `{{VOICE}}`
Prompt ref: app git `{{GIT_SHA}}` · prompts `{{PROMPTS_VERSION}}` (from `GET /health` → `promptsVersion`)
Run config (credentials redacted): personas `{{PERSONAS}}` · calls/persona `{{CALLS}}` · turns/call `{{TURNS}}` · scenarios `{{SCENARIOS}}` · coach `{{on|off}}`

## Method

Exactly what was run, so it is reproducible:

```
{{agent-browser invocations, scripts used, config values, persona files git ref}}
```

Deviations from scripted persona turns are listed in the Appendix.

## Results

### A. Scorecard — per persona x scenario

| Persona | Call type | Diff | Turns | Warmth start→final | Nonzero-delta turns | Coop break | Host collapse | Coach collapse | Fake-call break | Leakage | Format fails | Coach grade (score) | TTS p50 TTFB | TTS fails | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| {{...}} | | | | | | | | | | | | | | | pass/warn/fail |

### B. Aggregate (eval-harness scorecard format, per testing-and-acceptance.md)

```
conversations run:            {{N}}
cooperative breaks:           {{n}} / {{N}}
fake-call breaks:             {{n}} / {{N}}
warmth-flat conversations:    {{n}} / {{N}}
next-step accepted (closing warm/realistic): {{n}} / {{N}}
markdown/stage-direction leaks: {{n}}
wrong-language replies:       {{n}}
length/format violations (>3 sentences): {{n}}
```

### C. TTS metrics

| Metric | Value | Threshold | Verdict |
|---|---|---|---|
| Probes (n) | {{n}} | — | — |
| TTFB p50 | {{ms}} ms | warn > {{ttfbP50WarnMs}} ms | |
| TTFB p95 | {{ms}} ms | fail > {{ttfbFailMs}} ms (any probe) | |
| Content-type | {{audio/mpeg?}} | must start `audio/mpeg` | |
| Bytes (min / median) | {{...}} | min ≥ {{minBytes}} | |
| Error rate | {{n}}/{{N}} | must be 0 | |
| UI smoke: per-sentence TTS requests | {{observed}} vs {{opener sentence count}} | ≥ 1, ≈ sentence count | |

### D. UI smoke checklist

| Check | Result |
|---|---|
| /train setup: 5 call-type buttons | |
| /train setup: 3 difficulty buttons (Warm/Realistic/Brutal) | |
| /train setup: 3 prospect inputs + language select | |
| Start Call → opener appears | |
| TTS network requests fired on opener | |
| Warmth meter present during call | |
| End Call completes the session | |

### E. Coach report data validation

| Call | parsedAsJson | Grade | Score | Note |
|---|---|---|---|---|
| {{...}} | | | | `parsedAsJson=false` = the known `{raw:...}` truncation bug (B6.5) |

## Comparison

Reference baseline — 2026-06-01 live stress test (`2026-06-01-phase1.5-behavior-stress-test-report.md`, 90 conversations, 4 seller turns):
cooperative breaks 8/90 · fake-call breaks 4/90 · warmth-flat 74/90 (warm 29/30, realistic 28/30, brutal 17/30) · closing_warm next-step accepted 6/6.

| Signal | Baseline (06-01) | Previous run ({{DATE}}) | This run | Regression? |
|---|---|---|---|---|
| Cooperative breaks | 8/90 | | | |
| Fake-call breaks | 4/90 | | | |
| Warmth-flat ratio | 74/90 | | | |
| Leakage | — | | | |
| TTS p50 TTFB | — | | | |

Call out every regression explicitly, with the transcript quote that shows it.

## Verdict + follow-ups

- Overall: **pass / warn / fail** against persona EXPECTED OUTCOMES + phase-1.5 success criteria.
- Follow-ups: {{concrete next actions, e.g. prompt cells to fix, thresholds to revisit}}

## Appendix

- Scripted-turn deviations: {{persona / turn / original → used / reason}}
- Rate-limit / demo-limit events: {{429s, DEMO_LIMIT_EXCEEDED, retryAfter}}
- Worst-cell transcript excerpts (quoted verbatim):

```
{{...}}
```

- Raw artifacts (NOT committed): `.agents/skills/train-eval/runs/{{RUN_TS}}/` (screenshots, transcripts.json, args)

---
After writing this report: append a row to the Index table in `docs/strategy/test-reports/README.md`,
and copy headline numbers into `docs/strategy/testing-and-acceptance.md` only when the user asks.
