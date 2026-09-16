import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { BRAND } from '../../../i18n';
import { DemoCtaLink } from '../../demo/components/DemoCtaLink';

/**
 * The closing CTA.
 *
 * It carried two background layers of its own until 2026-09-05 — a `NeuralCanvas`
 * particle field at 40% and a radial brand wash over it — and now carries none.
 * The contour field belongs to the `MarketingGround` around this section, one for
 * every section after the showcase, because two sections each painting their own
 * ground is what put a seam across the bottom of the page. That move also
 * retired the last references to `NeuralCanvas` and `MagneticButton`, so both
 * files are gone.
 */
export function FinalCTASection({ onCtaClick }: { onCtaClick: () => void }) {
  const { t } = useTranslation('landing');
  const footnotes = t('finalCta.footnotes', { returnObjects: true }) as string[];

  return (
    <section style={{ padding: 'var(--section-pad) 1.5rem', position: 'relative' }}>
      <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', maxWidth: 760, margin: '0 auto' }}>
        <Reveal>
          <h2 style={{
            fontFamily: 'var(--font-display)', fontWeight: 700,
            fontSize: 'clamp(2.2rem, 5vw, 3.8rem)',
            color: 'rgb(var(--text-primary))', letterSpacing: '-0.03em',
            lineHeight: 1.05, marginBottom: '1.25rem',
          }}>
            {t('finalCta.headlineLine1')}<br />
            <span style={{
              background: 'linear-gradient(115deg, var(--brand), rgb(var(--accent-cyan-rgb)))',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}>
              {t('finalCta.headlineLine2')}
            </span>
          </h2>
          <p style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lead)', color: 'rgb(var(--text-muted))', marginBottom: '2.5rem', lineHeight: 1.65, maxWidth: 540, marginInline: 'auto' }}>
            {t('finalCta.subtitle', { brand: BRAND })}
          </p>
          {/* Same swap as the hero: the demo is the button, the sales call is the
              way out for someone who wants a person instead. It is a text link
              rather than a second button so the closing section keeps one
              unambiguous action. */}
          <DemoCtaLink source="landing_final" />
          <div style={{ marginTop: '1rem' }}>
            <button
              type="button"
              onClick={onCtaClick}
              className="mkt-footer-link underline"
              style={{ background: 'none', border: 0, cursor: 'pointer', padding: 0 }}
            >
              {t('finalCta.salesCta')}
            </button>
          </div>
          <div style={{
            marginTop: '1.25rem', display: 'flex', gap: '1.25rem', flexWrap: 'wrap',
            justifyContent: 'center', fontFamily: 'var(--font-display)', fontSize: '0.8rem',
            // Was `--text-muted` at 0.55 alpha, which measured 2.45:1 — 13px type
            // at roughly half the floor. The alpha was the whole defect: muted grey
            // is a passing colour and thinning it to 55% is not a quieter version of
            // it, it is a different, failing one. Hierarchy comes from the size and
            // the space around this row; the tone only has to stay legible, and on
            // the contour field below it there is less headroom, not more.
            color: 'var(--color-mkt-pencil)',
          }}>
            {(Array.isArray(footnotes) ? footnotes : []).map((f, i) => (
              <Fragment key={f}>
                {i > 0 && <span aria-hidden="true" style={{ width: 4, height: 4, borderRadius: '50%', background: 'currentColor', opacity: 0.6 }} />}
                <span>{f}</span>
              </Fragment>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
