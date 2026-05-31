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
import { createClient } from '@supabase/supabase-js';
import { EDITS, STALE_TENANT_ID, STALE_TENANT_KEYS } from './prompt-edits.js';

const FIXTURES_DIR = resolve(import.meta.dirname, 'fixtures');

const APPLY = process.argv.includes('--apply');

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('❌ Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in env');
  process.exit(1);
}
const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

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

  let updated = 0;
  let failed = 0;

  for (const edit of EDITS) {
    console.log(`\n## ${edit.promptKey}`);
    const { data, error } = await db
      .from('train_prompts')
      .select('id, prompt_text')
      .eq('prompt_key', edit.promptKey)
      .is('tenant_id', null)
      .maybeSingle();

    if (error || !data) {
      console.error(`  ✗ global row not found (${error?.message ?? 'no row'})`);
      failed++;
      continue;
    }

    const before = data.prompt_text as string;
    const { next, ok } = applyReplacements(edit.promptKey, before);
    if (!ok) {
      failed++;
      continue;
    }
    console.log(`  Δ length ${before.length} -> ${next.length}`);

    if (APPLY) {
      const { error: upErr } = await db
        .from('train_prompts')
        .update({ prompt_text: next, updated_at: new Date().toISOString() })
        .eq('id', data.id);
      if (upErr) {
        console.error(`  ✗ update failed: ${upErr.message}`);
        failed++;
        continue;
      }
    }
    updated++;
  }

  // Stale tenant-override rows
  console.log(`\n## Stale tenant overrides (${STALE_TENANT_ID})`);
  const { data: stale } = await db
    .from('train_prompts')
    .select('prompt_key')
    .eq('tenant_id', STALE_TENANT_ID)
    .in('prompt_key', STALE_TENANT_KEYS);
  console.log(`  found: ${(stale ?? []).map((r) => r.prompt_key).join(', ') || 'none'}`);
  if (APPLY && stale && stale.length) {
    const { error: delErr } = await db
      .from('train_prompts')
      .delete()
      .eq('tenant_id', STALE_TENANT_ID)
      .in('prompt_key', STALE_TENANT_KEYS);
    if (delErr) console.error(`  ✗ delete failed: ${delErr.message}`);
    else console.log(`  ✓ deleted ${stale.length} row(s)`);
  }

  console.log(`\n${APPLY ? 'Applied' : 'Would apply'}: ${updated} row(s) updated, ${failed} failed.`);
  if (failed) process.exitCode = 1;
}

void main();
