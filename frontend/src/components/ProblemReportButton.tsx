import { useTranslation } from 'react-i18next';
import { useMediaQuery, MD_BREAKPOINT } from '../hooks/useMediaQuery';
import { useProblemReport } from '../hooks/useProblemReport';

/**
 * The "Report Problem" affordance, present on every authenticated screen.
 *
 * WHERE IT LIVES CHANGED, and the reason is what it used to cover. Desktop had a
 * tab at the vertical middle of the right edge, and mobile a 48px floating
 * button 80px above the bottom — both fixed over content. The tab sat on the
 * activity panel's border, on the campaign chat's "established so far" column
 * and on the report's cards; the phone button sat on form fields and on the last
 * row of every list, which on a phone is the row you scrolled down to reach. So:
 *
 * - desktop keeps the edge tab, moved to the foot of the edge, where pages end
 *   and dense content rarely is;
 * - mobile gets a row in the navigation drawer (`MobileSidebar`)
 *   instead of a floating button. A phone has no margin for a control to float
 *   in, and the drawer is one tap from every screen — the same reach.
 */
export const ProblemReportIcon = () => (
  <svg className="size-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.8}
      d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.501ZM12 15.75h.007v.008H12v-.008Z"
    />
  </svg>
);

export function ProblemReportButton() {
  const { t } = useTranslation('problemReports');
  const isDesktop = useMediaQuery(MD_BREAKPOINT);
  const { start, capturing, modal } = useProblemReport();

  if (!isDesktop) return null;

  return (
    <>
      <button
        type="button"
        data-screenshot-exclude="true"
        onClick={start}
        disabled={capturing}
        aria-label={t('button.label')}
        title={t('button.label')}
        className={
          'group fixed right-0 bottom-6 z-40 flex max-w-11 items-center gap-2 overflow-hidden rounded-l-card ' +
          'border border-r-0 border-brand-border bg-surface-card py-2.5 pl-2.5 pr-3 text-content-secondary shadow-card ' +
          'transition-[max-width,color,background-color] duration-(--dur-slow) ' +
          'hover:max-w-56 hover:bg-brand-surface hover:text-content-primary focus-visible:max-w-56 disabled:opacity-60'
        }
      >
        <ProblemReportIcon />
        <span className="whitespace-nowrap text-label font-medium opacity-0 transition-opacity duration-(--dur-base) group-hover:opacity-100 group-focus-visible:opacity-100">
          {t('button.label')}
        </span>
      </button>
      {modal}
    </>
  );
}
