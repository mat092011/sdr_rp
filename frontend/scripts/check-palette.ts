/**
 * Bans hard-coded colour from growing back — as Tailwind palette classes, and
 * as raw hex.
 *
 * `bg-green-50`, `text-red-700`, `border-amber-200` and friends do not
 * participate in theming at all: they are baked light-mode values that render
 * identically in dark mode. A success banner written that way is pale green text
 * on a pale green card whichever theme the user picked. The semantic state
 * tokens in `src/index.css` (`bg-success-surface text-success-on`, …) exist so
 * there is something to reach for instead.
 *
 * WHY HEX TOO. The class check ran green for months over a landing page that had
 * thirty hard-coded colours in it, because they were written as `#f59e0b` inside
 * `style={{}}` rather than as `text-amber-500` in a className. Several were the
 * banned palette exactly — `#f59e0b` *is* amber-500, `#22c55e` *is* green-500,
 * `#6b7280` *is* gray-500 — so the rule was not being enforced, only the syntax
 * it was written in. The values were all picked against the dark page and none
 * of them had a light-theme override: measured on the light page, the landing's
 * cyan came out at 1.68:1 and its form-error red at 2.39:1.
 *
 * Two carve-outs, both deliberate:
 *
 *   - Only `.ts`/`.tsx` are scanned. Hex in CSS is how tokens are *defined*;
 *     `src/index.css` is supposed to be full of it. Component source is not.
 *   - Only 6- and 8-digit hex counts. `#fff` on a brand-coloured button is the
 *     same correct answer `text-white` is, which is why `white`/`black` are
 *     absent from FAMILIES below.
 *
 * WHY A RATCHET RATHER THAN A BAN. There are a few hundred of these already, in
 * screens that are scheduled to be redesigned anyway (redesign roadmap §4.1
 * migrates a screen's markup in the screen's own phase). Rewriting them all now
 * would be work done twice. So the rule is:
 *
 *   - a file may not have MORE occurrences than its recorded baseline;
 *   - a file not in the baseline may not have ANY.
 *
 * The count can only go down. `--update` rewrites the baselines but refuses to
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

type Baseline = Record<string, number>;

interface Ratchet {
  /** Appears in the summary line and in the failure header. */
  name: string;
  baseline: string;
  pattern: RegExp;
  /** Printed on failure — what to reach for instead. */
  remedy: string[];
}

const RATCHETS: Ratchet[] = [
  {
    name: 'classes',
    baseline: new URL('../palette-baseline.json', import.meta.url).pathname,
    pattern: new RegExp(
      `\\b(?:${UTILITIES.join('|')})-(?:${FAMILIES.join('|')})-(?:50|[1-9]00)\\b`,
      'g',
    ),
    remedy: [
      'These render identically in both themes, so they read as broken on one of them.',
      'Use the semantic tokens instead — see the token layer in src/index.css:',
      '',
      '    bg-success-surface  border-success-border  text-success-on',
      '    ...and the same shape for info / warning / danger / brand.',
    ],
  },
  {
    name: 'hex',
    baseline: new URL('../hex-baseline.json', import.meta.url).pathname,
    pattern: /#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?\b/g,
    remedy: [
      'A hex literal in a component cannot be themed and was never reviewed for',
      'contrast on both backgrounds. Name it in src/index.css and reference the',
      'token, or reuse one that already exists:',
      '',
      '    rgb(var(--text-muted))   rgb(var(--bad-text))   rgb(var(--ok-rgb) / 0.12)',
      '    var(--brand-gradient)    rgb(var(--accent-cyan-rgb))',
    ],
  },
];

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
 * blocks precisely the people documenting a migration away from it. It is also
 * what keeps the hex rule from tripping over `/* #f7f9fc *\/` in a note about
 * the colour a canvas is drawn against.
 *
 * The line-comment rule ignores `//` preceded by `:` so that a URL inside a
 * string is not treated as the start of a comment — otherwise
 * `href="https://…" className="bg-red-500"` would have its real violation eaten.
 */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/** Read once, matched many times: the file walk is the expensive half. */
const SOURCES = sourceFiles(SRC).map((file) => ({
  path: relative(SRC, file),
  body: stripComments(readFileSync(file, 'utf8')),
}));

function currentCounts(pattern: RegExp): Baseline {
  const counts: Baseline = {};
  for (const { path, body } of SOURCES) {
    const hits = body.match(pattern);
    if (hits?.length) counts[path] = hits.length;
  }
  return counts;
}

/** `null` distinguishes "no baseline recorded yet" from "recorded, and empty". */
function readBaseline(path: string): Baseline | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Baseline;
  } catch {
    return null;
  }
}

function writeBaseline(path: string, counts: Baseline): void {
  const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(path, `${JSON.stringify(sorted, null, 2)}\n`);
}

const update = process.argv.includes('--update');

/** @returns the summary line, or null if the ratchet failed (already reported). */
function run(ratchet: Ratchet): string | null {
  const counts = currentCounts(ratchet.pattern);
  const recorded = readBaseline(ratchet.baseline);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  // Bootstrapping: with no baseline on disk every file reads as a rise from
  // zero, so the downward-only guard would make the ratchet impossible to start.
  // A missing file is the one case where whatever is there becomes the mark.
  if (recorded === null) {
    if (!update) {
      console.error(`No baseline for ${ratchet.name} (${relative(SRC, ratchet.baseline)}).`);
      console.error('Record the starting mark first:\n');
      console.error('    bun scripts/check-palette.ts --update\n');
      return null;
    }
    writeBaseline(ratchet.baseline, counts);
    return `${ratchet.name} baseline created: ${total} occurrences in ${Object.keys(counts).length} files.`;
  }

  const budget = Object.values(recorded).reduce((a, b) => a + b, 0);
  const regressions = Object.entries(counts)
    .filter(([file, n]) => n > (recorded[file] ?? 0))
    .sort(([, a], [, b]) => b - a);

  if (update) {
    if (regressions.length) {
      console.error(`palette baseline (${ratchet.name}): refusing to record an increase.\n`);
      for (const [file, n] of regressions) {
        console.error(`  ${file}: ${recorded[file] ?? 0} → ${n}`);
      }
      console.error('\nThe baseline only ratchets down. Replace these with the semantic tokens');
      console.error('in src/index.css instead of recording them.');
      return null;
    }
    writeBaseline(ratchet.baseline, counts);
    return `${ratchet.name} baseline updated: ${total} occurrences in ${Object.keys(counts).length} files (was ${budget}).`;
  }

  if (regressions.length) {
    console.error(`Hard-coded colour is banned from growing (${ratchet.name}).\n`);
    for (const [file, n] of regressions) {
      const was = recorded[file];
      console.error(
        was === undefined
          ? `  ${file}: ${n} added (this file had none)`
          : `  ${file}: ${was} → ${n}`,
      );
    }
    console.error('');
    for (const line of ratchet.remedy) console.error(line);
    console.error('\nIf you removed some elsewhere and genuinely need to re-record:');
    console.error('    bun scripts/check-palette.ts --update\n');
    return null;
  }

  const cleared = Object.entries(recorded).filter(([f, n]) => n > (counts[f] ?? 0)).length;
  return `${ratchet.name}: ${total}/${budget} occurrences${
    cleared ? `, ${cleared} file(s) improved — run --update to bank it` : ''
  }`;
}

// Every ratchet runs even if an earlier one failed: one build should report all
// of it, not send you round again for the second half.
const lines = RATCHETS.map(run);
if (lines.some((line) => line === null)) process.exit(1);
console.log(`palette — ${lines.join(' · ')}`);
