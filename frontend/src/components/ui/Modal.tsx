import { useEffect, type ReactNode } from 'react';

type Size = 'sm' | 'md' | 'lg';

const SIZES: Record<Size, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
};

/**
 * Dark-themed modal: overlay + glass card + close button + optional
 * title/subtitle + optional footer. Replaces the 8 hand-rolled modal wrappers.
 * Closes on overlay click and Esc.
 */
export function Modal({
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
  zIndex = 60,
}: {
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: Size;
  zIndex?: number;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 flex items-center justify-center bg-black/60 px-4"
      style={{ zIndex }}
      onClick={onClose}
    >
      <div
        className={`bg-surface-card border border-brand/20 rounded-2xl shadow-xl w-full ${SIZES[size]} p-6 backdrop-blur-card`}
        onClick={(e) => e.stopPropagation()}
      >
        {(title || subtitle) && (
          <div className="flex items-start justify-between mb-4">
            <div>
              {title && <h2 className="text-lg font-semibold text-content-primary">{title}</h2>}
              {subtitle && <p className="text-sm text-content-muted">{subtitle}</p>}
            </div>
            <button onClick={onClose} className="text-content-muted hover:text-content-primary transition-colors" aria-label="Close">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}
        {children}
        {footer && <div className="flex gap-3 mt-6">{footer}</div>}
      </div>
    </div>
  );
}
