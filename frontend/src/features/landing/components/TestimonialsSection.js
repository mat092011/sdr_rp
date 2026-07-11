import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Reveal } from './Reveal';
const DARKER_BG = '#020710';
export function TestimonialsSection() {
    return (_jsx("section", { style: { padding: '5rem 2rem 7rem', background: DARKER_BG }, children: _jsxs("div", { style: { maxWidth: 1000, margin: '0 auto' }, children: [_jsx(Reveal, { children: _jsx("div", { style: { textAlign: 'center', marginBottom: '3.5rem' }, children: _jsx("h2", { style: { fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(1.75rem, 4vw, 2.75rem)', color: '#f0f4ff', letterSpacing: '-0.025em' }, children: "What sales teams say" }) }) }), _jsx("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem' }, children: [
                        {
                            quote: "We went from 200 personalized emails a week to over 2,000 — without adding headcount. Neurobound completely changed what our SDR team thought was possible.",
                            name: 'Sarah Chen',
                            role: 'VP of Sales, Meridian AI',
                            delay: 0,
                        },
                        {
                            quote: "The call simulator is insane. My new reps are handling objections on day 5 that used to take months to learn. The coaching feedback after each call is surgical.",
                            name: 'Marcus Webb',
                            role: 'Head of Growth, Stackline',
                            delay: 100,
                        },
                        {
                            quote: "Research used to mean 30 minutes per account. Now it's 8 seconds and I actually know what to say. Our reply rates tripled in the first month.",
                            name: 'Priya Nair',
                            role: 'Senior SDR, Vaultex',
                            delay: 200,
                        },
                    ].map(({ quote, name, role, delay }) => (_jsx(Reveal, { delay: delay, children: _jsxs("div", { style: {
                                padding: '2rem',
                                borderRadius: 20,
                                background: 'rgba(8,16,48,0.5)',
                                border: '1px solid rgba(77,120,255,0.12)',
                                backdropFilter: 'blur(12px)',
                                height: '100%',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '1.5rem',
                            }, children: [_jsx("div", { style: { color: '#0033e6', fontSize: '2rem', lineHeight: 1, fontFamily: 'Georgia, serif' }, children: "\"" }), _jsx("p", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.95rem', color: '#b9cdff', lineHeight: 1.75, margin: 0, flex: 1 }, children: quote }), _jsxs("div", { children: [_jsx("div", { style: { fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '0.9rem', color: '#f0f4ff' }, children: name }), _jsx("div", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: '#4d78ff' }, children: role })] })] }) }, name))) })] }) }));
}
