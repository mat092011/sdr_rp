import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './landing.css';
import { Seo } from '../../seo/Seo';
import { PublicFooter } from './components/PublicFooter';
import { HeroSection } from './components/HeroSection';
import { FeaturesSection } from './components/FeaturesSection';
import { CampaignsSection } from './components/CampaignsSection';
import { ProductFilmSection } from './components/ProductFilmSection';
import { FinalCTASection } from './components/FinalCTASection';
import { MarketingGround } from './components/MarketingGround';
import { useLocale } from '../../contexts/LocaleContext';
import { localePath } from '../../i18n/routing';

const PAGE_BG = 'var(--color-mkt-canvas)';

export function LandingPage() {
  const navigate = useNavigate();
  const { language } = useLocale();

  // The secondary path, for a visitor who wants a person rather than a product.
  // It was the *only* path until /demo shipped — there was no self-serve signup,
  // so every headline CTA led here. Now the headline button goes straight into the
  // demo (`DemoCtaLink`) and this is what sits beside it, in the visitor's locale.
  const applyPath = localePath(language, '/contact');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    // `overflow-x: clip`, not `hidden`. There is no such thing as hidden on one
    // axis: `overflow-x: hidden` forces the used value of `overflow-y` to `auto`,
    // which makes this div a scroll container — and a `position: sticky` child
    // then sticks to a box that never scrolls, so the showcase would simply not
    // pin. `clip` suppresses the overflow without creating a scrollport.
    <div style={{ background: PAGE_BG, minHeight: '100vh', overflowX: 'clip' }}>
      <Seo route="/" />

      {/*
        The contour field also stands behind the hero. It did not, until 2026-09-06:
        the argument written into `HeroSection` was that nothing should move under
        the largest text on the page, and it still holds — which is why the mask
        below cuts a hole through the middle of the field rather than dimming it.
        The lines live in the margins the headline leaves empty; where there is
        something to read the ground is bare canvas, exactly as before.
      */}
      <MarketingGround opacity={0.28} scale={1.35}>
        <HeroSection
          onStartClick={() => navigate(applyPath)}
          onSeeHowClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })}
        />
      </MarketingGround>

      {/*
        No social proof between the hero and the features, deliberately (roadmap §8 decision 11).
        There used to be three sections here — a partner marquee, a stats row and testimonials — and
        every fact in all three was invented: six companies that do not exist, three named people
        quoted about a product they never used, and four figures led by "847 companies onboarded"
        for a product whose own comment two lines above records that there is no self-serve signup.

        They come back one at a time, each when there is something real behind it. Until then the
        product mocks in `FeaturesSection` are the only evidence the page offers, and they are the
        only evidence it had that was true.
      */}
      <FeaturesSection />

      {/*
        The deck above walks four jobs and every one of them is a verb that forgets
        what it did. This is the noun they run inside, and it has to follow them:
        before the four cards there is nothing yet for a campaign to gather.

        It also takes the canvas back, which is what gives the night slab a bottom
        edge. `CampaignsSection` carries the rest of that argument, including why
        it is the one section after the showcase with no contour field behind it.
      */}
      <CampaignsSection />

      <ProductFilmSection demoHref={localePath(language, '/demo')} />

      {/*
        `HowItWorksSection` — "From zero to pipeline in minutes" — stood here until
        2026-09-05. Three numbered steps whose content the showcase above now shows
        rather than describes: connect a workspace, research and generate, train and
        close. Once the showcase became a walk through the product itself, the
        timeline was the same story told twice, and the weaker telling.
      */}
      {/*
        The closing CTA gets the field; the footer does not, and the boundary is
        deliberate. A footer is the page's colophon — small type, dense links, the
        one block a visitor reads to leave rather than to be persuaded — and putting
        a moving texture behind it costs contrast on the smallest text on the page
        to decorate the part nobody came for. The field ends where the persuasion
        does.
      */}
      <MarketingGround field="open">
        <FinalCTASection onCtaClick={() => navigate(applyPath)} />
      </MarketingGround>

      <PublicFooter />
    </div>
  );
}
