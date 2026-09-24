import { useState, useEffect, useId } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { campaignApi } from '../../api/gateway';
import type { Campaign, CampaignContext, CampaignOutcome } from '../../types';
import { ContextField } from './components/ContextField';
import { ReadinessPanel } from './components/ReadinessPanel';
import { TagsField } from './components/TagsField';
import { StatusBadge } from './components/StatusBadge';
import { OutcomeBadge } from './components/OutcomeBadge';
import { Button, buttonClass, ConfirmDialog, InlineError, Modal, PageHeader, Spinner } from '../../components/ui';
import { inputClass } from '../../lib/styles';
import { formatDate } from '../../lib/format';
import { Collapsible, RadioGroup } from '../../components/ui/base';
import { CallReportRow } from '../report/components/CallReportRow';
import { ApolloImportPanel } from './components/ApolloImportPanel';

export function CampaignDetailPage() {
  const { t, i18n } = useTranslation(['campaigns', 'common']);
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [editMode, setEditMode] = useState(false);
  const [localCtx, setLocalCtx] = useState<CampaignContext | null>(null);
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [researchDeleteTarget, setResearchDeleteTarget] = useState<string | null>(null);

  const { data: campaign, isLoading, isError } = useQuery<Campaign>({
    queryKey: ['campaign', id],
    queryFn: () => campaignApi.get(id!),
    enabled: !!id,
  });

  const { data: research = [] } = useQuery({
    queryKey: ['campaign-research', id],
    queryFn: () => campaignApi.getResearch(id!),
    enabled: !!id,
  });

  const { data: reportsPage } = useQuery({
    queryKey: ['campaign-reports', id],
    queryFn: () => campaignApi.getReports(id!, { limit: 20 }),
    enabled: !!id,
  });

  const { data: emails = [] } = useQuery({
    queryKey: ['campaign-emails', id],
    queryFn: () => campaignApi.getEmails(id!),
    enabled: !!id,
  });

  useEffect(() => {
    if (campaign && !localCtx) setLocalCtx(campaign.context);
  }, [campaign, localCtx]);

  const saveMutation = useMutation({
    mutationFn: () => campaignApi.update(id!, { context: localCtx ?? undefined }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['campaign', id] });
      setEditMode(false);
    },
  });

  const completeMutation = useMutation({
    mutationFn: (data: { outcome: CampaignOutcome; comment: string }) => campaignApi.complete(id!, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['campaign', id] });
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      setCloseModalOpen(false);
    },
  });

  const notesMutation = useMutation({
    mutationFn: (userNotes: string) =>
      campaignApi.update(id!, { context: { ...campaign!.context, userNotes } }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['campaign', id] }),
  });

  const deleteResearchMutation = useMutation({
    mutationFn: (entryId: string) => campaignApi.deleteResearch(id!, entryId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['campaign-research', id] });
      setResearchDeleteTarget(null);
    },
  });

  const reopenMutation = useMutation({
    mutationFn: () => campaignApi.reopen(id!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['campaign', id] });
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
    },
  });

  // A failed or empty fetch used to fall into this same branch, so a deleted campaign — or a stale
  // link from the sidebar — showed "Loading campaigns…" forever with no way off the page.
  if (isError || (!isLoading && !campaign)) {
    return (
      <div className="mx-auto w-[min(48rem,92%)] py-16">
        <div className="flex flex-col items-center gap-3 rounded-panel border border-dashed border-brand-border px-4 py-14 text-center">
          <h1 className="text-heading font-semibold text-content-primary">{t('detail.notFound')}</h1>
          <p className="max-w-[45ch] text-label text-content-muted">{t('detail.notFoundBody')}</p>
          <Link to="/campaigns" className={buttonClass({ variant: 'secondary', size: 'sm', className: 'mt-2' })}>
            {t('detail.backToCampaigns')}
          </Link>
        </div>
      </div>
    );
  }

  if (isLoading || !campaign) {
    return (
      <div role="status" className="flex items-center justify-center gap-3 py-24 text-label text-content-muted">
        <Spinner size="sm" className="size-4" />
        {t('loading')}
      </div>
    );
  }

  const ctx = localCtx ?? campaign.context;
  const reports = reportsPage?.data ?? [];

  const callsCount = reportsPage?.total ?? 0;
  const emailsCount = emails.length;
  const latestGrade = reports[0]?.grade ?? null;

  const updateCtx = (patch: Partial<CampaignContext>) =>
    setLocalCtx((prev) => ({ ...(prev ?? campaign.context), ...patch }));

  const updateIcp = (patch: Partial<CampaignContext['icp']>) =>
    setLocalCtx((prev) => ({
      ...(prev ?? campaign.context),
      icp: { ...(prev ?? campaign.context).icp, ...patch },
    }));

  const isCompleted = campaign.status === 'completed';
  const primaryResearch = research.find((r) => r.isPrimary) ?? research[0];

  return (
    <div className="mx-auto w-[min(48rem,92%)] py-8">
      <PageHeader
        className="mb-6"
        back={{ to: '/campaigns', label: t('detail.backToCampaigns') }}
        meta={
          <>
            <StatusBadge status={campaign.status} />
            {campaign.outcome && <OutcomeBadge outcome={campaign.outcome} />}
          </>
        }
        title={campaign.name}
        description={campaign.goal || undefined}
        actions={
          <>
            {!isCompleted ? (
              <Button variant="secondary" size="sm" onClick={() => setCloseModalOpen(true)}>
                {t('detail.markComplete')}
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => reopenMutation.mutate()}
                disabled={reopenMutation.isPending}
                aria-busy={reopenMutation.isPending}
              >
                {reopenMutation.isPending ? t('detail.reopening') : t('detail.reopen')}
              </Button>
            )}
            <Link to={`/campaigns/${id}/chat`} className={buttonClass({ variant: 'secondary', size: 'sm' })}>
              {t('detail.viewChat')}
            </Link>
          </>
        }
      />

      {/* Closed campaign outcome summary */}
      {isCompleted && campaign.closeComment && (
        <section className="mb-6 rounded-card border border-info-border bg-info-surface p-4">
          <h2 className="mb-1 text-label font-semibold text-info-on">{t('detail.closedSummary')}</h2>
          <p className="whitespace-pre-wrap text-label text-content-secondary">{campaign.closeComment}</p>
        </section>
      )}

      {/*
        The gradient "Talk to AI" hero used to sit here — a fourth call to action, larger than the
        three below it, pointing at the same screen as the chat button in the header. A6 asks for
        three entry points and for the page to be calmer; this was the loudest thing on it and the
        only duplicated one.
      */}

      {/* Mini-dashboard */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-6">
        <MiniTile label={t('detail.miniDashboard.calls')} value={String(callsCount)} />
        <MiniTile label={t('detail.miniDashboard.emails')} value={String(emailsCount)} />
        <MiniTile label={t('detail.miniDashboard.latestGrade')} value={latestGrade ?? t('detail.miniDashboard.none')} />
      </div>

      {/* Action buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8">
        <ActionTile
          to={`/research?campaignId=${id}`}
          tone="brand"
          label={t('detail.findProspects')}
          subtitle={t('detail.findProspectsSubtitle')}
          icon={
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          }
        />
        <ActionTile
          to={`/train?campaignId=${id}`}
          tone="success"
          label={t('detail.practice')}
          subtitle={t('detail.practiceSubtitle')}
          icon={
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
          }
        />
        <ActionTile
          to={`/generate?campaignId=${id}`}
          tone="warning"
          label={t('detail.generateEmail')}
          subtitle={t('detail.generateEmailSubtitle')}
          icon={
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          }
        />
      </div>

      {/* Research panel */}
      <Section title={t('detail.research.title')} count={research.length}>
        {primaryResearch ? (
          <div className="space-y-3">
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="rounded-pill bg-info-surface px-2 py-0.5 text-caption font-medium text-info-on">
                  {t('detail.research.primary')}
                </span>
                <span className="text-label font-medium text-content-primary">{primaryResearch.targetCompany}</span>
                <time dateTime={primaryResearch.createdAt} className="ml-auto text-caption text-content-muted tabular-nums">
                  {formatDate(primaryResearch.createdAt, i18n.language, { day: 'numeric', month: 'short', year: 'numeric' })}
                </time>
              </div>
              {primaryResearch.overview && (
                <p className="mt-2 max-w-[70ch] text-label leading-relaxed text-content-secondary">{primaryResearch.overview}</p>
              )}
              {primaryResearch.signals.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {primaryResearch.signals.slice(0, 5).map((s, i) => (
                    <li key={i} className="flex gap-2.5 text-caption text-content-muted">
                      <span aria-hidden="true" className="mt-[0.45em] size-1.5 shrink-0 rounded-pill bg-brand/50" />
                      <span className="line-clamp-2">{(s as { summary?: string }).summary ?? JSON.stringify(s)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {research.length > 1 && (
              <details className="group text-label text-content-muted">
                <summary className="inline-flex cursor-pointer items-center gap-1.5 rounded-control hover:text-content-primary">
                  <svg className="size-3.5 transition-transform duration-(--dur-base) group-open:rotate-90" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                  {t('detail.research.history')} ({research.length - 1})
                </summary>
                <ul className="mt-2 divide-y divide-brand-border rounded-card border border-brand-border">
                  {research.filter((r) => !r.isPrimary).map((r) => (
                    <li key={r.id} className="flex items-center gap-2 px-3 py-2">
                      <span className="min-w-0 flex-1 truncate text-caption">
                        <span className="text-content-primary">{r.targetCompany}</span>
                        {' · '}
                        {formatDate(r.createdAt, i18n.language, { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                      {r.researchRunId && (
                        <Link
                          to={`/research?runId=${r.researchRunId}&campaignId=${id}`}
                          className={buttonClass({ variant: 'quiet', size: 'sm' })}
                        >
                          {t('detail.research.viewFull')}
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => setResearchDeleteTarget(r.id)}
                        aria-label={`${t('detail.research.deleteEntry')}: ${r.targetCompany}`}
                        title={t('detail.research.deleteEntry')}
                        className="flex size-8 shrink-0 items-center justify-center rounded-control text-content-muted transition-colors hover:bg-danger-surface hover:text-danger-on pointer-coarse:size-11"
                      >
                        <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {primaryResearch.researchRunId && (
                <Link
                  to={`/research?runId=${primaryResearch.researchRunId}&campaignId=${id}`}
                  className={buttonClass({ variant: 'secondary', size: 'sm' })}
                >
                  {t('detail.research.viewFull')}
                </Link>
              )}
              <Link to={`/research?campaignId=${id}`} className={buttonClass({ variant: 'quiet', size: 'sm' })}>
                {t('detail.research.refresh')}
              </Link>
            </div>
          </div>
        ) : (
          <p className="text-label text-content-muted">{t('detail.research.noEntries')}</p>
        )}
      </Section>

      {/* Apollo lead import */}
      {/* No count: the panel is an importer, not a list of things. Closed by default so it
          does not sit open above the calls and emails it exists to feed. */}
      <Section title={t('detail.apollo.title')} count={0}>
        <ApolloImportPanel campaign={campaign} />
      </Section>

      {/* Calls list */}
      <Section title={t('detail.calls.title')} count={reports.length}>
        {reports.length === 0 ? (
          <p className="text-label text-content-muted">{t('detail.calls.empty')}</p>
        ) : (
          <ul className="-mx-5 -mb-5 divide-y divide-brand-border border-t border-brand-border">
            {reports.map((r) => (
              <li key={r.id}>
                <CallReportRow report={r} showCampaign={false} />
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* Emails list */}
      <Section title={t('detail.emails.title')} count={emails.length}>
        {emails.length === 0 ? (
          <p className="text-label text-content-muted">{t('detail.emails.empty')}</p>
        ) : (
          <div className="space-y-3">
            {emails.map((e) => (
              <article key={e.id} className="rounded-card border border-brand-border bg-surface-page/40 p-4">
                <div className="mb-2 min-w-0">
                  <h3 className="truncate text-label font-semibold text-content-primary">
                    {[e.prospectName, e.prospectCompany].filter(Boolean).join(' · ') || e.prospectCompany || '—'}
                  </h3>
                  <p className="text-caption text-content-muted">
                    {t('detail.emails.framework')} {e.framework ?? '—'} ·{' '}
                    {formatDate(e.createdAt, i18n.language, { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                </div>
                <p className="max-w-[70ch] whitespace-pre-wrap text-label leading-relaxed text-content-secondary">{e.content}</p>
              </article>
            ))}
          </div>
        )}
      </Section>

      {/* User notes — free-form, always editable; also fed to the AI as context */}
      <NotesSection
        key={campaign.updatedAt}
        initialNotes={campaign.context.userNotes ?? ''}
        onSave={(notes) => notesMutation.mutate(notes)}
        isSaving={notesMutation.isPending}
      />

      {/* Campaign brief — single source of truth (read = grouped sections, edit = form) */}
      <section className="mb-3 rounded-panel border border-brand-border bg-surface-card/60 p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-label font-semibold text-content-primary">{t('detail.campaignBrief')}</h2>
          {!editMode ? (
            <Button variant="secondary" size="sm" onClick={() => { setLocalCtx(campaign.context); setEditMode(true); }}>
              {t('detail.edit')}
            </Button>
          ) : (
            <div className="flex gap-2">
              <Button variant="quiet" size="sm" onClick={() => { setLocalCtx(null); setEditMode(false); }}>
                {t('cancel')}
              </Button>
              <Button size="sm" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} aria-busy={saveMutation.isPending}>
                {saveMutation.isPending ? t('detail.saving') : t('detail.save')}
              </Button>
            </div>
          )}
        </div>
        {saveMutation.isError && (
          <InlineError className="mb-4" message={t('common:errors.failedToSave')} onRetry={() => saveMutation.mutate()} />
        )}

        {/* Whether this context is enough for Generate, and which gap first.
            Sits above the fields so it is read before they are edited. */}
        {!editMode && <ReadinessPanel campaignId={campaign.id} />}

        {editMode ? (
          <div className="space-y-4">
            <ContextField label={t('detail.brief.fields.productName')} value={ctx.productName ?? ''} onChange={(v) => updateCtx({ productName: v })} />
            <ContextField label={t('detail.brief.fields.productDescription')} value={ctx.productDescription ?? ''} onChange={(v) => updateCtx({ productDescription: v })} />
            <TagsField label={t('detail.brief.fields.capabilities')} tags={ctx.productCapabilities} onChange={(v) => updateCtx({ productCapabilities: v })} />
            <TagsField label={t('detail.brief.fields.painPoints')} tags={ctx.painPoints} onChange={(v) => updateCtx({ painPoints: v })} />
            <ContextField label={t('detail.brief.fields.acv')} value={ctx.averageContractValue ?? ''} onChange={(v) => updateCtx({ averageContractValue: v })} />
            <ContextField label={t('detail.brief.fields.dealCycle')} value={ctx.dealCycleLength ?? ''} onChange={(v) => updateCtx({ dealCycleLength: v })} />
            <TagsField label={t('detail.brief.fields.industries')} tags={ctx.icp.industries} onChange={(v) => updateIcp({ industries: v })} />
            <TagsField label={t('detail.brief.fields.companySizes')} tags={ctx.icp.companySizes} onChange={(v) => updateIcp({ companySizes: v })} />
            <TagsField label={t('detail.brief.fields.titles')} tags={ctx.icp.titles} onChange={(v) => updateIcp({ titles: v })} />
            <TagsField label={t('detail.brief.fields.geographies')} tags={ctx.icp.geographies} onChange={(v) => updateIcp({ geographies: v })} />
            <ContextField label={t('detail.brief.fields.bestPractices')} value={ctx.bestPractices ?? ''} onChange={(v) => updateCtx({ bestPractices: v })} />
            <TagsField label={t('detail.brief.fields.objections')} tags={ctx.commonObjections} onChange={(v) => updateCtx({ commonObjections: v })} />
            <ContextField label={t('detail.brief.fields.competition')} value={ctx.competitiveLandscape ?? ''} onChange={(v) => updateCtx({ competitiveLandscape: v })} />
            <ContextField label={t('detail.brief.fields.tone')} value={ctx.toneStyle ?? ''} onChange={(v) => updateCtx({ toneStyle: v })} />
          </div>
        ) : (
          <BriefView campaign={campaign} ctx={ctx} />
        )}
      </section>

      {closeModalOpen && (
        <CloseCampaignModal
          onCancel={() => setCloseModalOpen(false)}
          onConfirm={(outcome, comment) => completeMutation.mutate({ outcome, comment })}
          isPending={completeMutation.isPending}
        />
      )}

      {researchDeleteTarget && (
        <ConfirmDialog
          title={t('detail.research.deleteConfirm.title')}
          body={t('detail.research.deleteConfirm.body')}
          confirmLabel={t('detail.research.deleteConfirm.confirm')}
          cancelLabel={t('detail.research.deleteConfirm.cancel')}
          isPending={deleteResearchMutation.isPending}
          onConfirm={() => deleteResearchMutation.mutate(researchDeleteTarget)}
          onCancel={() => setResearchDeleteTarget(null)}
        />
      )}
    </div>
  );
}

function NotesSection({
  initialNotes,
  onSave,
  isSaving,
}: {
  initialNotes: string;
  onSave: (notes: string) => void;
  isSaving: boolean;
}) {
  const { t } = useTranslation('campaigns');
  const [notes, setNotes] = useState(initialNotes);
  const headingId = useId();
  const dirty = notes !== initialNotes;

  return (
    <section className="mb-3 rounded-panel border border-brand-border bg-surface-card/60 p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={headingId} className="text-label font-semibold text-content-primary">{t('detail.notes.title')}</h2>
        {/* Only shown once there is something to save: a disabled filled button beside an empty
            box was the brightest thing in the section and did nothing. */}
        {(dirty || isSaving) && (
          <Button size="sm" onClick={() => onSave(notes)} disabled={isSaving} aria-busy={isSaving}>
            {isSaving ? t('detail.notes.saving') : t('detail.notes.save')}
          </Button>
        )}
      </div>
      <textarea
        aria-labelledby={headingId}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder={t('detail.notes.placeholder')}
        rows={4}
        className={`w-full resize-y ${inputClass}`}
      />
    </section>
  );
}

function CloseCampaignModal({
  onCancel,
  onConfirm,
  isPending,
}: {
  onCancel: () => void;
  onConfirm: (outcome: CampaignOutcome, comment: string) => void;
  isPending: boolean;
}) {
  const { t } = useTranslation('campaigns');
  const [outcome, setOutcome] = useState<CampaignOutcome>('successful');
  const [comment, setComment] = useState('');
  const canConfirm = comment.trim().length > 0 && !isPending;

  const options: { value: CampaignOutcome; label: string; tone: string }[] = [
    { value: 'successful', label: t('detail.close.successful'), tone: 'border-success-border bg-success-surface text-success-on' },
    { value: 'failed', label: t('detail.close.failed'), tone: 'border-danger-border bg-danger-surface text-danger-on' },
  ];

  /*
    On `Modal` rather than the hand-rolled overlay it used to be: a fixed div with a click-through
    backdrop, no portal, no focus trap, no focus restore, no `role="dialog"` and no scroll lock.
    Phase 2 moved every dialog in the product onto Base UI through this wrapper and missed this one,
    because it never went through `Modal` to begin with. Phase 5 owns this screen, so it moves now.
  */
  return (
    <Modal
      onClose={onCancel}
      title={t('detail.close.title')}
      footer={
        <>
          <Button variant="secondary" className="flex-1" onClick={onCancel}>
            {t('detail.close.cancel')}
          </Button>
          <Button className="flex-1" onClick={() => onConfirm(outcome, comment.trim())} disabled={!canConfirm} aria-busy={isPending}>
            {isPending ? t('detail.marking') : t('detail.close.confirm')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <p className="text-label font-medium text-content-secondary">{t('detail.close.outcomeLabel')}</p>
          <RadioGroup
            value={outcome}
            onValueChange={(next) => setOutcome(next as CampaignOutcome)}
            aria-label={t('detail.close.outcomeLabel')}
            className="grid grid-cols-2 gap-2"
          >
            {options.map((o) => (
              <RadioGroup.Item
                key={o.value}
                value={o.value}
                className={`rounded-control border px-3 py-2 text-center text-label font-medium transition-colors ${
                  outcome === o.value ? o.tone : 'border-brand-border text-content-muted hover:text-content-primary'
                }`}
              >
                {o.label}
              </RadioGroup.Item>
            ))}
          </RadioGroup>
        </div>

        <div className="space-y-1">
          <label className="block text-label font-medium text-content-secondary" htmlFor="close-comment">
            {t('detail.close.commentLabel')}
          </label>
          <textarea
            id="close-comment"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={t('detail.close.commentPlaceholder')}
            rows={4}
            autoFocus
            className={`w-full resize-y ${inputClass}`}
          />
        </div>
      </div>
    </Modal>
  );
}

/**
 * The campaign brief in read mode.
 *
 * Every group heading and row label here was a hard-coded English string, on a screen that ships in
 * four locales — so a Ukrainian seller read "Goal / Campaign goal / Product / What it does" over
 * their own translated data. The keys mirror the edit form's, so the two views cannot drift into
 * calling the same field different things.
 */
function BriefView({ campaign, ctx }: { campaign: Campaign; ctx: CampaignContext }) {
  const { t } = useTranslation('campaigns');

  const groups: { key: string; rows: { key: string; value: string }[] }[] = [
    { key: 'goal', rows: [{ key: 'campaignGoal', value: campaign.goal ?? '' }] },
    {
      key: 'product',
      rows: [
        { key: 'name', value: ctx.productName ?? '' },
        { key: 'description', value: ctx.productDescription ?? '' },
        { key: 'capabilities', value: ctx.productCapabilities.join(', ') },
        { key: 'painPoints', value: ctx.painPoints.join(', ') },
      ],
    },
    {
      key: 'commercial',
      rows: [
        { key: 'acv', value: ctx.averageContractValue ?? '' },
        { key: 'dealCycle', value: ctx.dealCycleLength ?? '' },
      ],
    },
    {
      key: 'icp',
      rows: [
        { key: 'industries', value: ctx.icp.industries.join(', ') },
        { key: 'companySizes', value: ctx.icp.companySizes.join(', ') },
        { key: 'titles', value: ctx.icp.titles.join(', ') },
        { key: 'geographies', value: ctx.icp.geographies.join(', ') },
      ],
    },
    {
      key: 'outreach',
      rows: [
        { key: 'bestPractices', value: ctx.bestPractices ?? '' },
        { key: 'objections', value: ctx.commonObjections.join(', ') },
        { key: 'competition', value: ctx.competitiveLandscape ?? '' },
        { key: 'tone', value: ctx.toneStyle ?? '' },
      ],
    },
  ];

  const populated = groups
    .map((g) => ({ ...g, rows: g.rows.filter((r) => r.value) }))
    .filter((g) => g.rows.length > 0);

  if (populated.length === 0) {
    return <p className="text-label text-content-muted">{t('detail.brief.empty')}</p>;
  }

  return (
    <div className="space-y-5">
      {populated.map((group) => (
        <div key={group.key}>
          {/* A heading in sentence case rather than tracked capitals in brand blue, and a real
              description list: the label column was a fixed 8rem that broke "Unternehmensgrößen"
              mid-word, and it now stacks above its value on a phone. */}
          <h3 className="mb-2 text-label font-semibold text-content-primary">
            {t(`detail.brief.groups.${group.key}`)}
          </h3>
          <dl className="space-y-2">
            {group.rows.map((row) => (
              <div key={row.key} className="grid gap-x-4 gap-y-0.5 text-label sm:grid-cols-[minmax(8rem,11rem)_1fr]">
                <dt className="text-content-muted">{t(`detail.brief.rows.${row.key}`)}</dt>
                <dd className="min-w-0 wrap-break-word text-content-secondary">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}

function MiniTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-card border border-brand-border bg-surface-card/60 p-3">
      <p className="text-caption text-content-muted">{label}</p>
      <p className="mt-1 text-heading font-semibold text-content-primary">{value}</p>
    </div>
  );
}

/**
 * A collapsible section of the campaign (A6).
 *
 * The page used to be seven equal-weight panels stacked in a column, several of them empty most of
 * the time, and the brief for this screen is one word: calmer. A section states how much is in it in
 * its header and opens by default only when that number is not zero — so an empty campaign is a
 * short page of headings rather than a long page of "nothing here yet".
 *
 * `count` is deliberately separate from `children`: the header has to say what is inside without the
 * inside being rendered, which is the whole point of collapsing it.
 */
function Section({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: React.ReactNode;
}) {
  /*
    Controlled, not `defaultOpen`. The counts come from their own queries, so on the first render
    every one of them is 0 — an uncontrolled `defaultOpen={count > 0}` reads that first value, mounts
    closed, and never reopens when the data lands. Found in a browser: a campaign with a call in it
    still showed "Calls 1" collapsed.

    `null` means the user has not decided, so the section follows the data. The first click pins it,
    and a later refetch cannot undo a section someone deliberately closed.
  */
  const [pinned, setPinned] = useState<boolean | null>(null);
  const open = pinned ?? (count === undefined || count > 0);

  return (
    <Collapsible.Root
      open={open}
      onOpenChange={setPinned}
      className="mb-3 overflow-hidden rounded-panel border border-brand-border bg-surface-card/60"
    >
      <Collapsible.Trigger className="px-5 py-3.5">
        <span className="flex items-center gap-2">
          <span className="text-label font-semibold text-content-primary">{title}</span>
          {count !== undefined && (
            <span className="rounded-pill bg-brand-surface px-1.5 py-0.5 text-caption font-medium text-brand-on tabular-nums">
              {count}
            </span>
          )}
        </span>
        <svg
          className={`size-4 shrink-0 text-content-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </Collapsible.Trigger>
      <Collapsible.Panel>
        <div className="px-5 pb-5">{children}</div>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

/**
 * One of the three things to do next (A6). Spelled out per tone rather than passed as colour
 * strings: the old signature took `color`, `iconColor` and `iconBg` as arguments, which is how the
 * page ended up with `rgba(0,180,100,0.08)` and `#00c875` in it — a green that belongs to no token
 * and does not move when the theme does.
 */
const TILE_TONE = {
  brand: 'border-brand-border bg-brand-surface text-brand-on',
  success: 'border-success-border bg-success-surface text-success-on',
  warning: 'border-warning-border bg-warning-surface text-warning-on',
} as const;

function ActionTile({
  to,
  tone,
  label,
  subtitle,
  icon,
}: {
  to: string;
  tone: keyof typeof TILE_TONE;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
}) {
  return (
    <Link
      to={to}
      className={`flex items-start gap-3 rounded-card border p-4 transition-opacity hover:opacity-90 ${TILE_TONE[tone]}`}
    >
      <svg className="mt-0.5 size-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
        {icon}
      </svg>
      <div className="min-w-0">
        <p className="text-label font-semibold text-content-primary">{label}</p>
        <p className="text-caption text-content-muted">{subtitle}</p>
      </div>
    </Link>
  );
}
