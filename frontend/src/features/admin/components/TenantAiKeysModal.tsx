import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { tenantApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { useFormMutation } from '../../../hooks/useFormMutation';
import { useTransientFlag } from '../../../hooks/useTransientFlag';
import { Modal, FormError, Badge, Button, TextInput } from '../../../components/ui';
import type { Tenant } from '../../../types';

// A single fallback is normal (one transient provider error). An unbroken run means the primary engine
// is not working at all — which is exactly what a trailing space in the stored key produced, silently.
const FALLBACK_ALERT_THRESHOLD = 5;

export function TenantAiKeysModal({ tenant, onClose }: { tenant: Tenant; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [chatBaseUrl, setChatBaseUrl] = useState('');
  const [chatApiKey, setChatApiKey] = useState('');
  const [trainBaseUrl, setTrainBaseUrl] = useState('');
  const [trainApiKey, setTrainApiKey] = useState('');
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [cartesiaApiKey, setCartesiaApiKey] = useState('');
  const [deepgramApiKey, setDeepgramApiKey] = useState('');
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [clearKeys, setClearKeys] = useState<Record<string, boolean>>({});
  const [saved, flashSaved] = useTransientFlag(3000);
  const [platformKey, setPlatformKey] = useState(tenant.settings?.features?.usePlatformAiKey ?? false);

  const { data: status } = useQuery({
    queryKey: qk.aiKeyStatus(tenant.id), queryFn: () => tenantApi.getAiKeyStatus(tenant.id),
  });
  const platformKeyMutation = useMutation({
    mutationFn: (enabled: boolean) => tenantApi.setPlatformKeySharing(tenant.id, enabled),
    onSuccess: (_data, enabled) => {
      setPlatformKey(enabled);
      void queryClient.invalidateQueries({ queryKey: qk.tenants });
      void queryClient.invalidateQueries({ queryKey: qk.aiKeyStatus(tenant.id) });
    },
  });
  const { mutate, isPending, errorMessage } = useFormMutation({
    mutationFn: () => tenantApi.setAiKeys(tenant.id, {
      providers: [
        // null = delete the stored credential (gateway removes the row and busts its caches);
        // undefined = leave untouched.
        { provider: 'openai-compatible', baseUrl: chatBaseUrl || undefined, apiKey: clearKeys.chat ? null : chatApiKey || undefined },
        { provider: 'openai-compatible-train', baseUrl: trainBaseUrl || undefined, apiKey: clearKeys.train ? null : trainApiKey || undefined },
        { provider: 'openai', apiKey: clearKeys.openai ? null : openaiApiKey || undefined },
        { provider: 'cartesia', apiKey: clearKeys.cartesia ? null : cartesiaApiKey || undefined },
        { provider: 'deepgram', apiKey: clearKeys.deepgram ? null : deepgramApiKey || undefined },
      ],
    }),
    onSuccess: () => {
      setClearKeys({});
      void queryClient.invalidateQueries({ queryKey: qk.aiKeyStatus(tenant.id) });
      flashSaved();
    },
  });
  const toggleShow = (id: string) => setShowKeys((previous) => ({ ...previous, [id]: !previous[id] }));
  const compatibleStatus = status?.providers.find((entry) => entry.provider === 'openai-compatible');
  const trainStatus = status?.providers.find((entry) => entry.provider === 'openai-compatible-train');
  const openAiStatus = status?.providers.find((entry) => entry.provider === 'openai');
  const cartesiaStatus = status?.providers.find((entry) => entry.provider === 'cartesia');
  const deepgramStatus = status?.providers.find((entry) => entry.provider === 'deepgram');

  // E13: grouped by what each credential actually drives. Ungrouped, "Compatible Chat" read as
  // "the chat feature" and nothing said it also powered the Train call simulator — which is how an
  // endpoint change meant for email generation silently re-engined live calls.
  //
  // `short` is for the controls' accessible names. Every section repeats the same two field labels
  // and the same Clear/Show pair, so out of context they are five identical "Clear" buttons and ten
  // inputs called "API key"; the group heading answers "which provider" for the fields, and `short`
  // does it for the buttons, which a screen reader can list on their own.
  const sections = [
    {
      id: 'chat',
      title: 'Text & generation',
      short: 'text & generation',
      description: 'Email generation, sequences, campaign chat and the coach report.',
      source: compatibleStatus?.source ?? 'missing',
      endpoint: {
        label: 'Endpoint',
        value: chatBaseUrl,
        set: setChatBaseUrl,
        placeholder: compatibleStatus?.baseUrl ?? 'https://api.openai.com/v1',
        hint: 'Leave endpoint and key blank to use the platform fallback.',
      },
      key: { label: 'API key', value: chatApiKey, set: setChatApiKey, placeholder: 'API key', isSet: compatibleStatus?.keySet },
    },
    {
      id: 'train',
      title: 'Train — call simulator',
      short: 'Train',
      description: 'Used only by Train. Leave both blank and Train inherits the endpoint above.',
      source: trainStatus?.source ?? 'inherited',
      endpoint: {
        label: 'Endpoint',
        value: trainBaseUrl,
        set: setTrainBaseUrl,
        placeholder: trainStatus?.baseUrl ?? 'inherits the endpoint above',
        hint: 'The model id must match this endpoint: OpenRouter wants vendor/model, a direct OpenAI endpoint rejects the prefix.',
      },
      key: { label: 'API key', value: trainApiKey, set: setTrainApiKey, placeholder: 'API key', isSet: trainStatus?.keySet },
    },
    {
      id: 'openai',
      title: 'Official OpenAI',
      short: 'OpenAI',
      description: 'Speech-to-text, research web search, Realtime, and the TTS fallback — including every ru/uk female voice.',
      source: openAiStatus?.source ?? 'missing',
      endpoint: null,
      key: { label: 'API key', value: openaiApiKey, set: setOpenaiApiKey, placeholder: 'sk-...', isSet: openAiStatus?.keySet },
    },
    {
      id: 'cartesia',
      title: 'Cartesia — HD audio',
      short: 'Cartesia',
      description: 'High-resolution voice engine, with OpenAI as the automatic fallback.',
      source: cartesiaStatus?.source ?? 'missing',
      endpoint: null,
      key: { label: 'API key', value: cartesiaApiKey, set: setCartesiaApiKey, placeholder: 'platform-provisioned key', isSet: cartesiaStatus?.keySet },
    },
    {
      id: 'deepgram',
      title: 'Deepgram — streaming speech-to-text',
      short: 'Deepgram',
      description: 'Live transcription for Train. Leave blank and Train transcribes on the official OpenAI key instead.',
      source: deepgramStatus?.source ?? 'missing',
      endpoint: null,
      key: { label: 'API key', value: deepgramApiKey, set: setDeepgramApiKey, placeholder: 'platform-provisioned key', isSet: deepgramStatus?.keySet },
    },
  ];

  return (
    <Modal
      onClose={onClose}
      title="AI Configuration"
      subtitle={tenant.name}
      size="lg"
      zIndex={50}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} className="flex-1">Cancel</Button>
          <Button onClick={() => mutate()} disabled={isPending} className="flex-1">
            {isPending ? 'Saving...' : 'Save Configuration'}
          </Button>
        </>
      }
    >
      <p className="text-xs text-content-muted mb-5">Each group below is an independent credential — changing one does not affect the others. Train has its own slot on purpose, so an endpoint swap made for email generation cannot move live call simulations. Credentials are encrypted at rest.</p>
      <FormError message={errorMessage} className="mb-4" />
      {(status?.ttsFallbackRun ?? 0) >= FALLBACK_ALERT_THRESHOLD && (
        <div className="mb-4 rounded-lg px-3 py-2 text-sm bg-warning-surface text-warning-on">
          <p className="font-medium">HD voice engine is failing</p>
          <p className="text-xs mt-0.5">
            The last {status?.ttsFallbackRun ?? 0} spoken replies were served by the fallback engine, not
            the primary one. Calls still produce audio, so this is inaudible to reps — check the key
            below. A key saved with stray whitespace is the usual cause.
          </p>
        </div>
      )}
      {saved && <div className="mb-4 rounded-lg px-3 py-2 text-sm bg-success-surface text-success-on">Configuration saved successfully.</div>}
      <div className="space-y-5">
        <div className="flex items-center justify-between rounded-lg border border-brand/15 bg-surface-input/40 px-3 py-2.5">
          <div className="pr-4">
            <p className="text-sm font-medium text-content-primary" id="platform-key-label">Use platform AI key</p>
            <p className="text-xs text-content-faint">When on, this tenant falls back to our platform key if it has no key of its own.</p>
          </div>
          {/* Hand-rolled rather than `Button`: a switch is a track and a thumb, not a labelled box.
              Base UI has no Switch, so the role and the state are declared here. */}
          <button
            type="button"
            role="switch"
            aria-checked={platformKey}
            aria-labelledby="platform-key-label"
            onClick={() => platformKeyMutation.mutate(!platformKey)}
            disabled={platformKeyMutation.isPending}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${platformKey ? 'bg-brand-600' : 'bg-content-faint/50'}`}
          >
            <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${platformKey ? 'translate-x-5' : 'translate-x-0.5'}`} />
          </button>
        </div>
        {sections.map(({ id, title, short, description, source, endpoint, key }) => (
          <div key={id} role="group" aria-labelledby={`${id}-title`} className="rounded-lg border border-brand/15 px-3 py-3">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <p id={`${id}-title`} className="text-sm font-medium text-content-primary">{title}</p>
                <p className="text-xs text-content-faint mt-0.5">{description}</p>
              </div>
              <Badge className={source === 'inherited' ? 'bg-info-surface text-info-on' : 'bg-surface-input text-content-muted'}>{source}</Badge>
            </div>
            {endpoint && (
              <div className="mb-3">
                {/* Clear deletes the whole credential row, endpoint included (setTenantAiKeys drops the
                    row as soon as apiKey is null and never reads baseUrl). Leaving the endpoint typeable
                    here made the form imply the opposite — that the endpoint survives the clear. */}
                <TextInput
                  id={`${id}-endpoint`}
                  label={endpoint.label}
                  hint={endpoint.hint}
                  type="url"
                  value={endpoint.value}
                  onChange={(event) => endpoint.set(event.target.value)}
                  disabled={clearKeys[id]}
                  placeholder={clearKeys[id] ? 'endpoint will be removed too' : endpoint.placeholder}
                  className="font-mono"
                />
              </div>
            )}
            <div className="flex items-center justify-between mb-1">
              <label htmlFor={`${id}-key`} className="text-label font-medium text-content-secondary">{key.label}</label>
              <div className="flex items-center gap-2">
                {key.isSet && (
                  <Button
                    variant="quietDanger"
                    size="sm"
                    onClick={() => { key.set(''); endpoint?.set(''); setClearKeys((previous) => ({ ...previous, [id]: !previous[id] })); }}
                    aria-label={clearKeys[id] ? `Keep the ${short} key` : `Clear the ${short} key`}
                  >
                    {clearKeys[id] ? 'Undo' : 'Clear'}
                  </Button>
                )}
                <Badge className={clearKeys[id] ? 'bg-warning-surface text-warning-on' : key.isSet ? 'bg-success-surface text-success-on' : 'bg-surface-input text-content-muted'}>{clearKeys[id] ? 'Removed on save' : key.isSet ? 'Key set' : 'Not set'}</Badge>
              </div>
            </div>
            <div className="relative">
              <TextInput
                id={`${id}-key`}
                type={showKeys[id] ? 'text' : 'password'}
                value={key.value}
                onChange={(event) => key.set(event.target.value)}
                disabled={clearKeys[id]}
                placeholder={clearKeys[id] ? 'key will be removed' : key.isSet ? '••••••••••••••••' : key.placeholder}
                className="pr-16 font-mono"
              />
              <Button
                variant="quiet"
                size="sm"
                onClick={() => toggleShow(id)}
                disabled={clearKeys[id]}
                aria-label={showKeys[id] ? `Hide the ${short} key` : `Show the ${short} key`}
                className="absolute right-1.5 top-1/2 -translate-y-1/2"
              >
                {showKeys[id] ? 'Hide' : 'Show'}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
