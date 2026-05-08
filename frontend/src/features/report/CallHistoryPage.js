import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { reportsApi } from '../../api/gateway';
const CARD_STYLE = {
    background: 'var(--bg-panel)',
    border: '1px solid rgba(77, 120, 255, 0.15)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
};
const CALL_TYPE_LABELS = {
    cold_call: 'Cold Call',
    discovery: 'Discovery',
    demo: 'Product Demo',
    objection_handling: 'Objection Handling',
    closing: 'Closing',
    negotiation: 'Negotiation',
};
const GRADE_STYLES = {
    A: { bg: 'rgba(34, 197, 94, 0.15)', text: '#4ade80', border: 'rgba(34, 197, 94, 0.35)' },
    B: { bg: 'rgba(59, 130, 246, 0.15)', text: '#60a5fa', border: 'rgba(59, 130, 246, 0.35)' },
    C: { bg: 'rgba(234, 179, 8, 0.15)', text: '#fbbf24', border: 'rgba(234, 179, 8, 0.35)' },
    D: { bg: 'rgba(249, 115, 22, 0.15)', text: '#fb923c', border: 'rgba(249, 115, 22, 0.35)' },
    F: { bg: 'rgba(239, 68, 68, 0.15)', text: '#f87171', border: 'rgba(239, 68, 68, 0.35)' },
};
function GradeBadge({ grade }) {
    const s = GRADE_STYLES[grade] ?? { bg: 'rgba(77,120,255,0.1)', text: 'var(--text-secondary)', border: 'rgba(77,120,255,0.3)' };
    return (_jsx("div", { className: "w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold flex-shrink-0", style: { background: s.bg, border: `1px solid ${s.border}`, color: s.text }, children: grade }));
}
function WarmthDot({ score }) {
    const color = score >= 7 ? '#4ade80' : score >= 4 ? '#fbbf24' : '#f87171';
    return (_jsxs("span", { className: "text-xs font-semibold", style: { color }, children: [Number(score).toFixed(1), "/10"] }));
}
function PillarBar({ label, score }) {
    const pct = Math.round(score * 10);
    const color = score >= 7 ? '#4ade80' : score >= 5 ? '#fbbf24' : '#f87171';
    return (_jsxs("div", { className: "space-y-1", children: [_jsxs("div", { className: "flex justify-between text-xs", children: [_jsx("span", { className: "text-theme-secondary", children: label }), _jsx("span", { className: "text-theme-text font-medium", children: score.toFixed(1) })] }), _jsx("div", { className: "h-1.5 rounded-full overflow-hidden", style: { background: 'var(--bg-panel-border)' }, children: _jsx("div", { className: "h-full rounded-full", style: { width: `${pct}%`, background: color } }) })] }));
}
function ReportDetail({ report }) {
    const pillars = [
        { label: 'Opening', score: report.pillars.opening.score, feedback: report.pillars.opening.feedback },
        { label: 'Discovery', score: report.pillars.discovery.score, feedback: report.pillars.discovery.feedback },
        { label: 'Value Prop', score: report.pillars.valueProposition.score, feedback: report.pillars.valueProposition.feedback },
        { label: 'Objections', score: report.pillars.objectionHandling.score, feedback: report.pillars.objectionHandling.feedback },
        { label: 'Closing', score: report.pillars.closing.score, feedback: report.pillars.closing.feedback },
    ];
    return (_jsxs("div", { className: "mt-4 pt-4 space-y-5", style: { borderTop: '1px solid rgba(77,120,255,0.12)' }, children: [_jsx("p", { className: "text-sm text-theme-secondary leading-relaxed", children: report.summary }), _jsxs("div", { className: "space-y-3", children: [_jsx("p", { className: "text-xs font-semibold text-theme-secondary uppercase tracking-wide", children: "Pillar Scores" }), pillars.map((p) => (_jsxs("div", { children: [_jsx(PillarBar, { label: p.label, score: p.score }), _jsx("p", { className: "text-xs text-brand-400 dark:text-brand-400 mt-1 leading-relaxed", children: p.feedback })] }, p.label)))] }), _jsxs("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-3", children: [_jsxs("div", { className: "rounded-xl p-3 space-y-1", style: { background: 'rgba(34,197,94,0.07)', border: '1px solid rgba(34,197,94,0.2)' }, children: [_jsx("p", { className: "text-xs font-semibold text-green-400", children: "Best Moment" }), _jsxs("p", { className: "text-xs text-theme-secondary italic", children: ["\"", report.bestMoment.quote, "\""] }), _jsx("p", { className: "text-xs text-theme-secondary", children: report.bestMoment.why })] }), _jsxs("div", { className: "rounded-xl p-3 space-y-1", style: { background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)' }, children: [_jsx("p", { className: "text-xs font-semibold text-red-400", children: "Worst Moment" }), _jsxs("p", { className: "text-xs text-theme-secondary italic", children: ["\"", report.worstMoment.quote, "\""] }), _jsx("p", { className: "text-xs text-theme-secondary", children: report.worstMoment.why })] })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("p", { className: "text-xs font-semibold text-theme-secondary uppercase tracking-wide", children: "Top Improvements" }), report.topImprovements.map((item, i) => (_jsxs("div", { className: "flex gap-2 text-sm text-theme-secondary", children: [_jsxs("span", { className: "text-brand-400 dark:text-brand-400 font-bold flex-shrink-0", children: [i + 1, "."] }), _jsx("span", { children: item })] }, i)))] }), _jsxs("div", { className: "rounded-xl p-3", style: { background: 'rgba(77,120,255,0.08)', border: '1px solid rgba(77,120,255,0.2)' }, children: [_jsxs("p", { className: "text-xs font-semibold text-theme-secondary mb-1", children: ["Next Drill: ", report.nextDrill.name] }), _jsx("p", { className: "text-xs text-theme-secondary", children: report.nextDrill.description })] })] }));
}
function ReportCard({ report: callReport }) {
    const [expanded, setExpanded] = useState(false);
    const navigate = useNavigate();
    const date = new Date(callReport.createdAt).toLocaleDateString('en-US', {
        month: 'short', day: 'numeric', year: 'numeric',
    });
    const time = new Date(callReport.createdAt).toLocaleTimeString('en-US', {
        hour: '2-digit', minute: '2-digit',
    });
    const turnCount = callReport.transcript?.length ?? 0;
    const callLabel = CALL_TYPE_LABELS[callReport.callType] ?? callReport.callType;
    return (_jsxs("div", { className: "rounded-2xl p-4", style: CARD_STYLE, children: [_jsxs("div", { className: "flex items-center gap-3", children: [_jsx(GradeBadge, { grade: callReport.grade ?? '?' }), _jsxs("div", { className: "flex-1 min-w-0", children: [_jsxs("div", { className: "flex items-center gap-2 flex-wrap", children: [_jsx("span", { className: "text-sm font-semibold text-theme-text", children: callLabel }), _jsx("span", { className: "text-xs px-2 py-0.5 rounded-full", style: { background: 'rgba(77,120,255,0.12)', color: 'var(--text-secondary)', border: '1px solid rgba(77,120,255,0.2)' }, children: callReport.language?.toUpperCase() ?? 'EN' })] }), _jsxs("div", { className: "flex items-center gap-3 mt-0.5 flex-wrap", children: [_jsxs("span", { className: "text-xs text-brand-400 dark:text-brand-400", children: [date, " \u00B7 ", time] }), _jsxs("span", { className: "text-xs text-brand-400 dark:text-brand-400", children: [turnCount, " turns"] }), _jsxs("span", { className: "text-xs text-theme-secondary", children: ["Warmth: ", _jsx(WarmthDot, { score: callReport.warmthFinal })] }), callReport.report?.overallScore != null && (_jsxs("span", { className: "text-xs text-theme-secondary", children: ["Score: ", _jsxs("span", { className: "text-theme-text font-medium", children: [callReport.report.overallScore, "/100"] })] }))] })] }), _jsxs("div", { className: "flex items-center gap-2 flex-shrink-0", children: [_jsx("button", { onClick: () => navigate('/train'), className: "text-xs font-medium px-3 py-1.5 rounded-lg transition-colors text-theme-secondary hover:text-theme-text", style: { border: '1px solid rgba(77,120,255,0.2)', background: 'rgba(77,120,255,0.06)' }, children: "Practice" }), _jsx("button", { onClick: () => setExpanded((v) => !v), className: "text-xs font-medium px-3 py-1.5 rounded-lg transition-colors text-theme-text", style: {
                                    background: expanded ? 'rgba(0,51,230,0.2)' : 'rgba(0,51,230,0.12)',
                                    border: '1px solid rgba(0,120,255,0.3)',
                                }, children: expanded ? 'Hide' : 'View report' })] })] }), expanded && callReport.report && _jsx(ReportDetail, { report: callReport.report })] }));
}
const ALL_FILTER = '__all__';
const ALL_CALL_TYPES = ['cold_call', 'discovery', 'demo', 'objection_handling', 'closing'];
export function CallHistoryPage() {
    const [filter, setFilter] = useState(ALL_FILTER);
    const [page, setPage] = useState(1);
    const LIMIT = 10;
    const { data, isLoading, error } = useQuery({
        queryKey: ['call-reports', page],
        queryFn: () => reportsApi.getAll({ page, limit: LIMIT }),
    });
    const allReports = data?.data ?? [];
    const filtered = filter === ALL_FILTER
        ? allReports
        : allReports.filter((r) => r.callType === filter);
    const totalPages = data ? Math.ceil(data.total / LIMIT) : 1;
    return (_jsxs("div", { className: "max-w-3xl mx-auto px-4 py-8", children: [_jsxs("div", { className: "mb-6", children: [_jsx("h1", { className: "text-2xl font-bold text-theme-text", children: "Call History" }), _jsxs("p", { className: "text-sm text-theme-secondary mt-1", children: ["All your past call coaching reports", data && _jsxs("span", { className: "ml-2 text-brand-400 dark:text-brand-400", children: ["(", data.total, " total)"] })] })] }), data && (_jsxs("div", { className: "flex gap-2 flex-wrap mb-5", children: [_jsx("button", { onClick: () => setFilter(ALL_FILTER), className: "px-3 py-1 rounded-lg text-xs font-medium transition-all", style: {
                            background: filter === ALL_FILTER ? 'rgba(0,51,230,0.2)' : 'rgba(3,11,26,0.5)',
                            border: filter === ALL_FILTER ? '2px solid rgba(0,120,255,0.5)' : '2px solid rgba(77,120,255,0.15)',
                            color: filter === ALL_FILTER ? 'var(--text-primary)' : 'var(--text-secondary)',
                        }, children: "All" }), ALL_CALL_TYPES.map((ct) => (_jsx("button", { onClick: () => setFilter(ct), className: "px-3 py-1 rounded-lg text-xs font-medium transition-all", style: {
                            background: filter === ct ? 'rgba(0,51,230,0.2)' : 'rgba(3,11,26,0.5)',
                            border: filter === ct ? '2px solid rgba(0,120,255,0.5)' : '2px solid rgba(77,120,255,0.15)',
                            color: filter === ct ? 'var(--text-primary)' : 'var(--text-secondary)',
                        }, children: CALL_TYPE_LABELS[ct] }, ct)))] })), isLoading && (_jsx("div", { className: "flex items-center justify-center py-20", children: _jsx("div", { className: "w-8 h-8 border-2 border-[#4d78ff] border-t-transparent rounded-full animate-spin" }) })), error && (_jsx("div", { className: "rounded-xl px-4 py-3 text-sm text-red-300", style: { background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.25)' }, children: "Failed to load reports" })), !isLoading && !error && filtered.length === 0 && (_jsxs("div", { className: "rounded-2xl py-20 flex flex-col items-center gap-3", style: CARD_STYLE, children: [_jsx("div", { className: "w-14 h-14 rounded-full flex items-center justify-center", style: { background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)' }, children: _jsx("svg", { className: "w-7 h-7 text-brand-400 dark:text-brand-400", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 1.5, d: "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" }) }) }), _jsx("p", { className: "text-sm text-theme-secondary", children: "No reports yet" }), _jsx("a", { href: "/train", className: "text-xs text-brand-400 dark:text-brand-400 hover:text-theme-secondary transition-colors", children: "Start a call to get coaching feedback \u2192" })] })), !isLoading && !error && filtered.length > 0 && (_jsx("div", { className: "space-y-3", children: filtered.map((r) => (_jsx(ReportCard, { report: r }, r.id))) })), totalPages > 1 && (_jsxs("div", { className: "flex items-center justify-center gap-3 mt-6", children: [_jsx("button", { onClick: () => setPage((p) => Math.max(1, p - 1)), disabled: page === 1, className: "px-4 py-2 text-sm font-medium rounded-lg disabled:opacity-40 text-theme-secondary transition-colors hover:text-theme-text", style: { background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)' }, children: "\u2190 Prev" }), _jsxs("span", { className: "text-xs text-brand-400 dark:text-brand-400", children: [page, " / ", totalPages] }), _jsx("button", { onClick: () => setPage((p) => Math.min(totalPages, p + 1)), disabled: page === totalPages, className: "px-4 py-2 text-sm font-medium rounded-lg disabled:opacity-40 text-theme-secondary transition-colors hover:text-theme-text", style: { background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)' }, children: "Next \u2192" })] }))] }));
}
