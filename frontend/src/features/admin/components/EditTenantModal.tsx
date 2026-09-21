import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { tenantApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { useFormMutation } from '../../../hooks/useFormMutation';
import { Modal, TextInput, TextArea, Select, FormError, Button } from '../../../components/ui';
import type { Tenant, TenantPlan } from '../../../types';

export function EditTenantModal({ tenant, onClose }: { tenant: Tenant; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(tenant.name);
  const [slug, setSlug] = useState(tenant.slug);
  const [plan, setPlan] = useState<TenantPlan>(tenant.plan);
  const [isActive, setIsActive] = useState(tenant.isActive);
  const [demoExpiresAt, setDemoExpiresAt] = useState(tenant.demoExpiresAt ? tenant.demoExpiresAt.slice(0, 10) : '');
  const [maxUsers, setMaxUsers] = useState(tenant.maxUsers);
  const [about, setAbout] = useState(tenant.about ?? '');
  // Empty = use the platform default (AI_HD_AUDIO_DEFAULT_CONCURRENCY).
  const [hdChannels, setHdChannels] = useState(
    tenant.settings?.hdAudio?.concurrency !== undefined ? String(tenant.settings.hdAudio.concurrency) : '',
  );

  const { mutate, isPending, errorMessage } = useFormMutation({
    mutationFn: () =>
      tenantApi.update(tenant.id, {
        name,
        slug,
        plan,
        isActive,
        demoExpiresAt: demoExpiresAt ? new Date(demoExpiresAt).toISOString() : null,
        maxUsers,
        about: about.trim() || null,
        // The backend replaces the whole settings JSONB rather than merging, so send it fully merged —
        // same reason TenantsTab does it for the Train Prompts toggle.
        settings: {
          ...(tenant.settings ?? {}),
          ...(hdChannels.trim() === ''
            ? { hdAudio: undefined }
            : { hdAudio: { ...(tenant.settings?.hdAudio ?? {}), concurrency: Number(hdChannels) } }),
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.tenants });
      onClose();
    },
  });

  return (
    <Modal
      onClose={onClose}
      title="Edit Tenant"
      subtitle={`${tenant.id.slice(0, 8)}…`}
      size="lg"
      zIndex={50}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} className="flex-1">Cancel</Button>
          <Button onClick={() => mutate()} disabled={isPending} className="flex-1">
            {isPending ? 'Saving...' : 'Save Changes'}
          </Button>
        </>
      }
    >
      <FormError message={errorMessage} className="mb-4" />

      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="col-span-2">
            <TextInput label="Workspace name" type="text" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="col-span-2">
            <TextInput label="Slug" type="text" value={slug} onChange={(e) => setSlug(e.target.value)} pattern="[a-z0-9\-]+" className="font-mono" />
            <p className="text-xs text-warning-on mt-1">Warning: changing slug may break existing bookmarks or integrations.</p>
          </div>
          <Select label="Plan" value={plan} onChange={(e) => setPlan(e.target.value as TenantPlan)}>
            <option value="demo" style={{ background: 'rgb(var(--surface-page))' }}>Demo</option>
            <option value="starter" style={{ background: 'rgb(var(--surface-page))' }}>Starter</option>
            <option value="pro" style={{ background: 'rgb(var(--surface-page))' }}>Pro</option>
            <option value="enterprise" style={{ background: 'rgb(var(--surface-page))' }}>Enterprise</option>
          </Select>
          <TextInput label="Max users" type="number" min={1} max={500} value={maxUsers} onChange={(e) => setMaxUsers(Number(e.target.value))} />
        </div>

        <TextInput label="Demo expiry" type="date" value={demoExpiresAt} onChange={(e) => setDemoExpiresAt(e.target.value)} />

        <div>
          <TextInput
            label="HD audio channels"
            type="number"
            min={0}
            max={500}
            value={hdChannels}
            placeholder="Platform default"
            onChange={(e) => setHdChannels(e.target.value)}
          />
          <p className="text-xs text-content-muted mt-1">
            How many of this tenant&apos;s calls may use the HD voice engine at the same time. Calls beyond the
            cap run on the Standard engine — audible as a slightly lower-quality voice, never as a failure.
            Leave empty for the platform default.
          </p>
        </div>

        <TextArea
          label="About organisation"
          rows={4}
          value={about}
          onChange={(e) => setAbout(e.target.value)}
          placeholder="Company description, ICP, value proposition..."
          className="resize-none"
        />

        <div className="flex items-center justify-between py-2">
          <div>
            <p id="edit-tenant-active-label" className="text-sm font-medium text-content-primary">Active</p>
            <p id="edit-tenant-active-hint" className="text-xs text-content-muted">Inactive tenants cannot sign in</p>
          </div>
          {/* Hand-rolled rather than `Button`: a track and a thumb, and Base UI has
              no Switch. It had no role, no state and no name at all — a bare button
              with no text, which a screen reader can only call "button". */}
          <button
            type="button"
            role="switch"
            aria-checked={isActive}
            aria-labelledby="edit-tenant-active-label"
            aria-describedby="edit-tenant-active-hint"
            onClick={() => setIsActive((v) => !v)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ${isActive ? 'bg-brand-600' : 'bg-content-faint/50'}`}
          >
            <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ${isActive ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>
      </div>
    </Modal>
  );
}
