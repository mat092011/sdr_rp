# WatcherService — Implementation Plan

Phased delivery. Each phase is independently deployable and testable. Later phases build on earlier ones.

---

## Phase 0 — Project Scaffold
**Goal:** Runnable Fastify server, DB connection, migrations working.  
**Estimated effort:** 0.5 day

### Tasks
- [ ] Init repo: `watcher-service/` at monorepo root (sibling to `gateway/`, `frontend/`)
- [ ] `npm init`, install deps:
  ```
  fastify @fastify/sensible
  postgres (postgres.js)
  zod
  fast-xml-parser
  undici
  cheerio
  node-cron
  @anthropic-ai/sdk openai
  dotenv
  ```
  Dev: `typescript tsx @types/node vitest`
- [ ] `tsconfig.json` — strict, ESM output
- [ ] Folder structure:
  ```
  watcher-service/
  ├── src/
  │   ├── db/
  │   │   ├── client.ts          # postgres.js singleton
  │   │   └── migrations/        # raw SQL files
  │   ├── plugins/               # source / analyzer / notifier plugins
  │   │   ├── sources/
  │   │   ├── analyzers/
  │   │   └── notifiers/
  │   ├── routes/
  │   │   ├── watches.ts
  │   │   └── changes.ts
  │   ├── worker/
  │   │   ├── scheduler.ts
  │   │   ├── pipeline.ts        # core fetch→hash→diff→analyze→notify
  │   │   └── queue.ts           # pgmq wrapper
  │   ├── services/
  │   │   ├── fingerprint.ts
  │   │   └── diff.ts
  │   ├── types.ts               # all shared interfaces
  │   └── server.ts              # Fastify app entry
  ├── .env.example
  └── package.json
  ```
- [ ] Write 4 migration files (watches, fetch_log, change_log, notif_log — from spec)
- [ ] Migration runner script (`src/db/migrate.ts`)
- [ ] `GET /health` route returns `{ status: 'ok', db: 'ok' }`
- [ ] `.env.example` with all vars from spec section 11

### Done when
`npm run dev` starts server, `/health` returns 200, migrations apply cleanly.

---

## Phase 1 — Watch CRUD API
**Goal:** Full REST API for managing watches. No scheduling yet.  
**Estimated effort:** 1 day

### Tasks
- [ ] API key auth plugin — validate `Authorization: Bearer <key>`, extract `tenant_id`
- [ ] Zod schemas for all request/response shapes (Watch, CreateWatch, PatchWatch)
- [ ] Routes:
  - `POST /api/v1/watches` — validate, insert, return watch
  - `GET /api/v1/watches` — list by tenant_id, pagination
  - `GET /api/v1/watches/:id` — 404 if not found or wrong tenant
  - `PATCH /api/v1/watches/:id` — partial update (schedule, label, notifiers, is_active)
  - `DELETE /api/v1/watches/:id` — soft delete (set is_active=false)
- [ ] `POST /api/v1/watches/:id/trigger` — stub (returns 202, does nothing yet)
- [ ] Error handler: `{ error: { code, message } }` format matching gateway convention
- [ ] Unit tests for CRUD routes (vitest + in-memory DB or test Postgres)

### Done when
Can create/read/update/delete a watch via curl. Tenant isolation enforced.

---

## Phase 2 — Plugin Registry + Source Plugins
**Goal:** Plugin system wired, first two sources working and testable in isolation.  
**Estimated effort:** 1 day

### Tasks
- [ ] Plugin registry (`src/plugins/registry.ts`):
  ```typescript
  const sources = new Map<string, SourcePlugin>()
  const analyzers = new Map<string, AnalyzerPlugin>()
  const notifiers = new Map<string, NotifierPlugin>()
  export function registerSource(p: SourcePlugin) { sources.set(p.id, p) }
  export function getSource(id: string): SourcePlugin { ... } // throws if missing
  ```
- [ ] `SourcePlugin` interface (from spec section 4)
- [ ] Implement `google_news_rss` source:
  - Fetch `https://news.google.com/rss/search?q={encodeURIComponent(query)}`
  - Parse with `fast-xml-parser`
  - Map items: `{ id: item.guid, content: item.title + item.description, publishedAt: item.pubDate, url: item.link }`
- [ ] Implement `rss_feed` source:
  - Generic RSS/Atom reader for any URL
  - Same item mapping
- [ ] Implement `http_page` source:
  - `undici.fetch(url)` → raw HTML
  - `cheerio.load(html)('body').text()` → single string content
  - Items array = single item (whole page as one item, id = sha256(url))
- [ ] Unit tests per source with mocked HTTP (vitest + `nock` or manual mock)

### Done when
`getSource('google_news_rss').fetch({ query: 'Acme Corp' })` returns valid `RawFetch`.

---

## Phase 3 — Fingerprint + Diff Engine
**Goal:** Core change detection logic — the main cost-saving mechanism.  
**Estimated effort:** 0.5 day

