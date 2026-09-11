import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { inputClass, btnXsPrimary, btnXsSecondary } from '../../../../lib/styles';
import { Section, Spinner } from '../../../../components/ui';
import type { RegistryStatus } from '../../../../types';
import { NEW_ROW, STATUS_STYLE, type FieldSchema } from './helpers';

/**
 * `actionPrefix` is separate from `tPrefix` because the locale files already
 * treat the verbs as shared: `proof.*` has no status or action keys and borrows
 * `capabilities.*` for them. Moving them would mean adding the same six strings
 * to three namespaces in four languages to say the same thing.
 */
export function StatusBadge({ status, actionPrefix }: { status: RegistryStatus; actionPrefix: string }) {
  const { t } = useTranslation('profile');
  const style = STATUS_STYLE[status];
  return (
    <span
      className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
      style={{ background: style.bg, border: `1px solid ${style.border}`, color: style.text }}
    >
      {t(`${actionPrefix}.status.${status}`)}
    </span>
  );
}

/**
 * Edit / approve / delete. Approve and unapprove are the same button flipped,
 * because a reviewed row that someone wants to change has to lose its approval.
 */
export function RowActions({
  actionPrefix,
  status,
  busy,
  onEdit,
  onSetStatus,
  onDelete,
}: {
  actionPrefix: string;
  status: RegistryStatus;
  busy: boolean;
  onEdit?: () => void;
  onSetStatus: (status: RegistryStatus) => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation('profile');
  return (
    <div className="flex gap-2 mt-2">
      {onEdit && (
        <button className={btnXsSecondary} disabled={busy} onClick={onEdit}>
          {t(`${actionPrefix}.edit`)}
        </button>
      )}
      {status !== 'reviewed' ? (
        <button className={btnXsPrimary} disabled={busy} onClick={() => onSetStatus('reviewed')}>
          {t(`${actionPrefix}.approve`)}
        </button>
      ) : (
        <button className={btnXsSecondary} disabled={busy} onClick={() => onSetStatus('draft')}>
          {t(`${actionPrefix}.unapprove`)}
        </button>
      )}
      <button className={btnXsSecondary} disabled={busy} onClick={onDelete}>
        {t(`${actionPrefix}.delete`)}
      </button>
    </div>
  );
}

export function RegistryFields<D extends Record<string, unknown>>({
  schema,
  draft,
  setDraft,
  tPrefix,
}: {
  schema: FieldSchema<D>[];
  draft: D;
  setDraft: (next: D) => void;
  tPrefix: string;
}) {
  const { t } = useTranslation('profile');

  return (
    <>
      {schema.map((field, i) => {
        if (field.kind === 'custom') return <div key={`custom-${i}`}>{field.render()}</div>;

        if (field.kind === 'group') {
          return (
            <div key={`group-${i}`} className="border border-brand/15 rounded-lg p-2 space-y-2">
              <p className="text-xs text-content-muted">{t(field.labelKey)}</p>
              <RegistryFields schema={field.fields} draft={draft} setDraft={setDraft} tPrefix={tPrefix} />
              {field.hintKey && <p className="text-xs text-content-faint">{t(field.hintKey)}</p>}
            </div>
          );
        }

        const value = draft[field.key];
        const set = (v: unknown) => setDraft({ ...draft, [field.key]: v });

        if (field.kind === 'checkbox') {
          return (
            <label key={field.key} className="flex items-center gap-2 text-xs text-content-secondary">
              <input type="checkbox" checked={!!value} onChange={(e) => set(e.target.checked)} />
              {t(field.labelKey)}
            </label>
          );
        }

        if (field.kind === 'select') {
          return (
            <select key={field.key} className={inputClass} value={String(value ?? '')} onChange={(e) => set(e.target.value)}>
              <option value="">{t(field.labelKey)}</option>
              {field.options.map((option) => (
                <option key={option} value={option}>
                  {field.optionPrefix ? t(`${field.optionPrefix}.${option}`) : option}
                </option>
              ))}
            </select>
          );
        }

        if (field.kind === 'textarea') {
          return (
            <textarea
              key={field.key}
              className={inputClass}
              rows={field.rows ?? 2}
              placeholder={t(field.labelKey)}
              value={String(value ?? '')}
              onChange={(e) => set(e.target.value)}
            />
          );
        }

        return (
          <input
            key={field.key}
            className={inputClass}
            type={field.kind === 'number' ? 'number' : 'text'}
            min={field.kind === 'number' ? 0 : undefined}
            placeholder={t(field.labelKey)}
            value={String(value ?? '')}
            onChange={(e) => set(e.target.value)}
          />
        );
      })}
    </>
  );
}

/**
 * The whole screen: heading, coverage line, rows, and the add/edit form.
 *
 * Only reviewed rows reach generation, so the count shown is of those — a
 * tenant who fills this in without approving anything would otherwise have no
 * way to know why nothing changed.
 */
export function RegistryPanel<T extends { id: string; status: RegistryStatus }, D extends Record<string, unknown>>({
  tPrefix,
  actionPrefix = tPrefix,
  hintKey,
  cardClassName,
  cardStyle,
  canEdit,
  isLoading,
  rows,
  schema,
  draft,
  setDraft,
  emptyDraft,
  editingId,
  setEditingId,
  onSave,
  saving,
  busy,
  canSave,
  renderSummary,
  onEdit,
  onSetStatus,
  onDelete,
}: {
  tPrefix: string;
  /** Namespace holding status/edit/approve/delete. Defaults to `tPrefix`. */
  actionPrefix?: string;
  /** Trailing hint under the form; omitted by registries that have none. */
  hintKey?: string;
  /** Row card styling. Segments render wider cards than the other two. */
  cardClassName?: string;
  cardStyle?: CSSProperties;
  canEdit: boolean;
  isLoading: boolean;
  rows: T[];
  schema: FieldSchema<D>[];
  draft: D;
  setDraft: (next: D) => void;
  emptyDraft: D;
  editingId: string | null;
  setEditingId: (id: string | null) => void;
  onSave: () => void;
  saving: boolean;
  busy: boolean;
  canSave: boolean;
  renderSummary: (row: T) => ReactNode;
  /** Omitted by registries with no edit path. */
  onEdit?: (row: T) => void;
  onSetStatus: (id: string, status: RegistryStatus) => void;
  onDelete: (id: string) => void;
}) {
  const { t } = useTranslation('profile');
  const reviewedCount = rows.filter((r) => r.status === 'reviewed').length;
  // One piece of state for both modes: `NEW_ROW` means the form is open for a
  // row that does not exist yet, any other id means it is open for that row.
  const formOpen = canEdit && editingId !== null;

  return (
    <Section title={t(`${tPrefix}.title`)}>
      <p className="mb-4 max-w-[65ch] text-caption leading-relaxed text-content-muted">{t(`${tPrefix}.description`)}</p>

      {isLoading ? (
        <Spinner />
      ) : (
        <>
          <p className={`mb-3 text-caption ${reviewedCount === 0 ? 'text-warning-on' : 'text-content-muted'}`}>
            {reviewedCount === 0
              ? t(`${tPrefix}.noneReviewed`)
              : t(`${tPrefix}.reviewedCount`, { count: reviewedCount, total: rows.length })}
          </p>

          <div className="space-y-3">
            {rows.map((row) => (
              <div
                key={row.id}
                className={cardClassName ?? 'rounded-card border border-brand-border p-3'}
                style={cardClassName ? cardStyle : undefined}
              >
                {renderSummary(row)}
                {canEdit && (
                  <RowActions
                    actionPrefix={actionPrefix}
                    status={row.status}
                    busy={busy}
                    onEdit={onEdit ? () => onEdit(row) : undefined}
                    onSetStatus={(status) => onSetStatus(row.id, status)}
                    onDelete={() => onDelete(row.id)}
                  />
                )}
              </div>
            ))}
          </div>

          {canEdit && !formOpen && (
            <button onClick={() => setEditingId(NEW_ROW)} className={`${btnXsSecondary} mt-4 gap-1.5`}>
              <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" d="M12 5v14m-7-7h14" />
              </svg>
              {t(`${tPrefix}.add`)}
            </button>
          )}

          {formOpen && (
            <div className="mt-4 space-y-2">
              <RegistryFields schema={schema} draft={draft} setDraft={setDraft} tPrefix={tPrefix} />
              <div className="flex gap-2">
                <button className={btnXsPrimary} disabled={!canSave || saving} onClick={onSave}>
                  {saving ? t(`${tPrefix}.saving`) : t(`${tPrefix}.save`)}
                </button>
                <button
                  className={btnXsSecondary}
                  onClick={() => {
                    setDraft(emptyDraft);
                    setEditingId(null);
                  }}
                >
                  {t(`${tPrefix}.cancel`)}
                </button>
              </div>
              {hintKey && <p className="text-xs text-content-faint">{t(hintKey)}</p>}
            </div>
          )}
        </>
      )}
    </Section>
  );
}
