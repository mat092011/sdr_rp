import { useState } from 'react';
import { Reveal } from './Reveal';

export function FeatureCard({
  icon, title, description, capabilities, delay,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  capabilities: string[];
  delay?: number;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <Reveal delay={delay}>
      <div
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          background: hovered
            ? 'linear-gradient(135deg, rgb(var(--brand-600-rgb) / 0.18) 0%, rgba(0,180,255,0.08) 100%)'
            : 'rgb(var(--surface-card) / 0.6)',
          border: hovered ? '1px solid rgb(var(--accent-rgb) / 0.5)' : '1px solid rgb(var(--brand-rgb) / 0.15)',
          backdropFilter: 'blur(16px)',
          borderRadius: '20px',
          padding: '2rem',
          transition: 'all 0.35s ease',
          transform: hovered ? 'translateY(-4px)' : 'none',
          boxShadow: hovered ? '0 20px 60px rgb(var(--brand-600-rgb) / 0.2)' : '0 4px 20px rgba(0,0,0,0.3)',
        }}
      >
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: 'var(--brand-gradient)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '1.25rem',
            boxShadow: '0 4px 20px rgb(var(--brand-600-rgb) / 0.4)',
          }}
        >
          {icon}
        </div>
        <h3 style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1.25rem', fontWeight: 700, color: 'rgb(var(--text-primary))', marginBottom: '0.5rem' }}>
          {title}
        </h3>
        <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.9rem', color: 'rgb(var(--text-muted))', lineHeight: 1.6, marginBottom: '1.25rem' }}>
          {description}
        </p>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {capabilities.map(cap => (
            <li key={cap} style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'Outfit, sans-serif', fontSize: '0.825rem', color: 'rgb(var(--text-secondary))', marginBottom: '0.4rem' }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'linear-gradient(135deg, rgb(var(--brand-600-rgb)), #00d4ff)', flexShrink: 0 }} />
              {cap}
            </li>
          ))}
        </ul>
      </div>
    </Reveal>
  );
}
