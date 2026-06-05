import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMediaQuery, MD_BREAKPOINT } from '../hooks/useMediaQuery';

const ProblemReportModal = lazy(() =>
  import('./ProblemReportModal').then((m) => ({ default: m.ProblemReportModal })),
);

/**
 * Fixed "Report Problem" affordance, present on every authenticated screen.
 * Desktop: a tab pinned to the right edge that slides out on hover to reveal
 * the label. Mobile: a compact circular FAB at the bottom-right.
 *
 * On click it silently rasterises the current DOM (lazy-loaded so the screenshot
 * library never touches the initial bundle) and opens the report modal. The
 * blob is held in memory only — Cancel discards it, Send uploads it.
 */
export function ProblemReportButton() {
  const { t } = useTranslation('problemReports');
  const isDesktop = useMediaQuery(MD_BREAKPOINT);
  const [modalOpen, setModalOpen] = useState(false);
  const [screenshot, setScreenshot] = useState<Blob | null>(null);
  const [capturing, setCapturing] = useState(false);

  async function handleClick() {
    if (capturing || modalOpen) return;
    setCapturing(true);
    let blob: Blob | null = null;
    try {
      const { domToBlob } = await import('modern-screenshot');
      blob = await domToBlob(document.body, {
        quality: 0.8,
        type: 'image/jpeg',
        // Exclude the button itself + the modal from the capture.
        filter: (node) =>
          !(node instanceof HTMLElement && node.dataset.screenshotExclude === 'true'),
      });
    } catch {
      blob = null; // capture failed — still let the user file a report
    }
    setScreenshot(blob);
    setCapturing(false);
    setModalOpen(true);
  }

  function handleClose() {
    setModalOpen(false);
    setScreenshot(null); // discard in-memory screenshot (nothing was uploaded)
  }

  const AlertIcon = (
    <svg
      className="w-5 h-5 shrink-0"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.501ZM12 15.75h.007v.008H12v-.008Z"
      />
    </svg>
  );

  return (
    <>
      <button
        type="button"
        data-screenshot-exclude="true"
        onClick={handleClick}
        disabled={capturing}
        aria-label={t('button.label')}
        title={t('button.label')}
        className={
          isDesktop
            ? 'group fixed right-0 top-1/2 -translate-y-1/2 z-40 flex items-center gap-2 ' +
              'rounded-l-xl bg-brand-600 text-white shadow-lg hover:bg-brand-700 ' +
              'py-3 pl-3 pr-3 max-w-[2.75rem] hover:max-w-[14rem] overflow-hidden ' +
              'transition-all duration-300 disabled:opacity-60'
            : 'fixed right-3 bottom-20 z-40 flex items-center justify-center h-12 w-12 ' +
              'rounded-full bg-brand-600 text-white shadow-lg hover:bg-brand-700 ' +
              'disabled:opacity-60'
        }
      >
        {AlertIcon}
        {isDesktop && (
          <span className="whitespace-nowrap text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            {t('button.label')}
          </span>
        )}
      </button>

      {modalOpen && (
        <Suspense fallback={null}>
          <ProblemReportModal screenshot={screenshot} onClose={handleClose} />
        </Suspense>
      )}
    </>
  );
}
