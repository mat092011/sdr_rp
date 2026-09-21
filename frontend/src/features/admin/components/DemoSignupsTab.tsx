import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { demoApi, type DemoSignupRow, type DemoSignupStatus } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY } from '../../../api/queryDefaults';
import { Spinner, Button } from '../../../components/ui';
import { formatDate, formatTime } from '../../../lib/format';
import { useLocale } from '../../../contexts/LocaleContext';

const PAGE_SIZE = 20;

const STATUSES: DemoSignupStatus[] = [
  'pending',
  'activated',
  'existing_user',
  'exhausted',
  'converted',
  'blocked',
];

const STATUS_LABELS: Record<DemoSignupStatus, string> = {
  pending: 'Code sent',
  activated: 'Active',
  existing_user: 'Existing customer',
  exhausted: 'Used up',
  converted: 'Asked for sales',
  blocked: 'Blocked',
};

/**
 * Semantic state tokens rather than palette classes, so the badges theme with the
 * rest of the panel (`scripts/check-tokens.ts` enforces this).
 *
 * `pending` is the neutral one on purpose: it means nothing has happened yet, and
 * colouring it would put six lit badges on screen with no hierarchy between them.
 */
const STATUS_STYLES: Record<DemoSignupStatus, string> = {
  pending: 'border-brand-border text-content-muted',
  activated: 'bg-info-surface text-info-on border-info-border',
  existing_user: 'bg-brand-surface text-brand-on border-brand-border',
  exhausted: 'bg-warning-surface text-warning-on border-warning-border',
  converted: 'bg-success-surface text-success-on border-success-border',
  blocked: 'bg-danger-surface text-danger-on border-danger-border',
};

/** The three capped features, in the order the quota form shows them. */
const QUOTA_FEATURES = ['calls', 'emails', 'researches'] as const;

const FEATURE_LABELS: Record<(typeof QUOTA_FEATURES)[number], string> = {
  calls: 'Calls',
  emails: 'Emails',
  researches: 'Researches',
};

// Falls back to the stored value rather than an empty cell: the demo form's role list
// can gain an option before this map does, and "sales_ops" tells an operator more than
// a blank does.
const JOB_ROLE_LABELS: Record<string, string> = {
  sdr: 'SDR / BDR',
  ae: 'Account executive',
  sales_manager: 'Sales manager',
  head_of_sales: 'Head of sales',
  founder: 'Founder',
  other: 'Other',
};

