import { useState, useRef, useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ProspectForm } from './ProspectForm';
import { EmailDraftPreview } from './EmailDraftPreview';
import { SequencePreview } from './SequencePreview';
import { AdmissionPanel } from './AdmissionPanel';
import { EvidenceNotices } from './EvidenceNotices';
import { FeedbackBar } from './FeedbackBar';
import { VariantPicker } from './VariantPicker';
import { aiApi, usageApi, campaignApi, GatewayError } from '../../api/gateway';
import { useTenant } from '../../contexts/TenantContext';
import { qk } from '../../api/queryKeys';
import { DemoUsagePill, PageHeader } from '../../components/ui';
import { useDemoQuota } from '../../hooks/useDemoQuota';
import { DraftSkeleton } from './DraftSkeleton';
import type { AdmissionDecision, SequenceEmail, Signal, EvidenceNotice, EvidenceGuidance } from '../../types';
import type { GenerateOption, ProspectFormData } from './ProspectForm';
import { asCampaignId } from '../../lib/campaignId';

interface LocationState {
  signal?: Signal;
  /** Run the signal came from; paired with signal.id to reference it server-side. */
  researchRunId?: string;
  campaignId?: string;
  company?: string;
  assistantPrefill?: Partial<ProspectFormData> & { campaignId?: string };
  autoRun?: boolean;
}

type GenerateResult =
  | {
      kind: 'sequence';
      sequence: SequenceEmail[];
      /** Identifies this draft to the Outreach import handoff. */
      importId: string;
      prospect: {
        name: string;
        email: string;
        title: string;
        company: string;
      };
      admission?: AdmissionDecision;
      briefId?: string | null;
      /** The saved history row; null when the history write failed. */
      generationId?: string | null;
      notices?: EvidenceNotice[];
      guidance?: EvidenceGuidance[];
      capabilityName?: string | null;
    }
  | {
      kind: 'single';
      content: string;
      /** Extra variants, when the evidence justified offering a choice. */
      alternatives?: string[];
      admission?: AdmissionDecision;
      briefId?: string | null;
      /** The saved history row; null when the history write failed. */
      generationId?: string | null;
      notices?: EvidenceNotice[];
      guidance?: EvidenceGuidance[];
      capabilityName?: string | null;
    }
  /** Generation was declined; the admission verdict replaces the output. */
  | { kind: 'suppressed'; admission?: AdmissionDecision };

