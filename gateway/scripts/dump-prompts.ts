/**
 * Dump live train_prompts rows to disk for inspection/editing.
 *
 * Run from the gateway/ dir so .env resolves:
 *   npm run dump-prompts            (uses tsx --env-file=.env)
 *
 * Outputs (repo root, git-ignored):
 *   train_prompts.dump.json  — full rows, machine-readable
 *   train_prompts.dump.md    — human-readable, one section per key
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { supabaseAdmin } from '../src/lib/supabase.js';

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');

interface PromptRow {
  prompt_key: string;
  prompt_text: string;
  tenant_id: string | null;
  updated_at: string | null;
}

async function main(): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from('train_prompts')
    .select('prompt_key, prompt_text, tenant_id, updated_at')
    .order('tenant_id', { ascending: true, nullsFirst: true })
    .order('prompt_key', { ascending: true });

  if (error) {
    console.error('❌ Query failed:', error.message);
    process.exit(1);
  }

  const rows = (data ?? []) as PromptRow[];
  console.log(`Fetched ${rows.length} train_prompts rows`);

  const jsonPath = resolve(REPO_ROOT, 'train_prompts.dump.json');
  writeFileSync(jsonPath, JSON.stringify(rows, null, 2), 'utf8');

  const md = rows
    .map((r) => {
      const scope = r.tenant_id ? `tenant ${r.tenant_id}` : 'GLOBAL (tenant_id IS NULL)';
      return `## ${r.prompt_key}\n_scope: ${scope} · updated: ${r.updated_at ?? 'n/a'}_\n\n\`\`\`\n${r.prompt_text}\n\`\`\``;
    })
    .join('\n\n---\n\n');
  const mdPath = resolve(REPO_ROOT, 'train_prompts.dump.md');
  writeFileSync(mdPath, `# Live train_prompts dump\n\n${md}\n`, 'utf8');

  console.log(`Wrote:\n  ${jsonPath}\n  ${mdPath}`);
}

void main();
