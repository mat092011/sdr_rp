import { useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ProspectProfileCard } from './ProspectProfileCard';
import { SignalCard } from './SignalCard';
import { aiApi, usageApi, campaignApi } from '../../api/gateway';
import { useTenant } from '../../contexts/TenantContext';
import { qk } from '../../api/queryKeys';
import { cardClass, inputClass } from '../../lib/styles';
import { Button, ConfirmDialog, DemoUsagePill, PageHeader, Spinner } from '../../components/ui';
import { useDemoQuota } from '../../hooks/useDemoQuota';
import { USER_CONTENT_QUERY } from '../../api/queryDefaults';
import type { ResearchResult, ResearchRun, ResearchRunGroup, Signal } from '../../types';
import { asCampaignId, resolveHandoffCampaign } from '../../lib/campaignId';

// Stage labels cycled while a research request is in flight (perceived progress).
const STAGE_KEYS = ['stage.searching', 'stage.reading', 'stage.analyzing', 'stage.scoring'] as const;

function runToResult(run: ResearchRun): ResearchResult {
  return {
    company: run.targetCompany,
    signals: run.signals,
    companyOverview: run.overview ?? '',
    outreachAngle: run.outreachAngle ?? '',
    asOf: run.asOf ?? undefined,
    prospectProfile: run.prospectProfile,
  };
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Unique verified sources across all signals — the proof-of-grounding footer. */
function collectSources(result: ResearchResult) {
  const seen = new Map<string, { title: string; url: string }>();
  for (const sig of result.signals) {
    for (const src of sig.sources ?? []) {
      if (!seen.has(src.url)) seen.set(src.url, src);
    }
  }
  return [...seen.values()];
}

export function ResearchPage() {
  const { t, i18n } = useTranslation('research');
  const { tenant, isDemo } = useTenant();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const assistantPrefillRef = useRef((location.state as { assistantPrefill?: { company?: string; prospectName?: string; campaignId?: string }; autoRun?: boolean } | null)?.assistantPrefill);
  const autoRunRef = useRef((location.state as { autoRun?: boolean } | null)?.autoRun === true);
  const autoRunStartedRef = useRef(false);
  const consumedRef = useRef(false);
  const campaignId = asCampaignId(assistantPrefillRef.current?.campaignId) ?? asCampaignId(searchParams.get('campaignId'));
  const runId = searchParams.get('runId') ?? undefined;
  const formId = useId();
  const [company, setCompany] = useState(assistantPrefillRef.current?.company ?? '');
  const [prospectName, setProspectName] = useState(assistantPrefillRef.current?.prospectName ?? '');
  const [prospectUrl, setProspectUrl] = useState('');
  // Whose desk the signal has to land on. Without it research returns
  // company-level news nobody in particular can act on.
  const [targetRole, setTargetRole] = useState('');
  const [targetIndustry, setTargetIndustry] = useState('');
  const [result, setResult] = useState<ResearchResult | null>(null);
  const [stageIdx, setStageIdx] = useState(0);
  // The run currently shown in the detail view (id + campaign link), so we can
  // gate the Delete button: only standalone runs are deletable here.
  const [focusedRun, setFocusedRun] = useState<{ id: string; campaignId: string | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string } | null>(null);

  const { data: campaign } = useQuery({
    queryKey: qk.campaign(campaignId!),
    queryFn: () => campaignApi.get(campaignId!),
    enabled: !!campaignId,
  });

  const { data: usageSummary } = useQuery({
    queryKey: qk.usageSummary,
    queryFn: () => usageApi.getSummary(),
    enabled: isDemo,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });

  const { data: history } = useQuery({
    queryKey: qk.researchHistoryGrouped,
    queryFn: () => aiApi.researchHistoryGrouped({ limit: 8 }),
  });

  // Deep link: /research?runId=<id> opens that run's full detail.
  const { data: deepRun } = useQuery({
    queryKey: qk.researchRun(runId!),
    queryFn: () => aiApi.researchRun(runId!),
    enabled: !!runId,
  });

  useEffect(() => {
    if (!deepRun) return;
    setCompany(deepRun.targetCompany);
    setProspectName(deepRun.prospectName ?? '');
    setProspectUrl(deepRun.prospectUrl ?? '');
    setResult(runToResult(deepRun));
    setFocusedRun({ id: deepRun.id, campaignId: deepRun.campaignId });
  }, [deepRun]);

  const dailyResearchesUsed = (usageSummary?.today as { signals_researched?: number } | null)?.signals_researched ?? 0;
  // On the self-serve demo tenant the per-day tenant numbers above are about
  // everybody and measured against an abuse ceiling; the cap a user actually
  // feels is per user and for life. Null on every other tenant, so the daily
  // figures stand unchanged there.
  const lifetimeResearches = useDemoQuota('researches');
  const researchesUsedToday = lifetimeResearches?.used ?? dailyResearchesUsed;
  const demoResearchLimit = lifetimeResearches?.limit ?? tenant?.demoLimits?.researchesPerDay ?? 5;

  const researchMutation = useMutation({
    mutationFn: (opts: { forceRefresh?: boolean }) =>
      aiApi.research({
        company,
        prospectName: prospectName || undefined,
        prospectUrl: prospectUrl || undefined,
        targetRole: targetRole || undefined,
        targetIndustry: targetIndustry || undefined,
        campaignId,
        language: i18n.language,
        forceRefresh: opts.forceRefresh,
      }),
    onSuccess: (data) => {
      // The profile rides beside `data`, not inside it — the AI never sees it as output.
      setResult({ ...data.data, prospectProfile: data.prospectProfile ?? null });
      setFocusedRun(data.runId ? { id: data.runId, campaignId: campaignId ?? null } : null);
      void queryClient.invalidateQueries({ queryKey: qk.usageSummary });
      // The self-serve demo's lifetime counter is a different number from the
      // daily one above, and the pill reads it whenever the tenant is that demo.
      void queryClient.invalidateQueries({ queryKey: qk.demoQuota });
      void queryClient.invalidateQueries({ queryKey: qk.researchHistoryGrouped });
    },
  });

  useEffect(() => {
    if (!autoRunRef.current || autoRunStartedRef.current) return;
    autoRunStartedRef.current = true;
    setResult(null);
    researchMutation.mutate({});
  }, [researchMutation]);

  useEffect(() => {
    if (!autoRunRef.current || consumedRef.current) return;
    consumedRef.current = true;
    navigate(location.pathname, { replace: true });
  }, [location.pathname, navigate]);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => aiApi.deleteResearch(id),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: qk.researchHistoryGrouped });
      setDeleteTarget(null);
      if (focusedRun?.id === id) {
        setResult(null);
        setFocusedRun(null);
        if (runId) navigate(campaignId ? `/research?campaignId=${campaignId}` : '/research');
      }
    },
  });

  // Cycle the progress stage label while the request runs.
  useEffect(() => {
    if (!researchMutation.isPending) {
      setStageIdx(0);
      return;
    }
    const id = setInterval(() => setStageIdx((i) => (i + 1) % STAGE_KEYS.length), 2500);
    return () => clearInterval(id);
  }, [researchMutation.isPending]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    researchMutation.mutate({});
  };

  const handleRefresh = () => {
    setResult(null);
    researchMutation.mutate({ forceRefresh: true });
  };

  const handleOpenRun = (run: ResearchRun) => {
    setCompany(run.targetCompany);
    setProspectName(run.prospectName ?? '');
    setProspectUrl(run.prospectUrl ?? '');
    setResult(runToResult(run));
    setFocusedRun({ id: run.id, campaignId: run.campaignId });
  };

  const handleBack = () => {
    setResult(null);
    setFocusedRun(null);
    if (runId) navigate(campaignId ? `/research?campaignId=${campaignId}` : '/research');
  };

  const handleUseSignal = (signal: Signal) => {
    // Carry the run id alongside the signal: Generate references the persisted
    // signal by (researchRunId, signalId) so the gateway can ground the copy in
    // what Research actually found rather than a copied summary sentence.
    //
    // The run's own campaign wins over the one in the URL. Campaign context is interpolated
    // into the research prompt, so a signal is already framed for the campaign that produced
    // it - and opening that run again from the campaign page (`/research?runId=...`) carries no
    // `campaignId` in the URL at all. Reading it from the URL there dropped the campaign on the
    // way to Generate, which is why re-using an existing run appeared to need a fresh research.
    navigate('/generate', {
      state: {
        signal,
        campaignId: resolveHandoffCampaign(focusedRun, campaignId),
        company: result?.company,
        researchRunId: focusedRun?.id,
      },
    });
  };

  const campaignProductLabel = campaign?.context.productName
    ? t('campaignSelling', { product: campaign.context.productName })
    : t('campaignDefaultProduct');

  return (
    <div className="mx-auto w-[min(1200px,92%)] py-8">
      <PageHeader
        className="mb-6"
        title={t('title')}
        description={t('subtitle')}
        actions={
          isDemo ? (
            <DemoUsagePill
              used={researchesUsedToday}
              limit={demoResearchLimit}
              className="font-medium"
              label={t('demoUsage', { used: researchesUsedToday, limit: demoResearchLimit })}
              hint={t('demoLimit')}
            />
          ) : undefined
        }
      />

      {campaign && (
        <div className="mb-6 rounded-card border border-brand-border bg-brand-surface px-4 py-3">
          <p className="mb-1 text-label font-semibold text-brand-on">
            {t('campaignActive', { name: campaign.name })}
          </p>
          <p className="text-label text-content-secondary">
            {t('campaignDescription', { product: campaignProductLabel })}
          </p>
        </div>
      )}

      {/* Search form */}
      <div className={`${cardClass} mb-6 rounded-panel p-5 sm:p-6`}>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={`${formId}-company`} className="mb-1.5 block text-label font-medium text-content-secondary">
                {t('form.company')} <span aria-hidden="true" className="text-danger-on">{t('form.required')}</span>
              </label>
              <input
                id={`${formId}-company`}
                type="text"
                aria-required="true"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder={t('form.companyPlaceholder')}
                className={`w-full ${inputClass}`}
              />
            </div>
            <div>
              <label htmlFor={`${formId}-name`} className="mb-1.5 block text-label font-medium text-content-secondary">
                {t('form.prospectName')} <span className="text-content-faint font-normal">{t('form.optional')}</span>
              </label>
              <input
                id={`${formId}-name`}
                type="text"
                value={prospectName}
                onChange={(e) => setProspectName(e.target.value)}
                placeholder={t('form.prospectNamePlaceholder')}
                className={`w-full ${inputClass}`}
              />
            </div>
          </div>

          <div>
            <label htmlFor={`${formId}-role`} className="mb-1.5 block text-label font-medium text-content-secondary">
              {t('form.targetRole')} <span className="text-content-faint font-normal">{t('form.optional')}</span>
            </label>
            <input
              id={`${formId}-role`}
              aria-describedby={`${formId}-role-hint`}
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder={t('form.targetRolePlaceholder')}
              className={`w-full ${inputClass}`}
            />
            <p id={`${formId}-role-hint`} className="mt-1.5 text-caption text-content-faint">{t('form.targetRoleHint')}</p>
          </div>

          <div>
            <label htmlFor={`${formId}-industry`} className="mb-1.5 block text-label font-medium text-content-secondary">
              {t('form.targetIndustry')} <span className="text-content-faint font-normal">{t('form.optional')}</span>
            </label>
            <input
              id={`${formId}-industry`}
              aria-describedby={`${formId}-industry-hint`}
              type="text"
              value={targetIndustry}
              onChange={(e) => setTargetIndustry(e.target.value)}
              placeholder={t('form.targetIndustryPlaceholder')}
              className={`w-full ${inputClass}`}
            />
            <p id={`${formId}-industry-hint`} className="mt-1.5 text-caption text-content-faint">{t('form.targetIndustryHint')}</p>
          </div>

          <div>
            <label htmlFor={`${formId}-url`} className="mb-1.5 block text-label font-medium text-content-secondary">
              {t('form.prospectUrl')} <span className="text-content-faint font-normal">{t('form.optional')}</span>
            </label>
            <input
              id={`${formId}-url`}
              inputMode="url"
              spellCheck={false}
              type="url"
              value={prospectUrl}
              onChange={(e) => setProspectUrl(e.target.value)}
              placeholder={t('form.prospectUrlPlaceholder')}
              className={`w-full ${inputClass}`}
            />
          </div>

          {researchMutation.error && (
            <div role="alert" className="rounded-card border border-danger-border bg-danger-surface px-3 py-2 text-label text-danger-on">
              {(researchMutation.error as Error).message}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              size="lg"
              disabled={researchMutation.isPending || !company.trim()}
              aria-busy={researchMutation.isPending}
              className="w-full sm:w-auto"
            >
              {researchMutation.isPending ? (
                <>
                  <Spinner size="sm" tone="white" className="size-4" />
                  {t(STAGE_KEYS[stageIdx])}
                </>
              ) : (
                <>
                  <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  {t('form.submit')}
                </>
              )}
            </Button>

            {result && !researchMutation.isPending && (
              <Button variant="secondary" size="lg" onClick={handleRefresh} disabled={!company.trim()}>
                <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                {t('form.refresh')}
              </Button>
            )}
          </div>
        </form>
      </div>

      {/* Loading skeleton */}
      {researchMutation.isPending && (
        <div aria-hidden="true" className="animate-pulse space-y-4">
          <div className={`${cardClass} rounded-panel p-6`}>
            <div className="mb-3 h-4 w-1/3 rounded-pill bg-brand/15" />
            <div className="mb-2 h-3 w-full rounded-pill bg-brand/10" />
            <div className="h-3 w-4/5 rounded-pill bg-brand/10" />
          </div>
          {[1, 2, 3].map((i) => (
            <div key={i} className={`${cardClass} rounded-panel p-4`}>
              <div className="mb-3 h-3 w-1/4 rounded-pill bg-brand/15" />
              <div className="mb-2 h-3 w-full rounded-pill bg-brand/10" />
              <div className="h-3 w-3/4 rounded-pill bg-brand/10" />
            </div>
          ))}
        </div>
      )}

      {/* Results */}
      {result && !researchMutation.isPending && (
        <div className="space-y-4">
          {/* Detail toolbar: back to the list + (standalone runs) delete */}
          <div className="flex items-center justify-between gap-2">
            <Button variant="quiet" size="sm" onClick={handleBack} className="-ml-3">
              <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              {t('result.back')}
            </Button>
            {focusedRun && focusedRun.campaignId === null && (
              <Button variant="quietDanger" size="sm" onClick={() => setDeleteTarget({ id: focusedRun.id })}>
                <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                {t('result.delete')}
              </Button>
            )}
          </div>

          {/* Company overview */}
          <section className={`${cardClass} rounded-panel p-5 sm:p-6`}>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h2 className="text-heading font-semibold text-content-primary">{result.company}</h2>
              {result.asOf && (
                <span className="shrink-0 text-caption text-content-muted">
                  {t('result.asOf', { date: result.asOf })}
                </span>
              )}
            </div>
            <p className="mb-4 max-w-[70ch] text-body leading-relaxed text-content-secondary">{result.companyOverview}</p>
            {result.outreachAngle && (
              <div className="rounded-card border border-brand-border bg-brand-surface px-4 py-3">
                <h3 className="mb-1 text-label font-semibold text-brand-on">{t('result.recommendedAngle')}</h3>
                <p className="text-label leading-relaxed text-content-secondary">{result.outreachAngle}</p>
              </div>
            )}
          </section>

          {/* Prospect profile — provider facts for the submitted LinkedIn URL */}
          {result.prospectProfile && <ProspectProfileCard profile={result.prospectProfile} />}

          {/* Signals */}
          {result.signals.length > 0 ? (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-label font-semibold text-content-primary">
                  {t('result.signalsFound', { count: result.signals.length })}
                </h2>
              </div>
              <div className="space-y-3">
                {result.signals.map((signal, i) => (
                  <SignalCard key={i} signal={signal} onUse={handleUseSignal} />
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-panel border border-dashed border-brand-border py-8 text-center text-label text-content-muted">
              {t('result.noSignals')}
            </div>
          )}

          {/* All sources footer — proof of grounding */}
          {collectSources(result).length > 0 && (
            <section className={`${cardClass} rounded-panel p-4`}>
              <h2 className="mb-2 text-label font-semibold text-content-secondary">{t('signal.allSources')}</h2>
              <div className="flex flex-wrap items-center gap-2">
                {collectSources(result).map((src, i) => (
                  <a
                    key={i}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={src.title}
                    className="inline-flex items-center gap-1 rounded-control border border-brand-border bg-brand-surface px-2 py-0.5 text-caption text-brand-on hover:underline"
                  >
                    {domainOf(src.url)}
                  </a>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {!result && !researchMutation.isPending && (
        <>
          <div className="flex flex-col items-center justify-center gap-2 rounded-panel border border-dashed border-brand-border px-6 py-12 text-center">
            <svg className="size-8 text-brand-on" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <p className="text-label text-content-muted">{t('empty')}</p>
          </div>

          {/* Research history, grouped by company (A4) */}
          {history && history.data.length > 0 && (
            <div className="mt-6">
              <h2 className="mb-3 text-label font-semibold text-content-primary">{t('history.title')}</h2>
              <ul className="divide-y divide-brand-border overflow-hidden rounded-panel border border-brand-border bg-surface-card/60">
                {history.data.map((group) => (
                  <CompanyHistoryGroup
                    key={group.latest.id}
                    group={group}
                    onOpenRun={handleOpenRun}
                    onDelete={(id) => setDeleteTarget({ id })}
                  />
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={t('deleteConfirm.title')}
          body={t('deleteConfirm.body')}
          confirmLabel={t('deleteConfirm.confirm')}
          cancelLabel={t('deleteConfirm.cancel')}
          isPending={deleteMutation.isPending}
          onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

/**
 * One company in the research history (A4): its name, how many runs it has, and when the last one
 * was — expanding to the individual runs.
 *
 * The row used to open the newest run directly, which meant the other runs on an account were
 * reachable only by knowing their URL. `runCount` was already on screen saying "3 runs" with no way
 * to see the other two.
 *
 * A single company is the common case, so a group of one skips the disclosure entirely and stays a
 * link — a chevron that expands into one row is a control that never pays for itself.
 */
function CompanyHistoryGroup({
  group,
  onOpenRun,
  onDelete,
}: {
  group: ResearchRunGroup;
  onOpenRun: (run: ResearchRun) => void;
  onDelete: (id: string) => void;
}) {
  const { t, i18n } = useTranslation('research');
  const [open, setOpen] = useState(false);
  const expandable = group.runCount > 1;

  // Fetched only while the group is open, so a page of twenty companies makes one request, not
  // twenty-one.
  const { data: runs, isLoading } = useQuery({
    queryKey: qk.researchByCompany(group.company),
    queryFn: () => aiApi.researchHistory({ company: group.company, limit: 50 }),
    enabled: open,
    ...USER_CONTENT_QUERY,
  });

  const summary = (
    <>
      <span className="min-w-0 flex-1 truncate text-label text-content-primary">{group.company}</span>
      {/* Hidden on a phone: with the count, the badge, the date and the delete control all refusing
          to shrink, the company name — the one thing the row is for — was squeezed to zero width. */}
      <span className="hidden shrink-0 text-caption text-content-muted sm:inline">
        {t('history.signalCount', { count: group.latest.signals.length })}
      </span>
      {expandable && (
        <span className="shrink-0 rounded-pill border border-brand-border bg-brand-surface px-1.5 py-0.5 text-caption font-medium text-brand-on">
          {t('history.researchCount', { count: group.runCount })}
        </span>
      )}
      <span className="shrink-0 text-right text-caption text-content-muted tabular-nums sm:w-20">
        {new Date(group.latest.createdAt).toLocaleDateString(i18n.language, {
          day: 'numeric',
          month: 'short',
        })}
      </span>
    </>
  );

  return (
    <li>
      <div className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-surface">
        {expandable ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            <svg
              className={`size-3.5 shrink-0 text-content-muted transition-transform ${open ? 'rotate-90' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <polyline points="9 18 15 12 9 6" />
            </svg>
            {summary}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenRun(group.latest)}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            {/* The chevron's own box, empty, rather than a left padding guessed at 1.375rem: the
                guess was 4px short, so single-run rows sat visibly left of expandable ones. */}
            <span aria-hidden="true" className="size-3.5 shrink-0" />
            {summary}
          </button>
        )}

        {group.latest.campaignId === null && (
          <button
            type="button"
            aria-label={`${t('history.delete')}: ${group.company}`}
            title={t('history.delete')}
            onClick={() => onDelete(group.latest.id)}
            className="-my-1 -mr-2 flex size-8 shrink-0 items-center justify-center rounded-control text-content-muted transition-colors hover:bg-danger-surface hover:text-danger-on pointer-coarse:size-11"
          >
            <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        )}
      </div>

      {open && (
        <ul className="border-t border-brand-border bg-surface-page/30">
          {isLoading && (
            <li className="px-4 py-2.5 pl-10 text-caption text-content-muted">{t('history.loadingRuns')}</li>
          )}
          {runs?.data.map((run) => (
            <li key={run.id}>
              <button
                type="button"
                onClick={() => onOpenRun(run)}
                className="flex w-full items-center gap-3 px-4 py-2.5 pl-10 text-left transition-colors hover:bg-brand-surface"
              >
                <span className="min-w-0 flex-1 truncate text-caption text-content-secondary">
                  {t('history.signalCount', { count: run.signals.length })}
                </span>
                <span className="shrink-0 text-caption text-content-muted tabular-nums">
                  {new Date(run.createdAt).toLocaleString(i18n.language, {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
