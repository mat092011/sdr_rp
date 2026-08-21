/**
 * Base UI primitives, skinned against the token layer in `src/index.css`.
 *
 * Scope is deliberate: this is the subset the Phase 2 navigation shell consumes.
 * The remaining components in the §4.1 mapping (Tabs, Meter, Combobox, Toast,
 * Progress, Tooltip, Switch, Avatar, the Field/Form family) are added here as
 * their own phase arrives, per the locked adoption rule — a skin with no
 * consumer is a guess about what the consumer will need.
 *
 * `components/ui/Modal.tsx` and `ConfirmDialog.tsx` are the deliberate holdouts:
 * every screen depends on them, so they migrate in Phase 2 with the shell rather
 * than in a separate sweep.
 */
export { Dialog } from './Dialog';
export { AlertDialog } from './AlertDialog';
export { Menu } from './Menu';
export { ToggleGroup, ToggleGroupItem } from './ToggleGroup';
export { Collapsible } from './Collapsible';
export { ScrollArea } from './ScrollArea';
