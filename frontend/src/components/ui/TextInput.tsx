import { forwardRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { inputClass } from '../../lib/styles';

interface FieldProps {
  label?: ReactNode;
  error?: string | null;
}

/** Dark form input with optional label + error. Replaces inline INPUT_STYLE. */
export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & FieldProps>(
  function TextInput({ label, error, className = '', ...props }, ref) {
    return (
      <div>
        {label && <label className="block text-sm font-medium text-content-muted mb-1">{label}</label>}
        <input ref={ref} className={`w-full ${inputClass} ${className}`} {...props} />
        {error && <p className="mt-1 text-xs text-[#fca5a5]">{error}</p>}
      </div>
    );
  },
);

/** Dark select with optional label. */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & FieldProps>(
  function Select({ label, error, className = '', children, ...props }, ref) {
    return (
      <div>
        {label && <label className="block text-sm font-medium text-content-muted mb-1">{label}</label>}
        <select ref={ref} className={`w-full ${inputClass} ${className}`} {...props}>
          {children}
        </select>
        {error && <p className="mt-1 text-xs text-[#fca5a5]">{error}</p>}
      </div>
    );
  },
);
