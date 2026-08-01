/**
 * Refresh gateway/src/prompts/baseline.json from a prompts-repo release tag.
 *
 *   bun gateway/scripts/refresh-baseline.ts v2026.08.01-1
 *
 * The baseline is the **floor**, not the delivery path: what serves in staging and prod comes
 * from PROMPTS_DIR. It matters in exactly two situations — a freshly provisioned server before
 * its first artifact lands, and a server whose artifact the loader rejected. Both are rare, so
 * this is deliberate and manual.
 *
 * It used to be a workflow that opened a pull request per prompt release. Nobody merged them,
 * nine piled up, and the baseline went stale anyway — which is what staging quietly fell back to
 * on 2026-08-01. A command you run when you mean it beats a robot you have learned to ignore.
 *
 * Reads from the sibling checkout (the documented layout), so it needs no token and no network.
 * Run `git fetch --tags` in sdr_rp_prompts first if the tag is new.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');
const PROMPTS_REPO = resolve(REPO_ROOT, '..', 'sdr_rp_prompts');
const OUT = resolve(REPO_ROOT, 'gateway', 'src', 'prompts', 'baseline.json');

const tag = process.argv[2];
if (!tag) {
  console.error('usage: bun gateway/scripts/refresh-baseline.ts <tag>   e.g. v2026.08.01-1');
  process.exit(1);
}
if (!/^v\d{4}\.\d{2}\.\d{2}-\d+$/.test(tag)) {
  console.error(`✗ "${tag}" is not a release tag (expected vYYYY.MM.DD-N)`);
  process.exit(1);
}

let raw: string;
try {
  raw = execFileSync('git', ['-C', PROMPTS_REPO, 'show', `${tag}:generated/prompts.json`], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
} catch {
  console.error(`✗ cannot read ${tag} from ${PROMPTS_REPO}`);
  console.error('  Check the sibling checkout exists and run: git -C ../sdr_rp_prompts fetch --tags');
  process.exit(1);
}

const bundle = JSON.parse(raw) as Record<string, unknown> & {
  train: Record<string, string>;
  ai: Record<string, string>;
};

// The committed artifact carries version "dev" — stamping happens at deploy time — so copying it
// verbatim would leave the baseline claiming to be an unreleased build.
bundle.version = tag;

const previous = (() => {
  try {
    return (JSON.parse(readFileSync(OUT, 'utf8')) as { version?: string }).version ?? 'none';
  } catch {
    return 'none';
  }
})();

writeFileSync(OUT, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');

const count = Object.keys(bundle.train).length + Object.keys(bundle.ai).length;
console.log(`✓ baseline ${previous} -> ${tag} (${count} prompts) -> ${OUT}`);
console.log('  Commit it on a branch; it ships with the next app release.');
