/**
 * Apply prompt-side fixes to the LIVE train_prompts table.
 *
 * Run from gateway/ (loads .env):
 *   npm run update-prompts            # DRY RUN — shows what would change, writes nothing
 *   npm run update-prompts -- --apply # actually writes
 *
 * What it does:
 *   1. For each global (tenant_id IS NULL) row in prompt-edits.ts: applies the targeted
 *      string replacements. Each `find` must occur EXACTLY once or that row is skipped
 *      with an error (no partial writes).
 *   2. Deletes the stale tenant-override rows that mask the rich global prompts.
 *
 * Safety: dump-prompts.ts output (train_prompts.dump.json) is your backup — re-run it
 * first if you want a fresh snapshot before applying.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { EDITS, STALE_TENANT_ID, STALE_TENANT_KEYS } from './prompt-edits.js';

const FIXTURES_DIR = resolve(import.meta.dirname, 'fixtures');

const APPLY = process.argv.includes('--apply');

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('❌ Missing DATABASE_URL in env');
  process.exit(1);
}

function applyReplacements(key: string, text: string): { next: string; ok: boolean } {
  const edit = EDITS.find((e) => e.promptKey === key);
  if (!edit) return { next: text, ok: false };

  // Full-text overwrite wins — idempotent, used for rows with additive edits.
  if (edit.fullTextFile) {
    const next = readFileSync(resolve(FIXTURES_DIR, edit.fullTextFile), 'utf8');
    if (next === text) console.log(`  • full-text already current — no change`);
    else console.log(`  ✓ full-text overwrite from ${edit.fullTextFile}`);
    return { next, ok: true };
  }

  let next = text;
  let ok = true;
  for (const r of edit.replacements ?? []) {
    const count = next.split(r.find).length - 1;
    if (count === 1) {
      next = next.split(r.find).join(r.replace);
      console.log(`  ✓ [${r.tag}]`);
    } else if (count === 0 && next.includes(r.replace)) {
      console.log(`  • [${r.tag}] already applied — skip`);
    } else {
      console.error(`  ✗ [${r.tag}] expected exactly 1 match, found ${count} — SKIPPING this replacement`);
      ok = false;
    }
  }
  return { next, ok };
}

async function main(): Promise<void> {
  console.log(APPLY ? '⚠️  APPLY MODE — writing changes\n' : '🔍 DRY RUN — no writes (pass --apply to write)\n');

  const db = new Client({ connectionString });
  await db.connect();

  let updated = 0;
  let failed = 0;

  try {
    for (const edit of EDITS) {
      console.log(`\n## ${edit.promptKey}`);
      const { rows } = await db.query<{ id: string; prompt_text: string }>(
        `SELECT id, prompt_text
         FROM train_prompts
         WHERE prompt_key = $1 AND tenant_id IS NULL`,
        [edit.promptKey],
      );

      const row = rows[0];
      if (!row) {
        console.error('  ✗ global row not found');
        failed++;
        continue;
      }

      const before = row.prompt_text;
      const { next, ok } = applyReplacements(edit.promptKey, before);
      if (!ok) {
        failed++;
        continue;
      }
      console.log(`  Δ length ${before.length} -> ${next.length}`);

      if (APPLY) {
        await db.query(
          'UPDATE train_prompts SET prompt_text = $1, updated_at = now() WHERE id = $2',
          [next, row.id],
        );
      }
      updated++;
    }

    // Stale tenant-override rows
    console.log(`\n## Stale tenant overrides (${STALE_TENANT_ID})`);
    const { rows: stale } = await db.query<{ prompt_key: string }>(
      'SELECT prompt_key FROM train_prompts WHERE tenant_id = $1 AND prompt_key = ANY($2)',
      [STALE_TENANT_ID, STALE_TENANT_KEYS],
    );
    console.log(`  found: ${stale.map((r) => r.prompt_key).join(', ') || 'none'}`);
    if (APPLY && stale.length) {
      const result = await db.query(
        'DELETE FROM train_prompts WHERE tenant_id = $1 AND prompt_key = ANY($2)',
        [STALE_TENANT_ID, STALE_TENANT_KEYS],
      );
      console.log(`  ✓ deleted ${result.rowCount ?? 0} row(s)`);
    }
  } finally {
    await db.end();
  }

  console.log(`\n${APPLY ? 'Applied' : 'Would apply'}: ${updated} row(s) updated, ${failed} failed.`);
  if (failed) process.exitCode = 1;
}

void main();
