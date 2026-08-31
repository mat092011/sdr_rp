import { useTranslation } from 'react-i18next';
import { Spinner } from '../../components/ui';
import type { ActionCardEntry } from './store';

export function ActionCard({ action }: { action: ActionCardEntry }) {
  const { t } = useTranslation('assistant');
  const icon = action.state === 'pending'
    ? <Spinner size="sm" />
    : action.state === 'success'
      ? <svg className="h-5 w-5" style={{ color: 'rgb(var(--ok-text))' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m5 12 4 4L19 6" /></svg>
      : <svg className="h-5 w-5" style={{ color: 'rgb(var(--bad-text))' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path strokeLinecap="round" d="m6 6 12 12M18 6 6 18" /></svg>;

  return (
    <div className="rounded-xl px-4 py-3 backdrop-blur-sm" style={{ background: 'rgb(var(--surface-card) / 0.7)', border: '1px solid rgb(var(--brand-rgb) / 0.15)', animation: 'fadeInUp var(--dur-base) var(--ease-out-expo) both' }}>
      <div className="flex items-center gap-3">
        {icon}
        <span className="text-sm font-medium text-content-primary">{t(`actions.${action.toolName}`, { defaultValue: action.toolName })}</span>
      </div>
      {action.detail && <p className="mt-2 text-xs text-content-muted">{action.detail}</p>}
    </div>
  );
}
