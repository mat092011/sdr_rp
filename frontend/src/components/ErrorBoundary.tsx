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
        <div
          className="rounded-xl p-6 mb-4"
          style={{ background: 'rgb(var(--bad-rgb) / 0.08)', border: '1px solid rgb(var(--bad-rgb) / 0.25)' }}
        >
          <p className="text-sm font-semibold text-red-300 mb-1">{strings.title}</p>
          <p className="text-sm text-content-muted">{strings.message}</p>
        </div>
        <button
          onClick={() => window.location.reload()}
          style={{ background: 'var(--brand-gradient)' }}
          className="px-4 py-2 text-sm font-semibold text-white rounded-lg hover:opacity-90 transition-opacity"
        >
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
