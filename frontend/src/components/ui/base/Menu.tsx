import { Menu as BaseMenu } from '@base-ui/react/menu';

/**
 * Skinned Base UI menu — the account menu at the foot of the sidebar (§2.3),
 * replacing today's header dropdown in Phase 2.
 *
 * The `Positioner` is the part the current hand-rolled dropdown has no answer
 * for: it flips and shifts against the viewport, so a menu opened near the
 * bottom of the screen stays on screen instead of being clipped.
 */

export const Menu = {
  Root: BaseMenu.Root,
  Trigger: BaseMenu.Trigger,
  Portal: BaseMenu.Portal,
  Separator: (props: BaseMenu.Separator.Props) => (
    <BaseMenu.Separator {...props} className={`my-1 h-px bg-brand-border ${props.className ?? ''}`} />
  ),

  Positioner: (props: BaseMenu.Positioner.Props) => (
    <BaseMenu.Positioner {...props} className={`z-50 outline-none ${props.className ?? ''}`} />
  ),

  Popup: (props: BaseMenu.Popup.Props) => (
    <BaseMenu.Popup
      {...props}
      className={[
        'min-w-40 p-1',
        'rounded-card bg-surface-card border border-brand-border shadow-popover',
        'text-content-primary',
        'transition-[opacity,scale] duration-150 origin-[var(--transform-origin)]',
        'data-[starting-style]:opacity-0 data-[starting-style]:scale-95',
        'data-[ending-style]:opacity-0 data-[ending-style]:scale-95',
        props.className ?? '',
      ].join(' ')}
    />
  ),

  Item: (props: BaseMenu.Item.Props) => (
    <BaseMenu.Item
      {...props}
      className={[
        'flex cursor-default select-none items-center gap-2 px-3 py-2',
        'rounded-control text-label outline-none',
        // Base UI drives highlight from the keyboard as well as the pointer, so
        // styling :hover alone would leave arrow-key navigation invisible.
        'data-[highlighted]:bg-brand-surface data-[highlighted]:text-brand-on',
        'data-[disabled]:opacity-50 data-[disabled]:pointer-events-none',
        props.className ?? '',
      ].join(' ')}
    />
  ),

  GroupLabel: (props: BaseMenu.GroupLabel.Props) => (
    <BaseMenu.GroupLabel
      {...props}
      className={`px-3 py-1.5 text-caption uppercase text-content-faint ${props.className ?? ''}`}
    />
  ),
  Group: BaseMenu.Group,
};
