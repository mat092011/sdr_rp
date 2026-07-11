import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { usageApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY } from '../../../api/queryDefaults';
import { PlanBadge } from './shared';

interface UsageRow {
  tenant_id: string;
  date: string;
  emails_generated: number;
  signals_researched: number;
  calls_completed: number;
  tokens_in: number;
  tokens_out: number;
  active_users: number;
  tenants: { name: string; slug: string; plan: string } | null;
}

interface TenantUsageSummary {
  tenantId: string;
  tenantName: string;
  tenantPlan: string;
  emails: number;
  researches: number;
  calls: number;
  tokensIn: number;
  tokensOut: number;
  activeUsers: number;
}

export function UsageTab() {
  const { t } = useTranslation();
  const { data: rawUsage = [], isLoading } = useQuery({
    queryKey: qk.adminUsage,
    queryFn: () => usageApi.getAdminUsage(),
    ...ADMIN_LIVE_QUERY,
  });

  const summaries = useMemo<TenantUsageSummary[]>(() => {
    const map = new Map<string, TenantUsageSummary>();
    for (const row of rawUsage as UsageRow[]) {
      const existing = map.get(row.tenant_id);
      if (existing) {
        existing.emails += row.emails_generated ?? 0;
        existing.researches += row.signals_researched ?? 0;
        existing.calls += row.calls_completed ?? 0;
        existing.tokensIn += row.tokens_in ?? 0;
        existing.tokensOut += row.tokens_out ?? 0;
        existing.activeUsers = Math.max(existing.activeUsers, row.active_users ?? 0);
      } else {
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

  const totals = useMemo(() => summaries.reduce(
    (acc, s) => ({
      emails: acc.emails + s.emails,
      researches: acc.researches + s.researches,
      calls: acc.calls + s.calls,
      tokens: acc.tokens + s.tokensIn + s.tokensOut,
    }),
    { emails: 0, researches: 0, calls: 0, tokens: 0 },
  ), [summaries]);

  return (
    <div>
      <div className="flex gap-4 mb-6">
        {[
          { label: t('admin.usage.emailsGenerated'), value: totals.emails },
          { label: t('admin.usage.researches'), value: totals.researches },
          { label: t('admin.usage.callsCompleted'), value: totals.calls },
          { label: t('admin.usage.totalTokens'), value: totals.tokens.toLocaleString() },
        ].map(({ label, value }) => (
          <div key={label} className="bg-gray-900 border border-gray-700 rounded-xl px-5 py-3 flex-1">
            <p className="text-xs text-gray-400">{label} {t('admin.usage.last30d')}</p>
            <p className="text-2xl font-bold text-white">{value}</p>
          </div>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : summaries.length === 0 ? (
        <div className="text-center py-16 text-sm text-gray-500">{t('admin.usage.noData')}</div>
      ) : (
        <div className="bg-gray-900 rounded-xl border border-gray-700 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-800 border-b border-gray-700">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{t('admin.usage.colTenant')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{t('admin.usage.colPlan')}</th>
                <th className="text-right px-4 py-3 font-medium text-gray-400">{t('admin.usage.colEmails')}</th>
                <th className="text-right px-4 py-3 font-medium text-gray-400">{t('admin.usage.colResearches')}</th>
                <th className="text-right px-4 py-3 font-medium text-gray-400">{t('admin.usage.colCalls')}</th>
                <th className="text-right px-4 py-3 font-medium text-gray-400">{t('admin.usage.colTokens')}</th>
                <th className="text-right px-4 py-3 font-medium text-gray-400">{t('admin.usage.colActiveUsers')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700/50">
              {summaries.map((s) => (
                <tr key={s.tenantId} className="hover:bg-gray-800/40">
                  <td className="px-4 py-3 font-medium text-white">{s.tenantName}</td>
                  <td className="px-4 py-3"><PlanBadge plan={s.tenantPlan} /></td>
                  <td className="px-4 py-3 text-right text-gray-300">{s.emails}</td>
                  <td className="px-4 py-3 text-right text-gray-300">{s.researches}</td>
                  <td className="px-4 py-3 text-right text-gray-300">{s.calls}</td>
                  <td className="px-4 py-3 text-right text-gray-300">{(s.tokensIn + s.tokensOut).toLocaleString()}</td>
                  <td className="px-4 py-3 text-right text-gray-300">{s.activeUsers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
