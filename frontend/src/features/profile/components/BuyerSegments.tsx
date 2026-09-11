import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { buyerSegmentApi, capabilityApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import { inputClass } from '../../../lib/styles';
import type { BuyerSegment } from '../../../types';
import { RegistryPanel } from './registry/shared';
import { NEW_ROW, STATUS_STYLE, toList, useRegistryMutations, type FieldSchema } from './registry/helpers';

interface Props {
  canEdit: boolean;
}

const SENIORITIES = ['ic', 'manager', 'director', 'vp', 'c_level'] as const;
const EXPERIENCES = ['any', 'new_in_seat', 'established', 'tenured'] as const;
const PROVENANCES = ['observed', 'operator_experience', 'hypothesis'] as const;

const EMPTY_DRAFT = {
  name: '',
  buyerFunction: 'sales',
  seniority: 'vp' as (typeof SENIORITIES)[number],
  experience: 'any' as (typeof EXPERIENCES)[number],
  // Defaults to the weakest claim on purpose: a row is a hypothesis until
  // someone says otherwise, not the reverse.
  provenance: 'hypothesis' as (typeof PROVENANCES)[number],
  moment: '',
  consequence: '',
  ownedMetric: '',
  currentWorkaround: '',
  theirWords: '',
  neverCallIt: '',
  urgentWhen: '',
  notAFitWhen: '',
  // The join that makes capability selection work without a research signal.
  // Shipping this form without it left every segment unlinked, so selection
  // returned nothing and generated emails never named the product.
  capabilityIds: [] as string[],
};

type Draft = typeof EMPTY_DRAFT;

function toInput(draft: Draft) {
  return {
    name: draft.name.trim(),
    buyerFunction: draft.buyerFunction.trim(),
    seniority: draft.seniority,
    experience: draft.experience,
    provenance: draft.provenance,
    moment: draft.moment.trim() || null,
    consequence: draft.consequence.trim() || null,
    ownedMetric: draft.ownedMetric.trim() || null,
    currentWorkaround: draft.currentWorkaround.trim() || null,
    theirWords: toList(draft.theirWords),
    neverCallIt: toList(draft.neverCallIt),
    urgentWhen: draft.urgentWhen.trim() || null,
    notAFitWhen: toList(draft.notAFitWhen),
    capabilityIds: draft.capabilityIds,
  };
}

/**
 * Describe the buyer, so generated copy does not have to guess.
 *
 * The product registry says what we can claim; this says whose week it lands in.
 * Two things are load-bearing and worth the extra fields: the `moment` has to be
 * a scene rather than a category ("ramp is slow" earns nothing), and
 * `provenance` decides whether copy may state it as fact or has to raise it as a
 * question. With no customer proof to cite, recognition is the credibility.
 */
export function BuyerSegments({ canEdit }: Props) {
  const { t } = useTranslation('profile');
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  // Editing an existing row rather than recreating it: the six legacy segments
  // hold approval history and stable IDs that generation telemetry references,
  // and delete-and-recreate would discard both.
  const [editingId, setEditingId] = useState<string | null>(null);

  const { data: segments, isLoading } = useQuery({
    queryKey: qk.buyerSegments,
    queryFn: buyerSegmentApi.list,
    ...STATIC_QUERY,
  });

  // Only approved capabilities are selectable: linking a draft would create a
  // segment that resolves to nothing at runtime.
  const { data: capabilities } = useQuery({
    queryKey: qk.capabilities,
    queryFn: capabilityApi.list,
    ...STATIC_QUERY,
  });
  const approvedCapabilities = (capabilities ?? []).filter((c) => c.status === 'reviewed');

  const m = useRegistryMutations(qk.buyerSegments, buyerSegmentApi);

  const schema: FieldSchema<Draft>[] = [
    { key: 'name', kind: 'text', labelKey: 'buyerSegments.fields.name' },
    {
      kind: 'custom',
      render: () => (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            className={inputClass}
            placeholder={t('buyerSegments.fields.function')}
            value={draft.buyerFunction}
            onChange={(e) => setDraft({ ...draft, buyerFunction: e.target.value })}
          />
          <select
            className={inputClass}
            value={draft.seniority}
            onChange={(e) => setDraft({ ...draft, seniority: e.target.value as Draft['seniority'] })}
          >
            {SENIORITIES.map((s) => (
              <option key={s} value={s}>
                {t(`buyerSegments.seniority.${s}`)}
              </option>
            ))}
          </select>
          <select
            className={inputClass}
            value={draft.experience}
            onChange={(e) => setDraft({ ...draft, experience: e.target.value as Draft['experience'] })}
          >
            {EXPERIENCES.map((x) => (
              <option key={x} value={x}>
                {t(`buyerSegments.experience.${x}`)}
              </option>
            ))}
          </select>
        </div>
      ),
    },
    // The field the whole table exists for. A textarea, not an input: a one-line
    // box invites "ramp is slow", which earns no reply.
    {
      kind: 'custom',
      render: () => (
        <>
          <textarea
            className={`${inputClass} min-h-20`}
            placeholder={t('buyerSegments.fields.moment')}
            value={draft.moment}
            onChange={(e) => setDraft({ ...draft, moment: e.target.value })}
          />
          <p className="text-xs text-content-faint -mt-1 mb-1">{t('buyerSegments.momentHint')}</p>
        </>
      ),
    },
    { key: 'consequence', kind: 'text', labelKey: 'buyerSegments.fields.consequence' },
    { key: 'ownedMetric', kind: 'text', labelKey: 'buyerSegments.fields.ownedMetric' },
    { key: 'currentWorkaround', kind: 'text', labelKey: 'buyerSegments.fields.currentWorkaround' },
    { key: 'urgentWhen', kind: 'text', labelKey: 'buyerSegments.fields.urgentWhen' },
    { key: 'theirWords', kind: 'text', labelKey: 'buyerSegments.fields.theirWords' },
    { key: 'neverCallIt', kind: 'text', labelKey: 'buyerSegments.fields.neverCallIt' },
    // The anti-persona. Without it, every nearby title gets this problem
    // asserted at them.
    { key: 'notAFitWhen', kind: 'text', labelKey: 'buyerSegments.fields.notAFitWhen' },
    // Without at least one link, this segment can describe the buyer but cannot
    // tell generation what to offer them.
    {
      kind: 'custom',
      render: () => (
        <div className="border border-brand/15 rounded-lg p-2 space-y-1">
          <p className="text-xs text-content-muted">{t('buyerSegments.fields.capabilities')}</p>
          {approvedCapabilities.length === 0 ? (
            <p className="text-xs" style={{ color: 'rgb(var(--warn-text))' }}>
              {t('buyerSegments.noCapabilities')}
            </p>
          ) : (
            approvedCapabilities.map((cap) => (
              <label key={cap.id} className="flex items-center gap-2 text-xs text-content-secondary">
                <input
                  type="checkbox"
                  checked={draft.capabilityIds.includes(cap.id)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      capabilityIds: e.target.checked
                        ? [...draft.capabilityIds, cap.id]
                        : draft.capabilityIds.filter((id) => id !== cap.id),
                    })
                  }
                />
                {cap.name}
              </label>
            ))
          )}
          {draft.capabilityIds.length === 0 && approvedCapabilities.length > 0 && (
            <p className="text-xs" style={{ color: 'rgb(var(--warn-text))' }}>
              {t('buyerSegments.noCapabilityLinked')}
            </p>
          )}
        </div>
      ),
    },
    {
      kind: 'custom',
      render: () => (
        <>
          <select
            className={inputClass}
            value={draft.provenance}
            onChange={(e) => setDraft({ ...draft, provenance: e.target.value as Draft['provenance'] })}
          >
            {PROVENANCES.map((p) => (
              <option key={p} value={p}>
                {t(`buyerSegments.provenance.${p}`)}
              </option>
            ))}
          </select>
          <p className="text-xs text-content-faint -mt-1">{t('buyerSegments.provenanceHint')}</p>
          {editingId && editingId !== NEW_ROW && (
            <p className="text-xs" style={{ color: 'rgb(var(--warn-text))' }}>
              {t('buyerSegments.editReturnsToDraft')}
            </p>
          )}
        </>
      ),
    },
  ];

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
    <RegistryPanel<BuyerSegment, Draft>
      tPrefix="buyerSegments"
      cardClassName="bg-surface-card border border-brand/15 rounded-xl p-4 space-y-2"
      canEdit={canEdit}
      isLoading={isLoading}
      rows={segments ?? []}
      schema={schema}
      draft={draft}
      setDraft={setDraft}
      emptyDraft={EMPTY_DRAFT}
      editingId={editingId}
      setEditingId={setEditingId}
      onSave={save}
      saving={m.saving}
      busy={m.busy}
      canSave={!!(draft.name.trim() && draft.buyerFunction.trim())}
      renderSummary={(segment) => <SegmentSummary segment={segment} />}
      onEdit={(segment) => {
        setEditingId(segment.id);
        setDraft({
          name: segment.name,
          buyerFunction: segment.buyerFunction,
          seniority: segment.seniority as Draft['seniority'],
          experience: segment.experience as Draft['experience'],
          provenance: segment.provenance as Draft['provenance'],
          moment: segment.moment ?? '',
          consequence: segment.consequence ?? '',
          ownedMetric: segment.ownedMetric ?? '',
          currentWorkaround: segment.currentWorkaround ?? '',
          theirWords: segment.theirWords.join(', '),
          neverCallIt: segment.neverCallIt.join(', '),
          urgentWhen: segment.urgentWhen ?? '',
          notAFitWhen: segment.notAFitWhen.join(', '),
          capabilityIds: segment.capabilityIds,
        });
      }}
      onSetStatus={(id, status) => m.setStatus.mutate({ id, status })}
      onDelete={(id) => m.remove.mutate(id)}
    />
  );
}

