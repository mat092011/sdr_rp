import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { FeatureShowcase } from './FeatureShowcase';

/**
 * Section chrome for the product walk: an eyebrow, a headline, then the walk.
 *
 * The showcase is deliberately NOT inside a `Reveal` any more. It is four
 * viewports tall and pinned; wrapping it in a one-shot opacity transition meant
 * the observer fired on its top edge and faded in a section whose visible part
 * arrives three screens later. The header keeps its reveal, because a header is
 * the size a reveal is for.
 */
export function FeaturesSection() {
  const { t } = useTranslation('landing');

  return (
    <section
      id="features"
      style={{
        paddingTop: 'var(--section-pad)',
        paddingInline: '1.5rem',
        background: 'var(--color-mkt-card)',
      }}
    >
      <div style={{ maxWidth: 'var(--container-mkt)', margin: '0 auto' }}>
        <Reveal>
          <div style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
            <div
              style={{
                fontSize: '0.75rem',
                color: 'var(--color-mkt-faint)',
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

        <FeatureShowcase />
      </div>
    </section>
  );
}
