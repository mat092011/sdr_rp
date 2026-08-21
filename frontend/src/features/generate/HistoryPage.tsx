import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { aiApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { USER_CONTENT_QUERY } from '../../api/queryDefaults';
import { cardClass } from '../../lib/styles';
import { FeedbackBar } from './FeedbackBar';
import type { GeneratedEmailRecord } from '../../types';

type Filter = 'all' | 'liked' | 'disliked' | 'unvoted';

const FILTERS: Filter[] = ['all', 'liked', 'disliked', 'unvoted'];

/**
 * Every draft this seller generated, and the verdict on each.
 *
 * Scoped to the caller — the gateway enforces it, this page just reads what it
 * is given. A shared list of everyone's attempts is neither useful to a seller
 * nor something a colleague agreed to; reviewing across a tenant is what the
 * dataset export is for.
 *
 * The vote bar is the same component the Generate page uses, so a draft can be
 * judged later rather than only in the seconds after it appears — which is when
 * most of them were being ignored.
 */
export function HistoryPage() {
  const { t } = useTranslation('generate');
  const [searchParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>('all');
  // `?id=` opens one draft directly — the target of the sidebar's Generate
  // dropdown (§2.3), which otherwise had nowhere to link to. Seeded once, so
  // collapsing the card afterwards is not undone by the URL still saying `?id=`.
  const [expanded, setExpanded] = useState<string | null>(() => searchParams.get('id'));

  const vote = filter === 'all' ? undefined : filter;
  const { data, isLoading, isError } = useQuery({
    queryKey: qk.generatedEmails(vote),
    queryFn: () => aiApi.generatedEmails({ limit: 50, ...(vote ? { vote } : {}) }),
    ...USER_CONTENT_QUERY,
  });

  const items = data?.items ?? [];

  return (
    <div className="max-w-[min(960px,92%)] mx-auto px-[clamp(1rem,2.5vw,2rem)] py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-content-primary">{t('history.title')}</h1>
        <p className="text-sm text-content-muted mt-1">{t('history.subtitle')}</p>
      </div>

      <div className="flex gap-2 flex-wrap mb-5">
        {FILTERS.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => setFilter(name)}
            aria-pressed={filter === name}
            className="text-xs font-medium px-2.5 py-1 rounded-lg transition-colors"
            style={
              filter === name
                ? {
                    background: 'rgb(var(--brand-rgb) / 0.15)',
                    border: '1px solid rgb(var(--brand-rgb) / 0.35)',
                    color: 'rgb(var(--brand-600-rgb))',
                  }
                : { border: '1px solid rgb(var(--brand-rgb) / 0.15)' }
            }
          >
            {t(`history.filters.${name}`)}
          </button>
        ))}
      </div>

      {isLoading && <p className="text-sm text-content-muted">{t('history.loading')}</p>}
      {isError && <p className="text-sm text-red-300">{t('history.error')}</p>}
      {!isLoading && !isError && items.length === 0 && (
        <p className="text-sm text-content-muted">{t('history.empty')}</p>
      )}

      <div className="space-y-3">
        {items.map((item) => (
          <HistoryRow
            key={item.id}
            item={item}
            expanded={expanded === item.id}
            onToggle={() => setExpanded((current) => (current === item.id ? null : item.id))}
          />
        ))}
      </div>
    </div>
  );
}

function VoteBadge({ liked }: { liked: boolean | null }) {
  const { t } = useTranslation('generate');
  const key = liked === null ? 'unvoted' : liked ? 'liked' : 'disliked';
  const color = liked === null ? 'var(--text-muted)' : liked ? 'var(--ok-rgb)' : 'var(--bad-rgb)';
  return (
    <span
      className="text-xs font-medium px-2 py-0.5 rounded-full"
      style={
        liked === null
          ? { border: '1px solid rgb(var(--brand-rgb) / 0.2)', color: `rgb(${color})` }
          : { background: `rgb(${color} / 0.12)`, border: `1px solid rgb(${color} / 0.3)`, color: `rgb(${color})` }
      }
    >
      {t(`history.badge.${key}`)}
    </span>
  );
}

function HistoryRow({
  item,
  expanded,
  onToggle,
}: {
  item: GeneratedEmailRecord;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { t, i18n } = useTranslation('generate');
  const prospect = [item.prospectName, item.prospectCompany].filter(Boolean).join(' · ');

  return (
    <div className={`${cardClass} rounded-2xl p-5`}>
      <button type="button" onClick={onToggle} className="w-full text-left" aria-expanded={expanded}>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <p className="text-sm font-semibold text-content-primary">
              {prospect || t('history.noProspect')}
            </p>
            <p className="text-xs text-content-faint mt-0.5">
              {t(`history.feature.${item.feature}`)} ·{' '}
              {new Date(item.createdAt).toLocaleString(i18n.language)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {item.correctedEmails && (
              <span
                className="text-xs font-medium px-2 py-0.5 rounded-full"
                style={{ background: 'rgb(var(--brand-rgb) / 0.12)', border: '1px solid rgb(var(--brand-rgb) / 0.3)' }}
              >
                {t('history.badge.corrected')}
              </span>
            )}
            <VoteBadge liked={item.liked} />
          </div>
        </div>
      </button>

      {item.feedbackReason && (
        <p className="text-xs text-content-muted mt-2">{t('history.reason', { reason: item.feedbackReason })}</p>
      )}

      {expanded && (
        <div className="mt-4 space-y-3">
          {item.emails.map((email) => (
            <div key={email.position}>
              {email.subject && (
                <p className="text-sm font-semibold text-content-primary mb-1">{email.subject}</p>
              )}
              <pre className="text-sm text-content-secondary whitespace-pre-wrap font-sans leading-relaxed">
                {email.body}
              </pre>
            </div>
          ))}

          {/* No onRegenerate: the form that produced this is long gone, and a
              regenerate button that silently invented new inputs would be worse
              than none. */}
          <FeedbackBar
            feature={item.feature}
            generationId={item.id}
            emails={item.emails}
            liked={item.liked}
          />
        </div>
      )}
    </div>
  );
}
