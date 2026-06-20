/**
 * Dump live train_prompts rows to disk for inspection/editing.
 *
 * Run from the gateway/ dir so .env resolves:
 *   npm run dump-prompts            (uses tsx --env-file=.env)
 *
 * Outputs (repo root, git-ignored):
 *   train_prompts.dump.json  — full rows, machine-readable
 *   train_prompts.dump.md    — human-readable, one section per key
 *   prompt-dumps/            — one .md per row
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');

// Self-contained client — only needs SUPABASE creds, not the full gateway config
// (so a partial .env without FRONTEND_URL/CORS_ORIGIN still works).
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('❌ Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in env');
  process.exit(1);
}
const supabaseAdmin = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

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

  // Per-prompt .md files (one per row) in prompt-dumps/. prompt_text is already
  // markdown, so it's written as the body verbatim under a title + scope header.
  const dumpDir = resolve(REPO_ROOT, 'prompt-dumps');
  mkdirSync(dumpDir, { recursive: true });
  for (const r of rows) {
    const filename = r.tenant_id
      ? `${r.tenant_id}__${r.prompt_key}.md`
      : `${r.prompt_key}.md`;
    const scope = r.tenant_id ? `tenant ${r.tenant_id}` : 'GLOBAL (tenant_id IS NULL)';
    const body = `# ${r.prompt_key}\n_scope: ${scope} · updated: ${r.updated_at ?? 'n/a'}_\n\n${r.prompt_text}\n`;
    writeFileSync(resolve(dumpDir, filename), body, 'utf8');
  }

  console.log(`Wrote:\n  ${jsonPath}\n  ${mdPath}\n  ${rows.length} md files -> ${dumpDir}`);
}

void main();
