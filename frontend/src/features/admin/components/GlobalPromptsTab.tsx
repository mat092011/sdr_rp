import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { trainPromptsApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import { Spinner } from '../../../components/ui';
import { SYSTEM_PROMPT_META } from './promptMeta';
import { MATRIX_CALL_TYPES, MATRIX_DIFFICULTIES } from './matrixOptions';
import { PromptsRepoNotice } from './PromptsRepoNotice';

type GlobalTab = 'system' | 'matrix';

/**
 * Read-only. Train prompts live in the sdr_rp_prompts repo; there are no per-tenant overrides any
 * more, so every tenant sees exactly this text.
 */
function PromptCard({ label, description, text }: { label: string; description?: string; text: string }) {
  return (
    <div className="bg-surface-card border border-brand/15 rounded-xl p-4 space-y-2">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-content-primary">{label}</span>
        {!text && (
          <span className="text-xs px-1.5 py-0.5 rounded-full bg-danger-surface text-danger-on border border-danger-border">
            empty
          </span>
        )}
      </div>
      {description && <p className="text-xs text-content-faint">{description}</p>}
      <div className="bg-surface-input/60 border border-brand/15 rounded-lg px-3 py-2 text-xs text-content-secondary font-mono whitespace-pre-wrap max-h-48 overflow-y-auto">
        {text}
      </div>
    </div>
  );
}

export function GlobalPromptsTab() {
  const [activeTab, setActiveTab] = useState<GlobalTab>('matrix');

  const { data, isLoading } = useQuery({
    queryKey: qk.trainPromptGlobals,
    queryFn: () => trainPromptsApi.getGlobalDefaults(),
    ...STATIC_QUERY,
  });

  const promptMap = Object.fromEntries((data?.prompts ?? []).map((g) => [g.promptKey, g.promptText]));

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PromptsRepoNotice promptsVersion={data?.promptsVersion} />

      <div className="flex items-center gap-1 p-1 bg-surface-input/60 rounded-lg w-fit">
        {([['matrix', 'Behavior Matrix'], ['system', 'System Prompts']] as [GlobalTab, string][]).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${activeTab === id ? 'bg-surface-card text-content-primary' : 'text-content-muted hover:text-content-primary'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'matrix' && (
        <div className="space-y-4">
          <p className="text-sm text-content-muted">
            Prospect behaviour per cell (call type × difficulty).
          </p>
          {MATRIX_CALL_TYPES.map((ct) =>
            MATRIX_DIFFICULTIES.map((d) => {
              const key = `chat_matrix_${ct.id}_${d.id}`;
              return (
                <PromptCard
                  key={key}
                  label={`${ct.label} — ${d.label}`}
                  description={key}
                  text={promptMap[key] ?? ''}
                />
              );
            }),
          )}
        </div>
      )}

      {activeTab === 'system' && (
        <div className="max-w-2xl space-y-4">
          {SYSTEM_PROMPT_META.map(({ key, label, description }) => (
            <PromptCard key={key} label={label} description={description} text={promptMap[key] ?? ''} />
          ))}
        </div>
      )}
    </div>
  );
}
