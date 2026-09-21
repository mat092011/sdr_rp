import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { leadApplicationsApi, type LeadApplication, type LeadStatus } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY } from '../../../api/queryDefaults';
import { Spinner } from '../../../components/ui';
import { formatDate, formatTime } from '../../../lib/format';
import { useLocale } from '../../../contexts/LocaleContext';

const PAGE_SIZE = 20;

const STATUSES: LeadStatus[] = ['new', 'contacted', 'qualified', 'won', 'lost'];

// A pipeline, not a scale: `won` is an outcome rather than a success state, and
// `lost` is not a danger. The four live statuses take the categorical ramp and
// `lost` goes neutral, which is what actually distinguishes it in a list.
const STATUS_STYLES: Record<LeadStatus, string> = {
  new: 'bg-cat-3-surface text-cat-3-on border-cat-3-border',
  contacted: 'bg-cat-1-surface text-cat-1-on border-cat-1-border',
  qualified: 'bg-cat-2-surface text-cat-2-on border-cat-2-border',
  won: 'bg-cat-4-surface text-cat-4-on border-cat-4-border',
  lost: 'bg-content-faint/10 text-content-faint border-brand/20',
};

function ApplicationRow({ lead, onStatusChange, saving }: {
  lead: LeadApplication;
  onStatusChange: (id: string, status: LeadStatus) => void;
  saving: boolean;
}) {
  const { t } = useTranslation('admin');
  const { language } = useLocale();
  const [open, setOpen] = useState(false);

  return (
    <div className="bg-surface-card border border-brand/15 rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-brand/5"
      >
        <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium shrink-0 ${STATUS_STYLES[lead.status]}`}>
          {t(`superAdmin.leadApplications.statuses.${lead.status}`)}
        </span>
        <span className="flex-1 min-w-0 truncate text-sm text-content-primary">
          {lead.company} — {lead.fullName}
        </span>
        <span className="hidden sm:block text-xs text-content-faint shrink-0">{lead.teamSize}</span>
        <span className="text-xs text-content-faint shrink-0">
          {formatDate(lead.createdAt, language)}
        </span>
        <svg
          className={`w-4 h-4 shrink-0 text-content-muted transition-transform ${open ? 'rotate-180' : ''}`}
          fill="none" viewBox="0 0 24 24" stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="border-t border-brand/15 px-4 py-4 space-y-4">
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <dt className="text-content-faint">{t('superAdmin.leadApplications.email')}</dt>
              <dd className="text-content-secondary wrap-break-word">
                <a href={`mailto:${lead.email}`} className="hover:underline">{lead.email}</a>
              </dd>
            </div>
            <div>
              <dt className="text-content-faint">{t('superAdmin.leadApplications.phone')}</dt>
              <dd className="text-content-secondary wrap-break-word">{lead.phone ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-content-faint">{t('superAdmin.leadApplications.teamSize')}</dt>
              <dd className="text-content-secondary">{lead.teamSize}</dd>
            </div>
            <div>
              <dt className="text-content-faint">{t('superAdmin.leadApplications.submitted')}</dt>
              <dd className="text-content-secondary">
                {formatDate(lead.createdAt, language)} {formatTime(lead.createdAt, language)}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-content-faint">{t('superAdmin.leadApplications.page')}</dt>
              <dd className="text-content-secondary wrap-break-word">
                {lead.pageUrl ?? '—'}{lead.locale ? ` (${lead.locale})` : ''}
              </dd>
            </div>
          </dl>

          <div>
            <p className="text-xs text-content-faint mb-1">{t('superAdmin.leadApplications.message')}</p>
            {/* Plain text only — this content comes from an anonymous submitter. */}
            <p className="text-sm text-content-primary whitespace-pre-wrap wrap-break-word">
              {lead.message}
            </p>
          </div>

          <div className="flex items-center justify-end gap-2">
            <label htmlFor={`status-${lead.id}`} className="text-xs text-content-faint">
              {t('superAdmin.leadApplications.status')}
            </label>
            <select
              id={`status-${lead.id}`}
              value={lead.status}
              disabled={saving}
              onChange={(e) => onStatusChange(lead.id, e.target.value as LeadStatus)}
              className="px-3 py-1.5 text-xs bg-surface-card text-content-primary border border-brand/20 rounded-lg disabled:opacity-50"
            >
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t(`superAdmin.leadApplications.statuses.${status}`)}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
    </div>
  );
}

export function LeadApplicationsTab() {
  const { t } = useTranslation('admin');
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: qk.leadApplications(page),
    queryFn: () => leadApplicationsApi.list({ page, limit: PAGE_SIZE }),
    ...ADMIN_LIVE_QUERY,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: LeadStatus }) =>
      leadApplicationsApi.updateStatus(id, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['lead-applications'] }),
  });

  const leads = data?.data ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (isLoading) {
    return <div className="flex justify-center py-16"><Spinner /></div>;
  }

  if (leads.length === 0) {
    return (
      <div className="text-center py-16 text-sm text-content-faint">
        {t('superAdmin.leadApplications.empty')}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-content-faint">{t('superAdmin.leadApplications.intro')}</p>

      {leads.map((lead) => (
        <ApplicationRow
          key={lead.id}
          lead={lead}
          onStatusChange={(id, status) => statusMutation.mutate({ id, status })}
          saving={statusMutation.isPending}
        />
      ))}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-4 pt-4">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="px-3 py-1.5 text-xs text-content-muted border border-brand/20 rounded-lg hover:bg-brand/10 disabled:opacity-40"
          >
            {t('superAdmin.leadApplications.prev')}
          </button>
          <span className="text-xs text-content-faint">{page} / {totalPages}</span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="px-3 py-1.5 text-xs text-content-muted border border-brand/20 rounded-lg hover:bg-brand/10 disabled:opacity-40"
          >
            {t('superAdmin.leadApplications.next')}
          </button>
        </div>
      )}
    </div>
  );
}