### Tasks
- [ ] `src/services/fingerprint.ts`:
  ```typescript
  function normalize(content: string): string
    // lowercase, collapse whitespace, strip html entities
  function fingerprint(content: string): string
    // sha256(normalize(content)), hex digest
  function fingerprintItems(items: RawItem[]): Map<string, string>
    // id → sha256(item.content) for per-item tracking
  ```
- [ ] `src/services/diff.ts`:
  ```typescript
  function computeDiff(current: RawFetch, prevItemHashes: Map<string, string>): Diff
    // newItems: id not in prevItemHashes
    // changedItems: id in prevItemHashes but content hash differs
    // removedItemIds: id in prevItemHashes but not in current.items
  ```
- [ ] Store per-item hashes in `fetch_log.metadata` JSONB column (add to migration)
- [ ] Unit tests:
  - Empty diff when content identical
  - New items detected correctly
  - Changed items detected correctly
  - Removed items detected correctly

### Done when
`computeDiff` returns correct `Diff` for all 4 scenarios, all tests green.

---

## Phase 4 — Analyzer Plugins
**Goal:** Two analyzers working — one free (keyword), one LLM.  
**Estimated effort:** 1 day

### Tasks
- [ ] `AnalyzerPlugin` interface wired into registry
- [ ] Implement `keyword_match` analyzer (no LLM):
  - `analyzerParams.keywords: string[]` — array of terms to match
  - Scan `diff.newItems` for keyword presence (case-insensitive)
  - Return one `ChangeEvent` per matched item:
    ```
    severity: 'info'
    title: '{keyword} mentioned — {item.url}'
    summary: matching sentence from item.content
    payload: { keyword, itemId, url }
    ```
- [ ] Implement `sales_signals` analyzer (LLM):
  - Build prompt: system = sales analyst, user = diff items as JSON
  - Call AI (OpenAI/Anthropic based on env var `DEFAULT_AI_PROVIDER`)
  - Parse structured JSON response → `ChangeEvent[]`
  - Track `tokens_in`, `tokens_out` for cost monitoring
  - Hard cap: if `diff.newItems` > 20 items, truncate to 20 before sending to LLM
- [ ] Unit tests for `keyword_match` (pure, no mocks needed)
- [ ] Integration test for `sales_signals` with mocked AI response

### Done when
Both analyzers return valid `ChangeEvent[]` for a given `Diff`.

---

## Phase 5 — Notifier Plugins
**Goal:** Two notifiers working — webhook (required), email (optional v1).  
**Estimated effort:** 0.5 day

### Tasks
- [ ] `NotifierPlugin` interface wired into registry
- [ ] Implement `webhook` notifier:
  - POST `config.destination` with body from spec section 6
  - HMAC-SHA256 signature header: `X-Watcher-Signature: sha256=<hex>`
  - Retry once on 5xx (exponential backoff, max 2 attempts)
  - Throw on failure (caller logs to notif_log)
- [ ] Implement `slack_webhook` notifier:
  - POST Slack incoming webhook URL
  - Format: `{ text: "*{severity}* — {title}\n{summary}" }`
- [ ] `notif_log` INSERT after each delivery attempt (success or failure)
- [ ] Unit tests with mocked HTTP

### Done when
Webhook fires on delivery call, notif_log row inserted, signature verifiable.

---

## Phase 6 — Worker Pipeline
**Goal:** Full fetch→fingerprint→diff→analyze→notify pipeline running on demand.  
**Estimated effort:** 1 day

### Tasks
- [ ] `src/worker/pipeline.ts` — `runWatch(watchId: string): Promise<void>`:
  1. Load watch from DB
  2. `getSource(watch.source_id).fetch(watch.subject)`
  3. Load previous fetch_log fingerprint + item hashes
  4. Compute `fingerprint(current.content)`
  5. If match → INSERT fetch_log (skipped) → return
  6. `computeDiff(current, prevItemHashes)`
  7. If empty diff → INSERT fetch_log (skipped) → return
  8. `getAnalyzer(watch.analyzer_id).analyze(diff, context)`
  9. INSERT fetch_log (changed=true) + change_log × N
  10. For each ChangeEvent × each notifier → deliver + INSERT notif_log
  11. UPDATE watches.next_run_at
- [ ] Error handling: catch at each step, log to fetch_log, do not crash worker
- [ ] Wire `POST /api/v1/watches/:id/trigger` → calls `runWatch(id)` directly
- [ ] Integration test: create watch → trigger → assert fetch_log + change_log rows

### Done when
Manual trigger via API runs full pipeline end-to-end, all logs written correctly.

---

## Phase 7 — Scheduler
**Goal:** Watches run automatically on their cron schedule.  
**Estimated effort:** 0.5 day

### Tasks
- [ ] `src/worker/scheduler.ts`:
  - `node-cron` job fires every minute
  - Query: `SELECT id FROM watches WHERE next_run_at <= now() AND is_active = true`
  - Enqueue each due watch ID into pgmq queue
- [ ] `src/worker/queue.ts` — pgmq wrapper:
  - `enqueue(watchId)` — INSERT into pgmq queue table
  - `consume()` — poll for messages, call `runWatch(id)`, delete message on success
  - Concurrency: N workers (configurable via `WORKER_CONCURRENCY` env, default 3)
