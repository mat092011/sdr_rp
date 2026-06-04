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
                ? { background: 'rgb(34 197 94 / 0.12)', border: '1px solid rgb(34 197 94 / 0.3)', color: 'rgb(34 197 94)' }
                : { background: 'rgb(var(--warning-rgb, 234 179 8) / 0.12)', border: '1px solid rgb(var(--warning-rgb, 234 179 8) / 0.3)', color: 'rgb(202 138 4)' }
            }
            title={grounded ? t('signal.groundedHint') : t('signal.unverifiedHint')}
          >
            {grounded ? t('signal.grounded') : t('signal.unverified')}
          </span>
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

      <p className="text-sm text-content-secondary leading-relaxed mb-3">{signal.summary}</p>

      <div className="flex items-center justify-between">
        <p className="text-xs text-brand italic">{signal.relevance}</p>
        <span className="text-xs text-content-muted font-medium">
          {t('signal.frameworkLabel', { letter: signal.suggestedFramework, name: frameworkName })}
        </span>
      </div>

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
