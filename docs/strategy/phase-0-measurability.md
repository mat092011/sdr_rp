# Phase 0 — Measurability (latency metrics)

> Part of [Service Quality Strategy](service-quality-strategy.md). Testing & sign-off: [testing-and-acceptance.md](testing-and-acceptance.md).

**Status:** ✅ **DONE — shipped** (commit `8294e9c`, "Add latency metrics & admin Latency tab").
**Remaining action:** ~~read the dashboard and **lock baselines** (§Work log).~~ **Baselines locked 2026-07-19** (see table below). Phase closed.
**Owner:** _TBD_ · **Depends on:** nothing.

---

## Goal

Make every stage of the voice loop measurable in production, so all later optimizations are verified
against real p50/p95 numbers instead of guesses. Original design: [../phase0-latency-metrics-plan.md](../phase0-latency-metrics-plan.md).

## What was built (reference for implementers of later phases)

Per-stage timings are written into the free-form `metadata jsonb` of `usage_events`, and surfaced via a
Postgres percentile function + a superadmin tab. No new tables, no external service.

| Metric | event_type | Written in | Meaning |
|---|---|---|---|
| `sttMs` | `transcription` | `gateway/src/routes/ai/transcribe.ts:34` | full Whisper transcription time |
| `audioBytes` | `transcription` | `transcribe.ts:42` | uploaded audio size (correlation) |
| `llmTtfbMs` | `call_turn` | `gateway/src/routes/ai/chat.ts:157,185` | time to **first token** (what the user feels) |
| `llmTotalMs` | `call_turn` | `chat.ts:175,185` | full generation time |
| `ttsTtfbMs` | `tts_generated` | `gateway/src/routes/ai/tts.ts:19,26` | time to first audio byte from provider |
| `aiMs` | other AI events | each route handler | full AI-call time for non-voice features |

Supporting pieces:
- **SQL:** `latency_stats(days int)` (now folded into `db/migrations/0000_baseline.sql`) returns
  `event_type, ai_provider, metric, p50, p95, n` (percentiles computed in Postgres).
- **Gateway:** `GET /admin/latency?days=N` in `gateway/src/routes/usage/index.ts`
  (preHandler `requireRole(SUPERADMIN)`; `days` validated 1–90, default 7).
- **Frontend:** `frontend/src/features/admin/components/LatencyTab.tsx` + `adminApi.latency(days)`
  in `frontend/src/api/gateway.ts:507`; rendered in `SuperAdminPage`. p95 highlight: warning > 2 s, danger > 5 s.
- **i18n:** `admin.json` keys for en/ru/uk.

## Scope

- **In:** server-side stage timings + superadmin read-out.
- **Out (by design):** client end-to-end timing (mic-record duration, network to browser, TTS playback-queue
  wait). That is **deliberately not measured yet** — see Phase 2/3 if a client-side metric is needed.

---

## Recommended testing for this phase

| Test type | What | Where defined |
|---|---|---|
| Data validation | A real training call produces `usage_events` rows with populated `sttMs`/`llmTtfbMs`/`llmTotalMs`/`ttsTtfbMs` | [testing-and-acceptance.md → P0](testing-and-acceptance.md#phase-0) |
| SQL function test | `select * from latency_stats(7);` returns rows for all 5 metrics | same |
| RBAC / security | `GET /admin/latency` → **403** for non-superadmin, **200** for superadmin | same |
| UI smoke (i18n) | Latency tab renders on en / ru / uk; period switch 24h/7d/30d works | same |
| Regression-after-deploy | metrics keep populating after each deploy (old events without timings are ignored, not errored) | same |

## Success criteria (Definition of Done)

- [x] Each voice turn creates events with populated `sttMs`, `llmTtfbMs`, `llmTotalMs`, `ttsTtfbMs`.
- [x] `select * from latency_stats(7)` returns rows for all five metrics.
- [x] Superadmin sees a Latency tab with p50/p95 in all three UI languages.
- [x] Non-superadmin `GET /admin/latency` → 403.
- [x] `lint` / `typecheck` / `build` green.
- [x] Metric-write failure cannot break the call (guaranteed by `track()` swallowing its own errors).
- [x] **Baselines locked** — 7d production p50/p95 recorded below (2026-07-19). Note: locked on the **current** stack (post-Phase-1/2 models + A4 cache) — the original tts-1/whisper-1/gpt-4o-mini "before" was never captured and no longer exists.

---

## Work log

> Fill in as work proceeds. This is the durable record for the phase.

| Date | Who | What | Result |
|---|---|---|---|
| 2026-06-?? | — | Phase 0 implemented & merged (`8294e9c`) | shipped |
| 2026-07-19 | Artem (SQL) + agent | Lock baselines (7d prod, `latency_stats(7)`) | table below filled; copied into [Metric tracking](testing-and-acceptance.md#metric-tracking) |

### Baseline table — locked 2026-07-19 (period: 7d, prod `latency_stats(7)`)

> Models are the **current** stack (post-Phase-1/2), not the originals this table was drafted for —
> the pre-swap "before" was never captured. These rows are the comparison base for all later claims.

| Metric | p50 | p95 | n | Recorded on |
|---|---|---|---|---|
| sttMs (gpt-4o-mini-transcribe, fallback path) | 808 | 3292 | 174 | 2026-07-19 |
| llmTtfbMs (gpt-5.6-luna, stream path) | 1380 | 2428 | 102 | 2026-07-19 |
| llmTotalMs (gpt-5.6-luna) | 1505 | 2649 | 494 | 2026-07-19 |
| ttsTtfbMs (gpt-4o-mini-tts + A4 cache, 11.9 % hits) | 871 | 1616 | 807 | 2026-07-19 |

Non-voice reference points from the same query: email generation `aiMs` p50 5.0 s / p95 13.5 s
(n=133); research `aiMs` p50 24.3 s (n=2, web-search Responses call); coach `call_completed`
`aiMs` p50 2.4 s / p95 8.4 s (n=11).

> These four rows are the **before** column for every Phase 1–3 latency claim. Do not start Phase 1
> latency work until this table is filled — otherwise wins can't be attributed.

## Open questions / backlog

- Client-side end-to-end metric (record-end → first audible byte) — needs a timing sent from the frontend.
  Defer until Phase 2/3 unless the server-side numbers don't explain perceived latency.
- If `latency_stats` itself gets slow (p95 of the query > ~1 s), move aggregation into `usage_daily` via the
  existing pg_cron path (out of scope here).
