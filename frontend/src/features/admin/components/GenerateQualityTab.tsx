import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { usageApi, type QualityCounts } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY } from '../../../api/queryDefaults';
import { Spinner } from '../../../components/ui';
import { formatNumber } from '../../../lib/format';

const PERIODS = [
  { id: '24h', days: 1 },
  { id: '7d', days: 7 },
  { id: '30d', days: 30 },
] as const;

type PeriodId = (typeof PERIODS)[number]['id'];

/**
 * Segmented generation quality.
 *
 * Deliberately has no headline score. A single pass rate mixing sendable cases
 * with deliberately-suppressed ones hides both how good the copy is and whether
 * suppression is working — the earlier evaluation read as 37.5% while passing 9
 * of 10 genuinely eligible cases.
 */
export function GenerateQualityTab() {
  const { t } = useTranslation('admin');
  const [period, setPeriod] = useState<PeriodId>('7d');
  const days = PERIODS.find((p) => p.id === period)?.days ?? 7;

  const { data, isLoading, isError } = useQuery({
    queryKey: qk.adminGenerateQuality(days),
    queryFn: () => usageApi.getGenerateQuality(days),
    ...ADMIN_LIVE_QUERY,
  });

  if (isLoading) return <Spinner />;
  if (isError || !data) return <p className="text-sm text-content-muted">{t('generateQuality.error')}</p>;

  const { summary, trend } = data;
  const pct = (n: number): string => (summary.total === 0 ? '—' : `${Math.round((n / summary.total) * 100)}%`);

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <p className="text-sm text-content-muted max-w-2xl">{t('generateQuality.intro')}</p>
        <div className="inline-flex rounded-lg border border-brand/15 overflow-hidden self-start">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              onClick={() => setPeriod(p.id)}
              className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                period === p.id ? 'bg-brand-600 text-white' : 'text-content-muted hover:text-content-primary'
              }`}
            >
              {t(`generateQuality.periods.${p.id}`)}
            </button>
          ))}
        </div>
      </div>

      {/* A truncated window looks identical to a quiet one unless it is stated. */}
      {data.truncated && (
        <p
          className="text-xs mb-4 px-3 py-2 rounded-lg"
          style={{
            background: 'rgb(var(--warn-rgb) / 0.08)',
            border: '1px solid rgb(var(--warn-rgb) / 0.22)',
            color: 'rgb(var(--warn-text))',
          }}
        >
          {t('generateQuality.truncated', { count: data.rowCount })}
        </p>
      )}

      {/* The gate being off is essential context: with it off, suppression counts
          are what WOULD have been blocked, not what was. */}
      {!summary.gateSeen && summary.total > 0 && (
        <p className="text-xs text-content-muted mb-4">{t('generateQuality.advisoryNote')}</p>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <Stat label={t('generateQuality.stats.total')} value={formatNumber(summary.total)} />
        <Stat
          label={t('generateQuality.stats.suppressed')}
          value={`${formatNumber(summary.suppressed)} (${pct(summary.suppressed)})`}
        />
        <Stat
          label={t('generateQuality.stats.grounded')}
          value={`${formatNumber(summary.signalResolved)} (${pct(summary.signalResolved)})`}
        />
        <Stat
          label={t('generateQuality.stats.retried')}
          value={`${formatNumber(summary.retried)} (${pct(summary.retried)})`}
          // A retry means the first attempt broke a mechanical rule.
          tone={summary.retried > summary.total / 4 ? 'warn' : undefined}
        />
      </div>

      {summary.failedValidation > 0 && (
        <p className="text-xs mb-6" style={{ color: 'rgb(var(--warn-text))' }}>
          {t('generateQuality.failedValidation', { count: summary.failedValidation })}
        </p>
      )}

      {/* Seller behaviour, kept visually separate from the pre-production
          metrics above: everything else is the system assessing itself. */}
      {data.feedback.total > 0 && (
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-content-primary mb-2">
            {t('generateQuality.sections.feedback')}
          </h3>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
            <Stat label={t('generateQuality.feedback.responses')} value={formatNumber(data.feedback.total)} />
            <Stat
              label={t('generateQuality.feedback.usedAsIs')}
              value={`${formatNumber(data.feedback.acceptedUnchanged)} (${Math.round(
                (data.feedback.acceptedUnchanged / data.feedback.total) * 100,
              )}%)`}
            />
            <Stat
              label={t('generateQuality.feedback.meanEdit')}
              value={
                data.feedback.meanEditRatio === null
                  ? '—'
                  : `${Math.round(data.feedback.meanEditRatio * 100)}%`
              }
            />
            {/* The number that says the admission policy is over-suppressing. */}
            <Stat
              label={t('generateQuality.feedback.keptDespiteBlock')}
              value={formatNumber(data.feedback.keptDespiteBlockingStatus)}
              tone={data.feedback.keptDespiteBlockingStatus > 0 ? 'warn' : undefined}
            />
          </div>
          <Breakdown
            title={t('generateQuality.feedback.byAction')}
            counts={data.feedback.byAction}
            total={data.feedback.total}
          />
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        <Breakdown title={t('generateQuality.sections.admission')} counts={summary.byAdmissionStatus} total={summary.total} />
        <Breakdown title={t('generateQuality.sections.evidence')} counts={summary.byEvidenceLevel} total={summary.total} />
        <Breakdown title={t('generateQuality.sections.ownerFit')} counts={summary.byOwnerFit} total={summary.total} />
        <Breakdown title={t('generateQuality.sections.capabilityFit')} counts={summary.byCapabilityFit} total={summary.total} />
        <Breakdown title={t('generateQuality.sections.proofFit')} counts={summary.byProofFit} total={summary.total} />
        <Breakdown title={t('generateQuality.sections.reason')} counts={summary.byAdmissionReason} total={summary.total} />
        <Breakdown
          title={t('generateQuality.sections.hardViolations')}
          counts={summary.hardViolations}
          total={summary.total}
          emptyIsGood
        />
        <Breakdown
          title={t('generateQuality.sections.softViolations')}
          counts={summary.softViolations}
          total={summary.total}
          emptyIsGood
        />
      </div>

      {/* Half-window comparison, so a regression is visible without a stored
          baseline. Only codes that moved are listed. */}
      {Object.keys(trend.hardViolationDelta).length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-content-primary mb-2">{t('generateQuality.sections.trend')}</h3>
          <p className="text-xs text-content-muted mb-2">{t('generateQuality.trendHint')}</p>
          <ul className="text-xs space-y-1">
            {Object.entries(trend.hardViolationDelta)
              .sort((a, b) => b[1] - a[1])
              .map(([code, delta]) => (
                <li key={code} className="flex justify-between gap-4">
                  <span className="text-content-secondary font-mono">{code}</span>
                  <span style={{ color: delta > 0 ? 'rgb(var(--warn-text))' : 'rgb(var(--ok-text))' }}>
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

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'warn' }) {
  return (
    <div className="rounded-lg p-3" style={{ border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}>
      <p className="text-xs text-content-faint mb-1">{label}</p>
      <p
        className="text-lg font-semibold"
        style={{ color: tone === 'warn' ? 'rgb(var(--warn-text))' : undefined }}
      >
        {value}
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
  const { t } = useTranslation('admin');
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);

  return (
    <div>
      <h3 className="text-sm font-semibold text-content-primary mb-2">{title}</h3>
      {entries.length === 0 ? (
        <p
          className="text-xs"
          style={emptyIsGood ? { color: 'rgb(var(--ok-text))' } : { color: 'rgb(var(--content-muted))' }}
        >
          {emptyIsGood ? t('generateQuality.none') : t('generateQuality.noData')}
        </p>
      ) : (
        <ul className="text-xs space-y-1">
          {entries.map(([key, count]) => (
            <li key={key} className="flex justify-between gap-4">
              <span className="text-content-secondary font-mono">{key}</span>
              <span className="text-content-muted flex-shrink-0">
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
