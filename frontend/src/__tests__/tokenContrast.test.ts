/**
 * Every semantic state token must clear WCAG AA in both themes.
 *
 * Decision 10 makes AA in light *and* dark an exit criterion for the redesign,
 * and this is the half of it a machine can hold. It exists because the first
 * version of these tokens looked completely convincing on screen and three of
 * them measured 4.32, 4.43 and 4.36 — a shortfall nobody catches by eye.
 *
 * Two things this checks that a naive version would miss:
 *
 *  1. A tinted surface is translucent, so the real background is the tint
 *     composited over whatever sits behind it. A state panel appears on both the
 *     page and a card, so the worst of the two is what counts.
 *
 *  2. The token default (0.12) is not the densest tint text sits on.
 *     `DIFFICULTY_STYLES` composites a selected tile at 0.25, and red passed at
 *     0.12 while failing at 4.44 there — so checking only the token would have
 *     declared a state legible that is not. See TEXT_BACKGROUND_TINTS for why
 *     that list is stated rather than scraped from the source.
 *
 * Reads the CSS on disk rather than a JS mirror of it, for the same reason
 * i18nParity walks the locale files: a second copy of the values would drift.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const SRC = resolve(__dirname, '..');
const CSS = readFileSync(join(SRC, 'index.css'), 'utf8');

/** WCAG 2.1 relative luminance. */
function luminance([r, g, b]: RGB): number {
  const chan = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

function contrast(fg: RGB, bg: RGB): number {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

/** Composite a translucent foreground over an opaque background. */
function composite(fg: RGB, alpha: number, bg: RGB): RGB {
  return [0, 1, 2].map((i) => Math.round(fg[i] * alpha + bg[i] * (1 - alpha))) as RGB;
}

type RGB = [number, number, number];

/** Pull `--name: 12 34 56;` declarations out of one CSS block. */
function varsIn(block: string): Record<string, RGB> {
  const out: Record<string, RGB> = {};
  for (const [, name, triple] of block.matchAll(/--([\w-]+):\s*(\d+\s+\d+\s+\d+)\s*;/g)) {
    out[name] = triple.split(/\s+/).map(Number) as RGB;
  }
  return out;
}

/** The `:root { … }` / `:root[data-theme='light'] { … }` bodies. */
function block(selector: string): string {
  const start = CSS.indexOf(selector);
  if (start === -1) throw new Error(`no ${selector} block in index.css`);
  const open = CSS.indexOf('{', start);
  return CSS.slice(open + 1, CSS.indexOf('}', open));
}

const dark = varsIn(block(':root {'));
const light = { ...dark, ...varsIn(block(":root[data-theme='light']")) };

/**
 * state name → the plumbing vars it is built from, read straight out of the
 * `@theme` declarations so a renamed or added state cannot slip past untested.
 */
const STATES = [...CSS.matchAll(/--color-([\w-]+)-surface:\s*rgb\(var\(--([\w-]+)\)/g)].map(
  ([, state, solidVar]) => ({ state, solidVar }),
);

/**
 * The tints that text is actually laid over. Deliberately a short, stated list
 * rather than every alpha found in the source: state colours are also composited
 * at 0.3 for borders, 0.6 for a selected outline and so on, and measuring text
 * contrast against a border tint would be checking a combination that never
 * renders.
 *
 *   0.12 — the `-surface` token, i.e. the contract
 *   0.25 — the densest background any component composites, `DIFFICULTY_STYLES`
 *          `activeColor` for a selected tile
 *
 * Known boundary: these on-surface colours do NOT clear AA past roughly 0.3
 * (info reaches 4.23 at 0.35). A denser background than 0.25 needs a darker
 * on-surface value, not just a denser tint.
 */
const TEXT_BACKGROUND_TINTS = [0.12, 0.25];

/** The alpha the `-surface` token is actually declared at, read from the CSS. */
function surfaceAlpha(): number {
  const m = CSS.match(/--color-[\w-]+-surface:\s*rgb\(var\(--[\w-]+\)\s*\/\s*(0?\.\d+)\)/);
  if (!m) throw new Error('could not read the surface alpha out of index.css');
  return Number(m[1]);
}

/**
 * Solid fills, which are a different shape from the tints above: the text sits on
 * an opaque colour, so neither theme nor an alpha stack is involved and one
 * measurement covers both.
 *
 * This block exists because the tint suite passed while `bg-danger` + `text-white`
 * shipped at 3.76:1. Nothing was wrong with the tint assertions — they simply did
 * not describe the case, and a solid fill has no `-surface` token to enumerate
 * from, so it could never have been reached by widening STATES.
 */
const SOLID_FILLS = [...CSS.matchAll(/--color-([\w-]+)-solid:\s*rgb\(var\(--([\w-]+)\)\)/g)].map(
  ([, state, solidVar]) => ({ state, solidVar }),
);

/** Read `--color-<state>-on-solid: #fff;` — an on-solid value is a literal, not a var. */
function onSolidLiteral(state: string): RGB {
  const m = CSS.match(new RegExp(`--color-${state}-on-solid:\\s*(#[0-9a-fA-F]{3,6})`));
  if (!m) throw new Error(`--color-${state}-on-solid missing or not a hex literal`);
  const hex = m[1].length === 4
    ? m[1].slice(1).split('').map((c) => c + c).join('')
    : m[1].slice(1);
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
}

describe('solid state fills meet WCAG AA', () => {
  it('found the solid pairs, so the assertions below are not vacuous', () => {
    expect(SOLID_FILLS.map((s) => s.state)).toContain('danger');
  });

  for (const { state, solidVar } of SOLID_FILLS) {
    it(`${state} fill carries legible text`, () => {
      const fill = dark[solidVar];
      expect(fill, `${solidVar} missing`).toBeDefined();
      const ratio = contrast(onSolidLiteral(state), fill);
      expect(
        ratio,
        `text on a solid ${state} fill is ${ratio.toFixed(2)}:1, below AA 4.5`,
      ).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe('semantic state tokens meet WCAG AA in both themes', () => {
  const AA = 4.5;
  const alphas = TEXT_BACKGROUND_TINTS;

  it('parsed the token layer, so the assertions below are not vacuous', () => {
    // A parser that silently matched nothing would make every assertion pass.
    expect(STATES.map((s) => s.state)).toEqual(
      expect.arrayContaining(['success', 'info', 'warning', 'danger']),
    );
    expect(Object.keys(dark).length).toBeGreaterThan(10);
    // If the token's alpha is changed, this list has to be revisited rather than
    // silently continuing to test a value the tokens no longer use.
    expect(alphas).toContain(surfaceAlpha());
  });

  /**
   * The same `-on` colours used as *plain text on an untinted surface*.
   *
   * The block below only ever composites them over their own tint, which is the
   * case the tokens were designed for — a banner, a chip, a panel. But an `-on`
   * colour reads as "the legible version of this state", so it also gets used
   * for a bare label: a red "Sign out" row in a menu, a green "connected" line
   * in a card. Until now nothing said whether that was safe.
   *
   * To be clear about what this does and does not buy: it pins the *contract* —
   * an `-on` colour stays legible as plain text, so reaching for it is always
   * correct. It cannot catch an author reaching for `--color-danger` instead,
   * which is what the Phase 2 account menu did, at 3.76:1 in light. That was
   * caught by measuring the rendered page in a browser, and the two checks are
   * complements: this one makes the right token dependable, that one finds the
   * wrong token in use. `--color-danger` is a *fill*; `--color-danger-on` is
   * *text*, and only the second is asserted here.
   */
  for (const theme of ['dark', 'light'] as const) {
    const vars = theme === 'dark' ? dark : light;

    for (const { state, solidVar } of STATES) {
      const onVar = solidVar.replace(/-rgb$/, '-text');

      it(`${state}'s on-colour is legible as bare text on a plain surface — ${theme}`, () => {
        const on = vars[onVar];
        expect(on, `${onVar} missing`).toBeDefined();
        for (const bgName of ['surface-page', 'surface-card', 'surface-input'] as const) {
          const ratio = contrast(on, vars[bgName]);
          expect(
            ratio,
            `${onVar} on ${bgName} (${theme}) is ${ratio.toFixed(2)}:1, below AA ${AA}`,
          ).toBeGreaterThanOrEqual(AA);
        }
      });
    }
  }

  for (const theme of ['dark', 'light'] as const) {
    const vars = theme === 'dark' ? dark : light;

    for (const { state, solidVar } of STATES) {
      // `--ok-rgb` pairs with `--ok-text`; brand's on-surface is `--brand-text`.
      const onVar = solidVar.replace(/-rgb$/, '-text');

      it(`${state} is legible on its own tint — ${theme}`, () => {
        const solid = vars[solidVar];
        const on = vars[onVar];
        expect(solid, `${solidVar} missing`).toBeDefined();
        expect(on, `${onVar} missing`).toBeDefined();

        for (const alpha of alphas) {
          for (const bgName of ['surface-page', 'surface-card'] as const) {
            const ratio = contrast(on, composite(solid, alpha, vars[bgName]));
            expect(
              ratio,
              `${state} on a ${alpha} tint over ${bgName} (${theme}) is ${ratio.toFixed(2)}:1, below AA ${AA}`,
            ).toBeGreaterThanOrEqual(AA);
          }
        }
      });
    }
  }
});

/**
 * The four content tokens as text on every plain surface, in both themes.
 *
 * `faint` is the one this exists for. It sets every "(optional)" hint, every field's helper line and
 * every placeholder, and it measured 2.67:1 on the dark page and 2.43:1 on the light one — the single
 * most common sub-AA pair in the app — because it was named as though it were decoration.
 */
describe('content text tokens meet WCAG AA in both themes', () => {
  for (const theme of ['dark', 'light'] as const) {
    const vars = theme === 'dark' ? dark : light;
    for (const token of ['text-primary', 'text-secondary', 'text-muted', 'text-faint'] as const) {
      it(`${token} is legible on page, card and input — ${theme}`, () => {
        expect(vars[token], `${token} missing`).toBeDefined();
        for (const bgName of ['surface-page', 'surface-card', 'surface-input'] as const) {
          const ratio = contrast(vars[token], vars[bgName]);
          expect(ratio, `${token} on ${bgName} (${theme}) is ${ratio.toFixed(2)}:1, below AA 4.5`).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  }
});

/**
 * White on both ends of the gradient every primary button wears. A gradient's worst point is one of
 * its stops (luminance between two stops lies between theirs), so the two stops bound the whole sweep.
 * The logo's `--brand-gradient` is deliberately not held to this: nothing is set in type on it.
 */
describe('the action gradient carries a white label at every point', () => {
  const m = CSS.match(/--action-gradient:\s*linear-gradient\(\s*[\d.]+deg\s*,\s*rgb\(var\(--([\w-]+)\)\)\s*,\s*rgb\((\d+\s+\d+\s+\d+)\)\s*\)/);

  it('found the gradient, so the assertion below is not vacuous', () => {
    expect(m, '--action-gradient missing or no longer in the expected shape').not.toBeNull();
  });

  it('both stops clear AA against white', () => {
    if (!m) return;
    const stops: RGB[] = [dark[m[1]], m[2].split(/\s+/).map(Number) as RGB];
    for (const stop of stops) {
      expect(stop).toBeDefined();
      const ratio = contrast([255, 255, 255], stop);
      expect(ratio, `white on ${stop.join(' ')} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
