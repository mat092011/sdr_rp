/**
 * One-time export of every prompt out of Postgres and into the sdr_rp_prompts repo.
 *
 * Replaces dump-prompts.ts, which wrote git-ignored dumps and so never gave the prompts a history.
 * After this runs and the output is committed, the repo becomes the source of truth and the
 * prompt tables can be dropped.
 *
 * Run from gateway/ so .env resolves:
 *   bun --env-file=.env scripts/export-prompts.ts [promptsRepoRoot] [archiveDir]
 *
 * Outputs:
 *   <promptsRepoRoot>/prompts/train/<key>.md   global train_prompts (tenant_id IS NULL)
 *   <promptsRepoRoot>/prompts/ai/<key>.md      all ai_prompts
 *   <archiveDir>/tenant-prompt-archive-<date>.json   every per-tenant row (CUSTOMER DATA)
 *
 * Defaults: promptsRepoRoot = ../sdr_rp_prompts (sibling checkout), archiveDir = CWD.
 * The archive deliberately defaults outside both repos — it must not be committed.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { getContractEntry, ALL_PROMPT_KEYS } from '../src/lib/prompt-contract.js';

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');
const promptsRoot = process.argv[2]
  ? resolve(process.argv[2])
  : resolve(REPO_ROOT, '..', 'sdr_rp_prompts');
const archiveDir = process.argv[3] ? resolve(process.argv[3]) : process.cwd();

// Self-contained client — only needs DATABASE_URL, not the full gateway config, so a partial .env
// (or a one-off PROD_DATABASE_URL on the server) is enough.
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('❌ Missing DATABASE_URL in env');
  process.exit(1);
}

interface TrainRow {
  prompt_key: string;
  prompt_text: string;
}
interface AiRow {
  prompt_key: string;
  prompt_text: string;
  category: string;
  description: string | null;
}

/** YAML frontmatter + body. Values are quoted so a colon in a description cannot break parsing. */
function toMarkdown(meta: Record<string, string>, body: string): string {
  const lines = Object.entries(meta).map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
  return `---\n${lines.join('\n')}\n---\n${body}\n`;
}

function writePrompt(kind: 'train' | 'ai', row: { prompt_key: string; prompt_text: string }, meta: Record<string, string>): void {
  const dir = resolve(promptsRoot, 'prompts', kind);
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, `${row.prompt_key}.md`), toMarkdown(meta, row.prompt_text), 'utf8');
}

async function main(): Promise<void> {
  const db = new Client({ connectionString });
  await db.connect();

  const seen = new Set<string>();

  try {
    // ── global train prompts ────────────────────────────────────────────────
    const { rows: train } = await db.query<TrainRow>(
      'SELECT prompt_key, prompt_text FROM train_prompts WHERE tenant_id IS NULL ORDER BY prompt_key',
    );
    for (const row of train) {
      seen.add(row.prompt_key);
      writePrompt('train', row, { key: row.prompt_key, kind: 'train', category: 'train', description: '' });
    }
    console.log(`✓ ${train.length} train prompt(s) -> ${resolve(promptsRoot, 'prompts', 'train')}`);

    // ── ai prompts ──────────────────────────────────────────────────────────
    const { rows: ai } = await db.query<AiRow>(
      'SELECT prompt_key, prompt_text, category, description FROM ai_prompts ORDER BY category, prompt_key',
    );
    for (const row of ai) {
      seen.add(row.prompt_key);
      writePrompt('ai', row, {
        key: row.prompt_key,
        kind: 'ai',
        category: row.category,
        description: row.description ?? '',
      });
    }
    console.log(`✓ ${ai.length} ai prompt(s) -> ${resolve(promptsRoot, 'prompts', 'ai')}`);

    // ── drift between the DB and the contract ───────────────────────────────
    // Warn rather than fail: the export is the one chance to notice either side is stale, but a
    // half-finished export is worse than a noisy one.
    const missing = ALL_PROMPT_KEYS.filter((k) => !seen.has(k));
    const unknown = [...seen].filter((k) => !getContractEntry(k));
    if (missing.length) console.warn(`⚠ ${missing.length} contract key(s) have no row in the DB: ${missing.join(', ')}`);
    if (unknown.length) console.warn(`⚠ ${unknown.length} DB row(s) are not in the contract: ${unknown.join(', ')}`);
    if (!missing.length && !unknown.length) console.log('✓ DB keys and contract keys match exactly');

    // ── tenant archive ──────────────────────────────────────────────────────
    const { rows: overrides } = await db.query(
      'SELECT * FROM train_prompts WHERE tenant_id IS NOT NULL ORDER BY tenant_id, prompt_key',
    );
    const { rows: defaults } = await db.query(
      'SELECT * FROM tenant_prompt_defaults ORDER BY tenant_id, prompt_key',
    );

    const date = new Date().toISOString().slice(0, 10);
    const archivePath = resolve(archiveDir, `tenant-prompt-archive-${date}.json`);
    mkdirSync(archiveDir, { recursive: true });
    writeFileSync(
      archivePath,
      `${JSON.stringify({ exportedAt: new Date().toISOString(), trainPromptOverrides: overrides, tenantPromptDefaults: defaults }, null, 2)}\n`,
      'utf8',
    );

    const tenantRowCount = overrides.length + defaults.length;
    console.log(`\n✓ tenant archive -> ${archivePath}`);
    if (tenantRowCount === 0) {
      console.log('  (0 rows — no tenant ever overrode a prompt, so nothing is lost by dropping the tables)');
    } else {
      console.warn(
        `\n⚠ ${tenantRowCount} TENANT ROW(S) ARCHIVED — this is CUSTOMER DATA.\n` +
          '  It is the ONLY copy once the prompt tables are dropped.\n' +
          '  Do NOT commit it to either repo. Store it somewhere durable and review it before the drop migration.',
      );
    }
  } finally {
    await db.end();
  }
}

void main();
