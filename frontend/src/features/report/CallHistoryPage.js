import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { reportsApi } from '../../api/gateway';
import { ReportCard } from './components/ReportCard';
const CARD_STYLE = {
    background: 'rgba(8, 16, 48, 0.6)',
    border: '1px solid rgba(77, 120, 255, 0.15)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
};
const ALL_FILTER = '__all__';
const ALL_CALL_TYPES = ['cold_call', 'discovery', 'demo', 'objection_handling', 'closing'];
export function CallHistoryPage() {
    const [filter, setFilter] = useState(ALL_FILTER);
    const [page, setPage] = useState(1);
    const LIMIT = 10;
    const { t } = useTranslation();
    const { data, isLoading, error } = useQuery({
        queryKey: ['call-reports', page],
        queryFn: () => reportsApi.getAll({ page, limit: LIMIT }),
    });
    const allReports = data?.data ?? [];
    const filtered = filter === ALL_FILTER
        ? allReports
        : allReports.filter((r) => r.callType === filter);
    const totalPages = data ? Math.ceil(data.total / LIMIT) : 1;
    return (_jsxs("div", { className: "max-w-3xl mx-auto px-4 py-8", children: [_jsxs("div", { className: "mb-6", children: [_jsx("h1", { className: "text-2xl font-bold text-[#f0f4ff]", children: t('report.callHistoryTitle') }), _jsxs("p", { className: "text-sm text-[#85a8ff] mt-1", children: [t('report.callHistorySubtitle'), data && _jsx("span", { className: "ml-2 text-[#4d78ff]", children: t('report.totalReports', { count: data.total }) })] })] }), data && (_jsxs("div", { className: "flex gap-2 flex-wrap mb-5", children: [_jsx("button", { onClick: () => setFilter(ALL_FILTER), className: "px-3 py-1 rounded-lg text-xs font-medium transition-all", style: {
                            background: filter === ALL_FILTER ? 'rgba(0,51,230,0.2)' : 'rgba(3,11,26,0.5)',
                            border: filter === ALL_FILTER ? '2px solid rgba(0,120,255,0.5)' : '2px solid rgba(77,120,255,0.15)',
                            color: filter === ALL_FILTER ? '#f0f4ff' : '#85a8ff',
                        }, children: t('report.filterAll') }), ALL_CALL_TYPES.map((ct) => (_jsx("button", { onClick: () => setFilter(ct), className: "px-3 py-1 rounded-lg text-xs font-medium transition-all", style: {
                            background: filter === ct ? 'rgba(0,51,230,0.2)' : 'rgba(3,11,26,0.5)',
                            border: filter === ct ? '2px solid rgba(0,120,255,0.5)' : '2px solid rgba(77,120,255,0.15)',
                            color: filter === ct ? '#f0f4ff' : '#85a8ff',
                        }, children: t(`callType.${ct}`) }, ct)))] })), isLoading && (_jsx("div", { className: "flex items-center justify-center py-20", children: _jsx("div", { className: "w-8 h-8 border-2 border-[#4d78ff] border-t-transparent rounded-full animate-spin" }) })), error && (_jsx("div", { className: "rounded-xl px-4 py-3 text-sm text-red-300", style: { background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.25)' }, children: t('report.loadFailed') })), !isLoading && !error && filtered.length === 0 && (_jsxs("div", { className: "rounded-2xl py-20 flex flex-col items-center gap-3", style: CARD_STYLE, children: [_jsx("div", { className: "w-14 h-14 rounded-full flex items-center justify-center", style: { background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)' }, children: _jsx("svg", { className: "w-7 h-7 text-[#4d78ff]", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 1.5, d: "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" }) }) }), _jsx("p", { className: "text-sm text-[#85a8ff]", children: t('report.noReports') }), _jsx("a", { href: "/train", className: "text-xs text-[#4d78ff] hover:text-[#85a8ff] transition-colors", children: t('report.startCall') })] })), !isLoading && !error && filtered.length > 0 && (_jsx("div", { className: "space-y-3", children: filtered.map((r) => (_jsx(ReportCard, { report: r }, r.id))) })), totalPages > 1 && (_jsxs("div", { className: "flex items-center justify-center gap-3 mt-6", children: [_jsx("button", { onClick: () => setPage((p) => Math.max(1, p - 1)), disabled: page === 1, className: "px-4 py-2 text-sm font-medium rounded-lg disabled:opacity-40 text-[#85a8ff] transition-colors hover:text-[#f0f4ff]", style: { background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)' }, children: t('common.prev') }), _jsxs("span", { className: "text-xs text-[#4d78ff]", children: [page, " / ", totalPages] }), _jsx("button", { onClick: () => setPage((p) => Math.min(totalPages, p + 1)), disabled: page === totalPages, className: "px-4 py-2 text-sm font-medium rounded-lg disabled:opacity-40 text-[#85a8ff] transition-colors hover:text-[#f0f4ff]", style: { background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)' }, children: t('common.next') })] }))] }));
}
