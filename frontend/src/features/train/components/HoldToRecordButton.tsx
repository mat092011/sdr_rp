import { useMemo } from 'react';
import { BRAND_GRADIENT } from '../../../lib/styles';
import { Spinner } from '../../../components/ui';

export function HoldToRecordButton({
  onPointerDown,
  onPointerUp,
  isRecording,
  isProcessing,
  disabled,
}: {
  onPointerDown: () => void;
  onPointerUp: () => void;
  isRecording: boolean;
  isProcessing: boolean;
  disabled: boolean;
}) {
  const btnStyle = useMemo(
    () =>
      isProcessing
        ? { background: 'rgb(var(--brand-rgb) / 0.2)', border: '2px solid rgb(var(--brand-rgb) / 0.3)', cursor: 'wait' }
        : isRecording
        ? { background: 'rgb(var(--bad-rgb) / 0.9)', border: '2px solid rgb(var(--bad-rgb) / 0.5)', boxShadow: '0 0 30px rgb(var(--bad-rgb) / 0.4)' }
        : { background: BRAND_GRADIENT, border: '2px solid rgb(var(--accent-rgb) / 0.4)', boxShadow: '0 4px 20px rgb(var(--brand-600-rgb) / 0.4)' },
    [isProcessing, isRecording],
  );

  return (
    <button
      type="button"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      disabled={disabled}
      className={`w-20 h-20 rounded-full flex items-center justify-center text-white transition-all select-none touch-none disabled:opacity-50 disabled:cursor-not-allowed ${
        isRecording ? 'scale-110' : ''
      }`}
      style={btnStyle}
    >
      {isProcessing ? (
        <Spinner tone="white" />
      ) : isRecording ? (
        <svg className="w-7 h-7" fill="currentColor" viewBox="0 0 24 24">
          <rect x="6" y="6" width="12" height="12" rx="2" />
        </svg>
      ) : (
        <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
        </svg>
      )}
    </button>
  );
}
