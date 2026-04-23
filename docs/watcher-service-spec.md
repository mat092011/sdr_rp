# WatcherService — Specification

Generic subscription-alert microservice. Scrapes configured sources on a schedule, detects changes via content hashing, calls LLM only on diffs, delivers notifications via pluggable channels.

Designed to be domain-agnostic: the SDR platform uses it for company signal monitoring, but any alert-based scraping use case can plug in a new Source + Analyzer pair.

---

## 1. Responsibilities

| Responsibility | Description |
|---|---|
| **Watch management** | CRUD for subscriptions (what to watch, how often) |
| **Scheduled fetching** | Pull raw data from configured sources on cron |
| **Change detection** | Hash raw content; skip downstream processing if unchanged |
| **Diff extraction** | Isolate only new/changed content since last fetch |
| **LLM analysis** | Analyze diff via pluggable analyzer (not full re-analysis) |
| **Result storage** | Append-only log of detected changes per watch |
| **Notification delivery** | Push alerts via pluggable channel adapters |
| **Webhook emission** | Emit structured events for parent services to consume |

---

## 2. Architecture

```
┌──────────────────────────────────────────────────────┐
│                   WatcherService                      │
│                                                       │
│  REST API        Scheduler         Worker Pool        │
│  ──────────      ─────────         ───────────        │
│  CRUD watches    pg_cron / node-   N parallel jobs    │
│  Query results   cron triggers     per tick           │
│  Webhook config  job queue         Source → Hash →    │
│  Manual trigger  (BullMQ/pgmq)     Diff → Analyze →  │
│                                    Notify             │
│                                                       │
│  ┌────────────┐  ┌─────────────┐  ┌───────────────┐  │
│  │  Sources   │  │  Analyzers  │  │   Notifiers   │  │
│  │  (plugins) │  │  (plugins)  │  │   (plugins)   │  │
│  └────────────┘  └─────────────┘  └───────────────┘  │
└────────────────────────┬─────────────────────────────┘
                         │
          ┌──────────────▼──────────────┐
          │     PostgreSQL (own DB)      │
          │  watches · fetch_log ·       │
          │  change_log · notif_log      │
          └─────────────────────────────┘
```

**Deployment:** Standalone Node.js (Fastify) service. Own PostgreSQL instance. No shared DB with parent platform. Communicates with parent via REST webhooks or parent calling WatcherService REST API.

---

## 3. Core Concepts

### Watch
A subscription: who watches what, using which source, how often.

### Source
A plugin that fetches raw string content for a given subject (company name, URL, RSS feed, keyword, etc.). Each source implements one interface.

### Fingerprint
SHA-256 of normalized raw content. Compared to stored fingerprint to detect changes without LLM.

### Diff
Delta between current raw content and last-seen raw content. Only new/changed items. Passed to Analyzer.

### Analyzer
A plugin that takes a diff + watch context → returns structured `ChangeEvent[]`. May call LLM. Domain-specific.

### ChangeEvent
Normalized output of an Analyzer. Schema is generic; `payload` is domain-specific JSON.

### Notifier
A plugin that delivers a `ChangeEvent` to a destination (webhook, email, Supabase Realtime, Slack, etc.).

---

## 4. Plugin Interfaces (TypeScript)

