
export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'quietDanger' | 'toggle' | 'warning' | 'danger' | 'dangerSolid';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

/**
 * The app's one button vocabulary.
 *
 * Before this the primary action existed in three shapes — the brand gradient
 * written inline at thirty call sites, a solid `bg-brand-600` in the admin and
 * profile screens, and the auth screens' own `PrimaryButton` — with four
 * different disabled treatments between them, and destructive actions were as
 * often a brand-blue text link as a red one. A rep moving from Campaigns to Team
 * Admin met a different "do the thing" button on each.
 *
 * - `primary` — the screen's one main action. Wears `--action-gradient`, which is
 *   the brand sweep cut to hold AA under a white label at every point of it; the
 *   logo's `--brand-gradient` does not (4.01:1 where a label sits).
 * - `secondary` — a real alternative beside a primary: hairline border, no fill.
 * - `quiet` — row and toolbar actions that should not compete with content.
 * - `quietDanger` — a row's delete beside other quiet actions: neutral at rest, red only
 *   under the pointer, so a list of rows is not a column of alarms.
 * - `toggle` — a chip that is on or off (a vote, a variant, a filter). It reads its
 *   state from `aria-pressed`, so the look cannot disagree with what is announced.
 *   The selected state used to set brand-600 as the text colour, which is 2.0:1 on
 *   the dark card.
 * - `danger` — a destructive action at rest. Outlined, because a table with a red
 *   fill on every row is a table of alarms.
 * - `dangerSolid` — the confirming click inside a destructive dialog, and nowhere
 *   else.
 *
 * `sm` is 32px tall, which is a pointer size; on a coarse pointer every size
 * grows to the 44px touch floor rather than asking each call site to remember.
 *
 * `buttonClass` is exported for the handful of actions that are navigations and
 * so must be a `<Link>` — the look is shared, the element is not.
 */
const BASE =
  'inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-semibold ' +
  'transition-[background-color,border-color,color,filter,box-shadow,opacity] duration-(--dur-fast) ' +
  'disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 ' +
  'pointer-coarse:min-h-11';

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'text-white [background:var(--action-gradient)] shadow-[0_6px_16px_-8px_rgb(var(--brand-600-rgb)/0.75)] ' +
    'hover:brightness-110 active:brightness-95 disabled:hover:brightness-100 disabled:shadow-none',
  secondary:
    'border border-brand-border bg-transparent text-content-primary hover:border-brand/50 hover:bg-brand-surface',
  quiet: 'bg-transparent text-content-secondary hover:bg-brand-surface hover:text-content-primary',
  quietDanger: 'bg-transparent text-content-secondary hover:bg-danger-surface hover:text-danger-on',
  toggle:
    'border border-brand-border bg-transparent font-medium text-content-secondary hover:bg-brand-surface hover:text-content-primary ' +
    'aria-pressed:border-brand/60 aria-pressed:bg-brand-surface aria-pressed:text-brand-on',
  // `danger`'s shape in the warning tone: an action that is safe to take but is
  // flagging a condition — the tenant whose HD voice engine has fallen back, where
  // the only other symptom is "the old voice, and slow".
  warning: 'border border-warning-border bg-warning-surface text-warning-on hover:brightness-110',
  danger: 'border border-danger-border bg-transparent text-danger-on hover:bg-danger-surface',
  dangerSolid: 'bg-danger-solid text-danger-on-solid hover:brightness-110 active:brightness-95',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-label',
  md: 'h-10 px-4 text-label',
  lg: 'h-11 px-5 text-body',
  // Square, for a control whose label is an icon and an aria-label. Its own size rather than
  // `lg` plus `px-0`: the two paddings are the same utility and CSS order decides which wins, which
  // once left a 4px content box and a send arrow the size of a full stop.
  icon: 'size-10 p-0 text-label [&>svg]:shrink-0',
};

/**
 * `className` is for layout only (`flex-1`, margins, alignment). Anything that restyles the button
 * itself — radius, padding, hover colours — gets an option or a variant here instead: two utilities for
 * the same property both land in the stylesheet, and which one wins is decided by CSS order, not by
 * the order they were written in the class string.
 */
export function buttonClass({
  variant = 'primary',
  size = 'md',
  block = false,
  pill = false,
  className = '',
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  /** Fully rounded, for chips. */
  pill?: boolean;
  className?: string;
} = {}) {
  return [BASE, pill ? 'rounded-pill' : 'rounded-control', VARIANTS[variant], SIZES[size], block ? 'w-full' : '', className]
    .filter(Boolean)
    .join(' ');
}
