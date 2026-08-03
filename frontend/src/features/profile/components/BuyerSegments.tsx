import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { buyerSegmentApi, capabilityApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import { inputClass, btnXsPrimary, btnXsSecondary } from '../../../lib/styles';
import { Section, Spinner } from '../../../components/ui';
import type { BuyerSegment, RegistryStatus } from '../../../types';

interface Props {
  /** Only admins and owners may create or approve segments. */
  canEdit: boolean;
}

/** Comma-separated input <-> string[], matching the capability registry. */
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

const SENIORITIES = ['ic', 'manager', 'director', 'vp', 'c_level'] as const;
const EXPERIENCES = ['any', 'new_in_seat', 'established', 'tenured'] as const;
const PROVENANCES = ['hypothesis', 'operator_experience', 'observed'] as const;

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
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [adding, setAdding] = useState(false);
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

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: qk.buyerSegments });

  const createMutation = useMutation({
    mutationFn: () =>
      buyerSegmentApi.create({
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
      }),
    onSuccess: () => {
      setDraft(EMPTY_DRAFT);
      setAdding(false);
      invalidate();
    },
  });

  const updateMutation = useMutation({
    mutationFn: (id: string) =>
      buyerSegmentApi.update(id, {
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
      }),
    onSuccess: () => {
      setDraft(EMPTY_DRAFT);
      setEditingId(null);
      invalidate();
    },
  });

  const beginEdit = (segment: BuyerSegment) => {
    setAdding(false);
    setEditingId(segment.id);
    setDraft({
      name: segment.name,
      buyerFunction: segment.buyerFunction,
      seniority: segment.seniority,
      experience: segment.experience,
      provenance: segment.provenance,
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
  };

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: RegistryStatus }) => buyerSegmentApi.setStatus(id, status),
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => buyerSegmentApi.remove(id),
    onSuccess: invalidate,
  });

  const rows = segments ?? [];
  const reviewedCount = rows.filter((s) => s.status === 'reviewed').length;

  return (
    <Section title={t('buyerSegments.title')}>
      <p className="text-xs text-content-muted mb-4">{t('buyerSegments.description')}</p>

      {isLoading ? (
        <Spinner />
      ) : (
        <>
          {/* Only reviewed rows reach generation, so this is the number that matters. */}
          <p className="text-xs mb-3" style={{ color: reviewedCount === 0 ? 'rgb(var(--warn-text))' : undefined }}>
            {reviewedCount === 0
              ? t('buyerSegments.noneReviewed')
              : t('buyerSegments.reviewedCount', { count: reviewedCount, total: rows.length })}
          </p>

          <div className="space-y-3">
            {rows.map((segment) => (
              <SegmentCard
                key={segment.id}
                segment={segment}
                canEdit={canEdit}
                onSetStatus={(status) => statusMutation.mutate({ id: segment.id, status })}
                onEdit={() => beginEdit(segment)}
                onDelete={() => deleteMutation.mutate(segment.id)}
                busy={statusMutation.isPending || deleteMutation.isPending}
              />
            ))}
          </div>

          {canEdit && !adding && (
            <button onClick={() => setAdding(true)} className={`${btnXsSecondary} mt-4`}>
              {t('buyerSegments.add')}
            </button>
          )}

          {canEdit && (adding || editingId) && (
            <div className="mt-4 space-y-2">
              <input
                className={inputClass}
                placeholder={t('buyerSegments.fields.name')}
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />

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
                  onChange={(e) => setDraft({ ...draft, seniority: e.target.value as typeof draft.seniority })}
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
                  onChange={(e) => setDraft({ ...draft, experience: e.target.value as typeof draft.experience })}
                >
                  {EXPERIENCES.map((x) => (
                    <option key={x} value={x}>
                      {t(`buyerSegments.experience.${x}`)}
                    </option>
                  ))}
                </select>
              </div>

              {/* The field the whole table exists for. A textarea, not an input:
                  a one-line box invites "ramp is slow", which earns no reply. */}
              <textarea
                className={`${inputClass} min-h-[5rem]`}
                placeholder={t('buyerSegments.fields.moment')}
                value={draft.moment}
                onChange={(e) => setDraft({ ...draft, moment: e.target.value })}
              />
              <p className="text-xs text-content-faint -mt-1 mb-1">{t('buyerSegments.momentHint')}</p>

              <input
                className={inputClass}
                placeholder={t('buyerSegments.fields.consequence')}
                value={draft.consequence}
                onChange={(e) => setDraft({ ...draft, consequence: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('buyerSegments.fields.ownedMetric')}
                value={draft.ownedMetric}
                onChange={(e) => setDraft({ ...draft, ownedMetric: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('buyerSegments.fields.currentWorkaround')}
                value={draft.currentWorkaround}
                onChange={(e) => setDraft({ ...draft, currentWorkaround: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('buyerSegments.fields.urgentWhen')}
                value={draft.urgentWhen}
                onChange={(e) => setDraft({ ...draft, urgentWhen: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('buyerSegments.fields.theirWords')}
                value={draft.theirWords}
                onChange={(e) => setDraft({ ...draft, theirWords: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t('buyerSegments.fields.neverCallIt')}
                value={draft.neverCallIt}
                onChange={(e) => setDraft({ ...draft, neverCallIt: e.target.value })}
              />
              {/* The anti-persona. Without it, every nearby title gets this
                  problem asserted at them. */}
              <input
                className={inputClass}
                placeholder={t('buyerSegments.fields.notAFitWhen')}
                value={draft.notAFitWhen}
                onChange={(e) => setDraft({ ...draft, notAFitWhen: e.target.value })}
              />

              {/* Without at least one link, this segment can describe the buyer
                  but cannot tell generation what to offer them. */}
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

              <select
                className={inputClass}
                value={draft.provenance}
                onChange={(e) => setDraft({ ...draft, provenance: e.target.value as typeof draft.provenance })}
              >
                {PROVENANCES.map((p) => (
                  <option key={p} value={p}>
                    {t(`buyerSegments.provenance.${p}`)}
                  </option>
                ))}
              </select>
              <p className="text-xs text-content-faint -mt-1">{t('buyerSegments.provenanceHint')}</p>
              {editingId && (
                <p className="text-xs" style={{ color: 'rgb(var(--warn-text))' }}>
                  {t('buyerSegments.editReturnsToDraft')}
                </p>
              )}

              <div className="flex gap-2">
                <button
                  className={btnXsPrimary}
                  disabled={
                    !draft.name.trim() ||
                    !draft.buyerFunction.trim() ||
                    createMutation.isPending ||
                    updateMutation.isPending
                  }
                  onClick={() => (editingId ? updateMutation.mutate(editingId) : createMutation.mutate())}
                >
                  {createMutation.isPending || updateMutation.isPending
                    ? t('buyerSegments.saving')
                    : t('buyerSegments.save')}
                </button>
                <button
                  className={btnXsSecondary}
                  onClick={() => {
                    setDraft(EMPTY_DRAFT);
                    setAdding(false);
                    setEditingId(null);
                  }}
                >
                  {t('buyerSegments.cancel')}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </Section>
  );
}

function SegmentCard({
  segment,
  canEdit,
  onSetStatus,
  onEdit,
  onDelete,
  busy,
}: {
  segment: BuyerSegment;
  canEdit: boolean;
  onSetStatus: (status: RegistryStatus) => void;
  onEdit: () => void;
  onDelete: () => void;
  busy: boolean;
}) {
  const { t } = useTranslation('profile');
  const style = STATUS_STYLE[segment.status];

  return (
    <div className="bg-surface-card border border-brand/15 rounded-xl p-4 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-content-primary truncate">{segment.name}</p>
          <p className="text-xs text-content-faint mt-0.5">
            {segment.buyerFunction} · {t(`buyerSegments.seniority.${segment.seniority}`)} ·{' '}
            {t(`buyerSegments.experience.${segment.experience}`)}
          </p>
        </div>
        <span
          className="flex-shrink-0 text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-full border"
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

      {canEdit && (
        <div className="flex gap-2 pt-1">
          <button className={btnXsSecondary} disabled={busy} onClick={onEdit}>
            {t('buyerSegments.edit')}
          </button>
          {segment.status !== 'reviewed' && (
            <button className={btnXsPrimary} disabled={busy} onClick={() => onSetStatus('reviewed')}>
              {t('buyerSegments.approve')}
            </button>
          )}
          {segment.status === 'reviewed' && (
            <button className={btnXsSecondary} disabled={busy} onClick={() => onSetStatus('draft')}>
              {t('buyerSegments.unapprove')}
            </button>
          )}
          <button className={btnXsSecondary} disabled={busy} onClick={onDelete}>
            {t('buyerSegments.delete')}
          </button>
        </div>
      )}
    </div>
  );
}