export function GeneratePage() {
  const { t } = useTranslation('generate');
  const { tenant, isDemo } = useTenant();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const locationState = location.state as LocationState | null;
  const assistantPrefillRef = useRef(locationState?.assistantPrefill);
  const autoRunRef = useRef(locationState?.autoRun === true);
  const consumedRef = useRef(false);
  const campaignId =
    asCampaignId(assistantPrefillRef.current?.campaignId) ??
    asCampaignId(locationState?.campaignId) ??
    asCampaignId(searchParams.get('campaignId'));

  // Captured once on arrival: navigation state is cleared after the first
  // render, but the reference must survive until the user submits.
  const researchRef = useRef(
    locationState?.researchRunId && locationState.signal?.id
      ? {
          runId: locationState.researchRunId,
          signalId: locationState.signal.id,
          summary: locationState.signal.summary,
        }
      : null,
  );

  const { data: campaign } = useQuery({
    queryKey: qk.campaign(campaignId!),
    queryFn: () => campaignApi.get(campaignId!),
    enabled: !!campaignId,
  });

  const [result, setResult] = useState<GenerateResult | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const { data: usageSummary } = useQuery({
    queryKey: qk.usageSummary,
    queryFn: () => usageApi.getSummary(),
    enabled: isDemo,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });

  const dailyEmailsUsed = (usageSummary?.today as { emails_generated?: number } | null)?.emails_generated ?? 0;
  // On the self-serve demo tenant the per-day tenant numbers above are about
  // everybody and measured against an abuse ceiling; the cap a user actually
  // feels is per user and for life. Null on every other tenant, so the daily
  // figures stand unchanged there.
  const lifetimeEmails = useDemoQuota('emails');
  const emailsUsedToday = lifetimeEmails?.used ?? dailyEmailsUsed;
  const demoEmailLimit = lifetimeEmails?.limit ?? tenant?.demoLimits?.emailsPerDay ?? 3;

  const suggested = locationState?.signal?.suggestedFramework;
  const suggestedOption: GenerateOption | undefined = suggested === 'D' ? 'sequence' : suggested;

  const defaultValues: Partial<ProspectFormData> = {
    ...(locationState?.company ? { prospectCompany: locationState.company } : {}),
    ...(locationState?.signal ? { signal: locationState.signal.summary } : {}),
    ...(suggestedOption ? { option: suggestedOption } : {}),
    ...assistantPrefillRef.current,
  };

  useEffect(() => {
    if (!autoRunRef.current || consumedRef.current) return;
    consumedRef.current = true;
    navigate(location.pathname, { replace: true });
  }, [location.pathname, navigate]);

  // Which framework produced the current result, so feedback can be segmented by
  // it. Held in a ref rather than state: it must not trigger a re-render.
  const lastFrameworkRef = useRef<string | undefined>(undefined);

  // What produced the current result, so Regenerate can re-run it verbatim.
  // Re-reading the form would pick up edits made while the draft was on screen,
  // and a "regenerate" that quietly changed the inputs is not a second attempt
  // at the same thing.
  const lastFormRef = useRef<ProspectFormData | null>(null);

  const generateMutation = useMutation({
    mutationFn: async ({
      form: data,
      regeneratedFromId,
    }: {
      form: ProspectFormData;
      regeneratedFromId?: string;
    }): Promise<GenerateResult> => {
      lastFrameworkRef.current = data.option === 'sequence' ? undefined : data.option;
      lastFormRef.current = data;
      // Reference the researched signal only while the user has left it as-is.
      // The gateway prefers the reference over the free text, so sending it
      // after an edit would silently discard what they typed.
      const signalUnedited =
        !!researchRef.current && (data.signal ?? '').trim() === researchRef.current.summary.trim();

      const shared = {
        prospectName: data.prospectName,
        prospectTitle: data.prospectTitle,
        prospectCompany: data.prospectCompany,
        prospectEmail: data.prospectEmail || undefined,
        signal: data.signal || undefined,
        ...(signalUnedited
          ? { researchRunId: researchRef.current!.runId, signalId: researchRef.current!.signalId }
          : {}),
        socialProof: data.socialProof || undefined,
        senderName: data.senderName || undefined,
        senderTitle: data.senderTitle || undefined,
        language: data.language,
        ...(regeneratedFromId ? { regeneratedFromId } : {}),
      };

      if (data.option === 'sequence') {
        const res = await aiApi.sequences({ ...shared, campaignId });
        // A suppressed request returns 200 with a null body and an admission
        // verdict — surfaced as guidance, not as an error.
        return res.sequence
          ? {
              kind: 'sequence',
              sequence: res.sequence,
              importId: crypto.randomUUID(),
              prospect: {
                name: data.prospectName,
                email: data.prospectEmail?.trim() ?? '',
                title: data.prospectTitle,
                company: data.prospectCompany,
              },
              admission: res.admission,
              briefId: res.briefId,
              generationId: res.generationId,
              notices: res.notices,
              guidance: res.guidance,
              capabilityName: res.capabilityName,
            }
          : { kind: 'suppressed', admission: res.admission };
      }

      const res = await aiApi.generateEmails({ ...shared, framework: data.option, campaignId });
      return res.content
        ? {
            kind: 'single',
            content: res.content,
            alternatives: res.alternatives,
            admission: res.admission,
            briefId: res.briefId,
            generationId: res.generationId,
            notices: res.notices,
            guidance: res.guidance,
            capabilityName: res.capabilityName,
          }
        : { kind: 'suppressed', admission: res.admission };
    },
    onSuccess: (data) => {
      setResult(data);
      void queryClient.invalidateQueries({ queryKey: qk.usageSummary });
      // The self-serve demo's lifetime counter is a different number from the
      // daily one above, and the pill reads it whenever the tenant is that demo.
      void queryClient.invalidateQueries({ queryKey: qk.demoQuota });
      void queryClient.invalidateQueries({ queryKey: qk.generatedEmails() });
    },
  });

  useEffect(() => {
    if (result && !generateMutation.isPending) {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [result, generateMutation.isPending]);

  const handleSubmit = (data: ProspectFormData) => {
    setResult(null);
    generateMutation.mutate({ form: data });
  };

  // A second attempt at the same request. It spends a demo slot like any other
  // generation — enforceDemoLimit does not know the difference, and a free retry
  // would be a way around the limit.
  const handleRegenerate = (): void => {
    const form = lastFormRef.current;
    if (!form) return;
    const previousId = result && result.kind !== 'suppressed' ? result.generationId : null;
    setResult(null);
    generateMutation.mutate({ form, ...(previousId ? { regeneratedFromId: previousId } : {}) });
  };

  const hasOutput = generateMutation.isPending || !!result;

  return (
    <div className="mx-auto w-[min(1200px,92%)] py-8">
      <PageHeader
        className="mb-6"
        title={t('title')}
        description={t('subtitle')}
        actions={
          isDemo ? (
            <DemoUsagePill
              used={emailsUsedToday}
              limit={demoEmailLimit}
              className="font-medium"
              label={t('demoUsage', { used: emailsUsedToday, limit: demoEmailLimit })}
              hint={t('demoLimit')}
            />
          ) : undefined
        }
      />

      {/*
        Two columns (A1): the form on the left, the draft on the right, and the draft is the hero.
        It used to be one column with the form on top, which meant the thing the seller came for
        appeared below the fold and every regeneration scrolled the page.

        The right column collapses away entirely until there is something in it, so a first visit is
        still a single form rather than a form beside an empty panel apologising for itself.
      */}
      <div className={hasOutput ? 'grid items-start gap-6 lg:grid-cols-[minmax(0,24rem)_1fr]' : ''}>
        <div className={hasOutput ? 'lg:sticky lg:top-24 space-y-4' : 'space-y-4'}>
          {campaign && (
            <div className="rounded-card border border-brand-border bg-brand-surface px-4 py-3">
              <p className="mb-1 text-label font-semibold text-brand-on">
                {t('campaignActive', { name: campaign.name })}
              </p>
              <p className="text-label text-content-secondary">
                {t('campaignDescription', { product: campaign.context.productName || t('campaignDefaultProduct') })}
              </p>
            </div>
          )}

          {locationState?.signal && (
            <div className="rounded-card border border-brand-border bg-brand-surface px-4 py-3">
              <p className="mb-1 text-label font-semibold text-brand-on">
                {t('signalPrefilled')}
              </p>
              <p className="text-label text-content-secondary">{locationState.signal.summary}</p>
            </div>
          )}

          {generateMutation.error && (
            <div role="alert" className="rounded-card border border-danger-border bg-danger-surface px-4 py-3 text-label text-danger-on">
              {/* The validators reject in English from the gateway. These two are
                  the failures a seller can actually hit, so they get translated
                  text saying what to do rather than the raw server string. */}
              {generateMutation.error instanceof GatewayError &&
              (generateMutation.error.code === 'EMAIL_FAILED_VALIDATION' ||
                generateMutation.error.code === 'SEQUENCE_GENERATION_FAILED')
                ? t(`errors.${generateMutation.error.code}`)
                : (generateMutation.error as Error).message}
            </div>
          )}

          <div className="rounded-panel border border-brand-border bg-surface-card/60 p-5 backdrop-blur-card">
            <ProspectForm
              onSubmit={handleSubmit}
              isLoading={generateMutation.isPending}
              defaultValues={defaultValues}
              autoSubmit={autoRunRef.current}
              researchRef={
                researchRef.current
                  ? { runId: researchRef.current.runId, signalId: researchRef.current.signalId }
                  : null
              }
            />
          </div>
        </div>

        {hasOutput && (
          <div ref={resultRef} className="min-w-0">
            {generateMutation.isPending && (
              <DraftSkeleton label={t('preview.crafting')} />
            )}

            {result && !generateMutation.isPending && (
              <>
                {result.kind !== 'suppressed' && (
                  <EvidenceNotices
                    notices={result.notices}
                    guidance={result.guidance}
                    capabilityName={result.capabilityName}
                  />
                )}
                {result.admission && (
                  <AdmissionPanel admission={result.admission} suppressed={result.kind === 'suppressed'} />
                )}
                {result.kind === 'sequence' && (
                  <SequencePreview
                    sequence={result.sequence}
                    importId={result.importId}
                    prospect={result.prospect}
                  />
                )}
                {result.kind === 'single' &&
                  (result.alternatives && result.alternatives.length > 0 ? (
                    <VariantPicker
                      primary={result.content}
                      alternatives={result.alternatives}
                      briefId={result.briefId ?? undefined}
                      campaignId={campaignId}
                      framework={lastFrameworkRef.current}
                      admission={result.admission}
                    />
                  ) : (
                    <EmailDraftPreview content={result.content} />
                  ))}

                {/* Only ask about output that exists — a suppressed request has
                    nothing to judge. */}
                {result.kind !== 'suppressed' && (
                  <FeedbackBar
                    feature={result.kind === 'sequence' ? 'sequences' : 'generate'}
                    generationId={result.generationId}
                    emails={
                      result.kind === 'sequence'
                        ? result.sequence.map((email) => ({
                            position: email.email,
                            sendDay: email.sendDay,
                            type: email.type,
                            subject: email.subject,
                            body: email.body,
                          }))
                        : [{ position: 1, body: result.content }]
                    }
                    onRegenerate={handleRegenerate}
                  />
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
