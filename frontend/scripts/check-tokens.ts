/**
 * Bans hand-typed design values from growing back: colour as Tailwind palette
 * classes, colour as raw hex, and timing as literal durations.
 *
 * It was `check-palette.ts` until the third rule arrived. A file named for one
 * of the three it guards is the same drift the rules themselves exist to catch,
 * so it was renamed rather than left to accumulate exceptions. The two colour
 * baselines keep their own names; they are per-rule, not per-file.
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
 * WHY DURATIONS. Colour got its rules only after the debt existed — thirty
 * literals on one page, several of them the exact palette the first rule bans.
 * The motion scale (§8 decision 18) landed the other way round: the tokens and
 * this rule arrived together, before the first animation was written, so the
 * hand-typed-number stage is skipped rather than unpicked later. Two kinds of
 * literal are legitimate and sit in the baseline — a stagger delay, which is
 * positional rather than a scale value, and a loop like `pulse 2s infinite`,
 * which is a heartbeat rather than a transition.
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
 *     bun scripts/check-tokens.ts            # check
 *     bun scripts/check-tokens.ts --update   # re-record, downward only
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = new URL('../src/', import.meta.url).pathname;
const SCRIPTS = new URL('.', import.meta.url).pathname;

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
  /** What is being held still, for the failure header. Not every rule is colour. */
  subject: string;
  baseline: string;
  /**
   * Optional first stage. When present, `pattern` is counted only *inside* the
   * regions this matches, rather than across the whole file.
   *
   * The duration rule needs it and a single regex cannot do the job: a value
   * like `riseIn 0.85s … 0.28s both, sweep 1.4s …` holds several literals in one
   * declaration, and a one-pass regex anchored on `animation:` matches once and
   * then resumes *after* its own match — so every literal but the first slips
   * through silently. Scope first, count second, and they are all seen.
   */
  scope?: RegExp;
  pattern: RegExp;
  /**
   * Which files this rule reads. Defaults to component source, because the two
   * colour rules must not read CSS: hex in `index.css` is how a token is
   * *defined*, and banning it there would ban the fix.
   *
   * Durations are the opposite case. `--dur-*` is defined in CSS and *spent* in
   * CSS, and skipping stylesheets left a live hole: three hand-typed `0.2s` in
   * `landing.css` survived the whole decision-18 migration and the rule reported
   * green over them, because the file was never opened. They were on `.lp-btn`
   * — the hero's own button.
   */
  files?: RegExp;
  /**
   * Also walk `frontend/scripts/`. Off by default and only `fonts` turns it on.
   *
   * The other three rules would be meaningless there: these files emit standalone
   * documents with no token layer to reference, so a hex literal and a palette
   * class are the only things they *could* write, and there are no transitions to
   * time. A face is different — naming one is how a locale breaks silently, and
   * the swap that replaced Outfit everywhere else missed `build-og.ts` for a whole
   * release precisely because nothing looked here.
   */
  alsoScripts?: boolean;
  /** Printed on failure — what to reach for instead. */
  remedy: string[];
}

/** What a rule reads when it does not say. */
const COMPONENT_SOURCE = /\.(ts|tsx)$/;

