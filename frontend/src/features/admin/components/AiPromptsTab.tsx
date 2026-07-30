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
      <p className="text-sm text-content-faint italic py-8 text-center">
        {t('superAdmin.aiPrompts.empty')}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-content-muted">{t('superAdmin.aiPrompts.intro')}</p>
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

      {/* Whether editing this prompt can actually change anything. A field that
          looks live but is read by no route once cost days of debugging in the
          wrong layer, so the state is stated rather than implied. */}
      {prompt.usage && (
        <div className="space-y-1">
          {prompt.usage.routes.length === 0 ? (
            <p
              className="text-xs px-2 py-1 rounded"
              style={{
                background: 'rgb(var(--warn-rgb) / 0.1)',
                border: '1px solid rgb(var(--warn-rgb) / 0.25)',
                color: 'rgb(var(--warn-text))',
              }}
            >
              {t('aiPrompts.notRead')}
            </p>
          ) : (
            <p className="text-xs text-content-muted">
              <span className="text-content-faint">{t('aiPrompts.readBy')} </span>
              <span className="font-mono">{prompt.usage.routes.join(', ')}</span>
            </p>
          )}

          {prompt.usage.placeholders.length > 0 && (
            <p className="text-xs text-content-muted">
              <span className="text-content-faint">{t('aiPrompts.placeholders')} </span>
              <span className="font-mono">
                {prompt.usage.placeholders.map((p) => `{{${p}}}`).join(' ')}
              </span>
            </p>
          )}

          {/* An unsupplied token silently deletes its section at render time. */}
          {prompt.usage.unsuppliedPlaceholders.length > 0 && (
            <p className="text-xs" style={{ color: 'rgb(var(--warn-text))' }}>
              {t('aiPrompts.unsupplied', {
                tokens: prompt.usage.unsuppliedPlaceholders.map((p) => `{{${p}}}`).join(' '),
              })}
            </p>
          )}
        </div>
      )}

      {isEditing ? (
        <div className="space-y-3">
          <textarea
            rows={Math.min(24, Math.max(8, (editValue.match(/\n/g)?.length ?? 0) + 2))}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            className="w-full bg-surface-input/60 border border-brand/20 rounded-lg px-3 py-2 text-sm text-content-primary font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y"
          />
          <div className="flex items-center justify-between text-xs">
            <span className={editValue.length > MAX_AI_PROMPT ? 'text-red-400' : 'text-content-faint'}>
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
              className="px-3 py-1.5 text-content-muted text-xs font-medium rounded-lg hover:bg-brand/10"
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
          className="bg-surface-input/60 border border-brand/15 rounded-lg px-3 py-2 text-xs text-content-secondary font-mono whitespace-pre-wrap max-h-48 overflow-y-auto cursor-pointer hover:border-brand/40 transition-colors"
          onClick={() => setEditValue(prompt.promptText)}
        >
          {prompt.promptText
            ? prompt.promptText
            : <span className="italic text-content-faint">{t('superAdmin.aiPrompts.clickToEdit')}</span>}
        </div>
      )}

      {saved && !isEditing && <p className="text-xs text-green-400">{t('superAdmin.aiPrompts.saved')}</p>}
    </div>
  );
}
