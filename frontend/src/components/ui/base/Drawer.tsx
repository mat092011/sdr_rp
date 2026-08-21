import { Drawer as BaseDrawer } from '@base-ui/react/drawer';

/**
 * Skinned Base UI drawer — the sidebar on mobile.
 *
 * Not in the redesign roadmap's §4.1 mapping: that table was written before
 * 1.7.0 shipped this component, and it sent the mobile sidebar nowhere. The
 * hand-rolled drawer it replaces carried the same gap `Modal` did — a manual
 * `keydown` listener for Esc, a manual `document.body.style.overflow` lock, a
 * hand-set `aria-modal`, and no focus trap at all, so tabbing out of an open
 * drawer landed you on the page behind it. `modal` (the default) supplies the
 * trap, the scroll lock and the outside-press dismissal together.
 *
 * `swipeDirection="left"` is the direction the drawer is *thrown away* in, not
 * the edge it lives on — the edge is this file's CSS.
 */

export const Drawer = {
  Root: BaseDrawer.Root,
  Portal: BaseDrawer.Portal,
  Trigger: BaseDrawer.Trigger,
  Close: BaseDrawer.Close,
  Title: BaseDrawer.Title,
  Description: BaseDrawer.Description,

  Backdrop: (props: BaseDrawer.Backdrop.Props) => (
    <BaseDrawer.Backdrop
      {...props}
      className={[
        'fixed inset-0 z-40 bg-black/55',
        'transition-opacity duration-200',
        'data-[starting-style]:opacity-0 data-[ending-style]:opacity-0',
        props.className ?? '',
      ].join(' ')}
    />
  ),

  /** Anchored to the inline-start edge, full height, sized by the caller. */
  Popup: (props: BaseDrawer.Popup.Props) => (
    <BaseDrawer.Popup
      {...props}
      className={[
        'fixed inset-y-0 left-0 z-50 flex flex-col',
        'bg-surface-page border-r border-brand-border',
        'transition-transform duration-200 ease-out',
        'data-[starting-style]:-translate-x-full data-[ending-style]:-translate-x-full',
        props.className ?? '',
      ].join(' ')}
    />
  ),
};