```typescript
// ── Source ──────────────────────────────────────────────────────────────────
interface SourcePlugin {
  id: string                    // e.g. "google_news_rss", "linkedin_company"
  fetch(subject: SourceSubject): Promise<RawFetch>
}

interface SourceSubject {
  query: string                 // company name, keyword, URL, etc.
  params?: Record<string, unknown>
}

interface RawFetch {
  content: string               // raw text/html/json — normalized to string
  items: RawItem[]              // individual items if source is feed-based
  fetchedAt: Date
}

interface RawItem {
  id: string                    // stable unique id (guid, url, hash of title+date)
  content: string
  publishedAt?: Date
  url?: string
  metadata?: Record<string, unknown>
}

// ── Analyzer ─────────────────────────────────────────────────────────────────
interface AnalyzerPlugin {
  id: string                    // e.g. "sales_signals", "price_change", "keyword_match"
  analyze(diff: Diff, context: WatchContext): Promise<ChangeEvent[]>
}

interface Diff {
  newItems: RawItem[]           // items not seen in previous fetch
  changedItems: RawItem[]       // items whose content changed
  removedItemIds: string[]      // ids present before, gone now
  fullContent: string           // full current content (for context window if needed)
}

interface WatchContext {
  watchId: string
  tenantId: string
  subject: SourceSubject
  analyzerParams?: Record<string, unknown>  // domain-specific config
}

interface ChangeEvent {
  severity: 'info' | 'low' | 'medium' | 'high'
  title: string
  summary: string
  payload: Record<string, unknown>   // domain-specific structured data
  sourceItemIds: string[]            // traceability back to raw items
}

// ── Notifier ──────────────────────────────────────────────────────────────────
interface NotifierPlugin {
  id: string                    // e.g. "webhook", "email", "supabase_realtime", "slack"
  deliver(event: ChangeEvent, config: NotifierConfig): Promise<void>
}

interface NotifierConfig {
  destination: string           // URL, email address, channel id, etc.
  params?: Record<string, unknown>
}
```

---

## 5. Database Schema

All tables in WatcherService's own PostgreSQL. No RLS (service-internal). Caller identity enforced at REST API layer via API key.

```sql
-- ── watches ──────────────────────────────────────────────────────────────────
CREATE TABLE watches (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       text NOT NULL,            -- opaque; WatcherService doesn't own tenants
  owner_id        text NOT NULL,            -- opaque user/entity id from caller
  label           text NOT NULL,            -- human name, e.g. "Acme Corp signals"
  source_id       text NOT NULL,            -- plugin id
  subject         jsonb NOT NULL,           -- SourceSubject
  analyzer_id     text NOT NULL,            -- plugin id
  analyzer_params jsonb DEFAULT '{}',       -- passed to AnalyzerPlugin.analyze()
  notifiers       jsonb DEFAULT '[]',       -- array of { notifierId, config }
  schedule        text NOT NULL,            -- cron expression, e.g. '0 9 * * *'
  is_active       boolean DEFAULT true,
  next_run_at     timestamptz,
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now()
);

CREATE INDEX idx_watches_tenant     ON watches(tenant_id);
CREATE INDEX idx_watches_next_run   ON watches(next_run_at) WHERE is_active = true;

-- ── fetch_log ────────────────────────────────────────────────────────────────
-- Append-only. Every fetch attempt recorded.
CREATE TABLE fetch_log (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  watch_id        uuid NOT NULL REFERENCES watches(id),
  source_id       text NOT NULL,
  status          text NOT NULL,            -- 'ok' | 'error' | 'skipped'
  fingerprint     text,                     -- SHA-256 of normalized content
  fingerprint_prev text,                    -- previous fingerprint for audit
  changed         boolean DEFAULT false,    -- false = fingerprint match, LLM skipped
  item_count      int DEFAULT 0,
  new_item_count  int DEFAULT 0,
  error           text,
  duration_ms     int,
  fetched_at      timestamptz DEFAULT now()
);

CREATE INDEX idx_fetch_log_watch    ON fetch_log(watch_id, fetched_at DESC);

-- ── change_log ────────────────────────────────────────────────────────────────
-- Append-only. One row per ChangeEvent emitted by Analyzer.
CREATE TABLE change_log (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  watch_id        uuid NOT NULL REFERENCES watches(id),
  fetch_log_id    uuid NOT NULL REFERENCES fetch_log(id),
  tenant_id       text NOT NULL,
  analyzer_id     text NOT NULL,
  severity        text NOT NULL,            -- 'info'|'low'|'medium'|'high'
  title           text NOT NULL,
  summary         text NOT NULL,
  payload         jsonb NOT NULL,           -- domain-specific structured output
  source_item_ids text[] DEFAULT '{}',
  tokens_in       int DEFAULT 0,
  tokens_out      int DEFAULT 0,
  ai_model        text,
  detected_at     timestamptz DEFAULT now()
);

CREATE INDEX idx_change_log_watch   ON change_log(watch_id, detected_at DESC);
CREATE INDEX idx_change_log_tenant  ON change_log(tenant_id, detected_at DESC);

-- ── notif_log ────────────────────────────────────────────────────────────────
-- One row per delivery attempt per notifier per change event.
CREATE TABLE notif_log (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  change_log_id   uuid NOT NULL REFERENCES change_log(id),
  notifier_id     text NOT NULL,
  destination     text NOT NULL,
  status          text NOT NULL,            -- 'ok' | 'error' | 'retry'
  attempt         int DEFAULT 1,
  error           text,
  delivered_at    timestamptz DEFAULT now()
);

CREATE INDEX idx_notif_log_change   ON notif_log(change_log_id);
```

