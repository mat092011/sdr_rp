import { useTranslation } from 'react-i18next';
import { BRAND } from '../../../i18n';

/**
 * The hero, rebuilt on the marketing token layer (roadmap §8, decisions 14–19).
 *
 * What came out, and why each was more than a style choice:
 *
 *   - `NeuralCanvas`. An animated neural network behind the headline is the most
 *     recognisable single visual of the AI-startup genre, it ran a
 *     requestAnimationFrame loop directly under the LCP element, and it argued
 *     against the thing the new system is built on — that type carries the
 *     visual weight. Still imported by `FinalCTASection`, so the file survives
 *     until that section is reworked; it is on the delete list, not deleted yet.
 *   - `MagneticButton`. Cursor magnetism reads as a 2021 template. Same
 *     disposition: `FinalCTASection` still holds the last reference.
 *   - The badge. A pill, a pulsing neon dot and an acronym stacked above the
 *     headline. Nothing replaces it: the mode pill belongs to `FeatureShowcase`,
 *     where it has a panel to switch, and a pill in the hero would be a control
 *     that controls nothing — the same objection that removed the showcase's 8s
 *     auto-advance.
 *   - The gradient text and its 1.4s sweep. The manifesto is the loudest thing
 *     on this page; painting it in a moving gradient made the treatment the
 *     message. Ink at 17.18:1 is louder than any gradient at 4.01:1.
 *
 * The headline is `font-sans`, not a separate display face, and that is now the
 * whole system rather than a marketing exception. Inter and Outfit were replaced
 * together by one superfamily, so `--font-sans` and `--font-display` both resolve
 * to Geist; the hero's -0.05em tracking is a weight-and-tracking gesture the body
 * face is drawn to take, which is exactly what the round geometric forms it
 * replaced could not do. There is no font seam at `isMarketingPath` any more —
 * only the theme and the header split there.
 */

/**
 * Each headline line is a window its own text rises into, which is why there are
 * two spans per line rather than one. The padding/margin pair is not decoration:
 * `overflow: hidden` on a line box clips descenders — the "p" in "people" —
 * so the box is grown downward and pulled back up by the same amount.
 */
const lineMask: React.CSSProperties = {
  display: 'block',
  overflow: 'hidden',
  paddingBottom: '0.12em',
  marginBottom: '-0.12em',
};

export function HeroSection({ onStartClick, onSeeHowClick }: { onStartClick: () => void; onSeeHowClick: () => void }) {
  const { t } = useTranslation('landing');
  return (
    <section className="mkt-hero bg-mkt-canvas">
      <div className="mx-auto max-w-mkt px-6 text-center">
        <h1 className="font-sans font-bold text-mkt-display text-mkt-ink">
          <span style={lineMask}>
            <span className="block" style={{ animation: 'riseIn var(--dur-editorial) var(--ease-out-expo) 0.05s both' }}>
              {t('hero.headlineLine1')}
            </span>
          </span>
          <span style={lineMask}>
            <span className="block" style={{ animation: 'riseIn var(--dur-editorial) var(--ease-out-expo) 0.15s both' }}>
              {t('hero.headlineLine2')}
            </span>
          </span>
        </h1>

        <p
          className="mx-auto mt-8 max-w-2xl font-sans font-medium text-mkt-lead text-mkt-pencil"
          style={{ animation: 'fadeInUp var(--dur-entrance) var(--ease-out-expo) 0.3s both' }}
        >
          {t('hero.subtitle', { brand: BRAND })}
        </p>

        <div
          className="mt-10 flex flex-wrap justify-center gap-3"
          style={{ animation: 'fadeInUp var(--dur-entrance) var(--ease-out-expo) 0.38s both' }}
        >
          <button type="button" onClick={onStartClick} className="mkt-btn mkt-btn-primary">
            {t('hero.primaryCta')}
          </button>
          <button type="button" onClick={onSeeHowClick} className="mkt-btn mkt-btn-ghost">
            {t('hero.secondaryCta')}
          </button>
        </div>
      </div>
    </section>
  );
}
