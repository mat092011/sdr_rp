/**
 * `import.meta.env` for the app modules this workspace typechecks.
 *
 * The scenes import components out of `frontend/src`, and TypeScript follows the
 * type-only edges past them into modules that read Vite's env — `api/gateway.ts`
 * is reached from `TranscriptPanel` through a single `import type`. The bundler
 * erases that edge, so none of it runs; `tsc` still has to be able to read it.
 * Declared rather than pulled in from `vite/client`, because adding Vite to this
 * package's dependencies to satisfy a type it never executes is the larger cost.
 *
 * The list is exactly what `frontend/src` reads today. No index signature on
 * purpose: an open `[key: string]` here would type every unknown variable as a
 * string and hide a real one going missing.
 */
interface ImportMetaEnv {
  readonly DEV: boolean;
  readonly SSR: boolean;
  readonly VITE_GATEWAY_URL?: string;
  readonly VITE_OUTREACH_URL?: string;
  readonly VITE_POSTHOG_HOST?: string;
  readonly VITE_POSTHOG_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