---

## 6. REST API

Base path: `/api/v1`
Auth: `Authorization: Bearer <api_key>` — API key scoped to `tenant_id`.

### Watches

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/watches` | Create watch |
| `GET` | `/watches` | List watches for tenant |
| `GET` | `/watches/:id` | Get single watch |
| `PATCH` | `/watches/:id` | Update schedule / config |
| `DELETE` | `/watches/:id` | Deactivate (soft delete) |
| `POST` | `/watches/:id/trigger` | Manual immediate run |

### Results

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/watches/:id/changes` | Paginated change_log for watch |
| `GET` | `/changes` | All changes for tenant (timeline view) |
| `GET` | `/watches/:id/fetches` | Fetch history (audit/debug) |

### Query params for `/changes`
```
?severity=high,medium
?since=2026-04-01T00:00:00Z
?until=2026-04-23T00:00:00Z
?analyzer_id=sales_signals
?page=1&limit=50
```

### Webhooks (outbound)
WatcherService POSTs to caller-configured URL on each new `ChangeEvent`:

```json
{
  "event": "change.detected",
  "watchId": "uuid",
  "tenantId": "...",
  "change": {
    "id": "uuid",
    "severity": "high",
    "title": "Acme Corp — New Funding Signal",
    "summary": "Series B $40M announced...",
    "payload": { ... },
    "detectedAt": "2026-04-23T09:00:00Z"
  }
}
```

---

## 7. Worker Pipeline

```
Scheduler tick (every minute)
    │
    ├── Query: watches WHERE next_run_at <= now() AND is_active = true
    │
    └── For each due watch → enqueue job (BullMQ / pgmq)
              │
              ▼
         Worker picks job
              │
              ├─ 1. SOURCE FETCH
              │     sourcePlugin.fetch(watch.subject)
              │     → RawFetch { content, items[], fetchedAt }
              │
              ├─ 2. FINGERPRINT CHECK
              │     fingerprint = sha256(normalize(content))
              │     compare to fetch_log latest fingerprint for this watch
              │     if equal → log fetch_log(status='skipped', changed=false)
              │               → update watches.next_run_at
              │               → STOP (no LLM call)
              │
              ├─ 3. DIFF EXTRACTION
              │     newItems = items not in previous fetch_log item ids
              │     changedItems = items whose content hash changed
              │     removedIds = ids in prev not in current
              │     if diff is empty → treat as skipped
              │
              ├─ 4. ANALYZER
              │     analyzerPlugin.analyze(diff, context)
              │     → ChangeEvent[]
              │     (LLM called here only if diff non-empty)
              │
              ├─ 5. PERSIST
              │     INSERT fetch_log (changed=true, fingerprint, counts)
              │     INSERT change_log × N (one per ChangeEvent)
              │
              ├─ 6. NOTIFY
              │     For each ChangeEvent × each watch.notifiers:
              │       notifierPlugin.deliver(event, config)
              │       INSERT notif_log
              │
              └─ 7. SCHEDULE NEXT
                    UPDATE watches SET next_run_at = now() + interval(schedule)
```

---

## 8. Built-in Plugins

### Sources (ship with service)

| ID | Fetches | Notes |
|----|---------|-------|
| `google_news_rss` | `https://news.google.com/rss/search?q={query}` | Free, no key |
| `rss_feed` | Any RSS/Atom URL | Generic feed reader |
| `http_page` | Any URL (raw HTML) | Requires cheerio for text extraction |
| `hn_algolia` | Hacker News Algolia API | Free, query-based |

