/**
 * Fails the build when a `t()` call names a key the English dictionary does not have.
 *
 *     bun scripts/check-i18n-keys.ts
 *
 * i18next answers a missing key with the key itself, so the failure mode is a screen
 * that reads "latency.columns.stage" where a column heading should be. That is what
 * the Super Admin latency tab shipped: the file asked the `admin` namespace for
 * `latency.intro` while the strings lived at `superAdmin.latency.intro`. Nothing
 * failed — not the build, not a test, not a type — and the one call that would have
 * looked wrong passed `defaultValue`, so it showed `sttMs` and read like shorthand.
 *
 * English only. `fallbackLng: 'en'` means a key present in English and missing in
 * German still renders; this checks the fallback itself, which is the layer that has
 * nothing underneath it.
 *
 * ## What it cannot see
 *
 * - A file that calls `useTranslation` for more than one namespace, or none. Which
 *   namespace a given `t` belongs to stops being answerable by reading the line.
 * - The dynamic half of a template key. `t(`statuses.${status}`)` is checked as far
 *   as `statuses` being an object; whether every status has an entry is not visible
 *   here, and is the case for a test.
 * - `i18n.t(…)` and keys built before the call site.
 *
 * So a clean run means "no call site names something that is definitely absent", not
 * "every string resolves". It was zero when this was written and is a hard gate at
 * zero: there is no ratchet because there is nothing to ratchet down from.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const EN = join(SRC, 'i18n', 'locales', 'en');

// i18next appends these to the key it was given, so `t('x.y')` is satisfied by `y_one`.
const PLURAL_SUFFIXES = ['_zero', '_one', '_two', '_few', '_many', '_other'];

type Dict = { [key: string]: Dict | string };

const dictionaries: Record<string, Dict> = {};
for (const file of readdirSync(EN)) {
  if (!file.endsWith('.json')) continue;
  dictionaries[file.slice(0, -5)] = JSON.parse(readFileSync(join(EN, file), 'utf8'));
}

function lookup(namespace: string, key: string): Dict | string | undefined {
  let node: Dict | string | undefined = dictionaries[namespace];
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null || !(part in node)) return undefined;
    node = node[part];
  }
  return node;
}

function resolves(namespace: string, key: string): boolean {
  if (lookup(namespace, key) !== undefined) return true;
  const cut = key.lastIndexOf('.');
  const parent = cut === -1 ? undefined : key.slice(0, cut);
  const leaf = cut === -1 ? key : key.slice(cut + 1);
  const container = parent === undefined ? dictionaries[namespace] : lookup(namespace, parent);
  if (typeof container !== 'object' || container === null) return false;
  return PLURAL_SUFFIXES.some((suffix) => `${leaf}${suffix}` in container);
}

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) yield* walk(full);
    else if (full.endsWith('.tsx') || full.endsWith('.ts')) yield full;
  }
}

const NAMESPACE = /useTranslation\(\s*'([^']+)'/g;
const LITERAL_KEY = /\bt\(\s*'([A-Za-z0-9_.]+)'/g;
const TEMPLATE_PREFIX = /\bt\(\s*`([A-Za-z0-9_.]+)\$\{/g;

const problems: string[] = [];

for (const file of walk(SRC)) {
  const source = readFileSync(file, 'utf8');
  const namespaces = new Set([...source.matchAll(NAMESPACE)].map((m) => m[1]!));
  if (namespaces.size !== 1) continue;
  const namespace = [...namespaces][0]!;
  const where = file.slice(ROOT.length + 1);

  if (!(namespace in dictionaries)) {
    problems.push(`${where}: no such namespace '${namespace}'`);
    continue;
  }

  for (const [, key] of source.matchAll(LITERAL_KEY)) {
    if (!resolves(namespace, key!)) problems.push(`${where}: ${namespace}:${key} is missing`);
  }

  for (const [, raw] of source.matchAll(TEMPLATE_PREFIX)) {
    const prefix = raw!.replace(/\.$/, '');
    if (!prefix) continue;
    const node = lookup(namespace, prefix);
    if (typeof node !== 'object' || node === null) {
      problems.push(`${where}: ${namespace}:${prefix}.* is not a group of keys`);
    }
  }
}

if (problems.length > 0) {
  console.error(`\ni18n — ${problems.length} key(s) no dictionary can answer:\n`);
  for (const problem of problems) console.error(`  ${problem}`);
  console.error(
    '\nEach one renders as the key itself on screen. Either add it to ' +
      'src/i18n/locales/en/, or — on a Super Admin screen, which is English-only — ' +
      'write the string in the component.\n',
  );
  process.exit(1);
}

console.log(`i18n — every t() key resolves in English (${Object.keys(dictionaries).length} namespaces)`);
