import { useTranslation } from 'react-i18next';
import { Button } from './Button';

/**
 * A load that failed, in the place the content would have been — with the way
 * out beside it.
 *
 * Every list on these screens already said "Failed to load …" in a red box, and
 * none of them said what to do next: the only recovery was a full page reload,
 * which also throws away whatever else on the screen had loaded fine. The retry
 * is the query's own `refetch`, so it re-runs exactly the request that failed.
 *
 * `role="alert"` for the same reason as `AuthError`: it can appear after the
 * screen has already been read, and a silent red box is easy to miss.
 */
export function InlineError({ message, onRetry, className = '' }: { message: string; onRetry?: () => void; className?: string }) {
  const { t } = useTranslation('common');
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-card border border-danger-border bg-danger-surface px-4 py-3 ${className}`}
    >
      <p className="text-label text-danger-on">{message}</p>
      {onRetry && (
        <Button variant="danger" size="sm" onClick={onRetry}>
          {t('actions.retry')}
        </Button>
      )}
    </div>
  );
}
