import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { aiPromptsApi, type AiPromptRow } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { Spinner } from '../../../components/ui';
import { MAX_AI_PROMPT, validatePromptText, validationMessage } from '../utils/promptValidation';

type Props = {
  category: 'generate' | 'research' | 'sequences' | 'coach' | 'campaign_chat';
};

export function AiPromptsTab({ category }: Props) {
  const { t } = useTranslation('admin');
  const queryClient = useQueryClient();

  const { data: prompts = [], isLoading } = useQuery({
    queryKey: qk.aiPrompts,
    queryFn: () => aiPromptsApi.list(),
  });

  const filtered = useMemo(
    () => prompts.filter((p) => p.category === category),
    [prompts, category],
  );

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }

  if (filtered.length === 0) {
    return (
      <p className="text-sm text-gray-500 italic py-8 text-center">
        {t('superAdmin.aiPrompts.empty')}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-400">{t('superAdmin.aiPrompts.intro')}</p>
      {filtered.map((p) => (
        <AiPromptCard key={p.promptKey} prompt={p} queryClient={queryClient} />
      ))}
    </div>
  );
}

function AiPromptCard({
  prompt,
  queryClient,
}: {
  prompt: AiPromptRow;
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  const { t } = useTranslation('admin');
  const [editValue, setEditValue] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const isEditing = editValue !== null;
  const validation = validatePromptText(editValue ?? '', MAX_AI_PROMPT);
  const validationMsg = validationMessage(validation, t);

  const saveMutation = useMutation({
    mutationFn: (text: string) => aiPromptsApi.update(prompt.promptKey, text),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.aiPrompts });
      setEditValue(null);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  return (
    <div className="bg-gray-900 border border-gray-700 rounded-xl p-4 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-white truncate">{prompt.promptKey}</p>
          {prompt.description && (
            <p className="text-xs text-gray-500 mt-0.5">{prompt.description}</p>
          )}
        </div>
        <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-gray-800 text-gray-400 border border-gray-700 shrink-0">
          {prompt.category}
        </span>
      </div>

      {isEditing ? (
        <div className="space-y-3">
          <textarea
            rows={Math.min(24, Math.max(8, (editValue.match(/\n/g)?.length ?? 0) + 2))}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y"
          />
          <div className="flex items-center justify-between text-xs">
            <span className={editValue.length > MAX_AI_PROMPT ? 'text-red-400' : 'text-gray-500'}>
              {t('superAdmin.aiPrompts.validation.charCount', { count: editValue.length, max: MAX_AI_PROMPT })}
            </span>
            {validationMsg && <span className="text-red-400">{validationMsg}</span>}
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => saveMutation.mutate(editValue)}
              disabled={saveMutation.isPending || !validation.ok}
              className="px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50"
            >
              {saveMutation.isPending ? t('superAdmin.aiPrompts.saving') : t('superAdmin.aiPrompts.save')}
            </button>
            <button
              onClick={() => setEditValue(null)}
              className="px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800"
            >
              {t('superAdmin.aiPrompts.cancel')}
            </button>
          </div>
          {saveMutation.isError && (
            <p className="text-xs text-red-400">
              {(saveMutation.error as Error).message}
            </p>
          )}
        </div>
      ) : (
        <div
          className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-300 font-mono whitespace-pre-wrap max-h-48 overflow-y-auto cursor-pointer hover:border-gray-500 transition-colors"
          onClick={() => setEditValue(prompt.promptText)}
        >
          {prompt.promptText
            ? prompt.promptText
            : <span className="italic text-gray-600">{t('superAdmin.aiPrompts.clickToEdit')}</span>}
        </div>
      )}

      {saved && !isEditing && <p className="text-xs text-green-400">{t('superAdmin.aiPrompts.saved')}</p>}
    </div>
  );
}
