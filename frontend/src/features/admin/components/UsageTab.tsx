import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usageApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY } from '../../../api/queryDefaults';
import { Spinner } from '../../../components/ui';
import { formatNumber } from '../../../lib/format';
import { PlanBadge } from './shared';

/**
 * Cost is only known for providers that report one (OpenRouter), and zero is shown as an em dash
 * rather than $0.00.
 *
 * That dash cannot mean "we were not told" on the per-tenant table above, however much one would
 * like it to. `usage_daily.cost_usd` is `NOT NULL DEFAULT 0` and the hourly aggregate writes
 * `COALESCE(SUM(cost_usd), 0)` (migration 0017), so the rollup has already collapsed "nothing
 * reported a price" into 0 before this code runs. The distinction survives only on the
 * Spend-by-model table below, which reads `usage_events` live and carries `pricedEvents` beside
 * the sum — which is what that table's own note is there to explain.
 */
function formatUsd(value: number): string {
  if (!value) return '—';
  return value < 1 ? `$${value.toFixed(4)}` : `$${value.toFixed(2)}`;
}

interface UsageRow {
  tenant_id: string;
  date: string;
  emails_generated: number;
  signals_researched: number;
  calls_completed: number;
  tokens_in: number;
  tokens_out: number;
  cost_usd: number;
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
  costUsd: number;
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
        existing.costUsd += row.cost_usd ?? 0;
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
          costUsd: row.cost_usd ?? 0,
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
      cost: acc.cost + s.costUsd,
    }),
    { emails: 0, researches: 0, calls: 0, tokens: 0, cost: 0 },
  ), [summaries]);

  // Per-model spend reads usage_events live, so it does not wait on the hourly usage_daily rollup —
  // which is the point right after a model swap.
  const { data: spend } = useQuery({
    queryKey: qk.adminSpend(30),
    queryFn: () => usageApi.getSpend(30),
    ...ADMIN_LIVE_QUERY,
  });

  return (
    <div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 sm:gap-4 mb-6">
        {[
          { label: 'Emails generated', value: totals.emails },
          { label: 'Researches', value: totals.researches },
          { label: 'Calls completed', value: totals.calls },
          { label: 'Total tokens', value: formatNumber(totals.tokens) },
          { label: 'AI spend', value: formatUsd(totals.cost) },
        ].map(({ label, value }) => (
          <div key={label} className="bg-surface-card border border-brand/15 rounded-xl px-3 sm:px-5 py-3">
            <p className="text-xs text-content-muted">{label} (30d)</p>
            <p className="text-2xl font-bold text-content-primary tabular-nums">{value}</p>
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
            {/* Both tables here are six columns of bare numbers. `scope="col"` gives a cell its
                heading and `scope="row"` gives it its subject, which together are the difference
                between hearing "42" and hearing "Acme Corp, Emails, 42". The caption names the
                table itself — there are two on this screen and neither had a name. */}
            <caption className="sr-only">Usage by tenant, last 30 days</caption>
            <thead className="bg-surface-input/60 border-b border-brand/15">
              <tr>
                <th scope="col" className="text-left px-4 py-3 font-medium text-content-muted">Tenant</th>
                <th scope="col" className="text-left px-4 py-3 font-medium text-content-muted">Plan</th>
                <th scope="col" className="text-right px-4 py-3 font-medium text-content-muted">Emails</th>
                <th scope="col" className="text-right px-4 py-3 font-medium text-content-muted">Researches</th>
                <th scope="col" className="text-right px-4 py-3 font-medium text-content-muted">Calls</th>
                <th scope="col" className="text-right px-4 py-3 font-medium text-content-muted">Tokens (in+out)</th>
                <th scope="col" className="text-right px-4 py-3 font-medium text-content-muted">AI spend</th>
                <th scope="col" className="text-right px-4 py-3 font-medium text-content-muted">Peak active users</th>
              </tr>
            </thead>
            {/* `tabular-nums` inherits, so one declaration lines up every digit below it. */}
            <tbody className="divide-y divide-brand/10 tabular-nums">
              {summaries.map((s) => (
                <tr key={s.tenantId} className="hover:bg-brand/5">
                  <th scope="row" className="text-left px-4 py-3 font-medium text-content-primary">{s.tenantName}</th>
                  <td className="px-4 py-3"><PlanBadge plan={s.tenantPlan} /></td>
                  <td className="px-4 py-3 text-right text-content-secondary">{s.emails}</td>
                  <td className="px-4 py-3 text-right text-content-secondary">{s.researches}</td>
                  <td className="px-4 py-3 text-right text-content-secondary">{s.calls}</td>
                  <td className="px-4 py-3 text-right text-content-secondary">{formatNumber(s.tokensIn + s.tokensOut)}</td>
                  <td className="px-4 py-3 text-right text-content-secondary">{formatUsd(s.costUsd)}</td>
                  <td className="px-4 py-3 text-right text-content-secondary">{s.activeUsers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {spend && spend.models.length > 0 && (
        <div className="mt-8">
          <h2 className="text-sm font-medium text-content-primary mb-1">Spend by model (30d)</h2>
          <p className="text-xs text-content-faint mb-3">
            Only OpenRouter reports a per-request price. &quot;Priced&quot; counts the events that carried one —
            a low spend against a high event count means most of the traffic ran on a provider that
            reports nothing, not that it was cheap.
          </p>
          <div className="bg-surface-card rounded-xl border border-brand/15 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <caption className="sr-only">Spend by model, last 30 days</caption>
              <thead className="bg-surface-input/60 border-b border-brand/15">
                <tr>
                  <th scope="col" className="text-left px-4 py-3 font-medium text-content-muted">Model</th>
                  <th scope="col" className="text-left px-4 py-3 font-medium text-content-muted">Provider</th>
                  <th scope="col" className="text-right px-4 py-3 font-medium text-content-muted">Events</th>
                  <th scope="col" className="text-right px-4 py-3 font-medium text-content-muted">Priced</th>
                  <th scope="col" className="text-right px-4 py-3 font-medium text-content-muted">Spend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand/10 tabular-nums">
                {spend.models.map((row) => (
                  <tr key={`${row.provider}:${row.model}`} className="hover:bg-brand/5">
                    <th scope="row" className="text-left px-4 py-3 font-mono text-xs font-normal text-content-primary">{row.model}</th>
                    <td className="px-4 py-3 text-content-secondary">{row.provider}</td>
                    <td className="px-4 py-3 text-right text-content-secondary">{formatNumber(row.events)}</td>
                    <td className="px-4 py-3 text-right text-content-secondary">{formatNumber(row.pricedEvents)}</td>
                    <td className="px-4 py-3 text-right text-content-secondary">{formatUsd(row.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
