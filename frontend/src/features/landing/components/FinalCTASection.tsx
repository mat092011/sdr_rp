import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { NeuralCanvas } from './NeuralCanvas';
import { MagneticButton } from './MagneticButton';
import { BRAND } from '../../../i18n';

const DARK_BG = 'rgb(var(--surface-page))';

export function FinalCTASection({ onCtaClick }: { onCtaClick: () => void }) {
  const { t } = useTranslation('landing');
  const footnotes = t('finalCta.footnotes', { returnObjects: true }) as string[];

  return (
    <section style={{ padding: 'var(--section-pad) 1.5rem', position: 'relative', overflow: 'hidden' }}>
      {/* Background neural canvas (pauses when offscreen) */}
      <div style={{ position: 'absolute', inset: 0, opacity: 0.4 }}>
        <NeuralCanvas />
      </div>
      <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 70% 70% at 50% 50%, rgb(var(--brand-600-rgb) / 0.1) 0%, ${DARK_BG} 70%)` }} />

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
          <MagneticButton
            onClick={onCtaClick}
            className="lp-btn lp-btn-primary"
            aria-label={t('finalCta.cta')}
          >
            <span style={{ padding: '1rem 2.75rem', display: 'inline-block', fontSize: '1.05rem', letterSpacing: '0.01em' }}>
              {t('finalCta.cta')}
            </span>
          </MagneticButton>
          <div style={{
            marginTop: '1.25rem', display: 'flex', gap: '1.25rem', flexWrap: 'wrap',
            justifyContent: 'center', fontFamily: 'var(--font-display)', fontSize: '0.8rem',
            color: 'rgb(var(--text-muted) / 0.55)',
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
