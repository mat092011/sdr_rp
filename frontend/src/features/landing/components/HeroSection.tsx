import { useTranslation } from 'react-i18next';
import { BRAND } from '../../../i18n';
import { DemoCtaLink } from '../../demo/components/DemoCtaLink';

/**
 * The hero, rebuilt on the marketing token layer (roadmap §8, decisions 14–19).
 *
 * What came out, and why each was more than a style choice:
 *
 *   - `NeuralCanvas`. An animated neural network behind the headline is the most
 *     recognisable single visual of the AI-startup genre, it ran a
 *     requestAnimationFrame loop directly under the LCP element, and it argued
 *     against the thing the new system is built on — that type carries the
 *     visual weight. Deleted outright on 2026-09-05 once `FinalCTASection`, its
 *     last consumer, gave up painting its own ground.
 *   - `MagneticButton`. Cursor magnetism reads as a 2021 template. Deleted with
 *     it, and for the same reason: the same section held the last reference.
 *
 * The contour field does now stand behind this section (`MarketingGround`, mounted
 * by `LandingPage` since 2026-09-06), and the objection above is answered rather
 * than dropped. It was never to animation as such — it was to animation under the
 * largest text on the page. The field's mask cuts a transparent ellipse over the
 * whole copy column, so the lines exist only in the margins the headline leaves
 * empty and every word here still sits on bare canvas. What is gone is the
 * particle network that ran directly beneath the glyphs.
 *
 * That is also why this section no longer paints `bg-mkt-canvas` itself. An
 * element's own background is drawn above every negative-z-index descendant of
 * its stacking context, so the opaque fill here covered the field completely —
 * the canvas was mounted, sized and rendering, and nothing reached the screen.
 * The ground moved up to `.mkt-ground`, which is the box the field is
 * positioned against.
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
    <section className="mkt-hero">
      <div className="mkt-hero-inner px-6 text-center">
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
          {/* The demo takes the primary slot, and the sales form steps down to a
              ghost. Not a preference: this button used to read "Book a Demo" and
              led to a form that books a *call*, which was already the weaker of
              the two paths and became an outright lie the day /demo shipped. The
              lowest-friction route now gets the loudest button. */}
          <DemoCtaLink source="landing_hero" />
          {/* `mkt-btn-beam` — the showcase's travelling rim, reused. Of the two ghost
              buttons beside the demo, this is the one with a person at the end of it,
              and it had no way to say so while it was byte-identical to "see how it
              works". See `.mkt-btn-beam` in `landing.css`. */}
          <button type="button" onClick={onStartClick} className="mkt-btn mkt-btn-ghost mkt-btn-beam">
            {t('hero.salesCta')}
          </button>
          <button type="button" onClick={onSeeHowClick} className="mkt-btn mkt-btn-ghost">
            {t('hero.secondaryCta')}
          </button>
        </div>
      </div>
    </section>
  );
}
