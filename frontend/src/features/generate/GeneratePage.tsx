import { useState, useRef, useEffect } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ProspectForm } from './ProspectForm';
import { EmailDraftPreview } from './EmailDraftPreview';
import { aiApi, usageApi, campaignApi } from '../../api/gateway';
import { useTenant } from '../../contexts/TenantContext';
import { qk } from '../../api/queryKeys';
import type { EmailFramework, Signal } from '../../types';
import type { ProspectFormData } from './ProspectForm';

interface LocationState {
  signal?: Signal;
  campaignId?: string;
}

const CARD_STYLE = {
  background: 'rgba(8, 16, 48, 0.6)',
  border: '1px solid rgb(var(--brand-rgb) / 0.15)',
  backdropFilter: 'blur(16px)',
  WebkitBackdropFilter: 'blur(16px)',
};

export function GeneratePage() {
  const { t } = useTranslation('generate');
  const { tenant, isDemo } = useTenant();
  const queryClient = useQueryClient();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const locationState = location.state as LocationState | null;
  const campaignId = locationState?.campaignId ?? searchParams.get('campaignId') ?? undefined;

  const { data: campaign } = useQuery({
    queryKey: ['campaign', campaignId],
    queryFn: () => campaignApi.get(campaignId!),
    enabled: !!campaignId,
  });

  const [result, setResult] = useState<{ content: string; framework: EmailFramework } | null>(null);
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

  const defaultValues: Partial<ProspectFormData> = locationState?.signal
    ? {
        signal: locationState.signal.summary,
        framework: locationState.signal.suggestedFramework,
      }
    : {};

  const generateMutation = useMutation({
    mutationFn: (data: ProspectFormData) =>
      aiApi.generateEmails({
        prospectName: data.prospectName,
        prospectTitle: data.prospectTitle,
        prospectCompany: data.prospectCompany,
        signal: data.signal || undefined,
        socialProof: data.socialProof || undefined,
        framework: data.framework,
        senderName: data.senderName || undefined,
        senderTitle: data.senderTitle || undefined,
        campaignId,
      }),
    onSuccess: (data) => {
      setResult({ content: data.content, framework: data.framework });
      void queryClient.invalidateQueries({ queryKey: qk.usageSummary });
    },
  });

  useEffect(() => {
    if (generateMutation.isPending) {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [generateMutation.isPending]);

  const handleSubmit = (data: ProspectFormData) => {
    setResult(null);
    generateMutation.mutate(data);
  };

  return (
    <div className="max-w-[min(960px,92%)] mx-auto px-[clamp(1rem,2.5vw,2rem)] py-8">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-50">{t('title')}</h1>
          <p className="text-sm text-brand-300 mt-1">{t('subtitle')}</p>
        </div>

        {isDemo && (
          <div className="flex-shrink-0 sm:ml-4 sm:text-right">
            <div
              className={`text-sm font-medium px-3 py-1.5 rounded-lg ${
                emailsUsedToday >= demoEmailLimit
                  ? 'text-red-300'
                  : 'text-amber-300'
              }`}
              style={{
                background: emailsUsedToday >= demoEmailLimit
                  ? 'rgba(220, 38, 38, 0.15)'
                  : 'rgba(217, 119, 6, 0.15)',
                border: emailsUsedToday >= demoEmailLimit
                  ? '1px solid rgba(220, 38, 38, 0.3)'
                  : '1px solid rgba(217, 119, 6, 0.3)',
              }}
            >
              {t('demoUsage', { used: emailsUsedToday, limit: demoEmailLimit })}
            </div>
            <p className="text-xs text-brand-400 mt-1">{t('demoLimit')}</p>
          </div>
        )}
      </div>

      {campaign && (
        <div
          className="mb-4 rounded-xl px-4 py-3"
          style={{ background: 'rgba(0, 51, 230, 0.12)', border: '1px solid rgba(0, 51, 230, 0.3)' }}
        >
          <p className="text-xs font-semibold text-brand-300 uppercase tracking-wide mb-1">
            {t('campaignActive', { name: campaign.name })}
          </p>
          <p className="text-sm text-[#b9cdff]">
            {t('campaignDescription', { product: campaign.context.productName || t('campaignDefaultProduct') })}
          </p>
        </div>
      )}

      {locationState?.signal && (
        <div
          className="mb-6 rounded-xl px-4 py-3"
          style={{
            background: 'rgba(0, 51, 230, 0.12)',
            border: '1px solid rgba(0, 51, 230, 0.3)',
          }}
        >
          <p className="text-xs font-semibold text-brand-300 uppercase tracking-wide mb-1">
            {t('signalPrefilled')}
          </p>
          <p className="text-sm text-[#b9cdff]">{locationState.signal.summary}</p>
        </div>
      )}

      {generateMutation.error && (
        <div
          className="mb-6 rounded-xl px-4 py-3 text-sm text-red-300"
          style={{ background: 'rgba(220, 38, 38, 0.1)', border: '1px solid rgba(220, 38, 38, 0.25)' }}
        >
          {(generateMutation.error as Error).message}
        </div>
      )}

      <div className="rounded-2xl p-6" style={CARD_STYLE}>
        <ProspectForm
          onSubmit={handleSubmit}
          isLoading={generateMutation.isPending}
          defaultValues={defaultValues}
        />
      </div>

      {(generateMutation.isPending || result) && (
        <div ref={resultRef} className="mt-8">
          {generateMutation.isPending && (
            <div
              className="rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-3"
              style={CARD_STYLE}
            >
              <div
                className="w-8 h-8 rounded-full animate-spin"
                style={{ border: '3px solid rgb(var(--brand-rgb) / 0.2)', borderTopColor: '#00b4ff' }}
              />
              <p className="text-sm text-brand-300">{t('preview.crafting')}</p>
            </div>
          )}

          {result && !generateMutation.isPending && (
            <EmailDraftPreview content={result.content} framework={result.framework} />
          )}
        </div>
      )}
    </div>
  );
}
