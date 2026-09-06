import { Suspense, lazy, type ReactNode } from 'react';

/**
 * A section standing on the topographic contour field.
 *
 * One component rather than a `lazy()` in each page, for two reasons. `ogl` should
 * be reached by exactly one dynamic import so the bundler gives it a single chunk —
 * three separate `lazy()` calls to the same module happen to dedupe today, but that
 * is a property of the bundler and not of the code. And the wrapper is not optional:
 * the field is positioned against `.mkt-ground` and hidden without its stacking
 * context, so pairing them in one place is what stops the next use from mounting a
 * canvas that renders into nothing.
 *
 * `fallback={null}` deliberately. This is decoration below the fold of its own
 * section; a spinner where a background will be is worse than a background that
 * arrives a moment late. The landing's critical path is already the page's biggest
 * problem (399 KB gz, roadmap §10) and no version of "needed for first paint"
 * includes a WebGL renderer.
 */
const TopographyBackground = lazy(() =>
  import('./TopographyBackground').then((m) => ({ default: m.TopographyBackground })),
);

export function MarketingGround({
  children,
  tone,
  field,
  className = '',
  opacity,
  scale,
}: {
  children: ReactNode;
  /** `card` for sections that carried the darker fill; the wrapper paints it now. */
  tone?: 'card';
  /**
   * How the mask is shaped. Omitted is `dip` — thinned over the copy column, the
   * shape a hero needs. `open` clears the middle entirely, for a short centred
   * block. `edges` turns the radial layer off and fades only at the top and
   * bottom, for a section whose content is opaque cards. `index.css` carries the
   * geometry and the reasoning for each.
   */
  field?: 'open' | 'edges';
  className?: string;
  opacity?: number;
  scale?: number;
}) {
  return (
    <div
      className={`mkt-ground ${className}`.trim()}
      {...(tone ? { 'data-tone': tone } : {})}
      {...(field ? { 'data-field': field } : {})}
    >
      <Suspense fallback={null}>
        <TopographyBackground className="mkt-ground-bg" opacity={opacity} scale={scale} />
      </Suspense>
      {children}
    </div>
  );
}
