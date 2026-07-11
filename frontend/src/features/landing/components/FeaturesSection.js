import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Reveal } from './Reveal';
import { FeatureCard } from './FeatureCard';
const DARKER_BG = '#020710';
export function FeaturesSection() {
    return (_jsx("section", { id: "features", style: { padding: '5rem 2rem 7rem', background: DARKER_BG }, children: _jsxs("div", { style: { maxWidth: 1100, margin: '0 auto' }, children: [_jsx(Reveal, { children: _jsxs("div", { style: { textAlign: 'center', marginBottom: '3.5rem' }, children: [_jsxs("div", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', color: '#0033e6', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }, children: [_jsx("span", { style: { display: 'block', height: 1, width: 32, background: 'linear-gradient(to right, transparent, #0033e6)' } }), "Platform", _jsx("span", { style: { display: 'block', height: 1, width: 32, background: 'linear-gradient(to left, transparent, #0033e6)' } })] }), _jsxs("h2", { style: { fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(2rem, 4vw, 3rem)', color: '#f0f4ff', letterSpacing: '-0.025em', lineHeight: 1.1 }, children: ["Three tools.", _jsx("br", {}), "One neural stack."] })] }) }), _jsxs("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }, children: [_jsx(FeatureCard, { delay: 0, icon: _jsxs("svg", { width: "22", height: "22", viewBox: "0 0 24 24", fill: "none", stroke: "white", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("path", { d: "M12 20h9" }), _jsx("path", { d: "M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" })] }), title: "Generate", description: "Craft hyper-personalized cold emails in seconds. Our neural models analyze your prospect's role, company signals, and pain points to produce copy that converts.", capabilities: [
                                'Multi-framework email templates',
                                'Tone & length calibration',
                                'Signal-aware personalization',
                                'One-click regeneration',
                            ] }), _jsx(FeatureCard, { delay: 100, icon: _jsxs("svg", { width: "22", height: "22", viewBox: "0 0 24 24", fill: "none", stroke: "white", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("circle", { cx: "11", cy: "11", r: "8" }), _jsx("line", { x1: "21", y1: "21", x2: "16.65", y2: "16.65" }), _jsx("line", { x1: "11", y1: "8", x2: "11", y2: "14" }), _jsx("line", { x1: "8", y1: "11", x2: "14", y2: "11" })] }), title: "Research", description: "Deep prospect intelligence in under 10 seconds. Surface hiring signals, funding events, tech stack shifts, and competitive triggers \u2014 all ranked by relevance.", capabilities: [
                                'Real-time company signal scraping',
                                'Hiring & funding triggers',
                                'Tech stack intelligence',
                                'Signal strength scoring',
                            ] }), _jsx(FeatureCard, { delay: 200, icon: _jsx("svg", { width: "22", height: "22", viewBox: "0 0 24 24", fill: "none", stroke: "white", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: _jsx("path", { d: "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.62 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" }) }), title: "Train", description: "Simulate real sales calls with an AI persona calibrated to your ideal customer profile. Get instant objection handling feedback and coaching after every session.", capabilities: [
                                'AI-powered call simulation',
                                'Objection handling practice',
                                'Real-time call coaching',
                                'Post-call performance report',
                            ] })] })] }) }));
}
