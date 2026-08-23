import { Menu as BaseMenu } from '@base-ui/react/menu';

/**
 * Skinned Base UI menu — the account menu at the foot of the sidebar (§2.3),
 * replacing today's header dropdown in Phase 2.
 *
 * The `Positioner` is the part the current hand-rolled dropdown has no answer
 * for: it flips and shifts against the viewport, so a menu opened near the
 * bottom of the screen stays on screen instead of being clipped. The account
 * row sits at the very bottom of the sidebar, so this menu opens upward and
 * would be clipped by anything less.
 *
 * `LinkItem` renders a real anchor, so Profile and the two admin screens keep
 * middle-click and "open in new tab"; an `Item` with an `onClick` would quietly
 * take both away.
 */

/**
 * Shared by every row shape in the popup — plain items, links, submenu triggers
 * and radio items — so they stay one visual row type.
 *
 * `data-highlighted` rather than `:hover`: Base UI drives the highlight from the
 * keyboard as well as the pointer, and styling hover alone would leave arrow-key
 * navigation invisible.
 */
const ITEM_CLASS = [
  'flex cursor-default select-none items-center gap-2 px-3 py-2',
  'rounded-control text-label no-underline outline-none',
  'data-[highlighted]:bg-brand-surface data-[highlighted]:text-brand-on',
  'data-[disabled]:opacity-50 data-[disabled]:pointer-events-none',
].join(' ');

export const Menu = {
  Root: BaseMenu.Root,
  Trigger: BaseMenu.Trigger,
  Portal: BaseMenu.Portal,
  Group: BaseMenu.Group,
  SubmenuRoot: BaseMenu.SubmenuRoot,
  RadioGroup: BaseMenu.RadioGroup,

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
    <BaseMenu.Item {...props} className={[ITEM_CLASS, props.className ?? ''].join(' ')} />
  ),

  /** Same skin as `Item`, but a real `<a>`. */
  LinkItem: (props: BaseMenu.LinkItem.Props) => (
    <BaseMenu.LinkItem {...props} className={[ITEM_CLASS, props.className ?? ''].join(' ')} />
  ),

  SubmenuTrigger: (props: BaseMenu.SubmenuTrigger.Props) => (
    <BaseMenu.SubmenuTrigger
      {...props}
      className={[ITEM_CLASS, 'data-[popup-open]:bg-brand-surface', props.className ?? ''].join(' ')}
    />
  ),

  RadioItem: (props: BaseMenu.RadioItem.Props) => (
    <BaseMenu.RadioItem {...props} className={[ITEM_CLASS, props.className ?? ''].join(' ')} />
  ),

  /** The checkmark. Renders nothing unless its item is the selected one. */
  RadioItemIndicator: (props: BaseMenu.RadioItemIndicator.Props) => (
    <BaseMenu.RadioItemIndicator {...props} className={`flex size-3.5 ${props.className ?? ''}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
      </svg>
    </BaseMenu.RadioItemIndicator>
  ),

  GroupLabel: (props: BaseMenu.GroupLabel.Props) => (
    // `text-content-faint` is the input-placeholder colour and measures ~2.5:1
    // in both themes; the Phase 1 audit caught it on the workbench and left the
    // app-wide half to each surface's own phase. This is that surface.
    <BaseMenu.GroupLabel
      {...props}
      className={`px-3 py-1.5 text-caption uppercase text-content-muted ${props.className ?? ''}`}
    />
  ),

  Separator: (props: BaseMenu.Separator.Props) => (
    <BaseMenu.Separator {...props} className={`my-1 h-px bg-brand-border ${props.className ?? ''}`} />
  ),
};
