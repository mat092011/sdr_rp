import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './landing.css';
import { Seo } from '../../seo/Seo';
import { PublicFooter } from './components/PublicFooter';
import { HeroSection } from './components/HeroSection';
import { FeaturesSection } from './components/FeaturesSection';
import { HowItWorksSection } from './components/HowItWorksSection';
import { FinalCTASection } from './components/FinalCTASection';
import { useLocale } from '../../contexts/LocaleContext';
import { localePath } from '../../i18n/routing';

const DARK_BG = 'rgb(var(--surface-page))';

export function LandingPage() {
  const navigate = useNavigate();
  const { language } = useLocale();

  // There is no self-serve signup — accounts are provisioned after a call — so
  // every headline CTA leads to the application form, in the visitor's locale.
  const applyPath = localePath(language, '/contact');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div style={{ background: DARK_BG, minHeight: '100vh', overflowX: 'hidden' }}>
      <Seo route="/" />

      <HeroSection
        onStartClick={() => navigate(applyPath)}
        onSeeHowClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })}
      />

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

      <HowItWorksSection />

      <FinalCTASection onCtaClick={() => navigate(applyPath)} />

      <PublicFooter />
    </div>
  );
}
