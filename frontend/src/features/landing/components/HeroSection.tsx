import { useTranslation } from 'react-i18next';
import { NeuralCanvas } from './NeuralCanvas';
import { MagneticButton } from './MagneticButton';
import { BRAND } from '../../../i18n';

const DARK_BG = 'rgb(var(--surface-page))';

const lineMask: React.CSSProperties = {
  display: 'block',
  overflow: 'hidden',
  paddingBottom: '0.12em',
  marginBottom: '-0.12em',
};

export function HeroSection({ onStartClick, onSeeHowClick }: { onStartClick: () => void; onSeeHowClick: () => void }) {
  const { t } = useTranslation('landing');
  return (
    <section
      className="lp-hero"
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <NeuralCanvas />

      {/* Depth + readability overlays */}
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 80% 60% at 50% 38%, rgb(var(--brand-600-rgb) / 0.10) 0%, transparent 60%)' }} />
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '34%', background: `linear-gradient(to bottom, transparent, ${DARK_BG})` }} />
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '20%', background: `linear-gradient(to bottom, ${DARK_BG}, transparent)` }} />

      <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', padding: '0 1.5rem', maxWidth: 980 }}>
        {/* Badge */}
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 8,
          padding: '0.4rem 1rem', borderRadius: 999,
          background: 'rgb(var(--brand-600-rgb) / 0.12)', border: '1px solid rgb(var(--brand-600-rgb) / 0.3)',
          marginBottom: '2rem',
          animation: 'fadeInDown var(--dur-entrance) var(--ease-out-expo) both',
        }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'rgb(var(--accent-cyan-rgb))', display: 'inline-block', boxShadow: '0 0 8px rgb(var(--accent-cyan-rgb))', animation: 'pulse 2s infinite' }} />
          <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.8rem', color: 'rgb(var(--text-muted))', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            {t('hero.badge')}
          </span>
        </div>

        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 700,
          fontSize: 'var(--fs-display)',
          lineHeight: 'var(--lh-display)',
          letterSpacing: 'var(--ls-display)',
          color: 'rgb(var(--text-primary))',
          marginBottom: '1.5rem',
        }}>
          <span style={lineMask}>
            <span style={{ display: 'block', animation: 'riseIn var(--dur-editorial) var(--ease-out-expo) 0.15s both' }}>
              {t('hero.headlineLine1')}
            </span>
          </span>
          <span style={lineMask}>
            <span style={{
              display: 'block',
              background: 'linear-gradient(115deg, var(--brand) 0%, rgb(var(--accent-cyan-rgb)) 45%, var(--brand) 100%)',
              backgroundSize: '220% 100%',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              animation: 'riseIn var(--dur-editorial) var(--ease-out-expo) 0.28s both, sweep 1.4s var(--ease-out-expo) 0.6s both',
            }}>
              {t('hero.headlineLine2')}
            </span>
          </span>
        </h1>

        <p style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'var(--fs-lead)',
          color: 'rgb(var(--text-muted))',
          maxWidth: 600,
          margin: '0 auto 2.5rem',
          lineHeight: 1.65,
          animation: 'fadeInUp var(--dur-entrance) var(--ease-out-expo) 0.45s both',
        }}>
          {t('hero.subtitle', { brand: BRAND })}
        </p>

        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap', animation: 'fadeInUp var(--dur-entrance) var(--ease-out-expo) 0.58s both' }}>
          <MagneticButton
            onClick={onStartClick}
            className="lp-btn lp-btn-primary"
            aria-label={t('hero.primaryCta')}
          >
            <span style={{ padding: '0.9rem 2.25rem', display: 'inline-block', fontSize: '1rem' }}>{t('hero.primaryCta')}</span>
          </MagneticButton>
          <button
            onClick={onSeeHowClick}
            className="lp-btn lp-btn-ghost"
            style={{ padding: '0.9rem 2.25rem', fontSize: '1rem' }}
          >
            {t('hero.secondaryCta')}
          </button>
        </div>
      </div>
    </section>
  );
}
