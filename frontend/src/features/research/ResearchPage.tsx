import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ProspectProfileCard } from './ProspectProfileCard';
import { SignalCard } from './SignalCard';
import { aiApi, usageApi, campaignApi } from '../../api/gateway';
import { useTenant } from '../../contexts/TenantContext';
import { qk } from '../../api/queryKeys';
import { cardClass, inputClass } from '../../lib/styles';
import { DemoUsagePill, ConfirmDialog } from '../../components/ui';
import type { ResearchResult, ResearchRun, Signal } from '../../types';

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
  const campaignId = assistantPrefillRef.current?.campaignId ?? searchParams.get('campaignId') ?? undefined;
  const runId = searchParams.get('runId') ?? undefined;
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

  const researchesUsedToday = (usageSummary?.today as { signals_researched?: number } | null)?.signals_researched ?? 0;
  const demoResearchLimit = tenant?.demoLimits?.researchesPerDay ?? 5;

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
    navigate('/generate', {
      state: { signal, campaignId, company: result?.company, researchRunId: focusedRun?.id },
    });
  };

  const campaignProductLabel = campaign?.context.productName
    ? t('campaignSelling', { product: campaign.context.productName })
    : t('campaignDefaultProduct');

  return (
    <div className="max-w-[min(1200px,92%)] mx-auto px-[clamp(1rem,2.5vw,2rem)] py-8">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-content-primary">{t('title')}</h1>
          <p className="text-sm text-content-muted mt-1">{t('subtitle')}</p>
        </div>

        {isDemo && (
          <div className="shrink-0 sm:ml-4 sm:text-right">
            <DemoUsagePill
              used={researchesUsedToday}
              limit={demoResearchLimit}
              className="font-medium"
              label={t('demoUsage', { used: researchesUsedToday, limit: demoResearchLimit })}
              hint={t('demoLimit')}
            />
          </div>
        )}
      </div>

      {campaign && (
        <div
          className="mb-6 rounded-xl px-4 py-3"
          style={{ background: 'rgb(var(--brand-600-rgb) / 0.12)', border: '1px solid rgb(var(--brand-600-rgb) / 0.3)' }}
        >
          <p className="text-xs font-semibold text-content-muted uppercase tracking-wide mb-1">
            {t('campaignActive', { name: campaign.name })}
          </p>
          <p className="text-sm text-content-secondary">
            {t('campaignDescription', { product: campaignProductLabel })}
          </p>
        </div>
      )}

      {/* Search form */}
      <div className={`${cardClass} rounded-2xl p-6 mb-6`}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-content-muted mb-1">
                {t('form.company')} <span className="text-red-400">{t('form.required')}</span>
              </label>
              <input
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder={t('form.companyPlaceholder')}
                className={`w-full ${inputClass} py-2.5`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-content-muted mb-1">
                {t('form.prospectName')} <span className="text-content-faint font-normal">{t('form.optional')}</span>
              </label>
              <input
                type="text"
                value={prospectName}
                onChange={(e) => setProspectName(e.target.value)}
                placeholder={t('form.prospectNamePlaceholder')}
                className={`w-full ${inputClass} py-2.5`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-content-muted mb-1">
              {t('form.targetRole')} <span className="text-content-faint font-normal">{t('form.optional')}</span>
            </label>
            <input
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder={t('form.targetRolePlaceholder')}
              className={`w-full ${inputClass} py-2.5`}
            />
            <p className="text-xs text-content-faint mt-1">{t('form.targetRoleHint')}</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-content-muted mb-1">
              {t('form.targetIndustry')} <span className="text-content-faint font-normal">{t('form.optional')}</span>
            </label>
            <input
              type="text"
              value={targetIndustry}
              onChange={(e) => setTargetIndustry(e.target.value)}
              placeholder={t('form.targetIndustryPlaceholder')}
              className={`w-full ${inputClass} py-2.5`}
            />
            <p className="text-xs text-content-faint mt-1">{t('form.targetIndustryHint')}</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-content-muted mb-1">
              {t('form.prospectUrl')} <span className="text-content-faint font-normal">{t('form.optional')}</span>
            </label>
            <input
              type="url"
              value={prospectUrl}
              onChange={(e) => setProspectUrl(e.target.value)}
              placeholder={t('form.prospectUrlPlaceholder')}
              className={`w-full ${inputClass} py-2.5`}
            />
          </div>

          {researchMutation.error && (
            <div
              className="rounded-lg px-3 py-2 text-sm text-red-300"
              style={{ background: 'rgb(var(--error-rgb) / 0.1)', border: '1px solid rgb(var(--error-rgb) / 0.25)' }}
            >
              {(researchMutation.error as Error).message}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={researchMutation.isPending || !company.trim()}
              className="w-full sm:w-auto px-6 py-2.5 text-white text-sm font-semibold rounded-lg disabled:opacity-50 transition-all flex items-center justify-center gap-2"
              style={{
                background: 'var(--brand-gradient)',
                boxShadow: '0 4px 16px rgb(var(--brand-600-rgb) / 0.3)',
              }}
            >
              {researchMutation.isPending ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  {t(STAGE_KEYS[stageIdx])}
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  {t('form.submit')}
                </>
              )}
            </button>

            {result && !researchMutation.isPending && (
              <button
                type="button"
                onClick={handleRefresh}
                disabled={!company.trim()}
                className="px-4 py-2.5 text-sm font-medium rounded-lg text-content-secondary transition-all flex items-center gap-2 disabled:opacity-50"
                style={{ background: 'rgb(var(--brand-rgb) / 0.08)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                {t('form.refresh')}
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Loading skeleton */}
      {researchMutation.isPending && (
        <div className="space-y-4 animate-pulse">
          <div className={`${cardClass} rounded-2xl p-6`}>
            <div className="h-4 rounded-sm w-1/3 mb-3" style={{ background: 'rgb(var(--brand-rgb) / 0.1)' }} />
            <div className="h-3 rounded-sm w-full mb-2" style={{ background: 'rgb(var(--brand-rgb) / 0.08)' }} />
            <div className="h-3 rounded-sm w-4/5" style={{ background: 'rgb(var(--brand-rgb) / 0.08)' }} />
          </div>
          {[1, 2, 3].map((i) => (
            <div key={i} className={`${cardClass} rounded-xl p-4`}>
              <div className="h-3 rounded-sm w-1/4 mb-3" style={{ background: 'rgb(var(--brand-rgb) / 0.1)' }} />
              <div className="h-3 rounded-sm w-full mb-2" style={{ background: 'rgb(var(--brand-rgb) / 0.08)' }} />
              <div className="h-3 rounded-sm w-3/4" style={{ background: 'rgb(var(--brand-rgb) / 0.08)' }} />
            </div>
          ))}
        </div>
      )}

      {/* Results */}
      {result && !researchMutation.isPending && (
        <div className="space-y-4">
          {/* Detail toolbar: back to the list + (standalone runs) delete */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleBack}
              className="text-sm text-content-muted hover:text-content-primary flex items-center gap-1 transition-colors"
            >
              ← {t('result.back')}
            </button>
            {focusedRun && focusedRun.campaignId === null && (
              <button
                type="button"
                onClick={() => setDeleteTarget({ id: focusedRun.id })}
                className="text-sm text-content-muted hover:text-red-400 flex items-center gap-1 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                {t('result.delete')}
              </button>
            )}
          </div>

          {/* Company overview */}
          <div className={`${cardClass} rounded-2xl p-6`}>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-lg font-semibold text-content-primary">{result.company}</h2>
              {result.asOf && (
                <span className="text-xs text-content-faint shrink-0">
                  {t('result.asOf', { date: result.asOf })}
                </span>
              )}
            </div>
            <p className="text-sm text-content-secondary leading-relaxed mb-3">{result.companyOverview}</p>
            {result.outreachAngle && (
              <div
                className="rounded-lg px-3 py-2"
                style={{ background: 'rgb(var(--brand-600-rgb) / 0.12)', border: '1px solid rgb(var(--brand-600-rgb) / 0.25)' }}
              >
                <p className="text-xs font-semibold text-content-muted uppercase tracking-wide mb-1">
                  {t('result.recommendedAngle')}
                </p>
                <p className="text-sm text-content-secondary">{result.outreachAngle}</p>
              </div>
            )}
          </div>

          {/* Prospect profile — provider facts for the submitted LinkedIn URL */}
          {result.prospectProfile && <ProspectProfileCard profile={result.prospectProfile} />}

          {/* Signals */}
          {result.signals.length > 0 ? (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-content-primary">
                  {t('result.signalsFound', { count: result.signals.length })}
                </h3>
              </div>
              <div className="space-y-3">
                {result.signals.map((signal, i) => (
                  <SignalCard key={i} signal={signal} onUse={handleUseSignal} />
                ))}
              </div>
            </div>
          ) : (
            <div className={`${cardClass} text-center py-8 text-sm text-brand rounded-xl`}>
              {t('result.noSignals')}
            </div>
          )}

          {/* All sources footer — proof of grounding */}
          {collectSources(result).length > 0 && (
            <div className={`${cardClass} rounded-xl p-4`}>
              <p className="text-xs font-semibold text-content-muted uppercase tracking-wide mb-2">
                {t('signal.allSources')}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {collectSources(result).map((src, i) => (
                  <a
                    key={i}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={src.title}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs text-brand hover:underline"
                    style={{ background: 'rgb(var(--brand-rgb) / 0.08)', border: '1px solid rgb(var(--brand-rgb) / 0.18)' }}
                  >
                    {domainOf(src.url)}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {!result && !researchMutation.isPending && (
        <>
          <div
            className="rounded-2xl p-12 flex flex-col items-center justify-center text-center gap-2"
            style={{
              background: 'rgb(var(--surface-page) / 0.4)',
              border: '1px dashed rgb(var(--brand-rgb) / 0.25)',
            }}
          >
            <svg className="w-8 h-8 text-brand" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <p className="text-sm text-brand">{t('empty')}</p>
          </div>

          {/* Recent research history */}
          {history && history.data.length > 0 && (
            <div className="mt-6">
              <h3 className="text-sm font-semibold text-content-primary mb-3">{t('history.title')}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {history.data.map((group) => (
                  <div
                    key={group.latest.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleOpenRun(group.latest)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleOpenRun(group.latest); } }}
                    className={`${cardClass} rounded-xl p-4 text-left transition-all hover:opacity-80 cursor-pointer`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-sm font-medium text-content-primary truncate">{group.company}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs text-content-faint">
                          {new Date(group.latest.createdAt).toLocaleDateString()}
                        </span>
                        {group.latest.campaignId === null && (
                          <button
                            type="button"
                            aria-label={t('history.delete')}
                            title={t('history.delete')}
                            onClick={(e) => { e.stopPropagation(); setDeleteTarget({ id: group.latest.id }); }}
                            className="text-content-faint hover:text-red-400 transition-colors"
                          >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <p className="text-xs text-content-muted">
                        {t('history.signalCount', { count: group.latest.signals.length })}
                      </p>
                      {group.runCount > 1 && (
                        <span
                          className="inline-flex items-center px-1.5 py-0.5 rounded-sm text-[10px] font-medium text-content-muted"
                          style={{ background: 'rgb(var(--brand-rgb) / 0.1)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
                        >
                          {t('history.researchCount', { count: group.runCount })}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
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
