# Stress-test eval harness (Phase 1.5 — B5)

The regression gate for the Train call simulator. Runs the full
`callType(5) × difficulty(3) × sellerTrack(6)` matrix (90 conversations, 4 scripted
seller turns each) against a configurable model, scores each transcript with
deterministic checks + an LLM judge, and emits a scorecard report matching
`docs/strategy/testing-and-acceptance.md` and the 2026-06-01 baseline report.

**Any prompt or model change must run this harness on the affected cells before it ships**
(see `docs/strategy/AGENTS.md` §3).

## Prerequisites

- Local Supabase running (`npm run supabase:start` from repo root) — global `train_prompts`
  rows come from migrations. Not needed for `--dry-run`.
- `gateway/.env` with `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_KEY`,
  and `OPENAI_API_KEY` (judge always uses OpenAI; add `ANTHROPIC_API_KEY` /
  `GEMINI_API_KEY` when testing those providers).
- Cost note: a full real run ≈ 90 conversations × 4 turns + 90 judge calls.

## Usage (from `gateway/`)

```bash
# Self-test: full matrix, zero API calls, mock model + mock judge
npm run stress-test -- --dry-run

# Real run on the current default Train model
npm run stress-test

# Model A/B candidate
npm run stress-test -- --model gpt-5-mini

# Only the known-weak cells, cooperative baits only
npm run stress-test -- --cells closing:warm,negotiation:brutal --tracks cooperative_bait,assistant_bait
```

## Flags

| Flag | Default | Meaning |
|---|---|---|
| `--model` | `TRAIN_CHAT_MODEL` env (OpenAI) / provider default | model under test |
| `--provider` | `openai` | `openai` \| `anthropic` \| `gemini` |
| `--judge-model` | `gpt-5-mini` | judge model (always OpenAI) |
| `--tenant-id` | random UUID | omit = only global prompts load (no tenant overrides) |
| `--cells` | all 15 | filter, e.g. `closing:warm,negotiation:brutal` |
| `--tracks` | all 6 | filter, e.g. `amazing,cooperative_bait` |
| `--turns` | 4 | seller turns per conversation (max 4 scripted) |
| `--concurrency` | 4 | parallel conversations |
| `--dry-run` | off | mock model + judge; zero API calls; exercises the whole pipeline |
| `--out` | `docs/strategy/test-reports/` | report directory |

## Outputs

- `gateway/scripts/stress-test/out/<timestamp>/results.json` — raw transcripts, deltas,
  judge verdicts (git-ignored).
- `docs/strategy/test-reports/YYYY-MM-DD-p15-harness-report.md` — scorecard + break
  matrix; commit this (see `test-reports/README.md` naming rules).

## Parity with production

The harness imports `buildChatPromptParts` + `parseWarmth` from
`gateway/src/routes/ai/chat.shared.ts` — the exact modules the `/ai/chat` routes use —
and mirrors the route's `temperature: 0.8` / `maxTokens: 300`. It does **not** write
`usage_events` (bypasses `track()`), so runs don't pollute usage metrics.
