import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
export const CARD_STYLE = {
    background: 'rgba(8, 16, 48, 0.6)',
    border: '1px solid rgba(77, 120, 255, 0.15)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
};
export const INPUT_STYLE = {
    background: 'rgba(3, 11, 26, 0.7)',
    border: '1px solid rgba(77, 120, 255, 0.3)',
    color: '#f0f4ff',
};
export const CALL_TYPE_IDS = ['cold_call', 'discovery', 'demo', 'closing', 'negotiation', 'objection_handling'];
// Map call type ids to their pillars (pillar key set stays code-driven; translated in UI)
export const CALL_TYPE_PILLARS = {
    cold_call: ['hook', 'permission', 'qualification', 'valueTeaser', 'nextStep'],
    discovery: ['questionQuality', 'activeListening', 'painUncovering', 'stakeholderMapping', 'nextSteps'],
    demo: ['personalization', 'storytelling', 'featureBenefit', 'handlingQuestions', 'callToAction'],
    closing: ['trialClose', 'urgency', 'objectionHandling', 'valueReaffirmation', 'commitment'],
    negotiation: ['anchoring', 'concessions', 'valueVsPrice', 'walkAway', 'dealStructure'],
    objection_handling: ['listensFirst', 'acknowledgment', 'reframe', 'evidence', 'moveForward'],
};
export const DIFFICULTY_IDS = [
    { id: 1, key: 'warm', color: 'rgba(34,197,94,0.12)', activeColor: 'rgba(34,197,94,0.25)' },
    { id: 2, key: 'realistic', color: 'rgba(234,179,8,0.12)', activeColor: 'rgba(234,179,8,0.25)' },
    { id: 3, key: 'brutal', color: 'rgba(239,68,68,0.12)', activeColor: 'rgba(239,68,68,0.25)' },
];
export const DIFFICULTY_BORDER = {
    1: { active: '2px solid rgba(34,197,94,0.6)', inactive: '2px solid rgba(34,197,94,0.2)', text: '#4ade80' },
    2: { active: '2px solid rgba(234,179,8,0.6)', inactive: '2px solid rgba(234,179,8,0.2)', text: '#fbbf24' },
    3: { active: '2px solid rgba(239,68,68,0.6)', inactive: '2px solid rgba(239,68,68,0.2)', text: '#f87171' },
};
const LANGUAGE_OPTIONS = ['en', 'fr', 'es', 'de', 'pt'];
export function SetupScreen({ onStart, initialPersona, initialCallType, initialDifficulty, campaignName, campaignContext }) {
    const { t } = useTranslation();
    const [callType, setCallType] = useState(initialCallType ?? 'cold_call');
    const [difficulty, setDifficulty] = useState(initialDifficulty ?? 2);
    const [language, setLanguage] = useState('en');
    const [personaName, setPersonaName] = useState(initialPersona?.name ?? '');
    const [personaTitle, setPersonaTitle] = useState(initialPersona?.title ?? '');
    const [personaCompany, setPersonaCompany] = useState(initialPersona?.company ?? '');
    const handleStart = () => {
        onStart({
            callType,
            persona: {
                name: personaName || 'Alex Morgan',
                title: personaTitle || 'VP of Sales',
                company: personaCompany || 'Prospect Corp',
            },
            language,
            difficulty,
            campaignContext,
        });
    };
    const currentDifficulty = DIFFICULTY_IDS.find((d) => d.id === difficulty);
    const currentBorders = DIFFICULTY_BORDER[difficulty];
    return (_jsxs("div", { className: "max-w-2xl mx-auto px-4 py-8", children: [_jsxs("div", { className: "mb-6", children: [_jsx("h1", { className: "text-2xl font-bold text-[#f0f4ff]", children: t('train.title') }), _jsx("p", { className: "text-sm text-[#85a8ff] mt-1", children: t('train.subtitle') }), campaignName && (_jsxs("div", { style: { background: 'rgba(0,180,100,0.08)', border: '1px solid rgba(0,180,100,0.2)' }, className: "mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-[#00c875]", children: [_jsx("svg", { className: "w-3.5 h-3.5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" }) }), t('train.practising', { name: campaignName })] }))] }), _jsxs("div", { className: "rounded-2xl p-6 space-y-6", style: CARD_STYLE, children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-semibold text-[#f0f4ff] mb-2", children: t('train.callType') }), _jsx("div", { className: "grid grid-cols-2 sm:grid-cols-3 gap-2", children: CALL_TYPE_IDS.map((ctId) => (_jsx("button", { type: "button", onClick: () => setCallType(ctId), className: "py-2 px-3 rounded-lg text-sm font-medium transition-all", style: {
                                        background: callType === ctId ? 'rgba(0, 51, 230, 0.2)' : 'rgba(3, 11, 26, 0.5)',
                                        border: callType === ctId
                                            ? '2px solid rgba(0, 120, 255, 0.5)'
                                            : '2px solid rgba(77, 120, 255, 0.15)',
                                        color: callType === ctId ? '#f0f4ff' : '#85a8ff',
                                    }, children: t(`callType.${ctId}`) }, ctId))) }), _jsxs("div", { className: "mt-3 rounded-xl px-4 py-3 space-y-2", style: { background: 'rgba(0, 51, 230, 0.08)', border: '1px solid rgba(77, 120, 255, 0.15)' }, children: [_jsx("p", { className: "text-xs text-[#85a8ff]", children: t(`callTypeInfo.${callType}.description`) }), _jsx("div", { className: "flex flex-wrap gap-1.5", children: CALL_TYPE_PILLARS[callType].map((pillar) => (_jsx("span", { className: "text-xs px-2 py-0.5 rounded-md font-medium", style: { background: 'rgba(77, 120, 255, 0.15)', color: '#a5b8ff' }, children: t(`callTypeInfo.${callType}.pillars.${pillar}`) }, pillar))) })] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-semibold text-[#f0f4ff] mb-2", children: t('train.difficulty') }), _jsx("div", { className: "grid grid-cols-3 gap-2", children: DIFFICULTY_IDS.map((d) => {
                                    const borders = DIFFICULTY_BORDER[d.id];
                                    const isActive = difficulty === d.id;
                                    return (_jsxs("button", { type: "button", onClick: () => setDifficulty(d.id), className: "text-left px-3 py-2.5 rounded-lg transition-all", style: {
                                            background: isActive ? d.activeColor : d.color,
                                            border: isActive ? borders.active : borders.inactive,
                                        }, children: [_jsx("p", { className: "text-sm font-semibold", style: { color: isActive ? '#f0f4ff' : borders.text }, children: t(`difficulty.${d.key}.label`) }), _jsx("p", { className: "text-xs mt-0.5", style: { color: isActive ? 'rgba(240,244,255,0.7)' : 'rgba(133,168,255,0.7)' }, children: t(`difficulty.${d.key}.desc`) })] }, d.id));
                                }) }), _jsx("div", { className: "mt-3 rounded-xl px-4 py-3", style: { background: currentDifficulty.color, border: `1px solid ${currentBorders.inactive}` }, children: _jsx("ul", { className: "space-y-1", children: [1, 2, 3].map((tipNum) => (_jsxs("li", { className: "flex items-start gap-2 text-xs", style: { color: 'rgba(240,244,255,0.65)' }, children: [_jsx("span", { style: { color: currentBorders.text }, className: "mt-0.5 flex-shrink-0", children: "\u203A" }), t(`difficulty.${currentDifficulty.key}.tip${tipNum}`)] }, tipNum))) }) })] }), _jsxs("div", { children: [_jsxs("label", { className: "block text-sm font-semibold text-[#f0f4ff] mb-2", children: [t('train.prospectDetails'), " ", _jsx("span", { className: "text-[#3a5299] font-normal", children: t('train.optional') })] }), _jsxs("div", { className: "grid grid-cols-1 sm:grid-cols-3 gap-3", children: [_jsx("input", { type: "text", placeholder: t('train.namePlaceholder'), value: personaName, onChange: (e) => setPersonaName(e.target.value), className: "px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]", style: INPUT_STYLE }), _jsx("input", { type: "text", placeholder: t('train.titlePlaceholder'), value: personaTitle, onChange: (e) => setPersonaTitle(e.target.value), className: "px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]", style: INPUT_STYLE }), _jsx("input", { type: "text", placeholder: t('train.companyPlaceholder'), value: personaCompany, onChange: (e) => setPersonaCompany(e.target.value), className: "px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]", style: INPUT_STYLE })] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-semibold text-[#f0f4ff] mb-2", children: t('common.language') }), _jsx("select", { value: language, onChange: (e) => setLanguage(e.target.value), className: "px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6]", style: INPUT_STYLE, children: LANGUAGE_OPTIONS.map((lang) => (_jsx("option", { value: lang, style: { background: '#030b1a' }, children: t(`train.language.${lang}`) }, lang))) })] }), _jsx("button", { onClick: handleStart, className: "w-full text-white font-semibold py-3 rounded-xl text-sm transition-all", style: {
                            background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
                            boxShadow: '0 4px 20px rgba(0, 51, 230, 0.35)',
                        }, children: t('train.startCall') })] })] }));
}
