import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { useTranslation } from 'react-i18next';
import { aiApi } from '../../api/gateway';
import { ScoreBar } from './components/ScoreBar';
import { OverallGauge } from './components/OverallGauge';
import { TalkRatioBar } from './components/TalkRatioBar';
const PILLAR_COLORS = ['#3b82f6', '#8b5cf6', '#06b6d4', '#f59e0b', '#10b981'];
const PILLAR_KEYS = new Set([
    'hook', 'permissionToTalk', 'qualification', 'valueTeaser', 'nextStepBooking',
    'questionQuality', 'activeListening', 'painUncovering', 'stakeholderMapping', 'nextSteps',
    'personalization', 'storytelling', 'featureBenefit', 'handlingQuestions', 'callToAction',
    'trialClose', 'urgency', 'objectionHandling', 'valueReaffirmation', 'commitment',
    'anchoring', 'concessionManagement', 'valueVsPrice', 'walkAwayDiscipline', 'dealStructure',
    'listensFirst', 'acknowledgment', 'reframe', 'evidence', 'moveForward',
]);
export function ReportPage() {
    const location = useLocation();
    const navigate = useNavigate();
    const { t } = useTranslation();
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
        return (_jsxs("div", { className: "max-w-2xl mx-auto px-4 py-16 text-center", children: [_jsx("p", { className: "text-gray-500 text-sm mb-4", children: t('report.noCallData') }), _jsx("button", { onClick: () => navigate('/train'), className: "text-sm font-medium text-brand-600 hover:underline", children: t('report.startACall') })] }));
    }
    if (isLoading) {
        return (_jsxs("div", { className: "max-w-3xl mx-auto px-4 py-16 flex flex-col items-center gap-4 text-center", children: [_jsx("div", { className: "w-10 h-10 border-4 border-brand-500 border-t-transparent rounded-full animate-spin" }), _jsx("p", { className: "text-sm text-gray-500", children: t('report.analysing') }), _jsx("p", { className: "text-xs text-gray-400", children: t('report.analyzingHint') })] }));
    }
    if (error) {
        return (_jsxs("div", { className: "max-w-2xl mx-auto px-4 py-16 text-center", children: [_jsx("div", { className: "bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-700 mb-4", children: error }), _jsx("button", { onClick: () => navigate('/train'), className: "text-sm font-medium text-brand-600 hover:underline", children: t('report.backToTraining') })] }));
    }
    if (!report)
        return null;
    const pillars = Object.entries(report.pillars).map(([key, data]) => ({
        key,
        label: PILLAR_KEYS.has(key) ? t(`report.pillar.${key}`) : key,
        data,
    }));
    const chartData = pillars.map((p) => ({ name: p.label, score: p.data.score }));
    return (_jsxs("div", { className: "max-w-4xl mx-auto px-4 py-8 space-y-6", children: [_jsxs("div", { className: "flex items-center justify-between", children: [_jsxs("div", { children: [_jsx("h1", { className: "text-2xl font-bold text-gray-900", children: t('report.coachingReport') }), _jsx("p", { className: "text-sm text-gray-500 mt-1", children: t('report.callSubtitle', { callType: t(`callType.${callSession.callType}`), turns: callSession.transcript.length }) })] }), _jsx("button", { onClick: () => navigate('/train'), className: "text-sm font-medium text-gray-500 hover:text-gray-900", children: t('report.newCall') })] }), _jsx("div", { className: "bg-white rounded-2xl border border-gray-200 p-6", children: _jsxs("div", { className: "flex flex-col sm:flex-row items-center sm:items-start gap-6", children: [_jsx(OverallGauge, { score: report.overallScore, grade: report.grade }), _jsxs("div", { className: "flex-1", children: [_jsx("p", { className: "text-sm text-gray-700 leading-relaxed mb-4", children: report.summary }), _jsx(TalkRatioBar, { ratio: report.talkRatio })] })] }) }), _jsxs("div", { className: "bg-white rounded-2xl border border-gray-200 p-6", children: [_jsx("h2", { className: "text-sm font-semibold text-gray-900 mb-4", children: t('report.performanceByPillar') }), _jsx("div", { className: "h-48", children: _jsx(ResponsiveContainer, { width: "100%", height: "100%", children: _jsxs(BarChart, { data: chartData, barSize: 36, children: [_jsx(XAxis, { dataKey: "name", tick: { fontSize: 12 }, axisLine: false, tickLine: false }), _jsx(YAxis, { domain: [0, 10], tick: { fontSize: 12 }, axisLine: false, tickLine: false, width: 24 }), _jsx(Tooltip, { formatter: (value) => [value.toFixed(1), t('report.score')], contentStyle: { borderRadius: 8, fontSize: 12 } }), _jsx(Bar, { dataKey: "score", radius: [4, 4, 0, 0], children: chartData.map((_, index) => (_jsx(Cell, { fill: PILLAR_COLORS[index % PILLAR_COLORS.length] }, index))) })] }) }) })] }), _jsxs("div", { className: "bg-white rounded-2xl border border-gray-200 p-6", children: [_jsx("h2", { className: "text-sm font-semibold text-gray-900 mb-5", children: t('report.pillarBreakdown') }), _jsx("div", { className: "space-y-5", children: pillars.map((p) => (_jsx(ScoreBar, { label: p.label, score: p.data.score, feedback: p.data.feedback }, p.key))) })] }), _jsxs("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-4", children: [_jsxs("div", { className: "bg-green-50 border border-green-200 rounded-2xl p-5", children: [_jsx("p", { className: "text-xs font-semibold text-green-700 uppercase tracking-wide mb-2", children: t('report.bestMoment') }), _jsxs("blockquote", { className: "text-sm text-gray-800 italic leading-relaxed mb-2", children: ["\"", report.bestMoment.quote, "\""] }), _jsx("p", { className: "text-xs text-green-700", children: report.bestMoment.why })] }), _jsxs("div", { className: "bg-red-50 border border-red-200 rounded-2xl p-5", children: [_jsx("p", { className: "text-xs font-semibold text-red-600 uppercase tracking-wide mb-2", children: t('report.worstMoment') }), _jsxs("blockquote", { className: "text-sm text-gray-800 italic leading-relaxed mb-2", children: ["\"", report.worstMoment.quote, "\""] }), _jsx("p", { className: "text-xs text-red-600", children: report.worstMoment.why })] })] }), _jsxs("div", { className: "bg-white rounded-2xl border border-gray-200 p-6", children: [_jsx("h2", { className: "text-sm font-semibold text-gray-900 mb-4", children: t('report.topImprovements') }), _jsx("ol", { className: "space-y-2", children: report.topImprovements.map((item, i) => (_jsxs("li", { className: "flex gap-3 text-sm text-gray-700", children: [_jsx("span", { className: "flex-shrink-0 w-5 h-5 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-xs font-bold", children: i + 1 }), _jsx("span", { children: item })] }, i))) })] }), _jsxs("div", { className: "bg-brand-50 border border-brand-200 rounded-2xl p-6", children: [_jsx("p", { className: "text-xs font-semibold text-brand-700 uppercase tracking-wide mb-1", children: t('report.nextDrill') }), _jsx("p", { className: "text-sm font-semibold text-gray-900 mb-1", children: report.nextDrill.name }), _jsx("p", { className: "text-sm text-gray-600", children: report.nextDrill.description }), _jsx("button", { onClick: () => navigate('/train'), className: "mt-4 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700", children: t('report.practiceNow') })] })] }));
}
