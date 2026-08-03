import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { capabilityApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import type { Capability } from '../../../types';
import { RegistryPanel, StatusBadge } from './registry/shared';
import { NEW_ROW, toList, useRegistryMutations, type FieldSchema } from './registry/helpers';

interface Props {
  /** Only admins and owners may create or approve capabilities. */
  canEdit: boolean;
}

const EMPTY_DRAFT = {
  name: '',
  supportedWorkflows: '',
  supportedUsers: '',
  userAction: '',
  systemAction: '',
  output: '',
  notSupported: '',
  // Prerequisites: conditions the pipeline evaluates before this capability is
  // a candidate at all. Empty means "always eligible", which is most of them.
  requiresLeadTimeDays: '',
  requiresProof: false,
};

type Draft = typeof EMPTY_DRAFT;

const SCHEMA: FieldSchema<Draft>[] = [
  { key: 'name', kind: 'text', labelKey: 'capabilities.fields.name' },
  // The join key to a signal's implied workflows — the field that determines
  // whether this capability is ever selected.
  { key: 'supportedWorkflows', kind: 'text', labelKey: 'capabilities.fields.workflows' },
  { key: 'supportedUsers', kind: 'text', labelKey: 'capabilities.fields.users' },
  { key: 'userAction', kind: 'text', labelKey: 'capabilities.fields.userAction' },
  { key: 'systemAction', kind: 'text', labelKey: 'capabilities.fields.systemAction' },
  { key: 'output', kind: 'text', labelKey: 'capabilities.fields.output' },
  { key: 'notSupported', kind: 'text', labelKey: 'capabilities.fields.notSupported' },
  // Evaluated before selection: a capability that fails one of these steps
  // aside so another is chosen. Neither blocks generation.
  {
    kind: 'group',
    labelKey: 'capabilities.prerequisites',
    hintKey: 'capabilities.prerequisitesHint',
    fields: [
      { key: 'requiresLeadTimeDays', kind: 'number', labelKey: 'capabilities.fields.requiresLeadTimeDays' },
      { key: 'requiresProof', kind: 'checkbox', labelKey: 'capabilities.fields.requiresProof' },
    ],
  },
];

function toInput(draft: Draft) {
  return {
    name: draft.name.trim(),
    supportedWorkflows: toList(draft.supportedWorkflows),
    supportedUsers: toList(draft.supportedUsers),
    userAction: draft.userAction.trim() || null,
    systemAction: draft.systemAction.trim() || null,
    output: draft.output.trim() || null,
    notSupported: toList(draft.notSupported),
    requiresLeadTimeDays: draft.requiresLeadTimeDays.trim() ? Number(draft.requiresLeadTimeDays) : null,
    requiresProof: draft.requiresProof,
  };
}

/**
 * Manage the capabilities Generate is allowed to claim.
 *
 * Deliberately explicit about review state: a `draft` capability is invisible to
 * generation, so a tenant that fills this in without approving anything would
 * otherwise wonder why nothing changed.
 */
export function CapabilityRegistry({ canEdit }: Props) {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState<string | null>(null);

  const { data: capabilities, isLoading } = useQuery({
    queryKey: qk.capabilities,
    queryFn: capabilityApi.list,
    ...STATIC_QUERY,
  });

  const m = useRegistryMutations(qk.capabilities, capabilityApi);

  const save = () => {
    const input = toInput(draft) as never;
    const done = () => {
      setDraft(EMPTY_DRAFT);
      setEditingId(null);
      m.invalidate();
    };
    if (editingId && editingId !== NEW_ROW) m.update.mutate({ id: editingId, input }, { onSuccess: done });
    else m.create.mutate(input, { onSuccess: done });
  };

  return (
    <RegistryPanel<Capability, Draft>
      tPrefix="capabilities"
      hintKey="capabilities.listHint"
      canEdit={canEdit}
      isLoading={isLoading}
      rows={capabilities ?? []}
      schema={SCHEMA}
      draft={draft}
      setDraft={setDraft}
      emptyDraft={EMPTY_DRAFT}
      editingId={editingId}
      setEditingId={setEditingId}
      onSave={save}
      saving={m.saving}
      busy={m.busy}
      canSave={!!draft.name.trim()}
      renderSummary={(cap) => <CapabilitySummary capability={cap} />}
      onEdit={(cap) => {
        setEditingId(cap.id);
        setDraft({
          name: cap.name,
          supportedWorkflows: cap.supportedWorkflows.join(', '),
          supportedUsers: cap.supportedUsers.join(', '),
          userAction: cap.userAction ?? '',
          systemAction: cap.systemAction ?? '',
          output: cap.output ?? '',
          notSupported: cap.notSupported.join(', '),
          requiresLeadTimeDays: cap.requiresLeadTimeDays === null ? '' : String(cap.requiresLeadTimeDays),
          requiresProof: cap.requiresProof,
        });
      }}
      onSetStatus={(id, status) => m.setStatus.mutate({ id, status })}
      onDelete={(id) => m.remove.mutate(id)}
    />
  );
}

function CapabilitySummary({ capability }: { capability: Capability }) {
  const { t } = useTranslation('profile');

  return (
    <>
      <div className="flex items-start justify-between gap-3 mb-2">
        <p className="text-sm font-medium text-content-primary">{capability.name}</p>
        <StatusBadge status={capability.status} actionPrefix="capabilities" />
      </div>

      {capability.supportedWorkflows.length > 0 && (
        <p className="text-xs text-content-secondary mb-1">
          <span className="text-content-faint">{t('capabilities.fields.workflows')}: </span>
          {capability.supportedWorkflows.join(', ')}
        </p>
      )}
      {capability.systemAction && <p className="text-xs text-content-secondary mb-1">{capability.systemAction}</p>}
      {capability.notSupported.length > 0 && (
        <p className="text-xs mb-1" style={{ color: 'rgb(var(--warn-text))' }}>
          <span className="text-content-faint">{t('capabilities.fields.notSupported')}: </span>
          {capability.notSupported.join(', ')}
        </p>
      )}

      {(capability.requiresLeadTimeDays !== null || capability.requiresProof) && (
        <p className="text-xs text-content-faint mb-1">
          {capability.requiresLeadTimeDays !== null &&
            t('capabilities.leadTimeSummary', { count: capability.requiresLeadTimeDays })}
          {capability.requiresLeadTimeDays !== null && capability.requiresProof ? ' · ' : ''}
          {capability.requiresProof && t('capabilities.needsProofSummary')}
        </p>
      )}
    </>
  );
}
