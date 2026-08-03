import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { capabilityApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import { inputClass } from '../../../lib/styles';
import type { ProofUnit } from '../../../types';
import { RegistryPanel, StatusBadge } from './registry/shared';
import { toList, useRegistryMutations, type FieldSchema } from './registry/helpers';

interface Props {
  canEdit: boolean;
}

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

type Draft = typeof EMPTY_DRAFT;

const COMPARATORS = ['approximately', 'almost', 'at_least', 'up_to', 'more_than'] as const;

function toInput(draft: Draft) {
  return {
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
  };
}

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
 *
 * Alone among the registries this has no edit path — a proof unit is a record
 * of something that happened once, so it is added or removed, never revised.
 */
export function ProofLibrary({ canEdit }: Props) {
  const { t } = useTranslation('profile');
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState<string | null>(null);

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
  const caps = capabilities ?? [];

  const m = useRegistryMutations(qk.proofUnits, {
    create: capabilityApi.createProof,
    setStatus: capabilityApi.setProofStatus,
    remove: capabilityApi.removeProof,
  });

  const schema: FieldSchema<Draft>[] = [
    { key: 'actor', kind: 'text', labelKey: 'proof.fields.actor' },
    { key: 'context', kind: 'text', labelKey: 'proof.fields.context' },
    { key: 'productAction', kind: 'text', labelKey: 'proof.fields.productAction' },
    { key: 'outcome', kind: 'text', labelKey: 'proof.fields.outcome' },
    // Value and unit stay separate so the number can be checked against
    // generated copy without parsing prose.
    {
      kind: 'custom',
      render: () => (
        <div className="flex gap-2">
          <select
            className={inputClass}
            value={draft.metricComparator}
            onChange={(e) => setDraft({ ...draft, metricComparator: e.target.value })}
          >
            <option value="">{t('proof.comparator.exact')}</option>
            {COMPARATORS.map((c) => (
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
      ),
    },
    // Judgement the comparability arrays cannot express: when a reviewer says
    // this proof applies, and who it must never reach.
    { key: 'bestFit', kind: 'text', labelKey: 'proof.fields.bestFit' },
    { key: 'neverUseFor', kind: 'text', labelKey: 'proof.fields.neverUseFor' },
    { key: 'comparableIndustries', kind: 'text', labelKey: 'proof.fields.comparableIndustries' },
    { key: 'prohibitedTransformations', kind: 'text', labelKey: 'proof.fields.prohibited' },
    // Without at least one capability the proof can never be selected, so the
    // consequence is stated rather than left to be discovered.
    {
      kind: 'custom',
      render: () => (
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
      ),
    },
  ];

  return (
    <RegistryPanel<ProofUnit, Draft>
      tPrefix="proof"
      // proof.* carries no status or action strings; they live under capabilities.*.
      actionPrefix="capabilities"
      hintKey="proof.listHint"
      canEdit={canEdit}
      isLoading={isLoading}
      rows={proofUnits ?? []}
      schema={schema}
      draft={draft}
      setDraft={setDraft}
      emptyDraft={EMPTY_DRAFT}
      editingId={editingId}
      setEditingId={setEditingId}
      onSave={() =>
        m.create.mutate(toInput(draft) as never, {
          onSuccess: () => {
            setDraft(EMPTY_DRAFT);
            setEditingId(null);
            m.invalidate();
          },
        })
      }
      saving={m.saving}
      busy={m.busy}
      canSave={!!(draft.actor.trim() && draft.productAction.trim() && draft.outcome.trim())}
      renderSummary={(proof) => (
        <ProofSummary
          proof={proof}
          capabilityNames={caps.filter((c) => proof.allowedCapabilityIds.includes(c.id)).map((c) => c.name)}
        />
      )}
      onSetStatus={(id, status) => m.setStatus.mutate({ id, status })}
      onDelete={(id) => m.remove.mutate(id)}
    />
  );
}

function ProofSummary({ proof, capabilityNames }: { proof: ProofUnit; capabilityNames: string[] }) {
  const { t } = useTranslation('profile');
  const metric =
    proof.metricValue !== null ? ` (${proof.metricValue}${proof.metricUnit ? ` ${proof.metricUnit}` : ''})` : '';

  return (
    <>
      <div className="flex items-start justify-between gap-3 mb-2">
        <p className="text-sm text-content-primary">
          <span className="font-medium">{proof.actor}</span>
          {proof.context ? <span className="text-content-muted"> — {proof.context}</span> : null}
        </p>
        <StatusBadge status={proof.status} actionPrefix="capabilities" />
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
    </>
  );
}
