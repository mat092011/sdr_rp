import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usageApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY } from '../../../api/queryDefaults';
import { Spinner } from '../../../components/ui';
import { formatNumber } from '../../../lib/format';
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
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-6">
        {[
          { label: 'Emails generated', value: totals.emails },
          { label: 'Researches', value: totals.researches },
          { label: 'Calls completed', value: totals.calls },
          { label: 'Total tokens', value: formatNumber(totals.tokens) },
        ].map(({ label, value }) => (
          <div key={label} className="bg-surface-card border border-brand/15 rounded-xl px-3 sm:px-5 py-3">
            <p className="text-xs text-content-muted">{label} (30d)</p>
            <p className="text-2xl font-bold text-content-primary">{value}</p>
          </div>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner /></div>
      ) : summaries.length === 0 ? (
        <div className="text-center py-16 text-sm text-content-faint">No usage data in the last 30 days.</div>
      ) : (
        <div className="bg-surface-card rounded-xl border border-brand/15 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-surface-input/60 border-b border-brand/15">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-content-muted">Tenant</th>
                <th className="text-left px-4 py-3 font-medium text-content-muted">Plan</th>
                <th className="text-right px-4 py-3 font-medium text-content-muted">Emails</th>
                <th className="text-right px-4 py-3 font-medium text-content-muted">Researches</th>
                <th className="text-right px-4 py-3 font-medium text-content-muted">Calls</th>
                <th className="text-right px-4 py-3 font-medium text-content-muted">Tokens (in+out)</th>
                <th className="text-right px-4 py-3 font-medium text-content-muted">Peak active users</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand/10">
              {summaries.map((s) => (
                <tr key={s.tenantId} className="hover:bg-brand/5">
                  <td className="px-4 py-3 font-medium text-content-primary">{s.tenantName}</td>
                  <td className="px-4 py-3"><PlanBadge plan={s.tenantPlan} /></td>
                  <td className="px-4 py-3 text-right text-content-secondary">{s.emails}</td>
                  <td className="px-4 py-3 text-right text-content-secondary">{s.researches}</td>
                  <td className="px-4 py-3 text-right text-content-secondary">{s.calls}</td>
                  <td className="px-4 py-3 text-right text-content-secondary">{formatNumber(s.tokensIn + s.tokensOut)}</td>
                  <td className="px-4 py-3 text-right text-content-secondary">{s.activeUsers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
