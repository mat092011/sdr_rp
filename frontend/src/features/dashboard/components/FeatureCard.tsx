import { useNavigate } from 'react-router-dom';

// ─── Feature Card ────────────────────────────────────────────────────────────

export interface FeatureCardProps {
  to: string;
  label: string;
  description: string;
  icon: React.ReactNode;
}

export function FeatureCard({ to, label, description, icon }: FeatureCardProps) {
  const navigate = useNavigate();
  return (
    <button
      onClick={() => navigate(to)}
      className="flex flex-col items-start gap-3 rounded-2xl p-5 text-left w-full transition-all hover:scale-[1.02] active:scale-[0.98]"
      style={{
        background: 'rgb(var(--surface-card) / 0.6)',
        border: '1px solid rgb(var(--brand-rgb) / 0.15)',
        backdropFilter: 'blur(16px)',
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLElement).style.border = '1px solid rgb(var(--brand-rgb) / 0.4)';
        (e.currentTarget as HTMLElement).style.background = 'rgb(var(--surface-card) / 0.85)';
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLElement).style.border = '1px solid rgb(var(--brand-rgb) / 0.15)';
        (e.currentTarget as HTMLElement).style.background = 'rgb(var(--surface-card) / 0.6)';
      }}
    >
      <div
        className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: 'rgb(var(--brand-rgb) / 0.12)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
      >
        {icon}
      </div>
      <div>
        <p className="text-sm font-semibold" style={{ color: 'rgb(var(--text-primary))' }}>
          {label}
        </p>
        <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--text-muted))' }}>
          {description}
        </p>
      </div>
    </button>
  );
}

// ─── Feature card icons ──────────────────────────────────────────────────────

export const IconPhone = () => (
  <svg className="w-5 h-5" style={{ color: 'var(--brand)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
      d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
  </svg>
);

export const IconEnvelope = () => (
  <svg className="w-5 h-5" style={{ color: 'var(--brand)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
      d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  </svg>
);

export const IconBriefcase = () => (
  <svg className="w-5 h-5" style={{ color: 'var(--brand)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
      d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  </svg>
);

export const IconSearch = () => (
  <svg className="w-5 h-5" style={{ color: 'var(--brand)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
  </svg>
);
