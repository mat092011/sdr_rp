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
  const [openaiKey, setOpenaiKey] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [anthropicKey, setAnthropicKey] = useState('');
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [saved, flashSaved] = useTransientFlag(3000);

  const { data: keyStatus } = useQuery({
    queryKey: qk.aiKeyStatus(tenant.id),
    queryFn: () => tenantApi.getAiKeyStatus(tenant.id),
  });

  const { mutate, isPending, errorMessage } = useFormMutation({
    mutationFn: () =>
      tenantApi.setAiKeys(tenant.id, {
        openaiKey: openaiKey || undefined,
        geminiKey: geminiKey || undefined,
        anthropicKey: anthropicKey || undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.aiKeyStatus(tenant.id) });
      flashSaved();
    },
  });

  const toggleShow = (id: string) => setShowKeys((prev) => ({ ...prev, [id]: !prev[id] }));

  const fields = [
    { id: 'openai', label: 'OpenAI API Key', value: openaiKey, set: setOpenaiKey, placeholder: 'sk-...', isSet: keyStatus?.openai },
    { id: 'gemini', label: 'Google Gemini API Key', value: geminiKey, set: setGeminiKey, placeholder: 'AIza...', isSet: keyStatus?.gemini },
    { id: 'anthropic', label: 'Anthropic API Key', value: anthropicKey, set: setAnthropicKey, placeholder: 'sk-ant-...', isSet: keyStatus?.anthropic },
  ];

  return (
    <Modal onClose={onClose} title="AI Provider Keys" subtitle={tenant.name} size="lg" zIndex={50}>
      <p className="text-xs text-content-muted mb-5">Keys are encrypted at rest. Leave blank to keep existing. Platform fallback keys apply when no tenant key is set.</p>

      <FormError message={errorMessage} className="mb-4" />
      {saved && (
        <div className="mb-4 rounded-lg px-3 py-2 text-sm" style={{ background: 'rgb(var(--ok-rgb) / 0.12)', border: '1px solid rgb(var(--ok-rgb) / 0.3)', color: 'rgb(var(--ok-text))' }}>
          Keys saved successfully.
        </div>
      )}

      <div className="space-y-5">
        {fields.map(({ id, label, value, set, placeholder, isSet }) => (
          <div key={id}>
            <div className="flex items-center justify-between mb-1">
              <label className="text-sm font-medium text-content-muted">{label}</label>
              {isSet !== undefined && (
                <Badge className={isSet ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}>
                  {isSet ? 'Key set' : 'Not set'}
                </Badge>
              )}
            </div>
            <div className="relative">
              <input
                type={showKeys[id] ? 'text' : 'password'}
                value={value}
                onChange={(e) => set(e.target.value)}
                placeholder={isSet ? '••••••••••••••••' : placeholder}
                className={`w-full ${inputClass} pr-10 font-mono`}
              />
              <button type="button" onClick={() => toggleShow(id)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-content-muted hover:text-content-primary">
                {showKeys[id] ? (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" /></svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                )}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-3 mt-6">
        <button type="button" onClick={onClose} className={btnSecondary}>Cancel</button>
        <button onClick={() => mutate()} disabled={isPending} className={btnPrimary}>
          {isPending ? 'Saving...' : 'Save Keys'}
        </button>
      </div>
    </Modal>
  );
}
