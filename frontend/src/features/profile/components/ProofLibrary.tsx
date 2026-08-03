import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { capabilityApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import { inputClass, btnXsPrimary, btnXsSecondary } from '../../../lib/styles';
import { Section, Spinner } from '../../../components/ui';
import type { ProofUnit, RegistryStatus } from '../../../types';

interface Props {
  canEdit: boolean;
}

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
  actor: '',
  context: '',
  productAction: '',
  outcome: '',
  metricValue: '',
  // A typed operator, so 'almost 2x' stops being smuggled into the unit where
  // copy either drops the hedge or renders it twice.
  metricComparator: '',
  bestFit: '',
  neverUseFor: '',
  metricUnit: '',
  comparableIndustries: '',
  prohibitedTransformations: '',
  allowedCapabilityIds: [] as string[],
};

/**
 * Customer results, stored in parts rather than as a sentence.
 *
 * The split matters: because actor, action, outcome and metric are separate
 * fields, a validator can confirm none of them were altered in generated copy.
 * A free-text testimonial cannot be checked that way, which is how a ramp-time
 * result ends up restated as a revenue claim.
 *
 * Proof is scoped to the capabilities it may support. Unscoped proof is never
 * used, since attaching a result to an unrelated claim is exactly the failure
 * this is meant to prevent.
 */
