import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { NeuralCanvas } from './NeuralCanvas';
const DARK_BG = '#030b1a';
export function HeroSection({ onStartClick, onSeeHowClick }) {
    return (_jsxs("section", { style: { position: 'relative', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, children: [_jsx(NeuralCanvas, {}), _jsx("div", { style: { position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 80% 60% at 50% 40%, rgba(0,51,230,0.08) 0%, transparent 60%)' } }), _jsx("div", { style: { position: 'absolute', bottom: 0, left: 0, right: 0, height: '30%', background: `linear-gradient(to bottom, transparent, ${DARK_BG})` } }), _jsx("div", { style: { position: 'absolute', top: 0, left: 0, right: 0, height: '20%', background: `linear-gradient(to bottom, ${DARK_BG}, transparent)` } }), _jsxs("div", { style: { position: 'relative', zIndex: 2, textAlign: 'center', padding: '0 1.5rem', maxWidth: 960 }, children: [_jsxs("div", { style: {
                            display: 'inline-flex', alignItems: 'center', gap: 8,
                            padding: '0.35rem 1rem', borderRadius: 999,
                            background: 'rgba(0,51,230,0.12)', border: '1px solid rgba(0,51,230,0.3)',
                            marginBottom: '2rem',
                            animation: 'fadeInDown 0.6s ease both',
                        }, children: [_jsx("span", { style: { width: 6, height: 6, borderRadius: '50%', background: '#00d4ff', display: 'inline-block', boxShadow: '0 0 8px #00d4ff', animation: 'pulse 2s infinite' } }), _jsx("span", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: '#85a8ff', letterSpacing: '0.08em', textTransform: 'uppercase' }, children: "AI-Native Sales Intelligence" })] }), _jsxs("h1", { style: {
                            fontFamily: 'Outfit, sans-serif',
                            fontWeight: 700,
                            fontSize: 'clamp(2rem, 5.5vw, 5.5rem)',
                            lineHeight: 1.0,
                            letterSpacing: '-0.01em',
                            color: '#f0f4ff',
                            marginBottom: '1.5rem',
                            animation: 'fadeInUp 0.7s ease 0.1s both',
                        }, children: ["Close Deals at the", _jsx("br", {}), _jsx("span", { style: {
                                    background: 'linear-gradient(135deg, #4d78ff 0%, #00d4ff 60%, #4d78ff 100%)',
                                    backgroundSize: '200% 100%',
                                    WebkitBackgroundClip: 'text',
                                    WebkitTextFillColor: 'transparent',
                                    animation: 'shimmer 4s linear infinite',
                                }, children: "Speed of Thought" })] }), _jsx("p", { style: {
                            fontFamily: 'Outfit, sans-serif',
                            fontSize: 'clamp(1rem, 2.5vw, 1.2rem)',
                            color: '#85a8ff',
                            maxWidth: 580,
                            margin: '0 auto 2.5rem',
                            lineHeight: 1.7,
                            animation: 'fadeInUp 0.7s ease 0.2s both',
                        }, children: "Neurobound binds neural intelligence to your outbound workflow \u2014 generating hyper-personalized emails, researching prospects in seconds, and training your reps with AI-simulated calls." }), _jsxs("div", { style: { display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap', animation: 'fadeInUp 0.7s ease 0.3s both' }, children: [_jsx("button", { onClick: onStartClick, style: {
                                    fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1rem',
                                    padding: '0.85rem 2.25rem', borderRadius: 12,
                                    background: 'linear-gradient(135deg, #0033e6 0%, #0066ff 100%)',
                                    color: 'white', border: 'none', cursor: 'pointer',
                                    boxShadow: '0 0 40px rgba(0,51,230,0.4), 0 4px 20px rgba(0,0,0,0.3)',
                                    transition: 'all 0.25s ease',
                                }, onMouseEnter: e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 0 60px rgba(0,51,230,0.6), 0 8px 30px rgba(0,0,0,0.4)'; }, onMouseLeave: e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 0 40px rgba(0,51,230,0.4), 0 4px 20px rgba(0,0,0,0.3)'; }, children: "Start for Free" }), _jsx("button", { onClick: onSeeHowClick, style: {
                                    fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1rem',
                                    padding: '0.85rem 2.25rem', borderRadius: 12,
                                    background: 'rgba(77,120,255,0.08)',
                                    color: '#85a8ff', border: '1px solid rgba(77,120,255,0.25)', cursor: 'pointer',
                                    transition: 'all 0.25s ease',
                                }, onMouseEnter: e => { e.currentTarget.style.background = 'rgba(77,120,255,0.15)'; e.currentTarget.style.color = '#f0f4ff'; e.currentTarget.style.borderColor = 'rgba(77,120,255,0.5)'; }, onMouseLeave: e => { e.currentTarget.style.background = 'rgba(77,120,255,0.08)'; e.currentTarget.style.color = '#85a8ff'; e.currentTarget.style.borderColor = 'rgba(77,120,255,0.25)'; }, children: "See How It Works" })] })] }), _jsxs("div", { style: {
                    position: 'absolute', bottom: '2rem', left: '50%', transform: 'translateX(-50%)',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                    animation: 'fadeIn 1s ease 1s both',
                }, children: [_jsx("span", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.7rem', color: 'rgba(133,168,255,0.5)', letterSpacing: '0.12em', textTransform: 'uppercase' }, children: "scroll" }), _jsx("div", { style: { width: 1, height: 40, background: 'linear-gradient(to bottom, rgba(77,120,255,0.4), transparent)', animation: 'pulse 2s infinite' } })] })] }));
}
