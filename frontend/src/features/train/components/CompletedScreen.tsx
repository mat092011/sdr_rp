import { useTranslation } from 'react-i18next';
import { gradientBtnStyle } from '../../../lib/styles';

interface CompletedScreenProps {
  turnCount: number;
  warmthScore: number;
  onNewCall: () => void;
  onViewReport: () => void;
  // A call the rep never spoke in has nothing to coach; hide the report CTA instead of
  // sending the user into a guaranteed "not enough conversation" screen.
  canViewReport: boolean;
}

export function CompletedScreen({ turnCount, warmthScore, onNewCall, onViewReport, canViewReport }: CompletedScreenProps) {
  const { t } = useTranslation('train');

  return (
    <div className="max-w-lg mx-auto px-4 py-16 text-center">
      <div
        className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
        style={{ background: 'rgb(var(--ok-rgb) / 0.15)', border: '1px solid rgb(var(--ok-rgb) / 0.3)' }}
      >
        <svg className="w-8 h-8 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
        </svg>
      </div>
      <h2 className="text-xl font-bold text-content-primary mb-2">{t('completed.title')}</h2>
      <p className="text-sm text-content-muted mb-6">
        {t('completed.summary', { count: turnCount, score: warmthScore.toFixed(1) })}
      </p>
      {!canViewReport && (
        <p className="text-sm text-content-muted mb-6">{t('completed.nothingToReport')}</p>
      )}
      <div className="flex gap-3 justify-center">
        <button
          onClick={onNewCall}
          className="px-4 py-2 text-sm font-medium text-content-muted rounded-lg transition-all"
          style={{ background: 'rgb(var(--brand-rgb) / 0.1)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
        >
          {t('completed.newCall')}
        </button>
        {canViewReport && (
          <button
            onClick={onViewReport}
            className="px-4 py-2 text-sm font-medium text-white rounded-lg transition-all"
            style={gradientBtnStyle}
          >
            {t('completed.viewReport')}
          </button>
        )}
      </div>
    </div>
  );
}
