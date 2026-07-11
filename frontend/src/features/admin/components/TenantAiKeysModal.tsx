import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { tenantApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { useFormMutation } from '../../../hooks/useFormMutation';
import { useTransientFlag } from '../../../hooks/useTransientFlag';
import { Modal, FormError, Badge } from '../../../components/ui';
import { btnPrimary, btnSecondary, inputClass } from '../../../lib/styles';
import type { Tenant } from '../../../types';

export function TenantAiKeysModal({ tenant, onClose }: { tenant: Tenant; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [chatBaseUrl, setChatBaseUrl] = useState('');
  const [chatApiKey, setChatApiKey] = useState('');
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [saved, flashSaved] = useTransientFlag(3000);

  const { data: status } = useQuery({
    queryKey: qk.aiKeyStatus(tenant.id), queryFn: () => tenantApi.getAiKeyStatus(tenant.id),
  });
  const { mutate, isPending, errorMessage } = useFormMutation({
    mutationFn: () => tenantApi.setAiKeys(tenant.id, {
      providers: [
        { provider: 'openai-compatible', baseUrl: chatBaseUrl || undefined, apiKey: chatApiKey || undefined },
        { provider: 'openai', apiKey: openaiApiKey || undefined },
      ],
    }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.aiKeyStatus(tenant.id) });
      flashSaved();
    },
  });
  const toggleShow = (id: string) => setShowKeys((previous) => ({ ...previous, [id]: !previous[id] }));
  const compatibleStatus = status?.providers.find((entry) => entry.provider === 'openai-compatible');
  const openAiStatus = status?.providers.find((entry) => entry.provider === 'openai');
  const fields = [
    { id: 'chat', label: 'Compatible Chat API Key', value: chatApiKey, set: setChatApiKey, placeholder: 'API key', isSet: compatibleStatus?.keySet },
    { id: 'openai', label: 'Official OpenAI API Key', value: openaiApiKey, set: setOpenaiApiKey, placeholder: 'sk-...', isSet: openAiStatus?.keySet },
  ];

  return (
    <Modal onClose={onClose} title="AI Configuration" subtitle={tenant.name} size="lg" zIndex={50}>
      <p className="text-xs text-content-muted mb-5">Chat uses an OpenAI-compatible endpoint. Research web search and audio use the official OpenAI API. Credentials are encrypted at rest.</p>
      <FormError message={errorMessage} className="mb-4" />
      {saved && <div className="mb-4 rounded-lg px-3 py-2 text-sm bg-green-100 text-green-700">Configuration saved successfully.</div>}
      <div className="space-y-5">
        <div>
          <div className="flex items-center justify-between mb-1"><label className="text-sm font-medium text-content-muted">Compatible Chat Endpoint</label><Badge className="bg-gray-100 text-gray-500">{compatibleStatus?.source ?? 'missing'}</Badge></div>
          <input type="url" value={chatBaseUrl} onChange={(event) => setChatBaseUrl(event.target.value)} placeholder={compatibleStatus?.baseUrl ?? 'https://api.openai.com/v1'} className={`w-full ${inputClass} font-mono`} />
          <p className="text-xs text-content-faint mt-1">Leave endpoint and key blank to use platform fallback.</p>
        </div>
        {fields.map(({ id, label, value, set, placeholder, isSet }) => (
          <div key={id}>
            <div className="flex items-center justify-between mb-1"><label className="text-sm font-medium text-content-muted">{label}</label><Badge className={isSet ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}>{isSet ? 'Key set' : 'Not set'}</Badge></div>
            <div className="relative">
              <input type={showKeys[id] ? 'text' : 'password'} value={value} onChange={(event) => set(event.target.value)} placeholder={isSet ? '••••••••••••••••' : placeholder} className={`w-full ${inputClass} pr-10 font-mono`} />
              <button type="button" onClick={() => toggleShow(id)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-content-muted hover:text-content-primary">{showKeys[id] ? 'Hide' : 'Show'}</button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-3 mt-6"><button type="button" onClick={onClose} className={btnSecondary}>Cancel</button><button onClick={() => mutate()} disabled={isPending} className={btnPrimary}>{isPending ? 'Saving...' : 'Save Configuration'}</button></div>
    </Modal>
  );
}
