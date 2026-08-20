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

  Panel: (props: BaseCollapsible.Panel.Props) => (
    <BaseCollapsible.Panel
      {...props}
      className={[
        'overflow-hidden',
        'h-[var(--collapsible-panel-height)]',
        'transition-[height] duration-200 ease-out',
        'data-[starting-style]:h-0 data-[ending-style]:h-0',
        props.className ?? '',
      ].join(' ')}
    />
  ),
};
