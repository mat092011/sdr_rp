/** Dark-themed inline error box. Renders nothing when there is no message. */
export function FormError({ message, className = '' }: { message?: string | null; className?: string }) {
  if (!message) return null;
  return (
    <div
      className={`rounded-lg px-3 py-2 text-sm ${className}`}
      style={{ background: 'rgb(var(--bad-rgb) / 0.1)', border: '1px solid rgb(var(--bad-rgb) / 0.25)', color: '#fca5a5' }}
    >
      {message}
    </div>
  );
}
