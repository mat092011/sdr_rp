/**
 * Bans raw Tailwind palette classes from growing back.
 *
 * `bg-green-50`, `text-red-700`, `border-amber-200` and friends do not
 * participate in theming at all: they are baked light-mode values that render
 * identically in dark mode. A success banner written that way is pale green text
 * on a pale green card whichever theme the user picked. The semantic state
 * tokens in `src/index.css` (`bg-success-surface text-success-on`, …) exist so
 * there is something to reach for instead.
 *
 * WHY A RATCHET RATHER THAN A BAN. There are a few hundred of these already, in
 * screens that are scheduled to be redesigned anyway (redesign roadmap §4.1
 * migrates a screen's markup in the screen's own phase). Rewriting them all now
 * would be work done twice. So the rule is:
 *
 *   - a file may not have MORE occurrences than its recorded baseline;
 *   - a file not in the baseline may not have ANY.
 *
 * The count can only go down. `--update` rewrites the baseline but refuses to
 * record an increase, which is the whole difference between a ratchet and a
 * rubber stamp.
 *
 * WHERE IT RUNS. `bun run build`, ahead of `vite build` so it fails in about a
 * second rather than after two full bundles. That is the one command that runs
 * both locally (it is in CLAUDE.md's quality trio) and on every deploy — this
 * repo has no test CI to hang it off.
 *
 * Also runnable on its own while migrating a screen:
 *
 *     bun scripts/check-palette.ts            # check
 *     bun scripts/check-palette.ts --update   # re-record, downward only
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = new URL('../src/', import.meta.url).pathname;
const BASELINE = new URL('../palette-baseline.json', import.meta.url).pathname;

/**
 * Tailwind's default palette families. `brand` is ours and is theme-aware, so it
 * is deliberately absent. `white`/`black` are absent too: they are not part of a
 * numbered scale and a `text-white` on a brand-coloured button is correct.
 */
const FAMILIES = [
  'slate', 'gray', 'zinc', 'neutral', 'stone',
  'red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal',
  'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose',
];

const UTILITIES = [
  'bg', 'text', 'border', 'ring', 'from', 'to', 'via', 'divide', 'outline',
  'decoration', 'shadow', 'fill', 'stroke', 'accent', 'caret', 'placeholder',
];

const PATTERN = new RegExp(
  `\\b(?:${UTILITIES.join('|')})-(?:${FAMILIES.join('|')})-(?:50|[1-9]00)\\b`,
  'g',
);

type Baseline = Record<string, number>;

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...sourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

/**
 * Comments are stripped before counting. A doc comment explaining *why*
 * `bg-amber-100` was replaced is not a violation, and without this the check
 * blocks precisely the people documenting a migration away from it.
 *
 * The line-comment rule ignores `//` preceded by `:` so that a URL inside a
 * string is not treated as the start of a comment — otherwise
 * `href="https://…" className="bg-red-500"` would have its real violation eaten.
 */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function currentCounts(): Baseline {
  const counts: Baseline = {};
  for (const file of sourceFiles(SRC)) {
    const hits = stripComments(readFileSync(file, 'utf8')).match(PATTERN);
    if (hits?.length) counts[relative(SRC, file)] = hits.length;
  }
  return counts;
}

/** `null` distinguishes "no baseline recorded yet" from "recorded, and empty". */
function readBaseline(): Baseline | null {
  try {
    return JSON.parse(readFileSync(BASELINE, 'utf8')) as Baseline;
  } catch {
    return null;
  }
}

function writeBaseline(counts: Baseline): void {
  const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(BASELINE, `${JSON.stringify(sorted, null, 2)}\n`);
}

const counts = currentCounts();
const recorded = readBaseline();
const total = Object.values(counts).reduce((a, b) => a + b, 0);

// Bootstrapping: with no baseline on disk every file reads as a rise from zero,
// so the downward-only guard would make the ratchet impossible to start. A
// missing file is the one case where whatever is there becomes the starting mark.
if (recorded === null) {
  if (!process.argv.includes('--update')) {
    console.error(`No palette-baseline.json. Record the starting mark first:\n`);
    console.error('    bun scripts/check-palette.ts --update\n');
    process.exit(1);
  }
  writeBaseline(counts);
  console.log(`palette baseline created: ${total} occurrences in ${Object.keys(counts).length} files.`);
  process.exit(0);
}

const baseline = recorded;
const budget = Object.values(baseline).reduce((a, b) => a + b, 0);

const regressions = Object.entries(counts)
  .filter(([file, n]) => n > (baseline[file] ?? 0))
  .sort(([, a], [, b]) => b - a);

if (process.argv.includes('--update')) {
  if (regressions.length) {
    console.error('palette baseline: refusing to record an increase.\n');
    for (const [file, n] of regressions) {
      console.error(`  ${file}: ${baseline[file] ?? 0} → ${n}`);
    }
    console.error('\nThe baseline only ratchets down. Replace these with the semantic tokens');
    console.error('in src/index.css instead of recording them.');
    process.exit(1);
  }
  writeBaseline(counts);
  console.log(`palette baseline updated: ${total} occurrences in ${Object.keys(counts).length} files (was ${budget}).`);
  process.exit(0);
}

if (regressions.length) {
  console.error('Raw Tailwind palette classes are banned from growing.\n');
  for (const [file, n] of regressions) {
    const was = baseline[file];
    console.error(
      was === undefined
        ? `  ${file}: ${n} added (this file had none)`
        : `  ${file}: ${was} → ${n}`,
    );
  }
  console.error('\nThese render identically in both themes, so they read as broken on one of them.');
  console.error('Use the semantic tokens instead — see the token layer in src/index.css:\n');
  console.error('    bg-success-surface  border-success-border  text-success-on');
  console.error('    ...and the same shape for info / warning / danger / brand.\n');
  console.error('If you removed some elsewhere and genuinely need to re-record:');
  console.error('    bun scripts/check-palette.ts --update\n');
  process.exit(1);
}

const cleared = Object.entries(baseline).filter(([f, n]) => n > (counts[f] ?? 0)).length;
console.log(
  `palette: ${total}/${budget} occurrences${cleared ? `, ${cleared} file(s) improved — run --update to bank it` : ''}`,
);
