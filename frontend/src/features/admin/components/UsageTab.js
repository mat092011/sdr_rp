import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { usageApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY } from '../../../api/queryDefaults';
import { PlanBadge } from './shared';
export function UsageTab() {
    const { t } = useTranslation();
    const { data: rawUsage = [], isLoading } = useQuery({
        queryKey: qk.adminUsage,
        queryFn: () => usageApi.getAdminUsage(),
        ...ADMIN_LIVE_QUERY,
    });
    const summaries = useMemo(() => {
        const map = new Map();
        for (const row of rawUsage) {
            const existing = map.get(row.tenant_id);
            if (existing) {
                existing.emails += row.emails_generated ?? 0;
                existing.researches += row.signals_researched ?? 0;
                existing.calls += row.calls_completed ?? 0;
                existing.tokensIn += row.tokens_in ?? 0;
                existing.tokensOut += row.tokens_out ?? 0;
                existing.activeUsers = Math.max(existing.activeUsers, row.active_users ?? 0);
            }
            else {
                map.set(row.tenant_id, {
                    tenantId: row.tenant_id,
                    tenantName: row.tenants?.name ?? row.tenant_id,
                    tenantPlan: row.tenants?.plan ?? '—',
                    emails: row.emails_generated ?? 0,
                    researches: row.signals_researched ?? 0,
                    calls: row.calls_completed ?? 0,
                    tokensIn: row.tokens_in ?? 0,
                    tokensOut: row.tokens_out ?? 0,
                    activeUsers: row.active_users ?? 0,
                });
            }
        }
        return Array.from(map.values()).sort((a, b) => b.emails + b.calls - a.emails - a.calls);
    }, [rawUsage]);
    const totals = useMemo(() => summaries.reduce((acc, s) => ({
        emails: acc.emails + s.emails,
        researches: acc.researches + s.researches,
        calls: acc.calls + s.calls,
        tokens: acc.tokens + s.tokensIn + s.tokensOut,
    }), { emails: 0, researches: 0, calls: 0, tokens: 0 }), [summaries]);
    return (_jsxs("div", { children: [_jsx("div", { className: "flex gap-4 mb-6", children: [
                    { label: t('admin.usage.emailsGenerated'), value: totals.emails },
                    { label: t('admin.usage.researches'), value: totals.researches },
                    { label: t('admin.usage.callsCompleted'), value: totals.calls },
                    { label: t('admin.usage.totalTokens'), value: totals.tokens.toLocaleString() },
                ].map(({ label, value }) => (_jsxs("div", { className: "bg-gray-900 border border-gray-700 rounded-xl px-5 py-3 flex-1", children: [_jsxs("p", { className: "text-xs text-gray-400", children: [label, " ", t('admin.usage.last30d')] }), _jsx("p", { className: "text-2xl font-bold text-white", children: value })] }, label))) }), isLoading ? (_jsx("div", { className: "flex justify-center py-16", children: _jsx("div", { className: "w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" }) })) : summaries.length === 0 ? (_jsx("div", { className: "text-center py-16 text-sm text-gray-500", children: t('admin.usage.noData') })) : (_jsx("div", { className: "bg-gray-900 rounded-xl border border-gray-700 overflow-hidden", children: _jsxs("table", { className: "w-full text-sm", children: [_jsx("thead", { className: "bg-gray-800 border-b border-gray-700", children: _jsxs("tr", { children: [_jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: t('admin.usage.colTenant') }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: t('admin.usage.colPlan') }), _jsx("th", { className: "text-right px-4 py-3 font-medium text-gray-400", children: t('admin.usage.colEmails') }), _jsx("th", { className: "text-right px-4 py-3 font-medium text-gray-400", children: t('admin.usage.colResearches') }), _jsx("th", { className: "text-right px-4 py-3 font-medium text-gray-400", children: t('admin.usage.colCalls') }), _jsx("th", { className: "text-right px-4 py-3 font-medium text-gray-400", children: t('admin.usage.colTokens') }), _jsx("th", { className: "text-right px-4 py-3 font-medium text-gray-400", children: t('admin.usage.colActiveUsers') })] }) }), _jsx("tbody", { className: "divide-y divide-gray-700/50", children: summaries.map((s) => (_jsxs("tr", { className: "hover:bg-gray-800/40", children: [_jsx("td", { className: "px-4 py-3 font-medium text-white", children: s.tenantName }), _jsx("td", { className: "px-4 py-3", children: _jsx(PlanBadge, { plan: s.tenantPlan }) }), _jsx("td", { className: "px-4 py-3 text-right text-gray-300", children: s.emails }), _jsx("td", { className: "px-4 py-3 text-right text-gray-300", children: s.researches }), _jsx("td", { className: "px-4 py-3 text-right text-gray-300", children: s.calls }), _jsx("td", { className: "px-4 py-3 text-right text-gray-300", children: (s.tokensIn + s.tokensOut).toLocaleString() }), _jsx("td", { className: "px-4 py-3 text-right text-gray-300", children: s.activeUsers })] }, s.tenantId))) })] }) }))] }));
}
