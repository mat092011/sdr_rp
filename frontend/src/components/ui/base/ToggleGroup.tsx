import { ToggleGroup as BaseToggleGroup } from '@base-ui/react/toggle-group';
import { Toggle as BaseToggle } from '@base-ui/react/toggle';

/**
 * Skinned Base UI toggle group — the Train ⇄ Agent mode switch in the header
 * (§2.1), and later the difficulty / call-type selectors.
 *
 * Roving tabindex and arrow-key movement come from Base UI; the group is one tab
 * stop, which is what makes it a mode switch rather than N separate buttons.
 */

export function ToggleGroup(props: BaseToggleGroup.Props) {
  return (
    <BaseToggleGroup
      {...props}
      className={[
        'inline-flex items-center gap-1 p-1',
        'rounded-pill bg-surface-input border border-brand-border',
        props.className ?? '',
      ].join(' ')}
    />
  );
}

export function ToggleGroupItem(props: BaseToggle.Props) {
  return (
    <BaseToggle
      {...props}
      className={[
        'flex items-center gap-2 px-3 py-1.5',
        'rounded-pill text-label font-medium select-none',
        'text-content-muted hover:text-content-primary',
        'transition-colors',
        // `data-pressed` is the selected state. Selection has to read without
        // relying on colour alone, hence the surface change as well as the text.
        'data-[pressed]:bg-brand-surface data-[pressed]:text-brand-on',
        'data-[disabled]:opacity-50 data-[disabled]:pointer-events-none',
        props.className ?? '',
      ].join(' ')}
    />
  );
}
