import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { campaignApi } from '../../api/gateway';
import type { Campaign, CampaignContext, CampaignOutcome } from '../../types';
import { ContextField } from './components/ContextField';
import { ReadinessPanel } from './components/ReadinessPanel';
import { TagsField } from './components/TagsField';
import { StatusBadge } from './components/StatusBadge';
import { OutcomeBadge } from './components/OutcomeBadge';
import { ConfirmDialog } from '../../components/ui';
import { HistoryCard } from '../dashboard/components/CallHistorySection';
import { ApolloImportPanel } from './components/ApolloImportPanel';

export function CampaignDetailPage() {
  const { t } = useTranslation('campaigns');
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editMode, setEditMode] = useState(false);
  const [localCtx, setLocalCtx] = useState<CampaignContext | null>(null);
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [researchDeleteTarget, setResearchDeleteTarget] = useState<string | null>(null);

  const { data: campaign, isLoading } = useQuery<Campaign>({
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

  if (isLoading || !campaign) {
    return (
      <div className="flex items-center justify-center min-h-screen text-content-muted text-sm">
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
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Back */}
      <button
        onClick={() => navigate('/campaigns')}
        className="text-sm text-content-muted hover:text-content-primary mb-6 flex items-center gap-1 transition-colors"
      >
        ← {t('detail.backToCampaigns')}
      </button>

      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
        <div className="min-w-0">
          <div className="flex items-center flex-wrap gap-2 mb-1">
            <StatusBadge status={campaign.status} />
            {campaign.outcome && <OutcomeBadge outcome={campaign.outcome} />}
          </div>
          <h1 className="text-xl font-bold text-content-primary break-words">{campaign.name}</h1>
          {campaign.goal && (
            <p className="text-sm text-content-muted mt-1">{campaign.goal}</p>
          )}
        </div>
        <div className="flex gap-2 flex-wrap sm:flex-nowrap sm:flex-shrink-0">
          {!isCompleted ? (
            <button
              onClick={() => setCloseModalOpen(true)}
              className="px-3 py-1.5 text-xs text-[#c4b5fd] border border-[rgba(167,139,250,0.3)] rounded-lg hover:bg-[rgba(167,139,250,0.1)] transition-colors disabled:opacity-50"
            >
              {t('detail.markComplete')}
            </button>
          ) : (
            <button
              onClick={() => reopenMutation.mutate()}
              disabled={reopenMutation.isPending}
              className="px-3 py-1.5 text-xs text-[#00b4ff] border border-[rgba(0,180,255,0.3)] rounded-lg hover:bg-[rgba(0,180,255,0.1)] transition-colors disabled:opacity-50"
            >
              {reopenMutation.isPending ? t('detail.reopening') : t('detail.reopen')}
            </button>
          )}
          <button
            onClick={() => navigate(`/campaigns/${id}/chat`)}
            className="px-3 py-1.5 text-xs text-content-muted border border-brand-400/20 rounded-lg hover:text-content-primary transition-colors"
          >
            {t('detail.viewChat')}
          </button>
        </div>
      </div>

      {/* Closed campaign outcome summary */}
      {isCompleted && campaign.closeComment && (
        <div
          className="mb-6 rounded-xl p-4"
          style={{ background: 'rgba(167,139,250,0.08)', border: '1px solid rgba(167,139,250,0.25)' }}
        >
          <p className="text-xs uppercase tracking-wide text-[#c4b5fd] font-semibold mb-1">
            {t('detail.closedSummary')}
          </p>
          <p className="text-sm text-content-secondary whitespace-pre-wrap">{campaign.closeComment}</p>
        </div>
      )}

      {/* Talk to AI CTA — optional context enrichment (chat no longer gates activation) */}
      {!isCompleted && (
        <Link
          to={`/campaigns/${id}/chat`}
          className="group flex items-center gap-3 mb-6 rounded-xl p-4 hover:opacity-95 transition-opacity"
          style={{ background: 'var(--brand-gradient)' }}
        >
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center flex-shrink-0">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.86 9.86 0 01-4-.8L3 20l1.3-3.9A7.96 7.96 0 013 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">{t('detail.talkToAI.title')}</p>
            <p className="text-xs text-white/80 mt-0.5">{t('detail.talkToAI.subtitle')}</p>
          </div>
          <span className="ml-auto text-white text-sm font-semibold whitespace-nowrap hidden sm:inline">
            {t('detail.talkToAI.cta')} →
          </span>
        </Link>
      )}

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
          color="rgb(var(--brand-rgb) / 0.12)"
          iconColor="var(--brand)"
          iconBg="rgb(var(--brand-rgb) / 0.2)"
          label={t('detail.findProspects')}
          subtitle={t('detail.findProspectsSubtitle')}
          icon={
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          }
        />
        <ActionTile
          to={`/train?campaignId=${id}`}
          color="rgba(0,180,100,0.08)"
          iconColor="#00c875"
          iconBg="rgba(0,180,100,0.15)"
          label={t('detail.practice')}
          subtitle={t('detail.practiceSubtitle')}
          icon={
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
          }
        />
        <ActionTile
          to={`/generate?campaignId=${id}`}
          color="rgba(255,180,0,0.08)"
          iconColor="rgb(var(--warn-text))"
          iconBg="rgba(255,180,0,0.15)"
          label={t('detail.generateEmail')}
          subtitle={t('detail.generateEmailSubtitle')}
          icon={
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          }
        />
      </div>

      {/* Research panel */}
      <Section title={t('detail.research.title')}>
        {primaryResearch ? (
          <div className="space-y-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs px-2 py-0.5 rounded-full bg-[rgba(0,180,255,0.15)] text-[#00b4ff]">
                  {t('detail.research.primary')}
                </span>
                <span className="text-xs text-content-muted">{primaryResearch.targetCompany}</span>
                <span className="text-xs text-brand ml-auto">
                  {new Date(primaryResearch.createdAt).toLocaleDateString()}
                </span>
              </div>
              {primaryResearch.overview && (
                <p className="text-sm text-content-secondary mt-2">{primaryResearch.overview}</p>
              )}
              {primaryResearch.signals.length > 0 && (
                <ul className="text-xs text-content-muted mt-2 space-y-1">
                  {primaryResearch.signals.slice(0, 5).map((s, i) => (
                    <li key={i} className="line-clamp-1">• {(s as { summary?: string }).summary ?? JSON.stringify(s)}</li>
                  ))}
                </ul>
              )}
            </div>
            {research.length > 1 && (
              <details className="text-xs text-content-muted">
                <summary className="cursor-pointer hover:text-content-primary">
                  {t('detail.research.history')} ({research.length - 1})
                </summary>
                <ul className="mt-2 space-y-1.5 pl-3">
                  {research.filter((r) => !r.isPrimary).map((r) => (
                    <li key={r.id} className="flex items-center gap-2">
                      <span className="min-w-0 truncate">
                        {r.targetCompany} — {new Date(r.createdAt).toLocaleDateString()}
                      </span>
                      <span className="ml-auto flex items-center gap-2 flex-shrink-0">
                        {r.researchRunId && (
                          <Link
                            to={`/research?runId=${r.researchRunId}`}
                            className="text-brand hover:text-content-primary transition-colors"
                          >
                            {t('detail.research.viewFull')}
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => setResearchDeleteTarget(r.id)}
                          aria-label={t('detail.research.deleteEntry')}
                          title={t('detail.research.deleteEntry')}
                          className="text-content-faint hover:text-red-400 transition-colors"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {primaryResearch.researchRunId && (
                <Link
                  to={`/research?runId=${primaryResearch.researchRunId}`}
                  style={{ background: 'rgb(var(--brand-rgb) / 0.12)', border: '1px solid rgb(var(--brand-rgb) / 0.25)' }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand px-3 py-1.5 rounded-lg hover:opacity-90 transition-opacity"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                  {t('detail.research.viewFull')}
                </Link>
              )}
              <Link
                to={`/research?campaignId=${id}`}
                className="inline-block text-xs text-content-muted hover:text-content-primary px-3 py-1.5 rounded-lg border border-brand-400/20 transition-colors"
              >
                {t('detail.research.refresh')} →
              </Link>
            </div>
          </div>
        ) : (
          <p className="text-sm text-content-muted">{t('detail.research.noEntries')}</p>
        )}
      </Section>

      {/* Apollo lead import */}
      <Section title={t('detail.apollo.title')}>
        <ApolloImportPanel campaign={campaign} />
      </Section>

      {/* Calls list */}
      <Section title={t('detail.calls.title')}>
        {reports.length === 0 ? (
          <p className="text-sm text-content-muted">{t('detail.calls.empty')}</p>
        ) : (
          <div className="space-y-3">
            {reports.map((r) => (
              <HistoryCard key={r.id} report={r} />
            ))}
          </div>
        )}
      </Section>

      {/* Emails list */}
      <Section title={t('detail.emails.title')}>
        {emails.length === 0 ? (
          <p className="text-sm text-content-muted">{t('detail.emails.empty')}</p>
        ) : (
          <div className="space-y-3">
            {emails.map((e) => (
              <div
                key={e.id}
                style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgb(var(--brand-rgb) / 0.12)' }}
                className="rounded-xl p-4"
              >
                <div className="flex items-center justify-between gap-3 mb-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-content-primary truncate">
                      {[e.prospectName, e.prospectCompany].filter(Boolean).join(' · ') || e.prospectCompany || '—'}
                    </p>
                    <p className="text-xs text-content-muted">
                      {t('detail.emails.framework')} {e.framework ?? '—'} · {new Date(e.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <pre className="text-xs text-content-secondary whitespace-pre-wrap font-sans">{e.content}</pre>
              </div>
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
      <div
        style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgb(var(--brand-rgb) / 0.12)' }}
        className="rounded-xl p-5 mb-6"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-content-primary">{t('detail.campaignBrief')}</h2>
          {!editMode ? (
            <button
              onClick={() => { setLocalCtx(campaign.context); setEditMode(true); }}
              className="text-xs text-content-muted hover:text-content-primary px-3 py-1 border border-brand-400/20 rounded-lg transition-colors"
            >
              {t('detail.edit')}
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                onClick={() => { setLocalCtx(null); setEditMode(false); }}
                className="text-xs text-content-muted hover:text-content-primary px-3 py-1 transition-colors"
              >
                {t('cancel')}
              </button>
              <button
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
                style={{ background: 'var(--brand-gradient)' }}
                className="text-xs text-white px-3 py-1 rounded-lg disabled:opacity-50"
              >
                {saveMutation.isPending ? t('detail.saving') : t('detail.save')}
              </button>
            </div>
          )}
        </div>

        {/* Whether this context is enough for Generate, and which gap first.
            Sits above the fields so it is read before they are edited. */}
        {!editMode && <ReadinessPanel campaignId={campaign.id} />}

        {editMode ? (
          <div className="space-y-4">
            <ContextField label="Product name" value={ctx.productName ?? ''} onChange={(v) => updateCtx({ productName: v })} />
            <ContextField label="What it does" value={ctx.productDescription ?? ''} onChange={(v) => updateCtx({ productDescription: v })} />
            <TagsField label="Key capabilities" tags={ctx.productCapabilities} onChange={(v) => updateCtx({ productCapabilities: v })} />
            <TagsField label="Pain points solved" tags={ctx.painPoints} onChange={(v) => updateCtx({ painPoints: v })} />
            <ContextField label="Average contract value" value={ctx.averageContractValue ?? ''} onChange={(v) => updateCtx({ averageContractValue: v })} />
            <ContextField label="Deal cycle length" value={ctx.dealCycleLength ?? ''} onChange={(v) => updateCtx({ dealCycleLength: v })} />
            <TagsField label="ICP — industries" tags={ctx.icp.industries} onChange={(v) => updateIcp({ industries: v })} />
            <TagsField label="ICP — company sizes" tags={ctx.icp.companySizes} onChange={(v) => updateIcp({ companySizes: v })} />
            <TagsField label="ICP — buyer titles" tags={ctx.icp.titles} onChange={(v) => updateIcp({ titles: v })} />
            <TagsField label="ICP — geographies" tags={ctx.icp.geographies} onChange={(v) => updateIcp({ geographies: v })} />
            <ContextField label="What has previously worked" value={ctx.bestPractices ?? ''} onChange={(v) => updateCtx({ bestPractices: v })} />
            <TagsField label="Common objections" tags={ctx.commonObjections} onChange={(v) => updateCtx({ commonObjections: v })} />
            <ContextField label="Competitive landscape" value={ctx.competitiveLandscape ?? ''} onChange={(v) => updateCtx({ competitiveLandscape: v })} />
            <ContextField label="Preferred outreach tone" value={ctx.toneStyle ?? ''} onChange={(v) => updateCtx({ toneStyle: v })} />
          </div>
        ) : (
          <BriefView campaign={campaign} ctx={ctx} />
        )}
      </div>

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
  const dirty = notes !== initialNotes;

  return (
    <div
      style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgb(var(--brand-rgb) / 0.12)' }}
      className="rounded-xl p-5 mb-6"
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="text-sm font-semibold text-content-primary">{t('detail.notes.title')}</h2>
        <button
          onClick={() => onSave(notes)}
          disabled={!dirty || isSaving}
          style={{ background: 'var(--brand-gradient)' }}
          className="text-xs text-white px-3 py-1 rounded-lg disabled:opacity-40 transition-opacity"
        >
          {isSaving ? t('detail.notes.saving') : t('detail.notes.save')}
        </button>
      </div>
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder={t('detail.notes.placeholder')}
        rows={4}
        style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
        className="w-full rounded-lg px-3 py-2 text-sm text-content-primary placeholder-content-faint resize-y outline-none focus:border-brand-400/50 transition-colors"
      />
    </div>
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

  const options: { value: CampaignOutcome; label: string; activeStyle: string }[] = [
    { value: 'successful', label: t('detail.close.successful'), activeStyle: 'bg-[rgba(0,180,100,0.15)] border-[#00c875] text-[#00c875]' },
    { value: 'failed', label: t('detail.close.failed'), activeStyle: 'bg-[rgba(255,60,60,0.12)] border-[#ff6b6b] text-[#ff6b6b]' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 px-4 py-6"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: 'rgb(var(--surface-card))', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
        className="w-full max-w-md rounded-2xl p-5 space-y-4"
      >
        <h2 className="text-base font-semibold text-content-primary">{t('detail.close.title')}</h2>

        <div className="space-y-2">
          <p className="text-xs font-medium text-content-muted">{t('detail.close.outcomeLabel')}</p>
          <div className="grid grid-cols-2 gap-2">
            {options.map((o) => (
              <button
                key={o.value}
                onClick={() => setOutcome(o.value)}
                className={`px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${
                  outcome === o.value ? o.activeStyle : 'border-brand-400/20 text-content-muted hover:text-content-primary'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-content-muted">{t('detail.close.commentLabel')}</label>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={t('detail.close.commentPlaceholder')}
            rows={4}
            autoFocus
            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
            className="w-full rounded-lg px-3 py-2 text-sm text-content-primary placeholder-content-faint resize-none outline-none focus:border-brand-400/50 transition-colors"
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <button
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-sm text-content-muted hover:text-content-primary transition-colors"
          >
            {t('detail.close.cancel')}
          </button>
          <button
            onClick={() => onConfirm(outcome, comment.trim())}
            disabled={!canConfirm}
            style={{ background: 'var(--brand-gradient)' }}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-40 transition-opacity"
          >
            {isPending ? t('detail.marking') : t('detail.close.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}

function BriefView({ campaign, ctx }: { campaign: Campaign; ctx: CampaignContext }) {
  const groups: { title: string; rows: { label: string; value: string }[] }[] = [
    {
      title: 'Goal',
      rows: [{ label: 'Campaign goal', value: campaign.goal ?? '' }],
    },
    {
      title: 'Product',
      rows: [
        { label: 'Name', value: ctx.productName ?? '' },
        { label: 'What it does', value: ctx.productDescription ?? '' },
        { label: 'Capabilities', value: ctx.productCapabilities.join(', ') },
        { label: 'Pain points', value: ctx.painPoints.join(', ') },
      ],
    },
    {
      title: 'Commercial',
      rows: [
        { label: 'ACV', value: ctx.averageContractValue ?? '' },
        { label: 'Deal cycle', value: ctx.dealCycleLength ?? '' },
      ],
    },
    {
      title: 'ICP',
      rows: [
        { label: 'Industries', value: ctx.icp.industries.join(', ') },
        { label: 'Company sizes', value: ctx.icp.companySizes.join(', ') },
        { label: 'Buyer titles', value: ctx.icp.titles.join(', ') },
        { label: 'Geographies', value: ctx.icp.geographies.join(', ') },
      ],
    },
    {
      title: 'Outreach',
      rows: [
        { label: 'Best practices', value: ctx.bestPractices ?? '' },
        { label: 'Objections', value: ctx.commonObjections.join(', ') },
        { label: 'Competition', value: ctx.competitiveLandscape ?? '' },
        { label: 'Tone', value: ctx.toneStyle ?? '' },
      ],
    },
  ];

  const populated = groups
    .map((g) => ({ ...g, rows: g.rows.filter((r) => r.value) }))
    .filter((g) => g.rows.length > 0);

  if (populated.length === 0) {
    return <p className="text-sm text-content-muted">No context yet. Open the AI chat to build the brief.</p>;
  }

  return (
    <div className="space-y-5 text-sm">
      {populated.map((group) => (
        <div key={group.title}>
          <p className="text-xs uppercase tracking-wide text-brand font-semibold mb-2">{group.title}</p>
          <div className="space-y-2">
            {group.rows.map((row) => (
              <div key={row.label} className="flex gap-3">
                <span className="text-content-muted w-32 flex-shrink-0">{row.label}</span>
                <span className="text-content-secondary flex-1">{row.value}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function MiniTile({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{ background: 'rgb(var(--surface-card) / 0.6)', border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}
      className="rounded-xl p-3"
    >
      <p className="text-xs text-content-muted">{label}</p>
      <p className="text-lg font-semibold text-content-primary mt-1">{value}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgb(var(--brand-rgb) / 0.12)' }}
      className="rounded-xl p-5 mb-6"
    >
      <h2 className="text-sm font-semibold text-content-primary mb-3">{title}</h2>
      {children}
    </div>
  );
}

function ActionTile({
  to,
  color,
  iconColor,
  iconBg,
  label,
  subtitle,
  icon,
}: {
  to: string;
  color: string;
  iconColor: string;
  iconBg: string;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
}) {
  return (
    <Link
      to={to}
      style={{ background: color, border: `1px solid ${iconBg}` }}
      className="rounded-xl p-4 flex items-start gap-3 hover:opacity-90 transition-opacity"
    >
      <div style={{ background: iconBg }} className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0">
        <svg className="w-4 h-4" style={{ color: iconColor }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          {icon}
        </svg>
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-content-primary">{label}</p>
        <p className="text-xs text-content-muted">{subtitle}</p>
      </div>
    </Link>
  );
}
