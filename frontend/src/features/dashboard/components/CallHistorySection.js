import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { reportsApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { USER_CONTENT_QUERY } from '../../../api/queryDefaults';
// ─── Call History (for stats tab) ────────────────────────────────────────────
export const GRADE_STYLES = {
    A: { bg: 'rgba(34,197,94,0.15)', text: '#4ade80', border: 'rgba(34,197,94,0.35)' },
    B: { bg: 'rgba(59,130,246,0.15)', text: '#60a5fa', border: 'rgba(59,130,246,0.35)' },
    C: { bg: 'rgba(234,179,8,0.15)', text: '#fbbf24', border: 'rgba(234,179,8,0.35)' },
    D: { bg: 'rgba(249,115,22,0.15)', text: '#fb923c', border: 'rgba(249,115,22,0.35)' },
    F: { bg: 'rgba(239,68,68,0.15)', text: '#f87171', border: 'rgba(239,68,68,0.35)' },
};
export function GradeBadge({ grade }) {
    const s = GRADE_STYLES[grade] ?? { bg: 'rgba(77,120,255,0.1)', text: '#85a8ff', border: 'rgba(77,120,255,0.3)' };
    return (_jsx("div", { className: "w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold flex-shrink-0", style: { background: s.bg, border: `1px solid ${s.border}`, color: s.text }, children: grade }));
}
export function PillarBar({ label, score }) {
    const pct = Math.round(score * 10);
    const color = score >= 7 ? '#4ade80' : score >= 5 ? '#fbbf24' : '#f87171';
    return (_jsxs("div", { className: "space-y-1", children: [_jsxs("div", { className: "flex justify-between text-xs", children: [_jsx("span", { style: { color: '#85a8ff' }, children: label }), _jsx("span", { className: "font-medium", style: { color: '#f0f4ff' }, children: score.toFixed(1) })] }), _jsx("div", { className: "h-1.5 rounded-full overflow-hidden", style: { background: 'rgba(77,120,255,0.15)' }, children: _jsx("div", { className: "h-full rounded-full", style: { width: `${pct}%`, background: color } }) })] }));
}
const PILLAR_KEYS = [
    'hook', 'permissionToTalk', 'qualification', 'valueTeaser', 'nextStepBooking',
    'questionQuality', 'activeListening', 'painUncovering', 'stakeholderMapping', 'nextSteps',
    'personalization', 'storytelling', 'featureBenefit', 'handlingQuestions', 'callToAction',
    'trialClose', 'urgency', 'objectionHandling', 'valueReaffirmation', 'commitment',
    'anchoring', 'concessionManagement', 'valueVsPrice', 'walkAwayDiscipline', 'dealStructure',
    'listensFirst', 'acknowledgment', 'reframe', 'evidence', 'moveForward',
];
export function ReportDetail({ report }) {
    const { t } = useTranslation();
    const pillars = Object.entries(report.pillars).map(([key, data]) => ({
        label: PILLAR_KEYS.includes(key) ? t(`report.pillar.${key}`) : key,
        score: data.score,
        feedback: data.feedback,
    }));
    return (_jsxs("div", { className: "mt-4 pt-4 space-y-5", style: { borderTop: '1px solid rgba(77,120,255,0.12)' }, children: [_jsx("p", { className: "text-sm leading-relaxed", style: { color: '#b9cdff' }, children: report.summary }), _jsxs("div", { className: "space-y-3", children: [_jsx("p", { className: "text-xs font-semibold uppercase tracking-wide", style: { color: '#85a8ff' }, children: t('report.pillarScores') }), pillars.map((p) => (_jsxs("div", { children: [_jsx(PillarBar, { label: p.label, score: p.score }), _jsx("p", { className: "text-xs mt-1 leading-relaxed", style: { color: '#4d78ff' }, children: p.feedback })] }, p.label)))] }), _jsxs("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-3", children: [_jsxs("div", { className: "rounded-xl p-3 space-y-1", style: { background: 'rgba(34,197,94,0.07)', border: '1px solid rgba(34,197,94,0.2)' }, children: [_jsx("p", { className: "text-xs font-semibold text-green-400", children: t('report.bestMoment') }), _jsxs("p", { className: "text-xs italic", style: { color: '#b9cdff' }, children: ["\"", report.bestMoment.quote, "\""] }), _jsx("p", { className: "text-xs", style: { color: '#85a8ff' }, children: report.bestMoment.why })] }), _jsxs("div", { className: "rounded-xl p-3 space-y-1", style: { background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)' }, children: [_jsx("p", { className: "text-xs font-semibold text-red-400", children: t('report.worstMoment') }), _jsxs("p", { className: "text-xs italic", style: { color: '#b9cdff' }, children: ["\"", report.worstMoment.quote, "\""] }), _jsx("p", { className: "text-xs", style: { color: '#85a8ff' }, children: report.worstMoment.why })] })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("p", { className: "text-xs font-semibold uppercase tracking-wide", style: { color: '#85a8ff' }, children: t('report.topImprovements') }), report.topImprovements.map((item, i) => (_jsxs("div", { className: "flex gap-2 text-sm", style: { color: '#b9cdff' }, children: [_jsxs("span", { className: "font-bold flex-shrink-0", style: { color: '#4d78ff' }, children: [i + 1, "."] }), _jsx("span", { children: item })] }, i)))] }), _jsxs("div", { className: "rounded-xl p-3", style: { background: 'rgba(77,120,255,0.08)', border: '1px solid rgba(77,120,255,0.2)' }, children: [_jsx("p", { className: "text-xs font-semibold mb-1", style: { color: '#85a8ff' }, children: t('report.nextDrillLabel', { name: report.nextDrill.name }) }), _jsx("p", { className: "text-xs", style: { color: '#b9cdff' }, children: report.nextDrill.description })] })] }));
}
export function HistoryCard({ report: r }) {
    const [expanded, setExpanded] = useState(false);
    const navigate = useNavigate();
    const { t, i18n } = useTranslation();
    const locale = i18n.language?.startsWith('de') ? 'de-DE' : 'en-US';
    const date = new Date(r.createdAt).toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' });
    const time = new Date(r.createdAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    const turns = r.transcript?.length ?? 0;
    const callLabel = t(`callType.${r.callType}`, { defaultValue: r.callType });
    return (_jsxs("div", { className: "rounded-2xl p-4", style: { background: 'rgba(8,16,48,0.6)', border: '1px solid rgba(77,120,255,0.15)', backdropFilter: 'blur(16px)' }, children: [_jsxs("div", { className: "flex items-center gap-3", children: [_jsx(GradeBadge, { grade: r.grade ?? '?' }), _jsxs("div", { className: "flex-1 min-w-0", children: [_jsxs("div", { className: "flex items-center gap-2 flex-wrap", children: [_jsx("span", { className: "text-sm font-semibold", style: { color: '#f0f4ff' }, children: callLabel }), _jsx("span", { className: "text-xs px-2 py-0.5 rounded-full", style: { background: 'rgba(77,120,255,0.12)', color: '#85a8ff', border: '1px solid rgba(77,120,255,0.2)' }, children: r.language?.toUpperCase() ?? 'EN' })] }), _jsxs("div", { className: "flex items-center gap-3 mt-0.5 flex-wrap", children: [_jsxs("span", { className: "text-xs", style: { color: '#4d78ff' }, children: [date, " \u00B7 ", time] }), _jsx("span", { className: "text-xs", style: { color: '#4d78ff' }, children: t('dashboard.history.turns', { count: turns }) }), _jsxs("span", { className: "text-xs", style: { color: '#85a8ff' }, children: [t('dashboard.history.warmth'), " ", _jsxs("span", { className: "font-semibold", style: { color: r.warmthFinal >= 7 ? '#4ade80' : r.warmthFinal >= 4 ? '#fbbf24' : '#f87171' }, children: [Number(r.warmthFinal).toFixed(1), "/10"] })] })] })] }), _jsxs("div", { className: "flex items-center gap-2 flex-shrink-0", children: [_jsx("button", { onClick: () => navigate('/train'), className: "text-xs font-medium px-3 py-1.5 rounded-lg transition-colors", style: { border: '1px solid rgba(77,120,255,0.2)', background: 'rgba(77,120,255,0.06)', color: '#85a8ff' }, children: t('dashboard.history.practice') }), _jsx("button", { onClick: () => setExpanded((v) => !v), className: "text-xs font-medium px-3 py-1.5 rounded-lg transition-colors", style: { background: expanded ? 'rgba(0,51,230,0.2)' : 'rgba(0,51,230,0.12)', border: '1px solid rgba(0,120,255,0.3)', color: '#f0f4ff' }, children: expanded ? t('dashboard.history.hide') : t('dashboard.history.viewReport') })] })] }), expanded && r.report && _jsx(ReportDetail, { report: r.report })] }));
}
export function CallHistorySection({ limit = 10 }) {
    const [page, setPage] = useState(1);
    const LIMIT = limit;
    const { t } = useTranslation();
    const { data, isLoading, error } = useQuery({
        queryKey: qk.callReports(page),
        queryFn: () => reportsApi.getAll({ page, limit: LIMIT }),
        ...USER_CONTENT_QUERY,
    });
    const reports = data?.data ?? [];
    const totalPages = data ? Math.ceil(data.total / LIMIT) : 1;
    if (isLoading) {
        return (_jsx("div", { className: "flex items-center justify-center py-12", children: _jsx("div", { className: "w-7 h-7 border-2 border-[#4d78ff] border-t-transparent rounded-full animate-spin" }) }));
    }
    if (error) {
        return (_jsx("div", { className: "rounded-xl px-4 py-3 text-sm text-red-300", style: { background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.25)' }, children: t('dashboard.history.loadFailed') }));
    }
    if (reports.length === 0) {
        return (_jsxs("div", { className: "rounded-2xl py-14 flex flex-col items-center gap-3", style: { background: 'rgba(8,16,48,0.6)', border: '1px solid rgba(77,120,255,0.15)' }, children: [_jsx("div", { className: "w-12 h-12 rounded-full flex items-center justify-center", style: { background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)' }, children: _jsx("svg", { className: "w-6 h-6", style: { color: '#4d78ff' }, fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 1.5, d: "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" }) }) }), _jsx("p", { className: "text-sm", style: { color: '#85a8ff' }, children: t('dashboard.history.noCalls') }), _jsx("button", { onClick: () => window.location.href = '/train', className: "text-xs transition-colors", style: { color: '#4d78ff' }, children: t('dashboard.history.startCall') })] }));
    }
    return (_jsxs("div", { className: "space-y-3", children: [reports.map((r) => _jsx(HistoryCard, { report: r }, r.id)), totalPages > 1 && (_jsxs("div", { className: "flex items-center justify-center gap-3 mt-4", children: [_jsx("button", { onClick: () => setPage((p) => Math.max(1, p - 1)), disabled: page === 1, className: "px-4 py-2 text-sm font-medium rounded-lg disabled:opacity-40 transition-colors", style: { background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)', color: '#85a8ff' }, children: t('common.prev') }), _jsxs("span", { className: "text-xs", style: { color: '#4d78ff' }, children: [page, " / ", totalPages] }), _jsx("button", { onClick: () => setPage((p) => Math.min(totalPages, p + 1)), disabled: page === totalPages, className: "px-4 py-2 text-sm font-medium rounded-lg disabled:opacity-40 transition-colors", style: { background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)', color: '#85a8ff' }, children: t('common.next') })] }))] }));
}
