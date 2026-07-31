import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { capabilityApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { inputClass, btnXsPrimary, btnXsSecondary } from '../../../lib/styles';
import { Section, Spinner } from '../../../components/ui';
import type { Capability, RegistryStatus } from '../../../types';

interface Props {
  /** Only admins and owners may create or approve capabilities. */
  canEdit: boolean;
}

/** Comma-separated input <-> string[], so lists stay editable as plain text. */
function toList(value: string): string[] {
  return value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

const STATUS_STYLE: Record<RegistryStatus, { bg: string; border: string; text: string }> = {
  reviewed: { bg: 'rgb(var(--ok-rgb) / 0.12)', border: 'rgb(var(--ok-rgb) / 0.3)', text: 'rgb(var(--ok-text))' },
  draft: { bg: 'rgb(var(--warn-rgb) / 0.12)', border: 'rgb(var(--warn-rgb) / 0.3)', text: 'rgb(var(--warn-text))' },
  archived: { bg: 'rgb(var(--info-rgb) / 0.1)', border: 'rgb(var(--info-rgb) / 0.25)', text: 'rgb(var(--info-text))' },
};

const EMPTY_DRAFT = {
  name: '',
  supportedWorkflows: '',
  supportedUsers: '',
  userAction: '',
  systemAction: '',
  output: '',
  notSupported: '',
};

/**
 * Manage the capabilities Generate is allowed to claim.
 *
 * Deliberately explicit about review state: a `draft` capability is invisible to
 * generation, so a tenant that fills this in without approving anything would
 * otherwise wonder why nothing changed. The count of reviewed rows is shown for
 * the same reason.
 */
export function CapabilityRegistry({ canEdit }: Props) {
  const { t } = useTranslation('profile');
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [adding, setAdding] = useState(false);

  const { data: capabilities, isLoading } = useQuery({
    queryKey: qk.capabilities,
    queryFn: capabilityApi.list,
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: qk.capabilities });

  const createMutation = useMutation({
    mutationFn: () =>
      capabilityApi.create({
        name: draft.name.trim(),
        supportedWorkflows: toList(draft.supportedWorkflows),
        supportedUsers: toList(draft.supportedUsers),
        userAction: draft.userAction.trim() || null,
        systemAction: draft.systemAction.trim() || null,
        output: draft.output.trim() || null,
        notSupported: toList(draft.notSupported),
      }),
    onSuccess: () => {
      setDraft(EMPTY_DRAFT);
      setAdding(false);
      invalidate();
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: RegistryStatus }) => capabilityApi.setStatus(id, status),
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => capabilityApi.remove(id),
    onSuccess: invalidate,
  });

  const rows = capabilities ?? [];
  const reviewedCount = rows.filter((c) => c.status === 'reviewed').length;

  return (
    <Section title={t('capabilities.title')}>
      <p className="text-xs text-content-muted mb-4">{t('capabilities.description')}</p>

      {isLoading ? (
        <Spinner />
      ) : (
        <>
          {/* Coverage: only reviewed rows reach generation, so this is the number
              that actually matters — not the total. */}
          <p className="text-xs mb-3" style={{ color: reviewedCount === 0 ? 'rgb(var(--warn-text))' : undefined }}>
            {reviewedCount === 0
              ? t('capabilities.noneReviewed')
              : t('capabilities.reviewedCount', { count: reviewedCount, total: rows.length })}
          </p>

          <div className="space-y-3">
            {rows.map((cap) => (
              <CapabilityCard
                key={cap.id}
                capability={cap}
                canEdit={canEdit}
                onSetStatus={(status) => statusMutation.mutate({ id: cap.id, status })}
                onDelete={() => deleteMutation.mutate(cap.id)}
                busy={statusMutation.isPending || deleteMutation.isPending}
              />
            ))}
          </div>

          {canEdit && !adding && (
            <button onClick={() => setAdding(true)} className={`${btnXsSecondary} mt-4`}>
              {t('capabilities.add')}
            </button>
          )}

          {canEdit && adding && (
            <div className="mt-4 space-y-2">
              <input
                className={inputClass}
                placeholder={t('capabilities.fields.name')}
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
              {/* The join key to a signal's implied workflows — the field that
                  determines whether this capability is ever selected. */}
              <input
                className={inputClass}
                placeholder={t('capabilities.fields.workflows')}
                value={draft.supportedWorkflows}
                onChange={(e) => setDraft({ ...draft, supportedWorkflows: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('capabilities.fields.users')}
                value={draft.supportedUsers}
                onChange={(e) => setDraft({ ...draft, supportedUsers: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('capabilities.fields.userAction')}
                value={draft.userAction}
                onChange={(e) => setDraft({ ...draft, userAction: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('capabilities.fields.systemAction')}
                value={draft.systemAction}
                onChange={(e) => setDraft({ ...draft, systemAction: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('capabilities.fields.output')}
                value={draft.output}
                onChange={(e) => setDraft({ ...draft, output: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('capabilities.fields.notSupported')}
                value={draft.notSupported}
                onChange={(e) => setDraft({ ...draft, notSupported: e.target.value })}
              />
              <div className="flex gap-2">
                <button
                  className={btnXsPrimary}
                  disabled={!draft.name.trim() || createMutation.isPending}
                  onClick={() => createMutation.mutate()}
                >
                  {createMutation.isPending ? t('capabilities.saving') : t('capabilities.save')}
                </button>
                <button
                  className={btnXsSecondary}
                  onClick={() => {
                    setDraft(EMPTY_DRAFT);
                    setAdding(false);
                  }}
                >
                  {t('capabilities.cancel')}
                </button>
              </div>
              <p className="text-xs text-content-faint">{t('capabilities.listHint')}</p>
            </div>
          )}
        </>
      )}
    </Section>
  );
}

function CapabilityCard({
  capability,
  canEdit,
  onSetStatus,
  onDelete,
  busy,
}: {
  capability: Capability;
  canEdit: boolean;
  onSetStatus: (status: RegistryStatus) => void;
  onDelete: () => void;
  busy: boolean;
}) {
  const { t } = useTranslation('profile');
  const style = STATUS_STYLE[capability.status];

  return (
    <div className="rounded-lg p-3" style={{ border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}>
      <div className="flex items-start justify-between gap-3 mb-2">
        <p className="text-sm font-medium text-content-primary">{capability.name}</p>
        <span
          className="flex-shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
          style={{ background: style.bg, border: `1px solid ${style.border}`, color: style.text }}
        >
          {t(`capabilities.status.${capability.status}`)}
        </span>
      </div>

      {capability.supportedWorkflows.length > 0 && (
        <p className="text-xs text-content-secondary mb-1">
          <span className="text-content-faint">{t('capabilities.fields.workflows')}: </span>
          {capability.supportedWorkflows.join(', ')}
        </p>
      )}
      {capability.systemAction && (
        <p className="text-xs text-content-secondary mb-1">{capability.systemAction}</p>
      )}
      {capability.notSupported.length > 0 && (
        <p className="text-xs mb-1" style={{ color: 'rgb(var(--warn-text))' }}>
          <span className="text-content-faint">{t('capabilities.fields.notSupported')}: </span>
          {capability.notSupported.join(', ')}
        </p>
      )}

      {canEdit && (
        <div className="flex gap-2 mt-2">
          {capability.status !== 'reviewed' ? (
            <button className={btnXsPrimary} disabled={busy} onClick={() => onSetStatus('reviewed')}>
              {t('capabilities.approve')}
            </button>
          ) : (
            <button className={btnXsSecondary} disabled={busy} onClick={() => onSetStatus('draft')}>
              {t('capabilities.unapprove')}
            </button>
          )}
          <button className={btnXsSecondary} disabled={busy} onClick={onDelete}>
            {t('capabilities.delete')}
          </button>
        </div>
      )}
    </div>
  );
}
