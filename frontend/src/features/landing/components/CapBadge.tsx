/**
 * One capability, listed under a feature row.
 *
 * The dot is `--accent-cyan-rgb`, which now has a light value deep enough to carry
 * it (6.01:1 on canvas). It was 1.68:1 here for as long as this surface has been
 * light — invisible rather than subtle.
 */
export function CapBadge({ children }: { children: string }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 7,
        padding: '0.3rem 0.75rem',
        borderRadius: 999,
        background: 'var(--color-mkt-card)',
        border: '1px solid var(--color-mkt-hairline)',
        fontSize: '0.8rem',
        color: 'var(--color-mkt-pencil)',
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 5,
          height: 5,
          borderRadius: '50%',
          background: 'rgb(var(--accent-cyan-rgb))',
          flexShrink: 0,
        }}
      />
      {children}
    </span>
  );
}