### Analyzers

| ID | What it does | LLM? |
|----|-------------|-------|
| `keyword_match` | Regex/keyword detection on diff | No — pure string match |
| `llm_summary` | Generic LLM summarization of diff | Yes |
| `sales_signals` | SDR-specific: extracts buying signals, suggests frameworks | Yes |

### Notifiers

| ID | Delivers to |
|----|-------------|
| `webhook` | HTTP POST to configured URL |
| `email_resend` | Email via Resend API |
| `slack_webhook` | Slack incoming webhook |
| `supabase_realtime` | INSERT into caller's Supabase table (triggers Realtime) |

---

## 9. LLM Cost Controls

| Control | Implementation |
|---------|---------------|
| **Skip if no diff** | Fingerprint check before Analyzer call — most runs cost $0 |
| **Diff-only context** | Pass only `diff.newItems` to LLM, not full page content |
| **Token budget** | `analyzerParams.maxTokensIn` caps prompt size; truncate diff if exceeded |
| **Model tier config** | Per-watch `analyzerParams.model` — cheap model for low-severity watches |
| **Rate limiter** | Per-tenant LLM calls/hour cap enforced in worker |
| **Batch option** | `keyword_match` analyzer costs $0; use it as pre-filter before `llm_summary` |

---

## 10. SDR Platform Integration

WatcherService runs as sidecar to existing gateway. Integration points:

```
SDR Gateway                          WatcherService
───────────                          ──────────────
POST /ai/research                →   (one-off, unchanged)
                                     
POST /watches  ←─────────────────    User clicks "Watch this company"
  source_id: "google_news_rss"       WatcherService creates watch
  analyzer_id: "sales_signals"       
  notifiers: [{ webhook → gateway }] 

                         ┌───────────────────────────────────┐
                         │  Cron fires every morning         │
                         │  Fetch RSS → hash → diff → LLM   │
                         │  POST webhook → gateway           │
                         └───────────────────────────────────┘

Gateway receives webhook  →   INSERT into research_results (SDR DB)
                          →   Supabase Realtime broadcast to user
                          →   "New signals detected" badge in UI
```

---

## 11. Environment Variables

```
# Server
PORT=3010
NODE_ENV=production

# Database (own instance)
DATABASE_URL=postgresql://...

# Queue
REDIS_URL=redis://...          # if using BullMQ
# or: PGMQ=true                # use pgmq (postgres-based queue, no Redis)

# AI (for LLM analyzers)
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
GEMINI_API_KEY=
DEFAULT_AI_PROVIDER=openai
DEFAULT_AI_MODEL=gpt-4o-mini   # cheap default

# Auth
API_KEY_SECRET=                 # used to validate inbound API keys
WEBHOOK_SIGNING_SECRET=         # HMAC-SHA256 signature on outbound webhooks

# Optional
SENTRY_DSN=
LOG_LEVEL=info
```

---

## 12. Tech Stack

| Layer | Choice | Reason |
|-------|--------|--------|
| Runtime | Node.js 22 + TypeScript | Same as gateway, shared types possible |
| HTTP | Fastify 5 | Same as gateway |
| Queue | pgmq (postgres-based) | No Redis dependency; fits existing Postgres-first stack |
| Scheduler | node-cron inside worker | Simple; pg_cron alternative if running on Supabase |
| ORM | Postgres.js (raw SQL) | Lightweight, type-safe with Zod |
| Scraping | undici + cheerio | Fast HTTP, HTML parsing |
| Hashing | Node.js `crypto.createHash('sha256')` | Built-in, zero deps |
| Feed parsing | `fast-xml-parser` | RSS/Atom parsing |

---

## 13. Out of Scope (v1)

- Browser JS rendering (Playwright) — use http_page source for static pages only
- Full-text search across change_log — use DB LIKE or add pg_trgm later
- Multi-region deployment
- Per-watch LLM provider config (tenant-level only in v1)
- Rate limiting per source domain (add in v2 if scraping at scale)
