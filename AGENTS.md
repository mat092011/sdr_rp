# AGENTS.md — entry point for coding agents

This file routes any coding agent (OpenAI Codex, Claude Code, Cursor, etc.) to the right
instructions. It adds nothing of its own — the linked files are authoritative.

## Read first

1. **`CLAUDE.md` (repo root)** — architecture, gateway conventions, i18n rules, multi-tenancy,
   deployment. Despite the filename it is vendor-neutral; **root rules always win**.
2. **`docs/strategy/AGENTS.md`** — required workflow for any work belonging to the Service
   Quality Strategy (phase files, testing, reports, definition of done).

## Skills

Reusable agent skills live in **`.agents/skills/<name>/SKILL.md`**.

- Claude Code discovers them via the `.claude/skills/` symlinks.
- Codex and other agents: read the `SKILL.md` directly and follow it as a procedure.

| Skill | Purpose |
|---|---|
| `.agents/skills/train-eval/SKILL.md` | Evaluate the Train feature (call-simulator prompt quality + TTS regressions) via the agent-browser CLI. Asks the user for calls-per-persona and rounds-per-call, role-plays bad/good/very-good seller personas, writes reports to `docs/strategy/test-reports/`. |
| `.agents/skills/generate-eval/SKILL.md` | Evaluate the Generate feature (cold email + sequence quality) via the agent-browser CLI. Scores eligible and ineligible inputs **separately** — combining them produced a misleading 37.5% and weeks of misdirected prompt work. Uses `/ai/generate-preflight` to classify scenarios without spending generations. |

`train-eval` depends on the **agent-browser** CLI (vercel-labs/agent-browser):
`bun add -g agent-browser && agent-browser install`, then load its live usage guide with
`agent-browser skills get core`.

## Ground rules that agents most often get wrong

- Files committed to this repo are **English-only** (chat can be any language).
- AI provider keys never reach the browser; all AI calls go through the gateway.
- A "No API key for provider" error for a tenant without keys is **expected**, not a bug.
- Prompts live in the separate **`sdr_rp_prompts`** repo — not in the database, not in this repo,
  and the admin UI views are read-only. They deploy independently of the app (artifact swap +
  SIGHUP). There are no per-tenant prompt overrides.
- Migrations are the schema source of truth (`db/migrations/*.sql`); **deploys apply them**
  via `scripts/migrate.ts` before the build. Never edit an applied migration — the runner
  checksums them and refuses. Widening a CHECK also means widening its union in
  `gateway/src/types/db.ts`.
- Branch off `main`; commit/push only when the user asks.
