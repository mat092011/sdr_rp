import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usageApi, type LatencyRow } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY } from '../../../api/queryDefaults';
import { Spinner } from '../../../components/ui';
import { ToggleGroup, ToggleGroupItem } from '../../../components/ui/base';
import { formatNumber } from '../../../lib/format';

// Maps the period switcher to the `days` window the latency_stats() function expects.
const PERIODS = [
  { id: '24h', days: 1 },
  { id: '7d', days: 7 },
  { id: '30d', days: 30 },
] as const;

type PeriodId = (typeof PERIODS)[number]['id'];

function isPeriodId(value: string | undefined): value is PeriodId {
  return PERIODS.some((p) => p.id === value);
}

// Order metrics by where they sit in the voice loop, then non-voice AI last.
const STAGE_ORDER = ['sttMs', 'llmTtfbMs', 'llmTotalMs', 'ttsTtfbMs', 'aiMs'];

const STAGE_LABELS: Record<string, string> = {
  sttMs: 'STT (transcription)',
  llmTtfbMs: 'LLM first token',
  llmTotalMs: 'LLM full response',
  ttsTtfbMs: 'TTS first byte',
  aiMs: 'Other AI calls',
};

function stageRank(metric: string): number {
  const i = STAGE_ORDER.indexOf(metric);
  return i === -1 ? STAGE_ORDER.length : i;
}

/**
 * p95 thresholds (ms): below warning = fine, between = warning, above danger = danger.
 *
 * The band carries a `note` as well as a colour. Weight alone is what a reader who
 * cannot separate the amber from the body text has to go on, and a screen reader
 * had nothing at all — it read the number and stopped, which is the one row in the
 * table where the number is not the point.
 */
function p95Band(p95: number | null): { className: string; note: string | null } {
  if (p95 === null) return { className: 'text-content-secondary', note: null };
  if (p95 > 5000) return { className: 'text-danger-on font-semibold', note: 'over 5 s' };
  if (p95 > 2000) return { className: 'text-warning-on font-medium', note: 'over 2 s' };
  return { className: 'text-content-secondary', note: null };
}

function fmtMs(v: number | null): string {
  return v === null ? '—' : formatNumber(Math.round(v));
}

export function LatencyTab() {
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
        <p className="text-sm text-content-muted max-w-2xl">
          Server-side timing of AI stages (p50/p95, in ms). Network, mic capture and audio playback
          are not measured.
        </p>
        {/* The same control as the dashboard's activity range, so it is the same
            primitive: one tab stop, arrow keys, and a pressed state Base UI
            announces. Three hand-rolled buttons said which period was chosen in
            colour only. */}
        <ToggleGroup
          className="self-start"
          value={[period]}
          /* Base UI models the value as an array even with `multiple: false`, so
             pressing the pressed item hands back `[]`. Ignored: there is no "no
             period" — the query always needs a window. */
          onValueChange={(next) => {
            const picked = next[0];
            if (isPeriodId(picked)) setPeriod(picked);
          }}
          aria-label="Latency period"
        >
          {PERIODS.map((p) => (
            <ToggleGroupItem key={p.id} value={p.id}>
              {p.id}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner /></div>
      ) : isError ? (
        <div className="text-center py-16 text-sm text-danger-on">Failed to load latency stats.</div>
      ) : rows.length === 0 ? (
        <div className="text-center py-16 text-sm text-content-faint">
          No latency data for this period.
        </div>
      ) : (
        <div className="bg-surface-card rounded-xl border border-brand/15 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-surface-input/60 border-b border-brand/15">
              <tr>
                <th scope="col" className="text-left px-4 py-3 font-medium text-content-muted">Stage</th>
                <th scope="col" className="text-left px-4 py-3 font-medium text-content-muted">Provider</th>
                <th scope="col" className="text-right px-4 py-3 font-medium text-content-muted">p50 (ms)</th>
                <th scope="col" className="text-right px-4 py-3 font-medium text-content-muted">p95 (ms)</th>
                <th scope="col" className="text-right px-4 py-3 font-medium text-content-muted">Samples</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand/10">
              {rows.map((r) => {
                const band = p95Band(r.p95);
                return (
                  <tr key={`${r.event_type}-${r.ai_provider}-${r.metric}`} className="hover:bg-brand/5">
                    <td className="px-4 py-3 font-medium text-content-primary">
                      {STAGE_LABELS[r.metric] ?? r.metric}
                    </td>
                    <td className="px-4 py-3 text-content-secondary">{r.ai_provider}</td>
                    <td className="px-4 py-3 text-right text-content-secondary">{fmtMs(r.p50)}</td>
                    <td className={`px-4 py-3 text-right ${band.className}`}>
                      {fmtMs(r.p95)}
                      {band.note && <span className="sr-only"> — {band.note}</span>}
                    </td>
                    <td className="px-4 py-3 text-right text-content-secondary">{formatNumber(r.n)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
