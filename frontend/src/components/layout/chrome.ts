/**
 * Paths that render with no header at all.
 *
 * Its own module because both `AppHeader` (which returns null for these) and
 * `App` (which drops the layout's top padding for them) need it, and they used
 * to keep separate copies — two lists that had to agree and silently did not,
 * which is how `/primitives` ended up rendering under the marketing nav. Kept
 * out of `AppHeader.tsx` so that file exports only components, which is what
 * react-refresh needs to hot-reload it.
 */
export const HIDE_HEADER_PATHS = [
  '/login',
  '/reset-password',
  '/accept-invite',
  // Design-system workbench: it exists to show what the tokens alone produce.
  '/primitives',
];
