import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GenerateMock } from './GenerateMock';
import { ResearchMock } from './ResearchMock';
import { TrainMock } from './TrainMock';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';

const PencilIcon = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
  </svg>
);
const SearchIcon = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
    <line x1="11" y1="8" x2="11" y2="14" /><line x1="8" y1="11" x2="14" y2="11" />
  </svg>
);
const PhoneIcon = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.62 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
  </svg>
);

const TABS = [
  { key: 'generate', icon: PencilIcon, Mock: GenerateMock },
  { key: 'research', icon: SearchIcon, Mock: ResearchMock },
  { key: 'train', icon: PhoneIcon, Mock: TrainMock },
] as const;

const AUTO_MS = 8000;

export function FeatureShowcase() {
  const { t } = useTranslation('landing');
  const [active, setActive] = useState(0);
  const interacted = useRef(false);
  const reduced = usePrefersReducedMotion();

  // Auto-advance until the user interacts (or reduced motion is requested).
  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => {
      if (interacted.current) return;
      setActive(a => (a + 1) % TABS.length);
    }, AUTO_MS);
    return () => window.clearInterval(id);
  }, [reduced]);

  const select = (i: number) => {
    interacted.current = true;
    setActive(i);
  };

  const ActiveMock = TABS[active].Mock;

  return (
    <div className="lp-showcase">
      {/* Tab rail */}
      <div className="lp-showcase-rail" role="tablist" aria-label={t('features.label')}>
        {TABS.map((tab, i) => {
          const isActive = i === active;
          return (
            <button
              key={tab.key}
              role="tab"
              aria-selected={isActive}
              onClick={() => select(i)}
              style={{
                textAlign: 'left', cursor: 'pointer', width: '100%',
                display: 'block',
                padding: '1.25rem 1.35rem',
                borderRadius: 16,
                border: isActive ? '1px solid rgb(var(--accent-rgb) / 0.45)' : '1px solid rgb(var(--brand-rgb) / 0.12)',
                background: isActive ? 'rgb(var(--brand-600-rgb) / 0.12)' : 'rgb(var(--surface-card) / 0.4)',
                transition: 'border-color var(--dur-base) ease, background var(--dur-base) ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{
                  width: 40, height: 40, borderRadius: 10, flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: isActive ? 'var(--brand-gradient)' : 'rgb(var(--brand-rgb) / 0.1)',
                  color: isActive ? '#fff' : 'rgb(var(--text-muted))',
                  boxShadow: isActive ? '0 4px 18px rgb(var(--brand-600-rgb) / 0.4)' : 'none',
                  transition: 'all var(--dur-base) ease',
                }}>
                  {tab.icon}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.1rem', color: 'rgb(var(--text-primary))' }}>
                    {t(`features.${tab.key}.title`)}
                  </div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: '0.85rem', color: 'rgb(var(--text-muted))' }}>
                    {t(`features.${tab.key}.tagline`)}
                  </div>
                </div>
              </div>

              {/* Expanded detail for the active tab */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateRows: isActive ? '1fr' : '0fr',
                  transition: reduced ? 'none' : 'grid-template-rows var(--dur-slow) var(--ease-out-expo)',
                }}
              >
                <div style={{ overflow: 'hidden' }}>
                  <p style={{
                    fontFamily: 'var(--font-display)', fontSize: '0.9rem',
                    color: 'rgb(var(--text-muted))', lineHeight: 1.6,
                    margin: '0.9rem 0 0', paddingLeft: 52,
                  }}>
                    {t(`features.${tab.key}.description`)}
                  </p>
                  <ul style={{ listStyle: 'none', padding: '0 0 0 52px', margin: '0.9rem 0 0' }}>
                    {(t(`features.${tab.key}.capabilities`, { returnObjects: true }) as string[]).map(cap => (
                      <li key={cap} style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--font-display)', fontSize: '0.82rem', color: 'rgb(var(--text-secondary))', marginBottom: '0.4rem' }}>
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'linear-gradient(135deg, rgb(var(--brand-600-rgb)), rgb(var(--accent-cyan-rgb)))', flexShrink: 0 }} />
                        {cap}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Product mock panel */}
      <div className="lp-showcase-panel">
        <div className="lp-browser">
          <div className="lp-browser-bar">
            <span className="lp-browser-dot" /><span className="lp-browser-dot" /><span className="lp-browser-dot" />
          </div>
          <div style={{ padding: '1rem' }}>
            <div
              key={active}
              style={{ animation: reduced ? 'none' : 'fadeInUp var(--dur-slow) var(--ease-out-expo) both' }}
            >
              <ActiveMock />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