const RATCHETS: Ratchet[] = [
  {
    name: 'classes',
    subject: 'Hard-coded colour',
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
    subject: 'Hard-coded colour',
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
  {
    // §8 decision 18. The colour rules were written after the debt existed; this
    // one lands before it, which is the whole point of adding it now rather than
    // once there are thirty hand-typed numbers to unpick.
    name: 'durations',
    subject: 'Hand-typed timing',
    baseline: new URL('../duration-baseline.json', import.meta.url).pathname,
    files: /\.(ts|tsx|css)$/,
    // Three shapes, in this order: a quoted value (`transition: 'opacity 200ms'`
    // in a style object), a Tailwind arbitrary animation utility, and a bare CSS
    // declaration. The third deliberately refuses to match anything containing a
    // quote or a brace, so it cannot swallow a JSX ternary or a template literal
    // that the first alternative already handles properly.
    scope: /(?:transition|animation)[a-zA-Z-]*:\s*['"`][^'"`]*['"`]|animate-\[[^\]]*\]|(?:transition|animation)[a-zA-Z-]*:[^'"`;{}]*;/g,
    pattern: /\b\d*\.?\d+m?s\b/g,
    remedy: [
      'Durations belong to the motion scale, not to the component. Use a token so',
      'the next retiming is one edit rather than a sweep:',
      '',
      '    var(--dur-fast)      150ms  colour, opacity — a control answering the pointer',
      '    var(--dur-base)      200ms  hover lifts, dialogs, menus',
      '    var(--dur-slow)      300ms  composite work — size, position, backdrop-filter',
      '    var(--dur-entrance)  700ms  arriving on screen',
      '    var(--dur-editorial) 850ms  hero one-shots, marketing only',
      '',
      'Three things are legitimately literal and sit in the baseline, so check',
      'against these before reaching for a token: a stagger delay, which is',
      'positional rather than a scale value; a loop such as `pulse 2s infinite`,',
      'which is a heartbeat rather than a transition; and the `0.001ms` pair in',
      "the `prefers-reduced-motion: reduce` block, which is not a duration on the",
      'scale but the absence of one — naming it would invite it to be used as a',
      'way of switching motion off somewhere it should never have been on.',
    ],
  },
  {
    // Added after the Inter/Outfit/Share Tech Mono → Geist swap. The bug this
    // exists to prevent is not aesthetic drift, it is a silent locale failure:
    // Outfit and Share Tech Mono had no cyrillic, ru and uk are half of
    // SUPPORTED_LANGUAGES, and Google Fonts serves a latin-only family with a
    // 200 and no warning. Every heading on every RU and UK page rendered in the
    // system sans for as long as those faces were named directly in components,
    // and nothing here, in eslint, in tsc or in the prerender caught it — the
    // pages built, they were just set in the wrong face for half the audience.
    //
    // A hard-coded family bypasses the token, so it also bypasses the one place
    // where coverage was verified. The baseline is zero for `src/` and is meant to
    // stay zero; there is no legitimate reason for a component to name a face.
    //
    // `scripts/` is the exception, and the reason is worth stating rather than
    // discovering. `build-og.ts` writes a standalone 1200x630 document that links
    // no stylesheet of ours, so there is no token for it to reference — it has to
    // name a face, the way the reduced-motion block has to write `0.001ms`. It sits
    // in the baseline as one deliberate entry so the *second* one still fails, and
    // it is in scope at all because that file spent a release in Outfit after the
    // swap: the ratchet could not see `scripts/`, and the ru and uk cards were
    // being rasterised in a fallback face where nothing but the PNG would show it.
    name: 'fonts',
    subject: 'Hard-coded font family',
    baseline: new URL('../font-baseline.json', import.meta.url).pathname,
    files: /\.(ts|tsx|css)$/,
    alsoScripts: true,
    // Matches a font-family declaration whose value does not begin with a
    // `--font-*` token. `inherit` and friends are exempt: they hand the decision
    // back to an ancestor that already made it through a token.
    pattern:
      /(?:font-family|fontFamily)\s*:\s*(?!['"`]?(?:var\(--font-|inherit|initial|unset|revert))['"`]?[A-Za-z'"`]/g,
    remedy: [
      'Name the role, not the face. The three type tokens live in src/index.css:',
      '',
      '    var(--font-sans)     body, controls, everything unmarked',
      '    var(--font-display)  headings and the wordmark (currently the same face)',
      '    var(--font-mono)     model ids, slugs, keys, the call timer',
      '',
      'Tailwind utilities font-sans / font-display / font-mono resolve to the same',
      'three. If you are introducing a new face rather than using one, probe its',
      'unicode coverage first — ru and uk are half of SUPPORTED_LANGUAGES and a',
      'latin-only family fails silently, in production, on every page.',
    ],
  },
];

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...sourceFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry)) {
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

/**
 * The build scripts, read separately and keyed `scripts/…` so a key here can never
 * collide with a `src/`-relative one in the same baseline file.
 */
const SCRIPT_SOURCES = sourceFiles(SCRIPTS).map((file) => ({
  path: join('scripts', relative(SCRIPTS, file)),
  body: stripComments(readFileSync(file, 'utf8')),
}));

function currentCounts({
  scope,
  pattern,
  files = COMPONENT_SOURCE,
  alsoScripts,
}: Ratchet): Baseline {
  const counts: Baseline = {};
  for (const { path, body } of alsoScripts ? [...SOURCES, ...SCRIPT_SOURCES] : SOURCES) {
    if (!files.test(path)) continue;
    // Without a scope the whole file is the region, which is how the two colour
    // rules have always worked.
    const regions = scope ? (body.match(scope) ?? []) : [body];
    const hits = regions.reduce((n, region) => n + (region.match(pattern)?.length ?? 0), 0);
    if (hits) counts[path] = hits;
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
  const counts = currentCounts(ratchet);
  const recorded = readBaseline(ratchet.baseline);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  // Bootstrapping: with no baseline on disk every file reads as a rise from
  // zero, so the downward-only guard would make the ratchet impossible to start.
  // A missing file is the one case where whatever is there becomes the mark.
  if (recorded === null) {
    if (!update) {
      console.error(`No baseline for ${ratchet.name} (${relative(SRC, ratchet.baseline)}).`);
      console.error('Record the starting mark first:\n');
      console.error('    bun scripts/check-tokens.ts --update\n');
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
      console.error(`token baseline (${ratchet.name}): refusing to record an increase.\n`);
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
    console.error(`${ratchet.subject} is banned from growing (${ratchet.name}).\n`);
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
    console.error('    bun scripts/check-tokens.ts --update\n');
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
console.log(`tokens — ${lines.join(' · ')}`);
