import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PublicFooter } from './components/PublicFooter';
import { Reveal } from './components/Reveal';
import { SectionLabel } from './components/SectionLabel';
import { FeatureRow } from './components/FeatureRow';
import { GenerateMock } from './components/GenerateMock';
import { ResearchMock } from './components/ResearchMock';
import { TrainMock } from './components/TrainMock';
import { AdminMock } from './components/AdminMock';
import { SecuritySection } from './components/SecuritySection';
import { BRAND } from '../../i18n';

const DARK_BG = '#030b1a';

export function PlatformPage() {
  const { t } = useTranslation('landing');
  const navigate = useNavigate();

  useEffect(() => { window.scrollTo(0, 0); }, []);

  const pills = [
    { val: '< 10s', label: t('platform.pills.research') },
    { val: '3×', label: t('platform.pills.replyRate') },
    { val: '100%', label: t('platform.pills.serverSide') },
    { val: 'SOC 2', label: t('platform.pills.soc2') },
  ];

  const rowKeys = ['generate', 'research', 'train', 'admin'] as const;
  type RowKey = (typeof rowKeys)[number];
  const getCaps = (key: RowKey) =>
    t(`platform.rows.${key}.caps`, { returnObjects: true }) as string[];

  return (
    <div style={{ background: DARK_BG, minHeight: '100vh' }}>

      {/* ── Hero ── */}
      <section style={{ padding: '130px 2rem 5rem', textAlign: 'center' }}>
        <Reveal>
          <SectionLabel>{t('platform.label')}</SectionLabel>
          <h1 style={{
            fontFamily: 'Outfit, sans-serif', fontWeight: 700,
            fontSize: 'clamp(2.5rem, 6vw, 4.25rem)',
            color: '#f0f4ff', letterSpacing: '-0.03em', lineHeight: 1.08,
            marginBottom: '1.25rem',
          }}>
            {t('platform.headlineLine1')}<br />
            <span style={{ background: 'linear-gradient(135deg, #4d78ff, #00d4ff)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              {t('platform.headlineLine2')}
            </span>
          </h1>
          <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1.1rem', color: '#85a8ff', maxWidth: 560, margin: '0 auto', lineHeight: 1.75 }}>
            {t('platform.subtitle', { brand: BRAND })}
          </p>
        </Reveal>

        {/* Stat pills */}
        <Reveal delay={150}>
          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap', marginTop: '2.5rem' }}>
            {pills.map(({ val, label }) => (
              <div key={label} style={{ padding: '0.5rem 1.25rem', borderRadius: 999, background: 'rgba(0,51,230,0.08)', border: '1px solid rgba(0,51,230,0.2)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontFamily: 'Share Tech Mono, monospace', fontSize: '0.9rem', color: '#4d78ff' }}>{val}</span>
                <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: '#85a8ff' }}>{label}</span>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* ── Feature Sections ── */}
      <section style={{ padding: '3rem 2rem 6rem', maxWidth: 1100, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '6rem' }}>

        <FeatureRow
          delay={0}
          label={t('platform.rows.generate.label')}
          title={t('platform.rows.generate.title')}
          subtitle={t('platform.rows.generate.subtitle', { brand: BRAND })}
          caps={getCaps('generate')}
          icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
            </svg>
          }
          mockUI={<GenerateMock />}
        />

        <FeatureRow
          delay={0}
          reverse
          label={t('platform.rows.research.label')}
          title={t('platform.rows.research.title')}
          subtitle={t('platform.rows.research.subtitle', { brand: BRAND })}
          caps={getCaps('research')}
          icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          }
          mockUI={<ResearchMock />}
        />

        <FeatureRow
          delay={0}
          label={t('platform.rows.train.label')}
          title={t('platform.rows.train.title')}
          subtitle={t('platform.rows.train.subtitle')}
          caps={getCaps('train')}
          icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.62 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
            </svg>
          }
          mockUI={<TrainMock />}
        />

        <FeatureRow
          delay={0}
          reverse
          label={t('platform.rows.admin.label')}
          title={t('platform.rows.admin.title')}
          subtitle={t('platform.rows.admin.subtitle')}
          caps={getCaps('admin')}
          icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
              <rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
            </svg>
          }
          mockUI={<AdminMock />}
        />
      </section>

      <SecuritySection />

      {/* ── CTA ── */}
      <section style={{ padding: '6rem 2rem', textAlign: 'center' }}>
        <Reveal>
          <h2 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(1.75rem, 4vw, 3rem)', color: '#f0f4ff', letterSpacing: '-0.025em', marginBottom: '1rem' }}>
            {t('platform.ctaTitle')}
          </h2>
          <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1rem', color: '#85a8ff', marginBottom: '2rem' }}>
            {t('platform.ctaSubtitle')}
          </p>
          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              onClick={() => navigate('/login')}
              style={{
                fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1rem',
                padding: '0.9rem 2.25rem', borderRadius: 12,
                background: 'linear-gradient(135deg, #0033e6, #0066ff)',
                color: 'white', border: 'none', cursor: 'pointer',
                boxShadow: '0 0 40px rgba(0,51,230,0.4)', transition: 'all 0.25s ease',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'; (e.currentTarget as HTMLElement).style.boxShadow = '0 0 60px rgba(0,51,230,0.6)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = 'none'; (e.currentTarget as HTMLElement).style.boxShadow = '0 0 40px rgba(0,51,230,0.4)'; }}
            >
              {t('platform.ctaStart')}
            </button>
            <button
              onClick={() => navigate('/pricing')}
              style={{
                fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1rem',
                padding: '0.9rem 2.25rem', borderRadius: 12,
                background: 'rgba(77,120,255,0.08)', color: '#85a8ff',
                border: '1px solid rgba(77,120,255,0.25)', cursor: 'pointer', transition: 'all 0.25s ease',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(77,120,255,0.15)'; (e.currentTarget as HTMLElement).style.color = '#f0f4ff'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(77,120,255,0.08)'; (e.currentTarget as HTMLElement).style.color = '#85a8ff'; }}
            >
              {t('platform.ctaPricing')}
            </button>
          </div>
        </Reveal>
      </section>

      <PublicFooter />

      <style>{`
        * { box-sizing: border-box; }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
        .train-mock-scroll::-webkit-scrollbar { width: 4px; }
        .train-mock-scroll::-webkit-scrollbar-track { background: transparent; }
        .train-mock-scroll::-webkit-scrollbar-thumb { background: rgba(77,120,255,0.25); border-radius: 999px; }
        .train-mock-scroll::-webkit-scrollbar-thumb:hover { background: rgba(77,120,255,0.45); }
        .train-mock-scroll { scrollbar-width: thin; scrollbar-color: rgba(77,120,255,0.25) transparent; }
      `}</style>
    </div>
  );
}
