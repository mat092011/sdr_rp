import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
export const DEFAULT_GOALS = { daily: 5, weekly: 25, monthly: 100 };
export const goalsKey = (userId) => `nb_goals_${userId}`;
export function useGoals(userId) {
    const [goals, setGoals] = useState(() => {
        try {
            const raw = localStorage.getItem(goalsKey(userId));
            const parsed = raw ? JSON.parse(raw) : null;
            return parsed && parsed.daily && parsed.weekly && parsed.monthly ? parsed : DEFAULT_GOALS;
        }
        catch {
            return DEFAULT_GOALS;
        }
    });
    const save = (g) => {
        localStorage.setItem(goalsKey(userId), JSON.stringify(g));
        setGoals(g);
    };
    return { goals, save };
}
// ─── Goal Modal ──────────────────────────────────────────────────────────────
export function GoalModal({ goals, onSave, onClose, }) {
    const { t } = useTranslation();
    const [daily, setDaily] = useState(String(goals.daily));
    const [weekly, setWeekly] = useState(String(goals.weekly));
    const [monthly, setMonthly] = useState(String(goals.monthly));
    const handleSave = () => {
        const d = Math.max(1, parseInt(daily) || 1);
        const w = Math.max(1, parseInt(weekly) || 1);
        const m = Math.max(1, parseInt(monthly) || 1);
        onSave({ daily: d, weekly: w, monthly: m });
        onClose();
    };
    return (_jsx("div", { className: "fixed inset-0 z-50 flex items-center justify-center p-4", style: { background: 'rgba(3,11,26,0.8)', backdropFilter: 'blur(8px)' }, onClick: onClose, children: _jsxs("div", { className: "w-full max-w-sm rounded-2xl p-6 space-y-5", style: {
                background: 'rgba(8,16,48,0.95)',
                border: '1px solid rgba(77,120,255,0.25)',
                backdropFilter: 'blur(20px)',
            }, onClick: (e) => e.stopPropagation(), children: [_jsx("h3", { className: "text-base font-semibold", style: { color: '#f0f4ff' }, children: t('dashboard.goalModal.title') }), _jsx("p", { className: "text-xs", style: { color: '#85a8ff' }, children: t('dashboard.goalModal.subtitle') }), [
                    { label: t('dashboard.goalModal.dailyGoal'), value: daily, set: setDaily },
                    { label: t('dashboard.goalModal.weeklyGoal'), value: weekly, set: setWeekly },
                    { label: t('dashboard.goalModal.monthlyGoal'), value: monthly, set: setMonthly },
                ].map(({ label, value, set }) => (_jsxs("div", { className: "space-y-1", children: [_jsx("label", { className: "text-xs font-medium", style: { color: '#85a8ff' }, children: label }), _jsx("input", { type: "number", min: "1", value: value, onChange: (e) => set(e.target.value), className: "w-full rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#4d78ff]", style: {
                                background: 'rgba(77,120,255,0.08)',
                                border: '1px solid rgba(77,120,255,0.2)',
                                color: '#f0f4ff',
                            } })] }, label))), _jsxs("div", { className: "flex gap-2 pt-1", children: [_jsx("button", { onClick: onClose, className: "flex-1 py-2 rounded-xl text-sm font-medium transition-colors", style: {
                                background: 'rgba(77,120,255,0.08)',
                                border: '1px solid rgba(77,120,255,0.15)',
                                color: '#85a8ff',
                            }, children: t('common.cancel') }), _jsx("button", { onClick: handleSave, className: "flex-1 py-2 rounded-xl text-sm font-medium transition-colors", style: {
                                background: 'rgba(0,51,230,0.25)',
                                border: '1px solid rgba(0,120,255,0.4)',
                                color: '#f0f4ff',
                            }, children: t('common.save') })] })] }) }));
}
