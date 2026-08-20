import { Dialog as BaseDialog } from '@base-ui/react/dialog';

/**
 * Skinned Base UI dialog.
 *
 * This exists beside the hand-rolled `components/ui/Modal.tsx`, which it does
 * NOT yet replace — eight modal wrappers were consolidated into that one, so it
 * migrates in Phase 2 with the navigation shell, when every screen is being
 * touched anyway (redesign roadmap §4.1).
 *
 * What it buys when that swap happens: the current `Modal` closes on Esc and on
 * an overlay click, and that is the whole of it — no portal, no focus trap, no
 * focus restore, no `role="dialog"`, no `aria-modal`, no scroll lock. All of it
 * is default behaviour here.
 *
 * Composition is left open (`Root` / `Trigger` / `Popup` / …) rather than being
 * wrapped into a single `<Dialog title=… />` prop bag, because the parts differ
 * per screen and a prop bag would grow one prop per caller.
 */

export const Dialog = {
  Root: BaseDialog.Root,
  Trigger: BaseDialog.Trigger,
  Close: BaseDialog.Close,

  Backdrop: (props: BaseDialog.Backdrop.Props) => (
    <BaseDialog.Backdrop
      {...props}
      className={[
        'fixed inset-0 z-50 bg-black/60 backdrop-blur-sm',
        'transition-opacity duration-200',
        'data-[starting-style]:opacity-0 data-[ending-style]:opacity-0',
        props.className ?? '',
      ].join(' ')}
    />
  ),

  Popup: (props: BaseDialog.Popup.Props) => (
    <BaseDialog.Popup
      {...props}
      className={[
        'fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2',
        'w-[calc(100vw-2rem)] max-w-md p-6',
        'rounded-panel bg-surface-card border border-brand-border shadow-modal',
        'text-content-primary',
        'transition-[opacity,scale] duration-200',
        'data-[starting-style]:opacity-0 data-[starting-style]:scale-95',
        'data-[ending-style]:opacity-0 data-[ending-style]:scale-95',
        props.className ?? '',
      ].join(' ')}
    />
  ),

  Portal: BaseDialog.Portal,

  Title: (props: BaseDialog.Title.Props) => (
    <BaseDialog.Title {...props} className={`text-heading font-semibold ${props.className ?? ''}`} />
  ),

  Description: (props: BaseDialog.Description.Props) => (
    <BaseDialog.Description
      {...props}
      className={`text-body text-content-secondary mt-2 ${props.className ?? ''}`}
    />
  ),
};
