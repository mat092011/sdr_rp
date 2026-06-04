import { useTranslation } from 'react-i18next';
import type { Signal } from '../../types';
import { Card } from '../../components/ui';
import { STRENGTH_STYLES } from '../../lib/styles';

interface Props {
  signal: Signal;
  onUse?: (signal: Signal) => void;
}

export function SignalCard({ signal, onUse }: Props) {
  const { t } = useTranslation('research');
  const s = STRENGTH_STYLES[signal.strength] ?? STRENGTH_STYLES.medium;
  const strengthLabel = t(`signal.strength.${signal.strength}`);
  const frameworkName = t(`signal.frameworks.${signal.suggestedFramework}`, { defaultValue: signal.suggestedFramework });

  return (
    <Card className="rounded-xl p-4 transition-all">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Signal type tag */}
          <span
            className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium capitalize text-content-muted"
            style={{ background: 'rgb(var(--brand-rgb) / 0.1)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
          >
            {signal.type.replace(/_/g, ' ')}
          </span>

          {/* Strength badge */}
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium"
            style={{ background: s.color, border: `1px solid ${s.border}`, color: s.text }}
          >
            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: s.dot }} />
            {strengthLabel}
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
    </Card>
  );
}
