import type { Signal } from '../../types';

interface Props {
  signal: Signal;
  onUse?: (signal: Signal) => void;
}

const STRENGTH_STYLES = {
  strong: {
    badge: 'bg-green-100 text-green-700 border-green-200',
    dot: 'bg-green-500',
    label: 'Strong',
  },
  medium: {
    badge: 'bg-yellow-100 text-yellow-700 border-yellow-200',
    dot: 'bg-yellow-400',
    label: 'Medium',
  },
  weak: {
    badge: 'bg-red-100 text-red-600 border-red-200',
    dot: 'bg-red-400',
    label: 'Weak',
  },
};

const FRAMEWORK_LABELS: Record<string, string> = {
  A: 'Direct Insight',
  B: 'Problem-Agitate-Solve',
  C: 'Social Proof',
  D: '5-Touch Sequence',
};

export function SignalCard({ signal, onUse }: Props) {
  const strengthStyle = STRENGTH_STYLES[signal.strength] ?? STRENGTH_STYLES.medium;

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 hover:shadow-sm transition-shadow">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Signal type tag */}
          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-xs font-medium capitalize">
            {signal.type.replace(/_/g, ' ')}
          </span>

          {/* Strength badge */}
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${strengthStyle.badge}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${strengthStyle.dot}`} />
            {strengthStyle.label}
          </span>
        </div>

        {onUse && (
          <button
            onClick={() => onUse(signal)}
            className="flex-shrink-0 text-xs font-medium px-3 py-1.5 bg-brand-600 text-white rounded-lg hover:bg-brand-700 transition-colors"
          >
            Use in Generate
          </button>
        )}
      </div>

      <p className="text-sm text-gray-800 leading-relaxed mb-3">{signal.summary}</p>

      <div className="flex items-center justify-between">
        <p className="text-xs text-gray-400 italic">{signal.relevance}</p>
        <span className="text-xs text-brand-600 font-medium">
          Framework {signal.suggestedFramework} — {FRAMEWORK_LABELS[signal.suggestedFramework]}
        </span>
      </div>
    </div>
  );
}
