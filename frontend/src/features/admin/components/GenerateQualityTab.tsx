import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usageApi, type QualityCounts } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY } from '../../../api/queryDefaults';
import { Spinner } from '../../../components/ui';
import { ToggleGroup, ToggleGroupItem } from '../../../components/ui/base';
import { formatNumber } from '../../../lib/format';

const PERIODS = [
  { id: '24h', days: 1, label: '24h' },
  { id: '7d', days: 7, label: '7 days' },
  { id: '30d', days: 30, label: '30 days' },
] as const;

type PeriodId = (typeof PERIODS)[number]['id'];

function isPeriodId(value: string | undefined): value is PeriodId {
  return PERIODS.some((p) => p.id === value);
}

/** A retry rate past this is worth looking at rather than worth noting. */
const RETRY_CONCERN = 0.25;

/**
 * Segmented generation quality.
 *
 * Deliberately has no headline score. A single pass rate mixing sendable cases
 * with deliberately-suppressed ones hides both how good the copy is and whether
 * suppression is working — the earlier evaluation read as 37.5% while passing 9
 * of 10 genuinely eligible cases.
 */
export function GenerateQualityTab() {
  const [period, setPeriod] = useState<PeriodId>('7d');
  const days = PERIODS.find((p) => p.id === period)?.days ?? 7;

  const { data, isLoading, isError } = useQuery({
    queryKey: qk.adminGenerateQuality(days),
    queryFn: () => usageApi.getGenerateQuality(days),
    ...ADMIN_LIVE_QUERY,
  });

  if (isLoading) return <Spinner />;
  if (isError || !data) return <p className="text-sm text-content-muted">Could not load quality metrics.</p>;

  const { summary, trend } = data;
  const pct = (n: number): string => (summary.total === 0 ? '—' : `${Math.round((n / summary.total) * 100)}%`);

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <p className="text-sm text-content-muted max-w-2xl">
          Generation quality by segment. There is no single score on purpose: mixing sendable cases with
          deliberately-suppressed ones hides both how good the copy is and whether suppression is working.
        </p>
        {/* Was three buttons whose active state was `bg-brand-600 text-white` — the brand fill used
            as a surface inside a panel that has no other filled control. The same switcher on the
            Latency tab is this component. */}
        <ToggleGroup
          className="self-start"
          value={[period]}
          onValueChange={(next) => {
            const picked = next[0];
            if (isPeriodId(picked)) setPeriod(picked);
          }}
          aria-label="Quality period"
        >
          {PERIODS.map((p) => (
            <ToggleGroupItem key={p.id} value={p.id}>
              {p.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {/* A truncated window looks identical to a quiet one unless it is stated. */}
      {data.truncated && (
        <p className="text-xs mb-4 px-3 py-2 rounded-lg border border-warning-border bg-warning-surface text-warning-on">
          Showing the most recent {formatNumber(data.rowCount)} generations only — the window is larger
          than the row cap.
        </p>
      )}

      {/* The gate being off is essential context: with it off, suppression counts
          are what WOULD have been blocked, not what was. */}
      {!summary.gateSeen && summary.total > 0 && (
        <p className="text-xs text-content-muted mb-4">
          The admission gate is advisory in this window: suppression counts show what would have been
          blocked, not what was.
        </p>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <Stat label="Generations" value={formatNumber(summary.total)} />
        <Stat label="Suppressed" value={`${formatNumber(summary.suppressed)} (${pct(summary.suppressed)})`} />
        <Stat
          label="From researched signal"
          value={`${formatNumber(summary.signalResolved)} (${pct(summary.signalResolved)})`}
        />
        <Stat
          label="Needed a repair"
          value={`${formatNumber(summary.retried)} (${pct(summary.retried)})`}
          // A retry means the first attempt broke a mechanical rule.
          warnNote={summary.retried > summary.total * RETRY_CONCERN ? 'over one in four' : undefined}
        />
      </div>

      {summary.failedValidation > 0 && (
        <p className="text-xs mb-6 text-warning-on">
          {summary.failedValidation === 1
            ? '1 generation still broke a hard rule after the repair attempt and was withheld.'
            : `${formatNumber(summary.failedValidation)} generations still broke a hard rule after the repair attempt and were withheld.`}
        </p>
      )}

      {/* Seller behaviour, kept visually separate from the pre-production
          metrics above: everything else is the system assessing itself. */}
      {data.feedback.total > 0 && (
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-content-primary mb-2">Seller feedback</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
            <Stat label="Responses" value={formatNumber(data.feedback.total)} />
            <Stat
              label="Used as written"
              value={`${formatNumber(data.feedback.acceptedUnchanged)} (${Math.round(
                (data.feedback.acceptedUnchanged / data.feedback.total) * 100,
              )}%)`}
            />
            <Stat
              label="Mean rewrite"
              value={
                data.feedback.meanEditRatio === null
                  ? '—'
                  : `${Math.round(data.feedback.meanEditRatio * 100)}%`
              }
            />
            {/* The number that says the admission policy is over-suppressing. */}
            <Stat
              label="Kept despite block"
              value={formatNumber(data.feedback.keptDespiteBlockingStatus)}
              warnNote={data.feedback.keptDespiteBlockingStatus > 0 ? 'above zero' : undefined}
            />
          </div>
          <Breakdown title="What sellers did" counts={data.feedback.byAction} total={data.feedback.total} />
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        <Breakdown title="Admission outcome" counts={summary.byAdmissionStatus} total={summary.total} />
        <Breakdown title="Evidence level" counts={summary.byEvidenceLevel} total={summary.total} />
        <Breakdown title="Recipient owns the problem" counts={summary.byOwnerFit} total={summary.total} />
        <Breakdown title="Capability fit" counts={summary.byCapabilityFit} total={summary.total} />
        <Breakdown title="Proof fit" counts={summary.byProofFit} total={summary.total} />
        <Breakdown title="Admission reason" counts={summary.byAdmissionReason} total={summary.total} />
        <Breakdown
          title="Hard violations (copy rejected)"
          counts={summary.hardViolations}
          total={summary.total}
          emptyIsGood
        />
        <Breakdown
          title="Soft violations (recorded only)"
          counts={summary.softViolations}
          total={summary.total}
          emptyIsGood
        />
      </div>

      {/* Half-window comparison, so a regression is visible without a stored
          baseline. Only codes that moved are listed. */}
      {Object.keys(trend.hardViolationDelta).length > 0 && (
        <div className="mt-6">
          <h2 className="text-sm font-semibold text-content-primary mb-2">Violation trend</h2>
          <p className="text-xs text-content-muted mb-2">
            Second half of the window compared with the first. Positive means the violation is becoming
            more frequent.
          </p>
          <ul className="text-xs space-y-1">
            {Object.entries(trend.hardViolationDelta)
              .sort((a, b) => b[1] - a[1])
              .map(([code, delta]) => (
                <li key={code} className="flex justify-between gap-4">
                  <span className="text-content-secondary font-mono">{code}</span>
                  {/* The sign already carries the meaning, so the colour is a second reading of it
                      rather than the only one. */}
                  <span className={delta > 0 ? 'text-warning-on' : 'text-success-on'}>
                    {delta > 0 ? `+${delta}` : delta}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * `warnNote` rather than a bare tone flag: an amber number says "look at this"
 * only if you can see the amber. The note is what a screen reader gets instead,
 * and requiring it as the same prop that turns the colour on is what stops the
 * two drifting apart.
 */
function Stat({ label, value, warnNote }: { label: string; value: string; warnNote?: string }) {
  return (
    <div className="rounded-lg p-3 border border-brand/15">
      <p className="text-xs text-content-faint mb-1">{label}</p>
      <p className={`text-lg font-semibold ${warnNote ? 'text-warning-on' : ''}`}>
        {value}
        {warnNote && <span className="sr-only"> — {warnNote}</span>}
      </p>
    </div>
  );
}

function Breakdown({
  title,
  counts,
  total,
  emptyIsGood,
}: {
  title: string;
  counts: QualityCounts;
  total: number;
  /** For violations, an empty list is the goal rather than missing data. */
  emptyIsGood?: boolean;
}) {
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);

  return (
    <div>
      <h2 className="text-sm font-semibold text-content-primary mb-2">{title}</h2>
      {entries.length === 0 ? (
        // The muted branch used to be `color: rgb(var(--content-muted))`, and there is no
        // `--content-muted` — the variable is `--text-muted`, wrapped by the `content-muted`
        // token. An invalid var makes the whole declaration drop silently, so this line has
        // been rendering in the inherited colour. Reaching past the token layer is how you
        // get a name that does not exist and no error anywhere.
        <p className={`text-xs ${emptyIsGood ? 'text-success-on' : 'text-content-muted'}`}>
          {emptyIsGood ? 'None — good.' : 'No data in this window.'}
        </p>
      ) : (
        <ul className="text-xs space-y-1">
          {entries.map(([key, count]) => (
            <li key={key} className="flex justify-between gap-4">
              <span className="text-content-secondary font-mono">{key}</span>
              <span className="text-content-muted shrink-0">
                {formatNumber(count)}
                {total > 0 ? ` · ${Math.round((count / total) * 100)}%` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
