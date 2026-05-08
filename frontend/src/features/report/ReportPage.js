import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { aiApi } from '../../api/gateway';
const GRADE_COLORS = {
    A: 'text-green-600 bg-green-100',
    B: 'text-blue-600 bg-blue-100',
    C: 'text-yellow-600 bg-yellow-100',
    D: 'text-orange-600 bg-orange-100',
    F: 'text-red-600 bg-red-100',
};
const PILLAR_COLORS = ['#3b82f6', '#8b5cf6', '#06b6d4', '#f59e0b', '#10b981'];
function ScoreBar({ label, score, feedback }) {
    const pct = Math.round(score * 10);
    const color = score >= 7 ? 'bg-green-500' : score >= 5 ? 'bg-yellow-400' : 'bg-red-400';
    return (_jsxs("div", { className: "space-y-1", children: [_jsxs("div", { className: "flex items-center justify-between text-sm", children: [_jsx("span", { className: "font-medium text-gray-700", children: label }), _jsxs("span", { className: "font-semibold text-gray-900", children: [score.toFixed(1), "/10"] })] }), _jsx("div", { className: "h-2.5 bg-gray-200 rounded-full overflow-hidden", children: _jsx("div", { className: `h-full rounded-full transition-all duration-700 ${color}`, style: { width: `${pct}%` } }) }), _jsx("p", { className: "text-xs text-gray-500 leading-relaxed", children: feedback })] }));
}
function OverallGauge({ score, grade }) {
    const gradeStyle = GRADE_COLORS[grade] ?? 'text-gray-600 bg-gray-100';
    return (_jsxs("div", { className: "flex flex-col items-center gap-2", children: [_jsx("div", { className: `w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold ${gradeStyle}`, children: grade }), _jsx("div", { className: "text-3xl font-bold text-gray-900", children: score.toFixed(0) }), _jsx("div", { className: "text-xs text-gray-500", children: "Overall score" })] }));
}
function TalkRatioBar({ ratio }) {
    const repPct = Math.round(ratio * 100);
    const prospectPct = 100 - repPct;
    const isGood = repPct <= 50;
    return (_jsxs("div", { children: [_jsxs("div", { className: "flex items-center justify-between text-xs font-medium text-gray-500 mb-1", children: [_jsxs("span", { children: ["You (", repPct, "%)"] }), _jsxs("span", { children: ["Prospect (", prospectPct, "%)"] })] }), _jsxs("div", { className: "h-3 rounded-full overflow-hidden flex", children: [_jsx("div", { className: `h-full transition-all duration-700 ${isGood ? 'bg-blue-500' : 'bg-orange-400'}`, style: { width: `${repPct}%` } }), _jsx("div", { className: "h-full bg-gray-200 flex-1" })] }), _jsx("p", { className: "text-xs text-gray-500 mt-1", children: isGood ? 'Good talk ratio — you are listening well.' : 'You are talking too much. Aim for under 50%.' })] }));
}
export function ReportPage() {
    const location = useLocation();
    const navigate = useNavigate();
    const locationState = location.state;
    const callSession = locationState?.session;
    const [report, setReport] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState(null);
    useEffect(() => {
        if (!callSession || report)
            return;
        const durationSeconds = callSession.startedAt
            ? Math.round((Date.now() - callSession.startedAt) / 1000)
            : 300;
        setIsLoading(true);
        aiApi
            .coach({
            callType: callSession.callType,
            transcript: callSession.transcript,
            finalWarmth: callSession.warmthFinal,
            durationSeconds,
        })
            .then((res) => {
            setReport(res.report);
        })
            .catch((err) => {
            setError(err.message);
        })
            .finally(() => {
            setIsLoading(false);
        });
    }, []);
    if (!callSession) {
        return (_jsxs("div", { className: "max-w-2xl mx-auto px-4 py-16 text-center", children: [_jsx("p", { className: "text-gray-500 text-sm mb-4", children: "No call data found." }), _jsx("button", { onClick: () => navigate('/train'), className: "text-sm font-medium text-brand-600 hover:underline", children: "Start a call" })] }));
    }
    if (isLoading) {
        return (_jsxs("div", { className: "max-w-3xl mx-auto px-4 py-16 flex flex-col items-center gap-4 text-center", children: [_jsx("div", { className: "w-10 h-10 border-4 border-brand-500 border-t-transparent rounded-full animate-spin" }), _jsx("p", { className: "text-sm text-gray-500", children: "Analysing your call performance..." }), _jsx("p", { className: "text-xs text-gray-400", children: "This usually takes 10\u201320 seconds" })] }));
    }
    if (error) {
        return (_jsxs("div", { className: "max-w-2xl mx-auto px-4 py-16 text-center", children: [_jsx("div", { className: "bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-700 mb-4", children: error }), _jsx("button", { onClick: () => navigate('/train'), className: "text-sm font-medium text-brand-600 hover:underline", children: "Back to training" })] }));
    }
    if (!report)
        return null;
    const pillars = [
        { key: 'opening', label: 'Opening', data: report.pillars.opening },
        { key: 'discovery', label: 'Discovery', data: report.pillars.discovery },
        { key: 'valueProposition', label: 'Value Prop', data: report.pillars.valueProposition },
        { key: 'objectionHandling', label: 'Objections', data: report.pillars.objectionHandling },
        { key: 'closing', label: 'Closing', data: report.pillars.closing },
    ];
    const chartData = pillars.map((p) => ({ name: p.label, score: p.data.score }));
    return (_jsxs("div", { className: "max-w-4xl mx-auto px-4 py-8 space-y-6", children: [_jsxs("div", { className: "flex items-center justify-between", children: [_jsxs("div", { children: [_jsx("h1", { className: "text-2xl font-bold text-gray-900", children: "Coaching Report" }), _jsxs("p", { className: "text-sm text-gray-500 mt-1 capitalize", children: [callSession.callType.replace(/_/g, ' '), " call \u2014 ", callSession.transcript.length, " turns"] })] }), _jsx("button", { onClick: () => navigate('/train'), className: "text-sm font-medium text-gray-500 hover:text-gray-900", children: "New call" })] }), _jsx("div", { className: "bg-white rounded-2xl border border-gray-200 p-6", children: _jsxs("div", { className: "flex flex-col sm:flex-row items-center sm:items-start gap-6", children: [_jsx(OverallGauge, { score: report.overallScore, grade: report.grade }), _jsxs("div", { className: "flex-1", children: [_jsx("p", { className: "text-sm text-gray-700 leading-relaxed mb-4", children: report.summary }), _jsx(TalkRatioBar, { ratio: report.talkRatio })] })] }) }), _jsxs("div", { className: "bg-white rounded-2xl border border-gray-200 p-6", children: [_jsx("h2", { className: "text-sm font-semibold text-gray-900 mb-4", children: "Performance by Pillar" }), _jsx("div", { className: "h-48", children: _jsx(ResponsiveContainer, { width: "100%", height: "100%", children: _jsxs(BarChart, { data: chartData, barSize: 36, children: [_jsx(XAxis, { dataKey: "name", tick: { fontSize: 12 }, axisLine: false, tickLine: false }), _jsx(YAxis, { domain: [0, 10], tick: { fontSize: 12 }, axisLine: false, tickLine: false, width: 24 }), _jsx(Tooltip, { formatter: (value) => [value.toFixed(1), 'Score'], contentStyle: { borderRadius: 8, fontSize: 12 } }), _jsx(Bar, { dataKey: "score", radius: [4, 4, 0, 0], children: chartData.map((_, index) => (_jsx(Cell, { fill: PILLAR_COLORS[index % PILLAR_COLORS.length] }, index))) })] }) }) })] }), _jsxs("div", { className: "bg-white rounded-2xl border border-gray-200 p-6", children: [_jsx("h2", { className: "text-sm font-semibold text-gray-900 mb-5", children: "Pillar Breakdown" }), _jsx("div", { className: "space-y-5", children: pillars.map((p) => (_jsx(ScoreBar, { label: p.label, score: p.data.score, feedback: p.data.feedback }, p.key))) })] }), _jsxs("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-4", children: [_jsxs("div", { className: "bg-green-50 border border-green-200 rounded-2xl p-5", children: [_jsx("p", { className: "text-xs font-semibold text-green-700 uppercase tracking-wide mb-2", children: "Best moment" }), _jsxs("blockquote", { className: "text-sm text-gray-800 italic leading-relaxed mb-2", children: ["\"", report.bestMoment.quote, "\""] }), _jsx("p", { className: "text-xs text-green-700", children: report.bestMoment.why })] }), _jsxs("div", { className: "bg-red-50 border border-red-200 rounded-2xl p-5", children: [_jsx("p", { className: "text-xs font-semibold text-red-600 uppercase tracking-wide mb-2", children: "Worst moment" }), _jsxs("blockquote", { className: "text-sm text-gray-800 italic leading-relaxed mb-2", children: ["\"", report.worstMoment.quote, "\""] }), _jsx("p", { className: "text-xs text-red-600", children: report.worstMoment.why })] })] }), _jsxs("div", { className: "bg-white rounded-2xl border border-gray-200 p-6", children: [_jsx("h2", { className: "text-sm font-semibold text-gray-900 mb-4", children: "Top Improvements" }), _jsx("ol", { className: "space-y-2", children: report.topImprovements.map((item, i) => (_jsxs("li", { className: "flex gap-3 text-sm text-gray-700", children: [_jsx("span", { className: "flex-shrink-0 w-5 h-5 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-xs font-bold", children: i + 1 }), _jsx("span", { children: item })] }, i))) })] }), _jsxs("div", { className: "bg-brand-50 border border-brand-200 rounded-2xl p-6", children: [_jsx("p", { className: "text-xs font-semibold text-brand-700 uppercase tracking-wide mb-1", children: "Next drill" }), _jsx("p", { className: "text-sm font-semibold text-gray-900 mb-1", children: report.nextDrill.name }), _jsx("p", { className: "text-sm text-gray-600", children: report.nextDrill.description }), _jsx("button", { onClick: () => navigate('/train'), className: "mt-4 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700", children: "Practice now" })] })] }));
}