function SegmentSummary({ segment }: { segment: BuyerSegment }) {
  const { t } = useTranslation('profile');
  const style = STATUS_STYLE[segment.status];

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-content-primary truncate">{segment.name}</p>
          <p className="text-xs text-content-faint mt-0.5">
            {segment.buyerFunction} · {t(`buyerSegments.seniority.${segment.seniority}`)} ·{' '}
            {t(`buyerSegments.experience.${segment.experience}`)}
          </p>
        </div>
        {/* The same pill as the other two registries. This one was a 10px uppercase variant, which
            put "Reviewed" below the size anything in the app is read at, on the one card that did. */}
        <span
          className="inline-flex shrink-0 items-center rounded-pill border px-2 py-0.5 text-caption font-medium"
          style={{ background: style.bg, borderColor: style.border, color: style.text }}
        >
          {t(`buyerSegments.status.${segment.status}`)}
        </span>
      </div>

      {segment.moment && <p className="text-xs text-content-secondary">{segment.moment}</p>}

      {segment.capabilityIds.length === 0 && (
        <p className="text-xs" style={{ color: 'rgb(var(--warn-text))' }}>
          {t('buyerSegments.noCapabilityLinked')}
        </p>
      )}

      {/* Stated prominently because it decides whether copy asserts this or asks
          about it — the difference between recognition and a confident guess. */}
      <p className="text-xs" style={{ color: segment.provenance === 'observed' ? undefined : 'rgb(var(--warn-text))' }}>
        {t(`buyerSegments.provenance.${segment.provenance}`)}
      </p>
    </>
  );
}
