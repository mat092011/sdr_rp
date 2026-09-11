import { useTranslation } from 'react-i18next';
import type { Signal } from '../../types';
import { Button, Card } from '../../components/ui';
import { STRENGTH_STYLES } from '../../lib/styles';

interface Props {
  signal: Signal;
  onUse?: (signal: Signal) => void;
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function SignalCard({ signal, onUse }: Props) {
  const { t } = useTranslation('research');
  const s = STRENGTH_STYLES[signal.strength] ?? STRENGTH_STYLES.medium;
  const strengthLabel = t(`signal.strength.${signal.strength}`);
  const frameworkName = t(`signal.frameworks.${signal.suggestedFramework}`, { defaultValue: signal.suggestedFramework });
  const sources = signal.sources ?? [];
  // Prefer the server-verified flag; fall back to source presence for runs
  // persisted before verification existed.
  const grounded = signal.verified ?? sources.length > 0;
  const typeLabel = t(`signal.types.${signal.type}`, { defaultValue: signal.type.replace(/_/g, ' ') });

  // Typed metadata is absent on runs created before it was introduced, so every
  // block below is conditional — an older signal renders exactly as it used to.
  const owners = signal.candidateOwners ?? [];
  const workflows = signal.candidateWorkflows ?? [];
  const doesNotProve = signal.doesNotProve ?? [];
  const hasFitInfo = owners.length > 0 || workflows.length > 0 || !!signal.whyNow;
  const metaBits = [
    signal.eventDate,
    signal.sourceQuality && signal.sourceQuality !== 'unknown'
      ? t(`signal.sourceQuality.${signal.sourceQuality}`)
      : null,
  ].filter(Boolean);

  return (
    <Card className="rounded-panel p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Signal type tag */}
          <span className="inline-flex items-center rounded-control border border-brand-border bg-brand-surface px-2 py-0.5 text-caption font-medium capitalize text-content-secondary">
            {typeLabel}
          </span>

          {/* Strength badge */}
          <span
            className="inline-flex items-center gap-1.5 rounded-pill border px-2 py-0.5 text-caption font-medium"
            style={{ background: s.color, borderColor: s.border, color: s.text }}
          >
            <span aria-hidden="true" className="size-1.5 shrink-0 rounded-pill" style={{ background: s.dot }} />
            {strengthLabel}
          </span>

          {/* Grounded vs unverified badge */}
          <span
            className={`inline-flex items-center gap-1 rounded-pill border px-2 py-0.5 text-caption font-medium ${
              grounded ? 'border-success-border bg-success-surface text-success-on' : 'border-warning-border bg-warning-surface text-warning-on'
            }`}
            title={grounded ? t('signal.groundedHint') : t('signal.unverifiedHint')}
          >
            {grounded ? t('signal.grounded') : t('signal.unverified')}
          </span>

          {/* How close the event sits to this buyer's own work. Styled neutrally
              on purpose — it is a fact from Research, not a go/no-go verdict. */}
          {signal.directness && (
            <span
              className="inline-flex items-center rounded-control border border-info-border bg-info-surface px-2 py-0.5 text-caption font-medium text-info-on"
              title={t(`signal.directnessHint.${signal.directness}`)}
            >
              {t(`signal.directness.${signal.directness}`)}
            </span>
          )}
        </div>

        {onUse && (
          // Secondary, not the gradient: a research run lists up to a dozen signals, and a primary
          // button on each one made the list a column of equally loud calls to action.
          <Button variant="secondary" size="sm" onClick={() => onUse(signal)}>
            {t('signal.useInGenerate')}
          </Button>
        )}
      </div>

      <p className="mb-1 max-w-[70ch] text-body leading-relaxed text-content-primary">{signal.summary}</p>

      {metaBits.length > 0 && (
        <p className="mb-2 text-caption text-content-muted">{metaBits.join(' · ')}</p>
      )}

      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-caption text-brand-on">{signal.relevance}</p>
        <span className="text-caption font-medium text-content-muted">
          {t('signal.frameworkLabel', { letter: signal.suggestedFramework, name: frameworkName })}
        </span>
      </div>

      {/* Who would feel this and which work it touches — the fields that decide
          whether this signal is right for the recipient you have in mind. */}
      {hasFitInfo && (
        <dl className="mt-3 space-y-1 border-t border-brand-border pt-3 text-caption">
          {owners.length > 0 && (
            <div className="flex gap-1.5">
              <dt className="shrink-0 text-content-muted">{t('signal.likelyOwners')}</dt>
              <dd className="text-content-secondary">{owners.join(', ')}</dd>
            </div>
          )}
          {workflows.length > 0 && (
            <div className="flex gap-1.5">
              <dt className="shrink-0 text-content-muted">{t('signal.touchesWork')}</dt>
              <dd className="text-content-secondary">{workflows.join(', ')}</dd>
            </div>
          )}
          {signal.whyNow && (
            <div className="flex gap-1.5">
              <dt className="shrink-0 text-content-muted">{t('signal.whyNow')}</dt>
              <dd className="text-content-secondary">{signal.whyNow}</dd>
            </div>
          )}
        </dl>
      )}

      {/* The gap between "this happened" and "they have a problem". Called out
          rather than buried: writing copy that asserts any of these is the most
          common way a grounded signal still produces a bad email. */}
      {doesNotProve.length > 0 && (
        <div className="mt-3 rounded-card border border-warning-border bg-warning-surface px-3 py-2">
          <p className="mb-1 text-caption font-semibold text-warning-on">
            {t('signal.doesNotProve')}
          </p>
          <ul className="list-inside list-disc space-y-0.5 text-caption text-content-secondary">
            {doesNotProve.map((claim, i) => (
              <li key={i}>{claim}</li>
            ))}
          </ul>
        </div>
      )}

      {grounded && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-brand-border pt-3">
          <span className="text-caption font-medium text-content-muted">{t('signal.sourcesLabel')}</span>
          {sources.map((src, i) => (
            <a
              key={i}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              title={src.title}
              className="inline-flex items-center gap-1 rounded-control border border-brand-border bg-brand-surface px-2 py-0.5 text-caption text-brand-on hover:underline"
            >
              <svg className="size-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 010 5.656l-3 3a4 4 0 01-5.656-5.656l1.5-1.5M10.172 13.828a4 4 0 010-5.656l3-3a4 4 0 015.656 5.656l-1.5 1.5" />
              </svg>
              {domainOf(src.url)}
            </a>
          ))}
        </div>
      )}
    </Card>
  );
}
