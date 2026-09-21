import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { modelConfigApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY } from '../../../api/queryDefaults';
import { useFormMutation } from '../../../hooks/useFormMutation';
import { useTransientFlag } from '../../../hooks/useTransientFlag';
import { Spinner, FormError, Badge } from '../../../components/ui';
import { btnPrimary, inputClass } from '../../../lib/styles';

// Kept in English like the neighbouring AI Configuration modal: this is a super-admin-only surface,
// and the values on it (model ids, provider names) are untranslatable anyway.
export function ModelConfigTab() {
  const queryClient = useQueryClient();
  const [model, setModel] = useState('');
  const [fallbacks, setFallbacks] = useState('');
  const [sort, setSort] = useState<'' | 'price' | 'throughput'>('');
  const [saved, flashSaved] = useTransientFlag(3000);

  const { data, isLoading } = useQuery({
    queryKey: qk.adminModelConfig,
    queryFn: () => modelConfigApi.get(),
    ...ADMIN_LIVE_QUERY,
  });

  // Seed the form from the server once it arrives. `source === 'env'` leaves the model box empty on
  // purpose — a prefilled default is indistinguishable from a deliberate override, and saving it
  // would silently pin the env value so a later env change stopped taking effect.
  useEffect(() => {
    if (!data) return;
    setModel(data.text.source === 'db' ? data.text.model : '');
    setFallbacks((data.text.routing?.fallbacks ?? []).join('\n'));
    setSort(data.text.routing?.sort ?? '');
  }, [data]);

  const { mutate, isPending, errorMessage } = useFormMutation({
    mutationFn: () => modelConfigApi.set({
      model: model.trim(),
      fallbacks: fallbacks.split('\n').map((line) => line.trim()).filter(Boolean),
      sort: sort || null,
    }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.adminModelConfig });
      flashSaved();
    },
  });

  if (isLoading) return <div className="flex justify-center py-16"><Spinner /></div>;

  return (
    <div className="max-w-2xl">
      <p className="text-sm text-content-muted mb-3">
        The model used for email generation, sequences, campaign chat and the assistant. Applies to every
        tenant, takes effect within a minute, and needs no restart. Train and the coach report keep their
        own models from gateway env; research, transcription and audio are provider-locked.
      </p>

      {/* A model id is only valid for the provider that will receive it, and the provider comes from
          gateway env — invisible from here. Showing it is what stops an OpenRouter id being set on a
          gateway pointed at official OpenAI, which 404s every generation. */}
      <div className="mb-5 rounded-lg border border-brand/15 bg-surface-input/40 px-3 py-2 text-xs text-content-muted">
        Text provider: <span className="font-mono text-content-primary">{data?.provider}</span> (
        <span className="font-mono">AI_TEXT_PROVIDER</span>, gateway env)
        {data?.provider !== 'openai-compatible' && (
          <span className="block mt-1 text-warning-on">
            Vendor-prefixed ids such as <span className="font-mono">deepseek/deepseek-v4-flash-0731</span> need{' '}
            <span className="font-mono">openai-compatible</span> and will be rejected on save.
          </span>
        )}
      </div>

      <FormError message={errorMessage} className="mb-4" />
      {saved && <div className="mb-4 rounded-lg px-3 py-2 text-sm bg-success-surface text-success-on">Model configuration saved.</div>}

      <div className="space-y-5">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-sm font-medium text-content-muted">Text model</label>
            <Badge className={data?.text.source === 'db' ? 'bg-success-surface text-success-on' : 'bg-surface-input text-content-muted'}>
              {data?.text.source === 'db' ? 'Override active' : 'Env default'}
            </Badge>
          </div>
          <input
            type="text"
            value={model}
            onChange={(event) => setModel(event.target.value)}
            placeholder={data?.text.model ?? ''}
            className={`w-full ${inputClass} font-mono`}
          />
          <p className="text-xs text-content-faint mt-1">
            Currently running <span className="font-mono">{data?.text.model}</span>. Leave blank to follow the
            gateway env default. On OpenRouter the id is vendor-prefixed, e.g.{' '}
            <span className="font-mono">anthropic/claude-opus-4.5</span>.
          </p>
        </div>

        <div>
          <label className="text-sm font-medium text-content-muted mb-1 block">Fallback models (OpenRouter only)</label>
          <textarea
            value={fallbacks}
            onChange={(event) => setFallbacks(event.target.value)}
            rows={3}
            placeholder={'one model id per line\nmax 3'}
            className={`w-full ${inputClass} font-mono`}
          />
          <p className="text-xs text-content-faint mt-1">
            Tried in order when the primary model errors — rate limit, downtime, context length. Ignored by
            every endpoint that is not OpenRouter. Each extra entry is another sequential attempt, so keep
            the list short.
          </p>
        </div>

        <div>
          <label className="text-sm font-medium text-content-muted mb-1 block">Provider preference (OpenRouter only)</label>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as '' | 'price' | 'throughput')}
            className={`w-full ${inputClass}`}
          >
            <option value="">Default (OpenRouter balances price and uptime)</option>
            <option value="price">Cheapest provider</option>
            <option value="throughput">Fastest provider</option>
          </select>
          <p className="text-xs text-content-faint mt-1">
            Chooses between the providers serving the model above. It does not change which model runs.
          </p>
        </div>
      </div>

      <div className="mt-6">
        <button onClick={() => mutate()} disabled={isPending} className={btnPrimary}>
          {isPending ? 'Saving...' : 'Save model configuration'}
        </button>
      </div>
    </div>
  );
}
