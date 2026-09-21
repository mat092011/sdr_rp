import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { usageApi, type LatencyRow } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY } from '../../../api/queryDefaults';
import { Spinner } from '../../../components/ui';
import { formatNumber } from '../../../lib/format';

// Maps the period switcher to the `days` window the latency_stats() function expects.
const PERIODS = [
  { id: '24h', days: 1 },
  { id: '7d', days: 7 },
  { id: '30d', days: 30 },
] as const;

type PeriodId = (typeof PERIODS)[number]['id'];

// Order metrics by where they sit in the voice loop, then non-voice AI last.
const STAGE_ORDER = ['sttMs', 'llmTtfbMs', 'llmTotalMs', 'ttsTtfbMs', 'aiMs'];

function stageRank(metric: string): number {
  const i = STAGE_ORDER.indexOf(metric);
  return i === -1 ? STAGE_ORDER.length : i;
}

// p95 thresholds (ms): below warning = fine, between = warning, above danger = danger.
function p95Class(p95: number | null): string {
  if (p95 === null) return 'text-content-secondary';
  if (p95 > 5000) return 'text-danger-on font-semibold';
  if (p95 > 2000) return 'text-warning-on font-medium';
  return 'text-content-secondary';
}

function fmtMs(v: number | null): string {
  return v === null ? '—' : formatNumber(Math.round(v));
}

export function LatencyTab() {
  const { t } = useTranslation('admin');
  const [period, setPeriod] = useState<PeriodId>('7d');
  const days = PERIODS.find((p) => p.id === period)?.days ?? 7;

  const { data, isLoading, isError } = useQuery({
    queryKey: qk.adminLatency(days),
    queryFn: () => usageApi.getLatency(days),
    ...ADMIN_LIVE_QUERY,
  });

  const rows: LatencyRow[] = (data?.rows ?? [])
    .slice()
    .sort((a, b) => stageRank(a.metric) - stageRank(b.metric) || a.event_type.localeCompare(b.event_type));

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <p className="text-sm text-content-muted max-w-2xl">{t('latency.intro')}</p>
        <div className="inline-flex rounded-lg border border-brand/15 overflow-hidden self-start">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              onClick={() => setPeriod(p.id)}
              className={`px-3 py-1.5 text-sm font-medium transition-colors ${period === p.id ? 'bg-brand-600 text-white' : 'text-content-muted hover:text-content-primary hover:bg-brand/5'}`}
            >
              {t(`latency.period.${p.id}`)}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner /></div>
      ) : isError ? (
        <div className="text-center py-16 text-sm text-danger-on">{t('latency.loadError')}</div>
      ) : rows.length === 0 ? (
        <div className="text-center py-16 text-sm text-content-faint">{t('latency.empty')}</div>
      ) : (
        <div className="bg-surface-card rounded-xl border border-brand/15 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-surface-input/60 border-b border-brand/15">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-content-muted">{t('latency.columns.stage')}</th>
                <th className="text-left px-4 py-3 font-medium text-content-muted">{t('latency.columns.provider')}</th>
                <th className="text-right px-4 py-3 font-medium text-content-muted">{t('latency.columns.p50')}</th>
                <th className="text-right px-4 py-3 font-medium text-content-muted">{t('latency.columns.p95')}</th>
                <th className="text-right px-4 py-3 font-medium text-content-muted">{t('latency.columns.samples')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand/10">
              {rows.map((r) => (
                <tr key={`${r.event_type}-${r.ai_provider}-${r.metric}`} className="hover:bg-brand/5">
                  <td className="px-4 py-3 font-medium text-content-primary">
                    {t(`latency.stages.${r.metric}`, { defaultValue: r.metric })}
                  </td>
                  <td className="px-4 py-3 text-content-secondary">{r.ai_provider}</td>
                  <td className="px-4 py-3 text-right text-content-secondary">{fmtMs(r.p50)}</td>
                  <td className={`px-4 py-3 text-right ${p95Class(r.p95)}`}>{fmtMs(r.p95)}</td>
                  <td className="px-4 py-3 text-right text-content-secondary">{formatNumber(r.n)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
