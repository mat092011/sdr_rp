import { useTranslation } from 'react-i18next';
import type { Signal } from '../../types';
import { Card } from '../../components/ui';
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
    <Card className="rounded-xl p-4 transition-all">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Signal type tag */}
          <span
            className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium capitalize text-content-muted"
            style={{ background: 'rgb(var(--brand-rgb) / 0.1)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
          >
            {typeLabel}
          </span>

          {/* Strength badge */}
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium"
            style={{ background: s.color, border: `1px solid ${s.border}`, color: s.text }}
          >
            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: s.dot }} />
            {strengthLabel}
          </span>

          {/* Grounded vs unverified badge */}
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium"
            style={
              grounded
                ? { background: 'rgb(var(--ok-rgb) / 0.12)', border: '1px solid rgb(var(--ok-rgb) / 0.3)', color: 'rgb(var(--ok-text))' }
                : { background: 'rgb(var(--warn-rgb) / 0.12)', border: '1px solid rgb(var(--warn-rgb) / 0.3)', color: 'rgb(var(--warn-text))' }
            }
            title={grounded ? t('signal.groundedHint') : t('signal.unverifiedHint')}
          >
            {grounded ? t('signal.grounded') : t('signal.unverified')}
          </span>

          {/* How close the event sits to this buyer's own work. Styled neutrally
              on purpose — it is a fact from Research, not a go/no-go verdict. */}
          {signal.directness && (
            <span
              className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium"
              style={{
                background: 'rgb(var(--info-rgb) / 0.1)',
                border: '1px solid rgb(var(--info-rgb) / 0.25)',
                color: 'rgb(var(--info-text))',
              }}
              title={t(`signal.directnessHint.${signal.directness}`)}
            >
              {t(`signal.directness.${signal.directness}`)}
            </span>
          )}
        </div>

        {onUse && (
          <button
            onClick={() => onUse(signal)}
            className="flex-shrink-0 text-xs font-medium px-3 py-1.5 text-white rounded-lg transition-all"
            style={{
              background: 'var(--brand-gradient)',
              boxShadow: '0 2px 10px rgb(var(--brand-600-rgb) / 0.3)',
            }}
          >
            {t('signal.useInGenerate')}
          </button>
        )}
      </div>

      <p className="text-sm text-content-secondary leading-relaxed mb-1">{signal.summary}</p>

      {metaBits.length > 0 && (
        <p className="text-xs text-content-faint mb-2">{metaBits.join(' · ')}</p>
      )}

      <div className="flex items-center justify-between">
        <p className="text-xs text-brand italic">{signal.relevance}</p>
        <span className="text-xs text-content-muted font-medium">
          {t('signal.frameworkLabel', { letter: signal.suggestedFramework, name: frameworkName })}
        </span>
      </div>

      {/* Who would feel this and which work it touches — the fields that decide
          whether this signal is right for the recipient you have in mind. */}
      {hasFitInfo && (
        <dl className="mt-3 pt-3 space-y-1 text-xs" style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.12)' }}>
          {owners.length > 0 && (
            <div className="flex gap-1.5">
              <dt className="text-content-faint flex-shrink-0">{t('signal.likelyOwners')}</dt>
              <dd className="text-content-secondary">{owners.join(', ')}</dd>
            </div>
          )}
          {workflows.length > 0 && (
            <div className="flex gap-1.5">
              <dt className="text-content-faint flex-shrink-0">{t('signal.touchesWork')}</dt>
              <dd className="text-content-secondary">{workflows.join(', ')}</dd>
            </div>
          )}
          {signal.whyNow && (
            <div className="flex gap-1.5">
              <dt className="text-content-faint flex-shrink-0">{t('signal.whyNow')}</dt>
              <dd className="text-content-secondary">{signal.whyNow}</dd>
            </div>
          )}
        </dl>
      )}

      {/* The gap between "this happened" and "they have a problem". Called out
          rather than buried: writing copy that asserts any of these is the most
          common way a grounded signal still produces a bad email. */}
      {doesNotProve.length > 0 && (
        <div
          className="mt-3 px-3 py-2 rounded-lg"
          style={{ background: 'rgb(var(--warn-rgb) / 0.08)', border: '1px solid rgb(var(--warn-rgb) / 0.22)' }}
        >
          <p className="text-xs font-medium mb-1" style={{ color: 'rgb(var(--warn-text))' }}>
            {t('signal.doesNotProve')}
          </p>
          <ul className="text-xs text-content-secondary space-y-0.5 list-disc list-inside">
            {doesNotProve.map((claim, i) => (
              <li key={i}>{claim}</li>
            ))}
          </ul>
        </div>
      )}

      {grounded && (
        <div className="mt-3 pt-3 flex flex-wrap items-center gap-2" style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.12)' }}>
          <span className="text-xs text-content-faint font-medium">{t('signal.sourcesLabel')}</span>
          {sources.map((src, i) => (
            <a
              key={i}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              title={src.title}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs text-brand hover:underline"
              style={{ background: 'rgb(var(--brand-rgb) / 0.08)', border: '1px solid rgb(var(--brand-rgb) / 0.18)' }}
            >
              <svg className="w-3 h-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
