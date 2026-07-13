import { useTranslation } from 'react-i18next';
import { cardClass } from '../../../lib/styles';
import type { CoachHint } from '../realtime/useRealtimeCall';

interface CoachHintsPanelProps {
  hints: CoachHint[];
  enabled: boolean;
  onToggle: () => void;
}

export function CoachHintsPanel({ hints, enabled, onToggle }: CoachHintsPanelProps) {
  const { t } = useTranslation('train');
  const newestFirst = [...hints].reverse();

  return (
    <aside className={`${cardClass} rounded-2xl overflow-hidden`}>
      <div
        className="flex items-center justify-between gap-3 px-4 py-3"
        style={{ borderBottom: '1px solid rgb(var(--brand-rgb) / 0.12)' }}
      >
        <h3 className="text-sm font-semibold text-content-primary">{t('session.coach.title')}</h3>
        <button
          type="button"
          onClick={onToggle}
          className="text-xs font-medium text-brand hover:text-content-primary transition-colors"
        >
          {t(enabled ? 'session.coach.hide' : 'session.coach.show')}
        </button>
      </div>
      {enabled && (
        <div className="space-y-3 p-4">
          {newestFirst.length === 0 ? (
            <p className="text-sm text-content-muted">{t('session.coach.empty')}</p>
          ) : newestFirst.map((hint, index) => (
            <div
              key={hint.id}
              className={`rounded-xl border p-3 text-sm ${index === 0 ? 'text-content-primary' : 'text-content-muted opacity-60'}`}
              style={{
                background: index === 0 ? 'rgb(var(--brand-600-rgb) / 0.12)' : 'rgb(var(--surface-page) / 0.35)',
                borderColor: index === 0 ? 'rgb(var(--accent-rgb) / 0.55)' : 'rgb(var(--brand-rgb) / 0.12)',
              }}
            >
              {hint.text}
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
