import { useTranslation } from 'react-i18next';
import { NeuralCanvas } from './NeuralCanvas';
import { BRAND } from '../../../i18n';

const DARK_BG = 'rgb(var(--surface-page))';

export function HeroSection({ onStartClick, onSeeHowClick }: { onStartClick: () => void; onSeeHowClick: () => void }) {
  const { t } = useTranslation('landing');
  return (
    <section style={{ position: 'relative', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <NeuralCanvas />

      {/* Dark gradient overlay */}
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 80% 60% at 50% 40%, rgb(var(--brand-600-rgb) / 0.08) 0%, transparent 60%)' }} />
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '30%', background: `linear-gradient(to bottom, transparent, ${DARK_BG})` }} />
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '20%', background: `linear-gradient(to bottom, ${DARK_BG}, transparent)` }} />

      {/* Hero content */}
      <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', padding: '0 1.5rem', maxWidth: 960 }}>
        {/* Badge */}
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 8,
          padding: '0.35rem 1rem', borderRadius: 999,
          background: 'rgb(var(--brand-600-rgb) / 0.12)', border: '1px solid rgb(var(--brand-600-rgb) / 0.3)',
          marginBottom: '2rem',
          animation: 'fadeInDown 0.6s ease both',
        }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#00d4ff', display: 'inline-block', boxShadow: '0 0 8px #00d4ff', animation: 'pulse 2s infinite' }} />
          <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'rgb(var(--text-muted))', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            {t('hero.badge')}
          </span>
        </div>

        <h1 style={{
          fontFamily: 'Outfit, sans-serif',
          fontWeight: 700,
          fontSize: 'clamp(2rem, 5.5vw, 5.5rem)',
          lineHeight: 1.0,
          letterSpacing: '-0.01em',
          color: 'rgb(var(--text-primary))',
          marginBottom: '1.5rem',
          animation: 'fadeInUp 0.7s ease 0.1s both',
        }}>
          {t('hero.headlineLine1')}<br />
          <span style={{
            background: 'linear-gradient(135deg, var(--brand) 0%, #00d4ff 60%, var(--brand) 100%)',
            backgroundSize: '200% 100%',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            animation: 'shimmer 4s linear infinite',
          }}>
            {t('hero.headlineLine2')}
          </span>
        </h1>

        <p style={{
          fontFamily: 'Outfit, sans-serif',
          fontSize: 'clamp(1rem, 2.5vw, 1.2rem)',
          color: 'rgb(var(--text-muted))',
          maxWidth: 580,
          margin: '0 auto 2.5rem',
          lineHeight: 1.7,
          animation: 'fadeInUp 0.7s ease 0.2s both',
        }}>
          {t('hero.subtitle', { brand: BRAND })}
        </p>

        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap', animation: 'fadeInUp 0.7s ease 0.3s both' }}>
          <button
            onClick={onStartClick}
            style={{
              fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1rem',
              padding: '0.85rem 2.25rem', borderRadius: 12,
              background: 'linear-gradient(135deg, rgb(var(--brand-600-rgb)) 0%, #0066ff 100%)',
              color: 'white', border: 'none', cursor: 'pointer',
              boxShadow: '0 0 40px rgb(var(--brand-600-rgb) / 0.4), 0 4px 20px rgba(0,0,0,0.3)',
              transition: 'all 0.25s ease',
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'; (e.currentTarget as HTMLElement).style.boxShadow = '0 0 60px rgb(var(--brand-600-rgb) / 0.6), 0 8px 30px rgba(0,0,0,0.4)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = 'none'; (e.currentTarget as HTMLElement).style.boxShadow = '0 0 40px rgb(var(--brand-600-rgb) / 0.4), 0 4px 20px rgba(0,0,0,0.3)'; }}
          >
            {t('hero.primaryCta')}
          </button>
          <button
            onClick={onSeeHowClick}
            style={{
              fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1rem',
              padding: '0.85rem 2.25rem', borderRadius: 12,
              background: 'rgb(var(--brand-rgb) / 0.08)',
              color: 'rgb(var(--text-muted))', border: '1px solid rgb(var(--brand-rgb) / 0.25)', cursor: 'pointer',
              transition: 'all 0.25s ease',
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgb(var(--brand-rgb) / 0.15)'; (e.currentTarget as HTMLElement).style.color = 'rgb(var(--text-primary))'; (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--brand-rgb) / 0.5)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'rgb(var(--brand-rgb) / 0.08)'; (e.currentTarget as HTMLElement).style.color = 'rgb(var(--text-muted))'; (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--brand-rgb) / 0.25)'; }}
          >
            {t('hero.secondaryCta')}
          </button>
        </div>
      </div>

      {/* Scroll indicator */}
      <div style={{
        position: 'absolute', bottom: '2rem', left: '50%', transform: 'translateX(-50%)',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
        animation: 'fadeIn 1s ease 1s both',
      }}>
        <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.7rem', color: 'rgb(var(--text-muted) / 0.5)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>{t('hero.scroll')}</span>
        <div style={{ width: 1, height: 40, background: 'linear-gradient(to bottom, rgb(var(--brand-rgb) / 0.4), transparent)', animation: 'pulse 2s infinite' }} />
      </div>
    </section>
  );
}
