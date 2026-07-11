import type { CSSProperties, ReactNode } from 'react';

const BASE: CSSProperties = {
  fontFamily: 'Outfit, sans-serif',
  fontWeight: 600,
  fontSize: '1rem',
  padding: '0.9rem 2.25rem',
  borderRadius: 12,
  cursor: 'pointer',
  transition: 'all 0.25s ease',
};

const PRIMARY: CSSProperties = {
  ...BASE,
  background: 'linear-gradient(135deg, rgb(var(--brand-600-rgb)), #0066ff)',
  color: 'white',
  border: 'none',
  boxShadow: '0 0 40px rgb(var(--brand-600-rgb) / 0.4)',
};

const SECONDARY: CSSProperties = {
  ...BASE,
  background: 'rgb(var(--brand-rgb) / 0.08)',
  color: 'rgb(var(--text-muted))',
  border: '1px solid rgb(var(--brand-rgb) / 0.25)',
};

/** Marketing CTA button used on the public Platform/Pricing pages. */
export function LandingCTA({
  onClick,
  variant = 'primary',
  children,
}: {
  onClick: () => void;
  variant?: 'primary' | 'secondary';
  children: ReactNode;
}) {
  const primary = variant === 'primary';
  return (
    <button
      onClick={onClick}
      style={primary ? PRIMARY : SECONDARY}
      onMouseEnter={(e) => {
        const el = e.currentTarget;
        if (primary) {
          el.style.transform = 'translateY(-2px)';
          el.style.boxShadow = '0 0 60px rgb(var(--brand-600-rgb) / 0.6)';
        } else {
          el.style.background = 'rgb(var(--brand-rgb) / 0.15)';
          el.style.color = 'rgb(var(--text-primary))';
        }
      }}
      onMouseLeave={(e) => {
        const el = e.currentTarget;
        if (primary) {
          el.style.transform = 'none';
          el.style.boxShadow = '0 0 40px rgb(var(--brand-600-rgb) / 0.4)';
        } else {
          el.style.background = 'rgb(var(--brand-rgb) / 0.08)';
          el.style.color = 'rgb(var(--text-muted))';
        }
      }}
    >
      {children}
    </button>
  );
}
