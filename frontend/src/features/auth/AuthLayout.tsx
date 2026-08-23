import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LogoMark } from '../../components/layout/logo';
import { ThemeToggle } from '../../components/ThemeToggle';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';

/**
 * The frame all three auth screens share (`STITCH_BRIEF.md` X1–X3, each of which says "same frame
 * as login" — so there is one).
 *
 * They did not share one before, and the drift was visible from the front door. `/login` was
 * token-backed and themed; `/reset-password` and `/accept-invite` were hard-coded light —
 * `bg-gray-50`, `bg-white`, `text-gray-900` — so a user on the dark theme who clicked the link in
 * their own invite email got a white page. Neither of those two had a theme toggle at all, and all
 * three drew a *different logo* from the one the app uses: a lightning bolt that appears nowhere
 * else in the product.
 *
 * A plain page with a single centred column, deliberately: this is a threshold, not a destination,
 * and the only decision on it is the one in the card.
 */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  /**
   * The one line of positioning (X1). Kept to one line — it is not a value proposition.
   *
   * Optional because a confirmation state does not have one: once the heading says "Check your
   * inbox", the line under it that said "we will email you a link" is describing a form that is
   * no longer on the screen.
   */
  subtitle?: string;
  children: ReactNode;
  /** Below the card: the support address, or whatever the screen offers as a way out. */
  footer?: ReactNode;
}) {
  const { t } = useTranslation('auth');

  return (
    <div className="relative flex min-h-screen flex-col justify-center bg-surface-page px-4 py-16">
      <div className="absolute inset-x-4 top-4 z-10 flex items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-label font-medium text-content-muted no-underline transition-colors hover:text-content-primary"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          {t('layout.back')}
        </Link>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LanguageSwitcher />
        </div>
      </div>

      <div className="mx-auto w-full max-w-[26rem]">
        <Link to="/" className="mb-7 flex items-center justify-center gap-2.5 no-underline">
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-control"
            style={{ background: 'var(--brand-gradient)' }}
          >
            <LogoMark size={20} />
          </span>
          <span className="font-display text-[1.15rem] font-bold tracking-[0.01em] text-content-primary">
            neurobound
          </span>
        </Link>

        <div className="rounded-panel border border-brand-border bg-surface-card/60 px-7 py-8 backdrop-blur-card">
          <h1 className="text-heading font-semibold text-content-primary">{title}</h1>
          <p className={subtitle ? 'mt-1 mb-6 text-label text-content-muted' : 'mb-6'}>{subtitle}</p>
          {children}
        </div>

        {footer && <div className="mt-5 text-center text-caption text-content-muted">{footer}</div>}
      </div>
    </div>
  );
}

/**
 * The "check your inbox" / "you're all set" panel, shared by all three screens because all three
 * end in one and they should not be three different shapes.
 *
 * **The outcome goes in the layout's heading, not in here.** The first build put it in both, and
 * the result was a card headed "Set a new password — choose a strong password for your account"
 * with "Password changed" inside it: the h1 and its subtitle were still describing the form that
 * had just been replaced. A confirmation is a state of the screen, so it renames the screen.
 *
 * The tick is `aria-hidden` and carries no meaning of its own — a green circle is not a status for
 * anyone using a screen reader. `role="status"` is what makes this announced at all when it
 * replaces a form in place.
 */
export function AuthConfirmation({ children, action }: { children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="py-2 text-center" role="status">
      <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-pill border border-success-border bg-success-surface">
        <svg className="size-5 text-success-on" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      </div>
      {children && <div className="text-label text-content-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
