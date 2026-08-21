import { Modal } from './Modal';

/**
 * Small confirm dialog for destructive actions (delete, etc). Built on Modal.
 * `danger` styles the confirm button red.
 */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  isPending = false,
  danger = true,
}: {
  title: string;
  body?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  isPending?: boolean;
  danger?: boolean;
}) {
  return (
    <Modal onClose={onCancel} title={title} size="sm">
      {body && <p className="text-sm text-content-secondary">{body}</p>}
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-6">
        <button
          onClick={onCancel}
          className="px-4 py-2 rounded-lg text-sm text-content-muted hover:text-content-primary transition-colors"
        >
          {cancelLabel}
        </button>
        <button
          onClick={onConfirm}
          disabled={isPending}
          className={`px-4 py-2 rounded-control text-sm font-semibold text-white disabled:opacity-50 transition-opacity ${
            danger ? 'bg-danger hover:brightness-110' : ''
          }`}
          style={danger ? undefined : { background: 'var(--brand-gradient)' }}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
