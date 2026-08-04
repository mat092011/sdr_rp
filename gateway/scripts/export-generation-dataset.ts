/**
 * Dump reviewed generations as JSONL, for improving what the model produces.
 *
 * The point of the like/dislike/correct loop is this file. A liked email is an
 * example of what to keep doing; a disliked one with a reason says what went
 * wrong; a corrected one is the only record of what should have been written
 * instead. Each line carries the brief's `context_text` alongside the copy,
 * because an email judged without the facts it was written from cannot be
 * learned from — only counted.
 *
 * A script rather than an endpoint: this reads across tenants, and the output is
 * training data, not a dashboard. Both are reasons to keep it behind shell
 * access to the box rather than behind a role check in the browser.
 *
 *   cd gateway && bun --env-file=.env scripts/export-generation-dataset.ts \
 *     --since 2026-01-01 --only liked,disliked,corrected --out /tmp/dataset.jsonl
 *
 * Defaults to everything carrying a verdict, all tenants, stdout.
 */
import { writeFile } from 'node:fs/promises';
import { closeDb } from '../src/lib/db.js';
import { datasetRows } from '../src/services/generated-email.service.js';

type Bucket = 'liked' | 'disliked' | 'corrected';
const BUCKETS: Bucket[] = ['liked', 'disliked', 'corrected'];

function arg(name: string): string | undefined {
  const flag = `--${name}`;
  const index = process.argv.indexOf(flag);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  // `--out --since x` is a typo, not a filename called "--since".
  return value && !value.startsWith('--') ? value : undefined;
}

async function main(): Promise<void> {
  const sinceRaw = arg('since');
  const since = sinceRaw ? new Date(sinceRaw) : undefined;
  if (since && Number.isNaN(since.getTime())) {
    console.error(`Invalid --since "${sinceRaw}". Use an ISO date, e.g. 2026-01-01.`);
    process.exit(1);
  }

  const onlyRaw = arg('only');
  const only = onlyRaw
    ? (onlyRaw.split(',').map((value) => value.trim()) as Bucket[])
    : undefined;
  const invalid = only?.filter((bucket) => !BUCKETS.includes(bucket)) ?? [];
  if (invalid.length) {
    console.error(`Unknown --only value(s): ${invalid.join(', ')}. Valid: ${BUCKETS.join(', ')}.`);
    process.exit(1);
  }

  const rows = await datasetRows({
    ...(since ? { since } : {}),
    ...(arg('tenant') ? { tenantId: arg('tenant')! } : {}),
    ...(only ? { only } : {}),
  });

  const jsonl = rows.map((row) => JSON.stringify(row)).join('\n');
  const out = arg('out');
  if (out) {
    await writeFile(out, jsonl ? `${jsonl}\n` : '', 'utf8');
  } else {
    process.stdout.write(jsonl ? `${jsonl}\n` : '');
  }

  // Counts on stderr, so `> file` stays clean while a run that produced four
  // rows is still obvious. Silence here is how an empty export goes unnoticed.
  const counts = {
    total: rows.length,
    liked: rows.filter((row) => row.liked === true).length,
    disliked: rows.filter((row) => row.liked === false).length,
    corrected: rows.filter((row) => row.correctedEmails !== null).length,
    withContext: rows.filter((row) => !!row.contextText).length,
  };
  console.error(
    `rows=${counts.total} liked=${counts.liked} disliked=${counts.disliked} ` +
      `corrected=${counts.corrected} withContext=${counts.withContext}` +
      (out ? ` → ${out}` : ''),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
