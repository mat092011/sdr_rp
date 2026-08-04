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
import { cardClass } from '../../lib/styles';
import { DemoUsagePill } from '../../components/ui';
import type { AdmissionDecision, SequenceEmail, Signal, EvidenceNotice, EvidenceGuidance } from '../../types';
import type { GenerateOption, ProspectFormData } from './ProspectForm';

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
  const campaignId = assistantPrefillRef.current?.campaignId ?? locationState?.campaignId ?? searchParams.get('campaignId') ?? undefined;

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

  const emailsUsedToday = (usageSummary?.today as { emails_generated?: number } | null)?.emails_generated ?? 0;
  const demoEmailLimit = tenant?.demoLimits?.emailsPerDay ?? 3;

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

  return (
    <div className="max-w-[min(960px,92%)] mx-auto px-[clamp(1rem,2.5vw,2rem)] py-8">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-content-primary">{t('title')}</h1>
          <p className="text-sm text-content-muted mt-1">{t('subtitle')}</p>
        </div>

        {isDemo && (
          <div className="flex-shrink-0 sm:ml-4 sm:text-right">
            <DemoUsagePill
              used={emailsUsedToday}
              limit={demoEmailLimit}
              className="font-medium"
              label={t('demoUsage', { used: emailsUsedToday, limit: demoEmailLimit })}
              hint={t('demoLimit')}
            />
          </div>
        )}
      </div>

      {campaign && (
        <div
          className="mb-4 rounded-xl px-4 py-3"
          style={{ background: 'rgb(var(--brand-600-rgb) / 0.12)', border: '1px solid rgb(var(--brand-600-rgb) / 0.3)' }}
        >
          <p className="text-xs font-semibold text-content-muted uppercase tracking-wide mb-1">
            {t('campaignActive', { name: campaign.name })}
          </p>
          <p className="text-sm text-content-secondary">
            {t('campaignDescription', { product: campaign.context.productName || t('campaignDefaultProduct') })}
          </p>
        </div>
      )}

      {locationState?.signal && (
        <div
          className="mb-6 rounded-xl px-4 py-3"
          style={{
            background: 'rgb(var(--brand-600-rgb) / 0.12)',
            border: '1px solid rgb(var(--brand-600-rgb) / 0.3)',
          }}
        >
          <p className="text-xs font-semibold text-content-muted uppercase tracking-wide mb-1">
            {t('signalPrefilled')}
          </p>
          <p className="text-sm text-content-secondary">{locationState.signal.summary}</p>
        </div>
      )}

      {generateMutation.error && (
        <div
          className="mb-6 rounded-xl px-4 py-3 text-sm text-red-300"
          style={{ background: 'rgb(var(--error-rgb) / 0.1)', border: '1px solid rgb(var(--error-rgb) / 0.25)' }}
        >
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

      <div className={`${cardClass} rounded-2xl p-6`}>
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

      {(generateMutation.isPending || result) && (
        <div ref={resultRef} className="mt-8">
          {generateMutation.isPending && (
            <div className={`${cardClass} rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-3`}>
              <div
                className="w-8 h-8 rounded-full animate-spin"
                style={{ border: '3px solid rgb(var(--brand-rgb) / 0.2)', borderTopColor: '#00b4ff' }}
              />
              <p className="text-sm text-content-muted">{t('preview.crafting')}</p>
            </div>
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
  );
}
