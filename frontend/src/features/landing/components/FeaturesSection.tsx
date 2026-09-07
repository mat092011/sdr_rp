import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { FeatureShowcase } from './FeatureShowcase';
import { MarketingGround } from './MarketingGround';

/**
 * Section chrome for the product walk: an eyebrow, a headline, then the walk.
 *
 * The header stands on the contour field (2026-09-07). It is the one block on this
 * page that was two lines of type on a flat fill with nothing else in the
 * viewport, and the section is four screens tall, so it was also the last thing
 * seen before a long scroll — the section's own opening shot. The field is the
 * default dip, not `edges`: the headline is wide and centred, which is exactly the
 * shape the dip is cut for, and `edges` would run the ground at full strength
 * straight through the eyebrow.
 *
 * The field is on the HEADER only, not on the section. `.mkt-showcase` is four
 * viewports tall and pinned; a canvas behind all of it would be a 4000px texture
 * to rasterise for a band you can only ever see the top of.
 *
 * The showcase is deliberately NOT inside a `Reveal`. It is four viewports tall
 * and pinned; wrapping it in a one-shot opacity transition meant the observer
 * fired on its top edge and faded in a section whose visible part arrives three
 * screens later. The header keeps its reveal, because a header is the size a
 * reveal is for.
 *
 * `paddingInline` moved off the section and onto the two blocks inside it, so the
 * ground can reach the viewport edges. A field that stops 24px short of the sides
 * reads as a panel someone forgot to size.
 */
export function FeaturesSection() {
  const { t } = useTranslation('landing');

  return (
    <section
      id="features"
      style={{ paddingTop: 'var(--section-pad)', background: 'var(--color-mkt-card)' }}
    >
      <MarketingGround tone="card">
        <div style={{ maxWidth: 'var(--container-mkt)', margin: '0 auto', paddingInline: '1.5rem' }}>
          <Reveal>
            <div style={{ textAlign: 'center', paddingBottom: '3.5rem' }}>
              <div
                style={{
                  fontSize: '0.75rem',
                  // `pencil`, not `faint`. This section is painted in
                  // `--color-mkt-card`, where `faint` measures 4.05:1 — the rule
                  // is written out beside `.mkt-mock-meta` in `index.css`, and
                  // this eyebrow had been the exception to it since the surface
                  // went light. The contour field behind it only widened the gap.
                  color: 'var(--color-mkt-pencil)',
                  letterSpacing: '0.15em',
                  textTransform: 'uppercase',
                  marginBottom: '1rem',
                }}
              >
                {t('features.label')}
              </div>
              <h2
                style={{
                  fontWeight: 700,
                  fontSize: 'var(--text-mkt-heading)',
                  lineHeight: 'var(--text-mkt-heading--line-height)',
                  letterSpacing: 'var(--text-mkt-heading--letter-spacing)',
                  color: 'var(--color-mkt-ink)',
                }}
              >
                {t('features.headlineLine1')}
                <br />
                {t('features.headlineLine2')}
              </h2>
            </div>
          </Reveal>
        </div>
      </MarketingGround>

      <div style={{ maxWidth: 'var(--container-mkt)', margin: '0 auto', paddingInline: '1.5rem' }}>
        <FeatureShowcase />
      </div>
    </section>
  );
}
