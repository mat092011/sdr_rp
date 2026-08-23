/**
 * Base UI primitives, skinned against the token layer in `src/index.css`.
 *
 * Scope is deliberate: this is the subset the Phase 2 navigation shell consumes.
 * The remaining components in the §4.1 mapping (Meter, Combobox, Toast, Progress,
 * Switch, Avatar, the Field/Form family) are added here as
 * their own phase arrives, per the locked adoption rule — a skin with no
 * consumer is a guess about what the consumer will need.
 *
 * `Drawer` joins them in Phase 2 and is *not* in the §4.1 mapping: that table
 * predates the component, and left the mobile sidebar with nowhere to go.
 *
 * `Tooltip` joins them in Phase 3, for the activity calendar's per-day breakdown,
 * `RadioGroup` in Phase 4 for the call-setup pickers, `Tabs` in Phase 5 for the
 * campaign list, and `Field`/`Form` in Phase 6 — auth is the first phase whose
 * screens are entirely forms, which is what that row of the mapping was waiting for.
 *
 * `components/ui/Modal.tsx` and `ConfirmDialog.tsx` keep their own prop APIs but
 * are built on `Dialog` and `AlertDialog` from here as of Phase 2, so every
 * screen picked up the focus trap without being rewritten.
 */
export { Dialog } from './Dialog';
export { AlertDialog } from './AlertDialog';
export { Menu } from './Menu';
export { ToggleGroup, ToggleGroupItem } from './ToggleGroup';
export { Collapsible } from './Collapsible';
export { ScrollArea } from './ScrollArea';
export { Drawer } from './Drawer';
export { Tooltip, TooltipProvider } from './Tooltip';
export { RadioGroup } from './RadioGroup';
export { Tabs } from './Tabs';
export { Field } from './Field';
export { Form } from './Form';
