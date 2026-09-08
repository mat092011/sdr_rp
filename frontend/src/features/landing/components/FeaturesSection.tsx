import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { FeatureShowcase } from './FeatureShowcase';

/**
 * Section chrome for the product walk: an eyebrow, a headline, then the walk.
 *
 * NO GROUND BEHIND THE HEADER (2026-09-07). The contour field stood here for one
 * day and the objection to it was correct: at this section's width the mask's
 * transparent dip is narrower than the headline, so the contour lines ran out
 * from behind the second line and stopped in mid-air a few centimetres later.
 * Nothing was wrong with the field — it is doing its job under the hero, where
 * the copy column is narrow and the canvas is a whole viewport tall. It was wrong
 * *here*, because a texture that ends inside the frame reads as a texture that
 * failed to load.
 *
 * What replaces it is the opposite move. The field was decoration behind the
 * words; the accent is inside them — one phrase of the headline lit in brand
 * blue, and specifically the phrase the pill below switches between. The recipe
 * and the contrast measurement are on `.mkt-accent` in `index.css`; the short
 * version is that the gradient this page deleted in September failed at 4.01:1
 * and this one's worst pixel is 6.55:1.
 *
 * The showcase is deliberately NOT inside a `Reveal`. It is a pinned section
 * several viewports tall; wrapping it in a one-shot opacity transition meant the
 * observer fired on its top edge and faded in a section whose visible part
 * arrives a screen later. The header keeps its reveal, because a header is the
 * size a reveal is for.
 */
export function FeaturesSection() {
  const { t } = useTranslation('landing');

  return (
    <section
      id="features"
      style={{
        paddingTop: 'var(--section-pad)',
        background: 'var(--color-mkt-card)',
      }}
    >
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
                // went light.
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
              {t('features.headlineLine1')} <span className="mkt-accent">{t('features.headlineAccent')}</span>
              <br />
              {t('features.headlineLine2')}
            </h2>
          </div>
        </Reveal>
      </div>

      {/* Full bleed, deliberately outside the measure the header sits in. The deck
          runs off the right edge of the SECTION, which cannot happen inside a
          1200px box with gutters — that box was the "empty space on the right"
          in the review. The copy keeps the measure; `.mkt-showcase-copy` centres
          itself against `--container-mkt` from inside. */}
      <FeatureShowcase />
    </section>
  );
}
