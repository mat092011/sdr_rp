import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { usageApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { USER_CONTENT_QUERY } from '../../api/queryDefaults';
import { CircleGoalMeter } from './components/CircleGoalMeter';
import { GoalModal, useGoals } from './components/GoalModal';
import { CallHistorySection } from './components/CallHistorySection';
// ─── Constants ───────────────────────────────────────────────────────────────
const CARD_BG = {
    background: 'rgba(8,16,48,0.6)',
    border: '1px solid rgba(77,120,255,0.15)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
};
const CALL_TYPE_IDS = ['cold_call', 'discovery', 'demo', 'closing', 'negotiation', 'objection_handling'];
const DIFFICULTIES = [
    { id: 1, labelKey: 'difficulty.warm.label', color: 'rgba(34,197,94,0.1)', active: 'rgba(34,197,94,0.22)', border: '1px solid rgba(34,197,94,0.2)', activeBorder: '1px solid rgba(34,197,94,0.55)', text: '#4ade80' },
    { id: 2, labelKey: 'difficulty.realistic.label', color: 'rgba(234,179,8,0.1)', active: 'rgba(234,179,8,0.22)', border: '1px solid rgba(234,179,8,0.2)', activeBorder: '1px solid rgba(234,179,8,0.55)', text: '#fbbf24' },
    { id: 3, labelKey: 'difficulty.brutal.label', color: 'rgba(239,68,68,0.1)', active: 'rgba(239,68,68,0.22)', border: '1px solid rgba(239,68,68,0.2)', activeBorder: '1px solid rgba(239,68,68,0.55)', text: '#f87171' },
];
function sumField(rows, field) {
    return rows.reduce((acc, row) => acc + (Number(row[field]) || 0), 0);
}
function lastN(rows, n) {
    return rows.slice(-n);
}
// ─── Dashboard Page ──────────────────────────────────────────────────────────
export function DashboardPage() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const { t } = useTranslation();
    const [callType, setCallType] = useState('cold_call');
    const [difficulty, setDifficulty] = useState(2);
    const [goalModalOpen, setGoalModalOpen] = useState(false);
    const { goals, save: saveGoals } = useGoals(user?.id ?? '');
    const { data: summary } = useQuery({
        queryKey: qk.usageSummary,
        queryFn: () => usageApi.getSummary(),
        enabled: !!user,
        ...USER_CONTENT_QUERY,
    });
    const today = summary?.today;
    const last30 = summary?.last30Days ?? [];
    const dailyProgress = today?.callsCompleted ?? 0;
    const weeklyProgress = sumField(lastN(last30, 7), 'callsCompleted');
    const monthlyProgress = sumField(last30, 'callsCompleted');
    const firstName = user?.user_metadata?.full_name?.split(' ')[0] ?? t('dashboard.there');
    const handleStartCall = () => {
        navigate('/train', { state: { callType, difficulty } });
    };
    return (_jsxs("div", { style: { minHeight: '100vh' }, children: [_jsxs("main", { className: "max-w-4xl mx-auto px-4 py-8 space-y-6", children: [_jsxs("div", { children: [_jsx("h1", { className: "text-2xl font-bold", style: { color: '#f0f4ff' }, children: t('dashboard.greeting', { name: firstName }) }), _jsx("p", { className: "text-sm mt-0.5", style: { color: '#85a8ff' }, children: t('dashboard.subtitle') })] }), _jsxs("section", { className: "rounded-2xl p-6 space-y-5", style: CARD_BG, children: [_jsxs("div", { className: "flex items-center justify-between", children: [_jsx("h2", { className: "text-base font-semibold", style: { color: '#f0f4ff' }, children: t('dashboard.callSimulator') }), _jsx("span", { className: "text-xs px-2.5 py-1 rounded-full font-medium", style: { background: 'rgba(0,51,230,0.18)', border: '1px solid rgba(0,120,255,0.3)', color: '#85a8ff' }, children: t('dashboard.aiPowered') })] }), _jsxs("div", { children: [_jsx("p", { className: "text-xs font-medium mb-2", style: { color: '#85a8ff' }, children: t('dashboard.callType') }), _jsx("div", { className: "grid grid-cols-3 sm:grid-cols-6 gap-2", children: CALL_TYPE_IDS.map((id) => (_jsx("button", { type: "button", onClick: () => setCallType(id), className: "py-2 px-2 rounded-lg text-xs font-medium transition-all text-center", style: {
                                                background: callType === id ? 'rgba(0,51,230,0.22)' : 'rgba(3,11,26,0.5)',
                                                border: callType === id ? '1px solid rgba(0,120,255,0.5)' : '1px solid rgba(77,120,255,0.15)',
                                                color: callType === id ? '#f0f4ff' : '#85a8ff',
                                            }, children: t(`callType.${id}`) }, id))) })] }), _jsxs("div", { children: [_jsx("p", { className: "text-xs font-medium mb-2", style: { color: '#85a8ff' }, children: t('dashboard.prospectDifficulty') }), _jsx("div", { className: "grid grid-cols-3 gap-2", children: DIFFICULTIES.map((d) => (_jsx("button", { type: "button", onClick: () => setDifficulty(d.id), className: "py-2.5 px-3 rounded-lg text-sm font-semibold transition-all", style: {
                                                background: difficulty === d.id ? d.active : d.color,
                                                border: difficulty === d.id ? d.activeBorder : d.border,
                                                color: difficulty === d.id ? '#f0f4ff' : d.text,
                                            }, children: t(d.labelKey) }, d.id))) })] }), _jsx("button", { onClick: handleStartCall, className: "w-full py-3.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90 active:scale-[0.99]", style: {
                                    background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
                                    boxShadow: '0 4px 24px rgba(0,51,230,0.4)',
                                }, children: t('dashboard.startTraining') })] }), _jsxs("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-6", children: [_jsxs("section", { className: "rounded-2xl p-5 space-y-4", style: CARD_BG, children: [_jsxs("div", { className: "flex items-center justify-between", children: [_jsx("h2", { className: "text-sm font-semibold", style: { color: '#f0f4ff' }, children: t('dashboard.goals') }), _jsx("button", { onClick: () => setGoalModalOpen(true), className: "text-xs px-2.5 py-1 rounded-lg transition-colors", style: { background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)', color: '#85a8ff' }, children: t('common.edit') })] }), _jsxs("div", { className: "flex items-center justify-around", children: [_jsx(CircleGoalMeter, { label: t('dashboard.daily'), current: dailyProgress, target: goals.daily }), _jsx(CircleGoalMeter, { label: t('dashboard.weekly'), current: weeklyProgress, target: goals.weekly }), _jsx(CircleGoalMeter, { label: t('dashboard.monthly'), current: monthlyProgress, target: goals.monthly })] })] }), _jsxs("section", { className: "rounded-2xl p-5 space-y-3", style: CARD_BG, children: [_jsx("h2", { className: "text-sm font-semibold", style: { color: '#f0f4ff' }, children: t('dashboard.otherTools') }), _jsx("div", { className: "space-y-2", children: [
                                            { to: '/generate', label: t('dashboard.generateEmail'), desc: t('dashboard.generateEmailDesc') },
                                            { to: '/campaigns', label: t('dashboard.campaigns'), desc: t('dashboard.campaignsDesc') },
                                            { to: '/research', label: t('dashboard.research'), desc: t('dashboard.researchDesc') },
                                        ].map((item) => (_jsxs("button", { onClick: () => navigate(item.to), className: "w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all hover:opacity-80", style: { background: 'rgba(3,11,26,0.5)', border: '1px solid rgba(77,120,255,0.12)' }, children: [_jsxs("div", { className: "text-left", children: [_jsx("p", { className: "text-sm font-medium", style: { color: '#f0f4ff' }, children: item.label }), _jsx("p", { className: "text-xs", style: { color: '#85a8ff' }, children: item.desc })] }), _jsx("span", { style: { color: '#4d78ff' }, children: "\u203A" })] }, item.to))) })] })] }), _jsxs("section", { className: "space-y-3", children: [_jsx("h2", { className: "text-sm font-semibold", style: { color: '#f0f4ff' }, children: t('dashboard.recentCalls') }), _jsx(CallHistorySection, { limit: 5 })] })] }), goalModalOpen && (_jsx(GoalModal, { goals: goals, onSave: saveGoals, onClose: () => setGoalModalOpen(false) }))] }));
}
