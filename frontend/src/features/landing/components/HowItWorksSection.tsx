import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { BRAND } from '../../../i18n';

export function HowItWorksSection() {
  const { t } = useTranslation('landing');
  const stepsData = t('howItWorks.steps', { returnObjects: true, brand: BRAND }) as { title: string; body: string }[];

  const lineRef = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const el = lineRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setDrawn(true); obs.disconnect(); }
    }, { threshold: 0.25 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <section id="how-it-works" style={{ padding: 'var(--section-pad) 1.5rem' }}>
      <div className="lp-how">
        {/* Sticky intro */}
        <div className="lp-how-intro">
          <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'var(--fs-h2)', color: 'rgb(var(--text-primary))', letterSpacing: '-0.025em', lineHeight: 1.1, marginBottom: '1rem' }}>
            {t('howItWorks.headline')}
          </h2>
          <p style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lead)', color: 'rgb(var(--text-muted))', lineHeight: 1.65, maxWidth: 420, margin: 0 }}>
            {t('howItWorks.intro')}
          </p>
        </div>

        {/* Timeline */}
        <div ref={lineRef} style={{ position: 'relative', paddingLeft: '2.75rem' }}>
          {/* Drawing line */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute', left: 14, top: 8, bottom: 8, width: 2,
              background: 'linear-gradient(to bottom, rgb(var(--brand-600-rgb)), rgb(var(--accent-rgb) / 0.15))',
              transformOrigin: 'top',
              transform: drawn ? 'scaleY(1)' : 'scaleY(0)',
              transition: 'transform 1.1s var(--ease-out-expo)',
            }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2.75rem' }}>
            {stepsData.map(({ title, body }, i) => (
              <Reveal key={title} delay={i * 130}>
                <div style={{ position: 'relative' }}>
                  {/* node dot */}
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute', left: '-2.75rem', top: 2,
                      transform: 'translateX(-40%)',
                      width: 14, height: 14, borderRadius: '50%',
                      background: 'var(--brand-gradient)',
                      boxShadow: '0 0 0 4px rgb(var(--surface-page)), 0 0 14px rgb(var(--brand-600-rgb) / 0.6)',
                    }}
                  />
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'rgb(var(--brand-600-rgb))', letterSpacing: '0.08em', marginBottom: '0.4rem' }}>
                    {String(i + 1).padStart(2, '0')}
                  </div>
                  <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.25rem', color: 'rgb(var(--text-primary))', marginBottom: '0.5rem' }}>{title}</h3>
                  <p style={{ fontFamily: 'var(--font-display)', fontSize: '0.95rem', color: 'rgb(var(--text-muted))', lineHeight: 1.7, margin: 0 }}>{body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
