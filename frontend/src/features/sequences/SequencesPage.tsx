import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { SequenceForm, type SequenceFormData } from './SequenceForm';
import { SequencePreview } from './SequencePreview';
import { aiApi, usageApi } from '../../api/gateway';
import { useTenant } from '../../contexts/TenantContext';
import { qk } from '../../api/queryKeys';
import { cardClass } from '../../lib/styles';
import { DemoUsagePill } from '../../components/ui';
import type { SequenceEmail } from '../../types';

export function SequencesPage() {
  const { t } = useTranslation('sequences');
  const { tenant, isDemo } = useTenant();
  const queryClient = useQueryClient();
  const [result, setResult] = useState<SequenceEmail[] | null>(null);

  const { data: usageSummary } = useQuery({
    queryKey: qk.usageSummary,
    queryFn: () => usageApi.getSummary(),
    enabled: isDemo,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });

  const emailsUsedToday = (usageSummary?.today as { emails_generated?: number } | null)?.emails_generated ?? 0;
  const demoEmailLimit = tenant?.demoLimits?.emailsPerDay ?? 3;

  const mutation = useMutation({
    mutationFn: (data: SequenceFormData) =>
      aiApi.sequences({
        prospectName: data.prospectName,
        prospectTitle: data.prospectTitle,
        prospectCompany: data.prospectCompany,
        signal: data.signal || undefined,
        socialProof: data.socialProof || undefined,
        senderName: data.senderName || undefined,
        senderTitle: data.senderTitle || undefined,
      }),
    onSuccess: (data) => {
      setResult(data.sequence);
      void queryClient.invalidateQueries({ queryKey: qk.usageSummary });
    },
  });

  const handleSubmit = (data: SequenceFormData) => {
    setResult(null);
    mutation.mutate(data);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-content-primary">{t('title')}</h1>
          <p className="text-sm text-content-muted mt-1">{t('subtitle')}</p>
        </div>

        {isDemo && (
          <div className="flex-shrink-0 ml-4 text-right">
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

      {mutation.error && (
        <div
          className="mb-6 rounded-xl px-4 py-3 text-sm text-red-300"
          style={{ background: 'rgb(var(--error-rgb) / 0.1)', border: '1px solid rgb(var(--error-rgb) / 0.25)' }}
        >
          {(mutation.error as Error).message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className={`${cardClass} rounded-2xl p-6`}>
          <SequenceForm onSubmit={handleSubmit} isLoading={mutation.isPending} />
        </div>

        <div>
          {mutation.isPending && (
            <div className={`${cardClass} rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-3`}>
              <div
                className="w-8 h-8 rounded-full animate-spin"
                style={{ border: '3px solid rgb(var(--brand-rgb) / 0.2)', borderTopColor: '#00b4ff' }}
              />
              <p className="text-sm text-content-muted">{t('preview.crafting')}</p>
            </div>
          )}

          {result && !mutation.isPending && <SequencePreview sequence={result} />}

          {!result && !mutation.isPending && (
            <div
              className="rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-2 h-full min-h-[200px]"
              style={{
                background: 'rgb(var(--surface-page) / 0.4)',
                border: '1px dashed rgb(var(--brand-rgb) / 0.25)',
              }}
            >
              <svg className="w-8 h-8 text-brand" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              <p className="text-sm text-brand">{t('preview.placeholder')}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
