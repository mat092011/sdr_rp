import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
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
const DARK_BG = '#030b1a';
export function LandingPage() {
    const navigate = useNavigate();
    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);
    return (_jsxs("div", { style: { background: DARK_BG, minHeight: '100vh', overflowX: 'hidden' }, children: [_jsx(HeroSection, { onStartClick: () => navigate('/login'), onSeeHowClick: () => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }) }), _jsx(TrustedBySection, {}), _jsx(StatsSection, {}), _jsx(FeaturesSection, {}), _jsx(HowItWorksSection, {}), _jsx(TestimonialsSection, {}), _jsx(FinalCTASection, { onCtaClick: () => navigate('/login') }), _jsx(PublicFooter, {}), _jsx("style", { children: `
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
      ` })] }));
}
