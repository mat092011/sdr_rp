import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useLocale } from '../../contexts/LocaleContext';
import { localePath } from '../../i18n/routing';
import { useTenant } from '../../contexts/TenantContext';
import { LanguageSwitcher } from '../LanguageSwitcher';
import { ThemeToggle } from '../ThemeToggle';
import { DEMO_BANNER_HEIGHT } from '../DemoBanner';
import { dropdownItemStyle } from '../../lib/styles';
import { AssistantLauncher } from '../../features/assistant/AssistantLauncher';
import { LogoMark } from './logo';

/**
 * The public marketing header: wordmark, section links, language, and either a
 * "get started" button or the signed-in account dropdown.
 *
 * Split out of `AppHeader` in Phase 2, unchanged. The app now has its own header
 * with a mode toggle and no account dropdown, and one component serving both
 * audiences is the exact shape that let the marketing nav leak onto
 * `/primitives`. The marketing pages are redesigned on their own track, so this
 * is a move and not a rewrite.
 *
 * It keeps the account dropdown because these pages have no sidebar to hold the
 * account row — a signed-in visitor reading `/pricing` still needs a way out.
 */
export function MarketingHeader() {
  const { t } = useTranslation('common');
  const { user, signOut } = useAuth();
  const { language } = useLocale();
  const { isDemo } = useTenant();
  const navigate = useNavigate();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [publicMenuOpen, setPublicMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const isAuthenticated = !!user;
  const showPublicMenu = !isAuthenticated;

  // Public links stay inside the visitor's locale so a crawler on /de/pricing keeps
  // following German URLs instead of leaking back into the English tree.
  const navLinks = [
    { label: t('header.navPlatform'), href: localePath(language, '/platform') },
    { label: t('header.navPricing'), href: localePath(language, '/pricing') },
    { label: t('header.navContact'), href: localePath(language, '/contact') },
  ];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  // Close the public mobile menu whenever the route changes.
  useEffect(() => { setPublicMenuOpen(false); }, [location.pathname]);

  // While the public mobile menu is open: lock body scroll + close on Escape.
  useEffect(() => {
    if (!publicMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPublicMenuOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [publicMenuOpen]);

  const handleSignOut = async () => {
    setDropdownOpen(false);
    await signOut();
    navigate('/');
  };

  const displayName = user?.name ?? user?.email ?? '';

  return (
    <>
    <nav
      style={{
        position: 'fixed',
        top: isDemo ? DEMO_BANNER_HEIGHT : 0,
        left: 0,
        right: 0,
        zIndex: 100,
        paddingLeft: 'clamp(0.75rem, 4vw, 2rem)',
        paddingRight: 'clamp(0.75rem, 4vw, 2rem)',
        height: 64,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        background: scrolled ? 'rgb(var(--surface-page) / 0.92)' : 'transparent',
        backdropFilter: scrolled ? 'blur(18px)' : 'none',
        borderBottom: scrolled ? '1px solid rgb(var(--brand-rgb) / 0.12)' : '1px solid transparent',
        transition: 'background var(--dur-slow) ease, backdrop-filter var(--dur-slow) ease, border-color var(--dur-slow) ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        <Link
          to={isAuthenticated ? '/landing' : localePath(language, '/')}
          style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, textDecoration: 'none' }}
        >
          <div style={{
            width: 34, height: 34, borderRadius: 10,
            background: 'var(--brand-gradient)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 0 16px rgb(var(--brand-600-rgb) / 0.5)',
            flexShrink: 0,
          }}>
            <LogoMark />
          </div>
          <span style={{
            fontFamily: 'Outfit, sans-serif',
            fontWeight: 700, fontSize: '1rem',
            color: 'rgb(var(--text-primary))', letterSpacing: '0.01em',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>
            neurobound
          </span>
        </Link>
      </div>

      {/* Right side */}
      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', minWidth: 0 }}>
        {/* Platform / Pricing links — hidden below sm */}
        {navLinks.map(({ label, href }) => {
          const active = location.pathname === href;
          return (
            <Link
              key={href}
              to={href}
              className="hidden sm:inline"
              style={{
                fontFamily: 'Outfit, sans-serif', fontSize: '0.875rem',
                color: active ? 'rgb(var(--text-primary))' : 'rgb(var(--text-muted))',
                textDecoration: 'none', transition: 'color var(--dur-base)', cursor: 'pointer',
                borderBottom: active ? '1px solid rgb(var(--brand-rgb) / 0.5)' : '1px solid transparent',
                paddingBottom: 2,
              }}
              onMouseEnter={e => (e.currentTarget.style.color = 'rgb(var(--text-primary))')}
              onMouseLeave={e => (e.currentTarget.style.color = active ? 'rgb(var(--text-primary))' : 'rgb(var(--text-muted))')}
            >
              {label}
            </Link>
          );
        })}

        {isAuthenticated && (
          <button
            onClick={() => navigate('/dashboard')}
            style={{
              fontFamily: 'Outfit, sans-serif', fontWeight: 500, fontSize: '0.875rem',
              padding: '0.5rem 1rem', borderRadius: 10,
              background: 'rgb(var(--brand-rgb) / 0.12)',
              color: 'rgb(var(--text-muted))', border: '1px solid rgb(var(--brand-rgb) / 0.25)', cursor: 'pointer',
              transition: 'all var(--dur-base) ease', whiteSpace: 'nowrap',
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgb(var(--brand-rgb) / 0.22)'; (e.currentTarget as HTMLElement).style.color = 'rgb(var(--text-primary))'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'rgb(var(--brand-rgb) / 0.12)'; (e.currentTarget as HTMLElement).style.color = 'rgb(var(--text-muted))'; }}
          >
            {t('header.navDashboard')}
          </button>
        )}

        {/* Theme toggle — always visible */}
        <ThemeToggle />
        {isAuthenticated && <AssistantLauncher />}

        {/* Language switcher — unauthenticated users; hidden on mobile public (lives in menu) */}
        {!isAuthenticated && (
          <span className={showPublicMenu ? 'hidden sm:inline-flex' : 'inline-flex'} style={{ alignItems: 'center' }}>
            <LanguageSwitcher label={t('header.languageLabel')} />
          </span>
        )}

        {isAuthenticated ? (
          <div ref={dropdownRef} style={{ position: 'relative' }}>
            <button
              onClick={() => setDropdownOpen(o => !o)}
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                fontFamily: 'Outfit, sans-serif', fontWeight: 500, fontSize: '0.875rem',
                padding: '0.4rem 0.6rem', borderRadius: 10,
                background: dropdownOpen ? 'rgb(var(--brand-rgb) / 0.18)' : 'rgb(var(--text-primary) / 0.06)',
                color: 'rgb(var(--text-primary))', border: '1px solid rgb(var(--brand-rgb) / 0.2)', cursor: 'pointer',
                transition: 'all var(--dur-base) ease',
              }}
              onMouseEnter={e => { if (!dropdownOpen) (e.currentTarget as HTMLElement).style.background = 'rgb(var(--brand-rgb) / 0.12)'; }}
              onMouseLeave={e => { if (!dropdownOpen) (e.currentTarget as HTMLElement).style.background = 'rgb(var(--text-primary) / 0.06)'; }}
            >
              <div style={{
                width: 22, height: 22, borderRadius: '50%',
                background: 'var(--brand-gradient)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '0.65rem', fontWeight: 700, color: 'white', flexShrink: 0,
              }}>
                {displayName.charAt(0).toUpperCase()}
              </div>
              <span
                className="hidden sm:inline"
                style={{
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  maxWidth: 140,
                }}
              >
                {displayName}
              </span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                style={{ flexShrink: 0, transform: dropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform var(--dur-base)' }}>
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            {dropdownOpen && (
              <div style={{
                position: 'absolute', top: 'calc(100% + 8px)', right: 0,
                minWidth: 200, maxWidth: 'calc(100vw - 1.5rem)', borderRadius: 12,
                background: 'rgb(var(--surface-card))',
                border: '1px solid rgb(var(--brand-rgb) / 0.18)',
                boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
              }}>
                <div style={{ padding: '0.6rem 1rem', borderBottom: '1px solid rgb(var(--brand-rgb) / 0.1)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'rgb(var(--text-muted))', fontFamily: 'Outfit, sans-serif' }}>{t('header.signedInAs')}</div>
                  <div style={{
                    fontSize: '0.8rem', color: 'rgb(var(--text-secondary))', fontFamily: 'Outfit, sans-serif',
                    fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>
                    {user?.email}
                  </div>
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.55rem 1rem',
                    borderBottom: '1px solid rgb(var(--brand-rgb) / 0.08)',
                  }}
                >
                  <span style={{ fontSize: '0.8rem', color: 'rgb(var(--text-muted))', fontFamily: 'Outfit, sans-serif' }}>
                    {t('header.languageLabel')}
                  </span>
                  <LanguageSwitcher variant="inline" label={t('header.languageLabel')} />
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.55rem 1rem',
                    borderBottom: '1px solid rgb(var(--brand-rgb) / 0.08)',
                  }}
                >
                  <span style={{ fontSize: '0.8rem', color: 'rgb(var(--text-muted))', fontFamily: 'Outfit, sans-serif' }}>
                    {t('header.themeLabel')}
                  </span>
                  <ThemeToggle />
                </div>
                <button
                  onClick={() => { setDropdownOpen(false); navigate('/profile'); }}
                  style={dropdownItemStyle}
                  onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'rgb(var(--brand-rgb) / 0.1)'}
                  onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}
                >
                  {t('header.profile')}
                </button>
                <button
                  onClick={handleSignOut}
                  style={{ ...dropdownItemStyle, color: 'rgb(var(--bad-text))' }}
                  onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'rgb(var(--bad-rgb) / 0.08)'}
                  onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}
                >
                  {t('header.signOut')}
                </button>
              </div>
            )}
          </div>
        ) : (
          <button
            onClick={() => navigate('/login')}
            className={showPublicMenu ? 'hidden sm:inline-flex' : undefined}
            style={{
              fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '0.875rem',
              padding: '0.5rem 1rem', borderRadius: 10,
              background: 'var(--brand-gradient)',
              color: 'white', border: 'none', cursor: 'pointer',
              boxShadow: '0 0 20px rgb(var(--brand-600-rgb) / 0.35)', transition: 'all var(--dur-base) ease',
              whiteSpace: 'nowrap',
            }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgb(var(--brand-600-rgb) / 0.6)';
              (e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)';
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLElement).style.boxShadow = '0 0 20px rgb(var(--brand-600-rgb) / 0.35)';
              (e.currentTarget as HTMLElement).style.transform = 'none';
            }}
          >
            {t('actions.getStarted')}
          </button>
        )}

        {/* Hamburger — unauthenticated, mobile only */}
        {showPublicMenu && (
          <button
            onClick={() => setPublicMenuOpen(o => !o)}
            aria-label={publicMenuOpen ? t('header.closeMenu') : t('header.openMenu')}
            aria-expanded={publicMenuOpen}
            className="sm:hidden flex items-center justify-center rounded-lg shrink-0"
            style={{
              width: 40, height: 40,
              background: publicMenuOpen ? 'rgb(var(--brand-rgb) / 0.18)' : 'rgb(var(--text-primary) / 0.04)',
              border: '1px solid rgb(var(--brand-rgb) / 0.18)',
              color: 'rgb(var(--text-primary))', cursor: 'pointer',
              transition: 'background var(--dur-fast)',
            }}
          >
            {publicMenuOpen ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            )}
          </button>
        )}
      </div>
    </nav>

      {/* Public mobile menu overlay — sibling of <nav> so its position:fixed
          resolves against the viewport (nav's backdrop-filter would otherwise
          make nav the containing block and collapse the overlay). */}
      {showPublicMenu && publicMenuOpen && (
        <div
          className="sm:hidden"
          role="dialog"
          aria-modal="true"
          onClick={() => setPublicMenuOpen(false)}
          style={{
            position: 'fixed',
            top: (isDemo ? DEMO_BANNER_HEIGHT : 0) + 64,
            left: 0, right: 0, bottom: 0,
            zIndex: 99,
            background: 'rgb(var(--surface-page))',
            display: 'flex', flexDirection: 'column',
            padding: '1.5rem',
            gap: '0.5rem',
            animation: 'fadeIn var(--dur-base) ease both',
          }}
        >
          <div onClick={e => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            {navLinks.map(({ label, href }) => {
              const active = location.pathname === href;
              return (
                <Link
                  key={href}
                  to={href}
                  onClick={() => setPublicMenuOpen(false)}
                  style={{
                    textAlign: 'left',
                    fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1.5rem',
                    color: active ? 'rgb(var(--text-primary))' : 'rgb(var(--text-muted))',
                    textDecoration: 'none',
                    padding: '0.85rem 0.25rem',
                    borderBottom: '1px solid rgb(var(--brand-rgb) / 0.08)',
                  }}
                >
                  {label}
                </Link>
              );
            })}

            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '1.1rem 0.25rem',
              borderBottom: '1px solid rgb(var(--brand-rgb) / 0.08)',
            }}>
              <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.95rem', color: 'rgb(var(--text-muted))' }}>
                {t('header.languageLabel')}
              </span>
              <LanguageSwitcher label={t('header.languageLabel')} />
            </div>

            <button
              onClick={() => { setPublicMenuOpen(false); navigate('/login'); }}
              style={{
                marginTop: '1.25rem', width: '100%', padding: '1rem',
                fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1.05rem',
                borderRadius: 12, border: 'none', cursor: 'pointer', color: '#fff',
                background: 'var(--brand-gradient)',
                boxShadow: '0 0 40px rgb(var(--brand-600-rgb) / 0.4)',
              }}
            >
              {t('actions.getStarted')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