- [ ] pgmq setup migration (uses `pgmq` Postgres extension or manual queue table)
- [ ] Worker process starts alongside Fastify server (or as separate process via `npm run worker`)
- [ ] Test: create watch with `schedule: '* * * * *'` (every minute), wait, assert fetch_log row

### Done when
Watches run automatically. `fetch_log` rows appear without manual trigger.

---

## Phase 8 — Results API + SDR Integration
**Goal:** Parent platform can query results. SDR gateway wired to receive webhooks.  
**Estimated effort:** 1 day

### Tasks

**WatcherService side:**
- [ ] `GET /api/v1/changes` — tenant changes timeline (paginated, filterable by severity/since/until/analyzer_id)
- [ ] `GET /api/v1/watches/:id/changes` — per-watch changes
- [ ] `GET /api/v1/watches/:id/fetches` — fetch audit log

**SDR Gateway side:**
- [ ] New table migration: `research_results` in Supabase
  ```sql
  research_results (
    id uuid PK,
    tenant_id uuid FK tenants,
    user_id uuid FK users,
    watch_id text,                -- WatcherService watch id (opaque)
    company text,
    signals jsonb,                -- ChangeEvent[] payload
    severity text,
    detected_at timestamptz,
    created_at timestamptz DEFAULT now()
  )
  ```
- [ ] New gateway route: `POST /internal/watcher-webhook` (no JWT, verified by HMAC signature)
  - Verify `X-Watcher-Signature`
  - Parse `ChangeEvent` from body
  - INSERT into `research_results`
  - Broadcast via Supabase Realtime (INSERT triggers it automatically)
- [ ] New gateway route: `POST /watches` — proxy to WatcherService (create watch for user)
- [ ] New gateway route: `DELETE /watches/:id` — proxy to WatcherService (unwatch)
- [ ] Frontend: `GET /research/timeline` → fetches `research_results` from Supabase directly (RLS-protected)

### Done when
User watches company → signals auto-detected → appear in SDR frontend timeline without user action.

---

## Phase 9 — Frontend Timeline UI
**Goal:** ResearchPage shows timeline tab with persistent results and new-signal badges.  
**Estimated effort:** 1 day

### Tasks
- [ ] `ResearchPage.tsx` — add tab switcher: **New Research** / **Timeline**
- [ ] `ResearchTimeline.tsx` — fetch `research_results` from Supabase, render chronologically
  - Group by company
  - Show severity badge, title, summary, detected_at
  - "NEW" badge for results < 24h old
- [ ] `WatchButton.tsx` — on research result, toggle watch/unwatch via gateway proxy
- [ ] Supabase Realtime subscription in `ResearchTimeline` — new row → toast notification + list refresh
- [ ] Nav badge: unread change count (count `research_results` seen in last session vs. current)

### Done when
User can see historical signals, watch a company, receive real-time badge when new signal detected.

---

## Phase 10 — Hardening
**Goal:** Production-ready: rate limiting, retries, monitoring, token budget enforcement.  
**Estimated effort:** 1 day

### Tasks
- [ ] Per-tenant LLM call rate limit (in-memory leaky bucket, resets hourly)
- [ ] `analyzerParams.maxTokensIn` enforcement — truncate diff before LLM call
- [ ] Dead letter: after 3 failed notif_log attempts, mark watch as `needs_attention`, skip future runs
- [ ] `GET /api/v1/stats` endpoint — LLM calls saved (skipped / total fetches ratio)
- [ ] Graceful shutdown: drain in-flight jobs before process exit
- [ ] Structured JSON logging (pino)
- [ ] `/health` upgraded: reports queue depth, worker status, last successful run per watch
- [ ] Docker `Dockerfile` + `docker-compose.yml` (service + postgres)

---

## Delivery Summary

| Phase | What ships | Effort |
|-------|-----------|--------|
| 0 | Scaffold + DB | 0.5d |
| 1 | Watch CRUD API | 1d |
| 2 | Source plugins | 1d |
| 3 | Fingerprint + diff engine | 0.5d |
| 4 | Analyzer plugins | 1d |
| 5 | Notifier plugins | 0.5d |
| 6 | Worker pipeline | 1d |
| 7 | Scheduler | 0.5d |
| 8 | Results API + SDR wiring | 1d |
| 9 | Frontend timeline | 1d |
| 10 | Hardening | 1d |
| **Total** | | **~9 days** |

**Minimum viable slice** (phases 0–7): standalone WatcherService fetches, detects changes, calls LLM on diffs, delivers webhooks. No frontend. ~6 days.

---

## Build Order Notes

- Phases 0–5 have no dependencies on each other beyond 0. Can parallelise 1–5 across devs.
- Phase 6 requires phases 2, 3, 4, 5 complete.
- Phase 7 requires phase 6.
- Phase 8 (SDR wiring) can start in parallel with phase 7.
- Phase 9 requires phase 8.
- Phase 10 can begin any time after phase 6.