function SignupRow({
  signup,
  onStatusChange,
  onGrant,
  saving,
}: {
  signup: DemoSignupRow;
  onStatusChange: (id: string, status: DemoSignupStatus) => void;
  onGrant: (userId: string, grant: Record<string, number>) => void;
  saving: boolean;
}) {
  const { language } = useLocale();
  const [open, setOpen] = useState(false);
  const [grant, setGrant] = useState<Record<string, string>>({});
  const panelId = `demo-signup-${signup.id}`;
  // Every control below repeats across rows — three boxes called "Calls", "Emails",
  // "Researches" and a select called "Status". Whose they are is the row's person, so
  // the controls say so rather than relying on the reader to have kept the header in mind.
  const who = `${signup.company} — ${signup.fullName}`;

  const applyGrant = () => {
    if (!signup.userId) return;
    const patch: Record<string, number> = {};
    for (const feature of QUOTA_FEATURES) {
      const raw = grant[feature];
      if (raw !== undefined && raw !== '') patch[feature] = Number(raw);
    }
    if (Object.keys(patch).length > 0) onGrant(signup.userId, patch);
  };

  return (
    <div className="bg-surface-card border border-brand/15 rounded-xl overflow-hidden">
      {/* Hand-rolled rather than `Button`: this is a full-width disclosure header laying
          out five columns, not a labelled box. What it owes assistive tech is the state
          of the thing it opens, which it now declares. */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-brand/5"
      >
        <span
          className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium shrink-0 ${STATUS_STYLES[signup.status]}`}
        >
          {STATUS_LABELS[signup.status]}
        </span>
        <span className="flex-1 min-w-0 truncate text-sm text-content-primary">{who}</span>
        {/* Usage at a glance: the question this tab exists to answer is "who is
            actually trying it", and a spent quota is what turns a signup into a lead. */}
        <span className="hidden sm:block text-xs text-content-faint shrink-0 tabular-nums">
          {signup.used.calls}/{signup.granted.calls} · {signup.used.emails}/{signup.granted.emails} ·{' '}
          {signup.used.researches}/{signup.granted.researches}
        </span>
        <span className="text-xs text-content-faint shrink-0">
          {formatDate(signup.createdAt, language)}
        </span>
        <svg
          className={`w-4 h-4 shrink-0 text-content-muted transition-transform ${open ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div id={panelId} className="border-t border-brand/15 px-4 py-4 space-y-4">
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <dt className="text-content-faint">Email</dt>
              <dd className="text-content-secondary wrap-break-word">
                <a href={`mailto:${signup.email}`} className="hover:underline">
                  {signup.email}
                </a>
              </dd>
            </div>
            <div>
              <dt className="text-content-faint">Role</dt>
              <dd className="text-content-secondary">
                {JOB_ROLE_LABELS[signup.jobRole] ?? signup.jobRole}
              </dd>
            </div>
            <div>
              <dt className="text-content-faint">Country</dt>
              <dd className="text-content-secondary">
                {signup.country}
                {signup.locale ? ` (${signup.locale})` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-content-faint">Verified</dt>
              <dd className="text-content-secondary">
                {signup.verifiedAt
                  ? `${formatDate(signup.verifiedAt, language)} ${formatTime(signup.verifiedAt, language)}`
                  : '—'}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-content-faint">Source</dt>
              <dd className="text-content-secondary wrap-break-word">
                {signup.utmSource ?? signup.referrer ?? '—'}
                {signup.utmCampaign ? ` / ${signup.utmCampaign}` : ''}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-content-faint">Landing page</dt>
              <dd className="text-content-secondary wrap-break-word">{signup.landingPath ?? '—'}</dd>
            </div>
          </dl>

          {/* The only control in the product that can raise a demo cap. Usage itself
              is counted from usage_events and cannot be edited from anywhere. */}
          {signup.userId ? (
            <div className="space-y-2">
              <p className="text-xs text-content-faint">
                Raise this person&apos;s lifetime allowance. Leave a box empty to keep the current
                value.
                {signup.hasOverride ? ' A custom allowance is already set.' : ''}
              </p>
              <div className="flex flex-wrap items-end gap-3">
                {QUOTA_FEATURES.map((feature) => (
                  <div key={feature}>
                    <label
                      htmlFor={`grant-${feature}-${signup.id}`}
                      className="block text-xs text-content-faint mb-1"
                    >
                      {FEATURE_LABELS[feature]}
                    </label>
                    <input
                      id={`grant-${feature}-${signup.id}`}
                      type="number"
                      min={0}
                      aria-label={`${FEATURE_LABELS[feature]} allowance for ${who}`}
                      placeholder={String(signup.granted[feature])}
                      value={grant[feature] ?? ''}
                      onChange={(e) => setGrant((g) => ({ ...g, [feature]: e.target.value }))}
                      className="w-24 px-2 py-1.5 text-xs bg-surface-card text-content-primary border border-brand/20 rounded-lg"
                    />
                  </div>
                ))}
                <Button variant="secondary" size="sm" onClick={applyGrant} disabled={saving}>
                  Save allowance
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-content-faint">
              This person has not entered their code yet, so there is no account to grant anything
              to.
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            <label htmlFor={`demo-status-${signup.id}`} className="text-xs text-content-faint">
              Status
            </label>
            <select
              id={`demo-status-${signup.id}`}
              value={signup.status}
              disabled={saving}
              aria-label={`Status for ${who}`}
              onChange={(e) => onStatusChange(signup.id, e.target.value as DemoSignupStatus)}
              className="px-3 py-1.5 text-xs bg-surface-card text-content-primary border border-brand/20 rounded-lg disabled:opacity-50"
            >
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Who signed up for the self-serve demo, and what they did with it.
 *
 * This is where the funnel's personal data lives — PostHog deliberately never
 * receives an email or a name, so "which human is this" is answered here and only
 * here (see lib/analytics).
 */
export function DemoSignupsTab() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: qk.demoSignups(page),
    queryFn: () => demoApi.listSignups({ page, limit: PAGE_SIZE }),
    ...ADMIN_LIVE_QUERY,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['demo-signups'] });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: DemoSignupStatus }) =>
      demoApi.updateSignupStatus(id, status),
    onSuccess: invalidate,
  });

  const grantMutation = useMutation({
    mutationFn: ({ userId, grant }: { userId: string; grant: Record<string, number> }) =>
      demoApi.setQuota(userId, grant),
    onSuccess: invalidate,
  });

  const signups = data?.data ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  if (signups.length === 0) {
    return (
      <div className="text-center py-16 text-sm text-content-faint">
        Nobody has registered for the demo yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-content-faint">
        Everyone who registered on the public demo page, with what they have spent of their
        allowance. This is the only place the funnel&apos;s names and emails are shown — analytics
        never receives them.
      </p>

      {signups.map((signup) => (
        <SignupRow
          key={signup.id}
          signup={signup}
          onStatusChange={(id, status) => statusMutation.mutate({ id, status })}
          onGrant={(userId, grant) => grantMutation.mutate({ userId, grant })}
          saving={statusMutation.isPending || grantMutation.isPending}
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
          <span className="text-xs text-content-faint">
            {page} / {totalPages}
          </span>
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
