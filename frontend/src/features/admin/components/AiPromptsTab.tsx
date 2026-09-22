import { useMemo } from 'react';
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
          No prompts defined for this category.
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

      {/* Whether editing this prompt can actually change anything. A field that
          looks live but is read by no route once cost days of debugging in the
          wrong layer, so the state is stated rather than implied. */}
      {prompt.usage && (
        <div className="space-y-1">
          {prompt.usage.routes.length === 0 ? (
            // Was three inline declarations built from the `--warn-*` plumbing triples, which is
            // what `warning-surface` / `-border` / `-on` are for; the ratchet reads classes, so an
            // open-coded `style` is invisible to it and only a read finds it.
            <p className="text-xs px-2 py-1 rounded-sm border border-warning-border bg-warning-surface text-warning-on">
              Not read by any route — editing this has no effect at runtime.
            </p>
          ) : (
            <p className="text-xs text-content-muted">
              <span className="text-content-faint">Read by </span>
              <span className="font-mono">{prompt.usage.routes.join(', ')}</span>
            </p>
          )}

          {prompt.usage.placeholders.length > 0 && (
            <p className="text-xs text-content-muted">
              <span className="text-content-faint">Supplied placeholders: </span>
              <span className="font-mono">
                {prompt.usage.placeholders.map((p) => `{{${p}}}`).join(' ')}
              </span>
            </p>
          )}

          {/* An unsupplied token silently deletes its section at render time. */}
          {prompt.usage.unsuppliedPlaceholders.length > 0 && (
            <p className="text-xs text-warning-on">
              No route supplies{' '}
              {prompt.usage.unsuppliedPlaceholders.map((p) => `{{${p}}}`).join(' ')} — it renders
              empty, deleting that part of the prompt.
            </p>
          )}
        </div>
      )}

      {/* `tabIndex` because this scrolls: a prompt runs past 12rem often enough that the box is the
          only way to read the rest of it, and an unfocusable scroll container cannot be scrolled
          from the keyboard at all. The label is what tells you which prompt you landed in. */}
      <div
        tabIndex={0}
        aria-label={`Prompt text: ${prompt.promptKey}`}
        className="bg-surface-input/60 border border-brand/15 rounded-lg px-3 py-2 text-xs text-content-secondary font-mono whitespace-pre-wrap max-h-48 overflow-y-auto"
      >
        {prompt.promptText}
      </div>
    </div>
  );
}
