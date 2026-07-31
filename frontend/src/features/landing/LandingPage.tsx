import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './landing.css';
import { Seo } from '../../seo/Seo';
import { PublicFooter } from './components/PublicFooter';
import { HeroSection } from './components/HeroSection';
import { TrustedBySection } from './components/TrustedBySection';
import { StatsSection } from './components/StatsSection';
import { FeaturesSection } from './components/FeaturesSection';
import { HowItWorksSection } from './components/HowItWorksSection';
import { TestimonialsSection } from './components/TestimonialsSection';
import { FinalCTASection } from './components/FinalCTASection';

const DARK_BG = 'rgb(var(--surface-page))';

export function LandingPage() {
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div style={{ background: DARK_BG, minHeight: '100vh', overflowX: 'hidden' }}>
      <Seo route="/" />

      <HeroSection
        onStartClick={() => navigate('/login')}
        onSeeHowClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })}
      />

      <TrustedBySection />

      <StatsSection />

      <FeaturesSection />

      <HowItWorksSection />

      <TestimonialsSection />

      <FinalCTASection onCtaClick={() => navigate('/login')} />

      <PublicFooter />
    </div>
  );
}
