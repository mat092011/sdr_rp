import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { tenantApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { useFormMutation } from '../../../hooks/useFormMutation';
import { useTransientFlag } from '../../../hooks/useTransientFlag';
import { Modal, FormError, Badge } from '../../../components/ui';
import { btnPrimary, btnSecondary, inputClass } from '../../../lib/styles';
import type { Tenant } from '../../../types';

// A single fallback is normal (one transient provider error). An unbroken run means the primary engine
// is not working at all — which is exactly what a trailing space in the stored key produced, silently.
const FALLBACK_ALERT_THRESHOLD = 5;

export function TenantAiKeysModal({ tenant, onClose }: { tenant: Tenant; onClose: () => void }) {
  const { t } = useTranslation('admin');
  const queryClient = useQueryClient();
  const [chatBaseUrl, setChatBaseUrl] = useState('');
  const [chatApiKey, setChatApiKey] = useState('');
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [cartesiaApiKey, setCartesiaApiKey] = useState('');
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
        { provider: 'openai', apiKey: clearKeys.openai ? null : openaiApiKey || undefined },
        { provider: 'cartesia', apiKey: clearKeys.cartesia ? null : cartesiaApiKey || undefined },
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
  const openAiStatus = status?.providers.find((entry) => entry.provider === 'openai');
  const cartesiaStatus = status?.providers.find((entry) => entry.provider === 'cartesia');
  const fields = [
    { id: 'chat', label: 'Compatible Chat API Key', value: chatApiKey, set: setChatApiKey, placeholder: 'API key', isSet: compatibleStatus?.keySet },
    { id: 'openai', label: 'Official OpenAI API Key', value: openaiApiKey, set: setOpenaiApiKey, placeholder: 'sk-...', isSet: openAiStatus?.keySet },
    { id: 'cartesia', label: 'Cartesia (HD audio) API Key', value: cartesiaApiKey, set: setCartesiaApiKey, placeholder: 'platform-provisioned key', isSet: cartesiaStatus?.keySet },
  ];

  return (
    <Modal onClose={onClose} title="AI Configuration" subtitle={tenant.name} size="lg" zIndex={50}>
      <p className="text-xs text-content-muted mb-5">Chat uses an OpenAI-compatible endpoint. Research web search and audio use the official OpenAI API. Cartesia (HD audio) is the platform-provisioned high-resolution voice engine, with OpenAI as the automatic fallback. Credentials are encrypted at rest.</p>
      <FormError message={errorMessage} className="mb-4" />
      {(status?.ttsFallbackRun ?? 0) >= FALLBACK_ALERT_THRESHOLD && (
        <div className="mb-4 rounded-lg px-3 py-2 text-sm bg-amber-100 text-amber-800">
          <p className="font-medium">{t('superAdmin.keys.fallbackAlert.title')}</p>
          <p className="text-xs mt-0.5">
            {t('superAdmin.keys.fallbackAlert.body', { count: status?.ttsFallbackRun ?? 0 })}
          </p>
        </div>
      )}
      {saved && <div className="mb-4 rounded-lg px-3 py-2 text-sm bg-green-100 text-green-700">Configuration saved successfully.</div>}
      <div className="space-y-5">
        <div className="flex items-center justify-between rounded-lg border border-brand/15 bg-surface-input/40 px-3 py-2.5">
          <div className="pr-4">
            <p className="text-sm font-medium text-content-primary">Use platform AI key</p>
            <p className="text-xs text-content-faint">When on, this tenant falls back to our platform key if it has no key of its own.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={platformKey}
            onClick={() => platformKeyMutation.mutate(!platformKey)}
            disabled={platformKeyMutation.isPending}
            className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${platformKey ? 'bg-brand-600' : 'bg-gray-400/50'}`}
          >
            <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${platformKey ? 'translate-x-5' : 'translate-x-0.5'}`} />
          </button>
        </div>
        <div>
          <div className="flex items-center justify-between mb-1"><label className="text-sm font-medium text-content-muted">Compatible Chat Endpoint</label><Badge className="bg-gray-100 text-gray-500">{compatibleStatus?.source ?? 'missing'}</Badge></div>
          <input type="url" value={chatBaseUrl} onChange={(event) => setChatBaseUrl(event.target.value)} placeholder={compatibleStatus?.baseUrl ?? 'https://api.openai.com/v1'} className={`w-full ${inputClass} font-mono`} />
          <p className="text-xs text-content-faint mt-1">Leave endpoint and key blank to use platform fallback.</p>
        </div>
        {fields.map(({ id, label, value, set, placeholder, isSet }) => (
          <div key={id}>
            <div className="flex items-center justify-between mb-1">
              <label className="text-sm font-medium text-content-muted">{label}</label>
              <div className="flex items-center gap-2">
                {isSet && (
                  <button
                    type="button"
                    onClick={() => { set(''); setClearKeys((previous) => ({ ...previous, [id]: !previous[id] })); }}
                    className="text-xs text-red-600 hover:underline"
                  >
                    {clearKeys[id] ? 'Undo' : 'Clear'}
                  </button>
                )}
                <Badge className={clearKeys[id] ? 'bg-amber-100 text-amber-700' : isSet ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}>{clearKeys[id] ? 'Removed on save' : isSet ? 'Key set' : 'Not set'}</Badge>
              </div>
            </div>
            <div className="relative">
              <input type={showKeys[id] ? 'text' : 'password'} value={value} onChange={(event) => set(event.target.value)} disabled={clearKeys[id]} placeholder={clearKeys[id] ? 'key will be removed' : isSet ? '••••••••••••••••' : placeholder} className={`w-full ${inputClass} pr-10 font-mono disabled:opacity-50`} />
              <button type="button" onClick={() => toggleShow(id)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-content-muted hover:text-content-primary">{showKeys[id] ? 'Hide' : 'Show'}</button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-3 mt-6"><button type="button" onClick={onClose} className={btnSecondary}>Cancel</button><button onClick={() => mutate()} disabled={isPending} className={btnPrimary}>{isPending ? 'Saving...' : 'Save Configuration'}</button></div>
    </Modal>
  );
}
