import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { inputClass } from '../../lib/styles';

interface FieldProps {
  label?: ReactNode;
  error?: string | null;
  /** One line under the control that answers the question the label raises. */
  hint?: ReactNode;
  /**
   * Fills its container, which is what a field in a form wants and so is the
   * default. A toolbar filter does not — and passing `w-auto` through
   * `className` is not the way to say so: both utilities set `width`, and which
   * one wins is decided by their order in the generated stylesheet rather than
   * in the class string. That is the same trap `buttonClass` documents.
   */
  block?: boolean;
}

/**
 * The label, the control, and what went wrong with it — tied together.
 *
 * The `<label>` used to sit beside the control without `htmlFor`, so a screen
 * reader announced every one of these inputs as "edit text" with no name, and
 * clicking the label did not focus the field. The error was a separate paragraph
 * the input knew nothing about, in `#fca5a5` — a pale pink picked against the
 * dark page that measured under 2:1 on the light one.
 */
function FieldShell({
  id,
  label,
  error,
  hint,
  children,
}: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div>
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-label font-medium text-content-secondary">
          {label}
        </label>
      )}
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-caption text-content-faint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-caption text-danger-on">
          {error}
        </p>
      )}
    </div>
  );
}

function describedBy(id: string, error?: string | null, hint?: ReactNode) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

/** The control's own classes, with the width the caller asked for and no second opinion on it. */
function controlClass(block: boolean, error: string | null | undefined, className: string) {
  const base = error ? inputClass.replace('border-brand/30', 'border-danger-border') : inputClass;
  return [block ? 'w-full' : '', base, className].filter(Boolean).join(' ');
}

/** Form input with optional label, hint and error, wired for assistive tech. */
export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & FieldProps>(
  function TextInput({ label, error, hint, className = '', block = true, id: idProp, ...props }, ref) {
    const autoId = useId();
    const id = idProp ?? autoId;
    return (
      <FieldShell id={id} label={label} error={error} hint={hint}>
        <input
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          className={controlClass(block, error, className)}
          {...props}
        />
      </FieldShell>
    );
  },
);

/** Native select with optional label, hint and error. */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & FieldProps>(
  function Select({ label, error, hint, className = '', block = true, children, id: idProp, ...props }, ref) {
    const autoId = useId();
    const id = idProp ?? autoId;
    return (
      <FieldShell id={id} label={label} error={error} hint={hint}>
        <select
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          className={controlClass(block, error, className)}
          {...props}
        >
          {children}
        </select>
      </FieldShell>
    );
  },
);

/**
 * Multi-line input, on the same shell as the other two.
 *
 * Added late: the admin modals each had their own `<label>` + `<textarea>` pair
 * with no `htmlFor` between them, so a screen reader announced the bio and the
 * organisation description as unnamed edit boxes — the same defect `FieldShell`
 * was written to end for the single-line fields.
 */
export const TextArea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps
>(function TextArea({ label, error, hint, className = '', block = true, id: idProp, ...props }, ref) {
  const autoId = useId();
  const id = idProp ?? autoId;
  return (
    <FieldShell id={id} label={label} error={error} hint={hint}>
      <textarea
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={controlClass(block, error, className)}
        {...props}
      />
    </FieldShell>
  );
});
