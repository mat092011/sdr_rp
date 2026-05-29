import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { NeuralCanvas } from './NeuralCanvas';
import { BRAND } from '../../../i18n';

const DARK_BG = '#030b1a';

export function FinalCTASection({ onCtaClick }: { onCtaClick: () => void }) {
  const { t } = useTranslation('landing');
  return (
    <section style={{ padding: '8rem 2rem', position: 'relative', overflow: 'hidden' }}>
      {/* Background neural canvas */}
      <div style={{ position: 'absolute', inset: 0, opacity: 0.4 }}>
        <NeuralCanvas />
      </div>
      <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 70% 70% at 50% 50%, rgba(0,51,230,0.1) 0%, ${DARK_BG} 70%)` }} />

      <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', maxWidth: 700, margin: '0 auto' }}>
        <Reveal>
          <h2 style={{
            fontFamily: 'Outfit, sans-serif', fontWeight: 700,
            fontSize: 'clamp(2rem, 5vw, 3.5rem)',
            color: '#f0f4ff', letterSpacing: '-0.03em',
            lineHeight: 1.1, marginBottom: '1.25rem',
          }}>
            {t('finalCta.headlineLine1')}<br />
            <span style={{
              background: 'linear-gradient(135deg, var(--brand), #00d4ff)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}>
              {t('finalCta.headlineLine2')}
            </span>
          </h2>
          <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1.05rem', color: '#85a8ff', marginBottom: '2.5rem', lineHeight: 1.7 }}>
            {t('finalCta.subtitle', { brand: BRAND })}
          </p>
          <button
            onClick={onCtaClick}
            style={{
              fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1.05rem',
              padding: '1rem 2.75rem', borderRadius: 14,
              background: 'linear-gradient(135deg, #0033e6 0%, #0066ff 100%)',
              color: 'white', border: 'none', cursor: 'pointer',
              boxShadow: '0 0 50px rgba(0,51,230,0.45), 0 8px 32px rgba(0,0,0,0.4)',
              transition: 'all 0.25s ease',
              letterSpacing: '0.01em',
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-3px) scale(1.02)'; (e.currentTarget as HTMLElement).style.boxShadow = '0 0 70px rgba(0,51,230,0.65), 0 12px 40px rgba(0,0,0,0.5)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = 'none'; (e.currentTarget as HTMLElement).style.boxShadow = '0 0 50px rgba(0,51,230,0.45), 0 8px 32px rgba(0,0,0,0.4)'; }}
          >
            {t('finalCta.cta')}
          </button>
          <div style={{ marginTop: '1rem', fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'rgba(133,168,255,0.45)' }}>
            {t('finalCta.footnote')}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
