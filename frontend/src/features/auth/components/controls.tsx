import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/**
 * The two buttons and the one banner every auth screen needs.
 *
 * Small enough to look like over-factoring, and it is not: before this the same primary button was
 * written out five times across three files, with three different disabled treatments, and the
 * error banner was written four times — twice as `bg-red-900/20 text-red-400`, which is a baked
 * dark-mode value that stayed dark on the light theme, and twice as `bg-red-50 text-red-700`,
 * which is a baked light-mode value that stayed light on the dark one. The same product, the same
 * flow, two opposite bugs.
 *
 * Both actions are solid `brand-600`, the same fill the marketing CTA wears. They were
 * `--brand-gradient` — the *logo* sweep, which `buttonClass.ts` documents as 4.01:1 under a white
 * label, below AA — so the one button on the front door was both off-palette and unreadable at its
 * cyan end. Solid brand-600 measures 8.03:1.
 */

export function PrimaryButton({
  children,
  disabled,
  type = 'submit',
  onClick,
}: {
  children: ReactNode;
  disabled?: boolean;
  type?: 'submit' | 'button';
  onClick?: () => void;
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className="w-full rounded-control py-2.5 text-label font-semibold bg-brand-600 text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  disabled,
  type = 'button',
  onClick,
}: {
  children: ReactNode;
  disabled?: boolean;
  type?: 'submit' | 'button';
  onClick?: () => void;
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className="w-full rounded-control border border-brand-border py-2.5 text-label font-medium text-content-secondary transition-colors hover:bg-brand-surface hover:text-content-primary disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </button>
  );
}

/**
 * A failure that belongs to the whole attempt rather than to one field — a rejected credential, a
 * dead invite link, a network error. Field-level problems go to `Field.Error`, which is attached
 * to the input it describes; this is for the ones with no input to attach to.
 *
 * `role="alert"` because it appears in response to an action the user just took, and appearing
 * silently is how a failed sign-in reads as a button that did nothing.
 */
export function AuthError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="rounded-card border border-danger-border bg-danger-surface px-3.5 py-2.5 text-label text-danger-on"
    >
      {message}
    </div>
  );
}

/**
 * The primary action when it is a navigation rather than a submit — "go and sign in" at the end of
 * a reset. A `<Link>` so it stays inside the SPA; a button element here would either reload the
 * app or need an onClick that reimplements routing.
 */
export function PrimaryLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="block w-full rounded-control py-2.5 text-center text-label font-semibold bg-brand-600 text-white no-underline transition-opacity hover:opacity-90"
    >
      {children}
    </Link>
  );
}
