import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { problemReportsApi, type ProblemReport } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY } from '../../../api/queryDefaults';
import { Button, ConfirmDialog, Spinner } from '../../../components/ui';
import { formatDate, formatTime } from '../../../lib/format';
import { useLocale } from '../../../contexts/LocaleContext';

const PAGE_SIZE = 20;

// The four report kinds are peers, so they take the categorical ramp rather than
// status colours — nothing here is a warning or a success.
const CATEGORY_STYLES: Record<string, string> = {
  technical: 'bg-cat-1-surface text-cat-1-on border-cat-1-border',
  ai_behavior: 'bg-cat-2-surface text-cat-2-on border-cat-2-border',
  visual: 'bg-cat-3-surface text-cat-3-on border-cat-3-border',
  language: 'bg-cat-4-surface text-cat-4-on border-cat-4-border',
};

/**
 * Deliberately not `t('categories.…')`, although that key exists and the reporting
 * dialog uses it.
 *
 * `problemReports` is a shared namespace: the same four categories are offered to
 * the person filing the report, in their language, and that half stays translated.
 * This half is the operator's, and Super Admin is English-only, so reading the
 * shared key here would put one German badge in an English screen. The wording is
 * free to diverge for the same reason — what reassures a reporter and what sorts a
 * queue are not the same sentence.
 */
const CATEGORY_LABELS: Record<string, string> = {
  technical: 'Technical / Bug',
  ai_behavior: 'AI response quality',
  visual: 'UI / Visual',
  language: 'Translation / Text',
};

function CategoryBadge({ category }: { category: string }) {
  const cls = CATEGORY_STYLES[category] ?? 'bg-brand/10 text-content-secondary border-brand/20';
  return (
    <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${cls}`}>
      {CATEGORY_LABELS[category] ?? category}
    </span>
  );
}

function ReportRow({ report, onDelete, deleting }: {
  report: ProblemReport;
  onDelete: (id: string) => void;
  deleting: boolean;
}) {
  const { language } = useLocale();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const panelId = `problem-report-${report.id}`;
  // The row's own one-line summary, for the controls that act on it. Trimmed
  // because a description can run for paragraphs and this goes in a button's name.
  const summary =
    report.description.length > 60 ? `${report.description.slice(0, 60)}…` : report.description;

  return (
    <div className="bg-surface-card border border-brand/15 rounded-xl overflow-hidden">
      {/* Hand-rolled rather than `Button`: a full-width disclosure header laying out
          five columns, not a labelled box. What it owes assistive tech is the state
          of the thing it opens. */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-brand/5"
      >
        <CategoryBadge category={report.category} />
        <span className="flex-1 min-w-0 truncate text-sm text-content-primary">
          {report.description}
        </span>
        <span className="hidden sm:block text-xs text-content-faint shrink-0">
          {report.userEmail ?? '—'}
        </span>
        <span className="text-xs text-content-faint shrink-0">
          {formatDate(report.createdAt, language)}
        </span>
        <svg
          className={`w-4 h-4 shrink-0 text-content-muted transition-transform ${open ? 'rotate-180' : ''}`}
          fill="none" viewBox="0 0 24 24" stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div id={panelId} className="border-t border-brand/15 px-4 py-4 space-y-4">
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <dt className="text-content-faint">User</dt>
              <dd className="text-content-secondary wrap-break-word">{report.userName ?? report.userEmail ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-content-faint">Organisation</dt>
              <dd className="text-content-secondary wrap-break-word">{report.tenantName ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-content-faint">Page</dt>
              <dd className="text-content-secondary wrap-break-word">{report.pageUrl ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-content-faint">Submitted</dt>
              <dd className="text-content-secondary">
                {formatDate(report.createdAt, language)} {formatTime(report.createdAt, language)}
              </dd>
            </div>
          </dl>

          <div>
            <p className="text-xs text-content-faint mb-1">Description</p>
            {/* Plain text only — never render report content as HTML. */}
            <p className="text-sm text-content-primary whitespace-pre-wrap wrap-break-word">
              {report.description}
            </p>
          </div>

          <div>
            <p className="text-xs text-content-faint mb-1">Screenshot</p>
            {report.screenshotUrl ? (
              <a href={report.screenshotUrl} target="_blank" rel="noreferrer">
                <img
                  src={report.screenshotUrl}
                  alt={`Screenshot attached to the report: ${summary}`}
                  className="max-h-80 w-auto rounded-lg border border-brand/20"
                />
              </a>
            ) : (
              <p className="text-sm text-content-faint">No screenshot attached.</p>
            )}
          </div>

          <div className="flex justify-end">
            <Button
              variant="danger"
              size="sm"
              onClick={() => setConfirming(true)}
              disabled={deleting}
              aria-label={`Delete the report: ${summary}`}
            >
              Delete
            </Button>
          </div>
        </div>
      )}

      {/* `deleteProblemReport` removes the row and unlinks the screenshot from disk,
          and this is the only control that calls it. It used to fire on the first
          click, in a column of rows, with nothing to undo it. */}
      {confirming && (
        <ConfirmDialog
          title="Delete this report?"
          body={
            report.screenshotUrl
              ? 'The report and its screenshot are deleted for good. There is no undo.'
              : 'The report is deleted for good. There is no undo.'
          }
          confirmLabel="Delete"
          cancelLabel="Cancel"
          isPending={deleting}
          onConfirm={() => {
            onDelete(report.id);
            setConfirming(false);
          }}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}

export function ProblemReportsTab() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: qk.problemReports(page),
    queryFn: () => problemReportsApi.list({ page, limit: PAGE_SIZE }),
    ...ADMIN_LIVE_QUERY,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => problemReportsApi.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['problem-reports'] }),
  });

  const reports = data?.data ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (isLoading) {
    return <div className="flex justify-center py-16"><Spinner /></div>;
  }

  if (reports.length === 0) {
    return <div className="text-center py-16 text-sm text-content-faint">No problem reports yet.</div>;
  }

  return (
    <div className="space-y-3">
      {reports.map((r) => (
        <ReportRow
          key={r.id}
          report={r}
          onDelete={(id) => deleteMutation.mutate(id)}
          deleting={deleteMutation.isPending}
        />
      ))}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-4 pt-4">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
          >
            Previous
          </Button>
          <span className="text-xs text-content-faint">{page} / {totalPages}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
