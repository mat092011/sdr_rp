import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { aiPromptsApi, type AiPromptRow } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import { Spinner } from '../../../components/ui';
import { PromptsRepoNotice } from './PromptsRepoNotice';

type Props = {
  category: 'generate' | 'research' | 'sequences' | 'coach' | 'campaign_chat';
};

/**
 * Read-only. Prompts live in the sdr_rp_prompts repo and ship through its own gated pipeline, so
 * there is no save path here — editing in place would immediately diverge from the source of truth.
 */
export function AiPromptsTab({ category }: Props) {
  const { t } = useTranslation('admin');

  const { data, isLoading } = useQuery({
    queryKey: qk.aiPrompts,
    queryFn: () => aiPromptsApi.list(),
    ...STATIC_QUERY,
  });

  const filtered = useMemo(
    () => (data?.prompts ?? []).filter((p) => p.category === category),
    [data, category],
  );

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PromptsRepoNotice promptsVersion={data?.promptsVersion} />
      {filtered.length === 0 ? (
        <p className="text-sm text-content-faint italic py-8 text-center">
          {t('superAdmin.aiPrompts.empty')}
        </p>
      ) : (
        filtered.map((p) => <AiPromptCard key={p.promptKey} prompt={p} />)
      )}
    </div>
  );
}

function AiPromptCard({ prompt }: { prompt: AiPromptRow }) {
  return (
    <div className="bg-surface-card border border-brand/15 rounded-xl p-4 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-content-primary truncate">{prompt.promptKey}</p>
          {prompt.description && (
            <p className="text-xs text-content-faint mt-0.5">{prompt.description}</p>
          )}
        </div>
        <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-surface-input/60 text-content-muted border border-brand/15 shrink-0">
          {prompt.category}
        </span>
      </div>

      <div className="bg-surface-input/60 border border-brand/15 rounded-lg px-3 py-2 text-xs text-content-secondary font-mono whitespace-pre-wrap max-h-48 overflow-y-auto">
        {prompt.promptText}
      </div>
    </div>
  );
}
