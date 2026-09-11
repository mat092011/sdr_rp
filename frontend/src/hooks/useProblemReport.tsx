import { lazy, Suspense, useState } from 'react';

const ProblemReportModal = lazy(() =>
  import('../components/ProblemReportModal').then((m) => ({ default: m.ProblemReportModal })),
);

/**
 * Capture the screen, then open the problem-report modal.
 *
 * It silently rasterises the current DOM (lazy-loaded so the screenshot library
 * never touches the initial bundle). The blob is held in memory only — Cancel
 * discards it, Send uploads it.
 *
 * A hook rather than a button because the action has two homes (the desktop
 * edge tab and a row in the mobile drawer), and the modal must be rendered by
 * whatever *stays mounted*: the drawer row closes its own drawer before the
 * capture, and a modal rendered inside that drawer would unmount with it.
 * `beforeCapture` is that dismissal; the pause after it lets the drawer finish
 * leaving, so a report about a screen is not a picture of a menu.
 */
export function useProblemReport(beforeCapture?: () => void) {
  const [modalOpen, setModalOpen] = useState(false);
  const [screenshot, setScreenshot] = useState<Blob | null>(null);
  const [capturing, setCapturing] = useState(false);

  async function start() {
    if (capturing || modalOpen) return;
    setCapturing(true);
    if (beforeCapture) {
      beforeCapture();
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
    let blob: Blob | null = null;
    try {
      const { domToBlob } = await import('modern-screenshot');
      blob = await domToBlob(document.body, {
        quality: 0.8,
        type: 'image/jpeg',
        // Exclude the trigger itself + the modal from the capture.
        filter: (node) => !(node instanceof HTMLElement && node.dataset.screenshotExclude === 'true'),
      });
    } catch {
      blob = null; // capture failed — still let the user file a report
    }
    setScreenshot(blob);
    setCapturing(false);
    setModalOpen(true);
  }

  function close() {
    setModalOpen(false);
    setScreenshot(null); // discard in-memory screenshot (nothing was uploaded)
  }

  const modal = modalOpen ? (
    <Suspense fallback={null}>
      <ProblemReportModal screenshot={screenshot} onClose={close} />
    </Suspense>
  ) : null;

  return { start, capturing, modal };
}
