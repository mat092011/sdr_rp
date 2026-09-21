import { isMarketingPath, parseLocaleFromPath } from '../../i18n/routing';

/**
 * Which chrome a route gets, and which mode it belongs to.
 *
 * Its own module because the header, the sidebar and `App` all need these
 * answers, and they used to keep separate copies. Two lists that had to agree
 * and silently did not is how `/primitives` ended up rendering under the
 * marketing nav; a third copy in `AppSidebar` listed only the *unprefixed*
 * English marketing paths, so an authenticated visitor on `/contact` or
 * `/de/pricing` got an app sidebar over a public page. Kept out of the
 * component files so those export only components, which is what react-refresh
 * needs to hot-reload them.
 */

/** Paths that render with no header at all. */
/**
 * Chrome measurements. They live here rather than beside the components that use
 * them because App.tsx needs the numbers to lay out `<main>` on every page, while
 * the components themselves are app-only and now load lazily: importing a
 * constant from `AppHeader.tsx` pulls the whole module, and with it Base UI, back
 * into the entry chunk that the marketing pages block on.
 */
export const APP_HEADER_HEIGHT = 64;
export const SIDEBAR_WIDTH = '13rem';
export const SIDEBAR_RAIL_WIDTH = '3.5rem';

export const HIDE_HEADER_PATHS = [
  '/login',
  '/reset-password',
  '/accept-invite',
  // Design-system workbench: it exists to show what the tokens alone produce.
  '/primitives',
];

/**
 * True where the app frame — sidebar, mode toggle, account row — must not
 * appear. Marketing pages exist under a locale prefix too (`/de/pricing`), so
 * that half is a test rather than a list.
 */
export function hidesChrome(pathname: string): boolean {
  return isMarketingPath(pathname) || HIDE_HEADER_PATHS.includes(pathname);
}

/**
 * Marketing routes that render their own minimal head instead of `MarketingHeader`.
 *
 * `/demo` has one job and is allowed exactly one primary button; the shared header
 * would add three nav links and a second CTA beside it. Stated as unprefixed routes
 * and resolved through `parseLocaleFromPath`, so `/de/demo` behaves the same — the
 * mistake `HIDE_HEADER_PATHS`' flat list makes impossible to avoid.
 */
export const BARE_MARKETING_ROUTES = new Set(['/demo']);

export function hidesMarketingHeader(pathname: string): boolean {
  return BARE_MARKETING_ROUTES.has(parseLocaleFromPath(pathname).route);
}

/** The two halves the product splits into (redesign roadmap §2.1). */
export type Mode = 'train' | 'agent';

/** Where the toggle lands when you switch into a mode. */
export const MODE_HOME: Record<Mode, string> = {
  train: '/train',
  agent: '/generate',
};

/**
 * Keyed by first path segment so route parameters need no patterns:
 * `/report/:id`, `/campaigns/:id/chat` and `/generate/history` all resolve
 * from their root. `/sequences` is a redirect to `/generate` and shares its
 * mode so the toggle does not flicker on the way through.
 */
const MODE_BY_ROOT_SEGMENT: Record<string, Mode> = {
  train: 'train',
  report: 'train',
  reports: 'train',
  generate: 'agent',
  sequences: 'agent',
  campaigns: 'agent',
  research: 'agent',
};

/**
 * The mode a URL belongs to, or `null` when it belongs to neither.
 *
 * A deep link always wins over the remembered mode (§2.3), so this is what the
 * shell reads first. `null` is not a third mode and not an error: the dashboard,
 * profile and both admin screens report on *both* halves of the product, and on
 * those the remembered mode stands unchanged — including in storage, so passing
 * through `/profile` cannot quietly rewrite where you were working.
 */
export function modeForPath(pathname: string): Mode | null {
  const [, root = ''] = pathname.split('/');
  return MODE_BY_ROOT_SEGMENT[root] ?? null;
}
