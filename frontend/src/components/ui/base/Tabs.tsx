import { Tabs as BaseTabs } from '@base-ui/react/tabs';

/**
 * Skinned Base UI tabs — the campaign list's Active / History switch (§4.1, A5).
 *
 * The pair of buttons it replaces looked like tabs and behaved like nothing: no `role="tablist"`,
 * no arrow keys, no `aria-selected`, and the panel below was not associated with either of them. A
 * screen reader reached two unlabelled buttons and then, separately, a list.
 *
 * `Indicator` rides the active tab through Base UI's `--active-tab-*` custom properties, so the
 * underline is one element that moves rather than a border toggled on and off per tab — which is
 * what makes the movement possible at all.
 */

export const Tabs = {
  Root: (props: BaseTabs.Root.Props) => <BaseTabs.Root {...props} />,

  List: (props: BaseTabs.List.Props) => (
    <BaseTabs.List
      {...props}
      className={[
        'relative flex items-center gap-1 border-b border-brand-border',
        props.className ?? '',
      ].join(' ')}
    />
  ),

  Tab: (props: BaseTabs.Tab.Props) => (
    <BaseTabs.Tab
      {...props}
      className={[
        'relative px-3 py-2 text-label font-medium',
        'text-content-muted transition-colors hover:text-content-primary',
        'data-[selected]:text-content-primary',
        props.className ?? '',
      ].join(' ')}
    />
  ),

  Indicator: (props: BaseTabs.Indicator.Props) => (
    <BaseTabs.Indicator
      {...props}
      className={[
        'absolute bottom-0 left-0 z-10 h-0.5 bg-brand',
        'w-[var(--active-tab-width)] translate-x-[var(--active-tab-left)]',
        'transition-[translate,width] duration-200 ease-out',
        props.className ?? '',
      ].join(' ')}
    />
  ),

  Panel: (props: BaseTabs.Panel.Props) => (
    <BaseTabs.Panel {...props} className={`outline-none ${props.className ?? ''}`} />
  ),
};
