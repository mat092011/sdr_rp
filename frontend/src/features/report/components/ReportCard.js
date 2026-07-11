import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { GradeBadge } from './GradeBadge';
import { WarmthDot } from './WarmthDot';
import { ReportDetail } from './ReportDetail';
const CARD_STYLE = {
    background: 'rgba(8, 16, 48, 0.6)',
    border: '1px solid rgba(77, 120, 255, 0.15)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
};
export function ReportCard({ report: callReport }) {
    const [expanded, setExpanded] = useState(false);
    const navigate = useNavigate();
    const { t, i18n } = useTranslation();
    const locale = i18n.language?.startsWith('de') ? 'de-DE' : 'en-US';
    const date = new Date(callReport.createdAt).toLocaleDateString(locale, {
        month: 'short', day: 'numeric', year: 'numeric',
    });
    const time = new Date(callReport.createdAt).toLocaleTimeString(locale, {
        hour: '2-digit', minute: '2-digit',
    });
    const turnCount = callReport.transcript?.length ?? 0;
    const callLabel = t(`callType.${callReport.callType}`, { defaultValue: callReport.callType });
    return (_jsxs("div", { className: "rounded-2xl p-4", style: CARD_STYLE, children: [_jsxs("div", { className: "flex items-center gap-3", children: [_jsx(GradeBadge, { grade: callReport.grade ?? '?' }), _jsxs("div", { className: "flex-1 min-w-0", children: [_jsxs("div", { className: "flex items-center gap-2 flex-wrap", children: [_jsx("span", { className: "text-sm font-semibold text-[#f0f4ff]", children: callLabel }), _jsx("span", { className: "text-xs px-2 py-0.5 rounded-full", style: { background: 'rgba(77,120,255,0.12)', color: '#85a8ff', border: '1px solid rgba(77,120,255,0.2)' }, children: callReport.language?.toUpperCase() ?? 'EN' })] }), _jsxs("div", { className: "flex items-center gap-3 mt-0.5 flex-wrap", children: [_jsxs("span", { className: "text-xs text-[#4d78ff]", children: [date, " \u00B7 ", time] }), _jsx("span", { className: "text-xs text-[#4d78ff]", children: t('dashboard.history.turns', { count: turnCount }) }), _jsxs("span", { className: "text-xs text-[#85a8ff]", children: [t('dashboard.history.warmth'), " ", _jsx(WarmthDot, { score: callReport.warmthFinal })] }), callReport.report?.overallScore != null && (_jsxs("span", { className: "text-xs text-[#85a8ff]", children: [t('report.score'), ": ", _jsxs("span", { className: "text-[#f0f4ff] font-medium", children: [callReport.report.overallScore, "/100"] })] }))] })] }), _jsxs("div", { className: "flex items-center gap-2 flex-shrink-0", children: [_jsx("button", { onClick: () => navigate('/train'), className: "text-xs font-medium px-3 py-1.5 rounded-lg transition-colors text-[#85a8ff] hover:text-[#f0f4ff]", style: { border: '1px solid rgba(77,120,255,0.2)', background: 'rgba(77,120,255,0.06)' }, children: t('report.practice') }), _jsx("button", { onClick: () => setExpanded((v) => !v), className: "text-xs font-medium px-3 py-1.5 rounded-lg transition-colors text-[#f0f4ff]", style: {
                                    background: expanded ? 'rgba(0,51,230,0.2)' : 'rgba(0,51,230,0.12)',
                                    border: '1px solid rgba(0,120,255,0.3)',
                                }, children: expanded ? t('report.hide') : t('report.viewReport') })] })] }), expanded && callReport.report && _jsx(ReportDetail, { report: callReport.report })] }));
}
