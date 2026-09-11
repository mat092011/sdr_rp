import { buttonClass } from './ui/buttonClass';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

interface FallbackStrings {
  title: string;
  message: string;
  reload: string;
}

interface BoundaryProps {
  strings: FallbackStrings;
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
}

// Class component: React error boundaries require getDerivedStateFromError /
// componentDidCatch, which have no hook equivalent. The functional wrapper below
// injects translated strings since hooks are unavailable here.
class ErrorBoundaryInner extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled render error', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const { strings } = this.props;
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        {/* On the danger tokens: the title was `text-red-300`, a dark-only pink that measured under
            2:1 on the light page — on the screen that appears when everything else has failed. */}
        <div role="alert" className="mb-4 rounded-panel border border-danger-border bg-danger-surface p-6">
          <p className="mb-1 text-label font-semibold text-danger-on">{strings.title}</p>
          <p className="text-label text-content-secondary">{strings.message}</p>
        </div>
        <button type="button" onClick={() => window.location.reload()} className={buttonClass()}>
          {strings.reload}
        </button>
      </div>
    );
  }
}

export function ErrorBoundary({ children }: { children: ReactNode }) {
  const { t } = useTranslation('common');
  return (
    <ErrorBoundaryInner
      strings={{
        title: t('errorBoundary.title'),
        message: t('errorBoundary.message'),
        reload: t('errorBoundary.reload'),
      }}
    >
      {children}
    </ErrorBoundaryInner>
  );
}
