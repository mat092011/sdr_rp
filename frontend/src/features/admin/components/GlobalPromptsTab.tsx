import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { trainPromptsApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import { Spinner, Badge } from '../../../components/ui';
import { ToggleGroup, ToggleGroupItem } from '../../../components/ui/base';
import { SYSTEM_PROMPT_META } from './promptMeta';
import { MATRIX_CALL_TYPES, MATRIX_DIFFICULTIES } from './matrixOptions';
import { PromptsRepoNotice } from './PromptsRepoNotice';
import { PromptTextBox } from './PromptTextBox';

const VIEWS = [
  { id: 'matrix', label: 'Behavior Matrix' },
  { id: 'system', label: 'System Prompts' },
] as const;

type GlobalTab = (typeof VIEWS)[number]['id'];

function isView(value: string | undefined): value is GlobalTab {
  return VIEWS.some((v) => v.id === value);
}

/**
 * Read-only. Train prompts live in the sdr_rp_prompts repo; there are no per-tenant overrides any
 * more, so every tenant sees exactly this text.
 */
function PromptCard({ label, description, text }: { label: string; description?: string; text: string }) {
  return (
    <div className="bg-surface-card border border-brand/15 rounded-xl p-4 space-y-2">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-content-primary">{label}</span>
        {/* A missing prompt is an operational alarm — the deployed artifact does not carry this key
            and the feature behind it is running on nothing. It says so in a word as well as in red,
            which is what keeps it legible to anyone who cannot use the colour. */}
        {!text && (
          <Badge className="bg-danger-surface text-danger-on border border-danger-border">empty</Badge>
        )}
      </div>
      {description && <p className="text-xs text-content-faint">{description}</p>}
      <PromptTextBox label={label} text={text} />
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

      {/* The second open-coded toggle pill on this screen, nested inside the first: same track,
          same raised active item, same two buttons with nothing to say which one is pressed. */}
      <ToggleGroup
        value={[activeTab]}
        onValueChange={(next) => {
          const picked = next[0];
          if (isView(picked)) setActiveTab(picked);
        }}
        aria-label="Train prompt view"
      >
        {VIEWS.map(({ id, label }) => (
          <ToggleGroupItem key={id} value={id}>
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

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
