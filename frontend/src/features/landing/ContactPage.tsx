import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { PublicFooter } from './components/PublicFooter';
import { Reveal } from './components/Reveal';
import { ApplyForm } from './components/ApplyForm';
import { Seo } from '../../seo/Seo';

const DARK_BG = 'rgb(var(--surface-page))';

/**
 * Where every marketing CTA lands. There is no self-serve signup and pricing is
 * agreed on a call, so applying is the only public entry point into the product.
 */
export function ContactPage() {
  const { t } = useTranslation('landing');

  useEffect(() => { window.scrollTo(0, 0); }, []);

  const points = t('contact.points', { returnObjects: true }) as string[];

  return (
    <div style={{ background: DARK_BG, minHeight: '100vh' }}>
      <Seo route="/contact" />

      {/* ── Hero ── */}
      <section style={{ textAlign: 'center', padding: '130px 2rem 3rem' }}>
        <Reveal>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '0.35rem 1rem', borderRadius: 999,
            background: 'rgb(var(--brand-600-rgb) / 0.1)', border: '1px solid rgb(var(--brand-600-rgb) / 0.25)',
            marginBottom: '1.5rem',
          }}>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.78rem', color: 'rgb(var(--text-muted))', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
              {t('contact.label')}
            </span>
          </div>
          <h1 style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 800,
            fontSize: 'clamp(2.5rem, 6vw, 4rem)',
            color: 'rgb(var(--text-primary))',
            letterSpacing: '-0.03em',
            lineHeight: 1.1,
            marginBottom: '1rem',
          }}>
            {t('contact.headlineLine1')}<br />
            <span style={{ background: 'linear-gradient(135deg, var(--brand), rgb(var(--accent-cyan-rgb)))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              {t('contact.headlineLine2')}
            </span>
          </h1>
          <p style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', color: 'rgb(var(--text-muted))', maxWidth: 520, margin: '0 auto', lineHeight: 1.7 }}>
            {t('contact.subtitle')}
          </p>
        </Reveal>
      </section>

      {/* ── What happens next ── */}
      <section style={{ padding: '0 2rem 3rem' }}>
        <Reveal>
          <ol style={{
            listStyle: 'none', padding: 0, margin: '0 auto', maxWidth: 620,
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '1rem',
          }}>
            {(Array.isArray(points) ? points : []).map((point, i) => (
              <li key={point} style={{
                padding: '1rem 1.1rem', borderRadius: 14,
                background: 'rgb(var(--surface-card) / 0.4)',
                border: '1px solid rgb(var(--brand-rgb) / 0.1)',
                fontFamily: 'var(--font-display)', fontSize: '0.85rem', lineHeight: 1.6,
                color: 'rgb(var(--text-secondary))',
              }}>
                <span style={{ display: 'block', color: 'rgb(var(--brand-600-rgb))', fontWeight: 700, marginBottom: '0.35rem' }}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                {point}
              </li>
            ))}
          </ol>
        </Reveal>
      </section>

      {/* ── Form ── */}
      <section style={{ padding: '0 2rem 7rem' }}>
        <ApplyForm />
      </section>

      <PublicFooter />

      <style>{`
        * { box-sizing: border-box; }
        html { scroll-behavior: smooth; }
      `}</style>
    </div>
  );
}
