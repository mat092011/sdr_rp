import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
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

      {/* ── Global Styles ── */}
      <style>{`
        @keyframes fadeInDown {
          from { opacity: 0; transform: translateY(-16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes shimmer {
          0%   { background-position: 0% 50%; }
          100% { background-position: 200% 50%; }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.4; }
        }
        * { box-sizing: border-box; }
        html { scroll-behavior: smooth; }
      `}</style>
    </div>
  );
}
