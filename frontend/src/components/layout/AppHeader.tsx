import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useTenant } from '../../contexts/TenantContext';
import { useSidebar } from '../../contexts/SidebarContext';
import { DEMO_BANNER_HEIGHT } from '../DemoBanner';
import { AssistantLauncher } from '../../features/assistant/AssistantLauncher';
import { ModeToggle } from './ModeToggle';
import { LogoMark } from './logo';

export { APP_HEADER_HEIGHT } from './chrome';
import { APP_HEADER_HEIGHT } from './chrome';

/**
 * The signed-in app header (`STITCH_BRIEF.md` §2): wordmark left, mode toggle
 * centre, voice assistant right. No account dropdown — the account row moved to
 * the foot of the sidebar (§2.2), which is also where theme and language now
 * live.
 *
 * The wordmark goes to the **dashboard**, not to the landing page. The dashboard
 * is the mode-neutral home and the logo is how you reach it; that is the whole
 * reason it has no sidebar row of its own.
 *
 * A three-column grid rather than `justify-between`, so the toggle is centred
 * against the *viewport* instead of against whatever the two sides happen to
 * weigh — the left side gains and loses a hamburger across the breakpoint, and
 * with `space-between` the toggle would visibly shift when it did.
 */
export function AppHeader() {
  const { t } = useTranslation('common');
  const { user } = useAuth();
  const { isDemo } = useTenant();
  const { mobileOpen, toggleMobile } = useSidebar();

  return (
    <header
      className="app-header fixed inset-x-0 z-[100] grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-brand-border bg-surface-page/92 px-[clamp(0.75rem,4vw,2rem)] backdrop-blur-[18px]"
      style={{ top: isDemo ? DEMO_BANNER_HEIGHT : 0, height: APP_HEADER_HEIGHT }}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {user && (
          <button
            onClick={toggleMobile}
            aria-label={mobileOpen ? t('header.closeMenu') : t('header.openMenu')}
            aria-expanded={mobileOpen}
            className="flex size-10 shrink-0 items-center justify-center rounded-control border border-brand-border text-content-secondary transition-colors hover:bg-brand-surface md:hidden"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {mobileOpen ? (
                <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>
              ) : (
                <><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></>
              )}
            </svg>
          </button>
        )}

        <Link to="/dashboard" className="flex min-w-0 items-center gap-2.5 no-underline" aria-label={t('header.navDashboard')}>
          {/* Solid brand-600, the same tile the marketing header and footer wear.
              The logo is one mark across the product; it was the gradient here and
              on the auth screens only, so signing in changed the logo. */}
          <span className="flex size-[34px] shrink-0 items-center justify-center rounded-control bg-brand-600">
            <LogoMark />
          </span>
          {/* Below sm the toggle needs the room more than the wordmark does. */}
          <span className="hidden truncate font-display text-[1rem] font-bold tracking-[0.01em] text-content-primary sm:inline">
            neurobound
          </span>
        </Link>
      </div>

      <div className="justify-self-center">{user && <ModeToggle />}</div>

      <div className="flex items-center justify-end gap-3">{user && <AssistantLauncher />}</div>
    </header>
  );
}