export function ProofLibrary({ canEdit }: Props) {
  const { t } = useTranslation('profile');
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [adding, setAdding] = useState(false);

  const { data: proofUnits, isLoading } = useQuery({
    queryKey: qk.proofUnits,
    queryFn: capabilityApi.listProof,
    ...STATIC_QUERY,
  });
  // Needed for scoping: proof is only usable once tied to a capability.
  const { data: capabilities } = useQuery({
    queryKey: qk.capabilities,
    queryFn: capabilityApi.list,
    ...STATIC_QUERY,
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: qk.proofUnits });

  const createMutation = useMutation({
    mutationFn: () =>
      capabilityApi.createProof({
        actor: draft.actor.trim(),
        context: draft.context.trim() || null,
        productAction: draft.productAction.trim(),
        outcome: draft.outcome.trim(),
        metricValue: draft.metricValue.trim() ? Number(draft.metricValue) : null,
        metricComparator: (draft.metricComparator || null) as ProofUnit['metricComparator'],
        bestFit: draft.bestFit.trim() || null,
        neverUseFor: toList(draft.neverUseFor),
        metricUnit: draft.metricUnit.trim() || null,
        comparableIndustries: toList(draft.comparableIndustries),
        prohibitedTransformations: toList(draft.prohibitedTransformations),
        allowedCapabilityIds: draft.allowedCapabilityIds,
      }),
    onSuccess: () => {
      setDraft(EMPTY_DRAFT);
      setAdding(false);
      invalidate();
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: RegistryStatus }) =>
      capabilityApi.setProofStatus(id, status),
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => capabilityApi.removeProof(id),
    onSuccess: invalidate,
  });

  const rows = proofUnits ?? [];
  const caps = capabilities ?? [];
  const reviewedCount = rows.filter((p) => p.status === 'reviewed').length;
  const busy = statusMutation.isPending || deleteMutation.isPending;

  const canSubmit =
    draft.actor.trim() && draft.productAction.trim() && draft.outcome.trim() && !createMutation.isPending;

  return (
    <Section title={t('proof.title')}>
      <p className="text-xs text-content-muted mb-4">{t('proof.description')}</p>

      {isLoading ? (
        <Spinner />
      ) : (
        <>
          <p className="text-xs mb-3" style={{ color: reviewedCount === 0 ? 'rgb(var(--warn-text))' : undefined }}>
            {reviewedCount === 0
              ? t('proof.noneReviewed')
              : t('proof.reviewedCount', { count: reviewedCount, total: rows.length })}
          </p>

          <div className="space-y-3">
            {rows.map((proof) => (
              <ProofCard
                key={proof.id}
                proof={proof}
                capabilityNames={caps
                  .filter((c) => proof.allowedCapabilityIds.includes(c.id))
                  .map((c) => c.name)}
                canEdit={canEdit}
                busy={busy}
                onSetStatus={(status) => statusMutation.mutate({ id: proof.id, status })}
                onDelete={() => deleteMutation.mutate(proof.id)}
              />
            ))}
          </div>

          {canEdit && !adding && (
            <button onClick={() => setAdding(true)} className={`${btnXsSecondary} mt-4`}>
              {t('proof.add')}
            </button>
          )}

          {canEdit && adding && (
            <div className="mt-4 space-y-2">
              <input
                className={inputClass}
                placeholder={t('proof.fields.actor')}
                value={draft.actor}
                onChange={(e) => setDraft({ ...draft, actor: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('proof.fields.context')}
                value={draft.context}
                onChange={(e) => setDraft({ ...draft, context: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('proof.fields.productAction')}
                value={draft.productAction}
                onChange={(e) => setDraft({ ...draft, productAction: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('proof.fields.outcome')}
                value={draft.outcome}
                onChange={(e) => setDraft({ ...draft, outcome: e.target.value })}
              />
              {/* Value and unit stay separate so the number can be checked
                  against generated copy without parsing prose. */}
              <div className="flex gap-2">
                <select
                  className={inputClass}
                  value={draft.metricComparator}
                  onChange={(e) => setDraft({ ...draft, metricComparator: e.target.value })}
                >
                  <option value="">{t('proof.comparator.exact')}</option>
                  {(['approximately', 'almost', 'at_least', 'up_to', 'more_than'] as const).map((c) => (
                    <option key={c} value={c}>
                      {t(`proof.comparator.${c}`)}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  className={inputClass}
                  placeholder={t('proof.fields.metricValue')}
                  value={draft.metricValue}
                  onChange={(e) => setDraft({ ...draft, metricValue: e.target.value })}
                />
                <input
                  className={inputClass}
                  placeholder={t('proof.fields.metricUnit')}
                  value={draft.metricUnit}
                  onChange={(e) => setDraft({ ...draft, metricUnit: e.target.value })}
                />
              </div>
              {/* Judgement the comparability arrays cannot express: when a
                  reviewer says this proof applies, and who it must never reach. */}
              <input
                className={inputClass}
                placeholder={t('proof.fields.bestFit')}
                value={draft.bestFit}
                onChange={(e) => setDraft({ ...draft, bestFit: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('proof.fields.neverUseFor')}
                value={draft.neverUseFor}
                onChange={(e) => setDraft({ ...draft, neverUseFor: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('proof.fields.comparableIndustries')}
                value={draft.comparableIndustries}
                onChange={(e) => setDraft({ ...draft, comparableIndustries: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('proof.fields.prohibited')}
                value={draft.prohibitedTransformations}
                onChange={(e) => setDraft({ ...draft, prohibitedTransformations: e.target.value })}
              />

              {/* Without at least one capability the proof can never be selected,
                  so the consequence is stated rather than left to be discovered. */}
              <div>
                <p className="text-xs text-content-faint mb-1">{t('proof.fields.capabilities')}</p>
                {caps.length === 0 ? (
                  <p className="text-xs" style={{ color: 'rgb(var(--warn-text))' }}>
                    {t('proof.noCapabilities')}
                  </p>
                ) : (
                  <div className="space-y-1">
                    {caps.map((cap) => (
                      <label key={cap.id} className="flex items-center gap-2 text-xs text-content-secondary">
                        <input
                          type="checkbox"
                          checked={draft.allowedCapabilityIds.includes(cap.id)}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              allowedCapabilityIds: e.target.checked
                                ? [...draft.allowedCapabilityIds, cap.id]
                                : draft.allowedCapabilityIds.filter((id) => id !== cap.id),
                            })
                          }
                        />
                        {cap.name}
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex gap-2">
                <button className={btnXsPrimary} disabled={!canSubmit} onClick={() => createMutation.mutate()}>
                  {createMutation.isPending ? t('proof.saving') : t('proof.save')}
                </button>
                <button
                  className={btnXsSecondary}
                  onClick={() => {
                    setDraft(EMPTY_DRAFT);
                    setAdding(false);
                  }}
                >
                  {t('proof.cancel')}
                </button>
              </div>
              <p className="text-xs text-content-faint">{t('proof.listHint')}</p>
            </div>
          )}
        </>
      )}
    </Section>
  );
}

function ProofCard({
  proof,
  capabilityNames,
  canEdit,
  busy,
  onSetStatus,
  onDelete,
}: {
  proof: ProofUnit;
  capabilityNames: string[];
  canEdit: boolean;
  busy: boolean;
  onSetStatus: (status: RegistryStatus) => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation('profile');
  const style = STATUS_STYLE[proof.status];
  const metric =
    proof.metricValue !== null ? ` (${proof.metricValue}${proof.metricUnit ? ` ${proof.metricUnit}` : ''})` : '';

  return (
    <div className="rounded-lg p-3" style={{ border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}>
      <div className="flex items-start justify-between gap-3 mb-2">
        <p className="text-sm text-content-primary">
          <span className="font-medium">{proof.actor}</span>
          {proof.context ? <span className="text-content-muted"> — {proof.context}</span> : null}
        </p>
        <span
          className="flex-shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
          style={{ background: style.bg, border: `1px solid ${style.border}`, color: style.text }}
        >
          {t(`capabilities.status.${proof.status}`)}
        </span>
      </div>

      <p className="text-xs text-content-secondary mb-1">
        {proof.productAction} → {proof.outcome}
        {metric}
      </p>

      {/* Unscoped proof is never selected, so say so rather than showing nothing. */}
      <p className="text-xs mb-1" style={capabilityNames.length === 0 ? { color: 'rgb(var(--warn-text))' } : undefined}>
        <span className="text-content-faint">{t('proof.fields.capabilities')}: </span>
        {capabilityNames.length > 0 ? capabilityNames.join(', ') : t('proof.unscoped')}
      </p>

      {proof.prohibitedTransformations.length > 0 && (
        <p className="text-xs text-content-muted">
          <span className="text-content-faint">{t('proof.fields.prohibited')}: </span>
          {proof.prohibitedTransformations.join(', ')}
        </p>
      )}

      {canEdit && (
        <div className="flex gap-2 mt-2">
          {proof.status !== 'reviewed' ? (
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
