import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { tenantApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { useFormMutation } from '../../../hooks/useFormMutation';
import { Modal, TextInput, Select, FormError } from '../../../components/ui';
import { btnPrimary, btnSecondary } from '../../../lib/styles';
import type { TenantPlan, AiProvider } from '../../../types';

interface NewTenantForm {
  name: string;
  slug: string;
  plan: TenantPlan;
  ownerEmail: string;
  ownerName: string;
  maxUsers: number;
  aiProvider: AiProvider;
}

export function NewTenantModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<NewTenantForm>({
    name: '',
    slug: '',
    plan: 'demo',
    ownerEmail: '',
    ownerName: '',
    maxUsers: 5,
    aiProvider: 'openai',
  });

  const set = <K extends keyof NewTenantForm>(key: K, value: NewTenantForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const autoSlug = (name: string) =>
    name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  const { mutate, isPending, errorMessage } = useFormMutation({
    mutationFn: () => tenantApi.create({ ...form }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.tenants });
      onClose();
    },
  });

  return (
    <Modal onClose={onClose} title="New Tenant" size="lg" zIndex={50}>
      <FormError message={errorMessage} className="mb-4" />
      <form onSubmit={(e) => { e.preventDefault(); mutate(); }} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="col-span-2">
            <TextInput
              label="Company name"
              type="text"
              required
              value={form.name}
              onChange={(e) => { set('name', e.target.value); if (!form.slug) set('slug', autoSlug(e.target.value)); }}
              placeholder="Acme Corp"
            />
          </div>
          <div className="col-span-2">
            <TextInput
              label="Slug"
              type="text"
              required
              value={form.slug}
              onChange={(e) => set('slug', e.target.value)}
              placeholder="acme-corp"
              pattern="[a-z0-9\-]+"
              className="font-mono"
            />
            <p className="text-xs text-content-muted/70 mt-1">Lowercase letters, numbers, and hyphens only.</p>
          </div>
          <Select label="Plan" value={form.plan} onChange={(e) => set('plan', e.target.value as TenantPlan)}>
            <option value="demo" style={{ background: 'rgb(var(--surface-page))' }}>Demo</option>
            <option value="starter" style={{ background: 'rgb(var(--surface-page))' }}>Starter</option>
            <option value="pro" style={{ background: 'rgb(var(--surface-page))' }}>Pro</option>
            <option value="enterprise" style={{ background: 'rgb(var(--surface-page))' }}>Enterprise</option>
          </Select>
          <TextInput label="Max users" type="number" min={1} max={500} value={form.maxUsers} onChange={(e) => set('maxUsers', Number(e.target.value))} />
          <div className="col-span-2">
            <Select label="AI Provider" value={form.aiProvider} onChange={(e) => set('aiProvider', e.target.value as AiProvider)}>
              <option value="openai" style={{ background: 'rgb(var(--surface-page))' }}>OpenAI</option>
              <option value="gemini" style={{ background: 'rgb(var(--surface-page))' }}>Google Gemini</option>
              <option value="anthropic" style={{ background: 'rgb(var(--surface-page))' }}>Anthropic</option>
            </Select>
          </div>
        </div>

        <div className="border-t border-brand/15 pt-4">
          <p className="text-xs font-semibold text-content-muted uppercase tracking-wide mb-3">Owner Account</p>
          <div className="space-y-3">
            <TextInput label="Owner name" type="text" required value={form.ownerName} onChange={(e) => set('ownerName', e.target.value)} placeholder="Jane Smith" />
            <TextInput label="Owner email" type="email" required value={form.ownerEmail} onChange={(e) => set('ownerEmail', e.target.value)} placeholder="jane@acme.com" />
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className={btnSecondary}>Cancel</button>
          <button type="submit" disabled={isPending} className={btnPrimary}>
            {isPending ? 'Creating...' : 'Create Tenant'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
