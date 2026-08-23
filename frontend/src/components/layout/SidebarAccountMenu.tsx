import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Menu } from '../ui/base';
import { useAuth } from '../../contexts/AuthContext';
import { useTenant } from '../../contexts/TenantContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useLocale } from '../../contexts/LocaleContext';
import { LANGUAGE_LABELS, type SupportedLanguage } from '../../i18n';
import { hasRole, ROLES } from '../../lib/roles';

/**
 * The account row at the foot of the sidebar and the menu it opens
 * (`STITCH_BRIEF.md` C3): Profile, Team Admin, Super Admin, theme, language,
 * sign out.
 *
 * This replaces the header dropdown, and replaces it with real components
 * rather than moving it. The old one hand-rolled its own outside-click
 * listener, and nested `LanguageSwitcher` — which hand-rolls a *second*
 * absolutely-positioned dropdown with a *third* outside-click listener —
 * inside itself. Two of those would now be inside a portalled popup, where an
 * absolute child is positioned against the popup and clipped by it. The
 * language list is a real submenu here for that reason, not for tidiness.
 *
 * Everything is role-gated the same way the sidebar's admin sections were, so
 * moving these two entries into the menu changes where they live, not who
 * sees them.
 */
export function SidebarAccountMenu({ collapsed = false }: { collapsed?: boolean }) {
  const { t } = useTranslation('common');
  const { user, signOut } = useAuth();
  const { role } = useTenant();
  const { theme, toggle } = useTheme();
  const { language, setLanguage, supported } = useLocale();
  const navigate = useNavigate();

  if (!user) return null;

  const displayName = user.name ?? user.email ?? '';
  const initial = displayName.charAt(0).toUpperCase();
  const isDark = theme === 'dark';

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <Menu.Root>
      <Menu.Trigger
        className={[
          'flex w-full items-center gap-2 rounded-control py-2 text-label',
          'text-content-secondary transition-colors hover:bg-brand-surface hover:text-content-primary',
          'data-[popup-open]:bg-brand-surface',
          collapsed ? 'justify-center px-1' : 'px-2',
        ].join(' ')}
        aria-label={t('sidebar.accountMenu')}
      >
        <span
          className="flex size-6 shrink-0 items-center justify-center rounded-pill text-caption font-bold text-white"
          style={{ background: 'var(--brand-gradient)' }}
          aria-hidden="true"
        >
          {initial}
        </span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1 truncate text-left">{displayName}</span>
            <svg className="size-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </>
        )}
      </Menu.Trigger>

      <Menu.Portal>
        {/* Opens upward: the trigger is the last row on the screen. */}
        <Menu.Positioner side="top" align="start" sideOffset={8}>
          <Menu.Popup className="min-w-56">
            <div className="px-3 py-2">
              <p className="text-caption text-content-muted">{t('header.signedInAs')}</p>
              <p className="truncate text-label text-content-primary">{user.email}</p>
            </div>
            <Menu.Separator />

            {/* `render` keeps the anchor but hands routing to react-router — a bare
                `href` would full-page-reload the SPA. `closeOnClick` because Base
                UI defaults link items to *staying* open, which after a navigation
                leaves a menu floating over the screen you just left. */}
            <Menu.LinkItem closeOnClick render={<Link to="/profile" />}>
              {t('header.profile')}
            </Menu.LinkItem>
            {hasRole(role, ROLES.ADMIN) && (
              <Menu.LinkItem closeOnClick render={<Link to="/admin" />}>
                {t('sidebar.teamAdmin')}
              </Menu.LinkItem>
            )}
            {hasRole(role, ROLES.SUPERADMIN) && (
              <Menu.LinkItem closeOnClick render={<Link to="/superadmin" />}>
                {t('sidebar.superAdmin')}
              </Menu.LinkItem>
            )}

            <Menu.Separator />

            {/* `closeOnClick={false}` so flipping the theme shows its result
                instead of dismissing the menu that reports it. */}
            <Menu.Item closeOnClick={false} onClick={toggle}>
              <svg className="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {isDark ? (
                  <>
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                  </>
                ) : (
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                )}
              </svg>
              {isDark ? t('theme.light') : t('theme.dark')}
            </Menu.Item>

            <Menu.SubmenuRoot>
              <Menu.SubmenuTrigger>
                <span className="flex-1">{t('header.languageLabel')}</span>
                <span className="text-content-muted">{LANGUAGE_LABELS[language]}</span>
              </Menu.SubmenuTrigger>
              <Menu.Portal>
                <Menu.Positioner alignOffset={-4} sideOffset={4}>
                  <Menu.Popup>
                    <Menu.RadioGroup
                      value={language}
                      onValueChange={(next) => setLanguage(next as SupportedLanguage)}
                    >
                      {supported.map((lang) => (
                        <Menu.RadioItem key={lang} value={lang}>
                          {/* The indicator only renders when checked, so the slot
                              is reserved here — otherwise the four labels shift
                              sideways as the selection moves between them. */}
                          <span className="flex size-3.5 shrink-0 items-center">
                            <Menu.RadioItemIndicator />
                          </span>
                          <span>{LANGUAGE_LABELS[lang]}</span>
                        </Menu.RadioItem>
                      ))}
                    </Menu.RadioGroup>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.SubmenuRoot>

            <Menu.Separator />

            <Menu.Item onClick={handleSignOut} className="text-danger-on">
              {t('header.signOut')}
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
