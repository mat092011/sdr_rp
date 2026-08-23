import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { aiApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { USER_CONTENT_QUERY } from '../../api/queryDefaults';
import { ToggleGroup, ToggleGroupItem } from '../../components/ui/base';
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
    <div className="mx-auto w-[min(960px,92%)] py-8">
      <div className="mb-5">
        <h1 className="text-heading font-semibold text-content-primary">{t('history.title')}</h1>
        <p className="mt-0.5 text-label text-content-muted">{t('history.subtitle')}</p>
      </div>

      <ToggleGroup
        value={[filter]}
        onValueChange={(next) => {
          const picked = next[0];
          if (FILTERS.includes(picked as Filter)) setFilter(picked as Filter);
        }}
        aria-label={t('history.filterLabel')}
        className="mb-5 flex-wrap"
      >
        {FILTERS.map((name) => (
          <ToggleGroupItem key={name} value={name} className="px-2.5 py-1 text-caption">
            {t(`history.filters.${name}`)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {isLoading && <p className="text-label text-content-muted">{t('history.loading')}</p>}
      {isError && (
        <p className="rounded-card border border-danger-border bg-danger-surface px-4 py-3 text-label text-danger-on">
          {t('history.error')}
        </p>
      )}
      {!isLoading && !isError && items.length === 0 && (
        <p className="text-label text-content-muted">{t('history.empty')}</p>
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

/**
 * Spelled out per verdict rather than built from a `${state}` template. Tailwind scans source text
 * and never sees an interpolated class, so the templated form compiles to no rule at all and the
 * badge renders unstyled — the same trap `/primitives` documents.
 */
const VOTE_CLASS = {
  liked: 'border-success-border bg-success-surface text-success-on',
  disliked: 'border-danger-border bg-danger-surface text-danger-on',
  unvoted: 'border-brand-border text-content-muted',
} as const;

function VoteBadge({ liked }: { liked: boolean | null }) {
  const { t } = useTranslation('generate');
  const key = liked === null ? 'unvoted' : liked ? 'liked' : 'disliked';
  return (
    <span className={`rounded-pill border px-2 py-0.5 text-caption font-medium ${VOTE_CLASS[key]}`}>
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
  // A2 asks for the subject line in the row. It is what tells two drafts to the same prospect apart,
  // and it was only visible after expanding — which is the one thing the row is meant to save you.
  const subject = item.emails.find((email) => email.subject)?.subject;

  return (
    <div className="rounded-panel border border-brand-border bg-surface-card/60 p-5 backdrop-blur-card">
      <button type="button" onClick={onToggle} className="w-full text-left" aria-expanded={expanded}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-label font-semibold text-content-primary">
              {prospect || t('history.noProspect')}
            </p>
            {subject && (
              <p className="mt-0.5 truncate text-label text-content-secondary">{subject}</p>
            )}
            <p className="mt-0.5 text-caption text-content-muted">
              {t(`history.feature.${item.feature}`)} ·{' '}
              {new Date(item.createdAt).toLocaleString(i18n.language)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {item.correctedEmails && (
              <span className="rounded-pill border border-brand-border bg-brand-surface px-2 py-0.5 text-caption font-medium text-brand-on">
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
