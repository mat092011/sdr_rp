import { useId } from 'react';
import { inputClass } from '../../../lib/styles';

/**
 * One free-text field of the campaign brief's edit form.
 *
 * The label was tracked capitals in `text-content-muted` with no `htmlFor`, over a textarea whose
 * background was `rgba(255,255,255,0.04)` — a field with no visible fill on the light theme. It uses
 * the shared input recipe and names its control now.
 */
export function ContextField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-label font-medium text-content-secondary">
        {label}
      </label>
      <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} rows={2} className={`w-full resize-y ${inputClass}`} />
    </div>
  );
}
