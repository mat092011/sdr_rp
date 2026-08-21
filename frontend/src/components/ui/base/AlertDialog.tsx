import { AlertDialog as BaseAlertDialog } from '@base-ui/react/alert-dialog';

/**
 * Skinned Base UI alert dialog — destructive confirmations.
 *
 * Distinct from `Dialog` in behaviour, not just in styling: it cannot be
 * dismissed by clicking past it. `AlertDialogRoot.Props` is
 * `Omit<DialogRoot.Props, 'modal' | 'disablePointerDismissal' | …>`, so unlike
 * `Dialog` that is not a default you can switch off — the prop is gone. Clicking
 * beside "delete this tenant?" is how people delete things they meant to keep.
 *
 * Esc *does* still close it (verified against 1.7.0, not assumed from the name),
 * so Escape remains an explicit, deliberate cancel.
 *
 * This is why `ConfirmDialog` gets this component rather than `Dialog` when it
 * migrates in Phase 2.
 */

export const AlertDialog = {
  Root: BaseAlertDialog.Root,
  Trigger: BaseAlertDialog.Trigger,
  Close: BaseAlertDialog.Close,
  Portal: BaseAlertDialog.Portal,

  Backdrop: (props: BaseAlertDialog.Backdrop.Props) => (
    <BaseAlertDialog.Backdrop
      {...props}
      className={[
        'fixed inset-0 z-50 bg-black/60 backdrop-blur-sm',
        'transition-opacity duration-200',
        'data-[starting-style]:opacity-0 data-[ending-style]:opacity-0',
        props.className ?? '',
      ].join(' ')}
    />
  ),

  Popup: (props: BaseAlertDialog.Popup.Props) => (
    <BaseAlertDialog.Popup
      {...props}
      className={[
        'fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2',
        'w-[calc(100vw-2rem)] max-w-sm p-6',
        'rounded-panel bg-surface-card border border-danger-border shadow-modal',
        'text-content-primary',
        'transition-[opacity,scale] duration-200',
        'data-[starting-style]:opacity-0 data-[starting-style]:scale-95',
        'data-[ending-style]:opacity-0 data-[ending-style]:scale-95',
        props.className ?? '',
      ].join(' ')}
    />
  ),

  Title: (props: BaseAlertDialog.Title.Props) => (
    <BaseAlertDialog.Title {...props} className={`text-heading font-semibold ${props.className ?? ''}`} />
  ),

  Description: (props: BaseAlertDialog.Description.Props) => (
    <BaseAlertDialog.Description
      {...props}
      className={`text-body text-content-secondary mt-2 ${props.className ?? ''}`}
    />
  ),
};
