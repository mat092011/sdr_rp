/**
 * Key-set parity across every language.
 *
 * A translation key added to `en` alone is invisible until someone switches
 * language and reads the raw key on screen. Nothing else in the suite catches
 * that, so this walks the locale JSON on disk — not the bundled resources —
 * and fails on the first language missing a key any other language has.
 *
 * `en` is the reference for reporting, but the assertion is symmetric: an
 * orphan key in `de` that `en` never had is just as much a defect.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NAMESPACES, SUPPORTED_LANGUAGES } from '../i18n';

const LOCALES_DIR = resolve(__dirname, '..', 'i18n', 'locales');

type Translations = { [key: string]: string | Translations };

function loadNamespace(language: string, namespace: string): Translations {
  const path = resolve(LOCALES_DIR, language, `${namespace}.json`);
  return JSON.parse(readFileSync(path, 'utf8')) as Translations;
}

/**
 * Every leaf path in dotted form.
 *
 * Leaves only: comparing intermediate objects would report a whole subtree as
 * one difference and hide which key is actually missing. An empty object is
 * kept as a leaf so a stubbed-out branch is still comparable.
 */
function leafKeys(value: Translations, prefix = ''): string[] {
  const entries = Object.entries(value);
  if (entries.length === 0) return prefix ? [prefix] : [];

  return entries.flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof child === 'object' && child !== null ? leafKeys(child, path) : [path];
  });
}

describe('i18n key parity', () => {
  it.each(NAMESPACES.map((namespace) => [namespace]))(
    'namespace "%s" has identical keys in every language',
    (namespace) => {
      const keysByLanguage = new Map<string, Set<string>>();
      for (const language of SUPPORTED_LANGUAGES) {
        keysByLanguage.set(language, new Set(leafKeys(loadNamespace(language, namespace))));
      }

      // The union, so a key present in any language is expected in all of them.
      const union = new Set<string>();
      for (const keys of keysByLanguage.values()) {
        for (const key of keys) union.add(key);
      }

      const missing: string[] = [];
      for (const [language, keys] of keysByLanguage) {
        for (const key of union) {
          if (!keys.has(key)) missing.push(`${language}: ${namespace}.${key}`);
        }
      }

      expect(missing.sort()).toEqual([]);
    },
  );

  it('has a locale file for every supported language and namespace', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      for (const namespace of NAMESPACES) {
        expect(() => loadNamespace(language, namespace)).not.toThrow();
      }
    }
  });
});
