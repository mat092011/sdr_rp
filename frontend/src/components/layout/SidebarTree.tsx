import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Collapsible } from '../ui/base';
import { useMode } from '../../contexts/ModeContext';
import { useSidebarRecents, type RecentFeature } from './useSidebarRecents';
import { TREE } from './tree';

const rowLabelClass = ({ isActive }: { isActive: boolean }) =>
  [
    'flex min-w-0 flex-1 items-center gap-2.5 rounded-control px-2 py-2 text-label font-medium transition-colors',
    isActive
      ? 'bg-brand-surface text-brand-on'
      : 'text-content-secondary hover:bg-brand-surface hover:text-content-primary',
  ].join(' ');

function RecentList({
  feature,
  expanded,
  onNavigate,
}: {
  feature: RecentFeature;
  expanded: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation('common');
  const { items, isLoading, isError } = useSidebarRecents(feature, expanded);

  const message = isLoading
    ? t('sidebar.loading')
    : isError
      ? t('sidebar.loadFailed')
      : items.length === 0
        ? t('sidebar.noRecent')
        : null;

  return (
    // The indent rule from the reference: one border carrying the whole group,
    // so the nesting reads without indenting each row separately. `pl-3` rather
    // than `pl-2` because 8px is the floor `cramped-padding` accepts, not a
    // comfortable inset — a nested list hard against its own rule reads as a
    // rendering slip.
    <ul className="ml-4 border-l border-brand-border pl-3">
      {message && <li className="px-2 py-1.5 text-caption text-content-muted">{message}</li>}
      {items.map((item) => (
        <li key={item.id}>
          <NavLink
            to={item.to}
            onClick={onNavigate}
            className="flex items-center gap-2 rounded-control px-2 py-1.5 text-caption text-content-muted transition-colors hover:bg-brand-surface hover:text-content-primary"
          >
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            {item.badge && <span className="shrink-0 text-content-secondary">{item.badge}</span>}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

/**
 * The mode-driven sidebar tree (§2.3), shared by the desktop panel and the
 * mobile drawer.
 *
 * Each expandable row carries **three separate hit targets**, which is the
 * spec's own rule and not an embellishment: the label navigates to the feature,
 * the trailing ↗ opens its full list, and the chevron discloses the recent
 * items. They are siblings in a flex row rather than nested, because a link
 * inside a button is invalid markup and would break exactly the keyboard
 * behaviour Base UI is here to supply.
 */
export function SidebarTree({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation('common');
  const { mode } = useMode();
  const [open, setOpen] = useState<Record<string, boolean>>({});

  return (
    <nav className="flex flex-col gap-0.5" aria-label={t('sidebar.navLabel')}>
      {TREE[mode].map((row) => {
        const label = (
          <NavLink to={row.to} end={row.exact} onClick={onNavigate} className={rowLabelClass}>
            {row.icon}
            <span className="min-w-0 flex-1 truncate">{t(`sidebar.${row.label}`)}</span>
          </NavLink>
        );

        if (!row.feature) {
          return <div key={row.key} className="flex items-center">{label}</div>;
        }

        const isOpen = open[row.key] ?? false;

        return (
          <Collapsible.Root
            key={row.key}
            open={isOpen}
            onOpenChange={(next) => setOpen((prev) => ({ ...prev, [row.key]: next }))}
          >
            <div className="flex items-center gap-0.5">
              {label}
              {row.viewAllTo && (
                <Link
                  to={row.viewAllTo}
                  onClick={onNavigate}
                  aria-label={t('sidebar.viewAll', { feature: t(`sidebar.${row.label}`) })}
                  className="flex size-7 shrink-0 items-center justify-center rounded-control text-content-muted transition-colors hover:bg-brand-surface hover:text-content-primary"
                >
                  <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 17L17 7m0 0H9m8 0v8" />
                  </svg>
                </Link>
              )}
              <Collapsible.TriggerBare
                aria-label={t(isOpen ? 'sidebar.collapseRow' : 'sidebar.expandRow', {
                  feature: t(`sidebar.${row.label}`),
                })}
                className="flex size-7 shrink-0 items-center justify-center hover:bg-brand-surface"
              >
                <svg
                  className={`size-3.5 transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Collapsible.TriggerBare>
            </div>

            <Collapsible.Panel>
              <RecentList feature={row.feature} expanded={isOpen} onNavigate={onNavigate} />
            </Collapsible.Panel>
          </Collapsible.Root>
        );
      })}
    </nav>
  );
}
