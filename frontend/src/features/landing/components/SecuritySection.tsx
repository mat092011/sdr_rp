import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { SectionLabel } from './SectionLabel';

/**
 * The six security facts on /platform.
 *
 * The emoji went with the dark styling, and not only because they looked out of
 * place. `🔒🏢🔑📊🛡️⚡` render as six different pictures on six different
 * platforms — colour on Apple, flat on Windows, missing glyphs on some Linux
 * builds — so they were the one part of this page nobody could see the same way
 * twice. On a surface whose stated principle is that type carries the visual
 * weight, six headings do the job the emoji were standing in for.
 */
export function SecuritySection() {
  const { t } = useTranslation('landing');
  const items = t('security.items', { returnObjects: true }) as { title: string; body: string }[];

  return (
    // No `background` here since 2026-09-06. The card tone moved to the
    // `MarketingGround` wrapper on /platform, because an element paints its own
    // background above every negative-z-index descendant of its stacking context —
    // a section that keeps its fill covers the contour field completely, and the
    // canvas renders into nothing with no error anywhere to say so.
    <section className="mkt-section">
      <div className="mkt-wrap">
        <Reveal>
          <div style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
            <SectionLabel>{t('security.label')}</SectionLabel>
            <h2 className="mkt-h2">{t('security.headline')}</h2>
          </div>
        </Reveal>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(15rem, 1fr))',
            gap: '1.5rem',
          }}
        >
          {(Array.isArray(items) ? items : []).map(({ title, body }, i) => (
            <Reveal key={title} delay={i * 60}>
              <div
                style={{
                  padding: '1.75rem',
                  borderRadius: 'var(--radius-mkt-container)',
                  background: 'var(--color-mkt-canvas)',
                  border: '1px solid var(--color-mkt-hairline)',
                  height: '100%',
                }}
              >
                <h4 style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--color-mkt-ink)', marginBottom: '0.5rem' }}>
                  {title}
                </h4>
                <p style={{ fontSize: '0.85rem', color: 'var(--color-mkt-pencil)', lineHeight: 1.7, margin: 0 }}>
                  {body}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
