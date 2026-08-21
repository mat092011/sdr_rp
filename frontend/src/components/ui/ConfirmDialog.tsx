import { AlertDialog } from './base';

/**
 * Confirm a destructive action. Six call sites, all passing the same props they
 * always did.
 *
 * Built on `AlertDialog` rather than `Dialog` since Phase 2, and the difference
 * is behavioural: an alert dialog **cannot be dismissed by clicking past it**.
 * That is not a default switched off but a prop that does not exist — Base UI
 * omits `disablePointerDismissal` from this component's type. Clicking beside
 * "delete this tenant?" is how people delete things they meant to keep, and the
 * old `Modal` this was built on closed on exactly that click. Esc still
 * cancels, so there is still one deliberate way out that is not "confirm".
 *
 * The confirm button uses `danger-solid`/`danger-on-solid`, not `danger` +
 * `text-white`: the Phase 1 audit measured that pair at 3.76:1, below AA, on a
 * filled destructive button — which is this button.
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
    <AlertDialog.Root
      open
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Backdrop />
        <AlertDialog.Popup>
          <AlertDialog.Title>{title}</AlertDialog.Title>
          {body && <AlertDialog.Description>{body}</AlertDialog.Description>}

          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Close className="rounded-control px-4 py-2 text-label text-content-muted transition-colors hover:text-content-primary">
              {cancelLabel}
            </AlertDialog.Close>
            <button
              onClick={onConfirm}
              disabled={isPending}
              className={`rounded-control px-4 py-2 text-label font-semibold transition-opacity disabled:opacity-50 ${
                danger ? 'bg-danger-solid text-danger-on-solid hover:brightness-110' : 'text-white'
              }`}
              style={danger ? undefined : { background: 'var(--brand-gradient)' }}
            >
              {confirmLabel}
            </button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
