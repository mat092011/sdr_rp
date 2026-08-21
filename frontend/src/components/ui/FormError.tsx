/**
 * Inline error box. Renders nothing when there is no message.
 *
 * Themed via the danger tokens rather than fixed colours. The text was a
 * hard-coded `#fca5a5` (red-300) — a shade chosen to read on the dark theme,
 * which on light put pale red on a pale red tint. Because this is the shared
 * error box, that was every form in the product at once.
 */
export function FormError({ message, className = '' }: { message?: string | null; className?: string }) {
  if (!message) return null;
  return (
    <div
      className={`rounded-control bg-danger-surface border border-danger-border text-danger-on px-3 py-2 text-sm ${className}`}
    >
      {message}
    </div>
  );
}
