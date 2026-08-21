import { Collapsible as BaseCollapsible } from '@base-ui/react/collapsible';

/**
 * Skinned Base UI collapsible — the sidebar feature rows that expand into a
 * sub-tree (§2.3).
 *
 * The height animation uses Base UI's `--collapsible-panel-height` custom
 * property, which it measures for you. That is the whole reason to take the
 * component: animating to `height: auto` is not possible in CSS, and the usual
 * workaround (a hard-coded max-height) either clips long content or animates at
 * the wrong speed for short content.
 *
 * The Impeccable `layout-transition` rule flags the height animation, correctly:
 * animating height does cost a layout pass per frame, and its advice is to use
 * `grid-template-rows` instead. Not taken here — that trick animates a grid track,
 * so the panel no longer has a measured height, which is the one thing this
 * component is being used for. Waived inline rather than left to re-fire; the
 * trade is one layout pass on a sidebar row against a max-height guess everywhere.
 */

export const Collapsible = {
  Root: BaseCollapsible.Root,

  Trigger: (props: BaseCollapsible.Trigger.Props) => (
    <BaseCollapsible.Trigger
      {...props}
      className={[
        'flex w-full items-center justify-between gap-2 px-3 py-2',
        'rounded-control text-label font-medium text-content-secondary',
        'hover:bg-brand-surface hover:text-content-primary transition-colors',
        props.className ?? '',
      ].join(' ')}
    />
  ),

  /**
   * Layout-free trigger: colour and focus only, the caller owns size and
   * arrangement.
   *
   * The sidebar needs it because its rows carry three separate targets — the
   * label navigates to the feature, a trailing arrow opens the full list, and
   * the disclosure is a third (§2.3). Only one of them can be the row, and
   * nesting a link inside `Trigger`'s `<button>` is invalid markup that would
   * undo the accessibility this component was taken for.
   */
  TriggerBare: (props: BaseCollapsible.Trigger.Props) => (
    <BaseCollapsible.Trigger
      {...props}
      className={[
        'rounded-control text-content-muted transition-colors hover:text-content-primary',
        props.className ?? '',
      ].join(' ')}
    />
  ),

  Panel: (props: BaseCollapsible.Panel.Props) => (
    <BaseCollapsible.Panel
      {...props}
      className={[
        'overflow-hidden',
        'h-[var(--collapsible-panel-height)]',
        // impeccable-disable-next-line layout-transition: the measured height IS the feature
        'transition-[height] duration-200 ease-out',
        'data-[starting-style]:h-0 data-[ending-style]:h-0',
        props.className ?? '',
      ].join(' ')}
    />
  ),
};
