import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { PublicFooter } from './components/PublicFooter';
import { Reveal } from './components/Reveal';
import { ApplyForm } from './components/ApplyForm';
import { MarketingGround } from './components/MarketingGround';
import { Seo } from '../../seo/Seo';
import { BRAND } from '../../i18n';

/**
 * Where every marketing CTA lands. There is no self-serve signup and pricing is
 * agreed on a call, so asking for a demo is the only public entry point into the
 * product.
 *
 * Rebuilt on the `--mkt-*` layer 2026-09-06. Three things went with the dark
 * styling: a `DARK_BG` constant that had been resolving to a light colour ever
 * since `data-surface="marketing"` pinned this surface; a gradient headline whose
 * cyan half measured 1.68:1 here; and a page-scoped `<style>` block that set
 * `box-sizing` and `scroll-behavior` globally from inside one route — both of
 * which `index.css` already sets for the whole app.
 */
export function ContactPage() {
  const { t } = useTranslation('landing');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const points = t('contact.points', { returnObjects: true }) as string[];

  return (
    <div className="mkt-page">
      <Seo route="/contact" />

      {/* One ground covering the headline and the four steps rather than two, since
          they run together with no gap: the field would otherwise stop and restart
          across a boundary a visitor cannot see. It fades out above the form, which
          is the block on this page that has to be read carefully. */}
      <MarketingGround>
      <section className="mkt-section" style={{ textAlign: 'center', paddingBottom: '2.5rem' }}>
        <Reveal>
          <div className="mkt-wrap">
            <div className="mkt-eyebrow">{t('contact.label')}</div>
            <h1 className="mkt-h1" style={{ marginBottom: '1.25rem' }}>
              {t('contact.headlineLine1')}
              <br />
              {t('contact.headlineLine2')}
            </h1>
            {/* `contact.subtitle` carries `{{brand}}` and this call site never
                passed it, so the literal braces were printed on /contact in all
                four locales. Found by screenshotting the page rather than by
                reading it — nothing in lint, tsc or i18nParity can see a missing
                interpolation value. */}
            <p className="mkt-lead">{t('contact.subtitle', { brand: BRAND })}</p>
          </div>
        </Reveal>
      </section>

      {/* What happens after the form — four steps, numbered, because the thing
          this page has to overcome is not knowing what you are signing up for. */}
      <section className="mkt-section" style={{ paddingBlock: '0 2.5rem' }}>
        <Reveal>
          <ol
            className="mkt-wrap"
            style={{
              listStyle: 'none',
              padding: 0,
              margin: '0 auto',
              maxWidth: '52rem',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(11rem, 1fr))',
              gap: '1rem',
            }}
          >
            {(Array.isArray(points) ? points : []).map((point, i) => (
              <li key={point} className="mkt-card" style={{ padding: '1.1rem 1.2rem' }}>
                <span
                  style={{
                    display: 'block',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.78rem',
                    color: 'var(--color-mkt-action)',
                    marginBottom: '0.45rem',
                  }}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span style={{ fontSize: '0.875rem', lineHeight: 1.6, color: 'var(--color-mkt-pencil)' }}>
                  {point}
                </span>
              </li>
            ))}
          </ol>
        </Reveal>
      </section>

      </MarketingGround>

      <section className="mkt-section" style={{ paddingBlock: '0 var(--section-pad)' }}>
        <ApplyForm />
      </section>

      <PublicFooter />
    </div>
  );
}
