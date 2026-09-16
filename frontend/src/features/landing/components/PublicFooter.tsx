import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BRAND } from '../../../i18n';
import { useLocale } from '../../../contexts/LocaleContext';
import { localePath } from '../../../i18n/routing';
import { LogoMark } from '../../../components/layout/logo';

/**
 * Marketing footer, on all five public routes.
 *
 * Ported to the `--mkt-*` layer 2026-09-06. Three things came out with the dark
 * styling. Its grid class was `.lp-footer`, defined in `landing.css` — a file
 * only `LandingPage` imports — so on four of the five routes it wore no layout at
 * all and its two columns stacked; that rule is `.mkt-footer` in `index.css` now.
 * Its link hovers were a pair of `onMouseEnter`/`onMouseLeave` handlers writing
 * `style.color`, which CSS does in one rule and which JS cannot do for
 * `:focus-visible`. And it carried its own inline copy of the logo mark, a second
 * one beside `components/layout/logo`, now deleted in favour of the shared export.
 *
 * The links are real anchors in the current locale on purpose: this footer is how
 * a crawler discovers the other marketing pages, and a button carries no href.
 */
export function PublicFooter() {
  const { t } = useTranslation('landing');
  const { language } = useLocale();

  const links = [
    { label: t('platform.label'), href: localePath(language, '/platform') },
    { label: t('pricing.label'), href: localePath(language, '/pricing') },
    { label: t('contact.label'), href: localePath(language, '/contact') },
  ];

  return (
    // No background of its own — the page behind it is already the right colour on
    // every route. It shared the landing's closing ground until 2026-09-06, when
    // the contour field was pulled back to the CTA above: a moving texture behind
    // the smallest, densest type on the page spends contrast on the block nobody
    // came for. Measured, the links went from 5.57:1 on the field to 6.41:1 off it.
    <footer
      style={{
        borderTop: '1px solid var(--color-mkt-hairline)',
        padding: '3.5rem 1.5rem 2.5rem',
      }}
    >
      <div className="mkt-footer">
        <div style={{ maxWidth: '20rem' }}>
          <Link to={localePath(language, '/')} className="mkt-footer-brand">
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: 'var(--color-mkt-action)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {/* The glyph strokes in white, not `currentColor`, so the tile has
                  to be dark enough to carry it — #0033e6 measures 8.03:1. */}
              <LogoMark size={14} />
            </span>
            <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--color-mkt-ink)' }}>
              neurobound
            </span>
          </Link>
          <p style={{ fontSize: '0.875rem', color: 'var(--color-mkt-pencil)', lineHeight: 1.6, margin: 0 }}>
            {t('footer.tagline', { brand: BRAND })}
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div
            style={{
              fontSize: '0.75rem',
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: 'var(--color-mkt-pencil)',
            }}
          >
            {t('footer.product')}
          </div>
          {links.map(({ label, href }) => (
            <Link key={href} to={href} className="mkt-footer-link">
              {label}
            </Link>
          ))}
        </div>
      </div>

      <div
        style={{
          maxWidth: 'var(--container-mkt)',
          margin: '2.5rem auto 0',
          paddingTop: '1.5rem',
          borderTop: '1px solid var(--color-mkt-hairline)',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '1rem',
          justifyContent: 'space-between',
          fontSize: '0.8rem',
          color: 'var(--color-mkt-pencil)',
        }}
      >
        <span>{t('footer.copyright', { brand: BRAND })}</span>
        {/* /privacy also carries the provider identification (§5 TMG); /cookies is
            where the analytics choice can be changed again — withdrawing has to be
            as easy as granting. */}
        <span style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
          <Link to={localePath(language, '/privacy')} className="mkt-footer-link">
            {t('privacy.label')}
          </Link>
          <Link to={localePath(language, '/cookies')} className="mkt-footer-link">
            {t('cookies.label')}
          </Link>
        </span>
      </div>
    </footer>
  );
}
